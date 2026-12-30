/* =====================================================================
   VORTEX | mapas-encaixe.js
   Peças que mudam de forma conforme o que está em volta, sem ninguém escolher: dois balcões viram um canto,
   cano vira cotovelo, móvel encosta na parede, caixa na água ganha espuma. O desenho da peça solta continua em
   mapas-pecas.js; aqui ficam as regras de quem se liga com quem e o desenho de quem está ligado. Chão e paredes
   fazem o mesmo em mapas-terreno.js. Só é baixado quando alguém abre a aba Mapas (quem pede é o mapas.js).
   Índice: 1 Quem se liga com quem · 2 Superfícies que se fundem · 3 Faixas, canos e cabos · 4 Sofás e trilhos
           5 As peças que se ligam · 6 Peça no terreno e na parede · 7 Na hora de pôr
   ===================================================================== */
(function () {
  'use strict';

  const ART = window.VORTEX_MAPAS_ARTE;
  const M = window.VORTEX_MAPAS_MOTOR;
  const { SIDE, PIECES, WALLS, isWall } = ART;
  const { K, r, oval, slab, disc, slide, tom, hash } = ART.brush;
  const { flask, paper, cushion, canopy, LEAF } = ART.parts;
  const SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // cima, direita, baixo, esquerda
  const CORNERS = [[1, -1], [1, 1], [-1, 1], [-1, -1]]; // o canto i fica entre o lado i e o seguinte

  /* ---------- 1. QUEM SE LIGA COM QUEM ----------
     Cada peça ligável tem link: {
       way: 'area' se funde por todos os lados · 'line' liga pela ponta (faixa, cano, cabo) · 'row' só em fila, lado a lado
            'seat' sofá, em fila e em L · 'rail' trilho, com curva e desvio
       wall: também encosta na parede · any: liga-se à peça deste tipo, seja de que cor for
       phase: de quantas em quantas casas o desenho se repete, para continuar igual na peça seguinte · flow: tem sentido (esteira)
       vary: os enfeites mudam de um lugar do mapa para outro
       draw(o): o desenho ligado, já no sentido do mapa. Sem draw, a fila inteira é desenhada como uma peça só }
       way 'pack' é o 'row' que também encosta a ponta na lateral de outro (sacos de areia).
     Uma peça com solo: true fica de fora de tudo isto, com a forma original. A ampliada (scale) também: os pixels dela são de outro tamanho.
     Cada casa da peça sai como { on: lados ligados (bit 0 é cima, em sentido horário), near: cantos ocupados, open: pontas soltas,
     wall: folga até a parede em cada lado }. */
  const placeOf = (it, def) => { // lugar da peça em casas, se ela está reta e tem tamanho inteiro. off: quanto está fora da grade
    const turn = ((((it.rot || 0) / 90) % 4) + 4) % 4;
    const [w, h] = def.grow ? M.spanOf(it) : turn % 2 ? [def.h, def.w] : [def.w, def.h];
    if (turn % 1 || w % 1 || h % 1) return null;
    const [x, y] = [it.x - w / 2, it.y - h / 2].map((q) => Math.round(q * SIDE) / SIDE);
    return { turn, w, h, x: Math.floor(x), y: Math.floor(y), off: (x - Math.floor(x)) + ',' + (y - Math.floor(y)) };
  };
  const lying = (q) => q.turn % 2 === 0; // o comprimento da peça está na horizontal
  const along = (q, d) => (d % 2 === 1) === lying(q); // o lado d fica numa das pontas dela
  const level = (q, n) => (lying(q) ? n.y === q.y && n.h === q.h : n.x === q.x && n.w === q.w); // estão na mesma fila, com a mesma largura
  const flowOf = (q) => (1 + q.turn + (q.it.flip ? 2 : 0)) % 4; // para que lado a esteira anda
  const count = (on) => [0, 1, 2, 3].filter((d) => on >> d & 1).length;

  /* Como cada peça da lista se encaixa: Map da peça para { join: o desenho ligado, skirt: o pé dela no terreno, move: [x, y] em pixels, até a parede }.
     o: { rows: o chão em que estão, gaps: casas com porta ou janela, apart(it): as que não se misturam com as outras (ocultas) } */
  function fitAll(list, o) {
    const out = new Map();
    const land = { rows: o.rows, gaps: doorways(list, o.gaps) };
    const grid = new Map(); // tipo e casa: as peças que estão nela
    const at = (kind, x, y) => grid.get(kind + '|' + x + ',' + y) || [];
    const all = [];
    list.forEach((it) => {
      const def = it.k === 'door' ? null : M.defOf(it);
      if (!def) return;
      if (it.solo || it.scale) return;
      const q = Object.assign({ it, def }, placeOf(it, def));
      const { link } = def;
      q.move = leanOf(q, land);
      all.push(q);
      if (!link || !q.off || ((link.way === 'line' || link.way === 'seat') && (lying(q) ? q.h : q.w) !== 1)) return;
      q.kinds = (link.any ? PIECES[link.any].tints : [0]).map((_, i) => [link.any || def.id, link.any ? i : (it.tint || 0) % (def.tints || [0]).length, o.apart(it) ? 1 : 0, q.off].join('|'));
      q.kinds.forEach((kind) => { for (let y = q.y; y < q.y + q.h; y++) for (let x = q.x; x < q.x + q.w; x++) { const id = kind + '|' + x + ',' + y; if (grid.has(id)) grid.get(id).push(q); else grid.set(id, [q]); } });
    });
    all.forEach((q) => {
      const fit = { join: q.kinds && joinOf(q, land, at), skirt: skirtOf(q, o.rows), move: q.move };
      if (fit.join || fit.skirt || fit.move) out.set(q.it, fit);
    });
    return out;
  }
  function doorways(list, gaps) { // das casas com porta ou janela, só as de porta: na janela o móvel encosta como na parede
    const panes = new Set([].concat(...list.filter((it) => it.k === 'door' && M.defOf(it).see).map(M.doorCells)).map(String));
    return panes.size ? new Set([...gaps].filter((key) => !panes.has(key))) : gaps;
  }
  // Folga entre a casa x,y e a face da parede que há nela, se é uma parede inteira
  function wallAt(q, o, x, y) {
    const ch = q.off === '0,0' && !o.gaps.has(x + ',' + y) ? (o.rows[y] && o.rows[y][x]) || '' : '';
    const w = isWall(ch) ? WALLS[ch] : null;
    return w && !w.line && !w.leaves && !w.rough ? w.pad : 0;
  }
  const TIES = {
    row: (q, n, d) => n.turn === q.turn && along(q, d) && level(q, n) && String(q.move) === String(n.move), // uma encostada na parede e a outra não: cada uma com as suas pontas
    pack: (q, n, d) => TIES.row(q, n, d) || lying(n) !== lying(q),
    rail: (q, n, d) => lying(n) === lying(q) && along(q, d) && level(q, n),
    seat(q, n, d, x, y) { // em fila, ou em L com as costas dos dois para fora
      if (n.turn === q.turn) return along(q, d) && level(q, n);
      if (lying(n) === lying(q)) return false;
      const [big, small, front] = along(q, d) ? [n, q, (d + 2) % 4] : [q, n, d]; // small encosta a ponta na frente de big
      const i = lying(big) ? x - big.x : y - big.y;
      const end = i === 0 ? (lying(big) ? 3 : 0) : i === (lying(big) ? big.w : big.h) - 1 ? (lying(big) ? 1 : 2) : -1;
      return (big.turn + 2) % 4 === front && small.turn === end;
    }
  };
  function joinOf(q, o, at) {
    const { way, wall, phase, flow, vary, any, draw } = q.def.link;
    let best = null;
    q.kinds.forEach((kind, tint) => {
      let ties = 0; // ligações com outras peças e com a parede
      const cells = [];
      for (let y = q.y; y < q.y + q.h; y++) for (let x = q.x; x < q.x + q.w; x++) {
        const here = way === 'line' ? at(kind, x, y) : [q]; // peças em linha que se cruzam dividem a casa
        const cell = { x, y, here, on: 0, near: 0, open: 0, wall: [0, 0, 0, 0] };
        const own = SIDES.map(([a, b]) => x + a >= q.x && y + b >= q.y && x + a < q.x + q.w && y + b < q.y + q.h);
        SIDES.forEach(([a, b], d) => {
          const there = own[d] ? [] : at(kind, x + a, y + b);
          const tied = way === 'area' ? there.length : way === 'line' ? there.some((n) => here.some((m) => m === n || along(m, d) || along(n, d))) : there.some((n) => TIES[way](q, n, d, x, y));
          if (own[d] || tied) cell.on |= 1 << d;
          if (tied) ties++;
        });
        if (way === 'area') CORNERS.forEach(([a, b], i) => { if (at(kind, x + a, y + b).length) cell.near |= 1 << i; });
        cell.loose = way !== 'line' || count(cell.on) < 2;
        cells.push(cell);
      }
      const free = (d) => cells.filter((c) => c.loose && !(c.on >> d & 1));
      if (wall) SIDES.forEach(([a, b], d) => { // só encosta na parede que acompanha o lado inteiro
        const pads = way === 'line' && !along(q, d) ? [] : edgeOf(q, kind, at, d, free(d)).map((c) => wallAt(q, o, c.x + a, c.y + b));
        if (!pads[0] || pads.some((n) => n !== pads[0])) return;
        free(d).forEach((c) => { c.wall[d] = pads[0]; });
        ties++;
      });
      if (way === 'line') SIDES.forEach((_, d) => free(d).forEach((c) => { if (!c.wall[d] && c.here.some((m) => along(m, d))) c.open |= 1 << d; }));
      if (flow) cells.forEach((c) => { c.flow = flowAt(q, c, (d) => at(kind, c.x + SIDES[d][0], c.y + SIDES[d][1])); });
      const turns = way === 'rail' ? turnsOf(q, cells, (x, y) => at(kind, x, y)) : [];
      if (ties + turns.length && (!best || ties > best.ties)) best = { ties, cells, turns, kind, tint: any ? tint : 0 };
    });
    if (!best) return null;
    const { cells, turns } = best;
    const spot = phase ? [q.x, q.y].map((n) => ((n % phase) + phase) % phase) : [0, 0];
    const luck = vary ? (q.x * 5 + q.y * 3) & 7 : 0;
    const cellAt = (x, y) => cells[y * q.w + x];
    const info = { cols: q.w, rows: q.h, at: cellAt, turns, spot, turn: q.turn, luck, flip: Boolean(q.it.flip), pipe: any ? PIECES[any].tints[best.tint] : '' };
    const linked = (x, y) => { // o pixel (a partir do canto da peça) está na casa de uma vizinha ligada
      const [a, b] = [Math.max(0, Math.min(q.w - 1, x >> 4)), Math.max(0, Math.min(q.h - 1, y >> 4))];
      const [i, j] = [(x >> 4) - a, (y >> 4) - b];
      if (!i && !j) return false;
      const cell = cellAt(a, b);
      return i && j ? Boolean(cell.near >> CORNERS.findIndex(([m, n]) => m === i && n === j) & 1) : Boolean(cell.on >> SIDES.findIndex(([m, n]) => m === i && n === j) & 1);
    };
    const code = cells.map((c) => [c.on, c.near, c.open, c.wall.some(Boolean) ? c.wall.join('') : '', c.flow ? c.flow.join('') : ''].join('.')).join(' ');
    const key = [code, turns.map((t) => t.join('')).join(), best.tint, spot, luck, q.turn, info.flip ? 1 : 0].join('/');
    if (draw) return { key, w: q.w, h: q.h, linked, draw: (o2) => draw(Object.assign({}, info, o2)) };
    const [before, all, first] = runOf(q, best.kind, at);
    const seed = (first.x * 7 + first.y * 3) & 3;
    return { key: [before, all, seed].join('/'), linked, loose: true, draw: (o2) => slide(-before * SIDE, () => q.def.d(all * SIDE, o2.H, Object.assign({}, o2, { W: all * SIDE, seed }))) };
  }
  function edgeOf(q, kind, at, d, cells) { // o lado d da peça e, em linha reta, o das que estão ligadas a ela: as casas que ficam na beira
    const { way } = q.def.link;
    const meets = (m, n, e, c) => n === m || way === 'area' || TIES[way](m, n, e, c.x, c.y);
    const edge = cells.slice();
    if (way !== 'line' && cells.length) [(d + 1) % 4, (d + 3) % 4].forEach((e) => {
      let [m, c] = [q, cells.reduce((u, v) => ((v.x - u.x) * SIDES[e][0] + (v.y - u.y) * SIDES[e][1] > 0 ? v : u))];
      for (;;) {
        const next = { x: c.x + SIDES[e][0], y: c.y + SIDES[e][1] };
        const n = at(kind, next.x, next.y).find((k) => meets(m, k, e, c));
        if (!n || at(kind, next.x + SIDES[d][0], next.y + SIDES[d][1]).some((k) => meets(n, k, d, next))) return;
        edge.push(next);
        [m, c] = [n, next];
      }
    });
    return edge;
  }
  function runOf(q, kind, at) { // a fila em que a peça está: [casas antes dela, casas ao todo, a primeira peça], da esquerda para a direita do desenho solto
    const seen = new Set([q]);
    const walk = (d) => {
      let [n, sum] = [q, 0];
      for (;;) {
        const [x, y] = [d === 1 ? n.x + n.w : d === 3 ? n.x - 1 : n.x, d === 2 ? n.y + n.h : d === 0 ? n.y - 1 : n.y];
        const next = at(kind, x, y).find((m) => !seen.has(m) && TIES.row(n, m, d));
        if (!next) return [sum, n];
        seen.add(next);
        sum += lying(next) ? next.w : next.h;
        n = next;
      }
    };
    const [before, first] = walk((3 + q.turn) % 4);
    return [before, before + (lying(q) ? q.w : q.h) + walk((1 + q.turn) % 4)[0], first];
  }
  // Esteira: [por que lado a carga entra na casa, por que lado sai]
  function flowAt(q, cell, at) {
    const flow = flowOf(q);
    const back = (flow + 2) % 4;
    const linked = (d) => cell.on >> d & 1;
    const sides = [(flow + 1) % 4, (flow + 3) % 4].filter(linked);
    const to = linked(flow) ? flow : sides.find((d) => at(d).some((n) => n !== q && flowOf(n) === d));
    const from = linked(back) ? back : sides.find((d) => at(d).some((n) => n !== q && flowOf(n) === (d + 2) % 4));
    return [from === undefined ? back : from, to === undefined ? flow : to];
  }
  // Trilhos: onde outro trilho encosta a ponta neste. [lado, a quantas casas do começo, 1 se é curva: a ponta deste lado está solta]
  function turnsOf(q, cells, at) {
    const out = [];
    const [long, deep] = lying(q) ? [q.w, q.h] : [q.h, q.w];
    const tied = (first) => cells[first ? 0 : cells.length - 1].on >> (lying(q) ? (first ? 3 : 1) : first ? 0 : 2) & 1;
    (lying(q) ? [0, 2] : [3, 1]).forEach((d) => {
      for (let i = 0; i <= long - deep; i++) {
        const [x, y] = lying(q) ? [q.x + i, d ? q.y + q.h : q.y - 1] : [d === 1 ? q.x + q.w : q.x - 1, q.y + i];
        const touch = at(x, y).some((n) => lying(n) !== lying(q) && (lying(q) ? n.x === x && n.w === deep && (d ? n.y === y : n.y + n.h === q.y) : n.y === y && n.h === deep && (d === 1 ? n.x === x : n.x + n.w === q.x)));
        if (touch) out.push([d, i, (i === 0 && !tied(true)) || (i === long - deep && !tied(false)) ? 1 : 0]);
      }
    });
    return out;
  }

  /* ---------- 2. SUPERFÍCIES QUE SE FUNDEM ---------- */
  /* Varre os pixels da peça ligada e diz, de cada um, a quantos pixels da beirada ele está (0 é a própria beirada) e se ela é uma beirada
     na luz. paint(fundo, na luz, x, y, casa) devolve a cor, ou nada.
     pad: folga entre a beirada e o fim da casa · round: raio do canto de fora · thin: faixa estreita, que não enche o miolo entre quatro casas
     loose: a ponta solta vai até o fim da casa, sem beirada */
  function surface(o, { pad = 0, round = 1.5, thin, loose }, paint) {
    for (let cy = 0; cy < o.rows; cy++) for (let cx = 0; cx < o.cols; cx++) {
      const cell = o.at(cx, cy);
      const shut = SIDES.map((_, d) => !(cell.on >> d & 1) && !cell.wall[d] && !(loose && cell.open >> d & 1)); // lados que terminam ali
      for (let j = -cell.wall[0]; j < 16 + cell.wall[2]; j++) for (let i = -cell.wall[3]; i < 16 + cell.wall[1]; i++) {
        const gap = [j, 15 - i, 15 - j, i];
        let deep = 99;
        let light = false;
        const near = (q, lit) => { if (q < deep) { deep = q; light = lit; } };
        gap.forEach((q, d) => { if (shut[d]) near(q - pad, d % 3 === 0); });
        gap.forEach((q, d) => {
          const e = (d + 1) % 4;
          if (shut[d] && shut[e]) { // canto de fora: arredonda
            const [a, b] = [round - (q - pad) - 0.5, round - (gap[e] - pad) - 0.5];
            if (a > 0 && b > 0) near(Math.floor(round - Math.hypot(a, b)), d === 3 || (d % 3 === 0 ? q < gap[e] : e % 3 === 0 && gap[e] < q));
          } else if (!shut[d] && !shut[e] && (thin || !(cell.near >> d & 1)) && !(cell.wall[d] || cell.wall[e])) near(Math.max(q, gap[e]) - pad, d === 3 || (d !== 1 && (d === 0 ? q > gap[e] : q <= gap[e]))); // canto de dentro
        });
        if (deep < 0) continue;
        const color = paint(deep, light, cx * 16 + i, cy * 16 + j, cell);
        if (color) r(cx * 16 + i, cy * 16 + j, 1, 1, color);
      }
    }
  }
  const eachCell = (o, fn) => { for (let y = 0; y < o.rows; y++) for (let x = 0; x < o.cols; x++) fn(o.at(x, y), x * 16, y * 16, y * o.cols + x); };
  const straight = (cell) => cell.on === 5 || cell.on === 10 || count(cell.on) < 2; // casa que não é canto nem cruzamento
  const top = (tint, edge) => (deep, light) => (deep === 0 ? K : deep === 1 ? tom(tint, light ? 0.3 : -0.3) : edge && deep === 2 ? edge : tint); // tampo de móvel: contorno, luz e cor

  /* ---------- 3. FAIXAS, CANOS E CABOS ---------- */
  const flange = (d, x, y, out, col) => { const a = [3 - out, 13 + out, 13 + out, 3 - out][d] - 2; if (d % 2) slab(x + a, y + 2, 4, 12, col); else slab(x + 2, y + a, 12, 4, col); }; // anel na ponta d da casa
  function pipes(o, tint) {
    surface(o, { pad: 4, round: 7, thin: true, loose: true }, (deep, light) => (deep === 0 ? K : light && deep === 2 ? tom(tint, 0.45) : !light && deep < 3 ? tom(tint, -0.3) : tint));
    eachCell(o, (cell, x, y) => {
      SIDES.forEach((_, d) => { if (cell.open >> d & 1) flange(d, x, y, 1, tom(tint, -0.12)); else if (cell.wall[d]) flange(d, x, y, cell.wall[d], tom(tint, -0.12)); });
      if (count(cell.on) > 2) disc(x + 2, y + 2, 12, tom(tint, -0.12));
    });
  }
  function chevron(x, y, d, col) { // seta que aponta para o lado d, com o centro em x,y
    for (let i = 0; i < 3; i++) [-1, 1].forEach((s) => {
      const [a, b] = [1 - i, s < 0 ? -1 - i : i]; // recua um pixel a cada passo para fora
      if (d === 1) r(x + a - 1, y + b, 2, 1, col); else if (d === 3) r(x - a - 1, y + b, 2, 1, col); else if (d === 2) r(x + b, y + a - 1, 1, 2, col); else r(x + b, y - a - 1, 1, 2, col);
    });
  }
  const CABLES = ['#1c2230', 'R', 'B', '#1c2230', '#8a6f2c'];
  function cables(o) {
    eachCell(o, (cell, x, y, n) => {
      const ends = SIDES.map((_, d) => d).filter((d) => cell.on >> d & 1 || cell.wall[d]);
      const from = (d, at) => (d === 0 ? [at, -cell.wall[0]] : d === 1 ? [16 + cell.wall[1], at] : d === 2 ? [at, 16 + cell.wall[2]] : [-cell.wall[3], at]);
      const strand = (a, b, i, cut) => { // fio i da ponta a até a ponta b
        const [p, q] = [from(a, 3 + i * 2), from(b, 3 + i * 2)];
        const turn = (a + b) % 2 ? (a % 2 ? [q[0], p[1]] : [p[0], q[1]]) : null; // em L, a curva passa pelo cruzamento dos dois
        const [m, k] = [hash(i, n * 7 + o.seed, 37) * 7 - 3.5, hash(n * 5 + o.seed, i, 38) * 4 - 2];
        const steps = Math.ceil(24 * cut);
        for (let s = 0; s <= steps; s++) {
          const t = s / 24;
          const wave = Math.sin(t * Math.PI) * m + Math.sin(t * 2 * Math.PI) * k;
          let [u, v] = turn ? [0, 1].map((c) => (1 - t) * (1 - t) * p[c] + 2 * t * (1 - t) * turn[c] + t * t * q[c]) : [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
          if (turn) { u += wave * 0.4; v += wave * 0.4; } else if (a % 2) v += wave; else u += wave;
          const [X, Y] = [x + Math.round(u), y + Math.round(v)];
          r(X, Y, 2, 2, K); r(X, Y, a % 2 ? 2 : 1, a % 2 ? 1 : 2, CABLES[i]);
        }
      };
      for (let i = 0; i < 5; i++) {
        if (ends.length === 2) strand(ends[0], ends[1], i, 1);
        else if (ends.length === 1) strand(ends[0], (ends[0] + 2) % 4, i, 0.5 + hash(i, n + o.seed, 39) * 0.45);
        else ends.forEach((d) => strand(d, (d + 2) % 4, i, 0.5));
      }
      if (ends.length > 2) { slab(x + 4, y + 4, 9, 9, '#59667f', true); r(x + 6, y + 6, 5, 1, '#8492ab'); r(x + 6, y + 9, 2, 2, 'v'); r(x + 9, y + 9, 2, 2, 'y'); } // caixa de junção
    });
  }

  /* ---------- 4. SOFÁS E TRILHOS ---------- */
  function seats(o) {
    const back = o.turn;
    const front = (back + 2) % 4;
    eachCell(o, (cell, x, y) => {
      const linked = (d) => Boolean(cell.on >> d & 1);
      const corner = linked(front); // outro sofá sai da frente desta casa: a ponta dela vira costas
      const thick = SIDES.map((_, d) => (linked(d) ? 0 : d === front ? 2 : d === back || corner ? 6 : 5)); // costas 6, braço 5, frente 2
      const wall = SIDES.map((_, d) => (thick[d] > 2 ? cell.wall[d] : 0));
      const [x0, y0, x1, y1] = [x - wall[3], y - wall[0], x + 16 + wall[1], y + 16 + wall[2]];
      const lip = SIDES.map((_, d) => (linked(d) ? 0 : 1)); // o contorno some no lado ligado
      r(x0, y0, x1 - x0, y1 - y0, K);
      r(x0 + lip[3], y0 + lip[0], x1 - x0 - lip[1] - lip[3], y1 - y0 - lip[0] - lip[2], tom(o.tint, -0.42));
      const [a, b] = [x + thick[3], y + thick[0]];
      const [w, h] = [x + 16 - thick[1] - a, y + 16 - thick[2] - b];
      SIDES.forEach(([m, n], d) => { if (thick[d] === 6) r(a - (m < 0 ? 1 : 0), b - (n < 0 ? 1 : 0), w + Math.abs(m), h + Math.abs(n), K); }); // risco entre as costas e o assento
      cushion(a, b, w, h, o.tint);
      SIDES.forEach((_, d) => { // costas e braços
        if (thick[d] < 3) return;
        const size = thick[d] - 2 + wall[d];
        const [i, j, m, n] = d % 2 ? [d === 3 ? x0 + 1 : x1 - 1 - size, y0 + lip[0], size, y1 - y0 - lip[0] - lip[2]] : [x0 + lip[3], d ? y1 - 1 - size : y0 + 1, x1 - x0 - lip[1] - lip[3], size];
        r(i, j, m, n, tom(o.tint, d === back || corner ? 0.1 : 0));
        if (d % 2) { r(i, j, 1, n, tom(o.tint, 0.35)); r(i + m - 1, j, 1, n, tom(o.tint, -0.3)); } else { r(i, j, m, 1, tom(o.tint, 0.35)); r(i, j + n - 1, m, 1, tom(o.tint, -0.3)); }
      });
    });
  }
  function tracks(o) {
    const long = o.turn % 2 === 0; // deitado
    const [cells, deep] = long ? [o.cols, o.rows] : [o.rows, o.cols];
    const size = deep * 16;
    const lanes = [Math.round(size * 0.24), Math.round(size * 0.76) - 1]; // onde passam os dois trilhos
    const put = (a, b, w, h, col) => (long ? r(a, b, w, h, col) : r(b, a, h, w, col)); // a anda ao longo do trilho
    const curves = o.turns.filter((t) => t[2]);
    const [from, to] = [curves.some((t) => !t[1]) ? size : 0, (curves.some((t) => t[1] === cells - deep && (t[1] || cells > deep)) ? cells - deep : cells) * 16]; // o trecho reto
    for (let a = from + 1; a < to; a += 8) { put(a, 1, 4, size - 2, '#4a3725'); put(a, 1, 4, 1, '#6d5238'); put(a + 3, 2, 1, size - 3, '#33261a'); }
    const bend = (d, at, e, ties) => { // curva de um lado (d) para outro (e), dentro do quadrado que começa em at
      const [X, Y] = long ? [at, 0] : [0, at];
      const [cx, cy] = [d === 1 || e === 1 ? size : 0, d === 2 || e === 2 ? size : 0];
      const n = Math.round(size / 8);
      const rings = lanes.map((q) => q + 0.5);
      for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
        const [u, v] = [i + 0.5 - cx, j + 0.5 - cy];
        const far = Math.hypot(u, v);
        const turn = (Math.atan2(Math.abs(v), Math.abs(u)) / Math.PI) * 2 * n;
        const off = ((turn % 1) - 0.5) * (Math.PI / 2 / n) * far; // distância até o meio do dormente mais perto
        if (ties && far > 4 && far < size - 1 && Math.abs(off) < 2) r(X + i, Y + j, 1, 1, Math.abs(off) > 1.2 ? '#33261a' : '#4a3725');
        const lane = rings.find((q) => Math.abs(far - q) <= 1.5);
        if (lane === undefined) continue;
        const side = (far - lane) * (u + v < 0 ? 1 : -1); // o lado de cima e da esquerda fica claro
        r(X + i, Y + j, 1, 1, side > 0.5 ? '#98a4b4' : side > -0.5 ? '#6c7787' : '#232936');
      }
    };
    curves.forEach(([d, i]) => bend(d, i * 16, long ? (i ? 3 : 1) : i ? 0 : 2, true));
    lanes.forEach((q) => { if (to > from) { put(from, q - 1, to - from, 3, '#232936'); put(from, q - 1, to - from, 1, '#98a4b4'); put(from, q, to - from, 1, '#6c7787'); } });
    o.turns.filter((t) => !t[2]).forEach(([d, i]) => {
      if (!o.turns.some((t) => !t[2] && t[1] === i && t[0] !== d)) { (long ? [3, 1] : [0, 2]).forEach((e) => bend(d, i * 16, e)); return; } // desvio: curva para os dois lados
      if (d % 3) return;
      lanes.forEach((q) => { const a = i * 16 + q; put(a - 1, 0, 3, size, '#232936'); put(a - 1, 0, 1, size, '#98a4b4'); put(a, 0, 1, size, '#6c7787'); }); // trilho dos dois lados: cruzamento
      lanes.forEach((q) => { put(i * 16, q - 1, size, 1, '#98a4b4'); put(i * 16, q, size, 1, '#6c7787'); });
    });
  }

  /* ---------- 5. AS PEÇAS QUE SE LIGAM ---------- */
  const inner = (cell, d) => (cell.on >> d & 1 ? 1 : 3); // folga dos enfeites até a beirada
  const LINKS = {
    balcao: { way: 'area', wall: true, vary: true, draw(o) {
      const edge = tom(o.tint, -0.25);
      surface(o, { pad: 1 }, (deep, light) => (deep === 0 ? K : deep === 1 ? tom(edge, light ? 0.3 : -0.3) : deep === 2 ? edge : deep === 3 && light ? tom(o.tint, 0.4) : o.tint));
      eachCell(o, (cell, x, y, n) => {
        const q = straight(cell) ? hash(n, o.luck + 3, 38) : 1;
        if (q < 0.2) { flask(x + 4, y + 4, 5, 'o'); flask(x + 9, y + 7, 4, 'w'); } else if (q < 0.4) { flask(x + 5, y + 5, 4, 'c'); r(x + 10, y + 5, 3, 4, K); r(x + 10, y + 5, 2, 3, 'V'); } else if (q < 0.7) r(x + 5, y + 8, 6, 1, tom(o.tint, -0.14));
      });
    } },
    bancada: { way: 'area', wall: true, vary: true, draw(o) {
      surface(o, { pad: 1 }, (deep, light) => (deep === 0 ? K : deep === 1 ? tom('#d3dae3', light ? 0.3 : -0.3) : deep === 2 ? (light ? '#f5f8fb' : '#aeb8c5') : '#d3dae3'));
      eachCell(o, (cell, x, y, n) => {
        const q = straight(cell) ? Math.floor(hash(n * 3, o.luck + 5, 41) * 7) : 6;
        if (q === 0) { flask(x + 4, y + 4, 6, 'v'); flask(x + 9, y + 8, 4, 'c'); } else if (q === 1) { r(x + 4, y + 4, 9, 7, K); r(x + 5, y + 5, 7, 5, 'm'); r(x + 5, y + 5, 7, 1, 'l'); r(x + 6, y + 7, 5, 2, 'c'); } else if (q === 2) { slab(x + 3, y + 5, 10, 6, 'l'); r(x + 5, y + 7, 1, 2, 'r'); r(x + 7, y + 7, 1, 2, 'p'); r(x + 9, y + 7, 1, 2, 'y'); } else if (q === 3) { paper(x + 4, y + 4, 5, 8); flask(x + 9, y + 5, 4, 'P'); } else if (q === 4) { slab(x + 4, y + 4, 8, 8, 'd'); r(x + 6, y + 6, 4, 4, 'l'); r(x + 7, y + 7, 2, 2, K); }
      });
    } },
    mesa: { way: 'area', wall: true, draw(o) {
      surface(o, { pad: 1 }, top(o.tint));
      eachCell(o, (cell, x, y, n) => [4, 8, 11].forEach((q, i) => { // veios da madeira, ao longo da peça
        const [a, w] = [3 + Math.floor(hash(n, i, 42) * 5), 4 + Math.floor(hash(i, n, 43) * 3)];
        if (o.turn % 2) r(x + q, y + a, 1, w, tom(o.tint, i % 2 ? 0.12 : -0.16)); else r(x + a, y + q, w, 1, tom(o.tint, i % 2 ? 0.12 : -0.16));
      }));
    } },
    tapete: { way: 'area', draw(o) {
      surface(o, { round: 0 }, (deep, light, x, y) => (deep === 0 ? ((x + y) % 2 ? 'f' : '') : deep === 1 ? tom(o.tint, -0.35) : deep === 4 ? tom(o.tint, 0.28) : deep > 6 && x % 8 >> 1 === y % 8 >> 1 && (x % 8 >> 1) % 2 ? tom(o.tint, 0.3) : o.tint));
    } },
    canteiro: { way: 'area', wall: true, draw(o) {
      surface(o, { pad: 1, round: 0 }, (deep, light, x, y) => (deep === 0 ? K : deep === 1 ? tom('#7a5638', light ? 0.3 : -0.3) : hash(x, y, 44) > 0.86 ? '#4a3423' : '#3a281b'));
      eachCell(o, (cell, x, y, n) => { for (let i = 0; i < 7; i++) {
        const spot = (d1, d2, s) => inner(cell, d1) + Math.floor(hash(i, n * 9 + o.seed, s) * (17 - 4 - inner(cell, d1) - inner(cell, d2)));
        const [a, b] = [x + spot(3, 1, 97), y + spot(0, 2, 98)];
        r(a, b, 4, 3, '#1d4a2b'); r(a, b, 3, 2, i % 3 ? '#3f8248' : '#5aa85a'); r(a, b, 1, 1, '#93b84f');
        if (hash(i, n + o.seed + 4, 99) > 0.68) r(a + 1, b + 1, 2, 2, ['r', 'y', 'P', 'w'][(i + n) % 4]);
      } });
    } },
    arbusto: { way: 'area', draw(o) { // cerca viva: folhas a mais nas emendas
      const { on, near } = o.at(0, 0);
      const more = [[2, -6], [10, 2], [2, 10], [-6, 2]].filter((_, d) => on >> d & 1).concat([[10, -6], [10, 10], [-6, 10], [-6, -6]].filter((_, d) => near >> d & 1 && on >> d & 1 && on >> (d + 1) % 4 & 1));
      canopy(16, 16, o.seed, LEAF[PIECES.arbusto.tints.indexOf(o.tint)] || LEAF[0], more.map(([x, y]) => [x, y, 12]));
    } },
    tubulacao: { way: 'line', wall: true, draw(o) { pipes(o, o.tint); } },
    valvula: { way: 'line', wall: true, any: 'tubulacao', draw(o) {
      pipes(o, o.pipe);
      oval(2, 2, 12, 12, K); oval(3, 3, 10, 10, o.tint); oval(5, 5, 6, 6, K); oval(6, 6, 4, 4, '#6c7787'); r(7, 3, 2, 10, o.tint); r(3, 7, 10, 2, o.tint); r(7, 7, 2, 2, 'w');
    } },
    esteira: { way: 'line', wall: true, flow: true, draw(o) {
      surface(o, { pad: 1, round: 3, thin: true }, (deep, light, x, y) => (deep === 0 || deep === 3 ? K : deep === 1 ? tom('#59667f', light ? 0.3 : -0.3) : deep === 2 ? ((x % 8 >> 1) + (y % 8 >> 1) === 2 ? 'l' : '#59667f') : '#2b313c'));
      eachCell(o, ({ on, wall, flow: [from, to] }, x, y) => { // na ponta fechada não cabe a seta
        const half = (d) => { if (on >> d & 1 || wall[d]) chevron(x + 8 + SIDES[d][0] * 4, y + 8 + SIDES[d][1] * 4, to, 'y'); };
        half(to); if ((from + 2) % 4 === to) half(from);
      });
    } },
    cabos: { way: 'line', wall: true, draw: cables },
    'faixa-perigo': { way: 'line', draw(o) { surface(o, { pad: 5, round: 4, thin: true, loose: true }, (deep, light, x, y) => ((x + y) >> 2 & 1 ? '#d9a93a' : '#1c2230')); } },
    'faixa-pista': { way: 'line', phase: 3, draw(o) { // tracejado que continua no mesmo passo de uma peça para outra
      eachCell(o, (cell, x, y) => {
        const ends = [0, 1, 2, 3].filter((d) => (cell.on | cell.open) >> d & 1);
        if (ends.length === 2 && (ends[0] + ends[1]) % 2) {
          const [cx, cy] = [ends.includes(1) ? 16 : 0, ends.includes(2) ? 16 : 0];
          for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) if (Math.abs(Math.hypot(i + 0.5 - cx, j + 0.5 - cy) - 8) < 1) r(x + i, y + j, 1, 1, o.tint);
          return;
        }
        ends.forEach((d) => { for (let i = d % 3 ? 8 : 0; i < (d % 3 ? 16 : 8); i++) {
          const s = o.spot[d % 2 ? 0 : 1] * 16 + (d % 2 ? x : y) + i;
          if ((s + 22) % 24 >= 14) continue;
          const col = hash(s % 48, d % 2 ? y : x, 45) > 0.85 ? tom(o.tint, -0.3) : o.tint;
          if (d % 2) r(x + i, y + 7, 1, 2, col); else r(x + 7, y + i, 2, 1, col);
        } });
      });
    } },
    sofa: { way: 'seat', wall: true, draw: seats },
    trilhos: { way: 'rail', draw: tracks },
    'sacos-areia': { way: 'pack', phase: 5, draw(o) { // as fileiras de sacos seguem no mesmo passo de uma peça para outra
      const long = o.turn % 2 === 0;
      const [cells, deep] = long ? [o.cols, o.rows] : [o.rows, o.cols];
      const [first, last] = long ? [o.at(0, 0).on & 8, o.at(o.cols - 1, 0).on & 2] : [o.at(0, 0).on & 1, o.at(0, o.rows - 1).on & 4];
      const from = (o.spot[long ? 0 : 1] * 16) % 10;
      eachCell(o, (cell, x, y) => SIDES.forEach((_, d) => { if (d % 2 !== o.turn % 2 || !(cell.on >> d & 1)) return; if (d % 2) r(x + (d === 1 ? 14 : 0), y, 2, 16, K); else r(x, y + (d ? 14 : 0), 16, 2, K); })); // não deixa fresta com o que encosta de lado
      const put = (a, b, w, h, fn) => (long ? fn(a, b, w, h) : fn(b, a, h, w));
      for (let j = 0; j < Math.max(1, Math.round((deep * 16 - 2) / 7)); j++) for (let x = -10 - from - (j % 2) * 5; x < cells * 16 + (last ? 0 : -3); x += 10) {
        const a = first ? x : Math.max(0, x);
        const w = (last ? x + 11 : Math.min(x + 11, cells * 16)) - a;
        if (w < 5) continue;
        const y = 1 + j * 6;
        put(a, y, w, 8, (...q) => slab(...q, j % 2 ? '#a8946a' : '#b7a377')); put(a + 2, y + 4, w - 4, 1, (...q) => r(...q, '#8d7a54')); put(a + w - 3, y + 2, 1, 4, (...q) => r(...q, '#8d7a54'));
      }
    } }
  };
  // Só em fila: valem os desenhos soltos, sem as pontas do lado ligado
  'estante gondola bebidas reagentes gavetas-frias console bloco tela arquibancada suporte-armas'.split(' ').forEach((id) => { LINKS[id] = { way: 'row' }; });
  Object.entries(LINKS).forEach(([id, link]) => { PIECES[id].link = link; });

  /* ---------- 6. PEÇA NO TERRENO E NA PAREDE ---------- */
  // Peça que não toca o chão, ou cujo desenho é a parte de cima dela: o piso não encosta
  const FLOATS = new Set('arvore arvore-seca camera tela neon painel-eletrico lampada emergencia tocha poste semaforo torre-vigia caixa-dagua guindaste antena portal bandeira ponto-onibus barraca-comida banca escora vagao claraboia gondola'.split(' '));
  // Peça que tem costas: com uma parede atrás, encosta nela
  const rootOf = (def) => def.like || def.id; // o que nasceu de uma peça do acervo, no Editor de sprites, se comporta como ela
  const BACKED = new Set(('estante arquivo geladeira fogao guarda-roupa cama beliche televisao jukebox maquina-lavar bebedouro bebidas reagentes remedios lavatorio pia gavetas-frias painel-eletrico venda cofre rack console terminal tela neon vaso-sanitario chuveiro '
    + 'suporte-armas capsula-dormir criogenica cama-hospitalar maca monitor estacao-medica mesa-computador camera tocha emergencia poltrona banco impressora microscopio tanque bau').split(' '));
  function skirtOf(q, rows) { // o que o piso faz no pé da peça
    if (!q.def.up || FLOATS.has(rootOf(q.def))) return null;
    const { x, y } = q.it;
    const [w, h] = M.spanOf(q.it);
    const [nx, ny] = [Math.max(1, Math.round(w)), Math.max(1, Math.round(h))];
    let land = '';
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const row = rows[Math.floor(y - h / 2 + ((j + 0.5) * h) / ny)]; const ch = (row && row[Math.floor(x - w / 2 + ((i + 0.5) * w) / nx)]) || '.'; land += ART.hasFoot(ch) ? ch : '.'; }
    if (!/[^.]/.test(land)) return null;
    const vary = (Math.floor(x) * 5 + Math.floor(y) * 11) & 3; // para duas caixas lado a lado não saírem com o mesmo mato
    return { key: land + nx + vary, paint(px, solid, cw, ch) {
      for (let j = 1; j < ch - 1; j++) for (let i = 1; i < cw - 1; i++) {
        const at = j * cw + i;
        const around = solid[at - 1] + solid[at + 1] + solid[at - cw] + solid[at + cw];
        if (solid[at] ? around === 4 : !around) continue;
        const [a, b] = [Math.floor(((i - SIDE) * nx) / (cw - SIDE * 2)), Math.floor(((j - SIDE) * ny) / (ch - SIDE * 2))];
        const color = ART.pieceFoot(land[Math.max(0, Math.min(ny - 1, b)) * nx + Math.max(0, Math.min(nx - 1, a))], i + vary * 37, j + vary * 23, !solid[at]);
        if (color) px[at] = color;
      }
    } };
  }
  function leanOf(q, o) { // quantos pixels a peça anda até a parede que está atrás dela
    if (!q.off || !BACKED.has(rootOf(q.def))) return null;
    const [a, b] = SIDES[q.turn];
    let gap = 0;
    for (let i = 0; i < (a ? q.h : q.w); i++) {
      const to = wallAt(q, o, a ? (a > 0 ? q.x + q.w : q.x - 1) : q.x + i, b ? (b > 0 ? q.y + q.h : q.y - 1) : q.y + i);
      if (!to || (gap && to !== gap)) return null;
      gap = to;
    }
    return [a * gap, b * gap];
  }

  /* ---------- 7. NA HORA DE PÔR ---------- */
  const pieceOf = (it) => (it && it.k === 'obj' && M.defOf(it)) || {};
  const adapts = (it) => !it.scale && Boolean(pieceOf(it).link || BACKED.has(rootOf(pieceOf(it)))); // tem encaixe automático para ligar e desligar
  const pulls = (it) => Boolean(pieceOf(it).link) && !it.solo && !it.scale; // arrastar com ela na mão puxa uma fila
  // A peça está com as costas numa parede e com o resto no chão livre
  function leans(it, o) {
    const q = Object.assign({ it, def: pieceOf(it) }, placeOf(it, pieceOf(it)));
    if (!leanOf(q, o)) return null;
    for (let y = q.y; y < q.y + q.h; y++) for (let x = q.x; x < q.x + q.w; x++) if (!o.rows[y] || !o.rows[y][x] || isWall(o.rows[y][x])) return null;
    return q;
  }
  // Peça com costas: dos quatro giros, o que encosta na parede mais perto do ponteiro p. at(rot) devolve a peça naquele giro, já no lugar
  function faceWall(it, at, p, o) {
    const rot = (((it.rot || 0) % 360) + 360) % 360;
    const best = it.solo || rot % 90 || !BACKED.has(rootOf(pieceOf(it))) ? [] : [0, 90, 180, 270].map((n) => leans(at((rot + n) % 360), o)).filter(Boolean)
      .map((q) => [[p.y - q.y, q.x + q.w - p.x, q.y + q.h - p.y, p.x - q.x][q.turn], q.it]).sort((a, b) => a[0] - b[0]);
    return best.length ? best[0][1] : at(rot);
  }
  // A fila que se puxa com o ponteiro do ponto from até o ponto to, com uma esquina no máximo: a lista de peças. across: ela sai na horizontal
  function pull(it, from, to, across, o) {
    const def = pieceOf(it);
    const deep = Math.max(1, Math.round(def.grow ? it.h : def.h)); // a largura da fila
    const [a, b] = [from, to].map((p) => ({ x: Math.max(0, Math.min(o.rows[0].length - deep, Math.round(p.x - deep / 2))), y: Math.max(0, Math.min(o.rows.length - deep, Math.round(p.y - deep / 2))) })); // o canto de cima, à esquerda, do começo e do fim
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const sideways = dx && dy ? across : Boolean(dx);
    const runs = sideways ? [[dx < 0 ? 3 : 1, Math.min(a.x, b.x), a.y, Math.abs(dx) + deep]] : [[dy < 0 ? 0 : 2, a.x, Math.min(a.y, b.y), Math.abs(dy) + deep]];
    if (dx && dy) runs.push(sideways ? [dy < 0 ? 0 : 2, b.x, dy < 0 ? b.y : a.y + deep, Math.abs(dy)] : [dx < 0 ? 3 : 1, dx < 0 ? b.x : a.x + deep, b.y, Math.abs(dx)]);
    const put = ([d, x, y, long], hand) => { // hand: para que lado ficam as costas, contando de quem anda pela fila. 3 é a esquerda
      const turn = (d + hand) % (def.link.flow || BACKED.has(def.id) || def.link.way === 'seat' ? 4 : 2);
      const size = def.grow ? long : def.w;
      return Array.from({ length: def.grow ? 1 : Math.floor(long / size) }, (_, i) => {
        const [u, v] = [def.grow ? long / 2 : (i + 0.5) * size, deep / 2];
        return Object.assign({}, it, { w: size, h: deep, rot: turn * 90, flip: false, x: x + (d % 2 ? u : v), y: y + (d % 2 ? v : u) });
      });
    };
    const now = (Math.round((it.rot || 0) / 90) - runs[0][0] + 8) % 4;
    let hand = def.link.flow || now % 2 === 0 ? 3 : now;
    return [].concat(...runs.map((run) => {
      const good = def.link.flow ? hand : [hand, 4 - hand].find((n) => put(run, n).some((piece) => leans(piece, o)));
      hand = good || hand;
      return put(run, hand);
    }));
  }

  Object.assign(ART, { fitAll, fitting: { adapts, pulls, faceWall, pull } });
})();
