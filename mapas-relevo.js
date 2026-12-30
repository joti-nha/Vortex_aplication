/* =====================================================================
   VORTEX | mapas-relevo.js
   O painel Altura, de quem mestra, em duas abas: Relevo, com a altura de cada casa, e Teto, com o que cobre uma construção. Também ficam
   aqui as medidas que aparecem noutros painéis: do chão ao teto de um andar, a base e o topo de uma parede ou de uma área, a altura de
   uma peça e a de um token.

   As contas e o desenho estão em mapas-altura.js; as formas que se arrastam no mapa, em mapas-pinceis.js.
   Índice: 1 Vistas de lado · 2 Medidas de um andar, de uma parede e de uma área · 3 Relevo · 4 Tetos · 5 Peças e tokens · 6 No mapa ·
   7 Painel, celular e Busca rápida
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const B = window.VORTEX_MAPAS_BANCO;
  const V = window.VORTEX_MAPAS_VISAO;
  const A = window.VORTEX_MAPAS_ALTURA;
  const K = window.VORTEX_MAPAS.kit;
  const { WALLS } = window.VORTEX_MAPAS_ARTE;
  const { ctx, h, icon, button, iconButton, ghost, field, group, row, segmented, slider, tiles } = K;

  /* ---------- 1. VISTAS DE LADO ----------
     O desenho de cada medida: um corte de lado, com uma pessoa de 1,7 m para comparar */
  const [YOU, OTHER, STONE, BLOCK] = ['#63d6e8', '#f0b85a', '#3d4757', '#5f6d82'];
  // scale: pixels de um metro; low: em que linha do desenho fica o chão
  function sideView(scale, low, paint) {
    const cv = h('canvas', 'mp-thumb');
    [cv.width, cv.height] = [128, 72];
    const c = cv.getContext('2d');
    const y = (metres) => low - metres * scale;
    c.fillStyle = '#10151f';
    c.fillRect(0, 0, 128, 72);
    paint(c, {
      y,
      slab(x0, x1, top, base, color) { c.fillStyle = color; c.fillRect(x0, y(top), x1 - x0, y(base) - y(top)); c.fillStyle = '#c3ccd8'; c.fillRect(x0, y(top), x1 - x0, 2); },
      person(x, feet, color) {
        const [tall, ground] = [scale * 1.7, y(feet)];
        c.fillStyle = color;
        c.beginPath(); c.arc(x, ground - tall * 0.84, Math.max(2, tall * 0.17), 0, 7); c.fill();
        c.fillRect(x - tall * 0.15, ground - tall * 0.62, tall * 0.3, tall * 0.62);
      }
    });
    return cv;
  }
  const riseThumb = (metres) => sideView(7, 44, (c, q) => { q.slab(0, 60, 0, -6, STONE); q.slab(60, 128, metres, -6, metres ? BLOCK : STONE); q.person(28, 0, YOU); q.person(94, metres, OTHER); });
  const storeyThumb = (metres) => sideView(5, 66, (c, q) => { q.slab(0, 128, 0, -2, STONE); c.fillStyle = BLOCK; c.fillRect(0, q.y(metres) - 3, 128, 4); q.person(64, 0, YOU); });
  // O olhar de quem está em pé passa por cima, por baixo ou para na parede
  const spanThumb = (low, high) => sideView(13, 64, (c, q) => {
    const top = high === undefined ? A.STOREY : high;
    const stop = low < A.EYE && top > A.EYE;
    q.slab(0, 128, 0, -1, STONE);
    c.fillStyle = BLOCK;
    c.fillRect(0, q.y(A.STOREY) - 3, 128, 3);
    c.fillRect(66, q.y(top), 14, q.y(low) - q.y(top));
    c.strokeStyle = OTHER; c.lineWidth = 2; c.setLineDash([5, 4]);
    c.beginPath(); c.moveTo(34, q.y(A.EYE)); c.lineTo(stop ? 64 : 126, q.y(A.EYE)); c.stroke();
    q.person(24, 0, YOU);
  });

  /* ---------- 2. MEDIDAS DE UM ANDAR, DE UMA PAREDE E DE UMA ÁREA ---------- */
  // Um controle deslizante com a medida no próprio nome. says(v): o nome dela; range: [de, até, de quanto em quanto]
  function dial(says, value, range, live, save, hint) {
    const [min, max, step] = range;
    const box = field(says(value), slider(value, min, max, step || 0.5, (v) => { box.firstChild.textContent = says(v); if (live) live(v); }, save), hint);
    return box;
  }
  const STOREYS = [[3, 'Baixo'], [4, 'Comum'], [6, 'Alto'], [9, 'Galpão'], [12, 'Hangar']];
  // put(mudança): grava num andar
  function storeyForm(scene, f, put) {
    const [tall, base] = [A.tallness(f), A.baseOf(scene, f)];
    const set = (v) => put({ tall: v === A.STOREY ? undefined : v });
    return [
      group('Do chão ao teto', tiles(STOREYS.map(([v, name]) => ({ id: v, name: name + ', ' + A.text(v), thumb: () => storeyThumb(v) })), tall, set, 'mp-tiles--three')),
      dial((v) => 'Outra medida: ' + A.text(v), tall, [2, 30], null, set),
      f.order && dial((v) => 'O chão dele fica a ' + A.text(v), base, f.order > 0 ? [0, 90] : [-90, 0], null, (from) => put({ from }), 'Conta do chão do Térreo. Sem mexer aqui, um andar começa onde o de baixo termina.'),
      f.order && f.from !== undefined && ghost('Voltar ao fim do andar vizinho', () => put({ from: undefined }))
    ].filter(Boolean);
  }
  const SPANS = [{ id: 'all', name: 'Do chão ao teto' }, { id: 'rail', name: 'Mureta de 1 m', high: 1 }, { id: 'low', name: 'Muro de 2 m', high: 2 }, { id: 'tall', name: 'Muro de 3 m', high: 3 }];
  // De onde até onde vai uma parede, uma porta ou uma área, em metros a contar do chão da casa. was e set: { low, high }; all: o nome de quem vai até o teto
  function spanForm(was, set, all) {
    const [low, high] = [was.low || 0, was.high];
    const at = SPANS.find((q) => q.high === high && !low);
    const top = A.PEAK + 0.5; // o fim do controle quer dizer sem topo
    return [
      group('Base e topo', tiles(SPANS.map((q) => ({ id: q.id, name: (!q.high && all) || q.name, thumb: () => spanThumb(0, q.high) })), at ? at.id : '', (id) => set({ low: undefined, high: SPANS.find((q) => q.id === id).high }), 'mp-tiles--two')),
      row(dial((v) => 'Base: ' + (v ? A.text(v) : 'no chão'), low, [0, A.PEAK - 0.5], null, (v) => set({ low: v || undefined, high: high === undefined ? high : Math.max(high, v + 0.5) })),
        dial((v) => 'Topo: ' + (v < top ? A.text(v) : 'no teto'), high === undefined ? top : high, [0.5, top], null, (v) => set({ low: Math.min(low, v - 0.5) || undefined, high: v < top ? v : undefined })))
    ];
  }

  const LEVELS = [[-3, 'Fosso'], [-1.5, 'Vala'], [0, 'Chão'], [0.5, 'Degrau'], [1, 'Palco'], [1.5, 'Carro'], [2, 'Muro'], [3, 'Contêiner'], [4, 'Passarela']];
  const cellOf = (p) => [Math.floor(p.x), Math.floor(p.y)];
  const joined = (texts) => texts.reduce((a, b) => V.joinText(a, b), ''); // vários textos de casas num só

  /* ed: o que o editor empresta, o mesmo do painel Visibilidade (mapas-visibilidade.js), com brushes: os pincéis dele, e fall(token): ele cai de onde está */
  function createHeights(ed) {
    const { fog, brushes, links } = ed;
    // h, shape e size: a altura que o relevo recebe e o pincel dela. look, form e wide: o teto e a forma dele. off: tira em vez de pôr
    const pen = { h: 1, shape: 'room', size: 1, look: 'slab', form: 'house', wide: 1, off: false };
    const here = () => ed.floor().order;
    const isHere = (it) => ed.order(it.f) === here();
    const cellsIn = (marks) => marks.reduce((n, it) => n + M.cellsOf(it).cells, 0);
    const again = (key, fn) => (v) => { pen[key] = v; if (fn) fn(v); ed.redraw(); };

    /* ---------- 3. RELEVO ---------- */
    // De que andar é o chão que se vê numa casa, na altura order: o da construção, onde ela tem chão, ou o do mapa inteiro. Devolve o teste
    function groundBy(order) {
      const scene = ed.scene();
      const level = M.stackOf(scene, order).filter((f) => f.order === order).reverse();
      return (x, y) => { const all = level.filter((f) => M.inScope(scene, f, x, y)); return all.find((f) => M.cellAt(f.rows, x, y) !== M.EMPTY) || all.pop() || null; };
    }
    const risesHere = () => brushes.marksAt(here(), 'rise');
    const bareRoom = (p) => { // a sala sem as paredes em volta
      const { rects, has, box } = M.areaOf(brushes.roomAt(p));
      const { rows } = fog.level(here());
      return rects.length ? M.areaFrom((x, y) => has(x, y) && !M.isWall(M.cellAt(rows, x, y)), box.x, box.y, box.x + box.w, box.y + box.h) : '';
    };
    brushes.use('rise', {
      kind: () => pen.shape, size: () => pen.size, color: () => (pen.h < 0 ? '#7ea6d8' : OTHER), says: () => (pen.h ? A.text(pen.h) : 'No chão'), whole: { room: bareRoom },
      finish(text) {
        const ops = brushes.stampOps(brushes.byFloor(text, groundBy(here())), 'rise', (it) => it.h === pen.h, pen.h ? { h: pen.h } : null);
        if (ops.length) ed.commit(ops); else ctx.toast(pen.h ? 'Essas casas já estão a ' + A.text(pen.h) + '.' : 'Aqui já é o chão do andar.');
      }
    });
    // As alturas que há neste andar, da mais alta para a mais baixa: [{ h, marks }]
    function heightsHere() {
      const by = new Map();
      risesHere().forEach((it) => by.set(it.h, (by.get(it.h) || []).concat(it)));
      return Array.from(by, ([v, marks]) => ({ h: v, marks })).sort((a, b) => b.h - a.h);
    }

    /* ---------- 4. TETOS ----------
       Um teto cobre a construção inteira. Se ela termina em alturas diferentes, como um prédio com um anexo baixo, cada parte tem o dela, no
       último andar que existe ali, e eles se abrem juntos */
    const solids = new WeakMap(); // linhas de uma altura: as mesmas, só com as paredes que seguram um teto
    function solidRows(rows) {
      if (!solids.has(rows)) solids.set(rows, rows.map((line) => line.replace(/[A-Z\uf000-\uf7ff]/g, (ch) => (WALLS[ch] && WALLS[ch].low ? M.EMPTY : ch))));
      return solids.get(rows);
    }
    let house = { key: '', text: '', tops: null }; // a que está embaixo do ponteiro. tops: Map(altura: Set de casas em que ela é a última)
    function houseAt(p) {
      const [x, y] = cellOf(p);
      const key = [fog.version(), here(), x, y].join();
      if (house.key === key) return house;
      const scene = ed.scene();
      const orders = M.heights(scene).map((q) => q.order).filter((n) => (here() < 0 ? n === here() : n >= 0)).sort((a, b) => a - b);
      const last = new Map(); // casa: a altura mais alta em que há construção
      let box = M.blockAt(scene, x, y);
      let from = [[x, y]]; // por onde procurar: a casa tocada e, nos andares de cima, uma a cada três das que ela já tem
      orders.forEach((order) => {
        const rows = solidRows(fog.level(order).rows);
        if (!rows.length) return; // um andar escondido não conta
        const done = new Set();
        from.forEach(([a, b]) => {
          if (done.has(A.spot(a, b))) return;
          const cells = V.rectsIn(M.buildingAt(rows, a, b, false, box)).flatMap(([i, j, w, hh]) => Array.from({ length: w * hh }, (_, n) => [i + (n % w), j + Math.floor(n / w)]));
          if (cells.every(([i, j]) => M.isWall(M.cellAt(rows, i, j)))) return; // uma parede solta não é uma construção
          cells.forEach(([i, j]) => { done.add(A.spot(i, j)); last.set(A.spot(i, j), { x: i, y: j, order }); });
        });
        if (!last.size) return;
        const all = Array.from(last.values());
        const [x0, y0, x1, y1] = [Math.min(...all.map((q) => q.x)), Math.min(...all.map((q) => q.y)), Math.max(...all.map((q) => q.x)), Math.max(...all.map((q) => q.y))];
        box = { x: x0 - 6, y: y0 - 6, w: x1 - x0 + 13, h: y1 - y0 + 13 }; // um andar de cima pode passar um pouco do de baixo
        from = [[x, y]].concat(all.filter((q) => q.x % 3 === 1 && q.y % 3 === 1).map((q) => [q.x, q.y]));
      });
      const tops = new Map();
      last.forEach((q) => tops.set(q.order, (tops.get(q.order) || []).concat([[q.x, q.y, 1, 1]])));
      house = { key, text: joined([V.textOf(Array.from(last.values(), (q) => [q.x, q.y, 1, 1]))]), tops };
      return house;
    }
    // Os tetos que alcançam esta altura: o que uma forma pode aumentar ou cortar
    const roofsHere = () => A.roofsOf(ed.scene()).filter((it) => A.shelters(ed.scene(), it, here()));
    const cutRoofs = (roofs, text) => roofs.map((it) => [it, V.cutText(brushes.textOf(it), text)]).filter(([it, left]) => left !== brushes.textOf(it)).map(([it, left]) => brushes.recut(it, left));
    const roofAt = (p) => A.roofsAt(ed.scene(), here(), p.x, p.y)[0] || null;
    const housemates = (it) => A.roofsOf(ed.scene()).filter((q) => A.sameHouse(q, it));
    const newRoof = (f, text, more) => ed.newOp(brushes.mark('roof', f, text, Object.assign({ look: pen.look }, more)));
    function coverHouse(p) { // a construção inteira
      const { tops, text } = houseAt(p);
      const old = roofAt(p);
      const mates = old ? housemates(old) : [];
      if (old && V.cutText(text, joined(mates.map(brushes.textOf))) === '') { // já coberta: só muda o material
        if (mates.every((it) => it.look === pen.look)) ctx.toast('Esta construção já tem este teto.'); else ed.change(mates, { look: pen.look });
        return;
      }
      const parts = Array.from(tops).flatMap(([order, cells]) => { const at = groundBy(order); return Object.entries(brushes.byFloor(V.textOf(cells), at)); });
      const own = parts.length > 1 ? { b: B.newId() } : null;
      ed.commit(cutRoofs(A.roofsOf(ed.scene()).filter((it) => (here() < 0 ? isHere(it) : ed.order(it.f) >= 0)), text).concat(parts.map(([f, cells]) => newRoof(f, cells, own))));
    }
    brushes.use('roof', {
      kind: () => pen.form, size: () => pen.wide, color: () => (pen.off ? '#ff6b57' : A.LOOKS[pen.look].color), says: () => (pen.off ? 'Tirar o teto' : A.LOOKS[pen.look].name),
      whole: { house: (p) => (pen.off && roofAt(p) ? joined(housemates(roofAt(p)).map(brushes.textOf)) : houseAt(p).text), floor: () => { const { rows } = fog.level(here()); const b = M.paintedIn(rows); return b ? M.areaFrom((x, y) => M.cellAt(rows, x, y) !== M.EMPTY, b.x0, b.y0, b.x1, b.y1) : ''; } },
      finish(text, g) {
        if (pen.off) {
          const ops = g.kind === 'house' && roofAt(g.p) ? housemates(roofAt(g.p)).map((it) => ed.itemOp(it, null)) : cutRoofs(roofsHere(), text);
          if (ops.length) ed.commit(ops); else ctx.toast('Aqui não há teto.');
          return;
        }
        if (g.kind === 'house') { coverHouse(g.p); return; }
        const home = [roofAt(g.a)].find((it) => it && it.look === pen.look); // quem começa num teto igual aumenta ele
        const all = home ? V.joinText(brushes.textOf(home), text) : '';
        const ops = cutRoofs(roofsHere().filter((it) => it !== home), text);
        ed.commit(ops.concat(home ? brushes.recut(home, all) : newRoof((groundBy(here())(...cellOf(g.a)) || ed.floor()).id, text)));
      }
    });
    // Uma linha por construção coberta: { roofs, name, says }
    function housesHere() {
      const seen = new Set();
      return roofsHere().flatMap((it) => {
        if (seen.has(it)) return [];
        const roofs = housemates(it);
        roofs.forEach((q) => seen.add(q));
        const top = roofs.map((q) => A.floorOf(ed.scene(), q.f)).sort((a, b) => b.order - a.order)[0];
        return [{ roofs, name: (A.LOOKS[it.look] || A.LOOKS.slab).name, says: 'em cima de ' + top.name + ', a ' + A.text(A.crownOf(ed.scene(), roofs.find((q) => q.f === top.id))) }];
      });
    }
    // Com o painel dos tetos aberto, eles aparecem por cima do mapa, meio transparentes
    const lids = new WeakMap();
    function lidsNow() {
      const scene = ed.scene();
      return A.lidsFor(scene, here()).map((it) => {
        const order = Math.min(here(), ed.order(it.f));
        const { rows } = fog.level(order);
        const mates = A.matesOf(scene, it, order);
        const old = lids.get(it);
        if (!old || old.rows !== rows || old.mates.length !== mates.length || old.mates.some((q, i) => q !== mates[i])) lids.set(it, { rows, mates, lid: A.lidOf(scene, it, order, rows) });
        return { lid: lids.get(it).lid, look: it.look, alpha: 0.55 };
      });
    }

    /* ---------- 5. PEÇAS E TOKENS ----------
       o: { change(mudança), preview(mudança) }, como no formulário de mapas.js */
    const tagsOf = (it) => (links.who(it) || {}).tags || it.tags || [];
    const AIR = 'No ar';
    const flying = (it) => A.feetOf(ed.scene(), it).flies;
    // Quem joga só muda a altura do próprio token, e se quem mestra deixar
    const mayFly = (it) => ed.gm || Boolean((ed.scene().play || {}).fly && links.mine(it));
    function setAir(it, on) {
      const rest = tagsOf(it).filter((t) => t.n !== AIR);
      return links.setTags(it, on ? rest.concat({ n: AIR }) : rest);
    }
    function tokenForm(it, o) {
      const { on, ground, floor } = A.feetOf(ed.scene(), it);
      const land = ground - A.baseOf(ed.scene(), floor);
      const air = tagsOf(it).some((t) => t.n === AIR);
      const says = [on && 'Em cima de ' + (on.name || (M.defOf(on) || {}).name || 'uma peça') + ', a ' + A.text(A.highOf(on)) + '.', land && 'O chão aqui fica a ' + A.text(land) + '.'].filter(Boolean).join(' ');
      return [
        dial((v) => (v ? 'Altura: voando a ' + A.text(v) : 'Altura: no chão'), it.up || 0, [0, A.PEAK], (v) => o.preview({ up: v || undefined }), (v) => o.change({ up: v || undefined }), says),
        flying(it) !== air && ghost(air ? 'Tirar o estado No ar' : 'Marcar o estado No ar', () => setAir(it, !air)),
        ed.live && flying(it) && it.up >= A.FALL && ghost('Cair daqui', () => ed.fall(it))
      ].filter(Boolean);
    }
    function pieceForm(it, o) {
      const def = M.defOf(it);
      if (def && !def.step && !def.tall) return []; // um tapete não tem altura que conte
      const now = A.highOf(it);
      return [
        dial((v) => 'Altura: ' + (v ? A.text(v) : 'rente ao chão'), now, [0, A.PEAK], null, (v) => o.change({ high: v }), (!def || def.step) && now > 0 && 'Dá para subir nela. ' + (now >= A.EYE ? 'Ela tapa a vista de quem está no chão.' : 'Quem está no chão vê por cima dela.')),
        it.high !== undefined && def && ghost('Voltar à altura dela', () => o.change({ high: undefined }))
      ].filter(Boolean);
    }
    function form(it, o) {
      if (it.k === 'token') return mayFly(it) ? tokenForm(it, o) : [];
      return ed.gm && it.k === 'obj' ? pieceForm(it, o) : [];
    }

    /* ---------- 6. NO MAPA ---------- */
    const isles = new WeakMap(); // marca: onde escrever a altura dela, um ponto em cada pedaço separado
    function islesOf(it) {
      if (isles.has(it)) return isles.get(it);
      const { rects } = M.cellsOf(it);
      const left = new Map();
      rects.forEach(([x, y, w, hh]) => { for (let j = y; j < y + hh; j++) for (let i = x; i < x + w; i++) left.set(A.spot(i, j), [i, j, 1, 1]); });
      const list = [];
      while (left.size) {
        const first = left.values().next().value;
        const part = [];
        const todo = [first];
        left.delete(A.spot(first[0], first[1]));
        while (todo.length) {
          const cell = todo.pop();
          part.push(cell);
          [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => { const key = A.spot(cell[0] + dx, cell[1] + dy); if (left.has(key)) { todo.push(left.get(key)); left.delete(key); } });
        }
        const mark = Object.assign({}, it, M.cellsFrom(joined([V.textOf(part)])));
        const [x, y] = M.heartOf(mark);
        list.push({ x, y, w: M.cellsOf(mark).box.w });
      }
      isles.set(it, list);
      return list;
    }
    // Os metros de cada pedaço do relevo desta altura. px: um pixel da tela, em casas; reads(x, y): se a pessoa conhece aquela casa
    function tags(c, px, reads) {
      c.save();
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
      ed.scene().floors.filter((f) => f.order === here()).flatMap((f) => A.risesOf(ed.scene(), f.id)).forEach((it) => islesOf(it).forEach((q) => {
        if (q.w / px < 22 || (reads && !reads(Math.floor(q.x), Math.floor(q.y)))) return; // de longe, só os pedaços grandes
        c.save();
        c.translate(q.x, q.y); c.scale(px, px);
        c.font = '700 13px Figtree, system-ui, sans-serif';
        c.lineWidth = 4; c.strokeStyle = 'rgba(8, 11, 18, 0.85)'; c.strokeText(A.text(it.h), 0, 0);
        c.fillStyle = it.h < 0 ? '#a9ccff' : '#ffe2a8'; c.fillText(A.text(it.h), 0, 0);
        c.restore();
      }));
      c.restore();
    }
    // Com o painel aberto: as alturas, ou os tetos, e a forma que está na mão
    function draw(c, px, main, hover, g) {
      if (main === 'rise') tags(c, px);
      brushes.draw(c, px, hover, g);
    }

    /* ---------- 7. PAINEL, CELULAR E BUSCA RÁPIDA ---------- */
    const held = () => ed.tool() === 'rise' || ed.tool() === 'roof'; // Esc solta a ferramenta, e escolher qualquer coisa põe ela na mão de novo
    const toolOf = (main) => (main === 'rise' ? 'rise' : 'roof');
    const take = (key, stay) => (v) => { pen[key] = v; ed.setTool(toolOf(ed.main()), stay || ed.wide()); }; // no celular, escolhida a medida ou o material, a gaveta fecha
    const forms = (label, key, ids) => K.ways(label, ids.map((id) => Object.assign({ id }, K.FORMS[id])), held() ? pen[key] : '', take(key, true));
    const sizes = (key) => dial((v) => 'Tamanho: ' + ctx.plural(v, 'casa', 'casas'), pen[key], [1, 10, 1], again(key), again(key));
    const levelName = (v) => (LEVELS.find(([q]) => q === v) || [0, v > 0 ? 'Elevado' : 'Rebaixado'])[1];
    const line = (name, says, on, pick, drop) => { // uma linha das listas: escolher e tirar
      const b = button(name, 'mp-layer__name', pick);
      b.append(h('small', '', says));
      b.setAttribute('aria-pressed', String(on));
      return h('li', 'mp-layer mp-layer--line', b, iconButton('trash', 'Tirar ' + name, drop));
    };
    function risePanel() {
      const all = heightsHere();
      const f = ed.floor();
      return [
        group('Altura das casas', tiles(LEVELS.map(([v, name]) => ({ id: v, name: name + (v ? ', ' + A.text(v) : ''), thumb: () => riseThumb(v) })), held() ? pen.h : '', take('h'), 'mp-tiles--three')),
        dial((v) => 'Outra altura: ' + A.text(v), pen.h, [-A.PEAK, A.PEAK], again('h'), take('h', true)),
        forms('Forma', 'shape', ['room', 'brush', 'rect', 'circle', 'lasso']),
        pen.shape === 'brush' && sizes('size'),
        h('p', 'block__hint', 'Cada um sobe até onde o salto alto dele alcança, ou por uma escada.'),
        all.length > 0 && h('h3', 'mp-sub', 'Alturas deste andar'),
        all.length > 0 && h('ul', 'mp-layers', ...all.map((q) => line(levelName(q.h) + ', ' + A.text(q.h), ctx.plural(cellsIn(q.marks), 'casa', 'casas'), held() && q.h === pen.h, () => take('h')(q.h), () => ed.commit(q.marks.map((it) => ed.itemOp(it, null)))))),
        h('h3', 'mp-sub', f.name + ' · ' + A.rangeText(ed.scene(), f)),
        ...storeyForm(ed.scene(), f, (patch) => ed.setFloor(f.id, patch))
      ].filter(Boolean);
    }
    function roofPanel() {
      const all = housesHere();
      const sky = fog.set().sky;
      return [
        segmented('O que fazer', [[false, 'Pôr'], [true, 'Tirar']], pen.off, take('off', true)),
        !pen.off && group('Material', tiles(Object.entries(A.LOOKS).map(([id, q]) => ({ id, name: q.name, thumb: () => lookThumb(id) })), held() ? pen.look : '', take('look'), 'mp-tiles--two')),
        forms('Onde', 'form', ['house', 'brush', 'rect', 'floor']),
        pen.form === 'brush' && sizes('wide'),
        h('p', 'block__hint', 'De fora, quem joga vê o prédio coberto. O teto some só para quem entrou.'),
        all.length > 0 && h('h3', 'mp-sub', 'Construções cobertas'),
        all.length > 0 && h('ul', 'mp-layers', ...all.map((q) => line(q.name, q.says, false, () => { const [x, y] = M.heartOf(q.roofs[0]); ed.lookAt({ x, y }); }, () => ed.commit(q.roofs.map((it) => ed.itemOp(it, null)))))),
        segmented('A luz do dia entra', [['roof', 'Onde não há teto'], ['all', 'No mapa todo']], sky, (v) => ed.setScene({ fog: Object.assign({}, ed.scene().fog, { sky: v === 'roof' ? undefined : v }) })),
        h('p', 'block__hint', sky === 'roof' ? 'Embaixo de um teto é escuro mesmo de dia: ponha lâmpadas lá dentro.' : 'O teto só esconde o que há embaixo dele.')
      ].filter(Boolean);
    }
    function lookThumb(id) {
      const cv = h('canvas', 'mp-thumb');
      [cv.width, cv.height] = [128, 72];
      const c = cv.getContext('2d');
      c.imageSmoothingEnabled = false;
      for (let x = 0; x < 128; x += 64) for (let y = 0; y < 72; y += 64) c.drawImage(A.sheetOf(id), x, y, 64, 64);
      return cv;
    }
    function summary(main) {
      const now = (look, name) => { const b = button(icon(look), 'mp-mat', () => ed.showDrawer(true)); b.append(h('span', '', name), icon('up')); b.setAttribute('aria-label', name + '. Ver as opções'); return b; };
      const shapes = (key, ids) => ids.map((id) => iconButton(K.FORMS[id].icon, K.FORMS[id].name, () => take(key)(id), held() && pen[key] === id));
      return main === 'rise' ? [now('height', pen.h ? A.text(pen.h) : 'No chão'), ...shapes('shape', ['room', 'brush', 'rect', 'circle', 'lasso'])]
        : [now('roof', pen.off ? 'Tirar' : A.LOOKS[pen.look].name), ...shapes('form', ['house', 'brush', 'rect', 'floor'])];
    }
    const commands = () => [
      ['Marcar a altura das casas', 'relevo elevação palco vala degrau metros', () => ed.openMain('rise'), 'height'],
      ['Pôr teto numa construção', 'telhado laje cobertura', () => { pen.off = false; ed.openMain('roofs'); }, 'roof'],
      A.roofsOf(ed.scene()).length > 0 && ['Tirar todos os tetos', 'telhado laje cobertura apagar', () => ed.commit(A.roofsOf(ed.scene()).map((it) => ed.itemOp(it, null))), 'roof']
    ].filter(Boolean);

    return { panel: (main) => (main === 'rise' ? risePanel() : roofPanel()), draw, tags, lids: lidsNow, form, mayFly, setAir, flying, summary, commands, pen };
  }

  Object.assign(K, { createHeights, storeyForm, spanForm, dial, sideView });
})();
