"use strict";
// =============================================================================
// Data
//
// Every fact on the page comes from here. A value with a source code is a pair [value, code]:
//   "SR"   self-reported by the company
//   "EXT"  external estimate
//   "EST"  our own estimate
//   "?"    no data provided
// Only published, verified facts are listed; a fact nobody publishes is left out.
// =============================================================================

// ---- start points (LV95 metres) ----
const PLACES = [
  { id: "ecal",     name: "ÉCAL, Renens",    E: 2534350, N: 1154400 },
  { id: "lausanne", name: "Lausanne centre", E: 2538200, N: 1152500 }
];

// ---- named points on the route: [lon, lat]; ch = inside Switzerland (placed on the LV95 grid) ----
const POINTS = {
  // traceroute hops in the SWITCH network
  yverdonSwitch:  { ll: [6.64, 46.78],   ch: true, name: "SWITCH, Yverdon" },
  lausanneSwitch: { ll: [6.566, 46.519], ch: true, name: "SWITCH, Lausanne" },
  fribourgSwitch: { ll: [7.15, 46.80],   ch: true, name: "SWITCH, Fribourg" },
  zurichSwitch:   { ll: [8.55, 47.38],   ch: true, name: "SWITCH, Zurich" },
  bernSwitch:     { ll: [7.44, 46.95],   ch: true, name: "SWITCH, Bern" },
  baselSwitch:    { ll: [7.59, 47.56],   ch: true, name: "SWITCH, Basel" },
  // internet exchanges (hubs)
  cixp:       { ll: [6.056, 46.234], ch: true, name: "CIXP at CERN, Geneva" },
  swissixcrn: { ll: [6.058, 46.232], ch: true, name: "SwissIX at CERN, Geneva" },
  swissix:    { ll: [8.55, 47.40],   ch: true, name: "SwissIX, Zurich" },
  equinixzh:  { ll: [8.46, 47.39],   ch: true, name: "Equinix ZH4, Zurich" },
  // cable landings
  bilbao:  { ll: [-2.98, 43.38],  name: "Cable landing, Bilbao" },
  vabeach: { ll: [-75.98, 36.85], name: "Cable landing, Virginia Beach" },
  // data centres
  d4:          { ll: [6.118, 46.168], ch: true, name: "Infomaniak D4, Plan-les-Ouates" },
  memphis:     { ll: [-90.13, 35.06], name: "Colossus 1, Memphis" },
  colossus2:   { ll: [-90.03, 35.01], name: "Colossus 2, Memphis" },
  lakemariner: { ll: [-78.60, 43.36], name: "Lake Mariner, Barker (NY)" },
  newcarlisle: { ll: [-86.51, 41.70], name: "Anthropic-Amazon, New Carlisle (IN)" },
  waltham:     { ll: [-0.03, 51.70],  name: "Google, Waltham Cross (UK)" },
  ashburn:     { ll: [-77.49, 39.04], name: "AWS, Northern Virginia" },
  frankfurt:   { ll: [8.68, 50.11],   name: "AWS, Frankfurt" },
  stghislain:  { ll: [3.87, 50.47],   name: "Google, St. Ghislain (BE)" },
  eemshaven:   { ll: [6.84, 53.43],   name: "Google, Eemshaven (NL)" },
  hamina:      { ll: [27.11, 60.54],  name: "Google, Hamina (FI)" },
  bruyeres:    { ll: [2.19, 48.59],   name: "Mistral, Bruyères-le-Châtel (FR)" },
  lesulis:     { ll: [2.17, 48.68],   name: "Mistral, Les Ulis (FR)" },
  germany:     { ll: [10.45, 51.16],  name: "Proton servers, Germany (city not public)" }
};
const pointToWorld = key => POINTS[key].ch ? swissWgsToWorld(POINTS[key].ll) : wgsToWorld(POINTS[key].ll);

// one possible sea cable between two landings (TeleGeography); no trace shows which cable is used
const SEA_CABLE = { "bilbao-vabeach": { name: "MAREA", owners: "Microsoft, Meta and Telxius" } };


