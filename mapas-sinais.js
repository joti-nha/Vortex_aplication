/* =====================================================================
   VORTEX | mapas-sinais.js
   O que cada um mostra aos outros na hora, sem mudar o mapa: Apontar, Régua dividida, Traço rápido e Reunir a vista.
   E os recados do mapa: o texto e a passagem de uma área que só quem mestra vê, o pedido de abrir uma porta trancada, a queda de um token, o
   que um radar ou um teste de Perceber alcançou, para quem mestra ver se pega alguém que ele escondeu, e o que outra pessoa mudou no inventário de alguém.

   Em signals/ da mesa, cada pessoa tem um documento por tipo, e o sinal novo grava por cima do anterior. Quem entra
   depois não vê os antigos. Tudo aparece numa camada em cima do mapa, para a animação não redesenhar o mapa.
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const B = window.VORTEX_MAPAS_BANCO;
  const K = window.VORTEX_MAPAS.kit;
  const { h } = K;
  const { clamp } = M;

  const SHOW = { ping: 3200, rule: 4000, trace: 5000 }; // por quantos ms cada um fica na tela
  const AWAY = 7000; // apontaram para fora da tela: a seta fica mais, para dar tempo de tocar nela
  const LOST = 15000; // a régua de quem saiu no meio da medida
  const REST = 250; // a régua vai para os outros quando o ponteiro para por tantos ms
  const GAP = 400; // entre um Apontar e outro
  const MAX = 3600; // caracteres de um traço: as regras do banco aceitam 4000
  const FINE = 50; // os pontos de um traço vão em inteiros, de 1/50 de casa
  const PAD = [62, 40]; // da borda da tela até a seta, em pixels
  const LABEL = [18, 42]; // o que o nome ocupa além da largura dele, para a direita e para baixo da ponta
  const STEPS = 32; // em quantos pedaços a régua é olhada, para achar onde o nome cabe
  const COLORS = ['#63d6e8', '#ff8a5c', '#8ee06b', '#ff7ac6', '#b9a2ff', '#5fa8ff', '#ff6b6b', '#4fe0b0'];
  const GM = '#ffe08a';
  const colorOf = (id) => COLORS[Array.from(id).reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 7) % COLORS.length];
  const cut = (v) => Math.round(v * 100) / 100;
  function svg(tag, cls, attrs) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    if (cls) el.setAttribute('class', cls);
    Object.entries(attrs || {}).forEach(([k, v]) => el.setAttribute(k, v));
    return el;
  }

  /* o: { live (de mapas-mesa.js), me, gm, name(): como a pessoa aparece para os outros, measure(a, b, altura): o texto de uma medida,
     order(): a altura que está na tela, floorName(altura), edges(): o que cobre as bordas do mapa, { l, t, r, b },
     look(ponto, altura): leva a vista até lá, gather(ponto, altura): o mestre reuniu a vista, heard(tipo, recado): chegou um recado } */
  function createSignals(o) {
    const { store, base } = o.live;
    const self = B.newId(); // este aparelho: o que ele mesmo mandou não volta
    const seen = new Map(); // documento: o que já chegou dele
    const on = new Map(); // o que está na tela, por documento: { kind, path, tag, wide, ink, timer }
    const paper = svg('g');
    const sheet = svg('svg');
    sheet.append(paper);
    const said = h('p', 'visually-hidden'); // para quem usa leitor de tela
    said.setAttribute('role', 'status');
    const node = h('div', 'mp-signals', sheet, said);
    let last = null; // a vista da última vez: [view, largura, altura]
    let ready = false; // a primeira lista já chegou
    let rest = 0;
    let told = false; // a régua daqui está na tela dos outros
    let pinged = 0;

    function drop(id) {
      const mark = on.get(id);
      if (!mark) return;
      clearTimeout(mark.timer);
      on.delete(id);
      mark.tag.remove();
      if (mark.ink) mark.ink.remove();
    }
    // d: { who, color, order } e, no espaço de trabalho, os pontos p (Apontar), a e b (régua) ou pts (traço)
    function show(id, kind, d, time) {
      drop(id);
      const there = d.order !== undefined && d.order !== o.order() ? ' · ' + o.floorName(d.order) : '';
      const name = h('b', 'mp-signal', d.who + there + (kind === 'rule' ? ' · ' + o.measure(d.a, d.b, d.order) : ''));
      const mark = { kind, path: pathOf(kind, d), tag: name, wide: 0, ink: null, timer: 0 };
      if (kind === 'ping') {
        mark.tag = K.button('', 'mp-ping', () => o.look(d.p, d.order));
        mark.tag.tabIndex = -1;
        mark.tag.setAttribute('aria-label', 'Ver onde ' + d.who + ' apontou');
        mark.tag.append(h('i'), h('i'), h('u'), name);
        said.textContent = d.who + ' apontou no mapa.';
      } else {
        const line = 'M' + (kind === 'rule' ? [d.a, d.b] : d.pts).map((p) => cut(p.x) + ' ' + cut(p.y)).join('L');
        mark.ink = svg('g', 'mp-ink mp-ink--' + kind);
        mark.ink.append(svg('path', 'mp-ink__edge', { d: line }), svg('path', '', { d: line }));
        if (kind === 'rule') mark.ink.append(...[d.a, d.b].map((p) => svg('path', 'mp-ink__end', { d: 'M' + cut(p.x) + ' ' + cut(p.y) + 'h0' })));
        mark.ink.style.setProperty('--who', d.color);
        paper.append(mark.ink);
      }
      mark.tag.style.setProperty('--who', d.color);
      node.append(mark.tag);
      mark.wide = name.offsetWidth;
      on.set(id, mark);
      if (last) place(...last);
      const left = () => (kind === 'ping' && mark.tag.classList.contains('is-away') ? AWAY - SHOW.ping : 0);
      mark.timer = setTimeout(() => { mark.timer = setTimeout(drop, left(), id); }, time || SHOW[kind]);
    }
    // Por onde o nome pode ficar, do melhor lugar para o pior: a ponta, e depois o caminho de volta
    function pathOf(kind, d) {
      if (kind === 'ping') return [d.p];
      if (kind === 'trace') return d.pts.slice().reverse();
      return Array.from({ length: STEPS + 1 }, (_, i) => ({ x: d.b.x + ((d.a.x - d.b.x) * i) / STEPS, y: d.b.y + ((d.a.y - d.b.y) * i) / STEPS }));
    }
    // Acompanha a vista: o mapa chama a cada quadro que desenha
    function place(view, w, hh) {
      last = [view, w, hh];
      if (!on.size) return;
      paper.setAttribute('transform', 'translate(' + view.x + ' ' + view.y + ') scale(' + view.s + ')');
      const e = o.edges();
      const spot = (p) => [view.x + p.x * view.s, view.y + p.y * view.s];
      const fits = ([x, y], right, down) => x >= e.l && y >= e.t && x <= w - e.r - right && y <= hh - e.b - down;
      on.forEach(({ kind, path, tag, wide }) => {
        let [x, y] = spot(path[0]);
        if (kind === 'ping') {
          const away = !fits([x, y], 0, 0);
          tag.classList.toggle('is-away', away);
          if (away) {
            const [px, py] = [clamp(x, e.l + PAD[0], w - e.r - PAD[0]), clamp(y, e.t + PAD[1], hh - e.b - PAD[1])];
            tag.style.setProperty('--turn', Math.atan2(y - py, x - px) + 'rad');
            [x, y] = [px, py];
          }
        } else [x, y] = path.map(spot).find((q) => fits(q, wide + LABEL[0], LABEL[1])) || [x, y]; // a ponta está fora da tela: o nome vai para o trecho que aparece
        tag.style.transform = 'translate(' + x + 'px, ' + y + 'px)';
      });
    }

    /* ---------- O QUE SAI DAQUI ---------- */
    const mine = () => ({ who: o.name(), color: o.gm ? GM : colorOf(o.me), order: o.order() });
    const raw = (p) => { const [x, y] = o.live.at(); return [cut(p.x - x), cut(p.y - y)]; }; // na mesa tudo conta do canto dela
    const send = (kind, d, id) => store.set(base + '/signals/' + (id || o.me + '-' + kind), {
      by: o.me, kind, data: JSON.stringify(Object.assign({ from: self, who: o.name(), gm: o.gm || undefined, order: o.order(), at: Date.now() }, d))
    }).catch(K.report);
    function ping(p) {
      if (Date.now() - pinged < GAP) return;
      pinged = Date.now();
      show('self-ping', 'ping', Object.assign(mine(), { p }));
      send('ping', { p: raw(p) });
    }
    function rule(a, b, done) { // done: a medida acabou, e ainda fica um instante na tela de todos
      clearTimeout(rest);
      const put = () => { told = !done; send('rule', { a: raw(a), b: raw(b), done: done || undefined }); };
      if (!done) { rest = setTimeout(put, REST); return; }
      show('self-rule', 'rule', Object.assign(mine(), { a, b }));
      put();
    }
    function unrule() { // desistiu no meio
      clearTimeout(rest);
      if (told) send('rule', {});
      told = false;
    }
    function trace(flat) { // flat: [x, y, x, y, ...]
      const [x, y] = o.live.at();
      let pts = [];
      for (let i = 0; i < flat.length; i += 2) pts.push({ x: flat[i], y: flat[i + 1] });
      const packed = () => pts.flatMap((p) => [Math.round((p.x - x) * FINE), Math.round((p.y - y) * FINE)]);
      while (JSON.stringify(packed()).length > MAX) pts = pts.filter((p, i) => i % 2 === 0 || i === pts.length - 1);
      show('self-trace', 'trace', Object.assign(mine(), { pts }));
      send('trace', { pts: packed() });
    }
    const gather = (p) => send('view', { p: raw(p) }, 'view');
    // Um recado. kind: 'text', 'pass', 'ask', 'fall', 'radar', 'seek' ou 'bag' · d.to: a ficha de quem ele é, e sem ela, o de quem mestra · d.dest: um lugar do mapa, { f, x, y }
    function tell(kind, d) {
      const [x, y] = d.dest ? raw(d.dest) : [];
      send(kind, d.dest ? Object.assign({}, d, { dest: { f: d.dest.f, x, y } }) : d, [o.me, kind, d.to].filter(Boolean).join('-'));
    }

    /* ---------- O QUE CHEGA ---------- */
    function take({ id, by, kind }, d) {
      const [x, y] = o.live.at();
      const point = (q, size) => (Array.isArray(q) && q.length === 2 && q.every(Number.isFinite) ? { x: q[0] / size + x, y: q[1] / size + y } : null);
      const order = Number.isFinite(d.order) ? d.order : undefined;
      const about = { who: String(d.who || 'Alguém').slice(0, 40), color: d.gm ? GM : colorOf(String(by)), order };
      const [p, a, b] = [d.p, d.a, d.b].map((q) => point(q, 1));
      if (kind === 'ping' && p) show(id, kind, Object.assign(about, { p }));
      else if (kind === 'view' && p) o.gather(p, order);
      else if (['text', 'pass', 'ask', 'fall', 'radar', 'seek', 'bag'].includes(kind)) {
        const spot = d.dest && point([d.dest.x, d.dest.y], 1);
        o.heard(kind, Object.assign({}, d, { dest: spot ? Object.assign({ f: d.dest.f }, spot) : null }));
      }
      else if (kind === 'rule' && a && b) show(id, kind, Object.assign(about, { a, b }), d.done ? 0 : LOST);
      else if (kind === 'rule') drop(id);
      else if (kind === 'trace' && Array.isArray(d.pts)) {
        const pts = Array.from({ length: d.pts.length >> 1 }, (_, i) => point(d.pts.slice(i * 2, i * 2 + 2), FINE)).filter(Boolean);
        if (pts.length > 1) show(id, kind, Object.assign(about, { pts }));
      }
    }
    const stop = store.watchList(base + '/signals', null, (list) => {
      const fresh = list.filter((s) => seen.get(s.id) !== s.data);
      fresh.forEach((s) => seen.set(s.id, s.data));
      if (ready) {
        fresh.forEach((s) => {
          let d = null;
          try { d = JSON.parse(s.data); } catch (e) { return; }
          if (d && d.from !== self) take(s, d);
        });
      }
      ready = true;
    }, (err) => console.warn(err));

    return {
      node, place, ping, rule, unrule, trace, gather, tell, color: mine().color,
      destroy() { stop(); unrule(); Array.from(on.keys()).forEach(drop); }
    };
  }

  Object.assign(K, { createSignals });
})();
