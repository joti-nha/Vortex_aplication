/* =====================================================================
   VORTEX | mapas-pecas.js
   Objetos do acervo dos mapas, vistos reto de cima e desenhados em código.
   Um desenho por peça: mapas-arte.js gira, espelha, põe sombra e guarda.
   W e H são o tamanho em pixels (16 por casa). A frente da peça fica embaixo.
   Índice: 1 Partes repetidas · 2 Cobertura e veículos · 3 Laboratório
           4 Clínica · 5 Escritório · 6 Tecnologia · 7 Rua · 8 Bar e moradia
           9 Indústria e sucata · 10 Natureza e abismo · 11 Saque e marcas · 12 Luzes
           13 Dados de jogo e de busca
   ===================================================================== */
(function () {
  'use strict';

  const ART = window.VORTEX_MAPAS_ARTE;
  const { K, SHADE, r, dots, oval, line, bevel, slab, inset, disc, glow, stripes, text, sun, tom, hash } = ART.brush;

  /* ---------- 1. PARTES REPETIDAS ---------- */
  const units = (W, size) => { const n = Math.max(1, Math.round(W / size)); return Array.from({ length: n }, (_, i) => [Math.round((i * W) / n), Math.round(((i + 1) * W) / n) - Math.round((i * W) / n), i]); };
  function crate(x, y, w, h, col) { // caixote de tábuas com travessas em X
    slab(x, y, w, h, col, true);
    const [a, b, i, j] = [x + 3, y + 3, w - 6, h - 6];
    r(a - 1, b - 1, i + 2, j + 2, tom(col, -0.45)); r(a, b, i, j, tom(col, -0.2));
    for (let q = a + 2; q < a + i; q += 3) r(q, b, 1, j, tom(col, -0.38));
    line(a, b, a + i - 1, b + j - 1, col, 2); line(a + i - 1, b, a, b + j - 1, tom(col, 0.12), 2);
    dots([[x + 1, y + 1], [x + w - 2, y + 1], [x + 1, y + h - 2], [x + w - 2, y + h - 2]], tom(col, -0.55));
  }
  const drum = (x, y, d, col) => { disc(x, y, d, col); oval(x + 3, y + 3, d - 6, d - 6, tom(col, -0.4)); oval(x + 4, y + 4, d - 8, d - 8, tom(col, -0.12)); };
  const rows3 = (x, y, w, list) => { for (let i = 0; i < w; i += 2) r(x + i, y, 1, 1, list[(i / 2) % list.length]); };
  function screen(x, y, w, h, col, kind) { // tela acesa vista de frente, com um desenho simples
    r(x, y, w, h, K); r(x + 1, y + 1, w - 2, h - 2, tom(col, -0.72));
    if (kind === 1) for (let i = 0; i < w - 4; i++) { const q = [0, 0, 0, -1, 1, -2, 2, 0][i % 8]; r(x + 2 + i, Math.round(y + h / 2 + (q * (h - 4)) / 6), 1, 1, col); } else if (kind === 2) for (let i = 0; i < w - 4; i += 2) { const q = 1 + Math.floor(hash(i, x, 5) * (h - 3)); r(x + 2 + i, y + h - 1 - q, 1, q, col); } else for (let j = 0; j < h - 2; j += 2) r(x + 2, y + 1 + j, 2 + Math.floor(hash(x + j, y, 6) * (w - 5)), 1, j % 4 ? tom(col, -0.25) : col);
  }
  const flask = (x, y, d, col) => { oval(x, y, d, d, K); oval(x + 1, y + 1, d - 2, d - 2, col); r(x + 1 + (d > 5 ? 1 : 0), y + 1, 1, 1, tom(col, 0.6)); };
  const cushion = (x, y, w, h, col) => { r(x, y, w, h, tom(col, -0.12)); bevel(x, y, w, h, tom(col, 0.22), tom(col, -0.35)); };
  const paper = (x, y, w, h) => { r(x, y, w, h, 'w'); for (let j = 1; j < h - 1; j += 2) r(x + 1, y + j, w - 2, 1, 'l'); };
  const wheel = (x, y, w, h) => { r(x, y, w, h, K); r(x + (w > 2 ? 1 : 0), y + 1, 1, h - 2, 'd'); };
  function car(W, H, col, o) { // carro, van e afins: o { cab: [início, fim] do teto, nose: capô }
    const [x, w] = [3, W - 6];
    [[x - 1, 7], [x + w - 2, 7], [x - 1, H - 15], [x + w - 2, H - 15]].forEach(([a, b]) => wheel(a, b, 3, 9));
    r(x + 2, 0, w - 4, H, K); r(x + 1, 1, w - 2, H - 2, K); r(x, 3, w, H - 6, K);
    r(x + 2, 1, w - 4, H - 2, col); r(x + 1, 3, w - 2, H - 6, col);
    bevel(x + 1, 3, w - 2, H - 6, tom(col, 0.3), tom(col, -0.3));
    const [a, b] = o.cab;
    r(x + 3, a - 4, w - 6, b - a + 9, K); // vidros
    r(x + 4, a - 3, w - 8, 3, '#2a6f8a'); r(x + 4, b + 1, w - 8, 3, '#3f9fc0'); r(x + 5, b + 2, 4, 1, '#d8f4fb');
    r(x + 2, a + 1, 1, b - a - 2, '#2a6f8a'); r(x + w - 3, a + 1, 1, b - a - 2, '#2a6f8a');
    r(x + 3, a, w - 6, b - a, tom(col, 0.1)); bevel(x + 3, a, w - 6, b - a, tom(col, 0.4), tom(col, -0.2));
    r(x + 3, H - 3, 4, 2, 'O'); r(x + w - 7, H - 3, 4, 2, 'O'); r(x + 3, 1, 4, 1, 'r'); r(x + w - 7, 1, 4, 1, 'r'); // faróis e lanternas
    r(x - 2, b + 1, 2, 2, K); r(x + w, b + 1, 2, 2, K);
  }
  const lamp = (x, y, col) => { r(x - 1, y - 1, 4, 4, K); r(x, y, 2, 2, col); r(x, y, 1, 1, tom(col, 0.6)); };
  function shard(cx, cy, ang, len, wide, col) { // lasca de cristal que sai do meio para fora
    const [cos, sin] = [Math.cos(ang), Math.sin(ang)];
    const [sx, sy] = sun();
    const bright = -sin * sx + cos * sy > 0 ? 1 : -1;
    [1.4, 0].forEach((out) => {
      for (let y = Math.floor(cy - len - 2); y <= cy + len + 2; y++) for (let x = Math.floor(cx - len - 2); x <= cx + len + 2; x++) {
        const along = (x + 0.5 - cx) * cos + (y + 0.5 - cy) * sin;
        const side = -(x + 0.5 - cx) * sin + (y + 0.5 - cy) * cos;
        if (along < -out || along > len + out) continue;
        const half = wide * Math.min(1, 0.55 + along / len) * Math.min(1, ((len - along) / len) * 2.2) + out;
        if (Math.abs(side) > half) continue;
        r(x, y, 1, 1, out ? K : Math.abs(side) < 0.6 ? tom(col, 0.7) : side * bright > 0 ? tom(col, 0.25) : tom(col, -0.28));
      }
    });
  }
  function canopy(W, H, seed, tones) { // copa de árvore: várias bolas de folhas, sombra embaixo e luz em cima
    const S = Math.min(W, H);
    const n = S > 24 ? 9 : 5;
    const blobs = Array.from({ length: n }, (_, i) => { const q = (i / (n - 1)) * 6.283 + seed; const k = i ? 0.27 : 0; const d = Math.round(S * (i ? 0.36 + hash(i, seed, 11) * 0.12 : 0.6)); return [Math.round(W / 2 + Math.cos(q) * W * k - d / 2), Math.round(H / 2 + Math.sin(q) * H * k - d / 2), d]; });
    blobs.forEach(([x, y, d]) => oval(x - 1, y - 1, d + 2, d + 2, tones[0]));
    blobs.forEach(([x, y, d]) => oval(x, y, d, d, tones[1]));
    const [sx, sy] = sun().map((q) => (q < 0 ? 1 : 3));
    blobs.forEach(([x, y, d]) => oval(x + sx, y + sy, d - 4, d - 4, tones[2]));
    for (let i = 0; i < S * 0.8; i++) { const q = hash(i, seed, 12) * 6.283; const k = Math.sqrt(hash(seed, i, 13)) * 0.4; r(Math.round(W / 2 + Math.cos(q) * W * k), Math.round(H / 2 + Math.sin(q) * H * k), 2, 1, i % 3 ? tones[3] : tones[1]); }
  }
  function rock(x, y, w, h, col, s) {
    const cut = Math.max(2, Math.floor(Math.min(w, h) / 3.4));
    const [sx, sy] = sun();
    const span = (j) => { const k = Math.max(0, cut - Math.min(j, h - 1 - j)); return [k + (hash(j >> 1, s, 21) > 0.5 ? 1 : 0), w - k - (hash(j >> 1, s, 22) > 0.6 ? 1 : 0)]; };
    for (let j = 0; j < h; j++) { const [a, b] = span(j); r(x + a, y + j, b - a, 1, K); }
    for (let j = 1; j < h - 1; j++) {
      const [a, b] = span(j);
      for (let i = a + 1; i < b - 1; i++) { const t = (i / w - 0.5) * sx + (j / h - 0.5) * sy + (hash((x + i) >> 1, (y + j) >> 1, s + 23) - 0.5) * 0.14; r(x + i, y + j, 1, 1, t > 0.5 ? tom(col, 0.42) : t > 0.14 ? tom(col, 0.18) : t > -0.2 ? col : t > -0.46 ? tom(col, -0.2) : tom(col, -0.36)); }
    }
    line(x + Math.floor(w * 0.45), y + Math.floor(h * 0.3), x + Math.floor(w * 0.56), y + Math.floor(h * 0.62), tom(col, -0.42));
  }

  /* ---------- 2. COBERTURA E VEÍCULOS ---------- */
  ART.addPieces('cobertura', 'Cobertura e veículos', {
    caixa: { name: 'Caixa de madeira', grow: true, tints: ['#b08a58', '#8a6a44'], d(W, H, o) { units(W, 18).forEach(([x, w]) => units(H, 18).forEach(([y, h]) => crate(x, y, w, h, o.tint))); } },
    'caixa-metal': { name: 'Caixa de metal', grow: true, tints: ['#6c7a93', '#4f7a5c', '#a8763a', '#8a4038'], d(W, H, o) { slab(0, 0, W, H, o.tint, true); inset(3, 3, W - 6, H - 6, tom(o.tint, -0.12)); dots([[1, 1], [W - 3, 1], [1, H - 3], [W - 3, H - 3]], tom(o.tint, 0.4), 2, 2); r(W / 2 - 3, H / 2 - 1, 6, 2, 'y'); r(W / 2 - 1, H / 2 - 1, 2, 2, K); r(W / 2 - 3, 0, 6, 2, K); r(W / 2 - 3, H - 2, 6, 2, K); } },
    'pilha-caixas': { name: 'Pilha de caixas', w: 2, h: 2, up: 4, tall: true, d() { crate(0, 0, 16, 16, '#a9814f'); crate(16, 1, 15, 15, '#9a7446'); crate(1, 16, 15, 15, '#9a7446'); crate(16, 16, 16, 16, '#a9814f'); r(9, 10, 17, 17, SHADE); crate(6, 6, 18, 18, '#c79c64'); } },
    barril: { name: 'Barril', tints: ['#3b6fb5', '#b5533a', '#5f8a4c', '#8a94a3'], d(W, H, o) { drum(1, 1, 14, o.tint); r(9, 5, 2, 2, K); r(9, 5, 1, 1, 'l'); r(5, 9, 1, 1, K); } },
    'barril-toxico': { name: 'Barril tóxico', light: { r: 2, c: '#5fd38a', p: 0.45 }, d() { oval(8, 9, 8, 7, 'V'); oval(9, 10, 5, 4, 'v'); drum(1, 1, 13, '#d8b23f'); oval(4, 4, 7, 7, K); oval(5, 5, 5, 5, 'v'); r(6, 6, 2, 1, '#d6ffe4'); dots([[2, 6], [2, 7], [11, 6], [11, 7], [7, 12]], K); } },
    barricada: { name: 'Barricada', w: 2, tints: ['#f2c14e', '#e0605a', '#5fb0e0'], d(W, H, o) { slab(3, 1, 4, 14, 'd'); slab(W - 7, 1, 4, 14, 'd'); slab(0, 4, W, 8, 'w'); stripes(1, 5, W - 2, 6, o.tint, '#2b313c', 4); r(1, 5, W - 2, 1, 'rgba(255, 255, 255, 0.35)'); lamp(4, 7, 'o'); lamp(W - 6, 7, 'o'); } },
    'sacos-areia': { name: 'Sacos de areia', w: 2, grow: true, d(W, H) { for (let j = 0; j < Math.max(1, Math.round((H - 2) / 7)); j++) for (let x = -(j % 2) * 5; x < W - 3; x += 10) { const a = Math.max(0, x); const w = Math.min(x + 11, W) - a; if (w > 4) { const y = 1 + j * 6; slab(a, y, w, 8, j % 2 ? '#a8946a' : '#b7a377'); r(a + 2, y + 4, w - 4, 1, '#8d7a54'); r(a + w - 3, y + 2, 1, 4, '#8d7a54'); } } } },
    bloco: { name: 'Bloco de concreto', w: 2, grow: true, d(W, H) { slab(0, 2, W, H - 4, '#98a3b2'); r(3, H / 2 - 2, W - 6, 4, '#7e8a9b'); r(3, H / 2 - 2, W - 6, 1, '#6b7788'); r(3, H / 2 + 1, W - 6, 1, '#aab4c1'); r(5, H / 2 - 1, 3, 2, K); r(W - 8, H / 2 - 1, 3, 2, K); dots([[10, 3], [W - 12, H - 5], [4, H - 5]], '#7e8a9b', 2, 1); } },
    'mesa-virada': { name: 'Mesa virada', w: 2, d(W) { slab(3, 1, 3, 9, 'g'); slab(W - 6, 1, 3, 9, 'g'); slab(0, 8, W, 5, '#a06a3e'); r(2, 10, W - 4, 1, '#c08a58'); r(9, 8, 1, 4, '#6d4527'); r(21, 8, 1, 4, '#6d4527'); } },
    carro: { name: 'Carro', w: 2, h: 3, tints: ['#b8444a', '#3f6fae', '#59636f', '#d8dde5', '#d9a53a', '#2f3542'], d(W, H, o) { car(W, H, o.tint, { cab: [13, 27] }); r(9, 36, 14, 1, tom(o.tint, -0.3)); r(15, 37, 2, 6, tom(o.tint, 0.25)); } },
    van: { name: 'Van', w: 2, h: 4, up: 4, tall: true, tints: ['#d8dde5', '#3b4352', '#5f8a4c', '#b5533a'], d(W, H, o) { car(W, H, o.tint, { cab: [5, 49] }); for (let y = 10; y < 46; y += 6) { r(8, y, W - 16, 1, tom(o.tint, -0.18)); r(8, y + 1, W - 16, 1, tom(o.tint, 0.3)); } slab(12, 22, 8, 8, 'm'); r(14, 24, 4, 4, 'd'); } },
    conteiner: { name: 'Contêiner', w: 2, h: 4, up: 4, grow: true, tall: true, tints: ['#b5533a', '#3f6fae', '#4f7a5c', '#c39a3c', '#7d8a9c'], d(W, H, o) {
      slab(0, 0, W, H, o.tint, true); const deep = tom(o.tint, -0.28); const soft = tom(o.tint, 0.16);
      if (H >= W) for (let y = 4; y < H - 4; y += 4) { r(3, y, W - 6, 1, deep); r(3, y + 1, W - 6, 1, soft); } else for (let x = 4; x < W - 4; x += 4) { r(x, 3, 1, H - 6, deep); r(x + 1, 3, 1, H - 6, soft); }
      [[0, 0], [W - 4, 0], [0, H - 4], [W - 4, H - 4]].forEach(([x, y]) => { r(x, y, 4, 4, K); r(x + 1, y + 1, 2, 2, 'l'); });
      if (H >= W) { r(4, H - 3, W - 8, 1, 'l'); r(W / 2 - 1, H - 4, 2, 3, K); } else { r(W - 3, 4, 1, H - 8, 'l'); r(W - 4, H / 2 - 1, 3, 2, K); }
    } }
  });

  /* ---------- 3. LABORATÓRIO ---------- */
  ART.addPieces('laboratorio', 'Laboratório', {
    bancada: { name: 'Bancada', w: 3, grow: true, d(W, H, o) {
      slab(0, 1, W, H - 2, '#d3dae3'); r(2, 3, W - 4, 1, '#f5f8fb'); r(2, H - 4, W - 4, 1, '#aeb8c5');
      units(W, 16).forEach(([x, , i]) => { const q = (i * 2 + (W >> 4)) % 5; if (q === 0) { flask(x + 3, 4, 7, 'v'); flask(x + 9, 8, 5, 'c'); } else if (q === 1) { r(x + 3, 4, 10, 7, K); r(x + 4, 5, 8, 5, 'm'); r(x + 4, 5, 8, 1, 'l'); r(x + 5, 7, 6, 2, 'c'); } else if (q === 2) { slab(x + 2, 4, 11, 6, 'l'); dots([[x + 4, 6], [x + 6, 6], [x + 8, 6], [x + 10, 6]], 'r', 1, 2); r(x + 6, 6, 1, 2, 'p'); r(x + 8, 6, 1, 2, 'y'); } else if (q === 3) { paper(x + 3, 4, 6, 8); flask(x + 10, 5, 4, 'P'); } else { slab(x + 4, 4, 8, 8, 'd'); r(x + 6, 6, 4, 4, 'l'); r(x + 7, 7, 2, 2, K); } });
    } },
    tanque: { name: 'Tanque de cultura', grow: true, light: { r: 3.5, c: '#5fe3ff', p: 0.7 }, tints: ['#5fe3ff', '#5fd38a', '#b57bff'], d(W, H, o) {
      const S = Math.min(W, H); const k = Math.round(S * 0.13);
      disc(0, 0, S, '#7d8a9c'); oval(k, k, S - k * 2, S - k * 2, K); oval(k + 1, k + 1, S - k * 2 - 2, S - k * 2 - 2, tom(o.tint, -0.5)); oval(k + 2, k + 2, S - k * 2 - 4, S - k * 2 - 4, tom(o.tint, -0.12));
      const m = S / 2; const z = S / 16;
      oval(m - 2 * z, m - 3 * z, 4 * z, 3 * z, tom(o.tint, -0.68)); oval(m - 3 * z, m - z, 6 * z, 4 * z, tom(o.tint, -0.68)); r(m - z, m - 2 * z, z, z, 'w');
      r(Math.round(m - 4 * z), Math.round(m - 4 * z), Math.round(2 * z), Math.max(1, Math.round(z / 2)), 'w'); dots([[m + 3 * z, m - 2 * z], [m + 2 * z, m + 3 * z], [m - 4 * z, m + z]].map((q) => q.map(Math.round)), tom(o.tint, 0.7));
      dots([[m - 1, 0], [m - 1, S - 2], [0, m - 1], [S - 2, m - 1]], 'l', 2, 2);
    } },
    microscopio: { name: 'Microscópio', d() { slab(3, 9, 10, 6, 'd'); r(5, 11, 6, 2, 'c'); slab(6, 3, 4, 9, 'l'); disc(4, 1, 8, 'w'); r(7, 4, 2, 2, K); r(11, 8, 3, 2, K); r(12, 8, 1, 1, 'm'); } },
    centrifuga: { name: 'Centrífuga', d() { slab(1, 1, 14, 14, '#cdd5de'); disc(2, 2, 12, 'e'); [[8, 4], [11, 6], [11, 9], [8, 11], [5, 9], [5, 6]].forEach(([x, y], i) => { r(x - 1, y - 1, 2, 2, K); r(x - 1, y - 1, 1, 1, ['c', 'r', 'y', 'c', 'v', 'p'][i]); }); r(7, 7, 2, 2, 'l'); r(12, 13, 2, 1, 'v'); } },
    criogenica: { name: 'Cápsula criogênica', h: 2, light: { r: 2.5, c: '#5fe3ff', p: 0.55 }, d(W, H) { slab(0, 0, 16, H, '#8e9db0'); r(2, 2, 12, 1, 'w'); r(3, 4, 10, 22, K); r(2, 6, 12, 18, K); r(4, 5, 8, 20, 'C'); r(3, 7, 10, 16, 'C'); oval(5, 6, 6, 6, '#17506a'); r(4, 12, 8, 6, '#17506a'); r(5, 18, 6, 5, '#17506a'); line(4, 19, 11, 8, 'rgba(216, 244, 251, 0.75)'); line(4, 22, 11, 11, 'rgba(216, 244, 251, 0.4)'); dots([[5, 7], [11, 21], [10, 6]], 'w'); r(3, 28, 4, 2, 'v'); r(9, 28, 1, 1, 'r'); r(11, 28, 1, 1, 'y'); } },
    reagentes: { name: 'Armário de reagentes', w: 2, up: 3, grow: true, d(W) { slab(0, 0, W, 11, '#cdd5de'); r(2, 2, W - 4, 5, '#59636f'); for (let i = 0; i < Math.floor((W - 6) / 4); i++) { const q = ['v', 'c', 'r', 'y', 'p', 'o'][Math.floor(hash(i, W, 31) * 6)]; r(3 + i * 4, 3, 3, 3, K); r(3 + i * 4, 3, 2, 2, q); } r(1, 8, W - 2, 2, '#8fd4e6'); r(3, 8, 5, 1, 'w'); r(W / 2 - 1, 8, 1, 3, K); } },
    'braco-robotico': { name: 'Braço robótico', w: 2, h: 2, up: 3, d() { disc(8, 0, 16, 'e'); stripes(11, 13, 10, 2, 'y', K, 2); line(15, 8, 24, 17, K, 8); line(15, 8, 24, 17, 'o', 6); line(14, 6, 23, 15, '#f7b06a', 1); disc(19, 12, 11, 'm'); line(23, 18, 14, 25, K, 6); line(23, 18, 14, 25, 'o', 4); r(9, 23, 7, 7, K); r(10, 24, 5, 5, 'l'); r(6, 25, 5, 2, K); r(9, 28, 2, 4, K); r(12, 4, 6, 6, K); r(13, 5, 4, 4, 'l'); r(23, 16, 3, 3, K); } },
    contencao: { name: 'Câmara de contenção', w: 2, h: 2, up: 3, grow: true, light: { r: 3, c: '#b57bff', p: 0.55 }, d(W, H) { slab(0, 0, W, H, 'e', true); stripes(1, 1, W - 2, 3, 'y', K, 3); stripes(1, H - 4, W - 2, 3, 'y', K, 3); stripes(1, 4, 3, H - 8, 'y', K, 3); stripes(W - 4, 4, 3, H - 8, 'y', K, 3); inset(5, 5, W - 10, H - 10, '#3a2a63'); oval(W * 0.25, H * 0.28, W * 0.5, H * 0.46, '#1a1330'); oval(W * 0.3, H * 0.55, W * 0.4, H * 0.22, '#1a1330'); r(W / 2 - 4, H * 0.42, 2, 2, 'P'); r(W / 2 + 2, H * 0.42, 2, 2, 'P'); line(7, H - 12, W - 14, 7, 'rgba(230, 210, 255, 0.35)', 2); r(W / 2 - 3, H - 3, 6, 2, 'l'); r(W / 2 - 1, H - 3, 2, 1, 'r'); } },
    botijao: { name: 'Botijão de gás', tints: ['#d9434a', '#5fb0e0', '#5f8a4c'], d(W, H, o) { disc(2, 2, 12, o.tint); oval(5, 5, 6, 6, tom(o.tint, -0.4)); r(6, 6, 4, 4, K); r(7, 7, 2, 2, 'l'); r(9, 7, 4, 1, 'l'); r(12, 6, 2, 3, K); } },
    lavatorio: { name: 'Lavatório de emergência', d() { stripes(1, 1, 14, 14, '#3f9a68', '#d8dde5', 3); disc(2, 2, 12, 'y'); oval(5, 5, 6, 6, K); oval(6, 6, 4, 4, 'c'); r(7, 1, 2, 5, 'y'); r(7, 1, 1, 5, 'O'); } },
    amostras: { name: 'Amostras', d() { slab(1, 3, 14, 10, '#8e9db0'); r(3, 5, 10, 6, 'd'); [[3, 5, 'r'], [6, 5, 'v'], [9, 5, 'c'], [12, 5, 'y'], [3, 9, 'p'], [6, 9, 'c'], [9, 9, 'r'], [12, 9, 'v']].forEach(([x, y, q]) => { r(x, y, 2, 2, q); r(x, y, 1, 1, tom(q, 0.6)); }); } },
    'tanque-quebrado': { name: 'Tanque quebrado', w: 2, h: 2, up: 1, d() { oval(2, 5, 28, 25, 'rgba(47, 138, 82, 0.75)'); oval(6, 9, 19, 16, 'rgba(95, 211, 138, 0.6)'); disc(7, 4, 17, '#7d8a9c'); oval(9, 6, 13, 13, K); oval(10, 7, 11, 11, '#1b3b33'); r(14, 14, 12, 9, 'rgba(47, 138, 82, 0.9)'); r(17, 13, 6, 9, '#235c3c'); [[4, 20], [10, 24], [22, 25], [26, 15], [18, 21], [6, 12]].forEach(([x, y], i) => { r(x, y, 3, 1 + (i % 2), '#d8f4fb'); r(x + 1, y + 1, 2, 1, '#8fd4e6'); }); } }
  });

  /* ---------- 4. CLÍNICA ---------- */
  function bed(W, H, o) { // cama vista de cima, cabeceira no alto: o { frame, sheet, cover, two }
    slab(0, 0, W, 5, o.frame); slab(1, 3, W - 2, H - 3, '#dfe5ec'); r(3, 5, W - 6, 1, 'w');
    const n = W > 24 ? 2 : 1;
    for (let i = 0; i < n; i++) { const w = (W - 4) / n - 3; const x = 3 + i * (w + 4); r(x, 5, w, 7, 'l'); r(x, 5, w - 1, 6, 'w'); r(x + 2, 8, w - 5, 1, 'l'); }
    r(1, 14, W - 2, H - 16, K); r(2, 15, W - 4, H - 18, o.cover); r(2, 15, W - 4, 3, tom(o.cover, 0.35)); r(2, 18, W - 4, 1, tom(o.cover, -0.3)); bevel(2, 19, W - 4, H - 22, tom(o.cover, 0.12), tom(o.cover, -0.25)); r(Math.round(W * 0.4), 21, 1, H - 27, tom(o.cover, -0.16)); r(Math.round(W * 0.7), 23, 1, H - 30, tom(o.cover, -0.16));
  }
  ART.addPieces('clinica', 'Clínica', {
    maca: { name: 'Maca', h: 2, d(W, H) { [[1, 3], [12, 3], [1, H - 6], [12, H - 6]].forEach(([x, y]) => r(x, y, 3, 3, K)); r(1, 8, 1, H - 16, 'l'); r(14, 8, 1, H - 16, 'l'); slab(2, 0, 12, H, '#dfe5ec'); r(4, 2, 8, 6, 'l'); r(4, 2, 7, 5, 'w'); r(3, 13, 10, 2, 'C'); r(3, 13, 10, 1, 'c'); r(3, 22, 10, 2, 'C'); r(3, 22, 10, 1, 'c'); r(7, 13, 2, 2, 'l'); r(7, 22, 2, 2, 'l'); } },
    'cama-hospitalar': { name: 'Cama hospitalar', h: 2, tints: ['#6fc0cf', '#8fb0d8', '#9ac79a'], d(W, H, o) { bed(W, H, { frame: 'l', cover: o.tint }); r(0, 9, 1, 12, 'm'); r(15, 9, 1, 12, 'm'); r(2, 1, 3, 2, 'v'); r(6, 1, 1, 1, 'r'); } },
    soro: { name: 'Suporte de soro', up: 3, d() { line(8, 8, 3, 13, K, 3); line(8, 8, 13, 13, K, 3); line(8, 8, 8, 2, K, 3); line(8, 8, 3, 13, 'l'); line(8, 8, 13, 13, 'l'); line(8, 8, 8, 2, 'l'); slab(5, 5, 7, 7, '#cfe9f2'); r(6, 8, 5, 3, 'c'); r(8, 6, 1, 1, 'r'); } },
    monitor: { name: 'Monitor de sinais', light: { r: 2, c: '#5fd38a', p: 0.35 }, d() { slab(1, 2, 14, 12, '#8e9db0'); screen(2, 4, 12, 7, '#5fd38a', 1); dots([[4, 12], [6, 12]], 'l'); r(10, 12, 2, 1, 'r'); } },
    remedios: { name: 'Armário de remédios', up: 3, d() { slab(0, 0, 16, 11, 'w'); r(7, 1, 2, 6, 'r'); r(5, 3, 6, 2, 'r'); r(1, 8, 14, 2, '#8fd4e6'); r(7, 8, 1, 2, K); r(3, 8, 3, 1, 'w'); } },
    'estacao-medica': { name: 'Estação médica', w: 2, light: { r: 2.5, c: '#5fe3ff', p: 0.35 }, d(W) { slab(0, 1, W, 14, '#dfe5ec'); screen(2, 3, 13, 8, '#5fe3ff', 1); r(17, 4, 8, 6, 'l'); rows3(18, 5, 6, ['m']); rows3(18, 7, 6, ['m']); r(27, 4, 2, 6, 'r'); r(25, 6, 6, 2, 'r'); r(2, 12, 12, 1, 'm'); } },
    'cadeira-rodas': { name: 'Cadeira de rodas', d() { slab(0, 4, 3, 10, 'd'); slab(13, 4, 3, 10, 'd'); r(1, 6, 1, 6, 'l'); r(14, 6, 1, 6, 'l'); slab(3, 1, 10, 4, 'B'); slab(3, 4, 10, 8, '#3f78cf'); r(4, 12, 3, 3, K); r(9, 12, 3, 3, K); r(5, 13, 1, 1, 'l'); r(10, 13, 1, 1, 'l'); } },
    biombo: { name: 'Biombo', w: 2, grow: true, tints: ['#8fd4e6', '#d8c7a0', '#9ac79a'], d(W, H, o) { units(W, 10).forEach(([x, w, i]) => { const [a, b] = i % 2 ? [10, 5] : [5, 10]; line(x, a, x + w - 1, b, K, 4); line(x, a, x + w - 1, b, o.tint, 2); line(x, a - 1, x + w - 1, b - 1, tom(o.tint, 0.4)); }); units(W, 10).forEach(([x, , i]) => { r(x - (i ? 1 : 0), (i % 2 ? 10 : 5) - 1, 3, 4, K); r(x + (i ? 0 : 1), i % 2 ? 10 : 5, 1, 2, 'l'); }); } },
    pia: { name: 'Pia', d() { slab(0, 0, 16, 13, '#cdd5de'); oval(3, 3, 10, 8, '#8e9db0'); oval(4, 4, 8, 6, '#e4ecf3'); r(7, 7, 2, 1, 'd'); r(7, 0, 2, 5, 'm'); r(7, 0, 1, 5, 'w'); r(3, 1, 2, 1, 'r'); r(11, 1, 2, 1, 'B'); } },
    tomografo: { name: 'Tomógrafo', w: 2, h: 3, up: 3, light: { r: 2.5, c: '#5fe3ff', p: 0.35 }, d(W, H) { slab(0, 2, W, 18, '#dfe5ec'); r(2, 4, W - 4, 2, 'w'); r(5, 15, W - 10, 5, K); glow(6, 16, W - 12, 2, 'c'); slab(9, 14, 14, H - 15, '#8fb0d8'); slab(11, 18, 10, H - 21, '#dfe5ec'); r(12, 20, 8, 5, 'w'); r(2, 14, 2, 3, 'v'); r(W - 4, 14, 2, 1, 'r'); } },
    'cadeira-implante': { name: 'Cadeira de implante', w: 2, h: 2, up: 3, light: { r: 2.5, c: '#ff5fa8', p: 0.4 }, d() { slab(9, 2, 14, 28, '#3b4352'); slab(11, 3, 10, 6, 'm'); cushion(11, 10, 10, 9, '#8f2228'); cushion(11, 20, 10, 8, '#8f2228'); slab(6, 11, 4, 10, 'l'); slab(22, 11, 4, 10, 'l'); line(3, 3, 10, 7, K, 5); line(3, 3, 10, 7, 'l', 3); disc(0, 0, 7, 'm'); r(9, 6, 4, 3, K); r(10, 7, 3, 1, 'P'); line(28, 6, 22, 10, K, 5); line(28, 6, 22, 10, 'l', 3); disc(25, 2, 7, 'm'); r(20, 9, 4, 3, K); r(20, 10, 3, 1, 'c'); r(15, 4, 2, 1, 'P'); } },
    'mesa-cirurgica': { name: 'Mesa cirúrgica', h: 2, up: 3, light: { r: 3, c: '#eef1f5', p: 0.7 }, d(W, H) { slab(1, 0, 14, H, '#b4bdca'); r(3, 2, 10, 5, 'w'); r(2, 11, 12, 14, '#2f7d63'); r(2, 11, 12, 2, '#4aa886'); r(6, 15, 4, 5, '#1d4f3f'); r(7, 16, 2, 3, '#a5323a'); r(3, 27, 10, 3, 'l'); dots([[4, 28], [6, 28], [8, 28], [10, 28]], 'w', 1, 2); [[2, 8], [12, 8], [2, 24], [12, 24]].forEach(([x, y]) => { r(x - 1, y - 1, 4, 4, K); r(x, y, 2, 2, 'O'); }); } }
  });

  /* ---------- 5. ESCRITÓRIO ---------- */
  const WOODS = ['#a06a3e', '#6f4a30', '#d3dae3', '#3b4352'];
  const CLOTH = ['#3f6fae', '#b8444a', '#4f7a5c', '#59636f', '#8a5ec0', '#c39a3c'];
  function desk(W, H, col) { slab(0, 1, W, H - 2, col); for (let x = 4; x < W - 6; x += 9) { r(x, 4 + ((x * 7) % Math.max(1, H - 9)), 5, 1, tom(col, -0.16)); r(x + 3, 6 + ((x * 5) % Math.max(1, H - 11)), 6, 1, tom(col, 0.12)); } }
  function sofa(W, H, col) { slab(0, 0, W, H, tom(col, -0.22)); slab(0, 2, 5, H - 3, col); slab(W - 5, 2, 5, H - 3, col); r(4, 1, W - 8, 4, tom(col, 0.1)); r(4, 1, W - 8, 1, tom(col, 0.35)); r(4, 5, W - 8, 1, K); units(W - 10, 12).forEach(([x, w]) => cushion(5 + x, 6, w, H - 8, col)); }
  ART.addPieces('escritorio', 'Escritório', {
    mesa: { name: 'Mesa', w: 2, grow: true, tints: WOODS, d(W, H, o) { desk(W, H, o.tint); } },
    'mesa-computador': { name: 'Mesa com computador', w: 2, tints: WOODS, light: { r: 2, c: '#5fe3ff', p: 0.35 }, d(W, H, o) { desk(W, H, o.tint); slab(8, 2, 16, 4, 'd'); r(10, 5, 12, 1, 'c'); r(12, 6, 8, 1, 'rgba(95, 227, 255, 0.45)'); slab(10, 8, 12, 5, 'l'); rows3(11, 9, 10, ['m']); rows3(12, 11, 8, ['m']); r(24, 9, 2, 3, K); r(24, 9, 1, 2, 'l'); paper(2, 5, 5, 7); flask(26, 3, 5, 'r'); } },
    cadeira: { name: 'Cadeira', tints: CLOTH, d(W, H, o) { r(1, 7, 2, 5, K); r(13, 7, 2, 5, K); r(7, 13, 2, 2, K); slab(3, 5, 10, 9, o.tint); r(5, 8, 6, 4, tom(o.tint, 0.12)); slab(2, 2, 12, 5, tom(o.tint, -0.25)); } },
    sofa: { name: 'Sofá', w: 2, grow: true, tints: CLOTH, d(W, H, o) { sofa(W, H, o.tint); } },
    poltrona: { name: 'Poltrona', tints: CLOTH, d(W, H, o) { sofa(W, H, o.tint); } },
    estante: { name: 'Estante', w: 2, up: 4, grow: true, tall: true, tints: ['#6f4a30', '#59636f'], d(W, H, o) { slab(0, 0, W, 11, o.tint); r(2, 2, W - 4, 7, tom(o.tint, -0.55)); for (let x = 2; x < W - 3;) { const w = 2 + Math.floor(hash(x, W, 32) * 2); const q = ['r', 'B', 'V', 'y', 'l', 't', 'o'][Math.floor(hash(W, x, 33) * 7)]; if (hash(x, W, 34) > 0.12) { r(x, 3 + Math.floor(hash(x, 3, 35) * 2), w, 5, q); r(x, 3 + Math.floor(hash(x, 3, 35) * 2), 1, 5, tom(q, 0.35)); } x += w; } units(W, 16).slice(1).forEach(([x]) => r(x, 1, 1, 9, o.tint)); } },
    arquivo: { name: 'Arquivo', up: 3, d() { slab(1, 0, 14, 13, '#8392a6'); r(3, 2, 10, 6, '#75849a'); r(2, 9, 12, 1, K); r(2, 10, 12, 2, '#9fb0c4'); r(6, 10, 4, 1, K); r(11, 10, 2, 1, 'w'); paper(4, 3, 6, 4); } },
    planta: { name: 'Planta', up: 3, n: 3, d(W, H, o) { disc(4, 4, 8, '#8a5c3c'); for (let i = 0; i < 8; i++) { const q = (i / 8) * 6.283 + o.seed; const [a, b] = [8 + Math.cos(q) * 6, 8 + Math.sin(q) * 6]; line(8, 8, a, b, '#12301c', 4); } for (let i = 0; i < 8; i++) { const q = (i / 8) * 6.283 + o.seed; const [a, b] = [8 + Math.cos(q) * 5.6, 8 + Math.sin(q) * 5.6]; line(8, 8, a, b, i % 2 ? 'V' : '#3fa565', 2); r(Math.round(a), Math.round(b), 1, 1, 'v'); } r(7, 7, 2, 2, 'D'); } },
    bebedouro: { name: 'Bebedouro', up: 3, d() { slab(3, 1, 10, 13, '#dfe5ec'); disc(4, 1, 8, '#5fb8e0'); r(6, 3, 2, 1, 'w'); r(5, 10, 6, 3, 'd'); r(6, 10, 1, 2, 'B'); r(9, 10, 1, 2, 'r'); } },
    impressora: { name: 'Impressora', d() { slab(1, 1, 14, 11, '#cdd5de'); r(3, 3, 10, 4, 'd'); r(4, 4, 8, 1, 'm'); r(11, 9, 2, 1, 'v'); r(3, 9, 5, 1, 'm'); r(3, 10, 10, 6, K); paper(4, 10, 8, 5); } },
    'mesa-reuniao': { name: 'Mesa de reunião', w: 4, h: 2, grow: true, light: { r: 3, c: '#5fe3ff', p: 0.3 }, d(W, H) { const m = H / 2; oval(0, 0, H, H, K); oval(W - H, 0, H, H, K); r(m, 0, W - H, H, K); oval(1, 1, H - 2, H - 2, '#4a3426'); oval(W - H + 1, 1, H - 2, H - 2, '#4a3426'); r(m, 1, W - H, H - 2, '#4a3426'); r(m, 1, W - H, 1, '#7a5a42'); r(m, H - 2, W - H, 1, '#2f2018'); r(m - 2, m - 2, W - H + 4, 4, K); glow(m - 1, m - 1, W - H + 2, 2, 'c'); for (let x = m; x < W - m; x += 16) { paper(x + 3, 4, 5, 6); paper(x + 8, H - 10, 5, 6); flask(x + 11, 4, 4, 'l'); } } },
    tela: { name: 'Tela de parede', w: 2, up: 1, grow: true, tints: ['#5fe3ff', '#ff5fa8', '#5fd38a', '#f2c14e'], light: { r: 3, c: 0, p: 0.45 }, d(W, H, o) { for (let j = 0; j < 8; j++) r(2 - Math.floor(j / 3), 4 + j, W - 4 + Math.floor(j / 3) * 2, 1, o.tint + ['70', '5c', '4a', '3a', '2b', '1e', '13', '0a'][j]); slab(0, 0, W, 5, 'b'); r(1, 3, W - 2, 1, o.tint); r(3, 3, W - 6, 1, tom(o.tint, 0.6)); } }
  });

  /* ---------- 6. TECNOLOGIA ---------- */
  ART.addPieces('tecnologia', 'Tecnologia', {
    terminal: { name: 'Terminal', light: { r: 2, c: '#5fe3ff', p: 0.4 }, tints: ['#5fe3ff', '#5fd38a', '#f2c14e'], d(W, H, o) { slab(1, 1, 14, 13, '#5b6880'); screen(3, 2, 10, 6, o.tint); slab(3, 8, 10, 5, 'l'); rows3(4, 9, 8, ['m']); rows3(5, 11, 6, ['m']); } },
    rack: { name: 'Rack de servidor', up: 4, grow: true, tall: true, light: { r: 1.5, c: '#5fd38a', p: 0.3 }, d(W, H) { units(W, 16).forEach(([x, w, i]) => { slab(x, 0, w, H, '#2f3643'); for (let y = 3; y < H - 6; y += 3) { r(x + 3, y, w - 6, 1, '#1c2230'); r(x + 3, y + 1, w - 6, 1, '#465063'); } r(x + 1, H - 4, w - 2, 3, K); for (let a = 0; a < (w - 4) / 2; a++) { const q = hash(a, i + W, 36); r(x + 2 + a * 2, H - 3, 1, 1, q > 0.75 ? 'y' : q > 0.35 ? 'v' : 'c'); } }); } },
    console: { name: 'Console', w: 2, grow: true, tints: ['#5fe3ff', '#f2c14e', '#5fd38a'], light: { r: 2.5, c: 0, p: 0.4 }, d(W, H, o) { slab(0, 1, W, 14, '#465268'); r(1, 10, W - 2, 4, '#59667f'); units(W - 2, 15).forEach(([x, w, i]) => { screen(x + 2, 2, w - 2, 7, i % 3 === 1 ? '#5fd38a' : o.tint, i % 3); rows3(x + 3, 11, w - 5, ['r', 'y', 'l', 'v']); r(x + 3, 13, 4, 1, 'd'); }); } },
    'painel-eletrico': { name: 'Painel elétrico', up: 2, d() { slab(1, 0, 14, 9, '#8392a6'); r(3, 2, 10, 5, '#3b4352'); dots([[4, 3], [6, 3], [8, 3]], 'y', 1, 3); dots([[10, 3], [11, 3]], 'r', 1, 2); line(4, 9, 2, 14, K, 2); line(8, 9, 9, 15, 'R', 1); line(11, 9, 13, 13, 'B', 1); } },
    gerador: { name: 'Gerador', w: 2, h: 2, up: 3, tints: ['#c39a3c', '#5f8a4c', '#59636f'], d(W, H, o) { slab(0, 3, 32, 26, o.tint); stripes(2, 25, 28, 3, 'y', K, 3); disc(3, 6, 17, 'd'); oval(5, 8, 13, 13, K); for (let i = 0; i < 6; i++) { const q = (i / 6) * 6.283; line(11, 14, 11 + Math.cos(q) * 5, 14 + Math.sin(q) * 5, 'm', 2); } r(10, 13, 3, 3, 'l'); slab(21, 6, 9, 9, 'e'); screen(22, 7, 7, 4, '#5fd38a'); dots([[23, 12], [25, 12]], 'v'); r(27, 12, 1, 1, 'r'); slab(22, 17, 7, 6, 'm'); r(24, 18, 1, 4, K); r(26, 18, 1, 4, K); slab(24, 0, 5, 6, 'e'); r(25, 1, 3, 2, K); } },
    antena: { name: 'Antena', w: 2, h: 2, up: 4, d() { disc(1, 1, 30, '#b4bdca'); oval(5, 5, 22, 22, '#9aa5b4'); oval(8, 8, 16, 16, '#c7cfd9'); oval(11, 11, 10, 10, '#aeb8c5'); [[6, 6], [25, 6], [15, 27]].forEach(([x, y]) => { line(16, 16, x, y, K, 3); line(16, 16, x, y, 'm'); }); disc(12, 12, 8, 'e'); r(15, 15, 2, 2, 'r'); } },
    camera: { name: 'Câmera', up: 3, d() { r(6, 0, 4, 4, K); r(7, 0, 2, 3, 'm'); slab(4, 3, 8, 8, '#dfe5ec'); r(5, 10, 6, 3, K); r(6, 11, 4, 1, 'C'); r(10, 4, 1, 1, 'r'); } },
    holoprojetor: { name: 'Holoprojetor', w: 2, h: 2, up: 1, tints: ['#5fe3ff', '#ff5fa8', '#5fd38a'], light: { r: 3, c: 0, p: 0.5 }, d(W, H, o) { disc(2, 2, 28, 'd'); oval(5, 5, 22, 22, tom(o.tint, -0.55)); oval(6, 6, 20, 20, '#1c2230'); for (let i = 9; i < 24; i += 4) { r(i, 9, 1, 14, o.tint + '55'); r(9, i, 14, 1, o.tint + '55'); } r(11, 13, 4, 7, o.tint + 'bb'); r(16, 10, 5, 10, o.tint + 'bb'); r(16, 10, 5, 1, 'w'); r(11, 13, 4, 1, 'w'); r(12, 21, 9, 1, o.tint); dots([[15, 3], [15, 27], [3, 15], [27, 15]], o.tint, 2, 2); } },
    nucleo: { name: 'Núcleo de energia', w: 2, h: 2, up: 3, grow: true, tints: ['#5fe3ff', '#b57bff', '#e88a3a'], light: { r: 6, c: 0, p: 0.9 }, d(W, H, o) { const S = Math.min(W, H); const z = S / 32; const q = (v) => Math.round(v * z); disc(0, 0, S, 'e'); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; r(Math.round(S / 2 + Math.cos(a) * q(13)) - 1, Math.round(S / 2 + Math.sin(a) * q(13)) - 1, 3, 3, K); r(Math.round(S / 2 + Math.cos(a) * q(13)), Math.round(S / 2 + Math.sin(a) * q(13)), 1, 1, 'l'); } oval(q(5), q(5), q(22), q(22), K); oval(q(6), q(6), q(20), q(20), tom(o.tint, -0.5)); oval(q(8), q(8), q(16), q(16), o.tint); oval(q(11), q(11), q(10), q(10), tom(o.tint, 0.55)); oval(q(13), q(13), q(6), q(6), 'w'); [[15, 1], [15, 25], [1, 15], [25, 15]].forEach(([x, y], i) => { r(q(x) - (i > 1 ? 0 : 1), q(y) - (i > 1 ? 1 : 0), i > 1 ? q(6) : q(2) + 2, i > 1 ? q(2) + 2 : q(6), K); r(q(x), q(y), i > 1 ? q(6) : q(2), i > 1 ? q(2) : q(6), 'm'); }); } },
    cabos: { name: 'Cabos no chão', w: 2, up: 0, grow: true, n: 4, d(W, H, o) { ['#1c2230', 'R', 'B', '#1c2230', '#8a6f2c'].forEach((q, i) => { let y = 3 + i * ((H - 6) / 5); for (let x = 0; x < W; x += 2) { y = Math.max(1, Math.min(H - 3, y + (hash(x, i + o.seed, 37) - 0.5) * 3)); r(x, Math.round(y), 2, 2, K); r(x, Math.round(y), 2, 1, q); } }); } },
    'drone-desligado': { name: 'Drone desligado', up: 1, d() { [[0, 0], [10, 0], [0, 10], [10, 10]].forEach(([x, y]) => { disc(x, y, 6, 'm'); r(x + 1, y + 2, 4, 1, 'l'); }); line(4, 4, 11, 11, K, 2); line(11, 4, 4, 11, K, 2); disc(4, 4, 8, 'e'); r(7, 7, 2, 2, K); r(12, 13, 2, 1, 'o'); } },
    catraca: { name: 'Catraca', d() { slab(0, 1, 5, 14, '#8392a6'); slab(11, 1, 5, 14, '#8392a6'); r(1, 3, 3, 3, 'd'); r(2, 4, 1, 1, 'v'); r(12, 3, 3, 3, 'd'); r(13, 4, 1, 1, 'v'); r(4, 7, 8, 3, K); r(4, 8, 8, 1, 'l'); r(7, 6, 2, 5, K); r(7, 7, 2, 3, 'y'); } }
  });

  /* ---------- 7. RUA ---------- */
  const SIGNS = [['#ff5fa8', 'BAR'], ['#5fe3ff', '24H'], ['#f2c14e', 'HOTEL'], ['#5fd38a', 'MED'], ['#b57bff', 'VR'], ['#ff5a5f', 'RAMEN']];
  ART.addPieces('rua', 'Rua', {
    hidrante: { name: 'Hidrante', d() { r(1, 6, 14, 4, K); r(2, 7, 12, 2, 'R'); disc(3, 3, 10, 'r'); disc(5, 5, 6, '#ef7a80'); r(7, 7, 2, 2, 'R'); } },
    lixeira: { name: 'Lixeira', tints: ['#59636f', '#4f7a5c', '#3f6fae'], d(W, H, o) { disc(1, 1, 14, o.tint); oval(4, 4, 8, 8, K); r(5, 6, 3, 3, 'w'); r(8, 5, 3, 2, 'o'); r(8, 8, 2, 2, 'm'); r(6, 9, 2, 1, 'v'); } },
    cacamba: { name: 'Caçamba', w: 2, up: 3, tints: ['#3f7a56', '#3f6fae', '#8a5a2e'], d(W, H, o) { slab(0, 1, 32, 14, o.tint, true); slab(1, 2, 15, 11, tom(o.tint, 0.1)); slab(16, 2, 15, 11, tom(o.tint, -0.1)); r(4, 5, 9, 1, tom(o.tint, -0.3)); r(4, 8, 9, 1, tom(o.tint, -0.3)); r(19, 5, 9, 1, tom(o.tint, -0.35)); r(19, 8, 9, 1, tom(o.tint, -0.35)); r(6, 13, 5, 2, K); r(21, 13, 5, 2, K); r(28, 0, 4, 4, K); r(29, 1, 2, 2, '#8d99a9'); } },
    'barraca-comida': { name: 'Barraca de comida', w: 2, h: 2, up: 4, tints: ['#d9434a', '#2a8fb0', '#e88a3a'], light: { r: 3.5, c: '#ffcf8a', p: 0.6 }, d(W, H, o) { slab(1, 17, 30, 14, '#8a5c3c'); disc(3, 19, 9, 'd'); oval(5, 21, 5, 5, '#e88a3a'); flask(13, 21, 6, 'n'); flask(20, 20, 5, 'v'); flask(25, 22, 5, 'r'); r(3, 29, 26, 1, '#6d4527'); r(0, 0, 32, 18, K); for (let x = 0; x < 30; x += 6) { r(1 + x, 1, 3, 16, o.tint); r(4 + x, 1, 3, 16, 'w'); r(1 + x, 1, 3, 1, tom(o.tint, 0.4)); } r(1, 13, 30, 1, SHADE); for (let x = 0; x < 32; x += 6) r(x, 17, 2, 1, K); lamp(4, 15, 'O'); lamp(26, 15, 'O'); } },
    venda: { name: 'Máquina de venda', up: 3, tints: ['#d9434a', '#2a8fb0', '#8a5ec0'], light: { r: 2.5, c: '#8fe6ff', p: 0.5 }, d(W, H, o) { slab(0, 0, 16, 14, o.tint); r(3, 2, 10, 1, tom(o.tint, -0.4)); r(3, 4, 10, 1, tom(o.tint, -0.4)); r(1, 7, 14, 6, K); glow(2, 8, 9, 4, '#8fe6ff'); dots([[3, 10], [5, 10], [7, 10], [9, 10]], 'r', 1, 2); dots([[4, 10], [8, 10]], 'y', 1, 2); r(12, 8, 2, 1, 'v'); r(12, 10, 2, 2, 'l'); } },
    neon: { name: 'Placa neon', w: 2, up: 3, tints: SIGNS.map((q) => q[0]), light: { r: 3.5, c: 0, p: 0.7, at: [0, 0.35] }, d(W, H, o) { const word = (SIGNS.find((q) => q[0] === o.tint) || SIGNS[0])[1]; slab(1, 0, 30, 11, '#1c2230'); r(3, 9, 26, 1, tom(o.tint, -0.3)); r(3, 1, 26, 1, tom(o.tint, -0.3)); text(word, Math.round(16 - (word.length * 4 - 1) / 2), 3, tom(o.tint, 0.35)); for (let j = 0; j < 4; j++) r(4 + j, 11 + j, 24 - j * 2, 1, o.tint + ['66', '44', '28', '12'][j]); } },
    banco: { name: 'Banco de praça', w: 2, d(W) { r(3, 1, 3, 13, K); r(W - 6, 1, 3, 13, K); slab(0, 1, W, 4, '#8a5c3c'); slab(0, 5, W, 4, '#a06a3e'); slab(0, 9, W, 4, '#a06a3e'); r(4, 6, 1, 2, 'l'); r(W - 5, 6, 1, 2, 'l'); r(4, 10, 1, 2, 'l'); r(W - 5, 10, 1, 2, 'l'); } },
    cone: { name: 'Cone', d() { slab(3, 3, 10, 10, '#c9682a'); disc(4, 4, 8, 'o'); oval(5, 5, 6, 6, 'w'); oval(6, 6, 4, 4, 'o'); r(7, 7, 2, 2, '#ffc08a'); } },
    semaforo: { name: 'Semáforo', h: 2, up: 4, light: { r: 2, c: '#ff5a5f', p: 0.4, at: [0, -0.75] }, d() { disc(4, 22, 9, 'e'); r(7, 10, 3, 14, K); r(8, 11, 1, 12, 'l'); slab(3, 0, 11, 13, '#1c2230'); oval(6, 1, 5, 4, 'r'); oval(6, 5, 5, 4, '#6b5520'); oval(6, 9, 5, 3, '#265c3c'); r(7, 2, 2, 1, '#ffc9cb'); } },
    bueiro: { name: 'Bueiro', up: 0, d() { disc(1, 1, 14, '#59636f'); oval(3, 3, 10, 10, '#3b4352'); for (let i = 4; i < 12; i += 2) { r(4, i, 8, 1, '#6c7787'); } r(7, 4, 2, 8, '#59636f'); r(3, 7, 1, 2, K); r(12, 7, 1, 2, K); } },
    moto: { name: 'Moto', h: 2, tints: ['#d9434a', '#2a8fb0', '#f2c14e', '#59636f'], d(W, H, o) { [[6, 0], [6, 23]].forEach(([x, y]) => { r(x, y + 1, 4, 7, K); r(x + 1, y, 2, 9, K); r(x + 1, y + 1, 1, 7, 'e'); }); slab(4, 9, 8, 9, 'd'); r(1, 8, 3, 7, K); r(2, 9, 1, 5, 'l'); slab(5, 4, 6, 9, '#2b313c'); r(6, 6, 4, 1, 'e'); slab(4, 13, 8, 9, o.tint); r(6, 15, 3, 4, tom(o.tint, 0.35)); r(2, 21, 12, 3, K); r(3, 22, 10, 1, 'l'); r(0, 19, 3, 4, K); r(1, 20, 1, 2, 'm'); r(13, 19, 3, 4, K); r(14, 20, 1, 2, 'm'); slab(5, 22, 6, 5, o.tint); r(6, 25, 4, 2, 'O'); r(6, 3, 4, 1, 'r'); } },
    'ponto-onibus': { name: 'Ponto de ônibus', w: 3, up: 4, light: { r: 2.5, c: '#5fe3ff', p: 0.35 }, d(W) { slab(0, 0, W, 14, '#59636f'); r(2, 2, W - 4, 9, '#6fb6cc'); for (let x = 10; x < W - 4; x += 12) r(x, 2, 1, 9, '#59636f'); line(4, 9, 12, 2, '#cfeef7'); line(20, 9, 28, 2, '#cfeef7'); r(2, 12, W - 4, 1, 'c'); slab(W - 9, 2, 7, 9, '#1c2230'); r(W - 8, 4, 5, 1, 'y'); r(W - 8, 6, 4, 1, 'y'); } }
  });

  /* ---------- 8. BAR E MORADIA ---------- */
  ART.addPieces('moradia', 'Bar e moradia', {
    balcao: { name: 'Balcão', w: 3, grow: true, tints: ['#8a5c3c', '#59667f', '#d3dae3'], d(W, H, o) { slab(0, 1, W, H - 3, tom(o.tint, -0.25)); r(2, 3, W - 4, H - 8, o.tint); r(2, 3, W - 4, 1, tom(o.tint, 0.4)); r(1, H - 4, W - 2, 1, tom(o.tint, 0.15)); units(W, 20).forEach(([x, w, i]) => { const q = hash(i, W, 38); if (q > 0.66) { flask(x + 5, 4, 5, 'o'); flask(x + 11, 5, 4, 'w'); } else if (q > 0.33) { flask(x + 6, 5, 4, 'c'); r(x + 12, 4, 3, 4, K); r(x + 12, 4, 2, 3, 'V'); } else r(x + 4, 5, Math.max(2, w - 10), 1, tom(o.tint, -0.12)); }); } },
    banqueta: { name: 'Banqueta', tints: ['#b8444a', '#3f6fae', '#2f3542', '#c39a3c'], d(W, H, o) { disc(3, 3, 10, 'l'); oval(4, 4, 8, 8, K); oval(5, 5, 6, 6, o.tint); r(6, 6, 2, 1, tom(o.tint, 0.5)); } },
    'mesa-redonda': { name: 'Mesa redonda', w: 2, h: 2, grow: true, tints: WOODS, d(W, H, o) { const S = Math.min(W, H); disc(0, 0, S, o.tint); oval(3, 3, S - 6, S - 6, tom(o.tint, -0.12)); oval(4, 4, S - 8, S - 8, o.tint); if (S > 28) { flask(8, 9, 6, 'o'); disc(17, 8, 8, 'w'); r(20, 11, 2, 2, 'n'); disc(9, 17, 8, 'w'); r(12, 20, 2, 2, 'v'); flask(20, 19, 5, 'c'); } else { flask(5, 5, 5, 'o'); if (S > 20) { disc(11, 11, 7, 'w'); r(14, 14, 1, 1, 'n'); } } } },
    geladeira: { name: 'Geladeira', up: 4, d() { slab(0, 0, 16, 14, '#cdd5de'); r(2, 2, 12, 1, '#aeb8c5'); r(5, 4, 3, 3, 'y'); r(9, 5, 4, 3, 'w'); r(1, 9, 14, 1, K); r(1, 10, 14, 3, '#dfe6ee'); r(3, 11, 1, 1, K); r(9, 9, 1, 4, K); r(11, 11, 2, 1, K); } },
    fogao: { name: 'Fogão', d() { slab(0, 0, 16, 15, '#8392a6'); r(1, 1, 14, 10, '#3b4352'); [[2, 1], [9, 1], [2, 6], [9, 6]].forEach(([x, y], i) => { oval(x, y, 5, 5, K); oval(x + 1, y + 1, 3, 3, i === 1 ? '#ff7a3a' : '#59636f'); }); r(1, 11, 14, 1, K); dots([[3, 12], [6, 12], [9, 12], [12, 12]], 'l', 1, 2); } },
    cama: { name: 'Cama', w: 2, h: 2, grow: true, tints: ['#3f6fae', '#b8444a', '#4f7a5c', '#8a5ec0', '#a08a5e'], d(W, H, o) { bed(W, H, { frame: '#6f4a30', cover: o.tint }); } },
    beliche: { name: 'Beliche', h: 2, up: 4, tints: ['#4f7a5c', '#3f6fae', '#a08a5e'], d(W, H, o) { bed(W, H, { frame: 'm', cover: o.tint }); r(0, 1, 2, H - 2, K); r(14, 1, 2, H - 2, K); r(0, 1, 1, H - 2, 'l'); r(15, 1, 1, H - 2, 'm'); for (let y = 16; y < 27; y += 3) r(12, y, 4, 1, 'l'); r(0, H - 2, 16, 1, 'm'); } },
    'guarda-roupa': { name: 'Guarda-roupa', w: 2, up: 4, tall: true, tints: ['#8a5c3c', '#59667f'], d(W, H, o) { slab(0, 0, W, 13, o.tint); r(3, 2, W - 6, 6, tom(o.tint, -0.15)); r(1, 9, W - 2, 1, K); r(1, 10, W - 2, 2, tom(o.tint, 0.18)); r(W / 2 - 1, 9, 1, 4, K); r(W / 2 - 4, 10, 1, 2, 'y'); r(W / 2 + 2, 10, 1, 2, 'y'); } },
    televisao: { name: 'Televisão', w: 2, light: { r: 3, c: '#8fd4ff', p: 0.45 }, d(W) { slab(2, 0, W - 4, 9, '#6f4a30'); slab(4, 3, W - 8, 4, '#1c2230'); r(5, 6, W - 10, 1, '#8fd4ff'); for (let j = 0; j < 7; j++) r(4 - Math.floor(j / 3), 9 + j, W - 8 + Math.floor(j / 3) * 2, 1, '#8fd4ff' + ['66', '55', '44', '33', '24', '16', '0a'][j]); } },
    jukebox: { name: 'Jukebox', up: 3, light: { r: 2.5, c: '#ff5fa8', p: 0.55 }, d() { slab(0, 0, 16, 14, '#8f2228'); oval(2, 1, 12, 9, 'y'); oval(3, 2, 10, 8, 'P'); oval(4, 3, 8, 7, 'c'); oval(5, 4, 6, 6, '#1c2230'); r(7, 6, 2, 2, 'w'); r(1, 10, 14, 1, K); rows3(3, 11, 10, ['y', 'w']); r(4, 12, 8, 1, 'O'); } },
    tapete: { name: 'Tapete', w: 3, h: 2, up: 0, grow: true, tints: ['#8f3a40', '#3a4c7c', '#4f6b45', '#7a5c96', '#a08a5e'], d(W, H, o) { r(0, 1, W, H - 2, tom(o.tint, -0.35)); r(1, 2, W - 2, H - 4, o.tint); r(3, 4, W - 6, H - 8, tom(o.tint, 0.28)); r(4, 5, W - 8, H - 10, o.tint); for (let x = 7; x < W - 7; x += 6) for (let y = 8; y < H - 8; y += 5) { r(x + ((y - 8) % 2) * 3, y, 2, 2, tom(o.tint, 0.3)); } for (let x = 1; x < W; x += 2) { r(x, 0, 1, 1, 'f'); r(x, H - 1, 1, 1, 'f'); } } },
    'capsula-dormir': { name: 'Cápsula de dormir', h: 2, up: 3, light: { r: 1.5, c: '#f2c14e', p: 0.3 }, d(W, H) { slab(0, 0, 16, H, '#cdd5de'); r(2, 3, 12, 20, K); r(3, 4, 10, 18, '#3a4c7c'); r(4, 5, 8, 5, 'w'); r(3, 12, 10, 10, '#6f86b8'); r(3, 12, 10, 1, '#a3b4d8'); line(4, 20, 11, 7, 'rgba(255, 255, 255, 0.35)'); r(3, 26, 10, 2, 'y'); r(5, 29, 6, 1, 'm'); } },
    sinuca: { name: 'Mesa de sinuca', w: 3, h: 2, d(W, H) { slab(0, 0, W, H, '#6f4a30'); r(3, 3, W - 6, H - 6, K); r(4, 4, W - 8, H - 8, '#2f8a5a'); r(4, 4, W - 8, 1, '#1d5a3a'); r(4, 4, 1, H - 8, '#1d5a3a'); [[3, 3], [W / 2 - 1, 2], [W - 6, 3], [3, H - 6], [W / 2 - 1, H - 5], [W - 6, H - 6]].forEach(([x, y]) => r(x, y, 3, 3, K)); [[30, 14, 'r'], [33, 12, 'y'], [33, 16, 'B'], [36, 14, 'o'], [36, 10, 'P'], [36, 18, 'V'], [14, 15, 'w'], [22, 22, 'k']].forEach(([x, y, q]) => { r(x, y, 2, 2, q); r(x, y + 2, 2, 1, '#1d5a3a'); }); line(6, 24, 18, 18, 'n'); } },
    bebidas: { name: 'Prateleira de bebidas', w: 2, up: 3, grow: true, light: { r: 2, c: '#ffcf8a', p: 0.4 }, d(W) { slab(0, 0, W, 9, '#6f4a30'); r(2, 2, W - 4, 5, '#2f2018'); for (let x = 3; x < W - 4; x += 4) { const q = ['V', 'o', 'c', 'r', 'y', 'w', 'P'][Math.floor(hash(x, W, 39) * 7)]; oval(x, 2, 4, 4, K); r(x + 1, 3, 2, 2, q); r(x + 1, 3, 1, 1, 'w'); } r(2, 7, W - 4, 1, 'O'); } }
  });

  /* ---------- 9. INDÚSTRIA E SUCATA ---------- */
  const RUST = ['#8a5232', '#6c7787', '#b5673a', '#4a5364', '#98a4b4', '#5b3c29', '#7a4238'];
  function scrap(x0, y0, W, H, seed) { // monte de sucata: massa escura embaixo, ferros e chapas por cima
    for (let i = 0; i < 16; i++) { const q = (i / 16) * 6.283; const k = 0.31 + hash(i, seed, 61) * 0.1; const d = Math.min(W, H) * 0.34; oval(Math.round(x0 + W / 2 + Math.cos(q) * W * k - d / 2), Math.round(y0 + H / 2 + Math.sin(q) * H * k - d / 2), Math.round(d), Math.round(d), '#2b2825'); }
    oval(Math.round(x0 + W * 0.12), Math.round(y0 + H * 0.12), Math.round(W * 0.76), Math.round(H * 0.76), '#4a433c');
    const n = Math.round((W * H) / 17);
    for (let i = 0; i < n; i++) { // de fora para dentro: o topo do monte fica por cima
      const q = i * 2.4 + seed; const k = Math.sqrt(1 - i / n) * 0.42; const x = Math.round(x0 + W / 2 + Math.cos(q) * W * k); const y = Math.round(y0 + H / 2 + Math.sin(q) * H * k); const col = tom(RUST[Math.floor(hash(i, seed, 64) * RUST.length)], 0.16 - k * 0.5); const kind = hash(seed, i, 65);
      if (kind > 0.88) { oval(x - 4, y - 4, 8, 8, K); oval(x - 3, y - 3, 6, 6, col); oval(x - 1, y - 1, 2, 2, K); } else if (kind > 0.68) { const [a, b] = hash(i, seed, 68) > 0.5 ? [5, 3] : [4, -4]; line(x - a, y - b, x + a, y + b, K, 4); line(x - a, y - b, x + a, y + b, col, 2); line(x - a, y - b - 1, x + a, y + b - 1, tom(col, 0.4)); } else { const w = 6 + Math.floor(hash(i, seed, 66) * 5); const h = 5 + Math.floor(hash(seed, i, 67) * 4); slab(x - (w >> 1), y - (h >> 1), w, h, col, true); if (kind < 0.3) r(x - (w >> 1) + 2, y, w - 4, 1, tom(col, -0.35)); }
    }
  }
  const tyre = (x, y, d) => { disc(x, y, d, '#2f3542'); oval(x + 2, y + 2, d - 4, d - 4, '#4a5364'); oval(x + 3, y + 3, d - 6, d - 6, K); oval(x + 4, y + 4, d - 8, d - 8, '#8d99a9'); };
  ART.addPieces('industria', 'Indústria e sucata', {
    esteira: { name: 'Esteira', w: 3, grow: true, d(W, H) { slab(0, 1, W, H - 2, '#59667f', true); r(1, 4, W - 2, H - 8, K); r(1, 5, W - 2, H - 10, '#2b313c'); for (let x = 3; x < W - 4; x += 7) for (let j = 0; j < Math.floor((H - 10) / 2); j++) { r(x + j, 5 + j, 2, 1, 'y'); r(x + j, H - 6 - j, 2, 1, 'y'); } for (let x = 4; x < W - 2; x += 8) { r(x, 2, 2, 1, 'l'); r(x, H - 3, 2, 1, 'l'); } } },
    prensa: { name: 'Prensa', w: 3, h: 3, up: 4, d(W, H) { slab(0, 0, W, H, '#c39a3c', true); stripes(1, 1, W - 2, 4, 'y', K, 3); stripes(1, H - 5, W - 2, 4, 'y', K, 3); inset(6, 7, W - 12, H - 14, '#2b2825'); scrap(6, 7, W - 12, H - 14, 5); slab(9, 11, W - 18, H - 22, '#8392a6', true); [[10, 12], [W - 14, 12], [10, H - 16], [W - 14, H - 16]].forEach(([x, y]) => { r(x, y, 4, 4, K); r(x + 1, y + 1, 2, 2, 'l'); }); disc(W / 2 - 7, H / 2 - 7, 14, 'l'); disc(W / 2 - 4, H / 2 - 4, 8, 'm'); slab(W - 5, 16, 5, 12, 'e'); r(W - 3, 19, 1, 2, 'r'); r(W - 3, 23, 1, 2, 'v'); } },
    guindaste: { name: 'Guindaste', w: 3, h: 5, up: 4, d(W, H) { [[5, 0], [35, 0]].forEach(([x]) => { slab(x, H - 34, 8, 32, 'd'); for (let y = H - 31; y < H - 4; y += 4) r(x + 1, y, 6, 1, 'm'); }); slab(11, H - 32, 26, 28, '#d9a53a'); r(14, H - 14, 20, 7, tom('#d9a53a', -0.2)); stripes(12, H - 8, 24, 3, 'y', K, 3); slab(12, H - 31, 10, 13, '#2a6f8a'); r(14, H - 29, 5, 2, '#d8f4fb'); r(22, 6, 9, H - 34, K); r(23, 7, 1, H - 37, 'y'); r(29, 7, 1, H - 37, 'y'); for (let y = 8; y < H - 34; y += 6) { line(24, y, 28, y + 5, 'o'); line(28, y, 24, y + 5, '#b5673a'); } disc(16, 0, 21, 'm'); disc(20, 4, 13, 'e'); r(25, 9, 3, 3, 'r'); disc(23, H - 25, 11, 'e'); } },
    tubulacao: { name: 'Tubulação', w: 3, up: 2, grow: true, tints: ['#8392a6', '#b5673a', '#4f8a68', '#c39a3c'], d(W, H, o) { r(0, 4, W, 8, K); r(0, 5, W, 6, o.tint); r(0, 6, W, 1, tom(o.tint, 0.45)); r(0, 9, W, 2, tom(o.tint, -0.3)); units(W, 24).concat([[W, 0]]).forEach(([x]) => { const a = Math.max(0, Math.min(W - 4, x - 2)); slab(a, 2, 4, 12, tom(o.tint, -0.12)); }); } },
    valvula: { name: 'Válvula', tints: ['#d9434a', '#f2c14e', '#5fb0e0'], d(W, H, o) { r(0, 4, W, 8, K); r(0, 5, W, 6, '#8392a6'); r(0, 6, W, 1, '#b4bdca'); r(0, 9, W, 2, '#59667f'); oval(2, 2, 12, 12, K); oval(3, 3, 10, 10, o.tint); oval(5, 5, 6, 6, K); oval(6, 6, 4, 4, '#6c7787'); r(7, 3, 2, 10, o.tint); r(3, 7, 10, 2, o.tint); r(7, 7, 2, 2, 'w'); } },
    sucata: { name: 'Pilha de sucata', w: 2, h: 2, up: 4, grow: true, tall: true, n: 6, d(W, H, o) { scrap(0, 0, W, H, o.seed); } },
    pneus: { name: 'Pneus', w: 1, h: 1, up: 3, d() { tyre(0, 0, 11); tyre(5, 5, 11); } },
    motor: { name: 'Motor', d() { slab(2, 1, 12, 14, '#59636f'); [[3, 3], [8, 3], [3, 8], [8, 8]].forEach(([x, y]) => { oval(x, y, 5, 5, K); oval(x + 1, y + 1, 3, 3, 'l'); }); r(0, 5, 3, 6, K); r(1, 6, 1, 4, 'o'); r(13, 4, 3, 8, K); r(14, 5, 1, 6, '#b5673a'); r(6, 13, 4, 2, 'y'); } },
    solda: { name: 'Bancada de solda', w: 2, light: { r: 2, c: '#8fd4ff', p: 0.5 }, d(W) { slab(0, 1, W, 14, '#6c7787'); r(2, 3, W - 4, 1, '#98a4b4'); slab(3, 5, 9, 7, '#8a5232'); line(20, 4, 14, 9, K, 3); line(20, 4, 14, 9, 'o'); r(11, 8, 3, 3, '#ffffff'); r(10, 9, 5, 1, 'c'); r(12, 7, 1, 5, 'c'); slab(22, 4, 7, 8, 'd'); r(23, 6, 5, 2, 'C'); dots([[9, 13], [15, 12], [17, 10]], 'y'); } },
    combustivel: { name: 'Tanque de combustível', w: 2, h: 2, up: 4, grow: true, tints: ['#cdd5de', '#b5533a', '#c39a3c'], d(W, H, o) { const S = Math.min(W, H); disc(0, 0, S, o.tint); oval(4, 4, S - 8, S - 8, tom(o.tint, -0.18)); oval(5, 5, S - 10, S - 10, o.tint); const m = S / 2; r(m - 5, m - 5, 10, 10, K); r(m - 4, m - 4, 8, 8, 'y'); r(m - 1, m - 3, 2, 5, 'r'); r(m - 2, m - 1, 4, 3, 'r'); r(m, m, 1, 2, 'y'); r(m - 2, 0, 1, 6, K); r(m + 2, 0, 1, 6, K); r(m - 1, 1, 3, 1, 'l'); r(m - 1, 3, 3, 1, 'l'); disc(S - 13, S - 13, 7, 'm'); } },
    empilhadeira: { name: 'Empilhadeira', h: 2, up: 3, d() { r(3, 21, 3, 11, K); r(4, 22, 1, 9, 'l'); r(10, 21, 3, 11, K); r(11, 22, 1, 9, 'l'); wheel(0, 3, 3, 6); wheel(13, 3, 3, 6); wheel(0, 14, 3, 6); wheel(13, 14, 3, 6); slab(1, 0, 14, 22, '#e0a83a'); stripes(3, 1, 10, 2, 'y', K, 2); slab(3, 6, 10, 10, 'd'); r(5, 8, 6, 5, '#2b313c'); r(4, 7, 8, 1, 'l'); r(6, 9, 4, 3, 'R'); r(2, 19, 12, 2, K); r(3, 19, 10, 1, 'l'); r(12, 4, 2, 1, 'o'); } },
    mecha: { name: 'Carcaça de mecha', w: 3, h: 3, up: 4, d() { line(24, 24, 9, 40, K, 9); line(24, 24, 9, 40, '#59667f', 7); line(26, 26, 38, 42, K, 9); line(26, 26, 38, 42, '#59667f', 7); slab(3, 37, 11, 10, '#6c7a93'); slab(33, 38, 11, 9, '#6c7a93'); slab(1, 9, 11, 20, '#59667f'); slab(2, 27, 9, 8, '#8a5232'); slab(12, 6, 24, 23, '#7d8a9c'); r(15, 9, 18, 3, '#98a4b4'); slab(17, 13, 14, 11, '#2b313c'); line(19, 21, 28, 14, '#4a7f93'); r(24, 15, 5, 6, K); slab(18, 0, 12, 8, '#6c7a93'); r(20, 5, 8, 2, K); r(22, 5, 2, 1, 'R'); slab(39, 2, 8, 17, '#8a5232'); line(36, 12, 41, 9, 'R', 1); line(35, 15, 40, 14, 'y', 1); dots([[14, 26], [30, 25], [33, 8], [13, 8]], '#8a5232', 2, 2); } },
    trailer: { name: 'Trailer', w: 2, h: 4, up: 4, tall: true, tints: ['#d8c7a0', '#9fb8c4', '#b88a7a'], d(W, H, o) { r(14, H - 4, 4, 4, K); r(15, H - 4, 2, 3, 'l'); wheel(0, 24, 3, 9); wheel(29, 24, 3, 9); wheel(0, 35, 3, 9); wheel(29, 35, 3, 9); slab(1, 0, 30, H - 4, o.tint); r(4, 3, 24, H - 11, tom(o.tint, 0.18)); for (let y = 9; y < H - 12; y += 8) r(4, y, 24, 1, tom(o.tint, -0.15)); slab(8, 12, 9, 9, 'm'); r(10, 14, 5, 5, K); r(11, 15, 3, 1, 'l'); slab(18, 36, 8, 8, '#8fd4e6'); r(6, 30, 6, 4, '#8a5232'); r(6, 30, 6, 1, '#b5673a'); r(1, H - 8, 30, 1, tom(o.tint, -0.3)); } }
  });

  /* ---------- 10. NATUREZA E ABISMO ---------- */
  const LEAF = [['#0e2415', '#1d4a2b', '#2f7a42', '#5aa85a'], ['#1a2a10', '#3a5a24', '#5c8a34', '#93b84f'], ['#2a1a10', '#7a3a1c', '#b5602a', '#e09a4a']];
  ART.addPieces('natureza', 'Natureza e abismo', {
    arvore: { name: 'Árvore', w: 2, h: 2, up: 4, grow: true, n: 5, tints: ['#2f7a42', '#5c8a34', '#b5602a'], d(W, H, o) { canopy(W, H, o.seed, LEAF[['#2f7a42', '#5c8a34', '#b5602a'].indexOf(o.tint)] || LEAF[0]); } },
    'arvore-seca': { name: 'Árvore seca', w: 2, h: 2, up: 2, n: 4, d(W, H, o) { const limbs = []; for (let i = 0; i < 6; i++) { const q = (i / 6) * 6.283 + o.seed + hash(i, o.seed, 71) * 0.7; const k = 11 + hash(o.seed, i, 72) * 4; const [a, b] = [16 + Math.cos(q) * k, 16 + Math.sin(q) * k]; limbs.push([16, 16, a, b, i % 2 ? 1 : 2]); [-0.6, 0.6].forEach((t) => limbs.push([16 + Math.cos(q) * k * 0.55, 16 + Math.sin(q) * k * 0.55, 16 + Math.cos(q + t) * k * 0.95, 16 + Math.sin(q + t) * k * 0.95, 1])); } limbs.forEach(([a, b, x, y, t]) => line(a, b, x, y, K, t + 2)); limbs.forEach(([a, b, x, y, t]) => line(a, b, x, y, '#7a6048', t)); limbs.filter((q) => q[4] === 2).forEach(([a, b, x, y]) => line(a, b, x, y, '#a08560')); disc(12, 12, 8, '#6a5038'); r(15, 15, 2, 2, '#4a3725'); } },
    arbusto: { name: 'Arbusto', n: 4, tints: ['#2f7a42', '#5c8a34', '#b5602a'], d(W, H, o) { canopy(16, 16, o.seed, LEAF[['#2f7a42', '#5c8a34', '#b5602a'].indexOf(o.tint)] || LEAF[0]); if (o.seed % 2) dots([[5, 6], [10, 9], [7, 11]], 'r', 1, 1); } },
    pedra: { name: 'Pedra', n: 4, tints: ['#7d8794', '#6d6980', '#a08a6a'], d(W, H, o) { const q = o.seed; rock(1 + (q % 2), 2, 13 - (q % 2) * 2, 12 - (q % 3), o.tint, q); if (q > 1) rock(10, 9, 6, 6, tom(o.tint, -0.1), q + 9); } },
    pedregulho: { name: 'Pedregulho', w: 2, h: 2, up: 4, grow: true, tall: true, n: 4, tints: ['#7d8794', '#6d6980', '#a08a6a'], d(W, H, o) { rock(1, 1, W - 3, H - 4, o.tint, o.seed); rock(Math.round(W * 0.55), Math.round(H * 0.6), Math.round(W * 0.42), Math.round(H * 0.38), tom(o.tint, -0.08), o.seed + 5); r(Math.round(W * 0.2), Math.round(H * 0.7), 4, 2, '#4a7a45'); r(Math.round(W * 0.3), Math.round(H * 0.18), 5, 1, '#5aa85a'); } },
    tronco: { name: 'Tronco caído', w: 3, d(W) { slab(2, 3, W - 3, 10, '#7a5638'); for (let x = 5; x < W - 9; x += 7) { r(x, 5 + (x % 3), 6, 1, '#5b3c29'); r(x + 2, 9, 5, 1, '#5b3c29'); } r(4, 4, W - 10, 1, '#a37a52'); oval(0, 3, 7, 10, K); oval(1, 4, 5, 8, 'n'); oval(2, 6, 3, 4, '#8a5c3c'); r(20, 0, 4, 5, K); r(21, 1, 2, 4, '#7a5638'); r(12, 4, 6, 2, '#4a8d4e'); r(30, 10, 5, 2, '#4a8d4e'); } },
    cogumelos: { name: 'Cogumelos', up: 1, tints: ['#b57bff', '#5fe3ff', '#d9434a'], light: { r: 1.8, c: 0, p: 0.4 }, d(W, H, o) { [[1, 2, 8], [8, 6, 7], [3, 9, 6]].forEach(([x, y, d]) => { disc(x, y, d, o.tint); dots([[x + 2, y + 2], [x + d - 3, y + 3], [x + 3, y + d - 3]], 'w'); }); } },
    cipo: { name: 'Cipó', w: 2, h: 2, up: 0, grow: true, n: 4, d(W, H, o) { for (let i = 0; i < 4; i++) { let y = 4 + i * ((H - 8) / 3); for (let x = 0; x < W; x += 2) { y = Math.max(1, Math.min(H - 4, y + (hash(x, i * 7 + o.seed, 73) - 0.5) * 5)); r(x, Math.round(y), 3, 2, '#1d4a2b'); r(x, Math.round(y), 2, 1, '#3f8248'); if (hash(i, x + o.seed, 74) > 0.72) { r(x, Math.round(y) + (x % 4 ? 2 : -2), 3, 2, '#2f7a42'); r(x, Math.round(y) + (x % 4 ? 2 : -2), 1, 1, '#83c96f'); } } } } },
    ossada: { name: 'Ossada', w: 2, up: 1, d() { disc(1, 3, 10, 'f'); r(3, 7, 2, 2, K); r(7, 7, 2, 2, K); r(5, 10, 2, 1, K); r(10, 7, 19, 3, K); r(11, 8, 17, 1, 'f'); for (let x = 13; x < 25; x += 4) { r(x, 3, 3, 10, K); r(x + 1, 4, 1, 8, 'f'); } r(27, 5, 4, 3, K); r(28, 6, 3, 1, 'f'); r(27, 9, 4, 3, K); r(28, 10, 3, 1, 'f'); } },
    casulo: { name: 'Casulo do abismo', w: 1, h: 2, up: 3, light: { r: 2, c: '#b57bff', p: 0.4 }, d(W, H) { for (let i = 0; i < 6; i++) { const a = i % 2 ? 15 : 0; line(8, 16, a, 2 + i * 5, '#2a1a3f', 2); } oval(1, 1, 14, H - 3, K); oval(2, 2, 12, H - 5, '#5a3a7a'); oval(3, 3, 8, H - 10, '#7a529c'); line(5, 5, 10, H - 8, '#3a2453', 1); line(10, 6, 5, H - 9, '#3a2453', 1); oval(5, 11, 6, 8, 'p'); oval(6, 12, 3, 4, '#e6d2ff'); } },
    gosma: { name: 'Gosma', w: 2, h: 2, up: 0, grow: true, n: 4, tints: ['#5fd38a', '#b57bff', '#d9a53a'], light: { r: 1.8, c: 0, p: 0.3 }, d(W, H, o) { const blobs = Array.from({ length: 7 }, (_, i) => { const q = i * 0.9 + o.seed; const d = Math.round(Math.min(W, H) * (0.24 + hash(i, o.seed, 75) * 0.24)); return [Math.round(W / 2 + Math.cos(q) * W * 0.26 - d / 2), Math.round(H / 2 + Math.sin(q) * H * 0.26 - d / 2), d]; }); blobs.forEach(([x, y, d]) => oval(x - 1, y - 1, d + 2, d + 2, tom(o.tint, -0.6))); blobs.forEach(([x, y, d]) => oval(x, y, d, d, tom(o.tint, -0.25))); blobs.forEach(([x, y, d]) => { oval(x + 1, y + 1, Math.max(2, d - 5), Math.max(2, d - 5), o.tint); r(x + 2, y + 2, 2, 1, 'w'); }); } },
    'cristal-apagado': { name: 'Cristal apagado', up: 2, n: 3, d(W, H, o) { [0.6, 2.3, 3.6, 5.2].forEach((q, i) => shard(8, 9, q + o.seed, 6 + (i % 2) * 2, 2, '#7d8da8')); shard(8, 9, 4.3 + o.seed, 8, 2.4, '#94a3bb'); } }
  });

  /* ---------- 11. SAQUE E MARCAS ---------- */
  ART.addPieces('marcas', 'Saque e marcas', {
    bau: { name: 'Baú', d() { slab(0, 2, 16, 12, '#8a5c3c'); r(1, 7, 14, 1, K); r(3, 3, 2, 10, 'y'); r(11, 3, 2, 10, 'y'); r(3, 3, 1, 10, 'O'); r(11, 3, 1, 10, 'O'); r(6, 6, 4, 4, K); r(7, 7, 2, 2, 'y'); } },
    cofre: { name: 'Cofre', up: 3, d() { slab(0, 0, 16, 15, '#59667f', true); inset(2, 2, 12, 10, '#465268'); disc(3, 3, 8, 'l'); r(6, 4, 2, 6, 'd'); r(4, 6, 6, 2, 'd'); r(12, 5, 1, 4, 'y'); r(3, 13, 3, 1, K); r(10, 13, 3, 1, K); } },
    mala: { name: 'Mala', tints: ['#8a5c3c', '#3b4352', '#b8444a'], d(W, H, o) { r(5, 2, 6, 4, K); r(6, 3, 4, 2, 'l'); slab(1, 4, 14, 10, o.tint); r(1, 8, 14, 1, tom(o.tint, -0.45)); r(4, 7, 2, 3, 'y'); r(10, 7, 2, 3, 'y'); } },
    mochila: { name: 'Mochila no chão', up: 1, tints: ['#4f7a5c', '#3f6fae', '#59636f'], d(W, H, o) { r(4, 0, 2, 4, K); r(10, 0, 2, 4, K); slab(2, 2, 12, 12, o.tint); slab(4, 7, 8, 6, tom(o.tint, 0.12)); r(5, 9, 6, 1, K); r(7, 9, 2, 1, 'y'); r(6, 4, 4, 1, tom(o.tint, -0.35)); } },
    arma: { name: 'Arma no chão', up: 1, d() { line(1, 11, 13, 4, K, 4); line(2, 11, 13, 4, 'm', 2); line(3, 10, 12, 4, 'l'); line(5, 10, 7, 13, K, 3); line(9, 8, 10, 11, K, 3); r(1, 10, 4, 3, 'G'); r(12, 3, 3, 2, K); } },
    cronos: { name: 'Pilha de Cronos', up: 1, light: { r: 1.2, c: '#f2c14e', p: 0.3 }, d() { [[1, 7, 6], [9, 8, 6], [5, 10, 6], [3, 3, 6], [8, 3, 6], [5, 6, 7]].forEach(([x, y, d]) => { disc(x, y, d, 'y'); r(x + 2, y + 2, 2, 2, '#a87a20'); }); r(13, 3, 1, 3, 'w'); r(12, 4, 3, 1, 'w'); } },
    corpo: { name: 'Corpo', w: 1, h: 2, up: 1, tints: ['#3b4352', '#7a4238', '#4f7a5c'], d(W, H, o) { oval(1, 13, 13, 14, 'rgba(143, 34, 40, 0.75)'); line(4, 11, 1, 18, K, 4); line(4, 11, 1, 18, o.tint, 2); line(11, 11, 14, 7, K, 4); line(11, 11, 14, 7, o.tint, 2); line(6, 20, 4, 29, K, 5); line(6, 20, 4, 29, '#2b313c', 3); line(9, 20, 12, 29, K, 5); line(9, 20, 12, 29, '#2b313c', 3); slab(3, 9, 10, 12, o.tint); disc(4, 1, 9, 'n'); oval(5, 1, 7, 5, 'g'); r(1, 18, 2, 2, 'n'); r(14, 5, 2, 2, 'n'); } },
    sangue: { name: 'Mancha de sangue', up: 0, n: 5, d(W, H, o) { for (let i = 0; i < 6; i++) { const q = i * 1.1 + o.seed * 2; const d = 3 + Math.floor(hash(i, o.seed, 76) * 6); oval(Math.round(8 + Math.cos(q) * 3 - d / 2), Math.round(8 + Math.sin(q) * 3 - d / 2), d, d, 'R'); } for (let i = 0; i < 7; i++) { const q = hash(i, o.seed, 77) * 6.283; const k = 5 + hash(o.seed, i, 78) * 3; r(Math.round(8 + Math.cos(q) * k), Math.round(8 + Math.sin(q) * k), 1 + (i % 2), 1, 'R'); } r(6, 6, 2, 1, '#c9474d'); r(9, 9, 1, 1, '#c9474d'); } },
    explosao: { name: 'Marca de explosão', w: 2, h: 2, up: 0, grow: true, n: 4, d(W, H, o) { for (let i = 0; i < 18; i++) { const q = (i / 18) * 6.283; const k = 0.3 + hash(i, o.seed, 79) * 0.2; line(W / 2, H / 2, W / 2 + Math.cos(q) * W * k, H / 2 + Math.sin(q) * H * k, 'rgba(10, 11, 15, 0.5)', 3); } oval(W * 0.2, H * 0.2, W * 0.6, H * 0.6, 'rgba(10, 11, 15, 0.6)'); oval(W * 0.32, H * 0.32, W * 0.36, H * 0.36, '#0b0c10'); for (let i = 0; i < 6; i++) { const q = hash(i, o.seed, 80) * 6.283; r(Math.round(W / 2 + Math.cos(q) * W * 0.22), Math.round(H / 2 + Math.sin(q) * H * 0.22), 2, 1, i % 2 ? '#6b2f1c' : '#3b4352'); } } },
    'fogueira-apagada': { name: 'Fogueira apagada', up: 1, d() { for (let i = 0; i < 8; i++) { const q = (i / 8) * 6.283; disc(Math.round(8 + Math.cos(q) * 5.6 - 2.5), Math.round(8 + Math.sin(q) * 5.6 - 2.5), 5, i % 2 ? '#7d8794' : '#6c7787'); } oval(4, 4, 8, 8, '#1c1a19'); line(5, 6, 11, 10, '#3f2a1c', 2); line(11, 6, 5, 10, '#2b1d14', 2); r(7, 8, 1, 1, '#8a4a2a'); } },
    acampamento: { name: 'Barraca de acampamento', w: 2, h: 2, up: 4, tints: ['#4f7a5c', '#3f6fae', '#c9682a'], d(W, H, o) { slab(1, 1, 30, 30, o.tint); r(2, 2, 14, 28, tom(o.tint, 0.16)); r(16, 2, 14, 28, tom(o.tint, -0.16)); for (let y = 7; y < 28; y += 7) { r(2, y, 13, 1, tom(o.tint, -0.06)); r(17, y, 13, 1, tom(o.tint, -0.3)); } r(15, 0, 2, 32, K); r(15, 1, 1, 30, tom(o.tint, 0.5)); for (let j = 0; j < 8; j++) r(15 - Math.floor(j / 2), 23 + j, 2 + Math.floor(j / 2) * 2, 1, K); [[0, 0], [30, 0], [0, 30], [30, 30]].forEach(([x, y]) => r(x, y, 2, 2, 'l')); } },
    bandeira: { name: 'Bandeira', w: 2, up: 3, tints: ['#d9434a', '#3f6fae', '#f2c14e', '#5f8a4c'], d(W, H, o) { for (let x = 5; x < 30; x++) { const y = 2 + Math.round(Math.sin(x / 4) * 1.2); r(x, y, 1, 12, K); if (x < 29) { r(x, y + 1, 1, 10, Math.cos(x / 4) > 0 ? tom(o.tint, 0.14) : tom(o.tint, -0.16)); if (x > 11 && x < 19) r(x, y + 4, 1, 4, 'w'); } } disc(0, 4, 8, 'm'); r(3, 7, 2, 2, 'w'); } }
  });

  /* ---------- 12. LUZES ---------- */
  ART.addPieces('luzes', 'Luzes', {
    lampada: { name: 'Lâmpada de teto', up: 0, tints: ['#eef1f5', '#ffcf8a', '#8fd4ff'], light: { r: 5, c: 0, p: 0.75 }, d(W, H, o) { oval(1, 1, 14, 14, o.tint + '22'); oval(3, 3, 10, 10, o.tint + '55'); r(4, 6, 8, 4, 'rgba(18, 22, 29, 0.65)'); r(5, 7, 6, 2, o.tint); r(5, 7, 6, 1, 'w'); } },
    emergencia: { name: 'Luz de emergência', up: 1, tints: ['#ff3f45', '#f2c14e', '#3f8fff'], light: { r: 4, c: 0, p: 0.7 }, d(W, H, o) { disc(3, 3, 10, 'd'); oval(5, 5, 6, 6, tom(o.tint, -0.3)); oval(6, 6, 4, 4, o.tint); r(6, 6, 2, 1, 'w'); } },
    poste: { name: 'Poste', h: 2, up: 4, tints: ['#ffcf8a', '#8fd4ff', '#ff5fa8'], light: { r: 6, c: 0, p: 0.8, at: [0, -0.7] }, d(W, H, o) { disc(4, 22, 9, 'e'); r(7, 7, 3, 18, K); r(8, 8, 1, 16, 'm'); slab(4, 0, 9, 10, '#3b4352'); r(6, 2, 5, 6, o.tint); r(6, 2, 5, 1, 'w'); r(7, 25, 2, 2, 'l'); } },
    holofote: { name: 'Holofote', up: 3, tints: ['#eef1f5', '#ffcf8a'], light: { r: 7, c: 0, p: 0.85 }, d(W, H, o) { line(3, 2, 8, 8, K, 3); line(13, 2, 8, 8, K, 3); r(7, 0, 2, 7, K); slab(2, 5, 12, 7, 'd'); r(3, 11, 10, 3, K); r(4, 11, 8, 2, o.tint); r(4, 11, 8, 1, 'w'); } },
    lanterna: { name: 'Lanterna caída', up: 1, light: { r: 3.5, c: '#fff0c2', p: 0.6 }, d() { for (let j = 0; j < 6; j++) r(5 - Math.floor(j / 2), 10 + j, 6 + Math.floor(j / 2) * 2, 1, '#fff0c2' + ['88', '6a', '50', '38', '22', '10'][j]); slab(6, 0, 4, 7, 'd'); slab(5, 6, 6, 4, 'm'); r(6, 9, 4, 1, 'O'); r(7, 3, 1, 1, 'r'); } },
    'barril-chamas': { name: 'Barril em chamas', light: { r: 5, c: '#ff9a4a', p: 0.85 }, d() { disc(1, 1, 14, '#6d4a38'); oval(3, 3, 10, 10, K); oval(4, 4, 8, 8, '#b53a1f'); oval(5, 5, 6, 6, 'o'); oval(6, 6, 4, 4, 'y'); r(7, 7, 2, 2, '#fff6cf'); dots([[4, 3], [11, 5], [6, 11], [10, 11]], 'y'); r(3, 7, 1, 2, 'o'); r(12, 8, 1, 2, 'o'); } },
    fogueira: { name: 'Fogueira', up: 1, light: { r: 5.5, c: '#ff9a4a', p: 0.9 }, d() { for (let i = 0; i < 8; i++) { const q = (i / 8) * 6.283; disc(Math.round(8 + Math.cos(q) * 5.6 - 2.5), Math.round(8 + Math.sin(q) * 5.6 - 2.5), 5, i % 2 ? '#7d8794' : '#6c7787'); } oval(4, 4, 8, 8, '#6b2417'); line(5, 6, 11, 10, '#5b3c29', 2); line(11, 6, 5, 10, '#5b3c29', 2); oval(5, 5, 6, 6, 'o'); oval(6, 6, 4, 4, 'y'); r(7, 7, 2, 2, '#fff6cf'); dots([[8, 3], [4, 8], [11, 6], [9, 12]], 'y'); } },
    'cristal-eter': { name: 'Cristal de Éter', up: 2, grow: true, n: 3, tints: ['#b57bff', '#5fe3ff', '#ff5fa8'], light: { r: 5, c: 0, p: 0.8 }, d(W, H, o) { const z = Math.min(W, H) / 16; const n = z < 1.5 ? 5 : 8; for (let i = 0; i < n; i++) shard(W / 2, H / 2, (i / n) * 6.283 + o.seed * 0.7 + 0.3, (5.4 + hash(i, o.seed, 85) * 2) * z, (z < 1.5 ? 2.5 : 1.9) * z, i % 3 === 1 ? tom(o.tint, -0.12) : o.tint); if (z >= 1.5) [0.9, 3.9].forEach((a, i) => shard(W / 2 + (i ? 1 : -1), H / 2, a + o.seed, 4.6 * z, 2 * z, tom(o.tint, 0.2))); } }
  });

  /* ---------- 13. DADOS DE JOGO E DE BUSCA ----------
     cover: cobertura que o objeto dá (0 nenhuma, 1 parcial, 2 meia, 3 completa) · block: barra o passo · holds: guarda itens
     words: outros nomes pelos quais alguém procuraria a peça
     Quem não está nas listas segue a altura: rente ao chão não cobre nem barra, móvel dá meia cobertura e o que
     barra a visão (tall) dá cobertura completa. */
  const COVER = {
    0: 'soro cadeira cadeira-rodas biombo planta tela painel-eletrico camera neon cone semaforo banqueta arbusto poste bandeira arvore-seca valvula',
    1: 'microscopio centrifuga braco-robotico botijao lavatorio amostras maca cama-hospitalar monitor pia cadeira-implante mesa-cirurgica mesa mesa-computador poltrona bebedouro impressora mesa-reuniao terminal antena catraca hidrante lixeira banco moto ponto-onibus mesa-redonda cama beliche televisao guindaste tubulacao mala bau acampamento holofote cristal-apagado cristal-eter'
  };
  const PASS = 'soro cadeira cadeira-rodas tela painel-eletrico camera neon cone banqueta arbusto bandeira mala'; // móvel leve, preso na parede ou que não segura ninguém
  const HOLDS = 'caixa caixa-metal pilha-caixas barril carro van conteiner reagentes amostras remedios estacao-medica mesa mesa-computador estante arquivo cacamba lixeira venda balcao geladeira guarda-roupa bebidas trailer sucata bau cofre mala mochila corpo';
  const WORDS = {
    caixa: 'caixote engradado', 'caixa-metal': 'caixote baú metálico', 'pilha-caixas': 'caixotes engradados', barril: 'tambor tonel', 'barril-toxico': 'tambor químico radioativo lixo', barricada: 'barreira bloqueio', 'sacos-areia': 'trincheira saco', bloco: 'mureta barreira jersey',
    carro: 'veículo automóvel', van: 'veículo furgão', conteiner: 'container carga', bancada: 'mesa laboratório', tanque: 'aquário cápsula cultura', criogenica: 'câmara congelamento', contencao: 'jaula cela câmara', botijao: 'cilindro gás', amostras: 'frasco tubo', 'tanque-quebrado': 'vidro líquido',
    maca: 'hospital', soro: 'hospital', monitor: 'hospital cardíaco tela', remedios: 'farmácia medicamento', 'cadeira-rodas': 'hospital', biombo: 'cortina divisória', pia: 'lavabo banheiro', tomografo: 'exame scanner', 'cadeira-implante': 'prótese cirurgia', 'mesa-cirurgica': 'cirurgia operação',
    mesa: 'escrivaninha', 'mesa-computador': 'pc estação trabalho escrivaninha', estante: 'prateleira livros', arquivo: 'gaveta documentos', planta: 'vaso', tela: 'monitor painel televisão', rack: 'data center computador máquina', console: 'painel controle comando', 'painel-eletrico': 'disjuntor energia',
    gerador: 'energia motor', camera: 'vigilância segurança', holoprojetor: 'holograma', nucleo: 'reator energia', cabos: 'fio', 'drone-desligado': 'robô', catraca: 'roleta', cacamba: 'lixo entulho', 'barraca-comida': 'lanchonete quiosque', venda: 'vending refrigerante', neon: 'letreiro placa', bueiro: 'esgoto tampa', moto: 'veículo motocicleta',
    balcao: 'bar atendimento', banqueta: 'banco bar', geladeira: 'freezer', beliche: 'cama alojamento', 'guarda-roupa': 'armário', jukebox: 'música', 'capsula-dormir': 'cama hotel', sinuca: 'bilhar', bebidas: 'garrafa bar', esteira: 'linha montagem', tubulacao: 'cano', valvula: 'cano', sucata: 'lixo entulho ferro velho', combustivel: 'gasolina',
    mecha: 'robô destroço', trailer: 'veículo caravana', pedregulho: 'rocha', pedra: 'rocha', ossada: 'esqueleto osso', casulo: 'ovo criatura', gosma: 'slime meleca', bau: 'tesouro', cofre: 'dinheiro', cronos: 'dinheiro moeda', corpo: 'cadáver morto', acampamento: 'tenda', emergencia: 'sirene alarme', holofote: 'refletor', 'barril-chamas': 'fogo tambor', fogueira: 'fogo', lampada: 'luminária', poste: 'luminária rua'
  };
  const listed = (text) => new Set(text.split(' '));
  const [none, partial, pass, holds] = [COVER[0], COVER[1], PASS, HOLDS].map(listed);
  ART.PIECES.biombo.tall = true; // é para isso que ele serve
  Object.values(ART.PIECES).forEach((d) => {
    d.cover = none.has(d.id) || d.up < 2 ? 0 : partial.has(d.id) ? 1 : d.tall ? 3 : 2;
    d.block = d.up >= 2 && !pass.has(d.id);
    d.holds = holds.has(d.id);
    d.words = WORDS[d.id] || '';
  });
})();
