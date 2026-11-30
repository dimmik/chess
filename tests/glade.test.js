// «Поляна»: карта, дела на день, духи, домик; каждый день можно закончить — даже после случайных нажатий.
// Запуск: node tests/glade.test.js
const assert = require('assert');
const G = require('../docs/glade/glade.js');

// ---------- Карта ----------

assert.ok(G.MAP.every((row) => row.length === G.W), 'все ряды карты одной длины');
assert.ok(G.house && G.well && G.door);
assert.strictEqual(G.tile(G.door.x, G.door.y + 1), '=', 'перед дверью тропинка');
const { dist } = G.flood(Math.floor(G.HOME.x), Math.floor(G.HOME.y));
for (let y = 0; y < G.H; y++) {
  for (let x = 0; x < G.W; x++) if (G.walkable(x, y)) assert.ok(dist[y * G.W + x] < Infinity, `клетка ${x},${y} отрезана`);
}
assert.ok(G.plots.length >= 16 && G.spots.length >= 20);
{
  // До каждой грядки, укрытия, колодца и воды можно дойти от домика и дотянуться.
  const s = G.newGame(1);
  s.inside = false;
  const all = [...G.plots.map((_, i) => ({ t: 'plant', i })), ...G.spots.map((_, i) => ({ t: 'spot', i })),
    { t: 'well' }, { t: 'door' }, G.shoreNear(0, 25), G.shoreNear(25, 20), G.shoreNear(13, 30)];
  for (const q of all) {
    Object.assign(s.hero, G.HOME);
    const p = G.standFor(s, q);
    assert.ok(p && G.free(p.x, p.y), `не подойти: ${JSON.stringify(q)}`);
    const path = G.findPath(s.hero.x, s.hero.y, p.x, p.y);
    let [x, y] = [s.hero.x, s.hero.y];
    for (const [nx, ny] of path) {
      assert.ok(G.clear(x, y, nx, ny), `путь сквозь препятствие: ${JSON.stringify(q)}`);
      [x, y] = [nx, ny];
    }
    assert.ok(Math.hypot(x - p.x, y - p.y) < 1e-6);
    Object.assign(s.hero, { x, y });
    assert.ok(G.near(s, q), `не дотянуться: ${JSON.stringify(q)}`);
    // Касание в эту точку находит именно эту цель.
    const c = G.placeOf(s, q), hit = G.thingAt(s, c.x, c.y - (q.t === 'door' ? 1 : 0.1));
    assert.ok(hit && hit.t === q.t && hit.i === q.i, `касание: ${JSON.stringify(q)} → ${JSON.stringify(hit)}`);
  }
}
{
  // Палец на деревьях, в воде и за краем карты — герой идёт к ближайшему месту и никуда не проваливается.
  const rnd = G.rng(5);
  let [x, y] = [G.HOME.x, G.HOME.y];
  for (let k = 0; k < 300; k++) {
    const path = G.findPath(x, y, rnd() * (G.W + 8) - 4, rnd() * (G.H + 8) - 4);
    assert.ok(path.length > 0);
    for (const [nx, ny] of path) {
      assert.ok(G.clear(x, y, nx, ny) && G.free(nx, ny));
      [x, y] = [nx, ny];
    }
  }
}

// ---------- Домик и рюкзак ----------

