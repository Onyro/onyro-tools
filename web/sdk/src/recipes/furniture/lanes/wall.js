// wall.js: const wall = createWall(line, { heightAt, kind, knobs, tier, openings: [{ s, width }], stiles: [{ s }] }); scene.add(wall.group); each frame wall.update(camera); wall.set(knobs); wall.dispose(); Two levels share one stone layout (a hash of course k and stone j, the same in JS and WGSL): - the wall body: one swept mesh per 48 m with the stones painted on it (courses, gaps, coping), cheap at any distance; - near the camera (knob `lod`), every stone as real geometry: a rounded, chipped box per instance, deformed in the vertex shader, sliding out of the body as you approach. The body sinks 4 cm under them, so the gaps are real and dark. Slumps bulge and sag, collapses leave rubble and fallen stones, repairs are cleaner stone; courses wave and step.
import * as THREE from 'three/webgpu';
import { wallKnobs, WALL_KINDS, wallKindDefaults } from './knobs.js';
export { wallKnobs, WALL_KINDS, wallKindDefaults };
import * as TSL from 'three/tsl';
import { photoLayer, photoOf } from '../stone-photo.js';
import { Fn, float, vec2, vec3, vec4, attribute, positionWorld, positionView, positionGeometry, normalGeometry, normalWorldGeometry,
  cameraPosition, cameraViewMatrix, normalLocal, sign, mix, smoothstep, abs, max, min, length, normalize, cross, select, floor, fract, sin, cos, uniform } from 'three/tsl';
import { Path, rnd, noise, fbm, smooth, tNoise, tFbm, tRnd, tCell, knobValues, knobUniforms, setUniforms, surfaceMaterial, bumpView,
  addHost, paintHost, hostAt, hostMax, asValues, hostName, sRange, tRndI, eq } from './lane.js';

const SALT = { len: 301, off: 305, bnd: 311, gap: 317, hgt: 323, yc: 331, col: 337, col2: 341, dep: 347, thr: 353, wave: 359, blk: 421 };

// ---------------------------------------------------------------- the stone layout (JS side; the WGSL side mirrors it)
function layout(K) {
  const H = K.course, seed = K.seed * 13;
  const brick = k => K.bandEvery > 0 && (k + 1) % K.bandEvery === 0;
  const rowLen = (k, sd) => brick(k) ? 0.235 : K.stoneLen * (0.75 + 0.5 * rnd(k, 0, SALT.len + seed + sd));
  const rowOff = (k, sd) => brick(k) ? (k % 2) * 0.1175 : rnd(k, 1, SALT.off + seed + sd) * rowLen(k, sd);
  const bound = (j, k, sd, Lk, ok) => (j + (brick(k) ? 0 : (rnd(j, k, SALT.bnd + seed + sd) - 0.5) * K.stoneVar * 0.7)) * Lk - ok;
  // a stone that spans this course and the next; only from even courses, so two-course stones never stack and leave holes
  const tall = (j, k, sd) => K.span > 0 && k % 2 === 0 && !brick(k) && !brick(k + 1) && rnd(j, k, 409 + seed + sd) < K.span;
  const jAt = (s, k, sd) => { const Lk = rowLen(k, sd), ok = rowOff(k, sd); let j = Math.floor((s + ok) / Lk); if (s < bound(j, k, sd, Lk, ok)) j--; else if (s >= bound(j + 1, k, sd, Lk, ok)) j++; return j; };
  const wave = s => (noise(s / 3, 7.5, SALT.wave + seed) - 0.5) * H * 0.9 * K.lean;
  return { H, seed, rowLen, rowOff, bound, wave, brick, tall, jAt };
}

// a rounded, chipped unit box (-0.5..0.5), +z is the face that shows; welded so the vertex shader can deform it
function stoneTemplate(segs = 3) {
  const g = new THREE.BoxGeometry(1, 1, 1, segs, Math.max(2, segs - 1), 2), p = g.attributes.position, map = new Map(), pos = [], remap = [];
  for (let i = 0; i < p.count; i++) {
    const key = [p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v * 1000)).join(',');
    if (!map.has(key)) { map.set(key, pos.length / 3); pos.push(p.getX(i), p.getY(i), p.getZ(i)); }
    remap.push(map.get(key));
  }
  const idx = Array.from(g.index.array, i => remap[i]);
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setIndex(idx); out.computeVertexNormals(); g.dispose();
  return out;
}

// Walls with the same kind, tier and knobs (apart from the seed) share their materials and uniforms: one pair of shaders
// per look, however many walls. The seed travels in the vertex data, so each wall still has its own stones.
const looks = new Map();

