// Statistics and preferences in localStorage. Every call is safe when storage is unavailable.
import { STORAGE_KEYS } from './config.js';

function read(key, fallback) {
  try { const v = localStorage.getItem(key); return v == null ? fallback : JSON.parse(v); } catch (e) { return fallback; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private mode, sandbox... */ }
}

/** @returns {{played: number, won: number, tries: number}} tries = total guesses in won games */
export const loadStats = () => ({ played: 0, won: 0, tries: 0, ...read(STORAGE_KEYS.stats, {}) });

/** Records a finished game and returns the updated stats. */
export function recordGame(stats, { won, guesses }) {
  const next = { ...stats, played: stats.played + 1 };
  if (won) { next.won += 1; next.tries += guesses; }
  write(STORAGE_KEYS.stats, next);
  return next;
}

export const loadIncludeSmall = () => read(STORAGE_KEYS.includeSmall, true);
export const saveIncludeSmall = value => write(STORAGE_KEYS.includeSmall, value);

export const loadPlayerName = () => read(STORAGE_KEYS.playerName, '');
export const savePlayerName = value => write(STORAGE_KEYS.playerName, value);

/** "Name them all" records: most countries named, completed runs and the fastest complete run. */
export const loadAllBest = () => ({ bestCount: 0, completed: 0, bestTimeMs: null, ...read(STORAGE_KEYS.allBest, {}) });

export function recordAllRun(best, { count, complete, timeMs }) {
  const next = { ...best, bestCount: Math.max(best.bestCount, count) };
  if (complete) {
    next.completed += 1;
    next.bestTimeMs = best.bestTimeMs == null ? timeMs : Math.min(best.bestTimeMs, timeMs);
  }
  write(STORAGE_KEYS.allBest, next);
  return next;
}

export const loadMode = () => read(STORAGE_KEYS.mode, 'find');
export const saveMode = mode => write(STORAGE_KEYS.mode, mode);

export const loadDifficulty = () => read(STORAGE_KEYS.difficulty, 'easy');
export const saveDifficulty = value => write(STORAGE_KEYS.difficulty, value);
