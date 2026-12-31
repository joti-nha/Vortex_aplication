/* =====================================================================
   VORTEX | mapas-visibilidade.js
   O ícone Visibilidade, de quem mestra. A aba Névoa liga e tira a névoa e tem oito partes: Modo, Pincéis, Paredes e portas, Visão e sentidos,
   Áreas, Aparência, Memória e Prévia. A aba Luz tem as luzes e a escuridão do mapa. Também ficam aqui o Ver como e as opções de visão, de luz,
   de porta e de parede de uma peça só, que aparecem nestas abas e no painel da própria peça. A terceira aba, Ocultos, é do mapas-ocultos.js.

   As contas estão em mapas-visao.js; a névoa, em mapas-nevoa.js; as áreas, em mapas-areas.js; e o que se desenha no mapa, em mapas-pinceis.js.
   Índice: 1 Nomes e desenhos · 2 Regras e luzes · 3 Ver como · 4 Opções de uma peça · 5 As partes · 6 Painel, celular e Busca rápida
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const B = window.VORTEX_MAPAS_BANCO;
  const V = window.VORTEX_MAPAS_VISAO;
  const K = window.VORTEX_MAPAS.kit;
  const { ctx, h, icon, button, iconButton, ghost, primary, danger, field, group, row, check, segmented, slider, tiles, numberInput, textInput, colorInput, swatches, select, fail } = K;

  /* ---------- 1. NOMES E DESENHOS ---------- */
  const PARTS = [
    { id: 'mode', icon: 'fog', name: 'Modo' }, { id: 'brush', icon: 'paint', name: 'Pincéis' }, { id: 'walls', icon: 'door', name: 'Paredes e portas' },
    { id: 'eyes', icon: 'eye', name: 'Visão e sentidos' }, { id: 'areas', icon: 'zone', name: 'Áreas' }, { id: 'look', icon: 'image', name: 'Aparência' },
    { id: 'memory', icon: 'clock', name: 'Memória' }, { id: 'view', icon: 'people', name: 'Prévia' }
  ];
  // A planta dos desenhos: 16 × 9 casas, uma sala de cada lado de uma parede, uma porta aberta no meio, o herói na esquerda e um inimigo na direita
  const PLAN = { cols: 16, rows: 9, side: 8, wall: 8, door: 4, hero: [3, 4], foe: [12, 2] };
  const solid = (x, y) => !x || !y || x === PLAN.cols - 1 || y === PLAN.rows - 1 || (x === PLAN.wall && y !== PLAN.door);
  const inView = (x, y) => x <= PLAN.wall || Math.abs(y - PLAN.door) <= (x - PLAN.wall) / 4;
  // known(x, y): como cada casa aparece, 2 em cor, 1 em cinza, 0 no escuro. dark: a força da noite, com uma luz em volta do herói
  function planThumb(known, dark) {
    const { cols, rows, side } = PLAN;
    const cv = h('canvas', 'mp-thumb');
    cv.width = cols * side;
    cv.height = rows * side;
    const c = cv.getContext('2d');
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const [color, grey] = solid(x, y) ? ['#d3dae4', '#5d6571'] : x === PLAN.wall ? ['#f0b85a', '#6d727b'] : (x + y) % 2 ? ['#8d755a', '#333942'] : ['#80694f', '#2d333c'];
        const v = known(x, y);
        c.fillStyle = v === 2 ? color : v ? grey : (x + y) % 3 ? '#0a0e16' : '#151d2a';
        c.fillRect(x * side, y * side, side, side);
      }
    }
    const mark = ([x, y], color) => { c.fillStyle = color; c.beginPath(); c.arc((x + 0.5) * side, (y + 0.5) * side, side * 0.62, 0, 7); c.fill(); c.strokeStyle = '#0a0e16'; c.lineWidth = 1.5; c.stroke(); };
    if (known(...PLAN.foe) === 2) mark(PLAN.foe, '#ff6b57');
    if (dark) {
      const [x, y] = PLAN.hero.map((v) => (v + 0.5) * side);
      const night = c.createRadialGradient(x, y, 8, x, y, 46);
      night.addColorStop(0, 'rgba(4, 7, 14, 0)');
      night.addColorStop(1, 'rgba(4, 7, 14, ' + dark * 0.94 + ')');
      c.fillStyle = night;
      c.fillRect(0, 0, cv.width, cv.height);
    }
    mark(PLAN.hero, '#63d6e8');
    return cv;
  }
  const whole = () => 2;
  const leftRoom = (x) => (x <= PLAN.wall ? 2 : 0);
  const now = (x, y) => (inView(x, y) ? 2 : 0);
  const explored = (x, y) => (inView(x, y) ? 2 : x < 13 ? 1 : 0);
  const MODES = {
    manual: { name: 'Manual', short: 'Manual', known: leftRoom, says: 'Só aparece de onde você tirou a névoa com os pincéis. Boa para imagem de fundo sem paredes e cena guiada.' },
    tokens: { name: 'Visão dos tokens', short: 'Só a visão', known: now, says: 'Cada um vê só o que o token dele enxerga agora, sem memória. Boa para terror e perseguição.' },
    explore: { name: 'Visão com exploração', short: 'Exploração', known: explored, says: 'O que se vê agora aparece em cor, e o que já foi visto, em cinza. Boa para infiltração e exploração.' }
  };
  // Três jeitos de começar. fog e dark: o que cada um muda
  const PRESETS = {
    simple: { name: 'Simples', known: leftRoom, dark: 0, fog: { mode: 'manual' }, says: 'Você tira a névoa sala por sala, sem cuidar de luz nem de visão.' },
    explore: { name: 'Exploração', known: explored, fog: { mode: 'explore', memory: 'group', ghosts: true }, says: 'O grupo descobre o mapa andando, e o que um viu fica para todos.' },
    dread: { name: 'Suspense', known: now, dark: 0.7, fog: { mode: 'tokens', ghosts: false }, says: 'É noite, e só vale a visão do momento: quem sai da vista some.' }
  };
  const SKIES = [[0, 'Dia'], [0.35, 'Fim de tarde'], [0.7, 'Noite'], [1, 'Apagão']]; // a luz geral: quanto ela escurece
  const OTHERS = [['group', 'Como o grupo'], ['all', 'Tudo'], ['none', 'Nada']]; // o que vê quem não tem token em cena e quem só assiste
  const TURNS = [[false, 'Ao soltar o token'], [true, 'Durante o arrasto'], ['known', 'Híbrido']]; // quando a vista muda
  const TURN_SAYS = {
    false: 'No arrasto a névoa fica parada, e tudo muda quando o token chega.',
    true: 'A névoa acompanha o token: antes de soltar, já aparece o que ele veria de cada lugar.',
    known: 'No arrasto, a vista acompanha o token só pelo que já se conhecia. O que é novo, e quem está lá, aparece ao soltar.'
  };
  const BEAMS = { '': 'Fixa', fogo: 'Fogo', pulso: 'Pulso', defeito: 'Com defeito', giro: 'Giratória', estrobo: 'Estrobo', holofote: 'Holofote' }; // como uma luz se mexe
  const LEVELS = [[6, 'Fácil'], [9, 'Normal'], [12, 'Difícil'], [15, 'Muito difícil'], [18, 'Quase impossível']]; // as dificuldades do livro
  const VOIDS = ['#080b12', '#000000', '#1a1d24', '#17110c', '#150d1f']; // cores para o que ninguém viu
  const FADED = ['#8a8f98', '#a08a6a', '#7f95b8', '#9a86b0']; // e para o que é só lembrança
  const BACKS = [['', 'Liso'], ['lines', 'Riscos'], ['stars', 'Estrelas'], ['image', 'Imagem']];
  const POINTS = 5; // quantos pontos da memória dá para guardar
  const POINTS_ROOM = 800000; // caracteres deles todos juntos: as regras do banco aceitam 900000

  // Um leque de tantos graus, para o ângulo da visão e de uma luz
  function spanThumb(span) {
    const cv = h('canvas', 'mp-thumb');
    [cv.width, cv.height] = [128, 72];
    const c = cv.getContext('2d');
    c.translate(span > 180 ? 64 : 40, 36);
    c.fillStyle = 'rgba(240, 184, 90, 0.38)';
    c.strokeStyle = '#f0b85a';
    c.lineWidth = 2;
    c.beginPath();
    if (span >= 360) c.arc(0, 0, 32, 0, 7); else { const a = (span * Math.PI) / 360; c.moveTo(0, 0); c.arc(0, 0, span > 90 ? 32 : 52, -a, a); c.closePath(); }
    c.fill();
    c.stroke();
    c.fillStyle = '#63d6e8';
    c.beginPath();
    c.arc(0, 0, 6, 0, 7);
    c.fill();
    return cv;
  }
  function voidThumb(back, color) {
    if (back === 'image') return h('span', 'mp-thumb', icon('image'));
    const cv = h('canvas', 'mp-thumb');
    [cv.width, cv.height] = [128, 72];
    const c = cv.getContext('2d');
    c.fillStyle = color;
    c.fillRect(0, 0, 128, 72);
    c.fillStyle = c.strokeStyle = 'rgba(160, 180, 215, 0.4)';
    if (back === 'lines') for (let x = -72; x < 128; x += 12) { c.beginPath(); c.moveTo(x, 72); c.lineTo(x + 72, 0); c.stroke(); }
    if (back === 'stars') for (let i = 0; i < 26; i++) c.fillRect((i * 47) % 126, (i * 29) % 70, 2, 2);
    return cv;
  }
  const iconThumb = (name) => h('span', 'mp-thumb', icon(name));

  /* ---------- 2. REGRAS E LUZES ----------
     Uma regra diz o que passa por uma parede: { kind: o tipo dela, move, sight, light, shot, sound, way, low, high, hp }. true barra, 0 passa, um número
     ainda deixa ver ou clarear tantas casas, e 'cover' é tiro com cobertura. way: por onde a visão passa quando ela só barra de um lado. sound: o quanto
     ela segura o som, V.STOP ou V.MUFFLE. low e high: a base e o topo dela, em metros a contar do chão da casa */
  const WALLS = {
    solid: { name: 'Sólida', mat: 'A', rule: { move: true, sight: true, light: true, shot: true } },
    glass: { name: 'Vidro', mat: 'G', rule: { move: true, sight: 0, light: 0, shot: true } },
    half: { name: 'Meia parede', mat: 'H', rule: { move: 0, sight: 0, light: 0, shot: 'cover' } },
    fence: { name: 'Grade ou cerca', mat: 'I', rule: { move: true, sight: 0, light: 0, shot: 'cover' } },
    curtain: { name: 'Cortina', mat: 'J', rule: { move: 0, sight: true, light: true, shot: 0 } },
    field: { name: 'Campo de força', mat: 'K', rule: { move: true, sight: 0, light: 0, shot: true } },
    woods: { name: 'Mata fechada', mat: 'L', rule: { move: 0, sight: 2, light: 2, shot: 'cover' } },
    unseen: { name: 'Invisível', rule: { move: true, sight: 0, light: 0, shot: 0 } }
  };
  const LINES = ['kind', 'move', 'sight', 'light', 'shot', 'sound', 'way', 'low', 'high', 'hp']; // sempre nesta ordem: regras iguais viram o mesmo texto
  const ruled = (rule, patch) => { const next = Object.assign({}, rule, patch); return Object.fromEntries(LINES.filter((k) => next[k] !== undefined).map((k) => [k, next[k]])); };
  const ruleOf = (kind) => ruled({ kind }, WALLS[kind].rule);
  const ARROWS = [['', 'Não'], [0, 'right'], [1, 'down'], [2, 'left'], [3, 'up']];
  const ARROW_NAMES = ['para a direita', 'para baixo', 'para a esquerda', 'para cima'];
  // Um campo que guarda várias escolhas juntas. A que ficou sem valor sai; sem nenhuma, sai o campo inteiro
  function packed(was, patch) {
    const next = Object.entries(Object.assign({}, was, patch)).filter(([, v]) => v !== undefined);
    return next.length ? Object.fromEntries(next) : undefined;
  }
  // As linhas de uma regra. thin: a parede é uma linha fina, e os lados são os de quem a traçou
  function ruleForm(rule, set, thin) {
    const put = (patch) => set(ruled(rule, patch));
    const through = (key, name, far) => {
      const n = typeof rule[key] === 'number' ? rule[key] : 0;
      return [
        segmented(name, [['stop', 'Barra'], ['far', 'Até certo ponto'], ['pass', 'Passa']], n ? 'far' : rule[key] ? 'stop' : 'pass', (v) => put(Object.assign({ [key]: v === 'stop' ? true : v === 'far' ? 2 : 0 }, key === 'sight' && { way: undefined }))),
        n > 0 && field(far, numberInput(n, 1, 30, 1, (v) => put({ [key]: Math.round(v) })))
      ];
    };
    const arrow = (v) => { const el = h('span', '', icon(ARROWS[v + 1][1]), h('span', 'visually-hidden', ARROW_NAMES[v])); return el; };
    const sides = thin ? [['', 'Não'], [1, 'De um lado'], [-1, 'Do outro']] : ARROWS.map(([v, text]) => [v, v === '' ? text : arrow(v)]);
    return [
      segmented('Passo', [[true, 'Barra'], [0, 'Passa']], rule.move || 0, (move) => put({ move })),
      ...through('sight', 'Visão', 'Casas que a visão ainda alcança'),
      rule.sight === true && segmented('Dá para ver por um lado só', sides, rule.way === undefined ? '' : rule.way, (v) => put({ way: v === '' ? undefined : v })),
      ...through('light', 'Luz', 'Casas que a luz ainda alcança'),
      segmented('Tiro', [[true, 'Barra'], ['cover', 'Dá cobertura'], [0, 'Passa']], rule.shot || 0, (shot) => put({ shot })),
      segmented('Som', [[V.STOP, 'Barra'], [V.MUFFLE, 'Abafa'], [0, 'Passa']], V.soundOf(rule, {}), (sound) => put({ sound })),
      ...K.spanForm(rule, put),
      field('Resistência em PV', numberInput(rule.hp || 0, 0, 999, 1, (v) => put({ hp: Math.round(v) || undefined })), 'Uma anotação para você. Zero é sem resistência marcada.')
    ];
  }
  const kindOf = (rule) => (rule ? rule.kind || 'solid' : '');
  const typeTiles = (label, value, fn) => group(label, tiles([{ id: '', name: 'Do material', thumb: () => iconThumb('wall') }].concat(Object.entries(WALLS).map(([id, w]) => ({ id, name: w.name, thumb: () => (w.mat ? K.materialThumb(w.mat, 40) : iconThumb('eyeoff')) }))), value, fn, 'mp-tiles--three'));
  // O contorno do alcance de uma luz ou de uma visão: um círculo ou, com ângulo (em graus), um leque. turn: para onde vira, em graus, 0 para baixo
  function reachPath(c, x, y, r, span, turn) {
    c.beginPath();
    if (!span || span >= 360) { c.arc(x, y, r, 0, 7); return; }
    const [mid, half] = [(((turn || 0) + 90) * Math.PI) / 180, (span * Math.PI) / 360];
    c.moveTo(x, y);
    c.arc(x, y, r, mid - half, mid + half);
    c.closePath();
  }
  // Botões em linha, um para cada opção [valor, nome]. on(valor): se ela está escolhida
  const chips = (label, list, on, fn, hint) => group(label, h('div', 'mp-chips', ...list.map(([v, text]) => { const b = button(text, 'mp-chip', () => fn(v)); b.setAttribute('aria-pressed', String(on(v))); return b; })), hint);
  // Botões com desenho e nome: [{ id, icon, name, says }]
  function ways(label, list, value, fn) {
    const box = h('div', 'mp-ways', ...list.map((x) => {
      const b = button(icon(x.icon), 'mp-way', () => fn(x.id));
      b.append(h('span', '', x.name));
      if (x.says) b.title = x.says;
      b.setAttribute('aria-pressed', String(x.id === value));
      return b;
    }));
    return group(label, box);
  }
  const listed = (names) => (names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' e ' + names[names.length - 1]);

  /* ed: o que o editor empresta: { gm, live, camp, me, links, fog, areas, getImage, stage: onde o mapa está, scene(), floor(), order(id do andar), setScene(mudança),
     commit(operações, sozinha), change(itens, mudança, sozinha), itemOp, newOp, place(área nova), hit(ponto), tool(), setTool(id, no painel), release(), chosen(): as peças
     escolhidas, choose(id): escolhe uma e leva a vista até ela, shown(peça): como ela aparece agora, formTools(peça): o que o formulário dela precisa, ending(): a linha Duplicar e Apagar,
     openMain(id), main(), showDrawer(aberta), wide(), label, metres(casas): com unidade, goFloor(id), ofLevel(): 'deste andar' ou 'do mapa', lamps(), onLevel(lista): só o que está nesta altura,
     ease(luz de antes): a luz geral muda aos poucos, peek(chave, fazer): mostra sem gravar, fighting(), redraw(), refresh(), renderPanel(já),
     senses(): os radares, o barulho e quem se esconde, no mapas-sentidos.js } */
  function createVisibility(ed) {
    const { fog, areas, links } = ed;
    let part = 'mode';
    let as = ''; // Ver como: '' quem mestra, 'group', 'guest' ou a id de uma ficha
    let split = false; // Lado a lado
    let watch = true; // dizer quem vê o token tocado
    let whose = ''; // de quem é a memória que o botão Esquecer apaga: '' de todos
    let here = false; // e se é só a deste andar
    let kept = []; // os pontos da memória de um mapa do perfil, que não grava névoa
    const brushes = K.createBrushes(Object.assign({}, ed, { part: () => (ed.main() === 'fog' ? part : '') }));
    const { pen } = brushes;
    const set = (patch) => ed.setScene({ fog: Object.assign({}, ed.scene().fog, patch) });
    // Tira a névoa do mapa inteiro, ou põe de volta do jeito que estava. fog.last é o modo dela antes de sair
    function turn(on) {
      const { mode, last } = fog.set();
      if (on === (mode !== 'off')) return;
      if (!on && ed.tool() === 'mist') ed.release();
      set(on ? { mode: last || 'explore' } : { mode: 'off', last: mode });
    }
    function lift() {
      turn(false);
      ctx.toast('Mapa sem névoa. Em Visibilidade, Com névoa põe ela de volta como estava.');
    }
    const nameOf = (it) => it.name || 'Token';
    const only = (test) => { const all = ed.chosen(); return all.length === 1 && test(all[0]) ? all[0] : null; };
    const isDoor = (it) => { const d = it.k === 'door' && M.defOf(it); return Boolean(d && d.states); };
    const isLamp = (it) => it.k === 'light' || Boolean((M.defOf(it) || {}).light);
    const people = () => fog.seers().map((q) => [q.id, q.name]);
    // Os circuitos de luz do mapa, pelos nomes que as luzes e os interruptores usam
    const circuits = () => Array.from(new Set(ed.scene().items.flatMap((it) => [it.wire, it.plug]).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'pt-BR'));
    function sky(dark, more) { // a luz geral muda aos poucos na tela de todos
      const was = ed.scene().dark;
      ed.setScene(Object.assign({ dark }, more));
      ed.ease(was);
    }

    /* ---------- 3. VER COMO ---------- */
    const known = (id) => id === 'group' || id === 'guest' || fog.seers().some((q) => q.id === id);
    const who = () => (as && !split && ed.gm && fog.on() && known(as) ? as : '');
    const titleOf = (id) => (id === 'group' ? 'o grupo' : id === 'guest' ? 'quem só assiste' : (fog.seers().find((q) => q.id === id) || { name: '' }).name);
    function lookAs(id) {
      as = id;
      if (as && !split) { fog.record(); ed.release(); }
      const home = as && fog.homeOf(as, ed.floor().id);
      if (home) ed.goFloor(home);
      ed.refresh();
    }
    const banner = h('div', 'mp-as');
    banner.setAttribute('role', 'status');
    banner.hidden = true;
    let told = ''; // de quem é a vista que a faixa anuncia
    let side = null; // a segunda tela do Lado a lado: { node, canvas, name, paint }
    const nothing = h('p', 'mp-unseen'); // no meio da tela, para quem ainda não vê nada
    nothing.setAttribute('role', 'status');
    nothing.hidden = true;
    ed.stage.append(nothing);
    if (ed.gm) ed.stage.append(banner);
    // Por que está tudo escuro para alguém, ou '' se não está
    function whyDark(id) {
      if (!id || !fog.blank(id, ed.floor().order)) return '';
      if (fog.set().mode === 'manual') return 'Tudo escuro por enquanto: quem mestra ainda não revelou este mapa.';
      if (fog.viewer(id).ids.length) return 'O seu personagem não enxerga nada agora.';
      return 'Tudo escuro por enquanto: o mapa aparece quando ' + (fog.viewer(id).key === 'none' ? 'o seu token' : 'alguém do grupo') + ' estiver nele.';
    }
    const twin = () => split && ed.gm && ed.wide() && fog.on();
    const beside = () => (twin() ? ed.stage.clientWidth / 2 : 0);
    // A cada quadro do mapa: os avisos por cima dele e a tela do lado. o: { scene, view, ratio, lift, dark, t, sentTo(cena, quem) }
    function mirror(o) {
      const id = ed.gm ? who() : 'me';
      const dark = whyDark(id);
      if (dark !== nothing.textContent) { nothing.textContent = dark; nothing.hidden = !dark; }
      if (!ed.gm) return;
      const text = id && titleOf(id);
      if (text !== told) {
        told = text;
        banner.hidden = !text;
        banner.replaceChildren(...(text ? [icon('eye'), h('span', '', 'Vendo como ', h('strong', '', text)), ghost('Voltar', () => lookAs(''))] : []));
      }
      if (!twin()) { if (side) { side.node.remove(); side = null; } return; }
      if (!side) {
        const canvas = h('canvas', '');
        const name = h('p', 'mp-twin__name');
        const blips = ed.senses().layer();
        side = { node: h('div', 'mp-twin', canvas, blips.node, name), canvas, name, blips, paint: M.createPainter(ed.getImage, ed.redraw) };
        ed.stage.append(side.node);
      }
      const eyes = known(as) ? as : 'group';
      side.name.textContent = 'O que ' + titleOf(eyes) + ' vê';
      const { canvas } = side;
      const [w, hh] = [canvas.clientWidth, canvas.clientHeight].map((v) => Math.round(v * o.ratio));
      if (canvas.width !== w || canvas.height !== hh) { canvas.width = w; canvas.height = hh; }
      const f = ed.floor();
      side.paint(canvas.getContext('2d'), o.sentTo(o.scene, eyes), Object.assign({ view: o.view, ratio: o.ratio, floorId: f.id, only: false, gm: false, lift: o.lift, who: links.who, dark: o.dark, t: o.t }, fog.frame({ who: eyes, order: f.order, lift: o.lift, slot: 'side' })));
      side.blips.place(o.view, eyes, f.order);
    }
    // Quem está vendo um token agora
    function watchers(it) {
      if (!watch || !fog.on() || it.hidden) return [];
      const names = fog.watchers(it).map((q) => q.name + (q.dim ? ' (só o vulto)' : ''));
      return [names.length ? 'Visto por ' + listed(names) : 'Ninguém está vendo'];
    }

    /* ---------- 4. OPÇÕES DE UMA PEÇA ----------
       o: { change(mudança): grava, preview(mudança): só mostra }, como no formulário de mapas.js */
    function eyeForm(it, o) {
      const token = it.k === 'token';
      if (!fog.on() || !(token || it.a === 'camera' || it.eye)) return [];
      const eye = it.eye || {};
      const sees = fog.sighted(it);
      const put = (patch) => o.change((q) => ({ eye: packed(q.eye, patch) }));
      const near = eye.near === undefined ? 1 : eye.near;
      const span = eye.span || 360;
      const turn = (v) => (token ? { rot: v } : { eye: packed(it.eye, { dir: v }) });
      const lent = eye.to || (it.cat === 'Aliado' && token ? [K.GROUP] : []);
      const lend = (id) => put({ to: id === K.GROUP ? [K.GROUP] : (() => { const rest = lent.filter((x) => x !== K.GROUP && x !== id); return lent.includes(id) ? rest : rest.concat(id); })() });
      return [
        h('h3', 'mp-sub', 'Visão'),
        check('Enxerga', sees, (on) => put(on && !it.char && !lent.length ? Object.assign({ on, to: [K.GROUP] }, !token && { span: 90 }) : { on })),
        sees && field('No escuro, enxerga até ' + ed.metres(near), slider(near, 0, 30, 1, (v) => o.preview({ eye: packed(it.eye, { near: v }) }), (v) => put({ near: v }))),
        sees && group('Ângulo da visão', tiles([360, 180, 90, 60].map((n) => ({ id: n, name: n + '°', thumb: () => spanThumb(n) })), span, (n) => put({ span: n < 360 ? n : undefined }))),
        sees && span < 360 && field('Para onde olha', slider(fog.headingOf(it), 0, 345, 15, (v) => o.preview(turn(v)), (v) => (token ? o.change(turn(v)) : put({ dir: v }))), token && 'Muda sozinho a cada passo que o token dá.'),
        sees && it.char && segmented('Divide a visão com', [['own', 'O dono'], ['team', 'O time'], ['all', 'Todos']], eye.share || 'own', (v) => put({ share: v === 'own' ? undefined : v })),
        sees && !it.char && chips('Quem vê pelos olhos dele', [[K.GROUP, 'O grupo todo']].concat(people()), (id) => lent.includes(id), lend, !lent.length && 'Ninguém ainda: escolha quem recebe esta visão.'),
        sees && token && links.who(it) && check('Cego e Inconsciente apagam a visão', eye.state !== false, (v) => put({ state: v ? undefined : false }))
      ].filter(Boolean);
    }
    function wireField(it, o) {
      const input = textInput(it.wire, (v) => o.change({ wire: v || undefined }), { max: 30, placeholder: 'Nenhum' });
      const names = h('datalist', '', ...circuits().map((name) => { const q = h('option'); q.value = name; return q; }));
      names.id = 'mp-circuitos-' + it.id;
      input.setAttribute('list', names.id);
      const box = field('Circuito', input, 'Luzes com o mesmo nome apagam e acendem juntas.');
      box.append(names);
      return box;
    }
    function lampForm(it, o) {
      const live = (key, min, max, step, value, save) => slider(value, min, max, step, (v) => o.preview({ [key]: v }), (v) => o.change({ [key]: save ? save(v) : v }));
      if (it.k !== 'light') { // luminária ou, com circuitos no mapa, uma peça que serve de interruptor
        const lamp = isLamp(it);
        const all = circuits();
        return [
          lamp && wireField(it, o),
          lamp && check('Só acende no escuro', it.auto, (v) => o.change({ auto: v || undefined })),
          !lamp && it.k === 'obj' && (all.length > 0 || it.plug) && field('Interruptor do circuito', select([['', 'Não é um interruptor']].concat(all.map((n) => [n, n])), it.plug || '', (v) => o.change({ plug: v || undefined, off: undefined })), 'Quem está ao lado liga e desliga todas as luzes dele.'),
          it.plug && check('Circuito ligado', !it.off, (v) => o.change({ off: v ? undefined : true }))
        ].filter(Boolean);
      }
      const span = it.angle && it.angle < 360 ? it.angle : 360;
      const tokens = ed.scene().items.filter((q) => q.k === 'token');
      const carrier = tokens.find((q) => q.id === it.on);
      return [
        field('Foco claro em casas', live('core', 0, it.r, 0.5, Math.min(it.core || 0, it.r), (v) => v || undefined), 'Dentro dele a luz é cheia, e dali até o alcance ela enfraquece.'),
        group('Abertura', tiles([360, 180, 90, 45].map((n) => ({ id: n, name: n < 360 ? n + '°' : 'Em volta', thumb: () => spanThumb(n) })), span, (n) => o.change({ angle: n < 360 ? n : undefined }))),
        span < 360 && field('Para onde aponta', live('rot', 0, 345, 15, it.rot || 0)),
        field('Animação', select(Object.entries(BEAMS), it.anim || '', (v) => o.change({ anim: v || undefined }))),
        wireField(it, o),
        h('div', 'mp-checks', check('Só acende no escuro', it.auto, (v) => o.change({ auto: v || undefined })), check('Fonte de escuridão: em vez de clarear, escurece', it.gloom, (v) => o.change({ gloom: v || undefined }))),
        tokens.length > 0 && field('Presa a um token', select([['', 'Nenhum']].concat(tokens.map((q) => [q.id, nameOf(q)])), it.on || '', (id) => {
          const at = tokens.find((q) => q.id === id) || carrier; // ao soltar, ela fica onde o token estava
          o.change(Object.assign({ on: id || undefined }, at && { x: at.x, y: at.y, f: at.f }));
        }))
      ].filter(Boolean);
    }
    function wallForm(it, o) { // uma parede em linha fina
      return [
        typeTiles('Tipo de parede', kindOf(it.rule), (kind) => o.change(Object.assign({ rule: kind ? ruleOf(kind) : undefined }, kind === 'unseen' && { show: false }))),
        ...(it.rule ? ruleForm(it.rule, (rule) => o.change({ rule }), true) : [])
      ].filter(Boolean);
    }
    function doorForm(it, o) {
      const def = M.defOf(it);
      if (!def || !def.wall || !def.states) return [];
      const lock = it.lock || {};
      const use = it.use || {};
      const tests = ctx.sheets.testNames();
      const bolt = (patch) => o.change((q) => ({ lock: packed(q.lock, patch) }));
      const who2 = (patch) => o.change((q) => ({ use: packed(q.use, patch) }));
      async function chooseKey() {
        const [e] = await ctx.items.choose('A chave desta porta');
        if (e) { const x = ctx.items.from(e); bolt({ by: 'key', item: x.id || '', name: x.name }); }
      }
      return [
        h('h3', 'mp-sub', 'Tranca'),
        def.states.locked && segmented('Quando está trancada, abre', [['', 'Só com você'], ['test', 'Num teste'], ['key', 'Com um item']], lock.by || '', (by) => (by === 'key' && !lock.name ? chooseKey().then(() => ed.renderPanel(true)) : bolt({ by: by || undefined, dc: by === 'test' ? lock.dc || 12 : lock.dc, test: by === 'test' ? lock.test || 's:manha' : lock.test }))),
        lock.by === 'test' && row(field('Teste', select(tests, lock.test, (test) => bolt({ test }))), field('Dificuldade', select(LEVELS.map(([n, name]) => [String(n), n + ' · ' + name]), String(lock.dc), (n) => bolt({ dc: Number(n) })))),
        lock.by === 'key' && field('Item que abre', h('div', 'mp-row', h('strong', '', lock.name), ghost('Trocar', chooseKey))),
        field('Quem abre', select([['', 'Todos'], ['gm', 'Só você']].concat(areas.teams()), use.who || '', (v) => who2({ who: v || undefined }))),
        use.who !== 'gm' && field('De quantas casas', numberInput(use.far || 1, 1, 30, 1, (v) => who2({ far: v > 1 ? Math.round(v) : undefined })), 'Uma casa é estar ao lado.'),
        field('Fecha sozinha depois de quantas rodadas', numberInput(it.shuts || 0, 0, 20, 1, (v) => o.change({ shuts: Math.round(v) || undefined, wait: undefined })), 'Zero é não fechar.' + (ed.fighting() ? '' : ' Fora do combate, as rodadas passam em Áreas.')),
        field('Resistência em PV', numberInput(it.hp || 0, 0, 999, 1, (v) => o.change(Object.assign({ hp: Math.round(v) || undefined }, it.hp && v < 1 && { state: 'broken' }))), 'Quando chega a zero, a porta quebra e fica aberta.'),
        it.a !== 'secreta' && check('Regras próprias enquanto está fechada', it.rule, (v) => o.change({ rule: v ? ruleOf(def.see || it.a === 'cela' ? 'fence' : 'solid') : undefined })),
        ...(it.rule ? ruleForm(it.rule, (rule) => o.change({ rule })).slice(0, -1) : [])
      ].filter(Boolean);
    }

    /* ---------- 5. AS NOVE PARTES ----------
       Cada uma devolve o que o painel mostra. value é o resumo no botão dela */
    const doorsHere = () => ed.onLevel(ed.scene().items).filter(isDoor);
    const sightHere = () => ed.scene().items.filter((it) => fog.sighted(it));
    const count = (n, one, many, none) => (n ? ctx.plural(n, one, many) : none);
    const value = {
      mode: () => (fog.on() ? MODES[fog.set().mode].short : 'Sem névoa'),
      brush: () => K.FORMS[pen.shape].name,
      walls: () => count(doorsHere().length, 'porta', 'portas', 'Nenhuma porta'),
      eyes: () => count(fog.on() ? sightHere().length : 0, 'enxerga', 'enxergam', 'Ninguém'),
      areas: () => count(areas.list().length, 'área', 'áreas', 'Nenhuma'),
      look: () => (fog.set().edge === 'dots' ? 'Pontilhada' : 'Reta'),
      memory: () => count(points().length, 'ponto', 'pontos', 'Nenhum ponto'),
      view: () => (who() ? 'Como ' + titleOf(as) : 'Ver como')
    };
    // Aviso no alto das partes que só valem com a névoa ligada
    const sleeping = (text) => !fog.on() && h('div', 'mp-asleep', h('p', '', text), primary('Pôr a névoa', () => turn(true)));
    // Uma linha de lista que leva até uma peça
    function line(it, name, small) {
      const b = button(it.k === 'door' ? K.pieceThumb(it, 34) : it.k === 'light' ? iconThumb('light') : it.k === 'wall' ? iconThumb('wall') : it.k === 'area' ? areas.typeThumb(it.t) : K.assetThumb({ kind: it.k === 'token' ? 'token' : 'obj', data: it }, 34), 'mp-stack__row', () => ed.choose(it.id));
      b.append(h('span', 'mp-stack__text', h('strong', '', name), small && small !== name && h('small', '', small)));
      return h('li', '', b);
    }
    const list = (label, rows) => rows.length > 0 && group(label, h('ul', 'mp-stack', ...rows));
    // Uma peça escolhida toma o lugar da lista: as opções dela e o caminho de volta
    const opened = (it, back) => {
      const b = button(icon('left'), 'link-btn mp-backline', () => ed.choose(''));
      b.append(back);
      return [b, h('h4', 'mp-panel__title', it.name || (it.k === 'wall' ? 'Parede em linha fina' : 'Luz')), ...K.itemForm(it, ed.formTools(it)), ed.ending()];
    };
    // Pegar uma ferramenta desta parte. Tocar de novo na que está na mão solta ela. No celular, escolher volta ao mapa
    function take(tool, same) {
      if (same && ed.tool() === tool) { ed.release(); return; }
      ed.setTool(tool, ed.wide());
    }
    // Pega um pincel. Num mapa sem névoa não há o que tirar, e pôr começa com tudo à vista. shape: a forma, se for para trocar
    function takeBrush(act, shape) {
      const same = pen.act === act && !shape;
      if (!fog.on() && act === 'clear') { ctx.toast('Este mapa está sem névoa.'); return; }
      Object.assign(pen, { act }, shape && { shape });
      if (!fog.on()) {
        const { fog: old } = ed.scene();
        ed.commit([ed.setOp({ fog: Object.assign({}, old, { mode: 'manual' }) })].concat(brushes.allOpen()));
        ctx.toast('A névoa está no modo Manual, com o mapa todo à vista: marque o que ela vai cobrir.');
      }
      take('mist', same);
    }
    function useMode(id) {
      const p = PRESETS[id];
      const fields = { fog: Object.assign({}, ed.scene().fog, p.fog) };
      if (id === 'simple') Object.assign(pen, { act: 'clear', shape: 'room', to: '' });
      if (p.dark === undefined) ed.setScene(fields); else sky(p.dark, fields);
    }
    const points = () => (ed.live ? ed.live.points.list() : kept);
    async function savePoints(next) {
      if (JSON.stringify(next).length > POINTS_ROOM) throw fail('Estes pontos ocupam espaço demais. Apague um antes de guardar outro.');
      if (ed.live) await ed.live.points.save(next); else kept = next;
      ed.renderPanel(true);
    }
    async function keepPoint() {
      const got = await K.ask('Guardar ponto', [{ key: 'name', label: 'Nome', value: 'Ponto ' + (points().length + 1), max: 40 }], 'Guardar');
      if (!got) return;
      await savePoints(points().concat({ id: B.newId(), name: got.name || 'Ponto', at: Date.now(), docs: fog.snapshot() }));
      ctx.toast('Ponto guardado.');
    }
    async function goPoint(p) {
      if (!await ctx.askConfirm({ title: 'Voltar a “' + p.name + '”?', text: 'O que o grupo descobriu depois disso some da memória dele.', ok: 'Voltar' })) return;
      await fog.restore(p.docs);
      ctx.toast('A memória voltou a “' + p.name + '”.');
    }
    async function dropPoint(p) {
      if (!await ctx.askConfirm({ title: 'Apagar “' + p.name + '”?', text: 'O ponto some, e não dá para desfazer. A memória de agora continua como está.', ok: 'Apagar' })) return;
      await savePoints(points().filter((q) => q.id !== p.id));
    }
    const whoseNow = () => (fog.set().memory === 'each' && fog.seers().some((q) => q.id === whose) ? whose : ''); // quando o grupo lembra junto, o botão vale para todos
    function forget() {
      const op = fog.cutOp([0, 0, M.SPACE, M.SPACE].join(), here && M.heights(ed.scene()).length > 1 ? ed.floor().order : undefined, whoseNow() || undefined);
      if (!op.before.back.length) { ctx.toast('Não havia nada na memória.'); return; }
      ed.commit([op]);
      ctx.toast('Esquecido. Desfazer traz de volta.');
    }

    const pass = () => { areas.round(); ctx.toast('Uma rodada passou.'); }; // no combate, quem conta as rodadas é ele

    const PANEL = {
      mode() {
        const s = fog.set();
        const { dark } = ed.scene();
        const byEyes = s.mode === 'tokens' || s.mode === 'explore'; // a vista depende dos tokens
        const chosen = Object.keys(PRESETS).find((id) => Object.entries(PRESETS[id].fog).every(([k, v]) => s[k] === v) && (PRESETS[id].dark === undefined || PRESETS[id].dark === dark));
        const drawn = (all) => Object.entries(all).map(([id, x]) => ({ id, name: x.name, thumb: () => planThumb(x.known, all === PRESETS && x.dark) }));
        return [
          group('Ajuste pronto', tiles(drawn(PRESETS), chosen, useMode, 'mp-tiles--three'), chosen && PRESETS[chosen].says),
          group('Modo da névoa', tiles(drawn(MODES), s.mode, (mode) => set({ mode }), 'mp-tiles--three'), fog.on() ? MODES[s.mode].says : 'Escolher um modo põe a névoa no mapa.'),
          s.mode === 'explore' && segmented('Quem lembra do que foi visto', [['group', 'O grupo'], ['each', 'Cada um'], ['none', 'Ninguém']], s.memory, (memory) => set({ memory })),
          fog.on() && segmented('Quem não tem token em cena vê', OTHERS, s.absent, (absent) => set({ absent })),
          fog.on() && segmented('Quem só assiste vê', OTHERS, s.guest, (guest) => set({ guest })),
          byEyes && segmented('A vista muda', TURNS, s.live, (live) => set({ live })),
          byEyes && h('p', 'block__hint', TURN_SAYS[s.live]),
          ed.live && fog.on() && !sightHere().length && s.mode !== 'manual' && h('p', 'block__hint', 'Ninguém enxerga neste mapa ainda, e quem joga vê tudo escuro. Ponha os tokens do grupo em cena.')
        ];
      },
      brush() {
        const on = ed.tool() === 'mist';
        const marks = brushes.marks();
        return [
          ways('O que o pincel faz', brushes.acts(), on ? brushes.actNow().id : '', (act) => takeBrush(act)),
          h('p', 'block__hint', on ? brushes.actNow().says : 'Escolha o que ele faz e toque no mapa.'),
          ways('Forma', ['room', 'brush', 'rect', 'circle', 'lasso', 'floor'].map((id) => Object.assign({ id }, K.FORMS[id])), pen.shape, (shape) => { pen.shape = shape; ed.refresh(); }),
          pen.shape === 'brush' && field('Tamanho: ' + ctx.plural(pen.size, 'casa', 'casas'), slider(pen.size, 1, 20, 1, (v) => { pen.size = v; ed.redraw(); }, (v) => { pen.size = v; ed.renderPanel(true); })),
          pen.shape === 'brush' && check('Encaixar nas casas', pen.snap, (v) => { pen.snap = v; ed.redraw(); }),
          people().length > 0 && chips('Para quem', [['', 'Todos']].concat(people()), (id) => brushes.aim() === id, (id) => { pen.to = id; ed.renderPanel(true); }),
          check('Avisar quem vai aparecer', fog.set().warn, (warn) => set({ warn })),
          marks.length > 0 && row(ghost('Apagar as marcas ' + ed.ofLevel(), () => brushes.clear()))
        ];
      },
      walls() {
        const one = only((it) => (isDoor(it) && (M.defOf(it) || {}).wall) || it.k === 'wall');
        if (one) return opened(one, 'Todas as paredes e portas');
        const on = ed.tool() === 'rule';
        const doors = doorsHere();
        const locks = doors.filter((it) => M.defOf(it).states.locked && it.state !== 'broken');
        const all = (state, text) => () => { ed.change(locks, { state }); ctx.toast(text); };
        const mark = (reach) => { const same = pen.reach === reach; pen.reach = reach; take('rule', same); };
        return [
          typeTiles('Tipo de parede', kindOf(pen.rule), (kind) => { pen.rule = kind ? ruleOf(kind) : null; pen.unseen = kind === 'unseen'; if (ed.tool() !== 'rule') take('rule'); else ed.refresh(); }),
          ways('Marcar no mapa', ['brush', 'rect', 'run'].map((id) => Object.assign({ id }, K.FORMS[id], id === 'brush' && { name: 'Casa a casa' })), on ? pen.reach : '', mark),
          h('p', 'block__hint', pen.rule ? 'Toque nas paredes que vão ser assim. O desenho delas não muda.' : 'Toque nas paredes que voltam a valer pelo material delas.'),
          pen.unseen && h('p', 'block__hint', 'Para uma barreira que não aparece, trace uma linha fina em Construir.'),
          pen.rule && h('details', 'mp-insidebox', h('summary', '', 'O que passa por ela'), ...ruleForm(pen.rule, (rule) => { pen.rule = rule; ed.renderPanel(true); }).filter(Boolean)),
          check('Quem joga não atravessa paredes', fog.set().walls, (walls) => set({ walls })),
          list('Portas ' + ed.ofLevel(), doors.map((it) => line(it, it.name || M.defOf(it).name, [M.defOf(it).states[it.state], it.lock && it.lock.by === 'test' && 'teste ' + it.lock.dc, it.lock && it.lock.by === 'key' && it.lock.name, it.shuts && 'fecha sozinha'].filter(Boolean).join(' · ')))),
          locks.length > 1 && group('Todas de uma vez', h('div', 'mp-chips', ...[['Abrir', 'open', 'abertas'], ['Fechar', 'closed', 'fechadas'], ['Trancar', 'locked', 'trancadas']].map(([name, state, word]) => button(name, 'mp-chip', all(state, 'Portas ' + ed.ofLevel() + ' ' + word + '.')))))
        ];
      },
      eyes() {
        const one = only((it) => it.k === 'token' || it.a === 'camera' || Boolean(it.eye));
        const off = sleeping('Sem névoa, todos veem o mapa inteiro, e a visão de cada token não conta.');
        if (one && !off) return [...opened(one, 'Todos os que enxergam').slice(0, 2), ...watchers(one).map((text) => h('p', 'block__hint', text)), ...eyeForm(one, ed.formTools(one)).slice(1)];
        const seeing = sightHere();
        const blind = ed.scene().items.filter((it) => !fog.sighted(it) && (it.k === 'token' || it.a === 'camera'));
        const says = (it) => { const e = fog.eyeOf(it); return e ? [ed.metres(e.near) + ' no escuro', (it.eye || {}).span ? it.eye.span + '°' : '', !fog.given(it).length && 'ninguém recebe'].filter(Boolean).join(' · ') : 'não enxerga agora'; };
        return [
          off,
          !off && h('p', 'block__hint', seeing.length ? 'Escolha um token para mudar o que ele enxerga.' : 'Ninguém enxerga ainda. Quem tem ficha ligada e os aliados enxergam sozinhos; os outros, você liga aqui.'),
          !off && list('Enxergam', seeing.map((it) => line(it, nameOf(it), says(it)))),
          !off && list('Não enxergam', blind.map((it) => line(it, nameOf(it), it.cat || 'Câmera'))),
          ...(ed.live ? ed.senses().options(set) : [])
        ];
      },
      areas() {
        const one = only((it) => it.k === 'area');
        if (one) return opened(one, 'Todas as áreas');
        const on = ed.tool() === 'zone';
        const mine = areas.list();
        const pick = (t) => { const same = pen.type === t; pen.type = t; take('zone', same); };
        const tilesOf = tiles(Object.entries(K.AREAS).map(([id, x]) => ({ id, name: x.name, thumb: () => areas.typeThumb(id) })), on ? pen.type : '', pick);
        return [
          group('Nova área', tilesOf, on ? K.AREAS[pen.type].says : 'Escolha o tipo e marque as casas no mapa.'),
          ways('Forma', ['brush', 'rect', 'circle', 'cone', 'line', 'lasso'].map((id) => Object.assign({ id }, K.FORMS[id])), pen.form, (form) => { pen.form = form; ed.refresh(); }),
          pen.form === 'brush' && field('Tamanho: ' + ctx.plural(pen.wide, 'casa', 'casas'), slider(pen.wide, 1, 10, 1, (v) => { pen.wide = v; ed.redraw(); }, (v) => { pen.wide = v; ed.renderPanel(true); })),
          list('Neste mapa', mine.map((it) => line(it, it.name || K.AREAS[it.t].name, areas.wordOf(it)))),
          !ed.fighting() && row(ghost('Passar uma rodada', pass)),
          !ed.fighting() && h('p', 'block__hint', 'Fora do combate, é assim que passa o tempo das áreas, das portas que fecham sozinhas e da memória que envelhece.')
        ];
      },
      look() {
        const s = fog.set();
        const show = (key) => ed.peek('fog', (v) => Object.assign({}, ed.scene().fog, { [key]: v }));
        async function back(id) {
          if (id !== 'image') { set({ back: id }); return; }
          const img = await K.pickImage(1600);
          if (img) set({ back: 'image', image: img.ref }); else ed.renderPanel(true);
        }
        const color = (label, colors, key) => group(label, h('div', 'mp-row', swatches(colors, colors.includes(s[key]) ? colors.indexOf(s[key]) : -1, (i) => set({ [key]: colors[i] })), h('label', 'mp-dots__own', colorInput(s[key], (v) => set({ [key]: v })), 'Outra')));
        return [
          sleeping('Sem névoa, nada disto aparece.'),
          color('Cor do que ninguém viu', VOIDS, 'color'),
          group('Fundo do que ninguém viu', tiles(BACKS.map(([id, name]) => ({ id, name, thumb: () => voidThumb(id, s.color) })), s.back, back)),
          color('Cor do que é lembrado', FADED, 'tint'),
          field('Força do que é lembrado: ' + s.keep + '%', slider(s.keep, 5, 90, 5, show('keep'), (keep) => set({ keep }))),
          segmented('Borda da vista', [['dots', 'Pontilhada'], ['straight', 'Reta']], s.edge, (edge) => set({ edge })),
          field('Névoa na sua tela: ' + s.veil + '%', slider(s.veil, 0, 90, 5, show('veil'), (veil) => set({ veil })), 'Só quem mestra vê assim: em roxo riscado, o que ninguém do grupo viu.'),
          check('Marcar onde alguém foi visto pela última vez', s.ghosts, (ghosts) => set({ ghosts }))
        ];
      },
      memory() {
        const s = fog.set();
        const saved = points();
        const day = (at) => new Date(at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
        if (!fog.remembers()) return [h('p', 'block__hint', 'Só o modo Visão com exploração guarda o que foi visto.'), row(primary('Usar esse modo', () => set({ mode: 'explore', memory: s.memory === 'none' ? 'group' : s.memory })))];
        const each = s.memory === 'each' ? people() : [];
        return [
          h('p', 'block__hint', s.memory === 'group' ? 'O que um vê, o grupo todo lembra.' : 'Cada um lembra do que o próprio token viu. O que o grupo já sabia antes disso continua com todos.'),
          h('h4', 'mp-sub', 'Esquecer'),
          each.length > 0 && chips('A memória de quem', [['', 'De todos']].concat(each), (id) => whoseNow() === id, (id) => { whose = id; ed.renderPanel(true); }),
          M.heights(ed.scene()).length > 1 && check('Só a deste andar', here, (v) => { here = v; }),
          row(danger('Esquecer', forget)),
          h('h4', 'mp-sub', 'Pontos guardados'),
          h('p', 'block__hint', 'Um ponto guarda tudo o que foi descoberto até agora. Serve para voltar atrás depois de um sonho, uma simulação ou um engano.'),
          saved.length > 0 && h('ul', 'mp-stack', ...saved.map((p) => h('li', 'mp-point', h('span', 'mp-stack__text', h('strong', '', p.name), h('small', '', day(p.at))), ghost('Voltar', () => goPoint(p)), iconButton('trash', 'Apagar o ponto ' + p.name, () => dropPoint(p))))),
          row(saved.length < POINTS ? ghost('Guardar ponto', keepPoint) : h('p', 'block__hint', 'Você já guardou ' + POINTS + ' pontos. Apague um para guardar outro.')),
          segmented('O que ninguém revê some depois de', [[0, 'Nunca'], [3, '3 rodadas'], [6, '6'], [10, '10']], s.age, (age) => set({ age })),
          s.age > 0 && !ed.fighting() && row(ghost('Passar uma rodada', pass))
        ];
      },
      view() {
        const off = sleeping('Sem névoa, todos veem o mesmo que você, menos o que está oculto.');
        const seers = fog.seers();
        const one = only((it) => it.k === 'token');
        const faces = [{ id: '', name: 'Você', thumb: () => iconThumb('star') }, { id: 'group', name: 'O grupo', thumb: () => iconThumb('people') }]
          .concat(seers.map((q) => ({ id: q.id, name: q.name, thumb: () => K.assetThumb({ kind: 'token', data: q.it }, 44) })), { id: 'guest', name: 'Quem assiste', thumb: () => iconThumb('eye') });
        return [
          off,
          !off && group('Ver como', tiles(faces, known(as) ? as : '', lookAs), split ? 'A metade da direita mostra o que essa pessoa vê.' : 'O mapa passa a aparecer como na tela dessa pessoa. Dá para mexer tokens e abrir portas assim.'),
          !off && ed.wide() && check('Lado a lado: a sua tela e a de quem joga', split, (v) => { split = v; ed.refresh(); }),
          !off && check('Dizer quem está vendo o token escolhido', watch, (v) => { watch = v; ed.refresh(); }),
          !off && one && h('p', 'mp-seenby', h('strong', '', nameOf(one)), ' ', (watchers(one)[0] || '').replace(/^./, (x) => x.toLowerCase()))
        ];
      }
    };

    // A aba Luz. put: os campos de uma luz nova, que são do editor
    function lights(put) {
      const one = only(isLamp);
      if (one) return opened(one, 'Todas as luzes');
      const { dark } = ed.scene();
      const s = fog.set();
      const lamps = ed.lamps();
      const lit = lamps.filter((it) => !it.off).length;
      const wires = circuits();
      return [
        ...put,
        h('h3', 'mp-sub', 'Escuridão do mapa'),
        group('Luz geral', tiles(SKIES.map(([v, name]) => ({ id: v, name, thumb: () => planThumb(whole, v) })), dark, (v) => sky(v)), 'Pouca luz não muda os testes: o livro não fala disso.'),
        field('Escuridão: ' + Math.round(dark * 100) + '%', slider(dark, 0, 1, 0.05, ed.peek('dark', (v) => v), (v) => ed.setScene({ dark: v }))),
        segmented('A luz geral muda', [[0, 'Na hora'], [3, '3 s'], [10, '10 s'], [30, '30 s'], [60, '1 min']], s.fade, (fade) => set({ fade })),
        segmented('A luz do dia entra', [['roof', 'Onde não há teto'], ['all', 'No mapa todo']], s.sky, (v) => set({ sky: v })),
        fog.on() && field('Luz para ver com nitidez: ' + s.clear + '%', slider(s.clear, 0, 100, 5, ed.peek('fog', (v) => Object.assign({}, ed.scene().fog, { clear: v })), (clear) => set({ clear })), 'Abaixo disso, quem está na vista aparece só como um vulto. No escuro total, não aparece.'),
        lamps.length > 0 && h('h3', 'mp-sub', 'Luzes ' + ed.ofLevel()),
        lamps.length > 0 && group(lit + ' de ' + lamps.length + (lit === 1 ? ' acesa' : ' acesas'), h('div', 'mp-two', ghost('Acender todas', () => ed.change(ed.lamps(), { off: false })), ghost('Apagar todas', () => ed.change(ed.lamps(), { off: true })))),
        wires.length > 0 && group('Circuitos', h('div', 'mp-checks', ...wires.map((name) => check(name, !s.cut.includes(name), (v) => set({ cut: v ? s.cut.filter((x) => x !== name) : s.cut.concat(name) })))), 'Desligar um circuito apaga todas as luzes dele.'),
        list('Luzes soltas', lamps.filter((it) => it.k === 'light').map((it) => line(it, it.name || 'Luz', [ed.metres(it.r), it.wire, it.anim && BEAMS[it.anim], it.gloom && 'escuridão', it.on && 'num token', it.off && 'apagada'].filter(Boolean).join(' · '))))
      ];
    }

    /* ---------- 6. PAINEL, CELULAR E BUSCA RÁPIDA ---------- */
    let slid = 0; // até onde a fileira de partes foi rolada, no celular
    function open(id) {
      part = id;
      if (brushes.tracing()) ed.release();
      ed.choose('');
    }
    function panel() {
      const box = h('div', 'mp-parts', ...PARTS.map((p) => {
        const b = button(icon(p.icon), 'mp-part', () => open(p.id));
        b.append(h('strong', '', p.name), h('small', '', value[p.id]()));
        b.setAttribute('aria-pressed', String(p.id === part));
        return b;
      }));
      box.setAttribute('role', 'group');
      box.setAttribute('aria-label', 'Partes da névoa');
      box.addEventListener('scroll', () => { slid = box.scrollLeft; });
      Promise.resolve().then(() => { // já na tela: a fileira volta para onde estava, com a parte aberta à vista
        const b = box.querySelector('[aria-pressed="true"]');
        box.scrollLeft = slid;
        if (b.offsetLeft < box.scrollLeft || b.offsetLeft + b.offsetWidth > box.scrollLeft + box.clientWidth) box.scrollLeft = b.offsetLeft - 12;
      });
      return [
        segmented('Neste mapa', [[true, 'Com névoa'], [false, 'Sem névoa']], fog.on(), turn), !fog.on() && h('p', 'block__hint', 'Todos veem o mapa inteiro, menos o que você ocultou.'),
        box, h('h3', 'mp-panel__title', PARTS.find((p) => p.id === part).name), ...PANEL[part]()
      ];
    }
    // Uma peça escolhida no mapa fica neste painel quando a aba e a parte abertas falam dela
    function keeps(items) {
      if (items.length !== 1) return false;
      const [it] = items;
      if (ed.main() === 'light') return isLamp(it);
      if (ed.main() !== 'fog') return false;
      if (it.k === 'area') { part = 'areas'; return true; }
      if (part === 'eyes') return it.k === 'token' || it.a === 'camera' || Boolean(it.eye);
      if (part === 'view') return it.k === 'token';
      return part === 'walls' && ((isDoor(it) && Boolean(M.defOf(it).wall)) || it.k === 'wall');
    }
    // O botão direito no chão, enquanto a névoa aparece na tela de quem mestra: a sala que está ali e o mapa inteiro. [[texto, fn], ...]
    function ground(p) {
      if (!fog.on() || !(ed.live || ed.main() === 'fog')) return [];
      const { order } = ed.floor();
      const [x, y] = [Math.floor(p.x), Math.floor(p.y)];
      const room = brushes.roomAt(p);
      const bare = brushes.marks().some((it) => it.t !== 'hide' && !it.to && M.cellsOf(it).has(x, y)); // alguém já tirou a névoa dali à mão
      const known = fog.knows('group', order, x, y);
      return [
        room && known < 2 && ['Tirar a névoa desta sala', () => brushes.paint('clear', room, order)],
        room && (bare || known === 1) && ['Pôr a névoa nesta sala', () => brushes.paint('shut', room, order)],
        ['Tirar a névoa do mapa', lift]
      ].filter(Boolean);
    }
    // O alcance da peça escolhida, enquanto se mexe nele, e o que está na mão
    function draw(c, px, accent, hover, g) {
      brushes.drawMarks(c, px);
      brushes.draw(c, px, hover, g);
      const one = part === 'eyes' && only(() => true);
      const eye = one && fog.eyeOf(ed.shown(one));
      if (!eye) return;
      const span = (eye.span * 180) / Math.PI;
      const turn = (eye.turn * 180) / Math.PI - 90;
      c.save();
      c.lineWidth = 2 * px;
      c.setLineDash([7 * px, 5 * px]);
      c.strokeStyle = '#63d6e8';
      reachPath(c, eye.x, eye.y, eye.near + eye.size * 0.7 - 0.2, span, turn);
      c.stroke();
      if (span) { c.setLineDash([]); c.globalAlpha = 0.16; c.fillStyle = '#f0b85a'; reachPath(c, eye.x, eye.y, 8, span, turn); c.fill(); }
      c.restore();
    }
    // Celular, com a gaveta fechada
    function summary() {
      const now2 = (name, label) => { const b = button(icon(name), 'mp-mat', () => ed.showDrawer(true)); b.append(h('span', '', label), icon('up')); b.setAttribute('aria-label', label + '. Ver as opções'); return b; };
      const again = (key, v) => () => { pen[key] = v; ed.refresh(); };
      const forms = (key, ids) => ids.map((id) => iconButton(K.FORMS[id].icon, K.FORMS[id].name, again(key, id), pen[key] === id));
      const more = ghost('Opções', () => ed.showDrawer(true));
      if (ed.tool() === 'mist') return [now2(brushes.actNow().icon, brushes.actNow().name), ...forms('shape', ['room', 'brush', 'rect', 'circle', 'lasso', 'floor']), ghost('Pronto', ed.release)];
      if (ed.tool() === 'zone') return [now2(K.AREAS[pen.type].icon, K.AREAS[pen.type].name), ...forms('form', ['brush', 'rect', 'circle', 'cone', 'line', 'lasso']), ghost('Cancelar', ed.release)];
      if (ed.tool() === 'rule') return [now2('wall', pen.rule ? WALLS[kindOf(pen.rule)].name : 'Do material'), ...forms('reach', ['brush', 'rect', 'run']), ghost('Pronto', ed.release)];
      const reveal = button(icon(fog.on() ? 'eye' : 'fog'), 'mp-mat', () => { if (!fog.on()) { turn(true); ed.refresh(); return; } part = 'brush'; takeBrush('clear', 'room'); });
      reveal.append(h('span', '', fog.on() ? 'Tirar das salas' : 'Pôr a névoa'));
      const like = fog.on() && button(icon('people'), 'mp-mat', () => { part = 'view'; ed.showDrawer(true); });
      if (like) like.append(h('span', '', 'Ver como'));
      return [reveal, like, more].filter(Boolean);
    }
    // Na busca rápida: [nome, outras palavras, ação, ícone]
    function commands() {
      const s = fog.set();
      const go = (id, fn) => () => { part = id; ed.openMain('fog'); if (fn) fn(); };
      const shapes = (act) => go('brush', () => takeBrush(act, 'room'));
      return [
        fog.on() ? ['Tirar a névoa do mapa', 'fog remover limpar desligar apagar visibilidade tudo', lift, 'eye'] : ['Pôr a névoa no mapa', 'fog ligar voltar visibilidade', () => turn(true), 'fog'],
        ...Object.entries(MODES).filter(([id]) => id !== s.mode).map(([id, m]) => ['Névoa: ' + m.name, 'fog visibilidade modo ligar', () => { set({ mode: id }); ctx.toast('Névoa: ' + m.name + '.'); }, 'fog']),
        ...(fog.on() ? [['group', 'Ver como o grupo']].concat(people().map(([id, name]) => [id, 'Ver como ' + name])).map(([id, name]) => [name, 'prévia jogador tela visão', () => lookAs(id), 'people']) : []),
        who() && ['Voltar à sua tela', 'ver como mestre', () => lookAs(''), 'eye'],
        fog.remembers() && ['Esquecer o que foi explorado', 'memória névoa apagar', () => { [whose, here] = ['', false]; forget(); }, 'clock'],
        ...SKIES.filter(([v]) => v !== ed.scene().dark).map(([v, name]) => ['Luz geral: ' + name, 'escuridão claro escuro hora', () => sky(v), v < 0.5 ? 'sun' : 'moon']),
        fog.on() && ['Tirar a névoa de uma sala', 'fog pincel mostrar abrir revelar', shapes('clear'), 'eye'], ['Pôr a névoa numa sala', 'fog pincel fechar cobrir esconder', shapes('shut'), 'fog'],
        ...Object.entries(K.AREAS).map(([id, x]) => ['Nova área: ' + x.name, 'gatilho zona', go('areas', () => { pen.type = id; ed.setTool('zone', ed.wide()); }), x.icon]),
        !ed.fighting() && ['Passar uma rodada', 'áreas portas memória tempo', pass, 'clock']
      ].filter(Boolean);
    }

    return {
      who, beside, mirror, watchers, panel, lights, keeps, ground, draw, summary, commands, eyeForm, lampForm, wallForm, doorForm, back: () => lookAs(''), part: () => part, brushes, trimRules: brushes.trimRules,
      tracing: brushes.tracing, begin: brushes.begin, follow: brushes.follow, finish: brushes.finish, open: (text, order) => brushes.paint('open', text, order, true),
      destroy() { banner.remove(); nothing.remove(); if (side) side.node.remove(); }
    };
  }

  Object.assign(K, { createVisibility, reachPath, ways, chips, iconThumb, packed, ruleKinds: WALLS });
})();
