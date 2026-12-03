"use strict";
// =============================================================================
// Story: when each caption appears, the pause while it is read, the intro, prev / next
//
// Each stage has a list of cues { t, id, intro }: at stage time t the caption `id` (captions.js)
// appears and the animation stops until it has been read. A cue without id is an empty slide:
// no new text, only a stop that prev / next can jump to. Intro cues show the intro layout.
// =============================================================================

let cues = [];          // cues of the current stage, in time order
let cueIdx = 0;         // the next cue to show
let readLeft = 0;       // seconds the animation still waits for the current caption
let readLater = 0;      // reading time held back for the next cue (see stepCues)
let captionNow = "";    // text of the current caption
let introOn = false;    // the intro texts are still to come / on screen

function buildCues() {
  readLater = 0;
  const m = model, k = state.scene, list = [];
  const cue = (t, id, intro) => list.push({ t, id, intro });

  if (k === 0) {
    const start = GHOST_START[0], end = start + m.s1.total;
    if (introOn) { cue(0, "i1", 1); cue(0, "i2", 1); }
    if (!state.jump) cue(0, "i3");
    cue(0.01, "s11");
    cue(5.2, "s12");
    cue(start, state.conn === "mobile" ? "s13m" : "s13");
    cue(end, "s14");
    cue(end + 0.01, "s15");

  } else if (k === 1) {
    const end = GHOST_START[1] + m.swiss.sched.total;
    cue(0, "s21");
    cue(GHOST_START[1], m.observed ? "s22" : m.P.trace === "partial" ? "s22p" : "s22e");
    cue(end, "s23");
    cue(end + 0.01, "s24");
    cue(end + 0.02, "s25");

  } else {
    const start = GHOST_START[2], p = selectedPath(), out = outboundLegs(p.sched), lastOut = out[out.length - 1];
    const arrived = start + lastOut.t0 + lastOut.d;
    cue(0, "s31");
    if (p.via.length && p.via[0].startsWith("Cable landing")) cue(start + out[0].t0 + out[0].d, "s32");
    // empty slides: each further hop (the sea crossing, the way to the data centre) and the way back can be jumped to
    out.slice(1).forEach(l => cue(start + l.t0, null));
    const firstBack = p.sched.legs.find(l => l.back);
    if (firstBack) cue(start + firstBack.t0, null);
    cue(arrived, "s33");
    if (m.paths.length > 1) cue(arrived + 0.01, "s34");
    cue(arrived + 0.02, "s35");
    cue(start + p.sched.total + 0.1, "s36");
    cue(start + p.sched.total + 0.11, "s37");
  }
  list.sort((a, b) => a.t - b.t);
  cues = list; cueIdx = 0; readLeft = 0;
}

const cueText = c => c.id ? CAPTIONS[c.id](model, selectedPath()) : captionNow;

// a stage shown without playing gets its last caption
function settleCues() {
  cueIdx = cues.length; readLeft = 0;
  const last = cues.filter(c => !c.intro).pop();
  if (last) captionNow = cueText(last);
}

// Called every frame while playing; returns true while the animation must wait.
function stepCues(dt) {
  if (readLeft > 0) {
    readLeft -= dt;
    if (readLeft <= 0) maybeEndIntro();
    return true;
  }
  const c = cues[cueIdx];
  if (!c || state.t < c.t) return false;

  // the next cue is due, but the previous caption still has reading time held back: wait for that first
  if (readLater > 0) { readLeft = readLater; readLater = 0; return true; }

  cueIdx++;
  if (!c.id) return false;   // an empty slide

  captionNow = cueText(c);
  readLeft = c.intro ? introReadTime(captionNow) : readTime(captionNow);
  readLater = 0;
  // A stage's first caption is read while the map already moves:
  // the animation waits only for the reading time that is left when the next cue is due.
  const next = cues[cueIdx];
  if (!c.intro && c.t < 0.05 && (!next || next.t > c.t + 0.5)) {
    readLater = next ? Math.max(0, readLeft - (next.t - c.t)) : 0;
    readLeft = 0;
  }
  setIntro(!!c.intro);
  syncIntroNav();
  placeChoices(c.id === "i2");
  return true;
}


// ---- prev / next ----

// through the intro texts: forward ends the reading pause, back replays the previous text from its moment
function navCaption(dir) {
  if (dir > 0) {
    if (readLeft > 0) readLeft = 0.001;
    else { const c = cues[cueIdx]; if (c) state.t = Math.max(state.t, c.t); }
  } else {
    const target = cueIdx - 2;
    if (target >= 0) {
      cueIdx = target; readLeft = 0;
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

// the buttons over the map: to the next / previous slide, past the last one to the next / previous stage
function stageStep(dir) {
  if (introOn) { navCaption(dir); return; }
  const k = state.scene;
  if (dir > 0) {
    readLeft = 0; readLater = 0;
    const next = cues.slice(cueIdx).find(c => c.t > state.t + 0.02);
    if (next) { state.t = next.t; state.playing = true; state.free = false; syncUI(); return; }
    if (state.t < sceneDur[k] - 0.05) { state.t = sceneDur[k]; state.playing = true; syncUI(); return; }
    jumpToStage(k < 2 ? k + 1 : 0);
  } else {
    const cur = cueIdx - 1, curT = (cues[cur] || { t: state.t }).t;
    const prev = cues.slice(0, Math.max(0, cur)).reverse().find(c => c.t < curT - 0.02);
    if (prev) {
      cueIdx = cues.indexOf(prev); readLeft = 0; readLater = 0;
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
  cueIdx = cues.findIndex(c => c.id === "i2"); readLeft = 0; rejoin = null;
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
  cues = cues.filter(c => !c.intro); cueIdx = 0; readLeft = 0;
  setIntro(false);
  introOn = false;
}

function syncIntroNav() {
  const prev = cues[cueIdx - 2];
  document.getElementById("introPrev").disabled = !(cueIdx >= 2 && prev && prev.intro);
}

// Desktop: on the slide "i2" the choices move under the text; the ◀ ▶ always sit under everything.
// Mobile: the arrows sit in the button row under the text (CSS), nothing to measure.
function placeChoices(under) {
  if (MOBILE.matches) { document.body.classList.remove("choose"); return; }
  const choices = document.querySelector(".choices"), cap = document.getElementById("caption");
  document.body.classList.toggle("choose", under);
  if (!under) choices.style.top = "";
  requestAnimationFrame(() => {
    // measure only once the text is really set: not mid-swap, not while it still grows to the intro size
    if (!cap.textContent || cap.classList.contains("cap-out")) return;
    const app = document.querySelector(".app").getBoundingClientRect();
    // bottom of the text itself (the caption box can be taller while it animates)
    const range = document.createRange(); range.selectNodeContents(cap);
    const textBox = range.getBoundingClientRect();
    const bottom = (textBox.height ? textBox.bottom : cap.getBoundingClientRect().bottom) - app.top;
    const gap = 28 * figmaPx();
    if (under) choices.style.top = (bottom + gap) + "px";
    const below = under ? bottom + gap + choices.getBoundingClientRect().height : bottom;
    document.querySelectorAll(".intro-nav button").forEach(btn => {
      const first = !btn.classList.contains("placed");   // the first time: jump there, don't slide
      if (first) btn.style.transition = "none";
      btn.style.top = (below + 15 * figmaPx()) + "px";
      if (first) { void btn.offsetWidth; btn.style.transition = ""; }
      btn.classList.add("placed");
    });
  });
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
