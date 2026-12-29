// «Домино»: стол, рука, ходы компьютера, подсказки, окна, звук и сохранение.
(function () {
  'use strict';

  const D = window.Domino, DD = window.DominoDraw;
  const $ = (id) => document.getElementById(id);
  const SAVE = 'domino-save', PREFS = 'domino-prefs';
  const canvas = $('view');
  const WITH = ['пустышкой', 'единицей', 'двойкой', 'тройкой', 'четвёркой', 'пятёркой', 'шестёркой'];
  const NUM = ['пустышке', 'единице', 'двойке', 'тройке', 'четвёрке', 'пятёрке', 'шестёрке'];

  // ---------- Настройки ----------

  function load(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function store(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* не страшно */ } }
  const prefs = Object.assign({ diff: 'mid', target: 50, counts: true, colors: true, sound: true, stats: {} }, load(PREFS) || {});
  if (!D.DIFFS.includes(prefs.diff)) prefs.diff = 'mid';
  if (!D.TARGETS.includes(prefs.target)) prefs.target = 50;
  for (const k of ['counts', 'colors', 'sound']) prefs[k] = prefs[k] !== false;
  if (!prefs.stats || typeof prefs.stats !== 'object') prefs.stats = {};
  for (const d of D.DIFFS) {
    const s = prefs.stats[d];
    prefs.stats[d] = Array.isArray(s) && s.length === 2 && s.every((x) => Number.isInteger(x) && x >= 0) ? s : [0, 0];
  }
  const savePrefs = () => store(PREFS, prefs);

  // ---------- Звук ----------

  let ac = null;
  function tone(freq, dur, type = 'sine', vol = 0.15, delay = 0, slide = 0) {
    if (!prefs.sound) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
    } catch (e) { /* без звука */ }
  }
  const sfx = {
    clack: () => { tone(900, 0.05, 'square', 0.06); tone(420, 0.08, 'triangle', 0.1, 0.02); },
    draw: () => { tone(300, 0.08, 'triangle', 0.08); tone(380, 0.08, 'triangle', 0.08, 0.07); },
    pass: () => tone(330, 0.3, 'sine', 0.1, 0, 0.7),
    no: () => tone(200, 0.15, 'square', 0.05),
    win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.13, i * 0.12)),
    lose: () => [392, 330, 262].forEach((f, i) => tone(f, 0.25, 'sine', 0.1, i * 0.15)),
  };

  // ---------- Состояние ----------

  let st = null, busy = false, sel = null, tip = null, fly = null, shake = null;
  let area = { x: 0, y: 0, w: 300, h: 300 }, X = 4, cam = null, dpr = 1;
  const wait = (ms) => new Promise((res) => setTimeout(res, ms));
  const mine = () => st && st.phase === 'play' && st.turn === 0 && !busy;

  // ---------- Экран ----------

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    const r = $('table').getBoundingClientRect();
    area = { x: r.left + 4, y: r.top + 4, w: Math.max(60, r.width - 8), h: Math.max(60, r.height - 8) };
    const u0 = Math.max(16, Math.min(maxU(), area.w / 12, area.h / 6));
    X = Math.max(3, Math.floor(area.w / u0 / 2 - 1));
  }
  addEventListener('resize', () => { resize(); render(); });

  // Самая крупная кость на столе: на большом экране крупнее.
  const maxU = () => Math.max(40, Math.min(60, Math.min(innerWidth, innerHeight) / 14));
  function fit(L) {
    const box = { ...L.box };
    if (sel !== null) for (const g of Object.values(L.ghost)) {
      box.x0 = Math.min(box.x0, g.cx - 1); box.x1 = Math.max(box.x1, g.cx + 1);
      box.y0 = Math.min(box.y0, g.cy - 1); box.y1 = Math.max(box.y1, g.cy + 1);
    }
    const bw = box.x1 - box.x0 + 0.6, bh = box.y1 - box.y0 + 0.6;
    const u0 = Math.max(16, Math.min(maxU(), area.w / 12, area.h / 6));
    const u = Math.min(u0, area.w / bw, area.h / bh);
    return { u, x: area.x + area.w / 2 - ((box.x0 + box.x1) / 2) * u, y: area.y + area.h / 2 - ((box.y0 + box.y1) / 2) * u };
  }
  const scr = (c, t) => ({ x: c.x + t.cx * c.u, y: c.y + t.cy * c.u });

  function frame(now) {
    requestAnimationFrame(frame);
    const g = canvas.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    if (!st || $('game').hidden) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const L = D.layout(st.chain, X), want = fit(L);
    if (!cam) cam = want;
    for (const k of ['u', 'x', 'y']) cam[k] += (want[k] - cam[k]) * 0.18;
    const t = now / 1000;
    if (!st.chain) {
      g.fillStyle = 'rgba(255,255,255,.18)';
      g.font = `800 ${Math.round(Math.min(22, area.w / 16))}px Nunito, sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(st.turn === 0 ? 'Положи первую кость' : 'Сейчас начнёт компьютер', area.x + area.w / 2, area.y + area.h / 2);
    }
    for (const x of L.tiles) {
      let p = scr(cam, x);
      if (fly && fly.key === x.k) {
        const k = Math.min(1, (now - fly.start) / fly.dur), e = 1 - (1 - k) * (1 - k);
        p = { x: fly.from.x + (p.x - fly.from.x) * e, y: fly.from.y + (p.y - fly.from.y) * e };
        if (k >= 1) fly = null;
      }
      DD.tile(g, p.x, p.y, cam.u, x.h, x.n1, x.n2, { colored: prefs.colors });
    }
    // Куда можно положить выбранную кость.
    if (sel !== null && st.chain) {
      for (const m of D.moves(st, 0).filter((m) => m.i === sel)) {
        const gh = L.ghost[m.side], p = scr(cam, gh);
        DD.ghost(g, p.x, p.y, cam.u, gh.h, t);
      }
    }
  }

  // ---------- Рука, счёт, подсказки ----------

  function renderScore() {
    const tg = st.target ? `до ${st.target} · кон ${st.round + 1}` : 'один кон';
    $('score').innerHTML = `<span>🙂 <b>${st.scores[0]}</b> : <b>${st.scores[1]}</b> 🤖</span><small>${tg}</small>`;
  }
  function renderOpp() {
    const n = st.hands[1].length, size = n > 12 ? 11 : n > 8 ? 13 : 16;
    $('opp-tiles').innerHTML = Array.from({ length: n }, () => DD.back(size)).join('');
    const names = { easy: '🙂 лёгкий', mid: '🤔 средний', hard: '🧠 сильный' };
    $('opp-who').textContent = `🤖 ${names[st.diff]} · ${n}`;
  }
  function tileSize(n) {
    const w = innerWidth - 24, h = innerHeight;
    const cap = Math.max(46, Math.min(62, Math.floor(h / 13)));
    let s = Math.min(cap, Math.floor((w - 6 * n) / n), Math.floor(h / 15));
    if (s < 30) s = Math.min(cap, Math.floor((w - 6 * Math.ceil(n / 2)) / Math.ceil(n / 2)), Math.floor(h / 18));
    return Math.max(22, s);
  }
  function renderHand() {
    const h = st.hands[0], ms = st.phase === 'play' ? D.moves(st, 0) : [];
    const my = mine(), size = tileSize(h.length);
    $('hand').innerHTML = h.map((t, i) => {
      const can = ms.some((m) => m.i === i);
      const cls = ['tile', my && can ? 'can' : '', my && !can ? 'no' : '', sel === i ? 'sel' : '', tip && tip.i === i ? 'tip' : '', shake === i ? 'shake' : ''].join(' ');
      return `<button class="${cls}" data-i="${i}" aria-label="Кость ${t[0]} и ${t[1]}">${DD.svg(t[0], t[1], { size, colored: prefs.colors })}</button>`;
    }).join('');
  }
  function countsHtml(size) {
    return D.counts(st, 0).map((c, n) => `<span class="cnt${c ? '' : ' zero'}" title="Ещё не вышло костей с числом ${n}: ${c}">${DD.face(n, size, prefs.colors)}${c}</span>`).join('');
  }
  function renderCounts() {
    $('counts').hidden = !prefs.counts;
    if (prefs.counts) $('counts').innerHTML = countsHtml(Math.max(14, Math.min(24, Math.floor((innerWidth - 16) / 7 - 30))));
  }
  function renderBazaar() {
    const b = $('bazaar'), n = st.bazaar.length;
    const need = mine() && !D.canPlay(st, 0);
    b.className = 'bazaar' + (need ? ' need' : '') + (n ? '' : ' empty');
    $('pile').innerHTML = n ? DD.back(Math.min(15, 9 + n / 2)) : '';
    $('bazaar-n').textContent = need && !n ? '⏭️ Пропуск' : `Базар ${n}`;
  }
  function status() {
    if (!st || st.phase !== 'play') return;
    if (busy) return;
    if (st.turn !== 0) { say('🤖 Компьютер думает…'); return; }
    if (sel !== null) { say('Куда положить? Коснись светящегося места'); return; }
    if (st.must) { say(`Начинай! Положи дубль ${st.must[0]}|${st.must[1]}`); return; }
    if (D.canPlay(st, 0)) say(tip ? tipText() : 'Твой ход! Подходящие кости приподняты');
    else if (st.bazaar.length) say('Нечем ходить — возьми кость из базара 👉');
    else say('Ходить нечем, а базар пуст — нажми «Пропуск»');
  }
  function say(t) { $('msg').textContent = t; }
  function render() {
    if (!st) return;
    renderScore(); renderOpp(); renderHand(); renderCounts(); renderBazaar(); status();
  }

  function tipText() {
    const t = st.hands[0][tip.i];
    if (!t) return '';
    if (tip.side === 'C') return `Совет: начни с ${t[0]}|${t[1]}`;
    const e = D.ends(st)[tip.side === 'L' ? 0 : 1];
    return `Совет: положи ${t[0]}|${t[1]} к ${NUM[e]}`;
  }

  // ---------- Ходы ----------

  function keyOf(side) {
    if (side === 'C') return 'c';
    return side + (st.chain[side].length - 1);
  }

  function place(p, i, side, from) {
    const ev = D.play(st, p, i, side);
    if (!ev) return null;
    fly = { key: keyOf(side), from, start: performance.now(), dur: 380 };
    sel = null; tip = null;
    sfx.clack();
    return ev;
  }

  function onTile(i) {
    if (!mine()) { if (st && st.phase === 'play') say('Сейчас ходит компьютер — подожди'); return; }
    const ms = D.moves(st, 0).filter((m) => m.i === i);
    if (!ms.length) {
      sfx.no();
      say(D.canPlay(st, 0) ? 'Эта кость сюда не подходит' : st.bazaar.length ? 'Ни одна кость не подходит — возьми из базара 👉' : 'Ходить нечем — нажми «Пропуск»');
      shake = i; renderHand(); shake = null;
      return;
    }
    if (sel === i) { sel = null; render(); return; }
    let side = ms[0].side;
    if (ms.length > 1) {
      const e = D.ends(st);
      if (e[0] === e[1]) side = st.chain.L.length <= st.chain.R.length ? 'L' : 'R';
      else { sel = i; render(); return; }
    }
    humanPlay(i, side);
  }

  function handPoint(i) {
    const b = document.querySelector(`#hand [data-i="${i}"]`);
    if (!b) return { x: innerWidth / 2, y: innerHeight - 60 };
    const r = b.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  function humanPlay(i, side) {
    if (!place(0, i, side, handPoint(i))) return;
    afterMove();
  }

  async function botTurn() {
    if (!st || st.phase !== 'play' || st.turn !== 1 || busy) return;
    busy = true;
    const my = st;
    say('🤖 Компьютер думает…');
    render();
    await wait(650 + Math.random() * 350);
    while (st === my && st.phase === 'play' && st.turn === 1) {
      const m = D.botMove(st, 1, st.diff);
      if (m) {
        const r = $('opp-tiles').getBoundingClientRect();
        place(1, m.i, m.side, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
        break;
      }
      if (st.bazaar.length) {
        D.draw(st, 1);
        sfx.draw();
        say('🤖 Компьютеру нечем ходить — берёт из базара');
        renderOpp(); renderBazaar(); renderCounts();
        await wait(500);
      } else {
        D.pass(st, 1);
        sfx.pass();
        say('🤖 Компьютеру нечем ходить — пропускает ход');
        await wait(1100);
        break;
      }
    }
    if (st !== my) return;
    busy = false;
    afterMove();
  }

  function afterMove() {
    save();
    render();
    if (st.phase !== 'play') { busy = true; setTimeout(() => { busy = false; showEnd(); }, 900); return; }
    if (st.turn === 1) botTurn();
  }

  function onBazaar() {
    if (!mine() || D.canPlay(st, 0)) {
      if (mine()) { sfx.no(); say('Есть чем ходить — из базара брать нельзя'); }
      return;
    }
    if (st.bazaar.length) {
      const t = D.draw(st, 0);
      sfx.draw();
      render();
      say(D.canPlay(st, 0) ? `Из базара: ${t[0]}|${t[1]} — теперь есть чем ходить!` : `Из базара: ${t[0]}|${t[1]} — не подходит, бери ещё`);
      save();
    } else {
      D.pass(st, 0);
      sfx.pass();
      say('Ты пропускаешь ход');
      afterMove();
    }
  }

  // ---------- Окна ----------

  function show(id) {
    for (const o of ['menu', 'help', 'hint', 'pause', 'end']) $(o).hidden = o !== id;
    const game = !!st && id !== 'menu';
    $('game').hidden = !game;
    resize();
    if (game) render();
  }
  let helpBack = 'menu';

  function renderMenu() {
    $('logo').innerHTML = DD.svg(5, 2, { size: 18, colored: true });
    document.querySelectorAll('#diffs [data-diff]').forEach((b) => b.classList.toggle('on', b.dataset.diff === prefs.diff));
    document.querySelectorAll('#targets [data-target]').forEach((b) => b.classList.toggle('on', +b.dataset.target === prefs.target));
    $('opt-counts').checked = prefs.counts; $('opt-colors').checked = prefs.colors; $('opt-sound').checked = prefs.sound;
    const [w, l] = prefs.stats[prefs.diff];
    $('stats').textContent = w + l ? `С этим уровнем: побед ${w}, поражений ${l}` : '';
    const saved = load(SAVE);
    $('btn-continue').hidden = !(D.valid(saved) && saved.phase !== 'match');
  }

  function renderHint() {
    $('hint-counts').innerHTML = countsHtml(28);
    const v = D.view(st, 0);
    const tableIds = new Set(v.table.map(D.id)), mineIds = new Set(v.hand.map(D.id));
    let html = '';
    for (let a = 0; a <= 6; a++) {
      html += `<div class="chart-row"><span class="lbl">${DD.face(a, 22, prefs.colors)}</span>`;
      for (let b = a; b <= 6; b++) {
        const k = D.id([a, b]), cls = tableIds.has(k) ? 'table' : mineIds.has(k) ? 'mine' : 'out';
        html += `<span class="ch ${cls}" title="${a}|${b}">${DD.svg(a, b, { h: true, size: 17, colored: prefs.colors, sw: 3 })}</span>`;
      }
      html += '</div>';
    }
    $('chart').innerHTML = html;
    $('hint-opp').textContent = `У компьютера ${v.opp} ${plural(v.opp, 'кость', 'кости', 'костей')}, в базаре ${v.bazaar}.`;
    $('hint-lacks').innerHTML = v.oppLacks.length
      ? `🤖 У компьютера точно нет: <span class="faces">${v.oppLacks.slice().sort().map((n) => DD.face(n, 24, prefs.colors)).join('')}</span><br><small>Это видно: когда на концах были эти числа, он брал из базара или пропускал ход.</small>`
      : 'Каких чисел нет у компьютера, станет видно, когда он будет брать из базара или пропускать ход.';
    $('btn-advise').disabled = !mine();
    $('btn-advise').style.opacity = mine() ? 1 : 0.5;
  }
  const plural = (n, a, b, c) => (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? b : c);

  function showEnd() {
    const r = st.result;
    if (!r) return;
    const you = r.winner === 0, bot = r.winner === 1;
    let emoji, title, text;
    if (r.how === 'domino') {
      emoji = you ? '🎉' : '🤖';
      title = you ? 'Победа! Все твои кости на столе' : 'Компьютер выложил все кости';
      text = you ? `Ты получаешь ${r.points} ${plural(r.points, 'очко', 'очка', 'очков')} — столько точек осталось у компьютера.` : `Компьютер получает ${r.points} ${plural(r.points, 'очко', 'очка', 'очков')} — столько точек осталось у тебя.`;
    } else {
      emoji = '🐟';
      title = 'Рыба! Ходить больше некому';
      text = (r.closed !== undefined ? `Все кости с ${WITH[r.closed]} уже на столе, к концам ничего не подходит — базар можно не перебирать. ` : '') + `У тебя ${r.pips[0]} ${plural(r.pips[0], 'точка', 'точки', 'точек')}, у компьютера ${r.pips[1]}. ` +
        (you ? `Меньше у тебя — ты получаешь ${r.points} ${plural(r.points, 'очко', 'очка', 'очков')}.` : bot ? `Меньше у компьютера — он получает ${r.points} ${plural(r.points, 'очко', 'очка', 'очков')}.` : 'Поровну — очков никто не получает.');
    }
    const handHtml = (h) => (h.length ? h.map((t) => DD.svg(t[0], t[1], { h: true, size: 18, colored: prefs.colors })).join('') : '— пусто —');
    $('e-hands').innerHTML = `<div>🙂 У тебя осталось (${r.pips[0]}):<div class="ts">${handHtml(st.hands[0])}</div></div><div>🤖 У компьютера осталось (${r.pips[1]}):<div class="ts">${handHtml(st.hands[1])}</div></div>`;
    $('e-total').textContent = st.target ? `Счёт ${st.scores[0]} : ${st.scores[1]} (играем до ${st.target})` : '';
    if (r.match) {
      const c = r.champion;
      if (st.target) {
        emoji = c === 0 ? '🏆' : c === 1 ? '🤖' : '🤝';
        title = c === 0 ? 'Партия твоя! Ура!' : c === 1 ? 'Партию выиграл компьютер' : 'Ничья!';
        if (c >= 0) text += c === 0 ? ` Ты первым набираешь ${st.target} очков!` : ` Компьютер первым набрал ${st.target} очков.`;
      }
      if (!st.counted) {
        st.counted = true;
        if (c === 0) prefs.stats[st.diff][0]++; else if (c === 1) prefs.stats[st.diff][1]++;
        savePrefs();
        try { localStorage.removeItem(SAVE); } catch (e) { /* ничего */ }
      }
      $('btn-next').textContent = '🎲 Новая партия';
    } else $('btn-next').textContent = 'Следующий кон ▶️';
    (r.match ? (r.champion === 0 ? sfx.win : r.champion === 1 ? sfx.lose : sfx.pass) : you ? sfx.win : bot ? sfx.lose : sfx.pass)();
    $('e-emoji').textContent = emoji; $('e-title').textContent = title; $('e-text').textContent = text;
    show('end');
  }

  function save() { if (st && st.phase !== 'match') store(SAVE, st); }

  function start() {
    st = D.newMatch(1 + Math.floor(Math.random() * 2e9), prefs.diff, prefs.target);
    begin();
  }
  function begin() {
    busy = false; sel = null; tip = null; fly = null; cam = null;
    save();
    show(null);
    afterStart();
  }
  function afterStart() {
    render();
    if (st.phase === 'play' && st.turn === 1) botTurn();
    else if (st.phase !== 'play') showEnd();
  }

  // ---------- Кнопки ----------

  $('diffs').addEventListener('click', (e) => { const b = e.target.closest('[data-diff]'); if (b) { prefs.diff = b.dataset.diff; savePrefs(); renderMenu(); } });
  $('targets').addEventListener('click', (e) => { const b = e.target.closest('[data-target]'); if (b) { prefs.target = +b.dataset.target; savePrefs(); renderMenu(); } });
  $('opt-counts').addEventListener('change', (e) => { prefs.counts = e.target.checked; savePrefs(); });
  $('opt-colors').addEventListener('change', (e) => { prefs.colors = e.target.checked; savePrefs(); renderMenu(); });
  $('opt-sound').addEventListener('change', (e) => { prefs.sound = e.target.checked; savePrefs(); });
  $('btn-start').addEventListener('click', start);
  $('btn-continue').addEventListener('click', () => {
    const s = load(SAVE);
    if (!D.valid(s)) { renderMenu(); return; }
    st = s;
    busy = false; sel = null; tip = null; fly = null; cam = null;
    show(null);
    afterStart();
  });
  $('btn-help').addEventListener('click', () => { helpBack = 'menu'; show('help'); });
  $('btn-help2').addEventListener('click', () => { helpBack = 'pause'; show('help'); });
  $('btn-help-close').addEventListener('click', () => { if (helpBack === 'menu') { renderMenu(); show('menu'); } else show('pause'); });
  $('btn-pause').addEventListener('click', openPause);
  function openPause() {
    const names = { easy: 'лёгкий', mid: 'средний', hard: 'сильный' };
    $('p-info').textContent = `Компьютер: ${names[st.diff]}. ${st.target ? `Играем до ${st.target} очков, счёт ${st.scores[0]} : ${st.scores[1]}.` : 'Один кон.'}`;
    show('pause');
  }
  $('btn-resume').addEventListener('click', () => show(null));
  $('btn-menu').addEventListener('click', () => { save(); renderMenu(); show('menu'); });
  $('btn-hint').addEventListener('click', openHint);
  $('counts').addEventListener('click', openHint);
  function openHint() { if (!st) return; renderHint(); show('hint'); }
  $('btn-hint-close').addEventListener('click', () => show(null));
  $('btn-advise').addEventListener('click', () => {
    if (!mine()) return;
    tip = D.advise(st, 0);
    sel = null;
    show(null);
    if (!tip) say(st.bazaar.length ? 'Совет: ходить нечем — возьми кость из базара 👉' : 'Совет: ходить нечем — нажми «Пропуск»');
  });
  $('btn-next').addEventListener('click', () => {
    if (st.phase === 'match') { st = D.newMatch(1 + Math.floor(Math.random() * 2e9), prefs.diff, prefs.target); begin(); return; }
    D.next(st);
    begin();
  });
  $('btn-end-menu').addEventListener('click', () => { renderMenu(); show('menu'); });
  $('hand').addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) onTile(+b.dataset.i); });
  $('bazaar').addEventListener('click', onBazaar);
  canvas.addEventListener('pointerdown', (e) => {
    if (sel === null || !mine()) return;
    // Выбрана кость, которая подходит к обоим концам: кладём к ближнему светящемуся месту.
    const L = D.layout(st.chain, X), ms = D.moves(st, 0).filter((m) => m.i === sel);
    let best = null, bd = Infinity;
    for (const m of ms) {
      const p = scr(cam, L.ghost[m.side]), d = Math.hypot(p.x - e.clientX, p.y - e.clientY);
      if (d < bd) { bd = d; best = m; }
    }
    if (best) humanPlay(best.i, best.side);
  });
  addEventListener('keydown', (e) => {
    if (!st || $('game').hidden) return;
    const overlay = ['help', 'hint', 'pause', 'end'].find((o) => !$(o).hidden);
    if (e.key === 'Escape') { if (overlay === 'pause' || overlay === 'hint') show(null); else if (!overlay) openPause(); return; }
    if (overlay) return;
    if ((e.key === ' ' || e.key === 'Enter') && mine() && !D.canPlay(st, 0)) { e.preventDefault(); onBazaar(); }
    if (/^[1-9]$/.test(e.key)) onTile(+e.key - 1);
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

  // Для проверок из браузера.
  window.__domino = { get st() { return st; }, get busy() { return busy; }, get sel() { return sel; }, get tip() { return tip; }, get cam() { return cam; }, get X() { return X; } };

  renderMenu();
  show('menu');
  requestAnimationFrame(frame);
})();
