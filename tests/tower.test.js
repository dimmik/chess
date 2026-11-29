// «Башня»: каждую башню проходит решатель — в том же движке, что и игра, теми же кнопками.
// Запуск: node tests/tower.test.js
const assert = require('assert');
const E = require('../docs/tower/engine.js');
const LEVELS = require('../docs/tower/levels.js');
const { Swipe } = require('../docs/tower/touch.js');

const opAt = (L, s) => {
  if (s.on !== E.TILE || s.y === 0) return -1;
  const p = L.path[s.y * E.N + E.mod(Math.floor(s.x), E.N)];
  return L.ops.findIndex((o) => p >= o.from && p <= o.to);
};

// ---------- 20 башен ----------

assert.strictEqual(LEVELS.length, 20);
assert.strictEqual(new Set(LEVELS.map((d) => d.name)).size, 20);
assert.deepStrictEqual([...new Set(LEVELS.map((d) => d.theme))], E.THEMES);
const rnd = E.rng(2026);
let starCount = 0, wander = 0;
LEVELS.forEach((def, i) => {
  const name = `${i + 1}. ${def.name}`;
  const L = E.build(def);
  assert.ok(E.WEATHER[def.weather] && def.hint, name);
  assert.ok(L.stars.length > 0 && L.stars.length < 31 && L.lamps.length > 0, name);
  if (i >= 2) assert.ok(L.doors.length >= 2, `${name}: есть дверь`);

  // Обычная физика: прохождение найдено, а его повтор — победа без единого удара.
  const res = E.solve(L);
  assert.ok(res.ok, `${name}: не пройти`);
  let last = -1;
  const end = E.replay(L, res.inputs, E.start(L), (s) => {
    const k = opAt(L, s);
    if (k < 0) return;
    if (last >= 0) assert.ok(k - last <= 3, `${name}: срезка с участка ${last + 1} на ${k + 1}`);
    last = k;
  });
  assert.strictEqual(end.mode, 'win', name);
  assert.strictEqual(end.hits, 0, name);

  // С запасом: прыжок и бег слабее, монстры толще.
  const weak = E.solve(L, E.MARGIN);
  assert.ok(weak.ok, `${name}: не пройти с запасом`);
  assert.strictEqual(E.replay(L, weak.inputs, E.start(L, { ...E.MARGIN, strict: true })).mode, 'win', name);

  // До каждой звёздочки можно добраться.
  L.stars.forEach((q, k) => {
    const got = E.solve(L, { star: k });
    assert.ok(got.ok, `${name}: звёздочка ${k + 1} недостижима`);
    assert.ok(E.replay(L, got.inputs).stars >> k & 1, name);
    starCount++;
  });

  // Нет тупиков: часть пути, потом 10 секунд случайных нажатий — и оттуда всё равно можно дойти до верха.
  for (const part of [0.3, 0.6, 0.9]) {
    const s = E.start(L, { calm: true });
    let left = Math.floor(res.ticks * part);
    for (const [b, n] of res.inputs) for (let k = 0; k < n && left > 0; k++, left--) E.step(L, s, b);
    for (let t = 0; t < 600 && s.mode !== 'win';) {
      const b = [E.LEFT, E.RIGHT, E.LEFT | E.UP, E.RIGHT | E.UP, E.UP, E.DOOR, 0][Math.floor(rnd() * 7)];
      for (let k = 5 + Math.floor(rnd() * 35); k > 0 && s.mode !== 'win'; k--, t++) E.step(L, s, b);
    }
    // Сначала герой приземляется. Если упал на монстра, он, как и в игре, вернётся к фонарику
    // (для решателя удар — поражение, поэтому из падения на монстра он искать путь не станет).
    for (let t = 0; t < 600 && s.mode !== 'win' && (s.mode !== 'play' || s.on === E.AIR); t++) E.step(L, s, 0);
    if (s.mode === 'win') continue;
    const before = E.clone(s);
    const out = E.solve(L, { from: s });
    assert.ok(out.ok, `${name}: тупик x=${s.x.toFixed(2)} y=${s.y.toFixed(2)}`);
    assert.deepStrictEqual([s.x, s.y, s.t], [before.x, before.y, before.t], 'решатель не трогает саму игру');
    wander++;
  }
});
console.log(`20 башен пройдены (и с запасом), звёздочек ${starCount}, проверок на тупики ${wander}`);

// ---------- Решатель не врёт ----------

{
  const L = E.build(LEVELS[1]);
  for (let r = 8; r < 13; r++) for (let c = 0; c < E.N; c++) L.tile[r * E.N + c] = 0;
  assert.strictEqual(E.solve(L, { limit: 4000 }).ok, false, 'без середины маршрута башню не пройти');
}
{
  // Маршрут, который замкнулся сам на себя, не собирается.
  let failed = false;
  try { E.build({ name: 'петля', route: 'f3 u4 f8 f8 f8 f8' }); } catch (e) { failed = true; }
  assert.ok(failed);
}

// ---------- Движок ----------

