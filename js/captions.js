"use strict";
// =============================================================================
// Caption texts, from the doc "Materiality of a Prompt: caption texts".
//
// Markup inside a text:
//   ⟦u:…⟧   uncertain, shown in cyan
//   ⟦n:…⟧   no data, shown in pink
//   [[…]]   outlined like the chip of the choice it belongs to
//
// Each text is a function of (model, selected path), so it can name your place, provider, etc.
// When each one appears is set in story.js.
// =============================================================================

const CAPTIONS = {
  // ---- intro ----
  i1: () => "The internet reaches everywhere, yet no one has ever seen it whole. A system so complex it feels like magic but is a physical net placed in the underworld: a prompt, our modern spell, leaves, an answer returns, and where and how it became an answer stays hidden. We only meet its traces in our realities: a cable in a trench, an antenna on a roof. Here we follow them into the invisible.",
  i2: () => "Choose where you are, how you are connected and whom you wanna send a prompt to. We follow your spell as far as the light of the data reaches, and we show where it stops and what is the unknown.",
  i3: () => "Switzerland as the network sees it, in 250×250 m squares. The brighter a square, the more of its buildings are woven in with glass fibre (BAKOM broadband atlas).",

  // ---- stage 1: Public, Enter ----
  s11: m => `Diving to ${m.pl.name}. Beneath these streets sleeps a web of cables, invisible to everyone who lives in the upper world.`,
  s12: m => m.cell
    ? `Your square, 250 × 250 m. Glass fibre ${CLASS_LABEL[m.cell.fibre]}, coaxial cable ${CLASS_LABEL[m.cell.coax]}, copper wire ${CLASS_LABEL[m.cell.copper]} of buildings. We know the mix in the square, but ⟦u:which thread leads into your building⟧ is a secret kept by the telecom operators.`
    : "No buildings are recorded in this square. Pick another point.",
  s13: m => `Your spell leaves your [[device as invisible Wi-Fi radio waves to your router]], then enters the ground here, in your square: ⟦u:most likely as ${TYPE_NAME[m.lastMile.type].toLowerCase()}⟧, the most common thread around you.`,
  s13m: () => "Your spell leaves your phone as [[invisible waves to the nearest antenna]]. ⟦u:Where it stands we can only guess⟧; there it enters the ground and travels on as light in a fibre.",
  s14: () => `About ${LOCAL_KM} km to the local exchange. It is the operator's building where all the lines of your neighbourhood meet and travel further on the same cable. ⟦n:Its location is kept unpublished⟧.`,
  s15: () => "Pause to drag and zoom the map, or double-click your square to let the spell go on.",

  // ---- stage 2: Shared, Exchange ----
  s21: () => "From the exchange your spell joins the shared backbone: fibres many networks share, hidden along roads and railways, carrying a society's whispers.",
  s22: () => "We sent a traceroute: a signal that every router on the way must answer. Each answer is a hop, a stop where your spell jumps to the next cable. These hops called back like echoes in a cave. ⟦n:The trenches themselves are not published⟧.",
  s22e: () => "We never sent a traceroute from here, ⟦u:so the line is our estimate⟧: a path we can only imagine.",
  s22p: () => "From here we sent a traceroute too. The routers on the way answered, ⟦u:but without names of places⟧: we know whose cables they are, not where they lie, so the line is our estimate.",
  s23: m => `${POINTS[m.P.hub].name} is an internet exchange: a room full of humming routers where networks are physically connected by cables and swap traffic. ` +
    (m.P.hubObserved
      ? `Our trace ends here, at ${m.P.label}'s doorstep.`
      : "⟦u:Whether your spell passes here, no trace has told us⟧."),
  s24: m => `Here the spell passes ${m.P.edge}, an edge node: the outer gate of a company's private network. ⟦n:Beyond this gate the route vanishes from every outside view⟧.`,
  s25: () => "Hover the line to reveal the numbers of kilometres and cable material. The squares on the right count the cable your spell has touched: one square for ⟦u:about 25 km⟧.",

  // ---- stage 3: Private, Enclosure ----
  s31: m => `Past the border the route goes dark and private. ⟦n:${m.P.company} does not say in which data center a spell is received and answered⟧, so from here on ⟦u:we follow the most likely path⟧: one we cannot possibly measure.`,
  s32: (m, p) => {
    const landing = p.via[0].replace(/^Cable landing, /, "");
    const sea = p.segs.find(s => s.kind === "sea"), cable = sea && SEA_CABLE[sea.a + "-" + sea.b];
    return `At ${landing} the spell slips into a privately owned cable on the sea floor${cable ? `, ⟦u:one possible cable is ${cable.name} of ${cable.owners}⟧` : ""}: a few centimetres of steel and plastic around hair-thin fibres, crossing the dark ocean as flashes of laser light, together with billions of others every second.`;
  },
  s33: (m, p) => {
    const owner = DC_OWNER[p.id];
    const rented = owner && !owner.startsWith(m.P.company) ? `, ⟦u:its computing power rented by ${m.P.company}⟧` : "";
    return `Data Center: ${p.name}${owner ? `, owned by ${owner}` : ""}${rented}. ⟦u:Our default guess⟧: ${p.why} Somewhere in halls like this, thousands of chips turn your words into an answer.`;
  },
  s34: m => `The faint lines are the other data centres ${m.P.company} might use. We know they exist but ⟦u:not where exactly⟧; ⟦n:which one answered you remains unknown⟧.`,
  s35: m => `The answer travels back through the same unseen cables, to ${POINTS[m.P.hub].name}, where it re-enters the shared network.`,
  s36: () => "Click another data centre to make it the guess. Press “Reveal traces of uncertainty” to see ⟦u:every line we could not confirm⟧: the shape of what we do not know.",
  s37: () => "Everything you saw is a trace of something larger: what we could measure, ⟦u:what we had to guess⟧, and ⟦n:the gaps where nobody tells⟧. Next begins again; Restart goes back to the start."

};

