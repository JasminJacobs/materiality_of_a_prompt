"use strict";
// =============================================================================
// The pattern inside a square (as in the Figma frame)
//
// One patch per connection type, area = share of buildings (class midpoint), filled with that type's symbol.
// Coax top left, copper top right, fibre bottom left; they overlap.
// =============================================================================

const patternCache = new Map();
function drawSquarePattern(q, c, alpha, light) {
  const { x0, x1, y0, y1 } = boundsOf(q);
  const S = Math.min(x1 - x0, y1 - y0);
  if (light) {
    // neighbours: a cached tile, no background
    const dpr = window.devicePixelRatio || 1, size = Math.max(8, Math.round(S / 4) * 4);
    const key = c.fibre + "" + c.coax + c.copper + ":" + size;
    let tile = patternCache.get(key);
    if (!tile) {
      if (patternCache.size > 400) patternCache.clear();
      tile = document.createElement("canvas");
      tile.width = tile.height = Math.ceil(size * dpr);
      const screenCtx = ctx;
      ctx = tile.getContext("2d"); ctx.scale(dpr, dpr);
      drawPattern(0, 0, size, c);
      ctx = screenCtx;
      patternCache.set(key, tile);
    }
    ctx.save(); ctx.globalAlpha = alpha; ctx.drawImage(tile, x0, y0, S, S); ctx.restore();
    return;
  }
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.fillStyle = "rgba(37,37,37,0.92)"; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  drawPattern(x0, y0, S, c);
  ctx.restore();
}

// [type, x offset, y offset (null = bottom)], as a share of the square
const PATTERN_LAYERS = [["coax", 0, 0], ["copper", 0.145, 0.021], ["fibre", 0.009, null]];
const PATTERN_SPACING = { copper: 30.4, coax: 21.8, fibre: 21 };   // symbols per square side

function drawPattern(x0, y0, S, c) {
  ctx.save(); ctx.fillStyle = "#ffffff"; ctx.strokeStyle = "#ffffff";
  for (const [type, dx, dy] of PATTERN_LAYERS) {
    const side = S * Math.sqrt(CLASS_SHARE[c[type]]);
    if (side < 2) continue;
    let ox = x0 + S * dx;
    if (ox + side > x0 + S) ox = x0 + S - side;
    const oy = dy === null ? y0 + S - side : y0 + S * dy;
    ctx.save(); ctx.beginPath(); ctx.rect(ox, oy, side, side); ctx.clip();
    const sp = S / PATTERN_SPACING[type];
    for (let y = oy + sp / 2; y < oy + side + sp; y += sp) {
      for (let x = ox + sp / 2; x < ox + side + sp; x += sp) drawSymbol(type, x, y, sp);
    }
    ctx.restore();
  }
  ctx.restore();
}

// copper: a dot · coax: a dot in a ring · fibre: seven small dots
function drawSymbol(type, x, y, sp) {
  if (type === "copper") {
    ctx.beginPath(); ctx.arc(x, y, sp * 0.31, 0, Math.PI * 2); ctx.fill();
  } else if (type === "coax") {
    ctx.beginPath(); ctx.arc(x, y, sp * 0.15, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = Math.max(0.5, sp * 0.04);
    ctx.beginPath(); ctx.arc(x, y, sp * 0.34, 0, Math.PI * 2); ctx.stroke();
  } else {
    const r = sp * 0.12, d = sp * 0.27;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3, cx = x + d * Math.cos(a), cy = y + d * Math.sin(a);
      ctx.moveTo(cx + r, cy); ctx.arc(cx, cy, r, 0, Math.PI * 2);
    }
    ctx.fill();
  }
}
