/* =====================================================================
   VORTEX | mapas-rastreio.js
   Os painéis do ícone Inventários. Para quem mestra, Onde está: o que cada token, objeto e canto do mapa guarda, e o que está nas lojas, com
   quem ficou de fora e nos outros mapas da campanha; e Histórico: o que mudou de mãos, quando e por quem. A mesma procura serve aos dois.
   Para quem joga, o inventário do próprio token e o que está ao alcance dele.
   Aqui só se olha: quem guarda e quem troca é o mapas-inventarios.js.
   Índice: 1 Uma linha · 2 Onde está · 3 Histórico · 4 O painel
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const K = window.VORTEX_MAPAS.kit;
  const { ctx, h, icon, iconButton, button, ghost, check, textInput } = K;
  const I = ctx.items;

  const SIDE = 34; // lado do desenho de uma linha, em pixels
  const FRESH = 60000; // só uma mudança com menos que isto, em ms, aparece no canto do mapa
  const REST = 120; // ms entre o mapa mudar e a lista mudar: um arrasto mexe nele muitas vezes
  const KINDS = { shop: 'shop', vault: 'lock', loot: 'box' }; // o ícone de uma loja, de um armazém e de um saque
  const said = ([name, n]) => name + (n > 1 ? ' ×' + n : '');
  const pairs = (items) => items.map((x) => [x.name, x.qty || 1]);
  const byName = (a, b) => a.name.localeCompare(b.name, 'pt-BR');
  const clock = (ms) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  function dayOf(ms) {
    const day = (t) => new Date(t).toLocaleDateString('pt-BR');
    return day(ms) === day(Date.now()) ? 'Hoje' : day(ms) === day(Date.now() - 86400000) ? 'Ontem' : day(ms);
  }

  /* ---------- 1. UMA LINHA ----------
     { key, name, meta: [textos curtos], packs: [[título, [[nome, quantos], ...]], ...], thumb(): o desenho, open(): o que o toque faz, go(): mostra no mapa } */
  const has = (text, q) => K.plain(text).includes(q);
  function marked(text, q) { // o que foi procurado fica em destaque
    const bare = K.plain(text);
    const at = q && bare.length === text.length ? bare.indexOf(q) : -1;
    return at < 0 ? [text] : [text.slice(0, at), h('mark', '', text.slice(at, at + q.length)), text.slice(at + q.length)];
  }
  // A linha com o que a procura achou nela, ou null. Achada pelo nome, ela vem inteira; por um item, só com ele
  function sift(r, q) {
    if (!q || has(r.name, q)) return r;
    const packs = r.packs.map(([title, items]) => [title, items.filter(([name]) => has(name, q))]).filter(([, items]) => items.length);
    return packs.length ? Object.assign({}, r, { packs }) : null;
  }
  function rowNode(r, q) {
    const text = h('span', 'mp-stock__text', h('strong', '', ...marked(r.name, q)), h('small', '', r.meta.filter(Boolean).join(' · ')),
      ...r.packs.filter(([, items]) => items.length).map(([title, items]) => h('span', 'mp-stock__items', title && h('b', '', title + ': '), ...items.flatMap((x, i) => (i ? [', '] : []).concat(marked(said(x), q))))));
    const main = r.open ? button(r.thumb(), 'mp-stock__main', r.open) : h('div', 'mp-stock__main', r.thumb());
    main.append(text);
    return h('li', 'mp-stock__row', main, r.go && iconButton('point', 'Ver ' + r.name + ' no mapa', r.go));
  }
  const block = (title, rows, q) => (rows.length ? [h('h3', 'mp-sub', title), h('ul', 'mp-stock__list', ...rows.map((r) => rowNode(r, q)))] : []);

  /* s: { gm, live: o que vem de mapas-mesa.js, ou nada num mapa do perfil, camp: a campanha, se há uma, links, bags (mapas-recipientes.js), scene(),
          floorName(id): o nome do andar, se há mais de um, choose(id): mostra uma peça no mapa, floating(nó): põe um aviso no canto do mapa } */
  function createTracker(s) {
    const { gm, live, camp, links, bags } = s;
    const { stock } = bags;
    const now = (id) => s.scene().items.find((it) => it.id === id);
    const thumbs = new Map(); // peça: { look, node }, para a lista mudar sem desenhar tudo de novo
    function thumbOf(it) {
      const rec = links.who(it) || {};
      const face = it.k === 'token' && !M.figureOf(it) && !K.brought(it) && rec.face;
      const color = rec.color || it.color;
      const as = M.worn(it);
      const look = JSON.stringify([face, rec.name, it.name, it.a, as.look, as.art, as.dye, face ? '' : as.img, as.bare, as.frames, it.emoji, it.tint, it.state, color]);
      const old = thumbs.get(it.id);
      if (old && old.look === look) return old.node;
      const node = h('span', 'mp-stock__thumb', face ? K.face(face, it.name) : K.itemThumb(Object.assign({}, it, { rot: 0, color }), SIDE));
      thumbs.set(it.id, { look, node });
      return node;
    }
    const iconThumb = (name) => () => h('span', 'mp-stock__thumb', icon(name));
    // O que uma peça guarda, em partes: numa ficha, o que está equipado e a mochila
    function packsOf(it) {
      const items = stock.itemsOf(it) || [];
      const { sheet } = stock.kindOf(it) === 'sheet' ? links.who(it) || {} : {};
      const worn = sheet ? I.worn(sheet).map((q) => q.x) : items.filter((x) => stock.inUse(it, x));
      return [[sheet ? 'Equipado' : 'Assimilado', pairs(worn)], [worn.length ? 'Mochila' : '', pairs(items.filter((x) => !worn.includes(x)))]];
    }
    const openIt = (id) => () => { const it = now(id); if (!it) throw K.fail('Essa peça já não está no mapa.'); bags.open(it); };
    const rowOf = (it) => ({
      key: it.id, name: stock.nameOf(it), thumb: () => thumbOf(it), open: openIt(it.id), go: gm ? () => s.choose(it.id) : null, packs: packsOf(it),
      meta: [gm && s.floorName(it.f), stock.hiddenFor(it) || stock.sumOf(it), it.bag && it.bag.shut && 'trancado', gm && it.hidden && 'oculto']
    });

    /* ---------- 2. ONDE ESTÁ ---------- */
    let others = null; // o que os outros mapas da campanha guardam, desde a última procura: [{ code, name, rows, lines }]
    let reading = false;
    function hereRows() { // o que está neste mapa, por grupo
      const [group, tokens, objects, ground] = [[], [], [], []];
      let bare = 0; // tokens sem nada
      s.scene().items.forEach((it) => {
        const kind = stock.kindOf(it);
        if (kind === 'sheet') group.push(rowOf(it));
        else if (kind === 'loose') ground.push(Object.assign(rowOf(it), { name: stock.itemsOf(it).map((x) => said([x.name, x.qty])).join(', '), packs: [], meta: [s.floorName(it.f), it.hidden && 'oculto'] }));
        else if (kind && it.k === 'token') { if (stock.hiddenFor(it) || stock.itemsOf(it).length) tokens.push(rowOf(it)); else bare++; } else if (kind && it.bag) objects.push(rowOf(it));
      });
      return { groups: [['Grupo', group], ['Criaturas e outros tokens', tokens], ['Objetos', objects], ['No chão', ground]], bare };
    }
    function stallRows() { // lojas, armazéns e saques
      return camp.stocks().map((x) => {
        const piece = s.scene().items.find((it) => camp.opens(it) === x.ref);
        return { key: x.ref, name: x.name, meta: [x.says, !x.items.length && 'vazio'], packs: [['', x.items]], thumb: iconThumb(KINDS[x.ref.split(':')[0]]), open: () => camp.openStall(x.ref, ''), go: piece && (() => s.choose(piece.id)) };
      });
    }
    function awayRows() { // quem é da campanha e não tem token aqui
      const here = new Set(s.scene().items.map(camp.keyOf).concat(camp.stocks().map((x) => x.of))); // de quem caiu, os itens já estão no saque
      return Array.from(camp.people().values()).filter((p) => !here.has(p.id) && (p.char || (p.items || []).length)).map((p) => {
        const worn = p.sheet ? I.worn(p.sheet).map((q) => q.x) : [];
        const items = p.sheet ? I.bag(p.sheet).items : p.items;
        return {
          key: p.id, name: p.name, meta: [p.char ? 'Ficha' : 'Na arena', !worn.length && !items.length && 'vazio'], packs: [['Equipado', pairs(worn)], [worn.length ? 'Mochila' : '', pairs(items)]],
          thumb: () => h('span', 'mp-stock__thumb', K.face(p.img, p.name)), open: p.char ? () => window.open('#/character/' + encodeURIComponent(p.char), '_blank') : null, go: null
        };
      });
    }
    // Os outros mapas são lidos só quando quem mestra pede: cada um é uma leitura de tudo o que há nele. Quem é da campanha já está nas outras listas
    async function readOthers() {
      reading = true;
      draw();
      try {
        others = await Promise.all(camp.otherMaps().map(async ([code, name]) => {
          const base = 'mapTables/' + code;
          const [open, vault, rolls] = await Promise.all([live.store.list(base + '/items', { where: ['k', ['obj', 'token']] }), live.store.get(K.bank.secrets(code)), live.store.list(base + '/rolls', { order: ['at', 'desc'], limit: 60 })]);
          const hidden = vault ? window.VORTEX_MAPAS_ARTE.own.unshare(JSON.parse(vault.body).items) : [];
          const rows = open.concat(hidden).map((o) => M.fullItem(o)).filter((it) => !it.char && !it.foe && (it.item || (it.bag && (it.k === 'obj' || it.bag.items.length)))).map((it) => {
            const items = it.bag ? it.bag.items.map((x) => I.open(x)) : [I.open({ id: it.item }, it.name)];
            const go = () => camp.goTo(code, it.id);
            return { key: code + it.id, name: it.name || 'Objeto', meta: [!items.length && 'vazio', it.hidden && 'oculto'], packs: [['', pairs(items)]], thumb: () => h('span', 'mp-stock__thumb', K.itemThumb(Object.assign({}, it, { rot: 0 }), SIDE)), open: go, go: null };
          });
          return { code, name, rows: rows.sort(byName), lines: rolls.filter((d) => d.flag === 'bag').map((d) => lineOf(d, { code, name })) };
        }));
      } finally {
        reading = false;
        draw();
      }
    }
    function whereView(q) {
      const { groups, bare } = hereRows();
      const all = groups.concat(camp ? [['Na campanha', stallRows()], ['Fora deste mapa', awayRows()]] : [], (others || []).map((m) => ['Mapa ' + m.name, m.rows]));
      const shown = all.map(([title, rows]) => [title, rows.map((r) => sift(r, q)).filter(Boolean).sort(byName)]);
      const more = camp && camp.otherMaps().length > 0;
      const found = shown.some(([, rows]) => rows.length);
      return {
        shows: [shown.map(([title, rows]) => [title, rows.map((r) => [r.key, r.name, r.meta, r.packs, Boolean(r.go)])]), bare, more, reading],
        nodes: () => shown.flatMap(([title, rows]) => block(title, rows, q)).concat(
          !found ? h('p', 'empty', q ? 'Nada com esse nome.' : 'Nada guardado ainda. Toque num token ou num objeto do mapa: o inventário está no menu que aparece em cima dele.') : [],
          !q && bare ? h('p', 'block__hint', ctx.plural(bare, 'token sem nada', 'tokens sem nada') + ' não ' + (bare > 1 ? 'aparecem' : 'aparece') + ' aqui.') : [],
          more ? h('div', 'mp-row', ghost(reading ? 'Procurando...' : others ? 'Procurar de novo nos outros mapas' : 'Procurar nos outros mapas', () => (reading ? null : readOthers()))) : []
        )
      };
    }

    /* ---------- 3. HISTÓRICO ----------
       Uma linha: { id, t: a hora, text, by: quem fez, who: o token que trocou, items: [[nome, quantos]], left: quantos não couberam, spots: as peças, map: outro mapa } */
    const lines = new Map(); // as deste mapa que já chegaram
    let first = true; // a primeira lista é o que já estava lá: não avisa
    let cursor = null; // a última que veio pelo Ver mais antigos
    let older = false; // pode haver mais antigas
    function lineOf(d, map) { // o detalhe foi gravado por outro aparelho: só vale o que tem a forma certa
      let more = {};
      try { more = JSON.parse(d.detail) || {}; } catch (err) { /* a frase já diz o que aconteceu */ }
      const items = (Array.isArray(more.items) ? more.items : []).filter((x) => Array.isArray(x)).map(([name, n]) => [String(name), Number(n) || 1]);
      return { id: d.id, t: Number(d.at) || 0, text: String(d.label || ''), by: String(d.by || ''), who: String(d.who || ''), items, left: Number(more.more) || 0, spots: [more.to, more.from].filter((q) => q && q.id).map((q) => String(q.id)), map };
    }
    function moves(list, some) { // chegaram as últimas linhas. some: há mais antes delas
      const came = list.filter((d) => !lines.has(d.id)).map((d) => lineOf(d, null));
      came.forEach((x) => lines.set(x.id, x));
      if (first) older = some;
      else if (K.bagNews.on()) came.filter((x) => x.t > Date.now() - FRESH && x.by !== 'Mestre').reverse().forEach((x) => s.floating(newsNode(x)));
      first = false;
      refresh();
    }
    async function readOlder() {
      const last = cursor || Array.from(lines.values()).sort((a, b) => a.t - b.t)[0];
      const list = await live.older(last ? { at: last.at || last.t, id: last.id } : { at: Date.now(), id: '' });
      list.filter((d) => d.flag === 'bag').forEach((d) => { if (!lines.has(d.id)) lines.set(d.id, lineOf(d, null)); });
      older = list.length > 0;
      if (older) cursor = list[list.length - 1];
      draw();
    }
    const saysMore = (x) => [x.map && x.map.name, x.by && !x.text.startsWith(x.by) && x.by !== x.who && (x.by === 'Mestre' ? 'feito pelo mestre' : 'feito por ' + x.by)].filter(Boolean).join(' · ');
    const listed = (x) => (x.items.length > 3 ? x.items.map(said).join(', ') + (x.left ? ' e mais ' + x.left : '') : ''); // a frase só disse quantos eram
    function newsNode(x) {
      return h('div', 'mp-roll mp-roll--bag', h('b', 'mp-roll__total', icon('bag')), h('span', 'mp-roll__text', h('strong', '', x.text), h('small', '', listed(x) || saysMore(x))));
    }
    function lineNode(x, q) {
      const spot = x.map ? x.spots[0] : x.spots.find(now);
      const go = spot && (() => (x.map ? camp.goTo(x.map.code, spot) : s.choose(spot)));
      const kids = [h('time', 'mp-stock__time', clock(x.t)), h('span', 'mp-stock__text', h('span', '', ...marked(x.text, q), x.n > 1 && h('b', 'mp-stock__n', ' ×' + x.n)), h('small', '', saysMore(x)), listed(x) && h('span', 'mp-stock__items', ...marked(listed(x), q)))];
      const main = go ? button(kids[0], 'mp-stock__main', go) : h('div', 'mp-stock__main', kids[0]);
      main.append(kids[1]);
      if (go) main.title = 'Ver no mapa';
      return h('li', 'mp-stock__row', main);
    }
    function movesView(q) {
      const stalls = camp ? camp.stocks().flatMap((x) => x.log.map((y, i) => ({ id: x.ref + i, t: Number(y.t) || 0, text: String(y.text || ''), by: '', who: '', items: [], left: 0, spots: [], map: { code: '', name: x.says + ' ' + x.name } }))) : [];
      const all = Array.from(lines.values()).concat(stalls, (others || []).flatMap((m) => m.lines)).sort((a, b) => b.t - a.t).filter((x) => !q || [x.text, x.by].concat(x.items.map((y) => y[0])).some((text) => has(text, q)));
      const days = []; // [[dia, linhas]]
      all.forEach((x) => {
        const day = dayOf(x.t);
        if (!days.length || days[days.length - 1][0] !== day) days.push([day, []]);
        const [, list] = days[days.length - 1];
        const same = list[list.length - 1];
        if (same && same.text === x.text && same.by === x.by && (same.map || {}).name === (x.map || {}).name) same.n++; else list.push(Object.assign({ n: 1 }, x)); // a mesma coisa várias vezes seguidas é uma linha só
      });
      return {
        shows: [days.map(([day, list]) => [day, list.map((x) => [x.id, x.n, x.map ? '' : x.spots.find(now)])]), older, K.bagNews.on()],
        nodes: () => [check('Avisar na tela quando algo mudar de mãos', K.bagNews.on(), (on) => K.bagNews.set(on))].concat(
          days.flatMap(([day, list]) => [h('h3', 'mp-sub', day), h('ul', 'mp-stock__list', ...list.map((x) => lineNode(x, q)))]),
          !days.length ? h('p', 'empty', q ? 'Nada com esse nome no que já apareceu aqui.' : 'Quando um item mudar de mãos, a troca aparece aqui.') : [],
          older ? h('div', 'mp-row', ghost('Ver mais antigos', readOlder)) : []
        )
      };
    }

    /* ---------- 4. O PAINEL ---------- */
    function ownView() { // de quem joga
      const own = s.scene().items.filter((it) => it.k === 'token' && stock.kindOf(it) && stock.owns(it)).sort((a, b) => Boolean(b.char) - Boolean(a.char)).map(rowOf); // o personagem antes dos aliados sem ficha
      const near = bags.within().map((it) => ({ key: it.id, name: stock.nameOf(it), meta: [bags.says(it)], packs: [], thumb: () => thumbOf(it), open: () => { const it2 = now(it.id); if (it2) bags.use(it2); }, go: null }));
      return {
        shows: [own, near].map((rows) => rows.map((r) => [r.key, r.name, r.meta, r.packs])),
        nodes: () => (own.length ? [h('ul', 'mp-stock__list', ...own.map((r) => rowNode(r, '')))] : [h('p', 'empty', 'Ligue um token do mapa à sua ficha, e o inventário dela aparece aqui.')]).concat(
          h('h3', 'mp-sub', 'Ao seu alcance'), near.length ? h('ul', 'mp-stock__list', ...near.map((r) => rowNode(r, ''))) : h('p', 'block__hint', 'Um recipiente, uma loja ou um item no chão aparece aqui quando o seu token chega ao lado.')
        )
      };
    }
    const VIEWS = { where: whereView, moves: movesView, own: ownView };
    let tab = gm ? 'where' : 'own';
    let seen = ''; // o que está na tela, para não trocar botões à toa
    let due = 0;
    const find = textInput('', null, { max: 60, placeholder: 'Procurar item ou dono' });
    find.type = 'search';
    find.setAttribute('aria-label', 'Procurar item ou dono');
    find.addEventListener('input', () => draw());
    const list = h('div', 'mp-stock__body');
    const node = h('div', 'mp-stock', gm ? h('div', 'mp-search__top', find) : '', list);
    function draw() {
      const q = K.plain(find.value.trim());
      const view = VIEWS[tab](q);
      const shows = JSON.stringify([tab, q, view.shows]);
      if (shows === seen) return;
      seen = shows;
      K.refill(list, view.nodes());
    }
    function refresh() { // algo mudou no mapa. Fora da tela, a lista espera ser aberta
      if (due || !node.isConnected) return;
      due = setTimeout(() => { due = 0; if (!node.isConnected) return; if (K.pressed()) K.soon(draw); else draw(); }, REST);
    }
    return {
      open(id) { [tab, seen] = [id, '']; draw(); return node; }, // id: 'where', 'moves' ou 'own'
      moves, refresh, destroy() { clearTimeout(due); }
    };
  }

  Object.assign(K, { createTracker });
})();
