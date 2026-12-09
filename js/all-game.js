// Rules and state for "Name them all": name every sovereign country as fast as you can.
// No DOM here.
import { CONTINENT_NAMES } from './countries.js';
import { ALL_MODE } from './config.js';

const byName = (a, b) => a.name.localeCompare(b.name, 'en');

export class AllCountriesGame {
  /** @param {import('./countries.js').Country[]} countries */
  constructor(countries) {
    this.countries = countries;
    this.pool = countries.filter(c => c.sovereign && c.continent);
    this.inPool = new Set(this.pool.map(c => c.index));
    this.start();
  }

  /** Clears everything; the clock starts with the first keystroke (see begin()). */
  start() {
    this.found = new Set();
    this.status = 'ready';   // 'ready' | 'playing' | 'won' | 'gave-up'
    this.elapsedBefore = 0;
    this.runningSince = null;
  }

  get total() { return this.pool.length; }
  get count() { return this.found.size; }
  get isOver() { return this.status === 'won' || this.status === 'gave-up'; }

  // ---------- clock ----------
  begin() { if (this.status === 'ready') { this.status = 'playing'; this.runningSince = performance.now(); } }
  pause() { if (this.runningSince != null) { this.elapsedBefore += performance.now() - this.runningSince; this.runningSince = null; } }
  resume() { if (this.status === 'playing' && this.runningSince == null) this.runningSince = performance.now(); }
  get elapsedMs() { return this.elapsedBefore + (this.runningSince != null ? performance.now() - this.runningSince : 0); }

  // ---------- guessing ----------
  isInQuiz(index) { return this.inPool.has(index); }
  canAccept(index) { return !this.isOver && this.inPool.has(index) && !this.found.has(index); }

  /** @returns {{type: 'found'|'duplicate'|'not-in-quiz'|'over', complete?: boolean}} */
  guess(index) {
    if (this.isOver) return { type: 'over' };
    if (!this.inPool.has(index)) return { type: 'not-in-quiz' };
    if (this.found.has(index)) return { type: 'duplicate' };
    this.begin();
    this.found.add(index);
    if (this.found.size === this.total) { this.pause(); this.status = 'won'; }
    return { type: 'found', complete: this.status === 'won' };
  }

  giveUp() { if (!this.isOver) { this.pause(); this.status = 'gave-up'; } }

  // ---------- views ----------
  /** Per continent: all countries, found and missing countries, each alphabetical. */
  byContinent() {
    return CONTINENT_NAMES.map(name => {
      const all = this.pool.filter(c => c.continent === name).sort(byName);
      return {
        name,
        total: all.length,
        all,
        found: all.filter(c => this.found.has(c.index)).sort(byName),
        missing: all.filter(c => !this.found.has(c.index)).sort(byName)
      };
    });
  }

  /** [countryIndex, colour] pairs for the globe; missed countries show once the game is over. */
  marks() {
    const m = [...this.found].map(i => [i, ALL_MODE.found]);
    if (this.isOver) for (const c of this.pool) if (!this.found.has(c.index)) m.push([c.index, ALL_MODE.missed]);
    return m;
  }

  /** [lon, lat] of every country not named yet. */
  missingAnchors() { return this.pool.filter(c => !this.found.has(c.index)).map(c => c.anchor); }
}
