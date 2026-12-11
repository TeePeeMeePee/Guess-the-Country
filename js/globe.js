// The rotatable 3D globe: drawing on a canvas, drag/pinch/wheel controls, spinning and fly-to.
// It knows nothing about the game: it asks `getMarks()` which countries to colour.
// Uses the global `d3`.
import { GLOBE, EARTH_RADIUS_KM, ALL_MODE } from './config.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

export class Globe {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {Object} opts
   * @param {() => Array<[number, string]>} opts.getMarks  [countryIndex, colour] pairs to paint
   * @param {() => number|null} opts.getHighlight          country index to outline, or null
   * @param {() => Array<[number, number]>} [opts.getDots]  [lon, lat] points to mark with a dot
   * @param {() => boolean} [opts.showBorders]  draw the lines between countries
   * @param {(index: number|null, x: number, y: number) => void} [opts.onPoint]
   *        called when the mouse hovers (or a finger taps) a painted country, or nothing (null)
   */
  constructor(canvas, { getMarks, getHighlight, getDots = () => [], showBorders = () => true, onPoint = () => {} }) {
    this.canvas = canvas;
    this.box = canvas.parentElement;
    this.ctx = canvas.getContext('2d');
    this.getMarks = getMarks;
    this.getHighlight = getHighlight;
    this.getDots = getDots;
    this.showBorders = showBorders;
    this.onPoint = onPoint;

    this.countries = [];
    this.layers = null;        // { detailed: {land, borders}, light: {land, borders} | null }
    this.width = 0; this.height = 0; this.dpr = 1; this.baseScale = 1;
    this.zoom = 1;
    this.rotation = [...GLOBE.startRotation];

    this.projection = d3.geoOrthographic().clipAngle(90).precision(0);
    this.path = d3.geoPath(this.projection, this.ctx);
    this.graticule = d3.geoGraticule10();

    // Animation state. While anything moves, the light map is drawn; the detailed map once it settles.
    this.spinning = false; this.spinLoop = false; this.lastTick = 0;
    this.flying = false; this.flyId = 0;
    this.dragging = false;
    this.drawQueued = false; this.fastQueued = false; this.settleTimer = 0;

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.box);
    this.bindPointer();
  }

  /** Gives the globe its map once loaded. */
  setMap(countries, layers) {
    this.countries = countries;
    this.layers = layers;
    this.requestDraw();
  }

  get moving() { return this.spinning || this.flying || this.dragging; }
  get scale() { return this.baseScale * this.zoom; }

  resize() {
    const r = this.box.getBoundingClientRect();
    this.width = r.width; this.height = r.height;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.baseScale = Math.min(this.width, this.height) / 2 * GLOBE.size;
    this.onPoint(null, 0, 0);
    this.draw(this.spinning || this.flying);
  }

  // ---------- drawing ----------

  /** Draws one frame. `fast` uses the light map. */
  draw(fast = false) {
    const { ctx, width: W, height: H } = this;
    if (!W) return;
    const s = this.scale, cx = W / 2, cy = H / 2, path = this.path;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    this.projection.scale(s).translate([cx, cy]).rotate(this.rotation);

    const glow = ctx.createRadialGradient(cx, cy, s * 0.92, cx, cy, s * 1.22);
    glow.addColorStop(0, GLOBE.glow + '.35)'); glow.addColorStop(1, GLOBE.glow + '0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, s * 1.22, 0, 2 * Math.PI); ctx.fill();

    const sea = ctx.createRadialGradient(cx - s * .35, cy - s * .4, s * .05, cx, cy, s);
    sea.addColorStop(0, GLOBE.sea[0]); sea.addColorStop(.6, GLOBE.sea[1]); sea.addColorStop(1, GLOBE.sea[2]);
    ctx.beginPath(); path({ type: 'Sphere' }); ctx.fillStyle = sea; ctx.fill();
    ctx.beginPath(); path(this.graticule); ctx.strokeStyle = GLOBE.graticule; ctx.lineWidth = .7; ctx.stroke();

    if (this.layers) {
      const light = fast && this.layers.light;
      const L = light ? this.layers.light : this.layers.detailed;
      const shapeOf = i => (light && this.countries[i].light) || this.countries[i].feature;
      const marks = this.getMarks();
      ctx.lineJoin = 'round';
      ctx.beginPath(); path(L.land); ctx.fillStyle = GLOBE.land; ctx.fill();
      for (const [i, color] of marks) { ctx.beginPath(); path(shapeOf(i)); ctx.fillStyle = color; ctx.fill(); }
      if (this.showBorders()) { ctx.beginPath(); path(L.borders); ctx.strokeStyle = GLOBE.borders; ctx.lineWidth = .6; ctx.stroke(); }
      const hl = this.getHighlight();
      if (hl != null) { ctx.beginPath(); path(shapeOf(hl)); ctx.strokeStyle = GLOBE.highlight; ctx.lineWidth = 1.5; ctx.stroke(); }
      // Ring markers so tiny countries stay visible.
      for (const [i, color] of marks) {
        if (!this.isTiny(i) || !this.isFacing(this.countries[i].anchor)) continue;
        const [x, y] = this.projection(this.countries[i].anchor);
        ctx.beginPath(); ctx.arc(x, y, 10, 0, 2 * Math.PI); ctx.lineWidth = 2.5; ctx.strokeStyle = color; ctx.stroke();
        ctx.beginPath(); ctx.arc(x, y, 3.5, 0, 2 * Math.PI); ctx.fillStyle = color; ctx.fill();
      }
      // Dots ("show missing" in Name them all).
      ctx.fillStyle = ALL_MODE.dot; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
      for (const lonLat of this.getDots()) {
        if (!this.isFacing(lonLat)) continue;
        const [x, y] = this.projection(lonLat);
        ctx.beginPath(); ctx.arc(x, y, 4, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
      }
    }

    const shade = ctx.createRadialGradient(cx - s * .3, cy - s * .35, s * .15, cx, cy, s);
    shade.addColorStop(0, 'rgba(255,255,255,.28)'); shade.addColorStop(.65, 'rgba(255,255,255,0)'); shade.addColorStop(1, GLOBE.shade);
    ctx.beginPath(); ctx.arc(cx, cy, s, 0, 2 * Math.PI); ctx.fillStyle = shade; ctx.fill();
    ctx.strokeStyle = GLOBE.rim; ctx.lineWidth = 1; ctx.stroke();
  }

  isTiny(i) { return Math.sqrt(this.countries[i].areaKm2) / EARTH_RADIUS_KM * this.scale < GLOBE.tinyMarkerPx; }
  isFacing(lonLat) { return d3.geoDistance(lonLat, [-this.rotation[0], -this.rotation[1]]) < Math.PI / 2 - 0.02; }

  /** Redraws in detail on the next frame (skipped while an animation is drawing anyway). */
  requestDraw() {
    if (this.drawQueued) return;
    this.drawQueued = true;
    requestAnimationFrame(() => { this.drawQueued = false; if (!this.moving) this.draw(false); });
  }

  /** A quick frame with the light map, then the detailed map shortly after things stop moving. */
  frame() {
    this.draw(true);
    clearTimeout(this.settleTimer);
    this.settleTimer = setTimeout(() => { if (!this.moving) this.draw(false); }, 160);
  }

  requestFrame() {
    if (this.fastQueued) return;
    this.fastQueued = true;
    requestAnimationFrame(() => { this.fastQueued = false; this.frame(); });
  }

  // ---------- movement ----------

  startSpin() {
    if (reducedMotion) { this.requestDraw(); return; }
    this.spinning = true;
    if (this.spinLoop) return;
    this.spinLoop = true; this.lastTick = 0;
    const tick = t => {
      if (!this.spinning) { this.spinLoop = false; return; }
      if (this.lastTick) this.rotation[0] += (t - this.lastTick) * GLOBE.spinSpeed;
      this.lastTick = t;
      this.frame();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  stopSpin() { this.spinning = false; }

  /** Rotates smoothly so [lon, lat] faces the viewer. */
  flyTo(lonLat) {
    this.spinning = false;
    const id = ++this.flyId, from = [-this.rotation[0], -this.rotation[1]];
    if (reducedMotion) { this.rotation = [-lonLat[0], -lonLat[1], 0]; this.flying = false; this.requestDraw(); return; }
    this.flying = true;
    const interp = d3.geoInterpolate(from, lonLat);
    const duration = Math.min(1500, 450 + d3.geoDistance(from, lonLat) * 420), t0 = performance.now();
    const step = now => {
      if (id !== this.flyId) return;
      const k = Math.min(1, (now - t0) / duration), c = interp(d3.easeCubicInOut(k));
      this.rotation = [-c[0], -c[1], 0];
      if (k < 1) { this.frame(); requestAnimationFrame(step); }
      else { this.flying = false; this.frame(); }
    };
    requestAnimationFrame(step);
  }

  setZoom(z) { this.zoom = Math.max(GLOBE.minZoom, Math.min(GLOBE.maxZoom, z)); this.requestFrame(); }
  zoomBy(factor) { this.spinning = false; this.setZoom(this.zoom * factor); }

  // ---------- pointer input ----------

  bindPointer() {
    const cv = this.canvas, pointers = new Map();
    let pinch = null, press = null;
    const local = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const spread = () => { const [a, b] = [...pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };

    cv.addEventListener('pointerdown', e => {
      cv.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.spinning = false; this.flying = false; this.dragging = true; this.flyId++;
      this.box.classList.add('drag');
      this.onPoint(null, 0, 0);
      press = { moved: 0 };
      if (pointers.size === 2) pinch = { spread: spread(), zoom: this.zoom };
    });

    cv.addEventListener('pointermove', e => {
      const p = pointers.get(e.pointerId);
      if (!p) { if (e.pointerType === 'mouse') this.onPoint(this.pick(...local(e)), ...local(e)); return; }
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (press) press.moved += Math.abs(dx) + Math.abs(dy);
      if (pointers.size === 1) {
        const k = 57.3 / this.scale;   // degrees per pixel
        this.rotation[0] += dx * k;
        this.rotation[1] = Math.max(-90, Math.min(90, this.rotation[1] - dy * k));
        this.requestFrame();
      } else if (pointers.size === 2 && pinch) {
        this.setZoom(pinch.zoom * spread() / pinch.spread);
      }
    });

    const release = e => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = null;
      if (pointers.size) return;
      this.dragging = false; this.frame();
      this.box.classList.remove('drag');
      if (press && press.moved < 6 && e.type === 'pointerup') this.onPoint(this.pick(...local(e)), ...local(e));   // a tap
      press = null;
    };
    cv.addEventListener('pointerup', release);
    cv.addEventListener('pointercancel', release);
    cv.addEventListener('pointerleave', e => { if (!pointers.size && e.pointerType === 'mouse') this.onPoint(null, 0, 0); });
    cv.addEventListener('wheel', e => { e.preventDefault(); this.zoomBy(Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
  }

  /** Index of the painted country under screen point (x, y), or null. */
  pick(x, y) {
    if (!this.layers || Math.hypot(x - this.width / 2, y - this.height / 2) > this.scale) return null;
    const lonLat = this.projection.invert([x, y]);
    if (!lonLat) return null;
    const indexes = this.getMarks().map(m => m[0]);
    for (const i of indexes) {
      if (this.isTiny(i) && this.isFacing(this.countries[i].anchor)) {
        const [px, py] = this.projection(this.countries[i].anchor);
        if (Math.hypot(px - x, py - y) < 13) return i;
      }
    }
    for (const i of indexes) if (d3.geoContains(this.countries[i].feature, lonLat)) return i;
    return null;
  }
}
