// The "Play a friend online" box at the top of the panel (Find the country mode).
import { cleanCode, CODE_LENGTH } from './multiplayer.js';
import { $, formatKm } from './ui.js';
import { loadPlayerName, savePlayerName } from './storage.js';

const VIEWS = ['setup', 'busy', 'wait', 'live'];

/**
 * @param {Object} h
 * @param {(name: string) => void} h.onHost
 * @param {(code: string, name: string) => void} h.onJoin
 * @param {() => void} h.onLeave                 cancel waiting or leave a match
 * @param {(text: string, kind: string) => void} h.onNotice   message for the main message line
 */
export function createVersusUI(h) {
  const box = $('vs'), nameInput = $('vsName'), codeInput = $('vsCode');
  nameInput.value = loadPlayerName();
  let view = 'menu', hidden = false, inviteLink = '', lastProgress = null;

  const name = () => { const n = nameInput.value.trim().slice(0, 20); savePlayerName(n); return n || 'Player'; };
  const status = (text, kind = '') => { const s = $('vsStatus'); s.textContent = text; s.className = 'msg ' + kind; };
  function show(v) {
    view = v;
    box.hidden = hidden || v === 'menu';
    for (const x of VIEWS) $('vs-' + x).hidden = x !== v;
    $('vsOpen').hidden = v !== 'menu';
  }

  $('vsOpen').onclick = () => { show('setup'); status(''); nameInput.focus(); };
  $('vsBack').onclick = () => show('menu');
  $('vsHost').onclick = () => { status(''); h.onHost(name()); };
  codeInput.addEventListener('input', () => { codeInput.value = cleanCode(codeInput.value); });
  $('vsJoinForm').addEventListener('submit', e => {
    e.preventDefault();
    const code = cleanCode(codeInput.value);
    if (code.length !== CODE_LENGTH) { status(`Enter the ${CODE_LENGTH}-character code from your friend.`, 'err'); return; }
    status(''); h.onJoin(code, name());
  });
  for (const id of ['vsCancel', 'vsCancelWait', 'vsLeave']) $(id).onclick = () => h.onLeave();
  $('vsCopy').onclick = async () => {
    try { await navigator.clipboard.writeText(inviteLink); status('Invite link copied. Send it to your friend!', 'good'); }
    catch (e) { status(`Copy this link: ${inviteLink}`); }
  };

  const api = {
    /** Hide the whole box (other game mode) or bring it back. */
    setHidden(value) { hidden = value; show(view); },

    /** Open the join form with a code from an invite link. */
    prefillCode(code) { codeInput.value = cleanCode(code); show('setup'); status('You were invited to a match. Enter your name and press Join.', 'good'); },

    /** Reflects the match state from versus.js (null = not online). */
    setState(s) {
      if (!s) { show('menu'); return; }
      if (s.phase === 'connecting') { show('busy'); return; }
      if (s.phase === 'waiting') {
        inviteLink = `${location.origin}${location.pathname}#join-${s.code}`;
        $('vsCodeShow').textContent = s.code;
        show('wait'); status('');
        return;
      }
      show('live');
      $('vsMeName').textContent = s.me;
      $('vsThemName').textContent = s.opponent;
      $('vsScore').textContent = `${s.score.me} – ${s.score.them}`;
      $('vsRound').textContent = s.round ? `Online match · round ${s.round}` : 'Online match';
      api.setOpponentProgress(lastProgress, s.opponent);
      if (s.waitingForRematch) status(`Waiting for ${s.opponent} to start the next round…`);
      else if (!s.decided) status('');
    },

    setOpponentProgress(p, opponent) {
      lastProgress = p;
      $('vsOpp').textContent = !p || !p.guesses
        ? `${opponent} has not guessed yet.`
        : `${opponent}: ${p.guesses} ${p.guesses === 1 ? 'guess' : 'guesses'}, closest ${p.neighbour ? 'is a neighbour' : formatKm(p.bestKm)}`;
    },

    /** Back to "not online", with an optional notice (e.g. "Ana left the match."). */
    showMenu(text, kind) { show('menu'); if (text) h.onNotice(text, kind); }
  };
  show('menu');
  return api;
}
