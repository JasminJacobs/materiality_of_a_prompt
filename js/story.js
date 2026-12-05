"use strict";
// =============================================================================
// Story: when each caption appears, how long the animation waits for it, the intro, prev / next
//
// Each stage has a list of cues { t, id, intro, flow, wait }: at stage time t the caption `id` (captions.js)
// is due. A caption is shown once the one before it has been read (readTime).
//   flow   the caption is read while the map moves on (the dive, the line, a flight)
//   else   the animation stops until the caption has been read (something was reached)
//   wait   a flow caption that still stops the map until the caption before it has been read,
//          so it appears where it belongs (the landing in Bilbao)
// A cue without id is an empty slide: no new text, only a stop for prev / next.
// Intro cues show the intro layout.
// =============================================================================

let cues = [];          // cues of the current stage, in time order
let cueIdx = 0;         // the next cue to show
let captionNow = "";    // text of the current caption
let shownFor = 0;       // seconds the current caption has been on screen
let readNeed = 0;       // seconds it takes to read it
let holds = false;      // the current caption stops the animation until it is read
let introOn = false;    // the intro texts are still to come / on screen

const isRead = () => shownFor >= readNeed;
const markRead = () => { shownFor = readNeed; };

function buildCues() {
  const m = model, k = state.scene, list = [];
  const cue = (t, id, opts = {}) => list.push({ t, id, intro: !!opts.intro, flow: !!opts.flow, wait: !!opts.wait });
  const flow = { flow: true };

  if (k === 0) {
    const start = GHOST_START[0], end = start + m.s1.total;
    if (introOn) { cue(0, "i1", { intro: true }); cue(0, "i2", { intro: true }); }
    if (!state.jump) cue(0, "i3");
    cue(0.01, "s11", flow);                                         // the dive
    cue(5.2, "s12");                                                // your square
    cue(start, state.conn === "mobile" ? "s13m" : "s13", flow);     // device → exchange
    cue(end, "s14");
    cue(end + 0.01, "s15");

  } else if (k === 1) {
    const end = GHOST_START[1] + m.swiss.sched.total;
    cue(0, "s21", flow);
    cue(GHOST_START[1], m.observed ? "s22" : m.P.trace === "partial" ? "s22p" : "s22e", flow);   // the line
    cue(end, "s23");                                                // the hub
    cue(end + 0.01, "s24");
    cue(end + 0.02, "s25");

  } else {
    const start = GHOST_START[2], p = selectedPath(), out = outboundLegs(p.sched), lastOut = out[out.length - 1];
    const arrived = start + lastOut.t0 + lastOut.d;
    cue(0, "s31", flow);                                            // the flight to the first landing
    if (p.via.length && p.via[0].startsWith("Cable landing")) cue(start + out[0].t0 + out[0].d, "s32", { flow: true, wait: true });   // landing: wait for the text before, then across the sea
    // empty slides: each further hop (the sea crossing, the way to the data centre) and the way back can be jumped to
    out.slice(1).forEach(l => cue(start + l.t0, null));
    const firstBack = p.sched.legs.find(l => l.back);
    if (firstBack) cue(start + firstBack.t0, null);
    cue(arrived, "s33");                                            // the data centre
    if (m.paths.length > 1) cue(arrived + 0.01, "s34");
    cue(arrived + 0.02, "s35");
    cue(start + p.sched.total + 0.1, "s36");
    cue(start + p.sched.total + 0.11, "s37");
  }
  list.sort((a, b) => a.t - b.t);
  cues = list; cueIdx = 0; holds = false;
  markRead();
}

const cueText = c => c.id ? CAPTIONS[c.id](model, selectedPath()) : captionNow;

// a stage shown without playing gets its last caption
function settleCues() {
  cueIdx = cues.length;
  const last = cues.filter(c => !c.intro).pop();
  if (last) captionNow = cueText(last);
  markRead();
}

