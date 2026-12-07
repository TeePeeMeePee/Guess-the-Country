// Peer-to-peer connection between two browsers, using PeerJS (WebRTC).
// PeerJS's free public server only introduces the two players; after that the data goes
// directly between the browsers. The library is loaded the first time someone plays online.

const PEERJS_URL = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';
const ROOM_PREFIX = 'guess-the-country-room-';
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // no 0/O or 1/I/L mix-ups
export const CODE_LENGTH = 5;
const CONNECT_TIMEOUT_MS = 20000;

// Servers that help two browsers find a route to each other. STUN finds your public address;
// TURN relays the data when a direct route is blocked (PeerJS's own TURN servers are included).
const PEER_OPTIONS = {
  debug: 1,   // errors in the browser console; set to 3 for full logs when debugging
  config: {
    iceServers: [
      { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
      { urls: 'stun:global.stun.twilio.com:3478' },
      { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' }
    ]
  }
};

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
    case 'timeout': return 'Could not connect to your friend. Your networks may block direct connections: try again, or try another network (for example a phone hotspot).';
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
    this.connected = false;
  }

  /** Creates a room and waits for an opponent. */
  async host(attempt = 0) {
    const Peer = await this.library();
    if (!Peer) return;
    const code = makeCode();
    this.peer = new Peer(ROOM_PREFIX + code, PEER_OPTIONS);
    this.peer.on('open', () => this.emit('onWaiting', code));
    this.peer.on('connection', conn => {
      if (this.conn && this.conn.open) { conn.on('open', () => conn.close()); return; }   // room is full
      if (this.conn) { try { this.conn.close(); } catch (e) { /* stale attempt */ } }    // replace a join that never opened
      this.attach(conn, false);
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
    this.peer = new Peer(PEER_OPTIONS);
    this.peer.on('open', () => this.attach(this.peer.connect(ROOM_PREFIX + cleanCode(code), { serialization: 'json' }), true));
    this.peer.on('error', err => this.fail(err));
  }

  async library() {
    try { return await loadPeerJS(); }
    catch (e) { this.fail({ type: 'network' }); return null; }
  }

  /** `joining` = this side started the connection: give up if it does not open in time. */
  attach(conn, joining) {
    this.conn = conn;
    const timer = joining ? setTimeout(() => { if (this.conn === conn && !conn.open) this.fail({ type: 'timeout' }); }, CONNECT_TIMEOUT_MS) : 0;
    conn.on('open', () => { clearTimeout(timer); if (this.conn === conn) this.emit('onConnected'); });
    conn.on('data', data => { if (this.conn === conn) this.emit('onMessage', data); });
    conn.on('close', () => {
      clearTimeout(timer);
      if (this.conn !== conn || this.closed) return;
      if (joining || this.connected) { this.close(); this.h.onClosed(); }
      else this.conn = null;   // host: a join that never opened; keep waiting for the next one
    });
    conn.on('error', err => { if (this.conn === conn) this.fail(err); });
    conn.on('open', () => { this.connected = true; });
    // Report a blocked route straight away instead of waiting for the timeout.
    const pc = conn.peerConnection;
    if (pc && joining) pc.addEventListener('iceconnectionstatechange', () => {
      if (pc.iceConnectionState === 'failed' && this.conn === conn && !conn.open) this.fail({ type: 'timeout' });
    });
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
