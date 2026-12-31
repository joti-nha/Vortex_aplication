/* =====================================================================
   VORTEX | mapas-pinceis.js
   As formas que se desenham no mapa para dizer quais casas mudam: os pincéis da névoa, uma área nova, a regra de uma parede, a altura
   de um pedaço do chão e um teto. Toda forma vira um texto de casas, "x,y,largura,altura;...". Quem escolhe a forma e o que ela faz é o
   painel Visibilidade (mapas-visibilidade.js) ou o painel Altura (mapas-relevo.js).

   O que quem mestra abriu ou fechou à mão fica em marcas, { k: 'area', t: 'open' | 'show' | 'hide', x, y, cells, to: a ficha de quem;
   sem ele, vale para todos }, e a regra própria de um pedaço de parede, em { k: 'area', t: 'wall', x, y, cells, rule }. Há uma marca só
   para cada andar e tipo: marcar de novo soma nela.
   Índice: 1 Formas · 2 Névoa · 3 Paredes · 4 Do toque ao fim do arrasto · 5 Na tela
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const B = window.VORTEX_MAPAS_BANCO;
  const V = window.VORTEX_MAPAS_VISAO;
  const K = window.VORTEX_MAPAS.kit;
  const { ctx } = K;

  /* ---------- 1. FORMAS ---------- */
  // O que cada pincel faz. eyes: só serve quando a vista depende dos tokens · more: o que acrescentar nesse caso
  const ACTS = {
    clear: { name: 'Tirar a névoa', icon: 'eye', color: '#5fd38a', says: 'A parte tocada aparece para todos.', more: 'Ela fica à vista mesmo sem ninguém por perto.' },
    shut: { name: 'Pôr a névoa', icon: 'fog', color: '#9aa7b8', says: 'A parte tocada volta a ficar coberta.', more: 'Ela sai da memória, e quem chegar lá vê de novo.' },
    open: { name: 'Já explorado', icon: 'clock', color: '#c9b458', eyes: true, says: 'A parte tocada aparece em cinza, como se o grupo já tivesse passado por lá.' },
    hide: { name: 'Sempre coberto', icon: 'ban', color: '#ff6b57', eyes: true, says: 'A parte tocada não aparece nem para quem está olhando.' },
    auto: { name: 'Automático', icon: 'undo', color: '#f0b85a', eyes: true, says: 'Tira o que você marcou à mão: volta a valer o que os tokens veem.' }
  };
  const CUTS = { open: ['hide'], show: ['open', 'hide'], hide: ['open', 'show'], shut: ['open', 'show'], auto: K.MARKS }; // as marcas que cada uma tira de onde passa. shut e auto não deixam marca nenhuma
  const COLORS = { open: '#5fd38a', show: '#63d6e8', hide: '#ff6b57' }; // e as cores delas na tela de quem mestra
  const FORMS = {
    room: { name: 'Sala inteira', icon: 'build' }, brush: { name: 'Pincel', icon: 'paint' }, rect: { name: 'Retângulo', icon: 'rect' }, circle: { name: 'Círculo', icon: 'circle' },
    cone: { name: 'Cone', icon: 'cone' }, line: { name: 'Linha', icon: 'line' }, lasso: { name: 'Laço', icon: 'lasso' }, floor: { name: 'Andar inteiro', icon: 'floors' }, run: { name: 'Parede inteira', icon: 'wall' }, house: { name: 'Construção inteira', icon: 'roof' }
  };
  const { floor, ceil, abs, hypot, max, min } = Math;
  const cellOf = (p) => [floor(p.x), floor(p.y)];
  const middle = (p) => ({ x: floor(p.x) + 0.5, y: floor(p.y) + 0.5 });
  const half = (v) => Math.round(v * 2) / 2;
  // As casas de uma caixa em que has(x, y) é verdade
  const textIn = (x0, y0, x1, y1, has) => M.areaFrom(has, max(0, floor(x0)), max(0, floor(y0)), min(M.SPACE, ceil(x1)), min(M.SPACE, ceil(y1)));
  const keyOf = (x, y) => y * M.SPACE + x;
  function textOfSet(set) { // set: números de keyOf
    if (!set.size) return '';
    const b = [Infinity, Infinity, -1, -1];
    set.forEach((k) => { const [x, y] = [k % M.SPACE, floor(k / M.SPACE)]; b[0] = min(b[0], x); b[1] = min(b[1], y); b[2] = max(b[2], x + 1); b[3] = max(b[3], y + 1); });
    return M.areaFrom((x, y) => set.has(keyOf(x, y)), ...b);
  }
  const holds = (rects, x, y) => rects.some(([a, b, w, h]) => x >= a && y >= b && x < a + w && y < b + h);
  // As formas que vão de um ponto (a) a outro (p). A do laço usa todos os pontos por onde ele passou
  const DRAWN = {
    rect(a, p) { const [[x0, y0], [x1, y1]] = [cellOf(a), cellOf(p)]; return [min(x0, x1), min(y0, y1), abs(x1 - x0) + 1, abs(y1 - y0) + 1].join(); },
    circle(a, p) { const [o, r] = [middle(a), reachOf('circle', a, p)]; return textIn(o.x - r - 1, o.y - r - 1, o.x + r + 1, o.y + r + 1, (x, y) => hypot(x + 0.5 - o.x, y + 0.5 - o.y) <= r + 0.01); },
    cone(a, p) { // tão largo no fim quanto comprido
      const [o, r] = [middle(a), reachOf('cone', a, p)];
      const far = hypot(p.x - o.x, p.y - o.y);
      if (r < 1) return '';
      return textIn(o.x - r - 1, o.y - r - 1, o.x + r + 1, o.y + r + 1, (x, y) => { const [u, v] = [x + 0.5 - o.x, y + 0.5 - o.y]; const d = hypot(u, v); return d > 0.4 && d <= r + 0.01 && u * (p.x - o.x) + v * (p.y - o.y) >= d * far * 0.894; });
    },
    line(a, p) { // uma casa de largura, sem falha nas quinas: ninguém passa por ela na diagonal
      const [[x0, y0], [x1, y1]] = [cellOf(a), cellOf(p)];
      const [nx, ny] = [abs(x1 - x0), abs(y1 - y0)];
      const set = new Set([keyOf(x0, y0)]);
      for (let i = 0, j = 0; i < nx || j < ny;) {
        if (!ny || (nx && (0.5 + i) / nx < (0.5 + j) / ny)) i++; else j++;
        set.add(keyOf(x0 + Math.sign(x1 - x0) * i, y0 + Math.sign(y1 - y0) * j));
      }
      return textOfSet(set);
    },
    lasso(a, p, pts) {
      const [xs, ys] = [pts.map((q) => q.x), pts.map((q) => q.y)];
      const inside = (x, y) => { let odd = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) if ((ys[i] > y) !== (ys[j] > y) && x < ((xs[j] - xs[i]) * (y - ys[i])) / (ys[j] - ys[i]) + xs[i]) odd = !odd; return odd; };
      return pts.length < 3 ? '' : textIn(min(...xs), min(...ys), max(...xs), max(...ys), (x, y) => inside(x + 0.5, y + 0.5));
    }
  };
  // O alcance de um círculo, um cone ou uma linha, em casas
  function reachOf(kind, a, p) {
    if (kind === 'line') { const [[x0, y0], [x1, y1]] = [cellOf(a), cellOf(p)]; return max(abs(x1 - x0), abs(y1 - y0)) + 1; }
    const o = middle(a);
    return half(hypot(p.x - o.x, p.y - o.y));
  }
  // As casas de um pincel de n casas num ponto: um quadrado que segue as casas ou, solto (free), uma roda em volta do ponteiro
  function stamp(set, p, n, free) {
    const [cx, cy] = cellOf(p);
    const back = (n - 1) >> 1;
    const r = n / 2;
    const [x0, y0, x1, y1] = free ? [floor(p.x - r), floor(p.y - r), ceil(p.x + r), ceil(p.y + r)] : [cx - back, cy - back, cx - back + n, cy - back + n];
    for (let y = max(0, y0); y < min(M.SPACE, y1); y++) for (let x = max(0, x0); x < min(M.SPACE, x1); x++) if (!free || hypot(x + 0.5 - p.x, y + 0.5 - p.y) <= r || (x === cx && y === cy)) set.add(keyOf(x, y));
    return set;
  }

  /* ed: o que o painel empresta: { me, fog, areas, scene(), floor(), order(id do andar), tool(), part(): a parte aberta no painel, commit(ops, sozinha),
     change(itens, mudança), itemOp, newOp, place(área), hit(ponto): a porta ou a parede traçada que está ali, label(c, px, texto, x, y), metres(casas) } */
  function createBrushes(ed) {
    const { fog, areas } = ed;
    /* O que está na mão. act: o que o pincel da névoa faz · shape, size e snap: a forma, o tamanho e o encaixe dele · to: para quem ('' todos)
       type e form: o tipo e a forma da área nova · wide: o pincel dela · reach: como se marca uma parede · rule: a regra que ela recebe, ou null para voltar à do material · unseen: a traçada some para quem joga */
    const pen = { act: 'clear', shape: 'room', size: 3, snap: true, to: '', type: 'smoke', form: 'brush', wide: 1, reach: 'brush', rule: null, unseen: false };
    const here = () => ed.floor().order;
    const aim = () => (fog.seers().some((q) => q.id === pen.to) ? pen.to : ''); // para quem é o pincel: quem saiu do mapa já não conta
    const byEyes = () => ['tokens', 'explore'].includes(fog.set().mode); // a vista depende dos tokens
    const acts = () => Object.entries(ACTS).filter(([, x]) => !x.eyes || byEyes()).map(([id, x]) => Object.assign({ id }, x, { says: [x.says, byEyes() && x.more].filter(Boolean).join(' ') })); // os pincéis que servem agora
    const actNow = () => acts().find((x) => x.id === pen.act) || acts()[0];
    const isHidden = (it) => it.hidden || (ed.scene().layers.find((l) => l.id === it.l) || {}).hidden;
    // Uma marca nova. f: o andar em que ela fica
    const mark = (t, f, text, more) => Object.assign({ k: 'area', t, id: B.newId(), f, l: ed.scene().layers[0].id, z: 0, by: ed.me }, M.cellsFrom(text), more);
    const textOf = (it) => V.textOf(M.cellsOf(it).rects);
    const recut = (it, text) => ed.itemOp(it, text ? M.cellsFrom(text) : null); // a marca com outras casas; sem nenhuma, ela sai
    // As casas de um texto repartidas por andar: { id do andar: texto }. at(x, y): o andar de uma casa, ou null se ela não conta
    function byFloor(text, at) {
      const by = new Map();
      V.rectsIn(text).forEach(([x, y, w, h]) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { const f = at(i, j); if (f) by.set(f.id, (by.get(f.id) || new Set()).add(keyOf(i, j))); } });
      return Object.fromEntries(Array.from(by).map(([id, set]) => [id, textOfSet(set)]));
    }
    /* Dá o mesmo valor a casas de vários andares: elas saem das outras marcas do tipo t e entram na que já tem esse valor, ou numa nova.
       parts: o de byFloor; same(marca): ela já tem o valor; more: os campos de uma nova, ou null para só tirar */
    function stampOps(parts, t, same, more) {
      return Object.entries(parts).flatMap(([id, cells]) => {
        const mine = ed.scene().items.filter((it) => it.k === 'area' && it.t === t && it.f === id);
        const home = more && mine.find(same);
        const ops = mine.filter((it) => it !== home).map((it) => [it, V.cutText(textOf(it), cells)]).filter(([it, left]) => left !== textOf(it)).map(([it, left]) => recut(it, left));
        const all = home ? V.joinText(textOf(home), cells) : '';
        if (home ? all !== textOf(home) : more) ops.push(home ? recut(home, all) : ed.newOp(mark(t, id, cells, more)));
        return ops;
      });
    }

    /* ---------- 2. NÉVOA ---------- */
    const marksAt = (order, t) => ed.scene().items.filter((it) => it.k === 'area' && (t ? it.t === t : K.MARKS.includes(it.t)) && ed.order(it.f) === order);
    // O andar em que se guarda uma marca desta altura: o escolhido, se ele é dela
    const homeAt = (order) => (here() === order ? ed.floor() : ed.scene().floors.find((f) => f.order === order)).id;
    /* As mudanças de um pincel num texto de casas. o: { order: só esta altura, to: só para uma pessoa }. Tirar a névoa é uma marca 'open' no modo
       Manual, em que só aparece o que foi aberto, e 'show' nos outros, em que 'open' é só lembrança */
    function mistOps(pick, text, o) {
      const to = o.to || '';
      const act = pick !== 'clear' ? pick : byEyes() ? 'show' : 'open';
      const parts = o.order !== undefined ? { [o.order]: text } : fog.split(text, here());
      return Object.entries(parts).flatMap(([key, cells]) => {
        const order = Number(key);
        const all = marksAt(order);
        const left = (it) => V.cutText(textOf(it), cells);
        const lasting = act === 'shut' && to && (fog.set().memory === 'group' || all.some((it) => !it.to && it.t !== 'hide' && left(it) !== textOf(it))); // o que é de todos só se esconde de uma pessoa com uma marca dela
        const put = lasting ? 'hide' : act;
        const mine = all.filter((it) => !to || it.to === to);
        const home = mine.find((it) => it.t === put && (it.to || '') === to);
        const ops = mine.filter((it) => it !== home && CUTS[act].includes(it.t) && left(it) !== textOf(it)).map((it) => recut(it, left(it)));
        if (K.MARKS.includes(put)) ops.push(home ? recut(home, V.joinText(textOf(home), cells)) : ed.newOp(mark(put, homeAt(order), cells, to && { to })));
        if (act === 'shut' && !lasting) { const op = fog.cutOp(cells, order, to); if (op.before.back.length) ops.push(op); }
        return ops;
      });
    }
    // Os tokens que um pincel vai entregar a quem ainda não os vê
    function bared(text) {
      const set = fog.set();
      if (!text || !set.warn || actNow().id !== 'clear') return [];
      const parts = Object.fromEntries(Object.entries(fog.split(text, here())).map(([o, cells]) => [o, V.rectsIn(cells)]));
      return ed.scene().items.filter((it) => it.k === 'token' && !isHidden(it) && holds(parts[ed.order(it.f)] || [], ...cellOf(it)) && !fog.sight(it, aim() || 'group'));
    }
    const nameOf = (it) => it.name || 'um token';

    /* ---------- 3. PAREDES ---------- */
    // De que andar é a parede que aparece numa casa desta altura. Devolve o teste
    function wallAt() {
      const scene = ed.scene();
      const level = M.stackOf(scene, here()).filter((f) => f.order === here()).reverse();
      return (x, y) => { const f = level.find((q) => M.inScope(scene, q, x, y)); return f && M.isWall(M.cellAt(f.rows, x, y)) ? f : null; };
    }
    // Só as casas de um texto que são parede
    function onWalls(text) {
      const wall = wallAt();
      const set = new Set();
      V.rectsIn(text).forEach(([x, y, w, h]) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (wall(i, j)) set.add(keyOf(i, j)); });
      return textOfSet(set);
    }
    // A parede inteira que passa por uma casa, deitada e em pé
    function runAt(p) {
      const wall = wallAt();
      const [x, y] = cellOf(p);
      if (!wall(x, y)) return '';
      const end = (dx, dy) => { let n = 0; while (wall(x + dx * (n + 1), y + dy * (n + 1))) n++; return n; };
      const [l, r, u, d] = [end(-1, 0), end(1, 0), end(0, -1), end(0, 1)];
      return V.joinText(l + r || !(u + d) ? [x - l, y, l + r + 1, 1].join() : '', u + d ? [x, y - u, 1, u + d + 1].join() : '');
    }
    const ruleOps = (text) => stampOps(byFloor(text, wallAt()), 'wall', (it) => K.same(it.rule, pen.rule), pen.rule && { rule: pen.rule });
    function setRule(text, g) { // porta e parede traçada guardam a regra nelas mesmas
      const [[x, y, w, h]] = M.areaOf(DRAWN.rect(g.a, g.p)).rects;
      const inside = (it) => { const b = M.boundsOf(it); return b.x >= x && b.y >= y && b.x + b.w <= x + w && b.y + b.h <= y + h; };
      const lone = g.kind === 'rect' ? ed.scene().items.filter((it) => it.k === 'wall' && ed.order(it.f) === here() && inside(it)) : [ed.hit(g.a)].filter(Boolean);
      const door = lone.some((it) => it.k === 'door');
      if (!lone.length && !text) { ctx.toast('Aqui não há parede.'); return; }
      const ops = (door ? [] : ruleOps(text)).concat(lone.map((it) => ed.itemOp(it, Object.assign({ rule: pen.rule || undefined }, it.k === 'wall' && pen.unseen && { show: false }))));
      if (ops.length) ed.commit(ops);
    }
    // Parede pintada de novo, ou apagada, perde a regra própria. f: o andar; rows: como ele vai ficar
    function trimRules(f, rows) {
      return ed.scene().items.filter((it) => it.k === 'area' && it.t === 'wall' && it.f === f.id).flatMap((it) => {
        const { has, box } = M.cellsOf(it);
        const left = M.areaFrom((x, y) => has(x, y) && M.cellAt(rows, x, y) === M.cellAt(f.rows, x, y), box.x, box.y, box.x + box.w, box.y + box.h);
        return left === textOf(it) ? [] : [recut(it, left)];
      });
    }

    /* ---------- 4. DO TOQUE AO FIM DO ARRASTO ----------
       O que cada ferramenta de pintar tem de seu: { kind(): a forma; size() e loose(): o tamanho do pincel e se ele anda fora das casas; color(); says(): o que
       escrever ao lado do ponteiro; whole: { forma: (ponto) => as casas que um toque ali marca }; only(texto): só as que contam; seen(texto): os tokens que elas
       vão entregar; bare: um toque sem casa nenhuma também vale; finish(texto, g): o que fazer com elas }. O painel Altura põe as dele com use() */
    const uses = {
      mist: { kind: () => pen.shape, size: () => pen.size, loose: () => !pen.snap, color: () => actNow().color, seen: bared, finish: (text) => ed.commit(mistOps(actNow().id, text, { to: aim() })) },
      zone: { kind: () => pen.form, size: () => pen.wide, color: () => K.AREAS[pen.type].color, finish: (text) => ed.place(areas.create(pen.type, text)) },
      rule: { kind: () => pen.reach, color: () => '#c79bff', only: onWalls, bare: true, finish: setRule }
    };
    const use = (tool, own) => { uses[tool] = own; };
    const hand = () => uses[ed.tool()];
    const tracing = () => Boolean(hand());
    const sizeNow = () => (hand().size ? hand().size() : 1);
    const looseNow = () => Boolean(hand().loose && hand().loose());
    let room = { key: '', text: '' }; // a sala que está embaixo do ponteiro
    function roomAt(p) {
      const key = [fog.version(), here()].concat(cellOf(p)).join();
      if (room.key !== key) room = { key, text: fog.roomAt(here(), ...cellOf(p)) };
      return room.text;
    }
    const wholeFloor = () => { const { x, y, w, h } = M.extentOf(ed.scene()); return [x, y, w, h].join(); };
    const WHOLE = { room: roomAt, run: runAt, floor: wholeFloor };
    const wholeOf = (kind) => (hand().whole || {})[kind] || WHOLE[kind]; // as formas em que um toque marca um lugar inteiro
    // g: { type: 'zone', kind: a forma, a: onde começou, p: onde está, pts: por onde o laço passou, set: as casas do pincel, text: as casas marcadas }
    function begin(p) {
      const g = { type: 'zone', kind: hand().kind(), a: p, p, pts: [p], set: new Set(), text: '' };
      follow(g, p);
      return g;
    }
    function follow(g, p) {
      const from = g.p;
      const { only, seen } = hand();
      const whole = wholeOf(g.kind);
      g.p = p;
      if (g.kind === 'brush') {
        const n = max(1, ceil(hypot(p.x - from.x, p.y - from.y) * 2));
        for (let i = 1; i <= n; i++) stamp(g.set, { x: from.x + ((p.x - from.x) * i) / n, y: from.y + ((p.y - from.y) * i) / n }, sizeNow(), looseNow());
        g.text = textOfSet(g.set);
      } else if (g.kind === 'house') g.text = whole(p); // uma construção de cada vez: a que está embaixo do ponteiro
      else if (whole) { // cada sala, ou parede, por onde ele passa
        if (!holds(V.rectsIn(g.text), ...cellOf(p)) || g.kind === 'run') g.text = V.joinText(g.text, whole(p));
      } else {
        if (g.kind === 'lasso') { const last = g.pts[g.pts.length - 1]; if (hypot(p.x - last.x, p.y - last.y) > 0.15) g.pts.push(p); }
        g.text = DRAWN[g.kind](g.a, p, g.pts);
      }
      if (only) g.text = only(g.text);
      g.seen = seen ? seen(g.text) : [];
    }
    const MISSED = { room: 'Toque dentro de uma sala.', house: 'Toque numa construção com paredes em volta.' };
    function finish(g) {
      if (g.text || hand().bare) hand().finish(g.text, g); else ctx.toast(MISSED[g.kind] || 'Arraste para dar o tamanho.');
    }
    // Uma área que abre outra parte do mapa, ou um pedido do próprio painel
    const paint = (act, text, order, aside) => ed.commit(mistOps(act, text, { order }), aside);
    // A névoa entra num mapa que estava sem ela: tudo continua à vista, e só fica coberto o que a pessoa cobrir
    const allOpen = () => M.heights(ed.scene()).flatMap((q) => mistOps('open', wholeFloor(), { order: q.order }));
    // Tira tudo o que foi marcado à mão nesta altura
    const clear = () => ed.commit(marksAt(here()).map((it) => ed.itemOp(it, null)));

    /* ---------- 5. NA TELA ---------- */
    const paths = new Map(); // texto: { fill, line }
    function pathOf(text) {
      if (!paths.has(text)) {
        if (paths.size > 12) paths.clear();
        const { rects, has, box } = M.areaOf(text);
        const fill = new Path2D();
        rects.forEach((r) => fill.rect(...r));
        paths.set(text, { fill, line: M.contour(has, box.x, box.y, box.x + box.w, box.y + box.h) });
      }
      return paths.get(text);
    }
    function cells(c, px, text, color, alpha, dash) {
      if (!text) return;
      const { fill, line } = pathOf(text);
      c.save();
      c.globalAlpha = alpha; c.fillStyle = color; c.fill(fill);
      c.globalAlpha = 1; c.strokeStyle = color; c.lineWidth = 2 * px;
      if (dash) c.setLineDash([6 * px, 5 * px]);
      c.stroke(line);
      c.restore();
    }
    // As marcas que a parte aberta do painel Visibilidade mostra. px: um pixel da tela, em casas
    function drawMarks(c, px) {
      const [part, to] = [ed.part(), aim()];
      if (part === 'brush') marksAt(here()).filter((it) => !to || !it.to || it.to === to).forEach((it) => cells(c, px, textOf(it), COLORS[it.t], 0.1, Boolean(it.to)));
      if (part === 'walls') marksAt(here(), 'wall').forEach((it) => cells(c, px, textOf(it), '#c79bff', 0.28));
    }
    // A forma que está na mão. hover: onde o mouse está; g: o arrasto de agora
    function draw(c, px, hover, g) {
      const own = hand();
      if (!own) return;
      const now = g && g.type === 'zone' ? g : null;
      if (!now && !hover) return;
      const at = now ? now.p : hover;
      const kind = own.kind();
      const whole = wholeOf(kind);
      const text = now ? now.text : whole ? whole(at) : kind === 'brush' ? textOfSet(stamp(new Set(), at, sizeNow(), looseNow())) : DRAWN.rect(at, at);
      cells(c, px, text, own.color(), 0.25);
      if (now && kind === 'lasso' && now.pts.length > 1) { c.save(); c.strokeStyle = '#ffffff'; c.lineWidth = 1.5 * px; c.beginPath(); now.pts.forEach((q, i) => (i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y))); c.stroke(); c.restore(); }
      const lost = now ? now.seen : own.seen ? own.seen(text) : [];
      if (lost.length) {
        c.save();
        c.strokeStyle = '#ffd35c'; c.lineWidth = 3 * px;
        lost.forEach((it) => { c.beginPath(); c.arc(it.x, it.y, M.tokenRadius(it) + 4 * px, 0, 7); c.stroke(); });
        c.restore();
      }
      const size = now && (kind === 'rect' ? M.areaOf(text || DRAWN.rect(now.a, now.p)).box : null);
      const says = [own.says && text && own.says(), size && size.w + ' × ' + size.h, now && ['circle', 'cone', 'line'].includes(kind) && (kind === 'circle' ? 'raio de ' : '') + ed.metres(reachOf(kind, now.a, now.p)),
        lost.length && 'Vai mostrar: ' + lost.slice(0, 3).map(nameOf).join(', ') + (lost.length > 3 ? ' e mais ' + (lost.length - 3) : '')].filter(Boolean);
      says.reverse().forEach((line, i) => ed.label(c, px, line, at.x, at.y - i * 20 * px));
    }

    return { pen, aim, acts, actNow, use, tracing, begin, follow, finish, draw, drawMarks, cells, paint, allOpen, clear, trimRules, bared, roomAt, mark, textOf, recut, byFloor, stampOps, marksAt, marks: () => marksAt(here()), rules: () => marksAt(here(), 'wall') };
  }

  Object.assign(K, { createBrushes, FORMS });
})();
