/* =====================================================================
   VORTEX | mapas-sentidos.js
   O que se percebe sem ver: os radares da ficha, o barulho e quem se esconde. E também a lanterna e o nome que os outros leem.

   Quem é percebido assim vira um sinal: uma marca que pulsa, sem nome, rosto nem vida. Cada uso guarda os dele numa peça só, { k: 'area',
   t: 'blip', x, y: a casa de onde ele partiu, got: 'dx,dy,h;dx,dy,h,3', src: um dos radares, 'all', 'noise' ou 'gm', who: de quem é,
   what: o que se ouviu, ids: as fichas que recebem (sem isso, o grupo), n: quantas rodadas dura (sem isso, até quem mestra apagar),
   rd e of: a rodada e o turno de que elas contam, u: muda a cada uso }. h é onde estão os pés, em metros a contar do Térreo, e um número no fim
   diz quantos objetos há ali.
   Quem se esconde guarda hide: { n: a dificuldade para achar, found: as fichas que passaram no teste e os tokens das criaturas que passaram }.
   Um token que quem mestra escondeu só existe no aparelho dele: é lá que se decide se um radar o mostra.
   Índice: 1 O que cada radar pega · 2 Os sinais · 3 Usar um radar · 4 Barulho · 5 Esconder e perceber · 6 O nome para os outros
           7 Menu e painéis · 8 No mapa
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const B = window.VORTEX_MAPAS_BANCO;
  const V = window.VORTEX_MAPAS_VISAO;
  const A = window.VORTEX_MAPAS_ALTURA;
  const K = window.VORTEX_MAPAS.kit;
  const { ctx, h, num, iconButton, ghost, primary, field, check, select, numberInput, textInput, row } = K;

  /* ---------- 1. O QUE CADA RADAR PEGA ---------- */
  const RADARS = { // far: até quantos metros
    radio: { name: 'radar de radiodetecção', short: 'Radiodetecção', far: 30 },
    heat: { name: 'radar térmico', short: 'Térmico', far: 30 },
    sonar: { name: 'sonar', short: 'Sonar', far: 20 },
    field: { name: 'radar eletromagnético', short: 'Eletromagnético', far: 30 }
  };
  const KINDS = Object.keys(RADARS);
  const SKILLS = { sentidos: ['essencia', 'Essência', 'Sentidos'], manha: ['precisao', 'Precisão', 'Manha'] };
  const DC = 9; // para perceber quem não está se escondendo
  const MOST = 40; // sinais de objeto num uso do radar: os mais perto
  const CLOSE = 2; // objetos a até tantas casas um do outro são um sinal só
  const MINUTE = 60000; // quanto vale uma rodada fora de um combate
  const HIDDEN = 'Escondido';
  const LOOKS = { all: 'Radar completo', noise: 'Barulho', gm: 'Sinal' };
  const listed = (names) => names.join(', ').replace(/, ([^,]*)$/, ' e $1');
  const capital = (text) => text[0].toUpperCase() + text.slice(1);
  const titleOf = (kinds) => (kinds.length > 1 ? 'radar completo' : RADARS[kinds[0]].name);
  const isHero = (it) => Boolean(it.char) || (it.cat === 'Aliado' && !it.foe);
  const rivals = (a, b) => isHero(a) !== isHero(b);
  const read = new WeakMap(); // sinal: os pontos dele
  function spotsOf(it) {
    if (!read.has(it)) read.set(it, (it.got || '').split(';').filter(Boolean).map((q) => { const [x, y, up, thing] = q.split(',').map(Number); return { x: it.x + x, y: it.y + y, h: up || 0, thing: thing || 0 }; }));
    return read.get(it);
  }

  /* ed: o que o editor empresta, o mesmo do painel Visibilidade (mapas-visibilidade.js), com itemNow, mayMove(token): se esta pessoa mexe nele,
     publish(rolagem, nome, token): mostra a todos, tell(tipo, dados): manda um sinal a quem mestra, e bringIn(pontos): traz para a tela */
  function createSenses(ed) {
    const { gm, live, links, fog, areas } = ed;
    const level = (it) => ed.order(it.f);
    const nameOf = (it) => (links.who(it) || {}).name || it.name || 'Alguém'; // no aparelho de quem mestra, o verdadeiro
    const openName = (it) => it.mask || nameOf(it);
    const bold = (it) => h('strong', '', nameOf(it));
    const unit = () => ed.scene().grid.unit || A.CASE;
    const tokens = () => ed.scene().items.filter((it) => it.k === 'token');
    const turnNow = () => (ed.camp ? ed.camp.turn() : null);
    const keyOf = (it) => (ed.camp ? ed.camp.keyOf(it) : '');
    const fights = (it) => { const t = turnNow(); return Boolean(t) && t.list.some((x) => x.id === keyOf(it)); };
    const layerOf = (it) => ed.scene().layers.find((l) => l.id === it.l) || {};
    const veiled = (it) => Boolean(it.hidden || layerOf(it).hidden) || M.isHidden(ed.scene(), A.floorOf(ed.scene(), it.f)); // quem mestra escondeu
    const heirs = (it) => { const list = fog.given(it); return list.length || !it.char ? list : [it.char]; }; // as fichas que percebem com ele. Vazio num inimigo
    const seerOf = (id) => (id === K.GROUP ? 'group' : id);
    const shared = (ids) => (fog.set().memory === 'group' || ids.includes(K.GROUP) ? undefined : ids); // quem recebe um sinal
    const metresOf = (a, b) => A.metresTo(ed.scene(), M.cellsBetween(a, b, ed.scene().grid), A.riseTo(ed.scene(), a, b));
    const radarsOf = (it) => { const own = (it.eye || {}).radar || links.gear(it).radars || []; return KINDS.filter((k) => own.includes(k)); };
    const packsOf = (it) => { const own = radarsOf(it); return own.length === KINDS.length ? [own] : own.map((k) => [k]); }; // de quantos jeitos ele procura

    const moves = new Map(); // token: quando ele andou por último, { round, at }
    function stirred(it) {
      const [m, t] = [moves.get(it.id), turnNow()];
      return Boolean(m) && (t && m.round ? t.round - m.round <= 1 : performance.now() - m.at < MINUTE);
    }
    // O que uma peça solta: { solid, heat, field }. emits, num token, é o que quem mestra trocou
    function traceOf(it) {
      const def = M.defOf(it) || {};
      if (it.k !== 'token') return { solid: it.k === 'obj' && A.highOf(it) >= 1, heat: !it.off && Boolean(def.warm), field: !it.off && (it.k === 'light' || Boolean(def.power)) };
      const [who, figure] = [links.who(it) || {}, M.figureOf(it) || {}];
      const species = who.species || figure.species;
      const robot = species === 'Robô' || (!who.species && Boolean(figure.robot));
      const powered = robot || species === 'Android' || Boolean(links.gear(it).power) || (who.layers || []).some((l) => l.key === 'escudo' && l.cur > 0);
      return Object.assign({ solid: true, heat: !robot, field: powered }, it.emits);
    }
    const CATCH = {
      radio: (from, it, q) => q.solid,
      heat: (from, it, q) => q.heat && fog.clear(from, it, 'heat'),
      sonar: (from, it) => it.k === 'token' && stirred(it) && fog.clear(from, it, 'echo'),
      field: (from, it, q) => q.field
    };
    function catches(kinds, from, it) {
      const flat = M.cellsBetween(from, it, ed.scene().grid) * unit(); // a altura só se mede em quem já está perto
      if (!kinds.some((k) => flat <= RADARS[k].far + 0.01)) return false;
      const near = kinds.filter((k) => metresOf(from, it) <= RADARS[k].far + 0.01);
      const trace = near.length ? traceOf(it) : null;
      return near.some((k) => CATCH[k](from, it, trace));
    }

    /* ---------- 2. OS SINAIS ---------- */
    const blips = () => ed.scene().items.filter((it) => it.k === 'area' && it.t === 'blip');
    const born = new Map(); // sinal: quando ele chegou a este aparelho
    const useOf = (it) => it.id + it.u;
    const ageOf = (it) => { if (!born.has(useOf(it))) born.set(useOf(it), performance.now()); return performance.now() - born.get(useOf(it)); };
    function ended(it) {
      const [age, t] = [ageOf(it), turnNow()];
      if (!it.n) return false;
      if (it.rd === undefined || !t || t.round < it.rd) return age >= it.n * MINUTE;
      const now = t.list.findIndex((x) => x.now);
      const own = it.of ? t.list.findIndex((x) => x.id === it.of) : now;
      return t.round > it.rd + it.n || (t.round === it.rd + it.n && now >= own);
    }
    // Até quando um sinal fica. Num combate conta de turno em turno, a partir de quem usou
    function lifeOf(token) {
      const { stay } = fog.set();
      if (stay === 'gm') return {};
      const [n, t] = [stay === 'turn' ? 1 : stay, turnNow()];
      if (!t) return { n };
      const of = token ? keyOf(token) : '';
      const [now, own] = [t.list.findIndex((x) => x.now), t.list.findIndex((x) => x.id === of)];
      return { n, rd: own > now ? t.round - 1 : t.round, of: own < 0 ? undefined : of };
    }
    const pointOf = (it) => ({ x: it.x, y: it.y, h: it.k === 'token' ? fog.feetOf(it) : A.groundAt(ed.scene(), A.floorOf(ed.scene(), it.f), it.x, it.y), thing: it.pile || 0 });
    // Põe um sinal no mapa. from: de onde ele parte; o: { id, src, who, what, ids, token: de quem são as rodadas }
    function signal(from, list, o) {
      const [x, y] = [from.x, from.y].map(Math.floor);
      const { layers } = ed.scene();
      const short = (v) => Math.round(v * 100) / 100;
      ed.commit([{
        t: 'item', id: o.id, before: ed.itemNow({ id: o.id }) || null, after: Object.assign({
          k: 'area', t: 'blip', id: o.id, f: from.f, l: (layers.find((l) => !l.hidden) || layers[0]).id, z: 0, by: ed.me, x, y, cells: '0,0,1,1', src: o.src, who: o.who, what: o.what, ids: o.ids, u: B.newId(),
          got: list.map((p) => [short(p.x - x), short(p.y - y), short(p.h)].concat(p.thing || []).join()).join(';')
        }, lifeOf(o.token))
      }], true);
    }
    function erase(ids) { const list = ids.map((id) => ed.itemNow({ id })).filter(Boolean); if (list.length) ed.commit(list.map((it) => ed.itemOp(it, null)), true); }
    let timer = 0;
    let tick = 0; // muda quando a lista de quem aparece pode ter mudado sem o mapa mudar
    const over = new Set(); // os que já saíram da tela
    // Tira os que acabaram. Quem apaga do mapa é quem usou ou quem mestra
    function sweep() {
      clearTimeout(timer);
      if (!live) return;
      const all = blips();
      const done = all.filter(ended);
      if (done.length !== over.size || done.some((it) => !over.has(useOf(it)))) { tick++; ed.redraw(); }
      over.clear();
      done.forEach((it) => over.add(useOf(it)));
      const left = all.filter((it) => it.n).map((it) => it.n * MINUTE - ageOf(it)).filter((ms) => ms > 0);
      if (left.length) timer = setTimeout(sweep, Math.min(...left) + 50);
      erase(done.filter((it) => gm || it.by === ed.me).map((it) => it.id));
    }
    // Passou uma rodada, no aparelho de quem mestra. n: a do combate; sem ele, uma fora de combate
    function round(n) {
      const list = n ? [] : blips().filter((it) => it.n);
      if (list.length) ed.commit(list.map((it) => ed.itemOp(it, it.n > 1 ? { n: it.n - 1 } : null)), true); else sweep();
    }

    /* ---------- 3. USAR UM RADAR ---------- */
    function testOf(token, skill, label) {
      const [attr, attrName, skillName] = SKILLS[skill];
      const { tests } = links.who(token) || {};
      const all = tests ? tests() : [];
      const own = all.find((t) => t.id === 's:' + skill);
      if (own) return Object.assign({}, own.make(), { label });
      const bare = all.find((t) => t.id === 'a:' + attr);
      const known = !bare && (token.skills || []).find((q) => K.plain(q.name) === skill);
      return Object.assign({ attrName, attr: num((token.attrs || {})[attr], -5, 20, 0) }, bare && bare.make(), { label, skillName, skill: known ? num(known.val, -5, 20, 0) : 0 });
    }
    const rolled = (token, skill) => { const r = ctx.rollTest(testOf(token, skill, '')); return r.flag === 'falha' ? 0 : r.total; }; // só para quem mestra
    async function roll(token, skill, label) { // a rolagem de um inimigo fica com quem mestra
      const r = ctx.rollTest(testOf(token, skill, label));
      if (isHero(token)) await ed.publish(r, nameOf(token), token);
      return r.flag === 'falha' ? 0 : r.total;
    }
    // Objetos juntos, como uma mesa com as cadeiras, viram um só, o que está mais no meio deles. pile: quantos são
    function piles(list) {
      const left = new Set(list);
      return list.flatMap((first) => {
        if (!left.has(first)) return [];
        const pile = Array.from(left).filter((it) => Math.hypot(it.x - first.x, it.y - first.y) <= CLOSE);
        pile.forEach((it) => left.delete(it));
        const [x, y] = ['x', 'y'].map((k) => pile.reduce((sum, it) => sum + it[k], 0) / pile.length);
        const off = (it) => Math.hypot(it.x - x, it.y - y);
        return [Object.assign({}, pile.reduce((a, b) => (off(b) < off(a) ? b : a)), { pile: pile.length })];
      });
    }
    /* O que um uso pega e quem recebe ainda não vê: os tokens e, depois, os objetos do mesmo andar, do mais perto ao mais longe.
       hidden: em vez disso, os tokens que quem mestra escondeu */
    function scan(token, kinds, total, hidden) {
      const ids = heirs(token);
      const known = (it) => ids.some((id) => (it.k === 'token' ? fog.sight(it, seerOf(id)) > 0 : fog.sees(it, seerOf(id), 1)));
      const need = (it) => (it.hide && rivals(it, token) ? it.hide.n : DC);
      const fits = (it) => (it.k === 'token' ? it.id !== token.id && veiled(it) === Boolean(hidden) : !hidden && (it.k === 'obj' || (it.k === 'light' && !it.on)) && level(it) === level(token) && !veiled(it));
      const list = ed.scene().items.filter((it) => fits(it) && total >= need(it) && catches(kinds, token, it) && (hidden || !known(it))).map((it) => [metresOf(token, it), it]).sort((a, b) => a[0] - b[0]).map((q) => q[1]);
      return list.filter((it) => it.k === 'token').concat(piles(list.filter((it) => it.k !== 'token')).slice(0, MOST));
    }
    const sourceOf = (kinds) => (kinds.length > 1 ? 'all' : kinds[0]);
    async function use(token, kinds) {
      const total = await roll(token, 'sentidos', capital(titleOf(kinds)));
      const now = ed.itemNow(token);
      if (!now) return;
      const ids = heirs(now);
      const got = scan(now, kinds, total);
      const id = 'rd' + now.id + sourceOf(kinds);
      if (!ids.length) { // o radar de um inimigo: só quem mestra fica sabendo
        const caught = got.filter((it) => it.k === 'token' && rivals(it, now));
        areas.card([bold(now), ' tirou ' + total + ' com o ' + titleOf(kinds) + ' e ' + (caught.length ? 'pegou ' + listed(caught.map((it) => nameOf(it) + ' (' + A.text(metresOf(now, it)) + ')')) : 'não pegou ninguém') + '.'], [], 'rx' + now.id, 'mp-event--calm');
        return;
      }
      if (got.length) signal(now, got.map(pointOf), { id, src: sourceOf(kinds), who: openName(now), ids: shared(ids), token: now }); else erase([id]);
      if (got.length) ed.bringIn(got.concat(now));
      if (total >= DC && kinds.includes('sonar')) fog.learn(now, RADARS.sonar.far / unit(), ids);
      ctx.toast((got.length ? ctx.plural(got.length, 'sinal novo', 'sinais novos') : 'Nada novo no radar') + '.' + (fights(now) ? ' Procurar custa uma ação de movimento.' : ''));
      if (gm) shade(now, kinds, total); else ed.tell('radar', { token: now.id, kinds, total });
    }
    // Os tokens que quem mestra escondeu: se um radar os pega, ele escolhe se o sinal aparece
    function shade(token, kinds, total) {
      const got = scan(token, kinds, total, true);
      if (!got.length) return;
      const many = got.length > 1;
      areas.card([bold(token), ' alcança ' + listed(got.map(nameOf)) + ' com o ' + titleOf(kinds) + '. Você escondeu ' + (many ? 'esses tokens' : 'esse token') + ' de quem joga.'], [
        primary(many ? 'Mostrar os sinais' : 'Mostrar o sinal', () => signal(token, got.map(pointOf), { id: 'rd' + token.id + sourceOf(kinds) + 'x', src: sourceOf(kinds), who: openName(token), ids: shared(heirs(token)), token })),
        ghost('Agora não', () => {})
      ], 'rx' + token.id);
    }
    // Com o teste desligado, cada aparelho mostra sozinho o que os radares de quem olha pegam
    function automatic(v) {
      const out = new Map();
      tokens().filter((it) => !veiled(it) && heirs(it).some((id) => !shared([id]) || v.group || v.ids.includes(id))).forEach((it) => packsOf(it).forEach((kinds) => {
        scan(it, kinds, Infinity).filter((q) => !q.hide || !rivals(q, it)).forEach((q) => out.set(q.id, Object.assign(pointOf(q), { src: sourceOf(kinds), title: capital(titleOf(kinds)) + ' de ' + openName(it) })));
      }));
      return Array.from(out.values());
    }

    /* ---------- 4. BARULHO ----------
       Só no aparelho de quem mestra, que conhece todos os tokens */
    // Quem ouve de um lugar { f, x, y }, do mais perto ao mais longe: o som dá a volta pelas portas abertas e perde metade da força a cada andar
    function hearers(from, metres) {
      const orders = M.heights(ed.scene()).map((q) => q.order);
      const reach = new Map();
      const at = (order) => {
        if (!reach.has(order)) reach.set(order, V.hear(fog.level(order).f, from, metres / unit() / 2 ** Math.abs(orders.indexOf(order) - orders.indexOf(level(from)))));
        return reach.get(order);
      };
      const far = (it) => Math.hypot(it.x - from.x, it.y - from.y);
      return tokens().filter((it) => it.id !== from.id && !(links.who(it) || {}).down && at(level(it))[V.spotIn(fog.box(), Math.floor(it.x), Math.floor(it.y))] > 0).sort((a, b) => far(a) - far(b));
    }
    const warned = new Set(); // inimigos fora do combate de que quem mestra já foi avisado, até ele acabar
    /* Quem ouviu e não vê de onde veio recebe um sinal. what: o que se ouviu · by: o token que fez · soft: com silenciador, vale o teste de Manha dele
       contra os Sentidos de quem poderia ouvir */
    function noise(from, metres, { what, by, soft, id }) {
      if (!gm || !live || !metres) return;
      const near = hearers(from, metres).filter((it) => !by || it.id !== by.id);
      const quiet = soft && by ? rolled(by, 'manha') : 0;
      const tried = near.map((it) => [it, quiet ? rolled(it, 'sentidos') : 0]);
      const got = tried.filter(([, n]) => !quiet || n >= quiet).map((q) => q[0]);
      const blind = (key) => (by ? !fog.sight(by, key) : fog.knows(key, level(from), Math.floor(from.x), Math.floor(from.y)) < 2);
      const ids = Array.from(new Set(got.flatMap(heirs))).filter((key) => blind(seerOf(key)));
      if (ids.length) signal(from, [pointOf(from)], { id: 'som' + (id || B.newId()), src: 'noise', what, ids: shared(ids), token: by });
      const title = h('strong', '', (what || 'Barulho') + (by ? ' de ' + nameOf(by) : ''));
      if (quiet) {
        const say = (list) => listed(list.map(([it, n]) => nameOf(it) + ' (' + n + ')'));
        const [yes, no] = [tried.filter(([it]) => got.includes(it)), tried.filter(([it]) => !got.includes(it))];
        if (near.length) areas.card([title, ' com silenciador: ' + quiet + ' na Manha. ' + [yes.length && 'Ouviram: ' + say(yes), no.length && 'Não ouviram: ' + say(no)].filter(Boolean).join('. ') + '.'], [], '', 'mp-event--calm');
        return;
      }
      const foes = got.filter((it) => !isHero(it) && !fights(it) && !warned.has(it.id));
      if (turnNow()) foes.forEach((it) => warned.add(it.id));
      if (foes.length) areas.card([title, ': ' + listed(foes.map(nameOf)) + (foes.length > 1 ? ' ouviram.' : ' ouviu.')], [], '', 'mp-event--calm');
    }
    async function askNoise(from, by) {
      const got = await K.ask('Fazer barulho', [
        { key: 'what', label: 'O que se ouve', value: '', max: 60, hint: 'Opcional. Aparece em quem tocar no sinal.' },
        { key: 'far', label: 'Até quantos metros', type: 'number', value: fog.set().noise || 30, min: 1, max: 500, hint: 'Parede abafa, e porta fechada também.' }
      ], 'Fazer');
      if (!got) return;
      const heard = hearers(from, got.far).filter((it) => !by || it.id !== by.id);
      noise(from, got.far, { what: got.what.trim() || undefined, by });
      ctx.toast(heard.length ? 'Alcança ' + listed(heard.map(nameOf)) + '.' : 'Ninguém está perto o bastante para ouvir.');
    }

    /* ---------- 5. ESCONDER E PERCEBER ---------- */
    const tagsOf = (it) => (links.who(it) || {}).tags || it.tags || [];
    const isTagged = (it) => tagsOf(it).some((t) => t.n === HIDDEN);
    // Esconde um token com a dificuldade hide.n ou, sem hide, tira do esconderijo. A condição da ficha acompanha
    function conceal(it, hide) {
      const away = Boolean(ed.camp) && ed.camp.has(it);
      const was = isTagged(it);
      const list = tagsOf(it).filter((t) => t.n !== HIDDEN).concat(hide ? { n: HIDDEN } : []);
      ed.change([it], Object.assign({ hide }, !away && { tags: list.length ? list : undefined }));
      if (away && was !== Boolean(hide)) links.setTags(it, list);
    }
    async function hideNow(token) {
      const total = await roll(token, 'manha', 'Esconder-se');
      const now = ed.itemNow(token);
      if (!now) return;
      if (total) conceal(now, { n: total });
      ctx.toast(total ? nameOf(now) + ' se escondeu. Para achar, é preciso tirar ' + total + ' em Sentidos.' : nameOf(now) + ' não conseguiu se esconder.');
    }
    async function seek(token) {
      const total = await roll(token, 'sentidos', 'Perceber');
      const now = ed.itemNow(token);
      if (now) reveal(now, total, true);
    }
    /* O que um teste de Perceber acha: quem se esconde em linha reta dele, mesmo no escuro. mine: foi rolado neste aparelho, e não na arena */
    function reveal(token, total, mine) {
      const near = (it) => rivals(it, token) && fog.clear(token, it);
      const got = tokens().filter((it) => it.hide && !veiled(it) && total >= it.hide.n && near(it));
      const foe = !heirs(token).length;
      if (foe && !gm) return;
      const ids = foe ? [token.id] : heirs(token);
      const news = got.filter((it) => !ids.every((id) => (it.hide.found || []).includes(id)));
      if (news.length) ed.change(news, (it) => ({ hide: Object.assign({}, it.hide, { found: Array.from(new Set((it.hide.found || []).concat(ids))) }) }), true);
      if (foe) {
        areas.card([bold(token), ' tirou ' + total + ' em Perceber e ' + (got.length ? 'achou ' + listed(got.map(nameOf)) : 'não achou ninguém') + '.'], [], 'rx' + token.id, 'mp-event--calm');
        return;
      }
      if (mine) ctx.toast(news.length ? (news.length > 1 ? 'Você achou alguns escondidos: ' : 'Você achou ') + listed(news.map(openName)) + '.' : 'Você não percebeu nada de novo.');
      if (!gm) { ed.tell('seek', { token: token.id, total }); return; }
      const kept = total >= DC ? tokens().filter((it) => it.hidden && metresOf(token, it) <= 30 && near(it)) : [];
      if (kept.length) areas.card([bold(token), ' tirou ' + total + ' em Perceber. Em linha reta está ' + listed(kept.map((it) => nameOf(it) + ' (' + A.text(metresOf(token, it)) + ')')) + ', que você escondeu de quem joga.'],
        [primary('Mostrar', () => ed.change(kept, { hidden: false })), ghost('Agora não', () => {})], 'rx' + token.id);
    }
    // O que a arena acabou de resolver (mapas-editor.js). id: o da rolagem
    function happened(e, id) {
      const by = tokens().find((it) => keyOf(it) === e.by);
      if (!by) return;
      if (e.kind === 'hide') ed.change([by], { hide: { n: e.n } }, true);
      if (e.kind === 'seek') reveal(by, e.n);
      if (e.kind !== 'attack') return;
      if (by.hide) { conceal(by, undefined); areas.note([bold(by), ' atacou e revelou onde está.']); }
      const spot = e.at && tokens().find((it) => keyOf(it) === e.at); // a granada se ouve de onde ela explode
      if (e.loud && spot) noise({ f: spot.f, x: spot.x, y: spot.y }, fog.set().noise, { what: 'Explosão', id });
      else if (e.loud) noise(by, fog.set().noise, { what: 'Disparo', by, soft: e.hush, id });
    }
    /* A condição Escondido que alguém pôs à mão vale a dificuldade comum. Quem se escondeu com um teste manda, do próprio aparelho, a condição e a dificuldade
       ao mesmo tempo, e a condição pode chegar antes: por isso a pausa */
    const waits = new Set();
    function settle(ids) {
      const wait = setTimeout(() => {
        waits.delete(wait);
        const still = tokens().filter((it) => ids.includes(it.id) && !it.hide && isTagged(it));
        if (still.length) ed.change(still, { hide: { n: DC } }, true);
      }, 1500);
      waits.add(wait);
    }
    let last = new Map(); // peça: como ela estava na última olhada
    let marked = new Map(); // token: se ele tem a condição Escondido
    let quiet = false; // o que desfazer e refazer muda não faz barulho
    // Depois de cada mudança: quem andou, a porta que foi arrombada e a condição Escondido que alguém pôs ou tirou
    function look() {
      const { items } = ed.scene();
      const now = new Map(items.filter((it) => it.k === 'token' || it.k === 'door').map((it) => [it.id, it]));
      const { round: at } = turnNow() || {};
      now.forEach((it, id) => {
        const old = last.get(id);
        if (!old || old === it) return;
        if (it.k === 'token') { if (old.x !== it.x || old.y !== it.y || old.f !== it.f) moves.set(id, { round: at, at: performance.now() }); return; }
        if (gm && !quiet && it.state === 'broken' && old.state !== 'broken') noise(it, fog.set().noise, { what: 'Porta arrombada', id });
      });
      last = now;
      quiet = false;
      if (gm) {
        const old = marked;
        marked = new Map(tokens().map((it) => [it.id, isTagged(it)]));
        const [lost, gained] = [tokens().filter((it) => it.hide && old.get(it.id) && !marked.get(it.id)), tokens().filter((it) => !it.hide && old.get(it.id) === false && marked.get(it.id))];
        if (lost.length) ed.change(lost, { hide: undefined }, true);
        if (gained.length) settle(gained.map((it) => it.id));
        if (!turnNow()) warned.clear();
      }
      sweep();
    }

    /* ---------- 6. O NOME PARA OS OUTROS ----------
       name continua o verdadeiro, e mask é o que os outros leem. Numa mesa o verdadeiro fica no cofre de quem mestra (mapas-mesa.js) */
    function disguise(it, text) {
      const now = ed.itemNow(it);
      if (!now) return;
      const real = nameOf(now);
      ed.change([now], { name: real, mask: text || undefined });
      if (now.foe && ed.camp) ed.camp.rename(now, text || real);
    }

    /* ---------- 7. MENU E PAINÉIS ---------- */
    const lantern = (it) => ({ icon: 'torch', text: it.torch ? 'Apagar a lanterna' : 'Ligar a lanterna', on: Boolean(it.torch), fn: () => ed.change([it], (q) => ({ torch: q.torch ? undefined : true })) });
    const lit = (it) => Boolean(it.torch) || Boolean(links.gear(it).torch);
    // O que se usa com um toque: os radares e a lanterna que estão na ficha, [{ icon, text, fn, mark: a cor dos sinais dele, on: se está ligada }]
    function tools(it) {
      if (it.k !== 'token' || !ed.mayMove(it)) return [];
      const packs = live && fog.set().test ? packsOf(it) : [];
      return packs.map((kinds) => ({ icon: 'radar', text: 'Usar o ' + titleOf(kinds), mark: sourceOf(kinds), fn: () => use(it, kinds) })).concat(lit(it) ? lantern(it) : []);
    }
    // O resto, no menu Percepção: [[texto, fn]]. No combate, esconder-se e perceber são ações da arena
    function more(it) {
      if (it.k !== 'token' || !ed.mayMove(it)) return [];
      const free = !fights(it);
      return [
        free && live && !it.hide && ['Esconder-se', () => hideNow(it)],
        it.hide && (gm || free) && ['Sair do esconderijo', () => conceal(it, undefined)],
        free && live && ['Perceber', () => seek(it)],
        gm && live && ['Fazer barulho', () => askNoise(it, it)],
        gm && live && !isHero(it) && ['Mostrar só o sinal', () => signal(it, [pointOf(it)], { id: 'gm' + it.id, src: 'gm', what: 'Algo está aqui' })],
        gm && !lit(it) && [lantern(it).text, lantern(it).fn]
      ].filter(Boolean);
    }
    // No menu de um lugar vazio
    function ground(p) {
      if (!gm || !live) return [];
      const f = M.landing(ed.scene(), Math.floor(p.x), Math.floor(p.y), ed.floor().order, true) || ed.floor();
      const at = { f: f.id, x: p.x, y: p.y };
      return [
        ['Fazer barulho aqui', () => askNoise(at)],
        ['Pôr um sinal aqui', () => signal(at, [pointOf(at)], { id: 'gm' + B.newId(), src: 'gm', what: 'Algo está aqui' })]
      ];
    }
    // No painel de um token
    function form(it, o) {
      if (!gm || it.k !== 'token') return [];
      const eye = it.eye || {};
      const [has, trace] = [radarsOf(it), traceOf(it)];
      const setRadar = (radar) => o.change((q) => ({ eye: K.packed(q.eye, { radar }) }));
      return [
        h('h3', 'mp-sub', 'Percepção'),
        K.chips('Radares', KINDS.map((k) => [k, RADARS[k].short]), (k) => has.includes(k), (k) => setRadar(has.includes(k) ? has.filter((q) => q !== k) : has.concat(k)), !eye.radar && has.length > 0 && 'São os da ficha.'),
        eye.radar && row(ghost(it.char ? 'Voltar aos da ficha' : 'Tirar os radares', () => setRadar(undefined))),
        K.chips('Os radares sentem nele', [['heat', 'Calor'], ['field', 'Eletricidade']], (k) => trace[k], (k) => o.change((q) => ({ emits: Object.assign({}, q.emits, { [k]: !trace[k] }) }))),
        field('Dificuldade para achar', numberInput(it.hide ? it.hide.n : 0, 0, 60, 1, (n) => conceal(it, n ? Object.assign({}, it.hide, { n: Math.round(n) }) : undefined)), it.hide ? 'Só vê quem tirar isso em Sentidos. Atacar revela a posição.' : 'Zero: ele não está escondido.'),
        !it.char && field('Nome para os outros', textInput(it.mask, (v) => disguise(it, v), { max: 60, placeholder: 'Figura de capuz' }), it.mask ? 'O nome verdadeiro só você vê.' : 'Vazio: todos leem o nome verdadeiro.'),
        it.mask && row(primary('Revelar o nome', () => disguise(it, '')))
      ].filter(Boolean);
    }
    // No painel Visibilidade. set(mudança) grava nos ajustes da névoa
    function options(set) {
      const now = fog.set();
      const list = blips();
      return [
        h('h3', 'mp-sub', 'Radares e barulho'),
        check('Radar pede teste de Sentidos', now.test, (test) => set({ test })),
        h('p', 'field__hint', now.test ? 'Quem tem um radar na ficha toca nele e rola. Com ' + DC + ' ou mais, o que ele pega vira um sinal sem nome.' : 'O radar mostra os sinais sozinho, sem rolar.'),
        field('Um sinal fica', select([['turn', 'Até o próximo turno'], ['1', '1 rodada'], ['2', '2 rodadas'], ['3', '3 rodadas'], ['5', '5 rodadas'], ['10', '10 rodadas'], ['gm', 'Até você apagar']], String(now.stay), (v) => set({ stay: Number(v) || v })), 'Fora de um combate, cada rodada vale um minuto.'),
        field('Um disparo é ouvido até (metros)', numberInput(now.noise, 0, 500, 5, (n) => set({ noise: Math.round(n) })), 'Vale também para explosão e porta arrombada. Zero desliga o aviso.'),
        ...list.map((it) => h('div', 'mp-layer mp-layer--line', h('span', 'mp-layer__name', saysOf(it) + ' · ' + ctx.plural(spotsOf(it).length, 'sinal', 'sinais')), iconButton('trash', 'Apagar: ' + saysOf(it), () => erase([it.id])))),
        list.length > 1 && row(ghost('Apagar todos os sinais', () => erase(list.map((it) => it.id))))
      ].filter(Boolean);
    }

    /* ---------- 8. NO MAPA ---------- */
    const saysOf = (it) => (it.src === 'noise' ? it.what || LOOKS.noise : (LOOKS[it.src] || capital((RADARS[it.src] || RADARS.radio).name)) + (it.who ? ' de ' + it.who : ''));
    const lists = new Map(); // por quem se olha: { key, list }
    /* Os sinais que alguém vê de uma altura do mapa: [{ x, y, rise: quantos metros ele está acima ou abaixo dela, src, thing, title, says }].
       who vazio é a tela de quem mestra, que vê todos */
    function listFor(who, order) {
      if (!live) return [];
      const set = fog.set();
      const auto = Boolean(who) && !set.test;
      const key = [fog.version(), tick, order, auto && Math.floor(performance.now() / 5000)].join();
      const old = lists.get(who);
      if (old && old.key === key) return old.list;
      const v = who ? fog.viewer(who) : null;
      const blank = who && fog.on() && v.key === 'none';
      const mine = (it) => !who || !it.ids || v.group || v.all || it.ids.some((id) => (v.ids || []).includes(id));
      const all = blank ? [] : blips().filter((it) => !over.has(useOf(it)) && mine(it)).flatMap((it) => spotsOf(it).map((p) => Object.assign({ src: it.src, title: saysOf(it), says: it.src === 'noise' ? 'ouvido sem ver quem foi' : it.what }, p)));
      const { base, tall, ground } = fog.landAt(order);
      const seen = who ? tokens().filter((it) => fog.sight(it, who) > 0) : []; // quem já se vê dispensa o sinal
      const inside = (p) => p.h >= base - 0.5 && p.h < base + tall - 0.01;
      const known = (p) => fog.knows(who, order, Math.floor(p.x), Math.floor(p.y)) > 0;
      const laid = (p) => { const i = V.spotIn(fog.box(), Math.floor(p.x), Math.floor(p.y)); return i >= 0 && Math.abs(p.h - base - (ground ? ground[i] : 0)) < 0.5; }; // no chão desta altura
      // Um objeto só aparece para quem joga, no andar dele e onde ainda não se conhece. Um token, enquanto não se vê
      const shown = (p) => (p.thing ? Boolean(who) && laid(p) && !known(p) : !seen.some((it) => Math.hypot(it.x - p.x, it.y - p.y) < 0.75 && Math.abs(fog.feetOf(it) - p.h) < 2));
      const list = all.concat(auto && !blank && !v.all ? automatic(v) : []).filter(shown).map((p) => Object.assign({ rise: p.thing || inside(p) ? 0 : p.h - base }, p));
      lists.set(who, { key, list });
      return list;
    }
    // A camada em que eles pulsam, uma para cada tela
    function layer() {
      const node = h('div', 'mp-blips');
      const drawn = [];
      function place(view, who, order) {
        const list = listFor(who, order);
        node.classList.toggle('is-gm', !who);
        while (drawn.length > list.length) drawn.pop().el.remove();
        list.forEach((p, i) => {
          if (!drawn[i]) { drawn[i] = { el: h('span', 'mp-blip') }; node.append(drawn[i].el); }
          const q = drawn[i];
          const look = [p.src, p.thing, p.rise].join();
          if (q.look !== look) {
            q.look = look;
            q.el.className = 'mp-blip mp-blip--' + p.src + (p.thing ? ' is-thing' : '');
            q.el.replaceChildren(h('i'), ...(p.rise ? [h('small', '', (p.rise > 0 ? '▲ ' : '▼ ') + A.text(Math.abs(p.rise)))] : []));
          }
          q.el.style.transform = 'translate(' + (view.x + p.x * view.s) + 'px, ' + (view.y + p.y * view.s) + 'px)';
        });
      }
      return { node, place };
    }
    // O sinal que está num ponto, como os fatos do mapa: [nome, o que se sabe dele]
    function at(p, who, order, reach) {
      const got = listFor(who, order).map((q) => [Math.hypot(q.x - p.x, q.y - p.y), q]).filter(([far]) => far <= Math.max(0.5, reach)).sort((a, b) => a[0] - b[0])[0];
      if (!got) return null;
      const [, q] = got;
      return [q.thing ? (q.thing > 1 ? q.thing + ' objetos' : 'Um objeto') : q.src === 'noise' ? q.title : 'Um sinal', [q.src !== 'noise' && q.title, q.says, q.rise && A.riseText(q.rise)].filter(Boolean)];
    }

    // O que chega do aparelho de quem joga, só no de quem mestra
    function heard(kind, d) {
      if (!gm || !['radar', 'seek'].includes(kind)) return;
      const token = tokens().find((it) => it.id === d.token);
      if (!token) return;
      const total = num(d.total, 0, 99, 0);
      if (kind === 'seek') { reveal(token, total); return; }
      const kinds = radarsOf(token).filter((k) => (d.kinds || []).includes(k));
      if (kinds.length) shade(token, kinds, total);
    }

    return {
      look, turn: sweep, round, heard, happened, tools, more, ground, form, options, layer, at,
      hush() { quiet = true; }, destroy() { clearTimeout(timer); waits.forEach(clearTimeout); }
    };
  }

  Object.assign(K, { createSenses });
})();