function showCue(c) {
  cueIdx++;
  captionNow = cueText(c);
  shownFor = 0;
  readNeed = readTime(captionNow);
  holds = !c.flow;
  setIntro(c.intro);
  syncIntroNav();
  placeChoices(c.id === "i2");
}

// Called every frame while playing; returns true while the animation must wait.
function stepCues(dt) {
  const wasRead = isRead();
  shownFor += dt;
  if (!wasRead && isRead()) maybeEndIntro();

  const c = cues[cueIdx];
  if (c && state.t >= c.t) {
    if (!c.id) { cueIdx++; return false; }   // an empty slide
    if (isRead()) { showCue(c); return !c.flow; }
    if (!c.flow || c.wait) return true;      // something was reached: wait until the current caption is read
  }
  return holds && !isRead();
}


// ---- prev / next ----

// through the intro texts: forward ends the reading pause, back replays the previous text from its moment
function navCaption(dir) {
  if (dir > 0) {
    if (!isRead()) markRead();
    else { const c = cues[cueIdx]; if (c) state.t = Math.max(state.t, c.t); }
  } else {
    const target = cueIdx - 2;
    if (target >= 0) {
      cueIdx = target; markRead();
      state.t = Math.min(state.t, cues[target].t);
      if (cues[target].intro && !introOn) introOn = true;
    } else if (state.scene === 0) {
      backToIntro();
    } else {
      goScene(state.scene - 1, true);
    }
  }
  state.playing = true;
  syncUI();
}

// is the prompt travelling in stage k right now?
const ghostMoving = k => { const g = ghostFor(k); return !!(g && ghostState(g.sc, g.tau).leg); };

// stage time when the next jump of the ghost starts, after now
function nextJumpStart(k) {
  const g = ghostFor(k);
  const leg = g && g.sc.legs.find(l => GHOST_START[k] + l.t0 > state.t + 0.02);
  return leg ? GHOST_START[k] + leg.t0 : Infinity;
}

// The buttons over the map. Forward skips the waiting, never a journey: while the prompt travels it only
// stops the reading pause; otherwise it jumps to the next slide or the next departure, whichever comes first.
// Past the last slide it goes to the next stage. Back goes to the previous slide, before the first to the previous stage.
function stageStep(dir) {
  if (introOn) { navCaption(dir); return; }
  const k = state.scene;
  if (dir > 0) {
    markRead();
    state.playing = true; state.free = false;
    if (ghostMoving(k)) { syncUI(); return; }
    const next = cues.slice(cueIdx).find(c => c.t > state.t + 0.02);
    const target = Math.min(next ? next.t : Infinity, nextJumpStart(k));
    if (target < Infinity) { state.t = target; syncUI(); return; }
    if (state.t < sceneDur[k] - 0.05) { state.t = sceneDur[k]; syncUI(); return; }
    jumpToStage(k < 2 ? k + 1 : 0);
  } else {
    const cur = cueIdx - 1, curT = (cues[cur] || { t: state.t }).t;
    const prev = cues.slice(0, Math.max(0, cur)).reverse().find(c => c.t < curT - 0.02);
    if (prev) {
      cueIdx = cues.indexOf(prev); markRead();
      state.t = prev.t; state.playing = true; state.free = false;
      syncUI();
      return;
    }
    if (k > 0) jumpToStage(k - 1);
    else { backToIntro(); state.playing = true; syncUI(); }
  }
}

// before the first caption of stage 1 comes the intro: back to its second text
function backToIntro() {
  introOn = true; state.t = 0;
  buildCues();
  cueIdx = cues.findIndex(c => c.id === "i2"); rejoin = null;
}


// ---- intro mode: the intro text, the map slides to the right ----

function setIntro(on) {
  const was = document.body.classList.contains("intro");
  document.body.classList.toggle("intro", on);
  if (!on) document.querySelectorAll(".intro-nav button").forEach(b => b.classList.remove("placed"));
  if (was && !on) {
    placeChoices(false);
    introOn = false;
    rejoin = { from: { ...cam }, start: performance.now(), dur: 1400 };
  }
}

