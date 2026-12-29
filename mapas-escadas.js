/* =====================================================================
   VORTEX | mapas-escadas.js
   O que leva um token de uma altura para outra: a escada, a escada de mão, o elevador, a escotilha e o buraco, as peças do Acervo que não
   ficam numa parede. E o que a altura faz com quem se mexe: a queda, o salto e o empurrão, com as contas do livro (mapas-altura.js).

   Para onde uma peça leva se descobre sozinho: a que combina com ela no andar vizinho, o degrau do relevo em volta dela ou o mesmo lugar
   do outro andar. Ela guarda só o que alguém escolheu: to: { f, x, y }, o lugar marcado à mão, e use: { who }, quem pode usar, como numa porta.
   O mapa mede e deixa pronto. Quem confirma a queda, o dano e o lugar é a pessoa.
   Índice: 1 As peças · 2 Para onde leva · 3 Onde se chega · 4 Usar · 5 Saltar e empurrar · 6 Cair · 7 Painel e ações rápidas · 8 No mapa
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const B = window.VORTEX_MAPAS_BANCO;
  const V = window.VORTEX_MAPAS_VISAO;
  const A = window.VORTEX_MAPAS_ALTURA;
  const K = window.VORTEX_MAPAS.kit;
  const { ctx, h, icon, button, ghost, primary, field, select, row, fail } = K;

  /* ---------- 1. AS PEÇAS ----------
     by: como se fala de quem usa · way: 1 sobe, -1 desce; sem ele, quem diz é o estado da peça · arrow: tem o lado do alto e o de baixo ·
     lift: para em vários andares · gap: não tem degrau, e quem passa cai */
  const KINDS = {
    escada: { by: 'pela escada', arrow: true },
    'escada-mao': { by: 'pela escada de mão' },
    elevador: { by: 'de elevador', lift: true },
    escotilha: { by: 'pela escotilha', way: -1 },
    buraco: { by: 'pelo buraco', way: -1, gap: true }
  };
  const kindOf = (it) => (it.k === 'door' && KINDS[it.a]) || null;
  const isStair = (it) => { const q = kindOf(it); return Boolean(q) && !q.lift && !q.way; };
  const wayOf = (it) => kindOf(it).way || (it.state === 'down' ? -1 : 1);
  const isShut = (it) => it.a === 'escotilha' && !A.isHole(it);
  const titleOf = (it) => it.name || M.defOf(it).name;
  const DIRS = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
  const RINGS = 5; // até quantos passos da ponta de uma escada alguém vai parar, se o lugar está cheio
  const PAWS = 9; // de quantos metros quem tem patas leves cai sem se machucar
  const TALL = 2; // quem está tantos metros acima ou abaixo não ocupa a casa
  const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const cellOf = (p) => [Math.floor(p.x), Math.floor(p.y)];
  const listed = (names) => names.join(', ').replace(/, ([^,]*)$/, ' e $1');
  // As casas de uma caixa e as que estão a ring casas em volta dela
  function cellsIn({ x, y, w, h: hh }, ring) {
    const out = [];
    for (let j = Math.floor(y + 0.05) - ring; j < y + hh - 0.05 + ring; j++) for (let i = Math.floor(x + 0.05) - ring; i < x + w - 0.05 + ring; i++) out.push([i, j]);
    return out;
  }
  const cellsOf = (it, ring) => cellsIn(M.boundsOf(it), ring || 0);
  const boxAt = (size, p) => ({ x: p.x - size / 2, y: p.y - size / 2, w: size, h: size });
  // Se um token deste tamanho, posto em p, fica por cima de outro
  const touches = (size, p, q) => Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) < (size + (q.size || 1)) / 2 - 0.05;

  /* ed: o que o editor empresta, o mesmo do painel Visibilidade (mapas-visibilidade.js), com bags: quem alcança uma peça (mapas-recipientes.js),
     itemNow, mayMove(token): se esta pessoa mexe nele, halted(tokens): por que eles não andam agora, faces(token, dx, dy): para onde um boneco
     se vira, markPart(aviso, fn), publish(rolagem, nome, token): mostra a todos, tell(tipo, dados): manda um sinal, e toll(id, metros): quanto do
     deslocamento a próxima mudança de um token gasta (mapas-assistente.js) */
  function createStairs(ed) {
    const { gm, live, links, fog, areas, bags } = ed;
    const level = (it) => ed.order(it.f);
    const nameOf = (token) => (links.who(token) || {}).name || token.name || 'Alguém';
    const bold = (token) => h('strong', '', nameOf(token));
    const unit = () => ed.scene().grid.unit || A.CASE;
    const tokens = () => ed.scene().items.filter((it) => it.k === 'token');

    /* ---------- 2. PARA ONDE LEVA ---------- */
    const shown = (f) => !M.isHidden(ed.scene(), f);
    const levels = () => M.heights(ed.scene()).filter((q) => q.floors.some(shown)); // da mais baixa para a mais alta
    const levelName = (order) => (levels().find((q) => q.order === order) || { name: 'outro andar' }).name;
    const nextTo = (order, way) => (way > 0 ? levels().find((q) => q.order > order) : levels().reverse().find((q) => q.order < order));
    // O andar em que se pisa numa casa, nesta altura. No Térreo vale até onde não há piso
    function footing(order, x, y) {
      const f = M.landing(ed.scene(), x, y, order, true);
      return f && f.order === order && (!order || M.covers(ed.scene(), f, x, y)) ? f : null;
    }
    // A peça do outro lado: entre as que servem, a mais perto
    function mateOf(it, order, fits) {
      const near = (q) => far(it, q) <= (Math.max(...M.spanOf(it)) + Math.max(...M.spanOf(q))) / 2 + 1;
      return ed.scene().items.filter((q) => kindOf(q) && level(q) === order && shown(A.floorOf(ed.scene(), q.f)) && fits(q) && near(q)).sort((a, b) => far(it, a) - far(it, b))[0] || null;
    }
    // As casas a que se chega de cima de uma peça sem atravessar parede, das mais perto para as mais longe: [{ i, x, y, n: quantos passos }]
    function around(order, cells, rings) {
      const { f, box } = fog.level(order);
      const [out, seen] = [[], new Set()];
      const add = (x, y, n) => { const i = V.spotIn(box, x, y); if (i >= 0 && !seen.has(i)) { seen.add(i); out.push({ i, x, y, n }); } };
      cells.forEach(([x, y]) => add(x, y, 0));
      for (let k = 0; k < out.length && out[k].n < rings; k++) {
        const { i, x, y, n } = out[k];
        DIRS.forEach(([dx, dy]) => { const j = V.spotIn(box, x + dx, y + dy); if (j >= 0 && V.steps(f, i, j, null)) add(x + dx, y + dy, n + 1); });
      }
      return out;
    }
    // No meio de um andar, uma escada liga as duas alturas do relevo em volta dela. token: quem vai; sem ele, vale a seta da escada
    function ledgeOf(it, token) {
      const { land, box } = fog.level(level(it));
      if (!land.ground) return null;
      const all = around(level(it), cellsOf(it), 2).map(({ i }) => land.ground[i]);
      const [low, high] = [Math.min(...all), Math.max(...all)];
      if (high - low <= 0.5) return null;
      const from = token && land.ground[V.spotIn(box, ...cellOf(token))];
      const up = token ? from - low < high - from : wayOf(it) > 0;
      return { low, high, up, to: up ? high : low };
    }
    // A ponta por onde se sai de uma escada: quem sobe, do lado do alto dela; quem desce, do outro
    function tipOf(it, way) {
      if (!kindOf(it).arrow) return it;
      const a = ((it.rot || 0) * Math.PI) / 180;
      const d = way * (it.h / 2 + 0.5);
      return { x: it.x + Math.sin(a) * d, y: it.y - Math.cos(a) * d };
    }
    /* O destino de uma peça, ou null: { order: a altura, cells: as casas em que se chega, tip: o ponto de que se quer ficar mais perto, twin: a
       peça de lá, onto: pode parar em cima dela, ground: a altura do chão de lá, quando não é a do lugar da peça, ledge, drop: chega em queda } */
    function goalOf(it, token) {
      const sc = ed.scene();
      if (it.to) {
        const f = sc.floors.find((q) => q.id === it.to.f);
        return f && shown(f) ? { order: f.order, cells: [cellOf(it.to)], tip: it.to, onto: true } : null;
      }
      const [way, here] = [wayOf(it), level(it)];
      const next = nextTo(here, way);
      const twin = next ? mateOf(it, next.order, (q) => (isStair(q) ? (q.state === 'down') === (way > 0) : way > 0 && Boolean(kindOf(q).way))) : null;
      if (twin) return { order: next.order, cells: cellsOf(twin), tip: tipOf(twin, way), twin };
      const ledge = isStair(it) ? ledgeOf(it, token) : null;
      if (ledge) return { order: here, cells: cellsOf(it), tip: tipOf(it, ledge.up ? 1 : -1), ground: ledge.to, ledge };
      if (kindOf(it).gap) { // sem escada embaixo, é queda, do lado do buraco em que a pessoa está
        const mid = (q) => ({ x: q[0] + 0.5, y: q[1] + 0.5 });
        const [edge] = cellsOf(it).sort((a, b) => far(mid(a), token || it) - far(mid(b), token || it));
        const f = M.landing(sc, ...edge, here - 1, true);
        return f && f.order < here && footing(f.order, ...edge) ? { order: f.order, cells: [edge], tip: mid(edge), onto: true, drop: true } : null;
      }
      return next && cellsOf(it, 1).some(([x, y]) => footing(next.order, x, y)) ? { order: next.order, cells: cellsOf(it), tip: tipOf(it, way), onto: true } : null;
    }
    // Os andares em que um elevador para, de cima para baixo: onde há outro elevador no lugar dele ou, se não há nenhum, onde há chão
    function stopsOf(it) {
      const twins = new Map(levels().filter((q) => q.order !== level(it)).map((q) => [q.order, mateOf(it, q.order, (x) => Boolean(kindOf(x).lift))]));
      const paired = Array.from(twins.values()).some(Boolean);
      const stops = levels().filter((q) => q.order === level(it) || (paired ? twins.get(q.order) : cellsOf(it).some(([x, y]) => footing(q.order, x, y))));
      return stops.reverse().map((q) => {
        const twin = twins.get(q.order) || null;
        return { order: q.order, name: q.name, here: q.order === level(it), twin, off: Boolean(twin) && twin.state === 'locked', goal: { order: q.order, cells: cellsOf(twin || it), tip: twin || it, onto: true } };
      });
    }

    /* ---------- 3. ONDE SE CHEGA ----------
       A casa livre mais perto da ponta, no chão da altura certa e sem atravessar parede. gone: os tokens que já mudaram nesta mesma vez */
    function seat(token, goal, gone) {
      const sc = ed.scene();
      const size = token.size || 1;
      const { f, land, box, rows } = fog.level(goal.order);
      const grid = Object.assign({}, sc.grid, { snap: true });
      const ground = (x, y) => (land.ground ? land.ground[V.spotIn(box, x, y)] : 0);
      const [door] = goal.cells.slice().sort((a, b) => Math.hypot(a[0] + 0.5 - goal.tip.x, a[1] + 0.5 - goal.tip.y) - Math.hypot(b[0] + 0.5 - goal.tip.x, b[1] + 0.5 - goal.tip.y));
      const at = goal.ground === undefined ? ground(...door) : goal.ground;
      const onto = new Set(goal.cells.map(String));
      const others = tokens().filter((q) => q.id !== token.id && !gone.some((x) => x.id === q.id)).concat(gone).filter((q) => level(q) === goal.order);
      const [best] = around(goal.order, goal.cells, RINGS).flatMap(({ x, y }) => {
        const p = M.snap(grid, x + 0.5, y + 0.5, size, size);
        const under = cellsIn(boxAt(size, p), 0);
        if (others.some((q) => touches(size, p, q)) || !under.every(([a, b]) => { const i = V.spotIn(box, a, b); return i >= 0 && !f.move[i] && Math.abs(ground(a, b) - at) <= 0.5 && footing(goal.order, a, b); })) return [];
        const cost = far(p, goal.tip) + (!goal.onto && under.some((q) => onto.has(String(q))) ? 2 : 0) + (under.some(([a, b]) => M.cellAt(rows, a, b) === M.EMPTY) ? 4 : 0);
        return [{ x: p.x, y: p.y, cost }];
      }).sort((a, b) => a.cost - b.cost);
      const { x, y } = best || M.snap(grid, door[0] + 0.5, door[1] + 0.5, size, size); // sem lugar nenhum: em cima da peça mesmo
      return { x, y, f: (M.landing(sc, Math.floor(x), Math.floor(y), goal.order, true) || M.ground(sc)).id };
    }
    // Quantos metros um token sobe (ou desce, negativo) até o destino
    const riseOf = (token, goal) => A.riseTo(ed.scene(), token, Object.assign({}, token, { up: undefined }, seat(token, goal, [])));

    /* ---------- 4. USAR ---------- */
    // Os tokens ao lado de uma peça em que esta pessoa mexe, do mais perto para o mais longe
    const beside = (it) => tokens().filter((q) => bags.beside(q, it) && ed.mayMove(q)).sort((a, b) => far(a, it) - far(b, it));
    // Quem vai: os escolhidos que estão ao lado ou, sem nenhum, o mais perto. Lança por que não dá
    function ridersOf(it) {
      if (!tokens().some(ed.mayMove)) throw fail(gm ? 'Não há token neste mapa.' : 'Primeiro ligue um token do mapa à sua ficha.');
      const all = beside(it);
      if (!all.length) throw fail('Chegue mais perto: ' + (gm ? 'o' : 'o seu') + ' token precisa estar ao lado.');
      const able = all.filter((q) => !bags.closedTo(it, q, 'funciona'));
      if (!able.length) throw fail(bags.closedTo(it, all[0], 'funciona'));
      const picked = ed.chosen().filter((q) => able.some((x) => x.id === q.id));
      return picked.length ? picked : able.slice(0, 1);
    }
    const calm = new Set(); // quem acabou de mudar de altura sem cair
    function carry(list, goal, kind) {
      const why = ed.halted(list);
      if (why) throw fail(why);
      const lid = goal.twin && isShut(goal.twin) ? goal.twin : null; // a escotilha em cima da escada de mão
      if (lid && lid.state === 'locked' && !gm) throw fail(titleOf(lid) + ' está com a tranca fechada.');
      const sc = ed.scene();
      const gone = [];
      const [cx, cy] = [0, 1].map((n) => goal.cells.reduce((sum, q) => sum + q[n] + 0.5, 0) / goal.cells.length);
      const ops = list.map((token) => {
        const to = seat(token, goal, gone);
        gone.push(Object.assign({}, token, to, { up: undefined }));
        return ed.itemOp(token, Object.assign({ up: undefined }, to, ed.faces(token, to.x - cx, to.y - cy)));
      });
      const rise = A.riseTo(sc, list[0], gone[0]);
      const away = goal.order !== level(list[0]);
      if (!goal.drop) list.forEach((q) => calm.add(q.id));
      list.forEach((q) => ed.toll(q.id, goal.drop ? unit() : kind.lift ? (links.who(q) || {}).move || 0 : Math.max(1, A.costOf(sc, rise)) * unit()));
      ed.commit(ops.concat(lid && lid.state === 'closed' ? ed.itemOp(lid, { state: 'open' }) : []));
      if (gm) ed.choose(list[0].id); // a vista vai junto. A de quem joga já segue o token, e as alças dele ficariam por cima da peça
      if (goal.drop) return;
      const verb = (one, many) => (list.length > 1 ? many : one);
      ctx.toast(listed(list.map(nameOf)) + ' ' + (rise ? (rise > 0 ? verb('subiu ', 'subiram ') : verb('desceu ', 'desceram ')) + A.text(Math.abs(rise)) : verb('passou ', 'passaram ') + kind.by) + (away ? ', para ' + levelName(goal.order) : '') + '.' +
        (rise ? (kind.lift ? ' Gasta o movimento da vez.' : ' Gasta ' + ctx.plural(A.costOf(sc, rise), 'casa', 'casas') + ' de deslocamento.') : ''));
    }
    // Leva os tokens por uma peça, sem perguntar nada além do andar de um elevador
    function take(it, list) {
      const now = ed.itemNow(it);
      const riders = list.map(ed.itemNow).filter((q) => q && now && bags.beside(q, now));
      if (!riders.length) throw fail('Já saiu de perto.');
      if (kindOf(now).lift) { openLift(now, riders); return; }
      const goal = goalOf(now, riders[0]);
      if (!goal) throw fail(titleOf(now) + ' ainda não leva a lugar nenhum.');
      carry(riders, goal, kindOf(now));
    }
    // Quem joga toca numa delas. A escotilha fechada é como uma porta (mapas-recipientes.js)
    const usable = (it) => Boolean(live) && !gm && Boolean(kindOf(it)) && !isShut(it);
    function use(it) {
      const riders = ridersOf(it);
      const [first] = riders;
      const goal = kindOf(it).lift ? null : goalOf(it, first);
      const hatch = it.a === 'escotilha' && it.state === 'open';
      if (goal && goal.drop) {
        areas.card([bold(first), ' pode pular aqui. A queda é de ' + A.text(-riseOf(first, goal)) + '.'], [primary('Pular', () => take(it, riders)), ghost('Agora não', () => {})], 'way' + it.id);
      } else if (hatch) {
        areas.card([bold(first), goal ? ' está na escotilha. Embaixo dela fica ' + levelName(goal.order) + '.' : ' está na escotilha, que não tem nada embaixo.'],
          [goal && primary('Descer ' + A.text(-riseOf(first, goal)), () => take(it, riders)), ghost('Fechar a escotilha', () => bags.use(ed.itemNow(it)))].filter(Boolean), 'way' + it.id);
      } else take(it, riders);
    }
    function openLift(it, riders) {
      if (it.state === 'locked' && !gm) throw fail('O elevador está sem energia.');
      const stops = stopsOf(it);
      if (stops.length < 2) throw fail('O elevador ainda não leva a outro andar.');
      let close = null;
      const line = (q) => {
        if (q.here) {
          const li = h('li', 'mp-stack__me', icon('right'), h('span', 'mp-stack__text', h('strong', '', q.name), h('small', '', 'O andar de agora')));
          li.setAttribute('aria-current', 'true');
          return li;
        }
        const rise = riseOf(riders[0], q.goal);
        const b = button(icon(rise < 0 ? 'down' : 'up'), 'mp-stack__row', () => { close(); carry(riders.map(ed.itemNow).filter(Boolean), q.goal, kindOf(it)); });
        b.append(h('span', 'mp-stack__text', h('strong', '', q.name), h('small', '', q.off ? 'Sem energia' : A.riseText(rise))));
        b.disabled = q.off && !gm;
        return h('li', '', b);
      };
      ({ close } = K.modal(titleOf(it), [h('p', 'block__hint', 'Para onde ' + listed(riders.map(nameOf)) + (riders.length > 1 ? ' vão?' : ' vai?')), h('ul', 'mp-stack', ...stops.map(line))], (done) => [ghost('Cancelar', () => done(null))]));
    }

    /* ---------- 5. SALTAR E EMPURRAR ----------
       Os lugares possíveis ficam pintados no mapa, e um toque escolhe um deles.
       aim: { id: de quem é, card: o cartão no alto do mapa, make(token): Map(casa: lugar), why(token, x, y): por que uma casa não serve, go(token, lugar) }
       Um lugar: { x, y, f, at: a casa, soft: aparece mais fraco, fall: de quantos metros é a queda, hot: aparece em vermelho, says } */
    let aim = null;
    const aiming = () => Boolean(aim) && aim.card.isConnected;
    function cancel() { // devolve se havia o que cancelar
      const was = aiming();
      if (aim) aim.card.remove();
      aim = null;
      if (was) ed.redraw();
      return was;
    }
    function startAim(token, words, acts, o) {
      ed.release();
      if (!ed.wide()) { ed.showDrawer(false); ed.lookAt(token); } // numa tela estreita, o cartão ficaria por cima dele
      const card = areas.card(words, acts, 'aim', '', () => { if (aim && aim.card === card) cancel(); });
      aim = Object.assign({ id: token.id, card }, o);
      ed.redraw();
    }
    function spots() { // os lugares, com o mapa como está agora
      const token = ed.itemNow({ id: aim.id });
      const { items, floors } = ed.scene();
      if (aim.items !== items || aim.floors !== floors) Object.assign(aim, { items, floors, spots: token ? aim.make(token) : new Map() });
      return aim.spots;
    }
    function tap(p) {
      const token = ed.itemNow({ id: aim.id });
      const spot = spots().get(A.spot(p.x, p.y));
      if (!token) { cancel(); return; }
      if (!spot) { const why = aim.why(token, ...cellOf(p)); if (why) throw fail(why); return; }
      const { go } = aim;
      cancel();
      go(token, spot);
    }
    const keep = (list) => new Map(list.map((q) => [A.spot(...q.at), q]));
    const goTo = (token, q) => ed.commit([ed.itemOp(token, Object.assign({ x: q.x, y: q.y, f: q.f, up: undefined }, ed.faces(token, q.x - token.x, q.y - token.y)))]);
    // O campo desta altura, para andar por ele em metros: { f, box, base, ground, stands }
    function fieldOf(order) {
      const { f, land, box } = fog.level(order);
      return { f, box, base: land.base, ground: land.ground || new Float32Array(box.w * box.h), stands: A.standsOf(ed.scene(), order, box, land) };
    }
    /* Se um token salta para uma casa. jump: o de A.jumpOf. Devolve o teste: ele dá o lugar ou, por escrito, por que não */
    function leapFrom(token, jump) {
      const sc = ed.scene();
      const [order, size] = [level(token), token.size || 1];
      const { feet } = A.feetOf(sc, token);
      const { f, box, base, ground } = fieldOf(order);
      const climb = { from: null, to: ground, max: 0, z: feet + jump.high - base }; // passa por cima do que é mais baixo do que o salto
      const grid = Object.assign({}, sc.grid, { snap: true });
      const others = tokens().filter((q) => q.id !== token.id && (gm || fog.sight(q, 'me')));
      const known = (n, x, y) => gm || !fog.on() || fog.knows('me', n, x, y) > 0;
      const clear = (p) => {
        const n = Math.ceil(Math.max(Math.abs(p.x - token.x), Math.abs(p.y - token.y)));
        let i = V.spotIn(box, ...cellOf(token));
        for (let k = 1; k <= n; k++) {
          const j = V.spotIn(box, Math.floor(token.x + ((p.x - token.x) * k) / n), Math.floor(token.y + ((p.y - token.y) * k) / n));
          if (j < 0 || (j !== i && !V.steps(f, i, j, climb))) return false;
          i = j;
        }
        return true;
      };
      return (x, y) => {
        const metres = M.cellsBetween(token, { x: x + 0.5, y: y + 0.5 }, sc.grid) * unit();
        if (metres > jump.far + 0.01) return 'Longe demais: são ' + A.text(metres) + ', e o salto vai até ' + A.text(jump.far) + '.';
        const p = M.snap(grid, x + 0.5, y + 0.5, size, size);
        const to = M.landing(sc, ...cellOf(p), order, true);
        if (!to || !(known(order, x, y) || known(to.order, x, y))) return 'Esse lugar ainda é desconhecido.';
        const spot = { x: p.x, y: p.y, f: to.id, at: [x, y] };
        const rise = A.feetOf(sc, spot).feet - feet;
        if (rise > jump.high + 0.01) return 'Ali fica ' + A.text(rise) + ' acima, e o salto alto vai até ' + A.text(jump.high) + '.';
        const there = fog.level(to.order);
        if (!clear(p) || cellsIn(boxAt(size, p), 0).some(([a, b]) => { const i = V.spotIn(there.box, a, b); return i < 0 || there.f.move[i]; })) return 'Há uma parede no caminho.';
        if (others.some((q) => level(q) === to.order && touches(size, p, q) && Math.abs(A.feetOf(sc, q).feet - feet - rise) < TALL)) return 'Já tem alguém ali.';
        const up = Math.abs(rise) > 0.4 ? A.riseText(rise) : '';
        return Object.assign(spot, { metres, soft: metres > jump.farStill + 0.01 || rise > jump.highStill + 0.01, fall: -rise >= A.FALL ? -rise : 0, says: [A.text(metres), up].filter(Boolean).join(' · ') });
      };
    }
    const testOf = (token) => { const { tests } = links.who(token) || {}; const all = tests ? tests() : []; return all.find((t) => t.id === 's:atletismo') || all.find((t) => t.id === 'a:corpo') || null; };
    async function athletics(token) { // a rolagem de Atletismo, na tela de todos
      const r = ctx.rollTest(testOf(token).make());
      await ed.publish(r, nameOf(token), token);
      return r.total;
    }
    function leap(token, more) { // more: quantos metros um teste de Atletismo somou
      const why = ed.halted([token]);
      if (why) throw fail(why);
      const jump = A.jumpOf(links.body(token), links.gear(token).leap);
      jump.far += more || 0;
      const test = more === undefined && testOf(token) && ghost('Testar Atletismo', async () => { const total = await athletics(token); leap(ed.itemNow(token) || token, Math.max(0, Math.floor((total - 6) / 2))); });
      const says = ' salta ' + A.text(jump.farStill) + ' parado ou ' + A.text(jump.far) + ' com 3 m de corrida' + (more ? ', já com ' + A.text(more) + ' do teste' : '') + '. Toque na casa aonde vai.';
      startAim(token, [bold(token), says], [test, ghost('Cancelar', () => {})].filter(Boolean), {
        make(now) {
          const [judge, reach] = [leapFrom(now, jump), Math.ceil(jump.far / unit())];
          return keep(cellsIn(boxAt(now.size || 1, now), reach).map(([x, y]) => judge(x, y)).filter((q) => q.at && q.metres));
        },
        why: (now, x, y) => { const q = leapFrom(now, jump)(x, y); return typeof q === 'string' ? q : ''; },
        go(now, q) {
          ed.toll(now.id, A.costOf(ed.scene(), q.metres) * unit());
          goTo(now, q);
          ctx.toast(nameOf(now) + ' saltou ' + A.text(q.metres) + '. Gasta ' + ctx.plural(A.costOf(ed.scene(), q.metres), 'casa', 'casas') + ' de deslocamento' + (q.soft ? ', depois de 3 m de corrida' : '') + '.');
        }
      });
    }
    // Por onde alguém vai se é empurrado n casas para um lado: até a parede, o degrau, outro token ou a borda de uma queda
    function pushWay(token, [dx, dy], n) {
      const sc = ed.scene();
      const [order, size] = [level(token), token.size || 1];
      const { f, box, ground, stands } = fieldOf(order);
      const climb = { from: stands, to: ground, max: 0.5, z: null };
      const others = tokens().filter((q) => q.id !== token.id && level(q) === order);
      const out = [];
      let from = token;
      for (let k = 1; k <= n; k++) {
        const p = { x: token.x + dx * k, y: token.y + dy * k };
        const [i, j] = [from, p].map((q) => V.spotIn(box, ...cellOf(q)));
        const blocked = i < 0 || j < 0 || !V.steps(f, i, j, climb) || cellsIn(boxAt(size, p), 0).some(([a, b]) => { const c = V.spotIn(box, a, b); return c < 0 || f.move[c]; }) || others.some((q) => touches(size, p, q) && Math.abs(A.feetOf(sc, q).feet - A.feetOf(sc, from).feet) < TALL);
        const to = blocked ? null : M.landing(sc, ...cellOf(p), order, true);
        if (!to) break;
        const down = A.feetOf(sc, from).feet - A.feetOf(sc, { f: to.id, x: p.x, y: p.y }).feet;
        const fall = down >= A.FALL ? down : 0;
        out.push({ x: p.x, y: p.y, f: to.id, at: cellOf(p), metres: k * unit(), fall, soft: true, says: fall ? 'queda de ' + A.text(fall) : A.text(k * unit()) });
        if (fall || to.order !== order) break;
        from = Object.assign({}, token, { x: p.x, y: p.y, up: undefined });
      }
      if (out.length) out[out.length - 1].soft = false; // é aqui que ele para
      return out;
    }
    // metres: quanto o empurrão leva; by: quem empurrou, se veio de uma manobra
    function push(token, metres, by) {
      const n = Math.max(1, Math.round(metres / unit()));
      const go = (now, q) => { ed.toll(now.id, 0); goTo(now, q); ctx.toast(nameOf(now) + ' foi empurrado ' + A.text(q.metres) + '.'); };
      const other = (d) => ghost((d < 0 ? '– ' : '+ ') + A.text(unit()), () => push(ed.itemNow(token) || token, (n + d) * unit(), by));
      const away = by && DIRS.map((q) => [q, (q[0] * (token.x - by.x) + q[1] * (token.y - by.y)) / Math.hypot(...q)]).sort((a, b) => b[1] - a[1])[0][0];
      const back = away && primary('Para longe de ' + nameOf(by), () => { const now = ed.itemNow(token); const stop = now && pushWay(now, away, n).pop(); if (!stop) throw fail('Desse lado não há para onde ir.'); go(now, stop); });
      startAim(token, [bold(token), ' é empurrado ' + A.text(n * unit()) + '. Toque em onde ele para.'], [back, n > 1 && other(-1), other(1), ghost('Cancelar', () => {})].filter(Boolean), {
        make: (now) => keep(DIRS.flatMap((dir) => pushWay(now, dir, n))),
        why: () => 'O empurrão não chega ali.', go
      });
    }

    /* ---------- 6. CAIR ----------
       Quem moveu o token e o deixou 3 metros ou mais abaixo recebe a queda medida. Escada, elevador, passagem e desfazer não contam */
    let was = null; // a cena como estava da última vez
    const hands = new Set(); // os tokens que este aparelho acabou de mover
    let quiet = false; // a próxima mudança é de desfazer
    function look() {
      const [old, sc] = [was, Object.assign({}, ed.scene())];
      const moved = quiet ? [] : Array.from(hands).filter((id) => !calm.has(id));
      was = sc;
      quiet = false;
      hands.clear();
      calm.clear();
      if (!old || !live) return;
      moved.forEach((id) => {
        const [a, b] = [old, sc].map((q) => q.items.find((it) => it.id === id && it.k === 'token'));
        if (!a || !b || (a.x === b.x && a.y === b.y)) return; // trocar só o andar, no painel, é arrumação
        const to = A.feetOf(sc, b);
        const drop = A.feetOf(old, a).feet - to.feet;
        if (drop >= A.FALL && !to.flies && !gentle(a, b)) fallen(b, drop, a);
      });
    }
    // Desceu andando: há um caminho curto em que nenhum passo cai 3 metros
    function gentle(a, b) {
      if (level(a) !== level(b)) return false;
      const { f, stands } = fieldOf(level(b));
      const path = V.walk(f, b, a, null, { from: stands, to: stands, max: A.FALL - 0.01, z: null }); // de trás para a frente: o que se conta é quanto cada passo sobe
      return Boolean(path) && path.length <= Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) * 1.6 + 4;
    }
    // back: onde o token estava. Quem joga volta para lá se tiver sido sem querer
    function fallen(token, metres, back) {
      const { land } = links.gear(token);
      if (land === 'paws' && metres <= PAWS) { areas.note([bold(token), ' caiu ' + A.text(metres) + ' de pé, sem se machucar.']); return; }
      const undo = () => {
        const now = ed.itemNow(token);
        if (!now || now.x !== token.x || now.y !== token.y) throw fail(nameOf(token) + ' já saiu de lá.');
        calm.add(token.id);
        ed.toll(token.id, 0);
        ed.commit([ed.itemOp(now, { x: back.x, y: back.y, f: back.f, up: back.up, walk: back.walk })]);
      };
      const card = areas.card([bold(token), ' caiu ' + A.text(metres) + '. São ' + A.fallDice(metres) + 'd6 de impacto.'], [primary('Rolar a queda', () => rollFall(token.id, metres)), gm ? ghost('Não caiu', () => {}) : ghost('Voltar', undo)], 'fall' + token.id);
      if (gm) setTimeout(() => card.remove(), 20000); else ed.tell('fall', { token: token.id, metres });
    }
    async function rollFall(id, metres) {
      const token = ed.itemNow({ id });
      if (!token) return;
      const expr = A.fallDice(metres) + 'd6';
      const { detail, total } = M.rollDice(expr);
      await ed.publish({ expr, label: 'Queda de ' + A.text(metres), detail, total, flag: '' }, nameOf(token), token);
      verdict(id, total, links.gear(token).land);
    }
    // A conta da queda, menos a Defesa. land: como ele cai, e 'feet' é quem conseguiu cair de pé
    function verdict(id, total, land) {
      const token = ed.itemNow({ id });
      if (!token) return;
      const rec = links.who(token) || {};
      const guard = rec.layers ? rec.def || 0 : 0;
      const soft = land === 'paws' || land === 'feet';
      const hurt = Math.floor(Math.max(0, total - guard) / (soft ? 2 : 1));
      const says = [': a queda deu ' + total + (guard ? ', menos ' + guard + ' de Defesa' : '') + (soft ? ', pela metade por cair de pé' : '') + '. ', hurt ? ctx.plural(hurt, 'ponto', 'pontos') + ' de dano' : 'Nenhum dano passa', soft ? '.' : ', e fica Caído.'].join('');
      const feet = async () => { const n = await athletics(token); if (n < 10) ctx.toast(nameOf(token) + ' não caiu de pé.'); verdict(id, total, n < 10 ? '' : 'feet'); };
      areas.card([bold(token), says], [(hurt || !soft) && primary('Aplicar', () => areas.harm(id, hurt, 'Impacto', soft ? '' : 'Caído')), land === 'half' && testOf(token) && ghost('Cair de pé: Atletismo 10', feet)].filter(Boolean), 'fall' + id);
    }
    // Quem voava e para de voar cai no chão da própria casa
    function drop(token) {
      const now = ed.itemNow(token);
      const { feet } = A.feetOf(ed.scene(), now);
      ed.commit([ed.itemOp(now, { up: undefined })]);
      const landed = ed.itemNow(token);
      const metres = feet - A.feetOf(ed.scene(), landed).feet;
      if (metres >= A.FALL) fallen(landed, metres, now);
    }
    // No aparelho de quem mestra: alguém caiu noutro
    function heard(kind, d) {
      const token = gm && kind === 'fall' && ed.itemNow({ id: d.token });
      if (token && Number(d.metres) > 0) areas.note([bold(token), ' caiu ' + A.text(Number(d.metres)) + '. A rolagem está com quem joga.']);
    }

    /* ---------- 7. PAINEL E AÇÕES RÁPIDAS ---------- */
    function whereText(it) { // para onde uma peça leva, por escrito
      if (kindOf(it).lift) { const names = stopsOf(it).map((q) => q.name).reverse(); return names.length > 1 ? 'Para em ' + listed(names) + '.' : 'Ainda não leva a outro andar.'; }
      const goal = goalOf(it);
      if (!goal) return it.to ? 'O lugar marcado não existe mais.' : 'Ainda não leva a lugar nenhum: não há ' + (wayOf(it) > 0 ? 'andar em cima dela.' : 'andar embaixo dela.');
      if (goal.ledge) return 'Liga as duas alturas daqui, ' + A.text(goal.ledge.low) + ' e ' + A.text(goal.ledge.high) + '.';
      const name = levelName(goal.order);
      return it.to ? (goal.order === level(it) ? 'Um ponto deste andar.' : name + ', no lugar marcado.') : goal.drop ? name + ', em queda.' : goal.twin ? name + ', até ' + titleOf(goal.twin) + '.' : name + ', no mesmo lugar.';
    }
    // As peças que faltam nos outros andares para dar para voltar: as mudanças que põem elas
    function pairOps(it) {
      const sc = ed.scene();
      const kind = kindOf(it);
      const goals = it.to || kind.gap ? [] : kind.lift ? (stopsOf(it).some((q) => q.twin) ? [] : stopsOf(it).filter((q) => !q.here).map((q) => q.goal)) : [goalOf(it)].filter((q) => q && !q.twin && !q.ledge);
      return goals.flatMap(({ order }) => {
        const f = M.floorAt(sc, ...cellOf(it), order);
        if (!f || !shown(f)) return [];
        const ladder = it.a === 'escotilha' && Object.assign(M.pieceItem('escada-mao', true), M.snap(Object.assign({}, sc.grid, { snap: true }), it.x, it.y, 1, 2), { l: it.l, z: it.z });
        return [ed.newOp(Object.assign({}, ladder || it, !kind.lift && !ladder && { state: wayOf(it) > 0 ? 'down' : 'up' }, { id: B.newId(), f: f.id, by: ed.me }))];
      });
    }
    function form(it, o) { // o: { change }, como no formulário de mapas.js
      if (!gm || !kindOf(it)) return [];
      const mark = () => ed.markPart('Toque no lugar de chegada. Você pode trocar de andar antes.', (b) => {
        o.change({ to: { f: ed.floor().id, x: b.x + Math.floor((b.w - 1) / 2) + 0.5, y: b.y + Math.floor((b.h - 1) / 2) + 0.5 } });
        ed.choose(it.id);
      });
      const pair = pairOps(it);
      const near = beside(it).slice(0, 4);
      return [
        h('h3', 'mp-sub', 'Leva para'),
        h('p', 'block__hint', whereText(it)),
        pair.length > 0 && row(ghost(kindOf(it).lift ? 'Pôr nos outros andares' : 'Pôr a outra ponta', () => ed.commit(pairOps(ed.itemNow(it)))), h('span', 'row__meta', 'Sem ela não dá para voltar')),
        !kindOf(it).lift && row(ghost(it.to ? 'Marcar outro lugar' : 'Marcar o lugar', mark), it.to && ghost('Voltar ao automático', () => o.change({ to: undefined }))),
        field('Quem usa', select([['', 'Todos'], ['gm', 'Só você']].concat(areas.teams()), (it.use || {}).who || '', (who) => o.change({ use: who ? { who } : undefined }))),
        near.length > 0 && row(...near.map((q) => primary('Levar ' + nameOf(q), () => take(it, [q]))))
      ].filter(Boolean);
    }
    // As ações rápidas de uma destas peças e as de um token: [nome, ação]
    function acts(it) {
      if (kindOf(it)) return gm ? beside(it).slice(0, 3).map((q) => ['Levar ' + nameOf(q), () => take(it, [q])]) : [];
      if (it.k !== 'token' || !ed.mayMove(it)) return [];
      const near = ed.scene().items.filter((q) => kindOf(q) && !isShut(q) && bags.beside(it, q) && !bags.closedTo(q, it, 'funciona')).sort((a, b) => far(it, a) - far(it, b)).slice(0, 2);
      const ways = near.flatMap((q) => {
        const kind = kindOf(q);
        if (kind.lift) return [['Usar o elevador', () => take(q, [it])]];
        const goal = goalOf(q, it);
        return goal ? [[goal.drop ? 'Pular no buraco' : (riseOf(it, goal) < 0 ? 'Descer ' : 'Subir ') + kind.by, () => take(q, [it])]] : [];
      });
      return ways.concat(live ? [['Saltar', () => leap(it)]] : [], live && gm ? [['Empurrar', () => push(it, A.CASE)]] : []);
    }

    /* ---------- 8. NO MAPA ---------- */
    // A marca no canto da peça, para quem joga e está ao lado dela
    function badge(it) {
      if (!usable(it)) return '';
      const [first] = beside(it).filter((q) => !bags.closedTo(it, q, 'funciona'));
      const goal = first && !kindOf(it).lift && goalOf(it, first);
      return !first ? '' : kindOf(it).lift ? 'lift' : !goal ? '' : (goal.ledge ? goal.ledge.up : wayOf(it) > 0) ? 'up' : 'down';
    }
    const [GO, DROP] = ['99, 214, 232', '255, 107, 87'];
    // Os lugares do salto ou do empurrão e, com uma destas peças escolhida, para onde ela leva. px: um pixel da tela, em casas
    function draw(c, px, hover) {
      if (aiming()) {
        const list = Array.from(spots().values());
        const over = hover && aim.spots.get(A.spot(hover.x, hover.y));
        c.save();
        c.lineWidth = 1.5 * px;
        list.forEach((q) => {
          const color = q.fall || q.hot ? DROP : GO;
          c.fillStyle = 'rgba(' + color + ', ' + (q === over ? 0.6 : q.soft ? 0.18 : 0.38) + ')';
          c.fillRect(q.at[0], q.at[1], 1, 1);
          c.strokeStyle = 'rgba(' + color + ', ' + (q.soft ? 0.3 : 0.75) + ')';
          c.strokeRect(q.at[0] + px, q.at[1] + px, 1 - 2 * px, 1 - 2 * px);
        });
        c.restore();
        if (over) ed.label(c, px, over.says, over.at[0] + 0.5, over.at[1]);
        return;
      }
      const [it, more] = ed.chosen();
      if (!gm || !it || more || !kindOf(it) || kindOf(it).lift) return;
      const [now, goal] = [ed.shown(it), goalOf(it)];
      if (!goal || goal.ledge) return;
      const b = M.boundsOf(now);
      ed.label(c, px, (goal.order > level(it) ? '▲ ' : goal.order < level(it) ? '▼ ' : '') + (goal.order === level(it) ? 'Leva até aqui' : levelName(goal.order)), ...(goal.order === level(it) ? [it.to.x, it.to.y - 0.5] : [b.x + b.w / 2, b.y - 38 * px])); // acima da alça de girar
      if (goal.order !== level(it)) return;
      c.save();
      c.strokeStyle = 'rgba(' + GO + ', 0.95)'; c.lineWidth = 2 * px; c.setLineDash([6 * px, 5 * px]);
      c.beginPath(); c.moveTo(now.x, now.y); c.lineTo(it.to.x, it.to.y); c.stroke();
      c.strokeRect(goal.cells[0][0], goal.cells[0][1], 1, 1);
      c.restore();
    }

    return {
      usable, use, acts, form, badge, draw, tap, aiming, cancel, push, drop, look, heard, startAim, keep,
      moved(ids) { ids.forEach((id) => hands.add(id)); }, hush() { quiet = true; }, safe(id) { calm.add(id); }
    };
  }

  Object.assign(K, { createStairs, cellsIn, boxAt, touches, TALL });
})();
