/* =====================================================================
   VORTEX | mapas-imagens.js
   Imagens que entram e saem do mapa. Trazer: a imagem do aparelho entra na resolução que ela tem.
   Aparece numa grade, ao lado de um boneco de uma casa, e a pessoa escolhe se ela é token ou objeto e
   de que tamanho. Baixar: uma peça do mapa ou um desenho vira um PNG com quantos pixels a pessoa
   quiser e com o tamanho em casas no nome ("Goblin 2x2.png"), e quem trouxer esse arquivo já acha o
   mesmo tamanho. Só é baixado quando alguém abre a aba Mapas (quem pede é o mapas.js).
   Índice: 1 Arquivos · 2 Tamanho · 3 Grade · 4 Trazer · 5 O que dá para baixar · 6 Baixar
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const B = window.VORTEX_MAPAS_BANCO;
  const ART = window.VORTEX_MAPAS_ARTE;
  const K = window.VORTEX_MAPAS.kit;
  const { h, fail, button, iconButton, ghost, primary, group, field, textInput, numberInput, select, segmented, tiles, check, refill, metres } = K;

  const MOST = 20; // lado maior de uma peça, em casas
  const MANY = 24; // imagens de uma vez
  const FOLDER = 'Imagens'; // pasta da biblioteca em que elas ficam
  const SIZES = [1, 2, 3, 4, 5, 6]; // tamanhos com um toque só, em casas
  const REEL = 16; // quadros de uma imagem, no máximo: é o que o mapas-motor.js separa

  /* ---------- 1. ARQUIVOS ---------- */
  const SIZED = /[\s_([-]+(\d{1,2})\s?[x×]\s?(\d{1,2})[)\]]?$/i;
  // "Goblin 2x2.png" já diz o tamanho em casas; "icone 64x64.png" fala de pixels
  function readName(file) {
    const plain = file.name.replace(/\.[^.]+$/, '');
    const m = plain.match(SIZED);
    const size = m && m.slice(1).map(Number);
    const told = Boolean(size) && size.every((n) => n >= 1 && n <= 12);
    return { name: (told ? plain.slice(0, m.index) : plain).replace(/_+/g, ' ').trim().slice(0, 60) || 'Imagem', size: told ? size : null };
  }
  // Cantos transparentes: a figura já vem recortada e dispensa a moldura
  function cutOut({ img, w, h: hh }) {
    const side = Math.max(1, Math.min(w, hh) / 16);
    const cv = filled(2, 2, (c) => [0, 1, 2, 3].forEach((i) => c.drawImage(img, (i % 2) * (w - side), (i >> 1) * (hh - side), side, side, i % 2, i >> 1, 1, 1)));
    return cv.getContext('2d').getImageData(0, 0, 2, 2).data.every((v, i) => i % 4 < 3 || v < 40);
  }
  /* Uma imagem escolhida: { file: ela aberta (openImage, em mapas-banco.js), img, name, kind: 'token' ou 'obj', cat, framed, crisp: os pixels dela
     continuam nítidos quando ela é ampliada, frames: quantos quadros ela traz lado a lado, fps: quantos passam por segundo, told: o tamanho que o nome
     do arquivo diz, n: casas do lado maior, w e h: a proporção de um quadro, com o maior em 1 } */
  async function read(file, o) {
    const q = await B.openImage(file);
    const { name, size: told } = readName(file);
    const many = told ? (q.w * told[1]) / (q.h * told[0]) : 1; // "Fogueira 1x1.png" quatro vezes mais larga que isso traz quatro quadros
    const frames = many > 1.9 && many < REEL + 0.1 && Math.abs(many - Math.round(many)) < 0.02 ? Math.round(many) : 1;
    return shaped({ file: q, img: q.img, name: o.name || name, kind: o.kind, cat: o.cat || 'Aliado', framed: !cutOut(q), crisp: q.crisp, frames, fps: 4, told, n: o.n || (told ? Math.max(...told) : o.kind === 'token' ? 1 : 2) });
  }
  function shaped(p) {
    const [w, hh] = p.told || [p.file.w / p.frames, p.file.h];
    return Object.assign(p, { w: w / Math.max(w, hh), h: hh / Math.max(w, hh) });
  }
  function pixelsText({ file: { w, h: hh } }) { // a resolução dela e, quando passa do que dá para guardar, com quantos pixels ela entra
    const k = B.FAR / Math.max(w, hh);
    return w + ' × ' + hh + ' pixels' + (k < 1 ? ', entra com ' + Math.round(w * k) + ' × ' + Math.round(hh * k) : '');
  }
  /* Em quantos quadros a imagem se divide, para uma larga o bastante. As opções são as que dão quadros de pixels inteiros em que um lado tem, no máximo,
     o dobro do outro. q: { img, w, h, frames, crisp } */
  function shotsForm(q, pick) {
    const { w, h: hh, frames } = q;
    if (!(frames > 1 || w >= hh * 1.5)) return null;
    const fair = (n) => n === 1 || n === frames || n === Math.round(w / hh) || (w % n === 0 && n * hh * 2 >= w && n * hh <= w * 2);
    const list = Array.from({ length: REEL }, (_, i) => i + 1).filter(fair);
    return group('Quadros lado a lado na imagem', tiles(list.map((n) => ({ id: n, name: String(n), thumb: () => tiny(q.img, w / n, hh, 36, q.crisp) })), frames, pick, 'mp-tiles--six'), 'Cada opção mostra como fica o primeiro quadro.');
  }
  const speeds = () => ART.own.FPS.map((n) => [n, K.ctx.plural(n, 'quadro', 'quadros') + ' por segundo']);

  /* ---------- 2. TAMANHO ---------- */
  const boxOf = (p, n) => (p.kind === 'token' ? [n, n] : [p.w, p.h].map((v) => Math.max(1, Math.round(v * n))));
  const sizeName = (p, n) => boxOf(p, n).join(' × ');
  function pieceOf(p, ref) {
    const [w, hh] = boxOf(p, p.n);
    const look = Object.assign({ img: ref, crisp: p.crisp }, p.frames > 1 && { frames: p.frames, fps: p.fps });
    if (p.kind === 'obj') return Object.assign({ k: 'obj', name: p.name, w, h: hh, rot: 0 }, look);
    return Object.assign({ k: 'token', name: p.name, cat: p.cat, size: p.n, color: B.TEAM[p.cat] }, look, !p.framed && { bare: true, rot: 0 });
  }
  // As casas que a peça ocupa, desenhadas na mesma escala em todas as opções
  function footprint([w, hh]) {
    const cells = h('span', 'mp-foot__cells');
    cells.style.setProperty('--w', w);
    cells.style.setProperty('--h', hh);
    return h('span', 'mp-foot', cells);
  }

  /* ---------- 3. GRADE ----------
     A imagem no chão, do tamanho que vai ter, com um boneco de uma casa para comparar. Arrastar o canto muda o tamanho.
     now(): a imagem à vista; resize(n): a pessoa pediu outro tamanho */
  function sizeStage(now, resize) {
    const LEFT = 2; // casas à esquerda da imagem: a do boneco e uma livre
    const cv = h('canvas', 'mp-bring__view');
    const grip = button('', 'mp-bring__grip', () => {});
    const node = h('div', 'mp-bring__stage', cv, grip);
    const floor = ART.material('a');
    const person = { k: 'token', look: K.search.lookOf(''), size: 1, color: B.TEAM.Aliado, cat: 'Aliado', x: 0.5 };
    let view = null; // { s, x, y }: pixels por casa e onde fica o canto da imagem
    let pull = null; // o canto sendo arrastado. A escala não muda até soltar
    grip.setAttribute('role', 'slider');
    grip.setAttribute('aria-label', 'Tamanho em casas');
    grip.setAttribute('aria-valuemin', 1);
    grip.setAttribute('aria-valuemax', MOST);
    function paint() {
      const p = now();
      const [w, hh] = boxOf(p, p.n);
      const [W, H] = [cv.clientWidth, cv.clientHeight];
      if (!W) return;
      const ratio = window.devicePixelRatio || 1;
      if (!pull) { const s = Math.min(W / (LEFT + w + 1), H / (hh + 1), 64); view = { s, x: (W - (LEFT + w) * s) / 2 + LEFT * s, y: (H - hh * s) / 2 }; }
      cv.width = Math.round(W * ratio);
      cv.height = Math.round(H * ratio);
      const c = cv.getContext('2d');
      const { s, x, y } = view;
      c.setTransform(s * ratio, 0, 0, s * ratio, x * ratio, y * ratio);
      const [x0, y0, x1, y1] = [Math.floor(-x / s), Math.floor(-y / s), Math.ceil((W - x) / s), Math.ceil((H - y) / s)];
      c.imageSmoothingEnabled = false;
      for (let j = y0 - (y0 & 1); j < y1; j += 2) for (let i = x0 - (x0 & 1); i < x1; i += 2) c.drawImage(floor, i, j, 2, 2);
      c.fillStyle = 'rgba(8, 14, 20, 0.45)';
      c.fillRect(x0, y0, x1 - x0, y1 - y0);
      c.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      c.lineWidth = 1 / s;
      c.beginPath();
      for (let i = x0; i <= x1; i++) { c.moveTo(i, y0); c.lineTo(i, y1); }
      for (let j = y0; j <= y1; j++) { c.moveTo(x0, j); c.lineTo(x1, j); }
      c.stroke();
      M.drawItem(c, Object.assign({}, person, { x: 0.5 - LEFT, y: hh - 0.5 }), K.getImage);
      c.imageSmoothingEnabled = true;
      M.drawItem(c, Object.assign(pieceOf(p, 'aqui'), { x: w / 2, y: hh / 2 }), () => p.img, { t: K.motion.on() ? performance.now() / 250 : undefined });
      c.strokeStyle = '#f0b85a';
      c.lineWidth = 2 / s;
      c.strokeRect(0, 0, w, hh);
      grip.style.left = x + w * s + 'px';
      grip.style.top = y + hh * s + 'px';
      grip.setAttribute('aria-valuenow', p.n);
      grip.setAttribute('aria-valuetext', sizeName(p, p.n) + ' casas');
    }
    grip.addEventListener('pointerdown', (ev) => { ev.preventDefault(); grip.focus({ preventScroll: true }); grip.setPointerCapture(ev.pointerId); pull = view; });
    grip.addEventListener('pointermove', (ev) => {
      if (!pull) return;
      const p = now();
      const r = cv.getBoundingClientRect();
      const [w, hh] = p.kind === 'token' ? [1, 1] : [p.w, p.h];
      resize(Math.round(Math.max((ev.clientX - r.left - pull.x) / pull.s / w, (ev.clientY - r.top - pull.y) / pull.s / hh)));
    });
    ['pointerup', 'pointercancel'].forEach((type) => grip.addEventListener(type, () => { pull = null; paint(); }));
    grip.addEventListener('keydown', (ev) => { const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[ev.key]; if (!step) return; ev.preventDefault(); ev.stopPropagation(); resize(now().n + step); });
    return { node, paint };
  }

  /* ---------- 4. TRAZER ---------- */
  /* o: { files: arquivos já escolhidos, ou nada para pedir; kind: 'token' ou 'obj', o que ela é de saída; kinds: o que ela pode ser, quando não são os
     dois; ok: texto do botão; home: na página da biblioteca, em que tudo fica guardado; keep: false quando quem guarda é quem chamou; title; name, n e
     cat: o nome, as casas do lado maior e o tipo de quem ela vai substituir; top(fechar): o que vai em cima das opções, e que pode fechar a janela com
     outra resposta }. Devolve as peças prontas, [{ kind, name, folder, data }], essa outra resposta ou null */
  async function bringImages(o) {
    const files = o.files ? o.files.filter((f) => /^image\//.test(f.type)) : await K.pickFiles('image/*', true);
    if (!files.length) { if (o.files) throw fail('Só dá para trazer imagens: JPG, PNG, WebP ou GIF.'); return null; }
    if (files.length > MANY) throw fail('Escolha até ' + MANY + ' imagens de uma vez.');
    const list = [];
    const bad = [];
    for (const file of files) { try { list.push(await read(file, o)); } catch (e) { bad.push(file.name); } }
    if (bad.length) K.report(fail('Não consegui abrir ' + bad.join(', ') + '. Use JPG, PNG ou WebP.'));
    if (!list.length) return null;
    let p = list[0];
    let keep = o.keep !== false;
    let clock = 0; // o relógio de uma imagem com quadros
    const says = h('output', 'mp-bring__says');
    const less = iconButton('minus', 'Diminuir', () => resize(p.n - 1));
    const more = iconButton('plus', 'Aumentar', () => resize(p.n + 1));
    const stage = sizeStage(() => p, resize);
    const strip = h('div', 'mp-bring__strip');
    const form = h('div', 'mp-form');
    let sizes = null; // os tamanhos com um toque
    function resize(n) { p.n = M.clamp(n, 1, MOST); show(); }
    function play() {
      clearTimeout(clock);
      stage.paint();
      if (p.frames > 1 && K.motion.on()) clock = setTimeout(play, 1000 / p.fps);
    }
    function show() {
      const [w, hh] = boxOf(p, p.n);
      says.replaceChildren(h('strong', '', w + ' × ' + hh + (w * hh === 1 ? ' casa' : ' casas')), h('small', '', metres(w) + ' × ' + metres(hh) + ' m'), h('small', '', pixelsText(p)));
      less.disabled = p.n <= 1;
      more.disabled = p.n >= MOST;
      Array.from(sizes.children).forEach((b, i) => b.setAttribute('aria-pressed', String(SIZES[i] === p.n)));
      play();
    }
    function build() { // a escolha mudou de imagem ou de tipo: as opções são outras
      sizes = tiles(SIZES.map((n) => ({ id: n, name: sizeName(p, n), thumb: () => footprint(boxOf(p, n)) })), p.n, resize, 'mp-tiles--six');
      strip.replaceChildren(...list.map((q) => {
        const b = button('', 'mp-bring__pick', () => { p = q; build(); });
        const img = h('img', '');
        img.src = q.file.src;
        img.alt = '';
        b.append(img);
        b.title = q.name;
        b.setAttribute('aria-label', q.name);
        b.setAttribute('aria-pressed', String(q === p));
        return b;
      }));
      refill(form, [
        o.top && o.top(close),
        !(o.kinds && o.kinds.length < 2) && segmented('Entra como', [['token', 'Token'], ['obj', 'Objeto']], p.kind, (v) => { p.kind = v; build(); }),
        group('Tamanho', sizes),
        shotsForm({ img: p.img, w: p.file.w, h: p.file.h, frames: p.frames, crisp: p.crisp }, (n) => { shaped(Object.assign(p, { frames: n, told: null })); build(); }),
        p.frames > 1 && field('Velocidade', select(speeds(), p.fps, (v) => { p.fps = Number(v); show(); })),
        p.kind === 'token' && segmented('Moldura', [[true, 'Redonda'], [false, 'Sem moldura']], p.framed, (v) => { p.framed = v; show(); }),
        p.kind === 'token' && segmented('Tipo', B.CATEGORIES.map((c) => [c, c]), p.cat, (v) => { p.cat = v; show(); }),
        field('Nome', textInput(p.name, (v) => { p.name = v || p.name; }, { max: 60 })),
        (p.crisp || Math.max(p.file.w, p.file.h) <= 512) && segmented('Ao ampliar a imagem', [[true, 'Pixels nítidos'], [false, 'Suave']], p.crisp, (v) => { p.crisp = v; show(); }),
        list.length > 1 && ghost('Usar estas opções em todas', () => {
          const { kind, n, framed, cat, crisp, frames, fps } = p;
          list.forEach((q) => shaped(Object.assign(q, { kind, n, framed, cat, crisp, frames, fps }, frames > 1 && { told: null })));
          K.ctx.toast('As ' + list.length + ' imagens ficaram iguais: ' + (kind === 'token' ? 'token' : 'objeto') + ' de ' + n + (n === 1 ? ' casa.' : ' casas no lado maior.'));
        }),
        !o.home && o.keep !== false && check('Guardar na biblioteca, para usar em outros mapas', keep, (v) => { keep = v; })
      ].filter(Boolean));
      show();
    }
    async function send() {
      K.ctx.toast(list.length > 1 ? 'Enviando ' + list.length + ' imagens...' : 'Enviando a imagem...');
      const made = [];
      for (const q of list) {
        const { ref, w, h: hh } = await K.bank.keepImage(Object.assign({}, q.file, { crisp: q.crisp || q.file.crisp })); // pixel art, para o site ou para a pessoa, não perde nada
        if (w < q.file.w) K.ctx.toast(q.name + ' passava do que dá para guardar e entrou com ' + w + ' × ' + hh + ' pixels.');
        made.push({ kind: q.kind, name: q.name, folder: FOLDER, data: pieceOf(q, ref) });
      }
      if (keep) await Promise.all(made.map(async (a) => K.bank.saveAsset(await K.withThumb(a))));
      return made;
    }
    let close = null;
    return new Promise((resolve) => {
      const body = h('div', 'mp-bring', h('div', 'mp-bring__left', list.length > 1 && strip, stage.node, h('div', 'mp-bring__size', less, says, more)), form);
      const again = () => stage.paint();
      const made = K.modal(o.title || (list.length > 1 ? 'Trazer ' + list.length + ' imagens' : 'Trazer imagem'), [body], (done) => {
        const go = primary(o.ok, async () => { go.disabled = true; try { done(await send()); } finally { go.disabled = false; } });
        return [ghost('Cancelar', () => done(null)), go];
      }, (got) => { clearTimeout(clock); window.removeEventListener('resize', again); list.forEach((q) => q.file.close()); resolve(got); });
      close = made.close;
      made.dlg.classList.add('mp-dialog--wide');
      window.addEventListener('resize', again);
      build();
    });
  }

  // Uma imagem do aparelho para uma peça ou um token que já existe, sem outra janela: o que muda na aparência dele, ou nada
  async function pickLook(kind) {
    const [file] = await K.pickFiles('image/*');
    if (!file) return null;
    K.ctx.toast('Enviando a imagem...');
    const p = await read(file, { kind });
    try {
      const { img, crisp, bare, frames, fps } = pieceOf(p, (await K.bank.keepImage(p.file)).ref);
      return { img, crisp, bare, frames, fps };
    } finally { p.file.close(); }
  }

  /* ---------- 5. O QUE DÁ PARA BAIXAR ----------
     Uma figura: { w e h: a medida dela em casas, que pode ser quebrada, cells: as casas da peça, para o nome do arquivo, frames: quantos quadros ela tem,
     draw(s, n): o quadro n num canvas, com s pixels por casa, own: ela na resolução em que foi feita, se há uma: { w, h, per: pixels por casa, cells: as
     casas, quando não são as mesmas, draw(n), photo: veio do aparelho } } */
  const mostSide = () => (window.matchMedia('(min-width: 1024px)').matches ? 8192 : 4096); // o lado maior de uma imagem que o aparelho aguenta montar
  const whole = (v) => Math.max(1, Math.ceil(v - 0.05));
  const even = (v) => Math.abs(v - Math.round(v)) < 1e-6;
  function filled(w, hh, paint) { // um canvas pronto
    const cv = ART.canvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(hh)));
    paint(cv.getContext('2d'), cv);
    return cv;
  }
  function tiny(img, w, hh, side, crisp) { // uma miniatura do canto de uma imagem, de w por hh pixels, com side pixels da tela no lado maior
    const k = (side * 2) / Math.max(w, hh);
    const cv = filled(w * k, hh * k, (c, to) => { c.imageSmoothingEnabled = !crisp || k < 1; c.imageSmoothingQuality = 'high'; c.drawImage(img, 0, 0, w, hh, 0, 0, to.width, to.height); });
    cv.style.width = cv.width / 2 + 'px';
    return cv;
  }
  // Um desenho do Editor de sprites. zoom: quantas vezes ele é ampliado no mapa
  function lookOfDrawing(drawing, zoom) {
    const [w, hh] = [drawing.w, drawing.h].map((v) => (v * zoom) / ART.SIDE);
    const shot = (n) => ART.own.imageOf(drawing, n);
    const cells = [drawing.w, drawing.h].map((v) => whole(((v - (drawing.over || 0) * 2) * zoom) / ART.SIDE));
    return {
      w, h: hh, cells, frames: drawing.frames.length, own: { w: drawing.w, h: drawing.h, per: ART.SIDE / zoom, draw: shot },
      draw: (s, n) => filled(w * s, hh * s, (c, cv) => { c.translate(cv.width / 2, cv.height / 2); M.drawImageAt(c, shot(n), cv.width, cv.height, true); })
    };
  }
  /* A medida, em casas, da imagem de um conjunto que pega cells. O que passa delas entra, como uma antena, a copa de uma árvore ou o canto de uma imagem
     virada, com a mesma folga do outro lado, para a peça continuar no meio. A sombra, que é mais clara, não conta. unit: o lado de um pixel do desenho */
  function extentOf(set, cells, frames, paint, unit) {
    const room = 1 + Math.ceil(Math.max(...set.items.map((it) => { const b = M.boundsOf(it); return (Math.hypot(b.w, b.h) - Math.min(b.w, b.h)) / 2; })));
    const [W, H] = cells.map((v) => v + room * 2);
    const s = M.clamp(Math.floor(2048 / Math.max(W, H)), 4, ART.SIDE);
    const spill = [0, 0]; // quanto passa para os lados, e para cima ou para baixo
    for (let n = 0; n < frames; n++) {
      const cv = paint(s, n, W * s, H * s);
      const { data } = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height);
      for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) {
        if (data[(y * cv.width + x) * 4 + 3] <= 120) continue;
        spill[0] = Math.max(spill[0], room * s - x, x + 1 - (room + cells[0]) * s);
        spill[1] = Math.max(spill[1], room * s - y, y + 1 - (room + cells[1]) * s);
      }
    }
    return cells.map((v, i) => v + Math.ceil(spill[i] / s / unit - 0.05) * unit * 2);
  }
  const zoomOf = (it) => { const figure = it.k === 'token' && M.figureOf(it); return figure ? (it.size || 1) / Math.max(figure.w, figure.h) : it.scale || 1; };
  // As peças como estão no mapa. alone: os tokens saem sem o anel e sem a moldura
  function lookOfPieces(items, alone) {
    const set = M.structureFrom(items);
    const one = set.items.length === 1 ? set.items[0] : null;
    const reel = one && M.motionOf(one, 0);
    const frames = (reel && reel.n) || 1; // as do Acervo ficam paradas
    const paint = (s, n, w, hh) => filled(w, hh, (c, cv) => { // num canvas de w por hh pixels, com s por casa
      c.setTransform(s, 0, 0, s, cv.width / 2, cv.height / 2);
      set.items.forEach((it) => { c.imageSmoothingEnabled = !M.isSprite(it); M.drawItem(c, it, K.getImage, { gm: true, alone, t: frames > 1 ? n * reel.every : undefined }); });
    });
    const sprites = set.items.filter(M.isSprite);
    const zooms = Array.from(new Set(sprites.map(zoomOf).concat(!alone && set.items.some((it) => it.k === 'token') ? 1 : []))); // o anel não acompanha o token
    const straight = sprites.every((it) => (it.rot || 0) % 90 === 0);
    const cells = [set.w, set.h].map(whole);
    let [w, hh] = extentOf(set, cells, frames, paint, (zooms.length === 1 ? zooms[0] : 1) / ART.SIDE);
    if (one && one.k === 'token') w = hh = Math.max(w, hh); // num quadrado, como as mesas virtuais esperam de um token
    // Numa medida quebrada, cada pixel do desenho sairia de um tamanho. Ele é feito maior e encolhe pela metade, até a medida pedida
    function draw(s, n) {
      const [W, H] = [w, hh].map((v) => Math.round(v * s));
      let up = 1;
      if (zooms.length && !(straight && zooms.every((z) => even((s * z) / ART.SIDE)))) while ((s * up * Math.min(...zooms)) / ART.SIDE < 8 && up * 2 * Math.max(W, H) <= mostSide()) up *= 2;
      let cv = paint(s * up, n, W * up, H * up);
      for (; up > 1; up /= 2) { const from = cv; cv = filled(from.width / 2, from.height / 2, (c, to) => c.drawImage(from, 0, 0, to.width, to.height)); }
      return cv;
    }
    let own = null;
    const photo = one && one.img && !M.isSprite(one) && (one.k !== 'token' || alone) && K.getImage(one.img);
    const real = ART.SIDE / zooms[0]; // pixels por casa em que cada pixel do desenho é um só
    if (photo) {
      const wide = Math.floor(photo.width / frames);
      const its = (one.k === 'token' ? [one.size || 1, one.size || 1] : [one.w, one.h]).map(whole); // sem contar que ela está virada no mapa
      own = { w: wide, h: photo.height, per: wide / its[0], cells: its, photo: true, draw: (n) => filled(wide, photo.height, (c, cv) => c.drawImage(M.shotOf(one, photo, n), 0, 0, cv.width, cv.height)) };
    } else if (zooms.length === 1 && straight && sprites.length === set.items.length && [w, hh].every((v) => even(v * real))) own = { w: Math.round(w * real), h: Math.round(hh * real), per: real, draw: (n) => paint(real, n, w * real, hh * real) };
    return { w, h: hh, cells, frames, draw, own };
  }

  /* ---------- 6. BAIXAR ---------- */
  function saveFile(blob, name) {
    const a = h('a', '');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a); // sem isso, alguns navegadores ignoram o nome do arquivo
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  const STEPS = [32, 64, 128, 256, 512]; // pixels por casa com um toque só
  const GROWN = [30, 15, 21, 28, 36, 44]; // lado do desenho em cada opção, em pixels da tela. A primeira é a original
  const FEW = 8; // o menor número de pixels por casa
  const LAST = 'vortex.maps.pixels'; // a medida do último desenho baixado neste aparelho
  function lastUsed() { try { const v = localStorage.getItem(LAST); return v === null ? 128 : Number(v) || 0; } catch (e) { return 128; } }
  /* A janela em que a pessoa escolhe com quantos pixels a imagem sai. o: { title, name, looks: [[nome, figura]], uma para cada jeito de ela sair, at: o
     quadro que está na tela, still: como chamar a escolha de um quadro só } */
  function takeImage(o) {
    const most = mostSide();
    const v = { q: o.looks[0][1], s: 0, all: true }; // s: pixels por casa, ou 0 para a resolução em que ela foi feita; all: com todos os quadros
    const count = () => (v.all ? v.q.frames : 1);
    const sizeAt = (s) => (s ? [v.q.w * s, v.q.h * s] : [v.q.own.w, v.q.own.h]).map((n) => Math.max(1, Math.round(n)));
    const limit = () => Math.floor(most / Math.max(v.q.w * count(), v.q.h));
    const view = h('div', 'mp-spbring');
    const says = h('output', 'mp-bring__says');
    const form = h('div', 'mp-form');
    let [options, steps, other] = [[], null, null];
    function sheet(s) { // a imagem pronta
      const shot = (n) => (s ? v.q.draw(s, n) : v.q.own.draw(n));
      if (count() < 2) return shot(v.q.frames > 1 ? o.at || 0 : 0);
      const [w, hh] = sizeAt(s);
      return filled(w * v.q.frames, hh, (c) => { for (let n = 0; n < v.q.frames; n++) c.drawImage(shot(n), n * w, 0); });
    }
    function fileName() { // com o tamanho em casas. Quando a imagem não fecha em casas inteiras, vai o da peça
      const size = [v.q.w, v.q.h];
      return o.name + ' ' + ((!v.s && v.q.own.cells) || (size.every(even) ? size.map(Math.round) : v.q.cells)).join('x') + '.png';
    }
    function show() {
      const [w, hh] = sizeAt(v.s);
      const near = Math.max(FEW, Math.floor(640 / Math.max(v.q.w * count(), v.q.h))); // para ver, não precisa de mais do que isso
      const cv = sheet(v.s ? Math.min(v.s, near) : Math.max(w * count(), hh) > 640 ? near : 0);
      const seen = Math.max(cv.width, cv.height) > 640 ? filled(cv.width / 2, cv.height / 2, (c, to) => c.drawImage(cv, 0, 0, to.width, to.height)) : filled(cv.width, cv.height, (c) => c.drawImage(cv, 0, 0));
      seen.className = 'mp-spbring__img' + (Math.max(seen.width, seen.height) > 256 ? ' is-soft' : '');
      seen.style.setProperty('--ratio', seen.width / seen.height);
      view.replaceChildren(seen);
      says.replaceChildren(h('strong', '', w * count() + ' × ' + hh + ' pixels'), h('small', '', fileName()));
      Array.from(steps.children).forEach((b, i) => { b.setAttribute('aria-pressed', String(options[i] === v.s)); b.disabled = options[i] > limit(); });
    }
    const perCell = () => v.s || Math.round(v.q.own.per);
    function pick(s) { v.s = s; other.value = perCell(); show(); }
    function build() { // a figura ou os quadros mudaram
      options = (v.q.own ? [0] : []).concat(STEPS);
      if (!v.s && !v.q.own) v.s = 256;
      v.s = Math.min(v.s, limit());
      const small = v.q.draw(Math.min(64, limit()), 0);
      steps = tiles(options.map((s) => ({ id: s, name: s ? String(s) : 'Original', thumb: () => tiny(small, small.width, small.height, GROWN[s ? STEPS.indexOf(s) + 1 : 0]) })), v.s, pick, 'mp-tiles--six');
      other = numberInput(perCell(), FEW, limit(), 1, pick);
      other.addEventListener('input', () => { const n = Number(other.value); if (n % 1 === 0 && n >= FEW && n <= limit()) { v.s = n; show(); } });
      refill(form, [
        group('Pixels por casa', steps),
        field('Outra medida', other, 'Em pixels por casa, até ' + limit() + '. Quase toda mesa virtual usa de 70 a 150.'),
        o.looks.length > 1 && segmented('Token', o.looks.map(([name], i) => [i, name]), o.looks.findIndex(([, q]) => q === v.q), (i) => { v.q = o.looks[i][1]; build(); }),
        v.q.frames > 1 && segmented('Quadros', [[true, 'Os ' + v.q.frames + ' lado a lado'], [false, o.still || 'Só o primeiro']], v.all, (on) => { v.all = on; build(); })
      ].filter(Boolean));
      show();
    }
    v.s = v.q.own && v.q.own.photo ? 0 : lastUsed();
    const { dlg, close } = K.modal(o.title, [h('div', 'mp-bring', h('div', 'mp-bring__left', view, says), form)], () => [ghost('Cancelar', () => close()), primary('Baixar', async () => {
      let blob = null;
      try { blob = await new Promise((resolve) => sheet(v.s).toBlob(resolve, 'image/png')); } catch (e) { console.warn(e); }
      if (!blob) throw fail('A imagem ficou grande demais para este aparelho. Escolha uma medida menor.');
      saveFile(blob, fileName());
      if (!(v.q.own && v.q.own.photo)) try { localStorage.setItem(LAST, v.s); } catch (e) { /* sem espaço: vale a de sempre */ }
      close();
    })]);
    dlg.classList.add('mp-dialog--wide');
    build();
  }
  // Uma peça, ou várias, como estão no mapa e de fundo transparente
  async function takePieces(list, name) {
    const items = list.map(M.worn);
    if (!items.every((it) => !it.img || K.getImage(it.img))) K.ctx.toast('Abrindo a imagem...');
    if (!await K.arrived(items)) throw fail('A imagem não chegou. Veja a internet e tente de novo.');
    const framed = items.some((it) => it.k === 'token' && (it.img || M.figureOf(it)));
    takeImage({ title: 'Baixar imagem', name, looks: framed ? [['Só a figura', lookOfPieces(items, true)], ['Com a moldura', lookOfPieces(items, false)]] : [['', lookOfPieces(items, false)]] });
  }
  // O que está na biblioteca: uma peça, um token, um conjunto, um piso ou uma parede
  const takeAsset = (a) => (a.data.art && a.kind !== 'obj' && a.kind !== 'token' ? takeImage({ title: 'Baixar imagem', name: a.name, looks: [['', lookOfDrawing(ART.own.read(a.data.art.px), 1)]] })
    : takePieces(a.data.items || [Object.assign({ x: 0, y: 0 }, a.data)], a.name));

  Object.assign(K, { SIZES, footprint, speeds, shotsForm, bringImages, pickLook, mostSide, lookOfDrawing, takeImage, takePieces, takeAsset, saveFile });
})();
