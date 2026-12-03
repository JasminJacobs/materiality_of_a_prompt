"use strict";
// =============================================================================
// HTML around the map: the numbers (tally), the squares counter, "Details and sources",
// the legend next to your square, and the card for a data centre or a path
// =============================================================================

// ---- formatting ----
// 1.5 · 12 · 1'234 (Swiss thousands separator)
const fmtNum = k => k < 10 ? (Math.round(k * 10) / 10).toString() : Math.round(k).toLocaleString("en-GB").replace(/,/g, "'");
const fmtKg = kg => kg >= 1000 ? fmtNum(kg / 1000) + " t" : Math.round(kg) + " kg";
const esc = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
// [text](url) → a link
const linkify = text => text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');

// a [value, code] pair: coloured by certainty, followed by its source code
function sourced([value, code]) {
  const cls = code === "?" ? "nod" : code === "SR" ? "cert" : "unc";
  const codeCls = code === "?" ? "n" : code === "SR" ? "c" : "";
  return `<span class="${cls}">${value} <span class="code ${codeCls}">${code}</span></span>`;
}
const row = (name, value) => `<div class="row"><span>${name}</span><span class="v">${value}</span></div>`;
const note = text => `<div class="note">${text}</div>`;
const est = text => `<span class="unc">${text} <span class="code">EST</span></span>`;
const NO_DATA_HTML = `<span class="nod">No data provided <span class="code n">?</span></span>`;


