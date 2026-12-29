/* =====================================================================
   VORTEX | mapas-visao.js
   O que se enxerga de um ponto do mapa. Só contas: quem as usa é a névoa (mapas-nevoa.js) e as áreas (mapas-areas.js).

   Um campo é uma altura do mapa vista casa por casa: o que barra a visão, a luz e o passo. A visão e a luz andam nele em linha
   reta, de casa em casa, e por isso o custo não depende de quantas paredes o mapa tem.
   Conjunto de casas é um Uint8Array com uma posição para cada casa da caixa do campo. Guardado, vira o mesmo texto dos contornos
   das estruturas, "x,y,largura,altura;..." (M.areaFrom e M.areaOf).
   Índice: 1 Conjuntos de casas · 2 Campo · 3 Olhar · 4 Andar
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const { cellsOf } = M;
  const art = () => window.VORTEX_MAPAS_ARTE;

  /* ---------- 1. CONJUNTOS DE CASAS ---------- */
  const emptySet = (box) => new Uint8Array(box.w * box.h);
  const spotIn = (box, x, y) => (x >= box.x && y >= box.y && x < box.x + box.w && y < box.y + box.h ? (y - box.y) * box.w + x - box.x : -1);
  // Os retângulos de um texto, sem guardar nada: os da névoa são grandes e mudam a cada passo. dx e dy levam eles para outro ponto de partida
  const rectsIn = (text, dx, dy) => (text ? text.split(';').map((r) => { const [x, y, w, h] = r.split(',').map(Number); return [x + (dx || 0), y + (dy || 0), w, h]; }) : []);
  const textOf = (rects) => rects.map((r) => r.join(',')).join(';');
  // As casas marcadas de um conjunto, como texto
  const packSet = (set, box, dx, dy) => { const text = M.areaFrom((x, y) => set[(y - box.y) * box.w + x - box.x] === 1, box.x, box.y, box.x + box.w, box.y + box.h); return dx || dy ? textOf(rectsIn(text, dx, dy)) : text; };
  // Põe v (1 ou 0) nas casas de uma lista de retângulos [[x, y, w, h], ...]
  function fillSet(set, box, rects, v) {
    rects.forEach(([x, y, w, h]) => {
      const [x0, x1] = [Math.max(x, box.x), Math.min(x + w, box.x + box.w)];
      if (x1 <= x0) return;
      for (let j = Math.max(y, box.y); j < Math.min(y + h, box.y + box.h); j++) { const row = (j - box.y) * box.w - box.x; set.fill(v, row + x0, row + x1); }
    });
    return set;
  }
  // Dois textos de casas num só, sempre escrito do mesmo jeito: o que já estava dentro não muda nada
  const joinText = (a, b) => withRects(rectsIn(a).concat(rectsIn(b)), []);
  const cutText = (a, b) => withRects(rectsIn(a), rectsIn(b)); // o primeiro sem o que está no segundo
  function withRects(rects, out) {
    if (!rects.length) return '';
    const b = rects.reduce((q, [x, y, w, h]) => [Math.min(q[0], x), Math.min(q[1], y), Math.max(q[2], x + w), Math.max(q[3], y + h)], [Infinity, Infinity, -Infinity, -Infinity]);
    const box = { x: b[0], y: b[1], w: b[2] - b[0], h: b[3] - b[1] };
    return packSet(fillSet(fillSet(emptySet(box), box, rects, 1), box, out, 0), box);
  }
  // Soma um conjunto a outro da mesma caixa. Devolve se entrou alguma casa nova
  function addSet(into, set) {
    let more = false;
    for (let i = 0; i < into.length; i++) if (set[i] && !into[i]) { into[i] = 1; more = true; }
    return more;
  }

  /* ---------- 2. CAMPO ----------
     Em sight e light: 0 passa, STOP barra e qualquer outro número diz quantas casas ainda se enxerga depois de entrar ali.
     Em move: 1 barra o passo. fine guarda o que não enche a casa: parede traçada { seg }, peça alta { box } e parede que só deixa
     ver de um lado { way }. mark diz em que casas há algo assim. gloom são as casas de uma área de escuridão. */
  const STOP = 255;
  const LEAVES = 2; // folhagem: dá para ver duas casas adiante
  const SMOKE = 1;
  const FULL = { move: 1, sight: 1, light: 1, shot: 1 };
  const WAYS = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // para onde a vista passa numa parede de um lado só: direita, baixo, esquerda, cima
  const isOpen = (it) => it.state === 'open' || it.state === 'broken';
  // O que uma parede barra: as regras do material, com as que quem mestra trocou nela (rule: { move, sight, light, shot, sound, way, hp })
  function rulesOf(wall, rule) {
    const { block, leaves } = wall || { block: FULL };
    const code = (k) => (rule && rule[k] !== undefined ? (rule[k] === true ? STOP : rule[k] || 0) : block[k] ? (leaves ? LEAVES : STOP) : 0);
    return { sight: code('sight'), light: code('light'), move: rule && rule.move !== undefined ? (rule.move ? 1 : 0) : block.move ? 1 : 0, way: rule && rule.way };
  }
  function fieldOf(rows, items, box) {
    const { WALLS } = art();
    const { w, h } = box;
    const f = { box, w, h, sight: emptySet(box), light: emptySet(box), move: emptySet(box), mark: emptySet(box), fine: new Map(), gloom: null };
    const at = (x, y) => spotIn(box, x, y);
    const detail = (i, d) => { f.mark[i] = 1; if (f.fine.has(i)) f.fine.get(i).push(d); else f.fine.set(i, [d]); };
    const put = (i, r) => {
      f.sight[i] = r.sight; f.light[i] = r.light; f.move[i] = r.move;
      if (r.way === undefined || r.sight !== STOP) return;
      f.sight[i] = 0; // a casa em si deixa passar: quem barra é a direção
      detail(i, { way: WAYS[r.way], sight: STOP, light: 0 });
    };

    const own = new Map(); // casa: a regra própria da parede que está nela
    items.forEach((it) => { if (it.k === 'area' && it.t === 'wall') cellsOf(it).rects.forEach(([x, y, a, b]) => { for (let j = y; j < y + b; j++) for (let i = x; i < x + a; i++) own.set(at(i, j), it.rule); }); });
    const known = {};
    for (let y = 0; y < h; y++) {
      const line = rows[y + box.y];
      if (!line) continue;
      for (let x = 0; x < w; x++) {
        const c = line[x + box.x];
        if (!M.isWall(c)) continue;
        const i = y * w + x;
        const rule = own.size ? own.get(i) : undefined;
        const r = rule ? rulesOf(WALLS[c], rule) : known[c] || (known[c] = rulesOf(WALLS[c]));
        const alone = r.sight === STOP && !rule && [[1, 0], [0, 1], [-1, 0], [0, -1]].every(([a, b]) => !M.isWall(M.cellAt(rows, x + box.x + a, y + box.y + b)));
        if (!alone) { put(i, r); continue; }
        f.move[i] = r.move; // pilar: a sombra é mais fina do que a casa
        detail(i, { box: [x + 0.2, y + 0.2, x + 0.8, y + 0.8], sight: STOP, light: STOP });
      }
    }
    const boxed = (b, d) => {
      const one = Object.assign({ box: b }, d); // a mesma peça em todas as casas dela: assim, de cima, nenhuma atrapalha
      for (let y = Math.max(0, Math.floor(b[1] + 1e-6)); y < Math.min(h, b[3] - 1e-6); y++) for (let x = Math.max(0, Math.floor(b[0] + 1e-6)); x < Math.min(w, b[2] - 1e-6); x++) detail(y * w + x, one);
    };
    items.forEach((it) => {
      if (it.k === 'door') {
        const shut = M.looksWall(it, false) || !isOpen(it);
        const d = M.defOf(it);
        M.doorCells(it).forEach(([x, y]) => {
          const i = at(x, y);
          if (i < 0) return;
          f.fine.delete(i); f.mark[i] = 0;
          put(i, !shut ? { sight: 0, light: 0, move: 0 } : rulesOf({ block: M.looksWall(it, false) ? FULL : (d && d.block) || FULL }, it.rule));
        });
      } else if (it.k === 'wall') {
        const r = rulesOf(WALLS[it.mat], it.rule);
        if (r.sight || r.light || r.move) for (let i = 0; i + 3 < it.pts.length; i += 2) trace(it.x + it.pts[i] - box.x, it.y + it.pts[i + 1] - box.y, it.x + it.pts[i + 2] - box.x, it.y + it.pts[i + 3] - box.y, r);
      } else if (it.k === 'area') {
        if (it.t === 'smoke') cellsOf(it).rects.forEach(([x, y, a, b]) => { for (let j = y; j < y + b; j++) for (let k = x; k < x + a; k++) { const i = at(k, j); if (i >= 0 && f.sight[i] !== STOP) f.sight[i] = SMOKE; } });
        if (it.t === 'dark') f.gloom = fillSet(f.gloom || emptySet(box), box, cellsOf(it).rects, 1);
      } else if ((M.defOf(it) || {}).tall) { const b = M.boundsOf(it); boxed([b.x - box.x, b.y - box.y, b.x + b.w - box.x, b.y + b.h - box.y], { sight: STOP, light: STOP }); }
    });
    // Uma parede traçada, em todas as casas por onde ela passa (as duas, quando corre na divisa delas)
    function trace(x0, y0, x1, y1, r) {
      const d = { seg: [x0, y0, x1, y1], sight: r.sight, light: r.light, move: r.move, way: r.way };
      const [a, b] = x0 <= x1 ? [[x0, y0], [x1, y1]] : [[x1, y1], [x0, y0]];
      const slope = b[0] - a[0] > 1e-9 ? (b[1] - a[1]) / (b[0] - a[0]) : 0;
      const seen = new Set();
      for (let x = Math.floor(a[0] - 1e-6); x <= Math.floor(b[0] + 1e-6); x++) {
        const from = slope ? a[1] + (Math.max(a[0], x) - a[0]) * slope : a[1];
        const to = slope ? a[1] + (Math.min(b[0], x + 1) - a[0]) * slope : b[1];
        for (let y = Math.floor(Math.min(from, to) - 1e-6); y <= Math.floor(Math.max(from, to) + 1e-6); y++) if (x >= 0 && y >= 0 && x < w && y < h && !seen.has(y * w + x)) { seen.add(y * w + x); detail(y * w + x, d); }
      }
    }
    return f;
  }

  /* ---------- 3. OLHAR ---------- */
  // Onde a linha que sai de px, py encontra a parede [a, b, c, d]: a distância, ou -1. side diz de que lado ela veio
  function cross(px, py, dx, dy, [a, b, c, d]) {
    const [ex, ey] = [c - a, d - b];
    const den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-12) return -1;
    const u = ((a - px) * dy - (b - py) * dx) / den;
    return u >= -1e-6 && u <= 1 + 1e-6 ? ((a - px) * ey - (b - py) * ex) / den : -1;
  }
  // Por onde a linha sai da caixa [a, b, c, d], ou -1 se não passa por dentro dela
  function leave(px, py, dx, dy, [a, b, c, d]) {
    let [near, far] = [-Infinity, Infinity];
    for (const [p, q, lo, hi] of [[px, dx, a, c], [py, dy, b, d]]) {
      const [m, n] = [(lo - p) / q, (hi - p) / q];
      near = Math.max(near, Math.min(m, n));
      far = Math.min(far, Math.max(m, n));
    }
    return far > near + 1e-6 && far > 1e-6 ? far : -1;
  }
  /* Marca em out as casas que se alcança em linha reta de um ponto. kind: 'sight' ou 'light'.
     o: { far: alcance em casas, turn e span: para onde e com que abertura, em radianos; sem eles, em volta toda } */
  function cast(f, kind, x, y, o, out) {
    const { w, h, mark, fine } = f;
    const code = f[kind];
    const [px, py] = [x - f.box.x, y - f.box.y];
    const [c0, r0] = [Math.floor(px), Math.floor(py)];
    if (c0 < 0 || r0 < 0 || c0 >= w || r0 >= h) return out;
    const start = r0 * w + c0;
    let limit = Math.min(o.far || Infinity, Math.hypot(Math.max(px, w - px), Math.max(py, h - py)));
    if (code[start] && code[start] !== STOP) limit = Math.min(limit, code[start] - 0.01); // de dentro da fumaça se vê pouco
    out[start] = 1;
    const [e, under] = [M.TOUCH, new Set()]; // em cima de uma peça alta, ou bem na beirada dela, ela não atrapalha
    const on = (d) => d.box && px > d.box[0] - e && px < d.box[2] + e && py > d.box[1] - e && py < d.box[3] + e;
    [py - e, py + e].forEach((b) => [px - e, px + e].forEach((a) => { const i = Math.floor(b) * w + Math.floor(a); if (mark[i]) fine.get(i).filter(on).forEach((d) => under.add(d)); }));
    const span = o.span && o.span < 6.28 ? o.span : Math.PI * 2;
    const from = span < 6.28 ? o.turn - span / 2 : 0.0007;
    const n = Math.max(24, Math.ceil(span * limit * 2)); // duas linhas por casa na distância mais longa
    for (let k = 0; k < n; k++) {
      const q = from + ((k + 0.5) * span) / n;
      const [dx, dy] = [Math.cos(q), Math.sin(q)];
      const [sx, sy] = [dx < 0 ? -1 : 1, dy < 0 ? -1 : 1];
      const [ix, iy] = [Math.abs(1 / dx), Math.abs(1 / dy)];
      let tx = (dx < 0 ? px - c0 : c0 + 1 - px) * ix;
      let ty = (dy < 0 ? py - r0 : r0 + 1 - py) * iy;
      let [cx, cy, i, t, far] = [c0, r0, start, 0, limit];
      for (;;) {
        if (mark[i]) {
          const end = Math.min(tx, ty) + 1e-6; // onde a linha sai desta casa
          for (const d of fine.get(i)) {
            const c = d[kind];
            if (!c || under.has(d)) continue;
            if (d.way && !d.seg) { if (i !== start && dx * d.way[0] + dy * d.way[1] < 0.02) far = Math.min(far, t); continue; }
            const hit = d.seg ? cross(px, py, dx, dy, d.seg) : leave(px, py, dx, dy, d.box);
            if (hit <= 1e-6 || (d.seg && hit > end)) continue;
            if (d.seg && d.way && d.way * (dx * (d.seg[3] - d.seg[1]) - dy * (d.seg[2] - d.seg[0])) > 0) continue;
            far = Math.min(far, c === STOP ? hit : hit + c);
          }
        }
        if (tx < ty) { t = tx; tx += ix; cx += sx; i += sx; if (cx < 0 || cx >= w) break; } else { t = ty; ty += iy; cy += sy; i += sy * w; if (cy < 0 || cy >= h) break; }
        if (t > far - 1e-6 || code[i] === STOP) break;
        out[i] = 1;
        if (code[i]) far = Math.min(far, t + code[i] - 0.01);
      }
    }
    return out;
  }
  /* As casas com luz, ou null quando está tudo claro. day: há luz do dia. lamps: [{ x, y, r, turn, span, dark }], onde dark é uma
     fonte que apaga em vez de acender */
  function lightOf(f, day, lamps) {
    const gloom = lamps.filter((l) => l.dark);
    if (day && !f.gloom && !gloom.length) return null;
    const lit = emptySet(f.box);
    if (day) for (let i = 0; i < lit.length; i++) lit[i] = f.gloom && f.gloom[i] ? 0 : 1;
    const reach = (l, out) => cast(f, 'light', l.x, l.y, { far: l.r * 0.92 - 0.3, turn: l.turn, span: l.span }, out); // na beirada a luz já não clareia nada, e raspar numa casa não conta
    lamps.forEach((l) => { if (!l.dark && (!day || f.gloom)) reach(l, lit); });
    gloom.forEach((l) => { const out = reach(l, emptySet(f.box)); for (let i = 0; i < lit.length; i++) if (out[i]) lit[i] = 0; });
    return lit;
  }
  /* Soma em out o que um olho vê: { x, y, size, near: quantas casas enxerga no escuro, turn, span }. A parede aparece quando está
     ao lado de um chão que se vê: assim ela não falha de longe nem conta que há luz do outro lado */
  function see(f, eye, lit, out) {
    const { w, h, sight } = f;
    const line = cast(f, 'sight', eye.x, eye.y, { turn: eye.turn, span: eye.span }, emptySet(f.box));
    const [px, py] = [eye.x - f.box.x, eye.y - f.box.y];
    const near = eye.near + (eye.size || 1) * 0.7 - 0.2;
    const close = (x, y) => Math.hypot(x + 0.5 - px, y + 0.5 - py) <= near;
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
      if (!line[i]) continue;
      const clear = !lit || lit[i] === 1;
      if (!clear && !close(x, y)) continue;
      out[i] = 1;
      for (let b = Math.max(0, y - 1); b <= Math.min(h - 1, y + 1); b++) for (let a = Math.max(0, x - 1); a <= Math.min(w - 1, x + 1); a++) {
        const j = b * w + a;
        if (sight[j] === STOP && !out[j] && (clear || close(a, b))) out[j] = 1;
      }
    }
    return out;
  }
  // Se alguma casa de uma peça vale pelo menos min num conjunto. Um boneco do tamanho da casa só conta a dele, mesmo um pouco fora do meio
  function shows(set, box, it, min) {
    const b = M.boundsOf(it);
    const [mx, my] = [Math.min(0.3, b.w / 3), Math.min(0.3, b.h / 3)];
    for (let y = Math.floor(b.y + my); y < b.y + b.h - my; y++) for (let x = Math.floor(b.x + mx); x < b.x + b.w - mx; x++) { const i = spotIn(box, x, y); if (i >= 0 && set[i] >= min) return true; }
    return false;
  }

  /* ---------- 4. ANDAR ----------
     Se dá para passar da casa i para a vizinha j: nenhuma parede ali, nem traçada entre o meio das duas, nem quina cortada */
  function steps(f, i, j) {
    const { w, move, mark, fine } = f;
    const [x, y] = [(i % w) + 0.5, Math.floor(i / w) + 0.5];
    const [dx, dy] = [(j % w) + 0.5 - x, Math.floor(j / w) + 0.5 - y];
    if (move[j] || (dx && dy && (move[i + dx] || move[i + dy * w]))) return false;
    return ![i, j].some((k) => mark[k] && fine.get(k).some((d) => { if (!d.seg || !d.move) return false; const t = cross(x, y, dx, dy, d.seg); return t > 1e-6 && t < 1; }));
  }
  // Se uma parede traçada, seja qual for, passa entre o meio de duas casas vizinhas
  function fenced(f, i, j) {
    const { w, mark, fine } = f;
    const [x, y] = [(i % w) + 0.5, Math.floor(i / w) + 0.5];
    const [dx, dy] = [(j % w) + 0.5 - x, Math.floor(j / w) + 0.5 - y];
    return [i, j].some((k) => mark[k] && fine.get(k).some((d) => { const t = d.seg ? cross(x, y, dx, dy, d.seg) : -1; return t > 1e-6 && t < 1; }));
  }
  // O caminho mais curto de um ponto a outro: [[x, y], ...], com as casas das duas pontas, ou null. only(i): as casas em que se pode pisar
  function walk(f, from, to, only) {
    const { w, h, box } = f;
    const [a, b] = [from, to].map((p) => spotIn(box, Math.floor(p.x), Math.floor(p.y)));
    if (a < 0 || b < 0) return null;
    const back = new Int32Array(w * h).fill(-1);
    let edge = [a];
    back[a] = a;
    while (edge.length && back[b] < 0) {
      const next = [];
      for (const i of edge) {
        const [x, y] = [i % w, Math.floor(i / w)];
        for (const [dx, dy] of AROUND) {
          if (x + dx < 0 || y + dy < 0 || x + dx >= w || y + dy >= h) continue;
          const j = i + dy * w + dx;
          if (back[j] >= 0 || (only && !only(j)) || !steps(f, i, j)) continue;
          back[j] = i;
          next.push(j);
        }
      }
      edge = next;
    }
    if (back[b] < 0) return null;
    const path = [];
    for (let i = b; ; i = back[i]) { path.unshift([(i % w) + box.x, Math.floor(i / w) + box.y]); if (i === a) return path; }
  }
  const AROUND = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]];

  window.VORTEX_MAPAS_VISAO = { STOP, LEAVES, SMOKE, WAYS, emptySet, spotIn, rectsIn, textOf, packSet, fillSet, addSet, joinText, cutText, isOpen, rulesOf, fieldOf, cast, lightOf, see, shows, steps, fenced, walk };
})();
