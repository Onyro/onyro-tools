// COPES ON EDGE. Edge and contact detail for any wall owner: one stone is a split slab, thin along the wall (5 to 11 cm), as wide as the wall's top across it, 16 to 34 cm tall; its outline is a broken polygon (a chipped or sloping top, a corner gone, a point), its two broad faces are split-rough and a little wedged, its arrises worn just round. They lean in runs, as copes settle (a run leaning one way, a stone stood upright between), with the odd tall one, the odd gap where one fell (with neglect). The stone's surface is the rough-stone tile (sdk/src/detail/index.js stoneMaterial kind 'rough-stone', with its centimetre crust), so no uv: the material maps itself from position and normal. copeStones(line, o) -> [{ s, c: [x, y, z], th, hs, wd, yaw, lean, roll, seed }] the stones along a plan line [[x, z],...] (metres) o: { top (the wall's top above y 0, or a function of the distance s along the line), width (the wall's top across), care (1 kept, 0 let go: gaps), seed, step (a stone's thickness, 0.09) } copeGeometry(THREE, stones, o) -> BufferGeometry (position, normal, frameN; indexed; o.origin subtracted), o.lod 0 (16-point outline, 4 slices, 2 face rings) or 1 (10 points, 2 slices, 1 ring) copeRow(env, line, o) -> { group (= mesh), stones, cells, tris, trisFar, dispose } env { THREE, TSL }; o as both above, plus o.material (a material to share: a rough-stone stoneMaterial with frameAttr 'frameN', the attribute the geometry carries; by default one is made from o.look, o.sun, o.age...), o.cell, o.far (the LOD) Cost: about 290 triangles a stone at lod 0 (a 21 m wall 261 stones, 75 k), 100 at lod 1 (26 k); two draw calls a 4 m cell (the shown level and its shadow).
import { stoneMaterial } from './index.js';
import { mulberry32 } from '../attrs/noise.js';

const mul32 = (s) => mulberry32(s);
const TAU = Math.PI * 2;

/** the stones along a line: thickness, height, lean in runs, a fallen one now and then */
export function copeStones(line, o = {}) {
  const rnd = mul32(0xc0be ^ ((o.seed ?? 1) * 2654435761)), care = o.care ?? 0.5, step = o.step ?? 0.09, width = o.width ?? 0.42, topAt = typeof o.top === 'function' ? o.top : () => o.top ?? 1.3, out = [];
  let acc = 0;
  for (let k = 0; k + 1 < line.length; k++) {
    const [ax, az] = line[k], [bx, bz] = line[k + 1], L = Math.hypot(bx - ax, bz - az); if (L < 0.05) continue;
    const tx = (bx - ax) / L, tz = (bz - az) / L, yaw = Math.atan2(-tz, tx);
    // runs: a lean held for 3 to 12 stones, then a change (copes settle in runs, leaning on each other)
    let s = 0.02, runLeft = 0, runLean = 0, tall = 0;
    while (s < L - 0.03) {
      if (runLeft-- <= 0) { runLeft = 3 + Math.floor(rnd() * 10); runLean = rnd() < 0.3 ? 0 : (rnd() < 0.5 ? -1 : 1) * (0.1 + 0.28 * rnd()); tall = rnd() < 0.25 ? 0.06 * rnd() : 0; }
      const th = step * (0.6 + 0.8 * rnd() ** 1.3), lean = runLean + (rnd() - 0.5) * 0.12, hs = 0.17 + 0.13 * rnd() + tall + (rnd() < 0.06 ? 0.08 : 0);
      // a leaning slab takes more of the line (its foot and its top are offset) but leans on its neighbour, so the spacing follows the lean's cosine
      const pitch = th / Math.max(0.55, Math.cos(lean)) * (0.84 + 0.1 * rnd()), mid = s + pitch / 2;
      s += pitch; if (mid > L - 0.02) break;
      if (rnd() < 0.025 * (1 - care)) { s += 0.03 * rnd(); continue; }
      const x = ax + tx * mid, z = az + tz * mid, off = (rnd() - 0.5) * 0.04;
      out.push({ s: acc + mid, c: [x - tz * off, topAt(acc + mid) - hs * (0.12 + 0.1 * rnd()), z + tx * off], th, hs, wd: width * (0.78 + 0.26 * rnd()), yaw: yaw + (rnd() - 0.5) * 0.12, lean, roll: (rnd() - 0.5) * 0.1, seed: Math.floor(rnd() * 1e9) });
    }
    acc += L;
  }
  return out;
}

