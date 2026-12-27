/* =====================================================================
   VORTEX | mapas.js
   Telas da aba Mapas: início (mapas, mesas, biblioteca, packs) e a abertura de um
   mapa do perfil ou de uma mesa ao vivo. O app.js entrega os utilitários do site em
   init() e chama show() e leave() pela navegação.

   Junto com a página vêm mapas-motor.js (contas e desenho) e mapas-banco.js (dados).
   O resto, que é pesado, este arquivo só baixa quando alguém abre a aba (PARTS):
     mapas-arte.js, mapas-pecas.js, mapas-tokens.js   pixel art
     mapas-terreno.js                chão e paredes que mudam de forma conforme os vizinhos
     mapas-encaixe.js                peças que se ligam às vizinhas, à parede e ao terreno
     mapas-prancheta.js              como se monta um lugar
     mapas-geradores.js              os lugares de Prontos, sorteados na medida pedida
     mapas-prontos.js, mapas-construcoes.js   os exemplos de Salvos
     mapas-busca.js                  a Busca, com o motor da Oficina
     mapas-medidas.js                opções de tamanho e de andares em forma de desenho
     mapas-andares.js                a lista de andares e as estruturas
     mapas-blocos.js                 os blocos do espaço de trabalho: medida, mover, baixar um só
     mapas-camadas.js                em cima ou embaixo de que peça
     mapas-imagens.js                imagem do aparelho que vira peça, e peça que vira imagem
     mapas-novo.js                   página Novo mapa e a lista de lugares do editor
     mapas-editor.js                 editor
   Os oito últimos usam as peças de tela daqui por VORTEX_MAPAS.kit.
   Índice: 1 Peças de tela · 2 Formulários · 3 Início · 4 Biblioteca e packs
           5 Abrir mapa ou mesa · 6 Navegação
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const B = window.VORTEX_MAPAS_BANCO;
  const { clamp } = M;
  const PARTS = ['mapas-arte.js', 'mapas-terreno.js', 'mapas-pecas.js', 'mapas-encaixe.js', 'mapas-tokens.js', 'mapas-prancheta.js', 'mapas-geradores.js', 'mapas-prontos.js', 'mapas-construcoes.js', 'mapas-busca.js', 'mapas-medidas.js', 'mapas-andares.js', 'mapas-blocos.js', 'mapas-camadas.js', 'mapas-imagens.js', 'mapas-novo.js', 'mapas-editor.js'];
  const VERSION = document.currentScript.src.split('?')[1] || ''; // o mesmo ?v= da página
  let ctx = null; // utilitários do site
  let h = null;
  let root = null;
  let bank = null;
  let bankKey = '';
  let editor = null; // editor aberto: { destroy }
  let turn = 0; // muda a cada navegação: resposta atrasada de outra tela é descartada
  let saving = Promise.resolve(); // último salvamento em andamento
  let parts = null; // promessa dos arquivos de PARTS

  /* =====================================================================
     1. PEÇAS DE TELA
     ===================================================================== */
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
  // Roda na hora e mostra o erro, seja ele imediato ou de uma promessa
  const run = (fn) => (...args) => { try { return Promise.resolve(fn(...args)).catch(report); } catch (err) { report(err); return Promise.resolve(); } };

  const ICONS = {
    select: 'M5 3l14 8-6 2-3 6z', pan: 'M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3',
    paint: 'M14 4l6 6-8 8-6-6zM6 12l-2 8 8-2', room: 'M4 5h16v14H4zM4 9h.01M4 9l5-4M4 15L16 5M7 19L20 8M14 19l6-5', wall: 'M3 5h18v14H3zM3 9.7h18M3 14.3h18M9 5v4.7M15.5 9.7v4.6M9 14.3V19',
    door: 'M6 21V4h12v17M3 21h18M14.5 12.2v1.3', make: 'M9 7l3.5-3.5 8 8L17 15zM13 11l-9 9', fill: 'M10.5 4.5l8 8-7 7-7.5-7.5zM8 2v5M4.5 12h13.5M20.5 16.5c1 1.4 1.3 2.1 1.3 2.7a1.3 1.3 0 0 1-2.6 0c0-.6.3-1.3 1.3-2.7z',
    pick: 'M12.5 5.5l6 6M17.3 3.3a2.4 2.4 0 0 1 3.4 3.4L17 10.5 13.5 7zM14 9l-9 9v2.5h2.5l9-9', build: 'M4 21V6.5L12 3v18M12 9h8v12M2.5 21h19M8 9v.01M8 13v.01M8 17v.01M16 13v.01M16 17v.01',
    pen: 'M4 20l4-1L20 7l-3-3L5 16zM14 7l3 3', rect: 'M4 6h16v12H4z', circle: 'M12 4a8 8 0 1 0 .01 0z', light: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10c1 1 1 2 1 3h6c0-1 0-2 1-3a6 6 0 0 0-4-10z',
    measure: 'M3 16L16 3l5 5L8 21zM7 12l2 2M10 9l3 3M13 6l2 2', undo: 'M9 7L4 12l5 5M4 12h10a6 6 0 0 1 6 6', redo: 'M15 7l5 5-5 5M20 12H10a6 6 0 0 0-6 6',
    back: 'M15 5l-7 7 7 7', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', close: 'M6 6l12 12M18 6L6 18', more: 'M5 12h.01M12 12h.01M19 12h.01', check: 'M5 12.5l4.5 4.5L19 7.5',
    rotate: 'M19.5 12.5a7.5 7.5 0 1 1-2.3-5.9M19.5 3v4.5H15', flip: 'M12 3v18M9 7L3 17h6zM15 7l6 10h-6z', copy: 'M8.5 8.5H20V20H8.5zM15.5 8.5V4H4v11.5h4.5',
    box: 'M4 7.8l8-4.3 8 4.3v8.4l-8 4.3-8-4.3zM4 7.8l8 4.4 8-4.4M12 12.2v8.3', pieces: 'M4 4h7v7H4zM14 4h6v7h-6zM4 14h7v6H4zM14 14h6v6h-6z', people: 'M9 11a3.5 3.5 0 1 0-.01 0zM2.5 20c0-3.5 3-5.8 6.5-5.8s6.5 2.3 6.5 5.8M15.5 11a3.3 3.3 0 1 0-1-6.3M18 14.6c2.2.7 3.5 2.7 3.5 5.4',
    image: 'M4 5h16v14H4zM4 16.5l5-5 4 4 2.5-2.5 4.5 4.5M15.5 9.3v.01', map: 'M9 4L3 6.5V20l6-2.5 6 2.5 6-2.5V4l-6 2.5zM9 4v13.5M15 6.5V20',
    eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 .01 0z', eyeoff: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM4 4l16 16',
    search: 'M10.5 4a6.5 6.5 0 1 0 .01 0zM15.3 15.3L21 21', star: 'M12 3.5l2.6 5.4 6 .8-4.4 4.1 1.1 5.9-5.3-2.9-5.3 2.9 1.1-5.9-4.4-4.1 6-.8z', clock: 'M12 3.5a8.5 8.5 0 1 0 .01 0zM12 7.5V12l3.2 2', filter: 'M3.5 5h17l-6.6 7.6v6l-3.8 1.9v-7.9z', bolt: 'M13 2.5L5 13.5h6l-.5 8L19 10.5h-6.5z',
    lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3', unlock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 7.5-2', up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6', left: 'M15 6l-6 6 6 6', right: 'M9 6l6 6-6 6', trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
    floors: 'M3 20.5h4.7v-4.7h4.6v-4.6h4.7V6.5H21', layers: 'M12 3.5l9 4.7-9 4.7-9-4.7zM3.5 12.3l8.5 4.4 8.5-4.4M3.5 16.3l8.5 4.4 8.5-4.4', size: 'M9.5 4H4v5.5M4 4l6.5 6.5M14.5 20H20v-5.5M20 20l-6.5-6.5', dice: 'M5 5h14v14H5zM9 9h.01M15 9h.01M12 12h.01M9 15h.01M15 15h.01', line: 'M5 19L19 5',
    top: 'M5 4.5h14M12 20V8.5M7 13l5-5 5 5', bottom: 'M5 19.5h14M12 4v11.5M7 11l5 5 5-5', grip: 'M4 8h16M4 12h16M4 16h16', outline: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M8.5 8.5h7v7h-7z', merge: 'M12 3v9M8.5 8.5L12 12l3.5-3.5M4 16h16M4 20h16', clear: 'M8 20h12M5.5 14.5l9-9 5 5L11 19H8.5l-3-3a1 1 0 0 1 0-1.5zM10 10l5 5'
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
  // Escolha entre poucas opções, todas à vista: options [[valor, nome], ...]
  function segmented(label, options, value, onChange) {
    const box = h('div', 'mp-seg', ...options.map(([v, text]) => {
      const b = button(text, 'mp-seg__item', () => { Array.from(box.children).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); return onChange(v); });
      b.setAttribute('aria-pressed', String(v === value));
      return b;
    }));
    return group(label, box);
  }
  // Rótulo por cima de algo que não é um campo só
  function group(label, box, hint) {
    const l = h('span', 'field__label', label);
    l.id = 'mp-f' + (++fieldId);
    box.setAttribute('role', 'group');
    box.setAttribute('aria-labelledby', l.id);
    return h('div', 'field', l, box, hint && h('p', 'field__hint', hint));
  }
  // Cores de uma peça do acervo
  function swatches(tints, value, onChange) {
    const box = h('div', 'mp-tints', ...tints.map((color, i) => {
      const b = button('', 'mp-tint', () => { Array.from(box.children).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); return onChange(i); });
      b.style.setProperty('--dot', window.VORTEX_MAPAS_ARTE.PAL[color] || color);
      b.setAttribute('aria-label', 'Cor ' + (i + 1) + ' de ' + tints.length);
      b.setAttribute('aria-pressed', String(i === (value || 0)));
      return b;
    }));
    return box;
  }
  // Escolha entre opções com desenho: list [{ id, name, thumb() }]
  function tiles(list, value, onChange, cls) {
    const box = h('div', 'mp-tiles' + (cls ? ' ' + cls : ''), ...list.map((x) => {
      const b = button(x.thumb(), 'mp-tile', () => { Array.from(box.children).forEach((y) => y.setAttribute('aria-pressed', String(y === b))); return onChange(x.id); });
      b.append(h('span', '', x.name));
      b.title = x.name;
      b.setAttribute('aria-pressed', String(x.id === value));
      return b;
    }));
    return box;
  }
  // Troca o conteúdo mantendo o foco no campo que ocupa o mesmo lugar
  function refill(box, nodes) {
    const fields = () => Array.from(box.querySelectorAll('input, textarea, select, button'));
    const at = fields().indexOf(document.activeElement);
    box.replaceChildren(...nodes);
    const next = at >= 0 && fields()[at];
    if (next) { next.focus({ preventScroll: true }); if (next.select && next.type !== 'range' && next.type !== 'color') next.select(); }
  }
  // Roda fn quando o foco já passou ao próximo campo, e nunca com o botão do mouse apertado: o clique cairia num botão que já não existe
  let pressing = false;
  window.addEventListener('pointerdown', () => { pressing = true; }, true);
  ['pointerup', 'pointercancel'].forEach((type) => window.addEventListener(type, () => { pressing = false; }, true));
  const soon = (fn) => setTimeout(() => { if (pressing) ['pointerup', 'pointercancel'].forEach((type) => window.addEventListener(type, () => soon(fn), { once: true })); else fn(); });
  const pickFiles = (accept, many) => new Promise((resolve) => { // lista vazia: a pessoa desistiu
    const i = h('input', '');
    i.type = 'file'; i.accept = accept; i.multiple = Boolean(many);
    i.addEventListener('change', () => resolve(Array.from(i.files)));
    i.addEventListener('cancel', () => resolve([]));
    i.click();
  });
  async function pickImage(maxSide, transparent) {
    const [file] = await pickFiles('image/*');
    if (!file) return null;
    ctx.toast('Enviando a imagem...');
    return { ref: await bank.addImage(await B.shrinkImage(file, maxSide, transparent)), name: file.name.replace(/\.[^.]+$/, '').slice(0, 60) };
  }

  // Imagens prontas para desenhar. "char:ID" é o retrato atual de uma ficha do site; "item:ID", a figura de um item ou de uma criatura da Oficina
  const thumbs = new Set();
  const getImage = M.imageCache(async (ref) => {
    if (ref.indexOf('char:') === 0) { const c = await ctx.db().getCharacter(ref.slice(5)); return c ? c.image || c.thumb : ''; }
    if (ref.indexOf('item:') !== 0) return bank.imageData(ref);
    const e = await ctx.search.entry(ref.slice(5));
    const src = e ? ctx.search.art(e) : '';
    return src.indexOf('data:image/svg') === 0 ? src.replace('viewBox%3D', 'width%3D%2218%22%20height%3D%2218%22%20viewBox%3D') : src; // sem tamanho próprio, o desenho não entra no canvas em todo navegador
  }, () => {
    if (editor) editor.draw();
    thumbs.forEach((t) => { if (t.canvas.isConnected) t.paint(); else thumbs.delete(t); });
  });
  // Desenho pequeno de peça ou material, sem a margem vazia e ampliado em pixels inteiros da tela para não borrar
  function crisp(cv, room) {
    const { width: w, height: hh } = cv;
    const px = cv.getContext('2d').getImageData(0, 0, w, hh).data;
    let [x0, y0, x1, y1] = [w, hh, 0, 0];
    for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3] > 40) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + 1); y1 = Math.max(y1, y + 1); }
    const [cw, ch] = [Math.max(1, x1 - x0), Math.max(1, y1 - y0)];
    const ratio = window.devicePixelRatio || 1;
    const out = h('canvas', '');
    out.width = cw;
    out.height = ch;
    out.getContext('2d').drawImage(cv, -x0, -y0);
    const fit = (room * ratio) / Math.max(cw, ch); // pixels da tela para cada pixel do desenho
    const zoom = (fit > 1 ? Math.floor(fit) : fit) / ratio;
    out.style.width = cw * zoom + 'px';
    out.style.height = ch * zoom + 'px';
    if (fit < 1) out.style.imageRendering = 'auto';
    return h('span', 'mp-thumb', out);
  }
  const pieceThumb = (it, room) => crisp(window.VORTEX_MAPAS_ARTE.sprite(M.defOf(it), { w: it.w, h: it.h, rot: it.rot, flip: it.flip, tint: it.k === 'door' ? '#8d99a9' : it.tint, seed: it.seed || 0, state: it.state, gm: true }).cv, room || 64);
  const figureThumb = (it, room) => crisp(window.VORTEX_MAPAS_ARTE.sprite(M.figureOf(it), { rot: it.rot, flip: it.flip, dye: it.dye }).cv, room || 64);
  const materialThumb = (ch, room) => crisp(window.VORTEX_MAPAS_ARTE.material(ch), room || 32);
  function assetThumb(a) {
    if (a.thumb) { const img = h('img', 'mp-thumb'); img.src = a.thumb; img.alt = ''; img.draggable = false; return img; }
    if (a.kind === 'map' || a.kind === 'build') return h('span', 'mp-thumb', icon(a.kind === 'map' ? 'room' : 'build'));
    if (a.kind !== 'set' && M.defOf(a.data)) return pieceThumb(a.data);
    if (a.kind !== 'set' && M.figureOf(a.data)) return figureThumb(a.data);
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
      items.forEach((it) => { c.imageSmoothingEnabled = !(it.a || it.look); M.drawItem(c, it, getImage, { gm: true }); });
    };
    paint();
    thumbs.add({ canvas, paint });
    return canvas;
  }
  const metres = (cells, unit) => String(Math.round(cells * (unit || 1.5) * 10) / 10).replace('.', ',');
  const sizeText = (cols, rows, unit) => cols + ' × ' + rows + ' casas · ' + metres(cols, unit) + ' × ' + metres(rows, unit) + ' m';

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
  // Pergunta alguns campos: [{ key, label, value, options, type, min, max, long, hint, list }]. list: sugestões. Devolve os valores ou null.
  function ask(title, fields, ok) {
    return new Promise((resolve) => {
      const values = Object.fromEntries(fields.map((f) => [f.key, f.value]));
      const set = (key) => (v) => { values[key] = v; };
      const nodes = fields.map((f) => {
        if (f.type === 'check') return check(f.label, f.value, set(f.key));
        if (f.type === 'color') return field(f.label, colorInput(f.value, set(f.key)), f.hint);
        if (f.type === 'number') return field(f.label, numberInput(f.value, f.min, f.max, 1, set(f.key)), f.hint);
        if (f.options) return field(f.label, select(f.options, f.value, set(f.key)), f.hint);
        const input = textInput(f.value, set(f.key), { long: f.long, max: f.long ? 600 : f.max });
        const node = field(f.label, input, f.hint);
        if (f.list && f.list.length) { // sugestões enquanto a pessoa escreve
          const list = h('datalist', '', ...f.list.map((v) => { const o = h('option', ''); o.value = v; return o; }));
          list.id = input.id + '-lista';
          input.setAttribute('list', list.id);
          node.append(list);
        }
        return node;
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

  // Guarda na ficha como ela aparece nos mapas. Espera a pessoa parar de trocar as cores
  const figureWait = new Map();
  function keepFigure(id, figure) {
    clearTimeout(figureWait.get(id));
    figureWait.set(id, setTimeout(() => ctx.saveFigure(id, figure).catch(report), 1200));
  }
  /* Campos de um item, usados no painel do editor e na biblioteca.
     o: change(patch) grava (patch pode ser uma função do item atual); preview(patch) só mostra; roll(resultado) publica um teste */
  function itemForm(it, o) {
    // Item ou criatura que veio da Oficina: a janela de detalhes de lá abre aqui mesmo
    const source = (id, label) => row(ghost(label, async () => { const e = await ctx.search.entry(id); if (!e) throw fail('Não está mais na Oficina.'); ctx.search.open(e); }));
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
      // Retrato numa moldura ou boneco em pixel art. A escolha de uma ficha da pessoa vale também nos próximos mapas
      const figure = M.figureOf(it);
      const wear = (look, dye) => { const next = M.figureOf({ look }); o.change((now) => Object.assign({ look, dye }, next && figure && now.name === figure.name && { name: next.name })); if (it.char && ctx.profile().chars.includes(it.char)) keepFigure(it.char, { look, dye }); };
      const pick = figure && button('', 'mp-mat', async () => { const look = await kit.search.pickFigure(it); if (look && look !== it.look) wear(look, {}); });
      if (pick) { pick.append(figureThumb(it, 40), h('span', '', figure.name), icon('down')); pick.setAttribute('aria-label', 'Boneco: ' + figure.name + '. Trocar'); }
      const face = [
        segmented('Aparência', [[false, 'Retrato'], [true, 'Boneco']], Boolean(figure), (v) => wear(v ? kit.search.lookOf(it.species) : '', {})),
        figure && row(pick, ghost('Virar', () => o.change((now) => ({ rot: ((now.rot || 0) + 45) % 360 })))),
        figure && h('div', 'mp-dyes', ...Object.entries(figure.dyes).map(([part, list]) => group(window.VORTEX_MAPAS_ARTE.DYES[part], swatches(list, (it.dye || {})[part], (i) => wear(it.look, Object.assign({}, it.dye, { [part]: i })))))),
        !figure && !it.char && imageRow(512),
        !figure && it.img && segmented('Moldura', [[false, 'Redonda'], [true, 'Sem moldura']], Boolean(it.bare), (v) => o.change({ bare: v || undefined }))
      ];
      return [
        field('Nome', textInput(it.name, (v) => o.change({ name: v }))),
        row(field('Tipo', select(B.CATEGORIES.map((c) => [c, c]), it.cat || 'Aliado', (v) => o.change((now) => Object.assign({ cat: v }, Object.values(B.TEAM).includes(now.color) && { color: B.TEAM[v] })))), field('Cor', colorInput(it.color || '#2b7896', (v) => o.change({ color: v })))),
        group('Tamanho', tiles(kit.SIZES.map((n) => ({ id: n, name: n + ' × ' + n, thumb: () => kit.footprint([n, n]) })), it.size || 1, (size) => o.change({ size }), 'mp-tiles--six')),
        ...face,
        it.char && row(ghost('Abrir a ficha', () => window.open('#/character/' + encodeURIComponent(it.char), '_blank'))),
        it.creature && source(it.creature, 'Ver a criatura'),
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
    const def = M.defOf(it);
    const name = field('Nome', textInput(it.name, (v) => o.change({ name: v || (def ? def.name : it.name) })));
    const quarter = (key) => row(ghost('Girar 90°', () => o.change((now) => ({ rot: ((now.rot || 0) + 90) % 360 }))), ghost('Espelhar', () => o.change((now) => ({ flip: !now.flip }))), key);
    if (it.k === 'door' && def) {
      const same = Object.values(window.VORTEX_MAPAS_ARTE.DOORS).filter((d) => Boolean(d.wall) === Boolean(def.wall));
      return [
        row(field('Tipo', select(same.map((d) => [d.id, d.name]), it.a, (v) => o.change((now) => { const p = M.pieceItem(v, true); return { a: v, name: p.name, w: p.w, h: p.h, state: p.state, x: now.x, y: now.y }; }))),
          def.states && field('Estado', select(Object.entries(def.states), it.state, (v) => o.change({ state: v })))),
        h('p', 'field__hint', it.a === 'secreta' ? 'Fechada, ela é uma parede para quem joga.' : kit.search.tells(it)),
        def.grow && row(field('Largura', numberInput(it.w, 1, 8, 1, (v) => o.change({ w: Math.round(v) }))), !def.wall && field('Altura', numberInput(it.h, 1, 8, 1, (v) => o.change({ h: Math.round(v) })))),
        quarter()
      ].filter(Boolean);
    }
    if (it.k === 'obj' && def) {
      return [
        name,
        def.tints && group('Cor', swatches(def.tints, it.tint, (v) => o.change({ tint: v }))),
        def.grow ? row(field('Largura', numberInput(it.w, 0.5, 40, 0.5, (v) => o.change({ w: v }))), field('Altura', numberInput(it.h, 0.5, 40, 0.5, (v) => o.change({ h: v })))) : h('p', 'field__hint', 'Ocupa ' + sizeText(it.w, it.h)),
        h('p', 'field__hint', kit.search.tells(it)),
        quarter(),
        field('Rotação', live('rot', it.rot || 0, 0, 345, 15)),
        def.light && check('Aceso', !it.off, (v) => o.change({ off: !v })),
        window.VORTEX_MAPAS_ARTE.fitting.adapts(it) && check('Encaixe automático', !it.solo, (v) => o.change({ solo: v ? undefined : true }))
      ].filter(Boolean);
    }
    if (it.k === 'obj') {
      const swap = M.fromEmoji(it);
      return [
        name,
        swap && row(primary('Trocar por ' + M.defOf(swap).name + ' em pixel art', () => o.change((now) => Object.assign(M.fromEmoji(now), { emoji: undefined })))),
        it.item && source(it.item, 'Ver o item'),
        !it.img && field('Emoji', textInput(it.emoji, (v) => o.change({ emoji: v || '📦' }), { max: 12 }), 'Aparece enquanto o objeto não tem imagem.'),
        imageRow(768),
        row(field('Largura', numberInput(it.w, 0.25, 40, 0.25, (v) => o.change({ w: v }))), field('Altura', numberInput(it.h, 0.25, 40, 0.25, (v) => o.change({ h: v })))),
        field('Rotação', live('rot', it.rot || 0, 0, 355, 5))
      ].filter(Boolean);
    }
    if (it.k === 'light') return [
      check('Acesa', !it.off, (v) => o.change({ off: !v })),
      row(field('Cor', colorInput(it.color, (v) => o.change({ color: v }))), field('Alcance em casas', live('r', it.r, 1, 20, 0.5))),
      field('Força', live('power', it.power || 1, 0.1, 1, 0.1))
    ];
    if (it.k === 'wall') return [
      field('Material', select(Object.entries(window.VORTEX_MAPAS_ARTE.WALLS).filter(([, w]) => !w.leaves).map(([ch, w]) => [ch, w.name]), it.mat, (v) => o.change({ mat: v }))),
      check('Aparece no mapa', it.show, (v) => o.change({ show: v })),
      h('p', 'field__hint', 'Barra a luz mesmo sem aparecer. Serve para acompanhar as paredes de uma imagem de fundo.')
    ];
    if (it.k === 'entry') return [name, h('p', 'field__hint', 'Marca por onde o grupo entra. Só quem mestra vê.')];
    return [ // traço, retângulo e círculo
      row(field('Cor', colorInput(it.color, (v) => o.change({ color: v }))), field('Espessura', live('width', it.width || 0.1, 0.05, 3, 0.05))),
      it.k === 'rect' && row(field('Largura', numberInput(it.w, 0.25, 200, 0.25, (v) => o.change({ w: v }))), field('Altura', numberInput(it.h, 0.25, 200, 0.25, (v) => o.change({ h: v })))),
      it.k === 'circle' && field('Raio', numberInput(it.r, 0.25, 50, 0.25, (v) => o.change({ r: v })))
    ].filter(Boolean);
  }

  /* =====================================================================
     3. INÍCIO DA ABA
     Mapas, Mesas, Biblioteca e Packs são o mesmo painel da Busca. Parado, cada um mostra o que é dele;
     quando a pessoa procura, o campo olha os quatro de uma vez, mais os geradores e os exemplos.
     ===================================================================== */
  const TABS = [['', 'Mapas'], ['mesas', 'Mesas'], ['biblioteca', 'Biblioteca'], ['packs', 'Packs']];
  const memories = {}; // o que estava sendo procurado em cada uma
  function page(tab, actions, body, find) {
    const nav = h('nav', 'mp-tabs', ...TABS.map(([id, label]) => {
      const a = h('a', '', label);
      a.href = '#/mapas' + (id ? '/' + id : '');
      if (id === tab) a.setAttribute('aria-current', 'page');
      a.addEventListener('click', () => { memories[id] = {}; if (id === tab && location.hash === a.getAttribute('href')) run(show)(id); });
      return a;
    }));
    nav.setAttribute('aria-label', 'Partes dos mapas');
    const title = h('h1', '', 'Mapas');
    title.tabIndex = -1;
    root.replaceChildren(h('div', 'screen__head', title), find || '', nav, actions.length ? h('div', 'mp-actions', ...actions) : '', ...body);
  }
  const loading = () => h('p', 'empty', 'Carregando...');
  const when = (ms) => (ms ? new Date(ms).toLocaleDateString('pt-BR') : '');
  function card(a, meta, open, extra) {
    const b = button('', 'mp-card__open', open);
    b.append(a.view || assetThumb(a), h('span', 'mp-card__name', a.name), h('span', 'mp-card__meta', meta));
    return h('li', 'mp-card', b, extra && extra.length ? h('div', 'mp-card__actions', ...extra) : null);
  }

  // Mapa novo, só com o Térreo. Os outros andares existem quando a pessoa põe
  function newScene(name, rows) {
    return {
      v: 2, name, dark: 0, back: '', shown: 'f1',
      grid: { show: true, type: 'square', color: '#ffffff', alpha: 0.14, snap: true, unit: 1.5 },
      layers: [{ id: 'cena', name: 'Cenário' }, { id: 'tokens', name: 'Personagens' }, { id: 'segredos', name: 'Segredos', hidden: true }],
      floors: [{ id: 'f1', name: M.autoName(0), order: 0, rows, bg: '', ox: 0, oy: 0 }],
      groups: [], items: []
    };
  }
  const mainFloor = (scene) => scene.floors.find((f) => f.id === scene.shown) || M.ground(scene);
  // Miniatura para o cartão, em WebP; navegador que não grava WebP manda JPEG
  function sceneThumb(scene) {
    const box = M.viewOf(scene);
    try {
      const cv = M.snapshot(scene, mainFloor(scene).id, Math.min(480 / box.w, 300 / box.h, 32), getImage, { noGrid: true, box });
      for (const quality of [0.8, 0.6, 0.4]) {
        let data = cv.toDataURL('image/webp', quality);
        if (data.indexOf('data:image/webp') !== 0) data = cv.toDataURL('image/jpeg', quality);
        if (data.length <= 60000) return data;
      }
    } catch (e) { /* imagem de outro site: o navegador não deixa copiar */ }
    return '';
  }
  // A medida do primeiro bloco, quantas alturas o mapa tem e, se for mais de um, quantos blocos
  function sceneSize(scene) {
    const blocks = M.blocksOf(scene);
    return [blocks[0].w, blocks[0].h, new Set(scene.floors.map((f) => f.order)).size].concat(blocks.length > 1 ? blocks.length : []).join('x');
  }
  // "40x30x2" vira "40 × 30 casas · 2 andares"
  function sizeOfCard(size) {
    const [cols, rows, floors, blocks] = String(size || '').split('x').map(Number);
    return floors ? [cols + ' × ' + rows + ' casas', ctx.plural(floors, 'andar', 'andares')].concat(blocks > 1 ? blocks + ' blocos' : []).join(' · ') : '';
  }
  // Tamanhos que as regras do banco aceitam, em caracteres: um mapa do perfil e as linhas de um andar de mesa
  const FULL = { map: 900000, rows: 45000 };
  async function storeScene(own, card, scene) { // scene fora do espaço de trabalho (M.trim)
    const body = M.packScene(scene);
    if (body.length > FULL.map) throw fail('O desenho passou do que cabe num mapa só. Passe um bloco para outro mapa: ícone Blocos, Virar mapa.');
    return own.saveMap(Object.assign({}, card, { name: scene.name, thumb: sceneThumb(scene), size: sceneSize(scene) }), body);
  }
  async function fetchScene(id) { // mapa salvo, já no formato de hoje
    const card = await bank.map(id);
    if (!card) throw fail('Este mapa não existe mais.');
    return M.openScene(card.data);
  }
  async function saveNewMap(scene) {
    const id = await storeScene(bank, {}, scene);
    memories[''] = {}; // ao voltar, a lista mostra o mapa novo
    ctx.go('mapas', 'mapa/' + id);
  }

  // Um resultado de cada tipo: abre com um toque e traz as ações dele embaixo. again redesenha a tela depois de uma mudança
  function homeCard(x, act, again) {
    const F = kit.search;
    const open = () => act(x);
    const withStar = (li) => { li.append(F.starOf(x)); return li; };
    if (x.type === 'meu') {
      const a = x.card;
      return withStar(card(a, [sizeOfCard(a.size), a.folder, 'Salvo em ' + when(a.updatedAt)].filter(Boolean).join(' · '), open, [
        ghost('Abrir mesa', async () => createTable(await fetchScene(a.id))),
        ghost('Duplicar', async () => { const scene = await fetchScene(a.id); await storeScene(bank, { folder: a.folder }, Object.assign(scene, { name: ('Cópia de ' + a.name).slice(0, 80) })); return again(); }),
        ghost('Pasta', async () => {
          const folders = Array.from(new Set((await bank.maps()).map((m) => m.folder).filter(Boolean)));
          const v = await ask('Pasta de ' + a.name, [{ key: 'folder', label: 'Pasta', value: a.folder, list: folders, hint: 'Serve para filtrar os seus mapas. Vazio tira da pasta.' }]);
          if (v) { await bank.saveCard(a.id, { folder: v.folder }); return again(); }
        }),
        danger('Excluir', async () => {
          if (!await ctx.askConfirm({ title: 'Excluir ' + a.name + '?', text: 'O mapa some do seu perfil em todos os aparelhos.', ok: 'Excluir' })) return;
          await bank.removeMap(a.id);
          return again();
        })
      ]));
    }
    if (x.type === 'mesa') {
      const t = x.table;
      const a = h('a', 'row__open', h('span', 'row__main', h('span', 'row__title', t.name), h('span', 'row__meta', t.gm ? 'Você mestra' : 'Você joga')), h('span', 'code-tag', t.code));
      a.href = '#/mapas/' + t.code;
      a.addEventListener('click', () => bank.use(x.id));
      return h('li', 'row', a, F.starOf(x), t.gm
        ? danger('Excluir', async () => {
          if (!await ctx.askConfirm({ title: 'Excluir ' + t.name + '?', text: 'A mesa some para todos, com os itens e as rolagens. Os mapas salvos no perfil continuam.', ok: 'Excluir' })) return;
          await bank.removeTable(t.code);
          await bank.forgetTable(t.code);
          return again();
        })
        : ghost('Tirar da lista', async () => { await bank.forgetTable(t.code); return again(); }));
    }
    if (x.type === 'pack') return packCard(x.pack, { Meus: x.pack.public ? 'Publicado' : 'Só você vê', Oficial: x.pack.seed && x.pack.assets.length + ' itens' + (x.used ? ' · em uso' : '') }[x.src] || [x.pack.author && 'por ' + x.pack.author, x.used && 'em uso'].filter(Boolean).join(' · '));
    if (x.asset) {
      const a = x.asset;
      return withStar(card(a, [F.TYPES[x.type].one, a.kind === 'token' ? a.data.cat : '', x.pack ? 'do pack ' + x.pack.name : a.folder].filter(Boolean).join(' · '), open, x.pack ? [ghost('Copiar', () => copyAsset(a))] : [
        a.kind === 'build' && ghost('Usar', () => kit.openPlace(kit.ownBuilding(a))),
        ghost('Pôr num pack', () => sendToPack(a)),
        danger('Excluir', async () => { if (await ctx.askConfirm({ title: 'Excluir ' + a.name + '?', text: 'Some da sua biblioteca. O que já está nos mapas continua lá.', ok: 'Excluir' })) { await bank.removeAsset(a.id); return again(); } })
      ].filter(Boolean)));
    }
    return withStar(card({ name: x.name, view: x.def.make ? F.thumbOf(x) : kit.miniature(F.sceneOf(x.def).scene) }, F.says(x), open)); // gerador ou exemplo do site
  }
  function openResult(x, again) {
    bank.use(x.id);
    if (x.type === 'meu') return ctx.go('mapas', 'mapa/' + x.card.id);
    if (x.type === 'exemplo') return kit.openPlace(x.def);
    if (x.asset && x.pack) return copyAsset(x.asset);
    if (x.asset) return editAsset(x.asset).then(async (v) => { if (v) { await bank.saveAsset(v); again(); } });
    return ctx.go('mapas', 'novo/prontos/' + x.def.id);
  }
  // Resultado misturado sai em blocos, um por tipo; o do melhor resultado vem primeiro
  const LISTS = { mesa: 'rows', pack: 'mp-packs' };
  const byType = (list) => Array.from(new Set(list.map((x) => x.type))).map((t) => [kit.search.TYPES[t].name, list.filter((x) => x.type === t), LISTS[t]]);
  const byFolder = (list) => { const names = Array.from(new Set(list.map((x) => x.facts.pasta || ''))).sort((a, b) => a.localeCompare(b, 'pt-BR')); return names.map((f) => [names.length > 1 && (f || 'Sem pasta'), list.filter((x) => (x.facts.pasta || '') === f)]); };
  /* o: { actions, before, get (a lista da tela), rest (o que aparece parado), sections, empty } */
  function home(tab, o) {
    const F = kit.search;
    const again = () => home(tab, o);
    const known = async () => (await F.packs()).filter((x) => !x.initial || x.used); // os packs iniciais só aparecem na tela deles
    const sources = [['', F.myMaps], ['mesas', F.tables], ['biblioteca', F.library], ['packs', known]];
    const panel = F.panel({
      memory: memories[tab] = memories[tab] || {}, hint: 'Buscar em mapas, mesas, biblioteca e packs', empty: o.empty,
      types: ['meu', 'mesa', 'token', 'objeto', 'conjunto', 'construcao', 'pack', 'gerador', 'exemplo'], rest: o.rest,
      sources: [{ when: 'now', get: o.get }].concat(sources.filter(([id]) => id !== tab).map(([, get]) => ({ when: 'use', get })), { when: 'use', get: F.generators }, { when: 'use', get: F.examples }),
      draw: (x, act) => homeCard(x, act, again), act: (x) => openResult(x, again),
      sections: (list, calm) => (calm ? o.sections || ((all) => [['', all, LISTS[o.kind]]]) : byType)(list),
      searching: (on) => root.classList.toggle('is-searching', on)
    });
    page(tab, o.actions, [o.before, panel.node].filter(Boolean), panel.top);
  }

  function homeMaps() {
    home('', {
      kind: 'meu', get: kit.search.myMaps, rest: (x) => x.type === 'meu',
      empty: 'Nenhum mapa ainda. Em "Novo mapa" você começa em branco, gera um lugar pronto ou parte de um exemplo.',
      actions: [primary('Novo mapa', () => ctx.go('mapas', 'novo')), ghost('Importar do Dungeondraft', async () => {
        const [file] = await pickFiles('.dd2vtt,.uvtt,.df2vtt,.json');
        if (!file) return;
        let vtt;
        try { vtt = M.readVtt(await file.text()); } catch (e) { throw fail(e.message); }
        ctx.toast('Importando o mapa...');
        const blob = await (await fetch(vtt.image)).blob();
        const scene = newScene(file.name.replace(/\.[^.]+$/, '').slice(0, 60), M.emptyRows(vtt.cols, vtt.rows));
        scene.floors[0].bg = await bank.addImage(await B.shrinkImage(blob, 2600, false));
        scene.items = vtt.lights.concat(vtt.walls).map((l, i) => Object.assign(l, { id: B.newId(), f: 'f1', l: 'cena', z: i }));
        await saveNewMap(scene);
      })]
    });
  }

  function homeTables() {
    const code = textInput('', null, { max: 6, placeholder: 'Ex.: VX7K2Q' });
    code.classList.add('input--code');
    const form = h('form', 'mp-join', field('Código da mesa', code), h('button', 'btn btn--primary', 'Entrar'));
    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const c = code.value.trim().toUpperCase();
      if (TABLE_CODE.test(c)) ctx.go('mapas', c); else ctx.toast('O código da mesa tem 6 letras e números.');
    });
    const create = ghost('Criar mesa', async () => {
      const mapsNow = await bank.maps();
      const ready = window.VORTEX_MAPAS_PRONTOS.EXAMPLES;
      const v = await ask('Criar mesa', [
        { key: 'name', label: 'Nome da mesa', value: 'Mesa de ' + (ctx.profile().name || 'jogo'), required: true },
        { key: 'map', label: 'Mapa', value: '', options: [['', 'Só o chão, para desenhar na hora']].concat(mapsNow.map((m) => [m.id, m.name]), ready.map((m) => ['pronto:' + m.id, m.name + ' (exemplo)'])) }
      ], 'Criar mesa');
      if (!v) return;
      const def = ready.find((m) => 'pronto:' + m.id === v.map);
      const scene = def ? kit.sceneFrom(def.name, window.VORTEX_MAPAS_PRONTOS.compose(def, {})) : v.map ? await fetchScene(v.map) : newScene('', M.emptyRows(30, 20).map((r) => 'a'.repeat(r.length)));
      await createTable(Object.assign(scene, { name: v.name }));
    });
    home('mesas', {
      kind: 'mesa', get: kit.search.tables, rest: (x) => x.type === 'mesa', actions: [create], before: form,
      empty: 'Nenhuma mesa ainda. Crie uma para jogar com o grupo ou entre com o código que o mestre passou.'
    });
  }

  /* =====================================================================
     4. BIBLIOTECA E PACKS
     ===================================================================== */
  const KIND = { token: 'Token', obj: 'Objeto', set: 'Conjunto', build: 'Construção' };
  const BLANK = {
    token: () => ({ k: 'token', name: 'Novo token', cat: 'Aliado', size: 1, color: B.TEAM.Aliado, look: kit.search.lookOf(''), bars: [{ name: 'Vida', now: 10, max: 10 }] }),
    obj: () => ({ k: 'obj', name: 'Novo objeto', emoji: '📦', w: 1, h: 1 })
  };

  // Edita um token ou objeto da biblioteca. Devolve o item pronto para salvar, ou null.
  function editAsset(a) {
    if (a.kind === 'set' || a.kind === 'build') {
      return ask('Editar ' + KIND[a.kind].toLowerCase(), [{ key: 'name', label: 'Nome', value: a.name, required: true }, { key: 'folder', label: 'Pasta', value: a.folder }])
        .then((v) => v && Object.assign({}, a, v));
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
          change: (p) => { data = Object.assign({}, data, typeof p === 'function' ? p(data) : p); soon(build); },
          preview: (p) => { data = Object.assign({}, data, p); show(); }
        }).concat(field('Pasta', textInput(folder, (v) => { folder = v; }), 'Agrupa os itens na biblioteca.')));
      };
      build();
      modal(a.id ? 'Editar ' + a.name : data.name, [thumb, box], (done) => [ghost('Cancelar', () => done(null)), primary('Salvar', () => done(Object.assign({}, a, { name: data.name || 'Sem nome', folder, data })))], resolve);
    });
  }

  function homeLibrary() {
    const make = (kind) => async () => { const a = await editAsset({ kind, folder: '', data: BLANK[kind]() }); if (a) { await bank.saveAsset(a); return homeLibrary(); } };
    home('biblioteca', {
      get: kit.search.library, rest: (x) => Boolean(x.asset) && !x.pack, sections: byFolder,
      actions: [primary('Novo token', make('token')), ghost('Novo objeto', make('obj')), ghost('Trazer imagens', async () => { if (await kit.bringImages({ kind: 'token', ok: 'Guardar', home: true })) return homeLibrary(); })],
      empty: 'Sua biblioteca está vazia. Crie tokens e objetos aqui, ou guarde peças e partes de um mapa pelo editor.'
    });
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
    a.addEventListener('click', () => bank.use('pack:' + p.id));
    return h('li', '', a);
  }
  function homePacks() {
    const create = primary('Novo pack', async () => {
      const v = await ask('Novo pack', PACK_FIELDS({}), 'Criar pack');
      if (!v) return;
      const id = B.newId();
      await bank.savePack(id, Object.assign(v, { public: Boolean(v.public), owner: (await bank.account()).owner, author: ctx.profile().name || 'Anônimo' }));
      ctx.go('mapas', 'pack/' + id);
    });
    const TITLE = { Meus: 'Seus packs', Oficial: 'Packs do Vortex', 'Do banco': 'Publicados por outras pessoas' };
    home('packs', {
      get: kit.search.packs, rest: (x) => x.type === 'pack', actions: [create], empty: 'Nenhum pack ainda.',
      sections: (list) => Object.keys(TITLE).map((src) => [TITLE[src], list.filter((x) => x.src === src), 'mp-packs']).filter(([, some]) => some.length)
    });
  }
  async function packPage(id, mine) {
    page('packs', [], [loading()]);
    const again = () => packPage(id, turn);
    const account = await bank.account();
    const p = await bank.pack(id);
    if (!p) { if (mine === turn) page('packs', [], [h('p', 'empty', 'Este pack não existe mais.')]); return; }
    const assets = await bank.assets(id);
    if (mine !== turn) return;
    const own = !p.seed && p.owner === account.owner;
    const used = account.packs.includes(id);
    const actions = [];
    if (own) {
      actions.push(primary('Pôr itens da biblioteca', async () => {
        const list = await bank.assets();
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
    } else {
      actions.push(primary(used ? 'Parar de usar' : 'Usar nos meus mapas', async () => { await bank.saveAccount((a) => ({ packs: a.packs.filter((x) => x !== id).concat(used ? [] : id) })); return again(); }));
    }
    const F = kit.search;
    const panel = F.panel({
      hint: 'Buscar em ' + p.name, empty: 'Este pack ainda está vazio.', types: ['token', 'objeto', 'conjunto', 'construcao'],
      sources: [{ when: 'now', get: () => assets.map((a) => F.ofAsset(a, p)) }], sections: (list, calm) => (calm ? byFolder(list) : [['', list]]),
      act: async (x) => { if (!own) return copyAsset(x.asset); const v = await editAsset(x.asset); if (v) { await bank.saveAsset(v, id); return again(); } },
      draw(x, act) {
        const a = x.asset;
        const li = card(a, [F.TYPES[x.type].one, a.kind === 'token' ? a.data.cat : '', a.folder].filter(Boolean).join(' · '), () => act(x), [own ? danger('Tirar', async () => { await bank.removeAsset(a.id, id); return again(); }) : ghost('Copiar', () => copyAsset(a))]);
        li.append(F.starOf(x));
        return li;
      }
    });
    page('packs', actions, [
      h('h2', 'mp-packtitle', p.name),
      h('p', 'block__hint', [p.desc, 'Por ' + p.author + '.', own ? (p.public ? 'Publicado para todos.' : 'Só você vê. Para publicar, use "Editar pack".') : used ? 'As peças dele aparecem na busca do editor.' : 'Ao usar, as peças dele entram na busca do editor.'].filter(Boolean).join(' ')),
      assets.length > 6 ? panel.top : '', panel.node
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

  /* Mapa do perfil: salvo sozinho alguns segundos depois de cada mudança.
     Enquanto não chega na nuvem, um rascunho fica neste aparelho.
     Mapa antigo abre convertido, e o guardado só é trocado quando algo muda aqui. */
  async function openMap(id, mine) {
    message('Abrindo o mapa...');
    const own = bank; // trocar de perfil no meio de um salvamento não muda o destino
    const asset = await own.map(id);
    if (mine !== turn) return;
    if (!asset) { message('Este mapa não existe mais.'); return; }
    const draftKey = 'vortex.maps.draft/' + bankKey + '/' + id;
    let draft = null;
    try { draft = JSON.parse(localStorage.getItem(draftKey)); } catch (e) { /* rascunho ilegível: fica o salvo */ }
    const recovered = Boolean(draft && draft.at > asset.updatedAt);
    const from = recovered ? draft.data : asset.data;
    const scene = M.openScene(from, true);
    let dirty = recovered;
    let version = 0;
    let timer = 0;
    const keepDraft = () => { try { localStorage.setItem(draftKey, '{"at":' + Date.now() + ',"data":' + M.packScene(M.trim(scene)) + '}'); } catch (e) { /* sem espaço: vale a nuvem */ } };
    const flush = () => {
      clearTimeout(timer);
      if (!dirty) return saving;
      const at = version;
      ed.status('Salvando...');
      saving = saving.catch(() => {}).then(() => storeScene(own, { id, folder: asset.folder }, M.trim(scene))).then(() => {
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
    const ed = kit.createEditor({
      kind: 'map', id, gm: true, scene, me: (await own.account()).owner, flush,
      persist() { version++; dirty = true; ed.status('Alterado'); clearTimeout(timer); timer = setTimeout(flush, 3000); },
      close() { window.removeEventListener('pagehide', onHide); if (dirty) { keepDraft(); flush(); } }
    });
    const onHide = () => { if (dirty) { keepDraft(); flush(); } };
    window.addEventListener('pagehide', onHide);
    editor = ed;
    if (recovered) { ctx.toast('Recuperei as últimas mudanças deste aparelho.'); flush(); } else ed.status('Salvo');
    if (!recovered && !(from.v >= 2)) ctx.toast('Este mapa era do formato antigo e abriu com os materiais novos. O original só muda se você mexer em algo.');
    if (kit.pending && kit.pending.map === id) ed.stamp(kit.pending.build); // construção escolhida na página Novo mapa
    kit.pending = null;
  }

  /* Mesa: ajustes, andares, itens e rolagens são documentos separados, ouvidos ao vivo, e cada mudança
     grava só o que mudou. Móveis e paredes traçadas do mestre vão junto com o andar, em props;
     o que se mexe durante o jogo e o que os jogadores puseram tem um documento para cada.
     Na mesa tudo conta do canto do mapa original; no editor esse canto fica no meio do espaço de trabalho. place diz onde, { at: [x, y],
     frame: a medida do mapa original }, e é sempre o mesmo numa mesa: pintar para fora dele não muda o que já está guardado. */
  const SETTINGS = ['name', 'dark', 'back', 'grid', 'layers', 'groups', 'blocks', 'shown'];
  const settingsOf = (scene) => Object.fromEntries(SETTINGS.map((k) => [k, scene[k]]));
  const fixed = (it, owner) => (it.k === 'obj' || it.k === 'wall') && (!it.by || it.by === owner);
  const playable = (it, me) => it.by === me || (it.k === 'token' && it.cat === 'Aliado'); // um jogador mexe nos aliados e no que ele mesmo pôs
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
  const tooFull = (f, { at, frame }) => (M.packRows(M.floorInFrame(f, at, frame).rows).length > FULL.rows ? f.name + ' tem desenho demais para uma mesa só. Passe um bloco para outra mesa ou para outro andar.' : '');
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
      if (op.after && !fixed(op.after, owner)) writes.push({ path: base + '/items/' + op.id, data: itemAt(op.after, place.at) });
      else if (op.before && !fixed(op.before, owner)) writes.push({ path: base + '/items/' + op.id, data: null });
    });
    return scene.floors.filter((f) => floors.has(f.id)).map((f) => ({ path: base + '/floors/' + f.id, data: floorDoc(scene, f, owner, place) })).concat(writes);
  }

  async function createTable(from) { // fora do espaço de trabalho
    const scene = B.clone(from);
    const { cols, rows } = M.sizeOf(scene.floors[0]);
    const place = { at: [0, 0], frame: [cols, rows] };
    const full = scene.floors.map((f) => tooFull(f, place)).find(Boolean);
    if (full) throw fail(full);
    scene.shown = mainFloor(scene).id;
    scene.items.forEach((it) => { delete it.by; }); // tudo passa a ser de quem mestra
    let code = '';
    do { code = Array.from({ length: 6 }, () => ctx.CODE_ALPHABET[Math.floor(Math.random() * ctx.CODE_ALPHABET.length)]).join(''); } while (await bank.store.get('mapTables/' + code));
    const { owner } = await bank.account();
    const base = 'mapTables/' + code;
    await bank.store.batch([{ path: base, data: Object.assign(settingsOf(scene), { v: 2, owner, createdAt: Date.now() }) }].concat(
      tableWrites(base, scene, owner, scene.floors.map((f) => ({ t: 'floor', id: f.id, after: f })).concat(scene.items.map((it) => ({ t: 'item', id: it.id, after: it }))), place)));
    await bank.rememberTable({ code, name: scene.name, gm: true });
    ctx.go('mapas', code);
  }

  async function openTable(code, mine) {
    message('Entrando na mesa...');
    const { owner: me } = await bank.account();
    if (mine !== turn) return;
    const store = bank.store;
    const base = 'mapTables/' + code;
    const stops = [];
    const live = { table: null, floors: null, items: null, rolls: null };
    let ed = null;
    let stale = false; // o que está gravado é de um formato antigo, e aqui aparece já convertido
    let place = null; // onde fica o canto dela no espaço de trabalho
    let moved = {}; // quanto andaram os itens de cada andar do que está guardado até o editor: { id do andar: [dx, dy] }
    const stop = () => { stops.forEach((f) => f()); stops.length = 0; };
    const quit = (text) => { stop(); if (mine !== turn) return; if (ed) { ed.destroy(); editor = null; ctx.fullScreen(false); } message(text); };
    const onFail = (err) => quit(friendly(err));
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
      const known = new Set(props.map((it) => it.id));
      let scene = Object.assign(settingsOf(live.table), { floors: live.floors, items: props.concat(live.items.filter((it) => !known.has(it.id))) });
      // o piso de hoje usa letra minúscula, e o antigo nunca usou: vale o chão, se o ajuste da mesa chegar um instante depois
      const legacy = live.table.v !== 2 && !live.floors.some((f) => /[a-z]/.test(f.rows.join('')));
      let border = 0; // casas que a conversão abriu em volta do mapa
      if (legacy) { scene = M.upgrade(Object.assign(scene, { theme: live.table.theme })); border = (scene.floors[0].rows.length - live.floors[0].rows.length) / 2; }
      const done = M.tidy(Object.assign(scene, { v: 2, back: scene.back || '' }), true);
      stale = legacy || done.changed;
      place = { at: done.at, frame: done.frame };
      moved = Object.fromEntries(live.floors.map((f) => [f.id, (done.moved[f.id] || [0, 0]).map((n, i) => n + border + done.at[i])]));
      return live.table.owner === me ? done.scene : M.withoutHidden(done.scene, (it) => playable(it, me));
    };
    // Mesa do formato antigo: quem mestra grava tudo convertido, de uma vez, ao abrir
    const convert = (scene) => store.batch(
      tableWrites(base, scene, me, scene.floors.map((f) => ({ t: 'floor', id: f.id, after: f })).concat(scene.items.map((it) => ({ t: 'item', id: it.id, after: it }))), place)
        .concat({ path: base, data: Object.assign(settingsAt(settingsOf(scene), place.at), { v: 2, owner: live.table.owner, createdAt: live.table.createdAt || Date.now() }) })
        .concat(scene.items.filter((it) => fixed(it, me) && live.items.some((d) => d.id === it.id)).map((it) => ({ path: base + '/items/' + it.id, data: null }))));
    const sync = () => {
      if (mine !== turn || !live.table || !live.floors || !live.floors.length || !live.items) return;
      const scene = join();
      if (ed) { ed.sync(scene); return; }
      const owner = live.table.owner;
      const gm = owner === me;
      bank.rememberTable({ code, name: scene.name, gm }).catch(report);
      if (gm && stale) convert(scene).catch(report);
      ed = editor = kit.createEditor({
        kind: 'table', id: code, gm, scene, me,
        async persist(ops, now) {
          const patch = settingsAt(Object.assign({}, ...ops.filter((op) => op.t === 'set').map((op) => op.after)), place.at);
          const writes = gm ? tableWrites(base, now, owner, ops, place)
            : ops.filter((op) => op.t === 'item').map(({ id, after }) => ({ path: base + '/items/' + id, data: after && itemAt(after, moved[after.f] || place.at) })); // quem joga grava na medida que está guardada
          if (Object.keys(patch).length) writes.unshift({ path: base, data: patch, merge: true }); // tudo num lote: o andar e a estrutura dele chegam juntos
          if (writes.length) await store.batch(writes);
        },
        refuse: (ops) => ops.filter((op) => op.t === 'floor' && op.after).map((op) => tooFull(op.after, place)).find(Boolean),
        roll: (r, who) => store.set(base + '/rolls/' + B.newId(), { by: ctx.profile().name || 'Alguém', who: who || '', label: r.label, detail: r.detail, total: r.total, flag: r.flag || '', at: Date.now() }),
        close: stop
      });
      if (live.rolls) ed.rolls(live.rolls);
    };
    stops.push(
      store.watch(base, (d) => { if (!d) { quit(ed ? 'O mestre excluiu esta mesa.' : 'Não existe mesa com o código ' + code + '. Confira com o mestre.'); return; } live.table = d; sync(); }, onFail),
      store.watchList(base + '/floors', null, (list) => { live.floors = list.map(openFloor).sort((a, b) => a.order - b.order); sync(); }, onFail),
      store.watchList(base + '/items', null, (list) => { live.items = list; sync(); }, onFail),
      store.watchList(base + '/rolls', { order: ['at', 'desc'], limit: 30 }, (list) => { live.rolls = list; if (ed) ed.rolls(list); }, onFail)
    );
    editor = { destroy: stop, draw() {} }; // sair antes de a mesa abrir também para de ouvir
  }

  /* =====================================================================
     6. NAVEGAÇÃO (chamada pelo app.js)
     ===================================================================== */
  // Baixa os arquivos de PARTS, na ordem, uma vez só
  function loadParts() {
    if (!parts) {
      parts = Promise.all(PARTS.map((file) => new Promise((resolve, reject) => {
        const tag = document.createElement('script');
        tag.async = false; // baixam juntos, mas rodam na ordem
        tag.src = file + (VERSION && '?' + VERSION);
        tag.onload = resolve;
        tag.onerror = () => reject(fail('Não consegui baixar os mapas. Confira a internet e tente de novo.'));
        document.head.append(tag);
      })));
      parts.catch(() => { parts = null; });
    }
    return parts;
  }
  function leave() {
    turn++;
    if (editor) { const e = editor; editor = null; e.destroy(); }
    if (bank) bank.saveMarks();
    root.classList.remove('is-searching');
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
    const [part, id, more] = (param || '').split('/');
    try {
      if (!window.VORTEX_MAPAS_ARTE || !kit.createEditor) { message('Carregando...'); await loadParts(); }
      if (part !== 'mapa' && part !== 'pack') await saving.catch(() => {}); // a lista já mostra o que acabou de ser salvo
      await bank.account(); // favoritos e recentes vêm dela
      if (mine !== turn) return;
      if (part === 'mapa' && id) await openMap(id, mine);
      else if (part === 'novo') await kit.newPage(id || '', more);
      else if (part === 'pack' && id) await packPage(id, mine);
      else if (part === 'mesas') homeTables();
      else if (part === 'biblioteca') homeLibrary();
      else if (part === 'packs') homePacks();
      else if (part && TABLE_CODE.test(part.toUpperCase())) await openTable(part.toUpperCase(), mine);
      else if (part) { page('', [], [h('p', 'empty', 'Não existe mesa com esse código. Ele tem 6 letras e números.')]); }
      else homeMaps();
    } catch (err) {
      if (mine === turn) message(friendly(err));
      if (!(err && (err.shown || err.code))) console.error(err);
    }
  }
  function init(site) { ctx = site; h = site.h; root = site.root; }

  // Animação de água, fogo e telas: vale por aparelho e, enquanto ninguém escolhe, segue o "reduzir movimento" dele
  const MOTION_KEY = 'vortex.maps.motion';
  const lessMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const motion = {
    chosen: null, // o que valeu nesta visita, se o aparelho não deixar guardar
    on() { let v = null; try { v = localStorage.getItem(MOTION_KEY); } catch (e) { /* sem armazenamento */ } v = v || motion.chosen; return v ? v === 'on' : !lessMotion.matches; },
    set(on) { motion.chosen = on ? 'on' : 'off'; try { localStorage.setItem(MOTION_KEY, motion.chosen); } catch (e) { /* vale até fechar */ } }
  };

  // O que mapas-novo.js e mapas-editor.js usam daqui. Eles põem sceneFrom, newPage, createEditor e o resto do que fazem
  const kit = {
    get ctx() { return ctx; }, get h() { return h; }, get root() { return root; }, get bank() { return bank; },
    pending: null, // construção que espera um mapa abrir: { map, build }
    motion, num, same, plain, fail, report, run, icon, button, primary, ghost, danger, iconButton, field, textInput, numberInput, slider, colorInput, select, check, row, refill, segmented, group, swatches, tiles,
    pickFiles, pickImage, getImage, pieceThumb, figureThumb, materialThumb, assetThumb, metres, sizeText, sizeOfCard, friendly, modal, ask, soon, itemForm, loading, newScene, mainFloor, sceneThumb, saveNewMap, storeScene, fetchScene, createTable, settingsOf, playable
  };
  window.VORTEX_MAPAS = { init, show, leave, kit };
})();
