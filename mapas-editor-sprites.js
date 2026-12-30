/* =====================================================================
   VORTEX | mapas-editor-sprites.js
   O Editor de sprites: a tela de desenho da aba Mapas, para fazer piso, parede, objeto, token ou imagem de item sem sair do
   site. Ela cobre a página ou o mapa aberto, que continua embaixo como estava. O que é um desenho e como ele vira peça está em
   mapas-sprites.js; aqui ficam as ferramentas, as janelas (molde, tamanho e PNG), a prévia e os dados de jogo.
   Só é baixado quando alguém abre a aba Mapas (quem pede é o mapas.js).
   Índice: 1 Ferramentas · 2 Contas · 3 Começos e rascunhos · 4 Janelas · 5 Prévia no lugar · 6 Dados de jogo · 7 Guardar · 8 A tela
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const B = window.VORTEX_MAPAS_BANCO;
  const A = window.VORTEX_MAPAS_ALTURA;
  const ART = window.VORTEX_MAPAS_ARTE;
  const OWN = ART.own;
  const K = window.VORTEX_MAPAS.kit;
  const { ctx, h, icon, button, iconButton, primary, ghost, textInput, slider, colorInput, select, check, row, refill, segmented, group, tiles, modal, run, report, fail, metres, soon } = K;
  const { clamp } = M;
  const { SIDE } = ART;
  const { MOST, OVER, SHELF } = OWN;

  /* ---------- 1. FERRAMENTAS ----------
     key: a tecla dela; tip: usa a ponta de 1 a 4 pixels; shape: vai de um pixel a outro; verb: o que o botão da mira diz */
  const TOOLS = [
    { id: 'pen', name: 'Lápis', icon: 'pen', key: 'b', tip: true, verb: 'Pintar' },
    { id: 'clear', name: 'Borracha', icon: 'clear', key: 'e', tip: true, verb: 'Apagar' },
    { id: 'fill', name: 'Balde', icon: 'fill', key: 'g', verb: 'Encher' },
    { id: 'line', name: 'Linha', icon: 'line', key: 'l', tip: true, shape: true },
    { id: 'rect', name: 'Retângulo', icon: 'rect', key: 'r', shape: true },
    { id: 'oval', name: 'Círculo', icon: 'circle', key: 'c', shape: true },
    { id: 'pick', name: 'Conta-gotas', icon: 'pick', key: 'i', verb: 'Pegar a cor' },
    { id: 'select', name: 'Selecionar', icon: 'marquee', key: 's', shape: true },
    { id: 'move', name: 'Mover', icon: 'pan', key: 'v', verb: 'Segurar' },
    { id: 'mirror', name: 'Espelho', icon: 'flip', key: 'm', tip: true, verb: 'Pintar' },
    { id: 'light', name: 'Clarear', icon: 'sun', key: 'k', tip: true, verb: 'Clarear' },
    { id: 'dark', name: 'Escurecer', icon: 'moon', key: 'j', tip: true, verb: 'Escurecer' }
  ];
  const toolOf = (id) => TOOLS.find((t) => t.id === id);
  const MIRRORS = { x: 'Lado a lado', y: 'Cima e baixo', xy: 'Os dois' };
  const KINDS = { floor: 'Piso', wall: 'Parede', obj: 'Objeto', token: 'Token', item: 'Item' };
  const NEW = { floor: 'Novo piso', wall: 'Nova parede', obj: 'Novo objeto', token: 'Novo token', item: 'Novo item' };
  const repeats = (kind) => kind === 'floor' || kind === 'wall';
  const flat = (kind) => repeats(kind) || kind === 'item'; // quem não passa da casa
  const STEPS = 100; // quanto dá para desfazer
  // O que a pessoa escolheu continua valendo no próximo desenho
  const opt = { tool: 'pen', ink: OWN.inkOf('5fe3ff'), other: OWN.inkOf('12161d'), tip: 1, solid: false, joined: true, mirror: '', every: true, ghost: false, tab: 'draw', aim: true };
  let clip = null; // o pedaço copiado, { w, h, px }, que também vale de um desenho para outro

  /* ---------- 2. CONTAS ----------
     Um quadro é um Uint32Array de w por h, uma cor por pixel (0 é vazio). Nada aqui muda o quadro que recebe: devolve outro, ou uma lista
     de pixels [x, y]. */
  const same = (a, b) => a.length === b.length && a.every((q, i) => q === b[i]);
  const remade = (w, h2, from) => Uint32Array.from({ length: w * h2 }, (_, i) => from(i % w, Math.floor(i / w)));
  const flipped = (px, w, h2, down) => remade(w, h2, (x, y) => px[down ? (h2 - 1 - y) * w + x : y * w + w - 1 - x]);
  const turned = (px, w, h2) => remade(h2, w, (x, y) => px[(h2 - 1 - x) * w + y]); // um quarto de volta para a direita: a largura vira altura
  const wrap = (v, n) => ((v % n) + n) % n;
  // Tudo empurrado. round: o que sai de um lado entra do outro, como num piso
  const shifted = (px, w, h2, dx, dy, round) => remade(w, h2, (x, y) => { const [a, b] = round ? [wrap(x - dx, w), wrap(y - dy, h2)] : [x - dx, y - dy]; return a >= 0 && b >= 0 && a < w && b < h2 ? px[b * w + a] : 0; });
  const cutFrom = (px, w, box) => remade(box.w, box.h, (x, y) => px[(box.y + y) * w + box.x + x]);
  const without = (px, w, box) => px.map((q, i) => { const [x, y] = [i % w, Math.floor(i / w)]; return x >= box.x && y >= box.y && x < box.x + box.w && y < box.y + box.h ? 0 : q; });
  function withPiece(px, w, h2, piece, x0, y0) { // o vazio do pedaço deixa ver o que está embaixo
    const out = px.slice();
    piece.px.forEach((q, i) => { const [x, y] = [x0 + (i % piece.w), y0 + Math.floor(i / piece.w)]; if (q && x >= 0 && y >= 0 && x < w && y < h2) out[y * w + x] = q; });
    return out;
  }
  function paintedBox(frames, w) { // a caixa em volta do que está pintado em qualquer quadro
    let [x0, y0, x1, y1] = [Infinity, Infinity, -1, -1];
    frames.forEach((px) => px.forEach((q, i) => { if (!q) return; const [x, y] = [i % w, Math.floor(i / w)]; [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)]; }));
    return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }

  function lineOf(a, b) {
    const n = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
    return Array.from({ length: n + 1 }, (_, i) => [a.x + Math.round(((b.x - a.x) * i) / (n || 1)), a.y + Math.round(((b.y - a.y) * i) / (n || 1))]);
  }
  const boxOf = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x) + 1, h: Math.abs(a.y - b.y) + 1 });
  function shapeOf(tool, a, b, solid) { // linha, retângulo ou círculo de a até b
    if (tool === 'line') return lineOf(a, b);
    const { x: x0, y: y0, w, h: h2 } = boxOf(a, b);
    const [rx, ry] = [w / 2, h2 / 2];
    const corner = (x, y) => w > 2 && h2 > 2 && (x === 0 || x === w - 1) && (y === 0 || y === h2 - 1);
    const has = (x, y) => x >= 0 && y >= 0 && x < w && y < h2 && (tool === 'rect' || Math.min(w, h2) < 3 || (!corner(x, y) && ((x + 0.5 - rx) / rx) ** 2 + ((y + 0.5 - ry) / ry) ** 2 <= 1));
    const out = [];
    for (let y = 0; y < h2; y++) for (let x = 0; x < w; x++) if (has(x, y) && (solid || !(has(x - 1, y) && has(x + 1, y) && has(x, y - 1) && has(x, y + 1)))) out.push([x0 + x, y0 + y]);
    return out;
  }
  function evened(tool, a, b) { // com Shift: a linha fica reta ou na diagonal, e o retângulo e o círculo, com os lados iguais
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const n = Math.max(Math.abs(dx), Math.abs(dy));
    const sharp = !toolOf(tool).shape || tool === 'line';
    const [p, q] = [dx, dy].map((v) => (sharp && Math.abs(v) * 2 < n ? 0 : (v < 0 ? -1 : 1) * n));
    return { x: a.x + p, y: a.y + q };
  }
  const tipAt = (x, y, n) => { const back = (n - 1) >> 1; return Array.from({ length: n * n }, (_, i) => [x - back + (i % n), y - back + Math.floor(i / n)]); };
  const twins = (way, w, h2, x, y) => [[x, y]].concat(way.includes('x') ? [[w - 1 - x, y]] : [], way.includes('y') ? [[x, h2 - 1 - y]] : [], way === 'xy' ? [[w - 1 - x, h2 - 1 - y]] : []);
  function regionOf(px, w, h2, x, y, joined) { // os pixels da mesma cor: os que se encostam, ou todos
    const from = px[y * w + x];
    const out = [];
    if (!joined) { px.forEach((q, i) => { if (q === from) out.push([i % w, Math.floor(i / w)]); }); return out; }
    const seen = new Uint8Array(w * h2);
    const next = [[x, y]];
    seen[y * w + x] = 1;
    while (next.length) {
      const [a, b] = next.pop();
      out.push([a, b]);
      [[a - 1, b], [a + 1, b], [a, b - 1], [a, b + 1]].forEach(([c, d]) => { if (c < 0 || d < 0 || c >= w || d >= h2 || seen[d * w + c] || px[d * w + c] !== from) return; seen[d * w + c] = 1; next.push([c, d]); });
    }
    return out;
  }
  /* O desenho noutra tela. from e to: { w, h, over: a sobra de cada lado, já contada em w e h }. grow: cresce junto; round: o que é de piso e de parede se repete */
  function resized(frames, from, to, grow, round) {
    const [dx, dy] = [(to.w - from.w) / 2, (to.h - from.h) / 2].map(Math.floor);
    const kx = (from.w - from.over * 2) / (to.w - to.over * 2);
    const ky = (from.h - from.over * 2) / (to.h - to.over * 2);
    const at = (x, y) => (grow ? [Math.floor((x + 0.5 - to.over) * kx) + from.over, Math.floor((y + 0.5 - to.over) * ky) + from.over] : round ? [x % from.w, y % from.h] : [x - dx, y - dy]);
    return frames.map((px) => remade(to.w, to.h, (x, y) => { const [a, b] = at(x, y); return a >= 0 && b >= 0 && a < from.w && b < from.h ? px[b * from.w + a] : 0; }));
  }
  const cssOf = (q) => '#' + OWN.hexOf(q);
  const clearOf = (q) => q >>> 24; // de 0, vazio, a 255, cheio
  const shaded = (q, f) => { const next = OWN.inkOf(ART.tom('#' + OWN.hexOf(q).slice(0, 6), f).slice(1)); return ((next & 0xffffff) | (clearOf(q) << 24)) >>> 0; };
  function vividOf(frames) { // a cor mais viva do desenho: a da luz que ele dá
    let [best, most] = ['#ffc27a', 0];
    OWN.colorsIn(frames).forEach((n, q) => {
      const part = [0, 8, 16].map((bit) => ((q >>> bit) & 255) / 255);
      const [hi, lo] = [Math.max(...part), Math.min(...part)];
      const score = (hi - lo) * hi * Math.sqrt(n);
      if (score > most) [best, most] = ['#' + OWN.hexOf(q).slice(0, 6), score];
    });
    return best;
  }

  /* ---------- 3. COMEÇOS E RASCUNHOS ----------
     De onde um desenho parte, que é também a forma do rascunho: { kind, name, mold: o nome do molde, px: o desenho em texto, over, fps, scale: quantas vezes
     maior que o desenho no mapa, size e cat (de um token), from: de onde veio o que não nasceu aqui, data: { tipo: dados de jogo } }.
     O rascunho leva ainda id e at, e asset quando muda algo que já está na biblioteca. */
  const PLAIN = { // os dados de jogo de quem começa do zero
    obj: { up: 2, cover: 2, block: true, high: 1, step: true }, token: { up: 2 }, floor: {}, item: {},
    wall: { pad: 3, up: 4, stops: { move: 1, sight: 1, light: 1, shot: 1 } }
  };
  const blankStart = (kind, w, h2) => ({ kind, name: NEW[kind], mold: '', px: OWN.write(OWN.blank(w, h2)), over: 0, fps: 4, scale: 1, size: 1, cat: 'Aliado', from: [], data: {} });
  const moldName = ({ like }) => { const def = [ART.PIECES, ART.DOORS, ART.FIGURES, ART.FLOORS, ART.WALLS].map((all) => all[like]).find(Boolean); return def ? def.name : ''; }; // a peça do acervo de que o desenho partiu
  // got: o que moldOf devolve. more: o que muda por cima
  const startWith = (kind, got, more) => Object.assign(blankStart(kind, SIDE, SIDE), {
    name: got.art.name, mold: moldName(got.art), px: OWN.write(got.drawing), over: got.art.over || 0, fps: got.art.fps || 4, scale: got.scale, from: got.art.from || [], data: { [kind]: got.art }
  }, more);
  const startOfMaterial = (ch) => startWith(ART.isWall(ch) ? 'wall' : 'floor', OWN.moldOfMaterial(ch), { mold: (ART.FLOORS[ch] || ART.WALLS[ch]).name });
  const nameOf = (it) => (it.art && it.art.name) || it.name; // o nome do desenho, que não é o de cada peça feita com ele
  function startOfItem(it) {
    const got = OWN.moldOf(it);
    const name = nameOf(it) || got.art.name;
    return it.k === 'token' ? startWith('token', got, { name, scale: 1, size: it.size || 1, cat: it.cat || 'Aliado' }) : startWith('obj', got, { name });
  }
  const startOfAsset = (a) => { const { data } = a; const k = a.kind; return Object.assign(k === 'floor' || k === 'wall' ? startWith(k, { drawing: OWN.read(data.art.px), art: OWN.clean(k, data.art), scale: 1 }) : startOfItem(data), { name: a.name }); };

  const DRAFTS = 6;
  const shelfKey = () => 'vortex.maps.sprites/' + ctx.profile().code;
  function draftsNow() { try { return JSON.parse(localStorage.getItem(shelfKey())) || []; } catch (e) { return []; } } // ilegível: como se não houvesse
  function saveDrafts(list) { try { localStorage.setItem(shelfKey(), JSON.stringify(list.slice(0, DRAFTS))); return true; } catch (e) { return false; } } // sem espaço: o desenho só vale enquanto a tela está aberta
  const keepDraft = (d) => saveDrafts([d].concat(draftsNow().filter((x) => x.id !== d.id)));
  const dropDraft = (id) => saveDrafts(draftsNow().filter((x) => x.id !== id));

  /* ---------- 4. JANELAS ---------- */
  function pictureOf(drawing, cls) { // o primeiro quadro, num canvas só dele
    const cv = h('canvas', cls || '');
    cv.width = drawing.w;
    cv.height = drawing.h;
    cv.getContext('2d').drawImage(OWN.imageOf(drawing), 0, 0);
    return cv;
  }
  const sideName = (w, h2) => w + ' × ' + h2;
  const cellsText = (w, h2) => { const text = (v) => String(Math.round(v * 100) / 100).replace('.', ','); return w === 1 && h2 === 1 ? '1 casa' : text(w) + ' × ' + text(h2) + ' casas'; };

  // O molde: um rascunho, uma tela em branco ou uma peça do acervo, da biblioteca ou de um pack. Devolve um começo, { file: uma imagem do aparelho } ou nada
  function pickMold(o) {
    const F = K.search;
    return new Promise((resolve) => {
      let close = null;
      const { kind } = o;
      const drafts = draftsNow().filter((d) => d.id !== o.not);
      const resume = h('ul', 'mp-grid', ...drafts.map((d) => {
        const b = button('', 'mp-asset', () => close(d));
        b.append(h('span', 'mp-thumb', pictureOf(OWN.read(d.px), 'mp-spthumb')), h('span', '', d.name));
        const li = h('li', 'mp-cell', b, iconButton('close', 'Apagar o rascunho ' + d.name, () => { dropDraft(d.id); li.remove(); if (!resume.children.length) resume.parentNode.hidden = true; }));
        return li;
      }));
      const start = (w, h2) => () => close(blankStart(kind, w * SIDE, h2 * SIDE));
      const blank = h('div', 'mp-tiles mp-tiles--six', ...[[1, 1], [2, 1], [1, 2], [2, 2], [4, 4]].map(([w, h2]) => { const b = button(K.footprint([w, h2]), 'mp-tile', start(w, h2)); b.append(h('span', '', sideName(w * SIDE, h2 * SIDE))); return b; }));
      const more = button(h('span', 'mp-foot', icon('more')), 'mp-tile', async () => { const got = await pickSize({ kind, w: SIDE, h: SIDE, over: 0, empty: true }); if (got) close(Object.assign(blankStart(kind, got.w, got.h), { over: got.over })); });
      more.append(h('span', '', 'Outro'));
      blank.append(more);
      const usable = (x) => (x.asset ? Boolean(x.asset.data && x.asset.data.art) : true);
      const mine = (x) => (x.src === 'Oficial' ? 1 : 0);
      const box = F.panel({
        compact: true, hint: 'Buscar uma peça', empty: 'Nada aqui ainda.', types: ['objeto', 'token', 'piso', 'parede', 'luz', 'porta'], enter: true,
        sources: [{ when: 'now', get: F.acervo }, { when: 'now', get: async () => (await F.library()).filter(usable) }],
        order: (list) => list.slice().sort((a, b) => mine(a) - mine(b)),
        act(x) { K.bank.use(x.id); close(x.mat ? startOfMaterial(x.mat) : Object.assign(startOfItem(x.asset ? Object.assign({}, x.asset.data, { name: x.asset.name }) : x.item()), { mold: x.name })); },
        draw(x, act) {
          const b = button('', 'mp-asset', () => act(x));
          b.append(F.thumbOf(x), h('span', '', x.name));
          return h('li', 'mp-cell', b, F.starOf(x));
        }
      });
      const made = modal(o.title || 'Trocar molde', [
        h('section', 'mp-molds', h('h3', 'mp-sub', 'Continuar'), resume),
        h('section', 'mp-molds', h('h3', 'mp-sub', 'Começar em branco'), blank),
        h('section', 'mp-molds', h('h3', 'mp-sub', 'Partir de uma peça pronta'), box.node)
      ], (done) => [ghost('Importar PNG', async () => { const [file] = await K.pickFiles('image/*'); if (file) done({ file }); }), ghost('Fechar', () => done(null))], resolve);
      close = made.close;
      resume.parentNode.hidden = !drafts.length;
      made.dlg.classList.add('mp-dialog--pick');
    });
  }

  /* O tamanho da tela de desenho, de 16 a 64 pixels por lado. now: { kind, w, h, over, empty: se ainda não há nada desenhado }. Devolve
     { w, h, over, grow }, ou nada */
  const SIDES = [1, 2, 3, 4].map((n) => n * SIDE);
  function pickSize(now) {
    return new Promise((resolve) => {
      const v = { w: now.w - now.over * 2, h: now.h - now.over * 2, over: now.over, grow: false };
      const free = now.kind === 'obj' || now.kind === 'token'; // piso, parede e item não passam da casa
      const over = check('Sobra de meia casa em volta', v.over > 0, (on) => { v.over = on ? OVER : 0; });
      const says = h('output', 'mp-bring__says');
      const grid = tiles(SIDES.flatMap((h2) => SIDES.map((w) => ({ id: w + ',' + h2, name: sideName(w, h2), thumb: () => K.footprint([w / SIDE, h2 / SIDE]) }))), v.w + ',' + v.h, (id) => { [v.w, v.h] = id.split(',').map(Number); show(); }, 'mp-tiles--four');
      const field = over.querySelector('input');
      function show() {
        const room = Math.max(v.w, v.h) + OVER * 2 <= MOST.side;
        field.disabled = !room;
        if (!room) { v.over = 0; field.checked = false; }
        says.replaceChildren(h('strong', '', cellsText(v.w / SIDE, v.h / SIDE)), h('small', '', metres(v.w / SIDE) + ' × ' + metres(v.h / SIDE) + ' m no mapa'));
      }
      show();
      modal('Tamanho da tela', [h('div', 'mp-form', h('p', 'block__hint', 'Cada casa do mapa tem 16 × 16 pixels.'), grid, says,
        !now.empty && segmented('O que já está desenhado', [[false, 'Fica do mesmo tamanho'], [true, 'Cresce junto']], v.grow, (on) => { v.grow = on; }),
        free && h('div', 'field', over, h('p', 'field__hint', 'Para uma cauda, uma antena ou uma copa que passa da casa. A peça continua ocupando o mesmo espaço.')))],
      (done) => [ghost('Cancelar', () => done(null)), primary('Usar este tamanho', () => done({ w: v.w + v.over * 2, h: v.h + v.over * 2, over: v.over, grow: v.grow }))], resolve);
    });
  }

  /* Uma imagem do aparelho entra como ela é, e vai direto para o mapa ou para a biblioteca, ou é refeita em pixels, para a pessoa desenhar em cima.
     now: { kind, w, h, over, as: { kind, kinds, name, n, cat, ok }, o que bringImages precisa, ou nada quando ela só pode ser refeita }.
     Devolve { piece } ou { drawing }, ou nada */
  const ENTERS = [['whole', 'Como está', 'Na resolução dela, direto para o jogo'], ['pixels', 'Refeita em pixels', 'Até 64 × 64, para desenhar em cima']];
  async function bringFile(file, now) {
    let way = now.as && !flat(now.kind) ? 'whole' : 'pixels';
    for (;;) { // trocar de jeito troca de janela
      const top = now.as && ((close) => choices('Como a imagem entra', ENTERS, way, (v) => { if (v !== way) close({ way: v }); }));
      const got = way === 'whole' ? await K.bringImages(Object.assign({ title: 'Importar PNG', files: [file], keep: false, top }, now.as)) : await redrawnFile(file, now, top);
      if (!got) return null;
      if (!got.way) return way === 'whole' ? { piece: got[0] } : { drawing: got };
      way = got.way;
    }
  }
  // A imagem vira desenho: { w, h, frames, name }. top(fechar): o que vai em cima das opções, e que pode fechar a janela com outra resposta
  const SIZED = /[\s_([-]+(\d)\s?[x×]\s?(\d)[)\]]?$/i; // "Barril 2x1.png" já diz o tamanho em casas
  async function redrawnFile(file, now, top) {
    const { img, close: shut } = await B.openImage(file);
    const src = OWN.pixelsIn(img);
    shut();
    const plain = file.name.replace(/\.[^.]+$/, '');
    const told = plain.match(SIZED);
    const cells = told && told.slice(1).map(Number).every((n) => n >= 1 && n <= 4) ? told.slice(1).map(Number) : null;
    const small = src.h <= MOST.side && src.w <= MOST.side * MOST.frames; // já é pixel art: não precisa encolher
    const whole = (n) => clamp(Math.ceil(n / SIDE), 1, 4) * SIDE;
    const v = { frames: 1, w: now.w - now.over * 2, h: now.h - now.over * 2, list: OWN.VORTEX };
    if (cells) [v.w, v.h] = cells.map((n) => n * SIDE); else if (small && src.w <= MOST.side) [v.w, v.h] = [whole(src.w), whole(src.h)];
    if (small && cells) v.frames = clamp(Math.round(src.w / v.w), 1, MOST.frames);
    if (small && OWN.colorsIn([src.px]).size <= MOST.colors) v.list = null;
    let made = null;
    const view = h('div', 'mp-spbring');
    const count = h('p', 'field__hint');
    function show() {
      made = OWN.drawingFrom(src, v);
      const sheet = OWN.sheetOf(made);
      sheet.className = 'mp-spbring__img';
      sheet.style.setProperty('--ratio', sheet.width / sheet.height);
      view.replaceChildren(sheet);
      count.textContent = src.w + ' × ' + src.h + ' pixels viraram ' + sideName(made.w, made.h) + ', com ' + ctx.plural(OWN.colorsIn(made.frames).size, 'cor', 'cores') + '.';
    }
    show();
    let close = null;
    const got = await new Promise((resolve) => {
      const box = modal('Importar PNG', [h('div', 'mp-bring', h('div', 'mp-bring__left', view, count), h('div', 'mp-form', top && top((v2) => close(v2)),
        group('Tamanho', tiles(SIDES.flatMap((h2) => SIDES.map((w) => ({ id: w + ',' + h2, name: sideName(w, h2), thumb: () => K.footprint([w / SIDE, h2 / SIDE]) }))), v.w + ',' + v.h, (id) => { [v.w, v.h] = id.split(',').map(Number); show(); }, 'mp-tiles--four')),
        segmented('Cores', [[true, 'Paleta do Vortex'], [false, 'As da imagem']], Boolean(v.list), (on) => { v.list = on ? OWN.VORTEX : null; show(); }),
        segmented('Quadros lado a lado na imagem', [1, 2, 3, 4].map((n) => [n, String(n)]), v.frames, (n) => { v.frames = n; show(); }))
      )], (done) => [ghost('Cancelar', () => done(null)), primary('Usar esta imagem', () => done({}))], resolve);
      close = box.close;
      box.dlg.classList.add('mp-dialog--wide');
    });
    const name = (told ? plain.slice(0, told.index) : plain).replace(/_+/g, ' ').trim().slice(0, 60);
    return got && !got.way ? Object.assign({ name }, made) : got;
  }

  /* ---------- 5. PRÉVIA NO LUGAR ----------
     O desenho num canto de sala, com uma caixa ao lado para comparar o tamanho: na luz e no escuro. now() diz o que mostrar:
     { kind, art, scale, size }. show() desenha de novo, soon() faz isso no meio de um traço sem pesar, e stop() para de vez. */
  const LAMP = { k: 'light', r: 3.4, color: '#9fc4ff', power: 0.4 }; // quem não dá luz ainda precisa ser visto
  function createPreview(now) {
    const cards = [['Na luz', 0], ['No escuro', 0.86]].map(([name, dark]) => {
      const canvas = h('canvas', 'mp-spcard__view');
      const label = h('span', '', name);
      canvas.setAttribute('role', 'img');
      return { name, dark, canvas, label, node: h('div', 'mp-spcard', canvas, label), paint: null };
    });
    let timer = 0;
    let late = 0;
    let made = null; // o que já está montado: { of: o que now() disse, scenes }
    function sceneOf(q, w, hh, dark) { // w e hh: o cartão, em pixels da tela
      const def = q.kind === 'floor' || q.kind === 'wall' ? null : OWN.defOf(q.kind === 'token' ? 'token' : 'obj', q.art);
      const per = def ? null : (() => { const d = OWN.read(q.art.px); return [d.w, d.h].map((n) => Math.max(1, Math.round(n / SIDE))); })();
      const [pw, ph] = def ? (q.kind === 'token' ? [q.size, q.size] : [def.w * q.scale, def.h * q.scale]) : [0, 0];
      const need = def ? [Math.max(4.6, pw + 3.4), Math.max(3, ph + 1.5)] : q.kind === 'floor' ? [per[0] * 3 + 1, per[1] * 3 + 1] : [7, 5];
      const side = [96, 64, 48, 32, 24, 16, 12, 8].find((n) => need[0] * n <= w && need[1] * n <= hh) || 8; // pixels da tela por casa
      const [cols, rows] = [Math.ceil(w / side), Math.ceil(hh / side)];
      const [seenW, seenH] = [w / side, hh / side];
      const own = def ? '' : OWN.draftOf(q.art);
      const mid = def ? null : { x: Math.round((seenW - (q.kind === 'floor' ? per[0] * 3 : 3)) / 2), y: Math.round((seenH - (q.kind === 'floor' ? per[1] * 3 : 2)) / 2) };
      const cell = (x, y) => {
        if (q.kind === 'floor') return x >= mid.x && y >= mid.y && x < mid.x + per[0] * 3 && y < mid.y + per[1] * 3 ? own : 'a';
        if (q.kind === 'wall') return !x || !y || (x >= mid.x + 1 && x < mid.x + 4 && y >= mid.y + 1 && y < mid.y + 3) ? own : 'a';
        return !x || !y ? 'A' : 'a';
      };
      const scene = K.newScene('', Array.from({ length: rows }, (_, y) => Array.from({ length: cols }, (_, x) => cell(x, y)).join('')));
      const put = (it, x, y) => scene.items.push(Object.assign({ f: 'f1', l: 'cena', z: scene.items.length }, it, { id: 'p' + scene.items.length, x, y }));
      if (def) {
        const spot = (from, room, n) => Math.floor(from + (room - from - n) / 2 + 0.25) + n / 2; // no meio do que sobra, certo com as casas
        const [x, y] = [spot(2, seenW, pw), spot(1, seenH, ph)];
        put(M.pieceItem('caixa', false), 1.5, 1.5);
        put(q.kind === 'token' ? { k: 'token', art: q.art, name: '', size: q.size, color: B.TEAM.Aliado, cat: 'Aliado', rot: 0 } : Object.assign({ k: 'obj', art: q.art, w: pw, h: ph, rot: 0 }, q.scale !== 1 && { scale: q.scale }), x, y);
        if (dark && !def.light) put(LAMP, x, y);
      } else if (dark && !(q.kind === 'floor' && q.art.glow)) put(Object.assign({}, LAMP, { r: Math.max(LAMP.r, seenH * 0.7) }), seenW / 2, seenH / 2);
      scene.dark = dark;
      return { scene, side };
    }
    function show() {
      clearTimeout(timer);
      const q = now();
      const ratio = window.devicePixelRatio || 1;
      const t = K.motion.on() ? performance.now() / 250 : undefined;
      if (!made || made.of !== q) made = { of: q, scenes: new Map() };
      const waits = cards.map((card) => {
        const { canvas } = card;
        const [w, hh] = [Math.round(canvas.clientWidth * ratio), Math.round(canvas.clientHeight * ratio)];
        if (!w || !hh) return 0;
        if (canvas.width !== w || canvas.height !== hh) { canvas.width = w; canvas.height = hh; made.scenes.delete(card); }
        const c = canvas.getContext('2d');
        if (q.kind === 'item' && card.dark) { slot(c, w, hh, q.art, ratio); return 0; }
        if (!made.scenes.has(card)) made.scenes.set(card, sceneOf(q, w, hh, card.dark));
        const { scene, side } = made.scenes.get(card);
        card.paint = card.paint || M.createPainter(K.getImage, soon);
        return card.paint(c, scene, { view: { x: 0, y: 0, s: side / ratio }, ratio, floorId: 'f1', plain: true, noGrid: true, gm: false, t });
      }).filter(Boolean);
      cards[0].label.textContent = q.kind === 'item' ? 'No chão' : cards[0].name;
      cards[1].label.textContent = q.kind === 'item' ? 'No inventário' : cards[1].name;
      if (waits.length && t !== undefined) timer = setTimeout(show, Math.max(40, Math.min(...waits) * 250));
    }
    function slot(c, w, hh, art, ratio) { // um item no inventário: a figura na casinha dele
      const drawing = OWN.read(art.px);
      const room = Math.min(w, hh) - 24 * ratio;
      c.setTransform(1, 0, 0, 1, 0, 0); // o pintor do mapa deixa a escala dele
      c.globalAlpha = 1;
      const k = Math.max(1, Math.floor((room - 12 * ratio) / Math.max(drawing.w, drawing.h)));
      c.clearRect(0, 0, w, hh);
      c.fillStyle = 'rgba(120, 150, 175, 0.16)';
      c.strokeStyle = 'rgba(150, 180, 205, 0.55)';
      c.lineWidth = ratio;
      c.beginPath();
      c.rect(Math.round((w - room) / 2), Math.round((hh - room) / 2), room, room);
      c.fill();
      c.stroke();
      c.imageSmoothingEnabled = false;
      c.drawImage(OWN.imageOf(drawing), Math.round((w - drawing.w * k) / 2), Math.round((hh - drawing.h * k) / 2), drawing.w * k, drawing.h * k);
    }
    const soon = () => { if (!late) late = setTimeout(() => { late = 0; show(); }, 90); };
    return { node: group('Prévia no lugar', h('div', 'mp-spcards', ...cards.map((x) => x.node))), show, soon, stop() { clearTimeout(timer); clearTimeout(late); late = 1; } };
  }

  /* ---------- 6. DADOS DE JOGO ----------
     data: os do tipo escolhido, como em mapas-sprites.js; set(mudança) guarda e mostra; o resto do que o painel precisa vem em q */
  const COVERS = ['Nenhuma', 'Parcial', 'Meia', 'Completa'];
  const HEIGHTS = [[0, 0, 'Rente ao chão'], [1, 0.5, 'Baixa'], [2, 1, 'Média'], [4, 2, 'Alta']]; // sombra, metros e nome
  const toggles = (...kids) => h('div', 'mp-two', ...kids);
  const lampOf = (q) => ({ r: 2, c: vividOf(q.frames()), p: 0.8 });
  const SEEN = HEIGHTS[HEIGHTS.length - 1]; // para barrar a visão, precisa passar dos olhos
  const tallWith = (on, data) => (on && (data.high || 0) < A.EYE ? { tall: true, up: SEEN[0], high: SEEN[1] } : { tall: on });
  // Botões com um nome e um detalhe embaixo: list [[valor, nome, detalhe]]
  const choices = (label, list, value, fn, hint) => group(label, h('div', 'mp-ways', ...list.map(([v, name, more]) => { const b = button(h('span', '', name), 'mp-way', () => fn(v)); if (more) b.append(h('small', '', more)); b.setAttribute('aria-pressed', String(v === value)); return b; })), hint);
  // O que mais se muda, para o painel Desenho
  const QUICK = {
    obj: (d, set, q) => [check(d.cover === 1 ? 'Cobertura parcial' : d.cover === 3 ? 'Cobertura completa' : 'Meia cobertura', Boolean(d.cover), (on) => set({ cover: on ? 2 : 0 })), check(d.light ? 'Emite luz, ' + metres(d.light.r) + ' m' : 'Emite luz', Boolean(d.light), (on) => set({ light: on ? lampOf(q) : 0 })),
      check('Barra a visão', Boolean(d.tall), (on) => set(tallWith(on, d))), check('Guarda itens', Boolean(d.holds), (on) => set({ holds: on }))],
    floor: (d, set) => [check('Terreno difícil', Boolean(d.hard), (on) => set({ hard: on })), check('Brilha no escuro', Boolean(d.glow), (on) => set({ glow: on }))],
    wall: (d, set) => [check('Barra a visão', Boolean((d.stops || {}).sight), (on) => set({ stops: Object.assign({}, d.stops, { sight: on ? 1 : 0 }) })), check('Barra a luz', Boolean((d.stops || {}).light), (on) => set({ stops: Object.assign({}, d.stops, { light: on ? 1 : 0 }) }))],
    token: () => [], item: () => []
  };
  const FORMS = {
    obj(d, set, q) {
      const { light } = d;
      const [w, h2] = q.cells();
      return [
        segmented('Cobertura', COVERS.map((name, i) => [i, name]), d.cover || 0, (cover) => set({ cover })),
        choices('Altura', HEIGHTS.map(([up, high, name]) => [high, name, high ? metres(high, 1) + ' m' : '']), d.high || 0, (high) => { const [up] = HEIGHTS.find((x) => x[1] === high); set(Object.assign({ up, high }, high < A.EYE && { tall: false })); }),
        toggles(check('Barra o passo', Boolean(d.block), (on) => set({ block: on })), check('Barra a visão', Boolean(d.tall), (on) => set(tallWith(on, d))), check('Dá para subir', Boolean(d.step), (on) => set({ step: on })), check('Guarda itens', Boolean(d.holds), (on) => set({ holds: on }))),
        check('Emite luz', Boolean(light), (on) => set({ light: on ? lampOf(q) : 0 })),
        light && row(group('Cor da luz', colorInput(light.c, (c) => set({ light: Object.assign({}, light, { c }) }))),
          group('Alcance, ' + metres(light.r) + ' m', slider(light.r, 1, 12, 0.5, (r) => q.peek({ light: Object.assign({}, light, { r }) }), (r) => set({ light: Object.assign({}, light, { r }) }))),
          group('Força', slider(light.p, 0.2, 1, 0.05, (p) => q.peek({ light: Object.assign({}, light, { p }) }), (p) => set({ light: Object.assign({}, light, { p }) })))),
        toggles(check('Solta calor', Boolean(d.warm), (on) => set({ warm: on })), check('Usa eletricidade', Boolean(d.power), (on) => set({ power: on }))),
        segmented('Tamanho no mapa', [[0.5, 'Metade'], [1, 'Normal'], [2, 'Dobro'], [3, 'Triplo']], q.scale(), q.setScale),
        h('p', 'field__hint', 'Ocupa ' + cellsText(w, h2) + ' (' + metres(w) + ' × ' + metres(h2) + ' m).')
      ];
    },
    token: (d, set, q) => [
      group('Tamanho', tiles(K.SIZES.map((n) => ({ id: n, name: sideName(n, n), thumb: () => K.footprint([n, n]) })), q.size(), q.setSize, 'mp-tiles--six')),
      segmented('Tipo', B.CATEGORIES.map((c) => [c, c]), q.cat(), q.setCat),
      h('p', 'field__hint', 'Atributos, barras e condições ficam no próprio token, na biblioteca ou no mapa.')
    ],
    floor: (d, set) => [
      choices('Borda', [['', 'Reta', 'Piso feito'], ['land', 'De terreno', 'Grama, areia'], ['bank', 'De líquido', 'Água, lava']], d.edge || '', (edge) => set({ edge }), 'Muda como ele encontra o piso vizinho.'),
      toggles(check('Terreno difícil', Boolean(d.hard), (on) => set({ hard: on })), check('Brilha no escuro', Boolean(d.glow), (on) => set({ glow: on }))),
      K.field('Perigo', select([['', 'Nenhum']].concat(Array.from(new Set(OWN.HARMS)).map((name) => [name, name])), d.harm || '', (harm) => set({ harm }))),
      !d.edge && h('p', 'field__hint', 'Com a borda reta e um quadro só, o pixel vazio deixa ver o andar de baixo, como uma grade.')
    ],
    wall(d, set) {
      const stops = d.stops || {};
      const put = (key) => (on) => set({ stops: Object.assign({}, stops, { [key]: on ? 1 : 0 }) });
      return [
        toggles(check('Barra o passo', Boolean(stops.move), put('move')), check('Barra a visão', Boolean(stops.sight), put('sight')), check('Barra a luz', Boolean(stops.light), put('light'))),
        segmented('Tiro', [[1, 'Barra'], ['cover', 'Meia cobertura'], ['thin', 'Parcial'], [0, 'Passa']], stops.shot || 0, (shot) => set({ stops: Object.assign({}, stops, { shot }) })),
        choices('Altura', [[0, 'Até o teto', ''], [1, 'Mureta', '1 m'], [2, 'Muro', '2 m']], d.high || 0, (high) => set({ high, up: high ? 2 : 4 })),
        choices('Espessura', [[0, 'Casa inteira', ''], [2, 'Grossa', ''], [3, 'Comum', ''], [5, 'Fina', '']], d.pad || 0, (pad) => set({ pad })),
        segmented('Contorno', [[false, 'Reto'], [true, 'De rocha']], Boolean(d.rough), (rough) => set({ rough }))
      ];
    },
    item: () => [h('p', 'block__hint', 'Aqui você faz a figura. Preço, peso, dano e o resto ficam no próprio item, na Oficina.')]
  };

  /* ---------- 7. GUARDAR ----------
     feito é o desenho pronto: { kind, name, art, data: o que vai para a biblioteca ou para o mapa, asset: a id de quem ele muda na biblioteca }. Uma imagem que
     entrou como está vem sem art e com folder, a pasta dela */
  const teamOf = (cat) => B.TEAM[cat] || B.TEAM.Aliado;
  function made(kind, name, art, more) {
    const def = OWN.defOf(kind === 'item' ? 'obj' : kind, art);
    const data = repeats(kind) ? { k: kind, art }
      : kind === 'token' ? { k: 'token', art, name, cat: more.cat, size: more.size, color: teamOf(more.cat), bars: [{ name: 'Vida', now: 10, max: 10 }] }
        : Object.assign({ k: 'obj', art, name, w: def.w * more.scale, h: def.h * more.scale, rot: 0 }, more.scale !== 1 && { scale: more.scale });
    return { kind, name, art, data, asset: more.asset };
  }
  // O desenho novo, ou a imagem, por cima de uma peça que já existe: muda a aparência e o tamanho e deixa o resto (barras, anotações, inventário) como estava
  const LOOK = ['art', 'a', 'look', 'dye', 'img', 'bare', 'crisp', 'frames', 'fps', 'emoji', 'tint', 'seed', 'scale'];
  function redrawn(old, data) {
    const next = Object.assign({}, old, { name: data.name }, data.k === 'token' ? { size: data.size, cat: data.cat, color: old.cat === data.cat ? old.color : data.color } : { w: data.w, h: data.h });
    LOOK.forEach((key) => { if (data[key] === undefined) delete next[key]; else next[key] = data[key]; });
    return next;
  }
  // other: guarda como outro, e o de antes fica como está. pack: um pack da pessoa, quando é nele que o desenho mora
  async function intoLibrary(it, { other, pack } = {}) {
    const home = pack ? pack.id : undefined;
    const old = it.asset && !other && (await K.bank.assets(home)).find((a) => a.id === it.asset);
    const data = repeats(it.kind) ? it.data : Object.assign(old && old.kind === it.kind ? redrawn(old.data, it.data) : Object.assign({}, it.data), { name: it.name });
    const folder = it.folder || SHELF;
    it.asset = await K.bank.saveAsset(await K.withThumb(Object.assign({ folder }, old, { kind: it.kind, name: it.name, thumb: '', data })), home);
    ctx.toast(it.name + (old ? ' mudou ' : ' está ') + (pack ? 'no pack ' + pack.name : old ? 'na sua biblioteca' : 'na sua biblioteca, na pasta ' + folder) + '.');
  }
  // A figura de um item da Oficina: um quadrado de side pixels, com o desenho no meio, ampliado sem borrar
  function figureOf(art, side) {
    const drawing = OWN.read(art.px);
    const cv = ART.canvas(side, side);
    const c = cv.getContext('2d');
    const k = Math.max(1, Math.floor(side / Math.max(drawing.w, drawing.h)));
    c.imageSmoothingEnabled = false;
    c.drawImage(OWN.imageOf(drawing), Math.round((side - drawing.w * k) / 2), Math.round((side - drawing.h * k) / 2), drawing.w * k, drawing.h * k);
    return cv.toDataURL('image/png');
  }
  // Vai para um item da pessoa que já existe ou começa um novo na Oficina. Devolve false se ela desistiu, ou o que fazer depois de fechar a tela
  function intoItem(it) {
    const F = K.search;
    const figure = { image: figureOf(it.art, 256), thumb: figureOf(it.art, 64) };
    return new Promise((resolve) => {
      const box = F.panel({
        compact: true, hint: 'Buscar nos seus itens', empty: 'Você ainda não criou nenhum item na Oficina.', types: ['item'], enter: true,
        sources: [{ when: 'now', get: async () => (await F.bankItems()).filter((x) => x.src === 'Meus') }],
        act: async (x) => { await ctx.itemFigure(x.entry.id, figure); ctx.toast(x.name + ' está com a figura nova.'); close(true); },
        draw(x, act) {
          const b = button('', 'mp-asset', () => act(x));
          b.append(F.thumbOf(x), h('span', '', x.name));
          return h('li', 'mp-cell', b);
        }
      });
      const { dlg, close } = modal('Pôr a figura num item', [
        h('section', 'mp-molds', h('h3', 'mp-sub', 'Num item novo'), row(primary('Criar um item com esta figura', () => close(() => ctx.itemStart(Object.assign({ name: it.name }, figure)))))),
        h('section', 'mp-molds', h('h3', 'mp-sub', 'Num item seu'), h('p', 'block__hint', 'A figura dele muda para todos que o usam.'), box.node)
      ], (done) => [ghost('Cancelar', () => done(false))], (v) => resolve(v || false));
      dlg.classList.add('mp-dialog--pick');
    });
  }

  /* ---------- 8. A TELA ----------
     openSprites(o) abre a tela por cima da página ou do mapa, uma de cada vez. De onde o desenho parte: draft (um rascunho), asset (da biblioteca), item
     (uma peça ou um token), mat (a letra de um piso ou de uma parede) ou, sem nada disso, uma tela em branco do tipo kind. ask: já abre perguntando o
     molde. kinds: os tipos que valem, quando não são todos. ok: o nome do botão de guardar. whole: o do botão de uma imagem que entra como está, quando não é
     o mesmo. checks: [{ id, text, on }], escolhas ao lado do botão de guardar. pack: o pack da pessoa em que o asset está, quando não é na biblioteca.
     save(feito, escolhas): quem guarda, quando não é nenhum dos dois; se devolver false, a tela continua aberta. done(feito, escolhas): avisado depois
     de fechar. */
  const wide = window.matchMedia('(min-width: 1024px)');
  const touch = window.matchMedia('(pointer: coarse)');
  const ZOOMS = [2, 3, 4, 6, 8, 10, 12, 16, 20, 24, 32, 40, 48, 64]; // pixels da tela para cada pixel do desenho
  const CLEARS = [[255, 'Cheia'], [192, '75%'], [128, '50%'], [64, '25%']];
  const OWN_INKS = 24; // cores da pessoa que aparecem no painel
  const withClear = (q, clear) => ((q & 0xffffff) | (clear << 24)) >>> 0;
  let open = null;

  function openSprites(o) {
    if (open) open.close();
    opt.tab = 'draw'; // a ferramenta e a cor continuam as da última vez
    const cameFrom = document.activeElement;
    const kinds = o.kinds || Object.keys(KINDS);
    const picks = Object.fromEntries((o.checks || []).map((x) => [x.id, x.on]));
    const offs = []; // o que desligar ao fechar
    const on = (node, types, fn, how) => [].concat(types).forEach((type) => { node.addEventListener(type, fn, how); offs.push(() => node.removeEventListener(type, fn, how)); });

    let now = null; // o que não entra no desfazer: { id, name, mold, asset }
    let doc = null; // { kind, w, h, over, frames, at: o quadro na tela, fps, scale, size, cat, from, data }. Nada muda dentro dele: cada passo é outro
    const past = [];
    const next = [];
    let sel = null; // o pedaço escolhido: { x, y, w, h, lift: ele já separado do que está embaixo }
    let stroke = null; // o que está sendo feito, antes de soltar
    let peeked = null; // dados de jogo que ainda estão sendo arrastados
    let version = 0; // sobe a cada mudança do que aparece
    let touched = false; // há algo que ainda não foi guardado
    let keeping = 0; // o relógio do rascunho
    let playing = 0; // o relógio do Ver animado
    let showing = 0; // e o quadro em que ele está
    let before = 'pen'; // a ferramenta de antes do conta-gotas
    let warned = false; // já avisou das 32 cores
    let palette = []; // as cores da pessoa, em rrggbb
    let gone = false;

    /* ----- O desenho ----- */
    const frame = () => doc.frames[doc.at];
    const dataNow = () => doc.data[doc.kind] || PLAIN[doc.kind];
    const round = () => repeats(doc.kind); // um piso continua do outro lado
    const cells = () => [doc.w, doc.h].map((n) => ((n - doc.over * 2) / SIDE) * (doc.kind === 'obj' ? doc.scale : 1));
    const zoom = () => (doc.kind === 'token' ? doc.size / Math.max(...cells()) : doc.kind === 'obj' ? doc.scale : 1); // quantas vezes ele aparece ampliado no mapa
    const sideText = () => sideName(doc.w - doc.over * 2, doc.h - doc.over * 2);
    function ofKind(d, kind) { // o mesmo desenho para outro uso. Quem não passa da casa perde a sobra
      const size = flat(kind) && d.over ? { w: d.w - d.over * 2, h: d.h - d.over * 2, over: 0 } : null;
      return Object.assign({}, d, { kind }, size, size && { frames: resized(d.frames, d, size) });
    }
    function artNow(frames, more) {
      const item = doc.kind === 'item';
      const { fps, over, from } = doc;
      const px = OWN.write({ w: doc.w, h: doc.h, frames: item ? [frames[doc.at]] : frames });
      return OWN.clean(item ? 'obj' : doc.kind, Object.assign({}, dataNow(), more, { px, name: now.name, fps, over, from }));
    }
    const draftNow = () => { const { kind, over, fps, scale, size, cat, from, data } = doc; return { id: now.id, at: Date.now(), asset: now.asset, name: now.name, mold: now.mold, px: OWN.write(doc), kind, over, fps, scale, size, cat, from, data }; };
    function keepNow() { // em Continuar, para ninguém perder um desenho
      clearTimeout(keeping);
      return !touched || keepDraft(draftNow());
    }
    function load(start) {
      keepNow();
      const { w, h: hh, frames } = OWN.read(start.px);
      const { kind, over, fps, scale, size, cat, from, data } = start;
      now = { id: start.at ? start.id : B.newId(), name: start.name, mold: start.mold, asset: start.asset };
      doc = ofKind({ kind, w, h: hh, over, frames, at: 0, fps, scale, size, cat, from, data }, kinds.includes(kind) ? kind : kinds[0]);
      past.length = next.length = 0;
      [sel, stroke, peeked, touched, warned] = [null, null, null, false, false];
      Object.assign(aim, { x: doc.w / 2, y: doc.h / 2 });
      nameI.value = now.name;
      version++;
      fit();
      renderAll();
    }
    function changed() {
      touched = true;
      version++;
      clearTimeout(keeping);
      keeping = setTimeout(keepNow, 800);
      renderHead();
      renderFrames();
      renderInks();
      preview.soon();
      draw();
    }
    function commit(patch) { // um passo, que Ctrl+Z desfaz
      past.push(doc);
      if (past.length > STEPS) past.shift();
      next.length = 0;
      peeked = null;
      swapDoc(Object.assign({}, doc, patch));
    }
    function swapDoc(to) {
      const other = to.w !== doc.w || to.h !== doc.h;
      doc = to;
      if (other) { Object.assign(aim, { x: Math.min(aim.x, doc.w - 0.5), y: Math.min(aim.y, doc.h - 0.5) }); fit(); }
      changed();
    }
    const putFrame = (px) => commit({ frames: doc.frames.map((f, i) => (i === doc.at ? px : f)) });
    function undo() { if (stroke) { finish(true); return; } travel(past, next); }
    function redo() { travel(next, past); }
    function travel(from, to) {
      if (!from.length) return;
      stop();
      to.push(doc);
      [sel, peeked] = [null, null];
      swapDoc(from.pop());
      renderPanel();
    }
    function rename(name) { now.name = name; nameI.value = name; }

    /* ----- Quadros ----- */
    function goFrame(n) { stop(); if (stroke) finish(true); sel = null; doc = Object.assign({}, doc, { at: n }); version++; renderFrames(); renderTool(); draw(); }
    function addFrame() { stop(); commit({ frames: doc.frames.slice(0, doc.at + 1).concat(doc.frames.slice(doc.at)), at: doc.at + 1 }); }
    function dropFrame() { stop(); commit({ frames: doc.frames.filter((_, i) => i !== doc.at), at: Math.max(0, doc.at - 1) }); }
    function moveFrame(by) { stop(); const frames = doc.frames.slice(); const [px] = frames.splice(doc.at, 1); frames.splice(doc.at + by, 0, px); commit({ frames, at: doc.at + by }); }
    function stop() { if (!playing) return; clearInterval(playing); playing = 0; renderFrames(); draw(); }
    function play() {
      if (playing) { stop(); return; }
      showing = doc.at;
      playing = setInterval(() => { showing = (showing + 1) % doc.frames.length; draw(); }, 1000 / doc.fps);
      renderFrames();
      draw();
    }

    /* ----- O traço ----- */
    function inside(x, y) { // o lugar do pixel no quadro. Num piso, passar da beira é entrar do outro lado. Fora da tela: -1
      const [a, b] = round() ? [wrap(x, doc.w), wrap(y, doc.h)] : [x, y];
      return a >= 0 && b >= 0 && a < doc.w && b < doc.h ? b * doc.w + a : -1;
    }
    function allowed(q, inks) { // depois da 32ª cor, vale a mais parecida das que o desenho já tem
      if (!q || inks.has(q)) return q;
      if (inks.size < MOST.colors) { inks.add(q); return q; }
      if (!warned) { warned = true; ctx.toast('Um desenho tem até ' + MOST.colors + ' cores. Usei a mais parecida.'); }
      return OWN.nearest(q, Array.from(inks));
    }
    const inksNow = () => new Set(OWN.colorsIn(doc.frames).keys());
    function dab(points) { // passa a ponta por estes pixels, com o espelho. Cada pixel só é tocado uma vez por traço
      const { px, done, ink, inks, shade, tip } = stroke;
      points.forEach(([x0, y0]) => tipAt(x0, y0, tip).forEach(([x1, y1]) => twins(opt.mirror, doc.w, doc.h, x1, y1).forEach(([x, y]) => {
        const i = inside(x, y);
        if (i < 0 || done.has(i)) return;
        done.add(i);
        if (!shade) px[i] = ink; else if (px[i]) px[i] = allowed(shaded(px[i], shade), inks);
      })));
    }
    function pour(p, ink) { // o balde
      let px = frame();
      twins(opt.mirror, doc.w, doc.h, p.x, p.y).forEach(([x, y]) => {
        const i = inside(x, y);
        if (i < 0) return;
        const out = px.slice();
        regionOf(px, doc.w, doc.h, i % doc.w, Math.floor(i / doc.w), opt.joined).forEach(([a, b]) => { out[b * doc.w + a] = ink; });
        px = out;
      });
      if (!same(px, frame())) putFrame(px);
    }
    function pickAt(p) { const i = inside(p.x, p.y); const q = i < 0 ? 0 : frame()[i]; if (q && q !== opt.ink) setInk(q); }
    const within = (box) => { const [x0, y0] = [clamp(box.x, 0, doc.w - 1), clamp(box.y, 0, doc.h - 1)]; return { x: x0, y: y0, w: clamp(box.x + box.w, x0 + 1, doc.w) - x0, h: clamp(box.y + box.h, y0 + 1, doc.h) - y0 }; };
    const inSel = (p) => Boolean(sel) && p.x >= sel.x && p.y >= sel.y && p.x < sel.x + sel.w && p.y < sel.y + sel.h;

    // how: erase, o botão direito; pick, Alt; straight, Shift; copy, Alt num pedaço escolhido
    function begin(p, how) {
      stop();
      if (stroke) finish(true);
      const tool = how.pick ? 'pick' : opt.tool;
      const { tip } = toolOf(tool);
      const base = frame();
      if (tool === 'pick') { stroke = { tool, back: how.pick ? '' : before }; pickAt(p); return; }
      if (tool === 'move' || (tool === 'select' && inSel(p))) { stroke = { tool: 'drag', from: p, dx: 0, dy: 0, piece: sel && lifted(), copy: how.copy && Boolean(sel), base, px: base }; return; }
      if (tool === 'select') { sel = null; stroke = { tool, from: p, box: within(boxOf(p, p)), moved: false }; seen(); return; }
      const inks = inksNow();
      const shade = how.erase ? 0 : tool === 'light' ? 0.12 : tool === 'dark' ? -0.12 : 0;
      const ink = how.erase || tool === 'clear' || shade ? 0 : allowed(opt.ink, inks);
      if (tool === 'fill') { pour(p, ink); return; }
      stroke = { tool, from: p, last: p, base, px: base.slice(), done: new Set(), ink, inks, shade, tip: tip ? opt.tip : 1 };
      go(p, how.straight);
    }
    function go(p, straight) {
      const s = stroke;
      if (!s) return;
      if (s.tool === 'pick') { pickAt(p); return; }
      if (s.tool === 'select') { s.box = within(boxOf(s.from, straight ? evened('rect', s.from, p) : p)); s.moved = s.moved || p.x !== s.from.x || p.y !== s.from.y; }
      else if (s.tool === 'drag') {
        const to = straight ? evened('line', s.from, p) : p;
        [s.dx, s.dy] = [to.x - s.from.x, to.y - s.from.y];
        s.px = s.piece ? withPiece(s.copy ? s.base : s.piece.under, doc.w, doc.h, s.piece, sel.x + s.dx, sel.y + s.dy) : shifted(s.base, doc.w, doc.h, s.dx, s.dy, round());
      } else if (toolOf(s.tool).shape || straight) { // de um pixel a outro: refeito a cada movimento
        s.px = s.base.slice();
        s.done.clear();
        const tool = toolOf(s.tool).shape ? s.tool : 'line';
        dab(shapeOf(tool, s.from, straight ? evened(tool, s.from, p) : p, opt.solid));
      } else dab(lineOf(s.last, p));
      s.last = p;
      seen();
    }
    const seen = () => { version++; preview.soon(); draw(); };
    function finish(cancel) {
      const s = stroke;
      if (!s) return;
      stroke = null;
      if (s.tool === 'pick') { if (s.back) setTool(s.back); }
      else if (s.tool === 'select') { sel = !cancel && s.moved ? s.box : null; renderTool(); }
      else if (!cancel && s.tool === 'drag') { if (s.dx || s.dy) { if (s.piece) putPiece(s.piece, sel.x + s.dx, sel.y + s.dy, s.copy ? s.base : s.piece.under); else shift(s.dx, s.dy); } }
      else if (!cancel && !same(s.px, s.base)) putFrame(s.px);
      renderAim();
      says();
      seen();
    }

    /* ----- O pedaço escolhido e o desenho inteiro ----- */
    function lifted() { // o pedaço separado do que está embaixo dele. Vale enquanto ninguém mexe no quadro
      const px = frame();
      if (!sel.lift || sel.lift.made !== px) { const box = within(sel); sel = Object.assign(box, { lift: { w: box.w, h: box.h, px: cutFrom(px, doc.w, box), under: without(px, doc.w, box), made: px } }); }
      return sel.lift;
    }
    function putPiece(piece, x, y, under) {
      const px = withPiece(under, doc.w, doc.h, piece, x, y);
      sel = { x, y, w: piece.w, h: piece.h, lift: { w: piece.w, h: piece.h, px: piece.px, under, made: px } };
      putFrame(px);
      renderTool();
    }
    const everyFrame = (fn) => commit({ frames: doc.frames.map((px, i) => (opt.every || i === doc.at ? fn(px) : px)) });
    function shift(dx, dy) {
      if (sel) putPiece(lifted(), sel.x + dx, sel.y + dy, sel.lift.under);
      else everyFrame((px) => shifted(px, doc.w, doc.h, dx, dy, round()));
    }
    function turn(way) { // 'x' e 'y' viram; 'r' gira um quarto de volta para a direita
      const make = (px, w, hh) => (way === 'r' ? turned(px, w, hh) : flipped(px, w, hh, way === 'y'));
      if (sel) {
        const { w, h: hh, px, under } = lifted();
        const [w2, h2] = way === 'r' ? [hh, w] : [w, hh];
        putPiece({ w: w2, h: h2, px: make(px, w, hh) }, sel.x + ((w - w2) >> 1), sel.y + ((hh - h2) >> 1), under);
      } else if (way === 'r' && doc.w !== doc.h) commit({ w: doc.h, h: doc.w, frames: doc.frames.map((px) => make(px, doc.w, doc.h)) }); // a tela gira junto
      else everyFrame((px) => make(px, doc.w, doc.h));
    }
    function center() {
      const box = sel || paintedBox(opt.every ? doc.frames : [frame()], doc.w);
      const [dx, dy] = box ? [((doc.w - box.w) >> 1) - box.x, ((doc.h - box.h) >> 1) - box.y] : [0, 0];
      if (dx || dy) shift(dx, dy);
    }
    function copy() { const { w, h: hh, px } = lifted(); clip = { w, h: hh, px, x: sel.x, y: sel.y, from: doc.from }; renderTool(); }
    function erase() { const { under } = lifted(); if (!same(under, frame())) putFrame(under); sel = Object.assign({}, sel, { lift: null }); }
    function cut() { copy(); erase(); renderTool(); }
    function paste() {
      const inks = inksNow();
      const piece = { w: clip.w, h: clip.h, px: clip.px.map((q) => allowed(q, inks)) };
      const fits = clip.x >= 0 && clip.y >= 0 && clip.x + clip.w <= doc.w && clip.y + clip.h <= doc.h;
      setTool('select');
      doc = Object.assign({}, doc, { from: Array.from(new Set(doc.from.concat(clip.from))) }); // o pedaço de uma imagem de fora continua marcado
      putPiece(piece, fits ? clip.x : (doc.w - clip.w) >> 1, fits ? clip.y : (doc.h - clip.h) >> 1, frame());
    }
    function chooseAll() { sel = { x: 0, y: 0, w: doc.w, h: doc.h }; if (opt.tool === 'select') renderTool(); else setTool('select', true); draw(); }
    function unchoose() { sel = null; renderTool(); draw(); }

    /* ----- Tamanho, molde e PNG ----- */
    async function resize() {
      stop();
      const got = await pickSize({ kind: doc.kind, w: doc.w, h: doc.h, over: doc.over, empty: !paintedBox(doc.frames, doc.w) });
      if (!got || gone || (got.w === doc.w && got.h === doc.h && got.over === doc.over)) return;
      sel = null;
      commit({ w: got.w, h: got.h, over: got.over, frames: resized(doc.frames, doc, got, got.grow, round()) });
      renderPanel();
    }
    async function remold(title) {
      stop();
      for (;;) {
        const start = await pickMold({ kind: doc.kind, title, not: now.id });
        if (!start || gone) return Boolean(start);
        if (!start.file) { load(start); return true; }
        if (await bring(start.file)) return true; // desistiu da imagem: volta para os moldes
      }
    }
    const pickFile = async () => { stop(); const [file] = await K.pickFiles('image/*'); if (file) await bring(file); };
    async function bring(file) { // uma imagem do aparelho. Devolve false se a pessoa desistiu dela
      stop();
      const { kind, w, h: hh, over } = doc;
      const fresh = Object.values(NEW).includes(now.name); // o desenho ainda não tem nome
      const uses = kinds.filter((k) => k === 'token' || k === 'obj');
      const as = uses.length > 0 && Object.assign({ kind: uses.includes(kind) ? kind : 'obj', kinds: uses, ok: o.whole || saveText('obj') }, !fresh && { name: now.name }, (now.asset || o.item) && { n: kind === 'token' ? doc.size : Math.max(1, Math.round(Math.max(...cells()))), cat: doc.cat });
      const got = await bringFile(file, { kind, w, h: hh, over, as });
      if (!got || gone) return false;
      if (got.piece) return deliver(Object.assign({ asset: now.asset }, got.piece));
      if (got.drawing.name && fresh) rename(got.drawing.name);
      sel = null;
      commit({ w: got.drawing.w, h: got.drawing.h, over: 0, frames: got.drawing.frames, at: 0, from: Array.from(new Set(doc.from.concat('png'))) });
      renderPanel();
      return true;
    }
    async function save() {
      if (stroke) finish();
      stop();
      if (!paintedBox(doc.frames, doc.w)) throw fail('Pinte alguma coisa antes de guardar.');
      const sent = doc;
      const it = made(doc.kind, now.name, artNow(doc.frames), { cat: doc.cat, size: doc.size, scale: doc.scale, asset: now.asset });
      saveB.disabled = true;
      try { await deliver(it, sent); } finally { saveB.disabled = false; }
    }
    async function deliver(it, sent) { // entrega o que ficou pronto e fecha. sent: o desenho que foi guardado; uma imagem que entrou como está não vem dele
      const after = await (o.save ? o.save(it, picks) : it.kind === 'item' ? intoItem(it) : intoLibrary(it, { other: picks.other, pack: o.pack }));
      if (after === false) return false;
      if (doc === sent) { touched = false; dropDraft(now.id); } // o que foi pintado enquanto guardava, ou o que ficou para trás, fica em Continuar
      close();
      if (typeof after === 'function') after();
      if (o.done) o.done(it, picks);
      return true;
    }

    /* ----- A vista ----- */
    const view = { x: 0, y: 0, s: 16 }; // onde fica o canto do desenho, em pixels da tela, e o zoom
    const aim = { x: 0, y: 0 }; // a mira, em pixels do desenho
    let hover = null; // o pixel embaixo do mouse
    let byKeys = false; // as setas estão levando a mira
    let fitted = true; // a vista acompanha o tamanho da tela até alguém mexer nela
    const canvas = h('canvas', 'mp-canvas');
    const spot = h('output', 'mp-spot');
    const aimB = button('', 'mp-paintb', (ev) => { if (!ev.detail) tapAim(); }); // sem ponteiro: teclado ou leitor de tela
    const stage = h('div', 'mp-stage mp-spstage', canvas, spot, h('div', 'mp-zoom', iconButton('minus', 'Afastar (−)', () => stepZoom(-1)), iconButton('fit', 'Ver o desenho todo (0)', () => { fit(); draw(); }), iconButton('plus', 'Aproximar (+)', () => stepZoom(1))), aimB);
    const room = () => [stage.clientWidth, stage.clientHeight];
    function fit() {
      const [W, H] = room();
      if (!W || !H) return;
      const loose = round() ? 1.6 : 1.14; // num piso e numa parede, os vizinhos aparecem em volta
      const s = Math.min(W / (doc.w * loose), H / (doc.h * loose));
      view.s = ZOOMS.filter((z) => z <= s).pop() || ZOOMS[0];
      view.x = Math.round((W - doc.w * view.s) / 2);
      view.y = Math.round((H - doc.h * view.s) / 2);
      fitted = true;
    }
    function held() { // o desenho não some da tela
      const [W, H] = room();
      view.x = clamp(view.x, 48 - doc.w * view.s, W - 48);
      view.y = clamp(view.y, 48 - doc.h * view.s, H - 48);
      fitted = false;
    }
    function zoomTo(s, x, y) { // o que está em x, y da tela continua ali
      const k = s / view.s;
      Object.assign(view, { x: x - (x - view.x) * k, y: y - (y - view.y) * k, s });
      held();
      draw();
    }
    function stepZoom(by, x, y) {
      const [W, H] = room();
      const list = by > 0 ? ZOOMS.filter((z) => z > view.s) : ZOOMS.filter((z) => z < view.s).reverse();
      if (list.length) zoomTo(list[0], x === undefined ? W / 2 : x, y === undefined ? H / 2 : y);
    }
    const aimed = () => touch.matches && opt.aim && opt.tool !== 'move'; // Mover é direto com o dedo
    const aimPixel = () => ({ x: Math.floor(aim.x), y: Math.floor(aim.y) });
    function moveAim(dx, dy) {
      Object.assign(aim, { x: clamp(aim.x + dx, 0, doc.w - 0.01), y: clamp(aim.y + dy, 0, doc.h - 0.01) });
      const [W, H] = room();
      const [x, y] = [view.x + aim.x * view.s, view.y + aim.y * view.s];
      const [ox, oy] = [clamp(x, 36, W - 36) - x, clamp(y, 36, H - 36) - y]; // a vista vai junto com ela
      if (ox || oy) { view.x += ox; view.y += oy; fitted = false; }
      if (stroke && stroke.held) go(aimPixel());
      says();
      draw();
    }
    function says() { // "Coluna 3, linha 7", e o tamanho do que está sendo feito
      const p = aimed() || byKeys ? aimPixel() : hover;
      const box = stroke && (stroke.box || (toolOf(stroke.tool) && toolOf(stroke.tool).shape && boxOf(stroke.from, stroke.last)));
      const i = p ? inside(p.x, p.y) : -1;
      spot.textContent = i < 0 ? '' : 'Coluna ' + ((i % doc.w) + 1) + ', linha ' + (Math.floor(i / doc.w) + 1) + (box ? ' · ' + sideName(box.w, box.h) : '');
    }

    let waiting = 0;
    const live = h('canvas', ''); // o traço que ainda não acabou
    const board = h('canvas', ''); // o xadrez do vazio, com quadradinhos de meio pixel
    function draw() { if (!waiting && !gone) waiting = requestAnimationFrame(paint); }
    function shownImage() {
      const px = playing ? doc.frames[showing] : stroke && stroke.px ? stroke.px : frame();
      if (!stroke || !stroke.px || playing) return OWN.imageOf({ w: doc.w, h: doc.h, frames: [px] });
      if (live.width !== doc.w || live.height !== doc.h) [live.width, live.height] = [doc.w, doc.h];
      const c = live.getContext('2d');
      const img = c.createImageData(doc.w, doc.h);
      new Uint32Array(img.data.buffer).set(px);
      c.putImageData(img, 0, 0);
      return live;
    }
    function checkered() {
      const [w, hh] = [doc.w * 2, doc.h * 2];
      if (board.width === w && board.height === hh) return board;
      [board.width, board.height] = [w, hh];
      const c = board.getContext('2d');
      for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { c.fillStyle = (x + y) % 2 ? '#1a212b' : '#232c38'; c.fillRect(x, y, 1, 1); }
      return board;
    }
    function paint() {
      waiting = 0;
      const ratio = window.devicePixelRatio || 1;
      const [W, H] = room().map((v) => Math.round(v * ratio));
      if (!W || !H) return;
      if (canvas.width !== W || canvas.height !== H) [canvas.width, canvas.height] = [W, H];
      const c = canvas.getContext('2d');
      const { w, h: hh, over } = doc;
      const X = (x) => Math.round((view.x + x * view.s) * ratio);
      const Y = (y) => Math.round((view.y + y * view.s) * ratio);
      const put = (img, x, y) => c.drawImage(img, X(x), Y(y), X(x + w) - X(x), Y(y + hh) - Y(y));
      const amber = getComputedStyle(box).getPropertyValue('--ambar').trim() || '#f0b85a';
      const image = shownImage();
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, W, H);
      c.imageSmoothingEnabled = false;
      if (round()) { c.globalAlpha = 0.32; for (let y = -1; y < 2; y++) for (let x = -1; x < 2; x++) if (x || y) put(image, x * w, y * hh); c.globalAlpha = 1; }
      put(checkered(), 0, 0);
      if (opt.ghost && !playing && doc.frames.length > 1) { c.globalAlpha = 0.35; put(OWN.imageOf(doc, wrap(doc.at - 1, doc.frames.length)), 0, 0); c.globalAlpha = 1; }
      put(image, 0, 0);
      const down = (x, color, thick) => { c.fillStyle = color; c.fillRect(X(x) - (thick >> 1), Y(0), thick, Y(hh) - Y(0)); };
      const across = (y, color, thick) => { c.fillStyle = color; c.fillRect(X(0), Y(y) - (thick >> 1), X(w) - X(0), thick); };
      const frameAt = (b, color, thick, dash) => { c.strokeStyle = color; c.lineWidth = thick; c.setLineDash(dash || []); c.strokeRect(X(b.x), Y(b.y), X(b.x + b.w) - X(b.x), Y(b.y + b.h) - Y(b.y)); c.setLineDash([]); };
      const thin = Math.max(1, Math.round(ratio));
      if (!playing) {
        if (view.s >= 7) { for (let x = 1; x < w; x++) down(x, 'rgba(8, 12, 18, 0.38)', thin); for (let y = 1; y < hh; y++) across(y, 'rgba(8, 12, 18, 0.38)', thin); }
        for (let x = over + SIDE; x < w - over; x += SIDE) down(x, 'rgba(190, 205, 222, 0.55)', thin);
        for (let y = over + SIDE; y < hh - over; y += SIDE) across(y, 'rgba(190, 205, 222, 0.55)', thin);
        c.globalAlpha = 0.4;
        if (!opt.mirror.includes('x')) down(w / 2, amber, thin);
        if (!opt.mirror.includes('y')) across(hh / 2, amber, thin);
        c.globalAlpha = 1;
        if (opt.mirror.includes('x')) down(w / 2, amber, thin * 2);
        if (opt.mirror.includes('y')) across(hh / 2, amber, thin * 2);
        if (over) frameAt({ x: over, y: over, w: w - over * 2, h: hh - over * 2 }, 'rgba(190, 205, 222, 0.8)', thin, [4 * ratio, 4 * ratio]);
      }
      frameAt({ x: 0, y: 0, w, h: hh }, 'rgba(190, 205, 222, 0.45)', thin);
      if (playing) return;
      const chosen = stroke && stroke.box ? stroke.box : sel && Object.assign({}, sel, stroke && stroke.piece && { x: sel.x + stroke.dx, y: sel.y + stroke.dy });
      if (chosen) { frameAt(chosen, '#0b0f14', thin * 2); frameAt(chosen, '#ffffff', thin * 2, [5 * ratio, 5 * ratio]); }
      const p = aimed() || byKeys ? aimPixel() : hover;
      if (!p) return;
      const tool = toolOf(opt.tool);
      const n = tool.tip ? opt.tip : 1;
      const [corner] = tipAt(p.x, p.y, n);
      if (opt.tool !== 'move') {
        const mirrored = tool.id === 'select' || tool.id === 'pick' ? '' : opt.mirror;
        twins(mirrored, w, hh, corner[0], corner[1]).slice(1).forEach(([x, y]) => frameAt({ x: x - (x === corner[0] ? 0 : n - 1), y: y - (y === corner[1] ? 0 : n - 1), w: n, h: n }, amber, thin));
        frameAt({ x: corner[0], y: corner[1], w: n, h: n }, '#0b0f14', thin * 4);
        frameAt({ x: corner[0], y: corner[1], w: n, h: n }, amber, thin * 2);
      }
      if (!aimed() && !byKeys) return;
      const [cx, cy] = [Math.round((view.x + (p.x + 0.5) * view.s) * ratio), Math.round((view.y + (p.y + 0.5) * view.s) * ratio)];
      const from = (view.s * n * ratio) / 2 + 5 * ratio;
      [['#0b0f14', 5], [amber, 2]].forEach(([color, thick]) => { // a cruz da mira, para ela ser vista de longe
        c.strokeStyle = color;
        c.lineWidth = thick * ratio;
        c.beginPath();
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => { c.moveTo(cx + dx * from, cy + dy * from); c.lineTo(cx + dx * (from + 13 * ratio), cy + dy * (from + 13 * ratio)); });
        c.stroke();
      });
    }

    /* ----- Mouse, caneta e dedos ----- */
    const pointers = new Map();
    let hand = null; // o que o ponteiro está fazendo: { type: 'draw' | 'pan' | 'aim' | 'pinch' }
    let space = false;
    const placeOf = (ev) => { const r = canvas.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; };
    const pixelAt = (q) => ({ x: Math.floor((q.x - view.x) / view.s), y: Math.floor((q.y - view.y) / view.s) });
    const pinchNow = () => { const [a, b] = Array.from(pointers.values()); return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) }; };
    function down(ev) {
      canvas.focus({ preventScroll: true }); // quem estava escrevendo o nome termina
      const q = placeOf(ev);
      canvas.setPointerCapture(ev.pointerId);
      pointers.set(ev.pointerId, q);
      byKeys = false;
      if (pointers.size > 2) return;
      if (pointers.size === 2) { if (stroke && !stroke.held) finish(true); hand = { type: 'pinch', last: pinchNow() }; return; }
      if (ev.button === 1 || space) { ev.preventDefault(); hand = { type: 'pan' }; stage.classList.add('is-pan'); return; }
      if (ev.pointerType === 'touch' && aimed()) { hand = { type: 'aim', from: q, at: ev.timeStamp }; return; }
      if (ev.button > 2) return;
      hand = { type: 'draw' };
      const paints = opt.tool !== 'select' && opt.tool !== 'move';
      begin(pixelAt(q), { erase: ev.button === 2, pick: ev.altKey && paints, copy: ev.altKey && !paints, straight: ev.shiftKey });
    }
    function move(ev) {
      const q = placeOf(ev);
      const last = pointers.get(ev.pointerId);
      if (ev.pointerType !== 'touch') { hover = pixelAt(q); byKeys = false; }
      if (last) pointers.set(ev.pointerId, q);
      if (!last || !hand) { says(); draw(); return; }
      if (hand.type === 'pinch') {
        if (pointers.size !== 2) return;
        const at = pinchNow();
        view.x += at.x - hand.last.x;
        view.y += at.y - hand.last.y;
        zoomTo(clamp((view.s * at.d) / hand.last.d, ZOOMS[0], ZOOMS[ZOOMS.length - 1]), at.x, at.y);
        hand.last = at;
      } else if (hand.type === 'pan') { view.x += q.x - last.x; view.y += q.y - last.y; held(); draw(); }
      else if (hand.type === 'aim') moveAim((q.x - last.x) / view.s, (q.y - last.y) / view.s);
      else { go(pixelAt(q), ev.shiftKey); says(); }
    }
    function up(ev) {
      if (!pointers.delete(ev.pointerId) || !hand) return;
      const q = placeOf(ev);
      if (hand.type === 'pinch') { if (!pointers.size) { hand = null; const [W, H] = room(); zoomTo(Math.max(ZOOMS[0], Math.round(view.s)), W / 2, H / 2); } return; }
      if (hand.type === 'aim' && ev.type === 'pointerup' && ev.timeStamp - hand.at < 300 && Math.hypot(q.x - hand.from.x, q.y - hand.from.y) < 8) { // um toque leva a mira para lá
        const p = pixelAt(q);
        moveAim(p.x + 0.5 - aim.x, p.y + 0.5 - aim.y);
      }
      if (hand.type === 'draw') finish(ev.type === 'pointercancel');
      stage.classList.remove('is-pan');
      hand = null;
    }

    /* O botão da mira. Um toque pinta um pixel; segurando, o outro dedo desenha. Uma forma começa num toque e termina no outro, ou ao soltar, se a mira
       andou enquanto o botão estava apertado */
    let press = null;
    function tapAim() {
      if (stroke && stroke.open) { finish(); return; }
      begin(aimPixel(), {});
      if (stroke && toolOf(opt.tool).shape) Object.assign(stroke, { held: true, open: true }); else finish();
      renderAim();
    }
    on(aimB, 'pointerdown', (ev) => {
      ev.preventDefault();
      aimB.setPointerCapture(ev.pointerId);
      if (stroke && stroke.open) { finish(); return; }
      begin(aimPixel(), {});
      press = aimPixel();
      if (stroke) stroke.held = true;
      renderAim();
    });
    on(aimB, ['pointerup', 'pointercancel'], (ev) => {
      if (!press) return;
      const p = aimPixel();
      const still = p.x === press.x && p.y === press.y;
      press = null;
      if (stroke && toolOf(opt.tool).shape && still && ev.type === 'pointerup') stroke.open = true; else finish(ev.type === 'pointercancel');
      renderAim();
    });
    on(aimB, 'contextmenu', (ev) => ev.preventDefault()); // segurar o botão não abre o menu do navegador
    function renderAim() {
      const tool = toolOf(opt.tool);
      aimB.hidden = !aimed();
      aimB.textContent = stroke && stroke.open ? 'Terminar' : tool.shape ? 'Começar' : tool.verb;
      aimB.classList.toggle('is-on', Boolean(stroke && stroke.held));
    }

    /* ----- Teclado ----- */
    function keydown(ev) {
      const t = ev.target;
      if (!t.closest || document.querySelector('dialog[open]') || t.matches('textarea, input:not([type="checkbox"], [type="range"], [type="color"])')) return; // escrevendo, ou com uma janela aberta
      const key = ev.key.toLowerCase();
      const act = (fn) => { ev.preventDefault(); run(fn)(); };
      if (ev.ctrlKey || ev.metaKey) {
        if (key === 'z') act(ev.shiftKey ? redo : undo);
        else if (key === 'y') act(redo);
        else if (key === 's') act(save);
        else if (key === 'a') act(chooseAll);
        else if (key === 'c' && sel) act(copy);
        else if (key === 'x' && sel) act(cut);
        else if (key === 'v' && clip) act(paste);
        return;
      }
      if (ev.altKey || t.matches('input, select')) return; // setas e letras mexem no próprio campo
      if (key === ' ' && !t.matches('button')) { ev.preventDefault(); space = true; stage.classList.add('is-pan'); return; }
      if (key === 'escape') { if (stroke) act(() => finish(true)); else if (sel) act(unchoose); return; }
      if ((key === 'delete' || key === 'backspace') && sel) { act(erase); return; }
      if (key === 'enter' && !t.matches('button')) { act(() => { byKeys = true; tapAim(); }); return; }
      const arrow = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
      if (arrow) {
        const by = arrow.map((v) => v * (ev.shiftKey ? 8 : 1));
        act(() => { if (!stroke && (sel || opt.tool === 'move')) shift(by[0], by[1]); else { byKeys = true; moveAim(by[0], by[1]); } });
        return;
      }
      const tool = TOOLS.find((x) => x.key === key);
      if (tool) act(() => setTool(tool.id));
      else if (key === 'x') act(() => setInk(opt.other));
      else if (/^[1-4]$/.test(key)) act(() => { opt.tip = Number(key); renderTool(); draw(); });
      else if (key === '+' || key === '=') act(() => stepZoom(1));
      else if (key === '-') act(() => stepZoom(-1));
      else if (key === '0') act(() => { fit(); draw(); });
      else if ((key === ',' || key === '.') && doc.frames.length > 1) act(() => goFrame(wrap(doc.at + (key === '.' ? 1 : -1), doc.frames.length)));
    }

    /* ----- Cabeçalho, ferramentas e quadros ----- */
    const title = h('h1', 'visually-hidden', 'Editor de sprites');
    title.tabIndex = -1;
    const nameI = textInput('', (v) => { rename(v || NEW[doc.kind]); touched = true; version++; keepNow(); }, { max: 60 });
    nameI.className = 'mp-spname';
    nameI.setAttribute('aria-label', 'Nome do desenho');
    const moldSays = h('span', 'mp-state mp-spwide');
    const sizeLabels = [];
    const makers = () => {
      const label = h('span', '');
      sizeLabels.push(label);
      const size = button(label, 'btn btn--ghost btn--sm mp-spsize', resize);
      size.append(icon('down'));
      size.title = 'Mudar o tamanho da tela';
      return [size, ghost('Trocar molde', () => remold()), ghost('Importar PNG', pickFile)];
    };
    const undoB = iconButton('undo', 'Desfazer (Ctrl+Z)', undo);
    const redoB = iconButton('redo', 'Refazer (Ctrl+Y)', redo);
    const head = h('header', 'mp-head', iconButton('back', 'Voltar', () => leave()), nameI, moldSays, h('span', 'mp-gap'), h('span', 'mp-spmakers mp-spwide', ...makers()), undoB, redoB, button('Guardar', 'btn btn--primary btn--sm mp-spslim', () => showDrawer(true)));
    function renderHead() {
      moldSays.textContent = now.mold ? 'Molde: ' + now.mold : '';
      sizeLabels.forEach((x) => { x.textContent = sideText(); });
      undoB.disabled = !past.length;
      redoB.disabled = !next.length;
      canvas.setAttribute('aria-label', 'Desenho de ' + sideText() + ' pixels' + (doc.frames.length > 1 ? ', quadro ' + (doc.at + 1) + ' de ' + doc.frames.length : ''));
    }

    const toolB = new Map(TOOLS.map((t) => {
      const b = button(icon(t.icon), 'mp-main', () => { if (!wide.matches && t.id === opt.tool) showDrawer(!box.classList.contains('is-open')); else { setTool(t.id); showDrawer(false); } });
      b.append(h('span', '', t.name));
      b.title = t.name + ' (' + t.key.toUpperCase() + ')';
      return [t.id, b];
    }));
    const bar = h('nav', 'mp-mains', ...toolB.values());
    bar.setAttribute('aria-label', 'Ferramentas de desenho');
    function setTool(id, keep) { // keep: o pedaço escolhido continua
      if (stroke) finish(true);
      if (id === 'pick' && opt.tool !== 'pick') before = opt.tool;
      opt.tool = id;
      if (id === 'mirror' && !opt.mirror) opt.mirror = 'x';
      if (id !== 'select' && id !== 'move' && !keep) sel = null;
      renderBar();
      renderTool();
      renderAim();
      says();
      draw();
    }
    function renderBar() {
      toolB.forEach((b, id) => b.setAttribute('aria-pressed', String(id === opt.tool)));
      stage.dataset.tool = opt.tool;
      if (!wide.matches) toolB.get(opt.tool).scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }

    const strip = h('div', 'mp-frames');
    function renderFrames() { // embaixo do desenho. A figura de um item é parada: não tem quadros
      const { frames, at, w, h: hh } = doc;
      const many = frames.length > 1;
      strip.hidden = doc.kind === 'item';
      refill(strip, [
        ...frames.map((px, i) => {
          const b = button(pictureOf({ w, h: hh, frames: [px] }), 'mp-frame', () => goFrame(i));
          b.append(h('span', '', String(i + 1)));
          b.setAttribute('aria-label', 'Quadro ' + (i + 1));
          b.setAttribute('aria-pressed', String(i === at));
          return b;
        }),
        frames.length < MOST.frames && (() => { const b = button(icon('plus'), 'mp-frame mp-frame--add', addFrame); b.title = 'Novo quadro, com uma cópia deste'; b.setAttribute('aria-label', b.title); return b; })(),
        many && h('span', 'mp-frames__acts', iconButton('left', 'Levar este quadro para antes', () => moveFrame(-1)), iconButton('right', 'Levar este quadro para depois', () => moveFrame(1)), iconButton('trash', 'Apagar este quadro', dropFrame)),
        many && (() => { const b = button(icon(playing ? 'stop' : 'play'), 'btn btn--ghost btn--sm mp-spplay', play); b.append(h('span', '', playing ? 'Parar' : 'Ver animado')); return b; })(),
        many && (() => { const s = select(OWN.FPS.map((n) => [n, ctx.plural(n, 'quadro', 'quadros') + ' por segundo']), doc.fps, (v) => { stop(); commit({ fps: Number(v) }); }); s.setAttribute('aria-label', 'Velocidade'); s.classList.add('mp-spfps'); return s; })(),
        many && check('Ver o quadro de antes por baixo', opt.ghost, (v) => { opt.ghost = v; draw(); })
      ].filter(Boolean));
      const [left, right] = strip.querySelectorAll('.mp-frames__acts .mp-ibtn');
      if (left) { left.disabled = !at; right.disabled = at === frames.length - 1; }
    }

    /* ----- Painel ----- */
    const looks = { version: -1, q: null };
    const preview = createPreview(() => { // o mesmo objeto enquanto nada muda
      if (looks.version !== version) Object.assign(looks, { version, q: { kind: doc.kind, art: artNow(stroke && stroke.px ? doc.frames.map((px, i) => (i === doc.at ? stroke.px : px)) : doc.frames, peeked), scale: doc.scale, size: doc.size } });
      return looks.q;
    });
    const act = (name, look, fn) => { const b = button(icon(look), 'mp-way', fn); b.append(h('span', '', name)); return b; };
    const acts = (...list) => h('div', 'mp-ways mp-ways--three', ...list.filter(Boolean));
    const turns = () => [act('Lado a lado', 'flip', () => turn('x')), act('Cima e baixo', 'flipv', () => turn('y')), act('Girar', 'rotate', () => turn('r')), act('No meio', 'center', center)];
    const toolBox = h('div', 'mp-sppart');
    function renderTool() { // as opções da ferramenta escolhida
      const tool = toolOf(opt.tool);
      const put = (key) => (v) => { opt[key] = v; draw(); };
      const mirrored = opt.mirror && !['pick', 'select', 'move', 'mirror'].includes(tool.id);
      const unmirror = () => { opt.mirror = ''; if (opt.tool === 'mirror') setTool('pen'); else { renderTool(); draw(); } };
      refill(toolBox, [
        tool.tip && segmented(tool.name + ', largura em pixels', [1, 2, 3, 4].map((n) => [n, String(n)]), opt.tip, put('tip')),
        (tool.id === 'rect' || tool.id === 'oval') && segmented(tool.name, [[false, 'Só o contorno'], [true, 'Cheio']], opt.solid, put('solid')),
        tool.id === 'fill' && segmented('Balde', [[true, 'Só o pedaço tocado'], [false, 'Todos desta cor']], opt.joined, put('joined')),
        tool.id === 'mirror' && segmented('Espelho', Object.entries(MIRRORS), opt.mirror, put('mirror')),
        tool.id === 'mirror' && h('p', 'field__hint', 'O que você pinta de um lado sai igual do outro, com qualquer ferramenta.'),
        tool.id === 'mirror' && row(ghost('Desligar o espelho', unmirror)),
        mirrored && h('div', 'mp-spline', h('span', '', 'Espelho: ' + MIRRORS[opt.mirror].toLowerCase()), ghost('Desligar', unmirror)),
        tool.id === 'pick' && h('p', 'field__hint', 'Toque numa cor do desenho para usar ela.' + (touch.matches ? '' : ' Com outra ferramenta, Alt e clique fazem o mesmo.')),
        (tool.id === 'light' || tool.id === 'dark') && h('p', 'field__hint', 'Cada passada muda um tom do que já está pintado.'),
        tool.id === 'select' && !sel && h('p', 'field__hint', 'Arraste em volta do que você quer escolher.'),
        tool.id === 'select' && acts(sel && act('Copiar', 'copy', copy), sel && act('Recortar', 'cut', cut), clip && act('Colar', 'paste', paste), !sel && act('Escolher tudo', 'marquee', chooseAll), sel && act('Apagar', 'trash', erase), ...(sel ? turns() : []), sel && act('Tirar a seleção', 'close', unchoose)),
        tool.id === 'move' && h('p', 'field__hint', (sel ? 'Arraste o pedaço escolhido.' : 'Arraste o desenho inteiro.') + (round() ? ' O que sai de um lado entra do outro.' : '')),
        tool.id === 'move' && acts(...turns()),
        tool.id === 'move' && !sel && doc.frames.length > 1 && check('Vale para todos os quadros', opt.every, (v) => { opt.every = v; }),
        touch.matches && tool.id !== 'move' && check('Mira com botão, para o dedo não tapar o pixel', opt.aim, (v) => { opt.aim = v; renderAim(); draw(); })
      ].filter(Boolean));
      toolBox.hidden = !toolBox.children.length;
    }

    const inkBox = h('div', 'mp-sppart');
    const inkRow = h('div', 'mp-inkrow'); // no celular: as cores à mão, em cima das ferramentas
    function setInk(q) { if (q !== opt.ink) { opt.other = opt.ink; opt.ink = q; } renderInks(); draw(); }
    const inkName = (q) => 'Cor #' + OWN.hexOf(q).slice(0, 6) + (clearOf(q) < 255 ? ', transparente' : '');
    function inkB(q, fn, cls) {
      const b = button('', cls || 'mp-ink', fn || (() => setInk(q)));
      b.style.setProperty('--dot', cssOf(q));
      b.title = inkName(q);
      b.setAttribute('aria-label', b.title);
      if (!cls) b.setAttribute('aria-pressed', String(q === opt.ink));
      return b;
    }
    const plain = (q) => '#' + OWN.hexOf(q).slice(0, 6);
    let inkWait = 0;
    function saveInks() { if (!inkWait) return; clearTimeout(inkWait); inkWait = 0; const mine = palette; K.bank.saveAccount((a) => ({ palette: Array.from(new Set(mine.concat(a.palette || []))).slice(0, OWN_INKS) })).catch(report); }
    function ownInk(hex) { // uma cor livre: fica em Suas cores, em qualquer aparelho
      const q = OWN.inkOf(hex.slice(1).toLowerCase());
      if (!OWN.VORTEX.includes(q)) {
        palette = Array.from(new Set([hex.slice(1).toLowerCase()].concat(palette))).slice(0, OWN_INKS);
        clearTimeout(inkWait);
        inkWait = setTimeout(saveInks, 3000);
      }
      return withClear(q, clearOf(opt.ink));
    }
    function recolor(from, to) { if (from !== to) commit({ frames: doc.frames.map((px) => px.map((q) => (q === from ? to : q))) }); setInk(to); }
    function renderInks() {
      const clear = clearOf(opt.ink);
      const here = Array.from(OWN.colorsIn(doc.frames)).sort((a, b) => b[1] - a[1]).map(([q]) => q);
      const vortex = OWN.VORTEX.map((q) => withClear(q, clear));
      const inks = (list) => h('div', 'mp-inks', ...list.map((q) => inkB(q)));
      refill(inkBox, [
        h('div', 'mp-spnow', group('Cor', colorInput(plain(opt.ink), (v) => soon(() => setInk(ownInk(v))))), group('Anterior', h('div', '', inkB(opt.other, null, 'mp-ink mp-ink--other'))),
          group('Opacidade', select(CLEARS, (CLEARS.find(([n]) => n >= clear && n - clear < 64) || CLEARS[3])[0], (v) => soon(() => setInk(withClear(opt.ink, Number(v))))))),
        group('Paleta do Vortex', inks(vortex)),
        palette.length > 0 && group('Suas cores', inks(palette.map((hex) => withClear(OWN.inkOf(hex), clear)))),
        here.length > 0 && group('Cores deste desenho', inks(here)),
        here.includes(opt.ink) && h('label', 'mp-spline', h('span', '', 'Trocar a cor escolhida no desenho todo'), colorInput(plain(opt.ink), (v) => soon(() => recolor(opt.ink, ownInk(v)))))
      ].filter(Boolean));
      const open = inkB(opt.ink, () => { opt.tab = 'draw'; showDrawer(true); inkBox.scrollIntoView({ block: 'start' }); }, 'mp-ink mp-ink--now');
      open.setAttribute('aria-label', inkName(opt.ink) + '. Abrir as cores');
      refill(inkRow, [open, ...Array.from(new Set(here.concat(vortex))).map((q) => inkB(q))]);
    }

    const kindBox = h('div', 'mp-sppart');
    const quickBox = h('div', 'mp-sppart');
    const formBox = h('div', 'mp-sppart');
    const setData = (patch) => { commit({ data: Object.assign({}, doc.data, { [doc.kind]: Object.assign({}, dataNow(), patch) }) }); soon(renderGame); };
    const setPart = (key) => (v) => { commit({ [key]: v }); soon(renderGame); };
    const q = {
      frames: () => doc.frames, cells, peek(patch) { peeked = patch; version++; preview.soon(); },
      scale: () => doc.scale, setScale: setPart('scale'), size: () => doc.size, setSize: setPart('size'), cat: () => doc.cat, setCat: setPart('cat')
    };
    function setKind(kind) {
      if (Object.values(NEW).includes(now.name)) rename(NEW[kind]);
      stop();
      sel = null;
      commit(ofKind(doc, kind));
      soon(renderPanel);
    }
    function renderGame() { // para que serve e o que faz no jogo
      if (gone) return;
      const d = dataNow();
      const quick = QUICK[doc.kind](d, setData, q);
      refill(kindBox, kinds.length > 1 ? [segmented('Guardar como', kinds.map((k) => [k, KINDS[k]]), doc.kind, setKind)] : []);
      refill(quickBox, quick.length ? [toggles(...quick)] : []);
      refill(formBox, FORMS[doc.kind](d, setData, q).filter(Boolean));
      [kindBox, quickBox].forEach((node) => { node.hidden = !node.children.length; });
    }
    const tabs = h('div', 'mp-sidetabs', ...[['draw', 'Desenho'], ['data', 'Dados de jogo']].map(([id, name]) => { const b = button(name, 'mp-sidetab', () => { opt.tab = id; renderPanel(); body.scrollTop = 0; }); b.dataset.tab = id; return b; }));
    tabs.setAttribute('role', 'group');
    tabs.setAttribute('aria-label', 'Painel');
    const body = h('div', 'mp-side__body');
    const slim = h('div', 'mp-spmakers mp-spslim', ...makers()); // no celular, o que não cabe no cabeçalho
    const saveB = primary('', save);
    const saveText = (kind) => o.ok || (kind === 'item' ? 'Pôr num item' : o.pack ? 'Guardar no pack' : 'Guardar na biblioteca');
    const foot = h('div', 'mp-spfoot');
    function renderPanel() {
      if (gone) return;
      Array.from(tabs.children).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === opt.tab)));
      renderTool();
      renderInks();
      renderGame();
      refill(body, opt.tab === 'draw' ? [slim, preview.node, toolBox, inkBox, kindBox, quickBox] : [preview.node, kindBox, formBox]);
      saveB.textContent = saveText(doc.kind);
      const pick = (id, text) => check(text, picks[id], (v) => { picks[id] = v; });
      refill(foot, [...(o.checks || []).map((x) => pick(x.id, x.text)), now.asset && !o.save && doc.kind !== 'item' && pick('other', 'Guardar como outro, sem mexer neste'), saveB,
        ghost('Exportar PNG', () => { stop(); K.takeImage({ title: 'Exportar PNG', name: now.name, looks: [['', K.lookOfDrawing(doc, zoom())]], at: doc.at, still: 'Só o que está na tela' }); })].filter(Boolean));
      preview.show();
    }
    function renderAll() { renderHead(); renderBar(); renderFrames(); renderPanel(); renderAim(); says(); draw(); }
    const grip = button('', 'mp-side__grip', () => showDrawer(false));
    grip.setAttribute('aria-label', 'Fechar a gaveta');
    function showDrawer(show) { // só no celular: no PC o painel está sempre à vista
      if (box.classList.contains('is-open') === show) return;
      box.classList.toggle('is-open', show);
      if (show) renderPanel();
    }

    /* ----- Abrir e fechar ----- */
    const box = h('div', 'mp-editor mp-sprites', title, head, bar, stage, strip, inkRow, h('aside', 'mp-side', grip, tabs, body, foot));
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Editor de sprites');
    const under = () => ['conteudo', 'barra', 'bar-btn'].map((id) => document.getElementById(id)).filter(Boolean);
    const cover = () => under().forEach((node) => { node.inert = node.id === 'conteudo' || !wide.matches; }); // no PC, a barra do site continua à mão
    function close() {
      if (gone) return;
      const left = touched && keepNow();
      gone = true;
      open = null;
      [keeping, playing].forEach(clearTimeout);
      cancelAnimationFrame(waiting);
      saveInks();
      preview.stop();
      grown.disconnect();
      offs.forEach((off) => off());
      under().forEach((node) => { node.inert = false; });
      box.remove();
      if (left) ctx.toast('O desenho ficou guardado. Ele aparece em Continuar quando você for desenhar de novo.');
      if (cameFrom && cameFrom.isConnected) cameFrom.focus({ preventScroll: true });
    }
    async function leave() {
      if (stroke) finish(true);
      if (keepNow() || await ctx.askConfirm({ title: 'Sair sem guardar?', text: 'Não há espaço neste aparelho para o rascunho. O que você desenhou se perde.', ok: 'Sair' })) close();
    }
    const grown = new ResizeObserver(() => { if (fitted) fit(); else held(); draw(); preview.soon(); });

    document.body.append(box);
    cover();
    on(wide, 'change', () => { cover(); renderAll(); });
    on(touch, 'change', renderAll);
    on(canvas, 'pointerdown', down);
    on(canvas, 'pointermove', move);
    on(canvas, ['pointerup', 'pointercancel'], up);
    on(canvas, 'pointerleave', () => { if (!hand) { hover = null; says(); draw(); } });
    on(canvas, 'contextmenu', (ev) => ev.preventDefault());
    [canvas, aimB].forEach((el) => on(el, 'touchmove', (ev) => { if (ev.cancelable) ev.preventDefault(); }, { passive: false })); // sem isto, o navegador segue o embalo do dedo e engole o toque seguinte: Desfazer logo depois de um traço não valia
    let wheel = 0; // quanto a roda já andou desde o último degrau de zoom
    on(canvas, 'wheel', (ev) => {
      ev.preventDefault();
      wheel += ev.deltaY * (ev.deltaMode ? 30 : 1) * (ev.ctrlKey ? 6 : 1); // ctrlKey: pinça no touchpad
      if (Math.abs(wheel) < 50) return;
      const at = placeOf(ev);
      stepZoom(wheel < 0 ? 1 : -1, at.x, at.y);
      wheel = 0;
    }, { passive: false });
    const carriesFiles = (ev) => Array.from(ev.dataTransfer.types).includes('Files');
    on(box, 'dragover', (ev) => { if (!carriesFiles(ev)) return; ev.preventDefault(); ev.dataTransfer.dropEffect = 'copy'; });
    on(box, 'drop', (ev) => { if (!carriesFiles(ev)) return; ev.preventDefault(); const [file] = ev.dataTransfer.files; if (file) run(bring)(file); });
    on(document, 'keydown', keydown);
    on(document, 'keyup', (ev) => { if (ev.key === ' ') { space = false; if (!hand) stage.classList.remove('is-pan'); } });
    on(window, 'hashchange', close);
    on(window, 'pagehide', keepNow);
    grown.observe(stage);
    open = { close, box };

    const start = o.draft || (o.asset ? Object.assign(startOfAsset(o.asset), { asset: o.asset.id }) : o.item ? startOfItem(o.item) : o.mat ? startOfMaterial(o.mat) : blankStart(o.kind || kinds[0], SIDE, SIDE));
    load(start);
    title.focus({ preventScroll: true });
    K.bank.account().then((a) => { palette = Array.from(new Set(palette.concat(a.palette || []))); if (!gone && palette.length) renderInks(); }).catch(() => { /* sem internet: só a paleta do Vortex */ });
    if (o.ask) run(async () => { if (!await remold('O que você vai desenhar?') && !touched) close(); })();
    return open;
  }

  Object.assign(K, { openSprites, redrawn, intoLibrary });
})();
