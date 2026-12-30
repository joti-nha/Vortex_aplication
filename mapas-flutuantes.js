/* =====================================================================
   VORTEX | mapas-flutuantes.js
   O que flutua em cima do mapa, preso a uma peça, e vai junto quando ela ou a vista anda:
     O menu     aparece em cima da peça com um clique do botão esquerdo, ou um toque: o inventário, o que ela usa na hora e as outras ações
     A janela   fica ao lado da peça, com o mapa à vista em volta. É a do inventário (mapas-inventarios.js). Um toque no mapa fecha ela, e
                quem arrasta o título solta ela da peça. Numa tela estreita ela fica embaixo, e a peça aparece em cima dela
   Índice: 1 Onde cabe · 2 O menu · 3 A janela
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const K = window.VORTEX_MAPAS.kit;
  const { h, iconButton } = K;
  const { clamp } = M;

  const GAP = 12; // da peça até o que flutua, em pixels: é onde fica a ponta
  const EDGE = 8; // e dele até a beirada
  const HEAD = 48; // ao lado da peça, a janela começa um pouco acima dela
  const [NARROW, SHORT] = [640, 380]; // numa tela mais estreita do que isso, ou num mapa mais baixo, a janela fica embaixo
  const [STRIP, TALL] = [84, 500]; // e ali, o que se vê do mapa em cima dela, no mínimo, a não ser que ela fique mais baixa do que isso

  /* ---------- 1. ONDE CABE ---------- */
  /* O lado da peça em que uma caixa de w por hh fica sem tapar ela. r: onde dá para ficar, { l, t, r, b } em pixels. q: o mesmo da peça, mais o meio
     dela, x e y: com as alças, ele não é o meio do lugar que ela toma. ways: os lados, do melhor para o pior.
     Devolve { way, x, y, lack: quantos pixels faltam para ela caber ali } */
  function beside(q, r, [w, hh], ways) {
    const room = { up: q.t - r.t - hh, down: r.b - q.b - hh, left: q.l - r.l - w, right: r.r - q.r - w };
    const sides = ways.filter((k) => k === 'left' || k === 'right');
    const way = ways.find((k) => room[k] >= GAP) || (sides.length ? sides : ways).slice().sort((a, b) => room[b] - room[a])[0];
    const [x, y] = { up: [q.x - w / 2, q.t - GAP - hh], down: [q.x - w / 2, q.b + GAP], left: [q.l - GAP - w, q.y - HEAD], right: [q.r + GAP, q.y - HEAD] }[way];
    return { way, lack: Math.max(0, GAP - room[way]), x: clamp(x, r.l, Math.max(r.l, r.r - w)), y: clamp(y, r.t, Math.max(r.t, r.b - hh)) };
  }
  function put(node, x, y) { node.style.transform = 'translate(' + Math.round(x) + 'px, ' + Math.round(y) + 'px)'; }
  // A ponta que aponta para o meio da peça. way: o lado dela em que a caixa está, ou '' para não ter ponta
  function point(node, way, q, x, y) {
    const flat = way === 'up' || way === 'down';
    node.dataset.way = way;
    if (way) node.style.setProperty('--at', Math.round(clamp(flat ? q.x - x : q.y - y, 20, (flat ? node.offsetWidth : node.offsetHeight) - 20)) + 'px');
  }

  /* ed: o que o editor empresta: { stage, view(): o que a tela mostra, { x, y, s: a escala, f: o andar }, look(v): vai para lá, bring(id): vai até a peça,
     se esta pessoa pode ver ela, box(id): o lugar da peça e o meio dela, em pixels do mapa, ou null se ela não aparece, free(): o que os botões cobrem de
     cada lado, lid(): a altura da ordem do combate, focus(): o teclado volta ao mapa } */
  function createFloats(ed) {
    /* ---------- 2. O MENU ---------- */
    let menu = null; // { id: a peça, node, says: o que ele oferece, way: de que lado dela está }
    function hide() { if (menu) menu.node.remove(); menu = null; }
    /* make() diz o que a peça oferece agora: [{ icon, text, fn, name: o que vem escrito no botão, mark: a cor do desenho, on: se está ligado }].
       Devolve se há o que mostrar */
    function show(id, label, make) {
      const tools = make();
      const says = tools.map((x) => x.text + Boolean(x.on)).join();
      if (menu && menu.id === id && menu.says === says) return true;
      hide();
      if (!tools.length) return false;
      const node = h('div', 'mp-float', ...tools.map((x) => {
        const b = iconButton(x.icon, x.text, () => { hide(); const now = make().find((y) => y.text === x.text); return now && now.fn(); }, x.on); // a peça pode ter mudado desde que o menu abriu
        if (x.mark) b.classList.add('mp-mark', 'mp-mark--' + x.mark);
        if (x.name) { b.classList.add('mp-float__main'); b.append(x.name); }
        return b;
      }));
      node.setAttribute('role', 'group');
      node.setAttribute('aria-label', label);
      menu = { id, node, says, way: '' };
      ed.stage.append(node);
      placeMenu();
      return true;
    }
    function placeMenu() {
      const { id, node, way } = menu;
      const q = ed.box(id);
      node.hidden = !q;
      if (!q) return;
      const { clientWidth: W, clientHeight: H } = ed.stage;
      const at = beside(q, { l: EDGE, t: ed.free().t, r: W - EDGE, b: H - EDGE }, [node.offsetWidth, node.offsetHeight], [way, 'up', 'down'].filter(Boolean));
      menu.way = at.way;
      put(node, at.x, at.y);
      point(node, at.way, q, at.x, at.y);
    }

    /* ---------- 3. A JANELA ---------- */
    /* win: { id, with: a peça ao lado que também fica à vista, ou '', node, onClose, way: de que lado da peça ela está, at: [x, y] onde a pessoa pôs ela,
              now: a vista que a janela deixou, se precisou andar com ela para a peça aparecer, was: e a de antes disso } */
    let win = null;
    const still = (v) => Boolean(win.now) && v.f === win.now.f && v.s === win.now.s && Math.abs(v.x - win.now.x) < 1 && Math.abs(v.y - win.now.y) < 1; // ninguém mais mexeu na vista
    function pan(go) { // go() anda com a vista
      const v = ed.view();
      if (!still(v)) win.was = v;
      go(v);
      win.now = ed.view();
    }
    // body: o que há dentro, que corre por dentro quando não cabe. onClose(back). Devolve { node, close, fit(): o que há dentro mudou de tamanho }
    function open([id, mate], title, body, onClose) {
      close();
      const name = h('h2', '', title);
      name.id = 'mp-janela';
      const head = h('header', 'mp-pop__head', name, iconButton('close', 'Fechar', () => close(true)));
      const node = h('section', 'mp-pop', head, body);
      node.tabIndex = -1;
      node.setAttribute('role', 'dialog');
      node.setAttribute('aria-labelledby', name.id);
      node.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); close(true); } });
      head.addEventListener('pointerdown', (ev) => {
        if (ev.button || ev.target.closest('button') || node.classList.contains('mp-pop--low')) return;
        const from = node.getBoundingClientRect();
        const [dx, dy] = [ev.clientX - from.left, ev.clientY - from.top];
        const go = (e) => { if (win && win.node === node) { win.at = [e.clientX - dx, e.clientY - dy]; placeWin(); } };
        head.setPointerCapture(ev.pointerId);
        head.addEventListener('pointermove', go);
        head.addEventListener('lostpointercapture', () => head.removeEventListener('pointermove', go), { once: true });
      });
      hide();
      win = { id, with: mate, node, onClose, way: '', at: null, was: null, now: null };
      if (!ed.box(id)) pan(() => ed.bring(id));
      document.body.append(node);
      node.focus({ preventScroll: true });
      return { node, close, fit: () => { if (win && win.node === node) placeWin(true); } };
    }
    function close(back) { // back: a própria pessoa fechou, no X ou no Esc. Devolve se havia o que fechar
      if (!win) return false;
      const { node, onClose, was } = win;
      const inside = node.contains(document.activeElement);
      const home = still(ed.view());
      win = null;
      node.remove();
      ed.stage.classList.remove('has-pop');
      if (home) ed.look(was); // a vista volta para onde estava
      if (inside) ed.focus();
      onClose(Boolean(back));
      return true;
    }
    const slide = (dx, dy) => pan((v) => ed.look(Object.assign({}, v, { x: v.x + dx, y: v.y + dy })));
    function placeWin(fresh) { // fresh: ela acabou de abrir ou de mudar de tamanho, e a peça precisa aparecer
      const { node, id } = win;
      const st = ed.stage.getBoundingClientRect();
      const low = window.innerWidth <= NARROW || st.height < SHORT;
      node.classList.toggle('mp-pop--low', low);
      ed.stage.classList.toggle('has-pop', low);
      const boxNow = () => {
        const q = ed.box(id);
        const n = q && win.with ? ed.box(win.with) || q : q;
        return q && { l: Math.min(q.l, n.l) + st.left, t: Math.min(q.t, n.t) + st.top, r: Math.max(q.r, n.r) + st.left, b: Math.max(q.b, n.b) + st.top, x: q.x + st.left, y: q.y + st.top };
      };
      let q = boxNow();
      const r = low ? { l: 0, t: st.top + ed.lid(), r: window.innerWidth, b: window.innerHeight - EDGE } : { l: st.left + EDGE, t: st.top + EDGE, r: st.right - EDGE, b: st.bottom - EDGE };
      const room = r.b - r.t;
      const tall = low ? Math.max(room - clamp(q ? q.b - q.t + 2 * GAP : 0, STRIP, room * 0.4), Math.min(TALL, window.innerHeight - 2 * EDGE)) : room;
      node.style.maxHeight = Math.round(tall) + 'px';
      const size = [node.offsetWidth, node.offsetHeight];
      if (low) {
        node.style.transform = '';
        const { left, top } = node.getBoundingClientRect();
        if (fresh && q && (q.t < r.t || q.b + GAP > top)) { slide(0, (r.t + top - q.t - q.b) / 2); q = boxNow(); }
        point(node, q && q.b <= top ? 'down' : '', q, left, top);
        return;
      }
      if (win.at) { // solta da peça
        win.at = [clamp(win.at[0], r.l, Math.max(r.l, r.r - size[0])), clamp(win.at[1], r.t, Math.max(r.t, r.b - size[1]))];
        put(node, ...win.at);
        point(node, '');
        return;
      }
      if (!q) { // a peça não aparece daqui: ela abre no meio, ou fica onde estava
        if (fresh && !win.way) put(node, (r.l + r.r - size[0]) / 2, (r.t + r.b - size[1]) / 2);
        point(node, '');
        return;
      }
      const best = () => beside(q, r, size, [win.way, 'up', 'right', 'left', 'down'].filter(Boolean));
      let at = best();
      if (fresh && at.lack) { slide(at.way === 'right' ? -at.lack : at.lack, 0); q = boxNow() || q; at = best(); }
      win.way = at.way;
      put(node, at.x, at.y);
      point(node, at.lack ? '' : at.way, q, at.x, at.y);
    }

    return {
      show, hide, open, close,
      over: () => (menu ? menu.id : ''), // a peça que está com o menu
      from: () => (win ? win.id : ''), // e a que está com a janela
      place() { if (menu) placeMenu(); if (win) placeWin(); },
      clear() { hide(); close(); }
    };
  }

  Object.assign(K, { createFloats });
})();
