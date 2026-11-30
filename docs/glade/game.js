// «Поляна»: игра — ходьба, касания, рюкзак, окна, звук и сохранение.
// Правила — в glade.js, рисование — в draw.js.
(function () {
  'use strict';

  const G = window.Glade, D = window.GladeDraw;
  const $ = (id) => document.getElementById(id);
  const canvas = $('view');
  const SPEED = 3.5;       // клеток в секунду
  const HOLD = 220;        // мс: дольше — ведём пальцем, короче — касание
  const DRAG = 14;         // px: сдвинули дальше — тоже ведём

  // ---------- Состояние и сохранение ----------

  const opts = { sound: true };
  let s = null, fresh = false;
  try { Object.assign(opts, JSON.parse(localStorage.getItem('glade-opts') || '{}')); } catch (e) { /* по умолчанию */ }
  try { s = JSON.parse(localStorage.getItem('glade-save')); } catch (e) { s = null; }
  if (!G.valid(s)) { s = G.newGame(1 + Math.floor(Math.random() * 1e6)); fresh = true; }
  function store() {
    try {
      localStorage.setItem('glade-save', JSON.stringify(s));
      localStorage.setItem('glade-opts', JSON.stringify(opts));
    } catch (e) { /* без сохранения */ }
  }

  const hero = { x: s.hero.x, y: s.hero.y, face: 1, moving: false, act: 0, item: null };
  const guest = { x: 0, y: 0, tx: 0, ty: 0, face: 1, moving: false, act: 0 }; // ёжик внутри домика
  let path = [], goal = null;      // куда идём и что там сделать
  let press = null;                // палец: { id, x, y, t, drag, next }
  let cam = null, layout = null;
  let parts = [], gone = [], seen = new Set();
  let peek = null, mark = null, hint = null, need = null; // временные картинки: у каждой есть возраст
  let dusk = 0, busy = false;
  const keys = new Set();

  // ---------- Звук ----------

  let audio = null;
  function unlock() {
    if (!opts.sound) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
    } catch (e) { audio = null; }
  }
  function tone(f0, f1, dur, type = 'sine', vol = 0.1, delay = 0) {
    if (!audio || !opts.sound) return;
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
  const tune = (notes, step = 0.12, type = 'triangle') => notes.forEach((f, i) => tone(f, f, 0.32, type, 0.1, i * step));
  const SOUND = {
    water: () => { for (let i = 0; i < 6; i++) tone(900 + Math.random() * 500, 500, 0.09, 'sine', 0.05, i * 0.06); },
    fill: () => { for (let i = 0; i < 7; i++) tone(260 + i * 70, 330 + i * 80, 0.1, 'sine', 0.07, i * 0.06); },
    grow: () => tune([523, 659, 784], 0.08),
    bloom: () => tune([523, 659, 784, 1047, 1319], 0.1),
    cure: () => tune([440, 587, 740], 0.1),
    take: () => tone(440, 760, 0.12, 'triangle', 0.1),
    put: () => tone(620, 380, 0.12, 'triangle', 0.09),
    no: () => tone(300, 230, 0.18, 'triangle', 0.09),
    rustle: () => { for (let i = 0; i < 4; i++) tone(170 + Math.random() * 80, 120, 0.06, 'sawtooth', 0.03, i * 0.07); },
    found: () => { tone(500, 1000, 0.15, 'triangle', 0.1); tone(700, 1300, 0.18, 'triangle', 0.1, 0.16); },
    ran: () => { for (let i = 0; i < 5; i++) tone(600 + i * 90, 760 + i * 90, 0.07, 'square', 0.03, i * 0.08); },
    friend: () => tune([523, 659, 784, 659, 784, 1047], 0.13),
    door: () => tone(220, 330, 0.2, 'triangle', 0.1),
    night: () => tune([659, 587, 523, 440, 392], 0.28, 'sine'),
    morning: () => tune([392, 523, 659, 784], 0.14),
  };

  // ---------- Надписи и искры ----------

  let toastTimer = 0;
  function toast(text, ms = 3200) {
    $('toast').textContent = text;
    $('toast').classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('toast').classList.remove('on'), ms);
  }
  function burst(x, y, n, color, o = {}) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = (o.v || 1.4) * (0.3 + Math.random()), max = 0.6 + Math.random() * 0.6;
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (o.up || 0.8), g: o.g === undefined ? 2 : o.g, r: (o.r || 0.07) * (0.6 + Math.random() * 0.8), life: max, max, kind: o.kind, color: Array.isArray(color) ? color[i % color.length] : color });
    }
  }
  const ask = (item) => { need = { item, age: 0 }; };

  // ---------- Верх и низ экрана ----------

  let bagWas = [];
  function refresh() {
    const list = G.tasks(s);
    const chips = [`<span class="chip">☀️ День ${s.day}</span>`];
    if (list.all === 0) chips.push(`<span class="chip bed">🛏️ ${s.inside ? 'Пора спать!' : 'Пора домой!'}</span>`);
    else {
      for (const [k, icon, title] of [['spirits', '👻', 'Помочь духам'], ['cure', '🩹', 'Вылечить растения'], ['water', '💧', 'Полить'], ['plant', '🌰', 'Посадить']]) {
        const { done, total } = list[k];
        if (total) chips.push(`<span class="chip${done >= total ? ' ok' : ''}" title="${title}">${icon} ${done}/${total}</span>`);
      }
    }
    $('tasks').innerHTML = chips.join('');

    document.querySelectorAll('.slot').forEach((el, i) => {
      const id = s.bag[i];
      const key = id || '';
      if (el.dataset.id !== key) {
        el.dataset.id = key;
        el.classList.toggle('full', !!id);
        el.innerHTML = id ? '<canvas></canvas>' + (id === 'can' ? '<span class="water"><i></i></span>' : '') : '';
        el.title = id ? G.ITEMS[id].name : 'Пустое место в рюкзаке';
        el.setAttribute('aria-label', el.title);
        if (id) {
          D.picture(el.firstChild, 'item', id);
          if (!bagWas.includes(id)) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
        }
      }
      const water = el.querySelector('.water i');
      if (water) water.style.width = `${s.water / G.CAN * 100}%`;
    });
    bagWas = s.bag.slice();
  }

  // ---------- Дела ----------

  const needText = (r) => {
    const it = G.ITEMS[r.item];
    if (r.why === 'fill') return 'Чтобы набрать воды, возьми в домике лейку';
    if (r.why === 'plot') return 'Здесь можно что-нибудь посадить. Семена лежат в домике';
    if (r.why === 'spirit') return `${G.SPIRITS[r.type].name}: «${G.SPIRITS[r.type].sad}» Нужно взять в домике ${it.acc}`;
    if (r.why === 'cure') return `Растение ${G.SPIRITS[r.type].harm}. Возьми в домике ${it.acc}`;
    return `Растение хочет пить. Возьми в домике ${it.acc}`;
  };

  // Подошли к цели — делаем дело и показываем, что получилось.
  function act(q) {
    const before = q.t === 'spirit' ? { ...s.spirits[q.i] } : null;
    const at = s.inside ? { x: 0, y: 0 } : G.placeOf(s, q);
    const r = G.interact(s, q);
    hero.item = null;
    hint = null;
    const use = (item) => { hero.item = item; hero.act = 0.9; };
    if (!s.inside && at.x) hero.face = at.x >= hero.x ? 1 : -1;
    switch (r.ev) {
      case 'need': case 'dry':
        SOUND.no();
        if (r.ev === 'need') { ask(r.item); toast(needText(r)); } else { ask('can'); toast('Лейка пустая! Набери воды в пруду или в колодце 💧'); }
        break;
      case 'watered': {
        use('can');
        SOUND.water();
        burst(at.x, at.y - 0.5, 12, '#5cc3f2', { kind: 'drop', r: 0.06, v: 0.8 });
        if (r.grew) setTimeout(() => { (r.bloomed ? SOUND.bloom : SOUND.grow)(); burst(at.x, at.y - 0.5, r.bloomed ? 26 : 10, ['#ffd43b', '#ff8fab', '#ffffff', '#b79af0'], { g: 0.5 }); }, 450);
        if (r.bloomed) toast('Растение зацвело! 🌸');
        break;
      }
      case 'planted': use('seeds'); SOUND.take(); burst(at.x, at.y, 8, '#8a5f3c'); toast('Посадили! Теперь полей росток 💧'); break;
      case 'cured':
        use(G.SPIRITS[r.type].item);
        SOUND.cure();
        burst(at.x, at.y - 0.4, 22, ['#8fd14f', '#ffffff', '#ffe066'], { g: 0.3, v: 2 });
        toast('Растению стало хорошо! 💚', 1800);
        break;
      case 'happy': SOUND.take(); burst(at.x, at.y - 0.6, 4, '#ff6b8b', { kind: 'heart', r: 0.11, g: 0, up: 0.9, v: 0.4 }); break;
      case 'filled': use('can'); SOUND.fill(); burst(at.x, at.y - 0.2, 14, '#8fd8ff', { kind: 'drop' }); toast('Полная лейка! 💧', 1600); break;
      case 'full': toast('Лейка уже полная', 1500); break;
      case 'nobody':
        peek = { i: r.i, age: 0 };
        SOUND.rustle();
        burst(at.x, at.y - 0.3, 6, ['#8fd14f', '#5cb85c']);
        toast('Тут никого. Поищи следы возле больных растений 🐾', 2200);
        break;
      case 'ran': {
        peek = { i: r.i, age: 0 };
        SOUND.ran();
        const to = G.spots[r.to];
        gone.push({ type: s.spirits[r.k].type, x: at.x, y: at.y + 0.6, tx: at.x + (to.x + 0.5 - at.x) * 0.45, ty: at.y + 0.6 + (to.y - at.y) * 0.45, age: 0, max: 1.3 });
        toast('Ой, дух убежал! Иди по новым следам 🐾');
        break;
      }
      case 'found':
        peek = { i: q.i, age: 0 };
        SOUND.found();
        burst(at.x, at.y - 0.3, 16, ['#ffffff', D.COLOR[r.type][0]]);
        toast(`Нашли! Это ${G.SPIRITS[r.type].name}. «${G.SPIRITS[r.type].sad}»`, 4500);
        break;
      case 'helped': {
        const q2 = G.SPIRITS[r.type];
        use(q2.item);
        SOUND.friend();
        burst(before.x, before.y - 0.6, 22, ['#ff6b8b', '#ffd43b', '#ff9fb0'], { kind: 'heart', r: 0.12, g: 0.1, v: 1.6 });
        gone.push({ kind: true, type: r.type, x: before.x, y: before.y, age: 0, max: 2.6 });
        if (r.gift) {
          busy = true;
          setTimeout(() => {
            busy = false;
            story({ title: `${q2.name} теперь ${q2.kind}!`, pics: [['kind', r.type], ['gift', r.type]], text: [`«${q2.glad}»`, `🎁 Подарок: <b>${q2.gift}</b>. Он лежит на полке в домике.`], button: 'Ура! 💛' });
          }, 1300);
        } else toast(`${q2.name} снова подобрел${/а$/.test(q2.name) ? 'а' : ''}! 💛`);
        break;
      }
      case 'enter': SOUND.door(); enterHouse(); break;
      case 'exit': SOUND.door(); leaveHouse(); break;
      case 'taken': SOUND.take(); toast(`${G.ITEMS[r.item].name}: ${G.ITEMS[r.item].about}`, 2600); break;
      case 'put': SOUND.put(); break;
      case 'bagfull': SOUND.no(); toast('В рюкзаке только три места. Коснись вещи в рюкзаке, чтобы положить её на полку'); break;
      case 'gift': SOUND.grow(); toast(`${G.SPIRITS[r.type].gift} — подарок от друга: ${G.SPIRITS[r.type].kind}`); break;
      case 'early': SOUND.no(); toast('Спать ещё рано: на поляне остались дела. Посмотри наверху экрана'); break;
      case 'slept': night(r); break;
      default: break;
    }
    if (G.tasks(s).all === 0 && ['watered', 'cured', 'planted', 'helped'].includes(r.ev)) setTimeout(() => { if (!busy) toast('Все дела сделаны! Иди в домик спать 🛏️', 4500); }, 2200);
    refresh();
    store();
    return r;
  }

  function enterHouse() {
    path = []; goal = null; press = null; need = null; hint = null; parts = []; keys.clear();
    Object.assign(hero, { x: G.HOME.x, y: G.HOME.y, moving: false });
    guest.wide = null; // ёжик встанет на коврик, когда узнаем размер экрана
    if (G.tasks(s).all === 0) toast('Все дела сделаны! Коснись кроватки 🛏️', 4000);
    else if (!s.bag.length) toast('Коснись вещи на полке, чтобы взять её с собой', 4000);
  }
  function leaveHouse() {
    $('toast').classList.remove('on');
    path = []; goal = null; press = null; need = null; hint = null; parts = []; cam = null; keys.clear();
    Object.assign(hero, { x: G.HOME.x, y: G.HOME.y, moving: false, face: 1 });
  }

  // Что нового сегодня: у первого появления каждого духа — загадка.
  function morning(came = []) {
    const list = G.tasks(s), text = [], pics = came.map((id) => ['animal', id]);
    if (came.length) text.push(`🎉 На поляну пришли жить: <b>${came.map((id) => G.ANIMALS.find((a) => a.id === id).name).join(', ')}</b>!`);
    const newcomer = s.spirits.find((q) => !s.friends[q.type]);
    if (newcomer) text.push(`👀 На поляне кто-то новый: одно растение ${G.SPIRITS[newcomer.type].harm}. Кто же это? Ищи следы!`);
    else text.push('👻 Какие-то духи снова загрустили и вредят растениям. Найдём их и поможем!');
    const todo = [`духов: ${list.spirits.total}`, `вылечить: ${list.cure.total}`, `полить: ${list.water.total}`];
    if (list.plant.total) todo.push(`посадить: ${list.plant.total}`);
    text.push(`📋 Дела на сегодня — ${todo.join(', ')}.`);
    SOUND.morning();
    story({ title: `☀️ День ${s.day}`, pics, text, button: 'Вперёд!' });
  }

  function night(r) {
    busy = true;
    seen = new Set();
    SOUND.night();
    $('night').classList.add('on');
    setTimeout(() => {
      enterHouse();
      dusk = 0;
      $('toast').classList.remove('on');
      refresh();
      $('night').classList.remove('on');
      busy = false;
      morning(r.came);
    }, 2200);
  }

  // ---------- Окна ----------

  const OVERLAYS = ['story', 'menu', 'help', 'book', 'confirm'];
  let after = null;
  const blocked = () => busy || OVERLAYS.some((id) => !$(id).hidden);
  function show(id) {
    for (const k of OVERLAYS) $(k).hidden = k !== id;
    press = null;
    keys.clear();
    if (id) { path = []; goal = null; }
  }
  function story({ title, pics = [], text, button, then = null }) {
    $('st-title').textContent = title;
    $('st-pics').innerHTML = pics.map(() => '<canvas></canvas>').join('');
    $('st-text').innerHTML = text.map((p) => `<p>${p}</p>`).join('');
    $('btn-story').textContent = button;
    after = then;
    show('story');
    pics.forEach(([what, id], i) => D.picture($('st-pics').children[i], what, id, 1));
  }
  function openBook() {
    const next = G.ANIMALS[s.animals], now = G.nature(s);
    $('bk-life').textContent = next ? `Поляна оживает: ${Math.min(now, next.at)} из ${next.at}. Скоро придёт кто-то ещё!` : 'Поляна живая, все звери уже здесь!';
    $('bk-bar').style.width = `${next ? Math.min(100, now / next.at * 100) : 100}%`;
    $('bk-spirits').innerHTML = G.ORDER.map((t) => {
      const q = G.SPIRITS[t], n = s.friends[t];
      return n ? `<div class="card"><canvas></canvas>${q.kind}<small>помогли: ${n}</small></div>` : '<div class="card no"><canvas></canvas>???<small>ещё не знакомы</small></div>';
    }).join('');
    $('bk-animals').innerHTML = G.ANIMALS.map((a, i) => `<div class="card${i < s.animals ? '' : ' no'}"><canvas></canvas>${i < s.animals ? a.name : '???'}</div>`).join('');
    show('book');
    G.ORDER.forEach((t, i) => { if (s.friends[t]) D.picture($('bk-spirits').children[i].firstChild, 'kind', t, 1); });
    G.ANIMALS.forEach((a, i) => { if (i < s.animals) D.picture($('bk-animals').children[i].firstChild, 'animal', a.id, 1); });
  }

  // ---------- Подсказка ----------

  function showHint() {
    if (blocked()) return;
    unlock();
    const q = G.nextGoal(s);
    if (s.inside) {
      hint = { q, age: 0 };
      if (q.t === 'item') {
        if (s.bag.includes(q.id)) toast(`Эта вещь сейчас не нужна: ${G.ITEMS[q.id].name.toLowerCase()}. Коснись её в рюкзаке, чтобы положить на полку`);
        else toast(`Возьми с собой ${G.ITEMS[q.id].acc} — пригодится!`);
      } else toast(q.t === 'bed' ? 'Все дела сделаны. Коснись кроватки 🛏️' : 'Всё нужное взяли. Коснись двери и иди на поляну!');
      return;
    }
    const p = G.placeOf(s, q);
    hint = { q, x: p.x, y: p.y, age: 0 };
    toast({
      spot: 'Кажется, там кто-то прячется! 👀', spirit: 'Помоги этому духу 💛', well: 'Набери воды в лейку 💧', water: 'Набери воды в лейку 💧',
      door: G.tasks(s).all ? 'Загляни в домик: нужно взять другие вещи 🏠' : 'Все дела сделаны, пора домой 🏠',
      plant: s.plants[q.i] === null ? 'Здесь можно посадить семечко 🌰' : 'Помоги этому растению 🌱',
    }[q.t]);
  }

  // ---------- Управление ----------

  const world = (x, y) => ({ x: (x - canvas.clientWidth / 2) / cam.u + cam.x, y: (y - canvas.clientHeight / 2) / cam.u + cam.y });

  function walkTo(x, y) { path = G.findPath(hero.x, hero.y, x, y); }

  function tapOutside(x, y) {
    const p = world(x, y);
    // Зверя можно погладить взглядом: он обрадуется.
    const pet = D.animals(s, now / 1000).find((a) => Math.hypot(a.x - p.x, a.y - a.up - 0.3 - p.y) < 0.55);
    const q = G.thingAt(s, p.x, p.y);
    if (pet && !(q && q.t !== 'water')) {
      burst(pet.x, pet.y - pet.up - 0.6, 6, '#ff6b8b', { kind: 'heart', r: 0.11, g: 0, up: 1, v: 0.5 });
      SOUND.grow();
      return;
    }
    if (q) {
      if (G.near(s, q)) { path = []; goal = null; act(q); return; }
      const st = G.standFor(s, q);
      if (st) { goal = q; walkTo(st.x, st.y); }
      const c = G.placeOf(s, q);
      mark = { x: c.x, y: c.y, age: 0 };
    } else {
      goal = null;
      walkTo(p.x, p.y);
      mark = { x: p.x, y: p.y, age: 0 };
    }
  }

  function tapInside(x, y) {
    let best = null, bd = 1;
    for (const q of layout.things) {
      const d = Math.hypot(q.x - x, q.y - y) / q.r;
      if (d < bd) { bd = d; best = q; }
    }
    if (!best) return;
    guest.tx = Math.max(1, Math.min(layout.RW - 1, best.cx));
    if (best.q.t === 'exit' || best.q.t === 'bed') {
      // К двери и кроватке ёжик сначала подходит.
      if (best.q.t === 'bed' && G.tasks(s).all) { act(best.q); return; }
      busy = true;
      setTimeout(() => { busy = false; act(best.q); }, 450);
    } else act(best.q);
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (blocked() || (e.pointerType === 'mouse' && e.button !== 0) || press) return;
    e.preventDefault();
    unlock();
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* палец уже убрали */ }
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), drag: false, next: 0 };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!press || e.pointerId !== press.id) return;
    press.x = e.clientX;
    press.y = e.clientY;
    if (Math.hypot(press.x - press.x0, press.y - press.y0) > DRAG) press.drag = true;
  });
  canvas.addEventListener('pointerup', (e) => {
    if (!press || e.pointerId !== press.id) return;
    const p = press;
    press = null;
    if (blocked()) return;
    if (s.inside) { if (layout) tapInside(e.clientX, e.clientY); } else if (p.drag) { path = []; goal = null; } else if (cam) tapOutside(e.clientX, e.clientY);
  });
  for (const ev of ['pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(ev, (e) => { if (press && e.pointerId === press.id) { if (press.drag) path = []; press = null; } });
  }
  addEventListener('contextmenu', (e) => { if (e.target === canvas) e.preventDefault(); });

  const KEY = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
  addEventListener('keydown', (e) => {
    if (e.code === 'Escape') { if (!$('story').hidden || busy) return; show(blocked() ? null : 'menu'); syncMenu(); return; }
    if (blocked() || e.target.closest('button, a')) return;
    unlock();
    if (KEY[e.code]) { e.preventDefault(); if (!s.inside) { keys.add(e.code); path = []; goal = null; } return; }
    if (e.code === 'KeyH') { showHint(); return; }
    if (e.code !== 'Space' && e.code !== 'Enter' && e.code !== 'KeyE') return;
    e.preventDefault();
    if (e.repeat || s.inside) return;
    // Ближайшее из того, до чего можно дотянуться.
    const all = [...s.spirits.map((q, i) => (q.state === 'found' ? { t: 'spirit', i } : null)), ...G.plots.map((_, i) => ({ t: 'plant', i })),
      ...G.spots.map((_, i) => ({ t: 'spot', i })), { t: 'well' }, { t: 'door' }, G.shoreNear(hero.x, hero.y)].filter((q) => q && G.near(s, q));
    const dist = (q) => { const p = G.placeOf(s, q); return Math.hypot(p.x - hero.x, p.y - hero.y); };
    if (all.length) act(all.reduce((a, b) => (dist(b) < dist(a) ? b : a)));
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => { keys.clear(); press = null; });

  // ---------- Цикл ----------

  let now = 0, last = 0, saveAt = 0;

  function move(dt) {
    const wasX = hero.x, wasY = hero.y;
    if (press && !press.drag && now - press.t > HOLD) press.drag = true;
    if (press && press.drag && now > press.next) {
      // Идём туда, где палец. Камера едет за ёжиком, поэтому путь всё время уточняем.
      const p = world(press.x, press.y);
      goal = null;
      if (Math.hypot(p.x - hero.x, p.y - hero.y) > 0.35) walkTo(p.x, p.y); else path = [];
      press.next = now + 110;
    }
    let left = SPEED * dt;
    if (keys.size) {
      let dx = 0, dy = 0;
      for (const k of keys) { dx += KEY[k][0]; dy += KEY[k][1]; }
      const len = Math.hypot(dx, dy);
      if (len) {
        const nx = hero.x + dx / len * left, ny = hero.y + dy / len * left;
        if (G.free(nx, hero.y)) hero.x = nx;
        if (G.free(hero.x, ny)) hero.y = ny;
      }
    } else {
      while (path.length && left > 0) {
        const [x, y] = path[0], d = Math.hypot(x - hero.x, y - hero.y);
        if (d <= left) { hero.x = x; hero.y = y; left -= d; path.shift(); } else { hero.x += (x - hero.x) / d * left; hero.y += (y - hero.y) / d * left; left = 0; }
      }
    }
    const dx = hero.x - wasX, dy = hero.y - wasY;
    hero.moving = Math.hypot(dx, dy) > 0.001;
    if (Math.abs(dx) > 0.004) hero.face = dx > 0 ? 1 : -1;
    s.hero.x = hero.x;
    s.hero.y = hero.y;
    if (goal && !path.length && !hero.moving) {
      const q = goal;
      goal = null;
      if (G.near(s, q)) act(q);
    }
  }

  const aged = (o, dt, max) => { if (!o) return null; o.age += dt; return o.age > max ? null : o; };

  function loop(ms) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (ms - last) / 1000);
    last = ms;
    now = performance.now();
    const t = now / 1000, w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; p.life -= dt; }
    parts = parts.filter((p) => p.life > 0);
    for (const g of gone) g.age += dt;
    gone = gone.filter((g) => g.age < g.max);
    peek = aged(peek, dt, 0.6);
    mark = aged(mark, dt, 0.6);
    need = aged(need, dt, 3.2);
    hint = aged(hint, dt, 7);
    hero.act = Math.max(0, hero.act - dt);
    if (!hero.act) hero.item = null;

    if (s.inside) {
      const bag = document.querySelector('.bag').getBoundingClientRect();
      const side = bag.height > bag.width; // на широком невысоком экране рюкзак справа
      layout = D.room(w, h, side ? { top: 50, bottom: 8, right: w - bag.left + 8 } : { top: 92, bottom: h - bag.top + 10, right: 0 });
      if (guest.wide !== layout.wide) { guest.x = guest.tx = layout.home.x; guest.wide = layout.wide; }
      guest.y = layout.home.y;
      const d = guest.tx - guest.x;
      guest.moving = Math.abs(d) > 0.05;
      if (guest.moving) { guest.face = d > 0 ? 1 : -1; guest.x += Math.sign(d) * Math.min(Math.abs(d), dt * 7); }
      D.inside(canvas, { s, t, layout, hero: guest, parts, need: need && need.item, glowId: hint && hint.q.t === 'item' ? hint.q.id : null, ready: G.tasks(s).all === 0 });
      return;
    }
    if (!blocked()) move(dt);
    const to = D.camera(w, h, hero.x, hero.y);
    if (!cam || cam.u !== to.u) cam = to;
    else { const k = 1 - Math.exp(-dt * 7); cam.x += (to.x - cam.x) * k; cam.y += (to.y - cam.y) * k; }
    const list = G.tasks(s), done = ['spirits', 'cure', 'water', 'plant'].reduce((n, k) => n + list[k].done, 0);
    const want = list.all === 0 ? 1 : Math.max(0, done / (done + list.all) - 0.4) * 1.1;
    dusk += (want - dusk) * Math.min(1, dt * 0.8);
    if (hint) { const p = G.placeOf(s, hint.q); hint.x = p.x; hint.y = p.y; }
    D.glade(canvas, { s, t, cam, hero, parts, seen, hint, mark, dusk, gone, peek, need: need && need.item });
    if (now > saveAt) { saveAt = now + 4000; store(); }
  }

  // ---------- Кнопки ----------

  function syncMenu() { $('btn-sound').textContent = opts.sound ? '🔊 Звук включён' : '🔇 Звук выключен'; }
  $('btn-story').onclick = () => { unlock(); show(null); const f = after; after = null; if (f) f(); };
  $('btn-hint').onclick = showHint;
  $('btn-menu').onclick = () => { if (!busy && $('story').hidden) { syncMenu(); show('menu'); } };
  $('btn-resume').onclick = () => show(null);
  $('btn-book').onclick = openBook;
  $('btn-book-close').onclick = () => show(null);
  $('btn-help').onclick = () => show('help');
  $('btn-help-close').onclick = () => show(null);
  $('btn-sound').onclick = () => { opts.sound = !opts.sound; unlock(); syncMenu(); store(); };
  $('btn-new').onclick = () => show('confirm');
  $('btn-no').onclick = () => show(null);
  $('btn-yes').onclick = () => {
    s = G.newGame(1 + Math.floor(Math.random() * 1e6));
    seen = new Set(); gone = []; dusk = 0;
    show(null);
    enterHouse();
    refresh();
    store();
    intro();
  };
  document.querySelectorAll('.slot').forEach((el) => {
    el.onclick = () => {
      const id = el.dataset.id;
      if (blocked() || !id) return;
      unlock();
      if (s.inside) act({ t: 'item', id });
      else toast(`${G.ITEMS[id].name}: ${G.ITEMS[id].about}${id === 'can' ? ` Воды осталось на ${s.water} из ${G.CAN}.` : ''}`);
    };
  });
  addEventListener('pagehide', store);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { store(); keys.clear(); press = null; } });

  function intro() {
    story({
      title: '🌿 Поляна', pics: [['sad', 'dry'], ['item', 'can']], button: 'Помочь поляне!', then: morning,
      text: ['Ёжик Тимка заботится о лесной поляне. Но здесь завелись грустные духи: им плохо, и поэтому они вредят растениям.',
        'Возьми в домике нужные вещи, полей растения и найди духов по следам. Поможешь духу, и он станет другом!',
        '👆 <b>Веди пальцем</b> — Тимка идёт. <b>Коснись</b> — он подойдёт и всё сделает.'],
    });
  }

  if (s.inside) enterHouse(); else leaveHouse();
  if (!s.inside) {
    // Продолжаем с того места, где остановились.
    const c = G.free(s.hero.x, s.hero.y) ? s.hero : G.HOME;
    hero.x = c.x; hero.y = c.y;
  }
  refresh();
  syncMenu();
  if (fresh) intro();
  requestAnimationFrame((ms) => { last = ms; loop(ms); });

  // Для проверки из консоли.
  window.GladeGame = {
    get state() { return s; }, get hero() { return hero; }, get cam() { return cam; }, get layout() { return layout; }, get path() { return path; },
    act, refresh, blocked, hint: showHint,
    jump(x, y) { hero.x = s.hero.x = x; hero.y = s.hero.y = y; path = []; goal = null; cam = null; },
    toScreen(x, y) { return [(x - cam.x) * cam.u + canvas.clientWidth / 2, (y - cam.y) * cam.u + canvas.clientHeight / 2]; },
  };
})();
