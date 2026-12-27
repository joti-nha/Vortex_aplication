/* =====================================================================
   VORTEX | mapas-prancheta.js
   A prancheta em que os mapas prontos e as construções são desenhados em texto
   curto, os geradores e a montagem com as opções da página Novo mapa. Só é
   baixado quando alguém abre a aba Mapas (quem pede é o mapas.js).
   Os lugares ficam em mapas-prontos.js e mapas-construcoes.js.
   Índice: 1 Prancheta · 2 Geradores · 3 Montar
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const ART = window.VORTEX_MAPAS_ARTE;
  const { isFloor, isWall } = M;
  const { hash } = ART;

  /* ---------- 1. PRANCHETA ----------
     Um andar em construção. As peças são escritas em texto curto, separadas por "|":
       put('sofa 3 4 r1 t2')   peça, casa do canto de cima à esquerda e opções
     r1 r2 r3: quartos de volta · a30: ângulo · t2: cor · w3 h2: tamanho · f: espelhada · x: apagada
     Nas portas entra o estado (open, locked, broken, up, down) e o lado da parede é descoberto sozinho. */
  const COLORS = { quente: '#ffcf8a', fria: '#dbe9ff', rosa: '#ff5fa8', ciano: '#5fe3ff', vermelha: '#ff4a50', verde: '#7af0a0', roxa: '#b57bff', fogo: '#ff9a4a' };
  function plan(cols, rows, base) {
    const g = Array.from({ length: rows }, () => Array(cols).fill(base || '.'));
    const items = [];
    const names = [];
    const at = (x, y) => (g[y] && g[y][x]) || '';
    const words = (text) => text.split('|').map((t) => t.trim().split(/\s+/)).filter((t) => t[0]);
    const options = (list) => {
      const o = {};
      list.forEach((q) => {
        const n = parseFloat(q.slice(1));
        if (/^r\d$/.test(q)) o.rot = n * 90; else if (/^a\d+$/.test(q)) o.rot = n; else if (/^t\d$/.test(q)) o.tint = n; else if (/^w[\d.]+$/.test(q)) o.w = n; else if (/^h[\d.]+$/.test(q)) o.h = n; else if (q === 'f') o.flip = true; else if (q === 'x') o.off = true; else o.state = q;
      });
      return o;
    };
    const place = (it, x, y) => { const [w, h] = M.spanOf(it); it.x = x + w / 2; it.y = y + h / 2; it.id = 'p' + items.length; it.z = items.length; items.push(it); return it; };
    const api = {
      cols, rows, g, items, at,
      each(x, y, w, h, fn) { for (let b = Math.max(0, y); b < Math.min(rows, y + h); b++) for (let a = Math.max(0, x); a < Math.min(cols, x + w); a++) fn(a, b); return api; },
      fill(ch, x, y, w, h) { return api.each(x, y, w, h, (a, b) => { g[b][a] = ch; }); },
      // 'iC': piso i com parede C em volta. O tamanho conta a parede, então salas vizinhas dividem a mesma
      room(look, x, y, w, h, name) { api.each(x, y, w, h, (a, b) => { g[b][a] = a === x || b === y || a === x + w - 1 || b === y + h - 1 ? look[1] : look[0]; }); return name ? api.name(name, x, y, w, h) : api; },
      // Sala de oito lados. cx e cy: o meio; r: meia largura; cut: quanto sobra dos cantos. Só uma letra em look faz só o piso
      octagon(look, cx, cy, r, cut, name) {
        const inside = (x, y) => { const [a, b] = [Math.abs(x + 0.5 - cx), Math.abs(y + 0.5 - cy)]; return a <= r && b <= r && a + b <= cut; };
        api.each(0, 0, cols, rows, (x, y) => {
          if (!inside(x, y)) return;
          let edge = false;
          for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (!inside(x + a, y + b)) edge = true;
          g[y][x] = edge && look[1] ? look[1] : look[0];
        });
        return name ? api.name(name, cx - r, cy - r, r * 2, r * 2) : api;
      },
      name(text, x, y, w, h) { names.push({ k: 'name', name: text, x: x + w / 2, y: y + h / 2 }); return api; },
      // Mancha de borda irregular. on: só por cima destas letras
      patch(ch, cx, cy, rx, ry, seed, on) { return api.each(Math.floor(cx - rx - 2), Math.floor(cy - ry - 2), Math.ceil(rx * 2 + 5), Math.ceil(ry * 2 + 5), (x, y) => { const q = Math.atan2((y + 0.5 - cy) / ry, (x + 0.5 - cx) / rx); const wave = 1 + 0.16 * Math.sin(q * 3 + seed) + 0.1 * Math.sin(q * 5 + seed * 2.3); if (Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry) < wave && (!on || on.includes(g[y][x]))) g[y][x] = ch; }); },
      // Rio, trilha ou túnel que passa pelos pontos [x, y, x, y...]
      trail(ch, pts, wide, seed, on) {
        for (let i = 0; i + 3 < pts.length; i += 2) {
          const n = Math.ceil(Math.hypot(pts[i + 2] - pts[i], pts[i + 3] - pts[i + 1]) * 2) || 1;
          for (let k = 0; k <= n; k++) {
            const t = k / n; const s = t * t * (3 - 2 * t);
            const x = pts[i] + (pts[i + 2] - pts[i]) * t + Math.sin((i + t) * 2.1 + seed) * 0.7;
            const y = pts[i + 1] + (pts[i + 3] - pts[i + 1]) * s;
            const r = wide / 2 + Math.sin((i * 3 + k) * 0.7 + seed) * 0.25;
            api.each(Math.floor(x - r), Math.floor(y - r), Math.ceil(wide + 2), Math.ceil(wide + 2), (a, b) => { if (Math.hypot(a + 0.5 - x, b + 0.5 - y) <= r && (!on || on.includes(g[b][a]))) g[b][a] = ch; });
          }
        }
        return api;
      },
      put(text) { words(text).forEach(([id, x, y, ...rest]) => { if (!ART.PIECES[id]) throw new Error('Peça desconhecida: ' + id); place(M.pieceItem(id, false, options(rest)), Number(x), Number(y)); }); return api; },
      door(text) {
        words(text).forEach(([id, a, b, ...rest]) => {
          const [x, y] = [Number(a), Number(b)];
          const o = options(rest);
          const it = M.pieceItem(id, true, o);
          if (ART.DOORS[id].wall && o.rot === undefined) it.rot = isWall(at(x - 1, y)) && isWall(at(x + it.w, y)) ? 0 : 90;
          place(it, x, y);
        });
        return api;
      },
      // Repete as mesmas peças n vezes, andando dx e dy a cada vez. kind: 'door' ou 'light' quando não são peças
      rep(n, dx, dy, text, kind) {
        const k = kind === 'light' ? 0 : 1; // onde fica o x
        for (let i = 0; i < n; i++) api[kind || 'put'](words(text).map((w) => { w[k] = Number(w[k]) + dx * i; w[k + 1] = Number(w[k + 1]) + dy * i; return w.join(' '); }).join('|'));
        return api;
      },
      light(text) { words(text).forEach(([x, y, r, color, power]) => { items.push({ id: 'p' + items.length, z: items.length, k: 'light', x: Number(x), y: Number(y), r: Number(r), color: COLORS[color] || color, power: Number(power || 0.75) }); }); return api; },
      entry(text) { text.split('|').forEach((t) => { const [, x, y, name] = t.trim().match(/^(\S+) (\S+) (.+)$/); items.push({ id: 'p' + items.length, z: items.length, k: 'entry', x: Number(x) + 0.5, y: Number(y) + 0.5, name }); }); return api; },
      // Espalha peças soltas no que estiver livre: list de nomes, n quantas, on em que pisos
      scatter(list, n, seed, on, area) {
        const [x0, y0, w, h] = area || [0, 0, cols, rows];
        for (let i = 0, tries = 0; i < n && tries < n * 30; tries++) {
          const [id, ...rest] = list[Math.floor(hash(tries, seed, 1) * list.length)].split(' ');
          const o = Object.assign({ rot: Math.floor(hash(seed, tries, 2) * 4) * 90 }, options(rest));
          const it = M.pieceItem(id, false, o);
          const [a, b] = M.spanOf(it);
          const x = x0 + Math.floor(hash(tries, seed, 3) * (w - a + 1));
          const y = y0 + Math.floor(hash(seed, tries, 4) * (h - b + 1));
          if (!api.free(x, y, a, b, on)) continue;
          place(it, x, y);
          i++;
        }
        return api;
      },
      free(x, y, w, h, on) {
        for (let b = Math.floor(y); b < Math.ceil(y + h); b++) for (let a = Math.floor(x); a < Math.ceil(x + w); a++) if (!at(a, b) || !(on ? on.includes(at(a, b)) : isFloor(at(a, b)))) return false;
        return !items.some((it) => { if (it.k === 'light') return false; const q = M.boundsOf(it); return q.x < x + w - 0.05 && q.x + q.w > x + 0.05 && q.y < y + h - 0.05 && q.y + q.h > y + 0.05; });
      },
      done: () => ({ rows: g.map((r) => r.join('')), items, names })
    };
    return api;
  }

  // Casco de nave: corpo comprido com o bico à direita
  function hull(p, look) {
    const middle = (p.rows - 1) / 2;
    const half = (x) => (x < 0 || x >= p.cols ? 0 : x < 3 ? middle - 3 : x < p.cols * 0.74 ? middle - 0.5 : middle - 0.5 - (x - p.cols * 0.74) * 0.6);
    const inside = (x, y) => Math.abs(y - middle) <= half(x);
    return p.each(0, 0, p.cols, p.rows, (x, y) => {
      if (!inside(x, y)) return;
      let edge = false;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (!inside(x + a, y + b)) edge = true;
      p.fill(edge ? look[1] : look[0], x, y, 1, 1);
    });
  }

  /* ---------- 2. GERADORES ----------
     A mesma semente dá sempre o mesmo resultado. */
  // Salas do Prédio. far: encostado na parede do fundo; side: nas paredes laterais; mid: no meio da sala
  const ROOMS = {
    escritorio: { name: 'Escritório', floor: 'h', light: 'quente', far: 'planta|estante w3|arquivo|arquivo t1|impressora', mid: (box, put) => { for (let y = 1; y + 2 < box.h; y += 3) for (let x = 1; x + 2 <= box.w; x += 3) { put('mesa-computador', x, y, { tint: y % 4 }); put('cadeira', x + 0.5, y + 1, { rot: 180, tint: 3 }); } } },
    reuniao: { name: 'Reunião', floor: 'h', light: 'fria', far: 'tela w4', side: 'planta|bebedouro', mid: (box, put) => { const w = Math.min(5, box.w - 2); const x = (box.w - w) / 2; const y = Math.max(2, Math.round((box.h - 2) / 2)); if (w < 3) { if (put('mesa-redonda', (box.w - 2) / 2, y, { w: 2, h: 2 })) { put('cadeira', (box.w - 1) / 2, y - 1, { tint: 3 }); put('cadeira', (box.w - 1) / 2, y + 2, { rot: 180, tint: 3 }); } return; } if (!put('mesa-reuniao', x, y, { w, h: 2 })) return; for (let i = 0; i + 1 <= w - 1; i += 2) { put('cadeira', x + 0.5 + i, y - 1, { tint: 3 }); put('cadeira', x + 0.5 + i, y + 2, { rot: 180, tint: 3 }); } } },
    copa: { name: 'Copa', floor: 'd', light: 'quente', far: 'geladeira|fogao|pia|venda', mid: (box, put) => { const x = (box.w - 2) / 2; const y = Math.max(2, Math.round((box.h - 2) / 2)); if (put('mesa-redonda', x, y, { w: 2, h: 2 })) { put('cadeira', x - 1, y + 0.5, { rot: 270, tint: 1 }); put('cadeira', x + 2, y + 0.5, { rot: 90, tint: 1 }); } } },
    servidores: { name: 'Servidores', floor: 'g', light: 'ciano', far: 'painel-eletrico|terminal', mid: (box, put) => { for (let y = 2; y + 1 < box.h; y += 2) put('rack', 1, y, { w: Math.max(1, box.w - 2), h: 1 }); } },
    banheiro: { name: 'Banheiro', floor: 'e', light: 'fria', far: 'pia|pia|pia', side: 'lavatorio|lavatorio|biombo w2|biombo w2' },
    deposito: { name: 'Depósito', floor: 'a', light: 'quente', far: 'estante w3 t1|caixa|barril t1|caixa-metal', side: 'caixa t1|caixa-metal t2|barril t2', mid: (box, put) => { put('pilha-caixas', Math.floor(box.w / 2) - 1, Math.floor(box.h / 2)); } },
    quarto: { name: 'Quarto', floor: 'i', light: 'quente', far: 'cama t1|guarda-roupa|planta', side: 'mesa w1|mala|poltrona t1', mid: (box, put) => { put('tapete', 1, 2.5, { w: Math.min(3, box.w - 2), h: 1.6, tint: 1 }); } },
    sala: { name: 'Sala', floor: 'i', light: 'quente', far: 'televisao|estante w2|planta', side: 'poltrona t2|jukebox', mid: (box, put) => { const w = Math.min(3, box.w - 2); put('tapete', (box.w - w) / 2, 1.6, { w, h: 2 }); put('sofa', (box.w - w) / 2, 3.6, { w, h: 1, rot: 180, tint: 2 }); } },
    laboratorio: { name: 'Laboratório', floor: 'e', light: 'fria', far: 'reagentes w3|centrifuga|microscopio|amostras|lavatorio', side: 'tanque|tanque t1|botijao', mid: (box, put) => { const w = Math.min(5, box.w - 2); for (let y = 2; y + 2 < box.h; y += 3) { put('bancada', 1, y, { w, h: 1 }); put('cadeira', 2, y + 1, { rot: 180, tint: 3 }); } } },
    enfermaria: { name: 'Enfermaria', floor: 'e', light: 'fria', far: 'cama-hospitalar|soro|cama-hospitalar t1|monitor|cama-hospitalar t2', side: 'remedios|pia' }
  };
  const KINDS = [
    { id: 'escritorios', name: 'Escritórios', wall: 'A', hall: 'd', door: 'automatica', rooms: ['escritorio', 'reuniao', 'escritorio', 'copa', 'servidores', 'banheiro', 'escritorio', 'deposito'] },
    { id: 'moradia', name: 'Moradia', wall: 'C', hall: 'i', door: 'porta', rooms: ['quarto', 'sala', 'banheiro', 'quarto', 'copa', 'quarto', 'deposito'] },
    { id: 'pesquisa', name: 'Pesquisa', wall: 'B', hall: 'f', door: 'automatica', rooms: ['laboratorio', 'servidores', 'laboratorio', 'enfermaria', 'escritorio', 'banheiro', 'deposito'] }
  ];
  // box: o lado de dentro da sala. top: a sala fica acima do corredor, então o fundo dela é a parede de cima
  function furnish(p, kit, box, top, door) {
    const fits = (x, y, w, h) => x >= box.x && y >= box.y && x + w <= box.x + box.w && y + h <= box.y + box.h && !(x < door + 1 && x + w > door && (top ? y + h > box.y + box.h - 2 : y < box.y + 2)) && p.free(x, y, w, h);
    const place = (id, extra, x, y) => { // x e y no canto, já girado; devolve false se não couber
      const it = M.pieceItem(id, false, extra);
      const [w, h] = M.spanOf(it);
      if (!fits(x, y, w, h)) return false;
      it.x = x + w / 2; it.y = y + h / 2; it.id = 'p' + p.items.length; it.z = p.items.length;
      p.items.push(it);
      return true;
    };
    const list = (text) => text.split('|').map((t) => { const [id, ...rest] = t.split(' '); const o = {}; rest.forEach((q) => { if (q[0] === 'w') o.w = Number(q.slice(1)); else o.tint = Number(q.slice(1)); }); return [id, o]; });
    // No meio, as medidas contam do fundo da sala; embaixo do corredor tudo vira de cabeça para baixo
    if (kit.mid) kit.mid(box, (id, x, y, o) => { const extra = Object.assign({}, o); const [, h] = M.spanOf(M.pieceItem(id, false, extra)); if (!top) extra.rot = ((extra.rot || 0) + 180) % 360; return place(id, extra, box.x + x, top ? box.y + y : box.y + box.h - y - h); });
    let along = 0;
    list(kit.far || '').forEach(([id, o]) => { if (!ART.PIECES[id]) return; const extra = Object.assign({ rot: top ? 0 : 180 }, o); const [w, h] = M.spanOf(M.pieceItem(id, false, extra)); if (place(id, extra, box.x + along, top ? box.y : box.y + box.h - h)) along += w; });
    [270, 90].forEach((rot, side) => { let y = 1; list(kit.side || '').filter((_, i) => i % 2 === side).forEach(([id, o]) => { if (!ART.PIECES[id]) return; const extra = Object.assign({ rot }, o); const [w, h] = M.spanOf(M.pieceItem(id, false, extra)); for (; y + h <= box.h; y++) if (place(id, extra, side ? box.x + box.w - w : box.x, top ? box.y + y : box.y + box.h - y - h)) { y += h; break; } }); });
  }
  function tower(o) {
    const kind = KINDS.find((k) => k.id === o.kind) || KINDS[0];
    const lying = o.cols >= o.rows;
    const [W, H] = lying ? [o.cols, o.rows] : [o.rows, o.cols];
    const wide = H >= 17 ? 3 : 2;
    const y0 = Math.floor((H - wide) / 2);
    return Array.from({ length: o.floors }, (_, f) => [f ? f + 'º andar' : 'Térreo', () => {
      const rnd = M.randomFrom(o.seed * 31 + f * 977);
      const p = plan(W, H);
      p.room(kind.hall + kind.wall, 0, 0, W, H);
      const bag = [];
      [[0, y0, true], [y0 + wide, H - y0 - wide, false]].forEach(([top, deep, above]) => {
        const cuts = [];
        for (let x = 0; x < W - 1;) { const left = W - 1 - x; const w = left <= 10 ? left : left < 14 ? Math.floor(left / 2) : rnd.int(5, 9); cuts.push([x, w]); x += w; }
        cuts.forEach(([x, w]) => {
          if (!bag.length) { const next = kind.rooms.slice(); while (next.length) bag.push(next.splice(rnd.int(0, next.length - 1), 1)[0]); }
          const kit = ROOMS[bag.pop()];
          const box = { x: x + 1, y: top + 1, w: w - 1, h: deep - 2 };
          p.room(kit.floor + kind.wall, x, top, w + 1, deep, kit.name);
          const door = x + rnd.int(2, Math.max(2, w - 2));
          p.door(kind.door + ' ' + door + ' ' + (above ? top + deep - 1 : top) + ' r0');
          if (w > 4) p.door('janela ' + (x + Math.floor((w - 1) / 2)) + ' ' + (above ? 0 : H - 1) + ' r0 w2');
          furnish(p, kit, box, above, door);
          p.light((x + w / 2 + 0.5) + ' ' + (top + deep / 2) + ' ' + Math.min(6, Math.round(Math.max(w, deep) * 0.7)) + ' ' + kit.light + ' .7');
        });
      });
      // a escada que sobe fica numa ponta do corredor e, no andar seguinte, a que desce fica na mesma ponta
      const stairs = (right, state) => p.door('escada ' + (right ? W - (wide === 3 ? 4 : 5) : 2) + ' ' + y0 + (wide === 3 ? ' ' : right ? ' r1 ' : ' r3 ') + state);
      if (f + 1 < o.floors) stairs(f % 2 === 0, 'up');
      if (f) stairs(f % 2 === 1, 'down');
      if (!f) p.door((kind.door === 'porta' ? 'automatica' : kind.door) + ' 0 ' + y0 + ' w2 r1').entry('1 ' + y0 + ' Entrada');
      for (let x = 5; x < W - 2; x += 8) p.light(x + ' ' + (y0 + wide / 2) + ' 5 fria .55');
      p.name('Corredor', 1, y0, W - 2, wide);
      return lying ? p : turned(p, 1);
    }]);
  }
  // Masmorra, Caverna e Labirinto: o motor faz o traçado; aqui ele ganha piso, parede, portas e escadas
  const traced = (id) => (o) => [['Nível 1', () => {
    const g = M.GENERATORS.find((q) => q.id === id);
    const p = plan(o.cols, o.rows);
    const d = M.dress(g.make(o.cols, o.rows, o.seed, { rooms: o.rooms || 8, water: o.water !== false }), g.floor, g.wall);
    d.rows.forEach((line, y) => line.split('').forEach((c, x) => { p.g[y][x] = c; }));
    d.doors.forEach(([x, y, rot]) => p.door('porta ' + x + ' ' + y + ' r' + rot / 90));
    d.stairs.forEach(([x, y], i) => p.door('escotilha ' + x + ' ' + y + (i ? '' : ' open')));
    return p;
  }]];
  const GENERATORS = [
    { id: 'predio', name: 'Prédio', about: 'Corredor no meio e salas mobiliadas dos dois lados.', cols: 36, rows: 20, min: 14, max: 80, dark: 0.45, floors: 2, kinds: KINDS, make: tower },
    { id: 'dungeon', name: 'Masmorra', about: 'Salas soltas ligadas por corredores.', cols: 40, rows: 30, min: 12, max: 120, dark: 0, rooms: 8, make: traced('dungeon') },
    { id: 'cave', name: 'Caverna', about: 'Galerias naturais, com ou sem poças.', cols: 40, rows: 30, min: 12, max: 120, dark: 0, water: true, make: traced('cave') },
    { id: 'maze', name: 'Labirinto', about: 'Um caminho só entre a entrada e a saída.', cols: 31, rows: 21, min: 9, max: 121, dark: 0, make: traced('maze') }
  ];

  /* ---------- 3. MONTAR ----------
     Aplica as opções da página Novo mapa e devolve { floors: [{ name, level, rows, items, names }], dark, back }.
     Um andar é [nome, desenho, nível]. O nível conta a partir da entrada: -1 fica embaixo dela. Sem ele, vale a ordem. */
  const GLOWING = ['gosma', 'casulo', 'cristal-eter', 'cogumelos', 'barril-toxico', 'nucleo']; // continuam acesos sem energia
  const turned = (p, turn, flip) => { const names = p.names || p.done().names; const t = M.turnPart({ rows: p.g.map((r) => r.join('')), items: p.items.concat(names) }, turn, flip); return { g: t.rows.map((r) => r.split('')), items: t.items.filter((it) => it.k !== 'name'), names: t.items.filter((it) => it.k === 'name') }; };
  function abandon(p, n) {
    p.items.forEach((it, i) => {
      const d = M.defOf(it);
      const luck = hash(i, n, 71);
      if (it.k === 'door') { if (d.wall && it.a !== 'secreta' && d.states) it.state = luck < 0.5 && d.states.broken ? 'broken' : luck < 0.8 && d.states.open ? 'open' : it.state; } else if (it.k === 'obj') {
        if (d.light && !GLOWING.includes(it.a)) it.off = true;
        if (d.up === 2 && it.w * it.h <= 2 && luck > 0.72) it.rot = ((it.rot || 0) + 340 + Math.floor(hash(n, i, 72) * 9) * 5) % 360;
      }
    });
    const keep = p.items.filter((it, i) => it.k !== 'light' && !(it.k === 'obj' && it.w * it.h <= 2 && hash(i, n, 73) < 0.16));
    p.items.length = 0;
    keep.forEach((it) => p.items.push(it));
    p.g.forEach((line, y) => line.forEach((c, x) => { if (isFloor(c) && !'opqrskl'.includes(c) && hash(x >> 1, y >> 1, 74 + n) * 0.6 + hash(x, y, 75 + n) * 0.4 > 0.7) line[x] = 't'; }));
    const area = p.g.length * p.g[0].length;
    if (p.scatter) p.scatter(['pedra', 'cabos', 'sangue', 'pedra t1', 'cogumelos t1', 'pneus', 'caixa t1'], Math.round(area / 45), 76 + n);
  }
  function alarm(p) {
    p.items.forEach((it) => {
      const d = M.defOf(it);
      if (it.k === 'light') { it.color = '#ff3b40'; it.power = Math.min(0.9, it.power + 0.1); } else if (it.k === 'door' && d.states && d.states.locked && it.state === 'closed') it.state = 'locked';
    });
  }
  // o: { floors: [true, false...], state, furniture, doors, turn, flip, make: opções de quem é gerador }
  function compose(def, o) {
    const list = def.make ? def.make(o.make) : def.floors;
    const floors = [];
    list.forEach(([name, draw, level], n) => {
      if (o.floors && o.floors[n] === false) return;
      const p = draw();
      if (o.state === 'abandonada') abandon(p, n + 1); else if (o.state === 'alerta') alarm(p);
      const items = p.items.filter((it) => {
        const d = M.defOf(it);
        if (it.k === 'door' && d.wall && it.a !== 'janela' && d.states) {
          if (o.doors === 'abertas' && d.states.open) it.state = 'open';
          if (o.doors === 'trancadas' && d.states.locked) it.state = 'locked';
        }
        if (it.k !== 'obj') return true;
        if (d.n && it.seed === undefined) it.seed = hashSeed(it.id);
        return o.furniture === 'vazia' ? false : o.furniture === 'cobertura' ? d.up >= 2 && (d.grp === 'cobertura' || d.tall || it.w * it.h >= 2) : true;
      });
      const t = turned({ g: p.g, items, names: p.names || p.done().names }, o.turn || 0, o.flip);
      floors.push({ name, level: level === undefined ? n : level, rows: t.g.map((r) => r.join('')), items: t.items, names: t.names });
    });
    return { floors, dark: o.state === 'abandonada' ? 0.62 : o.state === 'alerta' ? Math.min(0.85, (def.dark || 0.4) + 0.12) : def.dark || 0, back: def.back };
  }
  const hashSeed = (id) => Number(String(id).replace(/\D/g, '')) || 0;

  // MAPS e BUILDINGS são preenchidos pelos dois arquivos de lugares
  window.VORTEX_MAPAS_PRONTOS = { plan, hull, MAPS: [], BUILDINGS: [], GENERATORS, compose };
})();
