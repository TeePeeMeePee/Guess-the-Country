// Everything in the side panel and header: input with suggestions, messages, guess list, stats.
// The UI never changes game state itself; it calls the handlers passed in from main.js.

const $ = id => document.getElementById(id);
const nf = new Intl.NumberFormat('en-US');

export const formatKm = km => nf.format(km >= 100 ? Math.round(km / 10) * 10 : Math.round(km)) + ' km';
export const guessLabel = g => (g.correct ? 'found!' : g.neighbour ? 'neighbour' : formatKm(g.distanceKm));
export const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 'es'}`;   // guess -> guesses

/**
 * @param {Object} h handlers
 * @param {(text: string) => Array<{index: number, name: string}>} h.suggest
 * @param {(text: string, suggestedIndex: number|null) => void} h.onSubmit
 * @param {(index: number) => void} h.onPick          a suggestion was clicked
 * @param {(index: number) => void} h.onSelectGuess   a guess in the list was clicked
 * @param {() => void} h.onGiveUp
 * @param {() => void} h.onNewGame
 * @param {(include: boolean) => void} h.onToggleSmall
 */
export function createUI(h) {
  const input = $('guess'), sugg = $('sugg'), list = $('list'), tip = $('tip'), stage = $('stage');
  let items = [], active = -1;

  // ---------- suggestions (combobox) ----------
  function renderSuggestions() {
    sugg.innerHTML = items.map((c, k) => `<li role="option" id="opt${k}" data-i="${c.index}" aria-selected="${k === active}">${escapeHtml(c.name)}</li>`).join('');
    sugg.hidden = !items.length;
    input.setAttribute('aria-expanded', String(!!items.length));
    if (active >= 0 && items.length) { input.setAttribute('aria-activedescendant', 'opt' + active); $('opt' + active).scrollIntoView({ block: 'nearest' }); }
    else input.removeAttribute('aria-activedescendant');
  }
  const closeSuggestions = () => { items = []; active = -1; renderSuggestions(); };

  input.addEventListener('input', () => { items = h.suggest(input.value); active = items.length ? 0 : -1; renderSuggestions(); });
  input.addEventListener('keydown', e => {
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && items.length) {
      e.preventDefault();
      active = (active + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      renderSuggestions();
    } else if (e.key === 'Escape') closeSuggestions();
  });
  input.addEventListener('blur', () => setTimeout(closeSuggestions, 150));
  sugg.addEventListener('mousedown', e => e.preventDefault());   // keep focus in the input
  sugg.addEventListener('click', e => { const li = e.target.closest('li[data-i]'); if (li) h.onPick(+li.dataset.i); });
  $('form').addEventListener('submit', e => {
    e.preventDefault();
    const text = input.value.trim();
    if (text) h.onSubmit(text, active >= 0 && items[active] ? items[active].index : null);
  });

  // ---------- buttons ----------
  list.addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (b) h.onSelectGuess(+b.dataset.i); });
  $('giveUp').onclick = () => h.onGiveUp();
  $('newGame').onclick = () => h.onNewGame();
  $('again').onclick = () => h.onNewGame();
  $('zIn').onclick = () => h.onZoom(1.45);
  $('zOut').onclick = () => h.onZoom(1 / 1.45);
  $('small').onchange = e => h.onToggleSmall(e.target.checked);

  return {
    clearInput() { input.value = ''; closeSuggestions(); },

    message(text, kind = '') { const m = $('msg'); m.textContent = text; m.className = 'msg ' + kind; },

    setLoading(text) { const l = $('loading'); l.hidden = !text; if (text) l.textContent = text; },

    setIncludeSmall(value) { $('small').checked = value; },

    /** Enables or disables the controls for an active game. */
    setPlaying(playing) {
      input.disabled = !playing; $('go').disabled = !playing; $('giveUp').disabled = !playing;
      $('newGame').disabled = false;
      if (playing) $('win').hidden = true;
      if (playing && matchMedia('(hover: hover)').matches) input.focus({ preventScroll: true });
    },

    /** Guess list plus the "closest guess" box. */
    renderGuesses(sorted, countries, highlight) {
      $('count').textContent = sorted.length;
      list.innerHTML = sorted.length
        ? sorted.map(g => `<li><button type="button" data-i="${g.index}" class="${g.index === highlight ? 'cur' : ''}" title="Guess ${g.order}"><span class="sw" style="background:${g.color}"></span><span class="nm">${escapeHtml(countries[g.index].name)}</span><span class="km">${guessLabel(g)}</span></button></li>`).join('')
        : '<li class="empty">No guesses yet. Tip: start with a big country in the middle of a continent.</li>';
      const best = sorted[0];
      $('bestSw').style.background = best ? best.color : '';
      $('bestKm').textContent = best ? (best.correct ? 'Found it' : best.neighbour ? 'Neighbour' : formatKm(best.distanceKm)) : '–';
      $('bestName').textContent = best ? countries[best.index].name : 'No guesses yet';
    },

    /** Solo result box. */
    showResult({ won, guesses, answer }) {
      this.showResultMessage(won
        ? `Found it! The secret country was <b>${escapeHtml(answer)}</b>. It took you ${plural(guesses, 'guess')}.`
        : `You gave up after ${plural(guesses, 'guess')}. The secret country was <b>${escapeHtml(answer)}</b>.`, won);
    },

    /** Result box with your own text. `html` must already be escaped (use escapeHtml). */
    showResultMessage(html, good) {
      const box = $('win');
      box.hidden = false;
      box.className = 'win ' + (good ? 'ok' : 'lost');
      $('winText').innerHTML = html;
      $('again').focus({ preventScroll: true });
    },

    setAgainLabel(text) { $('again').textContent = text; $('again').disabled = false; },
    setAgainDisabled(disabled) { $('again').disabled = disabled; },

    renderStats({ played, won, tries }) {
      $('sPlayed').textContent = played;
      $('sWon').textContent = won;
      $('sAvg').textContent = won ? (tries / won).toFixed(1) : '–';
    },

    /** Tooltip on the globe; pass null text to hide it. */
    showTip(text, x, y) {
      if (!text) { tip.hidden = true; return; }
      tip.textContent = text;
      tip.hidden = false;
      tip.style.left = Math.max(8, Math.min(x + 14, stage.clientWidth - tip.offsetWidth - 8)) + 'px';
      tip.style.top = Math.max(8, y - 40) + 'px';
    }
  };
}
