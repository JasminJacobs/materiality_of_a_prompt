"use strict";
// =============================================================================
// The travelling prompt ("ghost") and the line it leaves behind
//
// pts:  the route in screen px
// keys: indices into pts where the hops are; leg i runs from keys[i] to keys[i + 1]
// sc:   its timing, from schedule() in model.js; tau: seconds since it left
// =============================================================================

// the points of leg i, reversed on the way back
function legPoints(pts, keys, i, back) {
  const seg = pts.slice(keys[i], keys[i + 1] + 1);
  return back ? seg.reverse() : seg;
}

// the part of the route reached so far, growing hop by hop with the same easing as the ghost
function traced(pts, keys, sc, tau) {
  if (tau <= 0) return [];
  const out = [pts[0]];
  for (const g of sc.legs) {
    if (g.back) return out;
    const seg = legPoints(pts, keys, g.i, false);
    if (tau >= g.t0 + g.d) { out.push(...seg.slice(1)); continue; }
    if (tau > g.t0) {
      const u = (tau - g.t0) / g.d;
      out.push(...lineUpTo(seg, sc.linear ? u : easeInOutQuint(u)).slice(1));
    }
    return out;
  }
  return out;
}

// stages 1 and 3: a comet of light that leaves a thin soft line
function drawTravel(pts, keys, sc, tau, cert, width, alpha, access, dim) {
  const col = colorOf(cert), line = traced(pts, keys, sc, tau);
  if (line.length > 1) softLine(line, col, alpha, access, dim);
  drawGhost(pts, keys, sc, tau, col, width, alpha);
}

// stage 2: sober. One steady speed, a plain line and a small plain dot, no glow.
function drawPlain(pts, keys, sc, tau, cert, width) {
  const col = colorOf(cert), line = traced(pts, keys, sc, tau);
  ctx.save();
  ctx.strokeStyle = ctx.fillStyle = col; ctx.lineWidth = width; ctx.lineJoin = "round"; ctx.lineCap = "butt";
  if (line.length > 1) { tracePath(line); ctx.stroke(); }
  const st = ghostState(sc, tau);
  if (st.leg) {
    const h = pointAt(legPoints(pts, keys, st.leg.i, st.leg.back), st.l);
    ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(h[0], h[1], width * 0.9, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// the comet: a flash where a jump lands, a wavering blurred tail and a flickering head
const TRAIL_STEPS = 22;
const FLASH_TIME = 0.6;
// a wavering, mysterious drift: the head trembles sideways and the tail follows the same tremble a moment later
const wobble = t => Math.sin(t * 5.3) + 0.6 * Math.sin(t * 11.7 + 1.3) + 0.35 * Math.sin(t * 23.1 + 2.1);

function drawGhost(pts, keys, sc, tau, col, width, alpha = 1) {
  if (tau > sc.total && sc.legs.length) { drawRestingBulb(pts, keys, sc, tau, col, width, alpha); return; }
  if (tau < 0) return;
  ctx.save(); ctx.lineCap = "round"; ctx.lineJoin = "round";

  // a ring flashes where a jump lands
  for (const g of sc.legs) {
    const since = tau - (g.t0 + g.d);
    if (since < 0 || since > FLASH_TIME) continue;
    const seg = legPoints(pts, keys, g.i, g.back), end = seg[seg.length - 1], k = since / FLASH_TIME;
    ctx.globalAlpha = alpha * (1 - k) * 0.9; ctx.strokeStyle = ctx.shadowColor = col; ctx.shadowBlur = 10; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(end[0], end[1], 3 + 12 * easeOutCubic(k), 0, Math.PI * 2); ctx.stroke();
  }

  const st = ghostState(sc, tau);
  if (st.leg) {
    const g = st.leg, seg = legPoints(pts, keys, g.i, g.back);
    const fade = st.l < 0.8 ? 1 : 1 - (st.l - 0.8) / 0.2;
    const amp = (3 + width * 1.2) * Math.sin(Math.PI * Math.min(1, st.l * 1.2));   // calm at the start and the landing

    // the trail: earlier positions on this leg, pushed sideways by the wobble
    const trail = [];
    for (let j = 0; j <= TRAIL_STEPS; j++) {
      const lt = Math.max(0, st.l - j * 0.035 / g.d);
      const p0 = pointAt(seg, easeInOutQuint(lt)), p1 = pointAt(seg, Math.min(1, easeInOutQuint(lt) + 0.01));
      const dx = p1[0] - p0[0], dy = p1[1] - p0[1], L = Math.hypot(dx, dy) || 1;
      const w = amp * wobble(tau - j * 0.03) * 0.55;
      trail.push([p0[0] - dy / L * w, p0[1] + dx / L * w]);
    }

    // tail: widens and fades behind the head
    ctx.strokeStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 0; ctx.lineCap = "round";
    for (let j = TRAIL_STEPS - 1; j >= 0; j--) {
      const a = trail[j], b = trail[j + 1], k = j / TRAIL_STEPS;
      ctx.filter = "blur(" + (2 + 6 * k).toFixed(1) + "px)";
      ctx.globalAlpha = alpha * fade * 0.55 * Math.pow(1 - k, 1.4);
      ctx.lineWidth = width * (2 + 6 * k);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }

    // head: a soft halo, then the bright core (the defined colour itself) with a slight flicker
    const h = trail[0];
    ctx.filter = "blur(7px)"; ctx.globalAlpha = alpha * fade * 0.6; ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(h[0], h[1], width * 5 + 7, 0, Math.PI * 2); ctx.fill();
    ctx.filter = "blur(2px)";
    ctx.globalAlpha = alpha * fade * (0.78 + 0.22 * Math.sin(tau * 17.3) * Math.sin(tau * 6.1));
    ctx.shadowColor = col; ctx.shadowBlur = 24;
    ctx.beginPath(); ctx.arc(h[0], h[1], width * 2.4 + 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.filter = "none";
  }
  ctx.restore();
}

// arrived: the bulb rests where it landed, glowing slowly, until the next slide
function drawRestingBulb(pts, keys, sc, tau, col, width, alpha) {
  const g = sc.legs[sc.legs.length - 1], seg = legPoints(pts, keys, g.i, g.back), h = seg[seg.length - 1];
  ctx.save();
  ctx.fillStyle = ctx.shadowColor = col;
  ctx.filter = "blur(7px)"; ctx.globalAlpha = alpha * 0.45;
  ctx.beginPath(); ctx.arc(h[0], h[1], width * 5 + 7, 0, Math.PI * 2); ctx.fill();
  ctx.filter = "blur(2px)"; ctx.globalAlpha = alpha * (0.7 + 0.2 * Math.sin(tau * 3.1) * Math.sin(tau * 1.7)); ctx.shadowBlur = 20;
  ctx.beginPath(); ctx.arc(h[0], h[1], width * 2.4 + 2.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
