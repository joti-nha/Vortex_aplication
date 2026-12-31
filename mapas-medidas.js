/* =====================================================================
   VORTEX | mapas-medidas.js
   As opções de tamanho em forma de desenho e as duas formas de mostrar andares, as mesmas na
   página Novo mapa e no editor: cartões com a forma de cada medida, botões de mais e menos
   espaço em volta da planta, a linha de cada andar com a planta dele e a pilha no canto do desenho.
   Só é baixado quando alguém abre a aba Mapas (quem pede é o mapas.js).
   Índice: 1 Planta · 2 Medidas · 3 Mais espaço · 4 Andares
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const ART = window.VORTEX_MAPAS_ARTE;
  const K = window.VORTEX_MAPAS.kit;
  const { h, run, same, icon, button, iconButton, field, numberInput, group, ask, metres } = K;

  /* ---------- 1. PLANTA ----------
     Um andar bem pequeno, com a cor de cada piso e parede e a sombra dos móveis. Custa muito menos que desenhar o mapa.
     box: só este pedaço, { x, y, w, h } em casas. frames: as molduras dos blocos, que aparecem mesmo vazias */
  function planOf(rows, items, box, frames) {
    const q = box || { x: 0, y: 0, w: rows[0].length, h: rows.length };
    const px = Math.min(2, 600 / Math.max(q.w, q.h)); // pixels por casa
    const cv = h('canvas', 'mp-planlet');
    cv.width = Math.ceil(q.w * px);
    cv.height = Math.ceil(q.h * px);
    cv.setAttribute('aria-hidden', 'true');
    const c = cv.getContext('2d');
    c.scale(px, px);
    c.translate(-q.x, -q.y);
    c.fillStyle = 'rgba(150, 175, 200, 0.16)';
    (frames || []).forEach((b) => c.fillRect(b.x, b.y, b.w, b.h));
    const p = M.paintedIn(rows);
    const [x0, x1] = p ? [Math.max(q.x, p.x0), Math.min(q.x + q.w, p.x1)] : [0, 0];
    for (let y = p ? Math.max(q.y, p.y0) : 0; p && y < Math.min(q.y + q.h, p.y1); y++) {
      const line = rows[y];
      for (let from = x0, x = x0 + 1; x <= x1; x++) { // casas iguais seguidas saem numa faixa só
        if (x < x1 && line[x] === line[from]) continue;
        const mat = ART.FLOORS[line[from]] || ART.WALLS[line[from]];
        if (mat) { c.fillStyle = mat.color; c.fillRect(from, y, x - from, 1); }
        from = x;
      }
    }
    c.fillStyle = 'rgba(8, 14, 20, 0.5)';
    (items || []).forEach((it) => { if (it.k === 'obj') { const b = M.boundsOf(it); c.fillRect(b.x, b.y, b.w, b.h); } });
    return cv;
  }

  /* ---------- 2. MEDIDAS ---------- */
  const SIZES = [['Sala', 15, 10], ['Pequeno', 20, 15], ['Médio', 30, 20], ['Grande', 40, 30], ['Enorme', 60, 40], ['Quarteirão', 100, 100], ['Distrito', 200, 200]];
  const HEAVY = 10000; // casas num andar a partir das quais avisamos de celular lento
  let mine = []; // medidas guardadas pela pessoa
  // Cartão com a forma da medida. O lado maior cresce com a raiz do tamanho: assim Sala e Distrito cabem no mesmo quadro
  function sizeCard(name, cols, rows, fn) {
    const long = Math.max(cols, rows);
    const side = 13 + 31 * Math.sqrt(Math.min(1, long / M.MAX_SIDE));
    const shape = h('span', 'mp-sizecard__shape');
    shape.style.width = Math.round((side * cols) / long) + 'px';
    shape.style.height = Math.round((side * rows) / long) + 'px';
    const b = button(h('span', 'mp-sizecard__box', shape), 'mp-sizecard', fn);
    b.append(h('strong', '', name), h('small', '', cols + ' × ' + rows));
    b.dataset.size = cols + ',' + rows;
    return b;
  }
  /* Cartões de medida e os campos Largura e Altura. Escreve em v.cols e v.rows e chama o.changed().
     Devolve { node, sync }: sync() mostra de novo o que está em v, quando a medida mudou por outro caminho. o:
       unit      metros por casa
       sizes     [[nome, colunas, linhas]] no lugar das medidas comuns; aí as da pessoa não entram
       min, max  lado menor e maior
       late      só avisa quando a pessoa termina de escrever, e não a cada tecla */
  function sizePicker(v, o) {
    const [min, max] = [o.min || M.MIN_SIDE, o.max || M.MAX_SIDE];
    const out = h('output', 'mp-size__m');
    const warn = h('p', 'field__hint');
    const inputs = ['cols', 'rows'].map((key) => {
      const i = numberInput(v[key], min, max, 1, (n) => use({ [key]: Math.round(n) }));
      if (!o.late) i.addEventListener('input', () => { const n = Number(i.value); if (n >= min && n <= max && n % 1 === 0) use({ [key]: n }, i); });
      return i;
    });
    // Os cartões ficam os mesmos enquanto a medida muda: trocá-los ao sair do campo engoliria o clique que tirou o foco dele
    const cards = h('div', 'mp-sizecards', ...(o.sizes || SIZES).map(([name, cols, rows]) => sizeCard(name, cols, rows, () => use({ cols, rows }))));
    const own = h('div', 'mp-sizecards');
    const keep = button(h('span', 'mp-sizecard__box', icon('plus')), 'mp-sizecard mp-sizecard--new', async () => {
      const { cols, rows } = v;
      const r = await ask('Guardar ' + cols + ' × ' + rows, [{ key: 'name', label: 'Nome da medida', value: '', required: true, max: 40 }], 'Guardar');
      if (!r) return;
      await K.bank.saveAccount((a) => ({ sizes: (a.sizes || []).concat({ name: r.name, cols, rows }).slice(-40) }));
      await load();
    });
    keep.append(h('strong', '', 'Guardar esta'));
    function use(patch, typing) { // typing: o campo em que a pessoa está escrevendo
      Object.assign(v, patch);
      paint(typing);
      o.changed();
    }
    function paint(typing) {
      if (inputs[0] !== typing) inputs[0].value = v.cols;
      if (inputs[1] !== typing) inputs[1].value = v.rows;
      out.textContent = '= ' + metres(v.cols, o.unit) + ' × ' + metres(v.rows, o.unit) + ' m';
      warn.textContent = v.cols * v.rows >= HEAVY ? 'Mapa muito grande. No PC corre bem; em celular mais simples pode demorar para desenhar.' : '';
      [cards, own].forEach((box) => box.querySelectorAll('[data-size]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.size === v.cols + ',' + v.rows))));
    }
    function fill() {
      own.replaceChildren(...mine.map((x) => h('span', 'mp-sizebox', sizeCard(x.name, x.cols, x.rows, () => use({ cols: x.cols, rows: x.rows })),
        iconButton('close', 'Apagar a medida ' + x.name, async () => { await K.bank.saveAccount((a) => ({ sizes: (a.sizes || []).filter((y) => !K.same(y, x)) })); return load(); }))), keep);
      paint(document.activeElement);
    }
    async function load() { mine = (await K.bank.account()).sizes || []; fill(); }
    fill();
    if (!o.sizes) run(load)();
    const node = h('div', 'mp-form', group('Tamanho', cards),
      h('div', 'mp-size', field('Largura', inputs[0]), h('span', 'mp-size__x', '×'), field('Altura', inputs[1]), out), warn,
      !o.sizes && group('Suas medidas', own));
    return { node, sync: () => paint() };
  }

  // De que lado o mapa cresce: a parte do desenho que fica parada, de 0 a 8
  const ANCHORS = ['Canto de cima à esquerda', 'Em cima, no meio', 'Canto de cima à direita', 'À esquerda, no meio', 'No centro', 'À direita, no meio', 'Canto de baixo à esquerda', 'Embaixo, no meio', 'Canto de baixo à direita'];
  const shiftFor = (from, to, at) => ({ dx: Math.round(((to.cols - from.cols) * (at % 3)) / 2), dy: Math.round(((to.rows - from.rows) * Math.floor(at / 3)) / 2) });
  function anchorPicker(value, fn) {
    const box = h('div', 'mp-nine', ...ANCHORS.map((text, i) => {
      const b = button(icon(i === 4 ? 'circle' : 'up'), 'mp-nine__at', () => { Array.from(box.children).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); fn(i); });
      if (i !== 4) b.firstChild.style.rotate = [-45, 0, 45, -90, 0, 90, -135, 180, 135][i] + 'deg';
      b.title = text;
      b.setAttribute('aria-label', text);
      b.setAttribute('aria-pressed', String(i === value));
      return b;
    }));
    return box;
  }

  /* ---------- 3. MAIS ESPAÇO ----------
     A planta no meio e, em cada lado, um botão que põe casas ali e outro que tira. fn(lado, 1 ou -1); sides: quais lados. */
  const SIDES = { t: 'em cima', l: 'à esquerda', r: 'à direita', b: 'embaixo' };
  function sidePicker(plan, fn, sides) {
    return h('div', 'mp-grow', ...(sides || Object.keys(SIDES)).map((side) => h('div', 'mp-grow__side mp-grow__side--' + side,
      iconButton('plus', 'Mais espaço ' + SIDES[side], () => fn(side, 1)), iconButton('minus', 'Menos espaço ' + SIDES[side], () => fn(side, -1)))), h('div', 'mp-grow__plan', plan));
  }

  // Botão de ação de um painel: o desenho em cima e o nome embaixo
  function actButton(look, text, title, fn, off) {
    const b = button(icon(look), 'mp-way', fn);
    b.append(h('span', '', text));
    b.title = title;
    b.disabled = Boolean(off);
    return b;
  }

  /* ---------- 4. ANDARES ----------
     Um andar na lista, como a linha de uma camada. o: { name, note, plan: planta pequena, on: é o escolhido, off: está escondido,
     pick: o que o clique faz (sem ele, a linha só mostra), before e after: botões de cada lado } */
  function floorRow(o) {
    const main = o.pick ? button('', 'mp-flr__main', o.pick) : h('div', 'mp-flr__main');
    main.append(h('span', 'mp-flr__plan', o.plan), h('span', 'mp-flr__text', h('strong', '', o.name), o.note ? h('small', '', o.note) : null));
    if (o.pick) main.setAttribute('aria-pressed', String(Boolean(o.on)));
    return h('li', 'mp-flr' + (o.on ? ' is-on' : '') + (o.off ? ' is-off' : ''), ...(o.before || []), main, ...(o.after || []));
  }

  /* Arrastar uma linha de uma lista pelo pegador dela. o: { ev: o pointerdown, handle: o pegador, row: a linha, list, slots(): as vagas, [{ y, ... }] em pixels da
     tela, over(vaga): a que está valendo, begin(), end(vaga, ou null se a pessoa desistiu) }. Vale a vaga mais perto do ponteiro */
  function dragRow(o) {
    const { ev, handle, row: own, list } = o;
    if (ev.button) return;
    ev.preventDefault();
    const scroller = list.parentNode;
    const line = h('div', 'mp-drop');
    const from = ev.clientY;
    let y = from;
    let at = null;
    let live = true;
    let going = false;
    const aim = () => {
      at = o.slots().sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y))[0];
      line.style.top = at.y - list.getBoundingClientRect().top + 'px';
      if (o.over) o.over(at);
    };
    const roll = () => { // perto da beira, a lista corre sozinha
      if (!live) return;
      const q = scroller.getBoundingClientRect();
      const push = y < q.top + 40 ? -7 : y > q.bottom - 40 ? 7 : 0;
      if (push) { scroller.scrollTop += push; aim(); }
      requestAnimationFrame(roll);
    };
    const move = (e) => {
      y = e.clientY;
      if (!going && Math.abs(y - from) < 5) return;
      if (!going) { going = true; o.begin(); own.classList.add('is-dragging'); list.append(line); roll(); }
      aim();
    };
    const end = (e) => {
      live = false;
      handle.removeEventListener('pointermove', move);
      ['pointerup', 'pointercancel'].forEach((type) => handle.removeEventListener(type, end));
      if (going) o.end(e.type === 'pointerup' ? at : null);
    };
    handle.setPointerCapture(ev.pointerId);
    handle.addEventListener('pointermove', move);
    ['pointerup', 'pointercancel'].forEach((type) => handle.addEventListener(type, end));
  }
  // O pegador de uma linha: arrasta com o ponteiro, e as setas para cima e para baixo fazem o mesmo. step(1 para cima ou -1)
  function rowGrip(name, start, step) {
    const b = h('span', 'mp-flr__grip', icon('grip'));
    b.tabIndex = 0;
    b.setAttribute('role', 'button');
    b.setAttribute('aria-label', 'Mudar ' + name + ' de lugar: arraste, ou use as setas para cima e para baixo');
    b.title = 'Arraste para mudar de lugar';
    b.addEventListener('pointerdown', (ev) => start(ev, b));
    b.addEventListener('keydown', (ev) => {
      const dir = { ArrowUp: 1, ArrowDown: -1 }[ev.key];
      if (!dir) return;
      ev.preventDefault();
      ev.stopPropagation();
      step(dir);
    });
    return b;
  }

  /* Os andares empilhados num canto do desenho, para trocar o que se vê. show(lista, escolhido) só refaz os botões quando a lista
     muda. lista: [{ id, name, mark }], do mais baixo ao mais alto; mark é o que o olho ao lado do nome quer dizer */
  function levelStack(label, pick) {
    const node = h('div', 'mp-levels');
    let now = [];
    node.setAttribute('role', 'group');
    node.setAttribute('aria-label', label);
    function show(list, value) {
      if (!same(list, now)) {
        now = list;
        node.replaceChildren(...list.map((q) => {
          const b = button(h('span', '', q.name), 'mp-levels__one', () => pick(q.id));
          b.dataset.order = q.id;
          if (q.mark) { b.append(icon('eye')); b.title = q.mark; }
          return b;
        }).reverse());
      }
      Array.from(node.children).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.order === String(value))));
    }
    return { node, show };
  }

  Object.assign(K, { planOf, sizes: SIZES, sizeCard, sizePicker, anchorPicker, shiftFor, sidePicker, actButton, floorRow, dragRow, rowGrip, levelStack });
})();
