/* =====================================================================
   VORTEX | mapas-editor.js
   Editor de mapas, o mesmo para um mapa do perfil e para uma mesa ao vivo.
   Só é baixado quando alguém abre a aba Mapas. Quem abre e quem grava é o mapas.js;
   as contas e o desenho são do mapas-motor.js.

   No PC: os ícones principais à esquerda, o mapa no meio e o painel à direita. O painel mostra
   tudo o que o ícone escolhido faz, e só isso. No celular os ícones ficam embaixo e o painel é
   uma gaveta; com ela fechada, uma barra em cima do mapa resume o que está na mão. Nos dois, um
   clique ou um toque num token ou num objeto mostra um menu em cima dele (mapas-flutuantes.js).
   Índice: 1 Ícones e ferramentas · 2 Estado · 3 Vista e desenho · 4 Portas · 5 Carimbo
           6 Mouse e toque · 7 Teclado · 8 Tela · 9 Barra do celular e menu · 10 Peças, lugares e busca rápida
           11 Painéis · 12 Ações do mapa · 13 Ligações
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const B = window.VORTEX_MAPAS_BANCO;
  const A = window.VORTEX_MAPAS_ALTURA;
  const ART = window.VORTEX_MAPAS_ARTE;
  const R = window.VORTEX_MAPAS_PRONTOS;
  const K = window.VORTEX_MAPAS.kit;
  const { ctx, h, root, getImage, same, fail, report, run, icon, button, primary, ghost, danger, iconButton, field, textInput, numberInput, slider, colorInput, select, check, row, refill, segmented, group, swatches, tiles, ask, itemForm } = K;
  const F = K.search;
  const FIT = ART.fitting; // o encaixe automático na hora de pôr uma peça
  const { artOf, letterOf, lettersIn, traced } = ART.own; // os pisos e as paredes do Editor de sprites
  const { clamp, EMPTY, turns } = M;
  const round = (v, step) => Math.round(v / step) * step;
  const PIXEL = 1 / ART.SIDE; // um pixel do desenho, em casas: o passo do movimento livre
  let clipboard = []; // itens copiados: valem de um mapa para outro

  /* ---------- 1. ÍCONES E FERRAMENTAS ----------
     Cada ícone da barra tem um painel (PANEL, seção 11); ícone com abas (tabs) tem um painel para cada aba.
     As ferramentas moram dentro de um painel, e pegar uma delas abre o painel dela. Painel sem ferramenta própria
     deixa a mão livre para selecionar.
     loose: abrir o ícone não pega a ferramenta · needs: só serve com uma estrutura escolhida na lista de andares · camp: só no mapa de uma campanha ·
     play: só para quem joga · live: só numa mesa ao vivo · once: age na hora, e a ferramenta que estava na mão continua · set: o grupo do ícone na barra; o último, o dos
     extras de quem mestra, fica no fim dela */
  const EXTRAS = 4;
  const MAINS = [
    { id: 'fight', look: 'fight', name: 'Combate', title: 'Combate', key: 'J', set: 0, camp: true },
    { id: 'move', look: 'select', name: 'Mover', title: 'Selecionar e mover', set: 0 },
    { id: 'own', look: 'bag', name: 'Inventário', title: 'Inventário', key: 'I', set: 0, play: true },
    { id: 'make', look: 'make', name: 'Construir', title: 'Chão, paredes e portas', set: 1, gm: true, tabs: [
      { id: 'ground', look: 'paint', name: 'Chão', title: 'Chão' },
      { id: 'walls', look: 'wall', name: 'Paredes', title: 'Paredes' },
      { id: 'doors', look: 'door', name: 'Portas', title: 'Portas, janelas e escadas' }
    ] },
    { id: 'pieces', look: 'pieces', name: 'Peças', title: 'Objetos e tokens', set: 2, tabs: [
      { id: 'lib', look: 'box', name: 'Objetos', title: 'Objetos' },
      { id: 'people', look: 'people', name: 'Tokens', title: 'Tokens' },
      { id: 'goods', look: 'bag', name: 'Itens', title: 'Itens da Oficina', gm: true }
    ] },
    { id: 'sight', look: 'eye', name: 'Visibilidade', title: 'Névoa, luz e o que está oculto', set: 2, gm: true, tabs: [
      { id: 'fog', look: 'fog', name: 'Névoa', title: 'Névoa', key: 'Z' },
      { id: 'light', look: 'light', name: 'Luz', title: 'Luz' },
      { id: 'veiled', look: 'eyeoff', name: 'Ocultos', title: 'O que os jogadores não veem' }
    ] },
    { id: 'draw', look: 'pen', name: 'Desenho', title: 'Desenho', set: 2 },
    { id: 'floors', look: 'floors', name: 'Andares', title: 'Andares', key: 'A', set: 3, gm: true },
    { id: 'height', look: 'height', name: 'Altura', title: 'Relevo e tetos', set: 3, gm: true, tabs: [
      { id: 'rise', look: 'height', name: 'Relevo', title: 'Relevo' },
      { id: 'roofs', look: 'roof', name: 'Teto', title: 'Tetos' }
    ] },
    { id: 'size', look: 'size', name: 'Blocos', title: 'Blocos e tamanho', set: 3, gm: true },
    { id: 'layers', look: 'layers', name: 'Camadas', title: 'Camadas', set: 3, gm: true },
    { id: 'map', look: 'map', name: 'Mapa', title: 'Ajustes do mapa', set: 3, gm: true },
    { id: 'dice', look: 'dice', name: 'Dados', title: 'Dados', set: 3, table: true },
    { id: 'build', look: 'build', name: 'Prontos', title: 'Lugares prontos', key: 'K', set: EXTRAS, gm: true },
    { id: 'stock', look: 'bag', name: 'Inventários', title: 'Inventários', set: EXTRAS, gm: true, tabs: [
      { id: 'where', look: 'point', name: 'Onde está', title: 'Onde está cada item' },
      { id: 'moves', look: 'clock', name: 'Histórico', title: 'O que mudou de mãos', live: true }
    ] }
  ];
  const TOOLS = [
    { id: 'select', key: 'V', in: 'move', short: 'Selecionar', name: 'Selecionar e mover' },
    { id: 'pan', key: 'H', in: 'move', short: 'Mover vista', name: 'Mover a vista' },
    { id: 'measure', key: 'M', in: 'move', short: 'Medir', name: 'Medir distância' },
    { id: 'pick', key: 'I', in: 'move', short: 'Copiar', name: 'Conta-gotas: copiar do mapa', gm: true },
    { id: 'point', key: 'S', in: 'move', short: 'Apontar', name: 'Apontar um lugar para todos', live: true },
    { id: 'gather', key: 'U', in: 'move', short: 'Reunir a vista', name: 'Reunir a vista: leva a tela de todos para cá', gm: true, live: true, once: true },
    { id: 'paint', key: 'B', in: 'ground', short: 'Pincel', name: 'Pintar o chão', gm: true },
    { id: 'room', key: 'R', in: 'ground', short: 'Retângulo', name: 'Pintar um retângulo de chão', gm: true, look: 'room' },
    { id: 'fill', key: 'G', in: 'ground', short: 'Balde', name: 'Balde: preencher uma área', gm: true },
    { id: 'wall', key: 'W', in: 'walls', short: 'Casa a casa', name: 'Parede casa a casa', gm: true },
    { id: 'outline', key: 'O', in: 'walls', short: 'Retângulo', name: 'Quatro paredes de uma vez', gm: true, look: 'rect' },
    { id: 'trace', key: 'F', in: 'walls', short: 'Linha fina', name: 'Parede em linha fina', gm: true, look: 'line' },
    { id: 'door', key: 'D', in: 'doors', name: 'Porta, janela ou escada', gm: true },
    { id: 'light', key: 'L', in: 'light', name: 'Pôr luz', gm: true, loose: true },
    { id: 'veil', key: '', in: 'veiled', name: 'Ocultar dos jogadores', gm: true, look: 'eyeoff' },
    { id: 'pen', key: 'P', in: 'draw', short: 'Traço', name: 'Desenhar traço, estrada ou rio' },
    { id: 'rect', key: 'Q', in: 'draw', short: 'Retângulo', name: 'Desenhar retângulo' },
    { id: 'circle', key: 'C', in: 'draw', short: 'Círculo', name: 'Desenhar círculo' },
    { id: 'flash', key: 'Y', in: 'draw', short: 'Traço rápido', name: 'Traço rápido: todos veem, e some em 5 segundos', live: true },
    { id: 'mist', key: '', in: 'fog', name: 'Pincel da névoa', gm: true, look: 'fog', loose: true },
    { id: 'zone', key: '', in: 'fog', name: 'Nova área', gm: true, look: 'zone', loose: true },
    { id: 'rule', key: '', in: 'fog', name: 'Regras das paredes', gm: true, look: 'wall', loose: true },
    { id: 'rise', key: '', in: 'rise', name: 'Marcar a altura das casas', gm: true, look: 'height' },
    { id: 'roof', key: '', in: 'roofs', name: 'Pôr teto', gm: true, look: 'roof' },
    { id: 'struct', key: 'N', in: 'floors', name: 'Contornar uma estrutura', gm: true, look: 'outline', loose: true },
    { id: 'grow', key: '', in: 'floors', name: 'Somar ao contorno', gm: true, look: 'plus', loose: true, needs: true },
    { id: 'shrink', key: '', in: 'floors', name: 'Tirar do contorno', gm: true, look: 'minus', loose: true, needs: true },
    { id: 'haul', key: '', in: 'floors', name: 'Mover a estrutura', gm: true, look: 'pan', loose: true, needs: true },
    { id: 'size', key: 'T', in: 'size', name: 'Mudar o tamanho de um bloco', gm: true },
    { id: 'block', key: '', in: 'size', name: 'Novo bloco', gm: true, look: 'plus', loose: true },
    { id: 'shift', key: '', in: 'size', name: 'Mover um bloco', gm: true, look: 'pan', loose: true }
  ];
  const LIGHTS = { Quente: R.COLORS.quente, Fria: R.COLORS.fria, Fogo: R.COLORS.fogo, Vermelha: R.COLORS.vermelha, Rosa: R.COLORS.rosa, Roxa: R.COLORS.roxa, Ciano: R.COLORS.ciano, Verde: R.COLORS.verde };
  const SHAPES = { Ciano: '#63d6e8', Verde: '#5fd38a', Amarelo: '#f0b85a', Vermelho: '#ff5c4e', Roxo: '#b57bff', Branco: '#ffffff', Preto: '#17131c' }; // cores dos retângulos e círculos
  const LIVE = ['move', 'light', 'fog', 'veiled', 'floors', 'rise', 'roofs', 'size', 'layers', 'map', 'dice']; // painéis que mostram algo do mapa: mudam junto com ele
  const PENS = [
    { name: 'Traço', color: '#f0b85a', width: 0.1 }, { name: 'Trilha', color: '#9a7b4f', width: 0.35 }, { name: 'Estrada', color: '#a58a63', width: 1 },
    { name: 'Rio', color: '#3b7fc4', width: 1.2 }, { name: 'Lava', color: '#d9482b', width: 1 }, { name: 'Muro', color: '#17131c', width: 0.3 }
  ];
  const STEPS = [0.03125, 0.0625, 0.09375, 0.125, 0.1875, 0.25, 0.375, 0.5, 0.75, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 14, 18]; // degraus do zoom: pixels da tela para cada pixel do desenho
  const OPTIONS = 60; // altura da barra em cima do mapa, no celular
  const NAME = 22; // e a do nome escrito embaixo de um token
  const FOUND_FOR = 1800; // ms do anel em volta da peça achada pela busca
  const FACT_FOR = 6000; // ms da plaquinha que diz o que o lugar tocado faz no jogo
  const HOLD = 500; // ms do dedo parado numa peça até abrir as ações rápidas
  const TWICE = 400; // ms entre dois toques para eles valerem como um par
  const EDGE = 28; // a esta distância da borda da tela, em pixels, um arrasto leva a vista junto
  const RUSH = 480; // e, encostado nela, a vista anda tantos pixels por segundo
  const PAUSE = 180; // mas só depois de ficar ali por tantos ms: quem solta perto da borda não quer que ela ande
  const DRAGS = ['paint', 'room', 'crop', 'trace', 'pen', 'rect', 'circle', 'measure', 'box', 'move', 'stamp', 'pile', 'block', 'zone', 'veil'];
  const FINGER = 18; // o dedo pega um token a esta distância do meio dele, em pixels, por menor que ele apareça
  const GRIP = 14; // e o mouse, a borda de um bloco a esta distância da alça dela
  const STICK = 9; // no movimento livre, uma parede traçada gruda na ponta de outra a esta distância, em pixels
  const ITEM_NAME = { token: 'Token', obj: 'Objeto', door: 'Porta', wall: 'Parede traçada', light: 'Luz', area: 'Área', entry: 'Ponto de entrada', line: 'Traço', rect: 'Retângulo', circle: 'Círculo' };
  const nameOf = (it) => it.name || ITEM_NAME[it.k];
  let sharing = true; // o grupo vê as medidas que a pessoa faz
  const matName = (ch) => (ch === EMPTY ? 'Apagar' : (ART.FLOORS[ch] || ART.WALLS[ch]).name);
  const matThumb = (ch) => (ch === EMPTY ? h('span', 'mp-thumb', icon('trash')) : K.materialThumb(ch, 40));
  const matTile = (ch) => ({ id: ch, name: matName(ch), thumb: () => matThumb(ch) });
  const matTiles = (all) => [EMPTY].concat(Object.keys(all)).map(matTile);
  const matOf = (it) => (it.art ? letterOf(it.art) : it.mat); // o material de uma parede traçada

  /* s: { kind: 'map' | 'table', id, gm, scene, me, persist(ops, cena), close(), flush?, roll?, refuse? }
     Na aba Mapa de uma campanha, mais: { camp: quem está nela (createCast, em mapas-campanha.js), battle(caixa): põe ali o painel Combate, mapsButton?, mount: onde o mapa aparece }.
     A cena vem no espaço de trabalho (M.SPACE casas de lado, com os blocos em scene.blocks): em volta do mapa não há borda.
     refuse(ops) devolve um aviso quando não dá para guardar a mudança. Toda mudança é uma lista de operações { t: 'item' | 'floor' | 'set', id, before, after }:
     a mesma lista grava, desfaz e refaz. before ou after null = não existe. */
  function createEditor(s) {
    const { bank } = K;
    let scene = s.scene;
    let floorId = K.mainFloor(scene).id; // o andar escolhido: a altura dele é a de quem olha
    let selected = new Set();
    let tool = 'select';
    let view = { x: 0, y: 0, s: 32 }; // canto do mapa e tamanho da casa, em pixels da página
    let layerId = ''; // a camada marcada, que recebe as peças novas. Sem nenhuma, cada peça entra na do tipo dela
    let onlyLayer = false; // um clique só pega no que está na camada marcada
    let main = 'move'; // painel aberto: o de um ícone da barra ou o de uma aba dele
    const lastTool = {}; // a última ferramenta usada em cada painel
    const lastTab = {}; // a última aba usada em cada ícone que tem abas
    let undo = [];
    let redo = [];
    let gesture = null;
    let hover = null;
    let space = false;
    let queued = false;
    let instant = 0; // relógio das animações, em quartos de segundo: anda enquanto há algo se mexendo à vista
    let waiting = 0;
    let rolls = null;
    let stamp = null; // o que o ponteiro carrega: { items, w, h } ou { build }
    let lastTap = { id: '', at: 0 };
    let knock = { id: '', at: 0 }; // o último toque numa peça com trava
    let found = null; // peça que a busca acabou de achar no mapa: { it, until }. Fica com um anel em volta por um instante
    let tapped = false; // o toque que está terminando usou uma peça
    const lift = new Map(); // itens mostrados fora do lugar enquanto são arrastados ou ajustados
    let hot = ''; // a alça que está embaixo do mouse
    let alt = false; // Alt apertado: neste arrasto, o contrário do que está valendo entre encaixar nas casas e andar livre
    const pointers = new Map();
    // as escolhas de cada painel. at: a parte do desenho que fica parada ao mudar a medida · step: casas por clique · spread: o espaço novo continua o chão da borda
    // newSize e newGround: a medida e o chão de um bloco novo
    // birth: como nasce um andar · trace: o que um clique contorna · solo: só o andar escolhido aparece · fit: as peças novas se encaixam sozinhas
    const opt = {
      mat: 'a', around: '', brush: 1, recent: ['n', 'i', 'o'], wall: 'A', shown: true, door: 'porta', doorTurn: 0, doorWide: 0, doorState: '',
      pen: Object.assign({}, PENS[0]), shape: '#63d6e8', light: R.COLORS.quente, radius: 5, at: 0, step: 5, spread: true, newSize: { cols: 20, rows: 15 }, newGround: '', birth: 'shell', trace: 'building', solo: false, fit: true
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
    const ofLevel = () => (M.heights(scene).length > 1 ? 'deste andar' : 'do mapa');
    const floorTitle = (f) => [f.name, (M.groupOf(scene, f) || {}).name].filter(Boolean).join(' · ');
    const byToken = () => fog.on() && fog.seers().length > 0; // com névoa, cada um está no andar do próprio token
    const layer = (id) => scene.layers.find((l) => l.id === id);
    const open = (l, own) => Boolean(l) && (s.gm || (!l.locked && (!l.hidden || own))); // own: o token da própria pessoa, que ela vê mesmo escondido
    const canEdit = (it) => s.gm || K.playable(it, s.me);
    const onShutFloor = (it) => it.k !== 'token' && Boolean((floorBy(it.f) || {}).locked); // a trava do andar prende as peças, e não os tokens
    const reachable = (it) => canEdit(it) && !onShutFloor(it) && (s.gm || (!it.pin && (!it.hidden || links.mine(it)) && (!layer(it.l) || open(layer(it.l), links.mine(it)))));
    /* A trava é para não mexer sem querer: um clique, um arrasto e a seleção em quadro passam por cima da peça, e só dois cliques pegam ela, até a
       pessoa clicar fora. Fica assim a peça com trava própria (it.pin), a de uma camada travada e a que está fora do que um clique pega: 'all', tudo;
       'tokens', só eles; 'layer', só a camada marcada. Só quem mestra tem essa chave: para quem joga, o que tem trava não se mexe */
    const tokensOnly = K.holds[s.kind === 'table' ? 'table' : 'map'];
    const grabs = () => (onlyLayer && layer(layerId) ? 'layer' : tokensOnly.on() ? 'tokens' : 'all');
    const held = (it, what = grabs()) => s.gm && Boolean(it.pin || (layer(it.l) || {}).locked || (what === 'layer' && it.l !== layerId) || (what === 'tokens' && it.k !== 'token'));
    const asleep = (it, what) => !selected.has(it.id) && held(it, what);
    const eyes = () => (s.gm ? vis.who() : 'me'); // por quem se olha: '' é quem mestra, que vê tudo
    /* Movimento livre: enquanto está ligado, tudo o que a pessoa move, põe ou desenha para em qualquer lugar. Cada uma liga o seu, e o mapa pode
       deixar livre para todos. Com ele desligado, só anda assim a peça solta da grade (it.loose) */
    const unlocked = () => !scene.grid.snap || K.freeMove.on();
    const loose = (it) => (unlocked() || Boolean(it && it.loose)) !== alt;
    const toPixel = (x, y) => ({ x: round(x, PIXEL), y: round(y, PIXEL) });
    const onGrid = (x, y, w, hh, it) => M.snap(it && it.k === 'token' ? M.byCells(scene.grid) : Object.assign({}, scene.grid, { snap: true }), x, y, w, hh); // um token fica sempre em casas inteiras
    const toGrid = (x, y, w, hh, it) => (loose(it) ? toPixel(x, y) : onGrid(x, y, w, hh, it));
    const notch = (it) => (it && (it.k === 'token' || it.k === 'area') ? 1 : scene.grid.step || 1); // de quanto em quanto anda o que encaixa, em casas
    const spanOf = (it) => (it.k === 'token' ? [it.size || 1, it.size || 1] : M.spanOf(it));
    const fitted = (it, patch) => K.growTo(it, patch, loose(it) || M.isHex(scene.grid) ? [0, 0] : K.alongGrid(it)); // a mudança de tamanho, com a peça ainda alinhada às casas
    // O que aparece de onde se olha, sem estar todo embaixo de outro andar nem na névoa. Um token precisa estar nítido; com min 1, basta o vulto. Devolve o teste
    function inSight(min) {
      const all = stack();
      const at = new Map(all.map((f, i) => [f.id, i]));
      const who = eyes();
      return (it) => {
        if (!at.has(it.f) || (who && ((s.gm && it.hidden && it.k !== 'token') || !fog.sees(it, who, it.k === 'token' ? min || 2 : 1)))) return false; // de uma peça basta lembrar
        const above = all.slice(at.get(it.f) + 1);
        if (!above.length) return true;
        const b = M.boundsOf(it);
        for (let y = Math.floor(b.y); y < b.y + b.h; y++) for (let x = Math.floor(b.x); x < b.x + b.w; x++) if (!above.some((f) => M.covers(scene, f, x, y))) return true;
        return false;
      };
    }
    // O que um clique pega daqui: as peças desta altura e os tokens que aparecem lá embaixo. deep: as peças de lá também; any: e o que tem trava. Devolve o teste
    function atHand(deep, any) {
      const near = new Set(peers().map((f) => f.id));
      const seenB = inSight();
      const what = grabs();
      return (it) => (deep || it.k === 'token' || near.has(it.f)) && !K.isMark(it) && reachable(it) && (any || !asleep(it, what)) && seenB(it);
    }
    const chosen = () => scene.items.filter((it) => selected.has(it.id));
    const offered = (t) => (s.gm || !t.gm) && (!t.live || s.live);
    const toolsOf = (id) => TOOLS.filter((t) => t.in === id && offered(t));
    const onLevel = (list) => { const ids = new Set(peers().map((f) => f.id)); return list.filter((it) => ids.has(it.f)); }; // só o que está nos andares desta altura
    const lampsOf = () => onLevel(scene.items).filter((it) => canEdit(it) && (it.k === 'light' || (M.defOf(it) || {}).light)); // luzes e luminárias
    const layerFor = (it) => {
      const to = [layerId, M.homeLayer(it), it.k === 'token' ? 'tokens' : 'cena'].map(layer).concat(scene.layers).find((l) => open(l));
      if (!to) throw fail('Todas as camadas estão travadas. Quem mestra pode destravar uma.');
      return to.id;
    };

    function apply(ops, key) {
      const patch = new Map(); // id: item novo, ou null para tirar
      ops.forEach((op) => {
        if (op.t === 'set') Object.assign(scene, op[key]);
        else if (op.t === 'floor') scene.floors = scene.floors.filter((f) => f.id !== op.id).concat(op[key] || []);
        else if (op.t === 'item') patch.set(op.id, op[key]);
      });
      if (patch.size) {
        scene.items = scene.items.map((it) => { if (!patch.has(it.id)) return it; const now = patch.get(it.id); patch.delete(it.id); return now; }).filter(Boolean).concat(Array.from(patch.values()).filter(Boolean));
      }
      scene.floors.sort((a, b) => a.order - b.order);
      settle();
    }
    // Depois de qualquer mudança, daqui ou de outra pessoa
    let height = floor().order; // a altura em que se estava na última vez
    let missing = ''; // o andar em que a pessoa estava e que saiu, ou que ainda está chegando
    function settle() {
      scene.items = K.ride(scene.items); // as áreas presas a um token vão com ele
      if (!s.gm) floorId = fog.homeOf('me', floorId) || K.mainFloor(scene).id; // quem joga vê do andar do próprio token ou, sem névoa, do que o mestre mostra
      else if (missing && floorBy(missing)) { floorId = missing; missing = ''; }
      if (!floorBy(floorId)) {
        missing = floorId;
        floorId = scene.floors.slice().sort((a, b) => Math.abs(a.order - height) - Math.abs(b.order - height) || Boolean(a.g) - Boolean(b.g))[0].id;
      }
      height = floor().order;
      const had = selected.size;
      if (had) { const here = atHand(); selected = new Set(chosen().filter(here).map((it) => it.id)); }
      links.follow(scene.items);
      Promise.resolve().then(() => { if (!off.signal.aborted) { areas.look(); stairs.look(); senses.look(); assist.look(); } }); // depois que esta mudança terminar: uma área pode mudar o mapa também
      explore();
      if (s.camp) s.camp.moved();
      assist.drawPanel();
      restock();
      renderHead();
      if (LIVE.includes(main)) renderPanel();
      if (had !== selected.size) renderOptions(); else refloat();
      draw();
    }
    /* O que este aparelho enxerga e ninguém gravou ainda, como atrás de uma porta que alguém abriu. Numa mesa, quem abriu grava logo e cada
       um dos outros espera um tanto, para não gravarem todos a mesma coisa; num mapa do perfil a memória só serve à prévia */
    let late = 0;
    let used = -Infinity; // quando esta pessoa usou uma porta ou um interruptor
    function explore() {
      if (!s.live) { if (main === 'fog' || vis.who()) fog.record(); return; }
      const first = performance.now() - used < 3000;
      if (!fog.remembers() || (late && !first)) return;
      clearTimeout(late);
      late = setTimeout(() => { late = 0; if (!off.signal.aborted && !fog.record(null, true)) explore(); }, first ? 0 : 2500 + Math.random() * 2500);
    }
    // Aviso quando a mudança passa do limite. Um mapa que já veio maior continua editável: só não cresce mais
    function overLimit(ops) {
      const group = (it) => (it.k === 'token' ? 'token' : (it.k === 'light' ? 'light/' : it.k !== 'area' ? 'piece/' : K.isMark(it) ? 'mark/' : 'area/') + it.f);
      const grow = new Map(); // quantos entram, menos quantos saem
      const count = (it, n) => { if (it) grow.set(group(it), (grow.get(group(it)) || 0) + n); };
      ops.forEach((op) => { if (op.t === 'item') { count(op.before, -1); count(op.after, 1); } });
      const full = Array.from(grow).find(([key, n]) => n > 0 && n + scene.items.filter((it) => group(it) === key).length > M.LIMITS[key.split('/')[0]]);
      return full ? { token: 'Um mapa vai até ' + M.LIMITS.token + ' tokens.', light: 'Um andar vai até ' + M.LIMITS.light + ' luzes.', area: 'Um andar vai até ' + M.LIMITS.area + ' áreas.', piece: 'Um andar vai até ' + M.LIMITS.piece + ' peças.' }[full[0].split('/')[0]] : '';
    }
    const spotOf = (it) => (it.k === 'area' ? M.heartOf(it) : [it.x, it.y]).map(Math.floor); // a casa que diz onde uma peça está
    const onlyIn = (f) => f.name + ' só existe dentro do contorno de ' + M.groupOf(scene, f).name + '.';
    // Aviso quando um item iria para uma casa em que o andar dele não existe. Se o contorno muda junto, quem mexeu nele já conferiu
    function strayed(ops) {
      const lost = !ops.some((op) => op.t === 'set') && ops.find(({ t, before: a, after: b }) => {
        const f = t === 'item' && b && !(a && a.x === b.x && a.y === b.y && a.f === b.f) && floorBy(b.f);
        return f && !K.isMark(b) && !M.inScope(scene, f, ...spotOf(b));
      });
      return lost ? onlyIn(floorBy(lost.after.f)) : '';
    }
    // Um andar é grande demais para comparar como texto: as linhas vão uma a uma, e quase todas são as mesmas
    const bare = (f) => Object.assign({}, f, { rows: 0 });
    const equal = ({ t, before: a, after: b }) => (t === 'floor' && a && b ? M.sameRows(a.rows, b.rows) && same(bare(a), bare(b)) : t !== 'fog' && same(a, b));
    function commit(ops, aside) { // aside: uma área anotou algo sozinha, e Ctrl+Z não para nisso
      const done = assist.count(ops);
      const real = K.tie(s.camp ? done.map(s.camp.adjust) : done, scene.items).filter((op) => !equal(op));
      const warning = overLimit(real) || strayed(real) || (s.refuse && s.refuse(real)) || '';
      if (warning) ctx.toast(warning);
      if (warning || !real.length) { draw(); return; }
      if (!aside) { undo = undo.slice(-99).concat([real]); redo = []; }
      const walked = real.filter((op) => op.t === 'item' && op.after && op.after.k === 'token').map((op) => op.id);
      areas.moved(walked);
      stairs.moved(walked);
      assist.moved(walked);
      apply(real, 'after');
      send(real);
      fog.moved(real);
      if (s.camp) s.camp.after(real);
    }
    let sent = Promise.resolve(); // termina quando tudo o que mudou até agora está gravado
    function send(ops) { sent = Promise.all([sent, Promise.resolve(s.persist(ops, scene)).catch(report)]); }
    // Numa mesa, o que um inventário guarda muda fora daqui: desfazer não traz de volta o que alguém já pegou. Quem está na arena guarda na ficha de lá
    function keepBag(it) {
      const now = it && s.live && itemNow(it);
      if (!now || it.foe) return it;
      const { bag } = now.foe && s.camp ? s.camp.leaving(now) : now;
      return bag && (it.bag || bag.items.length) ? Object.assign({}, it, { bag }) : it;
    }
    function travel(from, to, key) {
      const ops = from.pop();
      if (!ops) return;
      to.push(ops);
      const list = (key === 'before' ? ops.slice().reverse() : ops).map((op) => {
        const [before, after] = key === 'before' ? [op.after, op.before] : [op.before, op.after];
        return Object.assign({}, op, op.t === 'item' ? { before: keepBag(before), after: keepBag(after) } : { before, after });
      });
      areas.hush();
      stairs.hush();
      senses.hush();
      assist.hush();
      apply(list, 'after');
      send(list);
      fog.moved(list);
      if (s.camp) s.camp.after(list);
    }
    const back = () => travel(undo, redo, 'before');
    const forth = () => travel(redo, undo, 'after');
    const setOp = (patch) => ({ t: 'set', before: Object.fromEntries(Object.keys(patch).map((k) => [k, scene[k]])), after: patch });
    const itemOp = (it, patch) => ({ t: 'item', id: it.id, before: it, after: patch && Object.assign({}, it, patch) });
    const newOp = (it) => ({ t: 'item', id: it.id, before: null, after: it });
    const floorOp = (f, patch) => ({ t: 'floor', id: f.id, before: f, after: patch && Object.assign({}, f, patch) });
    const setScene = (patch) => commit([setOp(patch)]);
    // Grava só a diferença entre o mapa de agora e next, que traz inteiro o que pode ter mudado: floors, items, groups, shown... more: outras operações
    function save(next, more) {
      const diff = (t, was, now) => {
        const old = new Map(was.map((x) => [x.id, x]));
        const ops = now.filter((x) => old.get(x.id) !== x).map((x) => ({ t, id: x.id, before: old.get(x.id) || null, after: x }));
        now.forEach((x) => old.delete(x.id));
        return ops.concat(Array.from(old.values(), (x) => ({ t, id: x.id, before: x, after: null })));
      };
      const patch = Object.fromEntries(Object.entries(next).filter(([k, v]) => k !== 'floors' && k !== 'items' && !same(v, scene[k])));
      commit(diff('floor', scene.floors, next.floors || scene.floors).concat(diff('item', scene.items, next.items || scene.items), setOp(patch), more || []));
    }
    const itemNow = (it) => scene.items.find((x) => x.id === it.id); // versão atual: o painel pode ter sido montado antes de outra mudança
    const change = (items, patch, aside) => { lift.clear(); commit(items.map(itemNow).filter(Boolean).map((it) => itemOp(it, typeof patch === 'function' ? patch(it) : patch)), aside); };
    // Os tokens ligados a fichas, no mapas-fichas.js, e o que se usa no mapa, no mapas-recipientes.js, com os inventários dele, no mapas-inventarios.js
    const byName = () => ['move', 'fog', 'veiled'].includes(main); // o painel aberto mostra nomes de fichas
    const links = K.createLinks({ camp: s.camp, change, changed: () => { fog.touch(); draw(); restock(); if (byName()) renderPanel(); } });
    const bags = K.createBags({
      gm: s.gm, me: s.me, live: s.live, camp: s.camp, links, scene: () => scene, order: (id) => (floorBy(id) || {}).order, change, sent: () => sent, refresh: () => renderPanel(true), roll: publish, ask(d) { if (signals) signals.tell('ask', d); },
      show(id, patch) { scene.items = scene.items.map((it) => (it.id === id ? Object.assign({}, it, patch) : it)); settle(); },
      place: (it, near) => Object.assign({}, it, { l: open(layer('cena')) ? 'cena' : near.l, z: topZ(), by: s.me }), acted() { used = performance.now(); },
      sees, name: () => (s.gm ? 'Mestre' : (s.camp && s.camp.self()) || ctx.profile().name || 'Alguém'),
      commit: (pairs) => commit(pairs.map(([before, after]) => ({ t: 'item', id: (before || after).id, before, after })), Boolean(s.live)),
      tell(char, text) { if (signals) signals.tell('bag', { to: char, text }); }, pop
    });
    // O painel Inventários, no mapas-rastreio.js
    const tracker = K.createTracker({ gm: s.gm, live: s.live, camp: s.camp, links, bags, scene: () => scene, choose: (id) => choose(id, true), floating: (node) => announce(node), floorName: (id) => (scene.floors.length > 1 ? floorTitle(floorBy(id)) : '') });
    const restock = () => { bags.refresh(); tracker.refresh(); };
    // O que cada um vê, no mapas-nevoa.js
    const fog = K.createFog({
      gm: s.gm, me: s.me, live: s.live, links, getImage, scene: () => scene, changed: () => draw(),
      guest: () => !s.gm && (s.camp ? !s.camp.self() : !(ctx.profile().chars || []).length) // quem só assiste
    });
    function sees(it) { return s.gm || !eyes() || fog.sees(it, eyes()); } // esta pessoa vê esta peça agora
    // Uma ficha fica num token só de cada mapa: o que estava com ela é desligado
    function link(it, patch) {
      lift.clear();
      const old = scene.items.filter((q) => q.id !== it.id && q.char === patch.char);
      commit([itemOp(itemNow(it), patch)].concat(old.map((q) => itemOp(q, K.loosened(q, links.who(q))))));
    }
    const topZ = () => scene.items.reduce((z, it) => Math.max(z, it.z || 0), 0) + 1;
    /* O andar em que algo fica, conforme o lugar: token e ponto de entrada, no chão que aparece ali; o resto continua no andar em que
       estava (own) ou entra no escolhido e, onde ele não existe, vai para o que existe. Sem nenhum ali, strayed() recusa a mudança */
    function floorFor(it, own) {
      const at = spotOf(it);
      const loose = it.k === 'token' || it.k === 'entry';
      const f = own || floor();
      const stays = alone() || (!loose && !M.isHidden(scene, f) && M.inScope(scene, f, ...at));
      return (stays ? f : M.landing(scene, ...at, floor().order, loose) || f).id;
    }
    const fresh = (it, z) => Object.assign({}, it, { id: B.newId(), f: floorFor(it), l: it.l && open(layer(it.l)) ? it.l : layerFor(it), z, by: s.me, pin: undefined }, // a cópia de uma peça com trava nasce solta
      it.k === 'area' && { x: Math.round(it.x), y: Math.round(it.y) }, // uma área fica sempre em casas inteiras
      it.char && scene.items.some((q) => q.char === it.char) && K.loosened(it, links.who(it)), // cópia de um token ligado
      it.bag && { bag: s.gm && !it.char ? Object.assign({}, it.bag, { log: undefined }) : undefined }, // só quem mestra copia o que um inventário guarda
      s.camp && s.camp.fresh(it)); // criatura: entra na arena
    function usable(f) {
      if (M.isHidden(scene, f)) throw fail(f.name + ' está oculto. Mostre ele na lista de Andares para mexer nele.');
      if (f.locked) throw fail(f.name + ' está travado. Destrave na lista de Andares para mexer nele.');
      return f;
    }
    // Quem voa segue na altura em que está, por cima de um muro ou de um andar mais baixo. Devolve { f, up }, ou null para quem anda no chão
    function glide(it, to) {
      if (it.k !== 'token' || !it.up || alone()) return null;
      const { feet, flies } = A.feetOf(scene, it);
      const at = flies ? A.perch(scene, feet, Math.floor(to.x), Math.floor(to.y)) : null;
      return at && { f: at.f.id, up: at.up || undefined };
    }
    // Quem mestra leva pelo ar um token para cima de um andar que não aparece daqui
    const aloft = () => (s.gm ? Array.from(lift.values()).filter((it) => it.k === 'token' && it.up && !stack().some((f) => f.id === it.f)) : []);
    // O que muda num token que vai daqui para lá, além do lugar: o andar e, voando, a altura
    const stride = (it, to) => glide(it, to) || { f: floorFor(Object.assign({}, it, to), floorBy(it.f)), up: it.up };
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
      const lost = scene.items.filter((it) => { const cells = it.f === floorId && !it.loose ? M.doorCells(it) : []; return cells.length && !cells.some(([x, y]) => M.isWall(M.cellAt(rows, x, y))); });
      return [floorOp(floor(), { rows })].concat(lost.map((it) => itemOp(it, null)), vis.trimRules(floor(), rows));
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
      if (!loose() && turn && items.length > 1) { cx = round(cx, 0.5); cy = round(cy, 0.5); }
      if (items.some((it) => it.k === 'area')) { cx = round(cx, 0.5); cy = round(cy, 0.5); if (turn && (cx - cy) % 1) cy += 0.5; } // em volta de um ponto que leva casas inteiras a casas inteiras
      const done = M.turnItems(items.map((it) => Object.assign({}, it, K.readyToTurn(it), { x: it.x - cx, y: it.y - cy })), turn, flip);
      commit(items.map((it, i) => { const to = Object.assign({}, done[i], { x: done[i].x + cx, y: done[i].y + cy }); to.f = floorFor(to, floorBy(it.f)); return { t: 'item', id: it.id, before: it, after: to }; }));
    }
    let lastPile = ''; // a estrutura em que a pessoa mexeu por último
    function goFloor(id, quiet) { // quiet: o mapa muda logo em seguida, e o que está escolhido continua
      if (id === floorId || !floorBy(id)) return;
      missing = '';
      floorId = id;
      lastPile = floor().g || lastPile;
      if (quiet) return;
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

    const blocks = K.createBlocks({ // os blocos do espaço de trabalho, no mapas-blocos.js
      opt, kind: s.kind, me: s.me, scene: () => scene, floor, save, tool: () => tool, setTool: (id) => setTool(id, true), planOf: (f, area, spot) => planNow(f, area, spot), levelName: () => (M.heights(scene).length > 1 ? levelName() : ''),
      fit: (area) => fit(area), framed: (area) => framed(area), mid: () => cellAt(center()), label: (...a) => label(...a), redraw: () => draw(), refresh: () => refresh(),
      mats: () => ownMats(false).map(matTile), keep: (area) => keepBuilding(area), goOp: (go) => fog.goOp(go), cutOp: (text) => fog.cutOp(text), toMap: (b) => saveAsMap(b), toTable: (b) => openAsTable(b), markPart: (says, done) => markPart(says, done), release: () => release(), floorsFor(b) { openMain('floors', true); storeys.wrap(b); }
    });
    const pile = K.createStack({ gm: s.gm, scene: () => scene, open, nameOf, change, reorder }); // em cima ou embaixo de quê, no mapas-camadas.js
    const layering = s.gm && K.createLayers({ // e o painel Camadas, no mesmo arquivo
      scene: () => scene, onLevel, floor, nameOf, change, setScene, commit, setOp, itemOp, isOn: (it) => selected.has(it.id), choose: (id) => choose(id), severalLevels: () => M.heights(scene).length > 1,
      grabs, setGrab, marked: () => (layer(layerId) ? layerId : ''), mark, tap: () => taps(1), refresh: () => refresh()
    });
    const signals = s.live && K.createSignals({ // apontar, régua, traço rápido e reunir a vista, no mapas-sinais.js
      live: s.live, me: s.me, gm: s.gm, name: () => (s.camp && s.camp.self()) || ctx.profile().name || (s.gm ? 'Mestre' : 'Alguém'), measure,
      order: () => floor().order, floorName: (order) => (M.heights(scene).find((q) => q.order === order) || { name: 'outro andar' }).name,
      edges, look: lookAt, gather: gathered, heard(kind, d) {
        areas.heard(kind, d);
        stairs.heard(kind, d);
        senses.heard(kind, d);
        if (kind === 'bag' && ctx.sheets.mine(d.to)) ctx.toast(String(d.text).slice(0, 200)); // outra pessoa mexeu no inventário de uma ficha daqui
      }
    });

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
    // Pixels livres em volta do que se enquadra. As alças de um bloco precisam de lugar, longe dos botões de zoom e de andar
    const lid = () => (s.camp ? s.camp.top.node.offsetHeight : 0); // a ordem do combate, em cima do mapa
    function margins() {
      const top = (wide.matches || options.hidden || box.classList.contains('is-open') ? 0 : OPTIONS) + lid(); // ela e a barra do celular não podem cobrir o mapa
      return main === 'size' ? { l: 30, t: top + 30, r: 30 + levels.node.offsetWidth, b: 30 + zoom.offsetHeight } : { l: 6, t: top + 6, r: 6 + vis.beside(), b: 6 };
    }
    function edges() { return Object.assign(margins(), { b: zoom.offsetHeight + 12 }); } // o que os botões cobrem de cada lado do mapa
    // Enquadra uma caixa, { x, y, w, h } em casas. Sem ela, tudo o que há no mapa ou, na névoa, tudo o que a pessoa conhece
    function fit(area, most, edge = margins()) { // most: até que ponto pode chegar perto
      const q = area && area.w ? area : (eyes() && fog.knownBox(eyes(), floor().order)) || M.reachOf(scene);
      const [w, hh] = [canvas.clientWidth - edge.l - edge.r, canvas.clientHeight - edge.t - edge.b];
      if (w <= 0 || hh <= 0) return;
      const side = Math.min(most || Infinity, clamp(M.fitSide(Math.min(w / q.w, hh / q.h) * ratioNow(), ratioNow()), STEPS[0] * ART.SIDE, 6 * ART.SIDE) / ratioNow());
      view = { x: edge.l + (w - q.w * side) / 2 - q.x * side, y: edge.t + (hh - q.h * side) / 2 - q.y * side, s: side };
      draw();
    }
    // Traz estes pontos para a tela: se algum está fora, a vista se afasta só o que precisa. room: quantas casas livres em volta deles
    function bringIn(points, room = 1) {
      resized(); // a gaveta do celular pode ter acabado de sair da frente
      const [xs, ys] = [points.map((p) => p.x), points.map((p) => p.y)];
      const [above, below] = [48, 34].map((v) => Math.max(room, v / view.s)); // em pixels: em cima de um token vai a distância, e embaixo, o nome
      const [x, y] = [Math.min(...xs) - room, Math.min(...ys) - above];
      const q = { x, y, w: Math.max(...xs) + room - x, h: Math.max(...ys) + below - y };
      if (!framed(q, edges())) fit(q, view.s, edges());
    }
    function framed(q, edge = margins()) { // a caixa inteira está à vista
      const [x, y] = [view.x + q.x * view.s, view.y + q.y * view.s];
      return x > edge.l - 12 && y > edge.t - 12 && x + q.w * view.s < canvas.clientWidth - edge.r + 12 && y + q.h * view.s < canvas.clientHeight - edge.b + 12;
    }
    function draw() {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; if (canvas.isConnected) paint(); });
    }
    const handles = K.createHandles({ // girar, aumentar e esticar uma peça, no mapas-alcas.js
      view: () => view, loose, label, open() { const e = edges(); return Object.assign(e, { r: canvas.clientWidth - e.r, b: canvas.clientHeight - e.b }); }
    });
    // O lugar que uma peça toma no mapa, em pixels: { l, t, r, b }, com as alças em volta e o nome embaixo, e o meio dela, x e y. null se ela não aparece na tela
    const squeezed = () => stage.classList.contains('has-pop'); // no celular, com a janela aberta, a faixa de mapa que sobra é da peça, sem as alças
    function onScreen(id) {
      const it = lift.get(id) || itemNow({ id });
      if (!it || !stack().some((f) => f.id === it.f) || !sees(it)) return null;
      const q = handles.extent(it, tool === 'select' && selected.size === 1 && selected.has(id) && !squeezed());
      if (it.k === 'token') q.b = Math.max(q.b, handles.extent(it, false).b + NAME); // o nome fica na mesma faixa da alça de baixo
      return q.r > 0 && q.b > 0 && q.l < canvas.clientWidth && q.t < canvas.clientHeight ? q : null;
    }
    const css = (name, fallback) => getComputedStyle(canvas).getPropertyValue(name).trim() || fallback;

    function setMotion(on) { K.motion.set(on); draw(); }
    let dusk = null; // a luz geral mudando aos poucos, quando quem mestra troca: { from, at, ms }
    function darkNow() {
      const k = dusk ? (performance.now() - dusk.at) / dusk.ms : 1;
      if (k >= 1) { dusk = null; return undefined; }
      draw();
      return round(dusk.from + (scene.dark - dusk.from) * k, 0.02);
    }
    function ease(was) { // da luz geral de antes, aos poucos, até a de agora
      if (Math.abs(was - scene.dark) < 0.03) return;
      const ms = calm.matches ? 0 : fog.set().fade * 1000;
      const now = performance.now();
      const from = dusk ? dusk.from + (was - dusk.from) * Math.min(1, (now - dusk.at) / dusk.ms) : was; // ainda mudando, ela segue de onde está
      dusk = ms ? { from, at: now, ms } : null;
      draw();
    }
    let bare2 = { key: [], scene: null };
    function sentTo(sc, who) { // a cena como ela chega a quem joga: sem os blocos escondidos
      const key = [who, sc.floors, sc.items, sc.blocks, sc.groups, sc.layers, sc.dark, sc.grid, sc.back, sc.fog];
      if (key.some((v, i) => v !== bare2.key[i])) bare2 = { key, scene: M.withoutHidden(sc, (it) => it.k === 'token' && it.char === who) };
      return bare2.scene;
    }
    function paint() {
      const start = performance.now();
      const ratio = ratioNow();
      const w = canvas.clientWidth;
      const hh = canvas.clientHeight;
      if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(hh * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(hh * ratio); }
      view.x = clamp(view.x, w / 2 - M.SPACE * view.s, w / 2); // o meio da tela não sai do espaço de trabalho
      view.y = clamp(view.y, hh / 2 - M.SPACE * view.s, hh / 2);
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
      const who = eyes();
      const t = K.motion.on() ? instant : undefined;
      const dark = darkNow();
      const seen = who || s.live || main === 'fog' ? fog.frame({ who, gm: !who, order: floor().order, only: alone(), lift }) : {}; // num mapa do perfil, quem mestra só vê a névoa com Visibilidade aberta
      const next = paintScene(c, who && s.gm ? sentTo(shown, who) : shown, Object.assign({ view, ratio, floorId, only: alone(), gm: !who, dimDark: true, lift, who: (it) => assist.mark(links.who(it), it), badge: who && s.gm ? undefined : (it) => bags.badge(it) || stairs.badge(it), dark, t }, seen, !who && { over: aloft().map((it) => ({ it, alpha: 1, rise: A.feetOf(scene, it).feet - A.baseOf(scene, floor()) })) }, main === 'roofs' && !who && { lids: heights.lids() }));
      vis.mirror({ scene: shown, view, ratio, lift, dark, t, sentTo });
      c.setTransform(ratio * view.s, 0, 0, ratio * view.s, ratio * view.x, ratio * view.y);
      const px = 1 / view.s;
      const [accent, good, bad] = [css('--ambar', '#f0b85a'), '#5fd38a', '#ff6b57'];
      const outline = (it, grow) => {
        c.save();
        if (it.k === 'light') { c.setLineDash([6 * px, 5 * px]); K.reachPath(c, it.x, it.y, it.r, it.angle, it.rot); c.stroke(); } else if (it.k === 'area') areas.outline(c, it); else if (it.w && it.k !== 'rect') { c.translate(it.x, it.y); c.rotate(((it.rot || 0) * Math.PI) / 180); c.strokeRect(-it.w / 2, -it.h / 2, it.w, it.h); } else { const b = M.boundsOf(it); c.strokeRect(b.x - grow, b.y - grow, b.w + grow * 2, b.h + grow * 2); }
        c.restore();
      };
      const cellBox = (x, y, w2, h2, color) => { c.strokeStyle = color; c.strokeRect(x, y, w2, h2); };
      if (s.gm) storeys.draw(c, px, main === 'floors', hover, g);
      if (s.gm && !who) areas.draw(c, px, (it) => (peers().some((f) => f.id === it.f) ? lift.get(it.id) || it : null), selected);
      c.lineWidth = 2 * px;
      c.strokeStyle = accent;
      const items = chosen().map((it) => lift.get(it.id) || it);
      items.forEach((it) => outline(it, 3 * px));
      if (items.length === 1 && tool === 'select' && !squeezed() && !stairs.aiming() && !assist.follows() && !(lift.size && g && g.type === 'move')) handles.paint(c, items[0], g && g.type === 'handle' ? g : null, hot, accent);
      if (spot) { spot.cells.forEach(([x, y]) => cellBox(x, y, 1, 1, spot.ok ? good : bad)); if (spot.ok && !spot.cells.length) { c.strokeStyle = good; outline(spot.it, 0); } }
      if (ghosts.length && stamp) { c.strokeStyle = accent; ghosts.forEach((it) => outline(it, 2 * px)); }
      if (g && g.line) label(c, px, ctx.plural(Math.round(g.line.reduce((n, it) => n + it.w, 0)), 'casa', 'casas'), hover.x, hover.y);
      if (stamp && stamp.build && stamp.at) drawBuild(c, px, good, bad, accent);
      if (g && g.draft) M.drawItem(c, g.draft, getImage, { gm: s.gm });
      if (main === 'size') blocks.draw(c, px, accent, wide.matches, hover && cellAt(hover), g, hot);
      if (main === 'fog') vis.draw(c, px, accent, hover, g);
      if (tool === 'veil') hiding.draw(c, px, hover, g);
      if (main === 'rise' || main === 'roofs') heights.draw(c, px, main, hover, g);
      if (main !== 'rise' && (tool === 'measure' || items.some((it) => it.k === 'token'))) heights.tags(c, px, who ? (x, y) => fog.knows(who, floor().order, x, y) > 0 : null); // quem vai andar ou medir vê os metros do relevo
      stairs.draw(c, px, hover);
      assist.draw(c, px, hover);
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
          const b = M.boundsOf(lift.get(found.it.id) || itemNow(found.it) || found.it); // ela pode ter andado
          c.strokeStyle = accent;
          c.lineWidth = 3 * px;
          c.beginPath(); c.arc(b.x + b.w / 2, b.y + b.h / 2, Math.hypot(b.w, b.h) / 2 + (calm.matches ? 8 : 6 + 40 * ((left * 3) % 1)) * px, 0, 7); c.stroke();
          draw();
        } else found = null;
      }
      if (s.camp) s.camp.top.paint(c, px, assist.follows() ? labels : (_, size, list) => list.forEach((q) => label(c, size, q.text, q.x, q.y)), lift);
      // até 4 quadros por segundo, ou 12 com o que é do Editor de sprites. Num aparelho lento a espera cresce, para a animação nunca passar de um décimo do tempo dele
      if (next && !waiting) waiting = setTimeout(() => { waiting = 0; instant = Math.round((instant + next) * 6) / 6; draw(); }, Math.max(250 * next, (performance.now() - start) * 10)); // todos os ritmos cabem em sextos
      if (g && g.type === 'measure') {
        const { a, b } = g;
        c.strokeStyle = accent;
        c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
        label(c, px, measure(a, b), b.x, b.y);
      }
      if (signals) signals.place(view, w, hh);
      blips.place(view, eyes(), floor().order);
      if (fact) placeFact(w, hh);
      if (stairs.aiming() || assist.follows() || assist.placing()) floats.clear(); // quem mira precisa ver o mapa
      floats.place();
    }
    // Um ponto da régua: o token que a pessoa vê ali ou o chão da casa. null se ela não conhece o lugar. order: a altura em que ele está
    function footAt(p, order) {
      const it = order === floor().order && tokenAt(p, 0);
      if (it) return it;
      const [x, y] = [Math.floor(p.x), Math.floor(p.y)];
      const f = (!eyes() || fog.knows(eyes(), order, x, y)) && M.landing(scene, x, y, order, true);
      return f ? { f: f.id, x: p.x, y: p.y } : null;
    }
    // A distância entre dois pontos do mapa. Vale a maior das três medidas: num alvo 12 m para o lado e 4 m acima, são 12 m
    function measure(a, b, order) {
      const cells = M.cellsBetween(a, b, scene.grid);
      const [from, to] = [a, b].map((p) => footAt(p, order === undefined ? floor().order : order));
      const rise = from && to ? A.riseTo(scene, from, to) : 0;
      return [ctx.plural(cells, 'casa', 'casas'), A.text(A.metresTo(scene, cells, rise)), A.riseText(rise)].filter(Boolean).join(' · ');
    }
    const LABEL = '700 15px Figtree, system-ui, sans-serif';
    function label(c, px, text, x, y, align) {
      c.save();
      c.translate(x, y);
      c.scale(px, px);
      c.font = LABEL; c.textAlign = align || 'center';
      c.lineWidth = 5; c.lineJoin = 'round'; c.strokeStyle = 'rgba(0,0,0,0.85)'; c.strokeText(text, 0, -14); c.fillStyle = '#ffffff'; c.fillText(text, 0, -14);
      c.restore();
    }
    // Várias de uma vez, [{ text, x, y }], da mais importante para a menos: nenhuma sai pela beirada da tela, e a que cobriria outra não aparece
    function labels(c, px, list) {
      const { a, e } = c.getTransform();
      const [from, to] = [-e / a, (c.canvas.width - e) / a];
      const put = [];
      list.forEach(({ text, x, y }) => {
        c.font = LABEL;
        const half = (c.measureText(text).width / 2 + 5) * px;
        const at = x > from && x < to ? clamp(x, from + half, to - half) : x;
        if (put.some((q) => Math.abs(at - q.at) < half + q.half && Math.abs(y - q.y) < 18 * px)) return;
        put.push({ at, y, half });
        label(c, px, text, at, y);
      });
    }

    /* ---------- 4. PORTAS ----------
       Onde a porta entraria: { ok, f: em que andar, it, cells: casas de parede que ela ocupa, rows: chão já com a parede que faltava }.
       O lado é descoberto sozinho, e um vão de uma parede é fechado para ela caber. Longe das paredes, só entra solta da grade.
       old: a porta que está sendo movida */
    function doorSpot(p, id, size, old) {
      const d = ART.DOORS[id];
      const { x, y } = cellAt(p);
      const f = target(x, y, true);
      const it = M.pieceItem(id, true, d.states && d.states[opt.doorState] ? { state: opt.doorState } : {});
      const wide2 = d.grow && size ? size : d.w;
      if (!d.wall) {
        if (opt.doorTurn) Object.assign(it, K.readyToTurn(it), { rot: opt.doorTurn * 90 });
        return { ok: true, f: f.id, it: Object.assign(it, toGrid(p.x, p.y, ...M.spanOf(it))), cells: [], rows: null };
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
      if (!ok && loose(old)) return { ok: true, f: f.id, it: Object.assign(it, { w: wide2, h: 1, rot: old ? old.rot || 0 : opt.doorTurn * 90, loose: true }, toPixel(p.x, p.y)), cells: [], rows: null };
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
    // O toque duplo. Porta: aberta e fechada. Luz: acesa e apagada. Loja, armazém e saque: a janela deles. No resto, o inventário
    function flick(it) {
      const d = M.defOf(it);
      if (it.k === 'door' && d.states) { const keys = Object.keys(d.states); change([it], { state: it.state === 'open' || it.state === keys[1] ? keys[0] : keys[1] }); return true; }
      if (it.k === 'light' || (!it.bag && !it.opens && ((d && d.light) || it.plug))) { light(it); return true; }
      const [act] = bags.acts(it);
      if (act) run(act[1])();
      return Boolean(act);
    }
    const light = (it) => change([it], (now) => ({ off: !now.off }));

    /* ---------- 5. CARIMBO ----------
       Peças que seguem o ponteiro até serem postas. Vale para o acervo, a biblioteca, o conta-gotas e as construções.
       next: { items, w, h, name, once: põe uma vez só, from: id do registro na lista, turned: a pessoa já escolheu o giro } ou { build, name, scene } */
    function carry(next) {
      if (!scene.layers.some((l) => open(l))) throw fail('Todas as camadas estão travadas. Quem mestra pode destravar uma.');
      stamp = next;
      stamp.at = wide.matches ? hover : center();
      tool = 'stamp';
      selected = new Set();
      const all = (test) => next.items.every(test);
      const home = next.build ? 'build' : all((it) => it.k === 'token') ? 'people' : main === 'light' ? 'light' : s.gm && all((it) => it.item) ? 'goods' : 'lib'; // o painel de onde ela veio
      const moved = home !== main;
      main = home;
      if (!wide.matches) { box.classList.remove('is-open'); ctx.toast(next.build ? 'Arraste a construção até o lugar e toque nela para pôr.' : pullable() ? 'Toque para pôr ou arraste para puxar em linha.' : 'Toque para pôr. Dois dedos movem o mapa.'); }
      if (moved) refresh(); else { renderBar(); renderOptions(); draw(); }
      canvas.focus({ preventScroll: true });
    }
    const carrySet = (set, more) => carry(Object.assign({ items: set.items, w: set.w, h: set.h }, more));
    const carryItems = (items, more) => { const set = M.structureFrom(items.map((it) => Object.assign({ x: 0, y: 0 }, it))); carry(Object.assign({ items: set.items, w: set.w, h: set.h, name: items.length === 1 ? nameOf(items[0]) : ctx.plural(items.length, 'peça', 'peças') }, more)); };
    const single = () => (stamp && stamp.items && stamp.items.length === 1 ? stamp.items[0] : null);
    const pullable = () => opt.fit && !loose(single()) && Boolean(single()) && FIT.pulls(single());
    function around(p) { // o chão e os vãos de porta do andar que recebe a peça posta ali
      const f = floorBy(floorFor({ k: 'obj', x: p.x, y: p.y }));
      return { rows: f.rows, gaps: new Set([].concat(...scene.items.filter((it) => it.k === 'door' && it.f === f.id && !M.defOf(it).see).map(M.doorCells)).map(String)) };
    }
    function stampItems(at) {
      const p = at || stamp.at;
      const one = single();
      if (one && FIT.adapts(one) && !((one.rot || 0) % 90)) { // móvel com costas vira para a parede, até a pessoa girar com a mão
        const put = (rot) => { const it = Object.assign({}, one, { rot }, !opt.fit && { solo: true }); return Object.assign(it, toGrid(p.x, p.y, ...M.spanOf(it), one)); };
        return [stamp.turned || !opt.fit || loose(one) ? put(one.rot || 0) : FIT.faceWall(one, put, p, around(p))];
      }
      const c = toGrid(p.x, p.y, ...(one && one.k === 'token' ? spanOf(one) : [stamp.w, stamp.h]), one);
      return stamp.items.map((it) => Object.assign({}, it, { x: round(it.x + c.x, 0.0001), y: round(it.y + c.y, 0.0001) }));
    }
    function turnStamp(flip) {
      if (stamp.build && places && places.now() === stamp.build) { places.turn(flip); return; } // veio do painel Prontos: a opção de lá gira junto
      if (stamp.build) {
        stamp.scene = Object.assign({}, inTow(), M.turnScene(inTow(), flip ? 0 : 1, flip));
        stamp.image = null;
      } else {
        if (single() && stamp.at) stamp.items = [Object.assign({}, single(), { rot: stampItems()[0].rot })]; // gira a partir do que está à vista
        stamp.items = M.turnItems(stamp.items.map((it) => Object.assign({}, it, K.readyToTurn(it))), flip ? 0 : 1, flip);
        stamp.turned = true;
        if (!flip) [stamp.w, stamp.h] = [stamp.h, stamp.w];
      }
      draw();
    }
    function sizeStamp(i) { // a peça que está na mão, noutro tamanho
      const set = M.structureFrom([Object.assign({ x: 0, y: 0 }, single(), K.sizesOf(single())[i].patch)]);
      Object.assign(stamp, { items: set.items, w: set.w, h: set.h });
      renderOptions();
      draw();
      canvas.focus({ preventScroll: true });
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
    const busyCells = (id, except) => { // casas do andar com alguma peça em cima
      const set = new Set();
      scene.items.forEach((it) => { if (it.f !== id || it.k === 'light' || it.k === 'entry' || it.pts || (except && except.has(it.id))) return; const b = M.boundsOf(it); for (let y = Math.floor(b.y + 0.05); y < b.y + b.h - 0.05; y++) for (let x = Math.floor(b.x + 0.05); x < b.x + b.w - 0.05; x++) set.add(x + ',' + y); });
      return set;
    };
    // As n casas livres mais perto de um ponto, sem atravessar parede: é onde entram os tokens que chegam juntos
    function freeCells(p, n) {
      const start = cellAt(p);
      const f = target(start.x, start.y, true);
      const flat = new Set(scene.items.filter((it) => it.f === f.id && it.k !== 'token' && !(M.defOf(it) || {}).block).map((it) => it.id));
      const busy = busyCells(f.id, flat);
      const ground = M.cellAt(f.rows, start.x, start.y);
      const open = (x, y) => { const ch = M.cellAt(f.rows, x, y); return ch !== '' && !M.isWall(ch) && (M.isFloor(ch) || !M.isFloor(ground)); };
      const seenC = new Set([start.x + ',' + start.y]);
      const line = [start];
      const got = [];
      for (let i = 0; i < line.length && got.length < n && i < 4000; i++) {
        const { x, y } = line[i];
        if (!busy.has(x + ',' + y) && open(x, y)) got.push({ x: x + 0.5, y: y + 0.5 });
        [[1, 0], [0, 1], [-1, 0], [0, -1]].forEach(([dx, dy]) => { const key = (x + dx) + ',' + (y + dy); if (!seenC.has(key) && open(x + dx, y + dy)) { seenC.add(key); line.push({ x: x + dx, y: y + dy }); } });
      }
      while (got.length < n) got.push({ x: start.x + 0.5 + got.length, y: start.y + 0.5 }); // sem lugar: entram em fila, mesmo por cima
      return got;
    }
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
      const lines = [over && ctx.plural(over, 'casa', 'casas') + ' por cima de paredes ou peças', out && ctx.plural(out, 'casa', 'casas') + (at.here.g ? ' fora do contorno' : ' fora do espaço de trabalho')].filter(Boolean);
      if (!lines.length) lines.push('Cabe aqui');
      const [a, b] = [toCell(145, (wide.matches ? 0 : OPTIONS) + 50), toCell(canvas.clientWidth - 145, canvas.clientHeight - 60)]; // o aviso fica à vista mesmo quando a construção passa da tela
      const [x, y] = [a.x < b.x ? clamp(at.x + at.cols / 2, a.x, b.x) : center().x, clamp(at.y, a.y, b.y)];
      lines.reverse().forEach((text, n) => label(c, px, text, x, y - n * 20 * px));
    }
    // As peças repartidas entre as que estão em certas casas e as que não estão. Uma marca se parte na borda. Devolve [dentro, fora]
    function piecesIn(items, has) {
      const parts = items.map((it) => (K.isMark(it) ? K.partMark(it, has) : has(...spotOf(it)) ? [it, null] : [null, it]));
      return [0, 1].map((i) => parts.map((q) => q[i]).filter(Boolean));
    }
    // O andar de entrada é pintado no escolhido; os outros viram uma estrutura, só do pedaço que o lugar ocupa
    function placeBuild() {
      const sc = Object.assign({}, inTow(), { items: A.regroup(inTow().items, B.newId) });
      const at = buildSpot();
      const here = usable(at.here);
      const inside = reachOf(here);
      const { cols, rows } = M.sizeOf(here);
      let z = topZ();
      const picture = (f) => { // a imagem de fundo dele, já no lugar
        if (!f.bg) return null;
        const [x, y, w, hh] = M.bgBox(sc, f);
        return { bg: f.bg, bgAt: [x + at.x, y + at.y, w, hh], bgTurn: f.bgTurn || 0, bgFlip: Boolean(f.bgFlip) };
      };
      const lay = (f) => { // um andar dele, já na moldura e na altura certas
        const part = M.reframe({ rows: f.rows, items: sc.items.filter((it) => it.f === f.id) }, cols, rows, at.x, at.y);
        return {
          f: M.raise(Object.assign({ name: f.name, order: f.order, rows: part.rows, tall: f.tall }, picture(f)), here.order + f.order),
          items: part.items.map((it) => Object.assign(it, { id: B.newId(), l: layerFor(it), z: z++, by: s.me }))
        };
      };
      const entry = M.ground(sc);
      const low = lay(entry);
      const takes = (x, y) => inside(x, y) && M.covers(sc, entry, x - at.x, y - at.y); // aqui ele fica no lugar do que havia
      const enters = piecesIn(low.items, inside)[0].map((it) => Object.assign({}, it, { f: here.id }));
      const lands = () => { for (let y = at.y; y < at.y + at.rows; y++) for (let x = at.x; x < at.x + at.cols; x++) if (takes(x, y)) return true; return false; };
      if (!enters.length && !lands()) throw fail(here.g ? onlyIn(here) : 'Ali o lugar fica todo fora do espaço de trabalho.');
      let st = {
        floors: scene.floors.map((f) => (f === here ? Object.assign({}, f, { rows: M.within(f.rows, low.f.rows, takes) }, f.bg ? null : picture(entry)) : f)),
        items: scene.items.filter((it) => it.f !== here.id || it.k === 'token').concat(piecesIn(scene.items.filter((it) => it.f === here.id && it.k !== 'token'), takes)[1], enters),
        groups: scene.groups, shown: scene.shown, sources: M.sourcesOf(scene.sources, sc.sources)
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
      const own = sc.blocks || [{ name: stamp.build.name, x: 0, y: 0, w: at.cols, h: at.rows }];
      if (!here.g) st = Object.assign({}, st, { blocks: blocks.welcome(own.map((b) => M.shiftBox(b, at.x, at.y))) });
      release();
      if (here.order === floor().order) goFloor(here.id);
      save(st);
      if (here.bg && entry.bg) ctx.toast('A imagem de fundo ficou de fora: ' + here.name + ' já tem uma.');
      if (left) ctx.toast(here.g ? 'Só o andar de entrada entrou: uma estrutura não fica em cima de outra.' : here.order < 0 ? 'Só o andar de entrada entrou: os outros não cabem num subsolo.' : 'O subsolo ficou de fora: ele só cabe embaixo do Térreo.');
    }

    /* ---------- 6. MOUSE E TOQUE ---------- */
    const slack = () => 6 / view.s;
    function groundAt(p) { // o piso ou a parede que aparece ali
      const { x, y } = cellAt(p);
      return M.cellAt((M.landing(scene, x, y, floor().order, true) || floor()).rows, x, y);
    }
    /* Um toque no chão, ou numa peça que a pessoa não pode escolher, mostra ali mesmo o que aquilo faz no jogo. O nome que é do
       livro abre a regra */
    let fact = null; // a plaquinha: { node, at, timer }
    function hideFact() { if (!fact) return; clearTimeout(fact.timer); fact.node.remove(); fact = null; }
    function factAt(p) { // [nome, o que faz]
      const [x, y] = [Math.floor(p.x), Math.floor(p.y)];
      const blip = senses.at(p, eyes(), floor().order, slack());
      if (blip) return blip;
      if (eyes() && !fog.knows(eyes(), floor().order, x, y)) return ['', []];
      const shut = heldAt(p);
      if (shut) return [nameOf(shut), ['Com trava: ' + taps(2) + ' para mexer'].concat(shut.k === 'obj' ? F.effectsOf(shut) : [])];
      const zone = areas.at(x, y, floor().order, eyes());
      if (zone) return zone;
      const seenB = inSight();
      const it = pick(p, false, 0, (q) => q.k === 'obj' && (s.gm || !q.hidden) && seenB(q));
      if (it) return [nameOf(it), F.effectsOf(it)];
      const ch = groundAt(p);
      return [ch ? matName(ch) : '', F.groundOf(ch)];
    }
    function showFact(p) {
      hideFact();
      const [name, does] = factAt(p);
      if (!does.length) return;
      const node = h('div', 'mp-fact', h('strong', '', name), h('span', '', ...F.ruled(does.join(' · '))));
      node.setAttribute('role', 'status');
      fact = { node, at: p, timer: setTimeout(hideFact, FACT_FOR) };
      stage.append(node);
      draw();
    }
    function placeFact(w, hh) { // em cima do lugar tocado, sem passar da borda do mapa
      const { node, at } = fact;
      const e = edges();
      const [x, y] = [view.x + at.x * view.s - node.offsetWidth / 2, view.y + at.y * view.s - node.offsetHeight - 16];
      node.style.transform = 'translate(' + clamp(x, e.l + 8, Math.max(e.l + 8, w - e.r - node.offsetWidth - 8)) + 'px, ' + clamp(y, e.t + 8, hh - e.b - node.offsetHeight) + 'px)';
    }
    // O que está embaixo do ponteiro: o do andar mais alto e, nele, o que está mais à frente
    function pick(p, deep, reach = slack(), fits = atHand(deep)) {
      const level = new Map(stack().map((f) => [f.id, f.order]));
      return M.sortedItems(scene, Array.from(level.keys())).reverse().filter((it) => M.hits(it, p.x, p.y, reach)).sort((a, b) => level.get(b.f) - level.get(a.f) || (a.k === 'area') - (b.k === 'area')).find(fits);
    }
    // A peça com trava que está embaixo do ponteiro, se nada solto está em cima dela
    function heldAt(p) {
      const it = s.gm && pick(p, false, slack(), atHand(false, true));
      return it && asleep(it) ? it : null;
    }
    const taps = (n) => (wide.matches ? ['um clique', 'dois cliques'] : ['um toque', 'dois toques'])[n - 1];
    // Dois toques seguidos numa peça com trava pegam ela. more: somar à seleção. Devolve se foi este o segundo
    function wake(p, more) {
      const it = heldAt(p);
      const now = Date.now();
      const sure = Boolean(it) && knock.id === it.id && now - knock.at < TWICE;
      knock = it && !sure ? { id: it.id, at: now } : { id: '', at: 0 };
      if (!sure) return false;
      hideFact();
      selected = new Set(more ? selected : []).add(it.id);
      lastTap = { id: it.id, at: now };
      tapItem(it); // abre a porta, acende a luz ou mostra o inventário, como dois toques numa peça solta
      showSelected();
      return true;
    }
    function nearToken(p) { // para o dedo, com o mapa visto de longe
      const seen = new Set(stack().map((f) => f.id));
      const far = (it) => Math.hypot(it.x - p.x, it.y - p.y) * view.s;
      const here = atHand();
      return scene.items.filter((it) => it.k === 'token' && seen.has(it.f) && far(it) <= FINGER && here(it)).sort((a, b) => far(a) - far(b))[0];
    }
    // Quem joga também usa o que não é dele: porta, recipiente, item no chão e escada
    function usableAt(p, reach) {
      const seenB = inSight();
      return M.sortedItems(scene, peers().map((f) => f.id)).reverse().find((it) => (bags.usable(it) || stairs.usable(it)) && M.hits(it, p.x, p.y, reach / view.s) && seenB(it));
    }
    const useIt = (it) => { tapped = true; run(stairs.usable(it) ? stairs.use : bags.use)(it); };
    // Qualquer token à vista, de quem for, até um vulto ou alguém noutro andar: o alvo de um ataque
    function tokenAt(p, reach) {
      const far = (it) => Math.hypot(it.x - p.x, it.y - p.y) - M.tokenRadius(it);
      const seenB = inSight(1);
      return scene.items.filter((it) => it.k === 'token' && far(it) * view.s <= reach && (seenB(it) || across(it))).sort((a, b) => far(a) - far(b))[0];
    }
    const across = (it) => Boolean(eyes()) && fog.across(eyes(), floor().order).includes(it); // alguém que se vê noutro andar
    const screenPoint = (ev) => { const r = canvas.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; };
    const boxOf = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
    const cellsBox = (a, b) => { const q = boxOf(a, b); return { x: q.x, y: q.y, w: q.w + 1, h: q.h + 1 }; };
    const boxTag = (q) => q.w + ' × ' + q.h;
    const cancelGesture = () => { if (signals && gesture && gesture.type === 'measure') signals.unrule(); gesture = null; lift.clear(); draw(); };
    const shareRule = (g, done) => { if (signals && sharing && Math.hypot(g.b.x - g.a.x, g.b.y - g.a.y) > 0.3) signals.rule(g.a, g.b, done); };
    // Faz algo se o ponteiro ficar parado onde apertou
    function whenHeld(ev, sp, fn) {
      const g = gesture;
      hold = setTimeout(() => {
        const now = pointers.get(ev.pointerId);
        if (gesture !== g || lift.size || !now || Math.hypot(now.x - sp.x, now.y - sp.y) > 8) return;
        cancelGesture();
        fn();
      }, HOLD);
    }
    // O canto de um desenho ou de uma parede traçada encaixa no cruzamento mais perto. Livre, a parede ainda gruda na ponta de outra, para não sobrar uma fresta de luz
    function corner(p) {
      if (!loose() && !M.isHex(scene.grid)) return { x: round(p.x, notch()), y: round(p.y, notch()) };
      const ends = tool === 'trace' ? onLevel(scene.items).filter((it) => it.k === 'wall').flatMap((it) => [0, it.pts.length - 2].map((i) => ({ x: it.x + it.pts[i], y: it.y + it.pts[i + 1] }))) : [];
      const far = (q) => Math.hypot(q.x - p.x, q.y - p.y) * view.s;
      return ends.filter((q) => far(q) < STICK).sort((a, b) => far(a) - far(b))[0] || toPixel(p.x, p.y);
    }
    const straight = (a, b) => (Math.abs(b.x - a.x) >= Math.abs(b.y - a.y) ? { x: b.x, y: a.y } : { x: a.x, y: b.y }); // Shift: só na horizontal ou na vertical
    // O que muda depois de pintar: a parede em volta do chão novo, ou o chão que aparece onde a parede foi apagada
    let outside = { rows: null, has: null }; // o lado de fora do andar, como estava antes desta pintura
    function painted(rows) {
      const f = floor();
      const old = f.rows;
      const inside = (now) => (mask ? M.within(old, now, mask) : now); // numa estrutura, a pintura não passa do contorno
      if (main === 'walls') return inside(opt.wall === EMPTY ? M.unwall(old, rows) : rows);
      if (!opt.around || !M.isFloor(opt.mat)) return inside(rows);
      if (outside.rows !== old) outside = { rows: old, has: M.outsideOf(old, M.blocksOf(scene)) };
      return inside(M.wallAround(old, inside(rows), opt.around, outside.has, f.g && ((x, y) => M.inScope(scene, f, x, y))));
    }
    // Balde: a área termina no contorno da estrutura e, no vazio, na moldura do bloco. Fora das molduras ele só enche lugar fechado
    function pour(at) {
      aim(at.x, at.y);
      const { rows } = floor();
      const fill = (can) => M.flood(rows, at.x, at.y, opt.mat, can);
      if (M.cellAt(rows, at.x, at.y) !== EMPTY || floor().g) { finishPaint(fill(mask), at); return; }
      const b = M.blockAt(scene, at.x, at.y);
      const free = (x, y) => !mask || mask(x, y);
      let leaks = !b;
      let got = b && fill((x, y) => { if (!free(x, y)) return false; const here = M.inBox(b, x, y); if (!here) leaks = true; return here; });
      if (leaks && b && b.frame && M.inBox(b.frame, at.x, at.y)) { leaks = false; got = fill((x, y) => free(x, y) && M.inBox(b.frame, x, y)); }
      if (leaks) throw fail('No espaço livre o balde só enche lugar fechado por paredes. Para um chão inteiro, crie um bloco no ícone Blocos.');
      finishPaint(got, at);
    }
    function finishPaint(rows, at) {
      const f = floor();
      if (!M.sameRows(rows, f.rows)) commit(paintOps(rows));
      else if (f.g && !mask(at.x, at.y)) ctx.toast(onlyIn(f));
    }

    function pinch() {
      const [a, b] = Array.from(pointers.values());
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 };
    }
    /* Arrasto que chega à borda da tela leva a vista junto: dá para pintar, marcar e carregar uma peça até onde ainda não se vê.
       start: onde o ponteiro desceu; last: o último movimento, que vale de novo a cada quadro enquanto a vista anda; since: há quanto tempo
       ele está na borda; frame: o quadro pedido, com a hora do anterior em at */
    const drag = { start: null, last: null, since: 0, frame: 0, at: 0 };
    function pullAt(ev) { // para onde a vista anda, de -1 a 1 em cada direção
      const sp = screenPoint(ev);
      if (!drag.start || Math.hypot(sp.x - drag.start.x, sp.y - drag.start.y) < EDGE) return [0, 0]; // quem começou na borda ainda não saiu do lugar
      return [[sp.x, canvas.clientWidth], [sp.y, canvas.clientHeight]].map(([at, side]) => clamp(at < EDGE ? EDGE - at : at > side - EDGE ? side - EDGE - at : 0, -EDGE, EDGE) / EDGE);
    }
    function follow(ev) {
      drag.last = ev;
      if (drag.frame) return;
      if (!gesture || !DRAGS.includes(gesture.type) || !pullAt(ev).some(Boolean)) { drag.since = 0; return; }
      const now = performance.now();
      drag.since = drag.since || now;
      drag.at = now;
      drag.frame = requestAnimationFrame(() => {
        drag.frame = 0;
        if (!gesture || !drag.last || !canvas.isConnected) return;
        const time = performance.now();
        const step = time - drag.since < PAUSE ? 0 : (Math.min(time - drag.at, 50) / 1000) * RUSH;
        const [dx, dy] = pullAt(drag.last);
        view.x += dx * step;
        view.y += dy * step;
        move(drag.last);
        if (step) draw();
      });
    }
    let hold = 0; // espera do dedo parado numa peça
    function down(ev) {
      closeMenu();
      hideFact();
      clearTimeout(hold);
      if (document.activeElement && document.activeElement !== document.body && document.activeElement !== canvas) document.activeElement.blur(); // termina o campo que estava em edição
      canvas.setPointerCapture(ev.pointerId);
      const sp = screenPoint(ev);
      pointers.set(ev.pointerId, sp);
      Object.assign(drag, { start: sp, last: null, since: 0 });
      if (pointers.size === 2) { cancelGesture(); gesture = { type: 'pinch', last: pinch() }; return; }
      if (pointers.size > 2) return;
      const p = toCell(sp.x, sp.y);
      const cell = cellAt(p);
      hover = p;
      if (tool !== 'select' && tool !== 'pan') floats.close();
      if (ev.button === 1 || ev.button === 2 || space || tool === 'pan') {
        gesture = { type: 'pan', last: sp, still: true, menu: ev.button === 2 };
        if (signals && !ev.button) whenHeld(ev, sp, () => signals.ping(p));
        return;
      }
      if (tool === 'point') { gesture = { type: 'point' }; signals.ping(p); return; }
      if (tool === 'select') { downSelect(ev, sp, p); return; }
      if (tool === 'stamp') { downStamp(ev, sp, p); return; }
      if (storeys.tracing()) { gesture = storeys.begin(cell); draw(); return; }
      if (vis.tracing()) { gesture = vis.begin(p); draw(); return; }
      if (tool === 'veil') { gesture = hiding.begin(p); draw(); return; }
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
      if (['size', 'block', 'shift'].includes(tool)) { // sem alça embaixo do ponteiro, a vista anda, e um toque escolhe o bloco
        gesture = blocks.begin(p, cell, (ev.pointerType === 'mouse' ? GRIP : 24) / view.s, 1 / view.s, wide.matches);
        if (gesture) Object.assign(gesture, { from: sp, still: true }); else gesture = { type: 'pan', last: sp, still: true, block: true };
        draw();
        return;
      }
      if (tool === 'room' || tool === 'outline') { gesture = { type: 'room', a: cell }; move(ev); return; }
      if (tool === 'crop') { gesture = { type: 'crop', a: cell }; move(ev); return; }
      if (tool === 'fill' || tool === 'pick' || tool === 'door' || tool === 'light') { gesture = { type: tool }; draw(); return; }
      if (tool === 'pen' || tool === 'flash') { gesture = { type: 'pen', pts: [p.x, p.y], quick: tool === 'flash' }; return; }
      if (tool === 'measure') { gesture = { type: 'measure', a: p, b: p }; draw(); return; }
      if (tool === 'rect' || tool === 'circle') gesture = { type: tool, a: tool === 'circle' ? toGrid(p.x, p.y, 1, 1) : corner(p) };
    }
    function downSelect(ev, sp, p) {
      if (stairs.aiming()) { gesture = { type: 'pan', last: sp, still: true, spot: true }; return; } // escolhendo onde um salto ou um empurrão termina
      if (assist.placing()) { gesture = { type: 'pan', last: sp, still: true, spot: true }; return; } // ou onde uma área cai
      const mark = s.camp && s.camp.aiming() && tokenAt(p, ev.pointerType === 'mouse' ? 4 : FINGER);
      if (mark && s.camp.pick(mark)) { gesture = { type: 'aim' }; return; }
      const only = selected.size === 1 && !squeezed() && !assist.follows() && chosen()[0]; // mirando, as alças saem de cima do mapa
      if (only) {
        const grip2 = handles.pick(only, p, ev.pointerType !== 'mouse');
        if (grip2) { gesture = handles.grab(only, grip2, p); draw(); return; }
      }
      const right = !s.gm && !pick(p, false, 0) && usableAt(p, 0); // o que está bem embaixo do dedo ganha de um token que só está perto
      const hit = !right && (pick(p) || (ev.pointerType !== 'mouse' && nearToken(p)));
      if (!hit) {
        const use = s.gm ? null : right || usableAt(p, ev.pointerType === 'mouse' ? 6 : 12);
        if (use || ev.pointerType !== 'mouse') gesture = { type: 'pan', last: sp, still: true, tap: true, use };
        else {
          gesture = { type: 'box', a: p, keep: ev.shiftKey ? new Set(selected) : new Set() };
          selected = gesture.keep;
          draw();
        }
        if (ev.pointerType !== 'mouse' && heldAt(p)) whenHeld(ev, sp, () => heldMenu(sp, p));
        else if (signals) whenHeld(ev, sp, () => signals.ping(p)); // parado no chão: aponta para todos
        return;
      }
      if (ev.shiftKey) { if (selected.has(hit.id)) selected.delete(hit.id); else selected.add(hit.id); } else if (!selected.has(hit.id)) selected = new Set([hit.id]);
      gesture = { type: 'move', a: p, main: hit, items: chosen() };
      showSelected();
      if (ev.pointerType !== 'mouse') whenHeld(ev, sp, () => heldMenu(sp, p));
    }
    function heldMenu(sp, p) { // o dedo parado faz o papel do botão direito
      openMenu({ x: sp.x + 12, y: sp.y + 12 }, p);
      if (menu) menu.node.classList.add('is-held'); // o dedo ainda está na tela: soltar não pode valer como toque numa opção
    }
    function showSelected() { // escolher algo no mapa abre o ícone Mover, que mostra os ajustes do que foi escolhido
      const fighters = main === 'fight' && chosen().every((it) => s.camp.has(it)); // no combate, mexer num lutador não tira os comandos da tela
      if (selected.size && !fighters && !vis.keeps(chosen())) main = 'move'; // em Visibilidade, a aba aberta mostra a peça de que ela fala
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
    // O mouse passa por cima de uma alça: ela acende, e o cursor mostra para que lado puxar
    function pointAt(ev, p) {
      const mouse = ev.pointerType === 'mouse' && !space;
      const only = mouse && tool === 'select' && selected.size === 1 && !squeezed() && !assist.follows() && chosen()[0];
      const q = only ? handles.pick(only, p) : mouse && tool === 'size' && blocks.over(p, GRIP / view.s, 1 / view.s, wide.matches);
      if ((q ? q.id : '') !== hot) { hot = q ? q.id : ''; draw(); }
      canvas.style.cursor = q ? K.cursorOf(q) : '';
    }
    function move(ev) {
      const sp = screenPoint(ev);
      const p = toCell(sp.x, sp.y);
      hover = p;
      if (pointers.has(ev.pointerId)) pointers.set(ev.pointerId, sp);
      const g = gesture;
      if (!g) {
        if (stamp && (ev.pointerType === 'mouse' || !stamp.build)) stamp.at = p;
        pointAt(ev, p);
        if (stairs.aiming() || assist.follows() || !['select', 'pan', 'measure', 'pen', 'rect', 'circle', 'light', 'size'].includes(tool)) draw();
        return;
      }
      follow(ev);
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
        g.draft = Math.hypot(b.x - g.a.x, b.y - g.a.y) > 0.2 ? Object.assign({ k: 'wall', show: opt.shown }, traced(opt.wall), M.lineFrom([g.a.x, g.a.y, b.x, b.y])) : null;
      } else if (g.type === 'pen') {
        const n = g.pts.length;
        if (Math.hypot(p.x - g.pts[n - 2], p.y - g.pts[n - 1]) < 0.12 || n > 3000) return;
        g.pts.push(p.x, p.y);
        g.draft = Object.assign({ k: 'line', color: g.quick ? signals.color : opt.pen.color, width: g.quick ? 4 / view.s : opt.pen.width }, M.lineFrom(g.pts));
      } else if (g.type === 'rect') {
        const q = boxOf(g.a, corner(p));
        g.draft = q.w > 0.1 && q.h > 0.1 ? { k: 'rect', x: q.x + q.w / 2, y: q.y + q.h / 2, w: q.w, h: q.h, color: opt.shape, width: 0.08 } : null;
      } else if (g.type === 'circle') {
        const r = Math.hypot(p.x - g.a.x, p.y - g.a.y);
        g.draft = r > 0.2 ? { k: 'circle', x: g.a.x, y: g.a.y, r: loose() ? r : Math.max(0.5, round(r, 0.5)), color: opt.shape, width: 0.08 } : null;
      } else if (g.type === 'pile') storeys.follow(g, cell);
      else if (g.type === 'zone') vis.follow(g, p);
      else if (g.type === 'veil') hiding.follow(g, p);
      else if (g.type === 'block') {
        if (g.still && Math.hypot(sp.x - g.from.x, sp.y - g.from.y) <= 6) return;
        g.still = false;
        blocks.follow(g, p, cell);
      }
      else if (g.type === 'measure') { g.b = p; shareRule(g); }
      else if (g.type === 'box') {
        g.box = boxOf(g.a, p);
        const q = g.box;
        const inside = (it) => { // uma área grande só entra se couber inteira
          const b = M.boundsOf(it);
          if (it.k === 'area') return b.x >= q.x && b.y >= q.y && b.x + b.w <= q.x + q.w && b.y + b.h <= q.y + q.h;
          return b.x < q.x + q.w && b.x + b.w > q.x && b.y < q.y + q.h && b.y + b.h > q.y;
        };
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
    // Numa campanha, o mestre pode deixar cada um andar só na própria vez
    const halted = (items) => (!s.gm && s.camp && (scene.play || {}).turn && items.some((it) => it.k === 'token') ? s.camp.halted() : '');
    // Um boneco, e quem só enxerga para um lado, vira para onde anda
    const faces = (it, dx, dy) => ((M.figureOf(it) || (it.k === 'token' && (it.torch || (it.eye && it.eye.span)))) && Math.hypot(dx, dy) > 0.3 ? { rot: M.facing(dx, dy) } : null);
    function walk(it, dx, dy) {
      const cells = it.k === 'area' ? Math.round : (v) => v;
      const to = Object.assign({}, it, { x: cells(it.x + dx), y: cells(it.y + dy) }, faces(it, dx, dy));
      return Object.assign(to, stride(it, to));
    }
    function moveItems(g, p) {
      if (!lift.size && Math.hypot(p.x - g.a.x, p.y - g.a.y) * view.s < 4) return; // toque tremido não é arrasto
      const why = !lift.size && halted(g.items);
      if (why) { cancelGesture(); ctx.toast(why); return; }
      const m = g.main;
      const to = { x: m.x + p.x - g.a.x, y: m.y + p.y - g.a.y };
      if (g.items.length === 1 && M.doorCells(m).length) { // porta: procura a parede embaixo do ponteiro e vira para ela
        g.spot = doorSpot(to, m.a, m.w, m);
        lift.set(m.id, Object.assign({}, m, { x: g.spot.it.x, y: g.spot.it.y, rot: g.spot.it.rot, f: g.spot.f, loose: g.spot.it.loose }));
        return;
      }
      const freeForm = m.k === 'line' || m.k === 'circle' || m.k === 'rect' || m.k === 'wall';
      let at = toGrid(to.x, to.y, ...spanOf(m), m);
      if (m.k === 'area' || (freeForm && !loose(m))) at = { x: m.x + round(to.x - m.x, notch(m)), y: m.y + round(to.y - m.y, notch(m)) }; // desenhos andam de casa em casa, sem sair do alinhamento
      g.items.forEach((it) => lift.set(it.id, walk(it, at.x - m.x, at.y - m.y)));
      const tied = scene.items.filter((it) => it.k === 'area' && it.on && lift.has(it.on) && !selected.has(it.id)); // e as áreas presas a um token aparecem indo com ele
      if (tied.length) K.ride(g.items.map((it) => lift.get(it.id)).concat(tied)).forEach((it) => { if (tied.some((q) => q.id === it.id)) lift.set(it.id, it); });
    }
    /* Onde o token de quem joga para, se há parede ou névoa no caminho. Devolve o que muda nele, ou null se ele nem sai do lugar */
    function reached(it, patch) {
      const to = Object.assign({}, it, patch);
      if (s.gm || it.k !== 'token' || (to.x === it.x && to.y === it.y)) return patch;
      const at = fog.reach(it, to);
      if (!at) { ctx.toast('Há uma parede no caminho.'); return null; }
      const stop = assist.limit(it, at); // o assistente de combate pode parar ele antes
      if (stop === to) return patch;
      return stop && Object.assign({}, patch, { x: stop.x, y: stop.y }, stride(it, stop));
    }
    function moveHandle(g, p) {
      if (!lift.size && Math.hypot(p.x - g.start.x, p.y - g.start.y) * view.s < 3) return; // um toque na alça não é arrasto
      lift.set(g.item.id, Object.assign({}, g.item, handles.pull(g, p)));
    }
    // Acabou o arrasto: grava só o que ele mudou, sem pisar no que outra pessoa editou. items: como estavam antes; more: o que vai junto
    function land(items, more) {
      const moved = new Map(lift);
      const [flown] = aloft();
      lift.clear();
      if (flown) goFloor(flown.f, true); // a vista vai junto
      commit((more || []).concat(items.filter((it) => moved.has(it.id) && itemNow(it)).map((it) => {
        const m = moved.get(it.id);
        const patch = {};
        ['x', 'y', 'w', 'h', 'r', 'rot', 'size', 'scale', 'keep', 'f', 'up', 'loose'].forEach((k) => { if (m[k] !== it[k]) patch[k] = m[k]; });
        return itemOp(itemNow(it), reached(itemNow(it), patch) || {});
      })));
    }
    /* No movimento livre, cada toque numa seta anda um pixel do desenho. A peça anda só na tela, e uma pausa grava tudo de uma vez: um
       passo só para desfazer. pushed: { items: como estavam, timer } */
    let pushed = null;
    function nudge(dx, dy) {
      const items = chosen();
      const why = halted(items);
      if (why) throw fail(why);
      if (!pushed) pushed = { items };
      clearTimeout(pushed.timer);
      pushed.timer = setTimeout(rest, 500);
      items.forEach((it) => lift.set(it.id, walk(lift.get(it.id) || it, dx, dy)));
      draw();
    }
    function rest() {
      if (!pushed) return;
      const { items, timer } = pushed;
      clearTimeout(timer);
      pushed = null;
      land(items);
    }
    // Uma seta leva a peça que encaixa para a casa vizinha ou, se a grade é mais fina, para o próximo encaixe
    function hop(it, [dx, dy]) {
      if (!M.isHex(scene.grid) || it.k === 'area') return walk(it, dx * notch(it), dy * notch(it));
      const to = onGrid(it.x + dx, it.y + dy, 1, 1, it);
      return walk(it, to.x - it.x, to.y - it.y);
    }
    function setLoose(on2) {
      K.freeMove.set(on2);
      if (!on2 && !scene.grid.snap && s.gm) setScene({ grid: Object.assign({}, scene.grid, { snap: true }) });
      ctx.toast(on2 ? 'Movimento livre ligado: tudo o que você mexer para em qualquer lugar.' + (wide.matches ? ' Alt, no arrasto, encaixa.' : '') : 'Movimento livre desligado: tudo volta a encaixar na grade.');
      renderHead();
      renderPanel();
      renderOptions();
      draw();
    }
    // Uma peça volta para a grade no lugar mais perto de onde está
    function seated(it) {
      if (M.doorCells(it).length) {
        const spot = doorSpot(it, it.a, it.w);
        if (!spot.cells.length || !spot.ok || spot.rows) throw fail('A porta precisa de uma parede.');
        return { x: spot.it.x, y: spot.it.y, w: spot.it.w, h: 1, rot: spot.it.rot, loose: undefined };
      }
      const b = M.boundsOf(it);
      const drawn = it.pts || it.k === 'rect' || it.k === 'circle'; // de um desenho, o que encaixa é o canto
      return Object.assign({ loose: undefined }, drawn ? { x: it.x + round(b.x, notch()) - b.x, y: it.y + round(b.y, notch()) - b.y } : onGrid(it.x, it.y, ...spanOf(it), it));
    }
    // Alt apertado ou solto no meio do arrasto vale na hora, sem esperar o ponteiro andar
    function setAlt(ev, down2) {
      if (gesture || stamp) ev.preventDefault(); // sozinho, ele abriria o menu do navegador
      if (alt === down2) return;
      alt = down2;
      if (gesture && drag.last) move(drag.last); else draw();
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
      const still = g.still || (g.type === 'box' ? Math.hypot(p.x - g.a.x, p.y - g.a.y) * view.s < 4 : ['move', 'handle'].includes(g.type) && !lift.size);
      const shut = still ? floats.from() : ''; // um toque no mapa fecha a janela presa a uma peça, e esta é a peça
      if (shut) floats.close();
      if (g.type === 'paint' || g.type === 'room') { if (g.rows) finishPaint(g.rows, at); } else if (g.type === 'fill') run(pour)(at);
      else if (g.type === 'pile') run(storeys.finish)(g);
      else if (g.type === 'zone') run(vis.finish)(g);
      else if (g.type === 'veil') run(hiding.finish)(g);
      else if (g.type === 'door') run(putDoor)(p);
      else if (g.type === 'pick') run(takeSample)(p);
      else if (g.type === 'light') { const q = toGrid(p.x, p.y, 1, 1); run(() => addItems([{ k: 'light', x: q.x, y: q.y, r: opt.radius, color: opt.light, power: 1 }], true))(); } else if (g.type === 'crop') { if (g.box) run(part.done)(g.box); } else if (g.type === 'block') run(blocks.finish)(g, g.still); else if (g.type === 'stamp') { if (!stamp.build || !touch || (g.sure && g.still)) run(drop)(null, g.line); else renderOptions(); } else if (g.type === 'measure') shareRule(g, true);
      else if (g.quick) { if (g.draft) signals.trace(g.pts); } else if (g.draft) run(() => addItems([g.draft], true))();
      else if (g.type === 'move' || g.type === 'handle') {
        if (!lift.size) { // só um toque. Numa alça, ele vale para o que está embaixo dela: a própria peça, no segundo toque, o que quem joga usa ou outra peça. A de girar já gira
          const it = g.main || g.item;
          const under = g.type === 'handle' && !s.gm && usableAt(p, 0);
          const next = pick(p, false, 0);
          if (g.type === 'move' && wake(p, ev.shiftKey)) tapped = true; // havia uma peça com trava em cima desta
          else if (g.type === 'move' || (twice(it) && M.hits(it, p.x, p.y, 0))) tapItem(it);
          else if (under) { if (under.id !== shut) useIt(under); }
          else if (g.handle === 'rot') turnSelected(1, false);
          else if (next && next.id !== it.id) { selected = new Set([next.id]); tapItem(next); showSelected(); }
        } else if (g.spot && !g.spot.ok) { lift.clear(); ctx.toast('A porta precisa de uma parede.'); } else land(g.items || [g.item], g.spot && g.spot.rows && [floorOp(floorBy(g.spot.f), { rows: g.spot.rows })]);
      } else if (g.type === 'pan' && g.still && g.menu) openMenu(screenPoint(ev), p);
      else if (g.type === 'pan' && g.still && g.block) blocks.tap(at);
      else if (g.type === 'pan' && g.still && g.spot) run(stairs.aiming() ? stairs.tap : assist.tap)(p, tokenAt(p, ev.pointerType === 'mouse' ? 4 : FINGER));
      else if (g.type === 'pan' && g.still && g.use) { const it = itemNow(g.use); if (it && it.id !== shut) useIt(it); }
      else if (g.type === 'pan' && g.still && g.tap) {
        if (!wake(p)) {
          if (selected.size) { selected = new Set(); showSelected(); }
          if (!shut) showFact(p);
        }
      } else if (g.type === 'box' && !(still && wake(p, ev.shiftKey))) {
        showSelected();
        if (!selected.size && still && !shut) showFact(p);
      }
      if (touch) { hover = null; if (stamp && !stamp.build) stamp.at = null; }
      draw();
    }
    const twice = (it) => lastTap.id === it.id && Date.now() - lastTap.at < TWICE; // dois toques seguidos na mesma peça
    function tapItem(it) {
      const now = twice(it) && (s.gm || it.k === 'token' || it.k === 'obj') && itemNow(it);
      const done = Boolean(now && flick(now));
      const shown = !done && selected.size === 1 && selected.has(it.id) && floats.show(it.id, nameOf(it), () => floatTools(it.id));
      tapped = tapped || done || shown;
      lastTap = done ? { id: '', at: 0 } : { id: it.id, at: Date.now() };
    }
    // Conta-gotas: o que está embaixo vira a ferramenta certa, já regulada
    function takeSample(p) {
      const it = pick(p, true, slack(), atHand(true, true));
      if (it) {
        if (it.k === 'door') { Object.assign(opt, { door: it.a, doorWide: it.w, doorTurn: Math.round((it.rot || 0) / 90) % 4 }); setTool('door'); } else if (it.k === 'light') { Object.assign(opt, { light: it.color, radius: it.r }); setTool('light'); } else if (it.k === 'wall') { Object.assign(opt, { wall: matOf(it), shown: it.show }); setTool('trace'); } else if (it.k === 'line') { opt.pen = { name: '', color: it.color, width: it.width }; setTool('pen'); } else if (it.k === 'rect' || it.k === 'circle') { opt.shape = it.color; setTool(it.k); } else carryItems([it]);
        return;
      }
      const ch = groundAt(p);
      if (!ch) return;
      if (M.isWall(ch)) { opt.wall = ch; setTool('wall'); } else { useMat(ch); setTool('paint'); }
    }

    /* ---------- 7. TECLADO ---------- */
    function keydown(ev) {
      const t = ev.target;
      if (!t.closest || t.closest('.mp-pop') || document.querySelector('dialog[open], .mp-sprites') || t.matches('textarea, input:not([type="checkbox"], [type="range"], [type="color"])')) return; // escrevendo
      if (!ev.ctrlKey && !ev.metaKey && t.matches('input, select')) return; // setas e letras mexem no próprio campo
      const key = ev.key.toLowerCase();
      const act = (fn) => { ev.preventDefault(); run(fn)(); };
      if (key === 'alt') { setAlt(ev, true); return; }
      if (!/^(arrow|shift)/.test(key)) rest();
      if (!/^(tab|enter| |shift|control|alt|meta)$/.test(key)) floats.hide();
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
      if (key === 'escape') { act(() => { if (closeMenu() || floats.close(true) || stairs.cancel() || (s.camp && s.camp.dropAim())) return; cancelGesture(); if (tool === 'block' || tool === 'shift') { setTool('size', true); return; } if (stamp || tool === 'crop' || storeys.tracing() || vis.tracing()) { release(); return; } if (!selected.size && vis.who()) { vis.back(); return; } selected = new Set(); setTool('select'); }); return; }
      if (key === 'x') { if (stamp) act(() => turnStamp(ev.shiftKey)); else if (tool === 'door') act(() => { opt.doorTurn = (opt.doorTurn + 1) % 4; draw(); }); else if (selected.size) act(() => turnSelected(ev.shiftKey ? 0 : 1, ev.shiftKey)); return; }
      if ((key === 'delete' || key === 'backspace') && selected.size) { act(removeSelected); return; }
      const arrow = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
      if (stamp && (arrow || (key === 'enter' && !t.matches('button, a')))) { // sem mouse: as setas levam a peça e Enter põe
        act(() => {
          if (!stamp.at) stamp.at = center();
          else if (arrow) { const n = loose(single()) && !ev.shiftKey ? PIXEL : 1; stamp.at = { x: stamp.at.x + arrow[0] * n, y: stamp.at.y + arrow[1] * n }; }
          else drop();
          draw();
        });
        return;
      }
      if (arrow && selected.size && chosen().every((it) => loose(it))) { act(() => nudge(...arrow.map((v) => v * (ev.shiftKey ? 1 : PIXEL)))); return; }
      if (arrow && selected.size) { act(() => { const why = halted(chosen()); if (why) throw fail(why); change(chosen(), (it) => reached(it, hop(it, arrow)) || {}); }); return; }
      if (key === '+' || key === '=') { act(() => stepZoom(1)); return; }
      if (key === '-') { act(() => stepZoom(-1)); return; }
      if (key === '0') { act(() => fit()); return; }
      if (key === '.' && (s.gm || scene.grid.snap)) { act(() => setLoose(!unlocked())); return; }
      if (key === ',' && s.gm) { act(() => setGrab(grabs() === 'all' ? 'tokens' : 'all')); return; }
      if (s.gm && (key === 'pageup' || key === 'pagedown')) { act(() => stepFloor(key === 'pageup' ? 1 : -1)); return; }
      if (key === 'e' && s.gm) { act(() => { opt.mat = EMPTY; setTool('paint'); }); return; }
      const next = TOOLS.find((x) => x.key.toLowerCase() === key && offered(x));
      const icon2 = mains.flatMap((m) => [m].concat(m.tabs || [])).find((x) => x.key && x.key.toLowerCase() === key);
      if (next) act(() => setTool(next.id)); else if (icon2) act(() => openMain(icon2.id));
    }
    const copySelected = () => { clipboard = B.clone(chosen()); ctx.toast(ctx.plural(clipboard.length, 'item copiado.', 'itens copiados.') + ' Ctrl+V cola.'); };

    /* ---------- 8. TELA ---------- */
    const canvas = h('canvas', 'mp-canvas');
    canvas.setAttribute('role', 'img');
    canvas.tabIndex = -1;
    const stage = h('div', 'mp-stage', canvas, signals ? signals.node : '');
    const areas = K.createAreas({ // fumaça, perigo, alarme, passagem e texto, no mapas-areas.js
      gm: s.gm, live: s.live, camp: s.camp, links, fog, node: stage, scene: () => scene, order: (id) => (floorBy(id) || {}).order, floorId: () => floorId, floorName: (id) => floorTitle(floorBy(id)),
      commit, change, itemOp, newOp, open: (text, order) => vis.open(text, order), tell(kind, d) { if (signals) signals.tell(kind, d); }, show: (it) => choose(it.id), refresh: () => renderPanel(true),
      safe(id) { stairs.safe(id); assist.toll(id, 0); }, passed: (n) => senses.round(n), markPart: (says, done) => markPart(says, (b) => { release(); done(b); })
    });
    const lent = { // o que as abas de Visibilidade, o painel de Altura e as escadas usam daqui
      gm: s.gm, live: s.live, camp: s.camp, me: s.me, links, fog, areas, getImage, stage, scene: () => scene, floor, order: (id) => (floorBy(id) || {}).order, ofLevel, onLevel, lamps: lampsOf,
      setScene, commit, change, setOp, itemOp, newOp, place, ease, peek: (key, make) => live(key, make), fighting: () => Boolean(s.camp && s.camp.turn()),
      hit: (p) => pick(p, true, slack(), (it) => it.k === 'door' || it.k === 'wall'), chosen, choose, shown: (it) => lift.get(it.id) || it, formTools: (it) => formTools(it), ending: () => endRow(),
      tool: () => tool, setTool, release, openMain, main: () => main, showDrawer, wide: () => wide.matches, goFloor, label, metres: (cells) => K.metres(cells, scene.grid.unit) + ' m',
      redraw: () => draw(), refresh, renderPanel, lookAt, setFloor: (id, patch) => save({ floors: scene.floors.map((f) => (f.id === id ? Object.assign({}, f, patch) : f)) }),
      fall: (it) => stairs.drop(it), senses: () => senses
    };
    const vis = K.createVisibility(lent); // as abas Névoa e Luz e o Ver como, no mapas-visibilidade.js
    const hiding = K.createHiding(Object.assign({}, lent, { hit: (p) => pick(p, true, slack(), (it) => hiding.canHide(it) && inSight()(it)), nameOf, floorName: (id) => (scene.floors.length > 1 ? floorTitle(floorBy(id)) : '') })); // e a aba Ocultos, no mapas-ocultos.js
    const heights = K.createHeights(Object.assign({ brushes: vis.brushes }, lent)); // o painel Altura, no mapas-relevo.js
    // No aparelho de quem mestra: o que a arena acabou de resolver continua no mapa (app.js, campaignRoll)
    function happened(e, id) {
      const tokenOf = (id) => scene.items.find((it) => it.k === 'token' && s.camp.keyOf(it) === id);
      const [by, to] = [e.by, e.to].map(tokenOf);
      if (e.kind === 'push' && to) stairs.push(to, e.m, by);
      senses.happened(e, id);
    }
    const stairs = K.createStairs(Object.assign({ // escada, elevador, queda e salto, no mapas-escadas.js
      bags, itemNow, halted, faces, publish, mayMove: (it) => reachable(it), toll: (id, metres) => assist.toll(id, metres), tell(kind, d) { if (signals) signals.tell(kind, d); }, markPart: (says, done) => markPart(says, (b) => { release(); done(b); })
    }, lent));
    const senses = K.createSenses(Object.assign({ itemNow, publish, bringIn, mayMove: (it) => reachable(it), tell(kind, d) { if (signals) signals.tell(kind, d); } }, lent)); // radares, barulho e quem se esconde, no mapas-sentidos.js
    const assist = K.createAssist(Object.assign({ stairs, itemNow, faces, bringIn, mayMove: (it) => reachable(it) }, lent)); // o Assistente de combate, no mapas-assistente.js
    const blips = senses.layer();
    canvas.after(blips.node);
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
    // Os botões embaixo do mapa que valem para tudo o que a pessoa mexe, e não para uma peça só. No celular, só o desenho
    function modeButton(look, name, says, fn) {
      const b = button(icon(look), 'mp-mode', fn);
      b.append(h('span', '', name));
      b.title = says;
      b.setAttribute('aria-label', name);
      return b;
    }
    const looseB = modeButton('loose', 'Movimento livre', 'Movimento livre: tudo o que você move para em qualquer lugar, sem encaixar na grade (.)', () => setLoose(!unlocked()));
    const holdB = s.gm && modeButton('lock', 'Travar objetos', 'Travar objetos: ' + taps(1) + ' só pega nos tokens, e ' + taps(2) + ' pegam o resto (,)', () => setGrab(grabs() === 'all' ? 'tokens' : 'all'));
    const zoom = h('div', 'mp-zoom', holdB, looseB, quickB(), iconButton('minus', 'Afastar', () => stepZoom(-1)), iconButton('fit', 'Ver o mapa todo (0)', () => fit()), iconButton('plus', 'Aproximar', () => stepZoom(1)));
    stage.append(options, feed, levels.node, zoom);
    const floats = K.createFloats({ // o menu em cima de uma peça e a janela do inventário dela, no mapas-flutuantes.js
      stage, box: onScreen, free: edges, lid, focus: () => canvas.focus({ preventScroll: true }), view: () => Object.assign({ f: floorId }, view),
      look({ x, y, s: scale, f }) { goFloor(f); Object.assign(view, { x, y, s: scale }); draw(); },
      bring(id) { const it = itemNow({ id }); if (it && sees(it)) centerOn(it); }
    });
    function pop(ids, name, node, closed) { // no celular a janela toma o lugar da gaveta, que volta quando a pessoa fecha a janela
      const had = !wide.matches && box.classList.contains('is-open');
      if (had) showDrawer(false);
      return floats.open(ids, name, node, (back) => { closed(); if (had && back) showDrawer(true); });
    }
    const grip = button('', 'mp-side__grip', () => showDrawer(false));
    grip.setAttribute('aria-label', 'Fechar a gaveta');
    const combat = s.camp ? h('div', 'mp-combat') : null; // os painéis da aba Combate: quem desenha é ela
    const box = h('div', 'mp-editor' + (s.camp ? ' mp-editor--camp' : ''), title, head, bar, stage, h('aside', 'mp-side', grip, sideTitle, sideTabs, body, combat, hand));
    if (s.camp) { stage.append(s.camp.top.node); combat.append(...[assist.panel()].filter(Boolean)); s.battle(combat); }

    // A barra: os ícones são sempre os mesmos, só muda qual está aberto
    const mains = MAINS.filter((m) => !(s.gm ? m.play : m.gm) && (!m.table || s.kind === 'table') && (!m.camp || s.camp)).map((m) => (m.tabs ? Object.assign({}, m, { tabs: m.tabs.filter(offered) }) : m));
    const iconOf = (id) => mains.find((m) => m.id === id || (m.tabs || []).some((t) => t.id === id)); // o ícone em que um painel mora
    const keyOf = (m) => m.key || (m.tabs ? keyOf(m.tabs[0]) : (toolsOf(m.id)[0] || {}).key);
    const titleOf = (m) => m.title + (keyOf(m) ? ' (' + keyOf(m) + ')' : '');
    const mainB = new Map(mains.map((m) => {
      const b = button(icon(m.look), 'mp-main', () => openMain(m.id));
      b.append(h('span', '', m.name));
      b.title = titleOf(m);
      return [m.id, b];
    }));
    bar.append(...mains.flatMap((m, i) => (i && mains[i - 1].set !== m.set ? [h('span', 'mp-mains__gap' + (m.set === EXTRAS ? ' mp-mains__gap--end' : '')), mainB.get(m.id)] : [mainB.get(m.id)])));
    function renderBar() {
      closeMenu();
      const at = iconOf(main);
      mainB.forEach((b, id) => b.setAttribute('aria-pressed', String(id === at.id)));
      if (!wide.matches) mainB.get(at.id).scrollIntoView({ block: 'nearest', inline: 'nearest' });
      sideTitle.textContent = at.title;
      renderTabs(at);
      if (combat) { combat.hidden = main !== 'fight'; body.hidden = !combat.hidden; }
      box.dataset.main = main;
      stage.dataset.tool = tool;
      if (tool !== 'select' && tool !== 'size') { hot = ''; canvas.style.cursor = ''; }
    }
    let tabsOf = null; // ícone cujas abas estão montadas
    function renderTabs(at) { // no topo do painel, no lugar do título. As abas são sempre as mesmas: só muda qual está aberta
      const tabs = (at.tabs || []).length > 1 ? at.tabs : [];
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
      if (tool === 'size') lookAtBlocks();
    }
    const lookAtBlocks = () => { resized(); blocks.open(); fit(); renderPanel(true); }; // a gaveta do celular acabou de mudar a área do mapa
    function setTool(id, inPanel) { // inPanel: escolhida no próprio painel, que continua aberto no celular
      if (id === 'gather') { gather(); return; }
      const t = TOOLS.find((x) => x.id === id);
      const came = main !== 'size';
      if (t) { main = t.in; lastTool[main] = id; }
      if (id === 'trace' && (opt.wall === EMPTY || ART.WALLS[opt.wall].leaves)) opt.wall = 'A'; // linha fina não apaga nem é de mata
      tool = id;
      stamp = null;
      if (id !== 'select') { selected = new Set(); stairs.cancel(); }
      if (!wide.matches && !inPanel) box.classList.remove('is-open');
      refresh();
      if (main === 'size' && came) lookAtBlocks();
    }
    function showDrawer(open) { // só no celular: no PC o painel está sempre à vista
      box.classList.toggle('is-open', open);
      refresh();
      resized(); // quem mexer na vista logo em seguida já conta com o tamanho novo
      if (tool === 'size' && !framed(blocks.now())) fit(blocks.now()); // as alças ficam à vista
      if (!open || !selected.size) return;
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
    const invite = s.kind === 'table' && !s.camp && button(s.id, 'mp-code', async () => {
      const link = location.href.split('#')[0] + '#/mapas/' + s.id;
      ctx.toast(await ctx.copyText(link) ? 'Convite copiado. Mande o link para o grupo.' : 'Código da mesa: ' + s.id);
    });
    if (invite) invite.title = 'Copiar o convite da mesa';
    head.append(...[!s.camp && iconButton('back', 'Voltar', () => ctx.go('mapas', s.kind === 'table' ? 'mesas' : '')), mapName, s.kind === 'map' && state, invite, s.mapsButton && s.mapsButton(), h('span', 'mp-gap'), showB, quickB(), undoB, redoB].filter(Boolean));
    function renderHead() {
      canvas.setAttribute('aria-label', 'Mapa ' + scene.name + ', andar ' + levelName());
      mapName.textContent = scene.name;
      undoB.disabled = !undo.length;
      redoB.disabled = !redo.length;
      looseB.hidden = !s.gm && !scene.grid.snap; // o mestre já deixou livre para todos
      looseB.setAttribute('aria-pressed', String(unlocked()));
      if (holdB) holdB.setAttribute('aria-pressed', String(grabs() !== 'all'));
      const { order } = floor();
      const party = s.gm && byToken() ? fog.seers() : [];
      const onTable = s.kind === 'table' && !party.length ? K.mainFloor(scene).order : null; // a altura que os jogadores veem
      const all = M.heights(scene);
      const markOf = (q) => { const names = party.filter((x) => q.floors.some((f) => f.id === x.it.f)).map((x) => x.name); return q.order === onTable ? 'Os jogadores estão vendo este andar' : names.length ? 'Aqui: ' + names.join(', ') : ''; };
      showB.hidden = !s.gm || onTable === null || onTable === order;
      levels.show(s.gm && all.length > 1 ? all.map((q) => ({ id: q.order, name: q.name, mark: markOf(q) })) : [], order);
    }

    /* ---------- 9. BARRA DO CELULAR E MENU ---------- */
    let menu = null; // menu de ações rápidas: { node, x, y }
    function closeMenu() { if (!menu) return false; menu.node.remove(); menu = null; return true; }
    function showMenu(sp, nodes, beside) {
      const node = h('div', 'mp-menu');
      node.setAttribute('role', 'group');
      node.setAttribute('aria-label', 'Ações rápidas');
      menu = { node, x: sp.x, y: sp.y };
      stage.append(node);
      fillMenu(nodes, beside);
      on(node, 'keydown', (e) => { const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!step) return; e.preventDefault(); e.stopPropagation(); const all = menuKeys(); all[(all.indexOf(document.activeElement) + step + all.length) % all.length].focus(); });
    }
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
      if (tool === 'crop') return [h('span', 'mp-opt', part.says), ghost('Cancelar', release)];
      const it = single();
      const one = it && M.defOf(it);
      const small = !wide.matches && stamp.build; // no celular, a planta tem mais botões e o nome dela não cabe
      const hides = s.gm && stamp.items && stamp.items.every(hiding.canHide); // uma peça pode entrar já oculta
      return [!small && h('strong', 'mp-opt', stamp.name), wide.matches && pullable() && h('span', 'mp-opt', 'Arraste para puxar em linha'), iconButton('rotate', 'Girar (X)', () => turnStamp(false)), iconButton('flip', 'Espelhar (Shift+X)', () => turnStamp(true)),
        wide.matches && it && sizeRow([it], sizeStamp),
        one && one.tints && it.k === 'obj' && swatches(one.tints, it.tint, (i) => { stamp.items = [Object.assign({}, single(), { tint: i })]; draw(); }),
        hides && check(wide.matches ? 'Oculto dos jogadores' : 'Oculto', Boolean(stamp.items[0].hidden), (v) => { stamp.items = stamp.items.map((it) => Object.assign({}, it, { hidden: v || undefined })); draw(); }),
        small && places && places.now() && ghost('Opções', () => showDrawer(true)),
        small && primary('Pôr aqui', () => drop()),
        small || (hides && !wide.matches) ? iconButton('close', 'Soltar', release) : ghost('Soltar', release)].filter(Boolean);
    }
    // Celular, com a gaveta fechada: as ferramentas do ícone, o que está escolhido (um toque abre as opções) e o que mais se usa
    function summary() {
      const now = (thumb, name) => { const b = button(thumb, 'mp-mat', () => showDrawer(true)); b.append(h('span', '', name), icon('up')); b.setAttribute('aria-label', name + '. Ver as opções'); return b; };
      const again = (fn) => () => { fn(); renderOptions(); draw(); };
      const one = selected.size === 1 && chosen()[0];
      if (main === 'fight' && chosen().every((it) => s.camp.has(it))) return s.camp.top.summary(() => showDrawer(true));
      if (selected.size) {
        return [h('strong', 'mp-opt', one ? nameOf(one) : ctx.plural(selected.size, 'item', 'itens')), chosen().some(turns) && iconButton('rotate', 'Girar', () => turnSelected(1, false)), chosen().some(turns) && iconButton('flip', 'Espelhar', () => turnSelected(0, true)),
          iconButton('copy', 'Duplicar', () => copies(chosen(), 1)), iconButton('trash', 'Apagar', removeSelected), ghost('Ajustar', () => { if (!vis.keeps(chosen())) main = 'move'; showDrawer(true); })].filter(Boolean);
      }
      if (storeys.tracing()) return [h('span', 'mp-opt', storeys.hint()), ghost(tool === 'struct' ? 'Cancelar' : 'Pronto', release)];
      const kinds = toolsOf(main).filter((t) => !t.loose);
      const list = kinds.length > 1 ? kinds.map((t) => iconButton(t.look || t.id, t.name, () => setTool(t.id), t.id === tool)) : [];
      if (main === 'ground') {
        list.push(now(matThumb(opt.mat), matName(opt.mat)), ...opt.recent.concat(EMPTY).filter((ch) => ch !== opt.mat).slice(-4).map((ch) => { const b = button(matThumb(ch), 'mp-ibtn', again(() => useMat(ch))); b.title = matName(ch); b.setAttribute('aria-label', matName(ch)); return b; }));
      } else if (main === 'walls') list.push(now(matThumb(opt.wall), matName(opt.wall)));
      else if (main === 'doors') list.push(now(K.pieceThumb(M.pieceItem(opt.door, true), 32), ART.DOORS[opt.door].name), h('span', 'mp-opt', ART.DOORS[opt.door].wall ? 'Toque numa parede' : 'Toque no chão'));
      else if (main === 'light') {
        const put = button(icon('light'), 'mp-mat', () => (tool === 'light' ? release() : setTool('light')));
        put.append(h('span', '', 'Pôr luz'));
        put.setAttribute('aria-pressed', String(tool === 'light'));
        list.push(put, ...(tool === 'light' ? Object.entries(LIGHTS).map(([name, color]) => dot(name, color, opt.light === color, again(() => { opt.light = color; }))) : []), ghost('Opções', () => showDrawer(true)));
      } else if (main === 'veiled') list.push(...hiding.summary());
      else if (main === 'draw') list.push(...(tool === 'pen' ? PENS.map((q) => dot(q.name, q.color, opt.pen.name === q.name, again(() => { opt.pen = Object.assign({}, q); }))) : []), ghost('Opções', () => showDrawer(true)));
      else if (main === 'floors') {
        const g = M.groupOf(scene, floor());
        list.push(now(planNow(floor(), g && M.areaOf(g.area).box), floor().name + (g ? ' · ' + g.name : '')), ghost('Contornar', () => setTool('struct')));
      } else if (main === 'fog') list.push(...vis.summary());
      else if (main === 'rise' || main === 'roofs') list.push(...heights.summary(main));
      else if (main === 'size') list.push(h('span', 'mp-opt', blocks.hint()), tool === 'size' ? ghost('Opções', () => showDrawer(true)) : ghost('Cancelar', () => setTool('size', true)));
      return list;
    }
    function renderOptions() {
      const phone = !wide.matches;
      refloat();
      const nodes = tool === 'stamp' || tool === 'crop' ? inHand() : phone && !box.classList.contains('is-open') ? summary() : [];
      options.replaceChildren(...(phone ? nodes : []));
      hand.replaceChildren(...(phone ? [] : nodes));
      [options, hand].forEach((el) => { el.hidden = !el.children.length; });
      putB.hidden = wide.matches && Boolean(stamp);
      const from = (stamp && stamp.from) || '';
      body.querySelectorAll('.mp-asset').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === from)));
    }
    /* O menu que flutua em cima da peça escolhida, com um clique do botão esquerdo ou um toque nela: o inventário, os radares e a lanterna,
       ocultar e mostrar, para quem mestra, e o caminho para as ações rápidas. Só tem menu a peça que abre alguma coisa */
    function floatTools(id) {
      const it = itemNow({ id });
      const tools = it ? bags.tools(it).concat(senses.tools(it)) : [];
      if (!tools.length) return [];
      const veil = { icon: it.hidden ? 'eyeoff' : 'eye', text: it.hidden ? 'Mostrar aos jogadores' : 'Ocultar dos jogadores', on: Boolean(it.hidden), fn: () => change([it], { hidden: !it.hidden }) };
      const lock = { icon: it.pin ? 'lock' : 'unlock', text: it.pin ? 'Destravar' : 'Travar', on: Boolean(it.pin), fn: () => setPin(!it.pin) };
      return tools.concat(s.gm ? [veil, lock] : [], { icon: 'more', text: 'Mais ações', fn: () => openActs(id) });
    }
    function refloat() { // ele fecha quando a peça deixa de ser a escolhida, e acompanha o que muda nela
      const id = floats.over();
      if (!id) return;
      if (K.pressed()) { K.soon(refloat); return; } // alguém está no meio de um clique
      const it = tool === 'select' && selected.size === 1 && selected.has(id) && itemNow({ id });
      if (it) floats.show(id, nameOf(it), () => floatTools(id)); else floats.hide();
    }
    function openActs(id) { // as ações rápidas ao lado da peça
      const q = onScreen(id);
      if (!q) return;
      showMenu({ x: q.r + 10, y: q.t }, quickActs(id), wide.matches && chosen());
      if (menu) Object.assign(menu, { x: menu.node.offsetLeft, y: menu.node.offsetTop }); // e a volta de um quadro é para o mesmo lugar
    }
    // Botão direito, ou o dedo parado em cima de uma peça: as ações rápidas dela. sp: onde o menu abre, em pixels do mapa
    function openMenu(sp, p) {
      floats.clear();
      const hit = heldAt(p) || pick(p);
      if (hit && !selected.has(hit.id)) { selected = new Set([hit.id]); tool = 'select'; main = 'move'; refresh(); }
      const ground = [
        signals && menuItem('Apontar para todos', () => signals.ping(p)),
        signals && s.gm && menuItem('Reunir a vista aqui', () => { lookAt(p); gather(p); }),
        ...senses.ground(p).concat(s.gm && (!hit || held(hit)) ? vis.ground(p) : []).map(([text, fn]) => menuItem(text, fn)),
        clipboard.length > 0 && menuItem('Colar aqui', () => { carryItems(clipboard, { once: true, turned: true }); drop(p); }),
        !hit && ruleItem(factAt(p)[1])
      ].filter(Boolean);
      if (hit || ground.length) showMenu(sp, hit ? quickActs(hit.id, held(hit) ? ground : []) : ground);
    }
    const ruleItem = (does) => { const name = F.ruleIn(does); return name && menuItem('Regra: ' + name, () => { ctx.openTerm(name); }); }; // a regra do livro do que está ali
    const menuItem = (text, fn, red) => button(text, 'mp-menu__item' + (red ? ' mp-menu__item--danger' : ''), () => { closeMenu(); return fn(); });
    function asSeen(it) { // o token de uma ficha ou de alguém da arena, com o retrato e a cor que ele mostra no mapa
      const { img, color } = links.who(it) || {};
      return Object.assign({}, it, img && { img }, color && { color });
    }
    function quickActs(id, ground) { // id: a peça em que a pessoa abriu o menu. ground: se ela tem trava, o que dá para fazer no lugar em que ela está
      const hit = scene.items.find((it) => it.id === id);
      const items = chosen();
      if (!hit || !items.length) return []; // outra pessoa acabou de tirar
      const one = items.length === 1;
      const d = one && M.defOf(hit);
      const hidden = items.every((it) => it.hidden);
      const again = () => fillMenu(quickActs(id, ground));
      const states = s.gm && hit.k === 'door' && d && d.states ? Object.entries(d.states).filter(([state]) => state !== hit.state) : [];
      const more = (text, fn) => { const b = button(text, 'mp-menu__item mp-menu__item--more', fn); b.append(icon('right')); return b; };
      return [
        ...(one ? bags.acts(hit).concat(stairs.acts(hit), senses.tools(hit).map((x) => [x.text, x.fn]), assist.acts(hit)).map(([text, fn]) => menuItem(text, fn)) : []),
        one && senses.more(hit).length > 0 && more('Percepção', () => fillMenu([backTo(again, 'Percepção'), ...senses.more(itemNow(hit) || hit).map(([text, fn]) => menuItem(text, fn))])),
        sizeRow(items, (i) => { change(chosen(), (it) => fitted(it, K.sizesOf(it)[i].patch)); again(); }),
        ...states.map(([state, text]) => menuItem('Deixar ' + text.toLowerCase(), () => change([hit], { state }))),
        one && signals && menuItem('Apontar para todos', () => signals.ping(middle(hit))),
        one && (hit.k === 'light' || (d && d.light) || hit.plug) && menuItem(hit.plug ? (hit.off ? 'Ligar ' : 'Desligar ') + hit.plug : hit.off ? 'Acender' : 'Apagar a luz', () => light(hit)),
        items.some(turns) && menuItem(hit.k === 'token' && one ? 'Virar' : 'Girar 90°', () => turnSelected(1, false)),
        items.some(turns) && !(one && K.resizes(hit)) && menuItem('Espelhar', () => turnSelected(0, true)),
        one && turns(hit) && K.resizes(hit) && more('Direção', () => openForm(again, 'Direção', K.turnForm)),
        one && hit.k === 'token' && heights.mayFly(hit) && more('Altura', () => openForm(again, 'Altura', heights.form)),
        (s.gm || scene.grid.snap) && looseItem(items),
        ...(s.gm ? lockItems(items) : []),
        menuItem('Duplicar', () => copies(chosen(), 1)),
        menuItem('Copiar', copySelected),
        layerActs(again).length > 1 && more('Camadas', () => openLayers(again)),
        s.gm && !items.every((it) => it.k === 'area') && menuItem(hidden ? 'Mostrar aos jogadores' : 'Ocultar dos jogadores', () => change(chosen(), { hidden: !hidden || undefined })),
        one && s.gm && hit.k === 'token' && fog.on() && vis.watchers(hit).map((text) => h('p', 'mp-menu__note', text))[0],
        one && ['obj', 'token'].includes(hit.k) && M.isSprite(hit) && (M.worn(hit) === hit || links.wears(hit)) && menuItem('Editar desenho', () => redrawPiece(hit)),
        menuItem('Guardar na biblioteca', saveToLibrary),
        one && hit.k === 'obj' && ruleItem(F.effectsOf(hit)),
        !items.every((it) => ['light', 'entry', 'wall', 'area'].includes(it.k)) && menuItem('Baixar imagem', () => K.takePieces(chosen().map(asSeen), one ? nameOf(hit) : scene.name)),
        ground && ground.length > 0 && more('Neste lugar', () => fillMenu([backTo(again, 'Neste lugar'), ...ground])),
        menuItem('Apagar', removeSelected, true)
      ].filter(Boolean);
    }
    // A trava da peça e, se quem segura é a camada em que ela está, a da camada
    function lockItems(items) {
      const l = layer(items[0].l);
      const shut = l && l.locked && items.every((it) => it.l === l.id);
      const all = items.every((it) => it.pin);
      return [(all || !shut) && menuItem(all ? 'Destravar' : 'Travar', () => setPin(!all)), shut && menuItem('Destravar a camada ' + l.name, () => setScene({ layers: scene.layers.map((q) => (q.id === l.id ? Object.assign({}, q, { locked: false }) : q)) }))].filter(Boolean);
    }
    function setPin(on2) { // travada, a peça sai da seleção: o próximo clique nela já não pega
      const items = chosen();
      const many = items.length > 1;
      if (on2) selected = new Set();
      change(items, { pin: on2 || undefined });
      ctx.toast(on2 ? (many ? 'Peças travadas. Só ' : 'Peça travada. Só ') + taps(2) + (many ? ' pegam cada uma de novo.' : ' pegam ela de novo.') : many ? 'Peças destravadas.' : 'Peça destravada.');
      if (on2) showSelected();
    }
    // O que um clique pega: tudo, só os tokens ou só a camada marcada
    function setGrab(what) {
      onlyLayer = what === 'layer';
      if (onlyLayer && !layer(layerId)) layerId = ((chosen()[0] && layer(chosen()[0].l)) || layer('cena') || scene.layers[0]).id;
      if (!onlyLayer) tokensOnly.set(what === 'tokens');
      selected = new Set(chosen().filter((it) => !held(it)).map((it) => it.id));
      const one = taps(1).replace('u', 'U');
      ctx.toast(what === 'all' ? 'Objetos destravados: ' + taps(1) + ' pega qualquer peça.' : one + ' só pega ' + (onlyLayer ? 'no que está em ' + layer(layerId).name : 'nos tokens') + '. Para o resto, ' + taps(2) + '.');
      renderHead();
      refresh();
    }
    function mark(id) { // a camada que recebe as peças novas; sem id, nenhuma
      layerId = id;
      if (!id) onlyLayer = false;
      selected = new Set(chosen().filter((it) => !held(it)).map((it) => it.id));
      renderHead();
      refresh();
    }
    // Só esta peça fica livre da grade. Com o movimento livre ligado todas já ficam, e o que falta é alinhar
    const looseItem = (items) => (items.every((it) => it.k === 'area') ? null
      : items.every((it) => it.loose) ? menuItem('Prender na grade', () => setFree(false)) : unlocked() ? menuItem('Alinhar à grade', () => change(chosen().filter((it) => it.k !== 'area'), seated)) : menuItem('Soltar da grade', () => setFree(true)));
    function setFree(on2) {
      const items = chosen().filter((it) => it.k !== 'area');
      change(items, on2 ? { loose: true } : seated);
      if (on2) ctx.toast(items.length > 1 ? 'Estas peças agora param em qualquer lugar.' : 'Esta peça agora para em qualquer lugar.');
    }
    // Um quadro que se abre dentro do menu, com o caminho de volta. Ele fica aberto e mostra o que mudou a cada toque
    function backTo(goBack, name) {
      const b = button(icon('left'), 'mp-menu__item mp-menu__back', goBack);
      b.append(name);
      return b;
    }
    const layerActs = (goBack) => (chosen().length ? [backTo(goBack, 'Camadas'), ...pile.view(chosen(), () => openLayers(goBack))] : []); // em cima ou embaixo de quê
    const openLayers = (goBack) => fillMenu(layerActs(goBack), chosen());
    function openForm(goBack, name, form) { // form(peça, o): o mesmo do painel
      const [one] = chosen();
      const tools = one && Object.assign(formTools(one), { change(patch) { change([one], patch); K.soon(() => openForm(goBack, name, form)); } });
      fillMenu(one ? [backTo(goBack, name), ...form(one, tools)] : [], chosen());
    }
    /* Tamanho com um toque só. Várias de uma vez, só se todas contam do mesmo jeito: em casas (tokens e imagens) ou em vezes (as do Acervo).
       set(i): o que fazer com a escolha, um número da lista do K.sizesOf */
    function sizeRow(items, set) {
      const kind = (it) => (it.k === 'token' ? 1 : M.defOf(it) ? 2 : 3);
      if (!items.every((it) => K.resizes(it) && kind(it) === kind(items[0]))) return null;
      const all = items.map(K.sizesOf);
      return h('div', 'mp-menu__sizes', h('span', '', 'Tamanho'), ...all[0].map((x, i) => {
        const b = button(x.text, 'mp-menu__size', () => set(i));
        b.title = items.length > 1 ? x.text : x.name + (x.side > 1 ? ' casas' : ' casa');
        b.setAttribute('aria-label', 'Tamanho ' + b.title);
        b.setAttribute('aria-pressed', String(all.every((list) => list[i].on)));
        return b;
      }));
    }

    /* ---------- 10. PEÇAS, LUGARES E BUSCA RÁPIDA ----------
       Os painéis Objetos, Tokens, Itens e Prontos e a busca rápida mostram os mesmos registros. take() diz o que cada um faz no mapa. */
    const PLACES = ['gerador', 'construcao', 'exemplo'];
    const BUILDER = ['porta', 'piso', 'parede'].concat(PLACES); // só quem mestra constrói
    const allowed = (list) => (s.gm ? list : list.filter((x) => !BUILDER.includes(x.type)));
    // Imagem do aparelho vira token ou objeto e fica na mão. files e at: arquivos soltos em cima do mapa, e onde
    async function bring(kind, files, at) {
      const made = await K.bringImages({ kind, files, ok: 'Pôr no mapa' });
      if (!made || !box.isConnected) return;
      relist();
      if (made.length === 1) carryItems([made[0].data], { once: true }); else carrySpread(made.map((a) => M.structureFrom([Object.assign({ x: 0, y: 0 }, a.data)])));
      if (at) drop(at);
    }
    const bringButton = (kind) => { const b = button(icon('image'), 'btn btn--ghost btn--sm mp-bringb', () => bring(kind)); b.append('Trazer imagem do aparelho'); return b; };
    const drawButton = (kind) => { const b = button(icon('sprite'), 'btn btn--ghost btn--sm mp-bringb', () => sketch({ kind, ask: true })); b.append('Desenhar'); return b; };
    const entryPoint = () => ({ k: 'entry', name: 'Entrada' });
    const OWN = [F.record('outro', 'outro:imagem', 'Trazer imagem do aparelho', { icon: 'image', tags: ['foto figura arquivo token objeto sprite png resolução importar exportar enviar upload'], says: 'Vira token ou objeto', act: () => bring('token') }),
      F.record('outro', 'outro:desenho', 'Desenhar', { icon: 'sprite', tags: ['editor de sprites pixel art desenho criar novo token objeto peça piso chão parede boneco png'], says: 'Abre o Editor de sprites', act: () => sketch({ kind: 'obj', ask: true }) })]
      .concat(s.gm ? F.record('outro', 'outro:entrada', 'Ponto de entrada', { tags: ['marca chegada grupo'], says: 'Só quem mestra vê', item: entryPoint }) : []);
    const ready = () => allowed(F.acervo()); // o que não precisa ser buscado
    const dataOf = (x) => (x.asset ? x.asset.data : x.item());
    const isSet = (x) => Boolean(x.asset && x.asset.kind === 'set');
    const fits = (x) => Boolean(x.item || x.asset) && !PLACES.includes(x.type) && !x.door && !x.mat; // dá para arrastar e pôr junto com outras
    function take(x, once) {
      if (x.type === 'comando') return x.act();
      bank.use(x.id);
      if (x.act) return x.act();
      const there = x.type === 'personagem' && scene.items.find((it) => it.char === x.char.id);
      if (there) { ctx.toast(x.name + ' já está no mapa.'); return showItem(there.id); }
      if (x.card) return ctx.go('mapas', 'mapa/' + x.card.id);
      if (PLACES.includes(x.type)) { openMain('build', true); return places.pick(x.asset ? 'minha:' + x.asset.id : x.def.id); }
      if (x.door) { useDoor(x.door); return setTool('door'); }
      if (x.mat) { if (x.type === 'parede') opt.wall = x.mat; else useMat(x.mat); return setTool(x.type === 'parede' ? 'wall' : 'paint'); }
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

    // Os painéis Objetos, Tokens e Itens. Cada um nasce na primeira vez que a pessoa abre a aba. names: os blocos da lista, na ordem de place
    const shelves = {};
    const SHELF = {
      lib: { hint: 'Buscar objeto', types: ['objeto', 'luz', 'conjunto'], names: ['Usados há pouco', 'Da campanha', 'Biblioteca e packs', 'Acervo'], sources: [] },
      people: { hint: 'Buscar token', extra: s.gm && [button('Ponto de entrada', 'link-btn', () => carryItems([entryPoint()], { once: true }))], types: ['personagem', 'token'], names: ['Usados há pouco', 'Da campanha', 'Seus', 'Tokens do Vortex', 'Do banco'],
        sources: [{ when: 'now', get: people }, { when: 'use', get: F.creatures }] },
      goods: { hint: 'Buscar item da Oficina', types: ['item'], names: ['Usados há pouco', 'Da campanha', 'Seus', 'Itens do Vortex', 'Do banco'], sources: [{ when: 'now', get: F.officialItems }, { when: 'now', get: F.bankItems }] }
    };
    // Os personagens: numa campanha, primeiro os dela, que para o mestre são os de todos
    async function people() {
      const own = await F.characters();
      if (!s.camp) return own;
      const group = s.camp.records();
      groupNow = group.map((x) => x.id).join();
      return group.concat(own.filter((x) => !group.some((q) => q.id === x.id)));
    }
    let groupNow = ''; // de quem são os personagens que a lista já mostra
    function shelf(id) {
      if (shelves[id]) return shelves[id];
      const { hint, extra, types, names, sources } = SHELF[id];
      const used = new Map(); // o que já foi usado sobe para o começo da lista, mas só na próxima vez que o mapa abrir
      bank.recents().slice(0, 12).forEach((x, i) => used.set(x, i));
      const place = (x) => (x.camp ? 1 : used.has(x.id) ? 0 : x.src === 'Oficial' ? 3 : x.src === 'Do banco' ? 4 : 2);
      const mine = (list) => list.filter((x) => types.includes(x.type));
      shelves[id] = F.panel({
        hint, extra, empty: 'Nada aqui ainda.', types,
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

    /* O Editor de sprites (mapas-editor-sprites.js) abre por cima do mapa. O que a pessoa desenha vai para a biblioteca e volta na mão: o piso e a
       parede, já escolhidos; a peça e o token, no ponteiro. from: a letra que o desenho pode trocar no mapa */
    function sketch(o) {
      K.openSprites(Object.assign({
        kinds: s.gm ? ['obj', 'token', 'floor', 'wall'] : ['obj', 'token'], whole: 'Pôr no mapa',
        done(made, picks) {
          relist();
          if (!box.isConnected) return; // o mapa fechou enquanto a pessoa desenhava
          if (made.kind !== 'floor' && made.kind !== 'wall') { carryItems([made.data], { name: made.name, from: 'meu:' + made.asset }); return; }
          const ch = letterOf(made.art);
          if (picks.swap) swapMat(o.from, ch);
          holdMat(made.kind === 'wall', ch);
        }
      }, o));
    }
    let mats = null; // os pisos e as paredes da biblioteca e dos packs, pela letra. Só são lidos quando um painel precisa
    function readMats() {
      mats = mats || new Map();
      F.library().then((list) => {
        mats = new Map(list.filter((x) => x.mat).map((x) => [x.mat, x]));
        if (!off.signal.aborted && ['ground', 'walls', 'size', 'move'].includes(main)) renderPanel();
      }).catch(report);
    }
    function ownMats(wall) { // as letras: os da biblioteca e, depois deles, os que só este mapa tem
      if (!mats) readMats();
      const used = scene.floors.flatMap((f) => Array.from(lettersIn(f.rows))).concat(scene.items.filter((it) => it.k === 'wall' && it.art).map(matOf));
      return Array.from(new Set(Array.from(mats.keys()).concat(used))).filter((ch) => M.isWall(ch) === wall);
    }
    function relist() { // algo mudou na biblioteca
      Object.values(shelves).forEach((x) => x.again());
      if (mats) readMats();
    }
    function holdMat(wall, ch) { // continua a ferramenta que estava na mão, se ela pinta com ele
      if (wall) opt.wall = ch; else useMat(ch);
      if (main !== (wall ? 'walls' : 'ground')) setTool(wall ? 'wall' : 'paint'); else renderPanel(true);
      chose();
    }
    // Um material no lugar de outro, no mapa inteiro. O andar travado fica como está
    function swapMat(from, to) {
      commit(scene.floors.filter((f) => !f.locked && f.rows.some((line) => line.includes(from))).map((f) => floorOp(f, { rows: f.rows.map((line) => line.split(from).join(to)) }))
        .concat(scene.items.filter((it) => it.k === 'wall' && !onShutFloor(it) && matOf(it) === from).map((it) => itemOp(it, traced(to)))));
    }
    // O material da vez vai para a tela de desenho: o da pessoa muda, e o do Acervo serve de molde para um novo
    function redrawMat(ch) {
      const x = mats.get(ch);
      const used = scene.floors.some((f) => f.rows.some((line) => line.includes(ch))) || scene.items.some((it) => it.k === 'wall' && matOf(it) === ch);
      sketch(Object.assign({ kinds: [M.isWall(ch) ? 'wall' : 'floor'], from: ch, checks: used && [{ id: 'swap', text: 'Trocar também o que já está no mapa', on: Boolean(artOf(ch)) }] },
        x && (!x.pack || x.pack.mine) ? { asset: x.asset, pack: x.pack } : { mat: ch }));
    }
    // A peça ou o token vai para a tela de desenho, e só o desenho dele muda. O nome acompanha quando era o mesmo do desenho
    function redrawPiece(raw) {
      const it = M.worn(raw);
      const look = (x) => [x.k, x.a, x.look, x.dye || {}, x.tint, x.seed, x.w, x.h, x.scale, x.size, (x.art || {}).px];
      const twins = scene.items.filter((x) => x.id !== it.id && !x.char && reachable(x) && same(look(x), look(it)));
      const title = (it.art && it.art.name) || it.name;
      K.openSprites({
        item: it, kinds: [it.k], ok: 'Mudar no mapa',
        checks: [twins.length > 0 && { id: 'twins', text: 'Mudar também ' + (it.k === 'token' ? ctx.plural(twins.length, 'token igual', 'tokens iguais') : ctx.plural(twins.length, 'peça igual', 'peças iguais')), on: Boolean(it.art) },
          { id: 'keep', text: 'Guardar também na biblioteca', on: true }].filter(Boolean),
        async save(made, picks) {
          const there = () => box.isConnected && itemNow(it);
          if (picks.keep || !there()) { // se a peça saiu do mapa enquanto a pessoa desenhava, o desenho não se perde
            const old = it.art && (await bank.assets()).find((a) => a.kind === it.k && a.data.art && a.data.art.px === it.art.px);
            await K.intoLibrary(Object.assign({}, made, old && { asset: old.id, name: made.name === title ? old.name : made.name }));
            relist();
          }
          if (!there()) return;
          commit([it].concat(picks.twins ? twins : []).map(itemNow).filter(Boolean).map((now) => {
            const next = K.redrawn(now, made.data);
            if (now.char || now.foe || now.name !== title) next.name = now.name;
            return { t: 'item', id: now.id, before: now, after: Object.assign(next, fitted(now, now.k === 'token' ? { size: next.size } : { w: next.w, h: next.h })) };
          }));
          if (M.worn(itemNow(it)) !== itemNow(it)) links.wear(itemNow(it), Object.assign({ look: '', dye: {} }, made.data)); // a aparência é da ficha: vale em todos os mapas
        }
      });
    }

    // O painel Prontos: a lista de lugares e, com um escolhido, as opções dele. A planta fica na mão, em cima do mapa
    let places = null;
    function openPlaces() {
      if (places) return places;
      const crop = button('Guardar parte do mapa', 'link-btn', () => markPart('Arraste em volta da parte que você quer guardar.', keepBuilding));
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

    // A pessoa marca um retângulo no mapa, e done(caixa) diz o que fazer com ele
    let part = { says: '', done() {} };
    function markPart(says, done) {
      part = { says, done };
      stamp = null;
      tool = 'crop';
      showDrawer(false);
    }
    function openQuick(mode, text) {
      if (document.querySelector('dialog[open], .mp-sprites')) return;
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
      const many = M.blocksOf(scene).length > 1;
      const seen = (it) => !K.isMark(it) && (s.gm || (inView(it) && !it.hidden && !(layer(it.l) || {}).hidden && !['light', 'entry', 'wall'].includes(it.k) && !M.looksWall(it, false)));
      const kindOf = (it) => (it.k === 'token' ? (it.char ? 'personagem' : 'token') : it.k === 'light' || (M.defOf(it) || {}).light ? 'luz' : it.k === 'door' ? 'porta' : it.k !== 'obj' ? 'outro' : it.item ? 'item' : 'objeto');
      return scene.items.filter(seen).map((it) => {
        const b = M.boundsOf(it);
        const [x, y] = [b.x + b.w / 2, b.y + b.h / 2];
        const d = M.defOf(it);
        const place = floorBy(it.f);
        const near = M.blockAt(scene, Math.floor(x), Math.floor(y)) || M.framesOf(scene)[0]; // as casas contam do canto do bloco
        const rec = F.record(kindOf(it), 'aqui:' + it.id, nameOf(it), {
          tags: [d && d.name, d && d.words, it.cat], text: it.note || '', item: () => it, act: () => showItem(it.id),
          says: [scene.floors.length > 1 && place && place.name, place && (M.groupOf(scene, place) || {}).name, many && near.name, 'casa ' + (Math.floor(x) - near.x + 1) + ', ' + (Math.floor(y) - near.y + 1), it.hidden && 'oculto'].filter(Boolean).join(' · ')
        });
        return { rec, far: (place ? Math.abs(place.order - floor().order) : 0) * 1e4 + Math.hypot(x - mid.x, y - mid.y) };
      }).sort((a, b) => a.far - b.far).map((x) => x.rec);
    }
    function centerOn(it) { // a vista vai até a peça, perto o bastante para o dedo acertar nela, e um anel mostra qual é
      if (s.gm) goFloor(it.f);
      lookAt(middle(it));
      flash(it);
    }
    const middle = (it) => { const b = M.boundsOf(it); return { x: b.x + b.w / 2, y: b.y + b.h / 2 }; };
    function lookAt(p, order) { // order: a altura, para quem pode trocar de andar
      if (s.gm && order !== undefined && order !== floor().order && M.heights(scene).some((q) => q.order === order)) goHeight(order);
      const close = STEPS.find((z) => (z * ART.SIDE) / ratioNow() >= (wide.matches ? 24 : 32));
      view.s = Math.max(view.s, (close * ART.SIDE) / ratioNow());
      view.x = canvas.clientWidth / 2 - p.x * view.s;
      view.y = canvas.clientHeight / 2 - p.y * view.s;
      draw();
    }
    // Reunir a vista: o meio desta tela vira o meio da tela de todos. Quem está arrastando algo termina antes
    function gather(p) {
      signals.gather(p || center());
      ctx.toast('A tela de todos veio para cá.');
    }
    function gathered(p, order) {
      if (off.signal.aborted) return;
      if (gesture) { setTimeout(gathered, 300, p, order); return; }
      lookAt(p, order);
      ctx.toast('O mestre trouxe a sua tela para cá.');
    }
    const flash = (it) => { found = { it, until: performance.now() + FOUND_FOR }; draw(); };
    function showItem(id) { // leva a vista até a peça e marca ela
      const it = scene.items.find((x) => x.id === id);
      if (!it) throw fail('Essa peça já não está no mapa.');
      if (main !== 'fight') setTool('select');
      centerOn(it);
      if (reachable(it)) { selected = new Set([id]); showSelected(); }
    }
    // Escolhe uma peça sem trocar de painel e leva a vista até ela. Sem id, não fica nada escolhido
    function choose(id, near) { // near: a vista vai até a peça, mesmo que ela já apareça
      const it = id && itemNow({ id });
      if (id && !it) throw fail('Essa peça já não está no mapa.');
      if (it) goFloor(it.f);
      stamp = null;
      tool = 'select';
      selected = new Set(it ? [id] : []);
      if (it && (near || !framed(M.boundsOf(it)))) lookAt(middle(it));
      if (it) flash(it);
      refresh();
    }
    // Uma área que acabou de ser marcada entra no mapa já escolhida, para a pessoa ajustar
    function place(it) {
      const made = fresh(it, topZ());
      commit([newOp(made)]);
      if (!itemNow(made)) return; // passou do limite
      tool = 'select';
      selected = new Set([made.id]);
      showSelected();
      if (!wide.matches && ['pass', 'text', 'reveal'].includes(made.t)) showDrawer(true); // estas não fazem nada sem uma escolha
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
      if (s.kind === 'table' && s.gm && order !== K.mainFloor(scene).order && !byToken()) list.push(['Mostrar este andar aos jogadores', 'mesa', () => setScene({ shown: floorId }), 'eye']);
      const still = !K.motion.on();
      list.push([still ? 'Ligar as animações' : 'Parar as animações', 'mexer movimento água fogo neon telas', () => { setMotion(still); ctx.toast(still ? 'Animações ligadas neste aparelho.' : 'Animações paradas neste aparelho.'); }, still ? 'eye' : 'eyeoff']);
      if (s.gm || scene.grid.snap) list.push([unlocked() ? 'Voltar a encaixar na grade' : 'Ligar o movimento livre', 'movimento livre grade grid solto mover peça objeto token encaixe casas', () => setLoose(!unlocked()), 'loose']);
      list.push(['Ver o mapa todo', 'enquadrar zoom afastar', () => fit(), 'fit'], ['Procurar neste mapa', 'achar localizar onde está', () => K.soon(() => openQuick('aqui')), 'search']);
      TOOLS.filter((t) => offered(t) && !t.needs).forEach((t) => list.push([t.name, 'ferramenta', () => setTool(t.id), t.look || t.id]));
      mains.filter((m) => !m.tabs && toolsOf(m.id).every((t) => t.loose)).forEach((m) => list.push(['Abrir ' + m.title.toLowerCase(), 'painel opções', () => openMain(m.id, true), m.look]));
      list.push(['Desfazer', 'voltar', back, 'undo'], ['Refazer', '', forth, 'redo']);
      if (s.gm) {
        const { grid } = scene;
        const { tabs } = iconOf('where');
        list.push(
          ...tabs.map((t) => [t.title, 'inventário inventários mochila baú recipiente procurar rastrear dono trocas histórico', () => openMain(t.id, true), t.look]),
          ...iconOf('fog').tabs.map((t) => ['Visibilidade: ' + t.name, 'abrir painel opções fog névoa luz escuridão ocultos jogadores', () => openMain(t.id, true), t.look]),
          ['Pôr itens da Oficina', 'loot chão largar arma equipamento munição', () => openMain('goods', true), 'bag'],
          [grid.show ? 'Esconder a grade' : 'Mostrar a grade', 'casas quadrados', () => setScene({ grid: Object.assign({}, scene.grid, { show: !scene.grid.show }) }), 'room'],
          ...assist.commands(), ...vis.commands(), ...hiding.commands(), ...heights.commands(), ...blocks.commands(),
          ['Novo andar', 'criar piso subir em cima', () => storeys.add(1), 'up'], ['Novo subsolo', 'criar porão andar descer embaixo', () => storeys.add(-1), 'down'], ['Trazer um mapa salvo', 'juntar somar', bringMap, 'map'],
          s.kind === 'table' ? ['Salvar como mapa', 'guardar copiar', () => saveAsMap(), 'map'] : ['Abrir mesa com este mapa', 'jogar jogadores', () => openAsTable(), 'people'], ['Baixar imagem', 'exportar png foto bloco', blocks.download, 'image']
        );
        if (!s.camp) list.push(['Levar para a campanha', 'jogar mestre grupo', toCampaign, 'fight']);
        if (s.kind === 'map' && !scene.credit) list.push(['Publicar este mapa', 'compartilhar online atualizar publicado', async () => K.publish(s.id, await readyCopy(), { go: showLeft, done: () => renderPanel() }), 'people']);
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
      if (storeys.dragging() || (layering && layering.dragging()) || (settling && !force)) { stale = true; return; } // trocar a lista agora soltaria o andar ou a camada que está na mão
      if (!force && K.pressed()) { stale = true; freshen(); return; } // o que chega dos outros espera o clique terminar
      if (!force && body.contains(document.activeElement) && document.activeElement.matches('input:not([type="checkbox"]), textarea, select')) { stale = true; return; } // não troca o campo no meio da digitação
      stale = false;
      if (shown) scrolls[shown] = body.scrollTop;
      const at = tool === 'block' ? tool : main === 'fog' ? 'fog/' + vis.part() : main; // as opções de um bloco novo tomam o lugar do painel, e começam do alto
      const stay = tool !== 'block' || at === shown;
      shown = at;
      refill(body, PANEL[main]().filter(Boolean));
      body.scrollTop = (stay && scrolls[at]) || 0;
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
        if (!t.once) b.setAttribute('aria-pressed', String(t.id === tool));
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
    const plans = new Map(); // plantas pequenas, refeitas só quando muda o que elas mostram
    // area: só este pedaço, { x, y, w, h } em casas; sem ele, todos os blocos. spot: um nome para cada lugar do painel em que a mesma planta aparece
    function planNow(f, area, spot) {
      const { x, y, w, h: hh } = area || M.extentOf(scene);
      const key = [f.id, spot, x, y, w, hh].join();
      const items = scene.items.filter((it) => it.f === f.id && it.k === 'obj');
      const old = plans.get(key);
      if (old && old.rows === f.rows && old.items.length === items.length && old.items.every((it, i) => it === items[i])) return old.node;
      const all = area ? [] : M.blocksOf(scene);
      const node = K.planOf(f.rows, items, { x, y, w, h: hh }, all.length > 1 ? all : []);
      if (plans.size > 90) plans.clear();
      plans.set(key, { rows: f.rows, items, node });
      return node;
    }

    // O que o formulário de uma peça precisa, em qualquer painel em que ele apareça
    const formTools = (one) => ({
      change: (patch) => change([one], patch), preview: (patch) => { lift.set(one.id, Object.assign({}, one, lift.get(one.id), patch)); draw(); }, roll: publish, links, link, bags,
      camp: s.camp && s.camp.form(one), fit: fitted, unit: scene.grid.unit, areas, vis: s.gm && vis, heights, stairs, senses, assist,
      sprite: () => redrawPiece(one), walls: one.k === 'wall' ? ownMats(true) : []
    });
    // Embaixo dos materiais do Acervo, os que a pessoa desenhou
    function drawnMats(wall, now) {
      const own = ownMats(wall);
      return group('Desenhos', h('div', 'mp-drawn', own.length > 0 && tiles(own.map(matTile), now, (ch) => holdMat(wall, ch)),
        h('div', 'mp-two', drawButton(wall ? 'wall' : 'floor'), now !== EMPTY && ghost(artOf(now) ? 'Editar desenho' : 'Usar como molde', () => redrawMat(now)))));
    }
    const endRow = (more) => h('div', 'mp-row mp-row--btns', ghost('Duplicar', () => copies(chosen(), 1)), more, danger('Apagar', removeSelected));

    const PANEL = {
      fight: () => [], // o conteúdo está em combat
      where: () => [tracker.open('where')],
      moves: () => [tracker.open('moves')],
      own: () => [tracker.open('own')],
      move() {
        const items = chosen();
        if (!items.length) {
          if (tool === 'measure') return [ways('move'), h('p', 'block__hint', 'Arraste de um ponto a outro do mapa.'), signals && check('O grupo vê a medida', sharing, (v) => { sharing = v; })];
          if (tool === 'point') return [ways('move'), h('p', 'block__hint', 'Toque num lugar, e ele pisca na tela de todos. Em Selecionar, segurar parado no chão faz o mesmo.')];
          return [ways('move'), h('p', 'empty', 'Clique num item do mapa para mexer nele.'), !s.gm && h('p', 'block__hint', 'Você move os tokens aliados e tudo o que você mesmo puser no mapa. Toque numa porta, num recipiente ou num item do chão para usar, com o seu token ao lado. Um toque no seu token mostra um menu em cima dele, com o inventário.'),
            !wide.matches && h('p', 'block__hint', 'Segure o dedo numa peça para ver o que dá para fazer com ela.'),
            wide.matches && h('div', 'mp-keys', h('h3', 'mp-sub', 'Atalhos'), h('p', 'block__hint', 'Roda do mouse aproxima. Botão direito arrastado, botão do meio ou Espaço move a vista. Botão direito numa peça mostra o que dá para fazer com ela. Shift soma à seleção e deixa a parede reta. Alt, no meio de um arrasto, troca entre encaixar na grade e andar livre, e a tecla . (ponto) liga o movimento livre para tudo.' + (s.gm ? ' A tecla , (vírgula) trava os objetos: um clique só pega nos tokens, e dois cliques pegam o resto.' : '')), h('p', 'block__hint', 'X gira, Shift+X espelha, setas andam uma casa, Enter põe a peça que está no ponteiro, Ctrl+Z desfaz, Ctrl+C e Ctrl+V copiam, Ctrl+D duplica, Delete apaga, Esc solta tudo. A tecla / abre a busca rápida e Ctrl+F procura neste mapa.' + (s.gm ? ' Um clique num token ou num objeto mostra um menu em cima dele, com o inventário. Dois cliques já abrem o inventário, abrem uma porta ou acendem uma luz. Page Up e Page Down trocam de andar.' : '')))];
        }
        const one = items.length === 1 ? items[0] : null;
        const parts = [ways('move'), !(one && (links.who(one) || {}).name) && h('h3', 'mp-panel__title', one ? nameOf(one) : ctx.plural(items.length, 'item', 'itens'))]; // a ficha ligada já traz o nome
        if (one) parts.push(...itemForm(one, formTools(one)), ...(one.k !== 'token' ? [] : s.gm ? vis.watchers(one) : one.hidden ? ['Só você e quem mestra veem este token.'] : []).map((text) => h('p', 'block__hint', text))); else parts.push(row(ghost('Girar 90°', () => turnSelected(1, false)), ghost('Espelhar', () => turnSelected(0, true))));
        const order = pile.view(items, () => renderPanel(true));
        if (order.length) parts.push(h('h4', 'mp-sub', 'Camadas'), ...order);
        if (s.gm) {
          const homes = scene.floors.filter((f) => items.every((it) => it.f === f.id || M.inScope(scene, f, Math.floor(it.x), Math.floor(it.y)))).reverse(); // onde tudo isso cabe
          parts.push(homes.length > 1 && field('Andar', select(homes.map((f) => [f.id, floorTitle(f)]), items[0].f, (v) => change(items, { f: v }))),
            !items.every((it) => it.k === 'area') && check('Solta da grade', items.every((it) => it.loose || it.k === 'area'), setFree),
            check('Com trava: só ' + taps(2) + ' pegam', items.every((it) => it.pin), setPin),
            !items.every((it) => it.k === 'area') && check('Oculto dos jogadores', items.every((it) => it.hidden), (v) => change(items, { hidden: v || undefined })));
        }
        parts.push(endRow(!items.some((it) => it.k === 'area') && ghost('Guardar na biblioteca', saveToLibrary)));
        return parts;
      },
      ground() {
        return [
          ways('ground'),
          tool === 'paint' && group('Tamanho do pincel', tiles([1, 2, 3, 5, 7].map((n) => ({ id: n, name: n + ' × ' + n, thumb: () => brushThumb(n) })), opt.brush, (n) => { opt.brush = n; draw(); }, 'mp-tiles--five')),
          group('Material', tiles(matTiles(ART.FLOORS), opt.mat, (ch) => holdMat(false, ch))),
          drawnMats(false, opt.mat),
          group('Parede em volta', tiles([{ id: '', name: 'Nenhuma', thumb: () => h('span', 'mp-thumb', icon('close')) }].concat(Object.keys(ART.WALLS).concat(ownMats(true)).map(matTile)), opt.around, (ch) => { opt.around = ch; }), 'O chão que você pintar já ganha parede na borda.')
        ];
      },
      walls() {
        const thin = tool === 'trace';
        return [
          ways('walls'),
          group('Material', tiles(matTiles(ART.WALLS).filter((x) => !thin || (x.id !== EMPTY && !ART.WALLS[x.id].leaves)), opt.wall, (ch) => holdMat(true, ch))),
          drawnMats(true, opt.wall),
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
        h('div', 'mp-makes', drawButton('obj'), bringButton('obj')),
        shelf('lib').node,
        wide.matches && h('p', 'block__hint', 'Escolha uma peça e clique no mapa quantas vezes quiser, ou arraste. X gira, Esc solta. A tecla / procura em tudo.')
      ],
      people: () => [h('div', 'mp-makes', drawButton('token'), bringButton('token')), shelf('people').node, s.gm && h('p', 'block__hint', 'O ponto de entrada marca por onde o grupo chega. Só quem mestra vê.')],
      goods: () => [shelf('goods').node, h('p', 'block__hint', 'Escolha um item e ponha no mapa quantas vezes quiser. Na mesa, quem joga pega do chão. Para pôr dentro de um baú, abra o inventário dele no mapa.')],
      light() {
        const kinds = new Map(F.acervo().filter((x) => x.type === 'luz').map((x) => [x.id, x]));
        const on = tool === 'light';
        const way = (look, name, active, fn) => { const b = button(icon(look), 'mp-way', fn); b.append(h('span', '', name)); b.setAttribute('aria-pressed', String(active)); return b; };
        return vis.lights([
          h('div', 'mp-ways', way('select', 'Selecionar', !on, release), way('light', 'Pôr luz', on, () => setTool('light', true))),
          h('p', 'block__hint', on ? 'Toque no mapa para pôr a luz.' : 'Toque numa luz do mapa para mudar o que ela faz. Pôr luz, ou uma cor, põe outra.'),
          group('Cor da luz nova', dots(LIGHTS, opt.light, (v) => { opt.light = v; if (!on) setTool('light', true); })),
          field('Alcance: ' + metresOf(opt.radius), slider(opt.radius, 1, 20, 0.5, () => {}, (v) => { opt.radius = v; })),
          group('Luminárias', tiles(Array.from(kinds.values()).map((x) => ({ id: x.id, name: x.name, thumb: () => F.thumbOf(x, 40) })), (stamp && stamp.from) || '', (id) => take(kinds.get(id))))
        ]);
      },
      veiled: () => hiding.panel(),
      build: () => [openPlaces().node],
      draw() {
        const pen = tool === 'pen';
        if (tool === 'flash') return [ways('draw'), h('p', 'block__hint', 'Desenhe à vontade: todos veem, e some em 5 segundos. Nada fica no mapa.')];
        return [
          ways('draw'),
          pen && group('Tipo de traço', tiles(PENS.map((q) => ({ id: q.name, name: q.name, thumb: () => strokeThumb(q) })), opt.pen.name, (name) => { opt.pen = Object.assign({}, PENS.find((q) => q.name === name)); renderPanel(true); }, 'mp-tiles--three')),
          pen ? row(field('Cor', colorInput(opt.pen.color, (v) => { opt.pen = Object.assign({}, opt.pen, { name: '', color: v }); })), field('Espessura', slider(opt.pen.width, 0.05, 3, 0.05, () => {}, (v) => { opt.pen = Object.assign({}, opt.pen, { name: '', width: v }); })))
            : group('Cor', dots(SHAPES, opt.shape, (v) => { opt.shape = v; })),
          h('p', 'block__hint', pen ? 'Segure e arraste para desenhar.' : 'Arraste de um canto a outro. Serve para marcar áreas, alcances e zonas de efeito.')
        ];
      },
      floors: () => storeys.panel(),
      size: () => blocks.panel(),
      fog: () => vis.panel(),
      rise: () => heights.panel('rise'),
      roofs: () => heights.panel('roofs'),
      layers: () => layering.panel(),
      map() {
        const emojis = scene.items.filter((it) => M.fromEmoji(it));
        return [
          field('Nome do mapa', textInput(scene.name, (v) => { if (v) setScene({ name: v }); })),
          segmented('Onde não há chão', [['', 'Escuro'], ['stars', 'Estrelas']], scene.back || '', (v) => setScene({ back: v })),
          ...gridForm(),
          ...(s.kind === 'table' ? playRules() : []),
          h('h3', 'mp-sub', 'Neste aparelho'),
          check('Animar água, fogo, neon e telas', K.motion.on(), setMotion),
          check('Movimento livre para tudo', K.freeMove.on(), setLoose),
          h('h3', 'mp-sub', s.kind === 'table' ? 'Mesa' : 'Usar o mapa'),
          h('div', 'mp-form',
            emojis.length > 0 && primary('Trocar ' + ctx.plural(emojis.length, 'emoji', 'emojis') + ' por pixel art', () => change(emojis, (it) => Object.assign(M.fromEmoji(it), { emoji: undefined }))),
            s.kind === 'table' ? ghost('Salvar como mapa', () => saveAsMap()) : primary('Abrir mesa com este mapa', () => openAsTable()),
            !s.camp && ghost('Levar para a campanha', toCampaign),
            h('div', 'mp-two', ghost('Trazer um mapa salvo', bringMap), ghost('Baixar imagem', blocks.download))),
          ...(s.kind === 'map' ? [h('h3', 'mp-sub', 'Mapas publicados'), K.postBox({ id: s.id, credit: scene.credit, copy: readyCopy, go: showLeft })] : [])
        ];
      },
      dice() {
        const inp = textInput('', null, { placeholder: 'Ex.: 2d6+3', max: 60 });
        inp.setAttribute('aria-label', 'Dados para rolar');
        const throwDice = (text) => { const r = M.rollDice(text); if (!r) throw fail('Não entendi. Escreva como 2d6+3.'); return publish({ expr: text, label: text, detail: r.detail, total: r.total, flag: '' }); };
        const form = h('form', 'mp-row mp-dice', inp, h('button', 'btn btn--primary btn--sm', 'Rolar'));
        form.addEventListener('submit', (ev) => { ev.preventDefault(); run(throwDice)(inp.value); });
        return [form, h('div', 'mp-row mp-row--btns', ...['2d6', 'd4', 'd6', 'd8', 'd10', 'd12', 'd20', 'd100'].map((d) => ghost(d, () => throwDice(d)))),
          rolls && rolls.length ? h('ul', 'mp-rolls', ...rolls.map((r) => rollRow(r, 'li'))) : h('p', 'empty', 'As rolagens de todos aparecem aqui. Para testes com atributo e perícia, selecione um token.')];
      }
    };
    // Um pedaço de grade como opção de um quadro. more: o que muda nela · mark(c): o que vai por cima, a contar de um cruzamento, em 3 casas por tall
    function gridThumb(more, mark, cell = 18, tall = 2) {
      const cv = h('canvas', 'mp-thumb');
      const [w, hh] = [64, 36]; // pixels
      cv.width = w * 2;
      cv.height = hh * 2;
      const c = cv.getContext('2d');
      const grid = Object.assign({ type: 'square', color: css('--nevoa-2', '#9db2c1') }, more);
      c.scale(cell * 2, cell * 2);
      c.translate(w / cell / 2 - 1.5, (hh / cell - tall) / 2);
      M.strokeGrid(c, grid, M.gridPath(grid.type, [[-4, -4, 9, 9]], [0, 0], 1, Boolean(grid.line)), 1, 0.9, 1 / cell);
      if (mark) mark(c);
      return cv;
    }
    // A grade do mapa, igual para todos
    function gridForm() {
      const g = scene.grid;
      const hex = M.isHex(g);
      const set = (patch) => setScene({ grid: Object.assign({}, scene.grid, patch) });
      const accent = css('--ambar', '#f0b85a');
      const crate = (x, y) => (c) => { c.fillStyle = accent; c.fillRect(x + 0.08, y + 0.08, 0.84, 0.84); };
      const counts = (list) => (c) => { c.fillStyle = accent; c.font = '700 0.8px Figtree, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; list.forEach((n, i) => c.fillText(n, i + 0.5, i + 0.55)); }; // o número que cada passo na diagonal soma
      return [
        h('h3', 'mp-sub', 'Grade'),
        check('Mostrar a grade', g.show, (show) => set({ show })),
        group('Formato', tiles([['square', 'Quadrada'], ['hex', 'Hexágono em pé'], ['hexv', 'Hexágono deitado']].map(([id, name]) => ({ id, name, thumb: () => gridThumb({ type: id }) })), g.type,
          (type) => { const b = M.framesOf(scene)[0]; set({ type, at: type === 'square' ? undefined : [b.x, b.y] }); }, 'mp-tiles--three')), // os hexágonos contam do canto do primeiro bloco
        group('Linha', tiles([['', 'Contínua'], ['dash', 'Tracejada'], ['dot', 'Pontilhada'], ['cross', 'Só os cantos']].map(([id, name]) => ({ id, name, thumb: () => gridThumb({ type: g.type, line: id, thick: g.thick }) })), g.line || '', (line) => set({ line: line || undefined }), 'mp-tiles--four')),
        segmented('Grossura', [[1, 'Fina'], [2, 'Média'], [3, 'Grossa']], g.thick || 1, (n) => set({ thick: n > 1 ? n : undefined })),
        !hex && segmented('Uma linha a cada', [[0.5, '½ casa'], [1, '1'], [2, '2'], [3, '3'], [5, '5 casas']], g.every || 1, (n) => set({ every: n === 1 ? undefined : n })),
        row(field('Cor', colorInput(g.color, (color) => set({ color }))), field('Metros por casa', numberInput(g.unit || 1.5, 0.1, 1000, 0.1, (unit) => set({ unit })))),
        field('Força das linhas', slider(g.alpha, 0.05, 1, 0.05, live('grid', (v) => Object.assign({}, g, { alpha: v })), (alpha) => set({ alpha }))),
        group('Onde as peças param', tiles([[1, 'Casa inteira', 0, 0], [0.5, 'Meia casa', 0.5, 0], [0.25, 'Um quarto', 0.75, 0.25], [0, 'Livre', 1.31, 0.62]].filter(([id]) => !hex || !(id % 1)).map(([id, name, x, y]) => ({ id, name, thumb: () => gridThumb({ type: g.type }, crate(x, y)) })), !g.snap ? 0 : (!hex && g.step) || 1,
          (n) => set({ snap: n > 0, step: n > 0 && n < 1 ? n : undefined }), hex ? 'mp-tiles--two' : 'mp-tiles--four'), 'Vale para todos neste mapa. Os tokens ficam sempre em casas inteiras, a não ser em Livre. O botão Movimento livre, embaixo do mapa, solta tudo só para você.'),
        !hex && group('Andar na diagonal', tiles([['', '1 casa', [1, 2, 3]], ['alt', '1 casa, depois 2', [1, 3, 4]], ['line', 'Linha reta', [1, 3, 4]], ['sum', '2 casas', [2, 4, 6]]].map(([id, name, list]) => ({ id, name, thumb: () => gridThumb({}, counts(list), 12, 3) })), g.diag || '', (diag) => set({ diag: diag || undefined }), 'mp-tiles--four'), 'Como a régua, o alcance e o deslocamento contam as casas.')
      ].filter(Boolean);
    }
    // Numa mesa: o que quem joga pode fazer sem pedir
    function playRules() {
      const now = Object.assign({ use: true, near: true }, scene.play);
      const set = (patch) => setScene({ play: Object.assign({}, scene.play, patch) });
      return [
        h('h3', 'mp-sub', 'Quem joga'),
        h('div', 'mp-checks', check('Abre portas e recipientes e pega itens do chão', now.use, (use) => set({ use })), check('Só o que está ao lado do próprio token', now.near, (near) => set({ near })),
          check('Muda a altura do próprio token, para voar', Boolean(now.fly), (fly) => set({ fly })), s.camp && check('Em combate, anda só na própria vez', Boolean(now.turn), (turn) => set({ turn })))
      ];
    }
    const rollRow = (r, tag) => h(tag, 'mp-roll' + (r.flag ? ' mp-roll--' + r.flag : ''), h('b', 'mp-roll__total', r.act ? '✓' : String(r.total)), h('span', 'mp-roll__text', h('strong', '', [r.who || r.by, r.label].filter(Boolean).join(': ')), h('small', '', (r.who ? r.by + ' · ' : '') + r.detail)));
    function publish(r, who, it) { // it: o token de quem rolou
      if (s.roll) return s.roll(r, (it && it.mask) || who, it);
      bubble(Object.assign({ who: who || '', by: ctx.profile().name || 'Você' }, r)); // mapa sem mesa: só quem rolou vê
      return null;
    }
    function bubble(r) { // o que a rolagem causou fica no fim do texto: no aviso, que é curto, vem primeiro
      const says = (r.detail || '').split(' · ');
      announce(rollRow(Object.assign({}, r, { detail: says.slice(-1).concat(says.slice(0, -1)).join(' · ') }), 'div'));
    }
    function announce(el) { // um aviso no canto do mapa, que some sozinho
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
      const cut = K.splitMarks(scene, area); // de uma regra de parede, só o pedaço que está ali
      const floors = M.heights(scene).filter((q) => pile || v.all || q.order === base).map(({ order, floors: all }) => {
        const parts = pile ? all.filter((f) => f.g === pile.id || (order === base && !f.g)) : M.stackOf(scene, order).filter((f) => f.order === order);
        if (!parts.length) return null;
        const seenB = (it, x, y) => inside(x, y) && !parts.slice(parts.findIndex((f) => f.id === it.f) + 1).some((f) => M.covers(scene, f, x, y));
        const items = M.sortedItems(cut, parts.map((f) => f.id)).filter((it) => it.k !== 'token' && it.t !== 'blip' && !K.MARKS.includes(it.t)).flatMap((it) => piecesIn([it], (x, y) => seenB(it, x, y))[0]);
        const got = M.reframe({ rows: M.within(M.emptyRows(cols, rows), M.overlay(parts.map((f) => f.rows)), inside), items }, area.w, area.h, -area.x, -area.y);
        const { name } = M.raise(parts[0], order - base);
        return { name, level: order - base, tall: parts[0].tall, rows: got.rows, items: got.items.map((x) => M.slimItem(x, ['id', 'f', 'l', 'z', 'by', 'hidden', 'pin', 'on', 'ride', 'to', 'fired', 'shut', 'saw', 'told', 'wait', 'walk'])) };
      }).filter((f) => f && (!f.level || f.items.length || M.paintedIn(f.rows))).sort((a, b) => Boolean(a.level) - Boolean(b.level)); // o de entrada vem primeiro
      if (!floors.some((f) => f.items.length || M.paintedIn(f.rows))) throw fail('Essa parte do mapa está vazia.');
      const data = { dark: scene.dark, back: scene.back || '', floors, sources: scene.sources };
      const look = K.sceneFrom(v.name, Object.assign({}, data, { floors: floors.map((f) => Object.assign({}, f, { items: f.items.map((o) => M.fullItem(o, {})) })) }));
      await bank.saveAsset({ kind: 'build', name: v.name, folder: v.folder, thumb: K.sceneThumb(look), data });
      if (places) places.again();
      ctx.toast(v.name + ' está no fim da lista de lugares e em Salvos, na página Novo mapa.');
      release();
    }
    function saveToLibrary() {
      const items = chosen().map((it) => Object.assign({}, it, K.keptLook(it)));
      const single = items.length === 1 && (items[0].k === 'token' || items[0].k === 'obj') ? items[0] : null;
      return ask('Guardar na biblioteca', [{ key: 'name', label: 'Nome', value: single ? nameOf(single) : 'Conjunto', required: true }, { key: 'folder', label: 'Pasta', value: '' }], 'Guardar').then(async (v) => {
        if (!v) return;
        const data = single ? Object.assign(M.structureFrom([single]).items[0], { name: v.name }) : M.structureFrom(items);
        if (single) { delete data.x; delete data.y; delete data.z; delete data.by; }
        await bank.saveAsset(await K.withThumb({ kind: single ? single.k : 'set', name: v.name, folder: v.folder, data }));
        relist();
        ctx.toast(v.name + ' está na sua biblioteca.');
      });
    }
    // Uma cópia do mapa fora do espaço de trabalho, numa moldura justa: ele todo ou só um bloco
    function smallCopy(b) {
      const sc = b ? M.cropScene(K.splitMarks(scene, b), b) : M.trim(scene);
      return B.clone(Object.assign(K.settingsOf(sc), { v: 2, floors: sc.floors, items: sc.items.filter((it) => it.t !== 'blip') }, b && { name: (scene.name + ' - ' + b.name).slice(0, 80) }));
    }
    const readyCopy = async () => { if (s.flush) await s.flush(); return smallCopy(); }; // o mapa todo, já salvo
    async function openAsTable(b) { await s.flush(); return K.createTable(smallCopy(b)); }
    const toCampaign = () => K.toCampaign(scene.name, readyCopy);
    function showLeft(x) { // algo que ficou de fora do mapa publicado: a peça, ou o andar em que está o fundo, o piso ou a parede
      if (!wide.matches) showDrawer(false);
      if (x.id) showItem(x.id); else { goFloor(x.f); fit(); }
    }
    async function saveAsMap(b) {
      const copy = smallCopy(b);
      const v = await ask('Salvar como mapa', [{ key: 'name', label: 'Nome', value: copy.name, required: true }]);
      if (!v) return;
      await K.storeScene(bank, {}, Object.assign(copy, { name: v.name }));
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
        const tight = K.tightOn(from);
        if (!tight) throw fail(from.name + ' está vazio.');
        const own = M.blocksOf(from).map((b) => Object.assign(M.shiftBox(b, tight.dx, tight.dy), { name: (b.frame && b.frame.name) || from.name })); // cada bloco dele chega com o nome e, se for o caso, escondido
        carry({ build: { name: from.name }, scene: Object.assign(from, K.framedAs(from, tight), { blocks: own }), name: from.name });
        return;
      }
      const first = M.framesOf(scene)[0];
      const far = M.tidy(from, [first.x, first.y]).scene; // já no espaço de trabalho, com o canto no do primeiro bloco
      const [ids, piles] = [new Map(from.floors.map((f) => [f.id, B.newId()])), new Map(from.groups.map((g) => [g.id, B.newId()]))];
      const now = new Map(from.items.map((it) => [it.id, B.newId()])); // as peças também mudam de id: o que aponta para elas vai junto
      const tied = (it) => Object.assign({}, it.on && { on: now.get(it.on) }, it.shut && { shut: it.shut.map((id) => now.get(id)) }, it.to && it.to.f && { to: Object.assign({}, it.to, { f: ids.get(it.to.f) }) });
      const next = {
        floors: far.floors.map((f) => Object.assign({}, f, { id: ids.get(f.id), ox: floor().ox, oy: floor().oy }, f.g && { g: piles.get(f.g) })),
        groups: far.groups.map((g) => Object.assign({}, g, { id: piles.get(g.id) })),
        items: A.regroup(far.items.map((it) => Object.assign({}, it, { id: now.get(it.id), f: ids.get(it.f), by: s.me }, it.k !== 'token' && tied(it))), B.newId)
      };
      const entry = ids.get(K.mainFloor(from).id);
      if (v.mode === 'swap') save(Object.assign(next, { layers: from.layers, dark: from.dark, back: from.back || '', grid: far.grid, blocks: far.blocks, shown: entry, sources: M.sourcesOf(from.sources), credit: from.credit, fog: from.fog }), [fog.cutOp([0, 0, M.SPACE, M.SPACE].join())]);
      else save(Object.assign(onTop(next, from), { sources: M.sourcesOf(scene.sources, from.sources) }));
      goFloor(entry);
      fit();
    }
    // Os andares de outro mapa em cima dos deste. O que passar da moldura aumenta o bloco
    function onTop(add, from) {
      const whole = (list) => list.filter((f) => !f.g).map((f) => f.order);
      const up2 = Math.max(...whole(scene.floors)) + 1 - Math.min(...whole(add.floors));
      const groups = add.groups.map((g) => Object.assign({}, g, { base: (g.base || 0) + up2 }));
      const floors = add.floors.filter((f) => !f.g || f.order + up2 > groups.find((g) => g.id === f.g).base).map((f) => M.raise(f, f.order + up2)); // em cima do Térreo não há subsolo
      if (scene.floors.length + floors.length > M.MAX_FLOORS) throw fail('Um mapa vai até ' + M.MAX_FLOORS + ' andares, somando os das estruturas.');
      if (floors.length < add.floors.length) ctx.toast('O subsolo ficou de fora: ele só cabe embaixo do Térreo.');
      const got = M.tidy({ floors: scene.floors.concat(floors), groups: scene.groups.concat(groups), items: scene.items.concat(add.items.filter((it) => floors.some((f) => f.id === it.f))) }).scene;
      return { floors: got.floors, groups: got.groups, items: got.items, layers: scene.layers.concat(from.layers.filter((l) => !layer(l.id))) };
    }

    /* ---------- 13. LIGAÇÕES ---------- */
    let dragged = null; // resultado da Busca arrastado para o mapa
    let wheel = 0; // quanto a roda já andou desde o último degrau de zoom
    ['pointerdown', 'pointermove'].forEach((type) => on(canvas, type, (ev) => { alt = ev.altKey; }, { capture: true }));
    on(canvas, 'pointerdown', run(down)); // andar travado ou oculto vira aviso
    on(canvas, 'pointermove', move);
    on(canvas, 'pointerup', up);
    on(canvas, 'pointercancel', up);
    on(canvas, 'touchend', (ev) => { if (tapped) ev.preventDefault(); tapped = false; }, { passive: false }); // a janela que o toque abriu não pode receber o clique que vem logo depois dele
    on(canvas, 'pointerleave', (ev) => { hover = null; hot = ''; if (stamp && !stamp.build && ev.pointerType === 'mouse') stamp.at = null; draw(); });
    on(canvas, 'contextmenu', (ev) => ev.preventDefault());
    on(canvas, 'touchmove', (ev) => { if (ev.cancelable) ev.preventDefault(); }, { passive: false }); // sem isto, o navegador segue o embalo do dedo e engole o toque que vem logo depois, num botão
    on(canvas, 'wheel', (ev) => {
      ev.preventDefault();
      wheel += ev.deltaY * (ev.deltaMode ? 30 : 1) * (ev.ctrlKey ? 6 : 1); // ctrlKey: pinça no touchpad
      if (Math.abs(wheel) < 50) return;
      const p = screenPoint(ev);
      stepZoom(wheel < 0 ? 1 : -1, p.x, p.y);
      wheel = 0;
    }, { passive: false });
    on(box, 'wheel', (ev) => { // a roda do mouse corre as fileiras que passam da largura
      const line = ev.target.closest && ev.target.closest('.mp-opts, .mp-mains');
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
    on(document, 'keyup', (ev) => { if (ev.key === 'Alt') setAlt(ev, false); if (ev.key === ' ') { space = false; stage.classList.remove('is-pan'); } });
    on(document, 'pointerdown', (ev) => { rest(); if (menu && !menu.node.contains(ev.target)) closeMenu(); if (!ev.target.closest('.mp-float')) floats.hide(); }, { capture: true });
    on(wide, 'change', () => showDrawer(false));

    (s.mount || root).replaceChildren(box);
    ctx.fullScreen(true);
    settle();
    refresh();
    let last = null; // tamanho anterior da área: ao mudar (gaveta do celular, janela), o centro da vista continua no centro. No começo, mostra o mapa inteiro, a não ser que a vista já tenha ido até uma peça
    function resized() {
      const now = { w: canvas.clientWidth, h: canvas.clientHeight };
      if (!now.w || (last && last.w === now.w && last.h === now.h)) return;
      if (last) { view.x += (now.w - last.w) / 2; view.y += (now.h - last.h) / 2; paint(); } else if (!found) fit(firstView());
      last = now;
    }
    function firstView() { // quem vê pela névoa começa no que conhece; os outros, no mapa inteiro
      const b = eyes() && fog.knownBox(eyes(), floor().order);
      return b ? { x: b.x - 2, y: b.y - 2, w: b.w + 4, h: b.h + 4 } : M.viewOf(scene);
    }
    const watchSize = new ResizeObserver(() => {
      if (s.camp) stage.style.setProperty('--top', lid() + 'px'); // o que está em cima do mapa empurra a barra do celular
      if (!canvas.clientWidth) floats.clear(); // a pessoa foi para outra aba da campanha
      resized();
    });
    watchSize.observe(canvas);
    if (s.camp) watchSize.observe(s.camp.top.node);

    const api = {
      draw,
      status(text) { state.textContent = text; state.classList.toggle('is-quiet', text === 'Salvo' || text === 'Alterado'); },
      stamp(build) { carry({ build, name: build.name }); },
      sync(next) {
        const was = scene.dark;
        scene = next;
        settle();
        ease(was);
      },
      // Para a aba Mapa de uma campanha
      scene: () => scene,
      change,
      sees,
      spots: (it) => s.gm || !eyes() || fog.sees(it, eyes(), 1) || across(it), // ou, de um token, ao menos o vulto
      assist,
      turned() { areas.turn(); senses.turn(); assist.turned(); }, // a vez passou, ou a rodada
      bringIn,
      drop(it) { if (itemNow(it)) commit([itemOp(itemNow(it), null)], true); }, // o token foi para outro mapa
      flash(it, bring) { // bring: se a peça está fora da vista, a tela vai até ela
        if (!api.sees(it)) return;
        resized();
        if (bring && !gesture && !framed(M.boundsOf(it))) centerOn(it); else flash(it);
      },
      changed() { // algum lutador mudou
        draw();
        senses.look();
        restock();
        refloat();
        if (byName()) renderPanel(); else if (main === 'fight') renderOptions();
        if (shelves.people && s.camp.records().map((x) => x.id).join() !== groupNow) shelves.people.again();
      },
      // quiet: no celular a gaveta fica fechada. force: mesmo com a pessoa no meio de alguma coisa
      open(id, quiet, force) {
        if (quiet && !force && (stamp || gesture || main === id || !['select', 'pan'].includes(tool))) return;
        if (quiet && !wide.matches) { main = id; tool = 'select'; box.classList.remove('is-open'); refresh(); } else if (main !== id) openMain(id, true);
      },
      show(id, quiet) { // quiet: sem escolher a peça
        if (!wide.matches && box.classList.contains('is-open')) showDrawer(false);
        const it = itemNow({ id });
        if (it && quiet) centerOn(it); else showItem(id);
      },
      carry(it, name) { carryItems([it], { name, once: true }); },
      // Põe tokens nas casas livres em volta de um dos pontos (doors) ou, sem nenhum, do meio da tela
      put(items, doors) {
        if (!items.length) return;
        const from = doors[0] || center();
        const spots = freeCells(from, items.length);
        const keep = selected;
        addItems(items.map((it, i) => Object.assign({}, it, spots[i])), true);
        selected = keep;
        refresh();
        if (doors.length) centerOn(doors[0]);
      },
      rolls(list) {
        if (rolls) {
          const seen = new Set(rolls.map((r) => r.id));
          list.filter((r) => !seen.has(r.id) && r.at > Date.now() - 60000).reverse().forEach((r) => { bubble(r); if (s.gm && s.camp && r.event) run(happened)(r.event, r.id); });
        }
        rolls = list;
        if (main === 'dice') renderPanel();
      },
      moves: tracker.moves, // chegaram linhas do histórico dos inventários
      destroy() { rest(); off.abort(); clearTimeout(late); hideFact(); floats.clear(); watchSize.disconnect(); tracker.destroy(); bags.destroy(); links.destroy(); fog.destroy(); stairs.cancel(); senses.destroy(); areas.destroy(); vis.destroy(); if (signals) signals.destroy(); K.editors.delete(api); s.close(); }
    };
    K.editors.add(api);
    return api;
  }

  K.createEditor = createEditor;
})();
