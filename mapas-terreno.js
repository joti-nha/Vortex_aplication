/* =====================================================================
   VORTEX | mapas-terreno.js
   Chão e paredes prontos para o mapa. Aqui cada piso e cada parede muda de forma
   conforme os vizinhos: mistura entre pisos, margens, cantos e emendas saem sozinhos,
   sem ninguém escolher peça de borda. As cores e o desenho de uma casa de cada material
   são do mapas-arte.js, seções 2 e 3.
   Só é baixado quando alguém abre a aba Mapas (quem pede é o mapas.js).
   Índice: 1 Ladrilhos · 2 Que piso aparece em cada pixel · 3 Chão · 4 Paredes · 5 Miniatura
   ===================================================================== */
(function () {
  'use strict';

  const ART = window.VORTEX_MAPAS_ARTE;
  const { SIDE, FLOORS, WALLS, isFloor, isWall, canvas, paintOn, pack } = ART;
  const { K, SHADE, r, oval, tom, hash } = ART.brush;
  const VOID = '#0b0e14';
  const floorOf = (ch) => FLOORS[ch] || FLOORS.a;
  const wallOf = (ch) => WALLS[ch] || WALLS.A;
  const HALF = SIDE / 2;

  /* ---------- 1. LADRILHOS ---------- */
  const tiles = new Map();
  function tile(ch, x, y, shot) { // desenho pronto da casa, guardado: um mapa inteiro sai de umas 200 imagens pequenas. shot: o quadro de um piso que se mexe
    const f = floorOf(ch);
    const px = f.per ? f.per[0] : 1;
    const py = f.per ? f.per[1] : 1;
    const k = Math.floor(hash(x, y, 99) * f.n);
    const mx = x % px;
    const my = y % py;
    const key = ch + mx + my + k + (shot ? ' ' + shot : '');
    if (!tiles.has(key)) {
      const cv = canvas(SIDE, SIDE);
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      paintOn(ctx, 0, false, () => f.paint(mx + px * (k * 5 + 1), my + py * (k * 3 + 2)), shot);
      tiles.set(key, { cv, px: new Uint32Array(ctx.getImageData(0, 0, SIDE, SIDE).data.buffer) });
    }
    return tiles.get(key);
  }
  // Rachaduras: cada uma é uma lista de [x, y, largura, altura], que também sai espelhada
  const CRACKS = [[[4, 3, 1, 4], [5, 7, 3, 1], [8, 8, 1, 3]], [[11, 2, 1, 3], [9, 5, 2, 1], [8, 6, 1, 4], [6, 10, 2, 1]], [[3, 11, 4, 1], [7, 10, 3, 1], [10, 8, 1, 2]], [[6, 5, 1, 2], [7, 7, 4, 1], [11, 8, 1, 1]], [[2, 6, 5, 1], [7, 7, 1, 2], [8, 9, 5, 1], [9, 5, 1, 2]], [[10, 3, 1, 2], [9, 5, 1, 3], [8, 8, 1, 2], [9, 10, 3, 1]]];
  function crack(ch, x, y) { // sorteada casa por casa, fora do ladrilho, para não repetir em fileira
    const { wear } = floorOf(ch);
    if (!wear || hash(x, y, 8) >= wear[0]) return;
    const look = Math.floor(hash(x, y, 9) * CRACKS.length * 4);
    CRACKS[look >> 2].forEach(([a, b, w, h]) => r(x * SIDE + (look & 1 ? 16 - a - w : a), y * SIDE + (look & 2 ? 16 - b - h : b), w, h, wear[1]));
  }
  const PATTERN = [4, 4]; // de quantas em quantas casas o topo da parede se repete. Um desenho seu repete na medida dele (per)
  const patterns = new Map();
  function pattern(ch, shot) {
    const key = ch + (shot || '');
    if (!patterns.has(key)) {
      const w = wallOf(ch);
      const [nx, ny] = w.per || PATTERN;
      const cv = canvas(SIDE * nx, SIDE * ny);
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { ctx.save(); ctx.beginPath(); ctx.rect(x * SIDE, y * SIDE, SIDE, SIDE); ctx.clip(); ctx.translate(x * SIDE, y * SIDE); paintOn(ctx, 0, false, () => (w.deco ? w.deco(x, y) : r(0, 0, 16, 16, w.color)), shot); ctx.restore(); }
      patterns.set(key, { w: cv.width, h: cv.height, px: new Uint32Array(ctx.getImageData(0, 0, cv.width, cv.height).data.buffer), hi: pack(tom(w.color, 0.35)), lo: pack(tom(w.color, -0.35)) });
    }
    return patterns.get(key);
  }
  // Mistura duas cores em número. a: quanto da segunda, de 0 a 256
  const blend = (p, q, a) => ((((p & 0xff00ff) * (256 - a) + (q & 0xff00ff) * a) >>> 8) & 0xff00ff) + ((((p & 0xff00) * (256 - a) + (q & 0xff00) * a) >>> 8) & 0xff00) + 0xff000000;

  /* ---------- 2. QUE PISO APARECE EM CADA PIXEL ----------
     Piso feito (concreto, madeira, azulejo...) termina reto, na linha da casa. Piso natural (spill) e líquido têm borda de
     terreno: em volta de cada canto da grade, os quatro vizinhos dividem os pixels, e quem tem mais peso ali fica com o pixel.
     Assim os cantos saem redondos, e um ruído suave entorta a linha. O de rank maior passa por cima. */
  const [MADE, WILD, WET] = [1, 2, 3];
  // Pelo código da letra de cada piso. 0 é o vazio
  const KIND = new Uint8Array(65536);
  const RANK = new Float32Array(65536);
  const SWAY = new Float32Array(65536); // quanto a borda entorta
  const CLEAR = new Uint8Array(65536); // deixa ver o andar de baixo
  const rims = {}; // piso natural: a cor da beirada na luz e na sombra
  const curbs = {};
  function enrol(ch) {
    const [i, f] = [ch.charCodeAt(0), FLOORS[ch]];
    KIND[i] = f.liquid ? WET : f.spill ? WILD : MADE;
    RANK[i] = f.rank;
    SWAY[i] = f.sway || 0.13;
    CLEAR[i] = f.see ? 1 : 0;
    rims[i] = f.spill && f.spill.map((q) => pack(q));
    curbs[i] = f.curb && pack(f.curb);
  }
  Object.keys(FLOORS).forEach(enrol);
  const GROW = 0.09; // quanto o piso natural avança sobre o vizinho, em casas
  // Ruído suave de -1 a 1. Repete de 256 em 256 pixels
  const NOISE = (() => {
    const out = new Float32Array(65536);
    [[8, 0.72], [4, 0.42]].forEach(([step, power], n) => {
      const size = 256 / step;
      const at = (x, y) => hash(x % size, y % size, 201 + n) * 2 - 1;
      const soft = Array.from({ length: step }, (_, i) => { const t = (i + 0.5) / step; return t * t * (3 - 2 * t); });
      for (let b = 0; b < size; b++) for (let a = 0; a < size; a++) {
        const [p, q, s, t] = [at(a, b), at(a + 1, b), at(a, b + 1), at(a + 1, b + 1)];
        for (let j = 0; j < step; j++) for (let i = 0; i < step; i++) out[(b * step + j) * 256 + a * step + i] += ((p + (q - p) * soft[i]) * (1 - soft[j]) + (s + (t - s) * soft[i]) * soft[j]) * power;
      }
    });
    return out;
  })();
  const noise = (u, v) => NOISE[((v & 255) << 8) | (u & 255)];

  /* Piso que aparece embaixo da parede e da porta: em cada quarto da casa, o do vizinho daquele lado */
  const AROUND = [[0, 1], [0, -1], [-1, 0], [1, 0], [-1, 1], [1, 1], [-1, -1], [1, -1]];
  function floorUnder(rows, x, y) {
    for (const [a, b] of AROUND) { const ch = rows[y + b] && rows[y + b][x + a]; if (ch && isFloor(ch)) return ch; }
    return '';
  }
  // Onde o mapa acaba: [x0, y0, x1, y1]. É a borda das linhas ou, na imagem de um bloco só, a caixa dele
  const edgeOf = (o) => o.edge || [0, 0, o.rows[0].length, o.rows.length];
  function quarter(rows, x, y, a, b, [x0, y0, x1, y1]) { // a e b: 0 é o lado esquerdo ou de cima da casa; 1, o outro
    if (x < x0) { x = x0; a = 0; } else if (x >= x1) { x = x1 - 1; a = 1; } // fora do mapa, a borda continua igual
    if (y < y0) { y = y0; b = 0; } else if (y >= y1) { y = y1 - 1; b = 1; }
    const ch = rows[y][x];
    if (isFloor(ch)) return ch;
    if (!isWall(ch)) return '';
    const raw = (i, j) => (y + j >= y0 && y + j < y1 && x + i >= x0 && x + i < x1 ? rows[y + j][x + i] : '');
    const [sx, sy] = [a ? 1 : -1, b ? 1 : -1];
    const near = [raw(sx, 0), raw(0, sy), raw(sx, sy)];
    return near.slice(0, 2).find(isFloor) || (near.every(isWall) ? floorUnder(rows, x, y) || (wallOf(ch).leaves ? 'n' : '') : near.slice(0, 2).every(isWall) && isFloor(near[2]) ? near[2] : '');
  }

  /* O piso de cada pixel das casas x0,y0 a x0+nx,y0+ny, com meia casa de sobra em volta: { px: códigos das letras (0 é o vazio),
     wide, busy: o que se encontra em cada casa (0 é piso liso), at(x, y, a, b): o piso de um quarto de casa } */
  const [DRY, SOAKED, MADES, WETS] = [1 << MADE | 1 << WILD, 1 << WET, 16, 32]; // bits de busy: tem piso seco, tem líquido, tem dois pisos feitos, tem dois líquidos
  function landOf(rows, x0, y0, nx, ny, edge) {
    const wide = (nx + 1) * SIDE;
    const px = new Uint16Array(wide * (ny + 1) * SIDE);
    const busy = new Uint8Array(nx * ny);
    const across = (nx + 2) * 2;
    const parts = new Uint16Array(across * (ny + 2) * 2); // o piso de cada quarto de casa
    for (let y = 0; y < ny + 2; y++) for (let x = 0; x < nx + 2; x++) {
      const [i, j] = [x + x0 - 1, y + y0 - 1];
      const ch = i >= edge[0] && j >= edge[1] && i < edge[2] && j < edge[3] ? rows[j][i] : '';
      const plain = ch && isFloor(ch) ? ch.charCodeAt(0) : 0;
      for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) parts[(y * 2 + b) * across + x * 2 + a] = plain || quarter(rows, i, j, a, b, edge).charCodeAt(0) || 0;
    }
    for (let y = 0; y <= ny; y++) for (let x = 0; x <= nx; x++) { // cada canto da grade, com as quatro casas em volta dele
      const i = (y * 2 + 1) * across + x * 2 + 1;
      const four = [parts[i], parts[i + 1], parts[i + across], parts[i + across + 1]];
      const start = y * SIDE * wide + x * SIDE;
      if (four[0] === four[1] && four[0] === four[2] && four[0] === four[3]) {
        for (let j = 0; j < SIDE; j++) px.fill(four[0], start + j * wide, start + j * wide + SIDE);
        continue;
      }
      const list = Array.from(new Set(four));
      const two = (kind) => list.filter((q) => KIND[q] === kind).length > 1;
      const bits = list.reduce((sum, q) => sum | 1 << KIND[q], (two(MADE) && MADES) | (two(WET) && WETS));
      for (let b = y - 1; b <= y; b++) for (let a = x - 1; a <= x; a++) if (a >= 0 && b >= 0 && a < nx && b < ny) busy[b * nx + a] |= bits;
      share(four, px, start, wide, (x + x0) * SIDE - HALF, (y + y0) * SIDE - HALF);
    }
    return { px, wide, busy, at: (x, y, a, b) => parts[((y - y0 + 1) * 2 + b) * across + (x - x0 + 1) * 2 + a] };
  }
  const order = (list) => Array.from(new Set(list)).sort((a, b) => RANK[b] - RANK[a]);
  // Peso das quatro casas em cada pixel em volta de um canto. bend: quanto maior, mais fechado sai o canto
  const weights = (bend) => {
    const soft = (i) => Math.max(0, Math.min(1, 0.5 + ((i + 0.5) / SIDE - 0.5) * bend));
    const out = new Float32Array(SIDE * SIDE * 4);
    for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) [(1 - soft(i)) * (1 - soft(j)), soft(i) * (1 - soft(j)), (1 - soft(i)) * soft(j), soft(i) * soft(j)].forEach((w, k) => { out[(j * SIDE + i) * 4 + k] = w; });
    return out;
  };
  const ROUND = weights(1);
  const TIGHT = weights(1.6); // perto de piso feito
  function share(four, px, start, wide, u0, v0) { // divide os 16 × 16 pixels em volta de um canto
    const w = four.some((q) => KIND[q] === MADE) ? TIGHT : ROUND;
    const plans = four.map((me) => { // quem está no vazio não entra na conta: vale o piso da própria casa
      if (!me) return null;
      const all = four.map((q) => q || me);
      const flags = (test) => all.reduce((sum, q, k) => (test(q) ? sum | 1 << k : sum), 0);
      const wild = order(all.filter((q) => KIND[q] === WILD)).map((q) => [q, flags((o) => KIND[o] === WILD && RANK[o] >= RANK[q])]); // do mais alto para o mais baixo: quem passa por cima leva o pixel
      const wet = order(all.filter((q) => KIND[q] === WET)).map((q) => [q, flags((o) => o === q)]);
      return { me, all, wild, wet, only: all.every((q) => KIND[q] === MADE) };
    });
    const sum = (at, set) => (set & 1 && w[at]) + (set & 2 && w[at + 1]) + (set & 4 && w[at + 2]) + (set & 8 && w[at + 3]);
    for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) {
      const p = plans[(j >> 3) * 2 + (i >> 3)];
      if (!p) continue;
      const at = (j * SIDE + i) * 4;
      const n = p.only ? 0 : noise(u0 + i, v0 + j);
      const top = p.wild.length && p.wild.find(([q, set]) => sum(at, set) > 0.5 - GROW + n * SWAY[q]);
      let ch = top ? top[0] : p.me;
      if (!top && KIND[ch] === WILD) { // canto que o piso natural perdeu: fica com o vizinho mais perto
        let best = -1;
        for (let k = 0; k < 4; k++) if (KIND[p.all[k]] !== WILD && w[at + k] > best) { best = w[at + k]; ch = p.all[k]; }
      }
      if (p.wet.length > 1 && KIND[ch] === WET) { // raso e fundo também se misturam: ganha quem tem mais peso
        let best = -9;
        p.wet.forEach(([q, set], k) => { const much = sum(at, set) - (k ? 0 : n * 0.4); if (much > best) { best = much; ch = q; } });
      }
      px[start + j * wide + i] = ch;
    }
  }

  /* ---------- 3. CHÃO ----------
     Desenha as casas x0,y0 a x0+nx,y0+ny do andar no contexto out, com a casa x0,y0 em 0,0.
     o: { rows, gaps: casas com porta ("x,y"), bare: vazio transparente, stars: vazio com estrelas, edge: veja edgeOf,
     shots: { letra: o quadro dela }, do que se mexe } */
  function paintGround(out, o, x0, y0, nx, ny) {
    const { rows } = o;
    nx = Math.min(nx, rows[0].length - x0);
    ny = Math.min(ny, rows.length - y0);
    const edge = edgeOf(o);
    const land = landOf(rows, x0, y0, nx, ny, edge);
    const cell = (x, y) => (x >= edge[0] && y >= edge[1] && x < edge[2] && y < edge[3] ? rows[y][x] : '');
    const shotOf = (ch) => (o.shots && o.shots[ch]) || 0;
    const cut = (ch, x, y) => tile(ch, x, y, shotOf(ch));
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) if (seen(cell, x + x0, y + y0)) land.busy[y * nx + x] |= 1;
    out.save();
    out.translate(-x0 * SIDE, -y0 * SIDE);
    paintOn(out, 0, false, () => {
      const each = (fn) => { for (let y = y0; y < y0 + ny; y++) for (let x = x0; x < x0 + nx; x++) fn(x, y); };
      const nothing = (X, Y, w, h, x, y) => {
        if (o.bare) return;
        r(X, Y, w, h, VOID);
        if (o.stars) for (let i = 0; i < 3; i++) if (hash(x * 3 + i, y, 81) > 0.62) { const a = Math.floor(hash(x, y * 3 + i, 82) * w); const b = Math.floor(hash(x + i, y, 83) * h); r(X + a, Y + b, 1, 1, hash(i, x + y * 5, 84) > 0.75 ? '#dfe6ee' : '#4a5668'); }
      };
      each((x, y) => {
        const [X, Y] = [x * SIDE, y * SIDE];
        const ch = land.at(x, y, 0, 0);
        const busy = land.busy[(y - y0) * nx + x - x0]; // estas saem pixel por pixel, em paintEdges
        if (!isWall(cell(x, y))) { if (!ch) nothing(X, Y, 16, 16, x, y); else if (!busy) { out.drawImage(cut(cell(x, y), x, y).cv, X, Y); crack(cell(x, y), x, y); } return; }
        for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) { // embaixo da parede e da porta, cada quarto mostra o piso do lado dele
          const q = land.at(x, y, a, b);
          if (!q) nothing(X + a * 8, Y + b * 8, 8, 8, x * 2 + a, y * 2 + b); else if (!busy) out.drawImage(cut(String.fromCharCode(q), x, y).cv, a * 8, b * 8, 8, 8, X + a * 8, Y + b * 8, 8, 8);
        }
      });
    });
    out.restore();
    paintEdges(out, land, x0, y0, nx, ny, cell, cut);
    out.save();
    out.translate(-x0 * SIDE, -y0 * SIDE);
    paintOn(out, 0, false, () => {
      for (let y = y0; y < y0 + ny; y++) for (let x = x0; x < x0 + nx; x++) if (!o.bare && !isFloor(cell(x, y)) && !isWall(cell(x, y))) brink(x, y, cell);
      for (let y = y0; y <= y0 + ny; y++) for (let x = x0; x <= x0 + nx; x++) stake(x, y, cell);
    });
    out.restore();
    paintWalls(out, o, x0, y0, nx, ny, land, edge, cell, shotOf);
  }

  // O que cada líquido faz com a beira. edge: a linha da margem · soak: a cor que a terra perto dele pega · far: até quantos pixels
  const SHORE = {
    o: { foam: '#a9dcf2', deep: '#1c5075', edge: '#22384a', soak: '#22384a', power: 74, far: 2 },
    p: { foam: '#5fb8d8', deep: '#0f2a45', edge: '#1a2c3d', soak: '#1a2c3d', power: 74, far: 2 },
    q: { foam: '#ffe08a', deep: '#8a2a16', edge: '#160c0a', soak: '#160c0a', power: 150, far: 4, spark: '#ff8a3c' },
    r: { foam: '#a5f5c1', deep: '#123f28', edge: '#12301f', soak: '#2f8a52', power: 80, far: 3 },
    s: { foam: '#e6d2ff', deep: '#2f1a63', edge: '#1f1242', soak: '#7a4cd0', power: 90, far: 3, spark: '#e6d2ff' }
  };
  const packed = (s) => { ['foam', 'deep', 'edge', 'soak', 'spark'].forEach((k) => { if (s[k]) s[k] = pack(s[k]); }); return s; };
  Object.values(SHORE).forEach(packed);
  const BLACK = pack('#05080e');
  const WHITE = pack('#ffffff');
  const GRASS = 'n'.charCodeAt(0);
  const GRATE = 'g'.charCodeAt(0);

  // Pinta, pixel por pixel, as casas em que dois pisos se encontram. cut: o desenho de um piso numa casa
  function paintEdges(out, land, x0, y0, nx, ny, cell, cut) {
    const { px, wide, busy } = land;
    if (!busy.some(Boolean)) return;
    const cv = canvas(nx * SIDE, ny * SIDE);
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(cv.width, cv.height);
    const to = new Uint32Array(img.data.buffer);
    // A quantos pixels, até max, está o primeiro que passa no teste: a distância × 2, mais 1 se ele está do lado da luz. 0 é nenhum
    const near = (i, max, test) => {
      for (let k = 1; k <= max; k++) {
        const s = k - 1;
        if (test(px[i - wide * k]) || test(px[i - k]) || (s && test(px[i - wide * s - s]))) return k * 2 + 1;
        if (test(px[i + wide * k]) || test(px[i + k]) || (s && (test(px[i + wide * s + s]) || test(px[i - wide * s + s]) || test(px[i + wide * s - s])))) return k * 2;
      }
      return 0;
    };
    const around = (i, k, test) => [px[i - wide * k], px[i - k], px[i + wide * k], px[i + k]].find(test) || 0; // o piso que passou no teste a essa distância
    const dry = (q) => KIND[q] === MADE || KIND[q] === WILD;
    const wet = (q) => KIND[q] === WET;
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      const has = busy[y * nx + x];
      if (!has) continue;
      const looks = {};
      const look = (code) => looks[code] || (looks[code] = cut(String.fromCharCode(code), x + x0, y + y0).px);
      const under = seen(cell, x + x0, y + y0);
      for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) {
        const at = (y * SIDE + j + HALF) * wide + x * SIDE + i + HALF;
        const me = px[at];
        if (!me) continue;
        const u = (x + x0) * SIDE + i;
        const v = (y + y0) * SIDE + j;
        const spot = j * SIDE + i;
        let q = look(me)[spot];
        if (CLEAR[me]) { to[(y * SIDE + j) * cv.width + x * SIDE + i] = q; continue; } // o vidro já vem com a moldura dele, e continua transparente
        if (KIND[me] === WET) {
          const s = SHORE[String.fromCharCode(me)];
          const bank = has & DRY ? near(at, 4, dry) : 0;
          if (bank) { // na margem: sombra do lado da luz, espuma do outro
            const [k, light] = [bank >> 1, bank & 1];
            if (k === 1) q = light ? s.deep : s.foam;
            else if (k === 2) q = light ? s.deep : blend(q, s.foam, 70);
            else if (k === 3 && light) q = blend(q, s.deep, 120);
            else if (noise(u * 3, v * 3) > 0.12) q = blend(q, s.foam, 120);
          } else if (has & WETS) { // raso e fundo: uma faixa de meio-tom na passagem
            const step = near(at, noise(u * 2 + 40, v * 2) > 0 ? 2 : 1, (o) => o !== me && wet(o)) >> 1;
            const other = step && around(at, step, (o) => o !== me && wet(o));
            if (other) q = blend(q, look(other)[spot], 128);
          }
          to[(y * SIDE + j) * cv.width + x * SIDE + i] = q;
          continue;
        }
        if (under && me === GRATE && (i % 4) && (j % 4)) q = blend(look(under.charCodeAt(0))[spot], BLACK, 90); // pela grade se vê o líquido
        const shore = has & SOAKED ? near(at, 4, wet) >> 1 : 0;
        if (shore) { // perto do líquido: a beira de piso feito tem quina, a de terra fica molhada, queimada ou tingida
          const s = SHORE[String.fromCharCode(around(at, shore, wet))] || SHORE.o;
          if (KIND[me] === MADE) q = shore === 1 ? blend(q, BLACK, 150) : shore === 2 ? blend(q, WHITE, 60) : shore <= s.far ? blend(q, s.soak, s.power >> 1) : q;
          else if (shore === 1) q = s.spark && noise(u * 5, v * 5) > 0.45 ? s.spark : s.edge;
          else if (shore <= s.far + (noise(u * 2, v * 2) > 0.2 ? 1 : 0)) q = blend(q, s.soak, Math.round(s.power * (1 - (shore - 2) / 4)));
        } else if (KIND[me] === WILD) { // beirada do piso natural: clara do lado da luz, escura do outro
          const lower = (o) => o && RANK[o] < RANK[me];
          if (lower(px[at + wide]) || lower(px[at + 1])) q = rims[me][1]; else if (lower(px[at - wide]) || lower(px[at - 1])) q = blend(q, rims[me][0], 200);
        }
        const over = (o) => KIND[o] === WILD && RANK[o] > RANK[me];
        if (over(px[at - wide]) || over(px[at - 1]) || over(px[at - wide - 1])) q = blend(q, BLACK, 104); // sombra de quem passa por cima
        if (has & MADES && KIND[me] === MADE) { // piso feito mais alto ao lado: meio-fio ou uma linha de sombra
          const higher = (o) => KIND[o] === MADE && RANK[o] > RANK[me];
          const k = near(at, 3, higher) >> 1;
          const curb = k && curbs[around(at, k, higher)];
          if (curb) q = k < 3 ? curb : blend(q, BLACK, 115); else if (k === 1) q = blend(q, BLACK, 102);
        }
        to[(y * SIDE + j) * cv.width + x * SIDE + i] = q;
      }
    }
    ctx.putImageData(img, 0, 0);
    out.drawImage(cv, 0, 0);
  }
  // Líquido que se vê por baixo de uma grade metálica: o que há na beira dela, a até 2 casas
  function seen(cell, x, y) {
    if (cell(x, y) !== 'g') return '';
    for (const k of [1, 2]) for (const [a, b] of AROUND.slice(0, 4)) if (SHORE[cell(x + a * k, y + b * k)] && (k === 1 || cell(x + a, y + b) === 'g')) return cell(x + a * k, y + b * k);
    return '';
  }
  // Beira do vazio: um palmo quebrado do piso, já no escuro
  function brink(x, y, cell) {
    AROUND.slice(0, 4).forEach(([dx, dy], side) => {
      const ch = cell(x + dx, y + dy);
      if (!isFloor(ch)) return;
      const { color, spill, liquid } = floorOf(ch);
      for (let i = 0; i < 16; i += 2) {
        const deep = spill || liquid ? 1 + Math.floor(hash(x * 16 + i, y * 4 + side, 97) * 4) : 1;
        const put = (from, size, tone) => (side < 2 ? r(x * SIDE + i, y * SIDE + (side ? from : 16 - from - size), 2, size, tone) : r(x * SIDE + (side === 3 ? 16 - from - size : from), y * SIDE + i, size, 2, tone));
        put(0, deep, tom(color, -0.45)); put(deep, 1, K); put(deep + 1, 2, tom(color, -0.78));
      }
    });
  }
  // Estaca do píer: nas pontas e a cada duas casas, onde o piso de madeira encontra um líquido
  function stake(x, y, cell) {
    const four = [cell(x - 1, y - 1), cell(x, y - 1), cell(x - 1, y), cell(x, y)];
    const wood = four.filter((ch) => ch === 'i').length;
    if (!wood || !four.some((ch) => SHORE[ch]) || (wood === 2 && (four[0] === four[1] ? x : y) % 2)) return;
    const [X, Y] = [x * SIDE, y * SIDE];
    r(X - 1, Y - 1, 5, 5, SHADE); r(X - 2, Y - 3, 4, 6, K); r(X - 3, Y - 2, 6, 4, K); r(X - 2, Y - 2, 4, 4, '#6d4527'); r(X - 2, Y - 2, 2, 2, '#a5754c');
  }

  /* ---------- 4. PAREDES ----------
     Uma máscara de pixels diz onde há parede. Dela saem o contorno, a luz, a sombra, a emenda entre dois materiais
     e o pé da parede, que reage ao piso: tufo de mato, areia encostada, espuma, clarão da lava. */
  const LIST = []; // na máscara, cada parede é o lugar dela nesta lista, contando do 1
  const PLACE = new Map(); // letra: esse número
  const ROUGH = [];
  const TALL = []; // o tamanho da sombra
  function enlist(ch) {
    if (!PLACE.has(ch)) PLACE.set(ch, LIST.push(ch));
    ROUGH[PLACE.get(ch) - 1] = WALLS[ch].rough ? 1 : 0;
    TALL[PLACE.get(ch) - 1] = WALLS[ch].up;
  }
  Object.keys(WALLS).forEach(enlist);
  const INK = pack(K);
  // O pé da parede em cada piso: cor por cima do contorno, cor no chão ao lado, quanto aparece (0 a 1) e se é em grãos soltos
  const FOOT = {};
  const stepOn = (ch, [over, beside, much, grain]) => { FOOT[ch.charCodeAt(0)] = { over: over ? pack(over) : 0, beside: pack(beside), soft: pack(beside, 150), much, grain }; };
  Object.entries({
    n: ['#2f6a3a', '#5fa457', 0.4, true], l: ['#5b4430', '#80654a', 0.45], m: ['#b89f70', '#d9c394', 0.6], k: ['#33303d', '#4b4858', 0.3, true], t: ['#5d5751', '#8b857c', 0.35, true],
    o: ['', '#a9dcf2', 0.75], p: ['', '#5fb8d8', 0.75], q: ['#a8391c', '#ffe08a', 0.85], r: ['#1d5a3a', '#a5f5c1', 0.75], s: ['#4a2c8a', '#e6d2ff', 0.8]
  }).forEach(([ch, foot]) => stepOn(ch, foot));
  function footAt(code, u, v, beside) { // cor do pé da parede neste pixel do mapa, ou 0
    const foot = FOOT[code];
    if (!foot) return 0;
    const luck = foot.grain ? hash(u, v, 131) : noise(u * 2 + 90, v * 2) * 0.6 + 0.5;
    return luck < (beside ? foot.much : foot.much * 0.7) ? (beside ? foot.beside : foot.over) : 0;
  }
  function pieceFoot(ch, u, v, beside) { // o mesmo no pé de uma peça: em pedaços e mais claro, para não virar uma moldura em volta dela
    const foot = FOOT[ch.charCodeAt(0)];
    if (!foot) return 0;
    const patch = noise(u * 5 + 40, v * 5 + 10) * 0.6 + 0.5;
    const luck = foot.grain ? hash(u, v, 131) * 0.7 + patch * 0.3 : patch;
    return luck < foot.much * (beside ? 0.75 : 0.45) + (foot.grain ? 0.05 : 0) ? (beside ? foot.soft : foot.over) : 0;
  }
  // Rocha bruta: a mesma conta da borda dos pisos naturais, com cantos redondos e a beirada torta
  function carve(rows, gaps, mask, wide, x0, y0, nx, ny, edge) {
    const rock = (x, y) => { const ch = rows[Math.max(edge[1], Math.min(edge[3] - 1, y))][Math.max(edge[0], Math.min(edge[2] - 1, x))]; return isWall(ch) && wallOf(ch).rough ? PLACE.get(ch) : 0; };
    for (let y = y0; y <= y0 + ny; y++) for (let x = x0; x <= x0 + nx; x++) {
      const four = [rock(x - 1, y - 1), rock(x, y - 1), rock(x - 1, y), rock(x, y)];
      const v = four.find(Boolean);
      if (!v) continue;
      const start = ((y - y0) * SIDE + HALF) * wide + (x - x0) * SIDE + HALF;
      const full = four.every(Boolean);
      for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) {
        if (!full) {
          const [tx, ty] = [(i + 0.5) / SIDE, (j + 0.5) / SIDE];
          const sum = (four[0] ? (1 - tx) * (1 - ty) : 0) + (four[1] ? tx * (1 - ty) : 0) + (four[2] ? (1 - tx) * ty : 0) + (four[3] ? tx * ty : 0);
          if (sum < 0.44 + noise(x * SIDE + i + 60, y * SIDE + j + 20) * 0.17) continue;
        }
        mask[start + j * wide + i] = v;
      }
    }
    if (gaps) for (let y = y0 - 1; y <= y0 + ny; y++) for (let x = x0 - 1; x <= x0 + nx; x++) if (gaps.has(x + ',' + y) && rock(x, y)) for (let j = 0; j < SIDE; j++) { const i = ((y - y0 + 1) * SIDE + j) * wide + (x - x0 + 1) * SIDE; mask.fill(0, i, i + SIDE); } // na porta a rocha é cortada reta
  }
  function paintWalls(out, o, x0, y0, nx, ny, land, edge, raw, shotOf) {
    const { rows, gaps } = o;
    const wide = (nx + 2) * SIDE;
    const mask = new Uint16Array(wide * (ny + 2) * SIDE);
    const fill = (a, b, w, h, v) => { for (let j = b; j < b + h; j++) mask.fill(v, j * wide + a, j * wide + a + w); };
    const extra = [];
    let [any, rocks] = [false, false];
    for (let y = y0 - 1; y <= y0 + ny; y++) for (let x = x0 - 1; x <= x0 + nx; x++) {
      const ch = raw(x, y);
      if (!isWall(ch)) continue;
      const w = wallOf(ch);
      if (w.rough) { any = rocks = true; continue; }
      if (gaps && gaps.has(x + ',' + y)) continue;
      any = true;
      if (w.leaves || w.line) { extra.push([w, ch, x, y]); continue; }
      const p = w.pad;
      const v = PLACE.get(ch);
      const X = (x - x0 + 1) * SIDE;
      const Y = (y - y0 + 1) * SIDE;
      fill(X + p, Y + p, 16 - p * 2, 16 - p * 2, v);
      const pad = (a, b) => { const q = raw(x + a, y + b); return isWall(q) ? (!(gaps && gaps.has((x + a) + ',' + (y + b))) && wallOf(q).pad > 3 ? Math.max(p, wallOf(q).pad) : p) : -1; };
      const [u, e, d, l] = [pad(0, -1), pad(1, 0), pad(0, 1), pad(-1, 0)];
      const into = (a, b) => (wallOf(raw(x + a, y + b)).rough && raw(x + a, y + b) ? 6 : 0); // entra na rocha, que tem a beirada torta
      if (u >= 0) fill(X + u, Math.max(0, Y - into(0, -1)), 16 - u * 2, p + Math.min(Y, into(0, -1)), v);
      if (d >= 0) fill(X + d, Y + 16 - p, 16 - d * 2, p + into(0, 1), v);
      if (l >= 0) fill(Math.max(0, X - into(-1, 0)), Y + l, p + Math.min(X, into(-1, 0)), 16 - l * 2, v);
      if (e >= 0) fill(X + 16 - p, Y + e, p + into(1, 0), 16 - e * 2, v);
      [[-1, -1, l, u, 0, 0], [1, -1, e, u, 16 - p, 0], [-1, 1, l, d, 0, 16 - p], [1, 1, e, d, 16 - p, 16 - p]].forEach(([a, b, h, k, i, j]) => { if (h === p && k === p && pad(a, b) === p) fill(X + i, Y + j, p, p, v); });
    }
    if (!any) return;
    if (rocks) carve(rows, gaps, mask, wide, x0, y0, nx, ny, edge);
    const cv = canvas(nx * SIDE, ny * SIDE);
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(cv.width, cv.height);
    const px = new Uint32Array(img.data.buffer);
    const looks = [];
    const look = (v) => looks[v] || (looks[v] = pattern(LIST[v - 1], shotOf(LIST[v - 1])));
    const shade = [0, pack('#05080e', 120), pack('#05080e', 112), pack('#05080e', 92), pack('#05080e', 60)];
    for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) {
      const i = (y + SIDE) * wide + x + SIDE;
      const v = mask[i];
      const at = y * cv.width + x;
      const u0 = x0 * SIDE + x;
      const v0 = y0 * SIDE + y;
      if (!v) { // chão: sombra para baixo e para a direita, e o que o piso encosta na parede
        for (let k = 1; k < 5; k++) { const b = mask[i - k * wide - k] || mask[i - k * wide - k + 1]; if (b && k <= TALL[b - 1]) { px[at] = shade[k]; break; } }
        if (mask[i - 1] || mask[i + 1] || mask[i - wide] || mask[i + wide]) px[at] = footAt(land.px[(y + HALF) * land.wide + x + HALF], u0, v0, true) || px[at];
        continue;
      }
      if (!mask[i - 1] || !mask[i + 1] || !mask[i - wide] || !mask[i + wide]) { px[at] = footAt(land.px[(y + HALF) * land.wide + x + HALF], u0, v0, false) || INK; continue; }
      const q = look(v);
      let tone = q.px[(v0 % q.h) * q.w + (u0 % q.w)];
      if (ROUGH[v - 1]) { // rocha: a luz e a sombra da beirada entram em faixas quebradas
        const deep = 3 + (noise(u0 * 2, v0 * 2 + 70) > 0 ? 1 : 0);
        for (let k = 2; k <= deep; k++) {
          if (!mask[i - k] || !mask[i - k * wide]) { tone = blend(tone, q.hi, k === 2 ? 190 : 80); break; }
          if (!mask[i + k] || !mask[i + k * wide]) { tone = blend(tone, q.lo, k === 2 ? 230 : 130); break; }
        }
      } else if (!mask[i - 2] || !mask[i - 2 * wide]) tone = q.hi; else if (!mask[i + 2] || !mask[i + 2 * wide]) tone = q.lo;
      if (mask[i + 1] !== v || mask[i + wide] !== v) tone = blend(tone, BLACK, 170); // emenda entre dois materiais
      else if (!ROUGH[v - 1] && (mask[i - 1] !== v || mask[i - wide] !== v)) tone = blend(tone, WHITE, 60);
      px[at] = tone;
    }
    ctx.putImageData(img, 0, 0);
    ctx.translate(-x0 * SIDE, -y0 * SIDE);
    paintOn(ctx, 0, false, () => {
      const on = (x, y) => isWall(raw(x, y));
      extra.filter(([w]) => w.line).forEach(([, ch, x, y]) => {
        lineWall(ch, x * SIDE, y * SIDE, [on(x, y - 1), on(x + 1, y), on(x, y + 1), on(x - 1, y)]);
        if (ch === 'I' && land.at(x, y, 1, 1) === GRASS) { const [a, b] = [x * SIDE + 5 + Math.floor(hash(x, y, 132) * 3), y * SIDE + 8]; r(a, b, 1, 3, '#4a8d4e'); r(a + 3, b + 1, 1, 2, '#5fa457'); r(a + 1, b + 2, 1, 1, '#2f6a3a'); } // mato no pé do poste
      });
      const trees = extra.filter(([w]) => w.leaves).map(([, , x, y]) => [x * 16 + 8 + Math.round((hash(x, y, 86) - 0.5) * 4), y * 16 + 8 + Math.round((hash(x, y, 87) - 0.5) * 4), 21 + Math.floor(hash(x, y, 88) * 4), x, y]);
      trees.forEach(([a, b, d]) => oval(a - (d >> 1) + 3, b - (d >> 1) + 3, d, d, SHADE));
      trees.forEach(([a, b, d]) => oval(a - (d >> 1) - 1, b - (d >> 1) - 1, d + 2, d + 2, '#0e2415'));
      trees.forEach(([a, b, d, x, y]) => { oval(a - (d >> 1), b - (d >> 1), d, d, '#1d4a2b'); oval(a - (d >> 1), b - (d >> 1), d - 3, d - 3, hash(x, y, 89) > 0.5 ? '#26603a' : '#2b6b3b'); for (let i = 0; i < 7; i++) { const q = hash(x * 7 + i, y, 90) * 6.28; const k = hash(x, y * 7 + i, 91) * d * 0.36; r(Math.round(a - 2 + Math.cos(q) * k), Math.round(b - 2 + Math.sin(q) * k), 3, 2, i % 3 ? '#358045' : '#1d4a2b'); if (i % 3 === 1) r(Math.round(a - 3 + Math.cos(q) * k), Math.round(b - 3 + Math.sin(q) * k), 2, 1, '#5aa85a'); } });
    });
    out.drawImage(cv, 0, 0);
  }
  // Cerca, cortina holográfica e campo de força: linhas finas. arms: tem parede em cima, à direita, embaixo, à esquerda
  function lineWall(ch, X, Y, arms) {
    const lone = !arms.some(Boolean);
    const run = (fn) => { [[7, 0, 0, 8, 0], [8, 7, 8, 0, 1], [7, 8, 0, 8, 2], [0, 7, 8, 0, 3]].forEach(([a, b, w, h, i]) => { if (arms[i] || (lone && i % 2)) fn(X + a, Y + b, w, h); }); };
    if (ch === 'I') {
      run((x, y, w) => { for (let i = 0; i < 8; i++) { const a = w ? x + i : x; const b = w ? y : y + i; r(a, b, w ? 1 : 2, w ? 2 : 1, K); if (i % 2 === 0) r(a, b, 1, 1, '#b4bdca'); r(a + (w ? 0 : 2), b + (w ? 2 : 0), 1, 1, 'rgba(5, 8, 14, 0.3)'); } });
      r(X + 6, Y + 6, 4, 4, K); r(X + 7, Y + 7, 2, 2, '#8a94a3'); r(X + 7, Y + 7, 1, 1, '#dfe6ee');
    } else if (ch === 'J') {
      run((x, y, w) => { for (let i = 0; i < 8; i++) { const a = w ? x + i : x - 1; const b = w ? y - 1 : y + i; r(a, b, w ? 1 : 4, w ? 4 : 1, i % 2 ? 'rgba(143, 123, 234, 0.75)' : 'rgba(201, 184, 255, 0.85)'); if (i % 4 === 0) r(a + (w ? 0 : 1), b + (w ? 1 : 0), 1, 1, '#ffffff'); } });
    } else {
      run((x, y, w) => { r(w ? x : x - 2, w ? y - 2 : y, w ? 8 : 6, w ? 6 : 8, 'rgba(95, 227, 255, 0.22)'); r(w ? x : x - 1, w ? y - 1 : y, w ? 8 : 4, w ? 4 : 8, 'rgba(95, 227, 255, 0.4)'); r(x, y, w ? 8 : 2, w ? 2 : 8, '#5fe3ff'); r(x, y, w ? 8 : 1, w ? 1 : 8, '#e2fbff'); });
      if (lone || arms.filter(Boolean).length !== 2 || (arms[0] !== arms[2])) { r(X + 5, Y + 5, 6, 6, K); r(X + 6, Y + 6, 4, 4, '#6c7787'); r(X + 7, Y + 7, 2, 2, '#5fe3ff'); }
    }
  }

  /* ---------- 5. MINIATURA E MATERIAIS NOVOS ---------- */
  const samples = new Map();
  function material(ch) { // piso ou parede, para os botões
    if (!samples.has(ch)) {
      const cv = canvas(SIDE * 2, SIDE * 2);
      const rows = isWall(ch) ? ['aaaa', 'aaaa', 'a' + ch + ch + ch, 'a' + ch + 'aa', 'a' + ch + 'aa'] : [ch.repeat(4), ch.repeat(4), ch.repeat(4), ch.repeat(4)];
      const ctx = cv.getContext('2d');
      if (isWall(ch)) ctx.translate(-8, -8);
      paintGround(ctx, { rows }, 1, 1, 3, 3);
      samples.set(ch, cv);
    }
    return samples.get(ch);
  }

  /* Um material do Editor de sprites passa a valer nesta letra. Chamar de novo com a mesma letra troca o desenho. Ele não entra na lista de quem
     percorre FLOORS e WALLS: ali continuam só os do acervo. A margem de um líquido e o pé da parede saem da cor média dele */
  function addMaterial(ch, def) {
    const { color, shine } = def;
    Object.defineProperty(isWall(ch) ? WALLS : FLOORS, ch, { value: def, configurable: true });
    [tiles, patterns, samples].forEach((map) => map.forEach((_, key) => { if (key[0] === ch) map.delete(key); }));
    if (isWall(ch)) { enlist(ch); return; }
    enrol(ch);
    delete SHORE[ch];
    delete FOOT[ch.charCodeAt(0)];
    if (def.liquid) {
      SHORE[ch] = packed({ foam: tom(shine || color, 0.5), deep: tom(color, -0.45), edge: tom(color, -0.7), soak: tom(color, -0.5), spark: shine && tom(shine, 0.2), power: shine ? 110 : 78, far: shine ? 3 : 2 });
      stepOn(ch, [shine ? tom(color, -0.3) : '', tom(shine || color, 0.5), 0.75]);
    } else if (def.spill) stepOn(ch, [def.spill[1], def.spill[0], 0.4, true]);
  }

  Object.assign(ART, { paintGround, material, addMaterial, hasFoot: (ch) => Boolean(FOOT[ch.charCodeAt(0)]), pieceFoot });
})();
