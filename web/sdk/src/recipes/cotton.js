// cotton.js: THE COTTON WOOL PUFF, one member for a tree's tips and for a carpet. A cheap mesh, not the ray-marched 'cotton' cloud of light/clouds-puffs.js (that one is for a sky, not thousands of copies). THE SHAPE cottonPuffData(o) 1 to 6 lumpy lobes chained into one puff; each lobe is a low icosphere (the core, 20 or 80 faces) and a shell 1.22 x round it (the fibre shell). Pure data (Node and workers): { pos, nrm, fib (shell 0|1, the lobe's own number), col, idx, tris, width, height }. o.stand: it stands on y = 0 at ONYRO_NATURAL tall (a carpet member); THE LOOK cottonNodes(TSL, i) -> { color, emissive, mask }: one function for every cotton material (R6: one shader per material type, the tree's and the carpet's read the same sums). Lumpy core shaded deep underneath; the shell is cut to ridged fibre lines (alpha test, faded by pixel footprint so far away the shell is gone and nothing shimmers); backlit scatter through the rim. THE CARPET COTTON_ELEMENTS, COTTON_MEMBERS { id: (CM) -> a carpet member } (meshMember with the cut and the scatter added), COTTON_CARPET_PRESETS, cottonFootprint(id, size). garden-carpets.js merges them, so they reach Carpet this object, the carpet brushes and the coral ground.
import { mulberry32Raw, noise3 as noise3S } from '../attrs/noise.js';
const TAU = Math.PI * 2;
export const COTTON_NATURAL = 0.2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mulberry = (a) => mulberry32Raw(a);
const h3 = (x, y, z, s) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1440670441) ^ Math.imul(s | 0, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** smooth value noise in -1..1 */
function vnoise(x, y, z, s) { return 2 * noise3S(x, y, z, h3, s) - 1; }
/** a unit icosphere, n subdivisions (20 x 4^n faces), shared vertices */
const ICO = new Map();
export function icosphere(n) {
  if (ICO.has(n)) return ICO.get(n);
  const t = (1 + Math.sqrt(5)) / 2, v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(([x, y, z]) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; });
  let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let s = 0; s < n; s++) {
    const mid = new Map(), m = (a, b) => { const k = a < b ? a + ',' + b : b + ',' + a; if (mid.has(k)) return mid.get(k); const p = [(v[a][0] + v[b][0]) / 2, (v[a][1] + v[b][1]) / 2, (v[a][2] + v[b][2]) / 2], l = Math.hypot(...p); v.push([p[0] / l, p[1] / l, p[2] / l]); mid.set(k, v.length - 1); return v.length - 1; };
    f = f.flatMap(([a, b, c]) => { const ab = m(a, b), bc = m(b, c), ca = m(c, a); return [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]]; });
  }
  const r = { v, f }; ICO.set(n, r); return r;
}
/* the subdivisions a ball of radius r needs to stay within tol of round; 0..max */
export function icoLevelFor(r, tol, max = 2) { if (!(tol > 0)) return max; const edge = [1.107, 0.554, 0.277, 0.139], lim = Math.sqrt(8 * tol / Math.max(r, 1e-6)) * 1.3; let n = 0; while (n < max && edge[n] > lim) n++; return n; }

const hex = (h) => { const n = parseInt(String(h).slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255].map((c) => c ** 2.2); };
/**
 * one cotton puff. o: { lobes 1..6, detail (core subdivisions 0..2), shell (shell subdivisions, default detail - 1 floored at 0; -1 none), lump (0..0.5), seed, shellK (shell radius x lobe), flat (0..0.8: squashed low,
 * a carpet tuft), rise (0..1: how far each next lobe climbs, a tall puff), colours [core, shell, shade] hex, stand (true: on y = 0, COTTON_NATURAL tall) }
 */
