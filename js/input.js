"use strict";
// =============================================================================
// Input: the choices, the buttons, the keyboard, and the mouse on the map
// =============================================================================

function initControls() {
  // each stage tab gets a white copy of its label that fills in as the stage plays (updateSceneTabs)
  document.querySelectorAll(".scene").forEach(b => {
    const prog = document.createElement("span");
    prog.className = "prog";
    prog.setAttribute("aria-hidden", "true");
    prog.append(...[...b.children].map(c => c.cloneNode(true)));
    b.appendChild(prog);
  });

  // the three choices
  const placeSelect = document.getElementById("place");
  for (const p of PLACES) {
    const o = document.createElement("option");
    o.value = p.id; o.textContent = p.name;
    placeSelect.appendChild(o);
  }
  placeSelect.addEventListener("change", () => {
    state.place = PLACES.find(p => p.id === placeSelect.value);
    state.selected = null;
    update(0);
  });

  const providers = document.getElementById("providers");
  for (const [id, p] of Object.entries(PROVIDERS)) {
    const b = document.createElement("button");
    b.className = "chip"; b.textContent = p.label; b.dataset.p = id;
    b.setAttribute("aria-pressed", id === state.provider);
    b.addEventListener("click", () => {
      state.provider = id; state.selected = null;
      providers.querySelectorAll(".chip").forEach(x => x.setAttribute("aria-pressed", x.dataset.p === id));
      update(state.scene === 0 ? undefined : 1);
    });
    providers.appendChild(b);
  }

  const connChips = document.querySelectorAll("#conn .chip");
  connChips.forEach(b => b.addEventListener("click", () => {
    state.conn = b.dataset.conn;
    connChips.forEach(x => x.setAttribute("aria-pressed", x === b));
    update(0);
  }));

  // stage tabs and the buttons over the map
  document.querySelectorAll(".scene").forEach(b => b.addEventListener("click", () => { skipIntro(); jumpToStage(+b.dataset.scene); }));
  document.getElementById("trace").addEventListener("click", e => {
    state.trace = !state.trace;
    e.currentTarget.setAttribute("aria-pressed", state.trace);
    e.currentTarget.textContent = state.trace ? "Hide traces of uncertainty" : "Reveal traces of uncertainty";
  });
  document.getElementById("play").addEventListener("click", togglePlay);
  document.getElementById("stagePrev").addEventListener("click", () => stageStep(-1));
  document.getElementById("stageNext").addEventListener("click", () => stageStep(1));
  document.getElementById("zoomIn").addEventListener("click", () => zoomBy(1.6));
  document.getElementById("zoomOut").addEventListener("click", () => zoomBy(1 / 1.6));

  canvas.addEventListener("keydown", e => {
    const step = 60 / cam.s;
    const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (move) { e.preventDefault(); cam.x += move[0]; cam.y += move[1]; takeCamera(); }
    if (e.key === "+" || e.key === "=") zoomBy(1.4);
    if (e.key === "-") zoomBy(1 / 1.4);
    if (e.key === " ") { e.preventDefault(); togglePlay(); }
  });
}

function togglePlay() {
  if (state.playing) {
    state.playing = false;
  } else if (isEnded()) {
    restartIntro();
    return;
  } else {
    state.playing = true;
    if (state.free) { rejoin = { from: { ...cam }, start: performance.now() }; state.free = false; }
  }
  syncUI();
}

// the visitor moved the camera: pause and stop following the stage
function takeCamera() {
  state.free = true; state.playing = false; syncUI();
}

// zoom by factor k around the canvas point (x, y)
function zoomBy(k, x = VW / 2, y = VH / 2) {
  const before = toWorld(x, y);
  cam.s = Math.max(0.02, Math.min(20000, cam.s * k));
  const after = toWorld(x, y);
  cam.x += before[0] - after[0]; cam.y += before[1] - after[1];
  takeCamera();
}


// ---- mouse on the map ----
let drag = null;          // { x, y, cx, cy, moved } while the pointer is down
let lastClick = 0;        // time of a first click on your square, waiting for a second one

