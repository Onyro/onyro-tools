// classic-tendril.js: THE CLASSIC ONYRO TENDRIL. Roots splay out at the base into a few long branching roots on the ground; a tall stem with a gentle S-curve, thin low and thickening upward; the stem flares into an open trumpet, a hollow tube with a lipped rim (a visible inner wall); a burst of fine, slightly wavy filaments (8 to 15, splaying) rises out of the inside of the trumpet: each is rooted on the inner wall or the floor, climbs the cup's axis and splays out past the lip. One pure-JS builder (no three.js: Node checks, workers, the carpet member and the gap recipe all call it), three detail levels, seeded instances that differ but never turn to chaos. TENDRIL_SCHEMA the knobs: shape, filaments, roots, colours, motion; every one moves the mesh TENDRIL_PRESETS tall slender, short squat, wild filaments (Onyro coral palette: palette.js / library palette-onyro-coral) tendrilMesh(P, seed, level, o) -> { pos, nrm, col, flex, idx, tris, width, height, info } level 'hero' | 'near' | 'far'; the foot at the origin, y up, metres tendrilParams(preset, over) the validated knobs tendrilCarpetSet() the carpet members (3 presets x 3 seeds) Reuse: the sweep is the same tube sweep as onyro-carpets.js (vertex colour, aFlex = sway weight and phase, double-sided), the stalk/fronds ops of components/organic.js are the Add-side cousins; this file is the cheap pure arrays the carpet engine needs (a component's tree is far over the 500 triangle near budget).

export const FORMAT = 'classic-tendril/1';
const D = (def, min, max, desc, group = 'shape', o = {}) => ({ type: 'number', default: def, min, max, desc, group, ...o });
const I = (def, min, max, desc, group = 'shape', o = {}) => ({ type: 'integer', default: def, min, max, desc, group, ...o });
const C = (def, desc, group = 'colour') => ({ type: 'color', default: def, desc, group });

export const TENDRIL_SCHEMA = {
  height:        D(1.2, 0.3, 4, 'height of the stem up to the rim of the trumpet', 'stem', { unit: 'm', vary: 0.25 }),
  sCurve:        D(0.4, 0, 1, 'how far the stem winds in its gentle S', 'stem', { vary: 0.3 }),
  stemRadius:    D(0.03, 0.008, 0.12, 'radius of the stem at the foot', 'stem', { unit: 'm', vary: 0.2 }),
  thicken:       D(1.9, 1, 3.5, 'how much thicker the stem is under the trumpet than at the foot', 'stem', { vary: 0.15 }),
  trumpetSize:   D(2.6, 1.2, 6, 'radius of the rim as a multiple of the stem under it', 'trumpet', { vary: 0.2 }),
  trumpetDepth:  D(0.2, 0.06, 0.45, 'the share of the height that is the flare and the hollow', 'trumpet', { vary: 0.2 }),
  rimLip:        D(0.45, 0, 1, 'how thick and rolled the lip of the rim is', 'trumpet', { vary: 0.2 }),
  tilt:          D(0.15, 0, 0.8, 'how far the mouth leans to one side', 'trumpet', { vary: 0.5 }),
  filamentDepth: D(1, 0, 1, 'how deep inside the trumpet the filaments are rooted (0 on the lip, 1 from the floor)', 'filaments', { vary: 0.1 }),
  filaments:     I(11, 0, 24, 'filaments bursting from the rim (8 to 15 reads as the classic)', 'filaments', { vary: 0.2 }),
  filLength:     D(0.55, 0.1, 1.6, 'length of a filament as a share of the stem height', 'filaments', { vary: 0.25 }),
  filWave:       D(0.5, 0, 1.5, 'how wavy a filament is', 'filaments', { vary: 0.3 }),
  filSplay:      D(0.7, 0, 1.5, 'how far the filaments splay outward (0 straight up)', 'filaments', { vary: 0.2 }),
  filThick:      D(0.3, 0.1, 0.8, 'filament radius as a share of the stem radius under the trumpet', 'filaments', { vary: 0.2 }),
  roots:         I(5, 0, 10, 'long roots splaying along the ground', 'roots', { vary: 0.2 }),
  rootSpread:    D(0.4, 0.1, 1.2, 'how far the roots reach, as a share of the height', 'roots', { vary: 0.25 }),
  rootBranch:    D(0.5, 0, 1, 'how many of the roots fork (hero and mid detail)', 'roots', { vary: 0.3 }),
  colourFoot:    C('#8aa0a0', 'roots and foot of the stem'),
  colourStem:    C('#9dc4cb', 'the stem'),
  colourRim:     C('#f1ebdc', 'the trumpet and its lip'),
  colourThroat:  C('#cf776e', 'the deep inside of the trumpet'),
  colourTip:     C('#f5ae98', 'the tips of the filaments'),
  sway:          D(0.5, 0, 2, 'how much of the wind the stem and filaments take (heavily damped)', 'motion'),
  variety:       D(0.18, 0, 0.5, 'how much instances of the same recipe differ (the seed)', 'motion'),
};
export const tendrilDefaults = () => Object.fromEntries(Object.entries(TENDRIL_SCHEMA).map(([k, v]) => [k, v.default]));
/** fill defaults, clamp numbers to their range */
export function tendrilParams(preset, over = {}) {
  const base = { ...tendrilDefaults(), ...(typeof preset === 'string' ? TENDRIL_PRESETS[preset]?.params : preset) ?? {}, ...over }, out = {};
  for (const [k, d] of Object.entries(TENDRIL_SCHEMA)) { let v = base[k] ?? d.default; if (d.type !== 'color') { v = +v; if (!Number.isFinite(v)) v = d.default; v = Math.min(d.max, Math.max(d.min, v)); if (d.type === 'integer') v = Math.round(v); } out[k] = v; }
  return out;
}

