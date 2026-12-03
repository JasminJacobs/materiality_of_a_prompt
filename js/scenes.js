"use strict";
// =============================================================================
// What each stage draws on the map, and the frame that puts them together
// =============================================================================

let screenPaths = [];      // stage 3 paths in screen px, for hit testing: [{ id, pts }]
let dcLabelBoxes = [];     // stage 3 data centre names, clickable: [{ id, b: box }]
let squareTopRight = null; // screen position of your square, for the HTML legend next to it

// uncertain lines are nearly invisible unless "Reveal traces of uncertainty" is on
const traceAlpha = (on, off) => state.trace ? on : off;

function draw() {
  if (!ctx || !model) return;
  ctx.clearRect(0, 0, VW, VH);
  reserveUI();
  const dash = reduceMotion ? 0 : performance.now() / 60;   // moves the radio dots

  // background
  drawLand();
  const px = cellPx();
  drawGrid(px < 25 ? 1 : Math.max(0.12, 1 - (px - 25) / 120));
  drawCells();

  // a finished stage stays on the map under the next one
  if (state.scene >= 1) drawSwissRoute(sceneProgress(1));
  if (state.scene === 2) drawDataCentrePaths();
  if (state.scene === 0 || cam.s > 200) drawYourSquare(state.scene === 0 ? state.t : 99, dash);
  else { const h = toScreen(model.home); dot(h[0], h[1], 3.5, "#ffffff"); }

  drawScaleBar();
}


