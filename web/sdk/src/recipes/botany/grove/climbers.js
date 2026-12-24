// climbers.js: everything that grows on something else.
//   createLianas(pairs, opts)        woody vines sagging and twisting between anchor points (world space), leafy at the top
//   createClimbers(host, opts)       aroids (philodendron) climbing the trunks of a host world's trees
//   attachEpiphytes(host, opts)      bromeliads, bird's nest ferns and orchids sitting in the host's forks
//   describeStrangler({...})         a strangler fig: its root lattice round a host stem, its crown above, aerial roots below
// Climbers are thin, so they get no impostor: they fade out with distance instead (createWorld's noImpostor).
import { SPECIES } from './jungle-species.js';
import { createWorld, describeTree, BLADE, rng } from './trees.js';
import { plainRoot, chain, F } from './palms.js';

const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const base = SPECIES.coconut;
const rec = (over) => ({ ...JSON.parse(JSON.stringify(base)), palm: undefined, ...over });
SPECIES.liana = rec({ label: 'Liana', group: 'climber', leaf: 'driptip', gloss: 0.5, bark: { scale: 0.12, furrow: 0.5, plates: 0.4, upper: 2, rings: 0 },
  twig: { splits: 1, length: 0.25, angle: 0.6, radius: 0.004 }, cards: { size: 0.45, perTwig: 8, droop: 0.4, up: 0.3, cross: false }, tint: { leaf: [0.95, 1, 0.95], bark: [0.72, 0.66, 0.6] } });
SPECIES.aroid = rec({ label: 'Climbing aroid', group: 'climber', greenStem: 0.8, gloss: 0.85, bark: { scale: 0.08, furrow: 0.1, plates: 0.2, upper: 2, rings: 0.4, ringFreq: 3 }, tint: { leaf: [0.95, 1.02, 0.95], bark: [0.9, 1.15, 0.85] } });

// ---------------------------------------------------------------- lianas
function catenary(a, b, sag, n) {
  const pts = [];
  for (let k = 0; k <= n; k++) { const t = k / n; pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]); }
  return pts;
}
function describeLianas({ pairs, seed = 1, K }) {
  const H = Math.max(...pairs.flatMap(p => [p.a[1], p.b[1]]), 4);
  const R = plainRoot('liana', { H, seed, K });
  R.env = { y0: 0, y1: H, s: () => 0.7, axis: () => [0, 0], box: [-1, 0, -1, 1, H, 1] };
  const trunks = (G, desc, rnd) => {
    for (const { a, b } of pairs) {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), sag = L * (0.08 + 0.22 * rnd()), n = Math.max(12, Math.round(L * 2.5));
      const pts = catenary(a, b, sag, n), strands = rnd() < 0.5 ? 2 : 1, r = 0.025 + 0.04 * rnd(), tw = 0.6 + rnd();
      // lianas that drop to the ground wander and kink on the way down instead of hanging like poles
      const wob = Math.min(1.5, L * 0.06), ph = rnd() * 6.283;
      pts.forEach((p, k) => { const t = k / n, e = Math.sin(Math.PI * t) * wob; p[0] += Math.sin(t * 7 + ph) * e; p[2] += Math.cos(t * 5 + ph * 1.3) * e; });
      for (let s = 0; s < strands; s++) {
        // two strands wound round each other, like an old liana
        const wound = pts.map((p, k) => {
          if (strands === 1) return p;
          const t = k / n, ph = t * L * tw + s * Math.PI, d = norm([b[0] - a[0], 0.0001, b[2] - a[2]]), side = norm(cross(d, [0, 1, 0]));
          return [p[0] + side[0] * Math.cos(ph) * r * 1.6, p[1] + Math.sin(ph) * r * 1.6, p[2] + side[2] * Math.cos(ph) * r * 1.6];
        });
        const first = G.n; chain(G, wound, -1, F.TRUNK, 0, r * (s ? 0.7 : 1), r * 0.6);
        // leafy shoots near the high end, where lianas reach the light
        const hi = a[1] > b[1] ? 0 : n;
        for (let j = 0; j < 6; j++) {
          const k = Math.max(1, Math.min(n - 1, hi === 0 ? Math.floor(rnd() * n * 0.3) : n - Math.floor(rnd() * n * 0.3))), q = wound[k];
          const g = norm([rnd() - 0.5, 0.2 + rnd() * 0.4, rnd() - 0.5]), len = 0.5 + rnd() * 0.8;
          chain(G, [[q[0] + g[0] * len * 0.5, q[1] + g[1] * len * 0.5, q[2] + g[2] * len * 0.5], [q[0] + g[0] * len, q[1] + g[1] * len - 0.1, q[2] + g[2] * len]], first + k, F.GROW, 0, 0.006, 0.004);
        }
      }
    }
  };
  return { key: `lianas|${seed}|${pairs.length}`, roots: [R], K, seed, H, noColonise: true, noImpostor: true, solidBlades: true, trunks, lodScale: 2.5 };
}
export function createLianas(pairs, { THREE, TSL, renderer = null, colours, seed = 1, knobs = {}, stand = null, service = null } = {}) {
  return createWorld({ THREE, TSL, renderer, colours, knobs, stand, service, name: 'lianas', items: [{ x: 0, y: 0, z: 0, yaw: 0, scale: 1, phase: 0.4, make: K => describeLianas({ pairs, seed, K }) }] });
}
// pick liana spans between the high limbs of neighbouring trees, plus a few that drop to the ground
export function lianaPairs(anchors, { count = 20, seed = 1, maxSpan = 18, minY = 8 } = {}) {
  const r = rng(seed), hi = anchors.filter(a => a.type !== 'trunk' && a.p[1] > minY), out = [];
  for (let tries = 0; out.length < count && tries < count * 40 && hi.length > 1; tries++) {
    const a = hi[Math.floor(r() * hi.length)];
    if (r() < 0.15) { out.push({ a: a.p, b: [a.p[0] + (r() - 0.5) * 7, -0.3, a.p[2] + (r() - 0.5) * 7], drop: true }); continue; }
    const b = hi[Math.floor(r() * hi.length)], d = Math.hypot(a.p[0] - b.p[0], a.p[2] - b.p[2]);
    if (b.item !== a.item && d > 4 && d < maxSpan) out.push({ a: a.p, b: b.p });
  }
  return out;
}

