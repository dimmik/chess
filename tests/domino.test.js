// «Домино»: правила, базар, «рыба», очки, подсказки, честность компьютера, сила уровней и раскладка на столе.
// Запуск: node tests/domino.test.js
const assert = require('assert');
const D = require('../docs/domino/domino.js');

// ---------- Кости и раздача ----------

assert.strictEqual(D.DECK.length, 28);
assert.strictEqual(new Set(D.DECK.map(D.id)).size, 28);
assert.strictEqual(D.pips(D.DECK), 168);

function conserved(st) {
  const all = [...st.hands[0], ...st.hands[1], ...st.bazaar];
  if (st.chain) for (const x of [st.chain.c, ...st.chain.L, ...st.chain.R]) all.push([x.a, x.b]);
  return all.length === 28 && new Set(all.map(D.id)).size === 28;
}

for (let seed = 1; seed <= 300; seed++) {
  const st = D.newMatch(seed, 'mid', 100);
  assert.strictEqual(st.hands[0].length, 7);
  assert.strictEqual(st.hands[1].length, 7);
  assert.strictEqual(st.bazaar.length, 14);
  assert.ok(conserved(st));
  // Начинает тот, у кого самый маленький дубль (0|0 — последним), и ходить можно только им.
  const ms = D.moves(st, st.turn);
  assert.strictEqual(ms.length, 1);
  const t = st.hands[st.turn][ms[0].i];
  assert.deepStrictEqual(t, st.must);
  const doubles = [0, 1].flatMap((p) => st.hands[p].filter((x) => x[0] === x[1]).map((x) => x[0]));
  if (doubles.length) {
    const want = [1, 2, 3, 4, 5, 6, 0].find((n) => doubles.includes(n));
    assert.deepStrictEqual(t, [want, want], `раздача ${seed}`);
  }
  assert.strictEqual(D.moves(st, 1 - st.turn).length, 0, 'не твой ход — ходов нет');
}
assert.strictEqual(JSON.stringify(D.newMatch(5)), JSON.stringify(D.newMatch(5)), 'одна и та же раздача');

// ---------- Ходы ----------

