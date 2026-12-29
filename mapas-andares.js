/* =====================================================================
   VORTEX | mapas-andares.js
   Os andares no editor, como a janela de camadas de um aplicativo de desenho: cada andar é uma
   linha, com olho, trava e uma alça para arrastar, e cada estrutura é uma pasta com os andares
   dela. Um andar só existe quando a pessoa põe, e vale para o mapa inteiro ou para uma estrutura.
   As contas (contorno, pilha, moldura) são do mapas-motor.js, seção 4.
   Só é baixado quando alguém abre a aba Mapas (quem pede é o mapas.js).
   Índice: 1 Consultas · 2 Andares · 3 Estruturas · 4 Contorno no mapa · 5 Lista · 6 Painel
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const B = window.VORTEX_MAPAS_BANCO;
  const K = window.VORTEX_MAPAS.kit;
  const A = window.VORTEX_MAPAS_ALTURA;
  const { ctx, h, fail, run, icon, button, primary, ghost, iconButton, field, numberInput, slider, select, check, row, segmented, group, swatches, ask, actButton: act } = K;
  const { clamp, EMPTY } = M;

  const COLORS = ['#f0b85a', '#63d6e8', '#5fd38a', '#ff6b5e', '#b57bff', '#ff8ac0', '#7f9cff', '#c9d36a']; // dos contornos
  const structColor = (groups) => COLORS.find((c) => !groups.some((g) => g.color === c)) || COLORS[groups.length % COLORS.length]; // a primeira que ninguém usa
  const WHOLE = 'Mapa inteiro';
  const TRACERS = ['struct', 'grow', 'shrink', 'haul']; // Contornar, Somar, Tirar e Mover
  const cellOf = (it) => [Math.floor(it.x), Math.floor(it.y)];
  const put = (list, id, patch) => list.map((x) => (x.id === id ? Object.assign({}, x, patch) : x));
  const listed = (names) => names.join(', ').replace(/, ([^,]*)$/, ' e $1');

  // O nome de uma estrutura ou de um bloco, em cima do canto de cima do risco dele. px: um pixel da tela, em casas
  function plate(c, px, text, color, x, y) {
    c.save();
    c.translate(x, y);
    c.scale(px, px);
    c.font = '700 13px Figtree, system-ui, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle';
    const w = c.measureText(text).width + 14;
    c.fillStyle = 'rgba(8, 12, 18, 0.85)'; c.fillRect(0, -23, w, 21);
    c.fillStyle = color; c.fillRect(0, -23, 3, 21);
    c.fillStyle = '#ffffff'; c.fillText(text, 8, -12);
    c.restore();
  }

  /* ed: o que o editor empresta: { opt, kind, me, scene(), floor(), goFloor(id), save(mudança), tool(), setTool(id), planOf(andar, caixa),
     keep(caixa, estrutura), preview(id, mudança), redraw(), refresh(), openPanel() }.
     As contas são feitas numa cópia do estado, { floors, items, groups, shown }, e save() grava só a diferença.
     O mapa está no espaço de trabalho: as linhas de um andar vão muito além dos blocos, e por isso cada conta olha só onde há algo. */
  function createFloors(ed) {
    const { opt } = ed;
    let picked = ''; // estrutura escolhida na lista. Sem ela, vale o andar que se vê
    let drag = ''; // andar que está sendo arrastado na lista
    const closed = new Set(); // pastas recolhidas

    /* ---------- 1. CONSULTAS ---------- */
    const state = () => { const { floors, items, groups, shown } = ed.scene(); return { floors, items, groups, shown }; };
    const groupBy = (id) => ed.scene().groups.find((g) => g.id === id) || null;
    const floorBy = (id) => ed.scene().floors.find((f) => f.id === id);
    const folderName = (gid) => (gid ? groupBy(gid).name : WHOLE);
    const baseIn = (st, gid) => (gid ? st.groups.find((g) => g.id === gid).base || 0 : 0); // a altura em que a estrutura se apoia
    const floorsIn = (st, gid) => st.floors.filter((f) => (f.g || '') === gid).sort((a, b) => b.order - a.order); // do mais alto ao mais baixo
    const floorsOf = (gid) => floorsIn(ed.scene(), gid);
    const wholeAt = (st, order) => st.floors.find((f) => !f.g && f.order === order) || null;
    const under = (gid) => wholeAt(ed.scene(), baseIn(ed.scene(), gid)) || M.ground(ed.scene()); // o chão em que a estrutura se apoia
    const frame = () => M.sizeOf(ed.floor());
    const blank = () => { const { cols, rows } = frame(); return M.emptyRows(cols, rows); };
    const areaFor = (gid) => { const { cols, rows } = frame(); return M.areaOf(gid ? groupBy(gid).area : '0,0,' + cols + ',' + rows); };
    // O contorno das casas em que test(x, y) é verdade. texts: os contornos em que elas podem estar
    const areaFrom = (test, ...texts) => { const q = M.areaOf(texts.filter(Boolean).join(';')).box; return q ? M.areaFrom(test, q.x, q.y, q.x + q.w, q.y + q.h) : ''; };
    const chosen = () => { if (picked && !groupBy(picked)) picked = ''; return picked ? groupBy(picked) : null; };
    const pick = (gid) => { picked = gid; if (gid) closed.delete(gid); };

    /* ---------- 2. ANDARES ---------- */
    // A ordem de uma pasta: ids do mais alto ao mais baixo. Numa estrutura, '' marca o chão em que ela se apoia
    function seqOf(st, gid) {
      const ids = floorsIn(st, gid).map((f) => f.id);
      if (gid) ids.splice(floorsIn(st, gid).filter((f) => f.order > baseIn(st, gid)).length, 0, '');
      return ids;
    }
    // Dá a cada andar da pasta a altura do lugar dele na ordem. Sem seq, só fecha os vãos
    function arrange(st, gid, seq) {
      const ids = seq || seqOf(st, gid);
      const top = ids.indexOf(gid ? '' : M.ground(st).id) + baseIn(st, gid);
      return Object.assign({}, st, { floors: st.floors.map((f) => { const i = ids.indexOf(f.id); return i < 0 ? f : M.raise(f, top - i); }) });
    }
    // Grava. Estrutura apoiada num andar do mapa inteiro sobe e desce junto com ele
    function save(st) {
      const was = ed.scene();
      const moved = new Map();
      st.groups.forEach((g) => {
        const f = g.base && wholeAt(was, g.base);
        if (!f) return;
        const now = st.floors.find((x) => x.id === f.id && !x.g);
        const base = Math.max(0, now ? now.order : g.base - 1);
        if (base !== g.base) moved.set(g.id, base - g.base);
      });
      ed.save(moved.size ? Object.assign({}, st, {
        groups: st.groups.map((g) => (moved.has(g.id) ? Object.assign({}, g, { base: g.base + moved.get(g.id) }) : g)),
        floors: st.floors.map((f) => (moved.has(f.g) ? M.raise(f, f.order + moved.get(f.g)) : f))
      }) : st);
    }
    const room = (n) => { if (ed.scene().floors.length + n > M.MAX_FLOORS) throw fail('Um mapa vai até ' + M.MAX_FLOORS + ' andares, somando os das estruturas.'); };
    const copies = (items, f) => items.map((it) => Object.assign({}, it, { id: B.newId(), f, by: ed.me }));

    // Uma construção que ganha um andar leva o teto para ele. low e high: o andar em que ele estava e o novo
    const raised = (items, low, high, has) => items.flatMap((it) => { if (!A.isRoof(it) || it.f !== low) return [it]; const [up, stays] = K.partMark(it, has); return [up && Object.assign({}, up, { f: high }), stays].filter(Boolean); });
    // Andar novo em cima (dir 1) ou embaixo (dir -1) de todos os da pasta
    function add(gid, dir) {
      room(1);
      const st = state();
      const list = floorsOf(gid);
      const edge = list.reduce((n, f) => (dir > 0 ? Math.max(n, f.order) : Math.min(n, f.order)), baseIn(st, gid));
      const near = list.find((f) => f.order === edge) || under(gid);
      const area = areaFor(gid);
      const made = born(near, area, dir);
      const f = { id: B.newId(), name: M.autoName(edge + dir), order: edge + dir, bg: '', rows: made.rows, ox: near.ox || 0, oy: near.oy || 0 };
      if (gid) f.g = gid;
      pick('');
      closed.delete(gid);
      const roofed = dir > 0 && opt.birth !== 'blank';
      ed.save({ floors: st.floors.concat(f), items: (roofed ? raised(st.items, near.id, f.id, area.has) : st.items).concat(copies(made.items, f.id)) });
      ed.goFloor(f.id);
    }
    // Como um andar nasce: vazio, igual ao vizinho ou só com as paredes de fora dele
    function born(near, area, dir) {
      if (opt.birth === 'blank') return { rows: blank(), items: [] };
      const rows = M.within(blank(), near.rows, area.has);
      const items = ed.scene().items.filter((it) => it.f === near.id && it.k !== 'token' && it.k !== 'entry' && !A.isRoof(it)).map((it) => within(it, area.has)).filter(Boolean);
      return opt.birth === 'copy' ? { rows, items } : M.shellOf(rows, items, area, dir > 0);
    }
    // Uma peça que cabe em has(x, y), ou null. De uma marca, só as casas que estão ali
    const within = (it, has) => (K.isMark(it) ? K.partMark(it, has)[0] : has(...cellOf(it)) ? it : null);
    const solid = (items) => items.filter((it) => !K.isMark(it)).length;
    // Tira andares com tudo o que há neles. O que estava em cima desce para não ficar um vão
    function drop(st, ids) {
      const gone = st.floors.filter((f) => ids.has(f.id));
      let now = Object.assign({}, st, { floors: st.floors.filter((f) => !ids.has(f.id)), items: st.items.filter((it) => !ids.has(it.f)) });
      const shown = gone.find((f) => f.id === st.shown);
      if (shown) now.shown = nearest(now, shown).id;
      new Set(gone.map((f) => f.g || '')).forEach((gid) => { now = arrange(now, gid); });
      return now;
    }
    // O andar mais perto de um que saiu: da mesma pasta, ou do mapa inteiro
    const nearest = (st, f) => st.floors.filter((x) => !x.g || x.g === f.g).sort((a, b) => Math.abs(a.order - f.order) - Math.abs(b.order - f.order) || Boolean(b.g) - Boolean(a.g))[0];
    async function erase(id) {
      const f = floorBy(id);
      const full = M.paintedIn(f.rows) || f.bg || ed.scene().items.some((it) => it.f === id);
      if (full && !await ctx.askConfirm({ title: 'Apagar ' + f.name + '?', text: 'O andar some com tudo o que está nele. Dá para desfazer com Ctrl+Z.', ok: 'Apagar' })) return;
      const now = drop(state(), new Set([id]));
      if (ed.floor().id === id) ed.goFloor(nearest(now, f).id);
      save(now);
    }
    function copy(f) { // a cópia entra logo em cima. Os tokens não são copiados: cada personagem é um só
      room(1);
      const st = state();
      const id = B.newId();
      const seq = seqOf(st, f.g || '');
      seq.splice(seq.indexOf(f.id), 0, id);
      const twin = Object.assign({}, f, { id, name: f.name === M.autoName(f.order) ? f.name : ('Cópia de ' + f.name).slice(0, 40) });
      save(arrange(Object.assign({}, st, { floors: st.floors.concat(twin), items: raised(st.items, f.id, id, () => true).concat(copies(st.items.filter((it) => it.f === f.id && it.k !== 'token' && !A.isRoof(it)), id)) }), f.g || '', seq));
      ed.goFloor(id);
    }
    // O andar logo abaixo na pasta. O mais baixo de uma estrutura fica em cima do chão em que ela se apoia
    function belowOf(f) {
      const seq = seqOf(ed.scene(), f.g || '');
      const next = seq[seq.indexOf(f.id) + 1];
      return next === '' ? under(f.g) : next ? floorBy(next) : null;
    }
    // Junta com o de baixo: o que este andar cobre some, e o que ele tem fica por cima
    function merge(f) {
      const st = state();
      const low = belowOf(f);
      const bare = (x, y) => { const c = M.cellAt(f.rows, x, y); return c === '' || c === EMPTY; }; // onde o de baixo continua à vista
      const picture = f.bg && !low.bg ? { bg: f.bg, bgAt: M.bgBox(ed.scene(), f), bgTurn: f.bgTurn || 0, bgFlip: Boolean(f.bgFlip) } : {};
      const now = Object.assign({}, st, {
        floors: put(st.floors.filter((x) => x !== f), low.id, Object.assign({ rows: M.overlay([low.rows, f.rows]) }, picture)),
        items: st.items.map((it) => (it.f === f.id ? Object.assign({}, it, { f: low.id }) : it.f !== low.id || it.k === 'token' ? it : within(it, bare))).filter(Boolean),
        shown: st.shown === f.id ? low.id : st.shown
      });
      ed.goFloor(low.id);
      save(arrange(now, f.g || ''));
      ctx.toast(f.name + ' agora faz parte de ' + low.name + '.');
    }
    function clear(f) {
      const st = state();
      ed.save({ floors: put(st.floors, f.id, { rows: blank(), bg: '', bgAt: undefined }), items: st.items.filter((it) => it.f !== f.id || it.k === 'token') });
      ctx.toast(f.name + ' está vazio. Desfazer traz tudo de volta.');
    }

    // Deixa num andar só o que está em has(x, y). Peça de fora some; token volta para o Térreo. Devolve { st, cells, pieces }: o que saiu
    function trim(st, id, has) {
      const f = st.floors.find((x) => x.id === id);
      const rows = M.within(blank(), f.rows, has);
      const fall = (it) => Object.assign({}, it, { f: M.ground(st).id, x: clamp(it.x, 0.5, rows[0].length - 0.5), y: clamp(it.y, 0.5, rows.length - 0.5) });
      const items = st.items.map((it) => (it.f !== id ? it : within(it, has) || (it.k === 'token' ? fall(it) : null))).filter(Boolean);
      return { st: Object.assign({}, st, { floors: put(st.floors, id, { rows }), items }), cells: M.filled(f.rows) - M.filled(rows), pieces: solid(st.items) - solid(items) };
    }
    // Uma mudança que pode deixar algo de fora. make() devolve { st, cells, pieces }: perder peças pede confirmação, e casas pintadas, só um aviso
    async function attempt(title, make) {
      const { cells, pieces } = make();
      const lost = listed([cells > 0 && ctx.plural(cells, 'casa pintada', 'casas pintadas'), pieces > 0 && ctx.plural(pieces, 'peça', 'peças')].filter(Boolean));
      if (pieces && !await ctx.askConfirm({ title, text: 'Fica de fora: ' + lost + '. Dá para desfazer com Ctrl+Z.', ok: 'Continuar' })) { ed.refresh(); return; }
      save(make().st); // enquanto a pergunta esperava, a mesa pode ter mudado
      if (lost && !pieces) ctx.toast('Ficou de fora: ' + lost + '. Desfazer traz de volta.');
    }
    // Põe um andar noutro lugar da lista: outra altura, outra pasta ou as duas. at: posição na ordem da pasta, já sem ele
    function place(id, gid, at) {
      const make = () => {
        const f = floorBy(id);
        const seq = seqOf(ed.scene(), gid).filter((x) => x !== id);
        seq.splice(at, 0, id);
        if ((f.g || '') === gid) return { st: arrange(state(), gid, seq), cells: 0, pieces: 0 };
        const out = gid ? trim(state(), id, areaFor(gid).has) : { st: state(), cells: 0, pieces: 0 };
        out.st = arrange(arrange(Object.assign({}, out.st, { floors: put(out.st.floors, id, { g: gid || undefined }) }), f.g || ''), gid, seq);
        return out;
      };
      closed.delete(gid);
      return attempt('Passar ' + floorBy(id).name + ' para ' + folderName(gid) + '?', make);
    }
    // A quem o andar vale, sem arrastar: ele entra na outra pasta na altura mais perto da que tinha
    function assign(f, gid) {
      const st = ed.scene();
      const seq = seqOf(st, gid);
      const zero = seq.indexOf(gid ? '' : M.ground(st).id);
      const base = baseIn(st, gid);
      return place(f.id, gid, f.order >= base || base ? clamp(zero + base - f.order + 1, 0, zero) : Math.min(zero + base - f.order, seq.length));
    }
    function step(id, dir) { // setas do teclado na alça
      const f = floorBy(id);
      const seq = seqOf(ed.scene(), f.g || '');
      const to = seq.indexOf(id) - dir;
      if (to < 0 || to >= seq.length || (dir < 0 && f.g && baseIn(ed.scene(), f.g) && seq[to] === '')) return null;
      return place(id, f.g || '', to);
    }
    // Anda com tudo o que há no andar, sem mexer nos outros
    function shift(f, dx, dy) {
      const { cols, rows } = frame();
      const go = (it) => (it.f === f.id ? Object.assign({}, it, { x: it.x + dx, y: it.y + dy }) : it);
      return attempt('Mover o que há em ' + f.name + '?', () => {
        const st = state();
        const now = floorBy(f.id);
        const moved = M.reframe({ rows: now.rows, items: [] }, cols, rows, dx, dy).rows;
        const [x, y, w, hh] = M.bgBox(ed.scene(), now);
        const out = trim(Object.assign({}, st, { floors: put(st.floors, f.id, Object.assign({ rows: moved }, now.bg && { bgAt: [x + dx, y + dy, w, hh] })), items: st.items.map(go) }), f.id, areaFor(f.g || '').has);
        out.cells += M.filled(now.rows) - M.filled(moved);
        return out;
      });
    }
    function align(f) {
      const seq = seqOf(ed.scene(), f.g || '');
      const at = seq.indexOf(f.id);
      const by = [seq[at + 1], seq[at - 1]].filter((id) => id !== undefined).map((id) => M.alignStairs(ed.scene(), f, id ? floorBy(id) : under(f.g))).find(Boolean);
      if (!by) throw fail('Não achei escada, elevador ou buraco neste andar que combine com o andar de cima ou de baixo.');
      if (by[0] || by[1]) return shift(f, by[0], by[1]);
      ctx.toast('As escadas já estão alinhadas.');
      return null;
    }

    /* ---------- 3. ESTRUTURAS ---------- */
    const patch = (g, p) => ed.save({ groups: put(ed.scene().groups, g.id, p) });
    function freeName(name) { // sem repetir o de outra estrutura
      const taken = (text) => ed.scene().groups.some((g) => g.name === text);
      let text = name || 'Estrutura 1';
      for (let n = 2; taken(text); n++) text = (name || 'Estrutura') + ' ' + n;
      return text;
    }
    // base: a altura do andar do mapa inteiro em que ela se apoia
    function newGroup(name, area, base) {
      const g = { id: B.newId(), name: freeName(name), color: structColor(ed.scene().groups), area };
      if (base) g.base = base;
      return g;
    }
    function create(area, base, name) {
      if (!area) throw fail('Tudo isso já faz parte de outra estrutura.');
      const g = newGroup(name || '', area, base);
      ed.save({ groups: ed.scene().groups.concat(g) });
      pick(g.id);
      ed.setTool('select');
      ed.openPanel();
      if (ed.scene().groups.length === 1) ctx.toast(g.name + ' está na lista. Os andares dela entram em Novo andar.'); // na primeira vez
    }
    async function erasePile(gid) {
      const g = groupBy(gid);
      const n = floorsOf(gid).length;
      if (n && !await ctx.askConfirm({ title: 'Apagar ' + g.name + '?', text: 'Somem o contorno e ' + (n > 1 ? 'os ' + n + ' andares dela' : 'o andar dela') + '. O que está pintado no Térreo continua. Dá para desfazer com Ctrl+Z.', ok: 'Apagar' })) return;
      if (ed.floor().g === gid) ed.goFloor(under(gid).id);
      const now = drop(state(), new Set(floorsOf(gid).map((f) => f.id)));
      pick('');
      save(Object.assign(now, { groups: now.groups.filter((x) => x.id !== gid) }));
    }
    // Troca o contorno num estado. Os andares dela perdem o que ficou de fora
    function outline(st, gid, area) {
      const out = { st: Object.assign({}, st, { groups: put(st.groups, gid, { area }) }), cells: 0, pieces: 0 };
      floorsIn(st, gid).forEach((f) => { const cut = trim(out.st, f.id, M.areaOf(area).has); out.st = cut.st; out.cells += cut.cells; out.pieces += cut.pieces; });
      return out;
    }
    function reshape(g, area) {
      if (!area) throw fail(g.name + ' ficaria sem contorno. Para tirar a estrutura, use Apagar.');
      return attempt('Mudar o contorno de ' + g.name + '?', () => outline(state(), g.id, area));
    }
    // Tira estas casas das estruturas de mesma base: uma casa é de uma estrutura só. A que fica sem casa nenhuma sai do mapa
    function carve(st, area, base) {
      const cut = M.areaOf(area);
      st.groups.filter((g) => (g.base || 0) === base).forEach((g) => {
        const own = M.areaOf(g.area);
        const rest = areaFrom((x, y) => own.has(x, y) && !cut.has(x, y), g.area);
        if (!rest) { const now = drop(st, new Set(floorsIn(st, g.id).map((f) => f.id))); st = Object.assign(now, { groups: now.groups.filter((x) => x.id !== g.id) }); } else if (M.areaOf(rest).cells < own.cells) st = outline(st, g.id, rest).st;
      });
      return st;
    }
    // Os outros andares de um lugar pronto viram uma estrutura. list: [{ f: { name, order, rows... }, items }], já na moldura do mapa
    function build(st, name, area, base, list) {
      const g = newGroup(name, area, base);
      const now = carve(st, area, base);
      const { ox, oy } = ed.floor();
      const made = list.map(({ f }) => Object.assign({ bg: '' }, f, { id: B.newId(), g: g.id, ox: ox || 0, oy: oy || 0 }));
      return Object.assign({}, now, { groups: now.groups.concat(g), floors: now.floors.concat(made), items: now.items.concat(...list.map((x, i) => copies(x.items, made[i].id))) });
    }
    // O chão que cerca um contorno, para tapar o lugar de onde uma estrutura saiu
    function around(rows, { rects, has }) {
      const count = {};
      const look = (x, y) => { const c = has(x, y) ? '' : M.cellAt(rows, x, y); if (c === EMPTY || M.isFloor(c)) count[c] = (count[c] || 0) + 1; };
      rects.forEach(([x, y, w, hh]) => { for (let i = 0; i < w; i++) { look(x + i, y - 1); look(x + i, y + hh); } for (let i = 0; i < hh; i++) { look(x - 1, y + i); look(x + w, y + i); } });
      return Object.keys(count).sort((a, b) => count[b] - count[a])[0] || EMPTY;
    }
    // Leva a estrutura inteira: o contorno, os andares dela e o que há no chão em que ela se apoia
    function haul(g, dx, dy) {
      if (!dx && !dy) return;
      const st = state();
      const { cols, rows } = frame();
      const area = M.areaOf(g.area);
      const low = under(g.id);
      const slide = (from) => M.reframe({ rows: from, items: [] }, cols, rows, dx, dy).rows;
      const part = slide(M.within(blank(), low.rows, area.has));
      const hole = around(low.rows, area);
      const cleared = area.rects.reduce((out, [x, y, w, hh]) => M.fillRect(out, x, y, x + w - 1, y + hh - 1, hole), low.rows);
      const own = new Set(floorsOf(g.id).map((f) => f.id));
      const bare = (x, y) => { const c = M.cellAt(part, x, y); return c === '' || c === EMPTY; }; // onde ela não chega, no lugar novo
      const go = (it) => Object.assign({}, it, { x: it.x + dx, y: it.y + dy });
      const moved = (it) => { // o que é dela anda, e o que estava no lugar novo sai
        if (own.has(it.f)) return [go(it)];
        if (it.f !== low.id) return [it];
        const [mine, stays] = K.isMark(it) ? K.partMark(it, area.has) : area.has(...cellOf(it)) ? [it, null] : [null, it];
        return [mine && go(mine), stays && (stays.k === 'token' ? stays : within(stays, bare))].filter(Boolean);
      };
      save(Object.assign({}, st, {
        groups: put(st.groups, g.id, { area: M.shiftArea(g.area, dx, dy, cols, rows) }),
        floors: st.floors.map((f) => (own.has(f.id) ? Object.assign({}, f, { rows: slide(f.rows) }, f.bgAt && { bgAt: [f.bgAt[0] + dx, f.bgAt[1] + dy, f.bgAt[2], f.bgAt[3]] }) : f === low ? Object.assign({}, f, { rows: M.overlay([cleared, part]) }) : f)),
        items: st.items.flatMap(moved)
      }));
    }

    /* ---------- 4. CONTORNO NO MAPA ----------
       Contornar, Somar e Tirar: um clique segue as paredes, e arrastar faz um retângulo. Mover arrasta a estrutura. */
    const edges = new Map(); // contorno: o risco dele, pronto para desenhar
    function edgeOf(text) {
      if (!edges.has(text)) {
        if (edges.size > 200) edges.clear();
        const { has, box } = M.areaOf(text);
        edges.set(text, box ? M.contour(has, box.x, box.y, box.x + box.w, box.y + box.h) : new Path2D());
      }
      return edges.get(text);
    }
    // A altura do chão que aparece numa casa: a construção que se vê ali está nela
    const levelAt = (x, y) => (M.landing(ed.scene(), x, y, ed.floor().order, true) || ed.floor()).order;
    const baseAt = (x, y) => clamp(levelAt(x, y), 0, Math.max(...floorsOf('').map((f) => f.order))); // e o andar do mapa inteiro em que ela se apoia
    const plans = new Map(); // altura: { parts, rows: a planta dela, at: o que já foi seguido }
    function look(order) {
      const parts = M.stackOf(ed.scene(), order).filter((f) => f.order === order).map((f) => f.rows);
      const old = plans.get(order);
      if (old && parts.length === old.parts.length && parts.every((p, i) => p === old.parts[i])) return old;
      const now = { parts, rows: parts.length ? M.overlay(parts) : blank(), at: new Map() };
      plans.set(order, now);
      return now;
    }
    function trace(x, y, roomOnly) { // o contorno da construção em volta de uma casa, ou '' ao ar livre
      const plan = look(levelAt(x, y));
      if (!M.cellAt(plan.rows, x, y)) return '';
      const key = x + ',' + y + roomOnly;
      if (!plan.at.has(key)) { const b = M.blockAt(ed.scene(), x, y); plan.at.set(key, b ? M.buildingAt(plan.rows, x, y, roomOnly, b) : ''); }
      return plan.at.get(key);
    }
    const oneRoom = () => ed.tool() === 'shrink' || opt.trace === 'room';
    // A estrutura desta casa: a que tem andar na altura do chão que aparece ali, ou se apoia nele
    function groupAt(x, y) {
      const { floors, groups } = ed.scene();
      const [order, base] = [levelAt(x, y), baseAt(x, y)];
      return groups.slice().reverse().find((g) => M.areaOf(g.area).has(x, y) && ((g.base || 0) === base || floors.some((f) => f.g === g.id && f.order === order))) || null;
    }
    const clip = (q) => { const { cols, rows } = frame(); const [x0, y0, x1, y1] = [clamp(q.x, 0, cols), clamp(q.y, 0, rows), clamp(q.x + q.w, 0, cols), clamp(q.y + q.h, 0, rows)]; return x1 > x0 && y1 > y0 ? [x0, y0, x1 - x0, y1 - y0].join() : ''; };
    // Tira um cômodo do contorno, mas deixa as paredes que ele divide com o que fica
    function without(area, room2, order) {
      const [all, gone] = [M.areaOf(area), M.areaOf(room2)];
      const { rows } = look(order);
      const wall = (x, y) => M.isWall(M.cellAt(rows, x, y));
      const stays = (x, y) => all.has(x, y) && !gone.has(x, y);
      const shared = (x, y) => { for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (stays(x + a, y + b) && !wall(x + a, y + b)) return true; return false; };
      return areaFrom((x, y) => stays(x, y) || (all.has(x, y) && wall(x, y) && shared(x, y)), area);
    }
    const tracing = () => TRACERS.includes(ed.tool());
    const now = () => { const g = chosen(); return g ? g.id : ed.floor().g || ''; }; // a pasta em que entra o andar novo
    function begin(cell) { // o gesto que começa nesta casa
      const g = chosen();
      if (ed.tool() !== 'struct' && !g) throw fail('Escolha uma estrutura na lista de andares.');
      return { type: 'pile', mode: ed.tool(), a: cell, g };
    }
    function follow(q, cell) {
      if (q.mode === 'haul') {
        const { cols, rows } = frame();
        const { box } = M.areaOf(q.g.area);
        q.dx = clamp(cell.x - q.a.x, -box.x, cols - box.x - box.w);
        q.dy = clamp(cell.y - q.a.y, -box.y, rows - box.y - box.h);
        return;
      }
      if (!q.box && cell.x === q.a.x && cell.y === q.a.y) return;
      q.box = { x: Math.min(q.a.x, cell.x), y: Math.min(q.a.y, cell.y), w: Math.abs(q.a.x - cell.x) + 1, h: Math.abs(q.a.y - cell.y) + 1 };
      q.tag = q.box.w + ' × ' + q.box.h;
    }
    function finish(q) {
      const { x, y } = q.a;
      const g = q.g && groupBy(q.g.id);
      if (!g && q.mode !== 'struct') return null; // outra pessoa apagou a estrutura no meio do gesto
      if (q.mode === 'haul') return haul(g, q.dx || 0, q.dy || 0);
      const here = groupAt(x, y);
      if (q.mode === 'struct' && !q.box && here) { pick(here.id); ed.setTool('select'); ed.openPanel(); return null; } // já tem contorno: escolhe ela
      const area = q.box ? clip(q.box) : trace(x, y, oneRoom()) || (q.mode === 'shrink' ? clip({ x, y, w: 1, h: 1 }) : '');
      if (!area) throw fail('Aqui não há construção fechada. Escolha uma casa dentro dela, ou arraste um retângulo em volta.');
      if (q.mode === 'shrink') return reshape(g, q.box ? areaFrom((a, b) => M.areaOf(g.area).has(a, b) && !M.areaOf(area).has(a, b), g.area) : without(g.area, area, levelAt(x, y)));
      const base = q.mode === 'grow' ? g.base || 0 : baseAt(x, y);
      if (q.mode === 'struct') return create(freeOf(area, base), base);
      const now = areaFrom((a, b) => M.areaOf(g.area).has(a, b) || M.areaOf(freeOf(area, base, g)).has(a, b), g.area, area);
      if (M.areaOf(now).cells === M.areaOf(g.area).cells) throw fail('Isso já faz parte do contorno, ou é de outra estrutura.');
      return reshape(g, now);
    }
    // O que sobra de um contorno sem as casas das outras estruturas de mesma base: uma casa é de uma estrutura só
    function freeOf(area, base, mine) {
      const others = ed.scene().groups.filter((o) => o !== mine && (o.base || 0) === base).map((o) => M.areaOf(o.area));
      return others.length ? areaFrom((a, b) => M.areaOf(area).has(a, b) && !others.some((o) => o.has(a, b)), area) : area;
    }
    // Uma estrutura com o contorno de um bloco inteiro, para ele ter andares próprios. b: { name, x, y, w, h }
    function wrap(b) {
      const area = clip(b);
      const old = ed.scene().groups.find((g) => g.area === area && !g.base);
      if (!old) { create(freeOf(area, 0), 0, b.name); return; }
      pick(old.id);
      ed.refresh();
    }
    // Contornos por cima do mapa. c: contexto com uma casa por unidade; px: um pixel da tela; open: o painel Andares está aberto; q: o gesto
    function draw(c, px, open, hover, q) {
      const { groups, floors } = ed.scene();
      const { order } = ed.floor();
      const on = chosen();
      const line = (text, color, width, dash, fill, dx, dy) => {
        const path = edgeOf(text);
        c.save();
        c.translate(dx || 0, dy || 0);
        if (fill) { c.fillStyle = color; c.globalAlpha = fill; M.areaOf(text).rects.forEach((r) => c.fillRect(...r)); c.globalAlpha = 1; }
        c.lineCap = 'square';
        c.strokeStyle = 'rgba(8, 12, 18, 0.8)'; c.lineWidth = (width + 2) * px; c.stroke(path);
        c.setLineDash(dash ? [7 * px, 5 * px] : []);
        c.strokeStyle = color; c.lineWidth = width * px; c.stroke(path);
        c.restore();
      };
      groups.forEach((g) => {
        // com o painel fechado, só o limite de onde se pode pintar nesta altura
        if (!open && !(order !== (g.base || 0) && floors.some((f) => f.g === g.id && f.order === order))) return;
        const [dx, dy] = q && q.type === 'pile' && q.mode === 'haul' && q.g.id === g.id ? [q.dx || 0, q.dy || 0] : [0, 0];
        line(g.area, g.color, open && on === g ? 3 : 2, !(open && on === g), open && on === g ? 0.12 : 0, dx, dy);
        const { box } = M.areaOf(g.area);
        if (open && box) plate(c, px, g.name, g.color, box.x + dx, box.y + dy);
      });
      if (!tracing() || ed.tool() === 'haul') return;
      const area = q && q.type === 'pile' ? (q.box ? clip(q.box) : '') : hover && !q ? hoverArea(Math.floor(hover.x), Math.floor(hover.y)) : '';
      if (area) line(area, ed.tool() === 'shrink' ? '#ff6b57' : ed.tool() === 'grow' && on ? on.color : structColor(groups), 2, true, 0.18);
    }
    const hoverArea = (x, y) => (ed.tool() === 'struct' && groupAt(x, y) ? '' : trace(x, y, oneRoom()));

    /* ---------- 5. LISTA ---------- */
    let list = null; // a que está na tela
    // Botão de olho e de trava: o desenho é o do estado, e o nome, o que ele faz
    const eye = (name, hidden, fn) => iconButton(hidden ? 'eyeoff' : 'eye', (hidden ? 'Mostrar ' : 'Esconder ') + name, fn);
    const lock = (name, locked, fn) => iconButton(locked ? 'lock' : 'unlock', (locked ? 'Destravar ' : 'Travar ') + name, fn);
    const edit = (id, p) => ed.save({ floors: put(ed.scene().floors, id, p) });
    function grip(f) {
      const b = h('span', 'mp-flr__grip', icon('grip'));
      b.tabIndex = 0;
      b.setAttribute('role', 'button');
      b.setAttribute('aria-label', 'Mudar ' + f.name + ' de lugar: arraste, ou use as setas para cima e para baixo');
      b.title = 'Arraste para mudar de lugar';
      b.dataset.grip = f.id;
      b.addEventListener('pointerdown', (ev) => start(ev, f.id, b));
      b.addEventListener('keydown', (ev) => {
        const dir = { ArrowUp: 1, ArrowDown: -1 }[ev.key];
        if (!dir) return;
        ev.preventDefault();
        ev.stopPropagation();
        run(step)(f.id, dir).then(() => { const again = list.querySelector('[data-grip="' + f.id + '"]'); if (again) again.focus(); });
      });
      return b;
    }
    function floorRow(f) {
      const g = f.g ? groupBy(f.g) : null;
      const shown = ed.kind === 'table' && ed.scene().shown === f.id;
      const li = K.floorRow({
        name: f.name, plan: ed.planOf(f, g && M.areaOf(g.area).box), on: !chosen() && f.id === ed.floor().id, off: M.isHidden(ed.scene(), f),
        note: [f.name !== M.autoName(f.order) && M.autoName(f.order), ed.scene().floors.length > 1 && A.rangeText(ed.scene(), f), shown && 'na mesa', f.alpha < 1 && Math.round(f.alpha * 100) + '%'].filter(Boolean).join(' · '),
        pick() { pick(''); if (f.id === ed.floor().id) ed.refresh(); else ed.goFloor(f.id); },
        before: [eye(f.name, f.hidden, () => edit(f.id, { hidden: !f.hidden || undefined }))],
        after: [lock(f.name, f.locked, () => edit(f.id, { locked: !f.locked || undefined })), f.g || f.order ? grip(f) : h('span', 'mp-flr__grip')] // o Térreo não sai do lugar
      });
      li.dataset.floor = f.id;
      return li;
    }
    const adder = (gid, dir) => { const b = button(icon('plus'), 'mp-flr__add', () => add(gid, dir)); b.append(dir > 0 ? 'Novo andar' : 'Novo subsolo'); return h('li', '', b); };
    function baseRow(gid) { // o chão em que a estrutura se apoia aparece no meio dos andares dela, para mostrar o que fica em cima e embaixo dele
      const f = under(gid);
      const b = button(f.name, 'mp-flr__base', () => { pick(''); ed.goFloor(f.id); ed.refresh(); });
      b.append(h('small', '', 'do mapa inteiro'));
      const li = h('li', '', b);
      li.dataset.base = gid;
      return li;
    }
    function folder(gid) {
      const g = gid ? groupBy(gid) : null;
      const on = Boolean(g) && chosen() === g;
      const current = now() === gid;
      const shut = closed.has(gid);
      const n = floorsOf(gid).length;
      const twist = iconButton(shut ? 'right' : 'down', (shut ? 'Abrir ' : 'Recolher ') + folderName(gid), () => { if (shut) closed.delete(gid); else closed.add(gid); ed.refresh(); });
      twist.setAttribute('aria-expanded', String(!shut));
      const name = button('', 'mp-pile__name', () => { pick(gid); if (!g) ed.goFloor(M.ground(ed.scene()).id); ed.refresh(); ed.redraw(); });
      name.append(h('i', 'mp-pile__dot'), h('strong', '', folderName(gid)), h('small', '', n ? ctx.plural(n, 'andar', 'andares') : 'sem andares'));
      if (g) name.setAttribute('aria-pressed', String(on));
      const li = h('li', 'mp-pile' + (on ? ' is-on' : '') + (g && g.hidden ? ' is-off' : ''), h('div', 'mp-pile__head', twist, name, g && eye(g.name, g.hidden, () => patch(g, { hidden: !g.hidden || undefined }))));
      li.dataset.pile = gid;
      if (g) li.style.setProperty('--pile', g.color);
      if (!shut) li.append(h('ul', 'mp-flrs', current && adder(gid, 1), ...seqOf(ed.scene(), gid).map((id) => (id ? floorRow(floorBy(id)) : baseRow(gid))), current && !(g && g.base) && adder(gid, -1)));
      return li;
    }
    /* Arrastar um andar. As vagas são os espaços entre as linhas das pastas abertas e o pé das recolhidas; vale a mais perto do ponteiro */
    function start(ev, id, handle) {
      if (ev.button) return;
      ev.preventDefault();
      const scroller = list.parentNode;
      const own = list.querySelector('[data-floor="' + id + '"]');
      const line = h('div', 'mp-drop');
      const from = ev.clientY;
      let y = from;
      let at = null;
      let live = true;
      const slots = () => Array.from(list.querySelectorAll('[data-pile]')).flatMap((pile) => {
        const gid = pile.dataset.pile;
        const rows = Array.from(pile.querySelectorAll('[data-floor], [data-base]')).filter((r) => r !== own);
        if (!rows.length) return [{ gid, pile, index: 0, y: pile.getBoundingClientRect().bottom }];
        const last = gid && groupBy(gid).base ? rows.findIndex((r) => r.dataset.base === gid) : rows.length; // embaixo do 1º andar não se cava subsolo
        return rows.map((r, index) => ({ gid, pile, index, y: r.getBoundingClientRect().top })).concat({ gid, pile, index: rows.length, y: rows[rows.length - 1].getBoundingClientRect().bottom }).slice(0, last + 1);
      });
      const aim = () => {
        at = slots().sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y))[0];
        line.style.top = at.y - list.getBoundingClientRect().top + 'px';
        list.querySelectorAll('[data-pile]').forEach((p) => p.classList.toggle('is-target', p === at.pile));
      };
      const roll = () => { // perto da beira, a lista corre sozinha
        if (!live) return;
        const q = scroller.getBoundingClientRect();
        const push = y < q.top + 40 ? -7 : y > q.bottom - 40 ? 7 : 0;
        if (push) { scroller.scrollTop += push; aim(); }
        requestAnimationFrame(roll);
      };
      const move = (e) => {
        y = e.clientY;
        if (!drag && Math.abs(y - from) < 5) return;
        if (!drag) { drag = id; own.classList.add('is-dragging'); list.append(line); roll(); }
        aim();
      };
      const end = (e) => {
        live = false;
        handle.removeEventListener('pointermove', move);
        ['pointerup', 'pointercancel'].forEach((type) => handle.removeEventListener(type, end));
        if (!drag) return;
        drag = '';
        if (at && e.type === 'pointerup') run(place)(id, at.gid, at.index).then(ed.refresh); else ed.refresh();
      };
      handle.setPointerCapture(ev.pointerId);
      handle.addEventListener('pointermove', move);
      ['pointerup', 'pointercancel'].forEach((type) => handle.addEventListener(type, end));
    }

    /* ---------- 6. PAINEL ---------- */
    const toolB = (id, look2, text, title) => { const b = act(look2, text, title, () => ed.setTool(ed.tool() === id ? 'select' : id)); b.setAttribute('aria-pressed', String(ed.tool() === id)); return b; };
    const rename = (title, thing, fn) => act('pen', 'Nome', 'Mudar o nome', async () => { const v = await ask(title, [{ key: 'name', label: 'Nome', value: thing.name, required: true, max: 40 }]); if (v) fn(v); });
    const HINTS = {
      struct: 'Um clique dentro de uma construção segue as paredes dela. Arrastar faz um retângulo.',
      grow: 'Clique noutra construção ou arraste um retângulo. A estrutura pode juntar partes separadas.',
      shrink: 'Clique num cômodo ou arraste um retângulo sobre o que sai do contorno.',
      haul: 'Arraste a estrutura até o lugar novo. O que há nela no Térreo vai junto.'
    };
    const TOUCH = { struct: 'Toque numa construção ou arraste em volta dela', grow: 'Toque no que entra ou arraste em volta', shrink: 'Toque no que sai ou arraste em volta', haul: 'Arraste a estrutura' }; // no celular, com a gaveta fechada
    const reach = () => segmented('Um clique contorna', [['building', 'A construção'], ['room', 'Só o cômodo']], opt.trace, (v) => { opt.trace = v; });

    function forGroup(g) {
      const tool = ed.tool();
      return [
        h('h3', 'mp-sub', g.name),
        h('div', 'mp-ways', rename('Nome da estrutura', g, (v) => patch(g, v)),
          act('star', 'Guardar', 'Guardar em Salvos, com todos os andares', () => ed.keep(M.areaOf(g.area).box, groupBy(g.id))),
          act('trash', 'Apagar', 'Apagar a estrutura e os andares dela', () => erasePile(g.id))),
        group('Contorno', h('div', 'mp-ways', toolB('grow', 'plus', 'Somar', 'Somar partes ao contorno'), toolB('shrink', 'minus', 'Tirar', 'Tirar partes do contorno'), toolB('haul', 'pan', 'Mover', 'Mover a estrutura inteira')),
          (tool !== 'struct' && HINTS[tool]) || 'Os andares dela só existem dentro dele.'),
        tool === 'grow' && reach(),
        group('Cor do contorno', swatches(COLORS, COLORS.indexOf(g.color), (i) => patch(g, { color: COLORS[i] })))
      ];
    }
    function forFloor(f) {
      const { floors, groups, shown } = ed.scene();
      const now = () => floorBy(f.id);
      const fixed = !f.g && !f.order; // o Térreo é sempre do mapa inteiro
      const low = !fixed && belowOf(f);
      return [
        h('h3', 'mp-sub', f.name + (f.g ? ' · ' + folderName(f.g) : '')),
        ed.kind === 'table' && !floors.some((x) => x.id === shown && x.order === f.order) && primary('Mostrar aos jogadores', () => ed.save({ shown: f.id })),
        h('div', 'mp-ways', rename('Nome do andar', f, (v) => edit(f.id, v)),
          act('copy', 'Duplicar', 'Uma cópia logo em cima deste', () => copy(now())),
          act('merge', 'Juntar', low ? 'Juntar com ' + low.name : 'Não há andar embaixo deste', () => merge(now()), !low),
          act('clear', 'Limpar', 'Tirar tudo o que há neste andar', () => clear(now())),
          act('trash', 'Apagar', fixed ? 'O Térreo é o chão do mapa e não sai' : 'Apagar o andar', () => erase(f.id), fixed)),
        field('Opacidade: ' + Math.round((f.alpha || 1) * 100) + '%', slider(f.alpha || 1, 0.1, 1, 0.05, (v) => ed.preview(f.id, { alpha: v }), (v) => edit(f.id, { alpha: v < 1 ? v : undefined }))),
        ...K.storeyForm(ed.scene(), f, (p) => edit(f.id, p)),
        !fixed && groups.length > 0 && field('Vale para', select([['', WHOLE]].concat(groups.map((g) => [g.id, g.name])), f.g || '', (gid) => assign(now(), gid))),
        check('Ver só este andar', opt.solo, (v) => { opt.solo = v; ed.redraw(); }),
        !fixed && group('Mover o que há neste andar', h('div', 'mp-nudge', ...[['left', 'Para a esquerda', -1, 0], ['up', 'Para cima', 0, -1], ['down', 'Para baixo', 0, 1], ['right', 'Para a direita', 1, 0]].map(([look2, text, dx, dy]) => iconButton(look2, text, () => shift(now(), dx, dy))), ghost('Alinhar pelas escadas', () => align(now())))),
        ...picture(f)
      ];
    }
    function picture(f) { // imagem de fundo do andar, com a medida e o lugar dela em casas
      const box = f.bg && M.bgBox(ed.scene(), f);
      const home = M.framesOf(ed.scene())[0]; // o lugar dela conta do canto do primeiro bloco
      const from = [home.x, home.y, 0, 0];
      const side = (i, min) => numberInput(box[i] - from[i], min, 1200, 1, (v) => { const b = M.bgBox(ed.scene(), floorBy(f.id)).slice(); b[i] = Math.round(v) + from[i]; edit(f.id, { bgAt: b }); });
      return [
        group('Imagem de fundo', h('div', 'mp-two', ghost(f.bg ? 'Trocar imagem' : 'Escolher imagem', async () => { const img = await K.pickImage(2600, false); if (img) edit(f.id, { bg: img.ref, bgTurn: 0, bgFlip: false }); }), f.bg && ghost('Tirar imagem', () => edit(f.id, { bg: '', bgAt: undefined }))), 'Ela aparece onde não há chão pintado.'),
        box && row(field('Casas de largura', side(2, 1)), field('De altura', side(3, 1))),
        box && row(field('A partir da esquerda', side(0, -1100)), field('A partir de cima', side(1, -1100))),
        box && f.bgAt && ghost(f.g ? 'Encher o contorno' : 'Encher ' + (M.framesOf(ed.scene()).length > 1 ? M.blocksOf(ed.scene())[0].name : 'o mapa'), () => edit(f.id, { bgAt: undefined }))
      ];
    }
    function panel() {
      const { floors, groups } = ed.scene();
      const g = chosen();
      const tool = ed.tool();
      const alone = floors.length === 1 && !groups.length;
      const trace2 = button(icon('outline'), 'btn btn--sm mp-trace ' + (alone && tool !== 'struct' ? 'btn--primary' : 'btn--ghost'), () => ed.setTool(tool === 'struct' ? 'select' : 'struct'));
      trace2.append('Contornar uma estrutura');
      trace2.title = 'Contornar uma estrutura (N)';
      trace2.setAttribute('aria-pressed', String(tool === 'struct'));
      list = h('ul', 'mp-piles', ...groups.map((x) => folder(x.id)).reverse(), folder(''));
      return [
        trace2,
        tool === 'struct' ? h('p', 'block__hint', HINTS.struct) : alone && h('p', 'block__hint', 'O mapa só tem o Térreo. Contorne uma construção para dar andares só a ela, ou ponha um andar no mapa inteiro.'),
        tool === 'struct' && reach(),
        list,
        segmented('Andar novo começa com', [['shell', 'Paredes de fora'], ['copy', 'Cópia'], ['blank', 'Vazio']], opt.birth, (v) => { opt.birth = v; }),
        ...(g ? forGroup(g) : forFloor(ed.floor()))
      ];
    }

    return {
      panel, draw, tracing, begin, follow, finish, build, wrap,
      add: (dir) => add(now(), dir),
      hint: () => TOUCH[ed.tool()],
      dragging: () => Boolean(drag)
    };
  }

  Object.assign(K, { structColor, plate, createFloors });
})();