// ---- AI services ----
// dcs: the data centres it might use. st = how sure we are it is used: "c" certain, "u" uncertain, "n" no data.
// def = our default guess. via = cable landings on the way.
const PROVIDERS = {
  claude: {
    label: "Claude", company: "Anthropic", hub: "cixp", hubObserved: true, edge: "Cloudflare's edge for claude.ai",
    dcs: [
      { to: "memphis", via: ["bilbao", "vabeach"], def: true, st: "u", why: "Anthropic itself announced that it takes all of Colossus 1's computing power (Epoch AI; Anthropic's IPO filing). Which prompts it answers is not published." },
      { to: "colossus2", via: ["bilbao", "vabeach"], st: "u", why: "Epoch AI lists Anthropic as a user (#confident). Which prompts it answers is not published." },
      { to: "newcarlisle", via: ["bilbao", "vabeach"], st: "u", why: "Epoch AI lists Anthropic as a user (#confident); built by Amazon." },
      { to: "lakemariner", via: ["bilbao", "vabeach"], st: "u", why: "Epoch AI lists Anthropic as a likely user (#likely)." },
      { to: "ashburn", via: ["bilbao", "vabeach"], st: "n", why: "AWS region; Anthropic does not say whether prompts run here." },
      { to: "frankfurt", via: [], st: "n", why: "AWS region; Anthropic does not say whether prompts run here." }
    ],
    energy: ["No data provided", "?"],
    energyExt: ["~0.83 Wh per conversation (Sonnet 5)", "EXT"],
    water: ["No data provided", "?"],
    material: ["No data provided", "?"],
    dcNote: "Anthropic does not say where a prompt is computed. All its sites in the Epoch AI dataset are in the US. Energy: independent estimate for Claude Sonnet 5 (Projet Celsius, CLEER method, Nov 2026, assuming a typical US data centre); agent use such as Claude Code can reach ~150 Wh per prompt (Hausfather 2026)."
  },
  gemini: {
    label: "Gemini", company: "Google", hub: "swissix", hubObserved: true, edge: "Google's edge in Zurich",
    dcs: [
      { to: "stghislain", via: [], def: true, st: "n", why: "Google's own site, but Google does not say which site answers a Swiss prompt." },
      { to: "eemshaven", via: [], st: "n", why: "Google's own site; use for Gemini not disclosed." },
      { to: "hamina", via: [], st: "n", why: "Google's own site; use for Gemini not disclosed." },
      { to: "waltham", via: [], st: "u", why: "Epoch AI lists Google DeepMind as a user (#speculative)." }
    ],
    energy: ["0.24 Wh", "SR"],
    water: ["0.26 ml", "SR"],
    material: ["No data provided", "?"],
    dcNote: "Google publishes per-prompt energy and water, but not which data centre answers you. Its 0.24 Wh (median prompt, May 2025 data, not independently verified) leaves out the network, your device and training. Google publishes the PUE of each site, not its power or chips."
  },
  perplexity: {
    label: "Perplexity", company: "Perplexity", hub: "equinixzh", hubObserved: true, edge: "Cloudflare's edge in Zurich",
    dcs: [
      { to: "ashburn", via: ["bilbao", "vabeach"], def: true, st: "n", why: "Perplexity rents AWS servers; region not published." },
      { to: "frankfurt", via: [], st: "n", why: "Possible AWS region; not published." }
    ],
    energy: ["No data provided", "?"],
    water: ["No data provided", "?"],
    material: ["No data provided", "?"],
    dcNote: "Perplexity rents servers from AWS (its preferred provider), Microsoft Azure and CoreWeave, and does not publish where. It publishes no figures for energy, water or emissions."
  },
  euria: {
    label: "Euria", company: "Infomaniak", hub: "cixp", hubObserved: true, edge: "Infomaniak's network, Geneva",
    dcs: [
      { to: "d4", via: [], def: true, st: "c", why: "Infomaniak names D4 for Euria; our traceroute ended in Plan-les-Ouates." }
    ],
    energy: ["No data provided", "?"],
    water: ["None for cooling", "SR"],
    material: ["No data provided", "?"],
    extra: [["Heat reused", "~6,000 homes", "SR"]],
    dcNote: "D4 sits underground in Plan-les-Ouates and feeds server heat into Geneva's district heating. On Wi-Fi and on mobile, every trace ends at Infomaniak routers named 'plo' (Plan-les-Ouates). The exact address is not public."
  },
  mistral: {
    label: "Vibe", company: "Mistral", hub: "cixp", hubObserved: true, edge: "Cloudflare's edge for chat.mistral.ai",
    dcs: [
      { to: "bruyeres", via: [], def: true, st: "u", why: "Mistral's own cluster near Paris, for training and answers since mid-2026. Which site answers a prompt is not published." },
      { to: "lesulis", via: [], st: "u", why: "Mistral's site for answering prompts, due in Q3 2026." }
    ],
    energy: ["No data provided", "?"],
    water: ["45 ml per 400-token answer (2025)", "SR"],
    material: ["0.16 mg Sb eq per 400-token answer (2025)", "SR"],
    dcNote: "Vibe was called Le Chat until May 2026. Mistral's life-cycle analysis (July 2025, model Mistral Large 2) is the only one that reports material use; it does not cover the model Vibe uses today and gives no energy figure. Epoch AI also lists a Mistral site in Borlänge, Sweden, not running yet. Our traces reach Cloudflare at CIXP, Geneva; every hop after that is hidden."
  },
  lumo: {
    label: "Lumo", company: "Proton", hub: "swissix", hubObserved: false, edge: "Proton's network (not traced yet)",
    dcs: [
      { to: "germany", via: [], def: true, st: "u", why: "Proton says Lumo runs in Germany; the city is not public." }
    ],
    energy: ["No data provided", "?"],
    water: ["No data provided", "?"],
    material: ["No data provided", "?"],
    dcNote: "Proton moved Lumo's servers from Switzerland to Germany and is building in Norway. No figures on power or GPUs."
  }
};

