/* =====================================================================
   VORTEX | mapas-camadas.js
   Quem fica em cima de quem. Uma peça mostra as que encostam nela, da mais alta à mais baixa, e
   passa para cima ou para baixo de qualquer uma com um toque. É o mesmo quadro no menu do botão
   direito e no painel da peça. A ordem em si é do mapas-motor.js (sortedItems): camada, nível e z.
   Só é baixado quando alguém abre a aba Mapas (quem pede é o mapas.js).
   Índice: 1 A pilha · 2 Mudar de lugar · 3 O quadro
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const K = window.VORTEX_MAPAS.kit;
  const { h, icon, button, group } = K;

  const APART = ['light', 'entry', 'wall', 'door']; // não ficam em cima nem embaixo de outra peça
  const NEAR = 4; // quantas aparecem de cada lado: as mais próximas na ordem
  const GRAZE = 0.05; // encostar de raspão não conta, em casas

  /* ed: o que o editor empresta: { gm, scene(), free(camada), nameOf(peça), change(peças, mudança), reorder(paraFrente) } */
  function createStack(ed) {
    /* ---------- 1. A PILHA ---------- */
    const layerOf = (it) => ed.scene().layers.find((l) => l.id === it.l) || {};
    // O que encosta na peça, no mesmo andar, do mais alto ao mais baixo: { over, under }
    function pileOf(it) {
      const b = M.boundsOf(it);
      const meets = (q) => { const r = M.boundsOf(q); return r.x < b.x + b.w - GRAZE && b.x < r.x + r.w - GRAZE && r.y < b.y + b.h - GRAZE && b.y < r.y + r.h - GRAZE; };
      const veiled = (q) => Boolean(layerOf(q).hidden); // uma camada escondida não se mistura com as outras: a peça sumiria para os jogadores
      const all = M.sortedItems(ed.scene(), [it.f]).filter((q) => q.id === it.id
        || (!APART.includes(q.k) && ed.free(layerOf(q)) && veiled(q) === veiled(it) && (ed.gm || !q.hidden) && meets(q))).reverse();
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
    function thumb(it) {
      if (it.k === 'token' || it.k === 'obj') return K.assetThumb({ kind: it.k, data: it });
      return h('span', 'mp-thumb', icon({ line: 'pen', rect: 'rect', circle: 'circle' }[it.k] || 'pieces'));
    }
    // items: as peças escolhidas. done(): roda depois de cada mudança, para mostrar a ordem nova
    function view(items, done) {
      const act = (fn) => () => { fn(); return done(); };
      const line = (look, text, name, fn) => { const b = button(look, 'mp-stack__row', act(fn)); b.append(h('span', 'mp-stack__text', text && h('small', '', text), h('strong', '', name))); return h('li', '', b); };
      const one = items.length === 1 && !APART.includes(items[0].k) ? items[0] : null;
      const nodes = [];
      if (one) {
        const { over, under } = pileOf(one);
        const me = h('li', 'mp-stack__me', thumb(one), h('span', 'mp-stack__text', h('strong', '', ed.nameOf(one)), !over.length && !under.length && h('small', '', 'Nada encosta nesta peça')));
        me.setAttribute('aria-current', 'true');
        nodes.push(h('ul', 'mp-stack', ...[
          over.length > 1 && line(icon('top'), '', 'Em cima de tudo', () => place(one, over[0], true)),
          ...over.slice(-NEAR).map((q) => line(thumb(q), 'Em cima de', ed.nameOf(q), () => place(one, q, true))),
          me,
          ...under.slice(0, NEAR).map((q) => line(thumb(q), 'Embaixo de', ed.nameOf(q), () => place(one, q, false))),
          under.length > 1 && line(icon('bottom'), '', 'Embaixo de tudo', () => place(one, under[under.length - 1], false))
        ].filter(Boolean)));
      } else if (items.length > 1) {
        nodes.push(h('ul', 'mp-stack', line(icon('top'), '', 'Em cima de tudo', () => ed.reorder(true)), line(icon('bottom'), '', 'Embaixo de tudo', () => ed.reorder(false))));
      }
      const { layers } = ed.scene();
      if (ed.gm && layers.length > 1) {
        nodes.push(group('Camada do mapa', h('div', 'mp-chips', ...layers.slice().reverse().map((l) => {
          const inside = items.every((it) => it.l === l.id);
          const b = button(l.name, 'mp-chip', act(() => ed.change(items, { l: l.id })));
          if (l.hidden) { b.append(icon('eyeoff')); b.title = 'Só quem mestra vê'; }
          b.disabled = !inside && !ed.free(l);
          b.setAttribute('aria-pressed', String(inside));
          return b;
        }))));
      }
      return nodes;
    }
    return { view };
  }

  K.createStack = createStack;
})();
