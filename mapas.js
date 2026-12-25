/* =====================================================================
   VORTEX | mapas.js
   Telas da aba Mapas: início (mapas, mesas, biblioteca, packs) e o editor,
   que serve para um mapa do perfil e para uma mesa ao vivo.
   Usa mapas-motor.js (desenho) e mapas-banco.js (dados). O app.js entrega os
   utilitários do site em init() e chama show() e leave() pela navegação.
   Índice: 1 Peças · 2 Formulários · 3 Início · 4 Biblioteca e packs
           5 Abrir mapa ou mesa · 6 Editor · 7 Navegação
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const B = window.VORTEX_MAPAS_BANCO;
  const { clamp } = M;
  let ctx = null; // utilitários do site
  let h = null;
  let root = null;
  let bank = null;
  let bankKey = '';
  let editor = null; // editor aberto: { destroy }
  let turn = 0; // muda a cada navegação: resposta atrasada de outra tela é descartada
  let saving = Promise.resolve(); // último salvamento em andamento
  let clipboard = [];
  let search = '';

  /* =====================================================================
     1. PEÇAS
     ===================================================================== */
  const round = (v, step) => Math.round(v / step) * step;
  const num = (v, min, max, fallback) => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? clamp(n, min, max) : fallback; };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const plain = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const fail = (text) => Object.assign(new Error(text), { shown: true });
  function friendly(err) {
    if (err && err.shown) return err.message;
    if (err && err.code === 'permission-denied') return 'O Firebase ainda não liberou os mapas. Quem cuida do site precisa publicar as regras novas (firestore.rules).';
    if (err && err.code === 'resource-exhausted') return 'O limite gratuito de hoje do Firebase acabou. Ele volta amanhã.';
    return ctx.errorMessage(err);
  }
  const report = (err) => ctx.toast(friendly(err));
  const run = (fn) => (...args) => Promise.resolve().then(() => fn(...args)).catch(report);

  const ICONS = {
    select: 'M5 3l14 8-6 2-3 6z', pan: 'M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3',
    paint: 'M14 4l6 6-8 8-6-6zM6 12l-2 8 8-2', room: 'M4 5h16v14H4zM4 12h7M15 12h5M12 5v3', pen: 'M4 20l4-1L20 7l-3-3L5 16zM14 7l3 3',
    rect: 'M4 6h16v12H4z', circle: 'M12 4a8 8 0 1 0 .01 0z', light: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10c1 1 1 2 1 3h6c0-1 0-2 1-3a6 6 0 0 0-4-10z',
    measure: 'M3 16L16 3l5 5L8 21zM7 12l2 2M10 9l3 3M13 6l2 2', undo: 'M9 7L4 12l5 5M4 12h10a6 6 0 0 1 6 6', redo: 'M15 7l5 5-5 5M20 12H10a6 6 0 0 0-6 6',
    back: 'M15 5l-7 7 7 7', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
    eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 .01 0z', eyeoff: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM4 4l16 16',
    lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3', unlock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 7.5-2', up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6', trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13'
  };
  function icon(name) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    const path = document.createElementNS(NS, 'path');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'mp-icon');
    path.setAttribute('d', ICONS[name]);
    svg.append(path);
    return svg;
  }
  function button(label, cls, fn) {
    const b = h('button', cls, label);
    b.type = 'button';
    b.addEventListener('click', run(fn));
    return b;
  }
  const primary = (label, fn) => button(label, 'btn btn--primary btn--sm', fn);
  const ghost = (label, fn) => button(label, 'btn btn--ghost btn--sm', fn);
  const danger = (label, fn) => button(label, 'btn btn--danger btn--sm', fn);
  function iconButton(name, label, fn, pressed) {
    const b = button(icon(name), 'mp-ibtn', fn);
    b.title = label;
    b.setAttribute('aria-label', label);
    if (pressed !== undefined) b.setAttribute('aria-pressed', String(Boolean(pressed)));
    return b;
  }
  let fieldId = 0;
  function field(label, control, hint) {
    control.id = 'mp-f' + (++fieldId);
    const l = h('label', 'field__label', label);
    l.htmlFor = control.id;
    return h('div', 'field', l, control, hint && h('p', 'field__hint', hint));
  }
  function textInput(value, onChange, o) {
    const i = h(o && o.long ? 'textarea' : 'input', 'input');
    i.value = value === undefined ? '' : value;
    i.maxLength = (o && o.max) || 80;
    if (o && o.placeholder) i.placeholder = o.placeholder;
    if (onChange) i.addEventListener('change', () => onChange(i.value.trim()));
    return i;
  }
  function numberInput(value, min, max, step, onChange) {
    const i = h('input', 'input');
    i.type = 'number'; i.min = min; i.max = max; i.step = step; i.value = Math.round(value * 100) / 100;
    i.addEventListener('change', () => { const v = num(i.value, min, max, value); i.value = v; onChange(v); });
    return i;
  }
  // onLive roda enquanto arrasta; onChange, ao soltar
  function slider(value, min, max, step, onLive, onChange) {
    const i = h('input', 'mp-range');
    i.type = 'range'; i.min = min; i.max = max; i.step = step; i.value = value;
    i.addEventListener('input', () => onLive(Number(i.value)));
    i.addEventListener('change', () => onChange(Number(i.value)));
    return i;
  }
  function colorInput(value, onChange) {
    const i = h('input', 'mp-color');
    i.type = 'color'; i.value = value;
    i.addEventListener('change', () => onChange(i.value));
    return i;
  }
  function select(options, value, onChange) {
    const s = h('select', 'input');
    options.forEach(([v, label]) => { const o = h('option', '', label); o.value = v; s.append(o); });
    s.value = value;
    s.addEventListener('change', () => onChange(s.value));
    return s;
  }
  function check(label, value, onChange) {
    const i = h('input', '');
    i.type = 'checkbox'; i.checked = Boolean(value);
    i.addEventListener('change', () => onChange(i.checked));
    return h('label', 'mp-check', i, label);
  }
  const row = (...kids) => h('div', 'mp-row', ...kids);
  // Troca o conteúdo mantendo o foco no campo que ocupa o mesmo lugar
  function refill(box, nodes) {
    const fields = () => Array.from(box.querySelectorAll('input, textarea, select, button'));
    const at = fields().indexOf(document.activeElement);
    box.replaceChildren(...nodes);
    const next = at >= 0 && fields()[at];
    if (next) { next.focus({ preventScroll: true }); if (next.select && next.type !== 'range' && next.type !== 'color') next.select(); }
  }
  const pickFile = (accept) => new Promise((resolve) => {
    const i = h('input', '');
    i.type = 'file'; i.accept = accept;
    i.addEventListener('change', () => resolve(i.files[0] || null));
    i.addEventListener('cancel', () => resolve(null));
    i.click();
  });
  async function pickImage(maxSide, transparent) {
    const file = await pickFile('image/*');
    if (!file) return null;
    ctx.toast('Enviando a imagem...');
    return { ref: await bank.addImage(await B.shrinkImage(file, maxSide, transparent)), name: file.name.replace(/\.[^.]+$/, '').slice(0, 60) };
  }

  // Imagens prontas para desenhar. "char:ID" é o retrato atual de uma ficha do site.
  const thumbs = new Set();
  const getImage = M.imageCache(async (ref) => {
    if (ref.indexOf('char:') !== 0) return bank.imageData(ref);
    const c = await ctx.db().getCharacter(ref.slice(5));
    return c ? c.image || c.thumb : '';
  }, () => {
    if (editor) editor.draw();
    thumbs.forEach((t) => { if (t.canvas.isConnected) t.paint(); else thumbs.delete(t); });
  });
  function assetThumb(a) {
    if (a.thumb) { const img = h('img', 'mp-thumb'); img.src = a.thumb; img.alt = ''; img.draggable = false; return img; }
    const canvas = h('canvas', 'mp-thumb');
    const side = canvas.width = canvas.height = 128;
    const paint = () => {
      const c = canvas.getContext('2d');
      const items = a.kind === 'set' ? a.data.items : [Object.assign({}, a.data, { x: 0, y: 0 })];
      const size = a.kind === 'set' ? Math.max(a.data.w, a.data.h) : a.kind === 'token' ? a.data.size * 0.95 : Math.max(a.data.w || 1, a.data.h || 1);
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, side, side);
      const s = (side * 0.9) / size;
      c.setTransform(s, 0, 0, s, side / 2, side / 2);
      items.forEach((it) => M.drawItem(c, it, getImage));
    };
    paint();
    thumbs.add({ canvas, paint });
    return canvas;
  }

  /* =====================================================================
     2. FORMULÁRIOS
     ===================================================================== */
  // Janela simples; some do documento ao fechar. onClose recebe o que foi passado a close().
  function modal(title, body, actions, onClose) {
    const dlg = h('dialog', 'dialog mp-dialog');
    let result = null;
    const close = (v) => { result = v === undefined ? null : v; ctx.closeDialog(dlg); };
    const head = h('h2', '', title);
    head.id = 'mp-f' + (++fieldId);
    dlg.setAttribute('aria-labelledby', head.id);
    dlg.append(head, ...body, h('div', 'dialog__actions', ...actions(close)));
    dlg.addEventListener('close', (ev) => { if (ev.target !== dlg) return; dlg.remove(); if (onClose) onClose(result); });
    document.body.append(dlg);
    ctx.openDialog(dlg);
    return { dlg, close };
  }
  // Pergunta alguns campos: [{ key, label, value, options, type, min, max, long, hint }]. Devolve os valores ou null.
  function ask(title, fields, ok) {
    return new Promise((resolve) => {
      const values = Object.fromEntries(fields.map((f) => [f.key, f.value]));
      const set = (key) => (v) => { values[key] = v; };
      const nodes = fields.map((f) => {
        if (f.type === 'check') return check(f.label, f.value, set(f.key));
        if (f.type === 'color') return field(f.label, colorInput(f.value, set(f.key)), f.hint);
        if (f.type === 'number') return field(f.label, numberInput(f.value, f.min, f.max, 1, set(f.key)), f.hint);
        if (f.options) return field(f.label, select(f.options, f.value, set(f.key)), f.hint);
        return field(f.label, textInput(f.value, set(f.key), { long: f.long, max: f.long ? 600 : f.max }), f.hint);
      });
      const form = h('form', 'mp-form', ...nodes);
      const { dlg, close } = modal(title, [form], (done) => {
        const send = h('button', 'btn btn--primary btn--sm', ok || 'Salvar');
        send.type = 'submit';
        send.setAttribute('form', 'mp-ask');
        return [ghost('Cancelar', () => done(null)), send];
      }, resolve);
      form.id = 'mp-ask';
      form.addEventListener('submit', (ev) => {
        ev.preventDefault();
        if (document.activeElement && form.contains(document.activeElement)) document.activeElement.blur(); // Enter: o campo ainda não avisou a mudança
        const empty = fields.findIndex((f) => f.required && !values[f.key]);
        if (empty >= 0) { nodes[empty].querySelector('input').focus(); return; }
        close(values);
      });
      const first = dlg.querySelector('input:not([type="checkbox"]), select');
      if (first) { first.focus(); if (first.select) first.select(); }
    });
  }

  // Escolhe gerador, tamanho e tema com prévia. base: { theme, cols, rows }; full: também pergunta nome e tema
  function askMap(title, base, full, ok) {
    return new Promise((resolve) => {
      const SIZES = [['20x15', 'Pequeno (20 × 15)'], ['30x20', 'Médio (30 × 20)'], ['40x30', 'Grande (40 × 30)'], ['60x40', 'Enorme (60 × 40)'], ['', 'Outro tamanho']];
      const v = { name: '', theme: base.theme, gen: 'dungeon', cols: base.cols, rows: base.rows, rooms: 9, water: true, seed: Math.floor(Math.random() * 1e6) };
      let rows = null;
      const canvas = h('canvas', 'mp-preview');
      const box = h('div', 'mp-form');
      const refresh = () => {
        const gen = M.GENERATORS.find((g) => g.id === v.gen);
        rows = gen ? gen.make(v.cols, v.rows, v.seed, v) : M.emptyRows(v.cols, v.rows);
        const floor = { id: 'p', rows };
        M.snapshot({ theme: v.theme, texture: true, dark: 0, grid: { show: true, type: 'square', color: '#000000', alpha: 0.15 }, layers: [], floors: [floor], items: [] }, 'p', 560, getImage, canvas);
      };
      const set = (key) => (value) => { v[key] = value; refresh(); };
      const build = () => {
        const size = v.cols + 'x' + v.rows;
        const known = !v.custom && SIZES.some((s) => s[0] === size);
        const parts = [];
        if (full) parts.push(field('Nome', textInput(v.name, (t) => { v.name = t; }, { placeholder: 'Ex.: Cripta do Porto' })));
        parts.push(row(
          field('Começar com', select(M.GENERATORS.map((g) => [g.id, g.name]).concat([['', 'Mapa vazio']]), v.gen, (g) => { v.gen = g; build(); refresh(); })),
          field('Tamanho em casas', select(SIZES, known ? size : '', (t) => { v.custom = !t; if (t) [v.cols, v.rows] = t.split('x').map(Number); build(); refresh(); }))
        ));
        if (!known) parts.push(row(field('Largura', numberInput(v.cols, M.MIN_SIDE, M.MAX_SIDE, 1, (n) => set('cols')(Math.round(n)))), field('Altura', numberInput(v.rows, M.MIN_SIDE, M.MAX_SIDE, 1, (n) => set('rows')(Math.round(n))))));
        if (full) parts.push(field('Tema', select(Object.keys(M.THEMES).map((t) => [t, M.THEMES[t].name]), v.theme, set('theme'))));
        if (v.gen === 'dungeon') parts.push(field('Salas', numberInput(v.rooms, 2, 30, 1, (n) => set('rooms')(Math.round(n)))));
        if (v.gen === 'cave') parts.push(check('Com poças de água', v.water, set('water')));
        if (v.gen) parts.push(row(field('Semente', numberInput(v.seed, 0, 999999, 1, (n) => set('seed')(Math.round(n))), 'O mesmo número dá sempre o mesmo mapa.'), h('div', 'mp-row__end', ghost('Sortear outro', () => { v.seed = Math.floor(Math.random() * 1e6); build(); refresh(); }))));
        box.replaceChildren(...parts);
      };
      build();
      const { dlg } = modal(title, [h('div', 'mp-newmap', box, canvas)], (done) => [ghost('Cancelar', () => done(null)), primary(ok, () => done({ name: v.name || 'Mapa sem nome', theme: v.theme, rows }))], resolve);
      dlg.classList.add('mp-dialog--wide');
      refresh();
    });
  }

  /* Campos de um item, usados no painel do editor e na biblioteca.
     o: change(patch) grava (patch pode ser uma função do item atual); preview(patch) só mostra; roll(resultado) publica um teste */
  function itemForm(it, o) {
    const live = (key, value, min, max, step) => slider(value, min, max, step, (v) => o.preview({ [key]: v }), (v) => o.change({ [key]: v }));
    const imageRow = (side) => row(
      ghost(it.img ? 'Trocar imagem' : 'Pôr imagem', async () => { const img = await pickImage(side, true); if (img) o.change({ img: img.ref }); }),
      it.img && ghost('Tirar imagem', () => o.change({ img: '' }))
    );
    if (it.k === 'token') {
      const attrs = Object.assign({ corpo: 0, precisao: 0, essencia: 0 }, it.attrs);
      const skills = it.skills || [];
      const bars = it.bars || [];
      // as listas partem sempre do item atual, para uma mudança não desfazer a anterior
      const edit = (key, i, patch) => o.change((now) => ({ [key]: now[key].map((x, j) => (j === i ? Object.assign({}, x, typeof patch === 'function' ? patch(x) : patch) : x)) }));
      const drop = (key, i) => o.change((now) => ({ [key]: now[key].filter((_, j) => j !== i) }));
      const add = (key, x) => o.change((now) => ({ [key]: (now[key] || []).concat(x) }));
      const ATTR = [['corpo', 'Corpo'], ['precisao', 'Precisão'], ['essencia', 'Essência']];
      const test = { attr: 'corpo', skill: '' };
      return [
        field('Nome', textInput(it.name, (v) => o.change({ name: v }))),
        row(field('Tipo', select(B.CATEGORIES.map((c) => [c, c]), it.cat || 'Aliado', (v) => o.change({ cat: v }))), field('Tamanho', select([['1', '1 casa'], ['2', '2 casas'], ['3', '3 casas'], ['4', '4 casas']], String(it.size || 1), (v) => o.change({ size: Number(v) }))), field('Cor', colorInput(it.color || '#2b7896', (v) => o.change({ color: v })))),
        it.char ? row(ghost('Abrir a ficha', () => window.open('#/character/' + encodeURIComponent(it.char), '_blank'))) : imageRow(512),
        h('h3', 'mp-sub', 'Barras'),
        ...bars.map((b, i) => h('div', 'mp-bar mp-bar--wrap',
          textInput(b.name, (v) => edit('bars', i, { name: v }), { max: 20 }),
          iconButton('minus', 'Tirar 1 de ' + b.name, () => edit('bars', i, (x) => ({ now: Math.max(0, x.now - 1) }))),
          numberInput(b.now, 0, 9999, 1, (v) => edit('bars', i, { now: v })),
          iconButton('plus', 'Somar 1 em ' + b.name, () => edit('bars', i, (x) => ({ now: Math.min(x.max, x.now + 1) }))),
          h('span', '', 'de'),
          numberInput(b.max, 1, 9999, 1, (v) => edit('bars', i, { max: v })),
          iconButton('trash', 'Apagar a barra ' + b.name, () => drop('bars', i)))),
        row(ghost('Nova barra', () => add('bars', { name: bars.length ? 'Barra' : 'Vida', now: 10, max: 10 }))),
        h('h3', 'mp-sub', 'Atributos e perícias'),
        row(...ATTR.map(([id, label]) => field(label, numberInput(attrs[id], -5, 20, 1, (v) => o.change((now) => ({ attrs: Object.assign({}, attrs, now.attrs, { [id]: v }) })))))),
        ...skills.map((s, i) => h('div', 'mp-bar', textInput(s.name, (v) => edit('skills', i, { name: v }), { max: 30 }), numberInput(s.val, -5, 20, 1, (v) => edit('skills', i, { val: v })), iconButton('trash', 'Apagar ' + s.name, () => drop('skills', i)))),
        row(ghost('Nova perícia', () => add('skills', { name: 'Perícia', val: 1 }))),
        o.roll && row(
          field('Testar', select(ATTR, test.attr, (v) => { test.attr = v; })),
          field('com', select([['', 'Só o atributo']].concat(skills.map((s, i) => [String(i), s.name])), '', (v) => { test.skill = v; })),
          h('div', 'mp-row__end', primary('Rolar', () => {
            const s = skills[test.skill];
            const attrName = ATTR.find((a) => a[0] === test.attr)[1];
            return o.roll(ctx.rollTest({ label: attrName + (s ? ' + ' + s.name : ''), attrName, attr: attrs[test.attr], skillName: s ? s.name : '', skill: s ? s.val : 0 }), it.name);
          }))
        ),
        field('Anotações', textInput(it.note, (v) => o.change({ note: v }), { long: true, max: 1000 }))
      ].filter(Boolean);
    }
    if (it.k === 'obj') {
      return [
        field('Nome', textInput(it.name, (v) => o.change({ name: v }))),
        !it.img && field('Emoji', textInput(it.emoji, (v) => o.change({ emoji: v || '📦' }), { max: 12 }), 'Aparece enquanto o objeto não tem imagem.'),
        imageRow(768),
        row(field('Largura', numberInput(it.w, 0.25, 40, 0.25, (v) => o.change({ w: v }))), field('Altura', numberInput(it.h, 0.25, 40, 0.25, (v) => o.change({ h: v })))),
        field('Rotação', live('rot', it.rot || 0, 0, 355, 5))
      ].filter(Boolean);
    }
    if (it.k === 'light') return [
      row(field('Cor', colorInput(it.color, (v) => o.change({ color: v }))), field('Alcance em casas', live('r', it.r, 1, 20, 0.5))),
      field('Força', live('power', it.power || 1, 0.1, 1, 0.1))
    ];
    return [ // traço, retângulo e círculo
      row(field('Cor', colorInput(it.color, (v) => o.change({ color: v }))), field('Espessura', live('width', it.width || 0.1, 0.05, 3, 0.05))),
      it.k === 'rect' && row(field('Largura', numberInput(it.w, 0.25, 100, 0.25, (v) => o.change({ w: v }))), field('Altura', numberInput(it.h, 0.25, 100, 0.25, (v) => o.change({ h: v })))),
      it.k === 'circle' && field('Raio', numberInput(it.r, 0.25, 50, 0.25, (v) => o.change({ r: v })))
    ].filter(Boolean);
  }

  /* =====================================================================
     3. INÍCIO DA ABA
     ===================================================================== */
  const TABS = [['', 'Mapas'], ['mesas', 'Mesas'], ['biblioteca', 'Biblioteca'], ['packs', 'Packs']];
  function page(tab, actions, body) {
    const nav = h('nav', 'mp-tabs', ...TABS.map(([id, label]) => {
      const a = h('a', '', label);
      a.href = '#/mapas' + (id ? '/' + id : '');
      if (id === tab) a.setAttribute('aria-current', 'page');
      return a;
    }));
    nav.setAttribute('aria-label', 'Partes dos mapas');
    const title = h('h1', '', 'Mapas');
    title.tabIndex = -1;
    root.replaceChildren(h('div', 'screen__head', title), nav, actions.length ? h('div', 'mp-actions', ...actions) : '', ...body);
  }
  const loading = () => h('p', 'empty', 'Carregando...');
  const when = (ms) => (ms ? new Date(ms).toLocaleDateString('pt-BR') : '');
  function card(a, meta, open, extra) {
    const b = button('', 'mp-card__open', open);
    b.append(assetThumb(a), h('span', 'mp-card__name', a.name), h('span', 'mp-card__meta', meta));
    return h('li', 'mp-card', b, extra && extra.length ? h('div', 'mp-card__actions', ...extra) : null);
  }
  const grid = (cards, empty) => (cards.length ? h('ul', 'mp-grid', ...cards) : h('p', 'empty', empty));

  function newScene(name, theme, rows) {
    return {
      name, theme, texture: true, dark: 0, shown: '',
      grid: { show: true, type: 'square', color: '#000000', alpha: 0.25, snap: true, unit: 1.5 },
      layers: [{ id: 'cena', name: 'Cenário' }, { id: 'tokens', name: 'Personagens' }, { id: 'segredos', name: 'Segredos', hidden: true }],
      floors: [{ id: 'f1', name: 'Térreo', order: 0, rows }],
      items: []
    };
  }
  const sceneThumb = (scene) => {
    try { return M.snapshot(scene, scene.floors[0].id, 260, getImage).toDataURL('image/jpeg', 0.7); }
    catch (e) { return ''; } // imagem de outro site: o navegador não deixa copiar
  };

  async function homeMaps(mine) {
    const create = primary('Novo mapa', async () => {
      const v = await askMap('Novo mapa', { theme: 'pedra', cols: 30, rows: 20 }, true, 'Criar mapa');
      if (v) await saveNewMap(newScene(v.name, v.theme, v.rows));
    });
    const load = ghost('Importar do Dungeondraft', async () => {
      const file = await pickFile('.dd2vtt,.uvtt,.df2vtt,.json');
      if (!file) return;
      let vtt;
      try { vtt = M.readVtt(await file.text()); } catch (e) { throw fail(e.message); }
      ctx.toast('Importando o mapa...');
      const blob = await (await fetch(vtt.image)).blob();
      const scene = newScene(file.name.replace(/\.[^.]+$/, '').slice(0, 60), 'pedra', M.emptyRows(vtt.cols, vtt.rows));
      scene.floors[0].bg = await bank.addImage(await B.shrinkImage(blob, 2600, false));
      scene.items = vtt.lights.map((l, i) => Object.assign(l, { id: B.newId(), f: 'f1', l: 'cena', z: i }));
      await saveNewMap(scene);
    });
    page('', [create, load], [loading()]);
    const maps = (await bank.assets()).filter((a) => a.kind === 'map').sort((a, b) => b.updatedAt - a.updatedAt);
    if (mine !== turn) return;
    page('', [create, load], [grid(maps.map((a) => card(a, 'Salvo em ' + when(a.updatedAt), () => ctx.go('mapas', 'mapa/' + a.id), [
      ghost('Abrir mesa', () => createTable(a.data)),
      ghost('Duplicar', async () => { const data = Object.assign(B.clone(a.data), { name: ('Cópia de ' + a.name).slice(0, 80) }); await bank.saveAsset({ kind: 'map', name: data.name, thumb: a.thumb, data }); return homeMaps(turn); }),
      danger('Excluir', async () => {
        if (!await ctx.askConfirm({ title: 'Excluir ' + a.name + '?', text: 'O mapa some do seu perfil em todos os aparelhos.', ok: 'Excluir' })) return;
        await bank.removeAsset(a.id);
        return homeMaps(turn);
      })
    ])), 'Nenhum mapa ainda. Crie o primeiro em "Novo mapa": dá para gerar uma masmorra pronta e só ajustar.')]);
  }
  async function saveNewMap(scene) {
    const id = await bank.saveAsset({ kind: 'map', name: scene.name, thumb: sceneThumb(scene), data: scene });
    ctx.go('mapas', 'mapa/' + id);
  }

  async function homeTables(mine) {
    const account = await bank.account();
    if (mine !== turn) return;
    const code = textInput('', null, { max: 6, placeholder: 'Ex.: VX7K2Q' });
    code.classList.add('input--code');
    const form = h('form', 'mp-join', field('Código da mesa', code), h('button', 'btn btn--primary', 'Entrar'));
    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const c = code.value.trim().toUpperCase();
      if (TABLE_CODE.test(c)) ctx.go('mapas', c); else ctx.toast('O código da mesa tem 6 letras e números.');
    });
    const create = ghost('Criar mesa', async () => {
      const maps = (await bank.assets()).filter((a) => a.kind === 'map');
      const v = await ask('Criar mesa', [
        { key: 'name', label: 'Nome da mesa', value: 'Mesa de ' + (ctx.profile().name || 'jogo'), required: true },
        { key: 'map', label: 'Mapa', value: '', options: [['', 'Começar com um mapa vazio']].concat(maps.map((m) => [m.id, m.name])) }
      ], 'Criar mesa');
      if (!v) return;
      const map = maps.find((m) => m.id === v.map);
      const scene = map ? B.clone(map.data) : newScene('', 'pedra', M.emptyRows(30, 20).map((r) => '#'.repeat(r.length)));
      await createTable(Object.assign(scene, { name: v.name }));
    });
    const rows = account.tables.map((t) => {
      const a = h('a', 'row__open', h('span', 'row__main', h('span', 'row__title', t.name), h('span', 'row__meta', t.gm ? 'Você mestra' : 'Você joga')), h('span', 'code-tag', t.code));
      a.href = '#/mapas/' + t.code;
      return h('li', 'row', a, t.gm
        ? danger('Excluir', async () => {
          if (!await ctx.askConfirm({ title: 'Excluir ' + t.name + '?', text: 'A mesa some para todos, com os itens e as rolagens. Os mapas salvos no perfil continuam.', ok: 'Excluir' })) return;
          await bank.removeTable(t.code);
          await bank.forgetTable(t.code);
          return homeTables(turn);
        })
        : ghost('Tirar da lista', async () => { await bank.forgetTable(t.code); return homeTables(turn); }));
    });
    page('mesas', [create], [form, rows.length ? h('ul', 'rows', ...rows) : h('p', 'empty', 'Nenhuma mesa ainda. Crie uma para jogar com o grupo ou entre com o código que o mestre passou.')]);
  }

  /* =====================================================================
     4. BIBLIOTECA E PACKS
     ===================================================================== */
  const KIND = { token: 'Token', obj: 'Objeto', set: 'Estrutura', map: 'Mapa' };
  const metaOf = (a) => [KIND[a.kind], a.kind === 'token' ? a.data.cat : '', a.folder].filter(Boolean).join(' · ');
  const matches = (a, text) => plain(a.name + ' ' + (a.folder || '') + ' ' + (a.data.cat || '')).includes(plain(text));
  const BLANK = {
    token: () => ({ k: 'token', name: 'Novo token', cat: 'Aliado', size: 1, color: '#2b7896', bars: [{ name: 'Vida', now: 10, max: 10 }] }),
    obj: () => ({ k: 'obj', name: 'Novo objeto', emoji: '📦', w: 1, h: 1 })
  };

  // Edita um token ou objeto da biblioteca. Devolve o item pronto para salvar, ou null.
  function editAsset(a) {
    if (a.kind === 'set' || a.kind === 'map') {
      return ask('Editar ' + KIND[a.kind].toLowerCase(), [{ key: 'name', label: 'Nome', value: a.name, required: true }, { key: 'folder', label: 'Pasta', value: a.folder }])
        .then((v) => v && Object.assign({}, a, v, a.kind === 'map' ? { data: Object.assign({}, a.data, { name: v.name }) } : null));
    }
    return new Promise((resolve) => {
      let data = B.clone(a.data);
      let folder = a.folder || '';
      const box = h('div', 'mp-form');
      const thumb = h('div', 'mp-editthumb');
      const show = () => thumb.replaceChildren(assetThumb({ kind: a.kind, data }));
      const build = () => {
        show();
        refill(box, itemForm(data, {
          change: (p) => { data = Object.assign({}, data, typeof p === 'function' ? p(data) : p); setTimeout(build); }, // depois de o foco passar ao próximo campo
          preview: (p) => { data = Object.assign({}, data, p); show(); }
        }).concat(field('Pasta', textInput(folder, (v) => { folder = v; }), 'Agrupa os itens na biblioteca.')));
      };
      build();
      modal(a.id ? 'Editar ' + a.name : data.name, [thumb, box], (done) => [ghost('Cancelar', () => done(null)), primary('Salvar', () => done(Object.assign({}, a, { name: data.name || 'Sem nome', folder, data })))], resolve);
    });
  }
  // Lista com busca, agrupada por pasta. make(a) devolve o cartão
  function assetList(list, make, empty) {
    const out = h('div', '');
    const paint = () => {
      const found = list.filter((a) => matches(a, search));
      const folders = Array.from(new Set(found.map((a) => a.folder || ''))).sort((a, b) => a.localeCompare(b, 'pt-BR'));
      out.replaceChildren(...(found.length ? folders.map((f) => h('section', 'mp-folder', folders.length > 1 && h('h3', 'mp-sub', f || 'Sem pasta'), h('ul', 'mp-grid', ...found.filter((a) => (a.folder || '') === f).map(make)))) : [h('p', 'empty', list.length ? 'Nada encontrado.' : empty)]));
    };
    const inp = textInput(search, null, { placeholder: 'Buscar por nome, tipo ou pasta' });
    inp.type = 'search';
    inp.setAttribute('aria-label', 'Buscar na lista');
    inp.addEventListener('input', () => { search = inp.value; paint(); });
    paint();
    return [list.length > 6 ? inp : '', out];
  }

  async function homeLibrary(mine) {
    const again = () => homeLibrary(turn);
    const make = (kind) => async () => { const a = await editAsset({ kind, folder: '', data: BLANK[kind]() }); if (a) { await bank.saveAsset(a); return again(); } };
    const actions = [primary('Novo token', make('token')), ghost('Novo objeto', make('obj'))];
    page('biblioteca', actions, [loading()]);
    const list = (await bank.assets()).filter((a) => a.kind !== 'map');
    if (mine !== turn) return;
    page('biblioteca', actions, assetList(list, (a) => card(a, metaOf(a), async () => { const v = await editAsset(a); if (v) { await bank.saveAsset(v); return again(); } }, [
      ghost('Pôr num pack', () => sendToPack(a)),
      danger('Excluir', async () => { if (await ctx.askConfirm({ title: 'Excluir ' + a.name + '?', text: 'Some da sua biblioteca. O que já está nos mapas continua lá.', ok: 'Excluir' })) { await bank.removeAsset(a.id); return again(); } })
    ]), 'Sua biblioteca está vazia. Crie tokens e objetos aqui, ou selecione itens dentro de um mapa e toque em "Guardar na biblioteca".'));
  }
  async function sendToPack(a) {
    const packs = await bank.myPacks();
    if (!packs.length) throw fail('Crie um pack primeiro, na aba Packs.');
    const v = await ask('Pôr ' + a.name + ' num pack', [{ key: 'pack', label: 'Pack', value: packs[0].id, options: packs.map((p) => [p.id, p.name]) }], 'Pôr no pack');
    if (!v) return;
    await bank.saveAsset(Object.assign({}, a, { id: '' }), v.pack);
    ctx.toast(a.name + ' está no pack.');
  }

  const PACK_FIELDS = (p) => [
    { key: 'name', label: 'Nome', value: p.name || '', required: true, max: 60 },
    { key: 'desc', label: 'Descrição', value: p.desc || '', long: true },
    { key: 'niche', label: 'Tema', value: p.niche || B.NICHES[0], options: B.NICHES.map((n) => [n, n]) },
    { key: 'color', label: 'Cor', value: p.color || '#63d6e8', type: 'color' },
    { key: 'public', label: 'Publicar para todos', value: p.public, type: 'check' }
  ];
  function packCard(p, note) {
    const a = h('a', 'mp-pack', h('span', 'mp-pack__name', p.name), h('span', 'mp-card__meta', [p.niche, note].filter(Boolean).join(' · ')), h('span', 'mp-pack__desc', p.desc || ''));
    a.href = '#/mapas/pack/' + p.id;
    a.style.setProperty('--pack', p.color);
    return h('li', '', a);
  }
  async function homePacks(mine) {
    const create = primary('Novo pack', async () => {
      const v = await ask('Novo pack', PACK_FIELDS({}), 'Criar pack');
      if (!v) return;
      const id = B.newId();
      await bank.savePack(id, Object.assign(v, { public: Boolean(v.public), owner: (await bank.account()).owner, author: ctx.profile().name || 'Anônimo' }));
      ctx.go('mapas', 'pack/' + id);
    });
    page('packs', [create], [loading()]);
    const [own, shared, account] = await Promise.all([bank.myPacks(), bank.publicPacks(), bank.account()]);
    if (mine !== turn) return;
    const others = shared.filter((p) => p.owner !== account.owner);
    const section = (title, list) => (list.length ? [h('h2', 'mp-sub', title), h('ul', 'mp-packs', ...list)] : []);
    page('packs', [create], [
      ...section('Seus packs', own.map((p) => packCard(p, p.public ? 'Publicado' : 'Só você vê'))),
      ...section('Packs do Vortex', B.SEED_PACKS.map((p) => packCard(p, p.assets.length + ' itens'))),
      ...section('Publicados por outras pessoas', others.map((p) => packCard(p, 'por ' + p.author + (account.packs.includes(p.id) ? ' · em uso' : ''))))
    ]);
  }
  async function packPage(id, mine) {
    page('packs', [], [loading()]);
    const again = () => packPage(id, turn);
    const account = await bank.account();
    const p = B.SEED_PACKS.find((x) => x.id === id) || await bank.pack(id);
    if (!p) { if (mine === turn) page('packs', [], [h('p', 'empty', 'Este pack não existe mais.')]); return; }
    const assets = p.seed ? p.assets : await bank.assets(id);
    if (mine !== turn) return;
    const own = !p.seed && p.owner === account.owner;
    const used = account.packs.includes(id);
    const actions = [];
    if (own) {
      actions.push(primary('Pôr itens da biblioteca', async () => {
        const list = (await bank.assets()).filter((a) => a.kind !== 'map');
        if (!list.length) throw fail('Sua biblioteca está vazia. Crie tokens ou objetos primeiro.');
        const v = await ask('Pôr itens em ' + p.name, list.map((a) => ({ key: a.id, label: a.name, type: 'check' })), 'Pôr no pack');
        if (!v) return;
        await Promise.all(list.filter((a) => v[a.id]).map((a) => bank.saveAsset(Object.assign({}, a, { id: '' }), id)));
        return again();
      }));
      actions.push(ghost('Editar pack', async () => { const v = await ask('Editar pack', PACK_FIELDS(p)); if (v) { await bank.savePack(id, Object.assign(v, { public: Boolean(v.public) })); return again(); } }));
      actions.push(danger('Excluir pack', async () => {
        if (!await ctx.askConfirm({ title: 'Excluir ' + p.name + '?', text: 'O pack some para todos. Os itens da sua biblioteca continuam.', ok: 'Excluir' })) return;
        await bank.removePack(id);
        ctx.go('mapas', 'packs');
      }));
    } else if (!p.seed) {
      actions.push(primary(used ? 'Parar de usar' : 'Usar nos meus mapas', async () => { await bank.saveAccount({ packs: used ? account.packs.filter((x) => x !== id) : account.packs.concat(id) }); return again(); }));
    }
    page('packs', actions, [
      h('h2', 'mp-packtitle', p.name),
      h('p', 'block__hint', [p.desc, 'Por ' + p.author + '.', own && (p.public ? 'Publicado para todos.' : 'Só você vê. Para publicar, use "Editar pack".')].filter(Boolean).join(' ')),
      ...assetList(assets, (a) => card(a, metaOf(a), async () => {
        if (!own) return copyAsset(a);
        const v = await editAsset(a);
        if (v) { await bank.saveAsset(v, id); return again(); }
      }, [own ? danger('Tirar', async () => { await bank.removeAsset(a.id, id); return again(); }) : ghost('Copiar', () => copyAsset(a))]), 'Este pack ainda está vazio.')
    ]);
  }
  async function copyAsset(a) {
    await bank.saveAsset(Object.assign({}, a, { id: '' }));
    ctx.toast(a.name + ' foi copiado para a sua biblioteca.');
  }

  /* =====================================================================
     5. ABRIR UM MAPA OU UMA MESA
     ===================================================================== */
  const TABLE_CODE = /^[A-HJ-NP-Z2-9]{6}$/;
  const message = (text) => page('', [], [h('p', 'empty', text)]);

  /* Mapa do perfil: um documento só, salvo sozinho alguns segundos depois de cada mudança.
     Enquanto não chega na nuvem, um rascunho fica neste aparelho. */
  async function openMap(id, mine) {
    message('Abrindo o mapa...');
    const own = bank; // trocar de perfil no meio de um salvamento não muda o destino
    const asset = await own.asset(id);
    if (mine !== turn) return;
    if (!asset || asset.kind !== 'map') { message('Este mapa não existe mais.'); return; }
    const draftKey = 'vortex.maps.draft/' + bankKey + '/' + id;
    let draft = null;
    try { draft = JSON.parse(localStorage.getItem(draftKey)); } catch (e) { /* rascunho ilegível: fica o salvo */ }
    const recovered = Boolean(draft && draft.at > asset.updatedAt);
    const scene = recovered ? draft.data : asset.data;
    let dirty = recovered;
    let version = 0;
    let timer = 0;
    const keepDraft = () => { try { localStorage.setItem(draftKey, JSON.stringify({ at: Date.now(), data: scene })); } catch (e) { /* sem espaço: vale a nuvem */ } };
    const flush = () => {
      clearTimeout(timer);
      if (!dirty) return saving;
      const at = version;
      ed.status('Salvando...');
      saving = saving.catch(() => {}).then(() => own.saveAsset({ id, kind: 'map', name: scene.name, folder: asset.folder, thumb: sceneThumb(scene), data: scene })).then(() => {
        if (at !== version) return; // mudou enquanto salvava: outro salvamento já está marcado
        dirty = false;
        localStorage.removeItem(draftKey);
        ed.status('Salvo');
      }, (err) => {
        keepDraft();
        ed.status('Não salvou');
        report(err);
      });
      return saving;
    };
    const ed = createEditor({
      kind: 'map', id, gm: true, scene, me: (await own.account()).owner, flush,
      persist() { version++; dirty = true; ed.status('Alterado'); clearTimeout(timer); timer = setTimeout(flush, 3000); },
      close() { window.removeEventListener('pagehide', onHide); if (dirty) { keepDraft(); flush(); } }
    });
    const onHide = () => { if (dirty) { keepDraft(); flush(); } };
    window.addEventListener('pagehide', onHide);
    editor = ed;
    if (recovered) { ctx.toast('Recuperei as últimas mudanças deste aparelho.'); flush(); } else ed.status('Salvo');
  }

  /* Mesa: ajustes, andares, itens e rolagens são documentos separados, ouvidos ao vivo.
     Cada mudança grava só o que mudou. */
  const SETTINGS = ['name', 'theme', 'texture', 'dark', 'grid', 'layers', 'shown'];
  const packFloor = (f) => ({ name: f.name, order: f.order, bg: f.bg || '', rows: f.rows.join('\n') });
  const settingsOf = (scene) => Object.fromEntries(SETTINGS.map((k) => [k, scene[k]]));
  const tableBatch = (code, ops) => ops.map((op) => ({ path: 'mapTables/' + code + (op.t === 'item' ? '/items/' : '/floors/') + op.id, data: op.after && (op.t === 'item' ? op.after : packFloor(op.after)) }));

  async function createTable(from) {
    const scene = B.clone(from);
    scene.shown = scene.floors[0].id;
    let code = '';
    do { code = Array.from({ length: 6 }, () => ctx.CODE_ALPHABET[Math.floor(Math.random() * ctx.CODE_ALPHABET.length)]).join(''); } while (await bank.store.get('mapTables/' + code));
    const { owner } = await bank.account();
    await bank.store.batch([{ path: 'mapTables/' + code, data: Object.assign(settingsOf(scene), { owner, createdAt: Date.now() }) }].concat(
      tableBatch(code, scene.floors.map((f) => ({ t: 'floor', id: f.id, after: f })).concat(scene.items.map((it) => ({ t: 'item', id: it.id, after: it }))))));
    await bank.rememberTable({ code, name: scene.name, gm: true });
    ctx.go('mapas', code);
  }

  async function openTable(code, mine) {
    message('Entrando na mesa...');
    const { owner } = await bank.account();
    if (mine !== turn) return;
    const store = bank.store;
    const base = 'mapTables/' + code;
    const stops = [];
    const live = { table: null, floors: null, items: null, rolls: null };
    let ed = null;
    const stop = () => { stops.forEach((f) => f()); stops.length = 0; };
    const quit = (text) => { stop(); if (mine !== turn) return; if (ed) { ed.destroy(); editor = null; ctx.fullScreen(false); } message(text); };
    const onFail = (err) => quit(friendly(err));
    const sync = () => {
      if (mine !== turn || !live.table || !live.floors || !live.floors.length || !live.items) return;
      const scene = Object.assign(settingsOf(live.table), { floors: live.floors, items: live.items });
      if (ed) { ed.sync(scene); return; }
      const gm = live.table.owner === owner;
      bank.rememberTable({ code, name: scene.name, gm }).catch(report);
      ed = editor = createEditor({
        kind: 'table', id: code, gm, scene, me: owner,
        async persist(ops) {
          const patch = Object.assign({}, ...ops.filter((op) => op.t === 'set').map((op) => op.after));
          const writes = tableBatch(code, ops.filter((op) => op.t !== 'set'));
          if (writes.length) await store.batch(writes);
          if (Object.keys(patch).length) await store.merge(base, patch);
        },
        roll: (r, who) => store.set(base + '/rolls/' + B.newId(), { by: ctx.profile().name || 'Alguém', who: who || '', label: r.label, detail: r.detail, total: r.total, flag: r.flag || '', at: Date.now() }),
        close: stop
      });
      if (live.rolls) ed.rolls(live.rolls);
    };
    stops.push(
      store.watch(base, (d) => { if (!d) { quit(ed ? 'O mestre excluiu esta mesa.' : 'Não existe mesa com o código ' + code + '. Confira com o mestre.'); return; } live.table = d; sync(); }, onFail),
      store.watchList(base + '/floors', null, (list) => {
        live.floors = list.map((d) => {
          const old = (live.floors || []).find((f) => f.id === d.id);
          const rows = old && old.rows.join('\n') === d.rows ? old.rows : d.rows.split('\n'); // as mesmas linhas evitam redesenhar o andar
          return { id: d.id, name: d.name, order: d.order, bg: d.bg, rows };
        }).sort((a, b) => a.order - b.order);
        sync();
      }, onFail),
      store.watchList(base + '/items', null, (list) => { live.items = list; sync(); }, onFail),
      store.watchList(base + '/rolls', { order: ['at', 'desc'], limit: 30 }, (list) => { live.rolls = list; if (ed) ed.rolls(list); }, onFail)
    );
    editor = { destroy: stop, draw() {} }; // sair antes de a mesa abrir também para de ouvir
  }

  /* =====================================================================
     6. EDITOR
     ===================================================================== */
  const TOOLS = [
    { id: 'select', key: 'V', name: 'Selecionar e mover' },
    { id: 'pan', key: 'H', name: 'Mover a vista' },
    { id: 'paint', key: 'B', name: 'Pintar piso', gm: true },
    { id: 'room', key: 'R', name: 'Pintar um retângulo de piso', gm: true },
    { id: 'pen', key: 'P', name: 'Desenhar traço, estrada ou rio' },
    { id: 'rect', key: 'Q', name: 'Desenhar retângulo' },
    { id: 'circle', key: 'C', name: 'Desenhar círculo' },
    { id: 'light', key: 'L', name: 'Pôr luz', gm: true },
    { id: 'measure', key: 'M', name: 'Medir distância' }
  ];
  const PENS = [
    { name: 'Traço', color: '#f0b85a', width: 0.1 }, { name: 'Trilha', color: '#9a7b4f', width: 0.35 }, { name: 'Estrada', color: '#a58a63', width: 1 },
    { name: 'Rio', color: '#3b7fc4', width: 1.2 }, { name: 'Lava', color: '#d9482b', width: 1 }, { name: 'Muro', color: '#17131c', width: 0.3 }
  ];
  const PAINTS = M.TERRAINS.concat([{ id: M.DOOR, name: 'Porta', color: '#8b5a2b' }, { id: M.STAIRS, name: 'Escada', color: '#cfd6dc' }, { id: M.EMPTY, name: 'Apagar', color: '' }]);
  const ITEM_NAME = { token: 'Token', obj: 'Objeto', light: 'Luz', line: 'Traço', rect: 'Retângulo', circle: 'Círculo' };
  const nameOf = (it) => it.name || ITEM_NAME[it.k];

  /* s: { kind: 'map' | 'table', id, gm, scene, me, persist(ops), close(), flush?, roll? }
     Toda mudança é uma lista de operações { t: 'item' | 'floor' | 'set', id, before, after }:
     a mesma lista grava, desfaz e refaz. before ou after null = não existe. */
  function createEditor(s) {
    let scene = s.scene;
    let floorId = s.gm ? (scene.floors.find((f) => f.id === scene.shown) || scene.floors[0]).id : scene.shown || scene.floors[0].id;
    let selected = new Set();
    let tool = 'select';
    let view = { x: 0, y: 0, s: 30 };
    let layerId = '';
    let tab = 'sel';
    let undo = [];
    let redo = [];
    let gesture = null;
    let hover = null;
    let space = false;
    let queued = false;
    let rolls = null;
    const lift = new Map(); // itens mostrados fora do lugar enquanto são arrastados ou ajustados
    const pointers = new Map();
    const opt = { terrain: '#', brush: 0, pen: Object.assign({}, PENS[0]), shape: '#63d6e8', light: '#ffc266', radius: 5 };
    const off = new AbortController();
    const on = (el, type, fn, o) => el.addEventListener(type, fn, Object.assign({ signal: off.signal }, o));
    const paintScene = M.createPainter(getImage);

    /* ---------- Estado ---------- */
    const floor = () => scene.floors.find((f) => f.id === floorId) || scene.floors[0];
    const layer = (id) => scene.layers.find((l) => l.id === id);
    const free = (l) => l && !l.locked && (s.gm || !l.hidden);
    const canEdit = (it) => s.gm || it.by === s.me || (it.k === 'token' && it.cat === 'Aliado'); // jogador mexe nos aliados e no que ele mesmo pôs
    const reachable = (it) => canEdit(it) && (s.gm || !it.hidden) && (!layer(it.l) || free(layer(it.l)));
    const chosen = () => scene.items.filter((it) => selected.has(it.id));
    const layerFor = (kind) => {
      const pick = [layerId, kind === 'token' ? 'tokens' : 'cena'].map(layer).find(free) || scene.layers.find(free);
      if (!pick) throw fail('Todas as camadas estão travadas. Destrave uma para pôr itens.');
      return pick.id;
    };

    function apply(ops, key) {
      ops.forEach((op) => {
        const value = op[key];
        if (op.t === 'set') { Object.assign(scene, value); return; }
        const list = op.t === 'item' ? scene.items : scene.floors;
        const i = list.findIndex((x) => x.id === op.id);
        if (i >= 0) list.splice(i, 1, ...(value ? [value] : [])); else if (value) list.push(value);
      });
      scene.floors.sort((a, b) => a.order - b.order);
      settle();
    }
    // Depois de qualquer mudança, daqui ou de outra pessoa
    function settle() {
      if (!s.gm) floorId = scene.shown || scene.floors[0].id; // jogadores acompanham o andar que o mestre mostra
      if (!scene.floors.some((f) => f.id === floorId)) floorId = scene.floors[0].id;
      const ids = new Set(scene.items.filter((it) => it.f === floorId && reachable(it)).map((it) => it.id));
      selected = new Set(Array.from(selected).filter((id) => ids.has(id)));
      renderHead();
      renderPanel();
      draw();
    }
    function commit(ops) {
      const real = ops.filter((op) => !same(op.before, op.after));
      if (!real.length) { draw(); return; }
      undo = undo.slice(-99).concat([real]);
      redo = [];
      apply(real, 'after');
      Promise.resolve(s.persist(real)).catch(report);
    }
    function travel(from, to, key) {
      const ops = from.pop();
      if (!ops) return;
      const list = key === 'before' ? ops.slice().reverse() : ops;
      to.push(ops);
      apply(list, key);
      Promise.resolve(s.persist(list.map((op) => Object.assign({}, op, { after: op[key] })))).catch(report);
    }
    const setOp = (patch) => ({ t: 'set', before: Object.fromEntries(Object.keys(patch).map((k) => [k, scene[k]])), after: patch });
    const itemOp = (it, patch) => ({ t: 'item', id: it.id, before: it, after: patch && Object.assign({}, it, patch) });
    const floorOp = (f, patch) => ({ t: 'floor', id: f.id, before: f, after: patch && Object.assign({}, f, patch) });
    const setScene = (patch) => commit([setOp(patch)]);
    const itemNow = (it) => scene.items.find((x) => x.id === it.id); // versão atual: o painel pode ter sido montado antes de outra mudança
    const change = (items, patch) => { lift.clear(); commit(items.map(itemNow).filter(Boolean).map((it) => itemOp(it, typeof patch === 'function' ? patch(it) : patch))); };
    const topZ = () => scene.items.reduce((z, it) => Math.max(z, it.z || 0), 0) + 1;

    function addItems(list, keepTool) {
      let z = topZ();
      const made = list.map((it) => Object.assign({}, it, { id: B.newId(), f: floorId, l: it.l && free(layer(it.l)) ? it.l : layerFor(it.k), z: z++, by: s.me }));
      if (!keepTool) selected = new Set(made.map((it) => it.id));
      commit(made.map((after) => ({ t: 'item', id: after.id, before: null, after })));
    }
    const center = () => toCell(canvas.clientWidth / 2, canvas.clientHeight / 2);
    function placeAsset(a, at) {
      const p = at || center();
      if (a.kind === 'set') {
        const c = M.snap(scene.grid, p.x, p.y, a.data.w, a.data.h);
        addItems(a.data.items.map((it) => Object.assign({}, it, { x: it.x + c.x, y: it.y + c.y })));
        return;
      }
      const side = a.data.size || 1;
      addItems([Object.assign({}, a.data, M.snap(scene.grid, p.x, p.y, a.kind === 'token' ? side : a.data.w, a.kind === 'token' ? side : a.data.h))]);
    }
    const removeSelected = () => commit(chosen().map((it) => itemOp(it, null)));
    const copies = (items, d) => addItems(items.map((it) => Object.assign({}, it, { x: it.x + d, y: it.y + d })));
    const reorder = (front) => {
      const zs = scene.items.map((it) => it.z || 0);
      let z = front ? Math.max(...zs) + 1 : Math.min(...zs) - selected.size;
      change(chosen().sort((a, b) => a.z - b.z), () => ({ z: z++ }));
    };

    /* ---------- Vista e desenho ---------- */
    const toCell = (px, py) => ({ x: (px - view.x) / view.s, y: (py - view.y) / view.s });
    const cellAt = (p) => ({ x: Math.floor(p.x), y: Math.floor(p.y) });
    function zoomAt(px, py, factor) {
      const next = clamp(view.s * factor, 4, 220);
      view = { x: px - ((px - view.x) * next) / view.s, y: py - ((py - view.y) * next) / view.s, s: next };
      draw();
    }
    function fit() {
      const { cols, rows } = M.sizeOf(floor());
      const w = canvas.clientWidth;
      const hh = canvas.clientHeight;
      const side = clamp(Math.min(w / cols, hh / rows) * 0.94, 4, 220);
      view = { x: (w - cols * side) / 2, y: (hh - rows * side) / 2, s: side };
      draw();
    }
    function draw() {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; if (canvas.isConnected) paint(); });
    }
    function handlesOf(it) {
      const turned = (x, y) => { const a = ((it.rot || 0) * Math.PI) / 180; return { x: it.x + x * Math.cos(a) - y * Math.sin(a), y: it.y + x * Math.sin(a) + y * Math.cos(a) }; };
      if (it.k === 'token') { const r = M.tokenRadius(it) * 0.71; return { size: { x: it.x + r, y: it.y + r } }; }
      if (it.k === 'circle' || it.k === 'light') return { size: { x: it.x + it.r, y: it.y } };
      if (it.k === 'rect') return { size: turned(it.w / 2, it.h / 2) };
      if (it.k === 'obj') return { size: turned(it.w / 2, it.h / 2), rot: turned(0, -it.h / 2 - 26 / view.s) };
      return {};
    }
    function paint() {
      const ratio = window.devicePixelRatio || 1;
      const w = canvas.clientWidth;
      const hh = canvas.clientHeight;
      if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(hh * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(hh * ratio); }
      const c = canvas.getContext('2d');
      const shown = gesture && gesture.rows ? Object.assign({}, scene, { floors: scene.floors.map((f) => (f.id === floorId ? Object.assign({}, f, { rows: gesture.rows }) : f)) }) : scene;
      paintScene(c, shown, { view, ratio, floorId, gm: s.gm, dimDark: true, lift });
      c.setTransform(ratio * view.s, 0, 0, ratio * view.s, ratio * view.x, ratio * view.y);
      const px = 1 / view.s;
      const accent = getComputedStyle(canvas).getPropertyValue('--ambar').trim() || '#f0b85a';
      c.strokeStyle = accent;
      c.lineWidth = 2 * px;
      const items = chosen().map((it) => lift.get(it.id) || it);
      items.forEach((it) => {
        c.save();
        if (it.k === 'obj') { c.translate(it.x, it.y); c.rotate(((it.rot || 0) * Math.PI) / 180); c.strokeRect(-it.w / 2, -it.h / 2, it.w, it.h); }
        else if (it.k === 'light') { c.setLineDash([6 * px, 5 * px]); c.beginPath(); c.arc(it.x, it.y, it.r, 0, 7); c.stroke(); }
        else { const b = M.boundsOf(it); c.strokeRect(b.x - 3 * px, b.y - 3 * px, b.w + 6 * px, b.h + 6 * px); }
        c.restore();
      });
      if (items.length === 1) {
        Object.values(handlesOf(items[0])).forEach((p) => { c.fillStyle = '#ffffff'; c.beginPath(); c.arc(p.x, p.y, 6 * px, 0, 7); c.fill(); c.stroke(); });
      }
      if (gesture && gesture.draft) M.drawItem(c, gesture.draft, getImage);
      if (gesture && gesture.box) { c.setLineDash([5 * px, 4 * px]); c.strokeRect(gesture.box.x, gesture.box.y, gesture.box.w, gesture.box.h); c.setLineDash([]); }
      if (hover && tool === 'paint' && !gesture) { const p = cellAt(hover); c.strokeRect(p.x - opt.brush, p.y - opt.brush, opt.brush * 2 + 1, opt.brush * 2 + 1); }
      if (gesture && gesture.type === 'measure') {
        const { a, b } = gesture;
        c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
        const cells = scene.grid.type === 'hex' ? Math.round(Math.hypot(b.x - a.x, b.y - a.y)) : Math.max(Math.abs(Math.floor(b.x) - Math.floor(a.x)), Math.abs(Math.floor(b.y) - Math.floor(a.y)));
        const text = ctx.plural(cells, 'casa', 'casas') + ' · ' + String(Math.round(cells * (scene.grid.unit || 1.5) * 10) / 10).replace('.', ',') + ' m';
        c.save();
        c.translate(b.x, b.y);
        c.scale(px, px);
        c.font = '700 15px Figtree, system-ui, sans-serif'; c.textAlign = 'center';
        c.lineWidth = 5; c.lineJoin = 'round'; c.strokeStyle = 'rgba(0,0,0,0.85)'; c.strokeText(text, 0, -18); c.fillStyle = '#ffffff'; c.fillText(text, 0, -18);
        c.restore();
      }
    }

    /* ---------- Mouse e toque ---------- */
    const slack = () => 6 / view.s;
    const pick = (p) => M.sortedItems(scene, floorId).reverse().find((it) => reachable(it) && M.hits(it, p.x, p.y, slack()));
    const screenPoint = (ev) => { const r = canvas.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; };
    const boxOf = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
    const cancelGesture = () => { gesture = null; lift.clear(); draw(); };
    // canto de um desenho: encaixa no cruzamento mais perto quando o encaixe está ligado
    const corner = (p) => (scene.grid.snap && scene.grid.type !== 'hex' ? { x: Math.round(p.x), y: Math.round(p.y) } : p);

    function pinch() {
      const [a, b] = Array.from(pointers.values());
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 };
    }
    function down(ev) {
      if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); // termina o campo que estava em edição
      canvas.setPointerCapture(ev.pointerId);
      const sp = screenPoint(ev);
      pointers.set(ev.pointerId, sp);
      if (pointers.size === 2) { cancelGesture(); gesture = { type: 'pinch', last: pinch() }; return; }
      if (pointers.size > 2) return;
      const p = toCell(sp.x, sp.y);
      if (ev.button === 1 || ev.button === 2 || space || tool === 'pan') { gesture = { type: 'pan', last: sp }; return; }
      if (tool === 'select') { downSelect(ev, sp, p); return; }
      if (tool === 'paint') { gesture = { type: 'paint', last: cellAt(p), rows: M.paintLine(floor().rows, cellAt(p), cellAt(p), opt.brush, opt.terrain) }; draw(); return; }
      if (tool === 'room') { gesture = { type: 'room', a: cellAt(p) }; move(ev); return; }
      if (tool === 'pen') { gesture = { type: 'pen', pts: [p.x, p.y] }; return; }
      if (tool === 'light') { const at = scene.grid.snap ? M.snap(scene.grid, p.x, p.y, 1, 1) : p; run(() => addItems([{ k: 'light', x: at.x, y: at.y, r: opt.radius, color: opt.light, power: 1 }], true))(); return; }
      if (tool === 'measure') { gesture = { type: 'measure', a: p, b: p }; draw(); return; }
      gesture = { type: tool, a: tool === 'circle' && scene.grid.snap ? M.snap(scene.grid, p.x, p.y, 1, 1) : corner(p) };
    }
    function downSelect(ev, sp, p) {
      const only = selected.size === 1 && chosen()[0];
      if (only) {
        const handles = handlesOf(only);
        const near = Object.keys(handles).find((k) => Math.hypot(handles[k].x - p.x, handles[k].y - p.y) <= (ev.pointerType === 'mouse' ? 9 : 18) / view.s);
        if (near) { gesture = { type: 'handle', handle: near, item: only }; return; }
      }
      const hit = pick(p);
      if (!hit) {
        if (ev.pointerType !== 'mouse') { gesture = { type: 'pan', last: sp, tap: true }; return; }
        gesture = { type: 'box', a: p, keep: ev.shiftKey ? new Set(selected) : new Set() };
        selected = gesture.keep;
        draw();
        return;
      }
      if (ev.shiftKey) { if (selected.has(hit.id)) selected.delete(hit.id); else selected.add(hit.id); }
      else if (!selected.has(hit.id)) selected = new Set([hit.id]);
      gesture = { type: 'move', a: p, main: hit, items: chosen() };
      if (tab !== 'sel') { tab = 'sel'; renderTabs(); }
      renderPanel();
      draw();
    }
    function move(ev) {
      const sp = screenPoint(ev);
      const p = toCell(sp.x, sp.y);
      hover = p;
      if (pointers.has(ev.pointerId)) pointers.set(ev.pointerId, sp);
      const g = gesture;
      if (!g) { if (tool === 'paint') draw(); return; }
      if (g.type === 'pinch') {
        if (pointers.size < 2) return;
        const now = pinch();
        view.x += now.x - g.last.x;
        view.y += now.y - g.last.y;
        zoomAt(now.x, now.y, now.d / g.last.d);
        g.last = now;
      } else if (g.type === 'pan') {
        if (g.tap && Math.hypot(sp.x - g.last.x, sp.y - g.last.y) < 5) return;
        g.tap = false;
        view.x += sp.x - g.last.x;
        view.y += sp.y - g.last.y;
        g.last = sp;
      } else if (g.type === 'paint') {
        const cell = cellAt(p);
        if (cell.x === g.last.x && cell.y === g.last.y) return;
        g.rows = M.paintLine(g.rows, g.last, cell, opt.brush, opt.terrain);
        g.last = cell;
      } else if (g.type === 'room') {
        const b = cellAt(p);
        g.rows = M.fillRect(floor().rows, g.a.x, g.a.y, b.x, b.y, opt.terrain);
        g.box = { x: Math.min(g.a.x, b.x), y: Math.min(g.a.y, b.y), w: Math.abs(g.a.x - b.x) + 1, h: Math.abs(g.a.y - b.y) + 1 };
      } else if (g.type === 'pen') {
        const n = g.pts.length;
        if (Math.hypot(p.x - g.pts[n - 2], p.y - g.pts[n - 1]) < 0.12 || n > 3000) return;
        g.pts.push(p.x, p.y);
        g.draft = Object.assign({ k: 'line', color: opt.pen.color, width: opt.pen.width }, M.lineFrom(g.pts));
      } else if (g.type === 'rect') {
        const box = boxOf(g.a, corner(p));
        g.draft = box.w > 0.1 && box.h > 0.1 ? { k: 'rect', x: box.x + box.w / 2, y: box.y + box.h / 2, w: box.w, h: box.h, color: opt.shape, width: 0.08 } : null;
      } else if (g.type === 'circle') {
        const r = Math.hypot(p.x - g.a.x, p.y - g.a.y);
        g.draft = r > 0.2 ? { k: 'circle', x: g.a.x, y: g.a.y, r: scene.grid.snap ? Math.max(0.5, round(r, 0.5)) : r, color: opt.shape, width: 0.08 } : null;
      } else if (g.type === 'measure') g.b = p;
      else if (g.type === 'box') {
        g.box = boxOf(g.a, p);
        const inside = (it) => { const b = M.boundsOf(it); return b.x < g.box.x + g.box.w && b.x + b.w > g.box.x && b.y < g.box.y + g.box.h && b.y + b.h > g.box.y; };
        selected = new Set(Array.from(g.keep).concat(scene.items.filter((it) => it.f === floorId && reachable(it) && inside(it)).map((it) => it.id)));
      } else if (g.type === 'move') moveItems(g, p);
      else if (g.type === 'handle') moveHandle(g, p);
      draw();
    }
    function moveItems(g, p) {
      if (!lift.size && Math.hypot(p.x - g.a.x, p.y - g.a.y) * view.s < 4) return; // toque tremido não é arrasto
      const m = g.main;
      const b = M.boundsOf(m);
      const freeForm = m.k === 'line' || m.k === 'circle' || m.k === 'rect';
      const side = m.k === 'token' ? m.size || 1 : null;
      const to = { x: m.x + p.x - g.a.x, y: m.y + p.y - g.a.y };
      let at = M.snap(scene.grid, to.x, to.y, side || b.w, side || b.h);
      if (freeForm && scene.grid.snap) at = { x: m.x + Math.round(to.x - m.x), y: m.y + Math.round(to.y - m.y) }; // desenhos andam de casa em casa, sem sair do alinhamento
      g.items.forEach((it) => lift.set(it.id, Object.assign({}, it, { x: it.x + at.x - m.x, y: it.y + at.y - m.y })));
    }
    function moveHandle(g, p) {
      const it = g.item;
      const dx = p.x - it.x;
      const dy = p.y - it.y;
      const step = scene.grid.snap ? 0.5 : 0.05;
      let patch;
      if (g.handle === 'rot') patch = { rot: (round((Math.atan2(dy, dx) * 180) / Math.PI + 90, scene.grid.snap ? 15 : 1) + 360) % 360 };
      else if (it.k === 'token') patch = { size: clamp(Math.round(Math.hypot(dx, dy) / 0.45), 1, 4) };
      else if (it.k === 'circle' || it.k === 'light') patch = { r: clamp(round(Math.hypot(dx, dy), step), 0.5, 50) };
      else {
        const a = (-(it.rot || 0) * Math.PI) / 180;
        patch = { w: clamp(round(Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) * 2, step), 0.25, 100), h: clamp(round(Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) * 2, step), 0.25, 100) };
      }
      lift.set(it.id, Object.assign({}, it, patch));
    }
    function up(ev) {
      if (!pointers.delete(ev.pointerId)) return;
      const g = gesture;
      if (g && g.type === 'pinch') { if (!pointers.size) gesture = null; return; }
      gesture = null;
      if (!g) return;
      if (ev.type === 'pointercancel') { cancelGesture(); return; }
      if (g.rows) commit([floorOp(floor(), { rows: same(g.rows, floor().rows) ? floor().rows : g.rows })]);
      else if (g.draft) run(() => addItems([g.draft], true))();
      else if (g.type === 'move' || g.type === 'handle') {
        const moved = new Map(lift);
        lift.clear();
        commit((g.items || [g.item]).filter((it) => moved.has(it.id) && itemNow(it)).map((it) => {
          const m = moved.get(it.id);
          const patch = {};
          ['x', 'y', 'w', 'h', 'r', 'rot', 'size'].forEach((k) => { if (m[k] !== it[k]) patch[k] = m[k]; }); // só o que o arrasto mudou, sem pisar no que outra pessoa editou
          return itemOp(itemNow(it), patch);
        }));
      } else if (g.type === 'pan' && g.tap && selected.size) { selected = new Set(); renderPanel(); }
      else if (g.type === 'box') renderPanel();
      draw();
    }

    function keydown(ev) {
      const t = ev.target;
      if (!t.closest || t.closest('dialog') || t.matches('textarea, input:not([type="checkbox"], [type="range"], [type="color"])')) return; // escrevendo
      if (!ev.ctrlKey && !ev.metaKey && t.matches('input, select')) return; // setas e letras mexem no próprio campo
      const key = ev.key.toLowerCase();
      const act = (fn) => { ev.preventDefault(); run(fn)(); };
      if (ev.ctrlKey || ev.metaKey) {
        if (key === 'z') act(() => (ev.shiftKey ? travel(redo, undo, 'after') : travel(undo, redo, 'before')));
        else if (key === 'y') act(() => travel(redo, undo, 'after'));
        else if (key === 's' && s.flush) act(s.flush);
        else if (key === 'a') act(() => { selected = new Set(scene.items.filter((it) => it.f === floorId && reachable(it)).map((it) => it.id)); renderPanel(); draw(); });
        else if (key === 'c' && selected.size) act(() => { clipboard = B.clone(chosen()); ctx.toast(ctx.plural(clipboard.length, 'item copiado.', 'itens copiados.')); });
        else if (key === 'v' && clipboard.length) act(() => copies(clipboard, 1));
        else if (key === 'd') act(() => copies(chosen(), 1));
        return;
      }
      if (ev.altKey) return;
      if (key === ' ' && !t.matches('button, a')) { ev.preventDefault(); space = true; stage.classList.add('is-pan'); return; }
      if (key === 'escape') { act(() => { cancelGesture(); selected = new Set(); setTool('select'); }); return; }
      if ((key === 'delete' || key === 'backspace') && selected.size) { act(removeSelected); return; }
      const arrow = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
      if (arrow && selected.size) { act(() => change(chosen(), (it) => ({ x: it.x + arrow[0], y: it.y + arrow[1] }))); return; }
      if (key === '+' || key === '=') { act(() => zoomAt(canvas.clientWidth / 2, canvas.clientHeight / 2, 1.25)); return; }
      if (key === '-') { act(() => zoomAt(canvas.clientWidth / 2, canvas.clientHeight / 2, 0.8)); return; }
      if (key === '0') { act(fit); return; }
      if (key === 'e' && s.gm) { act(() => { opt.terrain = M.EMPTY; setTool('paint'); }); return; }
      const next = TOOLS.find((x) => x.key.toLowerCase() === key && (s.gm || !x.gm));
      if (next) act(() => setTool(next.id));
    }

    /* ---------- Peças da tela ---------- */
    const canvas = h('canvas', 'mp-canvas');
    canvas.setAttribute('role', 'img');
    const stage = h('div', 'mp-stage', canvas);
    const head = h('div', 'mp-head');
    const tools = h('div', 'mp-tools');
    const options = h('div', 'mp-opts');
    const tabs = h('div', 'mp-side__tabs');
    const body = h('div', 'mp-side__body');
    const feed = h('div', 'mp-feed');
    const state = h('span', 'mp-state');
    feed.setAttribute('aria-live', 'polite');
    const title = h('h1', 'visually-hidden', 'Editor de mapas');
    title.tabIndex = -1;
    const zoom = h('div', 'mp-zoom', iconButton('minus', 'Afastar', () => zoomAt(canvas.clientWidth / 2, canvas.clientHeight / 2, 0.8)), iconButton('fit', 'Ver o mapa todo (0)', fit), iconButton('plus', 'Aproximar', () => zoomAt(canvas.clientWidth / 2, canvas.clientHeight / 2, 1.25)));
    stage.append(options, feed, zoom);
    const box = h('div', 'mp-editor', title, head, tools, stage, h('aside', 'mp-side', tabs, body));
    const wide = window.matchMedia('(min-width: 1024px)');

    function renderHead() {
      canvas.setAttribute('aria-label', 'Mapa ' + scene.name + ', andar ' + floor().name);
      const back = iconButton('back', 'Voltar', () => ctx.go('mapas', s.kind === 'table' ? 'mesas' : ''));
      const undoB = iconButton('undo', 'Desfazer (Ctrl+Z)', () => travel(undo, redo, 'before'));
      const redoB = iconButton('redo', 'Refazer (Ctrl+Y)', () => travel(redo, undo, 'after'));
      undoB.disabled = !undo.length;
      redoB.disabled = !redo.length;
      const floors = s.gm && scene.floors.length > 1 && select(scene.floors.map((f) => [f.id, f.name + (s.kind === 'table' && f.id === scene.shown ? ' (na mesa)' : '')]), floorId, (v) => { floorId = v; selected = new Set(); settle(); fit(); });
      if (floors) floors.setAttribute('aria-label', 'Andar');
      const show = s.kind === 'table' && s.gm && floorId !== scene.shown && ghost('Mostrar aos jogadores', () => setScene({ shown: floorId }));
      const code = s.kind === 'table' && button(s.id, 'mp-code', async () => {
        const link = location.href.split('#')[0] + '#/mapas/' + s.id;
        ctx.toast(await ctx.copyText(link) ? 'Convite copiado. Mande o link para o grupo.' : 'Código da mesa: ' + s.id);
      });
      if (code) code.title = 'Copiar o convite da mesa';
      head.replaceChildren(...[back, h('span', 'mp-name', scene.name), s.kind === 'map' && state, code, h('span', 'mp-gap'), show, floors, undoB, redoB].filter(Boolean));
    }
    function setTool(id) {
      tool = id;
      if (id !== 'select' && selected.size) { selected = new Set(); renderPanel(); }
      renderTools();
      draw();
    }
    function renderTools() {
      tools.replaceChildren(...TOOLS.filter((t) => s.gm || !t.gm).map((t) => iconButton(t.id, t.name + ' (' + t.key + ')', () => setTool(t.id), t.id === tool)));
      stage.dataset.tool = tool;
      const swatch = (label, color, active, fn) => {
        const b = button(label, 'mp-swatch', () => { fn(); renderTools(); });
        b.style.setProperty('--dot', color || 'transparent');
        b.setAttribute('aria-pressed', String(active));
        return b;
      };
      const tag = (label, el) => h('label', 'mp-opt', label, el);
      let list = [];
      if (tool === 'paint' || tool === 'room') {
        list = PAINTS.map((t) => swatch(t.name, t.color || (t.id === '#' ? M.THEMES[scene.theme].floor : ''), opt.terrain === t.id, () => { opt.terrain = t.id; }));
        if (tool === 'paint') list.push(tag('Pincel', select([['0', '1'], ['1', '3'], ['2', '5']], String(opt.brush), (v) => { opt.brush = Number(v); })));
      } else if (tool === 'pen') {
        list = PENS.map((p) => swatch(p.name, p.color, opt.pen.name === p.name, () => { opt.pen = Object.assign({}, p); }));
        list.push(tag('Cor', colorInput(opt.pen.color, (v) => { opt.pen.color = v; })), tag('Espessura', slider(opt.pen.width, 0.05, 3, 0.05, (v) => { opt.pen.width = v; }, () => {})));
      } else if (tool === 'rect' || tool === 'circle') list = [tag('Cor', colorInput(opt.shape, (v) => { opt.shape = v; }))];
      else if (tool === 'light') list = [tag('Cor', colorInput(opt.light, (v) => { opt.light = v; })), tag('Alcance', slider(opt.radius, 1, 20, 0.5, (v) => { opt.radius = v; }, () => {}))];
      options.replaceChildren(...list);
      options.hidden = !list.length;
    }

    /* ---------- Painel ---------- */
    const TAB = { sel: 'Seleção', lib: 'Itens', layers: 'Camadas', map: 'Mapa', dice: 'Dados' };
    const tabIds = ['sel', 'lib'].concat(s.gm ? ['layers', 'map'] : [], s.kind === 'table' ? ['dice'] : []);
    function renderTabs() {
      tabs.replaceChildren(...tabIds.map((id) => {
        const b = button(TAB[id], 'mp-tab', () => {
          const close = !wide.matches && tab === id && box.classList.contains('is-open'); // no celular, tocar de novo recolhe
          tab = id;
          box.classList.toggle('is-open', !close);
          renderTabs();
          renderPanel(true);
        });
        b.setAttribute('aria-pressed', String(id === tab && (wide.matches || box.classList.contains('is-open'))));
        return b;
      }));
    }
    let stale = false;
    let settling = false;
    function renderPanel(force) {
      if (settling && !force) { stale = true; return; }
      if (!force && body.contains(document.activeElement) && document.activeElement.matches('input, textarea, select')) { stale = true; return; } // não troca o campo no meio da digitação
      stale = false;
      const keep = body.dataset.tab === tab ? body.scrollTop : 0;
      body.dataset.tab = tab;
      refill(body, PANEL[tab]());
      body.scrollTop = keep;
    }
    // atualiza ao sair do campo, mas nunca com o botão do mouse apertado: o clique cairia num botão que já não existe
    let pressing = false;
    const freshen = () => setTimeout(() => { if (stale && !pressing && !off.signal.aborted) renderPanel(true); });
    on(body, 'pointerdown', () => { pressing = true; });
    ['pointerup', 'pointercancel'].forEach((type) => on(window, type, () => { if (pressing) { pressing = false; freshen(); } }));
    on(body, 'focusout', freshen);
    // no evento change o foco ainda não chegou ao próximo campo: o painel espera ele passar
    on(body, 'change', () => { stale = settling = true; setTimeout(() => { settling = false; }); freshen(); }, { capture: true });

    function saveToLibrary() {
      const items = chosen();
      const single = items.length === 1 && (items[0].k === 'token' || items[0].k === 'obj') ? items[0] : null;
      return ask('Guardar na biblioteca', [{ key: 'name', label: 'Nome', value: single ? nameOf(single) : 'Estrutura', required: true }, { key: 'folder', label: 'Pasta', value: '' }], 'Guardar').then(async (v) => {
        if (!v) return;
        const data = single ? Object.assign(M.structureFrom([single]).items[0], { name: v.name }) : M.structureFrom(items);
        if (single) { delete data.x; delete data.y; delete data.z; delete data.by; }
        await bank.saveAsset({ kind: single ? single.k : 'set', name: v.name, folder: v.folder, data });
        library = null;
        ctx.toast(v.name + ' está na sua biblioteca.');
      });
    }

    let library = null; // lista carregada
    let source = 'mine';
    let packs = null;
    async function loadSource() {
      const want = source;
      const seed = B.SEED_PACKS.find((p) => p.id === want);
      const list = seed ? seed.assets : (await bank.assets(want === 'mine' ? '' : want)).filter((a) => a.kind !== 'map');
      if (want !== source || off.signal.aborted) return;
      library = list;
      if (tab === 'lib') renderPanel(true);
    }
    async function loadPacks() {
      const account = await bank.account();
      const list = (await Promise.all([bank.myPacks()].concat(account.packs.map((id) => bank.pack(id))))).flat().filter(Boolean);
      if (off.signal.aborted) return;
      packs = list;
      if (tab === 'lib') renderPanel(true);
    }
    const PANEL = {
      sel() {
        const items = chosen();
        if (!items.length) {
          return [h('p', 'empty', 'Selecione um item do mapa para mexer nele.'), !s.gm && h('p', 'block__hint', 'Você move os tokens aliados e tudo o que você mesmo puser no mapa.'),
            wide.matches && h('div', 'mp-keys', h('h3', 'mp-sub', 'Atalhos'), h('p', 'block__hint', 'Roda do mouse aproxima. Botão direito, botão do meio ou Espaço move a vista. Shift soma à seleção. Setas andam uma casa.'), h('p', 'block__hint', 'Ctrl+Z desfaz, Ctrl+C e Ctrl+V copiam, Ctrl+D duplica, Delete apaga, Esc solta tudo.'))].filter(Boolean);
        }
        const one = items.length === 1 ? items[0] : null;
        const preview = (patch) => { lift.set(one.id, Object.assign({}, one, lift.get(one.id), patch)); draw(); };
        const update = (patch) => change([one], patch);
        const parts = [h('h2', 'mp-panel__title', one ? nameOf(one) : ctx.plural(items.length, 'item', 'itens'))];
        if (one) parts.push(...itemForm(one, { change: update, preview, roll: publish }));
        if (s.gm) {
          parts.push(h('h3', 'mp-sub', 'Lugar'), row(
            field('Camada', select(scene.layers.map((l) => [l.id, l.name]), items[0].l, (v) => change(items, { l: v }))),
            scene.floors.length > 1 && field('Andar', select(scene.floors.map((f) => [f.id, f.name]), floorId, (v) => change(items, { f: v })))
          ), check('Escondido dos jogadores', items.every((it) => it.hidden), (v) => change(items, { hidden: v })));
        }
        parts.push(h('div', 'mp-row mp-row--btns', ghost('Trazer para a frente', () => reorder(true)), ghost('Mandar para trás', () => reorder(false)), ghost('Duplicar', () => copies(items, 1)), ghost('Guardar na biblioteca', saveToLibrary), danger('Apagar', removeSelected)));
        return parts;
      },
      lib() {
        if (!packs) { packs = []; loadPacks().catch(report); }
        if (!library) { library = []; library.loading = true; loadSource().catch(report); }
        const sources = [['mine', 'Minha biblioteca']].concat(packs.filter((p) => p.id).map((p) => [p.id, p.name]), B.SEED_PACKS.map((p) => [p.id, p.name]));
        const from = select(sources, source, (v) => { source = v; library = null; renderPanel(true); });
        const make = (a) => {
          const b = button('', 'mp-asset', () => { placeAsset(a); if (!wide.matches) { box.classList.remove('is-open'); renderTabs(); } });
          b.append(assetThumb(a), h('span', '', a.name));
          b.title = 'Pôr ' + a.name + ' no mapa';
          b.draggable = true;
          b.addEventListener('dragstart', (ev) => { dragged = a; ev.dataTransfer.setData('text/plain', a.name); ev.dataTransfer.effectAllowed = 'copy'; });
          return h('li', '', b);
        };
        const empty = source === 'mine' ? 'Sua biblioteca está vazia. Escolha um pack acima, ou selecione itens do mapa e toque em "Guardar na biblioteca".' : 'Este pack está vazio.';
        return [
          h('div', 'mp-row mp-row--btns', ghost('Pôr personagem', addCharacter), ghost('Pôr imagem', async () => { const img = await pickImage(900, true); if (img) placeAsset({ kind: 'obj', data: { k: 'obj', name: img.name, img: img.ref, w: 3, h: 3 } }); })),
          field('De onde', from),
          ...(library.loading ? [loading()] : assetList(library, make, empty)),
          wide.matches && h('p', 'block__hint', 'Clique para pôr no centro da vista ou arraste até o lugar.')
        ].filter(Boolean);
      },
      layers() {
        const put = (layers) => setScene({ layers });
        const swap = (i, j) => { const l = scene.layers.slice(); [l[i], l[j]] = [l[j], l[i]]; put(l); };
        const patch = (i, p) => put(scene.layers.map((l, j) => (j === i ? Object.assign({}, l, p) : l)));
        return [
          h('p', 'block__hint', 'A de cima cobre as de baixo. A camada escondida só aparece para quem mestra. A marcada recebe os itens novos.'),
          h('ul', 'mp-layers', ...scene.layers.map((l, i) => {
            const name = button(l.name, 'mp-layer__name', () => { layerId = layerId === l.id ? '' : l.id; renderPanel(true); });
            name.setAttribute('aria-pressed', String(layerId === l.id));
            const upB = iconButton('up', 'Subir ' + l.name, () => swap(i, i + 1));
            const downB = iconButton('down', 'Descer ' + l.name, () => swap(i, i - 1));
            upB.disabled = i === scene.layers.length - 1;
            downB.disabled = i === 0;
            return h('li', 'mp-layer', name,
              iconButton(l.hidden ? 'eyeoff' : 'eye', l.hidden ? 'Mostrar ' + l.name : 'Esconder ' + l.name + ' dos jogadores', () => patch(i, { hidden: !l.hidden })),
              iconButton(l.locked ? 'lock' : 'unlock', l.locked ? 'Destravar ' + l.name : 'Travar ' + l.name, () => patch(i, { locked: !l.locked })), upB, downB,
              iconButton('pen', 'Renomear ' + l.name, async () => { const v = await ask('Renomear camada', [{ key: 'name', label: 'Nome', value: l.name, required: true, max: 30 }]); if (v) patch(scene.layers.findIndex((x) => x.id === l.id), v); }),
              scene.layers.length > 1 && iconButton('trash', 'Apagar ' + l.name, async () => {
                const inside = scene.items.filter((it) => it.l === l.id);
                if (inside.length && !await ctx.askConfirm({ title: 'Apagar a camada ' + l.name + '?', text: ctx.plural(inside.length, 'item dela também some.', 'itens dela também somem.'), ok: 'Apagar' })) return;
                commit(inside.map((it) => itemOp(it, null)).concat(setOp({ layers: scene.layers.filter((x) => x.id !== l.id) })));
              }));
          }).reverse()),
          row(ghost('Nova camada', async () => { const v = await ask('Nova camada', [{ key: 'name', label: 'Nome', value: '', required: true, max: 30 }], 'Criar'); if (v) put(scene.layers.concat({ id: B.newId(), name: v.name })); }))
        ];
      },
      map() {
        const f = floor();
        const size = M.sizeOf(f);
        const g = scene.grid;
        const grid = (p) => setScene({ grid: Object.assign({}, scene.grid, p) });
        const edit = (make) => { const now = floor(); commit([floorOp(now, make(now, M.sizeOf(now)))]); };
        const live = (key, make) => (v) => { const old = scene[key]; scene[key] = make(v); paint(); scene[key] = old; };
        return [
          field('Nome', textInput(scene.name, (v) => { if (v) setScene({ name: v }); })),
          row(field('Tema', select(Object.keys(M.THEMES).map((t) => [t, M.THEMES[t].name]), scene.theme, (v) => setScene({ theme: v }))), h('div', 'mp-row__end', check('Texturas', scene.texture, (v) => setScene({ texture: v })))),
          field('Escuridão', slider(scene.dark, 0, 1, 0.05, live('dark', (v) => v), (v) => setScene({ dark: v })), 'Com luzes, o resto do mapa some no escuro. Quem mestra ainda enxerga um pouco.'),
          h('h3', 'mp-sub', 'Grade'),
          row(field('Formato', select([['square', 'Quadrada'], ['hex', 'Hexagonal']], g.type, (v) => grid({ type: v }))), field('Cor', colorInput(g.color, (v) => grid({ color: v }))), field('Metros por casa', numberInput(g.unit || 1.5, 0.1, 1000, 0.1, (v) => grid({ unit: v })))),
          field('Força da grade', slider(g.alpha, 0.05, 1, 0.05, live('grid', (v) => Object.assign({}, g, { alpha: v })), (v) => grid({ alpha: v }))),
          row(check('Mostrar a grade', g.show, (v) => grid({ show: v })), check('Encaixar itens nas casas', g.snap, (v) => grid({ snap: v }))),
          h('h3', 'mp-sub', 'Andar: ' + f.name),
          row(field('Nome do andar', textInput(f.name, (v) => { if (v) edit(() => ({ name: v })); }, { max: 40 })), field('Largura', numberInput(size.cols, M.MIN_SIDE, M.MAX_SIDE, 1, (v) => edit((now, at) => ({ rows: M.resizeRows(now.rows, Math.round(v), at.rows) })))), field('Altura', numberInput(size.rows, M.MIN_SIDE, M.MAX_SIDE, 1, (v) => edit((now, at) => ({ rows: M.resizeRows(now.rows, at.cols, Math.round(v)) }))))),
          h('div', 'mp-row mp-row--btns',
            ghost('Gerar masmorra ou caverna', async () => { const v = await askMap('Gerar neste andar', { theme: scene.theme, cols: size.cols, rows: size.rows }, false, 'Usar neste andar'); if (v) { edit(() => ({ rows: v.rows })); fit(); } }),
            ghost(f.bg ? 'Trocar imagem de fundo' : 'Imagem de fundo', async () => { const img = await pickImage(2600, false); if (img) edit(() => ({ bg: img.ref })); }),
            f.bg && ghost('Tirar imagem', () => edit(() => ({ bg: '' }))),
            ghost('Novo andar', () => { const id = B.newId(); commit([{ t: 'floor', id, before: null, after: { id, name: scene.floors.length + 'º andar', order: Math.max(...scene.floors.map((x) => x.order)) + 1, rows: M.emptyRows(size.cols, size.rows) } }]); floorId = id; settle(); }),
            scene.floors.length > 1 && danger('Apagar andar', async () => {
              if (!await ctx.askConfirm({ title: 'Apagar ' + f.name + '?', text: 'O andar some com tudo o que está nele. Dá para desfazer com Ctrl+Z.', ok: 'Apagar' })) return;
              const ops = scene.items.filter((it) => it.f === f.id).map((it) => itemOp(it, null)).concat(floorOp(floor(), null));
              if (scene.shown === f.id) ops.push(setOp({ shown: scene.floors.find((x) => x.id !== f.id).id }));
              commit(ops);
            })),
          h('h3', 'mp-sub', s.kind === 'table' ? 'Mesa' : 'Mapa'),
          h('div', 'mp-row mp-row--btns',
            ghost('Trazer um mapa salvo', bringMap),
            s.kind === 'table' ? ghost('Salvar como mapa', async () => { const v = await ask('Salvar como mapa', [{ key: 'name', label: 'Nome', value: scene.name, required: true }]); if (!v) return; const data = Object.assign(sceneCopy(), { name: v.name }); await bank.saveAsset({ kind: 'map', name: v.name, thumb: sceneThumb(data), data }); ctx.toast(v.name + ' está nos seus mapas.'); }) : primary('Abrir mesa com este mapa', async () => { await s.flush(); return createTable(scene); }),
            ghost('Baixar imagem', download))
        ];
      },
      dice() {
        const inp = textInput('', null, { placeholder: 'Ex.: 2d6+3', max: 60 });
        inp.setAttribute('aria-label', 'Dados para rolar');
        const throwDice = (text) => { const r = M.rollDice(text); if (!r) throw fail('Não entendi. Escreva como 2d6+3.'); return publish({ label: text, detail: r.detail, total: r.total }); };
        const form = h('form', 'mp-row mp-dice', inp, h('button', 'btn btn--primary btn--sm', 'Rolar'));
        form.addEventListener('submit', (ev) => { ev.preventDefault(); run(throwDice)(inp.value); });
        return [form, h('div', 'mp-row mp-row--btns', ...['2d6', 'd4', 'd6', 'd8', 'd10', 'd12', 'd20', 'd100'].map((d) => ghost(d, () => throwDice(d)))),
          rolls && rolls.length ? h('ul', 'mp-rolls', ...rolls.map((r) => rollRow(r, 'li'))) : h('p', 'empty', 'As rolagens de todos aparecem aqui. Para testes com atributo e perícia, selecione um token.')];
      }
    };
    const rollRow = (r, tag) => h(tag, 'mp-roll' + (r.flag ? ' mp-roll--' + r.flag : ''), h('b', 'mp-roll__total', String(r.total)), h('span', 'mp-roll__text', h('strong', '', [r.who || r.by, r.label].filter(Boolean).join(': ')), h('small', '', (r.who ? r.by + ' · ' : '') + r.detail)));
    function publish(r, who) {
      if (s.roll) return s.roll(r, who);
      bubble(Object.assign({ who: who || '', by: ctx.profile().name || 'Você' }, r)); // mapa sem mesa: só quem rolou vê
      return null;
    }
    function bubble(r) {
      const el = rollRow(r, 'div');
      feed.append(el);
      while (feed.children.length > 3) feed.firstChild.remove();
      setTimeout(() => el.remove(), 7000);
    }

    async function addCharacter() {
      const chars = await ctx.loadChars(ctx.profile().chars);
      if (!chars.length) throw fail('Seu perfil ainda não tem personagens. Crie um na aba Personagens.');
      const v = await ask('Pôr personagem no mapa', [{ key: 'id', label: 'Personagem', value: chars[0].id, options: chars.map((c) => [c.id, c.name]) }], 'Pôr no mapa');
      const c = v && chars.find((x) => x.id === v.id);
      if (c) placeAsset({ kind: 'token', data: { k: 'token', name: c.name, cat: c.type === 'criatura' ? 'Criatura' : 'Aliado', size: 1, color: '#2b7896', img: c.image || c.thumb ? 'char:' + c.id : '', char: c.id } });
    }
    const sceneCopy = () => B.clone(Object.assign(settingsOf(scene), { floors: scene.floors, items: scene.items }));
    async function bringMap() {
      const maps = (await bank.assets()).filter((a) => a.kind === 'map' && a.id !== s.id);
      if (!maps.length) throw fail('Você não tem outro mapa salvo.');
      const v = await ask('Trazer um mapa salvo', [
        { key: 'id', label: 'Mapa', value: maps[0].id, options: maps.map((m) => [m.id, m.name]) },
        { key: 'mode', label: 'Como trazer', value: 'add', options: [['add', 'Somar como novos andares'], ['swap', 'Trocar tudo pelo mapa escolhido']] }
      ], 'Trazer');
      if (!v) return;
      const from = B.clone(maps.find((m) => m.id === v.id).data);
      const order = Math.max(...scene.floors.map((f) => f.order)) + 1;
      const ids = new Map(from.floors.map((f) => [f.id, B.newId()]));
      const ops = from.floors.map((f, i) => { const id = ids.get(f.id); return { t: 'floor', id, before: null, after: Object.assign({}, f, { id, order: order + i }) }; });
      const layers = v.mode === 'swap' ? from.layers : scene.layers.concat(from.layers.filter((l) => !layer(l.id)));
      from.items.forEach((it) => { const id = B.newId(); ops.push({ t: 'item', id, before: null, after: Object.assign(it, { id, f: ids.get(it.f), by: s.me }) }); });
      if (v.mode === 'swap') {
        ops.push(...scene.items.map((it) => itemOp(it, null)), ...scene.floors.map((f) => floorOp(f, null)));
        ops.push(setOp({ layers, theme: from.theme, texture: from.texture, dark: from.dark, grid: from.grid, shown: ops[0].id }));
      } else ops.push(setOp({ layers }));
      const first = ops[0].id;
      commit(ops);
      floorId = first;
      settle();
      fit();
    }
    async function download() {
      const { cols, rows } = M.sizeOf(floor());
      const cv = M.snapshot(scene, floorId, Math.min(4000, Math.max(cols, rows) * 70), getImage);
      const blob = await new Promise((resolve) => cv.toBlob(resolve, 'image/png'));
      const a = h('a', '');
      a.href = URL.createObjectURL(blob);
      a.download = scene.name + ' - ' + floor().name + '.png';
      document.body.append(a); // sem isso, alguns navegadores ignoram o nome do arquivo
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    }

    /* ---------- Ligações ---------- */
    let dragged = null; // item da biblioteca arrastado para o mapa
    on(canvas, 'pointerdown', down);
    on(canvas, 'pointermove', move);
    on(canvas, 'pointerup', up);
    on(canvas, 'pointercancel', up);
    on(canvas, 'pointerleave', () => { hover = null; draw(); });
    on(canvas, 'contextmenu', (ev) => ev.preventDefault());
    on(canvas, 'wheel', (ev) => { ev.preventDefault(); const p = screenPoint(ev); zoomAt(p.x, p.y, Math.exp(-ev.deltaY * (ev.deltaMode ? 0.05 : 0.0015))); }, { passive: false });
    on(canvas, 'dragover', (ev) => { if (dragged) { ev.preventDefault(); ev.dataTransfer.dropEffect = 'copy'; } });
    on(canvas, 'drop', (ev) => { ev.preventDefault(); const p = screenPoint(ev); const a = dragged; dragged = null; if (a) run(placeAsset)(a, toCell(p.x, p.y)); });
    on(document, 'keydown', keydown);
    on(document, 'keyup', (ev) => { if (ev.key === ' ') { space = false; stage.classList.remove('is-pan'); } });
    on(wide, 'change', () => { renderTabs(); renderPanel(true); });

    root.replaceChildren(box);
    ctx.fullScreen(true);
    renderHead();
    renderTools();
    renderTabs();
    renderPanel(true);
    let last = null; // tamanho anterior da área: ao mudar (painel do celular, janela), o centro da vista continua no centro
    const watchSize = new ResizeObserver(() => {
      const now = { w: canvas.clientWidth, h: canvas.clientHeight };
      if (!now.w) return;
      if (last) { view.x += (now.w - last.w) / 2; view.y += (now.h - last.h) / 2; paint(); } else fit();
      last = now;
    });
    watchSize.observe(canvas);

    return {
      draw,
      status(text) { state.textContent = text; },
      sync(next) {
        scene = next;
        settle();
      },
      rolls(list) {
        if (rolls) { const seen = new Set(rolls.map((r) => r.id)); list.filter((r) => !seen.has(r.id) && r.at > Date.now() - 60000).reverse().forEach(bubble); }
        rolls = list;
        if (tab === 'dice') renderPanel();
      },
      destroy() { off.abort(); watchSize.disconnect(); s.close(); }
    };
  }

  /* =====================================================================
     7. NAVEGAÇÃO (chamada pelo app.js)
     ===================================================================== */
  function leave() {
    turn++;
    if (editor) { const e = editor; editor = null; e.destroy(); }
    ctx.fullScreen(false);
  }
  async function show(param) {
    const mine = ++turn;
    const profile = ctx.profile();
    if (!profile) {
      const go = primary('Entrar ou criar perfil', () => ctx.openLogin(['mapas'].concat(param || [])));
      root.replaceChildren(h('div', 'screen__head', h('h1', '', 'Mapas')), h('div', 'block', h('h2', 'block__title', 'Entre no perfil para usar os mapas'), h('p', 'block__hint', 'Os mapas ficam guardados no seu perfil. Com o mesmo código de até 6 dígitos, você abre eles em qualquer aparelho.'), go));
      return;
    }
    const cloud = ctx.db().mode === 'firebase';
    const key = (cloud ? 'fb/' : 'local/') + profile.code;
    if (key !== bankKey) { bankKey = key; bank = B.createBank(cloud ? B.cloudStore(window.firebase.firestore()) : B.localStore(), profile.code); }
    const [part, id] = (param || '').split('/');
    try {
      if (part !== 'mapa' && part !== 'pack') await saving.catch(() => {}); // a lista já mostra o que acabou de ser salvo
      if (mine !== turn) return;
      if (part === 'mapa' && id) await openMap(id, mine);
      else if (part === 'pack' && id) await packPage(id, mine);
      else if (part === 'mesas') await homeTables(mine);
      else if (part === 'biblioteca') await homeLibrary(mine);
      else if (part === 'packs') await homePacks(mine);
      else if (part && TABLE_CODE.test(part.toUpperCase())) await openTable(part.toUpperCase(), mine);
      else if (part) { page('', [], [h('p', 'empty', 'Não existe mesa com esse código. Ele tem 6 letras e números.')]); }
      else await homeMaps(mine);
    } catch (err) {
      if (mine === turn) message(friendly(err));
      if (!(err && (err.shown || err.code))) console.error(err);
    }
  }
  function init(site) { ctx = site; h = site.h; root = site.root; }

  window.VORTEX_MAPAS = { init, show, leave };
})();
