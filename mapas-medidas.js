/* =====================================================================
   VORTEX | mapas-medidas.js
   As opções de tamanho e de andares em forma de desenho, as mesmas na página Novo mapa
   e no editor: cartões com a forma de cada medida, botões de mais e menos espaço em volta
   da planta, e prédios com um risco para cada andar.
   Só é baixado quando alguém abre a aba Mapas (quem pede é o mapas.js).
   Índice: 1 Planta · 2 Medidas · 3 Mais espaço · 4 Andares
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const ART = window.VORTEX_MAPAS_ARTE;
  const K = window.VORTEX_MAPAS.kit;
  const { ctx, h, run, icon, button, iconButton, field, numberInput, group, ask, metres } = K;

  /* ---------- 1. PLANTA ----------
     Um andar bem pequeno, com a cor de cada piso e parede e a sombra dos móveis. Custa muito menos que desenhar o mapa. */
  function planOf(rows, items) {
    const px = 2; // pixels por casa
    const cv = h('canvas', 'mp-planlet');
    cv.width = rows[0].length * px;
    cv.height = rows.length * px;
    cv.setAttribute('aria-hidden', 'true');
    const c = cv.getContext('2d');
    rows.forEach((line, y) => {
      for (let from = 0, x = 1; x <= line.length; x++) { // casas iguais seguidas saem numa faixa só
        if (line[x] === line[from]) continue;
        const mat = ART.FLOORS[line[from]] || ART.WALLS[line[from]];
        if (mat) { c.fillStyle = mat.color; c.fillRect(from * px, y * px, (x - from) * px, px); }
        from = x;
      }
    });
    c.fillStyle = 'rgba(8, 14, 20, 0.5)';
    (items || []).forEach((it) => { if (it.k === 'obj') { const b = M.boundsOf(it); c.fillRect(b.x * px, b.y * px, b.w * px, b.h * px); } });
    return cv;
  }

  /* ---------- 2. MEDIDAS ---------- */
  const SIZES = [['Sala', 15, 10], ['Pequeno', 20, 15], ['Médio', 30, 20], ['Grande', 40, 30], ['Enorme', 60, 40], ['Quarteirão', 100, 100], ['Distrito', 200, 200]];
  const HEAVY = 10000; // casas num andar a partir das quais avisamos de celular lento
  let mine = []; // medidas guardadas pela pessoa
  // Cartão com a forma da medida. O lado maior cresce com a raiz do tamanho: assim Sala e Distrito cabem no mesmo quadro
  function sizeCard(name, cols, rows, fn) {
    const long = Math.max(cols, rows);
    const side = 13 + 31 * Math.sqrt(long / M.MAX_SIDE);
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

  /* ---------- 4. ANDARES ----------
     Um predinho para cada quantidade, de o.from a o.to, com um risco por andar. o.down: os andares descem do chão. */
  function floorCards(label, value, o, fn) {
    const box = h('div', 'mp-floorcards' + (o.down ? ' mp-floorcards--down' : ''), ...Array.from({ length: o.to - o.from + 1 }, (_, i) => {
      const n = o.from + i;
      const b = button(h('span', 'mp-floorcard__box', ...Array.from({ length: n }, () => h('i', ''))), 'mp-floorcard', () => { Array.from(box.children).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); return fn(n); });
      b.append(h('strong', '', String(n)));
      b.setAttribute('aria-label', n ? ctx.plural(n, o.one || 'andar', o.many || 'andares') : 'Nenhum');
      b.setAttribute('aria-pressed', String(n === value));
      return b;
    }));
    box.style.setProperty('--n', o.to - o.from + 1);
    return group(label, box, o.hint);
  }

  Object.assign(K, { planOf, sizePicker, anchorPicker, shiftFor, sidePicker, floorCards });
})();