// Подготовить кон вручную.
function setup(h0, h1, bazaar, chain, turn = 0) {
  const st = D.newMatch(1, 'mid', 100);
  st.hands = [h0, h1]; st.bazaar = bazaar; st.chain = chain; st.turn = turn; st.must = null; st.lacks = [[], []];
  return st;
}
{
  const st = setup([[3, 5], [5, 5], [0, 1]], [[2, 2]], [[6, 6]], { c: { a: 3, b: 5, p: 1 }, L: [], R: [] });
  assert.deepStrictEqual(D.ends(st), [3, 5]);
  const ms = D.moves(st, 0);
  assert.deepStrictEqual(ms, [{ i: 0, side: 'L' }, { i: 0, side: 'R' }, { i: 1, side: 'R' }]);
  assert.strictEqual(D.play(st, 0, 2, 'L'), null, '0|1 к тройке не подходит');
  assert.strictEqual(D.play(st, 1, 0, 'L'), null, 'не его ход');
  const ev = D.play(st, 0, 1, 'R');
  assert.deepStrictEqual(ev.placed, { a: 5, b: 5, p: 0 });
  assert.deepStrictEqual(D.ends(st), [3, 5]);
  assert.strictEqual(st.turn, 1);
  // У второго нечем ходить: брать из базара можно, пропускать нельзя.
  assert.strictEqual(D.pass(st, 1), false);
  assert.deepStrictEqual(D.draw(st, 1), [6, 6]);
  assert.deepStrictEqual(st.lacks[1], [3, 5], 'взял из базара — значит, нет ни 3, ни 5');
  assert.strictEqual(D.draw(st, 1), null, 'базар пуст');
  assert.strictEqual(D.pass(st, 1), true);
  assert.strictEqual(st.turn, 0);
  // Поставить 3|5 влево: на левом конце будет 5.
  D.play(st, 0, 0, 'L');
  assert.deepStrictEqual(D.ends(st), [5, 5]);
  assert.deepStrictEqual(st.chain.L[0], { a: 3, b: 5, p: 0 });
}
{ // Нельзя брать из базара, если есть чем ходить.
  const st = setup([[1, 2]], [[4, 4]], [[6, 6]], { c: { a: 2, b: 3, p: 1 }, L: [], R: [] });
  assert.strictEqual(D.draw(st, 0), null);
  assert.strictEqual(st.bazaar.length, 1);
}
{ // Домино: выложил все — получает точки соперника.
  const st = setup([[3, 4]], [[6, 6], [0, 2]], [], { c: { a: 1, b: 3, p: 1 }, L: [], R: [] });
  st.scores = [10, 20];
  D.play(st, 0, 0, 'R');
  assert.strictEqual(st.phase, 'over');
  assert.deepStrictEqual([st.result.winner, st.result.how, st.result.points], [0, 'domino', 14]);
  assert.deepStrictEqual(st.scores, [24, 20]);
  assert.ok(D.next(st));
  assert.strictEqual(st.turn, 0, 'следующий кон начинает победитель');
  assert.strictEqual(st.must, null, 'и любой костью');
  assert.strictEqual(D.moves(st, 0).length, 7);
  assert.ok(conserved(st));
}
{ // Рыба: ходить не может никто — побеждает тот, у кого меньше точек.
  const st = setup([[0, 0], [1, 6]], [[2, 2], [5, 6]], [], { c: { a: 3, b: 4, p: 1 }, L: [], R: [{ a: 4, b: 3, p: 0 }] });
  st.turn = 0;
  // 0 нечем ходить, базар пуст → пропуск, и у второго тоже нечем → рыба.
  assert.ok(D.pass(st, 0));
  assert.strictEqual(st.phase, 'over');
  assert.deepStrictEqual([st.result.how, st.result.winner, st.result.points], ['fish', 0, 15]);
  // Равенство в рыбе — никто не получает очков.
  const s2 = setup([[0, 1]], [[0, 1]].map((t) => t), [], { c: { a: 3, b: 4, p: 1 }, L: [], R: [] });
  s2.hands[1] = [[1, 0]];
  D.pass(s2, 0);
  assert.strictEqual(s2.result.winner, -1);
  assert.deepStrictEqual(s2.scores, [0, 0]);
}
{ // Рыба сразу, как только концы закрыты: все кости с пятёркой на столе, хотя в базаре ещё есть кости.
  const chain = {
    c: { a: 5, b: 5, p: 1 },
    L: [{ a: 5, b: 1, p: 0 }, { a: 1, b: 0, p: 1 }, { a: 0, b: 5, p: 0 }],
    R: [{ a: 5, b: 2, p: 1 }, { a: 2, b: 3, p: 0 }, { a: 3, b: 5, p: 1 }, { a: 5, b: 4, p: 0 }, { a: 4, b: 6, p: 1 }],
  };
  const st = setup([[6, 5], [0, 0]], [[1, 1], [2, 2]], [[3, 3], [6, 6]], chain, 0);
  D.play(st, 0, 0, 'R');
  assert.deepStrictEqual(D.ends(st), [5, 5]);
  assert.strictEqual(st.phase, 'over', 'концы закрыты — кон кончился');
  assert.deepStrictEqual([st.result.how, st.result.winner, st.result.points, st.result.closed], ['fish', 0, 6, 5]);
  assert.strictEqual(st.bazaar.length, 2, 'базар не добирали');
}
{ // Партия до 50: как только кто-то набрал — конец.
  const st = setup([[3, 4]], [[6, 6], [6, 5]], [], { c: { a: 1, b: 3, p: 1 }, L: [], R: [] });
  st.target = 50; st.scores = [30, 45];
  D.play(st, 0, 0, 'R');
  assert.strictEqual(st.phase, 'match');
  assert.strictEqual(st.result.champion, 0);
  assert.strictEqual(D.next(st), false);
  // Один кон.
  const s1 = setup([[3, 4]], [[0, 1]], [], { c: { a: 1, b: 3, p: 1 }, L: [], R: [] });
  s1.target = 0;
  D.play(s1, 0, 0, 'R');
  assert.strictEqual(s1.phase, 'match');
}

