// coral-studio/geometry.js: THE CORAL STUDIO GENERATOR. One seeded generator grows eleven coral species: fluted trunks with continuous grooves, binary branch fans fed into one shared crown (Reef vault), fused cushions (sparse field), polyp rosettes, terraced shelves (Rose terraces), membranes and skirts. Every vertex carries the canonical attributes: Cd (color), uv, seed (signed: Rose zones and necks), curvature, and one interleaved buffer of occlusion, curveu, partId and thick. Part ids: 0 stem, 1 branch, 2 bridge, 3 lobe or individual cushion, 4 polyp or filament, 5 crown or shelf, 6 skirt, 7 lengthwise membrane. THE LADDER: It is now four levels from one spec table (LEVEL_SPECS): coarser crown and sweeps, the biggest rosettes kept (a subset of hero's, same places, so no popping), the fine relief in the shader mid (cap 15k) crown, trunks and the first branch levels, the largest rosettes as plain cups low (cap 3k) the silhouette: crown shell, trunks, two branch levels; q by the overshoot, then the coarser levels, then a trim), so no seed, slider or save can blow the budget (the seed sweep in the test). coralStudioGeometry(THREE, K, level = 'hero', { bark = true }) -> BufferGeometry (bark: the shared horizontal bark displacement baked at K.barkAmount, so shadows, picking and meshlets agree) rawCoralGeometry(THREE, K, spec) the generator itself (no bark, no guard) barkBend(y, amount, height) -> [dx, dz] the displacement, the JS twin of the material's (material.js) for the live slider
export const presets = [
  // name, seed, height, leaders, spread, bend, flute, fan width, depth, crown relief, polyp radius, bridges, tones
  ['Lace arcade', 73, 3.8, 4, 1.9, .45, .55, .88, 7, 1.08, 0, .82, 'a65552 f29a78 ffcdaa'],
  ['Porcelain foam', 212, 2.4, 6, 1.18, .24, .39, .62, 5, .80, .095, .34, '455967 a2c8ce fff0cd'],
  ['Silkwood', 635, 4.6, 3, 1.12, -.89, .95, 1.1, 8, 1.36, .018, .27, '53696d b2c7ba ff9079'],
  ['Cloud parasol', 410, 3.2, 5, 1.62, .75, .73, .77, 6, .47, .115, .14, '514759 959da9 ffa994'],
  ['Cinder antler', 355, 2.7, 5, 1.18, -.42, .97, .56, 6, .69, .038, .63, '323f54 778b8f ff9776'],
  ['Apricot spires', 64, 2.25, 7, 1.12, .18, .64, .48, 5, .94, .134, .21, '405766 d9c3aa ff996d'],
  ['Pumice fingers', 172, 2.6, 4, 1.03, .47, .29, .58, 4, .83, .078, .04, '493a55 88928e eae1cb'],
  ['Reef vault', 894, 3.45, 3, 1.19, .25, .49, 1.16, 7, .59, .092, .89, '374453 90aaa3 ff8869'],
  ['Rose terraces', 952, 2.6, 7, 1.52, -.22, .91, .72, 5, .48, .139, .24, '60526a b58b99 ffbbbf'],
  ['Ruffle bloom', 7401, 3.25, 4, 1.12, .28, .62, .56, 4, 1.03, 0, .12, '512738 993f50 ff8256'],
  ['Labyrinth coral', 7401, 2.1, 5, 1.19, .25, .68, .94, 6, .63, .089, .42, '283347 726090 ff7056'],
].map(([name, seed, height, leaders, spread, bend, flute, width, depth, relief, polyp, bridges, tones], i) => ({ name, id: i + 1, frills: i === 9 ? 6 : 0, span: 88, wave: 80, maze: i === 10 ? 11 : 0, shared: [4, 8, 11].includes(i + 1) ? 1 : 0, cushion: [0, 78, 0, 85, 0, 0, 0, 68, 96, 0, 98][i], trunk: 55, seed, height, leaders, spread, bend, flute, width, depth, relief, polyp, bridges, tones }));
export const limits = { seed: [1, 999999, 1], height: [1, 6, .05], trunk: [25, 125, 1], leaders: [1, 8, 1], spread: [.3, 2.5, .01], bend: [-1, 1, .01], flute: [0, 1, .01], width: [.25, 1.5, .01], depth: [3, 8, 1], relief: [.2, 1.6, .01], polyp: [0, .18, .001], cushion: [0, 100, 1], bridges: [0, 1, .01], frills: [0, 14, 1], wave: [0, 100, 1], span: [10, 150, 1], maze: [0, 17, 1] };

function legacySpec(L, k) {
  const compact = !L && (k.id === 8 || k.id === 9);
  return {
    name: ['hero', 'L1', 'L2'][L], compact, ico: L === 0 && !compact ? 1 : 0, cupN: compact ? 12 : 22, budBead: L === 2, fuseSoft: [1, 1.55, 2.1][L], fuseHard: L ? 1.85 : 1,
    rosN: L ? 7 : 0, rosArms: !L, crown: compact && k.id === 8 ? [300, 104] : (k.maze || k.id === 8 ? [[640, 228], [320, 112], [160, 56]] : [[320, 116], [144, 54], [72, 26]])[L],
    vaultRos: L < 2 ? (L ? 190 : 1040) : 0, keep: null, finAcross: [[15, 6], [8, 4], [4, 3]][L], finStep: [1, 1.8, 3.2][L], finSmooth: L ? 1 : 3, skirt: [[560, 12], [288, 7], [144, 5]][L],
    stem: [compact && k.id === 8 ? 46 : 70 - L * 17, compact ? (k.id === 8 ? 40 : 32) : 72 - L * 28], tracks: !L && !compact, cups: !L, crustBuds: !L, mantlePolyps: !L, forkBeads: !L, twigs: !L, tipCups: !L, tipBuds: !L,
    terrace: [[34, 24, 14][L], compact ? 160 : 0, [3, 3, 4][L]], terraceRos: L < 2 ? (L ? 39 : 170) : 0, fanSweep: [compact ? 10 : 16 - L * 5, compact ? 14 : 36 - L * 14], depthCut: L, ringSteps: L ? 4 : 6,
    branch: (level) => [L ? 3 : compact ? (level < 2 ? 4 : 2) : 7, compact ? Math.max(3, 10 - level * 2) : Math.max(6, 24 - level * 4 - L * 3)], bridgeFans: L < 2 ? (L ? 1 : 2) : 0, bridgeForks: L ? [0] : [-1, 0, 1],
    budScale: [1, 1.23, 1.57][L], capRos: L < 2 ? [L ? 190 : 1040, L ? 18 : 90] : null, ao: L === 0 ? 256 : 0, polypLevel: L < 2,
  };
}
/* OUR LADDER: near, mid and low for carpets and clusters. `keep` is the share of hero's rosettes kept, chosen by size (rand(781 + j)), so a level's rosettes are a subset of the finer level's, in the same places */
function ourSpec(name, k, q = 1) {
  const s = (x, lo = 3) => Math.max(lo, Math.round(x * q)), even = (x, lo = 6) => Math.max(lo, 2 * Math.round(x * q / 2));
  const shared = k.maze || k.id === 8;
  if (name === 'near') return { ...legacySpec(1, k), name, ico: 0, cupN: 10, budBead: false, fuseSoft: 1.7 / q, fuseHard: 1.9 / q, rosN: 6, rosArms: false, crown: shared ? [even(160, 24), s(56, 8)] : [even(128, 24), s(46, 8)],
    vaultRos: 1040, rosCard: 1, keep: Math.min(1, q), finAcross: [s(8), s(4)], finStep: 2 / q, finSmooth: 1, skirt: [even(240, 24), s(6, 3)], stem: [s(28, 8), even(20, 6)], tracks: false, cups: false, crustBuds: false,
    mantlePolyps: false, forkBeads: false, twigs: false, tipCups: false, tipBuds: false, terrace: [s(20, 6), 0, 2], terraceRos: 170, terraceKeep: Math.min(1, .35 * q), fanSweep: [s(8, 3), even(12, 6)], depthCut: q < .8 ? 2 : 1, ringSteps: 3,
    branch: (level) => [level < 2 ? 3 : 2, Math.max(3, Math.round((8 - level * 2) * q))], bridgeFans: 1, bridgeForks: [0], budScale: 1.2, capRos: [1040, 90], capKeep: Math.min(1, q), ao: 128, polypLevel: true };
  if (name === 'mid') return { ...legacySpec(2, k), name, ico: 0, cupN: 8, budBead: true, fuseSoft: 3.2 / q, fuseHard: 3 / q, rosN: 5, rosArms: false, crown: shared ? [even(80, 16), s(30, 6)] : [even(72, 16), s(26, 6)],
    vaultRos: 1040, rosCard: 2, keep: .5 * q, finAcross: [s(4), s(3)], finStep: 3.5 / q, finSmooth: 1, skirt: [even(112, 16), s(4, 2)], stem: [s(16, 5), even(10, 6)], tracks: false, cups: false, crustBuds: false, mantlePolyps: false,
    forkBeads: false, twigs: false, tipCups: false, tipBuds: false, terrace: [s(11, 4), 0, 1], terraceRos: 170, terraceKeep: .1 * q, fanSweep: [s(4, 2), even(8, 4)], depthCut: q < .8 ? 3 : 2, ringSteps: 2,
    branch: (level) => [2, Math.max(3, Math.round((6 - level) * q))], bridgeFans: 0, bridgeForks: [0], budScale: 1.6, capRos: [1040, 90], capKeep: .5 * q, ao: 64, polypLevel: true };
  if (name === 'low') return { ...legacySpec(2, k), name, ico: 0, cupN: 6, budBead: true, fuseSoft: 6 / q, fuseHard: 5 / q, rosN: 5, rosArms: false, crown: shared ? [even(40, 12), s(15, 5)] : [even(32, 12), s(12, 4)],
    vaultRos: 0, keep: 0, finAcross: [s(3), 2], finStep: 6 / q, finSmooth: 0, skirt: [even(48, 12), 2], stem: [s(8, 4), even(6, 4)], tracks: false, cups: false, crustBuds: false, mantlePolyps: false,
    forkBeads: false, twigs: false, tipCups: false, tipBuds: false, terrace: [s(6, 3), 0, .5], terraceRos: 0, fanSweep: [2, 4], depthCut: q < .8 ? 5 : 4, ringSteps: 1,
    branch: () => [1, 3], bridgeFans: 0, bridgeForks: [0], budScale: 2, capRos: null, ao: 48, polypLevel: false, terraceRing: true, frillBands: 4 };
  return null;
}
export const LEVELS = ['hero', 'near', 'mid', 'low'];
/* the caps per level (triangles): hero is the playground's stage, the rest by screen size for carpets and clusters */
export const CAPS = { hero: 250000, near: 60000, mid: 15000, low: 3000, L1: Infinity, L2: Infinity };
export function levelSpec(level, k, q = 1) {
  if (level === 'hero' || level === 0) return legacySpec(0, k);
  if (level === 'L1') return legacySpec(1, k);
  if (level === 'L2') return legacySpec(2, k);
  return ourSpec(level, k, q);
}
/* a missing or broken value takes the low end */
export function clampKnobs(input = {}) {
  const k = { ...(presets[input.id - 1] || presets[0]), ...input };
  for (const [key, [a, b, step]] of Object.entries(limits)) { const v = Number(k[key]); k[key] = Number.isFinite(v) ? Math.max(a, Math.min(b, step === 1 ? Math.round(v) : v)) : a; }
  return k;
}