const WARM = ['#cf776e', '#ea8b7a', '#f5ae98'], COOL = ['#6f98a6', '#9dc4cb', '#d5ebe9'], IVORY = '#f1ebdc';   /* palette-onyro-coral (components/coral-members.js CORAL_PALETTE) */
export const TENDRIL_PRESETS = {
  'tall-slender': { label: 'Tall slender tendril', description: 'A tall thin stem with a slow S, a small neat trumpet and a loose burst of fine filaments; a few long roots.', tags: ['tendril', 'tall', 'slender', 'trumpet', 'filaments', 'onyro', 'stem'],
    params: { height: 1.7, sCurve: 0.5, stemRadius: 0.022, thicken: 2.2, trumpetSize: 2.3, trumpetDepth: 0.16, rimLip: 0.4, tilt: 0.12, filaments: 10, filLength: 0.4, filWave: 0.5, filSplay: 0.6, filThick: 0.3, roots: 4, rootSpread: 0.3, rootBranch: 0.5,
      colourFoot: COOL[0], colourStem: COOL[1], colourRim: IVORY, colourThroat: WARM[0], colourTip: WARM[2] } },
  'short-squat': { label: 'Short squat tendril', description: 'A low fat tendril: a thick short stem, a wide deep trumpet with a rolled lip, a crown of fewer, stouter filaments and a spread of roots.', tags: ['tendril', 'short', 'squat', 'wide', 'trumpet', 'onyro', 'stout'],
    params: { height: 0.6, sCurve: 0.22, stemRadius: 0.05, thicken: 1.6, trumpetSize: 3.1, trumpetDepth: 0.34, rimLip: 0.75, tilt: 0.1, filaments: 8, filLength: 0.75, filWave: 0.4, filSplay: 0.9, filThick: 0.4, roots: 6, rootSpread: 0.75, rootBranch: 0.6,
      colourFoot: WARM[0], colourStem: WARM[1], colourRim: WARM[2], colourThroat: '#7a3f46', colourTip: IVORY } },
  'wild-filaments': { label: 'Wild filaments tendril', description: 'A winding stem with a leaning mouth and a wild burst of fifteen long, wavy filaments splaying every way.', tags: ['tendril', 'wild', 'filaments', 'wavy', 'splay', 'onyro', 'burst'],
    params: { height: 1.15, sCurve: 0.62, stemRadius: 0.03, thicken: 2, trumpetSize: 2.8, trumpetDepth: 0.22, rimLip: 0.5, tilt: 0.38, filaments: 15, filLength: 1.05, filWave: 1.1, filSplay: 1.1, filThick: 0.22, roots: 7, rootSpread: 0.5, rootBranch: 0.7,
      colourFoot: COOL[0], colourStem: COOL[1], colourRim: COOL[2], colourThroat: WARM[0], colourTip: WARM[1] } },
};
export const TENDRIL_PRESET_KEYS = Object.keys(TENDRIL_PRESETS);

