// «Лягушонок»: механика цепочки и бонусов, дорожки всех уровней и проходимость — бот играет в том же движке.
// Запуск: node tests/frog.test.js
const assert = require('assert');
const F = require('../docs/frog/frog.js');

// ---------- Полигон: цепочка в длинном прямом ряду над лягушонком (y = 330), по умолчанию стоит ----------

const LAB = { name: 'lab', world: 'pond', paths: [{ kind: 'snake', side: 'top', rows: 3, gap: 90 }], colors: 3, count: 0, bonus: [], seed: 5 };
function lab(colors, opt = {}) {
  const L = F.build({ ...LAB, speed: opt.speed ?? 0 });
  const st = F.start(L);
  const ch = st.chains[0], P = L.paths[0];
  ch.rush = false;
  // Ряд y = 330: второй шарик (номер 1) прямо над лягушонком, остальные левее.
  let end = 0;
  for (let s = 0; s <= P.len; s += 2) if (Math.abs(F.at(P, s).y - 330) < 0.01) end = s;
  const s0 = opt.s0 ?? end - 200;
  ch.balls = colors.map((c, i) => {
    const b = { id: 1000 + i, c, s: s0 - i * F.D, w: 1, b: (opt.bonus || {})[i] || '', x: 0, y: 0 };
    F.at(P, b.s, b);
    return b;
  });
  return { L, st, ch, P };
}
// Выстрел шариком ammo в шарик ball; side > 0 — чуть впереди его середины, < 0 — позади.
function shootAt(L, st, ball, ammo, side = 0) {
  st.ammo[0] = ammo;
  st.cool = 0;
  const t = F.dir(L.paths[0], ball.s);
  assert.ok(F.shoot(L, st, Math.atan2(ball.y + t.y * side - L.frog.y, ball.x + t.x * side - L.frog.x)));
}
function run(L, st, ticks) {
  const ev = [];
  for (let i = 0; i < ticks; i++) { F.step(L, st); ev.push(...st.ev); }
  return ev;
}
const colorsOf = (ch) => ch.balls.map((b) => b.c);

// Дорожка полигона годится, и все шарики стоят в прямом ряду.
{
  const { L, ch } = lab([0, 1, 2, 0, 1, 2, 0, 1]);
  assert.ok(Math.abs(ch.balls[1].x - L.frog.x) < 1);
  assert.deepStrictEqual(F.problems(L), []);
  for (const b of ch.balls) assert.ok(Math.abs(b.y - 330) < 0.01 && b.x > 60, 'шарики стоят в ряду');
}

// Три одного цвета лопаются, два — нет.
{
  const { L, st, ch } = lab([1, 0, 0, 2, 1]);
  shootAt(L, st, ch.balls[1], 0, 6);
  const ev = run(L, st, 30);
  assert.deepStrictEqual(colorsOf(ch), [1, 2, 1]);
  assert.strictEqual(st.popped, 3);
  assert.strictEqual(ev.filter((e) => e.k === 'pop').length, 1);
  assert.strictEqual(st.score, 30);
}
{
  const { L, st, ch } = lab([1, 0, 2, 2, 1]);
  shootAt(L, st, ch.balls[1], 0, -6);
  run(L, st, 30);
  assert.deepStrictEqual(colorsOf(ch), [1, 0, 0, 2, 2, 1]);
  assert.strictEqual(st.popped, 0);
  // Вставленный шарик раздвинул соседей: все стоят вплотную, без наложений.
  for (let i = 0; i + 1 < ch.balls.length; i++) assert.ok(Math.abs(ch.balls[i].s - ch.balls[i + 1].s - F.D) < 0.01);
}
// Сторона вставки: перед шариком или за ним.
{
  const { L, st, ch } = lab([1, 0, 2]);
  shootAt(L, st, ch.balls[1], 2, 8);
  run(L, st, 30);
  assert.deepStrictEqual(colorsOf(ch), [1, 2, 0, 2]);
  const b = lab([1, 0, 2]);
  shootAt(b.L, b.st, b.ch.balls[1], 2, -8);
  run(b.L, b.st, 30);
  assert.deepStrictEqual(colorsOf(b.ch), [1, 0, 2, 2]);
}