{
  // Прыжок достаёт на два ряда, но не на три; короткое нажатие — ниже.
  const L = E.build(LEVELS[0]);
  const height = (hold) => {
    const s = E.start(L);
    let top = 0;
    for (let t = 0; t < 70; t++) { E.step(L, s, t < hold ? E.UP : 0); top = Math.max(top, s.y); }
    return top;
  };
  assert.ok(height(30) > 2.2 && height(30) < 2.6);
  assert.ok(height(4) < 1.4);

  // Дверь выводит ровно на противоположную сторону на той же высоте.
  const D = E.build(LEVELS[2]);
  const s = E.start(D);
  Object.assign(s, { x: D.doors[0].x, y: D.doors[0].y });
  assert.strictEqual(E.doorNear(D, s), 0);
  E.step(D, s, E.DOOR);
  for (let t = 0; t < E.DOOR_T; t++) E.step(D, s, 0);
  assert.strictEqual(s.mode, 'play');
  assert.strictEqual(Math.abs(E.wrap(s.x - D.doors[0].x)), E.N / 2);
  assert.strictEqual(s.y, D.doors[0].y);
  assert.strictEqual(E.doorNear(D, s), 1);
}
{
  // Удар: минус сердечко и обратно к последнему фонарику; в спокойном режиме сердечки не кончаются.
  const L = E.build(LEVELS[7]);
  const spike = L.spikes[0], lamp = L.lamps[0];
  for (const calm of [false, true]) {
    const s = E.start(L, { calm });
    for (let n = 1; n <= E.HEARTS; n++) {
      Object.assign(s, { x: spike.c + 0.5, y: spike.r, on: E.TILE, inv: 0, lamp: 0 });
      E.step(L, s, 0);
      assert.strictEqual(s.hits, n);
      if (calm || n < E.HEARTS) assert.deepStrictEqual([s.x, s.y, s.mode], [lamp.x, lamp.y, 'play']);
    }
    assert.strictEqual(s.mode, calm ? 'play' : 'over');
    assert.strictEqual(s.hearts, calm ? E.HEARTS : 0);
  }
}

// ---------- Управление пальцем ----------

{
  // Провести палец через точки [x, y, мс от предыдущей]: сколько вышло прыжков и куда бежим в конце.
  const draw = (...points) => {
    const g = new Swipe(200, 500, 0);
    let t = 0, jumps = 0;
    const dirs = [];
    for (const [x, y, ms, n = 10] of points) {
      const x0 = g.x, y0 = g.y;
      for (let k = 1; k <= n; k++) if (g.move(x0 + (x - x0) * k / n, y0 + (y - y0) * k / n, t + ms * k / n)) jumps++;
      t += ms;
      dirs.push(g.dir);
    }
    return { g, jumps, dirs, t };
  };
  assert.deepStrictEqual(draw([240, 500, 100]).dirs, [1]);
  assert.deepStrictEqual(draw([160, 500, 100]).dirs, [-1]);
  assert.deepStrictEqual(draw([205, 503, 100]).dirs, [0]);
  // Увели палец далеко вправо — для разворота хватает 40 px назад.
  assert.deepStrictEqual(draw([380, 500, 300], [340, 500, 80]).dirs, [1, -1]);
  // Вверх — один прыжок, хоть коротко, хоть далеко, хоть одним событием; вниз и вбок — ни одного.
  for (const y of [470, 400, 300]) assert.strictEqual(draw([200, y, 150]).jumps, 1);
  assert.strictEqual(draw([200, 420, 30, 1]).jumps, 1);
  assert.strictEqual(draw([200, 600, 150]).jumps, 0);
  assert.strictEqual(draw([330, 490, 200]).jumps, 0);
  // Прыжок на бегу: бежать не перестаём.
  assert.deepStrictEqual([draw([240, 500, 100], [242, 450, 100]).jumps, ...draw([240, 500, 100], [242, 450, 100]).dirs], [1, 1, 1]);
  // Наискосок — и бег, и прыжок.
  assert.deepStrictEqual([draw([250, 450, 120]).jumps, ...draw([250, 450, 120]).dirs], [1, 1]);
  // Второй прыжок: опустил и снова вверх; или остановился и потянул ещё выше.
  assert.strictEqual(draw([200, 450, 100], [200, 480, 100], [200, 440, 100]).jumps, 2);
  assert.strictEqual(draw([200, 450, 100], [200, 450, 400, 1], [200, 410, 100]).jumps, 2);
  // Палец дрожит и медленно сползает вверх при беге — случайных прыжков нет.
  assert.strictEqual(draw([240, 500, 100], [243, 440, 3000, 180]).jumps, 0);
  // Касание без движения — это касание, а жест или долгое удержание — нет.
  assert.ok(new Swipe(10, 10, 0).tap(120));
  assert.ok(!new Swipe(10, 10, 0).tap(900));
  assert.ok(!draw([240, 500, 100]).g.tap(120));
}

// ---------- Случайные башни ----------

for (const level of ['easy', 'mid', 'hard']) {
  let doors = 0, tries = 0, slow = 0;
  for (let seed = 1; seed <= 25; seed++) {
    const t0 = Date.now();
    const a = E.makeRandom(seed, level).work();
    slow = Math.max(slow, Date.now() - t0);
    const name = `случайная ${level} №${seed}`;
    // Найденное прохождение — победа с запасом и без ударов; с обычной физикой башня тоже проходится.
    assert.strictEqual(E.replay(a.level, a.solution.inputs, E.start(a.level, { ...E.MARGIN, strict: true })).mode, 'win', name);
    const real = E.solve(a.level);
    assert.ok(real.ok, name);
    assert.strictEqual(E.replay(a.level, real.inputs).mode, 'win', name);
    assert.ok(a.level.stars.length < 31 && a.level.lamps.length > 0, name);
    if (seed <= 5) {
      // Тот же номер — та же башня, даже если строить её маленькими кусочками времени.
      const maker = E.makeRandom(seed, level);
      let b = null;
      while (!b) b = maker.work(1);
      assert.strictEqual(b.def.route, a.def.route, name);
      assert.strictEqual(b.def.weather, a.def.weather, name);
    }
    doors += a.level.doors.length / 2;
    tries += a.tries;
  }
  console.log(`случайные ${level}: 25 из 25, дверей ${(doors / 25).toFixed(1)} на башню, вариантов ${(tries / 25).toFixed(1)}, дольше всего ${slow} мс`);
  assert.ok(doors >= 25);
}
console.log('tower ok');
