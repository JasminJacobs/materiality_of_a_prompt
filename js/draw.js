"use strict";
// =============================================================================
// Drawing helpers: lines with their icons, dots, the land and the broadband grid
//
// Every line has two properties:
//   certainty  its colour: "c" white, "u" cyan, "n" pink (COLOR)
//   access     its form:   "pub" plain line, "sh" with the shared icon, "pr" with the lock, "r" radio dots
// =============================================================================

let FONT = "11px monospace";     // set in main() to the display font
const ICON_BG = "#2b2b2b";
const ICON_STEP = 150;           // Figma px between two icons along a line

const colorOf = cert => COLOR[cert] || COLOR.u;

function tracePath(pts) {
  ctx.beginPath();
  pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
}


// ---- icons along a line: the Figma glyphs (Design5) on a small dark disc ----

const GLYPH_SHARED = { path: new Path2D("M2.00879 7.55298V7.66626C2.00879 9.1528 2.52965 10.4119 3.57227 11.4436C4.61502 12.4753 5.87968 12.9913 7.36621 12.9915C7.83214 12.9915 8.28773 12.9309 8.73145 12.8088C9.14818 12.6942 9.55391 12.5233 9.95117 12.301L8.95996 11.3098C8.71726 11.4249 8.47062 11.514 8.21875 11.5745C7.94033 11.6413 7.65575 11.675 7.36621 11.675C6.24221 11.6749 5.28768 11.2851 4.50293 10.5061C3.71801 9.72675 3.3252 8.77957 3.3252 7.66626V7.52954L4.39941 8.60376L5.32129 7.68286L3.59961 5.96118L2.66602 5.02759L0.0117188 7.68286L0.933594 8.60474L2.00879 7.52954ZM11.9697 5.01294C12.4273 5.79799 12.6582 6.68153 12.6582 7.66626V7.80298L13.7334 6.72778L14.6543 7.64966L12 10.3049L9.34473 7.64966L10.2656 6.72778L11.3418 7.80298V7.66626C11.3418 7.05871 11.2231 6.50156 10.9893 5.99341L11.9697 5.01294ZM10.1582 3.14087L11.8789 4.86157L11.9658 5.00415L10.9854 5.98462C10.791 5.56509 10.5181 5.17892 10.1641 4.82739C9.37915 4.04807 8.42416 3.65845 7.2998 3.65845C7.01043 3.65846 6.72651 3.69129 6.44824 3.75806C6.1717 3.82443 5.90024 3.92365 5.63477 4.05591L4.64648 3.06763C5.06515 2.82623 5.49513 2.64577 5.93555 2.52466C6.34876 2.41103 6.77163 2.35278 7.2041 2.34497C8.30 2.33 9.3 2.6 10.1582 3.14087Z"), w: 14.7, h: 15, dy: 0.05 };
const GLYPH_LOCK = { path: new Path2D("M3.80957 3.00586C4.4667 3.00587 5.02708 3.23706 5.49023 3.7002C5.95338 4.16334 6.18455 4.72374 6.18457 5.38086V6.33301H6.19043V6.33887H6.66699C6.92711 6.33894 7.14966 6.43194 7.33496 6.61719C7.52036 6.80259 7.61328 7.02582 7.61328 7.28613V12.0479C7.61323 12.308 7.52028 12.5305 7.33496 12.7158C7.14964 12.9011 6.92717 12.9941 6.66699 12.9941H0.952148C0.691935 12.9941 0.469525 12.9012 0.28418 12.7158C0.0988346 12.5305 0.00591455 12.3081 0.00585938 12.0479V7.28613C0.00585938 7.02582 0.0987791 6.80259 0.28418 6.61719C0.469493 6.43195 0.692011 6.33892 0.952148 6.33887H1.42871V6.33301H1.43457V5.38086C1.43459 4.72374 1.66576 4.16334 2.12891 3.7002C2.59206 3.23708 3.15245 3.00586 3.80957 3.00586ZM3.80957 8.70801C3.54607 8.70801 3.32043 8.80262 3.13281 8.99023C2.94529 9.17782 2.85156 9.40356 2.85156 9.66699C2.85164 9.93035 2.94527 10.1562 3.13281 10.3438C3.32039 10.5312 3.54616 10.625 3.80957 10.625C4.07298 10.625 4.29875 10.5313 4.48633 10.3438C4.67387 10.1562 4.7675 9.93035 4.76758 9.66699C4.76758 9.40358 4.67382 9.17781 4.48633 8.99023C4.29872 8.80263 4.07305 8.70802 3.80957 8.70801ZM3.80957 3.94629C3.41118 3.94629 3.07188 4.08633 2.79297 4.36523C2.51436 4.64404 2.37502 4.98271 2.375 5.38086V6.33301H2.38086V6.33887H5.23828V6.33301H5.24414V5.38086C5.24412 4.98251 5.10408 4.64412 4.8252 4.36523C4.5463 4.08635 4.20793 3.9463 3.80957 3.94629Z"), w: 7.6, h: 16, dy: -0.05 };

