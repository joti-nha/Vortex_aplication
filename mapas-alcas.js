/* =====================================================================
   VORTEX | mapas-alcas.js
   Aumentar e girar uma peça sem trocar o desenho dela. Ampliada (scale), ela é a mesma figura, maior; girada com a mão (keep),
   é a mesma figura, virada. Quem pinta as duas é o mapas-motor.js. Aqui ficam as contas, os quadros Tamanho e Direção, iguais no
   painel, na biblioteca e no menu do botão direito, e as alças em volta da peça escolhida, com as setas do que cada uma faz.
   Só é baixado quando alguém abre a aba Mapas (quem pede é o mapas.js).
   Índice: 1 Tamanho · 2 Direção · 3 Os quadros · 4 As alças
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const { SIDE } = window.VORTEX_MAPAS_ARTE;
  const K = window.VORTEX_MAPAS.kit;
  const { h, icon, button, iconButton, group, field, slider, check, tiles } = K;
  const { clamp } = M;
  const near = (v, step) => Math.round(v / step) * step;
  const exact = (v) => Math.round(v * 1e4) / 1e4;
  const radians = (deg) => ((deg || 0) * Math.PI) / 180;
  const defOf = (it) => M.defOf(it) || {};
  // Token, objeto, escada e o que mais fica no chão. Numa porta de parede quem manda no tamanho e no lado é a parede, a não ser que ela esteja solta da grade
  const resizes = (it) => it.k === 'token' || it.k === 'obj' || (it.k === 'door' && (!defOf(it).wall || Boolean(it.loose)));

  /* ---------- 1. TAMANHO ---------- */
  const TIMES = [0.5, 1, 1.5, 2, 3, 4]; // quantas vezes o tamanho original
  const SIDES = [0.5, 1, 2, 3, 4, 6]; // uma imagem não tem tamanho original: conta o lado maior dela, em casas
  const [SMALLEST, LARGEST] = [0.25, 40]; // o lado maior de uma peça, em casas
  const PART = { 0.25: '¼', 0.5: '½', 0.75: '¾' };
  function short(v) { // 1,5 vira 1½
    const whole = Math.floor(v);
    const part = PART[exact(v - whole)];
    return part ? (whole || '') + part : String(Math.round(v * 100) / 100).replace('.', ',');
  }
  // O tamanho em que a peça é desenhada, antes de ampliar. A que sairia repetida (quatro caixas) passa a ser uma só
  function baseOf(it) {
    const d = M.defOf(it);
    if (!d) return [it.w, it.h];
    const [w, hh] = M.drawnOf(it);
    return d.many && w * d.h === hh * d.w ? [d.w, d.h] : [w, hh];
  }
  // O que muda na peça para o lado maior dela ter side casas
  function grown(it, side) {
    if (it.k === 'token') return { size: side };
    const [w, hh] = baseOf(it);
    const times = Math.round((side / Math.max(w, hh)) * 1e6) / 1e6;
    return Object.assign({ w: exact(w * times), h: exact(hh * times) }, M.defOf(it) && { scale: times === 1 ? undefined : times });
  }
  // Os tamanhos que se escolhem com um toque: [{ side: o lado maior, name: em casas, text: curto, patch: o que muda, on: é o de agora }]
  function sizesOf(it) {
    const sides = it.k === 'token' ? K.SIZES : M.defOf(it) ? TIMES.map((n) => n * Math.max(...baseOf(it))) : SIDES;
    return sides.map((side, i) => {
      const patch = grown(it, side);
      return { side, patch, text: M.defOf(it) ? short(TIMES[i]) + '×' : short(side), name: (it.k === 'token' ? [side, side] : [patch.w, patch.h]).map(short).join(' × '), on: it.k === 'token' ? (it.size || 1) === side : it.w === patch.w && it.h === patch.h && it.scale === patch.scale };
    });
  }
  const leastOf = (it) => 0.5 * Math.max(1, it.scale || 1); // até onde uma peça encolhe de um lado só
  const sideOf = (it) => (it.k === 'token' ? [it.size || 1, it.size || 1] : [it.w, it.h]); // sem contar o giro
  /* A mudança de tamanho com o lugar em que a peça fica. from: o lado para onde ela cresce, no sentido dela; o oposto não sai do lugar.
     [1, 1] é o canto de baixo à direita, e [0, 0], por igual em volta do meio */
  function growTo(it, patch, [sx, sy]) {
    const [was, now] = [it, Object.assign({}, it, patch)].map(sideOf);
    const a = it.k === 'token' ? 0 : radians(it.rot);
    const [dx, dy] = [(sx * (now[0] - was[0])) / 2, (sy * (now[1] - was[1])) / 2];
    return dx || dy ? Object.assign({}, patch, { x: exact(it.x + dx * Math.cos(a) - dy * Math.sin(a)), y: exact(it.y + dx * Math.sin(a) + dy * Math.cos(a)) }) : patch;
  }
  // Para uma peça reta crescer para a direita e para baixo na tela, e continuar alinhada às casas
  function alongGrid(it) {
    if (it.k === 'token') return [1, 1];
    const turn = (it.rot || 0) / 90;
    return turn % 1 ? [0, 0] : [[1, 1], [1, -1], [-1, -1], [-1, 1]][turn % 4];
  }

  /* ---------- 2. DIREÇÃO ----------
     Uma peça do Acervo ou um token em rot 0 está de frente para baixo; uma imagem está de pé, e o que aponta é o lado de cima. */
  const WAYS = [ // na ordem do quadro: de cima para baixo e da esquerda para a direita
    [-1, -1, 'Para cima e para a esquerda'], [0, -1, 'Para cima'], [1, -1, 'Para cima e para a direita'], [-1, 0, 'Para a esquerda'], null, [1, 0, 'Para a direita'],
    [-1, 1, 'Para baixo e para a esquerda'], [0, 1, 'Para baixo'], [1, 1, 'Para baixo e para a direita']
  ];
  const stands = (it) => it.k === 'obj' && !M.defOf(it);
  const turnTo = (it, [dx, dy]) => (M.facing(dx, dy) + (stands(it) ? 180 : 0)) % 360;
  const keeps = (it) => Boolean(M.defOf(it)) && resizes(it);
  // Antes de girar com a mão, a peça guarda para que lado o desenho dela estava virado: ele vai junto, com a luz e as sombras que tinha
  const held = (it) => (keeps(it) && it.keep === undefined ? { keep: (((Math.round((it.rot || 0) / 90) % 4) + 4) % 4) + (it.flip ? 4 : 0) } : {});
  const ready = (it) => (K.keepArt.on() ? held(it) : {});
  const turned = (it, rot) => Object.assign(ready(it), { rot: exact(((rot % 360) + 360) % 360) });
  const mirrored = (it, down) => Object.assign(ready(it), { rot: ((down ? 540 : 360) - (it.rot || 0)) % 360, flip: !it.flip }); // down: de cima para baixo

  /* ---------- 3. OS QUADROS ----------
     o é o que o itemForm recebe. fit(peça, mudança) devolve a mudança de tamanho com o lugar em que a peça fica, quando ela está num mapa */
  const GROWN = [15, 20, 25, 31, 37, 44]; // lado do desenho em cada opção, em pixels. Cresce menos que a peça, para a menor ainda ser vista
  // Barra com o valor escrito ao lado do nome, que muda enquanto ela corre
  function bar(name, value, [min, max, step], say, live, save) {
    const out = h('output', 'mp-told', say(value));
    const input = slider(value, min, max, step, (v) => { out.textContent = say(v); live(v); }, save);
    const node = field(name + ' ', input);
    node.querySelector('label').append(out);
    return node;
  }
  function sizeForm(it, o) {
    const fit = o.fit || ((_, patch) => patch);
    const list = sizesOf(it);
    const thumb = (x, i) => (it.k === 'token' ? K.footprint([x.side, x.side]) : K.itemThumb(it, GROWN[i]));
    const d = defOf(it);
    const ways = d.long === 'xy' && d.h > d.w ? 'yx' : d.long || ''; // o comprimento é o lado maior da peça: o de uma escada vai de cima a baixo
    return [
      group('Tamanho', tiles(list.map((x, i) => ({ id: i, name: x.name, thumb: () => thumb(x, i) })), list.findIndex((x) => x.on), (i) => o.change((now) => fit(now, sizesOf(now)[i].patch)), 'mp-tiles--six'),
        it.k !== 'token' && 'Ocupa ' + K.sizeText(it.w, it.h, o.unit)),
      ...Array.from(ways).map((way, i) => { // estica sem repetir nada
        const key = way === 'x' ? 'w' : 'h';
        return bar(i ? 'Largura' : 'Comprimento', it[key], [leastOf(it), Math.max(12, it[key]), 0.5], (v) => short(v) + (v > 1 ? ' casas' : ' casa'), (v) => o.preview(fit(it, { [key]: v })), (v) => o.change((now) => fit(now, { [key]: v })));
      })
    ];
  }
  function compass(it, fn) {
    return h('div', 'mp-nine', ...WAYS.map((way) => {
      if (!way) return h('span', 'mp-nine__me', K.itemThumb(it, 34));
      const b = button(icon('arrow'), 'mp-nine__at', () => fn(way));
      b.firstChild.style.rotate = (Math.atan2(way[1], way[0]) * 180) / Math.PI + 90 + 'deg';
      b.title = way[2];
      b.setAttribute('aria-label', way[2]);
      b.setAttribute('aria-pressed', String(turnTo(it, way) === (it.rot || 0)));
      return b;
    }));
  }
  function turnForm(it, o) {
    const set = (make) => () => o.change(make);
    const quarter = (n) => (now) => turned(now, (now.rot || 0) + n);
    const act = (look, text, make, cls) => { const b = iconButton(look, text, set(make)); if (cls) b.classList.add(cls); return b; };
    const box = group('Direção', h('div', 'mp-compass', compass(it, (way) => o.change((now) => turned(now, turnTo(now, way)))), h('div', 'mp-compass__acts',
        act('rotate', 'Girar 90° para a esquerda', quarter(-90), 'mp-compass__left'), act('rotate', 'Girar 90° para a direita', quarter(90)),
        act('flip', 'Espelhar para os lados', (now) => mirrored(now)), act('flip', 'Espelhar de cima para baixo', (now) => mirrored(now, true), 'mp-compass__down'))));
    box.classList.add('mp-facing');
    return [
      box,
      bar('Giro', Math.round(it.rot || 0), [0, 355, 5], (v) => v + '°', (v) => o.preview(turned(it, v)), (v) => o.change((now) => turned(now, v))),
      keeps(it) && check('Girar sem mudar o desenho', it.keep !== undefined || K.keepArt.on(), (on) => { K.keepArt.set(on); o.change((now) => (on ? held(now) : { keep: undefined })); })
    ].filter(Boolean);
  }

  /* ---------- 4. AS ALÇAS ----------
     Ficam do lado de fora da moldura, para não taparem a peça: girar, em cima; aumentar, no canto; esticar, nos lados. A que cairia fora
     da tela passa para o lado oposto. Cada uma é { id, at: de que lado da peça ela está, x, y em casas, turn: para onde é o lado de fora }.
     ed: o que o editor empresta: { view(): { x, y, s }, open(): a parte livre da tela, { l, t, r, b } em pixels, loose(peça): ela não encaixa na grade,
     label(c, px, texto, x, y, alinhamento) } */
  const SPOTS = { rot: [[0, -1], [0, 1]], size: [[1, 1], [-1, 1], [1, -1], [-1, -1]], x: [[1, 0], [-1, 0]], y: [[0, 1], [0, -1]], reach: [[1, 0], [-1, 0], [0, 1], [0, -1]] };
  const SAYS = { rot: 'Girar', size: 'Arraste para aumentar', x: 'Arraste para esticar', y: 'Arraste para esticar', reach: 'Arraste para mudar o alcance' };
  const CURSORS = ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'];
  const INK = '#17131c';
  const finger = window.matchMedia('(pointer: coarse)');
  let turnCursor = '';
  function cursorOf(q) {
    if (q.id !== 'rot') return CURSORS[((Math.round(q.turn / 45) % 4) + 4) % 4];
    if (!turnCursor) {
      const line = (color, width) => '<path d="' + icon('rotate').firstChild.getAttribute('d') + '" stroke="' + color + '" stroke-width="' + width + '"/>';
      turnCursor = 'url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none" stroke-linecap="round" stroke-linejoin="round">' + line('#fff', 5) + line('#000', 2) + '</svg>') + '") 12 12, grab';
    }
    return turnCursor;
  }
  // As setas, com o lado de fora da peça para a direita. r: até onde vão, em pixels
  function head(c, x, y, turn) {
    [2.5, -2.5].forEach((a) => { c.moveTo(x, y); c.lineTo(x + 4 * Math.cos(turn + a), y + 4 * Math.sin(turn + a)); });
  }
  function pushArrow(c, r) {
    c.moveTo(-r, 0); c.lineTo(r, 0);
    head(c, r, 0, 0); head(c, -r, 0, Math.PI);
  }
  function turnArrow(c, r) { // um arco com seta nas duas pontas: gira para os dois lados
    const [a, x] = [1.75, -r * 0.35];
    c.moveTo(x + r * Math.cos(-a), r * Math.sin(-a)); c.arc(x, 0, r, -a, a);
    head(c, x + r * Math.cos(a), r * Math.sin(a), a + Math.PI / 2 - 0.25); head(c, x + r * Math.cos(-a), r * Math.sin(-a), -a - Math.PI / 2 + 0.25);
  }

  // Uma alça: o disco com a seta. q: { id, x, y, turn }; r: o raio, em pixels; lit: acesa
  function knob(c, px, q, r, lit, accent) {
    c.save();
    c.translate(q.x, q.y);
    c.scale(px, px);
    c.rotate(radians(q.turn));
    c.lineWidth = 2;
    c.beginPath(); c.arc(0, 0, r, 0, 7);
    c.fillStyle = lit ? accent : '#ffffff'; c.fill();
    c.strokeStyle = accent; c.stroke();
    c.lineCap = c.lineJoin = 'round';
    c.strokeStyle = INK;
    c.beginPath(); (q.id === 'rot' ? turnArrow : pushArrow)(c, r * 0.6); c.stroke();
    c.restore();
  }

  function createHandles(ed) {
    const radius = () => (finger.matches ? 15 : 11); // em pixels
    const gap = (id) => { const r = radius(); return { rot: r + 16, size: r * 0.72 + 3, x: r + 4, y: r + 4, reach: r + 2 }[id]; }; // da moldura ao meio da alça
    const halfOf = (it) => (it.k === 'token' ? [M.tokenRadius(it), M.tokenRadius(it)] : it.r ? [it.r, it.r] : [it.w / 2, it.h / 2]);
    const angleOf = (it, id) => (it.r || (it.k === 'token' && id !== 'rot') ? 0 : radians(it.rot)); // a moldura de um token não gira com ele
    function spot(it, id, at) {
      const a = angleOf(it, id);
      const [x, y] = halfOf(it).map((v, i) => at[i] * (v + gap(id) / ed.view().s));
      return { id, at, x: it.x + x * Math.cos(a) - y * Math.sin(a), y: it.y + x * Math.sin(a) + y * Math.cos(a), turn: ((a + Math.atan2(at[1], at[0])) * 180) / Math.PI };
    }
    const seen = (q) => { const [v, e, r] = [ed.view(), ed.open(), radius()]; const [x, y] = [v.x + q.x * v.s, v.y + q.y * v.s]; return x - r > e.l && x + r < e.r && y - r > e.t && y + r < e.b; };
    function listOf(it) {
      const r = radius();
      const [w, hh] = halfOf(it).map((v) => v * ed.view().s);
      const ids = it.k === 'circle' || it.k === 'light' ? ['reach'] : it.k === 'rect' ? ['size'] : resizes(it) ? ['rot', 'size', ...(defOf(it).long || '')] : [];
      const fits = { // com a peça pequena na tela, quem quer arrastar pegaria a alça; e na estreita, a do lado ficaria em cima da do canto
        rot: M.turns(it), size: Math.max(w, hh) >= (finger.matches ? 9 : 4), x: hh >= r * 1.05, y: w >= r * 1.05, reach: true
      };
      return ids.filter((id) => fits[id]).map((id) => { const all = SPOTS[id].map((at) => spot(it, id, at)); return all.find(seen) || all[0]; });
    }
    // O lugar que uma peça toma na tela, em pixels: { l, t, r, b }, e o meio dela, x e y. held: com as alças em volta
    function extent(it, held) {
      const { x, y, s } = ed.view();
      const b = M.boundsOf(it);
      const q = { l: x + b.x * s, t: y + b.y * s, r: x + (b.x + b.w) * s, b: y + (b.y + b.h) * s, x: x + it.x * s, y: y + it.y * s };
      (held ? listOf(it) : []).forEach((k) => {
        const [u, v, r] = [x + k.x * s, y + k.y * s, radius()];
        Object.assign(q, { l: Math.min(q.l, u - r), t: Math.min(q.t, v - r), r: Math.max(q.r, u + r), b: Math.max(q.b, v + r) });
      });
      return q;
    }
    function beyond(it, p) { // a que distância da peça o ponto está, em casas. Dentro dela, 0
      const a = -angleOf(it);
      const [dx, dy] = [p.x - it.x, p.y - it.y];
      const [w, hh] = it.k === 'light' ? [0.4, 0.4] : halfOf(it);
      return Math.hypot(Math.max(0, Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) - w), Math.max(0, Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) - hh));
    }
    // A alça embaixo do ponteiro. Entre ela e a peça, vale a que está mais perto dele
    function pick(it, p, touch) {
      const { s } = ed.view();
      const far = (q) => Math.max(0, Math.hypot(q.x - p.x, q.y - p.y) * s - radius());
      const best = listOf(it).sort((a, b) => far(a) - far(b))[0];
      return best && far(best) <= Math.min(touch ? 9 : 3, beyond(it, p) * s) ? best : null;
    }

    const bearing = (it, p) => Math.atan2(p.y - it.y, p.x - it.x);
    // O arrasto começa: guarda onde a mão pegou, para a peça não pular
    const grab = (it, q, p) => ({ type: 'handle', handle: q.id, at: q.at, item: it, start: p, off: { x: q.x - p.x, y: q.y - p.y }, from: bearing(it, p) });
    // O que muda na peça com o ponteiro em p
    function pull(g, p) {
      const it = g.item;
      const loose = ed.loose(it);
      if (g.handle === 'rot') return turned(it, near((it.rot || 0) + ((bearing(it, p) - g.from) * 180) / Math.PI, loose ? 1 : it.k === 'token' ? 45 : 15));
      const out = gap(g.handle) / ed.view().s;
      const step = loose ? 1 / SIDE : 0.5;
      const [dx, dy] = [p.x + g.off.x - it.x, p.y + g.off.y - it.y];
      if (g.handle === 'reach') return { r: clamp(near(Math.hypot(dx, dy) - out, step), 0.5, 50) };
      const a = angleOf(it);
      const [x, y] = [(dx * Math.cos(a) + dy * Math.sin(a)) * g.at[0] - out, (dy * Math.cos(a) - dx * Math.sin(a)) * g.at[1] - out]; // do meio até a moldura, no sentido da peça
      if (it.k === 'token') { // o círculo dele vai até 0,45 da casa
        const size = it.size || 1;
        const next = clamp(Math.round(loose ? (x + y) / 0.9 : ((x + y) / 2 + size / 2) / 0.95), 1, K.SIZES[K.SIZES.length - 1]);
        return growTo(it, { size: next }, loose ? [0, 0] : g.at);
      }
      const [w, hh] = [x + it.w / 2, y + it.h / 2];
      let patch;
      if (g.handle === 'x') patch = { w: clamp(near(w, step), leastOf(it), LARGEST) };
      else if (g.handle === 'y') patch = { h: clamp(near(hh, step), leastOf(it), LARGEST) };
      else if (it.k === 'rect') patch = { w: clamp(near(w, step), step, 200), h: clamp(near(hh, step), step, 200) };
      else patch = grown(it, clamp(near(((w * it.w + hh * it.h) / (it.w * it.w + it.h * it.h)) * Math.max(it.w, it.h), step), loose ? SMALLEST : step, LARGEST));
      return growTo(it, patch, g.at);
    }

    // g: o arrasto de uma alça, se há um. hot: a alça embaixo do mouse
    function paint(c, it, g, hot, accent) {
      const px = 1 / ed.view().s;
      const now = g && spot(it, g.handle, g.at);
      if (now && now.id === 'rot') dial(c, it, now, px, accent);
      (now ? [now] : listOf(it)).forEach((q) => {
        const r = radius();
        c.lineWidth = 2 * px;
        c.strokeStyle = accent;
        if (q.id === 'rot' && !now) { // o cabo, da moldura até a alça
          const a = radians(q.turn);
          c.beginPath(); c.moveTo(q.x - (gap('rot') - 2) * px * Math.cos(a), q.y - (gap('rot') - 2) * px * Math.sin(a)); c.lineTo(q.x, q.y); c.stroke();
        }
        knob(c, px, q, r, Boolean(now) || q.id === hot, accent);
        if (q.id === hot && !now) name(c, q, r, px);
      });
      if (now) tell(c, it, now, px);
    }
    function name(c, q, r, px) { // o que a alça faz, do lado de fora dela. Sem espaço ali, o nome vai para o lado de dentro
      const [x, y] = [Math.cos(radians(q.turn)), Math.sin(radians(q.turn))];
      const [v, e, room] = [ed.view(), ed.open(), 240];
      const at = v.x + q.x * v.s;
      const out = Math.abs(x) < 0.3 ? 0 : Math.sign(x);
      const way = out > 0 && at + room > e.r ? -1 : out < 0 && at - room < e.l ? 1 : out;
      const side = way === out && Math.abs(y) < 0.3; // a do lado tem o nome na mesma altura; as outras, em cima ou embaixo
      ed.label(c, px, SAYS[q.id], q.x + (side ? way * (r + 8) : 0) * px, q.y + (side ? 19 : y > 0.3 ? r + 34 : -r + 6) * px, ['right', 'center', 'left'][way + 1]);
    }
    // Girando: um anel com as oito direções e, acesa, a seta de para onde a peça está virada
    function dial(c, it, q, px, accent) {
      const r = Math.hypot(q.x - it.x, q.y - it.y);
      const face = radians((it.rot || 0) + (stands(it) ? -90 : 90));
      const tip = (turn, size, color) => {
        c.save();
        c.rotate(turn);
        c.translate(r, 0);
        c.scale(size * px, size * px);
        c.beginPath(); c.moveTo(-4, -6); c.lineTo(6, 0); c.lineTo(-4, 6); c.closePath();
        c.lineWidth = 3; c.lineJoin = 'round'; c.strokeStyle = INK; c.stroke();
        c.fillStyle = color; c.fill();
        c.restore();
      };
      c.save();
      c.translate(it.x, it.y);
      c.beginPath(); c.arc(0, 0, r, 0, 7);
      c.strokeStyle = 'rgba(5,8,14,0.55)'; c.lineWidth = 4 * px; c.stroke();
      c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 1.5 * px; c.stroke();
      for (let i = 0; i < 8; i++) tip((i * Math.PI) / 4, 1, '#ffffff');
      c.beginPath(); c.moveTo(0, 0); c.lineTo(r * Math.cos(face), r * Math.sin(face));
      c.strokeStyle = INK; c.lineWidth = 5 * px; c.stroke();
      c.strokeStyle = accent; c.lineWidth = 2.5 * px; c.stroke();
      tip(face, 1.5, accent);
      c.restore();
    }
    // A medida de agora, do lado oposto ao do ponteiro: o dedo não pode tapar
    function tell(c, it, q, px) {
      const b = M.boundsOf(it);
      const [top, bottom] = q.id === 'rot' ? [-1, 1].map((n) => it.y + n * Math.hypot(q.x - it.x, q.y - it.y)) : [b.y, b.y + b.h];
      const text = q.id === 'rot' ? Math.round(it.rot || 0) + '°' : q.id === 'reach' ? short(it.r) + (it.r > 1 ? ' casas' : ' casa') : sideOf(it).map(short).join(' × ') + ' casas';
      if (q.y > it.y) ed.label(c, px, text, it.x, top); else ed.label(c, px, text, it.x, bottom + 38 * px);
    }

    return { pick, grab, pull, paint, extent };
  }

  Object.assign(K, { short, sizesOf, growTo, alongGrid, sizeForm, turnForm, readyToTurn: ready, resizes, knob, cursorOf, createHandles });
})();
