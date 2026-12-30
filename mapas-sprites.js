/* =====================================================================
   VORTEX | mapas-sprites.js
   Os desenhos feitos no Editor de sprites (mapas-editor-sprites.js) e tudo o que o mapa precisa saber deles: como um desenho
   vira texto, como vira peça, boneco, piso ou parede, como uma peça oficial vira molde e como entra e sai um PNG.
   Um desenho mora dentro de quem o usa: no campo art de um item, ou nas letras de piso e de parede que o mapa leva junto (mats).
   Por isso ele aparece em qualquer aparelho sem buscar nada a mais, e apagar da biblioteca não estraga mapa nenhum.
   Só é baixado quando alguém abre a aba Mapas (quem pede é o mapas.js).
   Índice: 1 O desenho em texto · 2 Peça e boneco · 3 Piso e parede · 4 Num mapa guardado · 5 Moldes · 6 Cores · 7 PNG
   ===================================================================== */
(function () {
  'use strict';

  const ART = window.VORTEX_MAPAS_ARTE;
  const M = window.VORTEX_MAPAS_MOTOR;
  const { SIDE, PAL, FLOORS, WALLS, canvas, pack, tom, paintOn, isWall } = ART;
  const { r, stamp, frame } = ART.brush;
  const { clamp } = M;
  const MOST = { side: 64, colors: 32, frames: 4 };
  const OVER = 8; // até quantos pixels, de cada lado, um desenho passa da casa: cauda, antena, copa
  const SHELF = 'Desenhos'; // o grupo deles nos filtros da Busca, e a pasta da biblioteca em que ficam

  // Guarda as últimas respostas de uma conta
  const kept = (max, fn) => {
    const map = new Map();
    return (key) => {
      if (!map.has(key)) {
        if (map.size >= max) map.delete(map.keys().next().value);
        map.set(key, fn(key));
      }
      return map.get(key);
    };
  };

  /* ---------- 1. O DESENHO EM TEXTO ----------
     Pronto para usar, um desenho é { w, h, frames: [Uint32Array, ...] }, em pixels: cada um é uma cor como a imagem guarda, 0xAABBGGRR, e 0 é vazio.
     Guardado, é "largura.altura|cores|quadros". As cores vêm em rrggbb, ou rrggbbaa quando deixam ver por baixo, separadas por vírgula. Os
     quadros se separam por ponto e vírgula, e cada um é uma fila de sinais, da esquerda para a direita e de cima para baixo: a letra de uma cor,
     ponto para o vazio, ^ para repetir o pixel de cima e = para repetir o do quadro anterior. Um número antes do sinal diz quantas vezes ele vale,
     e o vazio do fim não se escreve. */
  const SIGNS = 'abcdefghijklmnopqrstuvwxyzABCDEF';
  const two = (n) => n.toString(16).padStart(2, '0');
  const hexOf = (q) => [0, 8, 16].map((bit) => two((q >>> bit) & 255)).join('') + (q >>> 24 === 255 ? '' : two(q >>> 24));
  const inkOf = (hex) => (/^[0-9a-f]{6}([0-9a-f]{2})?$/.test(hex) ? pack('#' + hex.slice(0, 6), hex.length > 6 ? parseInt(hex.slice(6), 16) : 255) : 0);
  const blank = (w, h) => ({ w, h, frames: [new Uint32Array(w * h)] });

  function write(drawing) {
    const { w, h, frames } = fit(drawing);
    const signs = new Map();
    frames.forEach((px) => px.forEach((q) => { if (q && !signs.has(q)) signs.set(q, SIGNS[signs.size]); }));
    const lines = frames.map((px, k) => {
      const last = frames[k - 1];
      let end = px.length;
      while (end && !px[end - 1]) end--;
      let out = '';
      for (let i = 0; i < end;) {
        const run = (same) => { let n = 0; while (i + n < end && same(i + n)) n++; return n; };
        const [n, sign] = [[run((j) => px[j] === px[i]), px[i] ? signs.get(px[i]) : '.'], [run((j) => j >= w && px[j] === px[j - w]), '^'], [last ? run((j) => px[j] === last[j]) : 0, '=']]
          .reduce((a, b) => (b[0] > a[0] ? b : a)); // dos três jeitos de seguir, o que vai mais longe
        out += (n > 1 ? n : '') + sign;
        i += n;
      }
      return out;
    });
    return [w + '.' + h, Array.from(signs.keys()).map(hexOf).join(), lines.join(';')].join('|');
  }
  // Nunca falha: o que não dá para entender fica vazio. O texto pode ter vindo do mapa de outra pessoa
  const read = kept(600, (text) => {
    const [size, colors, body] = String(text).split('|');
    const [w, h] = [0, 1].map((i) => clamp(Math.round(Number((size || '').split('.')[i])) || SIDE, 1, MOST.side));
    const inks = (colors || '').split(',').slice(0, MOST.colors).map(inkOf);
    let last = null;
    const frames = (body || '').split(';').slice(0, MOST.frames).map((line) => {
      const px = new Uint32Array(w * h);
      let i = 0;
      for (const [, count, sign] of line.matchAll(/(\d*)([a-zA-F.^=])/g)) {
        const end = Math.min(px.length, i + (Number(count) || 1));
        for (; i < end; i++) px[i] = sign === '.' ? 0 : sign === '^' ? (i >= w ? px[i - w] : 0) : sign === '=' ? (last ? last[i] : 0) : inks[SIGNS.indexOf(sign)] || 0;
      }
      last = px;
      return px;
    });
    return { w, h, frames };
  });
  const images = new WeakMap(); // quadro: o desenho dele num canvas
  function imageOf({ w, h, frames }, n) {
    const px = frames[n || 0] || frames[0];
    if (!images.has(px)) {
      const cv = canvas(w, h);
      const c = cv.getContext('2d');
      const img = c.createImageData(w, h);
      new Uint32Array(img.data.buffer).set(px);
      c.putImageData(img, 0, 0);
      images.set(px, cv);
    }
    return images.get(px);
  }
  // Os quadros no relógio do mapa, que conta de quarto em quarto de segundo: every é quanto dura cada um
  const motionOf = ({ frames }, fps) => (frames.length > 1 ? { every: 4 / fps, pick: (t) => Math.floor((t * fps) / 4 + 1e-6) % frames.length } : undefined);
  function averageOf({ frames: [px] }) { // a cor do conjunto, de longe
    const sum = [0, 0, 0, 0];
    px.forEach((q) => { const a = q >>> 24; sum[3] += a; [0, 8, 16].forEach((bit, i) => { sum[i] += ((q >>> bit) & 255) * a; }); });
    return sum[3] ? '#' + sum.slice(0, 3).map((v) => two(Math.round(v / sum[3]))).join('') : '#3b4352';
  }

  /* ---------- 2. PEÇA E BONECO ----------
     art, o desenho de uma peça: { px: o texto dele, name, fps: quadros por segundo, over: OVER se ele passa da casa, up, cover, block, tall, high, step,
     holds, warm, power (como as peças de mapas-pecas.js), light { r, c, p }, like: a peça oficial que serviu de molde, from: de onde veio o que não
     nasceu aqui ('png' ou 'pack/ID') }. Um boneco leva só px, name, fps, over, up, like e from. O que falta vale zero ou não. */
  const text = (v, max) => String(v || '').slice(0, max);
  const number = (v, min, max) => (Number.isFinite(v) ? clamp(v, min, max) : 0);
  const lean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v && !(Array.isArray(v) && !v.length)));
  const FPS = [1, 2, 4, 6, 8, 12];
  const common = (o) => ({ px: text(o.px, 200000) || SIDE + '.' + SIDE + '||', name: text(o.name, 60), fps: !/;/.test(o.px) ? 0 : FPS.includes(o.fps) ? o.fps : 4, like: text(o.like, 40), from: Array.isArray(o.from) ? Array.from(new Set(o.from.map((x) => text(x, 60)).filter(Boolean))).slice(0, 20) : [] });
  const colorOf = (v) => (/^#[0-9a-f]{6}$/i.test(v) ? v : '#ffc27a');
  // Só o que se conhece, dentro da medida, e sempre na mesma ordem: dois desenhos iguais dão o mesmo texto
  const CLEAN = {
    obj: (o) => lean(Object.assign(common(o), {
      over: o.over === OVER ? OVER : 0, up: [0, 1, 2, 4].includes(o.up) ? o.up : 0, cover: Math.round(number(o.cover, 0, 3)), block: Boolean(o.block), tall: Boolean(o.tall), high: number(o.high, 0, 12), step: Boolean(o.step),
      holds: Boolean(o.holds), warm: Boolean(o.warm), power: Boolean(o.power), light: o.light ? { r: number(o.light.r, 1, 12) || 3, c: colorOf(o.light.c), p: number(o.light.p, 0.2, 1) || 0.8 } : 0
    })),
    token: (o) => lean(Object.assign(common(o), { over: o.over === OVER ? OVER : 0, up: [0, 1, 2, 4].includes(o.up) ? o.up : 0 })),
    floor: (o) => Object.assign({ k: 'floor' }, lean(Object.assign(common(o), { edge: ['land', 'bank'].includes(o.edge) ? o.edge : '', hard: Boolean(o.hard), harm: HARMS.includes(o.harm) ? o.harm : '', glow: Boolean(o.glow) }))),
    wall: (o) => Object.assign({ k: 'wall' }, lean(Object.assign(common(o), { pad: [2, 3, 4, 5].includes(o.pad) ? o.pad : 0, up: [0, 1, 2, 4].includes(o.up) ? o.up : 0, high: number(o.high, 0, 12), rough: Boolean(o.rough), stops: stopsOf(o.stops) })))
  };
  const HARMS = Object.values(FLOORS).map((f) => f.harm).filter(Boolean);
  const stopsOf = (q) => { const o = q || {}; return { move: o.move ? 1 : 0, sight: o.sight ? 1 : 0, light: o.light ? 1 : 0, shot: ['cover', 'thin'].includes(o.shot) ? o.shot : o.shot ? 1 : 0 }; };

  let born = 0; // cada desenho diferente ganha um número: é por ele que o desenho pronto fica guardado
  const DEFS = {
    obj(art) {
      const drawing = read(art.px);
      const over = Math.min(drawing.w, drawing.h) > OVER * 2 ? art.over || 0 : 0;
      return Object.assign({ up: 0, cover: 0, block: false, high: 0, words: '' }, art, {
        id: 'seu-' + ++born, own: true, art, name: art.name || 'Peça', grp: SHELF, w: (drawing.w - over * 2) / SIDE, h: (drawing.h - over * 2) / SIDE,
        motion: motionOf(drawing, art.fps), d: () => stamp(imageOf(drawing, frame()), -over, -over)
      });
    },
    token(art) { // quem partiu de um boneco oficial continua da espécie dele
      const { species, robot } = ART.FIGURES[art.like] || {};
      return Object.assign(DEFS.obj(art), { name: art.name || 'Token', dyes: {}, species, robot });
    },
    floor(art) {
      const drawing = grounded(read(art.px), art.edge);
      const color = averageOf(drawing);
      const kin = FLOORS[art.like] || {};
      const per = [drawing.w / SIDE, drawing.h / SIDE];
      const luck = (hashOf(art.px) % 997) / 2500; // dois pisos nunca empatam na hora de passar um por cima do outro
      const made = art.edge === 'land' ? { spill: [tom(color, 0.14), tom(color, -0.22)], rank: (kin.spill ? kin.rank : 5.5) + luck } : art.edge === 'bank' ? { liquid: true, rank: (kin.liquid ? kin.rank : -1) + luck }
        : { rank: kin.name && !kin.spill && !kin.liquid ? kin.rank : 1, curb: kin.curb ? tom(color, 0.45) : undefined };
      return Object.assign(made, {
        id: 'seu-' + ++born, own: true, art, name: art.name || 'Piso', color, per, n: 1, kind: SHELF, hard: art.hard, harm: art.harm, see: drawing.see, glow: art.glow, shine: art.glow && tom(color, 0.3),
        drawing, motion: motionOf(drawing, art.fps), paint: (x, y) => stamp(imageOf(drawing, frame()), -(x % per[0]) * SIDE, -(y % per[1]) * SIDE)
      });
    },
    wall(art) {
      const drawing = grounded(read(art.px), 'wall');
      const color = averageOf(drawing);
      const per = [drawing.w / SIDE, drawing.h / SIDE];
      const block = stopsOf(art.stops);
      return {
        id: 'seu-' + ++born, own: true, art, name: art.name || 'Parede', color, per, kind: SHELF, pad: art.pad || 0, up: art.up || 0, high: art.high || undefined, rough: art.rough, block, low: Boolean(art.high) || !block.move,
        drawing, motion: motionOf(drawing, art.fps), deco: (x, y) => stamp(imageOf(drawing, frame()), -(x % per[0]) * SIDE, -(y % per[1]) * SIDE)
      };
    }
  };
  /* O chão não tem furo: o vazio de um piso mostra o andar de baixo (see) quando ele tem um quadro só e termina reto; nos outros, e numa parede,
     o que é transparente fica escuro, e a medida é sempre de casas inteiras */
  const DARK = pack('#0b0e14');
  function grounded(drawing, edge) {
    const [w, h] = [drawing.w, drawing.h].map((v) => Math.max(1, Math.round(v / SIDE)) * SIDE);
    const clear = drawing.frames[0].some((q) => q >>> 24 < 255);
    const see = clear && !edge && drawing.frames.length === 1;
    if (w === drawing.w && h === drawing.h && (see || !drawing.frames.some((px) => px.some((q) => q >>> 24 < 255)))) return Object.assign({}, drawing, { see });
    const over = (q) => { const a = (q >>> 24) / 255; return [0, 8, 16].reduce((sum, bit) => sum + (Math.round(((q >>> bit) & 255) * a + ((DARK >>> bit) & 255) * (1 - a)) << bit), 0) + 0xff000000; };
    return { w, h, see, frames: drawing.frames.map((px) => Uint32Array.from({ length: w * h }, (_, i) => { const q = px[Math.floor((Math.floor(i / w) * drawing.h) / h) * drawing.w + Math.floor(((i % w) * drawing.w) / w)]; return see || q >>> 24 === 255 ? q : over(q); })) };
  }
  // A definição de um desenho, a mesma enquanto ele for igual
  const made = Object.fromEntries(Object.keys(DEFS).map((k) => [k, kept(500, (key) => DEFS[k](JSON.parse(key)))]));
  const known = Object.fromEntries(Object.keys(DEFS).map((k) => [k, new WeakMap()]));
  function defOf(k, art) {
    if (!known[k].has(art)) known[k].set(art, made[k](JSON.stringify(CLEAN[k](art))));
    return known[k].get(art);
  }

  /* ---------- 3. PISO E PAREDE ----------
     No mapa, cada piso e cada parede é uma letra. Os seus usam as letras que nenhum alfabeto usa: U+E000 a U+EFFF para piso e U+F000 a U+F7FF para parede.
     A letra sai do próprio desenho, então quase sempre é a mesma em todos os aparelhos; quando não é, adopt() troca na hora de abrir. */
  const SPACE = { floor: [0xe000, 0xff0], wall: [0xf000, 0x7f0] }; // as últimas de cada faixa são do desenho que ainda está na tela
  const letters = new Map(); // o desenho em texto: a letra
  const mats = new Map(); // letra: o desenho
  function hashOf(s) { let n = 2166136261; for (let i = 0; i < s.length; i++) n = Math.imul(n ^ s.charCodeAt(i), 16777619); return n >>> 0; }
  function letterOf(raw) {
    const k = raw.k === 'wall' ? 'wall' : 'floor';
    const art = CLEAN[k](raw);
    const key = JSON.stringify(art);
    if (letters.has(key)) return letters.get(key);
    const [first, count] = SPACE[k];
    const start = hashOf(key) % count;
    for (let i = 0; i < count; i++) {
      const ch = String.fromCharCode(first + ((start + i) % count));
      if (mats.has(ch)) continue;
      mats.set(ch, art);
      letters.set(key, ch);
      ART.addMaterial(ch, defOf(k, art));
      return ch;
    }
    return k === 'wall' ? 'A' : 'a';
  }
  const letterOfAsset = (a) => letterOf(Object.assign({}, a.data.art, { k: a.kind })); // de um piso ou de uma parede da biblioteca
  const traced = (ch) => (mats.has(ch) ? { mat: 'A', art: mats.get(ch) } : { mat: ch, art: undefined }); // o que muda numa parede traçada para ela ficar com este material
  // Um desenho que muda a cada traço, para a prévia: alterna entre duas letras, e o mapa vê que mudou
  const drafts = { floor: 0, wall: 0 };
  function draftOf(raw) {
    const k = raw.k === 'wall' ? 'wall' : 'floor';
    const ch = String.fromCharCode(SPACE[k][0] + SPACE[k][1] + (drafts[k]++ % 2));
    ART.addMaterial(ch, defOf(k, CLEAN[k](raw)));
    return ch;
  }

  /* ---------- 4. NUM MAPA GUARDADO ---------- */
  const OWN = /[\ue000-\uf8ff]/;
  const found = new WeakMap(); // linhas: as letras suas que há nelas
  function lettersIn(rows) {
    if (!found.has(rows)) {
      const out = new Set();
      const b = M.paintedIn(rows);
      for (let y = b ? b.y0 : 0; b && y < b.y1; y++) if (OWN.test(rows[y])) for (const ch of rows[y]) if (OWN.test(ch)) out.add(ch);
      found.set(rows, out);
    }
    return found.get(rows);
  }
  // Os desenhos que estas linhas usam, por letra, ou nada: é o que vai junto com elas para o banco
  function matsOf(...lists) {
    const all = new Set(lists.flatMap((rows) => Array.from(lettersIn(rows))));
    return all.size ? Object.fromEntries(Array.from(all).filter((ch) => mats.has(ch)).sort().map((ch) => [ch, mats.get(ch)])) : undefined;
  }
  function relettered(rows, change) { // as mesmas linhas, com outra letra no lugar de cada letra sua: change(letra)
    const now = new Map(Array.from(lettersIn(rows)).map((ch) => [ch, change(ch)]));
    return Array.from(now).every(([ch, to]) => ch === to) ? rows : rows.map((line) => (OWN.test(line) ? line.replace(/[\ue000-\uf8ff]/g, (ch) => now.get(ch)) : line));
  }
  // Linhas que vieram do banco, com as letras deste aparelho. A letra sem desenho vira concreto
  const adopt = (rows, stored) => relettered(rows, (ch) => { const art = stored && stored[ch]; return art && (art.k === 'wall') === isWall(ch) ? letterOf(art) : isWall(ch) ? 'A' : 'a'; });
  // Vários itens com o mesmo desenho guardam ele uma vez só: do segundo em diante, art é o lugar, na lista, do primeiro que o tem
  const keys = new WeakMap();
  const keyOf = (art) => { if (!keys.has(art)) keys.set(art, JSON.stringify(art)); return keys.get(art); };
  function share(list) {
    const first = new Map();
    return list.map((it, i) => {
      if (!it.art) return it;
      const key = keyOf(it.art);
      if (first.has(key)) return Object.assign({}, it, { art: first.get(key) });
      first.set(key, i);
      return it;
    });
  }
  const unshare = (list) => list.map((it) => (typeof it.art === 'number' ? Object.assign({}, it, { art: (list[it.art] || {}).art }) : it));

  // Um token com nome de fachada, como os outros o recebem: o desenho também vai sem nome, que pode ser o verdadeiro
  const masked = (it) => Object.assign({}, it, { name: it.mask, mask: undefined }, it.art && { art: Object.fromEntries(Object.entries(it.art).filter(([k]) => k !== 'name')) });

  // O material do Acervo que serviu de molde para este desenho, se foi um: a letra dele. As letras suas não aparecem nas listas FLOORS e WALLS
  function moldIn(ch) {
    const { like } = mats.get(ch) || {};
    return Object.keys(isWall(ch) ? WALLS : FLOORS).includes(like) ? like : '';
  }
  // O material do Acervo para pôr no lugar de um desenho: o molde dele ou, sem molde, o mais parecido, primeiro no que faz e depois na cor
  function standIn(ch) {
    const all = isWall(ch) ? WALLS : FLOORS;
    const does = (d) => [Boolean(d.liquid), d.harm || ''].concat(Object.values(d.block || {}));
    const gap = (k) => does(all[k]).filter((v, i) => v !== does(all[ch])[i]).length * 1e7 + far(pack(all[k].color), pack(all[ch].color));
    return moldIn(ch) || Object.keys(all).filter((k) => !all[k].leaves).reduce((a, b) => (gap(b) < gap(a) ? b : a));
  }

  /* O que veio do pack ou do mapa de outra pessoa leva isso anotado no próprio desenho (from), como o que veio de uma imagem, e a nota vai junto para
     onde ele for. É por ela que Mapas publicados sabe o que não nasceu aqui. from: 'pack/ID' */
  const noted = (k, art, from) => CLEAN[k](Object.assign({}, art, { from: (art.from || []).concat(from) }));
  const withNote = (it, from) => (it.art ? Object.assign({}, it, { art: noted(CLEAN[it.k] ? it.k : 'obj', it.art, from) }) : it); // it: peça, token, parede traçada, ou piso e parede da biblioteca
  const itemsFrom = (items, from) => items.map((it) => withNote(it, from));
  const rowsFrom = (rows, from) => relettered(rows, (ch) => (mats.has(ch) ? letterOf(noted(mats.get(ch).k, mats.get(ch), from)) : ch));
  function assetFrom(a, from) { // algo da biblioteca ou de um pack, com a nota em cada desenho dele
    const { data } = a;
    const next = data.floors ? { floors: data.floors.map((f) => Object.assign({}, f, { rows: rowsFrom(f.rows, from), items: itemsFrom(f.items, from) })) } : data.items ? { items: itemsFrom(data.items, from) } : withNote(data, from);
    return Object.assign({}, a, { data: Object.assign({}, data, next) });
  }

  /* ---------- 5. MOLDES ----------
     Qualquer peça, boneco, piso ou parede do acervo como ponto de partida: { drawing, art: os dados dele, scale: quantas vezes ampliar para ficar do tamanho da
     oficial }. LOOPS: que desenhos da peça animada viram quadros, e a velocidade. */
  const LOOPS = { fogo: [[0, 1, 2], 4], tela: [[0, 1, 2], 1], giro: [[0, 1, 2, 3], 4], pulso: [[0, 1, 0, 2], 2], alerta: [[0, 1], 2] };
  const pixelsOf = (cv, x, y, w, h) => Uint32Array.from(new Uint32Array(cv.getContext('2d').getImageData(x, y, w, h).data.buffer), (q) => (q >>> 24 < 10 ? 0 : q));
  const whole = (v) => Math.max(1, Math.ceil(v / SIDE - 0.01)) * SIDE;
  function moldOf(it) {
    const k = it.k === 'token' ? 'token' : 'obj';
    if (it.art) return { drawing: read(it.art.px), art: CLEAN[k](it.art), scale: it.scale || 1 };
    const def = M.defOf(it) || M.figureOf(it);
    const [order, fps] = LOOPS[def.anim] || [[0], 4];
    const [dw, dh] = it.w ? M.drawnOf(it) : [def.w, def.h];
    const shots = order.map((n) => ART.sprite(def, { w: dw, h: dh, tint: it.tint, seed: it.seed, state: it.state, dye: it.dye, frame: n, plain: true }).cv);
    const EDGE = SIDE; // a sobra que sprite() deixa em volta
    const [W, H] = [dw * SIDE, dh * SIDE];
    const less = Math.ceil(Math.max(W, H) / MOST.side); // grande demais para a tela: cada pixel vale por alguns
    const [w, h] = [whole(W / less), whole(H / less)];
    const spills = (cv) => { const [a, b] = [W + OVER * 2, H + OVER * 2]; return pixelsOf(cv, EDGE - OVER, EDGE - OVER, a, b).some((q, i) => { const [x, y] = [i % a, Math.floor(i / a)]; return q && (x < OVER || y < OVER || x >= a - OVER || y >= b - OVER); }); };
    const over = less === 1 && Math.max(w, h) + OVER * 2 <= MOST.side && shots.some(spills) ? OVER : 0;
    const [cw, ch] = [w + over * 2, h + over * 2];
    const [x0, y0] = [EDGE - (cw * less - W) / 2, EDGE - (ch * less - H) / 2].map(Math.round);
    const frames = shots.map((cv) => {
      const big = canvas(cw * less, ch * less);
      big.getContext('2d').drawImage(cv, -x0, -y0);
      const px = pixelsOf(big, 0, 0, big.width, big.height);
      return less === 1 ? px : Uint32Array.from({ length: cw * ch }, (_, i) => mostIn(px, big.width, (i % cw) * less, Math.floor(i / cw) * less, less));
    });
    const light = def.light && { r: def.light.r, c: def.light.c || (def.tints || [])[it.tint || 0], p: def.light.p };
    const art = CLEAN[k](Object.assign({}, def, { px: '', light, fps, over, like: def.id, from: [] }));
    return { drawing: fit({ w: cw, h: ch, frames }), art, scale: less * (it.scale || 1) };
  }
  function mostIn(px, wide, x, y, n) { // a cor que mais aparece num quadrado de n por n
    const count = new Map();
    for (let j = y; j < y + n; j++) for (let i = x; i < x + n; i++) { const q = px[j * wide + i]; count.set(q, (count.get(q) || 0) + 1); }
    return Array.from(count).reduce((a, b) => (b[1] > a[1] ? b : a))[0];
  }
  function moldOfMaterial(ch) {
    const wall = isWall(ch);
    const def = (wall ? WALLS : FLOORS)[ch];
    if (def.own) return { drawing: read(def.art.px), art: def.art, scale: 1 };
    const [nx, ny] = def.per || (def.n === 1 || (wall && ch === 'G') ? [1, 1] : [2, 2]); // o que é sorteado casa a casa vira um desenho de duas por duas
    const cv = canvas(nx * SIDE, ny * SIDE);
    const c = cv.getContext('2d');
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      c.save();
      c.beginPath(); c.rect(x * SIDE, y * SIDE, SIDE, SIDE); c.clip();
      c.translate(x * SIDE, y * SIDE);
      paintOn(c, 0, false, () => { if (!wall) def.paint(x + nx, y + ny * 2); else if (def.deco) def.deco(x, y); else r(0, 0, SIDE, SIDE, def.color); });
      c.restore();
    }
    const more = wall ? { pad: def.pad, up: def.up, high: def.high, rough: def.rough, stops: def.block } : { edge: def.liquid ? 'bank' : def.spill ? 'land' : '', hard: def.hard, harm: def.harm, glow: def.glow };
    return { drawing: fit({ w: cv.width, h: cv.height, frames: [pixelsOf(cv, 0, 0, cv.width, cv.height)] }), art: CLEAN[wall ? 'wall' : 'floor'](Object.assign({ name: def.name, like: ch }, more)), scale: 1 };
  }

  /* ---------- 6. CORES ---------- */
  const VORTEX = Object.values(PAL).map((hex) => pack(hex));
  function far(p, q) { // quanto duas cores se afastam, com o peso que o olho dá a cada parte
    const [red, green, blue, clear] = [(p & 255) - (q & 255), ((p >>> 8) & 255) - ((q >>> 8) & 255), ((p >>> 16) & 255) - ((q >>> 16) & 255), (p >>> 24) - (q >>> 24)];
    return red * red * 3 + green * green * 5 + blue * blue * 2 + clear * clear * 4;
  }
  function nearest(q, list) {
    let [best, least] = [list[0], Infinity];
    for (let i = 0; i < list.length; i++) { const d = far(q, list[i]); if (d < least) [best, least] = [list[i], d]; }
    return best;
  }
  function colorsIn(frames) { // cor: quantos pixels
    const count = new Map();
    frames.forEach((px) => px.forEach((q) => { if (q) count.set(q, (count.get(q) || 0) + 1); }));
    return count;
  }
  // As n cores que melhor contam um desenho: começa pela mais usada e pega sempre a que está mais longe das já escolhidas, contando o quanto ela aparece
  function bestOf(count, n) {
    const all = Array.from(count);
    const own = all.map(([q]) => q);
    const gap = all.map(() => Infinity);
    let list = [all.reduce((a, b) => (b[1] > a[1] ? b : a))[0]];
    while (list.length < n) {
      const last = list[list.length - 1];
      let [top, most] = [-1, 0];
      all.forEach(([q, times], i) => { gap[i] = Math.min(gap[i], far(q, last)); const d = gap[i] * Math.sqrt(times); if (d > most) [top, most] = [i, d]; });
      if (top < 0) break;
      list.push(all[top][0]);
    }
    for (let round = 0; round < 3; round++) { // e cada escolhida vai para o meio das que ficaram com ela
      const sums = new Map(list.map((q) => [q, [0, 0, 0, 0, 0]]));
      all.forEach(([q, times]) => { const s = sums.get(nearest(q, list)); [0, 8, 16, 24].forEach((bit, i) => { s[i] += ((q >>> bit) & 255) * times; }); s[4] += times; });
      const middle = Array.from(sums).map(([q, s]) => (s[4] ? s.slice(0, 4).reduce((sum, v, i) => sum + Math.round(v / s[4]) * 2 ** (i * 8), 0) : q));
      list = Array.from(new Set(middle.map((q) => nearest(q, own)))); // uma cor que o desenho já tinha
    }
    return list;
  }
  const recolor = (drawing, change) => { const swap = new Map(Array.from(colorsIn(drawing.frames).keys()).map((q) => [q, change(q)])); return Object.assign({}, drawing, { frames: drawing.frames.map((px) => px.map((q) => (q ? swap.get(q) : 0))) }); };
  // Troca cada cor pela mais parecida de uma lista, e o que deixa ver por baixo continua assim, em quatro graus. Sem lista, só mexe em quem passa do limite de cores
  function fit(drawing, list) {
    if (list) return fit(recolor(drawing, (q) => ((nearest((q | 0xff000000) >>> 0, list) & 0xffffff) | (clamp(Math.round((q >>> 24) / 64) * 64, 64, 255) << 24)) >>> 0));
    const count = colorsIn(drawing.frames);
    if (count.size <= MOST.colors) return drawing;
    const to = bestOf(count, MOST.colors);
    return recolor(drawing, (q) => nearest(q, to));
  }

  /* ---------- 7. PNG ---------- */
  function sheetOf(drawing, zoom) { // os quadros lado a lado, cada pixel com zoom pixels de lado
    const cv = canvas(drawing.w * drawing.frames.length * zoom, drawing.h * zoom);
    const c = cv.getContext('2d');
    c.imageSmoothingEnabled = false;
    drawing.frames.forEach((_, n) => c.drawImage(imageOf(drawing, n), n * drawing.w * zoom, 0, drawing.w * zoom, drawing.h * zoom));
    return cv;
  }
  /* Uma imagem do aparelho em pixels: { w, h, px }. Quando ela é pixel art ampliada, volta ao tamanho em que foi desenhada, sem perder nada.
     least: a menor medida que ela pode ter, [largura, altura] */
  function pixelsIn(img, least) {
    const [lw, lh] = least || [SIDE, SIDE];
    const shrink = Math.min(1, 2048 / Math.max(img.width, img.height));
    const [W, H] = [img.width, img.height].map((v) => Math.max(1, Math.round(v * shrink)));
    const cv = canvas(W, H);
    const c = cv.getContext('2d');
    c.imageSmoothingQuality = 'high';
    c.drawImage(img, 0, 0, W, H);
    const px = pixelsOf(cv, 0, 0, W, H);
    const even = (n) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (px[y * W + x] !== px[(y - (y % n)) * W + x - (x % n)]) return false; return true; };
    for (let n = Math.min(Math.floor(W / lw), Math.floor(H / lh), 64); n > 1; n--) if (W % n === 0 && H % n === 0 && even(n)) return { w: W / n, h: H / n, px: Uint32Array.from({ length: (W / n) * (H / n) }, (_, i) => px[Math.floor(i / (W / n)) * n * W + (i % (W / n)) * n]) };
    return { w: W, h: H, px };
  }
  // Um pedaço da imagem, a partir da coluna x0 e com wide colunas, dentro de w por h: inteiro, no meio e sem esticar. A que já cabe fica como é
  function placed(src, x0, wide, w, h) {
    const k = Math.min(1, w / wide, h / src.h);
    const [tw, th] = [Math.max(1, Math.round(wide * k)), Math.max(1, Math.round(src.h * k))];
    const [left, top] = [(w - tw) >> 1, (h - th) >> 1];
    const out = new Uint32Array(w * h);
    for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) {
      if (k === 1) { out[(y + top) * w + x + left] = src.px[y * src.w + x + x0]; continue; }
      const sum = [0, 0, 0, 0, 0]; // a média de tudo o que cai neste pixel, com a cor pesando o quanto ela cobre
      for (let j = Math.floor((y * src.h) / th); j < Math.max(Math.floor((y * src.h) / th) + 1, Math.floor(((y + 1) * src.h) / th)); j++) for (let i = Math.floor((x * wide) / tw); i < Math.max(Math.floor((x * wide) / tw) + 1, Math.floor(((x + 1) * wide) / tw)); i++) {
        const q = src.px[j * src.w + i + x0];
        const a = q >>> 24;
        [0, 8, 16].forEach((bit, n) => { sum[n] += ((q >>> bit) & 255) * a; });
        sum[3] += a; sum[4]++;
      }
      if (sum[3] / sum[4] > 110) out[(y + top) * w + x + left] = ([0, 1, 2].reduce((n, i) => n | (Math.round(sum[i] / sum[3]) << (i * 8)), 0) | (255 << 24)) >>> 0;
    }
    return out;
  }
  // Uma imagem vira desenho de w por h. frames: quantos quadros ela traz lado a lado; list: as cores que valem (sem ela, as da própria imagem)
  function drawingFrom(src, { w, h, frames, list }) {
    const wide = Math.floor(src.w / (frames || 1));
    return fit({ w, h, frames: Array.from({ length: frames || 1 }, (_, n) => placed(src, n * wide, wide, w, h)) }, list);
  }

  ART.own = {
    MOST, OVER, SHELF, FPS, HARMS, VORTEX, blank, write, read, imageOf, averageOf, hexOf, inkOf, clean: (k, art) => CLEAN[k](art), defOf, letterOf, letterOfAsset, traced, draftOf, artOf: (ch) => mats.get(ch), lettersIn, matsOf, adopt, relettered, share, unshare, masked, moldIn, standIn, itemsFrom, rowsFrom, assetFrom,
    moldOf, moldOfMaterial, far, nearest, colorsIn, fit, sheetOf, pixelsIn, drawingFrom
  };
})();
