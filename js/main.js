// Entry point: loads the map, creates the globe, the input and the two game modes,
// and switches between the modes.
//
// A game mode (find-mode.js, all-mode.js) is an object with activate()/deactivate(), what to
// draw on the globe (marks, highlight, dots, tooltip) and what to do with typed countries
// (see input.js). To add a third mode, make another such object and a tab in index.html.
import { DATA_URL_DETAILED, DATA_URL_LIGHT } from './config.js';
import { buildCountries, attachLightFeatures, mergeParts, buildLookup } from './countries.js';
import { Globe } from './globe.js';
import { createInput } from './input.js';
import { createFindMode } from './find-mode.js';
import { createAllMode } from './all-mode.js';
import { $, setLoading, showTip } from './ui.js';
import { loadMode, saveMode } from './storage.js';

let modes = {}, current = null;

const globe = new Globe($('globe'), {
  getMarks: () => (current ? current.marks() : []),
  getHighlight: () => (current ? current.highlight() : null),
  getDots: () => (current ? current.dots() : []),
  onPoint: (index, x, y) => showTip(index == null || !current ? null : current.tooltip(index), x, y)
});

const input = createInput({ getMode: () => current });
input.setEnabled(false);

$('zIn').onclick = () => globe.zoomBy(1.45);
$('zOut').onclick = () => globe.zoomBy(1 / 1.45);

function switchMode(id) {
  if (!modes[id] || current === modes[id]) return;
  if (current) current.deactivate();
  current = modes[id];
  for (const tab of document.querySelectorAll('[data-mode]')) tab.setAttribute('aria-selected', String(tab.dataset.mode === id));
  $('modeIntro').textContent = current.intro;
  document.body.dataset.mode = id;
  saveMode(id);
  current.activate();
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
      // While playing online, the other mode is locked.
      find: createFindMode({ countries, neighbours, globe, input, onOnlineChange: busy => { $('tabAll').disabled = busy; } }),
      all: createAllMode({ countries, globe, input })
    };
    setLoading(null);
    for (const tab of document.querySelectorAll('[data-mode]')) tab.disabled = false;

    // Opened from an invite link (…#join-ABCDE)? Go to the join form with the code filled in.
    const invite = /^#join-([A-Za-z0-9]{5})$/.exec(location.hash);
    if (invite) {
      history.replaceState(null, '', location.pathname + location.search);
      switchMode('find');
      modes.find.openInvite(invite[1]);
    } else switchMode(modes[loadMode()] ? loadMode() : 'find');
  } catch (err) {
    console.error(err);
    setLoading('The world map could not load. Check your connection and reload the page.');
  }
}

init();
