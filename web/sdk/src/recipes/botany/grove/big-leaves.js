// big-leaves.js: the floor and gap layer. Wild banana, heliconia, monstera, elephant ear, ground fern, tree fern
// (leaves as real blades: midrib fold, curl, droop, tears and holes, see trees.js) and bamboo clumps (culms + sprays).
import { BLADE } from './trees.js';
import { plainRoot, chain, frond, F } from './palms.js';

const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const GOLDEN = 2.39996;

// one big leaf leaving `base` at azimuth a and elevation elev
function leaf(h, o) {
  const dir = norm([Math.cos(o.a) * Math.cos(o.elev), Math.sin(o.elev), Math.sin(o.a) * Math.cos(o.elev)]);
  let face = cross(norm([-Math.sin(o.a), 0, Math.cos(o.a)]), dir); if (face[1] < 0) face = face.map(v => -v);
  return {
    base: o.base, dir, face, node: o.node, rnd: o.rnd(), length: o.len, width: o.width, type: o.type, profile: o.profile,
    petiole: o.petiole ?? 0.08, count: o.count ?? 30, droop: o.droop, fold: o.fold ?? 0.2, curl: o.curl ?? 0.25, twist: o.twist ?? (o.rnd() - 0.5) * 0.4,
    rows: o.rows ?? 14, cols: o.cols ?? 3, damage: o.damage,
  };
}

export function describeHerb({ species, seed = 1, height, K, x = 0, z = 0 }) {
  const R = plainRoot(species, { x, z, H: height, seed, K }), P = R.sp.herb, H = R.H, scale = H / R.sp.height;
  const tops = []; /* { node, pos, a } where leaves come out */
  const trunks = (G, desc, rnd) => {
    const stems = P.stems;
    for (let s = 0; s < stems; s++) {
      const a = rnd() * 6.283, off = stems > 1 ? (0.08 + 0.25 * rnd()) * Math.sqrt(H) : 0;
      const bx = x + Math.cos(a) * off, bz = z + Math.sin(a) * off;
      const sh = P.kind === 'banana' ? H * (0.42 + 0.12 * rnd()) : P.kind === 'treefern' ? H * (0.72 + 0.1 * rnd()) : P.kind === 'heliconia' ? H * (0.25 + 0.25 * rnd()) : H * 0.08;
      const lean = (P.kind === 'heliconia' ? 0.12 : 0.04) * (rnd() - 0.5) * 2, pts = [];
      for (let k = 0; k <= 8; k++) { const t = k / 8; pts.push([bx + Math.cos(a) * lean * sh * t, (k ? 0 : -0.1) + sh * t, bz + Math.sin(a) * lean * sh * t]); }
      const top = chain(G, pts, -1, F.TRUNK, 0, P.stemRadius * scale * (P.kind === 'banana' ? 1.15 : 1), P.stemRadius * scale * 0.8);
      tops.push({ node: top, pos: pts[8], a });
    }
    if (P.kind === 'heliconia') {
      // pendant flower spikes from a few stems: a hanging zigzag stalk carrying the bracts
      for (const t of tops.slice(0, Math.max(1, Math.round(tops.length / 2)))) {
        const pts = [], a = t.a;
        for (let k = 1; k <= 10; k++) { const u = k / 10; pts.push([t.pos[0] + Math.cos(a) * 0.15 * u, t.pos[1] + 0.25 - 0.75 * u * u, t.pos[2] + Math.sin(a) * 0.15 * u]); }
        const end = chain(G, pts, t.node, F.TRUNK, 0, 0.012, 0.008);
        t.spike = { from: end - 9, to: end };
      }
    }
  };
  const blades = (G, desc, rnd) => {
    const out = [];
    for (const t of tops) {
      const n = P.kind === 'heliconia' ? P.leaves : Math.round(P.leaves / tops.length) || 1, a0 = rnd() * 6.283;
      for (let i = 0; i < n; i++) {
        const age = n > 1 ? i / (n - 1) : 0.5, s = scale * (0.75 + 0.35 * rnd());
        let a = a0 + i * GOLDEN, base = t.pos.slice(), elev, o = {};
        switch (P.kind) {
          case 'banana': elev = 1.25 - 1.3 * age; o = { type: BLADE.banana, profile: 'oblong', petiole: 0.12, count: 34, fold: 0.18, curl: 0.15, damage: P.damage * (0.3 + 0.7 * age) * rnd() }; break;
          case 'heliconia': a = t.a + (i % 2 ? Math.PI : 0) + (rnd() - 0.5) * 0.4; base = [t.pos[0], t.pos[1] * (0.6 + 0.4 * age), t.pos[2]];
            elev = 1.0 - 0.6 * age; o = { type: BLADE.entire, profile: 'oblong', petiole: 0.3, fold: 0.25, curl: 0.2, damage: P.damage * rnd() }; break;
          case 'monstera': elev = 0.95 - 0.6 * age; o = { type: BLADE.monstera, profile: 'heart', petiole: P.petiole, count: 7 + Math.round(rnd() * 3), fold: 0.12, curl: 0.25, damage: P.damage * rnd(), rows: 16, cols: 4 }; break;
          case 'alocasia': elev = 1.2 - 0.5 * age; o = { type: BLADE.entire, profile: 'heart', petiole: P.petiole, fold: 0.22, curl: 0.18, damage: P.damage * rnd(), rows: 16, cols: 4 }; break;
          default: /* ferns: arching pinnate fronds */
            elev = 1.1 - 0.75 * age; o = { type: BLADE.pinnate, profile: 'frond', petiole: 0.12, count: P.leaflets, fold: 0.12, curl: 0.12, damage: P.damage * rnd(), rows: 18 };
        }
        o.damage = Math.min(1, (o.damage ?? 0) * (0.4 + 1.7 * desc.K.tatter));
        out.push(leaf(H, { base, a, elev: elev + (rnd() - 0.5) * 0.2, node: t.node, rnd, len: P.leafLen * s, width: P.leafWidth * s, droop: P.droop * (0.6 + 0.8 * age), ...o }));
      }
      // dead leaves hanging against the stem (banana, tree fern) or lying out (ferns)
      for (let d = 0; d < (P.dead || 0) / tops.length; d++) {
        out.push(leaf(H, { base: [t.pos[0], t.pos[1] - 0.15, t.pos[2]], a: rnd() * 6.283, elev: P.kind === 'fern' ? -0.1 : -1.25, node: t.node, rnd,
          len: P.leafLen * scale * 0.85, width: P.leafWidth * scale * 0.6, droop: 0.2, type: P.kind === 'banana' ? BLADE.banana : BLADE.pinnate,
          profile: P.kind === 'banana' ? 'oblong' : 'frond', count: P.leaflets ?? 30, fold: 0.9, damage: 1 }));
      }
      if (t.spike) for (let k = t.spike.from; k <= t.spike.to; k++) {
        // heliconia bracts: deep boat-shaped scoops, alternating left and right down the spike
        const side = (k - t.spike.from) % 2 ? 1 : -1, a = t.a + side * Math.PI / 2;
        out.push(leaf(H, { base: G.p(k), a, elev: 0.55, node: k, rnd, len: 0.17 * scale, width: 0.05 * scale, droop: -0.2, type: BLADE.bract, profile: 'strap',
          petiole: 0, fold: 1.05, curl: 0, twist: 0, rows: 5, cols: 2, damage: 0 }));
      }
    }
    return out;
  };
  return { key: `herb|${species}|${seed}|${H.toFixed(2)}`, roots: [R], K, seed, H, noColonise: true, noCards: true, solidBlades: true, trunks, blades, lodScale: 1.6 };
}

