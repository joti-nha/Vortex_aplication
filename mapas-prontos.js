/* =====================================================================
   VORTEX | mapas-prontos.js
   Mapas prontos, construções e o gerador Prédio. Só é baixado quando alguém
   abre a aba Mapas (quem pede é o mapas.js).
   Índice: 1 Prancheta · 2 Mapas prontos · 3 Construções · 4 Prédio · 5 Montar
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

  /* ---------- 2. MAPAS PRONTOS ---------- */
  const MAPS = [
    {
      id: 'beco', name: 'Beco dos Neons', env: 'Cidade', use: 'Emboscada', dark: 0.82, foes: ['Saqueador de Ferro-Velho', 'Drone de Segurança'],
      about: 'Um beco apertado entre dois bares, com escada de incêndio, caçambas e placas acesas.',
      floors: [['Rua', () => {
        const p = plan(24, 18, 'b');
        p.fill('c', 0, 13, 24, 2).fill('a', 9, 0, 6, 13).room('iC', 0, 0, 9, 13).room('hB', 15, 0, 9, 13).fill('I', 9, 1, 4, 1).fill('I', 14, 1, 1, 1);
        p.fill('o', 11, 5, 2, 1).fill('o', 12, 6, 1, 1).fill('o', 10, 10, 1, 1).fill('t', 13, 4, 1, 1);
        p.door('porta 8 6 | automatica 4 12 | janela 1 12 w2 | janela 6 12 w2 | porta 15 5 | automatica 19 12 | janela 16 12 w2 | janela 21 12 w2 | escada-mao 14 8 up');
        p.put('bebidas 1 1 w5 | balcao 1 3 w6 | banqueta 1 4 | banqueta 3 4 | banqueta 5 4 t1 | jukebox 7 1 | mesa-redonda 2 7 | cadeira 1 7.5 r3 t1 | cadeira 4 7.5 r1 t1 | mesa-redonda 5 9 | cadeira 4 9.5 r3 t1 | cadeira 7 9.5 r1 t1 | televisao 1 9 r3 | planta 1 11 | planta 7 11');
        p.put('sinuca 17 2 | tela 17 1 w3 t1 | tapete 17 6 w3 h2 t3 | sofa 22 6 w3 r1 t4 | mesa 20 6.5 w1 t3 | poltrona 17 5 t4 | bebidas 16 9 w3 r3 | balcao 17 9 w3 r1 t1 | banqueta 18 9 t3 | banqueta 18 11 t3 | jukebox 22 1 | planta 22 11 | holoprojetor 20 9 t1');
        p.put('neon 9 3 r3 | neon 14 10 r1 t4 | cacamba 9 7.5 r3 | cacamba 14 5.5 r1 t1 | lixeira 9 10 | lixeira 14 4 t1 | caixa 13 11 | caixa 14 12 | caixa 13 12 t1 | bueiro 11 8 | barril-chamas 11 2 | cabos 10 4 | barril 9 2 t1 | pneus 10 2 | moto 9 11 t1');
        p.put('neon 5 13 | neon 20 13 t1 | venda 0 13 | venda 23 13 t2 | poste 8 13 r2 | poste 16 13 r2 t1 | hidrante 11 14 | lixeira 14 13 t2 | cone 6 16 | cone 7 15 | carro 1 15 r1 t1 | carro 17 15 r3 t4 | bueiro 12 16 | banco 21 14 r2');
        p.light('4.5 3 5 quente .7 | 4.5 9 5 quente .7 | 18.5 3 5 rosa .7 | 19 9 5 roxa .7');
        return p.entry('13 0 Fundo do beco | 0 16 Rua, lado esquerdo | 23 17 Rua, lado direito');
      }]]
    },
    {
      id: 'bar', name: 'Bar Último Turno', env: 'Cidade', use: 'Conversa, briga', dark: 0.6, foes: ['Saqueador de Ferro-Velho'],
      about: 'Balcão comprido, salão com mesa de sinuca, cozinha e quartos para alugar em cima.',
      floors: [['Salão', () => {
        const p = plan(20, 15, 'c');
        p.fill('b', 0, 14, 20, 1).room('iC', 0, 0, 20, 13).room('dC', 12, 0, 8, 6).room('aC', 0, 0, 6, 5);
        p.door('porta 12 3 | porta 18 5 | porta 5 2 | automatica 8 12 w2 | janela 2 12 w3 | janela 13 12 w3 | janela 0 7 w3 | escada 17 9 up');
        p.put('fogao 14 1 | fogao 15 1 | pia 16 1 | geladeira 18 1 | geladeira 17 1 | mesa 14 3 w3 t2 | caixa 13 1 | caixa 1 1 | caixa 2 1 t1 | barril 4 1 | barril 4 3 t1 | caixa-metal 1 3 t2 | barril 1 2 t3');
        p.put('bebidas 13 6 w4 | balcao 12 8 w5 | banqueta 12 9 | banqueta 13.5 9 | banqueta 15 9 | sinuca 7 2 | jukebox 10.5 1 | televisao 7 1 w2 | mesa-redonda 9 6 | cadeira 8 6.5 r3 t1 | cadeira 11 6.5 r1 t1 | mesa-redonda 3 6 | cadeira 2 6.5 r3 t1 | cadeira 5 6.5 r1 t1 | cadeira 3.5 5 t1');
        p.put('mesa-redonda 4 9 | cadeira 3 9.5 r3 t1 | cadeira 6 9.5 r1 t1 | cadeira 4.5 11 r2 t1 | mesa-redonda 11 10.2 w1.5 h1.5 | sofa 1 9 w3 r3 t1 | planta 1 5 | planta 16 11 | tapete 7.5 9 w3 h3 | neon 10 13 | poste 1 13 r2 | lixeira 18 13 | banco 4 13 r2 | moto 14 13 r1 t0');
        p.light('9 3 5 quente .7 | 4 8 5 quente .75 | 11 8 5 quente .7 | 15.5 3 4 fria .75 | 3 2.5 3 quente .5');
        return p.entry('9 14 Porta da frente | 19 14 Esquina');
      }], ['Quartos', () => {
        const p = plan(20, 15);
        p.room('iC', 0, 0, 20, 13).room('iC', 0, 0, 7, 5).room('iC', 6, 0, 7, 5).room('iC', 12, 0, 8, 5).room('iC', 0, 8, 8, 5).room('dC', 7, 8, 8, 5);
        p.door('porta 3 4 | porta 9 4 | porta 15 4 | porta 5 8 | porta 10 8 | janela 2 0 w2 | janela 8 0 w2 | janela 14 0 w2 | janela 2 12 w2 | janela 0 6 | escada 17 9 down');
        p.put('cama 1 1 w1.5 h2 | guarda-roupa 4 1 | mala 5 3 | cama 7 1 w1.5 h2 t1 | guarda-roupa 10 1 | cadeira 11 3 r1 | cama 16 1 t3 | guarda-roupa 13 1 | mesa 13 3 w1 | televisao 18 1 r1 | tapete 14 2 w2 h2 t3');
        p.put('tapete 3 5.5 w12 h2 t0 | planta 1 7 | planta 18 5 | mesa-computador 2 9 | cadeira 2.5 10 r2 t3 | cofre 1 11 | estante 5 9 w2 | arquivo 6 11 r1 | poltrona 4 11 r2 t1 | pia 8 9 | pia 9 9 | lavatorio 13 9 | biombo 10 10.5 w3 t0 | caixa 13 11');
        p.light('3.5 2.5 4 quente .6 | 9.5 2.5 4 quente .6 | 16 2.5 4 quente .6 | 5 6.5 4 quente .5 | 13 6.5 4 quente .5 | 4 10.5 4 quente .65 | 10.5 10.5 4 fria .6');
        return p;
      }]]
    },
    {
      id: 'saguao', name: 'Saguão Corporativo', env: 'Cidade', use: 'Infiltração', dark: 0.35, foes: ['Drone de Segurança', 'Mecha de Contenção'],
      about: 'Recepção de uma megacorporação: catracas, elevadores, sala de vigilância e mezanino de vidro.',
      floors: [['Térreo', () => {
        const p = plan(30, 24, 'c');
        p.room('dA', 0, 0, 30, 22).fill('G', 9, 21, 4, 1).fill('G', 17, 21, 4, 1).room('fA', 0, 11, 8, 11).room('hG', 21, 11, 9, 11).fill('A', 21, 21, 9, 1).fill('A', 29, 11, 1, 11);
        p.fill('H', 1, 7, 9, 1).fill('H', 20, 7, 9, 1).fill('G', 10, 7, 1, 1).fill('G', 12, 7, 1, 1).fill('G', 14, 7, 2, 1).fill('G', 17, 7, 1, 1).fill('G', 19, 7, 1, 1).fill('h', 14, 11, 2, 10);
        p.door('automatica 14 21 w2 open | porta 7 15 locked | automatica 21 16 | elevador 8 1 | elevador 14 1 open | elevador 20 1 | escada 26 2 up | janela 2 21 w3 | janela 24 21 w3 | porta 0 4');
        p.put('catraca 11 7 | catraca 13 7 | catraca 16 7 | catraca 18 7 | balcao 11 10 w3 t2 | balcao 16 10 w3 t2 | mesa-computador 11 9 t2 | mesa-computador 17 9 t2 | cadeira 12 8 t3 | cadeira 17 8 t3 | holoprojetor 14 13 | tela 11 1 w2 | tela 17 1 w2 | planta 1 1 | planta 28 8 | planta 1 8 | planta 24 1 | planta 6 1 | venda 3 1 t1 | bebedouro 4 1');
        p.put('tapete 9 15 w4 h3 t1 | sofa 9 14 w4 | sofa 9 18 w4 r2 | mesa 10 16 w2 t3 | planta 8 12 | planta 8 20 | planta 20 20 | planta 20 12 | tapete 17 15 w3 h3 t1 | poltrona 17 15 r3 | poltrona 19 15 r1 | poltrona 17 17 r3 | poltrona 19 17 r1 | arquivo 2 5 | sofa 1 3 w2 r3 t3');
        p.put('console 1 12 w5 | cadeira 2 13 r2 t3 | cadeira 4 13 r2 t3 | rack 6 12 | rack 1 20 w2 r2 | arquivo 5 20 r2 | cofre 6 20 r2 | mesa 3 17 w2 t3 | cadeira 3.5 18 r2 t3 | caixa-metal 1 17 | caixa-metal 1 18 t1 | tela 1 15 w2 r3 t2');
        p.put('mesa-reuniao 23 15 w5 h2 | cadeira 24 14 t3 | cadeira 26 14 t3 | cadeira 24 17 r2 t3 | cadeira 26 17 r2 t3 | cadeira 22 15.5 r3 t3 | tela 23 12 w4 | planta 28 20 | planta 22 20 | arquivo 28 12 | bebedouro 22 12');
        p.light('9 4 6 fria .8 | 15 4.5 6 fria .8 | 22 4 6 fria .8 | 11 12 5 fria .7 | 18.5 12.5 5 fria .7 | 14.8 18.5 6 fria .75 | 4 14 5 ciano .5 | 4 18.5 4 fria .6 | 25.5 16 6 fria .75 | 3 4 5 fria .7');
        p.put('poste 6 22 r2 t1 | poste 23 22 r2 t1 | lixeira 12 22 | lixeira 17 22 | banco 2 22 | banco 26 22');
        return p.entry('14 23 Entrada principal | 0 4 Porta de serviço');
      }], ['Mezanino', () => {
        const p = plan(30, 24);
        p.room('hA', 0, 0, 30, 22).fill('G', 8, 8, 14, 14).fill('.', 9, 9, 12, 12).fill('A', 9, 21, 12, 1).room('iG', 0, 8, 6, 7).room('iG', 0, 14, 6, 8).room('iG', 24, 8, 6, 7).room('iG', 24, 14, 6, 8);
        p.fill('A', 0, 8, 1, 14).fill('A', 29, 8, 1, 14).fill('A', 0, 21, 6, 1).fill('A', 24, 21, 6, 1);
        p.door('automatica 5 11 | automatica 5 17 | automatica 24 11 | automatica 24 17 locked | elevador 8 1 | elevador 14 1 | elevador 20 1 | escada 26 2 down | janela 2 21 w2 | janela 26 21 w2 | janela 0 3 w2');
        p.put('mesa-computador 1.5 9.5 t3 | cadeira 2 10.5 r2 t3 | estante 1 13 w3 r2 | planta 4 9 | mesa-computador 1.5 15.5 t3 | cadeira 2 16.5 r2 t3 | sofa 1 19 w3 r2 t3 | planta 4 20 | mesa-computador 26 9.5 t3 | cadeira 26.5 10.5 r2 t3 | arquivo 28 13 r2 | arquivo 27 13 r2 | planta 25 9');
        p.put('mesa 26 16 w2 t1 | cadeira 26.5 17 r2 t1 | cofre 28 15 | tapete 25 17 w3 h3 t0 | estante 25 20 w3 r2 | sofa 1 2 w4 | mesa 2 4 w2 t3 | poltrona 1 5 r3 | poltrona 5 5 r1 | venda 11 1 t1 | bebedouro 12 1 | planta 24 1 | planta 7 7 | planta 22 7 | terminal 18 1 | terminal 17 1 | tapete 10 4 w10 h2.6 t1');
        p.light('4 4 6 fria .7 | 11 4.5 6 fria .75 | 19 4.5 6 fria .75 | 27 5 5 fria .7 | 3 11.5 4 quente .7 | 3 17.5 4 quente .7 | 27 11.5 4 quente .7 | 27 17.5 4 quente .7 | 7 12 4 fria .5 | 23 12 4 fria .5 | 7 18 4 fria .5 | 23 18 4 fria .5');
        return p;
      }]]
    },
    {
      id: 'deposito', name: 'Depósito de Carga', env: 'Indústria', use: 'Combate com cobertura', dark: 0.55, foes: ['Drone de Segurança', 'Mecha de Contenção', 'Saqueador de Ferro-Velho'],
      about: 'Corredores entre pilhas de contêineres, docas abertas e uma passarela de grade cortando o galpão.',
      floors: [['Galpão', () => {
        const p = plan(40, 30, 'b');
        p.room('aB', 0, 0, 40, 26).room('iA', 0, 0, 11, 7).fill('G', 3, 6, 4, 1).room('fA', 30, 0, 10, 7).fill('g', 1, 13, 38, 2);
        p.door('garagem 4 25 w4 open | garagem 18 25 w4 | garagem 32 25 w4 open | porta 10 3 | porta 8 6 | blindada 30 3 locked | porta 39 18 | janela 0 2 w2 | escada 1 10 up | escada 37 15 r2 down');
        p.put('mesa-computador 1 1 | cadeira 1.5 2 r2 | mesa-computador 5 1 | cadeira 5.5 2 r2 | arquivo 8 1 | arquivo 9 1 | sofa 1 5 w3 r2 t3 | estante 1 3 w1 r3 | bebedouro 9 5 r1 | planta 7 5 | gerador 31 1 | gerador 34 1 t2 | painel-eletrico 37 1 | painel-eletrico 38 1 | tubulacao 31 4 w4 | valvula 35 4 | barril 38 5 | barril 37 5 t2 | cabos 33 5');
        p.put('conteiner 13 2 r1 t0 | conteiner 18 2 r1 t1 | conteiner 23 2 r1 t2 | conteiner 13 5 r1 t4 | conteiner 23 5 r1 t3 | pilha-caixas 18 5 | caixa 20 5 | caixa 21 6 t1');
        p.put('conteiner 5 8 t1 | conteiner 8 8 t3 | conteiner 13 8 t0 | conteiner 16 8 t2 | conteiner 22 8 t4 | conteiner 25 8 t1 | conteiner 30 8 t0 | conteiner 33 8 t3 | pilha-caixas 19 9 | caixa-metal 11 9 | caixa-metal 11 10 t1 | caixa 28 11 | caixa 28 10 t1 | barril 36 8 | barril 37 8 t1 | barril 36 9 t2');
        p.put('conteiner 2 16 r1 t2 | conteiner 2 19 r1 t0 | conteiner 9 16 t4 | conteiner 12 17 t1 | conteiner 24 16 r1 t3 | conteiner 24 19 r1 t1 | conteiner 30 16 t2 | conteiner 33 17 t4 | esteira 15 21 w8 | caixa 16 20.9 | caixa 19 20.9 t1 | caixa-metal 21 20.9 t2 | empilhadeira 17 16 r3 | empilhadeira 28 22 r1 | pilha-caixas 20 16 | pilha-caixas 1 22 | pilha-caixas 14 23 | caixa 16 24 | sacos-areia 28 24 | barricada 9 23 | barricada 24 23');
        p.put('van 5 26 r2 | van 33 26 r2 t1 | poste 1 27 t1 | poste 38 27 t1 | cone 9 27 | cone 10 28 | cone 30 27 | cacamba 14 27 | cacamba 16 27 t1 | lampada 12 12 t2 x | camera 20 1 | camera 1 24 r2');
        p.light('7 14 8 fria .75 | 20 13 8 fria .75 | 33 14 8 fria .75 | 11 22 7 fria .65 | 26 22 7 fria .65 | 5 3.5 5 quente .75 | 35 3 5 fogo .55 | 20 4 6 fria .5');
        return p.entry('6 29 Doca oeste | 34 29 Doca leste | 39 18 Porta de serviço');
      }]]
    },
    {
      id: 'ferro-velho', name: 'Ferro-velho', env: 'Zona externa', use: 'Saqueadores, busca', dark: 0.7, foes: ['Saqueador de Ferro-Velho', 'Mutante Radioativo'],
      about: 'Montanhas de sucata, prensa, guindaste e o trailer do dono. A cerca tem um furo.',
      floors: [['Pátio', () => {
        const p = plan(40, 30, 'l');
        p.fill('b', 0, 27, 40, 3).patch('m', 9, 13, 7, 4, 1).patch('m', 28, 20, 8, 4, 4).patch('t', 5, 5, 5, 4, 2).patch('t', 33, 5, 5, 4, 7).patch('t', 18, 21, 5, 3, 5).patch('n', 2, 24, 4, 2.5, 3).patch('n', 38, 14, 2.5, 5, 8).trail('b', [20, 27, 20, 18, 14, 9], 3, 2, 'lmt');
        p.fill('I', 0, 0, 40, 1).fill('I', 0, 0, 1, 27).fill('I', 39, 0, 1, 27).fill('I', 0, 26, 40, 1).fill('b', 18, 26, 4, 1).fill('n', 0, 14, 1, 2);
        p.put('sucata 2 2 w5 h4 | sucata 7 1 w3 h3 | sucata 30 1 w6 h5 | sucata 35 6 w4 h4 | sucata 1 8 w3 h4 | sucata 2 18 w4 h4 | sucata 11 21 w4 h3 | sucata 24 9 w4 h3 | sucata 36 11 w3 h3 | sucata 7 23 w3 h2');
        p.put('esteira 11 3 w5 | prensa 16 2 | guindaste 24 3 r1 t0 | mecha 13 12 a20 | carro 5 9 r1 t0 | carro 5 12 r3 t2 | carro 9 16 a65 t4 | van 27 14 r1 t3 | carro 33 12 a200 t3 | motor 17 7 | motor 18 8 r1 | pneus 10 6 | pneus 12 6 r1 | pneus 21 9 r2 | pneus 25 24 | pneus 26 23.5 r1 | pneus 8 20 | barril 20 2 t1 | barril 21 3 t3 | barril-toxico 37 2 | barril-toxico 36.5 3.5 | combustivel 21 5 w2 h2 t1');
        p.put('trailer 35 18 | acampamento 32 23 a10 t2 | fogueira 31 20 | sofa 29 18 w2 t5 | poltrona 29 21 r3 t1 | mesa 33 19 w1 t0 | geladeira 34 17 a15 | bancada 27 1 w2 r0 | solda 11 8 | conteiner 21 14 r1 t0 | caixa 25 15.5 | caixa 26 16 t1 | caixa-metal 20 12 t3 | pilha-caixas 13 24 | barril-chamas 17 25 | barril-chamas 24 25');
        p.put('poste 16 22 r2 | poste 23 23 r2 | cone 17 27 | cone 22 27 | barricada 24 27 | bueiro 30 28 | carro 5 27 r1 t2 | sofa 12 18 w2 a30 t0 | pedra 6 7 | pedra 29 12 | cabos 18 5 w3 | explosao 9 9 | cadeira 34 23 r1 t2 | bau 33 17 | televisao 31.5 18');
        p.light('18 5 5 fria .55 | 36 20 4 quente .6');
        return p.entry('19 28 Portão | 0 14 Furo na cerca');
      }]]
    },
    {
      id: 'caverna', name: 'Caverna de Éter', env: 'Subterrâneo e abismo', tag: 'Subterrâneo', use: 'Exploração', dark: 0.86, foes: ['Mutante Radioativo'],
      about: 'Galerias iluminadas só pelos cristais, com um lago escuro e uma fenda que corta o salão.',
      floors: [['Galerias', () => {
        const p = plan(40, 30, 'F');
        p.patch('k', 8, 23, 5.5, 3.6, 1).patch('k', 19, 13, 9.5, 6.2, 2).patch('k', 8, 7, 5.2, 3.8, 3).patch('k', 33, 7, 4.8, 3.6, 4).patch('k', 31, 21, 6.4, 5.4, 5);
        p.trail('k', [4, 29, 6, 24], 3, 1).trail('k', [10, 21, 16, 16], 3, 2).trail('k', [8, 9, 13, 12], 3, 3).trail('k', [26, 11, 31, 8], 3, 4).trail('k', [24, 17, 28, 20], 3, 5).trail('k', [5, 20, 5, 10], 2, 6).trail('k', [33, 10, 34, 17], 2, 7);
        p.patch('l', 8, 23, 3.4, 2, 6, 'k').patch('l', 14, 11, 3, 2.4, 7, 'k').patch('m', 31, 21, 5.6, 4.4, 8, 'k').patch('o', 32, 22, 4.2, 3.2, 9, 'km').patch('p', 32.5, 22.3, 2.4, 1.7, 1, 'o').patch('s', 34, 6, 2, 1.4, 2, 'k').patch('t', 8, 6, 2, 1.4, 4, 'k');
        p.trail('.', [21, 5, 23, 11, 21, 15, 23, 20], 3.2, 3, 'k').trail('s', [21, 5, 23, 11, 21, 15, 23, 20], 1, 3, '.').fill('i', 19, 12, 7, 2);
        p.put('cristal-eter 12 9 w2 h2 | cristal-eter 27 13 | cristal-eter 17 17 t1 | cristal-eter 27 9 | cristal-eter 34 5 w2 h2 t1 | cristal-eter 31 5 t1 | cristal-eter 35 8 t1 | cristal-eter 28 17 | cristal-eter 35 18 | cristal-eter 29 25 | cristal-eter 5 21 | cristal-eter 4 13 | cristal-eter 11 25 t1');
        p.put('acampamento 6 5 a350 t1 | fogueira-apagada 8 8 | mochila 5 7 | corpo 10 5 a60 | sangue 10 6 | lanterna 9 9 | caixa 11 7 t1 | caixa-metal 5 9 | pedregulho 14 15 | pedregulho 26 14 t1 | pedregulho 8 20 | pedregulho 28 18.5 | ossada 15 8 a20 | cristal-apagado 18 9 | cristal-apagado 10 23 | casulo 30 8 a30 | casulo 31 7 | gosma 32 8 w2 h2 | gosma 33 14 w1.5 h1.5');
        p.scatter(['pedra', 'pedra t1', 'cogumelos', 'cogumelos t1', 'cogumelos t2', 'pedra', 'cristal-apagado'], 26, 12, 'klm');
        p.put('explosao 14 12 | bau 36 7 | tronco 5 24 a15');
        return p.entry('4 29 Entrada da caverna');
      }]]
    },
    {
      id: 'nave', name: 'Corredor de Nave', env: 'Espaço e fora do cenário', tag: 'Espaço', use: 'Invasão', dark: 0.5, back: 'stars', foes: ['Drone de Segurança', 'Mecha de Contenção'],
      about: 'Eclusa de um lado, sala de máquinas do outro e quatro comportas no meio do caminho.',
      floors: [['Convés', () => {
        const p = plan(50, 16);
        p.room('gB', 0, 5, 40, 6).room('fB', 0, 0, 10, 6).room('hB', 9, 0, 11, 6).room('eB', 19, 0, 11, 6).room('fB', 29, 0, 11, 6).room('fB', 0, 10, 10, 6).room('dB', 9, 10, 11, 6).room('aB', 19, 10, 11, 6).room('fB', 29, 10, 11, 6).room('fB', 39, 0, 11, 16);
        p.fill('B', 4, 5, 1, 6).fill('B', 9, 5, 1, 6).fill('B', 19, 5, 1, 6).fill('B', 29, 5, 1, 6).fill('f', 1, 6, 3, 4).fill('g', 42, 4, 5, 8).fill('.', 0, 0, 1, 2).fill('.', 0, 14, 1, 2).fill('B', 0, 0, 2, 2).fill('.', 0, 0, 1, 1).fill('B', 0, 14, 2, 2).fill('.', 0, 15, 1, 1);
        p.door('blindada 0 7 w2 | blindada 4 7 w2 open | blindada 9 7 w2 | blindada 19 7 w2 open | blindada 29 7 w2 | blindada 39 7 w2 locked | automatica 6 5 | automatica 14 5 | automatica 24 5 open | automatica 34 5 locked | automatica 6 10 | automatica 14 10 open | automatica 24 10 | automatica 34 10 | janela 12 0 w3 | janela 22 0 w3 | janela 32 0 w4 | janela 12 15 w3 | janela 2 10 w1 | janela 49 6 h1 w3');
        p.put('guarda-roupa 2 1 t1 | guarda-roupa 4 1 t1 | caixa-metal 7 1 | caixa-metal 8 1 t1 | arma 7 3 | banco 2 4 r2 | terminal 8 4 r1 | caixa-metal 2 12 t2 | caixa-metal 2 13 t2 | caixa 4 14 | caixa 5 14 t1 | barril 7 14 | barril 8 14 t2 | botijao 8 11 | botijao 8 12 t1 | estante 5 11 w1');
        p.put('beliche 10 1 | beliche 11.5 1 t1 | beliche 15 1 t2 | beliche 16.5 1 | mala 13 1 | guarda-roupa 17 4 r2 t1 | tapete 12.5 3 w3 h1.6 t1 | mochila 10 4 | cama-hospitalar 20 1 | cama-hospitalar 22 1 t1 | soro 21 1 | monitor 23 1 | estacao-medica 27 1 | remedios 26 1 | pia 28 3 r1 | mesa-cirurgica 25 3 r1 | biombo 20 4 w2 | console 30 1 w4 | console 35 1 w3 t1 | cadeira 31 2 r2 t3 | cadeira 36 2 r2 t3 | rack 38 1 | rack 38 2 r1 | holoprojetor 33 2.5');
        p.put('mesa 11 12 w3 t1 | mesa 15 12 w3 t1 | cadeira 11 11 t3 | cadeira 13 11 t3 | cadeira 15 11 t3 | cadeira 17 11 t3 | cadeira 11.5 13 r2 t3 | cadeira 16 13 r2 t3 | geladeira 10 14 r2 | fogao 11 14 r2 | pia 12 14 r2 | venda 18 14 r2 t1 | conteiner 20 11 r1 t1 | pilha-caixas 27 11 | caixa-metal 26 14 t3 | caixa-metal 25 14 t1 | caixa 28 14 | empilhadeira 21.5 13.5 r1 | sangue 26 12 | tanque 30 14 t1 w1 h1 | tanque 31 14 t1 | tanque 32 14 t1 | planta 34 14 | planta 35 14 | planta 36 14 | botijao 38 12 | botijao 38 13 t1 | tubulacao 30 11 w3 t1 | valvula 33 11');
        p.put('nucleo 43 6.5 w3 h3 | gerador 40 1 t2 | gerador 43 1 t2 | painel-eletrico 46 1 | painel-eletrico 47 1 | rack 48 1 | console 41 14 w4 r2 | console 45 14 w3 r2 t1 | cadeira 42 13 t3 | cadeira 46 13 t3 | tubulacao 47 4 r1 w4 | tubulacao 40 11.5 r1 w3 t1 | valvula 47 10 t1 | motor 41 4 | cabos 42 10.5 w4 | emergencia 48 13 | emergencia 1 9');
        p.light('2.5 8 3.5 vermelha .6 | 7 8 4 fria .6 | 14 8 5.5 fria .7 | 24 8 5.5 fria .7 | 34 8 5.5 fria .7 | 5 3 4 fria .55 | 14.5 3 4.5 quente .6 | 24.5 3 4.5 fria .75 | 34 3 4.5 ciano .5 | 5 13 4 fria .5 | 14.5 13 4.5 quente .65 | 24.5 13 4.5 fria .5 | 34 13 4.5 verde .5 | 42 12 4 fogo .5 | 46.5 3 4 fogo .5');
        return p.entry('1 8 Eclusa | 41 8 Sala de máquinas');
      }]]
    },
    {
      id: 'floresta', name: 'Floresta com Riacho', env: 'Espaço e fora do cenário', tag: 'Fora do cenário', use: 'Qualquer mesa', dark: 0.25, foes: ['Mutante Radioativo'],
      about: 'Trilha na mata fechada, um riacho raso, uma ponte de madeira e um acampamento na clareira.',
      floors: [['Mata', () => {
        const p = plan(40, 30, 'L');
        p.patch('n', 9, 19, 9, 7, 1).patch('n', 30, 11, 9, 8, 2).patch('n', 20, 14, 12, 6, 3).patch('n', 11, 6, 6, 4, 4).patch('n', 31, 24, 6, 4.4, 5).patch('n', 20, 24, 6, 5, 6).patch('n', 23, 4, 6, 5, 7);
        p.trail('n', [25, 0, 23, 6, 21, 15, 17, 23, 19, 29], 7, 1).trail('m', [25, 0, 23, 6, 21, 15, 17, 23, 19, 29], 5, 1, 'n').trail('o', [25, 0, 23, 6, 21, 15, 17, 23, 19, 29], 3.6, 1).trail('p', [25, 0, 23, 6, 21, 15, 17, 23, 19, 29], 1.3, 1);
        p.trail('l', [0, 20, 8, 19, 15, 14.5, 26, 14.5, 32, 12, 39, 9], 2.2, 4, 'nLm').trail('l', [30, 13, 31, 22], 1.6, 2, 'nLm').trail('l', [11, 17, 11, 8], 1.4, 5, 'nLm').fill('i', 16, 13, 9, 3).patch('l', 31, 23, 3, 2, 3, 'n');
        p.put('acampamento 28 21 a340 | acampamento 33 21 a20 t1 | fogueira 31 23 | tronco 30 25 | mochila 29 24 | mochila 34 24 t1 | caixa 34 25 t1 | tronco 13 20 a30 | arvore-seca 26 9 | pedregulho 12 5 | pedregulho 13 7 t1 | pedregulho 9 5 t1 | bau 11 6 | ossada 9 8 a200 | cogumelos 10 4 | cogumelos 15 5 t1 | bandeira 16.5 11.6');
        p.scatter(['arvore', 'arvore t1', 'arvore w3 h3', 'arvore t2', 'arvore-seca'], 26, 21, 'n').scatter(['arbusto', 'arbusto t1', 'arbusto t2', 'pedra', 'pedra t1', 'cogumelos', 'arbusto'], 34, 33, 'nm').scatter(['pedra', 'pedra t1'], 6, 8, 'o');
        return p.entry('0 20 Trilha oeste | 39 9 Trilha leste | 24 1 Nascente');
      }]]
    }
  ];

  /* ---------- 3. CONSTRUÇÕES ----------
     Fora das paredes fica vazio: ao encaixar num mapa aberto, só o que está desenhado cobre o chão. */
  const BUILDINGS = [
    {
      id: 'laboratorio', name: 'Laboratório Tnnaks', dark: 0.55,
      about: 'Recepção, bancadas, enfermaria, servidores e doca. Embaixo ficam os tanques, a contenção e o núcleo.',
      floors: [['Térreo', () => {
        const p = plan(40, 30);
        p.room('dA', 0, 0, 40, 30).room('eA', 0, 0, 20, 13, 'Bancadas').room('gB', 19, 0, 10, 13, 'Servidores').room('eA', 28, 0, 12, 13, 'Enfermaria').room('hA', 0, 16, 14, 8, 'Escritórios').room('dA', 0, 23, 14, 7, 'Vestiário').room('aA', 26, 16, 14, 14, 'Doca de carga').fill('G', 14, 16, 12, 1).name('Recepção', 14, 17, 12, 12).name('Corredor', 1, 13, 38, 3);
        p.door('automatica 19 29 w2 | automatica 19 16 w2 | automatica 9 12 | blindada 23 12 locked | automatica 33 12 w2 | porta 6 16 | porta 13 26 | automatica 32 16 w2 | garagem 31 29 w4 | janela 3 0 w4 | janela 11 0 w4 | janela 30 0 w3 | janela 35 0 w3 | janela 15 29 w3 | janela 22 29 w3 | janela 0 19 w2 | janela 0 5 w3 | elevador 1 13 | escada 37 13 down');
        p.put('reagentes 1 1 w3 | amostras 4 1 | centrifuga 5 1 | centrifuga 6 1 t1 | microscopio 8 1 | microscopio 9 1 | lavatorio 18 1 | botijao 17 1 | botijao 16 1 t1 | bancada 3 4 w5 | bancada 10 4 w5 | bancada 3 8 w5 | bancada 10 8 w5 | cadeira 4 5 r2 t3 | cadeira 6.5 5 r2 t3 | cadeira 11 5 r2 t3 | cadeira 13 5 r2 t3 | cadeira 5 9 r2 t3 | cadeira 12 9 r2 t3 | braco-robotico 16.5 7 | estante 1 11 w4 r2 | tanque 18 5 | tanque 18 6 t1 | arquivo 12 11 r2 | arquivo 13 11 r2 | planta 18 11');
        p.put('rack 20 2 w6 | rack 20 5 w6 | rack 20 8 w6 | painel-eletrico 27 1 | terminal 27 3 r1 | cabos 21 6 w4 | cabos 21 9 w4 | console 24 11 w3 r2 | cadeira 25 10 t3');
        p.put('cama-hospitalar 29 1 | soro 30 1 | biombo 31 1 r1 w2 | cama-hospitalar 32 1 t1 | monitor 33 1 | biombo 34 1 r1 w2 | cama-hospitalar 35 1 t2 | soro 36 1 | remedios 38 1 | estacao-medica 38 4 r1 | mesa-cirurgica 30 6 | soro 31 6 | tomografo 35 7 | pia 29 11 r2 | remedios 30 11 r2 | cadeira-rodas 38 11 r1 | planta 29 9');
        p.put('mesa-computador 2 18 t2 | cadeira 2.5 19 r2 t3 | mesa-computador 5 18 t2 | cadeira 5.5 19 r2 t3 | mesa-computador 9 18 t2 | cadeira 9.5 19 r2 t3 | arquivo 1 22 r2 | arquivo 2 22 r2 | estante 4 22 w3 r2 | mesa-computador 9 21 r2 t2 | cadeira 9.5 20 t3 | planta 12 22 | impressora 12 17 | guarda-roupa 1 24 t1 | guarda-roupa 3 24 t1 | guarda-roupa 5 24 t1 | guarda-roupa 7 24 t1 | banco 2 26 | banco 5 26 | pia 1 28 r2 | pia 2 28 r2 | lavatorio 4 28 | biombo 6 28 w2 | venda 12 28 r2 t1 | bebedouro 11 24');
        p.put('balcao 17 20 w6 t2 | cadeira 18 19 t3 | cadeira 21 19 t3 | tapete 17 24 w6 h4 t1 | holoprojetor 19 23 | sofa 14 21 w3 r3 t2 | sofa 25 21 w3 r1 t2 | planta 14 17 | planta 25 17 | planta 14 28 | planta 25 28 | tela 15 17 w3 | van 28 21 r2 | pilha-caixas 36 17 | pilha-caixas 36 19 | caixa-metal 35 17 | caixa 38 20 t1 | empilhadeira 34 23 r1 | botijao 27 17 | botijao 28 17 t1 | barril-toxico 38 27 | barril-toxico 38 26 | bancada 38 23 r1 | banco 15 13 | banco 25 13 | planta 5 13 | camera 36 15 r2');
        p.light('5 5 5.5 fria .8 | 14 5 5.5 fria .8 | 9.5 9.5 5 fria .6 | 23 6 5 ciano .5 | 32 5 5 fria .85 | 36 8 5 fria .75 | 5 14.5 5 fria .65 | 13 14.5 5 fria .65 | 21 14.5 5 fria .65 | 29 14.5 5 fria .65 | 35.5 14.5 5 fria .65 | 6.5 19.5 5.5 quente .7 | 6.5 26 5 fria .6 | 20 20 5.5 fria .8 | 20 26 5.5 fria .8 | 32.5 21 6 fria .65 | 34 26 5 fogo .45');
        return p.entry('19 28 Recepção | 32 28 Doca');
      }], ['Subsolo', () => {
        const p = plan(40, 30);
        p.room('fB', 0, 0, 40, 30).room('fB', 0, 0, 15, 13, 'Contenção').room('eB', 14, 0, 14, 13, 'Tanques').room('eB', 27, 0, 13, 13, 'Criogenia').room('hB', 0, 16, 14, 14, 'Observação').room('gB', 13, 16, 15, 14, 'Núcleo').room('fA', 27, 16, 13, 14, 'Máquinas').name('Corredor', 1, 13, 38, 3);
        p.fill('B', 5, 1, 1, 5).fill('B', 10, 1, 1, 5).fill('G', 1, 6, 13, 1).fill('g', 19, 6, 6, 5).fill('r', 20, 7, 4, 3).fill('f', 17, 19, 7, 7);
        p.door('blindada 7 12 locked | cela 3 6 locked | cela 8 6 open | cela 12 6 locked | automatica 20 12 w2 | automatica 33 12 | porta 7 16 | blindada 19 16 w2 | porta 32 16 | janela 13 21 w3 | elevador 1 13 | escada 37 13 up');
        p.put('beliche 1 1 t2 | lavatorio 4 1 | contencao 7 2 w2 h2 | sangue 7 5 | gosma 11.5 1.5 w2 h2 | casulo 13 4 | console 2 8 w4 | cadeira 3 9 r2 t3 | rack 1 11 w2 r2 | terminal 13 8 r1 t1 | arma 10 9 | caixa-metal 12 11 | caixa-metal 13 11 t1');
        p.put('tanque 15 1 w2 h2 | tanque 18 1 w2 h2 t1 | tanque 22 1 w2 h2 | tanque 25 1 w2 h2 t2 | tanque-quebrado 15 5 | reagentes 15 11 w3 r2 | console 23 11 w3 r2 | cadeira 24 10 t3 | barril-toxico 26 5 | barril-toxico 26 6 | tubulacao 15 8 r1 w2 t2 | valvula 15 10');
        p.put('criogenica 28 1 | criogenica 30 1 | criogenica 32 1 | criogenica 34 1 | criogenica 36 1 | criogenica 38 1 | criogenica 28 7 r2 | criogenica 30 7 r2 | criogenica 36 7 r2 | criogenica 38 7 r2 | console 31 10.5 w4 r2 | cadeira 32.5 9.5 t3 | botijao 28 11 | botijao 29 11 t2 | tubulacao 28 3.5 w10 t1');
        p.put('console 1 17 w5 | cadeira 2 18 r2 t3 | cadeira 4 18 r2 t3 | tela 8 17 w4 | mesa-reuniao 3 21 w5 h2 | cadeira 4 20 t3 | cadeira 6 20 t3 | cadeira 4 23 r2 t3 | cadeira 6 23 r2 t3 | arquivo 1 28 r2 | arquivo 2 28 r2 | cofre 3 28 r2 | estante 5 28 w4 r2 | planta 12 28 | sofa 1 25 w2 r3 t3 | terminal 12 20 r1 | poltrona 12 25 r1 t3');
        p.put('nucleo 19 21 w3 h3 t2 | console 15 28 w4 r2 | console 22 28 w4 r2 t1 | cadeira 16 27 t3 | cadeira 24 27 t3 | emergencia 14 17 | emergencia 26 17 | tubulacao 14 20 r1 w5 | tubulacao 26 20 r1 w5 | cabos 16.5 25 w3 | cabos 21.5 25 w3 | rack 14 26 r3 | rack 26 26 r1');
        p.put('gerador 28 18 | gerador 30.5 18 t2 | gerador 35 18 | painel-eletrico 38 20 r1 | painel-eletrico 38 21 r1 | tubulacao 28 22 w7 | valvula 35 22 | combustivel 36 25 | botijao 28 28 | botijao 29 28 t1 | motor 30 25 | motor 31.5 25.5 r1 | bancada 31 28 w4 r2 | barril 38 28 | caixa 28 24 | banco 12 15 r2 | emergencia 24 13');
        p.light('3 3.5 3 fria .5 | 8 3 3 verde .55 | 12 3 3 roxa .55 | 7 9 5 fria .65 | 21.5 3 6 ciano .6 | 22 8.5 4 verde .7 | 33 3 6 ciano .65 | 33 9 5 fria .6 | 6 14.5 5 fria .5 | 14 14.5 5 fria .5 | 22 14.5 5 fria .5 | 30 14.5 5 fria .5 | 35.5 14.5 4 fria .5 | 6 20 6 fria .65 | 6 26 5 quente .5 | 20.5 22.5 7 roxa .75 | 33 20 5.5 fogo .55 | 33 26 5 fria .5');
        return p;
      }, -1]]
    },
    {
      id: 'clinica', name: 'Clínica Clandestina', dark: 0.6,
      about: 'Uma sala de espera honesta na frente e uma cirurgia de implantes atrás.',
      floors: [['Térreo', () => {
        const p = plan(20, 15);
        p.room('dC', 0, 0, 20, 15).room('aC', 0, 0, 9, 9, 'Estoque').room('eC', 8, 0, 12, 9, 'Cirurgia').room('iC', 0, 8, 9, 7, 'Espera').room('hC', 12, 8, 8, 7, 'Quarto dos fundos');
        p.door('porta 3 14 | porta 8 11 | automatica 10 8 | porta 5 8 locked | porta 12 11 | porta 10 14 | secreta 8 4 | janela 5 14 w2 | janela 12 0 w3 | janela 19 10 w2');
        p.put('televisao 2 9 | cadeira 1 11 r3 t2 | cadeira 1 12 r3 t2 | cadeira 1 13 r3 t2 | mesa-computador 5 10 t1 | cadeira 5.5 11 r2 | planta 7 9 | venda 7 13 r2');
        p.put('cadeira-implante 11 3 | braco-robotico 13 3 | mesa-cirurgica 16 3 | monitor 15 3 | soro 17 3 | estacao-medica 17 1 | remedios 9 1 | reagentes 10 1 w2 | pia 18 7 r2 | lavatorio 17 7 | reagentes 13 7 w3 r2 | sangue 16 5 | biombo 14.5 1 r1 w2 t1 | tanque 9 6 t1 | tanque 9 7');
        p.put('estante 1 1 w3 | estante 5 1 w3 | remedios 1 3 r3 | cofre 1 4 r3 | pilha-caixas 3 3.5 | caixa 1 6 t1 | caixa 1 7 | caixa 2 7 t1 | caixa-metal 6 6 | caixa-metal 7 6 t1 | botijao 7 7 | botijao 6 7 t1');
        p.put('cama 17 9 w2 h2 t1 | guarda-roupa 13 13 r2 | mesa-computador 13 9 t1 | cadeira 13.5 10 r2 t1 | tapete 14.5 11 w2.5 h1.8 t3 | mala 16 13 t1 | arma 18 13 | caixa 9 9 | lixeira 11 13');
        p.light('4.5 11.5 5 quente .75 | 13.5 4 6 fria .9 | 4.5 4.5 4.5 quente .5 | 10.5 11.5 3.5 fria .5 | 15.5 11.5 4.5 rosa .55');
        return p.entry('3 13 Porta da frente | 10 13 Porta dos fundos');
      }]]
    },
    {
      id: 'posto', name: 'Posto de Segurança', dark: 0.5,
      about: 'Guarita, sala de monitores, arsenal e celas. Alojamento e terraço com antena no andar de cima.',
      floors: [['Térreo', () => {
        const p = plan(30, 24);
        p.room('aA', 0, 0, 30, 24).room('fA', 0, 0, 12, 9, 'Monitores').room('fB', 11, 0, 9, 9, 'Arsenal').room('aA', 19, 0, 11, 15, 'Celas').room('dA', 0, 12, 10, 7, 'Interrogatório').room('dA', 0, 18, 10, 6, 'Vestiário').room('dA', 9, 12, 11, 12, 'Guarita').room('aA', 19, 14, 11, 10, 'Garagem').name('Corredor', 1, 9, 18, 3);
        p.fill('I', 24, 1, 1, 13).fill('A', 25, 4, 4, 1).fill('A', 25, 9, 4, 1);
        p.door('automatica 14 23 w2 | automatica 14 12 w2 | porta 6 8 locked | blindada 15 8 locked | porta 19 10 | cela 24 2 | cela 24 6 locked | cela 24 11 open | porta 5 12 | porta 9 20 | porta 19 17 | garagem 23 23 w4 | janela 2 0 w3 | janela 7 0 w3 | janela 10 23 w3 | janela 17 23 w2 | janela 0 20 w2 | janela 3 12 w1 | escada 17 9 up');
        p.put('console 1 1 w5 | console 6 1 w5 t2 | cadeira 2 2 r2 t3 | cadeira 5 2 r2 t3 | cadeira 8 2 r2 t3 | holoprojetor 4 4 | rack 1 7 w3 r2 | arquivo 9 7 r2 | arquivo 10 7 r2 | tela 1 4 w2 r3 | bebedouro 10 4 r1');
        p.put('caixa-metal 12 1 | caixa-metal 13 1 t1 | caixa-metal 14 1 t2 | cofre 18 1 r1 | arma 12 4 r1 | arma 12 6 r1 | mesa 14 4 w3 t3 | arma 15 3.9 | caixa-metal 18 5 t1 | caixa-metal 18 6 | caixa-metal 18 7 t2 | estante 12 7 w2 r2 t1');
        p.put('mesa 20 3 w1 t3 | cadeira 21 3 r1 t3 | banco 20 7 r3 | camera 22 1 | beliche 28 1 | lavatorio 25 1 | beliche 28 5 t2 | lavatorio 25 8 | sangue 26 6 | beliche 28 10 t1 | lavatorio 25 13 | mochila 26 12');
        p.put('mesa 4 15 w2 t3 | cadeira 4.5 14 t3 | cadeira 4.5 16 r2 t3 | tela 1 17 w3 r2 | camera 8 13 | lampada 5 13 t1 | guarda-roupa 1 19 t1 | guarda-roupa 3 19 t1 | guarda-roupa 5 19 t1 | banco 3 21 | pia 1 22 r2 | pia 2 22 r2 | lavatorio 7 22 | biombo 5 22 w2');
        p.put('balcao 11 16 w4 t2 | cadeira 12 15 t3 | catraca 15 16 | catraca 17 16 | terminal 10 16 r3 | sofa 10 20 w2 r3 t3 | planta 10 22 | planta 18 22 | planta 18 13 | tapete 13 18 w4 h4 t1 | van 21 17 r2 t2 | carro 25 18 r2 t0 | pneus 28 15 | bancada 20 15 w3 | combustivel 27 21 w1.5 h1.5 | cone 24 21');
        p.light('6 3.5 5.5 ciano .7 | 15.5 4 4.5 fria .75 | 21.5 7 4 fria .55 | 26.5 2.5 3 fria .4 | 26.5 6.5 3 fria .4 | 26.5 11.5 3 fria .4 | 5 10.5 4.5 fria .6 | 13 10.5 4.5 fria .6 | 5 15 4 quente .8 | 5 20.5 4 fria .6 | 14.5 15 5 fria .75 | 14.5 20 5 fria .75 | 24.5 18.5 5.5 fria .65');
        return p.entry('14 22 Entrada | 24 22 Garagem');
      }], ['Alojamento', () => {
        const p = plan(30, 24);
        p.room('hA', 0, 0, 20, 24).room('hA', 0, 0, 12, 9, 'Comando').room('dA', 11, 0, 9, 9, 'Refeitório').room('iA', 0, 12, 20, 12, 'Alojamento').name('Corredor', 1, 9, 18, 3).room('aH', 19, 0, 11, 24, 'Terraço').fill('A', 19, 0, 1, 24);
        p.door('porta 5 8 | automatica 15 8 | porta 6 12 | porta 19 10 | janela 2 0 w3 | janela 7 0 w3 | janela 13 0 w4 | janela 3 23 w3 | janela 12 23 w3 | janela 0 16 w3 | janela 0 4 w2 | escada 17 9 down');
        p.put('mesa-reuniao 3 3 w5 h2 | cadeira 4 2 t3 | cadeira 6 2 t3 | cadeira 4 5 r2 t3 | cadeira 6 5 r2 t3 | cadeira 2 3.5 r3 t3 | tela 3 1 w5 | cofre 1 1 | arquivo 10 1 | arquivo 10 2 r1 | bandeira 9 7 t1 | planta 1 7 | mesa-redonda 13 4 t2 | cadeira 12 4.5 r3 | cadeira 15 4.5 r1 | geladeira 12 1 | fogao 13 1 | pia 14 1 | venda 18 1 r1 t1 | televisao 16 1 | banqueta 17 5 | banqueta 17 6.5');
        p.put('beliche 1 13 | beliche 3 13 t1 | beliche 9 13 | beliche 11 13 t1 | beliche 13 13 t2 | beliche 15 13 | beliche 1 21 r2 t1 | beliche 5 21 r2 | beliche 7 21 r2 t2 | beliche 9 21 r2 | beliche 15 21 r2 t1 | guarda-roupa 17 13 t1 | guarda-roupa 17 22 r2 t1 | sinuca 7 17 | sofa 13 17 w3 r3 t3 | televisao 17 18 r1 | tapete 13.5 17 w3 h3 t2 | mochila 2 18 | mala 4 16 t2');
        p.put('antena 26 2 | antena 26 5 | gerador 21 2 t2 | cabos 23 3 w3 | holofote 28 21 r2 | holofote 21 22 r2 | sacos-areia 22 19 w4 | caixa-metal 27 12 | caixa-metal 27 13 t1 | cadeira 22 14 t4 | cadeira 24 14 t4 | mesa-redonda 22 15.5 w1.5 h1.5 | tubulacao 28 8 r1 w3 t1 | lixeira 21 12');
        p.light('5.5 4 5.5 fria .7 | 15.5 4 5 quente .75 | 5 10.5 4.5 fria .5 | 13 10.5 4.5 fria .5 | 5 17 6 quente .6 | 14 18 6 quente .6 | 24 10 6 fria .5');
        return p;
      }]]
    },
    {
      id: 'nave-carga', name: 'Nave de Carga', dark: 0.5, back: 'stars',
      about: 'Porão com rampa, máquinas e eclusa embaixo. Ponte de comando, cabines e refeitório em cima.',
      floors: [['Porão', () => {
        const p = hull(plan(50, 24), 'gB');
        p.fill('B', 12, 1, 1, 22).fill('B', 36, 1, 1, 22).fill('B', 12, 6, 9, 1).fill('B', 20, 1, 1, 6).fill('B', 37, 9, 10, 1).fill('B', 37, 14, 10, 1).each(1, 2, 11, 20, (x, y) => { if (p.at(x, y) === 'g') p.fill('f', x, y, 1, 1); }).each(13, 1, 7, 5, (x, y) => { if (p.at(x, y) === 'g') p.fill('f', x, y, 1, 1); }).each(13, 1, 23, 21, (x, y) => { if (p.at(x, y) === 'g') p.fill('a', x, y, 1, 1); });
        p.name('Máquinas', 1, 4, 11, 16).name('Eclusa', 13, 2, 7, 4).name('Porão de carga', 13, 7, 23, 14).name('Proa', 37, 10, 9, 4);
        p.door('automatica 12 11 w2 | blindada 16 1 w2 locked | blindada 16 6 w2 | garagem 22 22 w6 | automatica 36 11 w2 | porta 41 9 | porta 41 14 | escada 14 10 r1 up');
        p.put('nucleo 3 10 w4 h4 | gerador 3 4 t2 | gerador 6 4 t2 | gerador 3 18 t2 | gerador 6 18 t2 | painel-eletrico 11 5 r1 | painel-eletrico 11 6 r1 | tubulacao 9 4 r1 w3 t1 | tubulacao 9 17 r1 w3 | console 11 8 w3 r1 t1 | terminal 11 15 r1 | valvula 9 8 | valvula 9 15 t1 | cabos 7 8 w3 | motor 2 8 | motor 2 15');
        p.put('conteiner 22 3 r1 t4 | conteiner 27 3 r1 t0 | pilha-caixas 33 2 | pilha-caixas 33 4.5 | guarda-roupa 13 2 t1 | botijao 19 2 | botijao 19 3 t1 | banco 13 4 r3 | emergencia 18 2 | conteiner 17 8 r1 | conteiner 22 8 r1 t1 | conteiner 27 8 r1 t3 | conteiner 32 8 t2 | conteiner 32 13 t4 | conteiner 22 11 r1 t2 | conteiner 17 11 r1 t0 | pilha-caixas 28 11 | pilha-caixas 28 14 | caixa-metal 30 11 | caixa-metal 30 12 t1 | caixa 27 16 | caixa 18 14 t1 | empilhadeira 22 15 r1 | empilhadeira 17 18 | barril 34 20 | barril 33 20 t1 | barril 34 19 t2 | pilha-caixas 14 19 | holofote 20 21 r2 | holofote 29 21 r2');
        p.put('caixa-metal 38 7 t1 | caixa-metal 39 7 | arma 40 8 | cofre 38 8 r3 | tanque 38 15 t1 | tanque 39 15 t1 | tubulacao 40 16 w3 t1 | botijao 43 15 | camera 37 10 | banco 44 10');
        p.light('5 12 7 ciano .6 | 6 5 4 fogo .5 | 6 19 4 fogo .5 | 16.5 3.5 4 vermelha .6 | 19 10 6 fria .6 | 28 10 6 fria .6 | 24 17.5 7 fria .7 | 41 11.5 5 fria .6 | 40 7.5 3.5 quente .5 | 40 16 3.5 verde .5');
        return p.entry('24 21 Rampa | 16 2 Eclusa');
      }], ['Convés', () => {
        const p = hull(plan(50, 24), 'hB');
        p.fill('B', 12, 1, 1, 22).fill('B', 36, 1, 1, 22).fill('B', 12, 9, 25, 1).fill('B', 12, 14, 25, 1).fill('B', 20, 1, 1, 9).fill('B', 28, 1, 1, 9).fill('B', 20, 14, 1, 9).fill('B', 28, 14, 1, 9);
        const coat = (ch, x, y, w, h) => p.each(x, y, w, h, (a, b) => { if (p.at(a, b) === 'h') p.fill(ch, a, b, 1, 1); });
        coat('f', 1, 1, 11, 22); coat('g', 13, 10, 23, 4); coat('e', 21, 1, 7, 8); coat('d', 13, 15, 7, 7); coat('f', 21, 15, 7, 7); coat('f', 37, 5, 12, 14);
        p.name('Suporte de vida', 1, 4, 11, 16).name('Cabine A', 13, 2, 7, 7).name('Enfermaria', 21, 2, 7, 7).name('Cabine B', 29, 2, 7, 7).name('Refeitório', 13, 15, 7, 7).name('Oficina', 21, 15, 7, 7).name('Cápsulas', 29, 15, 7, 7).name('Ponte de comando', 37, 9, 11, 6).name('Corredor', 13, 10, 23, 4);
        p.door('automatica 12 11 w2 | automatica 17 9 | automatica 24 9 | automatica 32 9 | automatica 17 14 | automatica 24 14 | automatica 32 14 | blindada 36 11 w2 | janela 15 1 w3 | janela 23 1 w3 | janela 31 1 w3 | janela 15 22 w3 | janela 31 22 w3 | escada 14 10 r1 down');
        p.put('tanque 2 4 w2 h2 t1 | tanque 5 4 w2 h2 t1 | tanque 8 4 w2 h2 t1 | botijao 11 4 | botijao 11 5 t1 | planta 3 8 | planta 4 8 | planta 5 8 | planta 6 8 | planta 7 8 | tubulacao 2 7 w8 t1 | combustivel 3 17 w2 h2 | combustivel 6 17 w2 h2 t1 | gerador 9 17 t2 | console 11 14 w3 r1 | bancada 3 12 w4 | rack 5 21 w3 r2');
        p.put('beliche 13 2 | beliche 15 2 t1 | guarda-roupa 18 2 t1 | mesa 19 6 r1 w2 t3 | cadeira 18 6.5 r3 t3 | mochila 13 5 | tapete 14.5 5 w3 h2 t1 | cama-hospitalar 21 2 | soro 22 2 | cama-hospitalar 24 2 t1 | monitor 25 2 | remedios 27 2 | estacao-medica 27 4 r1 | mesa-cirurgica 22 6 r1 | cama 33 2 w2 h2 t1 | guarda-roupa 29 2 t0 | mesa-computador 29 5 r3 t1 | cofre 35 5 r1 | cadeira 30 5.5 r1 t1 | tapete 31 5 w3 h2.5 t0 | planta 35 8');
        p.put('mesa 14 17 w4 t2 | cadeira 14 16 t3 | cadeira 16 16 t3 | cadeira 14 18 r2 t3 | cadeira 16 18 r2 t3 | geladeira 13 21 r2 | fogao 14 21 r2 | pia 15 21 r2 | venda 19 21 r2 t1 | televisao 19 17 r1 | bancada 21 21 w4 r2 | solda 22 17 | drone-desligado 25 17 | caixa-metal 27 21 | caixa-metal 27 20 t1 | motor 26 18 | braco-robotico 21 18 | capsula-dormir 29 15 | capsula-dormir 30.5 15 | capsula-dormir 34 15 | capsula-dormir 35 15 | capsula-dormir 29 20 r2 | capsula-dormir 30.5 20 r2 | capsula-dormir 33 20 r2 | capsula-dormir 35 20 r2');
        p.put('console 47 10 w4 r1 | console 43 7 w3 | console 43 16 w3 r2 | cadeira 46 11 r3 t0 | cadeira 46 12.5 r3 t0 | cadeira 44 8 r2 t3 | cadeira 44 15 t3 | holoprojetor 40 11 | rack 37 7 r3 | rack 37 8 r3 | rack 37 15 r3 | rack 37 16 r3 | tela 41 6 w2 t2 | poltrona 43 11.5 r3 t0');
        p.light('5 6 5 verde .5 | 6 13 5 fria .5 | 6 18 5 fogo .4 | 16.5 5 4.5 quente .6 | 24.5 5 4.5 fria .8 | 32.5 5 4.5 quente .65 | 18 12 5 fria .6 | 25 12 5 fria .6 | 32 12 5 fria .6 | 16.5 18 4.5 quente .7 | 24.5 18 4.5 fria .65 | 32.5 18 4.5 ciano .55 | 41 12 6 ciano .7 | 45 12 4 fria .5');
        return p;
      }]]
    },
    {
      id: 'bunker', name: 'Bunker', dark: 0.6,
      about: 'Porta blindada, posto de guarda e rádio na entrada. Dormitório, gerador e refeitório embaixo.',
      floors: [['Entrada', () => {
        const p = plan(30, 24);
        p.room('aA', 0, 7, 8, 10, 'Antecâmara').room('aA', 7, 0, 23, 24).room('aA', 7, 0, 12, 10, 'Posto de guarda').room('fA', 18, 0, 12, 10, 'Rádio').room('aA', 7, 13, 15, 11, 'Depósito').room('fA', 21, 13, 9, 11, 'Arsenal').name('Corredor', 8, 10, 21, 3).fill('g', 1, 11, 6, 2);
        p.door('blindada 0 11 w2 locked | blindada 7 11 w2 | porta 12 9 | porta 23 9 | automatica 14 13 w2 | blindada 25 13 locked | cela 7 5 h1 | escada 27 10 down');
        p.put('sacos-areia 2 9 w2 | sacos-areia 2 14 w2 | emergencia 6 8 | emergencia 6 15 | camera 1 8 | barricada 4 9 r1 | mesa-computador 8 1 t2 | cadeira 8.5 2 r2 t3 | console 12 1 w4 t1 | cadeira 13 2 r2 t3 | guarda-roupa 16 8 r2 t1 | caixa-metal 8 8 | caixa-metal 9 8 t1 | arma 10 6 | mesa-redonda 14 5 w1.5 h1.5 t3 | banqueta 13 5 | banqueta 15.5 5.2 | bebedouro 17 1');
        p.put('console 19 1 w5 | cadeira 20 2 r2 t3 | cadeira 22 2 r2 t3 | rack 28 1 | rack 28 2 r1 | rack 28 3 r1 | antena 25 4 | cabos 22 5 w3 | tela 19 4 w2 r3 t2 | arquivo 19 8 r2 | arquivo 20 8 r2 | holoprojetor 21 5.5 | painel-eletrico 27 1');
        p.put('estante 8 14 w3 t1 | estante 8 17 w4 t1 | estante 8 20 w4 t1 | pilha-caixas 18 14 | pilha-caixas 18 17 | pilha-caixas 15 21 | caixa 20 16 | caixa 20 17 t1 | barril 8 22 t1 | barril 9 22 t1 | barril 10 22 t3 | caixa 13 22 | geladeira 20 22 r2 | geladeira 19 22 r2');
        p.put('caixa-metal 22 14 | caixa-metal 22 15 t1 | caixa-metal 22 16 t2 | cofre 28 14 r1 | mesa 24 18 w3 t3 | arma 25 17.9 | arma 28 17 r1 | arma 28 19 r1 | caixa-metal 22 22 t1 | caixa-metal 23 22 | caixa-metal 27 22 t2 | caixa-metal 28 22 t1 | mecha 24 19.5');
        p.light('4 12 4.5 vermelha .55 | 12.5 4.5 5 fria .7 | 24 4.5 5 ciano .6 | 12 11.5 4.5 fria .55 | 20 11.5 4.5 fria .55 | 26 11.5 4 fria .5 | 14 18.5 6 fria .55 | 25 18.5 5 fria .65');
        return p.entry('1 11 Porta blindada');
      }], ['Abrigo', () => {
        const p = plan(30, 24);
        p.room('aA', 0, 0, 30, 24).room('hA', 0, 0, 16, 10, 'Dormitório').room('hA', 15, 0, 15, 10, 'Comando').room('fA', 0, 13, 11, 11, 'Gerador').room('dA', 10, 13, 11, 11, 'Refeitório').room('dA', 20, 13, 10, 11, 'Água e banheiros').name('Corredor', 1, 10, 28, 3).fill('g', 2, 15, 7, 7);
        p.door('porta 7 9 | automatica 22 9 | porta 5 13 | automatica 15 13 w2 | porta 25 13 | escada 27 10 up');
        p.put('beliche 1 1 | beliche 3 1 t1 | beliche 5 1 t2 | beliche 7 1 | beliche 9 1 t1 | beliche 11 1 | beliche 13 1 t2 | beliche 1 7 r2 t1 | beliche 3 7 r2 | beliche 10 7 r2 t2 | beliche 12 7 r2 | guarda-roupa 8 8 r2 t1 | tapete 5.5 4 w5 h2 t2 | mochila 9 5 | mala 14 4 t2');
        p.put('mesa-reuniao 19 4 w6 h2 | cadeira 20 3 t3 | cadeira 22 3 t3 | cadeira 24 3 t3 | cadeira 20 6 r2 t3 | cadeira 22 6 r2 t3 | cadeira 24 6 r2 t3 | tela 19 1 w5 | console 25 1 w4 | cama 17 7 w2 h2 t4 | cofre 16 1 | arquivo 28 8 r2 | arquivo 27 8 r2 | bandeira 16 5 r3 t2');
        p.put('gerador 2.5 15 | gerador 6 15 | gerador 2.5 18.5 t1 | nucleo 6 18 w2.5 h2.5 t1 | combustivel 1 21 w2 h2 | painel-eletrico 9 14 | painel-eletrico 8 14 | tubulacao 1 14 r1 w4 | valvula 1 18.5 | barril 9 22 | barril 8 22 t2 | cabos 4 17.5 w3');
        p.put('mesa 12 17 w3 t2 | mesa 16 17 w3 t2 | cadeira 12 16 t3 | cadeira 14 16 t3 | cadeira 16 16 t3 | cadeira 18 16 t3 | cadeira 12 18 r2 t3 | cadeira 14 18 r2 t3 | cadeira 16 18 r2 t3 | cadeira 18 18 r2 t3 | geladeira 11 22 r2 | geladeira 12 22 r2 | fogao 13 22 r2 | pia 14 22 r2 | estante 16 22 w3 r2 | jukebox 19 14 | venda 11 14 t1');
        p.put('tanque 21 14 w2 h2 t1 | tanque 23.5 14 w1.5 h1.5 t1 | tubulacao 26 14 w3 t1 | valvula 28 16 | pia 21 22 r2 | pia 22 22 r2 | pia 23 22 r2 | lavatorio 28 22 | lavatorio 28 20 | biombo 26 21 w2 | biombo 26 19 w2 | botijao 21 18 | caixa 21 19 t1');
        p.light('4 5 5 quente .6 | 11 5 5 quente .6 | 22 4.5 6 fria .75 | 7 11.5 5 fria .5 | 15 11.5 5 fria .5 | 23 11.5 5 fria .5 | 5 18 6 fogo .6 | 15.5 18 5.5 quente .75 | 25 18 5 fria .7');
        return p;
      }, -1]]
    },
    {
      id: 'esconderijo', name: 'Esconderijo de Gangue', dark: 0.7,
      about: 'Garagem na frente, sala de jogo atrás e, no porão, o cofre e um túnel que ninguém devia conhecer.',
      floors: [['Térreo', () => {
        const p = plan(24, 18);
        p.room('aC', 0, 0, 24, 18).room('aC', 0, 0, 12, 18, 'Garagem').room('dC', 11, 0, 7, 7, 'Cozinha').room('iC', 11, 6, 13, 12, 'Sala de jogo').room('iC', 17, 0, 7, 7, 'Escada');
        p.door('garagem 3 17 w4 | porta 9 17 | porta 11 10 | porta 14 6 | porta 20 6 | porta 17 3 | secreta 23 4 | janela 14 17 w3 | janela 19 17 w3 | janela 13 0 w3 | janela 23 9 w3 | escada-mao 18 1 down');
        p.put('carro 2 9 r2 t1 | moto 6 10 t0 | moto 8 10 t3 | moto 9 14 r1 t2 | bancada 1 1 w4 | solda 6 1 | pneus 1 3 | pneus 1 4 r1 | motor 3 3.5 | caixa-metal 10 1 | caixa-metal 10 2 t1 | pilha-caixas 9 4 | barril 1 6 t1 | barril-chamas 5.5 6 | combustivel 1 14 w2 h2 t1 | sucata 8 7 w2 h2 | lixeira 1 16 t2');
        p.put('geladeira 12 1 | fogao 13 1 | pia 14 1 | caixa 16 1 | mesa-redonda 14 3 w1.5 h1.5 t1 | banqueta 13 3.2 | banqueta 15.6 3.4 | lixeira 12 5 | sinuca 13 8 | jukebox 22 7 | mesa-redonda 18 8 t2 | cadeira 17 8.5 r3 t5 | cadeira 20 8.5 r1 t5 | cadeira 18.5 10 r2 t5 | cronos 18.8 8.8');
        p.put('bebidas 12 13 w3 r3 | balcao 13.5 13 w3 r1 t1 | banqueta 15 13 t2 | banqueta 15 15 t2 | tapete 17 12 w4 h3 t0 | sofa 17 15 w4 r2 t4 | televisao 18 11 | poltrona 22 13 r1 t4 | bandeira 16 7 t3 | arma 22 16 | planta 12 16 | mala 22 5 t1 | cadeira 21 2 r1 t1 | estante 20 1 w3 | terminal 22 3 r1 t2');
        p.light('5.5 5 5.5 fogo .5 | 6 12.5 5.5 fria .6 | 14.5 3.5 3.5 quente .7 | 20 3.5 3.5 quente .55 | 15 10 5 roxa .6 | 20 13 5 rosa .6');
        return p.entry('5 16 Garagem | 9 16 Porta da rua | 22 4 Saída secreta');
      }], ['Porão', () => {
        const p = plan(24, 18);
        p.fill('F', 0, 8, 12, 9).trail('k', [0, 13, 5, 12, 11, 12], 2, 2).room('aC', 11, 0, 13, 18).room('fC', 11, 0, 7, 7, 'Cofre').room('aC', 17, 0, 7, 7, 'Escada').room('aC', 11, 6, 13, 12, 'Oficina de armas').name('Túnel', 1, 11, 9, 3);
        p.door('blindada 13 6 locked | porta 20 6 | secreta 11 12 | escada-mao 18 1 up');
        p.put('cofre 12 1 | cofre 13 1 | cofre 14 1 | cronos 12 3 | cronos 13 3.4 | cronos 12.4 4.2 | mala 15 5 | bau 15 3 r1 | caixa 22 1 | caixa 22 2 t1 | barril 22 5 | bancada 13 8 w4 | cadeira 14 9 r2 t1 | bancada 18 8 w4 | cadeira 19 9 r2 t1 | arma 16 11 | arma 18 11.2 a30 | mesa 15.5 12 w4 t3 | caixa-metal 22 16 | caixa-metal 21 16 t1 | caixa-metal 22 15 t2 | reagentes 12 16 w3 r2 | barril-toxico 16 16 | drone-desligado 20 13 | guarda-roupa 22 11 r1 t1 | gerador 12 13.5 t1 | lanterna 3 12 r3 | pedra 7 12 | pedra 5 11');
        p.light('13.5 3.5 4 fogo .6 | 20 3.5 3.5 quente .5 | 15 10 5 fria .65 | 20 13 5 quente .6');
        return p.entry('0 13 Saída do túnel');
      }, -1]]
    }
  ];

  /* ---------- 4. GERADORES ----------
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

  /* ---------- 5. MONTAR ----------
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

  window.VORTEX_MAPAS_PRONTOS = { MAPS, BUILDINGS, GENERATORS, compose };
})();