/** a stone's outline across the wall (x across, y up; its foot at y 0), a broken polygon of n points, counter-clockwise from the foot's left corner */
function outline(st, n, rnd) {
  const w = st.wd / 2, h = st.hs;
  // the top: a sloping or peaked line with two or three breaks (chips), never flat
  const slope = (rnd() - 0.5) * 0.5 * h, peak = rnd() < 0.35 ? (0.15 + 0.3 * rnd()) * h : 0, peakAt = (rnd() - 0.5) * 1.2, cutL = rnd() < 0.55 ? (0.12 + 0.3 * rnd()) : 0, cutR = rnd() < 0.55 ? (0.12 + 0.3 * rnd()) : 0;
  const nb = Math.max(2, Math.round(n * 0.2)), nt = n - 2 * nb - 2, waist = 1 + (rnd() - 0.5) * 0.14, taper = 0.82 + 0.16 * rnd();
  const topY = (x) => { const t = x / w; let y = h * (0.86 + 0.08 * Math.sin(t * 2.3 + st.seed)) + slope * t * 0.5 + peak * Math.max(0, 1 - Math.abs(t - peakAt) * 1.6); if (t < -1 + cutL * 1.6) y -= (cutL * 1.6 - (t + 1)) * h * 0.55; if (t > 1 - cutR * 1.6) y -= (t - 1 + cutR * 1.6) * h * 0.55; return y; };
  const side = (y) => w * (1 + (waist - 1) * Math.sin(Math.PI * Math.min(1, y / h)) - (1 - taper) * (y / h)) * (1 + (rnd() - 0.5) * 0.06);
  // the bottom edge, the right side up, the top right to left, the left side down
  const bot = [[-w * 0.98, 0], [w * 0.98, 0]];
  const right = Array.from({ length: nb }, (_, i) => { const y = topY(w * 0.95) * (i + 1) / (nb + 1); return [side(y), y]; });
  const top = Array.from({ length: nt }, (_, i) => { const x = w * (1 - 2 * (i + 0.5) / nt) * taper; return [x, topY(x / taper) + (rnd() - 0.5) * 0.025 * h]; });
  const left = Array.from({ length: nb }, (_, i) => { const y = topY(-w * 0.95) * (nb - i) / (nb + 1); return [-side(y), y]; });
  return [...bot, ...right, ...top, ...left];
}

/** one geometry for every stone of a row (world positions: the stones are where the wall is) */
export function copeGeometry(THREE, stones, o = {}) {
  const lod = o.lod ?? 0, n = lod ? 10 : 16, slices = lod ? 2 : 4, rings = lod ? 1 : 2, pos = [], fr = [], idx = [], O = o.origin ?? [0, 0, 0];
  for (const st of stones) {
    const rnd = mul32(st.seed), ol = outline(st, n, rnd), m = ol.length, base = pos.length / 3, i0 = idx.length;
    const cx = ol.reduce((a, p) => a + p[0], 0) / m, cy = ol.reduce((a, p) => a + p[1], 0) / m;
    // split faces: each broad face a few broad facets (a plane per face, tilted, and a low noise), the slab a little wedged (thicker at its foot)
    const fA = [(rnd() - 0.5) * 0.12, (rnd() - 0.5) * 0.12], fB = [(rnd() - 0.5) * 0.12, (rnd() - 0.5) * 0.12], wedge = 0.15 + 0.25 * rnd(), ph = rnd() * TAU, bev = Math.min(0.012, st.th * 0.16);
    const face = (x, y, sg) => { const f = sg > 0 ? fA : fB, half = st.th / 2 * (1 + wedge * (0.5 - y / st.hs)); return sg * (half + f[0] * x + f[1] * (y - st.hs / 2) + 0.004 * Math.sin(x * 37 + ph) * Math.sin(y * 29 + ph * 2)); };
    // the frame: the slab's thickness along the wall (local x), across (local z), up (y); yaw about y, lean about the across axis, roll about the along axis
    const cy_ = Math.cos(st.yaw), sy_ = Math.sin(st.yaw), cl = Math.cos(st.lean), sl = Math.sin(st.lean), cr = Math.cos(st.roll), sr = Math.sin(st.roll);
    const rot = (a, y, z) => { const x1 = a * cl - y * sl, y1 = a * sl + y * cl, y2 = y1 * cr - z * sr, z2 = y1 * sr + z * cr; return [x1 * cy_ + z2 * sy_, y2, -x1 * sy_ + z2 * cy_]; };
    // a vertex: its place (thickness a, up y, across z: leaned, rolled, turned to the line) and the direction the tile is laid by there (frameN: the broad faces their own axis, the band
    // round the edge the outline's outward normal, so the tile does not swirl round the worn arrises)
    const put = (a, y, z, d) => { const q = rot(a, y, z); pos.push(st.c[0] + q[0] - O[0], st.c[1] + q[1] - O[1], st.c[2] + q[2] - O[2]); fr.push(...rot(...d)); };
    const onrm = ol.map((p, i) => { const a = ol[(i + m - 1) % m], b = ol[(i + 1) % m], tz = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tz, ty) || 1; let nz = ty / l, ny = -tz / l; if (nz * (p[0] - cx) + ny * (p[1] - cy) < 0) { nz = -nz; ny = -ny; } return [0, ny, nz]; });
    // the side band: slices from face -1 to face +1; the end slices inset by the bevel (worn arrises)
    for (let k = 0; k <= slices; k++) {
      const t = k / slices, edge = k === 0 || k === slices ? 1 : 0;
      for (const [i, [x, y]] of ol.entries()) { const ins = edge ? bev : 0, len = Math.hypot(x - cx, y - cy) || 1, X = x - (x - cx) / len * ins, Y = Math.max(0, y - (y - cy) / len * ins); put(face(X, Y, -1) * (1 - t) + face(X, Y, 1) * t, Y, X, onrm[i]); }
    }
    for (let k = 0; k < slices; k++) for (let i = 0; i < m; i++) { const a = base + k * m + i, b = base + k * m + (i + 1) % m, c = a + m, d = b + m; idx.push(a, c, b, b, c, d); }
    // the broad faces: rings toward the centre, then the centre (the face's facets and noise ride on them)
    for (const sg of [-1, 1]) {
      let prev = base + (sg < 0 ? 0 : slices * m);
      for (let r = 1; r <= rings; r++) {
        const k = 1 - r / (rings + 1), cur = pos.length / 3;
        for (const [x, y] of ol) { const X = cx + (x - cx) * k * 0.97, Y = cy + (y - cy) * k * 0.97; put(face(X, Y, sg), Y, X, [sg, 0, 0]); }
        for (let i = 0; i < m; i++) { const a = prev + i, b = prev + (i + 1) % m, c = cur + i, d = cur + (i + 1) % m; if (sg < 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); }
        prev = cur;
      }
      const ctr = pos.length / 3; put(face(cx, cy, sg), cy, cx, [sg, 0, 0]);
      for (let i = 0; i < m; i++) { const a = prev + i, b = prev + (i + 1) % m; if (sg < 0) idx.push(a, b, ctr); else idx.push(a, ctr, b); }
    }
    // the winding by the stone's signed volume (outward faces whatever the outline's turn)
    let vol = 0; const P = (v) => [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]];
    for (let t = i0; t < idx.length; t += 3) { const [a, b, c] = [P(idx[t]), P(idx[t + 1]), P(idx[t + 2])]; vol += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]); }
    if (vol < 0) for (let t = i0; t < idx.length; t += 3) { const x = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = x; }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('frameN', new THREE.Float32BufferAttribute(fr, 3)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}

