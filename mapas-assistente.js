/* =====================================================================
   VORTEX | mapas-assistente.js
   O Assistente de combate: o que o mapa mede e sugere enquanto a arena luta. A distância e a faixa, a cobertura, quem está numa área, quem está
   flanqueado, até onde dá para andar e avançar, e quem pode reagir quando alguém sai do alcance dele. As contas são as do livro (regras.js), e
   as linhas do tiro vêm da névoa (mapas-nevoa.js). A ficha é da arena (app.js): ela pergunta daqui e mostra a sugestão para a mesa confirmar.

   Quem mestra liga e desliga em cada mapa, em scene.play.assist: { on, move, range, cover, area, flank, react, ask }. Desligado, nada daqui aparece.
   Um mapa em que ninguém escolheu começa como o último da campanha, assim que um combate abre nele.
   Um token guarda só quanto já andou na vez dele, para todos os aparelhos contarem igual: walk: { k: o combate, a rodada e a vez, m: metros,
   over: quantos passaram do que ele podia }. O flanqueado não se guarda: cada aparelho vê pelos tokens que enxerga.
   Índice: 1 As escolhas · 2 Quem luta · 3 O tiro · 4 Área · 5 Flanqueado · 6 Andar · 7 Quanto já andou · 8 Avançar · 9 Sair do alcance · 10 No mapa ·
   11 O cartão da mira · 12 Painel
   ===================================================================== */
