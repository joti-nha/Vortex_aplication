/* =====================================================================
   VORTEX | mapas-fichas.js
   O token ligado a uma ficha. O token guarda só de quem ele é (char: o id da ficha); nome, retrato, barras, Defesa e
   deslocamento vêm da ficha, ao vivo, e o que muda no token é gravado nela. As contas da ficha são do app.js (ctx.sheets).
   Numa campanha, quem diz tudo isso é ela (mapas-campanha.js), que também conhece as criaturas da arena, os times e o turno.
   Índice: 1 Aparência · 2 Ligação · 3 Ligar e desligar · 4 O painel de um token ligado
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const B = window.VORTEX_MAPAS_BANCO;
  const K = window.VORTEX_MAPAS.kit;
  const { ctx, h, icon, iconButton, button, ghost, primary, danger, row, field, numberInput, textInput, select, num } = K;
  const S = ctx.sheets;
  const OWN = window.VORTEX_MAPAS_ARTE.own;

  const COLOR = { escudo: '#5ec8ff', blindagem: '#b7c0cc' }; // a de PV muda conforme o que resta
  const STATE = { morto: 'Morto', agonizando: 'Agonizando', 'fora de combate': 'Fora de combate' };
  // Sigla de cada condição em cima do token. As que não estão aqui usam as duas primeiras letras
  const SHORT = { 'Em chamas': 'Fo', 'Cobertura parcial': 'C¼', 'Meia cobertura': 'C½', 'Cobertura completa': 'C1', 'No ar': 'Ar', 'Sem movimento': 'Mv', Paralisado: 'Pr' };
  const shortOf = (name) => SHORT[name] || name.slice(0, 2);
  const barsOf = (layers) => layers.map((l) => ({ key: l.key, name: S.layerName(l.key), now: l.cur, max: l.max, color: COLOR[l.key] }));

  /* ---------- 1. APARÊNCIA ----------
     O token de uma ficha é o mesmo em todos os mapas: o retrato feito nela. Quem escolhe outra aparência no painel do token muda a da ficha
     (sheet.figure), e ela vale até alguém salvar um retrato novo: over é a marca do retrato que ela cobriu. Sem retrato nenhum, vale o último boneco
     escolhido ou o da espécie. O que está gravado no próprio token só aparece enquanto a ficha não chega. */
  const LOOK = ['look', 'dye', 'art', 'img', 'bare', 'crisp', 'frames', 'fps']; // o que diz como um token aparece
  const lookIn = (it) => Object.fromEntries(LOOK.map((key) => [key, it[key]]));
  const isPhoto = (img) => Boolean(img) && img.indexOf('img:') === 0; // uma imagem que a pessoa trouxe do aparelho, e não o retrato da ficha
  const brought = (it) => isPhoto(M.worn(it).img);
  const markOf = (image) => { let n = image.length; for (let i = 0; i < image.length; i++) n = (Math.imul(n, 31) + image.charCodeAt(i)) | 0; return n; }; // muda quando o retrato muda
  const trying = new Map(); // ficha: { figure, timer }: a aparência que acabou de ser escolhida, até ela chegar gravada

  function sheetLook({ id, image, species, sheet }) { // image: o retrato
    const { figure } = trying.get(id) || sheet || {};
    const own = figure && (!image || figure.over === markOf(image)) ? figure : image ? {} : { look: K.search.lookOf(species) };
    return Object.assign(lookIn(own), { look: own.look || '', dye: own.dye || {}, img: own.img || image || '' });
  }
  // As fichas que este aparelho vê: é daqui que o pintor tira a aparência dos tokens delas
  const learnLook = (c) => M.looks.set(c.id, sheetLook(c));
  // A aparência como um token a guarda: o retrato vai só como referência, e um desenho, só com o que se conhece
  const stored = (id, look) => Object.assign({}, look, look.img && !isPhoto(look.img) && { img: 'char:' + id }, look.art && { art: OWN.clean('token', look.art) });
  const lookFor = (c) => stored(c.id, sheetLook(c));
  // A aparência de um token como a ficha a guarda, por cima do retrato de agora
  const figureFrom = (as, image) => B.clone(Object.assign(lookIn(as), { img: isPhoto(as.img) ? as.img : undefined, over: markOf(image) }));

  /* ---------- 2. LIGAÇÃO ----------
     s: { camp: a campanha, quando o mapa é de uma, change(itens, mudança), changed(): alguma ficha mudou }.
     who(token) devolve o que a ficha dele diz, ou null para um token avulso:
       { sheet, name, face, img, layers, bars, def, note, move, body, gear, tags, marks, state, down, gone, ... }. Também é o que o pintor usa.
     face: o retrato da ficha ou a figura do NPC; img: a figura dele, quando o token não tem nenhuma.
     body: o Corpo; gear: o que a ficha leva para o mapa (mapGear, no app.js) */
  function createLinks(s) {
    const { camp } = s;
    let closed = false; // o mapa já fechou
    const sheets = new Map(); // id da ficha: { doc, view, busy, late, by, timer, stop }
    const seen = new WeakMap(); // token: { view, rec }

    function show(id, x, doc) {
      x.doc = doc;
      try { x.view = doc ? S.open(doc) : { gone: true }; } catch (err) { x.view = { gone: true }; console.warn(err); }
      if (x.view.gone) M.looks.delete(id); else learnLook({ id, image: x.view.img, species: x.view.species, sheet: x.view.sheet });
      s.changed();
    }
    function watch(id) {
      const x = { doc: null, view: null, busy: 0, late: undefined, by: {}, timer: 0, stop: null };
      sheets.set(id, x);
      x.stop = S.watch(id, (doc) => { if (x.busy || x.timer) x.late = doc; else show(id, x, doc); }, (err) => console.warn(err)); // no meio de uma gravação daqui, a novidade espera
    }
    // Ouve as fichas dos tokens do mapa. Na campanha elas já vêm dela
    function follow(items) {
      const want = new Set(items.filter((it) => it.k === 'token' && it.char && !(camp && camp.has(it))).map((it) => it.char));
      want.forEach((id) => { if (!sheets.has(id)) watch(id); });
      sheets.forEach((x, id) => { if (!want.has(id)) { leave(id, x); } });
    }
    function leave(id, x) {
      if (x.timer) flush(id, x);
      x.stop();
      sheets.delete(id);
    }

    function who(it) {
      if (camp && camp.has(it)) return camp.who(it);
      const x = it.char ? sheets.get(it.char) : null;
      const view = x ? x.view : null;
      const old = seen.get(it);
      if (old && old.view === view) return old.rec;
      const tags = it.tags || [];
      let rec = null;
      if (view && !view.gone) {
        const def = S.tagsDef(tags, view.def, view.def);
        const state = S.state(view.layers);
        rec = { sheet: view.sheet, name: view.name, face: view.img, species: view.species, layers: view.layers, bars: barsOf(view.layers), def: def.def, note: def.note, move: view.move, body: view.body, gear: view.gear, tests: view.tests, state: STATE[state], down: Boolean(state) };
      } else if (tags.length || view) rec = { gone: Boolean(view) };
      if (rec) Object.assign(rec, { tags, marks: tags.map((t) => shortOf(t.n)) });
      seen.set(it, { view, rec });
      return rec;
    }

    /* O que muda numa ficha. Toques seguidos no mais e no menos viram uma gravação só, e a barra anda na hora */
    async function send(id, x, job) {
      x.busy++;
      let doc = x.doc;
      try { doc = Object.assign({}, x.doc, { sheet: await job() }); } catch (err) { K.report(err); }
      x.busy--;
      if (x.busy || x.timer) return;
      const late = x.late;
      x.late = undefined;
      if (sheets.get(id) === x) show(id, x, late === undefined ? doc : late);
    }
    function flush(id, x) {
      const { by } = x;
      clearTimeout(x.timer);
      x.timer = 0;
      x.by = {};
      send(id, x, () => S.bump(id, by));
    }
    function bump(it, key, by) {
      if (camp && camp.has(it)) { camp.bump(it, key, by); return; }
      const x = sheets.get(it.char);
      if (!x || !x.view || x.view.gone) return;
      const layers = x.view.layers.map((l) => (l.key === key ? Object.assign({}, l, { cur: M.clamp(l.cur + by, key === 'pv' ? -l.max : 0, l.max) }) : l));
      x.view = Object.assign({}, x.view, { layers });
      x.by[key] = (x.by[key] || 0) + by;
      clearTimeout(x.timer);
      x.timer = setTimeout(() => flush(it.char, x), 450);
      s.changed();
    }
    function hurt(it, n, type) {
      if (camp && camp.has(it)) { camp.hurt(it, n, type); return; }
      const x = sheets.get(it.char);
      if (x) send(it.char, x, () => S.hurt(it.char, n, type));
    }
    /* Troca a aparência da ficha de um token: look traz só o que muda. Aparece na hora, em todos os tokens dela, e é gravada quando a pessoa para
       de escolher */
    function wear(it, look) {
      const id = it.char;
      const show = () => {
        const rec = closed ? null : who(it);
        if (!rec || !rec.sheet) return;
        learnLook({ id, image: rec.face, species: rec.species, sheet: rec.sheet });
        s.changed();
      };
      const q = { figure: figureFrom(Object.assign({}, M.worn(it), look), who(it).face) };
      const drop = () => { if (trying.get(id) === q) { trying.delete(id); show(); } };
      clearTimeout((trying.get(id) || {}).timer);
      q.timer = setTimeout(() => ctx.saveFigure(id, q.figure).then(() => setTimeout(drop, 2000), (err) => { drop(); K.report(err); }), 1200); // a ficha gravada ainda leva um instante para chegar
      trying.set(id, q);
      show();
    }
    const mine = (it) => Boolean(it.char && S.mine(it.char));
    const wears = (it) => mine(it) || Boolean(camp && camp.gm && camp.has(it)); // se esta pessoa pode trocar a aparência

    const setTags = (it, list) => (camp && camp.has(it) ? camp.setTags(it, list) : s.change([it], { tags: list.length ? list : undefined }));

    const body = (it) => { const { body: v } = who(it) || {}; return v === undefined ? num((it.attrs || {}).corpo) : v; }; // um token avulso guarda o próprio Corpo
    const gear = (it) => (who(it) || {}).gear || {};

    return { camp, follow, who, body, gear, bump, hurt, setTags, mine, wear, wears, destroy() { closed = true; sheets.forEach((x, id) => leave(id, x)); } };
  }

  /* ---------- 3. LIGAR E DESLIGAR ---------- */
  // O token vira o de uma ficha: só o lugar e o tamanho ficam. O nome, a aparência e os números passam a ser os dela
  function linked(it, c) {
    const cat = c.type === 'criatura' ? 'Criatura' : 'Aliado';
    const team = Object.values(B.TEAM).includes(it.color) ? B.TEAM[cat] : it.color;
    return Object.assign({ char: c.id, name: c.name, species: c.species || undefined, cat, color: team, bars: undefined, attrs: undefined, skills: undefined, note: undefined, creature: undefined, tags: undefined }, lookFor(drawnFrom(c)));
  }
  const drawnFrom = (c) => ({ id: c.id, image: c.image || c.thumb || '', species: c.species, sheet: c.sheet }); // uma ficha como vem do banco
  const keptLook = (it) => (it.char ? stored(it.char, lookIn(M.worn(it))) : {}); // a aparência de agora do token de uma ficha, para ele continuar com ela sem a ficha
  // Sem a ligação, o token fica como estava, com os números que a ficha tinha e, se era alguém da arena, com os itens. Os de um personagem continuam na
  // ficha dele
  function loosened(it, rec) {
    const o = Object.assign({ char: undefined, foe: undefined }, keptLook(it));
    if (rec && rec.layers) Object.assign(o, { name: rec.name, bars: rec.layers.slice().reverse().map((l) => ({ name: S.layerName(l.key), now: Math.max(0, l.cur), max: l.max })) });
    if (it.foe && rec && rec.items) o.bag = { items: rec.items.map(K.packed) };
    return o;
  }
  // Escolher de quem é um token. Devolve { id, name, species, thumb } ou null
  async function pickSheet() {
    const own = await ctx.loadChars(ctx.profile().chars);
    return new Promise((resolve) => {
      const list = h('ul', 'mp-sheets');
      let close = null;
      const draw = (text) => {
        const found = text ? own.filter((c) => K.plain(c.name + ' ' + (c.species || '')).includes(K.plain(text))) : own;
        list.replaceChildren(...found.map((c) => {
          const b = button(face(c.image || c.thumb, c.name), 'mp-sheet', () => close(c));
          b.append(h('span', 'mp-sheet__text', h('strong', '', c.name), h('small', '', c.species || 'Sem espécie')));
          return h('li', '', b);
        }));
        if (!found.length) list.replaceChildren(h('li', 'empty', own.length ? 'Nenhuma ficha com esse nome.' : 'Você ainda não tem ficha no perfil. Crie uma em Personagens e ela aparece aqui.'));
      };
      const search = textInput('', null, { max: 60, placeholder: 'Buscar ficha' });
      search.type = 'search';
      search.setAttribute('aria-label', 'Buscar ficha');
      search.addEventListener('input', () => draw(search.value.trim()));
      draw('');
      close = K.modal('De quem é este token?', [own.length > 6 ? search : '', list], (done) => [ghost('Cancelar', () => done(null))], resolve).close;
    });
  }
  function face(src, name) {
    const box = h('span', 'mp-face', src ? '' : (name || '?').trim().slice(0, 2).toUpperCase());
    if (src) { const img = h('img', ''); img.src = src; img.alt = ''; img.draggable = false; box.append(img); }
    return box;
  }

  /* ---------- 4. O PAINEL DE UM TOKEN LIGADO ----------
     o: { links, bags, roll(resultado, nome), change(mudança), unit: metros por casa } */
  const memory = { hit: 5, type: '', test: {} }; // o último dano digitado e o último teste de cada um
  function barRow(it, l, o) {
    const name = S.layerName(l.key);
    const line = h('div', 'mp-life mp-life--' + l.key,
      h('span', 'mp-life__name', name),
      iconButton('minus', 'Tirar 1 de ' + name, () => o.links.bump(it, l.key, -1)),
      numberInput(l.cur, l.key === 'pv' ? -l.max : 0, l.max, 1, (v) => o.links.bump(it, l.key, Math.round(v) - l.cur)),
      h('span', 'mp-life__max', 'de ' + l.max),
      iconButton('plus', 'Somar 1 em ' + name, () => o.links.bump(it, l.key, 1)));
    line.style.setProperty('--part', Math.max(0, l.cur) / l.max);
    line.querySelector('input').setAttribute('aria-label', name);
    return line;
  }
  function tagRow(it, o) {
    const { links } = o;
    const now = () => (links.who(it) || {}).tags || [];
    const chips = now().map((t) => {
      const text = t.n + (t.r ? ' · ' + ctx.plural(t.r, 'rodada', 'rodadas') : '');
      const says = S.conditionText(t.n);
      const name = button(text, 'mp-tag__name', () => { if (!ctx.openTerm(t.n)) ctx.toast(says || t.n + ' não está no Compêndio.'); });
      name.title = says;
      const x = button(icon('close'), 'mp-tag__x', () => links.setTags(it, now().filter((q) => q.n !== t.n)));
      x.setAttribute('aria-label', 'Tirar ' + t.n);
      return h('span', 'mp-tag', name, x);
    });
    const add = button('+ Condição', 'mp-chip', () => (links.camp && links.camp.has(it) ? links.camp.openTags(it) : S.openTags(it.name, { list: now, save: (list) => links.setTags(it, list) })));
    return h('div', 'mp-chips mp-tags', ...chips, add);
  }
  const box = (name, value, title) => { const b = h('div', 'mp-stat', h('span', '', name), h('strong', '', value)); if (title) b.title = title; return b; };
  function sheetForm(it, o) {
    const { links } = o;
    const rec = links.who(it);
    const off = ghost('Desligar da ficha', () => o.change((now) => loosened(now, links.who(now))));
    if (!rec || (!rec.layers && !rec.gone)) return [h('p', 'empty', 'Abrindo a ficha...')];
    if (rec.gone) return [h('p', 'empty', 'A ficha deste token não existe mais.'), row(off)];
    const cells = Math.floor(rec.move / (o.unit || 1.5) + 0.001);
    const hit = numberInput(memory.hit, 1, 999, 1, (v) => { memory.hit = v; });
    const amount = () => Math.round(num(hit.value, 1, 999, 1));
    const life = rec.layers.find((l) => l.key === 'pv') || rec.layers[rec.layers.length - 1];
    const tests = rec.tests ? rec.tests() : [];
    const key = it.char || it.foe;
    const pick = select(tests.map((t) => [t.id, t.label]), memory.test[key] || (tests[0] || {}).id, (v) => { memory.test[key] = v; });
    return [
      h('div', 'mp-who', K.tokenThumb(it, 48) || face(rec.face, rec.name), h('div', 'mp-who__text', h('strong', '', rec.name), h('small', '', [rec.state, rec.says || rec.species].filter(Boolean).join(' · ')))),
      ...(o.bags ? o.bags.opener(it) : []),
      ...rec.layers.slice().reverse().map((l) => barRow(it, l, o)),
      row(field('Quanto', hit), field('Tipo do dano', select([['', 'Sem tipo']].concat(S.types().map((t) => [t, t])), memory.type, (v) => { memory.type = v; }))),
      row(danger('Dano', () => links.hurt(it, amount(), memory.type)), life && ghost('Cura', () => links.bump(it, life.key, Math.min(amount(), life.max - life.cur)))),
      h('div', 'mp-stats', box('Defesa', String(rec.def), rec.note), box('Deslocamento', K.metres(rec.move, 1) + ' m · ' + ctx.plural(cells, 'casa', 'casas'))),
      tagRow(it, o),
      tests.length && o.roll && row(field('Teste', pick), h('div', 'mp-row__end', primary('Rolar', () => o.roll(ctx.rollTest(tests.find((t) => t.id === pick.value).make()), rec.name, it)))),
      it.char && row(ghost('Abrir a ficha', () => window.open('#/character/' + encodeURIComponent(it.char), '_blank')), off)
    ].filter(Boolean);
  }
  // Num token avulso: o botão que liga, e as condições dele
  async function linkTo(it, o) {
    const c = await pickSheet();
    if (!c) return;
    // Uma ficha sem retrato e sem boneco escolhido fica com a aparência deste token
    if (!drawnFrom(c).image && !(c.sheet && c.sheet.figure) && (isPhoto(it.img) || M.figureOf(it))) {
      const figure = figureFrom(it, '');
      ctx.saveFigure(c.id, figure).catch(K.report);
      c.sheet = Object.assign({}, c.sheet, { figure });
    }
    o.link(it, linked(it, c));
    if (it.bag && it.bag.items.length) ctx.toast('O token agora usa o inventário da ficha. Os itens que ele guardava voltam quando você desligar a ficha.');
  }

  Object.assign(K, { createLinks, sheetForm, tagRow, linkTo, linked, loosened, brought, keptLook, learnLook, lookFor, drawnFrom, face, barsOf, shortOf, STATE });
})();
