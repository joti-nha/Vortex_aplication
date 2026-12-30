/* =====================================================================
   VORTEX | mapas-publicados.js
   Mapas publicados: os mapas que as pessoas fizeram no site e puseram no ar, para qualquer um achar e
   copiar. A busca está em mapas-busca.js e a gravação em mapas-banco.js. Aqui fica o que decide se um
   mapa pode ir ao ar e o que vai com ele, a janela de publicar e a página de cada mapa.
   Só vale o que foi feito aqui: exemplo do site, cópia do mapa de outra pessoa e arquivo importado não
   podem. E nunca vão junto: imagem do aparelho, desenho que partiu de um PNG ou do desenho de outra
   pessoa, ficha, token de personagem, o que está guardado em recipientes, itens no chão, anotações,
   desenhos e áreas que só o mestre vê. O que a pessoa desenhou no Editor de sprites vai, e também a
   criatura escondida e a porta secreta, que são parte do mapa: a janela de publicar diz quais.
   Índice: 1 O que pode e o que vai · 2 Planta · 3 Publicar · 4 Página de um mapa
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const B = window.VORTEX_MAPAS_BANCO;
  const R = window.VORTEX_MAPAS_PRONTOS;
  const ART = window.VORTEX_MAPAS_ARTE;
  const OWN = ART.own;
  const K = window.VORTEX_MAPAS.kit;
  const F = K.search;
  const { ctx, h, root, icon, button, primary, ghost, danger, iconButton, field, textInput, check, group, modal, run, report, fail } = K;
  const day = (ms) => new Date(ms).toLocaleDateString('pt-BR');

  /* ---------- 1. O QUE PODE E O QUE VAI ---------- */
  /* O desenho destas linhas está nesta planta ({ rows, text })? Procura as linhas mais marcantes dele e, onde achar uma,
     confere as outras casas a partir dali. Com 60% iguais, está */
  function holds(plan, rows) {
    const wide = plan.rows[0].length + 1;
    const turns = (line) => line.replace(/(.)\1+/g, '$1').length; // quantas vezes o material muda
    const marks = rows.map((line, y) => ({ y, x: line.search(/[^.]/), line: line.replace(/^\.+|\.+$/g, '') })).filter((m) => turns(m.line) > 2)
      .sort((a, b) => turns(b.line) - turns(a.line)).filter((m, i, all) => all.findIndex((n) => n.line === m.line) === i).slice(0, 4);
    const enough = M.filled(rows) * 0.6;
    const same = (dx, dy) => rows.reduce((n, line, y) => {
      const on = plan.rows[y + dy];
      if (on) for (let x = 0; x < line.length; x++) if (line[x] !== '.' && on[x + dx] === line[x]) n++;
      return n;
    }, 0);
    return marks.some((m) => {
      for (let at = plan.text.indexOf(m.line); at >= 0; at = plan.text.indexOf(m.line, at + 1)) if (same((at % wide) - m.x, Math.floor(at / wide) - m.y) >= enough) return true;
      return false;
    });
  }
  const mirrored = (rows) => rows.map((line) => Array.from(line).reverse().join(''));
  const quarter = (rows) => Array.from({ length: rows[0].length }, (_, x) => rows.map((line) => line[x]).reverse().join('')); // um quarto de volta
  function everyWay(rows) { // as quatro voltas, com e sem espelhar
    const ways = [rows, mirrored(rows)];
    for (let i = 0; i < 6; i++) ways.push(quarter(ways[i]));
    return ways;
  }
  /* Os quadrados de 5 x 5 casas com três materiais ou mais. Dois desenhos feitos cada um por si quase não têm quadrados iguais,
     então alguns em comum mostram que um pedaço de um está no outro */
  const PATCH = 5;
  const SHARED = 5; // quantos iguais bastam
  function patches(rows) {
    const out = new Set();
    for (let y = 0; y + PATCH <= rows.length; y++) {
      const band = rows.slice(y, y + PATCH);
      for (let x = 0; x + PATCH <= rows[0].length; x++) {
        const text = band.map((line) => line.slice(x, x + PATCH)).join('');
        if (new Set(text.replace(/\./g, '')).size > 2) out.add(text);
      }
    }
    return out;
  }
  // Na comparação, um piso ou uma parede do Editor de sprites vale pelo material que serviu de molde, e os sem molde são todos iguais: redesenhar o chão não faz outro mapa
  const plain = (rows) => OWN.relettered(rows, (ch) => OWN.moldIn(ch) || (M.isWall(ch) ? '\uf000' : '\ue000'));
  /* As partes do mapa que não são da pessoa, em palavras: ["O exemplo Beco, que já vem no site"]. O que conta é o que está no
     mapa agora: scene.sources diz por onde ele passou, mas quem apagou aquela parte pode publicar o resto */
  async function foreign(scene) {
    const from = scene.sources || [];
    const plans = scene.floors.filter((f) => M.paintedIn(f.rows)).map((f) => { const rows = plain(f.rows); return { rows, text: rows.join('\n') }; });
    const inside = (floors, test) => floors.some((f) => everyWay(plain(f.rows)).some((rows) => plans.some((p) => test(p, rows))));
    const has = (floors) => inside(floors, holds);
    // do que é de outra pessoa, nem um pedaço
    const piece = (p, rows) => { p.patches = p.patches || patches(p.rows); let n = 0; patches(rows).forEach((text) => { if (p.patches.has(text)) n++; }); return n >= SHARED; };
    const takes = (floors) => has(floors) || inside(floors, piece);
    const out = R.EXAMPLES.filter((def) => has(F.sceneOf(def).got.floors)).map((def) => 'O exemplo ' + def.name + ', que já vem no site');
    if (from.includes('file') && scene.items.some((it) => it.k === 'wall')) out.push('As paredes de um arquivo importado');
    const { owner } = await K.bank.account();
    for (const id of from.filter((s) => s.indexOf('pack/') === 0).map((s) => s.slice(5))) {
      const pack = await K.bank.pack(id);
      if (pack && (pack.seed || pack.owner === owner)) continue;
      if (!pack) out.push('Uma parte feita por outra pessoa, que já saiu do ar');
      else if (pack.postedAt) {
        const body = await K.bank.postBody(id);
        if (!body || takes(M.openScene(body).floors.filter((f) => M.paintedIn(f.rows)))) out.push('O mapa ' + pack.name + ', de ' + pack.author);
      } else (await K.bank.assets(id)).filter((a) => a.kind === 'build' && takes(a.data.floors)).forEach((a) => out.push('A construção ' + a.name + ', de ' + pack.author));
    }
    return out;
  }

  const some = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));
  const PLACE = ['id', 'f', 'l', 'z', 'x', 'y', 'rot', 'hidden'];
  const FIGURE = ['k', 'name', 'cat', 'size', 'color', 'look', 'dye', 'art', 'species', 'bare', 'emoji'];
  const DRAWN = ['line', 'rect', 'circle', 'text'];
  const PLAYED = ['by', 'note', 'opens', 'wait', 'saw', 'told', 'at', 'fired', 'shut', 'walk']; // o que é de quem mestra ou do jogo que aconteceu nele
  const borrowed = (art) => Boolean(art && (art.from || []).length); // o desenho não nasceu aqui
  const whyOf = (art) => (art.from.includes('png') ? 'Partiu de um PNG' : 'Partiu do desenho de outra pessoa');
  /* O mapa como vai ao ar: { scene, left }. left é o que veio de fora e fica com a pessoa, uma vez cada:
     { name, why, asset: como ele aparece na lista, f: andar, id: peça, quando é uma } */
  function clean(scene) {
    const left = [];
    const swaps = new Map(); // a letra de um desenho que fica: a do Acervo que vai no lugar
    const unseen = new Set(scene.layers.filter((l) => l.hidden).map((l) => l.id)); // camadas que só o mestre vê
    const picture = (ref) => Boolean(ref) && ref.indexOf('char:') !== 0 && ref.indexOf('item:') !== 0;
    const photo = (ref) => ({ kind: 'obj', data: { k: 'obj', img: ref, w: 1, h: 1 } });
    const stays = (it, name) => {
      if (borrowed(it.art)) left.push({ name: it.name || name, why: whyOf(it.art), asset: { kind: it.k, data: it }, f: it.f, id: it.id });
      else if (picture(it.img)) left.push({ name: it.name || name, why: 'Veio do seu aparelho', asset: photo(it.img), f: it.f, id: it.id });
    };
    function material(ch, f) { // o piso ou a parede que vai: o desenho da pessoa ou, quando ele veio de fora, um do Acervo
      const art = OWN.artOf(ch);
      if (!borrowed(art)) return ch;
      if (!swaps.has(ch)) {
        const to = OWN.standIn(ch);
        swaps.set(ch, to);
        left.push({ name: art.name || (art.k === 'wall' ? 'Parede' : 'Piso'), why: whyOf(art) + '. No lugar vai ' + (art.k === 'wall' ? ART.WALLS : ART.FLOORS)[to].name, asset: { kind: art.k, data: { art } }, f });
      }
      return swaps.get(ch);
    }
    function token(it) {
      if (it.char || it.foe || it.cat === 'Aliado') return null; // personagem
      if (it.mask) return token(OWN.masked(it)); // o nome verdadeiro é segredo
      stays(it, 'Token');
      const known = it.creature && ctx.search.official().find((e) => e.id === it.creature);
      if (known) return Object.assign(F.creatureItem(known), some(it, PLACE), { size: it.size }, it.art && !borrowed(it.art) && { art: it.art, img: '', look: '' }); // a criatura do site vai como ela é lá, com o desenho da pessoa
      return it.creature || it.img || borrowed(it.art) ? null : some(it, FIGURE.concat(PLACE)); // sem os números que a pessoa pôs nela
    }
    function piece(it) {
      if (it.k === 'token') return token(it);
      if (it.item || (it.bag && it.bag.loose)) return null; // item no chão
      if (DRAWN.includes(it.k) && (it.hidden || unseen.has(it.l))) return null; // lembrete de quem mestra
      // do que o pincel fez, só ficam as paredes com regra própria; das áreas, as que os jogadores veriam
      if (it.k === 'area' && (K.isMark(it) ? !['wall', 'rise', 'roof'].includes(it.t) : K.areaHides(it) || (it.to && it.to.map))) return null;
      const wall = it.k === 'wall' && it.art && material(OWN.letterOf(it.art), it.f);
      if (!wall) stays(it, 'Objeto');
      if (it.img || (!wall && borrowed(it.art))) return null;
      const o = Object.assign({}, it, wall && OWN.traced((ART.WALLS[wall] || {}).leaves ? 'A' : wall)); // linha fina não é de mata
      PLAYED.forEach((k) => delete o[k]);
      if (o.bag) o.bag = Object.assign(some(o.bag, ['size', 'load', 'shut']), { items: [] });
      if (o.rounds) o.left = o.rounds;
      if (o.lock && o.lock.by === 'key') delete o.lock; // a chave pode ser um item que só a pessoa tem
      if (o.use) o.use = some(o.use, o.use.who === 'gm' ? ['who', 'far'] : ['far']);
      if (o.eye) o.eye = some(o.eye, ['on', 'near', 'span', 'dir', 'share', 'state']); // sem as fichas que veem por ela
      return o;
    }
    const floors = scene.floors.map((f) => {
      if (f.bg) left.unshift({ name: 'Imagem de fundo', why: 'Veio do seu aparelho', asset: photo(f.bg), f: f.id });
      const o = Object.assign({}, f, { bg: '', rows: OWN.relettered(f.rows, (ch) => material(ch, f.id)) });
      ['bgAt', 'bgTurn', 'bgFlip'].forEach((k) => delete o[k]);
      return o;
    });
    const all = scene.items.map(piece).filter(Boolean);
    const went = new Set(all.map((it) => it.id));
    const items = all.filter((it) => !it.on || went.has(it.on)); // a luz e a área presas a um token só vão com ele
    const fog = scene.fog && Object.assign(some(scene.fog, Object.keys(K.FOG).filter((k) => k !== 'image')), scene.fog.back === 'image' && { back: K.FOG.back });
    return { scene: Object.assign(some(scene, ['name', 'dark', 'back', 'grid', 'layers', 'groups', 'blocks', 'shown']), fog && { fog }, { v: 2, floors, items }), left };
  }

  /* ---------- 2. PLANTA ----------
     O mapa inteiro, com os andares ao lado. Dá para aproximar com os botões, dois toques, dois dedos ou a roda, e depois
     arrastar para andar por ele. Sem aproximar, o dedo e a roda continuam rolando a página */
  const CLOSEST = 64; // pontos da tela por casa
  function plan(scene, label) {
    const view = K.viewer('mp-view');
    const { canvas } = view;
    const levels = M.heights(scene);
    const stack = K.levelStack('Andar que você está vendo', (order) => see(order));
    let near = null; // [aproximação, x, y]
    const held = new Map(); // os dedos na tela
    const see = (order) => { view.show({ floorId: levels.find((q) => q.order === order).floors[0].id }); if (levels.length > 1) stack.show(levels.map((q) => ({ id: q.order, name: q.name })), order); };
    const look = (next) => { near = next[0] > 1.01 ? next : null; canvas.classList.toggle('is-near', Boolean(near)); view.show({ near }); };
    const pointOf = (ev) => { const b = canvas.getBoundingClientRect(); return { x: ev.clientX - b.left, y: ev.clientY - b.top }; };
    const half = () => ({ x: canvas.clientWidth / 2, y: canvas.clientHeight / 2 });
    function zoom(k, at) { // at: o ponto da tela que não sai do lugar
      const now = view.seen();
      if (!now) return;
      const from = near ? near[0] : 1;
      const next = Math.max(1, from * Math.min(k, Math.max(1, CLOSEST / now.s)));
      view.show({ near: [next, 0, 0] });
      const { s } = view.seen(); // o lado da casa vem em degraus, para a arte não borrar
      const mid = half();
      look([next, (at.x - now.x) / now.s + (mid.x - at.x) / s, (at.y - now.y) / now.s + (mid.y - at.y) / s]);
    }
    const spread = () => { const [a, b] = Array.from(held.values()); return { gap: Math.hypot(a.x - b.x, a.y - b.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }; };
    canvas.addEventListener('pointerdown', (ev) => { held.set(ev.pointerId, pointOf(ev)); if (near) canvas.setPointerCapture(ev.pointerId); });
    canvas.addEventListener('pointermove', (ev) => {
      if (!held.has(ev.pointerId)) return;
      const was = held.get(ev.pointerId);
      const at = pointOf(ev);
      if (held.size === 1) {
        held.set(ev.pointerId, at);
        const { s, x, y } = view.seen();
        const mid = half();
        if (near) look([near[0], (mid.x - x - (at.x - was.x)) / s, (mid.y - y - (at.y - was.y)) / s]); // conta do que está na tela: na borda, o mapa espera a mão voltar
        return;
      }
      const old = spread();
      held.set(ev.pointerId, at);
      const now = spread();
      if (old.gap > 8) zoom(now.gap / old.gap, now.mid);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) => canvas.addEventListener(type, (ev) => held.delete(ev.pointerId)));
    canvas.addEventListener('dblclick', (ev) => zoom(2, pointOf(ev)));
    canvas.addEventListener('wheel', (ev) => { if (!near && !ev.ctrlKey && !ev.metaKey) return; ev.preventDefault(); zoom(ev.deltaY < 0 ? 1.25 : 0.8, pointOf(ev)); }, { passive: false });
    canvas.setAttribute('aria-label', label);
    view.show({ scene, gm: true });
    see(K.mainFloor(scene).order);
    return h('div', 'mp-viewbox mp-viewbox--near', canvas, stack.node, h('div', 'mp-zoom',
      iconButton('minus', 'Afastar', () => zoom(1 / 1.6, half())), iconButton('fit', 'Ver o mapa todo', () => look([1])), iconButton('plus', 'Aproximar', () => zoom(1.6, half()))));
  }

  /* ---------- 3. PUBLICAR ---------- */
  const PLACES = Array.from(new Set(R.GENERATORS.concat(R.EXAMPLES).map((d) => d.tag || d.env)));
  const TAGS = 6;
  const guess = (scene) => { const def = R.GENERATORS.find((d) => (scene.sources || []).includes('gen/' + d.id)); return def ? def.tag || def.env : ''; };
  const author = () => ctx.profile().name || 'Anônimo';
  const addressOf = (id) => '#/mapas/publicado/' + id;

  function leftList(scene, left, go) { // o que fica com a pessoa, com o lugar e o motivo; go leva até uma, no editor
    const nameOf = (id) => (scene.floors.find((f) => f.id === id) || {}).name || '';
    return h('ul', 'mp-left', ...left.map((x) => h('li', 'mp-left__row', K.assetThumb(x.asset, 48),
      h('span', 'mp-left__text', h('strong', '', x.name), h('small', '', [nameOf(x.f), x.why].filter(Boolean).join(' · '))), go && ghost('Ver no mapa', () => go(x)))));
  }

  // O que os jogadores não veriam e vai junto: "2 criaturas escondidas e 1 porta secreta"
  function openly(scene) {
    const count = (one, many, test) => { const n = scene.items.filter(test).length; return n && ctx.plural(n, one, many); };
    return [count('criatura escondida', 'criaturas escondidas', (it) => it.k === 'token' && it.hidden), count('porta secreta', 'portas secretas', (it) => it.k === 'door' && it.state === 'secret')].filter(Boolean).join(' e ');
  }

  /* Põe um mapa no ar, ou atualiza o que já está. id: o mapa no perfil · scene: ele agora, fora do espaço de trabalho ·
     go(x): leva até algo que ficou de fora, um dos left de clean() · done(): no ar */
  async function publish(id, scene, { go, done } = {}) {
    const { scene: out, left } = clean(scene);
    const [not, old] = await Promise.all([foreign(scene), K.bank.post(id)]);
    if (not.length) {
      modal('Este mapa não pode ser publicado', [
        h('p', '', scene.name + ' tem uma parte que não é sua:'),
        h('ul', 'mp-notown', ...not.map((text) => h('li', '', text))),
        h('p', 'block__hint', 'Só vale o que você fez aqui no site, a partir de Em branco ou de um gerador. Apagando essa parte, dá para publicar o resto.')
      ], (close) => [primary('Entendi', () => close())]);
      return;
    }
    if (!out.items.length && !out.floors.some((f) => M.paintedIn(f.rows))) throw fail(left.length ? 'Sem o que veio de fora, não sobra nada deste mapa para publicar.' : 'Este mapa ainda está vazio.');

    const unsure = !old && M.sourcesOf(scene.sources).includes('old'); // de antes de o site anotar de onde cada mapa veio
    let place = old ? old.place : guess(scene);
    let mine = !unsure;
    const seen = openly(out);
    const name = textInput(old ? old.name : scene.name.slice(0, 60), null, { max: 60 });
    const desc = textInput(old ? old.desc : '', null, { long: true, max: 600, placeholder: 'Para que serve e o que ele tem de especial' });
    const tags = textInput(old ? old.tags.join(', ') : '', null, { max: 140, placeholder: 'Ex.: emboscada, chuva, gangue' });
    const places = h('div', 'mp-chips', ...PLACES.map((text) => {
      const b = button(text, 'mp-chip', () => { place = place === text ? '' : text; Array.from(places.children).forEach((x) => x.setAttribute('aria-pressed', String(x.textContent === place))); });
      b.setAttribute('aria-pressed', String(text === place));
      return b;
    }));
    async function send(close) {
      if (!name.value.trim()) { name.focus(); throw fail('Dê um nome para o mapa.'); }
      if (!mine) throw fail('Confirme que você fez este mapa aqui no site.');
      const card = { name: name.value.trim(), desc: desc.value.trim(), place, author: author(), size: K.sceneSize(out), thumb: K.sceneThumb(out) };
      card.tags = Array.from(new Set(tags.value.split(',').map((t) => t.trim().slice(0, 24)).filter(Boolean))).slice(0, TAGS);
      card.words = F.startsOf([card.name, card.author, place].concat(card.tags, card.desc).join(' ')).slice(0, 800);
      await K.bank.savePost(id, card, M.packScene(Object.assign(out, { name: card.name })));
      close();
      ctx.toast(card.name + (old ? ' foi atualizado em Mapas publicados.' : ' está em Mapas publicados.'));
      if (done) done();
    }
    const form = h('form', 'mp-form', field('Nome', name), field('Descrição', desc), group('Tipo de lugar', places), field('Etiquetas', tags, 'Separe com vírgula. Elas ajudam os outros a achar o mapa.'),
      unsure && check('Fiz este mapa aqui no site', false, (on) => { mine = on; }));
    const got = modal(old ? 'Atualizar ' + old.name : 'Publicar ' + scene.name, [h('div', 'mp-publish',
      h('div', 'mp-publish__main', plan(out, 'O mapa como vai ao ar'), h('p', 'mp-card__meta', K.sizeOfCard(K.sceneSize(out)) + ' · por ' + author())),
      h('div', 'mp-publish__side', form),
      h('div', 'mp-publish__rest', h('h3', 'mp-sub', 'O que não vai junto'),
        left.length > 0 && h('p', 'block__hint', 'Só vai o que foi feito aqui no site. Isto veio de fora e fica com você:'),
        left.length > 0 && leftList(scene, left, go && ((x) => { got.close(); go(x); })),
        h('p', 'block__hint', 'Fichas, tokens de personagem, itens guardados ou no chão, anotações, desenhos escondidos e áreas que só você vê nunca vão.'),
        seen && h('p', 'block__hint mp-publish__seen', icon('eye'), h('span', '', 'Vai junto, e qualquer pessoa vê: ' + seen + '.'))))
    ], (close) => [ghost('Cancelar', () => close()), primary(old ? 'Atualizar' : 'Publicar', () => send(close))]);
    form.addEventListener('submit', (ev) => { ev.preventDefault(); run(send)(got.close); });
    got.dlg.classList.add('mp-dialog--wide');
  }
  async function takeDown(p) { // devolve se saiu do ar
    if (!await ctx.askConfirm({ title: 'Tirar ' + p.name + ' do ar?', text: 'Ele some de Mapas publicados. O seu mapa continua no perfil, e quem já copiou fica com a cópia.', ok: 'Tirar do ar' })) return false;
    await K.bank.removePost(p.id);
    ctx.toast(p.name + ' saiu de Mapas publicados.');
    return true;
  }
  const usedText = (p) => (p.uses ? 'copiado ' + ctx.plural(p.uses, 'vez', 'vezes') : '');

  /* No painel Mapa do editor: publicar o mapa aberto ou cuidar do que já está no ar. o: { id, credit, copy(): o mapa agora,
     go(x), como em publish } */
  function postBox(o) {
    const box = h('div', 'mp-form');
    const send = async () => publish(o.id, await o.copy(), { go: o.go, done: show });
    const open = (id) => () => ctx.go('mapas', 'publicado/' + id);
    async function show() {
      if (o.credit) { box.replaceChildren(h('p', 'block__hint', 'Cópia do mapa de ' + o.credit.by + '.'), ghost('Ver o publicado', open(o.credit.id))); return; }
      const p = await K.bank.post(o.id);
      if (!p) { box.replaceChildren(ghost('Publicar este mapa', send), h('p', 'block__hint', 'Qualquer pessoa do site poderá achar e copiar.')); return; }
      box.replaceChildren(
        h('p', 'block__hint', ['No ar desde ' + day(p.postedAt), usedText(p)].filter(Boolean).join(' · ') + '.'),
        ghost('Atualizar o publicado', send), h('div', 'mp-two', ghost('Ver o publicado', open(o.id)), danger('Tirar do ar', async () => { if (await takeDown(p)) return show(); }))
      );
    }
    show().catch(report);
    return box;
  }

  /* ---------- 4. PÁGINA DE UM MAPA ---------- */
  function postCard(x) { // na lista: leva à página dele
    const p = x.post;
    const a = h('a', 'mp-ready');
    const img = h(p.thumb ? 'img' : 'span', 'mp-ready__img');
    const tags = [p.place].concat(p.tags.slice(0, 3)).filter(Boolean);
    if (p.thumb) { img.src = p.thumb; img.alt = ''; img.loading = 'lazy'; }
    a.href = addressOf(p.id);
    a.addEventListener('click', () => K.bank.use(x.id));
    a.append(img, h('span', 'mp-ready__text', h('span', 'mp-card__name', p.name), h('span', 'mp-card__meta', 'por ' + p.author), h('span', 'mp-card__meta', [K.sizeOfCard(p.size), usedText(p)].filter(Boolean).join(' · ')),
      tags.length ? h('span', 'mp-tags', ...tags.map((t) => h('span', 'mp-tagline', t))) : null));
    return h('li', 'mp-readybox', a, F.starOf(x));
  }

  const COPIED = 'vortex.maps.copied'; // os que este aparelho já copiou: a mesma pessoa conta uma vez só
  function countCopy(id) {
    let ids = [];
    try { ids = JSON.parse(localStorage.getItem(COPIED)) || []; } catch (e) { /* sem armazenamento: conta */ }
    if (ids.includes(id)) return;
    try { localStorage.setItem(COPIED, JSON.stringify([id].concat(ids).slice(0, 300))); } catch (e) { /* sem espaço */ }
    K.bank.countUse(id).catch((e) => console.warn(e)); // a cópia já foi feita: a conta não segura ninguém
  }
  // alive(): a pessoa ainda está nesta página · search(texto): abre a lista já procurando
  async function postPage(id, { alive, search }) {
    const back = h('a', 'back-link', 'Voltar aos mapas publicados');
    back.href = '#/mapas/publicados';
    const say = (text) => root.replaceChildren(back, h('p', 'empty', text));
    say('Abrindo o mapa...');
    const [p, account] = [await K.bank.post(id), await K.bank.account()];
    const body = p && await K.bank.postBody(id);
    if (!alive()) return;
    if (!body) { say('Este mapa não está mais no ar.'); return; }
    const { scene } = clean(M.openScene(body)); // de novo: nada garante que quem gravou passou por aqui
    const mine = p.owner === account.owner;
    const own = mine && await K.bank.hasMap(id);
    if (!alive()) return;

    async function copy() {
      const from = 'pack/' + id;
      const next = Object.assign(B.clone(scene), { name: p.name, sources: [from] });
      if (!mine) { // o mapa e cada desenho dele continuam anotados como de quem fez
        next.credit = { by: p.author, id };
        next.floors.forEach((f) => { f.rows = OWN.rowsFrom(f.rows, from); });
        next.items = OWN.itemsFrom(next.items, from);
      }
      const made = await K.storeScene(K.bank, mine ? { id } : {}, next); // o da própria pessoa, que ela tinha excluído, volta para o lugar dele
      if (!mine) countCopy(id);
      ctx.toast(p.name + ' está em Salvos.');
      go.replaceWith(primary('Abrir a minha cópia', () => ctx.go('mapas', 'mapa/' + made)));
    }
    const go = own ? primary('Abrir o meu mapa', () => ctx.go('mapas', 'mapa/' + id)) : primary('Copiar para Salvos', copy);
    const link = ghost('Copiar link', async () => ctx.toast(await ctx.copyText(new URL(addressOf(id), location.href).href) ? 'Link copiado.' : 'Não consegui copiar o link.'));
    const care = mine ? [
      own && ghost('Atualizar', async () => publish(id, await K.fetchScene(id), { done: () => postPage(id, { alive, search }) })),
      danger('Tirar do ar', async () => { if (await takeDown(p)) ctx.go('mapas', 'publicados'); })
    ] : [];
    const title = h('h1', '', p.name);
    title.tabIndex = -1;
    const facts = [['Tamanho', K.sizeOfCard(p.size)], ['Tipo de lugar', p.place], ['No ar desde', day(p.postedAt)], ['Atualizado em', day(p.updatedAt) !== day(p.postedAt) && day(p.updatedAt)], ['Copiado', p.uses > 0 && ctx.plural(p.uses, 'vez', 'vezes')]].filter(([, v]) => v);
    const inside = K.contents(scene);
    const star = F.starOf({ id: 'publicado:' + id, name: p.name });
    root.replaceChildren(back, h('div', 'screen__head mp-newhead', title), h('p', 'mp-post__by', 'por ' + p.author),
      h('div', 'mp-plan mp-plan--one',
        h('div', 'mp-plan__main', plan(scene, 'Mapa ' + p.name), inside.length > 0 && h('details', 'mp-insidebox', h('summary', '', 'O que vem dentro'), h('ul', 'mp-inside', ...inside.map(([text, n]) => h('li', '', h('b', '', String(n)), ' ' + text))))),
        h('div', 'mp-form mp-plan__opts mp-post',
          h('div', 'mp-post__go', go, star), p.desc && h('p', 'mp-post__desc', p.desc),
          h('dl', 'mp-facts', ...facts.flatMap(([k, v]) => [h('dt', '', k), h('dd', '', v)])),
          p.tags.length > 0 && group('Etiquetas', h('div', 'mp-chips', ...p.tags.map((t) => button(t, 'mp-chip', () => search(t))))),
          h('div', 'mp-row mp-row--btns', link, ...care))));
    K.bank.use('publicado:' + id);
  }

  Object.assign(K, { publish, postBox, postCard, postPage });
})();
