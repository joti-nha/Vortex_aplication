/* =====================================================================
   VORTEX | mapas-busca.js
   A Busca dos Mapas. O motor (relevância, plural, erro de digitação, "Você quis dizer…?"),
   a caixa de filtros e a estrela são os da Oficina, que o app.js entrega em ctx.search.
   Aqui fica o que é só dos mapas: o que dá para procurar, os filtros de cada tipo e os
   dois jeitos de mostrar o resultado, o painel e a busca rápida.
   Só é baixado quando alguém abre a aba Mapas (quem pede é o mapas.js).
   Índice: 1 Tipos e filtros · 2 Registros · 3 Resultado · 4 Painel · 5 Busca rápida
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
     name: plural, nos botões · one: um só · line: o filtro que fica em botões, fora da caixa · facets: [chave, nome, ordem dos valores].
     O valor de cada filtro vem em facts, junto do registro. site: categorias da Oficina que emprestam os filtros delas. */
  const YES = ['Sim', 'Não'];
  const yes = (v) => YES[v ? 0 : 1];
  const CELLS = ['1 casa', '2 casas', '3 ou 4 casas', '5 casas ou mais'];
  const cellsOf = (w, hh) => { const n = Math.ceil(w) * Math.ceil(hh); return CELLS[n <= 1 ? 0 : n === 2 ? 1 : n <= 4 ? 2 : 3]; };
  const SIZES = ['Pequeno', 'Médio', 'Grande', 'Enorme'];
  const sizeOf = (cols, rows) => { const n = cols * rows; return SIZES[n <= 300 ? 0 : n <= 600 ? 1 : n <= 1200 ? 2 : 3]; }; // os mesmos nomes dos cartões de tamanho
  const COVER = ['Nenhuma', 'Parcial', 'Meia', 'Completa'];
  const BLOCKS = ['Passo', 'Visão', 'Luz', 'Tiro'];
  const blocksOf = (b) => ['move', 'sight', 'light', 'shot'].map((k, i) => (b[k] ? BLOCKS[i] : '')).filter(Boolean);
  const REACH = ['Curto', 'Médio', 'Longo'];
  const STATE = ['Em uso', 'Abandonado', 'Em ruínas'];
  const EDITED = ['Hoje', 'Nesta semana', 'Neste mês', 'Há mais tempo'];
  const PLACE = [['ambiente', 'Ambiente'], ['tamanho', 'Tamanho', SIZES], ['andares', 'Andares'], ['cena', 'Tipo de cena'], ['estado', 'Estado', STATE]];
  const FOLDER = ['pasta', 'Pasta'];
  const TYPES = {
    objeto: { name: 'Objetos', one: 'Objeto', line: 'ambiente', facets: [['ambiente', 'Ambiente'], ['casas', 'Tamanho', CELLS], ['cobertura', 'Cobertura', COVER], ['visao', 'Barra a visão', YES], ['passo', 'Barra o passo', YES], ['luz', 'Emite luz', YES], ['itens', 'Guarda itens', YES], FOLDER] },
    luz: { name: 'Luzes', one: 'Luz', facets: [['cor', 'Cor'], ['alcance', 'Alcance', REACH], ['animacao', 'Animação', YES]] },
    porta: { name: 'Portas e escadas', one: 'Passagem', facets: [['lugar', 'Onde fica', ['Na parede', 'No chão']], ['material', 'Material'], ['barra', 'Fechada, barra', BLOCKS], ['tranca', 'Tranca', YES]] },
    piso: { name: 'Pisos', one: 'Piso', facets: [['material', 'Material'], ['dificil', 'Terreno difícil', YES], ['perigo', 'Perigo'], FOLDER] },
    parede: { name: 'Paredes', one: 'Parede', facets: [['material', 'Material'], ['barra', 'Barra', BLOCKS], FOLDER] },
    token: { name: 'Tokens e criaturas', one: 'Token', line: 'grupo', facets: [['grupo', 'Tipo'], ['especime', 'Espécime'], ['casas', 'Tamanho', CELLS], FOLDER], site: () => ['npc'] },
    personagem: { name: 'Personagens', one: 'Personagem', facets: [['especime', 'Espécime'], ['origem', 'Origem']] },
    item: { name: 'Itens da Oficina', one: 'Item', line: 'categoria', facets: [['categoria', 'Categoria']], site: (title) => S.itemKinds().filter((k) => !title || kindName(k) === title) },
    conjunto: { name: 'Conjuntos', one: 'Conjunto', facets: [FOLDER] },
    gerador: { name: 'Geradores', one: 'Gerador', facets: [PLACE[0], PLACE[3]] },
    construcao: { name: 'Construções', one: 'Construção', facets: [PLACE[1], PLACE[2], FOLDER] },
    exemplo: { name: 'Exemplos', one: 'Exemplo', line: 'ambiente', facets: PLACE },
    meu: { name: 'Meus mapas', one: 'Mapa', facets: [FOLDER, PLACE[1], PLACE[2], ['edicao', 'Última edição', EDITED]] },
    publicado: { name: 'Mapas publicados', one: 'Mapa publicado', line: 'ambiente', facets: PLACE.slice(0, 3).concat([['autor', 'Autor']]) },
    mesa: { name: 'Mesas', one: 'Mesa', facets: [['papel', 'Você', ['Mestra', 'Joga']]] },
    pack: { name: 'Packs', one: 'Pack', facets: [['tema', 'Tema'], ['uso', 'Em uso', YES]] },
    comando: { name: 'Comandos', one: 'Comando', facets: [] },
    outro: { name: 'Outros', one: 'Marca', facets: [] }
  };
  const SOURCES = ['Oficial', 'Meus', 'De packs', 'Do banco'];
  const kindName = (kind) => { const e = S.official().find((x) => x.kind === kind); return e ? e.kindTitle : kind; };
  // Os grupos da caixa de filtros. Com vários tipos misturados, só a fonte vale para todos
  function facetsFor(kinds, site, line) {
    const type = kinds.length === 1 ? TYPES[kinds[0]] : null;
    const defs = type ? type.facets.filter(([key]) => key !== type.line).map(([key, label, order]) => ({ key, label, order, num: key === 'andares', get: (x) => x.facts[key] })) : [];
    if (type && type.site) site(type.site(line)).filter((d) => d.key !== '_src' && d.key !== '_kind').forEach((d) => defs.push(Object.assign({}, d, { get: (x) => (x.entry ? d.get(x.entry) : '') })));
    return defs.concat({ key: '_src', label: 'Fonte', order: SOURCES, get: (x) => x.src });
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
  const wallFacts = (w) => ({ material: w.kind, barra: blocksOf(w.block) });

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
      facts: { lugar: d.wall ? 'Na parede' : 'No chão', material: d.kind, barra: d.block ? blocksOf(d.block) : '', tranca: d.wall ? yes(d.states && d.states.locked) : '' }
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
  function sheetItem(c) { // o token de uma ficha: o retrato dela, ou o boneco ou a imagem que a pessoa escolheu
    const picture = c.image || c.thumb;
    const cat = c.type === 'criatura' ? 'Criatura' : 'Aliado';
    const { look, dye, art, img, bare, crisp, frames, fps } = (c.sheet && c.sheet.figure) || { look: picture ? '' : lookOf(c.species) };
    return Object.assign({ k: 'token', name: c.name, cat, size: 1, color: B.TEAM[cat], img: picture ? 'char:' + c.id : '', char: c.id, species: c.species, look: look || '', dye: dye || {}, rot: 0 }, art && { art: OWN.clean('token', art) }, img && { img, bare, crisp, frames, fps });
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
  const officialItems = () => S.official().filter((e) => S.itemKinds().includes(e.kind)).map(ofItem);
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
  // Procura e põe na ordem. Sem nenhum resultado, vale a palavra mais parecida: "servidro" mostra o que tem "servidor" (instead)
  function match(list, q, texts) {
    let got = S.rank(list, q, (x) => x.fields);
    if (got.length && got.length < 4) { // achou pouco: o erro de digitação passa a valer também para o que há dentro de cada um
      const sure = new Set(got);
      got = got.concat(S.rank(list, q, (x) => x.fields.map(([text, weight]) => [text, Math.max(weight, 4)])).filter((x) => !sure.has(x)));
    }
    const instead = got.length ? '' : S.suggest(q, list.map(texts || ((x) => x.fields.map((f) => f[0]).join(' ')))) || '';
    const better = instead ? S.rank(list, instead, (x) => x.fields) : got;
    return { list: better, instead: better.length ? instead : '' };
  }

  /* ---------- 4. PAINEL ----------
     Campo, botões de tipo, "Só favoritos", "Recentes", filtros e resultado. Fica na página ou na gaveta do editor. o:
       sources  [{ when, get }]. when diz a hora de buscar: 'now' já; 'use' quando a pessoa começa a procurar; 'marks' quando ela
                pede os favoritos ou os recentes; 'text' a cada texto novo, com ele em get(texto); o nome de um tipo, quando
                ele é escolhido. Pode ser uma lista
       more()   quem busca a página seguinte da lista, ou null quando ela acabou
       folded   os filtros começam fechados, para a lista aparecer logo
       types    tipos na ordem dos botões
       rest(x)  quem aparece enquanto ninguém procura (sem isso, todos)
       draw(x, act)  o elemento de um resultado; act(x) usa ou, escolhendo vários, marca
       act(x)   usar · enter: Enter no campo usa o primeiro resultado
       many     { can(x), text(n), act(lista) }: liga o "Escolher vários", que só mostra quem passa em can
       order(lista)  outra ordem para enquanto ninguém procura
       sections(lista, calmo)  [[título, registros, classe da lista]]
       memory   objeto de quem chama, para o painel voltar como estava
       searching(sim)  avisa quando alguém começa ou para de procurar
       elsewhere(texto)  o que não está aqui pode estar em outro painel: liga o "Procurar em tudo"
       extra    botões que ficam ao lado do "Escolher vários"
       compact  filtros fechados, atrás de um botão · hint e empty: textos */
  const PAGE = 60;
  function panel(o) {
    const st = Object.assign(o.memory || {}, Object.assign({ text: '', type: '', line: '', favs: false, recent: false, filters: false }, o.memory));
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
    const toggle = (key, name, label) => iconButton(name, label, () => { st[key] = !st[key]; if (key !== 'filters') { shown = PAGE; loadAll(); } paint(); }, st[key]);
    const favB = toggle('favs', 'star', 'Só favoritos');
    const recentB = toggle('recent', 'clock', 'Recentes');
    const filterB = o.compact ? toggle('filters', 'filter', 'Filtrar por especificação') : null;
    const types = h('div', 'mp-chips mp-chips--line');
    const line = h('div', 'mp-chips mp-chips--line');
    const facets = S.facetBox(() => { shown = PAGE; paint(); }, { defs: (kinds, site) => facetsFor(kinds, site, st.line) });
    facets.box.open = o.compact || (!o.folded && window.matchMedia('(min-width: 1024px)').matches);
    const out = h('div', 'mp-found');
    const note = h('p', 'visually-hidden');
    note.setAttribute('role', 'status');
    const hint = o.compact ? h('p', 'block__hint', 'Escolha um tipo nos botões acima para ver os filtros dele.') : null;
    const manyB = o.many ? button('Escolher vários', 'link-btn', () => { picking = true; paint(); }) : null;
    const links = manyB || o.extra ? h('div', 'mp-search__links', manyB, ...(o.extra || [])) : null;
    const bar = h('div', 'mp-pickbar');
    const top = h('div', 'mp-search__top', find, favB, recentB, filterB);
    const node = h('div', 'mp-search', top, types, line, facets.box, hint, links, out, bar, note);

    const due = (s, when) => !ran.has(s) && [].concat(s.when).includes(when);
    const loadAll = () => o.sources.filter((s) => s.when !== 'text').forEach((s) => load([].concat(s.when)[0])); // favoritos e recentes podem ser de qualquer lugar
    const add = (list) => { const known = new Set(records.map((x) => x.id)); records = records.concat(list.filter((x) => !known.has(x.id))); }; // o mesmo pode vir de duas fontes
    function wait(got, failed) {
      busy++;
      return got.then((list) => { problem = ''; add(list); }, (err) => { failed(err); problem = K.friendly(err); }).then(() => { busy--; paint(); });
    }
    function load(when) {
      o.sources.filter((s) => due(s, when)).forEach((s) => {
        ran.add(s);
        const got = s.get();
        if (Array.isArray(got)) add(got); else wait(got, () => ran.delete(s));
      });
    }
    function ask() {
      const q = find.value.trim();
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
    const chip = (text, n, on, fn) => { const b = button(text, 'mp-chip', () => { shown = PAGE; fn(); paint(); }); if (n !== null) b.append(h('span', 'mp-chip__n', String(n))); b.setAttribute('aria-pressed', String(on)); return b; };

    function paint() {
      const q = find.value;
      const calm = !S.has(q) && !st.favs && !st.recent; // ninguém está procurando
      let found = records.filter((x) => visible(x, q) && (!calm || !o.rest || o.rest(x)));
      if (st.favs) found = found.filter((x) => favs.has(x.id));
      if (st.recent) { const at = new Map(K.bank.recents().map((id, i) => [id, i])); found = found.filter((x) => at.has(x.id)).sort((a, b) => at.get(a.id) - at.get(b.id)); }
      if (picking) found = found.filter(o.many.can);
      let instead = '';
      if (S.has(q)) { const got = match(found, q); instead = got.instead; found = (busy || typing) && instead ? [] : got.list; } else if (calm && o.order) found = o.order(found);
      // tipos
      const tabs = o.types.map((t) => [t, found.filter((x) => x.type === t).length]).filter(([t, n]) => n || t === st.type || ((!calm || !o.rest) && o.sources.some((s) => due(s, t))));
      if (st.type && !o.types.includes(st.type)) st.type = '';
      types.hidden = tabs.length < 2 && !st.type;
      types.replaceChildren(...(types.hidden ? [] : [chip('Tudo', null, !st.type, () => { st.type = st.line = ''; facets.reset(); })].concat(tabs.map(([t, n]) => chip(TYPES[t].name, calm ? null : n, st.type === t, () => { st.type = st.type === t ? '' : t; st.line = ''; facets.reset(); load(t); load('use'); })))));
      const only = types.hidden && tabs.length === 1 ? tabs[0][0] : st.type; // um tipo só na tela já mostra os filtros dele
      const all = found;
      if (st.type) found = found.filter((x) => x.type === st.type);
      // o filtro principal do tipo, em botões
      const key = only && TYPES[only].line;
      const values = new Map();
      if (key) found.forEach((x) => [].concat(x.facts[key] || []).forEach((v) => values.set(v, (values.get(v) || 0) + 1)));
      if (st.line && !values.has(st.line)) values.set(st.line, 0);
      line.hidden = values.size < 2 && !st.line;
      line.replaceChildren(...(line.hidden ? [] : [chip('Todos', null, !st.line, () => { st.line = ''; facets.reset(); })].concat(Array.from(values).map(([v, n]) => chip(v, n, st.line === v, () => { st.line = st.line === v ? '' : v; facets.reset(); })))));
      if (key && st.line) found = found.filter((x) => [].concat(x.facts[key] || []).includes(st.line));
      found = facets.apply(found, only ? [only] : Array.from(new Set(found.map((x) => x.type))));
      const active = Object.keys(facets.on).length;
      if (o.compact) { filterB.setAttribute('aria-pressed', String(st.filters || active > 0)); filterB.classList.toggle('has-dot', active > 0); facets.box.classList.toggle('is-away', !st.filters); hint.hidden = !st.filters || !facets.box.hidden; }
      favB.setAttribute('aria-pressed', String(st.favs));
      recentB.setAttribute('aria-pressed', String(st.recent));
      result(found, all, q, calm && !active && !st.line, instead);
      if (manyB) manyB.hidden = picking || found.length < 2;
      bar.hidden = !picking;
      if (picking) {
        const go = K.primary(o.many.text(picked.size), () => { const list = Array.from(picked.values()); stop(); return o.many.act(list); });
        go.disabled = !picked.size;
        bar.replaceChildren(h('strong', '', ctx.plural(picked.size, 'marcado', 'marcados')), K.ghost('Cancelar', stop), go);
      }
      st.text = q;
      if (o.searching) o.searching(!calm);
    }
    const stop = () => { picking = false; picked.clear(); paint(); };
    function result(found, all, q, calm, instead) {
      const some = found.slice(0, shown);
      const groups = o.sections ? o.sections(some, calm) : [['', some]];
      const nodes = found.length ? groups.flatMap(([title, list, cls]) => [title && h('h2', 'mp-sub', title), h('ul', cls || 'mp-grid', ...list.map(cell))]).filter(Boolean) : [];
      if (!found.length) {
        const waiting = busy > 0 || typing > 0;
        nodes.push(h('p', 'empty', waiting ? (calm ? 'Carregando...' : 'Procurando...') : problem || (records.length && (S.has(q) || st.favs || st.recent || st.type || Object.keys(facets.on).length) ? (st.favs ? 'Nenhum favorito aqui. A estrela de cada resultado guarda ele nesta lista.' : st.recent && !S.has(q) ? 'Nada usado há pouco.' : 'Nada encontrado.') : o.empty)));
        const other = st.type && all.length ? button('Ver ' + ctx.plural(all.length, 'resultado', 'resultados') + ' em tudo', 'link-btn', () => { st.type = st.line = ''; facets.reset(); paint(); }) : null;
        if (other) nodes.push(other);
        else if (o.elsewhere && S.has(q) && !waiting) nodes.push(button('Procurar em tudo', 'link-btn', () => o.elsewhere(q)));
      } else if (found.length > shown) nodes.push(button('Mostrar mais ' + Math.min(PAGE, found.length - shown), 'btn btn--ghost btn--sm mp-more', () => { shown += PAGE; paint(); }));
      const next = o.more && !busy && !S.has(q) && !st.favs && !st.recent && found.length <= shown && o.more(); // o texto já procurou no banco todo
      if (next) nodes.push(button(calm ? 'Mostrar mais' : 'Procurar em mais mapas', 'btn btn--ghost btn--sm mp-more', () => { shown += PAGE; const got = wait(next(), K.report); paint(); return got; }));
      if (instead && found.length) nodes.unshift(S.didYouMean(instead, (t) => { find.value = t; paint(); find.focus(); }));
      out.replaceChildren(...nodes);
      note.textContent = S.has(q) || st.favs || st.recent ? ctx.plural(found.length, 'resultado', 'resultados') : '';
      node.first = found[0];
    }
    find.addEventListener('input', () => { shown = PAGE; load('use'); ask(); paint(); });
    find.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && S.has(find.value) && node.first && o.enter) { ev.preventDefault(); run(o.act)(node.first); } });
    load('now');
    if (st.favs || st.recent) loadAll(); else if (st.text) load('use');
    ask();
    if (st.type) load(st.type);
    paint();
    return {
      node, top, find, paint,
      // troca os registros de uma fonte que mudou (um item guardado agora na biblioteca, por exemplo)
      again() { records = []; ran.clear(); asked.clear(); cells.clear(); load('now'); load('use'); ask(); if (st.type) load(st.type); paint(); }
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

  /* ---------- 5. BUSCA RÁPIDA ----------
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
      const q = find.value;
      const typed = S.has(q);
      if (typed && mode === 'tudo' && !asked && o.more) { asked = true; o.more().then((got) => { more = got; if (dlg.isConnected) paint(); }, report); }
      if (mode === 'aqui') here = here || o.here();
      const pool = (mode === 'aqui' ? here : o.records().concat(more)).filter((x) => visible(x, q));
      let instead = '';
      if (typed) { const got = match(pool, q, (x) => x.fields[0][0] + ' ' + x.fields[1][0]); hits = got.list; instead = got.instead; } else if (mode === 'aqui') hits = pool;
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
