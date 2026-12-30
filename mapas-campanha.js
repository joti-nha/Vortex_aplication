/* =====================================================================
   VORTEX | mapas-campanha.js
   A aba Mapa de uma campanha. A campanha guarda vários mapas, e um deles fica em cena: é o que abre para o grupo. Cada
   um é uma mesa ao vivo (mapas-mesa.js) com a campanha por trás: um token é um personagem dela (char) ou alguém da
   arena (foe) e mostra as barras, as condições, o time e a vez que a aba Combate mostra. O que muda nele muda lá.
   Tudo o que vem da campanha passa por C, a ponte de app.js (mapBridge).
   Índice: 1 Quem está no mapa · 2 A faixa em cima do mapa · 3 Os mapas da campanha · 4 A aba
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const B = window.VORTEX_MAPAS_BANCO;
  const A = window.VORTEX_MAPAS_ALTURA;
  const K = window.VORTEX_MAPAS.kit;
  const { ctx, h, icon, iconButton, button, ghost, primary, danger, run } = K;

  const CUTS = [0, 4, 2, 8, 3, 6, 5, 7]; // em quantos pedaços fica o arco de cada time: ele não depende só da cor
  const LAYERS = { Vida: 'pv', PV: 'pv', Escudo: 'escudo', Blindagem: 'blindagem' }; // a barra de um token solto: a camada na arena
  const OWN = ['attrs', 'skills', 'bars', 'note', 'tags', 'bag']; // o que um token deixa de guardar quando os números e os itens vêm da arena
  const STALLS = { shop: ['Loja', 'balcao'], vault: ['Armazém', 'cofre'], loot: ['Saque', 'bau'] }; // o que uma peça abre: o nome e a peça que entra no mapa
  // Quem é o token na campanha: 'chr:ID', 'foe:ID' ou ''
  const keyOf = (it) => (it.k !== 'token' ? '' : it.foe ? 'foe:' + it.foe : it.char ? 'chr:' + it.char : '');
  // A ficha de uma criatura com os itens que o token dela guardava
  const carrying = (values, bag) => Object.assign({}, values, { ficha: Object.assign({}, (values || {}).ficha, { inventory: bag.items.map((x) => Object.assign({ slot: '' }, ctx.items.open(x))) }) });
  const listed = (names, most) => { const some = names.slice(0, most); const left = names.length - some.length; return left ? some.join(', ') + ' e mais ' + left : some.join(', ').replace(/, ([^,]*)$/, ' e $1'); };

  /* ---------- 1. QUEM ESTÁ NO MAPA ----------
     O que o editor pergunta sobre os tokens da campanha (s.camp). ed() é o editor aberto, ou null, e code(), o mapa dele. */
  function createCast(C, ed, code) {
    const late = new Map(); // lutador: { goal: { pv: 7 }, by: { pv: -3 }, timer, busy }: o que já aparece aqui e ainda está sendo gravado
    const gone = new Map(); // NPC que saiu da arena junto com o token: desfazer traz de volta como estava
    const left = new Map(); // o saque que saiu do mapa junto com o corpo, pelo NPC: desfazer devolve também
    const arriving = new Map(); // NPC a caminho da arena: { e: a ficha dele, se já está aqui; name, cur: o que já perdeu, was: os números do token }
    const aside = new Set(); // criaturas que o mestre deixou fora da arena por querer: o aviso não fala delas
    let seen = new WeakMap(); // token: o que ele mostra, refeito quando algo muda
    const touch = () => { seen = new WeakMap(); if (ed()) ed().changed(); };
    const at = (it) => C.people().get(keyOf(it));
    const layersOf = (p) => { const l = late.get(p.id); return l ? p.layers.map((q) => (q.key in l.goal ? Object.assign({}, q, { cur: l.goal[q.key] }) : q)) : p.layers; };

    // O mesmo formato de mapas-fichas.js. A imagem do NPC é a do token; a da arena só entra quando o token não tem nenhuma. A de um personagem é o
    // retrato dele, a não ser que a pessoa tenha trazido outra
    function who(it) {
      const p = at(it);
      if (!p) return it.foe && C.bodyOf(it.foe) ? { gone: true, name: it.name, layers: [], bars: [], state: K.STATE.morto, down: true, tags: [], marks: [], turn: false } : null; // saiu da arena, mas o corpo ainda guarda o saque
      if (seen.has(it)) return seen.get(it);
      const layers = layersOf(p);
      const rec = {
        sheet: p.sheet, name: it.mask ? it.name : p.name, species: p.species, face: p.img, img: (it.foe && it.img) || K.brought(it) ? '' : p.img, layers, bars: K.barsOf(layers), def: p.def, note: p.note, move: p.move, body: p.body, gear: p.gear, items: p.items, tests: p.tests,
        state: K.STATE[p.state], down: Boolean(p.state), tags: p.tags, marks: p.tags.map((t) => K.shortOf(t.n)), turn: p.turn,
        color: p.team && p.team.color, cuts: p.team ? CUTS[p.team.at % CUTS.length] : undefined, says: p.team ? 'Time ' + p.team.name : 'Fora do combate',
        side: p.team ? p.team.id : '' // sem time, não é inimigo nem aliado de ninguém
      };
      seen.set(it, rec);
      return rec;
    }

    // Toques seguidos no mais e no menos viram uma gravação só, e a barra anda na hora
    async function flush(id, l) {
      const { by } = l;
      clearTimeout(l.timer);
      Object.assign(l, { timer: 0, by: {} });
      l.busy++;
      try { await C.bump(id, by); } catch (err) { K.report(err); }
      l.busy--;
      if (l.busy || l.timer || late.get(id) !== l) return;
      late.delete(id);
      touch();
    }
    function bump(it, name, by) {
      const p = at(it);
      const q = layersOf(p).find((x) => x.key === name);
      const l = late.get(p.id) || { goal: {}, by: {}, timer: 0, busy: 0 };
      const next = M.clamp(q.cur + by, name === 'pv' ? -q.max : 0, q.max);
      l.goal[name] = next;
      l.by[name] = (l.by[name] || 0) + next - q.cur;
      late.set(p.id, l);
      clearTimeout(l.timer);
      l.timer = setTimeout(() => flush(p.id, l), 450);
      touch();
    }
    const hurt = run(async (it, n, type) => {
      const id = keyOf(it);
      const l = late.get(id);
      if (l && l.timer) await flush(id, l);
      await C.hurt(id, n, type);
    });

    /* Um token de criatura que o mestre põe entra na arena, e o que ele apaga sai dela. O escondido fica de fora até aparecer:
       a arena é de todos, e o nome dele ali estragaria a surpresa. O que ele já perdeu de vida vai junto. */
    function join(it, foe) { // foe: o NPC de quem este é uma cópia
      const id = B.newId();
      const base = foe && foe.name.replace(/ \d+$/, '');
      arriving.set(id, {
        e: foe && { id: foe.npcId, values: foe.values, thumb: foe.thumb }, name: foe ? (C.named(base) ? base : foe.name) : it.mask || it.name,
        cur: foe ? {} : Object.fromEntries((it.bars || []).filter((b) => LAYERS[b.name] && b.now !== b.max).map((b) => [LAYERS[b.name], b.now])),
        was: Object.fromEntries(OWN.map((key) => [key, it[key]]))
      });
      return Object.assign({ foe: id }, Object.fromEntries(OWN.map((key) => [key, undefined])));
    }
    // O que muda num token ao nascer: a cópia de um NPC vira outro NPC, e quem já está na arena e não tinha token aqui continua o mesmo
    function fresh(it) {
      if (!C.gm || it.k !== 'token') return null;
      const foe = it.foe && C.foe(it.foe);
      if (foe && !onMap().has('foe:' + it.foe)) return null;
      if (!it.hidden && (foe || it.creature)) return join(it, foe);
      return it.foe ? leaving(it) : null;
    }
    // Como fica o token de quem sai da arena: com os números de lá e os itens, se eles não ficaram com o corpo
    const leaving = (it) => K.loosened(it, /^loot:/.test(opens(it)) ? Object.assign({}, who(it), { items: [] }) : who(it));
    // Esconder tira da arena quem ainda não está na ordem do combate, e mostrar põe. É a mesma mudança, para desfazer de uma vez
    function adjust(op) {
      const { before: a, after: b } = op;
      if (!C.gm || op.t !== 'item' || !a || !b || !b.creature || b.k !== 'token' || Boolean(a.hidden) === Boolean(b.hidden)) return op;
      const turn = C.turn();
      const fights = turn && turn.list.some((x) => x.id === keyOf(b));
      const more = !b.hidden ? !b.foe && join(b) : b.foe && !fights && C.foe(b.foe) && leaving(a);
      return more ? Object.assign({}, op, { after: Object.assign({}, b, more) }) : op;
    }
    const listOf = (bag) => ((bag || {}).items || []).map((x) => [x.uid, x.qty || 1]).join();
    async function enter(it, held) { // held: o que o token guardava até agora
      const back = gone.get(it.foe);
      if (back) { // voltou por um desfazer. Se alguém mexeu nos itens enquanto eles estavam no token, valem os do token
        gone.delete(it.foe);
        const { doc, bag } = back;
        await C.addFoe(it.foe, () => Object.assign({}, doc, { map: code() }, held && listOf(held) !== listOf(bag) && { values: carrying(doc.values, held) }));
        return;
      }
      const { e, name, cur, was } = arriving.get(it.foe);
      arriving.delete(it.foe);
      const found = e || await C.entry(it.creature);
      if (found) { await C.addFoe(it.foe, () => Object.assign(C.foeFrom(Object.assign({}, found, { name }, was.bag && { values: carrying(found.values, was.bag) })), { cur, map: code() })); return; }
      const now = ed() && ed().scene().items.find((q) => q.id === it.id);
      if (now && now.foe === it.foe) ed().change([now], Object.assign({ foe: undefined }, was));
      throw K.fail(it.name + ' não está mais no Bestiário: o token ficou fora da arena, com os próprios números.');
    }
    function after(ops) {
      if (!C.gm) return;
      const here = new Set(ed().scene().items.map((it) => it.foe).filter(Boolean));
      const lootOf = (it) => (!it ? '' : /^loot:/.test(it.opens || '') ? it.opens : it.foe ? C.bodyOf(it.foe) || left.get(it.foe) || '' : '');
      ops.filter((op) => op.t === 'item').forEach(({ before, after: now }) => {
        const [had, has] = [lootOf(before), lootOf(now)]; // o saque que está no mapa só se pega nele
        if (had && had !== has && !ed().scene().items.some((it) => lootOf(it) === had)) { if (before.foe) left.set(before.foe, had); run(C.leaveLoot)(had, ''); }
        if (has && had !== has) { left.delete(now.foe); run(C.leaveLoot)(has, code()); }
        const [was, is] = [before && before.foe, now && now.foe];
        if (was === is) return;
        if (was && !here.has(was) && C.foe(was)) { gone.set(was, { doc: C.foe(was), bag: now && now.bag }); run(C.removeFoe)(was); }
        if (is && C.foe(is)) run(C.markFoe)(is, code()); else if (gone.has(is) || arriving.has(is)) run(enter)(now, before && before.bag); // desfazer não põe na arena quem já tinha saído dela
      });
    }

    /* Uma peça guarda em opens a loja, o armazém ou o saque que ela abre ('shop:ID', 'vault:ID' ou 'loot:ID'). Quem caiu abre o próprio saque */
    function opens(it) {
      if (it.opens) return C.stall(it.opens) ? it.opens : '';
      if (it.k !== 'token' || !it.foe) return '';
      const p = at(it);
      return !p || p.state ? C.bodyOf(it.foe) : '';
    }
    const callOf = (ref) => STALLS[ref.split(':')[0]][0] + ': ' + C.stall(ref).name;
    function stallForm(it) {
      const list = C.gm ? C.stalls() : [];
      if (!list.length) return [];
      return [K.field('Abre', K.select([['', 'Nada']].concat(list.map((ref) => [ref, callOf(ref)])), it.opens && C.stall(it.opens) ? it.opens : '', (v) => ed().change([it], { opens: v || undefined })), 'Quem chega ao lado toca aqui e abre.')];
    }
    // Os tokens do mapa mudaram, aqui ou em outro aparelho
    const moved = () => { if (cast.top) cast.top.renew(); };

    // O token de quem está na campanha e ainda não está neste mapa
    async function tokenOf(p) {
      if (p.char) return K.search.sheetItem({ id: p.char, name: p.name, type: p.type, image: p.img, species: p.species, sheet: p.sheet });
      const e = p.npc && await C.entry(p.npc).catch(() => null);
      const it = e ? K.search.creatureItem(e) : { k: 'token', name: p.name, cat: 'Inimigo', size: 1, color: B.TEAM.Inimigo, img: '', rot: 0 };
      return Object.assign(it, { name: p.name, foe: p.id.slice(4) }, Object.fromEntries(OWN.map((key) => [key, undefined])));
    }
    const onMap = () => new Set(ed().scene().items.map(keyOf).filter(Boolean));
    // Quem falta neste mapa e a pessoa pode trazer: o mestre, todos; quem joga, os próprios personagens
    const missing = () => { const here = onMap(); return Array.from(C.people().values()).filter((p) => !here.has(p.id) && (C.gm ? p.char || p.team : p.char && p.mine)); };
    // Os personagens chegam pelos pontos de entrada; sem eles, e os NPCs sempre, no meio do que está na tela
    async function bring(list) {
      const items = await Promise.all(list.map(tokenOf));
      if (!ed()) return;
      const doors = ed().scene().items.filter((it) => it.k === 'entry');
      ed().put(items.filter((it) => it.char), doors);
      ed().put(items.filter((it) => !it.char), []);
    }

    // Os outros mapas da campanha, para a passagem que leva de um a outro. A lista só é pedida quando alguém precisa dela
    let maps = [];
    let unwatch = null;
    function otherMaps() { // [[código, nome]]
      if (!unwatch) unwatch = C.cards.watch((all) => { maps = all; touch(); }, (err) => console.warn(err));
      return maps.filter((m) => m.id !== code()).map((m) => [m.id, m.name]).sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'));
    }
    // Um personagem vai para outro mapa. Quem joga com ele vai junto, e entra lá pelo aviso de quem ainda não está no mapa
    async function send(it, to) {
      if (!it.char) throw K.fail('Só personagem vai para outro mapa. Leve ' + it.name + ' pelo Acervo ou pela arena.');
      const { map, apart } = C.now();
      const next = Object.assign({}, apart, { [it.char]: to });
      if (to === map) delete next[it.char];
      await C.point({ apart: next });
      ed().drop(it);
      ctx.toast(it.name + ' foi para ' + cast.mapName(to) + '.');
    }

    const cast = {
      id: C.id, gm: C.gm, keyOf, who, bump, hurt, fresh, leaving, adjust, after, moved, missing, touch, aside, opens, stallForm, otherMaps, send,
      entry: C.entry, foePart: C.foePart, stocks: C.stocks, // o que os inventários usam (mapas-inventarios.js e mapas-rastreio.js)
      goTo: null, // abre outro mapa da campanha numa peça dele, (código, id), só para quem mestra (openCampaign)
      rename: (it, name) => run(C.renameFoe)(it.foe, name), // o nome que todos leem na arena
      turn: C.turn,
      people: C.people, aim: C.aim, zone: C.zone, paces: C.paces, walked: C.walked, redraw: C.redraw, // o que o Assistente de combate usa (mapas-assistente.js)
      mapName: (id) => (otherMaps().find((m) => m[0] === id) || [])[1] || '',
      self: () => (C.gm ? 'Mestre' : (C.people().get('chr:' + C.playing()) || {}).name), // como os outros veem quem está aqui
      stallMark: (ref) => C.stall(ref).mark,
      stallSays: callOf,
      openStall: C.openStall,
      // Quem joga pode ter de esperar a vez para andar
      halted: () => { const turn = C.turn(); return turn && !turn.mine ? 'Espere a sua vez para andar.' : ''; },
      // As criaturas que vieram com o mapa e ainda não estão na arena
      loose: () => (C.gm ? ed().scene().items.filter((it) => it.creature && !it.foe && !it.hidden && !aside.has(it.id)) : []),
      joinAll: (list) => ed().change(list, (it) => join(it)),
      top: null, // a faixa em cima do mapa (createTop)
      has: (it) => Boolean(at(it)),
      aiming: () => Boolean(C.aim()),
      dropAim: C.dropAim, // devolve se havia mira
      pick(it) { const a = C.aim(); const ok = a && a.valid.includes(keyOf(it)); if (ok) C.pick(keyOf(it)); return ok; },
      setTags: (it, list) => run(C.saveTags)(keyOf(it), list),
      openTags: (it) => C.openTags(keyOf(it)),
      mine: (it) => Boolean((at(it) || {}).mine),
      bring: run(bring),
      // Os personagens e, para o mestre, os NPCs da campanha como registros da Busca, para a lista de tokens
      records: () => Array.from(C.people().values()).filter((p) => p.char && (C.gm || p.mine)).map((p) => K.search.ofSheet({ id: p.char, name: p.name, type: p.type, image: p.img, species: p.species, origin: '', sheet: p.sheet }))
        .concat(C.gm ? C.npcs().map(K.search.ofCreature) : []).map((x) => Object.assign(x, { camp: true })),
      /* O que o mestre faz com o token de alguém da campanha, no painel dele */
      form(it) {
        const p = at(it);
        if (!C.gm || it.k !== 'token') return [];
        if (!p) return [it.creature && it.hidden && h('p', 'block__hint', 'Escondido, ele fica fora da arena. Entra nela quando você mostrar.'), it.creature && !it.hidden && K.row(primary('Pôr na arena', () => cast.joinAll([it]))), ...stallForm(it)].filter(Boolean);
        const team = p.team && K.field('Time', K.select(C.teams().map((t) => [t.id, t.name]), p.team.id, (v) => run(C.setTeam)(p.id, v)));
        return [team, ...stallForm(it), it.foe && K.row(ghost('Tirar da arena', () => { aside.add(it.id); ed().change([it], leaving(it)); }))].filter(Boolean);
      },
      destroy() { if (unwatch) unwatch(); late.forEach((l, id) => { if (l.timer) flush(id, l); }); }
    };
    return cast;
  }

  /* ---------- 2. A FAIXA EM CIMA DO MAPA ----------
     A ordem do combate, os avisos e a mira. Fica por cima do desenho, para o painel poder mostrar outra coisa. */
  function createTop(C, cast, ed, o) { // o: { alone(): o mestre está num mapa que não é o de cena, stage(): põe ele em cena }
    const strip = h('div', 'mp-turns');
    const notice = h('div', 'mp-notice');
    const aim = h('div', 'mp-aim');
    const node = h('div', 'mp-top', strip, notice, aim);
    const hushed = new Set(); // avisos que a pessoa fechou neste mapa
    let now = ''; // de quem é a vez
    let fight = false; // o combate já estava aberto
    let due = false;

    const tokenOf = (id) => ed().scene().items.find((it) => cast.keyOf(it) === id);
    function faceOf(id, name) {
      const it = tokenOf(id);
      const p = C.people().get(id);
      if (it && M.figureOf(it)) return K.figureThumb(Object.assign({}, it, { rot: 0 }), 34);
      if (it && K.brought(it)) return K.assetThumb({ kind: 'token', data: Object.assign({}, it, { rot: 0, color: (p && p.team && p.team.color) || it.color }) });
      return K.face(p ? p.img : '', name);
    }
    function drawStrip(turn) {
      strip.hidden = !turn;
      if (!turn) { strip.replaceChildren(); return; }
      const people = C.people();
      const list = h('ol', 'mp-turns__list', ...turn.list.map((x) => {
        const p = people.get(x.id) || {};
        const b = button(faceOf(x.id, x.name), 'mp-turn' + (x.now ? ' is-now' : '') + (p.state ? ' is-down' : ''), () => show(x.id));
        const [, twin] = / (\d{1,2})$/.exec(x.name) || []; // o número que separa os iguais
        if (twin && !x.now) b.append(h('i', 'mp-turn__n', twin));
        b.append(h('span', '', x.name));
        b.title = [x.name, 'iniciativa ' + x.init, p.team && 'time ' + p.team.name, p.state].filter(Boolean).join(' · ');
        b.setAttribute('aria-label', b.title);
        if (p.team) b.style.setProperty('--team', p.team.color);
        if (x.now) b.setAttribute('aria-current', 'step');
        return h('li', '', b);
      }));
      list.setAttribute('aria-label', 'Ordem do combate');
      strip.replaceChildren(...[C.gm && iconButton('left', 'Turno anterior', () => C.next(-1)), h('span', 'mp-turns__round', 'Rodada ' + turn.round), list, C.gm && iconButton('right', 'Próximo turno', () => C.next(1))].filter(Boolean));
      const on = list.querySelector('.is-now');
      if (on) list.scrollLeft = on.offsetLeft - list.clientWidth / 2 + on.offsetWidth / 2;
    }
    // Os avisos deste momento, do mais importante para o menos: [chave, texto, botão, o que fazer se a pessoa fechar]
    const notices = () => [o.alone() && ['alone', 'Só você está vendo este mapa.', primary('Pôr em cena', o.stage)], outside(), ed().assist.notice()].filter(Boolean);
    function outside() { // quem está fora da arena ou do mapa
      const loose = cast.loose();
      if (loose.length) return ['loose:' + loose.map((it) => it.id).join(), ctx.plural(loose.length, 'criatura do mapa está', 'criaturas do mapa estão') + ' fora da arena.', primary('Pôr na arena', () => cast.joinAll(loose)), () => loose.forEach((it) => cast.aside.add(it.id))];
      const miss = cast.missing();
      if (!miss.length) return null;
      if (!C.gm) return ['miss', (miss.length > 1 ? listed(miss.map((p) => p.name), 3) + ' ainda não estão' : miss[0].name + ' ainda não está') + ' neste mapa.', primary('Entrar no mapa', () => cast.bring(miss))];
      const [group, foes] = [miss.filter((p) => p.char), miss.filter((p) => !p.char)];
      const whole = group.length && !ed().scene().items.some((it) => it.char && cast.has(it)); // ninguém do grupo chegou
      const text = whole && !foes.length ? 'O grupo ainda não está neste mapa.' : 'Fora do mapa: ' + listed(miss.map((p) => p.name), 3) + '.';
      return ['miss:' + miss.map((p) => p.id).join(), text, primary(whole && !foes.length ? 'Trazer o grupo' : 'Trazer', () => cast.bring(miss))];
    }
    function drawNotice() {
      const got = notices().find(([key]) => !hushed.has(key));
      notice.hidden = !got;
      if (!got) { notice.dataset.key = ''; notice.replaceChildren(); return; }
      const [key, text, act, closed] = got;
      if (notice.dataset.key === key + text) return; // o mesmo aviso: não troca o botão embaixo do dedo
      notice.dataset.key = key + text;
      notice.replaceChildren(h('span', '', text), act, iconButton('close', 'Fechar o aviso', () => { hushed.add(key); if (closed) closed(); draw(); }));
    }
    function wait() { // não troca nada no meio de um clique: desenha depois dele
      if (!K.pressed()) return false;
      if (!due) { due = true; K.soon(() => { due = false; draw(); }); }
      return true;
    }
    // O token de quem joga chegou no mapa: a vista vai até ele
    let here = false;
    function greet() {
      const own = !C.gm && ed().scene().items.find((it) => cast.mine(it));
      if (own && !here) ed().show(own.id, true);
      here = Boolean(own);
    }
    function renew() {
      if (!ed()) return;
      greet();
      if (wait()) return;
      drawNotice();
      if (!aim.hidden) drawAim(); // alguém andou: as medidas mudaram
    }
    function draw() {
      if (!ed()) return;
      greet();
      if (wait()) return;
      const turn = C.turn();
      drawStrip(turn);
      drawNotice();
      drawAim();
      ed().turned(); // as áreas que disparam na vez de alguém ou na virada da rodada
      const next = turn ? turn.list.find((x) => x.now).id : '';
      if (turn && (!fight || (turn.mine && next !== now))) ed().open('fight', true); // começou o combate ou chegou a vez da pessoa
      fight = Boolean(turn);
      if (next !== now) { // a vez mudou: um anel mostra de quem é
        now = next;
        const it = next && tokenOf(next);
        if (it) ed().flash(it, turn.mine);
      }
    }
    let [held, laid] = ['', '']; // o alvo aberto no cartão da mira e onde a área foi posta
    function drawAim() {
      const bar = C.aimBar();
      const starts = bar && aim.hidden;
      if (starts) ed().open('fight', true, true); // começou a mira: no celular a gaveta sai da frente do mapa
      const { fid } = (aim.contains(document.activeElement) && document.activeElement.dataset) || {};
      aim.hidden = !bar;
      aim.replaceChildren(...(bar ? [bar] : []));
      const again = fid && aim.querySelector('[data-fid="' + fid + '"]');
      if (again) again.focus({ preventScroll: true });
      const { sel, valid } = C.aim() || { sel: '' };
      const spot = ed().assist.spot();
      if (starts) frame(valid); // o cartão cresce e pode ficar por cima do alvo e da área
      else if (sel && sel !== held) frame([sel]);
      else if (spot && spot.key !== laid) ed().bringIn(spot.points, spot.room);
      [held, laid] = [sel, spot ? spot.key : ''];
    }
    // Estes alvos cabem na tela, com quem ataca e o que se escreve em cima deles
    function frame(ids) {
      const list = ed().scene().items.filter((it) => ids.includes(cast.keyOf(it)) && ed().spots(it));
      const from = tokenOf(C.aim().from || now);
      if (list.length) ed().bringIn(from ? list.concat(from) : list, 2);
    }
    // O que está no mapa: um lutador, pela id, ou a peça que abre uma loja, um armazém ou um saque
    const find = (id) => (/^(chr|foe):/.test(id) ? tokenOf(id) : ed().scene().items.find((it) => cast.opens(it) === id));
    function show(id) {
      const it = find(id);
      if (it && ed().sees(it)) { ed().show(it.id); return; }
      const p = C.people().get(id) || C.stall(id);
      ctx.toast((p ? p.name : 'Esse lutador') + (it ? ' está onde você não vê agora.' : ' não está neste mapa.'));
    }
    /* Quem pode ser alvo ganha um anel com a distância e, com vários tiros, quantos já são dele. lift: tokens fora do lugar enquanto são arrastados.
       labels(c, px, lista): escreve as etiquetas, da mais importante para a menos */
    function paint(c, px, labels, lift) {
      const a = C.aim();
      if (!a) return;
      const scene = ed().scene();
      const from = tokenOf(a.from || now);
      const spot = (it) => (lift && lift.get(it.id)) || it;
      const says = [];
      scene.items.forEach((raw) => {
        const id = cast.keyOf(raw);
        if (!id || !a.valid.includes(id) || !ed().spots(raw)) return;
        const it = spot(raw);
        const shots = a.shots[id] || 0;
        const note = a.notes[id] || { text: '' }; // o que o assistente mediu
        const r = M.tokenRadius(it) + 5 * px;
        const on = shots || a.sel === id;
        c.lineWidth = (on ? 4 : 2.5) * px;
        c.strokeStyle = note.out ? 'rgba(255, 107, 87, 0.45)' : '#ff6b57';
        c.setLineDash(on ? [] : [7 * px, 5 * px]);
        c.beginPath(); c.arc(it.x, it.y, r, 0, 7); c.stroke();
        c.setLineDash([]);
        if (a.area) return; // numa área conta quem ela pega, e não a distância de quem ataca
        const rise = from ? A.riseTo(scene, spot(from), it) : 0; // o alvo está mais alto ou mais baixo
        const metres = from ? A.metresTo(scene, M.cellsBetween(spot(from), it, scene.grid), rise) : 0;
        says.push({ rank: (on ? 0 : note.out ? 2 : 1), metres, text: [shots ? '×' + shots : '', from ? A.text(metres) : '', A.riseText(rise), note.text].filter(Boolean).join(' · ') || 'Alvo', x: it.x, y: it.y - r });
        if (rise <= -1) says.push({ rank: 3, metres, text: 'Ponto mais alto', x: it.x, y: it.y - r - 18 * px }); // quem mestra decide o que isso vale
      });
      labels(c, px, says.sort((p, q) => p.rank - q.rank || p.metres - q.metres)); // o alvo aberto primeiro, depois os que ele alcança, do mais perto ao mais longe
    }
    // No celular, com a gaveta fechada e o ícone Combate escolhido
    function summary(openDrawer) {
      const turn = C.turn();
      if (C.aim()) return []; // a mira já diz o que fazer
      if (!turn) return [h('span', 'mp-opt', C.gm ? 'O combate ainda não começou.' : 'O mestre está preparando a cena.'), ghost(C.gm ? 'Preparar' : 'Ver', openDrawer)];
      const at = turn.list.find((x) => x.now);
      const act = () => { openDrawer(); const it = tokenOf(at.id); if (it) ed().flash(it, true); };
      return [h('strong', 'mp-opt', turn.mine ? 'Sua vez, ' + at.name : 'Vez de ' + at.name), (turn.mine ? primary : ghost)(turn.mine || C.gm ? 'Agir' : 'Ver', act)];
    }
    return { node, draw, renew, find, show, paint, summary };
  }

  /* ---------- 3. OS MAPAS DA CAMPANHA ----------
     O cartão tem nome, miniatura e medida; o mapa mesmo é a mesa com o código dele. */
  async function addMap(C, scene) { // scene fora do espaço de trabalho. Devolve o código. O primeiro já entra em cena
    const code = await K.newTable(scene, { campaign: C.id });
    await C.cards.add(code, { name: scene.name, thumb: K.sceneThumb(scene), size: K.sceneSize(scene), at: Date.now() });
    if (!C.now().map) await C.point({ map: code });
    return code;
  }
  // Leva um mapa para uma campanha que a pessoa mestra, e abre ele lá. getScene: busca a cena, fora do espaço de trabalho
  async function toCampaign(name, getScene) {
    const list = await ctx.campaigns();
    const take = run(async (C) => {
      const code = await addMap(C, await getScene());
      ctx.toast(name + ' está em ' + C.name + '.');
      ctx.go('campaign', C.id + '/mapa/' + code);
    });
    if (list.length === 1) { await take(list[0]); return; }
    const got = K.modal('Levar para a campanha', list.length ? [
      h('p', 'block__hint', 'Vai uma cópia de ' + name + '. O que mudar na campanha não mexe neste mapa.'),
      h('div', 'mp-form', ...list.map((C) => ghost(C.name, () => { got.close(); take(C); })))
    ] : [h('p', 'empty', 'Você ainda não mestra nenhuma campanha.')], (close) => [
      !list.length && primary('Criar uma campanha', () => { close(); ctx.go('campanhas'); }), ghost('Fechar', () => close())
    ].filter(Boolean));
  }
  // Escolher de onde vem um mapa: os salvos da pessoa ou os exemplos do site. own: só os que ela fez. done(cena, cartão do salvo)
  function pickMap(title, done, own) {
    const F = K.search;
    let close = null;
    const list = F.panel({
      compact: true, hint: 'Buscar mapa', empty: own ? 'Você ainda não fez nenhum mapa.' : 'Nenhum mapa salvo ainda.', types: ['meu', 'exemplo'],
      sources: own ? [{ when: 'now', get: async () => (await F.myMaps()).filter((x) => !x.card.by) }] : [{ when: 'now', get: F.myMaps }, { when: 'now', get: async () => F.examples() }],
      sections: (all, still) => (still ? [['Seus mapas', all.filter((x) => x.type === 'meu')], ['Exemplos', all.filter((x) => x.type === 'exemplo')]].filter(([, some]) => some.length) : [['', all]]),
      act: run(async (x) => { close(); await done(x.type === 'meu' ? await K.fetchScene(x.card.id) : F.sceneOf(x.def).scene, x.card); }),
      draw: (x, act) => K.card({ name: x.name, view: F.thumbOf(x) }, x.type === 'meu' ? K.sizeOfCard(x.card.size) : F.says(x), () => act(x))
    });
    const got = K.modal(title, [list.node], (end) => [ghost('Fazer um mapa novo', () => { end(); ctx.go('mapas', 'novo'); }), ghost('Fechar', () => end())]);
    got.dlg.classList.add('mp-dialog--wide');
    close = got.close;
  }
  // o: { code(): o mapa aberto, open(código), gone(código) }
  function openShelf(C, o) {
    let cards = null;
    const list = h('ul', 'mp-cards');
    const draw = () => {
      const { map, apart } = C.now();
      const names = (id) => Object.keys(apart).filter((q) => apart[q] === id).map((q) => (C.people().get('chr:' + q) || {}).name).filter(Boolean);
      splitB.hidden = !cards || cards.length < 2;
      if (!cards) { list.replaceChildren(h('li', 'empty', 'Carregando...')); return; }
      if (!cards.length) { list.replaceChildren(h('li', 'empty', 'Nenhum mapa nesta campanha ainda.')); return; }
      list.replaceChildren(...cards.map((m) => {
        const here = names(m.id);
        const li = K.card(Object.assign({ kind: 'map' }, m), [K.sizeOfCard(m.size), here.length && 'Separados aqui: ' + listed(here, 3)].filter(Boolean).join(' · '), () => { got.close(); o.open(m.id); }, [
          m.id === map ? h('span', 'mp-badge', 'Em cena') : ghost('Pôr em cena', run(async () => { await C.point({ map: m.id }); ctx.toast(m.name + ' está em cena.'); })),
          danger('Tirar', run(async () => {
            if (!await ctx.askConfirm({ title: 'Tirar ' + m.name + ' da campanha?', text: 'Some para todos, com os tokens e tudo o que foi posto nele. O mapa salvo no seu perfil continua lá.', ok: 'Tirar' })) return;
            const left = Object.fromEntries(Object.entries(C.now().apart).filter(([, code]) => code !== m.id));
            await C.point(C.now().map === m.id ? { map: '', apart: left } : { apart: left });
            await C.cards.remove(m.id);
            o.gone(m.id);
            await K.bank.removeTable(m.id);
          }))
        ]);
        li.classList.toggle('is-on', m.id === map);
        return li;
      }));
    };
    const splitB = ghost('Grupo dividido', () => splitGroup(C, cards));
    const got = K.modal('Mapas da campanha', [h('p', 'block__hint', 'O mapa em cena é o que o grupo vê. Os outros ficam guardados, como você deixou.'), list], (close) => [
      primary('Trazer um mapa', () => { close(); pickMap('Trazer um mapa', async (scene) => { const code = await addMap(C, scene); o.open(code); }); }), splitB, ghost('Fechar', () => close())
    ], () => { stop(); o.closed(); });
    got.dlg.classList.add('mp-dialog--wide');
    draw();
    const stop = C.cards.watch((all) => { cards = all.slice().sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')); draw(); }, (err) => { cards = []; draw(); K.report(err); });
    return { draw };
  }
  // Grupo dividido: quem joga em qual mapa
  function splitGroup(C, cards) {
    const { map, apart } = C.now();
    const next = Object.assign({}, apart);
    const own = Array.from(C.people().values()).filter((p) => p.char);
    const others = cards.filter((m) => m.id !== map).map((m) => [m.id, m.name]);
    K.modal('Grupo dividido', [
      h('p', 'block__hint', 'Cada um vê só o mapa em que está. Você passa de um para o outro em Mapas da campanha.'),
      own.length ? h('div', 'mp-form', ...own.map((p) => K.field(p.name, K.select([['', 'No mapa em cena']].concat(others), others.some(([id]) => id === apart[p.char]) ? apart[p.char] : '', (v) => { if (v) next[p.char] = v; else delete next[p.char]; })))) : h('p', 'empty', 'Nenhum personagem na campanha ainda.')
    ], (close) => [primary('Guardar', run(async () => { await C.point({ apart: next }); close(); })), ghost('Cancelar', () => close())]);
  }

  /* ---------- 4. A ABA ----------
     box é onde o mapa aparece, e first, o que fazer assim que ele abrir. Devolve { changed(o que mudou na campanha),
     act(o que fazer no mapa), destroy() }. */
  function openCampaign(C, box, first) {
    let code = ''; // o mapa aberto
    let look = (first && first.map) || ''; // o mestre vê outro mapa sem mudar o que está em cena
    let table = null;
    let ed = null;
    let job = null; // o que fazer quando ele abrir
    let turn = 0;
    let shelf = null; // a janela Mapas da campanha
    const cast = createCast(C, () => ed, () => code);
    if (C.gm) cast.goTo = (map, piece) => act({ map, piece });
    let top = null;

    function wanted() {
      const { map, apart } = C.now();
      return C.gm ? look || map : apart[C.playing()] || map;
    }
    function clear() {
      turn++;
      C.battleHome();
      ed = null;
      if (table) { const old = table; table = null; old.destroy(); }
    }
    function message(text, ...more) {
      C.battleHome();
      ctx.fullScreen(false);
      box.replaceChildren(h('div', 'block mp-blankmap', h('p', 'empty', text), more.length ? K.row(...more) : ''));
    }
    function waiting(text) { // o lugar do mapa já fica do tamanho dele
      C.battleHome();
      ctx.fullScreen(true);
      box.replaceChildren(h('p', 'empty mp-wait', text));
    }
    const openMaps = () => { shelf = openShelf(C, { open(id) { look = id === C.now().map ? '' : id; choose(); }, gone(id) { if (look === id) look = ''; if (code === id) choose(); }, closed() { shelf = null; } }); };
    const bringFirst = () => pickMap('Trazer um mapa', async (scene) => { look = await addMap(C, scene); choose(); });
    function choose() {
      const next = wanted();
      if (table && next === code) { if (top) top.draw(); return; }
      const before = code;
      clear();
      code = next;
      if (!code) {
        if (C.gm) message('Nenhum mapa em cena. Traga um dos seus ou um exemplo: ele aparece para o grupo nesta aba.', primary('Trazer um mapa', bringFirst), ghost('Mapas da campanha', openMaps));
        else message('O mestre ainda não pôs um mapa em cena. Quando ele puser, o mapa abre aqui sozinho.');
        return;
      }
      if (before && !C.gm) ctx.toast('O mestre abriu outro mapa.');
      const mine = turn;
      top = createTop(C, cast, () => ed, { alone: () => C.gm && code !== C.now().map, stage: run(async () => { await C.point({ map: code }); ctx.toast('O grupo já está vendo este mapa.'); }) });
      cast.top = top;
      table = K.openTable(code, {
        gm: C.gm, gone: 'Este mapa não está mais na campanha.', alive: () => mine === turn,
        message: (text, opening) => (opening ? waiting(text) : message(text, ...(C.gm ? [ghost('Mapas da campanha', openMaps)] : []))),
        editor: {
          mount: box, camp: cast, roll: (r, who, it) => C.roll(r, it ? cast.keyOf(it) : ''),
          mapsButton: C.gm ? () => { const b = button(icon('map'), 'btn btn--ghost btn--sm mp-mapsb', openMaps); b.append('Mapas'); b.title = 'Mapas da campanha'; return b; } : null,
          battle: C.battle
        },
        opened(now) {
          ed = now;
          ed.rolls(C.rolls());
          top.draw();
          if (job) { const todo = job; job = null; run(act)(todo); }
        }
      });
    }
    function act(todo) {
      if (todo.map) {
        look = todo.map === C.now().map ? '' : todo.map;
        choose();
        if (!todo.show && !todo.piece) return;
      }
      if (!ed) { job = todo; return; }
      if (todo.fight) ed.open('fight');
      if (todo.show) top.show(todo.show);
      if (todo.piece) ed.show(todo.piece);
      if (todo.place) carry(K.search.creatureItem(todo.place));
      if (todo.stall) {
        if (top.find(todo.stall)) { top.show(todo.stall); return; }
        const { name } = C.stall(todo.stall);
        carry(Object.assign(M.pieceItem(STALLS[todo.stall.split(':')[0]][1], false), { name, opens: todo.stall }));
      }
    }
    function carry(it) {
      ed.carry(it, it.name);
      ctx.toast('Toque no mapa para pôr ' + it.name + '.');
    }
    choose();
    if (first) act(first);
    return {
      act,
      assist: () => (ed ? ed.assist : null), // o Assistente de combate do mapa aberto
      changed(what) {
        if (what === 'map') { if (look === C.now().map) look = ''; if (shelf) shelf.draw(); choose(); return; }
        if (!ed) return;
        if (what === 'rolls') { ed.rolls(C.rolls()); return; }
        cast.touch();
        top.draw();
      },
      destroy() { cast.destroy(); clear(); ctx.fullScreen(false); box.replaceChildren(); }
    };
  }

  Object.assign(K, { openCampaign, pickMap, toCampaign });
})();
