// The shared country input. Typing an exact country name accepts it at once, no Enter needed.
// If that name is also the start of another country (Niger -> Nigeria, Guinea -> Guinea-Bissau)
// it waits a moment, so you can keep typing. Enter still works and picks the highlighted suggestion.
//
// The active game mode decides what is allowed. A mode object provides:
//   suggestions: boolean            show a suggestion list while typing
//   canAccept(index): boolean       may this country be entered now?
//   accept(index)                   enter it
//   blocked(index, viaEnter)        an exact name that can't be entered (already guessed...)
//   unknown(text)                   Enter on text that isn't a country
//   excluded(): Set<number>         countries to leave out of the suggestions
//   typing()                        called on every keystroke (e.g. to start a clock)
import { normalize, suggestCountries } from './countries.js';
import { AMBIGUOUS_NAME_DELAY_MS } from './config.js';
import { $, escapeHtml } from './ui.js';

export function createInput({ getMode }) {
  const input = $('guess'), sugg = $('sugg');
  let countries = [], lookup = new Map(), items = [], active = -1, timer = 0;

  function renderSuggestions() {
    sugg.innerHTML = items.map((c, k) => `<li role="option" id="opt${k}" data-i="${c.index}" aria-selected="${k === active}">${escapeHtml(c.name)}</li>`).join('');
    sugg.hidden = !items.length;
    input.setAttribute('aria-expanded', String(!!items.length));
    if (active >= 0 && items.length) { input.setAttribute('aria-activedescendant', 'opt' + active); $('opt' + active).scrollIntoView({ block: 'nearest' }); }
    else input.removeAttribute('aria-activedescendant');
  }
  const closeSuggestions = () => { items = []; active = -1; renderSuggestions(); };

  function accept(index) {
    clearTimeout(timer);
    input.value = '';
    closeSuggestions();
    getMode().accept(index);
  }

  /** Is `q` the start of a longer name of another country that could still be entered? */
  function startsAnotherName(q, index, mode) {
    return countries.some(c => c.index !== index && mode.canAccept(c.index) && c.keys.some(k => k.length > q.length && k.startsWith(q)));
  }

  input.addEventListener('input', () => {
    clearTimeout(timer);
    const mode = getMode();
    if (!mode) return;
    mode.typing();
    const q = normalize(input.value);
    items = mode.suggestions && q ? suggestCountries(countries, input.value, mode.excluded()) : [];
    active = items.length ? 0 : -1;
    renderSuggestions();
    if (!q) return;

    const index = lookup.get(q);
    if (index == null) return;
    if (!mode.canAccept(index)) { mode.blocked(index, false); return; }
    if (startsAnotherName(q, index, mode)) timer = setTimeout(() => accept(index), AMBIGUOUS_NAME_DELAY_MS);
    else accept(index);
  });

  input.addEventListener('keydown', e => {
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && items.length) {
      e.preventDefault();
      active = (active + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      renderSuggestions();
    } else if (e.key === 'Escape') closeSuggestions();
  });
  input.addEventListener('blur', () => setTimeout(closeSuggestions, 150));
  sugg.addEventListener('mousedown', e => e.preventDefault());   // keep focus in the input
  sugg.addEventListener('click', e => {
    const li = e.target.closest('li[data-i]');
    if (li && getMode().canAccept(+li.dataset.i)) accept(+li.dataset.i);
  });

  $('form').addEventListener('submit', e => {
    e.preventDefault();
    clearTimeout(timer);
    const mode = getMode(), text = input.value.trim();
    if (!mode || !text) return;
    let index = lookup.get(normalize(text));
    if (index == null && mode.suggestions && active >= 0 && items[active]) index = items[active].index;
    if (index == null) mode.unknown(text);
    else if (mode.canAccept(index)) accept(index);
    else mode.blocked(index, true);
  });

  return {
    setData(c, l) { countries = c; lookup = l; },
    clear() { clearTimeout(timer); input.value = ''; closeSuggestions(); },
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
