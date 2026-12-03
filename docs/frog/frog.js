// «Лягушонок»: дорожки, цепочки шариков, выстрелы, бонусы, уровни, бот и генератор. Без рисования.
//
// Поле — 640×1000 условных точек (на широком экране оно рисуется повёрнутым). Лягушонок сидит в середине.
// По дорожке к нему катится цепочка шариков; шарик, попавший в цепочку, встаёт в неё, и три или больше
// шарика одного цвета подряд пропадают. Если по краям дырки оказались одинаковые цвета, передняя часть
// откатывается назад, и может получиться цепная реакция. Доехал первый шарик до лягушонка — уровень проигран.
//
// Игра идёт тактами (60 в секунду) и зависит только от номера уровня и того, когда и куда стреляли,
// поэтому бот играет ровно в ту же игру, что и человек. На этом стоит проверка уровней.
(function (root) {
  'use strict';

  const W = 640, H = 1000;
  const D = 40, R = D / 2;            // поперечник шарика
  const FPS = 60, DT = 1 / FPS;
  const SHOT_V = 1500;                // скорость выстрела, точек в секунду
  const SHOT_GAP = 0.2;               // секунд между выстрелами
  const MOUTH = 40;                   // откуда вылетает шарик (от середины лягушонка)
  const HIT = D * 0.9;                // на каком расстоянии выстрел «прилипает» к шарику
  const BACK_V = 330;                 // откат к шарику того же цвета
  const RUSH_V = 420;                 // в начале уровня цепочка быстро въезжает
  const LOSE_V = 900;
  const GROW = 0.12;                  // за столько секунд вставленный шарик раздвигает соседей
  const EPS = 0.75;
  const FROG_R = 50;                  // касание лягушонка — поменять шарики
  const BOMB_R = 105;
  const SEP = 54;                     // дальние части дорожки — не ближе (чтобы шарики не налезали)
  const END_R = 82;                   // где кончается дорожка: так далеко от середины лягушонка
  const BOMB = -1, RAINBOW = -2;      // особые шарики во рту

  // Цвета шариков (рисование — в draw.js) и бонусы.
  const COLOR_NAMES = ['красный', 'жёлтый', 'зелёный', 'синий', 'фиолетовый', 'оранжевый'];
  const BONUS = {
    slow: { icon: '🐌', name: 'Улитка', text: 'шарики ползут медленно', time: 9 },
    back: { icon: '⏪', name: 'Назад', text: 'цепочка откатывается назад', time: 1.6 },
    bomb: { icon: '💥', name: 'Хлопушка', text: 'следующий выстрел лопает все шарики вокруг' },
    stop: { icon: '❄️', name: 'Снежинка', text: 'шарики замерли', time: 5 },
    rainbow: { icon: '🌈', name: 'Радуга', text: 'следующий шарик подходит к любому цвету' },
    aim: { icon: '🎯', name: 'Прицел', text: 'видно, куда полетит шарик', time: 15 },
    zap: { icon: '⚡', name: 'Молния', text: 'пропадают все шарики этого цвета' },
  };
  const TIMED = ['slow', 'back', 'stop', 'aim'];

  // ---------- Случайные числа ----------

  function rng(seed) {
    let a = (seed >>> 0) || 1;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // То же, но состояние хранится в объекте игры — его можно сохранить и скопировать.
  function rnd(st) {
    st.r = (st.r + 0x6d2b79f5) | 0;
    let t = Math.imul(st.r ^ (st.r >>> 15), 1 | st.r);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  // ---------- Дорожки ----------

  // Ломаная → точки через каждые STEP вдоль дорожки.
  const STEP = 2;
  function resample(pts) {
    const xs = [pts[0][0]], ys = [pts[0][1]];
    let want = STEP, acc = 0;
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      const seg = Math.hypot(x1 - x0, y1 - y0);
      while (acc + seg >= want) {
        const f = (want - acc) / seg;
        xs.push(x0 + (x1 - x0) * f);
        ys.push(y0 + (y1 - y0) * f);
        want += STEP;
      }
      acc += seg;
    }
    const n = xs.length;
    const P = { x: Float64Array.from(xs), y: Float64Array.from(ys), n, len: (n - 1) * STEP };
    const d0 = Math.hypot(xs[1] - xs[0], ys[1] - ys[0]), d1 = Math.hypot(xs[n - 1] - xs[n - 2], ys[n - 1] - ys[n - 2]);
    P.tx0 = (xs[1] - xs[0]) / d0; P.ty0 = (ys[1] - ys[0]) / d0;
    P.tx1 = (xs[n - 1] - xs[n - 2]) / d1; P.ty1 = (ys[n - 1] - ys[n - 2]) / d1;
    return P;
  }

  // Точка дорожки на расстоянии s от начала (за краями — продолжение по прямой).
  function at(P, s, out = {}) {
    const i = s / STEP;
    if (i <= 0) { out.x = P.x[0] + P.tx0 * s; out.y = P.y[0] + P.ty0 * s; return out; }
    if (i >= P.n - 1) { const e = s - P.len; out.x = P.x[P.n - 1] + P.tx1 * e; out.y = P.y[P.n - 1] + P.ty1 * e; return out; }
    const k = i | 0, f = i - k;
    out.x = P.x[k] + (P.x[k + 1] - P.x[k]) * f;
    out.y = P.y[k] + (P.y[k + 1] - P.y[k]) * f;
    return out;
  }
  // Направление дорожки в точке s (единичный вектор).
  function dir(P, s) {
    const k = Math.max(0, Math.min(P.n - 2, Math.floor(s / STEP)));
    const dx = P.x[k + 1] - P.x[k], dy = P.y[k + 1] - P.y[k], d = Math.hypot(dx, dy) || 1;
    return { x: dx / d, y: dy / d };
  }

  // Спираль вокруг лягушонка. ax, ay — полуоси первого витка, sq — 2 для эллипса, больше — ближе к прямоугольнику,
  // wave — волны вдоль витка (сколько штук на круг и насколько), a0 — откуда начинается (в градусах, 0 — справа).
  function spiral(o, F) {
    const sq = o.sq || 2, turns = o.turns, dirn = o.dir || 1, r = o.r || END_R;
    const a0 = (o.a0 || 0) * Math.PI / 180;
    const n = Math.ceil(turns * 1600), pts = [];
    for (let k = 0; k <= n; k++) {
      const u = k / n, th = a0 + dirn * u * turns * Math.PI * 2;
      let rx = o.ax + (r - o.ax) * u, ry = o.ay + (r - o.ay) * u;
      if (o.wave) {
        const w = 1 + o.wave[1] * Math.sin(o.wave[0] * th) * Math.min(1, (1 - u) * 4);
        rx *= w; ry *= w;
      }
      // К концу виток становится круглым: дорожка кончается ровно у лягушонка.
      const c = Math.cos(th), s = Math.sin(th), e = 2 / (sq + (2 - sq) * u * u);
      pts.push([F.x + rx * Math.sign(c) * Math.pow(Math.abs(c), e), F.y + ry * Math.sign(s) * Math.pow(Math.abs(s), e)]);
    }
    return pts;
  }

  // Змейка: ряды туда-обратно с одной стороны от лягушонка, последний ряд подходит к нему сбоку.
  // side — с какой стороны (top, bottom, left, right), rows — сколько рядов до последнего, gap — между рядами,
  // span — [от, до] вдоль ряда, flip — первый ряд идёт в обратную сторону, wave — [волн в ряду, высота].
  function snake(o, F) {
    const side = o.side || 'top', gap = o.gap || 90, rows = o.rows;
    // Своя система координат: u — вдоль рядов, v — от края к лягушонку.
    const toXY = {
      top: (u, v) => [u, v], bottom: (u, v) => [u, H - v], left: (u, v) => [v, u], right: (u, v) => [W - v, u],
    }[side];
    const fu = side === 'top' || side === 'bottom' ? F.x : F.y;
    const fv = { top: F.y, bottom: H - F.y, left: F.x, right: W - F.x }[side];
    const along = side === 'top' || side === 'bottom' ? W : H;
    const [u0, u1] = o.span || [35 + gap / 2, along - 35 - gap / 2];
    const vEnd = fv - (o.near || 80);
    const pts = [], push = (u, v) => pts.push(toXY(u, v));
    let d = o.flip ? -1 : 1;
    for (let k = 0; k <= rows; k++) {
      const v = vEnd - (rows - k) * gap, last = k === rows;
      const from = d > 0 ? u0 : u1;
      const to = last ? fu - d * Math.sqrt(Math.max(0, END_R * END_R - (fv - v) * (fv - v))) : (d > 0 ? u1 : u0);
      const len = Math.abs(to - from), m = Math.ceil(len);
      for (let i = 0; i <= m; i++) {
        const t = i / m, u = from + (to - from) * t;
        let dv = 0;
        if (o.wave && !last) dv = o.wave[1] * Math.sin(Math.PI * 2 * o.wave[0] * t) * Math.min(1, t * 5, (1 - t) * 5);
        push(u, v + dv);
      }
      if (last) break;
      // Полукруг к следующему ряду.
      const c = v + gap / 2, rr = gap / 2;
      for (let i = 1; i < 180; i++) {
        const a = -Math.PI / 2 + Math.PI * i / 180;
        push(to + d * rr * Math.cos(a), c + rr * Math.sin(a));
      }
      d = -d;
    }
    return pts;
  }

  // Описание дорожки → ломаная. Спираль с двумя рукавами даёт две дорожки.
  function pathPoints(spec, F) {
    if (spec.kind === 'spiral') {
      if (spec.arms === 2) return [spiral(spec, F), spiral({ ...spec, a0: (spec.a0 || 0) + 180 }, F)];
      return [spiral(spec, F)];
    }
    if (spec.kind === 'snake') return [snake(spec, F)];
    throw new Error('unknown path ' + spec.kind);
  }

  // ---------- Уровень ----------

  // def: { name, world, paths: [описания], colors, count (шариков на дорожку), speed (точек в секунду),
  //        run (как часто цвет повторяется), bonus: [виды], every (раз в сколько шариков бонус), rush }
  function build(def) {
    const F = def.frog || { x: W / 2, y: H / 2 };
    const paths = [];
    for (const spec of def.paths) for (const pts of pathPoints(spec, F)) paths.push(resample(pts));
    return {
      def, name: def.name, world: def.world, frog: F, paths,
      colors: def.colors, count: def.count, speed: def.speed, run: def.run ?? 0.3,
      bonus: def.bonus || [], every: def.every || 12, rush: def.rush ?? 0.3, seed: def.seed || 1,
    };
  }

  // Что с дорожками не так (пустой список — всё хорошо): выход за поле, слишком близкие витки, крутые повороты,
  // слишком близко к лягушонку.
  function problems(L) {
    const out = [], F = L.frog, pts = [];
    L.paths.forEach((P, p) => {
      for (let s = 0; s <= P.len; s += 6) {
        const q = at(P, s);
        pts.push({ p, s, x: q.x, y: q.y, len: P.len });
        if (q.x < 28 || q.x > W - 28 || q.y < 28 || q.y > H - 28) { out.push(`дорожка ${p + 1}: за краем поля (${q.x | 0}, ${q.y | 0})`); break; }
      }
      const e = at(P, P.len);
      const de = Math.hypot(e.x - F.x, e.y - F.y);
      if (de > END_R + 6) out.push(`дорожка ${p + 1}: кончается далеко от лягушонка (${de | 0})`);
      if (P.len < 900) out.push(`дорожка ${p + 1}: короткая (${P.len | 0})`);
    });
    for (const a of pts) {
      const df = Math.hypot(a.x - F.x, a.y - F.y);
      if (df < END_R - 6 || (a.s < a.len - 200 && df < 100)) { out.push(`дорожка ${a.p + 1}: близко к лягушонку на ${a.s | 0}`); break; }
    }
    let close = 0;
    for (let i = 0; i < pts.length && close < 3; i++) {
      const a = pts[i];
      for (let j = i + 1; j < pts.length; j++) {
        const b = pts[j];
        if (a.p === b.p && b.s - a.s < 2.3 * D) continue;
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < SEP) { out.push(`дорожка ${a.p + 1} на ${a.s | 0} близко к дорожке ${b.p + 1} на ${b.s | 0}: ${d.toFixed(0)}`); close++; break; }
      }
    }
    return out;
  }

  // ---------- Игра ----------

  function start(L, opt = {}) {
    const st = {
      t: 0, r: (L.seed * 2654435761) >>> 0 || 7, id: 0,
      chains: L.paths.map((P, p) => ({ p, balls: [], left: L.count, prev: [-1, -1], since: 0, rush: true, combo: 0 })),
      shots: [], ammo: [0, 0], aim: -Math.PI / 2, cool: 0,
      fx: { slow: 0, back: 0, stop: 0, aim: 0 },
      score: 0, popped: 0, fired: 0, maxFrac: 0, front: 0, over: null, ev: [],
      calm: !!opt.calm, total: L.count * L.paths.length,
    };
    for (const ch of st.chains) spawn(L, st, ch);
    st.ammo = [pickAmmo(L, st), pickAmmo(L, st)];
    return st;
  }

  function clone(st) {
    const c = JSON.parse(JSON.stringify(st));
    return c;
  }

  const need = (a, b) => D * (a.w + b.w) / 2;
  const touching = (a, b) => a.s - b.s <= need(a, b) + EPS;

  // Новый шарик в хвост цепочки. Цвет часто повторяет предыдущий (так легче), но трёх одинаковых подряд не бывает.
  function newColor(L, st, ch) {
    const [a, b] = ch.prev;
    let c;
    if (a >= 0 && a !== b && rnd(st) < L.run) c = a;
    else {
      c = Math.floor(rnd(st) * (L.colors - (a >= 0 ? 1 : 0)));
      if (a >= 0 && c >= a) c++;
    }
    ch.prev = [c, a];
    return c;
  }

  function spawn(L, st, ch) {
    const B = ch.balls;
    while (ch.left > 0 && (B.length === 0 || B[B.length - 1].s >= 0)) {
      const c = newColor(L, st, ch);
      let bonus = '';
      ch.since++;
      if (L.bonus.length && ch.since >= L.every && st.t > 0 && rnd(st) < 0.35) {
        bonus = L.bonus[Math.floor(rnd(st) * L.bonus.length)];
        ch.since = 0;
      }
      B.push({ id: ++st.id, c, s: B.length ? B[B.length - 1].s - D : 0, w: 1, b: bonus, x: 0, y: 0 });
      ch.left--;
    }
  }

  // Цвет следующего шарика во рту — один из тех, что видны на поле.
  function pickAmmo(L, st) {
    let n = 0;
    for (const ch of st.chains) for (const b of ch.balls) if (b.s >= 0) n++;
    if (!n) {
      for (const ch of st.chains) n += ch.balls.length;
      if (!n) return Math.floor(rnd(st) * L.colors);
      let k = Math.floor(rnd(st) * n);
      for (const ch of st.chains) { if (k < ch.balls.length) return ch.balls[k].c; k -= ch.balls.length; }
    }
    let k = Math.floor(rnd(st) * n);
    for (const ch of st.chains) for (const b of ch.balls) if (b.s >= 0 && k-- === 0) return b.c;
    return 0;
  }

  // Цвета, которых на поле больше нет, во рту заменяются.
  function fixAmmo(L, st) {
    const have = new Set();
    for (const ch of st.chains) for (const b of ch.balls) have.add(b.c);
    if (!have.size) return;
    for (let i = 0; i < 2; i++) if (st.ammo[i] >= 0 && !have.has(st.ammo[i])) st.ammo[i] = pickAmmo(L, st);
  }

  function shoot(L, st, angle) {
    if (st.over || st.cool > 0) return false;
    st.aim = angle;
    const F = L.frog, c = Math.cos(angle), s = Math.sin(angle);
    st.shots.push({ x: F.x + c * MOUTH, y: F.y + s * MOUTH, vx: c, vy: s, c: st.ammo[0] });
    st.ammo = [st.ammo[1], pickAmmo(L, st)];
    st.cool = SHOT_GAP;
    st.fired++;
    st.ev.push({ k: 'shoot' });
    return true;
  }

  function swap(st) {
    if (st.over) return false;
    st.ammo = [st.ammo[1], st.ammo[0]];
    st.ev.push({ k: 'swap' });
    return true;
  }

  // Убрать шарики lo..hi из цепочки (с очками, событием и бонусами).
  function remove(L, st, ch, lo, hi, combo) {
    const gone = ch.balls.splice(lo, hi - lo + 1);
    const n = gone.length;
    st.popped += n;
    st.score += n * 10 * Math.max(1, combo);
    st.ev.push({ k: 'pop', balls: gone.map((b) => ({ x: b.x, y: b.y, c: b.c })), combo, n });
    for (const b of gone) if (b.b) bonus(L, st, b.b, b.c, b);
  }

  // Ряд одного цвета вокруг шарика i (только касающиеся друг друга).
  function runAround(B, i) {
    const c = B[i].c;
    let lo = i, hi = i;
    while (lo > 0 && B[lo - 1].c === c && touching(B[lo - 1], B[lo])) lo--;
    while (hi < B.length - 1 && B[hi + 1].c === c && touching(B[hi], B[hi + 1])) hi++;
    return [lo, hi];
  }

  function matchAt(L, st, ch, i, combo) {
    const [lo, hi] = runAround(ch.balls, i);
    if (hi - lo + 1 < 3) return false;
    remove(L, st, ch, lo, hi, combo);
    return true;
  }

  function bonus(L, st, kind, color, ball) {
    st.ev.push({ k: 'bonus', b: kind, x: ball.x, y: ball.y });
    const info = BONUS[kind];
    if (info.time) st.fx[kind] = Math.max(st.fx[kind], info.time);
    if (kind === 'back') st.fx.stop = 0;
    if (kind === 'bomb') st.ammo[0] = BOMB;
    if (kind === 'rainbow') st.ammo[0] = RAINBOW;
    if (kind === 'zap') {
      for (const ch of st.chains) {
        const gone = [], len = L.paths[ch.p].len;
        for (let j = ch.balls.length - 1; j >= 0; j--) {
          const b = ch.balls[j];
          if (b.c === color && b.s >= 0 && b.s <= len) gone.unshift(...ch.balls.splice(j, 1));
        }
        if (gone.length) {
          st.popped += gone.length;
          st.score += gone.length * 10;
          st.ev.push({ k: 'pop', balls: gone.map((b) => ({ x: b.x, y: b.y, c: b.c })), combo: 0, n: gone.length, zap: true });
          for (const b of gone) if (b.b && b.b !== 'zap') bonus(L, st, b.b, b.c, b);
        }
      }
    }
  }

  // Скорость хвостовой части цепочки (её толкают из трубы).
  function tailSpeed(L, st, ch, head) {
    if (st.over === 'lose') return LOSE_V;
    const P = L.paths[ch.p];
    if (st.fx.back > 0) return -200;
    let v = L.speed * (st.calm ? 0.7 : 1);
    // У самого лягушонка цепочка притормаживает: есть время спастись.
    const f = head / P.len;
    if (f > 0.7) v *= 1 - 0.3 * Math.min(1, (f - 0.7) / 0.3);
    if (st.fx.slow > 0) v *= 0.4;
    if (st.fx.stop > 0) v = 0;
    if (ch.rush) v = Math.max(v, RUSH_V);
    return v;
  }

  function moveChain(L, st, ch) {
    const P = L.paths[ch.p], B = ch.balls;
    spawn(L, st, ch);
    const n = B.length;
    if (!n) return;
    for (const b of B) if (b.w < 1) b.w = Math.min(1, b.w + DT / GROW);
    // Разрывы до движения: по ним видно, где части цепочки сомкнулись.
    const cuts = [];
    for (let i = 0; i < n - 1; i++) if (!touching(B[i], B[i + 1])) cuts.push(i);
    let from = 0;
    for (let k = 0; k <= cuts.length; k++) {
      const to = k < cuts.length ? cuts[k] : n - 1;
      let v = 0;
      if (k === cuts.length) v = tailSpeed(L, st, ch, B[from].s);
      else if (B[to].c === B[to + 1].c && st.over !== 'lose') v = -BACK_V;
      if (v) for (let i = from; i <= to; i++) B[i].s += v * DT;
      from = to + 1;
    }
    for (let i = n - 2; i >= 0; i--) {
      const q = B[i + 1].s + need(B[i], B[i + 1]);
      if (B[i].s < q) B[i].s = q;
    }
    if (ch.rush && (B[0].s >= L.rush * P.len || ch.left === 0)) ch.rush = false;
    // Сомкнулись одинаковые цвета — цепная реакция.
    if (st.over !== 'lose') {
      const ids = cuts.filter((i) => touching(B[i], B[i + 1]) && B[i].c === B[i + 1].c).map((i) => B[i].id);
      for (const id of ids) {
        const i = B.findIndex((b) => b.id === id);
        if (i < 0) continue;
        if (matchAt(L, st, ch, i, ch.combo + 1)) ch.combo++;
        else ch.combo = 0;
      }
    }
    for (const b of B) at(P, b.s, b);
  }

  // Выстрел попал в шарик i цепочки ch.
  function hit(L, st, shot, ch, i) {
    const B = ch.balls, b = B[i], P = L.paths[ch.p];
    if (shot.c === BOMB) {
      st.ev.push({ k: 'boom', x: shot.x, y: shot.y });
      for (const c of st.chains) {
        const len = L.paths[c.p].len;
        for (let j = c.balls.length - 1; j >= 0; j--) {
          const q = c.balls[j];
          if (q && q.s >= 0 && q.s <= len && Math.hypot(q.x - shot.x, q.y - shot.y) < BOMB_R) remove(L, st, c, j, j, 1);
        }
      }
      return;
    }
    const color = shot.c === RAINBOW ? b.c : shot.c;
    const t = dir(P, b.s);
    const front = (shot.x - b.x) * t.x + (shot.y - b.y) * t.y > 0;
    const j = front ? i : i + 1;
    const nb = { id: ++st.id, c: color, s: front ? b.s + D / 2 : b.s - D / 2, w: 0, b: '', x: 0, y: 0, fx: shot.x, fy: shot.y };
    at(P, nb.s, nb);
    B.splice(j, 0, nb);
    st.ev.push({ k: 'stick', x: shot.x, y: shot.y, c: color });
    if (matchAt(L, st, ch, j, 1)) ch.combo = 1;
    else ch.combo = 0;
  }

  function moveShots(L, st) {
    const sub = 5, stepLen = SHOT_V * DT / sub;
    for (let k = st.shots.length - 1; k >= 0; k--) {
      const sh = st.shots[k];
      let done = false;
      for (let q = 0; q < sub && !done; q++) {
        sh.x += sh.vx * stepLen;
        sh.y += sh.vy * stepLen;
        let best = null, bd = HIT;
        for (const ch of st.chains) {
          const len = L.paths[ch.p].len, B = ch.balls;
          for (let i = 0; i < B.length; i++) {
            const b = B[i];
            if (b.s < 0 || b.s > len) continue;
            const d = Math.hypot(b.x - sh.x, b.y - sh.y);
            if (d < bd) { bd = d; best = [ch, i]; }
          }
        }
        if (best) { hit(L, st, sh, best[0], best[1]); done = true; }
        else if (sh.x < -R || sh.x > W + R || sh.y < -R || sh.y > H + R) { st.ev.push({ k: 'miss' }); done = true; }
      }
      if (done) st.shots.splice(k, 1);
    }
  }

  // Один такт.
  function step(L, st) {
    st.ev = [];
    if (st.over === 'win') { st.t++; return st; }
    st.t++;
    st.cool = Math.max(0, st.cool - DT);
    for (const k of TIMED) st.fx[k] = Math.max(0, st.fx[k] - DT);
    for (const ch of st.chains) moveChain(L, st, ch);
    if (st.over === 'lose') {
      st.shots = [];
      for (const ch of st.chains) ch.balls = ch.balls.filter((b) => b.s < L.paths[ch.p].len + D);
      return st;
    }
    moveShots(L, st);
    fixAmmo(L, st);
    let front = 0;
    for (const ch of st.chains) {
      const P = L.paths[ch.p];
      if (ch.balls.length) front = Math.max(front, ch.balls[0].s / P.len);
    }
    st.front = front;
    st.maxFrac = Math.max(st.maxFrac, front);
    if (front >= 1) { st.over = 'lose'; st.ev.push({ k: 'lose' }); return st; }
    if (st.chains.every((ch) => ch.left === 0 && ch.balls.length === 0)) {
      st.over = 'win';
      st.shots = [];
      st.ev.push({ k: 'win' });
    }
    return st;
  }

  // Звёздочки за уровень: как близко шарики подбирались к лягушонку.
  const stars = (st) => st.maxFrac < 0.6 ? 3 : st.maxFrac < 0.85 ? 2 : 1;
  // Сколько шариков ещё не вылопано (для полоски).
  const remaining = (st) => st.chains.reduce((n, ch) => n + ch.left + ch.balls.length, 0);

  // Куда долетит выстрел под углом angle (без учёта движения цепочки): { x, y, ch, i } или точка у края поля.
  function trace(L, st, angle) {
    const F = L.frog, c = Math.cos(angle), s = Math.sin(angle);
    let best = null, bu = Infinity;
    for (const ch of st.chains) {
      const len = L.paths[ch.p].len;
      ch.balls.forEach((b, i) => {
        if (b.s < 0 || b.s > len) return;
        const dx = b.x - F.x, dy = b.y - F.y, u = dx * c + dy * s, perp = Math.abs(dx * s - dy * c);
        if (u < MOUTH || perp >= HIT) return;
        const hu = u - Math.sqrt(HIT * HIT - perp * perp);
        if (hu < bu) { bu = hu; best = { ch: st.chains.indexOf(ch), i }; }
      });
    }
    if (best) return { x: F.x + c * bu, y: F.y + s * bu, ...best };
    // До края поля.
    let u = Infinity;
    if (c > 1e-9) u = Math.min(u, (W - F.x) / c); else if (c < -1e-9) u = Math.min(u, -F.x / c);
    if (s > 1e-9) u = Math.min(u, (H - F.y) / s); else if (s < -1e-9) u = Math.min(u, -F.y / s);
    return { x: F.x + c * u, y: F.y + s * u, ch: -1, i: -1 };
  }

  // ---------- Бот ----------

  // Решение бота: { angle, swap } или null (если стрелять нечем). Смотрит на видимые шарики,
  // прикидывает, куда они уедут, пока летит выстрел, и куда выстрел на самом деле попадёт (ближний шарик
  // закрывает дальний), и выбирает, где получится собрать три — лучше всего поближе к лягушонку.
  // look — сколько случайных шариков он успевает рассмотреть (человек видит не всё), r — его случайные числа.
  function think(L, st, look = 0, r = Math.random) {
    const F = L.frog;
    const items = [];
    for (const ch of st.chains) {
      const P = L.paths[ch.p], B = ch.balls, n = B.length;
      if (!n) continue;
      // Скорость каждого шарика.
      const v = new Float64Array(n);
      let from = 0;
      for (let i = 0; i <= n - 1; i++) {
        if (i === n - 1 || !touching(B[i], B[i + 1])) {
          let sp = 0;
          if (i === n - 1) sp = tailSpeed(L, st, ch, B[from].s);
          else if (B[i].c === B[i + 1].c) sp = -BACK_V;
          for (let j = from; j <= i; j++) v[j] = sp;
          from = i + 1;
        }
      }
      for (let i = 0; i < n; i++) {
        const b = B[i];
        if (b.s < 0 || b.s > P.len) continue;
        items.push({ ch, P, i, b, v: v[i] });
      }
    }
    if (!items.length) return null;
    const opts = [st.ammo[0], st.ammo[1]];
    let best = null;
    const tmp = {};
    let targets = items;
    if (look && look < items.length) {
      targets = items.slice();
      for (let i = 0; i < look; i++) {
        const j = i + Math.floor(r() * (targets.length - i));
        [targets[i], targets[j]] = [targets[j], targets[i]];
      }
      targets.length = look;
    }
    for (const it of targets) {
      const d0 = Math.hypot(it.b.x - F.x, it.b.y - F.y);
      const tFly = Math.max(0, d0 - MOUTH) / SHOT_V;
      at(it.P, it.b.s + it.v * tFly, tmp);
      const angle = Math.atan2(tmp.y - F.y, tmp.x - F.x);
      const c = Math.cos(angle), s = Math.sin(angle);
      // Во что попадёт на самом деле.
      let hitIt = null, hu = Infinity;
      for (const o of items) {
        const dd = Math.hypot(o.b.x - F.x, o.b.y - F.y);
        at(o.P, o.b.s + o.v * Math.max(0, dd - MOUTH) / SHOT_V, tmp);
        const dx = tmp.x - F.x, dy = tmp.y - F.y, u = dx * c + dy * s, perp = Math.abs(dx * s - dy * c);
        if (u < MOUTH || perp >= HIT) continue;
        const h = u - Math.sqrt(HIT * HIT - perp * perp);
        if (h < hu) { hu = h; hitIt = { o, px: F.x + c * h, py: F.y + s * h, bx: tmp.x, by: tmp.y }; }
      }
      if (!hitIt) continue;
      const { o } = hitIt;
      const t = dir(o.P, o.b.s);
      const front = (hitIt.px - hitIt.bx) * t.x + (hitIt.py - hitIt.by) * t.y > 0;
      for (let k = 0; k < 2; k++) {
        const val = value(L, st, o.ch, o.P, o.i, front, opts[k], hitIt.px, hitIt.py) - (k ? 3 : 0);
        if (!best || val > best.val) best = { val, angle, swap: k === 1 };
      }
    }
    return best;
  }

  // Насколько хорош выстрел цветом color в шарик i (front — встанет перед ним).
  function value(L, st, ch, P, i, front, color, px, py) {
    const B = ch.balls, frac = B[i].s / P.len;
    if (color === BOMB) {
      let n = 0;
      for (const c of st.chains) for (const q of c.balls) if (q.s >= 0 && Math.hypot(q.x - px, q.y - py) < BOMB_R) n++;
      return n * 60 + frac * 500;
    }
    if (color === RAINBOW) color = B[i].c;
    // Соседи вставленного шарика: a — впереди, b — позади.
    const a = front ? i - 1 : i, b = front ? i : i + 1;
    let run = 1, lo = -1, hi = -1;
    if (a >= 0 && B[a].c === color && (front ? touching(B[a], B[i]) : true)) {
      let j = a; run++; while (j > 0 && B[j - 1].c === color && touching(B[j - 1], B[j])) { j--; run++; } lo = j;
    }
    if (b < B.length && B[b].c === color && (front ? true : touching(B[i], B[b]))) {
      let j = b; run++; while (j < B.length - 1 && B[j + 1].c === color && touching(B[j], B[j + 1])) { j++; run++; } hi = j;
    }
    if (run >= 3) {
      let v = 1000 + run * 60 + frac * 900;
      // После лопания сойдутся одинаковые цвета — будет цепочка.
      const l = lo >= 0 ? lo - 1 : a, r = hi >= 0 ? hi + 1 : b;
      if (l >= 0 && r < B.length && l !== r && B[l].c === B[r].c) v += 400;
      for (let j = lo >= 0 ? lo : b; j <= (hi >= 0 ? hi : a); j++) if (B[j] && B[j].b) v += 150;
      return v;
    }
    if (run === 2) return 200 + frac * 500;
    // Ничего не собрать: лучше подальше от лягушонка и не разбивая пары.
    let v = -100 - frac * 400;
    if (a >= 0 && b < B.length && B[a].c === B[b].c) v -= 150;
    return v;
  }

  // Сыграть уровень ботом. every — секунд между выстрелами, noise — ошибка прицела в градусах, look — см. think,
  // speed — во сколько раз цепочка быстрее обычного (запас). → { win, maxFrac, t, fired, st }
  function play(L, opt = {}) {
    const every = opt.every ?? 0.6, noise = (opt.noise ?? 0) * Math.PI / 180, r = rng(opt.seed || 1);
    const L2 = opt.speed && opt.speed !== 1 ? { ...L, speed: L.speed * opt.speed } : L;
    const st = start(L2, opt);
    const limit = (opt.minutes || 20) * 60 * FPS;
    let wait = 0;
    while (!st.over && st.t < limit) {
      if (wait <= 0 && st.cool <= 0 && !st.shots.length) {
        const d = think(L2, st, opt.look || 0, r);
        if (d) {
          if (d.swap) swap(st);
          shoot(L2, st, d.angle + (r() * 2 - 1) * noise);
          wait = every;
        }
      }
      wait -= DT;
      step(L2, st);
      if (opt.tick) opt.tick(st);
    }
    return { win: st.over === 'win', maxFrac: st.maxFrac, t: st.t / FPS, fired: st.fired, st };
  }

  // ---------- Уровни ----------

  const WORLDS = ['pond', 'meadow', 'forest', 'autumn', 'night'];
  // Бонусы появляются по одному: на уровне, где бонус встречается впервые, о нём рассказывают.
  const INTRO = { 2: 'slow', 3: 'back', 4: 'bomb', 5: 'stop', 6: 'rainbow', 8: 'aim', 10: 'zap' };
  const sp = (turns, o = {}) => ({ kind: 'spiral', turns, ax: 275, ay: 450, ...o });
  const sn = (side, rows, o = {}) => ({ kind: 'snake', side, rows, ...o });
  // [название, дорожки, цветов, шариков на дорожку, скорость, повторы цвета, подсказка]
  const TABLE = [
    ['Первые шарики', [sn('top', 3, { gap: 100 })], 3, 35, 22, 0.45, 'Коснись поля — лягушонок плюнет шариком туда. Собери три одного цвета!'],
    ['Кувшинки', [sp(1.5, { a0: 90 })], 3, 39, 24, 0.45, 'Шарики катятся по кругу. Стреляй в те, что ближе к лягушонку.'],
    ['Камыши', [sn('bottom', 4, { gap: 92, wave: [2, 10] })], 3, 42, 25, 0.42, 'Коснись лягушонка — он поменяет шарик во рту на тот, что на спине.'],
    ['Водомерки', [sn('left', 2, { gap: 92 })], 4, 46, 27, 0.42, 'Уже четыре цвета. Не спеши: сначала посмотри, куда подходит шарик.'],
    ['Водоворот', [sp(2.2, { a0: 270, dir: -1, ax: 280, ay: 455 })], 4, 49, 28, 0.4, 'Если по краям дырки сойдутся одинаковые цвета, они тоже лопнут!'],

    ['Ромашки', [sp(1.6, { a0: 0, wave: [5, 0.07] })], 4, 53, 26, 0.38, 'Лопни сразу много шариков — получишь больше очков.'],
    ['Змейка', [sn('top', 4, { gap: 92, wave: [3, 12], flip: true })], 4, 56, 31, 0.38, 'Длинная змейка: начни с тех шариков, что ближе к лягушонку.'],
    ['Одуванчики', [sn('right', 2, { gap: 94, flip: true })], 4, 60, 22, 0.37, 'Шарик с картинкой — бонус. Лопни его вместе с соседями!'],
    ['Пчелиный круг', [sp(2, { a0: 180, sq: 3 })], 4, 63, 35, 0.36, 'Ближний виток закрывает дальние — целься в щёлочки.'],
    ['Тропинки', [sn('bottom', 4, { gap: 92, wave: [2, 14] })], 4, 67, 32, 0.35, 'Молния лопает все шарики своего цвета.'],

    ['Грибная тропа', [sp(2.3, { a0: 45, sq: 3.5, dir: -1 })], 5, 70, 34, 0.36, 'Теперь пять цветов. Лягушонок даёт только те, что есть на поле.'],
    ['Корни', [sn('left', 2, { gap: 94, wave: [3, 14], flip: true })], 5, 74, 31, 0.35, 'Ищи, где рядом уже стоят два одинаковых.'],
    ['Ёлочки', [sn('top', 4, { gap: 92, wave: [2, 12] })], 5, 78, 28, 0.34, 'Не подходит шарик? Поменяй его или отправь подальше от лягушонка.'],
    ['Совиный круг', [sp(2, { a0: 225, wave: [4, 0.09] })], 5, 81, 42, 0.34, 'Совы не спят: шариков стало больше.'],
    ['Два ручья', [sn('top', 3, { gap: 100 }), sn('bottom', 3, { gap: 100, flip: true })], 5, 47, 17, 0.36, 'Две цепочки сразу! Следи за обеими.'],

    ['Листопад', [sp(2.4, { a0: 135, sq: 2.5 })], 5, 88, 46, 0.33, 'Шарики едут быстрее. Не пропусти бонусы!'],
    ['Рябина', [sn('right', 2, { gap: 92, wave: [2, 14] })], 5, 92, 38, 0.33, 'Длинные прямые ряды: удобно стрелять издалека.'],
    ['Тыквы', [sp(1.4, { arms: 2, a0: 90, sq: 2.5 })], 5, 52, 27, 0.34, 'Две спирали друг в друге.'],
    ['Ветер', [sn('bottom', 4, { gap: 92, wave: [3, 13], flip: true })], 5, 99, 34, 0.32, 'Ветер гонит шарики — стреляй почаще.'],
    ['Два вихря', [sp(1.6, { arms: 2, a0: 0, sq: 3, dir: -1 })], 5, 56, 31, 0.33, 'Два вихря крутятся к лягушонку.'],

    ['Светлячки', [sp(2.2, { a0: 315, wave: [6, 0.06] })], 6, 106, 44, 0.32, 'Ночь: шесть цветов, будь внимателен.'],
    ['Луна', [sn('left', 2, { gap: 94 }), sn('right', 2, { gap: 94, flip: true })], 6, 60, 18, 0.33, 'Две дорожки с боков, лягушонок между ними.'],
    ['Звездопад', [sn('top', 4, { gap: 92, wave: [3, 12] })], 6, 113, 31, 0.31, 'Звёзды падают, шарики катятся.'],
    ['Две реки', [sn('top', 4, { gap: 92, wave: [2, 12], flip: true }), sn('bottom', 4, { gap: 92, wave: [2, 12] })], 6, 64, 24, 0.32, 'Две длинные реки.'],
    ['Большая ночь', [sp(1.7, { arms: 2, a0: 45, sq: 3 })], 6, 66, 31, 0.31, 'Последний уровень. Ты справишься!'],
  ];
  const LEVELS = TABLE.map(([name, paths, colors, count, speed, run, hint], i) => {
    const bonus = Object.entries(INTRO).filter(([n]) => Number(n) <= i + 1).map(([, b]) => b);
    return { name, world: WORLDS[Math.floor(i / 5)], paths, colors, count, speed, run, hint, bonus, every: 11, seed: 101 + i * 37, intro: INTRO[i + 1] || '' };
  });

  // ---------- Случайные уровни ----------

  // Кем проверяются случайные уровни: бот-«ребёнок» видит 6 случайных шариков, мажет на 2,5° и стреляет
  // раз в every секунд (так проходятся примерно 8-й, 15-й и 23-й уровни).
  const CHECK = {
    easy: { every: 2, look: 6, noise: 2.5 },
    mid: { every: 1.4, look: 6, noise: 2.5 },
    hard: { every: 0.95, look: 6, noise: 2.5 },
  };

  function randomDef(seed, level = 'easy') {
    const r = rng(seed * 13 + level.length * 7919);
    const pick = (a) => a[Math.floor(r() * a.length)];
    const between = (a, b) => a + (b - a) * r();
    const lvl = { easy: 0, mid: 1, hard: 2 }[level];
    let paths;
    const two = lvl > 0 && r() < 0.25 * lvl;
    if (two) {
      if (r() < 0.5) {
        paths = [{ kind: 'spiral', arms: 2, turns: between(1.1, 1.7), dir: pick([1, -1]), a0: pick([0, 90, 45, 135]), ax: between(250, 280), ay: between(380, 450), sq: pick([2, 2.5, 3]) }];
      } else {
        const sides = pick([['top', 'bottom'], ['left', 'right']]);
        const vert = sides[0] === 'top';
        const rows = vert ? pick([2, 3, 4]) : pick([1, 2]);
        const gap = vert ? between(84, Math.min(110, 380 / rows)) : between(84, Math.min(110, 190 / rows));
        const wave = r() < 0.4 ? [pick([1, 2, 3]), between(6, Math.max(6, (gap - SEP) / 2 - 2))] : null;
        paths = sides.map((side, k) => ({ kind: 'snake', side, rows, gap, flip: k ? r() < 0.5 : r() < 0.5, wave }));
      }
    } else if (r() < 0.55) {
      const turns = between(1.3, 2.4);
      const maxW = Math.min(0.3, (Math.min(280 - END_R, 450 - END_R) / turns - SEP) / 600);
      paths = [{
        kind: 'spiral', turns, dir: pick([1, -1]), a0: pick([0, 45, 90, 135, 180, 225, 270, 315]),
        ax: between(250, 280), ay: between(360, 455), sq: pick([2, 2, 2.5, 3, 3.5]),
        wave: r() < 0.35 && maxW > 0.03 ? [pick([3, 4, 5, 6]), between(0.03, maxW)] : undefined,
      }];
    } else {
      const side = pick(['top', 'bottom', 'top', 'bottom', 'left', 'right']);
      const vert = side === 'top' || side === 'bottom';
      const rows = vert ? pick([3, 4]) : 2;
      const gap = vert ? between(84, Math.min(105, 370 / rows)) : between(84, 95);
      paths = [{ kind: 'snake', side, rows, gap, flip: r() < 0.5, wave: r() < 0.4 ? [pick([1, 2, 3]), between(6, Math.max(6, (gap - SEP) / 2 - 2))] : null }];
    }
    const double = paths.length === 2 || paths[0].arms === 2;
    // По спирали шарики можно пускать быстрее (их легче достать), по двум дорожкам — медленнее.
    const kv = double ? 0.7 : paths[0].kind === 'spiral' ? 1.2 : 1;
    const def = {
      name: '', world: pick(WORLDS), paths, seed,
      colors: [pick([3, 4]), pick([4, 5]), pick([5, 6])][lvl],
      count: Math.round([between(35, 60), between(60, 90), between(85, 115)][lvl] * (double ? 0.55 : 1)),
      speed: Math.round([between(20, 30), between(26, 38), between(28, 42)][lvl] * kv),
      run: [0.42, 0.35, 0.31][lvl],
      bonus: Object.keys(BONUS), every: 11,
    };
    return def;
  }

  // Случайный уровень, который бот-«ребёнок» проходит, но не слишком легко: если он справляется, даже стреляя
  // в полтора раза реже, цепочка ускоряется. work(ms) → null (ещё думает) или { level, def, tries }.
  function makeRandom(seed, level = 'easy') {
    let tries = 0;
    return {
      get tries() { return tries; },
      work(ms = Infinity) {
        const end = ms === Infinity ? Infinity : Date.now() + ms;
        for (;;) {
          const def = randomDef(seed + 1000003 * tries++, level);
          const L = build(def);
          if (!problems(L).length) {
            const lazy = { ...CHECK[level], every: CHECK[level].every * 1.6, seed: 2 };
            for (let k = 0; k < 6 && def.speed < 55 && play(L, lazy).win; k++) L.speed = def.speed = Math.round(def.speed * 1.15);
            if (play(L, { ...CHECK[level], seed: 1 }).win) return { level: L, def, tries };
          }
          if (Date.now() > end) return null;
        }
      },
    };
  }

  const api = {
    W, H, D, R, FPS, DT, SHOT_V, MOUTH, FROG_R, BOMB_R, BOMB, RAINBOW, BONUS, COLOR_NAMES, WORLDS, LEVELS, CHECK, END_R,
    rng, resample, at, dir, spiral, snake, build, problems, start, clone, step, shoot, swap, trace, stars, remaining,
    think, play, randomDef, makeRandom, runAround, touching,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Frog = api;
})(this);
