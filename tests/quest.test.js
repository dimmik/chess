// «Бродилка»: карты всегда правильные, каждая клетка делает своё, а партия всегда кончается.
// Запуск: node tests/quest.test.js
const assert = require('assert');
const Q = require('../docs/quest/quest.js');

// ---------- Приключения ----------

assert.strictEqual(Q.ADVENTURES.length, 6);
for (const A of Q.ADVENTURES) {
  assert.strictEqual(A.heroes.length, 6, A.id);
  for (const t of [...Q.GOOD, ...Q.BAD, 'bridge', 'slide']) assert.ok(A.cells[t] && A.cells[t].length >= 3, `${A.id}: ${t}`);
  assert.strictEqual(A.cells.duel.length, 5, `${A.id}: у испытания тексты победы и поражения`);
  assert.ok(A.title && A.story && A.win.includes('{name}') && A.goal.length === 2 && A.coin && A.fork && A.look.deco.length);
}

// ---------- Карты ----------

const SEEDS = 200;
for (const A of Q.ADVENTURES) {
  for (let seed = 1; seed <= SEEDS; seed++) {
    const B = Q.generate(seed, A.id);
    assert.deepStrictEqual(Q.problems(B), [], `${A.id} #${seed}`);
    assert.ok(B.main >= 36 && B.main <= 44, `${A.id} #${seed}: длина ${B.main}`);
    assert.ok(B.forks.length >= 1, `${A.id} #${seed}: нет развилки`);
    assert.ok(B.links.some((l) => l.kind === 'bridge') && B.links.some((l) => l.kind === 'slide'), `${A.id} #${seed}: нет моста или обрыва`);
    for (const f of B.forks) assert.ok(f.ids.length + 3 <= f.join - f.at, `${A.id} #${seed}: короткая дорога не короче`);
    // Нет двух плохих клеток подряд на основной дороге.
    for (let i = 1; i < B.main; i++) {
      assert.ok(!(Q.BAD.includes(B.cells[i].type) && Q.BAD.includes(B.cells[i - 1].type)), `${A.id} #${seed}: плохие подряд у ${i}`);
    }
    const count = (t) => B.cells.filter((c) => c.type === t).length;
    assert.ok(count('duel') >= 2, `${A.id} #${seed}: испытаний ${count('duel')}`);
    assert.ok(count('skip') <= 2, `${A.id} #${seed}: пропусков ${count('skip')}`);
    assert.ok(count('back') >= 1 && Q.GOOD.every((t) => count(t) >= 1), `${A.id} #${seed}: есть все виды клеток`);
  }
}
// Одно и то же число — одна и та же карта; разные — разные.
assert.strictEqual(JSON.stringify(Q.generate(77, 'egg')), JSON.stringify(Q.generate(77, 'egg')));
assert.notStrictEqual(JSON.stringify(Q.generate(77, 'egg').cells), JSON.stringify(Q.generate(78, 'egg').cells));

// ---------- Клетки по одной ----------

const B = Q.generate(5, 'princess');
const two = [{ hero: 0 }, { hero: 1 }];
// Поставить первого игрока перед клеткой x основной дороги.
function before(x, players = two) {
  const st = Q.newGame(B, players);
  const p = st.players[0];
  p.cell = x - 1;
  p.hist = Array.from({ length: x }, (_, i) => i);
  return st;
}
// Клетка нужного вида на основной дороге, не у развилки.
function findIn(type) {
  for (let seed = 1; seed < 300; seed++) {
    const b = Q.generate(seed, 'home');
    for (let i = 4; i < b.main - 1; i++) {
      if (b.cells[i].type === type && b.cells[i - 1].next.length === 1 && !b.forks.some((f) => i >= f.at && i <= f.join)) return { b, i };
    }
  }
  throw new Error('нет клетки ' + type);
}
function setup(type, players = two) {
  const { b, i } = findIn(type);
  const st = Q.newGame(b, players);
  st.players[0].cell = i - 1;
  st.players[0].hist = Array.from({ length: i }, (_, k) => k);
  return { b, i, st, p: st.players[0] };
}