{
  const s = G.newGame(3);
  assert.ok(s.inside && s.day === 1 && s.bag.length === 0);
  assert.strictEqual(G.interact(s, { t: 'plant', i: 0 }).ev, 'none', 'из домика до грядки не дотянуться');
  for (const id of ['can', 'seeds', 'lamp']) assert.strictEqual(G.interact(s, { t: 'item', id }).ev, 'taken');
  assert.strictEqual(G.interact(s, { t: 'item', id: 'bell' }).ev, 'bagfull');
  assert.strictEqual(G.interact(s, { t: 'item', id: 'lamp' }).ev, 'put');
  assert.strictEqual(G.interact(s, { t: 'item', id: 'bell' }).ev, 'taken');
  assert.deepStrictEqual(s.bag, ['can', 'seeds', 'bell']);
  assert.strictEqual(G.interact(s, { t: 'bed' }).ev, 'early');
  assert.strictEqual(G.interact(s, { t: 'gift', id: 'dry' }).ev, 'none');
  assert.strictEqual(G.interact(s, { t: 'exit' }).ev, 'exit');
  assert.strictEqual(G.interact(s, { t: 'item', id: 'lamp' }).ev, 'none', 'с улицы вещи не взять');

  // Вода и полив.
  const i = s.plants.findIndex((p) => p && p.thirsty), stage = s.plants[i].stage;
  assert.strictEqual(G.interact(s, { t: 'plant', i }).ev, 'dry', 'лейка пустая');
  assert.strictEqual(G.interact(s, { t: 'well' }).ev, 'filled');
  assert.strictEqual(G.interact(s, { t: 'well' }).ev, 'full');
  assert.strictEqual(G.interact(s, { t: 'plant', i }).ev, 'watered');
  assert.deepStrictEqual([s.water, s.plants[i].stage, s.plants[i].thirsty], [G.CAN - 1, stage + 1, false]);
  assert.strictEqual(G.interact(s, { t: 'plant', i }).ev, 'happy', 'второй раз поливать не нужно');
  assert.strictEqual(s.water, G.CAN - 1);

  // Посадить: нужны семена, росток сразу хочет пить.
  const e = s.plants.findIndex((p) => !p);
  assert.strictEqual(G.interact(s, { t: 'plant', i: e }).ev, 'planted');
  assert.ok(s.plants[e].thirsty && s.plants[e].stage === 0);
  s.bag = [];
  const e2 = s.plants.findIndex((p) => !p);
  assert.deepStrictEqual(G.interact(s, { t: 'plant', i: e2 }), { ev: 'need', item: 'seeds', why: 'plot' });
}

// ---------- Духи ----------

for (const type of G.ORDER) {
  // День, когда этот дух приходит впервые: помогает только его вещь — и растению, и ему самому.
  const day = G.ORDER.indexOf(type) + 1;
  const s = G.newGame(11);
  while (s.day < day) G.nextDay(s);
  const k = s.spirits.findIndex((q) => q.type === type), q = s.spirits[k], item = G.SPIRITS[type].item;
  assert.ok(k >= 0, `${type} приходит в день ${day}`);
  assert.ok(q.plants.length > 0 && q.plants.every((i) => s.plants[i].ail === type));
  s.inside = false;
  s.water = G.CAN;
  s.bag = Object.keys(G.ITEMS).filter((id) => id !== item).slice(0, G.BAG);
  assert.strictEqual(G.interact(s, { t: 'plant', i: q.plants[0] }).item, item);
  assert.strictEqual(G.interact(s, { t: 'spirit', i: k }).ev, 'none', 'спрятавшемуся помочь нельзя');
  const empty = G.spots.findIndex((_, i) => s.spirits.every((o) => o.spot !== i));
  assert.strictEqual(G.interact(s, { t: 'spot', i: empty }).ev, 'nobody');
  q.runs = 1;
  const old = q.spot, ran = G.interact(s, { t: 'spot', i: old });
  assert.deepStrictEqual([ran.ev, ran.to === q.spot, q.spot !== old, q.state], ['ran', true, true, 'hidden']);
  assert.ok(s.spirits.every((o) => o === q || o.spot !== q.spot), 'в одном укрытии — один дух');
  assert.strictEqual(G.interact(s, { t: 'spot', i: q.spot }).ev, 'found');
  assert.ok(G.free(q.x, q.y));
  assert.strictEqual(G.interact(s, { t: 'spirit', i: k }).item, item);
  s.bag = [item];
  assert.deepStrictEqual(G.interact(s, { t: 'plant', i: q.plants[0] }), { ev: 'cured', i: q.plants[0], type });
  assert.deepStrictEqual(G.interact(s, { t: 'spirit', i: k }), { ev: 'helped', k, type, gift: true });
  assert.strictEqual(s.friends[type], 1);
  assert.strictEqual(G.interact(s, { t: 'spirit', i: k }).ev, 'none');
}
assert.deepStrictEqual(new Set(G.ORDER.map((t) => G.SPIRITS[t].item)).size, G.ORDER.length, 'у каждого духа своя вещь');

// ---------- Дни проходятся ----------

// Следы начинаются у пострадавшего растения, идут без разрывов и кончаются рядом с укрытием.
function checkTrail(s, q, from) {
  const spot = G.spots[q.spot], last = q.trail[q.trail.length - 1];
  assert.ok(q.trail.length >= 1);
  q.trail.forEach(([x, y], i) => {
    assert.ok(G.free(x, y), 'след на месте, где можно пройти');
    if (i) assert.ok(Math.hypot(x - q.trail[i - 1][0], y - q.trail[i - 1][1]) < 1.5, 'следы без разрывов');
  });
  assert.ok(Math.hypot(q.trail[0][0] - from.x - 0.5, q.trail[0][1] - from.y - 0.5) < 2, 'начало у растения');
  assert.ok(Math.hypot(last[0] - spot.x - 0.5, last[1] - spot.y - 0.5) < 3.2, 'конец у укрытия');
}

