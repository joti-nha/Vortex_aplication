/* =====================================================================
   VORTEX | mapas-banco.js
   Onde a aba Mapas guarda as coisas, no Firebase do Vortex ou neste aparelho
   (modo local), e os packs iniciais, que vêm no código e não gastam leituras.

   profiles/{código}/mapData/account      { owner, tables: [{ code, name, gm }], packs: [id], sizes: [{ name, cols, rows }],
                                            favs: [id da Busca], recents: [id da Busca, do último usado para trás] }
   profiles/{código}/mapAssets/{id}       token, objeto, conjunto ou construção; de um mapa, só o cartão
   profiles/{código}/mapBodies/{id}       { body } conteúdo do mapa, baixado só quando ele abre
   mapTables/{código da mesa}             ajustes da mesa; dentro dela:
     floors/{id}   piso, parede e móveis de um andar, num documento só
     items/{id}    o que se mexe (token, porta, luz, recipiente, item no chão), desenhos e o que os jogadores puseram
     rolls/{id}    rolagens e, com flag 'bag', o histórico dos inventários (mapas-inventarios.js)
     signals/{id}  o que um mostra aos outros na hora: apontar, régua, vista e traço
   mapPacks/{id} + /assets/{id}           packs; public = aparece para todos. Com postedAt é um mapa publicado: a id é a do mapa
                                            no perfil de quem publicou, e o conteúdo dele fica em assets/map
   mapImages/{id}                         { data } imagem, só criada, nunca trocada. A que não cabe num documento vai em partes, cada uma com
                                            o mesmo começo ("data:image/webp;base64,"), e a referência leva a id de todas: "img:ID.ID"

   owner é um id sorteado por perfil. Mesas e packs são lidos por outras pessoas,
   então o código do perfil nunca vai neles.
   ===================================================================== */