// Our own traceroutes override the provider defaults for a place + connection.
// Lausanne centre, home Wi-Fi, 18 Nov 2026 23:01: the line leaves the home router over Swisscom's infrastructure
// (138.187.x, Swisscom-Infra) into the green.ch backbone (146.228.x). Those routers give no place names, so the
// Swiss line stays an estimate; where the trace names the exchange, the hub counts as measured.
const MEASURED = {
  "lausanne:wifi": {
    claude:     { hub: "swissix",    hubObserved: true,  edge: "Cloudflare's edge for claude.ai",       trace: "partial" },
    perplexity: { hub: "swissix",    hubObserved: true,  edge: "Cloudflare's edge, reached at SwissIX", trace: "partial" },
    euria:      { hub: "swissixcrn", hubObserved: true,  edge: "Infomaniak's network, Geneva",          trace: "partial" },
    gemini:     { hub: "swissix",    hubObserved: false, edge: "Google's network",                      trace: "partial" },
    mistral:    { hub: "swissix",    hubObserved: false, edge: "Cloudflare's edge for chat.mistral.ai", trace: "partial" }
  }
};


// ---- data centres ----
// Short facts for the details panel and the card. Epoch AI, "AI data centers", Nov 2026 (CC BY 4.0), unless noted.
const DC_FACTS = {
  memphis:     { power: ["340 MW IT · 425 MW site", "EXT"], chips: ["H100, H200, B200 · ~276'000 H100e", "EXT"], src: "Epoch AI: Anthropic listed as user, #confident" },
  colossus2:   { power: ["946 MW IT · 1'276 MW site", "EXT"], chips: ["B200, B300 · ~1'112'000 H100e", "EXT"], src: "Epoch AI: Anthropic listed as user, #confident" },
  newcarlisle: { power: ["1'037 MW IT · 1'244 MW site", "EXT"], chips: ["Amazon Trainium2 · ~818'000 H100e", "EXT"], src: "Epoch AI: Anthropic listed as user, #confident" },
  lakemariner: { power: ["210 MW IT · 245 MW site", "EXT"], chips: ["Google TPU v7 · ~293'000 H100e", "EXT"], src: "Epoch AI: Anthropic listed as user, #likely" },
  ashburn:     { pue: ["1.15 (2025, region average)", "SR"], water: ["0.06 L/kWh (2025, region average)", "SR"], src: "Not in the Epoch AI dataset. AWS, US East (Northern Virginia) sustainability fact sheet; AWS publishes per region, not per building." },
  frankfurt:   { pue: ["1.24 (2025, region average)", "SR"], water: ["0.17 L/kWh (2025, region average)", "SR"], src: "Not in the Epoch AI dataset. AWS, Germany sustainability fact sheet; AWS publishes per region, not per building." },
  waltham:     { power: ["88 MW IT · 124 MW site", "EXT"], chips: ["Google TPU v6e · ~124'000 H100e", "EXT"], src: "Epoch AI: Google DeepMind listed as user, #speculative" },
  stghislain:  { pue: ["1.08 (Q2 2026)", "SR"], src: "Not in the Epoch AI dataset. PUE: Google, datacenters.google/efficiency." },
  eemshaven:   { pue: ["1.07 (Q2 2026)", "SR"], src: "Not in the Epoch AI dataset. PUE: Google, datacenters.google/efficiency." },
  hamina:      { pue: ["1.09 (Q2 2026)", "SR"], src: "Not in the Epoch AI dataset. PUE: Google, datacenters.google/efficiency." },
  d4:          { pue: ["1.09", "SR"], chips: ["Nvidia L4, A100, H100", "SR"], water: ["None for cooling", "SR"], src: "Not in the Epoch AI dataset. Infomaniak; DatacenterDynamics. Exact address not public." },
  bruyeres:    { power: ["44 MW", "SR"], chips: ["13'800 Nvidia GB300", "SR"], src: "Not in the Epoch AI dataset. Mistral AI (March 2026), run by Eclairion; for training and answers." },
  lesulis:     { power: ["10 MW", "SR"], src: "Not in the Epoch AI dataset. Mistral AI (May 2026): inference site, due Q3 2026." },
  germany:     { src: "Not in the Epoch AI dataset. Proton names only the country (swissinfo)." }
};
// which facts are shown, in this order, with these names
const DC_ROWS = [["power", "Power"], ["chips", "Chips"], ["pue", "PUE (energy overhead)"], ["water", "Water"]];