// ---------------------------------------------------------------- aroids climbing trunks
function describeAroids({ trunks: hosts, seed = 1, K }) {
  const H = Math.max(...hosts.map(h => h.top), 3);
  const R = plainRoot('aroid', { H, seed, K });
  const stems = [];
  const trunks = (G, desc, rnd) => {
    for (const h of hosts) {
      // a stem spiralling up the bark, held just off it
      const pts = [], top = h.top * (0.35 + 0.5 * rnd()), turns = 0.6 + rnd(), a0 = rnd() * 6.283;
      for (let k = 0; k <= 20; k++) {
        const t = k / 20, y = top * t, s = h.at(y), a = a0 + t * turns * 6.283, rr = s.r + 0.035;
        pts.push([s.x + Math.cos(a) * rr, y + (k ? 0 : -0.1), s.z + Math.sin(a) * rr]);
      }
      const first = G.n; chain(G, pts, -1, F.TRUNK, 0, 0.022, 0.014);
      stems.push({ first, pts, h });
    }
  };
  const blades = (G, desc, rnd) => {
    const out = [];
    for (const s of stems) for (let k = 2; k <= 20; k += 2) {
      // heart leaves pressed against the trunk, facing out, getting bigger as the climber gets higher
      const q = s.pts[k], c = s.h.at(q[1]), o = norm([q[0] - c.x, 0, q[2] - c.z]);
      const dir = norm([o[0] * 0.55, 0.85, o[2] * 0.55]), face = o, t = k / 20;
      out.push({ base: q, dir, face, node: s.first + k, rnd: rnd(), length: (0.25 + 0.5 * t) * (0.8 + 0.4 * rnd()), width: (0.12 + 0.22 * t), type: t > 0.6 ? BLADE.monstera : BLADE.entire,
        profile: 'heart', petiole: 0.2, count: 6, droop: 0.9, fold: 0.1, curl: 0.15, twist: 0, rows: 8, cols: 2, damage: 0.15 * rnd() });
    }
    return out;
  };
  return { key: `aroids|${seed}|${hosts.length}`, roots: [R], K, seed, H, noColonise: true, noCards: true, noImpostor: true, solidBlades: true, trunks, blades, lodScale: 2 };
}
// one stem per chosen host tree, following its real trunk (anchors of type 'trunk')
export function createClimbers(host, { THREE, TSL, renderer = null, colours, seed = 1, share = 0.4, knobs = {}, stand = null, service = null } = {}) {
  const r = rng(seed), byItem = new Map();
  for (const a of host.anchors()) if (a.type === 'trunk') { let l = byItem.get(a.item); if (!l) byItem.set(a.item, l = []); l.push(a); }
  const hosts = [];
  for (const list of byItem.values()) {
    if (r() > share || list.length < 3) continue;
    list.sort((p, q) => p.p[1] - q.p[1]);
    const top = list[list.length - 1].p[1];
    const at = y => { const i = list.findIndex(a => a.p[1] >= y); const a = list[Math.max(0, i < 0 ? list.length - 1 : i)]; return { x: a.p[0], z: a.p[2], r: a.r }; };
    hosts.push({ top: Math.min(top, 14), at });
  }
  if (!hosts.length) return null;
  return createWorld({ THREE, TSL, renderer, colours, knobs, stand, service, name: 'climbers', items: [{ x: 0, y: 0, z: 0, yaw: 0, scale: 1, phase: 0.2, make: K => describeAroids({ trunks: hosts, seed, K }) }] });
}

