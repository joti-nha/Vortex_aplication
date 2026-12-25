/* =====================================================================
   VORTEX | mapas-motor.js
   Motor da aba Mapas: geradores, pintura de células, geometria dos itens
   e desenho da cena num <canvas>. Não mexe na tela nem no banco (mapas.js).

   Tudo é medido em células. Uma cena é:
     { name, theme, texture, dark, grid, layers: [], floors: [], items: [] }
   Andar: { id, name, rows: ['..##..', ...], bg }   uma letra por célula
   Item:  { id, k, f: andar, l: camada, z, x, y, ... }   x e y são o centro
     k: 'obj' | 'token' | 'light' | 'line' | 'rect' | 'circle'
   ===================================================================== */
(function () {
  'use strict';

  /* ---------- 1. CÉLULAS ---------- */
  const EMPTY = '.';
  const DOOR = 'D';
  const STAIRS = 'S';
  const TERRAINS = [
    { id: '#', name: 'Chão', color: '' }, // a cor vem do tema
    { id: ',', name: 'Terra', color: '#9a7b4f' },
    { id: '"', name: 'Grama', color: '#5f8a45' },
    { id: '=', name: 'Madeira', color: '#8f6238' },
    { id: '~', name: 'Água', color: '#3b7fc4' },
    { id: '^', name: 'Lava', color: '#d9482b' }
  ];
  const TERRAIN_COLOR = Object.fromEntries(TERRAINS.map((t) => [t.id, t.color]));
  const THEMES = {
    pedra: { name: 'Pedra', back: '#24212c', floor: '#d6cfc0', wall: '#0d0b12', hatch: '#6b6478', ink: '#000000', texture: 'slab' },
    pergaminho: { name: 'Pergaminho', back: '#e9dcc1', floor: '#fffaf0', wall: '#2d2418', hatch: '#2d2418', ink: '#2d2418', texture: 'slab' },
    caverna: { name: 'Caverna', back: '#1b1712', floor: '#8b7a60', wall: '#0b0907', hatch: '#5a4c38', ink: '#000000', texture: 'pebble' },
    floresta: { name: 'Floresta', back: '#24391f', floor: '#b49a68', wall: '#142012', hatch: '#4d6b41', ink: '#1c2a12', texture: 'grass' },
    scifi: { name: 'Sci-fi', back: '#060912', floor: '#1d2740', wall: '#22d3ee', hatch: '#22d3ee', ink: '#22d3ee', texture: 'panel' }
  };
  const MIN_SIDE = 5;
  const MAX_SIDE = 100;
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const isFloor = (c) => Boolean(c) && c !== EMPTY;

  const emptyRows = (cols, rows) => Array.from({ length: rows }, () => EMPTY.repeat(cols));
  const sizeOf = (floor) => ({ cols: floor.rows[0].length, rows: floor.rows.length });
  const toGrid = (rows) => rows.map((r) => r.split(''));
  const toRows = (grid) => grid.map((r) => r.join(''));

  function resizeRows(rows, cols, count) {
    return Array.from({ length: count }, (_, y) => (rows[y] || '').slice(0, cols).padEnd(cols, EMPTY));
  }
  // Pinta um retângulo de células; os cantos podem vir em qualquer ordem
  function fillRect(rows, x0, y0, x1, y1, c) {
    const left = Math.max(0, Math.min(x0, x1));
    const right = Math.min(rows[0].length - 1, Math.max(x0, x1));
    if (right < left) return rows;
    const top = Math.min(y0, y1);
    const bottom = Math.max(y0, y1);
    return rows.map((r, y) => (y < top || y > bottom ? r : r.slice(0, left) + c.repeat(right - left + 1) + r.slice(right + 1)));
  }
  // Pinta do ponto a ao b com um pincel de lado 2*radius+1, sem falhas quando o mouse corre
  function paintLine(rows, a, b, radius, c) {
    const steps = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y), 1);
    let out = rows;
    for (let i = 0; i <= steps; i++) {
      const x = Math.round(a.x + ((b.x - a.x) * i) / steps);
      const y = Math.round(a.y + ((b.y - a.y) * i) / steps);
      out = fillRect(out, x - radius, y - radius, x + radius, y + radius, c);
    }
    return out;
  }

  /* ---------- 2. GERADORES (a mesma semente dá sempre o mesmo mapa) ---------- */
  function randomFrom(seed) { // xorshift de 32 bits
    let s = (Math.imul(seed | 0, 2654435761) ^ 0x9e3779b9) | 0 || 1;
    const next = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
    for (let i = 0; i < 8; i++) next();
    return { next, int: (min, max) => min + Math.floor(next() * (max - min + 1)) };
  }
  const SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]];

  // Masmorra: salas espalhadas, cada uma ligada à mais próxima já ligada, com alguns atalhos
  function dungeon(cols, rows, seed, opts) {
    const rnd = randomFrom(seed);
    const g = toGrid(emptyRows(cols, rows));
    const rooms = [];
    for (let i = 0; i < 600 && rooms.length < opts.rooms; i++) {
      const w = rnd.int(3, clamp(Math.floor(cols / 3), 3, 10));
      const h = rnd.int(3, clamp(Math.floor(rows / 3), 3, 8));
      if (cols - w - 1 < 1 || rows - h - 1 < 1) continue;
      const x = rnd.int(1, cols - w - 1);
      const y = rnd.int(1, rows - h - 1);
      if (rooms.some((r) => x < r.x + r.w + 2 && x + w + 2 > r.x && y < r.y + r.h + 2 && y + h + 2 > r.y)) continue;
      rooms.push({ x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1) });
    }
    const owner = new Map(); // célula -> sala
    rooms.forEach((r, i) => {
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) { g[y][x] = '#'; owner.set(x + ',' + y, i); }
    });
    const dig = (x, y) => { if (g[y][x] === EMPTY) g[y][x] = '#'; };
    const corridor = (a, b) => {
      const horizontalFirst = rnd.next() < 0.5;
      const kx = horizontalFirst ? a.cy : b.cy;
      const ky = horizontalFirst ? b.cx : a.cx;
      for (let x = Math.min(a.cx, b.cx); x <= Math.max(a.cx, b.cx); x++) dig(x, kx);
      for (let y = Math.min(a.cy, b.cy); y <= Math.max(a.cy, b.cy); y++) dig(ky, y);
    };
    const dist = (a, b) => Math.abs(a.cx - b.cx) + Math.abs(a.cy - b.cy);
    const linked = rooms.slice(0, 1);
    const left = rooms.slice(1);
    while (left.length) {
      let best = null;
      left.forEach((r) => linked.forEach((o) => { const d = dist(r, o); if (!best || d < best.d) best = { r, o, d }; }));
      corridor(best.o, best.r);
      linked.push(best.r);
      left.splice(left.indexOf(best.r), 1);
    }
    for (let i = 0; i < Math.floor(rooms.length / 4); i++) corridor(rooms[rnd.int(0, rooms.length - 1)], rooms[rnd.int(0, rooms.length - 1)]);

    // porta: corredor com parede dos dois lados, colado numa sala
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < cols - 1; x++) {
        if (g[y][x] !== '#' || owner.has(x + ',' + y)) continue;
        const room = (dx, dy) => owner.has((x + dx) + ',' + (y + dy));
        const wall = (dx, dy) => g[y + dy][x + dx] === EMPTY;
        const along = (wall(-1, 0) && wall(1, 0) && (room(0, -1) || room(0, 1))) || (wall(0, -1) && wall(0, 1) && (room(-1, 0) || room(1, 0)));
        const doorNear = SIDES.some(([dx, dy]) => g[y + dy][x + dx] === DOOR);
        if (along && !doorNear && rnd.next() < 0.75) g[y][x] = DOOR;
      }
    }
    if (rooms.length > 1) { // escadas nas duas salas mais distantes
      let far = null;
      rooms.forEach((a) => rooms.forEach((b) => { const d = dist(a, b); if (!far || d > far.d) far = { a, b, d }; }));
      g[far.a.cy][far.a.cx] = STAIRS;
      g[far.b.cy][far.b.cx] = STAIRS;
    }
    return toRows(g);
  }

  function regions(g) { // grupos de células de piso ligadas, do maior para o menor
    const seen = g.map((r) => r.map(() => false));
    const out = [];
    g.forEach((r, y0) => r.forEach((c, x0) => {
      if (!isFloor(c) || seen[y0][x0]) return;
      const cells = [[x0, y0]];
      seen[y0][x0] = true;
      for (let i = 0; i < cells.length; i++) {
        SIDES.forEach(([dx, dy]) => {
          const x = cells[i][0] + dx;
          const y = cells[i][1] + dy;
          if (g[y] && isFloor(g[y][x]) && !seen[y][x]) { seen[y][x] = true; cells.push([x, y]); }
        });
      }
      out.push(cells);
    }));
    return out.sort((a, b) => b.length - a.length);
  }

  // Caverna: ruído suavizado, só com a maior galeria. Se sair pequena, tenta outra semente derivada.
  function cave(cols, rows, seed, opts) {
    let best = [];
    let rnd = null;
    for (let attempt = 0; attempt < 8 && best.length < cols * rows * 0.35; attempt++) {
      const r = randomFrom(seed + attempt * 7919);
      let g = toGrid(emptyRows(cols, rows)).map((line, y) => line.map((_, x) => (x && y && x < cols - 1 && y < rows - 1 && r.next() > 0.42 ? '#' : EMPTY)));
      for (let pass = 0; pass < 5; pass++) {
        g = g.map((line, y) => line.map((c, x) => {
          if (!x || !y || x === cols - 1 || y === rows - 1) return EMPTY;
          let walls = 0;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && g[y + dy][x + dx] === EMPTY) walls++;
          return walls > 4 ? EMPTY : walls < 4 ? '#' : c;
        }));
      }
      const biggest = regions(g)[0] || [];
      if (biggest.length > best.length || !rnd) { best = biggest; rnd = r; }
    }
    const out = toGrid(emptyRows(cols, rows));
    best.forEach(([x, y]) => { out[y][x] = '#'; });
    if (opts.water && best.length) { // poças que se espalham a partir de um ponto
      for (let pool = rnd.int(1, 3); pool > 0; pool--) {
        const cells = [best[rnd.int(0, best.length - 1)]];
        for (let n = rnd.int(10, 30); n > 0; n--) {
          const [x, y] = cells[rnd.int(0, cells.length - 1)];
          out[y][x] = '~';
          const [dx, dy] = SIDES[rnd.int(0, 3)];
          if (isFloor(out[y + dy][x + dx])) cells.push([x + dx, y + dy]);
        }
      }
    }
    return toRows(out);
  }

  // Labirinto: corredores de uma célula, um caminho só entre dois pontos
  function maze(cols, rows, seed) {
    const rnd = randomFrom(seed);
    const g = toGrid(emptyRows(cols, rows));
    const w = (cols - 1) >> 1;
    const hh = (rows - 1) >> 1;
    const trail = [[0, 0]];
    g[1][1] = '#';
    while (trail.length) {
      const [x, y] = trail[trail.length - 1];
      const open = SIDES.filter(([dx, dy]) => x + dx >= 0 && y + dy >= 0 && x + dx < w && y + dy < hh && g[1 + (y + dy) * 2][1 + (x + dx) * 2] === EMPTY);
      if (!open.length) { trail.pop(); continue; }
      const [dx, dy] = open[rnd.int(0, open.length - 1)];
      g[1 + y * 2 + dy][1 + x * 2 + dx] = '#';
      g[1 + (y + dy) * 2][1 + (x + dx) * 2] = '#';
      trail.push([x + dx, y + dy]);
    }
    g[1][1] = STAIRS;
    g[1 + (hh - 1) * 2][1 + (w - 1) * 2] = STAIRS;
    return toRows(g);
  }

  const GENERATORS = [
    { id: 'dungeon', name: 'Masmorra', make: dungeon },
    { id: 'cave', name: 'Caverna', make: cave },
    { id: 'maze', name: 'Labirinto', make: maze }
  ];

  /* ---------- 3. ITENS ---------- */
  const tokenRadius = (it) => (it.size || 1) * 0.45;
  // Caixa sem rotação: { x, y, w, h } com x e y no canto
  function boundsOf(it) {
    if (it.k === 'token') { const r = tokenRadius(it); return { x: it.x - r, y: it.y - r, w: r * 2, h: r * 2 }; }
    if (it.k === 'light') return { x: it.x - 0.4, y: it.y - 0.4, w: 0.8, h: 0.8 };
    if (it.k === 'circle') return { x: it.x - it.r, y: it.y - it.r, w: it.r * 2, h: it.r * 2 };
    if (it.k === 'line') {
      const xs = it.pts.filter((_, i) => i % 2 === 0);
      const ys = it.pts.filter((_, i) => i % 2 === 1);
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      return { x: it.x + x, y: it.y + y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
    }
    return { x: it.x - it.w / 2, y: it.y - it.h / 2, w: it.w, h: it.h };
  }
  function segmentDistance(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    return Math.hypot(px - ax - t * dx, py - ay - t * dy);
  }
  function hits(it, x, y, slack) {
    if (it.k === 'token') return Math.hypot(x - it.x, y - it.y) <= tokenRadius(it) + slack;
    if (it.k === 'light') return Math.hypot(x - it.x, y - it.y) <= 0.4 + slack;
    if (it.k === 'circle') return Math.hypot(x - it.x, y - it.y) <= it.r + slack;
    if (it.k === 'line') {
      const reach = (it.width || 0.1) / 2 + slack;
      for (let i = 0; i + 3 < it.pts.length; i += 2) {
        if (segmentDistance(x - it.x, y - it.y, it.pts[i], it.pts[i + 1], it.pts[i + 2], it.pts[i + 3]) <= reach) return true;
      }
      return false;
    }
    const a = (-(it.rot || 0) * Math.PI) / 180; // desfaz a rotação do objeto
    const dx = x - it.x;
    const dy = y - it.y;
    return Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) <= it.w / 2 + slack && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) <= it.h / 2 + slack;
  }
  // Traço a partir de pontos absolutos [x, y, x, y...]: guarda o centro e os pontos em volta dele
  function lineFrom(pts) {
    const xs = pts.filter((_, i) => i % 2 === 0);
    const ys = pts.filter((_, i) => i % 2 === 1);
    const x = (Math.min(...xs) + Math.max(...xs)) / 2;
    const y = (Math.min(...ys) + Math.max(...ys)) / 2;
    const round = (v) => Math.round(v * 100) / 100;
    return { x: round(x), y: round(y), pts: pts.map((v, i) => round(v - (i % 2 ? y : x))) };
  }
  // Da mais ao fundo para a mais à frente, só o andar pedido
  function sortedItems(scene, floorId) {
    const order = new Map(scene.layers.map((l, i) => [l.id, i]));
    return scene.items.filter((it) => it.f === floorId)
      .sort((a, b) => (order.get(a.l) || 0) - (order.get(b.l) || 0) || (a.z || 0) - (b.z || 0));
  }
  function structureFrom(items) { // itens viram um conjunto com o centro em 0,0
    const boxes = items.map(boundsOf);
    const x0 = Math.min(...boxes.map((b) => b.x));
    const y0 = Math.min(...boxes.map((b) => b.y));
    const x1 = Math.max(...boxes.map((b) => b.x + b.w));
    const y1 = Math.max(...boxes.map((b) => b.y + b.h));
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    return {
      w: Math.round((x1 - x0) * 100) / 100,
      h: Math.round((y1 - y0) * 100) / 100,
      items: items.map((it) => { const o = Object.assign({}, it, { x: it.x - cx, y: it.y - cy }); ['id', 'f', 'l', 'hidden'].forEach((k) => delete o[k]); return o; })
    };
  }

  /* ---------- 4. GRADE ---------- */
  const HEX_ROW = Math.sqrt(3) / 2; // distância entre fileiras de hexágonos de largura 1
  function hexCenter(x, y) {
    const near = Math.floor(y / HEX_ROW - 0.5);
    let best = null;
    for (let r = near; r <= near + 2; r++) {
      const shift = r % 2 ? 1 : 0.5;
      const c = { x: Math.round(x - shift) + shift, y: r * HEX_ROW + 0.5 };
      const d = Math.hypot(x - c.x, y - c.y);
      if (!best || d < best.d) best = { x: c.x, y: c.y, d };
    }
    return { x: best.x, y: best.y };
  }
  // Encaixa o centro de algo de w por h: lado ímpar fica no meio da célula; par, no cruzamento
  function snap(grid, x, y, w, h) {
    if (!grid.snap) return { x, y };
    if (grid.type === 'hex') return hexCenter(x, y);
    const fit = (v, side) => (Math.round(side || 1) % 2 ? Math.floor(v) + 0.5 : Math.round(v));
    return { x: fit(x, w), y: fit(y, h) };
  }

  /* ---------- 5. IMAGENS ----------
     Os itens guardam uma referência ("img:ID" ou um endereço). load(ref) busca o conteúdo. */
  function imageCache(load, onReady) {
    const cache = new Map();
    return function get(ref) {
      if (!ref) return null;
      if (!cache.has(ref)) {
        const entry = { img: null };
        cache.set(ref, entry);
        Promise.resolve(load(ref)).then((src) => {
          if (!src) return;
          const img = new Image();
          img.onload = () => { entry.img = img; onReady(); };
          img.src = src;
        }).catch((e) => { cache.delete(ref); console.warn(e); });
      }
      return cache.get(ref).img;
    };
  }

  /* ---------- 6. DESENHO DO ANDAR ---------- */
  const noise = (x, y, n) => { // número de 0 a 1 fixo para cada célula: a textura não muda a cada quadro
    let v = Math.imul(x + 11, 374761393) ^ Math.imul(y + 7, 668265263) ^ Math.imul(n + 3, 2147483647);
    v = Math.imul(v ^ (v >>> 13), 1274126177);
    return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
  };
  const rgba = (hex, a) => 'rgba(' + parseInt(hex.slice(1, 3), 16) + ',' + parseInt(hex.slice(3, 5), 16) + ',' + parseInt(hex.slice(5, 7), 16) + ',' + a + ')';

  const TEXTURES = {
    slab(c, x, y, s, ink) { // lajotas com a junta desencontrada
      c.strokeStyle = rgba(ink, 0.17);
      c.beginPath();
      [0, 0.5].forEach((row, i) => {
        const cut = 0.25 + noise(x, y, i) * 0.5;
        c.moveTo(x * s, (y + row) * s); c.lineTo((x + 1) * s, (y + row) * s);
        c.moveTo((x + cut) * s, (y + row) * s); c.lineTo((x + cut) * s, (y + row + 0.5) * s);
      });
      c.stroke();
    },
    pebble(c, x, y, s, ink) {
      c.fillStyle = rgba(ink, 0.16);
      for (let i = 0; i < 4; i++) { c.beginPath(); c.arc((x + noise(x, y, i)) * s, (y + noise(x, y, i + 9)) * s, (0.03 + noise(x, y, i + 20) * 0.07) * s, 0, 7); c.fill(); }
    },
    grass(c, x, y, s, ink) {
      c.strokeStyle = rgba(ink, 0.4);
      c.beginPath();
      for (let i = 0; i < 5; i++) {
        const gx = (x + noise(x, y, i)) * s;
        const gy = (y + noise(x, y, i + 9)) * s;
        c.moveTo(gx, gy); c.lineTo(gx + (noise(x, y, i + 20) - 0.5) * 0.12 * s, gy - 0.13 * s);
      }
      c.stroke();
    },
    panel(c, x, y, s, ink) {
      c.strokeStyle = rgba(ink, 0.3);
      c.strokeRect((x + 0.07) * s, (y + 0.07) * s, 0.86 * s, 0.86 * s);
      if (noise(x, y, 1) > 0.85) { c.fillStyle = rgba(ink, 0.18); c.fillRect((x + 0.3) * s, (y + 0.3) * s, 0.4 * s, 0.4 * s); }
    },
    wood(c, x, y, s) {
      c.strokeStyle = 'rgba(40,20,5,0.4)';
      c.beginPath();
      [0, 1 / 3, 2 / 3].forEach((row, i) => {
        const cut = noise(x, y, i);
        c.moveTo(x * s, (y + row) * s); c.lineTo((x + 1) * s, (y + row) * s);
        if (cut > 0.4) { c.moveTo((x + cut) * s, (y + row) * s); c.lineTo((x + cut) * s, (y + row + 1 / 3) * s); }
      });
      c.stroke();
    },
    waves(c, x, y, s) {
      c.strokeStyle = 'rgba(255,255,255,0.35)';
      c.beginPath();
      [0.3, 0.75].forEach((row, i) => {
        const gx = (x + noise(x, y, i) * 0.4) * s;
        const gy = (y + row) * s;
        c.moveTo(gx, gy); c.quadraticCurveTo(gx + 0.12 * s, gy - 0.12 * s, gx + 0.25 * s, gy); c.quadraticCurveTo(gx + 0.38 * s, gy + 0.12 * s, gx + 0.5 * s, gy);
      });
      c.stroke();
    },
    cracks(c, x, y, s) {
      c.strokeStyle = 'rgba(253,224,71,0.65)';
      c.beginPath();
      c.moveTo(x * s, (y + noise(x - 1, y, 5)) * s); // termina onde a célula vizinha começa
      c.lineTo((x + 0.3 + noise(x, y, 2) * 0.4) * s, (y + noise(x, y, 3)) * s);
      c.lineTo((x + 1) * s, (y + noise(x, y, 5)) * s);
      c.stroke();
    }
  };
  const TERRAIN_TEXTURE = { ',': 'pebble', '"': 'grass', '=': 'wood', '~': 'waves', '^': 'cracks' };

  function wallPath(rows, s, area) {
    const p = new Path2D();
    const at = (x, y) => isFloor(rows[y] && rows[y][x]);
    for (let y = area.y0; y <= area.y1; y++) {
      for (let x = area.x0; x <= area.x1; x++) {
        if (at(x, y) !== at(x, y - 1)) { p.moveTo(x * s, y * s); p.lineTo((x + 1) * s, y * s); }
        if (at(x, y) !== at(x - 1, y)) { p.moveTo(x * s, y * s); p.lineTo(x * s, (y + 1) * s); }
      }
    }
    return p;
  }
  function hatchPattern(ctx, s, color) {
    const side = Math.max(4, Math.round(s * 0.22));
    const tile = document.createElement('canvas');
    tile.width = tile.height = side;
    const c = tile.getContext('2d');
    c.strokeStyle = color;
    c.lineWidth = Math.max(1, s * 0.03);
    c.beginPath();
    [-1, 0, 1].forEach((k) => { c.moveTo(k * side, side); c.lineTo((k + 1) * side, 0); });
    c.stroke();
    return ctx.createPattern(tile, 'repeat');
  }

  // Área que mudou entre duas versões do mesmo andar: { x0, y0, x1, y1 } (x1 e y1 ficam de fora)
  function changedArea(a, b) {
    let area = null;
    b.forEach((line, y) => {
      if (line === a[y]) return;
      let x0 = 0;
      let x1 = line.length;
      while (line[x0] === a[y][x0]) x0++;
      while (line[x1 - 1] === a[y][x1 - 1]) x1--;
      area = area ? { x0: Math.min(area.x0, x0), y0: area.y0, x1: Math.max(area.x1, x1), y1: y + 1 } : { x0, y0: y, x1, y1: y + 1 };
    });
    return area;
  }
  const grow = (area, n, cols, rows) => ({ x0: Math.max(0, area.x0 - n), y0: Math.max(0, area.y0 - n), x1: Math.min(cols, area.x1 + n), y1: Math.min(rows, area.y1 + n) });

  /* Desenha o andar num canvas próprio, com s pixels por célula. Com old ({ canvas, rows }),
     refaz só a parte que mudou: num mapa grande, é o que deixa o pincel leve. */
  function renderFloor(floor, themeId, texture, s, old) {
    const { cols, rows } = sizeOf(floor);
    const theme = THEMES[themeId] || THEMES.pedra;
    const changed = old ? changedArea(old.rows, floor.rows) : { x0: 0, y0: 0, x1: cols, y1: rows };
    const cv = old ? old.canvas : document.createElement('canvas');
    if (!changed) return cv;
    if (!old) { cv.width = cols * s; cv.height = rows * s; }
    const c = cv.getContext('2d');
    const redo = grow(changed, 1, cols, rows); // a parede e a hachura invadem a célula vizinha
    const area = grow(redo, 1, cols, rows);
    c.save();
    c.beginPath(); c.rect(redo.x0 * s, redo.y0 * s, (redo.x1 - redo.x0) * s, (redo.y1 - redo.y0) * s); c.clip();
    c.clearRect(0, 0, cv.width, cv.height);
    if (!floor.bg) { c.fillStyle = theme.back; c.fillRect(0, 0, cv.width, cv.height); } // com imagem de fundo, o vazio fica transparente
    const walls = wallPath(floor.rows, s, area);
    const eachCell = (fn) => { for (let y = area.y0; y < area.y1; y++) for (let x = area.x0; x < area.x1; x++) fn(floor.rows[y], x, y); };
    c.lineCap = 'round';
    if (texture && !floor.bg) { c.strokeStyle = hatchPattern(c, s, rgba(theme.hatch, 0.8)); c.lineWidth = s * 0.9; c.stroke(walls); }
    eachCell((line, x, y) => {
      if (!isFloor(line[x])) return;
      c.fillStyle = TERRAIN_COLOR[line[x]] || theme.floor;
      c.fillRect(x * s, y * s, s, s);
    });
    if (texture) {
      c.lineWidth = Math.max(1, s * 0.03);
      eachCell((line, x, y) => { if (isFloor(line[x])) TEXTURES[TERRAIN_TEXTURE[line[x]] || theme.texture](c, x, y, s, TERRAIN_TEXTURE[line[x]] ? '#000000' : theme.ink); });
    }
    c.lineCap = 'square';
    c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = s * 0.34; c.stroke(walls); // sombra da parede
    c.strokeStyle = theme.wall; c.lineWidth = s * 0.14; c.stroke(walls);
    eachCell((line, x, y) => {
      if (line[x] === DOOR) {
        // a folha acompanha as paredes dos lados
        const across = !isFloor(line[x - 1]) && !isFloor(line[x + 1]);
        const w = across ? 0.8 : 0.24;
        const hh = across ? 0.24 : 0.8;
        c.fillStyle = '#8b5a2b'; c.fillRect((x + (1 - w) / 2) * s, (y + (1 - hh) / 2) * s, w * s, hh * s);
        c.strokeStyle = theme.wall; c.lineWidth = s * 0.06; c.strokeRect((x + (1 - w) / 2) * s, (y + (1 - hh) / 2) * s, w * s, hh * s);
      } else if (line[x] === STAIRS) {
        c.strokeStyle = theme.wall; c.lineWidth = s * 0.07;
        c.beginPath();
        for (let i = 1; i < 6; i++) { const half = 0.38 - i * 0.045; c.moveTo((x + 0.5 - half) * s, (y + i / 6) * s); c.lineTo((x + 0.5 + half) * s, (y + i / 6) * s); }
        c.stroke();
      }
    });
    c.restore();
    return cv;
  }

  /* ---------- 7. DESENHO DA CENA ---------- */
  function drawItem(c, it, getImage) {
    if (it.k === 'light') return;
    c.save();
    c.translate(it.x, it.y);
    if (it.k === 'line') {
      c.globalAlpha *= it.alpha || 1;
      c.strokeStyle = it.color; c.lineWidth = it.width || 0.1; c.lineCap = c.lineJoin = 'round';
      c.beginPath();
      for (let i = 0; i < it.pts.length; i += 2) { if (i) c.lineTo(it.pts[i], it.pts[i + 1]); else c.moveTo(it.pts[0], it.pts[1]); }
      c.stroke();
    } else if (it.k === 'rect' || it.k === 'circle') {
      c.beginPath();
      if (it.k === 'rect') c.rect(-it.w / 2, -it.h / 2, it.w, it.h); else c.arc(0, 0, it.r, 0, 7);
      c.fillStyle = rgba(it.color, 0.25); c.fill();
      c.strokeStyle = it.color; c.lineWidth = it.width || 0.06; c.stroke();
    } else if (it.k === 'obj') {
      c.rotate(((it.rot || 0) * Math.PI) / 180);
      const img = getImage(it.img);
      if (img) {
        const fit = Math.min(it.w / img.width, it.h / img.height);
        c.drawImage(img, (-img.width * fit) / 2, (-img.height * fit) / 2, img.width * fit, img.height * fit);
      } else if (!it.img) glyph(c, it.emoji || '📦', Math.min(it.w, it.h) * 0.8);
    } else if (it.k === 'token') {
      const r = tokenRadius(it);
      c.fillStyle = 'rgba(0,0,0,0.45)'; c.beginPath(); c.arc(0, r * 0.1, r, 0, 7); c.fill();
      c.fillStyle = it.color || '#2b7896'; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill();
      const img = getImage(it.img);
      if (img) {
        const fit = (r * 2) / Math.min(img.width, img.height);
        c.save(); c.clip(); c.drawImage(img, (-img.width * fit) / 2, (-img.height * fit) / 2, img.width * fit, img.height * fit); c.restore();
      } else glyph(c, (it.name || '?').trim().slice(0, 2).toUpperCase(), r * 0.8, '#ffffff');
      c.strokeStyle = '#ffffff'; c.lineWidth = r * 0.09; c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke();
    }
    c.restore();
  }
  function glyph(c, text, size, color) { // o canvas não desenha bem letra menor que 1 px: escreve grande e encolhe
    c.save();
    c.scale(size / 100, size / 100);
    c.font = (color ? '700 ' : '') + '100px Figtree, system-ui, "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = color || '#ffffff';
    c.fillText(text, 0, 6);
    c.restore();
  }
  // Nome e barra ficam por cima da escuridão e com letra de tamanho fixo na tela
  function drawTokenLabel(c, it, px) {
    const r = tokenRadius(it);
    const bar = (it.bars || [])[0];
    if (bar && bar.max > 0) {
      const w = r * 2;
      c.fillStyle = 'rgba(0,0,0,0.7)'; c.fillRect(it.x - r, it.y + r + 3 * px, w, 5 * px);
      const part = clamp(bar.now / bar.max, 0, 1);
      c.fillStyle = part > 0.5 ? '#4ade80' : part > 0.25 ? '#f0b85a' : '#ff6b57';
      c.fillRect(it.x - r, it.y + r + 3 * px, w * part, 5 * px);
    }
    if (!it.name) return;
    c.save();
    c.translate(it.x, it.y + r + (bar ? 17 : 12) * px);
    c.scale(px, px);
    c.font = '600 12px Figtree, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 3; c.lineJoin = 'round'; c.strokeStyle = 'rgba(0,0,0,0.85)'; c.strokeText(it.name, 0, 0);
    c.fillStyle = '#ffffff'; c.fillText(it.name, 0, 0);
    c.restore();
  }
  function gridPath(type, cols, rows) {
    const p = new Path2D();
    if (type === 'hex') {
      const R = 1 / Math.sqrt(3);
      for (let r = 0; r * HEX_ROW < rows; r++) {
        for (let q = 0; q < cols; q++) {
          const cx = q + (r % 2 ? 1 : 0.5);
          const cy = r * HEX_ROW + 0.5;
          for (let i = 0; i < 6; i++) {
            const a = ((60 * i - 30) * Math.PI) / 180;
            if (i) p.lineTo(cx + R * Math.cos(a), cy + R * Math.sin(a)); else p.moveTo(cx + R * Math.cos(a), cy + R * Math.sin(a));
          }
          p.closePath();
        }
      }
      return p;
    }
    for (let x = 0; x <= cols; x++) { p.moveTo(x, 0); p.lineTo(x, rows); }
    for (let y = 0; y <= rows; y++) { p.moveTo(0, y); p.lineTo(cols, y); }
    return p;
  }

  /* Um pintor guarda o que é caro de refazer (o andar pronto e a grade).
     draw(ctx, cena, opções): view { x, y, s } em pixels; w e h da área; ratio da tela;
     floorId; gm (vê o que está oculto); lift (itens fora do lugar enquanto são arrastados) */
  function createPainter(getImage) {
    let base = {};
    let lines = {};
    const shade = document.createElement('canvas');
    return function draw(ctx, scene, o) {
      const floor = scene.floors.find((f) => f.id === o.floorId) || scene.floors[0];
      const { cols, rows } = sizeOf(floor);
      const ratio = o.ratio || 1;
      const { x, y, s } = o.view;
      const px = 1 / s; // um pixel da tela, em células
      const camera = (c) => c.setTransform(ratio * s, 0, 0, ratio * s, ratio * x, ratio * y);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      camera(ctx);

      if (base.rows !== floor.rows || base.theme !== scene.theme || base.texture !== scene.texture || Boolean(base.bg) !== Boolean(floor.bg)) {
        const side = clamp(Math.floor(3000 / Math.max(cols, rows)), 24, 56);
        const old = base.theme === scene.theme && base.texture === scene.texture && base.floorId === floor.id && Boolean(base.bg) === Boolean(floor.bg) && base.size === cols + 'x' + rows ? base : null;
        base = { floorId: floor.id, rows: floor.rows, theme: scene.theme, texture: scene.texture, bg: floor.bg, size: cols + 'x' + rows, canvas: renderFloor(floor, scene.theme, scene.texture, side, old) };
      }
      const bg = getImage(floor.bg);
      if (floor.bg) { ctx.fillStyle = '#10161c'; ctx.fillRect(0, 0, cols, rows); }
      if (bg) ctx.drawImage(bg, 0, 0, cols, rows);
      ctx.drawImage(base.canvas, 0, 0, cols, rows);

      const grid = scene.grid;
      if (grid.show) {
        const key = grid.type + cols + 'x' + rows;
        if (lines.key !== key) lines = { key, path: gridPath(grid.type, cols, rows) };
        ctx.save();
        ctx.beginPath(); ctx.rect(0, 0, cols, rows); ctx.clip();
        ctx.strokeStyle = rgba(grid.color, grid.alpha); ctx.lineWidth = px;
        ctx.stroke(lines.path);
        ctx.restore();
      }

      const hiddenLayers = new Set(scene.layers.filter((l) => l.hidden).map((l) => l.id));
      const secret = (it) => it.hidden || hiddenLayers.has(it.l);
      const visible = sortedItems(scene, floor.id).filter((it) => o.gm || !secret(it)).map((it) => (o.lift && o.lift.get(it.id)) || it);
      visible.forEach((it) => {
        ctx.globalAlpha = secret(it) ? 0.4 : 1;
        drawItem(ctx, it, getImage);
      });
      ctx.globalAlpha = 1;

      const lights = visible.filter((it) => it.k === 'light');
      if (scene.dark > 0) {
        // o escuro é feito à parte, com um furo em cada luz. Quem mestra enxerga um pouco através dele.
        shade.width = ctx.canvas.width;
        shade.height = ctx.canvas.height;
        const c = shade.getContext('2d');
        camera(c);
        c.fillStyle = 'rgba(0,0,0,' + (o.gm && o.dimDark ? scene.dark * 0.65 : scene.dark) + ')';
        c.fillRect(-500, -500, cols + 1000, rows + 1000); // o que passa da borda do mapa também escurece
        c.globalCompositeOperation = 'destination-out';
        lights.forEach((l) => {
          const glow = c.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r);
          glow.addColorStop(0, 'rgba(0,0,0,1)'); glow.addColorStop(0.55, 'rgba(0,0,0,0.85)'); glow.addColorStop(1, 'rgba(0,0,0,0)');
          c.fillStyle = glow; c.beginPath(); c.arc(l.x, l.y, l.r, 0, 7); c.fill();
        });
        c.globalCompositeOperation = 'source-over';
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(shade, 0, 0);
        camera(ctx);
      }
      lights.forEach((l) => {
        const glow = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r);
        glow.addColorStop(0, rgba(l.color, 0.4 * (l.power || 1))); glow.addColorStop(0.6, rgba(l.color, 0.14 * (l.power || 1))); glow.addColorStop(1, rgba(l.color, 0));
        ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(l.x, l.y, l.r, 0, 7); ctx.fill();
        if (!o.gm || o.plain) return;
        ctx.fillStyle = l.color; ctx.strokeStyle = '#000000'; ctx.lineWidth = 1.5 * px;
        ctx.beginPath(); ctx.arc(l.x, l.y, 7 * px, 0, 7); ctx.fill(); ctx.stroke();
      });
      if (!o.plain) {
        visible.filter((it) => it.k === 'token').forEach((it) => { ctx.globalAlpha = secret(it) ? 0.5 : 1; drawTokenLabel(ctx, it, px); });
        ctx.globalAlpha = 1;
      }
    };
  }

  // Imagem do andar inteiro, sem marcas de edição (miniatura e "Baixar imagem")
  function snapshot(scene, floorId, side, getImage, target) {
    const floor = scene.floors.find((f) => f.id === floorId) || scene.floors[0];
    const { cols, rows } = sizeOf(floor);
    const s = side / Math.max(cols, rows);
    const cv = target || document.createElement('canvas');
    cv.width = Math.round(cols * s);
    cv.height = Math.round(rows * s);
    createPainter(getImage)(cv.getContext('2d'), scene, { view: { x: 0, y: 0, s }, floorId: floor.id, plain: true });
    return cv;
  }

  /* ---------- 8. IMPORTAR DO DUNGEONDRAFT (Universal VTT: .dd2vtt, .uvtt, .df2vtt) ---------- */
  function readVtt(text) {
    let data;
    try { data = JSON.parse(text); } catch (e) { data = null; }
    const res = data && data.resolution;
    if (!res || !res.map_size || !data.image) throw new Error('Este arquivo não é um mapa do Dungeondraft. Exporte no formato Universal VTT (.dd2vtt).');
    const from = res.map_origin || { x: 0, y: 0 };
    const side = (v) => clamp(Math.round(v) || MIN_SIDE, MIN_SIDE, MAX_SIDE);
    const color = (c) => { const hex = String(c || '').replace('#', '').slice(-6); return /^[0-9a-f]{6}$/i.test(hex) ? '#' + hex : '#ffd27a'; }; // vem como AARRGGBB
    return {
      image: 'data:' + (data.image.startsWith('/9j/') ? 'image/jpeg' : data.image.startsWith('UklGR') ? 'image/webp' : 'image/png') + ';base64,' + data.image,
      cols: side(res.map_size.x),
      rows: side(res.map_size.y),
      lights: (data.lights || []).filter((l) => l.position).slice(0, 200).map((l) => ({
        k: 'light', x: l.position.x - from.x, y: l.position.y - from.y, r: clamp(l.range || 4, 0.5, 40), color: color(l.color), power: clamp(l.intensity || 1, 0.1, 1)
      }))
    };
  }

  /* ---------- 9. DADOS ---------- */
  // "2d6+3", "d20", "1d8 + 2d4 - 1". Devolve { total, detail } ou null se não entender.
  function rollDice(text) {
    const clean = String(text).replace(/\s+/g, '').toLowerCase();
    if (!/^[+-]?(\d{0,2}d\d{1,3}|\d{1,4})([+-](\d{0,2}d\d{1,3}|\d{1,4}))*$/.test(clean)) return null;
    let total = 0;
    const parts = clean.match(/[+-]?[^+-]+/g).map((term) => {
      const sign = term[0] === '-' ? -1 : 1;
      const body = term.replace(/^[+-]/, '');
      if (body.indexOf('d') < 0) { total += sign * Number(body); return (sign < 0 ? '- ' : '+ ') + body; }
      const [n, faces] = body.split('d');
      const rolls = Array.from({ length: clamp(Number(n || 1), 1, 40) }, () => 1 + Math.floor(Math.random() * Math.max(1, Number(faces))));
      total += sign * rolls.reduce((a, b) => a + b, 0);
      return (sign < 0 ? '- ' : '+ ') + '[' + rolls.join(', ') + ']';
    });
    return { total, detail: parts.join(' ').replace(/^\+ /, '') };
  }

  window.VORTEX_MAPAS_MOTOR = {
    EMPTY, DOOR, STAIRS, TERRAINS, THEMES, GENERATORS, MIN_SIDE, MAX_SIDE,
    clamp, isFloor, emptyRows, sizeOf, resizeRows, fillRect, paintLine,
    tokenRadius, boundsOf, hits, lineFrom, sortedItems, structureFrom, snap,
    imageCache, createPainter, snapshot, drawItem, readVtt, rollDice
  };
})();