/* the detail levels: hero (a single placement: richer), near (a carpet member, under 500 triangles: the budget gate), far (a distant instance) */
export const LEVELS = {
  hero: { sides: 14, stem: 12, flare: 6, inner: 5, filCup: 3, filSegs: 8, filSides: 5, rootSegs: 8, rootSides: 6, branch: true, maxTris: 8000 },
  near: { sides: 5, stem: 4, flare: 2, inner: 2, filCup: 1, filSegs: 3, filSides: 3, rootSegs: 3, rootSides: 3, branch: false, maxTris: 480, rootMax: 4 },
  far: { sides: 4, stem: 2, flare: 1, inner: 1, filCup: 1, filSegs: 2, filSides: 3, rootSegs: 2, rootSides: 3, branch: false, maxTris: 160, rootMax: 3, filMax: 8 },
};

const hexL = (h) => { const n = parseInt(h.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255].map((c) => c ** 2.2); };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const sm = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const rngOf = (seed) => { let s = (Math.imul(seed | 0, 2654435761) ^ 0x9e3779b9) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const frameOf2 = (T) => { const ref = Math.abs(T[2]) > 0.85 ? [1, 0, 0] : [0, 0, 1], N = norm(cross(ref, T)); return [N, cross(N, T)]; };   /* the same ring frame the sweep uses */

function builder() {
  const pos = [], col = [], flex = [], idx = [];
  const frameOf = (T) => { const ref = Math.abs(T[2]) > 0.85 ? [1, 0, 0] : [0, 0, 1], N = norm(cross(ref, T)); return [N, cross(N, T)]; };
  /* a ring-by-ring sweep: centres[], radii[], tangents[] (optional: the axis tangent, needed where the path turns back on itself), colour(k, theta), flexOf(k), cap: 'point' closes the last ring */
  function sweep(centres, radii, sides, colour, flexOf, o = {}) {
    const b = pos.length / 3, n = centres.length, tri0 = idx.length / 3, wob = o.wobble ?? 0;
    for (let k = 0; k < n; k++) {
      const T = o.tans ? o.tans[k] : norm(sub(centres[Math.min(n - 1, k + 1)], centres[Math.max(0, k - 1)])), [N, B] = frameOf(T), fl = flexOf(k);
      for (let j = 0; j < sides; j++) { const th = (j / sides) * Math.PI * 2, r = radii[k] * (1 + wob * Math.sin(3 * th + (o.ph ?? 0) + k * 0.9));
        const c = colour(k, th); pos.push(centres[k][0] + (N[0] * Math.cos(th) + B[0] * Math.sin(th)) * r, centres[k][1] + (N[1] * Math.cos(th) + B[1] * Math.sin(th)) * r, centres[k][2] + (N[2] * Math.cos(th) + B[2] * Math.sin(th)) * r); col.push(c[0], c[1], c[2]); flex.push(fl[0], fl[1]); }
    }
    for (let k = 0; k < n - 1; k++) for (let j = 0; j < sides; j++) { const a0 = b + k * sides + j, a1 = b + k * sides + ((j + 1) % sides); idx.push(a0, a0 + sides, a1, a1, a0 + sides, a1 + sides); }
    if (o.cap) { const c = o.capAt ?? centres[n - 1], k = n - 1, cc = colour(k, 0), fl = flexOf(k), ci = pos.length / 3; pos.push(c[0], c[1], c[2]); col.push(cc[0], cc[1], cc[2]); flex.push(fl[0], fl[1]); for (let j = 0; j < sides; j++) idx.push(ci, b + k * sides + ((j + 1) % sides), b + k * sides + j); }
    return { first: b, tri0, tri1: idx.length / 3, gaps: n - 1, sides };
  }
  return { pos, col, flex, idx, sweep };
}

/** the mesh of one tendril; P the validated knobs, seed the instance, level 'hero' | 'near' | 'far'; o.maxTris overrides the level's cap */
export function tendrilMesh(P, seed = 1, level = 'near', o = {}) {
  const L = LEVELS[level] ?? LEVELS.near, cap = o.maxTris ?? L.maxTris, V = P.variety;
  const rs = rngOf(seed * 7 + 1), rf = rngOf(seed * 7 + 2), rr = rngOf(seed * 7 + 3), jit = (r, a) => 1 + V * a * (r() * 2 - 1);
  /* the stem: a centreline with a gentle S, thin low and thickening upward, flaring into a trumpet */
  const H = P.height * jit(rs, 1), r0 = P.stemRadius * jit(rs, 0.6), rT = r0 * P.thicken * jit(rs, 0.5), rRim = rT * P.trumpetSize * jit(rs, 0.8), dep = Math.min(0.45, P.trumpetDepth * jit(rs, 0.6));
  const az = rs() * Math.PI * 2, ph = rs() * Math.PI * 2, az2 = rs() * Math.PI * 2, sAmp = P.sCurve * 0.16 * H, tiltAmp = P.tilt * 0.5 * H * (0.5 + rs());
  const a1 = [Math.cos(az), 0, Math.sin(az)], a2 = [-Math.sin(az), 0, Math.cos(az)], a3 = [Math.cos(az2), 0, Math.sin(az2)], p0 = Math.sin(ph), p1 = Math.sin(ph * 1.7 + 1);
  const axis = (s) => { const u = s / H, w = sAmp * (Math.sin(Math.PI * 2 * u * 0.85 + ph) - p0), v = sAmp * 0.35 * (Math.sin(Math.PI * 2 * u * 1.1 + ph * 1.7 + 1) - p1), t = tiltAmp * u * u;
    return [a1[0] * w + a2[0] * v + a3[0] * t, s, a1[2] * w + a2[2] * v + a3[2] * t]; };
  const axisT = (s) => norm(sub(axis(s + H * 0.004), axis(Math.max(0, s - H * 0.004))));
  const depIn0 = Math.max(dep * H * 0.92, rRim * 0.5), depF = Math.min(0.6, Math.max(dep, depIn0 / (0.92 * H))), sS = H * (1 - depF), lipRise = Math.max(0.004, 0.012 * H * (0.4 + P.rimLip)), lipT = rRim * (0.04 + 0.12 * P.rimLip), crestR = rRim * (1 + 0.05 * P.rimLip), depIn = Math.min(depIn0, 0.92 * depF * H);
  const prof = [];   /* [s, r, kind, t]: kind 0 stem 1 flare 2 lip 3 inner; t the colour coordinate */
  for (let i = 0; i <= L.stem; i++) { const f = i / L.stem, s = sS * f; prof.push([s, r0 + (rT - r0) * Math.pow(f, 1.35), 0, f * 0.6]); }
  for (let i = 1; i <= L.flare; i++) { const f = i / L.flare, s = sS + (H - sS) * f; prof.push([s, rT + (rRim - rT) * Math.pow(f, 2.1), 1, 0.6 + 0.3 * f]); }
  prof.push([H + lipRise, crestR, 2, 0.95]);
  const rIn0 = Math.max(rRim - lipT, rT * 0.9); prof.push([H - lipRise * 0.3, rIn0, 2, 0.9]);
  const nIn = L.inner; for (let i = 1; i <= nIn; i++) { const f = i / nIn; prof.push([H - depIn * f, rIn0 * (1 - 0.82 * Math.pow(f, 1.4)) + rT * 0.12 * f, 3, 0.85 - 0.3 * f]); }
  const cF = hexL(P.colourFoot), cS = hexL(P.colourStem), cR = hexL(P.colourRim), cH = hexL(P.colourThroat), cT = hexL(P.colourTip), sw = P.sway;
  const shadeAz = rs() * Math.PI * 2;
  const stemCol = (k, th) => { const [, , kind, t] = prof[k]; let c = t < 0.6 ? mix(cF, cS, sm(t / 0.6)) : mix(cS, cR, sm((t - 0.6) / 0.35)); if (kind === 3) c = mix(cR, cH, sm((0.95 - t) / 0.55)); if (kind >= 1) c = c.map((v) => v * (0.8 + 0.2 * Math.cos(th - shadeAz))); return c; };
  const stemFlex = (k) => { const [s, , kind] = prof[k]; return [sw * 0.12 * sm(s / H) * (kind === 3 ? 0.8 : 1), 0.2 + 0.1 * sm(s / H)]; };
  /* the inner wall as a function of height (the lip's inner edge down to the floor ring), and the safe share of it: the polygon's apothem, the wobble and a margin */
  const innerAt = prof.findIndex((p) => p[2] === 3), wallPts = prof.slice(Math.max(0, innerAt - 1)).map((p) => [p[0], p[1]]), wallTop = wallPts[0][0], wallSpan = Math.max(1e-4, wallTop - wallPts[wallPts.length - 1][0]), safe = Math.cos(Math.PI / L.sides) * (1 - V * 0.18) * 0.94;
  const wallG = (s) => { if (s >= wallTop) return wallPts[0][1]; for (let k = 1; k < wallPts.length; k++) if (s >= wallPts[k][0]) { const a = wallPts[k - 1], b = wallPts[k], u = (a[0] - s) / (a[0] - b[0] || 1); return a[1] + (b[1] - a[1]) * u; } return wallPts[wallPts.length - 1][1]; };
  /* the outer shell hugs the cup: the flare rings are never narrower than the inner funnel above them (with the ring wobble), so the cup is a real hollow and the filaments need cross nothing but the lip */
  const wallBottom = wallPts[wallPts.length - 1][0], hug = (s) => (s < wallBottom - 1e-9 ? 0 : wallG(s)), KW = (1 + V * 0.18) / (1 - V * 0.18);
  for (let k = 0; k < prof.length - 1; k++) if (prof[k][2] === 1) prof[k][1] = Math.min(crestR * 0.995, Math.max(prof[k][1], KW * hug(prof[k + 1][0]) + 0.012 * rRim));
  const fil = Math.min(P.filaments, L.filMax ?? 99), rootN = Math.min(P.roots, L.rootMax ?? 99);
  function build(nFil, nRoot) {
    const g = builder(), info = { rim: null, filRoots: [], rootPts: [], innerTris: [0, 0], counts: {} };
    const centres = prof.map(([s]) => axis(s)), tans = prof.map(([s, , kind]) => axisT(Math.min(s, H))), radii = prof.map((p) => p[1]);
    const st = g.sweep(centres, radii, L.sides, stemCol, stemFlex, { tans, cap: true, capAt: add(axis(prof[prof.length - 1][0]), mul(axisT(H), -rT * 0.06)), wobble: V * 0.18, ph: seed });
    const innerFrom = prof.findIndex((p) => p[2] === 3); info.innerTris = [st.tri0 + Math.max(0, innerFrom - 1) * L.sides * 2, st.tri1]; info.stemTris = [st.tri0, st.tri1];
    const rimC = axis(H), rimN = axisT(H); info.rim = { c: rimC, n: rimN, r: rRim, crestR, lipRise, lipT, rIn: rIn0, H, depIn };
    /*
 * filaments: rooted INSIDE the trumpet, on the inner wall and the floor, rising up the cup's axis (each on its own radial plane, so none crosses another or the wall) and splaying out past the lip.
 * The cup part is a polyline whose vertices stay under the wall's radius minus a clearance; the wall is concave in height, so the straight pieces between them stay inside too (checked against the mesh).
 */
    const frame = (() => { const [N, B] = (() => { const ref = Math.abs(rimN[2]) > 0.85 ? [1, 0, 0] : [0, 0, 1], N = norm(cross(ref, rimN)); return [N, cross(N, rimN)]; })(); return { N, B }; })();
    const fr = rngOf(seed * 7 + 2), rd = rngOf(seed * 7 + 4), fRoots = [], fPaths = [], deep = P.filamentDepth >= 0.04, dF = P.filamentDepth;
    /* a point inside the cup at height s, angle th, a share u of the wall radius: interpolated between the real rings of the mesh (centre and frame of each), so it lies exactly where the mesh's own ruled wall is */
    const rings = prof.map((p, k) => ({ s: p[0], r: p[1], k })).slice(Math.max(0, innerAt - 1)).map((q) => ({ ...q, c: centres[q.k], fr: frameOf2(tans[q.k]) }));
    const ringPt = (q, th, rr) => add(q.c, add(mul(q.fr[0], Math.cos(th) * rr), mul(q.fr[1], Math.sin(th) * rr)));
    const cupPoint = (s, th, u) => { if (s >= rings[0].s) return ringPt(rings[0], th, u * rings[0].r); for (let j = 0; j + 1 < rings.length; j++) if (s >= rings[j + 1].s) { const a = rings[j], b = rings[j + 1], w = (a.s - s) / (a.s - b.s || 1), pa = ringPt(a, th, u * a.r), pb = ringPt(b, th, u * b.r); return add(mul(pa, 1 - w), mul(pb, w)); } const q = rings[rings.length - 1]; return ringPt(q, th, u * q.r); };
    for (let i = 0; i < nFil; i++) {
      const th = ((i + 0.5 + (fr() - 0.5) * 0.7) / Math.max(1, nFil)) * Math.PI * 2, rad = add(mul(frame.N, Math.cos(th)), mul(frame.B, Math.sin(th))), len = P.filLength * H * (0.7 + 0.45 * fr()) * jit(fr, 0.4), lean = P.filSplay * (0.65 + 0.5 * fr()), wph = fr() * 6.28, wf = 1.4 + 1.4 * fr();
      const segs = L.filSegs, side = norm(cross(rad, rimN)), pts = [];
      let radF0 = P.filThick * rT, root;
      if (deep) {
        const floorRoot = dF >= 0.9 && rd() < 0.2, f = floorRoot ? dF : dF * (0.3 + 0.6 * Math.sqrt(rd())), s0 = wallTop - wallSpan * f, rhoR = rd(), rhoX = rd(), amt = Math.min(1, P.filWave / 1.5) * 0.5 * (0.5 + 0.5 * Math.sin(wph));
        radF0 = Math.min(radF0, 0.45 * wallG(s0) * safe);
        const allow = (s) => Math.max(0, wallG(s) * safe - 0.6 * radF0), rho0 = allow(s0) * (floorRoot ? 0.1 + 0.8 * rhoR : 0.8 + 0.2 * rhoR), rhoE = Math.min(allow(H), rIn0 * (0.12 + 0.43 * Math.pow(rhoX, 0.8)));
        const nc = L.filCup + Math.min(3, Math.floor(depIn / (4 * rIn0)));
        for (let j = 0; j <= nc; j++) { const t = j / nc, s = s0 + (H - s0) * t, base = rho0 + (rhoE - rho0) * sm(t), a = allow(s), rho = Math.max(0, Math.min(a, base + Math.max(0, a - base) * amt * Math.sin(Math.PI * t)));
          pts.push(cupPoint(s, th, rho / Math.max(1e-9, wallG(s)))); }
        pts[nc] = add(axis(H), mul(rad, rhoE)); root = pts[0];
      } else root = add(add(rimC, mul(rad, rRim * 0.97)), mul(rimN, lipRise * 0.6));
      const nCup = pts.length ? pts.length - 1 : 0;
      let p = pts.length ? pts[nCup] : root, d = norm(add(mul(rimN, 1), mul(rad, lean * 1.1)));
      if (!pts.length) pts.push(p);
      for (let k = 0; k <= segs; k++) { const t = k / segs;
        if (k > 0) pts.push(p);
        const bend = mul(rad, lean * (0.9 * t - 0.5 * t * t) * 1.6), droop = [0, -0.35 * t * t * (0.5 + P.filSplay * 0.3), 0], wob = mul(side, Math.sin(wph + t * Math.PI * wf) * P.filWave * 0.55 * (0.25 + t));
        d = norm(add(add(mul(rimN, 1 - 0.55 * t), bend), add(droop, wob))); p = add(p, mul(d, len / segs)); }
      const cum = [0]; for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + Math.hypot(...sub(pts[k], pts[k - 1]))); const tot = cum[cum.length - 1] || 1, cl = cum[nCup] / tot, mid = mix(cR, cS, 0.25);
      const aOf = (k) => cum[k] / tot, rads = pts.map((_, k) => Math.max(0.0006, radF0 * (1 - 0.82 * aOf(k))));
      fRoots.push(root); fPaths.push(pts);
      g.sweep(pts, rads, L.filSides, (k) => { const a = aOf(k); return a < cl ? mix(cH, mid, sm(a / cl)) : mix(mid, cT, sm(((a - cl) / Math.max(1e-6, 1 - cl)) * 1.2)); }, (k) => [sw * (0.12 + 0.88 * Math.max(0, (aOf(k) - cl) / Math.max(1e-6, 1 - cl))), 0.5 + (i % 5) * 0.1], { cap: true });
    }
    info.filRoots = fRoots; info.filPaths = fPaths;
    /* roots: out along the ground from the foot, a few long, some forking (hero and mid) */
    const rr2 = rngOf(seed * 7 + 3), rootR = r0 * 1.1, roots = [];
    for (let i = 0; i < nRoot; i++) {
      const ang = ((i + 0.5 + (rr2() - 0.5) * 0.8) / Math.max(1, nRoot)) * Math.PI * 2, len = P.rootSpread * H * (0.55 + 0.7 * rr2()) * jit(rr2, 0.5), segs = L.rootSegs, w = 0.3 + 0.5 * rr2(), wph = rr2() * 6.28;
      const path = (a0, from, l, n, thick, depth) => {
        const pts = [], rds = []; let x = from[0], z = from[2], a = a0;
        for (let k = 0; k <= n; k++) { const t = k / n; pts.push([x, rootR * thick * (1 - 0.5 * t) * 0.9 + 0.35 * rootR * thick * (1 - t) * (1 - t) + 0.0002, z]); rds.push(Math.max(0.0007, rootR * thick * (1 - 0.82 * t))); a += Math.sin(wph + t * 5) * w * 0.28 / n * 3;
          x += Math.cos(a) * l / n; z += Math.sin(a) * l / n; }
        g.sweep(pts, rds, L.rootSides, (k) => mix(mix(cF, cS, 0.2), mix(cF, [0, 0, 0], 0.4), k / n), () => [0, 0.1], { cap: true });
        roots.push(...pts); return { pts, a };
      };
      const r1 = path(ang, [centres[0][0], 0, centres[0][2]], len, segs, 1, 0);
      if (L.branch && rr2() < P.rootBranch) { const at = Math.floor(segs * (0.4 + 0.2 * rr2())), from = r1.pts[at]; path(ang + (rr2() < 0.5 ? 1 : -1) * (0.5 + 0.4 * rr2()), from, len * 0.5, Math.max(3, segs - at), 0.55, 1); }
    }
    info.rootPts = roots; info.counts = { fil: nFil, roots: nRoot };
    return { g, info, st };
  }
  let nF = fil, nR = rootN, out = build(nF, nR);
  while (out.g.idx.length / 3 > cap && (nF > 4 || nR > 1)) { if (nF > 4 && (nF >= nR * 2 || nR <= 1)) nF--; else if (nR > 1) nR--; out = build(nF, nR); }
  const { g, info } = out, pos = g.pos;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < pos.length; i += 3) { x0 = Math.min(x0, pos[i]); x1 = Math.max(x1, pos[i]); y0 = Math.min(y0, pos[i + 1]); y1 = Math.max(y1, pos[i + 1]); z0 = Math.min(z0, pos[i + 2]); z1 = Math.max(z1, pos[i + 2]); }
  const N = new Float32Array(pos.length), idx = g.idx;
  for (let f = 0; f < idx.length; f += 3) { const a = 3 * idx[f], b = 3 * idx[f + 1], d = 3 * idx[f + 2], u = [pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]], w = [pos[d] - pos[a], pos[d + 1] - pos[a + 1], pos[d + 2] - pos[a + 2]], n = cross(u, w); for (const q of [a, b, d]) { N[q] += n[0]; N[q + 1] += n[1]; N[q + 2] += n[2]; } }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  return { pos: new Float32Array(pos), nrm: N, col: new Float32Array(g.col), flex: new Float32Array(g.flex), idx: new Uint32Array(idx), tris: idx.length / 3, width: Math.max(x1 - x0, z1 - z0), height: y1, extent: { x0, x1, y0, y1, z0, z1 }, info };
}

