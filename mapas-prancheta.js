/* =====================================================================
   VORTEX | mapas-prancheta.js
   A prancheta em que os lugares são desenhados em texto curto e a montagem com as
   opções da página Novo mapa. Só é baixado quando alguém abre a aba Mapas (quem
   pede é o mapas.js). Os geradores ficam em mapas-geradores.js; os exemplos, em
   mapas-prontos.js e mapas-construcoes.js.
   Índice: 1 Prancheta · 2 Montar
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
  const words = (text) => text.split('|').map((t) => t.trim().split(/\s+/)).filter((t) => t[0]);
  function options(list) {
    const o = {};
    list.forEach((q) => {
      const n = parseFloat(q.slice(1));
      if (/^r\d$/.test(q)) o.rot = n * 90; else if (/^a\d+$/.test(q)) o.rot = n; else if (/^t\d$/.test(q)) o.tint = n; else if (/^w[\d.]+$/.test(q)) o.w = n; else if (/^h[\d.]+$/.test(q)) o.h = n; else if (q === 'f') o.flip = true; else if (q === 'x') o.off = true; else o.state = q;
    });
    return o;
  }
  function plan(cols, rows, base) {
    const g = Array.from({ length: rows }, () => Array(cols).fill(base || '.'));
    const items = [];
    const names = [];
    const at = (x, y) => (g[y] && g[y][x]) || '';
    const place = (it, x, y) => { const [w, h] = M.spanOf(it); it.x = x + w / 2; it.y = y + h / 2; it.id = 'p' + items.length; it.z = items.length; items.push(it); return it; };
    const api = {
      cols, rows, g, items, at, names,
      add: place, // peça já pronta, com o canto em x, y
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
      // Cabe uma peça ali? on: só nestes pisos. over: passa por cima do que é rente ao chão, como tapete
      free(x, y, w, h, on, over) {
        for (let b = Math.floor(y); b < Math.ceil(y + h); b++) for (let a = Math.floor(x); a < Math.ceil(x + w); a++) if (!at(a, b) || !(on ? on.includes(at(a, b)) : isFloor(at(a, b)))) return false;
        return !items.some((it) => { if (it.k === 'light' || (over && it.k === 'obj' && M.defOf(it).up === 0)) return false; const q = M.boundsOf(it); return q.x < x + w - 0.05 && q.x + q.w > x + 0.05 && q.y < y + h - 0.05 && q.y + q.h > y + 0.05; });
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

  /* ---------- 2. MONTAR ----------
     Aplica as opções da página Novo mapa e devolve { floors: [{ name, level, rows, items, names }], dark, back }.
     Um andar é [nome, desenho, nível]. O nível conta a partir da entrada: -1 fica embaixo dela. Sem ele, vale a ordem. */
  const GLOWING = ['gosma', 'casulo', 'cristal-eter', 'cogumelos', 'barril-toxico', 'nucleo']; // continuam acesos sem energia
  // Prancheta com um andar já desenhado. items pode trazer junto os nomes das salas
  function filled(rows, items) {
    const p = plan(rows[0].length, rows.length);
    rows.forEach((r, y) => { p.g[y] = r.split(''); });
    items.forEach((it) => (it.k === 'name' ? p.names : p.items).push(it));
    return p;
  }
  function turned(p, turn, flip) { // o mesmo andar girado
    const t = M.turnPart({ rows: p.g.map((r) => r.join('')), items: p.items.concat(p.names) }, turn, flip);
    return filled(t.rows, t.items);
  }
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
    p.scatter(['pedra', 'cabos', 'sangue', 'pedra t1', 'cogumelos t1', 'pneus', 'caixa t1'], Math.round(area / 45), 76 + n);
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
    list.forEach(([name, draw, level, tall], n) => {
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
      const t = turned({ g: p.g, items, names: p.names }, o.turn || 0, o.flip);
      floors.push(Object.assign({ name, level: level === undefined ? n : level }, tall && { tall }, t.done()));
    });
    return { floors, dark: o.state === 'abandonada' ? 0.62 : o.state === 'alerta' ? Math.min(0.85, (def.dark || 0.4) + 0.12) : def.dark || 0, back: def.back, sources: def.sources || [(def.make ? 'gen/' : 'example/') + def.id] };
  }
  const hashSeed = (id) => Number(String(id).replace(/\D/g, '')) || 0;

  // GENERATORS e EXAMPLES são preenchidos pelos arquivos de lugares
  window.VORTEX_MAPAS_PRONTOS = { COLORS, plan, filled, hull, words, options, turned, GENERATORS: [], EXAMPLES: [], compose };
})();
