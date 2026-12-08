// The "Play against a friend" box in the side panel.
import { cleanCode, CODE_LENGTH } from './multiplayer.js';
import { formatKm } from './ui.js';
import { loadPlayerName, savePlayerName } from './storage.js';

const $ = id => document.getElementById(id);

/**
 * @param {Object} h
 * @param {(name: string) => void} h.onHost
 * @param {(code: string, name: string) => void} h.onJoin
 * @param {() => void} h.onLeave   cancel waiting or leave a match
 */
export function createVersusUI(h) {
  const box = $('vs'), nameInput = $('vsName'), codeInput = $('vsCode');
  nameInput.value = loadPlayerName();
  let inviteLink = '', lastProgress = null;

  const name = () => { const n = nameInput.value.trim().slice(0, 20); savePlayerName(n); return n || 'Player'; };
  const show = view => { for (const v of ['menu', 'setup', 'busy', 'wait', 'live']) $('vs-' + v).hidden = v !== view; box.dataset.view = view; };
  const status = (text, kind = '') => { const s = $('vsStatus'); s.textContent = text; s.className = 'msg ' + kind; };

  $('vsOpen').onclick = () => { show('setup'); status(''); nameInput.focus(); };
  $('vsBack').onclick = () => { show('menu'); status(''); };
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

  return {
    setEnabled(enabled) { $('vsOpen').disabled = !enabled; },

    /** Start a join straight from an invite link. */
    prefillCode(code) { codeInput.value = cleanCode(code); show('setup'); },

    /** Reflects the match state from versus.js (null = solo). */
    setState(s) {
      document.body.classList.toggle('versus', !!s && s.phase === 'live');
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
      $('vsRound').textContent = s.round ? `Round ${s.round}` : 'Starting…';
      this.setOpponentProgress(lastProgress, s.opponent);
      if (s.waitingForRematch) status(`Waiting for ${s.opponent} to start the next round…`);
      else if (!s.decided) status('');
    },

    setOpponentProgress(p, opponent) {
      lastProgress = p;
      $('vsOpp').textContent = !p || !p.guesses
        ? `${opponent} has not guessed yet.`
        : `${opponent}: ${p.guesses} ${p.guesses === 1 ? 'guess' : 'guesses'}, closest ${p.neighbour ? 'is a neighbour' : formatKm(p.bestKm)}`;
    },

    status,
    showMenu(message, kind) { show('menu'); status(message || '', kind); }
  };
}
