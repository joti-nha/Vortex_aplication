/* =====================================================================
   VORTEX | mapas-camadas.js
   Quem fica em cima de quem. Uma peça mostra as que encostam nela, da mais alta à mais baixa, e
   passa para cima ou para baixo de qualquer uma com um toque. É o mesmo quadro no menu do botão
   direito e no painel da peça. A ordem em si é do mapas-motor.js (sortedItems): camada, nível e z.
   E o painel Camadas, de quem mestra: a lista delas, como num aplicativo de desenho, com o olho, a
   trava, as peças de cada uma e o que um clique no mapa pega.
   Só é baixado quando alguém abre a aba Mapas (quem pede é o mapas.js).
   Índice: 1 A pilha · 2 Mudar de lugar · 3 O quadro · 4 O painel Camadas
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const B = window.VORTEX_MAPAS_BANCO;
  const K = window.VORTEX_MAPAS.kit;
  const { ctx, h, run, icon, button, iconButton, ghost, group, segmented, row, ask, actButton: act } = K;

  const APART = ['light', 'entry', 'wall', 'door']; // não ficam em cima nem embaixo de outra peça
  const NEAR = 4; // quantas aparecem de cada lado: as mais próximas na ordem
  const GRAZE = 0.05; // encostar de raspão não conta, em casas
  const ROWS = 60; // peças na lista de uma camada: num mapa com mais do que isso, as outras ficam numa conta só
  const KINDS = [['chao', 'Tapetes e marcas'], ['portas', 'Portas e escadas'], ['cena', 'Objetos']]; // as camadas de um mapa novo que recebem peças, da de baixo à de cima
  const LOOKS = { light: 'light', wall: 'wall', line: 'pen', rect: 'rect', circle: 'circle', entry: 'arrow', area: 'zone' };

  // Uma peça numa lista: o desenho e o nome dela e, à direita, o que dá para fazer. more: botões
  function lookOf(it) {
    if (it.k === 'door') return K.pieceThumb(it, 34);
    if (it.k === 'token' || it.k === 'obj') return K.assetThumb({ kind: it.k, data: it }, 34);
    return h('span', 'mp-thumb', icon(LOOKS[it.k] || 'pieces'));
  }
  function pieceRow(it, name, note, pick, ...more) {
    const b = button(lookOf(it), 'mp-stack__row', pick);
    b.append(h('span', 'mp-stack__text', h('strong', '', name), note && h('small', '', note)));
    return h('li', 'mp-stack__line', b, ...more);
  }

  /* ed: o que o editor empresta: { gm, scene(), open(camada): se a pessoa mexe nela, nameOf(peça), change(peças, mudança), reorder(paraFrente) } */
  function createStack(ed) {
    /* ---------- 1. A PILHA ---------- */
    const layerOf = (it) => ed.scene().layers.find((l) => l.id === it.l) || {};
    // O que encosta na peça, no mesmo andar, do mais alto ao mais baixo: { over, under }
    function pileOf(it) {
      const b = M.boundsOf(it);
      const meets = (q) => { const r = M.boundsOf(q); return r.x < b.x + b.w - GRAZE && b.x < r.x + r.w - GRAZE && r.y < b.y + b.h - GRAZE && b.y < r.y + r.h - GRAZE; };
      const veiled = (q) => Boolean(layerOf(q).hidden); // uma camada escondida não se mistura com as outras: a peça sumiria para os jogadores
      const all = M.sortedItems(ed.scene(), [it.f]).filter((q) => q.id === it.id
        || (!APART.includes(q.k) && ed.open(layerOf(q)) && veiled(q) === veiled(it) && (ed.gm || !q.hidden) && meets(q))).reverse();
      const at = all.findIndex((q) => q.id === it.id);
      return { over: all.slice(0, at), under: all.slice(at + 1) };
    }

    /* ---------- 2. MUDAR DE LUGAR ----------
       Põe a peça logo em cima ou logo embaixo de outra. Ela passa para a camada da outra e, quando uma das duas é rente ao
       chão (tapete, mancha), para o nível dela: sem isso a ordem pedida não valeria. */
    function place(piece, other, over) {
      const { items } = ed.scene();
      const [it, ref] = [piece, other].map((x) => items.find((q) => q.id === x.id)); // o quadro pode ter sido montado antes de outra mudança
      if (!it || !ref) return;
      const level = M.bandOf(ref);
      const at = ref.z || 0;
      const past = items.filter((q) => q.id !== it.id && q.f === ref.f && q.l === ref.l && M.bandOf(q) === level).map((q) => q.z || 0).filter((z) => (over ? z > at : z < at)); // as que já estão daquele lado
      const next = past.length ? (over ? Math.min(...past) : Math.max(...past)) : at + (over ? 2 : -2);
      ed.change([it], { l: ref.l, z: (at + next) / 2, band: M.bandOf(Object.assign({}, it, { band: undefined })) === level ? undefined : level });
    }

    /* ---------- 3. O QUADRO ---------- */
    // items: as peças escolhidas. done(): roda depois de cada mudança, para mostrar a ordem nova
    function view(items, done) {
      const then = (fn) => () => { fn(); return done(); };
      const line = (look, text, name, fn) => { const b = button(look, 'mp-stack__row', then(fn)); b.append(h('span', 'mp-stack__text', text && h('small', '', text), h('strong', '', name))); return h('li', '', b); };
      const one = items.length === 1 && !APART.includes(items[0].k) ? items[0] : null;
      const nodes = [];
      if (one) {
        const { over, under } = pileOf(one);
        const me = h('li', 'mp-stack__me', lookOf(one), h('span', 'mp-stack__text', h('strong', '', ed.nameOf(one)), !over.length && !under.length && h('small', '', 'Nada encosta nesta peça')));
        me.setAttribute('aria-current', 'true');
        nodes.push(h('ul', 'mp-stack', ...[
          over.length > 1 && line(icon('top'), '', 'Em cima de tudo', () => place(one, over[0], true)),
          ...over.slice(-NEAR).map((q) => line(lookOf(q), 'Em cima de', ed.nameOf(q), () => place(one, q, true))),
          me,
          ...under.slice(0, NEAR).map((q) => line(lookOf(q), 'Embaixo de', ed.nameOf(q), () => place(one, q, false))),
          under.length > 1 && line(icon('bottom'), '', 'Embaixo de tudo', () => place(one, under[under.length - 1], false))
        ].filter(Boolean)));
      } else if (items.length > 1) {
        nodes.push(h('ul', 'mp-stack', line(icon('top'), '', 'Em cima de tudo', () => ed.reorder(true)), line(icon('bottom'), '', 'Embaixo de tudo', () => ed.reorder(false))));
      }
      const { layers } = ed.scene();
      if (ed.gm && layers.length > 1) {
        nodes.push(group('Camada do mapa', h('div', 'mp-chips', ...layers.slice().reverse().map((l) => {
          const inside = items.every((it) => it.l === l.id);
          const b = button(l.name, 'mp-chip', then(() => ed.change(items, { l: l.id })));
          if (l.locked) { b.append(icon('lock')); b.title = 'Travada'; }
          if (l.hidden) { b.append(icon('eyeoff')); b.title = 'Só quem mestra vê'; }
          b.setAttribute('aria-pressed', String(inside));
          return b;
        }))));
      }
      return nodes;
    }
    return { view };
  }

  /* ---------- 4. O PAINEL CAMADAS ----------
     A lista vai da camada de cima à de baixo. Um clique no nome marca a camada: ela passa a receber as peças novas e mostra as que já
     tem nesta altura, que dá para escolher, ocultar e travar uma a uma.
     ed: { scene(), onLevel(lista), floor(), severalLevels(): o mapa tem mais de uma altura, nameOf(peça), change(peças, mudança), setScene(mudança), commit(operações), setOp(mudança),
     itemOp(peça, mudança), isOn(peça): está escolhida, choose(id), grabs(): o que um clique pega ('all', 'tokens' ou 'layer'), setGrab(o quê), marked(): a camada marcada, mark(id ou ''),
     tap(): 'um clique' ou 'um toque', refresh() } */
  function createLayers(ed) {
    let list = null; // a que está na tela
    let drag = false;
    const all = () => ed.scene().layers;
    const put = (layers) => ed.setScene({ layers });
    const patch = (id, p) => put(all().map((l) => (l.id === id ? Object.assign({}, l, p) : l)));
    // Botões de olho e de trava: o desenho é o do estado, e o nome, o que ele faz
    const eye = (name, hidden, fn) => iconButton(hidden ? 'eyeoff' : 'eye', hidden ? 'Mostrar ' + name + ' aos jogadores' : 'Ocultar ' + name + ' dos jogadores', fn);
    const lock = (name, locked, fn) => iconButton(locked ? 'lock' : 'unlock', (locked ? 'Destravar ' : 'Travar ') + name, fn);

    // Os lugares de cada camada nesta altura: o chão apagado e, por cima, as peças dela. base: a planta do andar, a mesma para todas
    function planOf(items, base, area) {
      const cv = h('canvas', 'mp-planlet');
      cv.width = base.width;
      cv.height = base.height;
      cv.setAttribute('aria-hidden', 'true');
      const c = cv.getContext('2d');
      c.globalAlpha = 0.45;
      c.drawImage(base, 0, 0);
      c.globalAlpha = 1;
      const px = base.width / area.w;
      c.scale(px, px);
      c.translate(-area.x, -area.y);
      c.fillStyle = c.strokeStyle = '#f0b85a';
      const least = Math.max(area.w, area.h) / 26; // uma peça pequena num mapa grande ainda é um ponto que se vê
      c.lineWidth = least / 2;
      items.forEach((it) => {
        const b = M.boundsOf(it);
        if (it.pts) { c.save(); c.translate(it.x, it.y); M.tracePath(c, it.pts); c.stroke(); c.restore(); return; }
        const [w, hh] = [Math.max(b.w, least), Math.max(b.h, least)];
        c.fillRect(b.x + b.w / 2 - w / 2, b.y + b.h / 2 - hh / 2, w, hh);
      });
      return cv;
    }

    /* Arrastar uma camada: as vagas são os espaços entre as linhas. A lista mostra a de cima primeiro, e o mapa guarda a de baixo primeiro */
    function start(ev, id, handle) {
      const own = list.querySelector('[data-layer="' + id + '"]');
      const slots = () => {
        const rows = Array.from(list.querySelectorAll('[data-layer]')).filter((r) => r !== own);
        const foot = (r) => (r.nextElementSibling && r.nextElementSibling.matches('.mp-flr__inside') ? r.nextElementSibling : r).getBoundingClientRect().bottom; // a aberta tem as peças embaixo dela
        return rows.map((r, i) => ({ index: rows.length - i, y: r.getBoundingClientRect().top })).concat({ index: 0, y: foot(rows[rows.length - 1]) });
      };
      K.dragRow({ ev, handle, list, slots, row: own, begin() { drag = true; }, end(at) { drag = false; if (at) moveTo(id, at.index); ed.refresh(); } });
    }
    function moveTo(id, index) { // index: a posição entre as outras, de baixo para cima
      const l = all().find((x) => x.id === id);
      const rest = all().filter((x) => x.id !== id);
      if (all().indexOf(l) !== index) put(rest.slice(0, index).concat(l, rest.slice(index)));
    }
    function step(id, dir) {
      const at = all().findIndex((l) => l.id === id);
      moveTo(id, Math.min(all().length - 1, Math.max(0, at + dir)));
      const again = list && list.querySelector('[data-layer="' + id + '"] .mp-flr__grip');
      if (again) again.focus();
    }

    /* As peças da camada marcada, nesta altura, da de cima à de baixo */
    function inside(l, items) {
      const shown = M.sortedItems({ layers: all(), items }, Array.from(new Set(items.map((it) => it.f)))).reverse();
      const rows = shown.slice(0, ROWS).map((it) => {
        const name = ed.nameOf(it);
        const li = K.pieceRow(it, name, '', () => ed.choose(it.id), eye(name, it.hidden, () => ed.change([it], { hidden: !it.hidden || undefined })), lock(name, it.pin, () => ed.change([it], { pin: !it.pin || undefined })));
        li.classList.toggle('is-off', Boolean(it.hidden));
        li.firstChild.setAttribute('aria-pressed', String(ed.isOn(it)));
        return li;
      });
      return h('li', 'mp-flr__inside',
        h('div', 'mp-ways', act('pen', 'Nome', 'Mudar o nome', () => rename(l)), act('trash', 'Apagar', 'Apagar a camada e o que está nela', () => erase(l), all().length < 2)),
        rows.length ? h('ul', 'mp-stack', ...rows) : h('p', 'empty', 'Nada nesta camada' + (ed.severalLevels() ? ' neste andar.' : '.')),
        shown.length > ROWS && h('p', 'block__hint', 'E mais ' + ctx.plural(shown.length - ROWS, 'peça.', 'peças.')));
    }
    async function rename(l) {
      const v = await ask('Nome da camada', [{ key: 'name', label: 'Nome', value: l.name, required: true, max: 30 }]);
      if (v) patch(l.id, { name: v.name });
    }
    async function erase(l) {
      const gone = ed.scene().items.filter((it) => it.l === l.id);
      if (gone.length && !await ctx.askConfirm({ title: 'Apagar a camada ' + l.name + '?', text: ctx.plural(gone.length, 'peça dela também some.', 'peças dela também somem.'), ok: 'Apagar' })) return;
      ed.commit(gone.map((it) => ed.itemOp(it, null)).concat(ed.setOp({ layers: all().filter((x) => x.id !== l.id) })));
    }
    async function add() { // entra em cima da marcada e já fica marcada, como num aplicativo de desenho
      const v = await ask('Nova camada', [{ key: 'name', label: 'Nome', value: '', required: true, max: 30 }], 'Criar');
      if (!v) return;
      const l = { id: B.newId(), name: v.name };
      const at = all().findIndex((x) => x.id === ed.marked()) + 1 || all().length;
      put(all().slice(0, at).concat(l, all().slice(at)));
      ed.mark(l.id);
    }

    /* Num mapa de antes, tapetes, portas e objetos estão numa camada só. Separar põe cada tipo na dele. As camadas novas ficam logo embaixo da de objetos, na ordem em que os
       níveis já eram desenhados: o mapa continua igual */
    const lacks = () => KINDS.slice(0, 2).filter(([id]) => !all().some((l) => l.id === id));
    function split() {
      const at = all().findIndex((l) => l.id === 'cena');
      const from = all()[at];
      const made = lacks().map(([id, name]) => Object.assign({ id, name }, from.hidden && { hidden: true }, from.locked && { locked: true })); // o que não aparecia continua sem aparecer
      const ids = made.map((l) => l.id);
      const layers = all().slice(0, at).concat(made, Object.assign({}, from, from.name === 'Cenário' && { name: 'Objetos' }), all().slice(at + 1));
      const moved = ed.scene().items.filter((it) => it.l === 'cena' && ids.includes(M.homeLayer(it)));
      ed.commit([ed.setOp({ layers })].concat(moved.map((it) => ed.itemOp(it, { l: M.homeLayer(it) }))));
      ctx.toast('Cada tipo de peça está na camada dele.');
    }

    function panel() {
      const scene = ed.scene();
      const here = ed.onLevel(scene.items).filter((it) => !K.isMark(it));
      const area = M.extentOf(scene);
      const base = K.planOf(ed.floor().rows, [], area);
      const marked = ed.marked();
      const what = ed.grabs();
      const one = ed.tap();
      const says = { all: 'O que tem trava só se pega com dois.', tokens: 'Objetos, portas e desenhos só se pegam com dois.', layer: 'O que está nas outras camadas só se pega com dois.' };
      list = h('ul', 'mp-flrs', ...scene.layers.slice().reverse().flatMap((l) => {
        const items = here.filter((it) => it.l === l.id);
        const on = l.id === marked;
        const li = K.floorRow({
          name: l.name, plan: planOf(items, base, area), on, off: l.hidden,
          note: ctx.plural(items.length, 'peça', 'peças') + (ed.severalLevels() ? ' neste andar' : '') + (on ? ' · recebe as novas' : ''),
          pick: () => ed.mark(on ? '' : l.id),
          before: [eye(l.name, l.hidden, () => patch(l.id, { hidden: !l.hidden }))],
          after: [lock(l.name, l.locked, () => patch(l.id, { locked: !l.locked })), K.rowGrip(l.name, (ev, handle) => start(ev, l.id, handle), (dir) => run(step)(l.id, dir))]
        });
        li.dataset.layer = l.id;
        return on ? [li, inside(l, items)] : [li];
      }));
      return [
        segmented(one.replace('u', 'U') + ' no mapa pega', [['all', 'Tudo'], ['tokens', 'Só tokens'], ['layer', 'Só a camada marcada']], what, ed.setGrab),
        h('p', 'block__hint', says[what]),
        h('h3', 'mp-sub', 'Camadas deste mapa'),
        list,
        row(ghost('Nova camada', add)),
        h('p', 'block__hint', 'A de cima cobre as de baixo. A que você marca mostra as peças dela e recebe as novas. Sem nenhuma marcada, cada peça nova entra na camada do tipo dela.'),
        ...(lacks().length && all().some((l) => l.id === 'cena') ? [h('h3', 'mp-sub', 'Organizar'), row(ghost('Separar por tipo de peça', split)), h('p', 'block__hint', 'Tapetes, portas e objetos ganham cada um a sua camada. O desenho do mapa não muda.')] : [])
      ];
    }
    return { panel, dragging: () => drag };
  }

  Object.assign(K, { createStack, createLayers, pieceRow });
})();
