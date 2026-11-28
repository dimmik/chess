// «Башня»: физика, сборка уровней, генератор случайных башен и решатель. Без рисования.
//
// Башня — цилиндр из N колонок, x — место по кругу (0..N, замкнуто), y — высота в рядах.
// Игра идёт тактами (60 в секунду). Монстры, подъёмники, капли и ветер зависят только от номера такта,
// поэтому одни и те же нажатия всегда дают один и тот же результат. На этом стоит проверка уровней:
// решатель нажимает те же кнопки в том же движке, и его прохождение можно повторить такт в такт.
(function (root) {
  'use strict';

  const N = 24;
  const HW = 0.28, HH = 1.15;                // полуширина и рост героя
  const RUN = 0.085, JUMP = 0.25, SPRING = 0.4, GRAV = 0.0125, FALL = 0.32;
  const COYOTE = 6, BUFFER = 7;              // прыжок чуть позже края и нажатие чуть раньше приземления
  const CR_HOLD = 45, CR_GONE = 200;         // хрупкая полка: сколько держит и сколько её нет
  const DOOR_T = 54, INV_T = 150;
  const HEARTS = 5;

  const LEFT = 1, RIGHT = 2, UP = 4, DOOR = 8;                    // кнопки
  const AIR = -1, TILE = -2;                                      // на чём стоит герой (0.. — номер подъёмника)
  const T = { NONE: 0, LEDGE: 1, CRUMBLE: 2, ICE: 3, BELT_R: 4, BELT_L: 5, SPRING: 6 };
  const EV = { JUMP: 1, LAND: 2, STAR: 4, HIT: 8, DOOR: 16, LAMP: 32, WIN: 64, SPRING: 128, STOMP: 256, CRUMBLE: 512 };

  // Погода: grip — сцепление, wind — бывает ветер, grav — сила тяжести. Туман и темнота видны только на экране.
  const WEATHER = {
    clear: { name: 'Ясно', icon: '☀️', grip: 1 },
    wind: { name: 'Ветер', icon: '🍃', grip: 1, wind: 1 },
    rain: { name: 'Дождь', icon: '🌧️', grip: 0.5 },
    snow: { name: 'Снег', icon: '❄️', grip: 0.35 },
    fog: { name: 'Туман', icon: '🌫️', grip: 1 },
    storm: { name: 'Гроза', icon: '⛈️', grip: 0.6, wind: 1 },
    stars: { name: 'Лёгкость', icon: '🌌', grip: 1, grav: 0.8 },
  };

  const mod = (a, n) => ((a % n) + n) % n;
  // Кратчайшая разность по кругу: от −N/2 до N/2.
  const wrap = (d) => { d = mod(d, N); return d > N / 2 ? d - N : d; };
  // Туда и обратно: 0 → 1 → 0 за период.
  const tri = (t, per) => { const q = mod(t, per) / per; return q < 0.5 ? q * 2 : 2 - q * 2; };

  // ---------- То, что движется само (чистые функции такта) ----------

  // Подъёмник: ждёт, едет, ждёт, едет обратно. out = [x левого края, y верха].
  function moverPos(m, t, out) {
    const q = mod(t + m.ph, 2 * (m.wait + m.go));
    const k = q < m.wait ? 0 : q < m.wait + m.go ? (q - m.wait) / m.go
      : q < 2 * m.wait + m.go ? 1 : 1 - (q - 2 * m.wait - m.go) / m.go;
    out[0] = m.xa + (m.xb - m.xa) * k;
    out[1] = m.ya + (m.yb - m.ya) * k;
    return out;
  }

  // Монстр: out = [x середины, y низа, опасен ли (0/1)].
  function monsterPos(m, t, out) {
    out[2] = 1;
    if (m.type === 'moth') {
      out[0] = mod(m.x + m.sp * t, N);
      out[1] = m.y + (tri(t + m.ph, 160) - 0.5) * 1.1;
    } else if (m.type === 'drop') {
      // Сначала дрожит (предупреждает), потом падает.
      const q = mod(t + m.ph, m.per) - 50;
      out[0] = m.x;
      out[1] = q < 0 ? m.top : m.top - 0.003 * q * q;
      if (q < 0 || out[1] < m.y) { out[2] = 0; if (q >= 0) out[1] = m.y; }
    } else {
      out[0] = m.a + (m.b - m.a) * tri(t + m.ph, m.per);
      out[1] = m.y;
    }
    return out;
  }
  const SIZE = { slime: [0.3, 0.5], burr: [0.3, 0.6], moth: [0.26, 0.45], drop: [0.12, 0.35] };
  const STOMP = { slime: true, moth: true };

  // Ветер: 4 с тихо, секунда нарастает, 4 с дует, секунда стихает; потом — в другую сторону. −1..1.
  function windAt(L, t) {
    if (!WEATHER[L.weather].wind) return 0;
    const q = mod(t, 600), dir = mod(t, 1200) < 600 ? 1 : -1;
    return dir * (q < 240 ? 0 : q < 300 ? (q - 240) / 60 : q < 540 ? 1 : (600 - q) / 60);
  }

  // ---------- Сборка башни из участков ----------
  //
  // Маршрут — строка: каждый участок продолжает предыдущий по ходу (d = ±1), число — размер.
  //   fN ровно         uN ступеньки +1     UN высокие ступени +2   gN провал и полка    GN провал и полка выше на 1
  //   jN столбики      cN хрупкие полки    CN хрупкие столбики     iN лёд               vN/aN лента по ходу/навстречу
  //   s  пружина       lN подъёмник        oN паром через провал   d дверь насквозь     t поворот обратно
  //   wN клякса        bN колючка          mN мотылёк              pN капли             xN шипы   h камень
  //   k  фонарик (отсюда продолжаем после удара)
  class Builder {
    constructor(weather = 'clear') {
      this.reach = WEATHER[weather].grav ? 3 : 2; // на сколько рядов вверх можно допрыгнуть
      this.cells = [];      // { c, r, type, idx, zone }: zone растёт после каждой двери
      this.ghosts = [];     // где проезжают подъёмники и паромы — тоже места, откуда можно прыгнуть
      this.zone = 0;
      this.at = new Map();  // клетка → запись из cells
      this.blocks = []; this.spikes = []; this.movers = []; this.doors = [];
      this.monsters = []; this.lamps = []; this.stars = []; this.ops = [];
      this.c = 1; this.r = 0; this.d = 1; this.idx = 0; this.bonus = 0;
      this.error = '';
    }

    // Добавить участок. false — не помещается (причина — в error), башня не изменилась.
    add(token) {
      const op = token[0], num = token.length > 1 ? Number(token.slice(1)) : 0;
      const d = this.d, start = this.c, r0 = this.r;
      const p = { cells: [], ghosts: [], blocks: [], spikes: [], movers: [], doors: [], monsters: [], lamps: [], star: null };
      let c = start, r = r0, dir = d, zone = this.zone;
      const put = (type = T.LEDGE) => { c += dir; p.cells.push({ c: mod(c, N), r, type, zone }); };
      const flat = (n, type) => { for (let k = 0; k < n; k++) put(type); };
      const mid = (a, b) => (a + b) / 2 + 0.5;                       // середина между клетками a и b
      const star = (x, y) => { p.star = { x: mod(x, N), y }; };
      const ph = (start * 37 + r0 * 53) % 240;                       // у соседей разные такты, но всегда одни и те же

      if (op === 'f') flat(num || 3);
      else if (op === 'u') { for (let k = 0; k < (num || 3); k++) { r += 1; flat(2); } }
      else if (op === 'U') { for (let k = 0; k < (num || 2); k++) { r += 2; flat(2); } star(c + 0.5, r + 1.2); }
      else if (op === 'g' || op === 'G') {
        const gap = num || 2;
        c += dir * gap;
        if (op === 'G') r += 1;
        star(mid(start + dir, c), r + (op === 'G' ? 1.3 : 1.8));
        flat(3);
      } else if (op === 'j' || op === 'C') {
        for (let k = 0; k < (num || 3); k++) { c += dir; r += 1; put(op === 'C' ? T.CRUMBLE : T.LEDGE); }
        star(c + 0.5, r + 1.3);
        c += dir; flat(2);
      } else if (op === 'c') { flat(num || 4, T.CRUMBLE); star(mid(start + dir, c), r + 1.3); flat(2); }
      else if (op === 'i') { flat(num || 5, T.ICE); star(mid(start + dir, c), r + 1.3); }
      else if (op === 'v' || op === 'a') {
        flat(num || 4, (op === 'v') === (dir > 0) ? T.BELT_R : T.BELT_L);
        star(mid(start + dir, c), r + 1.3);
        flat(1);
      } else if (op === 's') {
        put(); put(T.SPRING);
        star(c + 0.5, r + 4.2);
        r += 5; flat(3);
      } else if (op === 'l' || op === 'o') {
        const up = op === 'l', n = num || (up ? 5 : 5);
        // Паром или подъёмник шириной в две клетки.
        const near = dir > 0 ? c + 1 : c - 2;
        const far = up ? near : near + dir * (n - 2);
        p.movers.push({ xa: near, xb: far, ya: r, yb: up ? r + n : r, w: 2, wait: 80, go: up ? n * 20 : (n - 2) * 26, ph, idx: 0 });
        for (let k = up ? 0 : 1; k <= n; k++) {
          for (const q of up ? [1, 2] : [k]) p.ghosts.push({ c: mod(start + dir * q, N), r: up ? r0 + k : r0, type: T.NONE, zone, idx: this.idx });
        }
        if (up) { c += dir * 2; r += n; star(near + 1, r0 + n / 2 + 1.2); } else { star(near + 1 + dir * (n - 2) / 2, r + 1.4); c += dir * n; }
        flat(3);
      } else if (op === 'd') {
        flat(3);
        p.doors.push({ x: mod(c - dir + 0.5, N), y: r });
        c += N / 2 - 3 * dir;
        zone++;
        flat(3);
        p.doors.push({ x: mod(c - dir + 0.5, N), y: r });
      } else if (op === 't') {
        // Площадка на 2 выше впереди, с неё — ещё на 2 выше и назад, над пройденным.
        r += 2; flat(2);
        dir = -dir; c = start + d;
        r += 2; flat(3);
      } else if (op === 'w' || op === 'b') {
        const n = num || (op === 'w' ? 5 : 6);
        flat(n);
        // Первая клетка участка всегда безопасна.
        const a = Math.min(start + 2 * dir, c) + 0.45, b = Math.max(start + 2 * dir, c) + 0.55;
        const per = Math.round(2 * (b - a) / (op === 'w' ? 0.022 : 0.018));
        p.monsters.push({ type: op === 'w' ? 'slime' : 'burr', a, b, y: r, per, ph });
        star((a + b) / 2, r + 1.7);
      } else if (op === 'm') {
        flat(num || 4);
        p.monsters.push({ type: 'moth', x: mod(c + 8, N), y: r + 1.1, sp: (r0 % 2 ? 1 : -1) * 0.035, ph });
        star(mid(start + dir, c), r + 1.4);
      } else if (op === 'p') {
        const n = num || 5;
        flat(n);
        for (let k = 2; k < n; k += 3) {
          p.monsters.push({ type: 'drop', x: mod(start + dir * k + 0.5, N), y: r, top: r + 4.6, per: 170, ph: (ph + k * 29) % 170 });
        }
        star(start + dir * 3 + 0.5, r + 1.3);
      } else if (op === 'x') {
        const n = num || 1;
        flat(2);
        for (let k = 0; k < n; k++) { put(); p.spikes.push({ c: mod(c, N), r }); }
        star(mid(start + dir * 3, c), r + 1.7);
        flat(2);
      } else if (op === 'h') {
        flat(5);
        p.blocks.push({ c: mod(start + dir * 3, N), r });
        star(start + dir * 3 + 0.5, r + 2.2);
      } else if (op === 'k') {
        flat(3);
        p.lamps.push({ x: mod(c - dir + 0.5, N), y: r });
      } else { this.error = `неизвестный участок «${token}»`; return false; }

      // Проверка места: новая полка не задевает старые и не даёт срезать путь (допрыгнуть с далёкой части маршрута).
      const base = this.idx;
      p.cells.forEach((n, k) => { n.idx = base + 1 + k; });
      for (const n of [...p.cells, ...p.ghosts]) {
        if (n.idx > 10 && n.r <= this.reach) { // иначе всё начало можно обойти по земле
          this.error = `«${token}» (участок ${this.ops.length + 1}): слишком низко, ряд ${n.r}`;
          return false;
        }
        for (const o of [...this.cells, ...this.ghosts]) {
          // Соседи по маршруту (без двери между ними) могут быть рядом, но не в одной клетке.
          if (n.zone === o.zone && n.idx - o.idx <= 9 && !(o.c === n.c && o.r === n.r && n.type && o.type)) continue;
          const dc = Math.abs(wrap(n.c - o.c)), dr = n.r - o.r;
          // Чем ниже соседняя полка, тем дальше до неё можно долететь с разбега.
          if ((Math.abs(dr) <= this.reach && dc <= this.reach + (Math.abs(dr) <= 1 ? 2 : 1)) || (o.type === T.SPRING && dc <= 5 && dr >= 0 && dr <= this.reach + 5)) {
            this.error = `«${token}» (участок ${this.ops.length + 1}): тесно у колонки ${n.c}, ряд ${n.r}`;
            return false;
          }
        }
      }
      for (const n of p.cells) { this.cells.push(n); this.at.set(n.r * N + n.c, n); }
      this.ghosts.push(...p.ghosts);
      this.zone = zone;
      for (const m of p.movers) m.idx = base;
      const last = base + p.cells.length;
      p.lamps.forEach((q) => { q.idx = last; });
      for (const k of ['blocks', 'spikes', 'movers', 'monsters', 'lamps']) this[k].push(...p[k]);
      if (p.doors.length) {
        const i = this.doors.length;
        this.doors.push({ ...p.doors[0], to: i + 1, idx: base + 3 }, { ...p.doors[1], to: i, idx: base + 6 });
      }
      // Звёздочка — на каждом втором участке, где она возможна.
      if (p.star && this.bonus++ % 2 === 0) this.stars.push({ ...p.star, idx: last });
      this.ops.push({ token, from: base + 1, to: last });
      this.c = c; this.r = r; this.d = dir; this.idx = last;
      return true;
    }
  }

  function build(def) {
    const b = new Builder(def.weather);
    for (const token of def.route.trim().split(/\s+/)) {
      if (!b.add(token)) throw new Error(`${def.name || 'башня'}: ${b.error}`);
    }
    if (!b.add('f4')) throw new Error(`${def.name || 'башня'}: финиш — ${b.error}`);
    return finishBuild(b, def);
  }

  function finishBuild(b, def) {
    const H = b.r + 12;
    const L = {
      name: def.name || '', theme: def.theme || 'garden', weather: def.weather || 'clear', route: def.route,
      H, top: b.r, len: b.idx,
      tile: new Uint8Array(H * N), block: new Uint8Array(H * N), spike: new Uint8Array(H * N),
      path: new Int16Array(H * N), cr: new Int16Array(H * N).fill(-1), crumbles: [],
      blocks: b.blocks, spikes: b.spikes, movers: b.movers, doors: b.doors, monsters: b.monsters, lamps: b.lamps, stars: b.stars, ops: b.ops,
      start: { x: 0.5, y: 0 }, finish: { x: mod(b.c - b.d + 0.5, N), y: b.r },
    };
    for (let c = 0; c < N; c++) L.tile[c] = T.LEDGE; // земля вокруг башни
    for (const q of b.cells) {
      const i = q.r * N + q.c;
      if (q.r > 0) L.tile[i] = q.type;
      L.path[i] = q.idx;
      if (q.type === T.CRUMBLE && q.r > 0) { L.cr[i] = L.crumbles.length; L.crumbles.push(i); }
    }
    for (const q of b.blocks) L.block[q.r * N + q.c] = 1;
    for (const q of b.spikes) L.spike[q.r * N + q.c] = 1;
    // Капля срывается с ближайшей полки над участком, а не пролетает сквозь неё.
    for (const m of L.monsters) {
      if (m.type !== 'drop') continue;
      const c = Math.floor(m.x);
      for (let r = m.y + 2; r < m.top + 1; r++) if (L.tile[r * N + c]) { m.top = r - 0.7; break; }
    }
    return L;
  }

  // ---------- Игра ----------

  // opt: calm — сердечки не кончаются; strict — первый же удар заканчивает попытку (для решателя);
  // k — во сколько раз слабее прыжок и бег, pad — насколько толще монстры (проверка с запасом).
  function start(L, opt = {}) {
    return {
      t: 0, x: L.start.x, y: L.start.y, vx: 0, vy: 0, face: 1, on: TILE, prev: 0, coy: 0, buf: 0, jumped: 0,
      mode: 'play', dt: 0, door: -1, inv: 0, lamp: -1, hearts: HEARTS, hits: 0, stars: 0, ev: 0,
      cr: new Int16Array(L.crumbles.length), dead: new Uint8Array(L.monsters.length),
      calm: !!opt.calm, strict: !!opt.strict, k: opt.k || 1, pad: opt.pad || 0,
    };
  }

  function clone(s) {
    const n = Object.assign({}, s);
    n.cr = s.cr.slice();
    n.dead = s.dead.slice();
    return n;
  }

  // Держит ли поверхность на высоте row в колонке col (полка, земля или верх камня).
  function solid(L, s, row, col) {
    if (row < 0 || row >= L.H) return false;
    const i = row * N + col;
    if (row > 0 && L.block[i - N]) return true;
    if (!L.tile[i]) return false;
    const k = L.cr[i];
    return k < 0 || s.cr[k] < CR_HOLD;
  }
  function supported(L, s, row, x) {
    const a = Math.floor(x - HW + 0.02), b = Math.floor(x + HW - 0.02);
    return solid(L, s, row, mod(a, N)) || (b !== a && solid(L, s, row, mod(b, N)));
  }
  function inBlock(L, x, y) {
    const r0 = Math.max(0, Math.floor(y + 0.02)), r1 = Math.min(L.H - 1, Math.floor(y + HH - 0.02));
    const a = Math.floor(x - HW), b = Math.floor(x + HW);
    for (let r = r0; r <= r1; r++) if (L.block[r * N + mod(a, N)] || L.block[r * N + mod(b, N)]) return true;
    return false;
  }
  const overMover = (m, mx, x, pad) => Math.abs(wrap(x - (mx + m.w / 2))) < m.w / 2 + pad;

  const doorNear = (L, s) => (s.mode !== 'play' || s.on !== TILE ? -1
    : L.doors.findIndex((d) => d.y === s.y && Math.abs(wrap(s.x - d.x)) < 0.6));

  const A = [0, 0], B = [0, 0], M = [0, 0, 0];

  function hurt(L, s) {
    s.ev |= EV.HIT;
    s.hits++;
    if (s.strict) { s.mode = 'over'; return; }
    if (!s.calm && --s.hearts <= 0) { s.mode = 'over'; return; }
    const p = s.lamp >= 0 ? L.lamps[s.lamp] : L.start;
    s.x = p.x; s.y = p.y; s.vx = s.vy = 0; s.on = TILE; s.inv = INV_T; s.buf = s.coy = s.jumped = 0;
  }

  // Один такт. input — сумма кнопок LEFT, RIGHT, UP (прыжок), DOOR.
  function step(L, s, input) {
    const t0 = s.t, t1 = ++s.t;
    s.ev = 0;
    for (let i = 0; i < s.cr.length; i++) if (s.cr[i] && ++s.cr[i] > CR_HOLD + CR_GONE) s.cr[i] = 0;

    if (s.mode === 'door') {
      const from = L.doors[s.door], to = L.doors[from.to];
      s.dt++;
      s.x = mod(from.x + (N / 2) * Math.min(1, Math.max(0, (s.dt - 12) / (DOOR_T - 24))), N);
      if (s.dt >= DOOR_T) { s.mode = 'play'; s.x = to.x; s.inv = Math.max(s.inv, 40); }
      s.prev = input;
      return s;
    }
    if (s.mode !== 'play') return s;

    const W = WEATHER[L.weather];
    const dir = (input & RIGHT ? 1 : 0) - (input & LEFT ? 1 : 0);
    const pressed = input & ~s.prev;
    s.prev = input;
    if (dir) s.face = dir;
    if (s.inv > 0) s.inv--;
    s.buf = pressed & UP ? BUFFER : Math.max(0, s.buf - 1);
    s.coy = s.on !== AIR ? COYOTE : Math.max(0, s.coy - 1);

    if (pressed & DOOR) {
      const i = doorNear(L, s);
      if (i >= 0) { s.mode = 'door'; s.door = i; s.dt = 0; s.vx = s.vy = 0; s.buf = 0; s.ev |= EV.DOOR; return s; }
    }

    // Бег, лёд, лента, подъёмник и ветер.
    let carry = 0, grip = W.grip;
    if (s.on === TILE) {
      const under = L.tile[s.y * N + mod(Math.floor(s.x), N)];
      if (under === T.ICE) grip *= 0.22;
      else if (under === T.BELT_R) carry = 0.034;
      else if (under === T.BELT_L) carry = -0.034;
    } else if (s.on >= 0) {
      moverPos(L.movers[s.on], t0, A); moverPos(L.movers[s.on], t1, B);
      carry = B[0] - A[0];
      grip = 1;
    }
    const want = dir * RUN * s.k;
    const acc = s.on !== AIR ? (dir ? 0.012 : 0.014) * grip : dir ? 0.008 : 0.003;
    s.vx += Math.max(-acc, Math.min(acc, want - s.vx));
    carry += windAt(L, t1) * (s.on === AIR ? 0.02 : 0.01);

    if (s.buf > 0 && s.coy > 0) {
      s.vy = JUMP * s.k; s.on = AIR; s.buf = s.coy = 0; s.jumped = 1; s.ev |= EV.JUMP;
    }
    if (s.jumped && !(input & UP) && s.vy > 0.11) s.vy = 0.11;   // отпустили раньше — прыжок ниже

    const dx = s.vx + carry;
    if (inBlock(L, s.x + dx, s.y)) {
      const e = dx > 0 ? Math.floor(s.x + dx + HW) - HW - 0.001 : Math.floor(s.x + dx - HW) + 1 + HW + 0.001;
      if (Math.abs(e - s.x) <= Math.abs(dx) + 0.01 && !inBlock(L, e, s.y)) s.x = e;
      s.vx = 0;
    } else s.x += dx;
    s.x = mod(s.x, N);

    if (s.on === AIR) {
      s.vy = Math.max(-FALL, s.vy - GRAV * (W.grav || 1));
      let y = s.y + s.vy;
      if (s.vy > 0 && inBlock(L, s.x, y)) { s.vy = 0; y = s.y; }
      if (s.vy <= 0) {
        let land = -1, on = AIR;
        const row = Math.floor(s.y + 1e-9);
        if (row >= y && supported(L, s, row, s.x)) { land = row; on = TILE; }
        for (let i = 0; i < L.movers.length; i++) {
          const m = L.movers[i];
          const before = moverPos(m, t0, A)[1], now = moverPos(m, t1, B)[1];
          if (s.y >= before - 1e-6 && y <= now && now > land && overMover(m, B[0], s.x, HW)) { land = now; on = i; }
        }
        if (on !== AIR) { y = land; s.on = on; s.vy = 0; s.jumped = 0; s.ev |= EV.LAND; }
      }
      s.y = y;
    } else {
      // Стоим: едем вместе с подъёмником, переходим между ним и полкой или сходим с края.
      let on = AIR;
      if (s.on >= 0) {
        const m = L.movers[s.on];
        moverPos(m, t1, B);
        s.y = B[1];
        if (overMover(m, B[0], s.x, 0)) on = s.on;
      }
      if (on === AIR) {
        const row = Math.round(s.y);
        if (Math.abs(row - s.y) < 0.07 && supported(L, s, row, s.x)) { on = TILE; s.y = row; }
      }
      for (let i = 0; on === AIR && i < L.movers.length; i++) {
        moverPos(L.movers[i], t1, B);
        if (Math.abs(B[1] - s.y) < 0.07 && overMover(L.movers[i], B[0], s.x, HW)) { on = i; s.y = B[1]; }
      }
      s.on = on;
      if (on === AIR) { s.vy = 0; s.jumped = 0; }
    }

    if (s.on === TILE) {
      const mid = Math.floor(s.x);
      if (L.tile[s.y * N + mod(mid, N)] === T.SPRING) {
        s.vy = SPRING * s.k; s.on = AIR; s.coy = 0; s.jumped = 0; s.ev |= EV.SPRING;
      } else {
        for (let c = Math.floor(s.x - HW + 0.02); c <= Math.floor(s.x + HW - 0.02); c++) {
          const k = L.cr[s.y * N + mod(c, N)];
          if (k >= 0 && !s.cr[k]) { s.cr[k] = 1; s.ev |= EV.CRUMBLE; }
        }
      }
    }

    // Звёздочки, фонарики, финиш.
    for (let i = 0; i < L.stars.length; i++) {
      const q = L.stars[i];
      if (!(s.stars & (1 << i)) && Math.abs(s.y + HH / 2 - q.y) < 0.85 && Math.abs(wrap(s.x - q.x)) < 0.6) {
        s.stars |= 1 << i; s.ev |= EV.STAR;
      }
    }
    if (s.on === TILE) {
      for (let i = s.lamp + 1; i < L.lamps.length; i++) {
        if (L.lamps[i].y === s.y && Math.abs(wrap(s.x - L.lamps[i].x)) < 0.6) { s.lamp = i; s.ev |= EV.LAMP; }
      }
      if (s.y === L.finish.y && Math.abs(wrap(s.x - L.finish.x)) < 0.6) { s.mode = 'win'; s.ev |= EV.WIN; return s; }
    }

    // Шипы и монстры.
    const row = Math.floor(s.y + 1e-6);
    if (!s.inv && s.y - row < 0.4) {
      for (let c = Math.floor(s.x - HW - s.pad); c <= Math.floor(s.x + HW + s.pad); c++) {
        if (L.spike[row * N + mod(c, N)] && s.x + HW + s.pad > c + 0.15 && s.x - HW - s.pad < c + 0.85) { hurt(L, s); return s; }
      }
    }
    for (let i = 0; i < L.monsters.length; i++) {
      if (s.dead[i]) continue;
      const m = L.monsters[i];
      if ((m.type === 'drop' ? m.top : m.y) < s.y - 3 || m.y > s.y + 3) continue;
      monsterPos(m, t1, M);
      const [w, h] = SIZE[m.type];
      if (!M[2] || Math.abs(wrap(s.x - M[0])) > w + HW - 0.06 + s.pad) continue;
      if (s.y > M[1] + h + s.pad || s.y + HH < M[1] - s.pad) continue;
      if (STOMP[m.type] && s.on === AIR && s.vy < 0 && s.y > M[1] + h * 0.4) {
        s.dead[i] = 1; s.vy = 0.17; s.jumped = 0; s.ev |= EV.STOMP;
      } else if (!s.inv) { hurt(L, s); return s; }
    }
    return s;
  }

  // ---------- Решатель ----------
  //
  // Поиск «сначала самое перспективное»: из каждого места, где герой стоит, пробуем короткие действия —
  // пройти, подождать, прыгнуть с разным управлением в воздухе, войти в дверь — и играем их в движке до приземления.
  // Решения принимаются не чаще, чем раз в 0,1 с: прохождение не требует нечеловеческой точности.
  // Удар — тупик (strict). Чем дальше по маршруту стоит герой, тем раньше рассматриваем позицию.
  const ACTIONS = (() => {
    const list = [];
    for (const d of [RIGHT, LEFT]) {
      list.push({ steps: [[d, 6]] }, { steps: [[d, 18]] });
      for (const hold of [8, 16, 26, 90]) list.push({ jump: true, steps: [[d, 2], [d | UP, Math.min(hold, 30)], ...(hold <= 30 ? [[UP, 30 - hold]] : [[d, hold - 30]])] });
      list.push({ jump: true, steps: [[d, 2], [d | UP, 6], [d, 84]] });      // короткий прыжок
      list.push({ jump: true, steps: [[0, 2], [UP, 14], [d | UP, 16], [d, 60]] }); // сначала вверх, потом вбок
    }
    list.push({ steps: [[0, 10]] }, { steps: [[0, 40]] });
    list.push({ jump: true, steps: [[0, 2], [UP, 30]] });
    list.push({ door: true, steps: [[0, 1], [DOOR, 1], [0, DOOR_T + 1]] });
    return list;
  })();

  class Heap {
    constructor() { this.a = []; }
    push(v) {
      const a = this.a;
      let i = a.push(v) - 1;
      while (i > 0) { const p = (i - 1) >> 1; if (a[p].pr <= v.pr) break; a[i] = a[p]; i = p; }
      a[i] = v;
    }
    pop() {
      const a = this.a, top = a[0], v = a.pop();
      if (a.length) {
        let i = 0;
        for (;;) {
          let k = 2 * i + 1;
          if (k >= a.length) break;
          if (k + 1 < a.length && a[k + 1].pr < a[k].pr) k++;
          if (a[k].pr >= v.pr) break;
          a[i] = a[k]; i = k;
        }
        a[i] = v;
      }
      return top;
    }
  }

  // На каком месте маршрута стоит герой.
  function progress(L, s) {
    if (s.on >= 0) return L.movers[s.on].idx + (L.movers[s.on].yb > L.movers[s.on].ya ? (s.y - L.movers[s.on].ya) * 0.1 : 0);
    if (s.on !== TILE || s.y === 0) return 0;
    const a = L.path[s.y * N + mod(Math.floor(s.x - HW + 0.02), N)];
    return Math.max(a, L.path[s.y * N + mod(Math.floor(s.x + HW - 0.02), N)]);
  }

  // opt: from — с какого состояния искать (по умолчанию со старта), star — искать не финиш, а звёздочку с этим номером,
  // k и pad — запас (см. start), limit — сколько позиций рассмотреть.
  // work(ms) работает не дольше ms и возвращает null (ещё думаю) или { ok, inputs: [[кнопки, тактов], …], ticks, nodes }.
  function solver(L, opt = {}) {
    const first = opt.from ? clone(opt.from) : start(L);
    Object.assign(first, { strict: true, k: opt.k || 1, pad: opt.pad || 0 });
    const goal = opt.star === undefined ? -1 : opt.star;
    const target = goal < 0 ? L.len : L.stars[goal].idx;
    const limit = opt.limit || 40000;
    const heap = new Heap(), seen = new Set();
    let nodes = 0;

    const key = (s) => (((Math.floor(s.x * 3) * 400 + Math.round(s.y * 2)) * 16 + (s.on + 2)) * 3 +
      (s.vx > 0.04 ? 2 : s.vx < -0.04 ? 0 : 1)) * 32 + Math.floor(s.t / 20) % 30;
    const add = (s, parent, run) => {
      const id = key(s);
      if (seen.has(id)) return;
      seen.add(id);
      const at = progress(L, s);
      heap.push({ s, parent, run, pr: Math.abs(target - at) * 10 + (s.t - first.t) * 0.02 });
    };
    const done = (parent, run) => {
      const parts = [run];
      for (let n = parent; n && n.run; n = n.parent) parts.push(n.run);
      const inputs = [];
      let ticks = 0;
      for (const part of parts.reverse()) {
        for (const [b, n] of part) {
          ticks += n;
          if (inputs.length && inputs[inputs.length - 1][0] === b) inputs[inputs.length - 1][1] += n;
          else inputs.push([b, n]);
        }
      }
      return { ok: true, inputs, ticks, nodes };
    };

    // Сыграть действие до приземления. Возвращает 'goal', true (стоит) или false (тупик).
    function play(s, action, run) {
      const tick = (b) => {
        step(L, s, b);
        if (run.length && run[run.length - 1][0] === b) run[run.length - 1][1]++;
        else run.push([b, 1]);
        return s.mode === 'win' ? goal < 0 : goal >= 0 && (s.stars >> goal & 1) === 1;
      };
      let flew = false;
      for (const [b, n] of action.steps) {
        for (let k = 0; k < n; k++) {
          if (tick(b)) return 'goal';
          if (s.mode === 'over' || s.mode === 'win') return false;
          if (s.on === AIR) flew = true;
          else if (action.jump && flew) return true;
        }
      }
      for (let k = 0; k < 200; k++) {
        if (s.mode === 'play' && s.on !== AIR) return true;
        if (tick(0)) return 'goal';
        if (s.mode === 'over' || s.mode === 'win') return false;
      }
      return false;
    }

    // Начать можно и в прыжке: сначала приземляемся — прямо или отклонившись в сторону
    // (на пружине без нажатий можно прыгать вечно).
    let early = null;
    for (const steps of first.mode === 'play' && first.on === AIR ? [[], [[LEFT, 45]], [[RIGHT, 45]]] : [[]]) {
      const s = clone(first), run = [];
      const res = play(s, { steps }, run);
      if (res === 'goal') { early = run; break; }
      if (res) add(s, null, run);
    }

    return {
      work(ms = Infinity) {
        const end = ms === Infinity ? Infinity : Date.now() + ms;
        if (early) return done(null, early);
        while (heap.a.length && nodes < limit) {
          const n = heap.pop();
          nodes++;
          for (const action of ACTIONS) {
            if (action.door && doorNear(L, n.s) < 0) continue;
            const s = clone(n.s), run = [];
            const res = play(s, action, run);
            if (res === 'goal') return done(n, run);
            if (res) add(s, n, run);
          }
          if (Date.now() > end) return null;
        }
        return { ok: false, nodes };
      },
    };
  }
  const solve = (L, opt) => solver(L, opt).work();

  // Повторить нажатия и вернуть, чем всё кончилось (tick — вызов после каждого такта).
  function replay(L, inputs, s = start(L), tick = null) {
    for (const [b, n] of inputs) for (let k = 0; k < n; k++) { step(L, s, b); if (tick) tick(s); }
    return s;
  }

  // ---------- Случайные башни ----------

  // Запас, с которым проверяются все башни: прыжок и бег на 4% слабее, монстры толще.
  const MARGIN = { k: 0.96, pad: 0.08 };

  function rng(seed) {
    let a = (seed >>> 0) || 1;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const THEMES = ['garden', 'autumn', 'winter', 'swamp', 'storm', 'stars'];
  const THEME_WEATHER = {
    garden: ['clear', 'wind'], autumn: ['rain', 'wind'], winter: ['snow', 'clear'],
    swamp: ['fog', 'rain'], storm: ['storm', 'wind'], stars: ['stars', 'clear'],
  };
  const MIX = {
    easy: { rows: 22, lamp: 4, ops: 'f3 u2 u3 u3 u4 U1 U2 g1 g2 G1 j2 c3 s l4 l5 d d t t w5 h x1 v4 i4' },
    mid: { rows: 34, lamp: 6, ops: 'u2 u3 U2 U3 g2 G1 G2 j2 j3 c4 C2 s s l5 l6 o5 d d t t w5 b6 m4 p5 h x1 x2 v4 a4 i5' },
    hard: { rows: 46, lamp: 7, ops: 'u2 U2 U3 g2 g3 G2 j3 j4 c5 C3 s s l6 l7 o6 o7 d d d t t w6 b6 b7 m4 m5 p6 x1 x2 v5 a5 i6' },
  };

  // Чертёж случайной башни: одинаковый для одинаковых seed и level.
  // Проходимость он не гарантирует — её проверяет makeRandom.
  function randomDef(seed, level = 'easy') {
    const mix = MIX[level], rnd = rng(seed * 7 + level.length);
    const pick = (a) => a[Math.floor(rnd() * a.length)];
    const ops = mix.ops.split(' ');
    const theme = pick(THEMES), weather = pick(THEME_WEATHER[theme]);
    const b = new Builder(weather), route = [];
    const add = (token) => b.add(token) && route.push(token);
    add(pick(['f2', 'f3'])); add('u2');
    let since = 0, door = 0, stuck = 0, last = '';
    while (b.r < mix.rows && stuck < 60) {
      if (since >= mix.lamp && add('k')) { since = 0; continue; }
      // Дверь — примерно через каждые пять участков; если на той стороне тесно, сначала поднимемся.
      if (door >= 5) {
        if (add('d')) { door = 0; since++; last = 'd'; continue; }
        if (door < 9 && add(pick(['u3', 'U1', 'U2']))) { door++; since++; last = 'u'; continue; }
      }
      const token = pick(ops);
      // Два одинаковых участка подряд скучны, а после поворота и двери нужно место.
      if (token[0] === last || !add(token)) { stuck++; continue; }
      stuck = 0; since++; last = token[0];
      door = last === 'd' ? 0 : door + 1;
    }
    if (b.r < mix.rows || !b.lamps.length || !b.doors.length || !b.stars.length) return null;
    return { name: `Башня №${seed}`, theme, weather, route: route.join(' '), random: true };
  }

  // Случайная башня, которую точно можно пройти. Если чертёж не собрался или решатель не нашёл прохождение
  // с запасом и без единого удара — пробуем следующий вариант того же номера.
  // work(ms) → null или { level, def, solution, tries }.
  function makeRandom(seed, level = 'easy') {
    let tries = 0, L = null, def = null, job = null;
    return {
      get tries() { return tries; },
      work(ms = Infinity) {
        const end = ms === Infinity ? Infinity : Date.now() + ms;
        for (;;) {
          if (!job) {
            def = randomDef(seed + 1000003 * tries++, level);
            if (def) {
              def.name = `Башня №${seed}`;
              try { L = build(def); job = solver(L, { ...MARGIN, limit: 6000 }); } catch (e) { job = null; }
            }
          }
          if (job) {
            const res = job.work(end === Infinity ? Infinity : Math.max(1, end - Date.now()));
            if (res && res.ok) return { level: L, def, solution: res, tries };
            if (res) job = null;
          }
          if (Date.now() > end) return null;
        }
      },
    };
  }

  const api = {
    N, HW, HH, HEARTS, LEFT, RIGHT, UP, DOOR, AIR, TILE, T, EV, WEATHER, THEMES, MARGIN, DOOR_T, CR_HOLD, CR_GONE, SIZE,
    mod, wrap, tri, moverPos, monsterPos, windAt, doorNear, Builder, build, start, clone, step, solid,
    solver, solve, replay, rng, randomDef, makeRandom,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Tower = api;
})(this);
