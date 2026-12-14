// "Find the country" (solo) and "Play a friend online": guess the secret country; every guess is
// coloured by its distance. Both modes share this screen; rules live in game.js and versus.js.
import { Game } from './game.js';
import { createVersus } from './versus.js';
import { createVersusUI } from './versus-ui.js';
import { $, formatKm, escapeHtml, plural, message, renderStats } from './ui.js';
import { loadStats, recordGame, loadIncludeSmall, saveIncludeSmall } from './storage.js';

/** Returns two mode objects: { find, online }. */
export function createFindModes({ countries, neighbours, globe, input, onChange = () => {} }) {
  const game = new Game({ countries, neighbours });
  let highlight = null, stats = loadStats(), includeSmall = loadIncludeSmall(), roundStart = 0, playedOnline = false;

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
    onChange();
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
    if (result.type === 'over' || result.type === 'duplicate' || result.type === 'part') return;
    highlight = index;
    if (result.type === 'found') {
      if (versus.inRound) {
        const n = game.guesses.length;
        setPlaying(false);
        message(versus.rule === 'fewest'
          ? `Found it in ${plural(n, 'guess', 'guesses')}! Waiting for ${versus.opponent}…`
          : 'You found it! Checking who was first…', 'good');
        versus.found({ guesses: n, timeMs: performance.now() - roundStart });
      }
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
    roundStart = performance.now();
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
    onRoundStart: (target, round, rule) => {
      startRound(target);
      message(rule === 'fewest'
        ? `Round ${round}: same secret country for both of you. Fewest guesses wins!`
        : `Round ${round}: same secret country for both of you. First to find it wins!`);
      versusUI.setOpponentProgress(null, versus.opponent);
    },
    onRoundEnd: ({ won, reason, me, them }) => {
      if (!game.isOver) game.giveUp();   // reveals the answer on the globe
      const who = escapeHtml(versus.opponent), answer = escapeHtml(countries[game.target].name);
      const g = n => plural(n, 'guess', 'guesses');
      const text = {
        found: won ? 'You found it first!' : `${who} found it first.`,
        gaveup: won ? `${who} gave up. You win this round!` : 'You gave up.',
        fewer: won
          ? (them.finished ? `You win: ${g(me.guesses)} against ${them.guesses}.` : `You win: ${g(me.guesses)}, and ${who} can't beat that any more.`)
          : (me.finished ? `${who} wins: ${g(them.guesses)} against your ${me.guesses}.` : `${who} found it in ${g(them.guesses)}, and you can't beat that any more.`),
        faster: won ? `You both needed ${g(me.guesses)}, but you were faster. You win!` : `You both needed ${g(me.guesses)}, but ${who} was faster.`
      }[reason] + ` The secret country was <b>${answer}</b>.`;
      setPlaying(false);
      message('');
      showResult(text, won, 'Play again');
      highlight = game.target; render(); globe.flyTo(countries[game.target].anchor);
    },
    onOpponentProgress: p => versusUI.setOpponentProgress(p, versus.opponent),
    onState: s => {
      versusUI.setState(s);
      document.body.classList.toggle('online', s.phase === 'live');
      if (s.phase === 'live') playedOnline = true;
      onChange();
      if (s.phase === 'live' && s.waitingForRematch) $('again').disabled = true;
    },
    onLeft: text => {
      document.body.classList.remove('online');
      versusUI.showSetup(text, 'err');   // back to the setup form to start or join another match
    }
  });

  const versusUI = createVersusUI({
    onHost: (name, rule) => versus.host(name, rule),
    onJoin: (code, name) => versus.join(code, name),
    onLeave: () => {
      versus.leave();
      document.body.classList.remove('online');
      versusUI.showSetup();
    }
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

  // ---------- the mode objects used by main.js and input.js ----------
  // What both modes share: the globe and the typed guesses.
  const shared = {
    autoAccept: false,   // a guess counts, so it waits for Enter
    marks: () => game.marks(),
    highlight: () => highlight,
    dots: () => [],
    tooltip(index) {
      const g = game.guesses.find(g => g.index === index);
      return `${countries[index].name} · ${g ? guessLabel(g) : 'the secret country'}`;
    },
    canAccept: index => game.status === 'playing' && countries[index].partOf == null && !game.guesses.some(g => g.index === index),
    accept: play,
    blocked(index, viaEnter) {
      if (game.status !== 'playing') return;
      const c = countries[index];
      if (c.partOf != null) message(`${c.name} is part of ${countries[c.partOf].name}. Guess ${countries[c.partOf].name} instead.`, viaEnter ? 'err' : '');
      else message(`You already tried ${c.name}.`, viaEnter ? 'err' : '');
    },
    unknown: text => message(`I don't know “${text}”. Check the spelling.`, 'err'),
    excluded: () => game.guessedIndexes(),
    typing() {}
  };

  function showScreen(on) {
    $('find-panel').hidden = !on;
    $('legend').hidden = !on;
  }

  const find = {
    ...shared,
    id: 'find',
    foot: 'findFoot',
    // Difficulty can be changed before the first guess and after the game, not in between.
    levelLocked: () => game.status === 'playing' && game.guesses.length > 0,
    intro: 'A secret country has been picked. Type a country and look at its colour. The redder, the closer you are.',
    activate() {
      showScreen(true);
      input.configure({ label: 'Which country is it?', button: true });
      showStats();
      // Coming back from an online match: start a fresh solo game.
      if (game.status === 'idle' || playedOnline) { playedOnline = false; newGame(); }
      else { setPlaying(game.status === 'playing'); render(); message(''); }
    },
    deactivate() { showScreen(false); }
  };

  const online = {
    ...shared,
    id: 'online',
    foot: 'vsLevelSlot',   // pick your level in the setup form, before the match
    levelLocked: () => versus.inRound,
    intro: 'Play against a friend on their own device. You both get the same secret country; the gamemode you pick decides who wins each round.',
    activate() {
      showScreen(true);
      versusUI.setHidden(false);
      input.configure({ label: 'Which country is it?', button: true });
      renderStats([]);
      if (!versus.active) { versusUI.showSetup(); message(''); }
    },
    // Leaving this mode ends the match (the opponent is told you left).
    deactivate() {
      if (versus.active) versus.leave();
      document.body.classList.remove('online');
      versusUI.showSetup();
      versusUI.setHidden(true);
      showScreen(false);
    },
    /** Opened from an invite link (…#join-ABCDE). */
    openInvite(code) { versusUI.prefillCode(code); }
  };

  return { find, online };
}
