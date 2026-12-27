/* =====================================================================
   VORTEX | mapas-motor.js
   Motor da aba Mapas: casas, conversão dos mapas antigos, geradores, geometria
   dos itens, luz e desenho da cena num <canvas>. Não mexe na tela nem no banco
   (mapas.js) e não tem arte: pisos, paredes e peças estão em mapas-arte.js.

   Tudo é medido em casas. Uma cena é:
     { v: 2, name, dark, back, grid, layers: [], floors: [], items: [] }
   Andar: { id, name, order, rows: ['AAaaA', ...], bg, bgTurn, bgFlip, ox, oy }
     uma letra por casa: minúscula é piso, maiúscula é parede, ponto é vazio.
     bg é a imagem de fundo, com o giro dela. ox e oy dizem quanto o andar está deslocado, para as escadas baterem.
   Item:  { id, k, f: andar, l: camada, z, x, y, ... }   x e y são o centro
     k: 'obj' | 'door' | 'wall' (parede traçada) | 'token' | 'light' | 'line' | 'rect' | 'circle' | 'entry'
     a: qual peça do acervo (obj e door) · look: qual boneco do acervo (token), com dye, as cores dele. rot diz para onde ele olha: 0 é para baixo
   Índice: 1 Casas · 2 Mapas antigos · 3 Geradores · 4 Itens · 5 Girar, espelhar e medir
           6 Guardar · 7 Grade · 8 Imagens · 9 Luz · 10 Desenho da cena · 11 Dungeondraft · 12 Dados
   ===================================================================== */