// ---- stage 1, Public Enter: your square and the first metres ----
function drawYourSquare(t, dash) {
  const m = model, h = toScreen(m.home), px = cellPx();

  // your square, pulsing
  const [E, N] = GRID ? cellCorner(m.pl.E, m.pl.N) : [m.pl.E, m.pl.N];
  const q = squareCorners(E, N).map(toScreen);
  const pulse = reduceMotion ? 1 : 0.6 + 0.4 * Math.sin(performance.now() / 300);
  ctx.save();
  ctx.strokeStyle = "#ffffff"; ctx.shadowColor = "#ffffff"; ctx.globalAlpha = pulse;
  if (px > 6) {
    ctx.shadowBlur = 12; ctx.lineWidth = 2;
    tracePath(q); ctx.closePath(); ctx.stroke();
  } else {
    ctx.shadowBlur = 10; ctx.lineWidth = 1.5;
    ctx.strokeRect(h[0] - 6, h[1] - 6, 12, 12);
  }
  ctx.restore();

  const bb = boundsOf(q);
  if (px > 40 && m.cell) {
    drawSquarePattern(q, m.cell, clamp01((px - 40) / 80));
    reserve(bb.x0, bb.y0, bb.x1 - bb.x0, bb.y1 - bb.y0);
  }
  squareTopRight = { x: bb.x1, y: bb.y0 };
  if (px < 60) label(m.pl.name, h[0] + 12, h[1] + 4, "#ffffff");

  // close-up schematic: device → (antenna) → building entry → street → towards the exchange
  const tau = t - GHOST_START[0];
  if (tau <= 0 || px <= 120) return;
  const f = sceneProgress(0), gh = ghostFor(0);
  const toHub = [m.hub[0] - m.home[0], m.hub[1] - m.home[1]], L = Math.hypot(...toHub) || 1, u = [toHub[0] / L, toHub[1] / L];
  // d km towards the hub, side km to the side
  const at = (d, side) => toScreen([m.home[0] + u[0] * d - u[1] * side, m.home[1] + u[1] * d + u[0] * side]);
  const device = h, entry = at(0.03, 0.02), street = at(0.06, 0.04), out = at(0.2, 0.04);
  dot(device[0], device[1], 4, "#ffffff");

  const pts = [];
  if (state.conn === "mobile") {
    const ant = at(-0.07, 0.09);
    // radio waves to the antenna
    ctx.save(); ctx.strokeStyle = COLOR.u; ctx.globalAlpha = 0.7 * f; ctx.setLineDash([2, 4]);
    for (let k = 1; k <= 3; k++) {
      const r = k * 12 + ((performance.now() / 40) % 12) * (reduceMotion ? 0 : 1);
      ctx.beginPath(); ctx.arc(device[0], device[1], r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
    strokePoly([device, ant], "u", 1.6, dash, traceAlpha(0.6, 0.04), "r");
    dot(ant[0], ant[1], 4, COLOR.u);
    label("Mobile antenna 4G / 5G", ant[0] + 8, ant[1] - 8, COLOR.u, "left", 9);
    label("your sector: 1–3 antennas, 15–57 kg each", ant[0] + 8, ant[1] + 6, COLOR.u, "left", 9);
    label("then fibre in the ground to the exchange", ant[0] + 8, ant[1] + 20, COLOR.u, "left", 9);
    pts.push(device, ant, street, out);
  } else {
    strokePoly([device, entry], "u", 1.6, dash, traceAlpha(0.6, 0.04), "r");
    pts.push(device, entry, street, out);
    dot(entry[0], entry[1], 3, COLOR.u);
  }
  strokePoly(pts.slice(1), "u", 1.4, 0, traceAlpha(0.6, 0.04), "pub");
  if (gh) drawTravel(pts, [0, 1, 2, 3], gh.sc, gh.tau, "u", 2);
  if (f > 0.9) labelStack([["Local neighbourhood exchange in ~" + LOCAL_KM + " km.", COLOR.u], ["Secret location.", COLOR.n]], out[0], out[1] + 12, "center", 9);
}


// ---- stage 2, Shared Exchange: through Switzerland to the hub ----
function drawSwissRoute(f) {
  const m = model, s = m.swiss, cert = m.observed ? "c" : "u", col = COLOR[cert];
  const pts = s.pts.map(toScreen);
  if (cert !== "c" && state.trace) strokePoly(pts, cert, 1.4, 0, 0.6, "sh");

  const gh = ghostFor(1);
  if (gh) {
    drawPlain(pts, s.keys, gh.sc, gh.tau, cert, 8);
    const line = traced(pts, s.keys, gh.sc, gh.tau);
    if (line.length > 1) pathIcons(line, col, sharedIcon);
  } else {
    drawPlain(pts, s.keys, s.sched, 1e9, cert, 8);
    pathIcons(pts, col, sharedIcon);
  }

  // the thick line keeps labels off it: its centre line and both edges
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], L = Math.hypot(bx - ax, by - ay) || 1;
    const nx = -(by - ay) / L * 6, ny = (bx - ax) / L * 6;
    reserveSegment(ax, ay, bx, by);
    reserveSegment(ax + nx, ay + ny, bx + nx, by + ny);
    reserveSegment(ax - nx, ay - ny, bx - nx, by - ny);
  }

  // traceroute hops, once the line has reached them
  const near = cam.s > 2.5, hub = toScreen(m.hub), total = s.cum[s.cum.length - 1];
  for (const hop of s.hops) {
    if (!near || s.cum[hop.at] / total > f) continue;
    const p = pts[hop.at];
    dot(p[0], p[1], 3.5, COLOR.c);
    if (Math.hypot(p[0] - hub[0], p[1] - hub[1]) < 40) continue;
    label(POINTS[hop.key].name + " · Traceroute hop", p[0] + 7, p[1] - 5, COLOR.c);
  }

  const hubCol = m.P.hubObserved ? COLOR.c : COLOR.u;
  dot(hub[0], hub[1], 4, hubCol);
  if (near && f > 0.97) {
    label("Internet Exchange Hub: " + POINTS[m.P.hub].name, hub[0] + 7, hub[1] - 6, hubCol);
    label("Edge node: " + m.P.edge, hub[0] + 7, hub[1] + 7, hubCol);
  }
}