// ---------------------------------------------------------------- epiphytes
export function describeEpiphyte({ species, seed = 1, height, K }) {
  const R = plainRoot(species, { H: height, seed, K }), P = R.sp.epi, s = R.H / R.sp.height;
  let top = -1;
  const trunks = (G) => { top = chain(G, [[0, -0.05, 0], [0, 0.04, 0]], -1, F.TRUNK, 0, 0.03 * s, 0.025 * s); };
  const blades = (G, desc, rnd) => {
    const out = [];
    for (let i = 0; i < P.leaves; i++) {
      const a = i * 2.39996 + rnd() * 0.3, age = i / P.leaves, elev = P.rise * (1 - age * 0.8) + (rnd() - 0.5) * 0.25;
      const dir = norm([Math.cos(a) * Math.cos(elev), Math.sin(elev), Math.sin(a) * Math.cos(elev)]);
      let face = cross(norm([-Math.sin(a), 0, Math.cos(a)]), dir); if (face[1] < 0) face = face.map(v => -v);
      out.push({ base: [0, 0.04, 0], dir, face, node: top, rnd: rnd(), length: P.leafLen * s * (0.7 + 0.4 * rnd()), width: P.leafWidth * s * (0.85 + 0.3 * rnd()),
        type: BLADE.entire, profile: 'strap', petiole: 0, droop: P.droop * (0.6 + 0.8 * age), fold: 0.35, curl: P.curl, twist: (rnd() - 0.5) * 0.6, rows: 8, cols: 1, damage: 0.15 * rnd() });
    }
    if (P.flower) for (let f = 0; f < 6; f++) {
      // a red heart (bromeliad) or a little hanging spray (orchid)
      const a = rnd() * 6.283, dir = norm([Math.cos(a) * 0.4, R.sp.label === 'Orchid' ? -0.6 : 1, Math.sin(a) * 0.4]);
      out.push({ base: [0, 0.06, 0], dir, face: norm([Math.cos(a), 0.2, Math.sin(a)]), node: top, rnd: rnd(), length: 0.12 * s * (R.sp.label === 'Orchid' ? 2.4 : 1.6), width: 0.03 * s,
        type: BLADE.bract, profile: 'strap', petiole: 0, droop: 0.3, fold: 0.8, curl: 0, twist: 0, rows: 4, cols: 1, damage: 0 });
    }
    return out;
  };
  return { key: `epi|${species}|${seed}|${R.H.toFixed(2)}`, roots: [R], K, seed, H: R.H, noColonise: true, noCards: true, noImpostor: true, solidBlades: true, trunks, blades, lodScale: 3 };
}
export function attachEpiphytes(host, { THREE, TSL, renderer = null, colours, seed = 1, share = 0.25, mix = ['bromeliad', 'nestfern', 'orchid'], knobs = {}, stand = null, service = null } = {}) {
  const r = rng(seed), items = [];
  for (const a of host.anchors()) {
    if (a.type !== 'fork' || a.p[1] < 4 || r() > share) continue;
    const species = mix[Math.floor(r() * mix.length)], v = Math.floor(r() * 2);
    items.push({ x: a.p[0], y: a.p[1] - 0.05, z: a.p[2], yaw: r() * 6.283, phase: r() * 6.283, scale: 0.7 + 0.7 * r(), make: K => describeEpiphyte({ species, seed: 50 + v, K }) });
  }
  if (!items.length) return null;
  return createWorld({ THREE, TSL, renderer, colours, knobs, stand, service, name: 'epiphytes', items });
}

