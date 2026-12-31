/* =====================================================================
   VORTEX | mapas-ocultos.js
   A aba Ocultos do ícone Visibilidade, de quem mestra: o que está no mapa e quem joga não vê. Com ela aberta, um toque numa peça ou num
   token oculta ou mostra, e um arrasto faz o mesmo com tudo por onde passa. Embaixo fica a lista do que está oculto.

   Uma peça guarda hidden: true, e uma camada também. O que está oculto nem chega ao aparelho de quem joga (mapas-mesa.js); na tela de quem
   mestra aparece claro, com um olho riscado no canto.
   Índice: 1 O que se oculta · 2 Do toque ao fim do arrasto · 3 Painel, celular e Busca rápida
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const K = window.VORTEX_MAPAS.kit;
  const { ctx, h, icon, button, iconButton, ghost, group } = K;
  const ROWS = 60; // linhas da lista: num mapa com mais do que isso, as outras ficam numa conta só

  /* ed: o que o editor empresta: { scene(), onLevel(lista), change(peças, mudança), setScene(mudança), choose(id), hit(ponto): a peça que está ali, nameOf(peça), floorName(id do andar),
     ofLevel(): 'deste andar' ou 'do mapa', tool(), setTool(id, no painel), release(), wide(), showDrawer(aberta), redraw() } */
  function createHiding(ed) {
    /* ---------- 1. O QUE SE OCULTA ---------- */
    const canHide = (it) => it.k !== 'area' && it.k !== 'entry'; // quem vê uma área é uma escolha dela, e o ponto de entrada é só de quem mestra
    const layerOf = (it) => ed.scene().layers.find((l) => l.id === it.l) || {};
    const isFoe = (it) => it.k === 'token' && !it.char && it.cat !== 'Aliado';
    const set = (items, hidden) => { if (items.length) ed.change(items, { hidden: hidden || undefined }); };
    const kinds = () => { // o que dá para ocultar de uma vez, do que aparece desta altura
      const here = ed.onLevel(ed.scene().items).filter((it) => canHide(it) && !it.hidden);
      return [['Criaturas', here.filter(isFoe)], ['Objetos', here.filter((it) => it.k === 'obj')]].filter(([, list]) => list.length);
    };
    const hiddenOnes = () => ed.scene().items.filter((it) => it.hidden && canHide(it));
    const inLayer = (l) => ed.scene().items.filter((it) => it.l === l.id && canHide(it)).length;

    /* ---------- 2. DO TOQUE AO FIM DO ARRASTO ----------
       g: { type: 'veil', last: o último ponto, hide: se ele oculta ou mostra, o contrário do que a primeira peça era, ids: as peças por onde passou } */
    function touch(g, p, tap) {
      const it = ed.hit(p);
      if (!it || g.ids.has(it.id) || (!tap && it.char)) return; // o token de um jogador, só com um toque nele
      if (g.hide === undefined) g.hide = !it.hidden;
      if (Boolean(it.hidden) !== g.hide) g.ids.add(it.id);
    }
    function begin(p) {
      const g = { type: 'veil', last: p, hide: undefined, ids: new Set() };
      touch(g, p, true);
      return g;
    }
    function follow(g, p) {
      const n = Math.max(1, Math.ceil(Math.hypot(p.x - g.last.x, p.y - g.last.y) * 4)); // de quarto em quarto de casa
      for (let i = 1; i <= n; i++) touch(g, { x: g.last.x + ((p.x - g.last.x) * i) / n, y: g.last.y + ((p.y - g.last.y) * i) / n });
      g.last = p;
    }
    function finish(g) {
      const items = ed.scene().items.filter((it) => g.ids.has(it.id));
      if (!items.length) { ctx.toast('Toque numa peça ou num token.'); return; }
      const one = items.length === 1 && items[0];
      const veiled = one && !g.hide && layerOf(one).hidden; // a peça já não está oculta, mas a camada dela está
      set(items, g.hide);
      const many = ctx.plural(items.length, 'peça', 'peças');
      ctx.toast(veiled ? ed.nameOf(one) + ' continua oculto: a camada ' + layerOf(one).name + ' está oculta.' : one ? ed.nameOf(one) + (g.hide ? ': oculto dos jogadores.' : ': à vista dos jogadores.') : many + (g.hide ? ' fora da vista dos jogadores.' : ' à vista dos jogadores.'));
    }
    // As peças que o arrasto vai mudar. px: um pixel da tela, em casas
    function draw(c, px, hover, g) {
      const now = g && g.type === 'veil' ? g : null;
      const it = !now && hover && ed.hit(hover);
      const list = now ? ed.scene().items.filter((q) => now.ids.has(q.id)) : it ? [it] : [];
      c.save();
      c.lineWidth = 2 * px;
      c.setLineDash([6 * px, 4 * px]);
      list.forEach((q) => { const b = M.boundsOf(q); c.strokeStyle = (now ? now.hide : !q.hidden) ? '#ff6b57' : '#5fd38a'; c.strokeRect(b.x - 3 * px, b.y - 3 * px, b.w + 6 * px, b.h + 6 * px); });
      c.restore();
    }

    /* ---------- 3. PAINEL, CELULAR E BUSCA RÁPIDA ---------- */
    const rowOf = (it) => K.pieceRow(it, ed.nameOf(it), ed.floorName(it.f), () => ed.choose(it.id), iconButton('eyeoff', 'Mostrar ' + ed.nameOf(it) + ' aos jogadores', () => set([it], false)));
    function layerRow(l) {
      const text = h('span', 'mp-stack__text', h('strong', '', l.name), h('small', '', 'Camada inteira · ' + ctx.plural(inLayer(l), 'peça', 'peças')));
      return h('li', 'mp-stack__line', h('span', 'mp-stack__me mp-stack__me--quiet', icon('layers'), text),
        iconButton('eyeoff', 'Mostrar a camada ' + l.name + ' aos jogadores', () => ed.setScene({ layers: ed.scene().layers.map((q) => (q.id === l.id ? Object.assign({}, q, { hidden: false }) : q)) })));
    }
    function panel() {
      const on = ed.tool() === 'veil';
      const way = (look, name, active, fn) => { const b = button(icon(look), 'mp-way', fn); b.append(h('span', '', name)); b.setAttribute('aria-pressed', String(active)); return b; };
      const layers = ed.scene().layers.filter((l) => l.hidden && inLayer(l)); // vazia, ela não esconde nada
      const list = hiddenOnes();
      const once = kinds();
      return [
        h('div', 'mp-ways', way('select', 'Selecionar', !on, () => ed.release()), way('eyeoff', 'Ocultar', on, () => ed.setTool('veil', ed.wide()))),
        h('p', 'block__hint', on ? 'Toque numa peça ou num token para ocultar dos jogadores, e de novo para mostrar. Arraste para pegar vários de uma vez.' : 'O que está oculto nem chega ao aparelho de quem joga. Na sua tela aparece claro, com um olho riscado.'),
        once.length > 0 && group('Ocultar de uma vez, ' + ed.ofLevel(), h('div', 'mp-chips', ...once.map(([name, some]) => button(name + ' · ' + some.length, 'mp-chip', () => set(some, true))))),
        h('h3', 'mp-sub', 'Ocultos neste mapa'),
        !list.length && !layers.length ? h('p', 'empty', 'Nada oculto: quem joga vê tudo o que está à vista do token.')
          : h('ul', 'mp-stack mp-veiled', ...layers.map(layerRow), ...list.slice(0, ROWS).map(rowOf)),
        list.length > ROWS && h('p', 'block__hint', 'E mais ' + ctx.plural(list.length - ROWS, 'peça.', 'peças.')),
        list.length > 1 && h('div', 'mp-row', ghost('Mostrar todas as peças', () => set(list, false)))
      ];
    }
    // Celular, com a gaveta fechada
    function summary() {
      const on = ed.tool() === 'veil';
      const b = button(icon('eyeoff'), 'mp-mat', () => (on ? ed.release() : ed.setTool('veil')));
      b.append(h('span', '', 'Ocultar'));
      b.setAttribute('aria-pressed', String(on));
      return [b, h('span', 'mp-opt', on ? 'Toque nas peças' : ctx.plural(hiddenOnes().length, 'oculto', 'ocultos')), ghost('Opções', () => ed.showDrawer(true))];
    }
    const commands = () => [
      ...kinds().map(([name, some]) => ['Ocultar ' + (name === 'Objetos' ? 'os objetos' : 'as criaturas') + ' ' + ed.ofLevel(), 'esconder jogadores invisível preparar', () => set(some, true), 'eyeoff']),
      hiddenOnes().length > 0 && ['Mostrar tudo o que está oculto', 'escondido jogadores revelar', () => set(hiddenOnes(), false), 'eye']
    ].filter(Boolean);
    return { begin, follow, finish, draw, panel, summary, commands, canHide };
  }

  Object.assign(K, { createHiding });
})();