export function cottonPuffData(o = {}) {
  const lobes = clamp(Math.round(o.lobes ?? 3), 1, 6), core = clamp(o.detail ?? 1, 0, 3) | 0, sh = o.shell === -1 ? -1 : clamp(o.shell ?? Math.max(0, core - 1), 0, 3) | 0, lump = o.lump ?? 0.2, seed = (o.seed ?? 1) | 0, sk = o.shellK ?? 1.22, flat = clamp(o.flat ?? 0, 0, 0.8), rise = clamp(o.rise ?? 0.35, 0, 1);
  const R = mulberry(seed * 7919 + 13), cols = (o.colours ?? ['#f6f2ea', '#fffdf8', '#b8aea4']).map(hex), pos = [], nrm = [], fib = [], col = [], idx = [];
  let c = [0, 0, 0], s = 1; const L = [];
  for (let k = 0; k < lobes; k++) {
    L.push({ c: c.slice(), s, rnd: R() });
    const a = R() * TAU, up = (R() - 0.3) * 0.8 + rise, d = [Math.cos(a), up, Math.sin(a)], l = Math.hypot(...d); s = (0.62 + 0.38 * R()) * (k ? 0.9 : 1) * Math.max(0.5, s * 0.92);
    c = [c[0] + d[0] / l * s * 1.05, c[1] + d[1] / l * s * 1.05, c[2] + d[2] / l * s * 1.05];
  }
  const ball = (lb, n, k, shell) => {
    const { v, f } = icosphere(n), base = pos.length / 3, ps = v.map((q) => { const r = lb.s * k * (1 + lump * vnoise(q[0] * 1.7 + lb.rnd * 31, q[1] * 1.7, q[2] * 1.7, seed)); return [lb.c[0] + q[0] * r, (lb.c[1] + q[1] * r) * (1 - flat), lb.c[2] + q[2] * r]; });
    const N = ps.map(() => [0, 0, 0]);
    for (const [a, b, d] of f) { const A = ps[a], B = ps[b], D = ps[d], u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], w = [D[0] - A[0], D[1] - A[1], D[2] - A[2]], x = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; for (const i of [a, b, d]) { N[i][0] += x[0]; N[i][1] += x[1]; N[i][2] += x[2]; } }
    ps.forEach((p, i) => { const l = Math.hypot(...N[i]) || 1, nn = [N[i][0] / l, N[i][1] / l, N[i][2] / l]; pos.push(...p); nrm.push(...nn); fib.push(shell ? 1 : 0, lb.rnd);
      const under = clamp(0.5 + 0.5 * nn[1], 0, 1), cc = shell ? cols[1] : cols[2].map((x, j) => x + (cols[0][j] - x) * (0.35 + 0.65 * under)); col.push(...cc); });
    for (const [a, b, d] of f) idx.push(base + a, base + b, base + d);
  };
  for (const lb of L) ball(lb, core, 1, false);
  if (sh >= 0) for (const lb of L) ball(lb, sh, sk, true);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < pos.length; i += 3) { x0 = Math.min(x0, pos[i]); x1 = Math.max(x1, pos[i]); y0 = Math.min(y0, pos[i + 1]); y1 = Math.max(y1, pos[i + 1]); z0 = Math.min(z0, pos[i + 2]); z1 = Math.max(z1, pos[i + 2]); }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2, ext = Math.max(x1 - x0, y1 - y0, z1 - z0), k = o.stand ? COTTON_NATURAL / ext : 2 / ext;
  for (let i = 0; i < pos.length; i += 3) { pos[i] = (pos[i] - cx) * k; pos[i + 1] = (pos[i + 1] - (o.stand ? y0 : cy)) * k; pos[i + 2] = (pos[i + 2] - cz) * k; }
  return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), fib: new Float32Array(fib), col: new Float32Array(col), idx: new Uint32Array(idx), tris: idx.length / 3, width: Math.max(x1 - x0, z1 - z0) * k, height: (y1 - y0) * k };
}

/*
 * THE LOOK, one function. i: { P (vec3, the puff's own point: positionGeometry), N (vec3, the world normal), shell (float 0|1), rnd (float), base, shade (vec3 colours), U: { fibreScale, fibreCut,
 * translucency, scatter } (nodes or numbers), sunDir, sunColor (vec3 nodes; default a low warm sun behind) } -> { color, emissive, mask (bool node), rough }
 */