/** the row: the stones in cells along the line (o.cell m, 4), each a THREE.LOD (the full stone near, the 10-point one beyond o.far m, 7), one rough-stone material (shared if o.material) */
export function copeRow(env, line, o = {}) {
  const { THREE, TSL } = env, stones = copeStones(line, o), cell = o.cell ?? 4, far = o.far ?? 7, cells = new Map(), geos = [];
  const mat = o.material ?? stoneMaterial({ THREE, TSL }, { kind: 'rough-stone', look: o.look, c1: o.c1, c2: o.c2, sun: o.sun, age: o.age ?? 0.7, wet: o.wet ?? 0.25, care: o.care ?? 0.5, exposure: o.exposure ?? 0.8, top: (typeof o.top === 'number' ? o.top : 1.3) + 0.35, seed: (o.seed ?? 1) + 17, relief: o.relief ?? 1, frameAttr: 'frameN' });
  for (const s of stones) { const k = Math.floor(s.s / cell); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(s); }
  // a cell sits at its centre in plan (THREE.LOD measures from there); y stays the wall's own, since the material reads the height above the foot from positionLocal.y
  const group = new THREE.Group(); group.name = 'detail-copes'; let tris = 0, trisFar = 0;
  for (const list of cells.values()) {
    const c = [0, 1, 2].map((i) => (i === 1 ? 0 : list.reduce((a, s) => a + s.c[i], 0) / list.length)), lodObj = new THREE.LOD();
    for (const [lv, dist] of [[0, 0], [1, far]]) {
      const g = copeGeometry(THREE, list, { ...o, lod: lv, origin: c }), m = new THREE.Mesh(g, mat); m.name = 'detail-copes'; m.castShadow = m.receiveShadow = true; m.position.set(...c);
      lodObj.addLevel(m, dist); geos.push(g); if (lv) trisFar += g.index.count / 3; else tris += g.index.count / 3;
    }
    group.add(lodObj);
  }
  return { mesh: group, group, stones, cells: cells.size, tris, trisFar, dispose() { for (const g of geos) g.dispose(); if (!o.material) mat.dispose(); group.removeFromParent(); } };
}
