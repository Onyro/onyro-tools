// Gap recipe 3: HANGING MOSS (and draped roots): strands that dangle from ledges, tower lips and branches, in clumps, swaying in the wind / the velocity field (the pool's wind reads the shared field).
// An ATTACHMENT recipe: it is callable on any object's top edges.
//   hangFrom(host, params, opts)  host = a proxy ({shape:'cylinder'|'box', ...}), a THREE.Object3D / Mesh (its top rim is read from the vertices), a list of anchor points, or another field with sockets
//   the standalone gap `gap-moss-hang` takes placements; a placement may carry `anchors: [{ p, n }]` (the compose route: the sockets of the host), otherwise the ring of its cylinder is used.
// Per anchor a CLUMP: `strands` thin lines side by side along the lip, each of its own length, bulging out a little and hanging straight; `tufts` short child strands on each line (the clumps);
// with probability `swag` a garland (a line pinned at both ends, a catenary) to the next anchor. All tube sweeps of the recipes core: one shader type, the colours and sizes are data.
import { N, I, C, E, makeGap, strandCreate, gapExtras, mulberry, TAU, v3, clamp, hashSeed } from './kit.js';

export const schema = {
  length:     N(1.8, 0.3, 12, 'mean length of a hanging line', 'shape', { unit: 'm', vary: 0.4 }),
  lengthVar:  N(0.55, 0, 1, 'relative spread of lengths (long and short drapes side by side)', 'shape'),
  density:    N(0.9, 0.1, 4, 'clumps per metre of edge', 'shape', { unit: '/m', vary: 0.3 }),
  strands:    I(14, 2, 60, 'lines in a clump', 'shape', { vary: 0.3 }),
  width:      N(0.45, 0.05, 2.5, 'width of a clump along the edge', 'shape', { unit: 'm', vary: 0.3 }),
  thickness:  N(0.008, 0.002, 0.09, 'radius of a line at the top', 'shape', { unit: 'm', vary: 0.3 }),
  tipSize:    N(0.12, 0, 0.6, 'tip radius as a share of the top radius', 'shape'),
  bulge:      N(0.22, 0, 1, 'how far the drape hangs out from the wall before it falls straight', 'shape'),
  wavy:       N(0.35, 0, 1.5, 'a slow wave in each line', 'shape'),
  tufts:      I(2, 0, 5, 'short tufts on every line: the clumps', 'shape', { vary: 0.3 }),
  tuftLen:    N(0.22, 0.04, 0.9, 'length of a tuft', 'shape', { unit: 'm', vary: 0.3 }),
  swag:       N(0.22, 0, 1, 'share of the anchors that carry a garland to the next one', 'shape', { vary: 0.3 }),
  swagSag:    N(0.35, 0.05, 1.2, 'how deep a garland sags (share of its span)', 'shape'),
  ledges:     I(0, 0, 5, 'extra edges down the side of a cylinder host (strata ledges)', 'shape', { vary: 0 }),
  sway:       N(1.2, 0, 3.5, 'how much of the shared wind reaches the lines', 'motion'),
  stiffness:  N(0.02, 0.004, 0.12, 'spring back to the rest shape (low = limp)', 'motion'),
  colorBase:  C('#33521d', 'moss at the top'),
  colorMid:   C('#6ea32e', 'moss in the middle'),
  colorTip:   C('#cfe58a', 'pale tips'),
  glow:       N(0.12, 0, 2, 'a little light in the tips', 'light'),
  glowColor:  C('#e7ffb0', 'colour of the glow', 'light'),
  rim:        N(0.45, 0, 2, 'back-light rim (moss lit from behind)', 'light'),
};
const S = 10;

