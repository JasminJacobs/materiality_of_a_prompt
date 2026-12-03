"use strict";
// =============================================================================
// Labels on the map that never overlap
//
// Each label tries a few positions and is left out if none is free of other labels, visible lines,
// the elements over the map (caption, tabs, buttons, legend, scale, card) and your square.
// =============================================================================

let takenBoxes = [];   // { x, y, w, h } in screen px
let takenLines = [];   // [ax, ay, bx, by]

const HALO = "rgba(37,37,37,0.85)";

function reserve(x, y, w, h) { takenBoxes.push({ x, y, w, h }); }
function reserveSegment(ax, ay, bx, by) { takenLines.push([ax, ay, bx, by]); }
function reserveLine(pts) {
  for (let i = 1; i < pts.length; i++) reserveSegment(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]);
}

// start of every frame: only the HTML elements over the map are taken
function reserveUI() {
  takenBoxes = []; takenLines = [];
  const c = canvas.getBoundingClientRect();
  const byId = id => document.getElementById(id);
  const els = [byId("caption"), document.querySelector(".scenes"), byId("stagePrev"), byId("stageNext"), byId("play"), byId("zoomOut"), byId("zoomIn"), byId("scale")];
  if (state.scene === 2) els.push(byId("trace"));
  const legend = document.getElementById("sqlegend");
  if (parseFloat(getComputedStyle(legend).opacity) > 0.05) els.push(legend);
  const details = document.getElementById("details");
  if (details.classList.contains("open")) els.push(details);
  const card = document.getElementById("dccard");
  if (!card.hidden) els.push(card);
  for (const el of els) {
    const r = el.getBoundingClientRect();
    if (r.width && r.height) reserve(r.left - c.left - 4, r.top - c.top - 4, r.width + 8, r.height + 8);
  }
}

// Liang–Barsky: does the segment cross the box?
function segmentHitsBox(b, ax, ay, bx, by) {
  let t0 = 0, t1 = 1;
  const dx = bx - ax, dy = by - ay;
  for (const [p, q] of [[-dx, ax - b.x], [dx, b.x + b.w - ax], [-dy, ay - b.y], [dy, b.y + b.h - ay]]) {
    if (p === 0) { if (q < 0) return false; continue; }
    const r = q / p;
    if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; }
    else { if (r < t0) return false; if (r < t1) t1 = r; }
  }
  return true;
}

function overlaps(b) {
  return takenBoxes.some(o => b.x < o.x + o.w && b.x + b.w > o.x && b.y < o.y + o.h && b.y + b.h > o.y)
      || takenLines.some(s => segmentHitsBox(b, s[0], s[1], s[2], s[3]));
}

// inside the canvas and not overlapping anything
const isFree = box => !(box.x < 0 || box.y < 0 || box.x + box.w > VW || box.y + box.h > VH || overlaps(box));

// size 9 / 11 (canvas px at 1512 wide) → font px; default 14
const labelSize = size => Math.max(9, (size ? size * 14 / 11 : 14) * figmaPx());

// left edge of a text of width w drawn at x with this alignment
const textLeft = (x, w, align) => align === "left" ? x : align === "right" ? x - w : x - w / 2;

function drawText(text, x, y, color, align) {
  ctx.textAlign = align; ctx.lineWidth = 3; ctx.strokeStyle = HALO;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}

// Several lines that belong together, kept in their order: [[text, colour], ...].
// Tries a few vertical offsets; if none is free it is drawn at the point anyway.
function labelStack(lines, x, y, align, size) {
  const fs = labelSize(size);
  ctx.save(); ctx.font = "500 " + fs + "px " + FONT;
  const h = fs * 1.15, pad = 3, H = h * lines.length;
  const w = Math.max(...lines.map(l => ctx.measureText(l[0]).width));
  const offsets = [0, h, -h, 2 * h, -2 * h, -H - h, 3 * h, 0];
  for (let k = 0; k < offsets.length; k++) {
    const Y = y + offsets[k];
    const box = { x: textLeft(x, w, align) - pad, y: Y - h * 0.8 - pad, w: w + pad * 2, h: H + pad * 2 };
    const lastTry = k === offsets.length - 1;
    if (!lastTry && !isFree(box)) continue;
    lines.forEach(([t, c], i) => drawText(t, x, Y + i * h, c, align));
    ctx.restore(); takenBoxes.push(box); return true;
  }
  ctx.restore(); return false;
}

// One label for a point. Returns the box it took, or null.
// First the spots around the point, nearest first (above / below, the other side, beside it);
// then, unless nearOnly, further away in 8 directions, joined to the point by a dotted leader line.
function label(text, x, y, color, align, size, nearOnly) {
  const fs = labelSize(size);
  ctx.save(); ctx.font = "500 " + fs + "px " + FONT;
  const w = ctx.measureText(text).width, h = fs * 1.05, pad = 3;
  const boxAt = (X, Y, al) => ({ x: textLeft(X, w, al) - pad, y: Y - h * 0.85 - pad, w: w + pad * 2, h: h + pad * 2 });
  const place = (X, Y, al, box) => { drawText(text, X, Y, color, al); ctx.restore(); takenBoxes.push(box); return box; };

  const tries = [];
  for (const dy of [0, 0.6, -0.6, 1.1, -1.1, 1.7, -1.7, 2.2, -2.2, 3.3, -3.3]) {
    tries.push([0, dy * h, align]);
    if (align !== "center") tries.push([0, dy * h, align === "right" ? "left" : "right"]);
    tries.push([7, dy * h, "left"], [-7, dy * h, "right"]);
  }
  const distance = ([dx, dy, al]) => Math.abs(dx) + Math.abs(dy) + (al !== align) * 4;
  tries.sort((p, q) => distance(p) - distance(q));
  for (const [dx, dy, al] of tries) {
    const a = al || "left", X = x + dx, Y = y + dy, box = boxAt(X, Y, a);
    if (isFree(box)) return place(X, Y, a, box);
  }
  if (nearOnly) { ctx.restore(); return null; }

  const U = figmaPx();
  for (const r of [18, 28, 40, 56, 80, 115, 160].map(v => v * U)) for (let k = 0; k < 8; k++) {
    const ang = k * Math.PI / 4, ex = x + Math.cos(ang) * r, ey = y + Math.sin(ang) * r;
    const a = Math.cos(ang) < -0.3 ? "right" : Math.cos(ang) > 0.3 ? "left" : "center";
    const box = boxAt(ex, ey, a);
    if (!isFree(box)) continue;
    // leader line to the nearest point of the box
    const lx = Math.max(box.x, Math.min(x, box.x + box.w)), ly = Math.max(box.y, Math.min(y, box.y + box.h));
    ctx.globalAlpha *= 0.6; ctx.strokeStyle = color; ctx.lineWidth = 0.8; ctx.setLineDash([2, 3]);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(lx, ly); ctx.stroke();
    ctx.globalAlpha /= 0.6; ctx.setLineDash([]);
    return place(ex, ey, a, box);
  }
  ctx.restore(); return null;
}
