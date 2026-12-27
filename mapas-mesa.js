/* =====================================================================
   VORTEX | mapas-mesa.js
   A mesa ao vivo: criar, entrar, ouvir o que muda e gravar só o que mudou. Serve à aba Mapas (mesa avulsa,
   aberta pelo código) e à aba Mapa de uma campanha (mapas-campanha.js).

   Ajustes, andares, itens e rolagens são documentos separados. Móveis e paredes traçadas do mestre vão junto com o
   andar, em props; o que se mexe durante o jogo, os recipientes e o que os jogadores puseram têm um documento para cada.
   Na mesa tudo conta do canto do mapa original; no editor esse canto fica no meio do espaço de trabalho. place diz onde,
   { at: [x, y], frame: a medida do mapa original }, e é sempre o mesmo numa mesa: pintar para fora dele não muda o que
   já está guardado.
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const B = window.VORTEX_MAPAS_BANCO;
  const K = window.VORTEX_MAPAS.kit;
  const ROWS = 45000; // caracteres que as regras do banco aceitam nas linhas de um andar

  /* ---------- 1. DA CENA PARA O BANCO ---------- */
  const SETTINGS = ['name', 'dark', 'back', 'grid', 'layers', 'groups', 'blocks', 'shown', 'play', 'sources', 'credit'];
  const settingsOf = (scene) => Object.fromEntries(SETTINGS.map((k) => [k, scene[k]]));
  const loose = (it) => it.k !== 'obj' && it.k !== 'wall' || Boolean(it.bag || it.item); // muda durante o jogo
  const fixed = (it, owner) => !loose(it) && (!it.by || it.by === owner);
  // Um jogador mexe no que ele mesmo pôs, no token da própria ficha e nos aliados que não são ficha de ninguém
  const playable = (it, me) => it.by === me || (it.k === 'token' && (it.char ? K.ctx.sheets.mine(it.char) : !it.foe && it.cat === 'Aliado'));
  function settingsAt(patch, [x, y]) { // os ajustes, contando do canto da mesa
    const o = Object.assign({}, patch);
    if (o.groups) o.groups = o.groups.map((g) => Object.assign({}, g, { area: M.shiftArea(g.area, -x, -y) }));
    if (o.blocks) o.blocks = o.blocks.map((b) => M.shiftBox(b, -x, -y));
    if (o.grid) o.grid = M.gridFrom(o.grid, -x, -y);
    return o;
  }
  const itemAt = (it, [x, y]) => M.slide(it, -x, -y);
  function floorDoc(scene, f, owner, { at, frame }) {
    const props = scene.items.filter((it) => it.f === f.id && fixed(it, owner)).map((it) => M.slimItem(itemAt(it, at), ['f', 'by']));
    const o = M.floorInFrame(f, at, frame);
    return Object.assign({ bg: '' }, o, { id: undefined, rows: M.packRows(o.rows), props: JSON.stringify(props) });
  }
  const tooFull = (f, { at, frame }) => (M.packRows(M.floorInFrame(f, at, frame).rows).length > ROWS ? f.name + ' tem desenho demais para uma mesa só. Passe um bloco para outra mesa ou para outro andar.' : '');
  // Só os campos que mudaram: quem arrasta um baú não desfaz o que outra pessoa acabou de tirar dele
  function itemPatch(path, before, after) {
    const keys = Array.from(new Set(Object.keys(before).concat(Object.keys(after)))).filter((k) => !K.same(before[k], after[k]));
    return keys.length ? [{ path, data: Object.fromEntries(keys.map((k) => [k, after[k]])), merge: true }] : [];
  }
  // Operações do editor viram gravações. scene é a cena já mudada
  function tableWrites(base, scene, owner, ops, place) {
    const floors = new Set();
    const writes = [];
    const touch = (it) => { if (it && fixed(it, owner)) floors.add(it.f); };
    ops.forEach((op) => {
      if (op.t === 'floor') { if (op.after) floors.add(op.id); else writes.push({ path: base + '/floors/' + op.id, data: null }); }
      if (op.t !== 'item') return;
      touch(op.before);
      touch(op.after);
      const path = base + '/items/' + op.id;
      const was = op.before && !fixed(op.before, owner) ? itemAt(op.before, place.at) : null;
      const now = op.after && !fixed(op.after, owner) ? itemAt(op.after, place.at) : null;
      if (was && now) writes.push(...itemPatch(path, was, now)); else if (now || was) writes.push({ path, data: now });
    });
    return scene.floors.filter((f) => floors.has(f.id)).map((f) => ({ path: base + '/floors/' + f.id, data: floorDoc(scene, f, owner, place) })).concat(writes);
  }
  const everything = (scene) => scene.floors.map((f) => ({ t: 'floor', id: f.id, after: f })).concat(scene.items.map((it) => ({ t: 'item', id: it.id, after: it })));

  /* ---------- 2. CRIAR ---------- */
  // from: a cena, fora do espaço de trabalho; more: campos a mais no documento da mesa. Devolve o código dela
  async function newTable(from, more) {
    const { bank, ctx } = K;
    const scene = B.clone(from);
    const { cols, rows } = M.sizeOf(scene.floors[0]);
    const place = { at: [0, 0], frame: [cols, rows] };
    const full = scene.floors.map((f) => tooFull(f, place)).find(Boolean);
    if (full) throw K.fail(full);
    scene.shown = K.mainFloor(scene).id;
    scene.items.forEach((it) => { delete it.by; }); // tudo passa a ser de quem mestra
    let code = '';
    do { code = Array.from({ length: 6 }, () => ctx.CODE_ALPHABET[Math.floor(Math.random() * ctx.CODE_ALPHABET.length)]).join(''); } while (await bank.store.get('mapTables/' + code));
    const { owner } = await bank.account();
    const base = 'mapTables/' + code;
    await bank.store.batch([{ path: base, data: Object.assign(settingsOf(scene), { v: 2, owner, createdAt: Date.now() }, more) }].concat(tableWrites(base, scene, owner, everything(scene), place)));
    return code;
  }
  async function createTable(from) { // e já entra nela
    const code = await newTable(from);
    await K.bank.rememberTable({ code, name: from.name, gm: true });
    K.ctx.go('mapas', code);
  }

  /* ---------- 3. ENTRAR ----------
     where: { alive(): a tela ainda é esta, message(texto, abrindo): mostra um aviso no lugar do mapa, opened(editor, cena, gm): abriu,
     campaign(código): a mesa é de uma campanha, e é lá que ela abre, gm: vale por cima do dono da mesa, gone: o aviso de que ela não existe mais,
     editor: o que passar direto para createEditor }. Devolve { destroy(), ed(): o editor, depois de abrir }. */
  function openTable(code, where) {
    const { ctx, bank } = K;
    const store = bank.store;
    const base = 'mapTables/' + code;
    const stops = [];
    const live = { me: '', table: null, floors: null, items: null, rolls: null };
    let ed = null;
    let over = false;
    let stale = false; // o que está gravado é de um formato antigo, e aqui aparece já convertido
    let place = null; // onde fica o canto dela no espaço de trabalho
    let moved = {}; // quanto andaram os itens de cada andar do que está guardado até o editor: { id do andar: [dx, dy] }
    const stop = () => { over = true; stops.forEach((f) => f()); stops.length = 0; };
    const drop = () => { stop(); if (ed) { const e = ed; ed = null; e.destroy(); } };
    const quit = (text) => { const open = Boolean(ed); drop(); if (!where.alive()) return; if (open) ctx.fullScreen(false); where.message(text); };
    const onFail = (err) => quit(K.friendly(err));
    const isGm = () => (where.gm === undefined ? live.table.owner === live.me : where.gm);
    // Lê um documento de andar. O que não mudou continua sendo o mesmo objeto, para não redesenhar o andar
    const read = new Map(); // id: { rows, grid, props, items }
    const openFloor = (d) => {
      const old = read.get(d.id) || {};
      const props = d.props || '[]';
      const now = { rows: d.rows, grid: old.rows === d.rows ? old.grid : M.readRows(d.rows), props, items: old.props === props ? old.items : JSON.parse(props).map((o) => M.fullItem(o, { f: d.id })) };
      read.set(d.id, now);
      const f = Object.assign({}, d, { rows: now.grid });
      delete f.props;
      return f;
    };
    const join = () => {
      const props = live.floors.flatMap((f) => read.get(f.id).items);
      const known = new Set(live.items.map((it) => it.id));
      let scene = Object.assign(settingsOf(live.table), { floors: live.floors, items: props.filter((it) => !known.has(it.id)).concat(live.items) });
      // o piso de hoje usa letra minúscula, e o antigo nunca usou: vale o chão, se o ajuste da mesa chegar um instante depois
      const legacy = live.table.v !== 2 && !live.floors.some((f) => /[a-z]/.test(f.rows.join('')));
      let border = 0; // casas que a conversão abriu em volta do mapa
      if (legacy) { scene = M.upgrade(Object.assign(scene, { theme: live.table.theme })); border = (scene.floors[0].rows.length - live.floors[0].rows.length) / 2; }
      const done = M.tidy(Object.assign(scene, { v: 2, back: scene.back || '' }), true);
      stale = legacy || done.changed || props.some(loose);
      place = { at: done.at, frame: done.frame };
      moved = Object.fromEntries(live.floors.map((f) => [f.id, (done.moved[f.id] || [0, 0]).map((n, i) => n + border + done.at[i])]));
      return isGm() ? done.scene : M.withoutHidden(done.scene, (it) => playable(it, live.me));
    };
    // Mesa do formato antigo: quem mestra grava tudo convertido, de uma vez, ao abrir
    const convert = (scene) => {
      const { owner, createdAt, campaign } = live.table;
      return store.batch(tableWrites(base, scene, owner, everything(scene), place)
        .concat({ path: base, data: Object.assign(settingsAt(settingsOf(scene), place.at), { v: 2, owner, createdAt: createdAt || Date.now(), campaign }) })
        .concat(scene.items.filter((it) => fixed(it, owner) && live.items.some((d) => d.id === it.id)).map((it) => ({ path: base + '/items/' + it.id, data: null }))));
    };
    const rawItem = (it) => itemAt(it, moved[it.f] || place.at); // o item na medida em que a mesa está guardada
    async function persist(ops, now) {
      const { owner } = live.table;
      const patch = settingsAt(Object.assign({}, ...ops.filter((op) => op.t === 'set').map((op) => op.after)), place.at);
      let writes;
      if (isGm()) writes = tableWrites(base, now, owner, ops, place);
      else { // quem joga só mexe em itens
        writes = ops.filter((op) => op.t === 'item').flatMap(({ id, before, after }) => {
          const path = base + '/items/' + id;
          return before && after ? itemPatch(path, rawItem(before), rawItem(after)) : [{ path, data: after ? rawItem(after) : null }];
        });
      }
      // outra pessoa apagou o item enquanto ele era mexido aqui: não há mais o que mudar
      writes = writes.filter((w) => !w.merge || live.items.some((d) => w.path.endsWith('/' + d.id)));
      if (Object.keys(patch).length) writes.unshift({ path: base, data: patch, merge: true }); // tudo num lote: o andar e a estrutura dele chegam juntos
      if (writes.length) await store.batch(writes);
    }
    // Uma mudança que mexe num andar e num item chega em dois avisos seguidos: espera os dois, para a peça não sumir no meio
    let due = 0;
    const sync = () => { due = due || setTimeout(renew); };
    const renew = () => {
      due = 0;
      if (over || !where.alive() || !live.me || !live.table) return;
      if (live.table.campaign && where.campaign) { stop(); where.campaign(live.table.campaign); return; }
      if (!live.floors || !live.floors.length || !live.items) return;
      const scene = join();
      if (ed) { ed.sync(scene); return; }
      const gm = isGm();
      if (gm && stale) convert(scene).catch(K.report);
      ed = K.createEditor(Object.assign({
        kind: 'table', id: code, gm, scene, me: gm ? live.table.owner : live.me, persist,
        refuse: (ops) => ops.filter((op) => op.t === 'floor' && op.after).map((op) => tooFull(op.after, place)).find(Boolean),
        roll: (r, who) => store.set(base + '/rolls/' + B.newId(), { by: ctx.profile().name || 'Alguém', who: who || '', label: r.label, detail: r.detail, total: r.total, flag: r.flag || '', at: Date.now() }),
        // Direto no que está gravado, fora do desfazer: o que várias pessoas mudam ao mesmo tempo, como um recipiente
        live: { base, store, owner: live.table.owner, at: () => place.at, raw: rawItem, change: (id, fn) => store.change(base + '/items/' + id, fn), part: (id) => store.part(base + '/items/' + id) },
        close: stop
      }, where.editor));
      if (live.rolls && ed.rolls) ed.rolls(live.rolls);
      if (where.opened) where.opened(ed, scene, gm);
    };
    where.message(where.gone ? 'Abrindo o mapa...' : 'Entrando na mesa...', true);
    bank.account().then(({ owner }) => { live.me = owner; sync(); }, onFail);
    stops.push(
      store.watch(base, (d) => { if (!d) { quit(where.gone || (ed ? 'O mestre excluiu esta mesa.' : 'Não existe mesa com o código ' + code + '. Confira com o mestre.')); return; } live.table = d; sync(); }, onFail),
      store.watchList(base + '/floors', null, (list) => { live.floors = list.map(openFloor).sort((a, b) => a.order - b.order); sync(); }, onFail),
      store.watchList(base + '/items', null, (list) => { live.items = list; sync(); }, onFail)
    );
    // na campanha as rolagens são as dela
    if (!where.editor || !where.editor.camp) stops.push(store.watchList(base + '/rolls', { order: ['at', 'desc'], limit: 30 }, (list) => { live.rolls = list; if (ed) ed.rolls(list); }, onFail));
    return { destroy: drop, ed: () => ed };
  }

  Object.assign(K, { settingsOf, playable, newTable, createTable, openTable });
})();