// Цепная реакция: одинаковые цвета по краям дырки съезжаются и тоже лопаются — и так до конца.
{
  const { L, st, ch } = lab([1, 2, 2, 0, 0, 2, 1, 1]);
  shootAt(L, st, ch.balls[3], 0, 6);
  const ev = run(L, st, 240);
  const pops = ev.filter((e) => e.k === 'pop');
  assert.deepStrictEqual(pops.map((e) => [e.n, e.combo]), [[3, 1], [3, 2], [3, 3]]);
  assert.strictEqual(ch.balls.length, 0);
  assert.strictEqual(st.over, 'win');
  assert.strictEqual(st.score, 30 + 60 + 90);
}
// Разные цвета по краям — передняя часть стоит на месте, задняя едет к ней.
{
  const { L, st, ch } = lab([2, 1, 0, 0, 2, 2], { speed: 30 });
  shootAt(L, st, ch.balls[2], 0, 6);
  run(L, st, 12);
  assert.strictEqual(st.popped, 3);
  const front = ch.balls[0].s, tail = ch.balls[2].s;
  run(L, st, 30);
  assert.strictEqual(ch.balls[0].s, front);
  assert.ok(ch.balls[2].s > tail + 10);
  // Догнала — толкает дальше, а цвета 1 и 2 не лопаются.
  run(L, st, 400);
  assert.ok(ch.balls[0].s > front);
  assert.deepStrictEqual(colorsOf(ch), [2, 1, 2, 2]);
}

// Первый шарик доехал до лягушонка — проигрыш; цепочка укатывается.
{
  const { L, st } = lab([0, 1, 2, 0], { speed: 60, s0: F.build({ ...LAB, speed: 0 }).paths[0].len - 20 });
  const ev = run(L, st, 120);
  assert.strictEqual(st.over, 'lose');
  assert.strictEqual(ev.filter((e) => e.k === 'lose').length, 1);
  run(L, st, 200);
  assert.strictEqual(st.chains[0].balls.length, 0);
  assert.strictEqual(F.shoot(L, st, 0), false);
}

// ---------- Бонусы ----------

function popBonus(kind, speed = 40, colors = [0, 0, 1, 2, 1, 2, 1, 2]) {
  const t = lab(colors, { speed, bonus: { 0: kind } });
  shootAt(t.L, t.st, t.ch.balls[1], 0, -6);
  const ev = run(t.L, t.st, 12);
  assert.ok(ev.some((e) => e.k === 'bonus' && e.b === kind), kind);
  return t;
}
{
  const { L, st, ch } = popBonus('slow');
  assert.ok(st.fx.slow > 8);
  const a = ch.balls[ch.balls.length - 1].s;
  run(L, st, 60);
  const moved = ch.balls[ch.balls.length - 1].s - a;
  assert.ok(Math.abs(moved - 40 * 0.4) < 1.5, `улитка: ${moved}`);
}
{
  const { L, st, ch } = popBonus('stop');
  const a = ch.balls.map((b) => b.s);
  run(L, st, 120);
  assert.deepStrictEqual(ch.balls.map((b) => b.s), a);
  run(L, st, 300);
  assert.strictEqual(st.fx.stop, 0);
  assert.ok(ch.balls[0].s > a[0]);
}
{
  const { L, st, ch } = popBonus('back');
  const a = ch.balls[ch.balls.length - 1].s;
  run(L, st, 60);
  assert.ok(ch.balls[ch.balls.length - 1].s < a - 100);
}
{
  const { L, st } = popBonus('aim');
  assert.ok(st.fx.aim > 14);
}
{
  const { L, st, ch } = popBonus('bomb', 0, [0, 0, 1, 2, 1, 2, 1, 2, 0, 1]);
  assert.strictEqual(st.ammo[0], F.BOMB);
  const n = ch.balls.length, target = ch.balls[3];
  const near = ch.balls.filter((b) => Math.hypot(b.x - target.x, b.y - target.y) < F.BOMB_R - F.D).length;
  shootAt(L, st, target, F.BOMB);
  const ev = run(L, st, 30);
  assert.ok(ev.some((e) => e.k === 'boom'));
  assert.ok(n - ch.balls.length >= Math.max(3, near), `хлопушка лопнула ${n - ch.balls.length}`);
}
{
  const { L, st, ch } = popBonus('rainbow', 0, [0, 0, 1, 2, 2, 1, 2]);
  assert.strictEqual(st.ammo[0], F.RAINBOW);
  assert.deepStrictEqual(colorsOf(ch), [1, 2, 2, 1, 2]);
  shootAt(L, st, ch.balls[1], F.RAINBOW, 6);
  run(L, st, 30);
  assert.deepStrictEqual(colorsOf(ch), [1, 1, 2]);
}
{
  const { st, ch } = popBonus('zap', 0, [0, 0, 1, 0, 2, 0, 1, 2]);
  assert.deepStrictEqual(colorsOf(ch), [1, 2, 1, 2]);
  assert.strictEqual(st.popped, 5);
}