/*
 * the build as steps. It yields once SLICE_MS of work has passed since the last step (inside the Vault and cap rosette loops, after each leader, the skirts, each fuse and each
 * occlusion direction), so a page caller (coralStudioGeometryAsync, through guardSteps) never holds one task much past a slice; the sync call runs the steps through, the same geometry byte for byte
 */
export function rawCoralGeometry(T, input = {}, S0 = 'hero') { const it = rawCoralSteps(T, input, S0); let r = it.next(); while (!r.done) r = it.next(); return r.value; }
export function* rawCoralSteps(T, input = {}, S0 = 'hero') {
  let ts = performance.now(); const due = () => performance.now() - ts > SLICE_MS, resume = () => { ts = performance.now(); };
  const k = clampKnobs(input);
  const S = typeof S0 === 'object' ? S0 : levelSpec(S0, k), V = (...p) => new T.Vector3(...p);
  const { sin, cos, PI } = Math, tau = PI * 2;
  const rand = n => { let h = Math.imul(n ^ k.seed, 0x45d9f3b); h = Math.imul(h ^ (h >>> 16), 0x7feb352d); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
  const [root, mid, tip] = k.tones.split(' ').map(s => new T.Color('#' + s));
  const P = [], C = [], UV = [], I = [], A = [], Sd = [], K = [];
  const compact = S.compact;
  /* keeps a rosette of the hero set when its size draw is in the level's top share (null keep: every one) */
  const kept = (j, share) => share == null || share >= 1 || rand(781 + j) >= 1 - share;
  function vertex(p, c, u, v, part, grain, thick, shade) {
    if (S.maxVerts && P.length > S.maxVerts * 3) throw OVER;   /* a guard probe stops as soon as it is plainly over its cap (no time spent on a 778k hero that cannot be kept) */
    P.push(p.x, p.y, p.z); C.push(c.r * shade, c.g * shade, c.b * shade); UV.push(part === 7 ? u : part === 3 ? u : cos(u * tau), part === 7 ? grain : part === 3 ? v : sin(u * tau));
    A.push(shade, part === 3 ? 0 : v, part, thick); Sd.push(grain); K.push(part === 3 ? .8 : .35);
  }
  function join(start, n) {
    for (let j = 0; j < n; j++) { const a = start + j, b = start + (j + 1) % n; I.push(a, b, a + n, b, b + n, a + n); }
  }
  /* parallel transport keeps the same grooves flowing along the sweep */
  function sweep(a, b, control, r0, r1, c0, c1, part, key, steps, sides, flute = 0) {
    const curve = new T.QuadraticBezierCurve3(a, control, b);
    let N = V(0, 0, 1);
    const phase = rand(key) * tau;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, p = curve.getPoint(t), D = curve.getTangent(t);
      if (Math.abs(D.dot(N)) > .99) N = Math.abs(D.x) < .8 ? V(1, 0, 0) : V(0, 1, 0);
      const B = V().crossVectors(D, N).normalize(); N = V().crossVectors(B, D).normalize();
      const r = r0 + (r1 - r0) * t, c = c0.clone().lerp(c1, t);
      const offset = P.length / 3;
      for (let j = 0; j < sides; j++) {
        const q = tau * j / sides, w = sin(q * 7 + phase + t * 2) + .44 * sin(q * 4 - t * 3);
        const R = r * (1 + flute * (.16 * w + .056 * cos(q * 13 + 2 * phase + t * 4)));
        vertex(p.clone().addScaledVector(N, R * cos(q)).addScaledVector(B, R * sin(q)), c, j / sides, t, part, rand(key), r, .87 + flute * w * .079);
      }
      if (i) join(offset - sides, sides);
      if (!i || i === steps) for (let j = 1; j < sides - 1; j++) I.push(offset, offset + j + (i ? 0 : 1), offset + j + (i ? 1 : 0));
    }
  }
  const sphere = new T.IcosahedronGeometry(1, S.ico);
  const points = sphere.attributes.position, unique = [], faces = [], seen = new Map();
  for (let i = 0; i < points.count; i++) { const p = V().fromBufferAttribute(points, i), key = p.toArray().join(); if (!seen.has(key)) { seen.set(key, unique.length); unique.push(p); } faces.push(seen.get(key)); }
  sphere.dispose();
  function bead(p, r, c, key, stretch = 1) {
    const offset = P.length / 3, f = rand(key);
    for (const v of unique) {
      const radius = r * (.94 + .08 * sin(v.x * 6 + v.z * 4 + f * 10) + .06 * cos(v.y * 7 + f));
      const q = p.clone().addScaledVector(v, radius); q.y += v.y * radius * (stretch - 1);
      vertex(q, c, .5 + Math.atan2(v.z, v.x) / tau, .5 + .5 * v.y, 3, f, r, .84 + .15 * v.y);
    }
    for (const j of faces) I.push(offset + j);
  }
  /* compact support smooth unions: the field is only allocated near live polyps; a single ruffled skin turns back inside the calyx */
  function cup(p, axis, r, c, key, cilia) {
    const B = V().crossVectors(axis, Math.abs(axis.z) > .94 ? V(1, 0, 0) : V(0, 0, 1)).normalize(), N = V().crossVectors(B, axis);
    const milk = new T.Color(0xffdaa8), phase = rand(key) * tau, count = cilia ? 32 : S.cupN;
    const bloom = k.id === 8 || k.id === 9;
    const rings = bloom ? [[.02, .87, .58], [.45, .64, .68], [.83, .56, .9], [.97, .64, 1], [1, .53, 1.08], [.92, .38, .72], [.73, .19, .3], [.66, .001, .1]] : [[.04, .34, .55], [.75, .39, .87], [1.09, .61, 1], [1.33, .59, 1.12], [1.39, .46, 1.1], [1.32, .34, .84], [1.02, .18, .23], [.88, .001, .12]];
    for (let j = 0; j < rings.length; j++) {
      const [z, w, h] = rings[j], start = P.length / 3;
      for (let i = 0; i < count; i++) {
        const a = tau * i / count, d = .65 * sin((4 + key % 4) * a + phase) + .36 * sin(3 * a + phase) + .29 * sin(9 * a + phase * 2);
        const dir = N.clone().multiplyScalar(cos(a)).addScaledVector(B, sin(a));
        const v = p.clone().addScaledVector(axis, r * (z + .11 * d * w)).addScaledVector(dir, r * w * (1 + .14 * d));
        vertex(v, c.clone().lerp(milk, j === 4 ? .61 : j === 3 ? .31 : .02), i / count, j / 8, 4, rand(key), r, h * (.9 + .11 * d));
      }
      if (j) join(start - count, count);
    }
    if (cilia) for (let i = 0; i < 10; i++) {
      const a = tau * i / 10, dir = N.clone().multiplyScalar(cos(a)).addScaledVector(B, sin(a));
      const from = p.clone().addScaledVector(axis, r * (bloom ? .81 : 1.10)).addScaledVector(dir, r * .49);
      const to = p.clone().addScaledVector(axis, r * ((bloom ? 1.26 : 1.47) + .47 * rand(key + i))).addScaledVector(dir, r * (bloom ? 1.04 : .83));
      sweep(from, to, from.clone().lerp(to, .66).addScaledVector(dir, -.08 * r), r * (bloom ? .046 : .021), r * (bloom ? .027 : .012), milk, milk, 4, key + i, 2, 3);
      if (i % 3 === 0) bead(to, r * (bloom ? .061 : .036), milk, key + i);
    }
  }
  const lobes = [], caps = [];
  function bud(p, r, c, key, stretch = 1) {
    if (r < .043 || S.budBead) { bead(p, r, c, key, stretch); return; }
    lobes.push({ p, r, c, key, stretch });
  }
  function* fuse(lobes, soft = false) {   /* a generator, so the field and its surface yield between slices (rawCoralSteps) */
    if (!lobes.length) return;
    const volume = lobes.reduce((v, o) => v + o.r ** 3 * o.stretch, 0);
    const step = Math.max(.021, k.polyp * .247, Math.cbrt(volume / (soft ? 94000 : 54000))) * (soft ? S.fuseSoft : S.fuseHard);
    const X = 1, Y = 2048, Z = 4194304, at = (x, y, z) => x + 1024 + (y + 1024) * Y + (z + 1024) * Z;
    const field = new Map(), cells = new Map();
    const offsets = [0, X, Y, X + Y, Z, X + Z, Y + Z, X + Y + Z];
    const dist = i => field.get(i)?.v ?? -step;
    for (const o of lobes) {
      const { p, r, stretch } = o, rad = r / step, h = rad * stretch;
      const a = p.x / step, b = p.y / step, c = p.z / step;
      for (let z = Math.floor(c - rad - 1); z <= c + rad + 1; z++)
        for (let y = Math.floor(b - h - 2); y <= b + h + 2; y++)
          for (let x = Math.floor(a - rad - 1); x <= a + rad + 1; x++) {
            const i = at(x, y, z), q = (x - a) ** 2 + ((y - b) / stretch) ** 2 + (z - c) ** 2;
            if (q > (rad + 1.15) ** 2) continue;
            const raw = r - step * Math.sqrt(q), old = field.get(i);
            if (!old) { field.set(i, { v: raw, o }); continue; }
            const width = Math.min(r, old.o.r) * (soft ? .76 : .46), delta = Math.max(0, width - Math.abs(raw - old.v));
            if (raw > old.v) old.o = o;
            old.v = Math.max(raw, old.v) + delta * delta / (4 * width);
          }
      if (due()) { yield; resume(); }
    }
    function cell(i) {
      if (cells.has(i)) return cells.get(i);
      const z = Math.floor(i / Z) - 1024, y = Math.floor(i / Y) % 2048 - 1024, x = i % 2048 - 1024;
      const d = offsets.map(t => dist(i + t));
      let u = 0, v = 0, w = 0, count = 0;
      for (let j = 0; j < 8; j++) for (const bit of [1, 2, 4]) {
        if (j & bit) continue;
        const a = d[j], b = d[j + bit]; if ((a > 0) === (b > 0)) continue;
        const t = a / (a - b);
        u += bit === 1 ? t : j & 1; v += bit === 2 ? t : (j >> 1) & 1; w += bit === 4 ? t : (j >> 2) & 1; count++;
      }
      const o = field.get(i + offsets[d.indexOf(Math.max(...d))]).o;   /* spread-ok: d is the 8 corners of one cell */
      const p = V(x + u / count, y + v / count, z + w / count).multiplyScalar(step);
      const index = P.length / 3; cells.set(i, index);
      const light = soft ? .94 : .9 + .07 * Math.max(-1, Math.min(1, (p.y - o.p.y) / o.r));
      vertex(p, o.c, p.x, p.z, 3, rand(o.key), o.r, light);
      return index;
    }
    const first = P.length / 3; let quads = 0;
    function quad(i, j, k, rev) {
      const a = cell(i), b = cell(i - j), c = cell(i - j - k), d = cell(i - k);
      if (rev) I.push(a, d, c, a, c, b); else I.push(a, b, c, a, c, d);
    }
    for (const [i, s] of field) if (s.v > 0) {
      if (dist(i + X) <= 0) quad(i, Y, Z, false);
      if (dist(i - X) <= 0) quad(i - X, Y, Z, true);
      if (dist(i + Y) <= 0) quad(i, Z, X, false);
      if (dist(i - Y) <= 0) quad(i - Y, Z, X, true);
      if (dist(i + Z) <= 0) quad(i, X, Y, false);
      if (dist(i - Z) <= 0) quad(i - Z, X, Y, true);
      if ((++quads & 255) === 0 && due()) { yield; resume(); }
    }
    for (let j = first; j < P.length / 3; j++) {
      const x = P[j * 3], y = P[j * 3 + 1], z = P[j * 3 + 2], a = soft ? .0018 : step * .14;
      P[3 * j] += a * sin(39 * y + 8 * cos(z * 4)) * cos(x * 31);
      P[3 * j + 1] += a * sin(43 * x + z * 28) * cos(y * 33);
      P[3 * j + 2] += a * cos(y * 31 + x * 13) * sin(z * 37);
    }
  }
  const H = k.height, R = .137 * H * k.trunk / 100, finger = k.id === 7;
  const point = (angle, d, y) => V(d * cos(angle), y, d * sin(angle));
  /* one closed crown: the underside and all terminal positions use the same coordinates */
  const shared = k.shared === 1;
  const crestTint = new T.Color(k.crestTint || '#ffdfa6');
  const crownStart = P.length / 3, firstFace = I.length, ends = [];
  const radius = (k.leaders > 1 ? k.spread * .78 : .13) + k.width * 1.04;
  const depth = (.136 + .27 * k.width + .51 * k.polyp) * (.48 + .85 * k.cushion / 100);
  const phase = rand(9204) * tau;
  const height = H * (k.id === 8 ? .865 : .91) + k.relief * .83 + depth * .56;
  /* a low-cost flower of tapered filaments around a recessed, fluted throat */
  function rosette(p, axis, r, c, key, rose, arms = S.rosArms) {
    const X = V().crossVectors(axis, Math.abs(axis.z) > .94 ? V(1, 0, 0) : V(0, 0, 1)).normalize(), Y = V().crossVectors(axis, X);
    const milk = c.clone().lerp(crestTint, rose ? .53 : .42);
    const phase = rand(key) * tau, nArms = 8 + Math.floor(rand(key + 1) * 6);
    const card = rose ? 0 : (S.rosCard | 0), n = card ? (card === 1 ? 5 : 4) : S.rosN ? S.rosN : r > .055 ? 10 : r > .031 ? 8 : 6;
    const neck = (rose ? .92 : .56) * (.85 + .32 * rand(key + 803));
    /*
 * the flared outer lip and inner ring share a single recessed pole. Cards: one stamped shell of 15 or 8 triangles, the same lip, neck and pole
 * coordinates (curveu 0,.235, 1), so the skin paints the rods, calyx rim, fringe and throat on it as it does on the full rosette;
 */
    const all = [[-.42, 1.04, .40], [neck, .79, 1], [neck + .06, .54, .97]], rings = card === 1 ? all.slice(0, 2) : card === 2 ? all.slice(0, 1) : all;
    for (let j = 0; j < rings.length; j++) {
      const [z, w, b] = rings[j], idx = P.length / 3;
      for (let m = 0; m < n; m++) {
        const a = tau * m / n, petal = m % 2 ? .9 : 1;
        const dir = X.clone().multiplyScalar(cos(a)).addScaledVector(Y, sin(a));
        const pt = p.clone().addScaledVector(dir, w * r * petal).addScaledVector(axis, r * (z + .09 * sin(3 * a + phase)));
        vertex(pt, c.clone().lerp(milk, j === 2 ? .90 : j === 1 ? .43 : 0), m / n, j * .235, 4, 0, r, b * petal);
      }
      if (j) join(idx - n, n);
    }
    const pole = P.length / 3;
    vertex(p.clone().addScaledVector(axis, .08 * r), c, 0, 1, 4, 0, r, .12);
    for (let m = 0; m < n; m++) I.push(pole - n + m, pole - n + (m + 1) % n, pole);
    if (card || !arms || rand(key + 7) > (rose ? .84 : .55)) return;
    for (let m = 0; m < nArms; m++) {
      const a = tau * m / nArms, dir = X.clone().multiplyScalar(cos(a)).addScaledVector(Y, sin(a));
      const side = V().crossVectors(axis, dir), h = (rose ? .96 : .63) * (.68 + .65 * rand(key + 17 + m));
      const reach = (rose ? .52 : .64) + .30 * rand(key + 33 + m);
      const pearl = r > (rose ? .071 : .077);
      const last = pearl ? 3 : 2;
      for (let j = 0; j <= last; j++) {
        const t = pearl ? [0, .43, .94, 1][j] : [0, .76, 1][j], width = pearl ? [.092, .056, .085, 0][j] : [.083, .074, 0][j], idx = P.length / 3;
        const pt = p.clone().addScaledVector(axis, r * (neck - .106 + .09 * sin(3 * a + phase) + h * (t + .21 * sin(PI * t))))
          .addScaledVector(dir, r * (.646 + reach * (.32 * t + .68 * t * t))).addScaledVector(side, r * .14 * sin(phase + a) * t);
        if (j === last) { vertex(pt, milk, 0, 1, 4, 0, r * .015, 1.56); for (let v = 0; v < 3; v++) I.push(idx - 3 + v, idx - 3 + (v + 1) % 3, idx); break; }
        for (let v = 0; v < 3; v++) {
          const b = v * tau / 3;
          const q = pt.clone().addScaledVector(side, r * width * cos(b)).addScaledVector(dir, -r * width * sin(b)).addScaledVector(axis, r * width * sin(b) * t);
          vertex(q, c.clone().lerp(milk, t), v / 3, t, 4, 0, r * width, .88 + .65 * t);
        }
        if (j) join(idx - 3, 3);
      }
    }
  }
  /* round, irregular colonies: shared samples keep surface and polyps in register */
  function colonies(x, y) {
    const ix = Math.floor(x), iy = Math.floor(y);
    let d = 4;
    for (let i = ix - 1; i <= ix + 1; i++) for (let j = iy - 1; j <= iy + 1; j++) {
      const key = i * 1013 + j * 239;
      const a = x - i - .16 - .68 * rand(key), b = y - j - .16 - .68 * rand(key + 1);
      d = Math.min(d, a * a + b * b);
    }
    return Math.sqrt(Math.max(.001, 1 - 1.6 * d));
  }
  function crownPoint(s, a, h) {
    const u = s * cos(a), v = -s * sin(a);
    const ripple = sin(u * 6 + phase) * cos(v * 5 - .5) + .39 * sin(13 * v + u * 5) + .24 * cos(21 * u - 6 * v);
    const edge = 1 + .101 * sin(5 * a + phase) + .064 * cos(8 * a) + .043 * sin(13 * a - .5) + .019 * sin(21 * a);
    const r = radius * (1 + (edge - 1) * s * s);
    const rise = (1 - s * s) * (.17 * H + .41 * k.relief) + depth * (k.id === 8 ? .13 : .36) * ripple;
    const lobes = .13 * sin(12 * u + phase) * cos(14 * v) + .072 * cos(21 * u + 15 * v) + .045 * sin(33 * v - 6 * u);
    const vault = k.id === 8;
    const folds = vault ? .286 * (colonies(5 * u + .26 * sin(v * 9), 5 * v + .32 * cos(u * 8)) - .65) + .139 * (colonies(13 * u + .34 * sin(19 * v), 13 * v + .4 * sin(14 * u)) - .65) + .036 * (colonies(32 * u, 32 * v) - .65) : 0;
    const scale = vault ? 1 + folds * .43 : 1;
    return V(H * k.bend * .38 + u * r * scale, height + rise + depth * (folds + h * (1 + (vault ? .32 : 1) * lobes + (vault ? .06 : .13) * ripple) * (1 + (vault ? .30 : .53) * s * s)), v * r * .82 * scale);
  }
  if (shared) {
    const [around, bands] = S.crown;
    /* warped quarter-circle channels meet at tile midpoints */
    function labyrinth(x, y) {
      const u = x * k.maze * .5 + .22 * sin(y * 8 + phase) + .17 * sin(x * 6 + y * 3);
      const v = y * k.maze * .5 + .24 * sin(x * 7) + .13 * sin(y * 8 - x * 3 + phase);
      const i = Math.floor(u), j = Math.floor(v), a = u - i, b = rand(i * 73 + j + 537) > .5 ? v - j : 1 - (v - j);
      const d = Math.min(Math.hypot(a, b), Math.hypot(1 - a, 1 - b));
      return Math.exp(-34 * (d - .5) ** 2);
    }
    for (let j = 0; j <= bands; j++) {
      const t = j / bands, angle = t * PI, s = Math.sin(angle), h = -Math.cos(angle);
      const pole = !j || j === bands, start = P.length / 3;
      for (let l = 0; l < (pole ? 1 : around); l++) {
        const a = tau * l / around, p = crownPoint(s, a, h);
        const ridges = sin(p.x * 39 + p.z * 7) * cos(p.z * 34 + sin(p.y * 18)) + .56 * cos(p.x * 57 - p.z * 29);
        p.y += k.polyp * .098 * ridges;
        const tint = tip.clone().lerp(mid, .28 * Math.max(0, -h));
        if (k.id === 8) {
          const patch = colonies(5 * s * cos(a) + .26 * sin(-s * sin(a) * 9), -5 * s * sin(a) + .32 * cos(s * cos(a) * 8));
          tint.multiplyScalar(.38 + .55 * patch + .105 * sin(p.x * 8 + p.y * 6) * cos(p.z * 11) + .045 * ridges);
        }
        if (k.maze && h > 0) {
          const ramp = Math.min(1, h * 4), ridge = labyrinth(s * cos(a), s * sin(a));
          p.y += ramp * ridge * Math.min(radius * .111, depth * .49);
          tint.lerp(mid, .62 * (1 - ridge) * ramp).lerp(crestTint, .59 * ridge * ridge * ramp);
          vertex(p, tint, l / around, t, 5, rand(9204), depth, .44 + .6 * ridge + .042 * ridges);
        } else vertex(p, tint, l / around, t, 5, rand(9204), depth, .86 + .13 * h + .025 * ridges);
      }
      if (j === 1 || j === bands) {
        for (let l = 0; l < around; l++) {
          const next = (l + 1) % around;
          if (j === 1) I.push(crownStart, start + next, start + l);
          else I.push(start - around + l, start - around + next, start);
        }
      } else if (j > 1) join(start - around, around);
      if (due()) { yield; resume(); }
    }
  }
  const crownCount = I.length - firstFace;
  if (shared && k.id === 8 && k.polyp > .001 && S.vaultRos) {
    const count = S.vaultRos;
    for (let j = 0; j < count; j++) {
      if (!kept(j, S.keep)) continue;
      const a = j * 2.399963 + phase + .035 * rand(j + 64), h = -.42 + 1.42 * (j + .5) / count, s = Math.sqrt(1 - h * h);
      const dir = V(s * cos(a), h + .32 * s, -s * sin(a)).normalize();
      const size = Math.min(radius * .068, k.polyp) * (.28 + 1.06 * rand(781 + j) ** 2.4);
      const tangent = crownPoint(s, a + .012, h).sub(crownPoint(s, a - .012, h));
      const slope = crownPoint(sin(Math.acos(h) - .012), a, cos(Math.acos(h) - .012)).sub(crownPoint(s, a, h));
      const local = tangent.cross(slope).normalize();
      if (local.dot(dir) < 0) local.negate();
      dir.lerp(local, .63).normalize();
      const p = crownPoint(s, a, h).addScaledVector(dir, -size * .025);
      rosette(p, dir, size, tip, 4481 + j, false, S.rosArms || (S.armsKeep != null && kept(j, S.armsKeep)));
      if (due()) { yield; resume(); }
    }
  }
  /* a fin follows a chain of growing axes: its inner edge stays embedded in the actual swept wood; only the outer edge gathers and rolls */
  const membranes = k.id === 10 && !k.skirt;
  const edge = new T.Color(k.frillTint || '#ffdda1');
  function fins(chain, count, seed, main) {
    if (!count || !chain.length) return;
    const amp = k.wave * .01, span = k.span * .01;
    const across = main ? S.finAcross[0] : S.finAcross[1], sides = 2 * across;
    const frames = [];
    let N = V(0, 0, 1), prev, travel = 0;
    for (const seg of chain) {
      const n = Math.max(4, Math.ceil(seg.steps / S.finStep));
      for (let j = frames.length ? 1 : 0; j <= n; j++) {
        const t = j / n, p = seg.curve.getPoint(t), D = seg.curve.getTangent(t);
        if (prev) travel += prev.distanceTo(p);
        prev = p;
        if (Math.abs(D.dot(N)) > .998) N = Math.abs(D.x) < .8 ? V(1, 0, 0) : V(0, 1, 0);
        const B = V().crossVectors(D, N).normalize();
        N = V().crossVectors(B, D).normalize();
        frames.push({ p, B, N, r: seg.radius(t), s: travel, c: seg.c.clone().lerp(seg.d, t) });
      }
    }
    /* ease the free edge across each change in tangent without moving the attached seam */
    for (let pass = 0; pass < (main ? 6 : 2); pass++) {
      const next = frames.map(({ B, N }, j) => {
        const left = frames[Math.max(0, j - 1)], right = frames[Math.min(frames.length - 1, j + 1)];
        const n = N.clone().multiplyScalar(2).add(left.N).add(right.N).normalize();
        const b = B.clone().multiplyScalar(2).add(left.B).add(right.B);
        b.addScaledVector(n, -n.dot(b)).normalize();
        return { N: n, B: b };
      });
      frames.forEach((frame, j) => Object.assign(frame, next[j]));
    }
    for (let band = 0; band < count; band++) {
      const phase = tau * rand(seed + band * 97), rot = tau * band / count + tau * rand(seed + 919);
      const strength = .78 + .36 * rand(seed + band + 111);
      const startFin = P.length;
      for (const { p, B, N, r, s, c } of frames) {
        const u = s / Math.max(.00001, travel), a = rot + .83 * u + .17 * sin(8 * u + phase);
        const radial = N.clone().multiplyScalar(cos(a)).addScaledVector(B, sin(a));
        const cross = B.clone().multiplyScalar(cos(a)).addScaledVector(N, -sin(a));
        const x = s / H * tau, slow = sin(x * 2.7 + phase), pulse = sin(x * 6.4 + phase + slow);
        const swell = Math.min(1, Math.max(0, Math.sin(PI * u)) ** .61 * 1.35);
        const width = strength * span * swell * (main ? (.28 + .72 * Math.min(1, u * 3)) : 1) * (main ? Math.min(H * .157, r * 2.4 + .03 * H) : r * 2.7 + .015 * H);
        const start = P.length / 3;
        for (let j = 0; j < sides; j++) {
          const v = (1 - cos(tau * j / sides)) * .5, skin = -sin(tau * j / sides);
          const ripple = sin(12 * x + phase + v * 2.6 + 1.3 * pulse);
          const gather = sin(x * 4.2 + phase + v * 2.7 + .9 * slow);
          const dist = r * .58 + v * (r * .52 + width * (.96 + .19 * slow + amp * (.14 * pulse + .107 * v * ripple + .046 * v * v * sin(29 * x + phase + gather))));
          const drift = width * (v * v * (.18 + .41 * amp * gather + .19 * amp * ripple + .064 * amp * v * sin(35 * x + phase + gather)) + .11 * v * slow) + skin * Math.min(r * .11, .0015 * H);
          const q = p.clone().addScaledVector(radial, dist).addScaledVector(cross, drift);
          const tint = c.clone().lerp(tip, .62 * v ** .86).lerp(edge, .90 * v ** 11);
          vertex(q, tint, s / H, v, 7, rand(seed + band), r, .69 + .33 * v + .05 * pulse);
        }
        if (P.length - startFin > sides * 3) join(start - sides, sides);
      }
      /* smooth longitudinal sampling kinks only on the free sheet */
      const stride = sides * 3;
      for (let pass = 0; pass < S.finSmooth; pass++) {
        const src = P.slice(startFin);
        for (let j = stride; j < src.length - stride; j += 3) {
          const weight = .235 * A[(startFin + j) / 3 * 4 + 1];
          for (let d = j; d < j + 3; d++) P[startFin + d] += weight * (src[d - stride] + src[d + stride] - 2 * src[d]);
        }
      }
    }
  }
  /* rolled, double-sided skirts sprout in close tiers around the outer wall */
  if (shared && k.frills && !membranes) {
    const [count, segments] = S.skirt, amp = k.wave / 100;
    const cream = new T.Color(k.frillTint || '#ffdda1');
    const bands = Math.min(k.frills, S.frillBands ?? Infinity);   /* the low level keeps the outer tiers only (frillBands): the skirts read as one ruffled wall that far away */
    for (let band = 0; band < bands; band++) {
      const v = (band + .5) / bands, bend = (v - .5) * 1.78;
      for (let j = 0; j <= segments * 2; j++) {
        const t = sin(PI * j / (segments * 2)), skin = -cos(PI * j / (segments * 2));
        const start = P.length / 3;
        for (let n = 0; n < count; n++) {
          const a = tau * n / count;
          /* adjacent tiers share currents so the small scallops travel along the larger folds */
          const current = a + .049 * sin(3 * a + phase + v) + .031 * sin(5 * a - phase + v * 1.6) + .015 * sin(9 * a + phase);
          const q = current + .036 * sin(6 * current + v * 2 + phase) * t + .041 * t * t;
          const wave = sin(6 * q + phase + v * 2.7) + .5 * sin(9 * q - phase - .7 * v);
          const roll = sin(15 * q + phase + v * 2 + .81 * wave);
          const ripple = sin(34 * q + 2 * roll + phase + v * 2) + .41 * sin(59 * q + .8 * wave);
          const p = crownPoint(cos(bend), a, sin(bend));
          const drape = .45 + .55 * amp;
          const curl = .27 * wave + .19 * roll + .076 * ripple;
          const stretch = radius * (-.044 + t * (.235 + .056 * v + drape * (.053 * wave + .022 * roll)) + .014 * amp * t * t * ripple);
          const sweepA = a + .036 * amp * t * t * sin(7 * q + phase + v);
          p.x += cos(sweepA) * stretch; p.z -= sin(sweepA) * stretch * .82;
          p.y += depth * (t * (.05 + .19 * v) + drape * (t * curl + .072 * wave) + amp * t ** 4 * (.15 + .09 * roll + .038 * ripple) + skin * .048);
          const c = mid.clone().lerp(tip, .18 + .82 * t).lerp(cream, .71 * t ** 7);
          vertex(p, c, n / count, t, 6, rand(601 + band), depth * .025, .55 + .47 * t + .1 * wave);
        }
        if (j) join(start - count, count);
        if (due()) { yield; resume(); }
      }
    }
  }
  if (due()) { yield; resume(); }
  const stems = [];
  for (let i = 0; i < k.leaders; i++) {
    const key = 10000 + i * 50000, angle = shared && i ? phase + (i - 1) * tau / (k.leaders - 1) : i * 2.399 + rand(key) * .36;
    const d = shared ? (i ? .52 * radius : 0) : i ? k.spread * (.56 + .48 * rand(key + 3)) : 0;
    const end = point(angle, d, H * (shared ? .59 + .12 * rand(key + 6) : i ? (membranes ? .57 + .26 * rand(key + 6) : .31 + .49 * rand(key + 6)) : .84));
    end.x += k.bend * H * .38;
    const foot = point(angle, R * .54, 0), ctrl = point(angle, R * .18, H * .25);
    ctrl.x -= k.bend * H * .12;
    const thick = R * (k.id === 8 ? (i ? .66 : .84) : i ? .42 : .74), endR = thick * (finger ? .78 : k.id === 8 ? .61 : .49);
    const tone = mid.clone().lerp(tip, k.id === 1 ? .44 : .04).multiplyScalar(k.id === 8 ? 1.65 : 1);
    const terrace = k.id === 9 && !shared && k.cushion > 0;
    if (terrace) { end.y = H * (i ? .375 + .435 * rand(key + 6) : .91); ctrl.y = H * .37; }
    const spine = terrace ? new T.CubicBezierCurve3(foot, ctrl, end.clone().lerp(foot, .013).add(V(0, -.205 * H, 0)), end) : shared ? new T.CubicBezierCurve3(foot, ctrl, end.clone().add(V(-k.bend * .11 * H, -.15 * H, 0)), end) : new T.QuadraticBezierCurve3(foot, ctrl, end);
    const mainAxis = end.clone().sub(ctrl).normalize().lerp(V(0, 1, 0), .33).normalize();
    const baseSide = V().crossVectors(mainAxis, V(0, 0, 1)).normalize();
    /* keep all strands upright at the ground, then ease into each leader's tangent; the Vault bows its two outer trunks away from the centre for a clearer opening */
    if (k.id === 8 && shared) spine.v2.add(point(angle, i ? .094 * radius : 0, 0));
    const startRoot = point(angle, R * .29, 0);
    foot.y = H * .21; ctrl.y = H * .37;
    const rootCurve = new T.CubicBezierCurve3(startRoot, startRoot.clone().add(V(0, H * .083, 0)), foot.clone().addScaledVector(ctrl.clone().sub(foot), -.36), foot);
    const path = new T.CurvePath(); path.add(rootCurve); path.add(spine);
    const split = rootCurve.getLength() / path.getLength();
    const rr = t => t < split ? thick * (1.17 + .20 * Math.sin(t / split * PI * .5)) : endR + (thick * 1.37 - endR) * Math.pow(Math.max(0, (1 - t) / (1 - split)), 1.25);
    const [total, sides] = S.stem;
    const tracks = Array.from({ length: 12 }, () => []);
    let rimIndex;
    let normal = V(0, 0, 1);
    for (let j = 0; j <= total; j++) {
      const t = j / total, p = path.getPoint(t), D = path.getTangent(t);
      if (Math.abs(normal.dot(D)) > .99) normal = V(1, 0, 0);
      const B = V().crossVectors(D, normal).normalize();
      normal = V().crossVectors(B, D).normalize();
      const index = P.length / 3;
      for (let a = 0; a < sides; a++) {
        const ph = a * tau / sides;
        const theta = ph + t * .66 + .11 * sin(8 * t + ph * 2) + .04 * sin(17 * t + ph * 4);
        const fold = .67 * sin(7 * ph) + .25 * sin(15 * ph + t * 4) + .22 * cos(4 * ph + t * 2) + .14 * sin(23 * ph + 3 * t);
        const rad = rr(t) * (1 + k.flute * .24 * fold);
        const dir = normal.clone().multiplyScalar(cos(theta)).addScaledVector(B, sin(theta));
        const q = p.clone().addScaledVector(dir, rad);
        vertex(q, root.clone().lerp(tone, t), ph / tau, t, 0, terrace && j === total ? -1 : rand(key), rad, .84 + fold * .2);
        if (S.tracks && a % (sides / 12) === 0) tracks[a / (sides / 12)].push(q);
      }
      if (j) join(index - sides, sides);
      if (j === total) rimIndex = index;
      if (j === 0 || j === total && !terrace && !(k.id === 8 && shared)) for (let a = 1; a < sides - 1; a++) I.push(index, index + a + (j ? 0 : 1), index + a + (j ? 1 : 0));
      if (due()) { yield; resume(); }
    }
    if (S.tracks) for (const [u, line] of tracks.entries()) {
      const curve = new T.CatmullRomCurve3(line);
      const samples = total;
      for (let j = 0; j <= samples; j++) {
        const t = j / samples, p = curve.getPoint(t), D = curve.getTangent(t), index = P.length / 3;
        const axis = V().crossVectors(D, V(0, 0, 1)).normalize(), r = rr(t) * (.034 + rand(key + u) * .06);
        const strands = 6;
        for (let a = 0; a < strands; a++) vertex(p.clone().addScaledVector(axis.clone().applyAxisAngle(D, tau * a / strands), r), root.clone().lerp(tone, t), a / strands, t, 0, rand(key), r, 1.12);
        if (j) join(index - strands, strands);
      }
    }
    stems.push({ end, ctrl, foot, spine });
    const crust = [0, 7, 3, 6, 16, 13, 1, 0, 0, 6, 6][k.id - 1];
    for (let j = 0; j < crust; j++) {
      const n = key + 12000 + j * 83, t = .03 + rand(n) * .65, r = k.id === 8 || terrace ? rr(split + t * (1 - split)) : thick * 1.54 * (1 - t) + endR * t;
      const o = spine.getPoint(t), rad = V().crossVectors(spine.getTangent(t), V(0, 0, 1)).normalize().applyAxisAngle(spine.getTangent(t), rand(n + 1) * tau);
      const anchor = o.clone().addScaledVector(rad, .87 * r), size = r * (.18 + rand(n + 2) * .34);
      const tint = mid.clone().lerp(tip, .35 + rand(n + 4) * .62);
      if (S.cups && k.polyp > .04) cup(anchor, rad, size * 1.3, tint, n, false);
      bud(anchor, size, tint, n, 1.3);
      if (S.crustBuds) for (let u = 0; u < 8; u++) bud(anchor.clone().add(point(u * 2.4, size * .83, size * (rand(n + 7 + u) * 2 - 1))), size * (.32 + .31 * rand(n + 30 + u)), tint, n + u);
    }
    /* each leader owns one unbroken arch: all its terminal branches feed this surface */
    const fullness = k.cushion / 100;
    const rear = V().crossVectors(mainAxis, baseSide);
    if (terrace) {
      /* sweep out from the live stem, roll over the rim, then close the polyp bed */
      const rows = S.terrace[0], cols = S.terrace[1] || Math.max(6, Math.round(sides * S.terrace[2])), W = k.width * (1.015 + .215 * rand(key + 501)), Ht = k.relief;
      const curl = .65 + .5 * rand(key + 330);
      const D = spine.getTangent(1), X = normal.clone().applyAxisAngle(D, .66), Y = V().crossVectors(D, X).normalize();
      const pink = tip.clone().multiply(new T.Color(.94, .105, .27));
      const ribCount = 22 + k.depth * 3;
      function plate(a, t) {
        const s = Math.sin(t * PI), h = -cos(t * PI);
        const warped = a + .047 * sin(5 * a + angle) + .024 * cos(9 * a + key);
        const wave = curl * (.123 * sin(warped * 6 + angle) + .068 * cos(warped * 13 + 1.4) + .032 * sin(26 * warped + angle) + .009 * cos(47 * a + key));
        const rib = Math.pow(.5 + .5 * cos(ribCount * a + 1.2 * s + angle + .51 * sin(8 * a + s * 3)), 3);
        const roll = Math.exp(-((h + .048) ** 2) * 63);
        const w = s * (1 + .038 * roll + s * (.11 * cos(a * 5 + angle) + .048 * sin(11 * a) + .24 * wave));
        const gill = Math.max(0, -h) * s * 4;
        const bed = h > 0 ? .076 * (colonies(s * cos(a) * 9, s * sin(a) * 7) - .5) * Math.min(1, h * 4) : 0;
        const rise = Ht * (1.09 - .012 * s * s) + W * (wave * s * s + .134 * h * fullness - .026 * rib * gill + .028 * sin(17 * a + s * 8) * s * s * s + bed + .071 * roll - .032 * sin(9 * a + phase) * roll);
        const p = end.clone().addScaledVector(X, W * 1.28 * w * cos(a)).addScaledVector(Y, W * .92 * w * sin(a));
        p.addScaledVector(D, rise);
        if (h < 0) { const collar = end.clone().addScaledVector(D, Ht * s * 1.83).addScaledVector(X, endR * cos(a)).addScaledVector(Y, endR * sin(a)); p.lerp(collar, Math.pow(1 - s, 2.52)); }
        return { p, rib, s, h };
      }
      for (let j = 1; j < rows; j++) {
        const t = j / rows, idx = P.length / 3;
        for (let m = 0; m < cols; m++) {
          const a = m * tau / cols, { p, rib, s, h } = plate(a, t);
          const lip = Math.exp(-((h + .025) ** 2) * 69);
          const c = tone.clone().lerp(pink, Math.min(1, s * 1.34 + Math.max(0, h))).lerp(edge, lip * .97);
          const collar = h < 0 ? Math.max(0, 1 - s * 2) : 0;
          c.lerp(tone, collar);
          vertex(p, c, m / cols, h < 0 ? -s : 0, 5, h, W, .52 + .58 * lip + (h < 0 ? .58 * rib * (1 - collar) + .31 * collar : .23 * rand(key + m + j * cols)));
        }
        if (j > 1) join(idx - cols, cols);
        else for (let m = 0; m < cols; m++) {
          const k0 = Math.floor(m * sides / cols), k1 = Math.floor((m + 1) * sides / cols) % sides;
          if (k0 !== k1) I.push(rimIndex + k0, rimIndex + k1, idx + m);
          I.push(rimIndex + k1, idx + (m + 1) % cols, idx + m);
        }
        if (j === rows - 1) { vertex(plate(0, 1).p, pink, 0, 0, 5, 1, W, .7); for (let m = 0; m < cols; m++) I.push(idx + m, idx + (m + 1) % cols, idx + cols); }
      }
      const tr = S.terraceRos;
      if (k.polyp > .001 && tr) for (let j = 0; j < tr; j++) {
        if (S.terraceKeep != null && rand(key + j) < 1 - S.terraceKeep) continue;
        const a = 2.39996 * j + angle + .034 * sin(j * 91), t = .578 + Math.acos(Math.sqrt((j + .5) / tr)) * .803 / PI;
        const { p } = plate(a, t), size = Math.min(W * .096, k.polyp * .46) * (.27 + .91 * rand(key + j) ** 1.5);
        const axis = D.clone().addScaledVector(X, .24 * cos(a)).addScaledVector(Y, .38 * sin(a)).normalize();
        const local = plate(a + .015, t).p.sub(p).cross(plate(a, t + .008).p.sub(p)).normalize();
        if (local.dot(D) < 0) local.negate();
        axis.lerp(local, .54).normalize();
        rosette(p, axis, size, pink, key + j, true);
      }
      continue;
    }
    const mantle = u => end.clone().addScaledVector(baseSide, k.width * 1.17 * u).addScaledVector(mainAxis, k.relief * (1.17 - .52 * u * u + .048 * cos(9 * u + angle))).addScaledVector(rear, k.width * .15 * sin(4 * u + angle));
    const mantleR = u => (.042 + .119 * k.width + .38 * k.polyp) * (.48 + .92 * fullness) * (1 - .28 * u * u + .135 * cos(13 * u + angle) + .064 * sin(24 * u));
    if (fullness && !shared) {
      const n = Math.min(128, Math.ceil((k.width * 2.6 + k.relief * 1.44) / (.57 * mantleR(.9))));
      for (let j = 0; j <= n; j++) {
        const u = j * 2 / n - 1, r = mantleR(u);
        caps.push({ p: mantle(u), r, c: tip, key, stretch: .91 });
        for (const sign of [-1, 1]) {
          const lip = mantle(u).addScaledVector(rear, sign * r * (.88 + .23 * sin(7 * u + sign))).addScaledVector(mainAxis, r * (.27 * cos(10 * u + sign) - .19));
          caps.push({ p: lip, r: r * (.74 + .13 * cos(19 * u + angle + sign)), c: tip, key, stretch: .92 });
        }
        if (S.mantlePolyps && k.polyp > .001) for (let l = 0; l < 3; l++) {
          const a = (l + rand(key + j * 13 + l) * .64) * 2.09;
          const p = mantle(u).addScaledVector(mainAxis, r * 1.04 * cos(a)).addScaledVector(rear, r * 1.25 * sin(a));
          caps.push({ p, r: r * (.22 + .31 * rand(key + j * 37 + l)) * Math.min(1, k.polyp * 11), c: tip, key, stretch: 1 });
        }
      }
    }
    const fans = membranes ? 3 : [4, 3, 6, 3, 3, 3, 2, 4, 3, 4, 4][k.id - 1];
    for (let f = 0; f < fans; f++) {
      const off = f === 0 ? 0 : ((f % 2 ? 1 : -1) * (.32 + .45 * rand(key + 1300 + f)));
      const spin = f * 2.4;
      const source = f ? spine.getPoint(.35 + .29 * rand(key + 50 + f)) : end;
      const axis = mainAxis.clone().addScaledVector(baseSide, off).add(V(0, 0, .49 * sin(spin))).normalize();
      const sector = phase + (i - 1) * tau / Math.max(1, k.leaders - 1);
      const destination = (u, n) => {
        const inner = !i && k.leaders > 1;
        const a = inner || k.leaders === 1 ? phase + tau * (f + .5 + .48 * u) / fans : -sector + (u * .88 + off * .27) * PI / Math.max(2, k.leaders - 1);
        const s = inner ? .12 + .27 * rand(n + 31) : k.leaders === 1 ? .18 + .68 * rand(n + 31) : .47 + .4 * ((f + .48 + .4 * (rand(n + 31) - .5)) / fans);
        return crownPoint(s, a, -.30 * Math.sqrt(1 - s * s));
      };
      const start = f && shared ? end.clone().lerp(destination(0, key + f), k.id === 8 ? .125 : .31) : f ? end.clone().addScaledVector(baseSide, k.width * off * .89).addScaledVector(mainAxis, (rand(key + f) * .7 - .41) * k.relief).add(V(0, 0, k.width * .56 * sin(spin))) : end;
      if (f) {
        const hinge = source.clone().lerp(end, .73).lerp(start, .08);
        if (k.id === 8 && shared) hinge.lerp(start, .13);
        sweep(source, start, hinge, endR * (k.id === 8 ? .68 : 1.31), endR * (k.id === 8 ? .394 : .44), mid, tone, 0, key + f, S.fanSweep[0], S.fanSweep[1], k.flute);
      }
      const side = V().crossVectors(axis, V(0, 0, 1)).normalize(), back = V().crossVectors(axis, side);
      const D = Math.max(2, Math.min(k.depth, Math.floor(Math.log2(2400 / k.leaders / fans)) + 1) - S.depthCut - (f ? 1 : 0));
      const leaves = [];
      const baseChain = !membranes ? [] : f ? [{ curve: new T.QuadraticBezierCurve3(source, source.clone().lerp(end, .73).lerp(start, .08), start), steps: 56, radius: t => endR * (1.31 - .87 * t), c: mid, d: tone }] : [{ curve: path, steps: 156, radius: rr, c: root, d: tone }];
      function grow(p, lo, hi, level, branch, r, c, incoming, chain, primary) {
        const u = (lo + hi) * .5, t = (level + 1) / D, n = key + branch * 11 + f * 3091;
        const arc = 1 - .55 * u * u + .058 * cos(12 * u);
        const v = f ? u * .43 + Math.sign(off) * .51 : u;
        const dest = shared ? destination(u, n) : fullness ? mantle(v).addScaledVector(rear, mantleR(v) * (.93 * sin(spin) + .38 * (rand(n) - .5))) : start.clone().addScaledVector(side, k.width * u * (f ? .69 : 1.04) * (.85 + .22 * rand(n)))
          .addScaledVector(axis, k.relief * (f ? .84 : 1.23) * (arc + .18 * (rand(n + 1) - .5)))
          .addScaledVector(back, k.width * (.21 * sin(u * 5) + (.28 + .52 * (k.id === 9 || k.id === 6)) * (rand(n + 2) - .5)));
        const q = p.clone().lerp(dest, Math.min(1, (shared ? .95 : fullness ? .83 : 1.38) / (D - level)));
        if (k.id === 8 && shared && level < D - 1) { const arch = sin(t * PI); q.y -= arch * H * .018; q.addScaledVector(side, arch * k.width * u * .034); }
        if (level === D - 1) q.copy(dest);
        const control = p.clone().lerp(q, .42).addScaledVector(axis, .049 * k.relief).addScaledVector(side, (rand(n + 4) - .5) * .045);
        const last = level === D - 1, rad = last ? (finger ? .031 : Math.max(.004, r * .52)) : r * (finger ? .78 : k.id === 8 && shared ? .754 : .69);
        const color = tone.clone().lerp(tip, Math.pow(t, 1.52));
        if (shared || membranes) { const dir = q.clone().sub(p).normalize(); control.copy(p).addScaledVector(incoming.clone().lerp(dir, .28).normalize(), p.distanceTo(q) * .48); }
        if (membranes && k.frills) chain.push({ curve: new T.QuadraticBezierCurve3(p, control, q), steps: 18, radius: t => r * (1 - t) + rad * t, c, d: color });
        const nextDir = q.clone().sub(control).normalize();
        const from = p.clone().addScaledVector(control.clone().sub(p).normalize(), -r * .64);
        if (k.id === 8 && shared && primary && !f) {
          /* continue the original wood rings along each leader through its last fork */
          const segment = new T.QuadraticBezierCurve3(p, control, q), steps = S.ringSteps;
          for (let j = 1; j <= steps; j++) {
            const t = j / steps, centre = segment.getPoint(t), d = segment.getTangent(t);
            const b = V().crossVectors(d, normal).normalize();
            normal = V().crossVectors(b, d).normalize();
            const idx = P.length / 3, rr2 = r + (rad - r) * t;
            for (let m = 0; m < sides; m++) {
              const a = tau * m / sides, theta = a + .66 + .11 * sin(8 + 2 * a) + .04 * sin(17 + 4 * a);
              const fold = .67 * sin(7 * a) + .25 * sin(15 * a + 4) + .22 * cos(4 * a + 2) + .14 * sin(23 * a + 3);
              const w = rr2 * (1 + k.flute * .24 * fold);
              vertex(centre.clone().addScaledVector(normal, w * cos(theta)).addScaledVector(b, w * sin(theta)), c.clone().lerp(color, t), m / sides, t, 0, rand(key), rr2, .84 + fold * .2);
              const next = (m + 1) % sides;
              I.push(rimIndex + m, rimIndex + next, idx + m, rimIndex + next, idx + next, idx + m);
            }
            rimIndex = idx;
          }
        } else { const [st, sd] = S.branch(level); sweep(from, q, control, r * (k.id === 8 ? .957 : .91), rad * (k.id === 8 ? .91 : 1), c, color, level < 2 ? 0 : 1, n, st, sd, level < 2 ? k.flute * .65 : .14); }
        if (S.forkBeads && level < 3 && k.id !== 8) bead(p, r * 1.045, c, n);
        if (S.twigs && level <= 2 && k.id !== 8) {
          const path = new T.QuadraticBezierCurve3(p, control, q);
          const num = level === 0 ? 8 : 3;
          for (let j = 0; j < num; j++) {
            const a = j * tau / num, dir = side.clone().multiplyScalar(cos(a)).addScaledVector(back, sin(a));
            const size = r * (.052 + .11 * rand(n + j));
            for (let l = 0; l <= 14; l++) {
              const t = l / 14, pt = path.getPoint(t), D = path.getTangent(t);
              const b = V().crossVectors(D, dir).normalize(), side2 = V().crossVectors(b, D);
              pt.addScaledVector(side2, Math.min(1, 8 * t) * (1 - .38 * t) * r);
              const id = P.length / 3;
              for (let z = 0; z < 5; z++) vertex(pt.clone().addScaledVector(side2, cos(z * tau / 5) * size * (1.1 - t)).addScaledVector(b, sin(z * tau / 5) * size * (1.1 - t)), c.clone().lerp(color, t), z / 5, t, 1, rand(n + j), size, .96);
              if (l) join(id - 5, 5);
            }
          }
        }
        if (shared && k.id === 8 && S.bridgeFans && level === Math.max(0, D - 4) && k.bridges > 0) {
          /* a short common stem divides twice before meeting the canopy; sister twigs share an arch, avoiding long straight spokes */
          const fanCount = Math.round(k.bridges * S.bridgeFans);
          for (let j = 0; j < fanCount; j++) {
            const sign = j ? -1 : 1, code = n + 77 * j;
            const center = u + sign * (.05 + .095 * rand(code));
            const target = destination(center, code);
            const d = p.distanceTo(target);
            const hub = p.clone().lerp(target, .37).addScaledVector(side, sign * d * .055);
            hub.y -= .055 * d;
            const ctrl = p.clone().addScaledVector(incoming, d * .18);
            const r0 = rad * .69;
            sweep(p, hub, ctrl, r0, r0 * .67, color, color, 2, code, 4, 5);
            const along = hub.clone().sub(ctrl).normalize();
            for (const direction of [-1, 1]) {
              const spread = center + direction * .10;
              const leaf = destination(spread, code + direction * 3);
              const elbow = hub.clone().lerp(leaf, .43).addScaledVector(side, direction * d * .039);
              const hinge = hub.clone().addScaledVector(along, d * .15);
              sweep(hub, elbow, hinge, r0 * .57, r0 * .36, color, tip, 2, code, 3, 4);
              const tangent = elbow.clone().sub(hinge).normalize();
              for (const fork of S.bridgeForks) {
                const endPt = destination(spread + fork * .044, code + direction * 3 + fork);
                const h = elbow.clone().addScaledVector(tangent, .42 * elbow.distanceTo(endPt));
                h.y -= d * .035;
                sweep(elbow, endPt, h, r0 * .31, r0 * .11, tip, tip, 2, code, 3, 3);
              }
            }
          }
        }
        if (last) {
          if (membranes && k.frills) fins(chain, primary ? (f ? Math.ceil(k.frills / 3) : k.frills) : 1, n, primary);
          leaves.push({ q, color, rad, n });
          if (shared) ends.push({ from: p.toArray(), to: q.toArray() });
          if (!shared && !fullness && k.polyp > .001) {
            const size = Math.max(rad * 1.16, k.polyp * (f ? .90 : 1.08) * (.62 + rand(n + 8) * .69) * S.budScale);
            bud(q, size * .73, color, n, finger ? 1.52 : 1);
            if (S.tipCups && k.polyp > .04 && !finger) {
              const dir = q.clone().sub(p).normalize().lerp(axis, .49).normalize();
              cup(q, dir, size * (.71 + .45 * rand(n + 101)), color, n, rand(n + 88) < .23);
              const front = back.clone().multiplyScalar(-1).lerp(dir, .25 + .41 * rand(n + 52)).addScaledVector(side, rand(n + 53) - .5).normalize();
              cup(q, front, size * (.53 + .32 * rand(n + 89)), color, n + 9, rand(n + 90) < .32);
              if (rand(n + 13) < .82) cup(q, dir.clone().addScaledVector(side, 1.3).normalize(), size * .79, color, n + 1, false);
            }
            if (S.tipBuds && !f && k.polyp > .06 && !finger) for (let j = 0; j < 4; j++) {
              const v = point(j * 2.4, size * .73, size * (.21 + .53 * rand(n + j)));
              bud(q.clone().add(v), size * .42, color.clone().lerp(new T.Color(0xffe6ca), .12 * rand(n + j)), n + j);
            }
          }
          return;
        }
        const splitAt = lo + (hi - lo) * (.38 + .24 * rand(n + 5));
        grow(q, lo, splitAt, level + 1, branch * 2, rad, color, nextDir, chain, primary);
        grow(q, splitAt, hi, level + 1, branch * 2 + 1, rad, color, nextDir, [], false);
      }
      grow(start, -1, 1, 0, 1, f ? endR * .44 : endR, tone, f ? start.clone().sub(source.clone().lerp(end, .73)).normalize() : spine.getTangent(1), baseChain, true);
      for (let j = 1; j < (S.noBridges ? 0 : leaves.length); j++) {
        const a = leaves[j - 1], b = leaves[j];
        if (rand(b.n + 9) < k.bridges && a.q.distanceTo(b.q) < k.width * .51) sweep(a.q, b.q, a.q.clone().lerp(b.q, .5).addScaledVector(axis, .038), a.rad * .79, b.rad * .79, tip, tip, 2, b.n, ...(S.name === 'hero' || S.name === 'L1' || S.name === 'L2' ? [3, 4] : S.name === 'near' ? [2, 3] : [1, 3]));
      }
      if (due()) { yield; resume(); }
    }
    if (due()) { yield; resume(); }
  }
  if (k.id === 1 || k.id === 8 && !shared) for (let j = 1; j < stems.length; j++) {
    const at = s => s.spine.getPoint(.71);
    const a = at(stems[j]), b = at(stems[0]);
    sweep(a, b, a.clone().lerp(b, .5).add(V(0, -H * .24, 0)), R * .23, R * .28, mid, mid, 2, j, ...(S.name === 'hero' || S.name === 'L1' || S.name === 'L2' ? [12, 14] : S.name === 'near' ? [8, 10] : S.noBridges ? [2, 4] : [4, 6]), .32);
  }
  yield* fuse(lobes);
  if (due()) { yield; resume(); }
  const capStart = I.length;
  yield* fuse(caps, true);
  if (due()) { yield; resume(); }
  if (k.id === 8 && !shared && k.capDetail === 1 && k.polyp > .001 && S.capRos && I.length > capStart) {
    /* sample only the finished cushion triangles, weighted by exposed area, so every leader can flower without attaching growths to the trunk */
    const end = I.length, weights = new Float64Array((end - capStart) / 3);
    const a = V(), b = V(), c = V(), normal = V();
    function face(index) {
      a.fromArray(P, I[index] * 3);
      b.fromArray(P, I[index + 1] * 3).sub(a);
      c.fromArray(P, I[index + 2] * 3).sub(a);
      normal.crossVectors(b, c);
      const area = normal.length() * .5;
      if (area > 0) normal.multiplyScalar(.5 / area);
      return area;
    }
    let total = 0;
    for (let j = capStart; j < end; j += 3) { const area = face(j); total += area * Math.max(0, Math.min(1, (normal.y + .43) * 1.6)); weights[(j - capStart) / 3] = total; }
    const count = Math.min(S.capRos[0], Math.ceil(total * S.capRos[1]));
    const maxSize = Math.min(k.polyp, .091 * k.width);
    for (let j = 0, idx = 0; j < count; j++) {
      const target = (j + rand(92000 + j)) * total / count;
      while (idx + 1 < weights.length && weights[idx] <= target) idx++;
      if (!kept(j, S.capKeep)) continue;
      face(capStart + idx * 3);
      const u = Math.sqrt(rand(94000 + j)), v = rand(96000 + j);
      const size = maxSize * (.28 + 1.06 * rand(781 + j) ** 2.4);
      const anchor = a.clone().addScaledVector(b, u * (1 - v)).addScaledVector(c, u * v);
      anchor.addScaledVector(normal, -size * .025);
      rosette(anchor, normal, size, tip, 4481 + j, false);
      if (due()) { yield; resume(); }
    }
  }
  /* bake visibility from five directions: compact depth grids, no GPU passes */
  if (S.ao) {
    const count = P.length / 3, dim = S.ao, dGrid = new Float32Array(dim * dim), shade = new Float32Array(count);
    let rad = .01;
    for (let i = 0; i < P.length; i++) rad = Math.max(rad, Math.abs(P[i]));
    const scale = (dim * .48) / rad;
    for (const dir of [V(-1, 1, .4), V(.3, .8, -1), V(1, .48, .53), V(0, 1, .02), V(-.35, .2, 1)]) {
      dir.normalize();
      const side = V().crossVectors(dir, V(0, 0, 1)).normalize(), up = V().crossVectors(side, dir);
      dGrid.fill(-Infinity);
      for (let pass = 0; pass < 2; pass++) for (let j = 0; j < count; j++) {
        if ((j & 4095) === 0 && due()) { yield; resume(); }
        const x = P[j * 3], y = P[j * 3 + 1] - H * .5, z = P[j * 3 + 2];
        const u = (dim * .5 + scale * (x * side.x + y * side.y + z * side.z)) | 0;
        const v = (dim * .5 + scale * (x * up.x + y * up.y + z * up.z)) | 0;
        if (u < 1 || v < 1 || u >= dim - 1 || v >= dim - 1) continue;
        const d = x * dir.x + y * dir.y + z * dir.z, h = u + dim * v;
        if (!pass) dGrid[h] = Math.max(d, dGrid[h]);
        else for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const gap = dGrid[h + a * dim + b] - d; if (gap > .88 / scale) shade[j] += (1 - Math.exp(-gap * 10)) * (dir.x < -.6 ? 2 : 1); }
      }
    if (due()) { yield; resume(); }
    }
    const gain = .014;
    for (let j = 0; j < count; j++) { const factor = Math.max(.27, 1 - gain * shade[j]); A[j * 4] *= factor; for (let i = 0; i < 3; i++) C[3 * j + i] *= factor; }
  }
  if (due()) { yield; resume(); }
  /* seed joins the four scalars (5 floats a vertex, one buffer): with it on its own an instanced, coloured copy was at the 8 buffers a draw may bind */
  const nv = P.length / 3, S5 = new Float32Array(nv * 5), buf = new T.InterleavedBuffer(S5, 5); for (let j = 0; j < nv; j++) { S5[j * 5] = A[j * 4]; S5[j * 5 + 1] = A[j * 4 + 1]; S5[j * 5 + 2] = A[j * 4 + 2]; S5[j * 5 + 3] = A[j * 4 + 3]; S5[j * 5 + 4] = Sd[j]; if ((j & 65535) === 65535 && due()) { yield; resume(); } }
  yield; resume();
  const g = new T.BufferGeometry();
  for (const [name, data, size] of [['position', P, 3], ['color', C, 3], ['uv', UV, 2], ['seed', null, 1], ['curvature', K, 1]]) { if (!data) { g.setAttribute(name, new T.InterleavedBufferAttribute(buf, 1, 4)); continue; } g.setAttribute(name, new T.Float32BufferAttribute(data, size)); yield; resume(); }   /* the hero's copies one a step (a 54 ms step on a busy PC) */
  ['occlusion', 'curveu', 'partId', 'thick'].forEach((a, i) => g.setAttribute(a, new T.InterleavedBufferAttribute(buf, 1, i)));
  yield; resume();
  g.setIndex(I); yield; resume(); g.computeVertexNormals(); yield; resume(); g.computeBoundingBox(); const ground = g.boundingBox.min.y; yield; resume(); g.translate(0, -ground, 0); g.computeBoundingSphere();   /* the bounds and the drop to the ground in their own step (the last steps read 34 to 62 ms on a busy PC); translate recomputes the box, the sphere after it: the same values as before */
  if (shared) g.userData.crown = { firstFace, crownCount, ends, offset: -ground };
  return g;
}

