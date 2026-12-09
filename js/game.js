// Game rules and state. No DOM or drawing here, so it is easy to test or extend
// (daily puzzle, hints, a guess limit, multiplayer...).
import { borderDistanceKm } from './geo.js';
import { heatColor } from './colors.js';
import { GLOBE, SMALL_COUNTRY_KM2 } from './config.js';

/**
 * @typedef {Object} Guess
 * @property {number} index        country index
 * @property {number} distanceKm   0 for neighbours and for the secret country itself
 * @property {boolean} neighbour   shares a border with the secret country
 * @property {boolean} correct     is the secret country
 * @property {number} order        1 for the first guess, 2 for the second...
 * @property {string} color
 */

export class Game {
  /**
   * @param {Object} opts
   * @param {import('./countries.js').Country[]} opts.countries
   * @param {Set<number>[]} opts.neighbours  neighbours[i] = indexes that share a border with country i
   * @param {() => number} [opts.random]     swap in a seeded random for a daily puzzle
   */
  constructor({ countries, neighbours, random = Math.random }) {
    this.countries = countries;
    this.neighbours = neighbours;
    this.random = random;
    this.target = null;
    this.guesses = [];
    this.status = 'idle';   // 'idle' | 'playing' | 'won' | 'gave-up'
  }

  /** Chooses a random secret country (never the same as the current one). */
  pickTarget({ includeSmall = true } = {}) {
    const pool = this.countries.filter(c => c.sovereign && (includeSmall || c.areaKm2 >= SMALL_COUNTRY_KM2));
    let pick;
    do { pick = pool[Math.floor(this.random() * pool.length)].index; }
    while (pool.length > 1 && pick === this.target);
    return pick;
  }

  /** Starts a round with a random country, or with `target` (e.g. one chosen by the other player). */
  start({ includeSmall = true, target = null } = {}) {
    this.target = target ?? this.pickTarget({ includeSmall });
    this.guesses = [];
    this.status = 'playing';
  }

  get isOver() { return this.status === 'won' || this.status === 'gave-up'; }

  distanceKm(a, b) {
    return borderDistanceKm(this.countries[a].shape, this.countries[b].shape, a === b || this.neighbours[a].has(b));
  }

  /**
   * Plays a guess.
   * @returns {{type: 'over'|'duplicate'|'found'|'miss', guess?: Guess, closer?: boolean}}
   *   closer = this guess beats every earlier guess.
   */
  guess(index) {
    if (this.status !== 'playing') return { type: 'over' };
    if (this.countries[index].partOf != null) return { type: 'part', owner: this.countries[index].partOf };
    const existing = this.guesses.find(g => g.index === index);
    if (existing) return { type: 'duplicate', guess: existing };

    const correct = index === this.target;
    const distanceKm = correct ? 0 : this.distanceKm(index, this.target);
    const neighbour = !correct && this.neighbours[index].has(this.target);
    const previousBest = this.guesses.length ? Math.min(...this.guesses.map(g => g.distanceKm)) : Infinity;
    const guess = { index, distanceKm, neighbour, correct, order: this.guesses.length + 1, color: correct ? GLOBE.found : heatColor(distanceKm) };
    this.guesses.push(guess);
    if (correct) this.status = 'won';
    return { type: correct ? 'found' : 'miss', guess, closer: this.guesses.length > 1 && distanceKm < previousBest };
  }

  giveUp() { if (this.status === 'playing') this.status = 'gave-up'; }

  /** Guesses from closest to furthest; the correct country always comes first. */
  get sortedGuesses() {
    const rank = g => (g.correct ? -1 : g.distanceKm);
    return [...this.guesses].sort((a, b) => rank(a) - rank(b) || a.order - b.order);
  }

  get closest() { return this.sortedGuesses[0] || null; }

  /** [countryIndex, colour] pairs to paint on the globe (the answer is added once the game is over). */
  marks() {
    const m = this.guesses.map(g => [g.index, g.color]);
    if (this.isOver && !this.guesses.some(g => g.correct)) m.push([this.target, GLOBE.found]);
    return m;
  }

  guessedIndexes() { return new Set(this.guesses.map(g => g.index)); }
}
