// The shared country input. In modes with autoAccept (Name them all), typing an exact country name
// accepts it at once, no Enter needed (so typing "Nigeria" enters Niger first; once Niger is taken,
// keep typing to reach Nigeria). Otherwise Enter submits, picking the highlighted suggestion if any.
//
// The active game mode decides what is allowed. A mode object provides:
//   autoAccept: boolean             accept an exact name without Enter
//   canAccept(index): boolean       may this country be entered now?
//   accept(index)                   enter it
//   blocked(index, viaEnter)        an exact name that can't be entered (already guessed...)
//   unknown(text)                   Enter on text that isn't a country
//   excluded(): Set<number>         countries to leave out of the suggestions
// Whether suggestions show at all depends on the difficulty (showSuggestions, see main.js).
//   typing()                        called on every keystroke (e.g. to start a clock)
import { normalize, suggestCountries } from './countries.js';
import { $, escapeHtml } from './ui.js';

export function createInput({ getMode, showSuggestions = () => true }) {
  const input = $('guess'), sugg = $('sugg');
  let countries = [], lookup = new Map(), items = [], active = -1;

  function renderSuggestions() {
    sugg.innerHTML = items.map((c, k) => `<li role="option" id="opt${k}" data-i="${c.index}" aria-selected="${k === active}">${escapeHtml(c.name)}</li>`).join('');
    sugg.hidden = !items.length;
    input.setAttribute('aria-expanded', String(!!items.length));
    if (active >= 0 && items.length) { input.setAttribute('aria-activedescendant', 'opt' + active); $('opt' + active).scrollIntoView({ block: 'nearest' }); }
    else input.removeAttribute('aria-activedescendant');
  }
  const closeSuggestions = () => { items = []; active = -1; renderSuggestions(); };

  function accept(index) {
    input.value = '';
    closeSuggestions();
    getMode().accept(index);
  }

  input.addEventListener('input', () => {
    const mode = getMode();
    if (!mode) return;
    mode.typing();
    const q = normalize(input.value);
    items = showSuggestions() && q ? suggestCountries(countries, input.value, mode.excluded()) : [];
    active = items.length ? 0 : -1;
    renderSuggestions();
    if (!q || !mode.autoAccept) return;

    const index = lookup.get(q);
    if (index == null) return;
    if (!mode.canAccept(index)) { mode.blocked(index, false); return; }
    accept(index);
  });

  input.addEventListener('keydown', e => {
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && items.length) {
      e.preventDefault();
      active = (active + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      renderSuggestions();
    } else if (e.key === 'Escape') closeSuggestions();
  });
  let blurTimer = 0;
  input.addEventListener('blur', () => { blurTimer = setTimeout(closeSuggestions, 150); });
  input.addEventListener('focus', () => clearTimeout(blurTimer));
  sugg.addEventListener('mousedown', e => e.preventDefault());   // keep focus in the input
  sugg.addEventListener('click', e => {
    const li = e.target.closest('li[data-i]');
    if (li && getMode().canAccept(+li.dataset.i)) accept(+li.dataset.i);
  });

  $('form').addEventListener('submit', e => {
    e.preventDefault();
    const mode = getMode(), text = input.value.trim();
    if (!mode || !text) return;
    let index = lookup.get(normalize(text));
    if (index == null && active >= 0 && items[active]) index = items[active].index;
    if (index == null) mode.unknown(text);
    else if (mode.canAccept(index)) accept(index);
    else mode.blocked(index, true);
  });

  return {
    setData(c, l) { countries = c; lookup = l; },
    clear() { input.value = ''; closeSuggestions(); },
    setEnabled(on) { input.disabled = !on; $('go').disabled = !on; if (!on) this.clear(); },
    focus() { if (matchMedia('(hover: hover)').matches) input.focus({ preventScroll: true }); },
    /** label: text above the field; button: show the Guess button */
    configure({ label, button }) {
      $('askLabel').textContent = label;
      $('go').hidden = !button;
      this.clear();
    }
  };
}
