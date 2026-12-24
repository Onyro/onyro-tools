// brush.js: the recipe brush. The part that turns stamps into growing recipes is brush-render.js. const layer = new PaintLayer({ scene: 'moor' }); // the paint layer: stamps + an undo/redo history of strokes, saved as compact JSON const brush = createBrush(layer, surface, { palette: [{ preset: 'preset-grass-moss-carpet', recipe: 'grass', weight: 3 },...] }); brush.begin(hit); brush.move(hit); brush.end(); // hit = surface.raycast(...); one stroke = one undo step layer.undo(); layer.redo(); JSON.stringify(layer.toJSON()); PaintLayer.fromJSON(json); layer.replay(...) const style = learnFillStyle(layer, { objects, camera, presets }); // what the strokes say about density, clusters, scale and mix: the "fill style" scene-fill.js reads A stamp is { id, p (palette index), x, y, z, s (scale, 1 = the class's natural size), yaw, seed (growth + variation seed), a (variation amount 0..1), u? ([ux, uy, uz] when tilted to the surface) }. Its look is variant(preset, seed, a) grown on a proxy of its class (clump, small, hero, tree,...) of height palette.size * s, so a stamp is a few numbers. Modes: paint (Poisson-disc darts in a disc, a density cap so repeated passes saturate, clusters, edge falloff), skirt (rings and a height ladder around the object under the cursor), erase, smooth, thin.
import { mulberry, hashSeed, clamp, lerp } from './util.js';
import { frameNow } from '../speed/drawn-frame.js';
import { reportWork } from '../speed/gpu-admit.js';

export const FORMAT = 'paint-layer/1', FILL_FORMAT = 'fill-style/1';
const TAU = Math.PI * 2, sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rd = (v, n = 2) => { const k = 10 ** n; return Math.round(v * k) / k; };

/** Natural size (metres: a clump's radius, the others' height) of each class at scale 1, and the class a recipe grows as when a palette entry does not name one. */
export const SIZE_OF_CLASS = { clump: 0.35, carpet: 0.9, small: 1.4, hero: 3, 'hero-lying': 2.6, bulb: 0.8, tree: 8, floater: 1.6, mound: 0.5 };
export const CLASS_OF_RECIPE = { grass: 'clump', anemone: 'small', 'anemone-cone': 'small', 'anemone-mouth': 'hero', 'anemone-sweep': 'hero-lying', 'anemone-bulb': 'bulb', tree: 'tree', bouquet: 'floater', tentacles: 'small', mushroom: 'small', anthozoica: 'small', swarm: 'floater', hive: 'floater' };
/** footprint radius of a stamp (how far apart stamps must stay): the same rule scene-fill.js uses */
export const stampRadius = (cls, h) => (cls === 'clump' || cls === 'mound' ? h : cls === 'tree' || cls === 'tree-far' ? 0.12 * h : cls === 'bulb' ? 0.4 * h : 0.3 * h);
/** the grey proxy a stamp grows on (same shapes as scene-map.js proxyFor; y0 = the ground height). Recipes fit themselves to it. */
export function proxyForStamp(cls, id, x, y0, z, h, yaw) {
  const p = (() => { switch (cls) {
    case 'hero-lying': return { id, shape: 'box', w: 1.3 * h, d: 0.5 * h, h: 0.4 * h, pos: [x, 0.2 * h + y0, z] };
    case 'hero': return { id, shape: 'cylinder', radius: 0.22 * h, height: h, pos: [x, h / 2 + y0, z] };
    case 'bulb': return { id, shape: 'cylinder', radius: 0.4 * h, height: h, pos: [x, h / 2 + y0, z] };
    case 'tree': case 'tree-far': return { id, shape: 'cylinder', radius: 0.18 * h, height: h, pos: [x, h / 2 + y0, z] };
    case 'clump': case 'mound': return { id, shape: 'sphere', radius: h, pos: [x, 0.4 * h + y0, z] };
    case 'carpet': return { id, shape: 'cylinder', radius: h, height: 0.02, pos: [x, 0.01 + y0, z] };
    case 'floater': return { id, shape: 'sphere', radius: 0.5 * h, pos: [x, 0.5 * h + y0, z] };
    default: return { id, shape: 'cylinder', radius: 0.3 * h, height: h, pos: [x, h / 2 + y0, z] };
  } })();
  if (yaw != null) p.yaw = yaw; return p;
}

// ------------------------------------------------------------------------------------------------ the paint layer
/** Stamps and their history. Every change goes through an op (a stroke), so undo, redo, saving and replay are one mechanism. layer.on('change', ({ added, removed }) => ...) tells a renderer what to grow or hide. */
export class PaintLayer {
  constructor(o = {}) {
    this.scene = o.scene ?? ''; this.palette = o.palette ? o.palette.map((e) => ({ ...e })) : [];          // [{ id, recipe, cls, size }]: the presets used, in the order stamps refer to them
    this.stamps = new Map(); this.ops = []; this.redoStack = []; this.nextId = 1; this.cell = o.cell ?? 1; this.grid = new Map(); this.maxR = 0.3; this.listeners = new Set(); this.pending = null; this.version = 0;
  }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(added, removed) { this.version++; if (this.silent) return; for (const f of this.listeners) f({ added, removed }); }
  /** tell the listeners everything changed (a renderer forgets what it knows about the palette and regrows from layer.stamps) */
  reset() { this.version++; for (const f of this.listeners) f({ added: [], removed: [], reset: true }); }
  get size() { return this.stamps.size; }
  /** palette index of a preset entry (added on first use) */
  paletteIndex(e) { let i = this.palette.findIndex((q) => q.id === e.id); if (i < 0) { i = this.palette.length; this.palette.push({ id: e.id, recipe: e.recipe, cls: e.cls ?? CLASS_OF_RECIPE[e.recipe] ?? 'small', size: e.size ?? SIZE_OF_CLASS[e.cls ?? CLASS_OF_RECIPE[e.recipe] ?? 'small'] ?? 1 }); } return i; }
  heightOf(st) { return (this.palette[st.p]?.size ?? 1) * st.s; }
  clsOf(st) { return this.palette[st.p]?.cls ?? 'small'; }
  radiusOf(st) { return stampRadius(this.clsOf(st), this.heightOf(st)); }