// Shown only when no caption is set: with reduced motion, after Restart.
function fallbackCaption() {
  const m = model, t = state.t, P = m.P, c = m.cell;
  if (state.scene === 0) {
    if (t < 1.5) return "Switzerland in 250 m squares. The brighter a square, the more of its buildings are connected by glass fibre (BAKOM broadband atlas).";
    if (t < 5) return `Diving to ${m.pl.name}…`;
    if (t < 6.5) {
      return c
        ? `Your square, 250 × 250 m. Glass fibre ${CLASS_LABEL[c.fibre]}, coaxial cable ${CLASS_LABEL[c.coax]}, copper wire ${CLASS_LABEL[c.copper]} of buildings.`
        : "No buildings are recorded in this square. Pick another point.";
    }
    return state.conn === "mobile"
      ? "Your prompt leaves your phone as [[invisible waves to the nearest antenna]]. Where it stands we can only guess; from there it travels on as light in a fibre."
      : `Your prompt leaves your [[device as invisible Wi-Fi radio waves to your router]], then sinks into the ground: most likely as ${TYPE_NAME[m.lastMile.type].toLowerCase()}, the most common thread in this square.`;
  }
  if (state.scene === 1) {
    if (sceneProgress(1) < 1) {
      return m.observed
        ? "The line follows the squares with the most fibre between the hops our traceroute saw. The real trenches are not published, so the line is schematic."
        : "The line follows the squares with the most fibre from your square to the hub. It is our estimate: the real route and trenches are not published.";
    }
    return `At ${POINTS[P.hub].name} the prompt is handed to ${P.edge}. After this hop the path is private and invisible to us.`;
  }
  if (sceneProgress(2) < 1) return `Possible data centres for ${P.label} (${P.company}). ${P.dcNote}`;
  const p = selectedPath();
  return `${p.name}: ${p.why}`;
}


// ---- reading time ----
const plainText = t => t.replace(/\[\[|\]\]|⟦[un]:|⟧/g, "");
const READ_WORDS_PER_SECOND = 4.6;
// how long the animation waits for a caption to be read
const readTime = t => Math.max(2, 0.6 + plainText(t).split(/\s+/).filter(Boolean).length / READ_WORDS_PER_SECOND);
// the intro texts wait longer, so the arrows get used
const introReadTime = t => (1.4 + plainText(t).split(/\s+/).length / 3.3) * 2 + 8;