/** the shared horizontal bark offset at elevation y (template.html bend): the same at every height across intersecting sweeps, faded in above the foot and out below the crown */
export function barkBend(y, amount, height) {
  const h = y / height, ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const mask = ss(.01, .14, h) * (1 - ss(.42, .79, h)), k = mask * (Math.min(amount, 1.6) + .40 * Math.max(0, amount - 1.6)) * Math.min(1, height * .4);
  const sx = Math.sin(8.7 * y + .21), sz = Math.sin(6.6 * y + 1.97), fx = Math.sin(21.3 * y + sx * 1.35), fz = Math.sin(25.9 * y + sz * 1.35);
  return [k * (.018 * sx + .007 * fx), k * (.018 * sz + .007 * fz)];
}
/** the largest per-axis bark offset (barkAmount at its maximum 4): (1.6 + 0.4 x 2.4) x 0.025 = 0.064 m; the radial pad is 0.091 m (START-HERE) */
export const BARK_PAD = 0.091;
/** bakes the bark at `amount` into positions and normals (the template's normal correction: N.y -= dot(N.xz, slope)), then renormalises */
export function bakeBark(g, amount, height) { const it = bakeBarkSteps(g, amount, height); let r = it.next(); while (!r.done) r = it.next(); return g; }
/* the bark bake as steps of 16k vertices (the hero's whole bake in one step was among the last long page steps of guardSteps) */
export function* bakeBarkSteps(g, amount, height) {
  if (!(amount > 0)) return g;
  const P = g.attributes.position, N = g.attributes.normal, n = P.count;
  for (let i = 0; i < n; i++) {
    if (i > 0 && (i & 16383) === 0) yield;
    const y = P.getY(i); if (y >= .79 * height) continue;
    const [dx, dz] = barkBend(y, amount, height), a = barkBend(y + .001, amount, height), b = barkBend(y - .001, amount, height);
    P.setXYZ(i, P.getX(i) + dx, y, P.getZ(i) + dz);
    const nx = N.getX(i), nz = N.getZ(i), ny = N.getY(i) - (nx * (a[0] - b[0]) * 500 + nz * (a[1] - b[1]) * 500), l = Math.hypot(nx, ny, nz) || 1;
    N.setXYZ(i, nx / l, ny / l, nz / l);
  }
  P.needsUpdate = N.needsUpdate = true; return g;
}

