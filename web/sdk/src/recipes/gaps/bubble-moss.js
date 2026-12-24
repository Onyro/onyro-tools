// Gap recipe 2: BUBBLE MOSS: clusters of small spheres heaped in mounds over the ground and around the feet of objects. Pure instancing: one icosphere, one instance per bubble (position + radius + a colour coordinate), ONE draw call and ONE shader for every mound of every preset; the colour is a gradient up the mound, the bubbles are shaded smooth (the normal is the unit position, so a 20-triangle sphere reads round), the pearl look adds a thin-film sheen. No simulation: it grows in by a stagger (uGrow). Placement: a mound is a heap of height `height` and radius `radius`, or a ring round a host of radius `hostRadius` (the heap rises toward the object: `skirt`).
import { N, I, C, E, makeGap, mulberry, hashSeed, TAU, v3, clamp } from './kit.js';

export const schema = {
  radius:    N(1.6, 0.2, 10, 'radius of a mound (or the width of the ring round a host)', 'shape', { unit: 'm', vary: 0.35 }),
  height:    N(0.5, 0.04, 4, 'height of the heap at its middle', 'shape', { unit: 'm', vary: 0.35 }),
  bubble:    N(0.045, 0.012, 0.25, 'mean bubble radius', 'shape', { unit: 'm', vary: 0.35 }),
  bubbleVar: N(0.45, 0, 0.9, 'relative spread of bubble sizes', 'shape'),
  density:   N(1, 0.3, 2.4, 'how tightly the bubbles pack', 'shape', { vary: 0.2 }),
  layers:    I(2, 1, 3, 'stacked layers: smaller bubbles sit in the gaps of the larger ones', 'shape', { vary: 0 }),
  lumps:     I(3, 1, 9, 'sub-mounds in a mound', 'shape', { vary: 0.3 }),
  skirt:     N(0.7, 0, 1, 'how far the heap rises toward a host it grows round', 'shape'),
  detail:    E('full', ['full', 'light'], "'light' = a 20-triangle sphere (far mounds, phones)", 'detail', { vary: 0 }),
  colorBase: C('#1d4a1a', 'colour at the foot of the heap'),
  colorMid:  C('#5fa832', 'colour on the flanks'),
  colorTop:  C('#d4ee86', 'colour at the crest'),
  pearl:     N(0, 0, 1, 'pearl sheen: a thin film that changes hue with the angle', 'light', { vary: 0.2 }),
  sheen:     N(0.5, 0, 1.5, 'wet glint on every bubble', 'light'),
  glow:      N(0.08, 0, 1.5, 'a little light from inside', 'light'),
};
const TIER_CAP = { phone: 6000, desktop: 36000, high: 80000 };

const hsh = (a, b = 0) => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const vn1 = (x, k) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return (hsh(i, k) * (1 - u) + hsh(i + 1, k) * u) * 2 - 1; };
/** the bubbles of one mound: [{ x, y, z, r, t, rnd }] (t = the colour coordinate 0 foot .. 1 crest), by rng. hostR > 0: a ring round an object of that radius. */
export function moundBubbles(P, rng, o = {}) {
  const R = (o.radius ?? P.radius) * (o.scale ?? 1), H = (o.height ?? P.height) * (o.scale ?? 1), br = P.bubble * (o.bubbleScale ?? 1), hostR = o.hostRadius ?? 0, lumps = [];
  for (let i = 0; i < P.lumps; i++) { const a = rng() * TAU, d = Math.sqrt(rng()) * R * 0.55; lumps.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, s: 0.25 + 0.3 * rng(), a: 0.5 + 0.5 * rng() }); }
  const out = [], ph1 = rng() * 40, ph2 = rng() * 40, an = (x, z) => { const a = Math.atan2(z, x); return clamp(0.8 + 0.3 * vn1(a * 1.9 + ph1, 3) + 0.16 * vn1(a * 5.3 + ph2, 8), 0.4, 1.3); };   // the outline wanders: a mound is never a ring or a disc
  const env = (x, z) => { const d = Math.hypot(x, z), Rl = R * an(x, z); if (hostR > 0) { if (d < hostR * 0.98 || d > hostR + Rl) return 0; const u = (d - hostR) / Rl; return Math.pow(1 - u, 1.1 + (1 - P.skirt) * 2) * (0.9 + 0.1 * Math.min(u * 6, 1)); } const u = d / Rl; return u >= 1 ? 0 : Math.pow(1 - u * u, 1.5); };
  const field = (x, z) => { let l = 0; for (const b of lumps) l += b.a * Math.exp(-((x - b.x) ** 2 + (z - b.z) ** 2) / (2 * (b.s * R) ** 2)); return H * env(x, z) * (0.62 + 0.38 * Math.min(1, l)); };
  const R1 = hostR + R * 1.25, area = hostR > 0 ? Math.PI * (R1 * R1 - hostR * hostR) : Math.PI * R * R * 1.1;
  for (let l = 0; l < P.layers; l++) {
    const rl = br * Math.pow(0.6, l), n = Math.min(o.cap ?? 60000, Math.round(area / (Math.PI * rl * rl) * 0.55 * P.density * (l === 0 ? 1 : 0.7)));
    for (let i = 0; i < n; i++) {
      const a = rng() * TAU, d = hostR > 0 ? hostR + Math.sqrt(rng()) * R * 1.25 : Math.sqrt(rng()) * R * 1.2, x = Math.cos(a) * d, z = Math.sin(a) * d, e = env(x, z);
      if (e <= 0.004 || rng() > Math.min(1, e * 4 + 0.1)) continue;
      const r = rl * (1 + P.bubbleVar * (rng() * 2 - 1)) * (0.45 + 0.55 * Math.min(1, e * 3)), h = field(x, z) + (l === 0 ? 0 : br * 0.7 * (1 + 0.3 * rng()));
      out.push({ x, y: h + r * 0.5, z, r, t: clamp(h / Math.max(H, 1e-3) * 0.85 + 0.15 * rng(), 0, 1), rnd: rng() });
    }
  }
  return out;
}