// ---------- Подсказки ----------

{
  const st = D.newMatch(9, 'mid', 100);
  const c = D.counts(st, 0);
  // Каждое число есть на 7 костях; видно только свои 7.
  for (let n = 0; n <= 6; n++) assert.strictEqual(c[n], 7 - st.hands[0].filter((t) => D.has(t, n)).length);
  const v = D.view(st, 0);
  assert.strictEqual(v.unseen.length, 21);
  assert.ok(!('hands' in v) && !('bazaarTiles' in v));
  // Компьютер не видит чужие кости: в его «невидимых» есть все кости игрока.
  const vb = D.view(st, 1);
  for (const t of st.hands[0]) assert.ok(vb.unseen.some((u) => D.id(u) === D.id(t)));
}

// ---------- Полные партии ----------

{
  const r = D.rng(77);
  let rounds = 0, fishes = 0, lacksChecked = 0;
  for (let m = 0; m < 60; m++) {
    const diffs = [D.DIFFS[m % 3], D.DIFFS[(m + 1) % 3]];
    const st = D.newMatch(m + 1, 'mid', 100);
    let guard = 0;
    while (st.phase !== 'match' && guard++ < 5000) {
      if (st.phase === 'over') { D.next(st); rounds++; continue; }
      const p = st.turn;
      const before = st.moves;
      const ev = D.auto(st, p, diffs[p], r);
      assert.ok(ev.length >= 1);
      assert.ok(conserved(st), 'кости не теряются и не повторяются');
      assert.ok(st.moves - before <= 1);
      // Выводы «у соперника нет числа n» всегда верны.
      for (const q of [0, 1]) for (const n of st.lacks[q]) {
        assert.ok(!st.hands[q].some((t) => D.has(t, n)), `у игрока ${q} есть ${n}, хотя записано, что нет`);
        lacksChecked++;
      }
      if (st.phase !== 'play' && st.result.how === 'fish') {
        fishes++;
        const e = D.ends(st);
        assert.strictEqual(e[0], e[1], 'в рыбе на концах всегда одно число');
        assert.strictEqual(st.result.closed, e[0]);
      }
      // Пока кон идёт, к концам что-то ещё подходит — значит, из базара берут не впустую.
      if (st.phase === 'play' && st.chain) {
        const e = D.ends(st);
        assert.ok([...st.hands[0], ...st.hands[1], ...st.bazaar].some((t) => D.has(t, e[0]) || D.has(t, e[1])), 'кон идёт, хотя ходить некому');
      }
      assert.ok(D.valid(JSON.parse(JSON.stringify(st))), 'сохранение подходит');
    }
    assert.strictEqual(st.phase, 'match', `партия ${m} не закончилась`);
    assert.ok(Math.max(...st.scores) >= 100);
  }
  console.log(`60 партий до 100: ${rounds} конов, рыб ${fishes}, проверено выводов «нет числа»: ${lacksChecked}`);
  assert.ok(lacksChecked > 1000 && fishes > 5);
}

// ---------- Сила уровней ----------

