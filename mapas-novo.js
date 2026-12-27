/* =====================================================================
   VORTEX | mapas-novo.js
   Página Novo mapa (Mapas prontos, Construções e Em branco), a tela de construções
   que o editor também abre, e as Dimensões. Só é baixado quando alguém abre a aba
   Mapas. Os modelos vêm de mapas-prontos.js e mapas-construcoes.js; as peças de
   tela, de VORTEX_MAPAS.kit.
   Índice: 1 Do modelo ao mapa · 2 Prévia · 3 Página · 4 Mapas prontos
           5 Construções · 6 Em branco · 7 Dimensões
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const B = window.VORTEX_MAPAS_BANCO;
  const R = window.VORTEX_MAPAS_PRONTOS;
  const ART = window.VORTEX_MAPAS_ARTE;
  const K = window.VORTEX_MAPAS.kit;
  const { ctx, h, root, button, primary, ghost, icon, field, textInput, numberInput, select, check, row, segmented, group, modal, ask, run, report, fail, metres, sizeText } = K;
  const { clamp } = M;

  /* ---------- 1. DO MODELO AO MAPA ---------- */
  // got: o que compose() devolve. Vira um mapa de verdade, com ids novos
  function sceneFrom(name, got) {
    const scene = K.newScene(name, got.floors);
    scene.dark = got.dark;
    scene.back = got.back || '';
    let z = 0;
    got.floors.forEach((f, i) => f.items.forEach((it) => scene.items.push(Object.assign({}, it, { id: B.newId(), f: 'f' + (i + 1), l: 'cena', z: z++ }))));
    return scene;
  }
  // Construção guardada na biblioteca, no mesmo formato das que vêm prontas
  const ownBuilding = (a) => ({
    id: 'minha:' + a.id, name: a.name, about: 'Construção sua.', dark: a.data.dark, back: a.data.back,
    floors: a.data.floors.map((f) => [f.name, () => ({ g: f.rows.map((r) => r.split('')), items: f.items.map((o, i) => M.fullItem(o, { id: 'p' + i, z: i })), names: [] }), f.level])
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
     show({ scene, floorId, cover, grid, names }): cover enche a área e corta as sobras; names são as salas */
  function viewer(cls) {
    const canvas = h('canvas', cls);
    canvas.setAttribute('role', 'img');
    let paint = null;
    let now = null;
    let queued = false;
    let more = false;
    const redraw = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; if (canvas.isConnected) draw(); }); };
    function draw() {
      const ratio = window.devicePixelRatio || 1;
      const [w, hh] = [Math.round(canvas.clientWidth * ratio), Math.round(canvas.clientHeight * ratio)];
      if (!now || !w || !hh) return;
      if (canvas.width !== w || canvas.height !== hh) { canvas.width = w; canvas.height = hh; }
      const floor = now.scene.floors.find((f) => f.id === now.floorId) || K.mainFloor(now.scene);
      const { cols, rows } = M.sizeOf(floor);
      const fits = now.cover ? Math.max(w / cols, hh / rows) : Math.min(w / cols, hh / rows);
      const quarter = ART.SIDE / 4;
      const px = !now.cover ? M.fitSide(fits, ratio) : ratio >= 2 ? Math.ceil(fits / quarter) * quarter : fits; // pixels da tela por casa
      const view = { x: (w - cols * px) / 2 / ratio, y: (hh - rows * px) / 2 / ratio, s: px / ratio };
      const c = canvas.getContext('2d');
      paint = paint || M.createPainter(K.getImage, () => { more = true; });
      more = false;
      paint(c, now.scene, { view, ratio, floorId: floor.id, plain: true, noGrid: !now.grid });
      if (now.names) label(c, now.names, view, ratio);
      if (more) redraw(); else if (now.cover) paint = null; // cartão pronto: solta a memória dos blocos
    }
    new ResizeObserver(redraw).observe(canvas);
    return { canvas, show(next) { now = Object.assign({}, now, next); redraw(); } };
  }
  /* Miniatura para um cartão: só é desenhada quando chega perto da tela, e uma por quadro, para a lista
     abrir na hora mesmo com muitos mapas. scene pode ser uma função, montada só nesse momento */
  const waiting = [];
  let working = false;
  function next() {
    const show = waiting.shift();
    working = Boolean(show);
    if (show) { show(); requestAnimationFrame(next); }
  }
  const near = new IntersectionObserver((list) => list.forEach((e) => {
    if (!e.isIntersecting) return;
    near.unobserve(e.target);
    waiting.push(jobs.get(e.target));
    if (!working) { working = true; requestAnimationFrame(next); }
  }), { rootMargin: '300px 0px' });
  const jobs = new WeakMap();
  function miniature(scene, cls) {
    const view = viewer(cls || 'mp-thumb mp-mini');
    view.canvas.setAttribute('aria-hidden', 'true');
    jobs.set(view.canvas, () => view.show({ scene: typeof scene === 'function' ? scene() : scene, cover: true }));
    near.observe(view.canvas);
    return view.canvas;
  }
  function label(c, names, view, ratio) { // nome de cada sala numa plaquinha
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    const small = view.s < 9;
    c.font = '600 ' + (small ? 10 : 12) + 'px Figtree, system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    names.forEach((n) => {
      const w = c.measureText(n.name).width + (small ? 8 : 14);
      const hh = small ? 15 : 20;
      const x = clamp(view.x + n.x * view.s, w / 2, c.canvas.width / ratio - w / 2);
      const y = view.y + n.y * view.s;
      c.fillStyle = 'rgba(11, 22, 30, 0.84)';
      c.beginPath();
      if (c.roundRect) c.roundRect(x - w / 2, y - hh / 2, w, hh, 6); else c.rect(x - w / 2, y - hh / 2, w, hh);
      c.fill();
      c.fillStyle = '#ffffff';
      c.fillText(n.name, x, y + 1);
    });
  }

  /* ---------- 3. PÁGINA ---------- */
  const WAYS = [['', 'Mapas prontos'], ['construcoes', 'Construções'], ['branco', 'Em branco']];
  const memory = {}; // o que estava sendo procurado nos mapas prontos
  function newPage(way, id) { // id: a construção que já abre escolhida
    const make = { '': readyMaps, construcoes: buildings, branco: blankMap }[way] || readyMaps;
    const back = h('a', 'back-link', 'Voltar aos mapas');
    back.href = '#/mapas';
    const title = h('h1', '', 'Novo mapa');
    title.tabIndex = -1;
    const counts = { '': R.MAPS.length, construcoes: R.BUILDINGS.length + R.GENERATORS.length };
    const nav = h('nav', 'mp-tabs', ...WAYS.map(([id, text]) => {
      const a = h('a', '', text, counts[id] ? h('span', 'mp-tabs__n', String(counts[id])) : null);
      a.href = '#/mapas/novo' + (id ? '/' + id : '');
      if (id === way) a.setAttribute('aria-current', 'page');
      return a;
    }));
    nav.setAttribute('aria-label', 'Jeitos de criar um mapa');
    const body = h('div', '');
    root.replaceChildren(back, h('div', 'screen__head mp-newhead', title), nav, body);
    make(body, id);
  }

  /* ---------- 4. MAPAS PRONTOS ---------- */
  function readyMaps(body) {
    const F = K.search;
    body.replaceChildren(F.panel({
      memory, hint: 'Buscar por nome, cena, criatura ou peça', empty: 'Nenhum mapa pronto.', types: ['mapa'],
      sources: [{ when: 'now', get: F.readyMaps }], sections: (list) => [['', list, 'mp-readies']],
      act: (x) => { K.bank.use(x.id); previewReady(x.def); },
      draw(x, act) {
        const { scene } = F.sceneOf(x.def);
        const { cols, rows } = M.sizeOf(K.mainFloor(scene));
        const b = button('', 'mp-ready', () => act(x));
        b.append(miniature(scene, 'mp-ready__img'), h('span', 'mp-ready__text',
          h('span', 'mp-card__name', x.name),
          h('span', 'mp-card__meta', sizeText(cols, rows) + ' · ' + floorsText(scene.floors.length)),
          h('span', 'mp-tags', h('span', 'mp-tagline', x.facts.ambiente), h('span', 'mp-tagline', x.def.use))));
        return h('li', 'mp-readybox', b, F.starOf(x));
      }
    }).node);
  }
  // Prévia grande de um mapa pronto
  function previewReady(def) {
    const { scene } = K.search.sceneOf(def);
    const { cols, rows } = M.sizeOf(K.mainFloor(scene));
    const view = viewer('mp-view');
    const inside = contents(scene);
    const entries = scene.items.filter((it) => it.k === 'entry');
    view.canvas.setAttribute('aria-label', 'Mapa ' + def.name);
    const things = h('ul', 'mp-inside', ...inside.map(([name, n]) => h('li', '', h('b', '', String(n)), ' ' + name)));
    const { dlg } = modal(def.name, [
      h('p', 'mp-card__meta', [sizeText(cols, rows), floorsText(scene.floors.length), def.tag || def.env, def.use].join(' · ')),
      h('p', '', def.about),
      h('div', 'mp-viewbox', view.canvas),
      h('div', 'mp-row mp-row--mid',
        scene.floors.length > 1 && segmented('Andar', scene.floors.map((f) => [f.id, f.name]), scene.shown, (id) => view.show({ floorId: id })),
        check('Mostrar a grade', false, (v) => view.show({ grid: v }))),
      h('h3', 'mp-sub', 'O que vem dentro'),
      things,
      entries.length ? h('p', 'block__hint', 'Pontos de entrada: ' + entries.map((it) => it.name).join('; ') + '.') : '',
      h('p', 'block__hint', 'Combina com: ' + def.foes.join(', ') + '. Nenhuma criatura entra sozinha no mapa.')
    ].filter(Boolean), (done) => [ghost('Fechar', () => done()), primary('Usar este mapa', async () => { await K.saveNewMap(sceneFrom(def.name, R.compose(def, {}))); done(); })]);
    dlg.classList.add('mp-dialog--wide');
    view.show({ scene });
  }

  /* ---------- 5. CONSTRUÇÕES ----------
     builder({ start, maps, open, use }) monta a tela e devolve { node, choose }. start: id da construção que abre escolhida.
     open: já existe um mapa aberto, então não pergunta destino nem nome, e quem chama põe o botão que confirma, ligado a choose.
     use(got, { name, map }) recebe a construção pronta e o mapa escolhido ('' é um mapa novo) */
  const STATES = [['uso', 'Em uso'], ['abandonada', 'Abandonada'], ['alerta', 'Em alerta']];
  function builder(o) {
    const F = K.search;
    const base = R.BUILDINGS.concat(R.GENERATORS);
    const own = new Map(); // as guardadas pela pessoa: { id: molde }
    const lines = new Map(); // botões da lista: { id: botão }
    const v = { id: base[0].id, floors: [], state: 'uso', furniture: 'completa', doors: 'projeto', turn: 0, flip: false, look: 0, name: '', map: '', make: {} };
    let maps = [];
    let got = null;
    const defOf = (id) => own.get(id) || base.find((d) => d.id === id);
    const defNow = () => defOf(v.id);
    const view = viewer('mp-view');
    const states = STATES.map(([id, text]) => {
      const small = viewer('mp-state3__img');
      const b = button('', 'mp-state3', () => { v.state = id; options(); update(); });
      b.append(small.canvas, h('span', '', text));
      small.canvas.setAttribute('aria-hidden', 'true');
      return { id, b, small };
    });
    const title = h('h2', 'mp-plan__name');
    const size = h('span', 'mp-card__meta');
    const about = h('p', 'block__hint');
    const floorTabs = h('div', 'mp-plan__floors');
    const side = h('div', 'mp-form mp-plan__opts');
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
      about.textContent = def.about || '';
      view.canvas.setAttribute('aria-label', 'Planta de ' + def.name + ', ' + f.name + (f.names.length ? '. Salas: ' + f.names.map((n) => n.name).join(', ') : ''));
      view.show({ scene, floorId: 'f' + (v.look + 1), names: f.names });
      const tabs = got.floors.map((x) => x.name).concat(v.look).join('|');
      if (tabs !== floorTabs.dataset.now) { // só troca os botões quando mudam: o clique num deles pode estar no meio
        floorTabs.dataset.now = tabs;
        K.refill(floorTabs, got.floors.length > 1 ? [segmented('Vendo o andar', got.floors.map((x, i) => [i, x.name]), v.look, (i) => { v.look = i; update(); })] : []);
      }
      states.forEach((s) => {
        s.b.setAttribute('aria-pressed', String(s.id === v.state));
        s.small.show({ scene: sceneFrom(def.name, composeAs({ state: s.id })), cover: true });
      });
    }
    function pick(id) {
      const def = defOf(id);
      Object.assign(v, { id, floors: [], look: 0, name: '', turn: 0, flip: false });
      if (def.make) v.make = { cols: def.cols, rows: def.rows, floors: def.floors, rooms: def.rooms, water: def.water, kind: def.kinds && def.kinds[0].id, seed: Math.floor(Math.random() * 1e6) };
      lines.forEach((b, x) => b.setAttribute('aria-pressed', String(x === id)));
      options();
      update();
    }
    function options() {
      const def = defNow();
      const set = (key) => (value) => { v[key] = value; update(); };
      const make = (key) => (value) => { v.make[key] = value; v.floors = []; update(); };
      const parts = [];
      if (def.make) {
        const whole = (key) => (n) => make(key)(Math.round(n));
        if (def.kinds) parts.push(field('Tipo de prédio', select(def.kinds.map((k) => [k.id, k.name]), v.make.kind, make('kind'))));
        parts.push(row(field('Largura', numberInput(v.make.cols, def.min, def.max, 1, whole('cols'))), field('Altura', numberInput(v.make.rows, def.min, def.max, 1, whole('rows')))));
        if (def.floors) parts.push(field('Andares', numberInput(v.make.floors, 1, 6, 1, whole('floors'))));
        if (def.rooms) parts.push(field('Salas', numberInput(v.make.rooms, 2, 30, 1, whole('rooms'))));
        if (def.water !== undefined) parts.push(check('Com poças de água', v.make.water, make('water')));
        parts.push(row(field('Semente', numberInput(v.make.seed, 0, 999999, 1, whole('seed')), 'O mesmo número dá sempre o mesmo lugar.'), h('div', 'mp-row__end', ghost('Sortear outro', () => { v.make.seed = Math.floor(Math.random() * 1e6); options(); update(); }))));
      } else if (def.floors.length > 1) {
        const on = (i) => !v.floors.length || v.floors[i];
        parts.push(group('Andares', h('div', 'mp-chips', ...def.floors.map(([name], i) => {
          const b = button(name, 'mp-chip', () => {
            const next = def.floors.map((_, j) => (j === i ? !on(j) : on(j)));
            if (!next.some(Boolean)) throw fail('Deixe pelo menos um andar marcado.');
            v.floors = next.every(Boolean) ? [] : next;
            options();
            update();
          });
          b.setAttribute('aria-pressed', String(on(i)));
          return b;
        }))));
      }
      parts.push(segmented('Estado', STATES, v.state, set('state')));
      parts.push(segmented('Mobília', [['completa', 'Completa'], ['cobertura', 'Só cobertura'], ['vazia', 'Vazia']], v.furniture, set('furniture')));
      parts.push(segmented('Portas', [['projeto', 'Do projeto'], ['abertas', 'Abertas'], ['trancadas', 'Trancadas']], v.doors, set('doors')));
      parts.push(group('Posição', h('div', 'mp-two', ghost('Girar 90°', () => { v.turn = (v.turn + 1) % 4; update(); }), ghost('Espelhar', () => { v.flip = !v.flip; if (v.turn % 2) v.turn = (v.turn + 2) % 4; update(); }))));
      if (!o.open) {
        parts.push(field('Destino', select([['', 'Um mapa novo']].concat(maps.map((m) => [m.id, 'No mapa ' + m.name])), v.map, (id) => { v.map = id; options(); })));
        if (!v.map) parts.push(field('Nome do mapa', textInput(v.name || def.name, (t) => { v.name = t; })));
        parts.push(button(v.map ? 'Escolher o lugar no mapa' : 'Criar mapa', 'btn btn--primary', choose));
      }
      K.refill(side, parts);
    }
    const idOf = (x) => (x.asset ? 'minha:' + x.asset.id : x.def.id);
    const saved = async () => {
      const list = (await F.library()).filter((x) => x.type === 'construcao');
      list.forEach((x) => own.set(idOf(x), ownBuilding(x.asset)));
      if (own.has(o.start) && v.id !== o.start) pick(o.start);
      return list;
    };
    const places = F.panel({
      compact: true, hint: 'Buscar construção, sala ou peça', empty: 'Nenhuma construção.', types: ['construcao'],
      sources: [{ when: 'now', get: F.buildings }, { when: 'now', get: saved }],
      act: (x) => { K.bank.use(x.id); pick(idOf(x)); },
      sections: (list) => [['Construções', (x) => !x.asset && !x.def.make], ['Geradores', (x) => !x.asset && x.def.make], ['Suas construções', (x) => x.asset]]
        .map(([name, is]) => [name, list.filter(is), 'mp-places']).filter(([, some]) => some.length),
      draw(x, act) {
        const id = idOf(x);
        const b = button('', 'mp-place', () => act(x));
        const floor = x.asset ? x.asset.data.floors[0].rows : x.def.make ? null : F.sceneOf(x.def).got.floors[0].rows;
        b.append(icon('build'), h('span', 'mp-place__text', h('strong', '', x.name), h('small', '', floor ? sizeOf(floor) + ' · ' + x.facts.andares.replace(' ', '\u00a0') : 'Tamanho livre')));
        b.setAttribute('aria-pressed', String(id === v.id));
        lines.set(id, b);
        return h('li', 'mp-placebox', b, F.starOf(x));
      }
    });
    pick(base.some((d) => d.id === o.start) ? o.start : v.id);
    o.maps.then((all) => { maps = all; if (all.length) options(); }).catch(report);
    const node = h('div', 'mp-plan',
      h('div', 'mp-plan__side', places.node),
      h('div', 'mp-plan__main', h('div', 'mp-plan__head', title, size), h('div', 'mp-viewbox', view.canvas, floorTabs), h('div', 'mp-states', ...states.map((s) => s.b)), about),
      side);
    return { node, choose };
  }
  function buildings(body, start) {
    body.replaceChildren(builder({
      start, maps: K.bank.maps(),
      async use(got, to) {
        if (!to.map) return K.saveNewMap(sceneFrom(to.name, got));
        K.pending = { map: to.map, build: got };
        return ctx.go('mapas', 'mapa/' + to.map);
      }
    }).node);
  }
  // A mesma tela numa janela, para o editor. Devolve a construção escolhida, ou null
  function pickBuilding(start) {
    return new Promise((resolve) => {
      let close = null;
      const { node, choose } = builder({ start, maps: Promise.resolve([]), open: true, use: (got) => close(got) });
      const made = modal('Construções', [node], (done) => [ghost('Fechar', () => done()), primary('Escolher o lugar no mapa', choose)], resolve);
      close = made.close;
      made.dlg.classList.add('mp-dialog--full');
    });
  }

  /* ---------- 6. EM BRANCO ---------- */
  function blankMap(body) {
    const v = { name: '', cols: 30, rows: 20, floors: 1, ground: '' };
    const view = viewer('mp-view');
    const rowsNow = () => M.emptyRows(v.cols, v.rows).map((r) => (v.ground ? v.ground.repeat(r.length) : r));
    const show = () => {
      view.canvas.setAttribute('aria-label', 'Mapa vazio de ' + sizeText(v.cols, v.rows));
      view.show({ scene: K.newScene('', [{ name: '', rows: rowsNow() }]), grid: true });
    };
    const name = field('Nome', textInput('', (t) => { v.name = t; }, { placeholder: 'Ex.: Galpão do Porto' }));
    const form = h('form', 'mp-form',
      name,
      sizeFields(v, { changed: show }),
      row(
        field('Número de andares', numberInput(1, 1, M.MAX_FLOORS, 1, (n) => { v.floors = Math.round(n); })),
        field('Chão', select([['', 'Vazio']].concat(Object.entries(ART.FLOORS).map(([ch, f]) => [ch, f.name])), '', (ch) => { v.ground = ch; show(); }))
      ),
      h('div', '', h('button', 'btn btn--primary', 'Criar mapa')));
    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      if (document.activeElement && form.contains(document.activeElement)) document.activeElement.blur();
      const floors = Array.from({ length: v.floors }, (_, i) => ({ name: i ? i + 'º andar' : 'Térreo', rows: rowsNow() }));
      run(() => K.saveNewMap(K.newScene(v.name || 'Mapa sem nome', floors)))();
    });
    body.replaceChildren(h('div', 'mp-blank', form, h('div', 'mp-viewbox', view.canvas)));
    show();
  }

  /* ---------- 7. DIMENSÕES ---------- */
  const SHORTCUTS = [['Sala', 15, 10], ['Pequeno', 20, 15], ['Médio', 30, 20], ['Grande', 40, 30], ['Enorme', 60, 40], ['Quarteirão', 100, 100], ['Distrito', 200, 200]];
  const HEAVY = 10000; // casas num andar a partir das quais avisamos de celular lento
  /* Largura, altura, conta em metros, atalhos e medidas salvas. Escreve em v.cols e v.rows e chama o.changed().
     o.unit: metros por casa */
  function sizeFields(v, o) {
    const out = h('output', 'mp-size__m');
    const warn = h('p', 'field__hint');
    const inputs = ['cols', 'rows'].map((key) => {
      const i = numberInput(v[key], M.MIN_SIDE, M.MAX_SIDE, 1, (n) => use({ [key]: Math.round(n) }));
      i.addEventListener('input', () => { const n = Number(i.value); if (n >= M.MIN_SIDE && n <= M.MAX_SIDE && n % 1 === 0) use({ [key]: n }, i); });
      return i;
    });
    // Os botões ficam os mesmos enquanto a medida muda: trocá-los ao sair do campo engoliria o clique que tirou o foco dele
    const chip = (text, cols, rows) => {
      const b = button(text, 'mp-chip', () => use({ cols, rows }));
      b.append(h('span', 'mp-chip__n', cols + ' × ' + rows));
      b.dataset.size = cols + ',' + rows;
      return b;
    };
    const chips = h('div', 'mp-chips', ...SHORTCUTS.map((x) => chip(...x)));
    const saved = h('div', 'mp-chips');
    const keep = ghost('Guardar esta medida', async () => {
      const { cols, rows } = v;
      const r = await ask('Guardar ' + cols + ' × ' + rows, [{ key: 'name', label: 'Nome da medida', value: '', required: true, max: 40 }], 'Guardar');
      if (!r) return;
      await K.bank.saveAccount((a) => ({ sizes: (a.sizes || []).concat({ name: r.name, cols, rows }).slice(-40) }));
      await sizes();
    });
    function use(patch, typing) { // typing: o campo em que a pessoa está escrevendo
      Object.assign(v, patch);
      paint(typing);
      o.changed();
    }
    function paint(typing) {
      if (inputs[0] !== typing) inputs[0].value = v.cols;
      if (inputs[1] !== typing) inputs[1].value = v.rows;
      out.textContent = '= ' + metres(v.cols, o.unit) + ' × ' + metres(v.rows, o.unit) + ' m';
      warn.textContent = v.cols * v.rows >= HEAVY ? 'Mapa muito grande. No PC corre bem; em celular mais simples pode demorar para desenhar.' : '';
      [chips, saved].forEach((box) => box.querySelectorAll('.mp-chip').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.size === v.cols + ',' + v.rows))));
    }
    async function sizes() {
      const mine = (await K.bank.account()).sizes || [];
      saved.replaceChildren(...mine.map((x) => {
        const drop = K.iconButton('close', 'Apagar a medida ' + x.name, async () => { await K.bank.saveAccount((a) => ({ sizes: (a.sizes || []).filter((y) => !K.same(y, x)) })); return sizes(); });
        return h('span', 'mp-saved', chip(x.name, x.cols, x.rows), drop);
      }), keep);
      paint(document.activeElement);
    }
    saved.append(keep);
    run(sizes)();
    paint();
    return h('div', 'mp-form',
      h('div', 'mp-size', field('Largura', inputs[0]), h('span', 'mp-size__x', '×'), field('Altura', inputs[1]), out),
      warn, group('Atalhos, em casas', chips), group('Suas medidas', saved));
  }

  const ANCHORS = ['Canto de cima à esquerda', 'Em cima, no meio', 'Canto de cima à direita', 'À esquerda, no meio', 'No centro', 'À direita, no meio', 'Canto de baixo à esquerda', 'Embaixo, no meio', 'Canto de baixo à direita'];
  // Quanto o desenho anda quando o andar muda de tamanho. at: de 0 a 8, na ordem de ANCHORS
  const shiftFor = (from, to, at) => ({ dx: Math.round(((to.cols - from.cols) * (at % 3)) / 2), dy: Math.round(((to.rows - from.rows) * Math.floor(at / 3)) / 2) });
  /* Janela para mudar o tamanho de um andar ou de todos. Devolve { cols, rows, at, all } ou null */
  function askSize(scene, floorId) {
    return new Promise((resolve) => {
      const floor = scene.floors.find((f) => f.id === floorId);
      const from = M.sizeOf(floor);
      const v = { cols: from.cols, rows: from.rows, at: 0, all: false };
      const old = M.snapshot(scene, floorId, Math.min(6, 480 / Math.max(from.cols, from.rows)), K.getImage, { noGrid: true });
      const canvas = h('canvas', 'mp-resize__view');
      canvas.setAttribute('aria-hidden', 'true');
      const says = h('p', 'field__hint');
      const paint = () => {
        const { dx, dy } = shiftFor(from, v, v.at);
        const box = { x0: Math.min(0, dx), y0: Math.min(0, dy), x1: Math.max(v.cols, dx + from.cols), y1: Math.max(v.rows, dy + from.rows) };
        const [w, hh] = [640, 400];
        canvas.width = w;
        canvas.height = hh;
        const s = Math.min((w - 12) / (box.x1 - box.x0), (hh - 12) / (box.y1 - box.y0));
        const c = canvas.getContext('2d');
        c.translate((w - (box.x1 - box.x0) * s) / 2 - box.x0 * s, (hh - (box.y1 - box.y0) * s) / 2 - box.y0 * s);
        c.scale(s, s);
        c.fillStyle = '#1d3345';
        c.fillRect(0, 0, v.cols, v.rows);
        c.globalAlpha = 0.3; // o que vai sair do mapa fica apagado
        c.drawImage(old, dx, dy, from.cols, from.rows);
        c.globalAlpha = 1;
        c.save();
        c.beginPath(); c.rect(0, 0, v.cols, v.rows); c.clip();
        c.drawImage(old, dx, dy, from.cols, from.rows);
        c.restore();
        c.lineWidth = 3 / s;
        c.strokeStyle = '#f0b85a';
        c.strokeRect(0, 0, v.cols, v.rows);
        const lost = scene.items.filter((it) => it.f === floorId && (it.x + dx < 0 || it.y + dy < 0 || it.x + dx > v.cols || it.y + dy > v.rows)).length;
        const side = (n, a, b) => (n ? (n > 0 ? 'cresce ' : 'corta ') + ctx.plural(Math.abs(n), 'casa', 'casas') + ' ' + (n > 0 ? a : b) : '');
        const parts = [side(dx, 'à esquerda', 'à esquerda'), side(v.cols - from.cols - dx, 'à direita', 'à direita'), side(dy, 'em cima', 'em cima'), side(v.rows - from.rows - dy, 'embaixo', 'embaixo')].filter(Boolean).join(', ');
        says.textContent = (parts ? parts[0].toUpperCase() + parts.slice(1) + '.' : 'O tamanho não muda.') + (lost ? ' ' + ctx.plural(lost, 'peça fica de fora e some.', 'peças ficam de fora e somem.') : '');
      };
      const nine = h('div', 'mp-nine', ...ANCHORS.map((text, i) => {
        const b = button(icon(i === 4 ? 'circle' : 'up'), 'mp-nine__at', () => { v.at = i; Array.from(nine.children).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); paint(); });
        if (i !== 4) b.firstChild.style.rotate = [-45, 0, 45, -90, 0, 90, -135, 180, 135][i] + 'deg';
        b.title = text;
        b.setAttribute('aria-label', text);
        b.setAttribute('aria-pressed', String(i === v.at));
        return b;
      }));
      const { dlg } = modal('Dimensões', [h('div', 'mp-resize',
        h('div', 'mp-form',
          sizeFields(v, { changed: paint, unit: scene.grid.unit }),
          scene.floors.length > 1 && segmented('Vale para', [[false, 'Só ' + floor.name], [true, 'Todos os andares']], false, (x) => { v.all = x; })),
        h('div', 'mp-form', group('Onde fica o desenho de hoje', nine, 'O mapa cresce ou encolhe para os outros lados.'), canvas, says))
      ], (done) => [ghost('Cancelar', () => done(null)), primary('Mudar tamanho', () => done(v))], resolve);
      dlg.classList.add('mp-dialog--wide');
      paint();
    });
  }

  Object.assign(K, { sceneFrom, contents, miniature, previewReady, newPage, pickBuilding, askSize, shiftFor });
})();