export function create(env, o = {}) {
  const { THREE, TSL } = env, P = bubbleMoss.validate(o.params ?? {}), tier = o.tier ?? 'desktop', cap = TIER_CAP[tier] ?? TIER_CAP.desktop, placements = o.placements?.length ? o.placements : [{ x: 0, y: 0, z: 0 }], items = [], moundInfo = [];
  const per = Math.floor(cap / placements.length);
  placements.forEach((pl, i) => {
    const rng = mulberry(hashSeed(String(pl.id ?? i), o.seed ?? 1)), bs = moundBubbles(P, rng, { radius: pl.radius, height: pl.height, scale: pl.scale, hostRadius: pl.hostRadius, cap: per, bubbleScale: pl.bubbleScale });
    const off = items.length; for (const b of bs) items.push({ ...b, x: b.x + (pl.x ?? 0), y: b.y + (pl.y ?? 0), z: b.z + (pl.z ?? 0), m: i });
    moundInfo.push({ pl, first: off, count: bs.length, R: (pl.radius ?? P.radius) * (pl.scale ?? 1), H: (pl.height ?? P.height) * (pl.scale ?? 1) });
  });
  const N0 = items.length, ico = new THREE.IcosahedronGeometry(1, P.detail === 'light' ? 0 : 1), geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', ico.attributes.position); geo.setAttribute('normal', ico.attributes.normal); geo.instanceCount = N0;
  const ip = new Float32Array(Math.max(N0, 1) * 4), ic = new Float32Array(Math.max(N0, 1) * 4);
  items.forEach((b, k) => { ip.set([b.x, b.y, b.z, b.r], k * 4); ic.set([b.t, b.rnd, b.m, 0], k * 4); });
  geo.setAttribute('iPos', new THREE.InstancedBufferAttribute(ip, 4)); geo.setAttribute('iCol', new THREE.InstancedBufferAttribute(ic, 4));
  const { Fn, uniform, attribute, float, vec3, mix, pow, normalize, dot, abs, clamp: tc, cos, positionGeometry, normalLocal, varyingProperty, transformNormalToView, positionView, normalViewGeometry: normalView, smoothstep } = TSL;
  const col = (h) => new THREE.Color(h), U = { a: uniform(col(P.colorBase)), b: uniform(col(P.colorMid)), c: uniform(col(P.colorTop)), pearl: uniform(P.pearl), sheen: uniform(P.sheen), glow: uniform(P.glow), grow: uniform(1) };
  const vN = varyingProperty('vec3', 'bmN'), vT = varyingProperty('float', 'bmT'), vR = varyingProperty('float', 'bmR');
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.32, metalness: 0 });
  mat.positionNode = Fn(() => {
    const ip4 = attribute('iPos', 'vec4'), ic4 = attribute('iCol', 'vec4'), g = smoothstep(ic4.y.mul(0.6), ic4.y.mul(0.6).add(0.4), U.grow);
    vN.assign(normalize(normalLocal)); vT.assign(ic4.x); vR.assign(ic4.y);
    return ip4.xyz.add(positionGeometry.mul(ip4.w).mul(g));
  })();
  mat.normalNode = transformNormalToView(normalize(vN));
  const ndv = abs(dot(normalize(normalView), normalize(positionView.negate()))), fres = pow(float(1).sub(ndv), 2.5), tt = vT, body = mix(mix(vec3(U.a), vec3(U.b), smoothstep(0.0, 0.55, tt)), vec3(U.c), smoothstep(0.5, 1.0, tt));
  const film = vec3(0.5, 0.5, 0.5).add(cos(vec3(0, 2.1, 4.2).add(ndv.mul(5.5)).add(vR.mul(6))).mul(0.5));
  mat.colorNode = mix(body, vec3(0.92, 0.9, 0.86), U.pearl.mul(0.55)).mul(float(0.86).add(vR.mul(0.28)));
  mat.emissiveNode = film.mul(fres).mul(U.pearl).mul(0.7).add(body.mul(U.glow)).add(vec3(1, 1, 0.95).mul(pow(fres, 3)).mul(U.sheen).mul(0.18));
  mat.roughnessNode = mix(float(0.42), float(0.16), tc(U.sheen, 0, 1));
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.name = 'gap-bubble-moss'; const group = new THREE.Group(); group.add(mesh);
  // sockets from the mounds: top = the crest, rim = the edge, along = bubbles on the flanks, base = the middle on the ground
  const sockets = (kind, opts = {}) => {
    const rng = mulberry(hashSeed('bm-sockets:' + kind, opts.seed ?? 1)), out = [];
    moundInfo.forEach((m, mi) => {
      const pl = m.pl, cx = pl.x ?? 0, cy = pl.y ?? 0, cz = pl.z ?? 0;
      if (kind === 'top') out.push({ p: [cx, cy + m.H, cz], up: [0, 1, 0], scale: m.R * 0.5, rank: 0, host: mi });
      else if (kind === 'base') out.push({ p: [cx, cy, cz], up: [0, 1, 0], scale: m.R, rank: 0, host: mi });
      else if (kind === 'rim') { const k = Math.max(6, Math.round(m.R * 3)); for (let i = 0; i < k; i++) { const a = i / k * TAU; out.push({ p: [cx + Math.cos(a) * m.R * 0.95, cy + 0.02, cz + Math.sin(a) * m.R * 0.95], up: [0, 1, 0], n: [Math.cos(a), 0, Math.sin(a)], scale: P.bubble * 3, rank: rng(), host: mi }); } }
      else { const k = Math.min(m.count, 40); for (let i = 0; i < k; i++) { const b = items[m.first + Math.floor(rng() * m.count)]; if (b) out.push({ p: [b.x, b.y + b.r, b.z], up: [0, 1, 0], scale: b.r, rank: rng(), host: mi }); } }
    });
    return out;
  };
  const f = { group, count: moundInfo.length, bubbles: N0, tris: N0 * (P.detail === 'light' ? 20 : 80), sockets, update() {}, step() {}, setOffset() {},
    grow(on, dur = 1.6, now = 0) { f._g = { on, t0: now, dur }; if (!f._t) U.grow.value = on ? 0 : 1; },
    dispose() { geo.dispose(); mat.dispose(); ico.dispose(); group.removeFromParent(); }, params: P, uniforms: U, material: mat };
  const upd = (camera, now) => { const g = f._g; if (!g) return; const k = clamp((now - g.t0) / Math.max(g.dur, 0.01), 0, 1); U.grow.value = g.on ? k : 1 - k; if (k >= 1) f._g = null; };
  f.update = upd; f.setParams = (patch) => { for (const [k, v] of Object.entries(patch)) { if (k === 'colorBase') U.a.value.set(v); else if (k === 'colorMid') U.b.value.set(v); else if (k === 'colorTop') U.c.value.set(v); else if (U[k]) U[k].value = v; } };
  void v3; return f;
}

