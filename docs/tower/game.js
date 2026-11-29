// «Башня»: игра — цикл, управление, меню, сохранение. Правила — в engine.js, рисование — в draw.js.
(function () {
  'use strict';

  const E = window.Tower, LEVELS = window.TowerLevels, { frame } = window.TowerDraw, { Swipe, LEASH } = window.TowerTouch;
  const { LEFT, RIGHT, UP, DOOR, EV } = E;
  const $ = (id) => document.getElementById(id);
  const canvas = $('view');

  const WORLDS = [['garden', '🌳 Сад'], ['autumn', '🍂 Осень'], ['winter', '❄️ Зима'], ['swamp', '🍄 Болото'], ['storm', '⛈️ Гроза'], ['stars', '🌌 Звёзды']];
  const RANDOM = { easy: '🐣 лёгкая', mid: '🦊 средняя', hard: '🐲 трудная' };
  const AHEAD = 2;         // сколько башен открыто после последней пройденной
  const TICK = 1000 / 60;
  const JUMP_WAIT = 12;    // тактов: сколько помнить жест «вверх», сделанный ещё в воздухе
  const JUMP_HOLD = 14;    // тактов: прыжок жестом всегда полный, даже если палец сразу убрали

  // ---------- Сохранение ----------

  // done: { номер башни: { stars, total, time } }
  const save = { done: {}, calm: false, sound: true, random: 'easy' };
  try { Object.assign(save, JSON.parse(localStorage.getItem('tower-save') || '{}')); } catch (e) { /* с начала */ }
  const store = () => { try { localStorage.setItem('tower-save', JSON.stringify(save)); } catch (e) { /* без сохранения */ } };
  const opened = (i) => i <= Math.max(-1, ...Object.keys(save.done).map(Number)) + AHEAD;

  // ---------- Состояние ----------

  let L = E.build(LEVELS[0]);
  let s = E.start(L);
  let cur = null;          // что играем: { index } или { seed, level }
  let mode = 'menu';       // menu, play, pause, end, build
  let demo = null;         // показ прохождения: { list, i, left }
  let demoUsed = false;
  let job = 0;             // номер фоновой работы; меняется — и прежняя останавливается
  let prevX = s.x, prevY = s.y, camX = s.x, camY = 3, lit = 0, endAt = 0;
  let parts = [];
  let last = 0, acc = 0;
  const calmFx = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Звук ----------

  let audio = null;
  function unlock() {
    if (!save.sound) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
    } catch (e) { audio = null; }
  }
  function tone(f0, f1, dur, type = 'sine', vol = 0.12, delay = 0) {
    if (!audio || !save.sound) return;
    const t = audio.currentTime + delay, o = audio.createOscillator(), g = audio.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(audio.destination);
    o.start(t);
    o.stop(t + dur);
  }

  // ---------- Надписи и искры ----------

  let toastTimer = 0;
  function toast(text, ms = 2600) {
    $('toast').textContent = text;
    $('toast').classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('toast').classList.remove('on'), ms);
  }
  const hideToast = () => { clearTimeout(toastTimer); $('toast').classList.remove('on'); };

  function burst(x, y, n, color, opt = {}) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = (opt.v || 0.06) * (0.4 + Math.random());
      const max = 25 + Math.random() * 25;
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v + 0.03, r: (opt.r || 0.08) * (0.6 + Math.random() * 0.8), life: max, max, color: Array.isArray(color) ? color[i % color.length] : color, star: opt.star });
    }
  }

  function showHud() {
    $('h-hearts').textContent = save.calm ? '❤️ ∞' : '❤️'.repeat(s.hearts) + '🤍'.repeat(E.HEARTS - s.hearts);
    $('h-stars').textContent = `⭐ ${countStars()}/${L.stars.length}`;
  }
  const countStars = () => L.stars.reduce((n, q, i) => n + (s.stars >> i & 1), 0);

  function react(ev) {
    const x = s.x, y = s.y;
    if (ev & EV.JUMP) { tone(330, 620, 0.14, 'triangle', 0.1); burst(x, y, 3, '#ffffff', { v: 0.03 }); }
    if (ev & EV.SPRING) { tone(220, 1100, 0.32, 'triangle', 0.14); burst(x, y, 8, '#ffd43b'); }
    if (ev & EV.STAR) { tone(880, 1320, 0.12, 'sine', 0.12); tone(1320, 1760, 0.18, 'sine', 0.1, 0.09); burst(x, y + 0.8, 10, '#ffd43b', { star: true, r: 0.16 }); }
    if (ev & EV.STOMP) { tone(300, 90, 0.2, 'square', 0.07); burst(x, y, 14, ['#5b3fa8', '#9b83e0']); }
    if (ev & EV.CRUMBLE) tone(160, 80, 0.12, 'sawtooth', 0.04);
    if (ev & EV.DOOR) { tone(240, 480, 0.25, 'sine', 0.1); tone(480, 240, 0.3, 'sine', 0.08, 0.45); }
    if (ev & EV.LAMP) { tone(523, 523, 0.15, 'sine', 0.12); tone(784, 784, 0.3, 'sine', 0.12, 0.13); toast('🏮 Фонарик зажжён! Теперь начнёшь отсюда', 1800); burst(x, y + 1, 12, ['#ffe27a', '#ff9f1c']); }
    if (ev & EV.HIT) {
      tone(420, 110, 0.35, 'sawtooth', 0.09);
      burst(prevX, prevY + 0.6, 14, ['#ff6b6b', '#ffffff']);
      if (s.mode !== 'over') toast(s.lamp >= 0 ? 'Ой! Снова от фонарика 🏮' : 'Ой! Попробуем ещё раз', 1500);
    }
    if (ev & EV.WIN) {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.35, 'triangle', 0.12, i * 0.13));
      endAt = performance.now() + 3200;
    }
    if (ev & (EV.STAR | EV.HIT)) showHud();
  }

  // ---------- Управление ----------

  const keys = new Set();          // нажатые клавиши клавиатуры
  let swipe = null, finger = -1;   // жест ведущего пальца и номер этого пальца
  let doorPulse = 0;               // сколько тактов ещё «нажата» дверь
  let jumpWant = 0, jumpPulse = 0; // прыжок жестом: сколько тактов ждём приземления и сколько ещё «держим» прыжок
  const release = () => { keys.clear(); swipe = null; finger = -1; doorPulse = jumpWant = jumpPulse = 0; paintStick(); };

  const KEY = { ArrowLeft: LEFT, KeyA: LEFT, ArrowRight: RIGHT, KeyD: RIGHT, Space: UP, KeyZ: UP, ArrowUp: UP, KeyW: UP };
  addEventListener('keydown', (e) => {
    if (e.target.closest('input')) { if (e.code === 'Enter' && e.target.id === 'seed') startRandom(); return; }
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (mode === 'play') pause(); else if (mode === 'pause') resume();
      return;
    }
    if (mode !== 'play') return;
    unlock();
    if (demo && (KEY[e.code] || e.code === 'Enter')) { e.preventDefault(); stopDemo(); return; }
    if (e.code === 'Enter' || e.code === 'ArrowDown' || e.code === 'KeyS') { e.preventDefault(); if (!e.repeat) doorPulse = 4; return; }
    if (!KEY[e.code]) return;
    e.preventDefault();
    if (e.repeat) return;
    // ↑ у двери — войти, в остальных местах — прыжок.
    if ((e.code === 'ArrowUp' || e.code === 'KeyW') && E.doorNear(L, s) >= 0) doorPulse = 4;
    else keys.add(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', release);

  // Кружок под пальцем: видно, куда потянули.
  function paintStick() {
    const el = $('stick');
    el.hidden = !swipe;
    if (!swipe) return;
    el.style.transform = `translate(${swipe.ax}px, ${swipe.y}px)`;
    el.firstElementChild.style.transform = `translateX(${Math.max(-LEASH, Math.min(LEASH, swipe.x - swipe.ax))}px)`;
    el.classList.toggle('left', swipe.dir < 0);
    el.classList.toggle('right', swipe.dir > 0);
  }
  const jumpNow = () => { jumpWant = JUMP_WAIT; };
  // Тянуть можно в любом месте экрана. Второй палец, если он есть, — просто прыжок.
  canvas.addEventListener('pointerdown', (e) => {
    if (mode !== 'play' || demo || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    unlock();
    if (swipe) { jumpNow(); return; }
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* палец уже убрали */ }
    finger = e.pointerId;
    swipe = new Swipe(e.clientX, e.clientY, e.timeStamp);
    paintStick();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!swipe || e.pointerId !== finger) return;
    // Быстрый рывок браузер может отдать одним событием — разбираем все промежуточные точки.
    const points = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    for (const q of points.length ? points : [e]) if (swipe.move(q.clientX, q.clientY, q.timeStamp)) jumpNow();
    paintStick();
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(ev, (e) => {
      if (!swipe || e.pointerId !== finger) return;
      // Короткое касание у двери — войти.
      if (ev === 'pointerup' && swipe.tap(e.timeStamp) && E.doorNear(L, s) >= 0) doorPulse = 4;
      swipe = null;
      finger = -1;
      paintStick();
    });
  }
  $('btn-door').addEventListener('pointerdown', (e) => { e.preventDefault(); unlock(); doorPulse = 4; });
  addEventListener('contextmenu', (e) => { if (mode === 'play') e.preventDefault(); });
  addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') document.body.classList.add('touch'); }, true);
  if (window.matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');

  function readInput() {
    if (demo) {
      while (demo.i < demo.list.length && demo.left <= 0) { demo.i++; demo.left = demo.i < demo.list.length ? demo.list[demo.i][1] : 0; }
      if (demo.i >= demo.list.length) return 0;
      demo.left--;
      return demo.list[demo.i][0];
    }
    let b = 0;
    for (const k of keys) b |= KEY[k] || 0;
    if (swipe && swipe.dir) b |= swipe.dir > 0 ? RIGHT : LEFT;
    // Потянули вверх чуть раньше приземления — прыгнем, как только встанем.
    if (jumpWant > 0) {
      jumpWant--;
      if ((s.on !== E.AIR || s.coy > 0) && !(s.prev & UP)) { jumpPulse = JUMP_HOLD; jumpWant = 0; }
    }
    if (jumpPulse > 0) { jumpPulse--; b |= UP; }
    if (doorPulse > 0) { doorPulse--; b |= DOOR; }
    return b;
  }

  // ---------- Цикл ----------

  function tick() {
    prevX = s.x; prevY = s.y;
    E.step(L, s, readInput());
    if (s.ev) react(s.ev);
    for (const p of parts) { p.x += p.vx; p.y += p.vy; p.vy -= 0.003; p.life--; }
    parts = parts.filter((p) => p.life > 0);
    if (s.mode === 'win') {
      lit = Math.min(1, lit + 0.02);
      if (Math.random() < 0.25) burst(L.finish.x + Math.random() * 4 - 2, L.top + 2 + Math.random() * 3, 3, ['#ffd43b', '#ff6b6b', '#4dabf7', '#51cf66'], { star: true, r: 0.18, v: 0.1 });
    }
    // Камера: по кругу — вплотную за героем, по высоте — мягче.
    const dx = E.wrap(s.x - camX);
    camX = E.mod(camX + dx * (Math.abs(dx) > 3 && s.mode !== 'door' ? 0.12 : 0.3), E.N);
    const ty = (s.mode === 'win' ? L.top + 4.4 : s.y + 1.6);
    camY += (ty - camY) * (s.mode === 'win' ? 0.04 : 0.11);
  }

  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(100, now - last);
    last = now;
    if (mode === 'play') {
      acc += dt;
      while (acc >= TICK) { acc -= TICK; tick(); }
      $('btn-door').hidden = demo !== null || E.doorNear(L, s) < 0;
      if (s.mode === 'over' && !endAt) endAt = now + 700;
      if (endAt && now > endAt) finish();
    } else if (mode === 'menu') {
      // За меню башня медленно поворачивается.
      camX = E.mod(camX + dt * 0.0006, E.N);
      camY += (5 - camY) * 0.02;
    }
    const k = mode === 'play' ? acc / TICK : 1;
    frame(canvas, {
      L, s, t: Math.max(0, s.t - 1 + k), x: E.mod(prevX + E.wrap(s.x - prevX) * k, E.N), y: prevY + (s.y - prevY) * k,
      camX, camY, lit, parts, calmFx,
    });
  }

  // ---------- Окна ----------

  const OVERLAYS = ['menu', 'help', 'pause', 'end', 'build'];
  function show(id) {
    for (const k of OVERLAYS) $(k).hidden = k !== id;
    $('hud').hidden = !!id;
    $('btn-demo-stop').hidden = !!id || !demo;
    if (id) hideToast();
  }

  function renderMenu() {
    const next = LEVELS.findIndex((_, i) => !save.done[i]);
    $('worlds').innerHTML = WORLDS.map(([theme, title]) => '<div class="world">' + title + '</div><div class="grid">' +
      LEVELS.map((lv, i) => {
        if (lv.theme !== theme) return '';
        const d = save.done[i], cls = ['lv'];
        if (d) cls.push('done'); else if (i === next) cls.push('next');
        const note = d ? `⭐ ${d.stars}/${d.total}` : opened(i) ? E.WEATHER[lv.weather].icon : '🔒';
        return `<button class="${cls.join(' ')}" data-i="${i}" title="${lv.name}"${opened(i) ? '' : ' disabled'}>${i + 1}<small>${note}</small></button>`;
      }).join('') + '</div>').join('');
    document.querySelectorAll('#seg-random button').forEach((b) => b.classList.toggle('on', b.dataset.d === save.random));
    $('opt-calm').checked = save.calm;
    $('opt-sound').checked = save.sound;
  }

  function openMenu() {
    job++;
    mode = 'menu';
    demo = null;
    release();
    if (location.hash) history.replaceState(null, '', location.pathname);
    renderMenu();
    show('menu');
  }

  function begin(level, what) {
    job++;
    L = level;
    cur = what;
    demo = null;
    demoUsed = false;
    restart();
    if (what.index === 0 && document.body.classList.contains('touch')) toast('👆 Тяни палец вбок — Фитиль бежит, вверх — прыгает!', 6000);
    else toast(what.seed !== undefined ? `${E.WEATHER[L.weather].icon} ${L.name}: вверх!` : `${E.WEATHER[L.weather].icon} ${LEVELS[what.index].hint}`, 5000);
  }

  function restart() {
    s = E.start(L, { calm: save.calm });
    prevX = s.x; prevY = s.y; camX = s.x; camY = s.y + 1.6;
    parts = []; lit = 0; endAt = 0; acc = 0;
    release();
    mode = 'play';
    $('h-name').textContent = cur.seed !== undefined ? `🎲 №${cur.seed}` : `${cur.index + 1}. ${L.name}`;
    showHud();
    show(null);
  }

  const playLevel = (index) => begin(E.build(LEVELS[index]), { index });

  function pause() {
    if (mode !== 'play' || endAt) return;
    mode = 'pause';
    release();
    $('p-name').textContent = `${E.WEATHER[L.weather].icon} ${L.name}`;
    $('p-hint').textContent = cur.seed !== undefined ? `Случайная башня, ${RANDOM[cur.level]}` : LEVELS[cur.index].hint;
    $('btn-share').hidden = cur.seed === undefined;
    show('pause');
  }
  function resume() {
    if (mode !== 'pause') return;
    mode = 'play';
    acc = 0;
    show(null);
  }

  function finish() {
    endAt = 0;
    const won = s.mode === 'win', mine = won && !demoUsed, random = cur.seed !== undefined;
    const got = countStars(), total = L.stars.length, time = Math.round(s.t / 60);
    mode = 'end';
    release();
    if (mine && !random) {
      const old = save.done[cur.index];
      save.done[cur.index] = { stars: Math.max(got, old ? old.stars : 0), total, time: Math.min(time, old ? old.time : time) };
      store();
    }
    const hasNext = random || (cur.index + 1 < LEVELS.length && opened(cur.index + 1));
    if (demoUsed) {
      $('e-emoji').textContent = '👀';
      $('e-title').textContent = 'Вот так и проходят эту башню';
      $('e-text').textContent = 'Теперь попробуй сам — можно и по-своему!';
      $('btn-again').textContent = '🎮 Пройти самому';
    } else if (won) {
      const all = !random && LEVELS.every((_, i) => save.done[i]);
      $('e-emoji').textContent = all && cur.index === LEVELS.length - 1 ? '🏆' : '🏮';
      $('e-title').textContent = all && cur.index === LEVELS.length - 1 ? 'Все фонари горят!' : 'Фонарь горит!';
      $('e-text').textContent = `⭐ ${got} из ${total} · время ${Math.floor(time / 60)}:${String(time % 60).padStart(2, '0')}` +
        (s.hits ? '' : ' · без единого удара! 👏');
      $('btn-again').textContent = '🔄 Ещё раз';
    } else {
      $('e-emoji').textContent = '😿';
      $('e-title').textContent = 'Сердечки кончились';
      $('e-text').textContent = 'Ничего страшного! Попробуй ещё раз или включи в меню спокойный режим.';
      $('btn-again').textContent = '🔄 Ещё раз';
    }
    $('btn-next').hidden = !won || demoUsed || !hasNext;
    $('btn-next').textContent = random ? '🎲 Ещё одна башня' : 'Следующая башня ▶';
    show('end');
  }

  // ---------- Работа по кусочкам: страница не замирает ----------

  function background(work, done) {
    const id = ++job;
    (function slice() {
      if (id !== job) return;
      const res = work(25);
      if (res) done(res); else setTimeout(slice, 0);
    })();
  }

  function startRandom(seed, level = save.random) {
    unlock();
    if (seed === undefined) seed = parseInt($('seed').value.replace(/\D/g, ''), 10);
    if (!Number.isFinite(seed)) seed = 1 + Math.floor(Math.random() * 999999);
    seed = E.mod(seed, 1000000);
    mode = 'build';
    $('b-emoji').textContent = '🏗️';
    $('b-title').textContent = `Строю башню №${seed}…`;
    $('b-text').textContent = 'И проверяю, что до верха можно добраться.';
    show('build');
    const maker = E.makeRandom(seed, level);
    background((ms) => maker.work(ms), (res) => {
      begin(res.level, { seed, level });
      history.replaceState(null, '', `#${level}-${seed}`);
    });
  }

  function startDemo() {
    const level = L;
    mode = 'build';
    $('b-emoji').textContent = '🤔';
    $('b-title').textContent = 'Ищу путь наверх…';
    $('b-text').textContent = '';
    show('build');
    const solver = E.solver(level, { limit: 60000 });
    background((ms) => solver.work(ms), (res) => {
      if (!res.ok) { restart(); toast('Не получилось найти путь — попробуй сам!'); return; }
      demo = { list: res.inputs, i: 0, left: res.inputs[0][1] };
      demoUsed = true;
      restart();
      toast('👀 Смотри, как можно пройти', 2500);
    });
  }
  function stopDemo() {
    demo = null;
    demoUsed = false;
    restart();
  }

  async function share() {
    const url = `${location.origin}${location.pathname}#${cur.level}-${cur.seed}`;
    const text = `Башня №${cur.seed} (${RANDOM[cur.level]}) — сможешь зажечь фонарь?`;
    try {
      if (navigator.share) await navigator.share({ title: 'Башня', text, url });
      else { await navigator.clipboard.writeText(url); toast('Ссылка скопирована 📋'); }
    } catch (e) { /* передумали делиться */ }
  }

  // ---------- Кнопки ----------

  $('worlds').onclick = (e) => {
    const b = e.target.closest('[data-i]');
    if (b && !b.disabled) { unlock(); playLevel(Number(b.dataset.i)); }
  };
  $('seg-random').onclick = (e) => {
    const b = e.target.closest('[data-d]');
    if (b) { save.random = b.dataset.d; store(); renderMenu(); }
  };
  $('btn-random').onclick = () => startRandom();
  $('opt-calm').onchange = (e) => { save.calm = e.target.checked; store(); };
  $('opt-sound').onchange = (e) => { save.sound = e.target.checked; store(); unlock(); };
  $('btn-help').onclick = () => show('help');
  $('btn-help-close').onclick = () => show('menu');
  $('btn-pause').onclick = pause;
  $('btn-resume').onclick = resume;
  $('btn-restart').onclick = stopDemo;
  $('btn-demo').onclick = startDemo;
  $('btn-demo-stop').onclick = stopDemo;
  $('btn-share').onclick = share;
  $('btn-menu').onclick = openMenu;
  $('btn-end-menu').onclick = openMenu;
  $('btn-again').onclick = stopDemo;
  $('btn-next').onclick = () => {
    if (cur.seed !== undefined) startRandom(1 + Math.floor(Math.random() * 999999), cur.level);
    else playLevel(cur.index + 1);
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

  // Ссылка вида #mid-12345 открывает случайную башню с этим номером.
  function fromHash() {
    const m = /^#(easy|mid|hard)-(\d{1,6})$/.exec(location.hash);
    if (m) startRandom(Number(m[2]), m[1]);
    return !!m;
  }
  addEventListener('hashchange', fromHash);

  if (!fromHash()) openMenu();
  requestAnimationFrame((now) => { last = now; loop(now); });

  // Для проверки из консоли.
  window.TowerGame = {
    get level() { return L; }, get state() { return s; }, get mode() { return mode; }, get demo() { return demo; },
    play: playLevel, random: startRandom, showDemo: startDemo,
    jumpTo(x, y) { Object.assign(s, { x, y, vx: 0, vy: 0, on: E.AIR }); prevX = x; prevY = y; camX = x; camY = y + 1.6; },
  };
})();
