// crown-shade.js: CROWN SHADING, one material layer any tree takes. The crown is shaded as ONE volume: where a fragment sits on the whole crown's hull, not on its own card or triangle, so it reads the same on lace cards, on a solid geometry crown, on every detail level and on far cards. createCrownShade(THREE, TSL) -> { U, set(knobs), setCrown(info), setRoles({ rim, inner }), apply(material, info?, knobs?), PRESETS, ROLES } uniforms shared by every material it is applied to applyCrownShade(THREE, TSL, material, crownInfo, knobs, shared?) -> the handle (pass `shared` to give several materials one set of uniforms) crownFromPositions(arrays, pad) -> { centre: [x,y,z], radii: [rx,ry,rz] } once, from the crown parts' vertex arrays (tree space), so every fragment's crown coordinate is r in 0..1 (hull) What it reads: positionGeometry (the vertex as built, tree space), so the crown coordinate does not depend on the instance's yaw or scale, on sway, or on which detail level draws it. The view term (rim brightest where the hull turns edge-on to the eye) needs the crown centre in the world: model matrix x instance matrix x centre, one varying; where the drawing path holds the instances in storage (the LOD service, the meshlet pipeline) the view term falls back to the radial one (the hull shell, no view factor), so nothing breaks and nothing is read per object. THE RIM FOLLOWS EACH BRANCH: the rim, its glow, the bright tips and the hue slide read a second baked float, 'cb' (branchCoord: the share of the way from the root to the farthest tip beyond, 1 at every tip), from the tip back `reach` of the way (knob csReach, 0.5: to the middle); the hull's outline is only the fallback for a geometry without it (an impostor, a mesh with no vd/uw) and stays the inner darkness. Bake: one pass, no sort comparator. Cost: about 48 ALU in the fragment (+8 for the branch term), two varyings, no pass, no triangles, no texture. Roles: rim (the glow colour), inner (the cooler dark inside).
export const CROWN_PRESETS = {
  off: { strength: 0, width: 0.3, reach: 0.5, glow: 0, depth: 0, tip: 0, irid: 0, split: 0 },
  subtle: { strength: 0.35, width: 0.3, reach: 0.4, glow: 0.25, depth: 0.3, tip: 0.35, irid: 0, split: 0.15 },
  rim: { strength: 1, width: 0.38, reach: 0.5, glow: 1, depth: 0.55, tip: 0.6, irid: 0.15, split: 0.25 },
  irid: { strength: 1, width: 0.42, reach: 0.5, glow: 0.9, depth: 0.5, tip: 0.55, irid: 1, split: 0.55 }
};
export const CROWN_ROLES = { rim: '#ffd6bf', inner: '#9fb0cf' };

/** the knobs the playground shows (same shape as play-bundle.js's schema entries), all live: uniforms, never a rebuild */
export const CROWN_SCHEMA = {
  crownShade: { plain: 'crown shading', words: 'one tint over the whole head of the tree: an edge glow toward the crown\'s outline, darker and cooler inside, brighter tips', type: 'choice', options: [['off', 'Off'], ['subtle', 'Subtle'], ['rim', 'Rim glow'], ['irid', 'Iridescent rim']], group: 'crown', live: true, named: { off: 'off', subtle: 'subtle', rim: 'rim glow', irid: 'iridescent rim' } },
  csWidth: { plain: 'edge width', words: 'how far in from the crown\'s outline the edge tint reaches', range: [0.1, 0.7], group: 'crown', live: true, up: 'wider edge', down: 'thin edge' },
  csReach: { plain: 'rim reach', words: 'how far back from every branch\'s tip the rim colour runs: a little way, or back to the middle of the branch and on', range: [0.1, 1], group: 'crown', live: true, up: 'further back', down: 'tips only' },
  csStrength: { plain: 'edge tint', words: 'how strongly the outline takes the rim colour', range: [0, 1], group: 'crown', live: true, up: 'stronger', down: 'fainter' },
  csGlow: { plain: 'rim glow', words: 'light given off along the crown\'s outline, most where it turns edge-on to the eye', range: [0, 1], group: 'crown', live: true, up: 'glowing', down: 'matte' },
  csDepth: { plain: 'depth', words: 'how much darker and cooler the inside of the crown is', range: [0, 1], group: 'crown', live: true, up: 'deeper', down: 'flat' },
  csTip: { plain: 'bright tips', words: 'how much brighter the outermost tips are than the inner ones', range: [0, 1], group: 'crown', live: true, up: 'brighter tips', down: 'even' },
  csIrid: { plain: 'iridescence', words: 'a thin-film hue shift along the rim: pink, gold, green and blue sliding as the view turns', range: [0, 1], group: 'crown', live: true, up: 'iridescent', down: 'one colour' },
  csSplit: { plain: 'colour split', words: 'a slight red and blue split at the very edge, like a lens\'s fringe', range: [0, 1], group: 'crown', live: true, up: 'more fringe', down: 'none' },
  csRim: { plain: 'rim colour', words: 'the colour the edge glows (the rim role of the palette)', type: 'colour', group: 'crown', live: true, noun: 'rim' }
};
export const CROWN_KEYS = Object.keys(CROWN_SCHEMA);
export const CROWN_DEFAULTS = { crownShade: 'off', csRim: CROWN_ROLES.rim };