export function createWall(line, opts = {}) {
  const { heightAt, tier = 'desktop' } = opts;
  let kind = opts.kind || 'drystone';
  let K = knobValues(wallKnobs, wallKindDefaults[kind], opts.knobs);
  const { seed: _seed, ...lookKnobs } = K;
  const lookKey = kind + '|' + tier + '|' + JSON.stringify(lookKnobs);
  let look = looks.get(lookKey);
  if (!look) { look = { U: knobUniforms(wallKnobs, K), users: 0, bodyMat: null, stoneMat: null }; look.U.far = uniform(tier === 'phone' ? 50 : 90); look.U.reach = uniform(1); looks.set(lookKey, look); }
  look.users++;
  const U = look.U;
  // the photographed stone (stone-photo.js; auto reads the colour: dark grey gritstone, pale limestone, warm sandstone); none on a page without the sets, the colour alone
  const photoId = K.photoMix > 0 && K.photo !== 'none' ? photoOf(K.photo, K.stone) : null;
  const path = new Path(line, { spacing: 0.25, reach: 6 });
  // openings and stiles by arc length s, or by a world point { x, z } (offset lines are longer or shorter than the lane on bends)
  const sOf = o => o.s ?? (path.nearest(o.x, o.z, 12)?.s ?? -1e9);
  const openings = (opts.openings || []).map(o => ({ s: sOf(o), width: o.width })), stiles = (opts.stiles || []).map(o => ({ s: sOf(o) }));
  const group = new THREE.Group(); group.name = 'wall';
  const template = stoneTemplate(tier === 'phone' ? 2 : 3);
  let chunks = [], bodyMat = null, stoneMat = null, prof = null, L = null;
  const lodScale = tier === 'phone' ? 0.55 : 1;
  const hostRanges = []; // setHost() calls, re-applied to the body and to stone chunks as they are built

  // ---- along the wall: base height, wall height, wear windows
  function buildProfile() {
    const n = path.count, ds = path.ds, seed = K.seed * 13;
    const base = new Float64Array(n), h = new Float64Array(n), slump = new Float32Array(n), slumpSide = new Int8Array(n), coll = new Float32Array(n), rep = new Float32Array(n);
    // one value per path sample (every path.ds = 0.25 m), written here, read by buildBody and buildStones:
    //   base: height of the wall's foot, m (new: footHeight)   h: wall height after slumps and collapses, m (ours: height)
    //   slump: 0..1 how far the wall bellies out (new: slump), slumpSide: -1/1 which face   coll: 0..1 collapsed (ours: wear)
    //   rep: 0..1 rebuilt recently, cleaner stone (ours: wear, inverted)   open: 1 inside a gateway or gap (new: open)
    const open = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const x = path.x[i], z = path.z[i], nx = -path.tz[i], nz = path.tx[i], w = K.baseWidth / 2;
      base[i] = Math.min(heightAt(x, z), heightAt(x + nx * w, z + nz * w), heightAt(x - nx * w, z - nz * w)) - 0.04;
      const s = i * ds;
      h[i] = K.height * (1 + 0.07 * (fbm(s / 9, 3.3, seed + 1) - 0.5) * 2);
      for (const o of openings) if (Math.abs(s - o.s) < o.width / 2) open[i] = 1;
    }
    // smooth the base a little: walls bridge small bumps
    for (let pass = 0; pass < 2; pass++) for (let i = 1; i < n - 1; i++) base[i] = Math.min(base[i], (base[i - 1] + base[i] * 2 + base[i + 1]) / 4 + 0.02);
    // wear windows, placed by hash every 30 m (slumps) and 60 m (collapses, repairs)
    const win = (s, c, len) => smooth(len, len * 0.45, Math.abs(s - c));
    for (let cell = 0; cell * 30 < path.length + 30; cell++) {
      if (rnd(cell, 0, seed + 501) < K.slumps * 0.8) {
        const c = (cell + 0.2 + 0.6 * rnd(cell, 1, seed + 501)) * 30, len = 1.5 + 2.5 * rnd(cell, 2, seed + 501), side = rnd(cell, 3, seed + 501) < 0.5 ? -1 : 1;
        for (let i = Math.max(0, Math.floor((c - len) / ds)); i < Math.min(n, Math.ceil((c + len) / ds)); i++) { const v = win(i * ds, c, len); if (v > slump[i]) { slump[i] = v; slumpSide[i] = side; } }
      }
    }
    for (let cell = 0; cell * 60 < path.length + 60; cell++) {
      if (rnd(cell, 0, seed + 503) < K.collapses) {
        const c = (cell + 0.2 + 0.6 * rnd(cell, 1, seed + 503)) * 60, len = 1.2 + 2.2 * rnd(cell, 2, seed + 503);
        for (let i = Math.max(0, Math.floor((c - len - 1.2) / ds)); i < Math.min(n, Math.ceil((c + len + 1.2) / ds)); i++) coll[i] = Math.max(coll[i], smooth(len + 1.2, len, Math.abs(i * ds - c)));
      }
      if (rnd(cell, 4, seed + 507) < K.repairs) {
        const c = (cell + 0.2 + 0.6 * rnd(cell, 5, seed + 507)) * 60, len = 3 + 6 * rnd(cell, 6, seed + 507);
        for (let i = Math.max(0, Math.floor((c - len) / ds)); i < Math.min(n, Math.ceil((c + len) / ds)); i++) rep[i] = Math.max(rep[i], smooth(len, len - 0.5, Math.abs(i * ds - c)));
      }
    }
    // the host's damage (ATTRS damage, by arc length): from 0.1 a stretch bellies, past 0.8 it falls; age leans the courses a little (read as lean in layout)
    if (hostRanges.length) for (let i = 0; i < n; i++) {
      const dm = hostMax(hostRanges, 'damage', i * ds);
      if (dm > 0) { if (dm * 0.9 > slump[i]) { slump[i] = dm * 0.9; slumpSide[i] = slumpSide[i] || 1; } coll[i] = Math.max(coll[i], smooth(0.78, 1, dm)); }
    }
    for (let i = 0; i < n; i++) {
      h[i] *= 1 - 0.28 * slump[i];
      const rubble = 0.25 + 0.15 * noise(i * ds * 1.3, 1.1, seed + 9);
      h[i] = h[i] + (rubble - h[i]) * coll[i];
    }
    prof = { base, h, slump, slumpSide, coll, rep, open };
    L = layout(K);
  }
  const at = (a, s) => { const f = Math.min(path.count - 1.000001, Math.max(0, s / path.ds)), i = Math.floor(f); return a[i] + (a[i + 1] - a[i]) * (f - i); };
  const copingOn = s => K.coping > 0 && at(prof.coll, s) < 0.3;
  // rows below the coping, and where the coping sits
  function rowsAt(s) {
    const h = at(prof.h, s), w = L.wave(s), cH = copingOn(s) ? K.copingH : 0;
    const n = Math.max(0, Math.floor((h - cH - w) / L.H));
    return { n, top: n * L.H + w, h };
  }
  const halfWidth = (y, s) => { const t = Math.min(1, Math.max(0, y / K.height)); return (K.topWidth + (K.baseWidth - K.topWidth) * Math.pow(1 - t, 1 + 2 * K.curve)) / 2; };
  const batterAt = y => Math.atan((halfWidth(y - 0.05) - halfWidth(y + 0.05)) / 0.1);
  const bulgeAt = (y, s, sd) => { const sl = at(prof.slump, s), side = prof.slumpSide[Math.round(s / path.ds)] || 1; return sl * 0.13 * Math.sin(Math.PI * Math.min(1, Math.max(0, y / K.height))) * ((sd ? 1 : -1) === side ? 1 : -0.3); };
  const isOpen = s => prof.open[Math.min(path.count - 1, Math.max(0, Math.round(s / path.ds)))] === 1;

  // ---- per-instance stones
  // every stone whose centre lies in [s0, s1): built per 24 m chunk when the camera first comes near
  function buildStones(s0, s1) {
    const out = [], seed = L.seed, H = L.H, batter = Math.atan((K.baseWidth - K.topWidth) / 2 / K.height);
    // one row per stone, 16 floats, split into the instanced attributes iA..iD (see makeChunk); out.s keeps each stone's s
    out.s = [];
    const add = (s, inst) => { if (s >= s0 && s < s1) { inst[7] += 4 * seed; out.push(inst); out.s.push(s); } };
    const frame = (s, d, y) => { const p = path.at(s); return { x: p.x + p.nx * d, z: p.z + p.nz * d, y: at(prof.base, s) + y, tx: p.tx, tz: p.tz, nx: p.nx, nz: p.nz }; };
    const yawOf = (tx, tz, sd) => { const X = sd ? [tx, tz] : [-tx, -tz]; return Math.atan2(-X[1], X[0]); };
    const maxRows = Math.ceil((K.height * 1.2) / H) + 1;
    for (let sd = 0; sd < 2; sd++) {
      const sign = sd ? 1 : -1;
      for (let k = 0; k < maxRows; k++) {
        const Lk = L.rowLen(k, sd), ok = L.rowOff(k, sd);
        const j0 = Math.floor((s0 + ok) / Lk) - 2, j1 = Math.ceil((s1 + ok) / Lk) + 2;
        for (let j = j0; j < j1; j++) {
          const lo = L.bound(j, k, sd, Lk, ok), hi = L.bound(j + 1, k, sd, Lk, ok), sc = (lo + hi) / 2;
          if (sc < 0.1 || sc > path.length - 0.1 || isOpen(sc)) continue;
          const R = rowsAt(sc);
          if (k >= R.n) continue;
          // a lace course is one stone thick, laid from the + side; a stone over a two-course stone below is left out
          const laceRow = K.lace > 0 && k * H >= K.laceFrom * K.height;
          if (laceRow && sd === 0) continue;
          if (k > 0 && L.tall(L.jAt(sc, k - 1, sd), k - 1, sd)) continue;
          const isBrick = L.brick(k), isTall = L.tall(j, k, sd) && k + 1 < R.n;
          const r1 = rnd(j, k, SALT.gap + seed + sd), r2 = rnd(j, k, SALT.hgt + seed + sd), r3 = rnd(j, k, SALT.yc + seed + sd), r4 = rnd(j, k, SALT.dep + seed + sd);
          const cellH = isTall ? 2 * H : H;
          // a block-like stone (shorter, taller, nearly a cube) breaks up a run of long flat ones: the same test on the body's shader
          const blocky = !isBrick && !isTall && K.chunk > 0 && rnd(j, k, SALT.blk + seed + sd) < K.chunk;
          const len = (isBrick ? Lk - 0.012 : ((hi - lo) - K.gap * (0.5 + r1)) * (1 - 0.3 * K.herring)) * (blocky ? 0.62 : 1);
          const hh0 = isBrick ? H - 0.012 : isTall ? H * (1.6 + 0.35 * r2) - K.gap : H * ((0.55 - 0.3 * K.heightVar) + (0.5 + 0.35 * K.heightVar) * r2) - K.gap * 0.6;
          const hh = blocky ? Math.min(hh0 * 1.5, H - K.gap) : hh0;
          const yc = k * H + (isBrick ? H / 2 : K.gap * 0.3 + hh / 2 + r3 * Math.max(0, cellH - hh - K.gap * 0.6) * 0.8) + L.wave(sc);
          const thr = !laceRow && !isBrick && k === Math.floor(R.n / 2) && rnd(j, k, SALT.thr + seed) < K.through;
          if (thr && sd === 0) continue; // a through-stone is one stone, laid from the + side
          const hwid = halfWidth(yc, sc) + bulgeAt(yc, sc, sd);
          const full = thr || laceRow;
          const dep = laceRow ? hwid * 2 + 0.04 : thr ? halfWidth(yc, sc) * 2 + 0.24 : isBrick ? 0.11 : Math.min(hwid * 1.4, 0.2 + 0.18 * r4);
          const prot = isBrick ? 0.004 : K.bulge * (rnd(j, k, 359 + seed + sd) - 0.3) * 1.6 + (thr ? 0.12 : 0);
          const centre = full ? 0 : sign * (hwid - dep / 2 + prot);
          const f = frame(sc, centre, yc);
          const calm = isBrick ? 0.1 : 1;
          const tilt = ((rnd(j, k, 367 + seed + sd) - 0.5) * 0.26 * (0.4 + K.lean) + at(prof.slump, sc) * (rnd(j, k, 371 + seed) - 0.5) * 0.5) * calm;
          const roll = ((rnd(j, k, 373 + seed + sd) - 0.5) * 0.22 * (0.3 + K.lean) * (1 + 3 * at(prof.slump, sc)) + (k % 2 ? 1 : -1) * 0.6 * K.herring) * calm;
          add(sc, [f.x, f.y, f.z, yawOf(f.tx, f.tz, sd) + (rnd(j, k, 379 + seed + sd) - 0.5) * 0.14 * calm, len, hh, dep, thr ? 2 : 0, -batterAt(yc) * (full ? 0 : 1) + tilt, roll, rnd(j, k, 383 + seed + sd), at(prof.rep, sc), j, k, sd + (isBrick ? 2 : 0), yc]);
          // pinning: a thin stone wedged in the space a low stone leaves in its course
          const room = H - hh - K.gap * 1.2;
          if (!thr && !isBrick && !isTall && !laceRow && room > 0.022 && rnd(j, k, 389 + seed + sd) < 0.8 * (1 - K.mortar * 0.5)) {
            const top = yc + hh / 2, low = top - hh - K.gap * 0.6 > k * H + L.wave(sc) + 0.02;
            const py = low && rnd(j, k, 397 + seed + sd) < 0.5 ? (k * H + L.wave(sc) + yc - hh / 2) / 2 : top + room / 2 + K.gap * 0.2;
            const pl = len * (0.25 + 0.45 * rnd(j, k, 391 + seed + sd)), ps = sc + (rnd(j, k, 393 + seed + sd) - 0.5) * (len - pl);
            const pf = frame(ps, sign * (halfWidth(py, ps) + bulgeAt(py, ps, sd) - 0.07 + prot * 0.5), py);
            add(ps, [pf.x, pf.y, pf.z, yawOf(pf.tx, pf.tz, sd) + (rnd(j, k, 399 + seed) - 0.5) * 0.3, pl, Math.max(0.015, Math.min(room, H * 0.45)), 0.14, 0, -batterAt(py) + (rnd(j, k, 401 + seed) - 0.5) * 0.3, (rnd(j, k, 403 + seed) - 0.5) * 0.4, rnd(j, k, 405 + seed + sd), at(prof.rep, ps), j * 7 + 3, k + 50, sd, py]);
          }
        }
      }
    }
    // coping: on-edge stones every ~11 cm, leaning like books; or flat slabs
    if (K.coping > 0) {
      const cw = K.coping === 1 ? 0.075 : 0.55;
      for (let c = Math.floor(s0 / cw); c * cw < s1; c++) {
        const r = rnd(c, 0, 401 + seed), w = cw * (0.82 + 0.16 * r) - (K.coping === 1 ? 0.004 : 0.03);
        const sc = (c + 0.5) * cw + (rnd(c, 7, 401 + seed) - 0.5) * (cw - w);
        if (sc < 0.05 || sc > path.length - 0.05 || isOpen(sc) || !copingOn(sc)) continue;
        const R = rowsAt(sc), hh = K.copingH * (K.coping === 1 ? (c % 2 ? 0.95 : 0.95 - 0.25 * K.copingAlt) + 0.35 * rnd(c, 1, 401 + seed) * (0.45 + 0.55 * K.copingAlt) : 0.7 + 0.3 * rnd(c, 1, 401 + seed));
        const width = halfWidth(R.top, sc) * 2 + (K.coping === 1 ? 0.07 + 0.07 * rnd(c, 2, 401 + seed) : 0.12);
        const f = frame(sc, (rnd(c, 3, 401 + seed) - 0.5) * 0.05, R.top + hh / 2);
        const lean = K.coping === 1 ? (rnd(c, 4, 401 + seed) - 0.5) * 0.12 + 0.12 * Math.sin(c * 0.11 + seed) : (rnd(c, 4, 401 + seed) - 0.5) * 0.06;
        // local x along the wall (thickness), z across it
        add(sc, [f.x, f.y, f.z, yawOf(f.tx, f.tz, 1), K.coping === 1 ? w * 1.12 : w, hh, width, 1, (rnd(c, 5, 401 + seed) - 0.5) * 0.08, lean, rnd(c, 6, 401 + seed), at(prof.rep, sc), c, 99, 1, R.top + hh / 2]);
      }
    }
    // fallen stones beside collapses
    if (K.fallen > 0) for (let i = Math.max(0, Math.floor((s0 - 1) / path.ds / 4) * 4); i < Math.min(path.count, (s1 + 1) / path.ds); i += 4) {
      const s = i * path.ds, c = prof.coll[i];
      if (c < 0.5) continue;
      const nStones = Math.round(K.fallen * c * 4 * rnd(i, 0, 411 + seed));
      for (let m = 0; m < nStones; m++) {
        const sd = rnd(i, m * 3 + 1, 411 + seed) < 0.5 ? -1 : 1, off = sd * (0.45 + 2.0 * Math.pow(rnd(i, m * 3 + 2, 411 + seed), 1.6));
        const ss = s + (rnd(i, m * 3 + 3, 411 + seed) - 0.5) * 1.5, p = path.at(ss), x = p.x + p.nx * off, z = p.z + p.nz * off;
        const sz = K.stoneLen * (0.6 + 0.6 * rnd(i, m, 419 + seed)), hh = K.course * (0.7 + 0.5 * rnd(i, m, 421 + seed));
        add(ss, [x, heightAt(x, z) + hh * 0.25, z, rnd(i, m, 423 + seed) * 6.28, sz, hh, sz * 0.7, 3, (rnd(i, m, 427 + seed) - 0.5) * 0.6, (rnd(i, m, 429 + seed) - 0.5) * 0.6, rnd(i, m, 431 + seed), 0, i, m, 0, 0.1]);
      }
    }
    // step stiles: long stones sticking out of both faces as steps
    for (const st of stiles) for (let q = 0; q < 3; q++) for (const sd of [0, 1]) {
      const sc = st.s + (q - 1) * 0.42 * (sd ? 1 : -1), y = 0.3 + q * 0.3, sign = sd ? 1 : -1;
      const f = frame(sc, sign * (halfWidth(y, sc) + 0.12), y);
      add(sc, [f.x, f.y, f.z, yawOf(f.tx, f.tz, sd), 0.38, 0.13, 0.62, 2, 0, 0.02, rnd(q, sd, 433), 0, q + 900, 50, sd, y]);
    }
    return out;
  }

  // ---- the wall body: swept mesh per span, 48 m per chunk
  function buildBody() {
    const rows = [], step = tier === 'phone' ? 2 : 1;
    for (let i = 0; i < path.count; i += step) rows.push(i);
    if (rows[rows.length - 1] !== path.count - 1) rows.push(path.count - 1);
    const meshes = [];
    let cur = null;
    const flush = () => { if (cur && cur.rows.length > 1) meshes.push(cur); cur = null; };
    for (const i of rows) {
      if (prof.open[i]) { flush(); continue; }
      if (!cur) cur = { rows: [] };
      cur.rows.push(i);
      if (cur.rows.length * step * path.ds > 48) { const last = i; flush(); cur = { rows: [last] }; }
    }
    flush();
    return meshes.map(m => bodyGeometry(m.rows, m.rows[0] === 0 || prof.open[m.rows[0] - 1] || prof.open[Math.max(0, m.rows[0] - step)], m.rows[m.rows.length - 1] === path.count - 1 || prof.open[Math.min(path.count - 1, m.rows[m.rows.length - 1] + step)]));
  }
  function bodyGeometry(rows, capStart, capEnd) {
    // per vertex of the painted body, all written here and read by the body material:
    //   aw.x: s, arc length along the wall, m, 0..length (new: curveu in metres), also the key for paintHost
    //   aw.y: yL, height above the wall's foot, m, -0.3..height + coping (ours: height)
    //   aw.z: sd, which face, 0 right (-normal) or 1 left (+normal) (new: side)
    //   aw.w: part, 0 face, 1 top, 2 end cap (new: part)
    //   aw2.x: cb, height of the top of the coursed stone (the coping sits on it), m (new: courseTop)
    //   aw2.y: rep, how recently this stretch was rebuilt, 0..1: cleaner stone, less lichen and moss (ours: wear, inverted)
    //   aw2.z: top, height of the wall's top surface here, m (new: topHeight)
    //   aw2.w: seed, the wall's seed (ours: seed), so walls sharing a material still differ
    //   ain.xyz: inset, direction the vertex moves into the wall as real stones take over near the camera, unit-ish (new: inset),
    //            read by the body positionNode
    const P = [], N = [], A = [], B = [], IN = [], idx = [];
    const batter = Math.atan((K.baseWidth - K.topWidth) / 2 / K.height);
    const push = (x, y, z, n, aw, aw2, inset) => { P.push(x, y, z); N.push(...n); A.push(...aw); B.push(...aw2); IN.push(...inset); return P.length / 3 - 1; };
    const perRow = 10, first = [];
    for (const i of rows) {
      const s = i * path.ds, p = path.at(s), base = prof.base[i], R = rowsAt(s), cb = Math.min(R.top, R.h), top = copingOn(s) ? cb + K.copingH * 0.7 : Math.max(0.12, cb - L.H * 0.25), rep = prof.rep[i];
      const vs = [];
      for (const sd of [0, 1]) {
        const sign = sd ? 1 : -1;
        // a curved batter needs more rows up the face to show the flare
        const ys = K.curve > 0 ? [-0.3, cb * 0.08, cb * 0.2, cb * 0.38, cb * 0.62, cb, top] : [-0.3, Math.min(cb, K.height) * 0.5, cb, top];
        const m = ys.length;
        const list = ys.map((y, q) => {
          const b = batterAt(Math.max(0, Math.min(y, K.height)));
          const nrm = [p.nx * sign * Math.cos(b), Math.sin(b), p.nz * sign * Math.cos(b)];
          const w = (halfWidth(Math.max(0, y), s) + bulgeAt(Math.max(0, y), s, sd)) * (q === m - 1 && copingOn(s) ? 0.8 : 1);
          const corner = q >= m - 2;
          const inset = corner ? [p.nx * sign * 0.7, -0.7, p.nz * sign * 0.7] : [p.nx * sign, 0, p.nz * sign];
          return push(p.x + p.nx * sign * w, base + y, p.z + p.nz * sign * w, nrm, [s, y, sd, 0], [cb, rep, top, L.seed], inset);
        });
        vs.push(list);
      }
      // top surface: duplicated corner verts with an up normal
      const tA = P.length / 3;
      for (const sd of [0, 1]) {
        const sign = sd ? 1 : -1, w = halfWidth(top, s) * (copingOn(s) ? 0.8 : 1);
        push(p.x + p.nx * sign * w, base + top, p.z + p.nz * sign * w, [0, 1, 0], [s, top, sd, 1], [cb, rep, top, L.seed], [p.nx * sign * 0.7, -0.7, p.nz * sign * 0.7]);
      }
      first.push({ a: vs[0], b: vs[1], t: [tA, tA + 1], p, s, base, top, cb, rep });
    }
    for (let r = 0; r < first.length - 1; r++) {
      const u = first[r], v = first[r + 1];
      // face sd=0 (right side, -n): outward normal -n, so wind accordingly
      for (let q = 0; q < u.a.length - 1; q++) { idx.push(u.a[q], u.a[q + 1], v.a[q], u.a[q + 1], v.a[q + 1], v.a[q]); }
      for (let q = 0; q < u.b.length - 1; q++) { idx.push(u.b[q], v.b[q], u.b[q + 1], u.b[q + 1], v.b[q], v.b[q + 1]); }
      idx.push(u.t[0], u.t[1], v.t[0], u.t[1], v.t[1], v.t[0]);
    }
    // end caps where the wall stops (openings, ends)
    const cap = (row, dir) => {
      const { p, s, base, top, cb, rep } = row, n = [p.tx * dir, 0, p.tz * dir];
      const c = [];
      for (const [sd, y] of [[0, -0.3], [1, -0.3], [1, top], [0, top]]) {
        const sign = sd ? 1 : -1, w = halfWidth(Math.max(0, y), s);
        c.push(push(p.x + p.nx * sign * w, base + y, p.z + p.nz * sign * w, n, [s + sign * w * 0.0, y, sd, 2], [cb, rep, top, L.seed], [-p.tx * dir * 0.7, -0.3, -p.tz * dir * 0.7]));
      }
      if (dir > 0) idx.push(c[0], c[2], c[1], c[0], c[3], c[2]); else idx.push(c[0], c[1], c[2], c[0], c[2], c[3]);
    };
    if (capStart) cap(first[0], -1);
    if (capEnd) cap(first[first.length - 1], 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('aw', new THREE.Float32BufferAttribute(A, 4));
    g.setAttribute('aw2', new THREE.Float32BufferAttribute(B, 4));
    g.setAttribute('ain', new THREE.Float32BufferAttribute(IN, 3));
    g.setIndex(idx); g.computeBoundingSphere();
    paintHost(addHost(g), i => A[i * 4], hostRanges);
    return g;
  }

  // ---- shared colour: stone (j, k, side), strata, lichen, moss; repairs are cleaner
  const near = (p) => smoothstep(U.lod.mul(lodScale).mul(U.reach), U.lod.mul(lodScale).mul(U.reach).mul(0.8), length(p.sub(cameraPosition)));
  const stoneColour = Fn(([j, k, sd, wp, nW, yL, rep, detail, seed]) => {
    const a = tRndI({ c: vec2(j, k), salt: seed.add(SALT.col).add(sd) }), b = tRndI({ c: vec2(j, k), salt: seed.add(SALT.col2).add(sd) });
    let c = mix(U.stone, U.stone2, a).mul(b.sub(0.5).mul(U.tonal.mul(1.2)).add(0.95)).mul(U.shade);
    c = select(sd.greaterThan(1.5), U.brickColour.mul(a.mul(0.45).add(0.75)).mul(b.mul(0.2).add(0.9)), c);
    const odd = tRndI({ c: vec2(j, k), salt: seed.add(SALT.col).add(sd).add(5) });
    c = c.mul(select(odd.lessThan(0.16), float(0.68), float(1)));
    c = mix(c, c.mul(vec3(1.12, 0.9, 0.7)), select(odd.greaterThan(0.9), float(0.8), float(0)));
    const streak = tNoise({ p: vec2(wp.x.add(wp.z).mul(16), wp.y.mul(0.9)), salt: 607 });
    c = c.mul(smoothstep(0.55, 0.85, streak).mul(-0.16).mul(detail).add(1));
    c = c.mul(smoothstep(0.0, 0.35, yL).mul(0.25).add(0.75));
    // bedding: faint horizontal bands; grain
    const strata = tNoise({ p: vec2(wp.x.add(wp.z).mul(1.7), wp.y.mul(22)), salt: 601 });
    c = c.mul(strata.sub(0.5).mul(0.22).mul(detail).add(1)).mul(tNoise({ p: vec2(wp.x.add(wp.z), wp.y).mul(40), salt: 602 }).sub(0.5).mul(0.12).mul(detail).add(1));
    // the photographed stone's light and dark about its own mean (the colour above stays the mean), once the set is in
    if (photoId) { const L = photoLayer({ THREE, TSL }, photoId, wp, nW); c = c.mul(float(1).add(L.detail.sub(1).mul(U.photoMix.mul(L.ready)))); }
    const clean = float(1).sub(rep.mul(0.8));
    // lichen: crusty round patches, mostly pale, some yellow-orange
    const lc = tCell({ p: vec2(wp.x.add(wp.z.mul(0.7)), wp.y.add(wp.x.mul(0.3))).mul(6), salt: 603, jit: 1 });
    const lr0 = tNoise({ p: vec2(wp.x.add(wp.z), wp.y).mul(9), salt: 604 }).mul(0.12).add(0.14);
    const lr = lr0.mul(tNoise({ p: vec2(wp.x.add(wp.z), wp.y).mul(30), salt: 606 }).mul(0.8).add(0.5));
    const lich = smoothstep(lr, lr.sub(0.05), lc.x).mul(select(lc.z.lessThan(U.lichen.mul(0.5)), float(1), float(0))).mul(clean).mul(detail.mul(0.6).add(0.4));
    const lcol = mix(U.lichenColour, vec3(0.75, 0.48, 0.12), select(lc.z.lessThan(U.lichen.mul(0.12)), float(1), float(0)));
    c = mix(c, lcol.mul(c.mul(0.4).add(0.7)), lich.mul(0.6));
    // moss on what faces up and on the damp low courses
    const up = smoothstep(0.35, 0.85, nW.y);
    const low = smoothstep(0.45, 0.0, yL).mul(0.6);
    const mn = tFbm({ p: vec2(wp.x.add(wp.z), wp.y).mul(2.4), salt: 605 });
    const mossM = smoothstep(0.55, 0.75, up.mul(0.7).add(low).mul(U.moss.mul(1.4)).add(mn.sub(0.5).mul(0.6)).add(U.moss.mul(0.3))).mul(clean).toVar();
    c = mix(c, U.mossColour.mul(mn.mul(0.6).add(0.6)), mossM);
    // whitewash over the top part, flaking
    const washM = select(U.wash.greaterThan(0.001), smoothstep(float(1).sub(U.wash).sub(0.02), float(1).sub(U.wash).add(0.02), yL.div(U.height)), float(0))
      .mul(smoothstep(0.25, 0.4, tNoise({ p: vec2(wp.x.add(wp.z), wp.y).mul(6), salt: 608 })));
    c = mix(c, vec3(0.86, 0.86, 0.82).mul(tNoise({ p: vec2(wp.x.add(wp.z), wp.y).mul(30), salt: 609 }).mul(0.08).add(0.95)), washM);
    c = mix(c, vec3(0.9, 0.92, 0.96), U.snow.mul(smoothstep(0.45, 0.8, nW.y)));
    return vec4(c, mossM);
  });

  // facet normal in world space (chipped stone), turned to face the geometric normal
  const facetWorld = () => {
    const n = normalize(cross(positionWorld.dFdx(), positionWorld.dFdy()));
    return select(n.dot(cameraPosition.sub(positionWorld)).lessThan(0), n.negate(), n);
  };
  const toView = n => normalize(cameraViewMatrix.mul(vec4(n, 0)).xyz);

  function buildMaterials() {
    if (look.bodyMat) { bodyMat = look.bodyMat; stoneMat = look.stoneMat; return; }
    // body: the painted wall; near the camera it sinks under the real stones and goes dark (the gaps between them)
    bodyMat = surfaceMaterial(() => {
      const aw = attribute('aw', 'vec4'), aw2 = attribute('aw2', 'vec4');
      const s = aw.x, yL = aw.y, sd = aw.z, type = aw.w, cb = aw2.x, rep = aw2.y;
      const wp = positionWorld.toVar(), dist = length(positionView).toVar();
      const detail = smoothstep(U.far, U.far.mul(0.2), dist).toVar();
      const nearF = near(positionWorld).toVar();
      const seed = aw2.w.add(0.5).floor(), H = U.course;
      // course and stone under this point (same hash as the real stones)
      const wave = tNoise({ p: vec2(s.div(3), 7.5), salt: seed.add(SALT.wave) }).sub(0.5).mul(H).mul(0.9).mul(U.lean);
      const yy = yL.sub(wave);
      const k = floor(yy.div(H)).toVar();
      // brick bands and herringbone are compiled in only for walls that use them
      const isBrick = K.bandEvery > 0 ? k2 => k2.add(1).sub(floor(k2.add(1).div(U.bandEvery)).mul(U.bandEvery)).lessThan(0.5) : () => float(0).greaterThan(1);
      // herringbone: shear the course so its stones lean alternately
      const odd = k.sub(floor(k.div(2)).mul(2));
      const sS = (K.herring > 0 ? s.sub(yy.sub(k.add(0.5).mul(H)).mul(U.herring).mul(0.7).mul(odd.mul(2).sub(1))) : s).toVar();
      // the stone in course kk under this point: its id, extent and height (same hash and rules as the real stones)
      const stoneIn = (kk) => {
        const br = isBrick(kk);
        const Lk = select(br, float(0.235), U.stoneLen.mul(tRnd({ c: vec2(kk, 0), salt: seed.add(SALT.len).add(sd) }).mul(0.5).add(0.75))).toVar();
        const ok = select(br, kk.sub(floor(kk.div(2)).mul(2)).mul(0.1175), tRnd({ c: vec2(kk, 1), salt: seed.add(SALT.off).add(sd) }).mul(Lk)).toVar();
        const jit = select(br, float(0), U.stoneVar.mul(0.7));
        const bnd = j => j.add(tRnd({ c: vec2(j, kk), salt: seed.add(SALT.bnd).add(sd) }).sub(0.5).mul(jit)).mul(Lk).sub(ok);
        const jf = floor(sS.add(ok).div(Lk)).toVar();
        const b0 = bnd(jf).toVar(), b1 = bnd(jf.add(1)).toVar();
        const before = sS.lessThan(b0), after = sS.greaterThanEqual(b1);
        const j = select(before, jf.sub(1), select(after, jf.add(1), jf)).toVar();
        const lo = select(before, bnd(jf.sub(1)), select(after, b1, b0)), hi = select(before, b0, select(after, bnd(jf.add(2)), b1));
        const r1 = tRnd({ c: vec2(j, kk), salt: seed.add(SALT.gap).add(sd) }), r2 = tRnd({ c: vec2(j, kk), salt: seed.add(SALT.hgt).add(sd) }), r3 = tRnd({ c: vec2(j, kk), salt: seed.add(SALT.yc).add(sd) });
        const tl = K.span > 0 ? tRnd({ c: vec2(j, kk), salt: seed.add(409).add(sd) }).lessThan(U.span).and(br.not()).and(isBrick(kk.add(1)).not()).and(kk.sub(floor(kk.div(2)).mul(2)).lessThan(0.5)) : null;
        const cellH = tl ? select(tl, H.mul(2), H) : H;
        let hh = H.mul(r2.mul(U.heightVar.mul(0.35).add(0.5)).add(float(0.55).sub(U.heightVar.mul(0.3)))).sub(U.gap.mul(0.6));
        if (tl) hh = select(tl, H.mul(r2.mul(0.35).add(1.6)).sub(U.gap), hh);
        const blk = K.chunk > 0 ? tRnd({ c: vec2(j, kk), salt: seed.add(SALT.blk).add(sd) }).lessThan(U.chunk).and(br.not()).and(tl ? tl.not() : br.not()) : null;
        if (blk) hh = select(blk, min(hh.mul(1.5), H.sub(U.gap)), hh);
        hh = select(br, H.sub(0.012), hh);
        let len = select(br, Lk.sub(0.012), hi.sub(lo).sub(U.gap.mul(r1.add(0.5))).mul(float(1).sub(U.herring.mul(0.3))));
        if (blk) len = select(blk, len.mul(0.62), len);
        const yc = kk.mul(H).add(select(br, H.mul(0.5), U.gap.mul(0.3).add(hh.mul(0.5)).add(r3.mul(max(cellH.sub(hh).sub(U.gap.mul(0.6)), 0)).mul(0.8))));
        return { j, lo, hi, len, hh, yc, br, tl };
      };
      let S0 = stoneIn(k);
      let j = S0.j, kS = k, lo = S0.lo, hi = S0.hi, len = S0.len, hh = S0.hh, yc = S0.yc, br = S0.br;
      if (K.span > 0) {
        // a two-course stone from the course below covers this point
        const S1 = stoneIn(k.sub(1));
        const use = S1.tl.and(sS.greaterThanEqual(S1.lo)).and(sS.lessThan(S1.hi));
        j = select(use, S1.j, j); kS = select(use, k.sub(1), k); lo = select(use, S1.lo, lo); hi = select(use, S1.hi, hi);
        len = select(use, S1.len, len); hh = select(use, S1.hh, hh); yc = select(use, S1.yc, yc);
      }
      const q = abs(vec2(sS.sub(lo.add(hi).mul(0.5)), yy.sub(yc))).sub(vec2(len, hh).mul(0.5));
      const rad = min(len, hh).mul(U.roundness.mul(0.4).add(0.1));
      const sdf = length(max(q.add(rad), vec2(0))).add(min(max(q.x.add(rad), q.y.add(rad)), 0)).sub(rad).toVar();
      const inStone = smoothstep(0.004, -0.006, sdf).toVar();
      // coping (above cb on faces, and the top): stones on edge as stripes, or flat slabs
      const copW = select(U.coping.greaterThan(1.5), float(0.55), float(0.11));
      const ci = floor(s.div(copW).add(tNoise({ p: vec2(s.mul(2), 3), salt: 611 }).mul(0.6)));
      const cf = fract(s.div(copW).add(tNoise({ p: vec2(s.mul(2), 3), salt: 611 }).mul(0.6)));
      const copStone = smoothstep(0.0, 0.12, cf).mul(smoothstep(1.0, 0.86, cf));
      const isCop = max(select(U.coping.greaterThan(0.5), select(yL.greaterThan(cb.sub(0.005)), float(1), float(0)), float(0)), select(eq(type, 1), float(1), float(0))).toVar();
      const stoneMask = mix(inStone, copStone, isCop).toVar();
      const nW = normalWorldGeometry;
      const col = stoneColour(mix(j, ci, isCop), mix(kS, float(99), isCop), sd.add(select(br.and(isCop.lessThan(0.5)), float(2), float(0))), wp, nW, yL, rep, detail, seed).toVar();
      const gapCol = mix(U.stone2.mul(U.gap.mul(6).add(0.18).min(0.4)), U.mortarColour.mul(tNoise({ p: vec2(s.mul(7), yL.mul(7)), salt: 612 }).mul(0.2).add(0.85)), U.mortar);
      let albedo = mix(gapCol, col.xyz, stoneMask);
      // far away, stones and gaps average out
      albedo = mix(mix(U.stone, U.stone2, 0.45).mul(0.82), albedo, detail.mul(0.85).add(0.15));
      // near: the real stones cover this, what shows between them is shadowed depth
      albedo = mix(albedo, mix(gapCol.mul(0.8), gapCol, U.mortar), nearF.mul(0.97));
      // turf growing on the top
      const turfM = U.turf.mul(select(eq(type, 1), float(1), float(0))).mul(smoothstep(0.3, 0.6, tNoise({ p: vec2(s.mul(2), sd.add(5)), salt: 613 }).add(0.3)));
      albedo = mix(albedo, U.turfColour.mul(tNoise({ p: wp.xz.mul(9), salt: 614 }).mul(0.4).add(0.75)), turfM);
      const h = stoneMask.mul(smoothstep(0, -0.05, sdf).mul(0.02).add(0.004)).mul(detail);
      const emissive = U.glowColour.mul(U.glow).mul(float(1).sub(stoneMask)).mul(0.6);
      const ret = { albedo, rough: mix(float(0.9), float(0.4), U.gloss.mul(stoneMask)), h, ao: mix(float(1), mix(float(0.55), float(0.9), U.mortar), float(1).sub(stoneMask).mul(detail)), emissive };
      // lace: the see-through courses keep only the stones; near the camera the real stones take over entirely
      if (K.lace > 0) ret.alpha = select(yL.greaterThanEqual(U.laceFrom.mul(U.height)).and(eq(type, 0)), stoneMask.mul(float(1).sub(nearF)), float(1));
      return ret;
    }, { name: 'wallBody', cutout: K.lace > 0, host: true });
    look.bodyMat = bodyMat;
    bodyMat.positionNode = Fn(() => {
      const p = positionGeometry, inset = attribute('ain', 'vec3');
      return p.sub(inset.mul(near(p).mul(0.06).mul(float(1).sub(U.mortar.mul(0.75)))));
    })();

    // real stones: per-instance size, pose and identity; deformed so no two match
    stoneMat = surfaceMaterial(() => {
      const iD = attribute('iD', 'vec4'), iB = attribute('iB', 'vec4'), iC = attribute('iC', 'vec4');
      const wp = positionWorld.toVar(), dist = length(positionView).toVar();
      const detail = smoothstep(U.far, U.far.mul(0.2), dist).toVar();
      const nW = facetWorld().toVar();
      const seed = floor(iB.w.add(0.5).div(4)), type = iB.w.sub(seed.mul(4));
      const col = stoneColour(iD.x, iD.y, iD.z, wp, nW, iD.w, iC.w, detail, seed).toVar();
      // the back and sides of a stone sit in the wall's shadow
      const lz = positionGeometry.z;
      const edge = smoothstep(0.36, 0.5, max(abs(positionGeometry.x), abs(positionGeometry.y)));
      const ao = select(type.greaterThan(0.5), float(1), smoothstep(-0.55, 0.45, lz).mul(0.6).add(0.4)).mul(float(1).sub(edge.mul(0.3)));
      const grain = tNoise({ p: vec2(wp.x.add(wp.z), wp.y).mul(70), salt: 621 }).mul(0.0012).add(tNoise({ p: vec2(wp.x.sub(wp.z), wp.y.add(wp.x)).mul(9), salt: 622 }).mul(0.004)).mul(detail);
      // the photographed stone's relief bends the facet normal, as the photo's own set does on our other stone
      const PL = photoId ? photoLayer({ THREE, TSL }, photoId, wp, nW) : null;
      const nB = PL ? normalize(nW.add(PL.bend.mul(U.photoMix.mul(0.8).mul(PL.nReady)))) : nW;
      return { albedo: col.xyz, rough: mix(mix(float(0.86), float(0.95), col.w), float(0.3), U.gloss), normal: bumpView(grain, toView(nB)), ao: mix(ao, ao.mul(0.4).add(0.6), U.mortar) };
    }, { name: 'wallStone', host: true });
    look.stoneMat = stoneMat;
    stoneMat.positionNode = Fn(() => {
      const iA = attribute('iA', 'vec4'), iB = attribute('iB', 'vec4'), iC = attribute('iC', 'vec4');
      const p0 = positionGeometry.toVar();
      const type = iB.w.sub(floor(iB.w.add(0.5).div(4)).mul(4));
      // chip and round: noise per instance, rounder for field stones
      const sd = iC.z.mul(97.0);
      const n1 = tNoise({ p: p0.xy.mul(2.3).add(p0.z.mul(1.7)).add(sd), salt: 631 }).sub(0.5);
      const n2 = tNoise({ p: p0.zx.mul(2.9).add(sd.mul(1.3)), salt: 632 }).sub(0.5);
      const r = length(p0).max(0.001);
      const round = p0.mul(float(0.5).div(r).mul(U.roundness).add(float(1).sub(U.roundness)));
      const flat = p0.mul(vec3(1, float(1).sub(U.roundness.mul(0.25)), 1));
      let p = mix(flat, round, U.roundness.mul(0.85));
      // split rock is taller at one end: a wedge, not a plank (face stones only)
      const wd = iC.z.mul(13.7).sub(floor(iC.z.mul(13.7))).sub(0.5).mul(U.wedge).mul(2);
      p = select(eq(type, 0), vec3(p.x, p.y.mul(float(1).add(wd.mul(p0.x).mul(1.1))), p.z), p);
      const amp = select(eq(type, 1), float(0.11), float(0.22).mul(float(1).sub(U.roundness.mul(0.4))));
      p = p.add(vec3(n1, n2, n1.add(n2).mul(0.5)).mul(amp));
      // the outward face is flatter (a split face), the back rougher
      p = vec3(p.x, p.y, mix(p.z, float(0.5), select(p0.z.greaterThan(0.45), float(0.35), float(0))));
      // rounding pulls the corners in: grow round stones back to fill their cell
      let q = p.mul(iB.xyz).mul(U.roundness.mul(0.3).add(1.1)).toVar();
      // in metres, not stretched with the stone: an uneven face and broken corners
      const ra = tNoise({ p: q.xy.mul(11).add(sd), salt: 641 }).sub(0.5), rb = tNoise({ p: q.zy.mul(11).add(sd.mul(1.7)), salt: 642 }).sub(0.5);
      const rc = tNoise({ p: q.xy.mul(3.5).add(sd.mul(0.3)), salt: 643 }).sub(0.5);
      const front = smoothstep(0.2, 0.5, p0.z);
      q = q.add(vec3(ra, rb, ra.add(rb).mul(0.5).add(rc.mul(front).mul(2.2))).mul(U.rough.mul(0.022)).mul(select(eq(type, 1), float(0.6), float(1))));
      const corner = smoothstep(0.32, 0.5, abs(p0.x)).mul(smoothstep(0.25, 0.5, abs(p0.y)).max(front.mul(smoothstep(0.3, 0.5, abs(p0.x)))));
      const chip = corner.mul(tNoise({ p: p0.xy.mul(4).add(sd.mul(2.1)), salt: 644 }).mul(0.03).add(0.006)).mul(U.rough);
      q = q.sub(vec3(sign(q.x).mul(chip), sign(q.y).mul(chip.mul(0.6)), chip.mul(front).mul(0.8)));
      // emerge from the wall body (or the ground for fallen stones) as the camera comes near
      const f = near(iA.xyz);
      q = select(eq(type, 1), q.sub(vec3(0, float(1).sub(f).mul(iB.y.add(0.06)), 0)),
        select(eq(type, 3), q.mul(f), q.sub(vec3(0, 0, float(1).sub(f).mul(iB.z.add(0.06))))));
      // pose: yaw about y, then pitch about local x, roll about local z
      const cp = cos(iC.x), sp = sin(iC.x), cr = cos(iC.y), sr = sin(iC.y), cy = cos(iA.w), sy = sin(iA.w);
      const rz = vec3(q.x.mul(cr).sub(q.y.mul(sr)), q.x.mul(sr).add(q.y.mul(cr)), q.z);
      const rx = vec3(rz.x, rz.y.mul(cp).sub(rz.z.mul(sp)), rz.y.mul(sp).add(rz.z.mul(cp)));
      const ry = vec3(rx.x.mul(cy).add(rx.z.mul(sy)), rx.y, rx.z.mul(cy).sub(rx.x.mul(sy)));
      const n0 = normalGeometry;
      const nz = vec3(n0.x.mul(cr).sub(n0.y.mul(sr)), n0.x.mul(sr).add(n0.y.mul(cr)), n0.z);
      const nx = vec3(nz.x, nz.y.mul(cp).sub(nz.z.mul(sp)), nz.y.mul(sp).add(nz.z.mul(cp)));
      normalLocal.assign(vec3(nx.x.mul(cy).add(nx.z.mul(sy)), nx.y, nx.z.mul(cy).sub(nx.x.mul(sy))));
      return ry.add(iA.xyz);
    })();

  }

  function build() {
    for (const o of group.children) o.geometry.dispose();
    group.clear(); chunks = [];
    buildProfile();
    if (!bodyMat) buildMaterials();
    for (const g of buildBody()) {
      const m = new THREE.Mesh(g, bodyMat); m.castShadow = !(K.lace > 0); m.receiveShadow = true; m.name = 'wall-body';
      group.add(m);
    }
    // stone chunk slots; meshes are made on demand in update()
    const CH = 24;
    for (let c = 0; c * CH < path.length; c++) {
      const p = path.at(Math.min(path.length, (c + 0.5) * CH));
      chunks.push({ s0: c * CH, s1: (c + 1) * CH, centre: new THREE.Vector3(p.x, at(prof.base, (c + 0.5) * CH) + 0.6, p.z), radius: CH / 2 + 3, stones: null, count: 0 });
    }
  }
  function makeChunk(c) {
    const list = buildStones(c.s0, c.s1), n = list.length;
    if (!n) { c.stones = false; return; }
    // per stone instance, written here from buildStones' rows, read by the stone material and its positionNode:
    //   iA.xyz: P, centre of the stone in world space, m (Houdini P), iA.w: yaw about world up, radians (part of Houdini orient)
    //   iB.xyz: scale, length along the wall x height x depth into it, m (Houdini scale)
    //   iB.w: type + 4 * seed: type 0 face stone, 1 coping, 2 through-stone or step, 3 fallen; seed is the wall's (ours: seed)
    //   iC.x: pitch about local x, radians (batter and tilt), iC.y: roll about local z, radians (both part of Houdini orient)
    //   iC.z: seed, 0..1 per stone, salts its chipping and rounding (ours: seed)
    //   iC.w: rep, 0..1 how recently rebuilt (ours: wear, inverted), as aw2.y on the body
    //   iD.x: j, stone index along its course, iD.y: k, course index (99 coping, k + 50 pinning stones, 50 steps) (new: cell);
    //         together the hash cell for its colour. iD.z: sd face 0/1, +2 for brick (new: side). iD.w: yL, height above the
    //         foot, m (ours: height)
    const iA = new Float32Array(n * 4), iB = new Float32Array(n * 4), iC = new Float32Array(n * 4), iD = new Float32Array(n * 4);
    let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    list.forEach((v, i) => { iA.set(v.slice(0, 4), i * 4); iB.set(v.slice(4, 8), i * 4); iC.set(v.slice(8, 12), i * 4); iD.set(v.slice(12, 16), i * 4);
      for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], v[a]); hi[a] = Math.max(hi[a], v[a]); } });
    const g = new THREE.InstancedBufferGeometry();
    // own copies of the small template buffers, so disposing one chunk never frees another's
    g.setIndex(new THREE.BufferAttribute(template.index.array, 1)); g.setAttribute('position', new THREE.BufferAttribute(template.attributes.position.array, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(template.attributes.normal.array, 3));
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(iA, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(iB, 4));
    g.setAttribute('iC', new THREE.InstancedBufferAttribute(iC, 4)); g.setAttribute('iD', new THREE.InstancedBufferAttribute(iD, 4));
    g.instanceCount = n;
    paintHost(addHost(g), i => list.s[i], hostRanges);
    const L0 = new THREE.Vector3(...lo), H0 = new THREE.Vector3(...hi);
    g.boundingSphere = new THREE.Sphere(L0.clone().add(H0).multiplyScalar(0.5), L0.distanceTo(H0) / 2 + 1);
    const m = new THREE.Mesh(g, stoneMat); m.receiveShadow = true; m.castShadow = K.lace > 0; m.name = 'wall-stones';
    group.add(m); c.stones = m; c.count = n; c.s = list.s;
  }
  build();

  const camPos = new THREE.Vector3();
  return {
    group, path, kind, knobs: K, uniforms: U,
    // show real stones only in chunks the camera is near
    // with the LOD service (opts.lod) the reach of the real stones follows the service's quality and its frame budget, as every kind registered with it does
    update(camera, maxBuilds = 6) {
      camera.getWorldPosition(camPos);
      U.reach.value = opts.lod ? Math.max(0.3, opts.lod.knobs.quality * opts.lod.cull.U.bias.value) : 1;
      const r = K.lod * lodScale * U.reach.value + 2;
      let shown = 0, built = 0;
      for (const c of chunks) {
        const v = camPos.distanceTo(c.centre) < r + c.radius;
        if (v && c.stones === null && built < maxBuilds) { makeChunk(c); built++; }
        if (c.stones) c.stones.visible = v;
        if (v && c.stones) shown += c.count;
      }
      return shown;
    },
    stoneCount: () => chunks.reduce((a, c) => a + c.count, 0),
    // the host slot (HOST in lane.js): { tint, wetness, snow, moss } over { s0, s1 } of arc length, on body and stones alike
    setAttributes(name, value, where) { this.setHost(asValues(name, value), where); },
    setHost(v, where) {
      const r = { test: sRange(where), v }; hostRanges.push(r);
      if (Object.keys(v).some(k => hostName(k) === 'damage')) { build(); return; }
      for (const m of group.children) {
        const g = m.geometry, aw = g.attributes.aw;
        if (aw) paintHost(g.attributes.host, i => aw.array[i * 4], [r]);
        else { const c = chunks.find(c => c.stones === m); if (c) paintHost(g.attributes.host, i => c.s[i], [r]); }
      }
    },
    getHost: s => hostAt(hostRanges, s),
    hostAttributes: () => group.children.map(m => m.geometry.attributes.host),
    // lod at s: 1 where real stones are built and shown (inside the lod radius), 0 where only the painted body is drawn
    lodAt: s => { const c = chunks.find(c => s >= c.s0 && s < c.s1); return c && c.stones && c.stones.visible ? 1 : 0; },
    halfWidthAt: () => K.baseWidth / 2,
    set(knobs = {}) {
      if (knobs.kind && knobs.kind !== kind) { kind = knobs.kind; K = knobValues(wallKnobs, wallKindDefaults[kind], knobs); setUniforms(U, wallKnobs, K); build(); return true; }
      Object.assign(K, knobs); setUniforms(U, wallKnobs, knobs);
      const geo = ['height', 'baseWidth', 'topWidth', 'course', 'stoneLen', 'stoneVar', 'gap', 'bulge', 'coping', 'copingH', 'through', 'lean', 'slumps', 'collapses', 'fallen', 'repairs', 'seed'];
      if (geo.some(k => k in knobs)) build();
      return false;
    },
    dispose() {
      for (const c of group.children) c.geometry.dispose(); template.dispose();
      if (--look.users === 0) { look.bodyMat?.dispose(); look.stoneMat?.dispose(); looks.delete(lookKey); }
    },
  };
}
