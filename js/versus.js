// Match logic for playing against a friend online.
//
// Both players get the same secret country and guess on their own globe. The host (who created
// the game) is the referee: it picks the countries and decides who won, so both screens always
// agree. The host also picks the rule for the match:
//   'race'   first to find the country wins
//   'fewest' fewest guesses wins; with the same number of guesses, the faster player wins.
//            A player who found it waits until the other finds it too, or can no longer win.
//
// Messages:
//   hello    {name}                                   both ways, right after connecting
//   start    {round, target, rule}                    host -> guest, a new round begins
//   progress {round, guesses, bestKm, neighbour, found}  both ways: after every miss, and
//                                                     host -> guest when the host found it
//   found    {round, guesses, timeMs}                 guest -> host, "I found it"
//   gaveup   {round}                                  guest -> host
//   result   {round, winner, reason, detail}          host -> guest, winner = 'host' | 'guest'
//   rematch  {}                                       guest -> host, "start the next round"
import { Link, cleanCode } from './multiplayer.js';

export const RULES = { race: 'First to find it', fewest: 'Fewest guesses' };

/**
 * @param {Object} o
 * @param {() => number} o.pickTarget                       host only: choose a country index
 * @param {(target: number, round: number, rule: string) => void} o.onRoundStart
 * @param {(r: RoundEnd) => void} o.onRoundEnd
 * @param {(p: {guesses: number, bestKm: number, neighbour: boolean, found: boolean}) => void} o.onOpponentProgress
 * @param {(s: Object) => void} o.onState                   phase: 'connecting'|'waiting'|'live'
 * @param {(message: string) => void} o.onLeft              connection ended or failed
 *
 * @typedef {Object} RoundEnd
 * @property {boolean} won
 * @property {'found'|'gaveup'|'fewer'|'faster'} reason
 *           found = first to find it (race), fewer = fewer guesses, faster = same guesses but quicker
 * @property {{guesses: number, finished: boolean}} me     guesses: total if finished, misses so far if not
 * @property {{guesses: number, finished: boolean}} them
 */
