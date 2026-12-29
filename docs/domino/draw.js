// «Домино»: рисование костей — на canvas (стол) и в SVG (рука, подсказки). Правила — в domino.js.
(function (root) {
  'use strict';

  const COLORS = ['#222', '#e03131', '#e8590c', '#2b8a3e', '#1c7ed6', '#9c36b5', '#c2255c'];
  const TAU = Math.PI * 2;

  // Точки на половинке: смещения от центра в долях стороны (для стоящей кости; у лежащей шестёрка — рядами).
  function spots(n, h) {
    const k = 0.27;
    const P = {
      0: [], 1: [[0, 0]], 2: [[-k, -k], [k, k]], 3: [[-k, -k], [0, 0], [k, k]],
      4: [[-k, -k], [k, -k], [-k, k], [k, k]], 5: [[-k, -k], [k, -k], [0, 0], [-k, k], [k, k]],
      6: h ? [[-k, -k], [0, -k], [k, -k], [-k, k], [0, k], [k, k]] : [[-k, -k], [-k, 0], [-k, k], [k, -k], [k, 0], [k, k]],
    };
    return P[n];
  }
  const color = (n, colored) => (colored ? COLORS[n] : '#222');

  // ---------- Canvas ----------

  function rr(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }

  // Кость с центром (cx, cy); u — короткая сторона в пикселях; h — лежит; n1/n2 — левая/правая (верх/низ).
  function tile(g, cx, cy, u, h, n1, n2, o = {}) {
    const s = u * 0.94, w = h ? s * 2 + u * 0.06 : s, ht = h ? s : s * 2 + u * 0.06;
    const x = cx - w / 2, y = cy - ht / 2, r = u * 0.16;
    g.save();
    if (o.alpha !== undefined) g.globalAlpha = o.alpha;
    g.fillStyle = 'rgba(0,0,0,.28)';
    rr(g, x + u * 0.05, y + u * 0.09, w, ht, r); g.fill();
    const grd = g.createLinearGradient(x, y, x + w, y + ht);
    grd.addColorStop(0, '#fffef8'); grd.addColorStop(1, '#efe6cf');
    g.fillStyle = grd;
    rr(g, x, y, w, ht, r); g.fill();
    g.lineWidth = Math.max(1, u * 0.05);
    g.strokeStyle = o.ring || 'rgba(80,60,30,.55)';
    if (o.ring) g.lineWidth = Math.max(2.5, u * 0.12);
    g.stroke();
    // Черта посередине.
    g.strokeStyle = 'rgba(80,60,30,.45)'; g.lineWidth = Math.max(1, u * 0.05);
    g.beginPath();
    if (h) { g.moveTo(cx, y + s * 0.14); g.lineTo(cx, y + ht - s * 0.14); } else { g.moveTo(x + s * 0.14, cy); g.lineTo(x + w - s * 0.14, cy); }
    g.stroke();
    const halves = h ? [[cx - w / 4, cy, n1], [cx + w / 4, cy, n2]] : [[cx, cy - ht / 4, n1], [cx, cy + ht / 4, n2]];
    const pr = s * 0.095;
    for (const [hx, hy, n] of halves) {
      g.fillStyle = color(n, o.colored);
      for (const [dx, dy] of spots(n, h)) { g.beginPath(); g.arc(hx + dx * s, hy + dy * s, pr, 0, TAU); g.fill(); }
    }
    g.restore();
  }

  // Пустое место, куда можно положить кость.
  function ghost(g, cx, cy, u, h, t) {
    const s = u * 0.94, w = h ? s * 2 : s, ht = h ? s : s * 2;
    const a = 0.55 + 0.45 * Math.sin(t * 6);
    g.save();
    g.fillStyle = `rgba(255,236,120,${0.25 + a * 0.25})`;
    g.strokeStyle = `rgba(255,240,150,${0.6 + a * 0.4})`;
    g.lineWidth = Math.max(2, u * 0.1);
    g.setLineDash([u * 0.3, u * 0.2]);
    rr(g, cx - w / 2, cy - ht / 2, w, ht, u * 0.16); g.fill(); g.stroke();
    g.restore();
  }

  // ---------- SVG ----------

  // Кость для руки и подсказок. h — лежит (иначе стоит). size — короткая сторона в px.
  function svg(a, b, o = {}) {
    const h = !!o.h, W = h ? 100 : 50, H = h ? 50 : 100;
    let s = `<svg viewBox="0 0 ${W} ${H}" width="${h ? o.size * 2 : o.size}" height="${h ? o.size : o.size * 2}" aria-hidden="true">`;
    s += `<rect x="1.5" y="1.5" width="${W - 3}" height="${H - 3}" rx="8" fill="${o.fill || '#fffdf5'}" stroke="${o.stroke || '#7a6a4a'}" stroke-width="${o.sw || 2.5}"/>`;
    s += h ? `<line x1="50" y1="7" x2="50" y2="43" stroke="#9a8a6a" stroke-width="2"/>` : `<line x1="7" y1="50" x2="43" y2="50" stroke="#9a8a6a" stroke-width="2"/>`;
    const halves = h ? [[25, 25, a], [75, 25, b]] : [[25, 25, a], [25, 75, b]];
    for (const [x, y, n] of halves) for (const [dx, dy] of spots(n, h)) s += `<circle cx="${x + dx * 50}" cy="${y + dy * 50}" r="5" fill="${color(n, o.colored)}"/>`;
    return s + '</svg>';
  }
  // Половинка с одним числом (для счётчиков).
  function face(n, size, colored) {
    let s = `<svg viewBox="0 0 50 50" width="${size}" height="${size}" aria-hidden="true"><rect x="1.5" y="1.5" width="47" height="47" rx="8" fill="#fffdf5" stroke="#7a6a4a" stroke-width="2.5"/>`;
    for (const [dx, dy] of spots(n, false)) s += `<circle cx="${25 + dx * 50}" cy="${25 + dy * 50}" r="5" fill="${color(n, colored)}"/>`;
    return s + '</svg>';
  }
  // Рубашка (кость компьютера).
  function back(size) {
    return `<svg viewBox="0 0 50 100" width="${size}" height="${size * 2}" aria-hidden="true"><rect x="1.5" y="1.5" width="47" height="97" rx="8" fill="#7b4fb0" stroke="#fff" stroke-width="3"/><circle cx="25" cy="50" r="9" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="3"/></svg>`;
  }

  root.DominoDraw = { COLORS, tile, ghost, svg, face, back };
})(this);
