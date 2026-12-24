// drawn with the shared rock material from rock-wear.js (one shader for rocks and cliffs). createCliff(line, height, { THREE, TSL, heightAt, knobs, style, seed, materials, colours }) -> { group, update(camera), terrainDelta(x, z), scree(knobs, seed, heightAt), stats, set(knobs), dispose() } torRows({ library, x, z, heightAt, seed, height, knobs }) -> instance rows: a granite tor of stacked corestones line: [[x, z],...] in world metres. The face looks toward N = (t.z, -t.x) for tangent t (walking the line, the face is on your right when +z points down the screen); `flip` turns it round. heightAt(x, z) is the host terrain *before* the cliff; terrainDelta(x, z) is what to add to it so the ground rises to the cliff top behind the face and a talus slope builds up in front. The face reaches `skirt` metres below the ground, so it always sits into the terrain. The face is a height field across the line: offset(u, y) outward along N, made of batter (lean back) + strata (layers of random thickness and hardness, soft ones recessed) + joints (vertical cracks, blocks between them set in or out, corners rounded for granite) + gullies (some joints widened) + a wave-cut notch (sea cliffs) + tafoni alcoves (sandstone) + karren runnels (limestone) + fbm roughness. The top rolls back over a rounded lip into a cap that tucks under the plateau. Columns are cut into chunks; each chunk has three LODs that share one vertex buffer (every 1st, 3rd, 9th column and row) and all carry the finest normals. Flaps at the chunk ends hide the cracks between neighbouring chunks at different LODs.

import { rng, noise2, fbm2, defaultsOf, makeRow, hashSeed, qMul, qAxis } from './rock-stones.js';

export const CLIFF_KNOBS = {
  batter:      { type: 'float', default: 0.12, min: -0.1, max: 0.6, step: 0.01, group: 'cliff', desc: 'How much the face leans back: metres back per metre up.' },
  layerThick:  { type: 'float', default: 1.6, min: 0.2, max: 8, step: 0.05, group: 'cliff', desc: 'Average thickness of a rock layer, in metres.' },
  layerVar:    { type: 'float', default: 0.6, min: 0, max: 1, step: 0.01, group: 'cliff', desc: 'How much layer thickness varies.' },
  relief:      { type: 'float', default: 1.6, min: 0, max: 3, step: 0.05, group: 'cliff', desc: 'How far hard layers stand out from soft ones, in metres.' },
  dip:         { type: 'float', default: 4, min: -30, max: 30, step: 0.5, group: 'cliff', desc: 'Tilt of the layers along the cliff, in degrees.' },
  jointSpacing:{ type: 'float', default: 4, min: 0.8, max: 20, step: 0.1, group: 'cliff', desc: 'Distance between vertical joints, in metres.' },
  jointDepth:  { type: 'float', default: 0.35, min: 0, max: 2, step: 0.01, group: 'cliff', desc: 'How deep the joints are cut, in metres.' },
  jointWidth:  { type: 'float', default: 0.35, min: 0.05, max: 1.5, step: 0.01, group: 'cliff', desc: 'Width of a joint crack, in metres.' },
  jointLean:   { type: 'float', default: 0, min: 0, max: 40, step: 0.5, group: 'cliff', desc: 'How far joints lean off vertical, in degrees; each layer leans its own way.' },
  jointJitter: { type: 'float', default: 0.4, min: 0, max: 1, step: 0.01, group: 'cliff', desc: 'How irregular the joint spacing is.' },
  blockTilt:   { type: 'float', default: 0, min: 0, max: 3, step: 0.05, group: 'cliff', desc: 'Each block\'s face tilts its own way by up to this many metres, so faces are not flush.' },
  layerWarp:   { type: 'float', default: 0.5, min: 0, max: 3, step: 0.05, group: 'cliff', desc: 'How much the layers bend and swell (granite sheets curve with the surface).' },
  stagger:     { type: 'float', default: 0.6, min: 0, max: 1, step: 0.01, group: 'cliff', desc: 'Joints step sideways from layer to layer (1) or run straight down (0).' },
  blockRelief: { type: 'float', default: 0.5, min: 0, max: 2.5, step: 0.05, group: 'cliff', desc: 'How far each block between joints sits in or out, in metres.' },
  blockRound:  { type: 'float', default: 0.1, min: 0, max: 3, step: 0.05, group: 'cliff', desc: 'Rounding of block corners, in metres (granite weathers to rounded blocks).' },
  sheeting:    { type: 'float', default: 0, min: 0, max: 1, step: 0.01, group: 'cliff', desc: 'Horizontal joints round the blocks too, as in granite sheets.' },
  gullies:     { type: 'float', default: 0.12, min: 0, max: 0.6, step: 0.01, group: 'cliff', desc: 'Share of joints widened into gullies and chimneys.' },
  gullyDepth:  { type: 'float', default: 1.4, min: 0, max: 4, step: 0.05, group: 'cliff', desc: 'How deep the gullies are, in metres.' },
  notch:       { type: 'float', default: 0, min: 0, max: 4, step: 0.05, group: 'cliff', desc: 'Depth of a wave-cut notch at the foot, in metres (sea cliffs).' },
  notchHeight: { type: 'float', default: 1.2, min: 0, max: 8, step: 0.05, group: 'cliff', desc: 'Height of that notch above the ground, in metres.' },
  alcoves:     { type: 'float', default: 0, min: 0, max: 1, step: 0.01, group: 'cliff', desc: 'Honeycomb hollows (tafoni) eaten into the face.' },
  alcoveSize:  { type: 'float', default: 2.2, min: 0.4, max: 8, step: 0.05, group: 'cliff', desc: 'Size of those hollows, in metres.' },
  runnels:     { type: 'float', default: 0, min: 0, max: 1, step: 0.01, group: 'cliff', desc: 'Vertical grooves dissolved by rain (limestone karren).' },
  rough:       { type: 'float', default: 0.6, min: 0, max: 1.5, step: 0.01, group: 'cliff', desc: 'Irregularity of the whole face, in metres.' },
  topVar:      { type: 'float', default: 0.18, min: 0, max: 0.6, step: 0.01, group: 'cliff', desc: 'How much the cliff height wanders along its length.' },
  topRound:    { type: 'float', default: 1.2, min: 0.2, max: 6, step: 0.05, group: 'cliff', desc: 'Radius of the rounded lip at the top, in metres.' },
  endTaper:    { type: 'float', default: 30, min: 2, max: 120, step: 1, group: 'cliff', desc: 'Length over which the cliff dies into the ground at each end, in metres.' },
  talus:       { type: 'float', default: 0.12, min: 0, max: 0.4, step: 0.01, group: 'cliff', desc: 'Height of the talus slope at the foot, as a share of the cliff height.' },
  apron:       { type: 'float', default: 14, min: 2, max: 60, step: 0.5, group: 'cliff', desc: 'How far the talus and scree reach out from the foot, in metres.' },
  cell:        { type: 'float', default: 0.4, min: 0.2, max: 1.5, step: 0.05, group: 'cliff', desc: 'Mesh spacing of the closest detail level, in metres.' },
  flip:        { type: 'bool', default: false, group: 'cliff', desc: 'Turn the face to the other side of the line.' },
};

