// Small shared helpers for the page: element lookup, formatting, the message line and the tooltip.

export const $ = id => document.getElementById(id);

const nf = new Intl.NumberFormat('en-US');
export const formatKm = km => nf.format(km >= 100 ? Math.round(km / 10) * 10 : Math.round(km)) + ' km';

/** 75_000 -> "1:15", 3_725_000 -> "1:02:05" */
export function formatTime(ms) {
  const s = Math.floor(ms / 1000), m = Math.floor(s / 60), h = Math.floor(m / 60);
  const two = n => String(n).padStart(2, '0');
  return h ? `${h}:${two(m % 60)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}

export const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** plural(1, 'guess', 'guesses') -> "1 guess" */
export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

/** The line under the input. kind: '' | 'good' | 'err' */
export function message(text, kind = '') {
  const m = $('msg');
  m.textContent = text;
  m.className = 'msg ' + kind;
}

export function setLoading(text) {
  const l = $('loading');
  l.hidden = !text;
  if (text) l.textContent = text;
}

/** Tooltip on the globe; pass null text to hide it. */
export function showTip(text, x, y) {
  const tip = $('tip'), stage = $('stage');
  if (!text) { tip.hidden = true; return; }
  tip.textContent = text;
  tip.hidden = false;
  tip.style.left = Math.max(8, Math.min(x + 14, stage.clientWidth - tip.offsetWidth - 8)) + 'px';
  tip.style.top = Math.max(8, y - 40) + 'px';
}

/** Header statistics: [[value, label], ...] */
export function renderStats(items) {
  $('stats').innerHTML = items.map(([value, label]) => `<div><b>${escapeHtml(value)}</b>${escapeHtml(label)}</div>`).join('');
}