// ---------------------------------------------------------------- strangler fig
// The fig sprouted in a host tree's crown and sent roots down; they have closed round the host stem in a lattice.
// Its own crown spreads above, and aerial roots hang from its limbs.
export function describeStrangler({ seed = 1, height, K, x = 0, z = 0 }) {
  const d = describeTree({ species: 'fig', seed, height, knobs: K, x, z });
  const R = d.roots[0], H = R.H, y0 = R.env.y0, hostR = 0.032 * H;
  const aerial = new Set();
  d.key = `strangler|${seed}|${H.toFixed(2)}`;
  d.trunks = (G, desc, rnd) => {
    // the host stem (dying inside), the fig's leaders into the crown, and the lattice of roots coming down round the host
    const pts = []; for (let k = 0; k <= 10; k++) pts.push([x, (k ? 0 : -0.2) + y0 * 1.02 * k / 10, z]);
    const top = chain(G, pts, -1, F.TRUNK, 0, hostR, hostR * 0.8);
    for (let l = 0; l < 3; l++) {
      const a = rnd() * 6.283, lp = []; for (let k = 1; k <= 8; k++) { const u = k / 8; lp.push([x + Math.cos(a) * u * H * 0.06, y0 + u * (H - y0) * 0.35, z + Math.sin(a) * u * H * 0.06]); }
      chain(G, lp, top, F.TRUNK | F.GROW, 0, hostR * 0.55, hostR * 0.35);
    }
    const nRoots = 12 + Math.floor(rnd() * 6);
    for (let i = 0; i < nRoots; i++) {
      const a0 = i / nRoots * 6.283 + rnd() * 0.4, turn = (rnd() - 0.5) * 2.2, rp = [];
      for (let k = 1; k <= 22; k++) {
        const u = k / 22, a = a0 + turn * u, rr = hostR * 1.05 + 0.04 + (u > 0.85 ? (u - 0.85) * 3 : 0) * hostR * 2;
        rp.push([x + Math.cos(a) * rr, y0 * (1 - u) - 0.15 * u, z + Math.sin(a) * rr]);
      }
      chain(G, rp, top, F.TRUNK, 0, 0.04 + 0.05 * rnd(), 0.09 + 0.12 * rnd());
    }
  };
  d.afterGrow = (G, desc, rnd) => {
    // aerial roots: straight down from limbs, some reaching the ground
    for (let i = 0, made = 0; i < G.n && made < 26; i++) {
      if (G.flag[i] & F.TRUNK || G.kids[i].length < 2 || G.y[i] < y0 + 2 || rnd() > 0.06) continue;
      const len = G.y[i] * (rnd() < 0.4 ? 1 : 0.2 + 0.4 * rnd()), pts = [];
      for (let k = 1; k <= 8; k++) pts.push([G.x[i] + (rnd() - 0.5) * 0.05, G.y[i] - len * k / 8, G.z[i] + (rnd() - 0.5) * 0.05]);
      const first = G.n; chain(G, pts, i, F.TRUNK, 0, 0.012, 0.009);
      for (let k = first; k < G.n; k++) aerial.add(k);
      made++;
    }
  };
  d.post = (G) => {
    // hanging roots ride with the limb they hang from instead of swinging like twigs
    for (const k of aerial) { let p = G.parent[k]; while (aerial.has(p)) p = G.parent[p]; G.d1[k] = G.d1[p]; G.d2[k] = G.d2[p]; G.ph1[k] = G.ph1[p]; G.ph2[k] = G.ph2[p]; }
  };
  return d;
}