/** the crown's centre and radii from vertex arrays (Float32Array xyz, tree space); radii grown so every vertex lies inside (r <= 1) */
export function crownFromPositions(arrays, pad = 1.02) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const a of arrays) for (let i = 0; i < a.length; i += 3) for (let j = 0; j < 3; j++) { const v = a[i + j]; if (v < lo[j]) lo[j] = v; if (v > hi[j]) hi[j] = v; }
  const centre = [0, 1, 2].map((j) => (lo[j] + hi[j]) / 2), radii = [0, 1, 2].map((j) => Math.max(1e-3, (hi[j] - lo[j]) / 2));
  let m = 0; for (const a of arrays) for (let i = 0; i < a.length; i += 3) { const x = (a[i] - centre[0]) / radii[0], y = (a[i + 1] - centre[1]) / radii[1], z = (a[i + 2] - centre[2]) / radii[2]; m = Math.max(m, x * x + y * y + z * z); }
  const s = Math.sqrt(m) * pad; return { centre, radii: radii.map((r) => r * s) };
}

/** the crown of a built bundle (field-ops' parts: cards, canopy, field, tubes with pos arrays): the cards or the canopy when there are any, else the body's vertices above half the tree's height (a geometry crown) */
export function crownOfBundle(M) {
  const crown = [M.cards, M.canopy].filter((p) => p?.pos?.length).map((p) => p.pos);
  if (crown.length) return crownFromPositions(crown);
  const f = [M.field, M.tubes].filter((p) => p?.pos?.length).map((p) => p.pos); let ym = 0; for (const a of f) for (let i = 1; i < a.length; i += 3) ym = Math.max(ym, a[i]);
  const o = []; for (const a of f) for (let i = 0; i < a.length; i += 3) if (a[i + 1] > ym * 0.5) o.push(a[i], a[i + 1], a[i + 2]);
  return o.length ? crownFromPositions([Float32Array.from(o)]) : { centre: [0, 1, 0], radii: [1, 1, 1] };
}

/** BAKE the crown coordinate into a geometry (once, at build): attribute 'cr' = 1.6 - r, r the radius in the crown ellipsoid (1 at the hull); the narrow column below the crown (the trunk's foot) is pushed outside, so it takes no effect.
 *  One float a vertex, read by every path (a plain mesh, instances, the LOD service, the meshlet pipeline); a geometry built at any detail level takes the same crown, so the look holds at range. */
export function bakeCrown(THREE, geometry, info) {
  const P = geometry.attributes.position, n = P.count, out = new Float32Array(n), [cx, cy, cz] = info.centre, [rx, ry, rz] = info.radii, ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < n; i++) {
    const x = (P.getX(i) - cx) / rx, y = (P.getY(i) - cy) / ry, z = (P.getZ(i) - cz) / rz, rho = Math.hypot(x, z), m = Math.max(ss(0.18, 0.5, rho), ss(-0.25, 0.25, y)), r = Math.hypot(x, y, z) + (1 - m) * 3;
    out[i] = Math.max(0, 1.6 - r);
  }
  geometry.setAttribute('cr', new THREE.BufferAttribute(out, 1));
  const B = branchCoord(geometry, info); if (B) { const cb = new Float32Array(n); for (let i = 0; i < n; i++) cb[i] = 0.5 + 0.5 * B.bt[i]; geometry.setAttribute('cb', new THREE.BufferAttribute(cb, 1)); geometry.userData.crownBranch = { ms: B.ms, tips: B.tips }; }
  return geometry;
}