// ---- stage 3, Private Enclosure: out to the possible data centres ----
// The selected path travels; the other possibilities stay veiled (blurred, faint) until hovered or revealed.
function drawDataCentrePaths() {
  const m = model, sel = selectedPath().id;
  const order = m.paths.slice().sort((a, b) => (a.id === sel) - (b.id === sel));   // the selected one on top
  const veiled = id => !state.trace && state.hover !== id;

  // lines
  screenPaths = [];
  for (const p of order) {
    const isSel = p.id === sel, isHover = state.hover === p.id;
    const sp = p.pts.map(toScreen);
    screenPaths.push({ id: p.id, pts: sp });
    if (p.st !== "c" || !isSel) {
      ctx.save();
      if (veiled(p.id)) ctx.filter = "blur(3px)";
      strokePoly(sp, p.st, isSel ? 1.4 : 1, 0, isHover ? 0.75 : traceAlpha(isSel ? 0.6 : 0.3, 0.02), "pr");
      ctx.restore();
    }
    if (isSel) {
      const gh = ghostFor(2);
      drawTravel(sp, p.keys, gh.sc, gh.tau, p.st, 2.4, 1, "pr", veiled(p.id) ? 0.18 : 1);
    }
  }
  const hub = toScreen(m.hub), hubCol = m.P.hubObserved ? COLOR.c : COLOR.u;
  dot(hub[0], hub[1], 3.5, hubCol);

  // points: cable landings as the ghost passes them, data centres when it arrives (the others after the default)
  const tau = state.t - GHOST_START[2], ss = selectedPath().sched;
  const selDone = tau <= 0 ? 0 : tau >= ss.total ? 1 : ghostState(ss, tau).out;
  const dcLabels = [], viaLabels = [], seenVia = new Set();
  for (const p of order.slice().reverse()) {
    const isSel = p.id === sel, sp = screenPaths.find(x => x.id === p.id).pts;
    const done = isSel ? selDone : (selDone >= 1 ? 1 : 0);
    const total = p.cum[p.cum.length - 1];
    p.via.forEach((name, i) => {
      if (seenVia.has(name)) return;
      seenVia.add(name);
      const q = sp[i + 1];
      if (p.cum[i + 1] / total <= done) { dot(q[0], q[1], 2.2, COLOR.u); viaLabels.push([name, q]); }
    });
    if (done >= 1) {
      const e = sp[sp.length - 1], veil = !isSel && veiled(p.id);
      withVeil(veil, () => dot(e[0], e[1], isSel ? 5 : 3.5, COLOR[p.st]));
      const text = "Data Center: " + p.name + (p.def && m.paths.length > 1 ? " · default guess" : "");
      dcLabels.push({ text, e, col: COLOR[p.st], id: p.id, veil });
    }
  }

  // every point keeps its own spot free; data centres are named first, right next to their point, then the landings
  [...dcLabels.map(d => d.e), ...viaLabels.map(v => v[1])].forEach(q => reserve(q[0] - 5, q[1] - 5, 10, 10));
  dcLabelBoxes = [];
  for (const { text, e, col, id, veil } of dcLabels) {
    withVeil(veil, () => {
      const box = label(text, e[0] + 6, e[1] + 4, col, "left", undefined, true) || label(text, e[0] + 6, e[1] + 4, col);
      if (box) dcLabelBoxes.push({ id, b: box });
    });
  }
  viaLabels.forEach(([text, q]) => label(text, q[0] + 7, q[1] + 4, COLOR.u));
  if (cam.s <= 2.5) label("Edge node", hub[0] + 7, hub[1] - 6, hubCol);
}

// draw faint and blurred
function withVeil(veil, drawIt) {
  ctx.save();
  if (veil) { ctx.globalAlpha = 0.3; ctx.filter = "blur(2.5px)"; }
  drawIt();
  ctx.restore();
}
