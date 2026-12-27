/* =====================================================================
   VORTEX | mapas-editor.js
   Editor de mapas, o mesmo para um mapa do perfil e para uma mesa ao vivo.
   Só é baixado quando alguém abre a aba Mapas. Quem abre e quem grava é o mapas.js;
   as contas e o desenho são do mapas-motor.js.

   No PC: ferramentas à esquerda, mapa no meio, painel à direita.
   No celular: quatro grupos embaixo (Mover, Construir, Peças e Mapa ou Mesa) e uma gaveta.
   Índice: 1 Ferramentas · 2 Estado · 3 Vista e desenho · 4 Portas · 5 Carimbo
           6 Mouse e toque · 7 Teclado · 8 Tela · 9 Barra de opções · 10 Peças e busca rápida
           11 Painel · 12 Ações do mapa · 13 Ligações
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const B = window.VORTEX_MAPAS_BANCO;
  const ART = window.VORTEX_MAPAS_ARTE;
  const K = window.VORTEX_MAPAS.kit;
  const { ctx, h, root, getImage, same, fail, report, run, icon, button, primary, ghost, danger, iconButton, field, textInput, numberInput, slider, colorInput, select, check, row, refill, segmented, swatches, ask, itemForm } = K;
  const F = K.search;
  const { clamp, EMPTY } = M;
  const round = (v, step) => Math.round(v / step) * step;
  let clipboard = []; // itens copiados: valem de um mapa para outro

  /* ---------- 1. FERRAMENTAS ---------- */
  const TOOLS = [
    { id: 'select', key: 'V', name: 'Selecionar e mover', in: 'move' },
    { id: 'pan', key: 'H', name: 'Mover a vista', in: 'move' },
    { id: 'measure', key: 'M', name: 'Medir distância', in: 'move' },
    { id: 'paint', key: 'B', name: 'Pintar o chão', in: 'build', gm: true },
    { id: 'room', key: 'R', name: 'Pintar um retângulo de chão', in: 'build', gm: true },
    { id: 'fill', key: 'G', name: 'Balde: preencher uma área', in: 'build', gm: true },
    { id: 'wall', key: 'W', name: 'Parede', in: 'build', gm: true },
    { id: 'door', key: 'D', name: 'Porta, janela ou escada', in: 'build', gm: true },
    { id: 'build', key: 'K', name: 'Construção', in: 'build', gm: true },
    { id: 'light', key: 'L', name: 'Pôr luz', in: 'build', gm: true },
    { id: 'pick', key: 'I', name: 'Conta-gotas: copiar do mapa', in: 'build', gm: true },
    { id: 'pen', key: 'P', name: 'Desenhar traço, estrada ou rio', in: 'draw' },
    { id: 'rect', key: 'Q', name: 'Desenhar retângulo', in: 'draw' },
    { id: 'circle', key: 'C', name: 'Desenhar círculo', in: 'draw' }
  ];
  const PENS = [
    { name: 'Traço', color: '#f0b85a', width: 0.1 }, { name: 'Trilha', color: '#9a7b4f', width: 0.35 }, { name: 'Estrada', color: '#a58a63', width: 1 },
    { name: 'Rio', color: '#3b7fc4', width: 1.2 }, { name: 'Lava', color: '#d9482b', width: 1 }, { name: 'Muro', color: '#17131c', width: 0.3 }
  ];
  const STEPS = [0.125, 0.1875, 0.25, 0.375, 0.5, 0.75, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 14, 18]; // degraus do zoom: pixels da tela para cada pixel do desenho
  const OPTIONS = 60; // altura da barra de opções, em cima do mapa
  const FOUND_FOR = 1800; // ms do anel em volta da peça achada pela busca
  const ITEM_NAME = { token: 'Token', obj: 'Objeto', door: 'Porta', wall: 'Parede traçada', light: 'Luz', entry: 'Ponto de entrada', line: 'Traço', rect: 'Retângulo', circle: 'Círculo' };
  const nameOf = (it) => it.name || ITEM_NAME[it.k];
  const matName = (ch) => (ch === EMPTY ? 'Apagar' : (ART.FLOORS[ch] || ART.WALLS[ch]).name);

  /* s: { kind: 'map' | 'table', id, gm, scene, me, persist(ops, cena), close(), flush?, roll? }
     Toda mudança é uma lista de operações { t: 'item' | 'floor' | 'set', id, before, after }:
     a mesma lista grava, desfaz e refaz. before ou after null = não existe. */
  function createEditor(s) {
    const { bank } = K;
    let scene = s.scene;
    let floorId = s.gm ? K.mainFloor(scene).id : scene.shown || scene.floors[0].id;
    let selected = new Set();
    let tool = 'select';
    let view = { x: 0, y: 0, s: 32 }; // canto do mapa e tamanho da casa, em pixels da página
    let layerId = '';
    let tab = 'sel';
    let part = 'move'; // grupo aberto no celular
    let undo = [];
    let redo = [];
    let gesture = null;
    let hover = null;
    let space = false;
    let queued = false;
    let instant = 0; // relógio das animações: anda enquanto há algo se mexendo à vista
    let waiting = 0;
    let rolls = null;
    let stamp = null; // o que o ponteiro carrega: { items, w, h } ou { build }
    let lastTap = { id: '', at: 0 };
    let found = null; // peça que a busca acabou de achar no mapa: { it, until }. Fica com um anel em volta por um instante
    const lift = new Map(); // itens mostrados fora do lugar enquanto são arrastados ou ajustados
    const pointers = new Map();
    const opt = { mat: 'a', wall: 'A', trace: false, shown: true, around: '', brush: 1, door: 'porta', doorTurn: 0, doorWide: 0, recent: ['n', 'i', 'o'], pen: Object.assign({}, PENS[0]), shape: '#63d6e8', light: '#ffc266', radius: 5 };
    const off = new AbortController();
    const on = (el, type, fn, o) => el.addEventListener(type, fn, Object.assign({ signal: off.signal }, o));
    const paintScene = M.createPainter(getImage, () => draw());
    const wide = window.matchMedia('(min-width: 1024px)');

    /* ---------- 2. ESTADO ---------- */
    const floor = () => scene.floors.find((f) => f.id === floorId) || scene.floors[0];
    const layer = (id) => scene.layers.find((l) => l.id === id);
    const free = (l) => l && !l.locked && (s.gm || !l.hidden);
    const canEdit = (it) => s.gm || it.by === s.me || (it.k === 'token' && it.cat === 'Aliado'); // jogador mexe nos aliados e no que ele mesmo pôs
    const reachable = (it) => canEdit(it) && (s.gm || !it.hidden) && (!layer(it.l) || free(layer(it.l)));
    const chosen = () => scene.items.filter((it) => selected.has(it.id));
    const turns = (it) => it.k !== 'token' || Boolean(it.look); // retrato não gira
    const layerFor = (kind) => {
      const pick = [layerId, kind === 'token' ? 'tokens' : 'cena'].map(layer).find(free) || scene.layers.find(free);
      if (!pick) throw fail('Todas as camadas estão travadas. Destrave uma para pôr itens.');
      return pick.id;
    };

    function apply(ops, key) {
      const patch = new Map(); // id: item novo, ou null para tirar
      ops.forEach((op) => {
        if (op.t === 'set') Object.assign(scene, op[key]);
        else if (op.t === 'floor') scene.floors = scene.floors.filter((f) => f.id !== op.id).concat(op[key] || []);
        else patch.set(op.id, op[key]);
      });
      if (patch.size) {
        scene.items = scene.items.map((it) => { if (!patch.has(it.id)) return it; const now = patch.get(it.id); patch.delete(it.id); return now; }).filter(Boolean).concat(Array.from(patch.values()).filter(Boolean));
      }
      scene.floors.sort((a, b) => a.order - b.order);
      settle();
    }
    // Depois de qualquer mudança, daqui ou de outra pessoa
    function settle() {
      const before = floorId;
      if (!s.gm) floorId = scene.shown || scene.floors[0].id; // jogadores acompanham o andar que o mestre mostra
      if (!scene.floors.some((f) => f.id === floorId)) floorId = scene.floors[0].id;
      const ids = new Set(scene.items.filter((it) => it.f === floorId && reachable(it)).map((it) => it.id));
      const had = selected.size;
      selected = new Set(Array.from(selected).filter((id) => ids.has(id)));
      renderHead();
      if (tab !== 'lib') renderPanel(); // a lista de peças não depende da cena
      if (had !== selected.size && !wide.matches) renderOptions();
      if (before !== floorId) fit(); else draw();
    }
    // Aviso quando a mudança passa do limite. Um mapa que já veio maior continua editável: só não cresce mais
    function overLimit(ops) {
      const group = (it) => (it.k === 'token' ? 'token' : (it.k === 'light' ? 'light/' : 'piece/') + it.f);
      const grow = new Map(); // quantos entram, menos quantos saem
      const count = (it, n) => { if (it) grow.set(group(it), (grow.get(group(it)) || 0) + n); };
      ops.forEach((op) => { if (op.t === 'item') { count(op.before, -1); count(op.after, 1); } });
      const full = Array.from(grow).find(([key, n]) => n > 0 && n + scene.items.filter((it) => group(it) === key).length > M.LIMITS[key.split('/')[0]]);
      return full ? { token: 'Um mapa vai até ' + M.LIMITS.token + ' tokens.', light: 'Um andar vai até ' + M.LIMITS.light + ' luzes.', piece: 'Um andar vai até ' + M.LIMITS.piece + ' peças.' }[full[0].split('/')[0]] : '';
    }
    function commit(ops) {
      const real = ops.filter((op) => !same(op.before, op.after));
      const warning = overLimit(real);
      if (warning) ctx.toast(warning);
      if (warning || !real.length) { draw(); return; }
      undo = undo.slice(-99).concat([real]);
      redo = [];
      apply(real, 'after');
      Promise.resolve(s.persist(real, scene)).catch(report);
    }
    function travel(from, to, key) {
      const ops = from.pop();
      if (!ops) return;
      const list = key === 'before' ? ops.slice().reverse() : ops;
      to.push(ops);
      apply(list, key);
      Promise.resolve(s.persist(list.map((op) => Object.assign({}, op, { before: key === 'before' ? op.after : op.before, after: op[key] })), scene)).catch(report);
    }
    const back = () => travel(undo, redo, 'before');
    const forth = () => travel(redo, undo, 'after');
    const setOp = (patch) => ({ t: 'set', before: Object.fromEntries(Object.keys(patch).map((k) => [k, scene[k]])), after: patch });
    const itemOp = (it, patch) => ({ t: 'item', id: it.id, before: it, after: patch && Object.assign({}, it, patch) });
    const newOp = (it) => ({ t: 'item', id: it.id, before: null, after: it });
    const floorOp = (f, patch) => ({ t: 'floor', id: f.id, before: f, after: patch && Object.assign({}, f, patch) });
    const setScene = (patch) => commit([setOp(patch)]);
    const itemNow = (it) => scene.items.find((x) => x.id === it.id); // versão atual: o painel pode ter sido montado antes de outra mudança
    const change = (items, patch) => { lift.clear(); commit(items.map(itemNow).filter(Boolean).map((it) => itemOp(it, typeof patch === 'function' ? patch(it) : patch))); };
    const topZ = () => scene.items.reduce((z, it) => Math.max(z, it.z || 0), 0) + 1;
    const fresh = (it, z) => Object.assign({}, it, { id: B.newId(), f: floorId, l: it.l && free(layer(it.l)) ? it.l : layerFor(it.k), z, by: s.me });

    function addItems(list, keepTool) {
      let z = topZ();
      const made = list.map((it) => fresh(it, z++));
      if (!keepTool) selected = new Set(made.map((it) => it.id));
      commit(made.map(newOp));
    }
    // Chão novo no andar atual. A porta que ficou sem parede sai junto
    function paintOps(rows) {
      const lost = scene.items.filter((it) => { const cells = it.f === floorId ? M.doorCells(it) : []; return cells.length && !cells.some(([x, y]) => M.isWall(M.cellAt(rows, x, y))); });
      return [floorOp(floor(), { rows })].concat(lost.map((it) => itemOp(it, null)));
    }
    const removeSelected = () => commit(chosen().map((it) => itemOp(it, null)));
    const copies = (items, d) => addItems(items.map((it) => Object.assign({}, it, { x: it.x + d, y: it.y + d })));
    const reorder = (front) => {
      const zs = scene.items.map((it) => it.z || 0);
      let z = front ? Math.max(...zs) + 1 : Math.min(...zs) - selected.size;
      change(chosen().sort((a, b) => a.z - b.z), () => ({ z: z++ }));
    };
    // Gira ou espelha a seleção: uma peça sozinha, no lugar; várias, em volta do meio delas
    function turnSelected(turn, flip) {
      const items = chosen();
      if (!items.length) return;
      if (turn && items.length === 1 && items[0].look) { change(items, (it) => ({ rot: ((it.rot || 0) + 45) % 360 })); return; } // boneco sozinho olha para as oito direções
      const boxes = items.map(M.boundsOf);
      const mid = (a, b) => (Math.min(...boxes.map((q) => q[a])) + Math.max(...boxes.map((q) => q[a] + q[b]))) / 2;
      let [cx, cy] = [mid('x', 'w'), mid('y', 'h')];
      if (scene.grid.snap && turn && items.length > 1) { cx = round(cx, 0.5); cy = round(cy, 0.5); }
      const done = M.turnItems(items.map((it) => Object.assign({}, it, { x: it.x - cx, y: it.y - cy })), turn, flip);
      commit(items.map((it, i) => ({ t: 'item', id: it.id, before: it, after: Object.assign({}, done[i], { x: done[i].x + cx, y: done[i].y + cy }) })));
    }
    function goFloor(id) {
      const next = scene.floors.find((f) => f.id === id);
      if (!next || id === floorId) return;
      const old = floor();
      view.x += ((next.ox || 0) - (old.ox || 0)) * view.s; // a escada continua no mesmo ponto da tela
      view.y += ((next.oy || 0) - (old.oy || 0)) * view.s;
      floorId = id;
      selected = new Set();
      settle();
      draw();
    }
    const stepFloor = (d) => { const i = scene.floors.indexOf(floor()) + d; if (scene.floors[i]) goFloor(scene.floors[i].id); };

    /* ---------- 3. VISTA E DESENHO ---------- */
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const toCell = (px, py) => ({ x: (px - view.x) / view.s, y: (py - view.y) / view.s });
    const cellAt = (p) => ({ x: Math.floor(p.x), y: Math.floor(p.y) });
    const center = () => toCell(canvas.clientWidth / 2, canvas.clientHeight / 2);
    const ratioNow = () => window.devicePixelRatio || 1;
    const zoomNow = () => (view.s * ratioNow()) / ART.SIDE;
    function setZoom(zoom, px, py) { // px e py: o ponto da tela que fica parado
      const next = (clamp(zoom, STEPS[0], STEPS[STEPS.length - 1]) * ART.SIDE) / ratioNow();
      view = { x: px - ((px - view.x) * next) / view.s, y: py - ((py - view.y) * next) / view.s, s: next };
      draw();
    }
    function stepZoom(dir, px, py) {
      const now = zoomNow();
      const next = dir > 0 ? STEPS.find((z) => z > now * 1.02) : STEPS.slice().reverse().find((z) => z < now * 0.98);
      if (next) setZoom(next, px === undefined ? canvas.clientWidth / 2 : px, py === undefined ? canvas.clientHeight / 2 : py);
    }
    function fit() {
      const { cols, rows } = M.sizeOf(floor());
      const top = s.gm ? OPTIONS : 0; // a barra de opções não pode cobrir o mapa
      const [w, hh] = [canvas.clientWidth, canvas.clientHeight - top];
      if (!w) return;
      const room = Math.min((w - 12) / cols, (hh - 12) / rows) * ratioNow(); // 6 pixels livres em cada lado
      const side = clamp(M.fitSide(room, ratioNow()), STEPS[0] * ART.SIDE, 6 * ART.SIDE) / ratioNow();
      view = { x: (w - cols * side) / 2, y: top + (hh - rows * side) / 2, s: side };
      draw();
    }
    function draw() {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; if (canvas.isConnected) paint(); });
    }
    const fixedSize = (it) => { const d = M.defOf(it); return d && !d.grow; };
    function handlesOf(it, reach) { // reach: a que distância o ponteiro pega uma alça, em pixels
      const turned = (x, y) => { const a = ((it.rot || 0) * Math.PI) / 180; return { x: it.x + x * Math.cos(a) - y * Math.sin(a), y: it.y + x * Math.sin(a) + y * Math.cos(a) }; };
      const out = {};
      if (it.k === 'token') { const r = M.tokenRadius(it) * 0.71; out.size = { x: it.x + r, y: it.y + r }; }
      if (it.k === 'circle' || it.k === 'light') out.size = { x: it.x + it.r, y: it.y };
      if (it.k === 'rect' || (it.k === 'obj' && !fixedSize(it)) || (it.k === 'door' && !fixedSize(it) && !M.defOf(it).wall)) out.size = turned(it.w / 2, it.h / 2);
      if (it.k === 'obj' || it.look) out.rot = turned(0, -(it.h || it.size || 1) / 2 - 26 / view.s);
      // peça pequena na tela: a alça de tamanho taparia ela, e arrastar viraria aumentar
      if (out.size && Math.hypot(out.size.x - it.x, out.size.y - it.y) * view.s < reach * 1.7) delete out.size;
      return out;
    }
    const css = (name, fallback) => getComputedStyle(canvas).getPropertyValue(name).trim() || fallback;

    function setMotion(on) { K.motion.set(on); draw(); }
    function paint() {
      const start = performance.now();
      const ratio = ratioNow();
      const w = canvas.clientWidth;
      const hh = canvas.clientHeight;
      if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(hh * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(hh * ratio); }
      const c = canvas.getContext('2d');
      const g = gesture;
      // o que ainda não foi posto aparece no lugar, já com luz e sombra
      const spot = tool === 'door' && hover && !(g && g.type !== 'door') ? doorSpot(hover, opt.door, opt.doorWide) : null;
      const ghosts = spot && spot.ok ? [spot.it] : stamp && stamp.items && stamp.at ? stampItems() : [];
      const rows = (g && g.rows) || (spot && spot.ok && spot.rows);
      const shown = rows || ghosts.length ? Object.assign({}, scene, {
        floors: rows ? scene.floors.map((f) => (f.id === floorId ? Object.assign({}, f, { rows }) : f)) : scene.floors,
        items: ghosts.length ? scene.items.concat(ghosts.map((it, i) => Object.assign({ z: 1e9 + i, l: scene.layers[0].id }, it, { id: 'ghost' + i, f: floorId }))) : scene.items
      }) : scene;
      const next = paintScene(c, shown, { view, ratio, floorId, gm: s.gm, dimDark: true, lift, t: K.motion.on() ? instant : undefined });
      c.setTransform(ratio * view.s, 0, 0, ratio * view.s, ratio * view.x, ratio * view.y);
      const px = 1 / view.s;
      const [accent, good, bad] = [css('--ambar', '#f0b85a'), '#5fd38a', '#ff6b57'];
      const outline = (it, grow) => {
        c.save();
        if (it.k === 'light') { c.setLineDash([6 * px, 5 * px]); c.beginPath(); c.arc(it.x, it.y, it.r, 0, 7); c.stroke(); } else if (it.w && it.k !== 'rect') { c.translate(it.x, it.y); c.rotate(((it.rot || 0) * Math.PI) / 180); c.strokeRect(-it.w / 2, -it.h / 2, it.w, it.h); } else { const b = M.boundsOf(it); c.strokeRect(b.x - grow, b.y - grow, b.w + grow * 2, b.h + grow * 2); }
        c.restore();
      };
      const cellBox = (x, y, w2, h2, color) => { c.strokeStyle = color; c.strokeRect(x, y, w2, h2); };
      c.lineWidth = 2 * px;
      c.strokeStyle = accent;
      const items = chosen().map((it) => lift.get(it.id) || it);
      items.forEach((it) => outline(it, 3 * px));
      if (items.length === 1) Object.values(handlesOf(items[0], wide.matches ? 9 : 18)).forEach((p) => { c.fillStyle = '#ffffff'; c.beginPath(); c.arc(p.x, p.y, 6 * px, 0, 7); c.fill(); c.stroke(); });
      if (spot) { spot.cells.forEach(([x, y]) => cellBox(x, y, 1, 1, spot.ok ? good : bad)); if (spot.ok && !spot.cells.length) { c.strokeStyle = good; outline(spot.it, 0); } }
      if (ghosts.length && stamp) { c.strokeStyle = accent; ghosts.forEach((it) => outline(it, 2 * px)); }
      if (stamp && stamp.build && stamp.at) drawBuild(c, px, good, bad, accent);
      if (g && g.draft) M.drawItem(c, g.draft, getImage, { gm: s.gm });
      if (g && g.box) { c.strokeStyle = accent; c.setLineDash([5 * px, 4 * px]); c.strokeRect(g.box.x, g.box.y, g.box.w, g.box.h); c.setLineDash([]); if (g.tag) label(c, px, g.tag, g.box.x + g.box.w / 2, g.box.y); }
      if (hover && !g && !spot) {
        const p = cellAt(hover);
        const back2 = (opt.brush - 1) >> 1;
        if (tool === 'paint') cellBox(p.x - back2, p.y - back2, opt.brush, opt.brush, accent);
        else if (tool === 'room' || tool === 'fill' || tool === 'crop' || (tool === 'wall' && !opt.trace)) cellBox(p.x, p.y, 1, 1, accent);
        else if (tool === 'wall') { const q = corner(hover); c.fillStyle = accent; c.beginPath(); c.arc(q.x, q.y, 5 * px, 0, 7); c.fill(); } else if (tool === 'pick') { const it = pick(hover); c.strokeStyle = accent; if (it) outline(it, 2 * px); else cellBox(p.x, p.y, 1, 1, accent); }
      }
      if (found) {
        const left = (found.until - performance.now()) / FOUND_FOR;
        if (left > 0) {
          const b = M.boundsOf(found.it);
          c.strokeStyle = accent;
          c.lineWidth = 3 * px;
          c.beginPath(); c.arc(b.x + b.w / 2, b.y + b.h / 2, Math.hypot(b.w, b.h) / 2 + (calm.matches ? 8 : 6 + 40 * ((left * 3) % 1)) * px, 0, 7); c.stroke();
          draw();
        } else found = null;
      }
      // até 4 quadros por segundo. Num aparelho lento a espera cresce, para a animação nunca passar de um décimo do tempo dele
      if (next && !waiting) waiting = setTimeout(() => { waiting = 0; instant += next; draw(); }, Math.max(250 * next, (performance.now() - start) * 10));
      if (g && g.type === 'measure') {
        const { a, b } = g;
        c.strokeStyle = accent;
        c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
        const cells = scene.grid.type === 'hex' ? Math.round(Math.hypot(b.x - a.x, b.y - a.y)) : Math.max(Math.abs(Math.floor(b.x) - Math.floor(a.x)), Math.abs(Math.floor(b.y) - Math.floor(a.y)));
        label(c, px, ctx.plural(cells, 'casa', 'casas') + ' · ' + K.metres(cells, scene.grid.unit) + ' m', b.x, b.y);
      }
    }
    function label(c, px, text, x, y) {
      c.save();
      c.translate(x, y);
      c.scale(px, px);
      c.font = '700 15px Figtree, system-ui, sans-serif'; c.textAlign = 'center';
      c.lineWidth = 5; c.lineJoin = 'round'; c.strokeStyle = 'rgba(0,0,0,0.85)'; c.strokeText(text, 0, -14); c.fillStyle = '#ffffff'; c.fillText(text, 0, -14);
      c.restore();
    }

    /* ---------- 4. PORTAS ----------
       Onde a porta entraria: { ok, it, cells: casas de parede que ela ocupa, rows: chão já com a parede que faltava }.
       O lado é descoberto sozinho, e um vão de uma parede é fechado para ela caber. */
    function doorSpot(p, id, size) {
      const d = ART.DOORS[id];
      const it = M.pieceItem(id, true);
      const wide2 = d.grow && size ? size : d.w;
      if (!d.wall) {
        it.rot = opt.doorTurn * 90;
        const [a, b] = M.spanOf(it);
        return { ok: true, it: Object.assign(it, M.snap(Object.assign({}, scene.grid, { snap: true }), p.x, p.y, a, b)), cells: [], rows: null };
      }
      const { x, y } = cellAt(p);
      const { rows } = floor();
      const wall = (a, b) => M.isWall(M.cellAt(rows, a, b));
      const open = (a, b) => M.isFloor(M.cellAt(rows, a, b));
      const across = wall(x - 1, y) + wall(x + 1, y);
      const down = wall(x, y - 1) + wall(x, y + 1);
      const flat = across !== down ? across > down : open(x, y - 1) || open(x, y + 1) || !(open(x - 1, y) || open(x + 1, y)); // deitada: a parede corre de lado
      const from = -((wide2 - 1) >> 1);
      const at = (i) => (flat ? [x + from + i, y] : [x, y + from + i]);
      const cells = Array.from({ length: wide2 }, (_, i) => at(i));
      const ends = [at(-1), at(wide2)];
      const gaps = cells.filter(([a, b]) => !wall(a, b));
      const ok = cells.every(([a, b]) => M.cellAt(rows, a, b) !== '') && (!gaps.length || ends.every(([a, b]) => wall(a, b)));
      let fixed = null;
      if (ok && gaps.length) { const mat = M.cellAt(rows, ends[0][0], ends[0][1]); fixed = rows; gaps.forEach(([a, b]) => { fixed = M.fillRect(fixed, a, b, a, b, mat); }); }
      Object.assign(it, { w: wide2, h: 1, rot: flat ? 0 : 90, x: flat ? cells[0][0] + wide2 / 2 : x + 0.5, y: flat ? y + 0.5 : cells[0][1] + wide2 / 2 });
      return { ok, it, cells, rows: fixed };
    }
    function putDoor(p) {
      const spot = doorSpot(p, opt.door, opt.doorWide);
      if (!spot.ok) throw fail(spot.cells.length > 1 ? 'Aqui não cabe: ela precisa de ' + spot.cells.length + ' casas de parede em linha.' : 'Toque numa parede, ou num vão entre duas paredes.');
      const taken = new Set(spot.cells.map(String));
      const old = scene.items.filter((it) => it.f === floorId && M.doorCells(it).some((q) => taken.has(String(q))));
      commit((spot.rows ? [floorOp(floor(), { rows: spot.rows })] : []).concat(old.map((it) => itemOp(it, null)), newOp(fresh(spot.it, topZ()))));
    }
    // Porta: aberta e fechada. Luz: acesa e apagada. É o que o toque duplo faz
    function flick(it) {
      const d = M.defOf(it);
      if (it.k === 'door' && d.states) { const keys = Object.keys(d.states); change([it], { state: it.state === 'open' || it.state === keys[1] ? keys[0] : keys[1] }); return true; }
      if (it.k === 'light' || (d && d.light)) { change([it], { off: !it.off }); return true; }
      return false;
    }

    /* ---------- 5. CARIMBO ----------
       Peças que seguem o ponteiro até serem postas. Vale para o acervo, a biblioteca, o conta-gotas e as construções. */
    function carry(next) {
      if (!free(layer(layerId)) && !scene.layers.some(free)) throw fail('Todas as camadas estão travadas. Destrave uma para pôr itens.');
      stamp = next;
      stamp.at = wide.matches ? hover : center();
      tool = 'stamp';
      selected = new Set();
      if (!wide.matches) { box.classList.remove('is-open'); ctx.toast(next.build ? 'Arraste a construção até o lugar e toque nela para pôr.' : 'Toque para pôr. Dois dedos movem o mapa.'); }
      renderTools();
      renderPanel();
      canvas.focus({ preventScroll: true });
      draw();
    }
    const carrySet = (set, name, once) => carry({ items: set.items, w: set.w, h: set.h, name, once });
    const carryItems = (items, more) => { const set = M.structureFrom(items.map((it) => Object.assign({ x: 0, y: 0 }, it))); carry(Object.assign({ items: set.items, w: set.w, h: set.h, name: items.length === 1 ? nameOf(items[0]) : ctx.plural(items.length, 'peça', 'peças') }, more)); };
    function stampItems(at) {
      const p = at || stamp.at;
      const one = stamp.items.length === 1 && stamp.items[0];
      const c = M.snap(scene.grid, p.x, p.y, one && one.k === 'token' ? one.size || 1 : stamp.w, one && one.k === 'token' ? one.size || 1 : stamp.h);
      return stamp.items.map((it) => Object.assign({}, it, { x: round(it.x + c.x, 0.01), y: round(it.y + c.y, 0.01) }));
    }
    function turnStamp(flip) {
      if (stamp.build) {
        stamp.build = Object.assign({}, stamp.build, { floors: stamp.build.floors.map((f) => Object.assign({}, f, M.turnPart(f, flip ? 0 : 1, flip))) });
        stamp.image = null;
      } else {
        stamp.items = M.turnItems(stamp.items, flip ? 0 : 1, flip);
        if (!flip) [stamp.w, stamp.h] = [stamp.h, stamp.w];
      }
      draw();
    }
    function drop(at) {
      if (stamp.build) { placeBuild(); return; }
      const once = stamp.once;
      addItems(stampItems(at), !once);
      if (once) { stamp = null; setTool('select'); tab = 'sel'; renderTabs(); renderPanel(); }
    }

    // Construção: canto dela no andar atual e o que já existe embaixo
    function buildSpot() {
      const f = stamp.build.floors[0];
      const [cols, rows] = [f.rows[0].length, f.rows.length];
      return { x: Math.round(stamp.at.x - cols / 2), y: Math.round(stamp.at.y - rows / 2), cols, rows };
    }
    // Em que andar do mapa cai cada andar da construção: [{ f, target, order, dx, dy }]
    function buildFloors() {
      const at = buildSpot();
      const here = floor();
      const list = scene.floors;
      const first = stamp.build.floors[0].level || 0;
      return stamp.build.floors.map((f) => {
        const i = list.indexOf(here) + (f.level || 0) - first;
        const target = list[i] || null;
        const order = target ? target.order : i < 0 ? list[0].order + i : list[list.length - 1].order + i - list.length + 1;
        return { f, target, order, dx: at.x + (here.ox || 0) - ((target || here).ox || 0), dy: at.y + (here.oy || 0) - ((target || here).oy || 0) };
      });
    }
    const busyCells = (id) => { // casas do andar com alguma peça em cima
      const set = new Set();
      scene.items.forEach((it) => { if (it.f !== id || it.k === 'light' || it.k === 'entry' || it.pts) return; const b = M.boundsOf(it); for (let y = Math.floor(b.y + 0.05); y < b.y + b.h - 0.05; y++) for (let x = Math.floor(b.x + 0.05); x < b.x + b.w - 0.05; x++) set.add(x + ',' + y); });
      return set;
    };
    function drawBuild(c, px, good, bad, accent) {
      const at = buildSpot();
      const f = stamp.build.floors[0];
      if (!stamp.image) { const sc = K.sceneFrom('', Object.assign({}, stamp.build, { dark: 0, floors: [f] })); stamp.image = M.snapshot(sc, 'f1', ART.SIDE, getImage, { noGrid: true, bare: true }); }
      const { rows } = floor();
      const busy = busyCells(floorId);
      let [over, out] = [0, 0];
      const fits = (x, y) => {
        const [X, Y] = [at.x + x, at.y + y];
        const old = M.cellAt(rows, X, Y);
        if (old === '') { out++; return false; }
        if (M.isWall(old) || busy.has(X + ',' + Y)) { over++; return false; }
        return true; // chão liso não conta: é nele que se constrói
      };
      c.save();
      c.globalAlpha = 0.7;
      c.imageSmoothingEnabled = false;
      c.drawImage(stamp.image, at.x, at.y, at.cols, at.rows);
      c.globalAlpha = 0.3;
      f.rows.forEach((line, y) => {
        let from = 0;
        let last = null;
        for (let x = 0; x <= line.length; x++) {
          const now = x < line.length && line[x] !== EMPTY ? (fits(x, y) ? good : bad) : null;
          if (now === last) continue;
          if (last) { c.fillStyle = last; c.fillRect(at.x + from, at.y + y, x - from, 1); }
          from = x;
          last = now;
        }
      });
      c.restore();
      c.strokeStyle = accent;
      c.strokeRect(at.x, at.y, at.cols, at.rows);
      const lines = [over && ctx.plural(over, 'casa', 'casas') + ' por cima de paredes ou peças', out && ctx.plural(out, 'casa', 'casas') + ' fora do mapa'].filter(Boolean);
      if (!lines.length) lines.push('Cabe aqui');
      const [a, b] = [toCell(145, OPTIONS + 50), toCell(canvas.clientWidth - 145, canvas.clientHeight - 60)]; // o aviso fica à vista mesmo quando a construção passa da tela
      const [x, y] = [a.x < b.x ? clamp(at.x + at.cols / 2, a.x, b.x) : center().x, clamp(at.y, a.y, b.y)];
      lines.reverse().forEach((text, n) => label(c, px, text, x, y - n * 20 * px));
    }
    function placeBuild() {
      const ops = [];
      let z = topZ();
      const size = M.sizeOf(floor());
      const made = buildFloors();
      if (scene.floors.length + made.filter((q) => !q.target).length > M.MAX_FLOORS) throw fail('Um mapa vai até ' + M.MAX_FLOORS + ' andares.');
      made.forEach(({ f, target, order, dx, dy }) => {
        const id = target ? target.id : B.newId();
        const grid = (target ? target.rows : M.emptyRows(size.cols, size.rows)).map((r) => r.split(''));
        const covered = new Set();
        f.rows.forEach((line, y) => { for (let x = 0; x < line.length; x++) if (line[x] !== EMPTY && grid[y + dy] && grid[y + dy][x + dx] !== undefined) { grid[y + dy][x + dx] = line[x]; covered.add((x + dx) + ',' + (y + dy)); } });
        const rows = grid.map((r) => r.join(''));
        ops.push({ t: 'floor', id, before: target, after: target ? Object.assign({}, target, { rows }) : { id, name: f.name, order, bg: '', rows, ox: floor().ox || 0, oy: floor().oy || 0 } });
        const inside = (it) => covered.has(Math.floor(it.x) + ',' + Math.floor(it.y));
        if (target) scene.items.forEach((it) => { if (it.f === id && it.k !== 'token' && inside(it)) ops.push(itemOp(it, null)); }); // o que estava embaixo sai
        f.items.forEach((it) => { const now = Object.assign({}, it, { x: it.x + dx, y: it.y + dy }); if (now.x >= 0 && now.y >= 0 && now.x <= grid[0].length && now.y <= grid.length) ops.push(newOp(Object.assign(fresh(now, z++), { f: id }))); });
      });
      stamp = null;
      setTool('select');
      commit(ops);
    }

    /* ---------- 6. MOUSE E TOQUE ---------- */
    const slack = () => 6 / view.s;
    const pick = (p) => M.sortedItems(scene, floorId).reverse().find((it) => reachable(it) && M.hits(it, p.x, p.y, slack()));
    const screenPoint = (ev) => { const r = canvas.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; };
    const boxOf = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
    const cellsBox = (a, b) => { const q = boxOf(a, b); return { x: q.x, y: q.y, w: q.w + 1, h: q.h + 1 }; };
    const boxTag = (q) => q.w + ' × ' + q.h;
    const cancelGesture = () => { gesture = null; lift.clear(); draw(); };
    // canto de um desenho: encaixa no cruzamento mais perto quando o encaixe está ligado
    const corner = (p) => (scene.grid.snap && scene.grid.type !== 'hex' ? { x: Math.round(p.x), y: Math.round(p.y) } : p);
    const straight = (a, b) => (Math.abs(b.x - a.x) >= Math.abs(b.y - a.y) ? { x: b.x, y: a.y } : { x: a.x, y: b.y }); // Shift: só na horizontal ou na vertical
    const around = (rows) => (opt.around && M.isFloor(opt.mat) ? M.wallAround(floor().rows, rows, opt.around) : rows);

    function pinch() {
      const [a, b] = Array.from(pointers.values());
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 };
    }
    function down(ev) {
      closePops();
      if (document.activeElement && document.activeElement !== document.body && document.activeElement !== canvas) document.activeElement.blur(); // termina o campo que estava em edição
      canvas.setPointerCapture(ev.pointerId);
      const sp = screenPoint(ev);
      pointers.set(ev.pointerId, sp);
      if (pointers.size === 2) { cancelGesture(); gesture = { type: 'pinch', last: pinch() }; return; }
      if (pointers.size > 2) return;
      const p = toCell(sp.x, sp.y);
      const cell = cellAt(p);
      hover = p;
      if (ev.button === 1 || ev.button === 2 || space || tool === 'pan') { gesture = { type: 'pan', last: sp, still: true, menu: ev.button === 2 }; return; }
      if (tool === 'select') { downSelect(ev, sp, p); return; }
      if (tool === 'stamp') { downStamp(ev, sp, p); return; }
      if (tool === 'paint' || (tool === 'wall' && !opt.trace)) {
        const size = tool === 'paint' ? opt.brush : 1;
        const ch = tool === 'paint' ? opt.mat : opt.wall;
        const base = M.paintLine(floor().rows, cell, cell, size, ch);
        gesture = { type: 'paint', a: cell, last: cell, size, ch, base, rows: tool === 'paint' ? around(base) : base };
        draw();
        return;
      }
      if (tool === 'wall') { const a = corner(p); gesture = { type: 'trace', a }; return; }
      if (tool === 'room') { gesture = { type: 'room', a: cell }; move(ev); return; }
      if (tool === 'crop') { gesture = { type: 'crop', a: cell }; move(ev); return; }
      if (tool === 'fill' || tool === 'pick' || tool === 'door' || tool === 'light') { gesture = { type: tool }; draw(); return; }
      if (tool === 'pen') { gesture = { type: 'pen', pts: [p.x, p.y] }; return; }
      if (tool === 'measure') { gesture = { type: 'measure', a: p, b: p }; draw(); return; }
      if (tool === 'rect' || tool === 'circle') gesture = { type: tool, a: tool === 'circle' && scene.grid.snap ? M.snap(scene.grid, p.x, p.y, 1, 1) : corner(p) };
    }
    function downSelect(ev, sp, p) {
      const only = selected.size === 1 && chosen()[0];
      if (only) {
        const reach = ev.pointerType === 'mouse' ? 9 : 18;
        const handles = handlesOf(only, reach);
        const near = Object.keys(handles).find((k) => Math.hypot(handles[k].x - p.x, handles[k].y - p.y) <= reach / view.s);
        if (near) { gesture = { type: 'handle', handle: near, item: only }; return; }
      }
      const hit = pick(p);
      if (!hit) {
        if (ev.pointerType !== 'mouse') { gesture = { type: 'pan', last: sp, still: true, tap: true }; return; }
        gesture = { type: 'box', a: p, keep: ev.shiftKey ? new Set(selected) : new Set() };
        selected = gesture.keep;
        draw();
        return;
      }
      if (ev.shiftKey) { if (selected.has(hit.id)) selected.delete(hit.id); else selected.add(hit.id); } else if (!selected.has(hit.id)) selected = new Set([hit.id]);
      gesture = { type: 'move', a: p, main: hit, items: chosen() };
      showSelected();
    }
    function showSelected() { // no PC, escolher algo no mapa abre a aba Seleção
      if (selected.size && tab !== 'sel' && wide.matches) { tab = 'sel'; renderTabs(); }
      renderPanel();
      renderOptions();
      draw();
    }
    // Mouse: põe onde está. Dedo: a peça vai para onde ele tocou; a construção é arrastada e só um toque em cima dela confirma
    function downStamp(ev, sp, p) {
      gesture = { type: 'stamp', from: sp, still: true, sure: true, off: { x: 0, y: 0 } };
      if (stamp.build && ev.pointerType !== 'mouse' && stamp.at) {
        const at = buildSpot();
        if (p.x >= at.x && p.y >= at.y && p.x <= at.x + at.cols && p.y <= at.y + at.rows) { gesture.off = { x: stamp.at.x - p.x, y: stamp.at.y - p.y }; return; }
        gesture.sure = false;
      }
      stamp.at = p;
      draw();
    }
    function move(ev) {
      const sp = screenPoint(ev);
      const p = toCell(sp.x, sp.y);
      hover = p;
      if (pointers.has(ev.pointerId)) pointers.set(ev.pointerId, sp);
      const g = gesture;
      if (!g) {
        if (stamp && (ev.pointerType === 'mouse' || !stamp.build)) stamp.at = p;
        if (!['select', 'pan', 'measure', 'pen', 'rect', 'circle', 'light', 'build'].includes(tool)) draw();
        return;
      }
      const cell = cellAt(p);
      if (g.type === 'pinch') {
        if (pointers.size < 2) return;
        const now = pinch();
        view.x += now.x - g.last.x;
        view.y += now.y - g.last.y;
        setZoom((zoomNow() * now.d) / g.last.d, now.x, now.y);
        g.last = now;
      } else if (g.type === 'pan') {
        if (g.still && Math.hypot(sp.x - g.last.x, sp.y - g.last.y) < 5) return;
        g.still = false;
        view.x += sp.x - g.last.x;
        view.y += sp.y - g.last.y;
        g.last = sp;
      } else if (g.type === 'stamp') {
        if (Math.hypot(sp.x - g.from.x, sp.y - g.from.y) > 6) g.still = false;
        stamp.at = { x: p.x + g.off.x, y: p.y + g.off.y };
      } else if (g.type === 'paint') {
        if (cell.x === g.last.x && cell.y === g.last.y) return;
        if (ev.shiftKey) g.base = M.paintLine(floor().rows, g.a, straight(g.a, cell), g.size, g.ch); else g.base = M.paintLine(g.base, g.last, cell, g.size, g.ch);
        g.rows = tool === 'paint' ? around(g.base) : g.base;
        g.last = cell;
      } else if (g.type === 'room') {
        g.rows = around(M.fillRect(floor().rows, g.a.x, g.a.y, cell.x, cell.y, opt.mat));
        g.box = cellsBox(g.a, cell);
        g.tag = boxTag(g.box);
      } else if (g.type === 'crop') {
        g.box = cellsBox(g.a, cell);
        g.tag = boxTag(g.box);
      } else if (g.type === 'trace') {
        const b = ev.shiftKey ? straight(g.a, corner(p)) : corner(p);
        g.draft = Math.hypot(b.x - g.a.x, b.y - g.a.y) > 0.2 ? Object.assign({ k: 'wall', mat: opt.wall, show: opt.shown }, M.lineFrom([g.a.x, g.a.y, b.x, b.y])) : null;
      } else if (g.type === 'pen') {
        const n = g.pts.length;
        if (Math.hypot(p.x - g.pts[n - 2], p.y - g.pts[n - 1]) < 0.12 || n > 3000) return;
        g.pts.push(p.x, p.y);
        g.draft = Object.assign({ k: 'line', color: opt.pen.color, width: opt.pen.width }, M.lineFrom(g.pts));
      } else if (g.type === 'rect') {
        const q = boxOf(g.a, corner(p));
        g.draft = q.w > 0.1 && q.h > 0.1 ? { k: 'rect', x: q.x + q.w / 2, y: q.y + q.h / 2, w: q.w, h: q.h, color: opt.shape, width: 0.08 } : null;
      } else if (g.type === 'circle') {
        const r = Math.hypot(p.x - g.a.x, p.y - g.a.y);
        g.draft = r > 0.2 ? { k: 'circle', x: g.a.x, y: g.a.y, r: scene.grid.snap ? Math.max(0.5, round(r, 0.5)) : r, color: opt.shape, width: 0.08 } : null;
      } else if (g.type === 'measure') g.b = p;
      else if (g.type === 'box') {
        g.box = boxOf(g.a, p);
        const inside = (it) => { const b = M.boundsOf(it); return b.x < g.box.x + g.box.w && b.x + b.w > g.box.x && b.y < g.box.y + g.box.h && b.y + b.h > g.box.y; };
        selected = new Set(Array.from(g.keep).concat(scene.items.filter((it) => it.f === floorId && reachable(it) && inside(it)).map((it) => it.id)));
      } else if (g.type === 'move') moveItems(g, p);
      else if (g.type === 'handle') moveHandle(g, p);
      draw();
    }
    // Leva o item; um boneco também vira para o lado em que andou
    const walk = (it, dx, dy) => Object.assign({ x: it.x + dx, y: it.y + dy }, it.look && Math.hypot(dx, dy) > 0.3 && { rot: M.facing(dx, dy) });
    function moveItems(g, p) {
      if (!lift.size && Math.hypot(p.x - g.a.x, p.y - g.a.y) * view.s < 4) return; // toque tremido não é arrasto
      const m = g.main;
      const to = { x: m.x + p.x - g.a.x, y: m.y + p.y - g.a.y };
      if (g.items.length === 1 && M.doorCells(m).length) { // porta: procura a parede embaixo do ponteiro e vira para ela
        g.spot = doorSpot(to, m.a, m.w);
        lift.set(m.id, Object.assign({}, m, { x: g.spot.it.x, y: g.spot.it.y, rot: g.spot.it.rot }));
        return;
      }
      const freeForm = m.k === 'line' || m.k === 'circle' || m.k === 'rect' || m.k === 'wall';
      const [w, hh] = m.k === 'token' ? [m.size || 1, m.size || 1] : M.spanOf(m);
      let at = M.snap(scene.grid, to.x, to.y, w, hh);
      if (freeForm && scene.grid.snap) at = { x: m.x + Math.round(to.x - m.x), y: m.y + Math.round(to.y - m.y) }; // desenhos andam de casa em casa, sem sair do alinhamento
      g.items.forEach((it) => lift.set(it.id, Object.assign({}, it, walk(it, at.x - m.x, at.y - m.y))));
    }
    function moveHandle(g, p) {
      const it = g.item;
      const [dx, dy] = [p.x - it.x, p.y - it.y];
      const step = scene.grid.snap ? 0.5 : 0.05;
      const a = ((it.rot || 0) * Math.PI) / 180;
      const [cos, sin] = [Math.cos(a), Math.sin(a)];
      let patch;
      if (g.handle === 'rot') patch = { rot: (round((Math.atan2(dy, dx) * 180) / Math.PI + 90, !scene.grid.snap ? 1 : it.look ? 45 : 15) + 360) % 360 };
      else if (it.k === 'token') patch = { size: clamp(Math.round(Math.hypot(dx, dy) / 0.45), 1, 4) };
      else if (it.k === 'circle' || it.k === 'light') patch = { r: clamp(round(Math.hypot(dx, dy), step), 0.5, 50) };
      else { // o canto oposto fica parado
        const [cx, cy] = [it.x - (it.w / 2) * cos + (it.h / 2) * sin, it.y - (it.w / 2) * sin - (it.h / 2) * cos];
        const w = clamp(round((p.x - cx) * cos + (p.y - cy) * sin, step), step, 200);
        const hh = clamp(round((p.y - cy) * cos - (p.x - cx) * sin, step), step, 200);
        patch = { w, h: hh, x: round(cx + (w / 2) * cos - (hh / 2) * sin, 0.01), y: round(cy + (w / 2) * sin + (hh / 2) * cos, 0.01) };
      }
      lift.set(it.id, Object.assign({}, it, patch));
    }
    function up(ev) {
      if (!pointers.delete(ev.pointerId)) return;
      const g = gesture;
      const touch = ev.pointerType !== 'mouse';
      if (g && g.type === 'pinch') { if (!pointers.size) { gesture = null; const z = Math.round(zoomNow() * 4) / 4; if (z > 1) setZoom(z, g.last.x, g.last.y); } return; }
      gesture = null;
      if (!g) return;
      if (ev.type === 'pointercancel') { cancelGesture(); return; }
      const p = toCell(screenPoint(ev).x, screenPoint(ev).y);
      const at = cellAt(p);
      if (g.type === 'paint' || g.type === 'room') { if (g.rows) commit(paintOps(same(g.rows, floor().rows) ? floor().rows : g.rows)); } else if (g.type === 'fill') commit(paintOps(M.flood(floor().rows, at.x, at.y, opt.mat)));
      else if (g.type === 'door') run(putDoor)(p);
      else if (g.type === 'pick') run(takeSample)(p);
      else if (g.type === 'light') { const q = scene.grid.snap ? M.snap(scene.grid, p.x, p.y, 1, 1) : p; run(() => addItems([{ k: 'light', x: q.x, y: q.y, r: opt.radius, color: opt.light, power: 1 }], true))(); } else if (g.type === 'crop') { if (g.box) run(keepBuilding)(g.box); } else if (g.type === 'stamp') { if (!stamp.build || !touch || (g.sure && g.still)) run(drop)(); else renderOptions(); } else if (g.draft) run(() => addItems([g.draft], true))();
      else if (g.type === 'move' || g.type === 'handle') {
        const moved = new Map(lift);
        lift.clear();
        if (!moved.size && g.type === 'move') tapItem(g.main);
        if (g.spot && !g.spot.ok) ctx.toast('A porta precisa de uma parede.');
        else commit((g.spot && g.spot.rows ? [floorOp(floor(), { rows: g.spot.rows })] : []).concat((g.items || [g.item]).filter((it) => moved.has(it.id) && itemNow(it)).map((it) => {
          const m = moved.get(it.id);
          const patch = {};
          ['x', 'y', 'w', 'h', 'r', 'rot', 'size'].forEach((k) => { if (m[k] !== it[k]) patch[k] = m[k]; }); // só o que o arrasto mudou, sem pisar no que outra pessoa editou
          return itemOp(itemNow(it), patch);
        })));
      } else if (g.type === 'pan' && g.still && g.menu) openMenu(ev, p);
      else if (g.type === 'pan' && g.still && g.tap && selected.size) { selected = new Set(); renderPanel(); renderOptions(); } else if (g.type === 'box') showSelected();
      if (touch) { hover = null; if (stamp && !stamp.build) stamp.at = null; }
      draw();
    }
    function tapItem(it) { // dois toques seguidos no mesmo item
      const now = Date.now();
      if (s.gm && lastTap.id === it.id && now - lastTap.at < 400 && itemNow(it) && flick(itemNow(it))) lastTap = { id: '', at: 0 }; else lastTap = { id: it.id, at: now };
    }
    // Conta-gotas: o que está embaixo vira a ferramenta certa, já regulada
    function takeSample(p) {
      const it = pick(p);
      if (it) {
        if (it.k === 'door') { Object.assign(opt, { door: it.a, doorWide: it.w, doorTurn: Math.round((it.rot || 0) / 90) % 4 }); setTool('door'); } else if (it.k === 'light') { Object.assign(opt, { light: it.color, radius: it.r }); setTool('light'); } else if (it.k === 'wall') { Object.assign(opt, { wall: it.mat, trace: true, shown: it.show }); setTool('wall'); } else if (it.k === 'line') { opt.pen = { name: '', color: it.color, width: it.width }; setTool('pen'); } else if (it.k === 'rect' || it.k === 'circle') { opt.shape = it.color; setTool(it.k); } else carryItems([it]);
        return;
      }
      const c = cellAt(p);
      const ch = M.cellAt(floor().rows, c.x, c.y);
      if (!ch) return;
      if (M.isWall(ch)) { Object.assign(opt, { wall: ch, trace: false }); setTool('wall'); } else { useMat(ch); setTool('paint'); }
    }

    /* ---------- 7. TECLADO ---------- */
    function keydown(ev) {
      const t = ev.target;
      if (!t.closest || t.closest('dialog') || t.matches('textarea, input:not([type="checkbox"], [type="range"], [type="color"])')) return; // escrevendo
      if (!ev.ctrlKey && !ev.metaKey && t.matches('input, select')) return; // setas e letras mexem no próprio campo
      const key = ev.key.toLowerCase();
      const act = (fn) => { ev.preventDefault(); run(fn)(); };
      if (ev.ctrlKey || ev.metaKey) {
        if (key === 'z') act(ev.shiftKey ? forth : back);
        else if (key === 'y') act(forth);
        else if (key === 's' && s.flush) act(s.flush);
        else if (key === 'a') act(() => { setTool('select'); selected = new Set(scene.items.filter((it) => it.f === floorId && reachable(it)).map((it) => it.id)); showSelected(); });
        else if (key === 'c' && selected.size) act(copySelected);
        else if (key === 'v' && clipboard.length) act(() => carryItems(clipboard, { once: true }));
        else if (key === 'd' && selected.size) act(() => copies(chosen(), 1));
        else if (key === 'f') act(() => openQuick('aqui'));
        return;
      }
      if (key === '/') { act(() => openQuick('tudo')); return; }
      if (ev.altKey) return;
      if (key === ' ' && !t.matches('button, a')) { ev.preventDefault(); space = true; stage.classList.add('is-pan'); return; }
      if (key === 'escape') { act(() => { if (closePops()) return; cancelGesture(); stamp = null; selected = new Set(); setTool('select'); }); return; }
      if (key === 'x') { if (stamp) act(() => turnStamp(ev.shiftKey)); else if (tool === 'door') act(() => { opt.doorTurn = (opt.doorTurn + 1) % 4; draw(); }); else if (selected.size) act(() => turnSelected(ev.shiftKey ? 0 : 1, ev.shiftKey)); return; }
      if ((key === 'delete' || key === 'backspace') && selected.size) { act(removeSelected); return; }
      const arrow = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
      if (stamp && (arrow || (key === 'enter' && !t.matches('button, a')))) { // sem mouse: as setas levam a peça e Enter põe
        act(() => {
          if (!stamp.at) stamp.at = center();
          else if (arrow) stamp.at = { x: stamp.at.x + arrow[0], y: stamp.at.y + arrow[1] };
          else drop();
          draw();
        });
        return;
      }
      if (arrow && selected.size) { act(() => change(chosen(), (it) => walk(it, arrow[0], arrow[1]))); return; }
      if (key === '+' || key === '=') { act(() => stepZoom(1)); return; }
      if (key === '-') { act(() => stepZoom(-1)); return; }
      if (key === '0') { act(fit); return; }
      if (s.gm && (key === 'pageup' || key === 'pagedown')) { act(() => stepFloor(key === 'pageup' ? 1 : -1)); return; }
      if (key === 'e' && s.gm) { act(() => { opt.mat = EMPTY; setTool('paint'); }); return; }
      const next = TOOLS.find((x) => x.key.toLowerCase() === key && (s.gm || !x.gm));
      if (next) act(() => setTool(next.id));
    }
    const copySelected = () => { clipboard = B.clone(chosen()); ctx.toast(ctx.plural(clipboard.length, 'item copiado.', 'itens copiados.') + ' Ctrl+V cola.'); };

    /* ---------- 8. TELA ---------- */
    const canvas = h('canvas', 'mp-canvas');
    canvas.setAttribute('role', 'img');
    canvas.tabIndex = -1;
    const stage = h('div', 'mp-stage', canvas);
    const head = h('div', 'mp-head');
    const tools = h('div', 'mp-tools');
    const options = h('div', 'mp-opts');
    const pop = h('div', 'mp-pop');
    const tabs = h('div', 'mp-side__tabs');
    const body = h('div', 'mp-side__body');
    const groups = h('div', 'mp-groups');
    const feed = h('div', 'mp-feed');
    const state = h('span', 'mp-state');
    feed.setAttribute('aria-live', 'polite');
    const title = h('h1', 'visually-hidden', 'Editor de mapas');
    title.tabIndex = -1;
    pop.hidden = true;
    const quickB = () => iconButton('search', 'Busca rápida (/)', () => openQuick('tudo')); // no PC fica no cabeçalho; no celular, junto do zoom
    stage.append(options, pop, feed, h('div', 'mp-zoom', quickB(), iconButton('minus', 'Afastar', () => stepZoom(-1)), iconButton('fit', 'Ver o mapa todo (0)', fit), iconButton('plus', 'Aproximar', () => stepZoom(1))));
    const grip = button('', 'mp-side__grip', () => showDrawer(false));
    grip.setAttribute('aria-label', 'Fechar a gaveta');
    const box = h('div', 'mp-editor', title, head, tools, stage, h('aside', 'mp-side', grip, tabs, body), groups);
    function showDrawer(open) { // só no celular: no PC o painel está sempre à vista
      box.classList.toggle('is-open', open);
      renderTools();
      renderTabs();
      renderPanel(true);
      if (!open || !selected.size) return;
      resized();
      const b = M.boundsOf(chosen()[0]); // a gaveta não pode esconder a peça que está sendo ajustada
      const [x, y] = [view.x + (b.x + b.w / 2) * view.s, view.y + (b.y + b.h / 2) * view.s];
      if (x < 20 || y < 20 || x > canvas.clientWidth - 20 || y > canvas.clientHeight - 20) { view.x += canvas.clientWidth / 2 - x; view.y += canvas.clientHeight / 2 - y; }
      draw();
    }

    // Cabeçalho: os botões são sempre os mesmos. Trocá-los ao sair de um campo do painel engoliria o clique que tirou o foco dele
    const mapName = h('span', 'mp-name');
    const undoB = iconButton('undo', 'Desfazer (Ctrl+Z)', back);
    const redoB = iconButton('redo', 'Refazer (Ctrl+Y)', forth);
    const showB = ghost('Mostrar aos jogadores', () => setScene({ shown: floorId }));
    const floorPick = select([], '', goFloor);
    let floorNames = [];
    floorPick.setAttribute('aria-label', 'Andar');
    const invite = s.kind === 'table' && button(s.id, 'mp-code', async () => {
      const link = location.href.split('#')[0] + '#/mapas/' + s.id;
      ctx.toast(await ctx.copyText(link) ? 'Convite copiado. Mande o link para o grupo.' : 'Código da mesa: ' + s.id);
    });
    if (invite) invite.title = 'Copiar o convite da mesa';
    head.append(...[iconButton('back', 'Voltar', () => ctx.go('mapas', s.kind === 'table' ? 'mesas' : '')), mapName, s.kind === 'map' && state, invite, h('span', 'mp-gap'), showB, floorPick, quickB(), undoB, redoB].filter(Boolean));
    function renderHead() {
      const names = scene.floors.map((f) => [f.id, f.name + (s.kind === 'table' && f.id === scene.shown ? ' (na mesa)' : '')]).reverse();
      canvas.setAttribute('aria-label', 'Mapa ' + scene.name + ', andar ' + floor().name);
      mapName.textContent = scene.name;
      undoB.disabled = !undo.length;
      redoB.disabled = !redo.length;
      showB.hidden = s.kind !== 'table' || !s.gm || floorId === scene.shown;
      floorPick.hidden = !s.gm || names.length < 2;
      if (!same(names, floorNames)) { floorNames = names; floorPick.replaceChildren(...names.map(([id, text]) => { const o = h('option', '', text); o.value = id; return o; })); }
      floorPick.value = floorId;
    }
    function setTool(id) {
      tool = id;
      if (id !== 'stamp') stamp = null;
      const t = TOOLS.find((x) => x.id === id);
      if (t) part = t.in === 'draw' ? 'build' : t.in;
      if (id !== 'select' && selected.size) { selected = new Set(); renderPanel(); }
      if (!wide.matches && t && box.classList.contains('is-open')) { box.classList.remove('is-open'); renderTabs(); }
      renderTools();
      draw();
      if (id === 'build') chooseBuilding();
    }
    function renderTools() {
      closePops();
      const list = TOOLS.filter((t) => (s.gm || !t.gm) && (wide.matches || (t.in === 'draw' ? 'build' : t.in) === part));
      tools.replaceChildren(...list.flatMap((t, i) => {
        const b = iconButton(t.id, t.name + ' (' + t.key + ')', () => setTool(t.id), t.id === tool);
        return i && list[i - 1].in !== t.in ? [h('span', 'mp-tools__gap'), b] : [b];
      }));
      stage.dataset.tool = tool;
      box.dataset.part = part;
      renderGroups();
      renderOptions();
    }
    // Celular: cada grupo mostra as ferramentas dele ou abre a gaveta
    const PARTS = [['move', 'pan', 'Mover'], ['build', 'wall', s.gm ? 'Construir' : 'Desenhar'], ['lib', 'pieces', 'Peças'], s.kind === 'table' ? ['table', 'people', 'Mesa'] : ['table', 'map', 'Mapa']];
    const tabsOf = { move: ['sel'], build: [], lib: ['lib'], table: s.gm ? ['map', 'layers'].concat(s.kind === 'table' ? 'dice' : []) : ['dice'] };
    function renderGroups() {
      groups.replaceChildren(...PARTS.filter(([id]) => id !== 'table' || s.gm || s.kind === 'table').map(([id, name, text]) => {
        const b = button('', 'mp-group', () => {
          const inDrawer = id === 'lib' || id === 'table';
          const open = inDrawer && !(part === id && box.classList.contains('is-open')); // tocar de novo recolhe
          part = id;
          if (!inDrawer) { const t = TOOLS.find((x) => x.id === tool); if (!t || (t.in === 'draw' ? 'build' : t.in) !== id) setTool(id === 'move' ? 'select' : s.gm ? 'paint' : 'pen'); }
          if (inDrawer && !tabsOf[id].includes(tab)) tab = tabsOf[id][0];
          showDrawer(open);
        });
        b.append(icon(name), h('span', '', text));
        b.setAttribute('aria-pressed', String(id === part));
        return b;
      }));
    }

    /* ---------- 9. BARRA DE OPÇÕES ---------- */
    let menu = null; // menu do botão direito
    function closePops() {
      const open = !pop.hidden || Boolean(menu);
      pop.hidden = true;
      if (menu) { menu.remove(); menu = null; }
      return open;
    }
    function useMat(ch) {
      if (ch !== opt.mat && opt.mat !== EMPTY) opt.recent = [opt.mat].concat(opt.recent.filter((x) => x !== opt.mat && x !== ch)).slice(0, 4);
      opt.mat = ch;
    }
    // Janelinha com todas as opções: sections [[título, [{ id, name, thumb }]]]
    function openPop(sections, value, onPick) {
      if (!pop.hidden) { pop.hidden = true; return; }
      pop.replaceChildren(...sections.flatMap(([name, list]) => [h('h3', 'mp-pop__title', name), h('div', 'mp-pop__grid', ...list.map((x) => {
        const b = button('', 'mp-pick', () => { pop.hidden = true; onPick(x.id); renderTools(); draw(); });
        b.append(x.thumb(), h('span', '', x.name));
        b.setAttribute('aria-pressed', String(x.id === value));
        return b;
      }))]));
      pop.hidden = false;
      pop.scrollTop = 0;
      const now = pop.querySelector('[aria-pressed="true"]') || pop.querySelector('button');
      if (now) now.focus({ preventScroll: true });
    }
    const floorsList = () => ['Pisos', Object.entries(ART.FLOORS).map(([id, f]) => ({ id, name: f.name, thumb: () => K.materialThumb(id) }))];
    const wallsList = () => ['Paredes', Object.entries(ART.WALLS).map(([id, w]) => ({ id, name: w.name, thumb: () => K.materialThumb(id) }))];
    const doorsList = () => [[true, 'Na parede'], [false, 'No chão']].map(([wall, name]) => [name, Object.values(ART.DOORS).filter((d) => Boolean(d.wall) === wall).map((d) => ({ id: d.id, name: d.name, thumb: () => K.pieceThumb(M.pieceItem(d.id, true), 44) }))]);
    const picker = (thumb, name, label2, open) => { const b = button('', 'mp-mat', open); b.append(thumb, h('span', '', name), icon('down')); b.setAttribute('aria-label', label2 + ': ' + name + '. Trocar'); return b; };

    function renderOptions() {
      const again = (fn) => (v) => { fn(v); renderOptions(); draw(); };
      const tag = (text, el) => h('label', 'mp-opt', text, el);
      const small = (name, text, fn, pressed) => iconButton(name, text, fn, pressed);
      const swatch = (text, color, active, fn) => {
        const b = button(text, 'mp-swatch', () => { fn(); renderOptions(); });
        b.style.setProperty('--dot', color || 'transparent');
        b.setAttribute('aria-pressed', String(active));
        return b;
      };
      const erase = () => { const b = small('trash', 'Apagar (E)', again(() => useMat(EMPTY)), opt.mat === EMPTY); b.classList.add('mp-erase'); return b; };
      const material = () => [
        picker(opt.mat === EMPTY ? icon('trash') : K.materialThumb(opt.mat), matName(opt.mat), 'Material', () => openPop([floorsList(), wallsList()], opt.mat, useMat)),
        ...opt.recent.filter((ch) => ch !== opt.mat).slice(0, 3).map((ch) => { const b = button(K.materialThumb(ch), 'mp-ibtn', again(() => useMat(ch))); b.title = matName(ch); b.setAttribute('aria-label', matName(ch)); return b; }),
        erase()
      ];
      const walls = () => tag('Parede em volta', select([['', 'Nenhuma']].concat(Object.entries(ART.WALLS).map(([ch, w]) => [ch, w.name])), opt.around, (v) => { opt.around = v; }));
      let list = [];
      if (tool === 'paint') list = material().concat(tag('Pincel', select([1, 2, 3, 5, 7].map((n) => [String(n), n + ' × ' + n]), String(opt.brush), (v) => { opt.brush = Number(v); })), walls());
      else if (tool === 'room') list = material().concat(walls());
      else if (tool === 'fill') list = material();
      else if (tool === 'wall') {
        list = [picker(K.materialThumb(opt.wall), matName(opt.wall), 'Material da parede', () => openPop([wallsList()], opt.wall, (ch) => { opt.wall = ch; })),
          ...[[false, 'Casas'], [true, 'Linha fina']].map(([v, text]) => { const b = button(text, 'mp-swatch mp-swatch--plain', again(() => { opt.trace = v; opt.shown = !floor().bg; })); b.setAttribute('aria-pressed', String(opt.trace === v)); return b; }),
          opt.trace && check('Aparece no mapa', opt.shown, (v) => { opt.shown = v; })];
      } else if (tool === 'door') {
        const d = ART.DOORS[opt.door];
        list = [picker(K.pieceThumb(M.pieceItem(opt.door, true), 32), d.name, 'Tipo', () => openPop(doorsList(), opt.door, (id) => { opt.door = id; opt.doorWide = ART.DOORS[id].w; opt.doorTurn = 0; })),
          d.wall && d.grow && tag('Largura', select([1, 2, 3, 4, 5, 6].map((n) => [String(n), ctx.plural(n, 'casa', 'casas')]), String(opt.doorWide || d.w), (v) => { opt.doorWide = Number(v); })),
          !d.wall && small('rotate', 'Girar (X)', () => { opt.doorTurn = (opt.doorTurn + 1) % 4; draw(); }),
          h('span', 'mp-opt', d.wall ? 'Toque numa parede' : 'Toque no chão')];
      } else if (tool === 'pick') list = [h('span', 'mp-opt', 'Toque numa peça, numa porta ou numa casa para copiar')];
      else if (tool === 'build') list = [primary('Escolher construção', () => chooseBuilding()), ghost('Guardar parte do mapa', () => setTool('crop'))];
      else if (tool === 'crop') list = [h('span', 'mp-opt', 'Arraste em volta da parte que você quer guardar'), ghost('Cancelar', () => setTool('select'))];
      else if (tool === 'stamp' && stamp) {
        const one = stamp.items && stamp.items.length === 1 && M.defOf(stamp.items[0]);
        list = [h('strong', 'mp-opt', stamp.name), small('rotate', 'Girar (X)', () => turnStamp(false)), small('flip', 'Espelhar (Shift+X)', () => turnStamp(true)),
          one && one.tints && stamp.items[0].k === 'obj' && swatches(one.tints, stamp.items[0].tint, (i) => { stamp.items[0] = Object.assign({}, stamp.items[0], { tint: i }); draw(); }),
          stamp.build && !wide.matches && primary('Pôr aqui', () => drop()),
          ghost('Pronto', () => setTool('select'))];
      } else if (tool === 'pen') {
        list = PENS.map((q) => swatch(q.name, q.color, opt.pen.name === q.name, () => { opt.pen = Object.assign({}, q); }));
        list.push(tag('Cor', colorInput(opt.pen.color, (v) => { opt.pen.color = v; })), tag('Espessura', slider(opt.pen.width, 0.05, 3, 0.05, (v) => { opt.pen.width = v; }, () => {})));
      } else if (tool === 'rect' || tool === 'circle') list = [tag('Cor', colorInput(opt.shape, (v) => { opt.shape = v; }))];
      else if (tool === 'light') list = [tag('Cor', colorInput(opt.light, (v) => { opt.light = v; })), tag('Alcance', slider(opt.radius, 1, 20, 0.5, (v) => { opt.radius = v; }, () => {}))];
      else if (tool === 'select' && selected.size && !wide.matches) {
        const one = selected.size === 1 && chosen()[0];
        list = [h('strong', 'mp-opt', one ? nameOf(one) : ctx.plural(selected.size, 'item', 'itens')), chosen().some(turns) && small('rotate', 'Girar', () => turnSelected(1, false)), chosen().some(turns) && small('flip', 'Espelhar', () => turnSelected(0, true)), small('copy', 'Duplicar', () => copies(chosen(), 1)), small('trash', 'Apagar', removeSelected),
          ghost('Ajustar', () => { part = 'move'; tab = 'sel'; showDrawer(true); })];
      }
      const nodes = !wide.matches && box.classList.contains('is-open') && tool !== 'stamp' ? [] : list.filter(Boolean); // com a gaveta aberta sobra pouco mapa
      options.replaceChildren(...nodes);
      options.hidden = !nodes.length;
    }
    // Botão direito: as ações da peça embaixo do ponteiro
    function openMenu(ev, p) {
      const hit = pick(p);
      if (hit && !selected.has(hit.id)) { selected = new Set([hit.id]); tool = 'select'; tab = 'sel'; renderTools(); renderTabs(); renderPanel(); }
      const items = hit ? chosen() : [];
      const d = hit && items.length === 1 && M.defOf(hit);
      const acts = [];
      if (hit) {
        if (s.gm && hit.k === 'door' && d && d.states) Object.entries(d.states).filter(([id]) => id !== hit.state).forEach(([id, text]) => acts.push(['Deixar ' + text.toLowerCase(), () => change([hit], { state: id })]));
        if (items.length === 1 && (hit.k === 'light' || (d && d.light))) acts.push([hit.off ? 'Acender' : 'Apagar a luz', () => flick(itemNow(hit))]);
        if (items.some(turns)) acts.push([hit.look && items.length === 1 ? 'Virar' : 'Girar 90°', () => turnSelected(1, false)], ['Espelhar', () => turnSelected(0, true)]);
        acts.push(['Duplicar', () => copies(chosen(), 1)], ['Copiar', copySelected], ['Trazer para a frente', () => reorder(true)], ['Mandar para trás', () => reorder(false)]);
        if (s.gm) { const all = items.every((it) => it.hidden); acts.push([all ? 'Mostrar aos jogadores' : 'Esconder dos jogadores', () => change(chosen(), { hidden: !all })]); }
        acts.push(['Guardar na biblioteca', saveToLibrary], ['Apagar', removeSelected, true]);
      } else if (clipboard.length) acts.push(['Colar aqui', () => { carryItems(clipboard, { once: true }); drop(p); }]);
      if (!acts.length) return;
      menu = h('div', 'mp-menu', ...acts.map(([text, fn, red]) => { const b = button(text, 'mp-menu__item' + (red ? ' mp-menu__item--danger' : ''), () => { closePops(); return fn(); }); b.setAttribute('role', 'menuitem'); return b; }));
      menu.setAttribute('role', 'menu');
      stage.append(menu);
      const r = stage.getBoundingClientRect();
      menu.style.left = clamp(ev.clientX - r.left, 4, Math.max(4, r.width - menu.offsetWidth - 4)) + 'px';
      menu.style.top = clamp(ev.clientY - r.top, 4, Math.max(4, r.height - menu.offsetHeight - 4)) + 'px';
      menu.firstChild.focus({ preventScroll: true });
      on(menu, 'keydown', (e) => { const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!step) return; e.preventDefault(); e.stopPropagation(); const all = Array.from(menu.children); all[(all.indexOf(document.activeElement) + step + all.length) % all.length].focus(); });
    }

    /* ---------- 10. PEÇAS E BUSCA RÁPIDA ----------
       O painel Peças e a busca rápida mostram os mesmos registros, e take() diz o que cada um faz no mapa. */
    const BUILDER = ['porta', 'piso', 'parede', 'construcao']; // só quem mestra constrói
    const allowed = (list) => (s.gm ? list : list.filter((x) => !BUILDER.includes(x.type)));
    const OWN = [
      F.record('outro', 'outro:imagem', 'Imagem', { icon: 'image', tags: ['foto figura arquivo'], says: 'Escolher no aparelho', async act() { const img = await K.pickImage(900, true); if (img) carryItems([{ k: 'obj', name: img.name, img: img.ref, w: 3, h: 3, rot: 0 }], { once: true }); } })
    ].concat(s.gm ? F.record('outro', 'outro:entrada', 'Ponto de entrada', { tags: ['marca chegada grupo'], says: 'Só quem mestra vê', item: () => ({ k: 'entry', name: 'Entrada' }) }) : []);
    const ready = () => allowed(F.acervo().concat(OWN)); // o que não precisa ser buscado
    const dataOf = (x) => (x.asset ? x.asset.data : x.item());
    const isSet = (x) => Boolean(x.asset && x.asset.kind === 'set');
    const fits = (x) => Boolean(x.item || (x.asset && x.type !== 'construcao')) && !x.door; // dá para arrastar e pôr junto com outras
    function take(x, once) {
      if (x.type === 'comando') return x.act();
      bank.use(x.id);
      if (x.act) return x.act();
      if (x.card) return ctx.go('mapas', 'mapa/' + x.card.id);
      if (x.type === 'construcao') return chooseBuilding(x.asset ? 'minha:' + x.asset.id : x.def.id);
      if (x.door) { Object.assign(opt, { door: x.door, doorWide: ART.DOORS[x.door].w, doorTurn: 0 }); return setTool('door'); }
      if (x.type === 'parede') { Object.assign(opt, { wall: x.mat, trace: false }); return setTool('wall'); }
      if (x.type === 'piso') { useMat(x.mat); return setTool('paint'); }
      if (isSet(x)) return carrySet(x.asset.data, x.name, once);
      return carryItems([dataOf(x)], { name: x.name, once: once || x.type === 'personagem' });
    }
    // Várias peças marcadas entram juntas, em fileiras, com uma casa livre entre elas
    function takeMany(list) {
      const sets = list.map((x) => { bank.use(x.id); return isSet(x) ? x.asset.data : M.structureFrom([Object.assign({ x: 0, y: 0 }, dataOf(x))]); });
      const sides = sets.map((set) => [Math.ceil(set.w), Math.ceil(set.h)]);
      const width = Math.max(...sides.map((q) => q[0]), Math.ceil(Math.sqrt(sides.reduce((n, q) => n + (q[0] + 1) * (q[1] + 1), 0)) * 1.2));
      const items = [];
      let [x, y, tall, w] = [0, 0, 0, 0];
      sets.forEach((set, i) => {
        const [sw, sh] = sides[i];
        if (x && x + sw > width) { x = 0; y += tall + 1; tall = 0; }
        set.items.forEach((it) => items.push(Object.assign({}, it, { x: it.x + x + sw / 2, y: it.y + y + sh / 2 })));
        w = Math.max(w, x + sw);
        x += sw + 1;
        tall = Math.max(tall, sh);
      });
      const hh = y + tall;
      carrySet({ items: items.map((it) => Object.assign(it, { x: it.x - w / 2, y: it.y - hh / 2 })), w, h: hh }, ctx.plural(list.length, 'peça', 'peças'), true);
    }

    let shelf = null; // o painel Peças: nasce na primeira vez que a pessoa abre
    function pieces() {
      if (shelf) return shelf;
      const used = new Map(); // o que já foi usado sobe para o começo da lista, mas só na próxima vez que o painel abrir
      bank.recents().slice(0, 8).forEach((id, i) => used.set(id, i));
      const PLACES = ['Usados há pouco', 'Biblioteca e packs', 'Acervo'];
      const place = (x) => (used.has(x.id) ? 0 : x.src === 'Oficial' ? 2 : 1);
      shelf = F.panel({
        compact: true, hint: 'Buscar peça', empty: 'Nada aqui ainda.',
        types: s.gm ? ['objeto', 'token', 'personagem', 'luz', 'porta', 'piso', 'parede', 'construcao', 'item', 'conjunto', 'outro'] : ['personagem', 'token', 'objeto', 'luz', 'item', 'conjunto', 'outro'],
        sources: [
          { when: 'now', get: ready }, { when: 'now', get: async () => allowed(await F.library()) }, { when: ['item', 'use'], get: F.officialItems },
          { when: ['personagem', 'use'], get: F.characters }, { when: ['token', 'use'], get: F.creatures }, { when: ['item', 'use'], get: F.bankItems }
        ].concat(s.gm ? { when: ['construcao', 'use'], get: F.buildings } : []),
        order: (list) => list.slice().sort((a, b) => place(a) - place(b) || (place(a) ? 0 : used.get(a.id) - used.get(b.id))),
        sections(list, still) {
          const groups = still ? PLACES.map((name, i) => [name, list.filter((x) => place(x) === i)]).filter(([, some]) => some.length) : [['', list]];
          return groups.length > 1 ? groups : [['', list]];
        },
        act: (x) => take(x), enter: true,
        many: { can: fits, text: (n) => 'Pôr ' + (n || '') + ' no mapa', act: takeMany },
        draw(x, act) {
          const b = button('', 'mp-asset', () => act(x));
          b.append(F.thumbOf(x), h('span', '', x.name));
          b.title = [x.name, F.says(x)].filter(Boolean).join(' · ');
          b.draggable = fits(x);
          b.addEventListener('dragstart', (ev) => { dragged = x; ev.dataTransfer.setData('text/plain', x.name); ev.dataTransfer.effectAllowed = 'copy'; });
          return h('li', 'mp-cell', b, F.starOf(x));
        }
      });
      return shelf;
    }

    function openQuick(mode) {
      if (document.querySelector('dialog[open]')) return;
      closePops();
      cancelGesture();
      F.quick({
        mode, act: (x) => take(x), here: inThisMap, closed: () => canvas.focus({ preventScroll: true }),
        records: () => commands().concat(ready(), F.officialItems()),
        more: () => Promise.all([F.library, F.characters, F.creatures, F.bankItems].concat(s.gm ? [async () => F.buildings(), async () => (await F.myMaps()).filter((x) => x.card.id !== s.id)] : [])
          .map((get) => get().catch((err) => { report(err); return []; }))).then((lists) => allowed(lists.flat()))
      });
    }
    // O que há no mapa aberto, do mais perto do meio da tela para o mais longe. Jogador só acha o que ele vê
    function inThisMap() {
      const mid = center();
      const level = new Map(scene.floors.map((f, i) => [f.id, Math.abs(i - scene.floors.indexOf(floor()))]));
      const seen = (it) => s.gm || (it.f === floorId && !it.hidden && !(layer(it.l) || {}).hidden && !['light', 'entry', 'wall'].includes(it.k) && !M.looksWall(it, false));
      const kindOf = (it) => (it.k === 'token' ? (it.char ? 'personagem' : 'token') : it.k === 'light' || (M.defOf(it) || {}).light ? 'luz' : it.k === 'door' ? 'porta' : it.k !== 'obj' ? 'outro' : it.item ? 'item' : 'objeto');
      return scene.items.filter(seen).map((it) => {
        const b = M.boundsOf(it);
        const [x, y] = [b.x + b.w / 2, b.y + b.h / 2];
        const d = M.defOf(it);
        const place = scene.floors.find((f) => f.id === it.f);
        const rec = F.record(kindOf(it), 'aqui:' + it.id, nameOf(it), {
          tags: [d && d.name, d && d.words, it.cat], text: it.note || '', item: () => it, act: () => showItem(it.id),
          says: [scene.floors.length > 1 && place && place.name, 'casa ' + (Math.floor(x) + 1) + ', ' + (Math.floor(y) + 1), it.hidden && 'escondido'].filter(Boolean).join(' · ')
        });
        return { rec, far: (level.get(it.f) || 0) * 1e4 + Math.hypot(x - mid.x, y - mid.y) };
      }).sort((a, b) => a.far - b.far).map((x) => x.rec);
    }
    function showItem(id) { // leva a vista até a peça e marca ela
      const it = scene.items.find((x) => x.id === id);
      if (!it) throw fail('Essa peça já não está no mapa.');
      if (it.f !== floorId) goFloor(it.f);
      setTool('select');
      const b = M.boundsOf(it);
      view.s = Math.max(view.s, (1.5 * ART.SIDE) / ratioNow());
      view.x = canvas.clientWidth / 2 - (b.x + b.w / 2) * view.s;
      view.y = canvas.clientHeight / 2 - (b.y + b.h / 2) * view.s;
      if (reachable(it)) { selected = new Set([id]); showSelected(); }
      found = { it, until: performance.now() + FOUND_FOR };
      draw();
    }
    // O que a busca rápida faz além de achar peças: [nome, outras palavras, ação, ícone]
    function commands() {
      const here = scene.items.filter((it) => it.f === floorId && canEdit(it));
      const lamps = here.filter((it) => it.k === 'light' || (M.defOf(it) || {}).light);
      const doors = here.filter((it) => it.k === 'door' && (M.defOf(it).states || {}).locked);
      const turnOn = (off) => () => { change(lamps, { off }); ctx.toast(off ? 'Luzes deste andar apagadas.' : 'Luzes deste andar acesas.'); };
      const setDoors = (state, text) => () => { change(doors, { state }); ctx.toast(text); };
      const many = scene.floors.length > 1;
      const list = [];
      if (lamps.length) list.push(['Apagar as luzes deste andar', 'desligar escuro', turnOn(true), 'light'], ['Acender as luzes deste andar', 'ligar claro', turnOn(false), 'light']);
      if (s.gm && doors.length) list.push(['Abrir todas as portas', 'destrancar', setDoors('open', 'Portas deste andar abertas.'), 'door'], ['Fechar todas as portas', '', setDoors('closed', 'Portas deste andar fechadas.'), 'door'], ['Trancar todas as portas', 'chave', setDoors('locked', 'Portas deste andar trancadas.'), 'lock']);
      if (s.gm && many) scene.floors.filter((f) => f.id !== floorId).forEach((f) => list.push(['Ir para ' + f.name, 'andar ' + f.order + ' subir descer nível', () => goFloor(f.id), f.order > floor().order ? 'up' : 'down']));
      if (s.kind === 'table' && s.gm && floorId !== scene.shown) list.push(['Mostrar este andar aos jogadores', 'mesa', () => setScene({ shown: floorId }), 'eye']);
      const still = !K.motion.on();
      list.push([still ? 'Ligar as animações' : 'Parar as animações', 'mexer movimento água fogo neon telas', () => { setMotion(still); ctx.toast(still ? 'Animações ligadas neste aparelho.' : 'Animações paradas neste aparelho.'); }, still ? 'eye' : 'eyeoff']);
      list.push(['Ver o mapa todo', 'enquadrar zoom afastar', fit, 'fit'], ['Procurar neste mapa', 'achar localizar onde está', () => K.soon(() => openQuick('aqui')), 'search']);
      TOOLS.filter((t) => s.gm || !t.gm).forEach((t) => list.push([t.name, 'ferramenta', () => setTool(t.id), t.id]));
      list.push(['Desfazer', 'voltar', back, 'undo'], ['Refazer', '', forth, 'redo']);
      if (s.gm) {
        const { grid } = scene;
        list.push(
          [grid.show ? 'Esconder a grade' : 'Mostrar a grade', 'casas quadrados', () => setScene({ grid: Object.assign({}, scene.grid, { show: !scene.grid.show }) }), 'room'],
          ['Mudar dimensões', 'tamanho largura altura casas', resize, 'measure'], ['Cortar no conteúdo', 'borda vazia', cropFloor, 'room'],
          ['Girar o mapa', '', () => turnMap(1, false), 'rotate'], ['Espelhar o mapa', '', () => turnMap(0, true), 'flip'],
          ['Novo andar em cima', 'criar piso subir', () => addFloor(1), 'up'], ['Novo andar embaixo', 'criar subsolo porão descer', () => addFloor(-1), 'down'],
          many && ['Alinhar pelas escadas', 'andares', alignFloors, 'fit'], ['Trazer um mapa salvo', 'juntar somar', bringMap, 'map'],
          s.kind === 'table' ? ['Salvar como mapa', 'guardar copiar', saveAsMap, 'map'] : ['Abrir mesa com este mapa', 'jogar jogadores', openAsTable, 'people'], ['Baixar imagem', 'exportar png foto', download, 'image']
        );
      }
      return list.filter(Boolean).map(([name, words, act, look]) => F.record('comando', 'comando:' + name, name, { tags: [words], act, icon: look, says: '' }));
    }

    /* ---------- 11. PAINEL ---------- */
    const TAB = { sel: 'Seleção', lib: 'Peças', layers: 'Camadas', map: 'Mapa', dice: 'Dados' };
    const tabIds = ['sel', 'lib'].concat(s.gm ? ['layers', 'map'] : [], s.kind === 'table' ? ['dice'] : []);
    function renderTabs() {
      const list = wide.matches ? tabIds : tabsOf[part];
      tabs.hidden = !wide.matches && list.length < 2;
      tabs.replaceChildren(...list.map((id) => {
        const b = button(TAB[id], 'mp-tab', () => { tab = id; renderTabs(); renderPanel(true); });
        b.setAttribute('aria-pressed', String(id === tab));
        return b;
      }));
    }
    let stale = false;
    let settling = false;
    function renderPanel(force) {
      if (settling && !force) { stale = true; return; }
      if (!force && body.contains(document.activeElement) && document.activeElement.matches('input, textarea, select')) { stale = true; return; } // não troca o campo no meio da digitação
      stale = false;
      const keep = body.dataset.tab === tab ? body.scrollTop : 0;
      body.dataset.tab = tab;
      refill(body, PANEL[tab]());
      body.scrollTop = keep;
    }
    const freshen = () => K.soon(() => { if (stale && !off.signal.aborted) renderPanel(true); }); // atualiza ao sair do campo
    on(body, 'focusout', freshen);
    // no evento change o foco ainda não chegou ao próximo campo: o painel espera ele passar
    on(body, 'change', () => { stale = settling = true; setTimeout(() => { settling = false; }); freshen(); }, { capture: true });

    const PANEL = {
      sel() {
        const items = chosen();
        if (!items.length) {
          return [h('p', 'empty', 'Selecione um item do mapa para mexer nele.'), !s.gm && h('p', 'block__hint', 'Você move os tokens aliados e tudo o que você mesmo puser no mapa.'),
            wide.matches && h('div', 'mp-keys', h('h3', 'mp-sub', 'Atalhos'), h('p', 'block__hint', 'Roda do mouse aproxima. Botão direito arrastado, botão do meio ou Espaço move a vista. Botão direito numa peça mostra o que dá para fazer com ela. Shift soma à seleção e deixa a parede reta.'), h('p', 'block__hint', 'X gira, Shift+X espelha, setas andam uma casa, Enter põe a peça que está no ponteiro, Ctrl+Z desfaz, Ctrl+C e Ctrl+V copiam, Ctrl+D duplica, Delete apaga, Esc solta tudo. A tecla / abre a busca rápida e Ctrl+F procura neste mapa.' + (s.gm ? ' Dois cliques abrem uma porta ou acendem uma luz. Page Up e Page Down trocam de andar.' : '')))].filter(Boolean);
        }
        const one = items.length === 1 ? items[0] : null;
        const preview = (patch) => { lift.set(one.id, Object.assign({}, one, lift.get(one.id), patch)); draw(); };
        const update = (patch) => change([one], patch);
        const parts = [h('h2', 'mp-panel__title', one ? nameOf(one) : ctx.plural(items.length, 'item', 'itens'))];
        if (one) parts.push(...itemForm(one, { change: update, preview, roll: publish })); else parts.push(row(ghost('Girar 90°', () => turnSelected(1, false)), ghost('Espelhar', () => turnSelected(0, true))));
        if (s.gm) {
          parts.push(h('h3', 'mp-sub', 'Lugar'), row(
            field('Camada', select(scene.layers.map((l) => [l.id, l.name]), items[0].l, (v) => change(items, { l: v }))),
            scene.floors.length > 1 && field('Andar', select(scene.floors.map((f) => [f.id, f.name]).reverse(), floorId, (v) => change(items, { f: v })))
          ), check('Escondido dos jogadores', items.every((it) => it.hidden), (v) => change(items, { hidden: v })));
        }
        parts.push(h('div', 'mp-row mp-row--btns', ghost('Trazer para a frente', () => reorder(true)), ghost('Mandar para trás', () => reorder(false)), ghost('Duplicar', () => copies(chosen(), 1)), ghost('Guardar na biblioteca', saveToLibrary), danger('Apagar', removeSelected)));
        return parts;
      },
      lib: () => [pieces().node, wide.matches && h('p', 'block__hint', 'Escolha uma peça e clique no mapa quantas vezes quiser, ou arraste. X gira, Esc solta. A tecla / procura sem abrir o painel.')].filter(Boolean),
      layers() {
        const put = (layers) => setScene({ layers });
        const swap = (i, j) => { const l = scene.layers.slice(); [l[i], l[j]] = [l[j], l[i]]; put(l); };
        const patch = (i, p) => put(scene.layers.map((l, j) => (j === i ? Object.assign({}, l, p) : l)));
        return [
          h('p', 'block__hint', 'A de cima cobre as de baixo. A camada escondida só aparece para quem mestra. A marcada recebe os itens novos.'),
          h('ul', 'mp-layers', ...scene.layers.map((l, i) => {
            const name = button(l.name, 'mp-layer__name', () => { layerId = layerId === l.id ? '' : l.id; renderPanel(true); });
            name.setAttribute('aria-pressed', String(layerId === l.id));
            const upB = iconButton('up', 'Subir ' + l.name, () => swap(i, i + 1));
            const downB = iconButton('down', 'Descer ' + l.name, () => swap(i, i - 1));
            upB.disabled = i === scene.layers.length - 1;
            downB.disabled = i === 0;
            return h('li', 'mp-layer', name,
              iconButton(l.hidden ? 'eyeoff' : 'eye', l.hidden ? 'Mostrar ' + l.name : 'Esconder ' + l.name + ' dos jogadores', () => patch(i, { hidden: !l.hidden })),
              iconButton(l.locked ? 'lock' : 'unlock', l.locked ? 'Destravar ' + l.name : 'Travar ' + l.name, () => patch(i, { locked: !l.locked })), upB, downB,
              iconButton('pen', 'Renomear ' + l.name, async () => { const v = await ask('Renomear camada', [{ key: 'name', label: 'Nome', value: l.name, required: true, max: 30 }]); if (v) patch(scene.layers.findIndex((x) => x.id === l.id), v); }),
              scene.layers.length > 1 && iconButton('trash', 'Apagar ' + l.name, async () => {
                const inside = scene.items.filter((it) => it.l === l.id);
                if (inside.length && !await ctx.askConfirm({ title: 'Apagar a camada ' + l.name + '?', text: ctx.plural(inside.length, 'item dela também some.', 'itens dela também somem.'), ok: 'Apagar' })) return;
                commit(inside.map((it) => itemOp(it, null)).concat(setOp({ layers: scene.layers.filter((x) => x.id !== l.id) })));
              }));
          }).reverse()),
          row(ghost('Nova camada', async () => { const v = await ask('Nova camada', [{ key: 'name', label: 'Nome', value: '', required: true, max: 30 }], 'Criar'); if (v) put(scene.layers.concat({ id: B.newId(), name: v.name })); }))
        ];
      },
      map() {
        const f = floor();
        const { cols, rows } = M.sizeOf(f);
        const g = scene.grid;
        const grid = (p) => setScene({ grid: Object.assign({}, scene.grid, p) });
        const edit = (patch) => commit([floorOp(floor(), patch)]);
        const live = (key, make) => (v) => { const old = scene[key]; scene[key] = make(v); paint(); scene[key] = old; };
        const emojis = scene.items.filter((it) => M.fromEmoji(it));
        const move = (i, j) => { const [a, b] = [scene.floors[i], scene.floors[j]]; commit([floorOp(a, { order: b.order }), floorOp(b, { order: a.order })]); };
        return [
          field('Nome do mapa', textInput(scene.name, (v) => { if (v) setScene({ name: v }); })),
          h('h3', 'mp-sub', 'Dimensões'),
          h('p', 'mp-panel__size', K.sizeText(cols, rows, g.unit), scene.floors.length > 1 && h('small', '', ' em ' + f.name)),
          h('div', 'mp-row mp-row--btns', ghost('Mudar dimensões', resize), ghost('Cortar no conteúdo', cropFloor), ghost('Girar o mapa', () => turnMap(1, false)), ghost('Espelhar o mapa', () => turnMap(0, true))),
          h('h3', 'mp-sub', 'Andares'),
          h('ul', 'mp-layers', ...scene.floors.map((x, i) => {
            const size = M.sizeOf(x);
            const name = button('', 'mp-layer__name', () => goFloor(x.id));
            name.append(x.name, h('small', '', size.cols + ' × ' + size.rows + (s.kind === 'table' && x.id === scene.shown ? ' · na mesa' : '')));
            name.setAttribute('aria-pressed', String(x.id === f.id));
            const upB = iconButton('up', 'Subir ' + x.name, () => move(i, i + 1));
            const downB = iconButton('down', 'Descer ' + x.name, () => move(i, i - 1));
            upB.disabled = i === scene.floors.length - 1;
            downB.disabled = i === 0;
            return h('li', 'mp-layer', name, ...(scene.floors.length > 1 ? [upB, downB] : []),
              iconButton('pen', 'Renomear ' + x.name, async () => { const v = await ask('Renomear andar', [{ key: 'name', label: 'Nome', value: x.name, required: true, max: 40 }]); if (v) commit([floorOp(scene.floors.find((q) => q.id === x.id), v)]); }),
              scene.floors.length > 1 && iconButton('trash', 'Apagar ' + x.name, () => removeFloor(x)));
          }).reverse()),
          h('div', 'mp-row mp-row--btns', ghost('Novo andar em cima', () => addFloor(1)), ghost('Novo andar embaixo', () => addFloor(-1)), scene.floors.length > 1 && ghost('Alinhar pelas escadas', alignFloors)),
          scene.floors.length > 1 && row(field('Deslocar ' + f.name + ' para a direita', numberInput(f.ox || 0, -200, 200, 1, (v) => edit({ ox: Math.round(v) }))), field('Para baixo', numberInput(f.oy || 0, -200, 200, 1, (v) => edit({ oy: Math.round(v) })), 'Em casas. Faz as escadas de um andar caírem em cima das do outro.')),
          h('div', 'mp-row mp-row--btns', ghost(f.bg ? 'Trocar imagem de fundo' : 'Imagem de fundo', async () => { const img = await K.pickImage(2600, false); if (img) edit({ bg: img.ref, bgTurn: 0, bgFlip: false }); }), f.bg && ghost('Tirar imagem', () => edit({ bg: '' }))),
          h('h3', 'mp-sub', 'Luz e fundo'),
          field('Escuridão', slider(scene.dark, 0, 1, 0.05, live('dark', (v) => v), (v) => setScene({ dark: v })), 'Com luzes, o resto do mapa some no escuro. Quem mestra ainda enxerga um pouco.'),
          segmented('Onde não há chão', [['', 'Escuro'], ['stars', 'Estrelas']], scene.back || '', (v) => setScene({ back: v })),
          check('Animar água, fogo, neon e telas (só neste aparelho)', K.motion.on(), setMotion),
          h('h3', 'mp-sub', 'Grade'),
          row(field('Formato', select([['square', 'Quadrada'], ['hex', 'Hexagonal']], g.type, (v) => grid({ type: v }))), field('Cor', colorInput(g.color, (v) => grid({ color: v }))), field('Metros por casa', numberInput(g.unit || 1.5, 0.1, 1000, 0.1, (v) => grid({ unit: v })))),
          field('Força da grade', slider(g.alpha, 0.05, 1, 0.05, live('grid', (v) => Object.assign({}, g, { alpha: v })), (v) => grid({ alpha: v }))),
          row(check('Mostrar a grade', g.show, (v) => grid({ show: v })), check('Encaixar itens nas casas', g.snap, (v) => grid({ snap: v }))),
          h('h3', 'mp-sub', s.kind === 'table' ? 'Mesa' : 'Mapa'),
          h('div', 'mp-row mp-row--btns',
            emojis.length > 0 && primary('Trocar ' + ctx.plural(emojis.length, 'emoji', 'emojis') + ' por pixel art', () => change(emojis, (it) => Object.assign(M.fromEmoji(it), { emoji: undefined }))),
            ghost('Trazer um mapa salvo', bringMap),
            s.kind === 'table' ? ghost('Salvar como mapa', saveAsMap) : primary('Abrir mesa com este mapa', openAsTable),
            ghost('Baixar imagem', download))
        ].filter(Boolean);
      },
      dice() {
        const inp = textInput('', null, { placeholder: 'Ex.: 2d6+3', max: 60 });
        inp.setAttribute('aria-label', 'Dados para rolar');
        const throwDice = (text) => { const r = M.rollDice(text); if (!r) throw fail('Não entendi. Escreva como 2d6+3.'); return publish({ label: text, detail: r.detail, total: r.total }); };
        const form = h('form', 'mp-row mp-dice', inp, h('button', 'btn btn--primary btn--sm', 'Rolar'));
        form.addEventListener('submit', (ev) => { ev.preventDefault(); run(throwDice)(inp.value); });
        return [form, h('div', 'mp-row mp-row--btns', ...['2d6', 'd4', 'd6', 'd8', 'd10', 'd12', 'd20', 'd100'].map((d) => ghost(d, () => throwDice(d)))),
          rolls && rolls.length ? h('ul', 'mp-rolls', ...rolls.map((r) => rollRow(r, 'li'))) : h('p', 'empty', 'As rolagens de todos aparecem aqui. Para testes com atributo e perícia, selecione um token.')];
      }
    };
    const rollRow = (r, tag) => h(tag, 'mp-roll' + (r.flag ? ' mp-roll--' + r.flag : ''), h('b', 'mp-roll__total', String(r.total)), h('span', 'mp-roll__text', h('strong', '', [r.who || r.by, r.label].filter(Boolean).join(': ')), h('small', '', (r.who ? r.by + ' · ' : '') + r.detail)));
    function publish(r, who) {
      if (s.roll) return s.roll(r, who);
      bubble(Object.assign({ who: who || '', by: ctx.profile().name || 'Você' }, r)); // mapa sem mesa: só quem rolou vê
      return null;
    }
    function bubble(r) {
      const el = rollRow(r, 'div');
      feed.append(el);
      while (feed.children.length > 3) feed.firstChild.remove();
      setTimeout(() => el.remove(), 7000);
    }

    /* ---------- 12. AÇÕES DO MAPA ---------- */
    async function chooseBuilding(start) {
      const got = await K.pickBuilding(start);
      if (off.signal.aborted) return;
      if (got) carry({ build: got, name: got.name }); else if (tool === 'build') renderOptions();
    }
    // Um pedaço do mapa (box em casas do andar atual) vira uma construção da biblioteca
    async function keepBuilding(area) {
      const here = floor();
      const v = await ask('Guardar como construção', [
        { key: 'name', label: 'Nome', value: '', required: true, max: 80 }, { key: 'folder', label: 'Pasta', value: '' }
      ].concat(scene.floors.length > 1 ? { key: 'all', label: 'Levar também os outros andares', type: 'check', value: true } : []), 'Guardar');
      if (!v) return;
      const at = scene.floors.indexOf(here);
      const floors = [];
      scene.floors.forEach((f, i) => {
        if (f !== here && !v.all) return;
        const [dx, dy] = [area.x + (here.ox || 0) - (f.ox || 0), area.y + (here.oy || 0) - (f.oy || 0)];
        const cut = M.reframe({ rows: f.rows, items: M.sortedItems(scene, f.id).filter((it) => it.k !== 'token') }, area.w, area.h, -dx, -dy);
        if (f !== here && !cut.items.length && !cut.rows.join('').replace(/\./g, '')) return; // andar vazio nesse pedaço
        const it = { name: f.name, level: i - at, rows: cut.rows, items: cut.items.map((x) => M.slimItem(x, ['id', 'f', 'l', 'z', 'by', 'hidden'])) };
        if (f === here) floors.unshift(it); else floors.push(it); // o andar de entrada vem primeiro
      });
      if (!floors[0].items.length && !floors[0].rows.join('').replace(/\./g, '')) throw fail('Essa parte do mapa está vazia.');
      const data = { dark: scene.dark, back: scene.back || '', floors };
      const look = K.sceneFrom(v.name, Object.assign({}, data, { floors: floors.map((f) => Object.assign({}, f, { items: f.items.map((o) => M.fullItem(o, {})) })) }));
      await bank.saveAsset({ kind: 'build', name: v.name, folder: v.folder, thumb: K.sceneThumb(look), data });
      if (shelf) shelf.again();
      ctx.toast(v.name + ' está nas suas construções.');
      setTool('select');
    }
    function saveToLibrary() {
      const items = chosen();
      const single = items.length === 1 && (items[0].k === 'token' || items[0].k === 'obj') ? items[0] : null;
      return ask('Guardar na biblioteca', [{ key: 'name', label: 'Nome', value: single ? nameOf(single) : 'Conjunto', required: true }, { key: 'folder', label: 'Pasta', value: '' }], 'Guardar').then(async (v) => {
        if (!v) return;
        const data = single ? Object.assign(M.structureFrom([single]).items[0], { name: v.name }) : M.structureFrom(items);
        if (single) { delete data.x; delete data.y; delete data.z; delete data.by; }
        await bank.saveAsset({ kind: single ? single.k : 'set', name: v.name, folder: v.folder, data });
        if (shelf) shelf.again();
        ctx.toast(v.name + ' está na sua biblioteca.');
      });
    }
    // Troca o tamanho de um andar. dx e dy: quanto o desenho anda; o alinhamento com os outros andares continua
    function frameOps(f, cols, rows, dx, dy) {
      const old = scene.items.filter((it) => it.f === f.id);
      const made = M.reframe({ rows: f.rows, items: old }, cols, rows, dx, dy);
      const now = new Map(made.items.map((it) => [it.id, it]));
      return [floorOp(f, { rows: made.rows, ox: (f.ox || 0) - dx, oy: (f.oy || 0) - dy })].concat(old.map((it) => ({ t: 'item', id: it.id, before: it, after: now.get(it.id) || null })));
    }
    async function resize() {
      const v = await K.askSize(scene, floorId);
      if (!v) return;
      commit((v.all ? scene.floors : [floor()]).flatMap((f) => { const { dx, dy } = K.shiftFor(M.sizeOf(f), v, v.at); return frameOps(f, v.cols, v.rows, dx, dy); }));
      fit();
    }
    function cropFloor() {
      const f = floor();
      const size = M.sizeOf(f);
      const b = M.contentBox(f.rows, scene.items.filter((it) => it.f === f.id));
      if (!b) throw fail('Este andar está vazio.');
      const [w, hh] = [Math.max(b.w, M.MIN_SIDE), Math.max(b.h, M.MIN_SIDE)];
      if (w === size.cols && hh === size.rows) throw fail('Não há borda vazia para cortar.');
      const x = Math.min(b.x, size.cols - w);
      const y = Math.min(b.y, size.rows - hh);
      commit(frameOps(f, w, hh, -x, -y));
      fit();
    }
    function turnMap(turn, flip) {
      const t = M.turnScene(scene, turn, flip);
      const floors = new Map(t.floors.map((f) => [f.id, f]));
      const items = new Map(t.items.map((it) => [it.id, it]));
      commit(scene.floors.map((f) => ({ t: 'floor', id: f.id, before: f, after: floors.get(f.id) })).concat(scene.items.map((it) => ({ t: 'item', id: it.id, before: it, after: items.get(it.id) }))));
      fit();
    }
    function addFloor(dir) {
      if (scene.floors.length >= M.MAX_FLOORS) throw fail('Um mapa vai até ' + M.MAX_FLOORS + ' andares.');
      const here = floor();
      const { cols, rows } = M.sizeOf(here);
      const end = dir > 0 ? scene.floors[scene.floors.length - 1] : scene.floors[0];
      const order = end.order + dir;
      const taken = new Set(scene.floors.map((f) => f.name));
      let name = order < 0 ? 'Subsolo' + (order < -1 ? ' ' + -order : '') : order + 'º andar';
      while (taken.has(name)) name += ' (2)';
      const id = B.newId();
      commit([{ t: 'floor', id, before: null, after: { id, name, order, bg: '', rows: M.emptyRows(cols, rows), ox: here.ox || 0, oy: here.oy || 0 } }]);
      goFloor(id);
    }
    async function removeFloor(f) {
      if (!await ctx.askConfirm({ title: 'Apagar ' + f.name + '?', text: 'O andar some com tudo o que está nele. Dá para desfazer com Ctrl+Z.', ok: 'Apagar' })) return;
      const now = scene.floors.find((x) => x.id === f.id);
      if (!now) return;
      const ops = scene.items.filter((it) => it.f === f.id).map((it) => itemOp(it, null)).concat(floorOp(now, null));
      if (scene.shown === f.id) ops.push(setOp({ shown: scene.floors.find((x) => x.id !== f.id).id }));
      commit(ops);
    }
    function alignFloors() {
      const f = floor();
      const i = scene.floors.indexOf(f);
      const other = [scene.floors[i - 1], scene.floors[i + 1]].filter(Boolean).map((x) => M.alignStairs(scene, f, x)).find(Boolean);
      if (!other) throw fail('Não achei escada, elevador ou buraco neste andar que combine com o andar de cima ou de baixo.');
      commit([floorOp(f, other)]);
      ctx.toast('Andar alinhado: ' + other.ox + ' para a direita, ' + other.oy + ' para baixo.');
    }

    const sceneCopy = () => B.clone(Object.assign(K.settingsOf(scene), { v: 2, floors: scene.floors, items: scene.items }));
    async function openAsTable() { await s.flush(); return K.createTable(scene); }
    async function saveAsMap() {
      const v = await ask('Salvar como mapa', [{ key: 'name', label: 'Nome', value: scene.name, required: true }]);
      if (!v) return;
      await K.storeScene(bank, {}, Object.assign(sceneCopy(), { name: v.name }));
      ctx.toast(v.name + ' está nos seus mapas.');
    }
    async function bringMap() {
      const maps = (await bank.maps()).filter((a) => a.id !== s.id);
      if (!maps.length) throw fail('Você não tem outro mapa salvo.');
      const v = await ask('Trazer um mapa salvo', [
        { key: 'id', label: 'Mapa', value: maps[0].id, options: maps.map((m) => [m.id, m.name]) },
        { key: 'mode', label: 'Como trazer', value: 'add', options: [['add', 'Somar como novos andares'], ['swap', 'Trocar tudo pelo mapa escolhido']] }
      ], 'Trazer');
      if (!v) return;
      const from = await K.fetchScene(v.id);
      if (v.mode === 'add' && scene.floors.length + from.floors.length > M.MAX_FLOORS) throw fail('Um mapa vai até ' + M.MAX_FLOORS + ' andares.');
      const order = Math.max(...scene.floors.map((f) => f.order)) + 1;
      const ids = new Map(from.floors.map((f) => [f.id, B.newId()]));
      const ops = from.floors.map((f, i) => {
        const id = ids.get(f.id);
        const name = v.mode === 'add' && scene.floors.some((x) => x.name === f.name) ? (f.name + ' (' + from.name + ')').slice(0, 40) : f.name;
        return { t: 'floor', id, before: null, after: Object.assign({}, f, { id, name, order: v.mode === 'add' ? order + i : f.order }) };
      });
      const layers = v.mode === 'swap' ? from.layers : scene.layers.concat(from.layers.filter((l) => !layer(l.id)));
      from.items.forEach((it) => { const id = B.newId(); ops.push(newOp(Object.assign({}, it, { id, f: ids.get(it.f), by: s.me }))); });
      const first = ids.get(K.mainFloor(from).id);
      if (v.mode === 'swap') {
        ops.push(...scene.items.map((it) => itemOp(it, null)), ...scene.floors.map((f) => floorOp(f, null)));
        ops.push(setOp({ layers, dark: from.dark, back: from.back || '', grid: from.grid, shown: first }));
      } else ops.push(setOp({ layers }));
      commit(ops);
      floorId = first;
      settle();
      fit();
    }
    async function download() {
      const { cols, rows } = M.sizeOf(floor());
      const cv = M.snapshot(scene, floorId, clamp(Math.floor(4096 / Math.max(cols, rows) / ART.SIDE), 1, 4) * ART.SIDE, getImage);
      const blob = await new Promise((resolve) => cv.toBlob(resolve, 'image/png'));
      const a = h('a', '');
      a.href = URL.createObjectURL(blob);
      a.download = scene.name + ' - ' + floor().name + '.png';
      document.body.append(a); // sem isso, alguns navegadores ignoram o nome do arquivo
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    }

    /* ---------- 13. LIGAÇÕES ---------- */
    let dragged = null; // resultado da Busca arrastado para o mapa
    let wheel = 0; // quanto a roda já andou desde o último degrau de zoom
    on(canvas, 'pointerdown', down);
    on(canvas, 'pointermove', move);
    on(canvas, 'pointerup', up);
    on(canvas, 'pointercancel', up);
    on(canvas, 'pointerleave', (ev) => { hover = null; if (stamp && !stamp.build && ev.pointerType === 'mouse') stamp.at = null; draw(); });
    on(canvas, 'contextmenu', (ev) => ev.preventDefault());
    on(canvas, 'wheel', (ev) => {
      ev.preventDefault();
      wheel += ev.deltaY * (ev.deltaMode ? 30 : 1) * (ev.ctrlKey ? 6 : 1); // ctrlKey: pinça no touchpad
      if (Math.abs(wheel) < 50) return;
      const p = screenPoint(ev);
      stepZoom(wheel < 0 ? 1 : -1, p.x, p.y);
      wheel = 0;
    }, { passive: false });
    on(box, 'wheel', (ev) => { // a roda do mouse corre as fileiras que passam da largura
      const line = ev.target.closest && ev.target.closest('.mp-chips--line, .mp-opts');
      if (!line || !ev.deltaY || line.scrollWidth <= line.clientWidth) return;
      ev.preventDefault();
      line.scrollLeft += ev.deltaY;
    }, { passive: false });
    on(canvas, 'dragover', (ev) => { if (!dragged) return; ev.preventDefault(); ev.dataTransfer.dropEffect = 'copy'; });
    on(canvas, 'drop', (ev) => { ev.preventDefault(); const p = screenPoint(ev); const x = dragged; dragged = null; if (x) run(() => { take(x, true); drop(toCell(p.x, p.y)); })(); });
    on(document, 'keydown', keydown);
    on(document, 'keyup', (ev) => { if (ev.key === ' ') { space = false; stage.classList.remove('is-pan'); } });
    on(document, 'pointerdown', (ev) => { if (!pop.hidden && !pop.contains(ev.target) && !options.contains(ev.target)) pop.hidden = true; if (menu && !menu.contains(ev.target)) closePops(); }, { capture: true });
    on(wide, 'change', () => showDrawer(false));

    root.replaceChildren(box);
    ctx.fullScreen(true);
    renderHead();
    renderTools();
    renderTabs();
    renderPanel(true);
    let last = null; // tamanho anterior da área: ao mudar (gaveta do celular, janela), o centro da vista continua no centro
    function resized() {
      const now = { w: canvas.clientWidth, h: canvas.clientHeight };
      if (!now.w || (last && last.w === now.w && last.h === now.h)) return;
      if (last) { view.x += (now.w - last.w) / 2; view.y += (now.h - last.h) / 2; paint(); } else fit();
      last = now;
    }
    const watchSize = new ResizeObserver(resized);
    watchSize.observe(canvas);

    return {
      draw,
      status(text) { state.textContent = text; state.classList.toggle('is-quiet', text === 'Salvo' || text === 'Alterado'); },
      stamp(build) { carry({ build, name: build.name }); },
      sync(next) {
        scene = next;
        settle();
      },
      rolls(list) {
        if (rolls) { const seen = new Set(rolls.map((r) => r.id)); list.filter((r) => !seen.has(r.id) && r.at > Date.now() - 60000).reverse().forEach(bubble); }
        rolls = list;
        if (tab === 'dice') renderPanel();
      },
      destroy() { off.abort(); watchSize.disconnect(); s.close(); }
    };
  }

  K.createEditor = createEditor;
})();
