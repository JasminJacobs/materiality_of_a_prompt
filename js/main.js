"use strict";
// =============================================================================
// Stage control, the frame loop, start-up
//
// The story runs on its own: intro → stage 1 → 2 → 3, and stops at the end of stage 3.
// Each frame: advance time (unless a caption is being read), move the camera, draw, update the HTML.
// =============================================================================

// ---- stage control ----

// rebuild everything after a choice; restartAt = stage to restart from (undefined = stay)
function update(restartAt) {
  model = buildModel();
  renderTally();
  resetCounters();
  document.getElementById("dccard").hidden = true;   // a card from another service would be stale
  pinnedDc = null; cardFor = null;
  const keep = introOn ? (cues[cueIdx - 1] || {}).id : null;   // a choice made during the intro keeps its text
  if (restartAt !== undefined) goScene(restartAt, !reduceMotion);
  if (keep) {
    const i = cues.findIndex(c => c.id === keep);
    if (i >= 0) { cueIdx = i; readLeft = 0; }
  }
}

// go to stage k: play it from the start, or show it finished
function goScene(k, play) {
  state.scene = k; state.free = false; rejoin = null;
  sceneStart = { ...cam };
  if (reduceMotion || !play) { state.t = sceneDur[k]; state.playing = false; }
  else { state.t = 0; state.playing = true; }
  if (k !== 0 || !play) skipIntro();
  buildCues();
  if (!state.playing) settleCues();
  cam = sceneCam(k, state.t);
  resetCounters();
  syncUI();
}

// a tab or prev / next: jump there, and the map starts moving at once
function jumpToStage(k) {
  state.jump = true;
  goScene(k, true);
  syncUI();
}

// back to the very beginning, with the intro
function restartIntro() {
  state.jump = false;
  goScene(0, !reduceMotion);
  introOn = !reduceMotion;
  state.t = 0;
  buildCues();
  cueIdx = 0; readLeft = 0; captionNow = ""; rejoin = null;
  cam = switzerlandCam();
  syncUI();
}

const isEnded = () => !state.playing && state.scene === 2 && state.t >= sceneDur[2] - 0.01 && cueIdx >= cues.length;

function syncUI() {
  document.querySelectorAll(".scene").forEach(b => b.setAttribute("aria-current", +b.dataset.scene === state.scene));
  const button = document.getElementById("play"), mode = state.playing ? "Pause" : isEnded() ? "Restart" : "Play";
  if (button.dataset.mode !== mode) {
    button.dataset.mode = mode;
    button.textContent = mode;
    button.setAttribute("aria-label", mode);
  }
}


// ---- the frame loop ----
let lastNow = performance.now();

function frame(now) {
  const dt = Math.min(0.1, (now - lastNow) / 1000);
  lastNow = now;
  if (model && ctx) {
    sceneDur[2] = GHOST_START[2] + selectedPath().sched.total + 0.4;   // depends on the selected data centre
    if (state.playing) advance(dt);
    followStage(now);
    draw();
    updateSceneTabs();
    updateCaption();
    updateSquareLegend();
    if (state.scene !== 2) document.getElementById("dccard").hidden = true;
    // stage 3, zoomed out to the world: show "Reveal traces of uncertainty"
    const world = state.scene === 2 && cam.s < switzerlandScale() * 0.45;
    if (document.body.classList.contains("st3") !== world) document.body.classList.toggle("st3", world);
    updateCounts();
  }
  requestAnimationFrame(frame);
}

function advance(dt) {
  if (!stepCues(dt)) state.t += dt;
  const stillReading = cueIdx < cues.length || readLeft > 0;
  if (stillReading) return;
  if (state.t < sceneDur[state.scene] + (state.scene < 2 ? HOLD : 0)) return;

  // the stage is done: on to the next, or stop at the end of stage 3 (the bulb back in Europe)
  sceneStart = { ...cam };
  resetCounters();
  if (state.scene < 2) { state.scene++; state.t = 0; buildCues(); }
  else { state.t = sceneDur[2]; state.playing = false; }
  syncUI();
}

// the camera follows the stage unless the visitor moved it; after a move it glides back
function followStage(now) {
  if (state.free) return;
  const target = sceneCam(state.scene, state.t);
  if (rejoin) {
    const u = clamp01((now - rejoin.start) / (rejoin.dur || 500));
    cam = lerpCam(rejoin.from, target, easeInOutCubic(u));
    if (u >= 1) rejoin = null;
  } else {
    cam = target;
  }
}

// the white fill of each stage tab
function updateSceneTabs() {
  document.querySelectorAll(".scene .prog").forEach((el, k) => {
    const f = k < state.scene ? 1 : k > state.scene ? 0 : clamp01(state.t / (sceneDur[k] + (k < 2 ? HOLD : 0)));
    el.style.clipPath = "inset(0 " + (100 - 100 * f).toFixed(2) + "% 0 0)";
  });
}


// ---- start ----
(async function main() {
  // the intro re-measures itself whenever the layout may have changed
  addEventListener("resize", relayoutIntro);
  if (document.fonts) document.fonts.ready.then(relayoutIntro);
  setTimeout(relayoutIntro, 300);
  setTimeout(relayoutIntro, 1400);
  document.getElementById("caption").addEventListener("transitionend", relayoutIntro);

  try { await document.fonts.load("500 14px MonkeyMono"); } catch (e) {}
  FONT = getComputedStyle(document.body).fontFamily;   // the display font: MonkeyMono, else DM Mono
  initControls();
  initMap();
  resize();
  update();
  try {
    [GRID, LAND] = await Promise.all([loadGrid(), loadLand()]);
    renderGridImage();
  } catch (err) {
    document.getElementById("caption").textContent = "Could not load the map data: " + err.message;
  }
  introOn = !reduceMotion;
  document.getElementById("introNext").addEventListener("click", () => navCaption(1));
  document.getElementById("introPrev").addEventListener("click", () => navCaption(-1));
  update(0);
  requestAnimationFrame(frame);
})();