function maybeEndIntro() {
  const next = cues[cueIdx];
  if (introOn && !(next && next.intro)) setIntro(false);
}

function skipIntro() {
  if (!introOn) return;
  cues = cues.filter(c => !c.intro); cueIdx = 0; markRead();
  setIntro(false);
  introOn = false;
}

function syncIntroNav() {
  const prev = cues[cueIdx - 2];
  document.getElementById("introPrev").disabled = !(cueIdx >= 2 && prev && prev.intro);
}

// Desktop: on the slide "i2" the choices move under the text; the ◀ ▶ always sit under everything.
// They are measured against the text at its final size (not mid-transition), so they appear once, in place.
// Mobile: the arrows sit in the button row under the text (CSS), nothing to measure.
function placeChoices(under) {
  if (MOBILE.matches) { document.body.classList.remove("choose"); return; }
  const choices = document.querySelector(".choices"), cap = document.getElementById("caption");
  document.body.classList.toggle("choose", under);
  if (!under) choices.style.top = "";
  requestAnimationFrame(() => {
    // measure only once the text is really set, not mid-swap
    if (!cap.textContent || cap.classList.contains("cap-out")) return;
    const app = document.querySelector(".app").getBoundingClientRect();
    const bottom = finalTextBottom(cap) - app.top;
    const gap = 28 * figmaPx();
    if (under) choices.style.top = (bottom + gap) + "px";
    const below = under ? bottom + gap + choices.getBoundingClientRect().height : bottom;
    document.querySelectorAll(".intro-nav button").forEach(btn => {
      const first = !btn.classList.contains("placed");   // the first time: no slide, only the fade-in
      if (first) btn.style.transition = "opacity .5s";
      btn.style.top = (below + 15 * figmaPx()) + "px";
      if (first) { void btn.offsetWidth; btn.style.transition = ""; }
      btn.classList.add("placed");
    });
  });
}

// Bottom of the caption text as it will be once its size transition has finished:
// a hidden copy without transitions is measured, then removed.
function finalTextBottom(cap) {
  const copy = cap.cloneNode(true);
  copy.removeAttribute("aria-live");
  copy.classList.remove("cap-out");
  copy.style.transition = "none";
  copy.style.visibility = "hidden";
  cap.after(copy);
  const range = document.createRange(); range.selectNodeContents(copy);
  const textBox = range.getBoundingClientRect();
  const bottom = textBox.height ? textBox.bottom : copy.getBoundingClientRect().bottom;
  copy.remove();
  return bottom;
}

function relayoutIntro() {
  if (document.body.classList.contains("intro")) placeChoices(document.body.classList.contains("choose"));
}


// ---- the caption element ----

let shownCaption = "";
let swapTimer = null;

// renders ⟦u:…⟧ / ⟦n:…⟧ in colour and [[…]] outlined
function setCaption(text) {
  const el = document.getElementById("caption");
  el.textContent = "";
  for (const part of text.split(/(\[\[[^\]]+\]\]|⟦[un]:[^⟧]+⟧)/)) {
    if (part.startsWith("[[")) el.appendChild(span("cap-chip", part.slice(2, -2)));
    else if (part.startsWith("⟦")) el.appendChild(span("cap-" + part[1], part.slice(3, -1)));
    else if (part) el.appendChild(document.createTextNode(part));
  }
}

function span(className, text) {
  const s = document.createElement("span");
  s.className = className; s.textContent = text;
  return s;
}

// called every frame: a new caption leaves the old one in a glow (CSS .cap-out), then appears
function updateCaption() {
  const text = captionNow || fallbackCaption();
  if (text === shownCaption) return;
  shownCaption = text;
  const el = document.getElementById("caption");
  if (reduceMotion || !el.textContent) { setCaption(text); return; }
  clearTimeout(swapTimer);
  el.classList.add("cap-out");
  swapTimer = setTimeout(() => {
    setCaption(shownCaption);
    void el.offsetWidth;   // restart the transition
    el.classList.remove("cap-out");
    if (introOn) relayoutIntro();
  }, 560);
}