  // ---- spatial hash (stamps by cell), for spacing, density caps, erase and smooth
  key(i, j) { return i * 73856093 ^ j * 19349663; }
  gridAdd(st) { const k = this.key(Math.floor(st.x / this.cell), Math.floor(st.z / this.cell)); let a = this.grid.get(k); if (!a) this.grid.set(k, a = []); a.push(st); }
  gridDel(st) { const k = this.key(Math.floor(st.x / this.cell), Math.floor(st.z / this.cell)), a = this.grid.get(k); if (a) { const i = a.indexOf(st); if (i >= 0) { a[i] = a[a.length - 1]; a.pop(); } if (!a.length) this.grid.delete(k); } }
  /** stamps whose centre is within r of (x, z) */
  near(x, z, r, out = []) {
    const c = this.cell, i0 = Math.floor((x - r) / c), i1 = Math.floor((x + r) / c), j0 = Math.floor((z - r) / c), j1 = Math.floor((z + r) / c), r2 = r * r;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const a = this.grid.get(this.key(i, j)); if (a) for (const s of a) { const dx = s.x - x, dz = s.z - z; if (dx * dx + dz * dz <= r2) out.push(s); } }
    return out;
  }
  // ---- the low-level changes. They emit and keep the grid right; ops call them.
  _put(st) { this.stamps.set(st.id, st); this.gridAdd(st); const r = this.radiusOf(st); if (r > this.maxR) this.maxR = r; }
  _drop(st) { this.stamps.delete(st.id); this.gridDel(st); }
  /** begin a stroke: everything added, removed or moved until endOp() is one undo step */
  beginOp(kind, meta = {}) { this.pending = { k: kind, ...meta, add: [], del: [], mod: [] }; return this.pending; }
  addStamp(st) { const o = this.pending; st.id = this.nextId++; st.rev = 0; this._put(st); o.add.push(st); this.emit([st], []); return st; }
  delStamp(st) { const o = this.pending; if (!this.stamps.has(st.id)) return; this._drop(st); o.del.push(st); this.emit([], [st]); }
  /** change position / scale of a stamp: it is a new revision (a renderer removes the old growth and grows the new) */
  modStamp(st, patch) {
    const o = this.pending, old = { ...st }, nw = { ...st, ...patch, rev: st.rev + 1 }; this._drop(st); this._put(nw); o.mod.push([old, nw]); this.emit([nw], [old]); return nw;
  }
  endOp() {
    const o = this.pending; this.pending = null; if (!o) return null; if (!o.add.length && !o.del.length && !o.mod.length) return null;
    o.t = Math.round(performance?.now?.() ?? 0); this.ops.push(o); this.redoStack.length = 0; return o;
  }
  /** fix4-budgets: the open op goes into the history NOW (undo order holds) and keeps recording until closeOpen(op) (a stroke replaying its held dabs over frames) */
  commitOpen() { const o = this.pending; if (!o) return null; o.open = true; o.t = Math.round(performance?.now?.() ?? 0); this.ops.push(o); this.redoStack.length = 0; return o; }
  closeOpen(o) { if (!o) return; o.open = false; if (this.pending === o) this.pending = null; this.onOpenStop = null; }
  /** stop an open op where it is (an undo, a load or a clear came first): the brush drops the dabs it has not replayed */
  stopOpen(why) { const f = this.onOpenStop; if (f) f(why); else if (this.pending?.open) this.closeOpen(this.pending); }
  /** undo the last stroke */
  undo() {
    if (this.pending?.open) this.stopOpen('undo');
    const o = this.ops.pop(); if (!o) return false;
    for (let i = o.mod.length - 1; i >= 0; i--) { const [old, nw] = o.mod[i]; const cur = this.stamps.get(nw.id); if (cur) { this._drop(cur); this._put({ ...old }); this.emit([this.stamps.get(old.id)], [cur]); } }
    const rem = []; for (const st of o.add) { const cur = this.stamps.get(st.id); if (cur) { this._drop(cur); rem.push(cur); } } if (rem.length) this.emit([], rem);
    const back = []; for (const st of o.del) { this._put(st); back.push(st); } if (back.length) this.emit(back, []);
    this.redoStack.push(o); return true;
  }
  redo() {
    const o = this.redoStack.pop(); if (!o) return false;
    const add = []; for (const st of o.add) { this._put(st); add.push(st); } if (add.length) this.emit(add, []);
    const rem = []; for (const st of o.del) { const cur = this.stamps.get(st.id); if (cur) { this._drop(cur); rem.push(cur); } } if (rem.length) this.emit([], rem);
    for (const [old, nw] of o.mod) { const cur = this.stamps.get(old.id); if (cur) { this._drop(cur); this._put({ ...nw }); this.emit([this.stamps.get(nw.id)], [cur]); } }
    this.ops.push(o); return true;
  }
  clear() { if (this.pending?.open) this.stopOpen('clear'); const rem = [...this.stamps.values()]; this.stamps.clear(); this.grid.clear(); this.ops.length = 0; this.redoStack.length = 0; this.nextId = 1; if (rem.length) this.emit([], rem); }

  // ---- saving: ops in order, stamps as arrays of numbers. Loading replays the ops, so ids come out the same and undo works after a load.
  toJSON() {
    const q = (st) => { const a = [st.p, rd(st.x), rd(st.y), rd(st.z), rd(st.s, 3), rd(st.yaw), st.seed, rd(st.a)]; if (st.u) a.push(rd(st.u[0], 3), rd(st.u[1], 3), rd(st.u[2], 3)); return a; };
    return { format: FORMAT, scene: this.scene, palette: this.palette, ops: this.ops.map((o) => {
      const out = { k: o.k, t: o.t }; if (o.r != null) out.r = rd(o.r); if (o.dabs?.length) out.dabs = o.dabs.map((d) => [rd(d[0]), rd(d[1])]);
      if (o.add.length) out.s = o.add.map(q); if (o.del.length) out.d = o.del.map((s) => s.id); if (o.mod.length) out.m = o.mod.map(([, n]) => [n.id, rd(n.x), rd(n.y), rd(n.z), rd(n.s, 3)]); return out; }) };
  }
  /** apply saved ops to an empty layer. onOp(op, i) is called after each one (replay animates with it). */
  static fromJSON(j, o = {}) {
    if (j?.format !== FORMAT) throw new Error('not a paint layer');
    const L = new PaintLayer({ scene: j.scene, palette: j.palette, cell: o.cell });
    for (const [i, op] of j.ops.entries()) { L.applySaved(op); o.onOp?.(op, i); } return L;
  }
  applySaved(op) {
    this.beginOp(op.k, { r: op.r, dabs: op.dabs });
    for (const a of op.s ?? []) this.addStamp({ p: a[0], x: a[1], y: a[2], z: a[3], s: a[4], yaw: a[5], seed: a[6], a: a[7], ...(a.length > 8 ? { u: [a[8], a[9], a[10]] } : {}) });
    for (const id of op.d ?? []) { const st = this.stamps.get(id); if (st) this.delStamp(st); }
    for (const m of op.m ?? []) { const st = this.stamps.get(m[0]); if (st) this.modStamp(st, { x: m[1], y: m[2], z: m[3], s: m[4] }); }
    const o = this.endOp(); if (o) o.t = op.t; return o;
  }
  /** play the saved history back stroke by stroke: await layer.replay(json, { step: (op, i, n) => wait }) ; returns the finished layer's stamps (the layer is cleared first) */
  /** replace everything with a saved painting without waking the listeners per stamp; a renderer then calls loadAll() */
  load(j) { this.silent = true; try { this.clear(); this.palette = j.palette.map((e) => ({ ...e })); if (j.scene) this.scene = j.scene; for (const op of j.ops) this.applySaved(op); } finally { this.silent = false; } this.reset(); return this.stamps.size; }
  async replay(j, o = {}) { this.clear(); this.palette = j.palette.map((e) => ({ ...e })); this.reset(); const n = j.ops.length; for (const [i, op] of j.ops.entries()) { if (o.signal?.aborted) break; this.applySaved(op); if (o.step) await o.step(op, i, n); } return this.stamps.size; }
}

// ------------------------------------------------------------------------------------------------ surfaces
/**
 * A surface for any terrain given as a height function (the moor's rolling ground, a heightmap, a plane). Stamps are placed by (x, z); the ray marcher finds where the pointer meets the ground.
 *   heightAt(x, z), gradAt?(x, z) -> [dh/dx, dh/dz]   objects: [{ id, cls, x, z, r, h, y }] the things that stand on it (r = footprint radius, y = base height, h = height above it)
 * For a scene made of meshes use meshSurface() in brush-render.js (a THREE raycaster behind the same three methods).
 */
export function heightfieldSurface({ heightAt, gradAt, objects = [], tmax = 600 }) {
  const grad = gradAt ?? ((x, z, e = 0.3) => [(heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e), (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e)]);
  const normalAt = (x, z) => { const [gx, gz] = grad(x, z), l = Math.hypot(gx, 1, gz); return [-gx / l, 1 / l, -gz / l]; };
  const S = {
    objects, heightAt, normalAt,
    sample(x, z) { return { x, y: heightAt(x, z), z, n: normalAt(x, z) }; },
    /** ray o + t d -> { p, n, obj?, t } : the ground point (or, when the pointer is on an object, the ground under the point it touches) and the object */
    raycast(o, d) {
      let obj = null, tObj = Infinity;
      for (const b of objects) {                                                    // a vertical cylinder from the base up (the grey proxy's footprint)
        const ox = o[0] - b.x, oz = o[2] - b.z, a = d[0] * d[0] + d[2] * d[2]; if (a < 1e-9) continue; const bq = ox * d[0] + oz * d[2], c = ox * ox + oz * oz - (b.r * 1.15) ** 2, disc = bq * bq - a * c; if (disc < 0) continue;
        const t = (-bq - Math.sqrt(disc)) / a; if (t < 0 || t > tmax) continue; const y = o[1] + d[1] * t; if (y < b.y - 0.3 || y > b.y + b.h + 0.3) continue; if (t < tObj) { tObj = t; obj = b; } }
      let t = 0, prev = 0, hit = -1; const f = (tt) => o[1] + d[1] * tt - heightAt(o[0] + d[0] * tt, o[2] + d[2] * tt);
      if (f(0) < 0) return null;
      for (let k = 0; k < 900 && t < tmax; k++) { const step = Math.max(0.04, 0.012 * t); prev = t; t += step; if (f(t) <= 0) { hit = t; break; } }
      if (hit < 0) { if (obj) { const x = o[0] + d[0] * tObj, z = o[2] + d[2] * tObj; return { p: [x, heightAt(x, z), z], n: normalAt(x, z), obj, t: tObj, onObj: true }; } return null; }
      let a = prev, b = hit; for (let k = 0; k < 14; k++) { const m = (a + b) / 2; if (f(m) > 0) a = m; else b = m; } t = (a + b) / 2;
      if (obj && tObj < t) { const x = o[0] + d[0] * tObj, z = o[2] + d[2] * tObj; return { p: [x, heightAt(x, z), z], n: normalAt(x, z), obj, t: tObj, onObj: true }; }
      const x = o[0] + d[0] * t, z = o[2] + d[2] * t; return { p: [x, heightAt(x, z), z], n: normalAt(x, z), obj: obj && Math.hypot(x - obj.x, z - obj.z) < obj.r * 1.9 ? obj : null, t };
    },
    /** objects whose footprint touches the disc (x, z, r) */
    objectsIn(x, z, r) { return objects.filter((b) => Math.hypot(b.x - x, b.z - z) < r + b.r); },
  };
  return S;
}

