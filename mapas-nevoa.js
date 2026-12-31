/* =====================================================================
   VORTEX | mapas-nevoa.js
   A névoa: o que cada pessoa vê agora, o que só lembra e o que nunca viu. Cada aparelho faz a própria conta, com as regras
   de mapas-visao.js, e só o que foi explorado vai para o banco. O painel de quem mestra está em mapas-visibilidade.js.

   Os ajustes do mapa ficam em scene.fog; PLAIN diz o que vale quando falta um. Sem scene.fog a névoa está desligada.
   Quem olha (v) é { key, ids: as fichas da pessoa } ou { key, group: o grupo todo } ou { key, all: vê o mapa inteiro }.
   O que se sabe de uma casa é 0 (nunca vista), 1 (lembrada) ou 2 (à vista), sempre na altura do chão que está ali: quem olha
   de cima por uma abertura vê, e passa a lembrar, a casa do andar de baixo.
   De um token se vê nada, um vulto (V.HAZY, na pouca luz) ou tudo (V.CLEAR).
   Índice: 1 Ajustes · 2 O véu · 3 Memória · 4 Quem enxerga · 5 O que se sabe de cada casa · 6 Gravar o que foi visto
           7 Tetos · 8 Última posição · 9 Andar na névoa · 10 Para a tela
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const B = window.VORTEX_MAPAS_BANCO;
  const V = window.VORTEX_MAPAS_VISAO;
  const A = window.VORTEX_MAPAS_ALTURA;
  const ART = window.VORTEX_MAPAS_ARTE;
  const K = window.VORTEX_MAPAS.kit;

  /* ---------- 1. AJUSTES ----------
     mode: 'off' | 'manual' | 'tokens' | 'explore' · memory (quem lembra): 'none' | 'each' | 'group' · absent e guest (o que vê quem
     não tem token em cena e quem só assiste): 'none' | 'group' | 'all' · live (a vista muda): false, ao soltar o token; true, durante o
     arrasto; 'known', o híbrido, que acompanha o arrasto só pelo que já se conhecia · warn: o pincel avisa quem vai aparecer · color, back
     e image: a cor, a textura e a imagem do que nunca foi visto · tint e keep: a cor e a força do que é lembrado · edge: 'dots' |
     'straight' · veil: a névoa na tela do mestre, em % · ghosts: marca da última posição · age: em quantas rodadas a memória some (0
     nunca) · fade: segundos para a luz geral mudar · walls: false deixa quem joga atravessar parede · cut: os circuitos de luz desligados ·
     clear: quanta luz é preciso para ver alguém com nitidez, em % · sky: 'roof' (o dia não entra embaixo de um teto) | 'all' · test: o
     radar pede teste · stay: até quando um sinal fica, 'turn' (o próximo turno de quem achou), um número de rodadas ou 'gm' (quem mestra
     apaga) · noise: a que distância se ouve um disparo, em metros */
  const PLAIN = { mode: 'off', memory: 'group', absent: 'group', guest: 'group', live: false, warn: true, color: '#080b12', back: 'lines', image: '', tint: '#8a8f98', keep: 35, edge: 'dots', veil: 45, ghosts: true, age: 0, fade: 3, walls: true, cut: [], clear: 25, sky: 'roof', test: true, stay: 'turn', noise: 30 };
  const fogOf = (scene) => (scene.fog ? Object.assign({}, PLAIN, scene.fog) : PLAIN);
  const GROUP = 'grupo'; // quem enxerga pelos aliados que não são ficha de ninguém
  const BLIND = ['Cego', 'Inconsciente'];

  /* ---------- 2. O VÉU ----------
     Cobre a cena em blocos de 32 × 32 casas. A borda entra pontilhada na casa vizinha que se conhece melhor, para não haver degrau
     e para nada do que está escondido aparecer por ela. */
  const TILE = 32;
  const SIDE = ART.SIDE; // pixels de arte por casa
  const HALF = SIDE / 2;
  const WIDE = TILE * SIDE; // pixels de arte por bloco
  const ROUND = TILE + 2;
  // Os pontos em que a névoa entra num quarto de casa, contando do canto dele, conforme quais das três vizinhas dele têm névoa: 1 a do lado, 2 a de cima ou de baixo, 4 a da quina
  const bites = Array.from({ length: 4 }, (_, q) => Array.from({ length: 8 }, (__, n) => {
    const out = [];
    for (let y = 0; y < HALF; y++) for (let x = 0; x < HALF; x++) {
      const u = (q % 2 ? x + 0.5 : HALF - x - 0.5) / SIDE; // do meio da casa até a borda: de 0 a 0,5
      const w = (q > 1 ? y + 0.5 : HALF - y - 0.5) / SIDE;
      const v = u * (1 - w) * (n & 1) + (1 - u) * w * ((n >> 1) & 1) + u * w * (n >> 2);
      if ((v - 0.18) / 0.32 > (M.BAYER[(y % 4) * 4 + (x % 4)] + 0.5) / 16) out.push(y * WIDE + x);
    }
    return out;
  }));
  const ink = (hex, alpha, more) => { const [r, g, b] = [1, 3, 5].map((i) => Math.min(255, parseInt(hex.slice(i, i + 2), 16) + (more || 0))); return ((Math.round(alpha * 255) << 24) | (b << 16) | (g << 8) | r) >>> 0; };
  function createVeil(getImage) {
    const tiles = new Map(); // "x,y" do bloco: { state, key, cv, gray }
    const plain = new Map(); // blocos de um estado só: servem para todos os iguais
    const around = new Uint8Array(ROUND * ROUND); // o bloco da vez e uma casa em volta dele
    const img = new ImageData(WIDE, WIDE); // um só para todos os blocos
    const px = new Uint32Array(img.data.buffer);
    let sheet = null; // a cor do desconhecido num bloco: { look, px }
    let turn = 0;
    // o: { box, state, gm, set: ajustes }. Devolve { look: o que muda o desenho, old: a cor do lembrado, sheet: o desconhecido, ponto a ponto }
    function paletteOf(o) {
      const { look, old, far } = colorsOf(o);
      if (!sheet || sheet.look !== look) { sheet = { look, px: new Uint32Array(WIDE * WIDE) }; for (let i = 0; i < sheet.px.length; i++) sheet.px[i] = far(i % WIDE, Math.floor(i / WIDE)); }
      return { look, old, sheet: sheet.px };
    }
    function colorsOf({ gm, set }) {
      if (gm) {
        const a = set.veil / 100;
        const [dark, line, old] = [ink('#150b26', a), ink('#7a4bd0', Math.min(1, a * 1.15)), ink('#0a0d14', a * 0.62)];
        return { look: 'gm' + a, old, far: (x, y) => ((x + y) % 8 < 2 ? line : dark) };
      }
      const [base, line] = [ink(set.color, 1), ink(set.color, 1, 11)];
      const far = set.back === 'lines' ? (x, y) => ((x + y) % 8 === 0 ? line : base) : set.back === 'stars' ? (x, y) => (ART.hash(x, y, 77) > 0.9965 ? ink('#c9d6ee', 1) : base) : () => base;
      return { look: [set.color, set.back, set.image, set.tint, set.keep].join(), old: ink(set.tint.replace(/[\da-f]{2}/gi, (v) => Math.round(parseInt(v, 16) * 0.16).toString(16).padStart(2, '0')), 1 - set.keep / 100), far };
    }
    // Um bloco, com as casas dele em around. Só a borda pede conta ponto a ponto: o miolo de cada casa é copiado inteiro
    function render(cv, bx, by, o, { sheet, old }) {
      cv.width = cv.height = WIDE;
      const c = cv.getContext('2d');
      const soft = o.set.edge !== 'straight';
      let gray = false;
      px.fill(0);
      for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
        const i = (y + 1) * ROUND + x + 1;
        const own = around[i];
        const from = (y * WIDE + x) * SIDE;
        if (own === 1) gray = true;
        if (own < 2) for (let p = from, end = from + SIDE * WIDE; p < end; p += WIDE) if (own) px.fill(old, p, p + SIDE); else px.set(sheet.subarray(p, p + SIDE), p);
        if (!own || !soft) continue;
        for (let q = 0; q < 4; q++) {
          const [sx, sy] = [q % 2 ? 1 : -1, q > 1 ? ROUND : -ROUND];
          const corner = from + (q % 2 ? HALF : 0) + (q > 1 ? HALF * WIDE : 0);
          for (let lv = own - 1; lv >= 0; lv--) { // o desconhecido entra por cima do lembrado
            const bite = bites[q][(around[i + sx] <= lv ? 1 : 0) + (around[i + sy] <= lv ? 2 : 0) + (around[i + sx + sy] <= lv ? 4 : 0)];
            if (lv && bite.length) gray = true;
            for (const p of bite) px[corner + p] = lv ? old : sheet[corner + p];
          }
        }
      }
      c.putImageData(img, 0, 0);
      const picture = !o.gm && o.set.back === 'image' && getImage(o.set.image);
      if (picture) paper(c, picture, bx, by, o);
      return gray;
    }
    // A imagem escolhida no lugar da cor do desconhecido, esticada no mapa todo
    function paper(c, picture, bx, by, { box }) {
      const mask = ART.canvas(WIDE, WIDE);
      const m = mask.getContext('2d');
      for (let i = 0; i < px.length; i++) px[i] = px[i] >>> 24 === 255 ? 0xff000000 : 0;
      m.putImageData(img, 0, 0);
      m.globalCompositeOperation = 'source-in';
      const zoom = Math.max(box.w / picture.width, box.h / picture.height) * SIDE;
      m.drawImage(picture, (box.x - bx * TILE) * SIDE - (picture.width * zoom - box.w * SIDE) / 2, (box.y - by * TILE) * SIDE - (picture.height * zoom - box.h * SIDE) / 2, picture.width * zoom, picture.height * zoom);
      c.drawImage(mask, 0, 0);
    }
    return function paint(c, o, area, side, place) {
      const { box, state } = o;
      const colors = paletteOf(o);
      const image = !o.gm && o.set.back === 'image' ? Boolean(getImage(o.set.image)) : false;
      const look = [colors.look, o.set.edge, image].join();
      const blank = o.gm ? 2 : 0;
      const at = (x, y) => { const i = V.spotIn(box, x, y); return i < 0 ? blank : state[i]; };
      turn++;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalAlpha = 1;
      c.imageSmoothingEnabled = side < SIDE;
      for (let by = Math.floor(area.y0 / TILE); by * TILE < area.y1; by++) for (let bx = Math.floor(area.x0 / TILE); bx * TILE < area.x1; bx++) {
        const id = bx + ',' + by;
        const old = tiles.get(id);
        let t = old;
        if (!old || old.state !== state || old.look !== look) {
          let key = 5381;
          for (let i = 0; i < around.length; i++) { around[i] = at(bx * TILE - 1 + (i % ROUND), by * TILE - 1 + Math.floor(i / ROUND)); key = (key * 33 + around[i]) | 0; }
          const same = around.every((v) => v === around[0]) ? around[0] : -1;
          if (!old || old.key !== key || old.look !== look) {
            if (same === 2) t = { cv: null };
            else if (same >= 0 && !(image && !same)) { // um estado só: a textura se repete de bloco em bloco
              if (!plain.has(look + same)) { if (plain.size > 8) plain.clear(); const cv = ART.canvas(1, 1); plain.set(look + same, { cv, gray: render(cv, 0, 0, o, colors) }); }
              t = Object.assign({}, plain.get(look + same));
            } else { const cv = old && old.own ? old.cv : ART.canvas(1, 1); t = { cv, own: true, gray: render(cv, bx, by, o, colors) }; }
          }
          tiles.set(id, Object.assign(t, { key, look, state }));
        }
        t.used = turn;
        if (!t.cv) continue;
        const [a, b] = place(bx * TILE, by * TILE);
        const [d, e] = place((bx + 1) * TILE, (by + 1) * TILE);
        if (t.gray && !o.gm) { c.globalCompositeOperation = 'color'; c.drawImage(t.cv, a, b, d - a, e - b); c.globalCompositeOperation = 'source-over'; } // o lembrado perde a cor antes de escurecer
        c.drawImage(t.cv, a, b, d - a, e - b);
      }
      if (tiles.size > 120) tiles.forEach((t, id) => { if (t.used < turn - 1) tiles.delete(id); });
    };
  }

  /* ---------- 3. MEMÓRIA ----------
     O que cada um já explorou: um documento por pessoa e por altura, { by, cells, fresh }, contando do canto da mesa. fresh é o que
     foi visto desde a última virada, quando a memória envelhece. Num mapa do perfil fica só neste aparelho, enquanto ele está aberto.
     live: { fog: { watch(ouvir), change(id, fn), batch(gravações) }, at() }, de mapas-mesa.js, ou null */
  const DOC = 90000; // caracteres que as regras do banco aceitam
  function createMemory(live, changed) {
    const docs = new Map();
    const late = new Map(); // id: o que foi visto aqui e ainda não chegou de volta do banco, [{ text, done }, ...]
    let ready = !live;
    let stop = null;
    let line = Promise.resolve(); // as gravações vão uma de cada vez: apagar nunca passa na frente do que ainda estava sendo guardado
    const inLine = (job) => { const p = line.then(job); line = p.catch(() => {}); return p; };
    const settle = (over) => late.forEach((list, id) => { const left = list.filter((q) => !over(q, id)); if (left.length) late.set(id, left); else late.delete(id); });
    const m = {
      n: 0, docs, late,
      ready: () => ready,
      at: () => (live ? live.at() : [0, 0]),
      listen() {
        if (stop || !live) return;
        stop = live.fog.watch((list) => { docs.clear(); list.forEach((d) => docs.set(d.id, d)); settle((q) => q.done); ready = true; m.n++; changed(); });
      },
      quiet() { if (!stop) return; stop(); stop = null; ready = false; docs.clear(); },
      // Soma casas ao que alguém conhece. aging: a memória deste mapa envelhece
      async add(id, by, text, aging) {
        const next = (doc) => {
          const cells = V.joinText((doc && doc.cells) || '', text);
          const fresh = aging ? V.joinText((doc && doc.fresh) || '', text) : undefined;
          if (cells.length > DOC || (fresh || '').length > DOC || (doc && doc.cells === cells && (!aging || doc.fresh === fresh))) return null;
          return { data: Object.assign({ by, cells }, aging && { fresh }), merge: true };
        };
        m.n++;
        if (!live) { const got = next(docs.get(id)); if (got) docs.set(id, Object.assign({ id }, docs.get(id), got.data)); return; }
        const mine = { text };
        late.set(id, (late.get(id) || []).concat(mine));
        try { await inLine(() => live.fog.change(id, next)); mine.done = true; } finally {
          settle((q) => q === mine && !(q.done && V.cutText(q.text, (docs.get(id) || { cells: '' }).cells))); // gravado, espera o banco avisar, para as casas não piscarem
          m.n++;
          changed();
        }
      },
      // Tira casas do que estes documentos guardam, do jeito que eles estiverem na hora
      async cut(ids, text) {
        const next = (doc) => {
          const cells = doc && V.cutText(doc.cells, text);
          return !doc || cells === doc.cells ? null : { data: Object.assign({ cells }, doc.fresh !== undefined && { fresh: V.cutText(doc.fresh, text) }), merge: true };
        };
        ids.forEach((id) => {
          const got = next(docs.get(id));
          if (got) docs.set(id, Object.assign({}, docs.get(id), got.data));
          (late.get(id) || []).forEach((q) => { q.text = V.cutText(q.text, text); });
        });
        m.n++;
        changed();
        if (live) await inLine(() => Promise.all(ids.map((id) => live.fog.change(id, next))));
      },
      // Uma virada da memória que envelhece: fica o que foi visto desde a anterior. Dois aparelhos na mesma rodada contam como um
      async turn(round) {
        const next = (doc) => (!doc || (round && doc.turn === round) ? null : { data: { by: doc.by, cells: doc.fresh || '', fresh: '', turn: round || 0 } });
        if (live) { await inLine(() => Promise.all(Array.from(docs.keys()).map((id) => live.fog.change(id, next)))); return; }
        docs.forEach((d, id) => { const got = next(d); if (got) docs.set(id, Object.assign({ id }, got.data)); });
        m.n++;
        changed();
      },
      // Troca documentos inteiros de uma vez: [{ id, data }], com data null para esquecer
      async put(list) {
        list.forEach(({ id, data }) => { if (data) docs.set(id, Object.assign({ id }, data)); else docs.delete(id); });
        m.n++;
        changed();
        if (live && list.length) await inLine(() => live.fog.batch(list));
      }
    };
    return m;
  }

  /* s: { gm, me, live, links, getImage, scene(), changed(): redesenhar, guest(): a pessoa só assiste, sem personagem nenhum } */
  function createFog(s) {
    const { links } = s;
    const memory = createMemory(s.live, () => s.changed());
    const veils = new Map(); // um véu para cada tela: a de quem mestra, a de quem joga e a do Lado a lado
    const veilOf = (name) => { if (!veils.has(name)) veils.set(name, createVeil(s.getImage)); return veils.get(name); };
    const setNow = () => fogOf(s.scene());

    /* ---------- 4. QUEM ENXERGA ---------- */
    /* Tudo o que vale para a conta de agora. Muda alguma parte, e ela recomeça. São duas: still, com cada um no seu lugar, e aloft, com os tokens
       de um arrasto que a vista acompanha */
    const sums = { still: { key: [] }, aloft: { key: [] } };
    let made = 0; // quantas contas já foram feitas, que é o número da última
    let touched = 0; // sobe quando uma ficha ou a campanha muda
    let lifted = null; // tokens fora do lugar, quando a vista acompanha o arrasto
    const flying = () => Boolean(lifted && lifted.size);
    function fresh() {
      const sc = s.scene();
      const which = flying() ? 'aloft' : 'still';
      const key = [sc.items, sc.floors, sc.groups, sc.blocks, sc.layers, sc.fog, sc.dark, memory.n, touched, flying() ? Array.from(lifted.values(), (it) => it.x + ',' + it.y + ',' + it.rot).join() : ''];
      if (key.some((v, i) => v !== sums[which].key[i])) {
        const e = M.extentOf(sc);
        const [x, y] = [Math.floor(e.x / 8) * 8, Math.floor(e.y / 8) * 8]; // de oito em oito, para não recomeçar a cada casa pintada na beira
        const [X, Y] = [Math.ceil((e.x + e.w) / 8) * 8, Math.ceil((e.y + e.h) / 8) * 8];
        const hidden = new Set(sc.layers.filter((l) => l.hidden).map((l) => l.id));
        const now = { key, n: ++made, scene: sc, set: fogOf(sc), box: { x, y, w: X - x, h: Y - y }, secret: (it) => it.hidden || hidden.has(it.l), states: new Map(), masks: new Map(), sight: new Map(), viewers: new Map(), looks: new Map(), lids: new Map(), feet: new Map(), levels: null };
        now.items = flying() ? K.ride(sc.items.map((it) => lifted.get(it.id) || it)) : sc.items;
        sums[which] = now;
      }
      return sums[which];
    }
    function settled(fn) { const was = lifted; lifted = null; try { return fn(); } finally { lifted = was; } } // uma conta com cada um no seu lugar, mesmo no meio do arrasto
    const halfway = () => flying() && setNow().live === 'known'; // no híbrido, o arrasto não mostra nada que já não se conhecesse
    // Os itens de cada altura, já separados pelo que interessa aqui
    function levelsNow() {
      const q = fresh();
      if (q.levels) return q.levels;
      const order = new Map(q.scene.floors.map((f) => [f.id, f.order]));
      const levels = new Map();
      const at = (o) => { if (!levels.has(o)) levels.set(o, { order: o, bars: [], lights: [], marks: [], eyes: [], covers: [], floors: M.stackOf(q.scene, o).filter((f) => f.order === o) }); return levels.get(o); };
      q.scene.floors.forEach((f) => at(f.order));
      q.items.forEach((it) => {
        const o = order.get(it.f);
        if (o === undefined || (it.k === 'area' && it.off)) return;
        const l = levels.get(o);
        if (it.k === 'area' && MARKS.includes(it.t)) { l.marks.push(it); return; }
        if (it.k === 'door') { l.bars.push(it); return; } // porta escondida é parede para quem joga
        if (q.secret(it) && !hero(it)) return;
        const d = M.defOf(it);
        if (it.k === 'wall' || (it.k === 'area' ? ['wall', 'smoke', 'dark'].includes(it.t) : it.k === 'obj' && A.isTall(it))) l.bars.push(it);
        if (it.k === 'light' || (d && d.light)) l.lights.push(it);
        if (it.k === 'token' || it.eye) l.eyes.push(it);
        if (it.k === 'obj' && A.coverOf(it)) l.covers.push(it);
      });
      q.levels = levels;
      return levels;
    }
    const orderOf = (it) => { const f = s.scene().floors.find((q) => q.id === it.f); return f ? f.order : 0; };
    const cellIn = (it) => V.spotIn(fresh().box, Math.floor(it.x), Math.floor(it.y));
    const feetOf = (it) => { const { feet, scene } = fresh(); if (!feet.has(it)) feet.set(it, A.feetOf(scene, it).feet); return feet.get(it); }; // em metros, a contar do Térreo
    // O token da ficha de um jogador: escondido, ele some para os outros, mas o dono continua vendo por ele
    const hero = (it) => it.k === 'token' && Boolean(it.char) && !(s.gm && links.mine(it));
    /* O olho de uma peça, ou null se ela não enxerga. it.eye: { on, near: casas no escuro, span: ângulo em graus, dir: para onde olha, quando
       não é para onde o boneco está virado, share: 'own' | 'team' | 'all', to: quem vê pelos olhos dela, [id da ficha, ...] ou ['grupo'], state: false ignora as condições } */
    const sighted = (it) => { const e = it.eye || {}; return e.on === undefined ? it.k === 'token' && (Boolean(it.char) || (it.cat === 'Aliado' && !it.foe)) : e.on; };
    const headingOf = (it) => (it.eye && it.eye.dir !== undefined ? it.eye.dir : it.rot || 0);
    function blinded(it) {
      const who = it.k === 'token' && (!it.eye || it.eye.state !== false) ? links.who(it) : null;
      return Boolean(who && (who.down || (who.tags || []).some((t) => BLIND.includes(t.n))));
    }
    function eyeOf(it) {
      if (!sighted(it) || blinded(it)) return null;
      const { near, span } = it.eye || {};
      const open = span && span < 360 ? (span * Math.PI) / 180 : 0;
      const { scene } = fresh();
      const z = (it.k === 'token' ? feetOf(it) : A.groundAt(scene, A.floorOf(scene, it.f), it.x, it.y)) - landAt(orderOf(it)).base;
      return { x: it.x, y: it.y, z, size: it.k === 'token' ? it.size || 1 : 1, near: near === undefined ? 1 : near, span: open, turn: open ? ((headingOf(it) + 90) * Math.PI) / 180 : 0 };
    }
    const teamOf = (it) => (links.who(it) || {}).color || it.color;
    // Quem recebe o que uma peça enxerga: ids de fichas e, para todos, 'grupo'
    function given(it) {
      if (!sighted(it)) return [];
      const { share, to } = it.eye || {};
      const own = it.char ? [it.char] : to && to.length ? to : it.k === 'token' && it.cat === 'Aliado' ? [GROUP] : [];
      if (share === 'all') return own.concat(GROUP);
      if (share !== 'team') return own;
      const team = teamOf(it);
      return own.concat(allEyes().filter((q) => q.char && teamOf(q) === team).map((q) => q.char));
    }
    const allEyes = () => Array.from(levelsNow().values()).flatMap((l) => l.eyes);
    const forWhom = (v, it) => { const list = given(it); return v.group ? list.length > 0 : list.some((id) => id === GROUP || v.ids.includes(id)); };

    const TEAM = { key: 'group', group: true, ids: [] };
    const byRule = (rule) => (rule === 'all' ? { key: 'all', all: true, ids: [] } : rule === 'none' ? { key: 'none', ids: [] } : TEAM);
    // who: 'me' | 'group' | 'guest' | id de uma ficha
    function viewer(who) {
      const q = fresh();
      if (q.viewers.has(who)) return q.viewers.get(who);
      const here = who === 'group' || who === 'guest' ? [] : allEyes().filter((it) => it.char && (who === 'me' ? links.mine(it) : it.char === who)).map((it) => it.char);
      const v = who === 'group' ? TEAM : here.length ? { key: here.slice().sort().join(), ids: here } : byRule(who === 'guest' || (who === 'me' && s.guest()) ? q.set.guest : q.set.absent);
      q.viewers.set(who, v);
      return v;
    }
    // As fichas que têm token no mapa: [{ id, name, it }]
    const seers = () => { const seen = new Set(); return allEyes().filter((it) => it.char && !seen.has(it.char) && seen.add(it.char)).map((it) => ({ id: it.char, name: (links.who(it) || {}).name || it.name, it })); };

    /* ---------- 5. O QUE SE SABE DE CADA CASA ----------
       Cada altura guarda o que já foi contado nela enquanto as partes de que a conta depende são as mesmas */
    const sameList = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
    const [lands, fields, slabs, tops, scopes] = Array.from({ length: 5 }, () => new Map());
    function keep(store, order, parts, make) {
      const { box } = fresh();
      const old = store.get(order);
      if (!old || !sameList(old.parts, parts) || !K.same(old.box, box)) store.set(order, { parts, box, got: make(box) });
      return store.get(order).got;
    }
    const tags = new WeakMap(); // um número para cada peça, para pôr numa chave
    let tagged = 0;
    const tagOf = (it) => { if (!tags.has(it)) tags.set(it, ++tagged); return tags.get(it); };
    // As alturas do chão de um nível do mapa: veja A.landOf
    function landAt(order) {
      const { scene } = fresh();
      const parts = levelsNow().get(order).floors.flatMap((f) => [f.rows, A.baseOf(scene, f), A.tallness(f), (M.groupOf(scene, f) || {}).area].concat(A.risesOf(scene, f.id)));
      return keep(lands, order, parts, (box) => A.landOf(scene, order, box));
    }
    // { parts: as linhas de cada andar dele, rows: todas juntas, bars, f: o campo, lit: a luz de cada casa }
    function fieldAt(order) {
      const q = fresh();
      const l = levelsNow().get(order);
      const parts = l.floors.map((f) => f.rows);
      const land = landAt(order);
      let got = fields.get(order);
      if (!got || got.turn !== q.n) {
        if (!got || got.land !== land || !sameList(got.parts, parts) || !sameList(got.bars, l.bars) || !K.same(got.box, q.box)) {
          const rows = parts.length > 1 ? M.overlay(parts) : parts[0] || [];
          got = { parts, rows, bars: l.bars, land, box: q.box, f: V.fieldOf(rows, l.bars, q.box, land), key: null, lit: null };
          fields.set(order, got);
        }
        const rig = M.rigOf(q.scene);
        const [ambient, clear] = [q.scene.dark < 0.999 ? 1 - q.scene.dark : 0, q.set.clear / 100];
        const { gloom } = got.f;
        const dimmed = (p) => gloom && gloom[V.spotIn(q.box, Math.floor(p.x), Math.floor(p.y))] === 1; // luz dentro de uma área de escuridão não acende
        const lamps = M.lampsOf(l.lights, rig).filter((p) => p.gloom || !dimmed(p)).concat(M.carried(rig, l.floors.map((f) => f.id), undefined, lifted).filter((p) => !q.secret(p.by) || hero(p.by)));
        const key = [ambient, clear].concat(A.shadesOf(q.scene, order).map(tagOf)).concat(lamps.map((p) => [p.x, p.y, p.r, p.p, p.core, p.span, p.span ? p.turn : '', p.anim, p.gloom].join())).join('|');
        if (got.key !== key) {
          // a luz que gira conta como acesa em volta toda, e o holofote, no que ele varre: ninguém some e aparece com a animação
          const steady = lamps.map((p) => ({ x: p.x, y: p.y, r: p.r, p: p.p, core: p.core, dark: p.gloom, turn: p.turn, span: p.anim === 'giro' ? 0 : p.span && p.anim === 'holofote' ? p.span + Math.PI / 2 : p.span }));
          Object.assign(got, { key, lit: V.lightOf(got.f, { ambient, clear, shade: A.shadeOf(q.scene, order, q.box) }, steady) });
        }
        got.turn = q.n;
      }
      return got;
    }
    const [SOLID, PANE] = [1, 2];
    // O que cada casa de uma altura tem: 0 nada, SOLID chão que tapa o andar de baixo ou PANE uma abertura. null onde o chão nunca falta: no Térreo e num subsolo sem aberturas
    function slabAt(order) {
      const { scene } = fresh();
      const { floors } = levelsNow().get(order);
      const opens = A.opensOf(scene);
      const holes = floors.map((f) => opens.get(f.id)).filter(Boolean);
      if (order <= 0 && !holes.length) return null;
      return keep(slabs, order, floors.flatMap((f) => [f.rows, f.bg, String(f.bgAt), (M.groupOf(scene, f) || {}).area]).concat(holes), (box) => {
        const { x: x0, y: y0, w, h } = box;
        const set = V.emptySet(box);
        const put = (a, b, c, d, has) => { for (let y = Math.max(b, y0); y < Math.min(d, y0 + h); y++) for (let x = Math.max(a, x0); x < Math.min(c, x0 + w); x++) if (has(x, y)) set[(y - y0) * w + x - x0] = SOLID; };
        if (order <= 0) set.fill(SOLID);
        else floors.forEach((f) => {
          const b = M.paintedIn(f.rows);
          if (b) put(b.x0, b.y0, b.x1, b.y1, (x, y) => f.rows[y][x] !== M.EMPTY);
          if (f.bg) { const [a, c, d, e] = M.bgBox(scene, f).map(Math.round); put(a, c, a + d, c + e, (x, y) => M.inScope(scene, f, x, y)); }
        });
        holes.forEach((o) => o.see.forEach(([x, y]) => { const i = V.spotIn(box, x, y); if (i >= 0) set[i] = PANE; }));
        return set;
      });
    }
    /* A altura do chão que aparece em cada casa para quem olha daqui: { map, orders: as que aparecem, pane(i): é uma abertura deste andar }, ou
       null quando é sempre a mesma */
    function topOf(order) {
      const orders = Array.from(levelsNow().keys()).filter((o) => o <= order).sort((a, b) => a - b);
      const sets = orders.map(slabAt);
      const own = sets[orders.length - 1];
      if (!own) return null;
      return keep(tops, order, sets, (box) => {
        const low = Math.min(order, 0); // embaixo do Térreo só se vê pelas aberturas dele
        const map = new Int8Array(box.w * box.h).fill(low);
        orders.forEach((o, n) => { if (o > 0) sets[n].forEach((v, i) => { if (v === SOLID) map[i] = o; }); });
        for (let n = orders.indexOf(low); n > 0 && sets[n]; n--) sets[n].forEach((v, i) => { if (v === PANE && map[i] === orders[n]) map[i] = orders[n - 1]; });
        return { map, orders: Array.from(new Set(map)), pane: (i) => own[i] === PANE };
      });
    }
    // Quem olha de uma altura: { lit: a luz do chão que aparece em cada casa, top, eyes: o que cada olho já viu dali }
    function scopeAt(order) {
      const top = topOf(order);
      const { f, lit } = fieldAt(order);
      const lits = top ? top.orders.map((o) => fieldAt(o).lit) : [];
      return keep(scopes, order, [f, lit, top].concat(lits), (box) => {
        if (!lits.some(Boolean)) return { lit: top ? null : lit, top, eyes: new Map() };
        const by = Object.fromEntries(top.orders.map((o, n) => [o, lits[n]]));
        const mixed = V.emptySet(box);
        for (let i = 0; i < mixed.length; i++) { const l = by[top.map[i]]; mixed[i] = l ? l[i] : V.LIT; }
        return { lit: mixed, top, eyes: new Map() };
      });
    }
    // O que um olho vê, repartido pela altura do chão de cada casa: { altura: conjunto }, com V.HAZY ou V.CLEAR em cada casa
    function sightOf(eye, order) {
      const { scene, box } = fresh();
      const at = scopeAt(order);
      const { top } = at;
      const roofs = A.lidsFor(scene, order).filter((r) => landAt(order).base + eye.z >= A.crownOf(scene, r) - 0.01); // de cima, um teto não deixa ver o que está embaixo dele
      const lowOf = (r) => Math.min(order, orderOf(r)); // a altura que aparece embaixo dele
      const key = [eye.x, eye.y, eye.z, eye.size, eye.near, eye.span, eye.turn].concat(roofs.flatMap((r) => A.matesOf(scene, r, lowOf(r)).map(tagOf))).join();
      if (!at.eyes.has(key)) {
        if (at.eyes.size > 80) at.eyes.clear();
        const all = V.see(fieldAt(order).f, eye, at.lit, V.emptySet(box));
        roofs.forEach((r) => {
          const [n, rim] = [orderOf(r), A.rimOf(scene, r, lowOf(r), fieldAt(lowOf(r)).rows)];
          M.cellsOf(r).rects.forEach(([x, y, w, h]) => { for (let b = y; b < y + h; b++) for (let a = x; a < x + w; a++) { const i = V.spotIn(box, a, b); if (i >= 0 && all[i] && (top ? top.map[i] : order) <= n && !rim(a, b)) all[i] = 0; } });
        });
        const parts = { [order]: all };
        if (top) all.forEach((v, i) => { const o = top.map[i]; if (!v || o === order) return; (parts[o] = parts[o] || V.emptySet(box))[i] = v; if (!top.pane(i)) all[i] = 0; });
        at.eyes.set(key, parts);
      }
      return at.eyes.get(key);
    }
    // Tudo o que alguém vê agora numa altura
    function seenBy(v, order) {
      const q = fresh();
      const key = v.key + '~' + order;
      if (!q.sight.has(key)) {
        const out = V.emptySet(q.box);
        levelsNow().forEach((l) => l.eyes.forEach((it) => {
          const eye = forWhom(v, it) && eyeOf(it);
          const got = eye && sightOf(eye, l.order)[order];
          if (got) V.addSet(out, got);
        }));
        q.sight.set(key, out);
      }
      return q.sight.get(key);
    }
    const kept = new WeakMap(); // documento de memória: as casas dele nesta caixa
    function cellsOfDoc(d) {
      const { box } = fresh();
      const old = kept.get(d);
      const at = memory.at();
      if (!old || !K.same(old.box, box)) kept.set(d, { box, set: V.fillSet(V.emptySet(box), box, V.rectsIn(d.cells, at[0], at[1]), 1) });
      return kept.get(d).set;
    }
    const docId = (seer, order) => seer + '~' + order;
    // O que alguém já explorou numa altura
    function knownBy(v, order) {
      const { box, set } = fresh();
      const out = V.emptySet(box);
      const at = memory.at();
      const whole = v.group || set.memory === 'group';
      const wants = (id) => id.endsWith('~' + order) && (whole || [GROUP].concat(v.ids).some((k) => id === docId(k, order)));
      memory.docs.forEach((d, id) => { if (wants(id)) V.addSet(out, cellsOfDoc(d)); });
      memory.late.forEach((texts, id) => { if (wants(id)) texts.forEach((q) => V.fillSet(out, box, V.rectsIn(q.text, at[0], at[1]), 1)); });
      return out;
    }
    const remembers = (set) => set.mode === 'explore' && set.memory !== 'none';
    const looking = (set) => set.mode === 'tokens' || set.mode === 'explore'; // o que se vê depende dos olhos de cada token
    // O que alguém sabe de cada casa de uma altura, state, de 0 a 2, e com que nitidez vê quem está nela agora, sight
    function viewOf(v, order) {
      const q = fresh();
      const key = v.key + '~' + order;
      if (q.states.has(key)) return q.states.get(key);
      const [state, sight] = [V.emptySet(q.box), V.emptySet(q.box)];
      if (v.all) { state.fill(2); sight.fill(V.CLEAR); } else {
        if (looking(q.set)) {
          const known = remembers(q.set) && v.key !== 'none' ? knownBy(v, order) : null;
          sight.set(seenBy(v, order));
          for (let i = 0; i < state.length; i++) state[i] = sight[i] ? 2 : known && known[i] ? 1 : 0;
        }
        const put = (t, fn) => marksFor(v, order, t).forEach((it) => M.cellsOf(it).rects.forEach(([x, y, w, h]) => { for (let b = y; b < y + h; b++) for (let a = x; a < x + w; a++) { const i = V.spotIn(q.box, a, b); if (i >= 0) fn(i); } }));
        const show = (i) => { state[i] = 2; sight[i] = V.CLEAR; };
        if (v.key !== 'none') put('open', q.set.mode === 'manual' ? show : (i) => { state[i] = Math.max(state[i], 1); });
        put('show', show);
        put('hide', (i) => { state[i] = sight[i] = 0; });
        if (halfway()) settled(() => stateOf(v, order)).forEach((was, i) => { if (!was) state[i] = sight[i] = 0; else if (was === 2 && !state[i] && remembers(q.set)) state[i] = 1; });
      }
      q.states.set(key, { state, sight });
      return q.states.get(key);
    }
    const marksFor = (v, order, t) => (levelsNow().get(order) || { marks: [] }).marks.filter((it) => it.t === t && (!it.to || (v.group ? t !== 'hide' : v.ids.includes(it.to))));
    const stateOf = (v, order) => viewOf(v, order).state;
    // O mesmo para quem olha de uma altura: cada casa pela do chão que aparece nela. only: só esta altura
    function maskOf(v, order, only) {
      const q = fresh();
      const top = only ? null : topOf(order);
      if (!top) return stateOf(v, order);
      const key = v.key + '~' + order;
      if (!q.masks.has(key)) {
        const out = V.emptySet(q.box);
        const parts = {};
        top.orders.forEach((o) => { parts[o] = stateOf(v, o); });
        for (let i = 0; i < out.length; i++) out[i] = parts[top.map[i]][i];
        q.masks.set(key, out);
      }
      return q.masks.get(key);
    }
    // O mesmo para a tela de quem mestra: a névoa do grupo, só em cima dos blocos. O vazio em volta não é lugar que falte descobrir
    function maskForGM(order, only) {
      const q = fresh();
      const key = 'gm~' + order + (only ? '~' : '');
      if (!q.masks.has(key)) {
        const inside = V.fillSet(V.emptySet(q.box), q.box, M.blocksOf(q.scene).map((b) => [b.x, b.y, b.w, b.h]), 1);
        q.masks.set(key, maskOf(TEAM, order, only).map((v, i) => (inside[i] ? v : 2)));
      }
      return q.masks.get(key);
    }
    const isOn = () => setNow().mode !== 'off';
    const belongs = (v, it) => hero(it) && v.ids.includes(it.char);
    const own = (v, it) => it.k === 'token' && (belongs(v, it) || (!v.all && !it.foe && forWhom(v, it)) || (!s.gm && it.by === s.me && v.key === viewer('me').key));
    const ally = (it) => Boolean(it.char) || (it.cat === 'Aliado' && !it.foe);
    const found = (v, it) => !it.hide || ally(it) || (it.hide.found || []).some((id) => v.group || id === GROUP || v.ids.includes(id)); // quem se esconde só aparece para quem passou no teste
    // Quanto alguém vê de um token agora: 0, V.HAZY (um vulto) ou V.CLEAR
    function sightOn(v, it) {
      const q = fresh();
      if (q.secret(it)) return belongs(v, it) ? V.CLEAR : 0;
      if (v.all || own(v, it)) return V.CLEAR;
      if (!found(v, it)) return 0;
      if (!q.looks.has(v.key)) q.looks.set(v.key, new Map());
      const looks = q.looks.get(v.key);
      if (!looks.has(it)) looks.set(it, Math.min(lookAt(v, it), halfway() ? settled(() => sightOn(v, it)) : V.CLEAR));
      return looks.get(it);
    }
    function lookAt(v, it) {
      if (!isOn()) return lidded(v, it) ? 0 : V.CLEAR;
      const { box } = fresh();
      const { sight } = viewOf(v, orderOf(it));
      const plain = aboveRoof(it) ? 0 : V.shows(sight, box, it, V.CLEAR) ? V.CLEAR : V.shows(sight, box, it, V.HAZY) ? V.HAZY : 0;
      return plain === V.CLEAR ? plain : Math.max(plain, sightAcross(v, it));
    }
    /* Um token que não está no chão da casa dele, ou que está noutro andar, pode ser visto mesmo quando a casa não é: o olhar vai até ele em
       linha reta, por cima do que é baixo e pela beirada das aberturas. from: só o que se vê de uma altura */
    function sightAcross(v, it, from) {
      const q = fresh();
      const order = orderOf(it);
      const i = cellIn(it);
      if (!looking(q.set) || i < 0 || marksFor(v, order, 'hide').some((k) => M.cellsOf(k).has(Math.floor(it.x), Math.floor(it.y)))) return 0;
      const { ground, base } = landAt(order);
      const p = { x: it.x, y: it.y, z: feetOf(it) };
      const lofty = p.z - base - (ground ? ground[i] : 0) > 0.2;
      const { lit } = fieldAt(order);
      const outside = aboveRoof(it); // em cima de um teto vale a luz do dia
      const light = outside ? (1 - q.scene.dark >= q.set.clear / 100 ? V.CLEAR : q.scene.dark < 0.999 ? V.HAZY : 0) : !lit || lit[i] === V.LIT ? V.CLEAR : lit[i] ? V.HAZY : 0;
      let best = 0;
      levelsNow().forEach((l) => (from === undefined || l.order === from ? l.eyes : []).forEach((e) => {
        if (best === V.CLEAR || (l.order === order && !lofty) || !forWhom(v, e)) return;
        const eye = eyeOf(e);
        if (!eye) return;
        const at = Object.assign({}, eye, { z: eye.z + landAt(l.order).base });
        const near = Math.max(Math.hypot(at.x - p.x, at.y - p.y), Math.abs(at.z - p.z) / (q.scene.grid.unit || A.CASE)) <= eye.near + eye.size * 0.7 - 0.2;
        const got = near ? V.CLEAR : light;
        if (got <= best || A.roofCuts(q.scene, Object.assign({}, at, { z: at.z + A.EYE }), Object.assign({}, p, { z: p.z + A.BODY }))) return;
        if (l.order === order ? V.clearTo(fieldAt(order).f, eye, Object.assign({}, p, { z: p.z - base })) : V.between(levelsFrom(l.order, order), at, p)) best = got;
      }));
      return best;
    }
    // As alturas do mapa entre duas, da mais baixa à mais alta, como V.between pede. sense: veja feltAt
    const levelsFrom = (a, b, sense) => Array.from(levelsNow().keys()).filter((o) => o >= Math.min(a, b) && o <= Math.max(a, b)).sort((m, n) => m - n)
      .map((o) => { const slab = slabAt(o); return { f: feltAt(o, sense), base: landAt(o).base, floor: (i) => !slab || slab[i] === SOLID }; });
    /* Os sentidos que não são a vista: o calor e o eco do sonar passam pela fumaça e pela cortina de luz, o calor passa também pela lona, e o eco
       volta no vidro. De cada um, as paredes que são diferentes para ele e no que elas viram */
    const SENSES = { heat: { J: M.EMPTY }, echo: { J: M.EMPTY, G: 'A' } };
    const felt = { heat: new Map(), echo: new Map() };
    function feltAt(order, sense) { // o campo de uma altura para um deles ou, sem sense, para a vista
      const { rows, bars, land, f } = fieldAt(order);
      if (!sense) return f;
      return keep(felt[sense], order, [rows, land].concat(bars), (box) => {
        const turns = SENSES[sense];
        const list = bars.filter((it) => (it.k !== 'area' || it.t === 'wall') && !(it.k === 'wall' && turns[it.mat] === M.EMPTY)).map((it) => {
          if (it.k === 'wall' && turns[it.mat]) return Object.assign({}, it, { mat: turns[it.mat] });
          return sense === 'echo' && it.k === 'door' && (M.defOf(it) || {}).see ? Object.assign({}, it, { rule: Object.assign({}, it.rule, { sight: true }) }) : it;
        });
        const other = new RegExp('[' + Object.keys(turns).join('') + ']', 'g');
        return V.fieldOf(rows.map((line) => (line ? line.replace(other, (ch) => turns[ch]) : line)), list, box, land);
      });
    }
    // Se nada corta a linha reta de uma peça até a outra, sem contar a luz
    function clear(a, b, sense) {
      const { scene } = fresh();
      const [from, to] = [a, b].map((it) => ({ x: it.x, y: it.y, z: feetOf(it) }));
      const [m, n] = [a, b].map(orderOf);
      if (A.roofCuts(scene, Object.assign({}, from, { z: from.z + A.EYE }), Object.assign({}, to, { z: to.z + A.BODY }), sense === 'heat' ? (it) => it.look === 'cloth' : null)) return false;
      if (m !== n) return V.between(levelsFrom(m, n, sense), from, to);
      const { base } = landAt(m);
      return V.clearTo(feltAt(m, sense), Object.assign(from, { z: from.z - base }), Object.assign(to, { z: to.z - base }));
    }
    /* As quatro linhas de um tiro, da arma de a até os cantos de b: [{ x, y, grade, at }], como em V.shoot, com x e y no canto. a pode ser um ponto
       { f, x, y }, o meio de uma explosão, que fica mais perto do chão */
    const AIM = 0.5; // a que altura dos pés a linha chega: quem se abaixa atrás de uma caixa está protegido por ela
    function shot(a, b) {
      const { scene, box } = fresh();
      const [m, n] = [a, b].map(orderOf);
      const orders = Array.from(levelsNow().keys()).filter((o) => o >= Math.min(m, n) && o <= Math.max(m, n));
      const pieces = orders.flatMap((o) => levelsNow().get(o).covers).map((it) => {
        const low = A.groundAt(scene, A.floorOf(scene, it.f), it.x, it.y);
        return { x: it.x, y: it.y, w: it.w, h: it.h, rot: it.rot, low, top: low + A.highOf(it), grade: A.coverOf(it) };
      });
      const { ground, base } = landAt(n);
      const { move } = fieldAt(n).f;
      const feet = feetOf(b);
      const at = (x, y) => V.spotIn(box, Math.floor(x), Math.floor(y));
      const own = at(b.x, b.y);
      const from = { x: a.x, y: a.y, z: a.k === 'token' ? feetOf(a) + A.EYE : A.feetOf(scene, a).feet + AIM };
      const half = (b.size || 1) / 2 - 0.12;
      return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([dx, dy]) => {
        const k = [1, 0.7, 0.4, 0].find((q) => { const i = at(b.x + dx * half * q, b.y + dy * half * q); return i === own || (i >= 0 && !move[i]); }); // o canto não entra na parede ao lado
        const [x, y] = [b.x + dx * half * k, b.y + dy * half * k];
        const i = at(x, y);
        const land = Math.max(feet, i < 0 || !ground ? -Infinity : base + ground[i]);
        const to = { x, y, z: land + AIM, top: land + A.EYE };
        const got = A.roofCuts(scene, from, to) ? { grade: 3, at: 0.99 } : V.shoot(levelsFrom(m, n), pieces, from, to);
        return Object.assign({ x, y }, got);
      });
    }
    // O sonar mostra o formato do lugar mesmo sem luz: as casas que o eco alcança passam a ser lembradas. far: até quantas casas; ids: quem recebe
    function learn(it, far, ids) {
      const q = fresh();
      if (!remembers(q.set) || !memory.ready()) return;
      const [order, at] = [orderOf(it), memory.at()];
      const got = V.see(feltAt(order, 'echo'), { x: it.x, y: it.y, z: feetOf(it) - landAt(order).base, size: it.size, near: 0, span: 0 }, null, V.emptySet(q.box));
      (q.set.memory === 'group' ? [GROUP] : ids).forEach((id) => {
        const known = knownBy({ ids: [id] }, order);
        const set = got.map((v, i) => (v && !known[i] && Math.hypot(q.box.x + (i % q.box.w) + 0.5 - it.x, q.box.y + Math.floor(i / q.box.w) + 0.5 - it.y) <= far ? 1 : 0));
        if (set.some(Boolean)) memory.add(docId(id, order), id, V.packSet(set, q.box, -at[0], -at[1]), q.set.age > 0).catch(K.report);
      });
    }
    const spotted = (v, it, min) => (it.k === 'area' ? K.areaSeen(it, v.group || v.all ? null : v.ids) : it.k === 'token' ? sightOn(v, it) >= (min || V.CLEAR) : v.all || ((!isOn() || V.shows(stateOf(v, orderOf(it)), fresh().box, it, min || 2)) && !lidded(v, it)));

    /* ---------- 6. GRAVAR O QUE FOI VISTO ----------
       Quem mexeu em algo grava o que a mudança mostrou a cada um; os outros aparelhos só ouvem. trail: por onde os tokens passaram,
       [{ it, path: [[x, y], ...] }]. mine: só o que é da própria pessoa, para quem acabou de abrir o mapa. Devolve false se o que já
       estava guardado ainda não chegou */
    let wrote = 0;
    function record(trail, mine) {
      const q = fresh();
      if (!remembers(q.set)) return true;
      memory.listen();
      if (!memory.ready()) return false;
      if (wrote === q.n && !trail) return true;
      wrote = q.n;
      const at = memory.at();
      const whole = q.set.memory === 'group';
      const list = whole ? [TEAM] : Array.from(new Set(allEyes().flatMap(given))).filter((id) => !mine || s.gm || viewer('me').ids.includes(id)).map((id) => ({ key: 'so ' + id, ids: [id] }));
      list.forEach((v) => levelsNow().forEach((l) => {
        const out = seenBy(v, l.order).slice();
        (trail || []).forEach(({ it, path }) => {
          const eye = forWhom(v, it) && eyeOf(it);
          if (!eye) return;
          const [dx, dy] = [it.x - Math.floor(it.x), it.y - Math.floor(it.y)];
          const step = Math.ceil(path.length / 40);
          const { ground } = landAt(orderOf(it));
          const rise = (x, y) => (ground ? ground[V.spotIn(q.box, x, y)] || 0 : 0);
          for (let i = 0; i < path.length - 1; i += step) {
            const [x, y] = path[i];
            const got = sightOf(Object.assign({}, eye, { x: x + dx, y: y + dy, z: eye.z + rise(x, y) - rise(Math.floor(it.x), Math.floor(it.y)) }), orderOf(it))[l.order];
            if (got) V.addSet(out, got);
          }
        });
        const known = q.set.age ? freshOf(v.ids[0] || GROUP, l.order) : knownBy(v, l.order);
        let news = false;
        for (let i = 0; i < out.length; i++) if (out[i] && known[i]) out[i] = 0; else if (out[i]) { out[i] = 1; news = true; }
        if (news) { const by = whole ? GROUP : v.ids[0]; memory.add(docId(by, l.order), by, V.packSet(out, q.box, -at[0], -at[1]), q.set.age > 0).catch(K.report); }
      }));
      return true;
    }
    function freshOf(seer, order) { // o que foi visto desde a última virada
      const { box } = fresh();
      const [d, at] = [memory.docs.get(docId(seer, order)), memory.at()];
      return V.fillSet(V.emptySet(box), box, V.rectsIn(d && d.fresh, at[0], at[1]), 1);
    }
    // O que uma mudança mostrou: os tokens que andaram veem também de onde saíram e pelo caminho, se ele não dá uma volta muito maior do que o arrasto
    function moved(ops) {
      ops.filter((op) => op.t === 'fog' && op.after).forEach(({ after: { go, cut, order, who, back } }) => {
        if (go) carry(go); else if (cut) erase(cut, order, who).catch(K.report); else back.forEach((d) => memory.add(d.id, d.by, d.cells, setNow().age > 0).catch(K.report));
      });
      climb(ops);
      if (!remembers(setNow())) return;
      const trail = ops.flatMap(({ t, before: a, after: b }) => {
        if (t !== 'item' || !a || !b || !sighted(b) || (a.x === b.x && a.y === b.y) || orderOf(a) !== orderOf(b) || !eyeOf(b)) return [];
        const path = V.walk(fieldAt(orderOf(b)).f, a, b);
        return path && path.length <= Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) * 1.6 + 4 ? [{ it: b, path }] : [];
      });
      record(trail);
    }
    // Um bloco mudou de lugar: o que se conhece dele vai junto. go: { from, to: caixas, turn: quartos de volta, flip }
    function carry(go) {
      const at = memory.at();
      const here = { from: M.shiftBox(go.from, -at[0], -at[1]), to: M.shiftBox(go.to, -at[0], -at[1]), turn: go.turn, flip: go.flip };
      const { x, y, w, h } = here.from;
      const move = (text) => {
        const inside = V.rectsIn(text).map(([a, b, c, d]) => { const [x0, y0] = [Math.max(a, x), Math.max(b, y)]; return [x0, y0, Math.min(a + c, x + w) - x0, Math.min(b + d, y + h) - y0]; }).filter((r) => r[2] > 0 && r[3] > 0);
        return inside.length ? V.joinText(V.cutText(text, V.textOf([[x, y, w, h]])), V.textOf(inside.map((r) => M.movedBy(here, r)))) : text;
      };
      memory.put(Array.from(memory.docs.values()).filter((d) => move(d.cells) !== d.cells).map((d) => ({ id: d.id, data: Object.assign({}, d, { id: undefined, cells: move(d.cells) }, d.fresh !== undefined && { fresh: move(d.fresh) }) }))).catch(K.report);
    }
    const inTable = (text) => { const at = memory.at(); return V.textOf(V.rectsIn(text, -at[0], -at[1])); }; // contando do canto da mesa, como a memória é guardada
    const about = (id, order, who) => (order === undefined || id.endsWith('~' + order)) && (!who || id.startsWith(who + '~'));
    const docsOf = (order, who) => Array.from(memory.docs.entries()).filter(([id, d]) => d.cells && about(id, order, who));
    // Tira estas casas da memória de todos (ou de uma pessoa): o que o pincel escondeu volta a ser desconhecido. Sem order, em todas as alturas
    const erase = (text, order, who) => memory.cut(Array.from(new Set(Array.from(memory.docs.keys()).concat(Array.from(memory.late.keys())))).filter((id) => about(id, order, who)), inTable(text));
    /* O que mexe na memória junto com o mapa é uma operação do editor, para desfazer trazer de volta: apagar casas, { cut, order, who }, cujo
       contrário é { back: [{ id, by, cells }] }, e levar um bloco, { go: { from, to, turn, flip } } */
    function cutOp(text, order, who) {
      const cut = inTable(text);
      const back = docsOf(order, who).map(([id, d]) => ({ id, by: d.by, cells: V.cutText(d.cells, V.cutText(d.cells, cut)) })).filter((d) => d.cells);
      return { t: 'fog', id: 'fog', before: { back }, after: { cut: text, order, who } };
    }
    function goOp(go) {
      const turn = go.turn || 0;
      return { t: 'fog', id: 'fog', before: { go: { from: go.to, to: go.from, turn: go.flip ? turn : (4 - turn) % 4, flip: go.flip } }, after: { go } };
    }
    // Um andar mudou de altura: o que se conhece dele vai junto. O do mapa inteiro leva tudo, e o de uma estrutura, só o contorno dela
    function climb(ops) {
      const went = ops.filter(({ t, before: a, after: b }) => t === 'floor' && a && b && a.order !== b.order);
      if (!went.length || !memory.docs.size) return;
      const cells = new Map(docsOf().map(([id, d]) => [id, d.cells]));
      const gone = went.flatMap(({ before: a, after: b }) => {
        const g = b.g && s.scene().groups.find((q) => q.id === b.g);
        return docsOf(a.order).map(([id, d]) => ({ from: id, to: docId(d.by, b.order), part: g ? V.cutText(d.cells, V.cutText(d.cells, inTable(g.area))) : d.cells }));
      }).filter((q) => q.part);
      gone.forEach((q) => cells.set(q.from, V.cutText(cells.get(q.from), q.part)));
      gone.forEach((q) => cells.set(q.to, V.joinText(cells.get(q.to) || '', q.part)));
      memory.put(Array.from(cells).filter(([id, text]) => text !== ((memory.docs.get(id) || {}).cells || '')).map(([id, text]) => ({ id, data: text ? Object.assign({ by: id.slice(0, id.lastIndexOf('~')), cells: text }, setNow().age > 0 && { fresh: text }) : null }))).catch(K.report);
    }
    // Uma rodada passou: com a memória que envelhece, some o que ninguém viu desde a virada anterior. round: a do combate; sem ela, conta aqui
    let passed = 0;
    function turnOver(round) {
      const { age } = setNow();
      if (!s.gm || !age || !remembers(setNow()) || !memory.ready()) return;
      if (!round) passed++;
      if ((round || passed) % age) return;
      memory.turn(round).then(() => { wrote = 0; record(); }).catch(K.report);
    }
    const snapshot = () => Array.from(memory.docs.values()).map((d) => ({ id: d.id, by: d.by, cells: d.cells }));
    const restore = (list) => memory.put(Array.from(memory.docs.keys()).filter((id) => !list.some((d) => d.id === id)).map((id) => ({ id, data: null })).concat(list.map((d) => ({ id: d.id, data: Object.assign({ by: d.by, cells: d.cells }, setNow().age > 0 && { fresh: d.cells }) }))));

    /* ---------- 7. TETOS ----------
       De fora, um teto tapa o prédio inteiro, menos o que se vê por uma janela ou uma porta. Ele some para quem tem alguém lá dentro */
    const shown = (r) => { const { scene } = fresh(); return !M.isHidden(scene, A.floorOf(scene, r.f)); };
    function within(v, r) { // alguém que essa pessoa vê como seu está embaixo dele, ou de outro da mesma construção
      const q = fresh();
      const key = 'em ' + v.key + '~' + tagOf(r);
      if (!q.lids.has(key)) q.lids.set(key, q.items.some((it) => own(v, it) && A.under(q.scene, it).some((o) => A.sameHouse(o, r))));
      return q.lids.get(key);
    }
    const roofsOn = (it) => { const { scene } = fresh(); return A.roofsOf(scene).length ? A.roofsAt(scene, orderOf(it), it.x, it.y).filter(shown) : []; }; // os que cobrem a casa de uma peça
    const isAtop = (it, r) => feetOf(it) >= A.crownOf(fresh().scene, r) - 0.01; // quem está em cima dele
    const aboveRoof = (it) => roofsOn(it).some((r) => isAtop(it, r));
    // Uma peça que alguém não vê porque está embaixo de um teto
    function lidded(v, it) {
      const r = !v.all && roofsOn(it).find((q) => !(it.k === 'token' && isAtop(it, q)) && !within(v, q));
      if (!r || A.rimOf(fresh().scene, r, orderOf(it), fieldAt(orderOf(it)).rows)(Math.floor(it.x), Math.floor(it.y))) return false;
      return !isOn() || stateOf(v, orderOf(it))[cellIn(it)] !== 2;
    }
    // Os que tapam o que alguém vê de uma altura: [{ lid, look, alpha }]. Na névoa, só os dos prédios que ele já viu
    const covers = new WeakMap(); // teto: a última tampa dele para cada um
    function lidsOf(v, order) {
      const q = fresh();
      const roofs = v.all ? [] : A.lidsFor(q.scene, order);
      const key = v.key + '~' + order;
      if (!q.lids.has(key)) q.lids.set(key, roofs.filter((r) => !within(v, r)).map((r) => ({ lid: lidOf(v, r, order), look: r.look, alpha: 1 })).filter((k) => k.lid));
      return q.lids.get(key);
    }
    function lidOf(v, r, order) {
      const { box, scene } = fresh();
      const n = orderOf(r);
      const low = Math.min(order, n);
      const { rows } = fieldAt(low);
      const top = topOf(order);
      const level = (i) => (top ? top.map[i] : order);
      const states = isOn() ? Object.fromEntries((top ? top.orders : [order]).map((o) => [o, stateOf(v, o)])) : null;
      const open = new Set(); // as casas que ele vê, ou onde um andar mais alto passa por cima
      let known = !states;
      M.cellsOf(r).rects.forEach(([x, y, w, h]) => { for (let b = y; b < y + h; b++) for (let a = x; a < x + w; a++) { const i = V.spotIn(box, a, b); if (i < 0) continue; const now = states ? states[level(i)][i] : 0; if (now) known = true; if (now === 2 || level(i) > n) open.add(A.spot(a, b)); } });
      if (!known) return null;
      if (!covers.has(r)) covers.set(r, new Map());
      const id = v.key + '~' + order;
      const key = Array.from(open).join() + '|' + A.matesOf(scene, r, low).map((q) => [q.x, q.y, q.cells]).join();
      const old = covers.get(r).get(id);
      if (!old || old.key !== key || old.rows !== rows) covers.get(r).set(id, { key, rows, lid: A.lidOf(scene, r, low, rows, (a, b) => open.has(A.spot(a, b))) });
      const { lid } = covers.get(r).get(id);
      return lid.size ? lid : null;
    }

    /* ---------- 8. ÚLTIMA POSIÇÃO ----------
       Onde cada um viu por último quem saiu da vista, com nitidez ou só como um vulto (dim). A marca some quando o lugar volta a ser visto. Fica
       só neste aparelho */
    const last = new Map(); // quem olha: Map(id do token: { it, order, dim, on })
    function follow(v) {
      if (!last.has(v.key)) last.set(v.key, new Map());
      const seen = last.get(v.key);
      const q = fresh();
      if (seen.n === q.n) return seen;
      seen.n = q.n;
      const here = new Map(q.items.filter((it) => it.k === 'token').map((it) => [it.id, it]));
      here.forEach((it, id) => { if (own(v, it) || q.secret(it)) { seen.delete(id); return; } const got = sightOn(v, it); if (got) seen.set(id, { it, order: orderOf(it), dim: got === V.HAZY, on: false }); else if (seen.has(id)) seen.get(id).on = true; });
      seen.forEach((g, id) => { if (!here.has(id) || (g.on && V.shows(stateOf(v, g.order), q.box, g.it, 2))) seen.delete(id); });
      return seen;
    }
    /* O que fica por cima da névoa, visto de uma altura: as marcas, os vultos, quem está em cima de um teto, quem está à vista noutro andar e o
       token da própria pessoa quando nem ele enxerga onde está */
    function above(v, order, lift) {
      if (v.all) return [];
      const { box, items } = fresh();
      const top = topOf(order);
      const here = (o, it) => o === order || Boolean(top && top.map[cellIn(it)] === o); // quem se vê daqui no próprio lugar
      const lost = (g) => g.on || (halfway() && !sightOn(v, g.it)); // no híbrido, as marcas são as de antes do arrasto, mais quem saiu da vista nele
      const marks = isOn() && setNow().ghosts ? Array.from((halfway() ? settled(() => follow(v)) : follow(v)).values()).filter((g) => lost(g) && here(g.order, g.it)).map((g) => ({ it: g.it, alpha: 0.45, dim: g.dim })) : [];
      return marks.concat(items.flatMap((raw) => {
        const got = raw.k === 'token' ? sightOn(v, raw) : 0;
        if (!got) return [];
        const it = (lift && lift.get(raw.id)) || raw;
        const o = orderOf(it);
        if (!here(o, it)) { // quem está noutro andar só aparece se alguém deste enxerga até lá
          const far = sightAcross(v, raw, order);
          return far ? [{ it, alpha: 1, dim: far === V.HAZY && !own(v, raw), rise: feetOf(it) - landAt(order).base }] : [];
        }
        return got === V.HAZY ? [{ it, alpha: 1, dim: true }] : aboveRoof(it) || (isOn() && !V.shows(stateOf(v, o), box, it, 2)) ? [{ it, alpha: 1 }] : [];
      }));
    }

    /* ---------- 9. ANDAR E PINTAR NA NÉVOA ----------
       Até onde quem joga leva um token: o lugar pedido, se há caminho pelo que ele conhece; no desconhecido ele anda em linha reta e para
       antes da parede. Devolve { x, y }, ou null se nem sai do lugar */
    function reach(it, to) {
      const { set, box } = fresh();
      if (s.gm || set.mode === 'off' || !set.walls || it.k !== 'token') return to;
      const order = orderOf(it);
      const { f } = fieldAt(order);
      const spot = (p) => V.spotIn(box, Math.floor(p.x), Math.floor(p.y));
      if (spot(it) < 0 || spot(to) < 0) return to;
      const known = stateOf(viewer('me'), order);
      const e = M.extentOf(s.scene());
      const inside = (i) => V.spotIn(e, (i % box.w) + box.x, Math.floor(i / box.w) + box.y) >= 0; // ninguém dá a volta numa parede por fora do mapa
      const climb = climbOf(it, order);
      if (known[spot(to)] && V.walk(f, it, to, (i) => known[i] > 0 && inside(i), climb)) return to;
      const n = Math.max(Math.abs(to.x - it.x), Math.abs(to.y - it.y));
      let at = { x: it.x, y: it.y };
      for (let i = 1; i <= Math.round(n); i++) {
        const next = { x: it.x + Math.round(((to.x - it.x) * i) / n), y: it.y + Math.round(((to.y - it.y) * i) / n) };
        if (spot(next) !== spot(at) && !V.steps(f, spot(at), spot(next), climb)) break;
        at = next;
      }
      return at.x === it.x && at.y === it.y ? null : at;
    }
    // O que um token sobe de uma casa para a outra: o salto alto dele. Num chão liso, sem voar, nada disso conta
    function climbOf(it, order) {
      const { scene, box } = fresh();
      const land = landAt(order);
      const { flies, feet } = A.feetOf(scene, it);
      if (!land.ground && !flies) return undefined;
      return { from: A.standsOf(scene, order, box, land), to: land.ground || new Float32Array(box.w * box.h), max: A.jumpOf(links.body(it), links.gear(it).leap).high, z: flies ? feet - land.base : null };
    }

    // As casas de um texto repartidas pela altura do chão que aparece em cada uma, para quem olha daqui: { altura: texto }
    function split(text, order) {
      const top = topOf(order);
      if (!top) return { [order]: text };
      const { box } = fresh();
      const sets = {};
      const put = (o, i) => { (sets[o] = sets[o] || V.emptySet(box))[i] = 1; };
      V.fillSet(V.emptySet(box), box, V.rectsIn(text), 1).forEach((v, i) => { if (!v) return; put(top.map[i], i); if (top.pane(i)) put(order, i); }); // a abertura é dos dois andares
      return Object.fromEntries(Object.entries(sets).map(([o, set]) => [o, V.packSet(set, box)]));
    }
    /* A sala em volta de uma casa, com as paredes e as portas dela, como texto. Porta aberta e janela também são o fim da sala, e quem começa
       no chão não sai pelo vazio */
    function roomAt(order, x, y) {
      const { box } = fresh();
      const { f, parts, bars } = fieldAt(order);
      const doors = new Set(bars.filter((it) => it.k === 'door').flatMap((it) => M.doorCells(it).map(([a, b]) => V.spotIn(box, a, b))));
      const cell = (i) => { const [a, b] = [(i % box.w) + box.x, Math.floor(i / box.w) + box.y]; return parts.reduce((was, rows) => { const c = M.cellAt(rows, a, b); return c && c !== M.EMPTY ? c : was; }, M.EMPTY); };
      const start = V.spotIn(box, x, y);
      if (start < 0) return '';
      const shut = (i) => doors.has(i) || M.isWall(cell(i));
      const ground = cell(start) !== M.EMPTY;
      const out = V.emptySet(box);
      const todo = shut(start) ? [] : [start];
      out[start] = 1;
      while (todo.length) {
        const i = todo.pop();
        const [a, b] = [i % box.w, Math.floor(i / box.w)];
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (a + dx < 0 || b + dy < 0 || a + dx >= box.w || b + dy >= box.h) continue;
          const j = i + dy * box.w + dx;
          if (out[j]) continue;
          if (shut(j)) out[j] = 1; else if ((!dx || !dy) && (cell(j) !== M.EMPTY) === ground && !V.fenced(f, i, j)) { out[j] = 1; todo.push(j); }
        }
      }
      return V.packSet(out, box);
    }

    /* ---------- 10. PARA A TELA ---------- */
    // De que andar alguém olha: o do token dele ou, na névoa, para quem não tem, o da maior parte do grupo. '' deixa valer o que o mestre mostra. now: onde está
    function homeOf(who, now) {
      const v = viewer(who);
      const mine = v.ids.length ? allEyes().filter((it) => v.ids.includes(it.char)).map((it) => it.f) : v.group && isOn() ? seers().map((q) => q.it.f) : [];
      if (v.ids.length && mine.includes(now)) return now;
      return mine.slice().sort((a, b) => mine.filter((f) => f === b).length - mine.filter((f) => f === a).length || (b === now) - (a === now))[0] || '';
    }
    // O que alguém conhece de uma casa, vista de uma altura: 0, 1 ou 2
    function knows(who, order, x, y) {
      const v = viewer(who);
      return !isOn() || v.all ? 2 : maskOf(v, order)[V.spotIn(fresh().box, x, y)] || 0;
    }
    // Alguém olha de uma altura e nada aparece, nem de lembrança
    function blank(who, order) {
      const v = viewer(who);
      if (!isOn() || v.all || (remembers(setNow()) && !memory.ready())) return false;
      const mask = maskOf(v, order);
      return !mask.includes(1) && !mask.includes(2);
    }
    // A caixa de tudo o que alguém conhece numa altura, ou null: é até onde a tela dele se abre
    function knownBox(who, order) {
      const v = viewer(who);
      if (!isOn() || v.all) return null;
      const { box } = fresh();
      const mask = maskOf(v, order);
      const b = [Infinity, Infinity, -Infinity, -Infinity];
      for (let i = 0; i < mask.length; i++) if (mask[i]) { const [x, y] = [i % box.w, Math.floor(i / box.w)]; b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x + 1); b[3] = Math.max(b[3], y + 1); }
      return b[2] > 0 ? { x: b[0] + box.x, y: b[1] + box.y, w: b[2] - b[0], h: b[3] - b[1] } : null;
    }

    // O que é lembrado, com um ponto por casa: é onde o escuro pesa menos
    const recalls = new WeakMap();
    function recallOf({ box, state }) {
      if (!recalls.has(state)) {
        const cv = ART.canvas(box.w, box.h);
        const img = new ImageData(box.w, box.h);
        const px = new Uint32Array(img.data.buffer);
        state.forEach((v, i) => { if (v === 1) px[i] = 0xffffffff; });
        cv.getContext('2d').putImageData(img, 0, 0);
        recalls.set(state, { cv, box });
      }
      return recalls.get(state);
    }

    return {
      on: isOn, set: setNow, viewer, seers, group: TEAM, memory, given, sighted, headingOf, eyeOf, blinded, homeOf, knows, blank, knownBox,
      touch() { touched++; },
      level: fieldAt, orderOf, stateOf, maskOf, record, moved, cutOp, goOp, turnOver, snapshot, restore, reach, split, roomAt, remembers: () => remembers(setNow()),
      box: () => fresh().box, version: () => fresh().n,
      landAt, feetOf, clear, shot, climbOf, learn,
      // Quem está vendo um token agora, pelas fichas. dim: só um vulto
      watchers: (it) => seers().filter((q) => q.id !== it.char).map((q) => Object.assign({ sight: sightOn(viewer(q.id), it) }, q)).filter((q) => q.sight).map((q) => Object.assign(q, { dim: q.sight === V.HAZY })),
      // Se alguém vê uma peça: um token, com nitidez; das outras, min 1 aceita as que só são lembradas
      sees: (it, who, min) => spotted(viewer(who || 'me'), it, min),
      sight: (it, who) => sightOn(viewer(who || 'me'), it), // e quanto vê de um token: 0, 1 um vulto, 2 tudo
      // Quem está à vista de alguém, mas não aparece no andar de onde ele olha
      across: (who, order) => above(viewer(who || 'me'), order).filter((q) => q.rise !== undefined).map((q) => q.it),
      // O que o pintor precisa. o: { who: 'me' ou por quem se olha, order, only, gm: a tela de quem mestra, com a névoa do grupo por cima, lift, slot: qual das telas }
      frame(o) {
        const set = setNow();
        lifted = o.lift && o.lift.size && set.live ? o.lift : null;
        const v = o.gm ? TEAM : viewer(o.who);
        const look = o.gm ? {} : { sees: (it) => spotted(v, it), own: (it) => belongs(v, it) };
        const lids = o.gm ? [] : lidsOf(v, o.order);
        if (lids.length) look.lids = lids;
        if (set.mode === 'off') return lids.length ? Object.assign(look, { over: above(v, o.order, o.lift) }) : look;
        if (remembers(set)) memory.listen();
        const view = { box: fresh().box, state: o.gm ? maskForGM(o.order, o.only) : maskOf(v, o.order, o.only), gm: o.gm, set };
        const veil = veilOf(o.slot || (o.gm ? 'gm' : 'main'));
        const cover = (c, area, side, place) => veil(c, view, area, side, place);
        if (o.gm) return { veil: set.veil ? cover : undefined };
        if (v.all) return look;
        const sc = s.scene();
        const night = levelsNow().get(o.order).bars.some((it) => it.t === 'dark');
        const indoors = A.shadesOf(sc, o.order).length > 0;
        const glow = sc.dark < 0.6 && !night && !indoors ? [] : allEyes().filter((it) => it.k === 'token' && forWhom(v, it) && (sc.dark >= 0.6 || night || A.isIndoors(sc, it)) && eyeOf(it))
          .map((it) => { const { near, size } = eyeOf(it); const at = (o.lift && o.lift.get(it.id)) || it; return { id: 'olho ' + it.id, f: it.f, x: at.x, y: at.y, r: near + size / 2 + 1, c: '#7f95b8', p: 0.42, core: near + size / 2 }; }); // no escuro, dá para ver o que está ao lado
        return Object.assign(look, { veil: cover, glow, recall: sc.dark > 0 || night || indoors ? recallOf(view) : undefined, over: above(v, o.order, o.lift) });
      },
      destroy() { memory.quiet(); }
    };
  }
  const MARKS = ['open', 'show', 'hide']; // áreas que são só o que quem mestra abriu ou fechou à mão
  /* Uma marca dessas, uma regra de parede, uma altura ou um teto vale para o andar todo numa peça só. Para mexer num pedaço do mapa, ela se reparte:
     [a parte que está nas casas de has(x, y), a que fica de fora]. A que não tem casa nenhuma vem null */
  function partMark(it, has) {
    const { rects, has: own, box } = M.cellsOf(it);
    if (!box) return [null, null];
    const inside = M.areaFrom((x, y) => own(x, y) && has(x, y), box.x, box.y, box.x + box.w, box.y + box.h);
    if (!inside) return [null, it];
    const out = V.cutText(V.textOf(rects), inside);
    return out ? [Object.assign({}, it, M.cellsFrom(inside)), Object.assign({}, it, { id: B.newId() }, M.cellsFrom(out))] : [it, null];
  }
  // Antes de mexer num bloco, o pedaço delas que está nele vira outra peça
  function splitMarks(scene, b) {
    const inside = (x, y) => x >= b.x && y >= b.y && x < b.x + b.w && y < b.y + b.h;
    const items = scene.items.flatMap((it) => (K.isMark(it) ? partMark(it, inside).filter(Boolean) : [it]));
    return items.length === scene.items.length ? scene : Object.assign({}, scene, { items });
  }

  Object.assign(K, { createFog, fogOf, FOG: PLAIN, GROUP, MARKS, partMark, splitMarks });
})();
