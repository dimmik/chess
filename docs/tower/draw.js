// «Башня»: рисование. Настоящая перспектива на обычном canvas: камера смотрит на башню сбоку,
// поэтому у полок ниже глаз виден верх, а у полок выше — низ. Правил игры здесь нет.
(function () {
  'use strict';

  const E = window.Tower;
  const { N, T, HH } = E;
  const TAU = Math.PI * 2;
  const R = N / TAU;            // радиус стены (окружность — N клеток)
  const RO = R + 0.95;          // край полок
  const RH = R + 0.52;          // где идут герой и монстры
  const DC = 17;                // от камеры до оси башни
  const THICK = 0.3;
  const HORIZON = R / DC;       // косинус угла, за которым стена уже не видна

  const THEMES = {
    garden: { sky: ['#7cc9f5', '#e9f8ff'], far: '#a8d8a0', near: '#7fc07a', wall: ['#a9744a', '#b98253', '#9c6940'], band: '#7d5233', ledge: '#8a5a38', top: '#6cc24a', ground: '#78c850', soil: '#8a6242', drop: '#8a5a2b', glow: '#ffe27a' },
    autumn: { sky: ['#f7b267', '#fff0d0'], far: '#e0a070', near: '#c9774a', wall: ['#f6e7cb', '#f1dfbd', '#f9eed8'], band: '#c8553d', ledge: '#8c4a36', top: '#f0a030', ground: '#d99a4e', soil: '#7c5138', drop: '#3f8fd6', glow: '#ffd27a' },
    winter: { sky: ['#8fb8e8', '#eef6ff'], far: '#c9def5', near: '#a9c8ea', wall: ['#a7d3f2', '#93c5ea', '#b9e0f8'], band: '#6ea7d8', ledge: '#6f9cc9', top: '#ffffff', ground: '#f4faff', soil: '#7fa3c7', drop: '#d8f3ff', glow: '#fff2a8' },
    swamp: { sky: ['#4d7a70', '#b9d0b0'], far: '#5f8f7a', near: '#47705f', wall: ['#5d7f55', '#54744d', '#678a5d'], band: '#3f5c43', ledge: '#4a4f3a', top: '#9bc53d', ground: '#6d8f4e', soil: '#4a4a38', drop: '#9be564', glow: '#d6ff8a' },
    storm: { sky: ['#2c3355', '#7a83a8'], far: '#3d466e', near: '#2d3558', wall: ['#b87446', '#a9683d', '#c58150'], band: '#6e4330', ledge: '#555f80', top: '#8fd0c8', ground: '#59648a', soil: '#3a4062', drop: '#74b9ff', glow: '#ffd166' },
    stars: { sky: ['#120f36', '#4b2f7f'], far: '#2b2059', near: '#3a2a73', wall: ['#4a3a8f', '#42337f', '#53429c'], band: '#8f6fe0', ledge: '#6b55b8', top: '#f7a8e0', ground: '#6a55b5', soil: '#33265f', drop: '#ffb347', glow: '#ffe9a0' },
  };
  const PAIR = ['#ff6b6b', '#4dabf7', '#51cf66', '#cc5de8', '#ff922b', '#22b8cf'];

  // ---------- Цвета ----------

  const cache = new Map();
  // Осветлить (k > 1) или затемнить (k < 1) цвет '#rrggbb'.
  function shade(hex, k) {
    const q = Math.round(k * 24), key = hex + q;
    let v = cache.get(key);
    if (!v) {
      const n = parseInt(hex.slice(1), 16), f = q / 24;
      const ch = (x) => Math.round(f <= 1 ? x * f : x + (255 - x) * Math.min(1, f - 1));
      v = `rgb(${ch(n >> 16)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
      cache.set(key, v);
    }
    return v;
  }
  // Свет падает слева спереди.
  const light = (a) => 0.5 + 0.55 * Math.max(0, Math.cos(a + 0.35));
  // Постоянное «случайное» число для клетки, 0..1.
  function hash(a, b) {
    let v = Math.imul(a + 101, 0x9e3779b1) ^ Math.imul(b + 57, 0x85ebca77);
    v = Math.imul(v ^ (v >>> 15), 0x2c1b3ced);
    v = Math.imul(v ^ (v >>> 12), 0x297a2d39);
    return ((v ^ (v >>> 15)) >>> 0) / 4294967296;
  }

  let ctx = null, W = 0, H = 0, cx = 0, cy = 0, F = 1, camX = 0, camY = 0;

  const ang = (x) => E.wrap(x - camX) / N * TAU;
  const P = [0, 0, 0]; // x, y на экране и масштаб (px на клетку)
  function proj(r, a, y) {
    const k = F / (DC - r * Math.cos(a));
    P[0] = cx + r * Math.sin(a) * k;
    P[1] = cy - (y - camY) * k;
    P[2] = k;
    return P;
  }
  function poly(color, ...pts) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i += 3) {
      proj(pts[i], pts[i + 1], pts[i + 2]);
      if (i) ctx.lineTo(P[0], P[1]); else ctx.moveTo(P[0], P[1]);
    }
    ctx.closePath();
    ctx.fill();
  }
  const oval = (x, y, rx, ry, color, rot = 0) => { ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, TAU); ctx.fill(); };
  const line = (color, w, ...p) => {
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(p[0], p[1]);
    for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
    ctx.stroke();
  };
  const tri3 = (color, ...p) => { ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[2], p[3]); ctx.lineTo(p[4], p[5]); ctx.closePath(); ctx.fill(); };
  function rrect(x, y, w, h, r, color) { ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); }
  function glow(x, y, r, color, alpha) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color); g.addColorStop(1, color + '00');
    ctx.globalAlpha = alpha; ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r); ctx.globalAlpha = 1;
  }
  function star(x, y, r, color, rot) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const q = i % 2 ? r * 0.48 : r, a = rot + i * Math.PI / 5 - Math.PI / 2;
      ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    }
    ctx.closePath();
    ctx.fill();
  }

  // ---------- Небо и земля ----------

  function drawSky(L, th, t) {
    const up = Math.min(1, camY / (L.top + 4));
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, shade(th.sky[0], 1 - 0.25 * up));
    g.addColorStop(1, th.sky[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const turn = camX / N;
    if (L.theme === 'stars' || L.theme === 'storm') {
      const n = L.theme === 'stars' ? 90 : 25;
      for (let i = 0; i < n; i++) {
        const x = E.mod(hash(i, 1) - turn * (0.5 + hash(i, 4)), 1) * W, y = E.mod(hash(i, 2) + camY * 0.004, 1) * H;
        ctx.globalAlpha = 0.4 + 0.5 * Math.abs(Math.sin(t / 50 + i));
        oval(x, y, 0.7 + hash(i, 3) * 1.5, 0.7 + hash(i, 3) * 1.5, '#fff');
      }
      ctx.globalAlpha = 1;
    }
    if (L.theme === 'stars') {
      const x = E.mod(0.8 - turn * 0.6, 1.4) * W - 0.2 * W, y = H * 0.2 + camY * 2, r = Math.min(W, H) * 0.09;
      oval(x, y, r, r, '#ffd6a5');
      ctx.save(); ctx.translate(x, y); ctx.rotate(-0.35);
      ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = r * 0.14; ctx.beginPath(); ctx.ellipse(0, 0, r * 1.75, r * 0.4, 0, 0, TAU); ctx.stroke();
      ctx.restore();
    } else {
      for (let i = 0; i < 7; i++) {
        const s = (26 + 30 * hash(i, 7)) * Math.max(1, W / 700);
        const x = E.mod(hash(i, 5) - turn * (0.7 + 0.5 * hash(i, 8)) + t * 0.00004 * (1 + i % 3), 1) * (W + 6 * s) - 3 * s;
        const y = E.mod(hash(i, 6) * 1.2 + camY * 0.02, 1.2) * H - s;
        ctx.globalAlpha = L.theme === 'storm' ? 0.28 : 0.6;
        const c = L.theme === 'storm' ? '#1d2240' : '#ffffff';
        oval(x, y, s * 1.5, s * 0.42, c); oval(x - s * 0.5, y - s * 0.25, s * 0.62, s * 0.45, c); oval(x + s * 0.45, y - s * 0.32, s * 0.75, s * 0.55, c);
      }
      ctx.globalAlpha = 1;
    }
    // Далёкие холмы: при подъёме уходят вниз, при повороте башни — вбок.
    for (const [color, base, amp, par, f] of [[th.far, 0.60, 0.08, 1, 3], [th.near, 0.70, 0.06, 2, 5]]) {
      const y0 = H * base + camY * 9 * par;
      if (y0 - H * amp > H) continue;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let i = 0; i <= 24; i++) {
        const q = i / 24, a = (q * 0.6 + turn * par) * TAU;
        ctx.lineTo(q * W, y0 - H * amp * (0.5 * Math.sin(a * f) + 0.3 * Math.sin(a * (f + 3) + 1)));
      }
      ctx.lineTo(W, H);
      ctx.fill();
    }
  }

  // Летающий остров, на котором стоит башня.
  function drawIsland(th) {
    const r = 7.6;
    proj(0, 0, 0);
    if (P[1] - camY * 4 > H * 1.6) return;
    const ring = [];
    for (let i = 0; i < 40; i++) { proj(r, i / 40 * TAU, 0); ring.push([P[0], P[1]]); }
    const left = ring[30], right = ring[10];
    proj(0, 0, -7);
    ctx.fillStyle = th.soil;
    ctx.beginPath(); ctx.moveTo(left[0], left[1]);
    ctx.quadraticCurveTo(left[0] * 0.75 + P[0] * 0.25, P[1], P[0], P[1]);
    ctx.quadraticCurveTo(right[0] * 0.75 + P[0] * 0.25, P[1], right[0], right[1]);
    ctx.fill();
    ctx.fillStyle = th.ground;
    ctx.beginPath(); ring.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.fill();
    ctx.strokeStyle = shade(th.ground, 0.8); ctx.lineWidth = 3; ctx.stroke();
    for (let i = 0; i < 26; i++) { // травинки и камешки
      proj(R + 1.3 + hash(i, 31) * 2.2, hash(i, 30) * TAU - camX / N * TAU, 0);
      oval(P[0], P[1], P[2] * 0.12, P[2] * 0.05, shade(th.ground, i % 2 ? 0.85 : 1.25));
    }
  }

  // ---------- Стена ----------

  function drawWall(L, th, y0, y1, t) {
    const top = L.top + 3;
    const lo = Math.max(0, y0), hi = Math.min(top, y1);
    if (hi <= lo) return;
    const FACETS = N * 2;
    const first = Math.floor((camX - N / 4) * 2), last = Math.ceil((camX + N / 4) * 2);
    for (let f = first; f <= last; f++) {
      const a0 = (f / 2 - camX) / N * TAU, a1 = ((f + 1) / 2 - camX) / N * TAU, am = (a0 + a1) / 2;
      if (Math.cos(am) < HORIZON - 0.05) continue;
      const id = E.mod(f, FACETS);
      const base = L.theme === 'garden' || L.theme === 'winter' ? th.wall[id % 3] : th.wall[0];
      poly(shade(base, light(am)), R, a0 - 0.004, lo, R, a1 + 0.004, lo, R, a1 + 0.004, hi, R, a0 - 0.004, hi);
    }
    const cell = (c, r, color, k, x0, yb, x1, yt) => {
      const a0 = ang(c + x0), a1 = ang(c + x1);
      poly(shade(color, light((a0 + a1) / 2) * k), R, a0, r + yb, R, a1, r + yb, R, a1, r + yt, R, a0, r + yt);
    };
    const round = (x, y, rx, ry, color, lit = false) => {
      const pts = [];
      for (let i = 0; i < 18; i++) pts.push(R + 0.01, ang(x) + Math.cos(i / 18 * TAU) * rx / N * TAU, y + Math.sin(i / 18 * TAU) * ry);
      poly(lit ? color : shade(color, light(ang(x))), ...pts);
    };
    const c0 = Math.floor(camX - N / 4) - 1, c1 = Math.ceil(camX + N / 4) + 1;
    for (let cc = c0; cc <= c1; cc++) {
      const c = E.mod(cc, N), am = ang(c + 0.5);
      if (Math.cos(am) < HORIZON + 0.03) continue;
      for (let r = Math.floor(lo); r < hi; r++) {
        const q = hash(c, r);
        if (L.theme === 'garden') {
          if (r % 7 === 6) cell(c, r, th.band, 1, 0, 0.35, 1, 0.65);
          if (q < 0.1) for (let i = 0; i < 4; i++) round(c + 0.2 + hash(c + i, r) * 0.7, r + 0.15 + hash(c, r + i * 7) * 0.8, 0.19, 0.13, i % 2 ? '#4f9d3a' : '#69bd4c');
          else if (q > 0.975) { round(c + 0.5, r + 0.5, 0.4, 0.44, th.band); round(c + 0.5, r + 0.5, 0.29, 0.33, th.glow, true); }
        } else if (L.theme === 'autumn') {
          if (E.mod(c * 2 + r * 2, 16) < 6) poly(shade(th.band, light(am)), R, ang(c), r, R, ang(c + 1), Math.max(0, r - 1), R, ang(c + 1), r, R, ang(c), r + 1);
          else if (q > 0.965) { round(c + 0.5, r + 0.5, 0.32, 0.42, '#7c5138'); round(c + 0.5, r + 0.5, 0.22, 0.32, th.glow, true); }
        } else if (L.theme === 'winter') {
          if (q > 0.7) poly(shade('#ffffff', 0.62 + 0.4 * light(am)), R, ang(c + 0.1), r + 0.1, R, ang(c + 0.9), r + 0.5, R, ang(c + 0.25), r + 0.9);
          else if (q < 0.35) poly(shade(th.band, light(am) * 1.05), R, ang(c + 0.2), r + 0.1, R, ang(c + 0.95), r + 0.85, R, ang(c + 0.6), r + 0.15);
        } else if (L.theme === 'swamp') {
          const off = r % 2 ? 0.5 : 0;
          if (q < 0.55) round(c + 0.25 + off / 2, r + 0.45, 0.4, 0.36, th.wall[q < 0.28 ? 2 : 1]);
          if (q > 0.93) { // светящиеся грибы
            cell(c, r, '#e9e3c8', 1, 0.45, 0.2, 0.57, 0.55); round(c + 0.51, r + 0.6, 0.28, 0.17, '#7ae7c7', true);
          }
        } else if (L.theme === 'storm') {
          if (r % 3 === 0) cell(c, r, th.band, 1, 0, 0, 1, 0.1);
          if (c % 3 === 0) cell(c, r, th.band, 1, 0, 0, 0.1, 1);
          if (r % 3 === 1 && c % 3 === 1 && q > 0.72) { cell(c, r, '#33240f', 1, 0.1, 0.02, 0.9, 1.0); cell(c, r, th.glow, 1.35, 0.2, 0.12, 0.8, 0.9); }
          else if (c % 3 === 0 && r % 3 === 0) round(c + 0.3, r + 0.35, 0.09, 0.09, th.wall[2]);
        } else {
          if (q < 0.22) round(c + 0.5, r + 0.5, 0.06 + q * 0.3, 0.06 + q * 0.3, '#ffffff', true);
          if (r % 9 === 4) cell(c, r, th.band, 1, 0, 0.4, 1, 0.55);
        }
      }
    }
    // Двери: пара одного цвета — это один ход.
    L.doors.forEach((d, i) => {
      const a = ang(d.x);
      if (Math.cos(a) < HORIZON || d.y > hi || d.y + 2 < lo) return;
      const arch = (w, h, color, lit) => {
        const pts = [R + 0.02, a - w / N * TAU, d.y];
        for (let k = 0; k <= 8; k++) pts.push(R + 0.02, a - Math.cos(k / 8 * Math.PI) * w / N * TAU, d.y + h - w + Math.sin(k / 8 * Math.PI) * w);
        pts.push(R + 0.02, a + w / N * TAU, d.y);
        poly(lit ? color : shade(color, light(a)), ...pts);
      };
      arch(0.66, 1.75, PAIR[(i >> 1) % PAIR.length]);
      arch(0.5, 1.55, '#1c1a33', true);
      proj(R, a, d.y + 0.7);
      glow(P[0], P[1], P[2] * 0.75, PAIR[(i >> 1) % PAIR.length], 0.45 + 0.2 * Math.sin(t / 20));
    });
    // Рельсы подъёмников и паромов.
    for (const m of L.movers) {
      if (Math.max(m.ya, m.yb) < lo || Math.min(m.ya, m.yb) > hi) continue;
      const steps = m.ya === m.yb ? 10 : 1;
      ctx.lineCap = 'round';
      for (const side of m.ya === m.yb ? [0] : [0.35, 1.65]) {
        ctx.strokeStyle = 'rgba(30,30,60,.45)'; ctx.lineWidth = 3; ctx.setLineDash([7, 7]); ctx.beginPath();
        let on = false;
        for (let k = 0; k <= steps; k++) {
          const a = ang(m.xa + (m.xb - m.xa) * k / steps + (side || 1));
          if (Math.cos(a) < HORIZON) { on = false; continue; }
          proj(R + 0.03, a, (m.ya === m.yb ? m.ya - 0.15 : m.ya));
          if (on) ctx.lineTo(P[0], P[1]); else ctx.moveTo(P[0], P[1]);
          on = true;
          if (steps === 1 && k === 0) { proj(R + 0.03, a, m.yb); ctx.lineTo(P[0], P[1]); break; }
        }
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }
  }

  function drawCornice(L, th) {
    const y = L.top + 3, rim = R + 0.35, edge = Math.acos(rim / DC), n = 20;
    if (y < camY - 12 || y > camY + 16) return;
    if (camY < y - 0.1) { // снизу виден свес карниза
      for (let i = 0; i < n; i++) {
        const a0 = -edge + 2 * edge * i / n, a1 = -edge + 2 * edge * (i + 1) / n + 0.01;
        poly(shade(th.band, 0.6), R, a0, y - 0.1, rim, a0, y - 0.1, rim, a1, y - 0.1, R, a1, y - 0.1);
      }
    }
    for (let i = 0; i < n; i++) {
      const a0 = -edge + 2 * edge * i / n, a1 = -edge + 2 * edge * (i + 1) / n;
      poly(shade(th.band, light((a0 + a1) / 2)), rim, a0, y - 0.1, rim, a1 + 0.01, y - 0.1, rim, a1 + 0.01, y + 0.4, rim, a0, y + 0.4);
    }
    if (camY > y + 0.4) {
      const pts = [];
      for (let i = 0; i < 36; i++) pts.push(rim, i / 36 * TAU, y + 0.4);
      poly(shade(th.band, 1.2), ...pts);
    }
  }

  // Большой фонарь на вершине. Стоит на оси башни, поэтому снизу его частично закрывает стена.
  function drawLantern(L, th, lit, t) {
    const y = L.top + 3;
    if (y > camY + 24) return;
    proj(0, 0, y + 0.3);
    const x = P[0], b = P[1], s = P[2];
    if (lit > 0) glow(x, b - s * 1.6, s * (5 + 4 * lit + 0.2 * Math.sin(t / 8)), th.glow, 0.85 * lit);
    rrect(x - s * 1.25, b - s * 0.35, s * 2.5, s * 0.4, s * 0.1, '#4a3f55');
    rrect(x - s * 1.0, b - s * 2.7, s * 2, s * 2.4, s * 0.25, lit > 0 ? shade(th.glow, 1 + 0.5 * lit) : '#53607f');
    if (lit > 0) { // пламя
      const w = Math.sin(t / 5) * 0.06;
      oval(x, b - s * 1.25, s * 0.42, s * (0.75 + w), '#ff9f1c'); oval(x, b - s * 1.05, s * 0.24, s * (0.48 - w), '#fff3b0');
    } else line('#39425c', s * 0.08, x, b - s * 0.4, x, b - s * 0.95);
    for (const k of [-1, -0.33, 0.33, 1]) line('#4a3f55', s * 0.12, x + k * s, b - s * 0.35, x + k * s, b - s * 2.7);
    tri3('#d64545', x - s * 1.5, b - s * 2.6, x + s * 1.5, b - s * 2.6, x, b - s * 4.1);
    tri3('#b53232', x + s * 0.2, b - s * 2.6, x + s * 1.5, b - s * 2.6, x, b - s * 4.1);
    oval(x, b - s * 4.15, s * 0.2, s * 0.2, '#ffd166');
  }

  // ---------- Полки ----------

  // Кусок кольца: от угла a0 до a1, верх y, толщина h. left/right — рисовать ли торцы.
  function slab(a0, a1, y, h, r1, side, top, edge, left, right) {
    const am = (a0 + a1) / 2, k = light(am), parts = 2;
    if (left && Math.sin(a0) > -0.02) poly(shade(side, k * 0.72), R, a0, y, r1, a0, y, r1, a0, y - h, R, a0, y - h);
    if (right && Math.sin(a1) < 0.02) poly(shade(side, k * 0.72), R, a1, y, r1, a1, y, r1, a1, y - h, R, a1, y - h);
    for (let i = 0; i < parts; i++) {
      const q0 = a0 + (a1 - a0) * i / parts - 0.002, q1 = a0 + (a1 - a0) * (i + 1) / parts + 0.002;
      if (y < camY) poly(shade(top, 0.35 + k * 0.72), R, q0, y, r1, q0, y, r1, q1, y, R, q1, y);
      if (y - h > camY) poly(shade(side, k * 0.55), R, q0, y - h, r1, q0, y - h, r1, q1, y - h, R, q1, y - h);
      if (Math.cos((q0 + q1) / 2) > r1 / DC - 0.02) {
        poly(shade(side, k), r1, q0, y, r1, q1, y, r1, q1, y - h, r1, q0, y - h);
        if (edge) poly(shade(top, 0.2 + k * 0.8), r1, q0, y, r1, q1, y, r1, q1, y - edge, r1, q0, y - edge);
      }
    }
  }

  function drawLedge(L, s, th, c, r, t) {
    const i = r * N + c, type = L.tile[i];
    const left = !L.tile[r * N + E.mod(c - 1, N)], right = !L.tile[r * N + E.mod(c + 1, N)];
    let a0 = ang(c + 0.5) - 0.5 / N * TAU, a1 = a0 + TAU / N, y = r;
    let side = th.ledge, top = th.top, edge = 0.11;
    if (type === T.CRUMBLE) {
      const k = s.cr[L.cr[i]];
      if (k >= E.CR_HOLD) {
        const fall = k - E.CR_HOLD, back = E.CR_HOLD + E.CR_GONE - k;
        if (fall < 24) { y -= fall * fall * 0.004; ctx.globalAlpha = 1 - fall / 24; } else if (back < 40) ctx.globalAlpha = 0.5 * (1 - back / 40); else return;
      } else if (k) y += Math.sin(t * 1.3 + c) * 0.035;
      side = '#c79a63'; top = '#e8c48c';
    } else if (type === T.ICE) { side = '#7cc7f0'; top = '#d9f6ff'; edge = 0.16; }
    else if (type === T.BELT_L || type === T.BELT_R) { side = '#4b5066'; top = '#70768f'; edge = 0; }
    slab(a0, a1, y, THICK, RO, side, top, edge, left, right);

    const front = Math.cos((a0 + a1) / 2) > 0.3;
    if (type === T.CRUMBLE && front) {
      for (const q of [0.25, 0.6, 0.85]) {
        proj(RO, a0 + (a1 - a0) * q, y); const x = P[0], yy = P[1];
        proj(RO, a0 + (a1 - a0) * (q + 0.1 * (hash(c, r) - 0.5)), y - THICK * 0.8);
        line('#7d5a33', 1.5, x, yy, (x + P[0]) / 2 + 2, (yy + P[1]) / 2, P[0], P[1]);
      }
    } else if ((type === T.BELT_L || type === T.BELT_R) && front) {
      const d = type === T.BELT_R ? 1 : -1, sh = E.mod(t * 0.034 * d, 0.5);
      for (let k = 0; k < 2; k++) {
        const q = sh + k * 0.5, w = 0.13 * d;
        poly('#ffd166', RO + 0.01, a0 + (q - w) * TAU / N, y - 0.04, RO + 0.01, a0 + (q + w) * TAU / N, y - 0.15, RO + 0.01, a0 + (q - w) * TAU / N, y - 0.26);
      }
    } else if (type === T.ICE && front) {
      poly('rgba(255,255,255,.7)', RO + 0.01, a0 + 0.25 * TAU / N, y - 0.05, RO + 0.01, a0 + 0.4 * TAU / N, y - 0.05, RO + 0.01, a0 + 0.2 * TAU / N, y - 0.25, RO + 0.01, a0 + 0.08 * TAU / N, y - 0.25);
    } else if (type === T.LEDGE && front && L.theme === 'winter') { // бахрома из снега
      for (const q of [0.2, 0.5, 0.8]) poly('#ffffff', RO + 0.01, a0 + (q - 0.12) * TAU / N, y - 0.08, RO + 0.01, a0 + (q + 0.12) * TAU / N, y - 0.08, RO + 0.01, a0 + q * TAU / N, y - 0.15 - 0.12 * hash(c * 3 + Math.round(q * 9), r));
    } else if (type === T.LEDGE && front && L.theme === 'garden' && hash(c, r + 99) < 0.3) { // цветок
      proj(RO - 0.15, a0 + 0.5 * TAU / N, y);
      const u = P[2];
      line('#3f8f2f', u * 0.04, P[0], P[1], P[0], P[1] - u * 0.22);
      oval(P[0], P[1] - u * 0.26, u * 0.09, u * 0.09, ['#ff8fab', '#ffd166', '#ffffff'][Math.floor(hash(c, r + 7) * 3)]);
      oval(P[0], P[1] - u * 0.26, u * 0.035, u * 0.035, '#e8590c');
    }
    ctx.globalAlpha = 1;
  }

  function drawMover(m, t) {
    const pos = E.moverPos(m, t, [0, 0]);
    const a0 = ang(pos[0] + m.w / 2) - m.w / 2 / N * TAU, step = TAU / N;
    for (let k = 0; k < m.w; k++) slab(a0 + k * step, a0 + (k + 1) * step, pos[1], 0.34, RO + 0.05, '#3f6fb5', '#8ec5ff', 0.1, k === 0, k === m.w - 1);
    const am = a0 + m.w * step / 2;
    if (Math.cos(am) > 0.3) {
      proj(RO + 0.07, am, pos[1] - 0.2);
      ctx.fillStyle = '#fff'; ctx.font = `900 ${P[2] * 0.26}px Nunito, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(m.ya === m.yb ? '◀ ▶' : '▲ ▼', P[0], P[1]);
    }
  }

  function drawBlock(th, b) {
    const a0 = ang(b.c + 0.5) - 0.5 / N * TAU;
    slab(a0, a0 + TAU / N, b.r + 1, 1, RO - 0.12, '#8d93a8', '#b9bfd1', 0.12, true, true);
  }

  // ---------- Герой, монстры и предметы: (0, 0) — точка под ногами, 1 — клетка, y вниз ----------

  function at(x, y, r, draw) {
    proj(r, ang(x), y);
    ctx.save();
    ctx.translate(P[0], P[1]);
    ctx.scale(P[2], P[2]);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    draw();
    ctx.restore();
  }

  // Котёнок-фонарщик: серый, в жёлтом дождевике и красном шарфе, с фонариком в лапе.
  function kitten(h, t) {
    const run = h.ground && Math.abs(h.vx) > 0.012;
    const ph = h.x * 5.2, sw = run ? Math.sin(ph) * 0.17 : h.ground ? 0 : 0.1;
    const bob = run ? Math.abs(Math.cos(ph)) * 0.04 : Math.sin(t / 22) * 0.012;
    const fur = '#8b96b8', dark = '#6d7799';
    ctx.scale(h.face, 1);
    if (!h.ground) ctx.rotate(h.vy > 0 ? -0.1 : 0.08);
    // хвост
    ctx.strokeStyle = dark; ctx.lineWidth = 0.1;
    ctx.beginPath(); ctx.moveTo(-0.15, -0.32); ctx.quadraticCurveTo(-0.48, -0.3, -0.42, -0.68 - Math.sin(t / 12) * 0.06); ctx.stroke();
    // лапы в сапожках
    for (const [side, color] of [[-1, dark], [1, fur]]) {
      const x = 0.09 * side + sw * side, up = h.ground ? (run ? Math.max(0, Math.cos(ph) * side) * 0.09 : 0) : 0.08;
      line(color, 0.12, 0.08 * side, -0.3, x, -0.08 - up);
      oval(x + 0.04, -0.06 - up, 0.1, 0.065, '#d64545');
    }
    ctx.translate(0, -bob);
    // дождевик
    ctx.fillStyle = '#ffc933';
    ctx.beginPath(); ctx.moveTo(-0.14, -0.72); ctx.lineTo(0.14, -0.72); ctx.quadraticCurveTo(0.24, -0.45, 0.27, -0.22);
    ctx.lineTo(-0.27, -0.22); ctx.quadraticCurveTo(-0.24, -0.45, -0.14, -0.72); ctx.fill();
    line('#e0a100', 0.035, -0.26, -0.24, 0.26, -0.24);
    oval(0.07, -0.42, 0.025, 0.025, '#8a6400'); oval(0.08, -0.55, 0.025, 0.025, '#8a6400');
    // фонарик в лапе
    const ly = -0.4 + Math.sin(ph) * (run ? 0.03 : 0.01);
    line('#ffc933', 0.1, 0.1, -0.6, 0.31, ly - 0.14);
    line('#4a3f55', 0.025, 0.33, ly - 0.14, 0.36, ly - 0.06);
    rrect(0.28, ly - 0.06, 0.17, 0.2, 0.04, '#fff0a0');
    ctx.strokeStyle = '#4a3f55'; ctx.lineWidth = 0.03; ctx.strokeRect(0.285, ly - 0.055, 0.16, 0.19);
    // голова
    tri3(fur, -0.26, -1.02, -0.2, -1.3, -0.03, -1.14); tri3(fur, 0.27, -1.02, 0.22, -1.3, 0.05, -1.14);
    tri3('#f5a9b8', -0.21, -1.08, -0.19, -1.23, -0.09, -1.14); tri3('#f5a9b8', 0.23, -1.08, 0.21, -1.23, 0.11, -1.14);
    oval(0.01, -0.95, 0.3, 0.24, fur);
    oval(0.06, -0.87, 0.16, 0.11, '#f4f1ea');
    const blink = t % 190 < 7;
    for (const x of [-0.06, 0.17]) {
      if (blink) line('#27304f', 0.03, x - 0.04, -0.97, x + 0.04, -0.97);
      else { oval(x, -0.97, 0.05, 0.065, '#27304f'); oval(x + 0.018, -0.992, 0.018, 0.02, '#fff'); }
    }
    oval(0.07, -0.895, 0.026, 0.018, '#e0607e');
    line('#5d6688', 0.014, 0.16, -0.88, 0.38, -0.9); line('#5d6688', 0.014, 0.16, -0.86, 0.37, -0.83);
    line('#5d6688', 0.014, -0.04, -0.88, -0.24, -0.9); line('#5d6688', 0.014, -0.04, -0.86, -0.23, -0.83);
    // шарф
    line('#d64545', 0.1, -0.15, -0.72, 0.15, -0.72);
    const fl = Math.sin(t / 7) * 0.05 - h.vx * h.face * 2 - h.vy * 0.6;
    line('#d64545', 0.085, -0.14, -0.7, -0.34, -0.66 + fl, -0.46, -0.6 + fl * 1.6);
  }

  const MONSTER = {
    slime(m, dir, t) {
      const k = 1 + Math.sin(t / 9) * 0.08;
      ctx.scale(dir, 1);
      ctx.fillStyle = '#5b3fa8';
      ctx.beginPath(); ctx.moveTo(-0.38 * k, 0);
      ctx.bezierCurveTo(-0.42 * k, -0.4 / k, -0.2, -0.58 / k, 0, -0.58 / k);
      ctx.bezierCurveTo(0.2, -0.58 / k, 0.42 * k, -0.4 / k, 0.38 * k, 0); ctx.fill();
      oval(-0.43 * k, -0.04, 0.08, 0.05, '#5b3fa8'); oval(-0.12, -0.42, 0.09, 0.05, '#9b83e0', -0.4);
      for (const x of [0.02, 0.22]) { oval(x, -0.3, 0.09, 0.11, '#fff'); oval(x + 0.03, -0.28, 0.045, 0.055, '#1d1440'); }
      line('#1d1440', 0.03, 0.05, -0.12, 0.13, -0.09, 0.22, -0.12);
    },
    burr(m, dir, t, x) {
      ctx.translate(0, -0.33);
      ctx.save(); ctx.rotate(x * 2.6);
      for (let i = 0; i < 12; i++) { ctx.rotate(TAU / 12); tri3(i % 2 ? '#2f6b3c' : '#418a4c', -0.1, -0.2, 0.1, -0.2, 0, -0.42); }
      ctx.restore();
      oval(0, 0, 0.27, 0.27, '#57a85f');
      for (const q of [-0.1, 0.1]) { oval(q, -0.03, 0.07, 0.08, '#fff'); oval(q + dir * 0.02, -0.02, 0.035, 0.045, '#20311f'); }
      line('#20311f', 0.035, -0.19, -0.15, -0.05, -0.1); line('#20311f', 0.035, 0.19, -0.15, 0.05, -0.1);
      line('#20311f', 0.03, -0.07, 0.13, 0, 0.1, 0.07, 0.13);
    },
    moth(m, dir, t) {
      ctx.translate(0, -0.22);
      ctx.scale(dir, 1);
      const f = 0.45 + 0.55 * Math.abs(Math.sin(t / 5));
      for (const q of [-1, 1]) {
        ctx.save(); ctx.scale(q * f, 1);
        oval(0.27, -0.12, 0.28, 0.2, '#f7b7d2', -0.5); oval(0.2, 0.12, 0.19, 0.14, '#ffd9a0', 0.5); oval(0.3, -0.14, 0.09, 0.07, '#c2559d');
        ctx.restore();
      }
      oval(0, 0.02, 0.11, 0.25, '#7a5a8c'); oval(0, -0.2, 0.15, 0.13, '#947aa6');
      for (const q of [-0.06, 0.08]) { oval(q, -0.21, 0.05, 0.06, '#fff'); oval(q + 0.01, -0.2, 0.025, 0.035, '#1d1440'); }
      line('#7a5a8c', 0.025, -0.05, -0.31, -0.13, -0.45); line('#7a5a8c', 0.025, 0.05, -0.31, 0.13, -0.45);
    },
  };

  function dropItem(L, th, m, y, danger, t) {
    if (!danger && y <= m.y + 0.01) { // брызги
      const q = E.mod(t + m.ph, m.per) - 50, since = q - Math.sqrt((m.top - m.y) / 0.003);
      if (since >= 0 && since < 18) at(m.x, m.y, RH, () => { for (const k of [-1, 0, 1]) oval(k * since * 0.02, -0.1 - Math.sin(since / 18 * Math.PI) * 0.2, 0.05, 0.05, th.drop); });
      return;
    }
    at(m.x + (danger ? 0 : Math.sin(t * 1.4) * 0.05), y, RH, () => {
      if (L.theme === 'winter') { tri3(th.drop, -0.15, -0.55, 0.15, -0.55, 0, 0.02); tri3('#8fd0f5', 0, -0.55, 0.15, -0.55, 0, 0.02); }
      else if (L.theme === 'stars') { tri3('rgba(255,120,60,.6)', -0.12, -0.2, 0.12, -0.2, 0, -0.75); oval(0, -0.15, 0.16, 0.16, th.drop); oval(-0.05, -0.18, 0.05, 0.05, '#c9622a'); }
      else if (L.theme === 'garden') { oval(0, -0.15, 0.13, 0.17, '#b07a3e'); oval(0, -0.28, 0.16, 0.09, '#6d4a26'); line('#6d4a26', 0.04, 0, -0.34, 0, -0.43); }
      else { tri3(th.drop, -0.12, -0.2, 0.12, -0.2, 0, -0.52); oval(0, -0.15, 0.14, 0.14, th.drop); oval(-0.05, -0.17, 0.03, 0.05, 'rgba(255,255,255,.8)'); }
    });
  }

  // Пружина: чуть покачивается, а сразу после прыжка вытягивается вслед за героем.
  function springItem(s, c, r, t) {
    const up = s.on === E.AIR && s.vy > 0.2 && s.y - r < 3 && Math.abs(E.wrap(s.x - c - 0.5)) < 1;
    const h = up ? 0.6 : 0.3 + Math.sin(t / 14) * 0.02;
    rrect(-0.34, -0.05, 0.68, 0.07, 0.03, '#4a3f55');
    const pts = [];
    for (let i = 0; i <= 6; i++) pts.push(i % 2 ? 0.2 : -0.2, -0.05 - (h - 0.05) * i / 6);
    line('#5c677d', 0.1, ...pts);
    line('#dfe6f2', 0.05, ...pts);
    rrect(-0.38, -h - 0.1, 0.76, 0.14, 0.07, '#e63946');
    rrect(-0.3, -h - 0.09, 0.6, 0.05, 0.025, '#ff8fa3');
  }

  function lampItem(th, lit, t, big) {
    if (big) ctx.scale(1.35, 1.35);
    if (lit) glow(0, -0.95, 1.0 + Math.sin(t / 9) * 0.06, th.glow, 0.8);
    line('#4a3f55', 0.08, 0, 0, 0, -0.75);
    rrect(-0.2, -0.04, 0.4, 0.06, 0.02, '#4a3f55');
    rrect(-0.15, -1.13, 0.3, 0.38, 0.06, lit ? '#fff3b0' : '#7a86a6');
    if (lit) oval(0, -0.92, 0.07, 0.12 + Math.sin(t / 5) * 0.015, '#ff9f1c');
    tri3('#4a3f55', -0.23, -1.11, 0.23, -1.11, 0, -1.34);
  }

  // ---------- Погода ----------

  function drawWeather(L, s, t, hx, hy, calmFx) {
    const w = L.weather, wind = E.windAt(L, t);
    const drift = E.mod(camX / N, 1) * W * 1.5;
    if (w === 'rain' || w === 'storm') {
      ctx.strokeStyle = 'rgba(200,225,255,.5)'; ctx.lineWidth = 1.6; ctx.beginPath();
      const n = Math.round(W * H / 9000), sl = wind * 16 - 3;
      for (let i = 0; i < n; i++) {
        const v = 11 + hash(i, 13) * 7, y = E.mod(hash(i, 11) * H + t * v + camY * 30, H + 30) - 30;
        const x = E.mod(hash(i, 12) * W - drift + y * sl / 16, W);
        ctx.moveTo(x, y); ctx.lineTo(x + sl, y + 16);
      }
      ctx.stroke();
    } else if (w === 'snow') {
      const n = Math.round(W * H / 6500);
      for (let i = 0; i < n; i++) {
        const z = 0.5 + hash(i, 23), y = E.mod(hash(i, 21) * H + t * z * 1.5 + camY * 30 * z, H + 10) - 5;
        oval(E.mod(hash(i, 22) * W - drift * z + Math.sin(t / 40 + i) * 12, W), y, 2.3 * z, 2.3 * z, 'rgba(255,255,255,.85)');
      }
    }
    if (E.WEATHER[w].wind && wind) { // порыв: полосы и листья
      const k = Math.abs(wind), d = Math.sign(wind);
      ctx.strokeStyle = `rgba(255,255,255,${0.4 * k})`; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.beginPath();
      for (let i = 0; i < 12; i++) {
        const len = 40 + hash(i, 41) * 70, x = E.mod(hash(i, 42) * W + d * t * (9 + hash(i, 43) * 7), W + 200) - 100;
        const y = hash(i, 44) * H + Math.sin(t / 25 + i) * 8;
        ctx.moveTo(x, y); ctx.quadraticCurveTo(x + len / 2, y - 7, x + len, y);
      }
      ctx.stroke();
      ctx.globalAlpha = k;
      for (let i = 0; i < 8; i++) {
        oval(E.mod(hash(i, 45) * W + d * t * (6 + i), W + 60) - 30, E.mod(hash(i, 46) * H + Math.sin(t / 18 + i * 2) * 30, H), 6, 3,
          L.theme === 'autumn' ? '#e8590c' : L.theme === 'stars' ? '#f7a8e0' : '#8fd14f', t / 10 + i);
      }
      ctx.globalAlpha = 1;
    }
    const veil = (color, inner, outer, alpha) => {
      const g = ctx.createRadialGradient(hx, hy, inner, hx, hy, outer);
      g.addColorStop(0, color + '00'); g.addColorStop(1, color + alpha);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    };
    const u = F / (DC - RH);
    if (w === 'fog') veil('#c9d6cc', u * 2.2, u * 6.5, 'f2');
    if (w === 'storm') {
      // Вспышка редкая и мягкая: плавно разгорается и гаснет, без мигания.
      const q = E.mod(t, 560), fl = calmFx || q > 70 ? 0 : Math.sin(q / 70 * Math.PI);
      veil('#0c1030', u * 2.4, u * 8, fl > 0.4 ? '66' : 'cc');
      if (fl > 0) {
        ctx.fillStyle = `rgba(210,220,255,${0.22 * fl})`; ctx.fillRect(0, 0, W, H);
        if (fl > 0.4) {
          let x = hash(Math.floor(t / 560), 71) < 0.5 ? W * 0.12 : W * 0.88, y = 0;
          ctx.strokeStyle = `rgba(255,250,210,${fl * 0.9})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, y);
          for (let i = 0; i < 7; i++) { x += (hash(i, Math.floor(t / 560)) - 0.5) * 60; y += H * 0.07; ctx.lineTo(x, y); }
          ctx.stroke();
        }
      }
    }
  }

  // ---------- Кадр ----------

  // view = { L, s, t, x, y, camX, camY, lit, parts, calmFx }: t, x, y — сглаженные между тактами.
  function frame(canvas, view) {
    const { L, s, t } = view, th = THEMES[L.theme];
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = canvas.clientWidth, ch = canvas.clientHeight;
    if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
      canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
    }
    ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    W = cw; H = ch; cx = W / 2; cy = H * (H > W ? 0.46 : 0.5);
    F = DC * Math.min(W / 10.4, H / 12.5, 62);
    camX = view.camX; camY = view.camY;

    const y0 = camY - (H - cy) / (F / DC) - 1, y1 = camY + cy / (F / DC) + 1; // что помещается по высоте
    drawSky(L, th, t);
    drawIsland(th);

    // Что где стоит: сзади рисуем до стены, спереди — после неё.
    const r0 = Math.max(1, Math.floor(y0)), r1 = Math.min(L.H - 1, Math.ceil(y1));
    const ledges = [], things = [];
    for (let r = r0; r <= r1; r++) {
      for (let c = 0; c < N; c++) if (L.tile[r * N + c]) ledges.push({ z: Math.cos(ang(c + 0.5)), draw: () => drawLedge(L, s, th, c, r, t) });
    }
    const pos = [0, 0, 0];
    for (const m of L.movers) {
      E.moverPos(m, t, pos);
      if (pos[1] > y0 && pos[1] < y1 + 1) ledges.push({ z: Math.cos(ang(pos[0] + m.w / 2)) + 0.001, draw: () => drawMover(m, t) });
    }
    const thing = (x, y, draw) => { if (y > y0 - 1 && y < y1 + 1) things.push({ z: Math.cos(ang(x)), draw }); };
    for (const b of L.blocks) thing(b.c + 0.5, b.r, () => drawBlock(th, b));
    for (const q of L.spikes) {
      thing(q.c + 0.5, q.r, () => at(q.c + 0.5, q.r, RH, () => {
        const k = Math.max(0.25, Math.cos(ang(q.c + 0.5)));
        for (const x of [-0.27, 0, 0.27]) { tri3('#c9d1e0', (x - 0.13) * k, 0.03, (x + 0.13) * k, 0.03, x * k, -0.5); tri3('#8f9ab3', x * k, 0.03, (x + 0.13) * k, 0.03, x * k, -0.5); }
      }));
    }
    for (let r = r0; r <= r1; r++) {
      for (let c = 0; c < N; c++) if (L.tile[r * N + c] === T.SPRING) thing(c + 0.5, r, () => at(c + 0.5, r, RH, () => springItem(s, c, r, t)));
    }
    L.lamps.forEach((q, i) => thing(q.x, q.y, () => at(q.x, q.y, R + 0.3, () => lampItem(th, i <= s.lamp, t))));
    thing(L.finish.x, L.finish.y, () => at(L.finish.x, L.finish.y, R + 0.3, () => lampItem(th, view.lit > 0, t, true)));
    L.stars.forEach((q, i) => {
      if (s.stars & (1 << i)) return;
      thing(q.x, q.y, () => at(q.x, q.y + Math.sin(t / 18 + i) * 0.08, RH, () => {
        glow(0, 0, 0.55, '#ffe066', 0.6);
        ctx.scale(0.55 + 0.45 * Math.abs(Math.cos(t / 30 + i)), 1);
        star(0, 0, 0.3, '#e0930a', 0); star(0, 0, 0.24, '#ffd43b', 0);
      }));
    });
    L.monsters.forEach((m, i) => {
      if (s.dead[i]) return;
      E.monsterPos(m, t, pos);
      const [x, y, danger] = pos;
      if (m.type === 'drop') { thing(x, y, () => dropItem(L, th, m, y, danger, t)); return; }
      E.monsterPos(m, t + 1, pos);
      const dir = E.wrap(pos[0] - x) >= 0 ? 1 : -1;
      thing(x, y, () => at(x, y, RH, () => MONSTER[m.type](m, dir, t, x)));
    });

    const order = (a, b) => a.z - b.z;
    ledges.sort(order); things.sort(order);
    const pass = (list, front) => { for (const q of list) if ((q.z > HORIZON) === front) q.draw(); };
    pass(ledges, false);
    pass(things, false);
    const above = camY > L.top + 3.4; // смотрим на вершину сверху — фонарь стоит на ней, снизу — за ней
    if (!above) drawLantern(L, th, view.lit, t);
    drawWall(L, th, y0, y1, t);
    drawCornice(L, th);
    if (above) drawLantern(L, th, view.lit, t);
    pass(ledges, true);
    pass(things, true);

    // Герой. В двери он уменьшается и исчезает, а потом появляется на той стороне.
    let size = 1;
    if (s.mode === 'door') size = s.dt < 12 ? 1 - s.dt / 12 : s.dt > E.DOOR_T - 12 ? 1 - (E.DOOR_T - s.dt) / 12 : 0;
    const blink = s.inv > 0 && s.mode === 'play' && Math.floor(t / 6) % 2 === 0;
    proj(RH, ang(view.x), view.y + HH / 2);
    const hx = P[0], hy = P[1];
    if (size > 0) {
      const r = s.mode === 'door' ? R + 0.52 * size : RH;
      at(view.x, view.y, r, () => {
        ctx.scale(size, size);
        glow(0.3 * s.face, -0.5, 1.1, '#ffe27a', 0.35);
        if (blink) ctx.globalAlpha = 0.45;
        kitten({ ground: s.on !== E.AIR, vx: s.vx, vy: s.vy, x: view.x, face: s.face }, t);
        ctx.globalAlpha = 1;
      });
    }
    for (const p of view.parts) {
      const a = ang(p.x);
      if (Math.cos(a) < 0.1) continue;
      proj(RH + 0.1, a, p.y);
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      if (p.star) star(P[0], P[1], P[2] * p.r, p.color, p.life / 9); else oval(P[0], P[1], P[2] * p.r, P[2] * p.r, p.color);
    }
    ctx.globalAlpha = 1;
    drawWeather(L, s, t, hx, hy, view.calmFx);

    // Слева — сколько осталось до вершины.
    const bh = Math.min(H * 0.4, 300), by = H * 0.5 - bh / 2 - (H > W ? H * 0.06 : 0), bx = 12;
    const mark = (y) => by + bh - Math.max(0, Math.min(1, y / L.top)) * bh;
    rrect(bx, by, 8, bh, 4, 'rgba(255,255,255,.45)');
    rrect(bx, mark(view.y), 8, by + bh - mark(view.y), 4, '#ff9f1c');
    L.lamps.forEach((q, i) => oval(bx + 4, mark(q.y), 5, 5, i <= s.lamp ? '#ffd43b' : '#66708f'));
    star(bx + 4, by - 8, 9, '#ffd43b', 0);
    oval(bx + 4, mark(view.y), 8, 8, '#fff'); oval(bx + 4, mark(view.y), 5.5, 5.5, '#d64545');
  }

  window.TowerDraw = { frame, THEMES };
})();