/** anchors of a proxy when the placement brings none: a ring at the top of the cylinder (and the ledges), each with the outward normal and the tangent along the edge */
function ringAnchors(proxy, P, sc) {
  const c = proxy.pos, R = proxy.radius, H = proxy.height, n = Math.max(3, Math.round(TAU * R * P.density)), out = [], rings = [c[1] + H / 2];
  for (let i = 1; i <= P.ledges; i++) rings.push(c[1] + H / 2 - (H * i) / (P.ledges + 1));
  rings.forEach((y, ri) => { for (let i = 0; i < n; i++) { const a = (i + (ri % 2) * 0.5) / n * TAU, o = [Math.cos(a), 0, Math.sin(a)]; out.push({ p: [c[0] + o[0] * R, y, c[2] + o[2] * R], n: o, t: [-o[2], 0, o[0]], ring: ri, i }); } });
  void sc; return out;
}

export const recipe = {
  meta: { id: 'gap-moss-hang', label: 'Hanging moss', S, hideProxy: true, proxyTint: '#27301c', tags: ['moss', 'hanging', 'drape', 'roots', 'lichen', 'beard', 'curtain', 'vines', 'dangling', 'tillandsia'], note: 'Clumps of lines that dangle from edges, with tufts and garlands.' },
  schema,
  build({ proxy, params: P, rng, q = 1 }) {
    const sc = proxy.scale ?? 1, anchors = (proxy.anchors?.length ? proxy.anchors.map((a) => ({ n: [0, 0, 1], t: null, ...a })) : ringAnchors(proxy, P, sc)), out = [], tips = [], along = [], base = [];
    const ns = Math.max(2, Math.round(P.strands * Math.sqrt(q))), rows = new Map();
    anchors.forEach((a, i) => { const k = a.ring ?? 0; if (!rows.has(k)) rows.set(k, []); rows.get(k).push({ a, i }); });
    // the garland targets: the next anchor along its ring
    const nextOf = (a, i) => { const r = rows.get(a.ring ?? 0), pos = r.findIndex((x) => x.i === i), nx = r[(pos + 1) % r.length]; return nx && nx.i !== i ? nx.a : null; };
    anchors.forEach((a, ai) => {
      const nrm = v3.norm(a.n ?? [0, 0, 1]), tan = a.t ? v3.norm(a.t) : v3.norm(v3.cross([0, 1, 0], nrm).map((x, k) => x + (k === 0 ? 1e-4 : 0))), clumpLen = 0.6 + 0.8 * rng(), wC = (a.w ?? P.width) * sc;
      const mains = [];
      for (let s = 0; s < ns; s++) {
        const u = ns > 1 ? s / (ns - 1) - 0.5 : 0, off = u * wC + (rng() - 0.5) * wC / ns * 0.8, root = v3.add(v3.add(a.p, v3.mul(tan, off)), v3.mul(nrm, 0.02 + 0.03 * rng()));
        const L = P.length * sc * clumpLen * (1 - P.lengthVar + 2 * P.lengthVar * Math.pow(rng(), 1.3)) * (1 - 0.35 * Math.abs(u)), seg = L / S, ph = rng() * TAU, wv = P.wavy * (0.5 + rng()), bul = P.bulge * (0.6 + 0.8 * rng()), rest = new Float32Array((S + 1) * 4);
        for (let k = 1; k <= S; k++) { const t = k / S, o = bul * L * 0.5 * 4 * t * (1 - t) * (1 - 0.3 * t), sw = Math.sin(ph + t * 5) * wv * 0.06 * L * Math.min(t * 2, 1);
          const p = v3.add(v3.add(v3.mul(nrm, o), v3.mul(tan, sw)), [0, -L * t * (1 - 0.06 * t), 0]); rest.set([p[0], p[1], p[2], 0], k * 4); }
        void seg;
        const gi = out.length, rk = rng();
        out.push({ root, rest, level: 0, axis: [a.p[0], a.p[2]], sideAng: Math.atan2(tan[2], tan[0]), group: 'strand', rand: rng(), phase: ph, rank: rk, stiff: P.stiffness * (0.7 + 0.6 * rng()), windK: P.sway * (0.7 + 0.6 * rng()), gravity: 0.1, damp: 0.965, wobble: 0.7 + rng(), rscale: 0.7 + 0.6 * rng() });
        mains.push({ gi, rest, root, L, rank: rk });
        if (s % 3 === 0) tips.push({ p: v3.add(root, [rest[S * 4], rest[S * 4 + 1], rest[S * 4 + 2]]), up: [0, -1, 0], scale: P.thickness, rank: rk, track: [[gi, 1]] });
      }
      // the tufts: short child strands partway down each line, fanning out and drooping
      for (const m of mains) for (let f = 0; f < P.tufts; f++) {
        const v = 0.4 + 0.5 * rng(), k = Math.max(1, Math.min(S, Math.round(v * S))), at = v3.add(m.root, [m.rest[k * 4], m.rest[k * 4 + 1], m.rest[k * 4 + 2]]), len = P.tuftLen * sc * (0.5 + 0.8 * rng()), rest = new Float32Array((S + 1) * 4), az = rng() * TAU;
        let dir = v3.norm([Math.cos(az) * 0.7, -0.5 - 0.4 * rng(), Math.sin(az) * 0.7]), p = [0, 0, 0];
        for (let j = 1; j <= S; j++) { const t = j / S; dir = v3.norm(v3.add(dir, [0, -0.25 * t, 0])); p = v3.add(p, v3.mul(dir, len / S)); rest.set([p[0], p[1], p[2], 0], j * 4); }
        out.push({ root: at, rest, level: 1, parent: m.gi, attachU: k, axis: [a.p[0], a.p[2]], sideAng: az, group: 'tuft', rand: rng(), phase: rng() * TAU, rank: Math.min(0.99, m.rank + 0.01 + 0.4 * rng()), stiff: P.stiffness * 1.5, windK: P.sway, gravity: 0.1, damp: 0.96, wobble: 1.2, rscale: 0.8 });
        if (f === 0 && rng() < 0.4) along.push({ p: at, up: [0, -1, 0], n: nrm, scale: P.thickness, rank: rng(), track: [[m.gi, k / S]] });
      }
      // a garland to the next anchor (a line pinned at both ends: a catenary)
      const nx = rng() < P.swag ? nextOf(a, ai) : null;
      if (nx) {
        const e = v3.sub(nx.p, a.p), dl = v3.len(e);
        if (dl > 0.1 && dl < 8 * sc + P.width * sc * 6) {
          const rest = new Float32Array((S + 1) * 4), sag = P.swagSag * dl * (0.7 + 0.6 * rng());
          for (let k = 0; k <= S; k++) { const u = k / S; rest.set([e[0] * u, e[1] * u - 4 * sag * u * (1 - u), e[2] * u, 0], k * 4); }
          out.push({ root: v3.add(a.p, v3.mul(nrm, 0.03)), rest, level: 0, axis: [a.p[0], a.p[2]], sideAng: rng() * TAU, group: 'swag', rand: rng(), phase: rng() * TAU, rank: 0.2 + 0.7 * rng(), stiff: 0.05, windK: P.sway * 0.5, gravity: 0.02, damp: 0.965, wobble: 0.6, pinEnd: true, rscale: 1.1 });
        }
      }
      base.push({ p: a.p, up: nrm, n: nrm, scale: wC, rank: rng() });
    });
    const top = anchors.reduce((s, a) => v3.add(s, a.p), [0, 0, 0]).map((x) => x / Math.max(anchors.length, 1));
    return { strands: out, bound: Math.hypot(proxy.radius, proxy.height) * 1.1 + P.length * sc * 1.6 + 1, sockets: { tips, along, base, top: [{ p: top, up: [0, 1, 0], scale: proxy.radius, rank: 0 }] } };
  },
  styles(P, S2) {
    const col = { a: P.colorBase, b: P.colorMid, c: P.colorTip, vary: 0.3, fade: 0.1 }, g = { color: P.glowColor, start: 0.6, strength: P.glow, pulse: 0.2, pulseHz: 0.3 }, rim = { color: P.colorTip, strength: P.rim, power: 2.2 };
    return [
      { id: 'strand', kind: 'tube', sides: 4, select: (s) => s.group === 'strand', rings: S2 * 2, radius: { r0: P.thickness, tip: P.tipSize, taper: 0.8 }, color: col, glow: g, rim, surface: { roughness: 0.62 } },
      { id: 'tuft', kind: 'tube', sides: 3, select: (s) => s.group === 'tuft', rings: S2, radius: { r0: P.thickness * 0.8, tip: P.tipSize * 0.6, taper: 0.7 }, color: { ...col, a: P.colorMid }, glow: g, rim, surface: { roughness: 0.62 } },
      { id: 'swag', kind: 'tube', sides: 4, select: (s) => s.group === 'swag', rings: S2 * 2, radius: { r0: P.thickness * 1.1, tip: 0.8, taper: 0.3 }, color: col, glow: g, rim, surface: { roughness: 0.62 } },
    ];
  },
  poolOpts: (P) => ({ wobble: 0.06 + 0.02 * P.sway, wobbleHz: 0.25 }),
  extras: gapExtras,
};