/*
 * "the iridescence needs to start from the tips and work all the way back to the middle of the branch... it should start from the length of the tree branch
 * and work its way back"): bt per vertex, its share of the way along its branch, 1 at every tip, 0.5 halfway back, 0 at the root; read from the geometry alone, so every crown mode and detail
 * level takes it (cards, geometry crown, twigs, baked clusters). The shader's rim reach is a share of it (0.5: from each tip back to the middle).
 * key: the way out along the tree (vd, the share of the way from the root, + uw x 0.02, the warm share up a card or a twig's generation, + the hull radius x 0.004, so a flat run's outer end wins)
 * M: the farthest tip downstream: walked from the highest key down (a counting sort, no comparator), every vertex takes the highest M of the neighbours already walked (higher on the
 * same branch, so toward its tips); the separate tube runs of a fork are joined where they touch (each small cell is one hub), so a limb takes the tips beyond its forks
 * bt = key / M: the share of the way from the root to the farthest tip beyond (the same rule as field-ops' systemThickness s = d / (d + h)), so a short branch fades over its own length
 * -> { bt: Float32Array, tips (the vertices that are their own farthest tip), ms } or null (no 'vd' or 'uw': the hull term stays)
 */
export function branchCoord(geometry, info, o = {}) {
  const A = geometry.attributes, P = A.position, VD = A.vd, UW = A.uw; if (!P || (!VD && !UW)) return null;
  const t0 = performance.now(), n = P.count, p = P.array, ps = P.itemSize ?? 3, [cx, cy, cz] = info.centre, [rx, ry, rz] = info.radii, Rm = (rx + ry + rz) / 3;
  const idx = geometry.index ? geometry.index.array : Uint32Array.from({ length: n }, (_, i) => i), key = new Float32Array(n); let kmin = Infinity, kmax = -Infinity, vlo = Infinity, vhi = -Infinity;
  if (VD) for (let i = 0; i < n; i++) { const v = VD.getX(i); if (v < vlo) vlo = v; if (v > vhi) vhi = v; }
  const FLAT = !VD || vhi - vlo < 1e-3, wu = FLAT ? 1 : 0.02;   // a geometry with one vd throughout (the crown cards: vd 1, uw up each card) is read by uw alone, measured from its own lowest
  for (let i = 0; i < n; i++) { const x = (p[i * ps] - cx) / rx, y = (p[i * ps + 1] - cy) / ry, z = (p[i * ps + 2] - cz) / rz, k = (FLAT ? 0 : VD.getX(i)) + wu * (UW ? UW.getX(i) : 0) + 0.004 * Math.hypot(x, y, z) + 1e-3; key[i] = k; if (k < kmin) kmin = k; if (k > kmax) kmax = k; }
  const k0 = FLAT ? kmin : 0;
  // the joins: an exact hub per occupied small cell
  const cell = o.cell ?? Rm * 0.012, hubOf = new Int32Array(n), hubs = new Map();
  for (let i = 0; i < n; i++) { const kk = (Math.floor(p[i * ps] / cell) + 4096) + (Math.floor(p[i * ps + 1] / cell) + 4096) * 8192 + (Math.floor(p[i * ps + 2] / cell) + 4096) * 67108864; let hb = hubs.get(kk); if (hb === undefined) { hb = hubs.size; hubs.set(kk, hb); } hubOf[i] = hb; }
  // the edges (CSR, both ways)
  const deg = new Int32Array(n); for (let t = 0; t + 2 < idx.length; t += 3) { deg[idx[t]] += 2; deg[idx[t + 1]] += 2; deg[idx[t + 2]] += 2; }
  const off = new Int32Array(n + 1); for (let i = 0; i < n; i++) off[i + 1] = off[i] + deg[i]; const fill = off.slice(0, n), adj = new Int32Array(off[n]);
  for (let t = 0; t + 2 < idx.length; t += 3) { const a = idx[t], b = idx[t + 1], c = idx[t + 2]; adj[fill[a]++] = b; adj[fill[a]++] = c; adj[fill[b]++] = a; adj[fill[b]++] = c; adj[fill[c]++] = a; adj[fill[c]++] = b; }
  // highest key first (a counting sort over 65536 bins)
  const NB = 65536, cnt = new Int32Array(NB + 1), bin = new Int32Array(n), sc = (NB - 1) / Math.max(1e-9, kmax - kmin);
  for (let i = 0; i < n; i++) { const b = NB - 1 - Math.floor((key[i] - kmin) * sc); bin[i] = b; cnt[b + 1]++; } for (let b = 0; b < NB; b++) cnt[b + 1] += cnt[b];
  const ord = new Int32Array(n); for (let i = 0; i < n; i++) ord[cnt[bin[i]]++] = i;
  const M = new Float32Array(n).fill(-1), hubM = new Float32Array(hubs.size).fill(-1), bt = new Float32Array(n); let tips = 0;
  for (let k = 0; k < n; k++) {
    const i = ord[k]; let m = key[i];
    for (let e = off[i]; e < off[i + 1]; e++) { const j = adj[e]; if (M[j] > m) m = M[j]; }
    const hb = hubOf[i]; if (hubM[hb] > m) m = hubM[hb]; M[i] = m; if (m > hubM[hb]) hubM[hb] = m;
    if (m === key[i]) tips++; bt[i] = m - k0 > 1e-9 ? (key[i] - k0) / (m - k0) : 1;
  }
  return { bt, tips, ms: Math.round(performance.now() - t0) };
}