// ------------------------------------------------------------------------------------------------ the brush
export const BRUSH_DEFAULTS = {
  mode: 'paint',                      // paint | skirt | erase | smooth | thin
  radius: 2.5,                        // m
  density: 2.2,                       // stamps per m2 at the centre (a cap: painting again does not pile up)
  sizeMin: 0.7, sizeMax: 1.35,        // scale range (1 = the class's natural size)
  edge: 0.55,                         // 0..1 how much the edge of the disc thins and shrinks
  variation: 0.35,                    // 0..1 amount of variant() per stamp
  align: 0,                           // 0 upright .. 1 follows the surface normal
  spacing: 0.7,                       // minimum distance between stamps as a share of their footprint (blue noise)
  cluster: 0.3,                       // 0 even .. 1 tight clumps
  yaw: 'random',                      // random | fixed
  skirt: { rings: 4, gap: 0.12, ladder: 0.7, density: 1, rel: 0.2, jitter: 0.3 },
  smooth: 0.5, thin: 0.5, eraseOnly: 'all',
};

/**
 * surface: { sample(x, z), raycast(o, d), objects }   opts: { palette: [{ id, recipe, cls?, size?, weight }], seed, settings }
 * brush.settings is a live object; palette entries can be added, removed and re-weighted any time.
 */
