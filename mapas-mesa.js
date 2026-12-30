/* =====================================================================
   VORTEX | mapas-mesa.js
   A mesa ao vivo: criar, entrar, ouvir o que muda e gravar só o que mudou. Serve à aba Mapas (mesa avulsa,
   aberta pelo código) e à aba Mapa de uma campanha (mapas-campanha.js).

   Ajustes, andares, itens e rolagens são documentos separados. Móveis e paredes traçadas do mestre vão junto com o
   andar, em props; o que se mexe durante o jogo, os recipientes e o que os jogadores puseram têm um documento para cada.
   O que quem joga não pode saber fica no perfil de quem mestra, e não na mesa: o aparelho dos outros nem baixa. É um documento só,
   { items, notes: { id do token: anotações }, names: { id do token: o nome verdadeiro }, points: a memória da névoa guardada com nome }, e o que aparece passa para a mesa na mesma gravação.
   Na mesa tudo conta do canto do mapa original; no editor esse canto fica no meio do espaço de trabalho. place diz onde,
   { at: [x, y], frame: a medida do mapa original }, e é sempre o mesmo numa mesa: pintar para fora dele não muda o que
   já está guardado.
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const B = window.VORTEX_MAPAS_BANCO;
  const K = window.VORTEX_MAPAS.kit;
  const { share, unshare, matsOf, adopt, masked } = window.VORTEX_MAPAS_ARTE.own; // os desenhos do Editor de sprites que vão junto com o mapa
  const ROWS = 45000; // caracteres que as regras do banco aceitam nas linhas de um andar
  const PROPS = 400000; // e nas peças fixas dele
  const RECENT = 60; // quantas linhas de rolls chegam de cada vez: rolagens e histórico dos inventários

  /* ---------- 1. DA CENA PARA O BANCO ---------- */
  const SETTINGS = ['name', 'dark', 'back', 'grid', 'layers', 'groups', 'blocks', 'shown', 'play', 'fog', 'sources', 'credit'];
  const settingsOf = (scene) => Object.fromEntries(SETTINGS.map((k) => [k, scene[k]]));
  const loose = (it) => it.k !== 'obj' && it.k !== 'wall' || Boolean(it.bag || it.item || it.plug); // muda durante o jogo
  const fixed = (it, owner) => !loose(it) && (!it.by || it.by === owner);
  // Só quem mestra sabe: o que está escondido, a porta secreta fechada e a área que ninguém pode ver. A fumaça e o escuro mudam o que os outros veem, e ficam na mesa
  // O token da ficha de um jogador fica nela mesmo escondido: o dono continua vendo e mexendo nele, e só a tela dos outros não mostra
  const isSecret = (it, layers) => !(it.k === 'token' && it.char && !K.ctx.sheets.mine(it.char)) &&
    (Boolean(it.hidden) || layers.some((l) => l.hidden && l.id === it.l) || (it.k === 'door' && M.looksWall(it, false)) || (it.k === 'area' && K.areaHides(it)));
  const isMasked = (it) => it.k === 'token' && Boolean(it.mask); // os outros leem o nome de fachada, e o verdadeiro vai para o cofre
  const isNoted = (it, owner) => it.k === 'token' && Boolean(it.note) && (!it.by || it.by === owner);
  // Onde um item fica guardado: 'secret' (no perfil), 'props' (com o andar) ou 'items' (um documento)
  const shelfOf = (it, layers, owner) => (isSecret(it, layers) ? 'secret' : fixed(it, owner) ? 'props' : 'items');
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
    const props = JSON.stringify(share(scene.items.filter((it) => it.f === f.id && shelfOf(it, scene.layers, owner) === 'props').map((it) => M.slimItem(itemAt(it, at), ['f', 'by']))));
    if (props.length > PROPS) throw K.fail(f.name + ' tem peças demais para uma mesa só. Passe uma parte delas para outro andar.');
    const o = M.floorInFrame(f, at, frame);
    const mats = matsOf(o.rows);
    return Object.assign({ bg: '' }, o, { id: undefined, rows: M.packRows(o.rows), props, mats: mats && JSON.stringify(mats) });
  }
  const tooFull = (f, { at, frame }) => (M.packRows(M.floorInFrame(f, at, frame).rows).length > ROWS ? f.name + ' tem desenho demais para uma mesa só. Passe um bloco para outra mesa ou para outro andar.' : '');
  // Só os campos que mudaram: quem arrasta um baú não desfaz o que outra pessoa acabou de tirar dele
  function itemPatch(path, before, after) {
    const keys = Array.from(new Set(Object.keys(before).concat(Object.keys(after)))).filter((k) => !K.same(before[k], after[k]));
    return keys.length ? [{ path, data: Object.fromEntries(keys.map((k) => [k, after[k]])), merge: true }] : [];
  }
  // O que vai para o perfil de quem mestra, como texto
  function vaultOf(scene, owner, { at }, points) {
    const notes = Object.fromEntries(scene.items.filter((it) => isNoted(it, owner) && !isSecret(it, scene.layers)).map((it) => [it.id, it.note]));
    const named = scene.items.filter((it) => isMasked(it) && !isSecret(it, scene.layers));
    return JSON.stringify(Object.assign({ items: share(scene.items.filter((it) => isSecret(it, scene.layers)).map((it) => M.slimItem(itemAt(it, at)))), notes, points }, named.length && { names: Object.fromEntries(named.map((it) => [it.id, it.name])) }));
  }
  /* Operações do editor viram gravações. scene é a cena já mudada. vault: o documento secreto, { path, body: o texto que está gravado, points } */
  function tableWrites(base, scene, owner, ops, place, vault) {
    const floors = new Set();
    const writes = [];
    const layers = ops.find((op) => op.t === 'set' && op.before && op.before.layers); // esconder uma camada muda de lugar tudo o que está nela
    const old = layers ? layers.before.layers : scene.layers;
    const known = new Set(ops.map((op) => op.id));
    const all = ops.concat(layers ? scene.items.filter((it) => !known.has(it.id) && shelfOf(it, old, owner) !== shelfOf(it, scene.layers, owner)).map((it) => ({ t: 'item', id: it.id, before: it, after: it })) : []);
    const doc = (it) => Object.assign({}, itemAt(isMasked(it) ? masked(it) : it, place.at), isNoted(it, owner) && { note: undefined });
    all.forEach((op) => {
      if (op.t === 'floor') { if (op.after) floors.add(op.id); else writes.push({ path: base + '/floors/' + op.id, data: null }); }
      if (op.t !== 'item') return;
      const [a, b] = [op.before && shelfOf(op.before, old, owner), op.after && shelfOf(op.after, scene.layers, owner)];
      if (a === 'props') floors.add(op.before.f);
      if (b === 'props') floors.add(op.after.f);
      const path = base + '/items/' + op.id;
      const was = a === 'items' ? doc(op.before) : null;
      const now = b === 'items' ? doc(op.after) : null;
      if (was && now) writes.push(...itemPatch(path, was, now)); else if (now || was) writes.push({ path, data: now });
    });
    const body = vaultOf(scene, owner, place, vault.points);
    if (body.length > VAULT) throw K.fail('Há coisas escondidas demais nesta mesa. Mostre ou apague algumas.');
    if (body !== (vault.body || NOTHING)) writes.push({ path: vault.path, data: { body, updatedAt: Date.now() } });
    return scene.floors.filter((f) => floors.has(f.id)).map((f) => ({ path: base + '/floors/' + f.id, data: floorDoc(scene, f, owner, place) })).concat(writes);
  }
  const VAULT = 900000; // e no documento secreto
  const NOTHING = JSON.stringify({ items: [], notes: {}, points: [] });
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
    scene.items.forEach((it) => { delete it.by; if (it.bag) delete it.bag.log; }); // tudo passa a ser de quem mestra, e o que já trocou de mãos noutra mesa não conta aqui
    let code = '';
    do { code = Array.from({ length: 6 }, () => ctx.CODE_ALPHABET[Math.floor(Math.random() * ctx.CODE_ALPHABET.length)]).join(''); } while (await bank.store.get('mapTables/' + code));
    const { owner } = await bank.account();
    const base = 'mapTables/' + code;
    await bank.store.batch([{ path: base, data: Object.assign(settingsOf(scene), { v: 2, owner, createdAt: Date.now() }, more) }].concat(tableWrites(base, scene, owner, everything(scene), place, { path: bank.secrets(code), body: '', points: [] })));
    return code;
  }
  async function createTable(from) { // e já entra nela
    const code = await newTable(from);
    await K.bank.rememberTable({ code, name: from.name, gm: true });
    if (K.fogOf(from).mode !== 'off') K.ctx.toast('Mesa aberta com névoa: quem joga só vê o que os tokens do grupo enxergam.');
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
    const live = { me: '', table: null, floors: null, items: null, rolls: null, secret: null };
    const vault = { path: bank.secrets(code), body: '', points: [], heard: false }; // o que só quem mestra sabe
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
    const camp = Boolean(where.editor && where.editor.camp);
    function deliver() { // chegaram rolagens, que na campanha são as dela, e linhas do histórico dos inventários, que só quem mestra vê
      if (!ed || !live.rolls) return;
      if (!camp) ed.rolls(live.rolls.filter((r) => r.flag !== 'bag'));
      if (isGm()) ed.moves(live.rolls.filter((r) => r.flag === 'bag'), live.rolls.length === RECENT);
    }
    // Lê um documento de andar. O que não mudou continua sendo o mesmo objeto, para não redesenhar o andar
    const read = new Map(); // id: { rows, mats, grid, props, items }
    const openFloor = (d) => {
      const old = read.get(d.id) || {};
      const props = d.props || '[]';
      const now = {
        rows: d.rows, mats: d.mats, grid: old.rows === d.rows && old.mats === d.mats ? old.grid : adopt(M.readRows(d.rows), JSON.parse(d.mats || '{}')),
        props, items: old.props === props ? old.items : unshare(JSON.parse(props)).map((o) => M.fullItem(o, { f: d.id }))
      };
      read.set(d.id, now);
      const f = Object.assign({}, d, { rows: now.grid });
      delete f.props;
      delete f.mats;
      return f;
    };
    const join = () => {
      const props = live.floors.flatMap((f) => read.get(f.id).items);
      const known = new Set(live.items.map((it) => it.id));
      const open = props.filter((it) => !known.has(it.id)).concat(live.items);
      open.forEach((it) => known.add(it.id));
      const { items: hidden, notes, names } = live.secret || { items: [], notes: {}, names: {} };
      const told = (it) => (notes[it.id] || names[it.id] ? Object.assign({}, it, notes[it.id] && { note: notes[it.id] }, names[it.id] && { name: names[it.id], mask: it.name }) : it);
      let scene = Object.assign(settingsOf(live.table), { floors: live.floors, items: open.map(told).concat(hidden.filter((it) => !known.has(it.id))) });
      // o piso de hoje usa letra minúscula, e o antigo nunca usou: vale o chão, se o ajuste da mesa chegar um instante depois
      const legacy = live.table.v !== 2 && !live.floors.some((f) => /[a-z\ue000-\uefff]/.test(f.rows.join('')));
      let border = 0; // casas que a conversão abriu em volta do mapa
      if (legacy) { scene = M.upgrade(Object.assign(scene, { theme: live.table.theme })); border = (scene.floors[0].rows.length - live.floors[0].rows.length) / 2; }
      const done = M.tidy(Object.assign(scene, { v: 2, back: scene.back || '' }), true);
      const { owner, layers } = live.table;
      stale = legacy || done.changed || props.some(loose) || (isGm() && open.some((it) => isSecret(it, layers) || isNoted(it, owner) || isMasked(it)));
      place = { at: done.at, frame: done.frame };
      moved = Object.fromEntries(live.floors.map((f) => [f.id, (done.moved[f.id] || [0, 0]).map((n, i) => n + border + done.at[i])]));
      return isGm() ? done.scene : M.withoutHidden(done.scene, (it) => playable(it, live.me));
    };
    // Mesa do formato antigo: quem mestra grava tudo convertido, de uma vez, ao abrir
    const convert = (scene) => {
      const { owner, createdAt, campaign } = live.table;
      return store.batch(tableWrites(base, scene, owner, everything(scene), place, vault)
        .concat({ path: base, data: Object.assign(settingsAt(settingsOf(scene), place.at), { v: 2, owner, createdAt: createdAt || Date.now(), campaign }) })
        .concat(scene.items.filter((it) => shelfOf(it, scene.layers, owner) !== 'items' && live.items.some((d) => d.id === it.id)).map((it) => ({ path: base + '/items/' + it.id, data: null }))));
    };
    const rawItem = (it) => itemAt(it, moved[it.f] || place.at); // o item na medida em que a mesa está guardada
    async function persist(ops, now) {
      const { owner } = live.table;
      const patch = settingsAt(Object.assign({}, ...ops.filter((op) => op.t === 'set').map((op) => op.after)), place.at);
      let writes;
      if (isGm()) writes = tableWrites(base, now, owner, ops, place, vault);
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
      if (isGm() && !live.secret) { hear(); return; }
      const scene = join();
      if (ed) { ed.sync(scene); return; }
      const gm = isGm();
      if (gm && stale) convert(scene).catch(K.report);
      ed = K.createEditor(Object.assign({
        kind: 'table', id: code, gm, scene, me: gm ? live.table.owner : live.me, persist,
        refuse: (ops) => ops.filter((op) => op.t === 'floor' && op.after).map((op) => tooFull(op.after, place)).find(Boolean),
        roll: (r, who) => store.set(base + '/rolls/' + B.newId(), { by: ctx.profile().name || 'Alguém', who: who || '', label: r.label, detail: r.detail, total: r.total, flag: r.flag || '', at: Date.now() }),
        // Direto no que está gravado, fora do desfazer: o que várias pessoas mudam ao mesmo tempo, como um inventário
        live: {
          base, store, owner: live.table.owner, at: () => place.at, raw: rawItem, change: (id, fn) => store.change(base + '/items/' + id, fn), part: (id) => store.part(base + '/items/' + id), together: store.together,
          secret: (it) => isSecret(it, live.table.layers),
          note: () => store.part(base + '/rolls/' + B.newId()), // uma linha nova do histórico dos inventários
          older: (last) => store.list(base + '/rolls', { order: ['at', 'desc'], after: [last.at, last.id], limit: RECENT }), // e as que vêm antes de uma delas, com as rolagens no meio
          fog: { // a memória da névoa (mapas-nevoa.js)
            watch: (cb) => store.watchList(base + '/fog', null, cb, K.report), change: (id, fn) => store.change(base + '/fog/' + id, fn),
            batch: (list) => store.batch(list.map(({ id, data }) => ({ path: base + '/fog/' + id, data })))
          },
          points: { list: () => vault.points, save: (points) => store.batch([{ path: vault.path, data: { body: vaultOf(ed.scene(), live.table.owner, place, points), updatedAt: Date.now() } }]) }
        },
        close: stop
      }, where.editor));
      deliver();
      if (where.opened) where.opened(ed, scene, gm);
    };
    function hear() { // o que está no perfil de quem mestra
      if (vault.heard) return;
      vault.heard = true;
      stops.push(store.watch(vault.path, (d) => {
        vault.body = d ? d.body : '';
        const got = JSON.parse(vault.body || NOTHING);
        vault.points = got.points;
        live.secret = { items: unshare(got.items).map((o) => M.fullItem(o)), notes: got.notes, names: got.names || {} };
        sync();
      }, onFail));
    }
    where.message(where.gone ? 'Abrindo o mapa...' : 'Entrando na mesa...', true);
    bank.account().then(({ owner }) => { live.me = owner; sync(); }, onFail);
    stops.push(
      store.watch(base, (d) => { if (!d) { quit(where.gone || (ed ? 'O mestre excluiu esta mesa.' : 'Não existe mesa com o código ' + code + '. Confira com o mestre.')); return; } live.table = d; sync(); }, onFail),
      store.watchList(base + '/floors', null, (list) => { live.floors = list.map(openFloor).sort((a, b) => a.order - b.order); sync(); }, onFail),
      store.watchList(base + '/items', null, (list) => { live.items = list; sync(); }, onFail)
    );
    if (!camp || where.gm) stops.push(store.watchList(base + '/rolls', { order: ['at', 'desc'], limit: RECENT }, (list) => { live.rolls = list; deliver(); }, onFail));
    return { destroy: drop, ed: () => ed };
  }

  Object.assign(K, { settingsOf, playable, newTable, createTable, openTable });
})();