export function cottonNodes(TSL, i) {
  const { float, vec3, abs, pow, max, dot, normalize, smoothstep, mix, length, fwidth, positionWorld, cameraPosition, mx_noise_float: nz } = TSL, U = i.U ?? {};
  const fs = float(U.fibreScale ?? 9), cut = float(U.fibreCut ?? 0.62), trans = float(U.translucency ?? 1.1), scat = float(U.scatter ?? 0.3);
  const q = i.P.mul(fs).add(vec3(i.rnd.mul(17), 0, 0)).toVar(), lod = float(1).sub(smoothstep(0.5, 1.4, length(fwidth(q)))).toVar();
  const r1 = float(1).sub(abs(nz(q))), r2 = float(1).sub(abs(nz(q.mul(2.3).add(vec3(5.1, 1.7, 9.3))))), fibre = mix(float(0.4), pow(max(r1, r2).clamp(0, 1), 5), lod).toVar();   /* clamp: the noise overshoots 1, and pow of a negative is NaN in WGSL (the tree's puffs came out black) */
  const V = normalize(cameraPosition.sub(positionWorld)), N = normalize(i.N), rim = float(1).sub(abs(dot(N, V))).toVar();
  const keep = max(float(1).sub(i.shell), smoothstep(cut.sub(0.04), cut.add(0.04), fibre.mul(float(0.75).add(rim.mul(0.35))))), mask = keep.greaterThan(0.5);
  const under = smoothstep(-0.7, 0.8, N.y), color = mix(mix(i.shade, i.base, under.mul(0.6).add(0.4)), i.base, i.shell).mul(float(0.9).add(fibre.mul(0.12)));
  const sd = i.sunDir ?? normalize(vec3(-0.35, 0.35, -0.85)), sc = i.sunColor ?? vec3(1, 0.93, 0.84), back = pow(max(dot(V.negate(), sd), 0), 3);
  const emissive = i.base.mul(sc).mul(back.mul(trans).mul(rim.mul(0.8).add(0.25)).add(scat.mul(0.35).mul(under.mul(-0.5).add(1))));
  return { color, emissive, mask, rough: 1 };
}

// ------------------------------------------------------------------------------------------------ the carpet
const E = (id, name, colours, size, o = {}) => ({ id, name, colours, size, ...o });
/* the speed budget: tufts 40 faces (one lumpy lobe, a 20-face core and shell; TUFT, two lobes and 80 faces, is there for a richer mix), tall puffs 200 (two rising lobes, 80-face cores) */
const TUFT1 = { lobes: 1, detail: 0, shell: 0, flat: 0.4, lump: 0.32 }, TUFT = { lobes: 2, detail: 0, shell: 0, flat: 0.45, rise: 0.1, lump: 0.25 }, TALL = { lobes: 2, detail: 1, shell: 0, flat: 0, rise: 0.75, lump: 0.2 };
export const COTTON_ELEMENTS = Object.fromEntries([
  E('cotton-tuft-white', 'white tuft', ['#f4f1ec', '#fffdf9', '#b9b2aa'], 0.62, TUFT1), E('cotton-tuft-cream', 'cream tuft', ['#efe4cf', '#fbf3e2', '#b0a184'], 0.62, TUFT1),
  E('cotton-puff-white', 'tall white puff', ['#f6f3ee', '#fffefb', '#bcb4ac'], 0.75, TALL), E('cotton-puff-cream', 'tall cream puff', ['#f0e6d2', '#fcf5e6', '#b3a488'], 0.75, TALL),
  E('cotton-tuft-pink', 'pink tuft', ['#f6c8d2', '#ffe4ea', '#c08896'], 0.62, TUFT1), E('cotton-puff-pink', 'tall pink puff', ['#f4b8c6', '#ffd8e2', '#b87a8c'], 0.75, TALL),
  E('cotton-tuft-blossom', 'blossom tuft', ['#f4907c', '#ffd2c2', '#7a3232'], 0.62, TUFT1), E('cotton-tuft-blossom-cream', 'blossom cream tuft', ['#faf2e2', '#fff0d8', '#a8987c'], 0.62, TUFT1),
  E('cotton-puff-blossom', 'tall blossom puff', ['#f6a08c', '#ffd2c2', '#8a4038'], 0.75, TALL),
].map((e) => [e.id, e]));
const DATA = {};
export const cottonData = (id) => (DATA[id] ??= cottonPuffData({ ...COTTON_ELEMENTS[id], seed: 3 + id.length * 7, stand: true }));
export const cottonRel = (el) => clamp(el.size / 0.5, 0.4, 1.5);
/** the crown radius (m) of a cotton member on a row of `size` metres (as gardenFootprint) */
export const cottonFootprint = (id, size) => { const el = COTTON_ELEMENTS[id], g = cottonData(id); return 0.5 * (g.width / COTTON_NATURAL) * size * cottonRel(el); };

