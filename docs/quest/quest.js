// «Бродилка»: приключения, генератор карты, ходы и компьютерный игрок. Без рисования.
//
// Карта — дорожка из клеток на сетке 6×9 (на широком экране она рисуется повёрнутой). Каждый раз она новая:
// дорожка прокладывается случайно, на ней развилки (короткий опасный путь или длинный), мосты вперёд,
// обрывы назад и клетки с хорошим и плохим. Кубик бросают снаружи (game.js или тест) — правила от
// случайности не зависят, поэтому одни и те же броски дают одну и ту же игру.
(function (root) {
  'use strict';

  const COLS = 6, ROWS = 9, S = 100;       // сетка и шаг клетки в условных точках
  const W = COLS * S, H = ROWS * S;
  const JUMP = 3, BACK = 3, DUEL_GO = 2, DUEL_BACK = 2, DUEL_WIN = 4;

  // Хорошие и плохие клетки (link — мост или обрыв, у них своя пара клеток).
  const GOOD = ['jump', 'again', 'shield', 'star'];
  const BAD = ['back', 'skip', 'duel'];

  // ---------- Приключения ----------
  // cells: [значок, название, что случилось]; у испытания ещё [победа, поражение].
  const ADVENTURES = [
    {
      id: 'princess', icon: '🏰', title: 'Спасти принцессу',
      short: 'Рыцари спешат к башне, где тролль запер принцессу.',
      story: 'Злой тролль утащил принцессу и запер её в высокой башне за тёмным лесом. Отважные герои отправляются в путь. Кто первым доберётся до башни, тот и спасёт принцессу!',
      win: '{name} спасает принцессу! Ура, пир на весь мир! 👸',
      goal: ['🏰', 'Башня'], coin: '💰',
      heroes: [['🤴', 'Принц'], ['🏇', 'Рыцарь'], ['🧙', 'Волшебник'], ['🧝', 'Эльф'], ['🦄', 'Единорог'], ['🐶', 'Щенок']],
      cells: {
        jump: ['🐎', 'Верный конь', 'Конь подвёз тебя на 3 клетки вперёд!'],
        again: ['📯', 'Труба', 'Труба зовёт — бросай кубик ещё раз!'],
        shield: ['🛡️', 'Щит', 'Теперь у тебя щит: он спасёт от одной беды.'],
        star: ['💰', 'Монетка', 'Нашлась золотая монетка!'],
        back: ['🕳️', 'Яма', 'Ой, яма! Выбираемся назад на 3 клетки.'],
        skip: ['🍖', 'Пир у костра', 'Привал: пропускаешь следующий ход.'],
        duel: ['🧌', 'Тролль', 'На дороге тролль! Брось кубик: 4, 5 или 6 — и он убежит.', 'Тролль испугался и убежал! Вперёд на 2 и монетка.', 'Тролль не пускает. Назад на 2.'],
        bridge: ['🌉', 'Подъёмный мост', 'Мост опустился — короткий путь!'],
        slide: ['🌊', 'Бурная река', 'Течение унесло тебя назад!'],
      },
      fork: 'Развилка! Короткая тропа через тёмный лес или длинная дорога?',
      look: { bg: '#9bd37a', bg2: '#7fc160', road: '#ecd9ab', edge: '#b48c55', deco: ['🌲', '🌳', '🌸', '🏡', '🐑', '⛰️', '🌻'] },
    },
    {
      id: 'egg', icon: '🥚', title: 'Яйцо дракона',
      short: 'Дракончики несут яйцо домой, к вулкану.',
      story: 'Ветер унёс яйцо дракона далеко от дома. Маленькие дракончики несут его обратно в пещеру у вулкана, пока мама-драконица не проснулась. Кто донесёт первым?',
      win: '{name} приносит яйцо домой! Из него вылупляется маленький дракончик 🐣',
      goal: ['🌋', 'Пещера у вулкана'], coin: '💎',
      heroes: [['🐉', 'Дракоша'], ['🐲', 'Дракончик'], ['🦖', 'Динозаврик'], ['🦎', 'Ящерка'], ['🐊', 'Крокодильчик'], ['🦕', 'Дино']],
      cells: {
        jump: ['🌪️', 'Вихрь', 'Вихрь подхватил и перенёс на 3 клетки вперёд!'],
        again: ['🔥', 'Огонёк', 'Выдохни огонёк — и бросай ещё раз!'],
        shield: ['🪨', 'Каменная чешуя', 'Чешуя крепкая, как камень: защитит от одной беды.'],
        star: ['💎', 'Кристалл', 'Блестящий кристалл — в копилку!'],
        back: ['💨', 'Дым', 'Густой дым, ничего не видно. Назад на 3.'],
        skip: ['😴', 'Сонная поляна', 'Так сладко спится… Пропускаешь ход.'],
        duel: ['🧙', 'Колдун', 'Колдун хочет забрать яйцо! Брось кубик: 4, 5 или 6 — и он улетит.', 'Колдун улетел ни с чем! Вперёд на 2 и кристалл.', 'Пришлось спрятаться. Назад на 2.'],
        bridge: ['🌈', 'Радуга', 'По радуге — прямо через горы!'],
        slide: ['🪨', 'Обвал', 'Камни покатились, и ты вместе с ними — назад!'],
      },
      fork: 'Развилка! Короткий путь через ущелье или длинный по горам?',
      look: { bg: '#f0bb84', bg2: '#e29e62', road: '#f8e6c2', edge: '#a8653a', deco: ['⛰️', '🌋', '🪨', '🌵', '🦴', '🏜️'] },
    },
    {
      id: 'home', icon: '🏡', title: 'Домой к маме',
      short: 'Лесные зверята бегут домой до темноты.',
      story: 'Зверята гуляли в лесу и не заметили, что скоро вечер. Пора домой к маме! Кто первым добежит до домика?',
      win: '{name} дома! Мама обнимает и угощает пирожком 🥧',
      goal: ['🏡', 'Домик'], coin: '🍓',
      heroes: [['🐰', 'Зайка'], ['🦊', 'Лисёнок'], ['🐻', 'Медвежонок'], ['🐿️', 'Белочка'], ['🦔', 'Ёжик'], ['🐸', 'Лягушонок']],
      cells: {
        jump: ['🦌', 'Олень', 'Олень подвёз на спине — вперёд на 3!'],
        again: ['🍯', 'Мёд', 'Сладкий мёд придал сил — бросай ещё раз!'],
        shield: ['🌂', 'Зонтик', 'Зонтик спасёт от одной беды.'],
        star: ['🍓', 'Земляника', 'Вкусная ягодка!'],
        back: ['🌧️', 'Дождик', 'Начался дождь — бежим назад под ёлку, на 3 клетки.'],
        skip: ['🕸️', 'Паутинка', 'Ой, паутинка! Пока выпутываешься, пропускаешь ход.'],
        duel: ['🐺', 'Серый волк', 'Волк на тропинке! Брось кубик: 4, 5 или 6 — и он уйдёт.', 'Волк ушёл восвояси! Вперёд на 2 и ягодка.', 'Пришлось спрятаться в кустах. Назад на 2.'],
        bridge: ['🪵', 'Бревно', 'По бревну через ручей — короткий путь!'],
        slide: ['🏞️', 'Овраг', 'Ой, овраг! Катимся назад!'],
      },
      fork: 'Развилка! Короткая тропинка через болото или длинная по опушке?',
      look: { bg: '#a8d98a', bg2: '#8cc86c', road: '#dcc391', edge: '#8d6b3e', deco: ['🌲', '🌳', '🍄', '🌼', '🌿', '🪵'] },
    },
    {
      id: 'treasure', icon: '🏴‍☠️', title: 'Остров сокровищ',
      short: 'Морское плавание к сундуку с сокровищами.',
      story: 'В бутылке приплыла карта сокровищ! Крестик стоит на далёком острове. Поднимаем паруса — кто первым доплывёт до сундука?',
      win: '{name} находит сундук с сокровищами! 👑',
      goal: ['🏝️', 'Остров сокровищ'], coin: '🪙',
      heroes: [['🦜', 'Попугай'], ['🐙', 'Осьминожка'], ['🐬', 'Дельфин'], ['🐢', 'Черепашка'], ['🦀', 'Крабик'], ['🐳', 'Кит']],
      cells: {
        jump: ['⛵', 'Попутный ветер', 'Ветер надул паруса — вперёд на 3!'],
        again: ['🧭', 'Компас', 'Компас показал дорогу — бросай ещё раз!'],
        shield: ['⚓', 'Якорь', 'Крепкий якорь удержит от одной беды.'],
        star: ['🪙', 'Монета', 'Пиратская монета!'],
        back: ['🌀', 'Водоворот', 'Закрутило в водовороте! Назад на 3.'],
        skip: ['🌫️', 'Туман', 'Туман, ничего не видно. Пропускаешь ход.'],
        duel: ['🦑', 'Кракен', 'Из воды выглянул кракен! Брось кубик: 4, 5 или 6 — и он нырнёт обратно.', 'Кракен испугался и нырнул! Вперёд на 2 и монета.', 'Кракен качнул корабль. Назад на 2.'],
        bridge: ['🐋', 'Добрый кит', 'Кит прокатил на спине — короткий путь!'],
        slide: ['🌊', 'Шторм', 'Шторм отбросил тебя назад!'],
      },
      fork: 'Развилка! Короткий путь мимо рифов или длинный вокруг островов?',
      look: { bg: '#74c7e6', bg2: '#5bb3d8', road: '#f3e2b3', edge: '#c49a5a', deco: ['🏝️', '🐚', '🐟', '⛵', '🪸', '🐠'] },
    },
    {
      id: 'space', icon: '🚀', title: 'Полёт к звёздам',
      short: 'Ракеты летят в гости к добрым инопланетянам.',
      story: 'Ракеты стоят на старте! Где-то далеко есть планета, на которой живут добрые инопланетяне. Кто первым долетит к ним в гости?',
      win: '{name} прилетает в гости! Инопланетяне устраивают праздник 🎉',
      goal: ['🪐', 'Планета'], coin: '⭐',
      heroes: [['🚀', 'Ракета'], ['👽', 'Инопланетянин'], ['🤖', 'Робот'], ['🛸', 'Тарелка'], ['🐕', 'Собака Лайка'], ['🐱', 'Котик']],
      cells: {
        jump: ['☄️', 'Комета', 'Комета взяла на буксир — вперёд на 3!'],
        again: ['🛰️', 'Спутник', 'Спутник подсказал дорогу — бросай ещё раз!'],
        shield: ['🌐', 'Силовое поле', 'Силовое поле защитит от одной беды.'],
        star: ['⭐', 'Звёздочка', 'Звёздочка — в копилку!'],
        back: ['🌑', 'Тёмная луна', 'У луны свернули не туда. Назад на 3.'],
        skip: ['🔧', 'Ремонт', 'Ракете нужен ремонт. Пропускаешь ход.'],
        duel: ['👾', 'Монстрик', 'Монстрик-шалунишка загородил путь! Брось кубик: 4, 5 или 6 — и он улетит.', 'Монстрик улетел играть дальше! Вперёд на 2 и звёздочка.', 'Монстрик утащил топливо. Назад на 2.'],
        bridge: ['🌀', 'Червоточина', 'Червоточина — короткий путь сквозь космос!'],
        slide: ['🕳️', 'Чёрная дыра', 'Затянуло в чёрную дыру — назад!'],
      },
      fork: 'Развилка! Короткий путь через пояс астероидов или длинный вокруг?',
      look: { bg: '#2f2c70', bg2: '#25225c', road: '#5a58a8', edge: '#9a98e8', deco: ['⭐', '✨', '🌙', '🪐', '🌍', '☄️'], dark: true },
    },
    {
      id: 'flower', icon: '🌺', title: 'Волшебный цветок',
      short: 'Феи и букашки ищут цветок, который исполняет желания.',
      story: 'Раз в сто лет в Волшебном лесу распускается цветок, который исполняет желания. Феи и их друзья отправились его искать. Кто найдёт первым?',
      win: '{name} находит волшебный цветок! Загадывай желание ✨',
      goal: ['🌺', 'Волшебный цветок'], coin: '🌸',
      heroes: [['🧚', 'Фея'], ['🦋', 'Бабочка'], ['🐝', 'Пчёлка'], ['🐞', 'Божья коровка'], ['🦉', 'Совёнок'], ['🐌', 'Улитка']],
      cells: {
        jump: ['🍃', 'Листик', 'Полетели на листике — вперёд на 3!'],
        again: ['✨', 'Волшебная пыльца', 'Пыльца сверкает — бросай ещё раз!'],
        shield: ['🔮', 'Хрустальный шар', 'Шар защитит от одной беды.'],
        star: ['🌸', 'Цветочек', 'Красивый цветочек — в букет!'],
        back: ['🍂', 'Листопад', 'Листья закружили — назад на 3.'],
        skip: ['🍵', 'Чаепитие', 'Гномы позвали на чай. Пропускаешь ход.'],
        duel: ['🕷️', 'Паук', 'Паук сплёл паутину поперёк тропы! Брось кубик: 4, 5 или 6 — и прорвёшься.', 'Паутина порвалась! Вперёд на 2 и цветочек.', 'Паутина держит крепко. Назад на 2.'],
        bridge: ['🍄', 'Грибная дорожка', 'Прыг-скок по грибам — короткий путь!'],
        slide: ['🌬️', 'Ветерок-проказник', 'Ветерок унёс тебя назад!'],
      },
      fork: 'Развилка! Короткая тропа через заросли или длинная по полянке?',
      look: { bg: '#cdbcf2', bg2: '#bba6ea', road: '#fbe9f3', edge: '#b07cc6', deco: ['🍄', '🌷', '🌼', '🌳', '✨', '🐇'] },
    },
  ];
  const byId = (id) => ADVENTURES.find((a) => a.id === id);

  // ---------- Случайные числа ----------

  function rng(seed) {
    let a = (seed >>> 0) || 1;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------- Карта ----------

  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const inside = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
  const key = (x, y) => y * COLS + x;

  // Дорожка по сетке без самопересечений. Чаще всего идём туда, где меньше свободных соседей (так дорожка
  // не запирает сама себя и обходит почти всю сетку), но иногда сворачиваем случайно — для разнообразия.
  function walk(r) {
    const used = new Set();
    let x = Math.floor(r() * COLS), y = ROWS - 1;
    const path = [[x, y]];
    used.add(key(x, y));
    const free = (a, b) => inside(a, b) && !used.has(key(a, b));
    let dir = -1;
    for (;;) {
      const opts = [];
      DIRS.forEach(([dx, dy], d) => {
        const nx = x + dx, ny = y + dy;
        if (!free(nx, ny)) return;
        let deg = 0;
        for (const [ex, ey] of DIRS) if (free(nx + ex, ny + ey)) deg++;
        opts.push({ nx, ny, d, deg });
      });
      if (!opts.length) break;
      let pick;
      if (r() < 0.25) pick = opts[Math.floor(r() * opts.length)];
      else {
        const min = Math.min(...opts.map((o) => o.deg));
        const best = opts.filter((o) => o.deg === min);
        // Среди равных — лучше прямо, чем поворачивать.
        pick = best.find((o) => o.d === dir && r() < 0.6) || best[Math.floor(r() * best.length)];
      }
      x = pick.nx; y = pick.ny; dir = pick.d;
      used.add(key(x, y));
      path.push([x, y]);
    }
    return path;
  }

  // Кратчайший путь по свободным клеткам сетки от любой из from до любой из to (не длиннее max клеток).
  function bfs(from, to, blocked, max) {
    const prev = new Map(), q = [];
    for (const k of from) if (!blocked.has(k)) { prev.set(k, -1); q.push([k, 1]); }
    const goal = new Set(to);
    while (q.length) {
      const [k, d] = q.shift();
      if (goal.has(k)) {
        const out = [];
        for (let c = k; c !== -1; c = prev.get(c)) out.unshift(c);
        return out;
      }
      if (d >= max) continue;
      const x = k % COLS, y = Math.floor(k / COLS);
      for (const [dx, dy] of DIRS) {
        const nx = x + dx, ny = y + dy, nk = key(nx, ny);
        if (inside(nx, ny) && !blocked.has(nk) && !prev.has(nk)) { prev.set(nk, k); q.push([nk, d + 1]); }
      }
    }
    return null;
  }
  const neighbours = (k) => {
    const x = k % COLS, y = Math.floor(k / COLS), out = [];
    for (const [dx, dy] of DIRS) if (inside(x + dx, y + dy)) out.push(key(x + dx, y + dy));
    return out;
  };

  // Новая карта для приключения adv (id). → { seed, adv, cells, start, finish, forks, links, deco }
  // cell: { id, gx, gy, x, y, next: [id…], type: '' | 'jump' | … | 'bridge' | 'slide' | 'start' | 'finish', branch }
  // Попытки повторяются, пока на карте не будет хотя бы одной развилки, моста и обрыва.
  function generate(seed, adv) {
    const r = rng(seed * 2654435761 + 17);
    let B = null;
    for (let t = 0; t < 40; t++) {
      B = attempt(r, seed, adv);
      if (B.forks.length && B.links.some((l) => l.kind === 'bridge') && B.links.some((l) => l.kind === 'slide')) break;
    }
    return B;
  }

  function attempt(r, seed, adv) {
    let path;
    for (let t = 0; ; t++) {
      path = walk(r);
      if (path.length >= 42 || t > 400) break;
    }
    // Обрезаем, чтобы осталось место для развилок и украшений: 36…44 клетки.
    const want = 36 + Math.floor(r() * 9);
    if (path.length > want) path = path.slice(0, want);
    const n = path.length;
    const cells = path.map(([gx, gy], id) => ({ id, gx, gy, x: 0, y: 0, next: id < n - 1 ? [id + 1] : [], type: '', branch: false }));
    const usedSlots = new Set(path.map(([x, y]) => key(x, y)));
    cells[0].type = 'start';
    cells[n - 1].type = 'finish';

    // Развилки: короткий путь через свободные клетки сетки, заметно короче основного.
    const forks = [];
    const taken = new Set();
    const tries = [];
    for (let i = 3; i < n - 8; i++) for (let j = i + 6; j <= Math.min(n - 3, i + 18); j++) tries.push([i, j]);
    for (let k = tries.length - 1; k > 0; k--) { const m = Math.floor(r() * (k + 1)); [tries[k], tries[m]] = [tries[m], tries[k]]; }
    for (const [i, j] of tries) {
      if (forks.length >= 2) break;
      if (forks.some((f) => !(j + 2 < f.at || i > f.join + 2))) continue;
      const a = key(cells[i].gx, cells[i].gy), b = key(cells[j].gx, cells[j].gy);
      const blocked = new Set([...usedSlots, ...taken]);
      const way = bfs(neighbours(a), neighbours(b), blocked, 4);
      if (!way || way.length + 1 > j - i - 3) continue;
      const ids = way.map((k, m) => {
        const c = { id: cells.length, gx: k % COLS, gy: Math.floor(k / COLS), x: 0, y: 0, next: [], type: '', branch: true };
        cells.push(c);
        taken.add(k);
        return c.id;
      });
      ids.forEach((id, m) => { cells[id].next = [m + 1 < ids.length ? ids[m + 1] : j]; });
      cells[i].next = [i + 1, ids[0]];
      forks.push({ at: i, join: j, main: i + 1, short: ids[0], ids });
    }
    for (const k of taken) usedSlots.add(k);

    // Мосты (вперёд) и обрывы (назад) — между клетками, которые рядом на карте, но далеко по дорожке.
    const links = [];
    const busy = new Set([0, 1, n - 1, n - 2]);
    for (const f of forks) for (let i = f.at - 1; i <= f.join + 1; i++) busy.add(i);
    const pairs = [];
    for (let a = 2; a < n - 2; a++) for (let b = a + 6; b < n - 2; b++) {
      const dx = Math.abs(cells[a].gx - cells[b].gx), dy = Math.abs(cells[a].gy - cells[b].gy);
      if (dx + dy <= 3 && b - a <= 20) pairs.push([a, b]);
    }
    for (let k = pairs.length - 1; k > 0; k--) { const m = Math.floor(r() * (k + 1)); [pairs[k], pairs[m]] = [pairs[m], pairs[k]]; }
    // Сначала по одному мосту и обрыву, потом, может быть, ещё по одному.
    const kinds = ['bridge', 'slide'];
    if (r() < 0.5) kinds.push('bridge');
    if (r() < 0.3) kinds.push('slide');
    for (const kind of kinds) {
      const pair = pairs.find(([a, b]) => ![a, b].some((c) => busy.has(c) || busy.has(c - 1) || busy.has(c + 1)) &&
        // Обрыв отбрасывает не больше чем на 12 клеток.
        (kind === 'bridge' || b - a <= 12));
      if (!pair) continue;
      const [a, b] = pair;
      const from = kind === 'bridge' ? a : b, to = kind === 'bridge' ? b : a;
      cells[from].type = kind;
      cells[from].to = to;
      links.push({ kind, from, to });
      busy.add(a); busy.add(b);
    }

    // Клетки с хорошим и плохим. Две плохие подряд не ставим; испытание — не в самом начале.
    const free = [];
    for (let i = 2; i < n - 1; i++) if (!cells[i].type && !links.some((l) => l.to === i)) free.push(i);
    // Плохих — чуть меньше половины: 2–3 испытания (они интересные), 1–2 пропуска хода (скучные), остальное «назад».
    const pick = (a) => a[Math.floor(r() * a.length)];
    const special = Math.round(free.length * 0.5);
    const nBad = Math.round(special * 0.42);
    const duels = 2 + (r() < 0.45 ? 1 : 0), skips = 1 + (r() < 0.4 ? 1 : 0);
    const bag = [];
    for (let k = 0; k < duels; k++) bag.push('duel');
    for (let k = 0; k < skips; k++) bag.push('skip');
    while (bag.length < nBad) bag.push('back');
    bag.push(...GOOD);
    while (bag.length < special) bag.push(pick(['star', 'star', 'jump', 'jump', 'again', 'shield']));
    const inLong = (i) => forks.some((f) => i > f.at && i < f.join);
    const order = free.slice();
    for (let k = order.length - 1; k > 0; k--) { const m = Math.floor(r() * (k + 1)); [order[k], order[m]] = [order[m], order[k]]; }
    for (const t of bag) {
      const bad = BAD.includes(t);
      const at = order.findIndex((i) => {
        if (cells[i].type) return false;
        if (t === 'duel' && (i < 6 || inLong(i))) return false;
        if (bad && [i - 1, i + 1].some((q) => cells[q] && BAD.includes(cells[q].type))) return false;
        if (t === cells[i - 1]?.type || t === cells[i + 1]?.type) return false;
        return true;
      });
      if (at >= 0) cells[order.splice(at, 1)[0]].type = t;
    }
    // На короткой дороге развилки — непременно опасность, на длинной — что-нибудь хорошее.
    for (const f of forks) {
      const mid = f.ids[Math.floor(f.ids.length / 2)];
      cells[mid].type = pick(['duel', 'back', 'duel']);
      for (const id of f.ids) if (id !== mid && !cells[id].type && r() < 0.5) cells[id].type = 'star';
      const longCells = [];
      for (let i = f.at + 1; i < f.join; i++) if (!cells[i].type) longCells.push(i);
      if (longCells.length && !(() => { for (let i = f.at + 1; i < f.join; i++) if (GOOD.includes(cells[i].type)) return true; return false; })()) {
        cells[pick(longCells)].type = pick(['star', 'shield', 'again']);
      }
      for (let i = f.at + 1; i < f.join; i++) if (cells[i].type === 'duel') cells[i].type = 'star';
    }

    // Координаты: середина клетки сетки с небольшим сдвигом.
    for (const c of cells) {
      c.x = (c.gx + 0.5) * S + (r() - 0.5) * 24;
      c.y = (c.gy + 0.5) * S + (r() - 0.5) * 24;
    }
    // Украшения — на пустых местах сетки.
    const deco = [];
    const look = byId(adv).look;
    for (let gy = 0; gy < ROWS; gy++) for (let gx = 0; gx < COLS; gx++) {
      if (usedSlots.has(key(gx, gy))) continue;
      deco.push({ x: (gx + 0.5) * S + (r() - 0.5) * 30, y: (gy + 0.5) * S + (r() - 0.5) * 30, e: pick(look.deco), s: 0.8 + r() * 0.5 });
    }
    return { seed, adv, cells, start: 0, finish: n - 1, main: n, forks, links, deco };
  }

  // Что не так с картой (пустой список — всё хорошо).
  function problems(B) {
    const out = [];
    const { cells } = B;
    const seen = new Set([key(cells[0].gx, cells[0].gy)]);
    for (const c of cells.slice(1)) {
      const k = key(c.gx, c.gy);
      if (seen.has(k)) out.push(`клетка ${c.id} на занятом месте`);
      seen.add(k);
    }
    for (const c of cells) {
      for (const nx of c.next) {
        const d = Math.abs(cells[nx].gx - c.gx) + Math.abs(cells[nx].gy - c.gy);
        if (d !== 1) out.push(`клетки ${c.id} и ${nx} не соседи`);
      }
      if (c.id !== B.finish && !c.next.length) out.push(`из клетки ${c.id} нет выхода`);
      if (c.x < 30 || c.y < 30 || c.x > W - 30 || c.y > H - 30) out.push(`клетка ${c.id} у края`);
    }
    // Из старта можно дойти до каждой клетки, а из каждой — до финиша.
    const reach = new Set([0]), q = [0];
    while (q.length) for (const nx of cells[q.shift()].next) if (!reach.has(nx)) { reach.add(nx); q.push(nx); }
    if (reach.size !== cells.length) out.push('есть недоступные клетки');
    for (const l of B.links) {
      if ((l.kind === 'bridge') !== (l.to > l.from)) out.push(`${l.kind} ${l.from}→${l.to} не в ту сторону`);
      if (cells[l.to].type) out.push(`${l.kind} ведёт на особую клетку ${l.to}`);
    }
    return out;
  }

  // ---------- Игра ----------

  // players: [{ hero: номер героя приключения, bot }]
  function newGame(B, players) {
    const A = byId(B.adv);
    return {
      v: 1, seed: B.seed, adv: B.adv,
      players: players.map((p, i) => ({ hero: p.hero, name: A.heroes[p.hero][1], bot: !!p.bot, cell: 0, hist: [0], stars: 0, shield: 0, skip: false })),
      turn: 0, phase: 'roll', left: 0, winner: -1, turns: 0, rolls: 0,
    };
  }

  const cur = (st) => st.players[st.turn];

  // Шаги вперёд. Если по пути развилка и выбор не сделан — остановиться и спросить.
  function walkOn(B, st, p, steps, ev, ask = true) {
    for (let k = 0; k < steps; k++) {
      const c = B.cells[p.cell];
      if (p.cell === B.finish) break;
      if (c.next.length > 1) {
        if (ask) { st.phase = 'fork'; st.left = steps - k; ev.push({ k: 'fork', at: p.cell, options: c.next.slice() }); return false; }
      }
      p.cell = c.next[0];
      p.hist.push(p.cell);
      ev.push({ k: 'step', p: st.turn, to: p.cell });
    }
    return true;
  }
  function stepBack(B, st, p, steps, ev) {
    for (let k = 0; k < steps && p.hist.length > 1; k++) {
      p.hist.pop();
      p.cell = p.hist[p.hist.length - 1];
      ev.push({ k: 'step', p: st.turn, to: p.cell, back: true });
    }
  }

  // Беда: щит её отводит. → true, если беда случилась.
  function trouble(st, p, ev) {
    if (p.shield > 0) { p.shield--; ev.push({ k: 'shield', p: st.turn }); return false; }
    return true;
  }

  // Что происходит на клетке, где остановилась фишка.
  function land(B, st, ev) {
    const p = cur(st), c = B.cells[p.cell];
    if (p.cell === B.finish) { st.winner = st.turn; st.phase = 'over'; ev.push({ k: 'win', p: st.turn }); return; }
    let again = false;
    if (c.type && c.type !== 'start') ev.push({ k: 'cell', p: st.turn, type: c.type, at: c.id });
    switch (c.type) {
      case 'jump': walkOn(B, st, p, JUMP, ev, false); break;
      case 'back': if (trouble(st, p, ev)) stepBack(B, st, p, BACK, ev); break;
      case 'again': again = true; break;
      case 'skip': if (trouble(st, p, ev)) p.skip = true; break;
      case 'shield': p.shield++; break;
      case 'star': p.stars++; break;
      case 'bridge': p.cell = c.to; p.hist.push(c.to); ev.push({ k: 'fly', p: st.turn, from: c.id, to: c.to }); break;
      case 'slide':
        if (trouble(st, p, ev)) {
          const at = p.hist.lastIndexOf(c.to);
          if (at >= 0) p.hist.length = at + 1; else p.hist.push(c.to);
          p.cell = c.to;
          ev.push({ k: 'fly', p: st.turn, from: c.id, to: c.to });
        }
        break;
      case 'duel': st.phase = 'duel'; ev.push({ k: 'duel', p: st.turn }); return;
      default: break;
    }
    if (p.cell === B.finish) { st.winner = st.turn; st.phase = 'over'; ev.push({ k: 'win', p: st.turn }); return; }
    endTurn(st, ev, again);
  }

  function endTurn(st, ev, again) {
    st.phase = 'roll';
    if (again) { ev.push({ k: 'again', p: st.turn }); ev.push({ k: 'turn', p: st.turn }); return; }
    let next = (st.turn + 1) % st.players.length;
    for (let guard = 0; st.players[next].skip && guard < st.players.length; guard++) {
      st.players[next].skip = false;
      ev.push({ k: 'skipped', p: next });
      next = (next + 1) % st.players.length;
    }
    st.turn = next;
    st.turns++;
    ev.push({ k: 'turn', p: next });
  }

  // Бросок кубика d (1…6). → список событий для показа.
  function roll(B, st, d) {
    if (st.phase !== 'roll' || !(Number.isInteger(d) && d >= 1 && d <= 6)) return [];
    const p = cur(st), ev = [{ k: 'roll', p: st.turn, d }];
    st.rolls++;
    if (walkOn(B, st, p, d, ev)) land(B, st, ev);
    return ev;
  }

  // Выбор на развилке: to — одна из клеток c.next.
  function choose(B, st, to) {
    if (st.phase !== 'fork') return [];
    const p = cur(st), c = B.cells[p.cell];
    if (!c.next.includes(to)) return [];
    const ev = [];
    st.phase = 'roll';
    p.cell = to;
    p.hist.push(to);
    ev.push({ k: 'step', p: st.turn, to });
    const left = st.left - 1;
    st.left = 0;
    if (walkOn(B, st, p, left, ev)) land(B, st, ev);
    return ev;
  }

  // Испытание: бросок d. 4, 5, 6 — победа: вперёд на 2 и награда; иначе назад на 2 (щит спасает).
  function duel(B, st, d) {
    if (st.phase !== 'duel' || !(Number.isInteger(d) && d >= 1 && d <= 6)) return [];
    const p = cur(st), ev = [{ k: 'roll', p: st.turn, d, duel: true }];
    st.phase = 'roll';
    if (d >= DUEL_WIN) {
      ev.push({ k: 'duelWin', p: st.turn });
      p.stars++;
      walkOn(B, st, p, DUEL_GO, ev, false);
      if (p.cell === B.finish) { st.winner = st.turn; st.phase = 'over'; ev.push({ k: 'win', p: st.turn }); return ev; }
    } else {
      ev.push({ k: 'duelLose', p: st.turn });
      if (trouble(st, p, ev)) stepBack(B, st, p, DUEL_BACK, ev);
    }
    endTurn(st, ev, false);
    return ev;
  }

  // Компьютер на развилке: короткая дорога опаснее, но чаще всё-таки выбирает её.
  function botChoice(B, st, r = Math.random) {
    const c = B.cells[cur(st).cell];
    const short = c.next.find((id) => B.cells[id].branch);
    return r() < 0.65 && short !== undefined ? short : c.next[0];
  }

  // Сколько клеток осталось до финиша по основной дороге (для мест в конце игры).
  function distance(B, cell) {
    let d = 0;
    for (let c = cell; c !== B.finish && d < 500; d++) c = B.cells[c].next[B.cells[c].next.length - 1];
    return d;
  }
  function places(B, st) {
    return st.players.map((p, i) => ({ i, d: i === st.winner ? -1 : distance(B, p.cell), stars: p.stars }))
      .sort((a, b) => a.d - b.d || b.stars - a.stars).map((x) => x.i);
  }

  // Сыграть партию одними компьютерами. → { st, events } (для проверки)
  function simulate(B, players, seed, limit = 2000) {
    const r = rng(seed);
    const st = newGame(B, players);
    let events = 0;
    while (st.phase !== 'over' && st.rolls < limit) {
      const d = 1 + Math.floor(r() * 6);
      let ev;
      if (st.phase === 'roll') ev = roll(B, st, d);
      else if (st.phase === 'duel') ev = duel(B, st, d);
      else ev = choose(B, st, botChoice(B, st, r));
      events += ev.length;
    }
    return { st, events };
  }

  // Проверить сохранённую игру: подходит ли она к своей карте.
  function valid(st) {
    try {
      if (!st || st.v !== 1 || !byId(st.adv) || !Number.isInteger(st.seed)) return null;
      const B = generate(st.seed, st.adv);
      if (!Array.isArray(st.players) || st.players.length < 1 || st.players.length > 4) return null;
      const n = B.cells.length;
      for (const p of st.players) {
        if (!Number.isInteger(p.cell) || p.cell < 0 || p.cell >= n || !Array.isArray(p.hist) || !p.hist.length) return null;
        if (p.hist.some((c) => !Number.isInteger(c) || c < 0 || c >= n) || p.hist[p.hist.length - 1] !== p.cell) return null;
        if (!Number.isInteger(p.hero) || !byId(st.adv).heroes[p.hero]) return null;
      }
      if (!['roll', 'fork', 'duel', 'over'].includes(st.phase) || !st.players[st.turn]) return null;
      if (st.phase === 'fork' && (B.cells[st.players[st.turn].cell].next.length < 2 || !(st.left >= 1))) return null;
      return B;
    } catch (e) { return null; }
  }

  const api = {
    COLS, ROWS, S, W, H, JUMP, BACK, DUEL_WIN, GOOD, BAD, ADVENTURES, byId, rng,
    generate, problems, newGame, roll, choose, duel, botChoice, places, distance, simulate, valid,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Quest = api;
})(this);