{ // Вперёд на 3, без цепочек.
  const { b, i, st, p } = setup('jump');
  const ev = Q.roll(b, st, 1);
  let want = i; for (let k = 0; k < Q.JUMP; k++) want = b.cells[want].next[0];
  assert.strictEqual(p.cell, want);
  assert.ok(ev.some((e) => e.k === 'cell' && e.type === 'jump'));
  assert.strictEqual(ev.filter((e) => e.k === 'cell').length, 1, 'клетка после прыжка не срабатывает');
  assert.strictEqual(st.turn, 1);
}
{ // Назад на 3 по своим следам; щит спасает.
  const { b, i, st, p } = setup('back');
  Q.roll(b, st, 1);
  assert.strictEqual(p.cell, i - Q.BACK);
  assert.strictEqual(p.hist[p.hist.length - 1], p.cell);
  const s2 = setup('back');
  s2.p.shield = 1;
  const ev = Q.roll(s2.b, s2.st, 1);
  assert.strictEqual(s2.p.cell, s2.i);
  assert.strictEqual(s2.p.shield, 0);
  assert.ok(ev.some((e) => e.k === 'shield'));
}
{ // Ещё бросок: ход остаётся у того же игрока.
  const { b, st } = setup('again');
  const ev = Q.roll(b, st, 1);
  assert.strictEqual(st.turn, 0);
  assert.ok(ev.some((e) => e.k === 'again'));
}
{ // Пропуск хода.
  const three = [{ hero: 0 }, { hero: 1 }, { hero: 2 }];
  const { b, i, st, p } = setup('skip', three);
  Q.roll(b, st, 1);
  assert.ok(p.skip);
  assert.strictEqual(st.turn, 1);
  st.players[1].cell = 0; st.players[1].hist = [0];
  st.players[2].cell = 0; st.players[2].hist = [0];
  // Чтобы броски второго и третьего ничего не меняли в очереди, ставим их перед простыми клетками.
  const plain = (() => { for (let k = 1; k < b.main - 2; k++) if (!b.cells[k].type && b.cells[k - 1].next.length === 1) return k; })();
  for (const q of [1, 2]) { st.players[q].cell = plain - 1; st.players[q].hist = Array.from({ length: plain }, (_, k) => k); }
  Q.roll(b, st, 1);
  assert.strictEqual(st.turn, 2);
  st.players[2].cell = plain - 1; st.players[2].hist = Array.from({ length: plain }, (_, k) => k);
  const ev = Q.roll(b, st, 1);
  assert.ok(ev.some((e) => e.k === 'skipped' && e.p === 0));
  assert.strictEqual(st.turn, 1, 'первый пропустил ход');
  assert.ok(!p.skip);
  assert.strictEqual(p.cell, i);
}
{ // Щит и награда.
  const s = setup('shield');
  Q.roll(s.b, s.st, 1);
  assert.strictEqual(s.p.shield, 1);
  const t = setup('star');
  Q.roll(t.b, t.st, 1);
  assert.strictEqual(t.p.stars, 1);
}
{ // Мост вперёд и обрыв назад.
  for (const kind of ['bridge', 'slide']) {
    const { b, i, st, p } = setup(kind);
    const ev = Q.roll(b, st, 1);
    assert.strictEqual(p.cell, b.cells[i].to, kind);
    assert.ok(ev.some((e) => e.k === 'fly'));
    assert.strictEqual(p.hist[p.hist.length - 1], p.cell);
    if (kind === 'slide') {
      assert.ok(p.cell < i);
      assert.ok(!p.hist.slice(0, -1).includes(p.cell), 'после обрыва следы обрезаны');
    } else assert.ok(p.cell > i);
  }
  const s = setup('slide');
  s.p.shield = 1;
  Q.roll(s.b, s.st, 1);
  assert.strictEqual(s.p.cell, s.i, 'щит спасает от обрыва');
}
{ // Испытание: 4…6 — вперёд на 2 и награда; 1…3 — назад на 2.
  for (const d of [4, 5, 6]) {
    const { b, i, st, p } = setup('duel');
    Q.roll(b, st, 1);
    assert.strictEqual(st.phase, 'duel');
    assert.strictEqual(st.turn, 0);
    assert.deepStrictEqual(Q.roll(b, st, 3), [], 'в испытании обычный бросок не принимается');
    Q.duel(b, st, d);
    assert.strictEqual(p.cell, b.cells[b.cells[i].next[0]].next[0]);
    assert.strictEqual(p.stars, 1);
    assert.strictEqual(st.phase, 'roll');
    assert.strictEqual(st.turn, 1);
  }
  for (const d of [1, 2, 3]) {
    const { b, i, st, p } = setup('duel');
    Q.roll(b, st, 1);
    Q.duel(b, st, d);
    assert.strictEqual(p.cell, i - 2);
    assert.strictEqual(p.stars, 0);
    assert.strictEqual(st.turn, 1);
  }
}
{ // Развилка: игрок сам выбирает; неверный выбор не принимается.
  const f = B.forks[0];
  const st = before(f.at);
  const ev = Q.roll(B, st, 3);
  assert.strictEqual(st.phase, 'fork');
  assert.strictEqual(st.players[0].cell, f.at);
  assert.ok(ev.some((e) => e.k === 'fork'));
  assert.deepStrictEqual(Q.choose(B, st, 0), []);
  assert.deepStrictEqual(Q.roll(B, st, 2), []);
  const copy = JSON.parse(JSON.stringify(st));
  Q.choose(B, st, f.short);
  const h = st.players[0].hist;
  assert.strictEqual(h[h.indexOf(f.at) + 1], f.short, 'после развилки — короткая дорога');
  Q.choose(B, copy, f.main);
  assert.ok(copy.players[0].hist.includes(f.main));
  assert.ok(!copy.players[0].hist.includes(f.short));
}
{ // Финиш: точное число не нужно.
  const st = before(B.finish - 1);
  const ev = Q.roll(B, st, 6);
  assert.strictEqual(st.phase, 'over');
  assert.strictEqual(st.winner, 0);
  assert.ok(ev.some((e) => e.k === 'win'));
  assert.deepStrictEqual(Q.roll(B, st, 1), []);
  assert.strictEqual(Q.places(B, st)[0], 0);
}
{ // Неверный кубик.
  const st = Q.newGame(B, two);
  for (const d of [0, 7, 2.5, NaN, undefined]) assert.deepStrictEqual(Q.roll(B, st, d), []);
}

