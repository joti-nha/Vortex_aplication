/* =====================================================================
   VORTEX | mapas-nevoa.js
   A névoa: o que cada pessoa vê agora, o que só lembra e o que nunca viu. Cada aparelho faz a própria conta, com as regras
   de mapas-visao.js, e só o que foi explorado vai para o banco. O painel de quem mestra está em mapas-visibilidade.js.

   Os ajustes do mapa ficam em scene.fog; PLAIN diz o que vale quando falta um. Sem scene.fog a névoa está desligada.
   Quem olha (v) é { key, ids: as fichas da pessoa } ou { key, group: o grupo todo } ou { key, all: vê o mapa inteiro }.
   O que se sabe de uma casa é 0 (nunca vista), 1 (lembrada) ou 2 (à vista), sempre na altura do chão que está ali: quem olha
   de cima por uma abertura vê, e passa a lembrar, a casa do andar de baixo.
   Índice: 1 Ajustes · 2 O véu · 3 Memória · 4 Quem enxerga · 5 O que se sabe de cada casa · 6 Gravar o que foi visto
           7 Última posição · 8 Andar na névoa · 9 Para a tela
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const B = window.VORTEX_MAPAS_BANCO;
  const V = window.VORTEX_MAPAS_VISAO;
  const ART = window.VORTEX_MAPAS_ARTE;
  const K = window.VORTEX_MAPAS.kit;

  /* ---------- 1. AJUSTES ----------
     mode: 'off' | 'manual' | 'tokens' | 'explore' · memory (quem lembra): 'none' | 'each' | 'group' · absent e guest (o que vê quem
     não tem token em cena e quem só assiste): 'none' | 'group' | 'all' · live: a vista acompanha o arrasto · warn: o pincel avisa
     quem vai aparecer · color, back e image: a cor, a textura e a imagem do que nunca foi visto · tint e keep: a cor e a força do que é
     lembrado · edge: 'dots' | 'straight' · veil: a névoa na tela do mestre, em % · ghosts: marca da última posição · age: em quantas
     rodadas a memória some (0 nunca) · fade: segundos para a luz geral mudar · walls: false deixa quem joga atravessar parede ·
     cut: os circuitos de luz desligados */
  const PLAIN = { mode: 'off', memory: 'group', absent: 'group', guest: 'group', live: false, warn: true, color: '#080b12', back: 'lines', image: '', tint: '#8a8f98', keep: 35, edge: 'dots', veil: 45, ghosts: true, age: 0, fade: 3, walls: true, cut: [] };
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
    // Tudo o que vale para a conta de agora. Muda alguma parte, e ela recomeça
    let now = { key: [], n: 0 };
    let touched = 0; // sobe quando uma ficha ou a campanha muda
    let lifted = null; // tokens fora do lugar, quando a vista acompanha o arrasto
    function fresh() {
      const sc = s.scene();
      const key = [sc.items, sc.floors, sc.groups, sc.blocks, sc.layers, sc.fog, sc.dark, memory.n, touched, lifted ? Array.from(lifted.values(), (it) => it.x + ',' + it.y + ',' + it.rot).join() : ''];
      if (key.some((v, i) => v !== now.key[i])) {
        const e = M.extentOf(sc);
        const [x, y] = [Math.floor(e.x / 8) * 8, Math.floor(e.y / 8) * 8]; // de oito em oito, para não recomeçar a cada casa pintada na beira
        const [X, Y] = [Math.ceil((e.x + e.w) / 8) * 8, Math.ceil((e.y + e.h) / 8) * 8];
        const hidden = new Set(sc.layers.filter((l) => l.hidden).map((l) => l.id));
        now = { key, n: now.n + 1, scene: sc, set: fogOf(sc), box: { x, y, w: X - x, h: Y - y }, secret: (it) => it.hidden || hidden.has(it.l), states: new Map(), masks: new Map(), sight: new Map(), viewers: new Map(), tops: new Map(), levels: null };
        now.items = lifted ? K.ride(sc.items.map((it) => lifted.get(it.id) || it)) : sc.items;
      }
      return now;
    }
    // Os itens de cada altura, já separados pelo que interessa aqui
    function levelsNow() {
      const q = fresh();
      if (q.levels) return q.levels;
      const order = new Map(q.scene.floors.map((f) => [f.id, f.order]));
      const levels = new Map();
      const at = (o) => { if (!levels.has(o)) levels.set(o, { order: o, bars: [], lights: [], marks: [], eyes: [], floors: M.stackOf(q.scene, o).filter((f) => f.order === o) }); return levels.get(o); };
      q.scene.floors.forEach((f) => at(f.order));
      q.items.forEach((it) => {
        const o = order.get(it.f);
        if (o === undefined || (it.k === 'area' && it.off)) return;
        const l = levels.get(o);
        if (it.k === 'area' && MARKS.includes(it.t)) { l.marks.push(it); return; }
        if (it.k === 'door') { l.bars.push(it); return; } // porta escondida é parede para quem joga
        if (q.secret(it) && !hero(it)) return;
        const d = M.defOf(it);
        if (it.k === 'wall' || it.k === 'area' || (d && d.tall)) l.bars.push(it);
        if (it.k === 'light' || (d && d.light)) l.lights.push(it);
        if (it.k === 'token' || it.eye) l.eyes.push(it);
      });
      q.levels = levels;
      return levels;
    }
    const orderOf = (it) => { const f = s.scene().floors.find((q) => q.id === it.f); return f ? f.order : 0; };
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
      return { x: it.x, y: it.y, size: it.k === 'token' ? it.size || 1 : 1, near: near === undefined ? 1 : near, span: open, turn: open ? ((headingOf(it) + 90) * Math.PI) / 180 : 0 };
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

    /* ---------- 5. O QUE SE SABE DE CADA CASA ---------- */
    const fields = new Map(); // altura: o campo dela, a luz e o que cada olho já viu nele
    const sameList = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
    function fieldAt(order) {
      const q = fresh();
      const l = levelsNow().get(order);
      const parts = l.floors.map((f) => f.rows);
      let got = fields.get(order);
      if (!got || got.turn !== q.n) {
        if (!got || !sameList(got.parts, parts) || !sameList(got.bars, l.bars) || !K.same(got.box, q.box)) {
          got = { parts, bars: l.bars, box: q.box, f: V.fieldOf(parts.length ? (parts.length > 1 ? M.overlay(parts) : parts[0]) : [], l.bars, q.box), eyes: new Map(), key: null, lit: null };
          fields.set(order, got);
        }
        const rig = M.rigOf(q.scene);
        const day = q.scene.dark < 0.999;
        const { gloom } = got.f;
        const dimmed = (p) => gloom && gloom[V.spotIn(q.box, Math.floor(p.x), Math.floor(p.y))] === 1; // luz dentro de uma área de escuridão não acende
        const lamps = M.lampsOf(l.lights, rig).filter((p) => p.gloom || !dimmed(p)).concat(M.carried(rig, l.floors.map((f) => f.id), undefined, lifted).filter((p) => !q.secret(p.by) || hero(p.by)));
        const key = [day].concat(lamps.map((p) => [p.x, p.y, p.r, p.span, p.span ? p.turn : '', p.anim, p.gloom].join())).join('|');
        if (got.key !== key) {
          // a luz que gira conta como acesa em volta toda, e o holofote, no que ele varre: ninguém some e aparece com a animação
          const steady = lamps.map((p) => ({ x: p.x, y: p.y, r: p.r, dark: p.gloom, turn: p.turn, span: p.anim === 'giro' ? 0 : p.span && p.anim === 'holofote' ? p.span + Math.PI / 2 : p.span }));
          Object.assign(got, { key, lit: V.lightOf(got.f, day, steady), eyes: new Map() });
        }
        got.turn = q.n;
      }
      return got;
    }
    // A altura do chão que aparece em cada casa para quem olha daqui, ou null quando é sempre a mesma
    function topOf(order) {
      const q = fresh();
      if (q.tops.has(order)) return q.tops.get(order);
      const stack = order > 0 ? M.stackOf(q.scene, order).filter((f) => f.order > 0) : [];
      let top = null;
      if (stack.length) {
        const { x: x0, y: y0, w, h } = q.box;
        top = new Int8Array(w * h);
        stack.forEach((f) => {
          const b = M.paintedIn(f.rows);
          if (b) for (let y = Math.max(b.y0, y0); y < Math.min(b.y1, y0 + h); y++) for (let x = Math.max(b.x0, x0), line = f.rows[y]; x < Math.min(b.x1, x0 + w); x++) if (line[x] !== M.EMPTY) top[(y - y0) * w + x - x0] = f.order;
          if (!f.bg) return;
          const [a, c, d, e] = M.bgBox(q.scene, f).map(Math.round);
          for (let y = Math.max(c, y0); y < Math.min(c + e, y0 + h); y++) for (let x = Math.max(a, x0); x < Math.min(a + d, x0 + w); x++) if (M.inScope(q.scene, f, x, y)) top[(y - y0) * w + x - x0] = f.order;
        });
      }
      q.tops.set(order, top);
      return top;
    }
    // O que um olho vê, repartido pela altura do chão de cada casa: { altura: conjunto }
    function sightOf(eye, order) {
      const at = fieldAt(order);
      const key = [eye.x, eye.y, eye.size, eye.near, eye.span, eye.turn].join();
      if (!at.eyes.has(key)) {
        if (at.eyes.size > 80) at.eyes.clear();
        const all = V.see(at.f, eye, at.lit, V.emptySet(at.box));
        const top = topOf(order);
        const parts = { [order]: all };
        if (top) all.forEach((v, i) => { if (!v || top[i] === order) return; (parts[top[i]] = parts[top[i]] || V.emptySet(at.box))[i] = 1; all[i] = 0; });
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
    function stateOf(v, order) {
      const q = fresh();
      const key = v.key + '~' + order;
      if (q.states.has(key)) return q.states.get(key);
      const out = V.emptySet(q.box);
      if (v.all) out.fill(2);
      else {
        if (q.set.mode === 'tokens' || q.set.mode === 'explore') {
          const known = remembers(q.set) && v.key !== 'none' ? knownBy(v, order) : null;
          const seen = seenBy(v, order);
          for (let i = 0; i < out.length; i++) out[i] = seen[i] ? 2 : known && known[i] ? 1 : 0;
        }
        const marks = (levelsNow().get(order) || { marks: [] }).marks.filter((it) => !it.to || v.group || v.ids.includes(it.to));
        const put = (t, fn) => marks.filter((it) => it.t === t && !(t === 'hide' && it.to && v.group)).forEach((it) => M.cellsOf(it).rects.forEach(([x, y, w, h]) => { for (let b = y; b < y + h; b++) for (let a = x; a < x + w; a++) { const i = V.spotIn(q.box, a, b); if (i >= 0) out[i] = fn(out[i]); } }));
        if (v.key !== 'none') put('open', (was) => (q.set.mode === 'manual' ? 2 : Math.max(was, 1)));
        put('show', () => 2);
        put('hide', () => 0);
      }
      q.states.set(key, out);
      return out;
    }
    // O mesmo para quem olha de uma altura: cada casa pela do chão que aparece nela. only: só esta altura
    function maskOf(v, order, only) {
      const q = fresh();
      const top = only ? null : topOf(order);
      if (!top) return stateOf(v, order);
      const key = v.key + '~' + order;
      if (!q.masks.has(key)) {
        const out = V.emptySet(q.box);
        const parts = {};
        for (let i = 0; i < out.length; i++) out[i] = (parts[top[i]] || (parts[top[i]] = stateOf(v, top[i])))[i];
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
    const own = (v, it) => it.k === 'token' && (belongs(v, it) || (!v.all && !it.foe && forWhom(v, it)) || (v === viewer('me') && !s.gm && it.by === s.me));
    const spotted = (v, it, min) => (it.k === 'area' ? K.areaSeen(it, v.group || v.all ? null : v.ids) : it.k === 'token' && fresh().secret(it) ? belongs(v, it) : !isOn() || v.all || own(v, it) || V.shows(stateOf(v, orderOf(it)), fresh().box, it, min || 2));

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
          for (let i = 0; i < path.length - 1; i += step) { const got = sightOf(Object.assign({}, eye, { x: path[i][0] + dx, y: path[i][1] + dy }), orderOf(it))[l.order]; if (got) V.addSet(out, got); }
        });
        const known = q.set.age ? freshOf(v.ids[0] || GROUP, l.order) : knownBy(v, l.order);
        let news = false;
        for (let i = 0; i < out.length; i++) if (out[i] && known[i]) out[i] = 0; else if (out[i]) news = true;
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

    /* ---------- 7. ÚLTIMA POSIÇÃO ----------
       Onde cada um viu por último quem saiu da vista. A marca some quando o lugar volta a ser visto. Fica só neste aparelho */
    const last = new Map(); // quem olha: Map(id do token: { it, order, n })
    function follow(v) {
      if (!last.has(v.key)) last.set(v.key, new Map());
      const seen = last.get(v.key);
      const q = fresh();
      if (seen.n === q.n) return seen;
      seen.n = q.n;
      const here = new Map(q.items.filter((it) => it.k === 'token').map((it) => [it.id, it]));
      here.forEach((it, id) => { if (own(v, it) || q.secret(it)) seen.delete(id); else if (spotted(v, it)) seen.set(id, { it, order: orderOf(it), on: false }); else if (seen.has(id)) seen.get(id).on = true; });
      seen.forEach((g, id) => { if (!here.has(id) || (g.on && V.shows(stateOf(v, g.order), q.box, g.it, 2))) seen.delete(id); });
      return seen;
    }
    // O que fica por cima da névoa, visto de uma altura: as marcas e o token da própria pessoa quando nem ele enxerga onde está
    function above(v, order, lift) {
      if (v.all) return [];
      const { box, items } = fresh();
      const top = topOf(order);
      const shows = (o, it) => o === order || Boolean(top && top[V.spotIn(box, Math.floor(it.x), Math.floor(it.y))] === o);
      const marks = setNow().ghosts ? Array.from(follow(v).values()).filter((g) => g.on && shows(g.order, g.it)).map((g) => ({ it: g.it, alpha: 0.45 })) : [];
      return marks.concat(items.filter((it) => own(v, it) && spotted(v, it)).map((it) => (lift && lift.get(it.id)) || it).filter((it) => shows(orderOf(it), it) && !V.shows(stateOf(v, orderOf(it)), box, it, 2)).map((it) => ({ it, alpha: 1 })));
    }

    /* ---------- 8. ANDAR E PINTAR NA NÉVOA ----------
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
      if (known[spot(to)] && V.walk(f, it, to, (i) => known[i] > 0 && inside(i))) return to;
      const n = Math.max(Math.abs(to.x - it.x), Math.abs(to.y - it.y));
      let at = { x: it.x, y: it.y };
      for (let i = 1; i <= Math.round(n); i++) {
        const next = { x: it.x + Math.round(((to.x - it.x) * i) / n), y: it.y + Math.round(((to.y - it.y) * i) / n) };
        if (spot(next) !== spot(at) && !V.steps(f, spot(at), spot(next))) break;
        at = next;
      }
      return at.x === it.x && at.y === it.y ? null : at;
    }

    // As casas de um texto repartidas pela altura do chão que aparece em cada uma, para quem olha daqui: { altura: texto }
    function split(text, order) {
      const top = topOf(order);
      if (!top) return { [order]: text };
      const { box } = fresh();
      const sets = {};
      V.fillSet(V.emptySet(box), box, V.rectsIn(text), 1).forEach((v, i) => { if (v) (sets[top[i]] = sets[top[i]] || V.emptySet(box))[i] = 1; });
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

    /* ---------- 9. PARA A TELA ---------- */
    // De que andar alguém olha: o do token dele ou, para quem não tem, o da maior parte do grupo. '' deixa valer o que o mestre mostra. now: onde está
    function homeOf(who, now) {
      if (!isOn()) return '';
      const v = viewer(who);
      const party = seers().map((q) => q.it.f);
      const mine = v.ids.length ? allEyes().filter((it) => v.ids.includes(it.char)).map((it) => it.f) : v.group ? party : [];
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
      // Quem está vendo um token agora, pelas fichas
      watchers: (it) => seers().filter((q) => q.id !== it.char && spotted(viewer(q.id), it)),
      sees: (it, who, min) => spotted(viewer(who || 'me'), it, min),
      // O que o pintor precisa. o: { who: 'me' ou por quem se olha, order, only, gm: a tela de quem mestra, com a névoa do grupo por cima, lift, slot: qual das telas }
      frame(o) {
        const set = setNow();
        lifted = o.lift && o.lift.size && set.live ? o.lift : null;
        const v = o.gm ? TEAM : viewer(o.who);
        const look = o.gm ? {} : { sees: (it) => spotted(v, it), own: (it) => belongs(v, it) };
        if (set.mode === 'off') return look;
        if (remembers(set)) memory.listen();
        const view = { box: fresh().box, state: o.gm ? maskForGM(o.order, o.only) : maskOf(v, o.order, o.only), gm: o.gm, set };
        const veil = veilOf(o.slot || (o.gm ? 'gm' : 'main'));
        const cover = (c, area, side, place) => veil(c, view, area, side, place);
        if (o.gm) return { veil: set.veil ? cover : undefined };
        if (v.all) return look;
        const night = levelsNow().get(o.order).bars.some((it) => it.t === 'dark');
        const glow = s.scene().dark < 0.6 && !night ? [] : allEyes().filter((it) => it.k === 'token' && forWhom(v, it) && eyeOf(it))
          .map((it) => { const { near, size } = eyeOf(it); const at = (o.lift && o.lift.get(it.id)) || it; return { id: 'olho ' + it.id, f: it.f, x: at.x, y: at.y, r: near + size / 2 + 1, c: '#7f95b8', p: 0.42, core: near + size / 2 }; }); // no escuro, dá para ver o que está ao lado
        return Object.assign(look, { veil: cover, glow, recall: s.scene().dark > 0 || night ? recallOf(view) : undefined, over: above(v, o.order, o.lift) });
      },
      destroy() { memory.quiet(); }
    };
  }
  const MARKS = ['open', 'show', 'hide']; // áreas que são só o que quem mestra abriu ou fechou à mão
  // Uma marca dessas, ou uma regra de parede, vale para o andar todo numa peça só. Antes de mexer num bloco, o pedaço dela que está nele vira outra peça
  function splitMarks(scene, b) {
    const box = V.textOf([[b.x, b.y, b.w, b.h]]);
    const items = scene.items.flatMap((it) => {
      if (!K.isMark(it)) return [it];
      const all = V.textOf(M.cellsOf(it).rects);
      const out = V.cutText(all, box);
      const inside = out && V.cutText(all, out);
      return inside ? [Object.assign({}, it, M.cellsFrom(inside)), Object.assign({}, it, { id: B.newId() }, M.cellsFrom(out))] : [it];
    });
    return items.length === scene.items.length ? scene : Object.assign({}, scene, { items });
  }

  Object.assign(K, { createFog, fogOf, FOG: PLAIN, GROUP, MARKS, splitMarks });
})();