// who owns the building (Epoch AI / company pages); "" = not public
const DC_OWNER = {
  memphis: "SpaceXAI", colossus2: "SpaceXAI", newcarlisle: "Amazon", lakemariner: "AI XPV Platform",
  ashburn: "Amazon (AWS)", frankfurt: "Amazon (AWS)",
  waltham: "Google", stghislain: "Google", eemshaven: "Google", hamina: "Google",
  d4: "Infomaniak", bruyeres: "Eclairion", lesulis: "", germany: ""
};

// Full Epoch AI records for the card that opens when you click a data centre.
// Epoch AI, "AI data centers" (Nov 2026, CC BY 4.0): latest record up to today, for the sites on our map.
// power / itpower in MW, water in million gallons a day, capex / build in billion USD.
const EPOCH = {
  memphis: {
    name: "Colossus 1",
    owner: "SpaceXAI",
    users: "Anthropic",
    address: "3231 Riverport Rd, Memphis, TN 38109",
    country: "United States",
    energy: "MLGW",
    builder: "",
    power: 425.0,
    itpower: 340.0,
    h100e: 275795.85649317835,
    buildings: 1.0,
    water: null,
    capex: 12.87988,
    build: 4.001460000000001,
    chips: [
      ["H200", 50000],
      ["B200", 30000],
      ["H100", 150000]
    ],
    status: "No major changes to the data center since February. Solar panels have been placed next to the facility.",
    statusDate: "2026-06-15",
    sources: [
      ["May 2025 Electricity Provider Disclosure", "https://drive.google.com/file/d/17WAFThn95X85ebzA_e19R1zYycwFzAl2/view?usp=sharing"],
      ["July 2025 Permit for Gas Turbines", "https://www.scribd.com/document/883601734/01156-01PC-070225-Permit"],
      ["Southern Environmental Law Center Gas Permit Appeal, with additional satellite images", "https://cdn.arstechnica.net/wp-content/uploads/2025/07/NAACP-and-YGGs-xAI-Air-Permit-Appeal-7-15-2025.pdf"],
      ["Disclosure on X (formerly Twitter) by Elon Musk of the breakdown of GPUs", "https://archive.is/oHQSA"]
    ]
  },
  newcarlisle: {
    name: "Anthropic-Amazon New Carlisle",
    owner: "Amazon",
    users: "Anthropic",
    address: "55001 Larrison Blvd, New Carlisle, IN 46552",
    country: "United States",
    energy: "",
    builder: "",
    power: 1244.0,
    itpower: 1037.0,
    h100e: 818428.4992420415,
    buildings: 18.0,
    water: 21.0,
    capex: 39.283634,
    build: 12.204452999999999,
    chips: [
      ["Trainium2", 1044980]
    ],
    status: "Buildings 17-18 are operational. This is an estimate based on a rule of thumb of \"operational 5 months after roof is complete\", assuming the roofs took one more month after 2025-12-23. Also added four more months to account for commissioning and adjacent cooling units not being complete yet.",
    statusDate: "2026-10-19",
    sources: [
      ["Air Construction Permit application for the northern portion", "https://drive.google.com/file/d/1BKiTFNUk2KDaUaiHG7fz0KlkNSBTHzbb/view?usp=sharing"],
      ["Backup diesel generator referenced in the permit", "https://www.cat.com/en_US/products/new/power-systems/electric-power/diesel-generator-sets/117341.html"],
      ["Announcement of Project Rainier coming online", "https://www.aboutamazon.com/news/aws/aws-project-rainier-ai-trainium-chips-compute-cluster"],
      ["Air permit for Buildings 19-32, suggesting expansion to 2.3 GW total facility power", "https://t.co/HsAO7oyKa2"]
    ]
  },
  waltham: {
    name: "Google Waltham Cross",
    owner: "Google",
    users: "Google DeepMind",
    address: "Land at Maxwell's Farm West, Great Cambridge Road, Cheshunt, EN8 8XH",
    country: "United Kingdom",
    energy: "Shell Energy Europe,Engie",
    builder: "",
    power: 124.0,
    itpower: 88.0,
    h100e: 123799.89893885801,
    buildings: 1.0,
    water: null,
    capex: 3.3336159999999997,
    build: 1.035672,
    chips: [
      ["TPU v6e", 133385]
    ],
    status: "Full buildout reconfirmed via high-resolution Pléiades-Neo satellite image; no capacity change since September 2025.",
    statusDate: "2026-04-23",
    sources: [
      ["Google — Waltham Cross data centre page", "https://datacenters.google/locations/waltham-cross/"],
      ["Google opening announcement (Sept 2025)", "https://www.googlecloudpresscorner.com/2025-09-16-Google-Opens-Waltham-Cross-Data-Centre-as-Part-of-Two-year-GBP5-Billion-Investment-in-the-UK-to-Help-Power-its-AI-Economy"],
      ["Project Saracen scoping report (Broxbourne planning application ref 07/18/1181/O) ", "https://www.broxbourne.gov.uk/downloads/file/51/project-saracen-scoping-report-for-submission-full-13-08-18-compressed-v2"],
      ["Planning application description (CPRE Hertfordshire)", "https://www.cpreherts.org.uk/resources/land-at-maxwells-farm-west-great-cambridge-road-cheshunt-hertfordshire/"]
    ]
  },
  colossus2: {
    name: "Colossus 2",
    owner: "SpaceXAI",
    users: "Anthropic, Cursor, SpaceXAI",
    address: "5420 Tulane Rd, Memphis, TN 38109",
    country: "United States",
    energy: "",
    builder: "",
    power: 1276.0,
    itpower: 946.0,
    h100e: 1111672.5618999496,
    buildings: 2.0,
    water: null,
    capex: 35.836372,
    build: 11.133474,
    chips: [
      ["B200", 110000],
      ["B300", 330000]
    ],
    status: "The site is estimated to have at least ~830 MW of GPU server power, with at least \"at least 220,000 additional GB300 processors and over 400 additional megawatts of compute power\", corresponding to the \"next phase of expansion\" found in the following company S-1 filing, page 76. This estimate is backed up by our cooling and turbine based power production calculations. The cooling calculations suggest there is enough infrastructure to support ~850MW of IT Power. Similarly the energy production calculations support ~900MW of available IT Power. This gives us confidence that the proposed expansion was achieved in time. The roof for building 3 is halfway complete.",
    statusDate: "2026-06-15",
    sources: [
      ["WSJ profile of the Colossus data centers", "https://www.wsj.com/tech/elon-musk-xai-memphis-tennessee-power-dec4c70d"],
      ["Final GPU count reported by Elon Musk", "https://x.com/elonmusk/status/1947701807389515912"],
      ["MLGW update mentioning power requests for Colossus 2", "https://www.mlgw.com/images/content/files/pdf/new/5-5-25%20xAI%20Update.pdf#page=4"],
      ["SpaceX-Cursor partnership to use Colossus", "https://x.com/SpaceX/status/2046713419978453374"]
    ]
  },
  lakemariner: {
    name: "Anthropic Lake Mariner",
    owner: "AI XPV Platform",
    users: "Anthropic",
    address: "7725 Lake Rd, Barker, NY 14012",
    country: "United States",
    energy: "",
    builder: "",
    power: 245.0,
    itpower: 210.0,
    h100e: 292829.71197574533,
    buildings: 2.0,
    water: null,
    capex: 7.955219999999999,
    build: 2.4714899999999997,
    chips: [
      ["TPU v7", 125598]
    ],
    status: "Building 2 (AKA CB4) is operational. On February 26, Terawulf stated that CB4 was expected to be energized by Q3 2026.",
    statusDate: "2026-10-31",
    sources: [
      ["Terawulf press release with details and timeline for Buildings 1-5", "https://investors.terawulf.com/news-events/press-releases/detail/132/terawulf-reports-fourth-quarter-and-full-year-2025-results"],
      ["DCD article suggesting that Fluidstack will deploy Google TPUs at Lake Mariner", "https://www.datacenterdynamics.com/en/news/google-offers-its-tpus-to-ai-cloud-providers-report/"],
      ["Announcement of Anthropic-Fluidstack partnership, including data center(s) in New York", "https://www.anthropic.com/news/anthropic-invests-50-billion-in-american-ai-infrastructure"]
    ]
  }
};