/*
 * the check: the rim weight replayed on the CPU for drawn geometries (no view term), the hull rule (before) and the branch rule (after):
 * corr: over 20 sampled tube runs in the crown (the longer half), the weight's correlation with the position back along the run (0 its outer end .. 1 its base, by vd); strongly negative
 * when the rim follows the branches; edgeStd: the spread of the hull radius r where the weight crosses 0.5 inside the hull (near 0: a slice through the crown, a straight line); lit: share over 0.5
 */
export function rimStats(geometries, handle, o = {}) {
  const U = handle?.U, width = U ? U.width.value : 0.42, reach = U?.reach ? U.reach.value : 0.5, ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const info = handle?.info ?? { centre: U.c.value.toArray(), radii: U.ri.value.toArray().map((x) => 1 / x) }, runs = [], edge = { hull: [], branch: [] }; let tipsN = 0, ms = 0, crownN = 0, litH = 0, litB = 0;
  for (const g of geometries) {
    const B = branchCoord(g, info); if (!B) continue; tipsN += B.tips; ms += B.ms; const cr = g.attributes.cr, vd = g.attributes.vd, n = g.attributes.position.count;
    const idx = g.index ? g.index.array : null, par = new Int32Array(n); for (let i = 0; i < n; i++) par[i] = i; const find = (i) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
    if (idx) for (let t = 0; t + 2 < idx.length; t += 3) { const a = find(idx[t]), b = find(idx[t + 1]); if (a !== b) par[a] = b; const c = find(idx[t + 2]), b2 = find(b); if (c !== b2) par[c] = b2; }
    const by = new Map();
    for (let i = 0; i < n; i++) {
      const r = 1.6 - (cr ? cr.getX(i) : 0); if (r > 1) continue; const wh = ss(1 - width, 1, r), wb = ss(1 - reach, 1, B.bt[i]); crownN++; if (wh > 0.5) litH++; if (wb > 0.5) litB++;
      if (wh > 0.4 && wh < 0.6) edge.hull.push(r); if (wb > 0.4 && wb < 0.6) edge.branch.push(r);
      if (vd) { const k = find(i); let s = by.get(k); if (!s) by.set(k, (s = [])); s.push([vd.getX(i), wh, wb]); }
    }
    for (const s of by.values()) { if (s.length < 12) continue; let lo = Infinity, hi = -Infinity; for (const v of s) { lo = Math.min(lo, v[0]); hi = Math.max(hi, v[0]); } if (hi - lo > 1e-3) runs.push({ span: hi - lo, s: s.map((v) => [(hi - v[0]) / (hi - lo), v[1], v[2]]) }); }
  }
  runs.sort((a, b) => b.span - a.span); const top = runs.slice(0, Math.max(20, runs.length >> 1)), N = o.runs ?? 20, pick = []; for (let k = 0; k < N && k < top.length; k++) pick.push(top[Math.floor((k * top.length) / N)].s);
  const corr = (j) => { const xs = [], ys = []; for (const s of pick) for (const v of s) { xs.push(v[0]); ys.push(v[j]); } if (!xs.length) return null; const m = (a) => a.reduce((x, y) => x + y, 0) / a.length, mx = m(xs), my = m(ys); let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < xs.length; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; } return syy > 1e-12 ? +(sxy / Math.sqrt(sxx * syy)).toFixed(3) : 0; };
  const sd = (a) => { if (a.length < 2) return 0; const m = a.reduce((x, y) => x + y, 0) / a.length; return +Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length).toFixed(4); };
  return { geometries: geometries.length, runs: runs.length, sampled: pick.length, samples: pick.reduce((a, s) => a + s.length, 0), tips: tipsN, bakeMs: ms, corrHull: corr(1), corrBranch: corr(2),
    edgeStdHull: sd(edge.hull), edgeStdBranch: sd(edge.branch), edgeN: [edge.hull.length, edge.branch.length], litHull: +(litH / Math.max(1, crownN)).toFixed(3), litBranch: +(litB / Math.max(1, crownN)).toFixed(3) };
}

