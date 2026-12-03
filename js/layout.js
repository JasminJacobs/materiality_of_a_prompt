"use strict";
// =============================================================================
// Layout that CSS can't do alone
//
// Desktop is the Figma frame 1512 × 982 scaled to the window; mobile (≤ 700 px) is the frame "Mobile", 402 wide.
// =============================================================================

const MOBILE = matchMedia("(max-width: 700px)");

// 1 Figma px in screen px
const figmaPx = () => MOBILE.matches ? innerWidth / 402 : Math.min(innerWidth / 1512, innerHeight / 982);

// Mobile: the buttons, tabs, map and numbers sit under the caption and move with it as it grows
// (4 to 10 lines). CSS reads two variables:
//   --dy  how much taller than 4 lines the caption is
//   --fy  where "Reading the data" starts, just under the numbers (measured once they have moved)
function setMobileOffsets() {
  const cap = document.getElementById("caption");
  const dy = MOBILE.matches ? cap.offsetHeight - 68 * figmaPx() : 0;
  document.documentElement.style.setProperty("--dy", Math.max(0, dy).toFixed(1) + "px");
  if (MOBILE.matches) setTimeout(setFooterTop, 720);   // after the .7 s move
}

function setFooterTop() {
  const tally = document.getElementById("tally");
  document.documentElement.style.setProperty("--fy", (tally.offsetTop + tally.offsetHeight + 26 * figmaPx()).toFixed(1) + "px");
}

new ResizeObserver(setMobileOffsets).observe(document.getElementById("caption"));
MOBILE.addEventListener("change", setMobileOffsets);