// ---- cables (Data sources, 17 Nov 2026), kg per km of route ----
// fibre in an HDPE duct, and what those kg are made of
const DUCT = {
  kg: 485,
  split: [
    ["HDPE duct (40 mm)", 375],
    ["HDPE cable sheath", 45],
    ["PBT tubes", 20],
    ["Yarns, tape, gel", 20],
    ["Glass-fibre rod", 12],
    ["Optical fibre (glass 3.9, coating 5.8)", 10]
  ]
};
// 2-pair copper cable; 3.5 kg Cu per pair-km at 0.5 mm (Swisscom diameters 0.4–1.0 mm → 2.3–14.1)
const COPPER = { kg: 40, cu: 7.0, perPair: 3.5 };
// submarine cable
const SEA = { min: 650, max: 1700, mats: "galvanised steel armour, steel tube, HDPE, bitumen, some copper" };

// Mobile: one sector (≈ ⅓ of a 3-direction Swisscom site) serves your prompt; counted once, not × 2.
const MOBILE_SITE = [
  ["Panel antennas in your sector, 1–3 × 15–57 kg", "15–171 kg", "SR"],
  ["or 5G active antenna (Ericsson AIR 3268)", "~12 kg", "SR"],
  ["Brackets and clamps, galvanised steel", "5–7 kg each", "SR"],
  ["Radio units and baseband", "10–30 kg each", "EST"],
  ["Material split of the antennas", "No data provided", "?"],
  ["Mast (rooftop ~100 kg … tower several t)", "No data provided", "?"],
  ["Backup batteries", "No data provided", "?"],
  ["Radio link instead of fibre at this site?", "No data provided", "?"]
];