/*
 * the live bark slider moves the stage copy by up to 0.064 m per axis from the baked one (its shadow too: three's shadow pass draws the same positionNode). The pad lives in this
 * geometry's own bound methods, so a consumer that recomputes the bounds keeps it; a clone copies the padded values
 */
export function padBounds(g) {
  const P = Object.getPrototypeOf(g);
  g.computeBoundingBox = function () { P.computeBoundingBox.call(this); const b = this.boundingBox; b.min.x -= BARK_PAD; b.max.x += BARK_PAD; b.min.z -= BARK_PAD; b.max.z += BARK_PAD; };
  g.computeBoundingSphere = function () { P.computeBoundingSphere.call(this); this.boundingSphere.radius += BARK_PAD; };
  g.computeBoundingBox(); g.computeBoundingSphere(); return g;
}
const GUARD_STEPS = 6, OVER = new Error('coral studio: a probe over its cap'), SLICE_MS = 12;   /* a page step's work before it yields (rawCoralSteps) */
const tri = (g) => g.index.count / 3;
/*
 * one level with the bark baked and the budget guard. Over its cap, a level is rebuilt coarser: q shrinks by the measured overshoot (triangles go as q squared), so one or two rebuilds
 * land it (the hero falls to near's spec at full scale). The cap is a promise: past the steps the next coarser levels are tried, then the floor (low without the
 * twig bridges), and as a last resort the trailing triangles are dropped, so no seed, slider or save ever exceeds it. userData.guard says which path ran.
 * Main-thread time (finding 7): the probes after an overshoot skip the occlusion bake (it never changes the count) and the one that fits is baked once more; the steps are a generator, so
 * coralStudioGeometryAsync yields between them and no single task is longer than one build (worst 0.94 s, the 778k legacy hero probe at every slider's max), where the sync call ran 2.6 s
 */
