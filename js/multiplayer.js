// Peer-to-peer connection between two browsers, using PeerJS (WebRTC).
// PeerJS's free public server only introduces the two players; after that the data goes
// directly between the browsers. The library is loaded the first time someone plays online.

const PEERJS_URL = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';
const ROOM_PREFIX = 'guess-the-country-room-';
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // no 0/O or 1/I/L mix-ups
export const CODE_LENGTH = 5;

export const makeCode = () => Array.from({ length: CODE_LENGTH }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
export const cleanCode = text => String(text || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);

let peerLibrary = null;
function loadPeerJS() {
  if (window.Peer) return Promise.resolve(window.Peer);
  if (!peerLibrary) {
    peerLibrary = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = PEERJS_URL;
      s.onload = () => (window.Peer ? resolve(window.Peer) : reject(new Error('PeerJS did not load')));
      s.onerror = () => { peerLibrary = null; reject(new Error('PeerJS did not load')); };
      document.head.appendChild(s);
    });
  }
  return peerLibrary;
}

function describeError(err) {
  switch (err && err.type) {
    case 'peer-unavailable': return 'No game found with that code. Check the code and that your friend is still waiting.';
    case 'browser-incompatible': return 'This browser does not support online play (WebRTC).';
    case 'network': case 'server-error': case 'socket-error': case 'socket-closed':
      return 'Could not reach the connection server. Check your internet connection and try again.';
    default: return 'The connection failed' + (err && err.message ? `: ${err.message}` : '.');
  }
}

/**
 * One connection to one opponent.
 * handlers: onWaiting(code), onConnected(), onMessage(data), onClosed(), onError(message)
 */
export class Link {
  constructor(handlers) {
    this.h = handlers;
    this.peer = null;
    this.conn = null;
    this.closed = false;
  }

  /** Creates a room and waits for an opponent. */
  async host(attempt = 0) {
    const Peer = await this.library();
    if (!Peer) return;
    const code = makeCode();
    this.peer = new Peer(ROOM_PREFIX + code, { debug: 0 });
    this.peer.on('open', () => this.emit('onWaiting', code));
    this.peer.on('connection', conn => {
      if (this.conn) { conn.on('open', () => conn.close()); return; }   // room is full
      this.attach(conn);
    });
    this.peer.on('error', err => {
      if (err.type === 'unavailable-id' && attempt < 3) { this.peer.destroy(); this.host(attempt + 1); }   // code taken, try another
      else this.fail(err);
    });
  }

  /** Joins the room with this code. */
  async join(code) {
    const Peer = await this.library();
    if (!Peer) return;
    this.peer = new Peer({ debug: 0 });
    this.peer.on('open', () => this.attach(this.peer.connect(ROOM_PREFIX + cleanCode(code), { reliable: true })));
    this.peer.on('error', err => this.fail(err));
  }

  async library() {
    try { return await loadPeerJS(); }
    catch (e) { this.fail({ type: 'network' }); return null; }
  }

  attach(conn) {
    this.conn = conn;
    conn.on('open', () => this.emit('onConnected'));
    conn.on('data', data => this.emit('onMessage', data));
    conn.on('close', () => { if (!this.closed) { this.close(); this.h.onClosed(); } });
    conn.on('error', err => this.fail(err));
  }

  send(message) {
    if (this.conn && this.conn.open) this.conn.send(message);
  }

  fail(err) {
    if (this.closed) return;
    this.close();
    this.h.onError(describeError(err));
  }

  emit(name, ...args) { if (!this.closed) this.h[name](...args); }

  /** Ends the connection without calling any handler. */
  close() {
    this.closed = true;
    try { if (this.conn) this.conn.close(); } catch (e) { /* already closed */ }
    try { if (this.peer) this.peer.destroy(); } catch (e) { /* already destroyed */ }
    this.conn = null;
    this.peer = null;
  }
}
