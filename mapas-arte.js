/* =====================================================================
   VORTEX | mapas-arte.js
   Desenho dos mapas em pixel art, tudo visto reto de cima: um só desenho por
   peça serve para qualquer direção. Uma casa do mapa tem 16 × 16 pixels.
   Os objetos ficam em mapas-pecas.js. Os dois só são baixados quando alguém
   abre a aba Mapas (quem pede é o mapas.js).
   Índice: 1 Tinta · 2 Pisos · 3 Paredes · 4 Chão pronto
           5 Portas, janelas e escadas · 6 Animação · 7 Peça pronta para usar
   ===================================================================== */
(function () {
  'use strict';

  const SIDE = 16;

  /* ---------- 1. TINTA ----------
     As 18 cores dos ícones da Oficina (pixelart.js) e mais 14 de terreno.
     Os tons claros e escuros saem delas em tom(). */
  const PAL = {
    k: '#12161d', d: '#3b4352', m: '#6c7787', l: '#b4bdca', w: '#eef1f5', g: '#5b3c29', G: '#8a5c3c', r: '#d9434a', R: '#8f2228',
    y: '#f2c14e', c: '#5fe3ff', C: '#2a8fb0', p: '#b57bff', v: '#5fd38a', o: '#e88a3a', s: '#2b313c', P: '#ff5fa8', q: '#b8286f',
    V: '#2f8a52', b: '#1c2230', n: '#c98f63', t: '#7a4cd0', B: '#2b5fb0', e: '#4a5364', f: '#d8c7a0', F: '#a08a5e', L: '#83c96f',
    D: '#1d4a2b', T: '#6a5038', a: '#24608f', A: '#1a3f63', O: '#ffe9a8'
  };
  const K = PAL.k;
  const VOID = '#0b0e14';
  const SHADE = 'rgba(5, 8, 14, 0.4)';
  const cor = (v) => PAL[v] || v;
  const tones = new Map();
  // Clareia (f de 0 a 1) ou escurece (f de -1 a 0) uma cor da paleta ou #rrggbb
  function tom(v, f) {
    const key = v + f;
    if (!tones.has(key)) {
      const hex = cor(v);
      tones.set(key, '#' + [1, 3, 5].map((i) => { const n = parseInt(hex.slice(i, i + 2), 16); return Math.round(f > 0 ? n + (255 - n) * f : n * (1 + f)).toString(16).padStart(2, '0'); }).join(''));
    }
    return tones.get(key);
  }
  // Número de 0 a 1 fixo para cada casa: o mesmo mapa sai sempre igual
  function hash(x, y, s) {
    let n = (Math.imul(x + 11, 374761393) + Math.imul(y + 7, 668265263) + Math.imul((s || 0) + 3, 2147483647)) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  function canvas(w, h) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return cv; }

  /* Pincel. Tudo desenha no contexto c; quem usa troca com paintOn().
     A luz do mapa vem sempre do alto à esquerda. lit diz quais lados do desenho atual ficam claros
     (cima, direita, baixo, esquerda): quando a peça gira, a luz continua no lugar. */
  let c = null;
  let lit = [true, false, false, true];
  function paintOn(ctx, turn, flip, fn) {
    const old = [c, lit];
    c = ctx;
    lit = [0, 1, 2, 3].map((side) => (((flip && side % 2 ? 4 - side : side) + (turn || 0)) % 4) % 3 === 0);
    fn();
    [c, lit] = old;
  }
  const r = (x, y, w, h, col) => { c.fillStyle = PAL[col] || col; c.fillRect(x, y, w, h); };
  const inside = (fn) => { c.globalCompositeOperation = 'source-atop'; fn(); c.globalCompositeOperation = 'source-over'; }; // só pinta por cima do que já foi desenhado
  const dots = (list, col, w, h) => list.forEach(([x, y]) => r(x, y, w || 1, h || 1, col));
  function oval(x, y, w, h, col) {
    [x, y, w, h] = [Math.round(x), Math.round(y), Math.round(w), Math.round(h)];
    c.fillStyle = PAL[col] || col;
    for (let j = 0; j < h; j++) {
      const t = ((j + 0.5) * 2) / h - 1;
      const half = (w / 2) * Math.sqrt(1 - t * t);
      const x0 = Math.round(x + w / 2 - half);
      const x1 = Math.round(x + w / 2 + half);
      if (x1 > x0) c.fillRect(x0, y + j, x1 - x0, 1);
    }
  }
  function line(x0, y0, x1, y1, col, t) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1;
    const w = t || 1;
    for (let i = 0; i <= n; i++) r(Math.round(x0 + ((x1 - x0) * i) / n - (w - 1) / 2), Math.round(y0 + ((y1 - y0) * i) / n - (w - 1) / 2), w, w, col);
  }
  function bevel(x, y, w, h, hi, lo) { // uma linha em volta, por dentro: clara do lado da luz, escura do outro
    const sides = [[x, y, w, 1], [x + w - 1, y, 1, h], [x, y + h - 1, w, 1], [x, y, 1, h]];
    [false, true].forEach((on) => sides.forEach((q, i) => { if (lit[i] === on) r(q[0], q[1], q[2], q[3], on ? hi : lo); }));
  }
  function slab(x, y, w, h, col, sharp) { // topo de móvel: contorno, cor e luz. Sem sharp os cantos ficam redondos
    if (sharp) r(x, y, w, h, K); else { r(x + 1, y, w - 2, h, K); r(x, y + 1, w, h - 2, K); }
    r(x + 1, y + 1, w - 2, h - 2, col);
    if (w > 3 && h > 3) bevel(x + 1, y + 1, w - 2, h - 2, tom(col, 0.3), tom(col, -0.3));
  }
  function inset(x, y, w, h, col) { r(x, y, w, h, col); bevel(x, y, w, h, tom(col, -0.4), tom(col, 0.16)); } // rebaixo
  const sun = () => [lit[3] ? -1 : 1, lit[0] ? -1 : 1]; // para que lado do desenho fica a luz
  let now = 0;
  const frame = () => now; // qual quadro da animação está sendo desenhado; 0 é a peça parada
  function disc(x, y, d, col) { // tampo redondo com contorno e luz
    const sx = lit[3] ? 0 : 1;
    const sy = lit[0] ? 0 : 1;
    oval(x, y, d, d, K);
    oval(x + 1, y + 1, d - 2, d - 2, tom(col, -0.3));
    oval(x + 1 + sx, y + 1 + sy, d - 3, d - 3, col);
    if (d > 7) r(Math.round(x + d / 2 + (sx ? 0.2 : -0.32) * d), Math.round(y + d / 2 + (sy ? 0.2 : -0.32) * d), 2, 1, tom(col, 0.45));
  }
  function glow(x, y, w, h, col) { r(x, y, w, h, tom(col, -0.35)); if (w > 2 && h > 2) { r(x + 1, y + 1, w - 2, h - 2, col); r(x + 1, y + 1, w - 2, 1, tom(col, 0.55)); } else r(x, y, w, h, col); } // tela ou luz acesa
  function stripes(x, y, w, h, a, b, step) { // faixas de perigo na diagonal
    const n = step || 3;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) r(x + i, y + j, 1, 1, Math.floor((i + j) / n) % 2 ? a : b);
  }
  const FONT = {
    A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100', H: '101101111101101', I: '111010010010111', K: '101101110101101',
    L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '111101101101111', R: '110101110101101', S: '011100010001110', T: '111010010010010', U: '101101101101111', V: '101101101101010',
    X: '101101010101101', 1: '010110010010111', 2: '110001010100111', 4: '101101111001001', 7: '111001010010010'
  };
  function text(s, x, y, col) {
    s.split('').forEach((ch, i) => { const f = FONT[ch]; if (f) for (let n = 0; n < 15; n++) if (f[n] === '1') r(x + i * 4 + (n % 3), y + Math.floor(n / 3), 1, 1, col); });
  }

  /* ---------- 2. PISOS ----------
     Cada piso é uma letra minúscula no mapa. paint(x, y) desenha uma casa em 0,0; x e y só escolhem
     os detalhes. per: de quantas em quantas casas o padrão se repete. n: quantos desenhos sorteados.
     rank decide quem passa por cima na borda entre dois pisos; liquid tem margem. */
  const speck = (x, y, s, n, a, b, w) => { for (let i = 0; i < n; i++) r(Math.floor(hash(x * 9 + i, y, s) * (17 - (w || 1))), Math.floor(hash(x, y * 9 + i, s + 1) * 16), w || 1, 1, hash(i, x * 7 + y, s + 2) > 0.5 ? a : b); };
  const waves = (x, y, s, a, b, w) => { for (let i = 0; i < 4; i++) r(Math.floor(hash(x, y * 4 + i, s) * (16 - w)), 1 + i * 4, w, 1, i % 2 ? a : b); };
  // Rachaduras do concreto: cada uma é uma lista de [x, y, largura, altura]
  const CRACKS = [[[4, 3, 1, 4], [5, 7, 3, 1], [8, 8, 1, 3]], [[11, 2, 1, 3], [9, 5, 2, 1], [8, 6, 1, 4], [6, 10, 2, 1]], [[3, 11, 4, 1], [7, 10, 3, 1], [10, 8, 1, 2]], [[6, 5, 1, 2], [7, 7, 4, 1], [11, 8, 1, 1]]];
  const FLOORS = {
    a: { id: 'concreto', name: 'Concreto', color: '#565e6b', per: [3, 3], n: 16, rank: 1, paint(x, y) {
      r(0, 0, 16, 16, '#565e6b'); speck(x, y, 5, 9, '#626b79', '#4b525e');
      if (hash(x, y, 8) > 0.92) CRACKS[Math.floor(hash(x, y, 9) * CRACKS.length)].forEach((q) => r(...q, '#424955'));
      if (x % 3 === 0) r(0, 0, 1, 16, '#4b525e');
      if (y % 3 === 0) r(0, 0, 16, 1, '#4b525e');
    } },
    b: { id: 'asfalto', name: 'Asfalto', color: '#2a2e36', n: 6, rank: 0, paint(x, y) { r(0, 0, 16, 16, '#2a2e36'); speck(x, y, 9, 13, '#363b45', '#22262d'); if (hash(x, y, 12) > 0.85) { r(3, 9, 5, 1, '#1f2329'); r(8, 10, 4, 1, '#1f2329'); } } },
    c: { id: 'calcada', name: 'Calçada', color: '#4a5260', per: [2, 2], n: 4, rank: 2, curb: '#7b8697', paint(x, y) {
      const a = (x + y) % 2 ? 4 : 11;
      r(0, 0, 16, 16, '#4a5260'); r(0, 0, 16, 1, '#5c6675'); r(0, 8, 16, 1, '#3a414d'); r(a, 0, 1, 8, '#3a414d'); r(15 - a, 8, 1, 8, '#3a414d'); speck(x, y, 53, 5, '#566072', '#424a57');
    } },
    d: { id: 'azulejo-claro', name: 'Azulejo claro', color: '#bcc7d3', per: [2, 2], n: 4, rank: 1, paint(x, y) {
      r(0, 0, 16, 16, (x + y) % 2 ? '#c4ced9' : '#b3bfcc'); r(0, 0, 16, 1, '#dfe6ee'); r(0, 15, 16, 1, '#98a5b3'); r(15, 0, 1, 16, '#98a5b3');
      if (hash(x, y, 69) > 0.55) { r(4, 10, 2, 1, '#dfe6ee'); r(6, 9, 2, 1, '#dfe6ee'); r(8, 8, 2, 1, '#dfe6ee'); }
    } },
    e: { id: 'azulejo-lab', name: 'Azulejo de laboratório', color: '#a9b5c1', n: 8, rank: 1, paint(x, y) {
      const tone = ['#aab6c2', '#a3afbc', '#b1bcc8', '#a7b3bf'];
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { r(i * 8, j * 8, 8, 8, tone[Math.floor(hash(x * 2 + i, y * 2 + j, 3) * 4)]); r(i * 8, j * 8, 8, 1, '#c3ccd6'); r(i * 8 + 7, j * 8, 1, 8, '#8995a3'); r(i * 8, j * 8 + 7, 8, 1, '#8995a3'); }
      if (hash(x, y, 4) > 0.9) { r(3, 4, 2, 1, '#7f8b99'); r(5, 5, 1, 2, '#7f8b99'); }
    } },
    f: { id: 'chapa', name: 'Chapa metálica', color: '#333c4a', n: 8, rank: 1, paint(x, y) {
      r(0, 0, 16, 16, '#333c4a'); r(0, 0, 16, 1, '#414c5d'); r(0, 0, 1, 16, '#3c4757'); r(0, 15, 16, 1, '#262d38'); r(15, 0, 1, 16, '#262d38'); dots([[2, 2], [13, 2], [2, 13], [13, 13]], '#56637a');
      if (hash(x, y, 1) > 0.72) { r(4, 7, 8, 1, '#2b323e'); r(4, 9, 8, 1, '#2b323e'); }
      if (hash(x, y, 2) > 0.86) r(6, 5, 3, 2, '#2c3440');
    } },
    g: { id: 'grade', name: 'Grade metálica', color: '#2f3643', n: 1, rank: 1, paint() { r(0, 0, 16, 16, '#12161d'); for (let i = 0; i < 16; i += 4) { r(i, 0, 1, 16, '#566074'); r(0, i, 16, 1, '#465063'); } r(0, 0, 16, 1, '#6c7787'); } },
    h: { id: 'carpete', name: 'Carpete', color: '#2f3f68', n: 1, rank: 3, paint() { r(0, 0, 16, 16, '#2b3a60'); for (let i = 0; i < 16; i += 4) for (let j = 0; j < 16; j += 4) r(i + ((j / 4) % 2 ? 2 : 0), j, 2, 2, '#3a4c7c'); r(7, 7, 2, 2, '#5a70a8'); } },
    i: { id: 'madeira', name: 'Madeira', color: '#7c5436', n: 8, rank: 2, paint(x, y) {
      for (let i = 0; i < 4; i++) {
        const t = hash(x, y * 4 + i, 51);
        r(0, i * 4, 16, 3, ['#7c5436', '#85593a', '#744d31'][Math.floor(t * 3)]); r(0, i * 4 + 3, 16, 1, '#573821');
        if (t > 0.45) r(Math.floor(t * 15), i * 4, 1, 3, '#573821');
        r(Math.floor(hash(x, y * 4 + i, 52) * 10), i * 4 + 1, 5, 1, '#916543');
      }
    } },
    j: { id: 'laje', name: 'Laje de pedra', color: '#6f6b68', per: [2, 2], n: 5, rank: 1, paint(x, y) {
      const odd = (x + y) % 2;
      r(0, 0, 16, 16, '#6f6b68'); speck(x, y, 23, 8, '#7b7774', '#625e5c');
      r(0, 0, 16, 1, '#86827d'); r(0, 15, 16, 1, '#4c4947'); r(15, 0, 1, 16, '#4c4947'); r(0, 0, 1, 15, '#7d7975');
      if (odd) { r(0, 7, 16, 1, '#4c4947'); r(0, 8, 15, 1, '#86827d'); if (hash(x, y, 24) > 0.4) { r(7, 0, 1, 7, '#4c4947'); r(8, 1, 1, 6, '#7d7975'); } }
      if (hash(x, y, 25) > 0.8) { r(3, 3, 1, 3, '#57534f'); r(4, 6, 2, 1, '#57534f'); }
    } },
    k: { id: 'rocha', name: 'Rocha', color: '#3e3b49', n: 8, rank: 4, spill: ['#4b4858', '#33303d'], paint(x, y) { r(0, 0, 16, 16, '#3e3b49'); speck(x, y, 62, 9, '#4b4858', '#33303d', 2); if (hash(x, y, 64) > 0.7) { r(3, 5, 6, 1, '#2b2833'); r(9, 6, 1, 4, '#2b2833'); } } },
    l: { id: 'terra', name: 'Terra', color: '#6a5038', n: 8, rank: 5, spill: ['#6a5038', '#553f2b'], paint(x, y) { r(0, 0, 16, 16, '#6a5038'); speck(x, y, 59, 12, '#7c6046', '#553f2b', 2); if (hash(x, y, 61) > 0.85) { r(5, 6, 3, 2, '#8a7660'); r(5, 8, 3, 1, '#4a3725'); } } },
    m: { id: 'areia', name: 'Areia', color: '#c2a878', n: 6, rank: 6, spill: ['#c9b083', '#a98f61'], paint(x, y) { r(0, 0, 16, 16, '#c2a878'); speck(x, y, 31, 8, '#d3bb8e', '#ad9365'); if (hash(x, y, 33) > 0.55) { r(2, 5, 5, 1, '#d6bf93'); r(7, 6, 4, 1, '#d6bf93'); r(2, 6, 5, 1, '#b0966a'); } } },
    n: { id: 'grama', name: 'Grama', color: '#35713f', n: 8, rank: 7, spill: ['#3f8248', '#295c34'], paint(x, y) {
      r(0, 0, 16, 16, '#35713f');
      for (let i = 0; i < 9; i++) { const a = Math.floor(hash(x * 9 + i, y, 55) * 15); const b = Math.floor(hash(x, y * 9 + i, 56) * 14); const q = hash(i, x * 7 + y, 57); r(a, b, 1, 2, q > 0.5 ? '#4a8d4e' : '#295c34'); if (q > 0.8) r(a + 1, b + 1, 1, 1, '#64a85c'); }
      if (hash(x, y, 58) > 0.86) { r(6, 7, 2, 2, '#f2e6a0'); r(11, 4, 1, 1, '#f2e6a0'); }
    } },
    o: { id: 'agua-rasa', name: 'Água rasa', color: '#2f79a8', n: 8, rank: -1, liquid: true, paint(x, y) { r(0, 0, 16, 16, '#2c76a5'); waves(x, y, 65, '#4d9bc8', '#24648f', 4); if (hash(x, y, 66) > 0.72) { r(5, 6, 3, 1, '#b5e2f5'); r(6, 5, 1, 1, '#b5e2f5'); } if (hash(x, y, 67) > 0.7) r(11, 11, 2, 1, '#6d8f86'); } },
    p: { id: 'agua-funda', name: 'Água funda', color: '#1a3f63', n: 8, rank: -2, liquid: true, paint(x, y) { r(0, 0, 16, 16, '#1a3f63'); waves(x, y, 67, '#2a6a94', '#143250', 5); if (hash(x, y, 68) > 0.6) r(9, 9, 2, 1, '#5fb8d8'); } },
    q: { id: 'lava', name: 'Lava', color: '#d9582b', n: 8, rank: -1, liquid: true, glow: true, paint(x, y) {
      r(0, 0, 16, 16, '#d9582b'); waves(x, y, 71, '#f2a33a', '#b53a1f', 6);
      for (let i = 0; i < 3; i++) if (hash(x * 3 + i, y, 72) > 0.45) { const a = Math.floor(hash(x, y * 3 + i, 73) * 10); r(a, 2 + i * 5, 5, 2, '#6b2417'); r(a + 1, 2 + i * 5, 3, 1, '#8a3320'); }
      if (hash(x, y, 74) > 0.6) { r(9, 8, 2, 2, '#ffe08a'); r(9, 8, 1, 1, '#fff6cf'); }
    } },
    r: { id: 'acido', name: 'Ácido', color: '#1f6b43', n: 8, rank: -1, liquid: true, paint(x, y) {
      r(0, 0, 16, 16, '#1d5a3a');
      for (let i = 0; i < 4; i++) { const a = Math.floor(hash(x, y + i * 5, 12) * 11); r(a, 1 + i * 4, 4, 1, '#2f8a52'); r((a + 6) % 13, (3 + i * 4) % 16, 2, 1, '#5fd38a'); }
      if (hash(x, y, 13) > 0.55) { r(9, 9, 2, 2, '#5fd38a'); r(9, 9, 1, 1, '#c8f7d8'); }
    } },
    s: { id: 'eter', name: 'Éter', color: '#6a3fc0', n: 8, rank: -1, liquid: true, glow: true, paint(x, y) {
      r(0, 0, 16, 16, '#4a2c8a'); waves(x, y, 77, '#7a4cd0', '#3a2070', 6); waves(x + 3, y, 78, '#5fe3ff', '#8f5fe6', 2);
      if (hash(x, y, 79) > 0.5) { r(7, 6, 1, 3, '#e6d2ff'); r(6, 7, 3, 1, '#e6d2ff'); }
    } },
    t: { id: 'entulho', name: 'Entulho', color: '#5a5550', n: 8, rank: 6, spill: ['#6b655e', '#3f3b37'], paint(x, y) {
      r(0, 0, 16, 16, '#4d4843'); speck(x, y, 81, 8, '#5d5751', '#3f3b37');
      for (let i = 0; i < 6; i++) { const a = Math.floor(hash(x * 6 + i, y, 82) * 11); const b = Math.floor(hash(x, y * 6 + i, 83) * 12); const w = 3 + Math.floor(hash(i, x + y * 3, 84) * 3); const q = ['#8b857c', '#6f6a63', '#7a4238', '#8b857c', '#59636f'][Math.floor(hash(x + i, y + i, 85) * 5)]; r(a, b, w, 3, '#2b2825'); r(a, b, w, 2, q); r(a, b, w, 1, tom(q, 0.22)); }
    } }
  };

  /* O que o piso faz no jogo. kind: do que é feito. hard: terreno difícil, gasta o dobro do deslocamento.
     harm: o dano de quem pisa ou cai ali */
  Object.entries({ 'Pedra e concreto': 'abcjkt', Azulejo: 'de', Metal: 'fg', 'Madeira e tecido': 'hi', 'Terra e mato': 'lmn', 'Líquido': 'opqrs' })
    .forEach(([kind, list]) => Array.from(list).forEach((ch) => { FLOORS[ch].kind = kind; }));
  Array.from('opqrst').forEach((ch) => { FLOORS[ch].hard = true; });
  Object.entries({ p: 'Afogamento', q: 'Fogo', r: 'Ácido/químico', s: 'Energia' }).forEach(([ch, harm]) => { FLOORS[ch].harm = harm; });

  /* ---------- 3. PAREDES ----------
     Cada parede é uma letra maiúscula no mapa. Vista de cima ela é uma faixa no meio da casa, que se
     liga às vizinhas. pad: folga de cada lado em pixels (parede fina tem folga grande). up: tamanho da
     sombra. block: o que ela barra (move passo, sight visão, light luz, shot tiro). */
  const FULL = { move: 1, sight: 1, light: 1, shot: 1 };
  const WALLS = {
    A: { id: 'concreto', name: 'Concreto', color: '#8d99a9', pad: 3, up: 4, block: FULL, deco(x, y) { r(0, 0, 16, 16, '#8d99a9'); speck(x, y, 41, 7, '#98a4b4', '#808c9c'); } },
    B: { id: 'painel', name: 'Painel metálico', color: '#5b6880', pad: 3, up: 4, block: FULL, deco(x, y) { r(0, 0, 16, 16, '#5b6880'); r(15, 0, 1, 16, '#475267'); r(0, 15, 16, 1, '#475267'); r(0, 0, 1, 16, '#6c7a93'); dots([[3, 7], [12, 7], [7, 3], [7, 12]], '#8492ab'); if ((x + y) % 4 === 1) { r(6, 7, 4, 1, '#2a8fb0'); r(7, 7, 2, 1, '#5fe3ff'); } } },
    C: { id: 'tijolo', name: 'Tijolo', color: '#8d4c3f', pad: 3, up: 4, block: FULL, deco(x, y) { r(0, 0, 16, 16, '#5e3029'); for (let j = 0; j < 4; j++) for (let i = -1; i < 2; i++) { const a = i * 8 + (j % 2) * 4; r(a, j * 4, 7, 3, hash(x * 2 + i, y * 4 + j, 42) > 0.7 ? '#a35c4b' : '#8d4c3f'); r(a, j * 4, 7, 1, '#a9614f'); } } },
    D: { id: 'pedra', name: 'Pedra', color: '#8a8683', pad: 2, up: 4, block: FULL, deco(x, y) { r(0, 0, 16, 16, '#565250'); for (let j = 0; j < 3; j++) { const cut = 4 + Math.floor(hash(x, y * 3 + j, 43) * 8); [[0, cut - 1], [cut, 16 - cut]].forEach(([a, w], i) => { r(a, j * 5 + (j === 2 ? 1 : 0), w, 4, hash(x * 2 + i, y * 3 + j, 44) > 0.5 ? '#8a8683' : '#7b7774'); r(a, j * 5 + (j === 2 ? 1 : 0), w, 1, '#9c9894'); }); } } },
    E: { id: 'reboco', name: 'Reboco', color: '#b08d6c', pad: 3, up: 4, block: FULL, deco(x, y) { r(0, 0, 16, 16, '#b08d6c'); speck(x, y, 45, 6, '#bb9977', '#a28060', 2); if (hash(x, y, 46) > 0.8) { r(6, 5, 1, 4, '#8a6a4f'); r(7, 9, 1, 3, '#8a6a4f'); } } },
    F: { id: 'rocha', name: 'Rocha bruta', color: '#5a5668', pad: 0, up: 4, rough: true, block: FULL, deco(x, y) { r(0, 0, 16, 16, '#4f4b5d'); for (let i = 0; i < 6; i++) { const a = Math.floor(hash(x * 6 + i, y, 47) * 12); const b = Math.floor(hash(x, y * 6 + i, 48) * 13); r(a, b, 4, 2, i % 2 ? '#5d596d' : '#433f50'); if (i % 2) r(a, b, 3, 1, '#6d6980'); } } },
    G: { id: 'vidro', name: 'Vidro', color: '#8fd4e6', pad: 5, up: 1, block: { move: 1, sight: 0, light: 0, shot: 1 }, deco() { r(0, 0, 16, 16, '#8fd4e6'); } },
    H: { id: 'meia-parede', name: 'Meia parede', color: '#a5b0be', pad: 4, up: 2, block: { move: 1, sight: 0, light: 0, shot: 0 }, deco(x, y) { r(0, 0, 16, 16, '#a5b0be'); speck(x, y, 49, 4, '#b3bdca', '#97a2b1'); } },
    I: { id: 'cerca', name: 'Cerca', color: '#8a94a3', pad: 7, up: 2, line: true, block: { move: 1, sight: 0, light: 0, shot: 0 } },
    J: { id: 'cortina', name: 'Cortina holográfica', color: '#8f7bea', pad: 6, up: 0, line: true, block: { move: 0, sight: 1, light: 1, shot: 0 } },
    K: { id: 'campo', name: 'Campo de força', color: '#5fe3ff', pad: 6, up: 0, line: true, block: { move: 1, sight: 0, light: 0, shot: 1 } },
    L: { id: 'mata', name: 'Mata fechada', color: '#2b6b3b', pad: 0, up: 3, leaves: true, block: { move: 0, sight: 1, light: 1, shot: 0 } }
  };
  Object.entries({ Alvenaria: 'ACDEH', Metal: 'BI', Vidro: 'G', Energia: 'JK', Natural: 'FL' }).forEach(([kind, list]) => Array.from(list).forEach((ch) => { WALLS[ch].kind = kind; }));
  const isFloor = (ch) => ch >= 'a' && ch <= 'z';
  const isWall = (ch) => ch >= 'A' && ch <= 'Z';
  const floorOf = (ch) => FLOORS[ch] || FLOORS.a;
  const wallOf = (ch) => WALLS[ch] || WALLS.A;

  /* ---------- 4. CHÃO PRONTO ---------- */
  const tiles = new Map();
  function tile(ch, x, y) { // desenho pronto da casa, guardado: um mapa inteiro sai de umas 200 imagens pequenas
    const f = floorOf(ch);
    const px = f.per ? f.per[0] : 1;
    const py = f.per ? f.per[1] : 1;
    const k = Math.floor(hash(x, y, 99) * f.n);
    const mx = x % px;
    const my = y % py;
    const key = ch + mx + my + k;
    if (!tiles.has(key)) {
      const cv = canvas(SIDE, SIDE);
      paintOn(cv.getContext('2d'), 0, false, () => f.paint(mx + px * (k * 5 + 1), my + py * (k * 3 + 2)));
      tiles.set(key, cv);
    }
    return tiles.get(key);
  }
  // Cores em número, do jeito que a imagem guarda (0xAABBGGRR)
  const pack = (hex, a) => { const n = parseInt(hex.slice(1), 16); return (((a === undefined ? 255 : a) << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0; };
  const PATTERN = 4; // o topo da parede repete de 4 em 4 casas
  const patterns = new Map();
  function pattern(ch) {
    if (!patterns.has(ch)) {
      const cv = canvas(SIDE * PATTERN, SIDE * PATTERN);
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      const w = wallOf(ch);
      for (let y = 0; y < PATTERN; y++) for (let x = 0; x < PATTERN; x++) { ctx.save(); ctx.beginPath(); ctx.rect(x * SIDE, y * SIDE, SIDE, SIDE); ctx.clip(); ctx.translate(x * SIDE, y * SIDE); paintOn(ctx, 0, false, () => (w.deco ? w.deco(x, y) : r(0, 0, 16, 16, w.color))); ctx.restore(); }
      patterns.set(ch, { px: new Uint32Array(ctx.getImageData(0, 0, cv.width, cv.height).data.buffer), hi: pack(tom(w.color, 0.35)), lo: pack(tom(w.color, -0.35)) });
    }
    return patterns.get(ch);
  }

  /* Piso que aparece embaixo da parede e da porta: em cada lado da casa, o do vizinho daquele lado */
  const AROUND = [[0, 1], [0, -1], [-1, 0], [1, 0], [-1, 1], [1, 1], [-1, -1], [1, -1]];
  function floorUnder(rows, x, y) {
    for (const [a, b] of AROUND) { const ch = rows[y + b] && rows[y + b][x + a]; if (ch && isFloor(ch)) return ch; }
    return '';
  }

  /* Desenha as casas x0,y0 a x0+nx,y0+ny do andar no contexto out, com a casa x0,y0 em 0,0.
     o: { rows, gaps: casas com porta ("x,y"), bare: vazio transparente, stars: vazio com estrelas } */
  function paintGround(out, o, x0, y0, nx, ny) {
    const rows = o.rows;
    const H = rows.length;
    const W = rows[0].length;
    const raw = (x, y) => (y >= 0 && y < H && x >= 0 && x < W ? rows[y][x] : '');
    const x1 = Math.min(W, x0 + nx);
    const y1 = Math.min(H, y0 + ny);
    out.save();
    out.translate(-x0 * SIDE, -y0 * SIDE);
    paintOn(out, 0, false, () => {
      const each = (fn) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) fn(x, y, rows[y][x]); };
      const nothing = (X, Y, w, h, x, y) => {
        if (o.bare) return;
        r(X, Y, w, h, VOID);
        if (o.stars) for (let i = 0; i < 3; i++) if (hash(x * 3 + i, y, 81) > 0.62) { const a = Math.floor(hash(x, y * 3 + i, 82) * w); const b = Math.floor(hash(x + i, y, 83) * h); r(X + a, Y + b, 1, 1, hash(i, x + y * 5, 84) > 0.75 ? '#dfe6ee' : '#4a5668'); }
      };
      each((x, y, ch) => {
        const X = x * SIDE;
        const Y = y * SIDE;
        if (isFloor(ch)) { out.drawImage(tile(ch, x, y), X, Y); return; }
        if (!isWall(ch)) { nothing(X, Y, 16, 16, x, y); return; }
        // embaixo da parede e da porta: cada quarto da casa mostra o piso do lado dele
        for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) {
          const sx = a ? 1 : -1;
          const sy = b ? 1 : -1;
          const near = [[sx, 0], [0, sy], [sx, sy]].map(([i, j]) => raw(x + i, y + j));
          const f = near.slice(0, 2).find(isFloor) || (near.every(isWall) ? floorUnder(rows, x, y) || (wallOf(ch).leaves ? 'n' : '') : near.slice(0, 2).every(isWall) && isFloor(near[2]) ? near[2] : '');
          if (f) out.drawImage(tile(f, x, y), a * 8, b * 8, 8, 8, X + a * 8, Y + b * 8, 8, 8); else nothing(X + a * 8, Y + b * 8, 8, 8, x * 2 + a, y * 2 + b);
        }
      });
      const ground = (x, y) => (isFloor(raw(x, y)) ? raw(x, y) : '');
      each((x, y, ch) => { if (ground(x, y)) edges(x, y, ground); else if (!o.bare && !isWall(ch)) brink(x, y, ground); });
    });
    out.restore();
    paintWalls(out, o, x0, y0, nx, ny);
  }
  // Beira do vazio: um palmo quebrado do piso, já no escuro
  function brink(x, y, ground) {
    [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(([dx, dy], side) => {
      const ch = ground(x + dx, y + dy);
      if (!ch) return;
      const { color, spill, liquid } = floorOf(ch);
      for (let i = 0; i < 16; i += 2) {
        const deep = spill || liquid ? 1 + Math.floor(hash(x * 16 + i, y * 4 + side, 97) * 4) : 1;
        const put = (from, size, tone) => (side < 2 ? r(x * SIDE + i, y * SIDE + (side ? 16 - from - size : from), 2, size, tone) : r(x * SIDE + (side === 3 ? 16 - from - size : from), y * SIDE + i, size, 2, tone));
        put(0, deep, tom(color, -0.45)); put(deep, 1, K); put(deep + 1, 2, tom(color, -0.78));
      }
    });
  }
  // Borda entre dois pisos diferentes: margem na água, mato e terra que avançam, meio-fio na calçada
  function edges(x, y, ground) {
    const me = ground(x, y);
    const a = floorOf(me);
    const X = x * SIDE;
    const Y = y * SIDE;
    const strip = (side, from, size, len, start) => { // uma tira encostada num lado da casa
      if (side === 0) return [X + (start || 0), Y + from, len, size];
      if (side === 1) return [X + (start || 0), Y + 16 - from - size, len, size];
      if (side === 2) return [X + from, Y + (start || 0), size, len];
      return [X + 16 - from - size, Y + (start || 0), size, len];
    };
    [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(([dx, dy], side) => {
      const ch = ground(x + dx, y + dy);
      if (!ch || ch === me) return;
      const b = floorOf(ch);
      if (a.liquid && !b.liquid) {
        for (let i = 0; i < 16; i += 2) { // margem de terra ou mato é torta; de piso feito é reta
          const deep = b.spill ? 1 + Math.floor(hash(x * 16 + i, y * 4 + side, 94) * 3.6) : 1;
          r(...strip(side, 0, deep, 2, i), b.spill ? b.spill[0] : tom(b.color, 0.1)); r(...strip(side, deep, 1, 2, i), tom(b.color, -0.5)); r(...strip(side, deep + 1, 1, 2, i), tom(a.color, side === 0 || side === 2 ? -0.35 : 0.4));
        }
        return;
      }
      if (b.rank <= a.rank || b.liquid) return;
      if (b.spill) {
        for (let i = 0; i < 16; i += 2) {
          const deep = 1 + Math.floor(hash(x * 16 + i, y * 4 + side, 95) * 3.4);
          r(...strip(side, 0, deep, 2, i), b.spill[0]);
          r(...strip(side, deep, 1, 2, i), b.spill[1]);
        }
      } else if (b.curb) { r(...strip(side, 0, 2, 16), b.curb); r(...strip(side, 2, 1, 16), 'rgba(5, 8, 14, 0.45)'); } else r(...strip(side, 0, 1, 16), SHADE);
    });
    if (a.liquid) { // canto de dentro da margem
      [[-1, -1, 0, 0], [1, -1, 14, 0], [-1, 1, 0, 14], [1, 1, 14, 14]].forEach(([dx, dy, a1, b1]) => {
        const ch = ground(x + dx, y + dy);
        if (!ch || floorOf(ch).liquid || !floorOf(ground(x + dx, y) || 'a').liquid || !floorOf(ground(x, y + dy) || 'a').liquid) return;
        r(X + a1, Y + b1, 2, 2, tom(floorOf(ch).color, -0.3));
      });
    }
  }

  /* Paredes de um bloco: uma máscara de pixels diz onde há parede; dela saem contorno, luz e sombra */
  const LIST = Object.keys(WALLS);
  function paintWalls(out, o, x0, y0, nx, ny) {
    const { rows, gaps } = o;
    const H = rows.length;
    const W = rows[0].length;
    const raw = (x, y) => (y >= 0 && y < H && x >= 0 && x < W ? rows[y][x] : '');
    const wide = (nx + 2) * SIDE;
    const tall = (ny + 2) * SIDE;
    let any = false;
    const mask = new Uint8Array(wide * tall);
    const fill = (a, b, w, h, v) => { for (let j = b; j < b + h; j++) mask.fill(v, j * wide + a, j * wide + a + w); };
    const extra = [];
    for (let y = y0 - 1; y <= y0 + ny; y++) for (let x = x0 - 1; x <= x0 + nx; x++) {
      const ch = raw(x, y);
      if (!isWall(ch) || (gaps && gaps.has(x + ',' + y))) continue;
      any = true;
      const w = wallOf(ch);
      if (w.leaves || w.line) { extra.push([w, ch, x, y]); if (w.leaves) continue; }
      const p = w.pad;
      const v = w.line ? 0 : LIST.indexOf(ch) + 1;
      const X = (x - x0 + 1) * SIDE;
      const Y = (y - y0 + 1) * SIDE;
      if (!v) continue;
      fill(X + p, Y + p, 16 - p * 2, 16 - p * 2, v);
      if (!p) continue;
      const pad = (a, b) => { const q = raw(x + a, y + b); return isWall(q) ? (!(gaps && gaps.has((x + a) + ',' + (y + b))) && wallOf(q).pad > 3 ? Math.max(p, wallOf(q).pad) : p) : -1; };
      const [u, e, d, l] = [pad(0, -1), pad(1, 0), pad(0, 1), pad(-1, 0)];
      if (u >= 0) fill(X + u, Y, 16 - u * 2, p, v);
      if (d >= 0) fill(X + d, Y + 16 - p, 16 - d * 2, p, v);
      if (l >= 0) fill(X, Y + l, p, 16 - l * 2, v);
      if (e >= 0) fill(X + 16 - p, Y + e, p, 16 - e * 2, v);
      [[-1, -1, l, u, 0, 0], [1, -1, e, u, 16 - p, 0], [-1, 1, l, d, 0, 16 - p], [1, 1, e, d, 16 - p, 16 - p]].forEach(([a, b, h, k, i, j]) => { if (h === p && k === p && pad(a, b) === p) fill(X + i, Y + j, p, p, v); });
    }
    if (!any) return;
    const rough = LIST.map((ch) => WALLS[ch].rough);
    if (rough.some((q, i) => q && mask.includes(i + 1))) { // rocha: come a beirada em degraus de 2 pixels
      const cut = [];
      for (let y = 3; y < tall - 3; y++) for (let x = 3; x < wide - 3; x++) {
        const i = y * wide + x;
        if (!mask[i] || !rough[mask[i] - 1]) continue;
        const far = Math.floor(hash((x0 * 16 + x) >> 1, (y0 * 16 + y) >> 1, 96) * 4);
        for (let k = 1; k <= far; k++) if (!mask[i - k] || !mask[i + k] || !mask[i - k * wide] || !mask[i + k * wide]) { cut.push(i); break; }
      }
      cut.forEach((i) => { mask[i] = 0; });
    }
    const cv = canvas(nx * SIDE, ny * SIDE);
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(cv.width, cv.height);
    const px = new Uint32Array(img.data.buffer);
    const looks = LIST.map((ch) => pattern(ch));
    const ups = LIST.map((ch) => WALLS[ch].up);
    const ink = pack(K);
    const size = SIDE * PATTERN;
    const shade = [0, pack('#05080e', 120), pack('#05080e', 112), pack('#05080e', 92), pack('#05080e', 60)];
    for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) {
      const i = (y + SIDE) * wide + x + SIDE;
      const v = mask[i];
      const at = y * cv.width + x;
      if (!v) { // sombra no chão, para baixo e para a direita
        for (let k = 1; k < 5; k++) { const b = mask[i - k * wide - k] || mask[i - k * wide - k + 1]; if (b && k <= ups[b - 1]) { px[at] = shade[k]; break; } }
        continue;
      }
      if (!mask[i - 1] || !mask[i + 1] || !mask[i - wide] || !mask[i + wide]) { px[at] = ink; continue; }
      const q = looks[v - 1];
      if (!mask[i - 2] || !mask[i - 2 * wide]) px[at] = q.hi;
      else if (!mask[i + 2] || !mask[i + 2 * wide]) px[at] = q.lo;
      else px[at] = q.px[((y0 * 16 + y) % size) * size + ((x0 * 16 + x) % size)];
    }
    ctx.putImageData(img, 0, 0);
    ctx.translate(-x0 * SIDE, -y0 * SIDE);
    paintOn(ctx, 0, false, () => {
      const on = (x, y) => isWall(raw(x, y));
      extra.filter(([w]) => w.line).forEach(([w, ch, x, y]) => lineWall(ch, x * SIDE, y * SIDE, [on(x, y - 1), on(x + 1, y), on(x, y + 1), on(x - 1, y)]));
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

  /* ---------- 5. PORTAS, JANELAS E ESCADAS ----------
     wall: fica no lugar de uma casa de parede. Desenhadas com a parede deitada e a passagem na vertical;
     giradas servem para as outras. d(W, H, o): o.state é o estado e o.tint a cor da parede em volta. */
  const STATES = { closed: 'Fechada', open: 'Aberta', locked: 'Trancada', broken: 'Quebrada' };
  const LAMP = { closed: '#5fd38a', open: '#5fe3ff', locked: '#ff5a5f', broken: '#3b4352' };
  const posts = (W, y, h, col) => { slab(-1, y, 4, h, col); slab(W - 3, y, 4, h, col); };
  const DOORS = {
    porta: { name: 'Porta simples', w: 1, h: 1, wall: true, d(W, H, o) {
      const wood = '#a06a3e';
      if (o.state === 'open') { slab(1, 7, 4, 16, wood); r(3, 19, 1, 2, 'y'); } else if (o.state === 'broken') { line(4, 9, 11, 17, K, 5); line(4, 9, 11, 17, wood, 3); r(12, 6, 3, 2, K); r(5, 5, 2, 2, wood); r(9, 19, 3, 1, wood); r(2, 14, 2, 1, wood); } else { slab(1, 6, W - 2, 5, wood); r(4, 8, W - 10, 1, tom(wood, -0.25)); if (o.state === 'locked') { r(W / 2 - 2, 6, 4, 5, K); r(W / 2 - 1, 7, 2, 3, 'y'); } else r(W - 6, 8, 2, 1, 'y'); }
      posts(W, 3, 10, tom(o.tint, -0.2));
    } },
    automatica: { name: 'Porta automática', w: 1, h: 1, wall: true, grow: true, d(W, H, o) {
      const half = W / 2;
      r(2, 7, W - 4, 2, '#1c2230');
      if (o.state === 'open') { slab(0, 5, 4, 6, '#8492ab'); slab(W - 4, 5, 4, 6, '#8492ab'); } else if (o.state === 'broken') { slab(1, 5, half - 3, 6, '#8492ab'); slab(half + 1, 7, half - 3, 6, '#6c7a93'); r(half - 1, 6, 1, 2, 'y'); r(half - 2, 12, 2, 1, 'y'); } else { slab(1, 5, half, 6, '#8492ab'); slab(half - 1, 5, half, 6, '#8492ab'); r(half - 1, 6, 2, 4, LAMP[o.state]); }
      posts(W, 3, 10, tom(o.tint, -0.2)); r(0, 7, 1, 2, LAMP[o.state]); r(W - 1, 7, 1, 2, LAMP[o.state]);
    } },
    blindada: { name: 'Porta blindada', w: 1, h: 1, wall: true, grow: true, d(W, H, o) {
      if (o.state === 'open') { stripes(3, 6, W - 6, 4, '#8a6f2c', '#1c2230', 2); slab(0, 2, 4, 12, 'm'); slab(W - 4, 2, 4, 12, 'm'); } else { slab(0, 2, W, 12, 'm'); stripes(2, 4, W - 4, 2, 'y', K, 2); stripes(2, 10, W - 4, 2, 'y', K, 2); slab(W / 2 - 3, 5, 6, 6, 'l'); r(W / 2 - 1, 7, 2, 2, o.state === 'broken' ? K : LAMP[o.state]); if (o.state === 'broken') { r(2, 6, 4, 4, K); r(W - 5, 3, 3, 5, K); } }
    } },
    cela: { name: 'Porta de cela', w: 1, h: 1, wall: true, grow: true, d(W, H, o) {
      const end = o.state === 'open' ? 6 : W - 1;
      r(1, 7, W - 2, 2, o.state === 'open' ? '#1c2230' : K);
      for (let i = 1; i < end; i += o.state === 'open' ? 2 : 3) { r(i, 5, 2, 6, K); r(i, 6, 1, 4, i % 2 ? 'l' : 'w'); }
      if (o.state !== 'open') { slab(W - 7, 4, 5, 8, 'm'); r(W - 5, 7, 1, 2, LAMP[o.state]); }
      posts(W, 3, 10, tom(o.tint, -0.2));
    } },
    secreta: { name: 'Porta secreta', w: 1, h: 1, wall: true, d(W, H, o) {
      if (o.state === 'open') { slab(-1, 3, 6, 10, o.tint, true); r(5, 5, W - 6, 1, SHADE); r(5, 10, W - 6, 1, SHADE); slab(W - 2, 3, 3, 10, o.tint, true); } else if (o.gm) { [[2, 4, 3, 1], [2, 4, 1, 3], [W - 5, 4, 3, 1], [W - 3, 4, 1, 3], [2, 11, 3, 1], [2, 9, 1, 3], [W - 5, 11, 3, 1], [W - 3, 9, 1, 3]].forEach((q) => r(q[0], q[1], q[2], q[3], 'y')); r(W / 2 - 1, 6, 2, 4, 'y'); }
    } },
    garagem: { name: 'Portão de garagem', w: 3, h: 1, wall: true, grow: true, states: { closed: 'Fechado', open: 'Aberto', locked: 'Trancado', broken: 'Quebrado' }, d(W, H, o) {
      if (o.state === 'open') { stripes(2, 11, W - 4, 2, 'y', K, 3); slab(0, 3, W, 5, 'm'); for (let i = 4; i < W - 3; i += 4) r(i, 4, 1, 3, 'e'); } else { slab(0, 4, W, 8, '#98a4b4'); r(1, 6, W - 2, 1, '#7a8696'); r(1, 9, W - 2, 1, '#7a8696'); if (o.state === 'broken') { r(W / 2 - 6, 4, 9, 8, K); r(W / 2 - 4, 6, 6, 5, '#2b313c'); r(W / 2 + 2, 12, 4, 2, '#7a8696'); } else { r(W / 2 - 3, 10, 6, 1, K); r(W / 2 - 1, 7, 2, 2, LAMP[o.state]); } }
      posts(W, 3, 10, tom(o.tint, -0.2));
    } },
    janela: { name: 'Janela', w: 1, h: 1, wall: true, grow: true, see: true, d(W, H, o) {
      slab(-1, 3, W + 2, 10, o.tint, true);
      if (o.state === 'open') { r(1, 6, W - 2, 4, K); r(1, 5, 2, 8, '#8fd4e6'); r(W - 3, 5, 2, 8, '#8fd4e6'); } else if (o.state === 'broken') { r(0, 6, W, 4, K); r(0, 7, 3, 2, '#8fd4e6'); r(W - 4, 7, 4, 2, '#8fd4e6'); r(6, 8, 1, 1, '#d8f4fb'); dots([[4, 14], [8, 15], [11, 13], [6, 1]], '#8fd4e6', 2, 1); } else { r(0, 6, W, 4, K); r(0, 7, W, 2, '#8fd4e6'); r(2, 7, 4, 1, '#ffffff'); r(9, 8, 3, 1, '#d8f4fb'); if (o.state === 'locked') for (let i = 2; i < W; i += 4) r(i, 6, 1, 4, 'm'); }
    } },
    escada: { name: 'Escada', w: 2, h: 3, grow: true, up: 0, states: { up: 'Sobe', down: 'Desce' }, d(W, H, o) {
      r(0, 0, W, H, K);
      const n = Math.floor((H - 2) / 5);
      for (let i = 0; i < n; i++) { const y = 1 + Math.round((i * (H - 2)) / n); const h = Math.round(((i + 1) * (H - 2)) / n) + 1 - y; const f = o.state === 'down' ? (i - n + 1) / n * 0.75 : ((i - n + 1) / n) * -0.35; const q = tom('#8d99a9', f); r(2, y, W - 4, h - 1, q); r(2, y, W - 4, 1, tom(q, 0.3)); }
      r(0, 0, 3, H, K); r(1, 1, 1, H - 2, 'l'); r(W - 3, 0, 3, H, K); r(W - 2, 1, 1, H - 2, 'l');
      const m = W / 2; const a = Math.round(H / 2) - 4;
      const up = o.state !== 'down';
      for (let j = 0; j < 4; j++) r(m - 1 - (up ? j : 3 - j), a + (up ? j : j + 4), 2 + (up ? j : 3 - j) * 2, 1, 'y');
      r(m - 1, a + (up ? 4 : 0), 2, 4, 'y');
    } },
    'escada-mao': { name: 'Escada de mão', w: 1, h: 2, grow: true, up: 1, states: { up: 'Sobe', down: 'Desce' }, d(W, H, o) {
      if (o.state === 'down') { r(1, 1, W - 2, H - 2, K); r(2, 2, W - 4, H - 4, '#07090d'); bevel(1, 1, W - 2, H - 2, '#2b313c', 'm'); }
      for (let j = 3; j < H - 2; j += 5) { r(4, j, W - 8, 3, K); r(4, j + 1, W - 8, 1, 'l'); }
      r(3, 0, 3, H, K); r(4, 1, 1, H - 2, 'l'); r(W - 6, 0, 3, H, K); r(W - 5, 1, 1, H - 2, 'l');
    } },
    elevador: { name: 'Elevador', w: 2, h: 2, up: 0, states: { closed: 'Parado aqui', open: 'Aberto', locked: 'Sem energia' }, d(W, H, o) {
      slab(0, 0, W, H, '#5b6880', true); inset(3, 3, W - 6, H - 9, '#3b4658'); for (let i = 6; i < W - 5; i += 5) r(i, 4, 1, H - 11, '#465368');
      const on = o.state !== 'locked';
      r(W / 2 - 8, 9, 16, 7, K); for (let j = 0; j < 3; j++) { r(W / 2 - 4 - j, 11 + j, 1 + j * 2, 1, on ? 'y' : 'd'); r(W / 2 + 1 + j, 11 + j, 5 - j * 2, 1, on ? 'y' : 'd'); }
      const y = H - 6;
      if (o.state === 'open') { r(2, y, W - 4, 4, '#1c2230'); slab(1, y - 1, 5, 6, 'l'); slab(W - 6, y - 1, 5, 6, 'l'); } else { slab(1, y - 1, W / 2, 6, 'l'); slab(W / 2 - 1, y - 1, W / 2, 6, 'l'); }
      r(W - 3, y - 4, 1, 2, on ? '#5fd38a' : '#ff5a5f');
    } },
    escotilha: { name: 'Escotilha', w: 1, h: 1, grow: true, up: 0, states: STATES, d(W, H, o) {
      const S = Math.min(W, H);
      disc(0, 0, S, 'm');
      if (o.state === 'open' || o.state === 'broken') { oval(2, 2, S - 4, S - 4, K); oval(3, 3, S - 6, S - 6, '#07090d'); r(S / 2 - 3, 4, 1, S - 8, 'l'); r(S / 2 + 2, 4, 1, S - 8, 'l'); for (let j = 5; j < S - 4; j += 3) r(S / 2 - 3, j, 6, 1, 'l'); } else { oval(3, 3, S - 6, S - 6, 'e'); oval(4, 4, S - 8, S - 8, 'l'); oval(5, 5, S - 10, S - 10, 'e'); r(S / 2 - 1, 3, 2, S - 6, 'l'); r(3, S / 2 - 1, S - 6, 2, 'l'); r(S / 2 - 1, S / 2 - 1, 2, 2, LAMP[o.state] || 'w'); }
    } },
    buraco: { name: 'Buraco no chão', w: 2, h: 2, grow: true, up: 0, n: 4, d(W, H, o) {
      const edge = (k) => { for (let i = 0; i < 28; i++) { const q = (i / 28) * 6.283; const f = 0.84 + hash(i, o.seed, 97) * 0.2; const w = W * 0.2 + k; const x = W / 2 + Math.cos(q) * (W / 2 - w / 2 - 1) * f; const y = H / 2 + Math.sin(q) * (H / 2 - w / 2 - 1) * f; oval(Math.round(x - w / 2), Math.round(y - w / 2), Math.round(w), Math.round(w), k > 0 ? 'rgba(20, 22, 28, 0.9)' : '#07090d'); } };
      edge(3); edge(0); oval(W * 0.15, H * 0.15, W * 0.7, H * 0.7, '#07090d');
      for (let i = 0; i < 7; i++) { const q = hash(i, o.seed, 98) * 6.283; r(Math.round(W / 2 + Math.cos(q) * W * 0.42), Math.round(H / 2 + Math.sin(q) * H * 0.42), 2, 2, i % 2 ? '#6c7787' : '#4a5364'); }
    } }
  };
  Object.keys(DOORS).forEach((id) => { const d = DOORS[id]; d.id = id; if (d.wall) { d.states = d.states || STATES; d.up = 2; } });
  // Do que é feita e o que barra enquanto está fechada
  Object.entries({ Madeira: ['porta'], Metal: ['automatica', 'blindada', 'cela', 'garagem', 'escada-mao', 'elevador', 'escotilha'], Alvenaria: ['secreta', 'escada'], Vidro: ['janela'] })
    .forEach(([kind, list]) => list.forEach((id) => { DOORS[id].kind = kind; }));
  Object.values(DOORS).filter((d) => d.wall).forEach((d) => { d.block = d.id === 'cela' || d.see ? { move: 1, sight: 0, light: 0, shot: 0 } : FULL; });

  /* ---------- 6. ANIMAÇÃO ----------
     O relógio do mapa (t) anda 4 vezes por segundo. MOTION são os jeitos de uma peça se mexer (def.anim): pick(t, seed)
     diz qual dos desenhos dela mostrar, de 2 a 4, e o 0 é o da peça parada. power: a força da luz em cada desenho. */
  const MOTION = {
    fogo: { pick: (t, seed) => Math.floor(hash(t, seed, 7) * 3), power: [1, 0.86, 0.93] },
    tela: { pick: (t, seed) => Math.floor(t / 3 + seed) % 3, power: [1, 0.9, 0.95] },
    neon: { pick: (t, seed) => (hash(t, seed, 5) < 0.04 ? 1 : 0), power: [1, 0.3] }, // uma falha de vez em quando
    giro: { pick: (t) => t % 4, power: [1, 1, 1, 1] },
    pulso: { pick: (t, seed) => [0, 1, 0, 2][Math.floor(t / 2 + seed) % 4], power: [1, 0.9, 0.8] },
    alerta: { pick: (t, seed) => Math.floor(t / 2 + seed) % 2, power: [1, 0.15] }
  };
  // O que se mexe em cada líquido: [o quê, cor, quantos em 8 × 8 casas]
  const RIPPLES = { o: ['risco', '#9fd8f2', 64], p: ['risco', '#4a95c4', 48], q: ['bolha', '#ffd27a', 36], r: ['bolha', '#8ff0b0', 36], s: ['brilho', '#e6d2ff', 40] };
  const ripples = new Map();
  function ripple(ch, t) { // figura de 8 × 8 casas que se repete por cima do líquido. Cada marca nasce, cresce, encolhe e some
    const step = Math.floor(t / 2) % 4;
    if (!ripples.has(ch + step)) {
      const [kind, col, count] = RIPPLES[ch];
      const cv = canvas(SIDE * 8, SIDE * 8);
      paintOn(cv.getContext('2d'), 0, false, () => {
        for (let i = 0; i < count; i++) {
          const [x, y] = [3 + Math.floor(hash(i, 0, 110) * 117), 3 + Math.floor(hash(i, 1, 110) * 120)];
          const age = (step + i) % 4;
          if (age === 3) continue;
          if (kind === 'risco') r(x + age, y, [2, 5, 3][age], 1, col);
          else if (kind === 'bolha') { if (age < 2) { r(x, y, 1 + age, 1 + age, col); if (age) r(x, y, 1, 1, 'w'); } else dots([[x, y - 1], [x + 1, y - 1], [x - 1, y], [x + 2, y], [x - 1, y + 1], [x + 2, y + 1], [x, y + 2], [x + 1, y + 2]], col); } else { const arm = [0, 2, 1][age]; r(x - arm, y, arm * 2 + 1, 1, col); r(x, y - arm, 1, arm * 2 + 1, col); }
        }
      });
      ripples.set(ch + step, cv);
    }
    return ripples.get(ch + step);
  }

  /* ---------- 7. PEÇA PRONTA PARA USAR ----------
     Objetos: mapas-pecas.js acrescenta em PIECES e GROUPS. Cada um tem { id, name, grp, w, h (casas), d(W, H, o) } e pode ter
     up (0 no chão, 1 baixo, 2 móvel, 4 alto: tamanho da sombra), grow (redesenha em qualquer tamanho), tints (cores),
     n (desenhos sorteados), light { r, c, p } (já vem aceso) e tall (barra a luz e a visão). A frente fica virada para baixo.
     cover, block, holds, words e anim (como ela se mexe) ficam no fim de mapas-pecas.js. */
  const PIECES = {};
  const GROUPS = [];
  function addPieces(id, name, list) { GROUPS.push({ id, name }); Object.keys(list).forEach((key) => { PIECES[key] = Object.assign({ id: key, grp: id, w: 1, h: 1, up: 2 }, list[key]); }); }

  const sprites = new Map();
  const EDGE = 16; // sobra em volta do desenho: porta aberta e copa de árvore passam da casa
  // Boneco: contorno e luz entram depois do giro, para ficarem iguais em qualquer direção
  function contour(t, cw, ch) {
    const img = t.getImageData(0, 0, cw, ch);
    const px = new Uint32Array(img.data.buffer);
    const solid = px.map((q) => ((q >>> 24) > 120 ? 1 : 0));
    const ink = pack(K, 255);
    const shade = (q, f) => [0, 8, 16].reduce((sum, bit) => { const v = (q >>> bit) & 255; return sum + (Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f)) << bit); }, 0) + 0xff000000;
    for (let y = 1; y < ch - 1; y++) {
      for (let x = 1; x < cw - 1; x++) {
        const i = y * cw + x;
        const [up, right, down, left] = [solid[i - cw], solid[i + 1], solid[i + cw], solid[i - 1]];
        if (!solid[i]) { if (up || right || down || left) px[i] = ink; } else if (px[i] === ink) continue; else if (!up || !left) px[i] = shade(px[i], 0.2); else if (!down || !right) px[i] = shade(px[i], -0.24);
      }
    }
    t.putImageData(img, 0, 0);
  }
  /* o: { w, h (casas), rot (graus), flip, tint (número da cor) ou cor da parede, seed, state, gm, dye }. Devolve { cv, w, h }, com a sobra em volta.
     dye é só dos bonecos: { roupa: 2, cabelo: 0 }, o número da cor de cada parte que troca */
  function sprite(def, o) {
    const W = Math.max(4, Math.round((def.grow ? o.w : def.w) * SIDE));
    const H = Math.max(4, Math.round((def.grow ? o.h : def.h) * SIDE));
    const rot = ((Math.round((o.rot || 0) / 5) * 5) % 360 + 360) % 360;
    const seed = def.n ? Math.abs(o.seed || 0) % def.n : 0;
    const dye = def.dyes ? Object.fromEntries(Object.entries(def.dyes).map(([part, list]) => [part, list[((o.dye && o.dye[part]) || 0) % list.length]])) : null; // cores de um boneco
    const key = [def.id, W, H, rot, o.flip ? 1 : 0, o.tint || 0, seed, o.state || '', o.gm ? 1 : 0, dye ? Object.values(dye).join() : '', o.frame || 0].join('|');
    if (sprites.has(key)) return sprites.get(key);
    if (sprites.size > 1500) sprites.clear();
    const turn = Math.round(rot / 90) % 4;
    const rest = rot - Math.round(rot / 90) * 90;
    const flat = canvas(W + EDGE * 2, H + EDGE * 2);
    const ctx = flat.getContext('2d');
    ctx.translate(EDGE, EDGE);
    const tint = def.tints ? def.tints[(o.tint || 0) % def.tints.length] : o.tint || '#8d99a9';
    now = o.frame || 0;
    paintOn(ctx, turn, o.flip, () => def.d(W, H, { tint, seed, dye, state: o.state || 'closed', gm: o.gm }));
    now = 0;
    // vira em quartos de volta, sem borrar
    const odd = turn % 2;
    let cw = odd ? flat.height : flat.width;
    let ch = odd ? flat.width : flat.height;
    let cv = canvas(cw, ch);
    let t = cv.getContext('2d', { willReadFrequently: true });
    t.imageSmoothingEnabled = false;
    if (turn === 1) t.setTransform(0, 1, -1, 0, cw, 0); else if (turn === 2) t.setTransform(-1, 0, 0, -1, cw, ch); else if (turn === 3) t.setTransform(0, -1, 1, 0, 0, ch);
    if (o.flip) t.transform(-1, 0, 0, 1, flat.width, 0);
    t.drawImage(flat, 0, 0);
    t.setTransform(1, 0, 0, 1, 0, 0);
    if (rest) { // ângulo quebrado: escolhe pixel por pixel, para a grade de pixels não entortar
      const from = new Uint32Array(t.getImageData(0, 0, cw, ch).data.buffer);
      const size = Math.ceil(Math.hypot(cw, ch));
      const [ow, oh] = [cw, ch];
      cw = size + ((size - ow) % 2);
      ch = size + ((size - oh) % 2);
      cv = canvas(cw, ch);
      t = cv.getContext('2d', { willReadFrequently: true });
      const img = t.createImageData(cw, ch);
      const to = new Uint32Array(img.data.buffer);
      const [cos, sin] = [Math.cos((-rest * Math.PI) / 180), Math.sin((-rest * Math.PI) / 180)];
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
        const [a, b] = [x + 0.5 - cw / 2, y + 0.5 - ch / 2];
        const i = Math.floor(a * cos - b * sin + ow / 2);
        const j = Math.floor(a * sin + b * cos + oh / 2);
        if (i >= 0 && j >= 0 && i < ow && j < oh) to[y * cw + x] = from[j * ow + i];
      }
      t.putImageData(img, 0, 0);
    }
    if (def.edge) contour(t, cw, ch);
    const up = def.up;
    if (up) { // sombra para baixo e para a direita, seja qual for o giro
      const img = t.getImageData(0, 0, cw, ch);
      const px = new Uint32Array(img.data.buffer);
      const dark = pack('#05080e', 105);
      const solid = px.map((q) => ((q >>> 24) > 200 ? 1 : 0));
      for (let y = ch - 1; y > 0; y--) for (let x = cw - 1; x > 0; x--) {
        const i = y * cw + x;
        if (px[i] >>> 24) continue;
        for (let k = 1; k <= up && k <= x && k <= y; k++) if (solid[i - k * cw - k] || solid[i - k * cw - k + 1]) { px[i] = dark; break; }
      }
      t.putImageData(img, 0, 0);
    }
    const out = { cv, w: cw, h: ch };
    sprites.set(key, out);
    return out;
  }
  // Anel no chão, embaixo de um boneco, na cor do time. cuts: em quantos lugares ele é cortado, para o time não depender só da cor
  const rings = new Map();
  function ring(cells, color, cuts) {
    const key = [cells, color, cuts].join('|');
    if (rings.has(key)) return rings.get(key);
    const d = Math.round(cells * SIDE) + 2;
    const cv = canvas(d, d);
    const t = cv.getContext('2d');
    const img = t.createImageData(d, d);
    const px = new Uint32Array(img.data.buffer);
    for (let y = 0; y < d; y++) {
      for (let x = 0; x < d; x++) {
        const [ax, ay] = [x + 0.5 - d / 2, y + 0.5 - d / 2];
        const deep = d / 2 - Math.hypot(ax, ay); // quanto falta para a beirada
        if (deep < 0) continue;
        const part = cuts ? ((Math.atan2(ay, ax) / (Math.PI * 2) + 1) * cuts) % 1 : 0.5;
        px[y * d + x] = deep >= 3 || part < 0.12 || part > 0.88 ? pack(color, 56) : deep < 1 ? pack(K, 170) : pack(color, 255);
      }
    }
    t.putImageData(img, 0, 0);
    const out = { cv, w: d, h: d };
    if (rings.size > 200) rings.clear();
    rings.set(key, out);
    return out;
  }
  // Miniatura de piso ou parede para os botões
  const samples = new Map();
  function material(ch) {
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

  window.VORTEX_MAPAS_ARTE = {
    SIDE, PAL, FLOORS, WALLS, DOORS, STATES, PIECES, GROUPS, isFloor, isWall, hash, tom, canvas, paintGround, sprite, ring, material, addPieces, MOTION, ripple,
    brush: { K, SHADE, r, dots, inside, oval, line, bevel, slab, inset, disc, glow, stripes, text, sun, frame, tom, hash }
  };
})();
