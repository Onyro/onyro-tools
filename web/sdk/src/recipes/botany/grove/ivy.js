// ivy.js: common ivy climbing the trunks (and into the lowest limbs) of a host world's trees.
//   createIvy(host, opts)   host is any createWorld result (createTree, createForest, createGrove); it reads host.anchors()
// The same pattern as the jungle's climbing aroids: a stem follows the real bark, held just off it, with short side
// shoots carrying small lobed sprays that face outward. Ivy is thin, so it gets no impostor: it fades out with distance.
import { SPECIES, SPRAYS, LEAF_TILES } from './tree-species.js';
import { createWorld, rng } from './trees.js';

if (!SPECIES.ivy) {
  SPRAYS.ivy = { layout: 'alternate', shape: 'ivy', count: 9, len: 0.2, width: 0.9, under: 0.1 };
  LEAF_TILES.push('ivy');
  SPECIES.ivy = {
    ...JSON.parse(JSON.stringify(SPECIES.hazel)), label: 'Common ivy', group: 'climber', height: 8, leaf: 'ivy', gloss: 0.4,
    twig: { splits: 1, length: 0.16, angle: 0.7, radius: 0.0035 },
    cards: { size: 0.28, perTwig: 10, droop: 0.15, up: 0.1, cross: false },
    bark: { scale: 0.1, furrow: 0.35, plates: 0.2, upper: 2 },
    tint: { leaf: [0.7, 0.8, 0.78], bark: [0.78, 0.72, 0.62] },
  };
}

const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };

export function describeIvy({ hosts, seed = 1, K }) {
  const H = Math.max(...hosts.map(h => h.top), 2), sp = SPECIES.ivy;
  const root = { species: 'ivy', sp, x: 0, z: 0, H, seed, K, lean: [0, 0], bowDir: [1, 0],
    env: { y0: 0, y1: H, s: () => 0.6, axis: () => [0, 0], box: [-1, 0, -1, 1, H, 1] } };
  const host = (x, y, z) => { /* the trunk point nearest (x, z) at height y, across every host */
    let best = null, bd = Infinity;
    for (const h of hosts) { const a = h.at(y), d = Math.hypot(a.x - x, a.z - z); if (d < bd) { bd = d; best = a; } }
    return best;
  };
  const trunks = (G, desc, rnd, F) => {
    G.fixR ??= [];
    for (const h of hosts) {
      // stems: the asked-for count on a slim trunk, more round a thick one (about one per 1.2 m of girth)
      const nS = Math.max(h.stems, Math.round(2 * Math.PI * h.at(1).r / 1.2));
      for (let s = 0; s < nS; s++) {
      // a stem spiralling slowly up the bark, a few cm off it, thinning as it climbs; side shoots every ~20 cm
      const top = h.top * (0.45 + 0.55 * rnd()), turns = 0.25 + 0.5 * rnd(), a0 = (s + 0.6 * rnd()) / nS * 6.283, n = Math.max(6, Math.round(top / 0.2));
      let prev = -1;
      for (let k = 0; k <= n; k++) {
        const t = k / n, y = top * t, c = h.at(y), a = a0 + t * turns * 6.283 + Math.sin(t * 9 + a0) * 0.25, rr = c.r + 0.03;
        const i = G.add(c.x + Math.cos(a) * rr, y + (k ? 0 : -0.05), c.z + Math.sin(a) * rr, prev, F.F_TRUNK, 0);
        G.fixR[i] = 0.018 * (1 - 0.6 * t) + 0.006; prev = i;
        if (k < 1) continue;
        for (let m = 0; m < 2; m++) {
          // shoots fan sideways round the bark and out, a little upward; dense low down, thinning at the top
          if (rnd() > 0.9 - 0.3 * t) continue;
          const side = a + (m ? 1 : -1) * (0.6 + 0.9 * rnd()), out = 0.25 + 0.35 * rnd(), L = 0.22 + 0.3 * rnd();
          const d = norm([Math.cos(side) * out + Math.cos(a) * 0.6, 0.35 + 0.4 * rnd(), Math.sin(side) * out + Math.sin(a) * 0.6]);
          G.add(G.x[i] + d[0] * L, G.y[i] + d[1] * L, G.z[i] + d[2] * L, i, F.F_TWIG, 0);
        }
      }
      }
    }
  };
  // sprays face away from the bark they cling to
  const outward = p => { const c = host(p[0], p[1], p[2]); return norm([p[0] - c.x, 0.25, p[2] - c.z]); };
  return { key: `ivy|${seed}|${hosts.length}`, roots: [root], K: { ...K, broken: 0, deadWood: 0 }, seed, H, noColonise: true, noImpostor: true, trunks, outward, lodScale: 3 };
}

// share: fraction of the host's trees that carry ivy; maxHeight (m) caps how high it climbs; stems per trunk
export function createIvy(host, { THREE, TSL, renderer = null, colours, seed = 1, share = 0.5, maxHeight = 9, stems = 2, knobs = {}, stand = null } = {}) {
  const r = rng(seed * 31 + 7), byItem = new Map();
  for (const a of host.anchors()) if (a.type === 'trunk') { let l = byItem.get(a.item); if (!l) byItem.set(a.item, l = []); l.push(a); }
  const hosts = [];
  for (const list of byItem.values()) {
    if (r() > share || list.length < 3) continue;
    list.sort((p, q) => p.p[1] - q.p[1]);
    // trunk anchors of one tree may come from several stems: follow the one nearest the first anchor
    const s0 = list[0].p, stem = list.filter(a => Math.hypot(a.p[0] - s0[0], a.p[2] - s0[2]) < 1.5 + a.p[1] * 0.25);
    const top = Math.min(stem[stem.length - 1].p[1], maxHeight);
    const at = y => {
      let i = stem.findIndex(a => a.p[1] >= y); if (i < 0) i = stem.length - 1; if (i === 0) i = 1;
      const a = stem[i - 1], b = stem[i], t = Math.min(1, Math.max(0, (y - a.p[1]) / Math.max(b.p[1] - a.p[1], 1e-3)));
      return { x: a.p[0] + (b.p[0] - a.p[0]) * t, z: a.p[2] + (b.p[2] - a.p[2]) * t, r: a.r + (b.r - a.r) * t };
    };
    hosts.push({ top, at, stems });
  }
  if (!hosts.length) return null;
  return createWorld({ THREE, TSL, renderer, colours, knobs, stand, name: 'ivy',
    items: [{ x: 0, y: 0, z: 0, yaw: 0, scale: 1, phase: 0.4, make: K => describeIvy({ hosts, seed, K }) }] });
}