const PRESETS = {
  drape: { label: 'Green drape', description: 'Clumps of fine green lines with tufts, hanging 2 m from an edge and swaying; a few garlands between them.', tags: ['moss', 'hanging', 'green', 'drape', 'lichen'], params: {} },
  beard: { label: 'Grey beard', description: 'Long pale grey-green strands, like old-man\'s beard on a branch.', tags: ['beard', 'grey', 'pale', 'lichen', 'old'], params: { length: 3.2, strands: 22, thickness: 0.006, colorBase: '#58603f', colorMid: '#a7b28a', colorTip: '#e8eed6', tufts: 3, swag: 0.35, sway: 1.6 } },
  curtain: { label: 'Dense curtain', description: 'A thick wall of short moss along the whole edge.', tags: ['curtain', 'dense', 'short', 'wall'], params: { length: 1.2, density: 2.4, strands: 20, width: 0.6, swag: 0.1, tufts: 2 } },
  roots: { label: 'Draped roots', description: 'A few thick brown roots hanging over a lip, as when a tree grows on a tower.', tags: ['roots', 'thick', 'brown', 'tree', 'lip'], params: { length: 5.5, lengthVar: 0.45, density: 0.35, strands: 5, width: 0.5, thickness: 0.07, tipSize: 0.18, bulge: 0.1, wavy: 0.5, tufts: 0, swag: 0, stiffness: 0.07, sway: 0.5, colorBase: '#3b2a1a', colorMid: '#6a4a2c', colorTip: '#a98a62', glow: 0, rim: 0.2 } },
  'pearl-strings': { label: 'Pearl strings', description: 'Fine pale strands with luminous tips, an alien lichen.', tags: ['pale', 'pearl', 'glow', 'alien'], params: { length: 2.4, strands: 12, thickness: 0.005, colorBase: '#1f6a70', colorMid: '#9fd8c8', colorTip: '#fffbe8', glow: 0.7, glowColor: '#fff4cc', tufts: 1 } },
  'drape-instance': { label: 'Green drape, light', description: 'A cheaper drape for far edges: fewer lines, no tufts or garlands.', tags: ['moss', 'instance', 'light', 'far'], params: { strands: 6, tufts: 0, swag: 0, thickness: 0.012 } },
};

