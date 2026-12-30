/* =====================================================================
   VORTEX | mapas-novo.js
   Página Novo mapa (Em branco, Prontos e Salvos) e a lista de lugares que aparece no
   painel do editor. Só é baixado quando alguém abre a aba Mapas. Os lugares de Prontos
   vêm de mapas-geradores.js; os exemplos de Salvos, de mapas-prontos.js e
   mapas-construcoes.js; as opções de tamanho e a linha de cada andar, de mapas-medidas.js.
   Índice: 1 Do modelo ao mapa · 2 Prévia · 3 Página · 4 Salvos · 5 Prontos · 6 Em branco
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const B = window.VORTEX_MAPAS_BANCO;
  const R = window.VORTEX_MAPAS_PRONTOS;
  const ART = window.VORTEX_MAPAS_ARTE;
  const K = window.VORTEX_MAPAS.kit;
  const { ctx, h, root, button, primary, ghost, icon, iconButton, field, textInput, numberInput, select, check, segmented, group, modal, run, report, fail, sizeText } = K;
  const { clamp } = M;

  /* ---------- 1. DO MODELO AO MAPA ---------- */
  // got: o que compose() devolve. Vira um mapa de verdade, com ids novos
  function sceneFrom(name, got) {
    const [first, ...rest] = got.floors;
    const scene = K.newScene(name, first.rows);
    scene.dark = got.dark;
    scene.back = got.back || '';
    scene.sources = got.sources || ['old'];
    scene.fog = { mode: 'explore' }; // um lugar pronto já nasce para ser explorado; Em branco, sem névoa
    const base = first.level || 0;
    const named = (f, order) => (f.name === M.autoName(f.level || 0) ? M.autoName(order) : f.name);
    Object.assign(scene.floors[0], { name: named(first, 0) }, first.tall && { tall: first.tall });
    if (rest.length) { // os outros andares são da construção, e não do mapa inteiro
      scene.groups = [{ id: 'g1', name: got.name || name || 'Estrutura 1', color: K.structColor([]), area: M.footprint(got.floors) }];
      rest.forEach((f, i) => { const order = (f.level || 0) - base; scene.floors.push(Object.assign({ id: 'f' + (i + 2), name: named(f, order), order, g: 'g1', rows: f.rows, bg: '', ox: 0, oy: 0 }, f.tall && { tall: f.tall })); });
      scene.floors.sort((a, b) => a.order - b.order);
    }
    let z = 0;
    got.floors.forEach((f, i) => f.items.forEach((it) => scene.items.push(Object.assign({}, it, { id: B.newId(), f: 'f' + (i + 1), l: 'cena', z: z++ }))));
    return scene;
  }
  // Construção guardada na biblioteca ou num pack, no mesmo formato dos exemplos. Do pack da própria pessoa, continua sendo dela
  const ownBuilding = (a, pack) => ({
    id: 'minha:' + a.id, name: a.name, about: 'Construção sua.', dark: a.data.dark, back: a.data.back, sources: pack && !pack.mine ? ['pack/' + pack.id] : a.data.sources || ['old'],
    floors: a.data.floors.map((f) => [f.name, () => R.filled(f.rows, f.items.map((o, i) => M.fullItem(o, { id: 'p' + i, z: i }))), f.level, f.tall])
  });
  const sizeOf = (rows) => rows[0].length + ' × ' + rows.length;
  const floorsText = (n) => ctx.plural(n, 'andar', 'andares').replace(' ', '\u00a0');
  function contents(scene) { // o que vem dentro: [[nome, quantos], ...] do mais comum para o menos
    const count = new Map();
    scene.items.forEach((it) => { const d = M.defOf(it); const name = d ? d.name : it.k === 'light' ? 'Luz' : ''; if (name) count.set(name, (count.get(name) || 0) + 1); });
    return Array.from(count).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR'));
  }

  /* ---------- 2. PRÉVIA ----------
     Desenha um andar no espaço que a página der.
     show({ scene, floorId, cover, grid, names, gm, near }): cover enche a área e corta as sobras; names são as salas; gm mostra
     também o que é segredo; near é [aproximação, x, y], com a casa que fica no meio da tela. seen() diz onde a planta fica, em
     { x, y, s: lado da casa } */
  function viewer(cls) {
    const canvas = h('canvas', cls);
    canvas.setAttribute('role', 'img');
    let paint = null;
    let now = null;
    let queued = false;
    let more = false;
    const redraw = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; if (canvas.isConnected) draw(); }); };
    function lay() {
      const ratio = window.devicePixelRatio || 1;
      const [w, hh] = [Math.round(canvas.clientWidth * ratio), Math.round(canvas.clientHeight * ratio)];
      if (!now || !w || !hh) return null;
      const floor = now.scene.floors.find((f) => f.id === now.floorId) || K.mainFloor(now.scene);
      const { cols, rows } = M.sizeOf(floor);
      const fits = now.cover ? Math.max(w / cols, hh / rows) : Math.min(w / cols, hh / rows);
      const quarter = ART.SIDE / 4;
      const [zoom, x, y] = now.near || [1];
      const px = !now.cover ? M.fitSide(fits * zoom, ratio) : ratio >= 2 ? Math.ceil(fits / quarter) * quarter : fits; // pixels da tela por casa
      const from = (room, side, mid) => (mid === undefined || side * px <= room ? (room - side * px) / 2 : clamp(room / 2 - mid * px, room - side * px, 0)) / ratio; // o que cabe fica no meio; o resto anda até a borda
      return { floor, ratio, w, hh, view: { x: from(w, cols, x), y: from(hh, rows, y), s: px / ratio } };
    }
    function draw() {
      const at = lay();
      if (!at) return;
      const { floor, ratio, w, hh, view } = at;
      if (canvas.width !== w || canvas.height !== hh) { canvas.width = w; canvas.height = hh; }
      const c = canvas.getContext('2d');
      paint = paint || M.createPainter(K.getImage, () => { more = true; });
      more = false;
      paint(c, now.scene, { view, ratio, floorId: floor.id, plain: true, noGrid: !now.grid, gm: now.gm, soft: true });
      if (now.names) label(c, now.names, view, ratio);
      if (more) redraw(); else if (now.cover) paint = null; // cartão pronto: solta a memória dos blocos
    }
    new ResizeObserver(redraw).observe(canvas);
    return { canvas, show(next) { now = Object.assign({}, now, next); redraw(); }, seen: () => (lay() || {}).view };
  }
  // Fila de desenhos pequenos: um por quadro, para a tela não travar com muitos
  const waiting = [];
  let working = false;
  function next() {
    const show = waiting.shift();
    working = Boolean(show);
    if (show) { show(); requestAnimationFrame(next); }
  }
  function queue(show) {
    waiting.push(show);
    if (!working) { working = true; requestAnimationFrame(next); }
  }
  /* Miniatura para um cartão: só é desenhada quando chega perto da tela. scene pode ser uma função, montada só
     nesse momento */
  const near = new IntersectionObserver((list) => list.forEach((e) => {
    if (!e.isIntersecting) return;
    near.unobserve(e.target);
    queue(jobs.get(e.target));
  }), { rootMargin: '300px 0px' });
  const jobs = new WeakMap();
  function miniature(scene, cls) {
    const view = viewer(cls || 'mp-thumb mp-mini');
    view.canvas.setAttribute('aria-hidden', 'true');
    jobs.set(view.canvas, () => view.show({ scene: typeof scene === 'function' ? scene() : scene, cover: true }));
    near.observe(view.canvas);
    return view.canvas;
  }
  function label(c, names, view, ratio) { // nome de cada sala numa plaquinha. A que ficaria em cima de outra não entra
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    const small = view.s < 9;
    c.font = '600 ' + (small ? 10 : 12) + 'px Figtree, system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const taken = [];
    names.forEach((n) => {
      const w = c.measureText(n.name).width + (small ? 8 : 14);
      const hh = small ? 15 : 20;
      const x = clamp(view.x + n.x * view.s, w / 2, c.canvas.width / ratio - w / 2);
      const y = view.y + n.y * view.s;
      if (taken.some(([a, b, half]) => Math.abs(x - a) < w / 2 + half && Math.abs(y - b) < hh)) return;
      taken.push([x, y, w / 2]);
      c.fillStyle = 'rgba(11, 22, 30, 0.84)';
      c.beginPath();
      if (c.roundRect) c.roundRect(x - w / 2, y - hh / 2, w, hh, 6); else c.rect(x - w / 2, y - hh / 2, w, hh);
      c.fill();
      c.fillStyle = '#ffffff';
      c.fillText(n.name, x, y + 1);
    });
  }

  /* ---------- 3. PÁGINA ---------- */
  const WAYS = [['', 'Em branco'], ['prontos', 'Prontos'], ['salvos', 'Salvos']];
  const OLD_WAYS = { construcoes: 'prontos', branco: '' }; // endereços de antes, que alguém pode ter guardado
  const memory = {}; // o que estava sendo procurado em Salvos
  function newPage(to, id) { // id: o gerador que já abre escolhido
    const way = to in OLD_WAYS ? OLD_WAYS[to] : to;
    const back = h('a', 'back-link', 'Voltar aos mapas');
    back.href = '#/mapas';
    const title = h('h1', '', 'Novo mapa');
    title.tabIndex = -1;
    const nav = h('nav', 'mp-tabs', ...WAYS.map(([w, text]) => {
      const a = h('a', '', text);
      a.href = '#/mapas/novo' + (w ? '/' + w : '');
      if (w === way) a.setAttribute('aria-current', 'page');
      return a;
    }));
    nav.setAttribute('aria-label', 'Jeitos de criar um mapa');
    const body = h('div', '');
    root.replaceChildren(back, h('div', 'screen__head mp-newhead', title), nav, body);
    ({ prontos: ready, salvos: saved }[way] || blankMap)(body, id);
  }

  /* ---------- 4. SALVOS ----------
     Os mapas da pessoa, os que ela copiou dos publicados, as construções que guardou e, no fim, os exemplos do site */
  function saved(body) {
    const F = K.search;
    const builds = async () => (await F.library()).filter((x) => x.type === 'construcao');
    const order = ['meu', 'construcao', 'exemplo'];
    const picture = (x) => {
      if (!x.card) return miniature(() => (x.asset ? sceneFrom(x.name, R.compose(ownBuilding(x.asset), {})) : F.sceneOf(x.def).scene), 'mp-ready__img');
      const img = h(x.card.thumb ? 'img' : 'span', 'mp-ready__img');
      if (x.card.thumb) { img.src = x.card.thumb; img.alt = ''; img.loading = 'lazy'; }
      return img;
    };
    const size = (x) => {
      if (x.card) return K.sizeOfCard(x.card.size);
      const floors = x.asset ? x.asset.data.floors : F.sceneOf(x.def).got.floors;
      return sizeText(floors[0].rows[0].length, floors[0].rows.length) + ' · ' + floorsText(floors.length);
    };
    body.replaceChildren(F.panel({
      memory, hint: 'Nome, sala, cena ou peça', empty: 'Nada aqui ainda.', types: order,
      sources: [{ when: 'now', get: F.myMaps }, { when: 'now', get: builds }, { when: 'now', get: F.examples }],
      extra: [button('Procurar em Mapas publicados', 'link-btn', () => ctx.go('mapas', 'publicados'))],
      sections: (list) => [['Meus mapas', (x) => x.card && !x.card.by], ['Mapas de outras pessoas', (x) => x.card && x.card.by]].concat(order.slice(1).map((t) => [F.TYPES[t].name, (x) => x.type === t]))
        .map(([name, is]) => [name, list.filter(is), 'mp-readies']).filter(([, some]) => some.length),
      act: (x) => { K.bank.use(x.id); return x.card ? openMine(x.card) : openPlace(x.asset ? ownBuilding(x.asset, x.pack) : x.def); },
      draw(x, act) {
        const b = button('', 'mp-ready', () => act(x));
        const tags = [x.card && x.card.by && 'Feito por ' + x.card.by, x.pack ? 'Do pack ' + x.pack.name : x.facts.pasta, x.facts.ambiente, x.def && x.def.use].filter(Boolean);
        b.append(picture(x), h('span', 'mp-ready__text',
          h('span', 'mp-card__name', x.name),
          h('span', 'mp-card__meta', size(x)),
          tags.length ? h('span', 'mp-tags', ...tags.map((t) => h('span', 'mp-tagline', t))) : null));
        return h('li', 'mp-readybox', b, F.starOf(x));
      }
    }).node);
  }
  // Um mapa da pessoa: abrir o próprio ou começar outro a partir dele
  async function openMine(card) {
    const scene = await K.fetchScene(card.id);
    const levels = M.heights(scene);
    const view = viewer('mp-view');
    const stack = K.levelStack('Andar que você está vendo', (order) => see(order));
    const see = (order) => { view.show({ floorId: levels.find((q) => q.order === order).floors[0].id }); if (levels.length > 1) stack.show(levels.map((q) => ({ id: q.order, name: q.name })), order); };
    view.canvas.setAttribute('aria-label', 'Mapa ' + card.name);
    const { dlg } = modal(card.name, [
      h('p', 'mp-card__meta', [K.sizeOfCard(card.size), card.by && 'Feito por ' + card.by, card.folder].filter(Boolean).join(' · ')),
      h('div', 'mp-viewbox', view.canvas, stack.node),
      h('p', 'block__hint', 'A cópia vira um mapa novo e este continua como está.')
    ], (done) => [
      ghost('Fechar', () => done()),
      ghost('Abrir este mapa', () => { done(); ctx.go('mapas', 'mapa/' + card.id); }),
      primary('Criar uma cópia', async () => { await K.saveNewMap(Object.assign(scene, { name: ('Cópia de ' + card.name).slice(0, 80) })); done(); })
    ]);
    dlg.classList.add('mp-dialog--wide');
    view.show({ scene });
    see(K.mainFloor(scene).order);
  }
  // Um exemplo ou uma construção guardada, com as mesmas opções dos geradores
  function openPlace(def) {
    let close = null;
    const { node, choose } = builder({ only: def, use: async (got, to) => { await K.saveNewMap(sceneFrom(to.name, got)); close(); } });
    const made = modal(def.name, [node], (done) => [ghost('Fechar', () => done()), primary('Usar este mapa', choose)]);
    close = made.close;
    made.dlg.classList.add('mp-dialog--full');
  }

  /* ---------- 5. PRONTOS ----------
     builder(o) monta a lista de lugares, a planta e as opções. Tem três usos:
       página   { start, maps, use }   lista, planta e opções lado a lado, com o botão que cria o mapa
       janela   { only, use }          um lugar só, sem a lista; quem chama põe o botão, ligado a choose
       editor   { shelf, extra, done, changed }   primeiro a lista, com o que está em Salvos no fim; depois as opções. A
                planta é o próprio mapa: changed(got) recebe o lugar a cada mudança e null quando a pessoa volta para a
                lista. extra são os botões do alto da lista; done, o botão que devolve a planta para a mão
     start: id do lugar que abre escolhido · maps: promessa com os mapas da pessoa, para pôr o lugar dentro de um deles
     use(got, { name, map }): o lugar montado e o mapa escolhido ('' é um mapa novo)
     Devolve { node, choose, pick, turn, again }. */
  const STATES = [['uso', 'Em uso'], ['abandonada', 'Abandonado'], ['alerta', 'Em alerta']];
  // Quatro medidas em volta da que o lugar costuma ter
  const sizesOf = (def) => [['Pequeno', 0.8], ['Médio', 1], ['Grande', 1.35], ['Enorme', 1.8]]
    .map(([name, k]) => [name, clamp(Math.round(def.cols * k), def.min, def.max), clamp(Math.round(def.rows * k), def.min, def.max)])
    .filter((x, i, all) => all.findIndex((y) => y[1] === x[1] && y[2] === x[2]) === i);
  const luck = () => Math.floor(Math.random() * 1e6);
  const startOf = (def, seed) => ({ cols: def.cols, rows: def.rows, floors: def.floors, rooms: def.rooms, water: def.water, kind: def.kinds && def.kinds[0].id, seed });
  function builder(o) {
    const F = K.search;
    const base = o.only ? [o.only] : R.GENERATORS.concat(o.shelf ? R.EXAMPLES : []);
    const own = new Map(); // as guardadas pela pessoa: { id: molde }
    const lines = new Map(); // botões da lista: { id: botão }
    const v = { id: '', floors: [], furniture: 'completa', doors: 'projeto', state: 'uso', turn: 0, flip: false, look: 0, name: '', map: '', make: {} };
    let maps = [];
    let got = null;
    let round = 0; // cada troca de planta; os estados de uma planta que já saiu da tela não são desenhados
    const defOf = (id) => own.get(id) || base.find((d) => d.id === id);
    const defNow = () => defOf(v.id);
    const view = o.shelf ? null : viewer('mp-view');
    const states = STATES.map(([id, text]) => {
      const small = viewer('mp-state3__img');
      const b = button('', 'mp-state3', () => { v.state = id; update(); });
      b.append(small.canvas, h('span', '', text));
      small.canvas.setAttribute('aria-hidden', 'true');
      return { id, b, small };
    });
    const stateBox = h('div', 'mp-states', ...states.map((s) => s.b));
    const title = h('h2', 'mp-plan__name');
    const size = h('span', 'mp-card__meta');
    const about = h('p', 'block__hint');
    const things = h('ul', 'mp-inside');
    const inside = h('details', 'mp-insidebox', h('summary', '', 'O que vem dentro'), things);
    const stack = K.levelStack('Andar que você está vendo', (i) => { v.look = i; update(); });
    const side = h('div', 'mp-form mp-plan__opts');
    const floorList = h('ul', 'mp-flrs');
    let whole = null; // o lugar com todos os andares: { id, floors }. É de onde saem as plantas dos que a pessoa tirou
    const go = h('div', 'mp-plan__go');
    const other = button(icon('dice'), 'btn btn--ghost btn--sm mp-plan__luck', () => { v.make.seed = luck(); options(); update(); });
    other.append('Sortear outro');
    other.title = 'Mesmo tipo e mesma medida, com outra planta';
    const choose = () => o.use(got, { name: v.name || got.name, map: v.map });
    const composeAs = (patch) => R.compose(defNow(), Object.assign({}, v, { floors: v.floors.length ? v.floors : null }, patch));

    // Refaz a planta e os três estados
    function update() {
      const def = defNow();
      got = composeAs({});
      v.look = clamp(v.look, 0, got.floors.length - 1);
      got.name = def.name;
      const f = got.floors[v.look];
      const scene = sceneFrom(def.name, got);
      title.textContent = def.name;
      size.textContent = sizeText(f.rows[0].length, f.rows.length);
      about.textContent = [def.about, def.foes && 'Combina com: ' + def.foes.join(', ') + '. Nenhuma criatura entra sozinha no mapa.'].filter(Boolean).join(' ');
      things.replaceChildren(...contents(scene).map(([name, n]) => h('li', '', h('b', '', String(n)), ' ' + name)));
      if (view) {
        view.canvas.setAttribute('aria-label', 'Planta de ' + def.name + ', ' + f.name + (f.names.length ? '. Salas: ' + f.names.map((n) => n.name).join(', ') : ''));
        view.show({ scene, floorId: 'f' + (v.look + 1), names: f.names });
        stack.show(got.floors.length > 1 ? got.floors.map((x, i) => ({ id: i, name: x.name, level: x.level || 0 })).sort((a, b) => a.level - b.level) : [], v.look);
      }
      const mine = ++round;
      states.forEach((s) => {
        s.b.setAttribute('aria-pressed', String(s.id === v.state));
        queue(() => { if (mine === round) s.small.show({ scene: sceneFrom(def.name, composeAs({ state: s.id })), cover: true }); });
      });
      K.soon(listFloors); // a troca pode ter vindo de um campo que a pessoa acabou de deixar com um clique na lista
      if (o.shelf) o.changed(got);
    }
    /* Os andares do lugar, do mais alto ao mais baixo. Num gerador eles entram um a um; num exemplo já vêm todos, e o olho
       tira os que não interessam. O clique numa linha mostra o andar na planta */
    function listFloors() {
      const def = defNow();
      if (!def || !(def.make ? def.floors : def.floors.length > 1)) return;
      const see = (i) => (view && i >= 0 ? () => { v.look = i; update(); } : null);
      const high = (a, b) => b.level - a.level;
      const rowOf = (f, i, more) => ({ level: f.level || 0, node: K.floorRow(Object.assign({ name: f.name, plan: K.planOf(f.rows, f.items), on: Boolean(view) && i === v.look, pick: see(i) }, more)) });
      if (def.make) {
        const n = got.floors.length;
        const count = (to) => () => { v.make.floors = to; v.floors = []; v.look = to > n ? to - 1 : Math.min(v.look, to - 1); update(); };
        const rows = got.floors.map((f, i) => rowOf(f, i, { after: i && i === n - 1 ? [iconButton('trash', 'Tirar ' + f.name, count(n - 1))] : [] })).sort(high).map((x) => x.node);
        const plus = button(icon('plus'), 'mp-flr__add', count(n + 1));
        plus.append(def.down ? 'Novo subsolo' : 'Novo andar');
        if (n < 6) rows.splice(def.down ? rows.length : 0, 0, h('li', '', plus));
        K.refill(floorList, rows);
        return;
      }
      if (!whole || whole.id !== v.id) whole = { id: v.id, floors: R.compose(def, {}).floors };
      const on = (i) => !v.floors.length || v.floors[i];
      const place = (i) => def.floors.slice(0, i).filter((_, j) => on(j)).length; // a posição dele entre os que entram
      const flip = (i) => () => {
        const next = def.floors.map((_, j) => (j === i ? !on(j) : on(j)));
        if (!next.some(Boolean)) throw fail('Deixe pelo menos um andar.');
        v.floors = next.every(Boolean) ? [] : next;
        update();
      };
      K.refill(floorList, whole.floors.map((f, i) => rowOf(f, on(i) ? place(i) : -1, { off: !on(i), before: [iconButton(on(i) ? 'eye' : 'eyeoff', (on(i) ? 'Tirar ' : 'Pôr ') + f.name, flip(i))] })).sort(high).map((x) => x.node));
    }
    function pick(id) {
      const def = defOf(id);
      Object.assign(v, { id, floors: [], look: 0, name: '', turn: 0, flip: false });
      if (def.make) v.make = startOf(def, luck());
      lines.forEach((b, x) => b.setAttribute('aria-pressed', String(x === id)));
      other.hidden = !def.make;
      options();
      update();
      if (o.shelf) show(true);
    }
    const turn = (flip) => { if (flip) { v.flip = !v.flip; if (v.turn % 2) v.turn = (v.turn + 2) % 4; } else v.turn = (v.turn + 1) % 4; update(); };
    function options() {
      const def = defNow();
      const set = (key) => (value) => { v[key] = value; update(); };
      const make = (key) => (value) => { v.make[key] = value; v.floors = []; update(); };
      const chips = (label, list, on, fn) => group(label, h('div', 'mp-chips', ...list.map(([id, name]) => {
        const b = button(name, 'mp-chip', () => { fn(id); options(); });
        b.setAttribute('aria-pressed', String(on(id)));
        return b;
      })));
      const parts = [];
      if (def.make) {
        const whole = (key) => (n) => make(key)(Math.round(n));
        if (def.kinds) parts.push(chips('Tipo', def.kinds.map((k) => [k.id, k.name]), (id) => id === v.make.kind, make('kind')));
        parts.push(K.sizePicker(v.make, { min: def.min, max: def.max, sizes: sizesOf(def), changed: () => { v.floors = []; update(); } }).node);
        if (def.floors) parts.push(group('Andares', h('div', '', floorList)));
        if (def.rooms) parts.push(field('Salas', numberInput(v.make.rooms, 2, 30, 1, whole('rooms'))));
        if (def.water !== undefined) parts.push(check('Com água', v.make.water, make('water')));
      } else if (def.floors.length > 1) parts.push(group('Andares que entram', h('div', '', floorList)));
      parts.push(segmented('Mobília', [['completa', 'Completa'], ['cobertura', 'Só cobertura'], ['vazia', 'Vazia']], v.furniture, set('furniture')));
      parts.push(segmented('Portas', [['projeto', 'Do projeto'], ['abertas', 'Abertas'], ['trancadas', 'Trancadas']], v.doors, set('doors')));
      parts.push(group('Posição', h('div', 'mp-two', ghost('Girar 90°', () => turn(false)), ghost('Espelhar', () => turn(true)))));
      if (def.make) parts.push(field('Número do sorteio', numberInput(v.make.seed, 0, 999999, 1, (n) => make('seed')(Math.round(n))), 'O mesmo número dá sempre o mesmo lugar.'), ghost('Guardar em Salvos', keep));
      K.refill(side, parts);
      if (o.maps) K.refill(go, [
        !v.map && field('Nome do mapa', textInput(v.name || def.name, (t) => { v.name = t; })),
        maps.length > 0 && field('Onde pôr', select([['', 'Num mapa novo']].concat(maps.map((m) => [m.id, 'No mapa ' + m.name])), v.map, (id) => { v.map = id; options(); })),
        button(v.map ? 'Escolher o lugar no mapa' : 'Criar mapa', 'btn btn--primary', choose)].filter(Boolean));
    }
    async function keep() { // guarda a planta do jeito que está, sem criar um mapa
      const name = v.name || got.name;
      const floors = got.floors.map((f) => ({ name: f.name, level: f.level, rows: f.rows, items: f.items.map((it) => M.slimItem(it, ['id', 'z'])) }));
      await K.bank.saveAsset({ kind: 'build', name, folder: '', thumb: K.sceneThumb(sceneFrom(name, got)), data: { dark: got.dark, back: got.back || '', floors } });
      if (places) places.again();
      ctx.toast(name + ' está em Salvos.');
    }
    const idOf = (x) => (x.asset ? 'minha:' + x.asset.id : x.def.id);
    const saved = async () => {
      const list = (await F.library()).filter((x) => x.type === 'construcao');
      list.forEach((x) => own.set(idOf(x), ownBuilding(x.asset, x.pack)));
      if (own.has(o.start) && !v.id) pick(o.start);
      return list;
    };
    const placesOf = (list) => { // a lista, um bloco para cada ambiente; no editor, o que está em Salvos vem depois
      const kinds = list.filter((x) => x.type === 'gerador');
      return Array.from(new Set(kinds.map((x) => x.facts.ambiente))).map((env) => [env, kinds.filter((x) => x.facts.ambiente === env)])
        .concat(['construcao', 'exemplo'].map((t) => [F.TYPES[t].name, list.filter((x) => x.type === t)]))
        .filter(([, some]) => some.length).map(([name, some]) => [name, some, 'mp-places']);
    };
    const places = o.only ? null : F.panel({
      compact: true, extra: o.extra, hint: 'Buscar lugar', empty: 'Nenhum lugar com esse nome.', types: ['gerador'].concat(o.shelf ? ['construcao', 'exemplo'] : []),
      sources: [{ when: 'now', get: F.generators }].concat(o.shelf ? [{ when: 'now', get: saved }, { when: 'now', get: F.examples }] : []),
      act: (x) => { K.bank.use(x.id); pick(idOf(x)); },
      sections: placesOf,
      draw(x, act) {
        const id = idOf(x);
        const b = button('', 'mp-place', () => act(x));
        const floor = x.asset ? x.asset.data.floors[0].rows : x.def.make ? null : F.sceneOf(x.def).got.floors[0].rows;
        const picture = () => (x.asset ? sceneFrom(x.name, R.compose(ownBuilding(x.asset), {})) : x.def.make ? sceneFrom(x.name, R.compose(x.def, { make: startOf(x.def, 1) })) : F.sceneOf(x.def).scene);
        b.append(miniature(picture, 'mp-place__img'), h('span', 'mp-place__text', h('strong', '', x.name), h('small', '', floor ? sizeOf(floor) + ' · ' + x.facts.andares.replace(' ', '\u00a0') : x.def.about)));
        b.setAttribute('aria-pressed', String(id === v.id));
        lines.set(id, b);
        return h('li', 'mp-placebox', b, F.starOf(x));
      }
    });
    if (!o.shelf) pick(base.some((d) => d.id === o.start) ? o.start : base[0].id);
    if (o.maps) o.maps.then((all) => { maps = all; if (all.length) options(); }).catch(report);
    if (o.only) return { node: h('div', 'mp-plan mp-plan--one', h('div', 'mp-plan__main', h('div', 'mp-plan__head', size), h('div', 'mp-viewbox', view.canvas, stack.node), stateBox, about, inside), side), choose }; // o nome já é o título da janela
    if (!o.shelf) {
      return { node: h('div', 'mp-plan', h('div', 'mp-plan__side', places.node),
        h('div', 'mp-plan__main', h('div', 'mp-plan__head', title, size, other), h('div', 'mp-viewbox', view.canvas, stack.node), stateBox, go, about, inside), side), choose };
    }
    // No editor: a lista e, com um lugar escolhido, as opções dele no lugar dela
    const list = places.node;
    const back = button(icon('back'), 'link-btn mp-backline', () => { v.id = ''; lines.forEach((b) => b.setAttribute('aria-pressed', 'false')); show(false); o.changed(null); });
    back.append('Todos os lugares');
    const chosen = h('div', 'mp-form', back, h('div', 'mp-plan__head', title, size, other), about, o.done, stateBox, side, inside);
    function show(open) { list.hidden = open; chosen.hidden = !open; }
    show(false);
    return { node: h('div', 'mp-shelf', list, chosen), pick: (id) => { if (defOf(id)) pick(id); else o.start = id; }, turn, again: () => places.again(), now: () => (v.id ? got : null) };
  }
  function ready(body, start) {
    body.replaceChildren(builder({
      start, maps: K.bank.maps(),
      async use(got, to) {
        if (!to.map) return K.saveNewMap(sceneFrom(to.name, got));
        K.pending = { map: to.map, build: got };
        return ctx.go('mapas', 'mapa/' + to.map);
      }
    }).node);
  }

  /* ---------- 6. EM BRANCO ---------- */
  function blankMap(body) {
    const v = { name: '', cols: 30, rows: 20, ground: '' };
    const view = viewer('mp-view');
    const says = h('p', 'mp-panel__size');
    const rowsNow = () => M.emptyRows(v.cols, v.rows).map((r) => (v.ground ? v.ground.repeat(r.length) : r));
    const show = () => {
      says.textContent = sizeText(v.cols, v.rows);
      view.canvas.setAttribute('aria-label', 'Mapa vazio de ' + sizeText(v.cols, v.rows));
      view.show({ scene: K.newScene('', rowsNow()), grid: true });
    };
    const size = K.sizePicker(v, { changed: show });
    const grow = (side, dir) => { // os botões em volta da planta mudam a medida de 5 em 5 casas
      const key = side === 'r' ? 'cols' : 'rows';
      v[key] = clamp(v[key] + dir * 5, M.MIN_SIDE, M.MAX_SIDE);
      size.sync();
      show();
    };
    const official = [{ id: '', name: 'Vazio', thumb: () => h('span', 'mp-thumb mp-thumb--none') }].concat(Object.entries(ART.FLOORS).map(([id, f]) => ({ id, name: f.name, thumb: () => K.materialThumb(id) })));
    const ground = h('div', '');
    const showGround = (own) => ground.replaceChildren(group('Chão', K.tiles(official.concat(own), v.ground, (ch) => { v.ground = ch; show(); })));
    K.search.library().then((list) => { // e os que a pessoa desenhou, que chegam do banco
      const own = list.filter((x) => x.type === 'piso').map((x) => ({ id: x.mat, name: x.name, thumb: () => K.materialThumb(x.mat) }));
      if (own.length) K.soon(() => showGround(own));
    }).catch(report);
    const create = h('button', 'btn btn--primary', 'Criar mapa');
    const form = h('form', 'mp-blank',
      h('div', 'mp-form',
        field('Nome', textInput('', (t) => { v.name = t; }, { placeholder: 'Ex.: Galpão do Porto' })),
        size.node,
        ground),
      h('div', 'mp-blank__side', K.sidePicker(h('div', 'mp-viewbox', view.canvas), grow, ['r', 'b']), h('div', 'mp-plan__go', says, create)));
    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      if (document.activeElement && form.contains(document.activeElement)) document.activeElement.blur();
      run(() => K.saveNewMap(K.newScene(v.name || 'Mapa sem nome', rowsNow())))();
    });
    body.replaceChildren(form);
    showGround([]);
    show();
  }

  Object.assign(K, { sceneFrom, contents, viewer, miniature, openPlace, ownBuilding, newPage, builder });
})();
