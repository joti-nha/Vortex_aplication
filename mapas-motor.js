/* =====================================================================
   VORTEX | mapas-motor.js
   Motor da aba Mapas: casas, conversão dos mapas antigos, geometria dos itens,
   luz e desenho da cena num <canvas>. Não mexe na tela nem no banco
   (mapas.js) e não tem arte: pisos, paredes e peças estão em mapas-arte.js.

   Tudo é medido em casas. Uma cena é:
     { v: 2, name, dark, back, grid, layers: [], floors: [], groups: [], items: [] }
   Andar: { id, name, order, rows: ['AAaaA', ...], g, hidden, locked, alpha, bg, bgAt, bgTurn, bgFlip, ox, oy }
     uma letra por casa: minúscula é piso, maiúscula é parede, ponto é vazio.
     order é a altura (0 é o Térreo) e g, a estrutura a que ele pertence: veja a seção 4.
     bg é a imagem de fundo, com o lugar (bgAt) e o giro dela. ox e oy, iguais em todos os andares, só marcam de onde o mapa cresceu.
   Item:  { id, k, f: andar, l: camada, z, x, y, ... }   x e y são o centro
     k: 'obj' | 'door' | 'wall' (parede traçada) | 'token' | 'light' | 'line' | 'rect' | 'circle' | 'entry'
     a: qual peça do acervo (obj e door) · look: qual boneco do acervo (token), com dye, as cores dele. rot diz para onde ele olha: 0 é para baixo
   Índice: 1 Casas · 2 Mapas antigos · 3 Itens · 4 Andares e estruturas · 5 Girar, espelhar e medir · 6 Guardar
           7 Grade · 8 Imagens · 9 Luz · 10 Desenho da cena · 11 Dungeondraft · 12 Dados
   ===================================================================== */
