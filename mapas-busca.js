/* =====================================================================
   VORTEX | mapas-busca.js
   A Busca dos Mapas. O motor (relevância, plural, erro de digitação, "Você quis dizer…?"),
   os filtros dos itens e a estrela são os da Oficina, que o app.js entrega em ctx.search.
   Aqui fica o que é só dos mapas: o que dá para procurar, as tags de cada tipo e os
   dois jeitos de mostrar o resultado, o painel e a busca rápida.
   Só é baixado quando alguém abre a aba Mapas (quem pede é o mapas.js).
   Índice: 1 Tipos e filtros · 2 Registros · 3 Resultado · 4 Tags · 5 Painel · 6 Busca rápida
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const B = window.VORTEX_MAPAS_BANCO;
  const ART = window.VORTEX_MAPAS_ARTE;
  const R = window.VORTEX_MAPAS_PRONTOS;
  const K = window.VORTEX_MAPAS.kit;
  const { ctx, h, button, icon, iconButton, run, report } = K;
  const S = ctx.search;
  const OWN = ART.own;

  /* ---------- 1. TIPOS E FILTROS ----------
     name: plural · one: um só · facets: os filtros, [chave, nome, ordem dos valores]. O valor de cada um vem em facts, junto do registro, e
     vira uma tag (seção 4). site: categorias da Oficina que emprestam os filtros delas. */
  const YES = ['Sim', 'Não'];
  const yes = (v) => YES[v ? 0 : 1];
  const CELLS = ['1 casa', '2 casas', '3 ou 4 casas', '5 casas ou mais'];
  const cellsOf = (w, hh) => { const n = Math.ceil(w) * Math.ceil(hh); return CELLS[n <= 1 ? 0 : n === 2 ? 1 : n <= 4 ? 2 : 3]; };
  const SIZES = ['Pequeno', 'Médio', 'Grande', 'Enorme'];
  const sizeOf = (cols, rows) => { const n = cols * rows; return SIZES[n <= 300 ? 0 : n <= 600 ? 1 : n <= 1200 ? 2 : 3]; }; // os mesmos nomes dos cartões de tamanho
  const COVER = ['Nenhuma', 'Parcial', 'Meia', 'Completa'];
  const BLOCKS = ['Passo', 'Visão', 'Luz', 'Tiro'];
  const blocksOf = (b) => ['move', 'sight', 'light', 'shot'].map((k, i) => (b[k] ? BLOCKS[i] : '')).filter(Boolean);
  const barsOf = (b) => ({ passo: yes(b.move), visao: yes(b.sight), sombra: yes(b.light), tiro: yes(b.shot) }); // o mesmo, um filtro para cada
  const REACH = ['Curto', 'Médio', 'Longo'];
  const STATE = ['Em uso', 'Abandonado', 'Em ruínas'];
  const EDITED = ['Hoje', 'Nesta semana', 'Neste mês', 'Há mais tempo'];
  const PLACE = [['ambiente', 'Ambiente'], ['tamanho', 'Tamanho', SIZES], ['andares', 'Andares'], ['cena', 'Tipo de cena'], ['estado', 'Estado', STATE]];
  const FOLDER = ['pasta', 'Pasta'];
  const BARS = [['passo', 'Barra o passo', YES], ['visao', 'Barra a visão', YES], ['sombra', 'Barra a luz', YES], ['tiro', 'Barra o tiro', YES]];
  const TYPES = {
    objeto: { name: 'Objetos', one: 'Objeto', facets: [['ambiente', 'Ambiente'], ['casas', 'Tamanho', CELLS], ['cobertura', 'Cobertura', COVER], BARS[0], BARS[1], ['luz', 'Emite luz', YES], ['itens', 'Guarda itens', YES], FOLDER] },
    luz: { name: 'Luzes', one: 'Luz', facets: [['cor', 'Cor'], ['alcance', 'Alcance', REACH], ['animacao', 'Animação', YES]] },
    porta: { name: 'Portas e escadas', one: 'Passagem', facets: [['lugar', 'Onde fica', ['Na parede', 'No chão']], ['material', 'Material']].concat(BARS, [['tranca', 'Tranca', YES]]) },
    piso: { name: 'Pisos', one: 'Piso', facets: [['material', 'Material'], ['dificil', 'Terreno difícil', YES], ['perigo', 'Perigo'], FOLDER] },
    parede: { name: 'Paredes', one: 'Parede', facets: [['material', 'Material']].concat(BARS, [FOLDER]) },
    token: { name: 'Tokens e criaturas', one: 'Token', facets: [['grupo', 'Grupo'], ['especime', 'Espécime'], ['casas', 'Tamanho', CELLS], FOLDER], site: () => ['npc'] },
    personagem: { name: 'Personagens', one: 'Personagem', facets: [['especime', 'Espécime'], ['origem', 'Origem']] },
    item: { name: 'Itens da Oficina', one: 'Item', facets: [['categoria', 'Categoria']], site: (title) => S.itemKinds().filter((k) => !title || kindName(k) === title) },
    conjunto: { name: 'Conjuntos', one: 'Conjunto', facets: [FOLDER] },
    gerador: { name: 'Geradores', one: 'Gerador', facets: [PLACE[0], PLACE[3]] },
    construcao: { name: 'Construções', one: 'Construção', facets: [PLACE[1], PLACE[2], FOLDER] },
    exemplo: { name: 'Exemplos', one: 'Exemplo', facets: PLACE },
    meu: { name: 'Meus mapas', one: 'Mapa', facets: [FOLDER, PLACE[1], PLACE[2], ['edicao', 'Última edição', EDITED]] },
    publicado: { name: 'Mapas publicados', one: 'Mapa publicado', facets: PLACE.slice(0, 3).concat([['autor', 'Autor']]) },
    mesa: { name: 'Mesas', one: 'Mesa', facets: [['papel', 'Você', ['Mestra', 'Joga']]] },
    pack: { name: 'Packs', one: 'Pack', facets: [['tema', 'Tema'], ['uso', 'Em uso', YES]] },
    comando: { name: 'Comandos', one: 'Comando', facets: [] },
    outro: { name: 'Outros', one: 'Marca', facets: [] }
  };
  const SOURCES = ['Oficial', 'Meus', 'De packs', 'Do banco'];
  const kindName = (kind) => { const e = S.official().find((x) => x.kind === kind); return e ? e.kindTitle : kind; };
  // Os filtros destes tipos juntos. Com mais de três misturados, só a fonte vale para todos. picked: a categoria da Oficina que já foi escolhida
  function filtersOf(kinds, picked) {
    const defs = [];
    const add = (d) => { if (!defs.some((q) => q.key === d.key)) defs.push(d); };
    if (kinds.length < 4) kinds.forEach((k) => TYPES[k].facets.forEach(([key, label, order]) => add({ key, label, order, num: key === 'andares', get: (x) => x.facts[key] })));
    const { site } = (kinds.length === 1 && TYPES[kinds[0]]) || {};
    if (site) S.facets(site(picked)).filter((d) => d.key !== '_src' && d.key !== '_kind').forEach((d) => add(Object.assign({}, d, { site: true, get: (x) => (x.entry ? S.facetValues(d, x.entry) : '') })));
    add({ key: '_src', label: 'Fonte', order: SOURCES, get: (x) => x.src });
    return defs;
  }

  /* ---------- 2. REGISTROS ----------
     Tudo o que aparece na Busca tem a mesma forma: { id, type, name, src, facts, fields } e, conforme o tipo,
     item() (o que vai para o mapa), mat (piso ou parede), door, def, asset, entry, card... Os ids são os que
     ficam nos favoritos e nos recentes do perfil. Em fields, o nome pesa 10, o que descreve pesa 4 e o resto, 1.
     O nome de um item da Oficina pesa um pouco menos: no empate, "caixa" traz primeiro a do cenário. */
  const record = (type, id, name, o) => Object.assign({ type, id, name, src: 'Oficial', facts: {} }, o, {
    fields: [[name, type === 'item' ? 9 : 10], [[TYPES[type].one].concat(o.tags || []).filter(Boolean).join(' '), 4], [o.text || '', 1]]
  });
  function colorName(hex) { // o nome que alguém daria para a cor de uma luz
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const [hi, lo] = [Math.max(r, g, b), Math.min(r, g, b)];
    if (hi - lo < 0.14) return 'Branca';
    const turn = hi === r ? (g - b) / (hi - lo) : hi === g ? 2 + (b - r) / (hi - lo) : 4 + (r - g) / (hi - lo);
    const deg = (turn * 60 + 360) % 360;
    return deg < 14 || deg >= 345 ? 'Vermelha' : deg < 50 ? 'Quente' : deg < 70 ? 'Amarela' : deg < 165 ? 'Verde' : deg < 215 ? 'Azul-clara' : deg < 250 ? 'Azul' : deg < 295 ? 'Roxa' : 'Rosa';
  }
  function objectFacts(it) { // o que uma peça do acervo faz; objeto com imagem ou emoji só tem o tamanho
    const d = M.defOf(it);
    const facts = { casas: cellsOf(it.w, it.h) };
    return d ? Object.assign(facts, { ambiente: d.own ? d.grp : groupName(d.grp), cobertura: COVER[d.cover], visao: yes(d.tall), passo: yes(d.block), luz: yes(d.light), itens: yes(d.holds) }) : facts;
  }
  const groupName = (id) => (ART.GROUPS.find((g) => g.id === id) || {}).name || '';
  const floorFacts = (f) => ({ material: f.kind, dificil: yes(f.hard), perigo: f.harm || 'Nenhum' });
  const wallFacts = (w) => Object.assign({ material: w.kind, barra: blocksOf(w.block) }, barsOf(w.block));

  let pieces = null;
  function acervo() { // pisos, paredes, portas, objetos, luzes e tokens que vêm no código: não gastam leitura
    if (pieces) return pieces;
    pieces = [];
    ART.GROUPS.forEach((g) => Object.values(ART.PIECES).filter((d) => d.grp === g.id).forEach((d) => {
      const item = () => M.pieceItem(d.id, false, d.n ? { seed: 0 } : {});
      if (g.id !== 'luzes') { pieces.push(record('objeto', 'peca:' + d.id, d.name, { item, tags: [g.name, d.words], facts: objectFacts(item()) })); return; }
      const colors = d.light.c ? [d.light.c] : d.tints;
      pieces.push(record('luz', 'peca:' + d.id, d.name, { item, tags: ['iluminação', d.words], facts: { cor: Array.from(new Set(colors.map(colorName))), alcance: REACH[d.light.r < 4.5 ? 0 : d.light.r < 6 ? 1 : 2], animacao: yes(d.anim) } }));
    }));
    Object.values(ART.FIGURES).forEach((f) => {
      const entry = f.entry && S.official().find((e) => e.id === f.entry); // criatura oficial: já vem com atributos, perícias e barras
      const look = { look: f.id, dye: {}, rot: 0, size: f.w };
      pieces.push(record('token', 'token:' + f.id, f.name, {
        entry, figure: f.id, secret: f.secret, tags: [f.grp, f.species, f.words], facts: { grupo: f.grp, especime: f.species, casas: cellsOf(f.w, f.h) },
        item: () => (entry ? creatureItem(entry) : Object.assign({ k: 'token', name: f.name, cat: f.cat, color: B.TEAM[f.cat], bars: [{ name: 'Vida', now: 10, max: 10 }] }, look))
      }));
    });
    Object.values(ART.DOORS).forEach((d) => pieces.push(record('porta', 'porta:' + d.id, d.name, {
      door: d.id, item: () => M.pieceItem(d.id, true), tags: [d.wall ? 'porta' : 'subir descer andar', d.kind],
      facts: Object.assign({ lugar: d.wall ? 'Na parede' : 'No chão', material: d.kind, tranca: d.wall ? yes(d.states && d.states.locked) : '' }, d.block && barsOf(d.block))
    })));
    Object.entries(ART.FLOORS).forEach(([ch, f]) => pieces.push(record('piso', 'piso:' + f.id, f.name, { mat: ch, tags: ['chão', f.kind, f.hard && 'terreno difícil', f.harm && 'perigo'], facts: floorFacts(f) })));
    Object.entries(ART.WALLS).forEach(([ch, w]) => pieces.push(record('parede', 'parede:' + w.id, w.name, { mat: ch, tags: ['muro', w.kind], facts: wallFacts(w) })));
    return pieces;
  }

  // Token, objeto, piso, parede, conjunto ou construção guardados na biblioteca ou num pack
  const ASSET = { token: 'token', obj: 'objeto', floor: 'piso', wall: 'parede', set: 'conjunto', build: 'construcao' };
  function ofAsset(found, pack) {
    const a = pack && !pack.mine && !pack.seed ? OWN.assetFrom(found, 'pack/' + pack.id) : found; // o desenho de outra pessoa continua anotado como dela
    const d = a.data;
    const mat = a.kind === 'floor' || a.kind === 'wall' ? OWN.letterOfAsset(a) : undefined;
    const [floor] = a.kind === 'build' ? d.floors : [];
    const facts = Object.assign({ pasta: a.folder }, a.kind === 'obj' ? objectFacts(d) : a.kind === 'token' ? { grupo: d.cat, casas: cellsOf(d.size, d.size) } : a.kind === 'floor' ? floorFacts(ART.FLOORS[mat]) : a.kind === 'wall' ? wallFacts(ART.WALLS[mat]) : floor ? { tamanho: sizeOf(floor.rows[0].length, floor.rows.length), andares: ctx.plural(d.floors.length, 'andar', 'andares') } : {});
    return record(ASSET[a.kind], pack ? 'pack:' + pack.id + '/' + a.id : 'meu:' + a.id, a.name, {
      src: pack ? 'De packs' : 'Meus', asset: a, mat, pack, facts, tags: [a.folder, d.cat, d.art && 'desenho', pack && pack.name], text: d.note || ''
    });
  }
  // A biblioteca e os packs em uso. Os packs iniciais, de fantasia, só entram se a pessoa escolheu usar
  async function library() {
    const packs = await K.bank.usedPacks();
    const [mine, ...rest] = await Promise.all([K.bank.assets()].concat(packs.map((p) => K.bank.assets(p.id))));
    return mine.map((a) => ofAsset(a)).concat(rest.flatMap((list, i) => list.map((a) => ofAsset(a, packs[i]))));
  }

  // Geradores e exemplos. O texto dos exemplos leva o que há dentro: procurar "tanque" acha os lugares com tanque
  const scenes = new Map();
  function sceneOf(def) { // montado uma vez só
    if (!scenes.has(def)) { const got = R.compose(def, {}); scenes.set(def, { got, scene: K.sceneFrom(def.name, got) }); }
    return scenes.get(def);
  }
  function ofPlace(def) {
    const type = def.make ? 'gerador' : 'exemplo';
    const made = def.make ? null : sceneOf(def);
    const first = made && made.got.floors[0].rows;
    const size = made ? { tamanho: sizeOf(first[0].length, first.length), andares: ctx.plural(made.got.floors.length, 'andar', 'andares') } : {};
    const uses = (def.use || '').split(/,\s*/).filter(Boolean).map((t) => t[0].toUpperCase() + t.slice(1));
    return record(type, type + ':' + def.id, def.name, {
      def, tags: [def.env, def.tag, def.use, def.make && 'pronto', def.words], facts: Object.assign({ ambiente: def.tag || def.env, cena: uses, estado: def.state === undefined && !def.make ? STATE[0] : def.state }, size),
      text: [def.about, (def.kinds || []).map((k) => k.name).join(' '), (def.foes || []).join(' '), made ? K.contents(made.scene).map((x) => x[0]).join(' ') : '', made ? made.got.floors.flatMap((f) => f.names.map((n) => n.name)).join(' ') : ''].join(' ')
    });
  }
  const places = {};
  const generators = () => { places.made = places.made || R.GENERATORS.map(ofPlace); return places.made; };
  const examples = () => { places.fixed = places.fixed || R.EXAMPLES.map(ofPlace); return places.fixed; };

  const DAY = 86400000;
  const editedAt = (ms) => { const start = new Date().setHours(0, 0, 0, 0); return EDITED[ms >= start ? 0 : ms >= start - 6 * DAY ? 1 : ms >= start - 29 * DAY ? 2 : 3]; };
  function measured(size) { // os filtros de tamanho de um cartão: "40x30x2"
    const [cols, rows, floors] = size.split('x').map(Number);
    return { tamanho: floors ? sizeOf(cols, rows) : '', andares: floors ? ctx.plural(floors, 'andar', 'andares') : '' };
  }
  const myMaps = async () => (await K.bank.maps()).map((a) => record('meu', 'mapa-meu:' + a.id, a.name, { src: 'Meus', card: a, tags: [a.folder, a.by], facts: Object.assign({ pasta: a.folder, edicao: editedAt(a.updatedAt) }, measured(a.size)) }));
  // Os mapas que as pessoas publicaram. A lista do banco vem em páginas; o que a pessoa escreve procura nele todo
  const ofPosts = async (list) => { const { owner } = await K.bank.account(); return list.filter(Boolean).map((p) => record('publicado', 'publicado:' + p.id, p.name, { src: p.owner === owner ? 'Meus' : 'Do banco', post: p, tags: [p.place, p.author].concat(p.tags), text: p.desc, facts: Object.assign({ ambiente: p.place, autor: p.author }, measured(p.size)) })); };
  const PREFIX = 'publicado:';
  const markedPosts = async () => ofPosts(await Promise.all(K.bank.marked(PREFIX).map((id) => K.bank.post(id.slice(PREFIX.length)))));
  // O Firestore só acha a palavra igual, então cada mapa guarda os começos das dele, de 3 a 12 letras. Sem nenhum, vale quem começa parecido: "casino" acha o Cassino
  const startsOf = (text) => Array.from(new Set(S.words(text).flatMap((w) => (w.length < 3 ? [w] : Array.from({ length: Math.min(w.length, 12) - 2 }, (_, i) => w.slice(0, i + 3))))));
  async function askPosts(q) {
    const [word] = S.words(q).sort((a, b) => b.length - a.length);
    if (!word || word.length < 3) return [];
    const got = await K.bank.postsWith(word.slice(0, 12));
    return ofPosts(got.length || word.length < 5 ? got : await K.bank.postsWith(word.slice(0, 3)));
  }
  const tables = async () => (await K.bank.account()).tables.map((t) => record('mesa', 'mesa:' + t.code, t.name, { src: 'Meus', table: t, tags: [t.code], facts: { papel: t.gm ? 'Mestra' : 'Joga' } }));
  // Todos os packs: os da pessoa, os iniciais e os publicados. initial marca os que ficam fora da busca padrão
  async function packs() {
    const [own, shared, account] = await Promise.all([K.bank.myPacks(), K.bank.publicPacks(), K.bank.account()]);
    const one = (p, src) => record('pack', 'pack:' + p.id, p.name, { src, pack: p, initial: p.seed, used: account.packs.includes(p.id), tags: [p.niche, p.author], text: p.desc || '', facts: { tema: p.niche, uso: yes(src === 'Meus' || account.packs.includes(p.id)) } });
    return own.map((p) => one(p, 'Meus')).concat(B.SEED_PACKS.map((p) => one(p, 'Oficial')), shared.filter((p) => p.owner !== account.owner).map((p) => one(p, 'Do banco')));
  }

  // Boneco para um espécime: o primeiro dos dois visuais dele. Sem desenho para o espécime, uma pessoa qualquer
  const lookOf = (species) => (Object.values(ART.FIGURES).find((f) => f.species && f.species === species) || ART.FIGURES['humano-jaqueta']).id;
  function sheetItem(c) { // o token de uma ficha, com a aparência que ela diz
    const cat = c.type === 'criatura' ? 'Criatura' : 'Aliado';
    return Object.assign({ k: 'token', name: c.name, cat, size: 1, color: B.TEAM[cat], char: c.id, species: c.species, rot: 0 }, K.lookFor(K.drawnFrom(c)));
  }
  const ofSheet = (c) => record('personagem', 'personagem:' + c.id, c.name, { src: 'Meus', char: c, tags: [c.species, c.origin], facts: { especime: c.species, origem: c.origin }, item: () => sheetItem(c) });
  const characters = async () => (await ctx.loadChars(ctx.profile().chars)).map(ofSheet);

  // Criatura do bestiário: entra no mapa com atributos, perícias e barras
  const SKILLS = { luta: 'Luta', mira: 'Mira', operacoes: 'Operações', resistencia: 'Resistência', reflexos: 'Reflexos', fortitude: 'Fortitude', sentidos: 'Sentidos', iniciativa: 'Iniciativa', atletismo: 'Atletismo', tecnologia: 'Tecnologia', manha: 'Manha', pilotagem: 'Pilotagem', intelecto: 'Intelecto', oficio: 'Ofício', vontade: 'Vontade', intimidacao: 'Intimidação', furtividade: 'Furtividade', persuasao: 'Persuasão' };
  function creatureItem(e) {
    const v = e.values || {};
    const n = (key) => Math.round(Number(String(v[key] || 0).replace(',', '.'))) || 0;
    const picture = e.image || e.thumb;
    const species = speciesOf(e);
    const own = Object.values(ART.FIGURES).find((f) => f.entry === e.id); // a criatura oficial tem um boneco só dela
    return {
      k: 'token', name: e.name, cat: 'Inimigo', size: own ? own.w : 1, color: B.TEAM.Inimigo, img: picture ? (e.fromChar ? 'char:' + e.fromChar : 'item:' + e.id) : '', creature: e.fromChar ? 'c:' + e.fromChar : e.id, species, look: picture ? '' : own ? own.id : species && lookOf(species), dye: {}, rot: 0,
      attrs: { corpo: n('corpo'), precisao: n('precisao'), essencia: n('essencia') },
      skills: Object.keys(SKILLS).filter((key) => n(key) > 0).map((key) => ({ name: SKILLS[key], val: n(key) })),
      bars: [['pv', 'Vida'], ['escudo', 'Escudo'], ['blindagem', 'Blindagem']].filter(([key]) => n(key) > 0).map(([key, name]) => ({ name, now: n(key), max: n(key) })),
      note: [v.descricao, S.meta(e)].filter(Boolean).join('\n').slice(0, 1000)
    };
  }
  const speciesOf = (e) => { const f = (e.values || {}).ficha; return (f && f.specimen && f.specimen.name) || ''; };
  // O NPC feito de uma ficha (fromChar) só existe na campanha: a id dele é 'c:' com a da ficha
  const ofCreature = (e) => record('token', 'criatura:' + (e.fromChar ? 'c:' + e.fromChar : e.id), e.name, {
    src: e.mine ? 'Meus' : 'Do banco', entry: e, item: () => creatureItem(e), tags: ['criatura', speciesOf(e), e.values.categoria], text: e.values.descricao || '', facts: { grupo: 'Criaturas', especime: speciesOf(e), casas: CELLS[0] }
  });
  const creatures = async () => (await S.items(['npc'], '')).filter((e) => !e.oficial).map(ofCreature);

  // Item da Oficina caído no chão. A figura é buscada pela id, então o mapa não carrega a imagem
  const ofItem = (e) => record('item', 'item:' + e.id, e.name, {
    src: e.oficial ? 'Oficial' : e.mine ? 'Meus' : 'Do banco', entry: e, tags: [e.kindTitle, e.typeTitle, e.values.raridade, e.values.fabricante], text: S.fields(e)[2][0], facts: { categoria: e.kindTitle },
    item: () => ({ k: 'obj', name: e.name, img: 'item:' + e.id, item: e.id, w: 1, h: 1, rot: 0 })
  });
  function officialItems() { // na ordem das categorias da Oficina, com as armas primeiro
    const at = new Map(S.itemKinds().map((kind, i) => [kind, i]));
    return S.official().filter((e) => at.has(e.kind)).sort((a, b) => at.get(a.kind) - at.get(b.kind)).map(ofItem);
  }
  const bankItems = async () => (await S.items(S.itemKinds(), '')).filter((e) => !e.oficial).map(ofItem);

  /* ---------- 3. RESULTADO ---------- */
  function thumbOf(x, room) {
    if (x.asset) return K.assetThumb(x.asset, room);
    if (x.card) return K.assetThumb(x.card);
    if (x.post) return K.assetThumb({ kind: 'map', thumb: x.post.thumb });
    if (x.mat) return K.materialThumb(x.mat, room);
    const figure = (x.char || x.type === 'token') && x.item();
    if (figure && M.figureOf(figure)) return K.figureThumb(figure, room);
    if (figure && K.brought(figure)) return K.assetThumb({ kind: 'token', data: figure }, room);
    const src = x.entry ? S.art(x.entry) : x.char ? x.char.thumb || x.char.image : '';
    if (src) { const img = h('img', 'mp-thumb' + (x.char ? ' mp-thumb--round' : ' mp-thumb--px')); img.src = src; img.alt = ''; img.draggable = false; return img; }
    const it = x.item && !x.entry ? x.item() : null;
    if (it && M.defOf(it)) return K.pieceThumb(it, room);
    if (it && (it.k === 'token' || it.k === 'obj')) return K.assetThumb({ kind: it.k, data: it });
    if (x.def && !x.def.make) return K.miniature(() => sceneOf(x.def).scene, 'mp-thumb mp-thumb--map');
    const letter = x.type === 'item' && h('span', 'mp-letter', x.name.charAt(0).toUpperCase());
    const shape = it && { entry: 'down', light: 'light', line: 'pen', wall: 'wall', rect: 'rect', circle: 'circle' }[it.k];
    return h('span', 'mp-thumb', letter || icon(x.icon || shape || { gerador: 'build', construcao: 'build', exemplo: 'map', meu: 'map', mesa: 'people', pack: 'pieces', comando: 'bolt', token: 'people', personagem: 'people' }[x.type] || 'pieces'));
  }
  // O que um objeto faz no jogo, pelos dados dele: ["meia cobertura", "guarda itens"]
  const effects = (f) => [f.cobertura && f.cobertura !== COVER[0] && (f.cobertura === 'Meia' ? 'meia cobertura' : 'cobertura ' + f.cobertura.toLowerCase()), f.passo === 'Sim' && 'barra o passo', f.visao === 'Sim' && 'barra a visão', f.luz === 'Sim' && 'emite luz', f.itens === 'Sim' && 'guarda itens'].filter(Boolean);
  const effectsOf = (it) => effects(objectFacts(it)); // de uma peça que já está no mapa
  function tells(it) {
    const d = M.defOf(it);
    if (it.k === 'door') return d.block ? 'Fechada, barra ' + blocksOf(d.block).join(', ').toLowerCase().replace(/, ([^,]*)$/, ' e $1') + '.' : '';
    const text = effectsOf(it).join(', ');
    return text ? text[0].toUpperCase() + text.slice(1) + '.' : 'Não dá cobertura nem barra o passo.';
  }
  function groundOf(ch) { // o que o piso faz: ["terreno difícil", "perigo: fogo"]
    const f = ART.FLOORS[ch];
    return f ? [f.hard && 'terreno difícil', f.harm && 'perigo: ' + f.harm.toLowerCase()].filter(Boolean) : [];
  }
  // Os nomes do livro que aparecem num texto viram botões: o toque abre a regra no Compêndio
  const RULE = /((?:meia cobertura|cobertura parcial|cobertura completa|terreno difícil)[,.]?)/i;
  const ruled = (text) => text.split(RULE).filter(Boolean).map((t) => {
    if (!RULE.test(t)) return t;
    const name = t.replace(/[,.]$/, '');
    const b = button(name, 'mp-rule', () => { ctx.openTerm(name); });
    return name === t ? b : h('span', 'mp-ruled', b, t.slice(name.length)); // a vírgula não cai sozinha na linha de baixo
  });
  const ruleIn = (list) => list.find((t) => RULE.test(t));
  // Uma linha que resume o registro
  function says(x) {
    const f = x.facts;
    const list = (v) => [].concat(v || []).join(', ').toLowerCase();
    const folder = f.pasta && f.pasta !== f.material && f.pasta; // a pasta Desenhos já diz tudo
    if (x.says !== undefined) return x.says;
    if (x.type === 'objeto') return [f.casas].concat(effects(f), f.pasta || []).join(' · ');
    if (x.type === 'luz') return 'Luz ' + list(f.cor) + ' · alcance ' + f.alcance.toLowerCase();
    if (x.type === 'piso') return [f.material, f.dificil === 'Sim' && 'terreno difícil', f.perigo !== 'Nenhum' && 'perigo: ' + f.perigo.toLowerCase(), folder].filter(Boolean).join(' · ');
    if (x.type === 'parede') return [f.material, f.barra.length ? 'barra ' + list(f.barra) : 'não barra nada', folder].filter(Boolean).join(' · ');
    if (x.type === 'porta') return [f.lugar, f.material, f.tranca === 'Sim' && 'tem tranca'].filter(Boolean).join(' · ');
    if (x.type === 'item' || (x.entry && x.type === 'token')) return S.meta(x.entry);
    if (x.type === 'exemplo' || x.type === 'gerador' || x.type === 'construcao') return [f.ambiente, f.tamanho, f.andares, list(f.cena)].filter(Boolean).join(' · ');
    if (x.type === 'publicado') return [f.ambiente, f.tamanho, f.andares, 'por ' + f.autor].filter(Boolean).join(' · ');
    return [f.grupo, f.especime, f.origem, f.papel && (f.papel === 'Mestra' ? 'Você mestra' : 'Você joga'), f.tema, x.card && K.sizeOfCard(x.card.size), f.pasta, x.pack && x.type !== 'pack' && x.pack.name].filter(Boolean).join(' · ');
  }
  const favs = { has: (id) => K.bank.isFav(id), toggle: (id) => K.bank.toggleFav(id) };
  const starOf = (x, onToggle) => S.starButton(x, onToggle, favs);
  const visible = (x, q) => !x.secret || S.secretOk({ secreto: true }, q);
  /* Procura e põe na ordem. As tags de cada um também contam, abaixo do nome e do que o descreve, e sem perdoar erro de digitação: "mesa" não é
     "meia cobertura". Sem nenhum resultado, saem as palavrinhas ("mesa de laboratório") e, depois, vale a palavra mais parecida: "servidro"
     mostra o que tem "servidor" (instead) */
  function match(list, q, texts) {
    const all = (x) => x.fields.concat([[tagText(x), 3]]);
    let got = S.rank(list, q, all);
    const main = S.words(q).filter((w) => !LITTLE.has(w)).join(' ');
    if (!got.length && main) got = S.rank(list, main, all);
    if (got.length && got.length < 4) { // achou pouco: o erro de digitação passa a valer também para o que há dentro de cada um
      const sure = new Set(got);
      got = got.concat(S.rank(list, q, (x) => all(x).map(([text, weight]) => [text, weight === 3 ? 3 : Math.max(weight, 4)])).filter((x) => !sure.has(x)));
    }
    const instead = got.length ? '' : S.suggest(q, list.map((x) => (texts ? texts(x) : x.fields.map((f) => f[0]).join(' ')) + ' ' + tagsIn(x).join(' '))) || '';
    const better = instead ? S.rank(list, instead, all) : got;
    return { list: better, instead: better.length ? instead : '' };
  }

  /* ---------- 4. TAGS ----------
     Tudo o que filtra a Busca é uma tag: o tipo de um resultado e o que os facts dele dizem. As escolhidas ficam coladas na barra, antes do
     texto. Quem escreve também chega nelas: "mesa laboratorio" usa a tag como mais uma palavra, o fim do texto que parece uma tag vira
     sugestão embaixo da barra, e #laboratorio já filtra sem escolher nada.
     Uma tag é { key, value, name, group, n, has }: a chave do filtro, o valor, como ela aparece, em que grupo, quantos registros têm e o teste
     de um. Duas do mesmo filtro somam (Laboratório ou Clínica); de filtros diferentes, valem as duas (Laboratório que guarda itens). */
  const KIND = 'tipo';
  const [GAME, LIGHT] = ['No jogo', 'Luz'];
  const UNDER = { cobertura: GAME, visao: GAME, passo: GAME, sombra: GAME, tiro: GAME, luz: GAME, itens: GAME, dificil: GAME, perigo: GAME, tranca: GAME, cor: LIGHT, alcance: LIGHT, animacao: LIGHT }; // o grupo de um filtro, quando não é o nome dele
  const SAID = { // o valor de um filtro escrito como tag. Valor que não está na lista da chave não vira tag; chave que não está aqui mostra o valor
    cobertura: { Parcial: 'Cobertura parcial', Meia: 'Meia cobertura', Completa: 'Cobertura completa' }, animacao: { Sim: 'Luz animada' }, tranca: { Sim: 'Tem tranca' }, uso: { Sim: 'Em uso' },
    papel: { Mestra: 'Você mestra', Joga: 'Você joga' }, cor: (v) => 'Luz ' + v.toLowerCase(), alcance: (v) => 'Alcance ' + v.toLowerCase(), perigo: (v) => (v === 'Nenhum' ? '' : 'Perigo: ' + v.toLowerCase())
  };
  const PLAIN = ['_type', '_up', 'raridade', 'fabricante', 'tipo', 'categoria']; // da Oficina: o valor já diz o que é. Nos outros, o nome do filtro vai junto
  const SHIELD = 'proteção abrigo esconder barricada';
  const ALSO = { // outras palavras que levam à mesma tag
    'Cobertura parcial': SHIELD, 'Meia cobertura': SHIELD, 'Cobertura completa': SHIELD, 'Barra a visão': 'tapa bloqueia alto', 'Barra o passo': 'bloqueia obstáculo sólido', 'Barra a luz': 'bloqueia sombra', 'Barra o tiro': 'bloqueia',
    'Emite luz': 'iluminação lâmpada aceso claro', 'Guarda itens': 'recipiente inventário loot baú', 'Terreno difícil': 'lento', 'Tem tranca': 'chave fechadura', 'Luz animada': 'pisca mexe',
    '1 casa': 'pequeno pequena', '2 casas': 'médio média', '3 ou 4 casas': 'grande', '5 casas ou mais': 'enorme gigante grande',
    'Cobertura e veículos': 'carro caminhão barreira', Laboratório: 'ciência pesquisa', Clínica: 'hospital médico enfermaria', Escritório: 'empresa corporação reunião', Tecnologia: 'computador eletrônico', Rua: 'cidade calçada praça urbano',
    'Bar e moradia': 'casa quarto cozinha apartamento móvel', 'Indústria e sucata': 'fábrica depósito lixo', 'Natureza e abismo': 'planta floresta caverna', 'Ruínas e templos': 'antigo altar', 'Saque e marcas': 'loot tesouro sangue mancha',
    Meus: 'minhas próprios', 'De packs': 'pacotes', 'Do banco': 'comunidade pessoas', Oficial: 'vortex site'
  };
  const LITTLE = new Set('a o e as os de do da dos das em no na com que para pra por um uma'.split(' ')); // palavrinhas que não acham nada sozinhas
  const valuesOf = (d, x) => [].concat(d.get(x) || []).map((v) => String(v).trim()).filter(Boolean);
  function tagName(d, value) { // '' não vira tag: "Barra a visão: não" não ajuda a achar nada
    if (d.key === KIND) return TYPES[value].name;
    const said = SAID[d.key];
    if (said) return typeof said === 'function' ? said(value) : said[value] || '';
    if (YES.includes(value)) return value === YES[0] ? d.label : '';
    return d.site && !PLAIN.includes(d.key) ? d.label + ': ' + value : value;
  }
  const sameTag = (a, b) => a.key === b.key && a.value === b.value;
  const passes = (x, on, skip) => on.every((t) => t.key === skip || on.some((q) => q.key === t.key && q.has(x))); // skip: sem contar as deste filtro
  // As tags de um filtro que ainda afinam uma lista: as que só uma parte dos registros tem e as que já estão na barra (on)
  function tagsOf(d, list, on) {
    const rest = list.filter((x) => passes(x, on, d.key));
    const counts = new Map(on.filter((t) => t.key === d.key).map((t) => [t.value, 0]));
    rest.forEach((x) => valuesOf(d, x).forEach((v) => counts.set(v, (counts.get(v) || 0) + 1)));
    const place = (v) => { const i = (d.order || []).indexOf(v); return i < 0 ? 999 : i; };
    const size = (v) => Number(v.replace(/\D+/g, ''));
    return Array.from(counts, ([value, n]) => ({ key: d.key, value, n, name: tagName(d, value), group: (!d.site && UNDER[d.key]) || d.label, has: (x) => valuesOf(d, x).includes(value) }))
      .filter((t) => t.name && (t.n < rest.length || on.some((q) => sameTag(q, t))))
      .sort((a, b) => place(a.value) - place(b.value) || (d.num ? size(a.value) - size(b.value) : a.name.localeCompare(b.name, 'pt-BR')));
  }
  const stems = new Map(); // nome de uma tag: as palavras que levam a ela
  const stemsOf = (name) => { if (!stems.has(name)) stems.set(name, S.words(name + ' ' + (ALSO[name] || ''))); return stems.get(name); };
  const meets = (typed, name) => typed.every((w) => stemsOf(name).some((k) => k.indexOf(w) === 0));
  const [ownFilters, ownTags] = [new Map(), new WeakMap()];
  function tagsIn(x) { // os nomes de todas as tags de um registro
    if (!ownFilters.has(x.type)) ownFilters.set(x.type, [{ key: KIND, get: (q) => q.type }].concat(filtersOf([x.type])));
    if (!ownTags.has(x)) ownTags.set(x, ownFilters.get(x.type).flatMap((d) => valuesOf(d, x).map((v) => tagName(d, v))).filter(Boolean));
    return ownTags.get(x);
  }
  const tagText = (x) => tagsIn(x).map((name) => stemsOf(name).join(' ')).join(' ');
  // O que está escrito na barra: { q: o texto, marks: as palavras de cada #tag }. O traço vale como espaço: #meia-cobertura
  function readBar(text) {
    const marks = [];
    const q = text.replace(/#([\p{L}\p{N}_-]*)/gu, (_, tag) => { marks.push(S.words(tag.replace(/[-_]/g, ' '))); return ' '; });
    return { q, marks: marks.filter((w) => w.length) };
  }
  const marked = (x, marks) => marks.every((typed) => tagsIn(x).some((name) => meets(typed, name)));
  // O fim do texto que parece uma tag: { n: quantas palavras são, tags: as mais prováveis }. Um # sozinho mostra as que mais aparecem
  function guess(text, all, on) {
    const typed = text.trim().split(/\s+/).filter(Boolean);
    const last = typed[typed.length - 1] || '';
    const fresh = all.filter((t) => t.n && !on.some((q) => sameTag(q, t)));
    for (let n = last[0] === '#' ? 1 : Math.min(3, typed.length); n; n--) {
      const tail = S.words(typed.slice(-n).join(' ').replace(/[-_]/g, ' ')).filter((w) => !LITTLE.has(w));
      if (last[0] !== '#' && tail.join('').length < 2) continue;
      const got = fresh.filter((t) => meets(tail, t.name));
      const sure = (t) => S.words(t.name).some((w) => w.indexOf(tail[0] || '') === 0); // pelo nome vem antes de por outra palavra
      if (got.length) return { n, tags: got.sort((a, b) => sure(b) - sure(a) || b.n - a.n).slice(0, 6) };
    }
    return { n: 0, tags: [] };
  }

  /* ---------- 5. PAINEL ----------
     A barra, com as tags e o texto, "Só favoritos", "Recentes", o botão que abre as tags e o resultado. Fica na página ou na gaveta do editor. o:
       sources  [{ when, get }]. when diz a hora de buscar: 'now' já; 'use' quando a pessoa começa a procurar ou abre as tags; 'marks'
                quando ela pede os favoritos ou os recentes; 'text' a cada texto novo, com ele em get(texto)
       more()   quem busca a página seguinte da lista, ou null quando ela acabou
       types    os tipos que aparecem, na ordem das tags
       rest(x)  quem aparece enquanto ninguém procura nem escolhe um tipo (sem isso, todos)
       draw(x, act)  o elemento de um resultado; act(x) usa ou, escolhendo vários, marca
       act(x)   usar · enter: Enter no campo usa o primeiro resultado
       many     { can(x), text(n), act(lista) }: liga o "Escolher vários", que só mostra quem passa em can
       order(lista)  outra ordem para enquanto ninguém procura
       sections(lista, calmo)  [[título, registros, classe da lista]]
       memory   objeto de quem chama, para o painel voltar como estava
       searching(sim)  avisa quando alguém começa ou para de procurar
       elsewhere(texto)  o que não está aqui pode estar em outro painel: liga o "Procurar em tudo"
       extra    botões que ficam ao lado do "Escolher vários" · hint e empty: textos */
  const PAGE = 60;
  function panel(o) {
    const st = Object.assign(o.memory || {}, Object.assign({ text: '', tags: [], favs: false, recent: false }, o.memory));
    let open = false; // a lista de tags está à vista
    const picked = new Map();
    let picking = false;
    let records = [];
    let busy = 0;
    let typing = 0; // o texto novo espera a pessoa parar de escrever para ir ao banco
    let problem = ''; // por que uma fonte não abriu
    let shown = PAGE;
    const cells = new Map(); // resultados já desenhados
    const ran = new Set(); // fontes que já rodaram
    const asked = new Set(); // textos que já foram ao banco

    const find = h('input', 'input');
    find.type = 'search';
    find.value = st.text;
    find.placeholder = o.hint;
    find.setAttribute('aria-label', o.hint);
    const toggle = (key, name, label) => iconButton(name, label, () => { st[key] = !st[key]; shown = PAGE; loadAll(); paint(); }, st[key]);
    const favB = toggle('favs', 'star', 'Só favoritos');
    const recentB = toggle('recent', 'clock', 'Recentes');
    const tagB = iconButton('tag', 'Tags', () => { open = !open; if (open) load('use'); paint(); }, false);
    const field = h('div', 'mp-query', find, h('span', 'mp-query__acts', favB, recentB, tagB)); // as tags escolhidas entram antes do campo
    const hints = h('div', 'mp-query__hints');
    const box = h('div', 'mp-tagbox');
    [[hints, 'Tags parecidas com o texto'], [box, 'Tags']].forEach(([el, label]) => { el.setAttribute('role', 'group'); el.setAttribute('aria-label', label); });
    const out = h('div', 'mp-found');
    const note = h('p', 'visually-hidden');
    note.setAttribute('role', 'status');
    const manyB = o.many ? button('Escolher vários', 'link-btn', () => { picking = true; paint(); }) : null;
    const links = manyB || o.extra ? h('div', 'mp-search__links', manyB, ...(o.extra || [])) : null;
    const bar = h('div', 'mp-pickbar');
    const top = h('div', 'mp-search__top', field, hints);
    const node = h('div', 'mp-search', top, box, links, out, bar, note);

    const loadAll = () => ['now', 'use', 'marks'].forEach(load); // favoritos e recentes podem ser de qualquer lugar
    const add = (list) => { const known = new Set(records.map((x) => x.id)); records = records.concat(list.filter((x) => !known.has(x.id))); }; // o mesmo pode vir de duas fontes
    function wait(got, failed) {
      busy++;
      return got.then((list) => { problem = ''; add(list); }, (err) => { failed(err); problem = K.friendly(err); }).then(() => { busy--; paint(); });
    }
    function load(when) {
      o.sources.filter((s) => s.when === when && !ran.has(s)).forEach((s) => {
        ran.add(s);
        const got = s.get();
        if (Array.isArray(got)) add(got); else wait(got, () => ran.delete(s));
      });
    }
    function ask() {
      const q = readBar(find.value).q.trim();
      const list = o.sources.filter((s) => s.when === 'text');
      clearTimeout(typing);
      typing = 0;
      if (list.length && S.has(q) && !asked.has(q)) typing = setTimeout(() => { typing = 0; asked.add(q); list.forEach((s) => wait(s.get(q), () => asked.delete(q))); }, 350);
    }
    const act = (x) => { if (!picking) return o.act(x); if (picked.has(x.id)) picked.delete(x.id); else picked.set(x.id, x); paint(); return null; };
    const cell = (x) => {
      if (!cells.has(x.id)) cells.set(x.id, o.draw(x, act));
      const li = cells.get(x.id);
      const old = li.querySelector('.star');
      if (old) old.replaceWith(starOf(x, () => { if (st.favs) paint(); })); // a estrela pode ter mudado em outro lugar
      li.classList.toggle('is-picked', picked.has(x.id));
      return li;
    };
    /* ---- as tags ---- */
    const kindsOn = () => st.tags.filter((t) => t.key === KIND).map((t) => t.value);
    function setTags(next) {
      st.tags = next;
      shown = PAGE;
      if (next.length) load('use');
      field.querySelectorAll('.mp-query__tag').forEach((b) => b.remove());
      find.before(...next.map((t) => { const b = button(t.name, 'mp-query__tag', () => { drop(t); type(); }); b.append(icon('close')); b.setAttribute('aria-label', 'Tirar a tag ' + t.name); return b; }));
      find.placeholder = next.length ? '' : o.hint;
      paint();
    }
    const drop = (t) => setTags(st.tags.filter((q) => q !== t));
    const type = () => { if (window.matchMedia('(pointer: fine)').matches) find.focus({ preventScroll: true }); }; // no celular isso abriria o teclado
    function paste(t, n) { // cola uma tag na barra. n: quantas palavras do fim do texto ela troca
      if (n) { find.value = find.value.trim().split(/\s+/).slice(0, -n).map((w) => w + ' ').join(''); ask(); }
      open = false;
      setTags(st.tags.concat(t));
      type();
      const room = node.closest('.mp-side__body, .dialog'); // a lista de tags fechou: o começo do resultado volta a aparecer
      if (node.getBoundingClientRect().top < (room ? room.getBoundingClientRect().top : 0)) node.scrollIntoView({ block: 'start' });
    }
    function chip(t, n, name) {
      const on = st.tags.find((q) => sameTag(q, t));
      const b = button(name || t.name, 'mp-chip', () => { if (on) drop(on); else paste(t, n); });
      b.append(h('span', 'mp-chip__n', String(t.n)));
      b.setAttribute('aria-pressed', String(Boolean(on)));
      return b;
    }
    /* Todas as tags que servem agora, na ordem dos filtros. all: todos os registros, de onde saem os tipos; list: os que valem para as outras tags,
       que enquanto ninguém procura são só os que estão na tela */
    function tagsNow(all, list) {
      const kinds = kindsOn();
      const [category] = st.tags.filter((t) => t.key === 'categoria');
      return tagsOf({ key: KIND, label: 'Tipo', order: o.types, get: (x) => x.type }, all, st.tags)
        .concat(filtersOf(kinds.length ? kinds : Array.from(new Set(list.map((x) => x.type))), category && category.value).flatMap((d) => tagsOf(d, list, st.tags)));
    }
    function showBox(all, list) {
      const groups = new Map();
      tagsNow(all, list).forEach((t) => groups.set(t.group, (groups.get(t.group) || []).concat(t)));
      box.replaceChildren(...Array.from(groups, ([name, tags]) => h('div', 'mp-tagbox__group', h('span', 'mp-tagbox__name', name), h('div', 'mp-chips', ...tags.map((t) => chip(t, 0, t.name === name + ': ' + t.value && t.value)))))); // "Dano: Cortante", dentro de Dano, é só "Cortante"
      if (!groups.size) box.append(h('p', 'block__hint', busy ? 'Carregando...' : 'Nenhuma tag separa o que está na lista.'));
    }

    function paint() {
      const { q, marks } = readBar(find.value);
      const seeking = S.has(q) || marks.length > 0 || st.favs || st.recent;
      const calm = !seeking && !kindsOn().length; // ninguém está procurando
      let all = records.filter((x) => visible(x, q) && o.types.includes(x.type));
      if (st.favs) all = all.filter((x) => favs.has(x.id));
      if (st.recent) { const at = new Map(K.bank.recents().map((id, i) => [id, i])); all = all.filter((x) => at.has(x.id)).sort((a, b) => at.get(a.id) - at.get(b.id)); }
      if (picking) all = all.filter(o.many.can);
      const close = find.value.trim() ? guess(find.value, tagsNow(all, all), st.tags) : { n: 0, tags: [] }; // antes do texto, que já teria tirado quase todas
      all = all.filter((x) => marked(x, marks));
      let instead = '';
      if (S.has(q)) { const got = match(all, q); instead = got.instead; all = (busy || typing) && instead ? [] : got.list; }
      const still = o.rest && !seeking ? all.filter(o.rest) : all; // o que a tela mostra sem tag nenhuma
      if (open) showBox(all, calm ? still : all);
      let found = (calm ? still : all).filter((x) => passes(x, st.tags));
      if (calm && o.order) found = o.order(found);
      box.hidden = !open;
      hints.hidden = !close.tags.length || open;
      hints.replaceChildren(...(hints.hidden ? [] : [icon('tag')].concat(close.tags.map((t) => chip(t, close.n)))));
      tagB.setAttribute('aria-pressed', String(open));
      tagB.setAttribute('aria-expanded', String(open));
      favB.setAttribute('aria-pressed', String(st.favs));
      recentB.setAttribute('aria-pressed', String(st.recent));
      result(found, still.length, q, calm && !st.tags.length, instead);
      if (manyB) manyB.hidden = picking || found.length < 2;
      bar.hidden = !picking;
      if (picking) {
        const go = K.primary(o.many.text(picked.size), () => { const list = Array.from(picked.values()); stop(); return o.many.act(list); });
        go.disabled = !picked.size;
        bar.replaceChildren(h('strong', '', ctx.plural(picked.size, 'marcado', 'marcados')), K.ghost('Cancelar', stop), go);
      }
      st.text = find.value;
      if (o.searching) o.searching(!calm || open);
    }
    const stop = () => { picking = false; picked.clear(); paint(); };
    function result(found, others, q, calm, instead) { // others: quantos apareceriam sem as tags
      const some = found.slice(0, shown);
      const groups = o.sections ? o.sections(some, calm) : [['', some]];
      const nodes = found.length ? groups.flatMap(([title, list, cls]) => [title && h('h2', 'mp-sub', title), h('ul', cls || 'mp-grid', ...list.map(cell))]).filter(Boolean) : [];
      if (!found.length) {
        const waiting = busy > 0 || typing > 0;
        nodes.push(h('p', 'empty', waiting ? (calm ? 'Carregando...' : 'Procurando...') : problem || (records.length && (find.value.trim() || st.favs || st.recent || st.tags.length) ? (st.favs ? 'Nenhum favorito aqui. A estrela de cada resultado guarda ele nesta lista.' : st.recent && !S.has(q) ? 'Nada usado há pouco.' : 'Nada encontrado.') : o.empty)));
        const other = st.tags.length && others ? button('Ver ' + ctx.plural(others, 'resultado', 'resultados') + ' sem as tags', 'link-btn', () => setTags([])) : null;
        if (other) nodes.push(other);
        else if (o.elsewhere && S.has(q) && !waiting) nodes.push(button('Procurar em tudo', 'link-btn', () => o.elsewhere(q)));
      } else if (found.length > shown) nodes.push(button('Mostrar mais ' + Math.min(PAGE, found.length - shown), 'btn btn--ghost btn--sm mp-more', () => { shown += PAGE; paint(); }));
      const next = o.more && !busy && !S.has(q) && !st.favs && !st.recent && found.length <= shown && o.more(); // o texto já procurou no banco todo
      if (next) nodes.push(button(calm ? 'Mostrar mais' : 'Procurar em mais mapas', 'btn btn--ghost btn--sm mp-more', () => { shown += PAGE; const got = wait(next(), K.report); paint(); return got; }));
      if (instead && found.length) nodes.unshift(S.didYouMean(instead, (t) => { find.value = t; paint(); find.focus(); }));
      out.replaceChildren(...nodes);
      note.textContent = find.value.trim() || st.favs || st.recent || st.tags.length ? ctx.plural(found.length, 'resultado', 'resultados') : '';
      node.first = found[0];
    }
    find.addEventListener('input', () => { shown = PAGE; load('use'); ask(); paint(); });
    find.addEventListener('keydown', (ev) => {
      const hit = /(^|\s)#\S*$/.test(find.value) && hints.querySelector('.mp-chip'); // terminando numa #tag, Enter cola a primeira sugestão
      if (ev.key === 'Enter' && (hit || (find.value.trim() && node.first && o.enter))) { ev.preventDefault(); if (hit) hit.click(); else run(o.act)(node.first); } else if (ev.key === 'Backspace' && !find.value && st.tags.length) { ev.preventDefault(); setTags(st.tags.slice(0, -1)); } else if (ev.key === 'Escape' && open) { ev.preventDefault(); ev.stopPropagation(); open = false; paint(); }
    });
    field.addEventListener('pointerdown', (ev) => { if (ev.target === field) { ev.preventDefault(); find.focus(); } }); // o espaço livre da barra também é o campo
    load('now');
    if (st.favs || st.recent) loadAll(); else if (st.text) load('use');
    ask();
    setTags(st.tags);
    return {
      node, top, find, paint, setTags,
      // troca os registros de uma fonte que mudou (um item guardado agora na biblioteca, por exemplo)
      again() { records = []; ran.clear(); asked.clear(); cells.clear(); load('now'); load('use'); ask(); paint(); }
    };
  }

  // Janela para trocar o boneco de um token, com os do acervo e os que a pessoa desenhou. Devolve { look }, { art } ou nada
  function pickFigure(it) {
    return new Promise((resolve) => {
      let close = null;
      // boneco secreto só aparece para quem procura por ele ou já é daquele espécime
      const mine = [it.species, (M.figureOf(it) || {}).species];
      const list = acervo().filter((x) => x.figure).map((x) => Object.assign({}, x, { entry: null, secret: x.secret && !mine.includes(x.facts.especime) }));
      const drawn = async () => (await library()).filter((x) => x.type === 'token' && x.asset.data.art).map((x) => Object.assign({}, x, { facts: Object.assign({}, x.facts, { grupo: OWN.SHELF }) }));
      const box = panel({
        hint: 'Buscar boneco', empty: 'Nada aqui ainda.', types: ['token'], sources: [{ when: 'now', get: () => list }, { when: 'now', get: drawn }], enter: true,
        order: (all) => all.slice().sort((a, b) => Boolean(b.asset) - Boolean(a.asset)), // os da pessoa vêm primeiro
        act: (x) => { K.bank.use(x.id); close(x.asset ? { art: x.asset.data.art } : { look: x.figure }); },
        draw(x, act) {
          const b = button('', 'mp-asset', () => act(x));
          b.append(thumbOf(x), h('span', '', x.name));
          return h('li', 'mp-cell', b, starOf(x));
        }
      });
      const made = K.modal('Trocar boneco', [box.node], (done) => [K.ghost('Fechar', () => done(null))], resolve);
      close = made.close;
      made.dlg.classList.add('mp-dialog--pick');
    });
  }

  /* ---------- 6. BUSCA RÁPIDA ----------
     Só o campo e a lista, por cima do mapa. As setas escolhem e Enter usa. o:
       records()  o que já está na mão · more()  promessa com o resto · here()  o que há no mapa aberto
       act(x)     usar · mode: 'tudo' ou 'aqui' (procurar neste mapa) · text: o que já vem escrito */
  const ROWS = 40;
  function quick(o) {
    let mode = o.mode || 'tudo';
    let more = [];
    let here = null;
    let asked = false;
    let hits = [];
    let at = 0;
    const rows = new Map();
    const dlg = h('dialog', 'dialog mp-quick');
    const find = h('input', 'input');
    find.type = 'search';
    find.value = o.text || '';
    find.setAttribute('role', 'combobox');
    find.setAttribute('aria-expanded', 'true');
    find.setAttribute('aria-controls', 'mp-hits');
    find.setAttribute('autocomplete', 'off');
    const list = h('ul', 'mp-hits');
    list.id = 'mp-hits';
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-label', 'Resultados');
    const extra = h('div', 'mp-quick__note');
    const tabs = K.segmented('Onde procurar', [['tudo', 'Em tudo'], ['aqui', 'Neste mapa']], mode, (v) => { mode = v; at = 0; paint(); find.focus(); });
    tabs.firstChild.classList.add('visually-hidden');
    const close = () => ctx.closeDialog(dlg);
    const choose = (x) => { if (!x) return; close(); run(o.act)(x); };
    function mark(i, scroll) {
      at = hits.length ? (i + hits.length) % hits.length : 0;
      Array.from(list.children).forEach((li, j) => { li.setAttribute('aria-selected', String(j === at)); if (j === at) { find.setAttribute('aria-activedescendant', li.id); if (scroll) li.scrollIntoView({ block: 'nearest' }); } });
    }
    function row(x) {
      if (!rows.has(x)) {
        const li = h('li', 'mp-hit', thumbOf(x, 34), h('span', 'mp-hit__text', h('strong', '', x.name), h('small', '', says(x))), h('span', 'mp-hit__type', TYPES[x.type].one));
        li.setAttribute('role', 'option');
        li.addEventListener('pointermove', () => { const i = Array.from(list.children).indexOf(li); if (i !== at) mark(i); });
        li.addEventListener('click', () => choose(x));
        rows.set(x, li);
      }
      return rows.get(x);
    }
    function paint() {
      const { q, marks } = readBar(find.value);
      const typed = S.has(q) || marks.length > 0;
      if (typed && mode === 'tudo' && !asked && o.more) { asked = true; o.more().then((got) => { more = got; if (dlg.isConnected) paint(); }, report); }
      if (mode === 'aqui') here = here || o.here();
      const pool = (mode === 'aqui' ? here : o.records().concat(more)).filter((x) => visible(x, q) && marked(x, marks));
      let instead = '';
      if (typed && !S.has(q)) hits = pool; else if (typed) { const got = match(pool, q, (x) => x.fields[0][0] + ' ' + x.fields[1][0]); hits = got.list; instead = got.instead; } else if (mode === 'aqui') hits = pool;
      else { // sem nada digitado: o que a pessoa usou por último e os comandos
        const byId = new Map(pool.map((x) => [x.id, x]));
        hits = K.bank.recents().map((id) => byId.get(id)).filter(Boolean).slice(0, 6).concat(pool.filter((x) => x.type === 'comando'));
      }
      const total = hits.length;
      hits = hits.slice(0, ROWS);
      list.replaceChildren(...hits.map(row));
      Array.from(list.children).forEach((li, i) => { li.id = 'mp-hit-' + i; });
      find.placeholder = mode === 'aqui' ? 'Nome do que está neste mapa' : 'Peça, criatura, mapa ou comando';
      find.setAttribute('aria-label', find.placeholder);
      const guess = S.didYouMean(instead, (t) => { find.value = t; at = 0; paint(); find.focus(); });
      extra.replaceChildren(...[!total && h('p', 'empty', mode === 'aqui' && !typed ? 'Este mapa ainda não tem peças.' : 'Nada encontrado.'), guess, total > ROWS && h('p', 'block__hint', 'Mostrando ' + ROWS + ' de ' + total + '. Escreva mais para afinar.')].filter(Boolean));
      mark(Math.min(at, Math.max(0, hits.length - 1)));
      list.scrollTop = 0;
    }
    find.addEventListener('input', () => { at = 0; paint(); });
    dlg.addEventListener('keydown', (ev) => {
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); mark(at + (ev.key === 'ArrowDown' ? 1 : -1), true); } else if (ev.key === 'Enter' && ev.target === find) { ev.preventDefault(); choose(hits[at]); } else if (ev.key === 'Escape') { ev.preventDefault(); close(); } // no campo, o Esc do navegador só apagaria o texto
    });
    dlg.addEventListener('click', (ev) => { if (ev.target === dlg) close(); }); // clique fora
    dlg.addEventListener('close', () => { dlg.remove(); if (o.closed) o.closed(); });
    dlg.setAttribute('aria-label', 'Busca rápida');
    dlg.append(h('div', 'mp-quick__top', find, iconButton('close', 'Fechar', close)), tabs, list, extra);
    document.body.append(dlg);
    paint();
    ctx.openDialog(dlg);
    find.focus();
  }

  Object.assign(K, { search: { TYPES, record, acervo, library, generators, examples, myMaps, ofPosts, markedPosts, askPosts, startsOf, tables, packs, characters, sheetItem, ofSheet, ofCreature, creatures, officialItems, bankItems, sceneOf, ofAsset, ofPlace, creatureItem, effectsOf, groundOf, ruled, ruleIn, lookOf, thumbOf, says, tells, starOf, panel, pickFigure, quick } });
})();
