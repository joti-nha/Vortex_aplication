/* =====================================================================
   VORTEX | mapas-altura.js
   A altura das coisas, em metros. Só contas, e o desenho do relevo e do teto: quem muda uma altura é o painel Altura (mapas-relevo.js),
   e quem olha com ela é a névoa (mapas-visao.js e mapas-nevoa.js).

   Zero é o chão do Térreo. Num mapa sem nada marcado, cada andar tem STOREY metros, o chão é liso e nada daqui aparece.
     Andar: tall, do chão ao teto; from, onde ele começa, quando não é logo em cima do de baixo
     Casa: uma marca { k: 'area', t: 'rise', h } para cada altura de um andar, de -PEAK a PEAK, contando do chão dele
     Peça: high, quando não é a do acervo (def.high). def.step diz se dá para ficar em cima dela
     Token: up, a quantos metros do chão ele voa
     Parede, porta e área: low e high, a base e o topo, contando do chão da casa
     Teto: { k: 'area', t: 'roof', look, b }, uma marca para cada altura em que uma construção termina, no andar que ela cobre. Vale para as casas
       dele e, dos de baixo, até o Térreo. b junta as da mesma construção: elas se abrem juntas
   Índice: 1 Medidas · 2 Andares · 3 Casas · 4 Peças e tokens · 5 Aberturas · 6 Tetos · 7 Saltar e cair · 8 Desenho do relevo · 9 Desenho do teto
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const ART = window.VORTEX_MAPAS_ARTE;
  const { EMPTY, cellsOf, defOf } = M;
  const { SIDE } = ART;

  /* ---------- 1. MEDIDAS ---------- */
  const CASE = 1.5; // metros de uma casa, quando o mapa não diz outra medida
  const STOREY = 4; // do chão ao teto de um andar
  const EYE = 1.5; // a altura dos olhos, contando dos pés
  const BODY = 1; // quem aparece até aqui já foi visto
  const PEAK = 15;
  const FALL = 3; // de quantos metros para cima uma queda machuca
  const half = (v) => Math.round(v * 2) / 2 || 0; // o relevo anda de meio em meio metro
  const text = (v) => (v < -0.04 ? '–' : '') + String(Math.round(Math.abs(v) * 10) / 10).replace('.', ',') + ' m';
  const spot = (x, y) => Math.floor(y) * 4096 + Math.floor(x); // o número de uma casa do espaço de trabalho
  const lets = (r) => (r.high !== undefined && r.high < EYE) || r.low > EYE; // uma parede toda abaixo ou toda acima da altura dos olhos deixa a luz passar

  /* ---------- 2. ANDARES ---------- */
  const tallness = (f) => (f.tall === undefined ? STOREY : f.tall);
  const bases = new WeakMap(); // lista de andares: onde começa cada um
  function basesOf(scene) {
    const old = bases.get(scene.floors);
    if (old && old.groups === scene.groups) return old.map;
    const map = new Map();
    // O andar vizinho: o da mesma estrutura, o do mapa inteiro ou o da estrutura em que ela se apoia
    const next = (f, order) => {
      const list = scene.floors.filter((q) => q.order === order);
      const g = M.groupOf(scene, f);
      const [x, y] = (g && M.areaOf(g.area).rects[0]) || [0, 0];
      return list.find((q) => q.g === f.g) || list.find((q) => !q.g) || list.find((q) => M.inScope(scene, q, x, y));
    };
    const from = (f) => {
      if (map.has(f.id)) return map.get(f.id);
      const up = f.order > 0;
      const q = f.order ? next(f, f.order + (up ? -1 : 1)) : null;
      const at = !f.order ? 0 : up ? (q ? from(q) + tallness(q) : f.order * STOREY) : (q ? from(q) : (f.order + 1) * STOREY) - tallness(f);
      map.set(f.id, f.from === undefined || !f.order ? at : f.from);
      return map.get(f.id);
    };
    scene.floors.forEach(from);
    bases.set(scene.floors, { groups: scene.groups, map });
    return map;
  }
  const baseOf = (scene, f) => basesOf(scene).get(f.id) || 0;
  // De onde até onde vai um andar, por escrito: "4 a 8 m"
  const rangeText = (scene, f) => { const at = baseOf(scene, f); return text(at).replace(' m', '') + ' a ' + text(at + tallness(f)); };
  const floorOf = (scene, id) => scene.floors.find((f) => f.id === id) || M.ground(scene);

  /* ---------- 3. CASAS ---------- */
  const isRise = (it) => it.k === 'area' && it.t === 'rise';
  const isRoof = (it) => it.k === 'area' && it.t === 'roof';
  const isHole = (it) => it.k === 'door' && !it.hidden && (it.a === 'buraco' || (it.a === 'escotilha' && (it.state === 'open' || it.state === 'broken')));
  const kept = new WeakMap(); // lista de itens: o que as contas daqui procuram nela, por andar
  function sortedOf(scene) {
    if (!kept.has(scene.items)) {
      const q = { rise: new Map(), step: new Map(), tread: new Map(), hole: new Map(), roofs: [], roofed: new Map() };
      const add = (map, it) => { if (map.has(it.f)) map.get(it.f).push(it); else map.set(it.f, [it]); };
      scene.items.forEach((it) => {
        if (isRise(it)) add(q.rise, it); else if (isRoof(it)) q.roofs.push(it); else if (isHole(it)) add(q.hole, it); else if (it.k === 'obj' && !it.hidden && stands(it)) add(q.step, it);
      });
      kept.set(scene.items, q);
    }
    return kept.get(scene.items);
  }
  const risesOf = (scene, f) => sortedOf(scene).rise.get(f) || [];
  // Quanto uma casa sobe ou desce em relação ao chão do andar
  function riseAt(scene, f, x, y) {
    const it = risesOf(scene, f).find((q) => cellsOf(q).has(Math.floor(x), Math.floor(y)));
    return it ? it.h : 0;
  }
  const groundAt = (scene, f, x, y) => baseOf(scene, f) + riseAt(scene, f.id, x, y);
  /* O chão de uma altura do mapa, casa por casa: { base: onde começa o andar dela, tall, ground: quanto cada casa passa da base, ou null
     quando é tudo liso } */
  function landOf(scene, order, box) {
    const floors = M.stackOf(scene, order).filter((f) => f.order === order);
    const base = floors.length ? baseOf(scene, floors[0]) : 0;
    let ground = null;
    const put = (x0, y0, x1, y1, v, only) => {
      ground = ground || new Float32Array(box.w * box.h);
      for (let y = Math.max(y0, box.y); y < Math.min(y1, box.y + box.h); y++) for (let x = Math.max(x0, box.x); x < Math.min(x1, box.x + box.w); x++) if (!only || only(x, y)) ground[(y - box.y) * box.w + x - box.x] = v;
    };
    floors.forEach((f) => {
      const over = baseOf(scene, f) - base;
      const b = M.paintedIn(f.rows);
      if (b && (over || (ground && f.g))) put(b.x0, b.y0, b.x1, b.y1, over, (x, y) => f.rows[y][x] !== EMPTY);
      risesOf(scene, f.id).forEach((it) => cellsOf(it).rects.forEach(([x, y, w, h]) => put(x, y, x + w, y + h, over + it.h, f.g ? (a, c) => M.inScope(scene, f, a, c) : null)));
    });
    return { base, tall: floors.length ? tallness(floors[0]) : STOREY, ground };
  }

  /* ---------- 4. PEÇAS E TOKENS ---------- */
  // A altura em que se pisa em cada casa, contando da base do andar: o chão dela ou a peça que está ali. land: o de landOf
  function standsOf(scene, order, box, land) {
    const out = land.ground ? land.ground.slice() : new Float32Array(box.w * box.h);
    M.stackOf(scene, order).filter((f) => f.order === order).forEach((f) => (sortedOf(scene).step.get(f.id) || []).forEach((it) => {
      const b = M.boundsOf(it);
      for (let y = Math.max(box.y, Math.floor(b.y)); y < Math.min(box.y + box.h, b.y + b.h); y++) for (let x = Math.max(box.x, Math.floor(b.x)); x < Math.min(box.x + box.w, b.x + b.w); x++) {
        const i = (y - box.y) * box.w + x - box.x;
        if (M.hits(it, x + 0.5, y + 0.5, 0)) out[i] = Math.max(out[i], (land.ground ? land.ground[i] : 0) + highOf(it));
      }
    }));
    return out;
  }
  const highOf = (it) => (it.high === undefined ? ((defOf(it) || {}).high || 0) * (it.scale || 1) : it.high);
  const stands = (it) => { const d = defOf(it); return Boolean(d ? d.step : it.high) && highOf(it) > 0; }; // dá para ficar em cima dela
  // Tapa a vista e a luz: a que já é alta no acervo e a que foi ampliada ou marcada com mais do que a altura dos olhos
  function isTall(it) {
    const d = defOf(it);
    if (it.high === undefined && !it.scale) return Boolean(d && d.tall);
    return Boolean(!d || d.tall || d.step) && highOf(it) >= EYE;
  }
  // Quanto uma peça protege quem está atrás dela: 0 nada, 1 parcial, 2 meia, 3 completa. A que tapa a vista protege tudo, e a que é rente ao chão, nada
  function coverOf(it) {
    const d = defOf(it);
    if (highOf(it) < 0.5 || (d && !d.cover)) return 0;
    return isTall(it) ? 3 : d ? Math.min(2, d.cover) : 2;
  }
  // As peças em que se pisa que passam por uma casa. O índice de cada andar é feito uma vez por lista de itens
  function treadsAt(scene, f, x, y) {
    const { step, tread } = sortedOf(scene);
    if (!tread.has(f)) {
      const map = new Map();
      (step.get(f) || []).forEach((it) => {
        const b = M.boundsOf(it);
        for (let j = Math.floor(b.y); j <= b.y + b.h; j++) for (let i = Math.floor(b.x); i <= b.x + b.w; i++) { const key = spot(i, j); if (map.has(key)) map.get(key).push(it); else map.set(key, [it]); }
      });
      tread.set(f, map);
    }
    return tread.get(f).get(spot(x, y)) || [];
  }
  // A peça em que um token está em cima: a mais alta das que passam embaixo do meio dele
  const underOf = (scene, p) => treadsAt(scene, p.f, p.x, p.y).filter((it) => M.hits(it, p.x, p.y, 0)).sort((a, b) => highOf(b) - highOf(a))[0] || null;
  /* Onde estão os pés de um token, ou o chão de um ponto { f, x, y }: { floor: o andar, ground: o chão da casa, on: a peça embaixo, over: quanto
     ele está acima do chão, feet, flies }. Quem voa conta do chão da casa, e não da peça em que passa por cima */
  function feetOf(scene, p) {
    const floor = floorOf(scene, p.f);
    const ground = groundAt(scene, floor, p.x, p.y);
    const on = underOf(scene, p);
    const [up, high] = [p.up || 0, on ? highOf(on) : 0];
    return { floor, ground, on: high >= up ? on : null, over: Math.max(up, high), feet: ground + Math.max(up, high), flies: up > high };
  }
  const lifted = new WeakMap(); // token: a última resposta de overOf
  function overOf(scene, it) { // quanto um token está acima do chão da casa dele
    const old = lifted.get(it);
    if (old && old.items === scene.items && old.floors === scene.floors) return old.over;
    const { over } = feetOf(scene, it);
    lifted.set(it, { items: scene.items, floors: scene.floors, over });
    return over;
  }
  // Quantos metros b está acima de a (negativo: embaixo), com meio metro ou menos valendo como o mesmo chão
  const riseTo = (scene, a, b) => { const d = feetOf(scene, b).feet - feetOf(scene, a).feet; return Math.abs(d) > 0.5 ? d : 0; };
  // A distância que vale é a maior das três medidas
  const metresTo = (scene, cells, rise) => Math.max(cells * (scene.grid.unit || CASE), Math.abs(rise));
  const riseText = (rise) => (rise ? text(Math.abs(rise)) + (rise > 0 ? ' acima' : ' abaixo') : '');
  /* Em que andar fica quem está a alt metros de altura em cima de uma casa: o mais alto que existe ali e não passa dele. Devolve { f, up } */
  function perch(scene, alt, x, y) {
    const list = scene.floors.filter((f) => !M.isHidden(scene, f) && M.covers(scene, f, x, y) && !gapAt(scene, f, x, y)).map((f) => ({ f, up: alt - groundAt(scene, f, x, y) })).filter((q) => q.up > -0.01);
    const best = list.sort((a, b) => a.up - b.up || Boolean(b.f.g) - Boolean(a.f.g))[0];
    return best ? { f: best.f, up: half(best.up) } : null;
  }

  /* ---------- 5. ABERTURAS ----------
     Por onde se vê o andar de baixo: o buraco, a escotilha aberta, o piso de vidro e os do Editor de sprites que têm partes vazias. Só o buraco
     não tem onde pisar */
  const panes = new WeakMap(); // linhas de um andar: as casas de vidro
  function panesOf(rows) {
    if (!panes.has(rows)) {
      const [out, b] = [[], M.paintedIn(rows)];
      const clear = ['u'].concat(Array.from(ART.own.lettersIn(rows)).filter((ch) => M.isFloor(ch) && ART.FLOORS[ch].see));
      if (b) for (let y = b.y0; y < b.y1; y++) clear.forEach((ch) => { for (let x = rows[y].indexOf(ch); x >= 0; x = rows[y].indexOf(ch, x + 1)) out.push([x, y]); });
      panes.set(rows, out);
    }
    return panes.get(rows);
  }
  // As casas da boca de um buraco: as que têm o meio dentro dela
  function mouthOf(it) {
    const b = M.boundsOf(it);
    const out = [];
    for (let y = Math.floor(b.y + 0.01); y < b.y + b.h - 0.01; y++) for (let x = Math.floor(b.x + 0.01); x < b.x + b.w - 0.01; x++) if (((x + 0.5 - it.x) / (b.w * 0.43)) ** 2 + ((y + 0.5 - it.y) / (b.h * 0.43)) ** 2 <= 1) out.push([x, y]);
    return out.length ? out : [[Math.floor(it.x), Math.floor(it.y)]];
  }
  const windows = new WeakMap(); // lista de itens: as aberturas dos andares dela
  const lasting = new WeakMap(); // linhas de um andar: a última resposta dele, que continua a mesma enquanto as aberturas não mudam
  // { id do andar: { see: as casas por onde se vê, gap: as que não têm chão, holes: os buracos e as escotilhas } }, só onde há andar embaixo
  function opensOf(scene) {
    const old = windows.get(scene.items);
    if (old && old.floors === scene.floors) return old.map;
    const map = new Map();
    scene.floors.forEach((f) => {
      const holes = sortedOf(scene).hole.get(f.id) || [];
      const glass = panesOf(f.rows);
      if ((!holes.length && !glass.length) || (f.order <= 0 && !scene.floors.some((q) => q.order === f.order - 1 && !M.isHidden(scene, q)))) return;
      const was = lasting.get(f.rows);
      if (was && was.id === f.id && was.floors === scene.floors && was.holes.length === holes.length && holes.every((it, i) => it === was.holes[i])) { if (was.open) map.set(f.id, was.open); return; }
      const [see, gap] = [new Map(), new Set()]; // see: o número da casa e onde ela fica
      const fits = (x, y) => f.order > 0 || Boolean(M.floorAt(scene, x, y, f.order - 1));
      holes.forEach((it) => mouthOf(it).forEach(([x, y]) => { if (!fits(x, y)) return; see.set(spot(x, y), [x, y]); if (it.a === 'buraco') gap.add(spot(x, y)); }));
      glass.forEach(([x, y]) => { if (fits(x, y)) see.set(spot(x, y), [x, y]); });
      const open = see.size ? { see, gap, holes: holes.filter((it) => mouthOf(it).some(([x, y]) => see.has(spot(x, y)))) } : null;
      lasting.set(f.rows, { id: f.id, floors: scene.floors, holes, open });
      if (open) map.set(f.id, open);
    });
    windows.set(scene.items, { floors: scene.floors, map });
    return map;
  }
  const seesDown = (scene, f, x, y) => { const q = opensOf(scene).get(f.id); return Boolean(q) && q.see.has(spot(x, y)); };
  const gapAt = (scene, f, x, y) => { const q = opensOf(scene).get(f.id); return Boolean(q) && q.gap.has(spot(x, y)); };

  /* ---------- 6. TETOS ---------- */
  const roofsOf = (scene) => sortedOf(scene).roofs;
  const orderOf = (scene, id) => floorOf(scene, id).order;
  // O teto alcança esta altura: do andar dele até o Térreo ou, num subsolo, só ali
  const shelters = (scene, it, order) => { const n = orderOf(scene, it.f); return n < 0 ? order === n : order >= 0 && order <= n; };
  const roofsAt = (scene, order, x, y) => roofsOf(scene).filter((it) => shelters(scene, it, order) && cellsOf(it).has(Math.floor(x), Math.floor(y))); // os que cobrem uma casa
  const sameHouse = (a, b) => a === b || Boolean(a.b && a.b === b.b);
  const matesOf = (scene, it, order) => (it.b ? roofsOf(scene).filter((q) => q.b === it.b && shelters(scene, q, order)) : [it]); // os da mesma construção que alcançam esta altura
  // Cópias de tetos: os de uma construção continuam juntos, e separados dos do original. id(): um código novo
  function regroup(items, id) {
    const made = new Map();
    return items.map((it) => { if (!isRoof(it) || !it.b) return it; if (!made.has(it.b)) made.set(it.b, id()); return Object.assign({}, it, { b: made.get(it.b) }); });
  }
  // Os que tapam o que se vê de uma altura. De um subsolo, só os dele
  const lidsFor = (scene, order) => roofsOf(scene).filter((it) => { const f = floorOf(scene, it.f); return !M.isHidden(scene, f) && (order < 0 ? f.order === order : f.order >= 0); });
  const crownOf = (scene, it) => { const f = floorOf(scene, it.f); return baseOf(scene, f) + tallness(f); }; // a que altura um teto fica
  const under = (scene, p) => { const all = roofsAt(scene, orderOf(scene, p.f), p.x, p.y); if (!all.length) return all; const { feet } = feetOf(scene, p); return all.filter((it) => feet < crownOf(scene, it) - 0.01); }; // os tetos que estão em cima de um token
  // Se um teto corta a linha de a até b, os dois { x, y, z }, com z em metros a contar do Térreo. pass(teto): os que ela atravessa
  const roofCuts = (scene, a, b, pass) => roofsOf(scene).some((it) => {
    if (pass && pass(it)) return false;
    const at = crownOf(scene, it);
    if ((a.z < at) === (b.z < at) || M.isHidden(scene, floorOf(scene, it.f))) return false;
    const k = (at - a.z) / (b.z - a.z);
    return cellsOf(it).has(Math.floor(a.x + (b.x - a.x) * k), Math.floor(a.y + (b.y - a.y) * k));
  });
  // As paredes de fora de uma construção: são a beirada dela e ficam a céu aberto. rows: o que aparece ali, na altura order. Devolve o teste
  function rimOf(scene, it, order, rows) {
    const parts = matesOf(scene, it, order).map((q) => cellsOf(q).has);
    const has = parts.length > 1 ? (x, y) => parts.some((q) => q(x, y)) : cellsOf(it).has;
    return (x, y) => { if (!M.isWall(M.cellAt(rows, x, y))) return false; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (!has(x + a, y + b)) return true; return false; };
  }
  const skyless = (scene) => ((scene.fog || {}).sky === 'all' ? [] : roofsOf(scene).filter((it) => !M.isHidden(scene, floorOf(scene, it.f)))); // os que tiram a luz do dia de quem está embaixo
  const shadesOf = (scene, order) => skyless(scene).filter((it) => shelters(scene, it, order));
  const isIndoors = (scene, it) => skyless(scene).some((q) => shelters(scene, q, orderOf(scene, it.f)) && cellsOf(q).has(Math.floor(it.x), Math.floor(it.y)));
  /* Onde a luz do dia não entra, no que se vê de uma altura: um traçado por teto, { path, n: muda quando ele muda }.
     passes: os desenhos da vista (createStack, em mapas-motor.js) */
  const indoors = new WeakMap();
  let drawn = 0;
  function indoorOf(scene, passes) {
    return skyless(scene).flatMap((it) => {
      const pass = passes.filter((p) => !p.peek && shelters(scene, it, p.order)).pop(); // o desenho que aparece embaixo dele
      if (!pass) return [];
      const { rows } = pass;
      const order = orderOf(scene, it.f);
      const mates = matesOf(scene, it, pass.order);
      const above = passes.filter((p) => p.order > order && p.alpha === 1).map((p) => p.cover); // o andar que fica por cima do teto está a céu aberto
      const old = indoors.get(it);
      if (old && old.rows === rows && old.above.length === above.length && old.above.every((q, i) => q === above[i]) && old.mates.length === mates.length && old.mates.every((q, i) => q === mates[i])) return [old];
      const [path, rim] = [new Path2D(), rimOf(scene, it, pass.order, rows)];
      const lit = (x, y) => rim(x, y) || above.some((q) => q.has(x, y));
      cellsOf(it).rects.forEach(([x, y, w, h]) => {
        for (let b = y; b < y + h; b++) for (let a = x, from = x; a <= x + w; a++) if (a === x + w || lit(a, b)) { if (a > from) path.rect(from, b, a - from, 1); from = a + 1; }
      });
      indoors.set(it, { above, mates, rows, path, n: ++drawn });
      return [indoors.get(it)];
    });
  }
  // As casas cobertas de uma altura, como um conjunto desta caixa, ou null
  function shadeOf(scene, order, box) {
    const { roofed } = sortedOf(scene);
    const key = [order, box.x, box.y, box.w, box.h, (scene.fog || {}).sky].join();
    const old = roofed.get(key);
    if (old && old.floors === scene.floors) return old.set;
    let set = null;
    shadesOf(scene, order).forEach((it) => cellsOf(it).rects.forEach(([x, y, w, h]) => {
      set = set || new Uint8Array(box.w * box.h);
      for (let b = Math.max(y, box.y); b < Math.min(y + h, box.y + box.h); b++) for (let a = Math.max(x, box.x); a < Math.min(x + w, box.x + box.w); a++) set[(b - box.y) * box.w + a - box.x] = 1;
    }));
    if (roofed.size > 12) roofed.clear();
    roofed.set(key, { floors: scene.floors, set });
    return set;
  }

  /* ---------- 7. SALTAR E CAIR ----------
     As contas do livro. Salto: em distância, com 3 metros de corrida, 2 + Corpo metros; em altura, 1 + metade do Corpo. Parado, metade.
     Queda: 1d6 a cada 3 metros, até 20d6, contra a Defesa, e quem cai termina Caído */
  const jumpOf = (body, times) => { const n = times || 1; const [far, high] = [Math.max(1, 2 + body) * n, Math.max(0.5, 1 + body / 2) * n]; return { far, high, farStill: far / 2, highStill: high / 2 }; };
  const fallDice = (metres) => Math.min(20, Math.floor((metres + 0.01) / FALL));
  const costOf = (scene, metres) => Math.max(1, Math.ceil(Math.abs(metres) / (scene.grid.unit || CASE) - 0.01)); // em casas de deslocamento

  /* ---------- 8. DESENHO DO RELEVO ----------
     A luz do mapa vem do alto à esquerda: a beirada alta fica clara desse lado e faz sombra do outro. O desenho sai em blocos de TILE casas,
     guardados enquanto as alturas em volta deles não mudam */
  const TILE = 32;
  const WIDE = TILE * SIDE;
  const ROUND = TILE + 2;
  const rgba = (r, g, b, a) => ((Math.round(a * 255) << 24) | (b << 16) | (g << 8) | r) >>> 0;
  const [LIGHT, DARK] = [(a) => rgba(255, 246, 224, a), (a) => rgba(5, 8, 14, a)];
  function drawTile(cv, at) { // at(x, y): a altura de uma casa do bloco, com uma de sobra em volta
    cv.width = cv.height = WIDE;
    const c = cv.getContext('2d');
    const img = c.createImageData(WIDE, WIDE);
    const px = new Uint32Array(img.data.buffer);
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
      const v = at(x, y);
      const [up, right, down, left, corner] = [at(x, y - 1), at(x + 1, y), at(x, y + 1), at(x - 1, y), at(x - 1, y - 1)].map((q) => q - v); // quanto cada vizinha passa desta
      if (!v && !up && !right && !down && !left && !corner) continue;
      const base = v > 0 ? LIGHT(Math.min(0.2, 0.04 + v * 0.014)) : v < 0 ? DARK(Math.min(0.4, 0.08 - v * 0.024)) : 0;
      const long = (d) => (d > 0 ? Math.min(14, Math.round(2 + d * 1.7)) : 0); // até onde a sombra de uma vizinha mais alta entra aqui
      const [sl, su, sc] = [long(left), long(up), long(corner)];
      for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) {
        let q = base;
        const deep = Math.max(i < sl && (j > i || corner > 0) ? sl - i : 0, j < su && (i > j || corner > 0) ? su - j : 0, i < sc && j < sc ? sc - Math.max(i, j) : 0);
        if (deep > 2 || (deep && (i + j) % 2)) q = DARK(0.42);
        const rim = (d, near) => d < 0 && near < (d < -2 ? 2 : 1); // beirada para uma casa mais baixa
        if (rim(down, SIDE - 1 - j) || rim(right, SIDE - 1 - i)) q = DARK(0.55); else if (rim(up, j) || rim(left, i)) q = LIGHT(0.6);
        const foot = (d, near, along) => d >= 1.5 && near >= 1 && near < Math.min(5, 1 + d) && along % 4 === 1; // riscos do lado de baixo de um degrau alto
        if ((down > 0 && j === SIDE - 1) || (right > 0 && i === SIDE - 1)) q = DARK(0.5); else if (foot(down, SIDE - 1 - j, i) || foot(right, SIDE - 1 - i, j)) q = DARK(0.4);
        px[(y * SIDE + j) * WIDE + x * SIDE + i] = q;
      }
    }
    c.putImageData(img, 0, 0);
  }
  // Um desenhista de relevo por pintor. pass: { id, floors: ids dos andares, cover }; place(x, y): em que pixel a casa começa
  function createRelief() {
    const tiles = new Map();
    let turn = 0;
    return function paint(c, scene, pass, area, place) {
      const lists = pass.floors.map((id) => risesOf(scene, id));
      if (!lists.some((l) => l.length)) return;
      turn++;
      const marks = [].concat(...lists);
      const floor = new Map(pass.floors.map((id) => [id, floorOf(scene, id)]));
      const at = (x, y) => { // vale a do andar que está por cima
        for (let i = marks.length - 1; i >= 0; i--) if (cellsOf(marks[i]).has(x, y) && pass.cover.has(x, y) && M.inScope(scene, floor.get(marks[i].f), x, y)) return marks[i].h;
        return 0;
      };
      const boxes = marks.map((it) => cellsOf(it).box).filter(Boolean);
      for (let by = Math.floor(area.y0 / TILE); by * TILE < area.y1; by++) for (let bx = Math.floor(area.x0 / TILE); bx * TILE < area.x1; bx++) {
        const [x0, y0] = [bx * TILE - 1, by * TILE - 1];
        if (!boxes.some((b) => b.x < x0 + ROUND && b.y < y0 + ROUND && b.x + b.w > x0 && b.y + b.h > y0)) continue;
        const id = [pass.id, bx, by].join();
        let t = tiles.get(id);
        if (!t || t.cover !== pass.cover || t.marks.length !== marks.length || t.marks.some((it, i) => it !== marks[i])) {
          const grid = new Float32Array(ROUND * ROUND);
          for (let y = 0; y < ROUND; y++) for (let x = 0; x < ROUND; x++) grid[y * ROUND + x] = at(x0 + x, y0 + y);
          const key = grid.join();
          if (!t || t.key !== key) { t = { key, cv: t ? t.cv : ART.canvas(1, 1) }; if (grid.some(Boolean)) drawTile(t.cv, (x, y) => grid[(y + 1) * ROUND + x + 1]); else t.cv.width = t.cv.height = 1; }
          tiles.set(id, Object.assign(t, { cover: pass.cover, marks }));
        }
        t.used = turn;
        if (t.cv.width === 1) continue;
        const [a, b] = place(bx * TILE, by * TILE);
        const [d, e] = place((bx + 1) * TILE, (by + 1) * TILE);
        c.drawImage(t.cv, a, b, d - a, e - b);
      }
      if (tiles.size > 90) tiles.forEach((t, id) => { if (t.used < turn - 8) tiles.delete(id); });
    };
  }

  /* ---------- 9. DESENHO DO TETO ---------- */
  const LOOKS = {
    slab: { name: 'Laje', color: '#6b7482' },
    tiles: { name: 'Telhado', color: '#8d4c3f' },
    metal: { name: 'Metal', color: '#5f7088' },
    cloth: { name: 'Lona', color: '#7f8a5c' }
  };
  const sheets = new Map();
  function sheetOf(look) { // 32 × 32 pixels de arte, que se repetem
    if (!sheets.has(look)) {
      const { color } = LOOKS[look];
      const { r, tom, hash } = ART.brush;
      const cv = ART.canvas(32, 32);
      ART.paintOn(cv.getContext('2d'), 0, false, () => {
        r(0, 0, 32, 32, color);
        if (look === 'tiles') for (let y = 0; y < 32; y += 4) for (let x = (y / 4) % 2 ? -2 : 0; x < 32; x += 4) { r(x, y, 3, 3, hash(x + 2, y, 141) > 0.7 ? tom(color, 0.12) : color); r(x, y, 3, 1, tom(color, 0.22)); r(x + 3, y, 1, 4, tom(color, -0.38)); r(x, y + 3, 4, 1, tom(color, -0.38)); }
        else if (look === 'metal') { for (let x = 0; x < 32; x += 4) { r(x, 0, 1, 32, tom(color, 0.24)); r(x + 3, 0, 1, 32, tom(color, -0.3)); } r(0, 15, 32, 1, tom(color, -0.34)); [2, 14, 26].forEach((x) => r(x, 13, 1, 1, tom(color, 0.5))); }
        else if (look === 'cloth') { for (let y = 0; y < 32; y += 2) for (let x = (y / 2) % 2; x < 32; x += 2) r(x, y, 1, 1, tom(color, -0.08)); r(0, 0, 32, 1, tom(color, 0.2)); r(0, 31, 32, 1, tom(color, -0.3)); r(16, 0, 1, 32, tom(color, -0.16)); }
        else { for (let i = 0; i < 26; i++) r(Math.floor(hash(i, 1, 142) * 31), Math.floor(hash(i, 2, 142) * 32), 2, 1, tom(color, hash(i, 3, 142) > 0.5 ? 0.1 : -0.12)); r(0, 0, 32, 1, tom(color, -0.22)); r(0, 0, 1, 32, tom(color, -0.22)); r(1, 1, 31, 1, tom(color, 0.1)); }
      });
      sheets.set(look, cv);
    }
    return sheets.get(look);
  }
  const PIXEL = 1 / SIDE;
  /* A tampa de um teto: { fill: as casas que ele tapa, light e dark: a beirada }. A parede de fora da construção não entra, porque ela é a
     beirada do prédio e as portas dela precisam aparecer. order e rows: o que aparece ali; open(x, y): a casa está à vista, e o teto não a tapa */
  function lidOf(scene, it, order, rows, open) {
    const [on, rim] = [new Set(), rimOf(scene, it, order, rows)];
    cellsOf(it).rects.forEach(([x, y, w, h]) => { for (let b = y; b < y + h; b++) for (let a = x; a < x + w; a++) if (!rim(a, b) && !(open && open(a, b))) on.add(spot(a, b)); });
    const [fill, light, dark] = [new Path2D(), new Path2D(), new Path2D()];
    on.forEach((n) => {
      const [x, y] = [n % 4096, Math.floor(n / 4096)];
      fill.rect(x, y, 1, 1);
      if (!on.has(n - 4096)) light.rect(x, y, 1, PIXEL * 2);
      if (!on.has(n - 1)) light.rect(x, y, PIXEL * 2, 1);
      if (!on.has(n + 4096)) dark.rect(x, y + 1 - PIXEL * 2, 1, PIXEL * 2);
      if (!on.has(n + 1)) dark.rect(x + 1 - PIXEL * 2, y, PIXEL * 2, 1);
    });
    return { fill, light, dark, size: on.size, has: (x, y) => on.has(spot(x, y)) };
  }
  // c: uma unidade por casa. shade: a cor da noite, que escurece o teto como escurece o resto do mapa
  function paintLid(c, lid, look, shade) {
    if (!lid.size) return;
    const p = c.createPattern(sheetOf(LOOKS[look] ? look : 'slab'), 'repeat');
    p.setTransform({ a: PIXEL, b: 0, c: 0, d: PIXEL, e: 0, f: 0 });
    c.save();
    c.imageSmoothingEnabled = false;
    c.fillStyle = p; c.fill(lid.fill);
    c.fillStyle = 'rgba(255, 255, 255, 0.28)'; c.fill(lid.light);
    c.fillStyle = 'rgba(5, 8, 14, 0.5)'; c.fill(lid.dark);
    if (shade) { c.globalCompositeOperation = 'multiply'; c.fillStyle = shade; c.fill(lid.fill); }
    c.restore();
  }

  window.VORTEX_MAPAS_ALTURA = {
    CASE, STOREY, EYE, BODY, PEAK, FALL, half, text, lets, tallness, baseOf, rangeText, floorOf, isRise, isRoof, isHole, risesOf, riseAt, groundAt, landOf, standsOf,
    highOf, stands, isTall, coverOf, underOf, feetOf, overOf, riseTo, metresTo, riseText, perch, spot, mouthOf, opensOf, seesDown, gapAt,
    roofsOf, shelters, roofsAt, sameHouse, matesOf, regroup, lidsFor, crownOf, under, roofCuts, rimOf, shadesOf, isIndoors, indoorOf, shadeOf,
    jumpOf, fallDice, costOf, createRelief, LOOKS, sheetOf, lidOf, paintLid
  };
})();