(function () {
  'use strict';

  const M = window.VORTEX_MAPAS_MOTOR;
  const V = window.VORTEX_MAPAS_VISAO;
  const A = window.VORTEX_MAPAS_ALTURA;
  const ART = window.VORTEX_MAPAS_ARTE;
  const K = window.VORTEX_MAPAS.kit;
  const { ctx, h, icon, iconButton, button, ghost, primary, check, segmented, fail, cellsIn, boxAt, touches, TALL } = K;

  /* ---------- 1. AS ESCOLHAS ----------
     move: 'warn' avisa quem passa do deslocamento, 'stop' barra quem joga e '' não mede · range: a faixa sai da distância · cover: a cobertura sai
     das linhas do tiro · area: quem uma granada ou uma ação em área pega · flank: a marca de flanqueado · react: o aviso do ataque de oportunidade ·
     ask: a mesa confirma antes de cada tiro. O mapa guarda on e o que não é igual a isto */
  const PLAIN = { on: false, move: 'warn', range: true, cover: true, area: true, flank: true, react: false, ask: true };
  const pickedIn = (scene) => (scene.play || {}).assist; // undefined: quem mestra ainda não escolheu
  const assistOf = (scene) => Object.assign({}, PLAIN, pickedIn(scene));
  const PARTS = [
    ['move', 'steps', 'Deslocamento', 'Pinta até onde dá para andar na vez e conta os metros.'],
    ['range', 'range', 'Alcance', 'Mede a distância até o alvo e escolhe a faixa.'],
    ['cover', 'shield', 'Cobertura', 'Traça quatro linhas até o alvo e deixa pronta a CD da Acuidade.'],
    ['area', 'blast', 'Área', 'Mostra a área de uma granada ou de uma ação e marca quem está nela.'],
    ['flank', 'flank', 'Flanqueado', 'Marca quem tem inimigos adjacentes em lados opostos.'],
    ['react', 'react', 'Ataque de oportunidade', 'Avisa quem pode reagir quando alguém sai do alcance dele.']
  ];
  const BANDS = [10, 100, 1000, 5000]; // onde acabam Curto, Médio, Longo e Muito longo, em metros. Daí em diante é Horizonte
  const STILL = ['Imóvel', 'Agarrado', 'Inconsciente', 'Paralisado']; // não anda por conta própria
  const SLOW = ['Agarrando', 'Afetado: pernas']; // metade do deslocamento
  const OUT = ['Inconsciente', 'Paralisado']; // não age, então não flanqueia, não barra e não reage
  const [NEAR, WIDE] = [30, 120]; // até quantos metros se procura um caminho: primeiro perto, que é rápido
  const AROUND = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]];
  const [COS, SIN] = [2 / Math.sqrt(5), 1 / Math.sqrt(5)]; // o cone tem a largura igual à distância
  const [GO, MORE, OVER, SAFE] = ['99, 214, 232', '242, 201, 76', '255, 107, 87', '116, 217, 159'];
  const VAGUE = 'Um vulto'; // quem se vê, sem saber quem é
  const tint = (color, a) => 'rgba(' + color + ', ' + a + ')';
  const cellOf = (p) => [Math.floor(p.x), Math.floor(p.y)];
  const listed = (names) => names.join(', ').replace(/, ([^,]*)$/, ' e $1');
  // Quanto as linhas do tiro protegem o alvo: 0 nada, 1 parcial, 2 meia, 3 completa
  function shelter(lines) {
    const held = (grade) => lines.filter((q) => q.grade >= grade).length;
    return held(3) === lines.length ? 3 : held(2) > 1 ? 2 : held(1) ? 1 : 0;
  }

  /* ed: o que o editor empresta, o mesmo do painel Visibilidade (mapas-visibilidade.js), com stairs: quem pinta lugares no mapa para um toque
     escolher (mapas-escadas.js), itemNow, mayMove(token): se esta pessoa mexe nele, faces(token, dx, dy): para onde um boneco se vira, e bringIn(pontos).
     Da campanha (mapas-campanha.js) vêm o turno, a mira e o que a arena sabe de cada um: camp.paces(id): quantos deslocamentos a vez dele dá,
     { first: com a ação de movimento, all: com a padrão também }, camp.walked(id, n, aqui): quantos ele já usou, e se foi este aparelho que moveu, e
     camp.redraw(): refaz os comandos, quando quem mestra liga ou desliga uma parte */
  function createAssist(ed) {
    const { gm, camp, links, fog, areas, stairs } = ed;
    const LAST = 'vortex.maps.assist.' + (camp ? camp.id : ''); // o que quem mestra escolheu por último nesta campanha, neste aparelho
    const lastPick = () => { try { return JSON.parse(localStorage.getItem(LAST)); } catch (e) { return null; } }; // null: nunca escolheu
    const set = () => assistOf(ed.scene());
    const on = (part) => { if (!ed.live || !camp) return false; const a = set(); return a.on && (!part || Boolean(a[part])); };
    function save(patch) {
      const next = Object.assign(set(), patch);
      const assist = Object.fromEntries(Object.entries(next).filter(([key, v]) => key === 'on' || v !== PLAIN[key]));
      ed.setScene({ play: Object.assign({}, ed.scene().play, { assist }) });
      try { localStorage.setItem(LAST, JSON.stringify(assist)); } catch (e) { /* sem espaço: o próximo mapa pergunta de novo */ }
    }

    /* ---------- 2. QUEM LUTA ---------- */
    const unit = () => ed.scene().grid.unit || A.CASE;
    const tokens = () => ed.scene().items.filter((it) => it.k === 'token');
    const level = (it) => ed.order(it.f);
    const idOf = (it) => camp.keyOf(it);
    const tokenOf = (id) => tokens().find((it) => idOf(it) === id) || null;
    const rec = (it) => links.who(it) || {};
    const sight = (it) => (gm ? 2 : fog.sight(it, 'me')); // 0, 1 um vulto, 2 tudo
    const seen = (it) => sight(it) > 0;
    const dim = (it) => Boolean(it) && sight(it) === 1;
    const nameOf = (it) => (dim(it) ? VAGUE : rec(it).name || it.name || 'Alguém');
    const bold = (it) => h('strong', '', nameOf(it));
    const called = (x) => (dim(tokenOf(x.id)) ? VAGUE : x.name); // alguém da arena, { id, name }, como quem joga vê aqui
    function named(list) { // os nomes no meio de uma frase. list: gente da arena ou { it: um token, name }
      const vague = list.filter((x) => dim(x.it || tokenOf(x.id)));
      return listed(list.filter((x) => !vague.includes(x)).map((x) => x.name).concat(vague.length > 1 ? vague.length + ' vultos' : vague.length ? 'um vulto' : []));
    }
    const people = (its) => named(its.map((it) => ({ it, name: nameOf(it) })));
    const tagged = (it, names) => (rec(it).tags || it.tags || []).some((t) => names.includes(t.n));
    const able = (it) => !rec(it).down && !tagged(it, OUT);
    const against = (a, b) => { const [p, q] = [rec(a).side, rec(b).side]; return Boolean(p && q) && p !== q; };
    const riseOf = (a, b) => A.riseTo(ed.scene(), a, b);
    const beside = (a, b) => M.cellsBetween(a, b, ed.scene().grid) <= 1;
    const near = (a, b) => beside(a, b) && Math.abs(riseOf(a, b)) < TALL;
    // De quem é a vez, e o nome dela, que não se repete: { id, key }, ou null sem combate
    function turnNow() {
      const t = camp.turn();
      const x = t && t.list.find((q) => q.now);
      return x ? { id: x.id, key: [t.sid, t.round, t.at].join(':'), round: t.round } : null;
    }

    /* ---------- 3. O TIRO ----------
       O que o mapa sabe de um ataque, pelas ids da arena, ou null quando um dos dois não está aqui ou quem joga não vê o alvo:
       { metres, band: a faixa, de 0 a 4, near: estão adjacentes, cover: de 0 a 3, hide: a dificuldade para achar quem se escondeu, se quem ataca ainda
       não achou } */
    function foundBy(a, list) { // list: hide.found, de mapas-sentidos.js. O que uma ficha do grupo acha vale para todas
      const own = fog.given(a).concat(a.char || []);
      return list.some((id) => id === a.id || own.includes(id) || (id === K.GROUP && own.length > 0));
    }
    function measure(from, to) {
      const [a, b] = [tokenOf(from), tokenOf(to)];
      if (!a || !b || a === b || !seen(b)) return null;
      const metres = A.metresTo(ed.scene(), M.cellsBetween(a, b, ed.scene().grid), riseOf(a, b));
      return { metres, band: bandOf(metres), near: near(a, b), cover: shelter(fog.shot(a, b)), hide: b.hide && !foundBy(a, b.hide.found || []) ? b.hide.n : 0 };
    }
    let known = null; // o que já se mediu com o mapa e as escolhas de agora: { items, play, version, map }
    function stamp() { // muda quando uma medida pode ter mudado
      const { items, play } = ed.scene();
      const version = fog.version();
      if (!known || known.items !== items || known.play !== play || known.version !== version) known = { items, play, version, map: new Map() };
      return known;
    }
    function facts(from, to) {
      const { map } = stamp();
      const key = from + ' ' + to;
      if (!map.has(key)) map.set(key, measure(from, to));
      return map.get(key);
    }
    const bandOf = (metres) => BANDS.concat(Infinity).findIndex((top) => metres <= top + 0.01);

    /* ---------- 4. ÁREA ----------
       A arena mira uma área: { id: quem ataca, r: metros, shape: 'circle' | 'cone' | 'line', self: ela sai de quem ataca }. at é onde fica o meio dela
       ou, num cone e numa linha, para onde ela aponta: { x, y, f }, ou null enquanto ninguém tocou no mapa */
    let zone = null; // { of: a área da arena, at, got: quem ela pegou }
    function zoneNow() {
      const a = on('area') && camp.aim();
      if (!a || !a.area) { zone = null; return null; }
      if (!zone || zone.of !== a.area) zone = { of: a.area, at: null };
      return zone;
    }
    const isAura = (a) => a.self && a.shape === 'circle'; // em volta de quem ataca: não há o que escolher
    // O ponto de um toque, no andar que está na tela
    function pointOf(a, p) {
      const sc = ed.scene();
      const q = a.self ? { x: p.x, y: p.y } : M.snap(Object.assign({}, sc.grid, { snap: true }), p.x, p.y, 1, 1);
      return { x: q.x, y: q.y, f: (M.landing(sc, ...cellOf(q), ed.floor().order, true) || ed.floor()).id };
    }
    const lengthOf = (a, by) => a.r / unit() + (a.self ? ((by.size || 1) - 1) / 2 : 0); // em casas. A de quem é grande começa na beirada dele
    const turnOf = (by, at) => Math.atan2(at.y - by.y, at.x - by.x);
    // Se a área encosta num token. by: quem ataca
    function catches(a, by, at, q) {
      const sc = ed.scene();
      const from = a.self ? by : at;
      const [dx, dy] = [q.x - from.x, q.y - from.y];
      const z = A.feetOf(sc, from).feet + (a.self ? 1 : 0);
      const { feet } = A.feetOf(sc, q);
      const gap = Math.max(0, feet - z, z - feet - A.EYE) / unit(); // quem está mais alto ou mais baixo fica mais longe
      if (Math.hypot(dx, dy, gap) > lengthOf(a, by) + M.tokenRadius(q) + 0.01) return false;
      if (a.shape === 'circle') return true;
      const turn = turnOf(by, at);
      const [along, off] = [dx * Math.cos(turn) + dy * Math.sin(turn), Math.abs(dy * Math.cos(turn) - dx * Math.sin(turn))];
      const wide = ((q.size || 1) - 1) / 2;
      return along > 0 && (a.shape === 'line' ? off <= 0.6 + wide : off * COS - along * SIN <= 0.3 + wide);
    }
    // Quem ela pega, entre os alvos que se vê: [{ it, safe: nenhuma linha chega nele a partir do centro }]
    function caught(a, at) {
      const by = tokenOf(a.id);
      if (!by) return [];
      const { valid } = camp.aim();
      return tokens().filter((q) => valid.includes(idOf(q)) && seen(q) && catches(a, by, at, q)).map((q) => ({ it: q, safe: shelter(fog.shot(a.self ? by : at, q)) === 3 }));
    }
    const listOf = (got) => got.map((q) => q.it.id + (q.safe ? '-' : '')).join();
    function place(z, at) {
      const by = tokenOf(z.of.id);
      if (!by) throw fail('Quem ataca não está neste mapa.');
      z.at = at;
      const got = caught(z.of, at);
      z.got = listOf(got);
      const metres = z.of.self ? 0 : A.metresTo(ed.scene(), M.cellsBetween(by, at, ed.scene().grid), riseOf(by, at));
      camp.zone(got.filter((q) => !q.safe).map((q) => idOf(q.it)), { metres, band: bandOf(metres), safe: people(got.filter((q) => q.safe).map((q) => q.it)), own: !z.of.self && catches(z.of, by, at, by) });
      ed.redraw();
    }
    const placing = () => Boolean(zoneNow());
    const follows = () => on() && camp.aiming(); // o desenho acompanha o ponteiro
    // Um toque no mapa. mark: o token embaixo dele. O primeiro põe a área; depois, um token entra ou sai dela, e o chão muda ela de lugar
    function tap(p, mark) {
      const z = zoneNow();
      if (z.at && mark && camp.pick(mark)) return;
      if (!isAura(z.of)) place(z, pointOf(z.of, p));
    }

    /* ---------- 5. FLANQUEADO ----------
       Dois inimigos de pé, adjacentes, um de cada lado: a linha entre os dois entra por um lado do alvo e sai pelo lado oposto */
    function across(p, q, it) {
      if (ed.scene().grid.type === 'hex') {
        const [a, b] = [p, q].map((x) => Math.atan2(x.y - it.y, x.x - it.x));
        return Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) >= (Math.PI * 7) / 8 - 0.01;
      }
      const half = (it.size || 1) / 2 + 0.1;
      const sides = [[p.x, q.x, it.x], [p.y, q.y, it.y]].map(([a, b, mid]) => { const d = b - a || 1e-9; const [m, n] = [(mid - half - a) / d, (mid + half - a) / d]; return [Math.min(m, n), Math.max(m, n)]; });
      const [come, leave] = [Math.max(sides[0][0], sides[1][0]), Math.min(sides[0][1], sides[1][1])];
      return come < leave && sides.some(([a, b]) => a > come - 0.02 && b < leave + 0.02);
    }
    let flanks = null; // { items, people, stamp, map: token -> os dois que flanqueiam ele }
    function flankOf(it) {
      if (!on('flank')) return null;
      const { items } = ed.scene();
      const [people, stamp] = [camp.people(), fog.version()];
      if (!flanks || flanks.items !== items || flanks.people !== people || flanks.stamp !== stamp) {
        flanks = { items, people, stamp, map: new Map() };
        if (camp.turn()) {
          const all = tokens().filter((q) => rec(q).side && seen(q));
          all.filter((q) => !rec(q).down).forEach((q) => {
            const foes = all.filter((x) => against(x, q) && able(x) && near(x, q));
            const pair = foes.flatMap((x, i) => foes.slice(i + 1).filter((y) => across(x, y, q)).map((y) => [x, y]))[0];
            if (pair) flanks.map.set(q.id, pair);
          });
        }
      }
      return flanks.map.get(it.id) || null;
    }
    // O que o pintor mostra de um token, com a marca de flanqueado junto das condições. r: o de links.who
    const FLANKED = 'Flanqueado';
    const mark = (r, it) => (r && r.marks && flankOf(it) && !r.tags.some((t) => t.n === FLANKED) ? Object.assign({}, r, { marks: [K.shortOf(FLANKED)].concat(r.marks) }) : r);

    /* ---------- 6. ANDAR ----------
       O caminho mais barato de um token, em metros: cada casa vale a medida da grade, o terreno difícil custa o dobro, subir custa a altura e
       passar por cima de uma mureta, 1 m. Parede, porta fechada e inimigo de pé barram; aliado deixa passar, mas ninguém para em cima dele */
    const soils = new Map(); // altura do mapa: { stamp, slow: as casas de terreno difícil }
    function slowIn(order) {
      const stamp = fog.version();
      if (soils.has(order) && soils.get(order).stamp === stamp) return soils.get(order).slow;
      const { rows, f, box } = fog.level(order);
      const slow = V.emptySet(box);
      for (let y = 0; y < box.h; y++) {
        const line = rows[y + box.y] || '';
        for (let x = 0; x < box.w; x++) {
          const c = line[x + box.x];
          if (M.isWall(c) ? ART.WALLS[c].leaves && !f.move[y * box.w + x] : (ART.FLOORS[c] || {}).hard) slow[y * box.w + x] = 1;
        }
      }
      const put = (it, v) => V.fillSet(slow, box, M.cellsOf(it).rects, v);
      ed.scene().items.filter((it) => it.k === 'area' && level(it) === order).forEach((it) => {
        if (it.t === 'wall') put(it, it.rule && it.rule.kind === 'woods' ? 1 : 0);
        else if (it.t === 'rough' && !it.off && (gm || fog.sees(it, 'me', 1)) && !(it.low >= A.EYE) && !(it.high <= 0)) put(it, 1);
      });
      soils.set(order, { stamp, slow });
      return slow;
    }
    // As casas em que o meio de um token não cabe por causa dos outros. who(q): quais contam
    function heldBy(token, who) {
      const { box } = fog.level(level(token));
      const [size, cx, cy] = [token.size || 1, ...cellOf(token)];
      const out = new Set();
      tokens().filter((q) => q.id !== token.id && level(q) === level(token) && seen(q) && who(q) && Math.abs(riseOf(token, q)) < TALL).forEach((q) => {
        cellsIn(boxAt(q.size || 1, q), Math.ceil(size / 2)).forEach(([x, y]) => { const i = V.spotIn(box, x, y); if (i >= 0 && touches(size, { x: token.x + x - cx, y: token.y + y - cy }, q)) out.add(i); });
      });
      return out;
    }
    const stands = (q) => !rec(q).down;
    /* O passo de um token de uma casa para a vizinha: devolve o que ele custa, em metros, ou 0 se não dá. whole: o corpo inteiro precisa passar */
    function stepper(token, whole) {
      const order = level(token);
      const { rows, f, box } = fog.level(order);
      const slow = slowIn(order);
      const climb = fog.climbOf(token, order);
      const flies = Boolean(climb) && climb.z !== null;
      const [cx, cy] = cellOf(token);
      const body = whole && token.size > 1 ? cellsIn(boxAt(token.size, token), 0).map(([x, y]) => [x - cx, y - cy]) : [[0, 0]];
      const hex = ed.scene().grid.type === 'hex';
      const step = unit();
      const open = (x, y, dx, dy) => body.every(([a, b]) => { const [i, j] = [V.spotIn(box, x + a, y + b), V.spotIn(box, x + a + dx, y + b + dy)]; return i >= 0 && j >= 0 && V.steps(f, i, j, climb); });
      const cost = (x, y, dx, dy) => {
        if (!open(x, y, dx, dy)) return 0;
        const [i, j] = [V.spotIn(box, x, y), V.spotIn(box, x + dx, y + dy)];
        let v = step * (hex ? Math.hypot(dx, dy) : 1);
        if (flies) return v;
        if (body.some(([a, b]) => slow[V.spotIn(box, x + dx + a, y + dy + b)])) v *= 2;
        const up = climb ? climb.to[j] - climb.from[i] : 0;
        if (up > 0.5) v += up;
        if (f.crests.has(j) ? !f.crests.has(i) : (f.mark[i] || f.mark[j]) && V.fenced(f, i, j, (d) => Boolean(d.crest))) v += 1;
        return v;
      };
      // No ar não se anda: quem sai do piso de um andar de cima cai ali
      return { box, cost, ends: (x, y) => order !== 0 && !flies && M.cellAt(rows, x, y) === M.EMPTY };
    }
    /* Até onde ele chega, casa por casa: { box, cost: metros, before(i): as casas de onde se chega em i por esse preço, nenhuma na dele mesmo }.
       far: até quantos metros procurar · tight: os inimigos barram e o corpo inteiro precisa passar */
    function spread(token, far, tight) {
      const { box, cost: price, ends } = stepper(token, tight);
      const { w } = box;
      const edge = M.extentOf(ed.scene()); // ninguém dá a volta numa parede por fora do mapa
      const order = level(token);
      const known = gm || !fog.on() ? () => true : (x, y) => fog.knows('me', order, x, y) > 0;
      const shut = tight ? heldBy(token, (q) => against(token, q) && able(q)) : new Set();
      const cost = new Float64Array(w * box.h).fill(Infinity);
      const queue = []; // casas pela distância, de meio em meio metro
      const put = (i, v) => {
        if (v > far + 0.01 || v >= cost[i] - 1e-6) return;
        const n = Math.floor(v * 2);
        cost[i] = v;
        while (queue.length <= n) queue.push([]);
        queue[n].push(i);
      };
      const spot = (i) => [(i % w) + box.x, Math.floor(i / w) + box.y];
      const start = V.spotIn(box, ...cellOf(token));
      if (start >= 0) put(start, 0);
      for (let n = 0; n < queue.length; n++) while (queue[n].length) {
        const i = queue[n].pop();
        const [x, y] = spot(i);
        if (Math.floor(cost[i] * 2) !== n || (i !== start && ends(x, y))) continue; // já se chegou aqui por menos, ou é uma queda
        for (const [dx, dy] of AROUND) {
          const j = V.spotIn(box, x + dx, y + dy);
          if (j < 0 || cost[j] <= cost[i] || shut.has(j) || V.spotIn(edge, x + dx, y + dy) < 0 || !known(x + dx, y + dy)) continue;
          const v = price(x, y, dx, dy);
          if (v) put(j, cost[i] + v);
        }
      }
      const before = (i) => AROUND.map(([dx, dy]) => {
        const [x, y] = [spot(i)[0] - dx, spot(i)[1] - dy];
        const j = V.spotIn(box, x, y);
        const v = j >= 0 && cost[j] < cost[i] && (j === start || !ends(x, y)) ? price(x, y, dx, dy) : 0;
        return v && Math.abs(cost[j] + v - cost[i]) < 1e-5 ? j : -1;
      }).filter((j) => j >= 0);
      return { box, cost, before };
    }
    let fields = null; // os do último token medido: { key, people, made: Map }
    function fieldOf(token, far, tight) {
      const key = [token.id, token.x, token.y, token.f, token.up, token.size, fog.version()].join();
      const people = camp.people(); // quem cai, desmaia ou troca de time deixa de barrar
      if (!fields || fields.key !== key || fields.people !== people) fields = { key, people, made: new Map() };
      const kind = far + (tight ? ' t' : '');
      if (!fields.made.has(kind)) fields.made.set(kind, spread(token, far, tight));
      return fields.made.get(kind);
    }
    const nearOf = (token) => Math.max(NEAR, Math.ceil((moveOf(token) || 0) * 2)); // cobre as duas ações
    /* O caminho de um token até um ponto da altura dele: { metres, way: as casas, com a de onde ele sai, field }. Entre os que custam o mesmo, o mais
       perto da linha reta. Sem caminho a pé vale a linha reta */
    function wayTo(token, p) {
      const [[sx, sy], [gx, gy]] = [cellOf(token), cellOf(p)];
      for (const [far, tight] of [[nearOf(token), true], [WIDE, true], [WIDE, false]]) {
        const field = fieldOf(token, far, tight);
        const { box, cost, before } = field;
        const goal = V.spotIn(box, gx, gy);
        if (goal < 0 || cost[goal] === Infinity) continue;
        const spot = (i) => [(i % box.w) + box.x, Math.floor(i / box.w) + box.y];
        const off = (i) => { const [x, y] = spot(i); return Math.abs((gx - sx) * (y - sy) - (gy - sy) * (x - sx)); };
        const way = [];
        for (let i = goal; i !== undefined; i = before(i).sort((m, n) => off(m) - off(n))[0]) way.unshift(spot(i));
        return { metres: tidy(cost[goal]), way, field };
      }
      return { metres: M.cellsBetween({ x: token.x, y: token.y }, { x: p.x, y: p.y }, ed.scene().grid) * unit(), way: null };
    }
    const tidy = (v) => (ed.scene().grid.type === 'hex' ? Math.round(v / unit()) * unit() : Math.round(v * 100) / 100); // no hexágono vale a linha reta, em casas inteiras

    // Quantos metros ele anda com um deslocamento
    function moveOf(token) {
      const { move, down } = rec(token);
      return !move || down || tagged(token, STILL) ? 0 : tagged(token, SLOW) ? move / 2 : move;
    }
    /* O que ele ainda pode andar: { move, walked, now: metros só com a ação de movimento, more: com a padrão também, first e all: os mesmos, desde o
       começo da vez }. Fora da vez dele, o turno inteiro */
    function budget(token) {
      const now = turnNow();
      const own = Boolean(now) && now.id === idOf(token);
      const move = moveOf(token);
      const walked = own ? walkOf(token, now.key).m : 0;
      const paces = own ? camp.paces(now.id) : { first: 1, all: 2 };
      const [first, all] = [paces.first * move, paces.all * move];
      return { move, walked, first, all, now: Math.max(0, first - walked), more: Math.max(0, all - walked) };
    }

    /* ---------- 7. QUANTO JÁ ANDOU ----------
       Anotado no token de quem está na vez, na mesma mudança que move ele: assim desfazer devolve os metros junto */
    const walkOf = (token, key) => (token.walk && token.walk.k === key ? token.walk : { m: 0, over: 0 });
    const counts = () => on('move') || on('react');
    const tolls = new Map(); // token: quantos metros vale a próxima mudança dele, quando ele não vai andando: a escada, o salto, o empurrão
    const toll = (id, metres) => { tolls.set(id, metres); };
    const moved = (a, b) => a.x !== b.x || a.y !== b.y || a.f !== b.f;
    // ops: as mudanças do editor. Devolve elas com os metros de quem está na vez
    function count(ops) {
      const now = counts() ? turnNow() : null;
      const out = !now ? ops : ops.map((op) => {
        const { before: a, after: b } = op;
        if (op.t !== 'item' || !a || !b || b.k !== 'token' || !moved(a, b) || idOf(b) !== now.id) return op;
        const metres = tolls.has(b.id) ? tolls.get(b.id) : wayTo(a, b).metres;
        if (!metres) return op;
        const { all } = budget(a);
        const m = Math.round((walkOf(a, now.key).m + metres) * 10) / 10;
        const over = Math.round((m - all) * 10) / 10;
        return Object.assign({}, op, { after: Object.assign({}, b, { walk: Object.assign({ k: now.key, m }, on('move') && over > 0 && { over }) }) });
      });
      tolls.clear();
      return out;
    }
    // Com o deslocamento bloqueado, até onde quem joga leva o próprio token: o ponto, um mais perto ou null
    function limit(token, to) {
      const now = !gm && on() && set().move === 'stop' ? turnNow() : null;
      if (!now || now.id !== idOf(token)) return to;
      const { more } = budget(token);
      const { metres, way, field } = wayTo(token, to);
      if (metres <= more + 0.05) return to;
      ctx.toast(more > 0.05 ? 'Só dá para andar mais ' + A.text(more) + ' nesta vez.' : nameOf(token) + ' já andou tudo o que podia nesta vez.');
      if (!way) return null;
      const taken = heldBy(token, stands);
      const [cx, cy] = cellOf(token);
      const stop = way.slice(1).filter(([x, y]) => { const i = V.spotIn(field.box, x, y); return field.cost[i] <= more + 0.05 && !taken.has(i); }).pop();
      return stop ? { x: token.x + stop[0] - cx, y: token.y + stop[1] - cy } : null;
    }
    let was = null; // os tokens como estavam da última vez
    const hands = new Set(); // os que este aparelho acabou de mover
    let told = ''; // o que a arena já sabe
    let chosen = JSON.stringify(PLAIN); // as escolhas que os comandos já mostram
    // Depois de qualquer mudança, daqui ou de outro aparelho
    function look() {
      const picks = JSON.stringify(camp ? set() : PLAIN);
      if (picks !== chosen) { chosen = picks; camp.redraw(); }
      const z = zoneNow();
      if (z && z.at && tokenOf(z.of.id) && listOf(caught(z.of, z.at)) !== z.got) place(z, z.at); // alguém entrou ou saiu dela
      const old = was;
      const mine = new Set(hands);
      was = counts() ? new Map(tokens().map((it) => [it.id, it])) : null;
      hands.clear();
      const now = was && turnNow();
      const token = now && tokenOf(now.id);
      if (!token) { told = ''; return; }
      const { m, over } = walkOf(token, now.key);
      const used = Math.ceil((m - 0.05) / (moveOf(token) || Infinity)); // deslocamentos inteiros
      const news = [now.key, m, used].join(' ');
      if (on('move') && told !== news) { told = news; camp.walked(now.id, used, mine.has(token.id)); }
      const a = old && old.get(token.id);
      if (!a || !moved(a, token) || m <= walkOf(a, now.key).m) return;
      if (over && over > (walkOf(a, now.key).over || 0)) overrun(token, a, over, mine.has(token.id));
      if (on('react')) leaving(token, a, now);
    }
    // Andou mais do que podia: quem moveu fica sabendo, e quem mestra pode levar de volta
    function overrun(token, back, over, here) {
      const says = ' andou ' + A.text(over) + ' a mais do que podia nesta vez.';
      if (here) { ctx.toast(nameOf(token) + says); return; }
      if (!gm) return;
      const undo = () => {
        const now = ed.itemNow(token);
        if (!now || moved(now, token)) throw fail(nameOf(token) + ' já saiu de lá.');
        toll(now.id, 0);
        ed.commit([ed.itemOp(now, { x: back.x, y: back.y, f: back.f, up: back.up, walk: back.walk })]);
      };
      const card = areas.card([bold(token), says], [ghost('Voltar', undo), ghost('Deixar', () => {})], 'walk' + token.id);
      setTimeout(() => card.remove(), 20000);
    }
    // A arena mudou: a vez, a mira ou a ficha de alguém
    function turned() {
      const last = gm && ed.live && camp && camp.turn() && !pickedIn(ed.scene()) ? lastPick() : null;
      if (last && last.on) { save(last); ctx.toast('Assistente de combate ligado, como no último mapa.'); }
      look();
      const z = zoneNow();
      if (z && !z.at && isAura(z.of)) { const by = tokenOf(z.of.id); if (by) place(z, { x: by.x, y: by.y, f: by.f }); }
    }

    /* ---------- 8. AVANÇAR ----------
       Uma linha reta e livre de até o dobro do deslocamento, por cima de quem tem o tamanho dele ou menos. A arena paga a ação e faz os testes.
       done({ metres, way: as ids de quem está no caminho, na ordem, move(n): vai até o fim ou, com n, para antes do n-ésimo deles }) */
    function dash(token, far) { // devolve o teste de uma casa: o lugar ou, por escrito, por que não
      const sc = ed.scene();
      const [size, order] = [token.size || 1, level(token)];
      const { cost } = stepper(token, true);
      const grid = Object.assign({}, sc.grid, { snap: true });
      const others = tokens().filter((q) => q.id !== token.id && level(q) === order && seen(q) && stands(q) && Math.abs(riseOf(token, q)) < TALL);
      return (x, y) => {
        const p = M.snap(grid, x + 0.5, y + 0.5, size, size);
        const n = Math.round(Math.max(Math.abs(p.x - token.x), Math.abs(p.y - token.y)));
        if (!n) return '';
        const [hits, stops] = [[], [token]];
        let metres = 0;
        for (let k = 1; k <= n; k++) {
          const from = stops[k - 1];
          const to = { x: token.x + ((p.x - token.x) * k) / n, y: token.y + ((p.y - token.y) * k) / n };
          const [[ax, ay], [bx, by]] = [cellOf(from), cellOf(to)];
          const v = cost(ax, ay, bx - ax, by - ay);
          if (!v) return 'Há algo no caminho: o avanço é em linha reta.';
          metres += v;
          others.filter((q) => !hits.some((x2) => x2.it === q) && against(token, q) && touches(size, to, q)).forEach((q) => hits.push({ it: q, k }));
          stops.push(to);
        }
        metres = tidy(metres);
        const big = hits.find((q) => (q.it.size || 1) > size);
        if (big) return nameOf(big.it) + ' é grande demais para ser atropelado.';
        if (metres > far + 0.05) return 'Longe demais: são ' + A.text(metres) + ', e o avanço vai até ' + A.text(far) + '.';
        if (others.some((q) => touches(size, p, q))) return 'Já tem alguém ali. Pare antes ou depois.';
        const f = M.landing(sc, ...cellOf(p), order, true) || A.floorOf(sc, token.f);
        return { x: p.x, y: p.y, f: f.id, at: [x, y], metres, hits, stops, hot: hits.length > 0, says: A.text(metres) + (hits.length ? ' · atropela ' + people(hits.map((q) => q.it)) : '') };
      };
    }
    function rush(id, done) { // devolve se deu para começar
      const token = on('move') && tokenOf(id);
      if (!token || !ed.mayMove(token)) return false;
      const far = moveOf(token) * 2;
      if (!far) throw fail(nameOf(token) + ' não pode se mover agora.');
      stairs.startAim(token, [bold(token), ' avança em linha reta, até ' + A.text(far) + '. Toque em onde parar.'], [ghost('Cancelar', () => {})], {
        make: (now) => { const judge = dash(now, far); return stairs.keep(cellsIn(boxAt(now.size || 1, now), Math.ceil(far / unit())).map(([x, y]) => judge(x, y)).filter((q) => typeof q !== 'string')); },
        why: (now, x, y) => { const q = dash(now, far)(x, y); return typeof q === 'string' ? q : ''; },
        go(now, q) {
          done({
            metres: q.metres, way: q.hits.map((x) => idOf(x.it)),
            move(n) {
              const it = ed.itemNow(now);
              const k = n === undefined ? q.stops.length - 1 : q.hits[n].k - 1;
              if (!it || moved(it, now) || !k) return;
              const at = n === undefined ? q : M.snap(Object.assign({}, ed.scene().grid, { snap: true }), q.stops[k].x, q.stops[k].y, it.size || 1, it.size || 1);
              toll(it.id, n === undefined ? q.metres : tidy((q.metres * k) / (q.stops.length - 1)));
              ed.commit([ed.itemOp(it, Object.assign({ x: at.x, y: at.y, f: n === undefined ? q.f : it.f }, ed.faces(it, at.x - it.x, at.y - it.y)))]);
              ed.bringIn([at]);
            }
          });
        }
      });
      return true;
    }

    /* ---------- 9. SAIR DO ALCANCE ----------
       Um passo que deixa de ser adjacente a um inimigo de pé pode levar um ataque de oportunidade. O mapa só avisa quem pode reagir */
    const spent = new Set(); // quem já reagiu: 'rodada id'
    function provoked(token, way) { // way: as casas do caminho dele
      const [cx, cy] = cellOf(token);
      const steps = way.map(([x, y]) => Object.assign({}, token, { x: token.x + x - cx, y: token.y + y - cy }));
      const { round } = turnNow() || {};
      return tokens().filter((q) => q.id !== token.id && against(token, q) && able(q) && seen(q) && level(q) === level(token) && !spent.has(round + ' ' + idOf(q)) && Math.abs(riseOf(token, q)) < TALL &&
        steps.some((p, i) => i > 0 && beside(steps[i - 1], q) && !beside(p, q)));
    }
    function leaving(token, a, now) {
      if (!seen(token)) return;
      const { way } = level(a) === level(token) ? wayTo(a, token) : {};
      const all = provoked(a, way || [cellOf(a), cellOf(token)]);
      const own = all.filter((q) => links.mine(q));
      if (!gm) { if (own.length) areas.note([bold(token), ' saiu do alcance de ' + people(own) + ', que pode reagir.']); return; }
      const show = (list) => {
        if (!list.length) return;
        const card = areas.card([bold(token), ' saiu do alcance de ' + people(list) + '. ' + (list.length > 1 ? 'Cada um pode' : 'Pode') + ' reagir com um ataque corpo a corpo.'],
          list.map((q) => ghost(nameOf(q) + ' reagiu', () => { spent.add(now.round + ' ' + idOf(q)); show(list.filter((x) => x !== q)); })), 'react' + token.id);
        setTimeout(() => card.remove(), 30000);
      };
      show(all);
    }

    /* ---------- 10. NO MAPA ----------
       px: um pixel da tela, em casas · hover: onde está o ponteiro, ou null */
    let shade = null; // o que está pintado em volta do token: { field, now, more, fills: [], lines: [] }
    function shadeOf(token, b) {
      const field = fieldOf(token, nearOf(token), true);
      if (shade && shade.field === field && shade.now === b.now && shade.more === b.more) return shade;
      const { box, cost } = field;
      const { rows } = fog.level(level(token));
      const taken = heldBy(token, stands);
      const [cx, cy] = cellOf(token);
      const floored = M.cellAt(rows, cx, cy) !== M.EMPTY; // quem está num piso não vê pintado o vazio em volta
      const start = V.spotIn(box, cx, cy);
      const tier = V.emptySet(box);
      cost.forEach((v, i) => {
        if (v > b.more + 0.05 || i === start || taken.has(i) || (floored && M.cellAt(rows, (i % box.w) + box.x, Math.floor(i / box.w) + box.y) === M.EMPTY)) return;
        tier[i] = v <= b.now + 0.05 ? 1 : 2;
      });
      const lineOf = (most) => M.contour((x, y) => { const i = V.spotIn(box, x, y); return i >= 0 && tier[i] > 0 && tier[i] <= most; }, box.x, box.y, box.x + box.w, box.y + box.h);
      const fills = [1, 2].map((n) => { const p = new Path2D(); tier.forEach((v, i) => { if (v === n) p.rect((i % box.w) + box.x, Math.floor(i / box.w) + box.y, 1, 1); }); return p; });
      shade = { field, now: b.now, more: b.more, fills, lines: [b.now > 0 ? lineOf(1) : null, b.more > b.now ? lineOf(2) : null] };
      return shade;
    }
    // O token cujo deslocamento aparece: o único escolhido, que é também o que está sendo arrastado
    function walker() {
      if (!on('move') || stairs.aiming()) return null;
      const [it, other] = ed.chosen();
      const t = it && !other && it.k === 'token' && ed.mayMove(it) ? camp.turn() : null;
      return t && t.list.some((x) => x.id === idOf(it)) ? it : null;
    }
    function drawWalk(c, px, token) {
      const b = budget(token);
      const { fills, lines } = shadeOf(token, b);
      c.save();
      c.lineWidth = 1.5 * px;
      [[MORE, 1], [GO, 0]].forEach(([color, n]) => {
        c.fillStyle = tint(color, 0.13); c.fill(fills[n]);
        if (lines[n]) { c.strokeStyle = tint(color, 0.6); c.stroke(lines[n]); }
      });
      const to = ed.shown(token);
      if (String(cellOf(to)) !== String(cellOf(token)) && level(to) === level(token)) {
        const { metres, way } = wayTo(token, to);
        const total = b.walked + metres;
        const color = total <= b.first + 0.05 ? GO : total <= b.all + 0.05 ? MORE : OVER;
        const [cx, cy] = cellOf(token);
        const line = (way || [[cx, cy], cellOf(to)]).map(([x, y]) => [token.x + x - cx, token.y + y - cy]);
        c.beginPath();
        line.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
        c.lineJoin = 'round'; c.lineCap = 'round';
        c.strokeStyle = 'rgba(8, 10, 16, 0.6)'; c.lineWidth = 6 * px; c.stroke();
        c.strokeStyle = tint(color, 0.95); c.lineWidth = 3 * px; c.setLineDash(way ? [] : [6 * px, 5 * px]); c.stroke();
        c.setLineDash([]);
        const says = total <= b.first + 0.05 ? A.text(total) + ' de ' + A.text(b.first) : total <= b.all + 0.05 ? A.text(total) + ' de ' + A.text(b.all) + ' · com a ação padrão' : A.text(total) + ' · ' + A.text(total - b.all) + ' a mais';
        ed.label(c, px, says, to.x, to.y - M.tokenRadius(to) - 4 * px);
        if (on('react')) provoked(token, way || [cellOf(token), cellOf(to)]).forEach((q) => ed.label(c, px, 'Pode reagir', q.x, q.y - M.tokenRadius(q) - 4 * px));
      }
      c.restore();
    }
    // As quatro linhas do tiro até o alvo que está embaixo do ponteiro ou, sem ele, o que a arena escolheu
    function drawShot(c, px, a, hover) {
      const by = tokenOf(a.from);
      const it = (hover && tokens().find((q) => a.valid.includes(idOf(q)) && M.hits(q, hover.x, hover.y, 0))) || (a.sel && tokenOf(a.sel));
      if (!by || !it || !seen(it)) return;
      c.save();
      fog.shot(by, it).forEach(({ x, y, grade, at }) => {
        const [mx, my] = [by.x + (x - by.x) * at, by.y + (y - by.y) * at];
        const color = !grade ? SAFE : grade === 3 ? OVER : MORE;
        c.lineWidth = 2 * px;
        c.strokeStyle = tint(color, 0.9);
        c.beginPath(); c.moveTo(by.x, by.y); c.lineTo(grade ? mx : x, grade ? my : y); c.stroke();
        if (!grade) return;
        c.setLineDash([4 * px, 4 * px]); c.strokeStyle = tint(color, 0.45);
        c.beginPath(); c.moveTo(mx, my); c.lineTo(x, y); c.stroke();
        c.setLineDash([]); c.fillStyle = tint(color, 1);
        c.beginPath(); c.arc(mx, my, 3.5 * px, 0, 7); c.fill();
      });
      c.restore();
    }
    function drawZone(c, px, z, hover) {
      const { of: a } = z;
      const by = tokenOf(a.id);
      const at = z.at || (hover && !isAura(a) ? pointOf(a, hover) : null);
      if (!by || !at) return;
      const [far, turn, from] = [lengthOf(a, by), turnOf(by, at), a.self ? by : at];
      c.save();
      c.beginPath();
      if (a.shape === 'circle') c.arc(from.x, from.y, far, 0, 7);
      else if (a.shape === 'cone') { const half = Math.atan(0.5); c.moveTo(from.x, from.y); c.arc(from.x, from.y, far, turn - half, turn + half); c.closePath(); } else {
        const [ux, uy] = [Math.cos(turn), Math.sin(turn)];
        [[0, -0.5], [far, -0.5], [far, 0.5], [0, 0.5]].forEach(([l, s], i) => { const [x, y] = [from.x + ux * l - uy * s, from.y + uy * l + ux * s]; if (i) c.lineTo(x, y); else c.moveTo(x, y); });
        c.closePath();
      }
      c.fillStyle = tint(OVER, z.at ? 0.22 : 0.14); c.fill();
      c.strokeStyle = tint(OVER, 0.95); c.lineWidth = 2 * px; c.setLineDash(z.at ? [] : [7 * px, 5 * px]); c.stroke();
      caught(a, at).forEach(({ it, safe }) => {
        if (safe) ed.label(c, px, 'Protegido do centro', it.x, it.y + M.tokenRadius(it) + 16 * px);
        else if (!z.at) { c.setLineDash([]); c.lineWidth = 4 * px; c.beginPath(); c.arc(it.x, it.y, M.tokenRadius(it) + 5 * px, 0, 7); c.stroke(); }
      });
      c.restore();
    }
    function draw(c, px, hover) {
      if (!on()) return;
      const a = camp.aim();
      const z = a && zoneNow();
      if (z) { drawZone(c, px, z, hover); return; }
      if (a) { if (a.from && a.ranged && on('cover')) drawShot(c, px, a, hover); return; }
      const token = walker();
      if (token) drawWalk(c, px, token);
    }

    /* ---------- 11. O CARTÃO DA MIRA ----------
       A arena diz o que está em jogo, e o cartão mostra cada escolha em desenho, com um ponto no que o mapa mediu:
       { title, text: [], warns: [], rows: os alvos marcados [{ id, name, says, on, out }], pick(id), range: a régua das faixas
         [{ v, name, says, cost: quanto tira do ataque, on, met }] ou null, setRange(v), cover: [{ v, name, on, met }] ou null, setCover(v),
         keen: { on, test, cd, set } ou um texto, acts: [botões], cancel() }
       No celular as faixas e a cobertura ficam dobradas numa linha, para o mapa aparecer. Um toque abre */
    let unfolded = false;
    const costOf = (q) => String(Math.min(3, Math.ceil(q.cost / 3))); // a cor da faixa, pelo que ela tira
    function card(o) {
      const choose = (kind, label, list, set, make) => {
        const box = h('div', 'mp-shot__' + kind, ...list.map((q) => {
          const b = button('', 'mp-shot__pick' + (q.met ? ' is-met' : ''), () => set(q.v));
          b.append(...make(q));
          b.dataset.fid = kind + q.v;
          b.setAttribute('aria-pressed', String(q.on));
          if (q.met) b.title = 'O mapa mediu isto';
          return b;
        }));
        box.setAttribute('role', 'group');
        box.setAttribute('aria-label', label);
        return box;
      };
      const range = o.range && choose('range', 'Distância até o alvo', o.range, o.setRange, (q) => [h('strong', '', q.name), h('small', '', q.says)]);
      if (range) o.range.forEach((q, i) => { range.children[i].dataset.cost = costOf(q); });
      const cover = o.cover && choose('cover', 'Cobertura do alvo', o.cover, o.setCover, (q) => [icon('cover' + q.v), h('small', '', q.name)]);
      const row = (q) => {
        const words = [h('strong', '', q.name), h('span', '', q.says)];
        if (o.rows.length < 2) return h('p', 'mp-shot__who', ...words);
        const b = button('', 'mp-shot__who', () => o.pick(q.id));
        b.append(...words);
        b.dataset.fid = 'who' + q.id;
        b.setAttribute('aria-pressed', String(q.on));
        b.classList.toggle('is-out', q.out);
        return b;
      };
      const keen = o.keen && (typeof o.keen === 'string' ? h('p', 'mp-shot__text', o.keen)
        : check(h('span', 'mp-shot__keen', h('strong', '', 'Testar Acuidade'), ' ', h('small', '', o.keen.test + ' contra ' + o.keen.cd)), o.keen.on, o.keen.set));
      o.acts.forEach((b, i) => { b.dataset.fid = 'act' + i; });
      const close = iconButton('close', 'Cancelar', o.cancel);
      close.classList.add('mp-shot__close');
      const [far, held] = [o.range, o.cover].map((list) => list && list.find((q) => q.on));
      const unset = Boolean(range) && !far; // sem medida: é a mesa que diz, então já abre
      const fold = (range || cover) && !unset && button('', 'mp-shot__fold', () => { unfolded = !unfolded; show(); });
      const node = h('section', 'mp-shot', close,
        h('div', 'mp-shot__head', h('strong', 'mp-shot__title', o.title), ...o.rows.map(row)),
        ...o.text.map((t) => h('p', 'mp-shot__text', t)), ...o.warns.map((t) => h('p', 'mp-shot__text mp-shot__text--warn', t)),
        fold, (range || cover) && h('div', 'mp-shot__picks', range, cover),
        (keen || o.acts.length > 0) && h('div', 'mp-shot__foot', keen, o.acts.length > 0 && h('div', 'mp-shot__acts', ...o.acts)));
      function show() {
        node.classList.toggle('is-open', unfolded || unset);
        if (fold) fold.setAttribute('aria-expanded', String(unfolded));
      }
      if (fold) {
        const brief = far && h('span', 'mp-shot__brief', h('strong', '', far.name), h('small', '', far.says));
        if (brief) brief.dataset.cost = costOf(far);
        fold.append(...[brief, held && h('span', 'mp-shot__brief', icon('cover' + held.v), held.name), icon('down')].filter(Boolean));
        fold.title = 'Trocar o que o mapa mediu';
        fold.dataset.fid = 'fold';
      }
      show();
      return node;
    }
    // Onde a área foi posta, para a vista mostrar ela inteira: { key: muda quando ela muda de lugar, points, room }, ou null
    function spot() {
      const by = zone && zone.at && tokenOf(zone.of.id);
      if (!by) return null;
      const { of: a, at } = zone;
      const [far, turn] = [lengthOf(a, by), turnOf(by, at)];
      const key = [at.x, at.y, at.f].join();
      return a.shape === 'circle' ? { key, points: [a.self ? by : at], room: far + 0.5 } : { key, points: [by, { x: by.x + Math.cos(turn) * far, y: by.y + Math.sin(turn) * far }], room: 2 };
    }

    /* ---------- 12. PAINEL ---------- */
    let open = false; // as partes estão à vista
    let node = null; // o quadro em cima do Combate, para quem mestra
    const word = (a, id) => (id === 'move' ? { warn: 'Avisa', stop: 'Bloqueia', '': 'Desligado' }[a.move] : a[id] ? 'Ligado' : 'Desligado');
    function panel() {
      if (!gm || !camp || !ed.live) return null;
      node = h('section', 'mp-assist');
      node.setAttribute('aria-label', 'Assistente de combate');
      drawPanel();
      return node;
    }
    function drawPanel() {
      if (!node) return;
      const a = set();
      const shape = JSON.stringify([a, open]);
      if (node.dataset.now === shape) return; // nada mudou: não troca o botão embaixo do dedo
      node.dataset.now = shape;
      const fold = iconButton(open ? 'up' : 'down', open ? 'Fechar as opções' : 'Ver as opções', () => { open = !open; drawPanel(); });
      fold.setAttribute('aria-expanded', String(open));
      const parts = h('div', 'mp-parts', ...PARTS.map(([id, art, name, says]) => {
        const b = button(icon(art), 'mp-part', () => save({ [id]: id === 'move' ? (a.move ? '' : 'warn') : !a[id] }));
        b.append(h('strong', '', name), h('small', '', word(a, id)));
        b.title = says;
        b.setAttribute('aria-pressed', String(Boolean(a[id])));
        return b;
      }));
      parts.setAttribute('role', 'group');
      parts.setAttribute('aria-label', 'O que o mapa mede');
      const more = a.on && open ? [
        parts,
        Boolean(a.move) && segmented('Quem joga e passa do deslocamento', [['warn', 'É avisado'], ['stop', 'Para no limite']], a.move, (move) => save({ move })),
        check('Confirmar antes de cada tiro', a.ask, (ask) => save({ ask })),
        a.react && h('p', 'block__hint', 'O ataque de oportunidade saiu do texto da versão 1.2. Deixe ligado só se a mesa usa essa regra.')
      ].filter(Boolean) : [];
      K.refill(node, [h('div', 'mp-assist__top', check('Assistente de combate', a.on, (v) => { open = v; save({ on: v }); }), a.on && fold), ...more].filter(Boolean));
    }
    // O aviso de quando um combate começa e quem mestra ainda não escolheu nesta campanha: [chave, texto, botões]
    function notice() {
      if (!gm || !camp || !ed.live || pickedIn(ed.scene()) || !camp.turn() || lastPick()) return null;
      return ['assist', 'O Assistente de combate mede distância, cobertura e passos neste mapa.', h('span', 'mp-assist__ask', primary('Usar', () => save({ on: true })), ghost('Sem ele', () => save({ on: false }))), () => {}];
    }
    // O que se sabe de um token, no painel e nas ações rápidas dele
    function form(it) {
      const now = it.k === 'token' && camp && on() ? turnNow() : null;
      if (!now) return [];
      const [pair, own] = [flankOf(it), now.id === idOf(it)];
      const { m } = walkOf(it, now.key);
      return [
        pair && h('p', 'block__hint', FLANKED + ' por ' + people(pair) + '.'),
        on('move') && own && m > 0 && h('p', 'block__hint', 'Já andou ' + A.text(m) + ' nesta vez.')
      ].filter(Boolean);
    }
    const acts = (it) => {
      const now = gm && it.k === 'token' && camp && on('move') ? turnNow() : null;
      return now && now.id === idOf(it) && walkOf(it, now.key).m > 0 ? [['Zerar o que andou', () => ed.commit([ed.itemOp(ed.itemNow(it), { walk: undefined })])]] : [];
    };
    const commands = () => (gm && camp && ed.live ? [[on() ? 'Desligar o Assistente de combate' : 'Ligar o Assistente de combate', 'assistente combate deslocamento alcance cobertura area flanqueado oportunidade medir', () => { save({ on: !on() }); ctx.toast(on() ? 'Assistente de combate ligado.' : 'Assistente de combate desligado.'); }, 'fight']] : []);

    return {
      on, facts, called, named, stamp, rush, card, spot, placing, follows, tap, mark, count, toll, limit, look, turned, draw, panel, drawPanel, notice, form, acts, commands,
      has: (id) => Boolean(tokenOf(id)), recount() { told = ''; look(); }, // a arena esqueceu o que ele andou: conta de novo
      moved(ids) { ids.forEach((id) => hands.add(id)); }, hush() { was = null; }
    };
  }

  Object.assign(K, { createAssist, assistOf });
})();