(function () {
  'use strict';

  /* ---------- 1. CASAS ---------- */
  const EMPTY = '.';
  const MIN_SIDE = 5;
  const MAX_SIDE = 200;
  const MAX_FLOORS = 40; // somando os das estruturas
  const LIMITS = { piece: 1000, light: 60, token: 200 }; // peças e luzes por andar, tokens por mapa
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
  const SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]];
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
  // Só a borda do retângulo
  const strokeRect = (rows, x0, y0, x1, y1, c) => [[x0, y0, x1, y0], [x0, y1, x1, y1], [x0, y0, x0, y1], [x1, y0, x1, y1]].reduce((out, q) => fillRect(out, ...q, c), rows);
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
  // O lado de fora do mapa, casa a casa: o vazio e todo piso que chega à borda sem trocar de material
  function outsideOf(rows) {
    const [w, hh] = [rows[0].length, rows.length];
    const out = new Uint8Array(w * hh);
    const todo = [];
    const visit = (x, y, ch) => { const i = y * w + x; if (!out[i] && rows[y][x] === ch && !isWall(ch)) { out[i] = 1; todo.push(i); } };
    rows.forEach((line, y) => { for (let x = 0; x < w; x++) if (line[x] === EMPTY || !x || !y || x === w - 1 || y === hh - 1) visit(x, y, line[x]); });
    while (todo.length) {
      const i = todo.pop();
      const [x, y] = [i % w, Math.floor(i / w)];
      SIDES.forEach(([dx, dy]) => { if (cellAt(rows, x + dx, y + dy)) visit(x + dx, y + dy, rows[y][x]); });
    }
    return out;
  }
  /* Parede em volta: o que é lado de fora e encosta no piso recém-pintado vira parede. Outro cômodo continua aberto, para
     um corredor poder entrar nele. before é como estava antes, e outside, o outsideOf dele.
     has(x, y): a casa existe neste andar. Onde a de fora não existe, a parede fica na própria casa pintada */
  function wallAround(before, rows, wall, outside, has) {
    const grid = toGrid(rows);
    const w = rows[0].length;
    rows.forEach((line, y) => {
      if (line === before[y]) return;
      for (let x = 0; x < line.length; x++) {
        if (line[x] === before[y][x] || !isFloor(line[x])) continue;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const [a, b] = [x + dx, y + dy];
          if (has && !has(a, b)) grid[y][x] = wall; else if (cellAt(rows, a, b) && rows[b][a] !== line[x] && outside[b * w + a]) grid[b][a] = wall;
        }
      }
    });
    return toRows(grid);
  }
  // Parede apagada: em cada casa que mudou, a parede dá lugar ao piso mais comum em volta. O resto fica como estava
  function unwall(before, rows) {
    const grid = toGrid(before);
    rows.forEach((line, y) => {
      if (line === before[y]) return;
      for (let x = 0; x < line.length; x++) {
        if (line[x] === before[y][x] || !isWall(before[y][x])) continue;
        const near = {};
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const ch = (grid[y + dy] || [])[x + dx]; if (isFloor(ch)) near[ch] = (near[ch] || 0) + 1; }
        grid[y][x] = Object.keys(near).sort((a, b) => near[b] - near[a])[0] || EMPTY;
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

  /* ---------- 3. ITENS ---------- */
  const tokenRadius = (it) => (it.size || 1) * 0.45;
  const turns = (it) => it.k !== 'token' || Boolean(it.look || (it.bare && it.img)); // boneco e imagem sem moldura giram; retrato, não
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
  // Tapete, mancha e escada ficam embaixo dos móveis; porta fica entre os dois. it.band: a pessoa pôs a peça em cima ou embaixo de uma do outro nível
  const bandOf = (it) => { if (it.k === 'door') return 1; if (it.band !== undefined) return it.band; const d = defOf(it); return d && d.up === 0 && d.grp !== 'luzes' ? 0 : 2; };
  // Da mais ao fundo para a mais à frente, só nos andares pedidos
  function sortedItems(scene, floorIds) {
    const order = new Map(scene.layers.map((l, i) => [l.id, i]));
    return scene.items.filter((it) => floorIds.includes(it.f))
      .sort((a, b) => (order.get(a.l) || 0) - (order.get(b.l) || 0) || bandOf(a) - bandOf(b) || (a.z || 0) - (b.z || 0));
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

  /* ---------- 4. ANDARES E ESTRUTURAS ----------
     Todos os andares têm a medida do mapa, e x e y valem para todos. Casa vazia deixa ver o andar de baixo; por isso quem tem
     menos andares aparece pelo último que tem. Do subsolo não se vê mais nada.
     Andar sem g vale para o mapa inteiro, e o Térreo é sempre assim. Com g, é de uma estrutura: só existe dentro do contorno dela,
     e fora dele as linhas ficam vazias.
     Estrutura: { id, name, color, base: altura em que ela se apoia (0), area: contorno, hidden }.
     O contorno é um texto de retângulos: "x,y,largura,altura;...". Pode juntar construções separadas. */
  const autoName = (order) => (order > 0 ? order + 'º andar' : order ? 'Subsolo' + (order < -1 ? ' ' + -order : '') : 'Térreo');
  const areas = new Map(); // contornos já lidos
  function areaOf(text) { // { rects, cells, box: { x, y, w, h }, has(x, y) }
    if (areas.has(text)) return areas.get(text);
    if (areas.size > 300) areas.clear();
    const rects = text ? text.split(';').map((r) => r.split(',').map(Number)) : [];
    const lines = new Map(); // linha: [[começo, fim], ...]
    rects.forEach(([x, y, w, hh]) => { for (let j = y; j < y + hh; j++) lines.set(j, (lines.get(j) || []).concat([[x, x + w]])); });
    const [x0, y0] = [0, 1].map((i) => Math.min(...rects.map((r) => r[i])));
    const [x1, y1] = [0, 1].map((i) => Math.max(...rects.map((r) => r[i] + r[i + 2])));
    const area = {
      rects, cells: rects.reduce((n, r) => n + r[2] * r[3], 0),
      box: rects.length ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null,
      has: (x, y) => (lines.get(y) || []).some(([a, b]) => x >= a && x < b)
    };
    areas.set(text, area);
    return area;
  }
  // Contorno das casas em que has(x, y) é verdade. Faixas iguais em linhas seguidas viram um retângulo só
  function areaFrom(has, cols, count) {
    const out = [];
    let open = new Map(); // "x,largura": retângulo que ainda pode descer
    for (let y = 0; y < count; y++) {
      const now = new Map();
      for (let x = 0; x < cols; x++) {
        if (!has(x, y)) continue;
        const from = x;
        while (x + 1 < cols && has(x + 1, y)) x++;
        const r = open.get(from + ',' + x) || [from, y, x + 1 - from, 0];
        if (!r[3]) out.push(r);
        r[3]++;
        now.set(from + ',' + x, r);
      }
      open = now;
    }
    return out.map((r) => r.join(',')).join(';');
  }
  // Leva um contorno junto com o mapa: dx e dy casas para o lado, e o que passar da moldura sai
  const shiftArea = (text, dx, dy, cols, count) => { const a = areaOf(text); return areaFrom((x, y) => a.has(x - dx, y - dy), cols, count); };
  // Risco em volta das casas em que has(x, y) é verdade, dentro da caixa dada
  function contour(has, x0, y0, x1, y1) {
    const p = new Path2D();
    const run = (n0, n1, m0, m1, on, add) => { for (let n = n0; n <= n1; n++) for (let m = m0, from = -1; m <= m1; m++) { const now = m < m1 && on(n, m); if (now && from < 0) from = m; if (!now && from >= 0) { add(n, from, m); from = -1; } } };
    run(y0, y1, x0, x1, (y, x) => has(x, y) !== has(x, y - 1), (y, a, b) => { p.moveTo(a, y); p.lineTo(b, y); });
    run(x0, x1, y0, y1, (x, y) => has(x, y) !== has(x - 1, y), (x, a, b) => { p.moveTo(x, a); p.lineTo(x, b); });
    return p;
  }
  // Casas ligadas a partir de seeds (números de casa) em que test(i) é verdade. eight: também pelas quinas. meet recebe a vizinha que ficou de fora
  function reach(w, hh, seeds, test, eight, meet) { // devolve { seen, open: chegou à beira do mapa }
    const seen = new Uint8Array(w * hh);
    const todo = seeds.filter((i) => { if (seen[i] || !test(i)) return false; seen[i] = 1; return true; });
    let open = false;
    while (todo.length) {
      const i = todo.pop();
      const [a, b] = [i % w, Math.floor(i / w)];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const [x, y] = [a + dx, b + dy];
        if (!dx && !dy) continue;
        if (x < 0 || y < 0 || x >= w || y >= hh) { open = true; continue; }
        const j = y * w + x;
        if (test(j)) { if ((eight || !dx || !dy) && !seen[j]) { seen[j] = 1; todo.push(j); } } else if (meet) meet(j);
      }
    }
    return { seen, open };
  }
  const borderOf = (w, hh) => Array.from({ length: w }, (_, i) => [i, (hh - 1) * w + i]).concat(Array.from({ length: hh }, (_, i) => [i * w, i * w + w - 1])).flat();
  /* A construção em volta de uma casa, seguindo as paredes: as paredes ligadas às do cômodo clicado e tudo o que elas fecham.
     Com room, só o cômodo e as paredes dele. Uma parede com vão aberto também serve, desde que cerque a casa pelos quatro lados.
     Devolve o contorno, ou '' se a casa está ao ar livre */
  function buildingAt(rows, x, y, room) {
    const [w, hh] = [rows[0].length, rows.length];
    const wall = (i) => isWall(rows[Math.floor(i / w)][i % w]);
    const at = y * w + x;
    let near = new Set(wall(at) ? [at] : []);
    let loose = false;
    if (!wall(at)) {
      const inner = reach(w, hh, [at], (i) => !wall(i), false, (j) => near.add(j));
      if (!inner.open && room) return areaFrom((a, b) => Boolean(inner.seen[b * w + a]) || near.has(b * w + a), w, hh);
      if (inner.open) {
        const hit = SIDES.map(([dx, dy]) => { let [a, b] = [x, y]; while (a >= 0 && b >= 0 && a < w && b < hh && !wall(b * w + a)) { a += dx; b += dy; } return a >= 0 && b >= 0 && a < w && b < hh ? b * w + a : -1; });
        if (room || hit.includes(-1)) return '';
        near = new Set(hit);
        loose = true;
      }
    }
    const walls = reach(w, hh, Array.from(near), wall, true).seen;
    if (loose) { // vão de até 4 casas entre duas paredes conta como fechado
      const real = walls.slice();
      const close = (n, m, cell) => { for (let i = 0; i < n; i++) for (let j = 0, last = -9; j < m; j++) if (real[cell(i, j)]) { if (j - last <= 5) for (let q = last + 1; q < j; q++) walls[cell(i, q)] = 1; last = j; } };
      close(hh, w, (i, j) => i * w + j);
      close(w, hh, (i, j) => j * w + i);
    }
    const outer = reach(w, hh, borderOf(w, hh), (i) => !walls[i], false).seen; // o que se alcança da beira do mapa sem passar por essas paredes
    return outer[at] ? '' : areaFrom((a, b) => !outer[b * w + a], w, hh);
  }

  // Junta as linhas de vários andares, do de baixo para o de cima: casa vazia deixa ver a de baixo
  const overlay = (parts) => parts.reduce((under, over) => {
    const blank = EMPTY.repeat(under[0].length);
    return under.map((line, y) => {
      if (over[y] === blank) return line;
      let out = '';
      for (let x = 0; x < line.length; x++) out += over[y][x] === EMPTY ? line[x] : over[y][x];
      return out;
    });
  });

  const ground = (scene) => scene.floors.find((f) => !f.order && !f.g) || scene.floors[0]; // o Térreo
  // As alturas que o mapa tem, da mais baixa para a mais alta: [{ order, name, floors }], com o andar do mapa inteiro primeiro
  function heights(scene) {
    return Array.from(new Set(scene.floors.map((f) => f.order))).sort((a, b) => a - b).map((order) => {
      const floors = scene.floors.filter((f) => f.order === order).sort((a, b) => Boolean(a.g) - Boolean(b.g));
      return { order, floors, name: floors.every((f) => f.name === floors[0].name) ? floors[0].name : autoName(order) };
    });
  }
  const groupOf = (scene, f) => (f.g && (scene.groups || []).find((g) => g.id === f.g)) || null;
  const inScope = (scene, f, x, y) => { const g = groupOf(scene, f); return !g || areaOf(g.area).has(x, y); };
  const isHidden = (scene, f) => Boolean(f.hidden || (groupOf(scene, f) || {}).hidden);
  // O andar tapa o que está embaixo desta casa
  function covers(scene, f, x, y) {
    const c = cellAt(f.rows, x, y);
    if (c === '') return false;
    if (c !== EMPTY) return true;
    const b = f.bg && bgBox(scene, f);
    return Boolean(b) && x >= b[0] && y >= b[1] && x < b[0] + b[2] && y < b[1] + b[3] && inScope(scene, f, x, y);
  }
  // Onde fica a imagem de fundo do andar: [x, y, largura, altura]
  function bgBox(scene, f) {
    if (f.bgAt) return f.bgAt;
    const g = groupOf(scene, f);
    const b = g && areaOf(g.area).box;
    return b ? [b.x, b.y, b.w, b.h] : [0, 0, f.rows[0].length, f.rows.length];
  }
  // Os andares que aparecem para quem olha de uma altura, do mais fundo para o mais alto. Na mesma altura, o da estrutura fica por cima
  function stackOf(scene, order) {
    const rank = new Map((scene.groups || []).map((g, i) => [g.id, i + 1]));
    return scene.floors.filter((f) => (order < 0 ? f.order === order : f.order >= 0 && f.order <= order) && !isHidden(scene, f))
      .sort((a, b) => a.order - b.order || (rank.get(a.g) || 0) - (rank.get(b.g) || 0));
  }
  // O andar que está por cima, numa casa, exatamente nesta altura: é o que recebe a pintura
  const floorAt = (scene, x, y, order) => stackOf(scene, order).reverse().find((f) => f.order === order && inScope(scene, f, x, y)) || null;
  /* Em que andar cai o que é posto numa casa por quem olha desta altura. Peça fica no andar que existe ali, mesmo sem chão pintado;
     token (loose) fica no chão que aparece. Onde não há andar nesta altura, vale o primeiro que aparece embaixo, até o Térreo.
     null: fora do contorno, num subsolo */
  function landing(scene, x, y, order, loose) {
    const seen = stackOf(scene, order).reverse().find((f) => covers(scene, f, x, y));
    return (loose && seen) || floorAt(scene, x, y, order) || seen || (order < 0 ? null : ground(scene));
  }
  /* Andar novo de uma estrutura, a partir do vizinho: as paredes de fora e um chão só, com as janelas e as escadas nos mesmos lugares.
     O que está ao ar livre dentro do contorno fica vazio. Devolve { rows, items } */
  function shellOf(rows, items, area, up) {
    const out = emptyRows(rows[0].length, rows.length).map((r) => r.split(''));
    const b = area.box;
    if (!b) return { rows, items: [] };
    const [w, hh] = [b.w + 2, b.h + 2]; // uma casa de folga em volta
    const at = (x, y) => (area.has(x + b.x - 1, y + b.y - 1) ? cellAt(rows, x + b.x - 1, y + b.y - 1) : EMPTY);
    const open = new Uint8Array(w * hh);
    const todo = [0];
    open[0] = 1;
    while (todo.length) {
      const i = todo.pop();
      SIDES.forEach(([dx, dy]) => { const [x, y] = [(i % w) + dx, Math.floor(i / w) + dy]; const j = y * w + x; if (x >= 0 && y >= 0 && x < w && y < hh && !open[j] && !isWall(at(x, y))) { open[j] = 1; todo.push(j); } });
    }
    const count = {};
    for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) if (!open[y * w + x] && isFloor(at(x, y))) count[at(x, y)] = (count[at(x, y)] || 0) + 1;
    const main = Object.keys(count).sort((p, q) => count[q] - count[p])[0] || 'a';
    for (let y = 1; y < hh - 1; y++) for (let x = 1; x < w - 1; x++) {
      if (open[y * w + x]) continue;
      let edge = false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (open[(y + dy) * w + x + dx]) edge = true;
      out[y + b.y - 1][x + b.x - 1] = isWall(at(x, y)) && edge ? at(x, y) : main;
    }
    const made = out.map((r) => r.join(''));
    const flip = { up: 'down', down: 'up' };
    return {
      rows: made,
      items: items.filter((it) => {
        const d = defOf(it);
        if (it.k !== 'door' || !d) return false;
        if (d.wall) return it.a === 'janela' && doorCells(it).every(([x, y]) => isWall(cellAt(made, x, y)));
        return (it.a === 'elevador' || it.state === (up ? 'up' : 'down')) && isFloor(cellAt(made, Math.floor(it.x), Math.floor(it.y)));
      }).map((it) => (flip[it.state] ? Object.assign({}, it, { state: flip[it.state] }) : it))
    };
  }
  // Só o que está no contorno muda; fora dele a pintura não pega. keep(x, y): a casa pode mudar
  function within(before, rows, keep) {
    return rows.map((line, y) => {
      if (line === before[y]) return line;
      let out = '';
      for (let x = 0; x < line.length; x++) out += line[x] === before[y][x] || keep(x, y) ? line[x] : before[y][x];
      return out;
    });
  }
  // O contorno de um lugar pronto com mais de um andar: o que os andares de cima e de baixo ocupam, mais a construção em que eles estão
  function footprint(floors) { // floors: [{ rows }], o de entrada primeiro
    const [{ rows }, ...rest] = floors;
    const [w, hh] = [rows[0].length, rows.length];
    const has = (x, y) => rest.some((f) => { const c = cellAt(f.rows, x, y); return c !== '' && c !== EMPTY; });
    const outdoors = reach(w, hh, borderOf(w, hh), (i) => !isWall(rows[Math.floor(i / w)][i % w]), false).seen;
    const below = [];
    for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) if (has(x, y) && isFloor(rows[y][x]) && !outdoors[y * w + x] && !below.some((q) => q.has(x, y))) below.push(areaOf(buildingAt(rows, x, y)));
    return areaFrom((x, y) => has(x, y) || below.some((q) => q.has(x, y)), w, hh);
  }
  // Muda a altura de um andar. O nome dado pelo site acompanha; o que a pessoa escolheu fica
  const raise = (f, order) => (f.order === order ? f : Object.assign({}, f, { order, name: f.name === autoName(f.order) ? autoName(order) : f.name }));

  /* Põe em ordem o que foi guardado: todos os andares na mesma moldura, a dos que valem para o mapa inteiro, e as alturas destes sem
     falha, com um Térreo. Andar de estrutura vem guardado só no pedaço que tem desenho (cut diz onde ele começa), e mapa de antes podia
     ter cada andar com uma medida e um deslocamento.
     Devolve { scene, moved, changed }: moved diz quanto andaram os itens de cada andar que mudou, { id do andar: [dx, dy] },
     e changed, se o que está guardado é diferente do que foi aberto */
  const framed = new WeakMap(); // linhas guardadas: as mesmas já na moldura
  function tidy(scene) {
    const groups = new Set((scene.groups || []).map((g) => g.id));
    const own = (f) => Boolean(f.g) && groups.has(f.g);
    const whole = scene.floors.some((f) => !own(f)) ? scene.floors.filter((f) => !own(f)) : scene.floors;
    const [x0, y0] = ['ox', 'oy'].map((k) => Math.min(...whole.map((f) => f[k] || 0)));
    const cols = Math.min(MAX_SIDE, Math.max(...whole.map((f) => (f.ox || 0) + f.rows[0].length)) - x0);
    const count = Math.min(MAX_SIDE, Math.max(...whole.map((f) => (f.oy || 0) + f.rows.length)) - y0);
    const list = whole.slice().sort((a, b) => a.order - b.order);
    const entry = list.find((f) => !f.order) || list.find((f) => f.order > 0) || list[list.length - 1];
    const moved = {};
    let changed = false;
    const fit = (rows, dx, dy) => {
      const key = [dx, dy, cols, count].join();
      if (!framed.has(rows) || framed.get(rows).key !== key) framed.set(rows, { key, rows: reframe({ rows, items: [] }, cols, count, dx, dy).rows });
      return framed.get(rows).rows;
    };
    if (!scene.groups) scene = Object.assign({}, scene, { groups: [] });
    const floors = scene.floors.map((f) => {
      const same = f.rows.length === count && f.rows[0].length === cols;
      const [dx, dy] = f.cut || (own(f) ? [0, 0] : [(f.ox || 0) - x0, (f.oy || 0) - y0]);
      const at = list.indexOf(f);
      let now = at < 0 ? f : raise(f, at - list.indexOf(entry));
      if (f.g && !own(f)) { now = Object.assign({}, now); delete now.g; } // a estrutura dele não existe mais
      if (now !== f) changed = true;
      if (same && !dx && !dy && !f.cut && (f.ox || 0) === x0 && (f.oy || 0) === y0) return now;
      const o = Object.assign({}, now, { rows: same && !dx && !dy ? f.rows : fit(f.rows, dx, dy), ox: x0, oy: y0 });
      delete o.cut;
      if (f.cut || own(f)) return o; // os itens dela já contam a partir do canto do mapa
      changed = true;
      moved[f.id] = [dx, dy];
      if (f.bg) o.bgAt = f.bgAt ? [f.bgAt[0] + dx, f.bgAt[1] + dy, f.bgAt[2], f.bgAt[3]] : [dx, dy, f.rows[0].length, f.rows.length];
      return o;
    });
    if (floors.every((f, i) => f === scene.floors[i])) return { scene, moved, changed };
    const items = scene.items.map((it) => { const m = moved[it.f]; return m && (m[0] || m[1]) ? Object.assign({}, it, { x: it.x + m[0], y: it.y + m[1] }) : it; });
    return { scene: Object.assign({}, scene, { floors: floors.sort((a, b) => a.order - b.order), items }), moved, changed };
  }

  /* ---------- 5. GIRAR, ESPELHAR E MEDIR ---------- */
  const round2 = (v) => Math.round(v * 100) / 100;
  const flipItem = (it, W) => { // W: largura do pedaço; 0 espelha em volta do centro
    const o = Object.assign({}, it, { x: round2(W - it.x) });
    if (it.pts) o.pts = it.pts.map((v, i) => (i % 2 ? v : -v));
    if (it.rot) o.rot = (360 - it.rot) % 360;
    if (it.k === 'obj' || it.k === 'door' || (it.k === 'token' && turns(it))) o.flip = !it.flip;
    return o;
  };
  const turnItem = (it, H) => { // um quarto de volta no sentido do relógio
    const o = Object.assign({}, it, { x: round2(H - it.y), y: it.x });
    if (it.pts) o.pts = it.pts.map((_, n) => (n % 2 ? it.pts[n - 1] : -it.pts[n + 1]));
    if (it.k === 'rect') { o.w = it.h; o.h = it.w; } else if (it.w || (it.k === 'token' && turns(it))) o.rot = ((it.rot || 0) + 90) % 360;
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
  // O mesmo com o mapa inteiro. Devolve { floors, items, groups }
  function turnScene(scene, turn, flip) {
    const { cols, rows } = sizeOf(scene.floors[0]);
    const turnBox = ([x, y, w, hh]) => { // o mesmo retângulo no mapa girado
      let [W, H] = [cols, rows];
      let q = flip ? [W - x - w, y, w, hh] : [x, y, w, hh];
      for (let i = 0; i < (turn || 0) % 4; i++) { q = [H - q[1] - q[3], q[0], q[3], q[2]]; [W, H] = [H, W]; }
      return q;
    };
    const items = [];
    const floors = scene.floors.map((f) => {
      const t = turnPart({ rows: f.rows, items: scene.items.filter((it) => it.f === f.id) }, turn, flip);
      items.push(...t.items);
      const o = Object.assign({}, f, { rows: t.rows });
      if (f.bg) { o.bgTurn = ((flip ? 4 - (f.bgTurn || 0) : f.bgTurn || 0) + (turn || 0)) % 4; o.bgFlip = Boolean(f.bgFlip) !== Boolean(flip); o.bgAt = turnBox(bgBox(scene, f)); }
      return o;
    });
    return { floors, items, groups: (scene.groups || []).map((g) => Object.assign({}, g, { area: areaOf(g.area).rects.map((r) => turnBox(r).join(',')).join(';') })) };
  }
  // Quantas casas levar um andar para as escadas dele caírem nas do outro: [dx, dy], ou null se não há par
  function alignStairs(scene, floor, other) {
    const stairs = (f) => scene.items.filter((it) => { const d = defOf(it); return it.f === f.id && it.k === 'door' && d && !d.wall; });
    const votes = new Map();
    stairs(floor).forEach((a) => stairs(other).forEach((b) => {
      const key = Math.round(b.x - a.x) + ',' + Math.round(b.y - a.y);
      votes.set(key, (votes.get(key) || 0) + (a.a === b.a ? 3 : 1));
    }));
    return votes.size ? Array.from(votes).sort((a, b) => b[1] - a[1])[0][0].split(',').map(Number) : null;
  }
  /* Põe um andar noutro tamanho. dx e dy dizem quanto o desenho atual anda; o que fica de fora some. As casas novas
     nascem vazias; com spread, continuam o chão da casa mais próxima da borda */
  function reframe(part, cols, count, dx, dy, spread) {
    const [w, hh] = [part.rows[0].length, part.rows.length];
    const rows = Array.from({ length: count }, (_, y) => {
      const line = part.rows[clamp(y - dy, 0, hh - 1)];
      return Array.from({ length: cols }, (__, x) => {
        const old = x >= dx && x < dx + w && y >= dy && y < dy + hh;
        const c = line[clamp(x - dx, 0, w - 1)];
        return old || (spread && isFloor(c)) ? c : EMPTY;
      }).join('');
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
  // De um andar de estrutura vai só o pedaço que tem desenho; tidy() devolve ele ao tamanho do mapa
  function slimFloor(f) {
    if (!f.g) return f;
    const b = contentBox(f.rows, []) || { x: 0, y: 0, w: 1, h: 1 };
    return Object.assign({}, f, { cut: [b.x, b.y], rows: f.rows.slice(b.y, b.y + b.h).map((r) => r.slice(b.x, b.x + b.w)) });
  }
  // Mapa inteiro para um texto, e de volta. openScene() também abre os mapas antigos, já convertidos
  function packScene(scene) {
    const floors = scene.floors.map((f) => { const o = slimFloor(f); return Object.assign({}, o, { rows: o.rows.join('\n'), items: scene.items.filter((it) => it.f === f.id).map((it) => slimItem(it, ['f'])) }); });
    return JSON.stringify(Object.assign({}, scene, { floors, items: undefined }));
  }
  function openScene(data) {
    if (data.v !== 2) return tidy(upgrade(data)).scene;
    if (data.items) return tidy(data).scene;
    const items = [];
    const floors = data.floors.map((f) => { f.items.forEach((o) => items.push(fullItem(o, { f: f.id }))); const o = Object.assign({}, f, { rows: f.rows.split('\n') }); delete o.items; return o; });
    return tidy(Object.assign({}, data, { floors, items })).scene;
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
  function drawItem(c, it, getImage, o) { // o: { gm, wall: cor da parede em volta da porta, t: instante da animação, fit: como a peça se encaixa nas vizinhas (fitAll, em mapas-encaixe.js) }
    if (it.k === 'light') return;
    const fit = (o && o.fit) || {};
    const [dx, dy] = fit.move || [0, 0];
    const put = (s, zoom) => c.drawImage(s.cv, (Math.round(it.x * CELL - (s.w * zoom) / 2) + dx) / CELL, (Math.round(it.y * CELL - (s.h * zoom) / 2) + dy) / CELL, (s.w * zoom) / CELL, (s.h * zoom) / CELL);
    const def = defOf(it);
    if (def) {
      if (looksWall(it, o && o.gm) && !(o && o.gm)) return;
      put(art().sprite(def, { w: it.w, h: it.h, rot: it.rot, flip: it.flip, tint: it.k === 'door' ? (o && o.wall) || '#8d99a9' : it.tint, seed: seedOf(it), state: it.state, gm: o && o.gm, frame: frameOf(it, o && o.t), join: fit.join, skirt: fit.skirt }), 1);
      return;
    }
    const figure = figureOf(it);
    const bare = !figure && it.k === 'token' && it.bare && it.img; // a imagem inteira, sem moldura
    const size = it.size || 1;
    if (figure || bare) {
      const soft = c.imageSmoothingEnabled; // o anel é pixel art, mesmo embaixo de uma foto
      if (bare && c.getTransform().a >= CELL) c.imageSmoothingEnabled = false;
      put(art().ring(size, it.color || '#2b7896', CUTS[it.cat] || 0), 1);
      c.imageSmoothingEnabled = soft;
    }
    if (figure) { put(art().sprite(figure, { rot: it.rot, flip: it.flip, dye: it.dye }), size / figure.w); return; }
    c.save();
    c.translate(it.x, it.y);
    const picture = (img, w, hh) => { // cabe inteira na caixa e gira com o item
      const s = Math.min(w / img.width, hh / img.height);
      c.rotate(((it.rot || 0) * Math.PI) / 180);
      if (it.flip) c.scale(-1, 1);
      if (Math.max(img.width, img.height) <= 64) c.imageSmoothingEnabled = false; // figura pequena é pixel art
      c.drawImage(img, (-img.width * s) / 2, (-img.height * s) / 2, img.width * s, img.height * s);
    };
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
      const img = getImage(it.img);
      if (img) picture(img, it.w, it.h);
      else if (!it.img) { c.rotate(((it.rot || 0) * Math.PI) / 180); if (it.flip) c.scale(-1, 1); glyph(c, it.emoji || '📦', Math.min(it.w, it.h) * 0.8); }
    } else if (bare) {
      const img = getImage(it.img);
      if (img) picture(img, size, size);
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
     (16, 8 e 4 pixels por casa), e uma mudança refaz só o pedaço que mudou. Os andares dividem a mesma memória. */
  const BLOCK = 32;
  const LIMIT = [40, 160, 640]; // quantos blocos guardar em cada nível
  function createGround(again) {
    const states = new Map(); // id do desenho: o que ele tinha da última vez
    const blocks = new Map();
    const temp = document.createElement('canvas');
    function bake(b, last, area) { // desenha as casas da área dentro do bloco
      const [nx, ny] = [area.x1 - area.x0, area.y1 - area.y0];
      const side = CELL >> b.level;
      const c = b.cv.getContext('2d');
      const [dx, dy] = [(area.x0 - b.x) * side, (area.y0 - b.y) * side];
      temp.width = nx * CELL;
      temp.height = ny * CELL;
      art().paintGround(temp.getContext('2d'), last, area.x0, area.y0, nx, ny);
      c.clearRect(dx, dy, nx * side, ny * side);
      c.imageSmoothingEnabled = b.level > 0;
      c.imageSmoothingQuality = 'high';
      c.drawImage(temp, dx, dy, nx * side, ny * side);
      b.dirty = null;
    }
    function drawMini(last) { // um pixel por casa: aparece na hora, enquanto os blocos ficam prontos
      const { FLOORS, WALLS } = art();
      const { rows } = last;
      const mini = last.mini = last.mini || document.createElement('canvas');
      mini.width = rows[0].length;
      mini.height = rows.length;
      const c = mini.getContext('2d');
      const img = c.createImageData(mini.width, mini.height);
      const colors = {};
      const code = (ch) => { if (!(ch in colors)) { const d = FLOORS[ch] || WALLS[ch]; const n = d ? parseInt(d.color.slice(1), 16) : 0x0b0e14; colors[ch] = [n >> 16, (n >> 8) & 255, n & 255, d || !last.bare ? 255 : 0]; } return colors[ch]; };
      rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) img.data.set(code(r[x]), (y * mini.width + x) * 4); });
      c.putImageData(img, 0, 0);
    }
    const nothing = (rows, b) => { // nem desenho nem sombra de vizinho: não precisa de bloco
      for (let y = Math.max(0, b.y - 2); y < Math.min(rows.length, b.y1 + 2); y++) for (let x = Math.max(0, b.x - 2), end = Math.min(rows[0].length, b.x1 + 2); x < end; x++) if (rows[y][x] !== EMPTY) return false;
      return true;
    };
    /* pass: { id, rows, gaps: casas com porta, bare: casa vazia fica transparente, stars, skip(x, y): o bloco está todo tapado }
       area: o que aparece na tela, em casas. px: pixels da tela por casa. place(x, y): pixel onde a casa começa
       frame: { n, start, now }, o quadro que está sendo desenhado */
    function draw(ctx, pass, area, px, place, frame) {
      const { rows, gaps } = pass;
      const [cols, count] = [rows[0].length, rows.length];
      const key = cols + 'x' + count + '|' + (pass.bare ? 1 : 0) + (pass.stars ? 1 : 0);
      let last = states.get(pass.id);
      if (!last || last.key !== key) {
        blocks.forEach((b, id) => { if (b.of === pass.id) blocks.delete(id); });
        last = { key, rows, gaps, bare: pass.bare, stars: pass.stars };
        states.set(pass.id, last);
        drawMini(last);
      } else if (last.rows !== rows || last.gaps !== gaps) {
        let hit = last.rows !== rows ? changedArea(last.rows, rows) : null;
        if (last.gaps !== gaps) [[last.gaps, gaps], [gaps, last.gaps]].forEach(([a, b]) => a.forEach((k) => { if (b.has(k)) return; const [x, y] = k.split(',').map(Number); hit = hit ? { x0: Math.min(hit.x0, x), y0: Math.min(hit.y0, y), x1: Math.max(hit.x1, x + 1), y1: Math.max(hit.y1, y + 1) } : { x0: x, y0: y, x1: x + 1, y1: y + 1 }; }));
        const anew = last.rows !== rows;
        last.rows = rows;
        last.gaps = gaps;
        if (anew) drawMini(last);
        if (hit) blocks.forEach((b) => { // borda, sombra e copa passam para a casa vizinha
          if (b.of !== pass.id) return;
          const q = { x0: Math.max(b.x, hit.x0 - 2), y0: Math.max(b.y, hit.y0 - 2), x1: Math.min(b.x1, hit.x1 + 2), y1: Math.min(b.y1, hit.y1 + 2) };
          if (q.x0 >= q.x1 || q.y0 >= q.y1) return;
          b.dirty = b.dirty ? { x0: Math.min(b.dirty.x0, q.x0), y0: Math.min(b.dirty.y0, q.y0), x1: Math.max(b.dirty.x1, q.x1), y1: Math.max(b.dirty.y1, q.y1) } : q;
        });
      }
      last.used = frame.n;
      const put = (cv, x0, y0, x1, y1) => { const [a, b] = place(x0, y0); const [c, d] = place(x1, y1); ctx.drawImage(cv, a, b, c - a, d - b); };
      ctx.imageSmoothingEnabled = false;
      put(last.mini, 0, 0, cols, count);
      if (px < 3) return;
      const level = px > 8 ? 0 : px > 4 ? 1 : 2;
      ctx.imageSmoothingEnabled = px < CELL;
      ctx.imageSmoothingQuality = 'medium';
      let missing = false;
      const [mx, my] = [(area.x0 + area.x1) / 2, (area.y0 + area.y1) / 2];
      const list = [];
      for (let y = Math.floor(area.y0 / BLOCK) * BLOCK; y < area.y1; y += BLOCK) for (let x = Math.floor(area.x0 / BLOCK) * BLOCK; x < area.x1; x += BLOCK) if (!pass.skip || !pass.skip(x, y)) list.push([x, y, Math.hypot(x + 16 - mx, y + 16 - my)]);
      list.sort((a, b) => a[2] - b[2]).forEach(([x, y]) => { // do meio da tela para fora
        const id = pass.id + '|' + level + ':' + x + ',' + y;
        let b = blocks.get(id);
        if (!b) {
          if (!frame.now && performance.now() - frame.start > 14) { missing = true; return; } // o resto fica para o próximo quadro
          b = { of: pass.id, level, x, y, x1: Math.min(cols, x + BLOCK), y1: Math.min(count, y + BLOCK) };
          if (last.bare && nothing(rows, b)) return;
          b.cv = document.createElement('canvas');
          b.cv.width = (b.x1 - x) * (CELL >> level);
          b.cv.height = (b.y1 - y) * (CELL >> level);
          bake(b, last, { x0: x, y0: y, x1: b.x1, y1: b.y1 });
          blocks.set(id, b);
        } else if (b.dirty) bake(b, last, b.dirty);
        b.used = frame.n;
        put(b.cv, x, y, b.x1, b.y1);
      });
      if (missing && again) again();
    }
    function trim(px, frame) { // no fim do quadro, solta os blocos usados há mais tempo
      const max = LIMIT[px > 8 ? 0 : px > 4 ? 1 : 2];
      if (blocks.size > max) [...blocks.entries()].sort((a, b) => a[1].used - b[1].used).slice(0, blocks.size - max).forEach(([id, b]) => { if (b.used !== frame.n) blocks.delete(id); });
      if (states.size > 12) states.forEach((l, id) => { if (l.used !== frame.n && ![...blocks.values()].some((b) => b.of === id)) states.delete(id); });
    }
    return { draw, trim };
  }

  /* O que se mexe por cima dos líquidos. Cada bloco de 32 × 32 casas guarda o contorno das casas de cada líquido, em pixels
     da arte e com folga na margem; a figura do instante t (ripple, em mapas-arte.js) se repete dentro dele. */
  function createRipples() {
    const shapes = new WeakMap(); // linhas de um andar: os contornos de cada bloco
    const fills = new Map();
    const wet = (ch) => Boolean((art().FLOORS[ch] || {}).liquid);
    function shapeOf(rows, bx, by) {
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
    return function drawRipples(c, pass, area, t) { // devolve se há líquido à vista. c: contexto com uma casa por unidade
      const { rows } = pass;
      if (!shapes.has(rows)) shapes.set(rows, new Map());
      const known = shapes.get(rows);
      let any = false;
      for (let y = Math.floor(area.y0 / BLOCK) * BLOCK; y < area.y1; y += BLOCK) for (let x = Math.floor(area.x0 / BLOCK) * BLOCK; x < area.x1; x += BLOCK) {
        if (pass.skip && pass.skip(x, y)) continue;
        const id = x + ',' + y;
        if (!known.has(id)) known.set(id, shapeOf(rows, x, y));
        known.get(id).forEach(([ch, path]) => {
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

  /* Os desenhos que formam a vista de uma altura, de baixo para cima. Andares da mesma altura viram um desenho só, e o piso de um
     emenda no do outro; andar com transparência ou com imagem de fundo fica num desenho próprio.
     Desenho: { id, order, alpha, bg: o andar da imagem, floors: ids, rows, cover } */
  function createStack() {
    const kept = new Map();
    function coverOf(rows, box) { // onde o desenho tapa o que está embaixo
      const [cols, count] = [rows[0].length, rows.length];
      const inBox = (x, y) => Boolean(box) && x >= box[0] && y >= box[1] && x < box[0] + box[2] && y < box[1] + box[3];
      const has = (x, y) => { const ch = cellAt(rows, x, y); return ch !== '' && (ch !== EMPTY || inBox(x, y)); };
      const full = new Map();
      let shape = null;
      return {
        has,
        full(bx, by) { // o bloco inteiro
          const id = bx + ',' + by;
          if (!full.has(id)) {
            let all = true;
            for (let y = by; all && y < Math.min(count, by + BLOCK); y++) if (rows[y].slice(bx, bx + BLOCK).includes(EMPTY)) for (let x = bx; all && x < Math.min(cols, bx + BLOCK); x++) all = has(x, y);
            full.set(id, all);
          }
          return full.get(id);
        },
        get shape() { // { path: as casas, edge: o risco em volta delas }
          if (!shape) {
            const path = new Path2D();
            areaOf(areaFrom(has, cols, count)).rects.forEach((r) => path.rect(...r));
            shape = { path, edge: contour(has, 0, 0, cols, count) };
          }
          return shape;
        }
      };
    }
    return function stack(scene, floor, only) {
      const out = [];
      (only ? [floor] : stackOf(scene, floor.order)).forEach((f) => {
        const alpha = f.alpha || 1;
        const last = out[out.length - 1];
        if (last && last.order === f.order && last.alpha === 1 && alpha === 1 && !f.bg) { last.floors.push(f.id); last.parts.push(f.rows); } else out.push({ id: f.id, order: f.order, alpha, bg: f.bg ? f : null, floors: [f.id], parts: [f.rows] });
      });
      out.forEach((p) => {
        const old = kept.get(p.id);
        const box = p.bg ? bgBox(scene, p.bg) : null;
        const same = old && old.parts.length === p.parts.length && old.parts.every((r, i) => r === p.parts[i]);
        p.box = box;
        p.rows = same ? old.rows : overlay(p.parts);
        p.cover = same && String(old.box) === String(box) ? old.cover : coverOf(p.rows, box);
        kept.set(p.id, p);
      });
      if (kept.size > 60) kept.forEach((p, id) => { if (!out.includes(p)) kept.delete(id); });
      return out;
    };
  }

  // Maior casa, em pixels da tela, que cabe em fits. Tela densa anda de quarto em quarto de zoom, onde os quebrados não se notam;
  // nas outras vale qualquer tamanho, porque o pintor encolhe a cena por inteiro. Quase 1 vira 1, que é mais nítido e mais leve
  const fitSide = (fits, ratio) => (fits <= CELL ? fits : ratio >= 2 ? (Math.floor((fits / CELL) * 4) / 4) * CELL : fits < CELL * 1.15 ? CELL : fits);

  // Quanto da cor de um andar sobra quando se olha de n andares acima dele. Do terceiro em diante não escurece mais
  const seenFrom = (n) => Math.max(0.5, 0.76 ** n);

  /* Um pintor guarda o que é caro de refazer (ordem das peças, chão, grade e luzes). Peça e lista de peças nunca mudam por dentro:
     quem muda algo troca por outra, e é assim que o pintor sabe o que refazer.
     draw(ctx, cena, opções): view { x, y, s } em pixels; ratio da tela; floorId (a altura de quem olha é a desse andar);
     only (só esse andar, sem os de baixo); gm (vê o que está oculto); lift (itens fora do lugar enquanto são arrastados);
     plain (sem marcas); now (espera tudo ficar pronto); t (instante da animação; sem ele tudo fica parado).
     Devolve em quantos instantes o que está à vista muda, ou 0. */
  function createPainter(getImage, again) {
    const ground = createGround(again);
    const ripples = createRipples();
    const stack = createStack();
    let frames = 0;
    let lines = {};
    const gapsOf = new Map(); // casas com porta em cada desenho
    const fitsOf = new Map(); // como as peças de cada desenho se encaixam umas nas outras, na parede e no piso
    let sorted = {};
    const barriers = new Map(); // altura: o que barra a luz nela
    const glowing = new WeakMap(); // linhas de um andar: as casas que brilham sozinhas
    let marks = 0; // cada barreira, luz e desenho novo ganha um número: é por eles que se sabe se o mapa de luz ainda vale
    const mark = (thing) => { if (!thing.n) thing.n = ++marks; return thing.n; };
    let glow = ''; // o que está no mapa de luz agora
    const beams = new Map();
    const glowMap = document.createElement('canvas');
    const shade = document.createElement('canvas');
    const whole = document.createElement('canvas');
    const sheet = document.createElement('canvas');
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
      const frame = { n: ++frames, start: performance.now(), now: o.now };

      // Zoom quebrado numa tela comum: a cena é desenhada no zoom inteiro de cima e encolhida, para todo pixel da arte sair do mesmo tamanho
      const zoom = scale / CELL;
      const shrink = zoom > 1 && ratio < 2 && Math.abs(zoom - Math.round(zoom)) > 0.01;
      const side = shrink ? Math.ceil(zoom) * CELL : scale; // pixels por casa em que a cena é desenhada
      const [ox, oy] = shrink ? [-area.x0 * side, -area.y0 * side] : [x0, y0];
      const page = shrink ? whole.getContext('2d') : ctx;
      if (shrink) { whole.width = (area.x1 - area.x0) * side; whole.height = (area.y1 - area.y0) * side; }
      const place = (x, y) => [Math.round(ox + x * side), Math.round(oy + y * side)];
      const plate = (c, [x, y, w, hh], color) => { const [a, b] = place(x, y); const [d, e] = place(x + w, y + hh); c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = color; c.fillRect(a, b, d - a, e - b); };

      const passes = stack(scene, floor, o.only);
      passes.forEach((p, i) => {
        const above = passes.slice(i + 1).filter((q) => q.alpha === 1);
        p.hides = above.length ? (x, y) => above.some((q) => q.cover.has(x, y)) : null; // a casa está tapada por um andar de cima
        p.skip = above.length ? (x, y) => above.some((q) => q.cover.full(x, y)) : null;
      });
      if (!passes.length || (passes[0].box && String(passes[0].box) !== [0, 0, cols, rows].join())) plate(page, [0, 0, cols, rows], '#0b0e14');

      const hiddenLayers = new Set(scene.layers.filter((l) => l.hidden).map((l) => l.id));
      const secret = (it) => it.hidden || hiddenLayers.has(it.l);
      if (sorted.items !== scene.items || sorted.layers !== scene.layers) sorted = { items: scene.items, layers: scene.layers, lists: new Map() };
      const itemsOf = (p) => { // as peças de um desenho, na ordem, com as que estão sendo arrastadas já no lugar novo
        const id = p.floors.join();
        if (!sorted.lists.has(id)) sorted.lists.set(id, sortedItems(scene, p.floors));
        const list = sorted.lists.get(id);
        if (!o.lift || !o.lift.size) return list;
        const come = [...o.lift.values()].filter((it) => p.floors.includes(it.f) && !list.some((q) => q.id === it.id));
        return list.map((it) => o.lift.get(it.id) || it).filter((it) => p.floors.includes(it.f)).concat(come);
      };
      const near = (it) => { const b = boundsOf(it); return b.x < area.x1 + 2 && b.y < area.y1 + 2 && b.x + b.w > area.x0 - 2 && b.y + b.h > area.y0 - 2; };
      const buried = (p, it) => { // toda debaixo de um andar de cima
        if (!p.hides) return false;
        const b = boundsOf(it);
        for (let y = Math.floor(b.y); y < b.y + b.h; y++) for (let x = Math.floor(b.x); x < b.x + b.w; x++) if (!p.hides(x, y)) return false;
        return true;
      };
      const grid = scene.grid;
      const drawGrid = (c) => {
        const id = grid.type + cols + 'x' + rows;
        if (lines.key !== id) lines = { key: id, path: gridPath(grid.type, cols, rows) };
        c.save();
        c.beginPath(); c.rect(0, 0, cols, rows); c.clip();
        c.strokeStyle = rgba(grid.color, grid.alpha); c.lineWidth = 1 / scale;
        c.translate(0.5 / scale, 0.5 / scale);
        c.stroke(lines.path);
        c.restore();
      };

      let next = 0;
      const veil = (from, to) => { const a = 1 - seenFrom(floor.order - from) / seenFrom(floor.order - to); if (a > 0) plate(page, [0, 0, cols, rows], 'rgba(5, 8, 14, ' + a + ')'); }; // quanto mais embaixo, mais escuro
      passes.forEach((p, i) => {
        const c = p.alpha < 1 ? sheet.getContext('2d') : page;
        if (p.alpha < 1) { sheet.width = page.canvas.width; sheet.height = page.canvas.height; }
        if (i && p.order > passes[i - 1].order) {
          veil(passes[i - 1].order, p.order);
          page.setTransform(side, 0, 0, side, ox, oy); // sombra em volta de quem está mais alto, em degraus de pixel da arte
          page.save();
          page.beginPath(); page.rect(0, 0, cols, rows); page.clip();
          page.strokeStyle = 'rgba(3, 5, 10, 0.22)';
          page.lineJoin = 'miter'; page.lineCap = 'square';
          [4, 9, 15].forEach((w) => { page.lineWidth = w / CELL; page.stroke(p.cover.shape.edge); });
          page.restore();
        }
        p.items = itemsOf(p);
        p.visible = p.items.filter((it) => o.gm || (!secret(it) && it.k !== 'entry'));
        const gaps = [];
        p.items.forEach((it) => { if (it.k === 'door' && !looksWall(it, o.gm)) doorCells(it).forEach(([x, y]) => gaps.push(x + ',' + y)); });
        const key = gaps.join(' ');
        if (!gapsOf.has(p.id) || gapsOf.get(p.id).key !== key) gapsOf.set(p.id, { key, set: new Set(gaps) });
        const base = [p.items, p.rows, gapsOf.get(p.id).set, o.gm];
        if (!fitsOf.has(p.id) || fitsOf.get(p.id).base.some((q, n) => q !== base[n])) fitsOf.set(p.id, { base, map: art().fitAll(p.visible, { rows: p.rows, gaps: base[2], apart: secret }) });
        const fits = fitsOf.get(p.id).map;

        if (p.bg) {
          const [left, top] = place(p.box[0], p.box[1]);
          const [w, hh] = [Math.round(p.box[2] * side), Math.round(p.box[3] * side)];
          c.setTransform(1, 0, 0, 1, 0, 0);
          c.fillStyle = '#10161c'; c.fillRect(left, top, w, hh);
          const bg = getImage(p.bg.bg);
          if (bg) {
            const turn = p.bg.bgTurn || 0;
            const [bw, bh] = turn % 2 ? [hh, w] : [w, hh];
            c.imageSmoothingEnabled = true;
            c.setTransform(1, 0, 0, 1, left + w / 2, top + hh / 2);
            c.rotate((turn * Math.PI) / 2);
            if (p.bg.bgFlip) c.scale(-1, 1);
            c.drawImage(bg, -bw / 2, -bh / 2, bw, bh);
          }
        }
        c.setTransform(1, 0, 0, 1, 0, 0);
        ground.draw(c, { id: p.id, rows: p.rows, gaps: gapsOf.get(p.id).set, bare: Boolean(i || p.bg), stars: !i && scene.back === 'stars', skip: p.skip }, area, side, place, frame);

        c.setTransform(side, 0, 0, side, ox, oy);
        if (t !== undefined && ripples(c, p, area, t)) next = 2 - (t % 2);
        if (grid.show && !o.noGrid) {
          c.save();
          if (i) c.clip(p.cover.shape.path);
          drawGrid(c);
          c.restore();
        }
        p.visible.forEach((it) => {
          if (!near(it) || buried(p, it)) return;
          c.imageSmoothingEnabled = !(it.a || it.look) || scale < CELL;
          c.globalAlpha = secret(it) ? 0.45 : 1;
          drawItem(c, it, getImage, { gm: o.gm, wall: it.k === 'door' ? wallColor(p.rows, it) : '', t, fit: fits.get(it) });
          const rest = restOf(it, t);
          if (rest) next = Math.min(next || rest, rest);
        });
        c.globalAlpha = 1;
        if (p.alpha < 1) { page.setTransform(1, 0, 0, 1, 0, 0); page.globalAlpha = p.alpha; page.drawImage(sheet, 0, 0); page.globalAlpha = 1; }
      });
      if (passes.length && passes[passes.length - 1].order < floor.order) veil(passes[passes.length - 1].order, floor.order);
      ground.trim(side, frame);

      paintLight(page, scene, passes, area, side, place, o, t);
      if (shrink) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'medium';
        ctx.drawImage(whole, x0 + area.x0 * scale, y0 + area.y0 * scale, (area.x1 - area.x0) * scale, (area.y1 - area.y0) * scale);
      }

      ctx.setTransform(scale, 0, 0, scale, x0, y0);
      if (o.gm && !o.plain) passes.forEach((p) => { if (p.order === floor.order) p.visible.filter((it) => it.k === 'light').forEach((l) => {
        ctx.fillStyle = l.off ? '#3b4352' : l.color; ctx.strokeStyle = '#000000'; ctx.lineWidth = 1.5 * px;
        ctx.beginPath(); ctx.arc(l.x, l.y, 7 * px, 0, 7); ctx.fill(); ctx.stroke();
      }); });
      if (!o.plain) {
        passes.forEach((p) => p.visible.filter((it) => it.k === 'token' && near(it) && !(p.hides && p.hides(Math.floor(it.x), Math.floor(it.y)))).forEach((it) => { ctx.globalAlpha = secret(it) ? 0.5 : 1; drawTokenLabel(ctx, it, px); }));
        ctx.globalAlpha = 1;
      }
      return next;
    };

    function wallColor(rows, it) { // a moldura da porta acompanha a parede em que ela está
      const cell = doorCells(it)[0];
      const ch = cell ? cellAt(rows, cell[0], cell[1]) : '';
      return isWall(ch) && art().WALLS[ch] ? art().WALLS[ch].color : '';
    }
    function lampsOf(items, t) { // as luzes acesas entre estas peças
      const out = [];
      items.forEach((it) => {
        if (it.k === 'light') { if (!it.off) out.push({ id: it.id, x: it.x, y: it.y, r: it.r, c: it.color, p: it.power || 1 }); return; }
        const d = defOf(it);
        if (!d || !d.light || it.off) return;
        const [ax, ay] = d.light.at || [0, 0]; // de onde sai a luz, contando do meio da peça
        const q = ((it.rot || 0) * Math.PI) / 180;
        const fx = it.flip ? -ax : ax;
        out.push({ id: it.id, x: it.x + fx * Math.cos(q) - ay * Math.sin(q), y: it.y + fx * Math.sin(q) + ay * Math.cos(q), r: d.light.r * (d.grow ? Math.max(1, Math.sqrt((it.w * it.h) / (d.w * d.h))) : 1), c: d.light.c || d.tints[(it.tint || 0) % d.tints.length], p: d.light.p, beat: d.anim ? art().MOTION[d.anim].power[frameOf(it, t)] : 1 });
      });
      return out;
    }
    function poolsOf(rows) { // lava e Éter brilham sozinhos: uma mancha pequena a cada duas casas
      if (!glowing.has(rows)) {
        const list = [];
        rows.forEach((r, y) => { if (/[qs]/.test(r)) for (let x = 0; x < r.length; x++) if ((r[x] === 'q' || r[x] === 's') && ((x + y) % 2 === 0 || !/[qs]/.test(cellAt(rows, x - 1, y) + cellAt(rows, x + 1, y)))) list.push([x + 0.5, y + 0.5, r[x] === 'q' ? '#ff8a3a' : '#a06bff']); });
        glowing.set(rows, { list });
      }
      return glowing.get(rows);
    }

    // A luz de cada desenho para nas paredes da altura dele, e os andares de cima tapam a que vem de baixo
    function paintLight(ctx, scene, passes, area, scale, place, o, t) {
      const dark = o.gm && o.dimDark ? scene.dark * 0.65 : scene.dark;
      const inView = (x, y, r) => x + r > area.x0 && x - r < area.x1 && y + r > area.y0 && y - r < area.y1;
      const plan = passes.map((p) => {
        const lit = lampsOf(p.visible, t).filter((l) => inView(l.x, l.y, l.r));
        const glowed = poolsOf(p.rows);
        const pools = glowed.list.filter(([x, y]) => inView(x, y, 2) && !(p.hides && p.hides(Math.floor(x), Math.floor(y))));
        return { p, lit, pools, glowed };
      });
      if (!dark && plan.every((l) => !l.lit.length && !l.pools.length)) return;
      const q = scale >= CELL ? CELL : scale >= 8 ? 8 : 4; // resolução do mapa de luz, em pixels por casa
      const [w, hh] = [(area.x1 - area.x0) * q, (area.y1 - area.y0) * q];
      plan.forEach((l) => { l.beams = l.lit.length ? castAll(l.p.order, passes.filter((p) => p.order === l.p.order), l.lit) : []; });
      const from = plan.findIndex((l) => l.lit.length || l.pools.length); // andares que só tapam a luz de quem tem luz embaixo
      const now = [area.x0, area.y0, w, hh, q, dark].concat(plan.map((l, i) => [i > from && from >= 0 ? mark(l.p.cover) + '/' + l.p.alpha : '', l.pools.length ? mark(l.glowed) : 0].concat(l.beams.map((b, j) => b.n + '*' + (l.lit[j].beat || 1))).join(' '))).join('|');
      if (glow !== now) mixLight(plan, area, q, w, hh, dark);
      glow = now;
      const [a, b] = place(area.x0, area.y0);
      const [c, d] = place(area.x1, area.y1);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.imageSmoothingEnabled = scale < CELL;
      if (dark > 0) { // o escuro multiplica a cena: noite azulada, com as luzes por cima
        ctx.globalCompositeOperation = 'multiply';
        ctx.drawImage(shade, a, b, c - a, d - b);
      }
      ctx.globalCompositeOperation = 'lighter'; // e um véu de cor em volta de cada luz
      ctx.globalAlpha = dark > 0 ? 0.16 : 0.22;
      ctx.drawImage(glowMap, a, b, c - a, d - b);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    // O desenho de cada luz, já cortado pelas paredes. Só refaz a luz que mudou ou que teve algo mudado em volta
    function castAll(order, same, lit) { // same: os desenhos desta altura
      const list = [].concat(...same.map((p) => p.items.filter((it) => it.k === 'door' || it.k === 'wall' || blocksLight(it))));
      let barrier = barriers.get(order);
      if (!barrier || barrier.parts.length !== same.length || same.some((p, i) => p.rows !== barrier.parts[i]) || barrier.list.length !== list.length || list.some((it, i) => it !== barrier.list[i])) {
        barrier = { parts: same.map((p) => p.rows), list, n: ++marks, walls: blockersOf({ rows: same.length > 1 ? overlay(same.map((p) => p.rows)) : same[0].rows }, list) };
        barriers.set(order, barrier);
      }
      const { walls } = barrier;
      const got = lit.map((l) => {
        const key = [order, l.x, l.y, l.r, l.c, l.p].join('|');
        const old = beams.get(l.id);
        if (old && old.key === key && old.seen === barrier.n) return old;
        const [x1, y1, x2, y2] = [Math.floor(l.x - l.r) - 1, Math.floor(l.y - l.r) - 1, Math.ceil(l.x + l.r) + 1, Math.ceil(l.y + l.r) + 1];
        const sign = walls.sign(x1, y1, x2, y2);
        if (old && old.key === key && old.sign === sign) { old.seen = barrier.n; return old; }
        const base = halo(l.r, l.c, l.p);
        const cv = old ? old.cv : document.createElement('canvas');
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
        const b = { key, sign, seen: barrier.n, cv, n: ++marks, used: frames };
        beams.set(l.id, b);
        return b;
      });
      got.forEach((b) => { b.used = frames; });
      if (beams.size > 400) beams.forEach((b, id) => { if (b.used < frames - 1) beams.delete(id); });
      return got;
    }
    // Soma as luzes no mapa de luz (glowMap), de baixo para cima, e, com o mapa escuro, monta a sombra que cobre a cena (shade)
    function mixLight(plan, area, q, w, hh, dark) {
      [glowMap, shade].forEach((cv) => { if (cv.width !== w || cv.height !== hh) { cv.width = w; cv.height = hh; } });
      const g = glowMap.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'source-over';
      g.clearRect(0, 0, w, hh);
      g.imageSmoothingEnabled = q < CELL;
      const stamp = (cv, x, y) => { const R = cv.width / CELL / 2; g.drawImage(cv, Math.round((x - R - area.x0) * q), Math.round((y - R - area.y0) * q), R * 2 * q, R * 2 * q); };
      let any = false;
      plan.forEach((l) => {
        if (any) {
          g.globalCompositeOperation = 'destination-out';
          g.globalAlpha = l.p.alpha;
          g.setTransform(q, 0, 0, q, -area.x0 * q, -area.y0 * q);
          g.fill(l.p.cover.shape.path);
          g.setTransform(1, 0, 0, 1, 0, 0);
        }
        any = any || Boolean(l.lit.length || l.pools.length);
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = 1;
        l.pools.forEach(([x, y, c]) => stamp(halo(2, c, 0.42), x, y));
        l.lit.forEach((k, i) => { g.globalAlpha = k.beat || 1; stamp(l.beams[i].cv, k.x, k.y); }); // a luz pisca junto com o desenho
      });
      g.globalAlpha = 1;
      if (!(dark > 0)) return;
      const s = shade.getContext('2d');
      s.globalCompositeOperation = 'source-over';
      s.fillStyle = 'rgb(' + [0.07, 0.09, 0.17].map((t) => Math.round(255 * (1 - dark * (1 - t)))).join(',') + ')';
      s.fillRect(0, 0, w, hh);
      s.globalCompositeOperation = 'lighter';
      s.drawImage(glowMap, 0, 0);
    }
  }

  // Imagem do mapa inteiro visto da altura de um andar, sem marcas de edição (miniatura, prévia e "Baixar imagem"). s: pixels por casa
  function snapshot(scene, floorId, s, getImage, opts) {
    const floor = scene.floors.find((f) => f.id === floorId) || scene.floors[0];
    const { cols, rows } = sizeOf(floor);
    const o = opts || {};
    const cv = o.target || document.createElement('canvas');
    cv.width = Math.round(cols * s);
    cv.height = Math.round(rows * s);
    createPainter(getImage)(cv.getContext('2d'), scene, { view: { x: 0, y: 0, s }, floorId: floor.id, plain: true, now: true, noGrid: o.noGrid, only: o.only });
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
    EMPTY, MIN_SIDE, MAX_SIDE, MAX_FLOORS, LIMITS,
    clamp, isFloor, isWall, defOf, emptyRows, sizeOf, cellAt, fillRect, strokeRect, paintLine, outsideOf, wallAround, unwall, flood, dress, upgrade, fromEmoji,
    looksWall, tokenRadius, turns, figureOf, facing, spanOf, boundsOf, hits, lineFrom, bandOf, sortedItems, structureFrom, doorCells, pieceItem, turnItems, turnPart, turnScene, alignStairs, reframe, contentBox,
    autoName, areaOf, areaFrom, shiftArea, contour, buildingAt, overlay, ground, heights, groupOf, inScope, isHidden, covers, bgBox, stackOf, floorAt, landing, shellOf, within, footprint, raise, tidy, slimFloor,
    fitSide, slimItem, fullItem, packScene, openScene, snap, imageCache, createPainter, snapshot, drawItem, readVtt, rollDice
  };
})();