// ---- distances ----
const LAND_FACTOR = 1.3;  // land routes outside Switzerland: straight line × 1.3
const SEA_FACTOR = 1.1;   // sea routes: straight line × 1.1
const LOCAL_KM = 1.5;     // your square to the local exchange; our estimate
const RADIO_KM = 0.3;     // phone to the nearest antenna, city; our estimate


// ---- BAKOM broadband classes (share of buildings per connection type) ----
const CLASS_LABEL = ["none", ">0–10%", ">10–50%", ">50–90%", ">90–100%"];
const CLASS_SHARE = [0, 0.05, 0.3, 0.7, 0.95];  // class midpoints
const CLASS_METER = { left: [0, 0, 10, 50, 90], width: [0, 10, 40, 40, 10] };  // the class as a bar, in %

const TYPE_NAME = { fibre: "Glass fibre", coax: "Coaxial cable", copper: "Copper wire", sea: "Submarine cable", radio: "Radio" };
const GROUP_NAME = { fibre: "Fibre Cable", coax: "Coaxial Cable", copper: "Copper Cable", sea: "Submarine Cable", radio: "Radio" };


// ---- colour = how sure we are ----
// The icon on a line says who owns it: public plain line, shared = two arrows, private = lock.
const COLOR = { c: "#ffffff", u: "#3ff9ff", n: "#ff3f88" };
const CERT_WORD = { c: "confirmed", u: "likely, not confirmed", n: "not disclosed" };
const CERT_NAME = { c: "Certain", u: "Uncertain", n: "No data" };


