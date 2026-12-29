/* =====================================================================
   VORTEX | mapas-tokens.js
   Bonecos em pixel art para os tokens: retos de cima, olhando para baixo, e
   girados para qualquer lado pelo mapas-arte.js, que também põe o contorno, a
   luz e a sombra. Só é baixado quando alguém abre a aba Mapas.
   Índice: 1 Cores · 2 Partes · 3 Espécimes · 4 Figurantes · 5 Criaturas e máquinas
   ===================================================================== */
(function () {
  'use strict';

  const ART = window.VORTEX_MAPAS_ARTE;
  const { K, r, dots, inside, oval, line, slab, disc, glow, stripes, tom } = ART.brush;

  /* ---------- 1. CORES ----------
     Cada boneco diz quais partes dele trocam de cor. A primeira cor da lista é a de origem. */
  const CLOTH = ['#35608f', '#8f2f2b', '#2f7a4d', '#5a4632', '#4a5364', '#1f242e', '#6a45b0', '#b9792a', '#c9d0da'];
  const HAIR = ['#4a3022', '#171a22', '#8a5c3c', '#d3a24a', '#a5432a', '#aab4c2', '#c23b86', '#2a8fb0'];
  const SKIN = ['#d9a077', '#f0c8a4', '#b97f55', '#8c5a39', '#5f3b27'];
  const ETHER = ['#8f7bd8', '#6f9be0', '#5fb8a6', '#c784cf', '#b4bdca'];
  const METAL = ['#8d99a9', '#4a5364', '#b9792a', '#a53a35', '#2f6aa0', '#dfe5ec'];
  const GLOW = ['#5fe3ff', '#5fd38a', '#f2c14e', '#ff5fa8', '#b57bff', '#ff5a4f'];
  const MASS = ['#20222f', '#5a1f2a', '#33235c', '#1f4a35', '#c9d0da'];
  const from = (list, i) => [list[i]].concat(list.filter((_, j) => j !== i)); // a mesma lista, começando por outra cor

  /* ---------- 2. PARTES ----------
     Uma parte é um desenho em letras: C pano ou massa, H cabelo, S pele, M metal, L luz ou olhos (minúscula é a sombra dela, menos
     l, que é o brilho; W, i e n são os tons claros de C, H e M) e os números para cores fixas. Por cima do que já existe ela ganha
     uma linha escura em volta. */
  const FIXED = { 0: K, 1: '#eef1f5', 2: '#3b4352', 3: '#6c7787', 4: '#b4bdca', 5: '#5b3c29', 6: '#8a5c3c', 7: '#d9434a', 8: '#f2c14e', 9: '#232936' };
  function inks(dye) {
    const { cabelo: H, pele: S, metal: M } = dye;
    const [C, L] = [dye.roupa || dye.massa, dye.luz || dye.olhos];
    const set = Object.assign({}, FIXED);
    if (C) Object.assign(set, { C, c: tom(C, -0.34), W: tom(C, 0.26) });
    if (H) Object.assign(set, { H, h: tom(H, -0.32), i: tom(H, 0.28) });
    if (S) Object.assign(set, { S, s: tom(S, -0.24) });
    if (M) Object.assign(set, { M, m: tom(M, -0.36), n: tom(M, 0.34) });
    if (L) Object.assign(set, { L, l: tom(L, 0.55), g: tom(L, -0.35) });
    return set;
  }
  function part(ink, x, y, rows, bare) { // bare: sem a linha em volta
    const each = (fn) => rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] !== '.') fn(x + i, y + j, ink[row[i]] || row[i]); });
    if (!bare) inside(() => each((a, b) => { r(a - 1, b, 3, 1, K); r(a, b - 1, 1, 3, K); }));
    each((a, b, col) => r(a, b, 1, 1, col));
  }
  const HEAD = { // 8 × 8, a testa embaixo
    curto: ['..HHHH..', '.HiiHHH.', 'HiHHHHHH', 'HHHHHHHh', 'HHHHHHHh', 'SHHHHHhS', '.SSSSSs.', '..SSSs..'],
    longo: ['.HHHHHH.', 'HiiHHHHH', 'HiHHHHHh', 'HHHHHHHh', 'HHHHHHHh', 'HHHHHHhh', 'HSSSSSSh', '..SSSs..'],
    preso: ['..HHHH..', '.HiiHHH.', 'HiHHHHHH', 'HHHHHHHh', 'HHHHHHHh', 'hHHhHHHh', 'SSSSSSSs', '..SSSs..'],
    capuz: ['...CC...', '..CWCC..', '.CWCCCc.', 'CWCCCCCc', 'CCCCCCCc', 'Cc0000cc', '.0SSSS0.', '..SSSs..'],
    bone: ['..CCCC..', '.CWWCCc.', 'CWCCCCCc', 'CCCCCCCc', 'HCCCCCch', 'S.cccc.S', '.CCCCCc.', '.cCCCcc.'],
    capacete: ['..MMMM..', '.MnnMMm.', 'MnMMMMMm', 'MMMMMMMm', 'MMMMMMMm', 'm0LLLL0m', '.mLlLLm.', '..mmmm..'],
    robo: ['.MMMMMM.', 'MnnnMMMm', 'MnMMMMMm', 'MMMMMMMm', 'MMMMMMmm', 'M000000m', 'MLlLLLLm', '.mmmmmm.'],
    lente: ['..MMMM..', '.MnnMMm.', 'MnMMMMMm', 'MMMMMMMm', 'MMM00MMm', 'mM0Ll0Mm', '.m0LL0m.', '..m00m..'],
    liso: ['..MMMM..', '.MnnMMM.', 'MnLLLLMm', 'MLMMMMLm', 'MLMMMMLm', 'mMLLLLmm', '.MMMMMm.', '..MMm...'],
    massa: ['..CCCC..', '.CWCCCc.', 'CWCCCCCc', 'CCCCCCCc', 'CCCCCCCc', 'CLLccLLc', '.LLccLL.', '..cccc..']
  };
  // Ombros e braços, 14 de largura a partir de 1, 4. hand: a letra da mão
  const POSE = {
    soltos: ['...CCCCCCCC...', '.CWCCCCCCCCCc.', 'CWCCCCCCCCCCCc', 'CWCCCCCCCCCCCc', 'CCCcCCCCCCcCCc', 'CCc..cccc..cCc', 'CCc........cCc', 'XXx........XXx', '.X..........X.'],
    arma: ['...CCCCCCCC...', '.CWCCCCCCCCCc.', 'CWCCCCCCCCCCCc', 'CWCCCCCCCCCCCc', 'CCCcCCCCCCcCCc', '.CCCccccccCCc.', '..CCC....CCc..', '...CXX..XXc...', '....XX..XX....'],
    abertos: ['...CCCCCCCC...', '.CWCCCCCCCCCc.', 'CWCCCCCCCCCCCc', 'CCCCCCCCCCCCCc', 'CCc.CCCCCC.cCc', 'CC...cccc...Cc', 'CC..........Cc', 'XX..........Xx', 'XX..........Xx']
  };
  function shoulders(ink, pose, hand) {
    const X = hand || 'S';
    part(ink, 1, 4, POSE[pose || 'soltos'].map((row) => row.replace(/X/g, X).replace(/x/g, X.toLowerCase())));
  }
  const pistol = (ink) => part(ink, 2, 11, ['32', '.2', '.2', '.3']);

  /* ---------- 3. ESPÉCIMES ----------
     person() monta alguém de um corpo só: back vem antes dos ombros; gear, entre os ombros e a cabeça; top, por cima de tudo.
     dyes diz as cores que trocam, além de roupa, cabelo e pele (com only, só elas). */
  const PEOPLE = { roupa: CLOTH, cabelo: HAIR, pele: SKIN };
  const person = (name, words, o) => ({ name, words, species: o.species, secret: o.secret, dyes: Object.assign({}, o.only ? {} : PEOPLE, o.dyes), d(W, H, u) {
    const ink = inks(u.dye);
    if (o.back) o.back(ink);
    if (o.body) o.body(ink); else shoulders(ink, o.pose, o.hand);
    if (o.gear) o.gear(ink);
    part(ink, 4, 2, HEAD[o.head] || o.head);
    if (o.top) o.top(ink);
  } });
  const FIGURES = {};
  // grp: o tipo que aparece nos filtros · cat: de que lado ele começa
  const add = (grp, cat, list) => Object.keys(list).forEach((id) => { FIGURES[id] = Object.assign({ id, grp, cat, w: 1, h: 1, up: 2, edge: true }, list[id]); });

  const tail = (ink) => part(ink, 8, -4, ['....HH.', '...HHHh', '...Hh.H', '...Hh..', '..HHh..', '.HHh...', '.HHh...', 'HHh....', 'HHh....']);
  const ears = (ink) => part(ink, 4, 0, ['H.....H.', 'HH...HHh', 'H7H.H7Hh']);
  const WHITE = ['#eef1f5'].concat(GLOW);

  add('Espécimes', 'Aliado', {
    'humano-jaqueta': person('Humano de jaqueta', 'pessoa aventureiro pistola', { species: 'Humano', head: 'curto', gear: pistol }),
    'humano-capuz': person('Humano de capuz', 'pessoa viajante mochila', { species: 'Humano', head: 'capuz', dyes: { roupa: from(CLOTH, 2) }, back(ink) {
      part(ink, 4, 0, ['.666666.', '66666665', '66566565', '65555555', '65555555']);
    } }),
    'robo-blindado': person('Robô blindado', 'lata pesado', { species: 'Robô', head: 'robo', only: true, dyes: { metal: METAL, luz: GLOW }, body(ink) {
      part(ink, 0, 3, ['.MMMM......MMMM.', 'MnnMMm....MnnMMm', 'MnMMMmmmmmMnMMMm', 'MMMMMmMMMmMMMMMm', 'MMMMMmMMMmMMMMMm', 'mMMMmmmmmmmMMMmm', '.mMm........mMm.', '.MMm........MMm.', '.M.M........M.M.', '.2.2........2.2.']);
      part(ink, 1, 5, ['L', 'L'], true);
      part(ink, 14, 5, ['L', 'L'], true);
    } }),
    'robo-agil': person('Robô ágil', 'lata leve antena batedor', { species: 'Robô', head: 'lente', only: true, dyes: { metal: from(METAL, 4), luz: from(GLOW, 2) }, back: (ink) => part(ink, 10, -2, ['L', '3', '3', '3', '3']), body(ink) {
      part(ink, 1, 5, ['.MM........MM.', 'MnMm.2222.MnMm', 'MMMm222222MMMm', '.mm..2222..mm.', '.33........33.', '.33........33.', 'MMm........MMm', 'M.m........M.m']);
    } }),
    'android-liso': person('Android liso', 'robô humanoide careca', { species: 'Android', head: 'liso', hand: 'M', only: true, dyes: { roupa: from(CLOTH, 4), metal: from(METAL, 5), luz: GLOW }, gear(ink) {
      part(ink, 2, 6, ['L..........L', 'L..........L'], true);
    } }),
    'android-cabelo': person('Android com cabelo', 'robô humanoide braço', { species: 'Android', head: 'longo', dyes: { roupa: from(CLOTH, 5), cabelo: from(HAIR, 5), metal: METAL, luz: GLOW }, gear(ink) {
      part(ink, 12, 6, ['nMm', 'M2m', 'MMm', '2M2', 'MMm', 'MM.'], true);
    }, top: (ink) => part(ink, 11, 7, ['L'], true) }),
    'etheriano-manto': person('Etheriano de manto', 'éter mago capa', { species: 'Etheriano', head: 'longo', dyes: { roupa: from(CLOTH, 6), cabelo: from(HAIR, 5), pele: ETHER, luz: from(GLOW, 4) }, body(ink) {
      part(ink, 0, 3, ['....CCCCCCCC....', '..CWCCCCCCCCCc..', '.CWCCCCCCCCCCCc.', 'CWCCCCCCCCCCCCCc', 'CWCCCCCCCCCCCCCc', 'CCCCCCCCCCCCCCCc', '.CCCCCCCCCCCCCc.', '.LCCCCCCCCCCCCL.', '..LLcCCCCCCcLL..', '....LLLLLLLL....']);
    }, top(ink) { part(ink, 0, 12, ['.l.', 'lLL', '.L.']); part(ink, 13, 12, ['.l.', 'lLL', '.L.']); } }),
    'etheriano-cristal': person('Etheriano de cristais', 'éter energia ombros', { species: 'Etheriano', head: 'preso', dyes: { roupa: from(CLOTH, 5), cabelo: from(HAIR, 7), pele: from(ETHER, 1), luz: GLOW }, body(ink) {
      part(ink, 1, 4, ['...SSSSSSSS...', '.SSSCCCCCCSSs.', 'SSSCCCCCCCCSSs', 'SSSCCCCCCCCSSs', 'SSsCCCCCCCCsSs', 'SSs.cccccc.sSs', 'SSs........sSs', 'SSs........SSs', '.S..........S.']);
      part(ink, 0, 1, ['.l...', '.Ll..', 'lLLg.', 'LLLg.', '.Lg..']);
      part(ink, 11, 1, ['...l.', '..Ll.', '.lLLg', '.LLLg', '..Lg.']);
    } }),
    'simbionte-tentaculos': person('Simbionte de tentáculos', 'massa amorfa gosma', { species: 'Simbionte', head: 'massa', only: true, dyes: { massa: MASS, olhos: WHITE }, back(ink) {
      part(ink, -4, -3, ['CC......', 'CCC.....', '.CCC....', '..CCC...', '...CCC..', '....CCC.']);
      part(ink, 12, -3, ['......CC', '.....CCc', '....CCc.', '...CCc..', '..CCc...', '.CCc....']);
      part(ink, -4, 7, ['...CCC', '.CCCC.', 'CCC...', 'CC....', '.C....']);
      part(ink, 14, 7, ['CCc...', '.CCCc.', '...CCc', '....Cc', '....c.']);
    } }),
    'simbionte-laminas': person('Simbionte de lâminas', 'massa amorfa garras', { species: 'Simbionte', head: 'massa', only: true, dyes: { massa: from(MASS, 1), olhos: WHITE }, body(ink) {
      part(ink, 0, 3, ['.C.CCCCCCCCCC.C.', 'CCCWCCCCCCCCCCcc', 'CWCCCCCCCCCCCCCc', 'CWCCCCCCCCCCCCCc', 'CCCcCCCCCCCCcCCc', 'CCc..cccccc..cCc', 'CWc..........CWc', 'CWc..........CWc', '4W4..........4W4', '414..........414', '.14..........14.', '.14..........14.', '.1............1.']);
    } }),
    'neko-agil': person('Neko ágil', 'nyan felino gato cauda', { species: 'Neko', secret: true, head: 'curto', dyes: { roupa: from(CLOTH, 7), cabelo: from(HAIR, 3) }, back: tail, top: ears }),
    'neko-garras': person('Neko de garras', 'nyan felino gato cauda', { species: 'Neko', secret: true, head: 'longo', pose: 'abertos', dyes: { roupa: from(CLOTH, 5), cabelo: from(HAIR, 6) }, back: tail, gear(ink) {
      part(ink, 1, 13, ['1.1.......1.1', '1.1.......1.1'], true);
    }, top: ears })
  });

  /* ---------- 4. FIGURANTES ---------- */
  add('Figurantes', 'NPC', {
    civil: person('Civil', 'pessoa morador cidadão bolsa', { head: 'preso', dyes: { roupa: from(CLOTH, 7) }, gear: (ink) => part(ink, 12, 7, ['666', '656', '665', '555']) }),
    executivo: person('Executivo', 'pessoa terno gravata maleta corporação', { head: 'curto', dyes: { roupa: from(CLOTH, 5), cabelo: from(HAIR, 1) }, gear: (ink) => part(ink, 0, 11, ['.33.', '6666', '6565', '6665', '5555']), top: (ink) => part(ink, 6, 10, ['1771', '.77.', '.7..']) }),
    medica: person('Médica', 'pessoa doutora socorrista cura hospital', { head: 'longo', pose: 'arma', dyes: { roupa: from(CLOTH, 8), cabelo: from(HAIR, 4) }, gear(ink) {
      part(ink, 2, 6, ['.7.', '777', '.7.'], true);
      part(ink, 5, 11, ['111111', '117711', '177771', '117711', '444444']);
    } }),
    cientista: person('Cientista', 'pessoa pesquisador jaleco óculos laboratório', { head: 'curto', pose: 'arma', dyes: { roupa: from(CLOTH, 8), cabelo: from(HAIR, 5), luz: GLOW }, gear: (ink) => part(ink, 5, 11, ['222222', '2lLLL2', '2LLLL2', '2LgLL2', '222222']), top: (ink) => part(ink, 4, 6, ['0ll00ll0'], true) }),
    seguranca: person('Segurança corporativo', 'pessoa guarda vigia cassetete', { head: 'bone', dyes: { roupa: from(CLOTH, 5) }, gear(ink) {
      part(ink, 1, 6, ['88..........88', '88..........88'], true);
      part(ink, 12, 11, ['22', '22', '22', '22', '33']);
    } }),
    soldado: person('Soldado pesado', 'pessoa mercenário tropa rifle capacete', { head: 'capacete', pose: 'arma', dyes: { roupa: from(CLOTH, 2), metal: from(METAL, 1), luz: from(GLOW, 5) }, gear(ink) {
      part(ink, 0, 4, ['.MMM........MMM.', 'MnMMm......MnMMm', 'MMMMm......MMMMm', '.mmm........mmm.']);
      part(ink, 6, 9, ['2222', '2332', '2222', '.22.', '.22.', '.32.', '.22.', '.22.', '.33.']);
    } }),
    hacker: person('Hacker', 'pessoa invasor computador capuz', { head: 'capuz', pose: 'arma', dyes: { roupa: from(CLOTH, 5), luz: from(GLOW, 1) }, gear: (ink) => part(ink, 4, 11, ['33333333', '2lLlLLl2', '2LLlLLL2', '22222222', '39393939', '33333333']), top: (ink) => part(ink, 3, 5, ['LL......LL', 'Lg......Lg'], true) }),
    vendedor: person('Vendedor', 'pessoa comerciante lojista ambulante chapéu', { head: ['.866668.', '86666665', '66866665', '66666665', '66666665', '86666655', '.866655.', '..SSSs..'], pose: 'arma', dyes: { roupa: from(CLOTH, 1) }, gear: (ink) => part(ink, 4, 11, ['66666666', '67787785', '68778875', '55555555']) })
  });

  /* ---------- 5. CRIATURAS E MÁQUINAS ----------
     entry: a criatura do banco oficial, que dá atributos, perícias e barras */
  add('Criaturas', 'Inimigo', {
    saqueador: Object.assign(person('Saqueador de Ferro-Velho', 'sucata bandido máscara', { head: ['..5555..', '.566665.', '56566655', '55665555', '55555555', '20822802', '.288882.', '..2332..'], dyes: { roupa: from(CLOTH, 3), metal: METAL }, back: (ink) => part(ink, 3, -1, ['.3..7..4..', '2333377442', '2322376642', '2222225552']), gear(ink) {
      part(ink, 11, 4, ['.MM.', 'nMMm', 'MMMm', '1mm1']);
      pistol(ink);
    } }), { entry: 'of-npc-saqueador' }),
    drone: { name: 'Drone de Segurança', words: 'voador hélice vigia', entry: 'of-npc-drone', up: 4, dyes: { metal: METAL, luz: from(GLOW, 5) }, d(W, H, u) {
      const ink = inks(u.dye);
      const rotors = [[2, 2], [13, 2], [2, 13], [13, 13]];
      rotors.forEach(([x, y]) => line(x, y, 7.5, 7.5, ink.m, 2));
      rotors.forEach(([x, y], i) => { oval(x - 3, y - 3, 7, 7, '#59657a'); line(x - 2, y + (i % 2 ? 2 : -2), x + 2, y + (i % 2 ? -2 : 2), '#c9d4e2'); r(x, y, 1, 1, K); });
      part(ink, 4, 4, ['..MMMM..', '.MnnMMm.', 'MnMMMMMm', 'MMM88MMm', 'MMM88MMm', 'mMMMMMmm', '.m0Ll0m.', '..0LL0..']);
    } },
    mutante: { name: 'Mutante Radioativo', words: 'radiação tóxico bruto garras', entry: 'of-npc-mutante', dyes: { pele: ['#7d9a4a', '#4f8a5b', '#a58a4a', '#8a6a9a'], roupa: from(CLOTH, 3), luz: ['#b8f04a', '#5fd38a', '#f2c14e', '#ff5a4f'] }, d(W, H, u) {
      const ink = inks(u.dye);
      part(ink, -3, 1, ['....SSSSSSSSSSS.......', '..SSSSSSSSSSSSSSSSS...', '.SSSSLSSSSSCCCCSSSSS..', 'SSSSlLLSSSCCCCCCSSSSs.', 'SSSSSLSSSSCCCCCCCSSSs.', 'SSSSSSSSssCCCCCCcSSSs.', 'SSSLSSs...cccccc.SSSs.', 'SSLlLSs...........SSs.', 'SSSLSSs...........SSs.', 'SSSSSSs...........SSs.', 'sSSSSs............1S1.', '1S1S1s............1.1.', '1.1.1.................', '1.1.1.................']);
      part(ink, 5, 3, ['..SSSS..', '.SSSSSs.', 'SSSLSSSs', 'SSSSSSSs', 'SsSSSSss', 'S7sss7Ss', '.S1111s.', '..ssss..']);
    } },
    mecha: { name: 'Mecha de Contenção', words: 'robô gigante mísseis metralhadora chefe', entry: 'of-npc-mecha', w: 3, h: 3, up: 4, edge: false, dyes: { metal: METAL, luz: from(GLOW, 5) }, d(W, H, u) {
      const { M, m, n, L } = inks(u.dye);
      slab(12, 30, 9, 13, m, true); slab(27, 30, 9, 13, m, true); r(13, 38, 7, 1, K); r(28, 38, 7, 1, K); // pés
      slab(4, 14, 40, 14, m); // ombros
      slab(0, 18, 11, 22, M); slab(1, 34, 9, 12, m, true); [2, 5, 8].forEach((x) => slab(x - 1, 40, 3, 13, '#3b4352', true)); r(1, 44, 9, 2, '#6c7787'); // metralhadora
      slab(37, 18, 11, 18, M); slab(36, 34, 5, 10, m, true); slab(44, 34, 5, 10, m, true); r(38, 42, 1, 4, n); r(46, 42, 1, 4, n); // garra
      slab(2, 6, 13, 13, M, true); slab(33, 6, 13, 13, M, true);
      [[4, 8], [9, 8], [4, 13], [9, 13], [35, 8], [40, 8], [35, 13], [40, 13]].forEach(([x, y]) => { r(x, y, 4, 4, K); r(x + 1, y + 1, 2, 2, '#d9434a'); }); // mísseis
      slab(13, 5, 22, 30, M); r(15, 7, 18, 2, n); stripes(15, 10, 18, 3, '#f2c14e', K);
      slab(16, 1, 5, 7, '#3b4352', true); slab(27, 1, 5, 7, '#3b4352', true); // escapamentos
      slab(17, 15, 14, 16, '#1a3f63'); r(19, 17, 10, 6, '#5fe3ff'); r(19, 17, 4, 2, '#eef1f5'); r(23, 17, 1, 13, K); r(19, 25, 10, 4, '#2a8fb0'); // cabine
      glow(15, 32, 3, 2, L); glow(30, 32, 3, 2, L);
    } },
    abismo: { name: 'Criatura do Abismo', words: 'monstro horror pernas dentes', w: 2, h: 2, up: 3, dyes: { pele: ['#2c2140', '#3d1a24', '#17343a', '#35301e'], olhos: from(GLOW, 4) }, d(W, H, u) {
      const ink = inks({ roupa: u.dye.pele, olhos: u.dye.olhos });
      const { C, c, W: light, L, l } = ink;
      const limb = (list) => { for (let i = 0; i < list.length - 1; i++) line(...list[i], ...list[i + 1], i ? c : C, i ? 2 : 3); };
      [[[11, 12], [4, 8], [-1, 13]], [[10, 16], [2, 17], [-2, 24]], [[11, 20], [5, 25], [4, 33]], [[21, 12], [28, 8], [33, 13]], [[22, 16], [30, 17], [34, 24]], [[21, 20], [27, 25], [28, 33]], [[13, 8], [9, 1], [13, -3]], [[19, 8], [23, 1], [19, -3]]].forEach(limb);
      oval(8, 4, 16, 22, C); oval(10, 5, 9, 13, light); oval(11, 7, 10, 13, C);
      for (let i = 0; i < 6; i++) r(12 + (i % 2), 6 + i * 2, 7, 1, c);
      part(ink, 9, 18, ['.CCCCCCCCCCCC.', 'CCCCCCCCCCCCCc', 'CLlCCLLCCLlCCc', 'CLLCCLLCCLLCCc', 'CCCCCCCCCCCCCc', '.C0000000000c.', '.01.1.1.1.1.0.', '.00000000000..', '..1.1.1.1.1...']);
      dots([[12, 9], [18, 11], [14, 15]], L, 2, 2); dots([[12, 9], [18, 11], [14, 15]], l);
    } }
  });

  add('Máquinas', 'Inimigo', {
    torreta: { name: 'Torreta', words: 'metralhadora automática sentinela arma', up: 3, edge: false, dyes: { metal: METAL, luz: from(GLOW, 5) }, d(W, H, u) {
      const { M, m, L } = inks(u.dye);
      [[0, 1], [12, 1], [0, 11], [12, 11]].forEach(([x, y]) => slab(x, y, 4, 4, m, true));
      line(2, 3, 13, 12, K, 3); line(13, 3, 2, 12, K, 3);
      slab(4, 9, 3, 11, '#3b4352', true); slab(9, 9, 3, 11, '#3b4352', true); r(5, 17, 1, 2, '#6c7787'); r(10, 17, 1, 2, '#6c7787');
      disc(1, 1, 14, M); slab(11, 4, 5, 6, '#5a4632', true); r(12, 6, 3, 1, '#f2c14e'); r(12, 8, 3, 1, '#f2c14e');
      slab(5, 4, 6, 6, m); glow(7, 7, 2, 2, L);
    } },
    'cao-robo': { name: 'Cão-robô', words: 'cachorro patrulha quatro patas', dyes: { metal: METAL, luz: GLOW }, d(W, H, u) {
      part(inks(u.dye), 2, -1, ['.....L......', '.....3......', 'MM...3...MMm', 'MMm.MMMM.MMm', '22mMnnMMm.22', '22.MnMMMm.22', '...MMMMMm...', '...m2222m...', '...MMMMMm...', '...MMMMMm...', 'MM.MMMMMm.Mm', 'MMmmMMMmmMMm', '22..2222..22', '22.MnMMMm.22', '...MMMMMm...', '...0LlLL0...', '...mMMMmm...', '....m..m....']);
    } },
    escolta: { name: 'Escolta blindada', words: 'veículo blindado tanque carro canhão', w: 4, h: 4, up: 4, edge: false, dyes: { metal: from(METAL, 1), luz: GLOW }, d(W, H, u) {
      const { M, m, n, L } = inks(u.dye);
      [[12, 6], [47, 6], [12, 26], [47, 26], [12, 44], [47, 44]].forEach(([x, y]) => slab(x, y, 6, 13, '#1c2230', true)); // rodas
      slab(15, 2, 34, 60, M); r(17, 4, 30, 1, n); r(17, 13, 30, 1, m); r(17, 45, 30, 1, m);
      dots([[18, 6], [31, 6], [44, 6], [18, 57], [44, 57]], m, 2, 2);
      stripes(18, 8, 28, 3, '#f2c14e', K);
      slab(19, 46, 26, 9, '#1a3f63', true); r(21, 48, 10, 4, '#5fe3ff'); r(33, 48, 10, 4, '#2a8fb0'); r(31, 47, 2, 7, K); // para-brisa
      slab(17, 57, 30, 6, m, true); glow(18, 59, 6, 3, '#ffe9a8'); glow(40, 59, 6, 3, '#ffe9a8'); r(27, 59, 10, 1, K); r(27, 61, 10, 1, K);
      slab(27, 34, 3, 22, '#3b4352', true); slab(34, 34, 3, 22, '#3b4352', true); // canos da torre
      disc(20, 18, 24, m); slab(25, 21, 14, 17, M); r(27, 23, 10, 1, n); glow(30, 33, 4, 3, L); slab(28, 25, 8, 6, '#3b4352'); // torre no teto
    } }
  });

  // robot: é uma máquina, sem o calor de quem está vivo (os radares, em mapas-sentidos.js)
  Object.values(FIGURES).filter((d) => d.grp === 'Máquinas' || d.species === 'Robô' || ['drone', 'mecha'].includes(d.id)).forEach((d) => { d.robot = true; });
  ART.FIGURES = FIGURES;
  ART.DYES = { roupa: 'Roupa', cabelo: 'Cabelo', pele: 'Pele', massa: 'Massa', metal: 'Metal', olhos: 'Olhos', luz: 'Luz' }; // nome de cada parte que troca de cor
})();
