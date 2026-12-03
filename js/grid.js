"use strict";
// =============================================================================
// BAKOM broadband grid: Switzerland in 250 m squares (data/grid.json).
//
// Each square is one byte: fibre × 25 + coax × 5 + copper, each a BAKOM class 0–4
// (see CLASS_LABEL). 255 = no buildings. The bytes are stored gzipped and base64-encoded.
// =============================================================================

let GRID = null;   // { left, top (LV95 of the top-left corner), res (250), w, h, data: Uint8Array }
let LAND = null;   // { land: coastlines, ch: Swiss border }, rings of [lon, lat]

const EMPTY = 255;

async function loadGrid() {
  const g = await (await fetch("data/grid.json")).json();
  const bytes = Uint8Array.from(atob(g.gz), c => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  g.data = new Uint8Array(await new Response(stream).arrayBuffer());
  delete g.gz;
  return g;
}

async function loadLand() {
  const land = await (await fetch("data/land.json")).json();
  // rings that cross the date line: move the smaller side over, so they are drawn in one piece
  for (const ring of land.land) {
    const xs = ring.map(p => p[0]);
    if (Math.max(...xs) - Math.min(...xs) <= 180) continue;
    const east = xs.filter(x => x > 0).length >= xs.length / 2;
    for (const p of ring) {
      if (east && p[0] < -100) p[0] += 360;
      if (!east && p[0] > 100) p[0] -= 360;
    }
  }
  return land;
}

// index of the square that contains an LV95 point, or -1 outside the grid
function cellIndex(E, N) {
  const col = Math.floor((E - GRID.left) / GRID.res), row = Math.floor((GRID.top - N) / GRID.res);
  if (col < 0 || row < 0 || col >= GRID.w || row >= GRID.h) return -1;
  return row * GRID.w + col;
}

// a byte → { fibre, coax, copper } classes, or null for an empty square
function decodeCell(v) {
  return v === EMPTY ? null : { fibre: Math.floor(v / 25), coax: Math.floor(v / 5) % 5, copper: v % 5 };
}

function cellAt(E, N) {
  const i = GRID ? cellIndex(E, N) : -1;
  return i < 0 ? null : decodeCell(GRID.data[i]);
}

// the nearest square with buildings, searching outwards ring by ring (up to 20 squares away)
function nearestCell(E, N) {
  for (let r = 0; r < 20; r++) {
    for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;   // only the ring itself
      const i = cellIndex(E + dx * GRID.res, N + dy * GRID.res);
      if (i >= 0 && GRID.data[i] !== EMPTY) return i;
    }
  }
  return -1;
}

// LV95 centre of a square
function cellCentre(i) {
  const col = i % GRID.w, row = Math.floor(i / GRID.w);
  return [GRID.left + (col + 0.5) * GRID.res, GRID.top - (row + 0.5) * GRID.res];
}

// LV95 top-left corner of the square that contains a point (squares are 250 m)
function cellCorner(E, N) {
  return [GRID.left + Math.floor((E - GRID.left) / 250) * 250, GRID.top - Math.floor((GRID.top - N) / 250) * 250];
}

// the four corners of a square in world space, from its LV95 top-left corner
const squareCorners = (E, N) => [lv95ToWorld(E, N), lv95ToWorld(E + 250, N), lv95ToWorld(E + 250, N - 250), lv95ToWorld(E, N - 250)];


// ---- route search ----
// A* over the 250 m grid, cheap where fibre coverage is high.
// An estimate of the route, not the real trench.
const STEP_COST = [9, 5, 2.6, 1.5, 1];   // per fibre class 0–4
const EMPTY_COST = 22;
const NEIGHBOURS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];

// a min-priority queue (binary heap) of grid indices
function makeQueue() {
  const items = [], prio = [];
  const swap = (a, b) => { [items[a], items[b]] = [items[b], items[a]]; [prio[a], prio[b]] = [prio[b], prio[a]]; };
  return {
    get size() { return items.length; },
    push(i, p) {
      items.push(i); prio.push(p);
      let k = items.length - 1;
      while (k) {
        const parent = (k - 1) >> 1;
        if (prio[parent] <= prio[k]) break;
        swap(parent, k); k = parent;
      }
    },
    pop() {
      const top = items[0], lastItem = items.pop(), lastPrio = prio.pop();
      if (items.length) {
        items[0] = lastItem; prio[0] = lastPrio;
        let k = 0;
        for (;;) {
          const l = 2 * k + 1, r = l + 1;
          let m = k;
          if (l < items.length && prio[l] < prio[m]) m = l;
          if (r < items.length && prio[r] < prio[m]) m = r;
          if (m === k) break;
          swap(m, k); k = m;
        }
      }
      return top;
    }
  };
}

// cheapest chain of square indices from square `start` to square `goal`
function findRoute(start, goal) {
  const W = GRID.w, n = GRID.data.length;
  const cost = new Float32Array(n).fill(Infinity), from = new Int32Array(n).fill(-1), done = new Uint8Array(n);
  const gx = goal % W, gy = Math.floor(goal / W);
  const estimate = i => {
    const dx = Math.abs(i % W - gx), dy = Math.abs(Math.floor(i / W) - gy);
    return (Math.max(dx, dy) + 0.414 * Math.min(dx, dy)) * 1.05;
  };
  const queue = makeQueue();
  cost[start] = 0;
  queue.push(start, estimate(start));
  while (queue.size) {
    const i = queue.pop();
    if (done[i]) continue;
    done[i] = 1;
    if (i === goal) break;
    const x = i % W, y = Math.floor(i / W);
    for (const [dx, dy, len] of NEIGHBOURS) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= GRID.h) continue;
      const j = ny * W + nx;
      if (done[j]) continue;
      const v = GRID.data[j];
      const c = cost[i] + len * (v === EMPTY ? EMPTY_COST : STEP_COST[Math.floor(v / 25)]);
      if (c < cost[j]) { cost[j] = c; from[j] = i; queue.push(j, c + estimate(j)); }
    }
  }
  const route = [];
  for (let i = goal; i >= 0; i = from[i]) { route.push(i); if (i === start) break; }
  return route.reverse();
}
