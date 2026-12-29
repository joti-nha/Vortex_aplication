/* =====================================================================
   VORTEX | mapas-visao.js
   O que se enxerga de um ponto do mapa. Só contas: quem as usa é a névoa (mapas-nevoa.js) e as áreas (mapas-areas.js).

   Um campo é uma altura do mapa vista casa por casa: o que barra a visão, a luz e o passo. A visão e a luz andam nele em linha
   reta, de casa em casa, e por isso o custo não depende de quantas paredes o mapa tem.
   Conjunto de casas é um Uint8Array com uma posição para cada casa da caixa do campo. Guardado, vira o mesmo texto dos contornos
   das estruturas, "x,y,largura,altura;..." (M.areaFrom e M.areaOf).
   Índice: 1 Conjuntos de casas · 2 Campo · 3 Olhar · 4 Olhar com alturas · 5 Andar · 6 Ouvir · 7 Atirar
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const A = window.VORTEX_MAPAS_ALTURA;
  const { cellsOf } = M;
  const { EYE, BODY } = A;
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
  // Soma um conjunto a outro da mesma caixa: em cada casa fica o maior dos dois. Devolve se alguma mudou
  function addSet(into, set) {
    let more = false;
    for (let i = 0; i < into.length; i++) if (set[i] > into[i]) { into[i] = set[i]; more = true; }
    return more;
  }

  /* ---------- 2. CAMPO ----------
     Em sight e light: 0 passa, STOP barra e qualquer outro número diz quantas casas ainda se enxerga depois de entrar ali.
     Em move: 1 barra o passo. Em sound: 0 passa, MUFFLE abafa e STOP barra. Em shot, quanto protege de um tiro: 0 nada, 1 parcial, 2 meia e 3
     completa; crests tem o topo de quem protege só até uma altura, e cloud, as casas com fumaça. fine guarda o que não enche a casa: parede traçada { seg }, peça
     alta { box } e parede que só deixa ver de um lado { way }. mark diz em que casas há algo assim. gloom são as casas de uma área de escuridão.
     Alturas, em metros a contar do chão do andar (land, de A.landOf): ground é o de cada casa, tall vai do chão ao teto, tops tem a base e o topo
     do que não vai do chão ao teto, [base ou null, topo], e uneven diz se algo disso muda a vista. */
  const STOP = 255;
  const MUFFLE = 1;
  const LEAVES = 2; // folhagem: dá para ver duas casas adiante
  const SMOKE = 1;
  const FULL = { move: 1, sight: 1, light: 1, shot: 1 };
  const WAYS = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // para onde a vista passa numa parede de um lado só: direita, baixo, esquerda, cima
  const isOpen = (it) => it.state === 'open' || it.state === 'broken';
  // O que uma parede barra: as regras do material, com as que quem mestra trocou nela (rule: { move, sight, light, shot, sound, way, low, high, hp })
  const soundOf = (rule, block) => (rule.sound !== undefined ? rule.sound : (rule.shot === undefined ? block.shot === 1 : rule.shot === true) ? MUFFLE : 0); // sem dizer outra coisa, abafa quem é maciça
  const [THIN, HALF, WHOLE] = [1, 2, 3];
  const gradeOf = (v) => (v === 'cover' ? HALF : v === 'thin' ? THIN : v ? WHOLE : 0);
  const shotOf = (rule, block) => gradeOf(!rule || rule.shot === undefined ? block.shot : rule.shot === 'cover' && ['fence', 'woods'].includes(rule.kind) ? 'thin' : rule.shot); // grade e mata protegem menos do que uma mureta
  function rulesOf(wall, rule) {
    const { block, leaves } = wall || { block: FULL };
    const code = (k) => (rule && rule[k] !== undefined ? (rule[k] === true ? STOP : rule[k] || 0) : block[k] ? (leaves ? LEAVES : STOP) : 0);
    const { way, low, high } = rule || {};
    return { sight: code('sight'), light: rule && rule.light === undefined && A.lets(rule) ? 0 : code('light'), move: rule && rule.move !== undefined ? (rule.move ? 1 : 0) : block.move ? 1 : 0, way, low, high, sound: soundOf(rule || {}, block), shot: shotOf(rule, block), crest: rule && rule.kind ? (rule.kind === 'half' ? 1 : undefined) : wall && wall.high };
  }
  function fieldOf(rows, items, box, land) {
    const { WALLS } = art();
    const { w, h } = box;
    const { ground, tall } = land || { ground: null, tall: A.STOREY };
    const f = { box, w, h, sight: emptySet(box), light: emptySet(box), move: emptySet(box), sound: emptySet(box), shot: emptySet(box), crests: new Map(), cloud: null, mark: emptySet(box), fine: new Map(), gloom: null, ground, tall, tops: new Map(), uneven: Boolean(ground), peak: ground ? ground.reduce((a, b) => Math.max(a, b), 0) : 0 };
    const at = (x, y) => spotIn(box, x, y);
    const detail = (i, d) => { f.mark[i] = 1; if (f.fine.has(i)) f.fine.get(i).push(d); else f.fine.set(i, [d]); };
    const soil = (i) => (ground && i >= 0 ? ground[i] : 0);
    const spanOf = (i, r) => [r.low > 0 ? soil(i) + r.low : null, soil(i) + (r.high === undefined ? tall : r.high)];
    const measured = (r) => Boolean(r.low) || r.high !== undefined;
    const put = (i, r) => {
      f.sight[i] = r.sight; f.light[i] = r.light; f.move[i] = r.move; f.sound[i] = r.sound; f.shot[i] = r.shot;
      if (measured(r)) { f.tops.set(i, spanOf(i, r)); f.uneven = true; } else if (r.crest) f.crests.set(i, soil(i) + r.crest);
      if (r.way === undefined || r.sight !== STOP) return;
      f.sight[i] = 0; // a casa em si deixa passar: quem barra é a direção
      detail(i, { way: WAYS[r.way], sight: STOP, light: 0, span: spanOf(i, r) });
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
        detail(i, { box: [x + 0.2, y + 0.2, x + 0.8, y + 0.8], sight: STOP, light: STOP, shot: r.shot, span: spanOf(i, {}) });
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
          f.fine.delete(i); f.mark[i] = 0; f.tops.delete(i); f.crests.delete(i);
          put(i, !shut ? { sight: 0, light: 0, move: 0, sound: 0, shot: d && d.see ? HALF : 0 } : rulesOf({ block: M.looksWall(it, false) ? FULL : (d && d.block) || FULL }, it.rule));
        });
      } else if (it.k === 'wall') {
        const r = rulesOf(WALLS[it.mat], it.rule);
        if (r.sight || r.light || r.move || r.sound || r.shot) for (let i = 0; i + 3 < it.pts.length; i += 2) trace(it.x + it.pts[i] - box.x, it.y + it.pts[i + 1] - box.y, it.x + it.pts[i + 2] - box.x, it.y + it.pts[i + 3] - box.y, r);
      } else if (it.k === 'area') {
        if (it.t === 'smoke') cellsOf(it).rects.forEach(([x, y, a, b]) => { for (let j = y; j < y + b; j++) for (let k = x; k < x + a; k++) { const i = at(k, j); if (i < 0 || f.sight[i] === STOP) continue; f.sight[i] = SMOKE; (f.cloud = f.cloud || emptySet(box))[i] = 1; if (measured(it)) { f.tops.set(i, spanOf(i, it)); f.uneven = true; } } });
        if (it.t === 'dark') f.gloom = fillSet(f.gloom || emptySet(box), box, cellsOf(it).rects, 1);
      } else if (it.k === 'obj' && A.isTall(it)) { const b = M.boundsOf(it); boxed([b.x - box.x, b.y - box.y, b.x + b.w - box.x, b.y + b.h - box.y], { sight: STOP, light: STOP, span: spanOf(at(Math.floor(it.x), Math.floor(it.y)), { high: A.highOf(it) }) }); }
    });
    // Uma parede traçada, em todas as casas por onde ela passa (as duas, quando corre na divisa delas)
    function trace(x0, y0, x1, y1, r) {
      const d = { seg: [x0, y0, x1, y1], sight: r.sight, light: r.light, move: r.move, sound: r.sound, shot: r.shot, crest: r.crest, way: r.way, span: spanOf(at(Math.floor((x0 + x1) / 2) + box.x, Math.floor((y0 + y1) / 2) + box.y), r) };
      if (measured(r)) f.uneven = true;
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
  /* A luz de cada casa: 0 nenhuma, LIT dá para ver com nitidez e DIM só um vulto; ou null, quando está tudo claro. day: { ambient: a luz geral,
     de 0 a 1, clear: quanta luz é preciso para ver com nitidez, shade: as casas aonde o dia não chega }. lamps: [{ x, y, r, p: força, core: até
     onde ela é toda clara, turn, span, dark }], onde dark é uma fonte que apaga em vez de acender. A luz de várias se soma, como no desenho */
  const [LIT, DIM] = [1, 2];
  function lightOf(f, { ambient, clear, shade }, lamps) {
    const gloom = lamps.filter((l) => l.dark);
    const bright = ambient > 0.001 && ambient >= clear;
    if (bright && !f.gloom && !gloom.length && !shade) return null;
    const { w, h, box } = f;
    const sum = new Float32Array(w * h).fill(ambient > 0.001 ? ambient : 0);
    for (let i = 0; i < sum.length; i++) if ((f.gloom && f.gloom[i]) || (shade && shade[i])) sum[i] = 0;
    const each = (l, fn) => { // na beirada a luz já não clareia nada, e raspar numa casa não conta
      const out = cast(f, 'light', l.x, l.y, { far: l.r * 0.92 - 0.3, turn: l.turn, span: l.span }, emptySet(box));
      const [px, py] = [l.x - box.x, l.y - box.y];
      for (let y = Math.max(0, Math.floor(py - l.r)); y < Math.min(h, py + l.r); y++) for (let x = Math.max(0, Math.floor(px - l.r)); x < Math.min(w, px + l.r); x++) if (out[y * w + x]) fn(y * w + x, Math.hypot(x + 0.5 - px, y + 0.5 - py) / l.r);
    };
    if (!bright || f.gloom || shade) lamps.forEach((l) => { if (!l.dark) each(l, (i, q) => { sum[i] += Math.max(0.01, M.brightAt(q, l.core ? l.core / l.r : 0) * (l.p || 1)); }); });
    gloom.forEach((l) => each(l, (i) => { sum[i] = 0; }));
    const lit = emptySet(box);
    for (let i = 0; i < lit.length; i++) if (sum[i] > 0.001) lit[i] = sum[i] >= clear - 1e-6 ? LIT : DIM;
    return lit;
  }
  /* Soma em out o que um olho vê: { x, y, z: quanto os pés estão acima do chão do andar, size, near: quantas casas enxerga no escuro, turn, span }.
     Em cada casa fica CLEAR, com nitidez, ou HAZY, só um vulto. A parede aparece quando está ao lado de um chão que se vê: assim ela não falha de
     longe nem conta que há luz do outro lado */
  const [HAZY, CLEAR] = [1, 2];
  function see(f, eye, lit, out) {
    const { w, h, sight } = f;
    const o = { turn: eye.turn, span: eye.span };
    const line = lofty(f, eye) ? gaze(f, eye, o, emptySet(f.box)) : cast(f, 'sight', eye.x, eye.y, o, emptySet(f.box));
    const [px, py] = [eye.x - f.box.x, eye.y - f.box.y];
    const near = eye.near + (eye.size || 1) * 0.7 - 0.2;
    const close = (x, y) => Math.hypot(x + 0.5 - px, y + 0.5 - py) <= near;
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
      if (!line[i]) continue;
      const light = !lit || lit[i] === LIT ? CLEAR : lit[i] === DIM ? HAZY : 0;
      const got = close(x, y) ? CLEAR : light;
      if (!got) continue;
      if (out[i] < got) out[i] = got;
      for (let b = Math.max(0, y - 1); b <= Math.min(h - 1, y + 1); b++) for (let a = Math.max(0, x - 1); a <= Math.min(w - 1, x + 1); a++) {
        const j = b * w + a;
        if (sight[j] !== STOP) continue;
        const much = close(a, b) ? CLEAR : light;
        if (out[j] < much) out[j] = much;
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

  /* ---------- 4. OLHAR COM ALTURAS ----------
     De um lugar alto se vê por cima do que é baixo. Em cada linha que sai do olho, o que importa é a inclinação: quem está mais longe só aparece
     se a linha até ele passa por cima de tudo o que ficou no caminho. As distâncias são em casas e as alturas em metros, e tanto faz: todas as
     inclinações usam as mesmas medidas, e só se compara uma com a outra */
  const lofty = (f, eye) => f.uneven || (eye.z || 0) > 0.01; // sem alturas, vale a conta de sempre, que é mais rápida
  const brimOf = (f, i) => { // o topo de uma parede do chão ao teto: conta do chão mais alto em volta, para ninguém ver por cima da que está encostada num palco
    if (!f.ground) return f.tall;
    let top = f.ground[i];
    [-f.w - 1, -f.w, -f.w + 1, -1, 1, f.w - 1, f.w, f.w + 1].forEach((d) => { if (f.ground[i + d] > top) top = f.ground[i + d]; });
    return top + f.tall;
  };
  const spanAt = (f, i) => f.tops.get(i) || [null, brimOf(f, i)];
  /* O mesmo que cast, para um olho com altura. aim: em vez de marcar casas, diz se ele vê o ponto { x, y, z }, com z nos pés de quem está ali */
  function gaze(f, eye, o, out, aim) {
    const { w, h, sight, mark, fine, ground } = f;
    const z = (eye.z || 0) + EYE;
    const [px, py] = [eye.x - f.box.x, eye.y - f.box.y];
    const [c0, r0] = [Math.floor(px), Math.floor(py)];
    if (c0 < 0 || r0 < 0 || c0 >= w || r0 >= h) return aim ? false : out;
    const start = r0 * w + c0;
    let limit = aim ? Math.max(0.01, Math.hypot(aim.x - eye.x, aim.y - eye.y)) : Math.hypot(Math.max(px, w - px), Math.max(py, h - py));
    const reach = limit;
    if (sight[start] && sight[start] !== STOP) { const [low, top] = spanAt(f, start); if (z < top && (low === null || z > low)) limit = Math.min(limit, sight[start] - 0.01); }
    if (aim && limit < reach) return false;
    if (out) out[start] = 1;
    const [e, under] = [M.TOUCH, new Set()];
    const on = (d) => d.box && px > d.box[0] - e && px < d.box[2] + e && py > d.box[1] - e && py < d.box[3] + e;
    [py - e, py + e].forEach((b) => [px - e, px + e].forEach((a) => { const i = Math.floor(b) * w + Math.floor(a); if (mark[i]) fine.get(i).filter(on).forEach((d) => under.add(d)); }));
    const peak = f.peak + BODY - z; // até onde o chão mais alto do mapa ainda pode aparecer
    let hidden = 0; // a inclinação até onde a linha da vez já está tapada
    let gaps = []; // os pedaços tapados por algo que não chega ao chão, [de, até]
    let late = []; // o que só tapa a partir de uma distância, [distância, de ou null, até]
    const shut = (at, a, b, [low, top]) => { const near = Math.max(a, 1e-6); const q = [at, low === null ? null : (low - z) / (low > z ? b : near), (top - z) / (top > z ? near : b)]; if (at > a) late.push(q); else close(q); };
    const close = ([, low, top]) => { if (low === null) hidden = Math.max(hidden, top); else gaps.push([low, top]); };
    const free = (s) => s > hidden - 1e-9 && !gaps.some(([a, b]) => s > a && s < b);
    const settle = (t) => { if (late.length) late = late.filter((q) => { if (t <= q[0] - 1e-6) return true; close(q); return false; }); };
    const span = o.span && o.span < 6.28 ? o.span : Math.PI * 2;
    const from = span < 6.28 ? o.turn - span / 2 : 0.0007;
    const n = aim ? 1 : Math.max(24, Math.ceil(span * limit * 2));
    for (let k = 0; k < n; k++) {
      const q = aim ? Math.atan2(aim.y - eye.y, aim.x - eye.x) : from + ((k + 0.5) * span) / n;
      const [dx, dy] = [Math.cos(q) || 1e-12, Math.sin(q) || 1e-12];
      const [sx, sy] = [dx < 0 ? -1 : 1, dy < 0 ? -1 : 1];
      const [ix, iy] = [Math.abs(1 / dx), Math.abs(1 / dy)];
      let tx = (dx < 0 ? px - c0 : c0 + 1 - px) * ix;
      let ty = (dy < 0 ? py - r0 : r0 + 1 - py) * iy;
      let [cx, cy, i, t] = [c0, r0, start, 0];
      [hidden, gaps, late] = [-Infinity, [], []];
      for (;;) {
        const end = Math.min(tx, ty);
        if (mark[i]) for (const d of fine.get(i)) {
          const c = d.sight;
          if (!c || under.has(d)) continue;
          if (d.way && !d.seg) { if (i !== start && dx * d.way[0] + dy * d.way[1] < 0.02) shut(t, t, end, d.span); continue; }
          const hit = d.seg ? cross(px, py, dx, dy, d.seg) : leave(px, py, dx, dy, d.box);
          if (hit <= 1e-6 || (d.seg && hit > end + 1e-6)) continue;
          if (d.seg && d.way && d.way * (dx * (d.seg[3] - d.seg[1]) - dy * (d.seg[2] - d.seg[0])) > 0) continue;
          late.push([c === STOP ? hit : hit + c, d.span[0] === null ? null : (d.span[0] - z) / hit, (d.span[1] - z) / hit]);
        }
        if (ground && !(aim && end > limit)) hidden = Math.max(hidden, ground[i] > z ? (ground[i] - z) / Math.max(t, 1e-6) : (ground[i] - z) / end); // a beirada do chão mais alto tapa o pé dele
        if (tx < ty) { t = tx; tx += ix; cx += sx; i += sx; if (cx < 0 || cx >= w) break; } else { t = ty; ty += iy; cy += sy; i += sy * w; if (cy < 0 || cy >= h) break; }
        if (t > limit - 1e-6) break;
        settle(t);
        const [c, out2] = [sight[i], Math.min(tx, ty)];
        if (c === STOP) { if (!(aim && out2 > limit)) shut(t, t, out2, spanAt(f, i)); } else {
          if (out && !out[i]) { const s = (ground ? ground[i] : 0) + BODY - z; if (free(s / (s > 0 ? t : out2)) || (gaps.length && free(s / (s > 0 ? out2 : t)))) out[i] = 1; }
          if (c) shut(t + c - 0.01, t, out2, spanAt(f, i));
        }
        if (!aim && (peak > 0 ? hidden >= peak / t : hidden >= 0)) break;
      }
      if (aim) { settle(limit); return free((aim.z + BODY - z) / limit); }
    }
    return out;
  }
  const inCone = (eye, p) => !eye.span || Math.hypot(p.x - eye.x, p.y - eye.y) < 0.5 || Math.abs(Math.atan2(Math.sin(Math.atan2(p.y - eye.y, p.x - eye.x) - eye.turn), Math.cos(Math.atan2(p.y - eye.y, p.x - eye.x) - eye.turn))) <= eye.span / 2;
  // Se um olho vê, na mesma altura do mapa, quem está com os pés em { x, y, z }
  const clearTo = (f, eye, p) => inCone(eye, p) && gaze(f, eye, {}, null, p);
  /* O mesmo de uma altura do mapa para outra. levels: as que ficam no caminho, da mais baixa à mais alta, [{ f, base, floor(i): há chão deste
     andar na casa i }]. eye e p com z em metros a contar do Térreo. A linha não passa por parede nem pelo chão de um andar */
  function between(levels, eye, p) {
    if (!inCone(eye, p)) return false;
    const { box, w, h } = levels[0].f;
    const far = Math.max(1e-6, Math.hypot(p.x - eye.x, p.y - eye.y));
    const [px, py] = [eye.x - box.x, eye.y - box.y];
    const [dx, dy] = [(p.x - eye.x) / far || 1e-12, (p.y - eye.y) / far || 1e-12];
    const [ix, iy] = [Math.abs(1 / dx), Math.abs(1 / dy)];
    let [cx, cy] = [Math.floor(px), Math.floor(py)];
    let tx = (dx < 0 ? px - cx : cx + 1 - px) * ix;
    let ty = (dy < 0 ? py - cy : cy + 1 - py) * iy;
    const [from, to] = [eye.z + EYE, p.z + BODY];
    const at = (t) => from + ((to - from) * Math.min(t, far)) / far;
    for (let t = 0; t < far;) {
      if (cx < 0 || cy < 0 || cx >= w || cy >= h) return true;
      const i = cy * w + cx;
      const end = Math.min(tx, ty, far);
      const [a, b] = [at(t), at(end)];
      for (const { f, base, floor } of levels) {
        if (Math.min(a, b) < base && Math.max(a, b) >= base && floor(i)) return false;
        const inside = (v, [low, top]) => v - base < top && (low === null ? v >= base : v - base > low);
        if (t > 0 && end < far && f.sight[i] === STOP && inside((a + b) / 2, spanAt(f, i))) return false;
        if (f.mark[i] && fineAt(f, i, px, py, dx, dy, end, far).some(([hit, d]) => inside(at(hit), d.span))) return false;
      }
      if (tx < ty) { t = tx; tx += ix; cx += dx < 0 ? -1 : 1; } else { t = ty; ty += iy; cy += dy < 0 ? -1 : 1; }
    }
    return true;
  }
  // As paredes traçadas e as peças altas que uma linha atravessa numa casa: [[distância, qual], ...]
  const fineAt = (f, i, px, py, dx, dy, end, far) => f.fine.get(i).filter((d) => d.sight === STOP && !d.way).map((d) => [d.seg ? cross(px, py, dx, dy, d.seg) : leave(px, py, dx, dy, d.box), d]).filter(([hit, d]) => hit > 1e-6 && hit < far - 1e-6 && (!d.seg || hit <= end + 1e-6));

  /* ---------- 5. ANDAR ----------
     Se dá para passar da casa i para a vizinha j: nenhuma parede ali, nem traçada entre o meio das duas, nem quina cortada.
     climb: { from: a altura em que se pisa em cada casa, com as peças, to: a do chão dela, max: quantos metros ele sobe de uma para a outra,
     z: a altura em que ele voa, ou null }. Descer sempre dá. Quem voa passa por cima do que é mais baixo do que ele */
  function steps(f, i, j, climb) {
    const { w, move, mark, fine } = f;
    const [x, y] = [(i % w) + 0.5, Math.floor(i / w) + 0.5];
    const [dx, dy] = [(j % w) + 0.5 - x, Math.floor(j / w) + 0.5 - y];
    const flies = climb && climb.z !== null;
    const bars = (k) => move[k] && !(flies && climb.z >= spanAt(f, k)[1]);
    if (bars(j) || (dx && dy && (bars(i + dx) || bars(i + dy * w)))) return false;
    if (climb && climb.to[j] - (flies ? climb.z : climb.from[i]) > (flies ? 0 : climb.max) + 0.01) return false;
    return ![i, j].some((k) => mark[k] && fine.get(k).some((d) => { if (!d.seg || !d.move || (flies && climb.z >= d.span[1])) return false; const t = cross(x, y, dx, dy, d.seg); return t > 1e-6 && t < 1; }));
  }
  // Se uma parede traçada passa entre o meio de duas casas vizinhas. only(d): qual serve; sem ele, qualquer uma
  function fenced(f, i, j, only) {
    const { w, mark, fine } = f;
    const [x, y] = [(i % w) + 0.5, Math.floor(i / w) + 0.5];
    const [dx, dy] = [(j % w) + 0.5 - x, Math.floor(j / w) + 0.5 - y];
    return [i, j].some((k) => mark[k] && fine.get(k).some((d) => { const t = d.seg && (!only || only(d)) ? cross(x, y, dx, dy, d.seg) : -1; return t > 1e-6 && t < 1; }));
  }
  // O caminho mais curto de um ponto a outro: [[x, y], ...], com as casas das duas pontas, ou null. only(i): as casas em que se pode pisar; climb: veja steps
  function walk(f, from, to, only, climb) {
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
          if (back[j] >= 0 || (only && !only(j)) || !steps(f, i, j, climb)) continue;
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

  /* ---------- 6. OUVIR ----------
     Até onde um barulho chega: quanto alcance ainda resta em cada casa, em casas (Float32Array, 0 onde não se ouve). Ele dá a volta pelas portas
     abertas; a parede que abafa deixa passar metade do que restava, e a que barra, nada */
  function hear(f, from, far) {
    const { w, h, box, sound, mark, fine } = f;
    const left = new Float32Array(w * h);
    const start = spotIn(box, Math.floor(from.x), Math.floor(from.y));
    if (start < 0) return left;
    const queue = Array.from({ length: Math.ceil(far * 4) + 2 }, () => []); // casas por quanto resta, de quarto em quarto
    const put = (i, v) => { if (v <= left[i] + 1e-6) return; left[i] = v; queue[Math.min(queue.length - 1, Math.floor(v * 4))].push(i); };
    put(start, far);
    for (let q = queue.length - 1; q >= 0; q--) while (queue[q].length) {
      const i = queue[q].pop();
      const now = left[i];
      if (Math.min(queue.length - 1, Math.floor(now * 4)) !== q) continue; // já saiu daqui com mais força
      const [x, y] = [i % w, Math.floor(i / w)];
      for (const [dx, dy] of AROUND) {
        if (x + dx < 0 || y + dy < 0 || x + dx >= w || y + dy >= h) continue;
        const j = i + dy * w + dx;
        let v = now - Math.hypot(dx, dy);
        const wall = !sound[i] && sound[j]; // só conta ao entrar nela
        const lines = [i, j].flatMap((k) => (mark[k] ? fine.get(k).filter((d) => { if (!d.seg || !d.sound) return false; const t = cross(x + 0.5, y + 0.5, dx, dy, d.seg); return t > 1e-6 && t < 1; }) : []));
        if ((wall && sound[j] === STOP) || lines.some((d) => d.sound === STOP)) continue;
        if (dx && dy && sound[i + dx] && sound[i + dy * w]) continue; // não escapa pela quina de duas paredes
        if (wall) v /= 2;
        if (lines.length) v /= 2;
        if (v > 0) put(j, v);
      }
    }
    return left;
  }

  /* ---------- 7. ATIRAR ----------
     O que uma linha reta encontra entre a arma e um pedaço do corpo do alvo: { grade: o quanto protege o que há de mais forte nela, at: onde ela
     encontra isso, de 0 a 1 }. a: { x, y, z }, com z em metros a contar do Térreo, e b: { x, y, z, top }: a altura do corpo de quem se abaixa e a
     da cabeça. O que barra o tiro só protege por completo quem tem os dois tapados. levels: veja between. pieces: as peças que protegem,
     [{ x, y, w, h, rot, low, top, grade }], com low e top na mesma conta de z. O que está na casa de quem atira não atrapalha, e quem está dentro
     da fumaça atira para fora dela sem problema: a fumaça só protege quem está dentro ou do outro lado */
  function shoot(levels, pieces, a, b) {
    const { box, w, h } = levels[0].f;
    const far = Math.max(1e-6, Math.hypot(b.x - a.x, b.y - a.y));
    const [px, py] = [a.x - box.x, a.y - box.y];
    const [dx, dy] = [(b.x - a.x) / far || 1e-12, (b.y - a.y) / far || 1e-12];
    const [ix, iy] = [Math.abs(1 / dx), Math.abs(1 / dy)];
    let [cx, cy] = [Math.floor(px), Math.floor(py)];
    let tx = (dx < 0 ? px - cx : cx + 1 - px) * ix;
    let ty = (dy < 0 ? py - cy : cy + 1 - py) * iy;
    const heights = (t, end, to) => [t, end].map((k) => a.z + ((to - a.z) * Math.min(k, far)) / far).sort((m, n) => m - n); // da linha que acaba na altura to
    const met = [{ grade: 0, at: 1 }, { grade: 0, at: 1 }]; // o que há de mais forte até o corpo e até a cabeça, que só conta com o que barra tudo
    // Uma coisa que a linha atravessa de t até end. hits(de, até): se ela está nessa altura
    const meet = (grade, t, end, hits) => [b.z, b.top].forEach((to, n) => {
      if (grade > met[n].grade && (!n || grade === WHOLE) && hits(...heights(t, end, to))) met[n] = { grade, at: Math.min(1, Math.max(0, t / far)) };
    });
    const crosses = (base, soil, lo, hi, [low, top]) => lo - base < top - 0.01 && (low === null ? hi > Math.min(base, soil) - 0.01 : hi - base > low);
    let inCloud = true;
    for (let t = 0; t < far;) {
      if (cx < 0 || cy < 0 || cx >= w || cy >= h) break;
      const i = cy * w + cx;
      const end = Math.min(tx, ty, far);
      const thin = (end - t) / 4; // uma parede não enche a casa dela
      let cloud = false;
      levels.forEach(({ f, base, floor }, n) => {
        const soil = base + (f.ground ? f.ground[i] : 0);
        if (floor(i)) meet(WHOLE, t, end, (lo, hi) => lo < soil - 0.01 && (!n || hi > Math.min(base, soil))); // o chão, a laje ou a beirada de um degrau
        if (f.shot[i] && t > 0 && (end < far || !f.move[i])) meet(f.shot[i], t + thin, end - thin, (lo, hi) => crosses(base, soil, lo, hi, f.crests.has(i) ? [null, f.crests.get(i)] : spanAt(f, i)));
        if (f.cloud && f.cloud[i] && crosses(base, soil, ...heights(t, end, b.z), spanAt(f, i))) cloud = true;
        if (f.mark[i]) f.fine.get(i).forEach((d) => {
          if (!d.shot) return;
          const hit = d.seg ? cross(px, py, dx, dy, d.seg) : leave(px, py, dx, dy, d.box);
          if (hit <= 1e-6 || hit >= far - 1e-6 || (d.seg && hit > end + 1e-6)) return;
          meet(d.shot, hit, hit, (lo, hi) => crosses(base, soil, lo, hi, d.crest && d.span[0] === null ? [null, soil - base + d.crest] : d.span));
        });
      });
      if (!cloud) inCloud = false; else if (!inCloud || end >= far) meet(HALF, t, end, () => true);
      if (tx < ty) { t = tx; tx += ix; cx += dx < 0 ? -1 : 1; } else { t = ty; ty += iy; cy += dy < 0 ? -1 : 1; }
    }
    pieces.forEach((p) => {
      const cut = p.grade > Math.min(met[0].grade, met[1].grade) && through(p, a, b);
      if (cut) meet(p.grade, cut[0] * far, cut[1] * far, (lo, hi) => lo < p.top - 0.01 && hi > p.low - 0.01);
    });
    const whole = met.filter((q) => q.grade === WHOLE);
    return whole.length === 1 && met[0].grade !== HALF ? { grade: HALF, at: whole[0].at } : met[0];
  }
  // O pedaço da linha de a até b que passa por dentro de uma peça, [de, até], de 0 a 1. null se não passa, ou se ela sai de dentro da peça
  function through(p, a, b) {
    const q = ((p.rot || 0) * Math.PI) / 180;
    const [c, s] = [Math.cos(q), Math.sin(q)];
    const flat = ({ x, y }) => [(x - p.x) * c + (y - p.y) * s, (y - p.y) * c - (x - p.x) * s]; // na posição de quem olha para a peça de frente
    const [from, to] = [flat(a), flat(b)];
    const half = [p.w / 2, p.h / 2];
    if (from.every((v, i) => Math.abs(v) < half[i])) return null;
    let [near, last] = [0, 1];
    for (let i = 0; i < 2; i++) {
      const d = to[i] - from[i] || 1e-12;
      const edge = Math.max(0.01, half[i] - 0.06); // raspar na quina não conta
      const [m, n] = [(-edge - from[i]) / d, (edge - from[i]) / d];
      near = Math.max(near, Math.min(m, n));
      last = Math.min(last, Math.max(m, n));
    }
    return last > near + 1e-6 ? [near, last] : null;
  }

  window.VORTEX_MAPAS_VISAO = { STOP, MUFFLE, LEAVES, SMOKE, WAYS, LIT, DIM, HAZY, CLEAR, emptySet, spotIn, rectsIn, textOf, packSet, fillSet, addSet, joinText, cutText, isOpen, rulesOf, soundOf, fieldOf, cast, lightOf, see, shows, clearTo, between, steps, fenced, walk, hear, shoot };
})();
