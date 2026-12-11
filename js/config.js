// Central settings. Tweak numbers and colours here instead of hunting through the code.

// World map data (Natural Earth via the world-atlas package), loaded as ES modules from jsDelivr.
// 50m = detailed map (used when the globe is still), 110m = light map (used while it moves).
export const DATA_URL_DETAILED = 'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json/+esm';
export const DATA_URL_LIGHT = 'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-110m.json/+esm';

export const EARTH_RADIUS_KM = 6371;

// Distance at which a guess is drawn in the palest yellow.
export const HEAT_MAX_KM = 13000;
// Lower = colour changes faster near the target.
export const HEAT_CURVE = 0.55;
// Far (yellow) to close (dark red).
export const HEAT_COLORS = ['#ffe680', '#ffcc33', '#ffa630', '#f4622a', '#d42a2a', '#8e0f1c'];

// Countries smaller than this are skipped as the secret country when "small countries" is off.
export const SMALL_COUNTRY_KM2 = 20000;

export const GLOBE = {
  land: '#8e8984',
  found: '#2a9d6f',
  borders: 'rgba(255,255,255,.9)',
  graticule: 'rgba(150,80,50,.13)',
  highlight: '#3d1f14',
  sea: ['#fffaf6', '#fde6d5', '#f2c19e'],
  glow: 'rgba(255,255,255,',
  rim: 'rgba(150,80,50,.35)',
  shade: 'rgba(140,60,30,.22)',   // darker edge that makes it look round
  startRotation: [-12, -28, 0],
  spinSpeed: 0.008,          // degrees per millisecond while idle-spinning
  minZoom: 0.7,
  maxZoom: 16,
  size: 0.92,                // globe diameter as a share of the globe box (1 = touching the edges)
  tinyMarkerPx: 6            // countries smaller than this on screen get a ring marker
};

// "Name them all" colours: named countries, missed ones (after giving up) and the "show missing" dots.
export const ALL_MODE = { found: '#2a9d6f', missed: '#d9481c', dot: '#d9481c' };

// Header colour of each continent column in "Name them all".
export const CONTINENT_COLORS = {
  Europe: '#0000cc', Asia: '#cc0000', Africa: '#990099',
  'North America': '#ff9900', 'South America': '#009900', Oceania: '#0e7490'
};

// Difficulty levels (for every mode). suggestions: list of names while typing; borders: country lines on the globe.
export const DIFFICULTY = {
  easy: { label: 'Easy', suggestions: true, borders: true, note: 'Country names are suggested while you type.' },
  medium: { label: 'Medium', suggestions: false, borders: true, note: 'No suggestions: you need to know the names.' },
  hard: { label: 'Hard', suggestions: false, borders: false, note: 'No suggestions and no borders on the globe.' }
};

export const STORAGE_KEYS = { stats: 'rhl-stats', includeSmall: 'rhl-small', playerName: 'rhl-name', allBest: 'rhl-all-best', mode: 'rhl-mode', difficulty: 'rhl-difficulty' };

