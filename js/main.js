// Entry point: loads the map, creates the globe, the input and the game modes,
// and switches between the modes.
//
// A game mode (find-mode.js, all-mode.js) is an object with activate()/deactivate(), what to
// draw on the globe (marks, highlight, dots, tooltip) and what to do with typed countries
// (see input.js). To add a third mode, make another such object and a tab in index.html.
import { DATA_URL_DETAILED, DATA_URL_LIGHT, DIFFICULTY } from './config.js';
import { buildCountries, attachLightFeatures, mergeParts, buildLookup } from './countries.js';
import { Globe } from './globe.js';
import { createInput } from './input.js';
import { createFindModes } from './find-mode.js';
import { createAllMode } from './all-mode.js';
import { $, setLoading, showTip } from './ui.js';
import { loadMode, saveMode, loadDifficulty, saveDifficulty } from './storage.js';

let modes = {}, current = null, difficulty = DIFFICULTY[loadDifficulty()] ? loadDifficulty() : 'easy';

const globe = new Globe($('globe'), {
  getMarks: () => (current ? current.marks() : []),
  getHighlight: () => (current ? current.highlight() : null),
  getDots: () => (current ? current.dots() : []),
  showBorders: () => (current && current.usesDifficulty === false) || DIFFICULTY[difficulty].borders,
  onPoint: (index, x, y) => showTip(index == null || !current ? null : current.tooltip(index), x, y)
});

const input = createInput({ getMode: () => current, showSuggestions: () => !(current && current.usesDifficulty === false) && DIFFICULTY[difficulty].suggestions });
input.setEnabled(false);

// ---------- difficulty ----------
// The control sits in the footer of the active mode, next to New game / Restart, and is locked
// while a game is being played (each mode says when through levelLocked()).
function updateLevels() {
  const locked = !!(current && current.levelLocked());
  for (const b of document.querySelectorAll('[data-level]')) {
    b.setAttribute('aria-checked', String(b.dataset.level === difficulty));
    b.disabled = locked;
  }
  $('levelNote').textContent = locked
    ? 'Locked while you play. Finish or give up to change it for the next game.'
    : DIFFICULTY[difficulty].note;
}
function setDifficulty(level) {
  if (current && current.levelLocked()) return;
  difficulty = level;
  saveDifficulty(level);
  input.clear();
  updateLevels();
  globe.requestDraw();
}
$('levels').addEventListener('click', e => { const b = e.target.closest('[data-level]'); if (b) setDifficulty(b.dataset.level); });
updateLevels();

$('zIn').onclick = () => globe.zoomBy(1.45);
$('zOut').onclick = () => globe.zoomBy(1 / 1.45);

function switchMode(id) {
  if (!modes[id] || current === modes[id]) return;
  if (current) current.deactivate();
  current = modes[id];
  // Difficulty goes with the mode's New game buttons; modes without levels (Name them all) hide it.
  if (current.foot) $(current.foot).prepend($('levelBox'));
  $('levelBox').hidden = !current.foot;
  for (const tab of document.querySelectorAll('[data-mode]')) tab.setAttribute('aria-selected', String(tab.dataset.mode === id));
  $('modeIntro').textContent = current.intro;
  document.body.dataset.mode = id;
  if (id !== 'online') saveMode(id);   // reopen the last solo mode next time
  current.activate();
  updateLevels();
  globe.requestDraw();
}

for (const tab of document.querySelectorAll('[data-mode]')) tab.addEventListener('click', () => switchMode(tab.dataset.mode));
// Arrow keys move between the tabs.
$('modeTabs').addEventListener('keydown', e => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  const tabs = [...document.querySelectorAll('[data-mode]:not(:disabled)')];
  const i = tabs.indexOf(document.activeElement);
  if (i < 0) return;
  const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
  next.focus(); next.click();
});

async function init() {
  globe.startSpin();
  try {
    const [detailed, light] = await Promise.all([
      import(DATA_URL_DETAILED),
      import(DATA_URL_LIGHT).catch(() => null)   // optional: only makes rotating smoother
    ]);
    const topo = detailed.default, geoms = topo.objects.countries;
    const countries = buildCountries(topojson.feature(topo, geoms).features);
    const neighbours = topojson.neighbors(geoms.geometries).map(a => new Set(a));
    const layers = { detailed: { land: topojson.feature(topo, topo.objects.land), borders: topojson.mesh(topo, geoms, (a, b) => a !== b) }, light: null };
    if (light) {
      const t = light.default, g = t.objects.countries;
      layers.light = { land: topojson.feature(t, t.objects.land), borders: topojson.mesh(t, g, (a, b) => a !== b) };
      attachLightFeatures(countries, topojson.feature(t, g).features);
    }
    mergeParts(countries, neighbours);   // Greenland belongs to Denmark, etc. (see PART_OF)
    globe.setMap(countries, layers);
    input.setData(countries, buildLookup(countries));

    modes = {
      ...createFindModes({ countries, neighbours, globe, input, onChange: updateLevels }),   // find + online
      all: createAllMode({ countries, globe, input, onChange: updateLevels })
    };
    setLoading(null);
    for (const tab of document.querySelectorAll('[data-mode]')) tab.disabled = false;

    // Opened from an invite link (…#join-ABCDE)? Go to the join form with the code filled in.
    const invite = /^#join-([A-Za-z0-9]{5})$/.exec(location.hash);
    if (invite) {
      history.replaceState(null, '', location.pathname + location.search);
      switchMode('online');
      modes.online.openInvite(invite[1]);
    } else switchMode(['find', 'all'].includes(loadMode()) ? loadMode() : 'find');
  } catch (err) {
    console.error(err);
    setLoading('The world map could not load. Check your connection and reload the page.');
  }
}

init();
