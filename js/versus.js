// Match logic for playing against a friend online.
//
// Both players get the same secret country and guess on their own globe. The host (who created
// the game) is the referee: it picks the countries and decides who found it first, so both
// screens always agree on the winner.
//
// Messages:
//   hello    {name}                         both ways, right after connecting
//   start    {round, target}                host -> guest, a new round begins
//   progress {round, guesses, bestKm, neighbour}   both ways, after every miss
//   found    {round}                        guest -> host, "I found it"
//   gaveup   {round}                        guest -> host
//   result   {round, winner, reason}        host -> guest, winner = 'host' | 'guest'
//   rematch  {}                             guest -> host, "start the next round"
import { Link, cleanCode } from './multiplayer.js';

/**
 * @param {Object} o
 * @param {() => number} o.pickTarget                       host only: choose a country index
 * @param {(target: number, round: number) => void} o.onRoundStart
 * @param {(r: {won: boolean, reason: 'found'|'gaveup', round: number}) => void} o.onRoundEnd
 * @param {(p: {guesses: number, bestKm: number, neighbour: boolean}) => void} o.onOpponentProgress
 * @param {(s: Object) => void} o.onState                   phase: 'connecting'|'waiting'|'live'
 * @param {(message: string) => void} o.onLeft              connection ended or failed
 */
export function createVersus({ pickTarget, onRoundStart, onRoundEnd, onOpponentProgress, onState, onLeft }) {
  let link = null, role = null, round = 0, decided = true, waitingForRematch = false, connected = false;
  let score = { me: 0, them: 0 }, myName = 'Player', opponent = 'Opponent', code = '';

  const send = message => link && link.send(message);
  const state = (phase = 'live') => ({ phase, role, round, code, score: { ...score }, me: myName, opponent, decided, waitingForRematch });

  function reset() {
    if (link) link.close();
    link = null; role = null; round = 0; decided = true; waitingForRematch = false; connected = false;
    score = { me: 0, them: 0 }; opponent = 'Opponent'; code = '';
  }

  function startRound() {
    round += 1; decided = false; waitingForRematch = false;
    const target = pickTarget();
    send({ type: 'start', round, target });
    onRoundStart(target, round);
    onState(state());
  }

  function applyResult(winner, reason) {
    decided = true;
    const won = winner === role;
    if (won) score.me += 1; else score.them += 1;
    onRoundEnd({ won, reason, round });
    onState(state());
  }

  // Host only.
  function decide(winner, reason) {
    if (decided) return;
    send({ type: 'result', round, winner, reason });
    applyResult(winner, reason);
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
          onRoundStart(m.target, round);
          onState(state());
          break;
        case 'progress':
          if (m.round === round) onOpponentProgress({ guesses: +m.guesses || 0, bestKm: +m.bestKm || 0, neighbour: !!m.neighbour });
          break;
        case 'found':
          if (role === 'host' && m.round === round) decide('guest', 'found');
          break;
        case 'gaveup':
          if (role === 'host' && m.round === round) decide('host', 'gaveup');
          break;
        case 'result':
          if (role === 'guest' && m.round === round && !decided) applyResult(m.winner, m.reason);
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
    get opponent() { return opponent; },
    /** Connected to an opponent (not just waiting). */
    get connected() { return connected; },
    /** A round is being played right now. */
    get inRound() { return connected && !decided; },

    host(name) {
      reset(); myName = name || 'Player'; role = 'host';
      link = new Link(handlers); link.host();
      onState(state('connecting'));
    },
    join(joinCode, name) {
      reset(); myName = name || 'Player'; role = 'guest'; code = cleanCode(joinCode);
      link = new Link(handlers); link.join(code);
      onState(state('connecting'));
    },
    /** Call after every wrong guess. */
    progress({ guesses, bestKm, neighbour }) { send({ type: 'progress', round, guesses, bestKm, neighbour }); },
    /** Call when this player found the country. */
    found() { if (role === 'host') decide('host', 'found'); else send({ type: 'found', round }); },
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