export function createCrownShade(THREE, TSL, o = {}) {
  const VIEW = o.view !== false;   // the view term (rim brightest where the hull turns edge-on) costs two normalizes a vertex and the instance matrix read; o.view = false keeps the shell terms only
  const { float, vec3, mix, smoothstep, uniform, positionWorld, length, cos, abs, Fn, vec4, max, If, attribute } = TSL;
  const U = { c: uniform(new THREE.Vector3(0, 1, 0)), ri: uniform(new THREE.Vector3(1, 1, 1)), wc: uniform(new THREE.Vector3(0, 1, 0)), wri: uniform(new THREE.Vector3(1, 1, 1)), strength: uniform(0), width: uniform(0.3), reach: uniform(0.5), glow: uniform(0), depth: uniform(0), tip: uniform(0), irid: uniform(0), split: uniform(0),
    rim: uniform(new THREE.Color(CROWN_ROLES.rim)), inner: uniform(new THREE.Color(CROWN_ROLES.inner)) };
  const handle = { U, PRESETS: CROWN_PRESETS, ROLES: { rim: [U.rim], inner: [U.inner] }, applied: new Set() };
  handle.setCrown = (info) => { if (!info) return; handle.info = info; U.c.value.set(...info.centre); U.ri.value.set(1 / info.radii[0], 1 / info.radii[1], 1 / info.radii[2]); };
  /** the world form (one tree on a stage, or a material whose geometry is not the tree's own: the botany leaf cards): the crown's centre and radii in the world */
  handle.setCrownWorld = (info) => { if (!info) return; U.wc.value.set(...info.centre); U.wri.value.set(1 / info.radii[0], 1 / info.radii[1], 1 / info.radii[2]); };
  /** bake the current crown into a geometry (bakeCrown): call on every geometry a material with the layer draws, at build */
  handle.bake = (geometry, info = handle.info) => (info ? bakeCrown(THREE, geometry, info) : geometry);
  handle.setRoles = (by = {}) => { for (const [r, hex] of Object.entries(by)) for (const x of handle.ROLES[r] ?? []) x.value.set(hex); };
  /** knobs: { crownShade: 'off' | 'subtle' | 'rim' | 'irid', csWidth, csStrength, csGlow, csDepth, csTip, csIrid, csSplit, csRim } (the preset first, then any knob over it) */
  handle.set = (k = {}) => {
    const p = CROWN_PRESETS[k.crownShade ?? 'off'] ?? CROWN_PRESETS.off, on = (k.crownShade ?? 'off') !== 'off', n = (v, d) => (v === undefined || v === null || v === '' || !Number.isFinite(+v) ? d : +v);
    U.strength.value = on ? n(k.csStrength, p.strength) : 0; U.width.value = n(k.csWidth, p.width); U.reach.value = n(k.csReach, p.reach); U.glow.value = on ? n(k.csGlow, p.glow) : 0; U.depth.value = on ? n(k.csDepth, p.depth) : 0;
    U.tip.value = on ? n(k.csTip, p.tip) : 0; U.irid.value = on ? n(k.csIrid, p.irid) : 0; U.split.value = on ? n(k.csSplit, p.split) : 0;
    if (k.csRim) U.rim.value.set(k.csRim);
  };
  /** the shading of a colour: returns { col, emis } nodes. Tree form: the crown coordinate is a BAKED vertex attribute 'cr' (bakeCrown), so the shader only reads it; world form: computed from the world position */
  handle.shade = (col0, world = false) => {
    let r, mask = float(1), hb = null, bt = null;
    if (world) { const d = positionWorld.sub(U.wc).mul(U.wri); r = length(d); mask = float(1).sub(smoothstep(1.0, 1.4, r)).mul(max(smoothstep(0.18, 0.5, length(d.xz)), smoothstep(-0.25, 0.25, d.y))); }
    else {
      r = float(1.6).sub(attribute('cr', 'float'));   // 0 (also where a geometry carries no attribute) reads as outside the hull: no effect
      const cb = attribute('cb', 'float'); hb = TSL.step(0.25, cb); bt = TSL.clamp(cb.mul(2).sub(1), 0, 1);   // the branch coordinate (branchCoord): 0.5..1 where baked, 0 where not (the hull term stays)
    }
    const c0 = vec3(col0).toVar(), out = Fn(() => {
      const colO = vec3(c0).toVar(), glowS = float(0).toVar();
      If(U.strength.greaterThan(0.0001), () => {
        const fade = world ? mask : float(1).sub(smoothstep(1.0, 1.4, r)), hull = smoothstep(float(1).sub(U.width), 1.0, r), inner = float(1).sub(smoothstep(0.0, 0.85, r)).mul(fade);
        // the rim follows each branch: strongest at its tip, gone `reach` of its length back (0.5: its middle); a geometry without the branch coordinate keeps the hull's outline
        const outer = (hb ? mix(hull, smoothstep(float(1).sub(U.reach), 1.0, bt), hb) : hull).mul(fade).toVar(), along = hb ? mix(r, float(1.6).sub(bt), hb) : r;
        const edge = VIEW ? float(1).sub(abs(TSL.normalView.z)) : float(0.5), rim = outer.mul(edge.mul(0.5).add(0.5)), rimC = vec3(U.rim).toVar();
        If(U.irid.greaterThan(0.001), () => {
          const wsum = positionWorld.x.add(positionWorld.y).add(positionWorld.z), phase = along.mul(2.2).add(edge.mul(1.1)).add(wsum.mul(0.11));
          rimC.assign(mix(U.rim, mix(vec3(1), cos(phase.add(vec3(0, 0.33, 0.67)).mul(6.2832)).mul(0.5).add(0.5), 0.78), U.irid));
        });
        let col = mix(c0, c0.mul(U.inner).mul(1.5), inner.mul(U.depth).mul(0.7));
        col = col.mul(float(1).add(U.tip.mul(outer).mul(0.55)));
        col = col.mul(vec3(float(1).add(U.split.mul(rim).mul(0.4)), 1, float(1).sub(U.split.mul(rim).mul(0.4))));
        colO.assign(mix(col, mix(col, rimC, 0.85), rim.mul(U.strength)));
        glowS.assign(rim.mul(U.glow).mul(0.8));
      });
      return vec4(colO, glowS);
    })();
    return { col: out.xyz, emis: out.xyz.mul(out.w) };
  };
  /** put the layer on a node material: its colour and emissive nodes are wrapped once; the handle's uniforms drive every material it was applied to */
  handle.apply = (material, info, knobs, world = false) => {
    if (info) (world ? handle.setCrownWorld : handle.setCrown)(info); if (knobs) handle.set(knobs);
    if (material.userData.crownShade) return handle;
    const base = material.colorNode ?? TSL.materialColor, s = handle.shade(base, world);
    material.colorNode = s.col; material.emissiveNode = material.emissiveNode ? material.emissiveNode.add(s.emis) : s.emis; material.userData.crownShade = true; material.needsUpdate = true; handle.applied.add(material);
    return handle;
  };
  return handle;
}

/** one call a recipe makes: crown shading on a material (a new handle, or the shared one) */
export function applyCrownShade(THREE, TSL, material, crownInfo, knobs, shared = null) { return (shared ?? createCrownShade(THREE, TSL)).apply(material, crownInfo, knobs); }