(function () {
  'use strict';

  /* ---------- 1. CASAS ---------- */
  const EMPTY = '.';
  const MIN_SIDE = 5;
  const MAX_SIDE = 200;
  const MAX_FLOORS = 10;
  const LIMITS = { piece: 600, light: 60, token: 200 }; // peças e luzes por andar, tokens por mapa
  const CELL = 16; // pixels de arte por casa
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const isFloor = (c) => c >= 'a' && c <= 'z';
  const isWall = (c) => c >= 'A' && c <= 'Z';
  const art = () => window.VORTEX_MAPAS_ARTE;
  const defOf = (it) => (it.a && art() ? (it.k === 'door' ? art().DOORS : art().PIECES)[it.a] : null) || null;
  const figureOf = (it) => (it.look && art() ? art().FIGURES[it.look] : null) || null;

  const emptyRows = (cols, rows) => Array.from({ length: rows }, () => EMPTY.repeat(cols));
  const sizeOf = (floor) => ({ cols: floor.rows[0].length, rows: floor.rows.length });
  const toGrid = (rows) => rows.map((r) => r.split(''));
  const toRows = (grid) => grid.map((r) => r.join(''));
  const cellAt = (rows, x, y) => (y >= 0 && y < rows.length && x >= 0 && x < rows[0].length ? rows[y][x] : '');

  // Pinta um retângulo de casas; os cantos podem vir em qualquer ordem
  function fillRect(rows, x0, y0, x1, y1, c) {
    const left = Math.max(0, Math.min(x0, x1));
    const right = Math.min(rows[0].length - 1, Math.max(x0, x1));
    if (right < left) return rows;
    const top = Math.min(y0, y1);
    const bottom = Math.max(y0, y1);
    return rows.map((r, y) => (y < top || y > bottom ? r : r.slice(0, left) + c.repeat(right - left + 1) + r.slice(right + 1)));
  }
  // Pinta do ponto a ao b com um pincel de lado size, sem falhas quando o mouse corre
  function paintLine(rows, a, b, size, c) {
    const steps = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y), 1);
    const back = (size - 1) >> 1;
    let out = rows;
    for (let i = 0; i <= steps; i++) {
      const x = Math.round(a.x + ((b.x - a.x) * i) / steps) - back;
      const y = Math.round(a.y + ((b.y - a.y) * i) / steps) - back;
      out = fillRect(out, x, y, x + size - 1, y + size - 1, c);
    }
    return out;
  }
  // Parede em volta: o vazio que encosta no piso recém-pintado vira parede. before é como estava antes
  function wallAround(before, rows, wall) {
    const grid = toGrid(rows);
    rows.forEach((line, y) => {
      if (line === before[y]) return;
      for (let x = 0; x < line.length; x++) {
        if (line[x] === before[y][x] || !isFloor(line[x])) continue;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (cellAt(rows, x + dx, y + dy) === EMPTY) grid[y + dy][x + dx] = wall;
      }
    });
    return toRows(grid);
  }
  // Balde: troca a letra da área ligada a partir de uma casa
  function flood(rows, x, y, c) {
    const from = cellAt(rows, x, y);
    if (!from || from === c) return rows;
    const grid = toGrid(rows);
    const todo = [[x, y]];
    grid[y][x] = c;
    while (todo.length) {
      const [a, b] = todo.pop();
      SIDES.forEach(([dx, dy]) => { if (grid[b + dy] && grid[b + dy][a + dx] === from) { grid[b + dy][a + dx] = c; todo.push([a + dx, b + dy]); } });
    }
    return toRows(grid);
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

  /* ---------- 2. MAPAS ANTIGOS ----------
     Até a versão 1 o mapa tinha tema, uma letra de piso e linhas de parede. upgrade() converte ao abrir;
     o que está guardado só muda quando alguém salva. Os ids são sempre os mesmos em todos os aparelhos. */
  const OLD_THEMES = { pedra: ['j', 'D'], pergaminho: ['d', 'E'], caverna: ['k', 'F'], floresta: ['l', 'L'], scifi: ['f', 'B'] };
  const OLD_CELLS = { ',': 'l', '"': 'n', '=': 'i', '~': 'o', '^': 'q' };

  // Letras de gerador ou de mapa antigo viram materiais. Devolve { rows, doors, stairs }; doors e stairs são [x, y, giro]
  function dress(rows, floor, wall, plain) {
    const doors = [];
    const stairs = [];
    const open = (x, y) => { const c = cellAt(rows, x, y); return c !== '' && c !== EMPTY; };
    const out = rows.map((line, y) => line.split('').map((c, x) => {
      if (c === 'D') { doors.push([x, y, open(x - 1, y) || open(x + 1, y) ? 90 : 0]); return plain ? floor : wall; }
      if (c === 'S') { stairs.push([x, y]); return floor; }
      if (c === '#') return floor;
      if (c !== EMPTY) return OLD_CELLS[c] || floor;
      if (plain) return EMPTY;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (open(x + dx, y + dy)) return wall;
      return EMPTY;
    }).join(''));
    return { rows: out, doors, stairs };
  }
  function upgrade(scene) {
    if (scene.v === 2) return scene;
    const [floorCh, wallCh] = OLD_THEMES[scene.theme] || OLD_THEMES.pedra;
    const layer = scene.layers.length ? scene.layers[0].id : 'cena';
    // o piso ia até a borda do mapa: abre uma casa em volta para a parede caber
    const edge = scene.floors.some((f) => !f.bg && (f.rows[0] + f.rows[f.rows.length - 1] + f.rows.map((r) => r[0] + r[r.length - 1]).join('')).replace(/\./g, ''));
    const pad = edge ? 1 : 0;
    const made = [];
    const floors = scene.floors.map((f, i) => {
      let rows = f.rows;
      if (pad) rows = emptyRows(rows[0].length + 2, 1).concat(rows.map((r) => EMPTY + r + EMPTY), emptyRows(rows[0].length + 2, 1));
      const put = (n, o) => made.push(Object.assign({ id: 'v1-' + i + '-' + n, f: f.id, l: layer, z: -1 }, o));
      const d = dress(rows, floorCh, wallCh, Boolean(f.bg));
      d.doors.forEach(([x, y, rot]) => put('d' + x + '-' + y, { k: 'door', a: 'porta', name: 'Porta', x: x + 0.5, y: y + 0.5, w: 1, h: 1, rot, state: 'closed' }));
      d.stairs.forEach(([x, y]) => put('s' + x + '-' + y, { k: 'door', a: 'escada-mao', name: 'Escada', x: x + 0.5, y: y + 0.5, w: 1, h: 1, rot: 0, state: 'up' }));
      if (f.bg) { // com imagem de fundo a parede era só uma linha: vira parede traçada
        const at = (x, y) => { const c = cellAt(rows, x, y); return c !== '' && c !== EMPTY; };
        const trace = (n, m, hit, cut) => { for (let a = 0; a <= n; a++) for (let b = 0, from = -1; b <= m; b++) { const on = b < m && hit(a, b); if (on && from < 0) from = b; if (!on && from >= 0) { cut(a, from, b); from = -1; } } };
        trace(rows.length, rows[0].length, (y, x) => at(x, y) !== at(x, y - 1), (y, x0, x1) => put('h' + x0 + '-' + y, Object.assign({ k: 'wall', mat: wallCh === 'L' ? 'D' : wallCh, show: true }, lineFrom([x0, y, x1, y]))));
        trace(rows[0].length, rows.length, (x, y) => at(x, y) !== at(x - 1, y), (x, y0, y1) => put('w' + x + '-' + y0, Object.assign({ k: 'wall', mat: wallCh === 'L' ? 'D' : wallCh, show: true }, lineFrom([x, y0, x, y1]))));
      }
      return Object.assign({}, f, { rows: d.rows, ox: 0, oy: 0 });
    });
    const items = scene.items.map((it) => (pad ? Object.assign({}, it, { x: it.x + 1, y: it.y + 1 }) : it));
    const out = Object.assign({}, scene, { v: 2, floors, items: made.concat(items) });
    delete out.theme;
    delete out.texture;
    return out;
  }

  // Objeto feito de emoji: a peça do acervo que diz a mesma coisa. "porta:" vem de DOORS
  const EMOJI = {
    '📦': 'caixa', '🛢️': 'barril', '🚗': 'carro', '🚙': 'carro', '🚕': 'carro', '🚐': 'van', '🚚': 'van', '🏍️': 'moto', '🛵': 'moto', '🚧': 'barricada', '🧱': 'bloco',
    '🪑': 'cadeira', '🛋️': 'sofa', '🛏️': 'cama', '🍺': 'bebidas', '🍻': 'bebidas', '🍷': 'bebidas', '📺': 'televisao', '🖥️': 'mesa-computador', '💻': 'mesa-computador', '🖨️': 'impressora',
    '📚': 'estante', '🗄️': 'arquivo', '🪴': 'planta', '🚰': 'pia', '🍳': 'fogao', '🎱': 'sinuca', '🎵': 'jukebox', '🧪': 'reagentes', '🔬': 'microscopio', '🧬': 'tanque', '💊': 'remedios', '🩺': 'estacao-medica', '♿': 'cadeira-rodas',
    '🗑️': 'lixeira', '🚏': 'ponto-onibus', '🚦': 'semaforo', '📡': 'antena', '📷': 'camera', '🎥': 'camera', '🔋': 'gerador', '⚙️': 'motor', '🛞': 'pneus', '🔥': 'fogueira', '⛺': 'acampamento', '🏕️': 'acampamento',
    '🌲': 'arvore', '🌳': 'arvore', '🌴': 'arvore', '🌿': 'arbusto', '🍄': 'cogumelos', '🪨': 'pedra', '🪵': 'tronco', '💎': 'cristal-eter', '🔮': 'cristal-eter', '💀': 'ossada', '☠️': 'ossada', '🦴': 'ossada', '🩸': 'sangue', '💥': 'explosao',
    '🧰': 'bau', '💰': 'cronos', '🪙': 'cronos', '💼': 'mala', '🧳': 'mala', '🎒': 'mochila', '🔫': 'arma', '⚰️': 'corpo', '🚩': 'bandeira', '🏴': 'bandeira', '💡': 'lampada', '🔦': 'lanterna', '🚨': 'emergencia',
    '🚪': 'porta:porta', '🕳️': 'porta:escotilha', '🪜': 'porta:escada-mao'
  };
  function fromEmoji(it) {
    const id = it.k === 'obj' && !it.a && !it.img && EMOJI[it.emoji];
    if (!id) return null;
    const door = id.indexOf('porta:') === 0;
    const o = Object.assign({}, it, pieceItem(door ? id.slice(6) : id, door), { x: it.x, y: it.y, rot: Math.round((it.rot || 0) / 90) * 90 % 360 });
    if (it.name) o.name = it.name;
    delete o.emoji;
    return o;
  }

  /* ---------- 3. GERADORES (a mesma semente dá sempre o mesmo mapa) ----------
     Trabalham com letras próprias ('#' piso, 'D' porta, 'S' escada, '~' poça); dress() troca pelos materiais escolhidos. */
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
        const doorNear = SIDES.some(([dx, dy]) => g[y + dy][x + dx] === 'D');
        if (along && !doorNear && rnd.next() < 0.75) g[y][x] = 'D';
      }
    }
    if (rooms.length > 1) { // escadas nas duas salas mais distantes
      let far = null;
      rooms.forEach((a) => rooms.forEach((b) => { const d = dist(a, b); if (!far || d > far.d) far = { a, b, d }; }));
      g[far.a.cy][far.a.cx] = 'S';
      g[far.b.cy][far.b.cx] = 'S';
    }
    return toRows(g);
  }

  function regions(g) { // grupos de células de piso ligadas, do maior para o menor
    const seen = g.map((r) => r.map(() => false));
    const out = [];
    g.forEach((r, y0) => r.forEach((c, x0) => {
      if (c === EMPTY || seen[y0][x0]) return;
      const cells = [[x0, y0]];
      seen[y0][x0] = true;
      for (let i = 0; i < cells.length; i++) {
        SIDES.forEach(([dx, dy]) => {
          const x = cells[i][0] + dx;
          const y = cells[i][1] + dy;
          if (g[y] && g[y][x] !== EMPTY && g[y][x] !== undefined && !seen[y][x]) { seen[y][x] = true; cells.push([x, y]); }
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
          if (out[y + dy][x + dx] !== EMPTY) cells.push([x + dx, y + dy]);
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
    g[1][1] = 'S';
    g[1 + (hh - 1) * 2][1 + (w - 1) * 2] = 'S';
    return toRows(g);
  }

  const GENERATORS = [
    { id: 'dungeon', name: 'Masmorra', make: dungeon, floor: 'j', wall: 'D' },
    { id: 'cave', name: 'Caverna', make: cave, floor: 'k', wall: 'F' },
    { id: 'maze', name: 'Labirinto', make: maze, floor: 'f', wall: 'B' }
  ];

  /* ---------- 4. ITENS ---------- */
  const tokenRadius = (it) => (it.size || 1) * 0.45;
  // Para onde um boneco olha depois de andar (dx, dy): uma de oito direções
  const facing = (dx, dy) => (Math.round(Math.atan2(-dx, dy) / (Math.PI / 4)) * 45 + 360) % 360;
  const lying = (it) => Math.round((it.rot || 0) / 90) % 2 !== 0; // virado de lado: largura e altura trocam
  // Quanto o item ocupa na grade, já girado
  const spanOf = (it) => (it.k === 'token' ? [it.size || 1, it.size || 1] : it.w ? (lying(it) ? [it.h, it.w] : [it.w, it.h]) : [1, 1]);
  // Caixa em volta do item: { x, y, w, h } com x e y no canto
  function boundsOf(it) {
    if (it.k === 'token') { const r = tokenRadius(it); return { x: it.x - r, y: it.y - r, w: r * 2, h: r * 2 }; }
    if (it.k === 'light' || it.k === 'entry') return { x: it.x - 0.4, y: it.y - 0.4, w: 0.8, h: 0.8 };
    if (it.k === 'circle') return { x: it.x - it.r, y: it.y - it.r, w: it.r * 2, h: it.r * 2 };
    if (it.pts) {
      const xs = it.pts.filter((_, i) => i % 2 === 0);
      const ys = it.pts.filter((_, i) => i % 2 === 1);
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      return { x: it.x + x, y: it.y + y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
    }
    const [w, h] = spanOf(it);
    return { x: it.x - w / 2, y: it.y - h / 2, w, h };
  }
  function segmentDistance(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    return Math.hypot(px - ax - t * dx, py - ay - t * dy);
  }
  function hits(it, x, y, slack) {
    if (it.k === 'token') return Math.hypot(x - it.x, y - it.y) <= tokenRadius(it) + slack;
    if (it.k === 'light' || it.k === 'entry') return Math.hypot(x - it.x, y - it.y) <= 0.4 + slack;
    if (it.k === 'circle') return Math.hypot(x - it.x, y - it.y) <= it.r + slack;
    if (it.pts) {
      const reach = (it.width || 0.16) / 2 + slack;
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
  // Tapete, mancha e escada ficam embaixo dos móveis; porta fica entre os dois
  const band = (it) => { if (it.k === 'door') return 1; const d = defOf(it); return d && d.up === 0 && d.grp !== 'luzes' ? 0 : 2; };
  // Da mais ao fundo para a mais à frente, só o andar pedido
  function sortedItems(scene, floorId) {
    const order = new Map(scene.layers.map((l, i) => [l.id, i]));
    return scene.items.filter((it) => it.f === floorId)
      .sort((a, b) => (order.get(a.l) || 0) - (order.get(b.l) || 0) || band(a) - band(b) || (a.z || 0) - (b.z || 0));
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
  // Porta que fica no lugar da parede: casas que ela ocupa, [[x, y], ...]
  function doorCells(it) {
    const d = defOf(it);
    if (it.k !== 'door' || !d || !d.wall) return [];
    const b = boundsOf(it);
    const out = [];
    for (let y = Math.round(b.y); y < Math.round(b.y + b.h); y++) for (let x = Math.round(b.x); x < Math.round(b.x + b.w); x++) out.push([x, y]);
    return out;
  }
  // Porta secreta fechada ou escondida: quem joga vê parede
  const looksWall = (it, gm) => it.k === 'door' && ((it.a === 'secreta' && it.state !== 'open' && it.state !== 'broken') || (!gm && it.hidden));
  const blocksLight = (it) => { const d = defOf(it); return it.k === 'door' ? Boolean(d && d.wall && !d.see && it.a !== 'cela' && it.state !== 'open' && it.state !== 'broken') : Boolean(d && d.tall); };
  // Peça nova do acervo, pronta para pôr no mapa
  function pieceItem(id, door, extra) {
    const d = (door ? art().DOORS : art().PIECES)[id];
    const it = { k: door ? 'door' : 'obj', a: id, name: d.name, x: 0, y: 0, w: d.w, h: d.h, rot: 0 };
    if (d.states) it.state = Object.keys(d.states)[0];
    return Object.assign(it, extra);
  }

  /* ---------- 5. GIRAR, ESPELHAR E MEDIR ---------- */
  const round2 = (v) => Math.round(v * 100) / 100;
  const flipItem = (it, W) => { // W: largura do pedaço; 0 espelha em volta do centro
    const o = Object.assign({}, it, { x: round2(W - it.x) });
    if (it.pts) o.pts = it.pts.map((v, i) => (i % 2 ? v : -v));
    if (it.rot) o.rot = (360 - it.rot) % 360;
    if (it.k === 'obj' || it.k === 'door' || it.look) o.flip = !it.flip;
    return o;
  };
  const turnItem = (it, H) => { // um quarto de volta no sentido do relógio
    const o = Object.assign({}, it, { x: round2(H - it.y), y: it.x });
    if (it.pts) o.pts = it.pts.map((_, n) => (n % 2 ? it.pts[n - 1] : -it.pts[n + 1]));
    if (it.k === 'rect') { o.w = it.h; o.h = it.w; } else if (it.w || it.look) o.rot = ((it.rot || 0) + 90) % 360;
    return o;
  };
  // Gira ou espelha itens em volta do ponto 0,0
  const turnItems = (items, turn, flip) => { let out = flip ? items.map((it) => flipItem(it, 0)) : items; for (let i = 0; i < (turn || 0) % 4; i++) out = out.map((it) => turnItem(it, 0)); return out; };
  // Gira (quartos de volta no sentido do relógio) e espelha um pedaço de mapa: { rows, items }
  function turnPart(part, turn, flip) {
    let { rows, items } = part;
    if (flip) {
      const W = rows[0].length;
      rows = rows.map((r) => r.split('').reverse().join(''));
      items = items.map((it) => flipItem(it, W));
    }
    for (let i = 0; i < (turn || 0) % 4; i++) {
      const H = rows.length;
      const W = rows[0].length;
      const old = rows;
      rows = Array.from({ length: W }, (_, y) => Array.from({ length: H }, (__, x) => old[H - 1 - x][y]).join(''));
      items = items.map((it) => turnItem(it, H));
    }
    return { rows, items };
  }
  // O mesmo com o mapa inteiro, sem perder o alinhamento entre os andares. Devolve { floors, items }
  function turnScene(scene, turn, flip) {
    const floors = [];
    const items = [];
    scene.floors.forEach((f) => {
      const t = turnPart({ rows: f.rows, items: scene.items.filter((it) => it.f === f.id) }, turn, flip);
      const o = Object.assign({}, f, { rows: t.rows });
      let [x, y, w, hh] = [f.ox || 0, f.oy || 0, f.rows[0].length, f.rows.length];
      let spin = f.bgTurn || 0;
      if (flip) { x = -(x + w); spin = 4 - spin; }
      for (let i = 0; i < (turn || 0) % 4; i++) [x, y, w, hh] = [-(y + hh), x, hh, w];
      o.ox = x;
      o.oy = y;
      if (f.bg) { o.bgTurn = (spin + (turn || 0)) % 4; o.bgFlip = Boolean(f.bgFlip) !== Boolean(flip); }
      floors.push(o);
      items.push(...t.items);
    });
    const [x, y] = [floors[0].ox, floors[0].oy];
    floors.forEach((f) => { f.ox -= x; f.oy -= y; });
    return { floors, items };
  }
  // Quanto deslocar um andar para as escadas dele caírem nas do outro: { ox, oy }, ou null se não há par
  function alignStairs(scene, floor, other) {
    const stairs = (f) => scene.items.filter((it) => { const d = defOf(it); return it.f === f.id && it.k === 'door' && d && !d.wall; });
    const votes = new Map();
    stairs(floor).forEach((a) => stairs(other).forEach((b) => {
      const key = (b.x + (other.ox || 0) - a.x) + ',' + (b.y + (other.oy || 0) - a.y);
      votes.set(key, (votes.get(key) || 0) + (a.a === b.a ? 3 : 1));
    }));
    if (!votes.size) return null;
    const [ox, oy] = Array.from(votes).sort((a, b) => b[1] - a[1])[0][0].split(',').map((v) => Math.round(Number(v)));
    return { ox, oy };
  }
  // Põe um andar noutro tamanho. dx e dy dizem quanto o desenho atual anda; o que fica de fora some
  function reframe(part, cols, count, dx, dy) {
    const rows = Array.from({ length: count }, (_, y) => {
      const line = part.rows[y - dy] || '';
      return Array.from({ length: cols }, (__, x) => line[x - dx] || EMPTY).join('');
    });
    const items = part.items.map((it) => Object.assign({}, it, { x: round2(it.x + dx), y: round2(it.y + dy) })).filter((it) => it.x >= 0 && it.y >= 0 && it.x <= cols && it.y <= count);
    return { rows, items };
  }
  // Menor retângulo com tudo que não é vazio: { x, y, w, h } ou null
  function contentBox(rows, items) {
    const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    const add = (x0, y0, x1, y1) => { b.x0 = Math.min(b.x0, x0); b.y0 = Math.min(b.y0, y0); b.x1 = Math.max(b.x1, x1); b.y1 = Math.max(b.y1, y1); };
    rows.forEach((r, y) => { const t = r.replace(/\.+$/, '').length; const a = r.search(/[^.]/); if (a >= 0) add(a, y, t, y + 1); });
    items.forEach((it) => { const q = boundsOf(it); add(Math.floor(q.x + 0.05), Math.floor(q.y + 0.05), Math.ceil(q.x + q.w - 0.05), Math.ceil(q.y + q.h - 0.05)); });
    if (b.x0 === Infinity) return null;
    const x = clamp(b.x0, 0, rows[0].length);
    const y = clamp(b.y0, 0, rows.length);
    return { x, y, w: clamp(b.x1, 0, rows[0].length) - x, h: clamp(b.y1, 0, rows.length) - y };
  }

  /* ---------- 6. GUARDAR ----------
     O que vai para o banco sai enxuto: a peça do acervo já sabe o próprio nome e tamanho. */
  function slimItem(it, drop) {
    const o = Object.assign({}, it);
    (drop || []).forEach((k) => delete o[k]);
    const d = defOf(it);
    if (!d) return o;
    if (o.k === 'obj') delete o.k;
    ['name', 'w', 'h'].forEach((k) => { if (o[k] === d[k]) delete o[k]; });
    ['rot', 'flip', 'tint', 'hidden'].forEach((k) => { if (!o[k]) delete o[k]; });
    return o;
  }
  function fullItem(o, extra) {
    const it = Object.assign({ k: 'obj' }, o, extra);
    const d = defOf(it);
    return d ? Object.assign({ name: d.name, w: d.w, h: d.h, rot: 0 }, it) : it;
  }
  // Mapa inteiro para um texto, e de volta. openScene() também abre os mapas antigos, já convertidos
  function packScene(scene) {
    const floors = scene.floors.map((f) => Object.assign({}, f, { rows: f.rows.join('\n'), items: scene.items.filter((it) => it.f === f.id).map((it) => slimItem(it, ['f'])) }));
    return JSON.stringify(Object.assign({}, scene, { floors, items: undefined }));
  }
  function openScene(data) {
    if (data.v !== 2) return upgrade(data);
    if (data.items) return data;
    const items = [];
    const floors = data.floors.map((f) => { f.items.forEach((o) => items.push(fullItem(o, { f: f.id }))); const o = Object.assign({}, f, { rows: f.rows.split('\n') }); delete o.items; return o; });
    return Object.assign({}, data, { floors, items });
  }

  /* ---------- 7. GRADE ---------- */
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

  /* ---------- 8. IMAGENS ----------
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

  /* ---------- 9. LUZ ----------
     A luz para na parede. Cada parede é uma linha que passa no meio da casa, então metade do topo dela acende. */
  // walls: o que blockersOf() devolve. Devolve [[x0, y0, x1, y1], ...] para uma luz (ou um olho) em lx, ly
  function wallLines(walls, lx, ly, x0, y0, x1, y1) {
    const { solid, wall } = walls;
    const out = walls.extra.slice();
    const far = (a, b, c, d) => { // peça alta e pilar: a luz cobre o topo e para no lado de lá
      if (lx > a && lx < c && ly > b && ly < d) return;
      if (lx > a) out.push([a, b, a, d]);
      if (lx < c) out.push([c, b, c, d]);
      if (ly > b) out.push([a, b, c, b]);
      if (ly < d) out.push([a, d, c, d]);
    };
    walls.boxes.forEach((b) => far(b[0], b[1], b[2], b[3]));
    const run = (n0, n1, m0, m1, at, any, add) => {
      for (let n = n0; n < n1; n++) {
        let from = null;
        for (let m = m0; m <= m1; m++) {
          const on = m < m1 && at(n, m);
          if (on && from === null) from = m;
          if (!on && from !== null) {
            const a = from + 0.5 - (any(n, from - 1) ? 0.5 : 0);
            const b = m - 0.5 + (any(n, m) ? 0.5 : 0);
            if (b > a) add(n + 0.5, a, b);
            from = null;
          }
        }
      }
    };
    run(y0, y1, x0, x1, (y, x) => solid(x, y), (y, x) => wall(x, y), (y, a, b) => out.push([a, y, b, y]));
    run(x0, x1, y0, y1, solid, wall, (x, a, b) => out.push([x, a, x, b]));
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (solid(x, y) && !wall(x - 1, y) && !wall(x + 1, y) && !wall(x, y - 1) && !wall(x, y + 1)) far(x + 0.2, y + 0.2, x + 0.8, y + 0.8);
    return out;
  }
  // Até onde se enxerga (ou a luz chega) a partir de um ponto: polígono [[x, y], ...]
  function sightPolygon(x, y, r, lines) {
    const all = lines.filter(([a, b, c, d]) => Math.min(a, c) < x + r && Math.max(a, c) > x - r && Math.min(b, d) < y + r && Math.max(b, d) > y - r);
    all.push([x - r, y - r, x + r, y - r], [x + r, y - r, x + r, y + r], [x + r, y + r, x - r, y + r], [x - r, y + r, x - r, y - r]);
    const angles = [];
    all.forEach(([a, b, c, d]) => [[a, b], [c, d]].forEach(([px, py]) => { const q = Math.atan2(py - y, px - x); angles.push(q - 0.0002, q, q + 0.0002); }));
    angles.sort((a, b) => a - b);
    return angles.map((q) => {
      const cos = Math.cos(q);
      const sin = Math.sin(q);
      let best = r * 2;
      for (let i = 0; i < all.length; i++) {
        const [a, b, c, d] = all[i];
        const ex = c - a;
        const ey = d - b;
        const den = cos * ey - sin * ex;
        if (Math.abs(den) < 1e-9) continue;
        const t = ((a - x) * ey - (b - y) * ex) / den;
        const u = ((a - x) * sin - (b - y) * cos) / den;
        if (t > 0.001 && t < best && u >= -0.0001 && u <= 1.0001) best = t;
      }
      return [x + cos * best, y + sin * best];
    });
  }
  // O que barra a luz num andar: solid(x, y) diz se a casa barra, wall(x, y) se tem qualquer parede ali,
  // extra são as paredes traçadas, boxes as peças altas e sign(x0, y0, x1, y1) muda quando algo ali muda
  function blockersOf(floor, items) {
    const { WALLS } = art();
    const doors = new Map();
    const extra = [];
    const boxes = [];
    items.forEach((it) => {
      const b = blocksLight(it);
      if (it.k === 'door') doorCells(it).forEach(([x, y]) => doors.set(x + ',' + y, b));
      else if (it.k === 'wall') { if (WALLS[it.mat] && WALLS[it.mat].block.light) for (let i = 0; i + 3 < it.pts.length; i += 2) extra.push([it.x + it.pts[i], it.y + it.pts[i + 1], it.x + it.pts[i + 2], it.y + it.pts[i + 3]]); } else if (b) { const q = boundsOf(it); boxes.push([q.x + 0.12, q.y + 0.12, q.x + q.w - 0.12, q.y + q.h - 0.12]); }
    });
    const wall = (x, y) => isWall(cellAt(floor.rows, x, y));
    const solid = (x, y) => { const c = cellAt(floor.rows, x, y); if (!isWall(c)) return false; const d = doors.get(x + ',' + y); return d === undefined ? Boolean(WALLS[c] && WALLS[c].block.light) : d; };
    const sign = (x0, y0, x1, y1) => {
      let s = '';
      for (let y = Math.max(0, y0); y < Math.min(floor.rows.length, y1); y++) for (let x = Math.max(0, x0); x < Math.min(floor.rows[0].length, x1); x++) s += solid(x, y) ? '1' : wall(x, y) ? '2' : '0';
      return s + extra.concat(boxes).filter(([a, b, c, d]) => Math.max(a, c) > x0 && Math.min(a, c) < x1 && Math.max(b, d) > y0 && Math.min(b, d) < y1).join(';');
    };
    return { solid, wall, extra, boxes, sign };
  }
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const halos = new Map();
  function halo(r, color, power) { // mancha de luz redonda, em degraus pontilhados como o resto da arte
    const key = r + color + power;
    if (halos.has(key)) return halos.get(key);
    if (halos.size > 200) halos.clear();
    const R = Math.max(4, Math.round(r * CELL));
    const cv = art().canvas(R * 2, R * 2);
    const c = cv.getContext('2d');
    const img = c.createImageData(R * 2, R * 2);
    const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
    for (let y = 0; y < R * 2; y++) for (let x = 0; x < R * 2; x++) {
      const d = Math.hypot(x + 0.5 - R, y + 0.5 - R) / R;
      if (d >= 1) continue;
      const v = (1 - d * d) ** 1.6 * power;
      const step = Math.floor(v * 9 + (BAYER[(y % 4) * 4 + (x % 4)] + 0.5) / 16) / 9;
      const core = Math.max(0, 1 - d * 2.4) * 0.5; // perto do meio a cor clareia
      const i = (y * R * 2 + x) * 4;
      for (let k = 0; k < 3; k++) img.data[i + k] = rgb[k] + (255 - rgb[k]) * core;
      img.data[i + 3] = Math.min(1, step) * 255;
    }
    c.putImageData(img, 0, 0);
    halos.set(key, cv);
    return cv;
  }

  /* ---------- 10. DESENHO DA CENA ---------- */
  const rgba = (hex, a) => 'rgba(' + parseInt(hex.slice(1, 3), 16) + ',' + parseInt(hex.slice(3, 5), 16) + ',' + parseInt(hex.slice(5, 7), 16) + ',' + a + ')';
  const seedOf = (it) => { if (it.seed !== undefined) return it.seed; let n = 7; const s = String(it.id || it.a || ''); for (let i = 0; i < s.length; i++) n = (n * 31 + s.charCodeAt(i)) % 9973; return n; };

  const CUTS = { NPC: 2, Inimigo: 4, Criatura: 8 }; // cortes no anel embaixo do boneco; o de um aliado é inteiro
  // Qual desenho de uma peça animada mostrar no instante t (sem t, a peça fica parada). Luz apagada não se mexe
  const motionOf = (it, t) => { const d = t === undefined || it.off ? null : defOf(it); return d && d.anim ? art().MOTION[d.anim] : null; };
  const frameOf = (it, t) => { const m = motionOf(it, t); return m ? m.pick(t, seedOf(it)) : 0; };
  // Daqui a quantos instantes ela troca de desenho (no máximo 4: depois disso é hora de olhar de novo)
  function restOf(it, t) {
    const m = motionOf(it, t);
    if (!m) return 0;
    const seed = seedOf(it);
    let n = 1;
    while (n < 4 && m.pick(t + n, seed) === m.pick(t, seed)) n++;
    return n;
  }
  function drawItem(c, it, getImage, o) { // o: { gm, wall: cor da parede em volta da porta, t: instante da animação }
    if (it.k === 'light') return;
    const put = (s, zoom) => c.drawImage(s.cv, Math.round(it.x * CELL - (s.w * zoom) / 2) / CELL, Math.round(it.y * CELL - (s.h * zoom) / 2) / CELL, (s.w * zoom) / CELL, (s.h * zoom) / CELL);
    const def = defOf(it);
    if (def) {
      if (looksWall(it, o && o.gm) && !(o && o.gm)) return;
      put(art().sprite(def, { w: it.w, h: it.h, rot: it.rot, flip: it.flip, tint: it.k === 'door' ? (o && o.wall) || '#8d99a9' : it.tint, seed: seedOf(it), state: it.state, gm: o && o.gm, frame: frameOf(it, o && o.t) }), 1);
      return;
    }
    const figure = figureOf(it);
    if (figure) {
      const size = it.size || 1;
      put(art().ring(size, it.color || '#2b7896', CUTS[it.cat] || 0), 1);
      put(art().sprite(figure, { rot: it.rot, flip: it.flip, dye: it.dye }), size / figure.w);
      return;
    }
    c.save();
    c.translate(it.x, it.y);
    if (it.k === 'line') {
      c.globalAlpha *= it.alpha || 1;
      c.strokeStyle = it.color; c.lineWidth = it.width || 0.1; c.lineCap = c.lineJoin = 'round';
      tracePath(c, it.pts); c.stroke();
    } else if (it.k === 'wall') {
      if (it.show || (o && o.gm)) {
        const col = (art().WALLS[it.mat] || art().WALLS.A).color;
        c.lineCap = c.lineJoin = 'square';
        tracePath(c, it.pts);
        if (it.show) { c.strokeStyle = 'rgba(5,8,14,0.35)'; c.lineWidth = 0.44; c.stroke(); c.strokeStyle = '#12161d'; c.lineWidth = 0.32; c.stroke(); c.strokeStyle = col; c.lineWidth = 0.19; c.stroke(); } else { c.setLineDash([0.3, 0.25]); c.strokeStyle = '#12161d'; c.lineWidth = 0.16; c.stroke(); c.strokeStyle = col; c.lineWidth = 0.09; c.stroke(); }
      }
    } else if (it.k === 'rect' || it.k === 'circle') {
      c.beginPath();
      if (it.k === 'rect') c.rect(-it.w / 2, -it.h / 2, it.w, it.h); else c.arc(0, 0, it.r, 0, 7);
      c.fillStyle = rgba(it.color, 0.25); c.fill();
      c.strokeStyle = it.color; c.lineWidth = it.width || 0.06; c.stroke();
    } else if (it.k === 'entry') {
      c.fillStyle = 'rgba(99,214,232,0.28)'; c.strokeStyle = '#63d6e8'; c.lineWidth = 0.07;
      c.beginPath(); c.arc(0, 0, 0.4, 0, 7); c.fill(); c.setLineDash([0.2, 0.12]); c.stroke();
      c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(-0.17, -0.12); c.lineTo(0.17, -0.12); c.lineTo(0, 0.18); c.fill();
    } else if (it.k === 'obj') {
      c.rotate(((it.rot || 0) * Math.PI) / 180);
      if (it.flip) c.scale(-1, 1);
      const img = getImage(it.img);
      if (img) {
        const fit = Math.min(it.w / img.width, it.h / img.height);
        if (Math.max(img.width, img.height) <= 64) c.imageSmoothingEnabled = false; // figura pequena é pixel art
        c.drawImage(img, (-img.width * fit) / 2, (-img.height * fit) / 2, img.width * fit, img.height * fit);
      } else if (!it.img) glyph(c, it.emoji || '📦', Math.min(it.w, it.h) * 0.8);
    } else if (it.k === 'token') {
      const r = tokenRadius(it);
      c.fillStyle = 'rgba(0,0,0,0.45)'; c.beginPath(); c.arc(0, r * 0.1, r, 0, 7); c.fill();
      c.fillStyle = it.color || '#2b7896'; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill();
      const img = getImage(it.img);
      if (img) {
        const fit = (r * 2) / Math.min(img.width, img.height);
        c.save(); c.clip(); c.imageSmoothingEnabled = true; c.drawImage(img, (-img.width * fit) / 2, (-img.height * fit) / 2, img.width * fit, img.height * fit); c.restore();
      } else glyph(c, (it.name || '?').trim().slice(0, 2).toUpperCase(), r * 0.8, '#ffffff');
      c.strokeStyle = '#ffffff'; c.lineWidth = r * 0.09; c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke();
    }
    c.restore();
  }
  function tracePath(c, pts) { c.beginPath(); for (let i = 0; i < pts.length; i += 2) { if (i) c.lineTo(pts[i], pts[i + 1]); else c.moveTo(pts[0], pts[1]); } }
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
    // nome comprido demais é cortado, para não cobrir o do vizinho
    const room = Math.max(64, (r * 2 + 1) / px);
    let text = it.name;
    if (c.measureText(text).width > room) { while (text && c.measureText(text + '…').width > room) text = text.slice(0, -1).trimEnd(); text += '…'; }
    c.lineWidth = 3; c.lineJoin = 'round'; c.strokeStyle = 'rgba(0,0,0,0.85)'; c.strokeText(text, 0, 0);
    c.fillStyle = '#ffffff'; c.fillText(text, 0, 0);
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

  /* Chão em blocos de 32 × 32 casas. Só os blocos na tela ficam na memória, em três níveis de detalhe
     (16, 8 e 4 pixels por casa), e uma mudança refaz só o pedaço que mudou. */
  const BLOCK = 32;
  const LIMIT = [40, 160, 640]; // quantos blocos guardar em cada nível
  function createGround(again) {
    let last = {};
    let mini = null;
    let clock = 0;
    const blocks = new Map();
    const temp = document.createElement('canvas');
    function bake(b, area) { // desenha as casas da área dentro do bloco
      const [nx, ny] = [area.x1 - area.x0, area.y1 - area.y0];
      const side = CELL >> b.level;
      const c = b.cv.getContext('2d');
      const [dx, dy] = [(area.x0 - b.x) * side, (area.y0 - b.y) * side];
      const o = { rows: last.rows, gaps: last.gaps, bare: last.bare, stars: last.stars };
      temp.width = nx * CELL;
      temp.height = ny * CELL;
      art().paintGround(temp.getContext('2d'), o, area.x0, area.y0, nx, ny);
      c.clearRect(dx, dy, nx * side, ny * side);
      c.imageSmoothingEnabled = b.level > 0;
      c.imageSmoothingQuality = 'high';
      c.drawImage(temp, dx, dy, nx * side, ny * side);
      b.dirty = null;
    }
    function drawMini(rows) { // um pixel por casa: aparece na hora, enquanto os blocos ficam prontos
      const { FLOORS, WALLS } = art();
      mini = mini || document.createElement('canvas');
      mini.width = rows[0].length;
      mini.height = rows.length;
      const c = mini.getContext('2d');
      const img = c.createImageData(mini.width, mini.height);
      const colors = {};
      const code = (ch) => { if (!(ch in colors)) { const d = FLOORS[ch] || WALLS[ch]; const n = d ? parseInt(d.color.slice(1), 16) : 0x0b0e14; colors[ch] = [n >> 16, (n >> 8) & 255, n & 255, d || !last.bare ? 255 : 0]; } return colors[ch]; };
      rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) img.data.set(code(r[x]), (y * mini.width + x) * 4); });
      c.putImageData(img, 0, 0);
    }
    // gaps: casas com porta. area: o que aparece na tela, em casas. px: pixels da tela por casa. place(x, y): pixel onde a casa começa
    return function drawGround(ctx, floor, gaps, stars, area, px, place, now) {
      clock++;
      const key = floor.id + '|' + floor.rows[0].length + 'x' + floor.rows.length + '|' + (floor.bg ? 1 : 0) + (stars ? 1 : 0);
      if (last.key !== key) { blocks.clear(); last = { key, rows: floor.rows, gaps, bare: Boolean(floor.bg), stars }; drawMini(floor.rows); } else if (last.rows !== floor.rows || last.gaps !== gaps) {
        let hit = last.rows !== floor.rows ? changedArea(last.rows, floor.rows) : null;
        if (last.gaps !== gaps) [[last.gaps, gaps], [gaps, last.gaps]].forEach(([a, b]) => a.forEach((k) => { if (b.has(k)) return; const [x, y] = k.split(',').map(Number); hit = hit ? { x0: Math.min(hit.x0, x), y0: Math.min(hit.y0, y), x1: Math.max(hit.x1, x + 1), y1: Math.max(hit.y1, y + 1) } : { x0: x, y0: y, x1: x + 1, y1: y + 1 }; }));
        if (last.rows !== floor.rows) drawMini(floor.rows);
        last.rows = floor.rows;
        last.gaps = gaps;
        if (hit) blocks.forEach((b) => { // borda, sombra e copa passam para a casa vizinha
          const q = { x0: Math.max(b.x, hit.x0 - 2), y0: Math.max(b.y, hit.y0 - 2), x1: Math.min(b.x1, hit.x1 + 2), y1: Math.min(b.y1, hit.y1 + 2) };
          if (q.x0 >= q.x1 || q.y0 >= q.y1) return;
          b.dirty = b.dirty ? { x0: Math.min(b.dirty.x0, q.x0), y0: Math.min(b.dirty.y0, q.y0), x1: Math.max(b.dirty.x1, q.x1), y1: Math.max(b.dirty.y1, q.y1) } : q;
        });
      }
      const [cols, rows] = [floor.rows[0].length, floor.rows.length];
      const put = (cv, x0, y0, x1, y1) => { const [a, b] = place(x0, y0); const [c, d] = place(x1, y1); ctx.drawImage(cv, a, b, c - a, d - b); };
      ctx.imageSmoothingEnabled = false;
      put(mini, 0, 0, cols, rows);
      if (px < 3) return;
      const level = px > 8 ? 0 : px > 4 ? 1 : 2;
      ctx.imageSmoothingEnabled = px < CELL;
      ctx.imageSmoothingQuality = 'medium';
      const start = performance.now();
      let missing = false;
      const [mx, my] = [(area.x0 + area.x1) / 2, (area.y0 + area.y1) / 2];
      const list = [];
      for (let y = Math.floor(area.y0 / BLOCK) * BLOCK; y < area.y1; y += BLOCK) for (let x = Math.floor(area.x0 / BLOCK) * BLOCK; x < area.x1; x += BLOCK) list.push([x, y, Math.hypot(x + 16 - mx, y + 16 - my)]);
      list.sort((a, b) => a[2] - b[2]).forEach(([x, y]) => { // do meio da tela para fora
        const id = level + ':' + x + ',' + y;
        let b = blocks.get(id);
        if (!b) {
          if (!now && performance.now() - start > 14) { missing = true; return; } // o resto fica para o próximo quadro
          b = { level, x, y, x1: Math.min(cols, x + BLOCK), y1: Math.min(rows, y + BLOCK), cv: document.createElement('canvas') };
          b.cv.width = (b.x1 - x) * (CELL >> level);
          b.cv.height = (b.y1 - y) * (CELL >> level);
          bake(b, { x0: x, y0: y, x1: b.x1, y1: b.y1 });
          blocks.set(id, b);
        } else if (b.dirty) bake(b, b.dirty);
        b.used = clock;
        put(b.cv, x, y, b.x1, b.y1);
      });
      if (blocks.size > LIMIT[level]) [...blocks.entries()].sort((a, b) => a[1].used - b[1].used).slice(0, blocks.size - LIMIT[level]).forEach(([id, b]) => { if (b.used !== clock) blocks.delete(id); });
      if (missing && again) again();
    };
  }

  /* O que se mexe por cima dos líquidos. Cada bloco de 32 × 32 casas guarda o contorno das casas de cada líquido, em pixels
     da arte e com folga na margem; a figura do instante t (ripple, em mapas-arte.js) se repete dentro dele. */
  function createRipples() {
    let rows = null;
    let shapes = new Map();
    const fills = new Map();
    const wet = (ch) => Boolean((art().FLOORS[ch] || {}).liquid);
    function shapeOf(bx, by) {
      const out = {};
      for (let y = by; y < Math.min(rows.length, by + BLOCK); y++) {
        const dry = (x, dy) => { const ch = cellAt(rows, x, y + dy); return ch && ch !== EMPTY && !wet(ch) ? 6 : 0; };
        for (let x = bx, end = Math.min(rows[0].length, bx + BLOCK); x < end; x++) {
          const ch = rows[y][x];
          if (!wet(ch)) continue;
          const [top, low, from] = [dry(x, -1), dry(x, 1), x];
          while (x + 1 < end && rows[y][x + 1] === ch && dry(x + 1, -1) === top && dry(x + 1, 1) === low) x++;
          const left = from * CELL + dry(from - 1, 0);
          (out[ch] = out[ch] || new Path2D()).rect(left, y * CELL + top, (x + 1) * CELL - dry(x + 1, 0) - left, CELL - top - low);
        }
      }
      return Object.entries(out);
    }
    return function drawRipples(c, floor, area, t) { // devolve se há líquido à vista. c: contexto com uma casa por unidade
      if (rows !== floor.rows) { rows = floor.rows; shapes = new Map(); }
      let any = false;
      for (let y = Math.floor(area.y0 / BLOCK) * BLOCK; y < area.y1; y += BLOCK) for (let x = Math.floor(area.x0 / BLOCK) * BLOCK; x < area.x1; x += BLOCK) {
        const id = x + ',' + y;
        if (!shapes.has(id)) shapes.set(id, shapeOf(x, y));
        shapes.get(id).forEach(([ch, path]) => {
          const img = art().ripple(ch, t);
          if (!fills.has(img)) fills.set(img, c.createPattern(img, 'repeat'));
          if (!any) { any = true; c.save(); c.scale(1 / CELL, 1 / CELL); c.imageSmoothingEnabled = false; }
          c.fillStyle = fills.get(img);
          c.fill(path);
        });
      }
      if (any) c.restore();
      return any;
    };
  }

  // Maior casa, em pixels da tela, que cabe em fits. Tela densa anda de quarto em quarto de zoom, onde os quebrados não se notam;
  // nas outras vale qualquer tamanho, porque o pintor encolhe a cena por inteiro. Quase 1 vira 1, que é mais nítido e mais leve
  const fitSide = (fits, ratio) => (fits <= CELL ? fits : ratio >= 2 ? (Math.floor((fits / CELL) * 4) / 4) * CELL : fits < CELL * 1.15 ? CELL : fits);

  /* Um pintor guarda o que é caro de refazer (chão, grade e luzes).
     draw(ctx, cena, opções): view { x, y, s } em pixels; ratio da tela; floorId; gm (vê o que está oculto);
     lift (itens fora do lugar enquanto são arrastados); plain (sem marcas); now (espera tudo ficar pronto);
     t (instante da animação; sem ele tudo fica parado). Devolve em quantos instantes o que está à vista muda, ou 0. */
  function createPainter(getImage, again) {
    const ground = createGround(again);
    const ripples = createRipples();
    let lines = {};
    let gapInfo = { key: '', set: new Set() };
    let glowing = {};
    const beams = new Map();
    const glowMap = document.createElement('canvas');
    const shade = document.createElement('canvas');
    const whole = document.createElement('canvas');
    return function draw(ctx, scene, o) {
      const floor = scene.floors.find((f) => f.id === o.floorId) || scene.floors[0];
      const { cols, rows } = sizeOf(floor);
      const ratio = o.ratio || 1;
      const scale = ratio * o.view.s; // pixels da tela por casa
      const x0 = Math.round(ratio * o.view.x);
      const y0 = Math.round(ratio * o.view.y);
      const px = 1 / o.view.s; // um pixel da tela, em casas
      const area = { x0: clamp(Math.floor(-x0 / scale), 0, cols), y0: clamp(Math.floor(-y0 / scale), 0, rows), x1: clamp(Math.ceil((ctx.canvas.width - x0) / scale), 0, cols), y1: clamp(Math.ceil((ctx.canvas.height - y0) / scale), 0, rows) };
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      if (area.x1 <= area.x0 || area.y1 <= area.y0) return 0;
      const t = scale < CELL * 0.75 ? undefined : o.t; // de longe não dá para ver o que se mexe

      // Zoom quebrado numa tela comum: a cena é desenhada no zoom inteiro de cima e encolhida, para todo pixel da arte sair do mesmo tamanho
      const zoom = scale / CELL;
      const shrink = zoom > 1 && ratio < 2 && Math.abs(zoom - Math.round(zoom)) > 0.01;
      const side = shrink ? Math.ceil(zoom) * CELL : scale; // pixels por casa em que a cena é desenhada
      const [ox, oy] = shrink ? [-area.x0 * side, -area.y0 * side] : [x0, y0];
      const c = shrink ? whole.getContext('2d') : ctx;
      if (shrink) { whole.width = (area.x1 - area.x0) * side; whole.height = (area.y1 - area.y0) * side; }
      const place = (x, y) => [Math.round(ox + x * side), Math.round(oy + y * side)];

      const hiddenLayers = new Set(scene.layers.filter((l) => l.hidden).map((l) => l.id));
      const secret = (it) => it.hidden || hiddenLayers.has(it.l);
      const here = sortedItems(scene, floor.id).map((it) => (o.lift && o.lift.get(it.id)) || it);
      const visible = here.filter((it) => o.gm || (!secret(it) && it.k !== 'entry'));

      const gaps = [];
      here.forEach((it) => { if (it.k === 'door' && !looksWall(it, o.gm)) doorCells(it).forEach(([x, y]) => gaps.push(x + ',' + y)); });
      const key = gaps.join(' ');
      if (gapInfo.key !== key) gapInfo = { key, set: new Set(gaps) };

      if (floor.bg) {
        const [left, top] = place(0, 0);
        const [w, hh] = [Math.round(cols * side), Math.round(rows * side)];
        c.fillStyle = '#10161c'; c.fillRect(left, top, w, hh);
        const bg = getImage(floor.bg);
        if (bg) {
          const [bw, bh] = (floor.bgTurn || 0) % 2 ? [hh, w] : [w, hh];
          c.imageSmoothingEnabled = true;
          c.setTransform(1, 0, 0, 1, left + w / 2, top + hh / 2);
          c.rotate(((floor.bgTurn || 0) * Math.PI) / 2);
          if (floor.bgFlip) c.scale(-1, 1);
          c.drawImage(bg, -bw / 2, -bh / 2, bw, bh);
          c.setTransform(1, 0, 0, 1, 0, 0);
        }
      }
      ground(c, floor, gapInfo.set, scene.back === 'stars', area, side, place, o.now);

      c.setTransform(side, 0, 0, side, ox, oy);
      let next = t !== undefined && ripples(c, floor, area, t) ? 2 - (t % 2) : 0;
      const grid = scene.grid;
      if (grid.show && !o.noGrid) {
        const id = grid.type + cols + 'x' + rows;
        if (lines.key !== id) lines = { key: id, path: gridPath(grid.type, cols, rows) };
        c.save();
        c.beginPath(); c.rect(0, 0, cols, rows); c.clip();
        c.strokeStyle = rgba(grid.color, grid.alpha); c.lineWidth = 1 / scale;
        c.translate(0.5 / scale, 0.5 / scale);
        c.stroke(lines.path);
        c.restore();
      }

      const near = (it) => { const b = boundsOf(it); return b.x < area.x1 + 2 && b.y < area.y1 + 2 && b.x + b.w > area.x0 - 2 && b.y + b.h > area.y0 - 2; };
      visible.forEach((it) => {
        if (!near(it)) return;
        c.imageSmoothingEnabled = !(it.a || it.look) || scale < CELL;
        c.globalAlpha = secret(it) ? 0.45 : 1;
        drawItem(c, it, getImage, { gm: o.gm, wall: it.k === 'door' ? wallColor(floor.rows, it) : '', t });
        const rest = restOf(it, t);
        if (rest) next = Math.min(next || rest, rest);
      });
      c.globalAlpha = 1;

      const lights = [];
      visible.forEach((it) => {
        if (it.k === 'light') { if (!it.off) lights.push({ id: it.id, x: it.x, y: it.y, r: it.r, c: it.color, p: it.power || 1 }); return; }
        const d = defOf(it);
        if (!d || !d.light || it.off) return;
        const [ax, ay] = d.light.at || [0, 0]; // de onde sai a luz, contando do meio da peça
        const q = ((it.rot || 0) * Math.PI) / 180;
        const fx = it.flip ? -ax : ax;
        lights.push({ id: it.id, x: it.x + fx * Math.cos(q) - ay * Math.sin(q), y: it.y + fx * Math.sin(q) + ay * Math.cos(q), r: d.light.r * (d.grow ? Math.max(1, Math.sqrt((it.w * it.h) / (d.w * d.h))) : 1), c: d.light.c || d.tints[(it.tint || 0) % d.tints.length], p: d.light.p, beat: d.anim ? art().MOTION[d.anim].power[frameOf(it, t)] : 1 });
      });
      paintLight(c, scene, floor, here, lights, area, side, place, o);
      if (shrink) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'medium';
        ctx.drawImage(whole, x0 + area.x0 * scale, y0 + area.y0 * scale, (area.x1 - area.x0) * scale, (area.y1 - area.y0) * scale);
      }

      ctx.setTransform(scale, 0, 0, scale, x0, y0);
      if (o.gm && !o.plain) visible.filter((it) => it.k === 'light').forEach((l) => {
        ctx.fillStyle = l.off ? '#3b4352' : l.color; ctx.strokeStyle = '#000000'; ctx.lineWidth = 1.5 * px;
        ctx.beginPath(); ctx.arc(l.x, l.y, 7 * px, 0, 7); ctx.fill(); ctx.stroke();
      });
      if (!o.plain) {
        visible.filter((it) => it.k === 'token' && near(it)).forEach((it) => { ctx.globalAlpha = secret(it) ? 0.5 : 1; drawTokenLabel(ctx, it, px); });
        ctx.globalAlpha = 1;
      }
      return next;
    };

    function wallColor(rows, it) { // a moldura da porta acompanha a parede em que ela está
      const cell = doorCells(it)[0];
      const ch = cell ? cellAt(rows, cell[0], cell[1]) : '';
      return isWall(ch) && art().WALLS[ch] ? art().WALLS[ch].color : '';
    }

    function paintLight(ctx, scene, floor, here, lights, area, scale, place, o) {
      // lava e Éter brilham sozinhos: uma mancha pequena a cada duas casas
      if (glowing.rows !== floor.rows) {
        glowing = { rows: floor.rows, list: [] };
        floor.rows.forEach((r, y) => { if (/[qs]/.test(r)) for (let x = 0; x < r.length; x++) if ((r[x] === 'q' || r[x] === 's') && ((x + y) % 2 === 0 || !/[qs]/.test(cellAt(floor.rows, x - 1, y) + cellAt(floor.rows, x + 1, y)))) glowing.list.push([x + 0.5, y + 0.5, r[x] === 'q' ? '#ff8a3a' : '#a06bff']); });
      }
      const dark = o.gm && o.dimDark ? scene.dark * 0.65 : scene.dark;
      const inView = (x, y, r) => x + r > area.x0 && x - r < area.x1 && y + r > area.y0 && y - r < area.y1;
      const lit = lights.filter((l) => inView(l.x, l.y, l.r));
      const pools = glowing.list.filter(([x, y]) => inView(x, y, 2));
      if (!dark && !lit.length && !pools.length) return;
      const q = scale >= CELL ? CELL : scale >= 8 ? 8 : 4; // resolução do mapa de luz, em pixels por casa
      const [w, hh] = [(area.x1 - area.x0) * q, (area.y1 - area.y0) * q];
      [glowMap, shade].forEach((cv) => { if (cv.width !== w || cv.height !== hh) { cv.width = w; cv.height = hh; } });
      const g = glowMap.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'source-over';
      g.clearRect(0, 0, w, hh);
      g.globalCompositeOperation = 'lighter';
      g.imageSmoothingEnabled = q < CELL;
      const stamp = (cv, x, y, r) => { const R = cv.width / CELL / 2; g.drawImage(cv, Math.round((x - R - area.x0) * q), Math.round((y - R - area.y0) * q), R * 2 * q, R * 2 * q); return r; };
      pools.forEach(([x, y, c]) => stamp(halo(2, c, 0.42), x, y));
      if (lit.length) {
        const walls = blockersOf(floor, here);
        const used = new Set();
        lit.forEach((l) => {
          const [x1, y1, x2, y2] = [Math.floor(l.x - l.r) - 1, Math.floor(l.y - l.r) - 1, Math.ceil(l.x + l.r) + 1, Math.ceil(l.y + l.r) + 1];
          const sign = [l.x, l.y, l.r, l.c, l.p, walls.sign(x1, y1, x2, y2)].join('|');
          let b = beams.get(l.id);
          if (!b || b.sign !== sign) {
            const base = halo(l.r, l.c, l.p);
            const cv = b ? b.cv : document.createElement('canvas');
            cv.width = base.width;
            cv.height = base.height;
            const c = cv.getContext('2d');
            const stops = wallLines(walls, l.x, l.y, x1, y1, x2, y2);
            if (stops.length) {
              c.beginPath();
              sightPolygon(l.x, l.y, l.r + 0.5, stops).forEach(([a, d], i) => { const [X, Y] = [(a - l.x) * CELL + base.width / 2, (d - l.y) * CELL + base.height / 2]; if (i) c.lineTo(X, Y); else c.moveTo(X, Y); });
              c.closePath(); c.clip();
            }
            c.drawImage(base, 0, 0);
            b = { sign, cv };
            beams.set(l.id, b);
          }
          used.add(l.id);
          g.globalAlpha = l.beat || 1; // a luz pisca junto com o desenho
          stamp(b.cv, l.x, l.y);
        });
        g.globalAlpha = 1;
        if (beams.size > 400) beams.forEach((_, id) => { if (!used.has(id)) beams.delete(id); });
      }
      const [a, b] = place(area.x0, area.y0);
      const [c, d] = place(area.x1, area.y1);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.imageSmoothingEnabled = scale < CELL;
      if (dark > 0) { // o escuro multiplica a cena: noite azulada, com as luzes por cima
        const s = shade.getContext('2d');
        s.globalCompositeOperation = 'source-over';
        s.fillStyle = 'rgb(' + [0.07, 0.09, 0.17].map((t) => Math.round(255 * (1 - dark * (1 - t)))).join(',') + ')';
        s.fillRect(0, 0, w, hh);
        s.globalCompositeOperation = 'lighter';
        s.drawImage(glowMap, 0, 0);
        ctx.globalCompositeOperation = 'multiply';
        ctx.drawImage(shade, a, b, c - a, d - b);
      }
      ctx.globalCompositeOperation = 'lighter'; // e um véu de cor em volta de cada luz
      ctx.globalAlpha = dark > 0 ? 0.16 : 0.22;
      ctx.drawImage(glowMap, a, b, c - a, d - b);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  // Imagem do andar inteiro, sem marcas de edição (miniatura, prévia e "Baixar imagem"). s: pixels por casa
  function snapshot(scene, floorId, s, getImage, opts) {
    const floor = scene.floors.find((f) => f.id === floorId) || scene.floors[0];
    const { cols, rows } = sizeOf(floor);
    const o = opts || {};
    const cv = o.target || document.createElement('canvas');
    cv.width = Math.round(cols * s);
    cv.height = Math.round(rows * s);
    createPainter(getImage)(cv.getContext('2d'), scene, { view: { x: 0, y: 0, s }, floorId: floor.id, plain: true, now: true, noGrid: o.noGrid });
    return cv;
  }

  /* ---------- 11. IMPORTAR DO DUNGEONDRAFT (Universal VTT: .dd2vtt, .uvtt, .df2vtt) ----------
     Vem a imagem, as luzes e as linhas de visão. As linhas viram paredes traçadas que só quem mestra vê. */
  function readVtt(text) {
    let data;
    try { data = JSON.parse(text); } catch (e) { data = null; }
    const res = data && data.resolution;
    if (!res || !res.map_size || !data.image) throw new Error('Este arquivo não é um mapa do Dungeondraft. Exporte no formato Universal VTT (.dd2vtt).');
    const from = res.map_origin || { x: 0, y: 0 };
    const side = (v) => clamp(Math.round(v) || MIN_SIDE, MIN_SIDE, MAX_SIDE);
    const color = (c) => { const hex = String(c || '').replace('#', '').slice(-6); return /^[0-9a-f]{6}$/i.test(hex) ? '#' + hex : '#ffd27a'; }; // vem como AARRGGBB
    const flat = (pts) => pts.reduce((out, p) => out.concat(p.x - from.x, p.y - from.y), []);
    return {
      image: 'data:' + (data.image.startsWith('/9j/') ? 'image/jpeg' : data.image.startsWith('UklGR') ? 'image/webp' : 'image/png') + ';base64,' + data.image,
      cols: side(res.map_size.x),
      rows: side(res.map_size.y),
      lights: (data.lights || []).filter((l) => l.position).slice(0, 60).map((l) => ({
        k: 'light', x: l.position.x - from.x, y: l.position.y - from.y, r: clamp(l.range || 4, 0.5, 40), color: color(l.color), power: clamp(l.intensity || 1, 0.1, 1)
      })),
      walls: (data.line_of_sight || []).filter((p) => Array.isArray(p) && p.length > 1).slice(0, 400).map((p) => Object.assign({ k: 'wall', mat: 'A', show: false }, lineFrom(flat(p.slice(0, 100)))))
    };
  }

  /* ---------- 12. DADOS ---------- */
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
    EMPTY, MIN_SIDE, MAX_SIDE, MAX_FLOORS, LIMITS, GENERATORS,
    clamp, isFloor, isWall, defOf, emptyRows, sizeOf, cellAt, fillRect, paintLine, wallAround, flood, dress, upgrade, fromEmoji, randomFrom,
    looksWall, tokenRadius, figureOf, facing, spanOf, boundsOf, hits, lineFrom, sortedItems, structureFrom, doorCells, pieceItem, turnItems, turnPart, turnScene, alignStairs, reframe, contentBox,
    fitSide, slimItem, fullItem, packScene, openScene, snap, imageCache, createPainter, snapshot, drawItem, readVtt, rollDice
  };
})();
