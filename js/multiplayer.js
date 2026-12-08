// Connection between two players through a free public MQTT message server (broker).
//
// Both browsers open a normal secure WebSocket to the broker and exchange messages on topics
// named after the room code. Because it is ordinary web traffic, it works on almost any network
// (no direct connection between the players is needed). No account is required.
//
// Public brokers are open: anyone who knows a room code could read its messages. Fine for a game.
//
// Topics for room ABCDE (prefix guess-the-country/v1/ABCDE/):
//   room      retained "room is open" marker from the host (cleared when the host leaves)
//   to-host   guest -> host
//   to-guest  host -> guest
// Wrapped messages: {t:'join', id} {t:'welcome', id} {t:'full', id} {t:'msg', data} {t:'bye'}

const MQTT_URL = 'https://cdn.jsdelivr.net/npm/mqtt@5.10.1/dist/mqtt.min.js';

// Tried in this order. The first character of the room code tells the guest which one the host uses.
const BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://test.mosquitto.org:8081/mqtt'
];

const TOPIC_PREFIX = 'guess-the-country/v1/';
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // no 0/O or 1/I/L mix-ups
export const CODE_LENGTH = 5;
const CONNECT_TIMEOUT_MS = 8000;    // per broker
const JOIN_TIMEOUT_MS = 6000;       // waiting for the host's answer

export const cleanCode = text => String(text || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);
const randomChar = () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
const randomId = () => Math.random().toString(36).slice(2, 10);

/** A code whose first character points at broker number b. */
function makeCode(b) {
  let first;
  do { first = randomChar(); } while (CODE_CHARS.indexOf(first) % BROKERS.length !== b);
  return first + Array.from({ length: CODE_LENGTH - 1 }, randomChar).join('');
}
const brokerOfCode = code => Math.max(0, CODE_CHARS.indexOf(code[0])) % BROKERS.length;

let mqttLibrary = null;
function loadMqtt() {
  if (window.mqtt) return Promise.resolve(window.mqtt);
  if (!mqttLibrary) {
    mqttLibrary = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = MQTT_URL;
      s.onload = () => (window.mqtt ? resolve(window.mqtt) : reject(new Error('mqtt.js did not load')));
      s.onerror = () => { mqttLibrary = null; reject(new Error('mqtt.js did not load')); };
      document.head.appendChild(s);
    });
  }
  return mqttLibrary;
}

/** Connects to one broker, or rejects after the timeout. */
function connectBroker(mqtt, url, will) {
  return new Promise((resolve, reject) => {
    const client = mqtt.connect(url, {
      clientId: 'gtc-' + randomId(), clean: true, keepalive: 20,
      connectTimeout: CONNECT_TIMEOUT_MS, reconnectPeriod: 0, will
    });
    const timer = setTimeout(() => { client.end(true); reject(new Error('timeout')); }, CONNECT_TIMEOUT_MS + 500);
    client.once('connect', () => { clearTimeout(timer); resolve(client); });
    client.once('error', err => { clearTimeout(timer); client.end(true); reject(err); });
  });
}

const MESSAGES = {
  server: 'Could not reach the game server. Check your internet connection and try again.',
  notFound: 'No game found with that code. Check the code and that your friend is still waiting.',
  full: 'That game already has two players.',
  lost: 'The connection to the game server was lost.'
};

/**
 * One connection to one opponent.
 * handlers: onWaiting(code), onConnected(), onMessage(data), onClosed(), onError(message)
 */
export class Link {
  constructor(handlers) {
    this.h = handlers;
    this.client = null;
    this.id = randomId();
    this.role = null;
    this.base = '';
    this.partner = null;     // the other player's id once connected
    this.closed = false;
    this.onPageHide = () => this.close();
    window.addEventListener('pagehide', this.onPageHide);
  }

  /** Creates a room and waits for an opponent. */
  async host() {
    this.role = 'host';
    for (let b = 0; b < BROKERS.length && !this.closed; b++) {
      const code = makeCode(b);
      this.base = TOPIC_PREFIX + code + '/';
      // If the host disappears, the broker clears the room marker for us.
      const will = { topic: this.base + 'room', payload: '', qos: 1, retain: true };
      if (await this.connect(BROKERS[b], will)) {
        await this.subscribe(this.base + 'to-host');
        this.publish('room', { open: true, host: this.id }, true);
        this.emit('onWaiting', code);
        return;
      }
    }
    this.fail(MESSAGES.server);
  }

