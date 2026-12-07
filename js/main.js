// Entry point: loads the map, creates the game, the globe and the UI, and wires them together.
import { DATA_URL_DETAILED, DATA_URL_LIGHT } from './config.js';
import { buildCountries, attachLightFeatures, buildLookup, findCountry, suggestCountries } from './countries.js';
import { Game } from './game.js';
import { Globe } from './globe.js';
import { createUI, guessLabel, formatKm, escapeHtml } from './ui.js';
import { createVersus } from './versus.js';
import { createVersusUI } from './versus-ui.js';
import { loadStats, recordGame, loadIncludeSmall, saveIncludeSmall } from './storage.js';

let countries = [], lookup = new Map(), game = null, highlight = null;
let stats = loadStats(), includeSmall = loadIncludeSmall();

const globe = new Globe(document.getElementById('globe'), {
  getMarks: () => (game ? game.marks() : []),
  getHighlight: () => highlight,
  onPoint: (index, x, y) => {
    if (index == null) return ui.showTip(null);
    const g = game.guesses.find(g => g.index === index);
    ui.showTip(`${countries[index].name} · ${g ? guessLabel(g) : 'the secret country'}`, x, y);
  }
});

const ui = createUI({
  suggest: text => (game ? suggestCountries(countries, text, game.guessedIndexes()) : []),
  onSubmit: (text, suggested) => {
    if (!game || game.isOver) return;
    const index = findCountry(lookup, text) ?? suggested;
    if (index == null) return ui.message(`I don't know “${text}”. Pick a country from the suggestions.`, 'err');
    playGuess(index);
  },
  onPick: index => playGuess(index),
  onSelectGuess: index => { highlight = index; refresh(); globe.flyTo(countries[index].anchor); },
  onGiveUp: () => {
    if (!game || game.isOver) return;
    if (versus.inRound) versus.giveUp();
    else { game.giveUp(); finishSolo(false); }
  },
  onNewGame: () => (versus.connected ? versus.rematch() : newGame()),
  onZoom: factor => globe.zoomBy(factor),
  onToggleSmall: value => {
    includeSmall = value; saveIncludeSmall(value);
    if (game && !game.isOver && game.guesses.length) ui.message('This setting applies from the next game.');
    else if (game && !versus.connected) newGame();
  }
});

// ---------- online match ----------

const versus = createVersus({
  pickTarget: () => game.pickTarget({ includeSmall }),
  onRoundStart: (target, round) => {
    startRound(target);
    ui.message(`Round ${round}: same secret country for both of you. First to find it wins!`);
    versusUI.setOpponentProgress(null, versus.opponent);
  },
  onRoundEnd: ({ won, reason }) => {
    if (!game.isOver) game.giveUp();   // reveals the answer on the globe
    const them = escapeHtml(versus.opponent), answer = escapeHtml(countries[game.target].name);
    const text = won
      ? (reason === 'found' ? `You found it first! The secret country was <b>${answer}</b>.` : `${them} gave up. You win this round! The secret country was <b>${answer}</b>.`)
      : (reason === 'found' ? `${them} found it first. The secret country was <b>${answer}</b>.` : `You gave up. The secret country was <b>${answer}</b>.`);
    ui.setPlaying(false);
    ui.message('');
    ui.showResultMessage(text, won);
    ui.setAgainLabel('Play again');
    highlight = game.target; refresh(); globe.flyTo(countries[game.target].anchor);
  },
  onOpponentProgress: p => versusUI.setOpponentProgress(p, versus.opponent),
  onState: s => {
    versusUI.setState(s);
    if (s.phase === 'live' && s.waitingForRematch) ui.setAgainDisabled(true);
  },
  onLeft: message => {
    versusUI.setState(null);
    versusUI.showMenu(message, 'err');
    ui.setAgainLabel('New game');
    if (!game || game.isOver) newGame();
    else ui.message('You are now playing solo. You can finish this country on your own.');
  }
});

