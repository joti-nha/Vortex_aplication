/* =====================================================================
   VORTEX | mapas-imagens.js
   Imagens que entram e saem do mapa. Trazer: a imagem do aparelho aparece numa grade, ao lado de um
   boneco de uma casa, e a pessoa escolhe se ela é token ou objeto e de que tamanho. Baixar: a peça do
   mapa vira um PNG com o tamanho no nome ("Goblin 2x2.png"), e quem trouxer esse arquivo já acha o
   mesmo tamanho. Só é baixado quando alguém abre a aba Mapas (quem pede é o mapas.js).
   Índice: 1 Arquivos · 2 Tamanho · 3 Grade · 4 Janela · 5 Baixar
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const B = window.VORTEX_MAPAS_BANCO;
  const ART = window.VORTEX_MAPAS_ARTE;
  const K = window.VORTEX_MAPAS.kit;
  const { h, fail, button, iconButton, ghost, primary, group, field, textInput, segmented, tiles, check, refill, metres } = K;

  const PIXELS = 900; // lado maior da imagem guardada
  const MOST = 20; // lado maior de uma peça, em casas
  const MANY = 24; // imagens de uma vez
  const FOLDER = 'Imagens'; // pasta da biblioteca em que elas ficam
  const SIZES = [1, 2, 3, 4, 5, 6]; // tamanhos com um toque só, em casas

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
  const load = (src) => new Promise((resolve, reject) => { const img = new Image(); img.onload = () => resolve(img); img.onerror = () => reject(fail('Não consegui abrir essa imagem.')); img.src = src; });
  // Cantos transparentes: a figura já vem recortada e dispensa a moldura
  function cutOut(img) {
    const cv = h('canvas', '');
    cv.width = cv.height = 16;
    const c = cv.getContext('2d');
    c.drawImage(img, 0, 0, 16, 16);
    return [[0, 0], [15, 0], [0, 15], [15, 15]].every(([x, y]) => c.getImageData(x, y, 1, 1).data[3] < 40);
  }
  async function read(file, kind) {
    const data = await B.shrinkImage(file, PIXELS, true);
    const img = await load(data);
    const { name, size } = readName(file);
    const [w, hh] = size || [img.width, img.height];
    return { data, img, name, kind, cat: 'Aliado', framed: !cutOut(img), n: size ? Math.max(w, hh) : kind === 'token' ? 1 : 2, w: w / Math.max(w, hh), h: hh / Math.max(w, hh) };
  }

  /* ---------- 2. TAMANHO ----------
     Uma imagem escolhida: { data, img, name, kind: 'token' ou 'obj', cat, framed, n: casas do lado maior, w e h: a proporção, com o maior em 1 } */
  const boxOf = (p, n) => (p.kind === 'token' ? [n, n] : [p.w, p.h].map((v) => Math.max(1, Math.round(v * n))));
  const sizeName = (p, n) => boxOf(p, n).join(' × ');
  function pieceOf(p, ref) {
    const [w, hh] = boxOf(p, p.n);
    if (p.kind === 'obj') return { k: 'obj', name: p.name, img: ref, w, h: hh, rot: 0 };
    return Object.assign({ k: 'token', name: p.name, cat: p.cat, size: p.n, color: B.TEAM[p.cat], img: ref }, !p.framed && { bare: true, rot: 0 });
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
      M.drawItem(c, Object.assign(pieceOf(p, 'aqui'), { x: w / 2, y: hh / 2 }), () => p.img);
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

  /* ---------- 4. JANELA ---------- */
  /* o: { files: arquivos já escolhidos, ou nada para pedir; kind: 'token' ou 'obj', o que ela é de saída; ok: texto do botão;
     home: na página da biblioteca, em que tudo fica guardado }. Devolve as peças prontas, [{ kind, name, data }], ou null */
  async function bringImages(o) {
    const files = o.files ? o.files.filter((f) => /^image\//.test(f.type)) : await K.pickFiles('image/*', true);
    if (!files.length) { if (o.files) throw fail('Só dá para trazer imagens: JPG, PNG, WebP ou GIF.'); return null; }
    if (files.length > MANY) throw fail('Escolha até ' + MANY + ' imagens de uma vez.');
    const list = [];
    const bad = [];
    for (const file of files) { try { list.push(await read(file, o.kind)); } catch (e) { bad.push(file.name); } }
    if (bad.length) K.report(fail('Não consegui abrir ' + bad.join(', ') + '. Use JPG, PNG ou WebP.'));
    if (!list.length) return null;
    let p = list[0];
    let keep = true;
    const says = h('output', 'mp-bring__says');
    const less = iconButton('minus', 'Diminuir', () => resize(p.n - 1));
    const more = iconButton('plus', 'Aumentar', () => resize(p.n + 1));
    const stage = sizeStage(() => p, resize);
    const strip = h('div', 'mp-bring__strip');
    const form = h('div', 'mp-form');
    let sizes = null; // os tamanhos com um toque
    function resize(n) { p.n = M.clamp(n, 1, MOST); show(); }
    function show() {
      const [w, hh] = boxOf(p, p.n);
      says.replaceChildren(h('strong', '', w + ' × ' + hh + (w * hh === 1 ? ' casa' : ' casas')), h('small', '', metres(w) + ' × ' + metres(hh) + ' m'));
      less.disabled = p.n <= 1;
      more.disabled = p.n >= MOST;
      Array.from(sizes.children).forEach((b, i) => b.setAttribute('aria-pressed', String(SIZES[i] === p.n)));
      stage.paint();
    }
    function build() { // a escolha mudou de imagem ou de tipo: as opções são outras
      sizes = tiles(SIZES.map((n) => ({ id: n, name: sizeName(p, n), thumb: () => footprint(boxOf(p, n)) })), p.n, resize, 'mp-tiles--six');
      strip.replaceChildren(...list.map((q) => {
        const b = button('', 'mp-bring__pick', () => { p = q; build(); });
        const img = h('img', '');
        img.src = q.data;
        img.alt = '';
        b.append(img);
        b.title = q.name;
        b.setAttribute('aria-label', q.name);
        b.setAttribute('aria-pressed', String(q === p));
        return b;
      }));
      refill(form, [
        segmented('Entra como', [['token', 'Token'], ['obj', 'Objeto']], p.kind, (v) => { p.kind = v; build(); }),
        group('Tamanho', sizes),
        p.kind === 'token' && segmented('Moldura', [[true, 'Redonda'], [false, 'Sem moldura']], p.framed, (v) => { p.framed = v; show(); }),
        p.kind === 'token' && segmented('Tipo', B.CATEGORIES.map((c) => [c, c]), p.cat, (v) => { p.cat = v; show(); }),
        field('Nome', textInput(p.name, (v) => { p.name = v || p.name; }, { max: 60 })),
        list.length > 1 && ghost('Usar estas opções em todas', () => { const { kind, n, framed, cat } = p; list.forEach((q) => Object.assign(q, { kind, n, framed, cat })); K.ctx.toast('As ' + list.length + ' imagens ficaram iguais: ' + (kind === 'token' ? 'token' : 'objeto') + ' de ' + n + (n === 1 ? ' casa.' : ' casas no lado maior.')); }),
        !o.home && check('Guardar na biblioteca, para usar em outros mapas', keep, (v) => { keep = v; })
      ].filter(Boolean));
      show();
    }
    async function send() {
      K.ctx.toast(list.length > 1 ? 'Enviando ' + list.length + ' imagens...' : 'Enviando a imagem...');
      const made = [];
      for (const q of list) made.push({ kind: q.kind, name: q.name, data: pieceOf(q, await K.bank.addImage(q.data)) });
      if (keep) await Promise.all(made.map((a) => K.bank.saveAsset(Object.assign({ folder: FOLDER }, a))));
      return made;
    }
    return new Promise((resolve) => {
      const body = h('div', 'mp-bring', h('div', 'mp-bring__left', list.length > 1 && strip, stage.node, h('div', 'mp-bring__size', less, says, more)), form);
      const again = () => stage.paint();
      const { dlg } = K.modal(list.length > 1 ? 'Trazer ' + list.length + ' imagens' : 'Trazer imagem', [body], (done) => {
        const go = primary(o.ok, async () => { go.disabled = true; try { done(await send()); } finally { go.disabled = false; } });
        return [ghost('Cancelar', () => done(null)), go];
      }, (made) => { window.removeEventListener('resize', again); resolve(made); });
      dlg.classList.add('mp-dialog--wide');
      window.addEventListener('resize', again);
      build();
    });
  }

  /* ---------- 5. BAIXAR ---------- */
  function saveFile(blob, name) {
    const a = h('a', '');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a); // sem isso, alguns navegadores ignoram o nome do arquivo
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  // Uma peça, ou várias como estão no mapa, num PNG de fundo transparente
  async function savePieces(items, name) {
    const refs = items.map((it) => it.img).filter(Boolean);
    for (let i = 0; i < 40 && !refs.every(K.getImage); i++) await new Promise((next) => setTimeout(next, 100)); // imagem que ainda está chegando
    const set = M.structureFrom(items);
    const [w, hh] = [set.w, set.h].map((v) => Math.max(1, Math.ceil(v - 0.05)));
    const s = M.clamp(Math.floor(4096 / Math.max(w, hh) / ART.SIDE), 1, 8) * ART.SIDE; // pixels por casa
    const cv = h('canvas', '');
    cv.width = w * s;
    cv.height = hh * s;
    const c = cv.getContext('2d');
    c.setTransform(s, 0, 0, s, cv.width / 2, cv.height / 2);
    set.items.forEach((it) => { c.imageSmoothingEnabled = !(it.a || it.look); M.drawItem(c, it, K.getImage, { gm: true }); });
    saveFile(await new Promise((resolve) => cv.toBlob(resolve, 'image/png')), name + ' ' + w + 'x' + hh + '.png');
  }

  Object.assign(K, { SIZES, footprint, bringImages, savePieces, saveFile });
})();