// the members: one cliff engine, five rock styles
export const CLIFF_STYLES = {
  sedimentary: { label: 'layered sedimentary', knobs: { layerThick: 1.4, relief: 1.8, dip: 4, jointSpacing: 5, stagger: 0.8, blockRelief: 0.68, blockRound: 0.15, gullies: 0.1, rough: 0.54 } },
  granite:     { label: 'granite', knobs: { layerThick: 6.5, layerVar: 0.9, relief: 0.9, dip: 3, jointSpacing: 10, jointDepth: 0.8, jointWidth: 0.6, stagger: 0.45, blockRelief: 2.2, blockRound: 0.8, sheeting: 0.6, gullies: 0.2, gullyDepth: 2.6, rough: 0.75, batter: 0.08, topRound: 3, jointLean: 22, jointJitter: 0.9, blockTilt: 1.4, layerWarp: 1.8 } },
  limestone:   { label: 'jointed limestone', knobs: { layerThick: 2.6, relief: 0.63, dip: 1, jointSpacing: 3.2, jointDepth: 0.7, jointWidth: 0.3, stagger: 0.05, blockRelief: 0.94, blockRound: 0.2, gullies: 0.22, gullyDepth: 1.6, runnels: 0.35, rough: 0.4, batter: 0.04 } },
  sea:         { label: 'sea cliff', knobs: { layerThick: 1.1, relief: 1.44, dip: 9, jointSpacing: 4, stagger: 0.6, blockRelief: 1.19, blockRound: 0.25, gullies: 0.25, gullyDepth: 2.2, notch: 1.8, notchHeight: 1.3, rough: 0.72, batter: 0.18 } },
  sandstone:   { label: 'desert sandstone', knobs: { layerThick: 3.2, layerVar: 0.8, relief: 1.26, dip: 1.5, jointSpacing: 9, jointDepth: 0.4, stagger: 0.3, blockRelief: 0.85, blockRound: 0.9, gullies: 0.15, alcoves: 0.75, alcoveSize: 3, rough: 0.5, batter: 0.03, topRound: 3 } },
};

