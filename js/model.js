"use strict";
// =============================================================================
// App state, the route of one prompt, and its timing
// =============================================================================

const state = {
  place: PLACES[0],    // ÉCAL or Lausanne centre
  provider: "claude",
  conn: "wifi",        // "wifi" | "mobile"
  selected: null,      // id of the data centre path chosen in stage 3 (null = default guess)
  hover: null,         // id of the path under the pointer
  scene: 0,            // stage 0 Public Enter · 1 Shared Exchange · 2 Private Enclosure
  t: 0,                // seconds since the stage started
  playing: true,
  free: false,         // the visitor moved the camera: stop following the stage
  trace: false,        // "Reveal traces of uncertainty"
  jump: false          // jumped to by a tab or prev / next: stage 1 then leaves out the text "i3"
};

let model = null;
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const selectedPath = () => model.paths.find(p => p.id === state.selected) || model.paths.find(p => p.def);


// ---- timing per stage (seconds) ----
const GHOST_START = [6, 1.2, 1.3];  // when the prompt leaves, per stage (stage 1 waits for the dive)
const HOLD = 0.8;                   // the finished map stays this long before the next stage starts
let sceneDur = [9.5, 8, 8];         // set in buildModel from the route


// ---- the route ----
const routeCache = new Map();

// Through Switzerland: your square → (traceroute hops) → the hub, along the squares with the most fibre.
function swissRoute(place, provider, observed) {
  const hops = [];
  if (observed) {
    if (provider.hub === "cixp") hops.push("yverdonSwitch", "lausanneSwitch");
    else hops.push("yverdonSwitch", "lausanneSwitch", "fribourgSwitch", "bernSwitch", "baselSwitch", "zurichSwitch");
  }
  const key = [place.E, place.N, provider.hub, hops.join()].join("|");
  if (routeCache.has(key)) return routeCache.get(key);

  const stops = [[place.E, place.N], ...hops.map(k => wgsToLv95(...POINTS[k].ll)), wgsToLv95(...POINTS[provider.hub].ll)];
  const lv = [[place.E, place.N]], hopAt = [];
  let km = 0;
  for (let k = 1; k < stops.length; k++) {
    const cells = findRoute(nearestCell(...stops[k - 1]), nearestCell(...stops[k]));
    for (let j = 1; j < cells.length; j++) {
      const p = cellCentre(cells[j]), q = lv[lv.length - 1];
      km += Math.hypot(p[0] - q[0], p[1] - q[1]) / 1000;
      lv.push(p);
    }
    if (k < stops.length - 1) hopAt.push({ key: hops[k - 1], at: lv.length - 1 });
  }
  const pts = lv.map(p => lv95ToWorld(p[0], p[1]));
  const route = { pts, cum: cumulativeLength(pts), km, hops: hopAt };
  routeCache.set(key, route);
  return route;
}

// Out of Switzerland: hub → (cable landings) → data centre, straight lines × LAND_FACTOR / SEA_FACTOR.
function dataCentrePath(hub, dc) {
  const keys = [hub, ...dc.via, dc.to];
  const segs = [];
  let land = 0, sea = 0;
  for (let i = 1; i < keys.length; i++) {
    const kind = keys[i] === "vabeach" ? "sea" : "land";
    const km = haversine(POINTS[keys[i - 1]].ll, POINTS[keys[i]].ll) * (kind === "sea" ? SEA_FACTOR : LAND_FACTOR);
    segs.push({ a: keys[i - 1], b: keys[i], kind, km });
    if (kind === "sea") sea += km; else land += km;
  }
  const pts = keys.map(pointToWorld);
  return {
    id: dc.to, def: !!dc.def, st: dc.st, why: dc.why,
    name: POINTS[dc.to].name, via: dc.via.map(v => POINTS[v].name),
    segs, land, sea, totalKm: land + sea,
    pts, cum: cumulativeLength(pts),
    keys: pts.map((_, i) => i),
    sched: schedule(segs.map(s => s.km), { back: true, pace: FLIGHT_PACE })   // out to the data centre and back to Europe
  };
}

// The cable type you most likely start on: the most common one in your square.
function lastMileType(cell) {
  if (!cell) return "fibre";
  if (cell.fibre >= cell.copper && cell.fibre >= cell.coax) return "fibre";
  return cell.copper >= cell.coax ? "copper" : "coax";
}

function buildModel() {
  const pl = state.place;
  const measured = (MEASURED[pl.id + ":" + state.conn] || {})[state.provider] || {};
  const P = { ...PROVIDERS[state.provider], ...measured };
  const observed = state.conn === "wifi" && pl.id === "ecal" && P.hubObserved;   // our traceroute from ÉCAL saw the hops
  const cell = cellAt(pl.E, pl.N);

  const type = lastMileType(cell);
  const lastMile = { km: LOCAL_KM, type, kg: type === "fibre" ? DUCT.kg : type === "copper" ? COPPER.kg : null };

  // stage 2: the Swiss route, split into legs at the traceroute hops
  const swiss = GRID
    ? swissRoute(pl, P, observed)
    : { pts: [lv95ToWorld(pl.E, pl.N), pointToWorld(P.hub)], cum: [0, 1], km: 0, hops: [] };
  const last = swiss.pts.length - 1;
  const hopKeys = swiss.hops.map(h => h.at).filter((v, i, a) => v > 0 && v < last && a.indexOf(v) === i);
  swiss.keys = [0, ...hopKeys, last];
  swiss.sched = schedule(legKm(swiss.pts, swiss.keys, swiss.km), { linear: true });

  // stage 3: one path per possible data centre
  const paths = P.dcs.map(dc => dataCentrePath(P.hub, dc));

  // stage 1: device → (antenna | building entry) → street → towards the exchange
  const s1 = schedule(state.conn === "mobile" ? [RADIO_KM, 0.15, LOCAL_KM] : [0.02, 0.06, LOCAL_KM]);

  const def = paths.find(p => p.def) || paths[0];
  sceneDur = [GHOST_START[0] + s1.total + 0.4, GHOST_START[1] + swiss.sched.total + 0.4, GHOST_START[2] + def.sched.total + 0.4];

  return { P, pl, observed, cell, lastMile, swiss, paths, s1, home: lv95ToWorld(pl.E, pl.N), hub: pointToWorld(P.hub) };
}