const versusUI = createVersusUI({
  onHost: name => versus.host(name),
  onJoin: (code, name) => versus.join(code, name),
  onLeave: () => {
    const wasLive = document.body.classList.contains('versus');
    versus.leave();
    versusUI.setState(null);
    ui.setAgainLabel('New game');
    if (wasLive) newGame();
  }
});

// ---------- playing ----------

function refresh() {
  ui.renderGuesses(game.sortedGuesses, countries, highlight);
  globe.requestDraw();
}

function playGuess(index) {
  ui.clearInput();
  const country = countries[index], result = game.guess(index);
  if (result.type === 'over') return;
  highlight = index;
  if (result.type === 'duplicate') ui.message(`You already tried ${country.name}.`, 'err');
  else if (result.type === 'found') {
    if (versus.inRound) {
      ui.setPlaying(false);
      ui.message('You found it! Checking who was first…', 'good');
      versus.found();
    } else finishSolo(true);
  } else {
    if (result.guess.neighbour) ui.message(`${country.name} borders the secret country. Very warm!`, 'good');
    else ui.message(`${country.name} is ${formatKm(result.guess.distanceKm)} from the secret country.` + (result.closer ? ' Closer than any guess so far.' : ''), result.closer ? 'good' : '');
    if (versus.inRound) {
      const best = game.closest;
      versus.progress({ guesses: game.guesses.length, bestKm: best.distanceKm, neighbour: best.neighbour });
    }
  }
  refresh();
  globe.flyTo(country.anchor);
}

function finishSolo(won) {
  stats = recordGame(stats, { won, guesses: game.guesses.length });
  ui.renderStats(stats);
  ui.setPlaying(false);
  ui.message('');
  ui.showResult({ won, guesses: game.guesses.length, answer: countries[game.target].name });
  if (!won) { highlight = game.target; refresh(); globe.flyTo(countries[game.target].anchor); }
}

function startRound(target) {
  game.start({ includeSmall, target });
  highlight = null;
  ui.setPlaying(true);
  refresh();
  globe.startSpin();
}

function newGame() {
  startRound(null);
  ui.message('A new secret country has been picked. Make your first guess!');
}

// ---------- start-up ----------

async function init() {
  ui.renderStats(stats);
  ui.setIncludeSmall(includeSmall);
  globe.startSpin();
  try {
    const [detailed, light] = await Promise.all([
      import(DATA_URL_DETAILED),
      import(DATA_URL_LIGHT).catch(() => null)   // optional: only makes rotating smoother
    ]);
    const topo = detailed.default, geoms = topo.objects.countries;
    countries = buildCountries(topojson.feature(topo, geoms).features);
    lookup = buildLookup(countries);
    const neighbours = topojson.neighbors(geoms.geometries).map(a => new Set(a));
    const layers = { detailed: { land: topojson.feature(topo, topo.objects.land), borders: topojson.mesh(topo, geoms, (a, b) => a !== b) }, light: null };
    if (light) {
      const t = light.default, g = t.objects.countries;
      layers.light = { land: topojson.feature(t, t.objects.land), borders: topojson.mesh(t, g, (a, b) => a !== b) };
      attachLightFeatures(countries, topojson.feature(t, g).features);
    }
    game = new Game({ countries, neighbours });
    globe.setMap(countries, layers);
    ui.setLoading(null);
    versusUI.setEnabled(true);
    newGame();
    // Opened from an invite link (…#join-ABCDE)? Show the join form with the code filled in.
    const invite = /^#join-([A-Za-z0-9]{5})$/.exec(location.hash);
    if (invite) {
      history.replaceState(null, '', location.pathname + location.search);
      versusUI.prefillCode(invite[1]);
      versusUI.status('You were invited to a match. Enter your name and press Join.', 'good');
    }
  } catch (err) {
    console.error(err);
    ui.setLoading('The world map could not load. Check your connection and reload the page.');
  }
}

init();
