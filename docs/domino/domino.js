// «Домино»: правила, компьютер трёх уровней, подсказки и раскладка цепочки на столе. Без рисования.
//
// Классическое домино «с базаром» на двоих: 28 костей от 0|0 до 6|6, по 7 в руку, остальные — базар.
// Ход — положить кость к одному из концов цепочки, чтобы числа совпали. Нечем ходить — берёшь из базара,
// пока не найдётся подходящая; базар пуст — пропускаешь. Кто первым выложил все кости, получает очки —
// сумму точек на костях соперника. Если ходить не может никто («рыба»), выигрывает тот, у кого меньше точек.
// Первый кон начинает тот, у кого самый маленький дубль (1|1, 2|2 … 6|6, потом 0|0), — им и ходит.
(function (root) {
  'use strict';

  const DIFFS = ['easy', 'mid', 'hard'];
  const TARGETS = [0, 50, 100];          // 0 — один кон
  const START_ORDER = [1, 2, 3, 4, 5, 6, 0];

  // ---------- Кости ----------

  const DECK = [];
  for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) DECK.push([a, b]);
  const id = (t) => Math.min(t[0], t[1]) * 7 + Math.max(t[0], t[1]);
  const pips = (h) => h.reduce((s, t) => s + t[0] + t[1], 0);
  const has = (t, n) => t[0] === n || t[1] === n;

  function rng(seed) {
    let a = (seed >>> 0) || 1;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(a, r) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  // ---------- Партия ----------

  // Новая партия: diff — уровень компьютера, target — до скольких очков (0 — один кон).
  function newMatch(seed, diff = 'mid', target = 100) {
    const st = { v: 1, seed: seed >>> 0, diff, target, scores: [0, 0], round: 0, last: null, wins: [0, 0] };
    deal(st, null);
    return st;
  }

  // Раздать новый кон. starter — кто начинает (победитель прошлого кона) или null (по наименьшему дублю).
  function deal(st, starter) {
    const r = rng(st.seed * 1009 + st.round * 7919 + 1);
    const deck = shuffle(DECK.map((t) => t.slice()), r);
    st.hands = [deck.slice(0, 7), deck.slice(7, 14)];
    st.bazaar = deck.slice(14);
    st.chain = null;                         // { c: {a, b, p}, L: [{a, b, p}], R: [...] }; a — ближе к центру
    st.lacks = [[], []];                     // каких чисел у игрока точно нет (видно по взятиям из базара)
    st.drew = false;                         // текущий игрок уже брал из базара в этот ход
    st.moves = 0;
    st.result = null;
    st.phase = 'play';
    st.must = null;
    if (starter === null || starter === undefined) {
      // Самый маленький дубль; если дублей нет ни у кого — самая тяжёлая кость.
      let best = null;
      for (const n of START_ORDER) {
        for (let p = 0; p < 2 && !best; p++) if (st.hands[p].some((t) => t[0] === n && t[1] === n)) best = { p, t: [n, n] };
        if (best) break;
      }
      if (!best) {
        for (let p = 0; p < 2; p++) for (const t of st.hands[p]) if (!best || t[0] + t[1] > best.t[0] + best.t[1] || (t[0] + t[1] === best.t[0] + best.t[1] && Math.max(...t) > Math.max(...best.t))) best = { p, t };
      }
      st.turn = best.p;
      st.must = best.t.slice();
    } else st.turn = starter;
    return st;
  }

  function ends(st) {
    const c = st.chain;
    if (!c) return null;
    return [c.L.length ? c.L[c.L.length - 1].b : c.c.a, c.R.length ? c.R[c.R.length - 1].b : c.c.b];
  }

  // Какие ходы есть у игрока p: [{ i — номер кости в руке, side: 'C' (первая кость) | 'L' | 'R' }].
  // unique — не повторять одинаковые ходы, когда оба конца с одним числом (для компьютера).
  function moves(st, p, unique = false) {
    const h = st.hands[p], out = [];
    if (st.phase !== 'play') return out;
    const e = ends(st);
    if (!e) {
      h.forEach((t, i) => { if (!st.must || id(t) === id(st.must)) out.push({ i, side: 'C' }); });
      return out;
    }
    h.forEach((t, i) => {
      if (has(t, e[0])) out.push({ i, side: 'L' });
      if (has(t, e[1]) && !(unique && e[0] === e[1])) out.push({ i, side: 'R' });
    });
    return out;
  }
  const canPlay = (st, p) => moves(st, p).length > 0;

  // Положить кость. → событие или null, если так нельзя.
  function play(st, p, i, side) {
    if (st.phase !== 'play' || st.turn !== p) return null;
    if (!moves(st, p).some((m) => m.i === i && m.side === side)) return null;
    const t = st.hands[p].splice(i, 1)[0];
    let placed;
    if (side === 'C') {
      placed = { a: t[0], b: t[1], p };
      st.chain = { c: placed, L: [], R: [] };
      st.must = null;
    } else {
      const e = ends(st)[side === 'L' ? 0 : 1];
      placed = { a: e, b: t[0] === e ? t[1] : t[0], p };
      st.chain[side].push(placed);
    }
    st.moves++;
    const ev = { k: 'play', p, t, side, placed };
    st.drew = false;
    if (!st.hands[p].length) finish(st, p, 'domino');
    else if (blocked(st)) fish(st);
    else st.turn = 1 - p;
    return ev;
  }

  // Взять кость из базара (только если ходить нечем). → кость или null.
  function draw(st, p) {
    if (st.phase !== 'play' || st.turn !== p || canPlay(st, p) || !st.bazaar.length) return null;
    const e = ends(st);
    // Взял из базара — значит, нет ни одного из чисел на концах. Старые выводы могли устареть: новые кости
    // могут их нарушать, поэтому начинаем заново (в этот ход концы не меняются).
    if (e && !st.drew) st.lacks[p] = [...new Set(e)];
    st.drew = true;
    const t = st.bazaar.pop();
    st.hands[p].push(t);
    return t;
  }

  // Пропустить ход (ходить нечем, базар пуст).
  function pass(st, p) {
    if (st.phase !== 'play' || st.turn !== p || canPlay(st, p) || st.bazaar.length) return false;
    const e = ends(st);
    if (e) st.lacks[p] = [...new Set([...st.lacks[p], ...e])];
    st.drew = false;
    if (blocked(st)) fish(st);
    else st.turn = 1 - p;
    return true;
  }

  // Подходит ли к концам e хоть одна кость, которой ещё нет на столе (в руках или в базаре).
  const open = (e, tiles) => tiles.some((t) => has(t, e[0]) || has(t, e[1]));

  // «Рыба»: ни одна кость вне стола к концам не подходит. Так бывает, когда на обоих концах одно число и все
  // 7 костей с ним уже выложены, — тогда кон кончается сразу, базар не добирают. Ещё — когда базар пуст
  // и ходить не может никто.
  const blocked = (st) => !!st.chain && !open(ends(st), [...st.hands[0], ...st.hands[1], ...st.bazaar]);

  function fish(st) {
    const a = pips(st.hands[0]), b = pips(st.hands[1]), e = ends(st);
    finish(st, a === b ? -1 : a < b ? 0 : 1, 'fish');
    // Концы «закрыты» числом n: все кости с ним на столе.
    if (e[0] === e[1]) st.result.closed = e[0];
  }

  function finish(st, w, how) {
    const points = w < 0 ? 0 : pips(st.hands[1 - w]);
    st.phase = 'over';
    st.result = { winner: w, how, points, pips: [pips(st.hands[0]), pips(st.hands[1])] };
    if (w >= 0) { st.scores[w] += points; st.wins[w]++; }
    st.last = w;
    const done = st.target === 0 || st.scores.some((s) => s >= st.target);
    st.result.match = done;
    if (done) {
      st.result.champion = st.scores[0] === st.scores[1] ? -1 : st.scores[0] > st.scores[1] ? 0 : 1;
      st.phase = 'match';
    }
  }

  // Следующий кон (после конца кона).
  function next(st) {
    if (st.phase !== 'over') return false;
    st.round++;
    deal(st, st.last >= 0 ? st.last : null);
    return true;
  }

  // ---------- Что видит игрок ----------

  // Всё, что игрок p знает: свои кости, стол, сколько у соперника и в базаре, чего у соперника точно нет.
  function view(st, p) {
    const table = [];
    if (st.chain) for (const x of [st.chain.c, ...st.chain.L, ...st.chain.R]) table.push([Math.min(x.a, x.b), Math.max(x.a, x.b)]);
    const known = new Set([...st.hands[p], ...table].map(id));
    return {
      p, hand: st.hands[p].map((t) => t.slice()), ends: ends(st), must: st.must && st.must.slice(),
      table, unseen: DECK.filter((t) => !known.has(id(t))).map((t) => t.slice()),
      bazaar: st.bazaar.length, opp: st.hands[1 - p].length, oppLacks: st.lacks[1 - p].slice(),
      scores: st.scores.slice(), target: st.target,
    };
  }

  // Подсказка: сколько костей с каждым числом ещё не видно (у соперника или в базаре) — для игрока p.
  function counts(st, p) {
    const v = view(st, p), out = [];
    for (let n = 0; n <= 6; n++) out.push(v.unseen.filter((t) => has(t, n)).length);
    return out;
  }

  // ---------- Компьютер ----------

  // Ходы по видимой информации: [{ t, side, i }].
  function viewMoves(v, unique = true) {
    const out = [];
    if (!v.ends) {
      v.hand.forEach((t, i) => { if (!v.must || id(t) === id(v.must)) out.push({ i, t, side: 'C' }); });
      return out;
    }
    v.hand.forEach((t, i) => {
      if (has(t, v.ends[0])) out.push({ i, t, side: 'L' });
      if (has(t, v.ends[1]) && !(unique && v.ends[0] === v.ends[1])) out.push({ i, t, side: 'R' });
    });
    return out;
  }
  function after(e, m) {
    const t = m.t;
    if (m.side === 'C') return [t[0], t[1]];
    const k = m.side === 'L' ? 0 : 1, out = e.slice();
    out[k] = t[0] === e[k] ? t[1] : t[0];
    return out;
  }

  // Средний: сбросить тяжёлую кость и дубли пораньше, но оставить себе, чем ходить дальше.
  function greedyScore(hand, e, m) {
    const ne = after(e, m), t = m.t;
    let s = t[0] + t[1] + (t[0] === t[1] ? 5 : 0);
    let follow = 0;
    for (const x of hand) if (x !== t && (has(x, ne[0]) || has(x, ne[1]))) follow++;
    return s + follow * 1.5;
  }
  function greedy(v) {
    const ms = viewMoves(v);
    let best = null, bs = -Infinity;
    for (const m of ms) {
      const s = greedyScore(v.hand, v.ends, m);
      if (s > bs) { bs = s; best = m; }
    }
    return best;
  }

  // Доиграть кон «по-среднему» для обоих (по одним концам цепочки). → очки с точки зрения игрока 0.
  function playout(e, hands, bazaar, turn, r) {
    let passes = 0;
    for (let guard = 0; guard < 200; guard++) {
      // Рыба сразу, если к концам больше ничего не подходит.
      if (!open(e, [...hands[0], ...hands[1], ...bazaar])) {
        const a = pips(hands[0]), b = pips(hands[1]);
        return a === b ? 0 : a < b ? b : -a;
      }
      const h = hands[turn];
      const v = { hand: h, ends: e, must: null };
      const ms = viewMoves(v);
      if (ms.length) {
        // Немного случайности, чтобы доигрывания были разные.
        const m = r() < 0.15 ? ms[Math.floor(r() * ms.length)] : greedy(v);
        h.splice(h.indexOf(m.t), 1);
        e = after(e, m);
        passes = 0;
        if (!h.length) return turn === 0 ? pips(hands[1]) : -pips(hands[0]);
        turn = 1 - turn;
      } else if (bazaar.length) {
        h.push(bazaar.pop());
      } else {
        if (++passes >= 2) {
          const a = pips(hands[0]), b = pips(hands[1]);
          return a === b ? 0 : a < b ? b : -a;
        }
        turn = 1 - turn;
      }
    }
    return 0;
  }

  // Раздать невидимые кости: сопернику — без чисел, которых у него точно нет; остальное — в базар.
  function sample(v, r) {
    const pool = shuffle(v.unseen.map((t) => t.slice()), r);
    const ok = pool.filter((t) => !v.oppLacks.some((n) => has(t, n)));
    let opp;
    if (ok.length >= v.opp) opp = ok.slice(0, v.opp);
    else opp = [...ok, ...pool.filter((t) => !ok.includes(t))].slice(0, v.opp);
    const oset = new Set(opp);
    return { opp, bazaar: pool.filter((t) => !oset.has(t)) };
  }

  // Сильный: для каждого хода много раз раздаёт невидимые кости и доигрывает кон; выбирает ход с лучшим итогом.
  function smart(v, r, tries = 36) {
    const ms = viewMoves(v);
    if (ms.length <= 1) return ms[0] || null;
    let best = null, bs = -Infinity;
    for (const m of ms) {
      let sum = 0;
      for (let k = 0; k < tries; k++) {
        const { opp, bazaar } = sample(v, r);
        const mine = v.hand.filter((t) => t !== m.t).map((t) => t.slice());
        const e = after(v.ends || [0, 0], m);
        sum += mine.length ? playout(e, [mine, opp], bazaar, 1, r) : pips(opp);
      }
      // Немного в пользу тяжёлых костей: при равенстве лучше от них избавиться.
      const s = sum / tries + (m.t[0] + m.t[1]) * 0.05;
      if (s > bs) { bs = s; best = m; }
    }
    return best;
  }

  // Ход компьютера: { i, side } или null (тогда брать из базара или пропускать).
  function botMove(st, p, diff, r = Math.random) {
    const v = view(st, p);
    let m;
    if (diff === 'easy') { const ms = viewMoves(v); m = ms.length ? ms[Math.floor(r() * ms.length)] : null; }
    else if (diff === 'mid') m = greedy(v);
    else m = smart(v, r);
    return m ? { i: m.i, side: m.side } : null;
  }

  // Совет игроку p: лучший ход по мнению сильного компьютера.
  const advise = (st, p, r = Math.random) => botMove(st, p, 'hard', r);

  // Сыграть один ход за игрока p целиком (с базаром и пропуском). → список событий.
  function auto(st, p, diff, r = Math.random) {
    const ev = [];
    while (st.phase === 'play' && st.turn === p) {
      const m = botMove(st, p, diff, r);
      if (m) { ev.push(play(st, p, m.i, m.side)); break; }
      if (st.bazaar.length) ev.push({ k: 'draw', p, t: draw(st, p) });
      else { pass(st, p); ev.push({ k: 'pass', p }); }
    }
    return ev;
  }

  // ---------- Раскладка цепочки ----------

  // Единица — короткая сторона кости. Ряд идёт до |x| ≤ X, потом кость встаёт поперёк (поворот) и следующий
  // ряд идёт обратно. Правая ветка спускается вниз, левая поднимается вверх. Дубли лежат поперёк ряда
  // (кроме кости сразу после поворота). → { tiles: [{ cx, cy, h, n1, n2, p, k }], ghost: { L, R }, box }
  // h — лежит вдоль (n1 слева, n2 справа), иначе стоит (n1 сверху, n2 снизу).
  function layout(chain, X) {
    const tiles = [], ghost = {};
    if (!chain) return { tiles, ghost: { C: { cx: 0, cy: 0, h: true } }, box: { x0: -1, x1: 1, y0: -0.5, y1: 0.5 } };
    const c = chain.c, dbl = c.a === c.b;
    tiles.push(dbl ? { cx: 0, cy: 0, h: false, n1: c.a, n2: c.b, p: c.p, k: 'c' } : { cx: 0, cy: 0, h: true, n1: c.a, n2: c.b, p: c.p, k: 'c' });
    const w0 = dbl ? 0.5 : 1;
    for (const [side, s] of [['R', 1], ['L', -1]]) {
      let x = s * w0, y = 0, d = s, turned = false;
      const step = (t, real, idx) => {
        const isD = t.a === t.b, cross = isD && !turned, w = cross ? 1 : 2;
        let tile;
        if ((d > 0 && x + w > X) || (d < 0 && x - w < -X)) {
          const vy = s;
          tile = { cx: x + d * 0.5, cy: y + vy * 0.5, h: false, n1: vy > 0 ? t.a : t.b, n2: vy > 0 ? t.b : t.a };
          x += d; y += vy * 2; d = -d; turned = true;
        } else {
          tile = cross ? { cx: x + d * 0.5, cy: y, h: false, n1: t.a, n2: t.b } : { cx: x + d, cy: y, h: true, n1: d > 0 ? t.a : t.b, n2: d > 0 ? t.b : t.a };
          x += d * w; turned = false;
        }
        if (real) tiles.push(Object.assign(tile, { p: t.p, k: side + idx }));
        return tile;
      };
      chain[side].forEach((t, k) => step(t, true, k));
      ghost[side] = step({ a: 0, b: 1 }, false);
    }
    const box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
    for (const t of tiles) {
      const hw = t.h ? 1 : 0.5, hh = t.h ? 0.5 : 1;
      box.x0 = Math.min(box.x0, t.cx - hw); box.x1 = Math.max(box.x1, t.cx + hw);
      box.y0 = Math.min(box.y0, t.cy - hh); box.y1 = Math.max(box.y1, t.cy + hh);
    }
    return { tiles, ghost, box };
  }

  // ---------- Сохранение ----------

  function valid(st) {
    try {
      if (!st || st.v !== 1 || !DIFFS.includes(st.diff) || !TARGETS.includes(st.target)) return false;
      if (!['play', 'over', 'match'].includes(st.phase) || ![0, 1].includes(st.turn)) return false;
      if (!Array.isArray(st.hands) || st.hands.length !== 2 || !Array.isArray(st.bazaar)) return false;
      if (!Array.isArray(st.scores) || st.scores.length !== 2 || !st.scores.every((s) => Number.isInteger(s) && s >= 0)) return false;
      if (!Array.isArray(st.lacks) || st.lacks.length !== 2 || !st.lacks.every((l) => Array.isArray(l) && l.every((n) => Number.isInteger(n) && n >= 0 && n <= 6))) return false;
      const all = [...st.hands[0], ...st.hands[1], ...st.bazaar];
      const okTile = (t) => Array.isArray(t) && t.length === 2 && t.every((n) => Number.isInteger(n) && n >= 0 && n <= 6);
      if (!all.every(okTile)) return false;
      if (st.chain) {
        const c = st.chain;
        if (!c.c || !Array.isArray(c.L) || !Array.isArray(c.R)) return false;
        const placed = [c.c, ...c.L, ...c.R];
        if (!placed.every((x) => okTile([x.a, x.b]) && [0, 1].includes(x.p))) return false;
        // Числа в цепочке сходятся.
        for (const [arm, start] of [[c.L, c.c.a], [c.R, c.c.b]]) {
          let e = start;
          for (const x of arm) { if (x.a !== e) return false; e = x.b; }
        }
        all.push(...placed.map((x) => [x.a, x.b]));
      }
      const ids = new Set(all.map(id));
      return ids.size === 28 && all.length === 28;
    } catch (e) { return false; }
  }

  const api = {
    DIFFS, TARGETS, DECK, id, pips, has, rng, newMatch, deal, ends, moves, canPlay, play, draw, pass, next,
    view, counts, botMove, advise, auto, greedy, smart, layout, valid,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Domino = api;
})(this);