const PRESETS = {
  'green-carpet': { label: 'Green bubble carpet', description: 'A skin of small green bubbles in low heaps, dark at the foot and lime at the crest.', tags: ['bubble', 'moss', 'green', 'carpet', 'spheres', 'mounds'], params: {} },
  'pearl-moss': { label: 'Pearl moss', description: 'Pale pearls with a thin-film sheen that shifts hue with the view, heaped round the foot of things.', tags: ['pearl', 'moss', 'pale', 'iridescent', 'bubble'], params: { colorBase: '#8a8272', colorMid: '#d8d0c0', colorTop: '#fbf6ec', pearl: 0.85, sheen: 0.9, bubble: 0.038, glow: 0.04, height: 0.42 } },
  'teal-froth': { label: 'Teal froth', description: 'Tight cold-coloured bubbles heaped deep, like sea foam on the rocks.', tags: ['teal', 'froth', 'foam', 'cold'], params: { colorBase: '#0e3f48', colorMid: '#2a9a96', colorTop: '#c8f2e8', pearl: 0.25, bubble: 0.05, height: 0.7, lumps: 5, glow: 0.12 } },
  'big-pearls': { label: 'Big pearls', description: 'Few large pale bubbles, a scatter of eggs on the ground.', tags: ['big', 'eggs', 'sparse', 'pearls'], params: { bubble: 0.12, density: 0.55, layers: 1, height: 0.3, colorBase: '#b6ab94', colorMid: '#e6dcc6', colorTop: '#fffaf0', pearl: 0.7 } },
  'green-light': { label: 'Green carpet, light', description: 'The cheap variant for far mounds and phones: 20-triangle bubbles, a single layer.', tags: ['light', 'instance', 'far', 'phone'], params: { detail: 'light', layers: 1, bubble: 0.07 } },
};
export const bubbleMoss = makeGap({
  id: 'gap-bubble-moss', label: 'Bubble moss', note: 'Heaps of small spheres over the ground and round the feet of objects.', tags: ['bubble', 'moss', 'pearl', 'spheres', 'froth', 'carpet', 'eggs'], group: 'Moss', roles: ['bubble-moss', 'pearl-moss', 'froth', 'carpet', 'ground-cover', 'mound', 'base-moss'],
  schema, presets: PRESETS, create,
});
export default bubbleMoss;