/* ------------------------------------------------------------------------------------------------ the carpet members: 3 presets x 3 seeds (varied, never chaos), at the preset's own size */
export const TENDRIL_SEEDS = [11, 23, 37];
export const tendrilMemberId = (key, i) => `classic-tendril-${key}-${i + 1}`;
export const TENDRIL_ELEMENTS = Object.fromEntries(TENDRIL_PRESET_KEYS.flatMap((key) => TENDRIL_SEEDS.map((seed, i) => [tendrilMemberId(key, i), { id: tendrilMemberId(key, i), preset: key, seed, name: TENDRIL_PRESETS[key].label + ' ' + (i + 1) }])));
const DATA = {};
export const tendrilData = (id) => (DATA[id] ??= (() => { const el = TENDRIL_ELEMENTS[id]; return tendrilMesh(tendrilParams(el.preset), el.seed, 'near'); })());
export const tendrilFootprint = (id) => 0.5 * tendrilData(id).width;
export function tendrilMember(CM, el) {
  const g = tendrilData(el.id), P = tendrilParams(el.preset), lum = (() => { let s = 0; for (let i = 0; i < g.col.length; i += 3) s += 0.2126 * g.col[i] + 0.7152 * g.col[i + 1] + 0.0722 * g.col[i + 2]; return s / (g.col.length / 3); })();
  const m = CM.meshMember((THREE) => { const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(g.pos, 3)); G.setAttribute('normal', new THREE.BufferAttribute(g.nrm, 3)); G.setAttribute('color', new THREE.BufferAttribute(g.col, 3));
    G.setAttribute('aFlex', new THREE.BufferAttribute(g.flex, 2)); G.setIndex(new THREE.BufferAttribute(g.idx, 1)); G.userData.avgLum = lum; return G; },
  { id: el.id, role: 'grass', size: g.height, fit: g.height, spread: 0.5 * g.width, height: g.height, sway: 0.2 * P.sway, flutter: 0.08 * P.sway, breathe: 0.15, glow: 0.1, roughness: 0.55, contrast: 0.4, translucent: 0.35, avgLum: lum });
  m.tris = g.tris; return m;
}
export const TENDRIL_MEMBERS = Object.fromEntries(Object.values(TENDRIL_ELEMENTS).map((el) => [el.id, (CM) => tendrilMember(CM, el)]));