function glyphIcon(x, y, r, col, glyph) {
  y += r * glyph.dy;
  ctx.save();
  ctx.shadowBlur = 0;
  ctx.fillStyle = ICON_BG;
  ctx.beginPath(); ctx.arc(x, y, r * 1.9, 0, Math.PI * 2); ctx.fill();
  const k = r * 2.3 / Math.max(glyph.w, glyph.h);
  ctx.translate(x - glyph.w * k / 2, y - glyph.h * k / 2);
  ctx.scale(k, k);
  ctx.fillStyle = col;
  ctx.fill(glyph.path);
  ctx.restore();
}
const sharedIcon = (x, y, r, col) => glyphIcon(x, y, r, col, GLYPH_SHARED);
const lockIcon = (x, y, r, col) => glyphIcon(x, y, r, col, GLYPH_LOCK);
const ACCESS_ICON = { sh: sharedIcon, pr: lockIcon };

// place an icon every ICON_STEP along the line, starting half a step in
function pathIcons(pts, col, icon) {
  const u = figmaPx(), step = ICON_STEP * u, r = 4.2 * u;
  let carry = step * 0.5;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], L = Math.hypot(bx - ax, by - ay);
    let d = carry;
    while (d <= L) {
      const t = d / L, X = ax + (bx - ax) * t, Y = ay + (by - ay) * t;
      icon(X, Y, r, col);
      reserve(X - r * 2, Y - r * 2, r * 4, r * 4);
      d += step;
    }
    carry = d - L;
  }
}


// ---- lines ----

// a full line in screen px
function strokePoly(pts, cert, width, dash, alpha = 1, access) {
  if (pts.length < 2) return;
  const col = colorOf(cert);
  if (alpha > 0.3) reserveLine(pts);   // labels keep clear of visible lines
  ctx.save();
  ctx.globalAlpha = alpha; ctx.lineCap = "round"; ctx.lineJoin = "round";
  if (access === "r") { ctx.setLineDash([0.1, width * 3.2]); ctx.lineDashOffset = -(dash || 0); }
  ctx.lineWidth = width; ctx.strokeStyle = ctx.shadowColor = col; ctx.shadowBlur = 8;
  tracePath(pts); ctx.stroke();
  if (ACCESS_ICON[access] && alpha > 0.15) pathIcons(pts, col, ACCESS_ICON[access]);
  ctx.restore();
}

// The line a ghost leaves behind: thin and blurred; the access icons stay sharp on top.
// dim < 1: stage 3 fades the trace almost away (unless hovered or revealed).
function softLine(pts, col, alpha = 1, access, dim = 1) {
  ctx.save();
  ctx.globalAlpha = 0.28 * dim * alpha; ctx.strokeStyle = ctx.shadowColor = col; ctx.shadowBlur = 14;
  ctx.filter = dim < 1 ? "blur(4.5px)" : "blur(2.6px)";
  ctx.lineWidth = 0.5; ctx.lineCap = ctx.lineJoin = "round";
  tracePath(pts); ctx.stroke();
  ctx.restore();
  reserveLine(pts);
  ctx.save();
  ctx.globalAlpha = dim < 1 ? 0.3 : 1;
  if (ACCESS_ICON[access]) pathIcons(pts, col, ACCESS_ICON[access]);
  ctx.restore();
}

function dot(x, y, r, color) {
  reserve(x - r - 2, y - r - 2, r * 2 + 4, r * 2 + 4);
  ctx.save();
  ctx.fillStyle = color; ctx.shadowColor = color; ctx.shadowBlur = 8;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}


// ---- background: land and the broadband grid ----

