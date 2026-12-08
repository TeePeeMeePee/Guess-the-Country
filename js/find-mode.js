// Mode 1, "Find the country": guess the secret country; every guess is coloured by its distance.
// Also runs the online match against a friend. Rules live in game.js, this file is the screen.
import { Game } from './game.js';
import { createVersus } from './versus.js';
import { createVersusUI } from './versus-ui.js';
import { $, formatKm, escapeHtml, plural, message, renderStats } from './ui.js';
import { loadStats, recordGame, loadIncludeSmall, saveIncludeSmall } from './storage.js';

export function createFindMode({ countries, neighbours, globe, input, onOnlineChange = () => {} }) {
  const game = new Game({ countries, neighbours });
  let highlight = null, stats = loadStats(), includeSmall = loadIncludeSmall(), active = false;

  const guessLabel = g => (g.correct ? 'found!' : g.neighbour ? 'neighbour' : formatKm(g.distanceKm));

  // ---------- drawing the panel ----------
  function render() {
    const sorted = game.sortedGuesses;
    $('count').textContent = sorted.length;
    $('list').innerHTML = sorted.length
      ? sorted.map(g => `<li><button type="button" data-i="${g.index}" class="${g.index === highlight ? 'cur' : ''}" title="Guess ${g.order}"><span class="sw" style="background:${g.color}"></span><span class="nm">${escapeHtml(countries[g.index].name)}</span><span class="km">${guessLabel(g)}</span></button></li>`).join('')
      : '<li class="empty">No guesses yet. Tip: start with a big country in the middle of a continent.</li>';
    const best = sorted[0];
    $('bestSw').style.background = best ? best.color : '';
    $('bestKm').textContent = best ? (best.correct ? 'Found it' : best.neighbour ? 'Neighbour' : formatKm(best.distanceKm)) : '–';
    $('bestName').textContent = best ? countries[best.index].name : 'No guesses yet';
    globe.requestDraw();
  }

  function showStats() {
    renderStats([[stats.played, 'played'], [stats.won, 'found'], [stats.won ? (stats.tries / stats.won).toFixed(1) : '–', 'avg. guesses']]);
  }

  function setPlaying(playing) {
    input.setEnabled(playing);
    $('giveUp').disabled = !playing;
    if (playing) { $('win').hidden = true; input.focus(); }
  }

  function showResult(html, good, againLabel) {
    const box = $('win');
    box.hidden = false;
    box.className = 'result ' + (good ? 'ok' : 'lost');
    $('winText').innerHTML = html;
    $('again').textContent = againLabel;
    $('again').disabled = false;
  }

  // ---------- playing ----------
  function play(index) {
    const country = countries[index], result = game.guess(index);
    if (result.type === 'over' || result.type === 'duplicate') return;
    highlight = index;
    if (result.type === 'found') {
      if (versus.inRound) { setPlaying(false); message('You found it! Checking who was first…', 'good'); versus.found(); }
      else finishSolo(true);
    } else {
      const g = result.guess;
      if (g.neighbour) message(`${country.name} borders the secret country. Very warm!`, 'good');
      else message(`${country.name} is ${formatKm(g.distanceKm)} from the secret country.` + (result.closer ? ' Closer than any guess so far.' : ''), result.closer ? 'good' : '');
      if (versus.inRound) versus.progress({ guesses: game.guesses.length, bestKm: game.closest.distanceKm, neighbour: game.closest.neighbour });
    }
    render();
    globe.flyTo(country.anchor);
  }

  function finishSolo(won) {
    stats = recordGame(stats, { won, guesses: game.guesses.length });
    showStats();
    setPlaying(false);
    message('');
    const n = game.guesses.length, answer = escapeHtml(countries[game.target].name);
    showResult(won
      ? `Found it! The secret country was <b>${answer}</b>. It took you ${plural(n, 'guess', 'guesses')}.`
      : `You gave up after ${plural(n, 'guess', 'guesses')}. The secret country was <b>${answer}</b>.`, won, 'New game');
    if (!won) { highlight = game.target; render(); globe.flyTo(countries[game.target].anchor); }
  }

  function startRound(target) {
    game.start({ includeSmall, target });
    highlight = null;
    setPlaying(true);
    render();
    globe.startSpin();
  }

  function newGame() {
    startRound(null);
    message('A new secret country has been picked. Make your first guess!');
  }

  // ---------- online match ----------
  const versus = createVersus({
    pickTarget: () => game.pickTarget({ includeSmall }),
    onRoundStart: (target, round) => {
      startRound(target);
      message(`Round ${round}: same secret country for both of you. First to find it wins!`);
      versusUI.setOpponentProgress(null, versus.opponent);
    },
    onRoundEnd: ({ won, reason }) => {
      if (!game.isOver) game.giveUp();   // reveals the answer on the globe
      const them = escapeHtml(versus.opponent), answer = escapeHtml(countries[game.target].name);
      const text = won
        ? (reason === 'found' ? `You found it first! The secret country was <b>${answer}</b>.` : `${them} gave up. You win this round! The secret country was <b>${answer}</b>.`)
        : (reason === 'found' ? `${them} found it first. The secret country was <b>${answer}</b>.` : `You gave up. The secret country was <b>${answer}</b>.`);
      setPlaying(false);
      message('');
      showResult(text, won, 'Play again');
      highlight = game.target; render(); globe.flyTo(countries[game.target].anchor);
    },
    onOpponentProgress: p => versusUI.setOpponentProgress(p, versus.opponent),
    onState: s => {
      versusUI.setState(s);
      document.body.classList.toggle('online', s.phase === 'live');
      onOnlineChange(true);
      if (s.phase === 'live' && s.waitingForRematch) $('again').disabled = true;
    },
    onLeft: text => {
      versusUI.showMenu();
      document.body.classList.remove('online');
      onOnlineChange(false);
      if (game.isOver || game.status === 'idle') { newGame(); message(text + ' A new solo game has started.', 'err'); }
      else message(text + ' You can finish this country on your own.', 'err');
    }
  });

  const versusUI = createVersusUI({
    onHost: name => versus.host(name),
    onJoin: (code, name) => versus.join(code, name),
    onLeave: () => {
      const wasLive = versus.connected;
      versus.leave();
      versusUI.setState(null);
      document.body.classList.remove('online');
      onOnlineChange(false);
      if (wasLive) newGame();
    },
    onNotice: (text, kind) => message(text, kind)
  });

  // ---------- buttons ----------
  $('giveUp').onclick = () => {
    if (game.isOver || game.status === 'idle') return;
    if (versus.inRound) versus.giveUp();
    else { game.giveUp(); finishSolo(false); }
  };
  const next = () => (versus.connected ? versus.rematch() : newGame());
  $('newGame').onclick = next;
  $('again').onclick = next;
  $('small').checked = includeSmall;
  $('small').onchange = e => {
    includeSmall = e.target.checked; saveIncludeSmall(includeSmall);
    if (!game.isOver && game.guesses.length) message('This setting applies from the next game.');
    else if (!versus.connected) newGame();
  };
  $('list').addEventListener('click', e => {
    const b = e.target.closest('button[data-i]');
    if (!b) return;
    highlight = +b.dataset.i; render(); globe.flyTo(countries[highlight].anchor);
  });

  // ---------- the mode object used by main.js and input.js ----------
  return {
    id: 'find',
    intro: 'A secret country has been picked. Type a country and watch its colour: the redder, the closer you are.',
    suggestions: true,

    activate() {
      active = true;
      $('find-panel').hidden = false;
      $('legend').hidden = false;
      versusUI.setHidden(false);
      input.configure({ label: 'Which country is it?', button: true });
      showStats();
      if (game.status === 'idle') newGame();
      else { setPlaying(game.status === 'playing'); render(); message(''); }
    },
    deactivate() {
      active = false;
      $('find-panel').hidden = true;
      $('legend').hidden = true;
      versusUI.setHidden(true);
    },

    marks: () => game.marks(),
    highlight: () => highlight,
    dots: () => [],
    tooltip(index) {
      const g = game.guesses.find(g => g.index === index);
      return `${countries[index].name} · ${g ? guessLabel(g) : 'the secret country'}`;
    },

    canAccept: index => game.status === 'playing' && !game.guesses.some(g => g.index === index),
    accept: play,
    blocked(index, viaEnter) {
      if (game.status === 'playing') message(`You already tried ${countries[index].name}.`, viaEnter ? 'err' : '');
    },
    unknown: text => message(`I don't know “${text}”. Pick a country from the suggestions.`, 'err'),
    excluded: () => game.guessedIndexes(),
    typing() {},

    /** Opened from an invite link (…#join-ABCDE). */
    openInvite(code) { versusUI.prefillCode(code); }
  };
}