// ---------- Партии компьютеров ----------

{
  const rounds = [];
  let short = 0, long = 0, duels = 0;
  for (const A of Q.ADVENTURES) {
    for (let seed = 1; seed <= 60; seed++) {
      const b = Q.generate(seed * 31, A.id);
      for (const n of [1, 2, 3, 4]) {
        const players = Array.from({ length: n }, (_, i) => ({ hero: i, bot: true }));
        const { st } = Q.simulate(b, players, seed * 7 + n);
        assert.strictEqual(st.phase, 'over', `${A.id} #${seed}: ${n} игроков не доиграли`);
        assert.ok(st.winner >= 0 && st.players[st.winner].cell === b.finish);
        rounds.push(st.rolls / n);
        for (const p of st.players) {
          for (const f of b.forks) {
            if (p.hist.includes(f.short)) short++;
            if (p.hist.includes(f.main)) long++;
          }
        }
        duels += st.players.reduce((s, p) => s + p.stars, 0);
        // Сохранение подходит к карте.
        assert.ok(Q.valid(JSON.parse(JSON.stringify(st))));
      }
    }
  }
  const avg = rounds.reduce((a, b) => a + b, 0) / rounds.length;
  rounds.sort((a, b) => a - b);
  console.log(`бросков на игрока: в среднем ${avg.toFixed(1)}, 90% партий — до ${rounds[Math.floor(rounds.length * 0.9)].toFixed(1)}, самая долгая ${rounds[rounds.length - 1].toFixed(1)}`);
  assert.ok(avg > 5 && avg < 14, 'партия не слишком короткая и не слишком длинная');
  assert.ok(rounds[rounds.length - 1] < 40);
  assert.ok(short > 100 && long > 100, 'компьютер ходит обеими дорогами');
  assert.ok(duels > 100);
}

// ---------- Сохранения ----------

{
  const st = Q.newGame(B, two);
  Q.roll(B, st, 4);
  const back = JSON.parse(JSON.stringify(st));
  assert.ok(Q.valid(back));
  const bad = [
    null, {}, { v: 1 }, { ...back, adv: 'nope' }, { ...back, seed: 1.5 }, { ...back, phase: 'nap' }, { ...back, players: [] },
    { ...back, players: [{ ...back.players[0], cell: 999, hist: [999] }, back.players[1]] },
    { ...back, players: [{ ...back.players[0], hist: [0, 1] }, back.players[1]] },
    { ...back, players: [{ ...back.players[0], hero: 9 }, back.players[1]] },
    { ...back, turn: 5 }, { ...back, phase: 'fork' },
  ];
  for (const b of bad) assert.ok(!Q.valid(b), JSON.stringify(b).slice(0, 80));
}

console.log('quest ok');