// Прицел показывает, куда попадёт выстрел.
{
  const { L, st, ch } = lab([0, 1, 2, 0, 1]);
  const b = ch.balls[2];
  const tr = F.trace(L, st, Math.atan2(b.y - L.frog.y, b.x - L.frog.x));
  assert.strictEqual(tr.ch, 0);
  assert.strictEqual(tr.i, 2);
  const miss = F.trace(L, st, Math.PI / 2);
  assert.strictEqual(miss.ch, -1);
  assert.ok(Math.abs(miss.y - F.H) < 1);
}

// ---------- 25 уровней ----------

assert.strictEqual(F.LEVELS.length, 25);
assert.strictEqual(new Set(F.LEVELS.map((d) => d.name)).size, 25);
F.WORLDS.forEach((w, k) => assert.ok(F.LEVELS.slice(k * 5, k * 5 + 5).every((d) => d.world === w)));
assert.deepStrictEqual([...new Set(F.LEVELS.flatMap((d) => d.bonus))].sort(), Object.keys(F.BONUS).sort());

// Как играет «ребёнок»: смотрит на 6 случайных шариков из видимых и мажет на 2,5°.
// Уровень должен проходиться им при стрельбе не чаще, чем раз в kidEvery секунд (на первом уровне — раз в 3 с,
// дальше всё чаще). Сильный игрок (раз в 0,75 с, видит всё) проходит любой уровень с запасом.
const KID = { look: 6, noise: 2.5 };
const KID_EVERY = [3.5, 4, 4.5, 2.7, 3.8, 2.7, 1.9, 2, 2.3, 1.9, 1.9, 1.7, 1.8, 1.4, 1.7, 1.5, 1.3, 1.2, 1.2, 0.9, 1.1, 1.1, 0.9, 0.9, 0.7];
const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
assert.ok(avg(KID_EVERY.slice(0, 5)) > 1.5 * avg(KID_EVERY.slice(10, 15)) && avg(KID_EVERY.slice(10, 15)) > 1.5 * avg(KID_EVERY.slice(20)), 'уровни становятся труднее');
F.LEVELS.forEach((def, i) => {
  const name = `${i + 1}. ${def.name}`;
  const L = F.build(def);
  assert.deepStrictEqual(F.problems(L), [], name);
  assert.ok(def.hint && def.colors >= 3 && def.colors <= 6, name);
  if (i) assert.ok(def.colors >= F.LEVELS[i - 1].colors, `${name}: цветов не меньше, чем раньше`);
  for (let seed = 1; seed <= 6; seed++) {
    const r = F.play(L, { ...KID, every: KID_EVERY[i], seed });
    assert.ok(r.win, `${name}: ребёнок (раз в ${KID_EVERY[i]} с) проиграл, seed ${seed}`);
  }
  const strong = F.play(L, { every: 0.75, look: 0, noise: 1, seed: 7 });
  assert.ok(strong.win && strong.maxFrac < 0.8, `${name}: сильный ${strong.maxFrac}`);
});

// Те же нажатия — та же игра; во рту только цвета, которые есть на поле.
{
  const L = F.build(F.LEVELS[12]);
  let checked = 0;
  const tick = (st) => {
    const have = new Set();
    for (const ch of st.chains) for (const b of ch.balls) have.add(b.c);
    if (!have.size) return;
    for (const c of st.ammo) if (c >= 0) assert.ok(have.has(c), `цвет ${c} во рту, а на поле нет`);
    checked++;
  };
  const a = F.play(L, { every: 0.9, look: 8, noise: 2, seed: 3, tick });
  const b = F.play(L, { every: 0.9, look: 8, noise: 2, seed: 3 });
  assert.ok(checked > 1000);
  assert.deepStrictEqual([a.win, a.t, a.fired, a.st.score], [b.win, b.t, b.fired, b.st.score]);
}

// ---------- Случайные уровни ----------

for (const level of ['easy', 'mid', 'hard']) {
  for (let seed = 1; seed <= 12; seed++) {
    const res = F.makeRandom(seed * 7919, level).work();
    const again = F.makeRandom(seed * 7919, level).work();
    assert.deepStrictEqual(JSON.stringify(res.def), JSON.stringify(again.def), 'тот же номер — тот же уровень');
    assert.deepStrictEqual(F.problems(res.level), []);
    assert.ok(F.play(res.level, { ...F.CHECK[level], seed: 1 }).win);
    assert.ok(res.tries < 40, `${level} ${seed}: ${res.tries} попыток`);
  }
}

console.log('frog: ok');
