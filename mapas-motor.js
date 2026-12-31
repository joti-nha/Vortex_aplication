/* =====================================================================
   VORTEX | mapas-motor.js
   Motor da aba Mapas: casas, conversão dos mapas antigos, geometria dos itens,
   luz e desenho da cena num <canvas>. Não mexe na tela nem no banco
   (mapas.js) e não tem arte: pisos, paredes e peças estão em mapas-arte.js.

   Tudo é medido em casas. Uma cena é:
     { v: 2, name, dark, back, grid, layers: [], floors: [], groups: [], blocks: [], items: [] }     grid: seção 8
   Andar: { id, name, order, rows: ['AAaaA', ...], g, hidden, locked, alpha, bg, bgAt, bgTurn, bgFlip, ox, oy }
     uma letra por casa: minúscula é piso, maiúscula é parede, ponto é vazio. Os feitos no Editor de sprites têm letras próprias (mapas-sprites.js).
     order é a altura (0 é o Térreo) e g, a estrutura a que ele pertence: veja a seção 4.
     bg é a imagem de fundo, com o lugar (bgAt) e o giro dela. ox e oy, iguais em todos os andares, dizem onde fica o canto das
     linhas, contando do canto do mapa original.
   Item:  { id, k, f: andar, l: camada, z, x, y, ... }   x e y são o centro
     k: 'obj' | 'door' | 'wall' (parede traçada) | 'token' | 'light' | 'area' | 'line' | 'rect' | 'circle' | 'entry'
     Uma área (area) marca casas inteiras: x e y são o canto dela, e cells, os retângulos a contar dali. t diz o que ela faz (mapas-areas.js)
     a: qual peça do acervo (obj e door) · look: qual boneco do acervo (token), com dye, as cores dele. rot diz para onde ele olha: 0 é para baixo
     art: em vez de a, look ou mat, um desenho feito no Editor de sprites, que vai inteiro dentro do item (obj, token e wall)
     loose: a peça não encaixa na grade, mesmo com o movimento livre desligado. Uma porta assim fica em qualquer lugar, com ou sem parede
   Índice: 1 Casas · 2 Mapas antigos · 3 Itens · 4 Andares e estruturas · 5 Girar, espelhar e medir · 6 Blocos · 7 Guardar
           8 Grade · 9 Imagens · 10 Luz · 11 Desenho da cena · 12 Dungeondraft · 13 Dados
   ===================================================================== */