  /** Joins the room with this code. */
  async join(rawCode) {
    this.role = 'guest';
    const code = cleanCode(rawCode);
    this.base = TOPIC_PREFIX + code + '/';
    const will = { topic: this.base + 'to-host', payload: JSON.stringify({ t: 'bye', id: this.id }), qos: 1, retain: false };
    if (!(await this.connect(BROKERS[brokerOfCode(code)], will))) return this.fail(MESSAGES.server);
    await this.subscribe(this.base + 'to-guest');
    await this.subscribe(this.base + 'room');
    this.publish('to-host', { t: 'join', id: this.id });
    setTimeout(() => { if (!this.partner && !this.closed) this.fail(MESSAGES.notFound); }, JOIN_TIMEOUT_MS);
  }

  async connect(url, will) {
    try {
      const mqtt = await loadMqtt();
      if (this.closed) return false;
      this.client = await connectBroker(mqtt, url, will);
    } catch (e) {
      console.warn('Game server not reachable:', url, e && e.message);
      return false;
    }
    if (this.closed) { this.client.end(true); return false; }
    this.client.on('message', (topic, payload) => this.receive(topic, payload));
    this.client.on('close', () => { if (!this.closed) this.fail(MESSAGES.lost); });
    return true;
  }

  subscribe(topic) {
    return new Promise(resolve => this.client.subscribe(topic, { qos: 1 }, () => resolve()));
  }

  publish(sub, message, retain = false) {
    if (this.client && this.client.connected) this.client.publish(this.base + sub, JSON.stringify(message), { qos: 1, retain });
  }

  receive(topic, payload) {
    if (this.closed) return;
    const text = payload.toString();
    if (topic.endsWith('/room')) {
      // Guest: the room marker was cleared, so the host is gone.
      if (!text && this.role === 'guest' && this.partner) this.closeWith('onClosed');
      return;
    }
    let m; try { m = JSON.parse(text); } catch (e) { return; }
    if (!m || typeof m !== 'object') return;

    if (this.role === 'host') {
      if (m.t === 'join') {
        if (this.partner && this.partner !== m.id) { this.publish('to-guest', { t: 'full', id: m.id }); return; }
        const isNew = !this.partner;
        this.partner = m.id;
        this.publish('to-guest', { t: 'welcome', id: m.id });
        this.publish('room', { open: false, host: this.id }, true);   // room is now full
        if (isNew) this.emit('onConnected');
      } else if (m.t === 'bye' && m.id === this.partner) this.closeWith('onClosed');
      else if (m.t === 'msg' && m.from === this.partner) this.emit('onMessage', m.data);
    } else {
      if (m.t === 'welcome' && m.id === this.id && !this.partner) { this.partner = 'host'; this.emit('onConnected'); }
      else if (m.t === 'full' && m.id === this.id && !this.partner) this.fail(MESSAGES.full);
      else if (m.t === 'bye' && this.partner) this.closeWith('onClosed');
      else if (m.t === 'msg' && m.to === this.id) this.emit('onMessage', m.data);
    }
  }

  send(data) {
    if (!this.partner) return;
    if (this.role === 'host') this.publish('to-guest', { t: 'msg', to: this.partner, data });
    else this.publish('to-host', { t: 'msg', from: this.id, data });
  }

  emit(name, ...args) { if (!this.closed) this.h[name](...args); }

  fail(message) {
    if (this.closed) return;
    this.close();
    this.h.onError(message);
  }

  closeWith(handler) {
    if (this.closed) return;
    this.close();
    this.h[handler]();
  }

  /** Says goodbye, clears the room and disconnects, without calling any handler. */
  close() {
    if (this.closed) return;
    this.closed = true;
    window.removeEventListener('pagehide', this.onPageHide);
    const c = this.client;
    if (c && c.connected) {
      if (this.role === 'host') {
        this.publish('to-guest', { t: 'bye' });
        c.publish(this.base + 'room', '', { qos: 1, retain: true });   // empty retained = clear
      } else this.publish('to-host', { t: 'bye', id: this.id });
      setTimeout(() => c.end(true), 300);   // give the goodbye a moment to leave
    } else if (c) c.end(true);
    this.client = null;
  }
}