export const SCREE_KNOBS = {
  screeCount:  { type: 'int', default: 6, min: 0, max: 30, step: 0.5, group: 'scree', desc: 'Scree stones per metre of cliff.' },
  cones:       { type: 'float', default: 0.6, min: 0, max: 1, step: 0.01, group: 'scree', desc: 'How much scree gathers in cones below gullies rather than spreading evenly.' },
  screeMin:    { type: 'float', default: 0.08, min: 0.02, max: 1, step: 0.01, group: 'scree', desc: 'Smallest scree stone, in metres.' },
  screeMax:    { type: 'float', default: 1.4, min: 0.1, max: 5, step: 0.05, group: 'scree', desc: 'Largest scree stone, in metres.' },
  sorting:     { type: 'float', default: 0.7, min: 0, max: 1, step: 0.01, group: 'scree', desc: 'Big blocks roll further out than small ones.' },
};

const sstep = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
const hh = (a, b, s) => hashSeed(((a * 73856093) ^ (b * 19349663) ^ (s * 83492791)) | 0);

// resample a polyline by arc length through a Catmull-Rom spline
function resample(line, du) {
  const P = line.map(p => [p[0], p[1]]);
  const dense = [];
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
    const n = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / (du * 0.25)));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const c = (a, b, cc, d) => 0.5 * (2 * b + (-a + cc) * t + (2 * a - 5 * b + 4 * cc - d) * t2 + (-a + 3 * b - 3 * cc + d) * t3);
      dense.push([c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  dense.push(P[P.length - 1]);
  const acc = [0];
  for (let i = 1; i < dense.length; i++) acc.push(acc[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
  const L = acc[acc.length - 1], n = Math.max(2, Math.round(L / du) + 1), out = [];
  let j = 0;
  for (let i = 0; i < n; i++) {
    const s = i / (n - 1) * L;
    while (j < acc.length - 2 && acc[j + 1] < s) j++;
    const f = (s - acc[j]) / Math.max(1e-9, acc[j + 1] - acc[j]);
    out.push([dense[j][0] + (dense[j + 1][0] - dense[j][0]) * f, dense[j][1] + (dense[j + 1][1] - dense[j][1]) * f, s]);
  }
  return { pts: out, length: L };
}

export function createCliff(line, height, { THREE, TSL, heightAt, knobs = {}, style = 'sedimentary', seed = 1, materials, colours } = {}) {
  let K = { ...defaultsOf(CLIFF_KNOBS), ...(CLIFF_STYLES[style]?.knobs || {}), ...knobs };
  const group = new THREE.Group(); group.name = 'cliff';
  const st = { length: 0, columns: 0, rows: 0, verts: 0, chunks: 0, buildMs: 0, tris: [0, 0, 0], drawnTris: 0 };
  let C = null;   /* the built cliff: columns, rows, buffers */
  let chunks = [];

  function build() {
    const t0 = performance.now();
    for (const c of chunks) for (const m of c.meshes) { group.remove(m); m.geometry.dispose(); }
    chunks = [];
    const R = rng(seed * 6007 + 3), du = K.cell, dv = K.cell;
    const { pts, length } = resample(line, du);
    const NU = pts.length, sgn = K.flip ? -1 : 1;
    // columns: point, tangent, outward normal, ground, height
    const cols = pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(NU - 1, i + 1)], tx = b[0] - a[0], tz = b[1] - a[1], tl = Math.hypot(tx, tz) || 1;
      const t = [tx / tl, tz / tl], n = [sgn * t[1], -sgn * t[0]];
      const g = heightAt(p[0] + n[0] * 1.5, p[1] + n[1] * 1.5);
      const u = p[2], taper = sstep(0, K.endTaper, u) * sstep(length, length - K.endTaper, u);
      const H = Math.max(0.01, height * (1 + K.topVar * fbm2(u / 45, 0.3, seed + 11, 3) * 1.6) * taper);
      return { x: p[0], z: p[1], u, t, n, g, H };
    });
    // layers in absolute height, random thickness and hardness
    const yMin = Math.min(...cols.map(c => c.g)) - 12, yMax = Math.max(...cols.map(c => c.g + c.H)) + 12;
    const bounds = [yMin - 40], hard = [];
    while (bounds[bounds.length - 1] < yMax + 40) {
      const th = K.layerThick * Math.exp((R() - 0.5) * 2 * K.layerVar);
      bounds.push(bounds[bounds.length - 1] + th); hard.push(R());
    }
    const dipT = Math.tan(K.dip * Math.PI / 180);
    const skirt = 3, capRows = 10, R0 = K.topRound;
    const faceRows = Math.max(4, Math.ceil((Math.max(...cols.map(c => c.H)) + skirt) / dv));
    const NV = faceRows + capRows;

    // the face offset at (u, y) above ground g; also returns strata coordinate and joint proximity
    const info = { strata: 0, joint: 0 };
    function offsetAt(u, y, g) {
      const v = y - g;
      let o = -K.batter * Math.max(v, 0);
      // strata
      const yl = y + u * dipT + K.layerWarp * K.layerThick * fbm2(u * 0.03, y * 0.05, seed + 1, 2);
      let lo = 0, hi = bounds.length - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (bounds[m] <= yl) lo = m; else hi = m; }
      const th = bounds[lo + 1] - bounds[lo], fr = (yl - bounds[lo]) / th;
      const hd = hard[lo] ?? 0.5;
      // soft blend at the boundaries: hard layers round over, soft layers undercut
      const bw = Math.min(0.45, 0.35 / Math.max(0.3, th));
      const below = hard[lo - 1] ?? hd, above = hard[lo + 1] ?? hd;
      let hb = hd;
      if (fr < bw) hb = hd + (below - hd) * 0.5 * (1 - sstep(0, bw, fr));
      else if (fr > 1 - bw) hb = hd + (above - hd) * 0.5 * (1 - sstep(0, bw, 1 - fr));
      o += K.relief * (hb - 0.5);
      info.strata = lo + fr;
      const dl = Math.min(fr, 1 - fr) * th;
      // joints, staggered per layer
      const sp = K.jointSpacing;
      const shift = (hh(lo, 5, seed) - 0.5) * K.stagger * sp;
      const lean = Math.tan(K.jointLean * Math.PI / 180 * (hh(lo, 11, seed) * 2 - 1)) * (y - bounds[lo]);
      const jp = (u + shift + lean + sp * K.jointJitter * fbm2(u / sp * 0.6, lo * 0.37, seed + 2, 2)) / sp;
      const blk = Math.floor(jp), jf = jp - blk, dj = Math.min(jf, 1 - jf) * sp;
      const nearJ = jf < 0.5 ? blk : blk + 1;
      const layerGroup = K.stagger > 0.3 ? lo : 0;
      o += K.blockRelief * (hh(blk, layerGroup, seed + 7) - 0.5);
      if (K.blockTilt > 0) o += K.blockTilt * (hh(blk, lo, seed + 19) - 0.5) * (fr - 0.5) * 2 + K.blockTilt * 0.5 * (hh(blk, lo, seed + 20) - 0.5) * (jf - 0.5) * 2;
      o -= K.jointDepth * (1 - sstep(0, K.jointWidth, dj));
      if (K.blockRound > 0) {
        const r = K.blockRound, a = Math.max(0, r - dj), b = K.sheeting > 0 ? Math.max(0, r - dl / Math.max(0.05, K.sheeting)) : 0;
        const q = Math.min(r, Math.hypot(a, b));
        o -= r - Math.sqrt(Math.max(0, r * r - q * q));
      }
      if (K.gullies > 0 && hh(nearJ, 3, seed + 9) < K.gullies) {
        const gw = sp * 0.22 * (0.6 + hh(nearJ, 4, seed));
        o -= K.gullyDepth * Math.exp(-((dj / gw) ** 2)) * sstep(-1, 3, v);
      }
      info.joint = 1 - sstep(0, K.jointWidth * 2.5, dj);
      if (K.notch > 0) o -= K.notch * Math.exp(-(((v - K.notchHeight) / 1.1) ** 2)) * (0.75 + 0.25 * noise2(u * 0.2, 0, seed + 4));
      if (K.alcoves > 0) {
        // tafoni: hollows eaten into soft beds and low on the face, wider than tall, a steep visor above and a flat floor,
        // ragged outlines, and a honeycomb of small cells nested inside the big ones and in patches between them
        const soft = Math.pow(1 - hd, 1.2) * 1.5 + 0.35 + 0.4 * (1 - sstep(0, height * 0.6, v));
        const patch = K.alcoves * soft * (0.3 + 1.4 * Math.max(0, fbm2(u / 22, y / 15, seed + 17, 2) + 0.25));
        const cellHollow = (s, salt, depthK) => {
          const cu = Math.floor(u / s), cy = Math.floor(y / s);
          let best = 0;
          for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
            const a = cu + i, b = cy + j;
            if (hh(a, b, seed + salt) > patch * 0.75) continue;
            const cx = (a + 0.1 + 0.8 * hh(a, b, seed + salt + 1)) * s, cyy = (b + 0.1 + 0.8 * hh(a, b, seed + salt + 2)) * s;
            const rr = s * (0.3 + 0.7 * hh(a, b, seed + salt + 3) ** 1.5);
            const dy = y - cyy, dyS = dy > 0 ? dy * 1.7 : dy * 0.8;
            const wob = 1 + 0.4 * fbm2(u * 0.9 / rr + a, y * 0.9 / rr + b, seed + salt + 4, 3);
            const d2 = (((u - cx) / 1.6) ** 2 + dyS * dyS) / (rr * rr * wob * wob);
            if (d2 < 1) best = Math.max(best, Math.pow(1 - d2, 0.55) * rr * depthK);
          }
          return best;
        };
        const big = cellHollow(K.alcoveSize, 13, 0.75);
        const small = cellHollow(K.alcoveSize * 0.3, 41, 0.45) * (big > 0 ? 1 : 0.55 * sstep(0.6, 1.2, patch));
        o -= big + small;
      }
      if (K.runnels > 0) {
        // karren: grooves of wandering spacing, in patches, strongest high on the face where rain runs off the top
        const r = 0.5 + 0.5 * Math.sin(u * Math.PI * 2 / 0.6 + 7 * fbm2(u * 0.25, y * 0.04, seed + 5, 2));
        const patchR = sstep(-0.1, 0.35, fbm2(u / 9, y / 14, seed + 18, 2));
        o -= K.runnels * 0.22 * r * r * r * patchR * sstep(0.2, 0.7, v / Math.max(1, height));
      }
      o += K.rough * (1.6 * fbm2(u * 0.1, y * 0.1, seed + 6, 4) + 0.35 * noise2(u * 0.8, y * 0.8, seed + 8));
      return o;
    }

    // vertex grid: NU columns x NV rows
    const NVt = NU * NV;
    const pos = new Float32Array(NVt * 3), rd = new Float32Array(NVt * 4), off = new Float32Array(NVt), nrm = new Float32Array(NVt * 3);
    const ground = new Float32Array(NVt);
    for (let i = 0; i < NU; i++) {
      const c = cols[i];
      const yTop = c.g + c.H;
      const faceTop = Math.max(c.g - skirt + 0.1, yTop - R0);
      let minO = 1e9;
      for (let j = 0; j < faceRows; j++) {
        const y = c.g - skirt + (faceTop - (c.g - skirt)) * j / (faceRows - 1);
        const o = offsetAt(c.u, y, c.g);
        minO = Math.min(minO, o);
        const k = i * NV + j;
        pos.set([c.x + c.n[0] * o, y, c.z + c.n[1] * o], k * 3);
        off[k] = o; ground[k] = y - c.g;
        rd[k * 4 + 2] = info.strata; rd[k * 4 + 3] = info.joint;   /* rdata.z strata coordinate, rdata.w crack (joint nearness 0..1) */
      }
      // lip: quarter round then a cap that runs back and dips under the plateau
      c.rStart = Math.max(1.6, -minO + 0.6);
      const oTop = off[i * NV + faceRows - 1];
      const lip = c.rStart + 3.5;
      for (let j = 0; j < capRows; j++) {
        let nOff, y;
        if (j < 6) {
          const th = (j + 1) / 6 * Math.PI / 2;
          nOff = oTop - R0 + R0 * Math.cos(th); y = faceTop + R0 * Math.sin(th);
        } else {
          const f = (j - 5) / 4;
          nOff = oTop - R0 - (lip + oTop) * f; y = faceTop + R0 - 0.9 * f * f;
        }
        const jit = K.rough * 0.25 * noise2(c.u * 0.4, j * 0.7, seed + 12);
        const k = i * NV + faceRows + j;
        pos.set([c.x + c.n[0] * nOff, y + jit, c.z + c.n[1] * nOff], k * 3);
        off[k] = nOff; ground[k] = y - c.g;
        rd[k * 4 + 2] = info.strata; rd[k * 4 + 3] = 0;
      }
      c.yTop = faceTop + R0; c.lip = lip;
    }
    // normals from the grid (outward), cavity/edge from the offset against its local average
    const P = (i, j) => (Math.min(NU - 1, Math.max(0, i)) * NV + Math.min(NV - 1, Math.max(0, j))) * 3;
    for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
      const a = P(i + 1, j), b = P(i - 1, j), c = P(i, j + 1), d = P(i, j - 1);
      const ux = pos[a] - pos[b], uy = pos[a + 1] - pos[b + 1], uz = pos[a + 2] - pos[b + 2];
      const vx = pos[c] - pos[d], vy = pos[c + 1] - pos[d + 1], vz = pos[c + 2] - pos[d + 2];
      let nx = vy * uz - vz * uy, ny = vz * ux - vx * uz, nz = vx * uy - vy * ux;
      const col = cols[i];
      if (nx * col.n[0] + nz * col.n[1] + ny * (j >= faceRows ? 1 : 0) < 0) { nx = -nx; ny = -ny; nz = -nz; }
      const l = Math.hypot(nx, ny, nz) || 1, k = i * NV + j;
      nrm.set([nx / l, ny / l, nz / l], k * 3);
    }
    const blur = new Float32Array(NVt), rad = Math.max(2, Math.round(1.4 / du));
    for (let i = 0; i < NU; i++) for (let j = 0; j < faceRows; j++) {
      let s = 0, n = 0;
      for (let a = -rad; a <= rad; a += 2) for (let b = -rad; b <= rad; b += 2) {
        const ii = i + a, jj = j + b; if (ii < 0 || ii >= NU || jj < 0 || jj >= faceRows) continue;
        s += off[ii * NV + jj]; n++;
      }
      blur[i * NV + j] = s / n;
    }
    for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
      const k = i * NV + j;
      const dlt = j < faceRows ? off[k] - blur[k] : 0;
      const damp = 1 - sstep(0, 1.6, ground[k]);
      // rdata.x occlusion: recess below the 1.4 m local mean + damp band near the ground, 0..1; rdata.y curvature: proud of it (+lip)
      rd[k * 4] = Math.min(1, Math.max(0, -dlt * 1.1) + damp * 0.45);
      rd[k * 4 + 1] = Math.min(1, Math.max(0, dlt * 1.3)) + (j >= faceRows && j < faceRows + 4 ? 0.35 : 0);
    }

    // chunks with nested LODs and end flaps
    const strides = [1, 3, 9], CH = 72;
    const shared = (arr, n) => new THREE.BufferAttribute(arr, n);
    for (let c0 = 0; c0 < NU - 1; c0 += CH) {
      const c1 = Math.min(NU - 1, c0 + CH), nc = c1 - c0 + 1;
      // local vertex block: grid columns c0..c1 plus two flap columns
      const nv = nc * NV + 2 * NV;
      const lp = new Float32Array(nv * 3), ln = new Float32Array(nv * 3), lr = new Float32Array(nv * 4), lm = new Float32Array(nv * 4);
      for (let i = 0; i < nc; i++) {
        lp.set(pos.subarray((c0 + i) * NV * 3, (c0 + i + 1) * NV * 3), i * NV * 3);
        ln.set(nrm.subarray((c0 + i) * NV * 3, (c0 + i + 1) * NV * 3), i * NV * 3);
        lr.set(rd.subarray((c0 + i) * NV * 4, (c0 + i + 1) * NV * 4), i * NV * 4);
      }
      for (const [f, ci] of [[0, c0], [1, c1]]) {
        const col = cols[ci];
        for (let j = 0; j < NV; j++) {
          const s = (ci * NV + j) * 3, d = (nc * NV + f * NV + j) * 3;
          lp[d] = pos[s] - col.n[0] * 0.9; lp[d + 1] = pos[s + 1] - 0.1; lp[d + 2] = pos[s + 2] - col.n[1] * 0.9;
          ln.set(nrm.subarray(s, s + 3), d); lr.set(rd.subarray((ci * NV + j) * 4, (ci * NV + j) * 4 + 4), (nc * NV + f * NV + j) * 4);
        }
      }
      for (let k = 0; k < nv; k++) lm.set([lp[k * 3], lp[k * 3 + 1], lp[k * 3 + 2], -1], k * 4);   /* no geomorph on cliffs */
      const g0 = { position: shared(lp, 3), normal: shared(ln, 3), occlusion: shared(lr, 4), rest: shared(lm, 4) };   /* canonical carriers: occlusion = (occlusion, curvature, strata, crack), rest = (rest xyz, lod) */
      let cx = 0, cy = 0, cz = 0;
      for (let k = 0; k < nc * NV; k++) { cx += lp[k * 3]; cy += lp[k * 3 + 1]; cz += lp[k * 3 + 2]; }
      const centre = new THREE.Vector3(cx, cy, cz).divideScalar(nc * NV);
      let rr = 0; for (let k = 0; k < nv; k++) rr = Math.max(rr, centre.distanceTo(new THREE.Vector3(lp[k * 3], lp[k * 3 + 1], lp[k * 3 + 2])));
      const meshes = strides.map((s, li) => {
        const ci = [], rj = [];
        for (let i = 0; i < nc; i += s) ci.push(i); if (ci[ci.length - 1] !== nc - 1) ci.push(nc - 1);
        for (let j = 0; j < faceRows; j += s) rj.push(j); if (rj[rj.length - 1] !== faceRows - 1) rj.push(faceRows - 1);
        for (let j = faceRows + (s > 1 ? 1 : 0); j < NV; j += Math.min(s, 2)) rj.push(j); if (rj[rj.length - 1] !== NV - 1) rj.push(NV - 1);
        const idx = [];
        const quad = (a, b, c, d) => idx.push(a, b, c, c, b, d);
        for (let a = 0; a < ci.length - 1; a++) for (let b = 0; b < rj.length - 1; b++) {
          const v00 = ci[a] * NV + rj[b], v10 = ci[a + 1] * NV + rj[b], v01 = ci[a] * NV + rj[b + 1], v11 = ci[a + 1] * NV + rj[b + 1];
          quad(v00, v01, v10, v11);
        }
        // flaps: end columns to their pushed-in copies
        for (let b = 0; b < rj.length - 1; b++) {
          const e0 = rj[b], e1 = rj[b + 1], f0 = nc * NV, f1 = nc * NV + NV, L = (nc - 1) * NV;
          quad(f0 + e0, e0, f0 + e1, e1); quad(e0, f0 + e0, e1, f0 + e1);   /* both sides: seen through a crack from either way */
          quad(L + e0, f1 + e0, L + e1, f1 + e1); quad(f1 + e0, L + e0, f1 + e1, L + e1);
        }
        const geo = new THREE.InstancedBufferGeometry();
        for (const [n, a] of Object.entries(g0)) geo.setAttribute(n, a);
        geo.setIndex(nv > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
        // one instance at identity: iPos (P 0, pscale 1), iRot identity, seed (seed, wetness 0.4, tint 0, wear 0.5), groundY (no ground, no geomorph)
        const inst = { iPos: [0, 0, 0, 1], iRot: [0, 0, 0, 1], seed: [hashSeed(seed), 0.4, 0, 0.5], groundY: [-1e4, 0, 0, -10] };
        for (const [n, v] of Object.entries(inst)) geo.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(v), 4));
        geo.instanceCount = 1;
        geo.boundingSphere = new THREE.Sphere(centre.clone(), rr);
        const m = new THREE.Mesh(geo, materials.rock);
        m.castShadow = true; m.receiveShadow = true; m.visible = li === 0; m.name = `cliff-chunk${chunks.length}-lod${li}`;
        group.add(m);
        return m;
      });
      chunks.push({ meshes, centre, radius: rr, tris: meshes.map(m => m.geometry.index.count / 3) });
    }
    C = { cols, NU, NV, faceRows, length, offsetAt };
    buildGrid();
    Object.assign(st, { length: Math.round(length), columns: NU, rows: NV, verts: NVt, chunks: chunks.length, buildMs: Math.round(performance.now() - t0),
      tris: [0, 1, 2].map(l => chunks.reduce((s, c) => s + c.tris[l], 0)) });
  }

  // nearest-column lookup for terrainDelta
  let grid = null; const GC = 20;
  function buildGrid() {
    grid = new Map();
    C.cols.forEach((c, i) => { if (i % 2) return; const k = Math.floor(c.x / GC) + ',' + Math.floor(c.z / GC); (grid.get(k) || grid.set(k, []).get(k)).push(i); });
  }
  function nearest(x, z) {
    const gx = Math.floor(x / GC), gz = Math.floor(z / GC);
    let best = -1, bd = 1e18;
    for (let r = 0; r <= 6 && (best < 0 || r * GC * 0.7 < Math.sqrt(bd) + GC); r++) {
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
        if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue;
        const L = grid.get((gx + a) + ',' + (gz + b)); if (!L) continue;
        for (const i of L) { const c = C.cols[i], d = (c.x - x) ** 2 + (c.z - z) ** 2; if (d < bd) { bd = d; best = i; } }
      }
    }
    return best;
  }
  // what to add to the host terrain: plateau behind (under the lip and cap), talus in front, both fading at the ends
  const PLATEAU = 140;
  function terrainDelta(x, z) {
    const i = nearest(x, z); if (i < 0) return 0;
    const c = C.cols[i], dx = x - c.x, dz = z - c.z;
    const s = dx * c.n[0] + dz * c.n[1], along = dx * c.t[0] + dz * c.t[1];
    let endFade = 1;
    if (i < 2 && along < 0) endFade = 1 - sstep(0, 40, -along);
    if (i > C.NU - 3 && along > 0) endFade = 1 - sstep(0, 40, along);
    if (s >= 0) {
      const t = Math.max(0, 1 - s / K.apron);
      return K.talus * c.H * t ** 1.7 * endFade;
    }
    const b = -s;
    const rise = sstep(c.rStart, c.rStart + 1.8, b) * (1 - sstep(PLATEAU, PLATEAU + 60, b));
    const top = c.yTop - 0.15 + 0.6 * fbm2(x / 30, z / 30, seed + 21, 3);
    return Math.max(0, top - heightAt(x, z)) * rise * endFade;
  }

  // scree rows at the foot: cones below gullies, size sorted outward, angular kinds
  function scree(sk = {}, sseed = seed, hAt = heightAt) {
    const S = { ...defaultsOf(SCREE_KNOBS), ...sk };
    const R = rng(sseed * 3001 + 5), rows = [];
    const L = C.length, cones = [];
    for (let u = 0; u < L; u += K.jointSpacing) if (hh(Math.round(u / K.jointSpacing), 3, seed + 9) < K.gullies * 2 + 0.05) cones.push(u);
    const n = Math.round(L * S.screeCount);
    for (let t = 0; t < n * 3 && rows.length < n; t++) {
      let u = R() * L;
      if (cones.length && R() < S.cones) u = cones[(R() * cones.length) | 0] + (R() + R() + R() - 1.5) * 5;
      if (u < 0 || u > L) continue;
      const i = Math.min(C.NU - 1, Math.round(u / K.cell)), c = C.cols[i];
      if (c.H < 2 || R() > c.H / height) continue;
      const d = Math.min(K.apron * 1.4, -Math.log(Math.max(1e-4, R())) * K.apron * 0.35);
      const sorting = 1 + S.sorting * 2.2 * d / K.apron;
      const size = Math.min(S.screeMax, S.screeMin * Math.pow(S.screeMax / S.screeMin, Math.pow(R(), 2.4)) * sorting);
      const o = C.offsetAt(c.u, c.g + 0.5, c.g);
      const dd = Math.max(0, o) + d + size * 0.55 + 0.2;
      const x = c.x + c.n[0] * dd + c.t[0] * (R() - 0.5) * 1.5, z = c.z + c.n[1] * dd + c.t[1] * (R() - 0.5) * 1.5;
      const kind = R() < 0.62 ? 'angular' : R() < 0.6 ? 'block' : 'slab';
      rows.push(makeRow({ kind, variant: (R() * 1e6) | 0, x, z, scale: size, heightAt: hAt, R,
        knobs: { tiltToGround: 0.9, tiltRandom: 18, bury: 0.22, buryVar: 0.12, imbricate: 0 }, moisture: 0.35 }));
      rows[rows.length - 1].gravel = true;
    }
    return rows;
  }

  function update(camera) {
    let tris = 0;
    for (const c of chunks) {
      const d = Math.max(0, camera.position.distanceTo(c.centre) - c.radius);
      const l = d < 55 ? 0 : d < 180 ? 1 : 2;
      c.meshes.forEach((m, i) => { m.visible = i === l; });
      tris += c.tris[l];
    }
    st.drawnTris = tris;
  }

  build();
  return {
    group, update, terrainDelta, scree, style,
    get stats() { return { ...st }; }, get columns() { return C.cols; },
    set(k = {}) { if (k.style && CLIFF_STYLES[k.style]) { style = k.style; K = { ...defaultsOf(CLIFF_KNOBS), ...CLIFF_STYLES[style].knobs }; } Object.assign(K, k); build(); },
    get knobs() { return { ...K }; },
    dispose() { for (const c of chunks) for (const m of c.meshes) m.geometry.dispose(); chunks = []; },
  };
}

