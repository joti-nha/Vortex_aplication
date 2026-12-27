/* =====================================================================
   VORTEX | mapas-geradores.js
   Os lugares de Prontos, na página Novo mapa. Nenhum é fixo: cada um é montado na
   hora, e a mesma semente dá sempre o mesmo lugar. Só é baixado quando alguém abre
   a aba Mapas (quem pede é o mapas.js). O texto curto das peças está explicado em
   mapas-prancheta.js.
   Índice: 1 Sorteio · 2 Mobiliar · 3 Salas · 4 Prédios de corredor · 5 Salões
           6 Ao ar livre · 7 Debaixo da terra · 8 Espaço e trilhos · 9 Lista
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const ART = window.VORTEX_MAPAS_ARTE;
  const { plan, hull, words, options, turned, GENERATORS } = window.VORTEX_MAPAS_PRONTOS;
  const { clamp, isFloor, isWall } = M;
  const SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]];

  /* ---------- 1. SORTEIO ---------- */
  function randomFrom(seed) { // xorshift de 32 bits
    let s = (Math.imul(seed | 0, 2654435761) ^ 0x9e3779b9) | 0 || 1;
    const next = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
    for (let i = 0; i < 8; i++) next();
    const int = (min, max) => min + Math.floor(next() * (max - min + 1));
    return {
      next, int,
      chance: (p) => next() < p,
      pick: (list) => list[int(0, list.length - 1)],
      shuffle(list) { const out = list.slice(); for (let i = out.length - 1; i > 0; i--) { const j = int(0, i); [out[i], out[j]] = [out[j], out[i]]; } return out; }
    };
  }
  // Saco de salas: 'escritorio:4 copa' são quatro escritórios e uma copa, em ordem sorteada. Vazio, ele enche de novo
  function bagOf(rnd, text) {
    let left = [];
    return (fits) => {
      for (let turn = 0; turn < 2; turn++) {
        const i = left.findIndex(fits);
        if (i >= 0) return left.splice(i, 1)[0];
        left = left.concat(rnd.shuffle(text.split(' ').flatMap((t) => { const [id, n] = t.split(':'); return Array(Number(n || 1)).fill(id); })));
      }
      return left.shift();
    };
  }
  // Divide um comprimento em pedaços parecidos, de pelo menos min casas
  function split(length, size, min, rnd) {
    const n = Math.max(1, Math.min(Math.floor(length / min), Math.round(length / size)));
    const out = Array.from({ length: n }, (_, i) => Math.floor((length * (i + 1)) / n) - Math.floor((length * i) / n));
    for (let i = 1; i < n; i++) { const move = rnd.int(-2, 2); if (out[i] + move >= min && out[i - 1] - move >= min) { out[i] += move; out[i - 1] -= move; } }
    return out;
  }

  /* ---------- 2. MOBILIAR ----------
     Uma sala é sempre escrita como se o fundo dela ficasse em cima: u anda ao longo do fundo, v se afasta dele.
     space() vira isso para o lado certo do mapa. Metade das salas sai espelhada.
       back  onde o fundo fica no mapa: 0 em cima, 1 à direita, 2 embaixo, 3 à esquerda
       keep  trechos que precisam ficar livres, em casas do mapa */
  // 'planta t1?|estante*3 w3|-|cama T': as repetidas são abertas, metade das que têm "?" no fim não entra, o traço pula
  // uma casa e T é a cor sorteada para a sala
  const partsOf = (text, rnd) => text.split('|').flatMap((part) => {
    if (part.trim().endsWith('?') && rnd.chance(0.5)) return [];
    const [id, ...rest] = part.replace('?', '').trim().split(/\s+/);
    const [name, n] = id.split('*');
    return name ? Array.from({ length: Number(n || 1) }, () => [name, rest]) : [];
  });
  function space(p, box, back, keep, rnd) {
    const [W, H] = back % 2 ? [box.h, box.w] : [box.w, box.h];
    const flip = rnd.chance(0.5);
    const tone = ' t' + rnd.int(0, 4);
    const dyed = (text) => text.replace(/ T\b/g, tone);
    const s = {
      W, H, rnd,
      put(id, u, v, o) { // devolve false se não couber
        const it = M.pieceItem(id, false, o);
        const [a, b] = M.spanOf(it);
        if (u < 0 || v < 0 || u + a > W || v + b > H) return false;
        const at = flip ? W - u - a : u;
        const [x, y] = [[box.x + at, box.y + v], [box.x + box.w - v - b, box.y + at], [box.x + box.w - at - a, box.y + box.h - v - b], [box.x + v, box.y + box.h - at - a]][back];
        const [w, h] = back % 2 ? [b, a] : [a, b];
        if (keep.some((k) => k.x < x + w && k.x + k.w > x && k.y < y + h && k.y + k.h > y) || !p.free(x, y, w, h, '', true)) return false;
        it.rot = ((flip ? 360 - (it.rot || 0) : it.rot || 0) + back * 90) % 360;
        return p.add(it, x, y);
      },
      free(u, v) { // esta casa está livre?
        const at = flip ? W - 1 - u : u;
        const [x, y] = [[box.x + at, box.y + v], [box.x + box.w - 1 - v, box.y + at], [box.x + box.w - 1 - at, box.y + box.h - 1 - v], [box.x + v, box.y + box.h - 1 - at]][back];
        return !keep.some((k) => k.x < x + 1 && k.x + k.w > x && k.y < y + 1 && k.y + k.h > y) && p.free(x, y, 1, 1, '', true);
      },
      // Um conjunto escrito com casas a partir de 0,0. Se a primeira peça não couber, nenhuma entra
      group(text, u, v) { return words(dyed(text)).every(([id, a, b, ...rest], i) => s.put(id, u + Number(a), v + Number(b), options(rest)) || i > 0); },
      // Encosta uma lista numa parede, na ordem. side: 0 fundo, 1 direita, 2 frente, 3 esquerda
      wall(text, side) {
        let at = side % 2;
        partsOf(dyed(text), rnd).forEach(([id, rest]) => {
          if (id === '-') { at++; return; }
          const o = options(rest);
          o.rot = ((o.rot || 0) + side * 90) % 360;
          const [a, b] = M.spanOf(M.pieceItem(id, false, o));
          const [size, room] = side % 2 ? [b, H] : [a, W];
          for (let i = at; i + size <= room; i++) if (s.put(id, side === 1 ? W - a : side === 3 ? 0 : i, side === 2 ? H - b : side ? i : 0, Object.assign({}, o))) { at = i + size; return; }
        });
      }
    };
    return s;
  }
  // doors: as portas da sala, [x, y, largura, altura] em casas do mapa. O que fica na frente delas continua livre
  function furnish(p, kit, box, back, doors, rnd) {
    const deep = Math.min(box.w, box.h) > 4 ? 2 : 1;
    const keep = doors.map(([x, y, w = 1, h = 1]) => (y < box.y ? { x, y: box.y, w, h: deep } : y >= box.y + box.h ? { x, y: box.y + box.h - deep, w, h: deep } : x < box.x ? { x: box.x, y, w: deep, h } : { x: box.x + box.w - deep, y, w: deep, h }));
    const s = space(p, box, back, keep, rnd);
    if (kit.mid) kit.mid(s);
    ['back', 'right', 'front', 'left'].forEach((side, i) => { if (kit[side]) s.wall(rnd.pick([].concat(kit[side])), i); });
  }

  /* Jeitos de encher o meio da sala. top: casas livres no fundo; foot: na frente; side: dos lados */
  // Conjuntos iguais em fileiras: cada um ocupa w × h casas. left e right: margens diferentes dos lados
  const sets = (list, w, h, { gap = 1, top = 2, foot = 1, side = 1, left = side, right = side, most = 99 } = {}) => (s) => {
    const fit = (room, size) => Math.floor((room + gap) / (size + gap));
    const tight = !fit(s.W - left - right, w); // sala apertada: sem as folgas
    const [m, a, b, room] = tight ? [0, Math.min(1, top), 0, s.W] : [left, top, foot, s.W - left - right];
    const nu = Math.min(most, fit(room, w));
    const nv = Math.min(Math.ceil(most / nu) || 0, fit(s.H - a - b, h));
    const [u0, v0] = [m + Math.floor((room - nu * (w + gap) + gap) / 2), a + Math.floor((s.H - a - b - nv * (h + gap) + gap) / 2)];
    for (let j = 0, n = 0; j < nv; j++) for (let i = 0; i < nu && n < most; i++, n++) s.group(s.rnd.pick([].concat(list)), u0 + i * (w + gap), v0 + j * (h + gap));
  };
  // Um conjunto só, no lugar livre mais perto do meio. Sem lugar com as folgas, tenta encostar
  const one = (list, w, h, { top = 2, foot = 1, side = 1 } = {}) => (s) => [[side, top, foot], [0, 1, 0], [0, 0, 0]].some(([m, a, b]) => {
    const spots = [];
    for (let v = a; v + h <= s.H - b; v++) for (let u = m; u + w <= s.W - m; u++) spots.push([u, v, Math.abs(u + w / 2 - s.W / 2) + Math.abs(v + h / 2 - (s.H + a - b) / 2)]);
    const spot = spots.sort((x, y) => x[2] - y[2]).find(([u, v]) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (!s.free(u + i, v + j)) return false; return true; });
    return spot && s.group(s.rnd.pick([].concat(list)), spot[0], spot[1]);
  });
  // Peças compridas de um lado ao outro, com passagem no meio quando a sala é larga. seat: cadeiras na frente delas
  const lines = (text, every, seat) => (s) => {
    const [[id, ...rest]] = words(text);
    const n = s.W > 11 ? 2 : 1;
    const w = Math.floor((s.W - 1 - n) / n);
    if (w < 1) return;
    for (let v = 2; v < s.H - 1; v += every) for (let i = 0; i < n; i++) {
      const u = 1 + i * (w + 1);
      for (let a = u, b = u; b <= u + w; b++) { // cada trecho livre vira uma peça: na frente da porta fica a passagem
        if (b < u + w && s.free(b, v)) continue;
        if (b - a > 1 && s.put(id, a, v, Object.assign({ w: b - a, h: 1 }, options(rest))) && seat) for (let k = 0.5; k + 1 <= b - a; k += 2.5) s.put(seat, a + Math.floor(k), v + 1, { rot: 180, tint: 3 });
        a = b + 1;
      }
    }
  };
  const all = (...list) => (s) => list.forEach((fn) => fn(s));

  /* Nenhuma porta pode ficar atrás de um móvel. Do ponto from, acha o caminho com menos móveis até cada porta e
     tira os que estiverem nele */
  function openWays(p, from) {
    const [W, H] = [p.cols, p.rows];
    const passes = new Set();
    const points = [];
    p.items.forEach((it) => {
      if (it.k !== 'door' || it.a === 'janela') return;
      const q = M.boundsOf(it);
      for (let y = Math.floor(q.y + 0.01); y < q.y + q.h - 0.01; y++) for (let x = Math.floor(q.x + 0.01); x < q.x + q.w - 0.01; x++) { passes.add(x + y * W); points.push([x, y]); }
    });
    for (let round = 0; round < 80; round++) {
      const full = new Map(); // casa ocupada por quem barra o passo: { casa: peça }
      p.items.forEach((it) => {
        if (it.k !== 'obj' || !M.defOf(it).block) return;
        const q = M.boundsOf(it);
        for (let y = Math.max(0, Math.floor(q.y + 0.3)); y < q.y + q.h - 0.3; y++) for (let x = Math.max(0, Math.floor(q.x + 0.3)); x < q.x + q.w - 0.3; x++) full.set(x + y * W, it);
      });
      const cost = new Int32Array(W * H).fill(-1);
      const before = new Int32Array(W * H).fill(-1);
      const todo = [[from[0] + from[1] * W], []]; // quem custa o mesmo e quem custa um móvel a mais
      cost[todo[0][0]] = 0;
      while (todo[0].length || todo[1].length) {
        if (!todo[0].length) { todo.reverse(); }
        const at = todo[0].pop();
        const [x, y] = [at % W, Math.floor(at / W)];
        SIDES.forEach(([dx, dy]) => {
          const [a, b] = [x + dx, y + dy];
          const to = a + b * W;
          if (a < 0 || b < 0 || a >= W || b >= H || !(isFloor(p.at(a, b)) || passes.has(to))) return;
          const next = cost[at] + (full.has(to) ? 1 : 0);
          if (cost[to] >= 0 && cost[to] <= next) return;
          cost[to] = next;
          before[to] = at;
          todo[full.has(to) ? 1 : 0].push(to);
        });
      }
      const shut = points.map(([x, y]) => x + y * W).filter((at) => cost[at] > 0);
      if (!shut.length) { // cantos de três casas ou mais que os móveis fecharam
        const free = (at) => cost[at] > 0 && !full.has(at);
        for (let at = 0; at < W * H && !shut.length; at++) {
          if (!free(at)) continue;
          const near = [at];
          for (let i = 0; i < near.length && near.length < 3; i++) [1, -1, W, -W].forEach((d) => { if (free(near[i] + d) && !near.includes(near[i] + d)) near.push(near[i] + d); });
          if (near.length > 2) shut.push(at);
        }
      }
      if (!shut.length) return;
      const out = new Set();
      for (let at = shut[0]; at >= 0; at = before[at]) if (full.has(at)) out.add(full.get(at));
      if (!out.size) return;
      for (let i = p.items.length - 1; i >= 0; i--) if (out.has(p.items[i])) p.items.splice(i, 1);
    }
  }
  // Lugar grande passa dos limites de um andar: saem as luzes mais fracas e, por igual, as peças menores
  function trim(p) {
    const drop = (list) => { const out = new Set(list); const keep = p.items.filter((it) => !out.has(it)); p.items.length = 0; keep.forEach((it) => p.items.push(it)); };
    const lamps = p.items.filter((it) => it.k === 'light').sort((a, b) => a.r * a.power - b.r * b.power);
    if (lamps.length > M.LIMITS.light) drop(lamps.slice(0, lamps.length - M.LIMITS.light));
    const over = p.items.filter((it) => it.k !== 'light').length - M.LIMITS.piece;
    if (over <= 0) return;
    const some = (list, n) => list.filter((it, i) => Math.floor(((i + 1) * n) / list.length) > Math.floor((i * n) / list.length)); // n peças, espalhadas pela lista
    const small = p.items.filter((it) => it.k === 'obj' && it.w * it.h <= 1);
    const out = some(small, Math.min(over, small.length));
    drop(out.concat(some(p.items.filter((it) => it.k === 'obj' && it.w * it.h > 1), over - out.length)));
  }
  const lamp = (p, x, y, w, h, color, power) => p.light([x + w / 2, y + h / 2, clamp(Math.round(Math.max(w, h) * 0.7), 3, 8), color, power || 0.7].join(' '));

  /* ---------- 3. SALAS ----------
     floor: letra do piso · light: cor da luz · min e max: largura que combina com ela · back, right, front, left: o que
     encosta em cada parede (uma lista de textos é sorteada) · mid: o que fica no meio · door: porta própria */
  const TABLE2 = 'mesa-redonda 1 0|cadeira 0 0.5 r3 t1|cadeira 3 0.5 r1 t1';
  const TABLE4 = 'mesa-redonda 1 1|cadeira 1.5 0 t1|cadeira 1.5 3 r2 t1|cadeira 0 1.5 r3 t1|cadeira 3 1.5 r1 t1';
  const LONG = 'mesa 0 1 w4 t2|banco 0 0|banco 2 0|banco 0 2 r2|banco 2 2 r2';
  const DESKS = ['mesa-computador 0 0|cadeira 0.5 1 r2 t3', 'mesa-computador 0 0 t1|cadeira 0.5 1 r2 t3', 'mesa-computador 0 0 t2|cadeira 0.5 1 r2 t1'];
  const LOUNGE = ['tapete 0 0 w5 h3 t1|sofa 1 0 w3 t1|mesa 2 1.2 w1|poltrona 0 1 r3 t2|poltrona 4 1 r1 t2', 'tapete 0 0 w5 h3 t3|sofa 0 0 w3 t4|mesa 2 1.2 w1 t3|sofa 4 0 w3 r1 t4'];
  const BOXES = ['pilha-caixas 0 0|caixa 2 0|caixa-metal 2 1 t1', 'caixa-metal 0 0 t2|caixa 1 0 t1|barril 2 0 t1|pilha-caixas 1 1|caixa 0 1', 'pilha-caixas 1 0|barril 0 1 t3|barril 0 0', 'caixa 0 0 w2 t1|caixa 2 0|caixa-metal 0 1 w2 t3|caixa 2 1 t1'];
  const ROOMS = {
    escritorio: { name: 'Escritório', floor: 'h', light: 'quente', back: ['planta|estante w3|arquivo|arquivo|impressora', 'arquivo*2|planta|estante w2 t1|bebedouro', 'tela w3|planta|arquivo*2'], right: 'planta?|lixeira?', mid: sets(DESKS, 2, 2) },
    diretoria: { name: 'Diretoria', floor: 'i', light: 'quente', min: 5, glass: true, back: 'estante w3 t1|planta|cofre|bebidas w2', front: 'planta|sofa w2 t1|planta', mid: one(['tapete 0 0 w5 h4 t2|mesa 1 1.4 w3 t2|poltrona 2 0.2 t1|cadeira 1 2.8 r2 t1|cadeira 3 2.8 r2 t1'], 5, 4) },
    reuniao: { name: 'Reunião', floor: 'h', light: 'fria', min: 5, glass: true, back: 'planta|tela w4|planta', front: 'bebedouro?|planta?', mid(s) {
      const w = clamp(s.W - 4, 2, 6);
      const [u, v] = [Math.floor((s.W - w) / 2), Math.max(2, Math.floor((s.H - 2) / 2))];
      if (!s.put('mesa-reuniao', u, v, { w, h: 2 })) return;
      for (let i = 0; i + 1 <= w; i += 1.5) { s.put('cadeira', u + i, v - 1, { tint: 3 }); s.put('cadeira', u + i, v + 2, { rot: 180, tint: 3 }); }
    } },
    copa: { name: 'Copa', floor: 'd', light: 'quente', back: 'geladeira|fogao|pia|mesa w2|venda', mid: sets(TABLE4, 4, 4, { gap: 0, foot: 0 }) },
    cozinha: { name: 'Cozinha', floor: 'd', light: 'quente', back: 'geladeira*2|fogao*2|pia|mesa w2 t1', right: 'caixa|barril t1?', left: 'pia|mesa w2 t1', mid: one('mesa 0 0 w3 h1 t1', 3, 1, { top: 3 }) },
    refeitorio: { name: 'Refeitório', floor: 'd', light: 'fria', min: 7, back: 'geladeira|balcao w4|fogao|pia|venda', mid: sets(LONG, 4, 3, { top: 2 }) },
    servidores: { name: 'Servidores', floor: 'g', light: 'ciano', back: 'painel-eletrico|terminal|-|gerador', mid: lines('rack', 2) },
    banheiro: { name: 'Banheiro', floor: 'd', light: 'fria', max: 7, front: 'pia*3|lixeira', mid(s) { for (let u = 0; u < s.W; u += 2) { s.put('vaso-sanitario', u, 0); s.put('biombo', u + 1, 0, { rot: 90, tint: 1 }); } } },
    deposito: { name: 'Depósito', floor: 'a', light: 'quente', back: 'estante w3 t1|estante w2 t1|caixa', right: 'barril*2 t2|caixa-metal?', mid: sets(BOXES, 3, 3, { foot: 1 }) },
    lavanderia: { name: 'Lavanderia', floor: 'd', light: 'fria', back: 'maquina-lavar*5|pia', left: 'caixa|lixeira', mid: sets(['maquina-lavar 0 0|maquina-lavar 1 0|maquina-lavar 2 0|banco 0 1 r2', 'mesa 0 0 w3 h1 t2|cadeira 1 1 r2'], 3, 2, { top: 2 }) },
    quarto: { name: 'Quarto', floor: 'i', light: 'quente', max: 7, back: ['guarda-roupa|cama T|planta', 'mesa w1|cama T|guarda-roupa', 'cama T|guarda-roupa|planta?'], right: 'mesa w2|poltrona? T', front: 'televisao?', mid: one('tapete 0 0 w3 h2 T', 3, 2) },
    kitnet: { name: 'Apartamento', floor: 'i', light: 'quente', min: 6, bath: true, back: ['cama T|guarda-roupa|-|geladeira|fogao|pia', 'geladeira|fogao|pia|-|televisao|estante w2'], right: 'mesa w2|cadeira', mid: one(['tapete 0 0 w4 h2 T|sofa 0.5 0 w3 T', 'tapete 0 0 w4 h2 T|cama 1 0 T'], 4, 2) },
    sala: { name: 'Sala', floor: 'i', light: 'quente', back: 'estante w2|televisao|planta', left: 'planta?|jukebox?', mid: one(['tapete 0 0 w4 h3 t1|sofa 0.5 2 w3 r2 t2|mesa 1.5 0.8 w1', 'tapete 0 0 w4 h3 t4|sofa 0.5 2 w3 r2 t1|poltrona 0 0.6 r3 t1'], 4, 3, { top: 1 }) },
    'quarto-hotel': { name: 'Quarto', floor: 'h', light: 'quente', max: 7, bath: true, back: ['cama T|mesa w1|guarda-roupa', 'mesa w1|cama T|mesa w1|planta?'], right: ['televisao|poltrona T', 'poltrona T|televisao'], left: 'planta?|mala?', mid: one('tapete 0 0 w3 h2 T', 3, 2) },
    suite: { name: 'Suíte', floor: 'h', light: 'rosa', min: 6, bath: true, back: 'planta|cama w3 t3|bebidas w2|guarda-roupa', front: 'televisao|planta', mid: one(LOUNGE, 5, 3, { top: 3 }) },
    recepcao: { name: 'Recepção', floor: '', light: 'fria', mid(s) {
      const w = clamp(Math.floor(s.W / 3), 2, 5);
      [Math.floor(s.W * 0.18), Math.floor(s.W * 0.62)].some((u) => { if (!s.put('balcao', u, 3, { w, h: 1, tint: 1 })) return false; s.put('cadeira', u + Math.floor(w / 2), 2, { tint: 3 }); s.put('terminal', u + w, 3, { tint: 1 }); return true; });
      for (let u = 0; u + 5 <= s.W; u++) if (s.group(s.rnd.pick(LOUNGE), u, s.H - 4)) u += 6;
    }, back: 'planta|arquivo*2|planta|tela w3|planta', front: 'planta|banco|lixeira|banco|planta' },
    espera: { name: 'Espera', floor: '', light: 'fria', back: 'tela w3|planta|venda|bebedouro|venda t1', mid: all((s) => ROOMS.recepcao.mid(s), sets('banco 0 0|banco 2 0', 4, 1, { top: 6, foot: 2 })), front: 'planta|lixeira|cadeira-rodas?' },
    laboratorio: { name: 'Laboratório', floor: 'e', light: 'fria', min: 4, back: ['reagentes w3|centrifuga|microscopio|amostras|lavatorio', 'estacao-medica|amostras|reagentes w2|criogenica'], right: 'tanque|tanque t1|botijao', left: 'botijao t1?|arquivo?', mid: lines('bancada', 3, 'cadeira') },
    cultivo: { name: 'Cultivo', floor: 'f', light: 'verde', back: 'painel-eletrico|tubulacao w4 t2|valvula|terminal', mid: sets(['tanque 0 0|tanque 1 0 t1|tanque 2 0', 'tanque 0 0 t2|tanque 1 0 t2|tanque-quebrado 2 0'], 3, 1, { gap: 1, top: 2 }) },
    contencao: { name: 'Contenção', floor: 'e', light: 'ciano', min: 5, back: 'painel-eletrico|tela w3 t2|camera', mid: sets('contencao 0 0 w3 h3|faixa-perigo 0 3', 3, 4, { top: 1 }), front: 'console w2|terminal t1' },
    implantes: { name: 'Implantes', floor: 'e', light: 'ciano', back: 'remedios|amostras|estacao-medica|lavatorio|reagentes w2', mid: sets('cadeira-implante 0 0|braco-robotico 2 0|monitor 0 2', 4, 3), front: 'biombo w2?' },
    enfermaria: { name: 'Enfermaria', floor: 'e', light: 'fria', min: 4, back: 'cama-hospitalar*1|soro|cama-hospitalar t1|monitor|cama-hospitalar|soro|cama-hospitalar t2|monitor|cama-hospitalar', front: 'remedios|pia|cama-hospitalar t1|soro|cama-hospitalar', mid: null },
    consultorio: { name: 'Consultório', floor: 'e', light: 'fria', max: 7, back: 'maca|monitor|remedios|pia', right: 'arquivo|estante w2', mid: one('mesa-computador 0 1|cadeira 0.5 0 t3|cadeira 0.5 2 r2', 2, 3, { top: 2 }) },
    cirurgia: { name: 'Cirurgia', floor: 'e', light: 'fria', min: 5, back: 'estacao-medica|remedios|lavatorio*2|amostras', left: 'botijao*2|criogenica?', mid: sets('mesa-cirurgica 1 0|soro 0 0|monitor 2 0|braco-robotico 2 1|terminal 0 1', 4, 3) },
    exames: { name: 'Exames', floor: 'e', light: 'ciano', min: 5, back: 'estacao-medica|terminal|remedios|arquivo', mid: one('tomografo 0 0|monitor 2 0', 3, 3), front: 'biombo w2|cadeira-rodas?' },
    necroterio: { name: 'Necrotério', floor: 'e', light: 'fria', back: 'gavetas-frias w4|gavetas-frias w3', right: 'lavatorio|botijao', mid: sets(['maca 0 0', 'maca 0 0|corpo 0 0 t1'], 1, 2, { gap: 2 }) },
    farmacia: { name: 'Farmácia', sign: 3, floor: 'd', light: 'fria', back: 'remedios*4|geladeira|remedios*2', mid: lines('gondola', 3), front: 'balcao w2|terminal' },
    cela: { name: 'Cela', floor: 'a', light: 'fria', max: 6, door: 'cela', back: 'beliche|-|vaso-sanitario|pia', right: 'banco?', mid: null },
    guarda: { name: 'Guarda', floor: 'f', light: 'fria', back: 'guarda-roupa|suporte-armas w2|geladeira|arquivo', mid: one(['mesa 0 1 w2 t1|cadeira 0 0 t3|cadeira 1 2 r2 t3', TABLE2], 4, 3), right: 'tela w2|terminal' },
    monitoramento: { name: 'Monitoramento', floor: 'f', light: 'ciano', back: 'rack*1|tela w3 t1|tela w2 t1|rack', mid: one(['console 0 0 w4|cadeira 0 1 r2 t3|cadeira 2.5 1 r2 t3'], 4, 2, { top: 1 }), right: 'painel-eletrico|arquivo' },
    interrogatorio: { name: 'Interrogatório', floor: 'a', light: 'quente', max: 6, back: 'camera|tela w2', mid: one('mesa 0 1 w2 t1|cadeira 0.5 0 t3|cadeira 0.5 2 r2 t3', 2, 3, { top: 1 }), front: 'arquivo?' },
    arsenal: { name: 'Arsenal', floor: 'f', light: 'quente', door: 'blindada', back: 'suporte-armas w4|cofre|suporte-armas w2', left: 'suporte-armas w3', mid: sets(['caixa-metal 0 0 w2 t2|caixa-metal 0 1 t2|arma 1 1', 'caixa-metal 0 0 t2|caixa-metal 1 0 t2|caixa-metal 0 1 w2 t1'], 2, 2) },
    vestiario: { name: 'Vestiário', floor: 'd', light: 'fria', back: 'guarda-roupa*5', front: 'chuveiro*3|pia', mid: sets('banco 0 0', 2, 1, { top: 2, gap: 2 }) },
    chuveiros: { name: 'Chuveiros', floor: 'd', light: 'fria', back: 'chuveiro*8', front: 'pia*4', mid: sets('banco 0 0', 2, 1, { gap: 2 }) },
    alojamento: { name: 'Alojamento', floor: 'f', light: 'quente', min: 5, back: 'beliche|-|beliche t1|-|beliche|-|beliche t1|-|beliche', front: 'guarda-roupa|bau|guarda-roupa|bau|guarda-roupa', mid: sets(['mochila 0 0', 'mala 0 0 t1', 'cadeira 0 0 a40'], 1, 1, { gap: 3, top: 3 }) },
    comando: { name: 'Comando', floor: 'f', light: 'ciano', min: 6, back: 'rack|tela w5 t1|rack|painel-eletrico', mid: one('holoprojetor 1 1|console 0 0 w4 r2|cadeira 1.5 3.2 r2 t3|cadeira 0 1.5 r3 t3|cadeira 3 1.5 r1 t3', 4, 4, { top: 1 }), right: 'terminal t1|arquivo*2' },
    oficina: { name: 'Oficina', floor: 'a', light: 'quente', min: 5, back: 'solda|motor|estante w2 t1|pneus|caixa-metal', right: 'barril t1|pneus|barril t2', mid: one(['carro 0 0', 'moto 0 0|moto 2 0 t2|motor 1 1', 'mecha 0 0', 'carro 0 0 t3|motor 2 1'], 3, 3) },
    maquinas: { name: 'Máquinas', floor: 'f', light: 'quente', back: 'painel-eletrico|tubulacao w4|valvula|tubulacao w2 t1', mid: sets(['gerador 0 0|cabos 0 2', 'gerador 0 0 t1|barril 2 1 t2', 'gerador 0 0 t2|combustivel 2 0 w1 h2'], 3, 3) },
    agua: { name: 'Água', floor: 'f', light: 'ciano', back: 'tubulacao w5|valvula|tubulacao w2|valvula t1', mid: sets('caixa-dagua 0 0 w2 h2|valvula 2 0', 3, 2), right: 'painel-eletrico' },
    nucleo: { name: 'Núcleo', floor: 'g', light: 'ciano', min: 6, back: 'painel-eletrico|tubulacao w4 t1|painel-eletrico', mid: one('nucleo 1 1 w3 h3|faixa-perigo 1 0|faixa-perigo 1 4|faixa-perigo 0 1 r1|faixa-perigo 4 1 r1', 5, 5, { top: 1 }), front: 'console w2|console w2' },
    biblioteca: { name: 'Biblioteca', floor: 'i', light: 'quente', back: 'estante w4|estante w3 t1|estante w3', mid: lines('estante', 3), front: 'poltrona t1|planta|poltrona t2' },
    // comércio
    mercadinho: { name: 'Mercado', sign: 1, floor: 'd', light: 'fria', back: 'geladeira*4|venda|venda t1', mid: lines('gondola', 2), front: 'balcao w2|terminal|venda t2' },
    eletronicos: { name: 'Eletrônicos', sign: 4, floor: 'f', light: 'ciano', back: 'tela w3 t1|rack|tela w2|drone-desligado', mid: sets(['mesa-computador 0 0 T|mesa-computador 0 1 r2', 'mesa 0 0 w2 t1|drone-desligado 0 1|console 1 1', 'holoprojetor 0 0 T'], 2, 2, { top: 2, foot: 2, side: 0 }), front: 'balcao w2 t1|terminal' },
    roupas: { name: 'Roupas', floor: 'i', light: 'rosa', back: 'guarda-roupa*3|biombo w2 t2', mid: sets(['tapete 0 0 w3 h2 t4|poltrona 1 0 t4', 'gondola 0 0 w3|gondola 0 1 w3 r2'], 3, 2), front: 'balcao w2|planta' },
    lanchonete: { name: 'Lanchonete', sign: 5, floor: 'd', light: 'quente', back: 'geladeira|fogao*2|pia|bebidas w2', mid: all((s) => { const w = Math.max(2, s.W - 3); if (s.put('balcao', 0, 2, { w, h: 1 })) for (let u = 0; u < w; u += 2) s.put('banqueta', u, 3); }, sets(TABLE2, 4, 2, { top: 5, gap: 0 })) },
    armas: { name: 'Armas', floor: 'a', light: 'quente', back: 'suporte-armas w4|cofre|suporte-armas w2', mid: one('balcao 0 0 w4 t2|arma 1 0', 4, 1, { top: 2 }), front: 'caixa-metal t2|planta?|caixa-metal' },
    barbearia: { name: 'Implantes e tatuagem', sign: 3, floor: 'f', light: 'rosa', back: 'tela w2 t2|remedios|tela w2 t2|amostras', mid: sets('cadeira-implante 0 0|monitor 2 0', 3, 2), front: 'sofa w2 t4|planta' },
    // pedra antiga
    cripta: { name: 'Cripta', floor: 'j', light: 'fogo', back: 'tocha|-|-|teia w1 h1|-|tocha', mid: sets(['tumba 0 0', 'tumba 0 0 t1', 'tumba 0 0 t2'], 1, 2, { gap: 1, top: 1 }) },
    capela: { name: 'Capela', floor: 'j', light: 'fogo', min: 5, back: 'braseiro|-|altar|-|braseiro', mid: sets('banco 0 0', 2, 1, { top: 3, gap: 1 }) },
    tesouro: { name: 'Tesouro', floor: 'j', light: 'quente', max: 7, door: 'blindada', back: 'bau|cronos|bau|cofre|bau', right: 'caixa t1|mala', mid: one('tapete 0 0 w3 h2 t2|cronos 1 0.5', 3, 2) },
    ossario: { name: 'Ossário', floor: 'j', light: 'verde', back: 'tocha|ossada|ossada|teia w1 h1', mid: sets(['ossada 0 0', 'tumba-aberta 0 0', 'ossada 0 0 a40|sangue 1 1'], 2, 2) },
    masmorra: { name: 'Prisão', floor: 'j', light: 'fogo', back: 'tocha|cama w1 t4|-|tocha', mid: sets(['jaula 0 0 w2 h2', 'jaula 0 0 w2 h2|ossada 0 1'], 2, 2), front: 'barril|caixa t1' },
    salao: { name: 'Salão', floor: 'j', light: 'fogo', min: 6, back: 'estatua|-|braseiro|-|estatua t1', mid: sets(['pilar 0 0', 'pilar 0 0', 'braseiro 0 0'], 1, 1, { gap: 2, top: 2 }) },
    ritual: { name: 'Ritual', floor: 'j', light: 'roxa', min: 6, back: 'estatua t2|-|tocha|-|estatua t2', mid: one('portal 0 0', 3, 3, { top: 1 }) },
    // nave e estação
    ponte: { name: 'Ponte', floor: 'f', light: 'ciano', back: 'tela w3 t1|tela w3 t1', mid: one(['console 0 0 w4|cadeira 0 1 r2 t3|cadeira 3 1 r2 t3|holoprojetor 1 2'], 4, 4, { top: 1 }), right: 'terminal t1|rack', left: 'terminal|rack' },
    cabine: { name: 'Cabine', floor: 'f', light: 'quente', max: 6, back: 'capsula-dormir|guarda-roupa|capsula-dormir', right: 'mesa w1|cadeira', left: 'mala?|planta?', mid: one([TABLE2, 'tapete 0 0 w4 h2 T|poltrona 0 0.5 r3 T|poltrona 3 0.5 r1 T'], 4, 2, { top: 3 }) },
    carga: { name: 'Carga', floor: 'f', light: 'quente', min: 5, back: 'caixa-metal w2 t1|caixa-metal|barril t1', mid: sets(['conteiner 0 0 w2 h3', 'conteiner 0 0 w2 h3 t2', 'pilha-caixas 0 0|caixa 0 2|caixa-metal 1 2 t1'], 2, 3, { top: 1, foot: 0 }) },
    motores: { name: 'Motores', floor: 'g', light: 'ciano', min: 4, back: 'tubulacao w4 t1|valvula|painel-eletrico', mid: sets(['nucleo 0 0', 'gerador 0 0 t1', 'motor 0 0|motor 1 1|valvula 1 0'], 2, 2), front: 'console w2' },
    criogenia: { name: 'Criogenia', floor: 'e', light: 'ciano', back: 'criogenica|-|criogenica|-|criogenica|-|criogenica|-|criogenica', front: 'terminal|botijao|monitor', mid: null },
    horta: { name: 'Horta', floor: 'f', light: 'verde', back: 'tubulacao w4 t2|valvula|terminal', mid: lines('canteiro', 2) }
  };

  /* ---------- 4. PRÉDIOS DE CORREDOR ---------- */
  const storey = (f) => (f ? f + 'º andar' : 'Térreo');
  const lie = (o) => (o.cols >= o.rows ? [o.cols, o.rows, false] : [o.rows, o.cols, true]);
  // Monta os andares. draw(p, W, H, f, rnd) desenha deitado, com W >= H; se o mapa for em pé, o desenho é girado
  function floorsOf(o, draw, { down } = {}) {
    const [W, H, up] = lie(o);
    return Array.from({ length: o.floors || 1 }, (_, f) => [down ? 'Nível ' + (f + 1) : storey(f), () => {
      const p = plan(W, H);
      draw(p, W, H, f, randomFrom(o.seed * 31 + f * 977));
      trim(p);
      return up ? turned(p, 1) : p;
    }, down ? -1 - f : f]);
  }
  // Janelas de uma parede deitada (ou em pé, com tall): len casas a partir de x, y
  function glaze(p, x, y, len, tall) {
    const n = Math.max(1, Math.floor(len / 5));
    const size = clamp(Math.floor(len / n) - 2, 1, 3);
    for (let i = 0; i < n; i++) {
      const at = Math.floor(((i + 0.5) * len) / n - size / 2);
      const [a, b] = tall ? [x, y + at] : [x + at, y];
      const blind = Array.from({ length: size }, (_, k) => (tall ? [[a - 1, b + k], [a + 1, b + k]] : [[a + k, b - 1], [a + k, b + 1]])).some((two) => two.some((c) => isWall(p.at(...c))));
      if (!blind && len > 1) p.door(`janela ${a} ${b} w${size}`);
    }
  }
  // Porta de n casas. As que não crescem entram lado a lado
  function openDoor(p, id, x, y, n, tall) {
    if (n < 2 || ART.DOORS[id].grow) { p.door(`${id} ${x} ${y}${n > 1 ? ' w' + n : ''}${tall ? ' r1' : ''}`); return; }
    for (let i = 0; i < n; i++) p.door(`${id} ${tall ? x : x + i} ${tall ? y + i : y} r${tall ? 1 : 0}`);
  }
  // Sala inteira. As medidas contam as paredes. doors: [x, y, tamanho, porta], e sem o nome da porta ela já foi posta pela sala vizinha
  function chamber(p, look, id, x, y, w, h, back, doors, rnd) {
    const kit = ROOMS[id];
    p.room((kit.floor || look.hall) + look.wall, x, y, w, h, kit.name);
    if (look.cut) [[x, y, 1, 1], [x + w - 1, y, -1, 1], [x, y + h - 1, 1, -1], [x + w - 1, y + h - 1, -1, -1]].forEach(([a, b, dx, dy]) => p.fill('.', a, b, 1, 1).fill(look.wall, a + dx, b + dy, 1, 1)); // cantos cortados
    if (kit.glass) p.fill('G', x + 1, back ? y : y + h - 1, w - 2, 1);
    doors.forEach(([a, b, n, door]) => { if (door) openDoor(p, door, a, b, n, a === x || a === x + w - 1); });
    if (kit.bath && w >= 7 && h >= 7) washroom(p, look, x, back ? y : y + h - 4, w, doors[0][0] < x + w / 2, !back);
    furnish(p, kit, { x: x + 1, y: y + 1, w: w - 2, h: h - 2 }, back, doors.map(([a, b, n]) => (a === x || a === x + w - 1 ? [a, b, 1, n] : [a, b, n, 1])), rnd);
    lamp(p, x, y, w, h, kit.light);
  }
  // Banheiro de quarto, no canto da frente que fica longe da porta. low: a frente é a parede de baixo
  function washroom(p, look, x, y, w, right, low) {
    const a = right ? x + w - 4 : x;
    p.room('d' + look.wall, a, y, 4, 4);
    p.door('porta ' + (right ? a : a + 3) + ' ' + (low ? y + 1 : y + 2));
    const [u, v] = [right ? a + 2 : a + 1, low ? y + 2 : y + 1];
    const r = low ? ' r2' : '';
    p.put(`vaso-sanitario ${u} ${v}${r} | pia ${right ? u - 1 : u + 1} ${v}${r} | chuveiro ${u} ${low ? v - 1 : v + 1}${low ? '' : ' r2'}`).light([a + 2, y + 2, 2, 'fria', 0.6].join(' '));
  }
  /* Um corredor a cada 17 fileiras, com salas dos dois lados. spec:
       wall, hall    letras da parede e do piso do corredor · door: a porta das salas · closed: sem janelas
       lobby, lounge a sala da entrada, à esquerda, e a que fica no lugar dela nos outros andares
       rows          as fileiras de salas, que se alternam: [largura, saco]. 'sala+quarto' são duas salas ligadas por dentro
       upper         as fileiras dos outros andares · end: saco das salas grandes da ponta
       deco          o que encosta nas paredes do corredor */
  const DECO = 'planta?|-*3|banco?|-*2|lixeira?|-*3|planta?|-*4|venda?|-*3|bebedouro?|-*3|planta t1?|-*4|banco?|-*3|hidrante?|-*4|planta?';
  const aislesOf = (H) => Math.max(1, Math.floor((H + 7) / 17));
  const bayOf = (W, H, spec) => (spec.lobby && W >= 22 ? clamp(Math.round(W * 0.24), 8, 11) : aislesOf(H) > 1 ? 4 : 0); // onde começam as salas
  function stairwell(p, look, x, depth, f, floors, down) { // a escada que sobe e a que desce trocam de lado a cada andar
    p.room(look.hall + look.wall, x, 0, 7, depth);
    const at = (up) => x + 1 + 3 * ((up ? f : f + 1) % 2);
    if (f + 1 < floors) p.door('escada ' + at(true) + ' 1 ' + (down ? 'down' : 'up'));
    if (f) p.door('escada ' + at(false) + ' 1 ' + (down ? 'up' : 'down'));
    p.door(look.door + ' ' + (x + 3) + ' ' + (depth - 1)).name('Escadas', x, 0, 7, depth);
    p.put(`planta ${x + 1} ${depth - 2} | hidrante ${x + 5} ${depth - 2}`);
    lamp(p, x, 0, 7, depth, 'fria');
  }
  function wings(p, W, H, f, o, spec, rnd) {
    const floors = o.floors || 1;
    const n = aislesOf(H);
    const x0 = bayOf(W, H, spec);
    const lobby = spec.lobby && x0 > 4;
    const walls = Array.from({ length: n + 1 }, (_, i) => Math.floor(((H - 1) * i) / n)); // as paredes entre um corredor e outro
    const lines = (f && spec.upper) || spec.rows;
    const bags = lines.map(([, text]) => bagOf(rnd, text));
    const ends = spec.end && W - x0 >= 26 ? clamp(Math.round((W - x0) * 0.28), 8, 12) : 0;
    const endBag = ends && bagOf(rnd, spec.end);
    const right = W - 1 - ends;
    const wideDoor = ART.DOORS[spec.door].grow ? spec.door : 'automatica';
    const halls = [];
    p.room(spec.hall + spec.wall, 0, 0, W, H);
    for (let i = 0; i < n; i++) {
      const [top, low] = [walls[i], walls[i + 1]];
      const wide = low - top >= 16 ? 3 : 2;
      const cy = top + Math.floor((low - top + 1 - wide) / 2);
      const doors = [];
      halls.push([cy, wide, doors]);
      [[top, cy - top, 0], [cy + wide, low - cy - wide + 1, 2]].forEach(([y, h, back]) => {
        const k = (i * 2 + (back ? 1 : 0)) % lines.length;
        const front = back ? y : y + h - 1;
        let x = x0;
        if (!i && !back && floors > 1) { stairwell(p, spec, x, h, f, floors, spec.down); doors.push([x + 3, front]); x += 6; }
        let chain = []; // o que falta de um grupo de salas ligadas por dentro
        let inner = null; // a porta entre a sala anterior e esta
        const list = split(right - x, lines[k][0], Math.min(5, lines[k][0]), rnd);
        list.forEach((w, j) => {
          if (!chain.length) chain = bags[k]((id) => { const kit = ROOMS[id.split('+')[0]]; return w - 1 >= (kit.min || 3) && w - 1 <= (kit.max || 99) && (!id.includes('+') || j + 1 < list.length); }).split('+');
          const id = chain.shift();
          const own = ROOMS[id].door || spec.door;
          const size = w > 9 && ART.DOORS[own].grow ? 2 : 1;
          const at = ROOMS[id].bath ? rnd.pick([1, w - size]) : rnd.int(1, w - size); // com banheiro na frente, a porta fica numa ponta
          const mine = inner ? [inner] : [[x + at, front, size, own]];
          if (!inner) doors.push(mine[0]);
          inner = chain.length && j + 1 < list.length ? [x + w, y + 1 + Math.floor((h - 2) / 2), 1, 'porta'] : null;
          chamber(p, spec, id, x, y, w + 1, h, back, mine.concat(inner ? [inner] : []), rnd);
          if (inner) inner = inner.slice(0, 3);
          if (!spec.closed && (back ? low === H - 1 : !top)) glaze(p, x + 1, back ? H - 1 : 0, w - 1);
          x += w;
        });
      });
      if (ends) { // uma sala, ou duas quando o prédio é alto
        const cut = low - top >= 16 ? [[top, cy + 1, cy], [cy + 1, low, cy + 2]] : [[top, low, cy]];
        doors.push([right, cy, 1]);
        cut.forEach(([a, b, y]) => {
          const id = endBag((k) => b - a - 1 >= (ROOMS[k].min || 3));
          chamber(p, spec, id, right, a, ends + 1, b - a + 1, 1, [[right, y, cut.length > 1 ? 1 : wide, ROOMS[id].door || wideDoor]], rnd);
          if (!spec.closed) glaze(p, W - 1, a + 1, b - a - 1, true);
        });
      }
    }
    const middle = halls[Math.floor(n / 2)];
    if (lobby) {
      const id = f ? spec.lounge : spec.lobby;
      const y = Math.floor((H - 2) / 2);
      const doors = halls.map(([cy, wide]) => [x0, cy, wide, f || !spec.gate ? 'automatica' : spec.gate]);
      const lift = floors > 2 ? [[x0 - 2, H - 1, 2]] : [];
      chamber(p, spec, id, 0, 0, x0 + 1, H, 1, doors.concat(f ? [] : [[0, y, 2, spec.entrance || 'automatica']], lift), rnd);
      if (floors > 2) p.door('elevador ' + (x0 - 2) + ' ' + (H - 3));
      if (!spec.closed) [[1, f ? H - 2 : y - 2], [y + 3, f ? 0 : H - 4 - y]].forEach(([at, len]) => { if (len > 2) glaze(p, 0, at, len, true); });
    }
    halls.forEach(([cy, wide, doors], i) => {
      const x = lobby ? x0 + 1 : 1;
      if (wide > 2) furnish(p, { back: spec.deco || DECO, front: spec.deco || DECO }, { x, y: cy, w: right - x, h: wide }, 0, doors.map(([a, b, s = 1]) => (a === right ? [a, b, 1, 3] : [a, b, s, 1])), rnd);
      for (let a = x + 3; a < right - 1; a += 8) p.light([a, cy + wide / 2, 5, spec.light || 'fria', 0.55].join(' '));
      if (!i) p.name('Corredor', x, cy, right - x, wide);
      if (!ends && !spec.closed) { if (f || i) glaze(p, W - 1, cy, wide, true); else p.door('porta ' + (W - 1) + ' ' + (cy + 1)); }
    });
    if (n > 1 && !lobby) for (let y = 4; y < H - 2; y += 9) p.light([2.5, y, 5, spec.light || 'fria', 0.55].join(' '));
    const y = lobby ? Math.floor((H - 2) / 2) : middle[0];
    if (!f) { if (!lobby) p.door((spec.entrance || 'automatica') + ' 0 ' + y + ' w2'); p.entry('1 ' + y + ' Entrada'); }
    openWays(p, lobby ? [1, y] : [x0 + 1, middle[0]]);
  }
  const building = (spec) => (o) => floorsOf(o, (p, W, H, f, rnd) => wings(p, W, H, f, o, typeof spec === 'function' ? spec(o) : spec, rnd), typeof spec === 'function' ? spec(o) : spec);

  /* ---------- 5. SALÕES ----------
     Um salão com a frente para baixo, salas pequenas no fundo e calçada na entrada. Nos outros andares, corredor. */
  Object.assign(ROOMS, {
    bar: { name: 'Bar', sign: 0, min: 8, floor: 'i', light: 'quente', mid(s) {
      const w = clamp(Math.floor(s.W * 0.42), 4, 9);
      s.put('bebidas', 0, 0, { w: w - 1, h: 1 }); s.put('geladeira', w - 1, 0);
      if (s.put('balcao', 0, 2, { w, h: 1 })) for (let u = 0; u < w; u++) s.put('banqueta', u, 3, { tint: 1 });
      if (s.W - w > 9) s.group('sinuca 0 0', s.W - 4, 1);
      s.wall('jukebox|-*3|venda?', 1);
      sets([TABLE2], 4, 3, { top: 1, foot: s.H - 4, left: w + 1, right: 5, gap: 0 })(s);
      sets([TABLE4, TABLE4, LOUNGE[0], TABLE4], 4, 4, { top: s.H < 10 ? 4 : 5, foot: 0, gap: 1 })(s);
      s.wall('planta?|-*6|planta?', 3);
    } },
    boate: { name: 'Pista', min: 8, floor: 'f', light: 'rosa', mid(s) {
      const w = clamp(Math.floor(s.W * 0.4), 5, 9);
      const u = Math.floor((s.W - w) / 2);
      s.put('tapete', u, 0, { w, h: 2, tint: 4 }); s.put('console', u + Math.floor(w / 2) - 1, 1, { w: 2, h: 1, rot: 180 }); s.put('neon', u, 0, { tint: 4 }); s.put('neon', u + w - 2, 0, { tint: 2 });
      for (let v = 3; v + 2 <= s.H - 2; v += 3) for (let a = 0; a + 2 <= w; a += 3) s.put('holoprojetor', u + a, v, { tint: ((a + v) / 3) % 3 });
      s.put('balcao', 0, 3, { w: Math.min(6, s.H - 4), h: 1, rot: 90, tint: 1 }); s.wall('bebidas w3', 3);
      sets(['sofa 0 0 w3 r3 t4|mesa 1.2 1 w1 t3', 'sofa 0 0 w3 r3 t2|mesa 1.2 1 w1 t1'], 3, 3, { top: 2, side: 0 })(s);
    } },
    restaurante: { name: 'Restaurante', sign: 5, min: 7, floor: 'd', light: 'quente', mid: all((s) => { const w = clamp(Math.floor(s.W * 0.3), 3, 6); if (s.put('balcao', s.W - w, 2, { w, h: 1, tint: 2 })) s.put('terminal', s.W - w - 1, 2); s.wall('planta|-|bebidas w2|venda?', 0); }, sets([TABLE4, TABLE4, LONG], 4, 4, { top: 4, gap: 1 })), front: 'planta|-*4|planta?|-*5|planta' },
    galpao: { name: 'Galpão', min: 8, floor: 'a', light: 'quente', mid(s) {
      const aisle = Math.floor(s.W / 2);
      for (let v = 1; v < s.H - 3; v += 3) { s.put('estante', 1, v, { w: Math.max(2, aisle - 3), h: 1, tint: 1 }); s.put('estante', 1, v + 1, { w: Math.max(2, aisle - 3), h: 1, tint: 1, rot: 180 }); }
      s.put('empilhadeira', aisle - 1, Math.floor(s.H / 2));
      sets(['conteiner 0 0', 'conteiner 0 0 t2', 'conteiner 0 0 t1', 'pilha-caixas 0 0|pilha-caixas 0 2', 'caixa-metal 0 0 w2 t1|caixa 0 1|caixa-metal 0 2 w2 t3|caixa 1 1 t1'], 2, 4, { top: 1, foot: 1, gap: 1 })(s);
      s.put('faixa-perigo', aisle - 1, s.H - 1, { w: 4, h: 1 });
    } },
    montagem: { name: 'Montagem', min: 10, floor: 'f', light: 'fria', mid(s) {
      for (let v = 3; v + 2 < s.H; v += 5) { // uma linha a cada 5 casas, com passagem nas duas pontas
        const w = s.W - 11;
        s.put('prensa', 2, v - 1);
        s.put('esteira', 5, v, { w, h: 1 });
        for (let u = 6; u + 2 < 5 + w; u += 5) { s.put(s.rnd.pick(['braco-robotico', 'braco-robotico', 'solda']), u, v + 1, { rot: 180 }); s.put(s.rnd.pick(['caixa-metal', 'console', 'motor']), u + 3, v + 1); }
        s.put('pilha-caixas', s.W - 6, v);
      }
    } },
    estar: { name: 'Sala', min: 8, floor: 'i', light: 'quente', mid(s) {
      s.group(s.rnd.pick(LOUNGE), 0, s.H - 4);
      s.group(TABLE4, s.W - 5, s.H - 5);
      s.wall('estante w3|televisao|planta|-|jukebox?|mesa w2|planta', 0);
      s.wall('planta?|-*4|mala?', 1);
    } },
    nave: { name: 'Nave', min: 10, floor: 'j', light: 'fogo', mid(s) {
      const c = Math.floor(s.W / 2);
      s.put('altar', c - 1, 1); s.put('braseiro', c - 3, 1); s.put('braseiro', c + 3, 1); s.put('estatua', 1, 0); s.put('estatua', s.W - 3, 0, { tint: 1 });
      s.put('tapete', c - 1, 3, { w: s.H - 4, h: 3, rot: 90, tint: 2 });
      for (let v = 4; v < s.H - 1; v += 2) [[c - 5, 4], [c + 2, 4]].forEach(([u, n]) => { for (let a = 0; a < n; a += 2) s.put('banco', u + a, v, { rot: 180 }); });
      for (let v = 3; v < s.H; v += 4) { s.put('pilar', 1, v); s.put('pilar', s.W - 2, v); s.put('tocha', 0, v + 1, { rot: 270 }); s.put('tocha', s.W - 1, v + 1, { rot: 90 }); }
    } }
  });
  const SIDEWALK = { back: 'planta?|-*2|lixeira|-*3|venda?|-*2|banco?|-*3|planta t1?|-*3|lixeira?|-*3|venda t1?', front: 'poste r2|-*3|hidrante?|-*4|poste r2 t1|-*2|banco?|-*4|poste r2|-*3|moto r1?|-*3|poste r2 t1' };
  const GARDEN = { back: 'arbusto?|-*2|canteiro w3|-*2|arbusto t1?|-*2|canteiro w3|-*3|arbusto', front: 'arvore|-*3|arbusto?|-*3|banco?|-*2|arvore t1|-*4|lixeira?|-*2|arvore' };
  /* spec: wall, floor (do salão), door, main (a sala do salão), rows: [largura, saco] das salas do fundo,
     upper, hall e deco para os outros andares, gate: a porta da frente; garden: jardim no lugar da calçada */
  function hallway(p, W, H, f, o, spec, rnd) {
    const yard = 3;
    const B = H - 1 - yard; // a parede da frente
    const floors = o.floors || 1;
    if (f) { wings(p, W, B + 1, f, o, Object.assign({}, spec, { rows: spec.upper, lobby: '' }), rnd); return; }
    const kit = ROOMS[spec.main];
    const look = { wall: spec.wall, hall: kit.floor, door: spec.door };
    const deep = clamp(Math.round(B * 0.3), 4, 6); // salas do fundo, por dentro
    const back = [];
    p.fill(spec.garden ? 'n' : 'c', 0, B + 1, W, yard).room(kit.floor + spec.wall, 0, 0, W, B + 1, kit.name || '');
    const bag = bagOf(rnd, spec.rows[0][1]);
    const strip = (from, to) => split(to - from, spec.rows[0][0], 5, rnd).reduce((x, w) => {
      const id = bag((k) => w - 1 >= (ROOMS[k].min || 3) && w - 1 <= (ROOMS[k].max || 99));
      const at = [x + rnd.int(1, w - 1), deep + 1, 1, ROOMS[id].door || spec.door];
      chamber(p, look, id, x, 0, w + 1, deep + 2, 0, [at], rnd);
      if (!spec.closed) glaze(p, x + 1, 0, w - 1);
      back.push(at.slice(0, 2));
      return x + w;
    }, from);
    let x = 0;
    if (floors > 1) { // no mesmo lugar em que o corredor de cima tem a escada
      x = bayOf(W, B + 1, Object.assign({}, spec, { lobby: '' }));
      if (x) strip(0, x + 0);
      stairwell(p, look, x, deep + 2, 0, floors);
      back.push([x + 3, deep + 1]);
      x += 6;
    }
    strip(x, W - 1);
    const e = Math.floor(W / 2) - 1;
    const gates = spec.garage ? [[Math.max(2, Math.floor(W * 0.2)), 4, 'garagem'], [Math.floor(W * 0.72), 1, spec.door]] : [[e, 2, spec.gate || 'automatica']];
    gates.forEach(([a, n, door]) => openDoor(p, door, a, B, n));
    if (!spec.garage) { glaze(p, 1, B, e - 2); glaze(p, e + 3, B, W - e - 4); }
    furnish(p, kit, { x: 1, y: deep + 2, w: W - 2, h: B - deep - 2 }, 0, back.concat(gates.map(([a, n]) => [a, B, n, 1])), rnd);
    const step = Math.max(6, Math.round((W - 2) / Math.max(1, Math.round((W - 2) / 9))));
    for (let a = 1 + step / 2; a < W - 1; a += step) p.light([a, (deep + 2 + B) / 2, Math.min(8, Math.max(5, B - deep)), kit.light, 0.7].join(' '));
    if (spec.sign !== undefined) p.put(`neon ${e + 3} ${B + 1} t${spec.sign}`);
    if (spec.garden) gates.forEach(([a, n]) => p.fill('c', a, B + 1, n, yard));
    furnish(p, spec.garden ? GARDEN : SIDEWALK, { x: 0, y: B + 1, w: W, h: yard }, 0, gates.flatMap(([a, n]) => [[a, B, n, 1], [a, H, n, 1]]), rnd);
    p.entry((gates[0][0] + (gates[0][1] > 2 ? 1 : 0)) + ' ' + (B + 1) + ' Entrada');
    openWays(p, [gates[0][0], B + 1]);
  }
  const salon = (spec) => (o) => { const now = typeof spec === 'function' ? spec(o) : spec; return floorsOf(o, (p, W, H, f, rnd) => hallway(p, W, H, f, o, now, rnd)); };

  /* ---------- 6. AO AR LIVRE ---------- */
  const span = (a, b) => ({ from: a, to: b, size: b - a });
  // Rua de ponta a ponta, com prédios, becos e vagas dos dois lados. spec: shops (saco de salas da frente), back (dos fundos), walls
  function street(p, W, H, spec, rnd) {
    const lane = H >= 26 ? 8 : 6;
    const walk = H >= 22 ? 3 : 2;
    const ry = Math.floor((H - lane) / 2);
    const cross = W >= 44 ? Math.floor(W / 2) - 3 + rnd.int(-4, 4) : 0; // a rua que corta esta
    const parts = cross ? [span(0, cross - walk), span(cross + 6 + walk, W)] : [span(0, W)];
    const front = bagOf(rnd, spec.shops);
    const rear = bagOf(rnd, spec.back);
    const zebra = cross ? [cross - 3, cross + 7] : [Math.floor(W * 0.5) + rnd.int(-3, 3)];
    p.fill('c', 0, 0, W, H).fill('b', 0, ry, W, lane);
    if (cross) p.fill('b', cross, 0, 6, H);
    [[0, ry - walk, 0], [ry + lane + walk, H - ry - lane - walk, 2]].forEach(([y, deep, back]) => {
      const edge = back ? y : y + deep - 1; // a fileira das fachadas
      parts.forEach((q) => {
        const doors = [];
        let side = null; // a sala dos fundos do prédio anterior: ganha uma porta para o beco
        for (let x = q.from, last = ''; q.to - x >= 4;) {
          const left = q.to - x;
          let kind = !last || last !== 'shop' ? 'shop' : rnd.pick(['shop', 'shop', 'shop', 'alley', 'alley', 'lot']);
          let w = kind === 'shop' ? rnd.int(8, 12) : kind === 'alley' ? rnd.int(2, 3) : rnd.int(5, 8);
          if (left - w < 7) { w = left; if (left > 14) w = left >> 1; else if (left > 3) kind = left < 6 ? 'lot' : 'shop'; }
          if (kind === 'shop') {
            const look = { wall: rnd.pick(spec.walls), hall: 'd', door: 'porta' };
            const room = deep >= 10 ? rnd.int(4, 5) : 0; // sala dos fundos
            const cut = back ? y + deep - 1 - room : y + room; // a parede entre as duas
            const id = front((k) => w - 2 >= (ROOMS[k].min || 3) && w - 2 <= (ROOMS[k].max || 99));
            const door = [x + rnd.int(2, w - 4), edge, 2, id === 'oficina' ? 'garagem' : 'automatica'];
            const inner = room ? [[x + rnd.int(1, w - 2), cut, 1, 'porta']] : [];
            if (id === 'oficina') { door[0] = x + 2; door[2] = Math.min(4, w - 4); }
            if (room) chamber(p, look, rear((k) => w - 2 >= (ROOMS[k].min || 3)), x, back ? cut : y, w, room + 1, back, [inner[0]], rnd);
            chamber(p, look, id, x, back ? y : cut, w, deep - room, back, [door].concat(inner.map((d) => d.slice(0, 3))), rnd);
            glaze(p, x + 1, edge, door[0] - x - 2); glaze(p, door[0] + door[2] + 1, edge, x + w - door[0] - door[2] - 2);
            if (!back && ROOMS[id].sign !== undefined && door[0] + 4 < x + w) p.put(`neon ${door[0] + door[2]} ${edge + 1} t${ROOMS[id].sign}`);
            if (last === 'alley' && room) p.door(`porta ${x} ${back ? cut + 2 : y + 2}`);
            doors.push([door[0], edge, door[2], 1]);
            side = room ? [x + w - 1, back ? cut + 2 : y + 2] : null;
          } else if (kind === 'alley') {
            p.fill('b', x, y, w, deep);
            if (side) p.door(`porta ${side[0]} ${side[1]}`);
            space(p, { x, y, w, h: deep }, back, [], rnd).wall(rnd.pick(['cacamba w2|-|lixeira', 'caixa*2|barril-chamas', 'pneus|lixeira|cabos w2']), 0);
            p.scatter(['caixa', 'lixeira t1', 'cabos', 'barril t2', 'pneus', 'caixa t1'], Math.ceil(deep / 4), rnd.int(1, 999), 'b', [x, y, w, deep]);
            p.light([x + w / 2, y + deep / 2, 4, rnd.pick(['quente', 'rosa', 'ciano']), 0.55].join(' '));
          } else {
            const s = space(p, { x, y, w, h: deep }, back, [], rnd);
            if (rnd.chance(0.5)) { p.fill('b', x, y, w, deep); for (let v = 1; v + 3 <= deep; v += 4) for (let u = 0; u + 2 <= w; u += 3) if (rnd.chance(0.7)) s.put(rnd.pick(['carro', 'carro', 'moto']), u, v, { rot: 180 * rnd.int(0, 1), tint: rnd.int(0, 3) }); s.wall('poste', 0); } else { p.fill('n', x, y + (back ? 1 : 0), w, deep - 1); s.wall('arvore|-|arvore t1|arbusto', 0); sets(['banco 0 0', 'barraca-comida 0 0 T', 'arvore 0 0', 'fonte 0 0 w2 h2'], 2, 2, { top: 3 })(s); p.light([x + w / 2, y + deep / 2, 5, 'fria', 0.55].join(' ')); }
          }
          last = kind;
          x += w;
        }
        // calçada: o que fica junto dos prédios e o que fica no meio-fio
        const y0 = back ? ry + lane : ry - walk;
        const stops = doors.concat(zebra.map((a) => [a, back ? ry + lane - 1 : ry, 3, 1]));
        furnish(p, { back: 'lixeira?|-*3|planta?|-*2|venda? T|-*3|banco?|-*2|caixa?|-*3|lixeira t1?|-*4|venda?|-*3|planta?|-*3|banco?', front: 'poste|-*5|hidrante?|-*2|poste t1|-*2|ponto-onibus?|-*3|poste|-*2|moto r1? T|-*4|poste t1|-*3|lixeira?|-*3|poste|-*4|cone?|poste' }, { x: q.from, y: y0, w: q.size, h: walk }, back, stops, rnd);
        if (cross) p.put(`semaforo ${q.from ? q.from - 1 : q.to} ${back ? ry + lane : ry - 2}${back ? '' : ' r2'}`);
      });
    });
    // pista: faixas, travessias, carros nos dois sentidos e bueiros
    parts.forEach((q) => p.put(`faixa-pista ${q.from + (q.from ? 1 : 0)} ${ry + lane / 2 - 0.5} w${q.size - 1} h1`));
    zebra.forEach((x) => p.put(`faixa-pedestres ${x} ${ry} w2 h${lane}`));
    if (cross) p.put([[ry - 3, 0, ry - 4], [ry + lane + 1, ry + lane + 4, H - ry - lane - 4]].filter((q) => q[2] > 1).map(([zy, y, len]) => `faixa-pedestres ${cross} ${zy} r1 h6 | faixa-pista ${cross + 2.5} ${y} r1 w${len} h1`).join('|'));
    const crossing = zebra.map((x) => ({ x, y: ry, w: 2, h: lane })).concat(cross ? [{ x: cross, y: ry, w: 6, h: lane }] : []);
    [[ry, 1], [ry + lane - 2, 3], [ry + lane / 2 - 2, 1], [ry + lane / 2, 3]].slice(0, lane > 6 ? 4 : 2).forEach(([y, turn], i) => {
      const s = space(p, { x: 0, y, w: W, h: 2 }, 0, crossing, rnd);
      for (let x = rnd.int(0, 5); x + 4 < W; x += rnd.int(4, i < 2 ? 9 : 18)) if (rnd.chance(0.75)) s.put(...rnd.pick([['carro'], ['carro'], ['carro'], ['van'], ['moto']]), x, 0, { rot: turn * 90, tint: rnd.int(0, 3) });
    });
    for (let x = rnd.int(4, 9); x < W; x += rnd.int(11, 17)) if (p.free(x, ry + lane / 2, 1, 1, 'b')) p.put(`bueiro ${x} ${ry + lane / 2}`);
    p.entry(`0 ${ry + 1} Entrada | ${W - 1} ${ry + lane - 2} Saída`);
    openWays(p, [0, ry + lane / 2]);
  }

  // Põe em x, y uma peça escrita sem lugar ('caixa w2 t1'), se couber ali
  function drop(p, text, x, y, on, rot = 0) {
    const [id, ...rest] = text.split(' ');
    const it = M.pieceItem(id, false, Object.assign({ rot }, options(rest)));
    return p.free(x, y, ...M.spanOf(it), on) && Boolean(p.add(it, x, y));
  }
  // Espalha até encher: uma peça a cada "each" casas livres da área, sem repetir o lugar
  const strew = (p, list, each, rnd, on, area) => p.scatter(list, Math.round((area ? area[2] * area[3] : p.cols * p.rows) / each), rnd.int(1, 99999), on, area);
  // Fecha as beiradas com mato ou rocha: manchas da parede wall encostadas nas bordas, com as saídas livres
  function rim(p, wall, on, rnd, gaps) {
    const [W, H] = [p.cols, p.rows];
    const depth = Array.from({ length: 4 }, () => rnd.next() * 6.3);
    p.each(0, 0, W, H, (x, y) => {
      if (!on.includes(p.at(x, y)) || gaps.some(([a, b, r]) => Math.hypot(x - a, y - b) < r)) return;
      const wave = (k, at) => 1.3 + Math.sin(at * 0.55 + depth[k]) * 0.9 + Math.sin(at * 0.21 + depth[k] * 2) * 1.1;
      if (x < wave(0, y) || y < wave(1, x) || W - 1 - x < wave(2, y) || H - 1 - y < wave(3, x)) p.g[y][x] = wall;
    });
  }
  // O que ficou cercado de parede, sem caminho até a casa from, vira parede também
  function seal(p, wall, from) {
    const seen = new Uint8Array(p.cols * p.rows);
    const todo = [from];
    seen[from[0] + from[1] * p.cols] = 1;
    while (todo.length) {
      const [x, y] = todo.pop();
      SIDES.forEach(([dx, dy]) => { const [a, b] = [x + dx, y + dy]; const at = a + b * p.cols; if (isFloor(p.at(a, b)) && !seen[at]) { seen[at] = 1; todo.push([a, b]); } });
    }
    p.each(0, 0, p.cols, p.rows, (x, y) => { if (isFloor(p.g[y][x]) && !seen[x + y * p.cols]) p.g[y][x] = wall; });
  }
  // Trilha de ponta a ponta. Devolve as alturas em que ela entra e sai
  function path(p, ch, wide, rnd, on) {
    const [W, H] = [p.cols, p.rows];
    const [a, b] = [rnd.int(Math.floor(H * 0.3), Math.floor(H * 0.7)), rnd.int(Math.floor(H * 0.3), Math.floor(H * 0.7))];
    const bend = (k) => clamp(Math.round(H / 2 + (rnd.next() - 0.5) * H * 0.5), 3, H - 4) + k;
    p.trail(ch, [-1, a + 0.5, W * 0.3, bend(0), W * 0.65, bend(0), W + 1, b + 0.5], wide, rnd.int(1, 99), on);
    return [a, b];
  }
  function river(p, rnd, on) { // rio em pé, fundo no meio, com uma ponte de tábuas onde a trilha passa
    const x = Math.round(p.cols * (0.35 + rnd.next() * 0.3));
    const pts = [x, -1, x + rnd.int(-3, 3), p.rows * 0.35, x + rnd.int(-4, 4), p.rows * 0.7, x + rnd.int(-2, 2), p.rows + 1];
    const seed = rnd.int(1, 99);
    p.trail('o', pts, 5, seed, on).trail('p', pts, 2.4, seed, 'o');
  }
  // Tudo o que é ponto de encontro num terreno: devolve um lugar livre de w × h, longe das bordas
  function spot(p, w, h, on, rnd) {
    for (let i = 0; i < 200; i++) { const [x, y] = [rnd.int(2, Math.max(2, p.cols - w - 2)), rnd.int(2, Math.max(2, p.rows - h - 2))]; if (p.free(x, y, w, h, on)) return [x, y]; }
    return null;
  }
  const CAMP = { // acampamentos pequenos, para pôr no meio de um terreno
    viajantes: 'fogueira 3 3|acampamento 0 0|acampamento 5 0 t1|acampamento 0 5 t2|tronco 5 5 w2|mochila 2 2|caixa 6 3|barril 0 3|lanterna 4 2',
    queda: 'destrocos-nave 1 1|explosao 5 0|corpo 0 5|mala 6 3 t1|cabos 2 6|sucata 6 5 w1 h1|barril 0 0',
    ossos: 'ossada 1 1|ossada 4 3 a40|pedregulho 0 4|pedregulho 5 0 t1|cristal-apagado 3 0|teia 4 5'
  };
  const moved = (text, x, y) => words(text).map(([id, a, b, ...rest]) => [id, Number(a) + x, Number(b) + y, ...rest].join(' ')).join('|');
  // Guarda uma área enquanto fn espalha o resto, para nada crescer no meio dela
  function holding(p, areas, fn) {
    const holds = areas.map(([x, y, w, h]) => ({ k: 'hold', x: x + w / 2, y: y + h / 2, w, h }));
    p.items.push(...holds);
    fn();
    holds.forEach((it) => p.items.splice(p.items.indexOf(it), 1));
  }
  function setCamp(p, id, on, rnd) { // devolve a área ocupada
    const at = spot(p, 7, 7, on, rnd);
    if (!at) return [];
    p.put(moved(CAMP[id], ...at));
    if (id === 'viajantes') p.light([at[0] + 3.5, at[1] + 3.5, 6, 'fogo', 0.7].join(' '));
    return [[at[0], at[1], 7, 7]];
  }

  const LANDS = {
    mata: { base: 'n', soil: 'l', rim: 'L', trees: ['arvore', 'arvore t1', 'arvore w3 h3', 'arvore t1 w3 h3', 'arvore'], small: ['arbusto', 'arbusto t1', 'cogumelos', 'pedra t1', 'tronco', 'pedregulho t1', 'arbusto'], tree: 13 },
    pantano: { base: 'n', soil: 'l', rim: 'L', trees: ['arvore-seca', 'arvore t2', 'arvore-seca', 'cipo'], small: ['cogumelos t1', 'cogumelos t2', 'tronco', 'arbusto t2', 'ossada', 'cipo w2 h1'], tree: 20, pools: 6 },
    seco: { base: 'l', soil: 'm', rim: 'F', trees: ['arvore-seca', 'arvore-seca w3 h3', 'arvore t2'], small: ['pedra', 'arbusto t2', 'tronco', 'pedregulho', 'ossada', 'pedra t2'], tree: 20 },
    dunas: { base: 'm', soil: 'l', rim: 'F', trees: ['pedregulho t2', 'pedregulho t2 w3 h3', 'arvore-seca'], small: ['pedra t2', 'pedra t2', 'ossada', 'arbusto t2', 'pedra'], tree: 46 },
    canion: { base: 'm', soil: 'k', rim: 'F', trees: ['pedregulho', 'pedregulho t2 w3 h3', 'pedregulho t2'], small: ['pedra', 'pedra t2', 'ossada', 'cristal-apagado'], tree: 40, walls: true },
    campo: { base: 'n', soil: 'l', rim: 'n', trees: ['arvore', 'arvore t1'], small: ['arbusto', 'pedra', 'arbusto t1', 'pedra t1'], tree: 60 }
  };
  // Mata, pântano, deserto e parecidos: uma trilha, manchas de solo, árvores ou pedras e um lugar de interesse
  function land(p, W, H, o, rnd) {
    const q = LANDS[o.kind];
    const on = q.base + q.soil;
    p.fill(q.base, 0, 0, W, H);
    const area = W * H;
    for (let i = 0; i < area / 130; i++) p.patch(q.soil, rnd.int(0, W), rnd.int(0, H), rnd.int(2, 5), rnd.int(1, 3), rnd.int(1, 99));
    if (q.walls) for (let i = 0; i < area / 90; i++) { const y = rnd.chance(0.5) ? rnd.int(0, Math.floor(H * 0.28)) : rnd.int(Math.ceil(H * 0.72), H); p.patch('F', rnd.int(0, W), y, rnd.int(3, 6), rnd.int(2, 4), rnd.int(1, 99)); }
    for (let i = 0; i < (q.pools ? area / 110 : 0); i++) { const [x, y, a, b, k] = [rnd.int(2, W - 2), rnd.int(2, H - 2), rnd.int(2, 5), rnd.int(2, 3), rnd.int(1, 99)]; p.patch('o', x, y, a, b, k); if (a > 3) p.patch('p', x, y, a / 2, b / 2, k, 'o'); }
    if (o.water) { if (q.base === 'm') { const [x, y] = [rnd.int(8, W - 8), rnd.int(6, H - 6)]; p.patch('n', x, y, 6, 4.4, 3).patch('o', x, y, 4, 2.7, 3).patch('p', x, y, 2, 1.2, 3); p.scatter(['arvore', 'arbusto', 'arvore t1', 'arbusto t1'], 9, rnd.int(1, 999), 'n', [Math.max(0, x - 8), Math.max(0, y - 6), 16, 12]); } else river(p, rnd); }
    const wet = p.g.map((r) => r.slice());
    const [a, b] = path(p, q.soil === q.base ? 'l' : q.soil, 2.6, rnd);
    p.each(0, 0, W, H, (x, y) => { if ('op'.includes(wet[y][x]) && p.g[y][x] !== wet[y][x]) p.g[y][x] = o.kind === 'pantano' || q.base !== 'm' ? 'i' : 'o'; });
    if (q.rim !== q.base) rim(p, q.rim, on + 'F', rnd, [[0, a, 4], [W - 1, b, 4]]);
    if (!isFloor(p.g[a][0])) p.g[a][0] = q.soil;
    if (q.rim !== q.base) seal(p, q.rim, [0, a]);
    const camp = area > 420 ? setCamp(p, rnd.pick(q.base === 'm' ? ['queda', 'ossos', 'viajantes'] : ['viajantes', 'viajantes', 'ossos']), on, rnd) : [];
    holding(p, camp, () => { strew(p, q.trees, q.tree, rnd, q.base); strew(p, q.small, 22, rnd, on); });
    p.entry(`0 ${a} Entrada | ${W - 1} ${b} Saída`);
    openWays(p, [0, a]);
  }

  // Virado para o meio: a frente de uma peça em x, y olha para o centro
  const facing = (x, y, cx, cy) => (Math.abs(x - cx) > Math.abs(y - cy) ? (x < cx ? 3 : 1) : y < cy ? 0 : 2);
  const TENTS = {
    viajantes: { base: 'n', soil: 'l', tents: ['tenda', 'tenda t1', 'acampamento', 'acampamento t1', 'trailer'], goods: ['caixa', 'barril', 'mochila', 'mala', 'banco', 'pilha-caixas', 'tronco'], out: LANDS.mata },
    militar: { base: 'l', soil: 'k', tents: ['tenda t2', 'tenda t2', 'tenda t3'], goods: ['caixa-metal t2', 'caixa-metal', 'suporte-armas w2', 'pilha-caixas', 'barril t1', 'gerador', 'antena', 'caixa t1 w2'], out: LANDS.seco, fence: 'I' },
    refugiados: { base: 'a', soil: 't', tents: ['acampamento', 'acampamento t1', 'acampamento t2', 'tenda t1', 'barraca-comida'], goods: ['barril-chamas', 'caixa', 'mala t1', 'mochila', 'lixeira', 'banco', 'caixa t1', 'cama w1 T'], out: { trees: ['sucata', 'pneus', 'carro t2', 'bloco w2'], small: ['pedra', 'lixeira t1', 'cabos', 'pneus', 'caixa'], tree: 40 } }
  };
  // Barracas em roda, viradas para a fogueira. O militar tem cerca, torres e portão
  function tents(p, W, H, o, rnd) {
    const q = TENTS[o.kind];
    const [cx, cy] = [Math.floor(W / 2), Math.floor(H / 2)];
    p.fill(q.base, 0, 0, W, H);
    for (let i = 0; i < (W * H) / 150; i++) p.patch(q.soil, rnd.int(0, W), rnd.int(0, H), rnd.int(2, 4), rnd.int(1, 3), rnd.int(1, 99));
    const [rx, ry] = [Math.max(5, W / 2 - 5), Math.max(4.5, H / 2 - 4.5)];
    p.patch(q.soil, cx, cy, rx * 0.55, ry * 0.55, rnd.int(1, 99)).trail(q.soil, [-1, cy + 0.5, W * 0.25, cy, cx, cy + 0.5], 2.6, 3);
    if (q.fence) {
      p.each(1, 1, W - 2, H - 2, (x, y) => { if (x === 1 || y === 1 || x === W - 2 || y === H - 2) p.g[y][x] = q.fence; });
      p.fill(q.soil, 1, cy - 1, 1, 3);
      p.put(`torre-vigia 2 2 | torre-vigia ${W - 5} ${H - 5} | sacos-areia 3 ${cy - 3} | sacos-areia 3 ${cy + 3} | holofote 2 ${H - 3} r2 | holofote ${W - 3} 2 | bandeira ${cx - 1} ${cy - 3} | holoprojetor ${cx - 1} ${cy - 1} | caixa-metal ${cx + 2} ${cy} t2 | van ${W - 6} ${2} | barricada 0 ${cy - 2} r1`);
      p.light([cx, cy, 7, 'fria', 0.7].join(' '));
    } else {
      if (q.out.rim) { rim(p, q.out.rim, q.base, rnd, [[0, cy, 4]]); seal(p, q.out.rim, [0, cy]); }
      p.put(`fogueira ${cx} ${cy} | tronco ${cx - 1} ${cy - 2} | tronco ${cx - 1} ${cy + 2} r2 | tronco ${cx - 2} ${cy - 1} r3 | tronco ${cx + 2} ${cy - 1} r1`);
      p.light([cx + 0.5, cy + 0.5, 7, 'fogo', 0.8].join(' '));
    }
    holding(p, [[0, cy - 1, Math.max(3, Math.floor(cx - rx * 0.4)), 3], [cx - 3, cy - 3, 7, 7]], () => {
      const n = clamp(Math.round((rx + ry) * 0.75), 5, 40);
      for (let ring = 1, k = 0; ring > 0.55 && k < n; ring -= 0.42) for (let i = 0; i < n * ring; i++) {
        const a = (i / (n * ring)) * 6.283 + ring;
        const [x, y] = [cx + Math.cos(a) * rx * ring, cy + Math.sin(a) * ry * ring];
        const [id, ...rest] = rnd.pick(q.tents).split(' ');
        const it = M.pieceItem(id, false, Object.assign({ rot: facing(x, y, cx, cy) * 90 }, options(rest.map((t) => (t === 'T' ? 't' + rnd.int(0, 4) : t)))));
        const [w, h] = M.spanOf(it);
        const [px, py] = [Math.round(x - w / 2), Math.round(y - h / 2)];
        if (px < 0 || py < 0 || px + w > W || py + h > H || !p.free(px, py, w, h, q.base + q.soil)) continue;
        p.add(it, px, py); k++;
        const near = rnd.pick(q.goods).replace(' T', ' t' + rnd.int(0, 4));
        p.scatter([near], 1, rnd.int(1, 9999), q.base + q.soil, [clamp(px - 1, 0, W - 5), clamp(py - 1, 0, H - 5), Math.min(W, w + 2), Math.min(H, h + 2)]);
      }
      if (!q.fence) strew(p, q.out.trees, q.out.tree * 2, rnd, q.base);
      strew(p, q.out.small, 34, rnd, q.base + q.soil);
    });
    p.entry(`0 ${cy} Entrada`);
    openWays(p, [0, cy]);
  }

  const RUINS = {
    templo: { floor: 'j', wall: 'D', base: 'n', soil: 'l', big: ['altar', 'estatua', 'estatua t1', 'braseiro'], small: ['pilar', 'pilar-caido', 'pilar', 'pedregulho', 'pedra', 'cipo', 'bau', 'arbusto', 'ossada'], out: ['arvore', 'arvore t1', 'arbusto', 'pedra t1'] },
    cidade: { floor: 'a', wall: 'A', base: 'b', soil: 't', big: ['carro t2', 'sucata', 'conteiner t3', 'pedregulho'], small: ['bloco', 'pedra', 'cabos', 'pneus', 'caixa', 'barril-chamas', 'lixeira', 'corpo', 'sangue'], out: ['sucata', 'pedra', 'bloco', 'pneus', 'carro t5', 'barricada'] },
    vila: { floor: 'i', wall: 'C', base: 'l', soil: 'n', big: ['cama T', 'mesa T', 'fogao', 'estante w2'], small: ['caixa', 'barril', 'pedra', 'arbusto t2', 'cadeira', 'teia', 'mala'], out: ['arvore-seca', 'arbusto t2', 'pedra', 'tronco'] }
  };
  // Prédios que perderam pedaços das paredes e do piso, com o mato entrando
  function ruins(p, W, H, o, rnd) {
    const q = RUINS[o.kind];
    p.fill(q.base, 0, 0, W, H);
    for (let i = 0; i < (W * H) / 90; i++) p.patch(q.soil, rnd.int(0, W), rnd.int(0, H), rnd.int(2, 5), rnd.int(1, 4), rnd.int(1, 99));
    const boxes = [];
    const cols = split(W - 4, 16, 10, rnd);
    let x = 2;
    cols.forEach((w) => { let y = 2; split(H - 4, 13, 9, rnd).forEach((h) => { if (rnd.chance(0.86) || !boxes.length) boxes.push([x + rnd.int(0, 1), y + rnd.int(0, 1), w - 2, h - 2]); y += h; }); x += w; });
    const bite = [rnd.next() * 9, rnd.next() * 9];
    const gone = (a, b, k) => Math.sin(a * 0.9 + bite[0] + b * 0.35) + Math.sin(b * 0.8 + bite[1] - a * 0.3) + rnd.next() * 1.2 > k;
    boxes.forEach(([a, b, w, h]) => {
      p.room(q.floor + q.wall, a, b, w, h);
      const inner = w > 9 ? a + rnd.int(4, w - 5) : 0; // uma divisória
      if (inner) p.fill(q.wall, inner, b + 1, 1, h - 2);
      p.each(a, b, w, h, (c, d) => { const wall = p.at(c, d) === q.wall; if (gone(c, d, wall ? 0.75 : 1.5)) p.g[d][c] = wall ? rnd.pick([q.soil, 't', q.floor]) : rnd.pick([q.base, q.soil, 't']); });
      p.fill(q.floor, a + Math.floor(w / 3), b + h - 1, 2, 1).fill(q.floor, a, b + Math.floor(h / 2), 1, 2);
      if (inner) p.fill(q.floor, inner, b + rnd.int(1, h - 3), 1, 2);
      const on = q.floor + q.soil + q.base + 't';
      const dye = (list) => list.map((t) => t.replace(' T', ' t' + rnd.int(0, 4)));
      p.scatter(dye(q.big), Math.max(1, Math.round((w * h) / 45)), rnd.int(1, 9999), on, [a + 1, b + 1, w - 2, h - 2]);
      p.scatter(dye(q.small), Math.round((w * h) / 11), rnd.int(1, 9999), on, [a, b, w, h]);
      if (o.kind === 'templo') p.scatter(['tocha', 'cristal-eter'], 1, rnd.int(1, 999), on, [a + 1, b + 1, w - 2, h - 2]);
    });
    const from = Math.floor(H / 2);
    p.trail(q.soil, [-1, from + 0.5, W * 0.4, from, W + 1, from + 1.5], 1.6, rnd.int(1, 99), q.base + 't' + q.wall);
    strew(p, q.out, 20, rnd, q.base + q.soil);
    p.light([W * 0.3, H * 0.4, 6, 'fria', 0.45].join(' ')).light([W * 0.72, H * 0.6, 6, 'fria', 0.45].join(' '));
    p.entry(`0 ${from} Entrada`);
    if (!isFloor(p.at(0, from))) p.fill(q.soil, 0, from, 2, 1);
    openWays(p, [0, from]);
  }

  // Estrada no meio de um terreno: posto de combustível, bloqueio ou acidente
  function road(p, W, H, o, rnd) {
    const q = LANDS[rnd.pick(['dunas', 'campo', 'seco'])];
    const on = q.base + q.soil;
    const y = o.kind === 'posto' ? H - 9 : Math.floor((H - 6) / 2);
    const mid = Math.floor(W / 2);
    p.fill(q.base, 0, 0, W, H);
    for (let i = 0; i < (W * H) / 120; i++) p.patch(q.soil, rnd.int(0, W), rnd.int(0, H), rnd.int(2, 5), rnd.int(1, 3), rnd.int(1, 99));
    const clear = [[0, y + 3, 6], [W - 1, y + 3, 6]].concat(o.kind === 'bloqueio' ? [[mid + 4, y - 3, 8], [mid + 4, y + 8, 8]] : []); // os dois lados do bloqueio também ficam limpos
    if (q.rim !== q.base) rim(p, q.rim, on, rnd, clear);
    p.fill('b', 0, y, W, 6).put(`faixa-pista 0 ${y} w${W} h1 t1 | faixa-pista 0 ${y + 2.5} w${W} h1 | faixa-pista 0 ${y + 5} w${W} h1 t1`);
    const held = [];
    if (o.kind === 'posto') {
      const w = clamp(Math.round(W * 0.62), 20, 34);
      const x = Math.floor((W - w) / 2);
      const depth = clamp(y - 10, 6, 9);
      p.fill('a', x, 1, w, y - 1);
      const look = { wall: 'E', hall: 'd', door: 'porta' };
      const shop = Math.min(12, w - 11);
      chamber(p, look, 'mercadinho', x + 1, 1, shop, depth, 0, [[x + 2 + Math.floor(shop / 2), depth, 2, 'automatica'], [x + shop, 4, 1, 'porta']], rnd);
      chamber(p, look, 'deposito', x + shop, 1, 5, depth, 0, [[x + shop, 4, 1]], rnd);
      chamber(p, look, 'oficina', x + shop + 4, 1, w - shop - 5, depth, 0, [[x + shop + 6, depth, Math.min(4, w - shop - 9), 'garagem']], rnd);
      glaze(p, x + 2, depth, Math.floor(shop / 2) - 1);
      for (let a = x + 4; a + 3 < x + w; a += 7) { p.put(`bomba-combustivel ${a} ${y - 5} | bomba-combustivel ${a} ${y - 3} t1 | faixa-perigo ${a - 1} ${y - 1.5} w3`); if (rnd.chance(0.6)) p.put(`carro ${a + 1} ${y - 5} t${rnd.int(0, 5)}`); p.light([a + 0.5, y - 3, 5, 'fria', 0.7].join(' ')); }
      p.put(`neon ${x + 3 + Math.floor(shop / 2) + 1} ${depth + 1} t1 | venda ${x + 1} ${depth + 1} | lixeira ${x + 2} ${depth + 1} | combustivel ${x + w - 3} ${depth + 2} | pneus ${x + w - 1} ${depth + 1} | poste ${x} ${y - 2} | poste ${x + w - 1} ${y - 2} t1`);
      held.push([x - 1, 0, w + 2, y]);
    } else if (o.kind === 'bloqueio') {
      p.put(`barricada ${mid - 1} ${y} r1 | barricada ${mid + 1} ${y + 2} r1 t1 | barricada ${mid - 1} ${y + 4} r1 | sacos-areia ${mid - 4} ${y - 1} w3 | sacos-areia ${mid - 4} ${y + 6} w3 | van ${mid + 4} ${y} r1 t3 | carro ${mid + 5} ${y + 3} t5 r3 | cone ${mid - 7} ${y + 1} | cone ${mid - 8} ${y + 4} | cone ${mid - 6} ${y + 5} | faixa-perigo ${mid - 3} ${y + 1.5} r1 w3 | holofote ${mid - 2} ${y - 2} r1 | holofote ${mid - 2} ${y + 7} r1 | barril-chamas ${mid + 2} ${y - 2} | torre-vigia ${mid + 4} ${y - 4} | tenda ${mid + 5} ${y + 7} r2 t2 | caixa-metal ${mid + 9} ${y + 7} t2 | suporte-armas ${mid + 1} ${y + 8} | gerador ${mid + 8} ${y - 3}`);
      held.push([mid - 5, y - 5, 16, 5], [mid - 5, y + 6, 16, 6]);
    } else {
      p.put(`caminhao ${mid - 3} ${y + 1} r1 t1 | explosao ${mid + 4} ${y + 1} w3 h3 | carro ${mid + 5} ${y + 1} a30 t0 | carro ${mid - 9} ${y + 3} a340 t3 | pneus ${mid + 3} ${y} | caixa ${mid + 1} ${y + 5} | caixa ${mid + 2} ${y + 4} a30 | caixa ${mid} ${y + 4.4} a20 | caixa ${mid - 1} ${y + 6} a60 | barril-toxico ${mid + 3} ${y + 5} | corpo ${mid + 5} ${y + 4} a40 | sangue ${mid + 6} ${y + 4} | cone ${mid - 11} ${y + 1} | mala ${mid + 8} ${y + 4} | sucata ${mid + 8} ${y + 6} w2 h2 | gosma ${mid + 3} ${y + 6}`);
      p.light([mid + 6, y + 2, 6, 'fogo', 0.7].join(' '));
      held.push([mid - 1, y + 6, 12, 3]);
    }
    holding(p, held, () => { strew(p, q.trees, q.tree, rnd, q.base); strew(p, q.small, 24, rnd, on); });
    p.entry(`0 ${y + 4} Entrada | ${W - 1} ${y + 1} Saída`);
    openWays(p, [0, y + 4]);
  }

  // Quintais de um lugar cercado: x, y, w e h são a área livre; back: o lado de trás
  const YARDS = {
    heliponto: (s) => { const n = Math.min(s.W, s.H, 7); const u = Math.floor((s.W - n) / 2); s.put('pouso', u, 0, { w: n, h: n }); if (n > 5) s.put('aeronave', u + (n - 5) / 2, (n - 6) / 2, { tint: s.rnd.int(0, 3) }); s.wall('caixa-metal t1|-|barril t1', 1); },
    conteineres: (s) => { sets(['conteiner 0 0', 'conteiner 0 0 t2', 'conteiner 0 0 t3', 'conteiner 0 0 t1', 'pilha-caixas 0 0|pilha-caixas 0 2'], 2, 4, { top: 0, foot: 1, side: 0, gap: 1 })(s); s.put('empilhadeira', Math.floor(s.W / 2), s.H - 2); },
    veiculos: (s) => { s.wall('pneus|combustivel w1 h1|-|caixa-metal t2|-|pneus', 0); sets(['van 0 0 t2', 'carro 0 0 T', 'mecha 0 0', 'van 0 0 t3', 'carro 0 0 t5'], 3, 4, { top: 1, foot: 0, side: 0 })(s); },
    tanques: (s) => { sets(['combustivel 0 0 w3 h3|valvula 3 1', 'caixa-dagua 0 0 w3 h3|valvula 3 1', 'combustivel 0 0 w3 h3 t1|valvula 3 0'], 4, 3, { top: 0, foot: 1, side: 0 })(s); s.wall('tubulacao w5|valvula|tubulacao w3', 0); s.wall('faixa-perigo w4|faixa-perigo w4', 2); },
    energia: (s) => { sets(['gerador 0 0|cabos 0 2', 'gerador 0 0 t1|cabos 0 2', 'antena 0 0|painel-eletrico 2 0'], 3, 3, { top: 0, foot: 0, side: 0 })(s); },
    treino: (s) => { sets(['barricada 0 0', 'sacos-areia 0 0 w3', 'bloco 0 0', 'mesa-virada 0 0', 'caixa 0 0 w2 h1'], 3, 1, { top: 1, gap: 1, side: 0 })(s); s.wall('suporte-armas w3|caixa-metal t2', 0); },
    sucata: (s) => { sets(['sucata 0 0 w3 h3', 'sucata 0 0 w3 h2', 'carro 0 0 t2|pneus 2 1', 'carro 0 0 t5 a20', 'sucata 0 0|pneus 2 1|motor 2 0'], 3, 3, { top: 0, foot: 0, side: 0, gap: 1 })(s); },
    prensa: (s) => { s.group('guindaste 0 0', Math.floor(s.W / 2) - 1, 0); s.group('prensa 0 0|esteira 3 1 w3 h1', 0, 1); s.group('sucata 0 0', s.W - 2, s.H - 3); },
    pneus: (s) => { sets(['pneus 0 0|pneus 1 0|pneus 0 1', 'pneus 0 0|barril 1 0 t2|pneus 1 1', 'motor 0 0|pneus 1 1'], 2, 2, { top: 0, foot: 0, side: 0 })(s); }
  };
  const GROUNDS = {
    base: { base: 'l', yard: 'a', wall: 'I', look: { wall: 'A', hall: 'f', door: 'automatica' }, plots: 'alojamento+vestiario comando+monitoramento heliponto oficina arsenal+guarda conteineres veiculos refeitorio+cozinha energia tanques treino enfermaria', corner: 'torre-vigia', gate: 'blindada', out: ['pedra', 'arbusto t2', 'pedregulho'] },
    'ferro-velho': { base: 'l', yard: 'l', wall: 'I', look: { wall: 'C', hall: 'a', door: 'porta' }, plots: 'sucata:3 oficina+deposito prensa pneus sucata escritorio+quarto conteineres veiculos', corner: 'conteiner', gate: 'garagem', out: ['sucata', 'pneus', 'pedra', 'arvore-seca'] }
  };
  // Lugar cercado: portão à esquerda, uma via no meio e lotes dos dois lados, com prédios ou pátios
  function compound(p, W, H, spec, rnd) {
    const cy = Math.floor(H / 2) - 2; // a via, com 4 de altura
    p.fill(spec.base, 0, 0, W, H);
    for (let i = 0; i < (W * H) / 120; i++) p.patch('t', rnd.int(0, W), rnd.int(0, H), rnd.int(1, 3), rnd.int(1, 2), rnd.int(1, 99));
    strew(p, spec.out, 14, rnd, spec.base + 't', [0, 0, W, H]);
    for (let i = p.items.length - 1; i >= 0; i--) { const q = M.boundsOf(p.items[i]); if (q.x + q.w > 1.9 && q.x < W - 1.9 && q.y + q.h > 1.9 && q.y < H - 1.9) p.items.splice(i, 1); }
    p.fill(spec.yard, 2, 2, W - 4, H - 4).each(1, 1, W - 2, H - 2, (x, y) => { if (x === 1 || y === 1 || x === W - 2 || y === H - 2) p.g[y][x] = spec.wall; });
    if (spec.yard !== 'a') for (let i = 0; i < (W * H) / 60; i++) p.patch('t', rnd.int(3, W - 3), rnd.int(3, H - 3), rnd.int(1, 4), rnd.int(1, 3), rnd.int(1, 99), spec.yard);
    p.fill('b', 0, cy, W - 2, 4).door(`${spec.gate} 1 ${cy + 1} r1 w${spec.gate === 'garagem' ? 3 : 2}`);
    p.each(1, cy, 1, 4, (x, y) => { p.g[y][x] = spec.wall; });
    const bag = bagOf(rnd, spec.plots);
    const corners = spec.corner === 'torre-vigia' ? 3 : 0;
    [[3, cy - 3, 0], [cy + 4, H - 7 - cy, 2]].forEach(([y, deep, back]) => { // uma casa livre junto da cerca
      let x = 2;
      split(W - 4, 13, 9, rnd).forEach((w, i, list) => {
        const id = bag((k) => (ROOMS[k.split('+')[0]] ? deep >= 6 : true));
        const [a, b] = [i ? x + 1 : x + corners, i === list.length - 1 ? x + w - corners : x + w - 1]; // as pontas guardam as torres
        const wide = b - a;
        if (YARDS[id]) { YARDS[id](space(p, { x: a, y: back ? y + 1 : y, w: wide, h: deep - 1 }, back, [], rnd)); p.light([(a + b) / 2, y + deep / 2, 6, 'fria', 0.6].join(' ')); } else {
          const [first, second] = id.split('+');
          const h = Math.min(deep - 1, 10);
          const top = back ? y + deep - h : y;
          const edge = back ? top : top + h - 1;
          const cut = second && wide >= 11 ? a + Math.ceil(wide * 0.55) : 0;
          const car = first === 'oficina';
          const door = [car ? a + 2 : a + Math.floor((cut ? cut - a : wide) / 2), edge, car ? 3 : 1, car ? 'garagem' : ROOMS[first].door || spec.look.door];
          const inner = cut ? [[cut, top + Math.floor(h / 2), 1, 'porta']] : [];
          chamber(p, spec.look, first, a, top, cut ? cut - a + 1 : wide, h, back, [door].concat(inner), rnd);
          if (cut) chamber(p, spec.look, second, cut, top, b - cut, h, back, inner.map((d) => d.slice(0, 3)), rnd);
        }
        x += w;
      });
    });
    if (corners) p.put(`torre-vigia 2 2 | torre-vigia ${W - 5} 2 | torre-vigia 2 ${H - 5} | torre-vigia ${W - 5} ${H - 5} | sacos-areia 2 ${cy - 1} | sacos-areia 2 ${cy + 4} | holofote 5 2 | holofote ${W - 6} 2 | holofote 5 ${H - 3} r2 | holofote ${W - 6} ${H - 3} r2`);
    for (let x = 6; x < W - 6; x += 9) p.put(`faixa-pista ${x} ${cy + 1.5} w4`).light([x + 2, cy + 2, 5, 'quente', 0.55].join(' '));
    p.entry(`0 ${cy + 1} Entrada`);
    openWays(p, [0, cy + 1]);
  }

  // Praça ou parque: canteiros com árvores, caminhos em cruz e uma fonte ou um lago no meio
  function square(p, W, H, o, rnd) {
    const park = o.kind === 'parque';
    const way = park ? 'l' : 'c';
    const [nx, ny] = [2 * Math.max(1, Math.round(W / 28)), 2 * Math.max(1, Math.round(H / 26))];
    const [cx, cy] = [W / 2, H / 2];
    const r = clamp(Math.floor(Math.min(W, H) / 5), 3, 8);
    p.fill(way, 0, 0, W, H);
    const beds = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const [x0, x1, y0, y1] = [Math.round((i * W) / nx) + (i ? 2 : 2), Math.round(((i + 1) * W) / nx) - 2, Math.round((j * H) / ny) + 2, Math.round(((j + 1) * H) / ny) - 2];
      if (x1 - x0 < 3 || y1 - y0 < 3) continue;
      beds.push([x0, y0, x1 - x0, y1 - y0]);
      p.each(x0, y0, x1 - x0, y1 - y0, (x, y) => { const corner = (x === x0 || x === x1 - 1) && (y === y0 || y === y1 - 1); if (!corner && Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > r + 1.2) p.g[y][x] = 'n'; });
    }
    if (park) p.patch('o', cx, cy, r * 1.3, r * 0.9, rnd.int(1, 99)).patch('p', cx, cy, r * 0.8, r * 0.5, 4, 'o'); else p.octagon('j', cx, cy, r, r * 1.45);
    if (!park) { const n = r > 4 ? 5 : 3; const [x, y] = [Math.floor(cx - n / 2), Math.floor(cy - n / 2)]; p.put(rnd.chance(0.7) ? `fonte ${x} ${y} w${n} h${n}` : `estatua ${Math.floor(cx) - 1} ${Math.floor(cy) - 1}`); }
    p.light([cx, cy, r + 3, 'fria', 0.6].join(' '));
    beds.forEach(([x, y, w, h], i) => {
      p.put([[x - 1, y - 1, ''], [x + w, y + h, ' t1']].filter(([a, b]) => p.free(a, b, 1, 2, way)).map(([a, b, t]) => `poste ${a} ${b}${t}`).join('|'));
      const inside = [x, y, w, h];
      if (!park && i % 2 === 0) { const s = space(p, { x: x + 1, y: y + 1, w: w - 2, h: h - 2 }, 0, [], rnd); s.wall('canteiro w3|-|canteiro w3', 0); s.wall('canteiro w3|-|canteiro w3', 2); }
      strew(p, park ? ['arvore', 'arvore t1', 'arvore w3 h3', 'arvore t1 w3 h3'] : ['arvore', 'arvore t1', 'arvore'], park ? 11 : 13, rnd, 'n', inside);
      strew(p, ['arbusto', 'arbusto t1', 'canteiro w2', 'pedra t1'], 14, rnd, 'n', inside);
      // bancos na beira do canteiro, virados para o caminho
      [[x + Math.floor(w / 2) - 1, y - 1, 2], [x + Math.floor(w / 2) - 1, y + h, 0]].forEach(([a, b, t]) => { if (p.free(a, b, 2, 1, way)) p.put(`banco ${a} ${b} r${t}`); });
    });
    const s = space(p, { x: 0, y: 0, w: W, h: H }, 0, [], rnd);
    s.wall('-*3|barraca-comida? T|-*5|venda|lixeira|-*6|banca? T|-*5|ponto-onibus?|-*6|lixeira|venda t1|-*6|barraca-comida? T', 0);
    s.wall('-*5|lixeira|venda? t2|-*7|moto? T|moto? T|-*6|barraca-comida? T|-*6|hidrante|-*5|banca? T', 2);
    strew(p, ['lixeira', 'planta', 'planta t1'], 120, rnd, way);
    p.entry(`${Math.floor(cx)} ${H - 1} Entrada | ${Math.floor(cx)} 0 Saída`);
    openWays(p, [Math.floor(cx), H - 1]);
  }

  // Feira: fileiras de bancas de costas uma para a outra. Coberta, ganha paredes, pilares e banheiros
  function fair(p, W, H, o, rnd) {
    const roof = o.kind === 'coberta';
    const m = roof ? 2 : 1;
    const top = roof ? 6 : 1;
    p.fill(roof ? 'a' : 'c', 0, 0, W, H);
    if (roof) {
      p.room('aC', 0, 0, W, H);
      const look = { wall: 'C', hall: 'a', door: 'porta' };
      let x = 0;
      split(W - 1, 7, 5, rnd).forEach((w, i) => { chamber(p, look, ['banheiro', 'deposito', 'cozinha', 'escritorio', 'guarda'][i % 5], x, 0, w + 1, 6, 0, [[x + rnd.int(1, w - 1), 5, 1, 'porta']], rnd); x += w; });
      p.door(`garagem ${Math.floor(W / 2) - 2} ${H - 1} w4 open | porta 0 ${Math.floor(H / 2) + 2} | porta ${W - 1} ${Math.floor(H / 2) + 2}`);
      glaze(p, 1, H - 1, Math.floor(W / 2) - 4); glaze(p, Math.floor(W / 2) + 3, H - 1, W - Math.floor(W / 2) - 5);
    }
    const gap = Math.floor(W / 2);
    for (let y = top + 1; y + 4 <= H - 2; y += 7) {
      for (let x = m; x + 3 <= W - m; x += 4) {
        if (Math.abs(x + 1.5 - gap) < 3) continue; // corredor do meio
        [[y, 2], [y + 2, 0]].forEach(([b, turn]) => {
          if (!p.free(x, b, 3, 2)) return;
          const dice = rnd.next();
          if (dice < 0.68) p.put(`banca ${x} ${b} r${turn} t${rnd.int(0, 4)}`); else if (dice < 0.84) p.put(`barraca-comida ${x} ${b} r${turn} t${rnd.int(0, 2)} | caixa ${x + 2} ${b + (turn ? 1 : 0)}`); else if (dice < 0.93) p.put(`mesa ${x} ${b + (turn ? 0 : 1)} w3 r${turn} t${rnd.int(0, 3)} | caixa ${x} ${b + (turn ? 1 : 0)} t1 | caixa ${x + 1} ${b + (turn ? 1 : 0)}`);
        });
      }
      p.light([W * 0.25, y + 2, 7, 'quente', 0.65].join(' ')).light([W * 0.75, y + 2, 7, 'quente', 0.65].join(' ')).light([gap + 0.5, y + 5, 5, rnd.pick(['rosa', 'ciano', 'fria']), 0.55].join(' '));
      if (roof) for (let x = 6; x < W - 5; x += 9) if (p.free(x, y + 5, 1, 1)) p.put(`pilar ${x} ${y + 5}`);
    }
    strew(p, ['caixa', 'lixeira', 'caixa t1', 'planta', 'venda', 'barril', 'mala'], 42, rnd);
    p.entry(`${gap} ${roof ? H - 2 : H - 1} Entrada`);
    openWays(p, [gap, roof ? H - 2 : H - 1]);
  }

  // Cemitério: fileiras de tumbas, caminhos em cruz e uma capela no fundo
  function graves(p, W, H, o, rnd) {
    const cx = Math.floor(W / 2);
    p.fill('n', 0, 0, W, H);
    for (let i = 0; i < (W * H) / 140; i++) p.patch('l', rnd.int(0, W), rnd.int(0, H), rnd.int(1, 4), rnd.int(1, 2), rnd.int(1, 99));
    p.each(1, 1, W - 2, H - 2, (x, y) => { if (x === 1 || y === 1 || x === W - 2 || y === H - 2) p.g[y][x] = 'I'; });
    const [w, h] = [clamp(Math.round(W * 0.34), 11, 17), clamp(Math.round(H * 0.4), 9, 13)];
    const x0 = cx - (w >> 1);
    p.fill('j', cx - 1, h, 3, H - h).fill('j', 3, Math.floor((h + H) / 2), W - 6, 2);
    const side = 5;
    const look = { wall: 'D', hall: 'j', door: 'porta' };
    chamber(p, look, 'capela', x0, 3, w - side + 1, h, 0, [[cx, h + 2, 1, 'porta'], [x0 + w - side, 6, 1, 'porta']], rnd);
    chamber(p, look, 'cripta', x0 + w - side, 3, side + 1, h, 0, [[x0 + w - side, 6, 1]], rnd);
    p.fill('I', cx - 1, H - 2, 3, 1).door(`cela ${cx - 1} ${H - 2} w3 open`);
    for (let y = h + 5; y < H - 3; y += 6) p.put(`braseiro ${cx - 2} ${y} | braseiro ${cx + 2} ${y}`);
    const rest = [];
    for (let y = 3; y + 2 < H - 2; y += 4) for (let x = 3; x < W - 3; x += 2) if (p.free(x, y, 1, 3, 'nl') && rnd.chance(0.82)) rest.push([x, y]);
    rest.forEach(([x, y]) => { const dice = rnd.next(); if (dice < 0.05 && p.free(x, y, 2, 2, 'nl')) p.put(`tumba-aberta ${x} ${y}`); else if (dice < 0.09 && p.free(x, y, 2, 2, 'nl')) p.put(`estatua ${x} ${y} t${rnd.int(0, 1)}`); else if (p.free(x, y, 1, 2, 'nl')) p.put(`tumba ${x} ${y} t${rnd.int(0, 2)}`); });
    strew(p, ['arvore-seca', 'arbusto t2', 'pedra t1', 'arvore t2', 'cogumelos', 'teia', 'arbusto'], 34, rnd, 'nl');
    p.light([W * 0.2, H * 0.6, 6, 'fria', 0.4].join(' ')).light([W * 0.8, H * 0.6, 6, 'fria', 0.4].join(' '));
    p.entry(`${cx} ${H - 1} Entrada`);
    openWays(p, [cx, H - 1]);
  }

  // Terraços: tetos vizinhos com vãos entre eles e tábuas para atravessar
  const ROOFS = {
    maquinas: (s) => { sets(['exaustor 0 0', 'exaustor 0 0 w3', 'caixa-dagua 0 0', 'antena 0 0', 'gerador 0 0'], 3, 2, { top: 0, foot: 0, side: 0 })(s); s.wall('tubulacao w4|valvula|painel-eletrico', 0); },
    vidro: (s) => { sets('claraboia 0 0 w4 h3', 4, 3, { top: 1, foot: 1, side: 0 })(s); s.wall('exaustor w2 h1|-|antena', 2); },
    pouso: (s) => { const n = Math.min(s.W, s.H, 8); const [u, v] = [(s.W - n) >> 1, (s.H - n) >> 1]; s.put('pouso', u, v, { w: n, h: n }); if (s.rnd.chance(0.6)) s.put('aeronave', u + ((n - 5) >> 1), v + ((n - 6) >> 1), { tint: s.rnd.int(0, 3) }); s.wall('caixa-metal t2|-|holofote', 0); },
    bar: (s) => { s.wall('bebidas w3|geladeira|planta', 0); if (s.put('balcao', 0, 2, { w: 4, h: 1 })) for (let u = 0; u < 4; u++) s.put('banqueta', u, 3); sets([TABLE2, TABLE4], 4, 4, { top: 4, foot: 0, side: 0 })(s); s.wall('planta|-*2|neon t0|-*2|planta', 2); },
    horta: (s) => { lines('canteiro', 2)(s); s.wall('caixa-dagua|tubulacao w3', 0); },
    casa: (s) => { sets(LOUNGE, 5, 3, { top: 1, foot: 0, side: 0 })(s); s.wall('acampamento T|-|barril-chamas|caixa|mala', 0); }
  };
  function roofs(p, W, H, o, rnd) {
    const kinds = bagOf(rnd, 'maquinas:2 vidro pouso bar horta casa');
    const rows = split(H, 15, 11, rnd);
    const grid = [];
    let y = 0;
    rows.forEach((h, j) => { let x = 0; grid.push(split(W, 17, 12, rnd).map((w, i, list) => { const q = { x: x + (i ? 1 : 0), y: y + (j ? 1 : 0), w: w - (i ? 1 : 0) - (i < list.length - 1 ? 1 : 0), h: h - (j ? 1 : 0) - (j < rows.length - 1 ? 1 : 0) }; x += w; return q; })); y += h; });
    grid.flat().forEach((q, i) => {
      const floor = rnd.pick(['a', 'c', 'f', 'a']);
      p.room(floor + 'H', q.x, q.y, q.w, q.h, 'Terraço ' + (i + 1));
      const at = [q.x + 1, q.y + 1]; // a casinha da escada
      p.room('aA', at[0] - 1, at[1] - 1, 4, 6).door(`porta ${at[0] + 2} ${at[1] + 3}`).door(`escada ${at[0]} ${at[1]} down`);
      p.light([at[0] + 1, at[1] + 2, 3, 'fria', 0.6].join(' '));
      ROOFS[kinds(() => true)](space(p, { x: q.x + 4, y: q.y + 1, w: q.w - 5, h: q.h - 2 }, 0, [{ x: q.x + 4, y: q.y + 4, w: 1, h: 2 }], rnd));
      p.light([q.x + q.w * 0.6, q.y + q.h / 2, 7, rnd.pick(['fria', 'quente', 'rosa', 'ciano']), 0.6].join(' '));
      p.scatter(['caixa', 'cabos', 'lixeira', 'cadeira t1', 'barril t1'], 2, rnd.int(1, 999), floor, [q.x + 1, q.y + 1, q.w - 2, q.h - 2]);
    });
    // tábuas: uma para cada par de vizinhos
    const plank = (x, y, w, h) => p.fill('i', x, y, w, h);
    grid.forEach((line, j) => line.forEach((q, i) => {
      const right = line[i + 1];
      if (right) plank(q.x + q.w - 1, q.y + q.h - 4, right.x - q.x - q.w + 2, 2);
      const below = grid[j + 1] && grid[j + 1].find((b) => b.x < q.x + q.w - 6 && b.x + b.w > q.x + 7);
      if (below) { const x = Math.max(q.x, below.x) + 6; plank(x, q.y + q.h - 1, 2, below.y - q.y - q.h + 2); }
    }));
    const first = grid[0][0];
    p.entry(`${first.x + 1} ${first.y + 4} Entrada`);
    openWays(p, [first.x + 1, first.y + 4]);
  }

  // Arena: piso rebaixado de oito lados com barreiras, arquibancada em volta e portões nas pontas
  function arena(p, W, H, o, rnd) {
    const [cx, cy] = [W / 2, H / 2];
    const r = H / 2 - 5; // W >= H sempre: o que sobra na largura alonga o meio
    const long = (W - H) / 2;
    const sand = o.kind === 'areia';
    p.room('aA', 0, 0, W, H);
    const inside = (x, y, k) => { const [a, b] = [Math.max(0, Math.abs(x + 0.5 - cx) - long), Math.abs(y + 0.5 - cy)]; return Math.max(a, b) <= k && a + b <= k * 1.45; };
    p.each(1, 1, W - 2, H - 2, (x, y) => { if (inside(x, y, r)) p.g[y][x] = sand ? 'm' : 'f'; else if (inside(x, y, r + 1)) p.g[y][x] = 'H'; });
    const mid = Math.floor(cy) - 1;
    const edge = p.g[mid].indexOf('H');
    [edge, p.g[mid].lastIndexOf('H')].forEach((x) => p.fill('H', x, mid, 1, 3).door(`cela ${x} ${mid} r1 w3`));
    p.door(`garagem 0 ${mid} r1 w3 | garagem ${W - 1} ${mid} r1 w3`);
    const stands = [];
    for (let x = 6; x + 4 < W - 5; x += 5) stands.push([x, 1, 0, 4, 2], [x, H - 3, 2, 4, 2]);
    for (let y = 5; y + 4 < H - 4; y += 5) if (Math.abs(y + 2 - cy) > 4) stands.push([1, y, 3, 2, 4], [W - 3, y, 1, 2, 4]);
    stands.forEach(([x, y, turn, w, h], i) => { if (p.free(x, y, w, h, 'a')) p.put(`arquibancada ${x} ${y} r${turn} t${i % 3}`); });
    [[2, 2], [W - 3, 2], [2, H - 3], [W - 3, H - 3]].forEach(([x, y], i) => p.put(`holofote ${x} ${y} r${i % 2 ? 1 : 3}`));
    const floor = sand ? 'm' : 'f';
    const area = [edge + 3, Math.ceil(cy - r), W - edge * 2 - 6, Math.floor(r * 2)];
    p.scatter(sand ? ['pilar', 'pedregulho', 'bloco', 'pilar-caido', 'sacos-areia w3', 'barril-chamas'] : ['barricada', 'conteiner', 'bloco', 'caixa-metal w2 t1', 'sacos-areia w3', 'pilha-caixas', 'barril-chamas'], Math.round((area[2] * area[3]) / 17), rnd.int(1, 999), floor, area);
    p.scatter(['sangue', 'explosao', 'sangue', 'arma'], Math.round((area[2] * area[3]) / 60), rnd.int(1, 999), floor, area);
    p.light([cx, cy, clamp(r + 2, 5, 12), 'fria', 0.8].join(' ')).light([cx - r * 0.6 - long, cy, 6, 'rosa', 0.5].join(' ')).light([cx + r * 0.6 + long, cy, 6, 'ciano', 0.5].join(' '));
    p.entry(`1 ${mid + 1} Entrada | ${W - 2} ${mid + 1} Outra entrada`);
    openWays(p, [1, mid + 1]);
  }

  // Estacionamento: vagas dos dois lados de cada pista, pilares e a escada sempre no mesmo canto
  function parking(p, W, H, f, o, rnd) {
    const floors = o.floors;
    const lift = floors > 2;
    p.room('bA', 0, 0, W, H).room('aA', 0, 0, 7, 6, 'Escadas').door('porta 6 4 r1');
    if (f + 1 < floors) p.door(`escada ${1 + 3 * (f % 2)} 1 up`);
    if (f) p.door(`escada ${1 + 3 * ((f + 1) % 2)} 1 down`);
    if (lift) p.room('aA', 6, 0, 4, 4).door('elevador 7 1 | automatica 7 3 w2');
    const lanes = Math.max(1, Math.round((H - 2) / 10));
    const pitch = (H - 2) / lanes;
    for (let i = 0; i < lanes; i++) {
      const top = Math.round(1 + i * pitch);
      const low = Math.round(1 + (i + 1) * pitch) - 3;
      const mid = (top + 3 + low) / 2;
      [[top, 0], [low, 2]].forEach(([y, turn]) => {
        for (let x = y > 5 ? 2 : lift ? 11 : 8; x + 2 < W - 1; x += 3) { // uma vaga a cada 3 casas, com a linha e, às vezes, um pilar
          if (x + 3 < W - 1) p.put(`faixa-pista ${x + 2} ${y} r1 w3 t1`);
          if (x % 9 === 2) drop(p, 'pilar', x + 2, turn ? y : y + 2, 'b');
          const dice = rnd.next();
          if (dice < 0.56) drop(p, `carro t${rnd.int(0, 5)}`, x, y, 'b', (rnd.chance(0.7) ? turn : 2 - turn) * 90); else if (dice < 0.64) drop(p, `moto t${rnd.int(0, 3)}`, x, y, 'b', turn * 90);
        }
      });
      p.put(`faixa-pista 11 ${mid - 0.5} w${Math.max(3, W - 15)}`);
      for (let x = 10; x < W - 3; x += 9) p.light([x, mid, 6, 'fria', 0.6].join(' '));
    }
    const gate = Math.round(H - 2 - pitch / 2) - 1;
    if (f) p.put(`faixa-perigo ${W - 3} ${gate} r1 w4`); else p.door(`garagem ${W - 1} ${gate} r1 w4`).entry(`${W - 2} ${gate + 1} Entrada`);
    p.scatter(['pneus', 'lixeira', 'cone', 'caixa', 'barril t2', 'cabos'], Math.round((W * H) / 130), rnd.int(1, 999), 'b');
    openWays(p, [W - 2, gate + 1]);
  }

  /* ---------- 7. DEBAIXO DA TERRA ---------- */
  function regions(open) { // grupos de casas abertas ligadas, do maior para o menor
    const seen = open.map((r) => r.map(() => false));
    const out = [];
    open.forEach((r, y0) => r.forEach((yes, x0) => {
      if (!yes || seen[y0][x0]) return;
      const cells = [[x0, y0]];
      seen[y0][x0] = true;
      for (let i = 0; i < cells.length; i++) SIDES.forEach(([dx, dy]) => { const [x, y] = [cells[i][0] + dx, cells[i][1] + dy]; if (open[y] && open[y][x] && !seen[y][x]) { seen[y][x] = true; cells.push([x, y]); } });
      out.push(cells);
    }));
    return out.sort((a, b) => b.length - a.length);
  }
  // Galerias naturais: ruído suavizado, só com o maior grupo. Se sair pequeno, tenta de novo
  function hollow(W, H, rnd) {
    let best = [];
    for (let turn = 0; turn < 8 && best.length < W * H * 0.38; turn++) {
      let open = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => x > 1 && y > 1 && x < W - 2 && y < H - 2 && rnd.next() > 0.42));
      for (let pass = 0; pass < 5; pass++) open = open.map((line, y) => line.map((yes, x) => {
        if (x < 2 || y < 2 || x > W - 3 || y > H - 3) return false;
        let walls = 0;
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if ((a || b) && !open[y + b][x + a]) walls++;
        return walls > 4 ? false : walls < 4 ? true : yes;
      }));
      const [first] = regions(open);
      if (first && first.length > best.length) best = first;
    }
    return best;
  }
  const enclose = (p, wall) => { // parede em volta de todo piso
    const rows = p.g.map((r) => r.slice());
    p.each(0, 0, p.cols, p.rows, (x, y) => { if (rows[y][x] !== '.') return; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (rows[y + b] && isFloor(rows[y + b][x + a] || '.')) { p.g[y][x] = wall; return; } });
  };
  // Os pontos mais abertos do desenho, do maior para o menor: [x, y, folga]. São os salões de uma caverna
  function chambers(p, apart) {
    const [W, H] = [p.cols, p.rows];
    const gap = p.g.map((r) => r.map((c) => (isFloor(c) ? 99 : 0)));
    const near = (x, y) => (gap[y] && gap[y][x] !== undefined ? gap[y][x] : 0);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (gap[y][x]) gap[y][x] = Math.min(gap[y][x], near(x - 1, y) + 1, near(x, y - 1) + 1, near(x - 1, y - 1) + 1.4, near(x + 1, y - 1) + 1.4);
    for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) if (gap[y][x]) gap[y][x] = Math.min(gap[y][x], near(x + 1, y) + 1, near(x, y + 1) + 1, near(x + 1, y + 1) + 1.4, near(x - 1, y + 1) + 1.4);
    const all = [];
    gap.forEach((r, y) => r.forEach((d, x) => { if (d >= 2) all.push([x, y, d]); }));
    return all.sort((a, b) => b[2] - a[2]).reduce((out, q) => (out.some((k) => Math.hypot(k[0] - q[0], k[1] - q[1]) < apart) ? out : out.concat([q])), []);
  }
  const CAVES = {
    natural: { floor: 'k', soil: 'l', pool: 'op', big: ['pedregulho', 'pedregulho t1', 'pedregulho w3 h3'], small: ['pedra', 'pedra t1', 'cogumelos', 'cogumelos t1', 'pedra', 'ossada', 'cristal-apagado'], light: 'ciano', glow: 'cogumelos t1', scenes: ['viajantes', 'ossos', 'ossos'] },
    cristais: { floor: 'k', soil: 'm', pool: 'ss', big: ['cristal-eter w2 h2', 'cristal-eter w2 h2 t1', 'pedregulho'], small: ['cristal-eter', 'cristal-eter t1', 'cristal-apagado', 'pedra', 'cristal-apagado'], light: 'roxa', glow: 'cristal-eter', scenes: ['ossos', 'viajantes'] },
    lava: { floor: 'k', soil: 't', pool: 'qq', big: ['pedregulho', 'pedregulho w3 h3', 'pedregulho'], small: ['pedra', 'ossada', 'pedra', 'cristal-apagado', 'explosao w1 h1'], light: 'fogo', glow: 'braseiro', scenes: ['ossos'] },
    ninho: { floor: 'k', soil: 'l', pool: 'rr', big: ['gosma', 'gosma w3 h2', 'casulo', 'teia', 'casulo'], small: ['casulo', 'teia w1 h1', 'ossada', 'gosma w1 h1', 'corpo', 'cogumelos t1', 'sangue'], light: 'verde', glow: 'cristal-eter t1', scenes: ['ossos'], nest: true }
  };
  function cave(p, W, H, o, rnd) {
    const q = CAVES[o.kind || 'ninho'];
    hollow(W, H, rnd).forEach(([x, y]) => { p.g[y][x] = q.floor; });
    const cells = [];
    p.each(0, 0, W, H, (x, y) => { if (p.g[y][x] === q.floor) cells.push([x, y]); });
    // a entrada sai da galeria mais à esquerda e vai até a borda; a saída, à direita
    const [a, b] = [cells.reduce((m, c) => (c[0] < m[0] ? c : m)), cells.reduce((m, c) => (c[0] > m[0] ? c : m))];
    p.fill(q.floor, 0, a[1], a[0] + 1, 2).fill(q.floor, b[0], b[1], W - b[0], 2);
    const halls = chambers(p, 8);
    for (let i = 0; i < cells.length / 60; i++) { const [x, y] = rnd.pick(cells); p.patch(q.soil, x, y, rnd.int(1, 4), rnd.int(1, 2), rnd.int(1, 99), q.floor); }
    const wet = o.water === undefined || o.water;
    if (wet) halls.slice(0, 1 + Math.floor(cells.length / 320)).forEach(([x, y, d], i) => { const n = Math.max(1.3, d * (i ? 0.5 : 0.62)); const k = rnd.int(1, 99); p.patch(q.pool[0], x + 0.5, y + 0.5, n * 1.2, n, k, q.floor + q.soil).patch(q.pool[1], x + 0.5, y + 0.5, n * 0.7, n * 0.55, k, q.pool[0]); });
    enclose(p, 'F');
    const on = q.floor + q.soil;
    halls.slice(wet ? 1 : 0, wet ? 5 : 4).forEach(([x, y, d], i) => {
      p.light([x + 0.5, y + 0.5, clamp(d * 1.6, 4, 8), q.light, 0.6].join(' '));
      if (q.nest && d > 2.5) p.scatter(['casulo', 'casulo', 'gosma', 'teia'], 6, rnd.int(1, 999), on, [x - 3, y - 3, 7, 7]);
      else if (i < 2 && d > 3.2) words(CAMP[rnd.pick(q.scenes)]).forEach(([id, u, v, ...rest]) => drop(p, [id].concat(rest).join(' '), Number(u) + x - 3, Number(v) + y - 3, on));
    });
    const last = halls[halls.length - 1];
    if (last) p.scatter(['bau', 'corpo', 'mochila'], 2, rnd.int(1, 999), on, [last[0] - 2, last[1] - 2, 5, 5]);
    strew(p, q.big, 60, rnd, on);
    // o que é pequeno fica junto das paredes
    const edge = cells.filter(([x, y]) => SIDES.some(([dx, dy]) => isWall(p.at(x + dx, y + dy))) && p.free(x, y, 1, 1, on));
    rnd.shuffle(edge).slice(0, Math.round(cells.length / 14)).forEach(([x, y]) => drop(p, rnd.pick(q.small), x, y, on, rnd.int(0, 3) * 90));
    strew(p, [q.glow], 160, rnd, on);
    p.entry(`0 ${a[1]} Entrada | ${W - 1} ${b[1]} Saída`);
    openWays(p, [0, a[1]]);
  }

  // Salas soltas, cada uma ligada à mais próxima já ligada, com alguns atalhos. Devolve as salas: { x, y, w, h }
  function scattered(p, floor, count, rnd, { min = 4, most = 9, wide = 1 } = {}) {
    const [W, H] = [p.cols, p.rows];
    const rooms = [];
    for (let i = 0; i < 900 && rooms.length < count; i++) {
      const [w, h] = [rnd.int(min, clamp(Math.floor(W / 3), min, most)), rnd.int(min, clamp(Math.floor(H / 3), min, most - 1))];
      if (W - w - 2 < 2 || H - h - 2 < 2) continue;
      const [x, y] = [rnd.int(1, W - w - 1), rnd.int(1, H - h - 1)];
      if (rooms.some((r) => x < r.x + r.w + 2 && x + w + 2 > r.x && y < r.y + r.h + 2 && y + h + 2 > r.y)) continue;
      rooms.push({ x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1) });
    }
    rooms.forEach((r) => p.fill(floor, r.x, r.y, r.w, r.h));
    const dig = (x, y) => p.each(x, y, wide, wide, (a, b) => { if (a < W - 1 && b < H - 1 && p.g[b][a] === '.') p.g[b][a] = floor; });
    const link = (a, b) => {
      const first = rnd.chance(0.5);
      const [kx, ky] = first ? [b.cx, a.cy] : [a.cx, b.cy];
      for (let x = Math.min(a.cx, b.cx); x <= Math.max(a.cx, b.cx); x++) dig(x, ky);
      for (let y = Math.min(a.cy, b.cy); y <= Math.max(a.cy, b.cy); y++) dig(kx, y);
    };
    const far = (a, b) => Math.abs(a.cx - b.cx) + Math.abs(a.cy - b.cy);
    const linked = rooms.slice(0, 1);
    const left = rooms.slice(1);
    while (left.length) {
      let best = null;
      left.forEach((r) => linked.forEach((q) => { const d = far(r, q); if (!best || d < best.d) best = { r, q, d }; }));
      link(best.q, best.r);
      linked.push(best.r);
      left.splice(left.indexOf(best.r), 1);
    }
    for (let i = 0; i < Math.floor(rooms.length / 4); i++) link(rnd.pick(rooms), rnd.pick(rooms));
    return rooms;
  }
  const VAULTS = 'cripta:2 capela tesouro ossario:2 masmorra:2 salao:2 ritual biblioteca deposito guarda';
  // Masmorra: salas de pedra mobiliadas, portas onde o corredor encosta nelas e escadas nas duas salas mais distantes
  function dungeon(p, W, H, o, rnd) {
    const rooms = scattered(p, 'j', o.rooms, rnd);
    const plain = p.g.map((r) => r.slice());
    enclose(p, 'D');
    const inside = (x, y) => rooms.some((r) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h);
    const mouths = rooms.map((r) => { // as casas de corredor que encostam na sala
      const out = [];
      for (let x = r.x; x < r.x + r.w; x++) [[x, r.y - 1], [x, r.y + r.h]].forEach(([a, b]) => { if (plain[b] && plain[b][a] === 'j' && !inside(a, b)) out.push([a, b]); });
      for (let y = r.y; y < r.y + r.h; y++) [[r.x - 1, y], [r.x + r.w, y]].forEach(([a, b]) => { if (plain[b] && plain[b][a] === 'j' && !inside(a, b)) out.push([a, b]); });
      return out;
    });
    const bag = bagOf(rnd, VAULTS);
    const far = (a, b) => Math.abs(a.cx - b.cx) + Math.abs(a.cy - b.cy);
    let ends = [rooms[0], rooms[0]];
    rooms.forEach((a) => rooms.forEach((b) => { if (far(a, b) > far(...ends)) ends = [a, b]; }));
    ends.forEach((r, i) => { if (r.w > 2 && r.h > 3 && (i === 0 || r !== ends[0])) p.door(`escada ${r.x + r.w - 2} ${r.y} ${i ? 'down' : 'up'}`); });
    rooms.forEach((r, i) => {
      const id = bag((k) => Math.max(r.w, r.h) >= (ROOMS[k].min || 3) && Math.min(r.w, r.h) <= (ROOMS[k].max || 99));
      const kit = ROOMS[id];
      mouths[i].forEach(([x, y]) => { // só há porta onde o corredor tem parede dos dois lados
        const across = x < r.x || x >= r.x + r.w;
        const sides = across ? [[x, y - 1], [x, y + 1]] : [[x - 1, y], [x + 1, y]];
        if (!sides.every(([a, b]) => isWall(p.at(a, b))) || p.items.some((it) => it.k === 'door' && Math.abs(it.x - x - 0.5) + Math.abs(it.y - y - 0.5) < 1.5)) return;
        p.g[y][x] = 'D';
        p.door(`${kit.door || (rnd.chance(0.12) ? 'secreta' : 'porta')} ${x} ${y} r${across ? 1 : 0}`);
      });
      p.fill(kit.floor === 'j' || kit.floor === 'i' ? kit.floor : 'j', r.x, r.y, r.w, r.h).name(kit.name, r.x, r.y, r.w, r.h);
      const back = [0, 1, 2, 3].find((s) => !mouths[i].some(([x, y]) => [y < r.y, x >= r.x + r.w, y >= r.y + r.h, x < r.x][s])) || 0;
      furnish(p, kit, r, back, mouths[i], rnd);
      lamp(p, r.x, r.y, r.w, r.h, kit.light, 0.65);
    });
    for (let i = 0; i < (W * H) / 260; i++) p.patch(rnd.pick('tl'), rnd.int(1, W), rnd.int(1, H), rnd.int(1, 2), rnd.int(1, 2), rnd.int(1, 99), 'j');
    p.each(1, 1, W - 2, H - 2, (x, y) => { if (!isFloor(plain[y][x]) || inside(x, y) || !p.free(x, y, 1, 1)) return; const wall = SIDES.findIndex(([dx, dy]) => isWall(p.at(x + dx, y + dy))); if (wall >= 0 && (x * 7 + y * 13 + o.seed) % 23 === 0) drop(p, 'tocha', x, y, '', BACK[wall]); });
    p.scatter(['ossada', 'pedra', 'teia w1 h1', 'sangue', 'pedra t1'], Math.round((W * H) / 90), rnd.int(1, 999), 'jtl');
    const [first] = ends;
    p.entry(`${first.x + r0(first)} ${first.y + first.h - 1} Entrada`);
    openWays(p, [first.x + r0(first), first.y + first.h - 1]);
  }
  const r0 = (r) => Math.min(r.w - 1, r.w >> 1);

  // Labirinto: um caminho só entre a entrada e a saída, com surpresas nos becos
  const BACK = [90, 180, 270, 0]; // giro de quem encosta na parede de cada lado, na ordem de SIDES
  const MAZES = {
    pedra: { floor: 'j', wall: 'D', dead: ['bau', 'braseiro', 'cristal-eter', 'arma', 'teia w1 h1', 'mochila'], small: ['pedra', 'teia w1 h1', 'sangue'], glow: 'tocha', heart: 'altar' },
    metal: { floor: 'f', wall: 'B', dead: ['caixa-metal', 'terminal', 'rack', 'drone-desligado', 'cofre'], small: ['cabos w1', 'sangue', 'camera'], glow: 'emergencia t1', heart: 'nucleo' },
    mata: { floor: 'n', wall: 'L', dead: ['fogueira', 'bau', 'arbusto t1', 'cristal-eter', 'mochila'], small: ['cogumelos', 'pedra t1', 'cogumelos t1'], glow: 'cogumelos t1', heart: 'fonte' }
  };
  function maze(p, W, H, o, rnd) {
    const q = MAZES[o.kind];
    const [w, h] = [(W - 1) >> 1, (H - 1) >> 1];
    p.fill(q.wall, 0, 0, w * 2 + 1, h * 2 + 1);
    const cell = (x, y) => p.at(1 + x * 2, 1 + y * 2);
    const trail = [[0, 0]];
    p.fill(q.floor, 1, 1, 1, 1);
    while (trail.length) {
      const [x, y] = trail[trail.length - 1];
      const open = SIDES.filter(([dx, dy]) => x + dx >= 0 && y + dy >= 0 && x + dx < w && y + dy < h && cell(x + dx, y + dy) === q.wall);
      if (!open.length) { trail.pop(); continue; }
      const [dx, dy] = rnd.pick(open);
      p.fill(q.floor, 1 + x * 2 + dx, 1 + y * 2 + dy, 1, 1).fill(q.floor, 1 + (x + dx) * 2, 1 + (y + dy) * 2, 1, 1);
      trail.push([x + dx, y + dy]);
    }
    // uma clareira no meio dos grandes
    if (w > 9 && h > 7) { const [a, b] = [2 * (w >> 1) - 1, 2 * (h >> 1) - 1]; p.fill(q.floor, a, b, 5, 3); drop(p, q.heart, a + 1, b); p.light([a + 2.5, b + 1.5, 5, o.kind === 'metal' ? 'ciano' : 'fogo', 0.7].join(' ')); }
    p.each(1, 1, w * 2 - 1, h * 2 - 1, (x, y) => {
      if (p.at(x, y) !== q.floor || !p.free(x, y, 1, 1)) return;
      const walls = SIDES.map(([dx, dy]) => isWall(p.at(x + dx, y + dy)));
      const n = walls.filter(Boolean).length;
      const last = (x === 1 && y === 1) || (x === w * 2 - 1 && y === h * 2 - 1);
      if (last) return;
      if (n === 3 && rnd.chance(0.5)) drop(p, rnd.pick(q.dead), x, y, q.floor, BACK[walls.indexOf(false)] + 180); else if (rnd.chance(0.05)) drop(p, q.glow, x, y, q.floor, BACK[Math.max(0, walls.indexOf(true))]); else if (rnd.chance(0.07)) drop(p, rnd.pick(q.small), x, y, q.floor);
    });
    p.door(`escotilha 1 1 open | escotilha ${w * 2 - 1} ${h * 2 - 1}`).entry('1 1 Entrada');
    openWays(p, [1, 1]);
  }

  // Mina: um túnel com trilhos, ramais escorados até os bolsões de minério e a casa de máquinas na entrada
  function mine(p, W, H, o, rnd) {
    const y = Math.floor(H / 2) - 2; // o túnel tem 4 de altura
    p.fill('k', 0, y, W - 2, 4);
    const pockets = [];
    for (let x = 12, side = rnd.int(0, 1); x < W - 4; x += rnd.int(6, 9), side = 1 - side) {
      [side, rnd.chance(0.45) ? 1 - side : -1].filter((k) => k >= 0).forEach((k) => {
        const reach = k ? H - y - 4 : y;
        if (reach < 6) return;
        const far = rnd.int(4, Math.max(4, reach - 4));
        const by = k ? y + 3 + far : y - far;
        p.fill('k', x, k ? y + 4 : by, 2, far);
        const [rx, ry] = [rnd.int(3, 5), rnd.int(2, Math.max(2, Math.min(4, reach - far + 1)))];
        const cx = clamp(x + rnd.int(-1, 2), rx + 2, W - rx - 3);
        const cy = clamp(by, ry + 2, H - ry - 3);
        p.patch('k', cx, cy, rx, ry, rnd.int(1, 99));
        pockets.push([cx, cy, rx, ry, x, k]);
      });
    }
    const pool = o.water && pockets.length ? rnd.pick(pockets) : null;
    if (pool) p.patch('o', pool[0], pool[1], pool[2] * 0.75, pool[3] * 0.7, 5, 'k').patch('p', pool[0], pool[1], pool[2] * 0.4, pool[3] * 0.35, 5, 'o');
    p.each(0, 0, W, H, (x, b) => { if ((x === 0 || b === 0 || x === W - 1 || b === H - 1) && !(x === 0 && b >= y && b < y + 4)) p.g[b][x] = '.'; });
    for (let i = 0; i < (W * H) / 130; i++) p.patch('l', rnd.int(0, W), rnd.int(0, H), rnd.int(1, 4), rnd.int(1, 2), rnd.int(1, 99), 'k');
    enclose(p, 'F');
    // casa de máquinas, encostada na entrada
    if (y >= 7) {
      p.fill('.', 1, y - 8 < 0 ? 0 : y - 8, 10, Math.min(8, y));
      chamber(p, { wall: 'A', hall: 'a', door: 'porta' }, 'maquinas', 1, y - 7, 9, 7, 0, [[5, y - 1, 1, 'porta']], rnd);
    }
    const train = 6 + 7 * Math.round((W * 0.6 - 6) / 7); // entre duas escoras: elas ficam a cada 7 casas
    p.put(`trilhos 0 ${y + 1} w${W - 4} h2 | vagonete ${rnd.int(5, 8)} ${y + 1.5} | vagonete ${train} ${y + 1.5} | vagonete ${train + 2} ${y + 1.5} | pedregulho ${W - 4} ${y + 1}`);
    for (let x = 4; x < W - 4; x += 7) { p.put(`escora ${x} ${y} r1 w4`); p.light([x + 3.5, y + 2, 4.5, 'quente', 0.6].join(' ')); }
    pockets.forEach(([x, b, rx, ry, tx, k]) => {
      const mid = k ? Math.floor((y + 4 + b - ry) / 2) : Math.floor((y + b + ry) / 2);
      if (p.free(tx, mid, 2, 1)) p.put(`escora ${tx} ${mid} w2`);
      const area = [x - rx, b - ry, rx * 2 + 1, ry * 2 + 1];
      p.light([x + 0.5, b + 0.5, 4, rnd.pick(['quente', 'quente', 'ciano']), 0.6].join(' '));
      p.scatter(['cristal-apagado', 'cristal-apagado', 'pedregulho', 'pedra', 'cristal-eter', 'pedregulho'], 5, rnd.int(1, 999), 'kl', area);
      p.scatter(['caixa', 'vagonete', 'barril t1', 'lanterna', 'mochila'], 2, rnd.int(1, 999), 'kl', area);
    });
    p.scatter(['pedra', 'caixa', 'lanterna', 'barril', 'pedra t1'], Math.round(W / 5), rnd.int(1, 999), 'kl', [2, y, W - 4, 4]);
    p.entry(`0 ${y} Entrada`);
    openWays(p, [0, y]);
  }

  // Esgoto: canais com passeio dos dois lados, pontes de grade, comportas e salas de serviço entre eles
  function sewer(p, W, H, o, rnd) {
    const foul = o.kind === 'toxico' ? 'r' : 'o';
    const n = Math.max(1, Math.round(H / 18));
    const lines = Array.from({ length: n }, (_, i) => Math.round(((i + 0.5) * H) / n) - 1); // topo de cada canal, com 3 de altura
    const m = Math.max(1, Math.round(W / 26));
    const tall = Array.from({ length: m }, (_, i) => Math.round(((i + 0.5) * W) / m) + rnd.int(-3, 3)); // canais em pé
    p.fill('C', 0, 0, W, H);
    lines.forEach((y) => p.fill('c', 0, y - 2, W, 7));
    tall.forEach((x) => p.fill('c', x - 2, 0, 7, H));
    lines.forEach((y) => p.fill(foul, 0, y, W, 3));
    tall.forEach((x) => p.fill(foul, x, 0, 3, H));
    // salas nos blocos que sobram entre os canais
    const cut = (list, end) => [0].concat(list.flatMap((v) => [v - 3, v + 5])).concat(end - 1).reduce((out, v, i, all) => (i % 2 ? out.concat([[all[i - 1], v]]) : out), []);
    const bag = bagOf(rnd, 'agua:2 maquinas deposito guarda ossario:2 monitoramento alojamento');
    const look = { wall: 'C', hall: 'c', door: 'porta' };
    cut(lines, H).forEach(([y0, y1], j) => cut(tall, W).forEach(([x0, x1]) => {
      if (y1 - y0 < 4 || x1 - x0 < 4) return;
      let x = x0;
      split(x1 - x0, 9, 5, rnd).forEach((w) => {
        if (rnd.chance(0.8)) {
          const up = j > 0; // a porta dá para o passeio de cima ou o de baixo
          const id = bag((k) => w - 1 >= (ROOMS[k].min || 3) && w - 1 <= (ROOMS[k].max || 99));
          chamber(p, look, id, x, y0, w + 1, y1 - y0 + 1, up ? 2 : 0, [[x + rnd.int(1, w - 1), up ? y0 : y1, 1, ROOMS[id].door || 'porta']], rnd);
        }
        x += w;
      });
    }));
    // pontes, comportas, canos e escadas para a rua
    lines.forEach((y) => { for (let x = rnd.int(3, 7); x < W - 3; x += rnd.int(10, 15)) if (!tall.some((t) => x > t - 4 && x < t + 5)) p.fill('g', x, y, 2, 3); });
    tall.forEach((x) => { for (let y = 2; y < H - 2; y += rnd.int(9, 13)) if (!lines.some((t) => y > t - 4 && y < t + 5)) p.fill('g', x, y, 3, 2); });
    tall.forEach((x) => lines.forEach((y) => { p.put(`comporta ${x} ${y - 3} | comporta ${x} ${y + 5}`); p.light([x + 1.5, y + 1.5, 6, foul === 'r' ? 'verde' : 'fria', 0.6].join(' ')); }));
    lines.forEach((y, i) => {
      for (let x = 6; x < W - 2; x += 11) p.light([x, y + 1.5, 5, foul === 'r' ? 'verde' : i % 2 ? 'quente' : 'fria', 0.5].join(' '));
      p.scatter(['tubulacao w3 r0', 'lixeira', 'caixa', 'pedra', 'ossada', 'gosma t1 w1 h1', 'cogumelos t1', 'barril', 'cabos'], Math.round(W / 5), rnd.int(1, 999), 'c', [0, y - 2, W, 7]);
      p.scatter(['gosma', 'pneus', 'caixa', 'barril t1'], Math.round(W / 16), rnd.int(1, 999), foul, [0, y, W, 3]);
    });
    const y = lines[0];
    [[1, y - 2], [W - 2, lines[n - 1] + 3]].forEach(([x, b]) => { if (p.free(x, b, 1, 2)) p.door(`escada-mao ${x} ${b} up`); });
    p.entry(`2 ${y - 2} Entrada`);
    openWays(p, [2, y - 2]);
  }

  /* ---------- 8. ESPAÇO E TRILHOS ---------- */
  const CREWS = {
    carga: { rooms: 'carga:4 cabine copa oficina deposito banheiro', wall: 'B' },
    militar: { rooms: 'alojamento:2 arsenal servidores enfermaria comando copa guarda cela', wall: 'B' },
    passageiros: { rooms: 'cabine:4 lanchonete enfermaria horta banheiro criogenia sala', wall: 'A' }
  };
  // Nave: motores atrás, ponte no bico e salas dos dois lados do corredor
  function ship(p, W, H, o, rnd) {
    const q = CREWS[o.kind];
    const look = { wall: q.wall, hall: 'f', door: 'automatica' };
    hull(p, 'f' + q.wall);
    const wide = H >= 17 ? (H % 2 ? 3 : 2) : H % 2 ? 1 : 2;
    const cy = Math.floor((H - wide) / 2);
    const stern = clamp(Math.round(W * 0.16), 5, 9); // parede entre os motores e o corredor
    const bow = Math.floor(W * 0.74) - 1; // parede da ponte
    const bag = bagOf(rnd, q.rooms);
    p.fill(q.wall, stern, 1, 1, H - 2).fill(q.wall, bow, 1, 1, H - 2);
    const doors = [];
    [[1, cy - 1, 0], [cy + wide, H - 1 - cy - wide, 2]].forEach(([y, h, back]) => {
      const front = back ? y : y + h - 1;
      let x = stern;
      if (back) { // a eclusa, com a porta para fora
        p.room('g' + q.wall, x, y, 5, h, 'Eclusa').door(`blindada ${x + 1} ${H - 2} w3 | automatica ${x + 2} ${y}`).put(`emergencia ${x + 1} ${y + 1} | painel-eletrico ${x + 3} ${y + 1}`);
        doors.push([x + 2, y]);
        x += 4;
      }
      split(bow - x, 7, 5, rnd).forEach((w) => {
        const id = bag((k) => w - 1 >= (ROOMS[k].min || 3) && w - 1 <= (ROOMS[k].max || 99));
        const at = [x + rnd.int(1, w - 1), front, 1, ROOMS[id].door || 'automatica'];
        doors.push([at[0], front]);
        chamber(p, look, id, x, y, w + 1, h, back, [at], rnd);
        x += w;
      });
    });
    const room = (id, x, y, w, h, back, door) => { const kit = ROOMS[id]; p.each(x, y, w, h, (a, b) => { if (p.at(a, b) === 'f') p.g[b][a] = kit.floor; }).name(kit.name, x, y, w, h); furnish(p, kit, { x, y, w, h }, back, [door], rnd); lamp(p, x, y, w, h, kit.light); };
    p.door(`blindada ${stern} ${cy} w${wide} | blindada ${bow} ${cy} w${wide}`);
    room('motores', 1, 4, stern - 1, H - 8, 3, [stern, cy, 1, wide]);
    const slope = Math.floor((H / 2 - 4) / 0.6); // o bico afina: a ponte usa só a parte larga
    room('ponte', bow + 1, 3, Math.min(W - bow - 3, Math.max(4, slope)), H - 6, 1, [bow, cy, 1, wide]);
    for (let x = stern + 4; x < bow; x += 7) p.light([x, cy + wide / 2, 4.5, 'ciano', 0.55].join(' '));
    if (wide > 2) furnish(p, { back: '-*5|venda?|-*6|planta?|-*6|terminal?|-*7|banco?', front: '-*7|bebedouro?|-*6|painel-eletrico?|-*7|banco?' }, { x: stern + 1, y: cy, w: bow - stern - 1, h: wide }, 0, doors.map(([a, b]) => [a, b, 1, 1]), rnd);
    p.name('Corredor', stern, cy, bow - stern, wide).entry(`${stern + 2} ${H - 3} Entrada`);
    openWays(p, [stern + 2, H - 3]);
  }

  const MODULES = 'laboratorio horta cabine:2 refeitorio enfermaria maquinas criogenia carga servidores contencao agua alojamento oficina';
  // Estação: módulos de cantos cortados numa grade, ligados por túneis de vidro
  function station(p, W, H, o, rnd) {
    const [nx, ny] = [Math.max(2, Math.floor((W + 4) / 15)), Math.max(1, Math.floor((H + 4) / 14))];
    const [cw, ch] = [Math.floor((W + 4) / nx), Math.floor((H + 4) / ny)];
    const bag = bagOf(rnd, MODULES);
    const look = { wall: 'B', hall: 'f', door: 'automatica', cut: true };
    const boxes = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const [w, h] = [cw - 4 - rnd.int(0, Math.min(2, cw - 12)), ch - 4 - rnd.int(0, Math.min(2, ch - 11))];
      boxes.push({ i, j, x: i * cw + ((cw - 4 - w) >> 1), y: j * ch + ((ch - 4 - h) >> 1), w, h, doors: [] });
    }
    // túneis: o bastante para ligar todos e mais alguns
    const tubes = [];
    const tube = (a, b) => {
      const down = a.i === b.i;
      if (down) { const x = clamp(Math.round((a.x + a.w / 2 + b.x + b.w / 2) / 2) - 1, Math.max(a.x, b.x) + 3, Math.min(a.x + a.w, b.x + b.w) - 5); tubes.push([x - 1, a.y + a.h - 1, 4, b.y - a.y - a.h + 2]); a.doors.push([x, a.y + a.h - 1, 2, 'automatica']); b.doors.push([x, b.y, 2, 'automatica']); } else { const y = clamp(Math.round((a.y + a.h / 2 + b.y + b.h / 2) / 2) - 1, Math.max(a.y, b.y) + 3, Math.min(a.y + a.h, b.y + b.h) - 5); tubes.push([a.x + a.w - 1, y - 1, b.x - a.x - a.w + 2, 4]); a.doors.push([a.x + a.w - 1, y, 2, 'automatica']); b.doors.push([b.x, y, 2, 'automatica']); }
    };
    const at = (i, j) => boxes.find((b) => b.i === i && b.j === j);
    const joined = [boxes[0]];
    const edges = boxes.flatMap((a) => [at(a.i + 1, a.j), at(a.i, a.j + 1)].filter(Boolean).map((b) => [a, b]));
    let rest = rnd.shuffle(edges);
    while (joined.length < boxes.length) { const e = rest.find(([a, b]) => joined.includes(a) !== joined.includes(b)); tube(...e); joined.push(joined.includes(e[0]) ? e[1] : e[0]); rest = rest.filter((x) => x !== e); }
    rest.filter(() => rnd.chance(0.55)).forEach((e) => tube(...e));
    tubes.forEach(([x, y, w, h]) => p.room('gG', x, y, w, h).light([x + w / 2, y + h / 2, 3.5, 'ciano', 0.5].join(' ')));
    const heart = boxes[Math.floor(boxes.length / 2)];
    boxes.forEach((b, i) => {
      const first = !i;
      if (first) b.doors.push([b.x, clamp(b.y + (b.h >> 1) + 2, b.y + 2, b.y + b.h - 4), 2, 'blindada']);
      const id = b === heart && !first ? rnd.pick(['comando', 'nucleo']) : bag((k) => b.w - 2 >= (ROOMS[k].min || 3));
      const back = [0, 1, 2, 3].find((s) => !b.doors.some(([x, y]) => [y === b.y, x === b.x + b.w - 1, y === b.y + b.h - 1, x === b.x][s])) || 0;
      chamber(p, look, id, b.x, b.y, b.w, b.h, back, b.doors, rnd);
    });
    const [, y] = boxes[0].doors[boxes[0].doors.length - 1];
    p.entry(`${boxes[0].x + 1} ${y} Entrada`);
    openWays(p, [boxes[0].x + 1, y]);
  }

  // Metrô: a bilheteria em cima e a plataforma embaixo, com as escadas no mesmo lugar
  function metro(o) {
    const [W, H, up] = lie(o);
    const middle = o.kind === 'ilha';
    const beds = middle ? [1, H - 5] : [Math.floor(H / 2) - 4, Math.floor(H / 2)]; // topo de cada via, com 4 de altura
    const stairs = [Math.floor(W * 0.28), Math.floor(W * 0.7)].flatMap((x) => (middle ? [[x, Math.floor(H / 2) - 1]] : [[x, 2], [x, H - 4]]));
    const finish = (p) => { trim(p); return up ? turned(p, 1) : p; };
    const draw = (n, fn) => () => { const p = plan(W, H); fn(p, randomFrom(o.seed * 31 + n)); return finish(p); };
    const steps = (p, way) => stairs.forEach(([x, y]) => p.door(`escada ${x} ${y} r1 ${way}`));
    const hall = draw(1, (p, rnd) => {
      p.room('dA', 0, 0, W, H, 'Bilheteria');
      steps(p, 'down');
      const look = { wall: 'A', hall: 'd', door: 'automatica' };
      const bag = bagOf(rnd, 'mercadinho lanchonete banheiro guarda eletronicos deposito');
      const deep = middle ? clamp(Math.floor(H * 0.26), 5, 7) : 0;
      const doors = [];
      if (deep) { let x = 0; split(W - 1, 8, 6, rnd).forEach((w) => { const id = bag((k) => w - 1 >= (ROOMS[k].min || 3)); const d = [x + rnd.int(1, w - 2), deep, 2, 'automatica']; chamber(p, look, id, x, 0, w + 1, deep + 1, 0, [d], rnd); doors.push([d[0], d[1], 2, 1]); x += w; }); }
      const gate = Math.floor(W * 0.16);
      [gate, W - 1 - gate].forEach((x) => { for (let y = deep + 1; y < H - 1; y++) if (y % 3 !== 1) p.put(`catraca ${x} ${y} r1`); });
      const y = Math.floor((deep + H) / 2);
      p.door(`automatica 0 ${y} w3 r1 | automatica ${W - 1} ${y} w3 r1`);
      const s = space(p, { x: 1, y: deep + 1, w: W - 2, h: H - deep - 2 }, 0, doors.map(([x, b]) => ({ x, y: b + 1, w: 2, h: 2 })).concat([{ x: 1, y: y - 1, w: 3, h: 5 }, { x: W - 4, y: y - 1, w: 3, h: 5 }]), rnd);
      s.wall('-*2|venda|terminal|lixeira|-*7|tela w4|-*5|banco|planta|-*5|terminal t1|lixeira|-*4|venda t1', deep ? 2 : 0);
      sets(['banco 0 0|banco 0 1 r2', 'planta 0 0|lixeira 1 0', 'balcao 0 0 w2 t1|terminal 0 1 r2'], 2, 2, { top: 3, foot: 3, side: gate + 2, gap: 5 })(s);
      for (let x = 6; x < W - 3; x += 9) for (let b = deep + 4; b < H - 2; b += 7) p.light([x, b, 6, 'fria', 0.6].join(' '));
      p.entry(`1 ${y + 1} Entrada | ${W - 2} ${y + 1} Saída`);
      openWays(p, [1, y + 1]);
    });
    const platform = draw(2, (p, rnd) => {
      p.room('cA', 0, 0, W, H);
      steps(p, 'up');
      beds.forEach((y, i) => {
        p.fill('t', 0, y, W, 4).put(`trilhos 0 ${y + 1} w${W} h2`);
        if (i || rnd.chance(0.5)) { const n = Math.max(1, Math.floor((W - 4) / 10)); const from = rnd.int(1, Math.max(1, W - n * 9 - 1)); for (let k = 0; k < n; k++) p.put(`vagao ${from + k * 9} ${y + (middle ? (i ? 0 : 1) : i ? 1 : 0)} t${i}`); }
      });
      const areas = middle ? [[5, H - 10]] : [[1, beds[0] - 1], [beds[1] + 4, H - 5 - beds[1]]];
      areas.forEach(([y, h], k) => {
        p.name('Plataforma', 0, y, W, h);
        const rims = middle ? [y, y + h - 1] : [k ? y : y + h - 1];
        rims.forEach((b) => p.put(`faixa-perigo 0 ${b} w${W}`));
        const s = space(p, { x: 1, y, w: W - 2, h }, 0, rims.map((b) => ({ x: 0, y: b, w: W, h: 1 })), rnd);
        if (!middle) s.wall('banco|lixeira|-*3|tela w3|-*4|venda|-*3|banco|-*4|venda t1|banco|-*5|tela w3|-*3|banco|lixeira', k ? 2 : 0);
        for (let x = 5; x < W - 3; x += 8) if (p.free(x, y + (h >> 1), 1, 1)) p.put(`pilar ${x} ${y + (h >> 1)} t1`);
        if (middle) sets(['banco 0 0 r2|banco 0 1', 'lixeira 0 0|venda 1 0', 'planta 0 0|banco 0 1', 'tela 0 0 w2 t1'], 2, 2, { top: 2, foot: 2, gap: 4 })(s);
        p.scatter(['mala', 'mochila', 'lixeira', 'planta'], 3, rnd.int(1, 999), 'c', [1, y, W - 2, h]);
        for (let x = 5; x < W - 2; x += 9) p.light([x, y + h / 2, 5.5, 'fria', 0.6].join(' '));
      });
      const [sx, sy] = stairs[0];
      openWays(p, [sx, sy + 2 < H - 1 && isFloor(p.at(sx, sy + 2)) ? sy + 2 : sy - 1]);
    });
    return [['Bilheteria', hall, 0], ['Plataforma', platform, -1]];
  }

  /* ---------- 9. LISTA ----------
     { id, name, env: ambiente, tag: ambiente mais preciso, use: tipos de cena, words: outras palavras que acham o lugar,
       about: o que é, cols, rows, min e max: medidas; floors, rooms, water: opções que ele tem; kinds: variações,
       dark: quanto é escuro, back: fundo, make(o): devolve [[nome, desenho, nível]...] } */
  const place = (id, name, env, use, about, cols, rows, make, more) => GENERATORS.push(Object.assign({ id, name, env, use, about, cols, rows, min: 14, max: 100, dark: 0.45, make }, more));

  const BARS = {
    bar: { main: 'bar', wall: 'C', hall: 'i', door: 'porta', sign: 0 },
    restaurante: { main: 'restaurante', wall: 'E', hall: 'i', door: 'porta', sign: 5 },
    boate: { main: 'boate', wall: 'A', hall: 'f', door: 'porta', sign: 4, gate: 'blindada' }
  };
  const SHOPKINDS = [['mercadinho', 'Mercado'], ['farmacia', 'Farmácia'], ['eletronicos', 'Eletrônicos'], ['roupas', 'Roupas'], ['armas', 'Armas'], ['barbearia', 'Implantes e tatuagem']];
  const WARD = 'planta?|-*3|maca?|-*3|cadeira-rodas?|-*3|banco|-*3|soro?|-*2|lixeira|-*4|cadeira-rodas?|-*2|banco?|-*4|maca?|-*3|planta?';

  place('bar', 'Bar', 'Cidade', 'Conversa, combate', 'Salão com balcão e mesas, cozinha e salas no fundo.', 26, 20, salon((o) => Object.assign({ rows: [[6, 'cozinha deposito banheiro escritorio']], upper: [[7, 'quarto:3 sala banheiro escritorio deposito']] }, BARS[o.kind])),
    { floors: 1, kinds: [{ id: 'bar', name: 'Bar' }, { id: 'restaurante', name: 'Restaurante' }, { id: 'boate', name: 'Boate' }], min: 18, max: 60, dark: 0.55, words: 'boteco taverna bebida comida restaurante boate balada música festa' });
  place('loja', 'Loja', 'Cidade', 'Conversa, roubo', 'Prateleiras, caixa e depósito no fundo.', 22, 18, salon((o) => ({ main: o.kind, wall: 'E', hall: 'i', door: 'porta', sign: ROOMS[o.kind].sign, rows: [[6, 'deposito:2 escritorio banheiro']], upper: [[7, 'kitnet:2 deposito escritorio']] })),
    { floors: 1, kinds: SHOPKINDS.map(([id, name]) => ({ id, name })), min: 18, max: 60, dark: 0.35, words: 'comércio mercado farmácia roupa arma eletrônico compra roubo' });
  place('casa', 'Casa', 'Cidade', 'Conversa, emboscada', 'Sala, cozinha, quartos e jardim na frente.', 22, 19, salon({ main: 'estar', wall: 'E', hall: 'i', door: 'porta', gate: 'porta', garden: true, rows: [[6, 'cozinha banheiro quarto:2']], upper: [[6, 'quarto:3 banheiro escritorio sala']] }),
    { floors: 2, min: 18, max: 40, dark: 0.4, words: 'moradia família sobrado quarto cozinha jardim' });
  place('moradia', 'Moradia', 'Cidade', 'Conversa, perseguição', 'Prédio de apartamentos com portaria.', 36, 21, building({
    wall: 'C', hall: 'i', door: 'porta', lobby: 'recepcao', lounge: 'sala', rows: [[7, 'kitnet:3 lavanderia deposito sala+quarto:2']], upper: [[7, 'kitnet:3 sala+quarto:3']], light: 'quente'
  }), { floors: 3, dark: 0.5, words: 'apartamento prédio condomínio cortiço conjunto habitacional' });
  place('escritorio', 'Escritório', 'Cidade', 'Infiltração, combate', 'Recepção, corredor e salas dos dois lados.', 36, 20, building({
    wall: 'A', hall: 'h', door: 'automatica', lobby: 'recepcao', lounge: 'espera', rows: [[7, 'escritorio:4 reuniao copa servidores banheiro deposito diretoria']], end: 'reuniao diretoria escritorio'
  }), { floors: 2, dark: 0.4, words: 'empresa corporação prédio trabalho computador' });
  place('hotel', 'Hotel', 'Cidade', 'Conversa, emboscada', 'Recepção, serviços no térreo e quartos com banheiro.', 36, 22, building({
    wall: 'C', hall: 'i', door: 'porta', lobby: 'recepcao', lounge: 'espera', rows: [[7, 'refeitorio cozinha lavanderia deposito escritorio banheiro']], upper: [[7, 'quarto-hotel:8 deposito']], end: 'suite', light: 'quente'
  }), { floors: 3, words: 'dormir quarto pensão hospedagem pousada' });
  place('hospital', 'Hospital', 'Cidade', 'Terror, resgate', 'Espera, consultórios, enfermarias e cirurgia.', 40, 22, building({
    wall: 'A', hall: 'd', door: 'automatica', lobby: 'espera', lounge: 'espera', rows: [[7, 'consultorio:3 enfermaria:2 exames farmacia banheiro necroterio copa']], upper: [[7, 'enfermaria:4 consultorio cirurgia banheiro escritorio deposito']], end: 'cirurgia enfermaria exames', deco: WARD
  }), { floors: 2, dark: 0.35, words: 'médico clínica saúde doente ambulância cirurgia' });
  place('delegacia', 'Delegacia', 'Cidade', 'Fuga, conversa', 'Recepção, salas de interrogatório, celas e arsenal.', 34, 20, building({
    wall: 'A', hall: 'd', door: 'automatica', lobby: 'recepcao', lounge: 'espera', rows: [[7, 'escritorio:3 interrogatorio:2 copa vestiario banheiro'], [5, 'cela:4 arsenal cela:2 deposito']], upper: [[7, 'escritorio:3 reuniao servidores banheiro diretoria']], end: 'monitoramento escritorio'
  }), { floors: 1, dark: 0.35, words: 'polícia guarda cela preso segurança posto' });
  place('prisao', 'Prisão', 'Cidade', 'Fuga, resgate', 'Blocos de celas, guarda, refeitório e banhos.', 42, 34, building({
    wall: 'A', hall: 'a', door: 'automatica', entrance: 'blindada', gate: 'blindada', lobby: 'recepcao', lounge: 'monitoramento', rows: [[4, 'cela'], [8, 'refeitorio guarda chuveiros enfermaria lavanderia interrogatorio alojamento cozinha']], upper: [[4, 'cela']], end: 'monitoramento refeitorio arsenal', deco: 'camera?|-*8|emergencia?|-*9|camera?|-*9'
  }), { floors: 1, dark: 0.5, words: 'cadeia presídio cela preso penitenciária' });
  place('templo', 'Templo', 'Cidade', 'Chefe, terror', 'Nave com altar e bancos, e salas no fundo.', 26, 26, salon({ main: 'nave', wall: 'D', hall: 'j', door: 'porta', gate: 'porta', garden: true, rows: [[6, 'biblioteca ossario quarto deposito']], upper: [[7, 'quarto:3 biblioteca ritual capela']] }),
    { floors: 1, min: 20, max: 60, dark: 0.65, words: 'igreja culto altar religião seita catedral ritual' });
  place('estacionamento', 'Estacionamento', 'Cidade', 'Emboscada, perseguição', 'Vagas, pilares e carros em vários andares.', 34, 22, (o) => floorsOf(o, (p, W, H, f, rnd) => parking(p, W, H, f, o, rnd)),
    { floors: 2, min: 18, dark: 0.6, words: 'garagem carro vaga prédio' });
  place('laboratorio', 'Laboratório', 'Indústria', 'Infiltração, terror', 'Bancadas, tanques, contenção e servidores.', 40, 22, building({
    wall: 'B', hall: 'f', door: 'automatica', gate: 'blindada', lobby: 'recepcao', lounge: 'espera', rows: [[8, 'laboratorio:4 cultivo contencao servidores escritorio vestiario implantes exames deposito']], end: 'contencao cultivo nucleo comando', light: 'ciano'
  }), { floors: 2, dark: 0.5, words: 'pesquisa cientista experimento tanque empresa' });
  place('fabrica', 'Fábrica', 'Indústria', 'Combate, infiltração', 'Linha de montagem, prensas e salas no fundo.', 36, 26, salon({ main: 'montagem', garage: true, wall: 'A', hall: 'f', door: 'automatica', rows: [[7, 'escritorio vestiario maquinas deposito banheiro']], upper: [[7, 'escritorio:3 reuniao servidores copa diretoria']] }),
    { floors: 1, min: 22, dark: 0.5, words: 'indústria montagem robô produção esteira prensa' });
  place('deposito', 'Depósito', 'Indústria', 'Combate, infiltração', 'Contêineres, prateleiras altas e portão de carga.', 34, 24, salon({ main: 'galpao', garage: true, wall: 'B', hall: 'f', door: 'porta', rows: [[6, 'escritorio guarda banheiro deposito vestiario']], upper: [[7, 'escritorio:2 servidores copa deposito']] }),
    { floors: 1, min: 20, dark: 0.55, words: 'galpão armazém carga contêiner caixa' });
  place('usina', 'Usina', 'Indústria', 'Chefe, infiltração', 'Máquinas, tubulações e o núcleo na ponta.', 42, 22, building({
    wall: 'B', hall: 'f', door: 'automatica', gate: 'blindada', lobby: 'recepcao', lounge: 'monitoramento', rows: [[8, 'maquinas:3 agua:2 servidores oficina vestiario monitoramento deposito escritorio']], end: 'nucleo', light: 'ciano', deco: 'tubulacao w3?|valvula?|-*5|emergencia?|-*4|tubulacao w4?|-*6|painel-eletrico?|-*5|barril t2?|-*4'
  }), { floors: 1, dark: 0.55, words: 'energia reator núcleo éter nuclear radiação' });
  place('bunker', 'Bunker', 'Subterrâneo', 'Cerco, exploração', 'Abrigo sem janelas, com andares para baixo.', 36, 21, building({
    wall: 'A', hall: 'a', door: 'porta', down: true, closed: true, entrance: 'blindada', gate: 'blindada', lobby: 'recepcao', lounge: 'sala', rows: [[7, 'alojamento:2 refeitorio cozinha deposito:2 agua maquinas arsenal enfermaria horta chuveiros']], end: 'comando nucleo monitoramento', deco: 'caixa?|-*4|barril t1?|-*5|emergencia?|-*4|caixa-metal?|-*6|hidrante?|-*5'
  }), { floors: 2, down: true, dark: 0.65, words: 'abrigo sobrevivência subsolo refúgio' });
  const STREETS = {
    comercio: { shops: 'lanchonete:2 mercadinho:2 eletronicos roupas armas barbearia farmacia lavanderia oficina restaurante bar', back: 'deposito:2 banheiro escritorio cozinha quarto', walls: 'ACEAC' },
    moradia: { shops: 'sala:3 kitnet:3 mercadinho lavanderia oficina lanchonete', back: 'quarto:3 cozinha banheiro copa', walls: 'CECEA' },
    industria: { shops: 'oficina:2 deposito:3 maquinas laboratorio escritorio servidores', back: 'deposito escritorio vestiario maquinas banheiro', walls: 'BACBA' }
  };
  const outdoors = (draw) => (o) => floorsOf(o, (p, W, H, f, rnd) => draw(p, W, H, o, rnd));
  // Lugar comprido: o lado maior tem pelo menos long casas
  const atLeast = (long, make) => (o) => make(Object.assign({}, o, o.cols >= o.rows ? { cols: Math.max(o.cols, long) } : { rows: Math.max(o.rows, long) }));
  place('floresta', 'Floresta', 'Zona externa', 'Exploração, emboscada', 'Trilha entre árvores, com um ponto de interesse.', 40, 30, outdoors(land),
    { kinds: [{ id: 'mata', name: 'Mata' }, { id: 'pantano', name: 'Pântano' }, { id: 'seco', name: 'Mata seca' }, { id: 'campo', name: 'Campo' }], water: true, dark: 0.3, words: 'mato selva bosque árvore rio natureza pântano brejo' });
  place('deserto', 'Deserto', 'Zona externa', 'Exploração, perseguição', 'Areia, rochas e restos no caminho.', 44, 30, outdoors(land),
    { kinds: [{ id: 'dunas', name: 'Dunas' }, { id: 'canion', name: 'Cânion' }], water: false, dark: 0.12, words: 'areia dunas cânion oásis seco ermo' });
  place('praca', 'Praça', 'Cidade', 'Conversa, perseguição', 'Canteiros, bancos e uma fonte ou um lago no meio.', 36, 28, outdoors(square),
    { kinds: [{ id: 'praca', name: 'Praça' }, { id: 'parque', name: 'Parque' }], min: 20, dark: 0.35, words: 'parque jardim fonte lago banco árvore largo' });
  place('feira', 'Feira', 'Cidade', 'Perseguição, conversa', 'Fileiras de bancas, a céu aberto ou cobertas.', 34, 24, outdoors(fair),
    { kinds: [{ id: 'aberta', name: 'Aberta' }, { id: 'coberta', name: 'Coberta' }], min: 18, dark: 0.4, words: 'mercado camelô barraca banca comércio' });
  place('cemiterio', 'Cemitério', 'Cidade', 'Terror, emboscada', 'Tumbas em fileiras, capela e cripta.', 34, 28, outdoors(graves), { min: 24, dark: 0.6, words: 'túmulo tumba cripta capela enterro morto' });
  place('terraco', 'Terraço', 'Cidade', 'Fuga, combate', 'Tetos vizinhos ligados por tábuas.', 38, 28, outdoors(roofs), { min: 14, dark: 0.6, words: 'telhado cobertura topo heliponto teto' });
  place('acampamento', 'Acampamento', 'Zona externa', 'Resgate, conversa', 'Barracas em volta de uma fogueira ou atrás de uma cerca.', 34, 26, outdoors(tents),
    { kinds: [{ id: 'viajantes', name: 'Viajantes' }, { id: 'militar', name: 'Militar' }, { id: 'refugiados', name: 'Refugiados' }], min: 20, dark: 0.5, words: 'barraca tenda fogueira refugiado soldado viajante' });
  place('ruinas', 'Ruínas', 'Zona externa', 'Exploração, terror', 'Prédios caídos com paredes quebradas e mato.', 38, 28, outdoors(ruins),
    { kinds: [{ id: 'templo', name: 'Templo' }, { id: 'cidade', name: 'Cidade' }, { id: 'vila', name: 'Vila' }], dark: 0.4, words: 'escombros destruído abandonado antigo' });
  place('estrada', 'Estrada', 'Zona externa', 'Emboscada, cerco', 'Pista no ermo com posto, bloqueio ou acidente.', 44, 26, outdoors(road),
    { kinds: [{ id: 'posto', name: 'Posto de combustível' }, { id: 'bloqueio', name: 'Bloqueio' }, { id: 'acidente', name: 'Acidente' }], min: 24, dark: 0.45, words: 'rodovia posto gasolina bloqueio acidente caminhão' });
  place('base', 'Base', 'Zona externa', 'Infiltração, cerco', 'Terreno cercado com torres, pátios e prédios.', 48, 34, outdoors((p, W, H, o, rnd) => compound(p, W, H, GROUNDS.base, rnd)),
    { min: 26, dark: 0.5, words: 'quartel militar exército soldado heliponto' });
  place('ferro-velho', 'Ferro-velho', 'Indústria', 'Emboscada, exploração', 'Pátio cercado com sucata, prensa e oficina.', 40, 28, outdoors((p, W, H, o, rnd) => compound(p, W, H, GROUNDS['ferro-velho'], rnd)),
    { min: 24, dark: 0.55, words: 'sucata lixão desmanche carro peças' });
  place('caverna', 'Caverna', 'Subterrâneo', 'Exploração, chefe', 'Galerias naturais com salões e restos de quem passou.', 44, 32, outdoors(cave),
    { kinds: [{ id: 'natural', name: 'Natural' }, { id: 'cristais', name: 'Cristais' }, { id: 'lava', name: 'Lava' }], water: true, dark: 0.85, words: 'gruta túnel rocha cristal lava éter' });
  place('mina', 'Mina', 'Subterrâneo', 'Exploração, terror', 'Túnel com trilhos, ramais e bolsões de minério.', 46, 30, outdoors(mine), { water: false, min: 22, dark: 0.85, words: 'túnel minério trilho vagonete garimpo' });
  place('esgoto', 'Esgoto', 'Subterrâneo', 'Perseguição, terror', 'Canais, pontes e salas de serviço.', 42, 28, outdoors(sewer),
    { kinds: [{ id: 'agua', name: 'Água' }, { id: 'toxico', name: 'Ácido' }], min: 18, dark: 0.85, words: 'canal galeria água bueiro ácido' });
  place('masmorra', 'Masmorra', 'Subterrâneo', 'Exploração, combate', 'Salas de pedra ligadas por corredores.', 42, 32, outdoors(dungeon), { rooms: 9, min: 16, dark: 0.85, words: 'calabouço cripta prisão pedra tesouro dungeon' });
  place('labirinto', 'Labirinto', 'Subterrâneo', 'Perseguição, terror', 'Um caminho só entre a entrada e a saída.', 31, 23, outdoors(maze),
    { kinds: [{ id: 'pedra', name: 'Pedra' }, { id: 'metal', name: 'Metal' }, { id: 'mata', name: 'Mata' }], min: 9, dark: 0.7, words: 'corredor perdido cerca viva' });
  place('ninho', 'Ninho', 'Subterrâneo', 'Chefe, terror', 'Galerias com casulos, teias e ácido.', 40, 30, outdoors((p, W, H, o, rnd) => cave(p, W, H, Object.assign({}, o, { kind: 'ninho' }), rnd)), { tag: 'Abismo', dark: 0.85, words: 'colmeia criatura casulo teia gosma abismo' });
  place('metro', 'Metrô', 'Cidade', 'Perseguição, combate', 'Bilheteria em cima, trilhos e plataforma embaixo.', 44, 22, metro,
    { kinds: [{ id: 'ilha', name: 'Plataforma no meio' }, { id: 'lados', name: 'Plataforma dos lados' }], min: 18, dark: 0.45, words: 'trem estação trilho plataforma subterrâneo transporte' });
  place('nave', 'Nave', 'Espaço', 'Combate, cerco', 'Motores atrás, ponte no bico e salas no corredor.', 44, 19, atLeast(24, outdoors(ship)),
    { kinds: [{ id: 'carga', name: 'Carga' }, { id: 'militar', name: 'Militar' }, { id: 'passageiros', name: 'Passageiros' }], min: 13, dark: 0.5, back: 'stars', words: 'espaçonave cargueiro transporte tripulação foguete' });
  place('estacao', 'Estação espacial', 'Espaço', 'Exploração, terror', 'Módulos ligados por túneis de vidro.', 46, 28, outdoors(station), { min: 26, dark: 0.45, back: 'stars', words: 'órbita orbital módulo espaço plataforma sideral' });
  place('arena', 'Arena', 'Indústria', 'Duelo, chefe', 'Piso com barreiras e arquibancada em volta.', 30, 24, outdoors(arena),
    { kinds: [{ id: 'metal', name: 'Metal' }, { id: 'areia', name: 'Areia' }], min: 18, max: 60, dark: 0.45, words: 'luta combate torneio gladiador plateia ringue' });
  place('rua', 'Rua', 'Cidade', 'Perseguição, emboscada', 'Pista, calçadas e prédios abertos dos dois lados.', 46, 32, outdoors((p, W, H, o, rnd) => street(p, W, H, STREETS[o.kind], rnd)),
    { kinds: [{ id: 'comercio', name: 'Comércio' }, { id: 'moradia', name: 'Moradia' }, { id: 'industria', name: 'Indústria' }], dark: 0.6, min: 20, words: 'avenida quarteirão bairro loja calçada beco trânsito carro' });
})();