(function () {
  'use strict';

  const clone = (o) => JSON.parse(JSON.stringify(o)); // também tira os undefined, que o Firestore recusa
  const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');

  /* ---------- 1. ARMAZENAMENTO ----------
     Os dois têm os mesmos métodos. Os caminhos são os do Firestore ("a/b/c/d").
     opts da lista: { where: [campo, valor ou lista de valores], has: [campo que é lista, valor], order: [campo, 'desc'],
     after: [valor do campo, id] do último da página anterior, limit }. Com order, só vem quem tem o campo.
     Gravação de batch(): { path, data, merge }. data null apaga o documento; merge troca só os campos dados, e o campo que
     vem undefined some.
     change(path, fn) parte do que está gravado agora: fn(documento ou null) devolve a gravação { data, merge }, ou nada para
     deixar como está. part(path) é um documento dentro de uma troca maior, { read(t), write(t, gravação) }: a de uma ficha
     (db.changeSheet, no app.js) ou a de together(partes, fn), em que fn([o que está em cada uma]) devolve [a gravação de cada uma]
     e ou tudo muda, ou nada. */
  // Várias partes como uma só. No Firestore há uma transação (t); neste aparelho a leitura responde na hora
  const joined = (parts) => ({
    read: (t) => (t ? Promise.all(parts.map((p) => p.read(t))) : parts.map((p) => p.read())),
    write: (t, all) => (t ? parts.forEach((p, i) => p.write(t, all[i])) : Promise.all(parts.map((p, i) => p.write(null, all[i]))))
  });
  function cloudStore(fs) {
    const query = (path, opts) => {
      let q = fs.collection(path);
      if (opts && opts.where) q = q.where(opts.where[0], Array.isArray(opts.where[1]) ? 'in' : '==', opts.where[1]);
      if (opts && opts.has) q = q.where(opts.has[0], 'array-contains', opts.has[1]);
      if (opts && opts.order) q = q.orderBy(opts.order[0], opts.order[1]);
      if (opts && opts.after) q = q.orderBy(window.firebase.firestore.FieldPath.documentId(), opts.order[1]).startAfter(...opts.after); // a id desempata: quem tem o mesmo valor não é pulado
      return opts && opts.limit ? q.limit(opts.limit) : q;
    };
    const toDoc = (s) => Object.assign(s.data(), { id: s.id });
    const put = (to, path, w) => { // to: um lote ou uma transação
      const ref = fs.doc(path);
      if (!w.data) { to.delete(ref); return; }
      const data = clone(w.data);
      if (!w.merge) { to.set(ref, data); return; }
      const fields = Object.keys(w.data);
      fields.forEach((key) => { if (!(key in data)) data[key] = window.firebase.firestore.FieldValue.delete(); });
      to.set(ref, data, { mergeFields: fields });
    };
    const part = (path) => ({
      read: async (t) => { const s = await t.get(fs.doc(path)); return s.exists ? toDoc(s) : null; },
      write: (t, w) => { if (w) put(t, path, w); }
    });
    return {
      parts: 4, // em quantos documentos uma imagem grande pode ir
      shelf: true, // vale a pena guardar no aparelho o que já foi baixado
      get: async (path) => { const s = await fs.doc(path).get(); return s.exists ? toDoc(s) : null; },
      list: async (path, opts) => (await query(path, opts).get()).docs.map(toDoc),
      set: (path, data) => fs.doc(path).set(clone(data)),
      merge: (path, data) => fs.doc(path).set(clone(data), { mergeFields: Object.keys(data) }),
      remove: (path) => fs.doc(path).delete(),
      async batch(writes) {
        for (let i = 0; i < writes.length; i += 400) { // o Firestore aceita até 500 por vez
          const b = fs.batch();
          writes.slice(i, i + 400).forEach((w) => put(b, w.path, w));
          await b.commit();
        }
      },
      part,
      change: (path, fn) => fs.runTransaction(async (t) => { const p = part(path); p.write(t, fn(await p.read(t))); }),
      together: (parts, fn) => fs.runTransaction(async (t) => { const all = joined(parts); all.write(t, fn(await all.read(t))); }),
      watch: (path, cb, fail) => fs.doc(path).onSnapshot((s) => {
        if (!s.exists && s.metadata.fromCache) return; // ainda não chegou do servidor
        cb(s.exists ? toDoc(s) : null);
      }, fail),
      watchList: (path, opts, cb, fail) => query(path, opts).onSnapshot((s) => cb(s.docs.map(toDoc)), fail)
    };
  }

  function localStore() {
    const PRE = 'vortex.maps.v1/';
    const watchers = new Set();
    const read = (path) => { const raw = localStorage.getItem(PRE + path); return raw ? Object.assign(JSON.parse(raw), { id: path.split('/').pop() }) : null; };
    const list = (path, opts) => {
      const o = opts || {};
      let out = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key.indexOf(PRE + path + '/') === 0 && key.indexOf('/', PRE.length + path.length + 1) < 0) out.push(read(key.slice(PRE.length)));
      }
      if (o.where) out = out.filter((d) => [].concat(o.where[1]).includes(d[o.where[0]]));
      if (o.has) out = out.filter((d) => (d[o.has[0]] || []).includes(o.has[1]));
      if (o.order) {
        const [key, way] = [o.order[0], o.order[1] === 'desc' ? -1 : 1];
        const place = (value, id, d) => (d[key] - value || (d.id > id ? 1 : -1)) * way; // positivo: d vem depois
        out = out.filter((d) => d[key] !== undefined && (!o.after || (d.id !== o.after[1] && place(o.after[0], o.after[1], d) > 0))).sort((a, b) => place(b[key], b.id, a));
      }
      return o.limit ? out.slice(0, o.limit) : out;
    };
    const write = (path, data) => {
      if (!data) { localStorage.removeItem(PRE + path); return; }
      try { localStorage.setItem(PRE + path, JSON.stringify(data)); }
      catch (e) { throw Object.assign(new Error('Este aparelho está sem espaço para guardar mais mapas.'), { shown: true }); }
    };
    const notify = (paths) => watchers.forEach((w) => { if (paths.some((p) => p === w.path || p.slice(0, p.lastIndexOf('/')) === w.path)) w.run(); });
    window.addEventListener('storage', (ev) => { if (ev.key && ev.key.indexOf(PRE) === 0) notify([ev.key.slice(PRE.length)]); }); // outras abas
    const watch = (path, run) => { const w = { path, run }; watchers.add(w); setTimeout(() => { if (watchers.has(w)) run(); }); return () => watchers.delete(w); };
    const store = {
      parts: 1,
      shelf: false,
      get: async (path) => read(path),
      list: async (path, opts) => list(path, opts),
      async batch(writes) { writes.forEach((w) => write(w.path, w.data && w.merge ? Object.assign({}, read(w.path), w.data) : w.data)); notify(writes.map((w) => w.path)); },
      part: (path) => ({ read: () => read(path), write: (t, w) => (w ? store.batch([Object.assign({ path }, w)]) : null) }),
      async together(parts, fn) { const all = joined(parts); await all.write(null, fn(all.read())); },
      async change(path, fn) { const w = fn(read(path)); if (w) await store.batch([Object.assign({ path }, w)]); },
      set: (path, data) => store.batch([{ path, data }]),
      merge: (path, data) => store.batch([{ path, data, merge: true }]),
      remove: (path) => store.batch([{ path, data: null }]),
      watch: (path, cb) => watch(path, () => cb(read(path))),
      watchList: (path, opts, cb) => watch(path, () => cb(list(path, opts)))
    };
    return store;
  }

  /* ---------- 2. CONTA, BIBLIOTECA E IMAGENS ---------- */
  /* Um item da biblioteca: { id, kind, name, folder, thumb, body, updatedAt }
     kind: 'token' | 'obj' | 'set' (conjunto de peças) | 'build' (construção) | 'floor' e 'wall' (piso e parede do Editor de
     sprites). body é o conteúdo em JSON: assim o Firestore não cria um índice para cada casa e cada traço.
     De um mapa (kind 'map') fica aqui só o cartão, com size "largura x altura x andares" e body vazio. by é quem fez o mapa,
     se ele veio dos publicados; no banco fica em tags.
     Os mapas salvos antes disso ainda têm o conteúdo no cartão, até alguém salvar de novo. */
  const MAX_BODY = 900000;
  const LIBRARY = ['token', 'obj', 'floor', 'wall', 'set', 'build'];
  const tooBig = () => Object.assign(new Error('Este mapa ficou grande demais para salvar. Divida em dois ou apague alguns desenhos.'), { shown: true });
  // Num conjunto e numa construção, o desenho do Editor de sprites que se repete é gravado uma vez só, e a construção leva junto os pisos e as paredes que ela usa
  function packData({ kind, data }) {
    if (kind !== 'set' && kind !== 'build') return data;
    const { share, matsOf } = window.VORTEX_MAPAS_ARTE.own;
    return Object.assign({}, data, kind === 'set' ? { items: share(data.items) } : { floors: data.floors.map((f) => Object.assign({}, f, { items: share(f.items) })), mats: matsOf(...data.floors.map((f) => f.rows)) });
  }
  function openData({ kind, body }) {
    const data = JSON.parse(body);
    if (kind !== 'set' && kind !== 'build') return data;
    const { unshare, adopt } = window.VORTEX_MAPAS_ARTE.own;
    return Object.assign({}, data, kind === 'set' ? { items: unshare(data.items) } : { floors: data.floors.map((f) => Object.assign({}, f, { rows: adopt(f.rows, data.mats), items: unshare(f.items) })), mats: undefined });
  }
  const packAsset = (a) => {
    const body = JSON.stringify(packData(a));
    if (body.length > MAX_BODY) throw tooBig();
    return { kind: a.kind, name: a.name, folder: a.folder || '', thumb: a.thumb || '', body, updatedAt: Date.now() };
  };
  const openAsset = (d) => ({ id: d.id, kind: d.kind, name: d.name, folder: d.folder || '', thumb: d.thumb || '', size: d.size || '', by: (d.kind === 'map' && d.tags) || '', updatedAt: d.updatedAt || 0, data: d.body ? openData(d) : null });

  /* Um mapa publicado: { id, name, desc, tags, place (tipo de lugar), size, thumb, author, owner, postedAt, updatedAt, uses }.
     Foi outra pessoa que gravou: a imagem só vale se vier dentro do documento, nunca de um endereço de fora. */
  const short = (v, max) => String(v || '').slice(0, max);
  const openPost = (d) => (!d || !d.postedAt ? null : {
    id: d.id, name: short(d.name, 60), desc: short(d.desc, 600), tags: [].concat(d.tags || []).slice(0, 8).map((t) => short(t, 24)), place: short(d.place, 40), size: short(d.size, 20),
    thumb: /^data:image\//.test(d.thumb) ? d.thumb : '', author: short(d.author, 60) || 'Anônimo', owner: d.owner, postedAt: Number(d.postedAt) || 0, updatedAt: Number(d.updatedAt) || 0, uses: Number(d.uses) || 0
  });

  const FAVS = 300; // o mesmo limite das regras do Firebase
  const RECENTS = 60;
  const KEEP = 60000; // por quanto tempo uma lista já lida vale, para a busca não gastar leituras à toa
  const POSTS = 24; // mapas publicados lidos de cada vez
  const FOUND = 60; // e quantos a procura por uma palavra traz
  function createBank(store, code) {
    const home = 'profiles/' + code + '/';
    const accountPath = home + 'mapData/account';
    const images = new Map();
    const lists = new Map(); // listas já lidas: { at, list }
    let account = null;
    let opening = null;
    async function openAccount() {
      const found = await store.get(accountPath);
      if (found) return found;
      const fresh = { owner: newId(), tables: [], packs: [] };
      try { await store.set(accountPath, fresh); return fresh; } catch (e) { // outra aba ou outro aparelho criou no mesmo instante
        const now = await store.get(accountPath);
        if (now) return now;
        throw e;
      }
    }
    async function kept(key, read) {
      const old = lists.get(key);
      if (old && Date.now() - old.at < KEEP) return old.list.slice();
      const list = await read();
      lists.set(key, { at: Date.now(), list });
      return list.slice();
    }

    // Estrelas e usos daqui que ainda não foram gravados
    const waiting = { favs: new Map(), used: [], timer: 0 };
    async function saveMarks() {
      clearTimeout(waiting.timer);
      const favs = new Map(waiting.favs);
      const used = waiting.used.slice();
      if (!favs.size && !used.length) return;
      waiting.favs.clear();
      waiting.used = [];
      try {
        await bank.saveAccount((now) => ({
          favs: Array.from(favs.keys()).filter((id) => favs.get(id)).concat((now.favs || []).filter((id) => !favs.has(id))).slice(0, FAVS),
          recents: used.concat((now.recents || []).filter((id) => !used.includes(id))).slice(0, RECENTS)
        }));
      } catch (e) { // sem internet: tenta de novo com a próxima marca
        favs.forEach((on, id) => { if (!waiting.favs.has(id)) waiting.favs.set(id, on); });
        waiting.used = waiting.used.concat(used.filter((id) => !waiting.used.includes(id)));
        console.warn(e);
      }
    }
    const saveMarksSoon = (ms) => { clearTimeout(waiting.timer); waiting.timer = setTimeout(saveMarks, ms); };
    window.addEventListener('pagehide', saveMarks);

    const bank = {
      store,
      async account() { // dois pedidos ao mesmo tempo esperam a mesma resposta: criar duas vezes daria dois donos
        if (account) return account;
        opening = opening || openAccount();
        try { account = await opening; } finally { opening = null; }
        return account;
      },
      // change(conta) devolve o que muda. Parte do que está gravado agora: outro aparelho pode ter mexido desde que a página abriu
      async saveAccount(change) {
        await bank.account();
        Object.assign(account, await store.get(accountPath));
        const patch = change(account);
        Object.assign(account, patch);
        return store.merge(accountPath, patch);
      },
      // a mesa mais recente fica em cima
      rememberTable: (t) => bank.saveAccount((a) => ({ tables: [t].concat(a.tables.filter((x) => x.code !== t.code)).slice(0, 60) })),
      forgetTable: (tableCode) => bank.saveAccount((a) => ({ tables: a.tables.filter((x) => x.code !== tableCode) })),

      /* Favoritos e usados há pouco, com os ids da Busca ("peca:caixa", "mapa:beco", "meu:ID"). Mudam na hora na tela e
         são gravados pouco depois, juntos. Pedem a conta já lida. */
      isFav: (id) => (waiting.favs.has(id) ? waiting.favs.get(id) : Boolean(account && (account.favs || []).includes(id))),
      marked: (prefix) => Array.from(new Set(Array.from(waiting.favs.keys()).concat((account && account.favs) || []).filter(bank.isFav).concat(bank.recents()))).filter((id) => id.indexOf(prefix) === 0), // favoritos e recentes de um tipo
      toggleFav(id) { const on = !bank.isFav(id); waiting.favs.set(id, on); saveMarksSoon(1500); return on; },
      recents: () => waiting.used.concat(((account && account.recents) || []).filter((id) => !waiting.used.includes(id))),
      use(id) {
        if (bank.recents()[0] === id) return;
        waiting.used = [id].concat(waiting.used.filter((x) => x !== id)).slice(0, RECENTS);
        saveMarksSoon(6000);
      },
      saveMarks,

      assets: (pack) => (seedOf(pack) ? Promise.resolve(seedOf(pack).assets.slice()) : kept('assets/' + (pack || ''), async () => (await store.list(pack ? 'mapPacks/' + pack + '/assets' : home + 'mapAssets', { where: ['kind', LIBRARY] })).map(openAsset).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')))),
      async saveAsset(a, pack) { const id = a.id || newId(); await store.set((pack ? 'mapPacks/' + pack + '/assets/' : home + 'mapAssets/') + id, packAsset(a)); lists.delete('assets/' + (pack || '')); return id; },
      async removeAsset(id, pack) { await store.remove((pack ? 'mapPacks/' + pack + '/assets/' : home + 'mapAssets/') + id); lists.delete('assets/' + (pack || '')); },

      // mapas: a lista lê só os cartões
      maps: () => kept('maps', async () => (await store.list(home + 'mapAssets', { where: ['kind', 'map'] })).map((d) => openAsset(Object.assign(d, { body: '' }))).sort((a, b) => b.updatedAt - a.updatedAt)),
      hasMap: async (id) => Boolean(await store.get(home + 'mapAssets/' + id)),
      async map(id) { // cartão com o conteúdo em data, ou null
        const d = await store.get(home + 'mapAssets/' + id);
        if (!d || d.kind !== 'map') return null;
        if (!d.body) { const more = await store.get(home + 'mapBodies/' + id); if (!more) return null; d.body = more.body; }
        return openAsset(d);
      },
      // card: { id, name, folder, thumb, size, by }; body: o texto do mapa
      async saveMap(card, body) {
        if (body.length > MAX_BODY) throw tooBig();
        const id = card.id || newId();
        await store.batch([
          { path: home + 'mapBodies/' + id, data: { body } },
          { path: home + 'mapAssets/' + id, data: { kind: 'map', name: card.name, folder: card.folder || '', thumb: card.thumb || '', size: card.size, tags: card.by || undefined, body: '', updatedAt: Date.now() } }
        ]);
        lists.delete('maps');
        return id;
      },
      async saveCard(id, patch) { await store.merge(home + 'mapAssets/' + id, patch); lists.delete('maps'); }, // só o cartão: a pasta
      async removeMap(id) { await store.batch([{ path: home + 'mapAssets/' + id, data: null }, { path: home + 'mapBodies/' + id, data: null }]); lists.delete('maps'); },

      async addImage(data) {
        const head = data.slice(0, data.indexOf(',') + 1);
        const [body, size] = [data.slice(head.length), MAX_BODY - head.length];
        const ids = Array.from({ length: Math.max(1, Math.ceil(body.length / size)) }, newId);
        await store.batch(ids.map((id, i) => ({ path: 'mapImages/' + id, data: { data: head + body.slice(i * size, (i + 1) * size) } })));
        const id = ids.join('.');
        images.set(id, data);
        if (store.shelf) shelf.put(id, data);
        return 'img:' + id;
      },
      async imageData(ref) { // "img:ID" vira o conteúdo; endereço comum passa direto
        if (ref.indexOf('img:') !== 0) return ref;
        const id = ref.slice(4);
        const here = images.get(id) || (store.shelf && await shelf.get(id));
        if (here) return here;
        const parts = await Promise.all(id.split('.').map((x) => store.get('mapImages/' + x)));
        if (!parts.every(Boolean)) return '';
        const data = parts.map((d, i) => (i ? d.data.slice(d.data.indexOf(',') + 1) : d.data)).join('');
        if (store.shelf) shelf.put(id, data);
        return data;
      },
      // Guarda no banco uma imagem aberta com openImage. Devolve { ref, w, h: a medida com que ela ficou }
      async keepImage(q) { const { data, w, h } = await keptImage(q, store.parts); return { ref: await bank.addImage(data), w, h }; },

      myPacks: async () => (await published()).filter((p) => !p.postedAt),
      publicPacks: () => kept('packs/public', () => store.list('mapPacks', { where: ['public', true], limit: 100 })),
      pack: async (id) => seedOf(id) || store.get('mapPacks/' + id),
      // os packs que entram na busca: os da pessoa e os que ela escolheu usar
      async usedPacks() {
        const { packs } = await bank.account();
        const own = (await bank.myPacks()).map((p) => Object.assign({ mine: true }, p));
        const more = await kept('packs/used/' + packs.join(), () => Promise.all(packs.filter((id) => !own.some((p) => p.id === id)).map((id) => bank.pack(id))));
        return own.concat(more).filter(Boolean);
      },
      async savePack(id, data) { await store.merge('mapPacks/' + id, Object.assign({ updatedAt: Date.now() }, data)); forgetPacks(); },
      async removePack(id) {
        const list = await store.list('mapPacks/' + id + '/assets');
        await store.batch(list.map((a) => ({ path: 'mapPacks/' + id + '/assets/' + a.id, data: null })).concat({ path: 'mapPacks/' + id, data: null }));
        forgetPacks();
      },
      secrets: (tableCode) => home + 'mapSecrets/' + tableCode, // onde fica o que só quem mestra a mesa pode ver
      async removeTable(tableCode) {
        const base = 'mapTables/' + tableCode;
        const parts = await Promise.all(['floors', 'items', 'rolls', 'signals', 'fog'].map(async (sub) => (await store.list(base + '/' + sub)).map((d) => ({ path: base + '/' + sub + '/' + d.id, data: null }))));
        await store.batch([].concat(...parts, { path: base, data: null }, { path: bank.secrets(tableCode), data: null }));
      },

      // Mapas publicados. A lista vem em páginas, do maior para o menor em by: 'postedAt' ou 'uses'. after é o último da página anterior
      posts: (by, after) => kept('packs/posts/' + by + '/' + (after ? after.id : ''), async () => (await store.list('mapPacks', { order: [by, 'desc'], after: after && [after[by], after.id], limit: POSTS })).map(openPost)),
      postsWith(start) { // os que têm uma palavra começada assim. Quem já leu todos os de "hos" não pergunta de novo por "hospital"
        const whole = (word) => { const old = lists.get('packs/com/' + word); return old && Date.now() - old.at < KEEP && old.list.length < FOUND; };
        const word = Array.from({ length: Math.max(0, start.length - 3) }, (_, i) => start.slice(0, i + 3)).find(whole) || start;
        return kept('packs/com/' + word, async () => (await store.list('mapPacks', { has: ['words', word], limit: FOUND })).map(openPost).filter(Boolean));
      },
      myPosts: async () => (await published()).map(openPost).filter(Boolean),
      post: async (id) => (await kept('packs/post/' + id, async () => [openPost(await store.get('mapPacks/' + id))]))[0],
      async postBody(id) { const d = await store.get('mapPacks/' + id + '/assets/map'); return d && d.body ? JSON.parse(d.body) : null; },
      // card: { name, desc, tags, place, size, thumb, author, words }. Na segunda vez, a data da publicação e as cópias ficam como estão
      async savePost(id, card, body) {
        if (body.length > MAX_BODY) throw tooBig();
        const { owner } = await bank.account();
        const at = Date.now();
        const old = await store.get('mapPacks/' + id);
        await store.batch([
          { path: 'mapPacks/' + id, data: Object.assign({}, card, { owner, public: false, updatedAt: at }, !old && { postedAt: at, uses: 0 }), merge: true },
          { path: 'mapPacks/' + id + '/assets/map', data: { kind: 'map', name: card.name, folder: '', thumb: '', size: card.size, body, updatedAt: at } }
        ]);
        forgetPacks();
      },
      async countUse(id) { await store.change('mapPacks/' + id, (d) => (d ? { data: { uses: (d.uses || 0) + 1 }, merge: true } : null)); lists.delete('packs/post/' + id); },
      async removePost(id) { await store.batch([{ path: 'mapPacks/' + id + '/assets/map', data: null }, { path: 'mapPacks/' + id, data: null }]); forgetPacks(); }
    };
    const published = () => kept('packs/mine', async () => store.list('mapPacks', { where: ['owner', (await bank.account()).owner] })); // packs e mapas que a pessoa pôs no banco
    const forgetPacks = () => Array.from(lists.keys()).forEach((key) => { if (key.indexOf('packs/') === 0) lists.delete(key); });
    return bank;
  }

  /* ---------- 3. IMAGENS ----------
     Um sprite entra como ele é, na resolução em que veio (openImage e keepImage). Um fundo, que só precisa cobrir o mapa, encolhe (shrinkImage). */
  const FAR = 4096; // lado maior de uma imagem guardada: passando disso, há celular que não a desenha
  const VECTOR = 1024; // um SVG não tem resolução: vira uma imagem com este lado
  const TINY = 64; // até este lado, é pixel art
  const LIGHT = 200000; // uma imagem que cabe nisto sem perder nada não perde nada

  // O que já foi baixado fica no aparelho, até SHELF caracteres, e sai o mais velho. Uma imagem nunca muda, então basta baixar uma vez. Sem lugar para guardar, ela vem do banco
  const SHELF = 120e6;
  const quiet = (fn) => async (...args) => { try { return await fn(await window.caches.open('vortex-mapas'), ...args); } catch (e) { return ''; } };
  const shelf = {
    get: quiet(async (box, id) => { const kept = await box.match('/mapImages/' + id, { ignoreSearch: true }); return kept ? kept.text() : ''; }),
    put: quiet(async (box, id, data) => { // o tamanho de cada uma vai no endereço dela
      let left = SHELF - data.length;
      for (const old of (await box.keys()).reverse()) { left -= Number(old.url.split('?')[1]); if (left < 0) await box.delete(old); }
      await box.put('/mapImages/' + id + '?' + data.length, new window.Response(data));
    })
  };

  const drawnAt = (img, w, h) => {
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(w));
    cv.height = Math.max(1, Math.round(h));
    const c = cv.getContext('2d');
    c.imageSmoothingQuality = 'high';
    c.drawImage(img, 0, 0, cv.width, cv.height);
    return cv;
  };
  // Pixel art tem poucas cores e a beirada seca. Numa pintura ou numa foto quase todo pixel tem uma cor só dele, e a beirada some aos poucos
  function looksCrisp(img, w, h) {
    if (Math.max(w, h) <= TINY) return true;
    const [cw, ch] = [Math.min(FAR, w), Math.min(64, h)]; // uma faixa no meio, de um lado ao outro, já diz
    const cv = document.createElement('canvas');
    cv.width = cw;
    cv.height = ch;
    const c = cv.getContext('2d', { willReadFrequently: true });
    c.drawImage(img, Math.round((cw - w) / 2), Math.round((ch - h) / 2), w, h);
    const px = new Uint32Array(c.getImageData(0, 0, cw, ch).data.buffer);
    const inks = new Set();
    let [soft, dry] = [0, 0]; // pixels meio transparentes, e beiradas em que o cheio encosta no vazio
    px.forEach((q, i) => {
      const a = q >>> 24;
      if (a > 9) inks.add(q);
      if (a > 9 && a < 246) soft++;
      if (i % cw && (a > 9) !== (px[i - 1] >>> 24 > 9)) dry++;
    });
    return inks.size <= (dry ? 256 : 64) && soft * 4 <= dry;
  }
  // Abre uma imagem do aparelho: { img, w, h: a medida dela, src: o endereço, para mostrar, crisp: é pixel art, close(): solta o endereço }
  async function openImage(file) {
    const src = URL.createObjectURL(file);
    const close = () => URL.revokeObjectURL(src);
    const img = new Image();
    try {
      await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = () => reject(Object.assign(new Error('Não consegui abrir essa imagem. Use JPG, PNG ou WebP.'), { shown: true })); img.src = src; });
    } catch (e) { close(); throw e; }
    const [w, h] = [img.naturalWidth || 512, img.naturalHeight || 512]; // SVG pode vir sem tamanho
    if (file.type === 'image/svg+xml') { const k = VECTOR / Math.max(w, h); const cv = drawnAt(img, w * k, h * k); return { img: cv, w: cv.width, h: cv.height, src, crisp: false, close }; }
    return { img, w, h, src, crisp: looksCrisp(img, w, h), close };
  }

  // Um canvas em texto, ou '' se o navegador não escreve nesse formato: o Safari não escreve WebP
  const written = (cv, type, quality) => new Promise((resolve) => {
    cv.toBlob((blob) => {
      if (!blob || blob.type !== type) { resolve(''); return; }
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.readAsDataURL(blob);
    }, type, quality);
  });
  const hasHoles = (cv) => drawnAt(cv, 64, 64).getContext('2d').getImageData(0, 0, 64, 64).data.some((v, i) => i % 4 === 3 && v < 250);
  /* O conteúdo de uma imagem aberta, para o banco: { data, w, h }. Ela fica na resolução em que veio, e a pixel art não perde nada. Só encolhe se passa de
     FAR ou se, mesmo em partes, não cabe. Escrever de novo também deixa para trás o que a câmera anota numa foto, como o lugar.
     ways: [formato, qualidade, até quantos caracteres serve], do melhor para o mais leve */
  async function keptImage({ img, w, h, crisp }, parts) {
    const room = (MAX_BODY - 40) * parts; // 40: o começo de cada parte
    const webp = (await written(drawnAt(img, 1, 1), 'image/webp', 0.9)) !== '';
    for (let fit = Math.min(1, FAR / Math.max(w, h)); ; fit *= 0.8) {
      const cv = drawnAt(img, w * fit, h * fit);
      const whole = crisp && fit === 1;
      const paint = webp ? 'image/webp' : hasHoles(cv) ? '' : 'image/jpeg';
      const ways = [
        (whole || cv.width * cv.height <= 512 * 512) && ['image/png', 1, whole ? room : LIGHT],
        paint && [paint, 0.92, MAX_BODY],
        paint && [paint, 0.85, room],
        paint && [paint, 0.7, room],
        !paint && ['image/png', 1, room]
      ].filter(Boolean);
      for (const [type, quality, most] of ways) {
        const data = await written(cv, type, quality);
        if (data && data.length <= most) return { data, w: cv.width, h: cv.height };
      }
    }
  }

  // Encolhe uma imagem do aparelho até caber num documento, em JPEG
  async function shrinkImage(file, maxSide) {
    const { img, w, h, close } = await openImage(file);
    try {
      let side = Math.min(maxSide, Math.max(w, h));
      let quality = 0.85;
      for (;;) {
        const fit = side / Math.max(w, h);
        const data = drawnAt(img, w * fit, h * fit).toDataURL('image/jpeg', quality);
        if (data.length <= MAX_BODY) return data;
        if (quality > 0.6) quality -= 0.12; else side = Math.round(side * 0.8);
      }
    } finally { close(); }
  }

  /* ---------- 4. PACKS INICIAIS ---------- */
  const TEAM = { Aliado: '#2b7896', Inimigo: '#b8433f', NPC: '#b9792a', Criatura: '#7a4cd0' }; // de que lado um token está, e a cor de cada lado
  const CATEGORIES = Object.keys(TEAM);
  const NICHES = ['Fantasia', 'Masmorra', 'Natureza', 'Cidade', 'Sci-fi', 'Horror'];
  // nome, pasta, categoria, tamanho, cor, corpo, precisão, essência, perícias, vida, descrição
  const token = (name, folder, cat, size, color, corpo, precisao, essencia, skills, life, note) => ({
    kind: 'token', name, folder,
    data: { k: 'token', name, cat, size, color, attrs: { corpo, precisao, essencia }, skills: skills.map(([n, val]) => ({ name: n, val })), bars: [{ name: 'Vida', now: life, max: life }], note }
  });
  const obj = (name, folder, emoji, w, h) => ({ kind: 'obj', name, folder, data: { k: 'obj', name, emoji, w: w || 1, h: h || 1 } });
  const part = (emoji, x, y, w, h) => ({ k: 'obj', emoji, x, y, w, h });
  const SEED_PACKS = [
    { id: 'seed-herois', name: 'Heróis do Vórtice', niche: 'Fantasia', color: '#8b5cf6', desc: 'Quatro aventureiros prontos para começar uma campanha.', assets: [
      token('Cavaleira Errante', 'Linha de frente', 'Aliado', 1, '#3b82f6', 3, 1, 0, [['Atletismo', 2], ['Intimidação', 1]], 14, 'Guerreira de armadura pesada que protege os aliados na linha de frente.'),
      token('Arqueiro Élfico', 'À distância', 'Aliado', 1, '#22c55e', 1, 3, 1, [['Pontaria', 2], ['Furtividade', 1]], 10, 'Atirador ágil que prefere manter distância.'),
      token('Mago do Vórtice', 'À distância', 'Aliado', 1, '#8b5cf6', 0, 1, 3, [['Arcanismo', 2], ['Conhecimento', 2]], 8, 'Estudioso das energias do Vórtice; frágil, mas devastador.'),
      token('Clériga da Aurora', 'Suporte', 'Aliado', 1, '#b7860b', 1, 1, 3, [['Cura', 2], ['Persuasão', 1]], 11, 'Curandeira devota que protege o grupo com bênçãos de luz.')
    ] },
    { id: 'seed-bestiario', name: 'Bestiário Inicial', niche: 'Fantasia', color: '#ef4444', desc: 'Inimigos e criaturas para os primeiros combates.', assets: [
      token('Goblin Saqueador', 'Humanoides', 'Inimigo', 1, '#5c8a14', 1, 2, 0, [['Furtividade', 2]], 6, 'Pequeno, covarde e sempre em bando.'),
      token('Ogro da Ponte', 'Humanoides', 'Inimigo', 2, '#a16207', 4, 0, 0, [['Atletismo', 2]], 22, 'Cobra pedágio de quem atravessa a ponte.'),
      token('Esqueleto Guardião', 'Mortos-vivos', 'Inimigo', 1, '#7c8591', 2, 1, 0, [['Lâminas', 1]], 8, 'Morto-vivo que vigia criptas antigas.'),
      token('Dragão de Cinzas', 'Chefes', 'Inimigo', 3, '#ef4444', 4, 2, 3, [['Sopro', 3], ['Voo', 2]], 40, 'Dragão jovem que sopra brasas sufocantes.'),
      token('Lobo das Sombras', 'Feras', 'Criatura', 1, '#374151', 2, 2, 1, [['Rastrear', 2]], 9, 'Caça em matilha e some na escuridão.'),
      token('Aranha Gigante', 'Feras', 'Criatura', 2, '#6b21a8', 2, 2, 0, [['Escalar', 3]], 15, 'Tece teias que prendem quem entra em seu covil.'),
      token('Golem de Pedra', 'Constructos', 'Criatura', 2, '#78716c', 4, 0, 1, [], 30, 'Construto lento e resistente, ativado por runas.')
    ] },
    { id: 'seed-vila', name: 'Taverna da Vila', niche: 'Cidade', color: '#f97316', desc: 'NPCs e mobília para cenas na cidade.', assets: [
      token('Taverneiro Bartolo', 'NPCs', 'NPC', 1, '#c2570c', 2, 0, 0, [['Boatos', 3]], 10, 'Sabe de todos os boatos da região.'),
      token('Mercadora Itinerante', 'NPCs', 'NPC', 1, '#0f8b7f', 0, 1, 1, [['Negociar', 3]], 8, 'Carroça cheia de itens raros (e preços salgados).'),
      obj('Barril', 'Mobília', '🛢️'), obj('Cadeira', 'Mobília', '🪑'), obj('Cama', 'Mobília', '🛏️', 1, 2), obj('Caneca', 'Utensílios', '🍺')
    ] },
    { id: 'seed-floresta', name: 'Floresta Antiga', niche: 'Natureza', color: '#22c55e', desc: 'Árvores, rochas e um acampamento pronto.', assets: [
      obj('Pinheiro', 'Vegetação', '🌲', 2, 2), obj('Carvalho', 'Vegetação', '🌳', 2, 2), obj('Arbusto', 'Vegetação', '🌿'), obj('Cogumelos', 'Vegetação', '🍄'),
      obj('Rocha', 'Terreno', '🪨'), obj('Tronco caído', 'Terreno', '🪵', 2, 1), obj('Fogueira', 'Acampamento', '🔥'),
      { kind: 'set', name: 'Acampamento', folder: 'Acampamento', data: { w: 4, h: 3, items: [part('⛺', 0, -0.5, 2, 2), part('🔥', 0, 1, 1, 1), part('🪵', -1.5, 1, 1, 1), part('🪵', 1.5, 1, 1, 1)] } }
    ] },
    { id: 'seed-masmorra', name: 'Masmorra Básica', niche: 'Masmorra', color: '#a8a29e', desc: 'Portas, baús, armadilhas e uma sala do tesouro.', assets: [
      obj('Porta', 'Passagens', '🚪'), obj('Alçapão', 'Passagens', '🕳️'), obj('Baú', 'Tesouro', '🧰'), obj('Ossada', 'Decoração', '💀'),
      obj('Vela', 'Decoração', '🕯️'), obj('Correntes', 'Decoração', '⛓️'), obj('Estátua', 'Decoração', '🗿', 1, 2),
      { kind: 'set', name: 'Sala do tesouro', folder: 'Tesouro', data: { w: 4, h: 3, items: [{ k: 'rect', x: 0, y: 0, w: 4, h: 3, color: '#78716c', width: 0.12 }, part('🧰', 0, -0.2, 1, 1), part('🕯️', -1.6, -1.1, 0.5, 0.5), part('🕯️', 1.6, -1.1, 0.5, 0.5), part('🚪', 0, 1.2, 0.6, 0.6)] } }
    ] }
  ];
  SEED_PACKS.forEach((p) => { p.seed = true; p.author = 'Vortex'; p.assets.forEach((a, i) => { a.id = p.id + '-' + i; }); });
  const seedOf = (id) => SEED_PACKS.find((p) => p.id === id) || null;

  window.VORTEX_MAPAS_BANCO = { cloudStore, localStore, joined, createBank, openImage, shrinkImage, FAR, newId, clone, POSTS, TEAM, CATEGORIES, NICHES, SEED_PACKS };
})();