/* ------------------------------------------------------------------------------------------------ the carpet: the classic tendrils as a ground layer, a low understorey of the tendril members already in the Library */
export const TENDRIL_CARPET_KNOBS = {
  density: { def: 1, min: 0.2, max: 2.5, step: 0.05, label: 'Density', plain: 'How many tendrils stand in the carpet', words: ['dense tendrils', 'sparse tendrils', 'thicket of tendrils'] },
  size: { def: 1, min: 0.5, max: 2, step: 0.05, label: 'Size', plain: 'How tall they grow: 1 is the size each recipe is drawn at', words: ['tall tendrils', 'small tendrils', 'giant tendrils'] },
  slender: { def: 1, min: 0, max: 2, step: 0.05, label: 'Tall and slender', plain: 'The share of tall slender tendrils against the short squat ones', words: ['more slender tendrils', 'more squat tendrils', 'tall thin tendrils'] },
  companions: { def: 1, min: 0, max: 2, step: 0.05, label: 'Small tendrils', plain: 'The sausage and beaded tendrils and the alien tendrils that stand between the classics: 0 leaves only the classic tendril', words: ['small tendrils between', 'tendril carpet', 'tendrils underfoot'] },
  wild: { def: 1, min: 0, max: 2, step: 0.05, label: 'Wild filaments', plain: 'The share of tendrils with the wild burst of long filaments', words: ['wild filaments', 'bursting tendrils', 'calm tendrils'] },
};
const r3 = (v) => +v.toFixed(3);
export const TENDRIL_CARPET = { name: 'Classic tendril field', words: ['classic tendril', 'classic tendrils', 'onyro tendril', 'tendril field', 'trumpet tendrils', 'tendrils with filaments', 'stems with trumpets'],
  about: 'The classic Onyro tendril in a field: S-curved stems that thicken into open trumpets with a lipped rim and a burst of fine filaments, roots splaying on the ground; tall and slender, short and squat, and wild.' };