const canvasPoint = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };

function initMap() {
  canvas.addEventListener("wheel", e => {
    e.preventDefault();
    zoomBy(Math.exp(-e.deltaY * 0.0015), ...canvasPoint(e));
  }, { passive: false });

  canvas.addEventListener("pointerdown", e => {
    drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, moved: false };
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener("pointermove", e => {
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) > 4) { drag.moved = true; canvas.classList.add("dragging"); takeCamera(); }
      if (drag.moved) { cam.x = drag.cx - dx / cam.s; cam.y = drag.cy - dy / cam.s; }
      return;
    }
    mouseAt = canvasPoint(e);
    hover(e);
  });

  canvas.addEventListener("pointerleave", () => {
    mouseAt = null;
    state.hover = null;
    showPathCard(null);
  });

  canvas.addEventListener("pointerup", e => {
    canvas.classList.remove("dragging");
    const d = drag;
    drag = null;
    if (!d || d.moved) return;   // that was a drag, not a click
    clickMap(...canvasPoint(e));
  });

  window.addEventListener("resize", () => {
    resize();
    counterKey = "";
    if (!state.free) cam = sceneCam(state.scene, state.t);
  });
}

function clickMap(x, y) {
  // stage 3: pick a path, or open the card of a data centre (its point or its name)
  if (state.scene === 2) {
    const dc = hitDataCentre(x, y), id = dc || hitPath(x, y);
    if (!id) return;
    state.selected = id;
    renderTally(); resetCounters();
    if (dc) { cardFor = null; showDcCard(dc); }
    return;
  }
  // stage 1, close-up: a double click on your square sends the spell on right away
  if (!GRID || state.scene !== 0 || cellPx() <= 40) return;
  const lv = worldToLv95(toWorld(x, y)), ci = cellIndex(lv[0], lv[1]);
  if (ci < 0 || GRID.data[ci] === EMPTY) return;
  const own = cellIndex(model.pl.E, model.pl.N) === ci;
  if (lastClick && performance.now() - lastClick < 320) {   // the second click
    lastClick = 0;
    if (own) sendFromSquare();
    return;
  }
  if (own) lastClick = performance.now();
}

function sendFromSquare() {
  state.free = false; state.playing = true;
  if (state.t < GHOST_START[0]) {
    state.t = GHOST_START[0] + 0.01;
    const i = cues.findIndex(c => c.t >= GHOST_START[0] - 0.001);
    if (i >= 0) { captionNow = cueText(cues[i]); cueIdx = i + 1; }
  }
  readLeft = 0;
  syncUI();
}

// stage 3: a data centre name, or the point at the end of a path within 14 px
function hitDataCentre(x, y) {
  for (const h of dcLabelBoxes) if (x >= h.b.x && x <= h.b.x + h.b.w && y >= h.b.y && y <= h.b.y + h.b.h) return h.id;
  let best = null, bestD = 14;
  for (const sp of screenPaths) {
    const q = sp.pts[sp.pts.length - 1];
    if (!q) continue;
    const d = Math.hypot(x - q[0], y - q[1]);
    if (d < bestD) { bestD = d; best = sp.id; }
  }
  return best;
}

// stage 3: the path within 10 px
function hitPath(x, y) {
  let best = null, bestD = 10;
  for (const sp of screenPaths) for (let i = 1; i < sp.pts.length; i++) {
    const [ax, ay] = sp.pts[i - 1], [bx, by] = sp.pts[i];
    const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1;
    const u = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L));
    const d = Math.hypot(x - (ax + u * dx), y - (ay + u * dy));
    if (d < bestD) { bestD = d; best = sp.id; }
  }
  return best;
}

function hover(e) {
  if (state.scene !== 2) { canvas.style.cursor = ""; showPathCard(null); return; }
  const [x, y] = canvasPoint(e), dc = hitDataCentre(x, y), id = dc || hitPath(x, y);
  state.hover = id;
  canvas.style.cursor = id ? "pointer" : "";
  if (dc && pinnedDc === dc) { showPathCard(null); return; }
  showPathCard(id);
}