// Закончить день по подсказкам: честно дойти до каждой цели и сделать дело.
function finishDay(s) {
  const day = s.day;
  for (let n = 1; n <= 200; n++) {
    const q = G.nextGoal(s);
    if (!s.inside) {
      const p = G.standFor(s, q);
      const path = G.findPath(s.hero.x, s.hero.y, p.x, p.y);
      assert.ok(path.length, `день ${day}: нет дороги к ${JSON.stringify(q)}`);
      [s.hero.x, s.hero.y] = path[path.length - 1];
      assert.ok(G.near(s, q), `день ${day}: не дотянуться до ${JSON.stringify(q)}`);
    }
    const r = G.interact(s, q);
    assert.ok(!['none', 'need', 'dry', 'bagfull', 'early', 'nobody', 'happy', 'full'].includes(r.ev), `день ${day}: подсказка ${JSON.stringify(q)} → ${r.ev}`);
    if (r.ev === 'slept') return { steps: n, came: r.came };
  }
  return assert.ok(false, `день ${day} не закончился`);
}

let days = 0, most = 0, trips = 0;
for (let seed = 1; seed <= 12; seed++) {
  const s = G.newGame(seed), animals = [];
  for (let day = 1; day <= 25; day++) {
    assert.strictEqual(s.day, day);
    const list = G.tasks(s);
    assert.ok(list.all > 0 && list.spirits.total >= 1 && list.water.total >= 1 && list.cure.total >= list.spirits.total);
    assert.strictEqual(new Set(s.spirits.map((q) => q.spot)).size, s.spirits.length);
    for (const q of s.spirits) checkTrail(s, q, G.plots[q.plants[0]]);
    if (G.needs(s).length > G.BAG) trips++;
    const saved = JSON.parse(JSON.stringify(s));
    assert.ok(G.valid(saved));
    const { steps, came } = finishDay(s);
    most = Math.max(most, steps);
    animals.push(...came);
    days++;
  }
  assert.deepStrictEqual(animals, G.ANIMALS.map((a) => a.id), `все звери пришли (${animals.length})`);
  assert.ok(G.ORDER.every((t) => s.friends[t] > 0));
  assert.ok(s.plants.filter((p) => p && p.stage === G.BLOOM).length >= 12, 'поляна расцвела');
}
console.log(`дней пройдено по подсказкам: ${days}, самый длинный — ${most} дел, за вещами надо вернуться в ${trips}`);
assert.ok(trips > 50, 'иногда трёх мест в рюкзаке не хватает');

// Ребёнок нажимает что попало, а потом день всё равно можно закончить.
let messy = 0;
for (let seed = 1; seed <= 40; seed++) {
  const rnd = G.rng(seed * 77), s = G.newGame(seed);
  for (let d = 1 + Math.floor(rnd() * 9); d > 1; d--) finishDay(s);
  const day = s.day;
  for (let n = 0; n < 250 && s.day === day; n++) {
    const i = (a) => Math.floor(rnd() * a.length), kinds = s.inside
      ? [{ t: 'item', id: Object.keys(G.ITEMS)[i(Object.keys(G.ITEMS))] }, { t: 'exit' }, { t: 'bed' }, { t: 'gift', id: G.ORDER[i(G.ORDER)] }]
      : [{ t: 'plant', i: i(G.plots) }, { t: 'spot', i: i(G.spots) }, { t: 'spirit', i: i(s.spirits) }, { t: 'well' }, G.shoreNear(rnd() * G.W, rnd() * G.H), ...(rnd() < 0.2 ? [{ t: 'door' }] : [])];
    G.interact(s, kinds[i(kinds)]);
    assert.ok(G.valid(JSON.parse(JSON.stringify(s))));
  }
  finishDay(s);
  messy++;
}
console.log(`после случайных нажатий день закончен: ${messy} из 40`);

// ---------- Сохранение ----------

for (const bad of [null, {}, { v: 1 }, { ...G.newGame(1), bag: ['сапог'] }, { ...G.newGame(1), plants: [] }, { ...G.newGame(1), spirits: [{ type: 'кто' }] }]) {
  assert.ok(!G.valid(bad));
}
console.log('glade ok');