// ---- cable symbols from the Figma file (Copper / Fibre / Coaxial Cable); sea and radio drawn in the same style ----
const SYMBOL_CAP = "M5.38379 0.0507812C3.73767 0.441036 0.5392 3.11534 0.539062 8.0752C0.539062 13.5311 3.73758 15.7869 5.38379 16.1084V16.1514H0V0H5.38379V0.0507812Z";
const dots = (points, r) => points.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="white"/>`).join("");
const SYMBOL = {
  copper: '<circle cx="10.2293" cy="8.07547" r="8.07547" fill="white"/>',
  fibre: dots([[4.67739, 8.07546], [7.70523, 2.52358], [14.2667, 2.52358], [10.7335, 8.07546], [7.70523, 13.6273], [14.2667, 13.6273], [17.2951, 8.07546]], 2.52358),
  coax: '<circle cx="10.2288" cy="8.07558" r="3.35818" fill="white"/><circle cx="10.2288" cy="8.07547" r="7.61837" stroke="white" stroke-width="0.914204"/>',
  sea: '<g transform="translate(0 0.4)">'
    + dots([[6.9282, 7.62816], [8.10106, 5.4763], [10.644, 5.4763], [9.27488, 7.62816], [8.10106, 9.77977], [10.644, 9.77977], [11.8179, 7.62816], [7.77098, 13.0674], [10.8638, 13.0674], [13.394, 11.6618], [15.0815, 9.13133], [15.0815, 6.31956], [13.9575, 4.07078], [11.9888, 2.38353], [9.45848, 1.82152], [6.9282, 2.38353], [4.6782, 4.07078], [3.55516, 6.6013], [3.83543, 9.41234], [5.23973, 11.6618]], 0.978)
    + '<circle cx="9.35146" cy="7.62831" r="4.14139" stroke="white" stroke-width="0.506"/><path d="M9.46484 0.25293C13.5938 0.25293 16.9344 3.54231 16.9346 7.59082C16.9346 11.6395 13.5939 14.9297 9.46484 14.9297C5.3359 14.9295 1.99609 11.6394 1.99609 7.59082C1.99627 3.54242 5.33601 0.25311 9.46484 0.25293Z" stroke="white" stroke-width="0.506"/></g>',
  radio: '<circle cx="8.6" cy="8.08" r="2.6" fill="white"/><path d="M12.2 4.2a5.6 5.6 0 0 1 0 7.76M14.9 1.6a9.4 9.4 0 0 1 0 12.96" stroke="white" stroke-width="1.2" stroke-linecap="round"/>'
};

// the symbol alone, or (capColor) with the coloured end cap that closes a row of squares
function symbolSvg(type, capColor) {
  if (!capColor) return `<svg width="26" height="26" viewBox="2 -0.5 18 17" fill="none" aria-hidden="true">${SYMBOL[type]}</svg>`;
  const w = type === "fibre" ? 20 : 19;
  return `<svg width="${w}" height="17" viewBox="0 0 ${w} 17" fill="none" aria-hidden="true"><path d="${SYMBOL_CAP}" fill="${capColor}"/>${SYMBOL[type]}</svg>`;
}


// ---- tally (right column), the legend next to your square, the details panel ----
let detailsOpen = false;

function renderTally() {
  const m = model, P = m.P, c = m.cell;
  document.getElementById("tally").innerHTML = `<h2>Your prompt<br> to ${P.label} (${P.company})</h2>
    <div class="row"><span>One way, so far</span><span class="v unc">~ <span id="c-one">0</span> km</span></div>
    <div class="row unc" id="c-backrow"><span>And back to your device</span><span class="v">× 2</span></div>
    <div class="row gap"><span>Total distance</span><span class="v big unc" id="c-tot">~ 0 km</span></div>
    <div class="row"><span>Cable passed</span><span class="v big unc" id="c-kg">~ 0 kg</span></div>
    <div class="row unc" id="c-sea" style="display:none"><span>plus sea cable</span><span class="v" id="c-seakg"></span></div>
    <button class="more" id="more" aria-expanded="${detailsOpen}" aria-controls="details">Details and sources</button>`;
  document.getElementById("more").addEventListener("click", toggleDetails);

  document.getElementById("sqlegend").innerHTML = c
    ? [["fibre", "Glass\nfibre"], ["coax", "Coaxial\ncable"], ["copper", "Copper\nwire"]]
        .map(([t, name]) => `${symbolSvg(t)}<span class="nm">${name}</span><span class="vl">${CLASS_LABEL[c[t]]}</span>`).join("")
    : "";

  document.getElementById("details").innerHTML = detailsHtml();
}

function toggleDetails() {
  detailsOpen = !detailsOpen;
  document.getElementById("details").classList.toggle("open", detailsOpen);
  document.getElementById("more").setAttribute("aria-expanded", detailsOpen);
}

function detailsHtml() {
  return `<section>${note(`Counts the infrastructure your prompt passes through, not what one prompt uses up. Codes: <span class="code c">SR</span> self-reported by the company · <span class="code">EXT</span> external estimate · <span class="code">EST</span> our estimate · <span class="code n">?</span> no data provided.`)}</section>`
    + detailsStage1() + detailsStage2() + detailsStage3() + detailsSources();
}

function detailsStage1() {
  const m = model, c = m.cell, lm = m.lastMile;
  let html = `<section data-s="0"><h2>1 · Public, Enter: your square (single line)</h2>`;
  if (c) {
    for (const [name, k] of [["Glass fibre", c.fibre], ["Coaxial cable", c.coax], ["Copper wire", c.copper]]) {
      html += `<div class="row"><span>${name}</span><span class="v cert">${CLASS_LABEL[k]}</span></div>`
        + `<div class="meter"><i style="left:${CLASS_METER.left[k]}%;width:${CLASS_METER.width[k]}%"></i></div>`;
    }
    html += note("Share of buildings in the square per connection type. BAKOM, observed.");
  } else {
    html += note("No buildings recorded in this square.");
  }
  const cableName = { fibre: "Fibre in HDPE duct, 485 kg/km", copper: "Copper cable, 2 pairs, ~40 kg/km", coax: "Coaxial cable" }[lm.type];
  html += row("Last mile to the exchange", `<span class="unc">~${LOCAL_KM} km <span class="code">EST</span></span>`)
    + row(cableName, lm.kg ? est(fmtKg(lm.kg * LOCAL_KM)) : NO_DATA_HTML);
  if (lm.type === "copper") {
    html += row("Copper per pair, 0.5 mm average", est("3.5 kg/km"))
      + note("Swisscom's wires are 0.4–1.0 mm (2.3–14.1 kg copper per pair-km); the share of each in Switzerland is not published. Swisscom has already replaced copper up to the distribution points, so copper is only on the last stretch to the building.");
  }
  if (state.conn === "mobile") {
    html += `<h2 class="sub">Your antenna site</h2>` + MOBILE_SITE.map(([n, v, code]) => row(n, sourced([v, code]))).join("")
      + note("A Swisscom site points 3 directions × 2–3 bands = 6–9 antennas; your prompt uses one direction. Aluminium reflector, fibreglass radome, tin-plated zinc or PCB radiators, brass and copper connectors. The return comes through the same antenna: distance × 2, antenna counted once. From the site, fibre in the ground (485 kg/km) to the exchange.");
    html += note("In cities the antennas are the same size, just closer together, plus small cells in manholes, on façades and lamps. How many in Lausanne: no data.");
  }
  return html + `</section>`;
}

function detailsStage2() {
  const m = model, km = m.swiss.km;
  const sure = m.observed ? "cert" : "unc", code = m.observed ? `<span class="code c">hops observed</span>` : `<span class="code ">EST</span>`;
  return `<section data-s="1"><h2>2 · Shared, Exchange: through Switzerland (line with the shared icon)</h2>`
    + row("To the hub, along fibre squares", `<span class="${sure}">${fmtNum(km)} km ${code}</span>`)
    + row("Fibre in duct, 485 kg/km", est(fmtKg(km * DUCT.kg)))
    + `<div class="split">${DUCT.split.map(([n, kg]) => `<span>${n}</span><span>${fmtKg(kg * km)}</span>`).join("")}</div>`
    + note("A 144-fibre cable is shared: your connection uses one fibre pair, ~0.05 kg of glass per km. Here we count the whole cable (decision open). Of ~485 kg per km, the glass that carries the light is ~4 kg, under 1%. About 85–90% is polyethylene. Weights from datasheets; split derived from cable geometry. Ducts per trench: no data.")
    + `</section>`;
}

function detailsStage3() {
  const P = model.P, p = selectedPath(), dc = DC_FACTS[p.id], col = COLOR[p.st];
  const thirdParty = v => v ? `<div class="row"><span class="note">third-party estimate</span><span class="v">${sourced(v)}</span></div>` : "";
  let html = `<section data-s="2"><h2>3 · Private, Enclosure: out of Switzerland (line with the lock)</h2>`
    + row("On land, one way", est(fmtNum(p.land) + " km"))
    + row("Fibre in duct", est(fmtKg(p.land * DUCT.kg)));
  if (p.sea) {
    html += row("Under the sea", est(fmtNum(p.sea) + " km"))
      + row("Submarine cable, 650–1'700 kg/km", est(fmtKg(p.sea * SEA.min) + "–" + fmtKg(p.sea * SEA.max)))
      + note(SEA.mats + ". The mix along a real route is unknown.")
      + row("Repeaters on the sea floor", NO_DATA_HTML);
  }
  html += `<div class="row"><span>Data centre</span><span class="v" style="color:${col}">${p.name}</span></div>`
    + `<div class="row"><span>Does ${P.label} use it?</span><span class="v" style="color:${col}">${CERT_NAME[p.st]}</span></div>`
    + DC_ROWS.filter(([k]) => dc[k]).map(([k, name]) => row(name, sourced(dc[k]))).join("")
    + note(dc.src)
    + row("Energy per prompt", sourced(P.energy)) + thirdParty(P.energyExt)
    + row("Water per prompt", sourced(P.water)) + thirdParty(P.waterExt)
    + row("Materials per prompt", sourced(P.material))
    + (P.extra || []).map(([n, v, code]) => row(n, sourced([v, code]))).join("")
    + row("Training share", `<span class="unc">Decision pending</span>`)
    + note(P.dcNote)
    + `</section>`;
  return html;
}

function detailsSources() {
  return `<section>${note(`Prototype, 19 Nov 2026. In the bar the meter shows the whole BAKOM class (e.g. 10–50%), not one value. Hubs, landings and data centres are placed approximately. Land routes outside Switzerland: straight line × ${LAND_FACTOR}; sea × ${SEA_FACTOR}.`)}
    <details><summary>Sources</summary><ul>
    ${SOURCES.map(s => `<li>${linkify(s)}</li>`).join("\n    ")}
    </ul></details></section>`;
}


// ---- counter: one square per 25 km, grouped by cable type, filling up as the prompt travels ----
const KM_PER_SQUARE = 25;
const SQUARE_SIZES = [20, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4];   // Figma px, largest first
let counterKey = "";   // what the squares show; rebuilt only when it changes
let tallyKey = "";     // same for the numbers

function resetCounters() { counterKey = ""; tallyKey = ""; }

function updateCounts() {
  const m = model, p = selectedPath();
  const f0 = sceneProgress(0), f1 = sceneProgress(1), f2 = sceneProgress(2);

  // the parts in the order the prompt travels: [type, km done, certainty, access]
  const parts = [];
  if (state.conn === "mobile") parts.push(["radio", RADIO_KM * f0, "u", "pub"]);
  parts.push([m.lastMile.type, LOCAL_KM * f0, "u", "pub"]);
  parts.push(["fibre", m.swiss.km * f1, m.observed ? "c" : "u", "sh"]);
  parts.push(["fibre", p.land * f2, p.st, "pr"]);
  if (p.sea) parts.push(["sea", p.sea * f2, p.st, "pr"]);
  renderSquares(parts);

  const km = (state.conn === "mobile" ? RADIO_KM * f0 : 0) + LOCAL_KM * f0 + m.swiss.km * f1 + p.totalKm * f2;
  const kg = (m.lastMile.kg || 0) * LOCAL_KM * f0 + DUCT.kg * m.swiss.km * f1 + DUCT.kg * p.land * f2;
  const key = [Math.round(km * 10), Math.round(kg), Math.round(f2 * 100), state.scene].join();
  if (key === tallyKey) return;
  tallyKey = key;
  const one = document.getElementById("c-one");
  if (!one) return;
  one.textContent = fmtNum(km);
  document.getElementById("c-tot").textContent = "~ " + fmtNum(km * 2) + " km";
  document.getElementById("c-kg").textContent = "~ " + fmtKg(kg);
  const seaRow = document.getElementById("c-sea");
  if (p.sea && f2 > 0) {
    seaRow.style.display = "";
    document.getElementById("c-seakg").textContent = "~ " + fmtKg(p.sea * f2 * SEA.min) + "–" + fmtKg(p.sea * f2 * SEA.max);
  } else {
    seaRow.style.display = "none";
  }
  // sections of stages not reached yet are dimmed
  document.querySelectorAll("#details section[data-s]").forEach(s => s.style.opacity = +s.dataset.s > state.scene ? 0.45 : 1);
}

function renderSquares(parts) {
  // group by cable type, keeping the travel order
  const groups = new Map();
  for (const [type, km, cert, access] of parts) {
    if (km <= 0) continue;
    if (!groups.has(type)) groups.set(type, []);
    groups.get(type).push([km, cert, access]);
  }

  let html = "", key = "";
  for (const [type, ps] of groups) {
    const total = ps.reduce((s, x) => s + x[0], 0), units = total / KM_PER_SQUARE;
    const full = Math.min(900, Math.floor(units + 1e-9)), frac = units - full;
    // the part a given km along this group belongs to
    const partAt = km => { let acc = 0; for (const x of ps) { acc += x[0]; if (km <= acc + 1e-9) return x; } return ps[ps.length - 1]; };
    let squares = "", last = ps[0];
    for (let i = 0; i < full; i++) {
      last = partAt((i + 0.5) * KM_PER_SQUARE);
      squares += `<i class="${last[2]} ${last[1]}"></i>`;
      key += last[2] + last[1];
    }
    if (frac > 0.001) {   // the last square, partly filled
      last = partAt(total);
      const w = Math.max(18, Math.round(frac * 100));
      squares += `<i class="${last[2]} ${last[1]}" style="width:calc(var(--sq, 16px) * ${w / 100})"></i>`;
      key += "p" + last[2] + last[1] + w;
    }
    key += type + ";";
    html += `<div class="cgw"><span class="gl">${GROUP_NAME[type]}</span><div class="cg" title="${TYPE_NAME[type]} · ${fmtNum(total)} km">${squares}${symbolSvg(type, COLOR[last[1]])}</div></div>`;
  }

  // Desktop: the squares fill down to the tally; refit when the tally grows (e.g. the sea cable row appears).
  // Mobile: the column has a fixed height, and "Reading the data" follows the numbers.
  const counter = document.getElementById("counter"), tally = document.getElementById("tally");
  if (MOBILE.matches) setFooterTop();
  const height = MOBILE.matches ? counter.clientHeight : Math.max(40, tally.offsetTop - counter.offsetTop - 14 * figmaPx());
  if (Math.abs(counter.clientHeight - height) > 1) { counter.style.height = height + "px"; counterKey = ""; }

  if (key === counterKey) return;
  counterKey = key;
  counter.innerHTML = html;
  // the largest square size at which everything still fits: try each size and measure
  for (const z of SQUARE_SIZES) {
    counter.style.setProperty("--sq", (z * figmaPx()).toFixed(2) + "px");
    placeGroupNames(counter);
    if (counter.scrollHeight <= counter.clientHeight + 1) break;
  }
}

// a short row of squares shares its line with the group name
function placeGroupNames(counter) {
  for (const group of counter.querySelectorAll(".cgw")) {
    group.classList.remove("inline");
    const row = group.querySelector(".cg"), name = group.querySelector(".gl");
    const rowWidth = [...row.children].reduce((a, c) => a + c.getBoundingClientRect().width, 0) + row.children.length * 1.5 * figmaPx();
    const range = document.createRange(); range.selectNodeContents(name);
    if (rowWidth + range.getBoundingClientRect().width + 12 * figmaPx() < group.clientWidth) group.classList.add("inline");
  }
}


// ---- legend next to your square (close-up of stage 1) ----
function updateSquareLegend() {
  const legend = document.getElementById("sqlegend");
  const show = state.scene === 0 && cellPx() > 220 * figmaPx() && model.cell && squareTopRight && !detailsOpen;
  legend.classList.toggle("hide", !show);
  if (show) {
    const u = figmaPx();
    legend.style.left = Math.min(VW - 120 * u, squareTopRight.x + 18 * u) + "px";
    legend.style.top = Math.max(50 * u, squareTopRight.y - 5 * u) + "px";
  }
}


// ---- card over the map (Design5 "Data Window") ----
let pinnedDc = null;   // the data centre whose card was opened by a click
let cardFor = null;    // the path whose card shows on hover

// rows of [label, value, class of the value]
const cardRows = rows => `<dl>${rows.map(([k, v, cls]) => `<dt>${k}:</dt><dd${cls ? ` class="${cls}"` : ""}>${v}</dd>`).join("")}</dl>`;
const NO_DATA_CARD = '<span class="nod">No data provided</span>';

// the facts of a data centre, opened by clicking it (or its name) on the map
function showDcCard(id) {
  const p = model.paths.find(x => x.id === id), e = EPOCH[id], el = document.getElementById("dccard");
  if (!p) { el.hidden = true; return; }
  const rows = [["Data Center", `<span style="color:${COLOR[p.st]}">${esc(p.name)}</span>`, "tt"]];
  if (e) {
    rows.push(
      ["Owner", esc(e.owner)],
      ["Used by", esc(e.users)],
      ["Address", esc(e.address)],
      ["Size", `${e.buildings} building${e.buildings === 1 ? "" : "s"} in operation`],
      ["Power", `${fmtNum(e.power)} MW for the whole site, ${fmtNum(e.itpower)} MW for the computers`],
      ["Computing capacity", `~${fmtNum(e.h100e)} H100 equivalents`],
      ["Chips", e.chips.map(([t, n]) => `${fmtNum(n)} ${esc(t)}`).join(", ")]
    );
    if (e.water) rows.push(["Water", `~${fmtNum(e.water * 3.785)} million litres a day (${fmtNum(e.water)} MGD)`]);
    rows.push(["Cost", `~$${e.capex.toFixed(1)} bn in total, of which ~$${e.build.toFixed(1)} bn for building it`]);
    if (e.energy) rows.push(["Electricity from", esc(e.energy)]);
    rows.push(["Status " + e.statusDate, esc(e.status.split(/(?<=\.)\s/)[0]), "gry"]);
  } else {
    const facts = DC_FACTS[id] || {};
    if (DC_OWNER[id]) rows.push(["Owner", esc(DC_OWNER[id])]);
    for (const [k, name] of DC_ROWS) if (facts[k]) rows.push([name, esc(facts[k][0])]);
  }
  const src = e ? "Epoch AI, “AI data centers”, Nov 2026 (CC BY 4.0)" : (DC_FACTS[id] && DC_FACTS[id].src) || "Not in the Epoch AI dataset";
  rows.push(["Source", esc(src), "gry"]);
  el.innerHTML = `<button class="x" aria-label="Close">x</button>${cardRows(rows)}`;
  el.querySelector(".x").addEventListener("click", () => { el.hidden = true; pinnedDc = null; });
  el.hidden = false;
  pinnedDc = id;
}

// hover on a line: the same card, same place, with the cable data of that path
function showPathCard(id) {
  const el = document.getElementById("dccard");
  if (!id) {
    if (cardFor) {
      cardFor = null;
      if (pinnedDc) showDcCard(pinnedDc); else el.hidden = true;
    }
    return;
  }
  if (cardFor === id) return;
  cardFor = id;
  const m = model, p = m.paths.find(x => x.id === id), total = m.swiss.km + LOCAL_KM + p.land + p.sea, col = COLOR[p.st];
  const rows = [
    ["Path to", `<span style="color:${col}">${esc(p.name)}</span>`, "tt"],
    ["How sure", `<span style="color:${col}">${esc(CERT_WORD[p.st])}</span>`],
    ["Why", esc(p.why)],
    ["One way", `~ ${fmtNum(total)} km`],
    ["With the return", `~ ${fmtNum(total * 2)} km`],
    ["Land cable", `~ ${fmtKg(p.land * DUCT.kg)} outside Switzerland`]
  ];
  if (p.sea) rows.push(["Under the sea", `~ ${fmtNum(p.sea)} km, ~ ${fmtKg(p.sea * SEA.min)}–${fmtKg(p.sea * SEA.max)}`]);
  rows.push(["More", "Click the data centre point for its details", "gry"]);
  el.innerHTML = cardRows(rows);
  el.hidden = false;
}