export const hangingMoss = makeGap({
  id: 'gap-moss-hang', label: 'Hanging moss', note: recipe.meta.note, tags: recipe.meta.tags, group: 'Moss', roles: ['hanging-moss', 'drape', 'lichen', 'beard', 'roots', 'curtain', 'vine-curtain', 'overhang-moss'],
  schema, presets: PRESETS, create: strandCreate(recipe, () => ({ radius: 1.2, height: 2.2 })),
});
hangingMoss.recipe = recipe;

/** Hang moss from the top edges of any host. host: a proxy { shape, pos, radius, height }, a THREE.Object3D / Mesh (the outer vertices of its top slab), an array of anchors [{ p, n }] or a field with sockets('rim' | 'top').
 *  Returns the field (add field.group to the scene, call update / step each frame). opts: { env, preset, params, seed, tier, edge: 'top' | 'rim', maxAnchors } */
export function hangFrom(host, opts = {}) {
  const env = opts.env, params = hangingMoss.preset(opts.preset ?? 'drape', opts.params ?? {}), anchors = edgeAnchors(host, { ...opts, params });
  return hangingMoss.create(env, { params, seed: opts.seed ?? 1, tier: opts.tier, placements: [{ x: 0, y: 0, z: 0, anchors, radius: 1, height: 1 }], follow: !!opts.follow });
}
/** the anchors (world points + outward normals) along the top edge of a host */
export function edgeAnchors(host, opts = {}) {
  const P = opts.params ?? hangingMoss.defaults(), max = opts.maxAnchors ?? 400;
  if (Array.isArray(host)) return host.slice(0, max);
  if (typeof host?.sockets === 'function') return host.sockets(opts.edge ?? 'rim').slice(0, max).map((s) => ({ p: s.p, n: s.n ?? [0, 0, 1], w: s.scale ? Math.min(P.width, s.scale * 3) : undefined }));
  if (host?.shape) { const c = host.pos, R = host.radius ?? Math.max(host.w ?? 1, host.d ?? 1) / 2, H = host.height ?? host.h ?? 1; return ringAnchors({ pos: c, radius: R, height: H }, P, 1).slice(0, max); }
  if (host?.isObject3D) {                                                                  // a mesh: the outermost vertex of the top slab in each angular bin round its centre
    const THREE = opts.THREE ?? host.constructor?.THREE; void THREE; const pts = []; host.updateMatrixWorld(true);
    host.traverse((m) => { if (!m.isMesh) return; const pos = m.geometry.attributes.position, v = { x: 0, y: 0, z: 0 }; for (let i = 0; i < pos.count; i++) { v.x = pos.getX(i); v.y = pos.getY(i); v.z = pos.getZ(i); const e = m.matrixWorld.elements; pts.push([e[0] * v.x + e[4] * v.y + e[8] * v.z + e[12], e[1] * v.x + e[5] * v.y + e[9] * v.z + e[13], e[2] * v.x + e[6] * v.y + e[10] * v.z + e[14]]); } });
    if (!pts.length) return [];
    let ymax = -1e9, ymin = 1e9; for (const p of pts) { ymax = Math.max(ymax, p[1]); ymin = Math.min(ymin, p[1]); }
    const slab = pts.filter((p) => p[1] > ymax - Math.max((ymax - ymin) * 0.12, 0.05)), cx = slab.reduce((s, p) => s + p[0], 0) / slab.length, cz = slab.reduce((s, p) => s + p[2], 0) / slab.length, bins = Math.max(8, Math.round(P.density * 12)), best = new Array(bins).fill(null);
    for (const p of slab) { const a = Math.atan2(p[2] - cz, p[0] - cx), b = Math.floor((a / TAU + 0.5) * bins) % bins, r = Math.hypot(p[0] - cx, p[2] - cz); if (!best[b] || r > best[b].r) best[b] = { p, r }; }
    return best.filter(Boolean).map((b, i, arr) => { const o = v3.norm([b.p[0] - cx, 0, b.p[2] - cz]); return { p: b.p, n: o, t: [-o[2], 0, o[0]], ring: 0, i }; });
  }
  return [];
}
void E; void clamp; void hashSeed; void mulberry;
export default hangingMoss;
