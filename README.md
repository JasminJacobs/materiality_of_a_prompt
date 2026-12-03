# Materiality of a Prompt

How many kilometres of cable, of what material, does one prompt need from your device to the answer and back?

Prototype for the MakeSense Workshop, ÉCAL, November 2026. Three map stages: dive into your 250 m square, the route through Switzerland to the hub, and the possible data centres abroad.

White = measured or observed. Cyan = estimated, or likely but not confirmed. Pink = nothing is published.

## Files

```
index.html        markup only
css/style.css     all styles: desktop first, the mobile layout at the end
js/               plain scripts, loaded in this order (they share one global scope):
  geo.js          coordinates: Swiss LV95, lon/lat, map space in km
  data.js         places, providers, data centres, cable weights, sources   ← edit facts here
  captions.js     every text above the map                                  ← edit texts here
  grid.js         loads the BAKOM grid and the coastlines, finds the route through the grid
  model.js        app state, the route of one prompt, its timing
  layout.js       Figma px; on mobile, what moves with the caption
  camera.js       canvas, zoom and pan, the camera of each stage
  draw.js         lines and their icons, land and grid
  labels.js       labels on the map that never overlap
  pattern.js      the fibre / coax / copper pattern inside a square
  ghost.js        the travelling prompt
  scenes.js       what each of the three stages draws
  story.js        when each caption appears; the intro; prev / next
  panels.js       numbers, squares counter, details panel, data centre card
  input.js        choices, buttons, keyboard, mouse on the map
  main.js         stage control, frame loop, start
data/             grid.json, land.json
fonts/            MonkeyMono
docs/             data sources, visual legend
```

No build step. The map data is loaded with `fetch`, which browsers block for a file opened directly from disk, so run a local server in this folder and open http://localhost:8000:

```
python3 -m http.server
```

## Data
- BAKOM/OFCOM broadband atlas, 250 m grid (fibre, coax, copper), `data/grid.json`
- Coastlines: Natural Earth (public domain), `data/land.json`
- Epoch AI, AI data centers (CC BY 4.0)
- Cable and antenna weights from manufacturer datasheets; full source list on the page and in `js/data.js`
- Own traceroutes from ÉCAL Wi-Fi and Sunrise mobile, 17 Nov 2026