(function () {
  'use strict';

  /* ---------- 1. CASAS ---------- */
  const EMPTY = '.';
  const MIN_SIDE = 5;
  const MAX_SIDE = 200; // de um mapa novo
  /* No editor não há borda: o mapa fica num espaço de SPACE casas por lado, com o canto dele em HOME, e sobram mais de mil casas
     livres para cada lado. HOME é múltiplo de 48, para a textura dos pisos cair igual dentro e fora do editor */
  const SPACE = 2560;
  const HOME = 1152;
  const MAX_FLOORS = 40; // somando os das estruturas
  const LIMITS = { piece: 1000, light: 60, area: 60, token: 200 }; // peças, luzes e áreas por andar, tokens por mapa
  const CELL = 16; // pixels de arte por casa
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const isFloor = (c) => (c >= 'a' && c <= 'z') || (c >= '\ue000' && c <= '\uefff');
  const isWall = (c) => (c >= 'A' && c <= 'Z') || (c >= '\uf000' && c <= '\uf7ff');
  const art = () => window.VORTEX_MAPAS_ARTE;
  const alt = () => window.VORTEX_MAPAS_ALTURA;
  const ownOf = (k, it) => (it.k === k && it.art && it.art.px && art() ? art().own.defOf(k, it.art) : null);
  const defOf = (it) => (it.a && art() ? (it.k === 'door' ? art().DOORS : art().PIECES)[it.a] : ownOf('obj', it)) || null;
  /* O token de uma ficha tem a aparência que ela diz, e não a que está guardada nele: looks tem a de cada ficha que este aparelho já viu, e quem
     preenche é o mapas-fichas.js. worn(token) é ele com essa aparência; o resto volta como veio */
  const looks = new Map();
  const dressed = new WeakMap(); // token: { look, as }
  function worn(it) {
    const look = it.k === 'token' && it.char ? looks.get(it.char) : null;
    if (!look) return it;
    const old = dressed.get(it);
    if (old && old.look === look) return old.as;
    const as = Object.assign({}, it, look);
    dressed.set(it, { look, as }).set(as, { look, as });
    return as;
  }
  const figureOf = (raw) => { const it = worn(raw); return (it.look && art() ? art().FIGURES[it.look] : ownOf('token', it)) || null; };
  const wallOf = (it) => ownOf('wall', it) || art().WALLS[it.mat]; // o material de uma parede traçada
  const isSprite = (raw) => { const it = worn(raw); return Boolean(it.a || it.look || it.art); }; // pixel art: cada pixel continua quadrado

  // A linha vazia de cada largura é sempre o mesmo texto: um andar quase vazio não pesa, e comparar com ela é de graça
  const blanks = new Map();
  const blankOf = (cols) => { if (!blanks.has(cols)) blanks.set(cols, EMPTY.repeat(cols)); return blanks.get(cols); };
  const emptyRows = (cols, rows) => Array.from({ length: rows }, () => blankOf(cols));
  const sizeOf = (floor) => ({ cols: floor.rows[0].length, rows: floor.rows.length });
  const SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const cellAt = (rows, x, y) => (y >= 0 && y < rows.length && x >= 0 && x < rows[0].length ? rows[y][x] : '');
  // O pedaço das linhas que tem desenho: { x0, y0, x1, y1 } (x1 e y1 ficam de fora), ou null se está tudo vazio
  const drawn = new WeakMap();
  function paintedIn(rows) {
    if (drawn.has(rows)) return drawn.get(rows);
    const blank = blankOf(rows[0].length);
    let b = null;
    rows.forEach((line, y) => {
      if (line === blank) return;
      const [left, right] = b ? [b.x0, b.x1] : [line.length, 0]; // só interessa o que passa do que já se achou
      let x0 = 0;
      let x1 = line.length;
      while (x0 < left && line[x0] === EMPTY) x0++;
      while (x1 > right && line[x1 - 1] === EMPTY) x1--;
      b = { x0, y0: b ? b.y0 : y, x1, y1: y + 1 };
    });
    drawn.set(rows, b);
    return b;
  }
  // Casas com chão ou parede
  function filled(rows) {
    const b = paintedIn(rows);
    let n = 0;
    for (let y = b ? b.y0 : 0; b && y < b.y1; y++) for (let x = b.x0; x < b.x1; x++) if (rows[y][x] !== EMPTY) n++;
    return n;
  }
  const sameRows = (a, b) => a === b || (a.length === b.length && a.every((line, y) => line === b[y]));
  // Rascunho em que se muda casa a casa: só as linhas tocadas são desmontadas
  function draftOf(rows) {
    const lines = new Map();
    return {
      at: (x, y) => (lines.has(y) ? lines.get(y)[x] || '' : cellAt(rows, x, y)),
      put(x, y, c) { if (!lines.has(y)) lines.set(y, rows[y].split('')); lines.get(y)[x] = c; },
      rows: () => (lines.size ? rows.map((line, y) => (lines.has(y) ? lines.get(y).join('') : line)) : rows)
    };
  }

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
  /* O lado de fora, em que cabe parede: o vazio e todo piso que chega à borda de um bloco sem trocar de material. frames são os
     blocos, [{ x, y, w, h }]; sem eles, a borda é a das linhas. Devolve o teste */
  function outsideOf(rows, frames) {
    const b = paintedIn(rows);
    if (!b) return () => true;
    const w = b.x1 - b.x0;
    const out = new Uint8Array(w * (b.y1 - b.y0));
    const at = (x, y) => (x >= b.x0 && y >= b.y0 && x < b.x1 && y < b.y1 ? (y - b.y0) * w + x - b.x0 : -1);
    const todo = [];
    const visit = (x, y, ch) => { const i = at(x, y); if (i >= 0 && !out[i] && isFloor(rows[y][x]) && (!ch || rows[y][x] === ch)) { out[i] = 1; todo.push([x, y]); } };
    (frames || [{ x: 0, y: 0, w: rows[0].length, h: rows.length }]).forEach((f) => {
      for (let x = f.x; x < f.x + f.w; x++) { visit(x, f.y); visit(x, f.y + f.h - 1); }
      for (let y = f.y; y < f.y + f.h; y++) { visit(f.x, y); visit(f.x + f.w - 1, y); }
    });
    while (todo.length) { const [x, y] = todo.pop(); SIDES.forEach(([dx, dy]) => visit(x + dx, y + dy, rows[y][x])); }
    return (x, y) => cellAt(rows, x, y) === EMPTY || Boolean(out[at(x, y)]);
  }
  /* Parede em volta: o que é lado de fora e encosta no piso recém-pintado vira parede. Outro cômodo continua aberto, para
     um corredor poder entrar nele. before é como estava antes, e outside, o outsideOf dele.
     has(x, y): a casa existe neste andar. Onde a de fora não existe, a parede fica na própria casa pintada */
  function wallAround(before, rows, wall, outside, has) {
    const q = changedArea(before, rows);
    if (!q) return rows;
    const made = draftOf(rows);
    for (let y = q.y0; y < q.y1; y++) for (let x = q.x0; x < q.x1; x++) {
      const ch = rows[y][x];
      if (ch === before[y][x] || !isFloor(ch)) continue;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const [a, b] = [x + dx, y + dy];
        if (has && !has(a, b)) made.put(x, y, wall); else if (cellAt(rows, a, b) && rows[b][a] !== ch && outside(a, b)) made.put(a, b, wall);
      }
    }
    return made.rows();
  }
  // Parede apagada: em cada casa que mudou, a parede dá lugar ao piso mais comum em volta. O resto fica como estava
  function unwall(before, rows) {
    const q = changedArea(before, rows);
    if (!q) return before;
    const made = draftOf(before);
    for (let y = q.y0; y < q.y1; y++) for (let x = q.x0; x < q.x1; x++) {
      if (rows[y][x] === before[y][x] || !isWall(before[y][x])) continue;
      const near = {};
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const ch = made.at(x + dx, y + dy); if (isFloor(ch)) near[ch] = (near[ch] || 0) + 1; }
      made.put(x, y, Object.keys(near).sort((a, b) => near[b] - near[a])[0] || EMPTY);
    }
    return made.rows();
  }
  // Balde: troca a letra da área ligada a partir de uma casa. can(x, y): a tinta pode passar por ali
  function flood(rows, x, y, c, can) {
    const from = cellAt(rows, x, y);
    if (!from || from === c || (can && !can(x, y))) return rows;
    const made = draftOf(rows);
    const todo = [[x, y]];
    made.put(x, y, c);
    while (todo.length) {
      const [a, b] = todo.pop();
      SIDES.forEach(([dx, dy]) => { const [p, q] = [a + dx, b + dy]; if (made.at(p, q) === from && (!can || can(p, q))) { made.put(p, q, c); todo.push([p, q]); } });
    }
    return made.rows();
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
  // Quantas casas há de um ponto ou token até outro, contando como se anda: a do lado é 1, e um token grande conta da beirada
  function cellsBetween(a, b, grid) {
    if (isHex(grid)) return Math.round(Math.hypot(b.x - a.x, b.y - a.y));
    const [p, q] = [a, b].map((it) => (it.k === 'token' ? { x: it.x, y: it.y, r: (it.size || 1) / 2 } : { x: Math.floor(it.x) + 0.5, y: Math.floor(it.y) + 0.5, r: 0.5 }));
    const [far, near] = [p.x - q.x, p.y - q.y].map((d) => Math.max(0, Math.abs(d) - p.r - q.r + 1)).sort((m, n) => n - m);
    if (!grid.diag || far <= 1) return Math.round(far); // quem está ao lado, mesmo na diagonal, está a 1 casa
    return grid.diag === 'line' ? Math.round(Math.hypot(far, near)) : grid.diag === 'sum' ? Math.round(far + near) : Math.round(far) + Math.floor(Math.round(near) / 2);
  }
  // Quanto custa um passo para uma casa vizinha, e o total de um caminho, em casas. Contando 1 e 2, a meia casa que sobra de uma diagonal cai
  const paceOf = (grid, dx, dy) => (isHex(grid) || grid.diag === 'line' ? Math.hypot(dx, dy) : !(dx && dy) ? 1 : { alt: 1.5, sum: 2 }[grid.diag] || 1);
  const wholeWay = (grid, cells) => (isHex(grid) || grid.diag === 'line' ? Math.round(cells) : grid.diag === 'alt' && Math.abs((cells % 1) - 0.5) < 0.01 ? Math.floor(cells) : cells);
  const turns = (raw) => { const it = worn(raw); return it.k !== 'token' || Boolean(it.look || it.art || (it.bare && it.img)); }; // boneco e imagem sem moldura giram; retrato, não
  // Para onde um boneco olha depois de andar (dx, dy): uma de oito direções
  const facing = (dx, dy) => (Math.round(Math.atan2(-dx, dy) / (Math.PI / 4)) * 45 + 360) % 360;
  const lying = (it) => Math.round((it.rot || 0) / 90) % 2 !== 0; // virado de lado: largura e altura trocam
  // Quanto o item ocupa na grade, já girado
  const spanOf = (it) => (it.k === 'token' ? [it.size || 1, it.size || 1] : it.w ? (lying(it) ? [it.h, it.w] : [it.w, it.h]) : [1, 1]);
  // scale diz quantas vezes o desenho de uma peça foi ampliado: w e h são o tamanho dela no mapa, e aqui sai o tamanho em que ela é desenhada
  const drawnOf = (it) => [it.w, it.h].map((v) => Math.round((v / (it.scale || 1)) * CELL) / CELL);
  // Caixa em volta do item: { x, y, w, h } com x e y no canto
  function boundsOf(it) {
    if (it.k === 'token') { const r = tokenRadius(it); return { x: it.x - r, y: it.y - r, w: r * 2, h: r * 2 }; }
    if (it.k === 'light' || it.k === 'entry') return { x: it.x - 0.4, y: it.y - 0.4, w: 0.8, h: 0.8 };
    if (it.k === 'circle') return { x: it.x - it.r, y: it.y - it.r, w: it.r * 2, h: it.r * 2 };
    if (it.k === 'area') return cellsOf(it).box || { x: it.x, y: it.y, w: 0, h: 0 };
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
  /* A mesma peça dx, dy casas adiante. A cópia fica guardada: quem pede de novo recebe a mesma, e o pintor sabe que nada mudou.
     Quatro casas decimais, para ir e voltar sem sobra de conta */
  const slid = new WeakMap();
  const exact = (v) => Math.round(v * 1e4) / 1e4;
  function slide(it, dx, dy) {
    if (!dx && !dy) return it;
    const key = dx + ',' + dy;
    if (!slid.has(it) || slid.get(it).key !== key) slid.set(it, { key, it: Object.assign({}, it, { x: exact(it.x + dx), y: exact(it.y + dy) }, linked(it, ([x, y, w, h]) => [x + dx, y + dy, w, h])) });
    return slid.get(it).it;
  }
  // O destino de uma passagem (to) e a parte que uma área abre (open) são lugares do mapa: mudam quando ele muda. box diz para onde vai um retângulo
  function linked(it, box) {
    const point = it.to && it.to.f && box([it.to.x, it.to.y, 0, 0]);
    return Object.assign({}, point && { to: Object.assign({}, it.to, { x: exact(point[0]), y: exact(point[1]) }) }, it.k === 'area' && it.open && { open: areaOf(it.open).rects.map((r) => box(r).join(',')).join(';') });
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
    if (it.k === 'area') { const [a, b] = heartOf(it); return Math.hypot(x - a, y - b) <= 0.45 + slack; } // pela marca: o resto dela não pode segurar quem arrasta o mapa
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
  // A camada em que uma peça entra sozinha, pelo tipo dela. Elas estão na mesma ordem dos níveis: separar um mapa antigo por tipo não muda o desenho
  const homeLayer = (it) => (it.k === 'token' ? 'tokens' : ['chao', 'portas', 'cena'][bandOf(it)]);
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
      items: items.map((it) => { const o = Object.assign({}, it, { x: it.x - cx, y: it.y - cy }); ['id', 'f', 'l', 'hidden', 'pin', 'on', 'ride', 'fired', 'shut', 'saw', 'told', 'walk'].forEach((k) => delete o[k]); return o; })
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
  const blocksLight = (it) => { const d = defOf(it); return it.k === 'door' ? Boolean(d && d.wall && it.state !== 'open' && it.state !== 'broken') && shades(!d.see && it.a !== 'cela', it.rule) : it.k === 'obj' && alt().isTall(it); };
  const shades = (usual, rule) => Boolean(rule && rule.light !== undefined ? rule.light : usual && !(rule && alt().lets(rule))); // uma parede com regra própria barra a luz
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
  // Contorno das casas em que has(x, y) é verdade, dentro da caixa dada. Faixas iguais em linhas seguidas viram um retângulo só
  function areaFrom(has, x0, y0, x1, y1) {
    const out = [];
    let open = new Map(); // "x,largura": retângulo que ainda pode descer
    for (let y = y0; y < y1; y++) {
      const now = new Map();
      for (let x = x0; x < x1; x++) {
        if (!has(x, y)) continue;
        const from = x;
        while (x + 1 < x1 && has(x + 1, y)) x++;
        const r = open.get(from + ',' + x) || [from, y, x + 1 - from, 0];
        if (!r[3]) out.push(r);
        r[3]++;
        now.set(from + ',' + x, r);
      }
      open = now;
    }
    return out.map((r) => r.join(',')).join(';');
  }
  // As casas de uma área no mapa: { rects, cells, box, has(x, y) }. E de volta: { x, y, cells } a partir de um contorno, ou null se ele está vazio
  const placed = new WeakMap();
  function cellsOf(it) {
    if (!placed.has(it)) placed.set(it, areaOf(shiftArea(it.cells || '', Math.round(it.x), Math.round(it.y))));
    return placed.get(it);
  }
  function cellsFrom(text) {
    const { box } = areaOf(text);
    return box ? { x: box.x, y: box.y, cells: shiftArea(text, -box.x, -box.y) } : null;
  }
  // Onde fica a marca de uma área: no meio dela ou, se ali há um buraco, no meio do maior pedaço. [x, y]
  function heartOf(it) {
    const { box, rects, has } = cellsOf(it);
    if (!box) return [it.x, it.y];
    const [x, y] = [box.x + box.w / 2, box.y + box.h / 2];
    if (has(Math.floor(x), Math.floor(y))) return [x, y];
    const [a, b, w, h] = rects.reduce((p, q) => (q[2] * q[3] > p[2] * p[3] ? q : p));
    return [a + w / 2, b + h / 2];
  }
  // Leva um contorno dx e dy casas para o lado. Com cols e count, o que passar dessa moldura sai
  const shiftArea = (text, dx, dy, cols, count) => areaOf(text).rects.map(([x, y, w, hh]) => {
    if (!cols) return [x + dx, y + dy, w, hh];
    const [a, b] = [Math.max(0, x + dx), Math.max(0, y + dy)];
    return [a, b, Math.min(cols, x + dx + w) - a, Math.min(count, y + dy + hh) - b];
  }).filter((r) => r[2] > 0 && r[3] > 0).map((r) => r.join(',')).join(';');
  // Um contorno sem as casas da caixa { x, y, w, h }
  const areaOutside = (text, q) => areaOf(text).rects.flatMap(([x, y, w, hh]) => {
    const [a, b] = [Math.max(x, q.x), Math.max(y, q.y)];
    const [c, d] = [Math.min(x + w, q.x + q.w), Math.min(y + hh, q.y + q.h)];
    if (c <= a || d <= b) return [[x, y, w, hh]];
    return [[x, y, w, b - y], [x, d, w, y + hh - d], [x, b, a - x, d - b], [c, b, x + w - c, d - b]].filter((r) => r[2] > 0 && r[3] > 0);
  }).map((r) => r.join(',')).join(';');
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
     box, { x, y, w, h }, é onde procurar; sem ela, em tudo o que tem desenho. Devolve o contorno, ou '' se a casa está ao ar livre */
  function buildingAt(rows, x, y, room, box) {
    const q = box ? { x0: box.x, y0: box.y, x1: box.x + box.w, y1: box.y + box.h } : paintedIn(rows);
    if (!q || x < q.x0 || y < q.y0 || x >= q.x1 || y >= q.y1) return '';
    const [left, top] = [q.x0 - 1, q.y0 - 1]; // uma casa de folga em volta: por ela se chega ao lado de fora
    const [w, hh] = [q.x1 - q.x0 + 2, q.y1 - q.y0 + 2];
    const solid = new Uint8Array(w * hh);
    for (let b = q.y0; b < q.y1; b++) for (let a = q.x0; a < q.x1; a++) if (isWall(cellAt(rows, a, b))) solid[(b - top) * w + a - left] = 1;
    const wall = (i) => solid[i] === 1;
    const num = (a, b) => (b - top) * w + a - left; // o número da casa a, b do mapa
    const outline = (test) => areaFrom((a, b) => test(num(a, b)), q.x0, q.y0, q.x1, q.y1);
    const at = num(x, y);
    let near = new Set(wall(at) ? [at] : []);
    let loose = false;
    if (!wall(at)) {
      const inner = reach(w, hh, [at], (i) => !wall(i), false, (j) => near.add(j));
      if (!inner.open && room) return outline((i) => Boolean(inner.seen[i]) || near.has(i));
      if (inner.open) {
        const hit = SIDES.map(([dx, dy]) => { let [a, b] = [x, y]; while (a >= q.x0 && b >= q.y0 && a < q.x1 && b < q.y1 && !wall(num(a, b))) { a += dx; b += dy; } return a >= q.x0 && b >= q.y0 && a < q.x1 && b < q.y1 ? num(a, b) : -1; });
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
    const outer = reach(w, hh, borderOf(w, hh), (i) => !walls[i], false).seen; // o que se alcança de fora sem passar por essas paredes
    return outer[at] ? '' : outline((i) => !outer[i]);
  }

  // Junta as linhas de vários andares, do de baixo para o de cima: casa vazia deixa ver a de baixo
  const overlay = (parts) => parts.reduce((under, over) => {
    const b = paintedIn(over);
    if (!b) return under;
    const blank = blankOf(under[0].length);
    return under.map((line, y) => {
      if (over[y] === blank) return line;
      if (line === blank) return over[y];
      let out = line.slice(0, b.x0);
      for (let x = b.x0; x < b.x1; x++) out += over[y][x] === EMPTY ? line[x] : over[y][x];
      return out + line.slice(b.x1);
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
  // Onde fica a imagem de fundo do andar: [x, y, largura, altura]. Sem lugar escolhido, ela enche o contorno da estrutura ou o bloco do mapa original
  function bgBox(scene, f) {
    if (f.bgAt) return f.bgAt;
    const g = groupOf(scene, f);
    const b = (g && areaOf(g.area).box) || (scene.blocks || [])[0];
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
     token (loose) fica no chão que aparece, e passa pelos buracos. Onde não há andar nesta altura, vale o primeiro que aparece embaixo,
     até o Térreo. null: fora do contorno, num subsolo */
  function landing(scene, x, y, order, loose) {
    const gap = (f) => Boolean(loose && f) && alt().gapAt(scene, f, x, y);
    const seen = stackOf(scene, order).reverse().find((f) => covers(scene, f, x, y) && !gap(f));
    if (loose && seen) return seen;
    const own = floorAt(scene, x, y, order);
    if (own && !gap(own)) return own;
    const last = seen || (order < 0 ? own : ground(scene));
    return gap(last) ? landing(scene, x, y, last.order - 1, loose) : last;
  }
  /* Andar novo de uma estrutura, a partir do vizinho: as paredes de fora e um chão só, com as janelas e as escadas nos mesmos lugares.
     O que está ao ar livre dentro do contorno fica vazio. Devolve { rows, items } */
  function shellOf(rows, items, area, up) {
    const empty = emptyRows(rows[0].length, rows.length);
    const [a, p] = [area.box, paintedIn(rows)]; // só onde o contorno e o desenho se encontram
    const b = a && p && { x: Math.max(a.x, p.x0), y: Math.max(a.y, p.y0), w: Math.min(a.x + a.w, p.x1) - Math.max(a.x, p.x0), h: Math.min(a.y + a.h, p.y1) - Math.max(a.y, p.y0) };
    if (!b || b.w < 1 || b.h < 1) return { rows: empty, items: [] };
    const out = draftOf(empty);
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
      out.put(x + b.x - 1, y + b.y - 1, isWall(at(x, y)) && edge ? at(x, y) : main);
    }
    const made = out.rows();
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
    const q = changedArea(before, rows);
    if (!q) return rows;
    return rows.map((line, y) => {
      if (line === before[y]) return line;
      let out = line.slice(0, q.x0);
      for (let x = q.x0; x < q.x1; x++) out += line[x] === before[y][x] || keep(x, y) ? line[x] : before[y][x];
      return out + line.slice(q.x1);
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
    return areaFrom((x, y) => has(x, y) || below.some((q) => q.has(x, y)), 0, 0, w, hh);
  }
  // Muda a altura de um andar. O nome dado pelo site acompanha; o que a pessoa escolheu fica
  const raise = (f, order) => (f.order === order ? f : Object.assign({}, f, { order, from: undefined, name: f.name === autoName(f.order) ? autoName(order) : f.name })); // from é de onde ele começava no outro lugar

  /* Põe em ordem o que foi guardado: todos os andares na mesma moldura, a dos que valem para o mapa inteiro, e as alturas destes sem
     falha, com um Térreo. Andar guardado só no pedaço que tem desenho traz em cut onde ele começa, contando do canto da moldura, como
     os itens dele; o do mapa inteiro traz ali também a medida dela, [x, y, colunas, linhas]. Mapa de antes podia ter cada andar com
     uma medida e um deslocamento.
     Com wide, o mapa já sai no espaço de trabalho do editor, com a lista de blocos. wide pode dizer onde pôr o canto da moldura, [x, y].
     Devolve { scene, moved, changed, at, frame }: moved diz quanto andaram dentro da moldura os itens de cada andar que mudou,
     { id do andar: [dx, dy] }; changed, se o que está guardado é diferente do que foi aberto; at, onde ficou o canto da moldura; e
     frame, a medida dela */
  const framed = new WeakMap(); // linhas guardadas: as mesmas já no lugar
  function tidy(scene, wide) {
    const groups = new Set((scene.groups || []).map((g) => g.id));
    const own = (f) => Boolean(f.g) && groups.has(f.g);
    const whole = scene.floors.some((f) => !own(f)) ? scene.floors.filter((f) => !own(f)) : scene.floors;
    const from = ['ox', 'oy'].map((k) => Math.min(...whole.map((f) => f[k] || 0)));
    const startOf = (f) => f.cut || (own(f) ? [0, 0] : [(f.ox || 0) - from[0], (f.oy || 0) - from[1]]);
    const sideOf = (f, i) => (i ? f.rows.length : f.rows[0].length);
    const full = whole.filter((f) => !f.cut || f.cut[2]); // os que dizem a medida dela
    const frame = [0, 1].map((i) => clamp(Math.max(...(full.length ? full : whole).map((f) => (f.cut && f.cut[i + 2]) || startOf(f)[i] + sideOf(f, i))), 1, SPACE));
    const at = [0, 1].map((i) => (wide ? clamp(wide[i] === undefined ? HOME + from[i] : wide[i], 0, SPACE - Math.max(MAX_SIDE, frame[i])) : 0));
    const [cols, count] = wide ? [SPACE, SPACE] : frame;
    const [ox, oy] = [from[0] - at[0], from[1] - at[1]];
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
      const start = startOf(f);
      const [dx, dy] = [start[0] + at[0], start[1] + at[1]];
      const same = !dx && !dy && sideOf(f, 0) === cols && sideOf(f, 1) === count;
      const place = list.indexOf(f);
      let now = place < 0 ? f : raise(f, place - list.indexOf(entry));
      if (f.g && !own(f)) { now = Object.assign({}, now); delete now.g; } // a estrutura dele não existe mais
      if (now !== f) changed = true;
      const loose = !f.cut && !own(f) && (start[0] || start[1] || sideOf(f, 0) !== frame[0] || sideOf(f, 1) !== frame[1]); // tem uma medida só dele
      if (loose) { changed = true; moved[f.id] = start; }
      if (same && !f.cut && (f.ox || 0) === ox && (f.oy || 0) === oy) return now;
      const o = Object.assign({}, now, { rows: same ? f.rows : fit(f.rows, dx, dy), ox, oy });
      delete o.cut;
      const [mx, my] = loose ? [dx, dy] : at;
      if (f.bg && f.bgAt) o.bgAt = [f.bgAt[0] + mx, f.bgAt[1] + my, f.bgAt[2], f.bgAt[3]];
      else if (f.bg && loose) o.bgAt = [dx, dy, sideOf(f, 0), sideOf(f, 1)];
      return o;
    });
    if (!wide && floors.every((f, i) => f === scene.floors[i])) return { scene, moved, changed, at, frame };
    const items = scene.items.map((it) => { const m = moved[it.f] || [0, 0]; return slide(it, m[0] + at[0], m[1] + at[1]); });
    const out = Object.assign({}, scene, { floors: floors.sort((a, b) => a.order - b.order), items });
    if (wide) {
      const stored = scene.blocks && scene.blocks.length ? scene.blocks : [{ id: 'mapa', name: '', x: 0, y: 0, w: frame[0], h: frame[1] }];
      out.blocks = stored.map((b) => Object.assign({}, b, { x: b.x + at[0], y: b.y + at[1] }));
      out.groups = scene.groups.map((g) => Object.assign({}, g, { area: shiftArea(g.area, at[0], at[1], SPACE, SPACE) }));
      out.grid = gridFrom(scene.grid, at[0], at[1]);
    }
    return { scene: out, moved, changed, at, frame };
  }
  // Os hexágonos contam de um ponto do mapa (grid.at; sem ele, o canto das linhas) e andam junto com ele. A grade quadrada cai sempre nas casas
  function gridFrom(grid, dx, dy) {
    if (!grid || (!isHex(grid) && !grid.at)) return grid;
    const o = Object.assign({}, grid);
    delete o.at;
    const at = isHex(grid) && [((grid.at || [0, 0])[0]) + dx, ((grid.at || [0, 0])[1]) + dy];
    return at && (at[0] || at[1]) ? Object.assign(o, { at }) : o;
  }

  /* ---------- 5. GIRAR, ESPELHAR E MEDIR ---------- */
  const round2 = (v) => Math.round(v * 100) / 100;
  const cellsTurned = (it, box) => { // sem arredondar o canto: numa seleção girada ele conta do meio dela, que pode cair em meia casa
    const rects = areaOf(it.cells || '').rects.map(([x, y, w, h]) => box([x + it.x, y + it.y, w, h]));
    const [x, y] = [0, 1].map((i) => Math.min(...rects.map((r) => r[i])));
    return Object.assign({}, it, { x: round2(x), y: round2(y), cells: rects.map((r) => [Math.round(r[0] - x), Math.round(r[1] - y), r[2], r[3]].join(',')).join(';') }, linked(it, box));
  };
  // rule.way é para onde a vista passa numa parede de um lado só: 0 direita, 1 baixo, 2 esquerda, 3 cima (numa parede traçada, 1 ou -1)
  const wayTurned = (o, it, way) => { if (it.rule && it.rule.way !== undefined) o.rule = Object.assign({}, it.rule, { way }); return o; };
  const eyeTurned = (o, turn) => { if (o.eye && o.eye.dir !== undefined) o.eye = Object.assign({}, o.eye, { dir: turn(o.eye.dir) % 360 }); return o; }; // para onde a peça olha, quando não é para onde ela está virada
  const flipItem = (it, W) => { // W: largura do pedaço; 0 espelha em volta do centro
    const way = it.rule ? (it.k === 'wall' ? -it.rule.way : (6 - it.rule.way) % 4) : 0;
    if (it.k === 'area') return wayTurned(cellsTurned(it, ([x, y, w, hh]) => [W - x - w, y, w, hh]), it, way);
    const o = eyeTurned(wayTurned(Object.assign({}, it, { x: round2(W - it.x) }), it, way), (dir) => 360 - dir);
    if (it.pts) o.pts = it.pts.map((v, i) => (i % 2 ? v : -v));
    if (it.rot) o.rot = (360 - it.rot) % 360;
    if (it.k === 'obj' || it.k === 'door' || (it.k === 'token' && turns(it))) o.flip = !it.flip;
    return o;
  };
  const turnItem = (it, H) => { // um quarto de volta no sentido do relógio
    const way = it.rule ? (it.k === 'wall' ? it.rule.way : (it.rule.way + 1) % 4) : 0;
    if (it.k === 'area') return wayTurned(cellsTurned(it, ([x, y, w, hh]) => [H - y - hh, x, hh, w]), it, way);
    const o = eyeTurned(wayTurned(Object.assign({}, it, { x: round2(H - it.y), y: it.x }), it, way), (dir) => dir + 90);
    if (it.pts) o.pts = it.pts.map((_, n) => (n % 2 ? it.pts[n - 1] : -it.pts[n + 1]));
    if (it.k === 'rect') { o.w = it.h; o.h = it.w; } else if (it.w || it.angle || (it.k === 'token' && turns(it))) o.rot = ((it.rot || 0) + 90) % 360;
    return o;
  };
  const hasPlace = (it) => (it.k === 'area' || it.k === 'door') && Boolean(it.to || it.open); // guarda um lugar do mapa: o destino de uma passagem ou de uma escada, ou o que uma área abre
  // Gira ou espelha itens em volta do ponto 0,0. O lugar para onde uma passagem leva e o que uma área abre continuam onde estavam no mapa
  function turnItems(items, turn, flip) {
    let out = flip ? items.map((it) => flipItem(it, 0)) : items;
    for (let i = 0; i < (turn || 0) % 4; i++) out = out.map((it) => turnItem(it, 0));
    return out.map((it, i) => (hasPlace(it) ? Object.assign({}, it, items[i].to && { to: items[i].to }, items[i].open && { open: items[i].open }) : it));
  }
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
    const blocks = scene.blocks && scene.blocks.map((b) => { const [x, y, w, h] = turnBox([b.x, b.y, b.w, b.h]); return Object.assign({}, b, { x, y, w, h }); });
    return { floors, items, blocks, groups: (scene.groups || []).map((g) => Object.assign({}, g, { area: areaOf(g.area).rects.map((r) => turnBox(r).join(',')).join(';') })) };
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
    const [blank, was] = [blankOf(cols), blankOf(w)];
    const [left, right] = [clamp(dx, 0, cols), clamp(cols - dx - w, 0, cols)]; // casas novas de cada lado
    const [from, to] = [clamp(-dx, 0, w), clamp(cols - dx, 0, w)]; // o pedaço de cada linha que fica
    const more = (c, n) => (spread && isFloor(c) ? c : EMPTY).repeat(n);
    const rows = Array.from({ length: count }, (_, y) => {
      const old = y >= dy && y < dy + hh;
      const line = part.rows[clamp(y - dy, 0, hh - 1)];
      if (line === was || (!old && !spread)) return blank;
      const core = line.slice(from, to);
      return more(line[0], left) + (old ? core : core.replace(/[^a-z\ue000-\uefff]/g, EMPTY)) + more(line[w - 1], right);
    });
    const items = part.items.map((it) => (it.k === 'area' ? areaInside(slide(it, dx, dy), cols, count) : slide(it, dx, dy))).filter((it) => it && it.x >= 0 && it.y >= 0 && it.x <= cols && it.y <= count);
    return { rows, items };
  }
  // O que sobra de uma área numa moldura: só as casas de dentro, ou null
  function areaInside(it, cols, count) {
    const { box, rects } = cellsOf(it);
    if (box && box.x >= 0 && box.y >= 0 && box.x + box.w <= cols && box.y + box.h <= count) return it;
    const left = cellsFrom(shiftArea(rects.map((r) => r.join(',')).join(';'), 0, 0, cols, count));
    return left && Object.assign({}, it, left);
  }
  // Menor retângulo com tudo que não é vazio: { x, y, w, h } ou null
  function contentBox(rows, items) {
    const b = Object.assign({ x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }, paintedIn(rows));
    const add = (x0, y0, x1, y1) => { b.x0 = Math.min(b.x0, x0); b.y0 = Math.min(b.y0, y0); b.x1 = Math.max(b.x1, x1); b.y1 = Math.max(b.y1, y1); };
    items.forEach((it) => { const q = boundsOf(it); add(Math.floor(q.x + 0.05), Math.floor(q.y + 0.05), Math.ceil(q.x + q.w - 0.05), Math.ceil(q.y + q.h - 0.05)); });
    if (b.x0 === Infinity) return null;
    const x = clamp(b.x0, 0, rows[0].length);
    const y = clamp(b.y0, 0, rows.length);
    return { x, y, w: clamp(b.x1, 0, rows[0].length) - x, h: clamp(b.y1, 0, rows.length) - y };
  }

  /* ---------- 6. BLOCOS ----------
     Bloco é cada área de trabalho do mapa. scene.blocks guarda a moldura de cada um, { id, name, x, y, w, h, hidden }, e a primeira é a
     do mapa original. O que se pinta fora delas também conta: encostado numa moldura, aumenta o bloco dela; solto, é um bloco à
     parte, que só entra na lista guardada quando alguém mexe nele. */
  const PATCH = 3; // lado do quadradinho em que se procura vizinho: a menos disso de uma moldura, o que se pinta é do bloco dela
  const patches = new WeakMap(); // linhas de um andar: { key: as molduras, marks }
  const wholeFrame = (scene) => ({ id: 'mapa', name: '', x: 0, y: 0, w: scene.floors[0].rows[0].length, h: scene.floors[0].rows.length });
  const framesOf = (scene) => (scene.blocks && scene.blocks.length ? scene.blocks : [wholeFrame(scene)]);
  const inBox = (b, x, y) => x >= b.x && y >= b.y && x < b.x + b.w && y < b.y + b.h;
  const boxFrom = (q) => ({ x: q.x0, y: q.y0, w: q.x1 - q.x0, h: q.y1 - q.y0 });
  const join = (a, b) => (a ? { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) } : b);
  // Marca as casas x0 a x1 de uma linha (ou de uma caixa inteira) que ficam fora das molduras
  function markOut(marks, frames, x0, y0, x1, y1) {
    if (frames.some((f) => x0 >= f.x && y0 >= f.y && x1 <= f.x + f.w && y1 <= f.y + f.h)) return;
    for (let ty = Math.floor(y0 / PATCH); ty * PATCH < y1; ty++) for (let tx = Math.floor(x0 / PATCH); tx * PATCH < x1; tx++) {
      const q = { x0: Math.max(x0, tx * PATCH), y0: Math.max(y0, ty * PATCH), x1: Math.min(x1, (tx + 1) * PATCH), y1: Math.min(y1, (ty + 1) * PATCH) };
      if (frames.some((f) => q.x0 >= f.x && q.y0 >= f.y && q.x1 <= f.x + f.w && q.y1 <= f.y + f.h)) continue;
      marks.set(ty * SPACE + tx, join(marks.get(ty * SPACE + tx), q));
    }
  }
  function marksOf(rows, frames, key) { // o que um andar tem pintado fora das molduras
    if (patches.has(rows) && patches.get(rows).key === key) return patches.get(rows).marks;
    const marks = new Map();
    const b = paintedIn(rows);
    if (b && !frames.some((f) => b.x0 >= f.x && b.y0 >= f.y && b.x1 <= f.x + f.w && b.y1 <= f.y + f.h)) {
      const blank = blankOf(rows[0].length);
      for (let y = b.y0; y < b.y1; y++) {
        if (rows[y] === blank) continue;
        const here = frames.filter((f) => y >= f.y && y < f.y + f.h);
        for (let x = b.x0; x < b.x1; x++) {
          const f = here.find((q) => x >= q.x && x < q.x + q.w);
          if (f) { x = f.x + f.w - 1; continue; }
          if (rows[y][x] === EMPTY) continue;
          const from = x;
          while (x + 1 < b.x1 && rows[y][x + 1] !== EMPTY && !here.some((q) => q.x === x + 1)) x++;
          markOut(marks, frames, from, y, x + 1, y + 1);
        }
      }
    }
    patches.set(rows, { key, marks });
    return marks;
  }
  const BIG = 25; // peça de tantas casas ou mais, solta no espaço, também é um bloco: uma imagem de mapa, por exemplo
  const blockLists = new WeakMap(); // lista de andares: a última resposta
  /* Os blocos do mapa, como aparecem: [{ id, name, x, y, w, h, hidden, frame }]. frame é a moldura guardada, ou null num bloco solto,
     e a caixa já conta o que foi pintado encostado nela */
  function blocksOf(scene) {
    const old = blockLists.get(scene.floors);
    if (old && old.items === scene.items && old.blocks === scene.blocks && old.groups === scene.groups) return old.list;
    const frames = framesOf(scene);
    const key = frames.map((f) => [f.x, f.y, f.w, f.h].join()).join(';');
    const marks = new Map();
    scene.floors.forEach((f) => {
      marksOf(f.rows, frames, key).forEach((q, k) => marks.set(k, join(marks.get(k), q)));
      if (f.bg) { const [x, y, w, hh] = bgBox(scene, f).map(Math.round); markOut(marks, frames, x, y, x + w, y + hh); }
    });
    scene.items.forEach((it) => {
      const [w, hh] = it.k === 'obj' ? spanOf(it) : [0, 0];
      if (w * hh >= BIG) markOut(marks, frames, Math.round(it.x - w / 2), Math.round(it.y - hh / 2), Math.round(it.x + w / 2), Math.round(it.y + hh / 2));
    });
    const grown = new Map(frames.map((f) => [f, { x0: f.x, y0: f.y, x1: f.x + f.w, y1: f.y + f.h }]));
    const loose = [];
    while (marks.size) { // cada grupo de quadradinhos vizinhos é um pedaço
      const todo = [marks.keys().next().value];
      let box = null;
      let frame = null;
      while (todo.length) {
        const k = todo.pop();
        const q = marks.get(k);
        if (!q) continue;
        marks.delete(k);
        box = join(box, q);
        frame = frame || frames.find((f) => q.x0 < f.x + f.w + PATCH && q.x1 > f.x - PATCH && q.y0 < f.y + f.h + PATCH && q.y1 > f.y - PATCH);
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (marks.has(k + dy * SPACE + dx)) todo.push(k + dy * SPACE + dx);
      }
      if (frame) grown.set(frame, join(grown.get(frame), box)); else loose.push(box);
    }
    const taken = new Set(frames.map((f) => f.name));
    let n = 0;
    const nameless = () => { do n++; while (taken.has('Bloco ' + n)); return 'Bloco ' + n; };
    const list = frames.map((f) => Object.assign({ id: f.id, name: f.name || nameless(), hidden: Boolean(f.hidden), frame: f }, boxFrom(grown.get(f))))
      .concat(loose.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0).map((q) => Object.assign({ id: 'solto-' + q.x0 + '-' + q.y0, name: nameless(), hidden: false, frame: null }, boxFrom(q))));
    blockLists.set(scene.floors, { items: scene.items, blocks: scene.blocks, groups: scene.groups, list });
    return list;
  }
  const blockAt = (scene, x, y) => blocksOf(scene).find((b) => inBox(b, x, y)) || null;

  const holds = (b, it) => { const [x, y] = it.k === 'area' ? heartOf(it) : [it.x, it.y]; return x >= b.x && y >= b.y && x <= b.x + b.w && y <= b.y + b.h; }; // a peça é de uma caixa se o meio dela está ali
  const shiftBox = (b, dx, dy) => Object.assign({}, b, { x: b.x + dx, y: b.y + dy });
  // Para onde foi um retângulo de um bloco que mudou de caixa. go: { from, to, turn: quartos de volta, flip }
  function movedBy({ from, to, turn, flip }, [x, y, w, h]) {
    let [W, H] = [from.w, from.h];
    let r = [flip ? W - (x - from.x) - w : x - from.x, y - from.y, w, h];
    for (let i = 0; i < (turn || 0) % 4; i++) { r = [H - r[1] - r[3], r[0], r[3], r[2]]; [W, H] = [H, W]; }
    return [r[0] + to.x, r[1] + to.y, r[2], r[3]];
  }
  // Um bloco andou: o que as áreas e as escadas guardam de lugares do mapa anda só se estava nele. was: as peças como eram; items: como ficaram
  function relink(was, items, go) {
    const old = new Map(was.filter(hasPlace).map((it) => [it.id, it]));
    const box = (r) => (inBox(go.from, Math.floor(r[0]), Math.floor(r[1])) ? movedBy(go, r) : r);
    return old.size ? items.map((it) => (old.has(it.id) ? Object.assign({}, it, linked(old.get(it.id), box)) : it)) : items;
  }
  const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  /* Um pedaço do mapa como um mapa só dele: o que está na caixa { x, y, w, h }. Com all, as peças de fora vão junto, cada uma no lugar dela,
     e a lista de blocos também */
  function cropScene(scene, box, all) {
    const { x, y, w, h: hh } = box;
    const groups = (scene.groups || []).map((g) => Object.assign({}, g, { area: shiftArea(g.area, -x, -y, w, hh) })).filter((g) => g.area); // estrutura que ficou toda de fora sai
    const left = scene.floors.filter((f) => !f.g || groups.some((g) => g.id === f.g));
    const stay = new Set(left.map((f) => f.id));
    const items = scene.items.filter((it) => stay.has(it.f) && (all || holds(box, it))).map((it) => slide(it, -x, -y));
    const out = Object.assign({}, scene, { groups, items, grid: gridFrom(scene.grid, -x, -y) });
    delete out.blocks;
    const list = framesOf(scene).map((b) => shiftBox(b, -x, -y));
    const [one] = list;
    if (all && (list.length > 1 || one.name || one.hidden || one.x || one.y || one.w !== w || one.h !== hh)) out.blocks = list;
    out.floors = left.map((f) => {
      const o = Object.assign({}, f, { rows: reframe({ rows: f.rows, items: [] }, w, hh, -x, -y).rows, ox: (f.ox || 0) + x, oy: (f.oy || 0) + y });
      if (!f.bg) return o;
      const [a, b, c, d] = bgBox(scene, f);
      const at = [a - x, b - y, c, d];
      delete o.bgAt; // só se guarda o lugar da imagem que não é o de sempre
      return String(bgBox(out, o)) === String(at) ? o : Object.assign(o, { bgAt: at });
    });
    return out;
  }
  /* O mapa sem o que há numa caixa: casas, peças, contornos e a imagem de fundo que tem o meio ali. O andar em que nada mudou continua
     o mesmo objeto, e a estrutura que ficou sem contorno sai com wipe, mas não daqui */
  function clearBox(scene, b) {
    const blank = blankOf(b.w);
    return Object.assign({}, scene, {
      items: scene.items.filter((it) => !holds(b, it)),
      groups: (scene.groups || []).map((g) => (areaOf(g.area).rects.some(([x, y, w, h]) => overlaps(b, { x, y, w, h })) ? Object.assign({}, g, { area: areaOutside(g.area, b) }) : g)),
      floors: scene.floors.map((f) => {
        const q = paintedIn(f.rows);
        const has = q && overlaps(b, boxFrom(q)) && f.rows.some((line, y) => y >= b.y && y < b.y + b.h && line.slice(b.x, b.x + b.w) !== blank);
        const [x, y, w, h] = f.bg ? bgBox(scene, f) : [];
        const picture = f.bg && holds(b, { x: x + w / 2, y: y + h / 2 });
        if (!has && !picture) return f;
        const o = Object.assign({}, f);
        if (has) o.rows = f.rows.map((line, j) => { if (j < b.y || j >= b.y + b.h) return line; const now = line.slice(0, b.x) + blank + line.slice(b.x + b.w); return now === blankOf(line.length) ? blankOf(line.length) : now; });
        if (picture) { o.bg = ''; delete o.bgAt; }
        return o;
      })
    });
  }
  /* Põe num lugar vazio do mapa, com o canto em x, y, um pedaço que saiu dele: part é o que cropScene() devolveu, girado ou não. Casa com
     o mapa pelos ids de andar e de estrutura. A lista de blocos já tem de ser a nova: é por ela que se sabe se a imagem de fundo está no lugar de sempre */
  function pasteBox(scene, part, x, y) {
    const { cols, rows: count } = sizeOf(part.floors[0]);
    const groups = scene.groups.map((g) => { const q = part.groups.find((k) => k.id === g.id); return q ? Object.assign({}, g, { area: [g.area, shiftArea(q.area, x, y)].filter(Boolean).join(';') }) : g; });
    const out = Object.assign({}, scene, { groups, items: scene.items.concat(part.items.map((it) => slide(it, x, y))) });
    out.floors = scene.floors.map((f) => {
      const p = part.floors.find((q) => q.id === f.id);
      const picture = p && p.bg && !f.bg;
      if (!p || (!paintedIn(p.rows) && !picture)) return f;
      const o = Object.assign({}, f, { rows: f.rows.map((line, j) => (j < y || j >= y + count ? line : line.slice(0, x) + p.rows[j - y] + line.slice(x + cols))) });
      if (!picture) return o;
      const [a, b, w, h] = bgBox(part, p);
      Object.assign(o, { bg: p.bg, bgTurn: p.bgTurn || 0, bgFlip: Boolean(p.bgFlip) });
      return String(bgBox(out, o)) === String([a + x, b + y, w, h]) ? o : Object.assign(o, { bgAt: [a + x, b + y, w, h] });
    });
    return out;
  }
  // Tira as estruturas que ficaram sem contorno, com os andares delas
  function wipe(scene) {
    const gone = new Set(scene.groups.filter((g) => !g.area).map((g) => g.id));
    if (!gone.size) return scene;
    const floors = scene.floors.filter((f) => !gone.has(f.g));
    const stay = new Set(floors.map((f) => f.id));
    return Object.assign({}, scene, { groups: scene.groups.filter((g) => g.area), floors, items: scene.items.filter((it) => stay.has(it.f)), shown: stay.has(scene.shown) ? scene.shown : ground({ floors }).id });
  }
  /* O mapa que um jogador recebe: sem os blocos escondidos. keep(peça) diz qual ele continua vendo ali, como o token dele.
     As linhas limpas ficam guardadas, para o pintor saber que nada mudou */
  const cleared = new WeakMap(); // linhas de um andar: { key: as caixas, rows }
  function withoutHidden(scene, keep) {
    const list = blocksOf(scene);
    const gone = list.filter((b) => b.hidden);
    if (!gone.length) return scene;
    const key = gone.map((b) => [b.x, b.y, b.w, b.h].join()).join(';');
    const out = gone.reduce(clearBox, scene);
    const left = new Set(out.items);
    if (keep) out.items = scene.items.filter((it) => left.has(it) || keep(it));
    out.floors.forEach((f, i) => {
      const was = scene.floors[i].rows;
      if (f.rows === was) return;
      if (!cleared.has(was) || cleared.get(was).key !== key) cleared.set(was, { key, rows: f.rows });
      f.rows = cleared.get(was).rows;
    });
    const shown = list.filter((b) => !b.hidden);
    const frames = framesOf(scene).filter((b) => !b.hidden);
    return Object.assign(out, { blocks: frames.length ? frames : [Object.assign({}, (shown[0] || list[0]), { hidden: false, frame: undefined })] });
  }
  // O menor retângulo com todos os blocos do mapa: { x, y, w, h }
  function extentOf(scene) {
    const boxes = blocksOf(scene).concat((scene.groups || []).map((g) => areaOf(g.area).box).filter(Boolean));
    return boxFrom(boxes.reduce((q, b) => join(q, { x0: b.x, y0: b.y, x1: b.x + b.w, y1: b.y + b.h }), null));
  }
  // Tudo o que está no mapa: os blocos e os objetos e desenhos soltos em volta. Token estacionado do lado de fora não conta
  function reachOf(scene) {
    const loose = scene.items.filter((it) => !it.hidden && !['token', 'light', 'area', 'entry'].includes(it.k)).map(boundsOf);
    const box = [extentOf(scene)].concat(loose).reduce((q, b) => join(q, { x0: Math.floor(b.x), y0: Math.floor(b.y), x1: Math.ceil(b.x + b.w), y1: Math.ceil(b.y + b.h) }), null);
    return boxFrom({ x0: Math.max(0, box.x0), y0: Math.max(0, box.y0), x1: Math.min(SPACE, box.x1), y1: Math.min(SPACE, box.y1) });
  }
  // O que mostrar primeiro: todos os blocos ou, se os outros estão tão longe que ele ficaria minúsculo, só o primeiro
  function viewOf(scene) {
    const [all, { x, y, w, h }] = [extentOf(scene), blocksOf(scene)[0]];
    return Math.max(all.w, all.h) <= 3 * Math.max(w, h) ? all : { x, y, w, h };
  }
  // Do espaço de trabalho de volta para uma moldura justa, que é como o mapa se guarda. Mapa que nunca saiu da moldura fica igual ao que era
  const trim = (scene) => cropScene(scene, extentOf(scene), true);

  /* ---------- 7. GUARDAR ----------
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
  // Só o pedaço das linhas que tem desenho, com cut dizendo onde ele começa; tidy() devolve ele ao lugar
  function cutFloor(f) {
    const b = contentBox(f.rows, []) || { x: 0, y: 0, w: 1, h: 1 };
    return Object.assign({}, f, { cut: [b.x, b.y], rows: f.rows.slice(b.y, b.y + b.h).map((r) => r.slice(b.x, b.x + b.w)) });
  }
  /* Um andar como a mesa guarda: contando do canto da moldura, que fica em at e tem a medida frame. O do mapa inteiro vai nessa medida
     enquanto o desenho cabe nela; quando passa, e numa estrutura, vai só o pedaço que tem desenho */
  function floorInFrame(f, at, frame) {
    const b = paintedIn(f.rows);
    const o = Object.assign({}, f, { ox: (f.ox || 0) + at[0], oy: (f.oy || 0) + at[1] });
    if (f.bgAt) o.bgAt = [f.bgAt[0] - at[0], f.bgAt[1] - at[1], f.bgAt[2], f.bgAt[3]];
    if (!f.g && (!b || (b.x0 >= at[0] && b.y0 >= at[1] && b.x1 <= at[0] + frame[0] && b.y1 <= at[1] + frame[1]))) return Object.assign(o, { rows: reframe({ rows: f.rows, items: [] }, frame[0], frame[1], -at[0], -at[1]).rows });
    const { cut, rows } = cutFloor(f);
    return Object.assign(o, { rows, cut: [cut[0] - at[0], cut[1] - at[1]].concat(f.g ? [] : frame) });
  }
  /* As linhas num texto só, e de volta. Até 200 × 200 casas vão como sempre foram, uma por linha. Acima disso, ou com letras do Editor de
     sprites, que pesam o triplo, o texto encolhe: "40n" são 40 casas de n, o vazio do fim fica de fora, uma aspa repete a linha de cima, e a
     primeira linha diz a medida, "@colunasxlinhas" */
  function packRows(rows) {
    const { cols, rows: count } = sizeOf({ rows });
    if (cols <= MAX_SIDE && count <= MAX_SIDE && !art().own.lettersIn(rows).size) return rows.join('\n');
    let above = '';
    return ['@' + cols + 'x' + count].concat(rows.map((line) => {
      const text = line.replace(/\.+$/, '');
      const twin = text && text === above;
      above = text;
      return twin ? '"' : text.replace(/(.)\1{2,}/g, (run, c) => run.length + c);
    })).join('\n').trimEnd();
  }
  function readRows(text) {
    if (text[0] !== '@') return text.split('\n');
    const [size, ...lines] = text.split('\n');
    const [cols, count] = size.slice(1).split('x').map((n) => clamp(Math.round(Number(n)) || 1, 1, SPACE));
    let above = blankOf(cols);
    return Array.from({ length: count }, (_, y) => {
      if (!lines[y]) return blankOf(cols);
      if (lines[y] !== '"') above = lines[y].replace(/(\d+)(.)/g, (_all, n, c) => c.repeat(Math.min(n, cols))).padEnd(cols, EMPTY).slice(0, cols);
      return above;
    });
  }
  // Mapa inteiro para um texto, e de volta. A versão 3 é a que tem linhas encolhidas. openScene() também abre os mapas antigos, já convertidos.
  // Os desenhos do Editor de sprites vão junto: os das letras em mats, e os das peças nelas mesmas (share, em mapas-sprites.js)
  function packScene(scene) {
    const { matsOf, share } = art().own;
    const floors = scene.floors.map((f) => { const o = f.g ? cutFloor(f) : f; return Object.assign({}, o, { rows: packRows(o.rows), items: share(scene.items.filter((it) => it.f === f.id).map((it) => slimItem(it, ['f']))) }); });
    return JSON.stringify(Object.assign({}, scene, floors.some((f) => f.rows[0] === '@') && { v: 3 }, { floors, items: undefined, mats: matsOf(...scene.floors.map((f) => f.rows)) }));
  }
  function openScene(data, wide) { // wide: já no espaço de trabalho do editor
    if (data.v !== 2 && data.v !== 3) return tidy(upgrade(data), wide).scene;
    if (data.items) return tidy(data, wide).scene;
    const { adopt, unshare } = art().own;
    const items = [];
    const floors = data.floors.map((f) => { unshare(f.items).forEach((o) => items.push(fullItem(o, { f: f.id }))); const o = Object.assign({}, f, { rows: adopt(readRows(f.rows), data.mats) }); delete o.items; return o; });
    const scene = Object.assign({}, data, { v: 2, floors, items });
    delete scene.mats;
    return tidy(scene, wide).scene;
  }
  /* scene.sources diz de onde veio o que está no mapa: 'blank' (começou em branco), 'gen/ID' (gerador), 'example/ID' (exemplo
     do site), 'pack/ID' (pack de alguém), 'file' (arquivo de fora) e 'old' (de antes de o site anotar). Serve para saber se
     a pessoa pode publicar o mapa como dela */
  const sourcesOf = (...lists) => Array.from(new Set(lists.flatMap((list) => list || ['old']))).slice(0, 200);

  /* ---------- 8. GRADE ----------
     scene.grid: { show, type, color, alpha, unit: quantos metros vale uma casa, snap: as peças encaixam nas casas, at: de que ponto contam os hexágonos } e,
     só quando não é o de sempre:
       step   ½ ou ¼: as peças param também no meio das casas, com o canto delas num múltiplo disso
       line   'dash' (tracejada), 'dot' (pontilhada) ou 'cross' (só os cantos das casas) · thick: 2 ou 3 pixels
       every  uma linha a cada quantas casas, na quadrada
       diag   quanto vale andar na diagonal, na quadrada: 'alt' (1 casa, 2, 1, 2...), 'line' (a linha reta) ou 'sum' (2 casas). Sem isso, 1 casa
     type: 'square', 'hex' (hexágonos em pé, em fileiras) ou 'hexv' (deitados, em colunas) */
  const isHex = (grid) => grid.type === 'hex' || grid.type === 'hexv';
  const byCells = (grid) => Object.assign({}, grid, { snap: true, step: 0 }); // a mesma grade, só em casas inteiras: é nelas que um token anda e para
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
  // Encaixa o centro de algo de w por h: lado ímpar fica no meio da célula; par, no cruzamento; e com meia casa sobrando (1½), uma das bordas fica na linha
  function snap(grid, x, y, w, h) {
    if (!grid.snap) return { x, y };
    const [ax, ay] = grid.at || [0, 0];
    if (grid.type === 'hex') { const c = hexCenter(x - ax, y - ay); return { x: c.x + ax, y: c.y + ay }; }
    if (grid.type === 'hexv') { const c = hexCenter(y - ay, x - ax); return { x: c.y + ax, y: c.x + ay }; }
    if (grid.step) { const part = (v, side) => Math.round((v - side / 2) / grid.step) * grid.step + side / 2; return { x: part(x, w || 1), y: part(y, h || 1) }; }
    const fit = (v, side) => (side > 1 && side % 1 === 0.5 ? Math.round(v * 2 - 0.5) / 2 + 0.25 : Math.round(side || 1) % 2 ? Math.floor(v) + 0.5 : Math.round(v));
    return { x: fit(x, w), y: fit(y, h) };
  }

  /* ---------- 9. IMAGENS ----------
     Os itens guardam uma referência ("img:ID" ou um endereço). load(ref) busca o conteúdo.
     Uma imagem tem a resolução que tiver. Num item, crisp diz se os pixels dela continuam nítidos quando ela é ampliada (pixel art) e frames, em quantos
     quadros lado a lado ela se divide, que passam a fps por segundo. */
  // Uma imagem grande chega já pronta para desenhar, sem travar o mapa. Numa aba escondida o navegador pode nem responder, e ninguém fica esperando
  const decoded = (img) => Promise.race([img.decode ? img.decode().catch(() => {}) : null, new Promise((next) => setTimeout(next, 1000))]);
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
          img.onload = async () => { await decoded(img); entry.img = img; onReady(); };
          img.src = src;
        }).catch((e) => { cache.delete(ref); console.warn(e); });
      }
      return cache.get(ref).img;
    };
  }
  const isCrisp = (it, img) => (it.crisp === undefined ? Math.max(img.width, img.height) <= 64 : it.crisp); // sem dizer nada, figura pequena é pixel art
  const shotsOf = (it) => (it.img && it.frames > 1 ? Math.min(16, Math.round(it.frames)) : 1);
  // n quadros a fps por segundo, no relógio do mapa, que conta de quarto em quarto de segundo: every é quanto dura cada um
  const reel = (n, fps) => ({ n, every: 4 / fps, pick: (t) => Math.floor((t * fps) / 4 + 1e-6) % n });

  /* Copiar é caro, e a mesma cópia serve por muito tempo: cached(img, chave, fazer) guarda as últimas de cada imagem */
  const copies = new WeakMap();
  function cached(img, key, make) {
    if (!copies.has(img)) copies.set(img, new Map());
    const all = copies.get(img);
    const got = all.get(key) || make(all);
    all.delete(key);
    all.set(key, got);
    if (all.size > 4) all.delete(all.keys().next().value);
    return got;
  }
  function copyOf(img, w, h, soft) {
    const cv = art().canvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
    const c = cv.getContext('2d');
    c.imageSmoothingEnabled = soft;
    c.drawImage(img, 0, 0, cv.width, cv.height);
    return cv;
  }
  function shotOf(it, img, n) { // o quadro n, separado dos outros, para um não vazar no vizinho
    const all = shotsOf(it);
    if (all < 2) return img;
    const w = Math.max(1, Math.floor(img.width / all));
    return cached(img, 'q' + all, () => Array.from({ length: all }, (_, i) => { const cv = art().canvas(w, img.height); cv.getContext('2d').drawImage(img, -i * w, 0); return cv; }))[n];
  }
  /* O que desenhar para a imagem sair com k pixels da tela em cada um dela, e se é para suavizar. Muito encolhida, ela vem de uma cópia pela metade, ou pela
     metade da metade: o navegador pularia pixels, e uma imagem grande pesaria a cada quadro. Pixel art ampliada por um número quebrado, ou virada, vem de uma
     cópia inteira maior: assim todo pixel dela sai do mesmo tamanho */
  function sized(img, k, crisp, spin) {
    if (k <= 0.5) {
      const halves = Math.floor(Math.log2(1 / k) + 1e-6);
      return [cached(img, halves, (all) => {
        let [cv, n] = [img, 0];
        all.forEach((q, m) => { if (m > n && m < halves) [cv, n] = [q, m]; }); // parte da menor cópia que já existe
        while (n < halves) { n++; cv = copyOf(cv, img.width / 2 ** n, img.height / 2 ** n, true); }
        return cv;
      }), true];
    }
    if (!crisp || k < 0.99) return [img, true];
    const even = !spin && Math.abs(k - Math.round(k)) < 0.01;
    const n = Math.max(2, Math.ceil(k - 0.01));
    if (even || img.width * img.height * n * n > 4e6) return [img, spin];
    return [cached(img, 'x' + n, () => copyOf(img, img.width * n, img.height * n, false)), true];
  }
  // A imagem no meio do que o canvas tem em 0, 0, com w por h casas
  function drawImageAt(c, img, w, h, crisp) {
    const m = c.getTransform();
    const [from, soft] = sized(img, (Math.hypot(m.a, m.b) * w) / img.width, crisp, Math.abs(m.a * m.b) > 1e-6);
    c.imageSmoothingEnabled = soft;
    c.drawImage(from, -w / 2, -h / 2, w, h);
  }

  /* ---------- 10. LUZ ----------
     A luz para na parede. Cada parede é uma linha que passa no meio da casa, então metade do topo dela acende. */
  // A sombra de uma peça alta começa INSET para dentro dela. Uma luz a menos de TOUCH da peça conta como em cima: senão, na beirada, só um lado da sala acende
  const [INSET, TOUCH] = [0.12, 0.01];
  // walls: o que blockersOf() devolve. Devolve [[x0, y0, x1, y1], ...] para uma luz (ou um olho) em lx, ly
  function wallLines(walls, lx, ly, x0, y0, x1, y1) {
    const { solid, wall } = walls;
    const out = walls.extra.slice();
    const far = (a, b, c, d, e) => { // peça alta e pilar: a luz cobre o topo e para no lado de lá. A menos de e dali, ela está em cima
      if (lx > a - e && lx < c + e && ly > b - e && ly < d + e) return;
      if (lx > a) out.push([a, b, a, d]);
      if (lx < c) out.push([c, b, c, d]);
      if (ly > b) out.push([a, b, c, b]);
      if (ly < d) out.push([a, d, c, d]);
    };
    walls.boxes.forEach((b) => far(b[0], b[1], b[2], b[3], INSET + TOUCH));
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
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (solid(x, y) && !wall(x - 1, y) && !wall(x + 1, y) && !wall(x, y - 1) && !wall(x, y + 1)) far(x + 0.2, y + 0.2, x + 0.8, y + 0.8, TOUCH);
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
    const own = new Map(); // casa: a regra própria da parede que está nela
    const extra = [];
    const boxes = [];
    items.forEach((it) => {
      const b = blocksLight(it);
      if (it.k === 'door') doorCells(it).forEach(([x, y]) => doors.set(x + ',' + y, b));
      else if (it.k === 'area') cellsOf(it).rects.forEach(([x, y, w, hh]) => { for (let j = y; j < y + hh; j++) for (let i = x; i < x + w; i++) own.set(i + ',' + j, it.rule); });
      else if (it.k === 'wall') { const w = wallOf(it); if (w && shades(w.block.light, it.rule)) for (let i = 0; i + 3 < it.pts.length; i += 2) extra.push([it.x + it.pts[i], it.y + it.pts[i + 1], it.x + it.pts[i + 2], it.y + it.pts[i + 3]]); } else if (b) { const q = boundsOf(it); boxes.push([q.x + INSET, q.y + INSET, q.x + q.w - INSET, q.y + q.h - INSET]); }
    });
    const wall = (x, y) => isWall(cellAt(floor.rows, x, y));
    const solid = (x, y) => { const c = cellAt(floor.rows, x, y); if (!isWall(c)) return false; const d = doors.get(x + ',' + y); return d === undefined ? Boolean(WALLS[c]) && shades(WALLS[c].block.light, own.size ? own.get(x + ',' + y) : null) : d; };
    const sign = (x0, y0, x1, y1) => {
      let s = '';
      for (let y = Math.max(0, y0); y < Math.min(floor.rows.length, y1); y++) for (let x = Math.max(0, x0); x < Math.min(floor.rows[0].length, x1); x++) s += solid(x, y) ? '1' : wall(x, y) ? '2' : '0';
      return s + extra.concat(boxes).filter(([a, b, c, d]) => Math.max(a, c) > x0 && Math.min(a, c) < x1 && Math.max(b, d) > y0 && Math.min(b, d) < y1).join(';');
    };
    return { solid, wall, extra, boxes, sign };
  }
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  // Quanto uma luz clareia a uma distância q (de 0, no meio, a 1, na borda). full: até onde ela é toda clara
  const brightAt = (q, full) => (q >= 1 ? 0 : (1 - Math.max(0, (q - Math.min(0.95, full)) / (1 - Math.min(0.95, full))) ** 2) ** 1.6);
  const halos = new Map();
  // Mancha de luz redonda, em degraus pontilhados como o resto da arte. core: até onde ela é toda clara, em casas · flat: uma cor só, sem clarear no meio
  function halo(r, color, power, core, flat) {
    const key = [r, color, power, core, flat].join();
    if (halos.has(key)) return halos.get(key);
    if (halos.size > 200) halos.clear();
    const R = Math.max(4, Math.round(r * CELL));
    const cv = art().canvas(R * 2, R * 2);
    const c = cv.getContext('2d');
    const img = c.createImageData(R * 2, R * 2);
    const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
    const full = core ? core / r : 0;
    for (let y = 0; y < R * 2; y++) for (let x = 0; x < R * 2; x++) {
      const d = Math.hypot(x + 0.5 - R, y + 0.5 - R) / R;
      if (d >= 1) continue;
      const v = brightAt(d, full) * power;
      const step = Math.floor(v * 9 + (BAYER[(y % 4) * 4 + (x % 4)] + 0.5) / 16) / 9;
      const white = flat ? 0 : Math.max(0, 1 - d * 2.4) * 0.5; // perto do meio a cor clareia
      const i = (y * R * 2 + x) * 4;
      for (let k = 0; k < 3; k++) img.data[i + k] = rgb[k] + (255 - rgb[k]) * white;
      img.data[i + 3] = Math.min(1, step) * 255;
    }
    c.putImageData(img, 0, 0);
    halos.set(key, cv);
    return cv;
  }

  /* As luzes de um mapa. Uma luz solta (light) tem r, até onde ela chega, e core, o foco todo claro. angle abre um cone na direção
     rot, anim é o jeito de ela se mexer (SHINE), wire é o circuito dela, auto só acende no escuro ou embaixo de um teto, on é o token que a carrega e
     gloom é uma fonte de escuridão. Uma luminária do acervo usa wire e auto. A peça com plug liga e desliga um circuito inteiro. */
  const SHINE = { // o que muda na luz no instante t: beat, a força, e spin, quantos graus ela girou
    fogo: (t, seed) => ({ beat: [1, 0.82, 0.92][Math.floor(art().hash(t, seed, 7) * 3)] }),
    pulso: (t, seed) => ({ beat: [1, 0.8, 0.55, 0.8][Math.floor(t / 2 + seed) % 4] }),
    defeito: (t, seed) => ({ beat: art().hash(t, seed, 5) < 0.22 ? 0.15 : 1 }),
    estrobo: (t) => ({ beat: t % 2 ? 0.06 : 1 }), // t vem sempre inteiro
    giro: (t) => ({ spin: (t % 16) * 22.5 }),
    holofote: (t) => ({ spin: (Math.abs((t % 32) - 16) - 8) * 5.6 }) // varre de um lado ao outro
  };
  const rigs = new WeakMap(); // lista de itens: o que vale para as luzes do mapa todo
  const NO_CUTS = [];
  // A lanterna de uma arma: um cone de 9 m à frente de quem a leva, claro até o fim
  function torchOf(it, grid) {
    const far = 9 / ((grid && grid.unit) || 1.5);
    return { k: 'light', id: 'lanterna ' + it.id, on: it.id, color: '#fff0c2', power: 1, angle: 53, r: far + 0.5, core: far - 0.5 };
  }
  function rigOf(scene) { // { cut: circuitos desligados, dark, on: luzes presas a um token, tokens: os que carregam alguma, inside(it): está embaixo de um teto }
    const cuts = (scene.fog && scene.fog.cut) || NO_CUTS;
    const old = rigs.get(scene.items);
    if (old && old.dark === scene.dark && old.cuts === cuts && old.scene.floors === scene.floors && old.scene.fog === scene.fog && old.scene.grid === scene.grid) return old;
    const torches = scene.items.filter((it) => it.k === 'token' && it.torch).map((it) => torchOf(it, scene.grid));
    const on = scene.items.filter((it) => it.k === 'light' && it.on).concat(torches);
    const ids = new Set(on.map((it) => it.on));
    const tokens = new Map(ids.size ? scene.items.filter((it) => it.k === 'token' && ids.has(it.id)).map((it) => [it.id, it]) : []);
    const rig = { cuts, dark: scene.dark, cut: new Set(cuts.concat(scene.items.filter((it) => it.plug && it.off).map((it) => it.plug))), on: on.filter((it) => tokens.has(it.on)), tokens, scene, inside: (it) => alt().isIndoors(scene, it) };
    rigs.set(scene.items, rig);
    return rig;
  }
  const isLit = (it, rig) => !it.off && !(it.wire && rig.cut.has(it.wire)) && !(it.auto && rig.dark < 0.5 && !rig.inside(it));
  function lampFrom(it, x, y, rot, t) {
    const now = t !== undefined && it.anim && SHINE[it.anim] ? SHINE[it.anim](Math.floor(t), seedOf(it)) : {};
    return { id: it.id, x, y, r: it.r, c: it.color, p: it.power || 1, core: it.core, span: it.angle && it.angle < 360 ? (it.angle * Math.PI) / 180 : 0, turn: ((rot + (now.spin || 0) + 90) * Math.PI) / 180, gloom: it.gloom, beat: now.beat || 1, anim: it.anim };
  }
  // As luzes acesas entre estas peças, no instante t (sem ele, paradas). A luz presa a um token sai em carried
  function lampsOf(items, rig, t) {
    const out = [];
    items.forEach((it) => {
      if (it.k === 'light') { if (isLit(it, rig) && !rig.tokens.has(it.on)) out.push(lampFrom(it, it.x, it.y, it.rot || 0, t)); return; }
      const d = defOf(it);
      if (!d || !d.light || !isLit(it, rig)) return;
      const [ax, ay] = (d.light.at || [0, 0]).map((v) => v * (it.scale || 1)); // de onde sai a luz, contando do meio da peça
      const q = ((it.rot || 0) * Math.PI) / 180;
      const fx = it.flip ? -ax : ax;
      out.push({ id: it.id, x: it.x + fx * Math.cos(q) - ay * Math.sin(q), y: it.y + fx * Math.sin(q) + ay * Math.cos(q), r: d.light.r * (d.grow || it.scale ? Math.max(1, Math.sqrt((it.w * it.h) / (d.w * d.h))) : 1), c: d.light.c || d.tints[(it.tint || 0) % d.tints.length], p: d.light.p, beat: d.anim ? art().MOTION[d.anim].power[frameOf(it, t)] : 1 });
    });
    return out;
  }
  // As que vão com um token que está num destes andares. lift: tokens fora do lugar enquanto são arrastados
  const carried = (rig, floors, t, lift) => rig.on.flatMap((it) => {
    const own = rig.tokens.get(it.on);
    const who = (lift && lift.get(own.id)) || own;
    return isLit(it, rig) && floors.includes(who.f) ? [Object.assign(lampFrom(it, who.x, who.y, who.rot || 0, t), { by: who })] : [];
  });

  /* ---------- 11. DESENHO DA CENA ---------- */
  const rgba = (hex, a) => 'rgba(' + parseInt(hex.slice(1, 3), 16) + ',' + parseInt(hex.slice(3, 5), 16) + ',' + parseInt(hex.slice(5, 7), 16) + ',' + a + ')';
  const seedOf = (it) => { if (it.seed !== undefined) return it.seed; let n = 7; const s = String(it.id || it.a || ''); for (let i = 0; i < s.length; i++) n = (n * 31 + s.charCodeAt(i)) % 9973; return n; };

  const CUTS = { NPC: 2, Inimigo: 4, Criatura: 8 }; // cortes no anel embaixo do boneco; o de um aliado é inteiro
  // Qual desenho de uma peça animada mostrar no instante t (sem t, a peça fica parada). Luz apagada não se mexe. O que é do acervo só troca nos instantes
  // inteiros; o do Editor de sprites (motion) troca a cada every instantes, que podem ser quebrados
  function motionOf(raw, t) {
    if (t === undefined || raw.off) return null;
    const it = worn(raw);
    const d = defOf(it) || figureOf(it);
    if (d) return d.motion || art().MOTION[d.anim] || null;
    return shotsOf(it) > 1 ? reel(shotsOf(it), clamp(it.fps || 4, 1, 12)) : null;
  }
  const frameOf = (it, t) => { const m = motionOf(it, t); return m ? m.pick(m.every ? t : Math.floor(t), seedOf(it)) : 0; };
  const leftOf = ({ every }, t) => { const left = every - (t % every); return left < 1e-6 ? left + every : left; }; // quanto falta para o próximo quadro dele
  // Daqui a quantos instantes ela troca de desenho (no máximo 4: depois disso é hora de olhar de novo)
  function restOf(it, t) {
    const m = motionOf(it, t);
    if (!m) return 0;
    if (m.every) return leftOf(m, t);
    const [seed, now] = [seedOf(it), Math.floor(t)];
    let n = 1;
    while (n < 4 && m.pick(now + n, seed) === m.pick(now, seed)) n++;
    return now + n - t;
  }
  const figureZoom = (it, figure) => (it.size || 1) / Math.max(figure.w, figure.h); // o maior lado do boneco ocupa o tamanho do token
  /* o: { gm, wall: cor da parede em volta da porta, t: instante da animação, fit: como a peça se encaixa nas vizinhas (fitAll, em
     mapas-encaixe.js), see: por dentro desta abertura aparece o andar de baixo, alone: só a figura de um token, sem o anel e sem a moldura,
     who: de quem é o token, quando ele é de uma ficha: { img, color, cuts, down } (mapas-fichas.js) } */
  function drawItem(c, raw, getImage, o) {
    const it = worn(raw);
    if (it.k === 'light') return;
    if (it.k === 'area') { if (art().paintArea) art().paintArea(c, it, o || {}); return; } // mapas-areas.js
    const fit = (o && o.fit) || {};
    const [dx, dy] = fit.move || [0, 0];
    const put = (s, zoom) => {
      const [w, hh] = [(s.w * zoom) / CELL, (s.h * zoom) / CELL];
      const spin = s.turn !== undefined; // ângulo quebrado: a peça gira inteira, com os pixels dela
      const soft = c.imageSmoothingEnabled;
      if ((spin || zoom < 1) && c.getTransform().a * zoom < CELL * (spin ? 2 : 1)) c.imageSmoothingEnabled = true; // com tão poucos pixels de tela, ela perderia alguns dos dela
      if (spin) {
        c.save();
        c.translate(it.x, it.y);
        c.rotate((((it.rot || 0) - s.turn * 90) * Math.PI) / 180);
        c.drawImage(s.cv, -w / 2, -hh / 2, w, hh);
        c.restore();
      } else c.drawImage(s.cv, (Math.round(it.x * CELL - (s.w * zoom) / 2) + dx) / CELL, (Math.round(it.y * CELL - (s.h * zoom) / 2) + dy) / CELL, w, hh);
      c.imageSmoothingEnabled = soft;
    };
    const def = defOf(it);
    if (def) {
      if (looksWall(it, o && o.gm) && !(o && o.gm)) return;
      const [w, h] = drawnOf(it);
      put(art().sprite(def, { w, h, rot: it.rot, flip: it.flip, keep: it.keep, tint: it.k === 'door' ? (o && o.wall) || '#8d99a9' : it.tint, seed: seedOf(it), state: it.state, gm: o && o.gm, see: o && o.see, frame: frameOf(it, o && o.t), join: fit.join, skirt: fit.skirt }), it.scale || 1);
      return;
    }
    const figure = figureOf(it);
    const who = (it.k === 'token' && o && o.who) || {};
    const face = who.img || it.img;
    const color = who.color || it.color || '#2b7896';
    const cuts = who.cuts === undefined ? CUTS[it.cat] || 0 : who.cuts;
    const alone = Boolean(o && o.alone);
    const bare = !figure && it.k === 'token' && (it.bare || alone) && face; // a imagem inteira, sem moldura
    const size = it.size || 1;
    if ((figure || bare) && !alone) {
      const soft = c.imageSmoothingEnabled; // o anel é pixel art, mesmo embaixo de uma foto
      if (bare && c.getTransform().a >= CELL) c.imageSmoothingEnabled = false;
      put(art().ring(size, color, cuts), 1);
      c.imageSmoothingEnabled = soft;
    }
    if (figure) { put(art().sprite(figure, { rot: it.rot, flip: it.flip, dye: it.dye, frame: frameOf(it, o && o.t) }), figureZoom(it, figure)); if (who.down) drawFallen(c, it); return; }
    c.save();
    c.translate(it.x, it.y);
    const shot = (ref) => { const img = getImage(ref); return img && (ref === it.img ? shotOf(it, img, frameOf(it, o && o.t)) : img); };
    const picture = (img, w, hh) => { // cabe inteira na caixa e gira com o item
      const s = Math.min(w / img.width, hh / img.height);
      c.rotate(((it.rot || 0) * Math.PI) / 180);
      if (it.flip) c.scale(-1, 1);
      drawImageAt(c, img, img.width * s, img.height * s, isCrisp(it, img));
    };
    if (it.k === 'line') {
      c.globalAlpha *= it.alpha || 1;
      c.strokeStyle = it.color; c.lineWidth = it.width || 0.1; c.lineCap = c.lineJoin = 'round';
      tracePath(c, it.pts); c.stroke();
    } else if (it.k === 'wall') {
      if (it.show || (o && o.gm)) {
        const col = (wallOf(it) || art().WALLS.A).color;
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
      const img = shot(it.img);
      if (img) picture(img, it.w, it.h);
      else if (!it.img) { c.rotate(((it.rot || 0) * Math.PI) / 180); if (it.flip) c.scale(-1, 1); glyph(c, it.emoji || '📦', Math.min(it.w, it.h) * 0.8); }
    } else if (bare) {
      const img = shot(face);
      if (img) picture(img, size, size);
    } else if (it.k === 'token') {
      const r = tokenRadius(it);
      c.fillStyle = 'rgba(0,0,0,0.45)'; c.beginPath(); c.arc(0, r * 0.1, r, 0, 7); c.fill();
      c.fillStyle = color; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill();
      const img = shot(face);
      if (img) {
        const fit = (r * 2) / Math.min(img.width, img.height);
        c.save(); c.clip(); drawImageAt(c, img, img.width * fit, img.height * fit, face === it.img && it.crisp); c.restore();
      } else glyph(c, (who.name || it.name || '?').trim().slice(0, 2).toUpperCase(), r * 0.8, '#ffffff');
      c.strokeStyle = '#ffffff'; c.lineWidth = r * 0.09; c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke();
      if (who.color) { // a moldura leva a cor do time, com os mesmos cortes do anel do boneco
        c.strokeStyle = color; c.lineWidth = r * 0.16;
        const step = (Math.PI * 2) / (cuts || 1);
        for (let i = 0; i < (cuts || 1); i++) { c.beginPath(); c.arc(0, 0, r * 1.06, i * step + (cuts ? 0.14 : 0), (i + 1) * step - (cuts ? 0.14 : 0)); c.stroke(); }
      }
    }
    c.restore();
    if (who.down) drawFallen(c, it);
  }
  function drawFallen(c, it) { // quem caiu fica escuro, com um X por cima
    const r = tokenRadius(it);
    const arm = r * 0.5;
    c.save();
    c.translate(it.x, it.y);
    c.fillStyle = 'rgba(8, 10, 16, 0.55)'; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill();
    c.lineCap = 'round';
    [['#12161d', 0.34], ['#ffffff', 0.17]].forEach(([color, w]) => { c.strokeStyle = color; c.lineWidth = r * w; c.beginPath(); c.moveTo(-arm, -arm); c.lineTo(arm, arm); c.moveTo(arm, -arm); c.lineTo(-arm, arm); c.stroke(); });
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
  /* Um vulto: a silhueta escura de um token, com um fio de luz em volta. Não diz quem é nem de que lado está */
  const shapes = new WeakMap(); // desenho: a silhueta dele
  function drawVeiled(c, raw) {
    const it = worn(raw);
    const figure = figureOf(it);
    const s = figure ? art().sprite(figure, { rot: it.rot, flip: it.flip, dye: it.dye }) : null;
    c.save();
    c.translate(it.x, it.y);
    if (s) {
      if (!shapes.has(s.cv)) {
        const [w, hh] = [s.cv.width, s.cv.height];
        const cv = art().canvas(w, hh);
        const t = cv.getContext('2d', { willReadFrequently: true });
        t.drawImage(s.cv, 0, 0);
        const img = t.getImageData(0, 0, w, hh);
        const px = new Uint32Array(img.data.buffer);
        const solid = px.map((q) => ((q >>> 24) > 200 ? 1 : 0)); // a sombra no chão não entra
        px.forEach((q, i) => { px[i] = !solid[i] ? 0 : solid[i - 1] && solid[i + 1] && solid[i - w] && solid[i + w] ? 0xf0190f0b : 0xf0a48e7c; });
        t.putImageData(img, 0, 0);
        shapes.set(s.cv, cv);
      }
      const zoom = figureZoom(it, figure) / CELL;
      if (s.turn !== undefined) c.rotate((((it.rot || 0) - s.turn * 90) * Math.PI) / 180);
      c.drawImage(shapes.get(s.cv), (-s.w * zoom) / 2, (-s.h * zoom) / 2, s.w * zoom, s.h * zoom);
    } else {
      c.fillStyle = '#0b0f19'; c.strokeStyle = '#7c8ea4'; c.lineWidth = 0.06;
      c.beginPath(); c.arc(0, 0, tokenRadius(it), 0, 7); c.fill(); c.stroke();
    }
    c.restore();
  }
  /* Nome, barras e condições ficam por cima da escuridão e com letra de tamanho fixo na tela. who: o que vem da ficha
     ({ name, bars, marks: siglas das condições, state: caído, turn: é a vez dele }); sem ele, vale o que está no token.
     taken: os lugares dos nomes já escritos. Se dois vizinhos se cobririam, o segundo desce uma linha. over: a quantos metros do chão ele está */
  function drawTokenLabel(c, it, px, who, t, taken, over, gm) { // gm: lê o nome verdadeiro e, embaixo, o que os outros leem
    const r = tokenRadius(it);
    const bars = ((who && who.bars) || (it.bars || []).slice(0, 1)).filter((b) => b.max > 0);
    let y = it.y + r + 3 * px;
    bars.forEach((b, i) => { // Escudo e Blindagem são finas e vêm antes; a última é a vida
      const [w, tall] = [r * 2, (i === bars.length - 1 ? 5 : 3) * px];
      c.fillStyle = 'rgba(0,0,0,0.7)'; c.fillRect(it.x - r, y, w, tall);
      const part = clamp(b.now / b.max, 0, 1);
      c.fillStyle = b.color || (part > 0.5 ? '#4ade80' : part > 0.25 ? '#f0b85a' : '#ff6b57');
      c.fillRect(it.x - r, y, w * part, tall);
      y += tall + px;
    });
    const room = Math.max(64, (r * 2 + 1) / px); // nome comprido demais é cortado, para não cobrir o do vizinho
    const name = (!gm && it.mask) || (who && who.name) || it.name;
    c.save();
    c.scale(px, px);
    c.font = '600 12px Figtree, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    if (name) {
      let text = name;
      if (c.measureText(text).width > room) { // o número que separa os iguais nunca é cortado
        const end = '…' + (/ \d+$/.exec(name) || [''])[0];
        let head = name.slice(0, name.length - end.length + 1);
        while (head && c.measureText(head + end).width > room) head = head.slice(0, -1).trimEnd();
        text = head + end;
      }
      const at = [it.x / px, y / px + (bars.length ? 8 : 9)];
      const half = c.measureText(text).width / 2 + 2;
      for (let n = 0; n < 2 && taken.some(([x, line, w]) => Math.abs(x - at[0]) < w + half && Math.abs(line - at[1]) < 12); n++) at[1] += 13;
      taken.push([at[0], at[1], half]);
      c.lineWidth = 3; c.lineJoin = 'round'; c.strokeStyle = 'rgba(0,0,0,0.85)'; c.strokeText(text, at[0], at[1]);
      c.fillStyle = '#ffffff'; c.fillText(text, at[0], at[1]);
      if (gm && it.mask) { c.font = '500 11px Figtree, system-ui, sans-serif'; c.strokeText('“' + it.mask + '”', at[0], at[1] + 13); c.fillStyle = '#c3cad6'; c.fillText('“' + it.mask + '”', at[0], at[1] + 13); }
    }
    let top = (it.y - r) / px - 11;
    if (who && (who.state || (who.marks && who.marks.length))) { // em cima: caído, ou as condições pelas duas primeiras letras
      const list = who.state ? [who.state] : who.marks.slice(0, 3).concat(who.marks.length > 3 ? '+' + (who.marks.length - 3) : []);
      c.font = '700 10.5px Figtree, system-ui, sans-serif';
      const sizes = list.map((s) => Math.max(17, Math.ceil(c.measureText(s).width) + 8));
      let x = it.x / px - (sizes.reduce((a, b) => a + b, 0) + 2 * (list.length - 1)) / 2;
      list.forEach((s, i) => {
        c.fillStyle = who.state ? '#7d1f1c' : '#2a1d4d'; c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 1;
        c.beginPath(); c.rect(Math.round(x) + 0.5, Math.round(top - 7) + 0.5, sizes[i] - 1, 14); c.fill(); c.stroke();
        c.fillStyle = '#ffffff'; c.fillText(s, x + sizes[i] / 2, top + 1);
        x += sizes[i] + 2;
      });
      top -= 17;
    }
    if (who && who.turn) { // de quem é a vez: um anel em volta e uma seta em cima, que sobe e desce
      const beat = t === undefined ? 0 : t % 8 < 4 ? 0 : 1;
      const R = (r / px) * 1.16 + 2 + beat;
      [['rgba(0,0,0,0.75)', 5], ['#ffe08a', 2.5]].forEach(([color, w]) => { c.strokeStyle = color; c.lineWidth = w; c.beginPath(); c.arc(it.x / px, it.y / px, R, 0, 7); c.stroke(); });
      const [x, tip] = [it.x / px, top + 5 - beat * 2];
      c.beginPath(); c.moveTo(x - 7, tip - 9); c.lineTo(x + 7, tip - 9); c.lineTo(x, tip); c.closePath();
      c.lineWidth = 3; c.lineJoin = 'round'; c.strokeStyle = 'rgba(0,0,0,0.85)'; c.stroke(); c.fillStyle = '#ffe08a'; c.fill();
    }
    if (Math.abs(over) > 0.2) { // no alto à direita: uma seta e os metros
      const text = alt().text(Math.abs(over));
      const tip = over > 0 ? 3 : -3;
      c.font = '700 10.5px Figtree, system-ui, sans-serif'; c.textAlign = 'left';
      const [w, x, y0] = [Math.ceil(c.measureText(text).width) + 17, Math.round(it.x / px + (r / px) * 0.62), Math.round(it.y / px - (r / px) * 0.72)];
      c.fillStyle = '#13303a'; c.strokeStyle = '#63d6e8'; c.lineWidth = 1;
      c.beginPath(); c.rect(x + 0.5, y0 - 7.5, w, 15); c.fill(); c.stroke();
      c.fillStyle = '#63d6e8'; c.beginPath(); c.moveTo(x + 4, y0 + tip); c.lineTo(x + 11, y0 + tip); c.lineTo(x + 7.5, y0 - tip); c.closePath(); c.fill();
      c.fillStyle = '#ffffff'; c.fillText(text, x + 14, y0 + 1);
    }
    c.restore();
  }
  /* A marca de um objeto que se usa, no canto dele e do mesmo tamanho em qualquer zoom: box, guarda itens; lock, trancado;
     take, dá para pegar; veil, oculto de quem joga. left: no canto da esquerda, onde não cobre outra marca */
  const MARKS = { box: 'M-5-2h10v6h-10zM-5-2l1.5-3h7l1.5 3M-1.5 0.5h3', lock: 'M-4-1h8v6h-8zM-2.5-1v-2a2.5 2.5 0 0 1 5 0v2', take: 'M0-5v7M-3-1l3 3 3-3M-5 5h10', shop: 'M-5-1.5l1-3.5h8l1 3.5zM-4-1.5v6.5h8v-6.5M-1 5v-3.5h2v3.5',
    up: 'M0 5v-10M-3.5-1.5l3.5-3.5 3.5 3.5', down: 'M0-5v10M-3.5 1.5l3.5 3.5 3.5-3.5', lift: 'M-3.5-1.5l3.5-3.5 3.5 3.5M-3.5 1.5l3.5 3.5 3.5-3.5', veil: 'M-5.5 0s2-3.6 5.5-3.6 5.5 3.6 5.5 3.6-2 3.6-5.5 3.6-5.5-3.6-5.5-3.6zM-4.5-4.5l9 9' };
  function drawMark(c, it, px, kind, left) {
    const b = boundsOf(it);
    const [x, y] = [left ? b.x : b.x + b.w, b.y];
    c.save();
    c.translate(x, y);
    c.scale(px, px);
    c.beginPath(); c.rect(-8.5, -8.5, 17, 17);
    c.fillStyle = kind === 'lock' ? '#5a3a12' : kind === 'veil' ? '#3a1a1f' : '#13303a'; c.fill();
    c.strokeStyle = kind === 'lock' ? '#f0b85a' : kind === 'veil' ? '#ff6b57' : '#63d6e8'; c.lineWidth = 1.5; c.stroke();
    c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = '#ffffff';
    c.stroke(new Path2D(MARKS[kind]));
    c.restore();
  }
  /* As linhas da grade em cada caixa [x0, y0, x1, y1]. at é o canto de que ela conta, e step, de quantas em quantas casas sai uma linha:
     de longe, uma por casa viraria uma mancha. broken: ela não é contínua, e toda linha começa num cruzamento, mesmo que fora da caixa */
  const HEX_SIDE = 1 / Math.sqrt(3);
  function gridPath(type, boxes, at, step, broken) {
    const p = new Path2D();
    if (type === 'hex' || type === 'hexv') { // o hexágono passa da caixa: quem desenha recorta
      const lying = type === 'hexv'; // deitado é o mesmo desenho, com x e y trocados
      const [x0, y0, x1, y1] = lying ? [1, 0, 3, 2].map((i) => boxes[0][i]) : boxes[0];
      const [ax, ay] = lying ? [at[1], at[0]] : at;
      const point = (x, y) => (lying ? [y, x] : [x, y]);
      for (let r = Math.floor((y0 - ay) / HEX_ROW) - 1; r * HEX_ROW + ay < y1; r++) {
        for (let q = Math.floor(x0 - ax) - 1; q + ax < x1; q++) {
          const cx = ax + q + (r % 2 ? 1 : 0.5);
          const cy = ay + r * HEX_ROW + 0.5;
          for (let i = 0; i < 6; i++) {
            const a = ((60 * i - 30) * Math.PI) / 180;
            const [x, y] = point(cx + HEX_SIDE * Math.cos(a), cy + HEX_SIDE * Math.sin(a));
            if (i) p.lineTo(x, y); else p.moveTo(x, y);
          }
          p.closePath();
        }
      }
      return p;
    }
    const first = (v, from) => from + Math.ceil((v - from) / step) * step;
    const start = (v, from) => (broken ? from + Math.floor((v - from) / step) * step : v);
    boxes.forEach(([x0, y0, x1, y1]) => {
      const [left, top] = [start(x0, at[0]), start(y0, at[1])];
      for (let x = first(x0, at[0]); x < x1; x += step) { p.moveTo(x, top); p.lineTo(x, y1); }
      for (let y = first(y0, at[1]); y < y1; y += step) { p.moveTo(left, y); p.lineTo(x1, y); }
    });
    return p;
  }

  // Risca as linhas da grade. px: um pixel da tela, em casas. Traços e pontos se repetem igual em toda casa, com o cruzamento no meio de um deles; de longe a linha é contínua
  function strokeGrid(c, grid, path, step, alpha, px) {
    const side = isHex(grid) ? HEX_SIDE : step;
    const [on, off] = (side >= 12 * px && { dash: [0.3, 0.2], dot: [0, 0.25], cross: [0.3, 0.7] }[grid.line]) || [];
    const wide = (grid.thick || 1) * (on === 0 ? 2 : 1);
    c.save();
    c.strokeStyle = rgba(grid.color, alpha);
    c.lineWidth = wide * px;
    if (off) { c.setLineDash([on * side, off * side]); c.lineDashOffset = (on * side) / 2; c.lineCap = on ? 'butt' : 'round'; }
    if (wide % 2) c.translate(px / 2, px / 2);
    c.stroke(path);
    c.restore();
  }

  /* Chão em blocos de 32 × 32 casas. Só os blocos na tela ficam na memória, em três níveis de detalhe
     (16, 8 e 4 pixels por casa), e uma mudança refaz só o pedaço que mudou. Os andares dividem a mesma memória. */
  const BLOCK = 32;
  const TILE = 256; // casas por lado de cada pedaço da miniatura
  const LIMIT = [40, 160, 640]; // quantos blocos guardar em cada nível
  const SKY = { rows: emptyRows(BLOCK * 2, BLOCK * 2), stars: true }; // o vazio com estrelas: quatro blocos que se repetem
  function createGround(again) {
    const states = new Map(); // id do desenho: o que ele tinha da última vez
    const blocks = new Map();
    const temp = document.createElement('canvas');
    const trial = document.createElement('canvas');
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
    /* Um piso ou uma parede do Editor de sprites pode se mexer (motion). O bloco fica com o quadro 0, e cada um dos outros vira uma folha por cima dele, só
       com os pixels que mudam: assim a beirada, a sombra e o encontro com os vizinhos saem certos em todos. b.sheets: letra e quadro: a folha.
       b.moves: letra: a caixa das casas dela no bloco, já com o que ela muda nas vizinhas */
    const materialOf = (ch) => art().FLOORS[ch] || art().WALLS[ch];
    const movers = (rows) => (art().own ? Array.from(art().own.lettersIn(rows)).filter((ch) => materialOf(ch).motion) : []);
    function moveBox(b, rows, ch) {
      let q = null;
      for (let y = Math.max(0, b.y - 2); y < Math.min(rows.length, b.y1 + 2); y++) {
        const line = rows[y].slice(Math.max(0, b.x - 2), b.x1 + 2);
        const from = line.indexOf(ch);
        if (from >= 0) q = join(q, { x0: Math.max(0, b.x - 2) + from, y0: y, x1: Math.max(0, b.x - 2) + line.lastIndexOf(ch) + 1, y1: y + 1 });
      }
      return q && { x0: Math.max(b.x, q.x0 - 2), y0: Math.max(b.y, q.y0 - 2), x1: Math.min(b.x1, q.x1 + 2), y1: Math.min(b.y1, q.y1 + 2) };
    }
    function drawSheet(b, last, ch, n, area) { // refaz esta área da folha do quadro n
      const c = trial.getContext('2d', { willReadFrequently: true });
      const [still, moved] = [0, n].map((shot) => {
        trial.width = (area.x1 - area.x0) * CELL;
        trial.height = (area.y1 - area.y0) * CELL;
        art().paintGround(c, Object.assign({}, last, { shots: { [ch]: shot } }), area.x0, area.y0, area.x1 - area.x0, area.y1 - area.y0);
        return c.getImageData(0, 0, trial.width, trial.height);
      });
      const [p, q] = [still, moved].map((img) => new Uint32Array(img.data.buffer));
      for (let i = 0; i < q.length; i++) if (q[i] === p[i]) q[i] = 0;
      b.sheets.get(ch + n).getContext('2d').putImageData(moved, (area.x0 - b.x) * CELL, (area.y0 - b.y) * CELL);
    }
    function refresh(b, last, area) { // uma parte do bloco mudou
      bake(b, last, area);
      b.moves.clear();
      b.sheets.forEach((_, id) => { if (moveBox(b, last.rows, id[0])) drawSheet(b, last, id[0], Number(id.slice(1)), area); else b.sheets.delete(id); });
    }
    /* A miniatura tem um pixel por casa e aparece na hora, enquanto os blocos ficam prontos. Vai em pedaços de TILE casas, só onde há
       desenho, e uma mudança (area) refaz só os pedaços que ela toca */
    function drawMini(last, area) {
      const { FLOORS, WALLS } = art();
      const { rows } = last;
      const blank = blankOf(rows[0].length);
      const colors = {};
      const code = (ch) => { if (!(ch in colors)) { const d = FLOORS[ch] || WALLS[ch]; const n = d ? parseInt(d.color.slice(1), 16) : 0; colors[ch] = d ? [n >> 16, (n >> 8) & 255, n & 255, d.see ? 70 : 255] : null; } return colors[ch]; };
      for (let ty = Math.floor(area.y0 / TILE) * TILE; ty < area.y1; ty += TILE) for (let tx = Math.floor(area.x0 / TILE) * TILE; tx < area.x1; tx += TILE) {
        const [w, hh] = [Math.min(TILE, rows[0].length - tx), Math.min(TILE, rows.length - ty)];
        const id = tx + ',' + ty;
        let img = null;
        for (let y = 0; y < hh; y++) {
          const line = rows[ty + y];
          if (line === blank) continue;
          for (let x = 0; x < w; x++) {
            const color = code(line[tx + x]);
            if (!color) continue;
            img = img || new ImageData(w, hh);
            img.data.set(color, (y * w + x) * 4);
          }
        }
        if (!img) { last.minis.delete(id); continue; }
        const mini = last.minis.get(id) || document.createElement('canvas');
        mini.width = w;
        mini.height = hh;
        mini.getContext('2d').putImageData(img, 0, 0);
        last.minis.set(id, mini);
      }
    }
    function nothing(last, x0, y0) { // nem desenho nem sombra de vizinho: não precisa de bloco
      const id = x0 + ',' + y0;
      if (!last.none.has(id)) {
        const { rows } = last;
        const [q, blank] = [paintedIn(rows), blankOf(rows[0].length)];
        let none = true;
        if (q) for (let y = Math.max(q.y0, y0 - 2), low = Math.min(q.y1, y0 + BLOCK + 2); none && y < low; y++) {
          if (rows[y] === blank) continue;
          for (let x = Math.max(q.x0, x0 - 2), end = Math.min(q.x1, x0 + BLOCK + 2); none && x < end; x++) none = rows[y][x] === EMPTY;
        }
        last.none.set(id, none);
      }
      return last.none.get(id);
    }
    /* pass: { id, rows, gaps: casas com porta, bare: casa vazia fica transparente, stars, skip(x, y): o bloco está todo tapado }
       edge: a caixa que vale como borda do mapa, numa imagem de um bloco só; sem ela, a borda é a das linhas
       area: o que aparece na tela, em casas. px: pixels da tela por casa. place(x, y): pixel onde a casa começa
       frame: { n, start, now, t }, o quadro que está sendo desenhado. Devolve em quantos instantes algo do chão muda, ou 0 */
    function draw(ctx, pass, area, px, place, frame) {
      const { rows, gaps } = pass;
      const [cols, count] = [rows[0].length, rows.length];
      const key = cols + 'x' + count + '|' + (pass.bare ? 1 : 0) + (pass.stars ? 1 : 0);
      let last = states.get(pass.id);
      if (!last || last.key !== key) {
        blocks.forEach((b, id) => { if (b.of === pass.id) blocks.delete(id); });
        last = { key, rows, gaps, bare: pass.bare, stars: pass.stars, edge: pass.edge, minis: new Map(), none: new Map() };
        states.set(pass.id, last);
        if (paintedIn(rows)) drawMini(last, paintedIn(rows));
      } else if (last.rows !== rows || last.gaps !== gaps) {
        const fresh = last.rows !== rows ? changedArea(last.rows, rows) : null;
        let hit = fresh;
        if (last.gaps !== gaps) [[last.gaps, gaps], [gaps, last.gaps]].forEach(([a, b]) => a.forEach((k) => { if (b.has(k)) return; const [x, y] = k.split(',').map(Number); hit = hit ? { x0: Math.min(hit.x0, x), y0: Math.min(hit.y0, y), x1: Math.max(hit.x1, x + 1), y1: Math.max(hit.y1, y + 1) } : { x0: x, y0: y, x1: x + 1, y1: y + 1 }; }));
        last.rows = rows;
        last.gaps = gaps;
        if (fresh) { last.none.clear(); drawMini(last, fresh); }
        if (hit) blocks.forEach((b) => { // borda, sombra e copa passam para a casa vizinha
          if (b.of !== pass.id) return;
          const q = { x0: Math.max(b.x, hit.x0 - 2), y0: Math.max(b.y, hit.y0 - 2), x1: Math.min(b.x1, hit.x1 + 2), y1: Math.min(b.y1, hit.y1 + 2) };
          if (q.x0 >= q.x1 || q.y0 >= q.y1) return;
          b.dirty = b.dirty ? { x0: Math.min(b.dirty.x0, q.x0), y0: Math.min(b.dirty.y0, q.y0), x1: Math.max(b.dirty.x1, q.x1), y1: Math.max(b.dirty.y1, q.y1) } : q;
        });
      }
      last.used = frame.n;
      const put = (cv, x0, y0, x1, y1, side) => { const [a, b] = place(x0, y0); const [c, d] = place(x1, y1); ctx.drawImage(cv, 0, 0, (x1 - x0) * side, (y1 - y0) * side, a, b, c - a, d - b); };
      ctx.imageSmoothingEnabled = false;
      last.minis.forEach((mini, id) => {
        const [x, y] = id.split(',').map(Number);
        if (x < area.x1 && y < area.y1 && x + mini.width > area.x0 && y + mini.height > area.y0) put(mini, x, y, x + mini.width, y + mini.height, 1);
      });
      if (px < 3) return 0;
      const level = px > 8 ? 0 : px > 4 ? 1 : 2;
      const moving = frame.t === undefined || level ? [] : movers(rows);
      let next = 0;
      ctx.imageSmoothingEnabled = px < CELL;
      ctx.imageSmoothingQuality = 'medium';
      let missing = false;
      const [mx, my] = [(area.x0 + area.x1) / 2, (area.y0 + area.y1) / 2];
      const list = [];
      for (let y = Math.floor(area.y0 / BLOCK) * BLOCK; y < area.y1; y += BLOCK) for (let x = Math.floor(area.x0 / BLOCK) * BLOCK; x < area.x1; x += BLOCK) if (!pass.skip || !pass.skip(x, y)) list.push([x, y, Math.hypot(x + 16 - mx, y + 16 - my)]);
      list.sort((a, b) => a[2] - b[2]).forEach(([x, y]) => { // do meio da tela para fora
        const none = nothing(last, x, y);
        if (none && !last.stars) return;
        const [fx, fy] = none ? [x % (BLOCK * 2), y % (BLOCK * 2)] : [x, y]; // de onde sai o desenho: o vazio com estrelas se repete
        const of = none ? 'estrelas' : pass.id;
        const id = of + '|' + level + ':' + fx + ',' + fy;
        const [x1, y1] = [Math.min(cols, x + BLOCK), Math.min(count, y + BLOCK)];
        let b = blocks.get(id);
        if (!b) {
          if (!frame.now && performance.now() - frame.start > 14) { missing = true; return; } // o resto fica para o próximo quadro
          b = { of, level, x: fx, y: fy, x1: none ? fx + BLOCK : x1, y1: none ? fy + BLOCK : y1, moves: new Map(), sheets: new Map() };
          b.cv = document.createElement('canvas');
          b.cv.width = (b.x1 - fx) * (CELL >> level);
          b.cv.height = (b.y1 - fy) * (CELL >> level);
          bake(b, none ? SKY : last, { x0: fx, y0: fy, x1: b.x1, y1: b.y1 });
          blocks.set(id, b);
        } else if (b.dirty) refresh(b, last, b.dirty);
        b.used = frame.n;
        put(b.cv, x, y, x1, y1, CELL >> level);
        if (!none) moving.forEach((ch) => {
          if (!b.moves.has(ch)) b.moves.set(ch, moveBox(b, rows, ch));
          const box = b.moves.get(ch);
          if (!box || box.x0 >= area.x1 || box.y0 >= area.y1 || box.x1 <= area.x0 || box.y1 <= area.y0) return;
          const { motion } = materialOf(ch);
          const n = motion.pick(frame.t);
          next = Math.min(next || 4, leftOf(motion, frame.t));
          if (!n) return;
          if (!b.sheets.has(ch + n)) {
            if (performance.now() - frame.start > 14) { missing = true; return; }
            b.sheets.set(ch + n, art().canvas(b.cv.width, b.cv.height));
            drawSheet(b, last, ch, n, box);
          }
          put(b.sheets.get(ch + n), x, y, x1, y1, CELL);
        });
      });
      if (missing && again) again();
      return next;
    }
    function trim(px, frame) { // no fim do quadro, solta os blocos usados há mais tempo, e as folhas de quem saiu da tela
      blocks.forEach((b) => { if (b.used !== frame.n) b.sheets.clear(); });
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
      const blank = blankOf(rows[0].length);
      for (let y = by; y < Math.min(rows.length, by + BLOCK); y++) {
        if (rows[y] === blank) continue;
        const dry = (x, dy) => { const ch = cellAt(rows, x, y + dy); return ch && ch !== EMPTY && !wet(ch) ? 6 : 0; };
        for (let x = bx, end = Math.min(rows[0].length, bx + BLOCK); x < end; x++) {
          const ch = rows[y][x];
          if (!wet(ch) || art().FLOORS[ch].own) continue; // o seu só se mexe pelos quadros dele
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
     Embaixo do mais baixo deles só entra o que aparece pelas aberturas dele (peek).
     Desenho: { id, order, alpha, bg: o andar da imagem, floors: ids, rows, cover, open: as aberturas dos andares dele (opensOf, em
     mapas-altura.js), holes: os buracos e as escotilhas delas, peek: { cells, path, blocks } ou null } */
  function createStack() {
    const kept = new Map();
    let peeks = []; // a última resposta de cada altura vista por uma abertura
    function peekOf(open, last, n) { // as casas por onde se vê o andar de baixo. last: as da abertura de cima, quando se olha por mais de uma
      const old = peeks[n];
      if (old && old.last === last && old.open.length === open.length && old.open.every((q, i) => q === open[i])) return old;
      const cells = new Map();
      open.forEach((q) => q.see.forEach((at, id) => { if (!last || last.cells.has(id)) cells.set(id, at); }));
      const list = Array.from(cells.values());
      const side = (i, fn) => list.reduce((v, q) => fn(v, q[i]), list[0][i]);
      const text = list.length && areaFrom((x, y) => cells.has(alt().spot(x, y)), side(0, Math.min), side(1, Math.min), side(0, Math.max) + 1, side(1, Math.max) + 1);
      const path = new Path2D();
      if (text) areaOf(text).rects.forEach((q) => path.rect(...q));
      peeks[n] = { open, last, cells, path, blocks: new Set(list.map((q) => q.map((v) => Math.floor(v / BLOCK) * BLOCK).join())) };
      return peeks[n];
    }
    function coverOf(rows, box, open) { // onde o desenho tapa o que está embaixo
      const [cols, count] = [rows[0].length, rows.length];
      const reachBox = () => { const q = join(box ? { x0: box[0], y0: box[1], x1: box[0] + box[2], y1: box[1] + box[3] } : null, paintedIn(rows) || { x0: Infinity, y0: Infinity, x1: 0, y1: 0 }); return [Math.max(0, q.x0), Math.max(0, q.y0), Math.min(cols, q.x1), Math.min(count, q.y1)]; };
      const inBox = (x, y) => Boolean(box) && x >= box[0] && y >= box[1] && x < box[0] + box[2] && y < box[1] + box[3];
      const has = (x, y) => { const ch = cellAt(rows, x, y); return ch !== '' && (ch !== EMPTY || inBox(x, y)) && !open.some((q) => q.see.has(alt().spot(x, y))); };
      const full = new Map();
      let shape = null;
      return {
        has,
        full(bx, by) { // o bloco inteiro
          const id = bx + ',' + by;
          if (!full.has(id)) {
            let all = true;
            for (let y = by; all && y < Math.min(count, by + BLOCK); y++) if (open.length || rows[y].slice(bx, bx + BLOCK).includes(EMPTY)) for (let x = bx; all && x < Math.min(cols, bx + BLOCK); x++) all = has(x, y);
            full.set(id, all);
          }
          return full.get(id);
        },
        get shape() { // { path: as casas, edge: o risco em volta delas, lips: a beirada do piso onde ele acaba sem parede, em faixas [força da luz, casas] }
          if (!shape) {
            const path = new Path2D();
            areaOf(areaFrom(has, ...reachBox())).rects.forEach((r) => path.rect(...r));
            const px = 1 / CELL;
            const lips = [0.55, 0.28, -0.6].map((force) => [force, new Path2D()]);
            const [bright, soft, dark] = lips.map((q) => q[1]);
            const gone = (x, y) => { const ch = cellAt(rows, x, y); return (ch === '' || ch === EMPTY) && !inBox(x, y); };
            const [x0, y0, x1, y1] = reachBox();
            for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { // a luz vem do alto à esquerda
              if (gone(x, y) || isWall(cellAt(rows, x, y))) continue;
              if (gone(x, y - 1)) { bright.rect(x, y, 1, px); soft.rect(x, y + px, 1, px); }
              if (gone(x - 1, y)) { bright.rect(x, y, px, 1); soft.rect(x + px, y, px, 1); }
              if (gone(x, y + 1)) { dark.rect(x, y + 1 - px, 1, px); soft.rect(x, y + 1 - 2 * px, 1, px); }
              if (gone(x + 1, y)) { dark.rect(x + 1 - px, y, px, 1); soft.rect(x + 1 - 2 * px, y, px, 1); }
            }
            shape = { path, edge: contour(has, ...reachBox()), lips };
          }
          return shape;
        }
      };
    }
    return function stack(scene, floor, only) {
      const out = [];
      const opens = only ? new Map() : alt().opensOf(scene);
      const list = (only ? [floor] : stackOf(scene, floor.order)).map((f) => [f, null]);
      for (let low = Math.min(floor.order, 0), peek = null, n = 0; opens.size; low--, n++) { // pelas aberturas do mais baixo aparece o que está embaixo dele, e assim por diante
        const open = scene.floors.filter((f) => f.order === low && opens.has(f.id) && !isHidden(scene, f)).map((f) => opens.get(f.id));
        peek = open.length ? peekOf(open, peek, n) : null;
        if (!peek || !peek.cells.size) break;
        list.unshift(...stackOf(scene, low - 1).map((f) => [f, peek]));
      }
      list.forEach(([f, peek]) => {
        const alpha = f.alpha || 1;
        const last = out[out.length - 1];
        if (last && last.order === f.order && last.alpha === 1 && alpha === 1 && !f.bg) { last.floors.push(f.id); last.parts.push(f.rows); } else out.push({ id: f.id, order: f.order, alpha, bg: f.bg ? f : null, floors: [f.id], parts: [f.rows], peek });
      });
      out.forEach((p) => {
        const old = kept.get(p.id);
        const box = p.bg ? bgBox(scene, p.bg) : null;
        const same = old && old.parts.length === p.parts.length && old.parts.every((r, i) => r === p.parts[i]);
        p.box = box;
        p.open = p.floors.map((id) => opens.get(id)).filter(Boolean);
        p.holes = [].concat(...p.open.map((q) => q.holes));
        p.rows = same ? old.rows : overlay(p.parts);
        p.cover = same && String(old.box) === String(box) && old.open.length === p.open.length && old.open.every((q, i) => q === p.open[i]) ? old.cover : coverOf(p.rows, box, p.open);
        kept.set(p.id, p);
      });
      if (kept.size > 60) kept.forEach((p, id) => { if (!out.includes(p)) kept.delete(id); });
      return out;
    };
  }

  // Maior casa, em pixels da tela, que cabe em fits. Tela densa anda de quarto em quarto de zoom, onde os quebrados não se notam;
  // nas outras vale qualquer tamanho, porque o pintor encolhe a cena por inteiro. Quase 1 vira 1, que é mais nítido e mais leve
  const fitSide = (fits, ratio) => (fits <= CELL ? fits : ratio >= 2 ? (Math.floor((fits / CELL) * 4) / 4) * CELL : fits < CELL * 1.15 ? CELL : fits);

  const FAINT = 0.4; // quanto da força da grade aparece fora dos blocos
  // Quanto da cor de um andar sobra quando se olha de n andares acima dele. Do terceiro em diante não escurece mais
  const seenFrom = (n) => Math.max(0.5, 0.76 ** n);

  /* Um pintor guarda o que é caro de refazer (ordem das peças, chão, grade e luzes). Peça e lista de peças nunca mudam por dentro:
     quem muda algo troca por outra, e é assim que o pintor sabe o que refazer.
     draw(ctx, cena, opções): view { x, y, s } em pixels; ratio da tela; floorId (a altura de quem olha é a desse andar);
     only (só esse andar, sem os de baixo); gm (vê o que está oculto); lift (itens fora do lugar enquanto são arrastados);
     sees (se um token ou uma área está à vista), veil (cobre a cena já iluminada com a névoa), over (o que fica por cima dela,
     [{ it, alpha, dim: só um vulto, rise: quantos metros acima de quem olha, para quem está noutro andar }]) e lids (os tetos que ela não deixa ver por baixo, [{ lid, look, alpha }], com lidOf, em mapas-altura.js), de
     mapas-nevoa.js; glow (claridade em volta de quem olha, no escuro)
     e recall ({ cv, box }: um ponto por casa lembrada, que continua dando para ler no escuro);
     dark (a escuridão agora, enquanto ela muda aos poucos; sem ela, a da cena);
     who (o que a ficha de um token diz: who(token), de mapas-fichas.js); plain (sem marcas); now (espera tudo ficar pronto); t (instante da animação, em quartos de segundo e com
     casas decimais; sem ele tudo fica parado);
     edge (imagem de um bloco só: a caixa dele, [x0, y0, x1, y1], vale como borda do mapa).
     Devolve em quantos instantes o que está à vista muda, ou 0. */
  function createPainter(getImage, again) {
    const ground = createGround(again);
    const ripples = createRipples();
    const stack = createStack();
    const relief = alt().createRelief();
    let frames = 0;
    const lines = new Map(); // as linhas da grade: { as caixas em que elas aparecem: o traçado }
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
      const frame = { n: ++frames, start: performance.now(), now: o.now, t };

      // Zoom quebrado numa tela comum: a cena é desenhada no zoom inteiro de cima e encolhida, para todo pixel da arte sair do mesmo tamanho
      const zoom = scale / CELL;
      const shrink = zoom > 1 && ratio < 2 && Math.abs(zoom - Math.round(zoom)) > 0.01;
      const side = shrink ? Math.ceil(zoom) * CELL : scale; // pixels por casa em que a cena é desenhada
      const [ox, oy] = shrink ? [-area.x0 * side, -area.y0 * side] : [x0, y0];
      const page = shrink ? whole.getContext('2d') : ctx;
      if (shrink) { whole.width = (area.x1 - area.x0) * side; whole.height = (area.y1 - area.y0) * side; }
      const place = (x, y) => [Math.round(ox + x * side), Math.round(oy + y * side)];
      const plate = (c, [x, y, w, hh], color) => { const [a, b] = place(x, y); const [d, e] = place(x + w, y + hh); c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = color; c.fillRect(a, b, d - a, e - b); };

      const view = [area.x0, area.y0, area.x1 - area.x0, area.y1 - area.y0];
      plate(page, view, '#0b0e14');
      const passes = stack(scene, floor, o.only);
      const first = Math.max(0, passes.findIndex((p) => !p.peek)); // antes dele, só o que aparece pelas aberturas
      passes.forEach((p, i) => {
        const above = passes.slice(i + 1).filter((q) => q.alpha === 1);
        const { peek } = p;
        p.hides = peek ? (x, y) => !peek.cells.has(alt().spot(x, y)) || above.some((q) => q.cover.has(x, y)) : above.length ? (x, y) => above.some((q) => q.cover.has(x, y)) : null; // a casa está tapada por um andar de cima
        p.skip = peek ? (x, y) => !peek.blocks.has(x + ',' + y) : above.length ? (x, y) => above.some((q) => q.cover.full(x, y)) : null;
      });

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
      const near = (it) => { const [b, over] = [boundsOf(it), 2 * Math.max(1, it.scale || 1)]; return b.x < area.x1 + over && b.y < area.y1 + over && b.x + b.w > area.x0 - over && b.y + b.h > area.y0 - over; }; // over: a sombra e o que passa da peça
      const buried = (p, it) => { // toda debaixo de um andar de cima
        if (!p.hides) return false;
        const b = boundsOf(it);
        for (let y = Math.floor(b.y); y < b.y + b.h; y++) for (let x = Math.floor(b.x); x < b.x + b.w; x++) if (!p.hides(x, y)) return false;
        return true;
      };
      const grid = scene.grid;
      const blocks = framesOf(scene);
      const step = isHex(grid) ? (o.view.s >= 5 ? 1 : 0) : [1, 5, 25].map((n) => n * (grid.every || 1)).find((n) => n * o.view.s >= 5) || 25; // de longe, sobram só algumas linhas
      // only: caixas em que a grade aparece; sem elas, no mapa todo. Do que está à vista, com uma folga para a vista andar sem refazer a conta
      const drawGrid = (c, alpha, only) => {
        const [x0, y0, x1, y1] = [Math.floor(area.x0 / 16) * 16, Math.floor(area.y0 / 16) * 16, Math.min(cols, Math.ceil(area.x1 / 16) * 16), Math.min(rows, Math.ceil(area.y1 / 16) * 16)];
        const at = grid.at || [blocks[0].x, blocks[0].y];
        const boxes = isHex(grid) || !only ? [[x0, y0, x1, y1]]
          : only.map((b) => [Math.max(x0, b.x), Math.max(y0, b.y), Math.min(x1, b.x + b.w), Math.min(y1, b.y + b.h)]).filter((q) => q[2] > q[0] && q[3] > q[1]);
        const id = [grid.type, step, at, Boolean(grid.line)].concat(boxes).join();
        if (!lines.has(id)) {
          if (lines.size > 3) lines.clear();
          lines.set(id, gridPath(grid.type, boxes, at, step, Boolean(grid.line)));
        }
        c.save();
        if (isHex(grid) || grid.line) { c.beginPath(); (only || [{ x: 0, y: 0, w: cols, h: rows }]).forEach((b) => c.rect(b.x, b.y, b.w, b.h)); c.clip(); }
        strokeGrid(c, grid, lines.get(id), step, alpha, 1 / scale);
        c.restore();
      };

      let next = 0;
      const soon = (n) => { if (n) next = Math.min(next || n, n); }; // algo que está à vista muda daqui a n instantes
      const rig = rigOf(scene);
      const whoOf = (it) => (it.k === 'token' && o.who ? o.who(it) : null);
      const veil = (from, to) => { const a = 1 - seenFrom(floor.order - from) / seenFrom(floor.order - to); if (a > 0) plate(page, view, 'rgba(5, 8, 14, ' + a + ')'); }; // quanto mais embaixo, mais escuro
      passes.forEach((p, i) => {
        const apart = p.alpha < 1 || p.holes.length > 0; // o que é transparente ou tem um buraco sai numa folha separada
        const c = apart ? sheet.getContext('2d') : page;
        if (apart) { sheet.width = page.canvas.width; sheet.height = page.canvas.height; }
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
        if (p.peek) { c.save(); c.setTransform(side, 0, 0, side, ox, oy); c.clip(p.peek.path); }
        p.items = itemsOf(p);
        p.visible = p.items.filter((it) => o.gm || ((!secret(it) || (o.own && o.own(it))) && it.k !== 'entry' && ((it.k !== 'token' && it.k !== 'area') || !o.sees || o.sees(it))));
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
        soon(ground.draw(c, { id: p.id, rows: p.rows, gaps: gapsOf.get(p.id).set, bare: Boolean(i > first || p.bg), stars: i === first && scene.back === 'stars', skip: p.skip, edge: o.edge }, area, side, place, frame));

        c.setTransform(side, 0, 0, side, ox, oy);
        if (t !== undefined && ripples(c, p, area, t)) soon(2 - (t % 2));
        if (grid.show && !o.noGrid && step) {
          if (i > first) { c.save(); c.clip(p.cover.shape.path); drawGrid(c, grid.alpha); c.restore(); } else if (!scene.blocks) drawGrid(c, grid.alpha);
          else { // no espaço em volta a grade é mais apagada; dentro dos blocos, o resto dela completa a força
            const faint = grid.alpha * FAINT;
            drawGrid(c, faint);
            drawGrid(c, 1 - (1 - grid.alpha) / (1 - faint), blocksOf(scene));
          }
        }
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.imageSmoothingEnabled = side < CELL;
        relief(c, scene, p, area, place);
        c.setTransform(side, 0, 0, side, ox, oy);
        if (i > first) p.cover.shape.lips.forEach(([force, path]) => { c.fillStyle = force > 0 ? 'rgba(255, 246, 224, ' + force + ')' : 'rgba(5, 8, 14, ' + -force + ')'; c.fill(path); });
        if (p.holes.length) { // a boca de cada buraco fica aberta para o andar de baixo
          c.globalCompositeOperation = 'destination-out';
          p.holes.forEach((it) => { const [w, hh] = it.a === 'buraco' ? [it.w * 0.4, it.h * 0.4] : Array(2).fill(Math.min(it.w, it.h) / 2 - (2.5 / CELL) * (it.scale || 1)); c.beginPath(); c.ellipse(it.x, it.y, w, hh, ((it.rot || 0) * Math.PI) / 180, 0, 7); c.fill(); });
          c.globalCompositeOperation = 'source-over';
        }
        const show = (it) => {
          if (!near(it) || buried(p, it)) return;
          const now = (it.wire || it.auto) && !isLit(it, rig) ? undefined : t; // luminária sem energia não se mexe
          c.imageSmoothingEnabled = !isSprite(it) || scale < CELL;
          c.globalAlpha = secret(it) ? 0.45 : it.hide ? 0.6 : 1; // hide: um token que se esconde
          drawItem(c, it, getImage, { gm: o.gm, plain: o.plain, wall: it.k === 'door' ? wallColor(p.rows, it) : '', t: now, fit: fits.get(it), who: whoOf(it), see: it.k === 'door' && p.holes.includes(it) });
          soon(restOf(it, now));
        };
        const zones = p.visible.filter((it) => it.k === 'area'); // a fumaça cobre as peças; o entulho e o perigo ficam no chão
        const onTop = (it) => (art().AREAS && (art().AREAS[it.t] || {}).over) || false;
        zones.forEach((it) => { if (!onTop(it)) show(it); });
        p.visible.forEach((it) => { if (it.k !== 'area') show(it); });
        zones.forEach((it) => { if (onTop(it)) show(it); });
        c.globalAlpha = 1;
        if (p.peek) c.restore();
        if (apart) { page.setTransform(1, 0, 0, 1, 0, 0); page.globalAlpha = p.alpha; page.drawImage(sheet, 0, 0); page.globalAlpha = 1; }
      });
      if (passes.length && passes[passes.length - 1].order < floor.order) veil(passes[passes.length - 1].order, floor.order);
      ground.trim(side, frame);

      soon(paintLight(page, scene, passes, area, side, place, o, t));
      if (o.veil) o.veil(page, area, side, place);
      (o.lids || []).forEach(({ lid, look, alpha }) => {
        page.setTransform(side, 0, 0, side, ox, oy);
        page.globalAlpha = alpha;
        const night = o.dark === undefined ? scene.dark : o.dark;
        alt().paintLid(page, lid, look, night > 0 ? shadeColor(Math.min(0.85, night)) : '');
        page.globalAlpha = 1;
      });
      (o.over || []).forEach(({ it, alpha, dim }) => {
        if (!near(it)) return;
        page.setTransform(side, 0, 0, side, ox, oy);
        page.globalAlpha = alpha;
        page.imageSmoothingEnabled = !isSprite(it) || scale < CELL;
        if (dim) drawVeiled(page, it); else { drawItem(page, it, getImage, { who: whoOf(it), t }); soon(restOf(it, t)); }
        page.globalAlpha = 1;
      });
      if (shrink) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'medium';
        ctx.drawImage(whole, x0 + area.x0 * scale, y0 + area.y0 * scale, (area.x1 - area.x0) * scale, (area.y1 - area.y0) * scale);
      }

      ctx.setTransform(scale, 0, 0, scale, x0, y0);
      if (o.gm && !o.plain) passes.forEach((p) => { if (p.order === floor.order) p.visible.filter((it) => it.k === 'light' && !rig.tokens.has(it.on)).forEach((l) => {
        ctx.fillStyle = isLit(l, rig) && !l.gloom ? l.color : '#3b4352'; ctx.strokeStyle = '#000000'; ctx.lineWidth = 1.5 * px;
        ctx.beginPath(); ctx.arc(l.x, l.y, 7 * px, 0, 7); ctx.fill(); ctx.stroke();
      }); });
      if (o.gm && !o.plain && scale >= 14 * ratio) passes.forEach((p) => { if (p.order === floor.order) p.visible.forEach((it) => { if (secret(it) && near(it) && it.k !== 'entry') drawMark(ctx, it, px, 'veil', true); }); }); // de longe ela taparia a peça
      if (o.badge) passes.forEach((p) => { if (p.order === floor.order) p.visible.forEach((it) => { const kind = near(it) && o.badge(it); if (kind) drawMark(ctx, it, px, kind); }); });
      if (!o.plain) {
        const taken = [];
        passes.forEach((p) => p.visible.filter((it) => it.k === 'token' && near(it) && !(p.hides && p.hides(Math.floor(it.x), Math.floor(it.y)))).forEach((it) => {
          const who = whoOf(it);
          ctx.globalAlpha = secret(it) ? 0.5 : 1;
          drawTokenLabel(ctx, it, px, who, o.t, taken, alt().overOf(scene, it), o.gm);
          if (who && who.turn && o.t !== undefined) soon(4 - (o.t % 4));
        }));
        (o.over || []).forEach(({ it, dim, rise }) => { if (rise && near(it)) { ctx.globalAlpha = 1; drawTokenLabel(ctx, dim ? { k: 'token', x: it.x, y: it.y, size: it.size } : it, px, dim ? null : whoOf(it), o.t, taken, rise); } });
        ctx.globalAlpha = 1;
      }
      return next;
    };

    function wallColor(rows, it) { // a moldura da porta acompanha a parede em que ela está
      const cell = doorCells(it)[0];
      const ch = cell ? cellAt(rows, cell[0], cell[1]) : '';
      return isWall(ch) && art().WALLS[ch] ? art().WALLS[ch].color : '';
    }
    function poolsOf(rows) { // lava, Éter e os pisos seus que brilham sozinhos: uma mancha pequena a cada duas casas
      if (!glowing.has(rows)) {
        const list = [];
        const shine = (x, y) => (art().FLOORS[cellAt(rows, x, y)] || {}).shine;
        rows.forEach((r, y) => { if (/[qs\ue000-\uefff]/.test(r)) for (let x = 0; x < r.length; x++) if (r[x] !== EMPTY && shine(x, y) && ((x + y) % 2 === 0 || !(shine(x - 1, y) || shine(x + 1, y)))) list.push([x + 0.5, y + 0.5, shine(x, y)]); });
        glowing.set(rows, { list });
      }
      return glowing.get(rows);
    }

    function shadeColor(dark) { // de noite: azulado
      return 'rgb(' + [0.07, 0.09, 0.17].map((t) => Math.round(255 * (1 - dark * (1 - t)))).join(',') + ')';
    }
    function hexOf(rgb) { return '#' + rgb.match(/\d+/g).map((v) => Number(v).toString(16).padStart(2, '0')).join(''); }
    // Da parte à vista, a que tem blocos ou luz. Fora dela o mapa de luz seria liso, e refazer ele a cada passo da vista custa caro
    function zoneOf(scene, plan, area) {
      const e = extentOf(scene);
      const box = plan.reduce((q, l) => l.lit.concat(l.pools.map(([x, y]) => ({ x, y, r: 2 }))).reduce((o, { x, y, r }) => join(o, { x0: x - r, y0: y - r, x1: x + r, y1: y + r }), q), { x0: e.x, y0: e.y, x1: e.x + e.w, y1: e.y + e.h });
      const [across, down] = [(n) => clamp(n, area.x0, area.x1), (n) => clamp(n, area.y0, area.y1)];
      const zone = { x0: across(Math.floor(box.x0 / 4) * 4), y0: down(Math.floor(box.y0 / 4) * 4), x1: across(Math.ceil(box.x1 / 4) * 4), y1: down(Math.ceil(box.y1 / 4) * 4) }; // de quatro em quatro, para mudar pouco
      return zone.x1 > zone.x0 && zone.y1 > zone.y0 ? zone : { x0: area.x0, y0: area.y0, x1: area.x0 + 1, y1: area.y0 + 1 }; // só espaço livre à vista
    }

    /* A luz de cada desenho para nas paredes da altura dele, e os andares de cima tapam a que vem de baixo.
       Devolve em quantos instantes ela muda, ou 0 */
    function paintLight(ctx, scene, passes, area, scale, place, o, t) {
      const rig = rigOf(scene);
      const dim = o.soft || (o.gm && o.dimDark) ? 0.65 : 1; // quem mestra enxerga um pouco no escuro
      const dark = o.soft ? Math.min(scene.dark, 0.7) : (o.dark === undefined ? scene.dark : o.dark) * dim; // e numa prévia o mapa aparece até no apagão
      const inView = (x, y, r) => x + r > area.x0 && x - r < area.x1 && y + r > area.y0 && y - r < area.y1;
      let next = 0;
      const plan = passes.map((p) => {
        const night = p.items.filter((it) => it.k === 'area' && it.t === 'dark' && !it.off); // a escuridão apaga as luzes de dentro, menos a que alguém carrega
        const inside = (l) => night.some((it) => cellsOf(it).has(Math.floor(l.x), Math.floor(l.y)));
        const all = lampsOf(p.visible, rig, t).filter((l) => l.gloom || !inside(l)).concat(carried(rig, p.floors, t, o.lift).filter((l) => o.gm || !l.by.hidden || (o.own && o.own(l.by))), (o.glow || []).filter((l) => p.floors.includes(l.f))).filter((l) => inView(l.x, l.y, l.r));
        const lit = all.filter((l) => !l.gloom);
        const gloom = all.filter((l) => l.gloom);
        if (t !== undefined && all.some((l) => l.anim)) next = 1 - (t % 1);
        const glowed = poolsOf(p.rows);
        const pools = glowed.list.filter(([x, y]) => inView(x, y, 2) && !(p.hides && p.hides(Math.floor(x), Math.floor(y))));
        return { p, lit, pools, glowed, gloom, night };
      });
      const indoor = dark < 1 ? alt().indoorOf(scene, passes) : []; // embaixo de um teto não entra a luz do dia
      const shaded = dark > 0 || indoor.length > 0 || plan.some((l) => l.gloom.length || l.night.length);
      if (!shaded && plan.every((l) => !l.lit.length && !l.pools.length)) return next;
      const zone = scene.blocks ? zoneOf(scene, plan, area) : area;
      let q = scale >= CELL ? CELL : scale >= 8 ? 8 : 4; // resolução do mapa de luz, em pixels por casa
      while (q > 1 && (zone.x1 - zone.x0) * (zone.y1 - zone.y0) * q * q > 4e6) q /= 2; // de muito longe, menos detalhe
      const [w, hh] = [(zone.x1 - zone.x0) * q, (zone.y1 - zone.y0) * q];
      plan.forEach((l) => { const same = passes.filter((p) => p.order === l.p.order); l.beams = l.lit.length ? castAll(l.p.order, same, l.lit) : []; l.shadows = l.gloom.length ? castAll(l.p.order, same, l.gloom, shadeColor(dim)) : []; });
      const from = plan.findIndex((l) => l.lit.length || l.pools.length); // andares que só tapam a luz de quem tem luz embaixo
      const now = [zone.x0, zone.y0, w, hh, q, dark, o.recall ? mark(o.recall) : 0, indoor.map((k) => k.n)].concat(plan.map((l, i) => [i > from && from >= 0 ? mark(l.p.cover) + '/' + l.p.alpha : '', l.pools.length ? mark(l.glowed) : 0].concat(l.beams.map((b, j) => b.n + '*' + (l.lit[j].beat || 1)), l.shadows.map((b) => b.n), l.night.map((it) => [it.x, it.y, it.cells])).join(' '))).join('|');
      if (glow !== now) mixLight(plan, zone, q, w, hh, dark, dim, shaded, o.recall, indoor);
      glow = now;
      const [a, b] = place(zone.x0, zone.y0);
      const [c, d] = place(zone.x1, zone.y1);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.imageSmoothingEnabled = scale < CELL;
      if (shaded) { // o escuro multiplica a cena: noite azulada, com as luzes por cima
        ctx.globalCompositeOperation = 'multiply';
        ctx.drawImage(shade, a, b, c - a, d - b);
        if (zone !== area) { // em volta não chega luz nenhuma: é o escuro liso
          const [left, top] = place(area.x0, area.y0);
          const [right, low] = place(area.x1, area.y1);
          ctx.fillStyle = shadeColor(dark);
          [[left, top, right, b], [left, d, right, low], [left, b, a, d], [c, b, right, d]].forEach(([x, y, X, Y]) => { if (X > x && Y > y) ctx.fillRect(x, y, X - x, Y - y); });
        }
      }
      ctx.globalCompositeOperation = 'lighter'; // e um véu de cor em volta de cada luz
      ctx.globalAlpha = dark > 0 ? 0.16 : 0.22;
      ctx.drawImage(glowMap, a, b, c - a, d - b);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      return next;
    }

    // O desenho de cada luz, já cortado pelas paredes. Só refaz a luz que mudou ou que teve algo mudado em volta
    function castAll(order, same, lit, black) { // same: os desenhos desta altura. black: a cor do escuro, para as fontes que apagam
      const list = [].concat(...same.map((p) => p.items.filter((it) => it.k === 'door' || it.k === 'wall' || (it.k === 'area' ? it.t === 'wall' : blocksLight(it)))));
      let barrier = barriers.get(order);
      if (!barrier || barrier.parts.length !== same.length || same.some((p, i) => p.rows !== barrier.parts[i]) || barrier.list.length !== list.length || list.some((it, i) => it !== barrier.list[i])) {
        barrier = { parts: same.map((p) => p.rows), list, n: ++marks, walls: blockersOf({ rows: same.length > 1 ? overlay(same.map((p) => p.rows)) : same[0].rows }, list) };
        barriers.set(order, barrier);
      }
      const { walls } = barrier;
      const got = lit.map((l) => {
        const key = [order, l.x, l.y, l.r, l.c, l.p, l.core, l.span, l.span ? l.turn : '', black].join('|');
        const old = beams.get(l.id);
        if (old && old.key === key && old.seen === barrier.n) return old;
        const [x1, y1, x2, y2] = [Math.floor(l.x - l.r) - 1, Math.floor(l.y - l.r) - 1, Math.ceil(l.x + l.r) + 1, Math.ceil(l.y + l.r) + 1];
        const sign = walls.sign(x1, y1, x2, y2);
        if (old && old.key === key && old.sign === sign) { old.seen = barrier.n; return old; }
        const base = halo(l.r, black ? hexOf(black) : l.c, l.p, black ? l.r * 0.7 : l.core, Boolean(black));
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
        if (l.span) { // um cone
          c.beginPath(); c.moveTo(base.width / 2, base.height / 2); c.arc(base.width / 2, base.height / 2, base.width, l.turn - l.span / 2, l.turn + l.span / 2); c.closePath(); c.clip();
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
    function mixLight(plan, area, q, w, hh, dark, dim, shaded, recall, indoor) {
      [glowMap, shade].forEach((cv) => { if (cv.width !== w || cv.height !== hh) { cv.width = w; cv.height = hh; } });
      const g = glowMap.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'source-over';
      g.clearRect(0, 0, w, hh);
      g.imageSmoothingEnabled = q < CELL;
      const stamp = (cv, x, y) => { const R = cv.width / CELL / 2; g.drawImage(cv, Math.round((x - R - area.x0) * q), Math.round((y - R - area.y0) * q), R * 2 * q, R * 2 * q); };
      let any = false;
      plan.forEach((l, i) => {
        const { peek } = i ? plan[i - 1].p : {}; // do que está embaixo do mais baixo, só passa a luz das aberturas
        if (any) {
          g.globalCompositeOperation = peek && !l.p.peek ? 'destination-in' : 'destination-out';
          g.globalAlpha = l.p.alpha;
          g.setTransform(q, 0, 0, q, -area.x0 * q, -area.y0 * q);
          g.fill(peek && !l.p.peek ? peek.path : l.p.cover.shape.path);
          g.setTransform(1, 0, 0, 1, 0, 0);
        }
        any = any || Boolean(l.lit.length || l.pools.length);
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = 1;
        l.pools.forEach(([x, y, c]) => stamp(halo(2, c, 0.42), x, y));
        l.lit.forEach((k, i) => { g.globalAlpha = k.beat || 1; stamp(l.beams[i].cv, k.x, k.y); }); // a luz pisca junto com o desenho
      });
      g.globalAlpha = 1;
      if (!shaded) return;
      const s = shade.getContext('2d');
      s.globalCompositeOperation = 'source-over';
      s.fillStyle = shadeColor(dark);
      s.fillRect(0, 0, w, hh);
      if (indoor.length) {
        s.setTransform(q, 0, 0, q, -area.x0 * q, -area.y0 * q);
        s.fillStyle = shadeColor(dim);
        indoor.forEach((k) => s.fill(k.path));
        s.setTransform(1, 0, 0, 1, 0, 0);
      }
      s.imageSmoothingEnabled = q < CELL;
      plan.forEach((l) => { // áreas de escuridão e fontes que apagam
        s.fillStyle = shadeColor(dim);
        l.night.forEach((it) => cellsOf(it).rects.forEach(([x, y, a, b]) => s.fillRect((x - area.x0) * q, (y - area.y0) * q, a * q, b * q)));
        l.shadows.forEach((b, i) => { const [k, R] = [l.gloom[i], b.cv.width / CELL / 2]; s.drawImage(b.cv, Math.round((k.x - R - area.x0) * q), Math.round((k.y - R - area.y0) * q), R * 2 * q, R * 2 * q); });
      });
      s.globalCompositeOperation = 'lighter';
      s.drawImage(glowMap, 0, 0);
      if (!recall) return;
      s.globalCompositeOperation = 'source-over';
      s.globalAlpha = 0.45;
      s.imageSmoothingEnabled = false;
      s.drawImage(recall.cv, (recall.box.x - area.x0) * q, (recall.box.y - area.y0) * q, recall.box.w * q, recall.box.h * q);
      s.globalAlpha = 1;
    }
  }

  // Imagem do mapa visto da altura de um andar, sem marcas de edição (miniatura, prévia e "Baixar imagem"). s: pixels por casa. box: só esse
  // pedaço. soft: numa miniatura, o escuro não esconde o mapa
  function snapshot(scene, floorId, s, getImage, opts) {
    const floor = scene.floors.find((f) => f.id === floorId) || scene.floors[0];
    const o = opts || {};
    const b = o.box || boxFrom({ x0: 0, y0: 0, x1: sizeOf(floor).cols, y1: sizeOf(floor).rows });
    const cv = o.target || document.createElement('canvas');
    cv.width = Math.round(b.w * s);
    cv.height = Math.round(b.h * s);
    createPainter(getImage)(cv.getContext('2d'), scene, { view: { x: -b.x * s, y: -b.y * s, s }, floorId: floor.id, plain: true, now: true, noGrid: o.noGrid, only: o.only, gm: o.gm, soft: o.soft, edge: [b.x, b.y, b.x + b.w, b.y + b.h] });
    return cv;
  }

  /* ---------- 12. IMPORTAR DO DUNGEONDRAFT (Universal VTT: .dd2vtt, .uvtt, .df2vtt) ----------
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

  /* ---------- 13. DADOS ---------- */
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
    EMPTY, MIN_SIDE, MAX_SIDE, SPACE, HOME, PATCH, MAX_FLOORS, LIMITS,
    clamp, isFloor, isWall, defOf, wallOf, isSprite, emptyRows, sizeOf, cellAt, paintedIn, filled, sameRows, fillRect, strokeRect, paintLine, outsideOf, wallAround, unwall, flood, dress, upgrade, fromEmoji,
    BAYER, TOUCH, brightAt, cellsOf, cellsFrom, heartOf, movedBy, relink, blocksLight, rigOf, lampsOf, carried,
    looksWall, tokenRadius, cellsBetween, paceOf, wholeWay, turns, looks, worn, figureOf, facing, spanOf, drawnOf, boundsOf, slide, hits, lineFrom, bandOf, homeLayer, sortedItems, structureFrom, doorCells, pieceItem, turnItems, turnPart, turnScene, alignStairs, reframe, contentBox,
    autoName, areaOf, areaFrom, shiftArea, contour, buildingAt, overlay, ground, heights, groupOf, inScope, isHidden, covers, bgBox, stackOf, floorAt, landing, shellOf, within, footprint, raise, tidy, gridFrom,
    framesOf, blocksOf, blockAt, inBox, shiftBox, overlaps, cropScene, clearBox, pasteBox, wipe, withoutHidden, extentOf, reachOf, viewOf, trim, floorInFrame, packRows, readRows,
    fitSide, slimItem, fullItem, packScene, openScene, sourcesOf, snap, isHex, byCells, gridPath, strokeGrid, imageCache, isCrisp, shotOf, reel, motionOf, drawImageAt, createPainter, snapshot, drawItem, readVtt, rollDice
  };
})();