// a granite tor: a heap of rounded corestones, the bottom ones sunk into the ground, the rest stacked
export function torRows({ library, x, z, heightAt, seed = 1, height = 6, knobs = {} }) {
  const R = rng(seed * 811 + 9), rows = [], lib = library;
  if (!lib.kinds.block) return rows;
  const levels = Math.max(2, Math.round(height / 1.6));
  let y = heightAt(x, z), cx = x, cz = z;
  for (let l = 0; l < levels; l++) {
    const n = l === 0 ? 3 : l < levels - 2 ? 2 : 1;
    let top = y;
    for (let k = 0; k < n; k++) {
      // granite tors: a broad jointed base, then flattened slabs stacked off-centre (sheeting joints), smaller upward
      const kind = l === 0 || !lib.kinds.slab ? 'block' : 'slab';
      const s = (2.8 - l * 1.2 / levels) * (0.75 + R() * 0.4) * height / 6 * (kind === 'slab' ? 1.25 : 1);
      const a = R() * Math.PI * 2, rr = l === 0 ? s * 0.55 : s * 0.3;
      const px = cx + Math.cos(a) * rr, pz = cz + Math.sin(a) * rr;
      const variant = (R() * 1e6) | 0, kvs = lib.kinds[kind], d = kvs[variant % kvs.length];
      const ta = R() * Math.PI * 2, qq = qMul(qAxis(0, 1, 0, R() * Math.PI * 2), qAxis(Math.cos(ta), 0, Math.sin(ta), R() * 0.12));
      const gy = heightAt(px, pz);
      // a row as in rocks.js makeRow; fixed = true: stacked, so settleRows leaves its y alone
      const row = { kind, variant, x: px, z: pz, q: qq, scale: s, bury: l === 0 ? 0.3 : 0, wetness: 0.35, seed: R(), tint: R(), wear: 0.5,
        groundY: gy, sx: 0, sz: 0, fixed: l > 0 };
      if (l > 0) { row.y = y - d.minY * s - 0.06 * s; row.height = (d.maxY - d.minY) * s; row.foot = s * 0.4; row.groundY = -1e4; }
      rows.push(row);
      top = Math.max(top, (l > 0 ? row.y : gy + (d.maxY - d.minY) * s * 0.7) + d.maxY * s * (l > 0 ? 1 : 0));
    }
    y = top - 0.05; cx += (R() - 0.5) * 0.6; cz += (R() - 0.5) * 0.6;
  }
  return rows;
}
