// «Поляна»: рисование. Правил игры здесь нет — они в glade.js.
// Почти всё рисуется в клетках: (0, 0) — точка на земле под предметом, вверх — отрицательный y.
(function () {
  'use strict';

  const G = window.Glade;
  const { W, H } = G;
  const TAU = Math.PI * 2;
  let ctx = null;

  // ---------- Кисти ----------

  function hash(a, b = 0) {
    let v = Math.imul(a + 101, 0x9e3779b1) ^ Math.imul(b + 57, 0x85ebca77);
    v = Math.imul(v ^ (v >>> 15), 0x2c1b3ced);
    v = Math.imul(v ^ (v >>> 12), 0x297a2d39);
    return ((v ^ (v >>> 15)) >>> 0) / 4294967296;
  }
  const oval = (x, y, rx, ry, color, rot = 0) => { ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, TAU); ctx.fill(); };
  const line = (color, w, ...p) => {
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(p[0], p[1]);
    for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
    ctx.stroke();
  };
  const curve = (color, w, x0, y0, cx, cy, x1, y1) => { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(cx, cy, x1, y1); ctx.stroke(); };
  const arc = (color, w, x, y, r, a0, a1) => { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(x, y, r, a0, a1); ctx.stroke(); };
  const poly = (color, ...p) => { ctx.fillStyle = color; ctx.beginPath(); for (let i = 0; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.closePath(); ctx.fill(); };
  const rrect = (x, y, w, h, r, color) => { ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); };
  // Свечение — готовая картинка для каждого цвета: рисовать её намного быстрее, чем градиент.
  const glows = new Map();
  function glow(x, y, r, rgb, alpha) {
    let c = glows.get(rgb);
    if (!c) {
      c = document.createElement('canvas');
      c.width = c.height = 96;
      const q = c.getContext('2d'), g = q.createRadialGradient(48, 48, 0, 48, 48, 48);
      g.addColorStop(0, `rgba(${rgb},1)`); g.addColorStop(1, `rgba(${rgb},0)`);
      q.fillStyle = g; q.fillRect(0, 0, 96, 96);
      glows.set(rgb, c);
    }
    const was = ctx.globalAlpha;
    ctx.globalAlpha = was * Math.max(0, Math.min(1, alpha));
    ctx.drawImage(c, x - r, y - r, 2 * r, 2 * r);
    ctx.globalAlpha = was;
  }
  function at(x, y, k, draw) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(k, k);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    draw();
    ctx.restore();
  }
  const shadow = (rx, ry = rx * 0.4) => oval(0, 0.02, rx, ry, 'rgba(30,60,30,.22)');
  function heart(x, y, r, color) {
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x, y + r);
    ctx.bezierCurveTo(x - r * 1.6, y - r * 0.1, x - r * 0.7, y - r * 1.2, x, y - r * 0.35);
    ctx.bezierCurveTo(x + r * 0.7, y - r * 1.2, x + r * 1.6, y - r * 0.1, x, y + r); ctx.fill();
  }
  const drop = (x, y, r, color) => { ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x, y - r * 1.5); ctx.quadraticCurveTo(x + r * 1.3, y, x + r * 0.85, y + r * 0.4); ctx.arc(x, y + r * 0.25, r * 0.87, 0.2, Math.PI - 0.2); ctx.quadraticCurveTo(x - r * 1.3, y, x, y - r * 1.5); ctx.fill(); };

  // ---------- Вещи (в квадрате от −0.5 до 0.5) ----------

  const ICON = {
    can() {
      arc('#2b7fb8', 0.07, -0.02, -0.12, 0.2, Math.PI, TAU);
      arc('#2b7fb8', 0.07, -0.27, 0.1, 0.15, Math.PI * 0.5, Math.PI * 1.5);
      poly('#4aa8e0', -0.27, -0.14, 0.22, -0.14, 0.27, 0.34, -0.3, 0.34);
      line('#2b7fb8', 0.08, 0.2, 0.16, 0.4, -0.12);
      poly('#2b7fb8', 0.31, -0.16, 0.5, -0.1, 0.44, -0.26, 0.36, -0.28);
      line('#bfe6ff', 0.05, -0.18, -0.02, -0.19, 0.2);
    },
    seeds() {
      ctx.fillStyle = '#d9a866'; ctx.beginPath(); ctx.moveTo(-0.2, -0.18); ctx.quadraticCurveTo(-0.46, 0.36, -0.24, 0.4); ctx.lineTo(0.24, 0.4); ctx.quadraticCurveTo(0.46, 0.36, 0.2, -0.18); ctx.fill();
      poly('#e6bd84', -0.28, -0.36, 0.28, -0.36, 0.17, -0.18, -0.17, -0.18);
      line('#a8653a', 0.06, -0.19, -0.17, 0.19, -0.17);
      line('#3f8f3a', 0.05, 0, 0.28, 0, 0.1);
      oval(-0.09, 0.07, 0.1, 0.05, '#5cb85c', 0.5); oval(0.09, 0.07, 0.1, 0.05, '#5cb85c', -0.5);
    },
    lamp() {
      glow(0.28, -0.2, 0.4, '255,230,120', 0.9);
      ctx.save(); ctx.rotate(-0.65);
      rrect(-0.42, -0.1, 0.5, 0.2, 0.06, '#5f6caf'); poly('#3f4a8a', 0.06, -0.1, 0.25, -0.2, 0.25, 0.2, 0.06, 0.1);
      oval(0.26, 0, 0.06, 0.2, '#fff3b0'); rrect(-0.22, -0.13, 0.13, 0.05, 0.02, '#ffd166');
      ctx.restore();
    },
    basket() {
      arc('#a8703d', 0.06, 0, -0.02, 0.32, Math.PI, TAU);
      poly('#c98e52', -0.4, -0.04, 0.4, -0.04, 0.3, 0.38, -0.3, 0.38);
      for (const y of [0.1, 0.24]) line('#9c6635', 0.035, -0.36 + y * 0.2, y, 0.36 - y * 0.2, y);
      for (const x of [-0.2, 0, 0.2]) line('#9c6635', 0.03, x, -0.02, x * 0.8, 0.36);
      rrect(-0.43, -0.09, 0.86, 0.1, 0.05, '#dda868');
    },
    bell() {
      arc('#c98a1b', 0.06, 0, -0.32, 0.08, 0, TAU);
      ctx.fillStyle = '#ffcb3d'; ctx.beginPath(); ctx.moveTo(-0.36, 0.2); ctx.quadraticCurveTo(-0.24, 0.1, -0.22, -0.08); ctx.quadraticCurveTo(-0.18, -0.3, 0, -0.3); ctx.quadraticCurveTo(0.18, -0.3, 0.22, -0.08); ctx.quadraticCurveTo(0.24, 0.1, 0.36, 0.2); ctx.fill();
      oval(0, 0.3, 0.09, 0.09, '#c98a1b'); rrect(-0.38, 0.16, 0.76, 0.09, 0.04, '#e6a520'); line('#fff2c2', 0.05, -0.12, -0.12, -0.13, 0.04);
    },
    scarf() {
      arc('#e8505b', 0.2, 0, -0.1, 0.21, 0, TAU);
      line('#e8505b', 0.17, 0.12, 0.08, 0.2, 0.36); line('#c93a46', 0.17, -0.02, 0.1, -0.05, 0.32);
      for (const a of [0.6, 1.8, 3, 4.2, 5.4]) line('#ffd9dc', 0.05, Math.cos(a) * 0.13, -0.1 + Math.sin(a) * 0.13, Math.cos(a) * 0.29, -0.1 + Math.sin(a) * 0.29);
      line('#ffd9dc', 0.05, 0.1, 0.27, 0.27, 0.23);
    },
    comb() {
      ctx.save(); ctx.rotate(-0.35);
      for (let i = 0; i < 7; i++) line('#a86fd1', 0.055, -0.33 + i * 0.11, -0.05, -0.33 + i * 0.11, 0.3);
      rrect(-0.42, -0.28, 0.84, 0.27, 0.12, '#c08ae8'); oval(0.2, -0.15, 0.06, 0.06, '#ffe0f3'); oval(0, -0.15, 0.06, 0.06, '#ffe0f3'); oval(-0.2, -0.15, 0.06, 0.06, '#ffe0f3');
      ctx.restore();
    },
  };

  const GIFT = {
    dry() { drop(0, 0.02, 0.26, '#6cc8f5'); oval(-0.08, 0.05, 0.05, 0.09, '#e3f7ff'); },
    gloom() { glow(0, 0, 0.5, '255,220,100', 0.7); poly('#ffc93d', 0, -0.32, 0.26, -0.08, 0.17, 0.28, -0.17, 0.28, -0.26, -0.08); poly('#ffe694', 0, -0.32, 0.26, -0.08, 0, 0.04); },
    litter() { oval(0, 0, 0.3, 0.3, '#4fb3a1'); oval(0, 0, 0.23, 0.23, '#7fd6c5'); for (const [x, y] of [[-0.07, -0.07], [0.07, -0.07], [-0.07, 0.07], [0.07, 0.07]]) oval(x, y, 0.035, 0.035, '#2a7566'); },
    noise() { ctx.fillStyle = '#f7b9d7'; ctx.beginPath(); ctx.moveTo(0, 0.28); ctx.quadraticCurveTo(-0.5, 0, -0.3, -0.22); ctx.quadraticCurveTo(0, -0.42, 0.3, -0.22); ctx.quadraticCurveTo(0.5, 0, 0, 0.28); ctx.fill(); for (const x of [-0.2, -0.07, 0.07, 0.2]) line('#d982ad', 0.035, 0, 0.25, x, -0.24); },
    ice() { for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, c = Math.cos(a), q = Math.sin(a); line('#7fc9f2', 0.055, 0, 0, c * 0.34, q * 0.34); line('#7fc9f2', 0.04, c * 0.2, q * 0.2, c * 0.28 - q * 0.1, q * 0.28 + c * 0.1); line('#7fc9f2', 0.04, c * 0.2, q * 0.2, c * 0.28 + q * 0.1, q * 0.28 - c * 0.1); } },
    thorn() { ctx.save(); ctx.rotate(0.5); oval(0, -0.04, 0.14, 0.32, '#f3e3c3'); line('#b99a66', 0.035, 0, 0.4, 0, -0.28); for (const y of [-0.15, 0, 0.14]) { line('#d9c194', 0.025, 0, y + 0.06, 0.11, y - 0.03); line('#d9c194', 0.025, 0, y + 0.06, -0.11, y - 0.03); } ctx.restore(); },
  };

  // ---------- Духи ----------

  const COLOR = {
    dry: ['#f0a04b', '#5cc3f2'], gloom: ['#77798f', '#ffd24d'], litter: ['#a3a05a', '#5cc9a7'],
    noise: ['#d4568c', '#b79af0'], ice: ['#8fcdf2', '#ff9fb0'], thorn: ['#7a8f4a', '#f5dfb8'],
  };
  const RGB = { dry: '240,150,60', gloom: '110,110,140', litter: '160,155,80', noise: '220,90,150', ice: '120,200,245', thorn: '110,140,60' };

  // Дух высотой около клетки. kind — уже подобрел.
  function spirit(type, kind, t) {
    const body = COLOR[type][kind ? 1 : 0];
    const shake = !kind && (type === 'ice' || type === 'noise') ? Math.sin(t * 34) * 0.018 : 0;
    ctx.translate(shake, -0.14 + Math.sin(t * 2.4) * 0.05);
    if (kind) glow(0, -0.5, 0.95, '255,245,190', 0.55);
    // то, что у духа за спиной
    if (type === 'gloom' && kind) for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + t * 0.4; line('#ffb703', 0.06, Math.cos(a) * 0.5, -0.5 + Math.sin(a) * 0.5, Math.cos(a) * 0.64, -0.5 + Math.sin(a) * 0.64); }
    if (type === 'ice' && !kind) for (const [x, y, a] of [[-0.32, -0.78, -0.6], [0, -0.95, 0], [0.32, -0.78, 0.6]]) { ctx.save(); ctx.translate(x, y); ctx.rotate(a); poly('#d6f0ff', -0.1, 0.12, 0.1, 0.12, 0, -0.26); ctx.restore(); }
    if (type === 'thorn' && !kind) for (let i = 0; i < 13; i++) { const a = i / 13 * TAU, c = Math.cos(a), q = Math.sin(a); poly('#55682f', c * 0.36 - q * 0.07, -0.5 + q * 0.36 + c * 0.07, c * 0.36 + q * 0.07, -0.5 + q * 0.36 - c * 0.07, c * 0.6, -0.5 + q * 0.6); }
    if (type === 'thorn' && kind) for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; oval(Math.cos(a) * 0.34, -0.5 + Math.sin(a) * 0.34, 0.16, 0.16, '#fff0d1'); }
    if (type === 'gloom' && !kind) for (const [x, y, r] of [[-0.34, -0.55, 0.22], [0.34, -0.55, 0.22], [-0.15, -0.82, 0.24], [0.17, -0.82, 0.22]]) oval(x, y, r, r, '#66687d');
    // тело с хвостиком
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(-0.38, -0.5);
    ctx.bezierCurveTo(-0.38, -1.05, 0.38, -1.05, 0.38, -0.5);
    ctx.quadraticCurveTo(0.4, -0.18, 0.22, -0.12);
    ctx.quadraticCurveTo(0.1, -0.2, 0.02, -0.06 + Math.sin(t * 4) * 0.02);
    ctx.quadraticCurveTo(-0.1, -0.2, -0.22, -0.12);
    ctx.quadraticCurveTo(-0.4, -0.18, -0.38, -0.5);
    ctx.fill();
    oval(-0.18, -0.74, 0.1, 0.06, 'rgba(255,255,255,.45)', -0.5);
    if (type === 'dry' && !kind) { line('#b5651d', 0.03, 0.2, -0.86, 0.14, -0.76, 0.24, -0.7); line('#b5651d', 0.03, -0.3, -0.32, -0.2, -0.28, -0.22, -0.18); curve('#f0a04b', 0.08, 0, -0.88, 0.14, -1.02, 0.02, -1.14); }
    if (type === 'dry' && kind) { drop(0, -1.0, 0.1, '#a5e3ff'); for (const q of [-1, 1]) drop(q * 0.52, -0.55 + Math.sin(t * 3 + q) * 0.06, 0.06, '#a5e3ff'); }
    if (type === 'litter' && !kind) { ctx.save(); ctx.translate(0.26, -0.84); ctx.rotate(0.4); rrect(-0.1, -0.12, 0.2, 0.22, 0.03, '#e2574c'); line('#fff', 0.03, -0.09, -0.02, 0.09, -0.02); ctx.restore(); poly('#f5f5ee', -0.44, -0.86, -0.2, -0.98, -0.16, -0.78, -0.36, -0.72); }
    if (type === 'litter' && kind) at(0.38, -0.24, 0.42, ICON.basket);
    if (type === 'noise' && !kind) for (const q of [-1, 1]) for (const r of [0.1, 0.2]) arc('rgba(212,86,140,.75)', 0.035, q * 0.44, -0.5, r, q > 0 ? -0.8 : Math.PI - 0.8, q > 0 ? 0.8 : Math.PI + 0.8);
    if (type === 'noise' && kind) { const y = -1.02 + Math.sin(t * 2) * 0.05; oval(0.34, y, 0.07, 0.055, '#6f4fc4', -0.3); line('#6f4fc4', 0.035, 0.4, y, 0.4, y - 0.24, 0.5, y - 0.18); }
    if (type === 'ice' && kind) { line('#e8505b', 0.13, -0.27, -0.28, 0.27, -0.28); line('#c93a46', 0.11, 0.18, -0.27, 0.24, -0.05); }
    // лицо
    const y = -0.54;
    if (kind) {
      for (const x of [-0.14, 0.14]) arc('#3a3350', 0.04, x, y + 0.03, 0.06, Math.PI, TAU);
      arc('#3a3350', 0.035, 0, y + 0.1, 0.09, 0.15, Math.PI - 0.15);
      for (const x of [-0.25, 0.25]) oval(x, y + 0.11, 0.06, 0.04, 'rgba(255,90,120,.45)');
    } else {
      for (const x of [-0.14, 0.14]) { oval(x, y, 0.075, 0.09, '#fff'); oval(x, y + 0.025, 0.04, 0.055, '#3a3350'); oval(x + 0.015, y, 0.013, 0.016, '#fff'); }
      line('#3a3350', 0.03, -0.25, y - 0.1, -0.1, y - 0.16); line('#3a3350', 0.03, 0.25, y - 0.1, 0.1, y - 0.16);
      if (type === 'noise') oval(0, y + 0.21, 0.1, 0.07 + Math.abs(Math.sin(t * 9)) * 0.05, '#7c1f4a');
      else arc('#3a3350', 0.035, 0, y + 0.26, 0.08, Math.PI + 0.3, TAU - 0.3);
      drop(0.2, y + 0.13 + (t * 0.25 % 0.16), 0.03, '#8fd8ff');
    }
  }

  // ---------- Растения ----------

  const PETAL = { daisy: '#ffffff', tulip: '#ff6f91', sunflower: '#ffc72e', poppy: '#f2453d', bluebell: '#6f86ea', rose: '#f58fb8', berry: '#ffffff', pumpkin: '#ffb02e' };

  function bloom(kind, x, y, k, leaf) {
    const c = PETAL[kind];
    at(x, y, k, () => {
      if (kind === 'daisy' || kind === 'sunflower') {
        const n = kind === 'daisy' ? 9 : 13, r = kind === 'daisy' ? 0.15 : 0.2;
        for (let i = 0; i < n; i++) { const a = i / n * TAU; oval(Math.cos(a) * r, Math.sin(a) * r, 0.1, 0.05, c, a); }
        oval(0, 0, r * 0.75, r * 0.75, kind === 'daisy' ? '#ffc72e' : '#7a4a22');
      } else if (kind === 'tulip') {
        poly(c, -0.15, -0.16, -0.06, -0.06, 0, -0.2, 0.06, -0.06, 0.15, -0.16, 0.14, 0.06, 0, 0.14, -0.14, 0.06);
        oval(0, 0.04, 0.14, 0.11, c);
      } else if (kind === 'poppy') {
        for (const [px, py] of [[-0.1, 0], [0.1, 0], [0, -0.1], [0, 0.09]]) oval(px, py, 0.13, 0.12, c);
        oval(0, 0, 0.06, 0.06, '#33202b');
      } else if (kind === 'bluebell') {
        poly(c, -0.06, -0.12, 0.06, -0.12, 0.13, 0.12, 0.06, 0.07, 0, 0.13, -0.06, 0.07, -0.13, 0.12);
      } else if (kind === 'rose') {
        oval(0, 0, 0.16, 0.15, c); arc('#d65a8e', 0.03, 0, 0, 0.1, 0.4, 4.6); arc('#d65a8e', 0.03, 0.01, 0, 0.05, 2, 6);
      } else if (kind === 'berry') {
        poly('#e8323c', -0.11, -0.06, 0.11, -0.06, 0, 0.17); oval(0, -0.04, 0.12, 0.07, '#e8323c'); poly(leaf, -0.1, -0.1, 0, -0.04, 0.1, -0.1, 0, -0.15);
        for (const [px, py] of [[-0.04, 0], [0.04, 0.01], [0, 0.07]]) oval(px, py, 0.012, 0.016, '#ffe08a');
      } else {
        for (const q of [-0.13, 0.13, 0]) oval(q, 0, 0.13, 0.16, q ? '#f28a1c' : '#ff9f36'); line('#5d7a35', 0.05, 0, -0.14, 0.05, -0.24);
      }
    });
  }

  // Растение на грядке: стадия 0–4, хочет пить, что с ним случилось.
  function plant(p, i, t) {
    oval(0, 0, 0.47, 0.27, '#6b4a2f'); oval(0, -0.03, 0.42, 0.22, p && !p.thirsty && p.ail !== 'dry' ? '#7a5233' : '#a9825a');
    if (!p) { for (const x of [-0.2, 0, 0.2]) line('#5c3f28', 0.03, x - 0.05, 0.02, x + 0.06, -0.08); return; }
    const sad = p.ail === 'dry' || p.ail === 'gloom' || p.ail === 'ice';
    const leaf = p.ail === 'dry' ? '#b8934f' : p.thirsty ? '#a3b04e' : sad ? '#7f9a77' : '#4caf50';
    const dark = p.ail === 'dry' ? '#8f6f38' : p.thirsty ? '#7f8d3c' : '#37893d';
    const droop = p.ail === 'dry' || p.thirsty ? 0.2 : 0;
    const sway = p.ail === 'noise' ? Math.sin(t * 40 + i) * 0.05 : p.ail === 'ice' ? 0 : Math.sin(t * 1.4 + i * 2) * 0.035;
    if (p.ail === 'dry') { line('#6b4a2f', 0.025, -0.3, 0.02, -0.15, -0.06, -0.05, 0.06); line('#6b4a2f', 0.025, 0.1, -0.1, 0.2, 0.02, 0.33, 0); }
    ctx.save();
    ctx.transform(1, 0, sway + droop * (i % 2 ? 1 : -1), 1 - droop * 0.5, 0, 0);
    const st = p.stage;
    if (st === 0) { oval(0, -0.07, 0.12, 0.06, '#8a5f3c'); oval(0, -0.11, 0.05, 0.035, '#f0d9a8'); } else if (p.kind === 'berry' || p.kind === 'pumpkin') {
      const n = 2 + st * 2;
      for (let k = 0; k < n; k++) { const a = k / n * TAU + 0.4, r = 0.07 + st * 0.055; oval(Math.cos(a) * r * 1.2, -0.14 + Math.sin(a) * r * 0.6 - st * 0.02, 0.1 + st * 0.012, 0.07 + st * 0.01, k % 2 ? leaf : dark, a); }
      if (st === 3) for (const [x, y] of [[-0.16, -0.24], [0.17, -0.2]]) { oval(x, y, 0.07, 0.07, p.kind === 'berry' ? '#fff' : '#ffc94d'); oval(x, y, 0.025, 0.025, '#f5a623'); }
      if (st === 4) { if (p.kind === 'berry') for (const [x, y] of [[-0.25, -0.12], [0.02, -0.28], [0.26, -0.13], [0.03, -0.03]]) bloom('berry', x, y, 0.95, dark); else bloom('pumpkin', 0.02, -0.18, 1.35, dark); }
    } else {
      const tall = p.kind === 'sunflower' ? 1.25 : 1, h = [0, 0.26, 0.46, 0.62, 0.68][st] * tall;
      const stems = st < 2 ? [0] : p.kind === 'sunflower' ? [0] : [-0.17, 0.17, 0];
      for (const x of stems) {
        const hh = h * (x ? 0.8 : 1);
        curve(dark, 0.045, x * 0.4, -0.05, x * 0.5, -hh * 0.5, x, -hh);
        if (st >= 1) { oval(x * 0.7 - 0.1, -hh * 0.5, 0.12, 0.055, leaf, 0.5); oval(x * 0.7 + 0.1, -hh * 0.58, 0.12, 0.055, leaf, -0.5); }
        if (st === 1) { oval(-0.08, -h, 0.11, 0.06, leaf, 0.5); oval(0.08, -h, 0.11, 0.06, leaf, -0.5); }
        if (st === 3) { oval(x, -hh - 0.04, 0.065, 0.1, PETAL[p.kind] === '#ffffff' ? '#eef7d8' : PETAL[p.kind]); oval(x, -hh + 0.02, 0.065, 0.05, dark); }
        if (st === 4) bloom(p.kind, x, -hh - 0.04, p.kind === 'sunflower' ? 1.25 : 1, dark);
      }
    }
    ctx.restore();
    // что натворил дух
    if (p.ail === 'gloom') {
      for (const [x, y, r] of [[-0.28, -0.5, 0.24], [0.26, -0.52, 0.26], [0, -0.66, 0.3], [0, -0.36, 0.28]]) oval(x + Math.sin(t + x * 9) * 0.04, y, r * 1.15, r * 0.85, 'rgba(70,72,95,.5)');
    } else if (p.ail === 'litter') {
      rrect(-0.46, -0.16, 0.16, 0.2, 0.03, '#e2574c'); line('#fff', 0.03, -0.45, -0.07, -0.31, -0.07);
      poly('#f5f5ee', 0.16, 0.12, 0.4, 0.02, 0.46, 0.2, 0.24, 0.26); poly('#8fb8de', -0.2, 0.1, 0.02, 0.06, 0.06, 0.2, -0.14, 0.25);
      ctx.save(); ctx.translate(0.34, -0.17); ctx.rotate(0.5); rrect(-0.06, -0.14, 0.12, 0.26, 0.04, '#8ad6b0'); rrect(-0.03, -0.2, 0.06, 0.08, 0.02, '#4a9a77'); ctx.restore();
    } else if (p.ail === 'noise') {
      for (const q of [-1, 1]) for (const r of [0.14, 0.26]) arc(`rgba(212,86,140,${0.85 - r * 2})`, 0.04, q * 0.28, -0.4, r + (t * 0.5 % 0.12), q > 0 ? -0.7 : Math.PI - 0.7, q > 0 ? 0.7 : Math.PI + 0.7);
    } else if (p.ail === 'ice') {
      rrect(-0.38, -0.86, 0.76, 0.92, 0.14, 'rgba(170,225,255,.62)'); line('rgba(255,255,255,.9)', 0.05, -0.24, -0.68, -0.24, -0.38); line('rgba(255,255,255,.9)', 0.05, -0.12, -0.7, -0.12, -0.6);
      for (const x of [-0.28, 0, 0.26]) poly('#d8f2ff', x - 0.09, 0.02, x + 0.09, 0.02, x, 0.2);
    } else if (p.ail === 'thorn') {
      for (const [x0, cx, x1, y1] of [[-0.45, 0.2, 0.4, -0.5], [0.45, -0.3, -0.4, -0.58], [-0.4, 0.5, 0.2, -0.78]]) {
        curve('#5a4a6b', 0.06, x0, 0.05, cx, -0.3, x1, y1);
        for (const k of [0.25, 0.5, 0.75]) {
          const x = (1 - k) * (1 - k) * x0 + 2 * k * (1 - k) * cx + k * k * x1, y = (1 - k) * (1 - k) * 0.05 + 2 * k * (1 - k) * -0.3 + k * k * y1;
          poly('#3f3350', x - 0.05, y, x + 0.05, y, x + 0.02, y - 0.12);
        }
      }
    }
  }

  // ---------- Деревья и укрытия ----------

  // Низкие деревья стоят там, где высокое закрыло бы грядку или укрытие за собой.
  const low = new Set();
  for (const p of [...G.plots, ...G.spots]) for (let dx = -1; dx <= 1; dx++) for (let dy = 1; dy <= 2; dy++) low.add((p.y + dy) * W + p.x + dx);

  function tree(q, t, small = false) {
    if (small) ctx.scale(0.55, 0.55);
    const k = 0.9 + q * 0.35, pine = q > 0.62;
    shadow(0.55 * k, 0.2);
    if (pine) {
      rrect(-0.09, -0.4, 0.18, 0.42, 0.04, '#7a5233');
      for (const [y, w, c] of [[-0.25, 0.62, '#2f7a4a'], [-0.75, 0.5, '#36885a'], [-1.2, 0.37, '#419a68']]) poly(c, -w * k, y * k, w * k, y * k, 0, (y - 0.78) * k);
    } else {
      rrect(-0.11, -0.6, 0.22, 0.62, 0.05, '#80573a');
      const s = Math.sin(t * 0.8 + q * 20) * 0.02, g = q < 0.3 ? ['#3f9147', '#4fa655', '#68bd66'] : ['#5a9c3a', '#6cb045', '#88c95a'];
      oval(-0.32 * k + s, -0.85 * k, 0.4 * k, 0.36 * k, g[0]); oval(0.34 * k + s, -0.85 * k, 0.4 * k, 0.36 * k, g[0]);
      oval(s, -1.05 * k, 0.56 * k, 0.5 * k, g[1]); oval(-0.14 * k + s, -1.22 * k, 0.3 * k, 0.24 * k, g[2]);
    }
  }

  // Деревьев много, а видов мало: каждый вид рисуем один раз.
  const TREES = 12, trees = new Map();
  let treeSize = 0;
  function drawTree(q, small, u) {
    const px = Math.round(u * Math.min(2, window.devicePixelRatio || 1));
    if (treeSize !== px) { trees.clear(); treeSize = px; }
    const kind = Math.floor(q * TREES), id = kind * 2 + (small ? 1 : 0);
    if (!trees.has(id)) {
      const c = document.createElement('canvas'), screen = ctx;
      c.width = 2 * px;
      c.height = 3.2 * px;
      ctx = c.getContext('2d');
      ctx.scale(px, px);
      ctx.translate(1, 2.8);
      tree((kind + 0.5) / TREES, 0, small);
      ctx = screen;
      trees.set(id, c);
    }
    ctx.drawImage(trees.get(id), -1, -2.8, 2, 3.2);
  }

  const SPOT = {
    bush() { shadow(0.48, 0.18); oval(-0.25, -0.2, 0.28, 0.25, '#3b8a4a'); oval(0.26, -0.2, 0.28, 0.25, '#3b8a4a'); oval(0, -0.36, 0.36, 0.32, '#4fa35a'); for (const [x, y] of [[-0.25, -0.25], [0.1, -0.5], [0.28, -0.16], [-0.04, -0.2]]) oval(x, y, 0.05, 0.05, '#e84a5f'); },
    stump() { shadow(0.46, 0.18); poly('#8a6040', -0.34, -0.34, 0.34, -0.34, 0.44, 0.04, 0.2, 0, 0, 0.07, -0.22, 0, -0.44, 0.04); oval(0, -0.35, 0.35, 0.16, '#d9b584'); arc('#a9805a', 0.025, 0, -0.35, 0.08, 0, TAU); oval(0.02, -0.12, 0.12, 0.1, '#4a3020'); oval(0.36, -0.28, 0.08, 0.05, '#e8734a'); },
    rock() { shadow(0.48, 0.18); poly('#8d95a5', -0.45, 0.02, -0.4, -0.3, -0.12, -0.56, 0.22, -0.48, 0.45, -0.16, 0.44, 0.03); poly('#a9b1c0', -0.4, -0.3, -0.12, -0.56, 0.22, -0.48, 0, -0.28); oval(-0.22, -0.02, 0.2, 0.07, '#6fae57'); },
    log() { shadow(0.5, 0.17); rrect(-0.48, -0.36, 0.88, 0.38, 0.18, '#8a6040'); line('#6b4830', 0.03, -0.3, -0.25, 0.1, -0.25); line('#6b4830', 0.03, -0.2, -0.12, 0.14, -0.12); oval(0.34, -0.17, 0.15, 0.19, '#d9b584'); oval(0.34, -0.17, 0.09, 0.12, '#4a3020'); oval(-0.2, -0.36, 0.2, 0.06, '#6fae57'); },
    mushroom() { shadow(0.42, 0.16); rrect(-0.14, -0.42, 0.28, 0.45, 0.1, '#f7ead2'); ctx.fillStyle = '#e2574c'; ctx.beginPath(); ctx.moveTo(-0.5, -0.36); ctx.bezierCurveTo(-0.45, -1, 0.45, -1, 0.5, -0.36); ctx.quadraticCurveTo(0, -0.24, -0.5, -0.36); ctx.fill(); for (const [x, y, r] of [[-0.24, -0.52, 0.08], [0.02, -0.7, 0.09], [0.26, -0.5, 0.07], [0.03, -0.43, 0.05]]) oval(x, y, r, r * 0.8, '#fff'); },
    reeds() { shadow(0.4, 0.14); for (let k = 0; k < 7; k++) { const x = -0.33 + k * 0.11, h = 0.62 + (k * 37 % 5) * 0.08; curve('#5d9448', 0.05, x, 0.02, x + 0.03, -h * 0.5, x * 1.25, -h); if (k % 2) oval(x * 1.25, -h, 0.05, 0.14, '#7d5233'); } },
    hollow(t) { tree(0.2, t); oval(0, -0.28, 0.1, 0.13, '#3a2618'); },
  };

  // ---------- Домик снаружи и колодец ----------

  function houseOut(t, lit) {
    // (0, 0) — левый нижний угол домика; ширина 4, высота стены 1.7
    oval(2, 0.05, 2.25, 0.3, 'rgba(30,60,30,.22)');
    rrect(0.15, -1.75, 3.7, 1.8, 0.12, '#f3dfb8');
    for (const x of [0.2, 1.05, 2.2, 3.7]) rrect(x, -1.72, 0.1, 1.76, 0.03, '#a8794d');
    rrect(0.15, -0.12, 3.7, 0.17, 0.05, '#9aa1b0');
    rrect(3.0, -3.9, 0.45, 1.2, 0.05, '#b5654a'); rrect(2.94, -3.96, 0.57, 0.16, 0.05, '#8f4b36');
    for (let k = 0; k < 4; k++) { const q = (t * 0.25 + k / 4) % 1; oval(3.22 + Math.sin(q * 6 + k) * 0.14, -4.05 - q * 1.3, 0.1 + q * 0.16, 0.09 + q * 0.14, `rgba(255,255,255,${0.6 * (1 - q)})`); }
    ctx.fillStyle = '#c9973f'; ctx.beginPath(); ctx.moveTo(-0.4, -1.5); ctx.quadraticCurveTo(0.5, -2.2, 0.95, -3.35); ctx.quadraticCurveTo(2, -3.8, 3.05, -3.35); ctx.quadraticCurveTo(3.5, -2.2, 4.4, -1.5); ctx.quadraticCurveTo(2, -1.2, -0.4, -1.5); ctx.fill();
    for (let k = 0; k < 9; k++) { const x = -0.05 + k * 0.5; curve('#ae7f2f', 0.05, x, -1.56 + Math.abs(k - 4) * 0.02, x * 0.8 + 0.4, -2.4, x * 0.52 + 0.97, -3.3); }
    oval(0.8, -2.75, 0.4, 0.16, '#7fb858', -0.9); oval(3.0, -2.15, 0.45, 0.16, '#7fb858', 0.5); oval(2.1, -3.5, 0.5, 0.1, '#7fb858');
    // дверь над клеткой двери
    rrect(1.15, -1.36, 0.8, 1.38, [0.4, 0.4, 0.03, 0.03], '#8a5a36'); rrect(1.22, -1.28, 0.66, 1.3, [0.33, 0.33, 0.02, 0.02], '#5fa36a');
    line('#4a8655', 0.03, 1.44, -1.2, 1.44, 0); line('#4a8655', 0.03, 1.66, -1.2, 1.66, 0);
    oval(1.78, -0.58, 0.05, 0.05, '#ffd166'); heart(1.55, -0.95, 0.09, '#ffd9dc');
    // окно
    oval(3.0, -0.95, 0.46, 0.46, '#8a5a36'); oval(3.0, -0.95, 0.37, 0.37, lit > 0.3 ? '#ffe08a' : '#bfe6f5');
    line('#8a5a36', 0.05, 2.63, -0.95, 3.37, -0.95); line('#8a5a36', 0.05, 3.0, -1.32, 3.0, -0.58);
    rrect(2.55, -0.5, 0.9, 0.15, 0.04, '#a8794d');
    for (let k = 0; k < 5; k++) oval(2.64 + k * 0.18, -0.54, 0.08, 0.08, ['#ff8fab', '#ffd166', '#fff', '#b79af0', '#ff8fab'][k]);
    if (lit > 0.3) glow(3.0, -0.9, 1.3, '255,220,120', 0.5 * lit);
  }
  function wellOut() {
    shadow(0.52, 0.2);
    rrect(-0.42, -0.42, 0.84, 0.46, 0.12, '#9aa1b0'); oval(0, -0.42, 0.42, 0.16, '#b8bfcc'); oval(0, -0.42, 0.31, 0.11, '#4aa8e0');
    for (const [x, y] of [[-0.3, -0.16], [-0.05, -0.1], [0.2, -0.18]]) rrect(x, y, 0.15, 0.09, 0.03, '#7f8797');
    line('#80573a', 0.07, -0.36, -0.42, -0.36, -1.02); line('#80573a', 0.07, 0.36, -0.42, 0.36, -1.02);
    poly('#c8553d', -0.58, -0.96, 0.58, -0.96, 0, -1.4); line('#80573a', 0.025, 0, -1, 0, -0.66); rrect(-0.09, -0.7, 0.18, 0.17, 0.03, '#a8703d');
  }

  // ---------- Ёжик ----------

  function hedgehog(h, t, item) {
    const run = h.moving, ph = t * 11, step = run ? Math.sin(ph) * 0.09 : 0, bob = run ? Math.abs(Math.cos(ph)) * 0.04 : Math.sin(t * 2) * 0.01;
    shadow(0.36, 0.13);
    ctx.scale(h.face, 1);
    oval(-0.13 + step, -0.03, 0.1, 0.06, '#6b4a35'); oval(0.13 - step, -0.03, 0.1, 0.06, '#6b4a35');
    ctx.translate(0, -bob);
    // иголки
    for (let i = 0; i < 11; i++) {
      const a = Math.PI * (0.62 + i * 0.098), c = Math.cos(a), q = Math.sin(a);
      poly(i % 2 ? '#6e5140' : '#836251', c * 0.25 - q * 0.09, -0.4 + q * 0.28 + c * 0.09, c * 0.25 + q * 0.09, -0.4 + q * 0.28 - c * 0.09, c * 0.52 - 0.02, -0.4 + q * 0.47);
    }
    oval(-0.04, -0.38, 0.33, 0.32, '#836251'); oval(0.09, -0.3, 0.23, 0.22, '#f3dcbc');
    line('#5a8f4a', 0.06, -0.2, -0.56, 0.22, -0.16); rrect(0.1, -0.22, 0.2, 0.16, 0.04, '#6fae57'); // сумочка
    // мордочка
    oval(0.12, -0.6, 0.25, 0.2, '#f3dcbc');
    poly('#f3dcbc', 0.25, -0.69, 0.46, -0.57, 0.25, -0.48); oval(0.45, -0.58, 0.05, 0.045, '#33262a');
    if (t % 4 < 0.12) line('#33262a', 0.025, 0.12, -0.63, 0.2, -0.63); else { oval(0.16, -0.63, 0.037, 0.05, '#33262a'); oval(0.173, -0.648, 0.012, 0.015, '#fff'); }
    arc('#33262a', 0.02, 0.27, -0.53, 0.06, 0.3, 1.9); oval(0.1, -0.54, 0.05, 0.03, 'rgba(255,110,120,.5)');
    oval(-0.1, -0.68, 0.07, 0.08, '#c99f7f'); oval(-0.1, -0.67, 0.04, 0.05, '#f5b8a8');
    // соломенная шляпа с листиком
    oval(0.02, -0.78, 0.42, 0.1, '#e8c46a', 0.06); ctx.fillStyle = '#f2d685'; ctx.beginPath(); ctx.moveTo(-0.23, -0.79); ctx.bezierCurveTo(-0.22, -1.1, 0.25, -1.1, 0.27, -0.76); ctx.fill();
    line('#5cb85c', 0.055, -0.22, -0.82, 0.26, -0.79); oval(0.27, -0.92, 0.11, 0.05, '#5cb85c', -0.8);
    if (item) { ctx.save(); ctx.translate(0.46, -0.3); if (item === 'can' && h.act > 0) ctx.rotate(0.55); ICON[item] && at(0, 0, 0.5, ICON[item]); ctx.restore(); }
  }

  // ---------- Звери ----------

  const eye = (x, y, r = 0.03) => { oval(x, y, r, r * 1.2, '#2b2330'); oval(x + r * 0.3, y - r * 0.4, r * 0.35, r * 0.35, '#fff'); };
  const ANIMAL = {
    butterfly(t, i = 0) { const f = Math.abs(Math.sin(t * 9 + i)); for (const q of [-1, 1]) { ctx.save(); ctx.scale(q * (0.3 + 0.7 * f), 1); oval(0.13, -0.07, 0.14, 0.11, ['#ff9f43', '#7ec8f5', '#f78fb3', '#ffd43b'][i % 4], -0.5); oval(0.1, 0.07, 0.09, 0.07, '#fff3c4', 0.5); ctx.restore(); } oval(0, 0, 0.025, 0.12, '#43313f'); },
    bird(t) { const p = Math.max(0, Math.sin(t * 3)) * 0.1; shadow(0.2, 0.07); line('#d98324', 0.025, -0.04, -0.12, -0.04, 0); line('#d98324', 0.025, 0.06, -0.12, 0.06, 0); oval(0, -0.24, 0.2, 0.17, '#5aa9e6'); poly('#3f86c0', -0.14, -0.28, -0.42, -0.36, -0.2, -0.14); oval(0.03, -0.2, 0.13, 0.11, '#ffe8c7'); ctx.translate(p * 0.3, p); oval(0.15, -0.4, 0.13, 0.12, '#5aa9e6'); poly('#f5a623', 0.26, -0.43, 0.39, -0.38, 0.26, -0.35); eye(0.19, -0.42); },
    frog(t) { const k = Math.max(0, Math.sin(t * 2.2)) * 0.12; ctx.translate(0, -k); oval(0, 0.02 + k, 0.26, 0.09, 'rgba(30,60,30,.2)'); oval(-0.2, -0.06, 0.12, 0.08, '#4f9a3d', 0.4); oval(0.2, -0.06, 0.12, 0.08, '#4f9a3d', -0.4); oval(0, -0.17, 0.24, 0.17, '#6cc04a'); oval(0, -0.12, 0.15, 0.1, '#d9f2b4'); for (const x of [-0.11, 0.11]) { oval(x, -0.34, 0.075, 0.08, '#6cc04a'); eye(x, -0.35, 0.035); } arc('#35702a', 0.02, 0, -0.24, 0.1, 0.3, Math.PI - 0.3); },
    bunny(t) { const w = Math.sin(t * 5) * 0.02; shadow(0.28, 0.1); oval(-0.28, -0.16, 0.08, 0.08, '#fff'); oval(-0.06, -0.21, 0.25, 0.2, '#cdb7a6'); oval(0.1, -0.04, 0.1, 0.05, '#cdb7a6'); oval(0.1, -0.78, 0.055, 0.19, '#cdb7a6', -0.15); oval(0.22, -0.76, 0.055, 0.19, '#cdb7a6', 0.2); oval(0.1, -0.78, 0.025, 0.13, '#f5b8b8', -0.15); oval(0.22, -0.76, 0.025, 0.13, '#f5b8b8', 0.2); oval(0.16, -0.47, 0.17, 0.16, '#d9c5b5'); eye(0.21, -0.5); oval(0.31, -0.45 + w, 0.03, 0.022, '#e8798b'); },
    squirrel(t) { shadow(0.26, 0.1); ctx.save(); ctx.rotate(Math.sin(t * 2) * 0.05); ctx.strokeStyle = '#d9692b'; ctx.lineWidth = 0.22; ctx.beginPath(); ctx.moveTo(-0.14, -0.12); ctx.quadraticCurveTo(-0.5, -0.2, -0.36, -0.55); ctx.quadraticCurveTo(-0.28, -0.72, -0.18, -0.6); ctx.stroke(); ctx.restore(); oval(0, -0.22, 0.17, 0.2, '#e07b39'); oval(0.05, -0.19, 0.1, 0.13, '#ffe8cf'); poly('#e07b39', 0.02, -0.56, 0.06, -0.72, 0.13, -0.58); oval(0.1, -0.47, 0.15, 0.13, '#e07b39'); eye(0.14, -0.49); oval(0.25, -0.44, 0.02, 0.018, '#3a2618'); oval(0.17, -0.26, 0.06, 0.07, '#8a5a36'); oval(0.17, -0.32, 0.07, 0.035, '#5f3d24'); },
    duck(t, i = 0) { const y = Math.sin(t * 2 + i) * 0.02; ctx.translate(0, y); oval(0, 0.04, 0.26, 0.07, 'rgba(255,255,255,.35)'); oval(0, -0.06, 0.2, 0.12, '#ffd84d'); poly('#f2c230', -0.14, -0.1, -0.3, -0.18, -0.17, -0.02); oval(0.13, -0.22, 0.1, 0.1, '#ffd84d'); poly('#f28c28', 0.21, -0.24, 0.33, -0.2, 0.21, -0.17); eye(0.15, -0.24, 0.022); },
    fox(t) { shadow(0.4, 0.13); ctx.save(); ctx.translate(-0.26, -0.2); ctx.rotate(Math.sin(t * 2.5) * 0.15); oval(-0.18, -0.06, 0.24, 0.1, '#f0853b', 0.5); oval(-0.35, -0.16, 0.08, 0.06, '#fff', 0.5); ctx.restore(); for (const x of [-0.16, -0.04, 0.12, 0.2]) line('#5c3626', 0.06, x, -0.16, x, -0.02); oval(0, -0.26, 0.28, 0.16, '#f0853b'); poly('#f0853b', 0.14, -0.6, 0.17, -0.78, 0.27, -0.62); poly('#f0853b', 0.28, -0.62, 0.38, -0.77, 0.4, -0.58); oval(0.27, -0.5, 0.18, 0.15, '#f0853b'); poly('#fff', 0.2, -0.46, 0.5, -0.43, 0.3, -0.35); oval(0.49, -0.44, 0.03, 0.025, '#2b2330'); eye(0.3, -0.53); },
    deer(t) { shadow(0.44, 0.14); for (const x of [-0.22, -0.12, 0.14, 0.23]) line('#a8713f', 0.06, x, -0.34, x, -0.02); oval(0, -0.48, 0.33, 0.19, '#c98a4f'); for (const [x, y] of [[-0.16, -0.55], [-0.03, -0.58], [0.1, -0.54], [-0.09, -0.48]]) oval(x, y, 0.028, 0.028, '#fff3dc'); oval(-0.33, -0.54, 0.06, 0.05, '#fff3dc'); line('#c98a4f', 0.15, 0.24, -0.54, 0.34, -0.82); ctx.translate(0, Math.sin(t) * 0.02); oval(0.26, -0.98, 0.1, 0.05, '#c98a4f', 0.4); oval(0.4, -0.92, 0.17, 0.12, '#d69a60', 0.2); line('#7d5233', 0.03, 0.34, -1.02, 0.3, -1.2, 0.24, -1.26); line('#7d5233', 0.03, 0.42, -1.02, 0.46, -1.2, 0.53, -1.25); oval(0.56, -0.88, 0.035, 0.03, '#2b2330'); eye(0.43, -0.95); },
  };
  // Где живут звери: [x, y] и как далеко гуляют.
  const PLACE = { bird: [9.2, 15.5, 1], frog: [7.9, 23.4, 0.3], bunny: [5.6, 8.5, 1.4], squirrel: [19.3, 9.4, 0.8], fox: [13.5, 17.6, 1.4], deer: [17.6, 4.6, 0.9] };

  // Где сейчас звери, которые уже пришли: { id, x, y, dir, i }.
  function animals(s, t) {
    const list = [];
    G.ANIMALS.slice(0, s.animals).forEach((a, n) => {
      if (a.id === 'butterfly') {
        const blooms = G.plots.filter((_, i) => s.plants[i] && s.plants[i].stage >= 3 && !s.plants[i].ail);
        (blooms.length ? blooms : G.plots).slice(0, 7).forEach((p, i) => list.push({ id: a.id, i, x: p.x + 0.5 + Math.sin(t * 0.7 + i * 2) * 0.8, y: p.y + 0.1 + Math.sin(t * 1.1 + i) * 0.5, up: 0.6, dir: 1 }));
      } else if (a.id === 'duck') {
        for (let i = 0; i < 4; i++) { const q = t * 0.22 - i * 0.28; list.push({ id: a.id, i, x: 13 + Math.cos(q) * 2.5, y: 22.9 + Math.sin(q) * 1.0, up: 0, dir: -Math.sin(q) >= 0 ? 1 : -1 }); }
      } else {
        const [x, y, r] = PLACE[a.id], q = t * (0.25 / r) + n;
        list.push({ id: a.id, i: 0, x: x + Math.sin(q) * r, y: y + Math.sin(q * 2) * 0.12, up: 0, dir: Math.cos(q) >= 0 ? 1 : -1 });
      }
    });
    return list;
  }

  // ---------- Поляна ----------

  const size = (w, h) => Math.max(44, Math.min(74, Math.min(w, h) / 7.2));
  // Камера держит ёжика в центре, но не показывает край карты.
  function camera(w, h, hx, hy) {
    const u = size(w, h), cw = w / u, chh = h / u;
    return {
      u,
      x: cw >= W ? W / 2 : Math.max(cw / 2, Math.min(W - cw / 2, hx)),
      y: chh >= H ? H / 2 : Math.max(chh / 2 - 1, Math.min(H - chh / 2 + 1, hy)),
    };
  }

  function begin(canvas) {
    const dpr = Math.min(2, window.devicePixelRatio || 1), w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    }
    ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    return { w, h };
  }

  function bubble(x, y, draw, t, color = '#fff') {
    at(x, y + Math.sin(t * 3) * 0.04, 1, () => {
      poly(color, -0.1, 0.22, 0.1, 0.22, 0, 0.42);
      oval(0, 0, 0.36, 0.33, color);
      ctx.scale(0.5, 0.5);
      draw();
    });
  }

  // Земля не меняется, поэтому рисуем её один раз — кусками CH × CH клеток, по мере того как они попадают на экран.
  const CH = 6, chunks = new Map();
  let chunkKey = '';
  function drawGround(u, life, x0, y0, x1, y1) {
    const px = Math.ceil(CH * u * Math.min(1.5, window.devicePixelRatio || 1));
    if (chunkKey !== `${px}|${life}`) { chunks.clear(); chunkKey = `${px}|${life}`; }
    for (let cy = Math.floor(y0 / CH); cy * CH <= y1; cy++) {
      for (let cx = Math.floor(x0 / CH); cx * CH <= x1; cx++) {
        const id = cy * 100 + cx;
        if (!chunks.has(id)) {
          const c = document.createElement('canvas'), screen = ctx;
          c.width = c.height = px;
          ctx = c.getContext('2d');
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.scale(px / CH, px / CH);
          ctx.translate(-cx * CH, -cy * CH);
          paintGround(life, Math.max(0, cx * CH - 1), Math.max(0, cy * CH - 1), Math.min(W - 1, (cx + 1) * CH + 1), Math.min(H - 1, (cy + 1) * CH + 1));
          ctx = screen;
          chunks.set(id, c);
        }
        ctx.drawImage(chunks.get(id), cx * CH, cy * CH, CH + 0.02, CH + 0.02); // чуть внахлёст, чтобы не было швов
      }
    }
  }

  function paintGround(life, x0, y0, x1, y1) {
    const each = (f) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) f(G.tile(x, y), x, y); };
    // трава: чем живее поляна, тем она ярче
    const mix = (a, b) => Math.round(a + (b - a) * life);
    ctx.fillStyle = `rgb(${mix(150, 126)},${mix(190, 208)},${mix(108, 92)})`;
    ctx.fillRect(0, 0, W, H);
    each((c, x, y) => {
      const q = hash(x, y);
      if (q < 0.4) oval(x + q * 2, y + 0.5, 0.6, 0.36, 'rgba(255,255,190,.10)');
      else if (q > 0.75) oval(x + 0.5, y + q * 0.6, 0.66, 0.4, 'rgba(40,110,50,.09)');
    });

    // тропинки и вода — скруглённые пятна, соседние клетки сливаются
    const blobs = (test, r, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      each((c, x, y) => {
        if (!test(c)) return;
        ctx.moveTo(x + 0.5 + r, y + 0.5);
        ctx.arc(x + 0.5, y + 0.5, r, 0, TAU);
        for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
          if (!test(G.tile(x + dx, y + dy))) continue;
          const len = Math.hypot(dx, dy), px = -dy / len * r, py = dx / len * r;
          ctx.moveTo(x + 0.5 + px, y + 0.5 + py); ctx.lineTo(x + 0.5 - px, y + 0.5 - py);
          ctx.lineTo(x + dx + 0.5 - px, y + dy + 0.5 - py); ctx.lineTo(x + dx + 0.5 + px, y + dy + 0.5 + py);
          ctx.closePath();
        }
      });
      ctx.fill('nonzero');
    };
    const path = (c) => c === '=' || c === 'n' || c === 'D', water = (c) => c === '~' || c === 'n';
    blobs(path, 0.46, '#cfae78'); blobs(path, 0.39, '#e3c893');
    blobs(water, 0.64, '#e6d3a0'); blobs(water, 0.55, '#4fb0e0'); blobs(water, 0.36, '#6cc4ee');
    each((c, x, y) => {
      const q = hash(x + 40, y);
      if (c === '~') {
        if (q > 0.84) { oval(x + 0.5, y + 0.55, 0.28, 0.17, '#58a84c'); poly('#6cc4ee', x + 0.5, y + 0.55, x + 0.8, y + 0.46, x + 0.8, y + 0.6); if (life > 0.3) for (const a of [0, 1, 2, 3, 4]) oval(x + 0.42 + Math.cos(a * 1.26) * 0.08, y + 0.48 + Math.sin(a * 1.26) * 0.05, 0.07, 0.045, '#ffc2dc', a * 1.26); }
      } else if (c === '.') {
        if (q < 0.45) for (const k of [-0.1, 0, 0.1]) line('rgba(60,130,60,.55)', 0.035, x + q * 2 + k * 0.6, y + 0.7, x + q * 2 + k * 1.5, y + 0.52);
        if (q > 1.0 - life * 0.55) { // полевые цветы появляются вместе с жизнью
          const fx = x + hash(y, x) * 0.8 + 0.1, fy = y + hash(x * 3, y) * 0.8 + 0.1, col = ['#ffffff', '#ffe066', '#ffb3d1', '#c9b6ff'][Math.floor(hash(x, y * 7) * 4)];
          for (let a = 0; a < 5; a++) oval(fx + Math.cos(a * 1.26) * 0.05, fy + Math.sin(a * 1.26) * 0.05, 0.035, 0.035, col);
          oval(fx, fy, 0.03, 0.03, '#f5a623');
        }
      }
    });
    each((c, x, y) => {
      if (c !== 'n') return;
      for (let k = 0; k < 4; k++) rrect(x + 0.02, y + k * 0.25 + 0.02, 0.96, 0.21, 0.04, k % 2 ? '#b98552' : '#c99560');
      line('#7d5233', 0.07, x + 0.02, y, x + 0.02, y + 1); line('#7d5233', 0.07, x + 0.98, y, x + 0.98, y + 1);
    });
  }

  // view = { s, t, cam, hero: { x, y, face, moving, act, item }, parts, seen, hint, mark, dusk, gone, peek }
  function glade(canvas, view) {
    const { w, h } = begin(canvas), { s, t, cam, hero } = view, u = cam.u;
    const life = Math.min(1, G.nature(s) / 115);
    ctx.fillStyle = '#2f6b3c';
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w / 2 - cam.x * u, h / 2 - cam.y * u);
    ctx.scale(u, u);
    const x0 = Math.max(0, Math.floor(cam.x - w / u / 2) - 1), x1 = Math.min(W - 1, Math.ceil(cam.x + w / u / 2) + 1);
    const y0 = Math.max(0, Math.floor(cam.y - h / u / 2) - 1), y1 = Math.min(H - 1, Math.ceil(cam.y + h / u / 2) + 2);
    const each = (f) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) f(G.tile(x, y), x, y); };

    drawGround(u, Math.round(life * 20) / 20, x0, y0, x1, y1);
    each((c, x, y) => { // рябь на воде
      const q = hash(x + 40, y);
      if (c !== '~' || q >= 0.4) return;
      const k = (t * 0.3 + q) % 1;
      ctx.strokeStyle = `rgba(255,255,255,${0.5 * (1 - k)})`; ctx.lineWidth = 0.03; ctx.beginPath(); ctx.ellipse(x + 0.5, y + 0.5, 0.1 + k * 0.35, 0.05 + k * 0.16, 0, 0, TAU); ctx.stroke();
    });

    // вокруг больных растений всё серое
    s.plants.forEach((p, i) => { if (p && p.ail) glow(G.plots[i].x + 0.5, G.plots[i].y + 0.5, 2.1, '95,95,90', 0.5); });

    // следы: видны рядом с ёжиком, а найденные остаются
    s.spirits.forEach((q, k) => {
      if (q.state !== 'hidden') return;
      q.trail.forEach(([x, y], i) => {
        const key = `${k}:${q.spot}:${i}`, d = Math.hypot(x - hero.x, y - hero.y);
        if (d < 2.6) view.seen.add(key);
        if (!view.seen.has(key)) return;
        const n = q.trail[Math.min(i + 1, q.trail.length - 1)], m = q.trail[Math.max(0, i - 1)], a = Math.atan2(n[1] - m[1], n[0] - m[0]) || 0;
        at(x, y, 1, () => {
          ctx.globalAlpha = d < 3.5 ? 1 : 0.6;
          glow(0, 0, 0.42, RGB[q.type], 0.35 + 0.15 * Math.sin(t * 4 - i));
          ctx.rotate(a);
          for (const [fx, fy] of [[-0.2, -0.12], [0.18, 0.12]]) {
            oval(fx, fy, 0.11, 0.075, COLOR[q.type][0]);
            for (const o of [-0.07, 0, 0.07]) oval(fx + 0.13, fy + o, 0.03, 0.026, COLOR[q.type][0]);
          }
        });
        ctx.globalAlpha = 1;
      });
    });
    if (view.mark) { const k = view.mark.age; ctx.globalAlpha = Math.max(0, 1 - k * 1.6); arc('#fff', 0.06, view.mark.x, view.mark.y, 0.12 + k * 0.5, 0, TAU); ctx.globalAlpha = 1; }

    // всё, что стоит на земле, — сзади вперёд
    const items = [];
    const put = (x, y, draw) => items.push({ y, draw: () => at(x, y, 1, draw) });
    const planting = G.tasks(s).plant.total > s.done.plant;
    each((c, x, y) => {
      if (c !== '#' && c !== 'T') return;
      const q = hash(x + 9, y + 3), tx = x + 0.5 + (q - 0.5) * 0.25, ty = y + 0.85;
      const hide = Math.abs(tx - hero.x) < 0.75 && ty > hero.y && ty < hero.y + 1.7;
      put(tx, ty, () => { if (hide) ctx.globalAlpha = 0.45; drawTree(q, low.has(y * W + x), u); ctx.globalAlpha = 1; });
    });
    G.plots.forEach((q, i) => put(q.x + 0.5, q.y + 0.72, () => {
      const p = s.plants[i];
      plant(p, i, t);
      if (p && p.thirsty && !p.ail) bubble(0.28, -1.02, () => drop(0, 0.08, 0.3, '#3fa9e8'), t + i);
      if (!p && planting) bubble(0, -0.68, ICON.seeds, t + i, 'rgba(255,255,255,.85)');
    }));
    G.spots.forEach((q, i) => put(q.x + 0.5, q.y + 0.82, () => {
      const here = s.spirits.find((o) => o.state === 'hidden' && o.spot === i), d = Math.hypot(q.x + 0.5 - hero.x, q.y + 0.5 - hero.y);
      const poke = view.peek && view.peek.i === i ? Math.sin(view.peek.age * 30) * 0.12 * Math.max(0, 1 - view.peek.age * 2) : 0;
      const beat = (t + i) % 2.2, shy = here && d < 4.2 && beat < 0.5 ? Math.sin(beat * 38) * 0.07 : 0;
      ctx.save();
      ctx.transform(1, 0, poke + shy, 1, 0, 0);
      const hide = q.kind === 'hollow' && Math.abs(q.x + 0.5 - hero.x) < 0.75 && q.y + 0.82 > hero.y && q.y < hero.y + 1;
      if (hide) ctx.globalAlpha = 0.5;
      SPOT[q.kind](t);
      ctx.globalAlpha = 1;
      ctx.restore();
      if (here && d < 4.2 && beat > 0.5 && beat < 1.3) for (const x of [-0.09, 0.09]) { oval(x, -0.3, 0.07, 0.08, '#fff'); oval(x, -0.29, 0.035, 0.045, '#33262a'); }
      if (s.checked.includes(i) && !here) { ctx.globalAlpha = 0.75; oval(0.36, -0.1, 0.12, 0.12, '#fff'); line('#5cb85c', 0.045, 0.3, -0.1, 0.35, -0.05, 0.43, -0.15); ctx.globalAlpha = 1; }
    }));
    put(G.well.x + 0.5, G.well.y + 0.85, wellOut);
    items.push({ y: G.house.y + G.house.h - 0.05, draw: () => at(G.house.x, G.house.y + G.house.h, 1, () => houseOut(t, view.dusk)) });
    // подобревшие духи живут у домика
    G.ORDER.filter((q) => s.friends[q]).forEach((type, i) => {
      const x = 8.9 + i * 1.25 + Math.sin(t * 0.6 + i) * 0.2, y = 16.6 + (i % 2) * 0.3;
      put(x, y, () => { shadow(0.18, 0.06); at(0, 0, 0.6, () => spirit(type, true, t + i)); });
    });
    s.spirits.forEach((q) => {
      if (q.state !== 'found') return;
      put(q.x, q.y + 0.2, () => { shadow(0.28, 0.1); at(0, 0, 1, () => spirit(q.type, false, t)); bubble(0.5, -1.35, ICON[G.SPIRITS[q.type].item], t); });
    });
    for (const g of view.gone) {
      const k = g.age / g.max;
      if (g.kind) put(g.x, g.y + 0.2, () => { ctx.globalAlpha = Math.min(1, 2.2 - 2.2 * k); ctx.translate(0, -k * k * 1.6); spirit(g.type, true, t); ctx.globalAlpha = 1; });
      else { const x = g.x + (g.tx - g.x) * k, y = g.y + (g.ty - g.y) * k; put(x, y, () => { ctx.globalAlpha = 1 - k * 0.6; ctx.translate(0, -Math.abs(Math.sin(k * 14)) * 0.35); spirit(g.type, false, t); ctx.globalAlpha = 1; }); }
    }
    for (const a of animals(s, t)) put(a.x, a.y, () => { ctx.translate(0, -a.up); ctx.scale(a.dir, 1); ANIMAL[a.id](t, a.i); });
    put(hero.x, hero.y + 0.16, () => hedgehog(hero, t, hero.item));
    items.sort((a, b) => a.y - b.y);
    for (const q of items) q.draw();

    for (const p of view.parts) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.max * 1.5));
      if (p.kind === 'heart') heart(p.x, p.y, p.r, p.color); else if (p.kind === 'drop') drop(p.x, p.y, p.r, p.color); else oval(p.x, p.y, p.r, p.r, p.color);
    }
    ctx.globalAlpha = 1;
    if (view.need) bubble(hero.x + 0.1, hero.y - 1.55, () => { ICON[view.need](); }, t, '#fff1c9');

    // куда ведёт подсказка
    if (view.hint) {
      const dx = view.hint.x - hero.x, dy = view.hint.y - hero.y, d = Math.hypot(dx, dy), pulse = Math.sin(t * 6) * 0.08;
      if (d > 2.2) {
        at(hero.x + dx / d * (1.35 + pulse), hero.y - 0.4 + dy / d * (1.35 + pulse), 1, () => { ctx.rotate(Math.atan2(dy, dx)); poly('#fff', -0.34, -0.32, 0.46, 0, -0.34, 0.32, -0.14, 0); poly('#ff9f1c', -0.25, -0.22, 0.34, 0, -0.25, 0.22, -0.09, 0); });
      }
      arc('#ff9f1c', 0.09, view.hint.x, view.hint.y, 0.65 + pulse, 0, TAU);
    }
    ctx.restore();

    // вечереет, когда дел остаётся мало
    if (view.dusk > 0) {
      ctx.fillStyle = `rgba(${Math.round(255 - 190 * view.dusk)},${Math.round(150 - 80 * view.dusk)},${Math.round(60 + 70 * view.dusk)},${0.3 * view.dusk})`;
      ctx.fillRect(0, 0, w, h);
      if (view.dusk > 0.85) {
        for (let i = 0; i < 24; i++) {
          const x = (hash(i, 1) + Math.sin(t * 0.3 + i) * 0.05 + 1) % 1 * w, y = (hash(i, 2) + Math.cos(t * 0.25 + i * 2) * 0.05 + 1) % 1 * h;
          glow(x, y, 13, '230,255,120', 0.35 + 0.35 * Math.sin(t * 2 + i));
        }
      }
    }
  }

  // ---------- Домик внутри ----------

  const GROUND = { can: 0, seeds: 1, lamp: 2, basket: 3, bell: 4, scarf: 5, comb: 6 };

  // Раскладка комнаты под размер экрана: u — px в клетке, things — что где лежит и чего можно коснуться.
  function room(w0, h, pads) {
    const w = w0 - pads.right;
    const wide = w > h * 1.15, RW = wide ? 15 : 8, RH = wide ? 7.4 : 12;
    const u = Math.min(w / RW, (h - pads.top - pads.bottom) / RH, 92);
    // Комната стоит посередине свободного места: сверху дела, снизу или справа рюкзак.
    const ox = (w - RW * u) / 2, oy = pads.top + Math.max(0, (h - pads.top - pads.bottom - RH * u) / 2);
    const things = [], shelves = [];
    const P = (x, y) => [ox + x * u, oy + y * u];
    const ids = Object.keys(GROUND);
    const add = (q, x, y, r) => { const [px, py] = P(x, y); things.push({ q, x: px, y: py, r: r * u, cx: x, cy: y }); };
    shelves.push([0.3, 1.75, 7.4], [0.3, 3.75, wide ? 7.4 : 5.5]);
    ids.slice(0, 4).forEach((id, i) => add({ t: 'item', id }, 1.2 + i * 1.87, 1.15, 0.85));
    ids.slice(4).forEach((id, i) => add({ t: 'item', id }, 1.2 + i * 1.87, 3.15, 0.85));
    const gx = wide ? 8.6 : 0.95, gy = wide ? 1.75 : 5.5, gs = wide ? 1.02 : 1.22;
    shelves.push([gx - 0.65, gy, gs * 5 + 1.3]);
    G.ORDER.forEach((id, i) => add({ t: 'gift', id }, gx + i * gs, gy - 0.4, 0.5));
    add({ t: 'bed' }, wide ? 3.4 : 2.3, wide ? 6.1 : 9.75, 1.45);
    add({ t: 'exit' }, wide ? 13.6 : 6.75, wide ? 4.5 : 8.2, 1.15);
    return {
      u, ox, oy, wide, things, shelves, floor: wide ? 5.1 : 8.1, RW, RH,
      window: wide ? [10.9, 3.45] : [6.85, 3.2], rug: wide ? [9, 6.45] : [5.2, 11.1], home: wide ? { x: 9, y: 6.6 } : { x: 5.2, y: 11.3 },
    };
  }

  // view = { s, t, layout, hero, need, glowId, ready }
  function inside(canvas, view) {
    const { w, h } = begin(canvas), { s, t, layout: L, hero } = view, { u, ox, oy } = L;
    const fy = oy + L.floor * u;
    ctx.fillStyle = '#f6e3bf'; ctx.fillRect(0, 0, w, fy);
    for (let x = ox % (u * 1.3) - u * 1.3; x < w; x += u * 1.3) { ctx.fillStyle = 'rgba(190,140,80,.13)'; ctx.fillRect(x, 0, u * 0.65, fy); }
    ctx.fillStyle = '#c08b58'; ctx.fillRect(0, fy, w, h - fy);
    for (let k = 0; fy + k * u * 0.62 < h; k++) {
      line('rgba(90,55,30,.35)', 2, 0, fy + k * u * 0.62, w, fy + k * u * 0.62);
      for (let x = (k % 2) * u * 1.1; x < w; x += u * 2.2) line('rgba(90,55,30,.25)', 2, x, fy + k * u * 0.62, x, fy + (k + 1) * u * 0.62);
    }
    ctx.fillStyle = '#9a6a40'; ctx.fillRect(0, fy - u * 0.14, w, u * 0.2);

    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(u, u);
    const [wx, wy] = L.window;
    oval(wx, wy, 0.86, 0.86, '#8a5a36'); oval(wx, wy, 0.72, 0.72, view.ready ? '#39477f' : '#a5dcf5');
    if (view.ready) { oval(wx + 0.2, wy - 0.2, 0.2, 0.2, '#fff3b0'); oval(wx + 0.11, wy - 0.25, 0.18, 0.18, '#39477f'); } else { oval(wx - 0.15, wy + 0.46, 0.5, 0.2, '#7cc36a'); oval(wx + 0.25, wy - 0.25, 0.2, 0.2, '#ffe27a'); }
    line('#8a5a36', 0.08, wx - 0.72, wy, wx + 0.72, wy); line('#8a5a36', 0.08, wx, wy - 0.72, wx, wy + 0.72);
    for (const [x, y, len] of L.shelves) { rrect(x, y, len, 0.17, 0.05, '#a8703d'); rrect(x, y + 0.15, len, 0.07, 0.03, '#7d5233'); for (const k of [0.4, len - 0.5]) poly('#7d5233', x + k, y + 0.2, x + k + 0.14, y + 0.2, x + k, y + 0.5); }
    oval(...L.rug, 1.75, 0.55, '#e2705a'); oval(...L.rug, 1.4, 0.42, '#f7d08a'); oval(...L.rug, 0.95, 0.28, '#6fae8f');

    for (const { q, cx, cy } of L.things) {
      if (q.t === 'item') {
        const out = s.bag.includes(q.id), on = view.glowId === q.id;
        if (on && !out) glow(cx, cy, 1.1, '255,190,60', 0.65 + 0.3 * Math.sin(t * 5));
        ctx.globalAlpha = out ? 0.18 : 1;
        at(cx, cy + (out ? 0 : Math.sin(t * 1.6 + cx) * 0.02), 1.12, ICON[q.id]);
        ctx.globalAlpha = 1;
      } else if (q.t === 'gift') {
        if (s.friends[q.id]) at(cx, cy, 0.95, GIFT[q.id]);
        else { ctx.globalAlpha = 0.5; oval(cx, cy + 0.08, 0.2, 0.2, '#cfae84'); ctx.globalAlpha = 1; ctx.fillStyle = '#8a6a45'; ctx.font = '800 0.28px Nunito, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('?', cx, cy + 0.1); }
      } else if (q.t === 'bed') {
        if (view.ready) glow(cx, cy, 2.2, '255,220,120', 0.5 + 0.25 * Math.sin(t * 4));
        rrect(cx - 1.55, cy - 1.15, 0.28, 1.85, 0.12, '#8a5a36'); rrect(cx + 1.32, cy - 0.6, 0.24, 1.3, 0.1, '#8a5a36');
        rrect(cx - 1.4, cy - 0.15, 2.8, 0.62, 0.12, '#a8703d'); rrect(cx - 1.3, cy - 0.46, 2.6, 0.5, 0.2, '#fff6e3');
        rrect(cx - 1.2, cy - 0.72, 0.85, 0.42, 0.18, '#fff'); rrect(cx - 0.4, cy - 0.62, 1.75, 0.82, 0.2, '#6fae8f');
        for (const [x, y] of [[-0.05, -0.35], [0.45, -0.1], [0.95, -0.38], [0.15, 0.02], [1.05, 0.02]]) heart(cx + x, cy + y, 0.1, '#ffe3a8');
        if (view.ready) { ctx.fillStyle = '#5f6caf'; ctx.font = '900 0.5px Nunito, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('z', cx - 0.5, cy - 1.0 - (t % 1.5) * 0.25); ctx.font = '900 0.36px Nunito, sans-serif'; ctx.fillText('z', cx - 0.2, cy - 1.35 - (t % 1.5) * 0.25); }
      } else if (q.t === 'exit') {
        rrect(cx - 0.95, cy - 2.3, 1.9, 3.0, [0.95, 0.95, 0.05, 0.05], '#8a5a36'); rrect(cx - 0.8, cy - 2.13, 1.6, 2.83, [0.8, 0.8, 0.03, 0.03], view.ready ? '#4a5a94' : '#bfe9f7');
        oval(cx, cy + 0.42, 0.75, 0.28, view.ready ? '#3f7a52' : '#86cc6b'); oval(cx - 0.3, cy - 0.35, 0.3, 0.34, view.ready ? '#376b48' : '#5fae58'); rrect(cx - 0.35, cy - 0.08, 0.1, 0.45, 0.03, '#80573a');
        ctx.fillStyle = '#fff'; ctx.font = '900 0.42px Nunito, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.strokeStyle = 'rgba(60,40,20,.6)'; ctx.lineWidth = 0.09;
        ctx.strokeText('на поляну', cx, cy + 1.0); ctx.fillText('на поляну', cx, cy + 1.0);
      }
    }
    at(hero.x, hero.y, 1.55, () => hedgehog(hero, t, null));
    if (view.need) bubble(hero.x + 0.2, hero.y - 2.3, ICON[view.need], t, '#fff1c9');
    for (const p of view.parts) { ctx.globalAlpha = Math.max(0, p.life / p.max); oval(p.x, p.y, p.r, p.r, p.color); }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // Нарисовать одну картинку на маленьком canvas (рюкзак, книга о духах).
  function picture(canvas, what, id, t = 0) {
    const { w, h } = begin(canvas);
    ctx.clearRect(0, 0, w, h);
    const k = Math.min(w, h);
    if (what === 'item') at(w / 2, h / 2, k * 0.88, ICON[id]);
    else if (what === 'gift') at(w / 2, h / 2, k * 0.9, GIFT[id]);
    else if (what === 'animal') at(w / 2, h * ({ butterfly: 0.5, duck: 0.68 }[id] || 0.88), k * ({ deer: 0.62, butterfly: 2, duck: 1.4 }[id] || 1), () => ANIMAL[id](t));
    else at(w / 2, h * 0.94, k * 0.72, () => spirit(id, what === 'kind', t));
  }

  window.GladeDraw = { glade, inside, room, camera, picture, animals, RGB, COLOR };
})();