function duel(d0, d1, rounds, seed) {
  const r = D.rng(seed);
  const w = [0, 0], pts = [0, 0];
  for (let k = 0; k < rounds; k++) {
    const st = D.newMatch(seed * 1000 + k, 'mid', 0);
    const flip = k % 2, diff = flip ? [d1, d0] : [d0, d1];
    while (st.phase === 'play') D.auto(st, st.turn, diff[st.turn], r);
    const res = st.result;
    if (res.winner >= 0) { w[res.winner ^ flip]++; pts[res.winner ^ flip] += res.points; }
  }
  return { w, pts };
}
{
  const a = duel('mid', 'easy', 600, 11), b = duel('hard', 'mid', 400, 12);
  console.log(`средний против лёгкого: коны ${a.w.join(':')}, очки ${a.pts.join(':')}; сильный против среднего: коны ${b.w.join(':')}, очки ${b.pts.join(':')}`);
  assert.ok(a.w[0] > a.w[1] * 1.3 && a.pts[0] > a.pts[1] * 1.5, 'средний заметно сильнее лёгкого');
  assert.ok(b.w[0] > b.w[1] * 1.3 && b.pts[0] > b.pts[1] * 1.5, 'сильный заметно сильнее среднего');
}
{ // Совет — один из разрешённых ходов.
  const st = D.newMatch(3, 'mid', 100);
  const r = D.rng(5);
  for (let k = 0; k < 40 && st.phase === 'play'; k++) {
    const p = st.turn, m = D.advise(st, p, r), ms = D.moves(st, p);
    if (ms.length) assert.ok(ms.some((x) => x.i === m.i && x.side === m.side));
    else assert.strictEqual(m, null);
    D.auto(st, p, 'mid', r);
  }
}

// ---------- Раскладка на столе ----------

{
  let maxRows = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const st = D.newMatch(seed, 'mid', 0);
    const r = D.rng(seed);
    while (st.phase === 'play') D.auto(st, st.turn, 'easy', r);
    for (const X of [3, 4, 6, 9]) {
      const L = D.layout(st.chain, X);
      assert.strictEqual(L.tiles.length, 1 + st.chain.L.length + st.chain.R.length);
      const rect = (t) => (t.h ? [t.cx - 1, t.cy - 0.5, t.cx + 1, t.cy + 0.5] : [t.cx - 0.5, t.cy - 1, t.cx + 0.5, t.cy + 1]);
      const all = [...L.tiles, L.ghost.L, L.ghost.R];
      for (let i = 0; i < all.length; i++) {
        const a = rect(all[i]);
        assert.ok(a[0] >= -X - 1 - 1e-9 && a[2] <= X + 1 + 1e-9, `кость за краем (X=${X})`);
        for (let j = i + 1; j < all.length; j++) {
          const b = rect(all[j]);
          const overlap = Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 1e-9 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 1e-9;
          assert.ok(!overlap, `кости ${i} и ${j} налезают (раздача ${seed}, X=${X})`);
        }
      }
      // Соседние кости касаются друг друга.
      for (const side of ['L', 'R']) {
        const arm = [L.tiles[0], ...L.tiles.filter((t) => t.k.startsWith(side))];
        for (let i = 1; i < arm.length; i++) {
          const a = rect(arm[i - 1]), b = rect(arm[i]);
          const gapX = Math.max(a[0], b[0]) - Math.min(a[2], b[2]), gapY = Math.max(a[1], b[1]) - Math.min(a[3], b[3]);
          assert.ok(gapX <= 1e-9 && gapY <= 1e-9, `разрыв в цепочке (раздача ${seed})`);
        }
      }
      maxRows = Math.max(maxRows, Math.round(L.box.y1 - L.box.y0));
    }
  }
  console.log('раскладка: самая высокая цепочка —', maxRows, 'единиц');
}

// ---------- Сохранения ----------

{
  const st = D.newMatch(4, 'hard', 50);
  D.auto(st, st.turn, 'mid');
  const back = JSON.parse(JSON.stringify(st));
  assert.ok(D.valid(back));
  const bad = [null, {}, { ...back, v: 2 }, { ...back, diff: 'god' }, { ...back, target: 7 }, { ...back, turn: 2 },
    { ...back, hands: [back.hands[0], []] }, { ...back, bazaar: [...back.bazaar, [0, 0]] }, { ...back, phase: 'nap' },
    { ...back, scores: [-1, 0] }, { ...back, lacks: [[9], []] },
    { ...back, chain: { ...back.chain, R: [{ a: 9, b: 1, p: 0 }] } }];
  for (const b of bad) assert.ok(!D.valid(b), JSON.stringify(b).slice(0, 60));
}

console.log('domino ok');