export function createVersus({ pickTarget, onRoundStart, onRoundEnd, onOpponentProgress, onState, onLeft }) {
  let link = null, role = null, rule = 'race', round = 0, decided = true, waitingForRematch = false, connected = false;
  let score = { me: 0, them: 0 }, myName = 'Player', opponent = 'Opponent', code = '';
  // Host only, per round: finished results and the number of misses so far.
  let results = { host: null, guest: null }, misses = { host: 0, guest: 0 };

  const send = message => link && link.send(message);
  const state = (phase = 'live') => ({ phase, role, rule, round, code, score: { ...score }, me: myName, opponent, decided, waitingForRematch });
  const other = side => (side === 'host' ? 'guest' : 'host');

  function reset() {
    if (link) link.close();
    link = null; role = null; rule = 'race'; round = 0; decided = true; waitingForRematch = false; connected = false;
    score = { me: 0, them: 0 }; opponent = 'Opponent'; code = '';
  }

  function startRound() {
    round += 1; decided = false; waitingForRematch = false;
    results = { host: null, guest: null }; misses = { host: 0, guest: 0 };
    const target = pickTarget();
    send({ type: 'start', round, target, rule });
    onRoundStart(target, round, rule);
    onState(state());
  }

  function applyResult(winner, reason, detail) {
    decided = true;
    const won = winner === role;
    if (won) score.me += 1; else score.them += 1;
    const side = s => detail && detail[s] ? detail[s] : { guesses: 0, finished: false };
    onRoundEnd({ won, reason, round, me: side(role), them: side(other(role)) });
    onState(state());
  }

  // ---------- host: the referee ----------
  function detail() {
    const d = s => (results[s] ? { guesses: results[s].guesses, finished: true } : { guesses: misses[s], finished: false });
    return { host: d('host'), guest: d('guest') };
  }

  function decide(winner, reason) {
    if (decided) return;
    const d = detail();
    send({ type: 'result', round, winner, reason, detail: d });
    applyResult(winner, reason, d);
  }

  /** 'fewest' rule: is there a winner yet? */
  function judge() {
    const H = results.host, G = results.guest;
    if (H && G) {
      if (H.guesses !== G.guesses) decide(H.guesses < G.guesses ? 'host' : 'guest', 'fewer');
      else decide(H.timeMs <= G.timeMs ? 'host' : 'guest', 'faster');
      return;
    }
    // Only one finished: the other can no longer win once they have made as many misses as the
    // finisher's total minus one (even a tie would then be slower).
    for (const s of ['host', 'guest']) {
      if (results[s] && !results[other(s)] && misses[other(s)] >= results[s].guesses - 1) decide(s, 'fewer');
    }
  }

  function finished(side, guesses, timeMs) {
    if (decided || results[side]) return;
    results[side] = { guesses, timeMs };
    if (rule === 'race') decide(side, 'found');
    else judge();
  }

  const handlers = {
    onWaiting(c) { code = c; onState(state('waiting')); },
    onConnected() {
      connected = true;
      send({ type: 'hello', name: myName });
      onState(state());
      if (role === 'host') startRound();
    },
    onMessage(m) {
      if (!m || typeof m !== 'object') return;
      switch (m.type) {
        case 'hello':
          opponent = String(m.name || '').trim().slice(0, 20) || 'Opponent';
          onState(state());
          break;
        case 'start':
          if (role !== 'guest' || !Number.isInteger(m.target)) return;
          round = m.round; decided = false; waitingForRematch = false;
          rule = m.rule === 'fewest' ? 'fewest' : 'race';
          onRoundStart(m.target, round, rule);
          onState(state());
          break;
        case 'progress':
          if (m.round !== round) return;
          onOpponentProgress({ guesses: +m.guesses || 0, bestKm: +m.bestKm || 0, neighbour: !!m.neighbour, found: !!m.found });
          if (role === 'host' && !m.found) { misses.guest = +m.guesses || 0; if (rule === 'fewest' && !decided) judge(); }
          break;
        case 'found':
          if (role !== 'host' || m.round !== round) return;
          onOpponentProgress({ guesses: +m.guesses || 0, bestKm: 0, neighbour: false, found: true });
          finished('guest', +m.guesses || 0, +m.timeMs || 0);
          break;
        case 'gaveup':
          if (role === 'host' && m.round === round) decide('host', 'gaveup');
          break;
        case 'result':
          if (role === 'guest' && m.round === round && !decided) applyResult(m.winner, m.reason, m.detail);
          break;
        case 'rematch':
          if (role === 'host' && decided) startRound();
          break;
      }
    },
    onClosed() { const who = opponent; reset(); onLeft(`${who} left the match.`); },
    onError(message) { reset(); onLeft(message); }
  };

  return {
    get active() { return !!link; },
    get role() { return role; },
    get rule() { return rule; },
    get opponent() { return opponent; },
    /** Connected to an opponent (not just waiting). */
    get connected() { return connected; },
    /** A round is being played right now. */
    get inRound() { return connected && !decided; },

    /** Create a match. rule: 'race' | 'fewest' */
    host(name, matchRule = 'race') {
      reset(); myName = name || 'Player'; role = 'host'; rule = matchRule === 'fewest' ? 'fewest' : 'race';
      link = new Link(handlers); link.host();
      onState(state('connecting'));
    },
    join(joinCode, name) {
      reset(); myName = name || 'Player'; role = 'guest'; code = cleanCode(joinCode);
      link = new Link(handlers); link.join(code);
      onState(state('connecting'));
    },
    /** Call after every wrong guess. */
    progress({ guesses, bestKm, neighbour }) {
      send({ type: 'progress', round, guesses, bestKm, neighbour });
      if (role === 'host') { misses.host = guesses; if (rule === 'fewest' && !decided) judge(); }
    },
    /** Call when this player found the country. */
    found({ guesses, timeMs }) {
      if (role === 'host') {
        send({ type: 'progress', round, guesses, bestKm: 0, neighbour: false, found: true });
        finished('host', guesses, timeMs);
      } else send({ type: 'found', round, guesses, timeMs });
    },
    giveUp() { if (role === 'host') decide('guest', 'gaveup'); else send({ type: 'gaveup', round }); },
    /** Next round: the host starts it, the guest asks the host. */
    rematch() {
      if (!decided) return;
      if (role === 'host') startRound();
      else { send({ type: 'rematch' }); waitingForRematch = true; onState(state()); }
    },
    leave() { reset(); }
  };
}