/** the carpet's ground layer from the knobs: the nine members by share, sizes x size */
export function tendrilCarpetLayers(k = {}) {
  const K = { density: k.density ?? 1, size: k.size ?? 1, slender: k.slender ?? 1, wild: k.wild ?? 1, companions: k.companions ?? 1 }, share = { 'tall-slender': 1.2 * K.slender, 'short-squat': 1, 'wild-filaments': 0.8 * K.wild };
  const rows = Object.values(TENDRIL_ELEMENTS).map((e) => ({ e, w: share[e.preset] / TENDRIL_SEEDS.length })), tot = rows.reduce((a, r) => a + r.w, 0) || 1;
  const small = [['strands-tendril', 'sausage tendril', 1.2], ['strands-tendril-beaded', 'beaded tendril', 1], ['alien-tendrils', 'alien tendrils', 0.8]], st = small.reduce((a, r) => a + r[2], 0);
  return [...(K.companions > 0 ? [{ role: 'ground', band: 'companions', density: r3(0.7 * K.density * K.companions), members: small.map(([id, name, w]) => ({ id, name, ratio: r3(w / st), sizeRange: [r3(0.8 * K.size), r3(1.3 * K.size)] })) }] : []), { role: 'ground', band: 'tendrils', density: r3(0.9 * K.density), members: rows.filter((r) => r.w > 0).map(({ e, w }) => ({ id: e.id, name: e.name.toLowerCase(), ratio: r3(w / tot), sizeRange: [r3(0.75 * K.size), r3(1.3 * K.size)] })) }];
}