// ---- sources ----
// Listed under "Details and sources". [text](url) becomes a link.
const SOURCES = [
  "[BAKOM broadband atlas (fibre, coax, copper)](https://map.geo.admin.ch)",
  "Corning [duct cable 144ZP4-T3F20D20](https://ecatalog.corning.com/optical-communications/AU/en/Fiber-Optic-Cables/Outdoor/Outdoor-Duct-Cables/ALTOS%C2%AE-Loose-Tube%2C-Gel-Free%2C-All-Dielectric%2C-Non-Armored-Cables-with-Binderless-FastAccess%E2%84%A2-Technology/p/144ZP4-T3F20D20) and [armoured cable 144FPC-T3101P20](https://ecatalog.corning.com/optical-communications/AU/en/Fiber-Optic-Cables/Outdoor/Outdoor-Direct-Buried-Cables/ALTOS%C2%AE-Loose-Tube-Steel-Armor-Outdoor-Cable-LT-2-0-HDPE/p/144FPC-T3101P20), [EFO database, HDPE duct 40 mm](https://efobasen.efo.no/API/Produktfiler/LastNed?id=1337038), [Emtelle HDPE duct specification](https://www.emtelle.com/Content/Uploads/MHT2639.pdf), [OFS standard duct cable](https://fiber-optic-catalog.ofsoptics.com/documents/pdf/200-AD.12.01.PE.0_Standard%20Duct_12el.pdf)",
  "[CUNEXT OPGW EPD](https://www.aenor.com/documents/d/guest/globalepd-en15804-209-cunext-opgw-a003a-260119), [Legrand PEP](https://assets.legrand.com/pim/DOCUMENT/LGRP-02008-V01.01-EN.pdf)",
  "[Nexans URC-1](https://www.nexans.no/en/products/Fiberoptic-Cables-and-Components/Submarine-Fiber-Cables/URC-1-Ligh10763.html) and [Hexatronic](https://www.hexatronic.com/hubfs/datasheets/28701-10_ton_SA_en_Hexatronic.pdf) submarine cables (650–1,700 kg/km)",
  "[Swisscom, Handbuch Teilnehmeranschlussleitung](https://www.swisscom.ch/content/dam/swisscom/de/ws/documents/D_FMG-Dokumente/TAL/D_TAL_HB_Technik_V2-0.pdf); [Swisscom, copper switch-off](https://www.swisscom.ch/de/about/netz/kupferanschluss.html)",
  "[Analysys Mason, Recovering copper (BT figures)](https://www.analysysmason.com/research/content/articles/recovering-copper-emissions-rma08-rdfi0/)",
  "[BAFU, how mobile phones work](https://www.bafu.admin.ch/de/mobil-telefonieren-wie-funktioniert-das); [Swisscom, antenna sites need fibre](https://www.swisscom.ch/de/about/news/2023/11/29-standorte.html)",
  "[Standortdatenblatt St. Gallen](https://www.stadt.sg.ch/content/dam/dokument_library/dpb/abb/baubewilligungen/63023-lukasstrasse-30/01%20Standortdatenbl%C3%A4tter.pdf), [Baden](https://www.baden.ch/public/upload/assets/217851/AA20211213_Standortdatenblatt.pdf?fp=1) (site layouts)",
  "[Ericsson AIR 3268](https://www.ericsson.com/en/news/2021/9/ericsson-launches-ultra-lightweight-air-3268-radio); CommScope/Andrew, Kathrein, Huawei, FiberHome antenna datasheets",
  "[Swisscom and Ericsson, small cells in manholes](https://www.ericsson.com/en/news/2016/3/swisscom-and-ericsson-plant-lte-small-cells-underground)",
  "[Epoch AI, AI data centers](https://epoch.ai/data/ai-data-centers) (CC BY 4.0)",
  "[Google, Gemini per-prompt figures](https://cloud.google.com/blog/products/infrastructure/measuring-the-environmental-impact-of-ai-inference)",
  "[Projet Celsius, Claude estimate (Sonnet 5)](https://projetcelsius.com/en/blog/claude-carbon-footprint/)",
  "[DatacenterDynamics, Perplexity and Microsoft](https://www.datacenterdynamics.com/en/news/perplexity-signs-750m-cloud-agreement-with-microsoft/), [Projet Celsius, Perplexity profile](https://projetcelsius.com/en/ai/ranking/assistants/perplexity/)",
  "[AWS fact sheet Virginia](https://sustainability.aboutamazon.com/aws-sustainability-fact-sheets/aws-fact-sheet-virginia.pdf), [AWS fact sheet Germany](https://sustainability.aboutamazon.com/aws-sustainability-fact-sheets/aws-fact-sheet-germany.pdf), [Google, PUE per site](https://datacenters.google/efficiency/)",
  "[DatacenterDynamics, Mistral Bruyères-le-Châtel](https://www.datacenterdynamics.com/en/news/mistral-ai-raises-830m-in-debt-financing-for-data-center-in-paris-france), [Mistral, AI Now Summit 2026 (Les Ulis, Vibe)](https://mistral.ai/news/ai-now-summit-2026)",
  "[Mistral life-cycle analysis](https://mistral.ai/news/our-contribution-to-a-global-environmental-standard-for-ai)",
  "[Infomaniak D4](https://news.infomaniak.com/en/infomaniak-inaugurates-a-revolutionary-data-center-that-recovers-100-of-its-energy-for-building-heating), [DatacenterDynamics on D4](https://datacenterdynamics.com/en/news/infomaniak-launches-geneva-data-center)",
  "[swissinfo, Proton hosts Lumo in Germany](https://www.swissinfo.ch/eng/ai-governance/proton-does-not-trust-switzerland-to-host-its-ai-servers/89727842), [Proton, Lumo](https://proton.me/blog/lumo-ai), [heise on Proton moving servers](https://heise.de/-10538664)",
  "[TeleGeography Submarine Cable Map](https://www.submarinecablemap.com)",
  "Traceroutes from ÉCAL Wi-Fi and Sunrise mobile, 17 Nov 2026, 11:00–16:02, and 18 Nov 2026, 17:11; same path every run (own measurement)",
  "Traceroutes from Lausanne centre, home Wi-Fi and Sunrise mobile, 18 Nov 2026, 23:01 (own measurement)",
  "Coastlines: Natural Earth (public domain)"
];
