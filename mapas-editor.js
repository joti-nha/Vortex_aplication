/* =====================================================================
   VORTEX | mapas-editor.js
   Editor de mapas, o mesmo para um mapa do perfil e para uma mesa ao vivo.
   Só é baixado quando alguém abre a aba Mapas. Quem abre e quem grava é o mapas.js;
   as contas e o desenho são do mapas-motor.js.

   No PC: os ícones principais à esquerda, o mapa no meio e o painel à direita. O painel mostra
   tudo o que o ícone escolhido faz, e só isso. No celular os ícones ficam embaixo e o painel é
   uma gaveta; com ela fechada, uma barra em cima do mapa resume o que está na mão.
   Índice: 1 Ícones e ferramentas · 2 Estado · 3 Vista e desenho · 4 Portas · 5 Carimbo
           6 Mouse e toque · 7 Teclado · 8 Tela · 9 Barra do celular e menu · 10 Peças, lugares e busca rápida
           11 Painéis · 12 Ações do mapa · 13 Ligações
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const B = window.VORTEX_MAPAS_BANCO;
  const ART = window.VORTEX_MAPAS_ARTE;
  const R = window.VORTEX_MAPAS_PRONTOS;
  const K = window.VORTEX_MAPAS.kit;
  const { ctx, h, root, getImage, same, fail, report, run, icon, button, primary, ghost, danger, iconButton, field, textInput, numberInput, slider, colorInput, select, check, row, refill, segmented, group, swatches, tiles, ask, itemForm } = K;
  const F = K.search;
  const FIT = ART.fitting; // o encaixe automático na hora de pôr uma peça
  const { clamp, EMPTY, turns } = M;
  const round = (v, step) => Math.round(v / step) * step;
  let clipboard = []; // itens copiados: valem de um mapa para outro

  /* ---------- 1. ÍCONES E FERRAMENTAS ----------
     Cada ícone da barra tem um painel (PANEL, seção 11); ícone com abas (tabs) tem um painel para cada aba.
     As ferramentas moram dentro de um painel, e pegar uma delas abre o painel dela. Painel sem ferramenta própria
     deixa a mão livre para selecionar.
     loose: abrir o ícone não pega a ferramenta · needs: só serve com uma estrutura escolhida na lista de andares */
  const MAINS = [
    { id: 'move', look: 'select', name: 'Mover', title: 'Selecionar e mover', set: 0 },
    { id: 'make', look: 'make', name: 'Construir', title: 'Chão, paredes e portas', set: 1, gm: true, tabs: [
      { id: 'ground', look: 'paint', name: 'Chão', title: 'Chão' },
      { id: 'walls', look: 'wall', name: 'Paredes', title: 'Paredes' },
      { id: 'doors', look: 'door', name: 'Portas', title: 'Portas, janelas e escadas' }
    ] },
    { id: 'pieces', look: 'pieces', name: 'Peças', title: 'Objetos e tokens', set: 2, tabs: [
      { id: 'lib', look: 'box', name: 'Objetos', title: 'Objetos' },
      { id: 'people', look: 'people', name: 'Tokens', title: 'Tokens' }
    ] },
    { id: 'light', look: 'light', name: 'Luz', title: 'Luz', set: 2, gm: true },
    { id: 'build', look: 'build', name: 'Prontos', title: 'Lugares prontos', key: 'K', set: 2, gm: true },
    { id: 'draw', look: 'pen', name: 'Desenho', title: 'Desenho', set: 2 },
    { id: 'floors', look: 'floors', name: 'Andares', title: 'Andares', key: 'A', set: 3, gm: true },
    { id: 'size', look: 'size', name: 'Tamanho', title: 'Tamanho do mapa', set: 3, gm: true },
    { id: 'layers', look: 'layers', name: 'Camadas', title: 'Camadas', set: 3, gm: true },
    { id: 'map', look: 'map', name: 'Mapa', title: 'Ajustes do mapa', set: 3, gm: true },
    { id: 'dice', look: 'dice', name: 'Dados', title: 'Dados', set: 3, table: true }
  ];
  const TOOLS = [
    { id: 'select', key: 'V', in: 'move', short: 'Selecionar', name: 'Selecionar e mover' },
    { id: 'pan', key: 'H', in: 'move', short: 'Mover vista', name: 'Mover a vista' },
    { id: 'measure', key: 'M', in: 'move', short: 'Medir', name: 'Medir distância' },
    { id: 'pick', key: 'I', in: 'move', short: 'Copiar', name: 'Conta-gotas: copiar do mapa', gm: true },
    { id: 'paint', key: 'B', in: 'ground', short: 'Pincel', name: 'Pintar o chão', gm: true },
    { id: 'room', key: 'R', in: 'ground', short: 'Retângulo', name: 'Pintar um retângulo de chão', gm: true, look: 'room' },
    { id: 'fill', key: 'G', in: 'ground', short: 'Balde', name: 'Balde: preencher uma área', gm: true },
    { id: 'wall', key: 'W', in: 'walls', short: 'Casa a casa', name: 'Parede casa a casa', gm: true },
    { id: 'outline', key: 'O', in: 'walls', short: 'Retângulo', name: 'Quatro paredes de uma vez', gm: true, look: 'rect' },
    { id: 'trace', key: 'F', in: 'walls', short: 'Linha fina', name: 'Parede em linha fina', gm: true, look: 'line' },
    { id: 'door', key: 'D', in: 'doors', name: 'Porta, janela ou escada', gm: true },
    { id: 'light', key: 'L', in: 'light', name: 'Pôr luz', gm: true },
    { id: 'pen', key: 'P', in: 'draw', short: 'Traço', name: 'Desenhar traço, estrada ou rio' },
    { id: 'rect', key: 'Q', in: 'draw', short: 'Retângulo', name: 'Desenhar retângulo' },
    { id: 'circle', key: 'C', in: 'draw', short: 'Círculo', name: 'Desenhar círculo' },
    { id: 'struct', key: 'N', in: 'floors', name: 'Contornar uma estrutura', gm: true, look: 'outline', loose: true },
    { id: 'grow', key: '', in: 'floors', name: 'Somar ao contorno', gm: true, look: 'plus', loose: true, needs: true },
    { id: 'shrink', key: '', in: 'floors', name: 'Tirar do contorno', gm: true, look: 'minus', loose: true, needs: true },
    { id: 'haul', key: '', in: 'floors', name: 'Mover a estrutura', gm: true, look: 'pan', loose: true, needs: true },
    { id: 'size', key: 'T', in: 'size', name: 'Mudar o tamanho do mapa', gm: true }
  ];
  const LIGHTS = { Quente: R.COLORS.quente, Fria: R.COLORS.fria, Fogo: R.COLORS.fogo, Vermelha: R.COLORS.vermelha, Rosa: R.COLORS.rosa, Roxa: R.COLORS.roxa, Ciano: R.COLORS.ciano, Verde: R.COLORS.verde };
  const SHAPES = { Ciano: '#63d6e8', Verde: '#5fd38a', Amarelo: '#f0b85a', Vermelho: '#ff5c4e', Roxo: '#b57bff', Branco: '#ffffff', Preto: '#17131c' }; // cores dos retângulos e círculos
  const LIVE = ['move', 'light', 'floors', 'size', 'layers', 'map', 'dice']; // painéis que mostram algo do mapa: mudam junto com ele
  const CORNERS = [[0, 0.5], [1, 0.5], [0.5, 0], [0.5, 1], [0, 0], [1, 0], [0, 1], [1, 1]]; // alças em volta do mapa, no ícone Tamanho
  const PENS = [
    { name: 'Traço', color: '#f0b85a', width: 0.1 }, { name: 'Trilha', color: '#9a7b4f', width: 0.35 }, { name: 'Estrada', color: '#a58a63', width: 1 },
    { name: 'Rio', color: '#3b7fc4', width: 1.2 }, { name: 'Lava', color: '#d9482b', width: 1 }, { name: 'Muro', color: '#17131c', width: 0.3 }
  ];
  const STEPS = [0.125, 0.1875, 0.25, 0.375, 0.5, 0.75, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 14, 18]; // degraus do zoom: pixels da tela para cada pixel do desenho
  const OPTIONS = 60; // altura da barra em cima do mapa, no celular
  const FOUND_FOR = 1800; // ms do anel em volta da peça achada pela busca
  const HOLD = 500; // ms do dedo parado numa peça até abrir as ações rápidas
  const ITEM_NAME = { token: 'Token', obj: 'Objeto', door: 'Porta', wall: 'Parede traçada', light: 'Luz', entry: 'Ponto de entrada', line: 'Traço', rect: 'Retângulo', circle: 'Círculo' };
  const nameOf = (it) => it.name || ITEM_NAME[it.k];
  const matName = (ch) => (ch === EMPTY ? 'Apagar' : (ART.FLOORS[ch] || ART.WALLS[ch]).name);
  const matThumb = (ch) => (ch === EMPTY ? h('span', 'mp-thumb', icon('trash')) : K.materialThumb(ch, 40));
  const matTiles = (all) => [{ id: EMPTY, name: 'Apagar', thumb: () => matThumb(EMPTY) }].concat(Object.keys(all).map((ch) => ({ id: ch, name: all[ch].name, thumb: () => matThumb(ch) })));

  /* s: { kind: 'map' | 'table', id, gm, scene, me, persist(ops, cena), close(), flush?, roll? }
     Toda mudança é uma lista de operações { t: 'item' | 'floor' | 'set', id, before, after }:
     a mesma lista grava, desfaz e refaz. before ou after null = não existe. */
  function createEditor(s) {
    const { bank } = K;
    let scene = s.scene;
    let floorId = K.mainFloor(scene).id; // o andar escolhido: a altura dele é a de quem olha
    let selected = new Set();
    let tool = 'select';
    let view = { x: 0, y: 0, s: 32 }; // canto do mapa e tamanho da casa, em pixels da página
    let layerId = '';
    let main = 'move'; // painel aberto: o de um ícone da barra ou o de uma aba dele
    const lastTool = {}; // a última ferramenta usada em cada painel
    const lastTab = {}; // a última aba usada em cada ícone que tem abas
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
    // as escolhas de cada painel. at: a parte do desenho que fica parada ao mudar a medida · step: casas por clique · spread: o espaço novo continua o chão da borda
    // birth: como nasce um andar · trace: o que um clique contorna · solo: só o andar escolhido aparece · fit: as peças novas se encaixam sozinhas
    const opt = {
      mat: 'a', around: '', brush: 1, recent: ['n', 'i', 'o'], wall: 'A', shown: true, door: 'porta', doorTurn: 0, doorWide: 0, doorState: '',
      pen: Object.assign({}, PENS[0]), shape: '#63d6e8', light: R.COLORS.quente, radius: 5, at: 0, step: 5, spread: true, birth: 'shell', trace: 'building', solo: false, fit: true
    };
    const off = new AbortController();
    const on = (el, type, fn, o) => el.addEventListener(type, fn, Object.assign({ signal: off.signal }, o));
    const paintScene = M.createPainter(getImage, () => draw());
    const wide = window.matchMedia('(min-width: 1024px)');

    /* ---------- 2. ESTADO ---------- */
    const floorBy = (id) => scene.floors.find((f) => f.id === id);
    const floor = () => floorBy(floorId) || M.ground(scene);
    const alone = () => s.gm && opt.solo; // só o andar escolhido aparece
    const stack = () => (alone() ? [floor()] : M.stackOf(scene, floor().order)); // os andares que aparecem daqui, do mais fundo ao mais alto
    const peers = () => stack().filter((f) => f.order === floor().order); // só os desta altura
    const levelName = () => M.heights(scene).find((q) => q.order === floor().order).name;
    const layer = (id) => scene.layers.find((l) => l.id === id);
    const free = (l) => l && !l.locked && (s.gm || !l.hidden);
    const canEdit = (it) => s.gm || it.by === s.me || (it.k === 'token' && it.cat === 'Aliado'); // jogador mexe nos aliados e no que ele mesmo pôs
    const pinned = (it) => it.k !== 'token' && Boolean((floorBy(it.f) || {}).locked); // a trava do andar prende as peças, e não os tokens
    const reachable = (it) => canEdit(it) && (s.gm || !it.hidden) && (!layer(it.l) || free(layer(it.l))) && !pinned(it);
    // O que aparece de onde se olha, sem estar todo embaixo de outro andar. Devolve o teste
    function inSight() {
      const all = stack();
      const at = new Map(all.map((f, i) => [f.id, i]));
      return (it) => {
        if (!at.has(it.f)) return false;
        const above = all.slice(at.get(it.f) + 1);
        if (!above.length) return true;
        const b = M.boundsOf(it);
        for (let y = Math.floor(b.y); y < b.y + b.h; y++) for (let x = Math.floor(b.x); x < b.x + b.w; x++) if (!above.some((f) => M.covers(scene, f, x, y))) return true;
        return false;
      };
    }
    // O que dá para pegar daqui: as peças desta altura e os tokens que aparecem lá embaixo. deep: as peças de lá também. Devolve o teste
    function atHand(deep) {
      const near = new Set(peers().map((f) => f.id));
      const seenB = inSight();
      return (it) => (deep || it.k === 'token' || near.has(it.f)) && reachable(it) && seenB(it);
    }
    const chosen = () => scene.items.filter((it) => selected.has(it.id));
    const toolsOf = (id) => TOOLS.filter((t) => t.in === id && (s.gm || !t.gm));
    const onLevel = (list) => { const ids = new Set(peers().map((f) => f.id)); return list.filter((it) => ids.has(it.f)); }; // só o que está nos andares desta altura
    const lampsOf = () => onLevel(scene.items).filter((it) => canEdit(it) && (it.k === 'light' || (M.defOf(it) || {}).light)); // luzes e luminárias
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
    let seen = null; // o mapa como estava na última vez: { ox, oy, order, cols, rows }
    let missing = ''; // o andar em que a pessoa estava e que saiu, ou que ainda está chegando
    function settle() {
      const before = floorId;
      if (!s.gm) floorId = K.mainFloor(scene).id; // jogadores acompanham o andar que o mestre mostra
      else if (missing && floorBy(missing)) { floorId = missing; missing = ''; }
      if (!floorBy(floorId)) {
        missing = floorId;
        floorId = scene.floors.slice().sort((a, b) => Math.abs(a.order - seen.order) - Math.abs(b.order - seen.order) || Boolean(a.g) - Boolean(b.g))[0].id;
      }
      const had = selected.size;
      if (had) { const here = atHand(); selected = new Set(chosen().filter(here).map((it) => it.id)); }
      renderHead();
      if (LIVE.includes(main)) renderPanel();
      if (had !== selected.size) renderOptions();
      const f = floor();
      const now = Object.assign({ ox: f.ox || 0, oy: f.oy || 0, order: f.order }, M.sizeOf(f));
      if (seen) { // entraram casas à esquerda ou em cima: o desenho fica no mesmo ponto da tela
        view.x += (now.ox - seen.ox) * view.s;
        view.y += (now.oy - seen.oy) * view.s;
      }
      const grew = seen && (seen.cols !== now.cols || seen.rows !== now.rows);
      seen = now;
      if (grew && (before !== floorId || (tool === 'size' && !framed()))) fit(); else draw();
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
    const onlyIn = (f) => f.name + ' só existe dentro do contorno de ' + M.groupOf(scene, f).name + '.';
    // Aviso quando um item iria para uma casa em que o andar dele não existe. Se o contorno muda junto, quem mexeu nele já conferiu
    function strayed(ops) {
      const lost = !ops.some((op) => op.t === 'set') && ops.find(({ t, before: a, after: b }) => {
        const f = t === 'item' && b && !(a && a.x === b.x && a.y === b.y && a.f === b.f) && floorBy(b.f);
        return f && !M.inScope(scene, f, Math.floor(b.x), Math.floor(b.y));
      });
      return lost ? onlyIn(floorBy(lost.after.f)) : '';
    }
    function commit(ops) {
      const real = ops.filter((op) => !same(op.before, op.after));
      const warning = overLimit(real) || strayed(real);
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
    // Grava só a diferença entre o mapa de agora e next, que traz inteiro o que pode ter mudado: floors, items, groups, shown...
    function save(next) {
      const diff = (t, was, now) => {
        const old = new Map(was.map((x) => [x.id, x]));
        const ops = now.filter((x) => old.get(x.id) !== x).map((x) => ({ t, id: x.id, before: old.get(x.id) || null, after: x }));
        now.forEach((x) => old.delete(x.id));
        return ops.concat(Array.from(old.values(), (x) => ({ t, id: x.id, before: x, after: null })));
      };
      const patch = Object.fromEntries(Object.entries(next).filter(([k, v]) => k !== 'floors' && k !== 'items' && !same(v, scene[k])));
      commit(diff('floor', scene.floors, next.floors || scene.floors).concat(diff('item', scene.items, next.items || scene.items), setOp(patch)));
    }
    const itemNow = (it) => scene.items.find((x) => x.id === it.id); // versão atual: o painel pode ter sido montado antes de outra mudança
    const change = (items, patch) => { lift.clear(); commit(items.map(itemNow).filter(Boolean).map((it) => itemOp(it, typeof patch === 'function' ? patch(it) : patch))); };
    const topZ = () => scene.items.reduce((z, it) => Math.max(z, it.z || 0), 0) + 1;
    /* O andar em que algo fica, conforme o lugar: token e ponto de entrada, no chão que aparece ali; o resto continua no andar em que
       estava (own) ou entra no escolhido e, onde ele não existe, vai para o que existe. Sem nenhum ali, strayed() recusa a mudança */
    function floorFor(it, own) {
      const at = [Math.floor(it.x), Math.floor(it.y)];
      const loose = it.k === 'token' || it.k === 'entry';
      const f = own || floor();
      const stays = alone() || (!loose && !M.isHidden(scene, f) && M.inScope(scene, f, ...at));
      return (stays ? f : M.landing(scene, ...at, floor().order, loose) || f).id;
    }
    const fresh = (it, z) => Object.assign({}, it, { id: B.newId(), f: floorFor(it), l: it.l && free(layer(it.l)) ? it.l : layerFor(it.k), z, by: s.me });
    function usable(f) {
      if (M.isHidden(scene, f)) throw fail(f.name + ' está escondido. Mostre ele na lista de Andares para mexer nele.');
      if (f.locked) throw fail(f.name + ' está travado. Destrave na lista de Andares para mexer nele.');
      return f;
    }
    // As casas em que um andar está à mostra: nenhum outro da mesma altura passa por cima. Devolve o teste
    function reachOf(f) {
      const level = alone() ? [f] : M.stackOf(scene, f.order).filter((q) => q.order === f.order);
      const above = level.slice(level.indexOf(f) + 1);
      return (x, y) => M.inScope(scene, f, x, y) && !above.some((q) => M.covers(scene, q, x, y));
    }
    // O andar que recebe o que se faz numa casa: o escolhido, se ele está à mostra ali; senão, o desta altura. below: ou o que aparece embaixo
    function target(x, y, below) {
      if (alone() || reachOf(floor())(x, y)) return floor();
      return (below ? M.landing(scene, x, y, floor().order, false) : M.floorAt(scene, x, y, floor().order)) || floor();
    }
    let mask = null; // enquanto se pinta: onde a tinta pega. Sem estruturas, é o mapa inteiro
    function aim(x, y) {
      const f = usable(target(x, y));
      if (f.id !== floorId) goFloor(f.id);
      mask = scene.groups.length ? reachOf(floor()) : null;
    }
    function addItems(list, keepTool) {
      let z = topZ();
      const made = list.map((it) => fresh(it, z++));
      if (s.gm) made.forEach((it) => { if (it.k !== 'token') usable(floorBy(it.f)); });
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
      if (turn && items.length === 1 && items[0].k === 'token') { if (turns(items[0])) change(items, (it) => ({ rot: ((it.rot || 0) + 45) % 360 })); return; } // boneco sozinho olha para as oito direções
      const boxes = items.map(M.boundsOf);
      const mid = (a, b) => (Math.min(...boxes.map((q) => q[a])) + Math.max(...boxes.map((q) => q[a] + q[b]))) / 2;
      let [cx, cy] = [mid('x', 'w'), mid('y', 'h')];
      if (scene.grid.snap && turn && items.length > 1) { cx = round(cx, 0.5); cy = round(cy, 0.5); }
      const done = M.turnItems(items.map((it) => Object.assign({}, it, { x: it.x - cx, y: it.y - cy })), turn, flip);
      commit(items.map((it, i) => { const to = Object.assign({}, done[i], { x: done[i].x + cx, y: done[i].y + cy }); to.f = floorFor(to, floorBy(it.f)); return { t: 'item', id: it.id, before: it, after: to }; }));
    }
    let lastPile = ''; // a estrutura em que a pessoa mexeu por último
    function goFloor(id) {
      if (id === floorId || !floorBy(id)) return;
      missing = '';
      floorId = id;
      lastPile = floor().g || lastPile;
      selected = new Set();
      settle();
    }
    // Vai para uma altura: o andar da última estrutura, se ela tiver um ali; senão, o do mapa inteiro
    function goHeight(order) {
      const { floors } = M.heights(scene).find((q) => q.order === order);
      goFloor((floors.find((f) => f.g && f.g === lastPile) || floors[0]).id);
    }
    const stepFloor = (d) => { const all = M.heights(scene); const next = all[all.findIndex((q) => q.order === floor().order) + d]; if (next) goHeight(next.order); };
    const storeys = K.createFloors({ // a lista de andares e as estruturas, no mapas-andares.js
      opt, kind: s.kind, me: s.me, scene: () => scene, floor, goFloor, save, tool: () => tool, planOf: (f, area) => planNow(f, area),
      setTool: (id) => { if (id === 'select') release(); else setTool(id); }, keep: (area, pile) => keepBuilding(area, pile),
      preview: (id, patch) => { const old = scene.floors; scene.floors = old.map((f) => (f.id === id ? Object.assign({}, f, patch) : f)); paint(); scene.floors = old; }, // mostra enquanto a barra corre, sem gravar
      redraw: () => draw(), refresh: () => refresh(), openPanel: () => showDrawer(true)
    });

    const pile = K.createStack({ gm: s.gm, scene: () => scene, free, nameOf, change, reorder }); // em cima ou embaixo de quê, no mapas-camadas.js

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
    // Pixels livres em volta do mapa. As alças do Tamanho precisam de lugar, longe dos botões de zoom e de andar
    function margins() {
      const top = wide.matches || box.classList.contains('is-open') ? 0 : OPTIONS; // a barra do celular não pode cobrir o mapa
      return tool === 'size' ? { l: 30, t: top + 30, r: 30 + levels.node.offsetWidth, b: 30 + zoom.offsetHeight } : { l: 6, t: top + 6, r: 6, b: 6 };
    }
    function fit() {
      const { cols, rows } = M.sizeOf(floor());
      const edge = margins();
      const [w, hh] = [canvas.clientWidth - edge.l - edge.r, canvas.clientHeight - edge.t - edge.b];
      if (w <= 0 || hh <= 0) return;
      const side = clamp(M.fitSide(Math.min(w / cols, hh / rows) * ratioNow(), ratioNow()), STEPS[0] * ART.SIDE, 6 * ART.SIDE) / ratioNow();
      view = { x: edge.l + (w - cols * side) / 2, y: edge.t + (hh - rows * side) / 2, s: side };
      draw();
    }
    function framed() { // a moldura inteira está à vista
      const { cols, rows } = M.sizeOf(floor());
      const edge = margins();
      return view.x > edge.l - 12 && view.y > edge.t - 12 && view.x + cols * view.s < canvas.clientWidth - edge.r + 12 && view.y + rows * view.s < canvas.clientHeight - edge.b + 12;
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
      if (it.k === 'obj' || (it.k === 'token' && turns(it))) out.rot = turned(0, -(it.h || it.size || 1) / 2 - 26 / view.s);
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
      const ghosts = spot && spot.ok ? [spot.it] : g && g.line ? g.line : stamp && stamp.items && stamp.at ? stampItems() : [];
      const rows = (g && g.rows) || (spot && spot.ok && spot.rows);
      const at = spot ? spot.f : floorId; // o andar que muda
      const shown = rows || ghosts.length ? Object.assign({}, scene, {
        floors: rows ? scene.floors.map((f) => (f.id === at ? Object.assign({}, f, { rows }) : f)) : scene.floors,
        items: ghosts.length ? scene.items.concat(ghosts.map((it, i) => Object.assign({ z: 1e9 + i, l: scene.layers[0].id }, it, { id: 'ghost' + i, f: spot ? at : floorFor(it) }))) : scene.items
      }) : scene;
      const next = paintScene(c, shown, { view, ratio, floorId, only: s.gm && opt.solo, gm: s.gm, dimDark: true, lift, t: K.motion.on() ? instant : undefined });
      c.setTransform(ratio * view.s, 0, 0, ratio * view.s, ratio * view.x, ratio * view.y);
      const px = 1 / view.s;
      const [accent, good, bad] = [css('--ambar', '#f0b85a'), '#5fd38a', '#ff6b57'];
      const outline = (it, grow) => {
        c.save();
        if (it.k === 'light') { c.setLineDash([6 * px, 5 * px]); c.beginPath(); c.arc(it.x, it.y, it.r, 0, 7); c.stroke(); } else if (it.w && it.k !== 'rect') { c.translate(it.x, it.y); c.rotate(((it.rot || 0) * Math.PI) / 180); c.strokeRect(-it.w / 2, -it.h / 2, it.w, it.h); } else { const b = M.boundsOf(it); c.strokeRect(b.x - grow, b.y - grow, b.w + grow * 2, b.h + grow * 2); }
        c.restore();
      };
      const cellBox = (x, y, w2, h2, color) => { c.strokeStyle = color; c.strokeRect(x, y, w2, h2); };
      if (s.gm) storeys.draw(c, px, main === 'floors', hover, g);
      c.lineWidth = 2 * px;
      c.strokeStyle = accent;
      const items = chosen().map((it) => lift.get(it.id) || it);
      items.forEach((it) => outline(it, 3 * px));
      if (items.length === 1) Object.values(handlesOf(items[0], wide.matches ? 9 : 18)).forEach((p) => { c.fillStyle = '#ffffff'; c.beginPath(); c.arc(p.x, p.y, 6 * px, 0, 7); c.fill(); c.stroke(); });
      if (spot) { spot.cells.forEach(([x, y]) => cellBox(x, y, 1, 1, spot.ok ? good : bad)); if (spot.ok && !spot.cells.length) { c.strokeStyle = good; outline(spot.it, 0); } }
      if (ghosts.length && stamp) { c.strokeStyle = accent; ghosts.forEach((it) => outline(it, 2 * px)); }
      if (g && g.line) label(c, px, ctx.plural(Math.round(g.line.reduce((n, it) => n + it.w, 0)), 'casa', 'casas'), hover.x, hover.y);
      if (stamp && stamp.build && stamp.at) drawBuild(c, px, good, bad, accent);
      if (g && g.draft) M.drawItem(c, g.draft, getImage, { gm: s.gm });
      if (tool === 'size') drawEdges(c, px, accent);
      if (g && g.box) { c.strokeStyle = accent; c.setLineDash([5 * px, 4 * px]); c.strokeRect(g.box.x, g.box.y, g.box.w, g.box.h); c.setLineDash([]); if (g.tag) label(c, px, g.tag, g.box.x + g.box.w / 2, g.box.y); }
      if (hover && !g && !spot) {
        const p = cellAt(hover);
        const back2 = (opt.brush - 1) >> 1;
        if (tool === 'paint') cellBox(p.x - back2, p.y - back2, opt.brush, opt.brush, accent);
        else if (['room', 'fill', 'crop', 'wall', 'outline'].includes(tool)) cellBox(p.x, p.y, 1, 1, accent);
        else if (tool === 'trace') { const q = corner(hover); c.fillStyle = accent; c.beginPath(); c.arc(q.x, q.y, 5 * px, 0, 7); c.fill(); } else if (tool === 'pick') { const it = pick(hover, true); c.strokeStyle = accent; if (it) outline(it, 2 * px); else cellBox(p.x, p.y, 1, 1, accent); }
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
    // Tamanho: a moldura do mapa com oito alças. Arrastar uma leva a borda; um toque nela põe opt.step casas daquele lado
    const edgesOf = () => { // [{ x, y, fx, fy }], com fx e fy de 0 a 1
      const { cols, rows } = M.sizeOf(floor());
      const { l, t, r, b } = (gesture && gesture.grow) || { l: 0, t: 0, r: 0, b: 0 };
      return CORNERS.map(([fx, fy]) => ({ x: -l + fx * (cols + l + r), y: -t + fy * (rows + t + b), fx, fy }));
    };
    const grownBy = ({ fx, fy }, dx, dy) => { // quantas casas entram em cada lado quando a alça anda dx, dy
      const { cols, rows } = M.sizeOf(floor());
      const within = (n, side) => clamp(n, M.MIN_SIDE - side, M.MAX_SIDE - side);
      return { l: fx === 0 ? within(-dx, cols) : 0, r: fx === 1 ? within(dx, cols) : 0, t: fy === 0 ? within(-dy, rows) : 0, b: fy === 1 ? within(dy, rows) : 0 };
    };
    function drawEdges(c, px, accent) {
      const { cols, rows } = M.sizeOf(floor());
      const edges = edgesOf();
      const [x0, y0, x1, y1] = [edges[4].x, edges[4].y, edges[7].x, edges[7].y];
      const grow = gesture && gesture.grow;
      if (grow) { // o que entra fica claro; o que sai, vermelho
        [[x0, y0, x1, 0, grow.t], [x0, rows, x1, y1, grow.b], [x0, y0, 0, y1, grow.l], [cols, y0, x1, y1, grow.r]].forEach(([a, b, d, e, n]) => {
          if (!n) return;
          c.fillStyle = n > 0 ? 'rgba(240, 184, 90, 0.16)' : 'rgba(255, 92, 78, 0.34)';
          c.fillRect(Math.min(a, d), Math.min(b, e), Math.abs(d - a), Math.abs(e - b));
        });
      }
      c.strokeStyle = accent;
      c.strokeRect(x0, y0, x1 - x0, y1 - y0);
      edges.forEach((q) => {
        c.fillStyle = accent;
        c.beginPath(); c.arc(q.x, q.y, (wide.matches ? 10 : 13) * px, 0, 7); c.fill();
        c.strokeStyle = '#101820';
        c.beginPath(); c.moveTo(q.x - 5 * px, q.y); c.lineTo(q.x + 5 * px, q.y); c.moveTo(q.x, q.y - 5 * px); c.lineTo(q.x, q.y + 5 * px); c.stroke();
        c.strokeStyle = accent;
      });
      if (grow) label(c, px, (x1 - x0) + ' × ' + (y1 - y0), (x0 + x1) / 2, (y0 + y1) / 2);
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
       Onde a porta entraria: { ok, f: em que andar, it, cells: casas de parede que ela ocupa, rows: chão já com a parede que faltava }.
       O lado é descoberto sozinho, e um vão de uma parede é fechado para ela caber. */
    function doorSpot(p, id, size) {
      const d = ART.DOORS[id];
      const { x, y } = cellAt(p);
      const f = target(x, y, true);
      const it = M.pieceItem(id, true, d.states && d.states[opt.doorState] ? { state: opt.doorState } : {});
      const wide2 = d.grow && size ? size : d.w;
      if (!d.wall) {
        it.rot = opt.doorTurn * 90;
        const [a, b] = M.spanOf(it);
        return { ok: true, f: f.id, it: Object.assign(it, M.snap(Object.assign({}, scene.grid, { snap: true }), p.x, p.y, a, b)), cells: [], rows: null };
      }
      const { rows } = f;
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
      return { ok, f: f.id, it, cells, rows: fixed };
    }
    function putDoor(p) {
      const spot = doorSpot(p, opt.door, opt.doorWide);
      if (!spot.ok) throw fail(spot.cells.length > 1 ? 'Aqui não cabe: ela precisa de ' + spot.cells.length + ' casas de parede em linha.' : 'Toque numa parede, ou num vão entre duas paredes.');
      const f = usable(floorBy(spot.f));
      const taken = new Set(spot.cells.map(String));
      const old = scene.items.filter((it) => it.f === f.id && M.doorCells(it).some((q) => taken.has(String(q))));
      commit((spot.rows ? [floorOp(f, { rows: spot.rows })] : []).concat(old.map((it) => itemOp(it, null)), newOp(Object.assign(fresh(spot.it, topZ()), { f: f.id }))));
    }
    // Porta: aberta e fechada. Luz: acesa e apagada. É o que o toque duplo faz
    function flick(it) {
      const d = M.defOf(it);
      if (it.k === 'door' && d.states) { const keys = Object.keys(d.states); change([it], { state: it.state === 'open' || it.state === keys[1] ? keys[0] : keys[1] }); return true; }
      if (it.k === 'light' || (d && d.light)) { change([it], { off: !it.off }); return true; }
      return false;
    }

    /* ---------- 5. CARIMBO ----------
       Peças que seguem o ponteiro até serem postas. Vale para o acervo, a biblioteca, o conta-gotas e as construções.
       next: { items, w, h, name, once: põe uma vez só, from: id do registro na lista, turned: a pessoa já escolheu o giro } ou { build, name, scene } */
    function carry(next) {
      if (!free(layer(layerId)) && !scene.layers.some(free)) throw fail('Todas as camadas estão travadas. Destrave uma para pôr itens.');
      stamp = next;
      stamp.at = wide.matches ? hover : center();
      tool = 'stamp';
      selected = new Set();
      const home = next.build ? 'build' : next.items.every((it) => it.k === 'token') ? 'people' : main === 'light' ? 'light' : 'lib'; // o painel de onde ela veio
      const moved = home !== main;
      main = home;
      if (!wide.matches) { box.classList.remove('is-open'); ctx.toast(next.build ? 'Arraste a construção até o lugar e toque nela para pôr.' : pullable() ? 'Toque para pôr ou arraste para puxar em linha.' : 'Toque para pôr. Dois dedos movem o mapa.'); }
      if (moved) refresh(); else { renderBar(); renderOptions(); draw(); }
      canvas.focus({ preventScroll: true });
    }
    const carrySet = (set, more) => carry(Object.assign({ items: set.items, w: set.w, h: set.h }, more));
    const carryItems = (items, more) => { const set = M.structureFrom(items.map((it) => Object.assign({ x: 0, y: 0 }, it))); carry(Object.assign({ items: set.items, w: set.w, h: set.h, name: items.length === 1 ? nameOf(items[0]) : ctx.plural(items.length, 'peça', 'peças') }, more)); };
    const single = () => (stamp && stamp.items && stamp.items.length === 1 ? stamp.items[0] : null);
    const pullable = () => opt.fit && Boolean(single()) && FIT.pulls(single());
    function around(p) { // o chão e os vãos de porta do andar que recebe a peça posta ali
      const f = floorBy(floorFor({ k: 'obj', x: p.x, y: p.y }));
      return { rows: f.rows, gaps: new Set([].concat(...scene.items.filter((it) => it.k === 'door' && it.f === f.id && !M.defOf(it).see).map(M.doorCells)).map(String)) };
    }
    function stampItems(at) {
      const p = at || stamp.at;
      const one = single();
      if (one && FIT.adapts(one) && !((one.rot || 0) % 90)) { // móvel com costas vira para a parede, até a pessoa girar com a mão
        const put = (rot) => { const it = Object.assign({}, one, { rot }, !opt.fit && { solo: true }); const [w, hh] = M.spanOf(it); return Object.assign(it, M.snap(scene.grid, p.x, p.y, w, hh)); };
        return [stamp.turned || !opt.fit ? put(one.rot || 0) : FIT.faceWall(one, put, p, around(p))];
      }
      const c = M.snap(scene.grid, p.x, p.y, one && one.k === 'token' ? one.size || 1 : stamp.w, one && one.k === 'token' ? one.size || 1 : stamp.h);
      return stamp.items.map((it) => Object.assign({}, it, { x: round(it.x + c.x, 0.01), y: round(it.y + c.y, 0.01) }));
    }
    function turnStamp(flip) {
      if (stamp.build && places && places.now() === stamp.build) { places.turn(flip); return; } // veio do painel Prontos: a opção de lá gira junto
      if (stamp.build) {
        stamp.scene = Object.assign({}, inTow(), M.turnScene(inTow(), flip ? 0 : 1, flip));
        stamp.image = null;
      } else {
        if (single() && stamp.at) stamp.items = [Object.assign({}, single(), { rot: stampItems()[0].rot })]; // gira a partir do que está à vista
        stamp.items = M.turnItems(stamp.items, flip ? 0 : 1, flip);
        stamp.turned = true;
        if (!flip) [stamp.w, stamp.h] = [stamp.h, stamp.w];
      }
      draw();
    }
    function release() { // solta o que está na mão; o painel aberto continua o mesmo
      stamp = null;
      tool = 'select';
      refresh();
    }
    function drop(at, line) { // line: a fila que foi puxada
      if (stamp.build) { placeBuild(); return; }
      const once = stamp.once;
      const items = line || stampItems(at);
      if (once) { stamp = null; tool = 'select'; }
      addItems(items, !once);
      if (once) showSelected();
    }

    // O lugar que está na mão, como um mapa pequeno: { floors, groups, items }, com o andar de entrada no Térreo
    const inTow = () => { if (!stamp.scene) stamp.scene = K.sceneFrom(stamp.build.name, stamp.build); return stamp.scene; };
    // Onde ele ficaria: o canto e a medida, em casas, e o andar que recebe a entrada
    function buildSpot() {
      const { cols, rows } = M.sizeOf(M.ground(inTow()));
      return { x: Math.round(stamp.at.x - cols / 2), y: Math.round(stamp.at.y - rows / 2), cols, rows, here: target(Math.floor(stamp.at.x), Math.floor(stamp.at.y), true) };
    }
    const busyCells = (id) => { // casas do andar com alguma peça em cima
      const set = new Set();
      scene.items.forEach((it) => { if (it.f !== id || it.k === 'light' || it.k === 'entry' || it.pts) return; const b = M.boundsOf(it); for (let y = Math.floor(b.y + 0.05); y < b.y + b.h - 0.05; y++) for (let x = Math.floor(b.x + 0.05); x < b.x + b.w - 0.05; x++) set.add(x + ',' + y); });
      return set;
    };
    function drawBuild(c, px, good, bad, accent) {
      const at = buildSpot();
      const f = M.ground(inTow());
      if (!stamp.image) { // só o andar de entrada, com as casas vazias transparentes: ali o mapa continua como está
        stamp.image = M.snapshot(Object.assign({}, inTow(), { dark: 0, back: '', floors: [f], groups: [] }), f.id, ART.SIDE, getImage, { noGrid: true });
        const q = stamp.image.getContext('2d');
        q.setTransform(1, 0, 0, 1, 0, 0);
        if (!f.bg) f.rows.forEach((line, y) => { for (let x = 0; x < line.length; x++) if (line[x] === EMPTY) q.clearRect(x * ART.SIDE, y * ART.SIDE, ART.SIDE, ART.SIDE); });
      }
      const { rows } = at.here;
      const inside = reachOf(at.here);
      const busy = busyCells(at.here.id);
      let [over, out] = [0, 0];
      const fits = (x, y) => {
        const [X, Y] = [at.x + x, at.y + y];
        const old = M.cellAt(rows, X, Y);
        if (old === '' || !inside(X, Y)) { out++; return false; }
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
      const lines = [over && ctx.plural(over, 'casa', 'casas') + ' por cima de paredes ou peças', out && ctx.plural(out, 'casa', 'casas') + (at.here.g ? ' fora do contorno' : ' fora do mapa')].filter(Boolean);
      if (!lines.length) lines.push('Cabe aqui');
      const [a, b] = [toCell(145, (wide.matches ? 0 : OPTIONS) + 50), toCell(canvas.clientWidth - 145, canvas.clientHeight - 60)]; // o aviso fica à vista mesmo quando a construção passa da tela
      const [x, y] = [a.x < b.x ? clamp(at.x + at.cols / 2, a.x, b.x) : center().x, clamp(at.y, a.y, b.y)];
      lines.reverse().forEach((text, n) => label(c, px, text, x, y - n * 20 * px));
    }
    // O andar de entrada é pintado no escolhido; os outros viram uma estrutura, só do pedaço que o lugar ocupa
    function placeBuild() {
      const sc = inTow();
      const at = buildSpot();
      const here = usable(at.here);
      const inside = reachOf(here);
      const { cols, rows } = M.sizeOf(here);
      const cell = (it) => [Math.floor(it.x), Math.floor(it.y)];
      let z = topZ();
      const picture = (f) => { // a imagem de fundo dele, já no lugar
        if (!f.bg) return null;
        const [x, y, w, hh] = M.bgBox(sc, f);
        return { bg: f.bg, bgAt: [x + at.x, y + at.y, w, hh], bgTurn: f.bgTurn || 0, bgFlip: Boolean(f.bgFlip) };
      };
      const lay = (f) => { // um andar dele, já na moldura e na altura certas
        const part = M.reframe({ rows: f.rows, items: sc.items.filter((it) => it.f === f.id) }, cols, rows, at.x, at.y);
        return {
          f: M.raise(Object.assign({ name: f.name, order: f.order, rows: part.rows }, picture(f)), here.order + f.order),
          items: part.items.map((it) => Object.assign(it, { id: B.newId(), l: layerFor(it.k), z: z++, by: s.me }))
        };
      };
      const entry = M.ground(sc);
      const low = lay(entry);
      const takes = (x, y) => inside(x, y) && M.covers(sc, entry, x - at.x, y - at.y); // aqui ele fica no lugar do que havia
      const enters = low.items.filter((it) => inside(...cell(it))).map((it) => Object.assign(it, { f: here.id }));
      if (!enters.length && !low.f.rows.some((line, y) => Array.from(line).some((ch, x) => takes(x, y)))) throw fail(here.g ? onlyIn(here) : 'Ali o lugar fica todo fora do mapa.');
      let st = {
        floors: scene.floors.map((f) => (f === here ? Object.assign({}, f, { rows: M.within(f.rows, low.f.rows, takes) }, f.bg ? null : picture(entry)) : f)),
        items: scene.items.filter((it) => it.f !== here.id || it.k === 'token' || !takes(...cell(it))).concat(enters),
        groups: scene.groups, shown: scene.shown
      };
      const whole = sc.floors.filter((f) => !f.g && f !== entry);
      const piles = (whole.length ? [{ name: stamp.build.name, area: M.footprint([entry].concat(whole)), base: 0, floors: whole }] : [])
        .concat(sc.groups.map((g) => ({ name: g.name, area: g.area, base: g.base || 0, floors: sc.floors.filter((f) => f.g === g.id) })));
      let left = 0; // uma estrutura se apoia num andar do mapa inteiro, e só no Térreo ela tem subsolo
      piles.forEach((q) => {
        const fit2 = q.floors.filter((f) => !here.g && (here.order > 0 ? f.order > q.base : !here.order));
        const area = M.shiftArea(q.area, at.x, at.y, cols, rows);
        left += q.floors.length - fit2.length;
        if (fit2.length && area) st = storeys.build(st, q.name, area, here.order + q.base, fit2.map(lay));
      });
      if (st.floors.length > M.MAX_FLOORS) throw fail('Um mapa vai até ' + M.MAX_FLOORS + ' andares, somando os das estruturas.');
      release();
      if (here.order === floor().order) goFloor(here.id);
      save(st);
      if (here.bg && entry.bg) ctx.toast('A imagem de fundo ficou de fora: ' + here.name + ' já tem uma.');
      if (left) ctx.toast(here.g ? 'Só o andar de entrada entrou: uma estrutura não fica em cima de outra.' : here.order < 0 ? 'Só o andar de entrada entrou: os outros não cabem num subsolo.' : 'O subsolo ficou de fora: ele só cabe embaixo do Térreo.');
    }

    /* ---------- 6. MOUSE E TOQUE ---------- */
    const slack = () => 6 / view.s;
    // O que está embaixo do ponteiro: o do andar mais alto e, nele, o que está mais à frente
    function pick(p, deep) {
      const level = new Map(stack().map((f) => [f.id, f.order]));
      return M.sortedItems(scene, Array.from(level.keys())).reverse().filter((it) => M.hits(it, p.x, p.y, slack())).sort((a, b) => level.get(b.f) - level.get(a.f)).find(atHand(deep));
    }
    const screenPoint = (ev) => { const r = canvas.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; };
    const boxOf = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
    const cellsBox = (a, b) => { const q = boxOf(a, b); return { x: q.x, y: q.y, w: q.w + 1, h: q.h + 1 }; };
    const boxTag = (q) => q.w + ' × ' + q.h;
    const cancelGesture = () => { gesture = null; lift.clear(); draw(); };
    // canto de um desenho: encaixa no cruzamento mais perto quando o encaixe está ligado
    const corner = (p) => (scene.grid.snap && scene.grid.type !== 'hex' ? { x: Math.round(p.x), y: Math.round(p.y) } : p);
    const straight = (a, b) => (Math.abs(b.x - a.x) >= Math.abs(b.y - a.y) ? { x: b.x, y: a.y } : { x: a.x, y: b.y }); // Shift: só na horizontal ou na vertical
    // O que muda depois de pintar: a parede em volta do chão novo, ou o chão que aparece onde a parede foi apagada
    let outside = { rows: null, cells: null }; // o lado de fora do andar, como estava antes desta pintura
    function painted(rows) {
      const f = floor();
      const old = f.rows;
      const inside = (now) => (mask ? M.within(old, now, mask) : now); // numa estrutura, a pintura não passa do contorno
      if (main === 'walls') return inside(opt.wall === EMPTY ? M.unwall(old, rows) : rows);
      if (!opt.around || !M.isFloor(opt.mat)) return inside(rows);
      if (outside.rows !== old) outside = { rows: old, cells: M.outsideOf(old) };
      return inside(M.wallAround(old, inside(rows), opt.around, outside.cells, f.g && ((x, y) => M.inScope(scene, f, x, y))));
    }
    // Balde: a área termina no contorno
    function pour(at) {
      aim(at.x, at.y);
      const { rows } = floor();
      const shut = mask ? rows.map((line, y) => { let out = ''; for (let x = 0; x < line.length; x++) out += mask(x, y) ? line[x] : ' '; return out; }) : rows;
      const got = M.flood(shut, at.x, at.y, opt.mat);
      finishPaint(mask ? M.within(rows, got, mask) : got, at);
    }
    function finishPaint(rows, at) {
      const f = floor();
      if (!same(rows, f.rows)) commit(paintOps(rows));
      else if (f.g && !mask(at.x, at.y)) ctx.toast(onlyIn(f));
    }

    function pinch() {
      const [a, b] = Array.from(pointers.values());
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 };
    }
    let hold = 0; // espera do dedo parado numa peça
    function down(ev) {
      closeMenu();
      clearTimeout(hold);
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
      if (storeys.tracing()) { gesture = storeys.begin(cell); draw(); return; }
      if (['paint', 'wall', 'room', 'outline'].includes(tool)) aim(cell.x, cell.y);
      if (tool === 'paint' || tool === 'wall') {
        const size = tool === 'paint' ? opt.brush : 1;
        const ch = tool === 'paint' ? opt.mat : opt.wall;
        const base = M.paintLine(floor().rows, cell, cell, size, ch);
        gesture = { type: 'paint', a: cell, last: cell, size, ch, base, rows: painted(base) };
        draw();
        return;
      }
      if (tool === 'trace') { gesture = { type: 'trace', a: corner(p) }; return; }
      if (tool === 'size') {
        const reach = (ev.pointerType === 'mouse' ? 14 : 24) / view.s;
        const edge = edgesOf().find((q) => Math.hypot(q.x - p.x, q.y - p.y) <= reach);
        gesture = edge ? { type: 'size', a: p, edge, grow: grownBy(edge, 0, 0) } : { type: 'pan', last: sp, still: true };
        draw();
        return;
      }
      if (tool === 'room' || tool === 'outline') { gesture = { type: 'room', a: cell }; move(ev); return; }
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
      if (ev.pointerType !== 'mouse') hold = setTimeout(() => { // o dedo parado faz o papel do botão direito
        const now = pointers.get(ev.pointerId);
        if (!gesture || gesture.type !== 'move' || lift.size || !now || Math.hypot(now.x - sp.x, now.y - sp.y) > 8) return;
        cancelGesture();
        openMenu({ x: sp.x + 12, y: sp.y + 12 }, p);
        if (menu) menu.node.classList.add('is-held'); // o dedo ainda está na tela: soltar não pode valer como toque numa opção
      }, HOLD);
    }
    function showSelected() { // escolher algo no mapa abre o ícone Mover, que mostra os ajustes do que foi escolhido
      if (selected.size) main = 'move';
      refresh();
    }
    // Mouse: põe onde está. Dedo: a peça vai para onde ele tocou; a construção é arrastada e só um toque em cima dela confirma
    function downStamp(ev, sp, p) {
      gesture = { type: 'stamp', from: sp, still: true, sure: true, off: { x: 0, y: 0 }, pull: pullable() && p };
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
        if (!['select', 'pan', 'measure', 'pen', 'rect', 'circle', 'light', 'size'].includes(tool)) draw();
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
        if (g.pull) pullTo(g, ev.shiftKey);
      } else if (g.type === 'paint') {
        if (cell.x === g.last.x && cell.y === g.last.y) return;
        if (ev.shiftKey) g.base = M.paintLine(floor().rows, g.a, straight(g.a, cell), g.size, g.ch); else g.base = M.paintLine(g.base, g.last, cell, g.size, g.ch);
        g.rows = painted(g.base);
        g.last = cell;
      } else if (g.type === 'room') {
        const q = [floor().rows, g.a.x, g.a.y, cell.x, cell.y];
        g.rows = painted(tool === 'outline' ? M.strokeRect(...q, opt.wall) : M.fillRect(...q, opt.mat));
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
      } else if (g.type === 'pile') storeys.follow(g, cell);
      else if (g.type === 'size') g.grow = grownBy(g.edge, Math.round(p.x - g.a.x), Math.round(p.y - g.a.y));
      else if (g.type === 'measure') g.b = p;
      else if (g.type === 'box') {
        g.box = boxOf(g.a, p);
        const inside = (it) => { const b = M.boundsOf(it); return b.x < g.box.x + g.box.w && b.x + b.w > g.box.x && b.y < g.box.y + g.box.h && b.y + b.h > g.box.y; };
        const here = atHand();
        selected = new Set(Array.from(g.keep).concat(scene.items.filter((it) => inside(it) && here(it)).map((it) => it.id)));
      } else if (g.type === 'move') moveItems(g, p);
      else if (g.type === 'handle') moveHandle(g, p);
      draw();
    }
    // Arrastar com uma peça que se liga às vizinhas puxa uma fila dela, que faz uma curva. O primeiro passo diz por onde ela sai
    function pullTo(g, keep) { // keep: em linha reta
      const to = stamp.at;
      const [dx, dy] = [Math.abs(to.x - g.pull.x), Math.abs(to.y - g.pull.y)];
      const near = same(cellAt(to), cellAt(g.pull));
      if (near) g.across = undefined; else if (g.across === undefined) g.across = dx >= dy;
      g.line = near ? null : FIT.pull(Object.assign({}, single(), !stamp.turned && { rot: stampItems(g.pull)[0].rot }), g.pull, keep ? (dx >= dy ? { x: to.x, y: g.pull.y } : { x: g.pull.x, y: to.y }) : to, g.across, around(g.pull));
    }
    // Leva o item; um boneco também vira para o lado em que andou
    function walk(it, dx, dy) {
      const to = Object.assign({}, it, { x: it.x + dx, y: it.y + dy }, it.look && Math.hypot(dx, dy) > 0.3 && { rot: M.facing(dx, dy) });
      return Object.assign(to, { f: floorFor(to, floorBy(it.f)) });
    }
    function moveItems(g, p) {
      if (!lift.size && Math.hypot(p.x - g.a.x, p.y - g.a.y) * view.s < 4) return; // toque tremido não é arrasto
      const m = g.main;
      const to = { x: m.x + p.x - g.a.x, y: m.y + p.y - g.a.y };
      if (g.items.length === 1 && M.doorCells(m).length) { // porta: procura a parede embaixo do ponteiro e vira para ela
        g.spot = doorSpot(to, m.a, m.w);
        lift.set(m.id, Object.assign({}, m, { x: g.spot.it.x, y: g.spot.it.y, rot: g.spot.it.rot, f: g.spot.f }));
        return;
      }
      const freeForm = m.k === 'line' || m.k === 'circle' || m.k === 'rect' || m.k === 'wall';
      const [w, hh] = m.k === 'token' ? [m.size || 1, m.size || 1] : M.spanOf(m);
      let at = M.snap(scene.grid, to.x, to.y, w, hh);
      if (freeForm && scene.grid.snap) at = { x: m.x + Math.round(to.x - m.x), y: m.y + Math.round(to.y - m.y) }; // desenhos andam de casa em casa, sem sair do alinhamento
      g.items.forEach((it) => lift.set(it.id, walk(it, at.x - m.x, at.y - m.y)));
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
      clearTimeout(hold);
      if (menu) { const { node } = menu; setTimeout(() => node.classList.remove('is-held'), 60); }
      const g = gesture;
      const touch = ev.pointerType !== 'mouse';
      if (g && g.type === 'pinch') { if (!pointers.size) { gesture = null; const z = Math.round(zoomNow() * 4) / 4; if (z > 1) setZoom(z, g.last.x, g.last.y); } return; }
      gesture = null;
      if (!g) return;
      if (ev.type === 'pointercancel') { cancelGesture(); return; }
      const p = toCell(screenPoint(ev).x, screenPoint(ev).y);
      const at = cellAt(p);
      if (g.type === 'paint' || g.type === 'room') { if (g.rows) finishPaint(g.rows, at); } else if (g.type === 'fill') run(pour)(at);
      else if (g.type === 'pile') run(storeys.finish)(g);
      else if (g.type === 'door') run(putDoor)(p);
      else if (g.type === 'pick') run(takeSample)(p);
      else if (g.type === 'light') { const q = scene.grid.snap ? M.snap(scene.grid, p.x, p.y, 1, 1) : p; run(() => addItems([{ k: 'light', x: q.x, y: q.y, r: opt.radius, color: opt.light, power: 1 }], true))(); } else if (g.type === 'crop') { if (g.box) run(keepBuilding)(g.box); } else if (g.type === 'size') run(resizeBy)(Object.values(g.grow).some(Boolean) || Math.hypot(p.x - g.a.x, p.y - g.a.y) * view.s > 6 ? g.grow : sideStep(g.edge)); else if (g.type === 'stamp') { if (!stamp.build || !touch || (g.sure && g.still)) run(drop)(null, g.line); else renderOptions(); } else if (g.draft) run(() => addItems([g.draft], true))();
      else if (g.type === 'move' || g.type === 'handle') {
        const moved = new Map(lift);
        lift.clear();
        if (!moved.size && g.type === 'move') tapItem(g.main);
        if (g.spot && !g.spot.ok) ctx.toast('A porta precisa de uma parede.');
        else commit((g.spot && g.spot.rows ? [floorOp(floorBy(g.spot.f), { rows: g.spot.rows })] : []).concat((g.items || [g.item]).filter((it) => moved.has(it.id) && itemNow(it)).map((it) => {
          const m = moved.get(it.id);
          const patch = {};
          ['x', 'y', 'w', 'h', 'r', 'rot', 'size', 'f'].forEach((k) => { if (m[k] !== it[k]) patch[k] = m[k]; }); // só o que o arrasto mudou, sem pisar no que outra pessoa editou
          return itemOp(itemNow(it), patch);
        })));
      } else if (g.type === 'pan' && g.still && g.menu) openMenu(screenPoint(ev), p);
      else if (g.type === 'pan' && g.still && g.tap && selected.size) { selected = new Set(); showSelected(); } else if (g.type === 'box') showSelected();
      if (touch) { hover = null; if (stamp && !stamp.build) stamp.at = null; }
      draw();
    }
    function tapItem(it) { // dois toques seguidos no mesmo item
      const now = Date.now();
      if (s.gm && lastTap.id === it.id && now - lastTap.at < 400 && itemNow(it) && flick(itemNow(it))) lastTap = { id: '', at: 0 }; else lastTap = { id: it.id, at: now };
    }
    // Conta-gotas: o que está embaixo vira a ferramenta certa, já regulada
    function takeSample(p) {
      const it = pick(p, true);
      if (it) {
        if (it.k === 'door') { Object.assign(opt, { door: it.a, doorWide: it.w, doorTurn: Math.round((it.rot || 0) / 90) % 4 }); setTool('door'); } else if (it.k === 'light') { Object.assign(opt, { light: it.color, radius: it.r }); setTool('light'); } else if (it.k === 'wall') { Object.assign(opt, { wall: it.mat, shown: it.show }); setTool('trace'); } else if (it.k === 'line') { opt.pen = { name: '', color: it.color, width: it.width }; setTool('pen'); } else if (it.k === 'rect' || it.k === 'circle') { opt.shape = it.color; setTool(it.k); } else carryItems([it]);
        return;
      }
      const c = cellAt(p);
      const ch = M.cellAt((M.landing(scene, c.x, c.y, floor().order, true) || floor()).rows, c.x, c.y); // o chão que aparece ali
      if (!ch) return;
      if (M.isWall(ch)) { opt.wall = ch; setTool('wall'); } else { useMat(ch); setTool('paint'); }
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
        else if (key === 'a') act(() => { setTool('select'); selected = new Set(scene.items.filter(atHand()).map((it) => it.id)); showSelected(); });
        else if (key === 'c' && selected.size) act(copySelected);
        else if (key === 'v' && clipboard.length) act(() => carryItems(clipboard, { once: true, turned: true }));
        else if (key === 'd' && selected.size) act(() => copies(chosen(), 1));
        else if (key === 'f') act(() => openQuick('aqui'));
        return;
      }
      if (key === '/') { act(() => openQuick('tudo')); return; }
      if (ev.altKey) return;
      if (key === ' ' && !t.matches('button, a')) { ev.preventDefault(); space = true; stage.classList.add('is-pan'); return; }
      if (key === 'escape') { act(() => { if (closeMenu()) return; cancelGesture(); if (stamp || tool === 'crop' || storeys.tracing()) { release(); return; } selected = new Set(); setTool('select'); }); return; }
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
      const icon2 = MAINS.find((x) => x.key && x.key.toLowerCase() === key && (s.gm || !x.gm));
      if (next) act(() => setTool(next.id)); else if (icon2) act(() => openMain(icon2.id));
    }
    const copySelected = () => { clipboard = B.clone(chosen()); ctx.toast(ctx.plural(clipboard.length, 'item copiado.', 'itens copiados.') + ' Ctrl+V cola.'); };

    /* ---------- 8. TELA ---------- */
    const canvas = h('canvas', 'mp-canvas');
    canvas.setAttribute('role', 'img');
    canvas.tabIndex = -1;
    const stage = h('div', 'mp-stage', canvas);
    const head = h('div', 'mp-head');
    const bar = h('nav', 'mp-mains');
    const options = h('div', 'mp-opts'); // no celular: o que está na mão
    const levels = K.levelStack('Andar que você está vendo', (order) => goHeight(order));
    const sideTitle = h('h2', 'mp-side__title');
    const sideTabs = h('div', 'mp-sidetabs');
    const body = h('div', 'mp-side__body');
    const hand = h('div', 'mp-hand'); // no PC: o que está na mão, no pé do painel
    const feed = h('div', 'mp-feed');
    const state = h('span', 'mp-state');
    feed.setAttribute('aria-live', 'polite');
    bar.setAttribute('aria-label', 'O que fazer no mapa');
    const title = h('h1', 'visually-hidden', 'Editor de mapas');
    title.tabIndex = -1;
    const quickB = () => iconButton('search', 'Busca rápida (/)', () => openQuick('tudo')); // no PC fica no cabeçalho; no celular, junto do zoom
    const zoom = h('div', 'mp-zoom', quickB(), iconButton('minus', 'Afastar', () => stepZoom(-1)), iconButton('fit', 'Ver o mapa todo (0)', fit), iconButton('plus', 'Aproximar', () => stepZoom(1)));
    stage.append(options, feed, levels.node, zoom);
    const grip = button('', 'mp-side__grip', () => showDrawer(false));
    grip.setAttribute('aria-label', 'Fechar a gaveta');
    const box = h('div', 'mp-editor', title, head, bar, stage, h('aside', 'mp-side', grip, sideTitle, sideTabs, body, hand));

    // A barra: os ícones são sempre os mesmos, só muda qual está aberto
    const mains = MAINS.filter((m) => (s.gm || !m.gm) && (!m.table || s.kind === 'table'));
    const iconOf = (id) => mains.find((m) => m.id === id || (m.tabs || []).some((t) => t.id === id)); // o ícone em que um painel mora
    const titleOf = (m) => { const { key } = m.key ? m : toolsOf((m.tabs || [m])[0].id)[0] || m; return m.title + (key ? ' (' + key + ')' : ''); };
    const mainB = new Map(mains.map((m) => {
      const b = button(icon(m.look), 'mp-main', () => openMain(m.id));
      b.append(h('span', '', m.name));
      b.title = titleOf(m);
      return [m.id, b];
    }));
    bar.append(...mains.flatMap((m, i) => (i && mains[i - 1].set !== m.set ? [h('span', 'mp-mains__gap'), mainB.get(m.id)] : [mainB.get(m.id)])));
    function renderBar() {
      closeMenu();
      const at = iconOf(main);
      mainB.forEach((b, id) => b.setAttribute('aria-pressed', String(id === at.id)));
      if (!wide.matches) mainB.get(at.id).scrollIntoView({ block: 'nearest', inline: 'nearest' });
      sideTitle.textContent = at.title;
      renderTabs(at);
      box.dataset.main = main;
      stage.dataset.tool = tool;
    }
    let tabsOf = null; // ícone cujas abas estão montadas
    function renderTabs(at) { // no topo do painel, no lugar do título. As abas são sempre as mesmas: só muda qual está aberta
      const tabs = at.tabs || [];
      sideTitle.classList.toggle('visually-hidden', tabs.length > 0);
      sideTabs.hidden = !tabs.length;
      if (!tabs.length) return;
      lastTab[at.id] = main;
      if (tabsOf !== at) {
        tabsOf = at;
        sideTabs.setAttribute('role', 'group');
        sideTabs.setAttribute('aria-label', at.name);
        sideTabs.replaceChildren(...tabs.map((t) => { const b = button(icon(t.look), 'mp-sidetab', () => openMain(t.id, true)); b.append(h('span', '', t.name)); b.title = titleOf(t); return b; }));
      }
      Array.from(sideTabs.children).forEach((b, i) => b.setAttribute('aria-pressed', String(tabs[i].id === main)));
    }
    function refresh() { // depois de trocar de ícone, de ferramenta ou do que está na mão
      renderBar();
      renderPanel(true);
      renderOptions();
      draw();
    }
    // Um ícone da barra ou uma aba: abre o painel, já com a última ferramenta usada ali. Um ícone com abas abre na última que foi usada
    function openMain(id, stay) { // stay: a gaveta do celular fica aberta mesmo se já estava
      const at = iconOf(id);
      if (!wide.matches) {
        const again = at === iconOf(main);
        if (!stay && again && box.classList.contains('is-open')) { showDrawer(false); return; } // tocar de novo recolhe a gaveta
        box.classList.toggle('is-open', stay || id !== 'move' || again); // Mover só abre a gaveta no segundo toque: quase sempre a pessoa quer o mapa
      }
      if (at.tabs && id === at.id) id = lastTab[id] || at.tabs[0].id;
      const own = toolsOf(id).filter((t) => !t.loose);
      const next = (id !== 'move' && own.find((t) => t.id === lastTool[id])) || own[0];
      main = id;
      tool = next ? next.id : 'select';
      stamp = null;
      if (tool !== 'select') selected = new Set();
      refresh();
      if (tool === 'size') fit();
    }
    function setTool(id, inPanel) { // inPanel: escolhida no próprio painel, que continua aberto no celular
      const t = TOOLS.find((x) => x.id === id);
      if (t) { main = t.in; lastTool[main] = id; }
      if (id === 'trace' && (opt.wall === EMPTY || ART.WALLS[opt.wall].leaves)) opt.wall = 'A'; // linha fina não apaga nem é de mata
      tool = id;
      stamp = null;
      if (id !== 'select') selected = new Set();
      if (!wide.matches && !inPanel) box.classList.remove('is-open');
      refresh();
      if (id === 'size') fit();
    }
    function showDrawer(open) { // só no celular: no PC o painel está sempre à vista
      box.classList.toggle('is-open', open);
      refresh();
      if (tool === 'size') { resized(); if (!framed()) fit(); } // as alças das bordas ficam à vista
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
    const invite = s.kind === 'table' && button(s.id, 'mp-code', async () => {
      const link = location.href.split('#')[0] + '#/mapas/' + s.id;
      ctx.toast(await ctx.copyText(link) ? 'Convite copiado. Mande o link para o grupo.' : 'Código da mesa: ' + s.id);
    });
    if (invite) invite.title = 'Copiar o convite da mesa';
    head.append(...[iconButton('back', 'Voltar', () => ctx.go('mapas', s.kind === 'table' ? 'mesas' : '')), mapName, s.kind === 'map' && state, invite, h('span', 'mp-gap'), showB, quickB(), undoB, redoB].filter(Boolean));
    function renderHead() {
      canvas.setAttribute('aria-label', 'Mapa ' + scene.name + ', andar ' + levelName());
      mapName.textContent = scene.name;
      undoB.disabled = !undo.length;
      redoB.disabled = !redo.length;
      const { order } = floor();
      const onTable = s.kind === 'table' ? K.mainFloor(scene).order : null; // a altura que os jogadores veem
      const all = M.heights(scene);
      showB.hidden = !s.gm || onTable === null || onTable === order;
      levels.show(s.gm && all.length > 1 ? all.map((q) => ({ id: q.order, name: q.name, mark: q.order === onTable ? 'Os jogadores estão vendo este andar' : '' })) : [], order);
    }

    /* ---------- 9. BARRA DO CELULAR E MENU ---------- */
    let menu = null; // menu de ações rápidas: { node, x, y }
    function closeMenu() { if (!menu) return false; menu.node.remove(); menu = null; return true; }
    function fillMenu(nodes, beside) { // troca o que o menu mostra, sem passar da borda do mapa. beside: as peças que precisam continuar à vista
      if (!menu || !nodes.length) { closeMenu(); return; }
      const { node } = menu;
      let { x, y } = menu;
      node.classList.toggle('mp-menu--low', Boolean(beside) && !wide.matches);
      node.replaceChildren(...nodes);
      const [W, H, w, hh] = [stage.clientWidth, stage.clientHeight, node.offsetWidth, node.offsetHeight];
      if (beside) {
        const boxes = beside.map(M.boundsOf);
        const [left, right] = [Math.min(...boxes.map((b) => b.x)), Math.max(...boxes.map((b) => b.x + b.w))].map((v) => view.x + v * view.s);
        const [top, bottom] = [Math.min(...boxes.map((b) => b.y)), Math.max(...boxes.map((b) => b.y + b.h))].map((v) => view.y + v * view.s);
        if (right + w + 14 <= W) [x, y] = [right + 10, top];
        else if (left - w - 14 >= 0) [x, y] = [left - w - 10, top];
        else { // tela estreita: o menu desce e a peça sobe para a parte livre do mapa
          [x, y] = [(W - w) / 2, H - hh - 4];
          view.y += (y + (wide.matches ? 0 : 64)) / 2 - (top + bottom) / 2;
          draw();
        }
      }
      node.style.left = clamp(x, 4, Math.max(4, W - w - 4)) + 'px';
      node.style.top = clamp(y, 4, Math.max(4, H - hh - 4)) + 'px';
      node.querySelector('.mp-menu__item').focus({ preventScroll: true });
    }
    const menuKeys = () => Array.from(menu.node.querySelectorAll('button:not(:disabled)'));
    function useMat(ch) {
      if (ch !== opt.mat && opt.mat !== EMPTY) opt.recent = [opt.mat].concat(opt.recent.filter((x) => x !== opt.mat && x !== ch)).slice(0, 4);
      opt.mat = ch;
    }
    function useDoor(id, wide2, turn) { Object.assign(opt, { door: id, doorWide: wide2 || ART.DOORS[id].w, doorTurn: turn || 0, doorState: '' }); }
    const dot = (text, color, active, fn) => {
      const b = button(text, 'mp-swatch', fn);
      b.style.setProperty('--dot', color);
      b.setAttribute('aria-pressed', String(active));
      return b;
    };
    // A peça ou o lugar que segue o ponteiro: nome, posição e cores
    function inHand() {
      if (tool === 'crop') return [h('span', 'mp-opt', 'Arraste em volta da parte que você quer guardar.'), ghost('Cancelar', release)];
      const one = stamp.items && stamp.items.length === 1 && M.defOf(stamp.items[0]);
      const small = !wide.matches && stamp.build; // no celular, a planta tem mais botões e o nome dela não cabe
      return [!small && h('strong', 'mp-opt', stamp.name), wide.matches && pullable() && h('span', 'mp-opt', 'Arraste para puxar em linha'), iconButton('rotate', 'Girar (X)', () => turnStamp(false)), iconButton('flip', 'Espelhar (Shift+X)', () => turnStamp(true)),
        one && one.tints && stamp.items[0].k === 'obj' && swatches(one.tints, stamp.items[0].tint, (i) => { stamp.items[0] = Object.assign({}, stamp.items[0], { tint: i }); draw(); }),
        small && places && places.now() && ghost('Opções', () => showDrawer(true)),
        small && primary('Pôr aqui', () => drop()),
        small ? iconButton('close', 'Soltar', release) : ghost('Soltar', release)].filter(Boolean);
    }
    // Celular, com a gaveta fechada: as ferramentas do ícone, o que está escolhido (um toque abre as opções) e o que mais se usa
    function summary() {
      const now = (thumb, name) => { const b = button(thumb, 'mp-mat', () => showDrawer(true)); b.append(h('span', '', name), icon('up')); b.setAttribute('aria-label', name + '. Ver as opções'); return b; };
      const again = (fn) => () => { fn(); renderOptions(); draw(); };
      const one = selected.size === 1 && chosen()[0];
      if (selected.size) {
        return [h('strong', 'mp-opt', one ? nameOf(one) : ctx.plural(selected.size, 'item', 'itens')), chosen().some(turns) && iconButton('rotate', 'Girar', () => turnSelected(1, false)), chosen().some(turns) && iconButton('flip', 'Espelhar', () => turnSelected(0, true)),
          iconButton('copy', 'Duplicar', () => copies(chosen(), 1)), iconButton('trash', 'Apagar', removeSelected), ghost('Ajustar', () => { main = 'move'; showDrawer(true); })].filter(Boolean);
      }
      if (storeys.tracing()) return [h('span', 'mp-opt', storeys.hint()), ghost(tool === 'struct' ? 'Cancelar' : 'Pronto', release)];
      const kinds = toolsOf(main).filter((t) => !t.loose);
      const list = kinds.length > 1 ? kinds.map((t) => iconButton(t.look || t.id, t.name, () => setTool(t.id), t.id === tool)) : [];
      if (main === 'ground') {
        list.push(now(matThumb(opt.mat), matName(opt.mat)), ...opt.recent.concat(EMPTY).filter((ch) => ch !== opt.mat).slice(-4).map((ch) => { const b = button(matThumb(ch), 'mp-ibtn', again(() => useMat(ch))); b.title = matName(ch); b.setAttribute('aria-label', matName(ch)); return b; }));
      } else if (main === 'walls') list.push(now(matThumb(opt.wall), matName(opt.wall)));
      else if (main === 'doors') list.push(now(K.pieceThumb(M.pieceItem(opt.door, true), 32), ART.DOORS[opt.door].name), h('span', 'mp-opt', ART.DOORS[opt.door].wall ? 'Toque numa parede' : 'Toque no chão'));
      else if (main === 'light') list.push(...Object.entries(LIGHTS).map(([name, color]) => dot(name, color, opt.light === color, again(() => { opt.light = color; }))), ghost('Opções', () => showDrawer(true)));
      else if (main === 'draw') list.push(...(tool === 'pen' ? PENS.map((q) => dot(q.name, q.color, opt.pen.name === q.name, again(() => { opt.pen = Object.assign({}, q); }))) : []), ghost('Opções', () => showDrawer(true)));
      else if (main === 'floors') {
        const g = M.groupOf(scene, floor());
        list.push(now(planNow(floor(), g && M.areaOf(g.area).box), floor().name + (g ? ' · ' + g.name : '')), ghost('Contornar', () => setTool('struct')));
      } else if (main === 'size') list.push(h('span', 'mp-opt', 'Arraste as bordas do mapa'), ghost('Opções', () => showDrawer(true)));
      return list;
    }
    function renderOptions() {
      const phone = !wide.matches;
      const nodes = tool === 'stamp' || tool === 'crop' ? inHand() : phone && !box.classList.contains('is-open') ? summary() : [];
      options.replaceChildren(...(phone ? nodes : []));
      hand.replaceChildren(...(phone ? [] : nodes));
      [options, hand].forEach((el) => { el.hidden = !el.children.length; });
      putB.hidden = wide.matches && Boolean(stamp);
      const from = (stamp && stamp.from) || '';
      body.querySelectorAll('.mp-asset').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === from)));
    }
    // Botão direito, ou o dedo parado em cima de uma peça: as ações rápidas dela. sp: onde o menu abre, em pixels do mapa
    function openMenu(sp, p) {
      const hit = pick(p);
      if (hit && !selected.has(hit.id)) { selected = new Set([hit.id]); tool = 'select'; main = 'move'; refresh(); }
      if (!hit && !clipboard.length) return;
      const node = h('div', 'mp-menu');
      node.setAttribute('role', 'group');
      node.setAttribute('aria-label', 'Ações rápidas');
      menu = { node, x: sp.x, y: sp.y };
      stage.append(node);
      fillMenu(hit ? quickActs(hit.id) : [menuItem('Colar aqui', () => { carryItems(clipboard, { once: true, turned: true }); drop(p); })]);
      on(node, 'keydown', (e) => { const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!step) return; e.preventDefault(); e.stopPropagation(); const all = menuKeys(); all[(all.indexOf(document.activeElement) + step + all.length) % all.length].focus(); });
    }
    const menuItem = (text, fn, red) => button(text, 'mp-menu__item' + (red ? ' mp-menu__item--danger' : ''), () => { closeMenu(); return fn(); });
    function quickActs(id) { // id: a peça em que a pessoa abriu o menu
      const hit = scene.items.find((it) => it.id === id);
      const items = chosen();
      if (!hit || !items.length) return []; // outra pessoa acabou de tirar
      const one = items.length === 1;
      const d = one && M.defOf(hit);
      const hidden = items.every((it) => it.hidden);
      const again = () => fillMenu(quickActs(id));
      const states = s.gm && hit.k === 'door' && d && d.states ? Object.entries(d.states).filter(([state]) => state !== hit.state) : [];
      const layers = button('Camadas', 'mp-menu__item mp-menu__item--more', () => openLayers(again));
      layers.append(icon('right'));
      return [
        items.every((it) => it.k === 'token') && sizeRow(items, again),
        ...states.map(([state, text]) => menuItem('Deixar ' + text.toLowerCase(), () => change([hit], { state }))),
        one && (hit.k === 'light' || (d && d.light)) && menuItem(hit.off ? 'Acender' : 'Apagar a luz', () => flick(itemNow(hit))),
        items.some(turns) && menuItem(hit.k === 'token' && one ? 'Virar' : 'Girar 90°', () => turnSelected(1, false)),
        items.some(turns) && menuItem('Espelhar', () => turnSelected(0, true)),
        menuItem('Duplicar', () => copies(chosen(), 1)),
        menuItem('Copiar', copySelected),
        layerActs(again).length > 1 && layers,
        s.gm && menuItem(hidden ? 'Mostrar aos jogadores' : 'Esconder dos jogadores', () => change(chosen(), { hidden: !hidden })),
        menuItem('Guardar na biblioteca', saveToLibrary),
        !items.every((it) => ['light', 'entry', 'wall'].includes(it.k)) && menuItem('Baixar imagem', () => K.savePieces(chosen(), one ? nameOf(hit) : scene.name)),
        menuItem('Apagar', removeSelected, true)
      ].filter(Boolean);
    }
    // Em cima ou embaixo de quê, sem sair do menu. O quadro fica aberto e mostra a ordem nova a cada toque
    function layerActs(goBack) {
      if (!chosen().length) return [];
      const title = button(icon('left'), 'mp-menu__item mp-menu__back', goBack);
      title.append('Camadas');
      return [title, ...pile.view(chosen(), () => openLayers(goBack))];
    }
    const openLayers = (goBack) => fillMenu(layerActs(goBack), chosen());
    // Tamanho dos tokens, em casas
    function sizeRow(items, done) {
      return h('div', 'mp-menu__sizes', h('span', '', 'Tamanho'), ...K.SIZES.map((n) => {
        const b = button(String(n), 'mp-menu__size', () => { change(chosen(), { size: n }); done(); });
        b.title = n + ' × ' + n + (n === 1 ? ' casa' : ' casas');
        b.setAttribute('aria-label', 'Tamanho ' + b.title);
        b.setAttribute('aria-pressed', String(items.every((it) => (it.size || 1) === n)));
        return b;
      }));
    }

    /* ---------- 10. PEÇAS, LUGARES E BUSCA RÁPIDA ----------
       Os painéis Objetos, Tokens e Prontos e a busca rápida mostram os mesmos registros. take() diz o que cada um faz no mapa. */
    const PLACES = ['gerador', 'construcao', 'exemplo'];
    const BUILDER = ['porta', 'piso', 'parede'].concat(PLACES); // só quem mestra constrói
    const allowed = (list) => (s.gm ? list : list.filter((x) => !BUILDER.includes(x.type)));
    // Imagem do aparelho vira token ou objeto e fica na mão. files e at: arquivos soltos em cima do mapa, e onde
    async function bring(kind, files, at) {
      const made = await K.bringImages({ kind, files, ok: 'Pôr no mapa' });
      if (!made || !box.isConnected) return;
      Object.values(shelves).forEach((x) => x.again());
      if (made.length === 1) carryItems([made[0].data], { once: true }); else carrySpread(made.map((a) => M.structureFrom([Object.assign({ x: 0, y: 0 }, a.data)])));
      if (at) drop(at);
    }
    const bringButton = (kind) => { const b = button(icon('image'), 'btn btn--ghost btn--sm mp-bringb', () => bring(kind)); b.append('Trazer imagem do aparelho'); return b; };
    const entryPoint = () => ({ k: 'entry', name: 'Entrada' });
    const OWN = [F.record('outro', 'outro:imagem', 'Trazer imagem do aparelho', { icon: 'image', tags: ['foto figura arquivo token objeto importar exportar enviar upload'], says: 'Vira token ou objeto', act: () => bring('token') })]
      .concat(s.gm ? F.record('outro', 'outro:entrada', 'Ponto de entrada', { tags: ['marca chegada grupo'], says: 'Só quem mestra vê', item: entryPoint }) : []);
    const ready = () => allowed(F.acervo()); // o que não precisa ser buscado
    const dataOf = (x) => (x.asset ? x.asset.data : x.item());
    const isSet = (x) => Boolean(x.asset && x.asset.kind === 'set');
    const fits = (x) => Boolean(x.item || x.asset) && !PLACES.includes(x.type) && !x.door; // dá para arrastar e pôr junto com outras
    function take(x, once) {
      if (x.type === 'comando') return x.act();
      bank.use(x.id);
      if (x.act) return x.act();
      if (x.card) return ctx.go('mapas', 'mapa/' + x.card.id);
      if (PLACES.includes(x.type)) { openMain('build', true); return places.pick(x.asset ? 'minha:' + x.asset.id : x.def.id); }
      if (x.door) { useDoor(x.door); return setTool('door'); }
      if (x.type === 'parede') { opt.wall = x.mat; return setTool('wall'); }
      if (x.type === 'piso') { useMat(x.mat); return setTool('paint'); }
      if (isSet(x)) return carrySet(x.asset.data, { name: x.name, once, from: x.id });
      return carryItems([dataOf(x)], { name: x.name, once: once || x.type === 'personagem', from: x.id });
    }
    // Várias peças marcadas entram juntas, em fileiras, com uma casa livre entre elas
    const takeMany = (list) => carrySpread(list.map((x) => { bank.use(x.id); return isSet(x) ? x.asset.data : M.structureFrom([Object.assign({ x: 0, y: 0 }, dataOf(x))]); }));
    function carrySpread(sets) {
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
      carrySet({ items: items.map((it) => Object.assign(it, { x: it.x - w / 2, y: it.y - hh / 2 })), w, h: hh }, { name: ctx.plural(sets.length, 'peça', 'peças'), once: true });
    }

    // Os painéis Objetos e Tokens. Cada um nasce na primeira vez que a pessoa abre a aba
    const shelves = {};
    const SHELF = {
      lib: { hint: 'Buscar objeto', first: 'objeto', types: ['objeto', 'luz', 'item', 'conjunto'], names: ['Usados há pouco', 'Biblioteca e packs', 'Acervo'],
        sources: [{ when: ['item', 'use'], get: F.officialItems }, { when: ['item', 'use'], get: F.bankItems }] },
      people: { hint: 'Buscar token', first: '', extra: s.gm && [button('Ponto de entrada', 'link-btn', () => carryItems([entryPoint()], { once: true }))], types: ['personagem', 'token'], names: ['Usados há pouco', 'Seus', 'Tokens do Vortex'],
        sources: [{ when: 'now', get: F.characters }, { when: ['token', 'use'], get: F.creatures }] }
    };
    function shelf(id) {
      if (shelves[id]) return shelves[id];
      const { hint, first, extra, types, names, sources } = SHELF[id];
      const used = new Map(); // o que já foi usado sobe para o começo da lista, mas só na próxima vez que o mapa abrir
      bank.recents().slice(0, 12).forEach((x, i) => used.set(x, i));
      const place = (x) => (used.has(x.id) ? 0 : x.src === 'Oficial' ? 2 : 1);
      const mine = (list) => list.filter((x) => types.includes(x.type));
      shelves[id] = F.panel({
        compact: true, hint, extra, empty: 'Nada aqui ainda.', types, memory: { type: first },
        sources: [{ when: 'now', get: () => mine(ready()) }, { when: 'now', get: async () => mine(await F.library()) }].concat(sources),
        order: (list) => list.slice().sort((a, b) => place(a) - place(b) || (place(a) ? 0 : used.get(a.id) - used.get(b.id))),
        sections(list, still) {
          const groups = still ? names.map((name, i) => [name, list.filter((x) => place(x) === i)]).filter(([, some]) => some.length) : [];
          return groups.length > 1 ? groups : [['', list]];
        },
        act: (x) => take(x), enter: true, elsewhere: (text) => openQuick('tudo', text),
        many: { can: fits, text: (n) => 'Pôr ' + (n || '') + ' no mapa', act: takeMany },
        draw(x, act) {
          const b = button('', 'mp-asset', () => act(x));
          b.append(F.thumbOf(x), h('span', '', x.name));
          b.title = [x.name, F.says(x)].filter(Boolean).join(' · ');
          b.dataset.id = x.id;
          b.draggable = fits(x);
          b.addEventListener('dragstart', (ev) => { dragged = x; ev.dataTransfer.setData('text/plain', x.name); ev.dataTransfer.effectAllowed = 'copy'; });
          return h('li', 'mp-cell', b, F.starOf(x));
        }
      });
      return shelves[id];
    }

    // O painel Prontos: a lista de lugares e, com um escolhido, as opções dele. A planta fica na mão, em cima do mapa
    let places = null;
    function openPlaces() {
      if (places) return places;
      const crop = button('Guardar parte do mapa', 'link-btn', () => { stamp = null; tool = 'crop'; showDrawer(false); });
      crop.title = 'Uma sala ou um prédio deste mapa entra em Salvos e pode ser posto em qualquer mapa';
      places = K.builder({ shelf: true, extra: [crop], changed: holdPlace, done: putB });
      return places;
    }
    function holdPlace(got) { // a pessoa trocou de lugar ou mudou uma opção: a planta na mão muda junto, sem sair de onde está
      if (!got) { if (stamp) release(); return; }
      stamp = { build: got, name: got.name, at: stamp && stamp.build ? stamp.at : hover || center() };
      tool = 'stamp';
      selected = new Set();
      renderBar();
      renderOptions();
      draw();
    }

    function openQuick(mode, text) {
      if (document.querySelector('dialog[open]')) return;
      closeMenu();
      cancelGesture();
      F.quick({
        mode, text, act: (x) => take(x), here: inThisMap, closed: () => canvas.focus({ preventScroll: true }),
        records: () => commands().concat(ready(), OWN, F.officialItems()),
        more: () => Promise.all([F.library, F.characters, F.creatures, F.bankItems].concat(s.gm ? [async () => F.generators(), async () => F.examples(), async () => (await F.myMaps()).filter((x) => x.card.id !== s.id)] : [])
          .map((get) => get().catch((err) => { report(err); return []; }))).then((lists) => allowed(lists.flat()))
      });
    }
    // O que há no mapa aberto, do mais perto do meio da tela para o mais longe. Jogador só acha o que ele vê
    function inThisMap() {
      const mid = center();
      const inView = inSight();
      const seen = (it) => s.gm || (inView(it) && !it.hidden && !(layer(it.l) || {}).hidden && !['light', 'entry', 'wall'].includes(it.k) && !M.looksWall(it, false));
      const kindOf = (it) => (it.k === 'token' ? (it.char ? 'personagem' : 'token') : it.k === 'light' || (M.defOf(it) || {}).light ? 'luz' : it.k === 'door' ? 'porta' : it.k !== 'obj' ? 'outro' : it.item ? 'item' : 'objeto');
      return scene.items.filter(seen).map((it) => {
        const b = M.boundsOf(it);
        const [x, y] = [b.x + b.w / 2, b.y + b.h / 2];
        const d = M.defOf(it);
        const place = floorBy(it.f);
        const rec = F.record(kindOf(it), 'aqui:' + it.id, nameOf(it), {
          tags: [d && d.name, d && d.words, it.cat], text: it.note || '', item: () => it, act: () => showItem(it.id),
          says: [scene.floors.length > 1 && place && place.name, place && (M.groupOf(scene, place) || {}).name, 'casa ' + (Math.floor(x) + 1) + ', ' + (Math.floor(y) + 1), it.hidden && 'escondido'].filter(Boolean).join(' · ')
        });
        return { rec, far: (place ? Math.abs(place.order - floor().order) : 0) * 1e4 + Math.hypot(x - mid.x, y - mid.y) };
      }).sort((a, b) => a.far - b.far).map((x) => x.rec);
    }
    function showItem(id) { // leva a vista até a peça e marca ela
      const it = scene.items.find((x) => x.id === id);
      if (!it) throw fail('Essa peça já não está no mapa.');
      if (s.gm) goFloor(it.f);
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
      const lamps = lampsOf();
      const doors = onLevel(scene.items).filter((it) => canEdit(it) && it.k === 'door' && (M.defOf(it).states || {}).locked);
      const turnOn = (off) => () => { change(lamps, { off }); ctx.toast(off ? 'Luzes deste andar apagadas.' : 'Luzes deste andar acesas.'); };
      const setDoors = (state, text) => () => { change(doors, { state }); ctx.toast(text); };
      const list = [];
      if (lamps.length) list.push(['Apagar as luzes deste andar', 'desligar escuro', turnOn(true), 'light'], ['Acender as luzes deste andar', 'ligar claro', turnOn(false), 'light']);
      if (s.gm && doors.length) list.push(['Abrir todas as portas', 'destrancar', setDoors('open', 'Portas deste andar abertas.'), 'door'], ['Fechar todas as portas', '', setDoors('closed', 'Portas deste andar fechadas.'), 'door'], ['Trancar todas as portas', 'chave', setDoors('locked', 'Portas deste andar trancadas.'), 'lock']);
      const { order } = floor();
      if (s.gm) M.heights(scene).filter((q) => q.order !== order).forEach((q) => list.push(['Ir para ' + q.name, 'andar ' + q.order + ' subir descer nível', () => goHeight(q.order), q.order > order ? 'up' : 'down']));
      if (s.kind === 'table' && s.gm && order !== K.mainFloor(scene).order) list.push(['Mostrar este andar aos jogadores', 'mesa', () => setScene({ shown: floorId }), 'eye']);
      const still = !K.motion.on();
      list.push([still ? 'Ligar as animações' : 'Parar as animações', 'mexer movimento água fogo neon telas', () => { setMotion(still); ctx.toast(still ? 'Animações ligadas neste aparelho.' : 'Animações paradas neste aparelho.'); }, still ? 'eye' : 'eyeoff']);
      list.push(['Ver o mapa todo', 'enquadrar zoom afastar', fit, 'fit'], ['Procurar neste mapa', 'achar localizar onde está', () => K.soon(() => openQuick('aqui')), 'search']);
      TOOLS.filter((t) => (s.gm || !t.gm) && !t.needs).forEach((t) => list.push([t.name, 'ferramenta', () => setTool(t.id), t.look || t.id]));
      mains.filter((m) => !m.tabs && toolsOf(m.id).every((t) => t.loose)).forEach((m) => list.push(['Abrir ' + m.title.toLowerCase(), 'painel opções', () => openMain(m.id, true), m.look]));
      list.push(['Desfazer', 'voltar', back, 'undo'], ['Refazer', '', forth, 'redo']);
      if (s.gm) {
        const { grid } = scene;
        list.push(
          [grid.show ? 'Esconder a grade' : 'Mostrar a grade', 'casas quadrados', () => setScene({ grid: Object.assign({}, scene.grid, { show: !scene.grid.show }) }), 'room'],
          ['Cortar no conteúdo', 'borda vazia tamanho', cropMap, 'room'],
          ['Girar o mapa', '', () => turnMap(1, false), 'rotate'], ['Espelhar o mapa', '', () => turnMap(0, true), 'flip'],
          ['Novo andar', 'criar piso subir em cima', () => storeys.add(1), 'up'], ['Novo subsolo', 'criar porão andar descer embaixo', () => storeys.add(-1), 'down'], ['Trazer um mapa salvo', 'juntar somar', bringMap, 'map'],
          s.kind === 'table' ? ['Salvar como mapa', 'guardar copiar', saveAsMap, 'map'] : ['Abrir mesa com este mapa', 'jogar jogadores', openAsTable, 'people'], ['Baixar imagem', 'exportar png foto', download, 'image']
        );
      }
      return list.map(([name, words, act, look]) => F.record('comando', 'comando:' + name, name, { tags: [words], act, icon: look, says: '' }));
    }

    /* ---------- 11. PAINÉIS ----------
       PANEL tem um painel para cada ícone da barra, ou para cada aba dele, com tudo o que ele faz. */
    let stale = false;
    let settling = false;
    let shown = ''; // painel que está na tela
    const scrolls = {}; // onde cada um estava
    function renderPanel(force) {
      if (!wide.matches && !box.classList.contains('is-open')) return; // gaveta fechada: ela é montada ao abrir
      if (storeys.dragging() || (settling && !force)) { stale = true; return; } // trocar a lista agora soltaria o andar que está na mão
      if (!force && body.contains(document.activeElement) && document.activeElement.matches('input, textarea, select')) { stale = true; return; } // não troca o campo no meio da digitação
      stale = false;
      if (shown) scrolls[shown] = body.scrollTop;
      shown = main;
      refill(body, PANEL[main]().filter(Boolean));
      body.scrollTop = scrolls[main] || 0;
    }
    const freshen = () => K.soon(() => { if (stale && !off.signal.aborted) renderPanel(true); }); // atualiza ao sair do campo
    on(body, 'focusout', freshen);
    // no evento change o foco ainda não chegou ao próximo campo: o painel espera ele passar
    on(body, 'change', () => { stale = settling = true; setTimeout(() => { settling = false; }); freshen(); }, { capture: true });

    // As ferramentas de um ícone, lado a lado
    function ways(id) {
      const box2 = h('div', 'mp-ways', ...toolsOf(id).map((t) => {
        const b = button(icon(t.look || t.id), 'mp-way', () => setTool(t.id, true));
        b.append(h('span', '', t.short));
        b.title = t.name + ' (' + t.key + ')';
        b.setAttribute('aria-pressed', String(t.id === tool));
        return b;
      }));
      box2.setAttribute('role', 'group');
      box2.setAttribute('aria-label', 'Ferramentas');
      return box2;
    }
    // Cores com nome e, no fim, uma à escolha
    const dots = (all, value, fn) => h('div', 'mp-dots', ...Object.entries(all).map(([name, color]) => dot(name, color, value === color, () => { fn(color); renderPanel(true); })),
      h('label', 'mp-dots__own', colorInput(value, (v) => { fn(v); renderPanel(true); }), 'Outra'));
    const chose = () => { if (wide.matches) draw(); else showDrawer(false); }; // escolhido o material, o celular volta ao mapa
    const live = (key, make) => (v) => { const old = scene[key]; scene[key] = make(v); paint(); scene[key] = old; }; // mostra enquanto a barra corre, sem gravar
    const metresOf = (cells) => String(cells).replace('.', ',') + (cells === 1 ? ' casa' : ' casas') + ' (' + K.metres(cells, scene.grid.unit) + ' m)';
    function brushThumb(n) {
      const q = h('i', '');
      q.style.width = q.style.height = 6 + n * 4 + 'px';
      return h('span', 'mp-thumb mp-brush', q);
    }
    function strokeThumb(q) {
      const cv = h('canvas', 'mp-thumb');
      const [w, hh, cell] = [64, 36, 18]; // pixels, e quantos valem uma casa
      cv.width = w * 2;
      cv.height = hh * 2;
      const c = cv.getContext('2d');
      c.scale(cell * 2, cell * 2);
      M.drawItem(c, Object.assign({ k: 'line', color: q.color, width: q.width }, M.lineFrom(Array.from({ length: 13 }, (_, i) => [0.6 + i * 0.196, 1 + Math.sin(i / 2) * 0.35]).flat())), getImage, {});
      return cv;
    }
    const plans = new Map(); // planta pequena de cada andar, refeita só quando ele muda
    function planNow(f, area) { // area: só este pedaço, { x, y, w, h } em casas
      const items = scene.items.filter((it) => it.f === f.id && it.k === 'obj');
      const old = plans.get(f.id);
      if (old && old.rows === f.rows && same(old.area, area) && old.items.length === items.length && old.items.every((it, i) => it === items[i])) return old.node;
      const node = K.planOf(f.rows, items, area);
      plans.set(f.id, { rows: f.rows, area, items, node });
      return node;
    }

    const PANEL = {
      move() {
        const items = chosen();
        if (!items.length) {
          return [ways('move'), h('p', 'empty', 'Clique num item do mapa para mexer nele.'), !s.gm && h('p', 'block__hint', 'Você move os tokens aliados e tudo o que você mesmo puser no mapa.'),
            !wide.matches && h('p', 'block__hint', 'Segure o dedo numa peça para ver o que dá para fazer com ela.'),
            wide.matches && h('div', 'mp-keys', h('h3', 'mp-sub', 'Atalhos'), h('p', 'block__hint', 'Roda do mouse aproxima. Botão direito arrastado, botão do meio ou Espaço move a vista. Botão direito numa peça mostra o que dá para fazer com ela. Shift soma à seleção e deixa a parede reta.'), h('p', 'block__hint', 'X gira, Shift+X espelha, setas andam uma casa, Enter põe a peça que está no ponteiro, Ctrl+Z desfaz, Ctrl+C e Ctrl+V copiam, Ctrl+D duplica, Delete apaga, Esc solta tudo. A tecla / abre a busca rápida e Ctrl+F procura neste mapa.' + (s.gm ? ' Dois cliques abrem uma porta ou acendem uma luz. Page Up e Page Down trocam de andar.' : '')))];
        }
        const one = items.length === 1 ? items[0] : null;
        const preview = (patch) => { lift.set(one.id, Object.assign({}, one, lift.get(one.id), patch)); draw(); };
        const update = (patch) => change([one], patch);
        const parts = [ways('move'), h('h3', 'mp-panel__title', one ? nameOf(one) : ctx.plural(items.length, 'item', 'itens'))];
        if (one) parts.push(...itemForm(one, { change: update, preview, roll: publish })); else parts.push(row(ghost('Girar 90°', () => turnSelected(1, false)), ghost('Espelhar', () => turnSelected(0, true))));
        const order = pile.view(items, () => renderPanel(true));
        if (order.length) parts.push(h('h4', 'mp-sub', 'Camadas'), ...order);
        if (s.gm) {
          const homes = scene.floors.filter((f) => items.every((it) => it.f === f.id || M.inScope(scene, f, Math.floor(it.x), Math.floor(it.y)))).reverse(); // onde tudo isso cabe
          parts.push(homes.length > 1 && field('Andar', select(homes.map((f) => [f.id, [f.name, (M.groupOf(scene, f) || {}).name].filter(Boolean).join(' · ')]), items[0].f, (v) => change(items, { f: v }))),
            check('Escondido dos jogadores', items.every((it) => it.hidden), (v) => change(items, { hidden: v })));
        }
        parts.push(h('div', 'mp-row mp-row--btns', ghost('Duplicar', () => copies(chosen(), 1)), ghost('Guardar na biblioteca', saveToLibrary), danger('Apagar', removeSelected)));
        return parts;
      },
      ground() {
        return [
          ways('ground'),
          tool === 'paint' && group('Tamanho do pincel', tiles([1, 2, 3, 5, 7].map((n) => ({ id: n, name: n + ' × ' + n, thumb: () => brushThumb(n) })), opt.brush, (n) => { opt.brush = n; draw(); }, 'mp-tiles--five')),
          group('Material', tiles(matTiles(ART.FLOORS), opt.mat, (ch) => { useMat(ch); chose(); })),
          group('Parede em volta', tiles([{ id: '', name: 'Nenhuma', thumb: () => h('span', 'mp-thumb', icon('close')) }].concat(matTiles(ART.WALLS).slice(1)), opt.around, (ch) => { opt.around = ch; }), 'O chão que você pintar já ganha parede na borda.')
        ];
      },
      walls() {
        const thin = tool === 'trace';
        return [
          ways('walls'),
          group('Material', tiles(matTiles(ART.WALLS).filter((x) => !thin || (x.id !== EMPTY && !ART.WALLS[x.id].leaves)), opt.wall, (ch) => { opt.wall = ch; chose(); })),
          thin && check('Aparece no mapa', opt.shown, (v) => { opt.shown = v; }),
          h('p', 'block__hint', thin ? 'Vai de um canto a outro das casas e barra a luz mesmo sem aparecer. Serve para acompanhar as paredes de uma imagem de fundo.' : 'Uma parede ocupa a casa inteira. Shift deixa ela reta. Apagar devolve o chão que está em volta.')
        ];
      },
      doors() {
        const d = ART.DOORS[opt.door];
        const list = (wall) => tiles(Object.values(ART.DOORS).filter((x) => Boolean(x.wall) === wall).map((x) => ({ id: x.id, name: x.name, thumb: () => K.pieceThumb(M.pieceItem(x.id, true), 40) })), opt.door, (id) => { useDoor(id); renderPanel(true); chose(); });
        return [
          group('Na parede', list(true)), group('No chão', list(false)),
          h('h3', 'mp-sub', d.name),
          d.grow && segmented('Casas de largura', [1, 2, 3, 4, 5, 6].map((n) => [n, String(n)]), opt.doorWide || d.w, (n) => { opt.doorWide = n; draw(); }),
          d.states && segmented('Como ela entra', Object.entries(d.states), opt.doorState || M.pieceItem(d.id, true).state, (v) => { opt.doorState = v; draw(); }),
          !d.wall && group('Posição', h('div', 'mp-two', ghost('Girar 90° (X)', () => { opt.doorTurn = (opt.doorTurn + 1) % 4; draw(); }))),
          h('p', 'block__hint', d.wall ? 'Clique numa parede, ou no vão entre duas paredes. Ela vira sozinha para o lado certo.' : 'Clique no chão, no lugar em que ela fica.')
        ];
      },
      lib: () => [
        h('div', 'mp-fit', check('Encaixe automático', opt.fit, (v) => { opt.fit = v; renderOptions(); draw(); }), h('p', 'block__hint', 'Peças iguais lado a lado se ligam, e móveis viram para a parede.')),
        bringButton('obj'),
        shelf('lib').node,
        wide.matches && h('p', 'block__hint', 'Escolha uma peça e clique no mapa quantas vezes quiser, ou arraste. X gira, Esc solta. A tecla / procura em tudo.')
      ],
      people: () => [bringButton('token'), shelf('people').node, s.gm && h('p', 'block__hint', 'O ponto de entrada marca por onde o grupo chega. Só quem mestra vê.')],
      light() {
        const lamps = lampsOf();
        const kinds = new Map(F.acervo().filter((x) => x.type === 'luz').map((x) => [x.id, x]));
        const on = lamps.filter((it) => !it.off).length;
        const all = (off) => () => change(lampsOf(), { off });
        return [
          h('p', 'block__hint', 'Clique no mapa para pôr uma luz solta, ou escolha uma luminária.'),
          group('Cor da luz', dots(LIGHTS, opt.light, (v) => { opt.light = v; })),
          field('Alcance: ' + metresOf(opt.radius), slider(opt.radius, 1, 20, 0.5, () => {}, (v) => { opt.radius = v; })),
          group('Luminárias', tiles(Array.from(kinds.values()).map((x) => ({ id: x.id, name: x.name, thumb: () => F.thumbOf(x, 40) })), (stamp && stamp.from) || '', (id) => take(kinds.get(id)))),
          h('h3', 'mp-sub', 'Neste mapa'),
          field('Escuridão', slider(scene.dark, 0, 1, 0.05, live('dark', (v) => v), (v) => setScene({ dark: v })), 'Com luzes, o resto do mapa some no escuro. Quem mestra ainda enxerga um pouco.'),
          lamps.length > 0 && group('Luzes de ' + levelName() + ': ' + on + ' de ' + lamps.length + (on === 1 ? ' acesa' : ' acesas'), h('div', 'mp-two', ghost('Acender todas', all(false)), ghost('Apagar todas', all(true))))
        ];
      },
      build: () => [openPlaces().node],
      draw() {
        const pen = tool === 'pen';
        return [
          ways('draw'),
          pen && group('Tipo de traço', tiles(PENS.map((q) => ({ id: q.name, name: q.name, thumb: () => strokeThumb(q) })), opt.pen.name, (name) => { opt.pen = Object.assign({}, PENS.find((q) => q.name === name)); renderPanel(true); }, 'mp-tiles--three')),
          pen ? row(field('Cor', colorInput(opt.pen.color, (v) => { opt.pen = Object.assign({}, opt.pen, { name: '', color: v }); })), field('Espessura', slider(opt.pen.width, 0.05, 3, 0.05, () => {}, (v) => { opt.pen = Object.assign({}, opt.pen, { name: '', width: v }); })))
            : group('Cor', dots(SHAPES, opt.shape, (v) => { opt.shape = v; })),
          h('p', 'block__hint', pen ? 'Segure e arraste para desenhar.' : 'Arraste de um canto a outro. Serve para marcar áreas, alcances e zonas de efeito.')
        ];
      },
      floors: () => storeys.panel(),
      size() {
        const v = M.sizeOf(floor());
        return [
          h('p', 'mp-panel__size', K.sizeText(v.cols, v.rows, scene.grid.unit)),
          group('Mais espaço no mapa', K.sidePicker(planNow(M.ground(scene)), (side, dir) => resizeBy(Object.assign({ l: 0, t: 0, r: 0, b: 0 }, { [side]: dir * opt.step }))), 'Ou arraste as bordas direto no mapa. Um clique numa alça também abre espaço daquele lado.'),
          segmented('Casas por clique', [1, 5, 10, 20].map((n) => [n, String(n)]), opt.step, (n) => { opt.step = n; }),
          segmented('Chão do espaço novo', [[true, 'Igual ao da borda'], [false, 'Vazio']], opt.spread, (x) => { opt.spread = x; }),
          K.sizePicker(v, { unit: scene.grid.unit, late: true, changed: () => resizeTo(v.cols, v.rows) }).node,
          group('O que fica parado ao mudar a medida', K.anchorPicker(opt.at, (i) => { opt.at = i; })),
          group('O mapa todo', h('div', 'mp-two', ghost('Girar 90°', () => turnMap(1, false)), ghost('Espelhar', () => turnMap(0, true)), ghost('Cortar no conteúdo', cropMap)), 'Cortar tira a borda vazia em volta do que já foi feito.')
        ];
      },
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
        const g = scene.grid;
        const grid = (p) => setScene({ grid: Object.assign({}, scene.grid, p) });
        const emojis = scene.items.filter((it) => M.fromEmoji(it));
        return [
          field('Nome do mapa', textInput(scene.name, (v) => { if (v) setScene({ name: v }); })),
          segmented('Onde não há chão', [['', 'Escuro'], ['stars', 'Estrelas']], scene.back || '', (v) => setScene({ back: v })),
          h('h3', 'mp-sub', 'Grade'),
          segmented('Formato', [['square', 'Quadrada'], ['hex', 'Hexagonal']], g.type, (v) => grid({ type: v })),
          row(field('Cor', colorInput(g.color, (v) => grid({ color: v }))), field('Metros por casa', numberInput(g.unit || 1.5, 0.1, 1000, 0.1, (v) => grid({ unit: v })))),
          field('Força das linhas', slider(g.alpha, 0.05, 1, 0.05, live('grid', (v) => Object.assign({}, g, { alpha: v })), (v) => grid({ alpha: v }))),
          h('div', 'mp-checks', check('Mostrar a grade', g.show, (v) => grid({ show: v })), check('Encaixar itens nas casas', g.snap, (v) => grid({ snap: v }))),
          h('h3', 'mp-sub', 'Neste aparelho'),
          check('Animar água, fogo, neon e telas', K.motion.on(), setMotion),
          h('h3', 'mp-sub', s.kind === 'table' ? 'Mesa' : 'Usar o mapa'),
          h('div', 'mp-form',
            emojis.length > 0 && primary('Trocar ' + ctx.plural(emojis.length, 'emoji', 'emojis') + ' por pixel art', () => change(emojis, (it) => Object.assign(M.fromEmoji(it), { emoji: undefined }))),
            s.kind === 'table' ? ghost('Salvar como mapa', saveAsMap) : primary('Abrir mesa com este mapa', openAsTable),
            h('div', 'mp-two', ghost('Trazer um mapa salvo', bringMap), ghost('Baixar imagem', download)))
        ];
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
    const putB = primary('Pôr no mapa', () => { // no pé das opções de um lugar pronto
      if (!stamp) holdPlace(places.now());
      if (!wide.matches) { showDrawer(false); ctx.toast('Arraste a construção até o lugar e toque nela para pôr.'); }
    });
    /* Um pedaço do mapa (area, em casas) vira uma construção da biblioteca, com o andar que se vê como entrada.
       pile: só uma estrutura, no recorte do contorno dela e com o chão em que ela se apoia como entrada */
    async function keepBuilding(area, pile) {
      const v = await ask(pile ? 'Guardar ' + pile.name : 'Guardar como construção', [
        { key: 'name', label: 'Nome', value: pile ? pile.name : '', required: true, max: 80 }, { key: 'folder', label: 'Pasta', value: '' }
      ].concat(!pile && M.heights(scene).length > 1 ? { key: 'all', label: 'Levar também os outros andares', type: 'check', value: true } : []), 'Guardar');
      if (!v) return;
      const base = pile ? pile.base || 0 : floor().order;
      const inside = pile ? M.areaOf(pile.area).has : () => true;
      const { cols, rows } = M.sizeOf(floor());
      const floors = M.heights(scene).filter((q) => pile || v.all || q.order === base).map(({ order, floors: all }) => {
        const parts = pile ? all.filter((f) => f.g === pile.id || (order === base && !f.g)) : M.stackOf(scene, order).filter((f) => f.order === order);
        if (!parts.length) return null;
        const seenB = (it, x, y) => inside(x, y) && !parts.slice(parts.findIndex((f) => f.id === it.f) + 1).some((f) => M.covers(scene, f, x, y));
        const items = M.sortedItems(scene, parts.map((f) => f.id)).filter((it) => it.k !== 'token' && seenB(it, Math.floor(it.x), Math.floor(it.y)));
        const got = M.reframe({ rows: M.within(M.emptyRows(cols, rows), M.overlay(parts.map((f) => f.rows)), inside), items }, area.w, area.h, -area.x, -area.y);
        const { name } = M.raise(parts[0], order - base);
        return { name, level: order - base, rows: got.rows, items: got.items.map((x) => M.slimItem(x, ['id', 'f', 'l', 'z', 'by', 'hidden'])) };
      }).filter((f) => f && (!f.level || f.items.length || filled(f.rows))).sort((a, b) => Boolean(a.level) - Boolean(b.level)); // o de entrada vem primeiro
      if (!floors.some((f) => f.items.length || filled(f.rows))) throw fail('Essa parte do mapa está vazia.');
      const data = { dark: scene.dark, back: scene.back || '', floors };
      const look = K.sceneFrom(v.name, Object.assign({}, data, { floors: floors.map((f) => Object.assign({}, f, { items: f.items.map((o) => M.fullItem(o, {})) })) }));
      await bank.saveAsset({ kind: 'build', name: v.name, folder: v.folder, thumb: K.sceneThumb(look), data });
      if (places) places.again();
      ctx.toast(v.name + ' está no fim da lista de lugares e em Salvos, na página Novo mapa.');
      release();
    }
    function saveToLibrary() {
      const items = chosen();
      const single = items.length === 1 && (items[0].k === 'token' || items[0].k === 'obj') ? items[0] : null;
      return ask('Guardar na biblioteca', [{ key: 'name', label: 'Nome', value: single ? nameOf(single) : 'Conjunto', required: true }, { key: 'folder', label: 'Pasta', value: '' }], 'Guardar').then(async (v) => {
        if (!v) return;
        const data = single ? Object.assign(M.structureFrom([single]).items[0], { name: v.name }) : M.structureFrom(items);
        if (single) { delete data.x; delete data.y; delete data.z; delete data.by; }
        await bank.saveAsset({ kind: single ? single.k : 'set', name: v.name, folder: v.folder, data });
        Object.values(shelves).forEach((x) => x.again());
        ctx.toast(v.name + ' está na sua biblioteca.');
      });
    }
    const filled = (rows) => rows.join('').split(EMPTY).join('').length; // casas com chão ou parede
    // Uma cena com outra moldura, que é a mesma em todos os andares. dx e dy: quanto o desenho anda; os contornos vão junto
    function framedAs(sc, { cols, rows, dx, dy }, spread) {
      const groups = sc.groups.map((g) => Object.assign({}, g, { area: M.shiftArea(g.area, dx, dy, cols, rows) })).filter((g) => g.area); // estrutura que ficou toda de fora sai
      const made = sc.floors.filter((f) => !f.g || groups.some((g) => g.id === f.g)).map((f) => {
        const now = M.reframe({ rows: f.rows, items: sc.items.filter((it) => it.f === f.id) }, cols, rows, dx, dy, spread && !f.g);
        const [x, y, w, hh] = M.bgBox(sc, f);
        return { f: Object.assign({}, f, { rows: now.rows, ox: (f.ox || 0) - dx, oy: (f.oy || 0) - dy }, f.bg && { bgAt: [x + dx, y + dy, w, hh] }), items: now.items };
      });
      const floors = made.map((x) => x.f);
      return { floors, groups, items: made.flatMap((x) => x.items), shown: (floors.find((f) => f.id === sc.shown) || M.ground({ floors })).id };
    }
    // A moldura justa: o que há em qualquer andar conta, e os contornos e as imagens de fundo também. null: não há nada
    function tightOn(sc) {
      const boxes = sc.floors.map((f) => M.contentBox(f.rows, sc.items.filter((it) => it.f === f.id)))
        .concat(sc.groups.map((g) => M.areaOf(g.area).box), sc.floors.filter((f) => f.bg).map((f) => { const [x, y, w, hh] = M.bgBox(sc, f); return { x, y, w, h: hh }; })).filter(Boolean);
      if (!boxes.length) return null;
      const { cols, rows } = M.sizeOf(sc.floors[0]);
      const [x0, y0] = [Math.max(0, Math.min(...boxes.map((b) => b.x))), Math.max(0, Math.min(...boxes.map((b) => b.y)))];
      const [x1, y1] = [Math.min(cols, Math.max(...boxes.map((b) => b.x + b.w))), Math.min(rows, Math.max(...boxes.map((b) => b.y + b.h)))];
      return { cols: Math.max(1, x1 - x0), rows: Math.max(1, y1 - y0), dx: -x0, dy: -y0 };
    }
    async function reframe(to, spread) {
      const old = M.sizeOf(floor());
      const cuts = to.dx < 0 || to.dy < 0 || to.dx + old.cols > to.cols || to.dy + old.rows > to.rows;
      const pieces = cuts ? scene.items.length - framedAs(scene, to).items.length : 0;
      const cells = cuts ? scene.floors.reduce((n, f) => n + filled(f.rows) - filled(M.reframe({ rows: f.rows, items: [] }, to.cols, to.rows, to.dx, to.dy).rows), 0) : 0;
      const lost = [cells > 0 && ctx.plural(cells, 'casa pintada', 'casas pintadas'), pieces > 0 && ctx.plural(pieces, 'peça', 'peças')].filter(Boolean).join(' e ');
      if (pieces && !await ctx.askConfirm({ title: 'Cortar o mapa?', text: 'Fica de fora: ' + lost + '. Dá para desfazer com Ctrl+Z.', ok: 'Cortar' })) { renderPanel(true); draw(); return; }
      save(framedAs(scene, to, spread)); // enquanto a pergunta esperava, a mesa pode ter mudado
      if (lost && !pieces) ctx.toast('Saiu do mapa: ' + lost + '. Desfazer traz de volta.');
    }
    // Põe casas em cada lado { l, t, r, b }, ou tira, se o número for negativo
    function resizeBy(grow) {
      if (!Object.values(grow).some(Boolean)) { draw(); return null; }
      const { cols, rows } = M.sizeOf(floor());
      const [w, hh] = [clamp(cols + grow.l + grow.r, M.MIN_SIDE, M.MAX_SIDE), clamp(rows + grow.t + grow.b, M.MIN_SIDE, M.MAX_SIDE)];
      if (w === cols && hh === rows) throw fail('Cada lado do mapa vai de ' + M.MIN_SIDE + ' a ' + M.MAX_SIDE + ' casas.');
      return reframe({ cols: w, rows: hh, dx: grow.l ? w - cols : 0, dy: grow.t ? hh - rows : 0 }, opt.spread);
    }
    const sideStep = (edge) => grownBy(edge, (edge.fx * 2 - 1) * opt.step, (edge.fy * 2 - 1) * opt.step); // um toque na alça
    const resizeTo = (cols, rows) => reframe(Object.assign({ cols, rows }, K.shiftFor(M.sizeOf(floor()), { cols, rows }, opt.at)), opt.spread);
    function cropMap() {
      const to = tightOn(scene);
      if (!to) throw fail('O mapa está vazio.');
      [to.cols, to.rows] = [Math.max(to.cols, M.MIN_SIDE), Math.max(to.rows, M.MIN_SIDE)];
      const { cols, rows } = M.sizeOf(floor());
      if (to.cols === cols && to.rows === rows) throw fail('Não há borda vazia para cortar.');
      return reframe(to).then(fit);
    }
    function turnMap(turn, flip) { save(M.turnScene(scene, turn, flip)); fit(); }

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
        { key: 'mode', label: 'Como trazer', value: 'place', options: [['place', 'Pôr num lugar deste mapa'], ['add', 'Somar como andares do mapa inteiro'], ['swap', 'Trocar tudo pelo mapa escolhido']] }
      ], 'Trazer');
      if (!v) return;
      const from = await K.fetchScene(v.id);
      if (v.mode === 'place') {
        const tight = tightOn(from);
        if (!tight) throw fail(from.name + ' está vazio.');
        carry({ build: { name: from.name }, scene: Object.assign(from, framedAs(from, tight)), name: from.name });
        return;
      }
      const [ids, piles] = [new Map(from.floors.map((f) => [f.id, B.newId()])), new Map(from.groups.map((g) => [g.id, B.newId()]))];
      const next = {
        floors: from.floors.map((f) => Object.assign({}, f, { id: ids.get(f.id) }, f.g && { g: piles.get(f.g) })),
        groups: from.groups.map((g) => Object.assign({}, g, { id: piles.get(g.id) })),
        items: from.items.map((it) => Object.assign({}, it, { id: B.newId(), f: ids.get(it.f), by: s.me }))
      };
      const first = ids.get(K.mainFloor(from).id);
      if (v.mode === 'swap') save(Object.assign(next, { layers: from.layers, dark: from.dark, back: from.back || '', grid: from.grid, shown: first }));
      else save(onTop(next, from));
      goFloor(first);
      fit();
    }
    // Os andares de outro mapa em cima dos deste. O mapa cresce se o outro for maior
    function onTop(add, from) {
      const whole = (list) => list.filter((f) => !f.g).map((f) => f.order);
      const up2 = Math.max(...whole(scene.floors)) + 1 - Math.min(...whole(add.floors));
      const { ox, oy } = floor();
      const groups = add.groups.map((g) => Object.assign({}, g, { base: (g.base || 0) + up2 }));
      const floors = add.floors.filter((f) => !f.g || f.order + up2 > groups.find((g) => g.id === f.g).base).map((f) => Object.assign(M.raise(f, f.order + up2), { ox: ox || 0, oy: oy || 0 })); // em cima do Térreo não há subsolo
      if (scene.floors.length + floors.length > M.MAX_FLOORS) throw fail('Um mapa vai até ' + M.MAX_FLOORS + ' andares, somando os das estruturas.');
      if (floors.length < add.floors.length) ctx.toast('O subsolo ficou de fora: ele só cabe embaixo do Térreo.');
      const got = M.tidy({ floors: scene.floors.concat(floors), groups: scene.groups.concat(groups), items: scene.items.concat(add.items.filter((it) => floors.some((f) => f.id === it.f))) }).scene;
      return { floors: got.floors, groups: got.groups, items: got.items, layers: scene.layers.concat(from.layers.filter((l) => !layer(l.id))) };
    }
    async function download() {
      const { cols, rows } = M.sizeOf(floor());
      const cv = M.snapshot(scene, floorId, clamp(Math.floor(4096 / Math.max(cols, rows) / ART.SIDE), 1, 4) * ART.SIDE, getImage);
      K.saveFile(await new Promise((resolve) => cv.toBlob(resolve, 'image/png')), scene.name + ' - ' + levelName() + '.png');
    }

    /* ---------- 13. LIGAÇÕES ---------- */
    let dragged = null; // resultado da Busca arrastado para o mapa
    let wheel = 0; // quanto a roda já andou desde o último degrau de zoom
    on(canvas, 'pointerdown', run(down)); // andar travado ou escondido vira aviso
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
      const line = ev.target.closest && ev.target.closest('.mp-chips--line, .mp-opts, .mp-mains');
      if (!line || !ev.deltaY || line.scrollWidth <= line.clientWidth) return;
      ev.preventDefault();
      line.scrollLeft += ev.deltaY;
    }, { passive: false });
    const carriesFiles = (ev) => Array.from(ev.dataTransfer.types).includes('Files');
    on(box, 'dragover', (ev) => { if (!carriesFiles(ev) && !(dragged && ev.target === canvas)) return; ev.preventDefault(); ev.dataTransfer.dropEffect = 'copy'; });
    on(box, 'drop', (ev) => {
      if (!carriesFiles(ev) && !dragged) return; // texto solto num campo segue o caminho normal
      ev.preventDefault();
      const x = dragged;
      dragged = null;
      const p = screenPoint(ev);
      const at = ev.target === canvas ? toCell(p.x, p.y) : null;
      if (carriesFiles(ev)) run(() => bring(main === 'lib' ? 'obj' : 'token', Array.from(ev.dataTransfer.files), at))();
      else if (x && at) run(() => { take(x, true); drop(at); })();
    });
    on(document, 'keydown', keydown);
    on(document, 'keyup', (ev) => { if (ev.key === ' ') { space = false; stage.classList.remove('is-pan'); } });
    on(document, 'pointerdown', (ev) => { if (menu && !menu.node.contains(ev.target)) closeMenu(); }, { capture: true });
    on(wide, 'change', () => showDrawer(false));

    root.replaceChildren(box);
    ctx.fullScreen(true);
    settle();
    refresh();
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
        if (main === 'dice') renderPanel();
      },
      destroy() { off.abort(); watchSize.disconnect(); s.close(); }
    };
  }

  K.createEditor = createEditor;
})();