export function createBrush(layer, surface, opts = {}) {
  const B = { settings: { ...BRUSH_DEFAULTS, skirt: { ...BRUSH_DEFAULTS.skirt }, ...(opts.settings ?? {}) }, palette: opts.palette ?? [], surface, layer, seed: opts.seed ?? 1, stroke: null, last: null, strokes: 0 };
  const S = () => B.settings, pick = (rng) => { const ws = B.palette.filter((e) => e.weight > 0); if (!ws.length) return null; let t = rng() * ws.reduce((s, e) => s + e.weight, 0); for (const e of ws) { t -= e.weight; if (t <= 0) return e; } return ws[ws.length - 1]; };
  const mk = (e, x, z, s, rng, e01) => {                                          // make one stamp on the ground at (x, z), or null if there is no ground
    const g = surface.sample(x, z); if (!g) return null; const pi = layer.paletteIndex(e), al = S().align, up = al > 0.02 ? normalize([lerp(0, g.n[0], al), lerp(1, g.n[1], al), lerp(0, g.n[2], al)]) : null;
    return { p: pi, x, y: g.y, z, s, yaw: S().yaw === 'fixed' ? 0 : rng() * TAU, seed: 1 + Math.floor(rng() * 99999), a: S().variation, ...(up ? { u: up } : {}), _e: e01 };
  };
  const sizeOf = (e) => e.size ?? layer.palette[layer.paletteIndex(e)].size, clsOfE = (e) => e.cls ?? CLASS_OF_RECIPE[e.recipe] ?? 'small';
  const fits = (e, x, z, sc, minShare) => {                                        // spacing against the stamps already there: centres at least minShare x the sum of the footprints apart
    const rad = stampRadius(clsOfE(e), sizeOf(e) * sc);
    for (const o of layer.near(x, z, rad + layer.maxR + 0.05)) { const d = Math.hypot(o.x - x, o.z - z); if (d < (rad + layer.radiusOf(o)) * minShare) return false; }
    return true;
  };
  const densityAt = (x, z, rho) => layer.near(x, z, rho).length / (Math.PI * rho * rho);
  const A = { x: 0, z: 0 };
  /** one dab of paint at c (a disc of radius r): darts, rejected by spacing, edge falloff and the density cap */
  function dabPaint(c, rng, add) {
    const s = S(), r = s.radius, cap = s.density, area = Math.PI * r * r, nTry = Math.min(900, Math.ceil(cap * area * 2.2 + 3)), cl = clamp(s.cluster, 0, 1), rho = Math.max(0.35, 0.9 / Math.sqrt(cap)), centres = [];
    for (let k = 0; k < nTry; k++) {
      let x, z;
      if (cl > 0.02 && centres.length && rng() < cl * 0.9) { const q = centres[Math.floor(rng() * centres.length)], sig = (0.1 + 0.25 * (1 - cl)) * r + 0.1; x = q[0] + gauss(rng) * sig; z = q[1] + gauss(rng) * sig; }
      else { const a = rng() * TAU, d = Math.sqrt(rng()) * r; x = c[0] + Math.cos(a) * d; z = c[1] + Math.sin(a) * d; if (cl > 0.02 && rng() < cl * 0.35) centres.push([x, z]); }
      const dd = Math.hypot(x - c[0], z - c[1]); if (dd > r) continue; const e01 = dd / r;
      if (rng() < s.edge * sstep(0.35, 1, e01) * 0.95) continue;                                                       // the edge thins out
      const ent = pick(rng); if (!ent) return; let sc = lerp(s.sizeMin, s.sizeMax, Math.pow(rng(), 1.2)) * (1 - 0.6 * s.edge * sstep(0.3, 1, e01)); sc = Math.max(0.05, sc);
      const minShare = s.spacing * (1 - 0.65 * cl); if (!fits(ent, x, z, sc, minShare)) continue;
      if (densityAt(x, z, rho) > cap * 1.05) continue;
      const st = mk(ent, x, z, sc, rng, e01); if (st) { layer.addStamp(st); add.push(st); }
    }
  }
  /** a skirt around one object: rings at growing distance, each ring a step shorter (the height ladder), tallest at the foot */
  function skirtAround(obj, rng, add) {
    const k = S().skirt, ents = B.palette.filter((e) => e.weight > 0); if (!ents.length) return 0; let n = 0, rho = obj.r + k.gap + 0.1;
    const top = k.rel * Math.max(0.6, obj.h);                                       // the first ring's size (m), a share of the object's height
    for (let ring = 0; ring < k.rings; ring++) {
      const size = Math.max(0.1, top * Math.pow(k.ladder, ring)), step = Math.max(0.08, size * 0.9 / Math.max(0.3, k.density)), m = Math.max(3, Math.round(TAU * rho / step)), off = rng() * TAU;
      for (let i = 0; i < m; i++) {
        const a = off + (i + (rng() - 0.5) * k.jitter) / m * TAU, rr = rho + (rng() - 0.5) * k.jitter * step, x = obj.x + Math.cos(a) * rr, z = obj.z + Math.sin(a) * rr, ent = pick(rng);
        const sc = clamp(size / sizeOf(ent) * lerp(S().sizeMin, S().sizeMax, rng()), 0.12, 6); if (!fits(ent, x, z, sc, S().spacing * 0.8)) continue;
        const st = mk(ent, x, z, sc, rng, ring / Math.max(1, k.rings)); if (st) { layer.addStamp(st); add.push(st); n++; }
      }
      rho += Math.max(0.12, size * (0.55 + 0.45 * k.ladder));
    }
    return n;
  }
    function dabErase(c, rng, only) {
    const s = S(), r = s.radius; for (const st of layer.near(c[0], c[1], r)) { if (only && !only.has(layer.palette[st.p]?.id)) continue; const e = Math.hypot(st.x - c[0], st.z - c[1]) / r; if (rng() < 1 - s.edge * 0.8 * sstep(0.5, 1, e)) layer.delStamp(st); }
  }
  function dabThin(c, rng) {
    const s = S(), r = s.radius, list = layer.near(c[0], c[1], r), nn = list.map((a) => { let m = 1e9; for (const b of layer.near(a.x, a.z, 1.5)) if (b !== a) m = Math.min(m, Math.hypot(a.x - b.x, a.z - b.z) - layer.radiusOf(a) - layer.radiusOf(b)); return [a, m]; }).sort((p, q) => p[1] - q[1]);
    const take = Math.round(nn.length * s.thin * 0.25 * (0.5 + rng())); for (let i = 0; i < take; i++) { const st = nn[i][0]; if (layer.stamps.has(st.id)) layer.delStamp(st); }
  }
  function dabSmooth(c, rng) {
    const s = S(), r = s.radius, k = s.smooth, list = layer.near(c[0], c[1], r); if (list.length < 2) return;
    const out = list.map((a) => { let sw = 0, ss = 0, px = 0, pz = 0; for (const b of layer.near(a.x, a.z, 1.4)) { if (b === a) continue; const dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz) || 1e-3, w = 1 / (0.2 + d); sw += w; ss += w * b.s; const need = (layer.radiusOf(a) + layer.radiusOf(b)) * s.spacing; if (d < need) { px += dx / d * (need - d) * 0.5; pz += dz / d * (need - d) * 0.5; } }
      const e = Math.hypot(a.x - c[0], a.z - c[1]) / r, w = k * (1 - sstep(0.4, 1, e)) * 0.5; return [a, sw ? lerp(a.s, ss / sw, w) : a.s, a.x + px * w, a.z + pz * w]; });
    for (const [a, sc, x, z] of out) { if (Math.abs(sc - a.s) < 0.004 && Math.hypot(x - a.x, z - a.z) < 0.004) continue; const g = surface.sample(x, z); if (g) layer.modStamp(a, { x, z, y: g.y, s: sc }); }
  }
  const only = () => { const o = S().eraseOnly; return o === 'selected' ? new Set(B.palette.filter((e) => e.weight > 0).map((e) => e.id)) : null; };
  const rngFor = () => mulberry(hashSeed('stroke' + B.strokes, B.seed));
  /** start a stroke at a hit ({ p, n, obj }) */
  B.queue = [];   /* fix4-budgets: strokes begun while one replays, in order */
  B.begin = (hit, mode) => {
    if (B.stroke || !hit) return false;
    /*
 * fix4-budgets: a stroke begun while the last one still replays its held dabs is QUEUED behind it, never ignored: its dabs are held (same caps), its op is made now and
 * becomes the layer's when its turn comes (B.queue, at most BRUSH_HOLD.strokes; past that the begin is refused, counted in busyBegins)
 */
    if (B.finishing || B.queue.length) {
      if (B.queue.length >= BRUSH_HOLD.strokes) { B.busyBegins = (B.busyBegins ?? 0) + 1; return false; }
      B.strokes++; const m = mode ?? S().mode, st = { mode: m, rng: rngFor(), added: [], skirted: new Set(), r: S().radius, last: null, dist: 0, t: 0, queued: true, held: [] };
      st.op = { k: m === 'skirt' ? 'skirt' : m, r: S().radius, dabs: [], add: [], del: [], mod: [] }; B.queue.push(st); B.queuedStrokes = (B.queuedStrokes ?? 0) + 1; B.stroke = st; hold(st, hit); return true;
    }
    B.strokes++;
    const m = mode ?? S().mode, st = { mode: m, rng: rngFor(), added: [], skirted: new Set(), r: S().radius, last: null, dist: 0, t: 0 };
    B.stroke = st; layer.beginOp(m === 'skirt' ? 'skirt' : m, { r: S().radius, dabs: [] }); B.dab(hit); return true;
  };
  /** one dab at the hit */
  B.dab = (hit) => {
    const st = B.stroke; if (!st || !hit) return;
    if (st.queued || (st.held?.length && st.mode !== 'paint' && st.mode !== 'skirt')) { hold(st, hit); return; }   /* fix4-budgets: a queued stroke holds every dab, in order (an erase too), until its turn */
    /*
 * a dab past maxQueued is HELD, not dropped. It waits in the stroke, in order, and runs before the next dab once the queue has drained (or at the
 * stroke's end), on the stroke's own random stream, so an identical gesture ends with the same stamps whatever the page's load was. Counted (heldDabs), shown (catchingUp, the paint panel chip)
 */
    if (st.mode === 'paint' || st.mode === 'skirt') {
      if ((B.admission ?? globalThis[ADMIT_KEY])?.over?.()) { hold(st, hit); return; }
      if (st.held?.length) { B.drain(); if (st.held.length) { hold(st, hit); return; } }   /* fix4-budgets: still behind: this dab waits after the held ones (the order holds) */
    }
    applyDab(st, hit);
  };
  /*
 * "held-dab skirt replays read surface.objectsIn at replay time, and a long press while the queue is over grows st.held every 90 ms, all replayed on
 * pointer-up"):
 * - THE OBJECTS ARE READ WHEN THE DAB COMES:
 * - HELD DABS ARE CAPPED AND COALESCED: a dab on the spot of the last held one (a pointer held still: B.hold every 90 ms) adds a repeat to it, at most BRUSH_HOLD.repeats; past BRUSH_HOLD.max
 * held dabs a new one is REFUSED, counted (B.heldRefused) and the stroke says so (st.heldFull, catchingUp stays on): never a list that grows for ever;
 * - THE END NEVER DRAINS IN ONE TASK: end() closes the input and replays what is held over frames, a slice of at most BRUSH_HOLD.sliceMs a frame (B.finishing, catchingUp); the stroke's op is in
 * the history from end() on (layer.commitOpen) and closes after the last dab, so undo order holds; an undo, a load or a clear meanwhile drops the dabs not yet replayed (B.heldDropped), and a
 * new stroke waits until it closes (begin answers false, B.busyBegins)
 */
  const snapObjs = (hit, c) => { const out = []; const seen = new Set(); for (const o of [hit.obj, ...(surface.objectsIn?.(c[0], c[1], S().radius * 0.6) ?? [])]) { if (!o || seen.has(o.id)) continue; seen.add(o.id); out.push({ id: o.id, x: o.x, z: o.z, r: o.r, h: o.h, y: o.y, cls: o.cls }); } return out; };
  function hold(st, hit) {
    const p = hit.p, c = [p[0], p[2]], H = (st.held ??= []), last = H[H.length - 1], near = Math.max(0.05, S().radius * 0.06);
    st.last = c; B.heldAt = Date.now();
    if (last && Math.hypot(last.p[0] - p[0], last.p[2] - p[2]) < near && st.mode === last.mode) { if ((last.n ?? 1) < BRUSH_HOLD.repeats) { last.n = (last.n ?? 1) + 1; B.heldDabs = (B.heldDabs ?? 0) + 1; } else B.coalescedDabs = (B.coalescedDabs ?? 0) + 1; return; }
    if (H.length >= BRUSH_HOLD.max) { st.heldFull = true; B.heldRefused = (B.heldRefused ?? 0) + 1; return; }
    H.push({ p: [p[0], p[1], p[2]], mode: st.mode, n: 1, objs: st.mode === 'skirt' ? snapObjs(hit, c) : null }); B.heldDabs = (B.heldDabs ?? 0) + 1;
  }
  const runHeld = (st, d) => { for (let k = 0; k < (d.n ?? 1); k++) applyDab(st, d); };
  /** run the dabs a stroke held while the queue was over, in order, while the queue has room; returns how many ran */
  B.drain = () => {
    const st = B.stroke; if (!st?.held?.length) return 0; let n = 0;
    while (st.held.length) { if ((B.admission ?? globalThis[ADMIT_KEY])?.over?.()) break; const d = st.held.shift(); runHeld(st, d); n += d.n ?? 1; }
    B.replayedDabs = (B.replayedDabs ?? 0) + n; return n;
  };
  function applyDab(st, hit) {
    const c = [hit.p[0], hit.p[2]];
    layer.pending.dabs.push(c); st.last = c;
    if (st.mode === 'paint') dabPaint(c, st.rng, st.added);
    else if (st.mode === 'erase') dabErase(c, st.rng, only());
    else if (st.mode === 'thin') dabThin(c, st.rng);
    else if (st.mode === 'smooth') dabSmooth(c, st.rng);
    else if (st.mode === 'skirt') {
      const objs = new Set(); if (hit.objs) for (const o of hit.objs) objs.add(o); else { if (hit.obj) objs.add(hit.obj); for (const o of surface.objectsIn?.(c[0], c[1], S().radius * 0.6) ?? []) objs.add(o); }   /* fix4-budgets: a held dab's objects as they were */
      for (const o of objs) { if (st.skirted.has(o.id)) continue; st.skirted.add(o.id); skirtAround(o, st.rng, st.added); }
    }
  }
  /** the pointer moved: dab again once it has travelled a fraction of the radius */
  B.move = (hit) => {
    const st = B.stroke; if (!st || !hit) return; const c = [hit.p[0], hit.p[2]]; const step = Math.max(0.12, S().radius * (st.mode === 'paint' ? 0.28 : 0.2));
    if (!st.last || Math.hypot(c[0] - st.last[0], c[1] - st.last[1]) >= step) B.dab(hit);
  };
  /** the pointer is held still: keep painting up to the density cap (call about every 90 ms) */
  B.hold = (hit) => { const st = B.stroke; if (st && hit && (st.mode === 'paint' || st.mode === 'smooth' || st.mode === 'thin' || st.mode === 'erase')) B.dab(hit); };
  /* true while dabs are being skipped (over 6000 stamps wait to be built) or were skipped in the last 1.5 s: the panel's "Catching up" chip */
  B.catchingUp = () => !!(B.admission ?? globalThis[ADMIT_KEY])?.over?.() || !!B.stroke?.held?.length || !!B.finishing || B.queue.length > 0 || Date.now() - (B.heldAt ?? 0) < 1500;
  /* the dabs a stroke still holds belong to it (and to its undo): they run before the op closes; their GPU work then waits its turn in the admission like any batch */
  const closeOp = (op) => { if (op) for (const x of op.add) delete x._e; return op; };
  B.end = () => {
    const st = B.stroke; if (!st) return null; B.stroke = null;
    if (st.queued) { st.ended = true; st.op.open = true; layer.ops.push(st.op); layer.redoStack.length = 0; return st.op; }   /* fix4-budgets: a queued stroke's op is in the history now, in order; it runs on its turn */
    if (!st.held?.length) return closeOp(layer.endOp());
    /* fix4-budgets: the held dabs replay over frames; the op is in the history now and closes after the last one */
    const op = layer.commitOpen(); replay(st, op); return op;
  };
  /* replay a stroke's held dabs over frames (slices of BRUSH_HOLD.sliceMs); then the next queued stroke takes its turn. An undo, load or clear meanwhile drops this one's rest and every queued one */
  function replay(st, op) {
    B.finishing = st; B.finishedLate = (B.finishedLate ?? 0) + 1; let fin = null; B.finishedP = new Promise((r) => { fin = r; });
    const stop = (why) => { if (B.finishing !== st) return; B.finishing = null; const left = st.held?.reduce((n, d) => n + (d.n ?? 1), 0) ?? 0; if (left) B.heldDropped = (B.heldDropped ?? 0) + left; st.held = null; layer.closeOpen(op); closeOp(op); st.endWhy = why; B.finishedP = null; B.lastFinish = why;
      if (why === 'done') nextQueued(); else dropQueued(); fin(why); };
    layer.onOpenStop = (why) => stop(why);
    const tick = () => { if (B.finishing !== st) return; const t0 = Date.now(); let n = 0;
      while (st.held?.length && (n === 0 || Date.now() - t0 < BRUSH_HOLD.sliceMs)) { const d = st.held.shift(); runHeld(st, d); n += d.n ?? 1; }
      B.replayedDabs = (B.replayedDabs ?? 0) + n; if (st.held?.length) { later(tick); return; } stop('done'); };
    later(tick);
  }
  /** the next queued stroke's turn: its op becomes the layer's; ended with held dabs: replayed; ended with none: closed; still being drawn: it goes on as a stroke under load */
  function nextQueued() {
    const st = B.queue.shift(); if (!st) return; st.queued = false; layer.pending = st.op;
    if (!st.ended) { st.op.open = false; return; }
    if (st.held?.length) { replay(st, st.op); return; }
    layer.closeOpen(st.op); closeOp(st.op); nextQueued();
  }
  function dropQueued() { for (const q of B.queue) { const left = q.held?.reduce((n, d) => n + (d.n ?? 1), 0) ?? 0; if (left) B.heldDropped = (B.heldDropped ?? 0) + left; q.held = null; q.op.open = false; if (B.stroke === q) B.stroke = null; } B.queue.length = 0; }
  /** a promise: every ended stroke's held dabs replayed and its op closed ('done'), or stopped ('undo', 'clear'); resolves at once when nothing is finishing */
  B.finished = async () => { let w = B.lastFinish ?? 'none'; while (B.finishedP || B.queue.some((q) => q.ended)) { if (B.finishedP) w = await B.finishedP; else await new Promise((r) => setTimeout(r, 0)); } return w; };
  const later = (fn) => { if (typeof requestAnimationFrame === 'function') { let d = false; const go = () => { if (!d) { d = true; fn(); } }; requestAnimationFrame(go); setTimeout(go, 50); } else setTimeout(fn, 0); };
  B.cancel = () => { if (B.stroke) { B.stroke.held = null; B.end(); layer.undo(); layer.redoStack.pop(); } };
  /** where a skirt would go if you clicked on `obj` (rings of points, for the cursor preview): [{ r, n, scale }] */
  B.skirtPreview = (obj) => {
    const k = S().skirt, out = []; if (!obj || !B.palette.some((e) => e.weight > 0)) return out; const top = k.rel * Math.max(0.6, obj.h); let rho = obj.r + k.gap + 0.1;
    for (let ring = 0; ring < k.rings; ring++) { const size = Math.max(0.1, top * Math.pow(k.ladder, ring)); out.push({ r: rho, size }); rho += Math.max(0.12, size * (0.55 + 0.45 * k.ladder)); }
    return out;
  };
  return B;
}
const normalize = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const gauss = (rng) => (rng() + rng() + rng() + rng() - 2) * 1.7;

