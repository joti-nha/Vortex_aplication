/* =====================================================================
   VORTEX | mapas-areas.js
   Área: um pedaço do mapa que faz algo com quem entra, sai ou começa a vez nele. É um item { k: 'area', t: tipo, x, y, cells }, com as
   casas contando do canto dela (M.cellsOf). Fumaça e escuridão mudam o que se vê, e a conta está em mapas-visao.js; as outras
   disparam quando um token passa por elas.

   O que vale para toda área:
     when: 'enter' | 'leave' | 'start' | 'end' (da vez de alguém) | 'round' · who: 'all' | 'heroes' | 'foes' | 'team:cor' · once: uma vez para cada um
     rounds: quantas rodadas dura (sem ele, não acaba), left: quantas faltam, at: a última rodada contada · off: parada
     seen: 'gm' | 'all' | 'entered' (saw: as fichas que já entraram) · on: o token que leva ela junto, ride: onde fica o canto, contando do meio dele
     low e high: a base e o topo dela, em metros a contar do chão da casa. Sem eles, vale para o andar todo
   E em cada tipo:
     rough: { look } · hazard: { hit: dados, dmg: tipo do dano, tag: condição, turns: rodadas dela } · alarm: { red, lock, fired, shut: portas que ela trancou }
     pass: { to: { f, x, y } ou { map } } · text: { text } · reveal: { open: as casas do mapa que ela abre }

   Quem dispara é o aparelho de quem mestra, e o que cabe a um jogador vai para ele como sinal (mapas-sinais.js). Texto e passagem que
   todos veem funcionam no aparelho de quem joga, mesmo com o do mestre fechado.
   Índice: 1 Tipos · 2 Desenho · 3 Quem está dentro · 4 O que cada uma faz · 5 Avisos · 6 Painel de uma área
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const V = window.VORTEX_MAPAS_VISAO;
  const A = window.VORTEX_MAPAS_ALTURA;
  const ART = window.VORTEX_MAPAS_ARTE;
  const K = window.VORTEX_MAPAS.kit;
  const { ctx, h, ghost, primary, danger, iconButton, drawIcon, row, field, textInput, numberInput, select, segmented, check } = K;
  const { cellsOf } = M;

  /* ---------- 1. TIPOS ----------
     open: todos veem, a não ser que quem mestra mude · acts: dispara com quem passa por ela · over: cobre as peças · icon: a marca dela no
     mapa de quem mestra · new: como ela nasce */
  const TYPES = {
    smoke: { name: 'Fumaça', icon: 'fog', color: '#cdd5df', open: true, over: true, new: { rounds: 2, left: 2 }, says: 'Barra a visão, e de dentro se enxerga só a casa ao lado. Quem está nela tem meia cobertura contra ataques à distância.' },
    dark: { name: 'Escuridão', icon: 'moon', color: '#9a86d8', open: true, says: 'Apaga a luz de dentro, mesmo de dia. A luz que alguém carrega continua acesa.' },
    rough: { name: 'Terreno difícil', icon: 'rough', color: '#d0a86a', open: true, new: { look: 'rubble' }, says: 'Mover-se por ele gasta o dobro do deslocamento.' },
    hazard: { name: 'Perigo', icon: 'flame', color: '#ff7a45', acts: true, new: { when: 'enter', hit: '1d6', dmg: '', tag: '' }, says: 'Avisa você e já deixa pronto o dano ou a condição, para aplicar com um toque.' },
    alarm: { name: 'Alarme', icon: 'bell', color: '#ff4d4d', acts: true, new: { when: 'enter', red: true }, says: 'Avisa você quando alguém passa.' },
    pass: { name: 'Passagem', icon: 'exit', color: '#58d3f0', acts: true, open: true, new: { when: 'enter' }, says: 'Quem entra pode ir para outro ponto, outro andar ou outro mapa.' },
    text: { name: 'Texto', icon: 'text', color: '#f2d27a', acts: true, new: { when: 'enter', once: true }, says: 'Mostra uma descrição na tela de quem entra.' },
    reveal: { name: 'Revelar', icon: 'eye', color: '#74d99f', acts: true, new: { when: 'enter', once: true }, says: 'Abre outra parte do mapa para o grupo quando alguém entra.' }
  };
  const ROUGH = { rubble: 'Entulho', water: 'Alagado', trench: 'Trincheira' };
  const WHEN = { enter: 'Ao entrar', leave: 'Ao sair', start: 'Ao começar a vez', end: 'Ao terminar a vez', round: 'Ao virar a rodada' };
  const WHO = { all: 'Todos', heroes: 'Só personagens e aliados', foes: 'Só os outros' };
  const isMark = (it) => it.k === 'area' && !TYPES[it.t]; // o que o pincel abriu ou fechou, e as regras próprias de uma parede
  const seenOf = (it) => it.seen || (TYPES[it.t].open ? 'all' : 'gm');
  // Se ela fica só com quem mestra. O que muda a vista dos outros precisa chegar neles
  const areaHides = (it) => !isMark(it) && (Boolean(it.off) || (it.t !== 'smoke' && it.t !== 'dark' && (seenOf(it) === 'gm' || (seenOf(it) === 'entered' && !(it.saw || []).length))));
  // Se quem olha vê a área. ids: as fichas dessa pessoa, ou null para o grupo todo
  const areaSeen = (it, ids) => !isMark(it) && !it.off && (it.t === 'smoke' || seenOf(it) === 'all' || (seenOf(it) === 'entered' && (it.saw || []).some((id) => !ids || ids.includes(id))));
  const wordOf = (it) => [it.name || TYPES[it.t].name, it.left && ctx.plural(it.left, 'rodada', 'rodadas'), it.off && 'parada'].filter(Boolean).join(' · ');

  /* ---------- 2. DESENHO ----------
     Cada tipo é uma textura de 16 ou 32 pixels de arte, repetida nas casas da área, com um pontilhado em volta. */
  const textures = new Map();
  const dot = (c, x, y, w, hh, color, a) => { c.globalAlpha = a; c.fillStyle = color; c.fillRect(x, y, w, hh); };
  const noise = (x, y, n, s) => { // manchas suaves que se repetem de n em n pixels
    const at = (a, b) => ART.hash(((a % n) + n) % n, ((b % n) + n) % n, s);
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const ease = (v) => v * v * (3 - 2 * v);
    const [u, v] = [ease(x - i), ease(y - j)];
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
  };
  const DRAW = {
    smoke(c) {
      for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
        const v = noise(x / 16, y / 16, 4, 61) * 0.65 + noise(x / 8, y / 8, 8, 62) * 0.35 + (M.BAYER[(y % 4) * 4 + (x % 4)] / 16 - 0.5) * 0.12;
        const [color, a] = v > 0.62 ? ['#eef2f6', 0.9] : v > 0.48 ? ['#d3dae3', 0.86] : v > 0.34 ? ['#b3bdc9', 0.8] : ['#97a3b1', 0.72];
        dot(c, x, y, 1, 1, color, a);
      }
    },
    dark(c) { for (let y = 0; y < 16; y += 2) for (let x = (y / 2) % 2 ? 0 : 2; x < 16; x += 4) dot(c, x, y, 2, 2, '#1a1030', 0.5); },
    rubble(c) { [[2, 3], [10, 1], [6, 9], [13, 11], [1, 12]].forEach(([x, y], i) => { dot(c, x, y + 1, i % 2 ? 3 : 4, 2, '#3b2f22', 0.55); dot(c, x, y, i % 2 ? 2 : 3, 2, '#c7ab7f', 0.75); dot(c, x, y, 1, 1, '#efdcb8', 0.8); }); },
    water(c) { dot(c, 0, 0, 16, 16, '#3f7fa8', 0.28); [[1, 3, 5], [9, 5, 4], [4, 10, 6], [12, 13, 4]].forEach(([x, y, w]) => { dot(c, x, y, w, 1, '#bfe6f5', 0.6); dot(c, x + 1, y + 1, w - 2, 1, '#2b5f80', 0.5); }); },
    trench(c) { for (let i = 0; i < 16; i += 4) { dot(c, i, 0, 1, 16, '#2c2118', 0.42); dot(c, i + 1, 0, 1, 16, '#b08a5a', 0.3); } dot(c, 0, 7, 16, 2, '#2c2118', 0.4); },
    hazard(c) { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if ((x + y) % 8 < 3) dot(c, x, y, 1, 1, '#ff7a45', 0.34); },
    alarm(c) { [3, 11].forEach((y) => { dot(c, 0, y, 16, 1, '#ff4d4d', 0.75); dot(c, 0, y - 1, 16, 3, '#ff4d4d', 0.16); }); },
    pass(c) { [0, 1, 2, 3].forEach((i) => { dot(c, 4 + i, 4 + i, 2, 1, '#9beafb', 0.75); dot(c, 4 + i, 11 - i, 2, 1, '#9beafb', 0.75); }); dot(c, 0, 0, 16, 16, '#58d3f0', 0.12); },
    text(c) { [[3, 4, 9], [3, 7, 10], [3, 10, 6]].forEach(([x, y, w]) => dot(c, x, y, w, 1, '#f2d27a', 0.5)); },
    reveal(c) { [[8, 2], [8, 13], [2, 8], [13, 8], [4, 4], [12, 4], [4, 12], [12, 12]].forEach(([x, y]) => dot(c, x, y, 1, 1, '#74d99f', 0.85)); dot(c, 7, 7, 3, 3, '#74d99f', 0.6); }
  };
  function textureOf(name) {
    if (!textures.has(name)) {
      const side = name === 'smoke' ? 64 : 16;
      const cv = ART.canvas(side, side);
      DRAW[name](cv.getContext('2d'));
      textures.set(name, cv);
    }
    return textures.get(name);
  }
  const shapes = new WeakMap(); // área: { fill: as casas, edge: o pontilhado em volta, line: o risco de quando ela está escolhida }
  const PIXEL = 1 / ART.SIDE;
  function shapeOf(it) {
    if (shapes.has(it)) return shapes.get(it);
    const { rects, has, box } = cellsOf(it);
    const [fill, edge] = [new Path2D(), new Path2D()];
    rects.forEach(([x, y, w, hh]) => {
      fill.rect(x, y, w, hh);
      const dash = (a, b, wide) => { for (let i = 0; i < 4; i++) edge.rect(a + (wide ? i * 0.25 : 0), b + (wide ? 0 : i * 0.25), wide ? PIXEL * 2 : PIXEL, wide ? PIXEL : PIXEL * 2); };
      for (let i = x; i < x + w; i++) { if (!has(i, y - 1)) dash(i, y, true); if (!has(i, y + hh)) dash(i, y + hh - PIXEL, true); }
      for (let j = y; j < y + hh; j++) { if (!has(x - 1, j)) dash(x, j, false); if (!has(x + w, j)) dash(x + w - PIXEL, j, false); }
    });
    const got = { fill, edge, line: box ? M.contour(has, box.x, box.y, box.x + box.w, box.y + box.h) : new Path2D() };
    shapes.set(it, got);
    return got;
  }
  // c: uma unidade por casa. o: { gm, t }
  function paintArea(c, it, o) {
    const type = TYPES[it.t];
    if (!type || (it.t === 'dark' && !o.gm)) return; // a escuridão já aparece na luz
    const { fill, edge } = shapeOf(it);
    const p = c.createPattern(textureOf(it.t === 'rough' ? it.look || 'rubble' : it.t), 'repeat');
    const slide = it.t === 'smoke' ? [Math.floor((o.t || 0) / 2) * PIXEL, 0] : [0, 0]; // a fumaça corre devagar
    p.setTransform({ a: PIXEL, b: 0, c: 0, d: PIXEL, e: slide[0], f: slide[1] });
    c.save();
    c.imageSmoothingEnabled = false;
    if (it.off) c.globalAlpha *= 0.4;
    c.fillStyle = p;
    c.fill(fill);
    if (o.gm || !type.over) { c.fillStyle = type.color; c.fill(edge); }
    c.restore();
  }
  const outline = (c, it) => c.stroke(shapeOf(it).line);
  // A marca de cada área, na tela de quem mestra: é por ela que se escolhe a área. px: um pixel da tela, em casas
  function paintMark(c, px, it, on) {
    const [x, y] = M.heartOf(it);
    const r = M.clamp(0.36, 9 * px, 15 * px);
    c.save();
    if (it.off) c.globalAlpha = 0.55;
    c.beginPath(); c.arc(x, y, r, 0, 7);
    c.fillStyle = 'rgba(11,14,20,0.86)'; c.fill();
    c.strokeStyle = on ? '#ffffff' : TYPES[it.t].color; c.lineWidth = (on ? 2.5 : 1.5) * px; c.stroke();
    drawIcon(c, TYPES[it.t].icon, x, y, r * 1.35, TYPES[it.t].color);
    c.restore();
  }
  Object.assign(ART, { AREAS: TYPES, paintArea });

  /* ---------- 3. QUEM ESTÁ DENTRO ---------- */
  const spot = (it) => [Math.floor(it.x), Math.floor(it.y)];
  const holds = (area, it) => { // um token grande conta por qualquer casa dele
    const { has } = cellsOf(area);
    const b = M.boundsOf(it);
    const m = Math.min(0.3, b.w / 3);
    for (let y = Math.floor(b.y + m); y < b.y + b.h - m; y++) for (let x = Math.floor(b.x + m); x < b.x + b.w - m; x++) if (has(x, y)) return true;
    return false;
  };
  const tied = (it) => it.k === 'area' && Boolean(it.on);
  // As áreas presas a um token vão com ele. Devolve a mesma lista se nada andou
  function ride(items) {
    if (!items.some(tied)) return items;
    const tokens = new Map(items.filter((it) => it.k === 'token').map((it) => [it.id, it]));
    let any = false;
    const next = items.map((it) => {
      const by = tied(it) && it.ride && tokens.get(it.on);
      if (!by) return it;
      const [x, y] = [Math.round(by.x + it.ride[0]), Math.round(by.y + it.ride[1])];
      if (it.x === x && it.y === y && it.f === by.f) return it;
      any = true;
      return Object.assign({}, it, { x, y, f: by.f });
    });
    return any ? next : items;
  }
  // E a que alguém pôs noutro lugar em volta do token, ou acabou de prender nele, passa a contar dali. ops: as mudanças do editor
  function tie(ops, items) {
    if (!ops.some((op) => op.after && tied(op.after))) return ops;
    const now = (id) => { const op = ops.find((q) => q.t === 'item' && q.id === id); return op ? op.after : items.find((it) => it.id === id); };
    return ops.map((op) => {
      const { before: a, after: b } = op;
      if (op.t !== 'item' || !b || !tied(b) || (a && a.on === b.on && a.x === b.x && a.y === b.y)) return op;
      const by = now(b.on);
      return by ? Object.assign({}, op, { after: Object.assign({}, b, { ride: [b.x - by.x, b.y - by.y] }) }) : op;
    });
  }

  /* ---------- 4. O QUE CADA UMA FAZ ----------
     s: { gm, live, camp, links, fog, node: onde os avisos aparecem, scene(), order(id do andar), floorName(id), commit(ops, sozinha), change(itens, mudança, sozinha): sozinha é a área
          que anotou algo, e Ctrl+Z não para nisso, itemOp, newOp, open(casas, altura): abre a névoa, tell(tipo, dados): manda um sinal, show(token), markPart(aviso, fn), floorId(), refresh(), safe(id): o token muda de altura sem cair,
          passed(n): passou uma rodada, a n do combate ou uma sem ele } */
  function createAreas(s) {
    const { links } = s;
    let was = null; // os tokens como estavam na última vez: Map(id: token)
    let quiet = false; // a próxima mudança é de desfazer: ninguém entrou em nada
    let hands = new Set(); // os tokens que este aparelho acabou de mover
    const told = new Set(); // no aparelho de quem joga: textos que ele já leu
    const list = (acts) => s.scene().items.filter((it) => it.k === 'area' && TYPES[it.t] && !it.off && (!acts || TYPES[it.t].acts));
    const whenOf = (it) => it.when || 'enter';
    const nameOf = (token) => (links.who(token) || {}).name || token.name || 'Alguém';
    const isHero = (token) => Boolean(token.char) || (token.cat === 'Aliado' && !token.foe);
    const counts = (area, token) => {
      const who = area.who || 'all';
      if ((token.hidden && (!token.char || links.mine(token))) || (area.on === token.id && area.t !== 'pass')) return false; // o de um jogador conta mesmo escondido
      return who === 'all' || (who === 'heroes' ? isHero(token) : who === 'foes' ? !isHero(token) : who === 'team:' + ((links.who(token) || {}).color || token.color));
    };
    const level = (it) => s.order(it.f);
    const keyOf = (token) => token.char || token.id;
    // Quem passa por cima ou por baixo de uma área com base e topo não está nela
    const meets = (area, token) => { if (area.low === undefined && area.high === undefined) return true; const over = A.overOf(s.scene(), token); return over + A.EYE > (area.low || 0) && (area.high === undefined || over < area.high); };
    const within = (area, token) => level(area) === level(token) && holds(area, token) && meets(area, token);

    // Um token foi de uma casa a outra: o que ele cruzou. Uma volta muito grande é um salto, e só conta a chegada
    function crossed(a, b) {
      if (level(a) !== level(b)) return [spot(b)];
      const path = V.walk(s.fog.level(level(b)).f, a, b);
      const far = Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
      return path && path.length <= far * 1.6 + 4 ? path.slice(1) : [spot(b)];
    }
    // Depois de qualquer mudança, daqui ou de outro aparelho
    function look() {
      const old = was;
      was = new Map(s.scene().items.filter((it) => it.k === 'token').map((it) => [it.id, it]));
      const [skip, here] = [quiet, hands];
      quiet = false;
      hands = new Set();
      if (!old || skip) return;
      const areas = list(true).filter((it) => ['enter', 'leave'].includes(whenOf(it)) && (s.gm || (['text', 'pass'].includes(it.t) && seenOf(it) === 'all')));
      if (!areas.length && !(s.gm && list().some((it) => seenOf(it) === 'entered'))) return;
      was.forEach((b, id) => {
        const a = old.get(id);
        if (!a || (String(spot(a)) === String(spot(b)) && a.f === b.f && a.up === b.up) || (!s.gm && !links.mine(b))) return;
        const path = crossed(a, b);
        const enters = (area) => level(area) === level(b) && meets(area, b) && !within(area, a) && (holds(area, b) || path.some(([x, y]) => cellsOf(area).has(x, y)));
        areas.forEach((area) => {
          if (!counts(area, b)) return;
          if (whenOf(area) === 'enter' ? enters(area) : within(area, a) && !within(area, b)) fire(area, b, here.has(id));
        });
        if (s.gm && b.char) remember(list().filter((area) => seenOf(area) === 'entered' && !(area.saw || []).includes(b.char) && enters(area)), b.char);
      });
    }
    // Quem já entrou passa a ver a área
    const remember = (areas, id) => { if (areas.length) s.change(areas, (it) => ({ saw: (it.saw || []).concat(id) }), true); };

    const roll = (text) => M.rollDice(text);
    function fire(area, token, here) { // here: foi este aparelho que moveu o token
      if (area.once && (area.told || []).includes(keyOf(token))) return;
      if (area.once && s.gm) s.change([area], (it) => ({ told: (it.told || []).concat(keyOf(token)) }), true);
      ({ hazard, alarm, pass, text, reveal })[area.t](area, token, here);
    }
    function hazard(area, token) {
      const hit = area.hit && roll(area.hit);
      const turns = area.turns ? ' por ' + ctx.plural(area.turns, 'rodada', 'rodadas') : '';
      const says = [hit && area.hit + (area.dmg ? ' de ' + area.dmg.toLowerCase() : ' de dano') + ' (deu ' + hit.total + ')', area.tag && area.tag + turns].filter(Boolean);
      const apply = () => harm(token.id, hit ? hit.total : 0, area.dmg, area.tag, area.turns);
      tell(area, [h('strong', '', nameOf(token)), ' está em ' + wordOf(area) + (says.length ? ': ' + says.join(' e ') + '.' : '.')], says.length ? [primary('Aplicar', apply)] : [], token);
    }
    // Dano e condição num token: na ficha dele ou, sem ficha, na primeira barra
    function harm(id, n, type, tag, turns) {
      const now = s.scene().items.find((it) => it.id === id);
      if (!now) return;
      const rec = links.who(now) || {};
      if (n && rec.layers) links.hurt(now, n, type || '');
      else if (n && (now.bars || []).length) s.change([now], (it) => ({ bars: it.bars.map((b, i) => (i ? b : Object.assign({}, b, { now: Math.max(0, b.now - n) }))) }));
      if (tag) links.setTags(now, (rec.tags || now.tags || []).filter((t) => t.n !== tag).concat(Object.assign({ n: tag }, turns && { r: turns })));
    }
    function alarm(area, token) {
      tell(area, [h('strong', '', nameOf(token)), ' disparou ' + (area.name || 'o alarme') + '.'], [], token);
      if (area.fired || !(area.red || area.lock)) return;
      const { box } = cellsOf(area);
      const doors = area.lock ? s.scene().items.filter((it) => it.k === 'door' && it.f === area.f && ((M.defOf(it) || {}).states || {}).locked && it.state !== 'locked' && it.state !== 'broken' && !M.looksWall(it, false)) : [];
      const lamp = area.red && { k: 'light', id: 'al' + area.id, f: area.f, l: area.l, z: area.z, by: area.by, name: 'Luz do alarme', x: box.x + box.w / 2, y: box.y + box.h / 2, r: Math.max(6, box.w / 2 + 4, box.h / 2 + 4), color: '#ff3b30', power: 1, anim: 'pulso' };
      s.commit([s.itemOp(area, { fired: true, shut: doors.map((it) => it.id) })].concat(lamp && !s.scene().items.some((it) => it.id === lamp.id) ? s.newOp(lamp) : [], doors.map((it) => s.itemOp(it, { state: 'locked' }))), true);
    }
    // Apaga a luz vermelha e destranca o que ela trancou
    function calm(area) {
      const { items } = s.scene();
      const lamp = items.find((it) => it.id === 'al' + area.id);
      s.commit([s.itemOp(area, { fired: undefined, shut: undefined })].concat(lamp ? s.itemOp(lamp, null) : [], items.filter((it) => (area.shut || []).includes(it.id) && it.state === 'locked').map((it) => s.itemOp(it, { state: 'closed' }))));
    }
    // O nome do lugar para onde uma passagem leva, ou '' se ele não existe mais. from: o andar de onde se sai
    const placeOf = (to, from) => (to.map ? (s.camp && s.camp.mapName(to.map)) || 'outro mapa' : to.f === from ? 'outro ponto deste andar' : s.scene().floors.some((f) => f.id === to.f) ? s.floorName(to.f) : '');
    function pass(area, token, here) {
      const { to } = area;
      if (!s.gm) { if (to && !to.map && placeOf(to)) offer(area.name || TYPES.pass.name, token, to, area); return; } // para outro mapa, só quem mestra leva
      if (!to || !placeOf(to)) { tell(area, [h('strong', '', nameOf(token)), ' entrou em ' + (area.name || 'uma passagem') + ', que ainda não leva a lugar nenhum.'], [], token); return; }
      if (token.char && !links.mine(token) && !to.map && !here) { if (areaHides(area)) s.tell('pass', { to: token.char, token: token.id, name: area.name || TYPES.pass.name, dest: to }); return; } // quem joga responde no aparelho dele
      offer(area.name || TYPES.pass.name, token, to, area);
    }
    // Pergunta se o token vai para o outro lado
    function offer(name, token, to, area) {
      const from = String(spot(token));
      const go = () => {
        const now = s.scene().items.find((it) => it.id === token.id);
        if (!now || String(spot(now)) !== from) throw K.fail(nameOf(token) + ' já saiu de lá.');
        if (to.map) return s.camp.send(now, to.map);
        quiet = true;
        s.safe(now.id);
        s.change([now], { x: to.x, y: to.y, f: to.f });
        s.show(now);
        return null;
      };
      card([h('strong', '', nameOf(token)), ' pode usar ' + name + '. Destino: ' + placeOf(to, token.f) + '.'], [primary('Ir', go)], area && area.id + token.id);
    }
    function text(area, token) {
      if (!s.gm) { if (!told.has(area.id) || !area.once) { told.add(area.id); read(area.name, area.text); } return; }
      if (token.char && area.text && !links.mine(token)) { if (areaHides(area)) s.tell('text', { to: token.char, name: area.name || '', text: area.text }); note([h('strong', '', nameOf(token)), ' leu ' + (area.name || 'o texto') + '.']); return; }
      read(area.name || nameOf(token), area.text);
    }
    function reveal(area, token) {
      note([h('strong', '', nameOf(token)), ' abriu ' + (area.name || 'outra parte do mapa') + '.']);
      if (area.open) s.open(area.open, level(area));
    }

    /* A vez e a rodada. Numa campanha elas vêm do combate; fora dele, do botão Passar uma rodada */
    let last; // { round, id: de quem é a vez }, ou null sem combate. Vazio: este mapa acabou de abrir
    function turn() {
      if (!s.gm || !s.camp) return;
      const t = s.camp.turn();
      const now = t ? { round: t.round, id: (t.list.find((x) => x.now) || {}).id } : null;
      const old = last;
      last = now;
      if (!now || old === undefined || (old && old.round === now.round && old.id === now.id)) return;
      const inside = (id, when) => { const token = s.scene().items.find((it) => s.camp.keyOf(it) === id); if (token) list(true).filter((a) => whenOf(a) === when && within(a, token) && counts(a, token)).forEach((a) => fire(a, token)); };
      if (old && (now.round < old.round || (now.round === old.round && t.list.findIndex((x) => x.id === now.id) < t.list.findIndex((x) => x.id === old.id)))) return; // o mestre voltou um turno
      if (old) inside(old.id, 'end');
      if (old && now.round !== old.round) round(now.round);
      inside(now.id, 'start');
    }
    function round(n) { // n: a rodada do combate; sem ele, uma a mais do que a última
      const { items } = s.scene();
      const tokens = items.filter((it) => it.k === 'token');
      list(true).filter((a) => whenOf(a) === 'round').forEach((a) => tokens.filter((it) => within(a, it) && counts(a, it)).forEach((it) => fire(a, it)));
      const timed = items.filter((it) => it.k === 'area' && it.left && !(n && it.at === n));
      const ops = timed.map((it) => { const left = it.left - (n && it.at && n > it.at ? n - it.at : 1); return s.itemOp(it, left > 0 ? { left, at: n } : null); });
      const over = timed.filter((it, i) => !ops[i].after);
      const doors = items.filter((it) => it.k === 'door' && it.shuts).map((it) => { // a porta que fecha sozinha espera quem está no vão dela
        if (it.state !== 'open') return it.wait ? s.itemOp(it, { wait: undefined }) : null;
        const cells = M.doorCells(it).map(String);
        const wait = (it.wait || it.shuts) - 1;
        return s.itemOp(it, wait > 0 || tokens.some((q) => level(q) === level(it) && cells.includes(String(spot(q)))) ? { wait: Math.max(1, wait) } : { state: 'closed', wait: undefined });
      }).filter(Boolean);
      if (ops.length || doors.length) s.commit(ops.concat(doors), Boolean(n));
      if (over.length) note([over.map((it) => it.name || TYPES[it.t].name).join(', ') + (over.length > 1 ? ' acabaram.' : ' acabou.')]);
      s.fog.turnOver(n);
      s.passed(n);
    }

    /* ---------- 5. AVISOS ----------
       Cartões em cima do mapa: o que pede uma decisão fica até alguém tocar; o resto some sozinho */
    const cards = h('div', 'mp-events');
    s.node.append(cards);
    cards.setAttribute('aria-live', 'polite');
    function card(words, acts, key, cls, gone) { // gone: o que fazer quando ele fecha
      const old = key && Array.from(cards.children).find((el) => el.dataset.key === key);
      if (old) old.remove();
      const el = h('div', 'mp-event' + (cls ? ' ' + cls : ''), h('p', '', ...words));
      const shut = () => { el.remove(); if (gone) gone(); };
      if (key) el.dataset.key = key;
      if (acts.length) { const box = h('div', 'mp-event__acts', ...acts); box.addEventListener('click', shut); el.append(box); }
      el.append(iconButton('close', 'Fechar', shut));
      cards.append(el);
      while (cards.children.length > 5) cards.firstChild.remove();
      return el;
    }
    const note = (words) => { const el = card(words, []); setTimeout(() => el.remove(), 7000); };
    const tell = (area, words, acts, token) => card(words, acts, area.id + (token ? token.id : ''), acts.length ? '' : 'mp-event--calm');
    const read = (name, text) => { if (text) card([name && h('strong', '', name), h('span', 'mp-event__text', text)].filter(Boolean), [], '', 'mp-event--read'); };
    // Um sinal de outro aparelho: o que quem mestra manda a um jogador ou, em 'ask', quem pede para abrir uma porta
    function heard(kind, d) {
      const { items } = s.scene();
      if (s.gm) {
        const door = kind === 'ask' && items.find((it) => it.id === d.door && it.k === 'door' && it.state === 'locked');
        const now = () => s.scene().items.find((it) => it.id === d.door && it.state === 'locked');
        if (door) card([h('strong', '', String(d.name || 'Alguém').slice(0, 80)), ' quer abrir ' + (door.name || 'uma porta') + '. A tranca está fechada.'], [primary('Abrir', () => { if (now()) s.change([now()], { state: 'open' }); }), ghost('Agora não', () => {})], 'ask' + door.id);
        return;
      }
      const token = items.find((it) => it.char && it.char === d.to);
      if (!token || !links.mine(token)) return;
      if (kind === 'text') read(String(d.name || '').slice(0, 80), String(d.text || '').slice(0, 2000));
      if (kind === 'pass' && token.id === d.token && d.dest && s.scene().floors.some((f) => f.id === d.dest.f)) offer(String(d.name).slice(0, 80), token, d.dest);
    }

    /* ---------- 6. PAINEL DE UMA ÁREA ---------- */
    const typeThumb = (t) => {
      const cv = h('canvas', 'mp-thumb');
      cv.width = cv.height = 72;
      const c = cv.getContext('2d');
      c.scale(36, 36);
      paintArea(c, { k: 'area', t, x: 0, y: 0, cells: '0,0,2,2' }, { gm: true });
      return cv;
    };
    const create = (t, cells) => Object.assign({ k: 'area', t, name: TYPES[t].name, rot: 0 }, M.cellsFrom(cells), TYPES[t].new);
    // A condição e o tipo do dano vêm do livro
    const TAGS = ctx.sheets.conditions().filter((n) => !/cobertura|escondido|flanqueado|guarda|no ar/i.test(n));
    function own(it, set) {
      if (it.t === 'rough') return [segmented('Como ele é', Object.entries(ROUGH), it.look || 'rubble', (look) => set({ look }))];
      if (it.t === 'hazard') return [
        row(field('Dano', textInput(it.hit || '', (v) => { if (v && !roll(v)) { s.refresh(); throw K.fail('Não entendi. Escreva como 1d6 ou 2d8+3.'); } set({ hit: v }); }, { max: 20, placeholder: '1d6' })), field('Tipo do dano', select([['', 'Sem tipo']].concat(ctx.sheets.types().map((t) => [t, t])), it.dmg || '', (dmg) => set({ dmg })))),
        row(field('Condição', select([['', 'Nenhuma']].concat(TAGS.map((n) => [n, n])), it.tag || '', (tag) => set({ tag }))), it.tag && field('Por quantas rodadas', numberInput(it.turns || 0, 0, 99, 1, (v) => set({ turns: Math.round(v) || undefined }))))
      ];
      if (it.t === 'alarm') return [
        h('div', 'mp-checks', check('Acende uma luz vermelha', it.red, (red) => set({ red: red || undefined })), check('Tranca as portas deste andar', it.lock, (lock) => set({ lock: lock || undefined }))),
        it.fired && row(danger('Desligar o alarme', () => calm(s.scene().items.find((q) => q.id === it.id))))
      ];
      if (it.t === 'pass') {
        const maps = s.camp && s.camp.otherMaps ? s.camp.otherMaps() : [];
        return [
          h('p', 'block__hint', it.to && placeOf(it.to) ? 'Destino: ' + placeOf(it.to, it.f) + '.' : 'Ainda não leva a lugar nenhum.'),
          row(ghost(it.to ? 'Trocar o destino' : 'Escolher o destino', () => s.markPart('Toque no lugar de chegada. Você pode trocar de andar antes.', (b) => { set({ to: { f: s.floorId(), x: b.x + Math.floor((b.w - 1) / 2) + 0.5, y: b.y + Math.floor((b.h - 1) / 2) + 0.5 } }); s.show(it); }))),
          maps.length > 0 && field('Ou outro mapa da campanha', select([['', 'Escolher']].concat(maps), (it.to || {}).map || '', (map) => { if (map) set({ to: { map } }); }), 'Só quem mestra leva para outro mapa: você recebe o aviso e confirma.')
        ];
      }
      if (it.t === 'text') return [field('Texto', textInput(it.text || '', (text) => set({ text }), { long: true, max: 1500 }), 'Aparece na tela de quem entra.')];
      if (it.t === 'reveal') return [row(ghost(it.open ? 'Trocar a parte que ele abre' : 'Escolher a parte que ele abre', () => s.markPart('Arraste em volta da parte que ele vai abrir, neste mesmo andar.', (b) => { set({ open: [b.x, b.y, b.w, b.h].join(',') }); s.show(it); }))), !it.open && h('p', 'field__hint', 'Sem isso, ele não abre nada.')];
      return [];
    }
    // Os times que têm token no mapa, como opções: [valor, nome]
    const teams = () => Array.from(new Map(s.scene().items.filter((q) => q.k === 'token').map((q) => links.who(q)).filter((rec) => rec && rec.color && /^Time /.test(rec.says || '')).map((rec) => ['team:' + rec.color, rec.says])));
    // Quase sempre uma área vale para o andar todo: a altura fica fechada até alguém mudar
    function heightForm(it, set) {
      const el = h('details', 'mp-insidebox', h('summary', '', 'Altura'), ...K.spanForm(it, set, 'O andar todo'));
      el.open = it.low !== undefined || it.high !== undefined;
      return el;
    }
    function form(it, o) { // o: { change }
      const set = (patch) => o.change(patch);
      const type = TYPES[it.t];
      const tokens = s.scene().items.filter((q) => q.k === 'token');
      return [
        field('Nome', textInput(it.name, (v) => set({ name: v || type.name }))),
        h('p', 'field__hint', ...K.search.ruled(type.says)),
        ...own(it, set),
        type.acts && field('Quando dispara', select(Object.entries(WHEN), whenOf(it), (when) => set({ when }))),
        type.acts && field('Vale para', select(Object.entries(WHO).concat(teams()), it.who || 'all', (who) => set({ who }))),
        type.acts && check('Só uma vez para cada um', it.once, (once) => set({ once: once || undefined, told: undefined })),
        field('Duração em rodadas', numberInput(it.left || 0, 0, 99, 1, (v) => set({ rounds: Math.round(v) || undefined, left: Math.round(v) || undefined, at: undefined })), 'Zero é sem fim.'),
        it.t !== 'dark' && it.t !== 'rough' && heightForm(it, set),
        it.t !== 'smoke' && it.t !== 'dark' && segmented('Quem vê a área', [['gm', 'Só você'], ['all', 'Todos'], ['entered', 'Quem já entrou']], seenOf(it), (seen) => set({ seen, saw: undefined })),
        tokens.length > 0 && field('Anda com', select([['', 'Ninguém']].concat(tokens.map((q) => [q.id, nameOf(q)])), it.on || '', (id) => set({ on: id || undefined, ride: undefined }))),
        check('Funcionando', !it.off, (v) => set({ off: v ? undefined : true }))
      ].filter(Boolean);
    }

    // A plaquinha de um lugar tocado: [nome da área que está nele, [o que ela faz]], ou null. who: por quem se olha, ou '' para quem mestra
    function factOf(it, who) {
      if (it.t === 'hazard') return [it.hit && it.hit + (it.dmg ? ' de ' + it.dmg.toLowerCase() : ' de dano'), it.tag].filter(Boolean).join(' e ');
      if (it.t === 'pass') return it.to && placeOf(it.to) ? 'Destino: ' + placeOf(it.to, it.f) + '.' : '';
      if (it.t === 'text') return it.text || '';
      return who && TYPES[it.t].acts ? '' : TYPES[it.t].says;
    }
    function at(x, y, order, who) {
      const it = all().reverse().find((a) => level(a) === order && cellsOf(a).has(x, y) && (!who || s.fog.sees(a, who)) && factOf(a, who));
      return it ? [it.name || TYPES[it.t].name, [factOf(it, who)]] : null;
    }
    // As marcas das áreas à vista. now: a área como está agora, ou null se ela não é desta altura
    const draw = (c, px, now, selected) => all().map(now).filter(Boolean).forEach((it) => paintMark(c, px, it, selected.has(it.id)));
    const all = () => s.scene().items.filter((it) => it.k === 'area' && TYPES[it.t]);

    return { look, turn, round, heard, form, teams, create, calm, at, outline, draw, wordOf, typeThumb, card, note, harm, hush() { quiet = true; }, moved(ids) { hands = new Set(ids); }, list: all, destroy() { cards.remove(); } };
  }

  Object.assign(K, { createAreas, areaHides, areaSeen, isMark, ride, tie, AREAS: TYPES });
})();