export function* guardSteps(T, K, level, o = {}) {
  const k = clampKnobs(K), cap = CAPS[level] ?? Infinity;
  const specAt = (q) => level === 'hero' && q < 1 ? { ...ourSpec('near', k, Math.min(1.6, 2.2 * q)), name: 'hero', rosArms: true, rosCard: 0, keep: null, capKeep: null, ao: 256 } : levelSpec(level, k, q);
  /* a probe: no occlusion after the first, and it stops early once its vertices pass the cap (Vault and Rose carry 0.5 to 0.7 vertices a triangle, so that is 1.4 to 2 times over) */
  function* tryBuild(sp, ao) { try { return yield* rawCoralSteps(T, k, { ...sp, ...(ao ? {} : { ao: 0 }), maxVerts: Number.isFinite(cap) ? cap : 0 }); } catch (e) { if (e === OVER) return null; throw e; } };
  let q = 1, spec = specAt(q), g = yield* tryBuild(spec, true), steps = 0, guard = 0, probed = false;
  const est = () => (g ? tri(g) : 2 * cap); function* next(sp) { g?.dispose(); spec = sp; probed = true; g = yield* tryBuild(sp, false); }
  while (est() > cap && steps < GUARD_STEPS) {
    /* from there each step reads its own family's overshoot */
    q = level === 'hero' && q === 1 ? 1.6 / 2.2 : q * Math.max(0.35, Math.min(0.9, Math.sqrt(cap / est()) * 0.94)); steps++; yield;
    yield* next(specAt(q)); guard = steps;
  }
  if (est() > cap) for (const lower of LEVELS.slice(LEVELS.indexOf(level) + 1)) { yield; yield* next(levelSpec(lower, k, q)); guard = 'level ' + lower; if (est() <= cap) break; }
  if (est() > cap) { yield; g?.dispose(); spec = { ...levelSpec('low', k, q), noBridges: true }; g = yield* rawCoralSteps(T, k, spec); probed = false; guard = 'floor'; }   /* the floor: the low silhouette without the twig bridges and with the coarsest trunk bridges (eight separate cushions at every max) */
  if (probed && spec.ao) { yield; g.dispose(); g = yield* rawCoralSteps(T, k, spec); }   /* the probe that fits, with its occlusion */
  if (tri(g) > cap) { g.setIndex(Array.from(g.index.array.subarray(0, Math.floor(cap) * 3))); guard = 'trimmed'; }
  yield; if (o.bark !== false) yield* bakeBarkSteps(g, +(K.barkAmount ?? 0), k.height);
  yield; padBounds(g);
  g.userData.tris = g.index.count / 3; g.userData.level = level; g.userData.guard = guard; g.userData.q = q; g.userData.cap = cap;
  return g;
}
export function coralStudioGeometry(T, K = {}, level = 'hero', o = {}) { const it = guardSteps(T, K, level, o); let r = it.next(); while (!r.done) r = it.next(); return r.value; }
/** the same geometry, yielding to the page between the guard's builds (the playground stage's hero) */
export async function coralStudioGeometryAsync(T, K = {}, level = 'hero', o = {}) {
  const it = guardSteps(T, K, level, o); let r = it.next();
  while (!r.done) { if (o.signal?.aborted) { it.return(); throw Object.assign(new Error('aborted'), { name: 'AbortError' }); } await new Promise((res) => setTimeout(res, 0)); r = it.next(); }
  return r.value;
}