// ------------------------------------------------------------------------------------------------ the shared edit admission
/*
 * ONE QUEUE FOR THE GPU WORK AN EDIT STARTS: a brush flush, a painting loaded, a compaction, a big undo or redo. A long stroke used to build every pending group at once (up to 900 stamps a
 * batch, several groups in one frame), a load one batch per 50 ms whatever its size, and an undo of a group recreated all of it in one go. Now each job says what it costs (bytes it may
 * allocate, first draws it makes, solvers it starts) and a step admits jobs in order until the step's budget is spent; it used to
 * run alone, over the budget). One step per drawn frame (frameOf: the page's drawn-frame clock, speed/drawn-frame.js frameNow, by default; no longer the first paint renderer's
 * info.frame, which stopped when that renderer did and left every edit on the 1 s stale fallback), armed with rAF plus a 60 ms timer. A job enqueued with front: true (an undo or redo part) goes
 * ahead of the queued batches of a load (8c), first in first out among the front ones. What a step admits is reported to the GPU admission (speed/gpu-admit.js report).
 * Deferrable jobs (compaction) wait while anything says it is busy: a hold('capture'), pipelines compiling, uploads queued in the write governor, a still settling. A deferrable job held past deferMaxMs ends expired. Every job ends ran, cancelled, expired or refused (job.state; onCancel(state) for all but ran).
 * const A = editAdmission();   A.enqueue({ owner, cost: { bytes, firsts, solvers }, run, deferrable, split(budget) -> [parts], onCancel(state) })  -> job (job.cancel())   await A.take(cost) -> true admitted, false otherwise   A.fits(cost)   A.cancelOwner(owner)
 * A.hold(reason) / A.release(reason)   A.addBusy(fn)   A.note(owner, stamps)   A.over()   A.stats
 * Pure: no three, no DOM; a fake clock and pump() drive it in Node.
 */
