// «Поляна»: карта, растения, духи, домик и дела на день. Без рисования — всё можно проверить тестами.
//
// Проиграть нельзя: вещи из домика всегда можно взять и положить обратно, вода не кончается,
// растения не погибают, а дух остаётся на месте, пока ему не помогут.
(function (root) {
  'use strict';

  // ---------- Карта ----------
  //
  // # и T деревья · . трава · = тропинка · ~ вода · n мостик · o колодец · H домик, D его дверь
  // P растение, p пустая грядка
  // Где прячутся духи: B куст, S пень, R камень, L бревно, M большой гриб, C камыш, K дерево с дуплом
  const MAP = [
    '##########################',
    '####T...K....##...T...####',
    '##T...P....M..#..R...K.T##',
    '##..B......T....p....B..##',
    '#....T..p......T.....T...#',
    '#.S......====......P....M#',
    '#...P...==..==..B......T.#',
    '##....===....==....p.....#',
    '#T..===..T....===......R.#',
    '#..==......p....==...T..##',
    '#B.=...R.........===....T#',
    '#..=..T....HHHH....=..P..#',
    '#T.=.P.....HHHH.P..==...##',
    '#..==......HDHH.....=.B..#',
    '##..===...p.=..p....==..T#',
    '#T....===============.=..#',
    '#..B.o..=......=.....==T.#',
    '#.......=..P...=..P...=..#',
    '##.T...==......==.....=..#',
    '#....===..S.....=..T..=B.#',
    '#.P..=......~~~.==....=..#',
    '#....=...~~~~~~~~n~~..==.#',
    '##.M.==.C~~~~~~~~n~~~..=.#',
    '#.....=..~~~~~~~~n~~~C.=##',
    '#T.p..==..~~~~~~~n~~..==.#',
    '#...R..===..~~~~C=...==.T#',
    '##..T....====....=====..##',
    '##K....P....======..p..L##',
    '###..L...B.......T..R..###',
    '##########################',
  ];
  const W = MAP[0].length, H = MAP.length;
  const SPOTS = { B: 'bush', S: 'stump', R: 'rock', L: 'log', M: 'mushroom', C: 'reeds', K: 'hollow' };
  const WALK = '.=n';

  const tile = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? '#' : MAP[y][x]);
  const walkable = (x, y) => WALK.includes(tile(x, y));

  // Грядки, укрытия, колодец и дверь: x, y — клетка.
  const plots = [], spots = [];
  let well = null, door = null, house = null;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const c = MAP[y][x];
      if (c === 'P' || c === 'p') plots.push({ x, y, grown: c === 'P' });
      else if (SPOTS[c]) spots.push({ x, y, kind: SPOTS[c] });
      else if (c === 'o') well = { x, y };
      else if (c === 'D') door = { x, y };
      if (c === 'H' && !house) house = { x, y, w: 4, h: 3 };
    }
  }
  const HOME = { x: door.x + 0.5, y: door.y + 1.5 };   // перед дверью

  // ---------- Что есть в игре ----------

  const BAG = 3;            // сколько вещей помещается в рюкзак
  const CAN = 6;            // на сколько поливов хватает лейки
  const BLOOM = 4;          // стадия «цветёт»

  const ITEMS = {
    can: { name: 'Лейка', acc: 'лейку', about: 'Поливать растения. Воду набирай в пруду или в колодце.' },
    seeds: { name: 'Семена', acc: 'семена', about: 'Сажать новые растения на пустых грядках.' },
    lamp: { name: 'Фонарик', acc: 'фонарик', about: 'Прогоняет серую тень.' },
    basket: { name: 'Корзинка', acc: 'корзинку', about: 'Собирать мусор.' },
    bell: { name: 'Колокольчик', acc: 'колокольчик', about: 'Тихо звенит, и становится спокойно.' },
    scarf: { name: 'Тёплый шарф', acc: 'тёплый шарф', about: 'Отогревает всё, что замёрзло.' },
    comb: { name: 'Гребешок', acc: 'гребешок', about: 'Распутывает даже самые колючие заросли.' },
  };

  // Каждый дух вредит по-своему, и растениям, и ему самому помогает одна и та же вещь.
  const SPIRITS = {
    dry: { name: 'Сушинка', kind: 'Росинка', item: 'can', harm: 'засохло', sad: 'Мне так хочется пить…', glad: 'Спасибо! Теперь по утрам я буду приносить росу.', gift: 'Капелька росы' },
    gloom: { name: 'Хмурик', kind: 'Лучик', item: 'lamp', harm: 'в серой тени', sad: 'Мне темно и страшно…', glad: 'Как светло! Я буду приводить сюда солнечных зайчиков.', gift: 'Солнечный камешек' },
    litter: { name: 'Мусорик', kind: 'Чистюлька', item: 'basket', harm: 'завалено мусором', sad: 'Мне некуда складывать мои вещи…', glad: 'Теперь у меня есть корзинка! Буду следить за порядком.', gift: 'Блестящая пуговица' },
    noise: { name: 'Шумелка', kind: 'Песенка', item: 'bell', harm: 'дрожит от шума', sad: 'Я не могу уснуть и поэтому шумлю…', glad: 'Какой нежный звон! Я буду петь цветам колыбельные.', gift: 'Поющая ракушка' },
    ice: { name: 'Ледышка', kind: 'Теплушка', item: 'scarf', harm: 'замёрзло', sad: 'Мне очень-очень холодно…', glad: 'Я согрелась! Буду укрывать росточки холодными ночами.', gift: 'Снежинка, которая не тает' },
    thorn: { name: 'Колючник', kind: 'Пушистик', item: 'comb', harm: 'заросло колючками', sad: 'У меня всё запуталось, и мне больно…', glad: 'Я стал мягким! Буду распутывать стебельки.', gift: 'Мягкое пёрышко' },
  };
  const ORDER = Object.keys(SPIRITS); // в таком порядке духи появляются впервые: по одному новому в день

  const PLANTS = ['daisy', 'tulip', 'sunflower', 'poppy', 'bluebell', 'rose', 'berry', 'pumpkin'];

  // Кто приходит жить на поляну, когда она становится живее.
  const ANIMALS = [
    { id: 'butterfly', name: 'бабочки', at: 18 }, { id: 'bird', name: 'птички', at: 28 }, { id: 'frog', name: 'лягушонок', at: 40 },
    { id: 'bunny', name: 'зайчонок', at: 52 }, { id: 'squirrel', name: 'белочка', at: 66 }, { id: 'duck', name: 'утята', at: 80 },
    { id: 'fox', name: 'лисёнок', at: 96 }, { id: 'deer', name: 'оленёнок', at: 112 },
  ];

  // ---------- Случайность ----------

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(list, rnd) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  // ---------- Дорога ----------

  const R = 0.28; // радиус героя
  const free = (x, y) => walkable(Math.floor(x - R), Math.floor(y - R)) && walkable(Math.floor(x + R), Math.floor(y - R)) &&
    walkable(Math.floor(x - R), Math.floor(y + R)) && walkable(Math.floor(x + R), Math.floor(y + R));

  // Можно ли пройти по прямой.
  function clear(x0, y0, x1, y1) {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.08);
    for (let k = 1; k <= n; k++) if (!free(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n)) return false;
    return true;
  }

  // Клетки, куда можно дойти от клетки (x, y): расстояния и откуда пришли.
  function flood(x, y) {
    const dist = new Float64Array(W * H).fill(Infinity), from = new Int32Array(W * H).fill(-1);
    const start = y * W + x;
    dist[start] = 0;
    const open = [start];
    while (open.length) {
      let b = 0;
      for (let k = 1; k < open.length; k++) if (dist[open[k]] < dist[open[b]]) b = k;
      const cur = open[b];
      open[b] = open[open.length - 1];
      open.pop();
      const cx = cur % W, cy = (cur - cx) / W;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if ((!dx && !dy) || !walkable(cx + dx, cy + dy)) continue;
          if (dx && dy && (!walkable(cx + dx, cy) || !walkable(cx, cy + dy))) continue; // не срезаем углы
          const n = (cy + dy) * W + cx + dx, d = dist[cur] + (dx && dy ? 1.4142 : 1);
          if (d < dist[n] - 1e-9) {
            if (dist[n] === Infinity) open.push(n);
            dist[n] = d;
            from[n] = cur;
          }
        }
      }
    }
    return { dist, from };
  }

  // Ближайшая к точке клетка, по которой можно ходить.
  function nearestCell(x, y) {
    let best = null, bd = Infinity;
    for (let cy = 0; cy < H; cy++) {
      for (let cx = 0; cx < W; cx++) {
        if (!walkable(cx, cy)) continue;
        const d = Math.hypot(cx + 0.5 - x, cy + 0.5 - y);
        if (d < bd) { bd = d; best = { x: cx, y: cy }; }
      }
    }
    return best;
  }

  // Точки пути от (x0, y0) до (x1, y1) или до ближайшего к ней места. Лишние повороты убраны.
  function findPath(x0, y0, x1, y1) {
    if (free(x1, y1) && clear(x0, y0, x1, y1)) return [[x1, y1]];
    const a = walkable(Math.floor(x0), Math.floor(y0)) ? { x: Math.floor(x0), y: Math.floor(y0) } : nearestCell(x0, y0);
    const b = nearestCell(x1, y1);
    const { dist, from } = flood(a.x, a.y);
    let cur = b.y * W + b.x;
    if (dist[cur] === Infinity) return [];
    const cells = [];
    for (; cur >= 0; cur = from[cur]) cells.push([cur % W + 0.5, Math.floor(cur / W) + 0.5]);
    cells.reverse();
    if (free(x1, y1)) cells.push([x1, y1]);
    const path = [];
    let px = x0, py = y0;
    for (let i = 0; i < cells.length;) {
      let k = cells.length - 1;
      while (k > i && !clear(px, py, cells[k][0], cells[k][1])) k--;
      path.push(cells[k]);
      [px, py] = cells[k];
      i = k + 1;
    }
    return path;
  }

  // ---------- Предметы на поляне ----------
  //
  // Цель — { t: 'plant' | 'spot' | 'spirit', i }, { t: 'well' | 'water' | 'door', x, y } на улице
  // и { t: 'item', id }, { t: 'bed' }, { t: 'exit' }, { t: 'gift', id } в домике.

  // Клетка цели (для духа — где он стоит).
  function placeOf(s, q) {
    if (q.t === 'plant') return { x: plots[q.i].x + 0.5, y: plots[q.i].y + 0.5 };
    if (q.t === 'spot') return { x: spots[q.i].x + 0.5, y: spots[q.i].y + 0.5 };
    if (q.t === 'spirit') return { x: s.spirits[q.i].x, y: s.spirits[q.i].y };
    if (q.t === 'well') return { x: well.x + 0.5, y: well.y + 0.5 };
    if (q.t === 'door') return { x: door.x + 0.5, y: door.y + 0.5 };
    return { x: q.x, y: q.y };
  }

  // Откуда до цели можно дотянуться: ближайшее по дороге место рядом с ней.
  function standFor(s, q) {
    if (q.t === 'door') return { x: HOME.x, y: HOME.y };
    const p = placeOf(s, q), cx = Math.floor(p.x), cy = Math.floor(p.y);
    const hx = Math.floor(s.hero.x), hy = Math.floor(s.hero.y);
    const a = walkable(hx, hy) ? { x: hx, y: hy } : nearestCell(s.hero.x, s.hero.y);
    const { dist } = flood(a.x, a.y);
    let best = null, bd = Infinity;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy && q.t !== 'spirit') continue;
        if (!walkable(cx + dx, cy + dy)) continue;
        const d = dist[(cy + dy) * W + cx + dx] + (dx && dy ? 0.5 : 0);
        if (d < bd) { bd = d; best = { x: cx + dx + 0.5, y: cy + dy + 0.5 }; }
      }
    }
    return best;
  }
  const near = (s, q) => { const p = placeOf(s, q); return Math.hypot(p.x - s.hero.x, p.y - s.hero.y) < 1.75; };

  // Что находится в точке поляны. Маленьким пальцам помогаем: берём ближайшее в пределах клетки.
  function thingAt(s, x, y) {
    let best = null, bd = 0.95;
    const look = (q, px, py, bonus = 0) => {
      const d = Math.hypot(px - x, py - y) - bonus;
      if (d < bd) { bd = d; best = q; }
    };
    s.spirits.forEach((q, i) => { if (q.state === 'found') look({ t: 'spirit', i }, q.x, q.y - 0.3, 0.3); });
    plots.forEach((q, i) => look({ t: 'plant', i }, q.x + 0.5, q.y + 0.35));
    spots.forEach((q, i) => look({ t: 'spot', i }, q.x + 0.5, q.y + 0.35));
    look({ t: 'well' }, well.x + 0.5, well.y + 0.2);
    if (best) return best;
    if (x > house.x && x < house.x + house.w && y > house.y - 1 && y < house.y + house.h) return { t: 'door' };
    const cx = Math.floor(x), cy = Math.floor(y);
    if (tile(cx, cy) !== '~') return null;
    // Воду можно набрать с любого берега: берём ближайшую к этому месту клетку воды у берега.
    return shoreNear(x, y);
  }

  const shore = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (tile(x, y) === '~' && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => walkable(x + dx, y + dy))) shore.push({ x: x + 0.5, y: y + 0.5 });
    }
  }
  function shoreNear(x, y) {
    const q = shore.reduce((a, b) => (Math.hypot(b.x - x, b.y - y) < Math.hypot(a.x - x, a.y - y) ? b : a));
    return { t: 'water', x: q.x, y: q.y };
  }

  // ---------- Дни ----------

  function newGame(seed = 1) {
    const s = {
      v: 1, seed: seed >>> 0, day: 0, hero: { x: HOME.x, y: HOME.y }, inside: true, bag: [], water: 0,
      plants: plots.map(() => null), spirits: [], done: {}, plantGoal: 0,
      friends: {}, animals: 0, checked: [],
    };
    const rnd = rng(s.seed);
    plots.forEach((q, i) => { if (q.grown) s.plants[i] = { kind: PLANTS[Math.floor(rnd() * PLANTS.length)], stage: 1, thirsty: false, ail: null }; });
    return nextDay(s);
  }

  // Какие духи придут в день day (с 1): первые дни знакомимся с новыми, потом — случайные.
  function spiritsFor(day, rnd) {
    const known = ORDER.slice(0, Math.min(day, ORDER.length));
    const count = day <= 2 ? 1 : day <= 4 ? 2 : day <= 7 ? 3 : 3 + Math.floor(rnd() * 2);
    const fresh = day <= ORDER.length ? [ORDER[day - 1]] : [];
    return [...fresh, ...shuffle(known.filter((t) => !fresh.includes(t)), rnd)].slice(0, count);
  }

  // Следы: от растения к укрытию, но не до самого конца — последние шаги ищем сами.
  function makeTrail(x0, y0, spot) {
    const a = nearestCell(x0, y0);
    const { dist, from } = flood(a.x, a.y);
    let best = -1;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const x = spot.x + dx, y = spot.y + dy;
        if (walkable(x, y) && (best < 0 || dist[y * W + x] < dist[best])) best = y * W + x;
      }
    }
    const cells = [];
    for (let cur = best; cur >= 0; cur = from[cur]) cells.push([cur % W + 0.5, Math.floor(cur / W) + 0.5]);
    return cells.reverse().slice(0, Math.max(1, cells.length - 1));
  }

  const spotDist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  function nextDay(s) {
    s.day++;
    const rnd = rng(s.seed * 31 + s.day * 7919);
    s.done = { water: 0, cure: 0, plant: 0, spirits: 0 };
    s.checked = [];
    s.inside = true;
    Object.assign(s.hero, HOME);
    s.plants.forEach((p) => { if (p) { p.thirsty = false; p.ail = null; } });

    const types = spiritsFor(s.day, rnd);
    let alive = shuffle(plots.map((_, i) => i).filter((i) => s.plants[i]), rnd);
    const per = s.day === 1 ? 2 : Math.min(2, Math.max(1, Math.floor((alive.length - 2) / types.length)));
    const used = [];
    s.spirits = types.map((type) => {
      const hurt = alive.slice(0, per);
      alive = alive.slice(per);
      for (const i of hurt) s.plants[i].ail = type;
      // Прячется не у самого растения: по следам нужно пройтись. Два духа рядом не сидят.
      const home = plots[hurt[0]];
      const far = shuffle(spots.map((_, i) => i), rnd).filter((i) => used.every((u) => spotDist(spots[u], spots[i]) > 4));
      const good = far.filter((i) => { const d = spotDist(spots[i], home); return d >= 5 && d <= (s.day === 1 ? 9 : 14); });
      const spot = (good.length ? good : far)[0];
      used.push(spot);
      return {
        type, spot, state: 'hidden', plants: hurt, x: spots[spot].x + 0.5, y: spots[spot].y + 0.5,
        runs: s.day < 4 ? 0 : rnd() < 0.6 ? 1 : 0, // с 4-го дня дух может разок перебежать
        trail: makeTrail(home.x + 0.5, home.y + 0.5, spots[spot]),
      };
    });
    for (const i of alive.slice(0, 2 + Math.min(s.day, 4))) s.plants[i].thirsty = true;
    s.plantGoal = s.day === 1 ? 0 : Math.min(s.day % 2 ? 1 : 2, s.plants.filter((p) => !p).length);
    return s;
  }

  // Дела на день: сделано и сколько всего.
  function tasks(s) {
    const left = {
      spirits: s.spirits.filter((q) => q.state !== 'kind').length,
      cure: s.plants.filter((p) => p && p.ail).length,
      water: s.plants.filter((p) => p && p.thirsty).length,
      plant: Math.min(Math.max(0, s.plantGoal - s.done.plant), s.plants.filter((p) => !p).length),
    };
    const out = { all: 0 };
    for (const k of Object.keys(left)) {
      out[k] = { done: s.done[k], total: s.done[k] + left[k] };
      out.all += left[k];
    }
    return out;
  }

  // Насколько поляна живая.
  const nature = (s) => s.plants.reduce((n, p) => n + (p ? p.stage + (p.ail ? 0 : 1) : 0), 0) + 3 * Object.values(s.friends).reduce((a, b) => a + b, 0);

  // ---------- Действия ----------

  const has = (s, id) => s.bag.includes(id);

  // Сделать дело с целью q. Возвращает { ev, … } — что получилось.
  function interact(s, q) {
    if (s.inside !== ['item', 'bed', 'exit', 'gift'].includes(q.t)) return { ev: 'none' };
    switch (q.t) {
      case 'door': s.inside = true; Object.assign(s.hero, HOME); return { ev: 'enter' };
      case 'exit': s.inside = false; Object.assign(s.hero, HOME); return { ev: 'exit' };
      case 'item': return takeOrPut(s, q.id);
      case 'gift': return s.friends[q.id] ? { ev: 'gift', type: q.id } : { ev: 'none' };
      case 'bed': return sleep(s);
      case 'well': case 'water':
        if (!has(s, 'can')) return { ev: 'need', item: 'can', why: 'fill' };
        if (s.water === CAN) return { ev: 'full' };
        s.water = CAN;
        return { ev: 'filled' };
      case 'plant': return tend(s, q.i);
      case 'spot': return search(s, q.i);
      case 'spirit': return help(s, q.i);
      default: return { ev: 'none' };
    }
  }

  function takeOrPut(s, id) {
    if (!ITEMS[id]) return { ev: 'none' };
    if (has(s, id)) { s.bag.splice(s.bag.indexOf(id), 1); return { ev: 'put', item: id }; }
    if (s.bag.length >= BAG) return { ev: 'bagfull' };
    s.bag.push(id);
    return { ev: 'taken', item: id };
  }

  // Нужная вещь есть? Для лейки — есть ли в ней вода. null — всё в порядке.
  function missing(s, item) {
    if (!has(s, item)) return { ev: 'need', item };
    if (item === 'can' && s.water === 0) return { ev: 'dry' };
    return null;
  }

  function tend(s, i) {
    const p = s.plants[i];
    if (!p) {
      if (!has(s, 'seeds')) return { ev: 'need', item: 'seeds', why: 'plot' };
      const rnd = rng(s.seed + s.day * 101 + i * 17);
      s.plants[i] = { kind: PLANTS[Math.floor(rnd() * PLANTS.length)], stage: 0, thirsty: true, ail: null };
      s.done.plant++;
      return { ev: 'planted', i };
    }
    if (p.ail) {
      const type = p.ail, item = SPIRITS[type].item, no = missing(s, item);
      if (no) return { ...no, why: 'cure', type };
      if (item === 'can') s.water--;
      p.ail = null;
      s.done.cure++;
      return { ev: 'cured', i, type };
    }
    if (!p.thirsty) return { ev: 'happy', i };
    const no = missing(s, 'can');
    if (no) return { ...no, why: 'water' };
    s.water--;
    p.thirsty = false;
    s.done.water++;
    const grew = p.stage < BLOOM;
    if (grew) p.stage++;
    return { ev: 'watered', i, grew, bloomed: grew && p.stage === BLOOM };
  }

  function search(s, i) {
    const k = s.spirits.findIndex((q) => q.state === 'hidden' && q.spot === i);
    if (k < 0) {
      if (!s.checked.includes(i)) s.checked.push(i);
      return { ev: 'nobody', i };
    }
    const q = s.spirits[k];
    if (q.runs > 0) {
      // Перебегает в другое укрытие и оставляет новые следы.
      q.runs--;
      const rnd = rng(s.seed + s.day * 1009 + i * 31 + k);
      const busy = s.spirits.filter((o) => o !== q && o.state !== 'kind').map((o) => o.spot);
      const opts = shuffle(spots.map((_, n) => n), rnd).filter((n) => n !== i && !busy.includes(n));
      const to = opts.find((n) => { const d = spotDist(spots[n], spots[i]); return d >= 5 && d <= 10; });
      if (to !== undefined) {
        q.trail = makeTrail(spots[i].x + 0.5, spots[i].y + 0.5, spots[to]);
        q.spot = to;
        q.x = spots[to].x + 0.5;
        q.y = spots[to].y + 0.5;
        return { ev: 'ran', k, i, to };
      }
    }
    q.state = 'found';
    // Выходит из укрытия на свободное место рядом.
    const c = nearestCell(spots[i].x + 0.5, spots[i].y + 1);
    q.x = c.x + 0.5;
    q.y = c.y + 0.5;
    q.trail = [];
    return { ev: 'found', k, type: q.type };
  }

  function help(s, k) {
    const q = s.spirits[k];
    if (!q || q.state !== 'found') return { ev: 'none' };
    const item = SPIRITS[q.type].item, no = missing(s, item);
    if (no) return { ...no, why: 'spirit', type: q.type };
    if (item === 'can') s.water--;
    q.state = 'kind';
    s.done.spirits++;
    const first = !s.friends[q.type];
    s.friends[q.type] = (s.friends[q.type] || 0) + 1;
    return { ev: 'helped', k, type: q.type, gift: first };
  }

  function sleep(s) {
    if (tasks(s).all > 0) return { ev: 'early' };
    const before = s.animals;
    while (s.animals < ANIMALS.length && nature(s) >= ANIMALS[s.animals].at) s.animals++;
    const came = ANIMALS.slice(before, s.animals).map((a) => a.id);
    const day = s.day;
    nextDay(s);
    return { ev: 'slept', day, came };
  }

  // ---------- Подсказка ----------

  // Какие вещи ещё нужны сегодня.
  function needs(s) {
    const list = new Set();
    for (const q of s.spirits) if (q.state !== 'kind') list.add(SPIRITS[q.type].item);
    for (const p of s.plants) {
      if (p && p.ail) list.add(SPIRITS[p.ail].item);
      if (p && p.thirsty) list.add('can');
    }
    if (tasks(s).plant.total > s.done.plant) { list.add('seeds'); list.add('can'); }
    return [...list];
  }

  // Что делать дальше: цель для interact. По этим подсказкам тест проходит все дни.
  function nextGoal(s) {
    const want = needs(s);
    if (s.inside) {
      const take = want.find((id) => !has(s, id));
      if (take && s.bag.length < BAG) return { t: 'item', id: take };
      const extra = s.bag.find((id) => !want.includes(id));
      if (take && extra) return { t: 'item', id: extra }; // сначала выложим ненужное
      return { t: tasks(s).all ? 'exit' : 'bed' };
    }
    if (!tasks(s).all) return { t: 'door' };
    const now = [], later = [];
    const add = (q, item) => {
      if (!has(s, item)) return;
      (item === 'can' && s.water === 0 ? later : now).push(q);
    };
    s.spirits.forEach((q, i) => {
      if (q.state === 'found') add({ t: 'spirit', i }, SPIRITS[q.type].item);
      else if (q.state === 'hidden') now.push({ t: 'spot', i: q.spot });
    });
    const toPlant = tasks(s).plant.total > s.done.plant;
    s.plants.forEach((p, i) => {
      if (!p) { if (toPlant) add({ t: 'plant', i }, 'seeds'); } else if (p.ail) add({ t: 'plant', i }, SPIRITS[p.ail].item);
      else if (p.thirsty) add({ t: 'plant', i }, 'can');
    });
    const closest = (list) => list.reduce((a, b) => {
      const pa = placeOf(s, a), pb = placeOf(s, b);
      return Math.hypot(pb.x - s.hero.x, pb.y - s.hero.y) < Math.hypot(pa.x - s.hero.x, pa.y - s.hero.y) ? b : a;
    });
    if (now.length) return closest(now);
    if (later.length) return closest([{ t: 'well' }, shoreNear(s.hero.x, s.hero.y)]);
    return { t: 'door' }; // не хватает вещей — за ними в домик
  }

  // ---------- Сохранение ----------

  // Проверка сохранённой игры: если что-то не так, лучше начать заново, чем сломаться посреди игры.
  function valid(s) {
    try {
      return s.v === 1 && s.day > 0 && s.plants.length === plots.length && Number.isFinite(s.hero.x + s.hero.y) &&
        s.plants.every((p) => p === null || (PLANTS.includes(p.kind) && p.stage >= 0 && p.stage <= BLOOM && (!p.ail || SPIRITS[p.ail]))) &&
        s.spirits.every((q) => SPIRITS[q.type] && spots[q.spot] && ['hidden', 'found', 'kind'].includes(q.state) && Array.isArray(q.trail)) &&
        s.bag.length <= BAG && s.bag.every((id) => ITEMS[id]) && s.water >= 0 && s.water <= CAN &&
        Object.keys(s.friends).every((t) => SPIRITS[t]) && ['water', 'cure', 'plant', 'spirits'].every((k) => s.done[k] >= 0) &&
        s.animals >= 0 && s.animals <= ANIMALS.length && Array.isArray(s.checked);
    } catch (e) { return false; }
  }

  const api = {
    MAP, W, H, BAG, CAN, BLOOM, ITEMS, SPIRITS, ORDER, PLANTS, ANIMALS, HOME, plots, spots, well, door, house,
    tile, walkable, free, clear, findPath, flood, nearestCell, placeOf, standFor, near, thingAt, shoreNear,
    newGame, nextDay, tasks, nature, interact, needs, nextGoal, valid, rng,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Glade = api;
})(this);
