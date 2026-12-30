/* =====================================================================
   VORTEX | mapas-blocos.js
   O espaço de trabalho no editor. Em volta do mapa não há borda: cada área é um bloco, e um bloco não precisa encostar no outro.
   Daqui saem a lista de blocos, a moldura e as alças deles no mapa e o que se faz com um só: mudar a medida, mover, girar,
   duplicar, esconder, baixar a imagem, virar outro mapa ou uma mesa.
   As contas (o que é um bloco, tirar e pôr um pedaço do mapa) são do mapas-motor.js, seção 6.
   Só é baixado quando alguém abre a aba Mapas (quem pede é o mapas.js).
   Índice: 1 Moldura justa · 2 Consultas · 3 Mudanças num bloco · 4 Imagem · 5 No mapa · 6 Painel
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const B = window.VORTEX_MAPAS_BANCO;
  const ART = window.VORTEX_MAPAS_ARTE;
  const K = window.VORTEX_MAPAS.kit;
  const A = window.VORTEX_MAPAS_ALTURA;
  const { ctx, h, fail, icon, button, ghost, iconButton, segmented, group, tiles, ask, actButton } = K;
  const { clamp } = M;
  const MAX = 1000; // casas por lado de um bloco
  const GAP = 5; // casas livres entre um bloco e a cópia dele
  const CORNERS = [[0, 0.5], [1, 0.5], [0.5, 0], [0.5, 1], [0, 0], [1, 0], [0, 1], [1, 1]]; // as alças: de 0 a 1 em cada lado
  const boxOf = ({ x, y, w, h: hh }) => ({ x, y, w, h: hh });

  /* ---------- 1. MOLDURA JUSTA ---------- */
  // Uma cena com outra moldura, que é a mesma em todos os andares. dx e dy: quanto o desenho anda; os contornos vão junto
  function framedAs(sc, { cols, rows, dx, dy }, spread) {
    const groups = sc.groups.map((g) => Object.assign({}, g, { area: M.shiftArea(g.area, dx, dy, cols, rows) })).filter((g) => g.area); // estrutura que ficou toda de fora sai
    const made = sc.floors.filter((f) => !f.g || groups.some((g) => g.id === f.g)).map((f) => {
      const now = M.reframe({ rows: f.rows, items: sc.items.filter((it) => it.f === f.id) }, cols, rows, dx, dy, spread && !f.g);
      const [x, y, w, hh] = M.bgBox(sc, f);
      return { f: Object.assign({}, f, { rows: now.rows, ox: (f.ox || 0) - dx, oy: (f.oy || 0) - dy }, f.bg && { bgAt: [x + dx, y + dy, w, hh] }), items: now.items };
    });
    const floors = made.map((x) => x.f);
    return { floors, groups, items: made.flatMap((x) => x.items), shown: (floors.find((f) => f.id === sc.shown) || M.ground({ floors })).id };
  }
  // A moldura justa: o que há em qualquer andar conta, e os contornos e as imagens de fundo também; as marcas da névoa, não. null: não há nada
  function tightOn(sc) {
    const boxes = sc.floors.map((f) => M.contentBox(f.rows, sc.items.filter((it) => it.f === f.id && !K.isMark(it))))
      .concat(sc.groups.map((g) => M.areaOf(g.area).box), sc.floors.filter((f) => f.bg).map((f) => { const [x, y, w, hh] = M.bgBox(sc, f); return { x, y, w, h: hh }; })).filter(Boolean);
    if (!boxes.length) return null;
    const { cols, rows } = M.sizeOf(sc.floors[0]);
    const [x0, y0] = [Math.max(0, Math.min(...boxes.map((b) => b.x))), Math.max(0, Math.min(...boxes.map((b) => b.y)))];
    const [x1, y1] = [Math.min(cols, Math.max(...boxes.map((b) => b.x + b.w))), Math.min(rows, Math.max(...boxes.map((b) => b.y + b.h)))];
    return { cols: Math.max(1, x1 - x0), rows: Math.max(1, y1 - y0), dx: -x0, dy: -y0 };
  }

  /* ed: o que o editor empresta: { opt, kind, me, scene(), floor(), save(mudança), tool(), setTool(id), planOf(andar, caixa, lugar), levelName(),
     fit(caixa), framed(caixa), mid(): a casa do meio da tela, label(...), redraw(), refresh(), keep(bloco), toMap(bloco), toTable(bloco),
     floorsFor(bloco), markPart(aviso, fn), release(), goOp({ from, to, turn, flip }) e cutOp(casas): a memória da névoa que vai junto ou sai }.
     Um bloco vem de M.blocksOf(): { id, name, x, y, w, h, hidden, frame }. O que se faz com ele sai do mapa como um mapa pequeno
     (cropScene), muda e volta (pasteBox), e save() grava só a diferença. */
  function createBlocks(ed) {
    const { opt } = ed;
    let picked = null; // { id, x, y }: o bloco escolhido e uma casa dele

    /* ---------- 2. CONSULTAS ---------- */
    const list = () => M.blocksOf(ed.scene());
    const pick = (b) => { picked = { id: b.id, x: b.x + (b.w >> 1), y: b.y + (b.h >> 1) }; };
    // O bloco escolhido. Um bloco solto troca de id quando cresce: aí vale o que está na mesma casa
    const now = () => (picked && (list().find((b) => b.id === picked.id) || M.blockAt(ed.scene(), picked.x, picked.y))) || list()[0];
    const flat = () => (ed.floor().g ? M.ground(ed.scene()) : ed.floor()); // o andar do mapa inteiro que aparece nas plantas
    function needRoom(box, mine, text) {
      const other = list().find((b) => !(mine && b.id === mine.id) && M.overlaps(b, box));
      if (other) throw fail((text || 'Ali já está ') + other.name + '.');
      if (box.x < 0 || box.y < 0 || box.x + box.w > M.SPACE || box.y + box.h > M.SPACE) throw fail('O espaço de trabalho acaba ali.');
    }
    const roomy = (box, mine) => { try { needRoom(box, mine); return true; } catch (e) { return false; } };
    function freeName(name, more) {
      const taken = new Set(list().concat(more || []).map((b) => b.name));
      let text = name || 'Bloco ' + (list().length + 1);
      for (let n = name ? 2 : list().length + 2; taken.has(text); n++) text = (name || 'Bloco') + ' ' + n;
      return text.slice(0, 40);
    }
    // O primeiro lugar livre em volta de um bloco para outro da mesma medida
    function spotFor(b) {
      const e = M.extentOf(ed.scene());
      const box = [[b.x + b.w + GAP, b.y], [b.x, b.y + b.h + GAP], [b.x - b.w - GAP, b.y], [b.x, b.y - b.h - GAP], [e.x + e.w + GAP, b.y], [b.x, e.y + e.h + GAP]]
        .map(([x, y]) => ({ x, y, w: b.w, h: b.h })).find((q) => roomy(q));
      if (!box) throw fail('Não há lugar livre em volta para a cópia. Mova algum bloco antes.');
      return box;
    }

    /* ---------- 3. MUDANÇAS NUM BLOCO ---------- */
    // As molduras guardadas, com a deste bloco já na caixa que se vê. Um bloco solto entra na lista agora, com o nome que aparecia
    function framesWith(b, patch) {
      const mine = Object.assign({ id: b.frame ? b.id : B.newId(), name: b.frame ? b.frame.name : b.name }, boxOf(b), b.hidden && { hidden: true }, patch);
      const frames = M.framesOf(ed.scene()).map((f) => (f.id === b.id ? mine : f));
      pick(mine);
      return b.frame ? frames : frames.concat(mine);
    }
    function save(next, more) { // more: o que muda na memória da névoa
      const { floors, items, groups, blocks, grid, shown } = M.wipe(next);
      ed.save({ floors, items, groups, blocks, grid, shown }, more);
      if (!ed.framed(now())) ed.fit(now());
    }
    // O bloco foi inteiro para outra caixa: o que apontava para lá e o que já se conhecia dele vão junto
    const carried = (was, next, go) => save(Object.assign(next, { items: M.relink(was, next.items, go) }), [ed.goOp(go)]);
    const split = (b) => K.splitMarks(ed.scene(), b); // o mapa com as marcas da névoa e as regras de parede partidas na borda do bloco
    const solid = (items) => items.filter((it) => !K.isMark(it)).length;
    const lostText = (cells, pieces) => [cells > 0 && ctx.plural(cells, 'casa pintada', 'casas pintadas'), pieces > 0 && ctx.plural(pieces, 'peça', 'peças')].filter(Boolean).join(' e ');
    const cellsIn = (floors) => floors.reduce((n, f) => n + M.filled(f.rows), 0);

    // Muda a moldura. O que fica de fora sai do mapa: perder peças pede confirmação, e casas pintadas, só um aviso
    async function reframe(b, box, spread) {
      needRoom(box, b, 'Falta lugar: ali já está ');
      const to = { cols: box.w, rows: box.h, dx: b.x - box.x, dy: b.y - box.y };
      const before = M.cropScene(ed.scene(), b);
      const left = framedAs(before, to);
      const pieces = solid(before.items) - solid(left.items);
      const lost = lostText(cellsIn(before.floors) - cellsIn(left.floors), pieces);
      if (pieces && !await ctx.askConfirm({ title: 'Cortar ' + b.name + '?', text: 'Fica de fora: ' + lost + '. Dá para desfazer com Ctrl+Z.', ok: 'Cortar' })) { ed.refresh(); return; }
      const sc = split(b); // enquanto a pergunta esperava, a mesa pode ter mudado
      const part = M.cropScene(sc, b);
      const rest = Object.assign(M.clearBox(sc, b), { blocks: framesWith(b, box) });
      save(M.pasteBox(rest, Object.assign(part, framedAs(part, to, spread)), box.x, box.y));
      if (lost && !pieces) ctx.toast('Saiu do bloco: ' + lost + '. Desfazer traz de volta.');
    }
    // Põe casas em cada lado { l, t, r, b }, ou tira, se o número for negativo
    function resizeBy(b, grow) {
      if (!Object.values(grow).some(Boolean)) { ed.redraw(); return null; }
      const [w, hh] = [clamp(b.w + grow.l + grow.r, M.MIN_SIDE, MAX), clamp(b.h + grow.t + grow.b, M.MIN_SIDE, MAX)];
      if (w === b.w && hh === b.h) throw fail('Cada lado de um bloco vai de ' + M.MIN_SIDE + ' a ' + MAX + ' casas.');
      return reframe(b, { x: b.x - (grow.l ? w - b.w : 0), y: b.y - (grow.t ? hh - b.h : 0), w, h: hh }, opt.spread);
    }
    function resizeTo(b, cols, rows) {
      const { dx, dy } = K.shiftFor({ cols: b.w, rows: b.h }, { cols, rows }, opt.at);
      return reframe(b, { x: b.x - dx, y: b.y - dy, w: cols, h: rows }, opt.spread);
    }
    function crop(b) {
      const to = tightOn(M.cropScene(ed.scene(), b));
      if (!to) throw fail(b.name + ' está vazio.');
      const box = { x: b.x - to.dx, y: b.y - to.dy, w: Math.max(to.cols, M.MIN_SIDE), h: Math.max(to.rows, M.MIN_SIDE) };
      if (box.w === b.w && box.h === b.h) throw fail('Não há borda vazia para cortar.');
      return reframe(b, box);
    }
    // Leva o bloco com tudo o que há nele, em todos os andares. A grade de hexágonos acompanha o primeiro
    function moveTo(b, dx, dy) {
      if (!dx && !dy) { ed.redraw(); return; }
      const box = M.shiftBox(boxOf(b), dx, dy);
      needRoom(box, b);
      const sc = split(b);
      const blocks = framesWith(b, box);
      const rest = Object.assign(M.clearBox(sc, b), { blocks }, blocks[0].id === b.id && { grid: M.gridFrom(sc.grid, dx, dy) });
      carried(sc.items, M.pasteBox(rest, M.cropScene(sc, b), box.x, box.y), { from: boxOf(b), to: box, turn: 0, flip: false });
    }
    function turn(b, quarter, flip) { // o canto de cima à esquerda fica no lugar
      const box = { x: b.x, y: b.y, w: quarter ? b.h : b.w, h: quarter ? b.w : b.h };
      needRoom(box, b, 'Girado, ele fica em cima de ');
      const sc = split(b);
      const part = M.cropScene(sc, b);
      carried(sc.items, M.pasteBox(Object.assign(M.clearBox(sc, b), { blocks: framesWith(b, box) }), Object.assign(part, M.turnScene(part, quarter, flip)), box.x, box.y), { from: boxOf(b), to: box, turn: quarter, flip });
    }
    function twin(b) { // os tokens não são copiados: cada personagem é um só
      const box = spotFor(b);
      const sc = ed.scene();
      const part = M.cropScene(split(b), b);
      const made = Object.assign({ id: B.newId(), name: freeName('Cópia de ' + b.name) }, box);
      const ids = new Map(part.items.filter((it) => it.k !== 'token' && !it.on && it.t !== 'blip' && !(it.k === 'area' && K.MARKS.includes(it.t))).map((it) => [it.id, B.newId()])); // o que anda com um token também fica
      part.items = A.regroup(part.items.filter((it) => ids.has(it.id)), B.newId).map((it) => Object.assign({}, it, { id: ids.get(it.id), by: ed.me }, it.shut && { shut: undefined, fired: undefined }));
      const was = sc.items.filter((it) => ids.has(it.id)).map((it) => Object.assign({}, it, { id: ids.get(it.id) }));
      const next = M.pasteBox(Object.assign({}, sc, { blocks: M.framesOf(sc).concat(made) }), part, box.x, box.y);
      pick(made);
      save(Object.assign(next, { items: M.relink(was, next.items, { from: boxOf(b), to: box, turn: 0, flip: false }) }));
      if (part.floors.some((f) => f.bg)) ctx.toast('A imagem de fundo ficou só no original: cada andar tem uma.');
    }
    async function erase(b) {
      const inside = M.cropScene(ed.scene(), b);
      const lost = lostText(cellsIn(inside.floors), solid(inside.items));
      if (lost && !await ctx.askConfirm({ title: 'Apagar ' + b.name + '?', text: 'Some com o que está nele, em todos os andares: ' + lost + '. Dá para desfazer com Ctrl+Z.', ok: 'Apagar' })) return;
      const sc = split(b);
      const others = list().filter((q) => q.id !== b.id);
      const blocks = M.framesOf(sc).filter((f) => f.id !== b.id);
      if (!blocks.length) blocks.push(Object.assign({ id: B.newId(), name: others[0].name }, boxOf(others[0]))); // sobraram só blocos soltos
      pick(blocks[0]);
      save(Object.assign(M.clearBox(sc, b), { blocks }), [ed.cutOp([b.x, b.y, b.w, b.h].join())]);
    }
    const hide = (b) => ed.save({ blocks: framesWith(b, { hidden: !b.hidden || undefined }) });
    async function rename(b) {
      const v = await ask('Nome do bloco', [{ key: 'name', label: 'Nome', value: b.name, required: true, max: 40 }]);
      if (v) ed.save({ blocks: framesWith(b, { name: v.name }) });
    }
    // Bloco novo num lugar livre, vazio ou com um chão só
    function add(box) {
      if (box.w < M.MIN_SIDE || box.h < M.MIN_SIDE) throw fail('Um bloco tem pelo menos ' + M.MIN_SIDE + ' casas de cada lado.');
      if (box.w > MAX || box.h > MAX) throw fail('Um bloco vai até ' + MAX + ' casas de cada lado.');
      needRoom(box);
      const sc = ed.scene();
      const made = Object.assign({ id: B.newId(), name: freeName() }, box);
      const f = flat();
      pick(made);
      ed.setTool('size');
      save(Object.assign({}, sc, {
        blocks: M.framesOf(sc).concat(made),
        floors: opt.newGround ? sc.floors.map((q) => (q === f ? Object.assign({}, f, { rows: M.fillRect(f.rows, box.x, box.y, box.x + box.w - 1, box.y + box.h - 1, opt.newGround) }) : q)) : sc.floors
      }));
    }
    // Um lugar pronto, ou cada bloco de um mapa trazido, entra na lista com o nome dele. Encostado num bloco que já estava aqui, ele é parte desse bloco
    function welcome(boxes) {
      return boxes.reduce((frames, b) => {
        const near = { x: b.x - M.PATCH, y: b.y - M.PATCH, w: b.w + M.PATCH * 2, h: b.h + M.PATCH * 2 };
        if (Math.min(b.w, b.h) < M.MIN_SIDE || !roomy(b) || list().some((q) => M.overlaps(q, near))) return frames;
        return frames.concat(Object.assign({ id: B.newId(), name: freeName(b.name, frames) }, boxOf(b), b.hidden && { hidden: true }));
      }, M.framesOf(ed.scene()));
    }

    /* ---------- 4. IMAGEM ---------- */
    // Pixels por casa na imagem: até quatro vezes os da arte e, num pedaço grande, menos, até onde o aparelho aguenta
    function scaleOf(box) {
      const most = window.matchMedia('(min-width: 1024px)').matches ? 8192 : 4096;
      let s = clamp(Math.floor(4096 / Math.max(box.w, box.h) / ART.SIDE), 1, 4) * ART.SIDE;
      while (s > 1 && Math.max(box.w, box.h) * s > most) s /= 2;
      return s;
    }
    async function picture(box, name, sc) { // o que aparece naquela caixa, visto do andar em que se está
      const cv = M.snapshot(sc || ed.scene(), ed.floor().id, scaleOf(box), K.getImage, { box });
      const blob = await new Promise((resolve) => cv.toBlob(resolve, 'image/png'));
      if (!blob) throw fail('A imagem ficou grande demais para este aparelho. Baixe um bloco de cada vez.');
      K.saveFile(blob, [ed.scene().name, name, ed.levelName()].filter(Boolean).join(' - ') + '.png');
    }
    // Baixar imagem: com um bloco só, ela sai na hora; com mais, a pessoa escolhe nos desenhos o que vai
    function download() {
      const all = list();
      if (all.length === 1) return picture(boxOf(all[0]));
      const part = () => ed.markPart('Arraste em volta da parte que vai na imagem.', (box) => picture(box, 'Parte').then(ed.release));
      const card = (name, note, drawing, fn) => { const b = button(h('span', 'mp-sizecard__box', drawing), 'mp-sizecard', () => close(fn)); b.append(h('strong', '', name), h('small', '', note)); return b; };
      const plan = (b) => ed.planOf(flat(), b, 'baixar');
      const seen = M.withoutHidden(ed.scene()); // o mapa todo sai como os jogadores veem: bloco escondido, só quando é ele o escolhido
      const whole = M.reachOf(seen);
      const base = seen.floors.find((f) => f.id === flat().id);
      const cards = h('div', 'mp-sizecards mp-blockcards',
        ...all.map((b) => card(b.name, b.w + ' × ' + b.h, plan(b), () => picture(boxOf(b), b.name))),
        card('O mapa todo', whole.w + ' × ' + whole.h + (seen === ed.scene() ? '' : ' · sem os escondidos'), K.planOf(base.rows, seen.items.filter((it) => it.f === base.id && it.k === 'obj'), whole, M.blocksOf(seen)), () => picture(whole, '', seen)),
        card('Uma parte', 'marcada no mapa', icon('outline'), part));
      const { close } = K.modal('O que vai na imagem?', [cards], (done) => [ghost('Cancelar', () => done(null))], (fn) => { if (fn) K.run(fn)(); });
      return null;
    }

    /* ---------- 5. NO MAPA ----------
       Com o ícone Blocos aberto, cada bloco mostra a moldura e o nome. O escolhido tem oito alças: arrastar uma leva a borda, e um toque
       nela põe opt.step casas daquele lado. Novo bloco: arrastar faz a moldura, e um toque põe a medida escolhida. */
    // size: o tamanho de uma alça, em casas. Num bloco pequeno na tela elas ficariam umas em cima das outras: as do meio de um lado saem antes
    const edgesOf = (b, size, grow) => { // [{ id, x, y, turn, fx, fy }]. turn: para onde ela puxa, em graus
      const { l, t, r, b: d } = grow || { l: 0, t: 0, r: 0, b: 0 };
      const fits = (fx, fy) => (fx === 0.5 ? b.w >= size * 3 : fy === 0.5 ? b.h >= size * 3 : Math.min(b.w, b.h) >= size * 1.5);
      return CORNERS.filter(([fx, fy]) => fits(fx, fy)).map(([fx, fy]) => ({ id: fx + ',' + fy, x: b.x - l + fx * (b.w + l + r), y: b.y - t + fy * (b.h + t + d), turn: (Math.atan2(fy - 0.5, fx - 0.5) * 180) / Math.PI, fx, fy }));
    };
    function grownBy(b, { fx, fy }, dx, dy) { // quantas casas entram em cada lado quando a alça anda dx, dy
      const within = (n, side) => clamp(n, M.MIN_SIDE - side, MAX - side);
      return { l: fx === 0 ? within(-dx, b.w) : 0, r: fx === 1 ? within(dx, b.w) : 0, t: fy === 0 ? within(-dy, b.h) : 0, b: fy === 1 ? within(dy, b.h) : 0 };
    }
    const gripSize = (px, wide) => (wide ? 20 : 26) * px;
    const sized = (cell) => ({ x: cell.x - (opt.newSize.cols >> 1), y: cell.y - (opt.newSize.rows >> 1), w: opt.newSize.cols, h: opt.newSize.rows });
    // A alça embaixo do ponteiro. reach: a que distância ele pega uma, em casas (px: um pixel)
    const over = (p, reach, px, wide) => edgesOf(now(), gripSize(px, wide)).find((q) => Math.hypot(q.x - p.x, q.y - p.y) <= reach);
    // O gesto que começa neste ponto. null: não é com os blocos, e a vista anda
    function begin(p, cell, reach, px, wide) {
      const b = now();
      if (ed.tool() === 'block') return { type: 'block', mode: 'new', a: cell };
      if (ed.tool() === 'shift') return { type: 'block', mode: 'shift', a: cell, b, dx: 0, dy: 0 };
      const edge = over(p, reach, px, wide);
      return edge ? { type: 'block', mode: 'edge', a: p, b, edge, grow: grownBy(b, edge, 0, 0) } : null;
    }
    function follow(g, p, cell) {
      if (g.mode === 'edge') g.grow = grownBy(g.b, g.edge, Math.round(p.x - g.a.x), Math.round(p.y - g.a.y));
      else if (g.mode === 'shift') [g.dx, g.dy] = [cell.x - g.a.x, cell.y - g.a.y];
      else g.area = { x: Math.min(g.a.x, cell.x), y: Math.min(g.a.y, cell.y), w: Math.abs(g.a.x - cell.x) + 1, h: Math.abs(g.a.y - cell.y) + 1 };
    }
    function finish(g, still) { // still: o ponteiro não saiu do lugar
      if (g.mode === 'edge') return resizeBy(g.b, still ? grownBy(g.b, g.edge, (g.edge.fx * 2 - 1) * opt.step, (g.edge.fy * 2 - 1) * opt.step) : g.grow);
      if (g.mode === 'shift') return moveTo(g.b, g.dx, g.dy);
      return add(still ? sized(g.a) : g.area);
    }
    function tap(cell) { // um toque num bloco escolhe ele
      const b = M.blockAt(ed.scene(), cell.x, cell.y);
      if (!b || b.id === now().id) return;
      pick(b);
      ed.refresh();
    }
    // c: contexto com uma casa por unidade; px: um pixel da tela; wide: tela de PC; hover: a casa do ponteiro; g: o gesto; hot: a alça embaixo dele
    function draw(c, px, accent, wide, hover, g, hot) {
      const on = now();
      const [quiet, bad] = ['#8fa6bc', '#ff6b57'];
      const own = g && g.type === 'block' ? g : null;
      const frame = (b, color, width, dash, name, up) => { // up: quanto o nome sobe, em pixels
        c.save();
        c.setLineDash([]);
        c.strokeStyle = 'rgba(8, 12, 18, 0.8)'; c.lineWidth = (width + 2) * px; c.strokeRect(b.x, b.y, b.w, b.h);
        c.setLineDash(dash ? [7 * px, 5 * px] : []);
        c.strokeStyle = color; c.lineWidth = width * px; c.strokeRect(b.x, b.y, b.w, b.h);
        c.restore();
        if (name) K.plate(c, px, name, color, b.x, b.y - (up || 0) * px);
      };
      const tint = (b, color) => { c.save(); c.globalAlpha = 0.16; c.fillStyle = color; c.fillRect(b.x, b.y, b.w, b.h); c.restore(); };
      const many = list().length > 1;
      list().forEach((b) => { if (b.id !== on.id) frame(b, quiet, 2, true, b.name + (b.hidden ? ' (escondido)' : '')); });
      const grow = own && own.grow;
      const box = grow ? { x: on.x - grow.l, y: on.y - grow.t, w: on.w + grow.l + grow.r, h: on.h + grow.t + grow.b } : own && own.mode === 'shift' ? M.shiftBox(boxOf(on), own.dx, own.dy) : on;
      const color = box === on || roomy(box, on) ? accent : bad;
      if (own && own.mode === 'shift') { // a planta dele acompanha o ponteiro
        frame(on, quiet, 1, true);
        c.save();
        c.globalAlpha = 0.6; c.imageSmoothingEnabled = false;
        c.drawImage(ed.planOf(flat(), on, 'medida'), box.x, box.y, box.w, box.h);
        c.restore();
        tint(box, color);
      }
      if (grow) { // o que entra fica claro; o que sai, vermelho
        const [x1, y1, X1, Y1] = [box.x + box.w, box.y + box.h, on.x + on.w, on.y + on.h];
        [[box.x, box.y, x1, on.y, grow.t], [box.x, Y1, x1, y1, grow.b], [box.x, box.y, on.x, y1, grow.l], [X1, box.y, x1, y1, grow.r]].forEach(([a, b, d, e, n]) => {
          if (!n) return;
          c.fillStyle = n > 0 ? 'rgba(240, 184, 90, 0.16)' : 'rgba(255, 92, 78, 0.34)';
          c.fillRect(Math.min(a, d), Math.min(b, e), Math.abs(d - a), Math.abs(e - b));
        });
      }
      const grips = ed.tool() === 'size';
      frame(box, color, many ? 3 : 2, false, many && on.name + (on.hidden ? ' (escondido)' : ''), grips && 11);
      if (grow) ed.label(c, px, box.w + ' × ' + box.h, box.x + box.w / 2, box.y + box.h / 2);
      if (grips) edgesOf(on, gripSize(px, wide), grow).forEach((q) => K.knob(c, px, q, wide ? 11 : 14, own && own.edge ? q.id === own.edge.id : q.id === hot, accent));
      if (ed.tool() !== 'block') return;
      const fresh = own ? own.area || sized(own.a) : hover && sized(hover);
      if (!fresh) return;
      const mood = roomy(fresh) ? '#5fd38a' : bad;
      tint(fresh, mood);
      frame(fresh, mood, 2, false);
      ed.label(c, px, fresh.w + ' × ' + fresh.h, fresh.x + fresh.w / 2, fresh.y + fresh.h / 2);
    }

    /* ---------- 6. PAINEL ---------- */
    const HINTS = { block: 'Clique no espaço livre para pôr um bloco nessa medida, ou arraste para desenhar o tamanho.', shift: 'Arraste o bloco até o lugar novo. Tudo o que há nele vai junto, em todos os andares.' };
    const TOUCH = { size: 'Arraste as bordas, ou toque noutro bloco', block: 'Toque no espaço livre, ou arraste', shift: 'Arraste o bloco' }; // no celular, com a gaveta fechada
    const toggle = (id) => ed.setTool(ed.tool() === id ? 'size' : id);
    function blockRow(b, many) {
      return K.floorRow({
        name: b.name, plan: ed.planOf(flat(), b), on: b.id === now().id, off: b.hidden, note: b.w + ' × ' + b.h + (b.hidden ? ' · escondido' : ''),
        pick() { pick(b); ed.refresh(); ed.fit(b); },
        after: many ? [iconButton(b.hidden ? 'eyeoff' : 'eye', (b.hidden ? 'Mostrar ' : 'Esconder ') + b.name + (b.hidden ? ' aos jogadores' : ' dos jogadores'), () => hide(b))] : []
      });
    }
    function fresh() { // as opções de um bloco novo
      return [
        h('p', 'block__hint', HINTS.block),
        K.sizePicker(opt.newSize, { unit: ed.scene().grid.unit, max: MAX, changed: ed.redraw }).node,
        group('Chão', tiles([{ id: '', name: 'Vazio', thumb: () => h('span', 'mp-thumb mp-thumb--none') }].concat(Object.entries(ART.FLOORS).map(([id, f]) => ({ id, name: f.name, thumb: () => K.materialThumb(id) })), ed.mats()), opt.newGround, (ch) => { opt.newGround = ch; }))
      ];
    }
    function forBlock(b, many) {
      const size = { cols: b.w, rows: b.h };
      const { unit } = ed.scene().grid;
      const shift = actButton('pan', 'Mover', 'Levar o bloco para outro lugar', () => toggle('shift'));
      shift.setAttribute('aria-pressed', String(ed.tool() === 'shift'));
      return [
        h('h3', 'mp-sub', b.name),
        h('p', 'mp-panel__size', K.sizeText(b.w, b.h, unit)),
        h('div', 'mp-ways', actButton('pen', 'Nome', 'Mudar o nome', () => rename(b)), shift, actButton('copy', 'Duplicar', 'Uma cópia ao lado', () => twin(b)),
          actButton('trash', 'Apagar', many ? 'Apagar o bloco e o que há nele' : 'O mapa precisa de um bloco', () => erase(b), !many)),
        ed.tool() === 'shift' && h('p', 'block__hint', HINTS.shift),
        group('Só este bloco', h('div', 'mp-ways', actButton('image', 'Baixar', 'Baixar a imagem dele', () => picture(boxOf(b), many && b.name)), actButton('star', 'Guardar', 'Guardar em Salvos, para pôr noutros mapas', () => ed.keep(boxOf(b))),
          actButton('map', 'Virar mapa', 'Um mapa novo só com ele', () => ed.toMap(b)), ed.kind === 'map' && actButton('people', 'Abrir mesa', 'Uma mesa só com ele', () => ed.toTable(b)))),
        group('Mais espaço', K.sidePicker(ed.planOf(flat(), b, 'medida'), (side, dir) => resizeBy(b, Object.assign({ l: 0, t: 0, r: 0, b: 0 }, { [side]: dir * opt.step }))), 'Ou arraste as bordas direto no mapa. Um clique numa alça também abre espaço daquele lado.'),
        segmented('Casas por clique', [1, 5, 10, 20].map((n) => [n, String(n)]), opt.step, (n) => { opt.step = n; }),
        segmented('Chão do espaço novo', [[true, 'Igual ao da borda'], [false, 'Vazio']], opt.spread, (x) => { opt.spread = x; }),
        K.sizePicker(size, { unit, late: true, max: MAX, changed: () => resizeTo(b, size.cols, size.rows) }).node,
        group('O que fica parado ao mudar a medida', K.anchorPicker(opt.at, (i) => { opt.at = i; })),
        group('O bloco todo', h('div', 'mp-two', ghost('Girar 90°', () => turn(b, 1, false)), ghost('Espelhar', () => turn(b, 0, true)), ghost('Cortar no conteúdo', () => crop(b)), ghost('Andares só dele', () => ed.floorsFor(b))), 'Cortar tira a borda vazia em volta do que já foi feito.')
      ];
    }
    function panel() {
      const all = list();
      const many = all.length > 1;
      const adding = ed.tool() === 'block';
      const plus = button(icon('plus'), 'btn btn--sm mp-trace btn--' + (adding ? 'primary' : 'ghost'), () => toggle('block'));
      plus.append('Novo bloco');
      plus.setAttribute('aria-pressed', String(adding));
      return [
        !adding && h('p', 'block__hint', 'O espaço em volta é livre. O que você pintar longe daqui vira outro bloco, e cada bloco pode sair sozinho.'),
        h('ul', 'mp-flrs', ...all.map((b) => blockRow(b, many))),
        plus,
        ...(adding ? fresh() : forBlock(now(), many))
      ];
    }
    // Ao abrir o painel: o bloco que está no meio da tela já vem escolhido
    function open() {
      const { x, y } = ed.mid();
      const b = M.blockAt(ed.scene(), x, y);
      if (b) pick(b);
    }
    // Para a busca rápida: [nome, outras palavras, ação, ícone]
    function commands() {
      const b = now();
      const name = list().length > 1 ? b.name : 'o mapa';
      return [['Cortar ' + (name === 'o mapa' ? 'no conteúdo' : name + ' no conteúdo'), 'borda vazia tamanho', () => crop(now()), 'room'], ['Girar ' + name, '', () => turn(now(), 1, false), 'rotate'], ['Espelhar ' + name, '', () => turn(now(), 0, true), 'flip']]
        .concat(list().length > 1 ? list().map((q) => ['Ir para ' + q.name, 'bloco ver onde está', () => ed.fit(M.blocksOf(ed.scene()).find((o) => o.id === q.id)), 'size']) : []);
    }

    return { panel, draw, over, begin, follow, finish, tap, open, now, welcome, download, commands, hint: () => TOUCH[ed.tool()] };
  }

  Object.assign(K, { framedAs, tightOn, createBlocks });
})();