/** the held dabs of a stroke (fix4-budgets, prose-7): at most max held, a still pointer's repeats coalesced up to repeats each, replayed at the end in slices of sliceMs a frame */
export const BRUSH_HOLD = { max: 96, repeats: 4, sliceMs: 6, strokes: 4 };   /* strokes: how many strokes may queue behind one that replays */
export const ADMIT = { bytes: 16 << 20, firsts: 1, solvers: 1, maxQueued: 6000, staleMs: 1000, deferMaxMs: 60000 };   /* deferMaxMs: a deferrable job held that long by a busy page ends, cancelled (a terminal state, counted) */
/** a conservative guess of the GPU bytes one stamp of a class can allocate once grown (strands, instance rows, its share of a field's pools) */
export const BYTES_OF_CLASS = { clump: 48 << 10, mound: 48 << 10, carpet: 64 << 10, small: 96 << 10, bulb: 96 << 10, floater: 128 << 10, hero: 256 << 10, 'hero-lying': 256 << 10, tree: 1 << 20, 'tree-far': 512 << 10 };
export const stampBytes = (cls) => BYTES_OF_CLASS[cls] ?? (128 << 10);
/** how many stamps of a class one batch may hold so that it fits one step's byte budget (at least 1, at most `most`) */
export const stampsPerBatch = (cls, most = 900, budget = ADMIT.bytes) => Math.max(1, Math.min(most, Math.floor(budget / stampBytes(cls))));
const ADMIT_KEY = Symbol.for('lens.editAdmit');
export function editAdmission(g = globalThis, o = {}) {
  if (g[ADMIT_KEY] && !o.fresh) return g[ADMIT_KEY];
  const now = o.now ?? (() => (globalThis.performance ?? Date).now()), raf = o.raf ?? (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null), timer = o.setTimeout ?? setTimeout;
  const A = {
    budget: { ...ADMIT, ...(o.budget ?? {}) }, jobs: [], holds: new Map(), busyFns: new Set(), queued: new Map(), frameOf: o.frameOf ?? (() => frameNow()), lastFrame: null, lastStepAt: 0, armed: false, manual: !!o.manual,
    stats: { steps: 0, ran: 0, cancelled: 0, deferred: 0, waitedFrame: 0, staleSteps: 0, maxBytesStep: 0, maxFirstsStep: 0, maxSolversStep: 0, maxJobs: 0, errors: 0 },
  };
  const costOf = (c = {}) => ({ bytes: Math.max(0, +c.bytes || 0), firsts: Math.max(0, +c.firsts || 0), solvers: Math.max(0, +c.solvers || 0) });
  A.busy = () => { if (A.holds.size) return true; for (const f of A.busyFns) { try { if (f()) return true; } catch (e) { /* a busy probe failed: not busy */ } } return false; };
  A.hold = (reason = 'hold') => { A.holds.set(reason, (A.holds.get(reason) ?? 0) + 1); };
  A.release = (reason = 'hold') => { const n = (A.holds.get(reason) ?? 0) - 1; if (n > 0) A.holds.set(reason, n); else A.holds.delete(reason); A.arm(); };
  A.addBusy = (fn) => { A.busyFns.add(fn); return () => A.busyFns.delete(fn); };
  /** an owner says how many stamps it holds that are not built yet; over() is true past maxQueued (the brush then skips dabs until the queue drains) */
  A.note = (owner, n) => { if (n > 0) A.queued.set(owner, n); else A.queued.delete(owner); };
  A.queuedStamps = () => { let n = 0; for (const v of A.queued.values()) n += v; return n; };
  A.over = () => A.queuedStamps() >= A.budget.maxQueued;
  /* does a cost fit ONE step's whole budget? A job that does not is split (j.split) or refused BEFORE it is queued: no first job of a step runs over the budget any more */
  A.fits = (c) => { const k = costOf(c), b = A.budget; return k.bytes <= b.bytes && k.firsts <= b.firsts && k.solvers <= b.solvers; };
  /* every job ends in exactly one terminal state: 'ran', 'cancelled' (its owner, a load, a dispose), 'expired' (deferred past deferMaxMs by a busy page), 'refused' (over one step's budget and
     not splittable). onCancel(state) is told for every state but 'ran' (A.take resolves false): a wait, a timeout or a refusal is never a turn */
  const end = (job, state) => { if (job.done || job.cancelled) return false; job.cancelled = true; job.state = state; A.stats[state] = (A.stats[state] ?? 0) + 1; try { job.onCancel?.(state); } catch (e) { /* the owner's hook */ } return true; };
  A.enqueue = (j) => {
    const job = { owner: j.owner ?? null, cost: costOf(j.cost), run: j.run, deferrable: !!j.deferrable, front: !!j.front, label: j.label ?? '', cancelled: false, done: false, state: 'queued', onCancel: j.onCancel ?? null };
    job.cancel = () => end(job, 'cancelled');
    /*
 * an ATOM (j.alone: one stamp, one undo part) that cannot be cut and is over a step's whole budget is not
 * refused: it runs ALONE, as the only job of its own step (charged the whole step; its real cost reported), counted in stats.alone and told to the owner (onAlone). A saved painting with such
 * a stamp still builds it; a non-atomic job over the budget is still split or refused as before
 */
    /*
 * ALONE NEEDS A PRODUCER THAT PACES. A job over the step's budget runs alone only when it
 * is j.paced (its producer slices its own GPU work: a carpet rebuild through admitMake and its cell pump); the step then gates its START, charged the whole step, and the producer reports what it
 * sends as it sends it (the step reports nothing more for it). An alone job that is not paced is split or refused like any other: nothing runs over the budget on a promise (stats.aloneRefused)
 */
    if (!A.fits(job.cost) && j.alone && j.paced) { job.real = job.cost; job.cost = { bytes: A.budget.bytes, firsts: A.budget.firsts, solvers: A.budget.solvers }; job.alone = true; job.paced = true; A.stats.alone = (A.stats.alone ?? 0) + 1; try { j.onAlone?.(job.real); } catch (e) { /* the owner's hook */ } }
    else if (!A.fits(job.cost) && j.alone) A.stats.aloneRefused = (A.stats.aloneRefused ?? 0) + 1;
    if (!A.fits(job.cost)) {
      const parts = typeof j.split === 'function' ? j.split(A.budget) : null;
      if (Array.isArray(parts) && parts.length > 1) { A.stats.split = (A.stats.split ?? 0) + 1; job.state = 'split'; job.done = true; job.parts = parts.map((p) => A.enqueue({ owner: job.owner, deferrable: job.deferrable, front: job.front, label: job.label, ...p })); return job; }
      A.stats.refusedCost = { ...job.cost }; queueMicrotask(() => end(job, 'refused')); console.warn('[edit-admission] refused: one job over a step\'s budget that cannot be split', job.label, job.cost); return job;   /* told on the next microtask, so a caller can still set onCancel */
    }
    if (job.front) { const at = A.jobs.findIndex((x) => !x.front && !x.done && !x.cancelled); if (at < 0) A.jobs.push(job); else A.jobs.splice(at, 0, job); } else A.jobs.push(job); A.stats.maxJobs = Math.max(A.stats.maxJobs, A.jobs.length); A.arm(); return job; };
  /** wait for a turn: resolves true when a step admits this cost, false when the job ends any other way (cancelled, expired, refused): for awaiting code, the undo history */
  A.take = (cost, opts = {}) => new Promise((res) => { const job = A.enqueue({ ...opts, cost, run: () => res(true) }); if (job.parts) { res(false); return; } job.onCancel = () => res(false); });
  A.cancelOwner = (owner) => { let n = 0; for (const j of A.jobs) if (j.owner === owner && !j.done && !j.cancelled) { end(j, 'cancelled'); n++; } A.jobs = A.jobs.filter((j) => !j.cancelled); A.queued.delete(owner); return n; };
  A.pending = (owner) => A.jobs.reduce((n, j) => n + (!j.cancelled && !j.done && (owner === undefined || j.owner === owner) ? 1 : 0), 0);
  /** one step: admit jobs in order while the budget lasts. Returns how many ran. */
  A.pump = () => {
    A.jobs = A.jobs.filter((j) => !j.cancelled && !j.done); if (!A.jobs.length) return 0;
    const t = now(), f = A.frameOf ? A.frameOf() : null;
    if (f != null && f === A.lastFrame) { if (t - A.lastStepAt < A.budget.staleMs) { A.stats.waitedFrame++; A.arm(); return 0; } A.stats.staleSteps++; }     /* no drawn frame since the last step: wait (a page that stopped drawing for a second still moves on) */
    A.lastFrame = f; A.lastStepAt = t; A.stats.steps++;
    const left = { ...A.budget }, used = { bytes: 0, firsts: 0, solvers: 0 }, busy = A.busy(); let ran = 0;
    for (const j of A.jobs) {
      if (j.cancelled || j.done) continue; if (j.deferrable && busy) { A.stats.deferred++; j.deferSince ??= t; if (t - j.deferSince > A.budget.deferMaxMs) { end(j, 'expired'); A.stats.deferExpired = (A.stats.deferExpired ?? 0) + 1; } continue; }
      const fits = j.cost.bytes <= left.bytes && j.cost.firsts <= left.firsts && j.cost.solvers <= left.solvers; if (!fits) break;   /* in order: the first that does not fit ends the step (every queued job fits a whole step: enqueue split or refused the rest) */
      j.done = true; j.state = 'ran'; ran++; A.stats.ran++; left.bytes -= j.cost.bytes; left.firsts -= j.cost.firsts; left.solvers -= j.cost.solvers; used.bytes += j.paced ? 0 : j.cost.bytes; used.firsts += j.cost.firsts; used.solvers += j.cost.solvers;
      try { j.run(); } catch (e) { A.stats.errors++; console.warn('[edit-admission] a job failed', j.label, e?.message ?? e); }
    }
    if (used.bytes > 0) reportWork('edits', { bytes: used.bytes });   /* the one ledger sees the step (audit-review-fix 6) */
    A.stats.maxBytesStep = Math.max(A.stats.maxBytesStep, used.bytes); A.stats.maxFirstsStep = Math.max(A.stats.maxFirstsStep, used.firsts); A.stats.maxSolversStep = Math.max(A.stats.maxSolversStep, used.solvers);
    A.jobs = A.jobs.filter((j) => !j.cancelled && !j.done); if (A.jobs.length) A.arm(); return ran;
  };
  A.arm = () => { if (A.manual || A.armed || !A.jobs.length) return; A.armed = true; let fired = false; const go = () => { if (fired) return; fired = true; A.armed = false; A.pump(); }; if (raf) raf(go); timer(go, 60); };
  if (!o.fresh) g[ADMIT_KEY] = A; return A;
}

