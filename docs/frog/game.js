// «Лягушонок»: игра — цикл, управление, окна, звук, сохранение. Правила — в frog.js, рисование — в draw.js.
(function () {
  'use strict';

  const F = window.Frog, Dr = window.FrogDraw;
  const $ = (id) => document.getElementById(id);
  const canvas = $('view');

  const RANDOM = { easy: '🐣 лёгкий', mid: '🦊 средний', hard: '🐲 трудный' };
  const AHEAD = 2;          // сколько уровней открыто после последнего пройденного
  const TICK = 1000 / 60;
  const TURN = 2.4;         // радиан в секунду — поворот стрелками
  const DEMO = { every: 0.75, look: 25, noise: 1 };

  // ---------- Сохранение ----------

  // done: { номер уровня: { stars, score } }
  const save = { done: {}, calm: false, sound: true, random: 'easy' };
  try {
    const s = JSON.parse(localStorage.getItem('frog-save') || '{}');
    if (s && typeof s === 'object') {
      if (s.done && typeof s.done === 'object') {
        for (const [k, v] of Object.entries(s.done)) {
          if (/^\d+$/.test(k) && Number(k) < F.LEVELS.length && v && v.stars >= 1 && v.stars <= 3) save.done[k] = { stars: v.stars | 0, score: Number(v.score) || 0 };
        }
      }
      if (typeof s.calm === 'boolean') save.calm = s.calm;
      if (typeof s.sound === 'boolean') save.sound = s.sound;
      if (RANDOM[s.random]) save.random = s.random;
    }
  } catch (e) { /* с начала */ }
  const store = () => { try { localStorage.setItem('frog-save', JSON.stringify(save)); } catch (e) { /* без сохранения */ } };
  const opened = (i) => i <= Math.max(-1, ...Object.keys(save.done).map(Number)) + AHEAD;

  // ---------- Состояние ----------

  let L = F.build(F.LEVELS[0]);
  let st = F.start(L);
  let cur = null;           // что играем: { index } или { seed, level }
  let mode = 'menu';        // menu, intro, play, pause, end, build, help
  let demo = null;          // бот играет сам: { r, wait }
  let demoUsed = false;
  let job = 0;
  let parts = [], texts = [];
  let kick = 0, mood = '', moodT = 0, blinkT = 3, dangerT = 0, endAt = 0;
  let last = 0, acc = 0, clock = 0;
  let V = null, dpr = 1;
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

  function burst(x, y, n, color, v = 3) {
    if (calmFx) n = Math.ceil(n / 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = v * (0.4 + Math.random());
      const max = 22 + Math.random() * 20;
      parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 3 + Math.random() * 4, life: max, max, color: Array.isArray(color) ? color[i % color.length] : color });
    }
  }
  function say(x, y, text, color = '#fff', size = 22) { texts.push({ x, y, text, color, size, life: 60, max: 60 }); }

  function react(ev) {
    if (ev.k === 'shoot') { kick = 1; tone(520, 260, 0.09, 'triangle', 0.08); }
    else if (ev.k === 'swap') tone(380, 520, 0.08, 'sine', 0.07);
    else if (ev.k === 'stick') tone(220, 160, 0.05, 'square', 0.03);
    else if (ev.k === 'pop') {
      let sx = 0, sy = 0;
      for (const b of ev.balls) { sx += b.x; sy += b.y; burst(b.x, b.y, 7, [Dr.BALLS[b.c].c, '#ffffff']); }
      sx /= ev.balls.length; sy /= ev.balls.length;
      const combo = Math.max(1, ev.combo);
      say(sx, sy, `+${ev.n * 10 * combo}`, '#fff', 20 + Math.min(10, ev.n));
      if (ev.combo >= 2) { say(sx, sy - 34, `Цепочка ×${ev.combo}!`, '#ffe066', 26); tone(660, 1320, 0.25, 'triangle', 0.1, 0.05); }
      const f = 520 * Math.pow(1.12, Math.min(8, combo - 1 + ev.n - 3));
      tone(f, f * 1.6, 0.16, 'sine', 0.12);
      mood = 'happy'; moodT = 0.7;
    } else if (ev.k === 'bonus') {
      const b = F.BONUS[ev.b];
      say(ev.x, ev.y - 20, `${b.icon} ${b.name}!`, '#fff3bf', 26);
      toast(`${b.icon} ${b.name}: ${b.text}`, 2400);
      [784, 988, 1175].forEach((q, i) => tone(q, q, 0.14, 'triangle', 0.09, i * 0.07));
    } else if (ev.k === 'boom') {
      burst(ev.x, ev.y, 26, ['#ffd43b', '#ff922b', '#f03e3e', '#ffffff'], 6);
      tone(180, 50, 0.4, 'sawtooth', 0.12);
    } else if (ev.k === 'win') {
      [523, 659, 784, 1047].forEach((q, i) => tone(q, q, 0.3, 'triangle', 0.12, i * 0.13));
      mood = 'happy'; moodT = 5;
      for (let i = 0; i < 4; i++) burst(L.frog.x, L.frog.y, 14, ['#ffd43b', '#69db7c', '#4dabf7', '#ff8787'], 7);
    } else if (ev.k === 'lose') {
      tone(400, 120, 0.6, 'sawtooth', 0.09);
      mood = 'sad'; moodT = 9;
    }
  }

  function showHud() {
    const left = F.remaining(st);
    $('h-bar').style.width = `${Math.round(100 * (1 - left / st.total))}%`;
    $('h-score').textContent = `⭐ ${st.score}`;
    const fx = [];
    for (const k of ['slow', 'stop', 'back', 'aim']) if (st.fx[k] > 0) fx.push(`${F.BONUS[k].icon} ${Math.ceil(st.fx[k])}`);
    if (st.ammo[0] === F.BOMB || st.ammo[1] === F.BOMB) fx.push(F.BONUS.bomb.icon);
    if (st.ammo[0] === F.RAINBOW || st.ammo[1] === F.RAINBOW) fx.push(F.BONUS.rainbow.icon);
    const html = fx.map((t) => `<span class="chip">${t}</span>`).join('');
    if ($('h-fx').innerHTML !== html) $('h-fx').innerHTML = html;
  }

  // ---------- Размер ----------

  function resize() {
    dpr = Math.min(2.5, window.devicePixelRatio || 1);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const hud = $('hud').getBoundingClientRect();
    V = Dr.layout(w, h, Math.ceil(hud.height || 50));
  }
  addEventListener('resize', resize);

  // ---------- Управление ----------

  const keys = new Set();
  let aiming = -1, swapping = -1;    // номер пальца, который целится / нажал на лягушонка

  function boardPoint(e) {
    const r = canvas.getBoundingClientRect();
    return Dr.toBoard(V, e.clientX - r.left, e.clientY - r.top);
  }
  const onFrog = (p) => Math.hypot(p.x - L.frog.x, p.y - L.frog.y) < F.FROG_R;
  function aimAt(p) {
    const a = Math.atan2(p.y - L.frog.y, p.x - L.frog.x);
    if (Number.isFinite(a)) st.aim = a;
  }
  const playing = () => mode === 'play' && !demo && !st.over;
  function fire() { if (playing()) F.shoot(L, st, st.aim); }
  function swapBalls() { if (playing()) F.swap(st); }

  canvas.addEventListener('pointerdown', (e) => {
    if (!playing()) return;
    e.preventDefault();
    unlock();
    if (e.pointerType === 'mouse' && e.button === 2) { swapBalls(); return; }
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (aiming >= 0 || swapping >= 0) return;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* палец уже убрали */ }
    const p = boardPoint(e);
    if (onFrog(p)) { swapping = e.pointerId; return; }
    aiming = e.pointerId;
    aimAt(p);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!playing()) return;
    if (e.pointerId === aiming) aimAt(boardPoint(e));
    else if (e.pointerType === 'mouse' && aiming < 0 && swapping < 0) {
      const p = boardPoint(e);
      if (!onFrog(p)) aimAt(p);
    }
  });
  canvas.addEventListener('pointerup', (e) => {
    if (e.pointerId === aiming) { aiming = -1; aimAt(boardPoint(e)); fire(); }
    else if (e.pointerId === swapping) { swapping = -1; if (onFrog(boardPoint(e))) swapBalls(); }
  });
  for (const ev of ['pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(ev, (e) => { if (e.pointerId === aiming) aiming = -1; if (e.pointerId === swapping) swapping = -1; });
  }
  addEventListener('contextmenu', (e) => { if (mode === 'play') e.preventDefault(); });
  const release = () => { keys.clear(); aiming = swapping = -1; };

  addEventListener('keydown', (e) => {
    if (e.target.closest('input')) { if (e.code === 'Enter' && e.target.id === 'seed') startRandom(); return; }
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (mode === 'play') pause(); else if (mode === 'pause') resume();
      return;
    }
    if (mode !== 'play') return;
    unlock();
    if (demo) { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); stopDemo(); } return; }
    if (['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(e.code)) { e.preventDefault(); keys.add(e.code); return; }
    if (e.repeat) return;
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'Enter' || e.code === 'KeyW') { e.preventDefault(); fire(); }
    else if (e.code === 'ArrowDown' || e.code === 'KeyS' || e.code === 'KeyX') { e.preventDefault(); swapBalls(); }
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', release);

  // ---------- Цикл ----------

  function tick() {
    const dt = F.DT;
    clock += dt;
    if (demo) {
      demo.wait -= dt;
      if (demo.wait <= 0 && st.cool <= 0 && !st.shots.length && !st.over) {
        const d = F.think(L, st, DEMO.look, demo.r);
        if (d) {
          if (d.swap) F.swap(st);
          F.shoot(L, st, d.angle + (demo.r() * 2 - 1) * DEMO.noise * Math.PI / 180);
          demo.wait = DEMO.every;
        }
      }
    } else if (!st.over) {
      const turn = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
      if (turn) st.aim += turn * TURN * dt;
    }
    F.step(L, st);
    for (const ev of st.ev) react(ev);
    for (const p of parts) { p.x += p.vx; p.y += p.vy; p.vx *= 0.95; p.vy *= 0.95; p.life--; }
    parts = parts.filter((p) => p.life > 0);
    for (const q of texts) q.life--;
    texts = texts.filter((q) => q.life > 0);
    kick = Math.max(0, kick - dt * 6);
    if (moodT > 0) { moodT -= dt; if (moodT <= 0) mood = st.over === 'lose' ? 'sad' : ''; }
    blinkT -= dt;
    if (blinkT < -0.15) blinkT = 2 + Math.random() * 3;
    // Шарики у самого лягушонка — тревожно тикает.
    if (!st.over && st.front > 0.85) {
      dangerT -= dt;
      if (dangerT <= 0) { tone(150, 120, 0.12, 'square', 0.05); dangerT = 0.9 - (st.front - 0.85) * 3; }
    }
  }

  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(100, now - last);
    last = now;
    if (!V) resize();
    if (mode === 'play') {
      acc += dt;
      while (acc >= TICK) { acc -= TICK; tick(); }
      showHud();
      if (st.over && !endAt) endAt = now + (st.over === 'win' ? 2200 : 1800);
      if (endAt && now > endAt) finish();
    } else if (mode === 'menu') {
      st.aim += dt * 0.0008;
      clock += dt / 1000;
    }
    const aimLine = mode === 'play' && !st.over ? F.trace(L, st, st.aim) : null;
    const long = st.fx.aim > 0;
    if (aimLine && !long) {
      // Без прицела — короткий пунктир, чтобы было видно, куда смотрит лягушонок.
      const d = Math.hypot(aimLine.x - L.frog.x, aimLine.y - L.frog.y), m = Math.min(d, 150);
      aimLine.x = L.frog.x + (aimLine.x - L.frog.x) * m / d; aimLine.y = L.frog.y + (aimLine.y - L.frog.y) * m / d;
    }
    Dr.frame(canvas, {
      L, st, V, dpr, t: clock, parts, texts, kick, aimLine, aimLong: long,
      mood, blink: blinkT < 0, calmFx,
    });
  }

  // ---------- Окна ----------

  const OVERLAYS = ['menu', 'help', 'intro', 'pause', 'end', 'build'];
  function show(id) {
    for (const k of OVERLAYS) $(k).hidden = k !== id;
    $('hud').hidden = !!id && id !== 'intro';
    $('btn-demo-stop').hidden = !!id || !demo;
    document.body.classList.toggle('demo-on', !id && !!demo);
    if (id) hideToast();
    resize();
  }

  function renderMenu() {
    const next = F.LEVELS.findIndex((_, i) => !save.done[i]);
    $('worlds').innerHTML = F.WORLDS.map((w) => '<div class="world">' + Dr.THEMES[w].name + '</div><div class="grid">' +
      F.LEVELS.map((lv, i) => {
        if (lv.world !== w) return '';
        const d = save.done[i], cls = ['lv'];
        if (d) cls.push('done'); else if (i === next) cls.push('next');
        const note = d ? '⭐'.repeat(d.stars) : opened(i) ? (lv.intro ? F.BONUS[lv.intro].icon : '') || '·' : '🔒';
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
    restart(false);
    // Новый бонус (или первый уровень) — сначала рассказать.
    const def = what.index !== undefined ? F.LEVELS[what.index] : null;
    if (what.index === 0) intro('🐸', 'Привет!', 'Коснись поля — лягушонок повернётся. Отпусти палец — он плюнет шариком. Собери три одного цвета! Коснись лягушонка — он поменяет шарик.');
    else if (def && def.intro) {
      const b = F.BONUS[def.intro];
      intro(b.icon, `Новый бонус: ${b.name}`, `Шарик с картинкой ${b.icon}: лопни его вместе с соседями — ${b.text}.`);
    } else go();
  }

  function intro(emoji, title, text) {
    mode = 'intro';
    $('i-emoji').textContent = emoji;
    $('i-title').textContent = title;
    $('i-text').textContent = text;
    show('intro');
  }

  function go() {
    mode = 'play';
    acc = 0;
    show(null);
    if (cur.seed !== undefined) toast(`🎲 Уровень №${cur.seed}: вперёд!`, 3000);
    else toast(F.LEVELS[cur.index].hint, 4500);
  }

  function restart(play = true) {
    st = F.start(L, { calm: save.calm });
    parts = []; texts = []; endAt = 0; acc = 0; kick = 0; mood = ''; moodT = 0;
    release();
    $('h-name').textContent = cur.seed !== undefined ? `🎲 №${cur.seed}` : `${cur.index + 1}. ${L.name}`;
    showHud();
    if (play) { mode = 'play'; show(null); }
  }

  const playLevel = (index) => begin(F.build(F.LEVELS[index]), { index });

  function pause() {
    if (mode !== 'play' || endAt) return;
    mode = 'pause';
    release();
    $('p-name').textContent = cur.seed !== undefined ? `🎲 Уровень №${cur.seed}` : `${cur.index + 1}. ${L.name}`;
    $('p-hint').textContent = cur.seed !== undefined ? `Случайный, ${RANDOM[cur.level]}` : F.LEVELS[cur.index].hint;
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
    const won = st.over === 'win', random = cur.seed !== undefined;
    const stars = won ? F.stars(st) : 0;
    mode = 'end';
    release();
    if (won && !demoUsed && !random) {
      const old = save.done[cur.index];
      save.done[cur.index] = { stars: Math.max(stars, old ? old.stars : 0), score: Math.max(st.score, old ? old.score : 0) };
      store();
    }
    const hasNext = random || (cur.index + 1 < F.LEVELS.length && opened(cur.index + 1));
    $('e-stars').textContent = won ? '⭐'.repeat(stars) + '☆'.repeat(3 - stars) : '';
    if (demoUsed) {
      $('e-emoji').textContent = '👀';
      $('e-title').textContent = won ? 'Вот так и играют!' : 'Даже у меня не вышло…';
      $('e-text').textContent = 'Теперь попробуй сам!';
      $('btn-again').textContent = '🎮 Сыграть самому';
    } else if (won) {
      const all = !random && cur.index === F.LEVELS.length - 1;
      $('e-emoji').textContent = all ? '🏆' : '🐸';
      $('e-title').textContent = all ? 'Все уровни пройдены!' : 'Ура! Все шарики лопнули!';
      $('e-text').textContent = `Очки: ${st.score}` + (stars === 3 ? ' · шарики даже близко не подобрались! 👏' : stars === 2 ? ' · Пройди так, чтобы шарики не подбирались близко, — будет три звёздочки.' : '');
      $('btn-again').textContent = '🔄 Ещё раз';
    } else {
      $('e-emoji').textContent = '😢';
      $('e-title').textContent = 'Шарики докатились';
      $('e-text').textContent = 'Ничего страшного! Попробуй ещё раз' + (save.calm ? '.' : ' — или включи в меню спокойный режим.');
      $('btn-again').textContent = '🔄 Ещё раз';
    }
    $('btn-next').hidden = !won || demoUsed || !hasNext;
    $('btn-next').textContent = random ? '🎲 Ещё уровень' : 'Следующий уровень ▶';
    show('end');
  }

  // ---------- Работа по кусочкам: страница не замирает ----------

  function background(work, done) {
    const id = ++job;
    (function slice() {
      if (id !== job) return;
      const res = work(30);
      if (res) done(res); else setTimeout(slice, 0);
    })();
  }

  function startRandom(seed, level = save.random) {
    unlock();
    if (seed === undefined) seed = parseInt($('seed').value.replace(/\D/g, ''), 10);
    if (!Number.isFinite(seed)) seed = 1 + Math.floor(Math.random() * 999999);
    seed = ((seed % 1000000) + 1000000) % 1000000;
    mode = 'build';
    $('b-title').textContent = `Готовлю уровень №${seed}…`;
    show('build');
    const maker = F.makeRandom(seed, level);
    background((ms) => maker.work(ms), (res) => {
      res.level.name = `Уровень №${seed}`;
      begin(res.level, { seed, level });
      history.replaceState(null, '', `#${level}-${seed}`);
    });
  }

  function startDemo() {
    demo = { r: F.rng(Date.now() & 0xffff), wait: 0.5 };
    demoUsed = true;
    restart();
    $('btn-demo-stop').hidden = false;
    document.body.classList.add('demo-on');
    toast('👀 Смотри, как играет лягушонок', 2500);
  }
  function stopDemo() {
    demo = null;
    document.body.classList.remove('demo-on');
    demoUsed = false;
    restart();
  }

  async function share() {
    const url = `${location.origin}${location.pathname}#${cur.level}-${cur.seed}`;
    const text = `Лягушонок, уровень №${cur.seed} (${RANDOM[cur.level]}) — сможешь пройти?`;
    try {
      if (navigator.share) await navigator.share({ title: 'Лягушонок', text, url });
      else { await navigator.clipboard.writeText(url); toast('Ссылка скопирована 📋'); }
    } catch (e) { /* передумали делиться */ }
  }

  // ---------- Кнопки ----------

  $('bonus-list').innerHTML = Object.values(F.BONUS).map((b) => `<b>${b.icon}</b><span><strong>${b.name}</strong> — ${b.text}</span>`).join('');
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
  $('btn-help').onclick = () => { mode = 'help'; show('help'); };
  $('btn-help-close').onclick = () => { mode = 'menu'; show('menu'); };
  $('btn-go').onclick = () => { unlock(); go(); };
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

  // Ссылка вида #mid-12345 открывает случайный уровень с этим номером.
  function fromHash() {
    const m = /^#(easy|mid|hard)-(\d{1,6})$/.exec(location.hash);
    if (m) startRandom(Number(m[2]), m[1]);
    return !!m;
  }
  addEventListener('hashchange', fromHash);

  resize();
  if (!fromHash()) openMenu();
  requestAnimationFrame((now) => { last = now; loop(now); });

  // Для проверки из консоли.
  window.FrogGame = {
    get level() { return L; }, get state() { return st; }, get mode() { return mode; }, get demo() { return demo; }, get view() { return V; },
    play: playLevel, random: startRandom, showDemo: startDemo, go,
    shoot(angle) { st.aim = angle; fire(); }, swap: swapBalls,
  };
})();
