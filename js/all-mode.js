// Mode 2, "Name them all": type every country of the world as fast as you can.
// Shows a counter, a clock, progress per continent and a list per continent below the game.
// Rules live in all-game.js, this file is the screen.
import { AllCountriesGame } from './all-game.js';
import { $, escapeHtml, formatTime, message, renderStats, plural } from './ui.js';
import { loadAllBest, recordAllRun } from './storage.js';
import { CONTINENT_COLORS } from './config.js';

const slug = name => name.toLowerCase().replace(/[^a-z]+/g, '-');

export function createAllMode({ countries, globe, input, onChange = () => {} }) {
  const game = new AllCountriesGame(countries);
  let highlight = null, showDots = false, best = loadAllBest(), clock = 0, active = false;

  // Build the continent blocks once; render() only fills them.
  const groups = game.byContinent();
  $('contProgress').innerHTML = groups.map(g => `
    <li><button type="button" data-c="${slug(g.name)}" style="--c:${CONTINENT_COLORS[g.name] || '#14213d'}">
      <span class="cp-name">${escapeHtml(g.name)}</span><span class="cp-num" id="cpn-${slug(g.name)}"></span>
      <span class="cp-bar"><i id="cpb-${slug(g.name)}"></i></span>
    </button></li>`).join('');
  $('contLists').innerHTML = groups.map(g => `
    <section class="cont" id="cont-${slug(g.name)}" style="--c:${CONTINENT_COLORS[g.name] || '#14213d'}">
      <h3>${escapeHtml(g.name)} <span id="cn-${slug(g.name)}"></span></h3>
      <ol class="names" id="cl-${slug(g.name)}"></ol>
    </section>`).join('');
  $('allTotal').textContent = game.total;

  // ---------- drawing ----------
  function render() {
    const over = game.isOver;
    $('allCount').textContent = game.count;
    $('allBar').style.width = (100 * game.count / game.total) + '%';
    for (const g of game.byContinent()) {
      const id = slug(g.name), done = g.found.length;
      $('cpn-' + id).textContent = `${done} / ${g.total}`;
      $('cpb-' + id).style.width = (100 * done / g.total) + '%';
      $('cn-' + id).textContent = `${done} / ${g.total}`;
      // Every country has a fixed cell in alphabetical order; it stays empty until named.
      $('cl-' + id).innerHTML = g.all.map(c =>
        game.found.has(c.index) ? `<li><button type="button" data-i="${c.index}" class="${c.index === highlight ? 'cur' : ''}">${escapeHtml(c.name)}</button></li>`
        : over ? `<li class="missed"><button type="button" data-i="${c.index}">${escapeHtml(c.name)}</button></li>`
        : '<li class="slot" aria-hidden="true"></li>').join('');
    }
    $('dotsToggle').disabled = over;
    $('allGiveUp').disabled = over || game.status === 'ready';
    globe.requestDraw();
    onChange();
  }

  function showStats() {
    renderStats([
      [`${best.bestCount}`, 'best score'],
      [best.completed, 'completed'],
      [best.bestTimeMs == null ? '–' : formatTime(best.bestTimeMs), 'best time']
    ]);
  }

  function tick() { $('allTimer').textContent = formatTime(game.elapsedMs); }
  function startClock() { stopClock(); tick(); clock = setInterval(tick, 250); }
  function stopClock() { clearInterval(clock); clock = 0; tick(); }

  function finish() {
    stopClock();
    best = recordAllRun(best, { count: game.count, complete: game.status === 'won', timeMs: game.elapsedMs });
    showStats();
    input.setEnabled(false);
    const time = formatTime(game.elapsedMs);
    $('allResultText').innerHTML = game.status === 'won'
      ? `Brilliant! You named all ${game.total} countries in <b>${time}</b>.`
      : `You named <b>${game.count}</b> of ${game.total} countries in ${time}. The ones you missed are shown in red, on the globe and in the lists below.`;
    $('allResult').className = 'result ' + (game.status === 'won' ? 'ok' : 'lost');
    $('allResult').hidden = false;
    message('');
    render();
  }

  function restart() {
    game.start();
    highlight = null;
    $('allResult').hidden = true;
    input.setEnabled(true);
    input.focus();
    stopClock();
    message(`Type the name of any country. The clock starts with your first letter. No need to press Enter.`);
    render();
    globe.startSpin();
  }

  // ---------- buttons ----------
  $('dotsToggle').onchange = e => { showDots = e.target.checked; render(); };
  $('allGiveUp').onclick = () => { if (!game.isOver && game.status !== 'ready') { game.giveUp(); finish(); } };
  $('allRestart').onclick = restart;
  $('allAgain').onclick = restart;
  $('contProgress').addEventListener('click', e => {
    const b = e.target.closest('button[data-c]');
    if (b) $('cont-' + b.dataset.c).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  });
  $('contLists').addEventListener('click', e => {
    const b = e.target.closest('button[data-i]');
    if (!b) return;
    highlight = +b.dataset.i; render(); globe.flyTo(countries[highlight].anchor);
  });

  // ---------- the mode object used by main.js and input.js ----------
  return {
    id: 'all',
    foot: 'allFoot',
    levelLocked: () => game.status === 'playing',   // choose before your first letter, or after the run
    autoAccept: true,    // type as fast as you can, no Enter needed
    intro: `Name all ${game.total} countries of the world. Every country you name lights up on the globe and in the lists below.`,

    activate() {
      active = true;
      $('all-panel').hidden = false;
      $('continents').hidden = false;
      input.configure({ label: 'Type a country', button: false });
      showStats();
      if (game.isOver) { input.setEnabled(false); render(); return; }
      input.setEnabled(true);
      input.focus();
      game.resume();
      if (game.status === 'playing') { startClock(); message(''); }
      else { tick(); message(`Type the name of any country. The clock starts with your first letter. No need to press Enter.`); }
      render();
    },
    deactivate() {
      active = false;
      game.pause();
      clearInterval(clock); clock = 0;
      $('all-panel').hidden = true;
      $('continents').hidden = true;
    },

    marks: () => game.marks(),
    highlight: () => highlight,
    dots: () => (showDots && !game.isOver ? game.missingAnchors() : []),
    tooltip(index) {
      if (game.found.has(index)) return countries[index].name;
      if (game.isOver && game.isInQuiz(index)) return `${countries[index].name} · missed`;
      return null;
    },

    canAccept: index => game.canAccept(index),
    accept(index) {
      const result = game.guess(index);
      if (result.type !== 'found') return;
      highlight = index;
      if (!clock) startClock();
      const c = countries[index];
      message(`${c.name} ✓  ${plural(game.total - game.count, 'country', 'countries')} to go.`, 'good');
      if (result.complete) finish(); else render();
      globe.flyTo(c.anchor);
    },
    blocked(index, viaEnter) {
      const c = countries[index];
      if (game.found.has(index)) message(`You already named ${c.name}.`, viaEnter ? 'err' : '');
      else if (c.partOf != null) message(`${c.name} is part of ${countries[c.partOf].name}${game.found.has(c.partOf) ? ', which you already named' : ''}.`, viaEnter ? 'err' : '');
      else if (!game.isInQuiz(index)) message(`${c.name} is a territory, not a sovereign country, so it doesn't count.`, viaEnter ? 'err' : '');
    },
    unknown: text => message(`“${text}” is not a country I know. Check the spelling.`, 'err'),
    // Suggestions (Easy) only show countries that still count.
    excluded: () => new Set(countries.filter(c => !game.canAccept(c.index)).map(c => c.index)),
    typing() {
      if (game.status === 'ready') { game.begin(); startClock(); render(); }
    }
  };
}
