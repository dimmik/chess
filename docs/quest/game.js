// «Бродилка»: меню, ходы, анимация, ввод, звук и сохранение. Правила — в quest.js, рисование — в draw.js.
(function () {
  'use strict';

  const Q = window.Quest, D = window.QuestDraw;
  const $ = (id) => document.getElementById(id);
  const SAVE = 'quest-save', PREFS = 'quest-prefs';
  const canvas = $('view');

  const LEGEND = {
    jump: 'вперёд на 3', again: 'ещё бросок', shield: 'щит от одной беды', star: 'награда',
    back: 'назад на 3', skip: 'пропуск хода', duel: 'испытание: нужно 4, 5 или 6',
    bridge: 'короткий путь вперёд', slide: 'назад по синей стрелке',
  };
  const FACES = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

  // ---------- Настройки ----------

  const prefs = Object.assign({ adv: 'princess', sound: true, seats: [{ hero: 0, kind: 'human' }, { hero: 1, kind: 'bot' }, { hero: 2, kind: 'off' }, { hero: 3, kind: 'off' }] }, load(PREFS) || {});
  if (!Q.byId(prefs.adv)) prefs.adv = 'princess';
  if (!Array.isArray(prefs.seats) || prefs.seats.length !== 4) prefs.seats = [{ hero: 0, kind: 'human' }, { hero: 1, kind: 'bot' }, { hero: 2, kind: 'off' }, { hero: 3, kind: 'off' }];
  prefs.seats = prefs.seats.map((s, i) => ({
    hero: Number.isInteger(s && s.hero) && s.hero >= 0 && s.hero < 6 ? s.hero : i,
    kind: ['human', 'bot', 'off'].includes(s && s.kind) && !(i < 2 && s.kind === 'off') ? s.kind : i === 0 ? 'human' : i === 1 ? 'bot' : 'off',
  }));
  // Герои не должны повторяться.
  prefs.seats.forEach((s, i) => { while (prefs.seats.slice(0, i).some((o) => o.hero === s.hero)) s.hero = (s.hero + 1) % 6; });

  function load(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function store(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* нет места — не страшно */ } }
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
    rattle: () => { for (let i = 0; i < 5; i++) tone(300 + Math.random() * 400, 0.04, 'square', 0.04, i * 0.08); },
    step: () => tone(520 + Math.random() * 60, 0.07, 'triangle', 0.1),
    good: () => [660, 880, 1100].forEach((f, i) => tone(f, 0.16, 'sine', 0.12, i * 0.08)),
    bad: () => tone(300, 0.35, 'sawtooth', 0.06, 0, 0.5),
    fly: () => tone(400, 0.5, 'sine', 0.1, 0, 2.2),
    fall: () => tone(800, 0.5, 'sine', 0.1, 0, 0.35),
    shield: () => [500, 750].forEach((f, i) => tone(f, 0.2, 'triangle', 0.12, i * 0.1)),
    duel: () => [220, 220, 330].forEach((f, i) => tone(f, 0.18, 'square', 0.05, i * 0.15)),
    win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.12, i * 0.13)),
  };

  // ---------- Состояние ----------

  let B = null, st = null;          // карта и партия
  let shown = [];                   // где фишки нарисованы: [{x, y, hop}]
  let choose = null;                // клетки развилки, которые светятся
  let busy = false;                 // идёт анимация хода
  let playing = false;              // открыта карта (не меню)
  let V = { rot: false, k: 1, ox: 0, oy: 0 }, dpr = 1;
  const parts = [];

  // Свои часы: стоят, пока открыто окно или вкладка спрятана. Все задержки и анимации идут по ним.
  let clock = 0, last = 0, paused = false;
  let waiters = [], tweens = [];
  const wait = (ms) => new Promise((res) => waiters.push({ at: clock + ms, res }));
  const tween = (ms, fn) => new Promise((res) => tweens.push({ start: clock, ms, fn, res }));
  function skipWaits() { for (const w of waiters) w.at = Math.min(w.at, clock); }

  // ---------- Экран ----------

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    // Размер — по самому canvas (его растягивает CSS), чтобы старая ширина после поворота не раздувала страницу.
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    const hud = $('hud').getBoundingClientRect(), panel = $('panel').getBoundingClientRect();
    let area = { x: 6, y: (hud.height ? hud.bottom : 50) + 4, w: w - 12, h: 0 };
    if (panel.height && panel.top > h * 0.5) area.h = panel.top - area.y - 2;
    else if (panel.width) { area.w = panel.left - 10; area.h = h - area.y - 6; }
    else area.h = h - area.y - 110;
    V = D.layout(area);
  }
  addEventListener('resize', () => { resize(); });

  function loop(now) {
    const dt = Math.min(50, now - (last || now));
    last = now;
    if (!paused && playing) {
      clock += dt;
      for (const t of tweens.slice()) {
        const k = Math.min(1, (clock - t.start) / t.ms);
        t.fn(k);
        if (k >= 1) { tweens.splice(tweens.indexOf(t), 1); t.res(); }
      }
      for (const w of waiters.slice()) if (w.at <= clock) { waiters.splice(waiters.indexOf(w), 1); w.res(); }
      for (let i = parts.length - 1; i >= 0; i--) {
        const s = parts[i];
        s.x += s.vx * dt / 1000; s.y += s.vy * dt / 1000; s.vy += (s.g || 0) * dt / 1000; s.life -= dt;
        if (s.life <= 0) parts.splice(i, 1);
      }
    }
    if (playing && B) D.frame(canvas, { B, st, V, dpr, t: clock / 1000, pos: shown, choose, parts });
    requestAnimationFrame(loop);
  }

  function burst(cell, kind) {
    const c = B.cells[cell], A = Q.byId(B.adv);
    const n = kind === 'win' ? 40 : 14;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = 120 + Math.random() * (kind === 'win' ? 380 : 200);
      parts.push({
        x: c.x, y: c.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, g: 380,
        life: 900 + Math.random() * 600, max: 1500, size: kind === 'coin' || (kind === 'win' && i % 4 === 0) ? 26 : 6 + Math.random() * 6,
        e: kind === 'coin' || (kind === 'win' && i % 4 === 0) ? A.coin : null,
        color: ['#ffd43b', '#ff6b6b', '#51cf66', '#4dabf7', '#cc5de8'][i % 5],
      });
    }
  }

  // ---------- Игроки, кубик, подсказки ----------

  const hero = (i) => Q.byId(st.adv).heroes[st.players[i].hero];
  const who = (i) => `${hero(i)[1]}${st.players[i].bot ? ' 🤖' : ''}`;

  function renderPlayers() {
    const A = Q.byId(st.adv);
    $('players').innerHTML = st.players.map((p, i) => `
      <div class="pl${i === st.turn && st.phase !== 'over' ? ' now' : ''}" style="--c:${D.PLAYER_COLORS[i]}">
        <span class="tok" style="background:${D.PLAYER_COLORS[i]}">${A.heroes[p.hero][0]}</span>
        ${p.bot ? '🤖' : ''}${p.stars ? `<small>${A.coin}${p.stars}</small>` : ''}${p.shield ? '<small>🛡️</small>' : ''}${p.skip ? '<small>💤</small>' : ''}
      </div>`).join('');
  }

  let lastFace = 6;
  function setDie(face, mode) {
    const die = $('die');
    if (face) lastFace = face; else face = lastFace;
    die.querySelectorAll('i').forEach((el, k) => el.classList.toggle('on', !!face && FACES[face].includes(k)));
    die.className = 'die ' + (mode || 'wait');
    die.style.borderColor = st ? D.PLAYER_COLORS[st.turn] : '#fff';
  }
  function say(text, i = st.turn) {
    $('msg-who').textContent = i >= 0 ? hero(i)[0] : '';
    $('msg-text').textContent = text;
  }

  function card(e, title, text, kind) {
    $('card-e').textContent = e; $('card-t').textContent = title; $('card-p').textContent = text || '';
    $('card').className = 'card on ' + (kind || '');
  }
  const hideCard = () => { $('card').className = 'card'; };

  // ---------- Ход ----------

  // Что дальше: ждать игрока или сходить за компьютер.
  function next() {
    turnTok++;
    renderPlayers();
    if (!st || st.phase === 'over') return;
    const p = st.players[st.turn];
    choose = null;
    if (st.phase === 'fork') {
      choose = B.cells[p.cell].next.slice();
      setDie(null, 'wait');
      if (p.bot) { say(`${who(st.turn)} выбирает дорогу…`); botMove(() => act('fork', Q.botChoice(B, st))); }
      else say('Коснись светящейся клетки: куда пойдём?');
      return;
    }
    if (st.phase === 'duel') {
      if (p.bot) { say(`${who(st.turn)}: испытание!`); setDie(null, 'wait'); botMove(() => act('duel')); }
      else { say('Испытание! Брось кубик: нужно 4, 5 или 6.'); setDie(null, 'ready'); }
      return;
    }
    hideCard();
    if (p.bot) { say(`${who(st.turn)} бросает кубик…`); setDie(null, 'wait'); botMove(() => act('roll')); }
    else { say(`${hero(st.turn)[1]}, бросай кубик!`); setDie(null, 'ready'); }
  }
  let turnTok = 0;
  async function botMove(fn) {
    const my = st, tok = ++turnTok;
    await wait(750);
    if (st === my && tok === turnTok && !busy) fn();
  }

  // Действие: бросок, испытание или выбор на развилке.
  async function act(kind, to) {
    if (busy || !st || st.phase === 'over') return;
    const my = st;
    busy = true;
    let ev;
    if (kind === 'fork') {
      choose = null;
      hideCard();
      ev = Q.choose(B, st, to);
    } else {
      const d = 1 + Math.floor(Math.random() * 6);
      $('die').className = 'die spin';
      sfx.rattle();
      for (let i = 0; i < 6; i++) { setDie(1 + Math.floor(Math.random() * 6), 'spin'); await wait(80); }
      if (st !== my) return;
      setDie(d, 'wait');
      hideCard();
      ev = kind === 'duel' ? Q.duel(B, st, d) : Q.roll(B, st, d);
      await wait(250);
    }
    if (st !== my) return;
    await play(ev, my);
    if (st !== my) return;
    busy = false;
    save();
    if (st.phase === 'over') finish();
    else next();
  }

  const pt = (id) => ({ x: B.cells[id].x, y: B.cells[id].y, hop: 0 });

  async function hop(i, to) {
    const a = { x: shown[i].x, y: shown[i].y }, b = pt(to);
    sfx.step();
    await tween(230, (t) => { shown[i] = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, hop: Math.sin(t * Math.PI) }; });
  }
  async function fly(i, from, to) {
    const a = B.cells[from], b = B.cells[to];
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, dx = b.x - a.x, dy = b.y - a.y;
    const c = { x: mx - dy * 0.35, y: my + dx * 0.35 };
    await tween(900, (t) => {
      const e = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t), u = 1 - e;
      shown[i] = { x: u * u * a.x + 2 * u * e * c.x + e * e * b.x, y: u * u * a.y + 2 * u * e * c.y + e * e * b.y, hop: Math.sin(t * Math.PI) * 0.6 };
    });
  }

  async function play(ev, my) {
    const A = Q.byId(st.adv);
    for (const e of ev) {
      if (st !== my) return;
      const i = e.p;
      switch (e.k) {
        case 'step': await hop(i, e.to); break;
        case 'cell': {
          const c = A.cells[e.type];
          const kind = Q.GOOD.includes(e.type) || e.type === 'bridge' ? 'good' : e.type === 'duel' ? 'duel' : 'bad';
          card(c[0], c[1], c[2], kind);
          renderPlayers();
          if (kind === 'good') { sfx.good(); burst(e.at, e.type === 'star' ? 'coin' : 'spark'); }
          else if (kind === 'duel') sfx.duel();
          else sfx.bad();
          if (e.type !== 'duel') await wait(st.players[i].bot ? 1500 : 1900);
          break;
        }
        case 'fly': {
          const up = B.cells[e.to].id > B.cells[e.from].id;
          (up ? sfx.fly : sfx.fall)();
          await fly(i, e.from, e.to);
          break;
        }
        case 'shield': card(A.cells.shield[0], `${A.cells.shield[1]} спасает!`, 'Беда обошла стороной.', 'good'); sfx.shield(); renderPlayers(); await wait(1500); break;
        case 'duelWin': card('🎉', 'Победа!', A.cells.duel[3], 'good'); sfx.good(); burst(st.players[i].cell, 'coin'); renderPlayers(); await wait(1700); break;
        case 'duelLose': card(A.cells.duel[0], 'Не вышло…', A.cells.duel[4], 'bad'); sfx.bad(); await wait(1700); break;
        case 'skipped': card('💤', `${who(i)} пропускает ход`, A.cells.skip[1], 'bad'); renderPlayers(); await wait(1400); break;
        case 'fork': card('🔀', 'Развилка!', A.fork, 'duel'); break;
        case 'win': {
          hideCard();
          sfx.win();
          burst(B.finish, 'win');
          await wait(350);
          burst(B.finish, 'win');
          await wait(900);
          break;
        }
        default: break;
      }
    }
    hideCard();
  }

  // ---------- Начало и конец ----------

  function show(id) {
    for (const o of ['menu', 'help', 'intro', 'pause', 'end']) $(o).hidden = o !== id;
    paused = !!id;
    const game = !!st && id !== 'menu';
    $('hud').hidden = !game; $('panel').hidden = !game;
    playing = game;
    if (!game) hideCard();
    resize();
  }

  function legend() {
    const A = Q.byId(st.adv), have = new Set(B.cells.map((c) => c.type));
    return Object.keys(LEGEND).filter((t) => have.has(t)).map((t) => `<b>${A.cells[t][0]}</b><span><b style="font-size:inherit">${A.cells[t][1]}</b> — ${LEGEND[t]}</span>`).join('') +
      `<b>${A.goal[0]}</b><span><b style="font-size:inherit">${A.goal[1]}</b> — цель!</span>`;
  }

  function begin(seats, adv) {
    const seed = 1 + Math.floor(Math.random() * 999999999);
    B = Q.generate(seed, adv);
    st = Q.newGame(B, seats);
    resetView();
    const A = Q.byId(adv);
    $('i-emoji').textContent = A.icon; $('i-title').textContent = A.title; $('i-story').textContent = A.story;
    $('i-legend').innerHTML = legend();
    save();
    show('intro');
  }
  function resetView() {
    waiters = []; tweens = []; parts.length = 0;
    busy = false; choose = null;
    shown = st.players.map((p) => pt(p.cell));
    renderPlayers();
    setDie(null, 'wait');
  }

  function finish() {
    const A = Q.byId(st.adv), w = st.winner;
    $('e-emoji').textContent = A.goal[0];
    $('e-title').textContent = A.win.replace('{name}', hero(w)[1]);
    const medals = ['🥇', '🥈', '🥉', '🎖️'];
    $('e-places').innerHTML = Q.places(B, st).map((i, k) => {
      const p = st.players[i];
      return `<div class="place" style="border-left:8px solid ${D.PLAYER_COLORS[i]}"><span>${medals[k]}</span><span>${A.heroes[p.hero][0]}</span>${A.heroes[p.hero][1]}${p.bot ? ' 🤖' : ''}<span style="margin-left:auto;font-size:18px">${p.stars ? A.coin + '×' + p.stars : ''}</span></div>`;
    }).join('');
    say(A.win.replace('{name}', hero(w)[1]), w);
    setDie(null, 'wait');
    renderPlayers();
    try { localStorage.removeItem(SAVE); } catch (e) { /* ничего */ }
    $('btn-continue').hidden = true;
    show('end');
  }

  function save() { if (st && st.phase !== 'over') store(SAVE, st); }

  // ---------- Меню ----------

  let menuAdv = prefs.adv;
  function renderMenu() {
    const A = Q.byId(menuAdv);
    $('advs').innerHTML = Q.ADVENTURES.map((a) => `<button class="adv${a.id === menuAdv ? ' on' : ''}" data-adv="${a.id}"><span>${a.icon}</span>${a.title}</button>`).join('') +
      '<button class="adv" data-adv="random"><span>🎲</span>Наугад</button>';
    $('adv-short').textContent = `${A.icon} ${A.short}`;
    $('seats').innerHTML = prefs.seats.map((s, i) => `
      <div class="seat${s.kind === 'off' ? ' off' : ''}">
        <button class="hero" data-hero="${i}" style="background:${D.PLAYER_COLORS[i]}" aria-label="Другой герой">${A.heroes[s.hero][0]}</button>
        <div class="seg">
          <button data-seat="${i}" data-kind="human" class="${s.kind === 'human' ? 'on' : ''}">🙂 ${A.heroes[s.hero][1]}</button>
          <button data-seat="${i}" data-kind="bot" class="${s.kind === 'bot' ? 'on' : ''}">🤖 Компьютер</button>
          <button data-seat="${i}" data-kind="off" class="${s.kind === 'off' ? 'on' : ''}" ${i < 2 ? 'disabled' : ''} title="Не играет" aria-label="Не играет">✖️</button>
        </div>
      </div>`).join('');
    $('opt-sound').checked = prefs.sound;
    const saved = load(SAVE);
    $('btn-continue').hidden = !Q.valid(saved) || saved.phase === 'over';
  }
  $('advs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-adv]');
    if (!b) return;
    let id = b.dataset.adv;
    if (id === 'random') {
      const others = Q.ADVENTURES.filter((a) => a.id !== menuAdv);
      id = others[Math.floor(Math.random() * others.length)].id;
      sfx.rattle();
    }
    menuAdv = prefs.adv = id;
    savePrefs();
    renderMenu();
  });
  $('seats').addEventListener('click', (e) => {
    const h = e.target.closest('[data-hero]');
    if (h) {
      const i = +h.dataset.hero, s = prefs.seats[i];
      do s.hero = (s.hero + 1) % 6; while (prefs.seats.some((o, j) => j !== i && o.hero === s.hero));
      if (s.kind === 'off') s.kind = 'human';
      sfx.step();
    }
    const b = e.target.closest('[data-kind]');
    if (b && !b.disabled) prefs.seats[+b.dataset.seat].kind = b.dataset.kind;
    savePrefs();
    renderMenu();
  });
  $('opt-sound').addEventListener('change', (e) => { prefs.sound = e.target.checked; savePrefs(); });
  $('btn-start').addEventListener('click', () => {
    const seats = prefs.seats.filter((s) => s.kind !== 'off').map((s) => ({ hero: s.hero, bot: s.kind === 'bot' }));
    begin(seats, menuAdv);
  });
  $('btn-continue').addEventListener('click', () => {
    const saved = load(SAVE), b = Q.valid(saved);
    if (!b) { renderMenu(); return; }
    B = b; st = saved;
    resetView();
    show(null);
    next();
  });
  $('btn-help').addEventListener('click', () => show('help'));
  $('btn-help-close').addEventListener('click', () => show('menu'));
  $('btn-go').addEventListener('click', () => { show(null); next(); });
  $('btn-pause').addEventListener('click', openPause);
  function openPause() {
    const A = Q.byId(st.adv);
    $('p-title').textContent = `${A.icon} ${A.title}`;
    $('p-legend').innerHTML = legend();
    show('pause');
  }
  $('btn-resume').addEventListener('click', () => show(null));
  $('btn-remap').addEventListener('click', () => begin(st.players.map((p) => ({ hero: p.hero, bot: p.bot })), st.adv));
  $('btn-menu').addEventListener('click', () => { save(); renderMenu(); show('menu'); });
  $('btn-again').addEventListener('click', () => begin(st.players.map((p) => ({ hero: p.hero, bot: p.bot })), st.adv));
  $('btn-end-menu').addEventListener('click', () => { st = null; renderMenu(); show('menu'); });

  // ---------- Ввод ----------

  function humanRoll() {
    if (!st || busy || paused || st.players[st.turn].bot) return;
    if (st.phase === 'roll') act('roll');
    else if (st.phase === 'duel') act('duel');
  }
  $('die').addEventListener('click', humanRoll);
  $('card').addEventListener('click', () => { if (busy) skipWaits(); });
  canvas.addEventListener('pointerdown', (e) => {
    if (!st || paused) return;
    if (busy) { skipWaits(); return; }
    if (st.phase !== 'fork' || st.players[st.turn].bot) return;
    const id = D.cellAt(B, V, e.clientX, e.clientY);
    if (choose && choose.includes(id)) act('fork', id);
  });
  addEventListener('keydown', (e) => {
    if (!st || !playing) return;
    if (e.key === 'Escape') { if (paused && !$('pause').hidden) show(null); else if (!paused) openPause(); return; }
    if (paused) return;
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (busy) skipWaits(); else humanRoll(); }
    if ((e.key === '1' || e.key === '2') && st.phase === 'fork' && !busy && !st.players[st.turn].bot) {
      const to = B.cells[st.players[st.turn].cell].next[+e.key - 1];
      if (to !== undefined) act('fork', to);
    }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && st) save(); });

  // Для проверок из браузера.
  window.__quest = { get st() { return st; }, get B() { return B; }, get busy() { return busy; }, get V() { return V; }, get paused() { return paused; }, refresh() { resetView(); next(); } };

  renderMenu();
  show('menu');
  requestAnimationFrame(loop);
})();