// Every outline like the Swiss border (#5A5A5A, 0.8 px). The Swiss views stay Dark;
// in stage 3, as the map zooms out to the world, the land fades in to white at 8 %.
function drawLand() {
  if (!LAND) return;
  const ring = r => {
    ctx.beginPath();
    r.forEach((p, i) => { const q = toScreen(wgsToWorld(p)); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); });
    ctx.closePath();
  };
  let world = 0;   // 0 = the Swiss views, 1 = zoomed out to the world
  if (state.scene >= 2) {
    const ch = switzerlandScale(), from = Math.log(ch * 0.25), to = Math.log(ch * 0.7);
    world = 1 - clamp01((Math.log(cam.s) - from) / (to - from));
  }
  ctx.save();
  ctx.fillStyle = `rgba(255,255,255,${(0.08 * world).toFixed(3)})`;
  ctx.strokeStyle = "#5a5a5a"; ctx.lineWidth = 0.8;
  for (const r of LAND.land) { ring(r); ctx.fill(); ctx.stroke(); }
  for (const r of LAND.ch) { ring(r); ctx.stroke(); }
  ctx.restore();
}

// the whole grid as one image, 1 px per square; brighter = more fibre
let gridImage = null;
const FIBRE_ALPHA = [34, 62, 100, 150, 215];
function renderGridImage() {
  const off = document.createElement("canvas");
  off.width = GRID.w; off.height = GRID.h;
  const c = off.getContext("2d"), img = c.createImageData(GRID.w, GRID.h);
  for (let i = 0; i < GRID.data.length; i++) {
    const v = GRID.data[i];
    if (v === EMPTY) continue;
    img.data.set([255, 255, 255, FIBRE_ALPHA[Math.floor(v / 25)]], i * 4);
  }
  c.putImageData(img, 0, 0);
  gridImage = off;
}

function drawGrid(alpha) {
  if (!gridImage || alpha <= 0) return;
  const dpr = window.devicePixelRatio || 1, r = GRID.res, o = lv95ToWorld(GRID.left, GRID.top);
  ctx.save();
  ctx.globalAlpha = alpha; ctx.imageSmoothingEnabled = false;
  // camera, then the LV95 affine, applied to pixel (col, row)
  ctx.setTransform(dpr * cam.s, 0, 0, dpr * cam.s, dpr * (VW / 2 - cam.x * cam.s), dpr * (VH / 2 - cam.y * cam.s));
  ctx.transform(r * LV95_EAST[0], r * LV95_EAST[1], -r * LV95_NORTH[0], -r * LV95_NORTH[1], o[0], o[1]);
  ctx.drawImage(gridImage, 0, 0);
  ctx.restore();
}

// close-up: outline every visible 250 m square; the neighbours show their pattern faintly,
// a little brighter under the pointer
let mouseAt = null;    // pointer in canvas px
function drawCells() {
  const px = cellPx();
  if (px < 40 || !GRID) return;
  const a = worldToLv95(toWorld(0, 0)), b = worldToLv95(toWorld(VW, VH));
  const E0 = Math.min(a[0], b[0]) - 500, E1 = Math.max(a[0], b[0]) + 500;
  const N0 = Math.min(a[1], b[1]) - 500, N1 = Math.max(a[1], b[1]) + 500;
  const alpha = clamp01((px - 40) / 80);
  const own = model ? cellCorner(model.pl.E, model.pl.N) : [0, 0];
  ctx.save(); ctx.globalAlpha = alpha;
  for (let E = Math.floor((E0 - GRID.left) / 250) * 250 + GRID.left; E < E1; E += 250) {
    for (let N = GRID.top - Math.floor((GRID.top - N1) / 250) * 250; N > N0; N -= 250) {
      const c = cellAt(E + 125, N - 125);
      const q = squareCorners(E, N).map(toScreen);
      tracePath(q); ctx.closePath();
      ctx.strokeStyle = "rgba(255,255,255,0.18)"; ctx.lineWidth = 1; ctx.stroke();
      const isOwn = model && Math.abs(E - own[0]) < 1 && Math.abs(N - own[1]) < 1;
      if (!c || isOwn) continue;
      const bb = boundsOf(q);
      const over = mouseAt && mouseAt[0] >= bb.x0 && mouseAt[0] <= bb.x1 && mouseAt[1] >= bb.y0 && mouseAt[1] <= bb.y1;
      drawSquarePattern(q, c, (over ? 0.6 : 0.05) * alpha, true);
    }
  }
  ctx.restore();
}

function boundsOf(q) {
  const xs = q.map(p => p[0]), ys = q.map(p => p[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}


// ---- scale bar (HTML, bottom right of the map) ----
function drawScaleBar() {
  const target = 120 / cam.s;
  const pow = Math.pow(10, Math.floor(Math.log10(target)));
  const n = [1, 2, 5, 10].find(k => k * pow >= target) * pow;
  const text = n >= 1 ? fmtNum(n) + " km" : Math.round(n * 1000) + " m";
  document.getElementById("scale").innerHTML = `${text}<i style="width:${n * cam.s}px"></i>`;
}