// ------------------------------------------------------------------------------------------------ learning from strokes: the fill style
/*
 * What a paint layer says, as numbers a fill rule can use.
 * ctx: { objects: [{ id, cls, x, z, r, h }], camera: { x, z }, presets: { [id]: { recipe, cls, name? } }, terrain?: { heightAt }, cellSize?: 0.5 }
 * The painted domain is the union of the dabs of the paint and skirt strokes, so a density is stamps per m2 of painted ground.
 */
export function learnFillStyle(layer, ctx = {}) {
  const cellSize = ctx.cellSize ?? 0.5, objs = (ctx.objects ?? []).map((o) => ({ ...o })), cam = ctx.camera ?? { x: 0, z: 0 }, stamps = [...layer.stamps.values()];
  const pal = layer.palette.map((e, i) => ({ i, id: e.id, recipe: e.recipe, cls: ctx.presets?.[e.id]?.cls ?? e.cls, size: e.size }));
  const out = { format: FILL_FORMAT, scene: layer.scene, source: { stamps: stamps.length, strokes: layer.ops.length, kinds: countBy(layer.ops, (o) => o.k) }, presets: [], classes: {}, density: {}, ladder: null, clusters: null, scale: null, mixBySize: [], mixByElevation: [], mixByDistance: [], params: {} };
  if (!stamps.length) return out;
  const hOf = (st) => (pal[st.p]?.size ?? 1) * st.s, clsOf = (st) => pal[st.p]?.cls ?? 'small', radOf = (st) => stampRadius(clsOf(st), hOf(st));
  // ---- the painted domain: grid cells covered by a dab of a paint / skirt stroke (cells that are not under an object)
  const dom = new Map(), key = (i, j) => i * 73856093 ^ j * 19349663;
  for (const o of layer.ops) { if (o.k !== 'paint' && o.k !== 'skirt') continue; const r = o.r ?? 2; for (const d of o.dabs ?? []) { const i0 = Math.floor((d[0] - r) / cellSize), i1 = Math.floor((d[0] + r) / cellSize), j0 = Math.floor((d[1] - r) / cellSize), j1 = Math.floor((d[1] + r) / cellSize);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const x = (i + 0.5) * cellSize, z = (j + 0.5) * cellSize; if (Math.hypot(x - d[0], z - d[1]) <= r) dom.set(key(i, j), [x, z]); } } }
  const distObj = (x, z) => { let best = Infinity, id = null; for (const o of objs) { const d = Math.hypot(x - o.x, z - o.z) - o.r; if (d < best) { best = d; id = o.id; } } return [best, id]; };
  // a skirt's domain is the annulus round each object it was applied to, out to its farthest stamp (the dab only marks the click)
  { const reach = new Map(); for (const o of layer.ops) { if (o.k !== 'skirt') continue; for (const st of o.add) { const [d, id] = distObj(st.x, st.z); if (id != null) reach.set(id, Math.max(reach.get(id) ?? 0, d + 0.3)); } }
    for (const [id, dmax] of reach) { const ob = objs.find((q) => q.id === id), R = ob.r + dmax + cellSize; for (let i = Math.floor((ob.x - R) / cellSize); i <= Math.floor((ob.x + R) / cellSize); i++) for (let j = Math.floor((ob.z - R) / cellSize); j <= Math.floor((ob.z + R) / cellSize); j++) { const x = (i + 0.5) * cellSize, z = (j + 0.5) * cellSize, [d, nid] = distObj(x, z); if (nid === id && d <= dmax) dom.set(key(i, j), [x, z]); } } }
  const domCells = [...dom.values()].filter(([x, z]) => objs.every((o) => Math.hypot(x - o.x, z - o.z) > o.r)), cellArea = cellSize * cellSize;
  out.source.paintedAreaM2 = rd(domCells.length * cellArea, 1);
  // ---- density by distance to the nearest object's base, and to the camera
  const binned = (edges) => edges.slice(0, -1).map((a, k) => ({ d0: a, d1: edges[k + 1], area: 0, n: 0, h: 0 }));
  const oEdges = [0, 0.4, 0.9, 1.6, 2.6, 4, 6, 9, 14, 25, 60], cEdges = [0, 6, 12, 20, 35, 55, 90, 150, 300];
  const bo = binned(oEdges), bc = binned(cEdges), binOf = (edges, d) => { for (let k = 0; k < edges.length - 1; k++) if (d < edges[k + 1]) return k; return edges.length - 2; };
  for (const [x, z] of domCells) { if (objs.length) { const [d] = distObj(x, z); if (d < oEdges[oEdges.length - 1]) bo[binOf(oEdges, Math.max(0, d))].area += cellArea; } const dc = Math.hypot(x - cam.x, z - cam.z); if (dc < cEdges[cEdges.length - 1]) bc[binOf(cEdges, dc)].area += cellArea; }
  for (const st of stamps) { if (objs.length) { const [d] = distObj(st.x, st.z); if (d < oEdges[oEdges.length - 1]) { const b = bo[binOf(oEdges, Math.max(0, d))]; b.n++; b.h += hOf(st); } } const dc = Math.hypot(st.x - cam.x, st.z - cam.z); if (dc < cEdges[cEdges.length - 1]) { const b = bc[binOf(cEdges, dc)]; b.n++; b.h += hOf(st); } }
  const fin = (b) => ({ d0: b.d0, d1: b.d1, perM2: b.area > 0.5 ? rd(b.n / b.area, 3) : null, n: b.n, areaM2: rd(b.area, 1), meanH: b.n ? rd(b.h / b.n, 3) : null });
  out.density.global = rd(stamps.length / Math.max(0.5, domCells.length * cellArea), 3); out.density.byObjectDistance = bo.map(fin); out.density.byCameraDistance = bc.map(fin);
  // ---- scale: overall, per preset, and against distance to the object base (the height ladder: ln(height) falls about linearly with distance from the foot)
  const hs = stamps.map(hOf), ss = stamps.map((s) => s.s); out.scale = { height: dist(hs), scale: dist(ss), edgeFalloff: edgeFalloff(layer) };
  if (objs.length) {
    const skirted = new Set(); for (const o of layer.ops) if (o.k === 'skirt') for (const st of o.add) skirted.add(st.id); const useSkirt = skirted.size >= 20;           // a ladder is read from the skirts when there are some, else from what stands within 4 m of a foot
    const xs = [], ys = [], rel = []; for (const st of stamps) { if (useSkirt && !skirted.has(st.id)) continue; const [d, id] = distObj(st.x, st.z); if (d < (useSkirt ? 12 : 4)) { xs.push(Math.max(0, d)); ys.push(Math.log(Math.max(0.02, hOf(st)))); const o = objs.find((q) => q.id === id); rel.push(hOf(st) / Math.max(0.5, o?.h ?? 1)); } }
    if (xs.length > 8) { const f = linfit(xs, ys); out.ladder = { fromFoot: rd(Math.exp(f.b), 3), decayPerMetre: rd(Math.exp(f.a), 3), r2: rd(f.r2, 2), n: xs.length, heightOverObject: dist(rel), reach: rd(percentile(xs, 0.9), 2) }; }
  }
  // ---- clusters: single linkage with a link distance of 1.6 x the mean footprint; NN distances; Clark-Evans R (1 = random, < 1 clustered, > 1 even)
  { const link = 1.6 * (stamps.reduce((s, st) => s + radOf(st), 0) / stamps.length) + 0.1, idx = new Map(stamps.map((s, i) => [s.id, i])), par = stamps.map((_, i) => i), find = (i) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; }, nn = [];
    for (const st of stamps) { let m = Infinity; for (const b of layer.near(st.x, st.z, Math.max(link, 1.2))) { if (b === st) continue; const d = Math.hypot(st.x - b.x, st.z - b.z); if (d < m) m = d; if (d <= link) { const a = find(idx.get(st.id)), c = find(idx.get(b.id)); if (a !== c) par[a] = c; } } if (m < Infinity) nn.push(m); }
    const sizes = new Map(); stamps.forEach((_, i) => { const r = find(i); sizes.set(r, (sizes.get(r) ?? 0) + 1); }); const sz = [...sizes.values()].sort((a, b) => a - b), rho = out.density.global, expected = 0.5 / Math.sqrt(Math.max(1e-6, rho)), mnn = nn.length ? nn.reduce((a, b) => a + b, 0) / nn.length : 0;
    out.clusters = { linkDistance: rd(link, 2), count: sz.length, size: { mean: rd(sz.reduce((a, b) => a + b, 0) / sz.length, 2), p50: sz[Math.floor(sz.length / 2)], p90: sz[Math.floor(sz.length * 0.9)], max: sz[sz.length - 1] }, nnMean: rd(mnn, 3), nnShare: rd(mnn / Math.max(1e-6, mean(stamps.map(radOf))), 2), clarkEvans: rd(mnn / expected, 2), singletons: rd(sz.filter((v) => v === 1).length / sz.length, 2) };
    // the radius of a cluster: the rms distance of a stamp to its cluster centre
    const cs = new Map(); stamps.forEach((st, i) => { const r = find(i), c = cs.get(r) ?? { x: 0, z: 0, n: 0, m: [] }; c.x += st.x; c.z += st.z; c.n++; c.m.push(st); cs.set(r, c); }); let acc = 0, na = 0; for (const c of cs.values()) { if (c.n < 4) continue; const cx = c.x / c.n, cz = c.z / c.n; for (const s of c.m) acc += (s.x - cx) ** 2 + (s.z - cz) ** 2; na += c.n; } out.clusters.radius = na ? rd(Math.sqrt(acc / na), 2) : null;
  }
  // ---- the mix: per preset, per class, by height band, by elevation, by distance to the object
  const by = new Map(); for (const st of stamps) { const p = pal[st.p]; if (!p) continue; const e = by.get(p.id) ?? { id: p.id, recipe: p.recipe, cls: p.cls, n: 0, h: [] }; e.n++; e.h.push(hOf(st)); by.set(p.id, e); }
  out.presets = [...by.values()].map((e) => ({ id: e.id, recipe: e.recipe, cls: e.cls, share: rd(e.n / stamps.length, 3), n: e.n, height: dist(e.h) })).sort((a, b) => b.n - a.n);
  for (const e of out.presets) out.classes[e.cls] = rd((out.classes[e.cls] ?? 0) + e.share, 3);
  const hb = [0, 0.25, 0.5, 1, 2, 4, 8, 100]; out.mixBySize = mixBands(stamps, pal, hb, hOf);
  const ys = stamps.map((s) => s.y), y0 = Math.min(...ys), y1 = Math.max(...ys); if (y1 - y0 > 0.4) { const eb = [0, 1, 2, 3, 4].map((k) => y0 + (y1 - y0) * k / 4); eb[4] = Infinity; out.mixByElevation = mixBands(stamps, pal, eb, (s) => s.y); }
  if (objs.length) out.mixByDistance = mixBands(stamps, pal, [0, 0.9, 2.6, 6, 14, 1e9], (s) => Math.max(0, distObj(s.x, s.z)[0]), true);
  // ---- scene-fill.js parameters: the knobs of its three layers in the terms it uses (read by fillScene's `style` option when it wants them)
  const tuckBin = out.density.byObjectDistance.filter((b) => b.d1 <= 2.6 && b.perM2 != null), tuckD = tuckBin.length ? tuckBin.reduce((s, b) => s + b.perM2 * b.areaM2, 0) / Math.max(0.5, tuckBin.reduce((s, b) => s + b.areaM2, 0)) : null;
  const midBin = out.density.byObjectDistance.filter((b) => b.d0 >= 2.6 && b.d1 <= 25 && b.perM2 != null), midD = midBin.length ? midBin.reduce((s, b) => s + b.perM2 * b.areaM2, 0) / Math.max(0.5, midBin.reduce((s, b) => s + b.areaM2, 0)) : null;
  const perObj = objs.length ? stamps.filter((st) => distObj(st.x, st.z)[0] < 2.6).length / objs.length : null;
  out.params = {
    note: 'Knobs of fillScene in its own terms. classMix: the share of each class (pickCls weights); tuck: stamps per anchor and the distance band (m from the footprint) they stand in; mid: stamps per m2 and the cluster spread; band: grove sizes.',
    classMix: out.classes,
    tuck: tuckD == null ? null : { perAnchor: rd(perObj ?? 0, 1), perM2: rd(tuckD, 2), ringFrom: 0, ringTo: rd(out.ladder?.reach ?? 2.6, 2), sizeFromFoot: out.ladder?.fromFoot ?? null, sizeDecayPerMetre: out.ladder?.decayPerMetre ?? null },
    mid: midD == null && !out.clusters ? null : { perM2: midD == null ? null : rd(midD, 3), clusterSize: out.clusters?.size.mean ?? null, clusterRadius: out.clusters?.radius ?? null, clarkEvans: out.clusters?.clarkEvans ?? null },
    sizes: { height: out.scale.height, scale: out.scale.scale },
  };
  return out;
}
const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);
const countBy = (a, f) => a.reduce((m, x) => { const k = f(x); m[k] = (m[k] ?? 0) + 1; return m; }, {});
function percentile(a, p) { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : 0; }
const dist = (a) => ({ mean: rd(mean(a), 3), p10: rd(percentile(a, 0.1), 3), p50: rd(percentile(a, 0.5), 3), p90: rd(percentile(a, 0.9), 3), min: rd(Math.min(...a), 3), max: rd(Math.max(...a), 3) });
function linfit(x, y) { const n = x.length, mx = mean(x), my = mean(y); let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < n; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; } const a = sxx > 1e-9 ? sxy / sxx : 0; return { a, b: my - a * mx, r2: syy > 1e-9 ? (sxy * sxy) / (sxx * syy) : 0 }; }
function mixBands(stamps, pal, edges, f, distance) {
  const out = []; for (let k = 0; k < edges.length - 1; k++) { const sel = stamps.filter((s) => { const v = f(s); return v >= edges[k] && v < edges[k + 1]; }); if (!sel.length) continue; const sh = {}; for (const s of sel) { const id = pal[s.p]?.id; if (id) sh[id] = (sh[id] ?? 0) + 1; } for (const id of Object.keys(sh)) sh[id] = rd(sh[id] / sel.length, 3);
    out.push({ [distance ? 'dist' : 'band']: [rd(edges[k], 2), edges[k + 1] > 1e8 ? null : rd(edges[k + 1], 2)], n: sel.length, shares: sh }); }
  return out;
}
/** how much the strokes shrank stamps toward the edge of the disc: mean scale of the stamps in the outer third of a dab against the inner third, over the paint strokes */
function edgeFalloff(layer) {
  let inn = 0, ni = 0, out = 0, no = 0; for (const o of layer.ops) { if (o.k !== 'paint' || !o.dabs?.length) continue; const r = o.r ?? 2; for (const st of o.add) { let m = Infinity; for (const d of o.dabs) m = Math.min(m, Math.hypot(st.x - d[0], st.z - d[1])); const e = m / r; if (e < 0.4) { inn += st.s; ni++; } else if (e > 0.75) { out += st.s; no++; } } }
  return ni > 5 && no > 5 ? rd(1 - (out / no) / (inn / ni), 2) : null;
}
