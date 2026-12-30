/* =====================================================================
   VORTEX | mapas-recipientes.js
   O que se usa no mapa com um toque, e quem alcança: porta, interruptor, recipiente, item no chão e o que é da campanha.
   Quem mestra mexe em tudo. Quem joga, no que está ao lado de um token que ele joga, se o mestre deixar.
     Recipiente   um objeto com inventário (bag). O que ele guarda, as trocas e a janela estão em mapas-inventarios.js
     Na campanha  uma peça também abre uma loja, um armazém ou um saque dela, na janela de app.js (camp, em mapas-campanha.js)
     Porta        use diz quem abre ({ who: 'gm' | 'team:cor', far: de quantas casas }) e lock, o que destranca ({ by: 'test', test, dc } ou
                  { by: 'key', item, name })
     Interruptor  uma peça com plug: o de um circuito de luz
   Índice: 1 Quem alcança · 2 Portas e interruptores · 3 No painel e no mapa
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const K = window.VORTEX_MAPAS.kit;
  const { ctx, h, ghost, primary, row, field, group, tiles, check, numberInput, fail, run } = K;

  const SIZES = [[4, 2, 2], [8, 4, 2], [12, 4, 3], [20, 5, 4], [30, 6, 5], [40, 8, 5]]; // espaços e o desenho deles, em colunas e linhas
  const OPEN = 'Abrir inventário';
  const TOUCH = 0.6; // casas livres entre o token e a peça até ela deixar de estar ao lado
  const nameOf = (it) => it.name || 'Objeto';
  function gap(a, b) { // casas livres entre duas peças
    const [p, q] = [M.boundsOf(a), M.boundsOf(b)];
    return Math.max(p.x - (q.x + q.w), q.x - (p.x + p.w), p.y - (q.y + q.h), q.y - (p.y + p.h), 0);
  }

  /* s: { gm, me, live: o que vem de mapas-mesa.js, ou nada num mapa do perfil, camp: a campanha, se há uma, links, scene(), order(id do andar): a altura dele,
          change(itens, mudança), acted(): esta pessoa mudou uma porta ou um interruptor, refresh(): refaz o painel, roll(rolagem, nome, token): mostra a
          todos, ask({ door, name }): pede a quem mestra } e o que createInventories usa, em mapas-inventarios.js */
  function createBags(s) {
    const { gm, links, live, camp } = s;
    const now = (id) => s.scene().items.find((it) => it.id === id);
    const isLoose = (it) => it.k === 'obj' && Boolean(it.bag ? it.bag.loose : it.item && (!it.by || !live || it.by === live.owner));
    const isBag = (it) => it.k === 'obj' && Boolean(it.bag) && !it.bag.loose;
    const stallOf = (it) => (camp ? camp.opens(it) : ''); // a loja, o armazém ou o saque que a peça abre
    const isDoor = (it) => { const d = it.k === 'door' && M.defOf(it); return Boolean(d && d.states && d.states.open && d.states.closed) && it.state !== 'broken' && !M.looksWall(it, false); };
    const isSwitch = (it) => it.k === 'obj' && Boolean(it.plug) && !it.bag && !it.item && !stallOf(it);

    /* ---------- 1. QUEM ALCANÇA ---------- */
    const rules = () => Object.assign({ use: true, near: true }, s.scene().play);
    const beside = (a, b, far) => s.order(a.f) === s.order(b.f) && gap(a, b) < TOUCH + (far || 1) - 1;
    let own = { items: null, list: [] };
    function hands() { // os tokens que a pessoa joga ou, para quem mestra, os que têm ficha
      const { items } = s.scene();
      if (own.items !== items) own = { items, list: items.filter((it) => it.k === 'token' && (gm ? it.char : K.playable(it, s.me))) };
      return own.list;
    }
    // Quem alcança a peça: os que têm ficha antes, do mais perto para o mais longe
    const near = (it) => hands().filter((q) => gm || !rules().near || beside(q, it, (it.use || {}).far)).sort((a, b) => Boolean(b.char) - Boolean(a.char) || gap(a, it) - gap(b, it));
    // E, numa porta que só abre para um time, só os dele
    const isFor = (it, q) => { const { who } = it.use || {}; return !who || gm || who === 'team:' + ((links.who(q) || {}).color || q.color); };
    const handsFor = (it) => near(it).filter((q) => isFor(it, q));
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
      const [first] = hands();
      if (!first) return rules().use ? 'Primeiro ligue um token do mapa à sua ficha.' : closedTo(it, null, 'abre');
      const { who, far } = it.use || {};
      const [close] = near(it);
      if (!rules().use || who === 'gm') return closedTo(it, first, 'abre');
      if (!close) return far > 1 ? 'Chegue mais perto: dá para abrir de até ' + far + ' casas.' : 'Chegue mais perto: o seu token precisa estar ao lado.';
      if (!handsFor(it).length) return closedTo(it, close, 'abre');
      return it.k !== 'door' && isShut(it) ? shutText(it) : ''; // a porta trancada tem a janela dela
    }
    const stock = K.createInventories(Object.assign({}, s, {
      reach: { stallOf, isLoose, isShut, shutText, beside, near: (a, b) => !rules().near || beside(a, b), handsFor, barred, open: () => gm || rules().use }
    }));

    /* ---------- 2. PORTAS E INTERRUPTORES ----------
       O que quem joga muda com um toque, direto no que está gravado: dois toques ao mesmo tempo não se atropelam */
    const turn = (it, fn) => { s.acted(); return live.change(it.id, fn); };
    const turnDoor = (it) => turn(it, (doc) => (doc && doc.state !== 'locked' && doc.state !== 'broken' ? { data: { state: doc.state === 'open' ? 'closed' : 'open', wait: undefined }, merge: true } : null));
    async function flip(it) {
      await turn(it, (doc) => (doc ? { data: { off: doc.off ? undefined : true }, merge: true } : null));
      ctx.toast('Circuito ' + it.plug + (it.off ? ' ligado.' : ' desligado.'));
    }
    // Porta trancada: abre com o item certo, num teste ou quando quem mestra deixa
    function unlock(it) {
      const [hand] = handsFor(it);
      const { sheet, tests } = links.who(hand) || {};
      const name = stock.nameOf(hand);
      const lock = it.lock || {};
      const key = lock.by === 'key' && (stock.itemsOf(hand) || []).find((x) => (lock.item ? x.id === lock.item : x.name === lock.name));
      const test = lock.by === 'test' && sheet && tests && tests().find((t) => t.id === lock.test);
      const enter = async (says) => { await turn(it, (doc) => (doc && doc.state === 'locked' ? { data: { state: 'open' }, merge: true } : null)); ctx.toast(says); };
      async function attempt() {
        const r = ctx.rollTest(test.make());
        await s.roll(r, name, hand);
        if (r.total >= lock.dc) await enter(name + ' abriu ' + nameOf(it) + '.'); else ctx.toast('A tranca não abriu.');
      }
      const says = key ? name + ' tem ' + key.name + ', que serve aqui.' : test ? name + ' pode tentar abrir num teste.' : lock.by === 'key' ? 'Falta o item que abre esta tranca.' : 'Só o mestre abre esta tranca.';
      K.modal(nameOf(it) + ' não abre', [h('p', '', says)], (close) => [
        key && primary('Usar ' + key.name, () => { close(); return enter(name + ' abriu ' + nameOf(it) + '.'); }),
        test && primary('Rolar ' + test.label, () => { close(); return attempt(); }),
        ghost('Pedir ao mestre', () => { close(); s.ask({ door: it.id, name }); ctx.toast('O pedido foi para o mestre.'); }),
        ghost('Fechar', () => close())
      ].filter(Boolean));
    }

    /* ---------- 3. NO PAINEL E NO MAPA ---------- */
    function visit(it) { // a loja, o armazém ou o saque que a peça abre
      const no = barred(it);
      if (no) throw fail(no);
      const [hand] = handsFor(it);
      camp.openStall(stallOf(it), hand && (!gm || beside(hand, it)) ? hand.char : '');
    }
    function open(it) { // o inventário dela. O de um token não depende de quem está ao lado
      const no = it.k === 'token' ? '' : barred(it);
      if (no) throw fail(no);
      if (isLoose(it) && !gm) stock.open(null, handsFor(it)[0], stock.itemsOf(it)[0].uid); else stock.open(it);
    }
    const sizeThumb = ([, cols, rows]) => {
      const box = h('span', 'mp-thumb mp-slots', ...Array.from({ length: cols * rows }, () => h('i', '')));
      box.style.setProperty('--cols', cols);
      return box;
    };
    // O que dá para abrir numa peça, nas ações rápidas e no toque duplo: [nome, ação]
    function acts(it) {
      if (isLoose(it)) return live ? [['Pegar', () => open(it)]] : [];
      return [stallOf(it) && [it.opens ? 'Abrir' : 'Ver o saque', () => visit(it)], stock.kindOf(it) && (isBag(it) || stock.owns(it)) && [OPEN, () => open(it)]].filter(Boolean);
    }
    // E no alto do painel dela, com o que o inventário guarda, de relance
    const opener = (it) => acts(it).map(([text, fn]) => row(primary(text, fn), h('span', 'row__meta', text === OPEN ? stock.hiddenFor(it) || stock.sumOf(it) : '')));
    // O inventário na barra do celular, no formato das ferramentas de mapas-sentidos.js: o de um token da pessoa e o do que já guarda itens
    const tools = (it) => (stock.kindOf(it) && (it.k === 'token' ? stock.owns(it) : isBag(it)) ? [{ icon: 'bag', text: OPEN, fn: () => open(it) }] : []);
    // Os ajustes do inventário de um objeto: quem joga pode abrir ou não, os espaços e a carga
    function form(it) {
      if (isLoose(it)) return [];
      const on = Boolean(it.bag);
      const doors = camp && !on ? camp.stallForm(it) : [];
      if (stallOf(it)) return [h('h3', 'mp-sub', 'Na campanha'), ...doors];
      const set = (patch) => stock.regulate(it, (b) => Object.assign({}, b, patch));
      const toggle = async (v) => {
        const full = on && now(it.id).bag.items.length;
        if (full && !await ctx.askConfirm({ title: nameOf(it) + ' deixa de guardar itens?', text: ctx.plural(full, 'O item que está dentro some.', 'itens que estão dentro somem.'), ok: 'Deixar' })) { s.refresh(); return; }
        s.change([now(it.id)], { bag: v ? { size: 12, items: [] } : undefined });
      };
      return [
        h('h3', 'mp-sub', 'Inventário'),
        h('div', 'mp-checks', check('Guarda itens', on, run(toggle)), on && check('Trancado', it.bag.shut, (v) => run(set)({ shut: v || undefined }))),
        !on && h('p', 'field__hint', 'Quem joga abre quando chega ao lado, como um baú, um armário ou uma mala.'),
        ...doors,
        on && group('Espaços', tiles(SIZES.map((q) => ({ id: q[0], name: String(q[0]), thumb: () => sizeThumb(q) })), it.bag.size, (n) => {
          if (n < now(it.id).bag.items.length) { s.refresh(); throw fail('Há mais itens dentro do que isso. Tire alguns primeiro.'); }
          return set({ size: n });
        }, 'mp-tiles--three')),
        on && field('Carga máxima', numberInput(it.bag.load || 0, 0, 9999, 0.5, (v) => run(set)({ load: v || undefined })), 'Zero é sem limite.')
      ].filter(Boolean);
    }
    // Quem joga toca no que não é dele: porta, recipiente, item no chão, ou uma loja, um armazém e um saque da campanha
    const holds = (it) => isBag(it) || isLoose(it) || Boolean(stallOf(it));
    const usable = (it) => Boolean(live) && !gm && (isDoor(it) || isSwitch(it) || holds(it));
    function use(it) {
      const no = barred(it);
      if (no) throw fail(no);
      if (it.k === 'door') return it.state === 'locked' ? unlock(it) : turnDoor(it);
      return isSwitch(it) ? flip(it) : stallOf(it) ? visit(it) : open(it);
    }
    // O que guarda itens e está ao alcance de quem joga, do mais perto para o mais longe, e o que dizer de cada um
    const within = () => (rules().use ? s.scene().items.filter((it) => usable(it) && holds(it) && s.sees(it) && handsFor(it).length).sort((a, b) => gap(a, handsFor(a)[0]) - gap(b, handsFor(b)[0])) : []);
    const says = (it) => (stallOf(it) ? camp.stallSays(stallOf(it)) : isLoose(it) ? 'No chão' : isShut(it) ? 'Trancado' : stock.sumOf(it));
    // A marca no canto da peça: para quem mestra, em todo recipiente; para quem joga, no que está ao alcance
    function badge(it) {
      const stall = stallOf(it);
      if (stall) return gm || (handsFor(it).length && rules().use) ? camp.stallMark(stall) : '';
      if (it.k !== 'obj' || !(it.bag || it.item)) return '';
      if (isBag(it)) return gm || (live && handsFor(it).length && rules().use) ? (it.bag.shut ? 'lock' : 'box') : '';
      return !gm && live && isLoose(it) && rules().use && handsFor(it).length ? 'take' : '';
    }
    return { form, opener, open, acts, tools, usable, use, within, says, badge, closedTo, beside, stock, refresh: stock.refresh, destroy: stock.destroy };
  }

  Object.assign(K, { createBags });
})();
