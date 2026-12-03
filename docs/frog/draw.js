// «Лягушонок»: рисование на canvas. Правила — в frog.js, управление — в game.js.
//
// Поле 640×1000 рисуется целиком; на широком экране оно повёрнуто (верх поля — слева), чтобы шарики
// были крупнее. Фон с дорожкой рисуется один раз и хранится картинкой. Шарики, искры и надписи рисуются
// в экранных координатах — блик на шарике и буквы всегда смотрят как надо.
(function (root) {
  'use strict';

  const F = root.Frog;
  const { W, H, D, R } = F;
  const TAU = Math.PI * 2;

  // Цвет шарика: основной, тёмный край, знак на шарике и его цвет.
  const BALLS = [
    { c: '#f03e3e', d: '#a51d1d', glyph: 'heart', g: 'rgba(255,255,255,.9)' },
    { c: '#fcc419', d: '#c77d02', glyph: 'star', g: 'rgba(140,72,0,.75)' },
    { c: '#40c057', d: '#1d7a2e', glyph: 'leaf', g: 'rgba(255,255,255,.9)' },
    { c: '#339af0', d: '#1659a3', glyph: 'drop', g: 'rgba(255,255,255,.9)' },
    { c: '#ae3ec9', d: '#6b1f80', glyph: 'diamond', g: 'rgba(255,255,255,.9)' },
    { c: '#ff922b', d: '#c25400', glyph: 'flower', g: 'rgba(255,255,255,.9)' },
  ];

  // Миры: фон, дорожка, украшения.
  const THEMES = {
    pond: { name: '🪷 Пруд', bg: ['#6cc4c9', '#3f9aa8'], track: ['#7a5230', '#a87a4b', '#c99a66'], deco: 'pond', pad: '#5fb35a' },
    meadow: { name: '🌼 Луг', bg: ['#9ad86b', '#6fbf4a'], track: ['#8c6a3c', '#d8b77a', '#ecd29d'], deco: 'meadow', pad: '#7ecb5f' },
    forest: { name: '🌲 Лес', bg: ['#5d9c59', '#3c7340'], track: ['#4d5357', '#8d969b', '#b4bcc0'], deco: 'forest', pad: '#6db35f' },
    autumn: { name: '🍂 Осень', bg: ['#e8b25f', '#c9803b'], track: ['#6b3f1f', '#a0673a', '#c48a55'], deco: 'autumn', pad: '#8db35a' },
    night: { name: '🌙 Ночь', bg: ['#2b3a67', '#18213f'], track: ['#0e1430', '#3b4a7a', '#5b6ca3'], deco: 'night', pad: '#3f7a5a' },
  };

  // ---------- Раскладка ----------

  // Как поле ложится на экран: k — точек экрана на точку поля, rot — повёрнуто ли.
  function layout(cw, ch, top) {
    const ah = Math.max(50, ch - top);
    const kp = Math.min(cw / W, ah / H), kr = Math.min(cw / H, ah / W);
    const rot = kr > kp * 1.04;
    const k = rot ? kr : kp;
    const bw = (rot ? H : W) * k, bh = (rot ? W : H) * k;
    return { rot, k, ox: (cw - bw) / 2, oy: top + (ah - bh) / 2, bw, bh, cw, ch };
  }
  function toScreen(V, x, y) {
    return V.rot ? { x: V.ox + y * V.k, y: V.oy + (W - x) * V.k } : { x: V.ox + x * V.k, y: V.oy + y * V.k };
  }
  function toBoard(V, sx, sy) {
    return V.rot ? { x: W - (sy - V.oy) / V.k, y: (sx - V.ox) / V.k } : { x: (sx - V.ox) / V.k, y: (sy - V.oy) / V.k };
  }
  function boardTransform(ctx, V, dpr) {
    const s = V.k * dpr;
    if (V.rot) ctx.setTransform(0, -s, s, 0, V.ox * dpr, (V.oy + W * V.k) * dpr);
    else ctx.setTransform(s, 0, 0, s, V.ox * dpr, V.oy * dpr);
  }

  // ---------- Шарики ----------

  function glyph(g, kind, r) {
    g.beginPath();
    if (kind === 'heart') {
      g.moveTo(0, r * 0.75);
      g.bezierCurveTo(-r * 1.2, -r * 0.1, -r * 0.55, -r * 0.95, 0, -r * 0.35);
      g.bezierCurveTo(r * 0.55, -r * 0.95, r * 1.2, -r * 0.1, 0, r * 0.75);
    } else if (kind === 'star') {
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.45 : r;
        g.lineTo(Math.cos(a) * q, Math.sin(a) * q);
      }
    } else if (kind === 'leaf') {
      g.moveTo(0, -r);
      g.quadraticCurveTo(r * 0.95, 0, 0, r);
      g.quadraticCurveTo(-r * 0.95, 0, 0, -r);
    } else if (kind === 'drop') {
      g.moveTo(0, -r);
      g.bezierCurveTo(r * 0.5, -r * 0.3, r * 0.75, r * 0.15, r * 0.7, r * 0.35);
      g.arc(0, r * 0.3, r * 0.7, 0, Math.PI);
      g.bezierCurveTo(-r * 0.75, r * 0.15, -r * 0.5, -r * 0.3, 0, -r);
    } else if (kind === 'diamond') {
      g.moveTo(0, -r); g.lineTo(r * 0.75, 0); g.lineTo(0, r); g.lineTo(-r * 0.75, 0);
    } else if (kind === 'flower') {
      for (let i = 0; i < 5; i++) {
        const a = i * TAU / 5;
        g.moveTo(Math.cos(a) * r * 0.5 + r * 0.42, Math.sin(a) * r * 0.5);
        g.arc(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, r * 0.42, 0, TAU);
      }
    }
    g.closePath();
    g.fill();
  }

  let sprites = null, spriteK = 0;
  const SPIN = 16;
  // Картинки шариков для текущего масштаба: основа (с бликом, не крутится) и знак (крутится, когда шарик катится).
  function makeSprites(px) {
    const size = Math.ceil(px) + 4, c = size / 2, r = px / 2;
    const mk = () => { const cv = document.createElement('canvas'); cv.width = cv.height = size; return cv; };
    const out = BALLS.map((b) => {
      const base = mk(), g = base.getContext('2d');
      const grad = g.createRadialGradient(c - r * 0.35, c - r * 0.4, r * 0.1, c, c, r);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.18, b.c);
      grad.addColorStop(0.85, b.c);
      grad.addColorStop(1, b.d);
      g.fillStyle = grad;
      g.beginPath(); g.arc(c, c, r, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = Math.max(1, r * 0.08);
      g.stroke();
      // Шарик катится: знак повёрнут на SPIN положений, блик остаётся на месте.
      const turns = [];
      for (let k = 0; k < SPIN; k++) {
        const cv = mk(), m = cv.getContext('2d');
        m.drawImage(base, 0, 0);
        m.translate(c, c);
        m.rotate(k * TAU / SPIN);
        m.fillStyle = b.g;
        glyph(m, b.glyph, r * 0.42);
        turns.push(cv);
      }
      return turns;
    });
    // Хлопушка и радуга.
    const bomb = mk(), g = bomb.getContext('2d');
    let grad = g.createRadialGradient(c - r * 0.35, c - r * 0.4, r * 0.1, c, c, r);
    grad.addColorStop(0, '#8a8f99'); grad.addColorStop(0.3, '#3b3f47'); grad.addColorStop(1, '#16181c');
    g.fillStyle = grad; g.beginPath(); g.arc(c, c, r, 0, TAU); g.fill();
    g.strokeStyle = '#c98a3a'; g.lineWidth = r * 0.16; g.beginPath(); g.moveTo(c + r * 0.4, c - r * 0.7); g.quadraticCurveTo(c + r * 0.9, c - r * 1.2, c + r * 0.6, c - r * 1.35); g.stroke();
    const rain = mk(), h = rain.getContext('2d');
    const cols = ['#f03e3e', '#ff922b', '#fcc419', '#40c057', '#339af0', '#ae3ec9'];
    cols.forEach((col, i) => { h.fillStyle = col; h.beginPath(); h.moveTo(c, c); h.arc(c, c, r, i * TAU / 6, (i + 1) * TAU / 6); h.fill(); });
    grad = h.createRadialGradient(c - r * 0.35, c - r * 0.4, r * 0.05, c, c, r);
    grad.addColorStop(0, 'rgba(255,255,255,.95)'); grad.addColorStop(0.35, 'rgba(255,255,255,.15)'); grad.addColorStop(1, 'rgba(0,0,0,.2)');
    h.fillStyle = grad; h.beginPath(); h.arc(c, c, r, 0, TAU); h.fill();
    return { balls: out, bomb, rain, size };
  }

  // Шарик цвета c (или хлопушка/радуга) в точке экрана; spin — поворот знака, scale — во сколько раз крупнее.
  // Картинки нарисованы в пикселях устройства, поэтому здесь масштаб 1.
  function ball(ctx, dpr, sx, sy, c, spin, scale = 1) {
    const S = sprites, half = S.size / 2 * scale;
    ctx.setTransform(1, 0, 0, 1, sx * dpr, sy * dpr);
    if (c === F.BOMB) { ctx.drawImage(S.bomb, -half, -half, half * 2, half * 2); return; }
    if (c === F.RAINBOW) { ctx.rotate(spin); ctx.drawImage(S.rain, -half, -half, half * 2, half * 2); return; }
    const k = ((Math.round(spin / TAU * SPIN) % SPIN) + SPIN) % SPIN, img = S.balls[c][k];
    if (scale === 1) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(img, Math.round(sx * dpr - half), Math.round(sy * dpr - half)); }
    else ctx.drawImage(img, -half, -half, half * 2, half * 2);
  }

  // ---------- Фон с дорожкой ----------

  let bg = null, bgKey = '';

  function seeded(n) { return F.rng(n); }

  function decorate(g, theme, rnd) {
    const kind = THEMES[theme].deco;
    const spots = [];
    // Не у самого края: обрезанные листья выдают границу поля.
    for (let i = 0; i < 70; i++) spots.push([34 + rnd() * (W - 68), 34 + rnd() * (H - 68), rnd(), rnd()]);
    for (const [x, y, a, b] of spots) {
      g.save();
      g.translate(x, y);
      if (kind === 'pond') {
        if (a < 0.45) {
          g.rotate(b * TAU);
          g.fillStyle = 'rgba(70,160,80,.85)';
          g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 16 + b * 14, 0.3, TAU - 0.1); g.closePath(); g.fill();
          g.strokeStyle = 'rgba(40,110,50,.6)'; g.lineWidth = 1.5; g.stroke();
          if (b > 0.7) { g.fillStyle = '#ffc9e3'; g.beginPath(); g.arc(4, -4, 6, 0, TAU); g.fill(); g.fillStyle = '#ffe066'; g.beginPath(); g.arc(4, -4, 2.5, 0, TAU); g.fill(); }
        } else {
          g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 2;
          g.beginPath(); g.ellipse(0, 0, 14 + b * 20, 5 + b * 6, 0, 0, TAU); g.stroke();
        }
      } else if (kind === 'meadow') {
        if (a < 0.5) {
          const col = ['#ffffff', '#ffe066', '#ff8fab', '#b197fc'][Math.floor(b * 4)];
          g.fillStyle = col;
          for (let k = 0; k < 5; k++) { const q = k * TAU / 5; g.beginPath(); g.arc(Math.cos(q) * 5, Math.sin(q) * 5, 4, 0, TAU); g.fill(); }
          g.fillStyle = '#f59f00'; g.beginPath(); g.arc(0, 0, 3.5, 0, TAU); g.fill();
        } else {
          g.strokeStyle = 'rgba(40,110,30,.55)'; g.lineWidth = 2.5; g.lineCap = 'round';
          for (let k = -1; k <= 1; k++) { g.beginPath(); g.moveTo(k * 4, 6); g.quadraticCurveTo(k * 6, -2, k * 9, -10 - b * 6); g.stroke(); }
        }
      } else if (kind === 'forest') {
        if (a < 0.35) {
          g.fillStyle = 'rgba(20,70,35,.8)';
          for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(0, -28 + k * 12); g.lineTo(18 - k * 2, -4 + k * 12); g.lineTo(-18 + k * 2, -4 + k * 12); g.closePath(); g.fill(); }
        } else if (a < 0.55) {
          g.fillStyle = '#f1e3c8'; g.fillRect(-3, -2, 6, 10);
          g.fillStyle = b < 0.5 ? '#e03131' : '#a0522d'; g.beginPath(); g.arc(0, -2, 10, Math.PI, TAU); g.fill();
          g.fillStyle = '#fff'; g.beginPath(); g.arc(-4, -6, 2, 0, TAU); g.arc(4, -5, 1.6, 0, TAU); g.fill();
        } else {
          g.fillStyle = 'rgba(30,80,40,.45)'; g.beginPath(); g.ellipse(0, 0, 12 + b * 10, 6 + b * 4, b * 3, 0, TAU); g.fill();
        }
      } else if (kind === 'autumn') {
        g.rotate(b * TAU);
        g.fillStyle = ['#d9480f', '#f08c00', '#c92a2a', '#e8590c', '#a87b2f'][Math.floor(a * 5)];
        g.beginPath(); g.moveTo(0, -12); g.quadraticCurveTo(10, -2, 0, 12); g.quadraticCurveTo(-10, -2, 0, -12); g.fill();
        g.strokeStyle = 'rgba(80,30,0,.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, -10); g.lineTo(0, 12); g.stroke();
      } else if (kind === 'night') {
        if (a < 0.6) {
          g.fillStyle = `rgba(255,255,230,${0.35 + b * 0.5})`;
          g.beginPath(); g.arc(0, 0, 1 + b * 2, 0, TAU); g.fill();
        } else {
          g.fillStyle = 'rgba(70,110,90,.5)'; g.beginPath(); g.ellipse(0, 0, 12 + b * 8, 6, b * 3, 0, TAU); g.fill();
        }
      }
      g.restore();
    }
    if (kind === 'night') {
      g.fillStyle = '#fff3bf'; g.beginPath(); g.arc(W - 80, 80, 34, 0, TAU); g.fill();
      g.fillStyle = THEMES.night.bg[0]; g.beginPath(); g.arc(W - 66, 70, 30, 0, TAU); g.fill();
    }
  }

  function strokePath(g, P) {
    g.beginPath();
    g.moveTo(P.x[0], P.y[0]);
    for (let i = 2; i < P.n; i += 2) g.lineTo(P.x[i], P.y[i]);
    g.lineTo(P.x[P.n - 1], P.y[P.n - 1]);
    g.stroke();
  }

  // Фон целиком, уже в размер экрана и повёрнутый: каждый кадр он просто копируется (без поворота это быстро).
  function background(L, V, dpr, cw, ch) {
    const key = `${L.name}|${L.world}|${L.def.seed}|${JSON.stringify(V)}|${dpr}|${cw}|${ch}`;
    if (bg && bgKey === key) return bg;
    const cv = document.createElement('canvas');
    cv.width = cw; cv.height = ch;
    const g = cv.getContext('2d');
    const T = THEMES[L.world] || THEMES.pond;
    // Ровный цвет: поле сливается с краями экрана.
    g.fillStyle = T.bg[0]; g.fillRect(0, 0, cw, ch);
    boardTransform(g, V, dpr);
    decorate(g, L.world, seeded((L.def.seed || 1) * 31 + 7));
    // Жёлоб: тень, края, дно.
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const P of L.paths) {
      g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = D + 16; g.save(); g.translate(2, 4); strokePath(g, P); g.restore();
      g.strokeStyle = T.track[0]; g.lineWidth = D + 12; strokePath(g, P);
      g.strokeStyle = T.track[1]; g.lineWidth = D + 6; strokePath(g, P);
      g.strokeStyle = T.track[2]; g.lineWidth = D - 6; strokePath(g, P);
      g.strokeStyle = 'rgba(0,0,0,.12)'; g.lineWidth = 3; strokePath(g, P);
    }
    // Кувшинка, на которой сидит лягушонок.
    const Fr = L.frog;
    g.save();
    g.translate(Fr.x, Fr.y);
    g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.arc(3, 6, 62, 0, TAU); g.fill();
    g.fillStyle = T.pad; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 62, -1.2, TAU - 1.6); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(0,60,0,.35)'; g.lineWidth = 2;
    for (let i = 0; i < 9; i++) { const a = -1.2 + (i + 0.5) * (TAU - 0.4) / 9; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 58, Math.sin(a) * 58); g.stroke(); }
    g.restore();
    bg = cv; bgKey = key;
    return cv;
  }

  // Начало дорожки — дупло в бревне, откуда выкатываются шарики.
  function log(ctx, P) {
    const t = F.dir(P, 0);
    ctx.save();
    ctx.translate(P.x[0] - t.x * 6, P.y[0] - t.y * 6);
    ctx.rotate(Math.atan2(t.y, t.x));
    ctx.fillStyle = '#7a4e2a';
    ctx.fillRect(-34, -30, 34, 60);
    ctx.fillStyle = '#93623a';
    ctx.fillRect(-34, -30, 34, 8);
    ctx.fillStyle = '#c7955f';
    ctx.beginPath(); ctx.ellipse(0, 0, 9, 30, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#2b1a0e';
    ctx.beginPath(); ctx.ellipse(1, 0, 6, 23, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }

  // ---------- Лягушонок ----------

  function frog(ctx, L, o) {
    const { x, y } = L.frog;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(o.aim + Math.PI / 2);   // мордочкой туда, куда целится
    const kick = o.kick || 0;
    ctx.translate(0, kick * 6);
    // Лапки.
    ctx.fillStyle = '#2f9e44';
    for (const sx of [-1, 1]) {
      ctx.beginPath(); ctx.ellipse(sx * 34, 18, 12, 18, sx * 0.5, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(sx * 30, -16, 9, 12, -sx * 0.4, 0, TAU); ctx.fill();
    }
    // Тело.
    const body = ctx.createRadialGradient(-10, -12, 6, 0, 0, 44);
    body.addColorStop(0, '#8ce99a'); body.addColorStop(0.7, '#51cf66'); body.addColorStop(1, '#2b8a3e');
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.ellipse(0, 4, 36, 40, 0, 0, TAU); ctx.fill();
    // Пятнышки на спине.
    ctx.fillStyle = 'rgba(43,138,62,.6)';
    ctx.beginPath(); ctx.arc(-12, 22, 5, 0, TAU); ctx.arc(13, 26, 4, 0, TAU); ctx.arc(2, 34, 3, 0, TAU); ctx.fill();
    // Следующий шарик — на спине.
    if (o.next !== undefined && o.next !== null) o.drawBall(0, 18, o.next, 0.62);
    // Голова с глазами.
    ctx.fillStyle = '#69db7c';
    ctx.beginPath(); ctx.ellipse(0, -18, 30, 22, 0, 0, TAU); ctx.fill();
    for (const sx of [-1, 1]) {
      ctx.fillStyle = '#51cf66'; ctx.beginPath(); ctx.arc(sx * 17, -30, 13, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(sx * 17, -31, 10, 0, TAU); ctx.fill();
      if (o.mood === 'happy' || o.blink) {
        ctx.strokeStyle = '#1b3a1f'; ctx.lineWidth = 3; ctx.lineCap = 'round';
        ctx.beginPath();
        if (o.mood === 'happy') ctx.arc(sx * 17, -28, 6, Math.PI * 1.15, Math.PI * 1.85);
        else { ctx.moveTo(sx * 17 - 6, -31); ctx.lineTo(sx * 17 + 6, -31); }
        ctx.stroke();
      } else {
        ctx.fillStyle = '#1b1b1b'; ctx.beginPath(); ctx.arc(sx * 17, -34, 5.5, 0, TAU); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(sx * 17 - 2, -36, 2, 0, TAU); ctx.fill();
      }
      if (o.mood === 'sad') { ctx.fillStyle = '#74c0fc'; ctx.beginPath(); ctx.ellipse(sx * 22, -18, 3, 5, 0, 0, TAU); ctx.fill(); }
    }
    // Щёчки.
    ctx.fillStyle = 'rgba(255,135,170,.55)';
    ctx.beginPath(); ctx.arc(-20, -12, 5, 0, TAU); ctx.arc(20, -12, 5, 0, TAU); ctx.fill();
    // Шарик во рту.
    if (o.cur !== undefined && o.cur !== null) o.drawBall(0, -40 + kick * 10, o.cur, 1);
    ctx.restore();
  }

  // ---------- Кадр ----------

  // o: { L, st, V, dpr, t (секунды), parts, texts, aim, kick, mood, blink, calmFx }
  function frame(canvas, o) {
    const ctx = canvas.getContext('2d');
    const { L, st, V, dpr } = o;
    if (!sprites || spriteK !== V.k * dpr) { sprites = makeSprites(D * V.k * dpr); spriteK = V.k * dpr; }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(background(L, V, dpr, canvas.width, canvas.height), 0, 0);
    boardTransform(ctx, V, dpr);

    // Опасность: конец дорожки краснеет, когда шарики близко.
    if (st.front > 0.72 && !st.over) {
      const a = Math.min(1, (st.front - 0.72) / 0.2) * (0.35 + 0.25 * Math.sin(o.t * 10));
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = `rgba(255,40,40,${a.toFixed(3)})`; ctx.lineWidth = D + 10;
      for (const P of L.paths) {
        ctx.beginPath();
        const from = Math.floor(P.n * 0.8);
        ctx.moveTo(P.x[from], P.y[from]);
        for (let i = from; i < P.n; i += 2) ctx.lineTo(P.x[i], P.y[i]);
        ctx.stroke();
      }
    }

    // Прицел.
    if (!st.over && o.aimLine) {
      const tr = o.aimLine;
      const sx = L.frog.x + Math.cos(st.aim) * F.MOUTH, sy = L.frog.y + Math.sin(st.aim) * F.MOUTH;
      ctx.setLineDash([6, 10]);
      ctx.lineDashOffset = -o.t * 40;
      ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.strokeStyle = o.aimLong ? 'rgba(255,255,255,.85)' : 'rgba(255,255,255,.55)';
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(tr.x, tr.y); ctx.stroke();
      ctx.setLineDash([]);
      if (o.aimLong && tr.ch >= 0) {
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(tr.x, tr.y, R * 0.9, 0, TAU); ctx.stroke();
      }
    }

    // Шарики.
    const frozen = st.fx.stop > 0;
    for (const ch of st.chains) {
      const P = L.paths[ch.p];
      for (let i = ch.balls.length - 1; i >= 0; i--) {
        const b = ch.balls[i];
        if (b.s < -R) continue;
        let bx = b.x, by = b.y;
        if (b.w < 1 && b.fx !== undefined) { bx = b.fx + (b.x - b.fx) * b.w; by = b.fy + (b.y - b.fy) * b.w; }
        const p = toScreen(V, bx, by);
        let fade = 1;
        if (b.s > P.len) fade = Math.max(0, 1 - (b.s - P.len) / D);
        ctx.globalAlpha = fade;
        ball(ctx, dpr, p.x, p.y, b.c, b.s / R);
        if (b.b) {
          const pulse = 0.5 + 0.5 * Math.sin(o.t * 6 + b.id);
          ctx.setTransform(dpr, 0, 0, dpr, p.x * dpr, p.y * dpr);
          ctx.strokeStyle = `rgba(255,236,120,${0.6 + 0.4 * pulse})`;
          ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(0, 0, R * V.k + 2 + pulse * 2, 0, TAU); ctx.stroke();
          ctx.font = `${Math.round(R * V.k * 1.05)}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(F.BONUS[b.b].icon, 0, 1);
        }
        if (frozen) {
          ctx.setTransform(dpr, 0, 0, dpr, p.x * dpr, p.y * dpr);
          ctx.fillStyle = 'rgba(200,235,255,.45)';
          ctx.beginPath(); ctx.arc(0, 0, R * V.k, 0, TAU); ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
    }
    // Летящие шарики.
    for (const sh of st.shots) {
      const p = toScreen(V, sh.x, sh.y);
      ball(ctx, dpr, p.x, p.y, sh.c, o.t * 12);
    }

    // Брёвна поверх начала дорожек — шарики выкатываются из них.
    boardTransform(ctx, V, dpr);
    for (const P of L.paths) log(ctx, P);

    // Лягушонок.
    boardTransform(ctx, V, dpr);
    const base = ctx.getTransform();
    frog(ctx, L, {
      aim: st.aim, kick: o.kick, mood: o.mood, blink: o.blink,
      cur: st.over ? null : st.ammo[0], next: st.over ? null : st.ammo[1],
      drawBall(lx, ly, c, scale) {
        // Шарик в системе координат лягушонка → экран.
        const m = ctx.getTransform();
        const px = (m.a * lx + m.c * ly + m.e) / dpr, py = (m.b * lx + m.d * ly + m.f) / dpr;
        ball(ctx, dpr, px, py, c, 0, scale);
        ctx.setTransform(m);
      },
    });
    ctx.setTransform(base);

    // Искры и надписи.
    for (const q of o.parts) {
      const p = toScreen(V, q.x, q.y);
      ctx.setTransform(dpr, 0, 0, dpr, p.x * dpr, p.y * dpr);
      ctx.globalAlpha = Math.max(0, q.life / q.max);
      ctx.fillStyle = q.color;
      ctx.beginPath(); ctx.arc(0, 0, q.r * V.k, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const q of o.texts) {
      const p = toScreen(V, q.x, q.y);
      const a = Math.min(1, q.life / 20);
      ctx.setTransform(dpr, 0, 0, dpr, p.x * dpr, (p.y - (q.max - q.life) * 0.6) * dpr);
      ctx.globalAlpha = a;
      ctx.font = `900 ${q.size || 22}px Nunito, system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(30,30,60,.75)'; ctx.lineJoin = 'round';
      ctx.strokeText(q.text, 0, 0);
      ctx.fillStyle = q.color || '#fff';
      ctx.fillText(q.text, 0, 0);
    }
    ctx.globalAlpha = 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  const api = { BALLS, THEMES, layout, toScreen, toBoard, frame, ball };
  root.FrogDraw = api;
})(this);
