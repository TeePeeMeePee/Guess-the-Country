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
  land: '#a9b5c2',
  found: '#1fb57f',
  borders: 'rgba(255,255,255,.85)',
  graticule: 'rgba(255,255,255,.55)',
  highlight: '#14213d',
  sea: ['#e3f2fb', '#b2d6ee', '#7fb0d6'],
  glow: 'rgba(120,170,230,',
  rim: 'rgba(60,100,150,.45)',
  startRotation: [-12, -28, 0],
  spinSpeed: 0.008,          // degrees per millisecond while idle-spinning
  minZoom: 0.7,
  maxZoom: 16,
  tinyMarkerPx: 6            // countries smaller than this on screen get a ring marker
};

// "Name them all" colours: named countries, missed ones (after giving up) and the "show missing" dots.
export const ALL_MODE = { found: '#1fb57f', missed: '#e4572e', dot: '#e4572e' };

// Header colour of each continent column in "Name them all".
export const CONTINENT_COLORS = {
  Europe: '#0000cc', Asia: '#cc0000', Africa: '#990099',
  'North America': '#ff9900', 'South America': '#009900', Oceania: '#0e7490'
};

// Typing an exact country name accepts it without Enter. If that name is also the start of another
// country (Niger -> Nigeria), it waits this long for more typing first.
export const AMBIGUOUS_NAME_DELAY_MS = 650;

export const STORAGE_KEYS = { stats: 'rhl-stats', includeSmall: 'rhl-small', playerName: 'rhl-name', allBest: 'rhl-all-best', mode: 'rhl-mode' };

