// Turns map features into country objects (names, aliases, shape) and handles name search.
import { ISO_NUMERIC, SOVEREIGN, NAME_OVERRIDES, ALIASES, CUSTOM_NAMES, CONTINENTS, PART_OF } from './data/countries-data.js';
import { toUnitVectors, anchorOf, areaKm2, polygonsOf } from './geo.js';

const ISO_MAP = Object.fromEntries(ISO_NUMERIC.match(/.{5}/g).map(s => [s.slice(0, 3), s.slice(3)]));

export const CONTINENT_NAMES = Object.keys(CONTINENTS);
const CONTINENT_OF = {};
for (const [name, codes] of Object.entries(CONTINENTS)) for (const code of codes.split(' ')) CONTINENT_OF[code] = name;

/** Lowercase, strip accents and punctuation: "Côte d’Ivoire" -> "cote d ivoire". */
export const normalize = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/ø/g, 'o').replace(/æ/g, 'ae').replace(/œ/g, 'oe').replace(/ß/g, 'ss')
  .replace(/[^a-z0-9]+/g, ' ').trim();

const displayNames = lang => { try { return new Intl.DisplayNames([lang], { type: 'region', fallback: 'none' }); } catch (e) { return null; } };
// English is the display language; Dutch names are accepted as extra aliases.
const NAMES_EN = displayNames('en'), NAMES_NL = displayNames('nl');
const regionName = (dn, code) => { try { return dn ? dn.of(code) : undefined; } catch (e) { return undefined; } };

/**
 * @typedef {Object} Country
 * @property {number} index      position in the map's feature list
 * @property {Object} feature    detailed GeoJSON feature
 * @property {string} name       display name
 * @property {string|null} code  ISO 3166 alpha-2 code
 * @property {string[]} keys     normalized names and aliases; keys[0] is the display name
 * @property {boolean} sovereign can be the secret country
 * @property {string|null} continent  only for sovereign states
 * @property {number} areaKm2
 * @property {[number, number]} anchor  [lon, lat] to centre the globe on
 * @property {Object} shape      unit vectors used for distances (see geo.js)
 * @property {number} [partOf]   index of the country this area belongs to (Greenland -> Denmark)
 * @property {number[]} [parts]  indexes of the areas that belong to this country
 * @property {Object} [light]    light GeoJSON feature (may be missing for small countries)
 */

/** Builds Country objects from the detailed map features. */
export function buildCountries(features) {
  const used = new Set();
  return features.map((feature, index) => {
    const mapName = feature.properties.name, custom = CUSTOM_NAMES[mapName];
    let code = custom ? null : (feature.id != null ? ISO_MAP[feature.id] : (mapName === 'Kosovo' ? 'XK' : null));
    if (code && used.has(code)) code = null;   // e.g. Ashmore and Cartier shares Australia's id
    if (code) used.add(code);

    const name = custom ? custom[0] : (code && (NAME_OVERRIDES[code] || regionName(NAMES_EN, code))) || mapName;
    const names = [name, mapName];
    if (code) {
      names.push(regionName(NAMES_EN, code), regionName(NAMES_NL, code));
      if (ALIASES[code]) names.push(...ALIASES[code].split('|'));
    }
    if (custom && custom[1]) names.push(...custom[1].split('|'));
    const paren = /^(.*?)\s*\((.*)\)$/.exec(name);
    if (paren) names.push(paren[1], paren[2]);

    return {
      index, feature, name, code,
      keys: [...new Set(names.filter(Boolean).map(normalize))].filter(Boolean),
      sovereign: SOVEREIGN.has(code),
      continent: CONTINENT_OF[code] || null,
      areaKm2: areaKm2(feature),
      anchor: anchorOf(feature),
      shape: toUnitVectors(feature)
    };
  });
}

/** Adds the light (110m) feature to each country, matched by map name. */
export function attachLightFeatures(countries, lightFeatures) {
  const byName = new Map(lightFeatures.map(f => [f.properties.name, f]));
  for (const c of countries) c.light = byName.get(c.feature.properties.name);
}

export const joinShapes = (a, b) => ({
  ...a, geometry: { type: 'MultiPolygon', coordinates: [...polygonsOf(a), ...polygonsOf(b)] }
});

/**
 * Folds areas listed in PART_OF into their country (Greenland into Denmark...): the country's
 * shape, area and neighbours grow; the area keeps its own name so typing it can say where it belongs.
 * Call after attachLightFeatures().
 */
export function mergeParts(countries, neighbours) {
  const byCode = new Map(countries.filter(c => c.code).map(c => [c.code, c]));
  for (const part of countries) {
    const owner = byCode.get(PART_OF[part.feature.properties.name]);
    if (!owner || owner === part) continue;
    owner.feature = joinShapes(owner.feature, part.feature);
    if (owner.light || part.light) owner.light = joinShapes(owner.light || owner.feature, part.light || part.feature);
    (owner.parts = owner.parts || []).push(part.index);
    owner.shape = toUnitVectors(owner.feature);
    owner.areaKm2 += part.areaKm2;   // anchor stays on the main country
    part.partOf = owner.index;
    for (const n of neighbours[part.index]) {
      if (n === owner.index) continue;
      neighbours[owner.index].add(n);
      neighbours[n].add(owner.index);
    }
  }
}

/** Map of every normalized name/alias -> country index. Display names win over aliases. */
export function buildLookup(countries) {
  const lookup = new Map();
  for (const c of countries) if (!lookup.has(c.keys[0])) lookup.set(c.keys[0], c.index);
  for (const c of countries) for (const k of c.keys) if (!lookup.has(k)) lookup.set(k, c.index);
  return lookup;
}

/** Exact match on any name or alias, or undefined. */
export const findCountry = (lookup, text) => lookup.get(normalize(text));

/** Up to `limit` countries matching what the player typed, best matches first. */
export function suggestCountries(countries, query, exclude = new Set(), limit = 8) {
  const q = normalize(query);
  if (!q) return [];
  const out = [];
  for (const c of countries) {
    if (exclude.has(c.index) || c.partOf != null) continue;
    let rank = 9;
    for (const k of c.keys) {
      if (k.startsWith(q)) rank = Math.min(rank, k === c.keys[0] ? 0 : 1);   // name starts with it
      else if (k.includes(' ' + q)) rank = Math.min(rank, 2);              // a word starts with it
      else if (q.length > 2 && k.includes(q)) rank = Math.min(rank, 3);    // somewhere inside
    }
    if (rank < 9) out.push([rank, c]);
  }
  out.sort((a, b) => a[0] - b[0] || a[1].name.localeCompare(b[1].name, 'en'));
  return out.slice(0, limit).map(x => x[1]);
}