// km of each leg between the keys (indices into pts), scaled so they add up to totalKm
function legKm(pts, keys, totalKm) {
  const c = cumulativeLength(pts), L = c[c.length - 1] || 1;
  return keys.slice(1).map((k, i) => (c[k] - c[keys[i]]) / L * totalKm);
}


// ---- timing of the travelling prompt ----
// The prompt is a ghost of light: it jumps from hop to hop, fast at the start and slowing down at the end,
// fades out on arrival, and the next jump starts from there.

const easeInOutCubic = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeInOutQuint = t => t < 0.5 ? 16 * t * t * t * t * t : 1 - Math.pow(-2 * t + 2, 5) / 2;   // every jump
const easeOutCubic = t => 1 - Math.pow(1 - t, 3);

const PACE = 1.7;               // the ghost's pace: seconds are multiplied by this
const JUMP_PACE = PACE * 1.85;  // stage 1: the comet jumps slower than the sober stage 2
const FLIGHT_PACE = PACE;       // stage 3: the long flights, at the pace of stage 2
const PAUSE_ON_HOP = 0.14;
const PAUSE_AT_TURN = 0.35;     // before turning back
const hopDur = km => 0.55 + 0.32 * Math.log10(1 + Math.max(0, km));

// km: length of each leg. Returns { legs: [{ i, back, t0, d, km }], total, outKm }
//   back    after the last hop, jump the same way back
//   linear  one steady speed over the whole route, no pauses on the hops (stage 2)
//   pace    seconds are multiplied by this (default JUMP_PACE)
function schedule(km, { back = false, linear = false, pace = JUMP_PACE } = {}) {
  const legs = [];
  let t = 0;

  if (linear) {
    const T = km.reduce((a, k) => a + hopDur(k) * PACE, 0), K = km.reduce((a, b) => a + b, 0) || 1;
    km.forEach((k, i) => {
      const d = Math.max(0.05, T * k / K);
      legs.push({ i, back: false, t0: t, d, km: k });
      t += d;
    });
    return { legs, total: t, outKm: K, linear: true };
  }

  const jump = (k, i, isBack) => {
    const d = hopDur(k) * pace;
    legs.push({ i, back: isBack, t0: t, d, km: k });
    t += d + PAUSE_ON_HOP;
  };
  km.forEach((k, i) => jump(k, i, false));
  if (back) {
    t += PAUSE_AT_TURN;
    km.slice().reverse().forEach((k, j) => jump(k, km.length - 1 - j, true));
  }
  return { legs, total: t, outKm: km.reduce((a, b) => a + b, 0) };
}

// Where is the ghost at time tau?
//   leg     the leg it is on (null between jumps)
//   l       0–1 along that leg (not eased)
//   out     share of the outbound km done (eased like the jumps)
//   passed  number of outbound legs finished
function ghostState(sc, tau) {
  let leg = null, l = 0;
  for (const g of sc.legs) {
    if (tau >= g.t0 && tau < g.t0 + g.d) { leg = g; l = (tau - g.t0) / g.d; break; }
  }
  let done = 0;
  for (const g of sc.legs) {
    if (g.back) break;
    if (tau >= g.t0 + g.d) done += g.km;
    else if (tau > g.t0) done += g.km * (sc.linear ? (tau - g.t0) / g.d : easeInOutQuint((tau - g.t0) / g.d));
  }
  return {
    leg, l,
    out: sc.outKm ? done / sc.outKm : clamp01(tau / sc.total),
    passed: sc.legs.filter(g => !g.back && tau >= g.t0 + g.d).length
  };
}

const outboundLegs = sc => sc.legs.filter(g => !g.back);
const lastOutboundLeg = sc => outboundLegs(sc).pop();

// the timing of the prompt in stage k
const stageSchedule = k => k === 0 ? model.s1 : k === 1 ? model.swiss.sched : selectedPath().sched;

// the ghost running in stage k right now
function ghostFor(k) {
  if (state.scene !== k) return null;
  return { sc: stageSchedule(k), tau: state.t - GHOST_START[k] };
}

// how much of stage k is drawn at the current time, 0–1
function sceneProgress(k) {
  if (k < state.scene) return 1;
  if (k > state.scene) return 0;
  const tau = state.t - GHOST_START[k], sc = stageSchedule(k);
  if (tau <= 0) return 0;
  return tau >= sc.total ? 1 : ghostState(sc, tau).out;
}
