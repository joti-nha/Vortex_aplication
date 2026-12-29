/* =====================================================================
   VORTEX | mapas-recipientes.js
   Recipiente: qualquer objeto do mapa que guarda itens. E o item solto no chão, que é a própria peça.
   Os dois são um campo do objeto:
     bag: { size: espaços, load: carga máxima (sem ela, não há limite), shut: trancado, items, log: [{ t, text }] }
     bag: { loose: true, items: [o item] }   a peça some quando alguém pega
   Um item posto no mapa pela Busca (item: id da Oficina) também pode ser pego.
   Numa campanha, uma peça também abre uma loja, um armazém ou um saque dela, na janela de app.js (camp, em mapas-campanha.js).

   Porta: use diz quem abre ({ who: 'gm' | 'team:cor', far: de quantas casas }) e lock, o que destranca ({ by: 'test', test, dc } ou
   { by: 'key', item, name }). Peça com plug: o interruptor de um circuito de luz.

   Numa mesa ao vivo, a troca com a mochila de uma ficha é uma gravação só (ctx.items.trade): duas pessoas não pegam a mesma
   coisa e nada some no caminho. Por isso o que está dentro muda direto no que está gravado, fora do desfazer. Num mapa do
   perfil não há troca: quem mestra só arruma o que o recipiente guarda.
   Índice: 1 Contas · 2 Quem alcança · 3 Trocas · 4 A janela · 5 Portas e interruptores · 6 No painel e no mapa
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const B = window.VORTEX_MAPAS_BANCO;
  const K = window.VORTEX_MAPAS.kit;
  const { ctx, h, ghost, primary, row, field, group, tiles, check, select, numberInput, num, fail, run } = K;
  const I = ctx.items;

  const SIZES = [[4, 2, 2], [8, 4, 2], [12, 4, 3], [20, 5, 4], [30, 6, 5], [40, 8, 5]]; // espaços e o desenho deles, em colunas e linhas
  const LOG = 6; // quantas trocas o recipiente lembra
  const TOUCH = 0.6; // casas livres entre o token e a peça até ela deixar de estar ao lado

  /* ---------- 1. CONTAS ---------- */
  const amount = (x) => x.qty || 1;
  const nameOf = (it) => it.name || 'Objeto';
  const said = (x, n) => x.name + (n > 1 ? ' ×' + n : '');
  // Os itens de um recipiente sem n de um deles
  const without = (items, uid, n) => items.flatMap((x) => (x.uid !== uid ? [x] : amount(x) > n ? [Object.assign({}, x, { qty: amount(x) - n })] : []));
  // E com n de um item, que se junta ao que já for igual
  function withItem(items, x, n) {
    const twin = items.find((y) => I.alike(y, x));
    return twin ? items.map((y) => (y === twin ? Object.assign({}, y, { qty: amount(y) + n }) : y)) : items.concat(Object.assign(I.pack(x), { uid: I.newId(), qty: n }));
  }
  function intoSheet(inventory, x, n) {
    const twin = inventory.find((y) => !y.slot && I.alike(y, x));
    if (twin) twin.qty = amount(twin) + n; else inventory.push(Object.assign(B.clone(I.open(x)), { uid: I.newId(), qty: n, slot: '' }));
  }
  function outOfSheet(inventory, uid, n) { // devolve { x, n }: o item e quantos saíram
    const x = inventory.find((y) => y.uid === uid && !y.slot);
    if (!x) throw fail('Esse item já não está na mochila.');
    const got = Math.min(n, amount(x));
    if (amount(x) > got) x.qty = amount(x) - got; else inventory.splice(inventory.indexOf(x), 1);
    return { x, n: got };
  }
  // Aviso quando n de um item não cabem num recipiente
  function noRoom(name, bag, x, n) {
    const items = bag.items.map((y) => I.open(y));
    return I.fits({ name, slots: bag.size + (items.some((y) => I.alike(y, x)) ? 1 : 0), carga: bag.load || 0, items }, Object.assign({}, x, { qty: n }));
  }
  const logged = (bag, text) => [{ t: Date.now(), text }].concat(bag.log || []).slice(0, LOG);
  function gap(a, b) { // casas livres entre duas peças
    const [p, q] = [M.boundsOf(a), M.boundsOf(b)];
    return Math.max(p.x - (q.x + q.w), q.x - (p.x + p.w), p.y - (q.y + q.h), q.y - (p.y + p.h), 0);
  }

  /* s: { gm, me, live: o que vem de mapas-mesa.js, ou nada num mapa do perfil, camp: a campanha, se há uma, links, scene(), order(id do andar): a altura dele,
          change(itens, mudança), show(id, mudança): só na tela, place(peça, vizinha): completa uma peça nova, sent(): espera o que
          ainda está sendo gravado, acted(): esta pessoa mudou uma porta ou um interruptor, refresh(): refaz o painel,
          roll(rolagem, nome, token): mostra a todos, ask({ door, name }): pede a quem mestra } */
  function createBags(s) {
    const { gm, links, live, camp } = s;
    const now = (id) => s.scene().items.find((it) => it.id === id);
    const isLoose = (it) => it.k === 'obj' && Boolean(it.bag ? it.bag.loose : it.item && (!it.by || !live || it.by === live.owner));
    const isBag = (it) => it.k === 'obj' && Boolean(it.bag) && !it.bag.loose;
    const stallOf = (it) => (camp ? camp.opens(it) : ''); // a loja, o armazém ou o saque que a peça abre
    const isDoor = (it) => { const d = it.k === 'door' && M.defOf(it); return Boolean(d && d.states && d.states.open && d.states.closed) && it.state !== 'broken' && !M.looksWall(it, false); };
    const isSwitch = (it) => it.k === 'obj' && Boolean(it.plug) && !it.bag && !it.item && !stallOf(it);

    /* ---------- 2. QUEM ALCANÇA ----------
       Quem mestra mexe em tudo. Quem joga, no que está ao lado do token da ficha dele, se o mestre deixar */
    const rules = () => Object.assign({ use: true, near: true }, s.scene().play);
    const beside = (a, b, far) => s.order(a.f) === s.order(b.f) && gap(a, b) < TOUCH + (far || 1) - 1;
    let own = { items: null, list: [] };
    function heroes() { // os tokens com ficha: os da pessoa ou, para quem mestra, os de todos
      const { items } = s.scene();
      if (own.items !== items) own = { items, list: items.filter((it) => it.k === 'token' && it.char && (gm || links.mine(it))) };
      return own.list;
    }
    // Quem alcança a peça, do mais perto para o mais longe
    const near = (it) => heroes().filter((q) => gm || !rules().near || beside(q, it, (it.use || {}).far)).sort((a, b) => gap(a, it) - gap(b, it));
    // E, numa porta que só abre para um time, só os dele
    const isFor = (it, q) => { const { who } = it.use || {}; return !who || gm || who === 'team:' + ((links.who(q) || {}).color || q.color); };
    const heroesFor = (it) => near(it).filter((q) => isFor(it, q));
    // Por que uma peça não serve a um token, sem contar a distância. does: 'abre' ou 'funciona'
    function closedTo(it, q, does) {
      if (gm) return '';
      if (!rules().use) return 'O mestre fechou portas, recipientes e itens por enquanto.';
      if ((it.use || {}).who === 'gm') return nameOf(it) + ' só ' + does + ' com o mestre.';
      return isFor(it, q) ? '' : nameOf(it) + ' não ' + does + ' para o seu time.';
    }
    const isShut = (it) => (it.k === 'door' ? it.state === 'locked' : Boolean(it.bag && it.bag.shut) && !gm && it.by !== s.me);
    const shutText = (it) => nameOf(it) + ' não abre: tem tranca.';
    function barred(it) { // por que não dá para mexer nisto agora
      if (gm) return '';
      const [first] = heroes();
      if (!first) return rules().use ? 'Primeiro ligue um token do mapa à sua ficha.' : closedTo(it, null, 'abre');
      const { who, far } = it.use || {};
      const [close] = near(it);
      if (!rules().use || who === 'gm') return closedTo(it, first, 'abre');
      if (!close) return far > 1 ? 'Chegue mais perto: dá para abrir de até ' + far + ' casas.' : 'Chegue mais perto: o seu token precisa estar ao lado.';
      if (!heroesFor(it).length) return closedTo(it, close, 'abre');
      return it.k !== 'door' && isShut(it) ? shutText(it) : ''; // a porta trancada tem a janela dela
    }

    /* ---------- 3. TROCAS ---------- */
    const heroName = (hero) => (links.who(hero) || {}).name || hero.name;
    async function trade(hero, id, fn) {
      const piece = now(id);
      if (piece && live.secret(piece)) throw fail('Mostre ' + nameOf(piece) + ' aos jogadores antes de mexer com a mochila de alguém.'); // escondida, ela só está no perfil de quem mestra
      await s.sent();
      const { over, used, max } = I.bag(await I.trade(hero.char, (sheet, doc) => fn(sheet.inventory, doc), live.part(id)));
      if (over) ctx.toast(heroName(hero) + ' passou da carga: ' + I.number(used) + ' de ' + I.number(max) + '.');
    }
    // Item posto pela Busca: a peça só diz qual ele é
    async function sourceOf(piece) {
      const e = await ctx.search.entry(piece.item);
      if (!e) throw fail(nameOf(piece) + ' não está mais na Oficina.');
      return Object.assign(I.from(e), { uid: piece.id });
    }
    const contents = (it) => (it.bag ? it.bag.items.map((x) => I.open(x)) : [I.open({ id: it.item, uid: it.id }, nameOf(it))]);
    // Da peça para a mochila. uid e n: qual item e quantos; sem eles, tudo o que ela tem
    async function take(piece, hero, uid, n) {
      const lone = piece.bag ? null : await sourceOf(piece);
      let text = '';
      await trade(hero, piece.id, (inventory, doc) => {
        const bag = doc && (doc.bag || { loose: true, items: [lone] });
        const got = bag ? bag.items.filter((x) => !uid || x.uid === uid).map((x) => [I.open(x), uid ? Math.min(n, amount(x)) : amount(x)]) : [];
        if (!got.length) throw fail('Alguém já pegou.');
        if (isShut(Object.assign({}, piece, { bag }))) throw fail(shutText(piece));
        got.forEach(([x, k]) => intoSheet(inventory, x, k));
        text = heroName(hero) + ' pegou ' + (got.length > 3 ? ctx.plural(got.length, 'item', 'itens') : got.map((q) => said(...q)).join(', ')) + '.';
        const left = got.reduce((list, [x, k]) => without(list, x.uid, k), bag.items);
        return bag.loose && !left.length ? { data: null } : { data: { bag: Object.assign({}, bag, { items: left, log: logged(bag, text) }) }, merge: true };
      });
      ctx.toast(text);
    }
    async function put(piece, hero, uid, n) {
      await trade(hero, piece.id, (inventory, doc) => {
        if (!doc || !doc.bag) throw fail(nameOf(piece) + ' já não está no mapa.');
        if (isShut(Object.assign({}, piece, { bag: doc.bag }))) throw fail(shutText(piece));
        const got = outOfSheet(inventory, uid, n);
        const full = noRoom(nameOf(piece), doc.bag, got.x, got.n);
        if (full) throw fail(full);
        return { data: { bag: Object.assign({}, doc.bag, { items: withItem(doc.bag.items, got.x, got.n), log: logged(doc.bag, heroName(hero) + ' guardou ' + said(got.x, got.n) + '.') }) }, merge: true };
      });
    }
    function freeCell(hero) { // a casa livre mais à mão em volta de um token: embaixo, dos lados, em cima e nos cantos
      const { floors, items } = s.scene();
      const { rows } = floors.find((f) => f.id === hero.f);
      const b = M.boundsOf(hero);
      const [x0, y0, x1, y1] = [Math.floor(b.x + 0.1), Math.floor(b.y + 0.1), Math.ceil(b.x + b.w - 0.1), Math.ceil(b.y + b.h - 0.1)];
      const wide = Array.from({ length: x1 - x0 }, (_, i) => x0 + i);
      const tall = Array.from({ length: y1 - y0 }, (_, i) => y0 + i);
      const ring = wide.map((x) => [x, y1]).concat(tall.flatMap((y) => [[x1, y], [x0 - 1, y]]), wide.map((x) => [x, y0 - 1]), [[x1, y1], [x0 - 1, y1], [x1, y0 - 1], [x0 - 1, y0 - 1]]);
      const taken = (x, y) => items.some((it) => it.f === hero.f && it.k !== 'light' && it.k !== 'entry' && !it.pts && Math.floor(it.x) === x && Math.floor(it.y) === y);
      const [x, y] = ring.find(([a, c]) => M.isFloor(M.cellAt(rows, a, c)) && !taken(a, c)) || [x0, y0];
      return { x: x + 0.5, y: y + 0.5 };
    }
    async function drop(hero, uid, n) {
      const id = B.newId();
      let text = '';
      await trade(hero, id, (inventory) => {
        const got = outOfSheet(inventory, uid, n);
        text = heroName(hero) + ' largou ' + said(got.x, got.n) + ' no chão.';
        const look = got.x.id ? { img: 'item:' + got.x.id, item: got.x.id } : { emoji: '📦' };
        return { data: live.raw(s.place(Object.assign({ id, k: 'obj', name: got.x.name, w: 0.7, h: 0.7, rot: 0, f: hero.f, bag: { loose: true, items: withItem([], got.x, got.n) } }, look, freeCell(hero)), hero)) };
      });
      ctx.toast(text);
    }
    // Muda o recipiente em si: o tamanho, a tranca, o que quem mestra pôs ou tirou
    async function edit(piece, fn) {
      const cur = now(piece.id);
      if (!cur) throw fail(nameOf(piece) + ' já não está no mapa.');
      if (!live || live.secret(cur)) { s.change([cur], (it) => ({ bag: fn(it.bag) })); return; }
      const { bag } = cur;
      s.show(piece.id, { bag: fn(bag) }); // aparece na hora; o que foi gravado chega em seguida
      try {
        await s.sent();
        await live.change(piece.id, (doc) => (doc && doc.bag ? { data: { bag: fn(doc.bag) }, merge: true } : null));
      } catch (err) { if (now(piece.id)) s.show(piece.id, { bag }); throw err; }
    }
    async function add(piece) {
      const picked = (await I.choose('Item para ' + nameOf(piece))).map((e) => I.from(e));
      if (!picked.length) return;
      let [n, full] = [0, ''];
      await edit(piece, (bag) => {
        [n, full] = [0, ''];
        return picked.reduce((b, x) => {
          full = full || noRoom(nameOf(piece), b, x, 1);
          if (full) return b;
          n++;
          return Object.assign({}, b, { items: withItem(b.items, x, 1) });
        }, bag);
      });
      if (full) ctx.toast((n ? 'Entraram ' + n + ' de ' + picked.length + '. ' : '') + full);
    }

    /* ---------- 4. A JANELA ----------
       De um lado o recipiente, ou o que está no chão em volta do token; do outro, a mochila de uma ficha.
       win: { piece: id do recipiente ou do item solto, '' para o chão em volta, hero: id do token, side: 'there' | 'bag' e uid: o item
              escolhido, n: quantos dele, box, close, busy: uma troca está sendo gravada, drag: o item arrastado, { side, q } } */
    let win = null;
    function openWindow(piece, hero, uid) {
      const box = h('div', 'mp-trade__box');
      const first = hero || heroesFor(piece)[0];
      win = { piece: piece ? piece.id : '', hero: first && (hero || !gm || beside(first, piece)) ? first.id : '', side: uid ? 'there' : '', uid: uid || '', n: 0, box, close: null, busy: false, drag: null };
      const { dlg, close } = K.modal(piece ? nameOf(piece) : 'Mochila de ' + heroName(hero), [box], (done) => [ghost('Fechar', () => done(null))], () => { win = null; });
      dlg.classList.add('mp-dialog--wide', 'mp-trade');
      win.close = close;
      draw();
    }
    function look() { // o que a janela mostra agora, ou null se o que ela mostrava saiu do mapa
      const piece = win.piece ? now(win.piece) : null;
      const able = !live ? [] : piece ? heroesFor(piece) : heroes().filter((q) => q.id === win.hero);
      if (win.piece ? !piece || !(isBag(piece) || isLoose(piece)) : !able.length) return null;
      if (!gm && !able.some((q) => q.id === win.hero)) win.hero = able.length ? able[0].id : '';
      const hero = able.find((q) => q.id === win.hero) || null;
      const rec = hero && links.who(hero);
      const mine = rec && rec.sheet ? I.bag(rec.sheet) : null;
      const no = piece ? barred(piece) : '';
      const inside = (it) => contents(it).map((x) => ({ it, x }));
      return {
        piece, able, hero, mine, no,
        store: piece && isBag(piece) ? piece.bag : null, // sem ele, é o chão
        there: piece ? inside(piece) : s.scene().items.filter((it) => isLoose(it) && beside(hero, it)).flatMap(inside), // [{ it: a peça, x: o item }]
        give: Boolean(mine && !no), get: Boolean(mine && !no && (gm || rules().use)), edit: Boolean(piece && isBag(piece) && (gm || piece.by === s.me))
      };
    }
    const pickOne = (side, uid) => { Object.assign(win, { side: uid ? side : '', uid, n: 0 }); draw(); };
    async function trading(job) { // uma troca por vez: o segundo toque no mesmo botão não vale
      if (win.busy) return;
      win.busy = true;
      try { await job(); } finally { if (win) { win.busy = false; pickOne('', ''); } }
    }
    const store = (v, x, n) => trading(() => (v.store ? put(v.piece, v.hero, x.uid, n) : drop(v.hero, x.uid, n)));
    const fetch = (v, q, n) => trading(() => take(q.it, v.hero, q.x.uid, n));
    // A grade de um lado. No computador, um item também pode ser arrastado para o outro: onDrop recebe o que veio de lá
    function gridOf(side, list, slots, onDrop) {
      const node = I.grid(list.map((q) => q.x), slots, win.side === side ? win.uid : '', (uid) => pickOne(side, uid));
      node.querySelectorAll('.cell--full .cell__face').forEach((face, i) => {
        face.draggable = true;
        face.addEventListener('dragstart', (ev) => { win.drag = { side, q: list[i] }; ev.dataTransfer.setData('text/plain', list[i].x.name); ev.dataTransfer.effectAllowed = 'move'; });
        face.addEventListener('dragend', () => { if (win) { win.drag = null; draw(); } });
      });
      const takes = () => Boolean(onDrop && win && win.drag && win.drag.side !== side);
      node.addEventListener('dragover', (ev) => { if (takes()) { ev.preventDefault(); node.classList.add('is-over'); } });
      node.addEventListener('dragleave', () => node.classList.remove('is-over'));
      node.addEventListener('drop', (ev) => { if (!takes()) return; ev.preventDefault(); const { q } = win.drag; win.drag = null; run(onDrop)(q); });
      return node;
    }
    const half = (title, meta, ...kids) => h('section', 'mp-trade__side', h('div', 'mp-trade__head', title, h('span', 'row__meta', meta)), ...kids.filter(Boolean));
    function thereSide(v) {
      const { piece, store: box, there } = v;
      const space = box ? there.length + ' de ' + ctx.plural(box.size, 'espaço', 'espaços') + (box.load ? ' · carga ' + I.number(I.weight(there.map((q) => q.x))) + ' de ' + I.number(box.load) : '') : '';
      const acts = v.no ? [] : [
        v.get && box && there.length > 1 && ghost('Pegar tudo', () => trading(() => take(piece, v.hero))),
        v.edit && ghost('+ Item', () => add(piece)),
        v.edit && ghost(box.shut ? 'Destrancar' : 'Trancar', () => edit(piece, (b) => Object.assign({}, b, { shut: b.shut ? undefined : true })))
      ].filter(Boolean);
      return half(h('h3', '', box ? 'Dentro' : piece ? 'No chão' : 'No chão, ao lado'), space,
        v.no ? h('p', 'empty', v.no) : box || there.length ? gridOf('there', there, box ? box.size : there.length, v.give && ((q) => store(v, q.x, amount(q.x)))) : h('p', 'empty', 'Nada no chão ao lado do token.'),
        acts.length && row(...acts),
        box && box.log && h('ul', 'lootbox__log', ...box.log.slice(0, 3).map((x) => h('li', '', x.text))));
    }
    function bagSide(v) {
      const { mine, able, hero } = v;
      const title = 'Mochila de ';
      const whose = v.piece && (gm || able.length > 1) ? select((gm ? [['', 'Ninguém']] : []).concat(able.map((q) => [q.id, title + heroName(q)])), win.hero, (id) => { win.hero = id; K.soon(() => { if (win) pickOne('', ''); }); }) : h('h3', '', v.piece ? title + heroName(hero) : 'Na mochila');
      if (whose.tagName === 'SELECT') whose.setAttribute('aria-label', 'Mochila de quem');
      const list = mine ? mine.items.map((x) => ({ it: null, x })) : [];
      return half(whose, mine ? 'Carga ' + I.number(mine.used) + ' de ' + I.number(mine.max) + (mine.over ? ', acima do limite' : '') : '',
        mine ? gridOf('bag', list, list.length + mine.free, v.get && ((q) => fetch(v, q, amount(q.x)))) : hero && h('p', 'empty', 'Abrindo a mochila...'));
    }
    // O item escolhido, em qualquer um dos lados, e o que dá para fazer com ele
    function pickSide(v) {
      const there = win.side === 'there' && v.there.find((q) => q.x.uid === win.uid);
      const x = there ? there.x : win.side === 'bag' && v.mine ? v.mine.items.find((y) => y.uid === win.uid) : null;
      const max = x ? amount(x) : 1;
      if (!win.n || win.n > max) win.n = max;
      const act = (label, fn, main) => ({ label, cls: main ? 'btn--primary' : '', on: run(fn) });
      const change = (fn) => edit(v.piece, (b) => Object.assign({}, b, { items: fn(b.items) }));
      const acts = !x || v.no ? [] : [
        there && v.get && act('Pegar', () => fetch(v, there, win.n), true),
        !there && v.store && v.give && act('Guardar', () => store(v, x, win.n), true),
        !there && v.give && act('Largar no chão', () => trading(() => drop(v.hero, x.uid, win.n)), !v.store),
        act('Ver', () => ctx.search.open(x)),
        there && v.edit && act('Mais um', () => change((items) => items.map((y) => (y.uid === x.uid ? Object.assign({}, y, { qty: amount(y) + 1 }) : y)))),
        there && v.edit && act('Tirar', () => change((items) => without(items, x.uid, win.n)))
      ];
      const many = max > 1 && numberInput(win.n, 1, max, 1, (n) => { win.n = Math.round(n); });
      if (many) many.addEventListener('input', () => { win.n = Math.round(num(many.value, 1, max, max)); });
      return h('div', 'mp-trade__pick', I.about(x, acts), many && field('Quantos', many));
    }
    function draw() {
      if (!win || win.drag) return;
      const v = look();
      if (!v) { win.close(); return; }
      K.refill(win.box, [
        h('div', 'mp-trade__sides', thereSide(v), v.able.length ? bagSide(v) : ''),
        v.there.length || (v.mine && v.mine.items.length) ? pickSide(v) : '',
        live ? '' : h('p', 'block__hint', 'Numa mesa ao vivo, quem está ao lado abre e troca itens com a própria mochila.')
      ].filter(Boolean));
    }

    /* ---------- 5. PORTAS E INTERRUPTORES ----------
       O que quem joga muda com um toque, direto no que está gravado: dois toques ao mesmo tempo não se atropelam */
    const turn = (it, fn) => { s.acted(); return live.change(it.id, fn); };
    const turnDoor = (it) => turn(it, (doc) => (doc && doc.state !== 'locked' && doc.state !== 'broken' ? { data: { state: doc.state === 'open' ? 'closed' : 'open', wait: undefined }, merge: true } : null));
    async function flip(it) {
      await turn(it, (doc) => (doc ? { data: { off: doc.off ? undefined : true }, merge: true } : null));
      ctx.toast('Circuito ' + it.plug + (it.off ? ' ligado.' : ' desligado.'));
    }
    // Porta trancada: abre com o item certo, num teste ou quando quem mestra deixa
    function unlock(it) {
      const [hero] = heroesFor(it);
      const { sheet, tests } = links.who(hero) || {};
      const lock = it.lock || {};
      const key = lock.by === 'key' && sheet && sheet.inventory.find((x) => (lock.item ? x.id === lock.item : x.name === lock.name));
      const test = lock.by === 'test' && tests && tests().find((t) => t.id === lock.test);
      const enter = async (says) => { await turn(it, (doc) => (doc && doc.state === 'locked' ? { data: { state: 'open' }, merge: true } : null)); ctx.toast(says); };
      async function attempt() {
        const r = ctx.rollTest(test.make());
        await s.roll(r, heroName(hero), hero);
        if (r.total >= lock.dc) await enter(heroName(hero) + ' abriu ' + nameOf(it) + '.'); else ctx.toast('A tranca não abriu.');
      }
      const says = key ? heroName(hero) + ' tem ' + key.name + ', que serve aqui.' : test ? heroName(hero) + ' pode tentar abrir num teste.' : lock.by === 'key' ? 'Falta o item que abre esta tranca.' : 'Só o mestre abre esta tranca.';
      K.modal(nameOf(it) + ' não abre', [h('p', '', says)], (close) => [
        key && primary('Usar ' + key.name, () => { close(); return enter(heroName(hero) + ' abriu ' + nameOf(it) + '.'); }),
        test && primary('Rolar ' + test.label, () => { close(); return attempt(); }),
        ghost('Pedir ao mestre', () => { close(); s.ask({ door: it.id, name: heroName(hero) }); ctx.toast('O pedido foi para o mestre.'); }),
        ghost('Fechar', () => close())
      ].filter(Boolean));
    }

    /* ---------- 6. NO PAINEL E NO MAPA ---------- */
    function open(it) {
      const no = barred(it);
      if (no) throw fail(no);
      const [hero] = heroesFor(it);
      const stall = stallOf(it);
      if (stall) { camp.openStall(stall, hero && (!gm || beside(hero, it)) ? hero.char : ''); return; }
      if (isLoose(it) && !gm) openWindow(null, hero, contents(it)[0].uid); else openWindow(it);
    }
    const sizeThumb = ([, cols, rows]) => {
      const box = h('span', 'mp-thumb mp-slots', ...Array.from({ length: cols * rows }, () => h('i', '')));
      box.style.setProperty('--cols', cols);
      return box;
    };
    // O que o painel de um objeto mostra: virar recipiente e, sendo um, as medidas dele
    function form(it) {
      if (it.bag && it.bag.loose) return live ? [row(primary('Pegar', () => open(it)))] : [];
      const on = Boolean(it.bag);
      const doors = camp && !on ? camp.stallForm(it) : [];
      if (stallOf(it)) return [h('h3', 'mp-sub', 'Na campanha'), ...doors, row(primary('Abrir', () => open(it)))];
      const set = (patch) => edit(it, (b) => Object.assign({}, b, patch));
      const toggle = async (v) => {
        const full = on && now(it.id).bag.items.length;
        if (full && !await ctx.askConfirm({ title: nameOf(it) + ' deixa de guardar itens?', text: ctx.plural(full, 'O item que está dentro some.', 'itens que estão dentro somem.'), ok: 'Deixar' })) { s.refresh(); return; }
        s.change([now(it.id)], { bag: v ? { size: 12, items: [] } : undefined });
      };
      return [
        h('h3', 'mp-sub', 'Recipiente'),
        check('Guarda itens', on, run(toggle)),
        !on && h('p', 'field__hint', 'Vira um inventário no mapa, como um baú, um armário ou uma mala.'),
        ...doors,
        on && row(primary('Abrir', () => open(it)), h('span', 'row__meta', it.bag.items.length + ' de ' + ctx.plural(it.bag.size, 'espaço', 'espaços'))),
        on && group('Espaços', tiles(SIZES.map((q) => ({ id: q[0], name: String(q[0]), thumb: () => sizeThumb(q) })), it.bag.size, (n) => {
          if (n < now(it.id).bag.items.length) { s.refresh(); throw fail('Há mais itens dentro do que isso. Tire alguns primeiro.'); }
          return set({ size: n });
        }, 'mp-tiles--three')),
        on && field('Carga máxima', numberInput(it.bag.load || 0, 0, 9999, 0.5, (v) => run(set)({ load: v || undefined })), 'Zero é sem limite.'),
        on && check('Trancado', it.bag.shut, (v) => run(set)({ shut: v || undefined }))
      ].filter(Boolean);
    }
    // As ações rápidas de uma peça: [nome, ação]
    const acts = (it) => (stallOf(it) ? [[it.opens ? 'Abrir' : 'Ver o saque', () => open(it)]] : isBag(it) ? [['Abrir', () => open(it)]] : isLoose(it) && live ? [['Pegar', () => open(it)]] : it.char && live && (gm || links.mine(it)) ? [['Mochila', () => openWindow(null, it)]] : []);
    // Quem joga toca no que não é dele: porta, recipiente, item no chão, ou uma loja, um armazém e um saque da campanha
    const usable = (it) => Boolean(live) && !gm && (isDoor(it) || isBag(it) || isLoose(it) || isSwitch(it) || Boolean(stallOf(it)));
    function use(it) {
      const no = barred(it);
      if (no) throw fail(no);
      if (it.k === 'door') return it.state === 'locked' ? unlock(it) : turnDoor(it);
      return isSwitch(it) ? flip(it) : open(it);
    }
    // A marca no canto da peça: para quem mestra, em todo recipiente; para quem joga, no que está ao alcance
    function badge(it) {
      const stall = stallOf(it);
      if (stall) return gm || (heroesFor(it).length && rules().use) ? camp.stallMark(stall) : '';
      if (it.k !== 'obj' || !(it.bag || it.item)) return '';
      if (isBag(it)) return gm || (live && heroesFor(it).length && rules().use) ? (it.bag.shut ? 'lock' : 'box') : '';
      return !gm && live && isLoose(it) && rules().use && heroesFor(it).length ? 'take' : '';
    }
    return {
      form, open, acts, usable, use, badge, closedTo, beside, refresh: draw,
      mine: (token) => openWindow(null, token),
      destroy() { if (win) win.close(); }
    };
  }

  Object.assign(K, { createBags });
})();