/* ------------------------------------------------------------------------------------------------ the fit contract (fit.js FITS 'classic-tendril'): the preset the words ask for, the palette of the reference */
const PICK = [['wild-filaments', /wild|burst|frayed|many filaments|long filaments|wavy/], ['short-squat', /short|squat|stout|stubby|low|fat|wide/], ['tall-slender', /tall|slender|thin|long|slim|delicate/]];
/** ref { words, colours: [hex, ...] dark to light (foot, stem, rim, throat, tip order if five) or palette { foot, stem, rim, throat, tip }, height m } -> knob values */
export function fitTendril(ref = {}) {
  const words = String(ref.words ?? '').toLowerCase(), key = (PICK.find(([, re]) => re.test(words)) ?? [ref.preset ?? 'tall-slender'])[0], p = { ...TENDRIL_PRESETS[key].params }, c = ref.colours ?? [], pal = ref.palette ?? {};
  const names = ['colourFoot', 'colourStem', 'colourRim', 'colourThroat', 'colourTip'], from = [pal.foot, pal.stem, pal.rim, pal.throat, pal.tip];
  names.forEach((n, i) => { const h = from[i] ?? (c.length === 5 ? c[i] : null); if (h && /^#[0-9a-f]{6}$/i.test(h)) p[n] = h; });
  if (ref.height) p.height = Math.min(4, Math.max(0.3, +ref.height));
  return { preset: key, ...p };
}
