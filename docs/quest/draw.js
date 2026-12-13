// «Бродилка»: рисование на canvas. Правила — в quest.js, игра — в game.js.
//
// Карта 600×900 рисуется в свободной части экрана; если та шире, чем выше, карта повёрнута (верх — слева).
// Значки и фишки всегда стоят прямо. Фон с дорогой и клетками рисуется один раз и хранится картинкой.
(function (root) {
  'use strict';

  const Q = root.Quest;
  const { W, H, S } = Q;
  const TAU = Math.PI * 2;
  const EMOJI = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", system-ui, sans-serif';
  const PLAYER_COLORS = ['#e03131', '#1c7ed6', '#f59f00', '#9c36b5'];

  // Цвет клетки: заливка и обводка.
  const KIND = {
    good: ['#e6fbe0', '#40a050'],
    bad: ['#ffe8e6', '#e03e3e'],
    duel: ['#fff1c9', '#e8890c'],
    bridge: ['#fff6cf', '#e0a800'],
    slide: ['#e3f1ff', '#3d8bd9'],
    plain: ['#fffaf0', 'rgba(90,70,40,.35)'],
  };
  const kindOf = (t) => Q.GOOD.includes(t) ? 'good' : t === 'duel' ? 'duel' : Q.BAD.includes(t) ? 'bad' : KIND[t] ? t : 'plain';

  // ---------- Раскладка ----------

  // area — свободный прямоугольник экрана { x, y, w, h } в CSS-пикселях.
  function layout(area) {
    const kp = Math.min(area.w / W, area.h / H), kr = Math.min(area.w / H, area.h / W);
    const rot = kr > kp * 1.05;
    const k = rot ? kr : kp;
    const bw = (rot ? H : W) * k, bh = (rot ? W : H) * k;
    return { rot, k, ox: area.x + (area.w - bw) / 2, oy: area.y + (area.h - bh) / 2 };
  }
  function toScreen(V, x, y) {
    return V.rot ? { x: V.ox + y * V.k, y: V.oy + (W - x) * V.k } : { x: V.ox + x * V.k, y: V.oy + y * V.k };
  }

  function emoji(g, e, x, y, size) {
    g.font = `${Math.round(size)}px ${EMOJI}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(e, x, y + size * 0.05);
  }

  // Дуга моста или обрыва: от клетки a к клетке b, выгнута вбок.
  function arc(V, a, b) {
    const p = toScreen(V, a.x, a.y), q = toScreen(V, b.x, b.y);
    const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2, dx = q.x - p.x, dy = q.y - p.y;
    return { p, q, c: { x: mx - dy * 0.35, y: my + dx * 0.35 } };
  }
  function arcPoint(A, t) {
    const u = 1 - t;
    return { x: u * u * A.p.x + 2 * u * t * A.c.x + t * t * A.q.x, y: u * u * A.p.y + 2 * u * t * A.c.y + t * t * A.q.y };
  }

  // ---------- Фон ----------

  let bg = null, bgKey = '';
  function background(B, V, dpr, cw, ch) {
    const key = `${B.seed}|${B.adv}|${JSON.stringify(V)}|${dpr}|${cw}|${ch}`;
    if (bg && bgKey === key) return bg;
    const A = Q.byId(B.adv), L = A.look;
    const cv = document.createElement('canvas');
    cv.width = cw; cv.height = ch;
    const g = cv.getContext('2d');
    g.scale(dpr, dpr);
    g.fillStyle = L.bg;
    g.fillRect(0, 0, cw, ch);
    const k = V.k, R = S * 0.36 * k;
    // Пятна другого оттенка — чтобы фон не был плоским.
    const rnd = Q.rng(B.seed * 7 + 3);
    g.fillStyle = L.bg2;
    for (let i = 0; i < 26; i++) {
      const p = toScreen(V, rnd() * W, rnd() * H);
      g.beginPath(); g.ellipse(p.x, p.y, (40 + rnd() * 70) * k, (25 + rnd() * 45) * k, rnd() * 3, 0, TAU); g.fill();
    }
    if (L.dark) {
      for (let i = 0; i < 90; i++) {
        const p = toScreen(V, rnd() * W, rnd() * H);
        g.fillStyle = `rgba(255,255,255,${0.3 + rnd() * 0.6})`;
        g.beginPath(); g.arc(p.x, p.y, (0.8 + rnd() * 1.8) * Math.max(0.6, k), 0, TAU); g.fill();
      }
    }
    // Украшения.
    for (const d of B.deco) {
      const p = toScreen(V, d.x, d.y);
      emoji(g, d.e, p.x, p.y, S * 0.5 * k * d.s);
    }
    // Дорога: обводка, потом сама дорога.
    const road = (width, color) => {
      g.strokeStyle = color; g.lineWidth = width; g.lineCap = 'round'; g.lineJoin = 'round';
      for (const c of B.cells) for (const nx of c.next) {
        const a = toScreen(V, c.x, c.y), b = toScreen(V, B.cells[nx].x, B.cells[nx].y);
        g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
      }
    };
    road(S * 0.5 * k, L.edge);
    road(S * 0.38 * k, L.road);
    // Мосты и обрывы — пунктирные дуги со стрелкой.
    for (const l of B.links) {
      const A2 = arc(V, B.cells[l.from], B.cells[l.to]);
      const col = l.kind === 'bridge' ? '#f2a900' : '#2f7fd0';
      g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = Math.max(4, 9 * k);
      g.setLineDash([]);
      g.beginPath(); g.moveTo(A2.p.x, A2.p.y); g.quadraticCurveTo(A2.c.x, A2.c.y, A2.q.x, A2.q.y); g.stroke();
      g.strokeStyle = col; g.lineWidth = Math.max(2.5, 5.5 * k);
      g.setLineDash([12 * k + 4, 9 * k + 3]);
      g.beginPath(); g.moveTo(A2.p.x, A2.p.y); g.quadraticCurveTo(A2.c.x, A2.c.y, A2.q.x, A2.q.y); g.stroke();
      g.setLineDash([]);
      // Стрелка у конца.
      const e = arcPoint(A2, 0.8), f = arcPoint(A2, 0.97), ang = Math.atan2(f.y - e.y, f.x - e.x), s = Math.max(9, 18 * k);
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(f.x, f.y);
      g.lineTo(f.x - Math.cos(ang - 0.5) * s, f.y - Math.sin(ang - 0.5) * s);
      g.lineTo(f.x - Math.cos(ang + 0.5) * s, f.y - Math.sin(ang + 0.5) * s);
      g.closePath(); g.fill();
    }
    // Клетки.
    for (const c of B.cells) {
      const p = toScreen(V, c.x, c.y);
      if (c.id === B.finish) {
        g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.arc(p.x + 2, p.y + 4, R * 1.45, 0, TAU); g.fill();
        g.fillStyle = '#fff3bf'; g.strokeStyle = '#f2a900'; g.lineWidth = Math.max(3, 6 * k);
        g.beginPath(); g.arc(p.x, p.y, R * 1.4, 0, TAU); g.fill(); g.stroke();
        emoji(g, A.goal[0], p.x, p.y, R * 1.9);
        continue;
      }
      const [fill, ring] = c.id === B.start ? ['#ffffff', '#2f9e44'] : KIND[kindOf(c.type)];
      g.fillStyle = 'rgba(0,0,0,.16)'; g.beginPath(); g.arc(p.x + 1.5, p.y + 3, R, 0, TAU); g.fill();
      g.fillStyle = fill; g.strokeStyle = ring; g.lineWidth = Math.max(2, 4 * k);
      g.beginPath(); g.arc(p.x, p.y, R, 0, TAU); g.fill(); g.stroke();
      if (c.id === B.start) emoji(g, '🚩', p.x, p.y, R * 1.1);
      else if (c.type && A.cells[c.type]) emoji(g, A.cells[c.type][0], p.x, p.y, R * 1.15);
      else if (!c.branch) {
        // Номер клетки на основной дороге — как на настоящей игре.
        g.fillStyle = 'rgba(90,70,40,.45)';
        g.font = `900 ${Math.round(R * 0.8)}px Nunito, system-ui, sans-serif`;
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(String(c.id), p.x, p.y + R * 0.04);
      } else {
        g.fillStyle = 'rgba(90,70,40,.3)';
        g.beginPath(); g.arc(p.x, p.y, R * 0.16, 0, TAU); g.fill();
      }
    }
    bg = cv; bgKey = key;
    return cv;
  }

  // ---------- Кадр ----------

  // o: { B, st, V, dpr, t, pos: [{x,y,hop}] (фишки в координатах карты), choose: [id…] | null, parts }
  function frame(canvas, o) {
    const g = canvas.getContext('2d');
    const { B, st, V, dpr } = o;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(background(B, V, dpr, canvas.width, canvas.height), 0, 0);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const k = V.k, R = S * 0.36 * k;
    // Развилка: куда можно пойти.
    if (o.choose) {
      const pulse = 0.5 + 0.5 * Math.sin(o.t * 6);
      for (const id of o.choose) {
        const c = B.cells[id], p = toScreen(V, c.x, c.y);
        g.strokeStyle = `rgba(255,255,255,${0.6 + 0.4 * pulse})`; g.lineWidth = 5 + pulse * 3;
        g.beginPath(); g.arc(p.x, p.y, R * (1.15 + pulse * 0.12), 0, TAU); g.stroke();
        g.strokeStyle = '#2f9e44'; g.lineWidth = 3;
        g.beginPath(); g.arc(p.x, p.y, R * (1.15 + pulse * 0.12), 0, TAU); g.stroke();
        emoji(g, '👆', p.x + R * 0.7, p.y + R * 0.75, R * 0.9);
      }
    }
    // Фишки: если на одной клетке несколько, они расступаются.
    const groups = new Map();
    o.pos.forEach((q, i) => {
      if (!q) return;
      const key = `${Math.round(q.x)}|${Math.round(q.y)}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(i);
    });
    const order = o.pos.map((_, i) => i).filter((i) => o.pos[i]).sort((a, b) => (a === st.turn) - (b === st.turn));
    for (const i of order) {
      const q = o.pos[i], grp = groups.get(`${Math.round(q.x)}|${Math.round(q.y)}`) || [i];
      let dx = 0, dy = 0;
      if (grp.length > 1) {
        const a = grp.indexOf(i) / grp.length * TAU - Math.PI / 2;
        dx = Math.cos(a) * R * 0.55; dy = Math.sin(a) * R * 0.55;
      }
      const p = toScreen(V, q.x, q.y);
      const mine = i === st.turn && st.phase !== 'over';
      const tr = R * (mine ? 0.78 : 0.62);
      const x = p.x + dx, y = p.y + dy - (q.hop || 0) * R * 0.9 - (mine ? Math.abs(Math.sin(o.t * 3)) * R * 0.12 : 0);
      g.fillStyle = 'rgba(0,0,0,.25)';
      g.beginPath(); g.ellipse(p.x + dx, p.y + dy + tr * 0.75, tr * 0.8, tr * 0.3, 0, 0, TAU); g.fill();
      g.fillStyle = PLAYER_COLORS[i];
      g.strokeStyle = '#fff'; g.lineWidth = Math.max(2, tr * 0.14);
      g.beginPath(); g.arc(x, y, tr, 0, TAU); g.fill(); g.stroke();
      emoji(g, Q.byId(B.adv).heroes[st.players[i].hero][0], x, y, tr * 1.25);
    }
    // Искры.
    for (const s of o.parts) {
      const p = toScreen(V, s.x, s.y);
      g.globalAlpha = Math.max(0, s.life / s.max);
      if (s.e) emoji(g, s.e, p.x, p.y, s.size * k);
      else { g.fillStyle = s.color; g.beginPath(); g.arc(p.x, p.y, s.size * k, 0, TAU); g.fill(); }
    }
    g.globalAlpha = 1;
  }

  // Какая клетка под точкой экрана (или -1).
  function cellAt(B, V, sx, sy) {
    let best = -1, bd = S * 0.5 * V.k;
    for (const c of B.cells) {
      const p = toScreen(V, c.x, c.y), d = Math.hypot(p.x - sx, p.y - sy);
      if (d < bd) { bd = d; best = c.id; }
    }
    return best;
  }

  root.QuestDraw = { PLAYER_COLORS, layout, toScreen, frame, cellAt, arc, arcPoint };
})(this);