// bamboo: a clump of culms that splay and arch, ringed at every node, with leafy side shoots up top
export function describeBamboo({ species = 'bamboo', seed = 1, height, K, x = 0, z = 0 }) {
  const R = plainRoot(species, { x, z, H: height, seed, K }), sp = R.sp, H = R.H;
  R.env = { y0: H * 0.3, y1: H, s: () => 0.6, axis: () => [x, z], box: [x - H * 0.6, 0, z - H * 0.6, x + H * 0.6, H * 1.1, z + H * 0.6] };
  const trunks = (G, desc, rnd) => {
    for (let c = 0; c < sp.trunk.stems; c++) {
      const a = rnd() * 6.283, r0 = sp.trunk.stemSpread * Math.sqrt(rnd()), h = H * (0.55 + 0.45 * rnd()), splay = 0.08 + 0.18 * (r0 / sp.trunk.stemSpread);
      const pts = [];
      for (let k = 0; k <= 16; k++) {
        const t = k / 16, out = r0 + h * splay * t + h * 0.22 * Math.pow(t, 3); /* arching over at the top */
        pts.push([x + Math.cos(a) * out, (k ? 0 : -0.2) + h * (t - 0.12 * Math.pow(t, 3)), z + Math.sin(a) * out]);
      }
      const first = G.n, rad = sp.trunk.radius * (0.6 + 0.6 * rnd());
      chain(G, pts, -1, F.TRUNK, 0, rad, rad * 0.45);
      for (let k = 7; k <= 16; k++) for (let b = 0; b < 2; b++) {
        // side shoots at the upper nodes, thin, leaning out and drooping
        const q = pts[k], ba = a + (b ? 1 : -1) * (0.9 + 0.7 * rnd()), L = 0.5 + 0.9 * rnd();
        chain(G, [[q[0] + Math.cos(ba) * L * 0.5, q[1] + L * 0.15, q[2] + Math.sin(ba) * L * 0.5], [q[0] + Math.cos(ba) * L, q[1] + L * 0.05, q[2] + Math.sin(ba) * L]], first + k, F.GROW, 0, 0.008, 0.005);
      }
    }
  };
  return { key: `bamboo|${seed}|${H.toFixed(2)}`, roots: [R], K, seed, H, noColonise: true, jungle: !!sp.region, trunks, outward: p => norm([p[0] - x, 0.4, p[2] - z]) };
}
