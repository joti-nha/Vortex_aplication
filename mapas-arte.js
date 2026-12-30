/* =====================================================================
   VORTEX | mapas-arte.js
   Desenho dos mapas em pixel art, tudo visto reto de cima: um só desenho por
   peça serve para qualquer direção. Uma casa do mapa tem 16 × 16 pixels.
   O chão montado, com pisos e paredes que se encaixam, fica em mapas-terreno.js;
   os objetos, em mapas-pecas.js. Tudo só é baixado quando alguém abre a aba Mapas
   (quem pede é o mapas.js).
   Índice: 1 Tinta · 2 Pisos · 3 Paredes · 4 Portas, janelas e escadas
           5 Animação · 6 Peça pronta para usar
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
  // Cor em número, do jeito que a imagem guarda (0xAABBGGRR)
  const pack = (hex, a) => { const n = parseInt(hex.slice(1), 16); return (((a === undefined ? 255 : a) << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0; };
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
  let now = 0; // qual quadro da animação está sendo desenhado; 0 é a peça parada
  function paintOn(ctx, turn, flip, fn, shot) { // shot: o quadro
    const old = [c, lit, now];
    c = ctx;
    now = shot || 0;
    lit = [0, 1, 2, 3].map((side) => (((flip && side % 2 ? 4 - side : side) + (turn || 0)) % 4) % 3 === 0);
    fn();
    [c, lit, now] = old;
  }
  const r = (x, y, w, h, col) => { c.fillStyle = PAL[col] || col; c.fillRect(x, y, w, h); };
  const stamp = (cv, x, y) => c.drawImage(cv, x, y); // um desenho pronto, inteiro
  const inside = (fn) => { c.globalCompositeOperation = 'source-atop'; fn(); c.globalCompositeOperation = 'source-over'; }; // só pinta por cima do que já foi desenhado
  const cut = (x, y, w, h) => { c.globalCompositeOperation = 'destination-out'; oval(x, y, w, h, '#000000'); c.globalCompositeOperation = 'source-over'; }; // abre um buraco no desenho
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
  const slide = (x, fn) => { c.save(); c.translate(x, 0); fn(); c.restore(); }; // desenha deslocado
  function inset(x, y, w, h, col) { r(x, y, w, h, col); bevel(x, y, w, h, tom(col, -0.4), tom(col, 0.16)); } // rebaixo
  const sun = () => [lit[3] ? -1 : 1, lit[0] ? -1 : 1]; // para que lado do desenho fica a luz
  const frame = () => now;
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
     rank decide quem passa por cima na borda entre dois pisos; spill é o piso natural, que avança sobre o vizinho
     (cor da beirada na luz e na sombra); liquid tem margem; curb é a cor do meio-fio. wear: em quantas casas, de 0 a 1,
     aparece uma rachadura, e a cor dela. see: deixa ver o andar de baixo. shine: a cor da luz do que brilha sozinho.
     Os feitos no Editor de sprites entram com addMaterial() (mapas-terreno.js) e não aparecem em quem percorre a lista. */
  const speck = (x, y, s, n, a, b, w) => { for (let i = 0; i < n; i++) r(Math.floor(hash(x * 9 + i, y, s) * (17 - (w || 1))), Math.floor(hash(x, y * 9 + i, s + 1) * 16), w || 1, 1, hash(i, x * 7 + y, s + 2) > 0.5 ? a : b); };
  const waves = (x, y, s, a, b, w) => { for (let i = 0; i < 4; i++) r(Math.floor(hash(x, y * 4 + i, s) * (16 - w)), 1 + i * 4, w, 1, i % 2 ? a : b); };
  const FLOORS = {
    a: { id: 'concreto', name: 'Concreto', color: '#565e6b', per: [3, 3], n: 16, rank: 1, wear: [0.07, '#424955'], paint(x, y) {
      r(0, 0, 16, 16, '#565e6b'); speck(x, y, 5, 9, '#626b79', '#4b525e');
      if (x % 3 === 0) r(0, 0, 1, 16, '#4b525e');
      if (y % 3 === 0) r(0, 0, 16, 1, '#4b525e');
    } },
    b: { id: 'asfalto', name: 'Asfalto', color: '#2a2e36', n: 6, rank: 0, wear: [0.06, '#1f2329'], paint(x, y) { r(0, 0, 16, 16, '#2a2e36'); speck(x, y, 9, 13, '#363b45', '#22262d'); } },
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
    k: { id: 'rocha', name: 'Rocha', color: '#3e3b49', n: 8, rank: 4, spill: ['#4b4858', '#33303d'], wear: [0.16, '#2b2833'], paint(x, y) { r(0, 0, 16, 16, '#3e3b49'); speck(x, y, 62, 9, '#4b4858', '#33303d', 2); } },
    l: { id: 'terra', name: 'Terra', color: '#6a5038', n: 8, rank: 5, spill: ['#6a5038', '#553f2b'], paint(x, y) { r(0, 0, 16, 16, '#6a5038'); speck(x, y, 59, 12, '#7c6046', '#553f2b', 2); if (hash(x, y, 61) > 0.85) { r(5, 6, 3, 2, '#8a7660'); r(5, 8, 3, 1, '#4a3725'); } } },
    m: { id: 'areia', name: 'Areia', color: '#c2a878', n: 6, rank: 6, spill: ['#c9b083', '#a98f61'], paint(x, y) { r(0, 0, 16, 16, '#c2a878'); speck(x, y, 31, 8, '#d3bb8e', '#ad9365'); if (hash(x, y, 33) > 0.55) { r(2, 5, 5, 1, '#d6bf93'); r(7, 6, 4, 1, '#d6bf93'); r(2, 6, 5, 1, '#b0966a'); } } },
    n: { id: 'grama', name: 'Grama', color: '#35713f', n: 8, rank: 7, spill: ['#3f8248', '#295c34'], paint(x, y) {
      r(0, 0, 16, 16, '#35713f');
      for (let i = 0; i < 9; i++) { const a = Math.floor(hash(x * 9 + i, y, 55) * 15); const b = Math.floor(hash(x, y * 9 + i, 56) * 14); const q = hash(i, x * 7 + y, 57); r(a, b, 1, 2, q > 0.5 ? '#4a8d4e' : '#295c34'); if (q > 0.8) r(a + 1, b + 1, 1, 1, '#64a85c'); }
      if (hash(x, y, 58) > 0.86) { r(6, 7, 2, 2, '#f2e6a0'); r(11, 4, 1, 1, '#f2e6a0'); }
    } },
    o: { id: 'agua-rasa', name: 'Água rasa', color: '#2f79a8', n: 8, rank: -1, liquid: true, paint(x, y) { r(0, 0, 16, 16, '#2c76a5'); waves(x, y, 65, '#4d9bc8', '#24648f', 4); if (hash(x, y, 66) > 0.72) { r(5, 6, 3, 1, '#b5e2f5'); r(6, 5, 1, 1, '#b5e2f5'); } if (hash(x, y, 67) > 0.7) r(11, 11, 2, 1, '#6d8f86'); } },
    p: { id: 'agua-funda', name: 'Água funda', color: '#1a3f63', n: 8, rank: -2, liquid: true, paint(x, y) { r(0, 0, 16, 16, '#1a3f63'); waves(x, y, 67, '#2a6a94', '#143250', 5); if (hash(x, y, 68) > 0.6) r(9, 9, 2, 1, '#5fb8d8'); } },
    q: { id: 'lava', name: 'Lava', color: '#d9582b', n: 8, rank: -1, liquid: true, glow: true, shine: '#ff8a3a', paint(x, y) {
      r(0, 0, 16, 16, '#d9582b'); waves(x, y, 71, '#f2a33a', '#b53a1f', 6);
      for (let i = 0; i < 3; i++) if (hash(x * 3 + i, y, 72) > 0.45) { const a = Math.floor(hash(x, y * 3 + i, 73) * 10); r(a, 2 + i * 5, 5, 2, '#6b2417'); r(a + 1, 2 + i * 5, 3, 1, '#8a3320'); }
      if (hash(x, y, 74) > 0.6) { r(9, 8, 2, 2, '#ffe08a'); r(9, 8, 1, 1, '#fff6cf'); }
    } },
    r: { id: 'acido', name: 'Ácido', color: '#1f6b43', n: 8, rank: -1, liquid: true, paint(x, y) {
      r(0, 0, 16, 16, '#1d5a3a');
      for (let i = 0; i < 4; i++) { const a = Math.floor(hash(x, y + i * 5, 12) * 11); r(a, 1 + i * 4, 4, 1, '#2f8a52'); r((a + 6) % 13, (3 + i * 4) % 16, 2, 1, '#5fd38a'); }
      if (hash(x, y, 13) > 0.55) { r(9, 9, 2, 2, '#5fd38a'); r(9, 9, 1, 1, '#c8f7d8'); }
    } },
    s: { id: 'eter', name: 'Éter', color: '#6a3fc0', n: 8, rank: -1, liquid: true, glow: true, shine: '#a06bff', paint(x, y) {
      r(0, 0, 16, 16, '#4a2c8a'); waves(x, y, 77, '#7a4cd0', '#3a2070', 6); waves(x + 3, y, 78, '#5fe3ff', '#8f5fe6', 2);
      if (hash(x, y, 79) > 0.5) { r(7, 6, 1, 3, '#e6d2ff'); r(6, 7, 3, 1, '#e6d2ff'); }
    } },
    t: { id: 'entulho', name: 'Entulho', color: '#5a5550', n: 8, rank: 6, spill: ['#6b655e', '#3f3b37'], paint(x, y) {
      r(0, 0, 16, 16, '#4d4843'); speck(x, y, 81, 8, '#5d5751', '#3f3b37');
      for (let i = 0; i < 6; i++) { const a = Math.floor(hash(x * 6 + i, y, 82) * 11); const b = Math.floor(hash(x, y * 6 + i, 83) * 12); const w = 3 + Math.floor(hash(i, x + y * 3, 84) * 3); const q = ['#8b857c', '#6f6a63', '#7a4238', '#8b857c', '#59636f'][Math.floor(hash(x + i, y + i, 85) * 5)]; r(a, b, w, 3, '#2b2825'); r(a, b, w, 2, q); r(a, b, w, 1, tom(q, 0.22)); }
    } },
    u: { id: 'vidro', name: 'Piso de vidro', color: '#6fa8bd', n: 6, rank: 1, see: true, paint(x, y) {
      r(0, 0, 16, 16, 'rgba(143, 212, 230, 0.2)'); bevel(0, 0, 16, 16, 'rgba(216, 244, 251, 0.6)', 'rgba(24, 48, 62, 0.75)'); dots([[1, 1], [14, 1], [1, 14], [14, 14]], '#56637a');
      const a = 3 + Math.floor(hash(x, y, 143) * 5);
      if (hash(x, y, 144) > 0.35) { line(a, 9, a + 5, 4, 'rgba(255, 255, 255, 0.4)'); line(a + 3, 11, a + 6, 8, 'rgba(255, 255, 255, 0.26)'); }
    } }
  };

  /* O que o piso faz no jogo. kind: do que é feito. hard: terreno difícil, gasta o dobro do deslocamento.
     harm: o dano de quem pisa ou cai ali */
  Object.entries({ 'Pedra e concreto': 'abcjkt', Azulejo: 'de', Metal: 'fg', 'Madeira e tecido': 'hi', 'Terra e mato': 'lmn', 'Líquido': 'opqrs', Vidro: 'u' })
    .forEach(([kind, list]) => Array.from(list).forEach((ch) => { FLOORS[ch].kind = kind; }));
  Array.from('opqrst').forEach((ch) => { FLOORS[ch].hard = true; });
  Object.entries({ p: 'Afogamento', q: 'Fogo', r: 'Ácido/químico', s: 'Energia' }).forEach(([ch, harm]) => { FLOORS[ch].harm = harm; });

  /* ---------- 3. PAREDES ----------
     Cada parede é uma letra maiúscula no mapa. Vista de cima ela é uma faixa no meio da casa, que se
     liga às vizinhas. pad: folga de cada lado em pixels (parede fina tem folga grande). up: tamanho da
     sombra. block: o que ela barra (move passo, sight visão, light luz, shot tiro). Em shot, 1 barra, 'cover' dá
     meia cobertura e 'thin', parcial. high: até que altura ela protege, em metros, quando não vai até o teto. low: não segura um teto. */
  const FULL = { move: 1, sight: 1, light: 1, shot: 1 };
  const WALLS = {
    A: { id: 'concreto', name: 'Concreto', color: '#8d99a9', pad: 3, up: 4, block: FULL, deco(x, y) { r(0, 0, 16, 16, '#8d99a9'); speck(x, y, 41, 7, '#98a4b4', '#808c9c'); } },
    B: { id: 'painel', name: 'Painel metálico', color: '#5b6880', pad: 3, up: 4, block: FULL, deco(x, y) { r(0, 0, 16, 16, '#5b6880'); r(15, 0, 1, 16, '#475267'); r(0, 15, 16, 1, '#475267'); r(0, 0, 1, 16, '#6c7a93'); dots([[3, 7], [12, 7], [7, 3], [7, 12]], '#8492ab'); if ((x + y) % 4 === 1) { r(6, 7, 4, 1, '#2a8fb0'); r(7, 7, 2, 1, '#5fe3ff'); } } },
    C: { id: 'tijolo', name: 'Tijolo', color: '#8d4c3f', pad: 3, up: 4, block: FULL, deco(x, y) { r(0, 0, 16, 16, '#5e3029'); for (let j = 0; j < 4; j++) for (let i = -1; i < 2; i++) { const a = i * 8 + (j % 2) * 4; r(a, j * 4, 7, 3, hash(x * 2 + i, y * 4 + j, 42) > 0.7 ? '#a35c4b' : '#8d4c3f'); r(a, j * 4, 7, 1, '#a9614f'); } } },
    D: { id: 'pedra', name: 'Pedra', color: '#8a8683', pad: 2, up: 4, block: FULL, deco(x, y) { r(0, 0, 16, 16, '#565250'); for (let j = 0; j < 3; j++) { const cut = 4 + Math.floor(hash(x, y * 3 + j, 43) * 8); [[0, cut - 1], [cut, 16 - cut]].forEach(([a, w], i) => { r(a, j * 5 + (j === 2 ? 1 : 0), w, 4, hash(x * 2 + i, y * 3 + j, 44) > 0.5 ? '#8a8683' : '#7b7774'); r(a, j * 5 + (j === 2 ? 1 : 0), w, 1, '#9c9894'); }); } } },
    E: { id: 'reboco', name: 'Reboco', color: '#b08d6c', pad: 3, up: 4, block: FULL, deco(x, y) { r(0, 0, 16, 16, '#b08d6c'); speck(x, y, 45, 6, '#bb9977', '#a28060', 2); if (hash(x, y, 46) > 0.8) { r(6, 5, 1, 4, '#8a6a4f'); r(7, 9, 1, 3, '#8a6a4f'); } } },
    F: { id: 'rocha', name: 'Rocha bruta', color: '#5a5668', pad: 0, up: 4, rough: true, block: FULL, deco(x, y) { r(0, 0, 16, 16, '#4f4b5d'); for (let i = 0; i < 6; i++) { const a = Math.floor(hash(x * 6 + i, y, 47) * 12); const b = Math.floor(hash(x, y * 6 + i, 48) * 13); r(a, b, 4, 2, i % 2 ? '#5d596d' : '#433f50'); if (i % 2) r(a, b, 3, 1, '#6d6980'); } } },
    G: { id: 'vidro', name: 'Vidro', color: '#8fd4e6', pad: 5, up: 1, block: { move: 1, sight: 0, light: 0, shot: 1 }, deco() { r(0, 0, 16, 16, '#8fd4e6'); } },
    H: { id: 'meia-parede', name: 'Meia parede', color: '#a5b0be', pad: 4, up: 2, high: 1, block: { move: 1, sight: 0, light: 0, shot: 'cover' }, deco(x, y) { r(0, 0, 16, 16, '#a5b0be'); speck(x, y, 49, 4, '#b3bdca', '#97a2b1'); } },
    I: { id: 'cerca', name: 'Cerca', color: '#8a94a3', pad: 7, up: 2, line: true, high: 2, block: { move: 1, sight: 0, light: 0, shot: 'thin' } },
    J: { id: 'cortina', name: 'Cortina holográfica', color: '#8f7bea', pad: 6, up: 0, line: true, block: { move: 0, sight: 1, light: 1, shot: 0 } },
    K: { id: 'campo', name: 'Campo de força', color: '#5fe3ff', pad: 6, up: 0, line: true, block: { move: 1, sight: 0, light: 0, shot: 1 } },
    L: { id: 'mata', name: 'Mata fechada', color: '#2b6b3b', pad: 0, up: 3, leaves: true, block: { move: 0, sight: 1, light: 1, shot: 'thin' } }
  };
  Object.entries({ Alvenaria: 'ACDEH', Metal: 'BI', Vidro: 'G', Energia: 'JK', Natural: 'FL' }).forEach(([kind, list]) => Array.from(list).forEach((ch) => { WALLS[ch].kind = kind; }));
  Array.from('HIJKL').forEach((ch) => { WALLS[ch].low = true; });
  // Os materiais feitos no Editor de sprites usam letras que nenhum alfabeto usa (mapas-sprites.js, seção 3)
  const isFloor = (ch) => (ch >= 'a' && ch <= 'z') || (ch >= '\ue000' && ch <= '\uefff');
  const isWall = (ch) => (ch >= 'A' && ch <= 'Z') || (ch >= '\uf000' && ch <= '\uf7ff');

  /* ---------- 4. PORTAS, JANELAS E ESCADAS ----------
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
      for (let i = 0; i < n; i++) { const y = 1 + Math.round((i * (H - 2)) / n); const h = Math.round(((i + 1) * (H - 2)) / n) + 1 - y; const f = o.state === 'down' ? (-i / n) * 0.75 : ((i - n + 1) / n) * -0.35; const q = tom('#8d99a9', f); r(2, y, W - 4, h - 1, q); r(2, y, W - 4, 1, tom(q, 0.3)); }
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
      if (o.state === 'open' || o.state === 'broken') { oval(2, 2, S - 4, S - 4, K); if (o.see) cut(3, 3, S - 6, S - 6); else oval(3, 3, S - 6, S - 6, '#07090d'); r(S / 2 - 3, 4, 1, S - 8, 'l'); r(S / 2 + 2, 4, 1, S - 8, 'l'); for (let j = 5; j < S - 4; j += 3) r(S / 2 - 3, j, 6, 1, 'l'); } else { oval(3, 3, S - 6, S - 6, 'e'); oval(4, 4, S - 8, S - 8, 'l'); oval(5, 5, S - 10, S - 10, 'e'); r(S / 2 - 1, 3, 2, S - 6, 'l'); r(3, S / 2 - 1, S - 6, 2, 'l'); r(S / 2 - 1, S / 2 - 1, 2, 2, LAMP[o.state] || 'w'); }
    } },
    buraco: { name: 'Buraco no chão', w: 2, h: 2, grow: true, up: 0, n: 4, d(W, H, o) {
      const edge = (k) => { for (let i = 0; i < 28; i++) { const q = (i / 28) * 6.283; const f = 0.84 + hash(i, o.seed, 97) * 0.2; const w = W * 0.2 + k; const x = W / 2 + Math.cos(q) * (W / 2 - w / 2 - 1) * f; const y = H / 2 + Math.sin(q) * (H / 2 - w / 2 - 1) * f; oval(Math.round(x - w / 2), Math.round(y - w / 2), Math.round(w), Math.round(w), k > 0 ? 'rgba(20, 22, 28, 0.9)' : '#07090d'); } };
      edge(3); edge(0); if (o.see) cut(W * 0.15, H * 0.15, W * 0.7, H * 0.7); else oval(W * 0.15, H * 0.15, W * 0.7, H * 0.7, '#07090d');
      for (let i = 0; i < 7; i++) { const q = hash(i, o.seed, 98) * 6.283; r(Math.round(W / 2 + Math.cos(q) * W * 0.42), Math.round(H / 2 + Math.sin(q) * H * 0.42), 2, 2, i % 2 ? '#6c7787' : '#4a5364'); }
    } }
  };
  Object.keys(DOORS).forEach((id) => { const d = DOORS[id]; d.id = id; if (d.wall) { d.states = d.states || STATES; d.up = 2; } });
  // Do que é feita e o que barra enquanto está fechada
  Object.entries({ Madeira: ['porta'], Metal: ['automatica', 'blindada', 'cela', 'garagem', 'escada-mao', 'elevador', 'escotilha'], Alvenaria: ['secreta', 'escada'], Vidro: ['janela'] })
    .forEach(([kind, list]) => list.forEach((id) => { DOORS[id].kind = kind; }));
  Object.values(DOORS).filter((d) => d.wall).forEach((d) => { d.block = d.id === 'cela' || d.see ? { move: 1, sight: 0, light: 0, shot: d.see ? 'cover' : 'thin' } : FULL; }); // a janela protege da cintura para baixo, mesmo aberta

  /* ---------- 5. ANIMAÇÃO ----------
     O relógio do mapa (t) anda 4 vezes por segundo. MOTION são os jeitos de uma peça se mexer (def.anim): pick(t, seed)
     diz qual dos desenhos dela mostrar, de 2 a 4, e o 0 é o da peça parada. power: a força da luz em cada desenho.
     O que é feito no Editor de sprites tem o próprio ritmo, em def.motion (mapas-sprites.js). */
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

  /* ---------- 6. PEÇA PRONTA PARA USAR ----------
     Objetos: mapas-pecas.js acrescenta em PIECES e GROUPS. Cada um tem { id, name, grp, w, h (casas), d(W, H, o) } e pode ter
     up (0 no chão, 1 baixo, 2 móvel, 4 alto: tamanho da sombra), grow (redesenha em qualquer tamanho), tints (cores),
     n (desenhos sorteados), light { r, c, p } (já vem aceso) e tall (barra a luz e a visão). A frente fica virada para baixo.
     cover, block, holds, words e anim (como ela se mexe) ficam no fim de mapas-pecas.js. */
  const PIECES = {};
  const GROUPS = [];
  function addPieces(id, name, list) { GROUPS.push({ id, name }); Object.keys(list).forEach((key) => { PIECES[key] = Object.assign({ id: key, grp: id, w: 1, h: 1, up: 2 }, list[key]); }); }

  const sprites = new Map();
  const EDGE = 16; // sobra em volta do desenho: porta aberta e copa de árvore passam da casa
  // Boneco: contorno e luz entram depois do quarto de volta, para ficarem iguais em qualquer direção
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
  /* o: { w, h (casas), rot (graus), flip, keep, tint (número da cor) ou cor da parede, seed, state, gm, see (por dentro da abertura aparece o
     andar de baixo), dye }. Devolve { cv, w, h }, com a sobra em volta.
     Num ângulo quebrado vem também turn: o desenho está nesse quarto de volta, e quem pinta gira o que falta, com a peça inteira.
     keep: a peça gira sem mudar de desenho, e a luz dela vai junto. Diz para que lado ela estava virada quando foi desenhada: de 0 a 3
     quartos de volta, mais 4 se estava espelhada
     dye é só dos bonecos: { roupa: 2, cabelo: 0 }, o número da cor de cada parte que troca · plain: sem sombra no chão
     join e skirt vêm de mapas-encaixe.js: a peça ligada às vizinhas e o que o piso faz no pé dela */
  function sprite(def, o) {
    const { join, skirt } = o;
    const set = join && !join.loose; // desenho ligado que já vem no sentido do mapa: não gira
    const W = set ? join.w * SIDE : Math.max(4, Math.round((def.grow ? o.w : def.w) * SIDE));
    const H = set ? join.h * SIDE : Math.max(4, Math.round((def.grow ? o.h : def.h) * SIDE));
    const quarter = set ? 0 : Math.round((o.rot || 0) / 90);
    const rest = set ? 0 : (o.rot || 0) - quarter * 90; // de -45 a 45
    const spin = rest !== 0;
    const lean = Math.round(rest / 5) * 5; // a sombra muda de cinco em cinco graus
    const turn = ((quarter % 4) + 4) % 4;
    const [side, back] = join || o.keep === undefined ? [turn, Boolean(o.flip)] : [o.keep % 4, o.keep > 3]; // de que lado vem a luz
    const seed = def.n ? Math.abs(o.seed || 0) % def.n : 0;
    const dye = def.dyes ? Object.fromEntries(Object.entries(def.dyes).map(([part, list]) => [part, list[((o.dye && o.dye[part]) || 0) % list.length]])) : null; // cores de um boneco
    const key = [def.id, W, H, turn, (spin ? 'x' : '') + lean, o.flip ? 1 : 0, side + (back ? 4 : 0), o.tint || 0, seed, o.state || '', (o.gm ? 1 : 0) + (o.see ? 2 : 0), dye ? Object.values(dye).join() : '', o.frame || 0, join ? join.key : '', skirt ? skirt.key : '', o.plain ? 1 : 0].join('|');
    if (sprites.has(key)) return sprites.get(key);
    if (sprites.size > 1500) sprites.clear();
    const flat = canvas(W + EDGE * 2, H + EDGE * 2);
    const ctx = flat.getContext('2d');
    ctx.translate(EDGE, EDGE);
    const tint = def.tints ? def.tints[(o.tint || 0) % def.tints.length] : o.tint || '#8d99a9';
    const flip = o.flip && !join;
    const look = { W, H, tint, seed, dye, state: o.state || 'closed', gm: o.gm, see: o.see };
    paintOn(ctx, side, back && !join, () => (join ? join.draw(look) : def.d(W, H, look)), o.frame);
    // vira em quartos de volta, sem borrar
    const odd = turn % 2;
    const cw = odd ? flat.height : flat.width;
    const ch = odd ? flat.width : flat.height;
    const cv = canvas(cw, ch);
    const t = cv.getContext('2d', { willReadFrequently: true });
    t.imageSmoothingEnabled = false;
    if (turn === 1) t.setTransform(0, 1, -1, 0, cw, 0); else if (turn === 2) t.setTransform(-1, 0, 0, -1, cw, ch); else if (turn === 3) t.setTransform(0, -1, 1, 0, 0, ch);
    if (flip) t.transform(-1, 0, 0, 1, flat.width, 0);
    t.drawImage(flat, 0, 0);
    t.setTransform(1, 0, 0, 1, 0, 0);
    if (def.edge) contour(t, cw, ch);
    const up = def.up;
    if ((up || join || skirt) && !o.plain) {
      const img = t.getImageData(0, 0, cw, ch);
      const px = new Uint32Array(img.data.buffer);
      const dark = pack('#05080e', 105);
      const solid = px.map((q) => ((q >>> 24) > 200 ? 1 : 0));
      const taken = join && new Uint8Array(cw * ch); // casa de uma vizinha ligada: ali quem desenha é ela, mas a peça conta como se continuasse
      if (join) for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
        if (!join.linked(x - EDGE, y - EDGE)) continue;
        const i = y * cw + x;
        taken[i] = 1;
        px[i] = 0;
        solid[i] = solid[Math.max(EDGE, Math.min(ch - EDGE - 1, y)) * cw + Math.max(EDGE, Math.min(cw - EDGE - 1, x))];
      }
      const fall = fallOf(up, lean);
      for (let y = ch - 1; y >= 0; y--) for (let x = cw - 1; x >= 0; x--) { // sombra para baixo e para a direita, seja qual for o giro
        const i = y * cw + x;
        if (px[i] >>> 24 || (taken && taken[i])) continue;
        const own = x >= EDGE && y >= EDGE && x < cw - EDGE && y < ch - EDGE;
        for (let k = 0; k < fall.length && fall[k][0] <= x && fall[k][1] <= y; k++) {
          const q = i - fall[k][1] * cw - fall[k][0];
          const from = solid[q] ? q : !lean && solid[q + 1] ? q + 1 : -1;
          if (from < 0) continue;
          if (own || !taken || !taken[from]) px[i] = dark; // fora da peça, a sombra que vem da vizinha é ela quem desenha
          break;
        }
      }
      if (skirt) skirt.paint(px, solid, cw, ch);
      if (taken) taken.forEach((q, i) => { if (q) px[i] = 0; });
      t.putImageData(img, 0, 0);
    }
    const out = spin ? { cv, w: cw, h: ch, turn } : { cv, w: cw, h: ch };
    sprites.set(key, out);
    return out;
  }
  // De onde vem a sombra de um pixel, para uma peça de altura up: [quantos à esquerda, quantos acima]. Num desenho que ainda vai girar
  // mais lean graus, a direção já conta esse giro
  const falls = new Map();
  function fallOf(up, lean) {
    const key = up + '|' + lean;
    if (falls.has(key)) return falls.get(key);
    const a = ((45 - lean) * Math.PI) / 180;
    const list = lean ? Array.from({ length: Math.round(up * Math.SQRT2 * 2) }, (_, i) => [Math.round(((i + 1) / 2) * Math.cos(a)), Math.round(((i + 1) / 2) * Math.sin(a))])
      : Array.from({ length: up }, (_, i) => [i + 1, i + 1]);
    falls.set(key, list.filter(([x, y], i) => (x || y) && (!i || x !== list[i - 1][0] || y !== list[i - 1][1])));
    return falls.get(key);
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
  window.VORTEX_MAPAS_ARTE = {
    SIDE, PAL, FLOORS, WALLS, DOORS, STATES, PIECES, GROUPS, isFloor, isWall, hash, tom, pack, canvas, paintOn, sprite, ring, addPieces, MOTION, ripple,
    brush: { K, SHADE, r, stamp, dots, inside, oval, line, bevel, slab, inset, disc, glow, stripes, slide, text, sun, frame, tom, hash }
  };
})();
