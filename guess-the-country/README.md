# Guess the Country

A geography guessing game on a rotatable 3D globe. Type a country; it is coloured from
yellow (far) to dark red (close) by its border-to-border distance from the secret country.

No build step and no npm: plain HTML, CSS and JavaScript modules. The libraries
(d3, topojson-client) and the world map (Natural Earth via `world-atlas`) load from jsDelivr.

## Run it locally

JavaScript modules do not load from a double-clicked file, so start a small web server
in this folder:

```
python -m http.server 8000
```

Then open http://localhost:8000. (VS Code's "Live Server" extension works too.)

## Put it online (GitHub Pages)

Upload the whole folder (keep the `css` and `js` folders) to a public repository, then
Settings → Pages → Deploy from a branch → `main` / root.

## Structure

```
index.html                 Page markup only; loads the libraries and js/main.js
css/style.css              All styling (page colours in :root at the top)
js/
  main.js                  Entry point: loads the map and wires game, globe and UI together
  config.js                Settings: map URLs, colours, heat scale, zoom limits, storage keys
  game.js                  Game rules and state (no DOM): start, guess, give up, sorting
  globe.js                 Globe class: canvas drawing, drag/pinch/wheel, spin, fly-to, picking
  ui.js                    Side panel: input with suggestions, messages, guess list, stats, tooltip
  countries.js             Builds country objects from the map: names, aliases, search
  geo.js                   Sphere maths: border-to-border distance, anchors, areas
  colors.js                Distance → colour
  storage.js               Stats and preferences in localStorage
  data/countries-data.js   Tables: ISO codes, sovereign states, name overrides, aliases
```

How the pieces talk to each other:

- `main.js` owns the objects. The UI only reports what the player did (handlers such as
  `onSubmit`, `onGiveUp`); `main.js` asks the `Game` what that means and tells the UI and
  the `Globe` what to show.
- `Game` is pure logic, so new rules go there. `guess()` returns a result object
  (`found`, `miss`, `duplicate`, `over`) instead of touching the page.
- `Globe` doesn't know about the game. It calls `getMarks()` to learn which countries to
  paint and in which colour, and `onPoint()` when the player points at one.

## Ideas for extending it

- **Daily puzzle:** pass a seeded `random` to `new Game({ ..., random })`, seeded by today's date,
  so everyone gets the same country.
- **Hints:** add a method to `Game` (for example the continent or the first letter) and a button in
  `index.html` + a handler in `ui.js`.
- **Guess limit:** check `this.guesses.length` in `Game.guess()` and set `status = 'gave-up'`.
- **Other language:** change the texts in `ui.js` / `main.js` and the display language in
  `countries.js` (`NAMES_EN`).
- **More aliases or nicer names:** edit `ALIASES` and `NAME_OVERRIDES` in `js/data/countries-data.js`.
- **Colours:** page colours in `css/style.css` (`:root`), globe and heat colours in `js/config.js`.

## Notes

- Distances are measured between the nearest border points of the map shapes, including
  overseas islands (Australia is 620 km from New Zealand via Macquarie Island).
  Countries that share a border count as 0 km ("neighbour").
- While the globe moves it draws the lighter 110m map; when it stops it redraws the detailed
  50m map. The detailed map is too heavy to redraw smoothly every frame.
