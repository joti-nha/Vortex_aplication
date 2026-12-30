/* =====================================================================
   VORTEX | mapas-inventarios.js
   O inventário de cada coisa do mapa e as trocas entre elas. Todo token tem um, e qualquer objeto pode ter:
     'sheet'  token de uma ficha: é o inventário dela, com o que está equipado e a mochila
     'foe'    criatura na arena: é o da ficha dela na campanha. As armas que ela leva são as que ela usa, e tudo cai com o corpo
     'bag'    o resto fica na própria peça, no campo bag: { items, size: espaços, load: carga máxima, shut: trancado, log: [{ t, text }] }.
              Um token não tem limite. Uma criatura do Bestiário em que ninguém mexeu mostra o que a ficha dela de lá traz
     'loose'  item no chão, que é a própria peça: bag { loose: true, items: [o item] } ou item: id da Oficina, quando ela veio da Busca
   Loja, armazém e saque são da campanha, e abrem na janela de app.js (mapas-recipientes.js).

   Numa mesa ao vivo cada troca é uma gravação só, com os dois lados e a linha do histórico: duas pessoas não pegam a mesma coisa e nada
   some no caminho. Por isso o que está guardado muda direto no banco, fora do desfazer. O que está escondido só existe no perfil de quem
   mestra, e muda aqui logo depois. Num mapa do perfil, quem mestra arruma o que os objetos e os tokens soltos guardam.

   O histórico fica em rolls da mesa, um documento por mudança, com flag 'bag': { by, who, label: a frase, detail: JSON { from, to, items }, total, at }.
   Só a tela de quem mestra mostra ele (mapas-rastreio.js).
   Índice: 1 Contas · 2 De quem é e o que tem · 3 Trocas · 4 A janela
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const B = window.VORTEX_MAPAS_BANCO;
  const K = window.VORTEX_MAPAS.kit;
  const { ctx, h, ghost, field, numberInput, num, fail, run } = K;
  const I = ctx.items;

  const SIZE = 12; // espaços de um objeto que passa a guardar itens
  const ROW = 3; // quantos cabem numa fileira de um lado da janela
  const LOG = 6; // quantas trocas a própria peça lembra
  const NOTE = 1400; // caracteres que as regras do banco aceitam no detalhe de uma linha do histórico
  const FLOOR = 'floor'; // no lugar da id de uma peça: o chão em volta da outra

  /* ---------- 1. CONTAS ---------- */
  const amount = (x) => x.qty || 1;
  const said = (x, n) => x.name + (n > 1 ? ' ×' + n : '');
  const sayAll = (goods) => (goods.length > 3 ? ctx.plural(goods.length, 'item', 'itens') : goods.map((q) => said(...q)).join(', '));
  const isHand = (it) => Boolean(it) && it.k === 'token';
  const bound = (x) => Boolean(x.assim) || x.slot === 'assim'; // o que o simbionte fez da própria massa não sai dele
  // Um item do jeito que fica guardado numa peça
  const packed = (x) => (bound(x) ? B.clone(x) : I.pack(x));
  const idFor = (list, id) => (id && !list.some((y) => y.uid === id) ? id : I.newId()); // a mesma de antes, se der: a ação de uma criatura acha a arma por ela
  // Os itens de uma peça sem n de um deles
  const without = (items, uid, n) => items.flatMap((x) => (x.uid !== uid ? [x] : amount(x) > n ? [Object.assign({}, x, { qty: amount(x) - n })] : []));
  // E com n de um item, que se junta ao que já for igual
  function withItem(items, x, n, id) {
    const twin = items.find((y) => !bound(y) && I.alike(y, x));
    return twin ? items.map((y) => (y === twin ? Object.assign({}, y, { qty: amount(y) + n }) : y)) : items.concat(Object.assign(packed(x), { uid: idFor(items, id), qty: n }));
  }
  // Aviso quando n de um item não cabem num objeto. Num token cabe sempre
  function noRoom(name, bag, x, n) {
    if (!bag.size) return '';
    const items = bag.items.map((y) => I.open(y));
    return I.fits({ name, slots: bag.size + (items.some((y) => I.alike(y, x)) ? 1 : 0), carga: bag.load || 0, items }, Object.assign({}, x, { qty: n }));
  }
  const logged = (bag, text) => [{ t: Date.now(), text }].concat(bag.log || []).slice(0, LOG);

  /* s: { gm, me, live: o que vem de mapas-mesa.js, ou nada num mapa do perfil, camp: a campanha, se há uma, links, scene(), sees(peça): aparece para esta pessoa,
          commit([[antes, depois]]): grava aqui, show(id, mudança): só na tela, place(peça, vizinha): completa uma peça nova, sent(): espera o que
          ainda está sendo gravado, refresh(): refaz o painel, tell(ficha, frase): avisa quem joga com ela, name(): quem está mexendo,
          reach: quem alcança o quê, de mapas-recipientes.js, pop: a janela presa a uma peça, de mapas-flutuantes.js } */
  function createInventories(s) {
    const { gm, links, live, camp, reach } = s;
    const now = (id) => s.scene().items.find((it) => it.id === id);

    /* ---------- 2. DE QUEM É E O QUE TEM ---------- */
    function kindOf(it) {
      if (it.k === 'obj') return reach.stallOf(it) ? '' : reach.isLoose(it) ? 'loose' : 'bag';
      if (it.k !== 'token') return '';
      if (it.char) return 'sheet';
      if (it.foe) return camp && camp.has(it) && !/^loot:/.test(reach.stallOf(it)) ? 'foe' : ''; // de quem caiu, os itens estão no saque
      return 'bag';
    }
    const nameOf = (it) => (it.k === 'token' && (links.who(it) || {}).name) || it.name || (it.k === 'token' ? 'Token' : 'Objeto');
    const owns = (it) => gm || K.playable(it, s.me); // pode olhar dentro sem estar ao lado

    // O que a ficha de uma criatura traz do Bestiário, pela id dela: a lista, false se este aparelho não pode ler ou, enquanto não chega, a promessa
    const born = new Map();
    function bornWith(id) {
      if (!born.has(id)) {
        born.set(id, Promise.resolve(camp ? camp.entry(id) : /^c:/.test(id) ? null : ctx.search.entry(id)).catch(() => null).then((e) => {
          const list = (((e || {}).values || {}).ficha || {}).inventory;
          born.set(id, Array.isArray(list) ? list.filter((x) => x && x.name) : (e || gm) && []);
          s.refresh();
          draw();
        }));
      }
      return born.get(id);
    }
    const unread = (it) => Boolean(it.creature) && !it.bag && !it.foe && !it.char && born.get(it.creature) === false;
    // Os itens, inteiros, ou null enquanto não chegam
    function itemsOf(it) {
      const kind = kindOf(it);
      if (kind === 'sheet') { const { sheet } = links.who(it) || {}; return sheet ? sheet.inventory : null; }
      if (kind === 'foe') return (links.who(it) || {}).items || [];
      if (it.bag) return it.bag.items.map((x) => I.open(x));
      if (kind === 'loose') return [I.open({ id: it.item, uid: it.id }, nameOf(it))];
      const list = kind && it.creature ? bornWith(it.creature) : [];
      return Array.isArray(list) ? list : null;
    }
    const inUse = (it, x) => (kindOf(it) === 'sheet' ? Boolean(x.slot) : bound(x)); // não está na mochila: numa ficha, o que ela tem equipado
    // Por que o inventário não aparece, ou ''
    const hiddenFor = (it) => (unread(it) ? 'Só o mestre vê o que este token leva.' : (links.who(it) || {}).gone ? 'A ficha deste token não existe mais.' : itemsOf(it) ? '' : 'Abrindo o inventário...');
    // De relance: quantos itens e a carga
    function sumOf(it) {
      const items = itemsOf(it);
      if (!items) return '';
      const load = kindOf(it) === 'sheet' ? I.bag(links.who(it).sheet) : { used: I.weight(items.filter((x) => !bound(x))), max: (it.bag || {}).load };
      const count = !items.length ? 'vazio' : it.bag && it.bag.size ? items.length + ' de ' + ctx.plural(it.bag.size, 'espaço', 'espaços') : ctx.plural(items.length, 'item', 'itens');
      return [count, (load.max || load.used > 0) && 'carga ' + I.number(load.used) + (load.max ? ' de ' + I.number(load.max) : '')].filter(Boolean).join(' · ');
    }

    /* ---------- 3. TROCAS ----------
       Um lado de uma troca: { it, id, f, kind, name: como fica no histórico, veiled: escondido de quem joga, part: o documento dele, ou nada se
       ele só existe aqui, open(o que está gravado) }. open devolve o que a troca pode fazer: take(uid, n) → [item, quantos], put(item, n, uid),
       all() → tudo o que dá para pegar e done(frase) → o que gravar. */
    const docOf = (it) => (live && !live.secret(it) ? live.part(it.id) : null);
    const veiled = (it) => gm && Boolean(live) && live.secret(it);
    const unborn = (part) => ({ read: () => null, write: part.write }); // um documento novo: não há o que ler
    const goneText = (it) => nameOf(it) + ' já não está no mapa.';
    function listSide(list, name) { // a lista de uma ficha ou de uma criatura da arena, que muda no lugar
      return {
        take(uid, n) {
          const x = list.find((y) => y.uid === uid && !bound(y));
          if (!x) throw fail(name + ' já não tem esse item.');
          const got = Math.min(n, amount(x));
          const out = Object.assign({}, x, { slot: '', acoplado: undefined });
          if (amount(x) > got) x.qty = amount(x) - got; else list.splice(list.indexOf(x), 1);
          return [out, got];
        },
        put(x, n, uid) {
          const twin = list.find((y) => !y.slot && I.alike(y, x));
          if (twin) twin.qty = amount(twin) + n; else list.push(Object.assign(B.clone(I.open(x)), { uid: idFor(list, uid), qty: n, slot: '' }));
        }
      };
    }
    const SIDES = {
      sheet: (it) => ({ part: I.part(it.char), open: (sheet) => Object.assign(listSide(sheet.inventory, nameOf(it)), { sheet, done: () => sheet }) }),
      foe: (it) => ({
        part: camp.foePart(it.foe),
        open(foe) {
          if (!foe) throw fail(nameOf(it) + ' já saiu da arena.');
          const { ficha } = foe.values || {};
          const inventory = ((ficha || {}).inventory || []).filter((x) => x && x.name);
          return Object.assign(listSide(inventory, nameOf(it)), { done: () => ({ values: Object.assign({}, foe.values, { ficha: Object.assign({}, ficha, { inventory }) }) }) });
        }
      }),
      bag: (it) => ({
        part: docOf(it),
        open(doc) {
          if (!doc) throw fail(goneText(it));
          let bag = doc.bag || (it.k === 'obj' ? { size: SIZE, items: [] } : { items: (it.creature ? born.get(it.creature) : []).map(packed) });
          if (reach.isShut(Object.assign({}, it, { bag }))) throw fail(reach.shutText(it));
          return {
            all: () => bag.items.filter((x) => !bound(x)).map((x) => [x.uid, amount(x)]),
            take(uid, n) {
              const x = bag.items.find((y) => y.uid === uid && !bound(y));
              if (!x) throw fail('Alguém já pegou.');
              const got = Math.min(n, amount(x));
              bag = Object.assign({}, bag, { items: without(bag.items, uid, got) });
              return [I.open(x), got];
            },
            put(x, n, uid) {
              const full = noRoom(nameOf(it), bag, x, n);
              if (full) throw fail(full);
              bag = Object.assign({}, bag, { items: withItem(bag.items, x, n, uid) });
            },
            done: (text) => ({ data: { bag: text && it.k === 'obj' ? Object.assign({}, bag, { log: logged(bag, text) }) : bag }, merge: true })
          };
        }
      }),
      loose: (it, source) => ({ // source: o item inteiro de uma peça posta pela Busca, que só diz qual ele é
        part: docOf(it),
        open(doc) {
          let items = !doc ? [] : doc.bag ? doc.bag.items : [source];
          return {
            all: () => items.map((x) => [x.uid, amount(x)]),
            take(uid, n) {
              const x = items.find((y) => y.uid === uid);
              if (!x) throw fail('Alguém já pegou.');
              const got = Math.min(n, amount(x));
              items = without(items, uid, got);
              return [I.open(x), got];
            },
            done: () => (items.length ? { data: { bag: Object.assign({}, doc.bag, { loose: true, items }) }, merge: true } : { data: null })
          };
        }
      })
    };
    function sideOf(it, source) {
      const kind = kindOf(it);
      return Object.assign({ it, id: it.id, f: it.f, kind, name: it.mask || nameOf(it), veiled: veiled(it) }, SIDES[kind](it, source));
    }
    // O chão em volta de uma peça: o item vira uma peça nova, escondida se a outra está escondida
    function floorSide(near) {
      const id = B.newId();
      const hidden = veiled(near);
      return {
        it: null, id, f: near.f, kind: FLOOR, name: 'chão', veiled: hidden, part: live && !hidden ? unborn(live.part(id)) : null,
        open() {
          let made = null;
          return {
            put(x, n, uid) {
              const look = x.id ? { img: 'item:' + x.id, item: x.id } : { emoji: '📦' };
              made = s.place(Object.assign({ id, k: 'obj', name: x.name, w: 0.7, h: 0.7, rot: 0, f: near.f, bag: { loose: true, items: withItem([], x, n, uid) } }, look, hidden && { hidden: true }, freeCell(near)), near);
            },
            done: () => (made ? { data: made } : null)
          };
        }
      };
    }
    function freeCell(near) { // a casa livre mais à mão em volta de uma peça: embaixo, dos lados, em cima e nos cantos
      const { floors, items } = s.scene();
      const { rows } = floors.find((f) => f.id === near.f);
      const b = M.boundsOf(near);
      const [x0, y0, x1, y1] = [Math.floor(b.x + 0.1), Math.floor(b.y + 0.1), Math.ceil(b.x + b.w - 0.1), Math.ceil(b.y + b.h - 0.1)];
      const wide = Array.from({ length: x1 - x0 }, (_, i) => x0 + i);
      const tall = Array.from({ length: y1 - y0 }, (_, i) => y0 + i);
      const ring = wide.map((x) => [x, y1]).concat(tall.flatMap((y) => [[x1, y], [x0 - 1, y]]), wide.map((x) => [x, y0 - 1]), [[x1, y1], [x0 - 1, y1], [x1, y0 - 1], [x0 - 1, y0 - 1]]);
      const taken = (x, y) => items.some((it) => it.f === near.f && it.k !== 'light' && it.k !== 'entry' && !it.pts && Math.floor(it.x) === x && Math.floor(it.y) === y);
      const [x, y] = ring.find(([a, c]) => M.isFloor(M.cellAt(rows, a, c)) && !taken(a, c)) || [x0, y0];
      return { x: x + 0.5, y: y + 0.5 };
    }

    const shownSide = (q) => (q && !q.veiled ? q : null);
    const onGround = (q) => q.kind === FLOOR || q.kind === 'loose';
    // A frase de uma mudança. Sem from, o item veio da Oficina; sem to, ele saiu do jogo. O lado escondido não aparece nela
    function phrase(from, to, goods) {
      const what = sayAll(goods);
      const [a, b] = [from, to].map(shownSide);
      const [byA, byB] = [a, b].map((q) => q && isHand(q.it));
      const outOf = () => (onGround(a) ? ' do chão' : ' de ' + a.name);
      const into = () => (onGround(b) ? ' no chão' : ' em ' + b.name);
      if (!b) return s.name() + ' tirou ' + what + (a ? outOf() : '');
      if (!a) return s.name() + (byB ? ' deu ' + what + ' a ' + b.name : ' pôs ' + what + into());
      if (byA) return a.name + (byB ? ' entregou ' + what + ' a ' + b.name : (onGround(b) ? ' largou ' : ' guardou ') + what + into());
      if (byB) return b.name + ' pegou ' + what + outOf();
      return s.name() + ' passou ' + what + outOf() + ' para ' + (onGround(b) ? 'o chão' : b.name);
    }
    function noteOf(from, to, goods, text) { // a linha do histórico, ou null se tudo aconteceu escondido
      const [a, b] = [from, to].map((q) => (shownSide(q) ? { id: q.id, name: q.name, f: q.f } : undefined));
      if (!a && !b) return null;
      const items = goods.map(([x, n]) => [x.name, n]);
      let k = items.length;
      const detail = () => JSON.stringify({ from: a, to: b, items: items.slice(0, k), more: items.length - k || undefined });
      while (k > 1 && detail().length > NOTE) k--;
      const hand = [from, to].find((q) => shownSide(q) && isHand(q.it)); // quem deu ou, se não foi alguém, quem pegou
      return { data: { by: s.name(), who: hand ? hand.name : '', label: text, detail: detail(), total: goods.reduce((sum, q) => sum + q[1], 0), flag: 'bag', at: Date.now() } };
    }
    function ownLog(from, to, goods) { // e a que a própria peça guarda, para quem abrir ela
      const [a, b] = [from, to].map((q) => shownSide(q) && isHand(q.it) && q.name);
      return a ? a + ' guardou ' + sayAll(goods) + '.' : b ? b + ' pegou ' + sayAll(goods) + '.' : '';
    }

    /* Faz uma mudança de uma vez só. from: os lados de onde sai, to: para onde vai, e qualquer um pode faltar. act(os de from, o de to) tira, põe e devolve
       [[item, quantos]]; se ela reclamar, nada muda. Devolve { text: a frase, over: o aviso de carga } */
    async function settle(from, to, act) {
      const sides = from.concat(to || []);
      const far = sides.filter((q) => q.part);
      const lead = far.find((q) => q.kind === 'sheet'); // uma ficha muda pela fila dela
      const docs = lead ? [lead].concat(far.filter((q) => q !== lead)) : far;
      const line = live ? [unborn(live.note())] : [];
      let done = null;
      const job = (saved) => { // o banco pode pedir de novo, se algo mudou no meio
        const open = sides.map((q) => q.open(q.part ? saved[docs.indexOf(q)] : q.it && now(q.id)));
        const goods = act(open.slice(0, from.length), to ? open[from.length] : null);
        const text = phrase(from[0], to, goods);
        const log = ownLog(from[0], to, goods);
        done = { text, open, writes: open.map((x) => x.done(log)) };
        return docs.map((q) => { const w = done.writes[sides.indexOf(q)]; return q.kind === FLOOR && w ? { data: live.raw(w.data) } : w; }).concat(line.map(() => noteOf(from[0], to, goods, text)));
      };
      await s.sent();
      const rest = docs.slice(lead ? 1 : 0).map((q) => q.part).concat(line);
      if (lead) await I.trade(lead.it.char, (sheet, others) => job([sheet].concat(others)).slice(1), B.joined(rest));
      else if (docs.length) await live.together(rest, job);
      else job([]);
      const here = sides.flatMap((q, i) => { // o que só existe aqui muda agora
        const w = q.part ? null : done.writes[i];
        const was = now(q.id) || null;
        return w ? [[was, w.data && (w.merge ? Object.assign({}, was, w.data) : w.data)]] : [];
      });
      if (here.length) s.commit(here);
      sides.forEach((q) => { if (q.kind === 'sheet' && !links.mine(q.it)) s.tell(q.it.char, done.text + '.'); });
      const { sheet } = to ? done.open[from.length] : {};
      const { over, used, max } = sheet ? I.bag(sheet) : {};
      return { text: done.text + '.', over: over ? nameOf(to.it) + ' passou da carga: ' + I.number(used) + ' de ' + I.number(max) + '.' : '' };
    }
    // Antes de uma mudança: o que falta a uma peça para ela entrar. Um móvel vira um documento só dele quando passa a guardar itens
    async function ready(old) {
      const it = now(old.id);
      if (!it) throw fail(goneText(old));
      const kind = kindOf(it);
      if (!kind) throw fail(nameOf(it) + ' não guarda itens agora.');
      if (kind === 'loose' && !it.bag) {
        const e = await ctx.search.entry(it.item);
        if (!e) throw fail(nameOf(it) + ' não está mais na Oficina.');
        return sideOf(it, Object.assign(I.from(e), { uid: it.id }));
      }
      if (kind === 'bag' && !it.bag && it.creature) {
        await bornWith(it.creature);
        if (unread(it)) throw fail('Só o mestre mexe no inventário de ' + nameOf(it) + '.');
      }
      if (kind !== 'bag' || it.bag || it.k !== 'obj' || !docOf(it)) return sideOf(it);
      s.commit([[it, Object.assign({}, it, { bag: { size: SIZE, items: [] } })]]);
      return sideOf(now(it.id));
    }
    // Leva itens de umas peças para outra. to: a peça que recebe, ou null para o chão em volta da primeira. picks: [[uid, quantos]], ou nada para levar tudo
    async function move(list, to, picks) {
      const from = await Promise.all(list.map(ready));
      const into = to ? await ready(to) : floorSide(list[0]);
      const { text, over } = await settle(from, into, (outs, target) => {
        const goods = outs.flatMap((q) => (picks || q.all()).map(([uid, n]) => q.take(uid, n)));
        if (!goods.length) throw fail('Alguém já pegou.');
        goods.forEach(([x, n]) => target.put(x, n, n === amount(x) ? x.uid : ''));
        return goods;
      });
      if (over || !to || isHand(to)) ctx.toast([text, over].filter(Boolean).join(' '));
    }
    // O que quem mestra põe da Oficina e tira do jogo
    async function add(it) {
      const picked = (await I.choose('Item para ' + nameOf(it))).map((e) => I.from(e));
      if (!picked.length) return;
      let full = '';
      const { text, over } = await settle([], await ready(it), (outs, target) => {
        const goods = [];
        full = '';
        picked.forEach((x) => { if (!full) try { target.put(x, 1); goods.push([x, 1]); } catch (err) { full = err.message; } });
        if (!goods.length) throw fail(full);
        return goods;
      });
      ctx.toast([text, full, over].filter(Boolean).join(' '));
    }
    const more = async (it, x) => settle([], await ready(it), (outs, target) => { target.put(x, 1); return [[x, 1]]; });
    const remove = async (it, uid, n) => settle([await ready(it)], null, ([q]) => [q.take(uid, n)]);
    // Muda o inventário de um objeto em si: os espaços, a carga e a tranca
    async function regulate(it, fn) {
      const cur = now(it.id);
      if (!cur || !cur.bag) throw fail(goneText(it));
      if (!docOf(cur)) { s.commit([[cur, Object.assign({}, cur, { bag: fn(cur.bag) })]]); return; }
      const { bag } = cur;
      s.show(it.id, { bag: fn(bag) }); // aparece na hora; o que foi gravado chega em seguida
      try {
        await s.sent();
        await live.change(it.id, (doc) => (doc && doc.bag ? { data: { bag: fn(doc.bag) }, merge: true } : null));
      } catch (err) { if (now(it.id)) s.show(it.id, { bag }); throw err; }
    }

    /* ---------- 4. A JANELA ----------
       Flutua ao lado da peça, com o mapa à vista. De um lado, o que foi aberto; do outro, com quem trocar; no pé, o item escolhido.
       win: { a, b: a id da peça de cada lado, FLOOR ou '', side: 'a' ou 'b' e uid: o item escolhido, n: quantos dele, box, node, close, fit,
              busy: uma troca está sendo gravada, drag: o item arrastado, { side, q } } */
    let win = null;
    function openWindow(it, other, uid) { // it: a peça aberta, ou null para o chão em volta de other. uid: o item já escolhido
      if (win) win.close();
      const box = h('div', 'mp-trade__box');
      const mine = win = { a: it ? it.id : FLOOR, b: other ? other.id : it ? firstFor(it) : '', side: uid ? 'a' : '', uid: uid || '', n: 0, box, close: null, busy: false, drag: null };
      const title = !it ? 'No chão' : isHand(it) ? 'Inventário de ' + nameOf(it) : nameOf(it);
      const mate = it && now(mine.b);
      Object.assign(mine, s.pop([(it || other).id, mate && reach.beside(it, mate) ? mate.id : ''], title, box, () => { if (win === mine) win = null; }));
      mine.node.classList.add('mp-trade');
      draw();
    }
    const around = (it) => s.scene().items.filter((q) => q.id !== it.id && reach.isLoose(q) && reach.beside(it, q) && s.sees(q)); // os itens no chão ao lado
    function far(it) { // a distância até uma peça, para pôr as outras em ordem
      const mid = (q) => { const b = M.boundsOf(q); return [b.x + b.w / 2, b.y + b.h / 2]; };
      const [x, y] = mid(it);
      return (q) => { const [u, v] = mid(q); return Math.hypot(u - x, v - y); };
    }
    // Com quem uma peça pode trocar: [[id, nome, ao lado]], do mais perto para o mais longe e, para quem mestra, com o que está ao lado antes. it: null é o chão
    function partners(it) {
      const able = s.scene().items.filter((q) => (!it || q.id !== it.id) && !['', 'loose'].includes(kindOf(q)) && (isHand(q) || q.bag) && (live || kindOf(q) === 'bag'));
      const say = (list) => list.map((q) => [q.id, nameOf(q), !it || reach.beside(it, q)]);
      if (it) able.sort((p, q) => far(it)(p) - far(it)(q));
      if (gm) { const all = say(able); return all.filter((q) => q[2]).concat(all.filter((q) => !q[2])); }
      if (!it) return say(able.filter((q) => isHand(q) && owns(q)));
      if (!isHand(it)) return say(reach.handsFor(it));
      return say(able.filter((q) => (isHand(q) ? reach.near(it, q) && s.sees(q) : reach.handsFor(q).includes(it) && !reach.barred(q))));
    }
    // O outro lado, ao abrir: para um token, o que está ao lado dele; para um objeto, quem está ao lado
    function firstFor(it) {
      const close = (hand) => (partners(it).find((q) => q[2] && isHand(now(q[0])) === hand) || [''])[0];
      return isHand(it) ? (around(it).length ? '' : close(false)) || FLOOR : close(true) || (gm ? '' : (partners(it)[0] || [''])[0]);
    }
    function viewOf(ref, other) { // other: a peça do outro lado, que diz qual é o chão
      const open = reach.open();
      if (ref === FLOOR) return { it: null, kind: FLOOR, list: around(other).flatMap((it) => (itemsOf(it) || []).map((x) => ({ it, x }))), worn: [], bag: null, no: '', take: open, put: open, edit: false };
      const it = now(ref);
      const kind = kindOf(it);
      const hand = isHand(it);
      const see = !hand || owns(it);
      const no = !hand ? reach.barred(it) : see ? hiddenFor(it) : nameOf(it) + ' recebe o que você entregar. O que há no inventário dele, só o mestre e quem joga com ele veem.';
      const items = no ? [] : itemsOf(it);
      const deals = open && (!no || !see) && (Boolean(live) || kind === 'bag' || kind === 'loose');
      const worn = items.filter((x) => inUse(it, x));
      const { sheet } = kind === 'sheet' && !no ? links.who(it) : {};
      return {
        it, kind, no, sheet, bag: it.k === 'obj' && kind === 'bag' ? it.bag || { size: SIZE, items: [] } : null,
        list: items.filter((x) => !worn.includes(x)).map((x) => ({ it, x })), worn: sheet ? I.worn(sheet) : worn.map((x) => ({ x, at: 'Assimilado' })),
        take: deals && !no, put: deals && kind !== 'loose', edit: deals && !no && kind !== 'loose' && (gm || it.by === s.me)
      };
    }
    function look() { // o que a janela mostra agora, ou null se o que ela mostrava saiu do mapa
      const a = win.a === FLOOR ? null : now(win.a);
      if (win.a !== FLOOR && (!a || !kindOf(a))) return null;
      const list = partners(a);
      if (win.b ? win.b !== FLOOR && !list.some(([id]) => id === win.b) : a && !gm) win.b = a ? firstFor(a) : ''; // quem trocava saiu de perto, ou chegou
      if (!a && !win.b) return null;
      const b = win.b && win.b !== FLOOR ? now(win.b) : null;
      return { a: viewOf(win.a, b), b: win.b ? viewOf(win.b, a) : null, list };
    }
    const pickOne = (side, uid) => { Object.assign(win, { side: uid ? side : '', uid, n: 0 }); draw(); };
    async function trading(job) { // uma troca por vez: o segundo toque no mesmo botão não vale
      const mine = win;
      if (mine.busy) return;
      const wait = (on) => { mine.busy = on; mine.box.classList.toggle('is-busy', on); };
      wait(true);
      try { await job(); } finally { wait(false); if (win === mine) pickOne('', ''); }
    }
    async function keeping(job) { // e o item continua escolhido
      const { side, uid } = win;
      await trading(job);
      if (win) pickOne(side, uid);
    }
    const goes = (v, w) => Boolean(v && w && v.take && w.put && !(onGround(v) && onGround(w)));
    const target = (w) => (w.kind === FLOOR ? null : w.it);
    const pass = (w, q, n) => trading(() => move([q.it], target(w), [[q.x.uid, n]])); // q: { it: de que peça, x: o item }, para o lado w
    const passAll = (v, w) => trading(() => move(v.kind === FLOOR ? v.list.map((q) => q.it) : [v.it], target(w)));
    const verb = (v, w) => (w.kind === FLOOR ? 'Largar no chão' : isHand(w.it) ? (isHand(v.it) ? 'Entregar' : 'Pegar') : isHand(v.it) || onGround(v) ? 'Guardar' : 'Passar');

    // A grade de um lado: o que está equipado, com o espaço de cada um escrito, e o resto. No computador, um item também pode ser arrastado para o outro
    function gridOf(side, v, w, slots) {
      const cells = (list, n) => {
        const all = Array.from(I.grid(list.map((q) => q.x), n, win.side === side ? win.uid : '', (uid) => pickOne(side, uid)).children);
        list.forEach(({ x }, i) => { all[i].querySelector('.cell__face').title = said(x, amount(x)); }); // o nome pode não caber no quadrado
        return all.filter((cell) => !cell.classList.contains('cell--locked')); // só aparece o que dá para usar
      };
      const worn = cells(v.worn, 0);
      worn.forEach((cell, i) => {
        const { x, at } = v.worn[i];
        cell.classList.add('mp-worn');
        cell.querySelector('.cell__label').textContent = at.replace('direita', 'dir.').replace('esquerda', 'esq.');
        cell.querySelector('.cell__face').setAttribute('aria-label', at + ': ' + said(x, amount(x)));
      });
      const kept = cells(v.list, slots);
      const node = h('div', 'bag', ...worn, worn.length && kept.length ? h('hr') : null, ...kept);
      kept.slice(0, v.list.length).forEach((cell, i) => {
        const face = cell.querySelector('.cell__face');
        face.draggable = true;
        face.addEventListener('dragstart', (ev) => { win.drag = { side, q: v.list[i] }; ev.dataTransfer.setData('text/plain', v.list[i].x.name); ev.dataTransfer.effectAllowed = 'move'; });
        face.addEventListener('dragend', () => { if (win) { win.drag = null; draw(); } });
      });
      const takes = () => Boolean(win && win.drag && win.drag.side !== side && goes(w, v));
      node.addEventListener('dragover', (ev) => { if (takes()) { ev.preventDefault(); node.classList.add('is-over'); } });
      node.addEventListener('dragleave', () => node.classList.remove('is-over'));
      node.addEventListener('drop', (ev) => { if (!takes()) return; ev.preventDefault(); const { q } = win.drag; win.drag = null; run(pass)(v, q, amount(q.x)); });
      return node;
    }
    function meterOf(v) {
      if (v.no || v.kind === FLOOR || v.kind === 'loose') return '';
      if (v.sheet) { const { used, max, over } = I.bag(v.sheet); return 'Carga ' + I.number(used) + ' de ' + I.number(max) + (over ? ', acima do limite' : ''); }
      const load = I.number(I.weight(v.list.map((q) => q.x)));
      if (v.bag) return v.list.length + ' de ' + ctx.plural(v.bag.size, 'espaço', 'espaços') + (v.bag.load ? ' · carga ' + load + ' de ' + I.number(v.bag.load) : '');
      return v.list.length ? 'Carga ' + load : '';
    }
    function half(side, v, w, title) {
      const head = h('div', 'mp-trade__head', title);
      const box = h('section', 'mp-trade__side', head);
      const says = !v ? 'Escolha com quem trocar.' : v.no || (v.kind === FLOOR && !v.list.length ? 'Nada no chão ao lado.' : '');
      if (says) { box.append(h('p', 'empty', says)); return box; }
      const [n, free] = [v.list.length, v.sheet ? I.bag(v.sheet).free : v.kind === 'loose' ? 0 : ROW];
      const slots = v.bag ? v.bag.size : Math.min(n + free, Math.ceil((n + 1) / ROW) * ROW); // sem um número certo de espaços, a fileira até o fim
      const acts = [
        !isHand(v.it) && v.list.length > 1 && goes(v, w) && ghost(isHand(w.it) ? 'Pegar tudo' : 'Passar tudo', () => passAll(v, w)),
        v.edit && ghost('+ Item', () => trading(() => add(v.it))),
        v.edit && v.bag && v.it.bag && ghost(v.bag.shut ? 'Destrancar' : 'Trancar', () => regulate(v.it, (b) => Object.assign({}, b, { shut: b.shut ? undefined : true })))
      ].filter(Boolean);
      const meter = meterOf(v);
      if (meter) head.append(h('span', 'row__meta', meter));
      head.append(...acts);
      box.append(gridOf(side, v, w, slots));
      return box;
    }
    const filled = (v) => Boolean(v && v.list.length + v.worn.length);
    const titleOf = (v) => h('h3', '', v.kind === FLOOR ? 'No chão, ao lado' : v.kind === 'loose' ? 'No chão' : v.kind === 'sheet' ? (v.worn.length ? 'Equipado e mochila' : 'Mochila') : isHand(v.it) ? 'Itens' : 'Dentro');
    // Com quem trocar. Com uma escolha só, é o nome dela
    function partnerPick({ a, list }) {
      const says = ([id, name]) => (id && id !== FLOOR && kindOf(now(id)) === 'sheet' && owns(now(id)) ? 'Mochila de ' : '') + name;
      const all = (gm && a.it && !isHand(a.it) ? [['', 'Ninguém', true]] : []).concat(!onGround(a) && (isHand(a.it) || gm) ? [[FLOOR, 'No chão, ao lado', true]] : [], list);
      if (all.length < 2) return h('h3', '', all.length ? says(all[0]) : '');
      const options = (some) => some.map((q) => { const o = h('option', '', says(q)); o.value = q[0]; return o; });
      const away = all.filter((q) => !q[2]);
      const pick = h('select', 'input', ...options(all.filter((q) => q[2])));
      if (away.length) { const more2 = h('optgroup', '', ...options(away)); more2.label = 'Longe'; pick.append(more2); }
      pick.setAttribute('aria-label', 'Trocar com');
      pick.value = win.b;
      pick.addEventListener('change', () => { win.b = pick.value; K.soon(() => { if (win) pickOne('', ''); }); });
      return pick;
    }
    // As últimas trocas de um objeto: o que foi aberto vem antes do que está do outro lado
    const pastOf = ({ a, b }) => (([a, b].find((q) => q && q.bag && (q.bag.log || []).length) || { bag: {} }).bag.log || []).slice(0, 3);
    // O item escolhido, em qualquer um dos lados, e o que dá para fazer com ele. Sem nenhum, as últimas trocas
    function pickSide({ a, b }) {
      const v = win.side === 'b' ? b : win.side && a;
      const w = v === a ? b : a;
      const x = v && [...v.list, ...v.worn].map((q) => q.x).find((y) => y.uid === win.uid);
      if (!x) return h('div', 'mp-trade__pick', filled(a) || filled(b) ? I.about(null) : null, h('ul', 'lootbox__log', ...pastOf({ a, b }).map((q) => h('li', '', q.text))));
      const from = (v.list.find((q) => q.x === x) || v).it;
      const max = amount(x);
      if (!win.n || win.n > max) win.n = max;
      const act = (label, fn, main) => ({ label, cls: main ? 'btn--primary' : '', on: run(fn) });
      const free = !bound(x);
      const ways = v.sheet && live ? I.ways(v.sheet, x) : [];
      const drops = free && v.take && !onGround(v) && !(w && w.kind === FLOOR) && (gm || isHand(v.it));
      const acts = [
        free && goes(v, w) && act(verb(v, w), () => pass(w, { it: from, x }, win.n), true),
        ...ways.map(([label, slot]) => act(label, () => trading(() => I.wear(v.it.char, x.uid, slot)))),
        drops && act('Largar no chão', () => trading(() => move([v.it], null, [[x.uid, win.n]]))),
        act('Ver', () => ctx.search.open(x)),
        free && v.edit && act('Mais um', () => keeping(() => more(v.it, x))),
        free && v.edit && act('Tirar', () => trading(() => remove(v.it, x.uid, win.n)))
      ];
      const many = max > 1 && numberInput(win.n, 1, max, 1, (n) => { win.n = Math.round(n); });
      if (many) many.addEventListener('input', () => { win.n = Math.round(num(many.value, 1, max, max)); });
      return h('div', 'mp-trade__pick', I.about(x, acts), many && field('Quantos', many));
    }
    function draw() {
      if (!win || !win.close || win.drag) return;
      const v = look();
      if (!v) { win.close(); return; }
      const { a, b } = v;
      const { box, node } = win;
      const inside = node.contains(document.activeElement);
      const lists = () => Array.from(box.querySelectorAll('.mp-trade__sides, .bag'));
      const at = lists().map((el) => el.scrollTop);
      K.refill(box, [
        h('div', 'mp-trade__sides', half('a', a, b, titleOf(a)), b || gm ? half('b', b, a, partnerPick(v)) : ''),
        filled(a) || filled(b) || pastOf(v).length ? pickSide(v) : '',
        live ? '' : h('p', 'block__hint', 'Numa mesa ao vivo, quem está ao lado abre e troca itens com a própria mochila.')
      ].filter(Boolean));
      win.fit();
      lists().forEach((el, i) => { el.scrollTop = at[i] || 0; });
      if (inside && !node.contains(document.activeElement)) node.focus({ preventScroll: true }); // o botão que tinha o teclado saiu
    }
    function refresh() { // algo mudou no mapa: a janela não troca os botões no meio de um clique
      if (win) { if (K.pressed()) K.soon(draw); else draw(); }
    }

    return { kindOf, nameOf, itemsOf, sumOf, inUse, owns, hiddenFor, around, regulate, open: openWindow, refresh, destroy() { if (win) win.close(); } };
  }

  Object.assign(K, { createInventories, packed });
})();