export function cottonMember(CM, el) {
  const g = cottonData(el.id), rel = cottonRel(el), lum = (() => { let s = 0; for (let i = 0; i < g.col.length; i += 3) s += 0.2126 * g.col[i] + 0.7152 * g.col[i + 1] + 0.0722 * g.col[i + 2]; return s / (g.col.length / 3); })();
  const m = CM.meshMember((THREE) => { const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(g.pos, 3)); G.setAttribute('normal', new THREE.BufferAttribute(g.nrm, 3)); G.setAttribute('color', new THREE.BufferAttribute(g.col, 3));
    G.setAttribute('aFib', new THREE.BufferAttribute(g.fib, 2)); G.setIndex(new THREE.BufferAttribute(g.idx, 1)); G.userData.avgLum = lum; return G; },
  { id: el.id, role: 'grass', size: g.height, fit: g.height * rel, spread: 0.5 * g.width * rel, height: g.height * rel, sway: el.lobes > 2 ? 0.12 : 0.04, flutter: 0, breathe: 0.25, glow: 0, roughness: 1, contrast: 0.35, translucent: 0.35, avgLum: lum });
  const mat0 = m.material;
  /* the cut and the scatter on the carpet's own mesh material: the same cottonNodes as the tree's puffs (its own colour from the vertex colours, its normal the member's varying) */
  m.material = (ctx) => {
    const r = mat0(ctx), T = ctx.TSL, { attribute, varyingProperty, positionGeometry } = T, f = attribute('aFib', 'vec2'), col = attribute('color', 'vec3');
    const nd = cottonNodes(T, { P: positionGeometry.div(COTTON_NATURAL), N: varyingProperty('vec3', 'mmN'), shell: f.x, rnd: f.y, base: col, shade: col.mul(0.7), U: { fibreScale: 7 } });
    r.mat.maskNode = nd.mask; r.mat.emissiveNode = r.mat.emissiveNode ? r.mat.emissiveNode.add(nd.emissive.mul(0.6)) : nd.emissive.mul(0.6); r.mat.roughness = 1; r.mat.name = 'carpet-cotton-' + el.id;
    return r;
  };
  m.tris = g.tris;
  return m;
}
export const COTTON_MEMBERS = Object.fromEntries(Object.values(COTTON_ELEMENTS).map((el) => [el.id, (CM) => cottonMember(CM, el)]));

const P = (name, words, about, knobs, members, items) => ({ name, words, about, palette: 'palette-onyro-coral', natural: COTTON_NATURAL, jitter: [0.85, 1.15], knobs, members: members.map(([id, weight]) => ({ id, weight })), items , cotton: true });
const ITEMS = ['blossom-pom-pom', 'blossom-shader-pom-balls', 'family-blossom-river'];
/* packed nearly as tight as the poppy field (the cheaper of poppy and heather): 80 rows a m2, most of them 80-face tufts */
export const COTTON_CARPET_PRESETS = {
  'cotton wool carpet': P('cotton wool carpet', ['cotton wool', 'cotton wool carpet', 'cotton carpet', 'fluffy carpet', 'cloud carpet', 'soft white carpet'], 'Dense low tufts of white and cream cotton wool with a few taller puffs, fibrous at the edges and lit through by the sun.',
    { sizeMin: 0.25, sizeMax: 0.45, perM2: 80, spread: 0.5 }, [['cotton-tuft-white', 2.4], ['cotton-tuft-cream', 1.6], ['cotton-puff-white', 0.22], ['cotton-puff-cream', 0.14]], ITEMS),
  'pink cotton carpet': P('pink cotton carpet', ['pink cotton', 'pink cotton wool', 'candyfloss carpet', 'pink fluff'], 'Pink and white cotton wool tufts with a few tall pink puffs.',
    { sizeMin: 0.25, sizeMax: 0.45, perM2: 80, spread: 0.5 }, [['cotton-tuft-pink', 2.2], ['cotton-tuft-white', 1.2], ['cotton-puff-pink', 0.24], ['cotton-puff-white', 0.1]], ITEMS),
  'blossom cotton carpet': P('blossom cotton carpet', ['blossom cotton', 'onyro cotton', 'peach cotton'], 'Cotton wool in sunrise colours: coral pink and cream tufts, a few tall peach puffs.',
    { sizeMin: 0.25, sizeMax: 0.45, perM2: 80, spread: 0.5 }, [['cotton-tuft-blossom', 1.8], ['cotton-tuft-blossom-cream', 1.8], ['cotton-puff-blossom', 0.2]], ITEMS),
};
/** the triangles a m2 of a cotton preset (its members' faces at their weights x its rows a m2), for the speed report */
export const cottonTrisPerM2 = (name) => { const p = COTTON_CARPET_PRESETS[name], tot = p.members.reduce((a, m) => a + m.weight, 0); return p.members.reduce((a, m) => a + cottonData(m.id).tris * m.weight / tot, 0) * p.knobs.perM2; };
