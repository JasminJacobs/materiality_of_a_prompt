"use strict";
// =============================================================================
// Canvas and camera
//
// The camera looks at world space: cam.x / cam.y is the world point in the middle of the canvas,
// cam.s is screen px per km.
// =============================================================================

const canvas = document.getElementById("map");
let ctx = null;
let VW = 0, VH = 0;                 // canvas size in CSS px
let cam = { x: 0, y: 0, s: 1 };
let sceneStart = null;              // the camera when the current stage started; stages glide from there
let rejoin = null;                  // { from, start, dur }: gliding back to the stage camera after the visitor moved it

function resize() {
  const r = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  VW = r.width; VH = r.height;
  canvas.width = Math.max(1, Math.round(VW * dpr));
  canvas.height = Math.max(1, Math.round(VH * dpr));
  ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

const toScreen = p => [(p[0] - cam.x) * cam.s + VW / 2, (p[1] - cam.y) * cam.s + VH / 2];
const toWorld = (x, y) => [(x - VW / 2) / cam.s + cam.x, (y - VH / 2) / cam.s + cam.y];

// screen size of one 250 m square
const cellPx = () => 0.25 * cam.s;

// A camera that shows all pts, with padding in Figma px (on desktop the top is at least 90)
// and a minimum size in km. On mobile the map is narrow and nothing lies over it: small fixed padding.
function fit(pts, padT = 70, padB = 80, padL = 40, padR = 220, minKm = 2) {
  const U = figmaPx();
  if (MOBILE.matches) { padT = 34 * U; padB = 46 * U; padL = 22 * U; padR = 22 * U; }
  else { padT = Math.max(padT, 90 * U); padB *= U; padL *= U; padR *= U; }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) {
    x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]);
    y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]);
  }
  const bw = Math.max(x1 - x0, minKm), bh = Math.max(y1 - y0, minKm * 0.6);
  const s = Math.min((VW - padL - padR) / bw, (VH - padT - padB) / bh);
  return { x: (x0 + x1) / 2 - ((padL - padR) / 2) / s, y: (y0 + y1) / 2 - ((padT - padB) / 2) / s, s };
}

// the whole of Switzerland
function switzerlandCam() {
  if (!GRID) return { x: 0, y: -46.8 * KM_PER_DEG_LAT, s: VW / 400 };
  return fit([lv95ToWorld(GRID.left, GRID.top), lv95ToWorld(GRID.left + GRID.w * GRID.res, GRID.top - GRID.h * GRID.res)], 60, 70, 20, 20);
}
// the zoom at which all of Switzerland fills the map
const switzerlandScale = () => switzerlandCam().s;

// close up on your square (it fills half the map, a little left of centre)
function squareCam() {
  const s = Math.min(VW, VH) * 0.5 / 0.25;
  return { x: model.home[0] + 40 / s, y: model.home[1], s };
}

// your square, the Swiss route and the hub
const swissCam = () => fit([model.home, ...model.swiss.pts, model.hub], 80, 90, 40, 240, 3);

// move from camera a to b: t for the zoom (log scale), tc for the centre (defaults to t)
function lerpCam(a, b, t, tc = t) {
  return {
    x: a.x + (b.x - a.x) * tc,
    y: a.y + (b.y - a.y) * tc,
    s: Math.exp(Math.log(a.s) + (Math.log(b.s) - Math.log(a.s)) * t)
  };
}

// the camera of stage k at stage time t
function sceneCam(k, t) {
  if (k === 0) {
    // dive from Switzerland to your square; the centre arrives before the zoom does, so the dive stays on your square
    return lerpCam(switzerlandCam(), squareCam(), easeInOutCubic(clamp01(t / 6)), easeInOutCubic(clamp01(t / 3.5)));
  }
  if (k === 1) {
    const target = swissCam();
    return lerpCam(sceneStart || target, target, easeInOutCubic(clamp01(t / 1.2)));
  }
  // stage 3: start on the Swiss view and widen the frame as the ghost travels
  const target = fit(stage3InView(t - GHOST_START[2]), 90, 110, 90, 260, 6);
  return lerpCam(sceneStart || target, target, easeInOutCubic(clamp01(t / 1.0)));
}

// the world points stage 3 keeps in frame at ghost time tau
function stage3InView(tau) {
  const seen = [model.home, model.hub, ...model.swiss.pts];
  const sel = selectedPath(), selOut = lastOutboundLeg(sel.sched);
  for (const p of model.paths) {
    // the other possibilities appear once the default has arrived
    if (p.id !== sel.id) {
      if (tau >= selOut.t0 + selOut.d) seen.push(...p.pts);
      continue;
    }
    const lastOut = lastOutboundLeg(p.sched);
    if (tau >= lastOut.t0 + lastOut.d) { seen.push(...p.pts); continue; }
    const st = ghostState(p.sched, Math.max(0, tau));
    for (let i = 0; i <= st.passed; i++) seen.push(p.pts[i]);
    // the frame runs a little ahead of the ghost, so it always moves inside the zoom area
    if (st.leg && !st.leg.back) seen.push(pointAt(legPoints(p.pts, p.keys, st.leg.i, false), easeInOutQuint(clamp01(st.l * 1.6))));
  }
  return seen;
}
