// parts.js: the tree parts, one interface. The Blossom tree's own five parts came out of sdk/src/onyro/blossom/blossom.js, and three of ours go the other way. part = { id, from, title, doc, knobs: { name: { type, default, min, max, desc } }, build(ctx) } ctx = { frames (frames.js), knobs (values by canonical name), rng () -> [0,1), rng2 (a second stream, threads), curve (ctrl, n) -> points, hooks {}, anchors, centre, sites } build -> { strands: [{ pts: [[x, y, z]...], r: [m...], hang?: [0..1...] }], beads: [{ p, s, hang, rnd }], blobs: [{ p, s, rot: [a, b, c], sy, rnd }], lights: [{ p, r, power }], vines } Knob names are Blossom's; a component exposes them with a tp prefix (index.js exposedName). Points are plain arrays: no three.js here.
const V = (x, y, z) => [x, y, z], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], len = (a) => Math.hypot(a[0], a[1], a[2]), norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const K = (def, min, max, desc, type = 'number') => ({ type, default: def, min, max, desc });

/** a Catmull-Rom through ctrl, n points (when the host gives no ctx.curve); uniform parameter, the ends doubled */
export function catmullPts(ctrl, n) {
  const m = ctrl.length, out = [], at = (i) => ctrl[Math.max(0, Math.min(m - 1, i))];
  for (let k = 0; k < n; k++) {
    const u = (k / (n - 1)) * (m - 1), i = Math.min(m - 2, Math.floor(u)), t = u - i, p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    out.push([0, 1, 2].map((q) => 0.5 * (2 * p1[q] + (-p0[q] + p2[q]) * t + (2 * p0[q] - 5 * p1[q] + 4 * p2[q] - p3[q]) * t * t + (-p0[q] + 3 * p1[q] - 3 * p2[q] + p3[q]) * t * t * t)));
  }
  return out;
}
const curveOf = (ctx) => ctx.curve ?? catmullPts;
const tipsOf = (frames) => { const t = frames.filter((f) => f.tip); return t.length ? t : frames.slice(-1); };
const sideOf = (d) => norm(Math.abs(d[1]) < 0.9 ? V(-d[2], 0, d[0]) : V(1, 0, 0));

// ------------------------------------------------------------------------------------------------ 1. the rope trunk (Blossom)
/** one twisted strand of the rope: c = { forkHeight, forkX, forkZ, trunkRadius, strands, twist, strandWidth, rootFlare }, s the strand's index; draws one number (its phase) */
export function ropeStrand(c, s, rng) {
  const a0 = (s / c.strands) * 6.283 + rng() * 0.3, rs = c.trunkRadius * c.strandWidth, pts = [], rr = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14, R = c.trunkRadius * 0.62 * (1 + c.rootFlare * (1 - t) ** 5 * 3), a = a0 + c.twist * t * 6.283;
    pts.push(V(Math.cos(a) * R + c.forkX * t * t, -0.35 * (1 - t) ** 3 + c.forkHeight * t, Math.sin(a) * R + c.forkZ * t * t)); rr.push(rs * (1 + 1.2 * (1 - t) ** 4));
  }
  return { pts, rr, rs, a0 };
}
export const ROPE_TRUNK = {
  id: 'ropeTrunk', from: 'blossom', title: 'Rope trunk', doc: 'Strands twisted into a rope round the trunk path, flaring into roots at the base.',
  knobs: { strands: K(6, 2, 12, 'Rope strands twisted into the trunk.', 'integer'), twist: K(0.85, 0, 2, 'Turns of the rope up the trunk.'), strandWidth: K(0.4, 0.1, 0.8, 'Rope strand radius (x trunk radius): smaller = deeper grooves.'), rootFlare: K(1.2, 0, 4, 'How far the strands flare into roots at the base.') },
  build(ctx) {
    const { frames, knobs: k, rng } = ctx, path = frames.filter((f) => f.trunk).sort((a, b) => a.p[1] - b.p[1]); if (path.length < 2) return { strands: [] };
    const base = path[0], top = path[path.length - 1], H = Math.max(top.p[1] - base.p[1], 1e-6), strands = [], rt = Math.max(...path.map((f) => f.r));
    const at = (t) => { const y = base.p[1] + H * t; let i = 1; while (i < path.length - 1 && path[i].p[1] < y) i++; const a = path[i - 1], b = path[i], u = Math.max(0, Math.min(1, (y - a.p[1]) / Math.max(b.p[1] - a.p[1], 1e-9))); return lerp3(a.p, b.p, u); };
    for (let s = 0; s < k.strands; s++) {
      const a0 = (s / k.strands) * 6.283 + rng() * 0.3, rs = rt * k.strandWidth, pts = [], rr = [];
      for (let i = 0; i <= 14; i++) { const t = i / 14, c = at(t), R = rt * 0.62 * (1 + k.rootFlare * (1 - t) ** 5 * 3), a = a0 + k.twist * t * 6.283; pts.push(V(c[0] + Math.cos(a) * R, c[1], c[2] + Math.sin(a) * R)); rr.push(rs * (1 + 1.2 * (1 - t) ** 4)); }
      strands.push({ pts, r: rr });
    }
    return { strands };
  },
};

// ------------------------------------------------------------------------------------------------ 2. tentacle limbs (Blossom)
/** one limb from p0 to e (arching, thinning) and its twigs: c = { limbArch, limbWidth, twigs }, rs the starting radius, clusterPt () -> a point for a twig's end;
 *  draws the arch, then per twig an index and clusterPt's. startPts / startR: the rope strand this limb continues (Blossom: the limb grows out of the strand) */
export function tentacleLimb(c, p0, e, rs, rng, curve, clusterPt, startPts = null, startR = null) {
  const mid = lerp3(p0, e, 0.45); mid[1] += c.limbArch * (0.6 + 0.6 * rng());
  const lp = curve([p0, add(lerp3(p0, mid, 0.5), V(0, 0.3, 0)), mid, e], 16), pts = startPts ?? [p0], rr = startR ?? [rs];
  lp.slice(1).forEach((p, i) => { pts.push(p); rr.push(rs * c.limbWidth * (1 - 0.8 * (i + 1) / 16) + 0.01); });
  const out = [{ pts, r: rr }];
  for (let k = 0; k < c.twigs; k++) { const i0 = 6 + ((rng() * 8) | 0), q0 = lp[i0], te = clusterPt(), tm = lerp3(q0, te, 0.5); tm[1] += 0.4; const tp = curve([q0, tm, te], 10); out.push({ pts: tp, r: tp.map((_, i) => rs * 0.45 * (1 - 0.85 * i / 9) + 0.005) }); }
  return { strands: out, lp };
}
export const TENTACLE_LIMBS = {
  id: 'tentacleLimbs', from: 'blossom', title: 'Tentacle limbs', doc: 'Limbs that leave the fork, arch up and out to the tips like tentacles, each with side limbs.',
  knobs: { limbs: K(8, 1, 40, 'Limbs out of the fork.', 'integer'), twigs: K(3, 0, 8, 'Side limbs per limb.', 'integer'), limbArch: K(0.4, 0, 4, 'How high limbs arch before reaching their tip (m).'), limbWidth: K(1, 0.3, 3, 'Limb thickness (x the starting radius).') },
  build(ctx) {
    const { frames, knobs: k, rng } = ctx, curve = curveOf(ctx), tips = tipsOf(frames); if (!tips.length) return { strands: [] };
    const trunk = frames.filter((f) => f.trunk).sort((a, b) => a.p[1] - b.p[1]), fork = trunk.length ? trunk[Math.max(0, trunk.length - 1 - Math.round(trunk.length * 0.25))] : frames[0], rs = Math.max(fork.r * 0.45, 0.004), strands = [];
    const pickTip = () => tips[(rng() * tips.length) | 0].p;
    for (let s = 0; s < k.limbs; s++) { const end = tips[Math.floor((s + rng() * 0.5) / k.limbs * tips.length) % tips.length].p; strands.push(...tentacleLimb({ limbArch: k.limbArch, limbWidth: k.limbWidth, twigs: k.twigs }, fork.p.slice(), lerp3(end, fork.p, 0.1), rs, rng, curve, pickTip).strands); }
    return { strands };
  },
};

// ------------------------------------------------------------------------------------------------ 3. the pearl-bead puff canopy (Blossom)
/** one puff: a lumpy ball at a point: draws its size, three turns, its squash and its random number (in that order) */
export function puffAt(c, p, rng) {
  const s = c.puffSize * (0.55 + 0.6 * rng()), rot = [rng() * 6, rng() * 6, rng() * 6], sy = s * (0.75 + 0.2 * rng()), rnd = rng();
  return { p, s, rot, sy, rnd };
}
export const BEAD_PUFFS = {
  id: 'beadPuffs', from: 'blossom', title: 'Bead puffs', doc: 'Soft canopy puffs (shaded as pearls) gathered round the branch tips, clustered so the sky shows between them.',
  knobs: { puffs: K(60, 0, 600, 'Blossom puffs.', 'integer'), puffSize: K(0.18, 0.02, 4, 'Puff radius (m).'), clusterSpread: K(0.25, 0.05, 6, 'Cluster radius round a tip (m).') },
  build(ctx) {
    const { frames, knobs: k, rng } = ctx, tips = tipsOf(frames), blobs = [];
    for (let i = 0; i < k.puffs; i++) {
      const c = tips[(rng() * tips.length) | 0].p, u = rng() * 2 - 1, a = rng() * 6.283, q = Math.sqrt(1 - u * u), p = add(c, mul(V(q * Math.cos(a), u * 0.7, q * Math.sin(a)), k.clusterSpread * Math.sqrt(rng())));
      blobs.push(puffAt({ puffSize: k.puffSize }, p, rng));
    }
    return { blobs };
  },
};

// ------------------------------------------------------------------------------------------------ 4. bead tips (Blossom: the pearls on the puffs' outside)
export const BEAD_TIPS = {
  id: 'beadTips', from: 'blossom', title: 'Bead tips', doc: 'Real pearl beads sitting on the outside of the puffs, or capping each branch tip, for a beady silhouette.',
  knobs: { beads: K(600, 0, 60000, 'Real pearl beads (silhouette detail).', 'integer'), beadSize: K(0.012, 0.002, 0.2, 'Bead radius (m).') },
  /** ctx.sites: [{ p, s }] (a puff's centre and radius); without them the frames' tips */
  build(ctx) {
    const { frames, knobs: k, rng } = ctx, sites = ctx.sites ?? tipsOf(frames).map((f) => ({ p: f.p, s: Math.max(f.r * 3, k.beadSize * 4) })), beads = [];
    for (let i = 0; i < k.beads && sites.length; i++) {
      const { p, s } = sites[(rng() * sites.length) | 0], u = rng() * 2 - 1, a = rng() * 6.283, q = Math.sqrt(1 - u * u), d = V(q * Math.cos(a), u, q * Math.sin(a));
      if (d[1] < -0.6 && rng() < 0.6) continue;
      beads.push({ p: add(p, mul(d, s * (0.92 + 0.22 * rng()))), s: k.beadSize * (0.6 + 0.8 * rng()), hang: 0, rnd: rng() });
    }
    return { beads };
  },
};

// ------------------------------------------------------------------------------------------------ 5. hanging bead threads (Blossom)
export const BEAD_THREADS = {
  id: 'beadThreads', from: 'blossom', title: 'Bead threads', doc: 'Threads hanging from the underside, each with beads strung along it; the variety and curve knobs vary their length and let them wander.',
  knobs: {
    weeps: K(80, 0, 800, 'Hanging bead strands.', 'integer'), weepLength: K(1.2, 0.2, 10, 'Longest strand (m).'), weepVariety: K(0, 0, 1, 'Varies strand length and bends each strand differently, so the curtain is less straight and regular. 0 = the look.'),
    weepCurve: K(0, 0, 1.5, 'How far a strand wanders sideways as it hangs (m). 0 = as in the look.'), weepNear: K(0, 0, 1, 'Strands get thinner and fewer near the hero camera (ctx.hooks.nearK). 0 = the look.'),
    weepBeads: K(18, 0, 60, 'Beads per strand.', 'integer'), weepSide: K(0.75, 0, 1, 'Share of strands hanging on the +x side of the canopy.'), beadSize: K(0.012, 0.002, 0.2, 'Bead radius (m).'),
    vines: K(0, 0, 400, 'Long dark vine threads from the canopy to the ground.', 'integer'),
  },
  /** ctx.anchors: [{ p, s }] the underside sites (default: the frames' tips); ctx.centre the canopy centre (for the outward lean and the +x side); ctx.hooks.nearK, ctx.hooks.groundY (x, z) -> y for the vines */
  build(ctx) {
    const { knobs: k, rng, rng2 } = ctx, curve = curveOf(ctx), anchors = ctx.anchors ?? tipsOf(ctx.frames).map((f) => ({ p: f.p, s: Math.max(0.05, f.r * 4) })), cc = ctx.centre ?? V(0, 0, 0), nearK = ctx.hooks?.nearK ?? 0;
    const lows = anchors, lowsSide = lows.filter(({ p }) => p[0] > cc[0]), strands = [], beads = [], vines = [];
    for (let i = 0; i < k.weeps && lows.length; i++) {
      if (nearK > 0 && rng2() < nearK * 0.6) continue;
      const pool = rng() < k.weepSide && lowsSide.length ? lowsSide : lows, { p, s } = pool[(rng() * pool.length) | 0], a = rng() * 6.28, start = add(p, V(Math.cos(a) * s * 0.6 * rng(), -s * 0.6, Math.sin(a) * s * 0.6 * rng()));
      const L = k.weepLength * (0.35 + 0.65 * rng()) * (k.weepVariety > 0 ? 1 + k.weepVariety * (rng2() - 0.5) * 1.2 : 1), out = mul(norm(V(start[0] - cc[0], 0, start[2] - cc[2])), (0.15 + 0.35 * rng()) * L), ctrl = [];
      const bendA = k.weepCurve + k.weepVariety * 0.4, bx = bendA > 0 ? (rng2() - 0.5) * 2 * bendA : 0, bz = bendA > 0 ? (rng2() - 0.5) * 2 * bendA : 0;
      for (let q = 0; q <= 4; q++) { const t = q / 4, bw = Math.sin(t * Math.PI); ctrl.push(add(start, V(out[0] * t + (rng() - 0.5) * 0.15 + bx * bw, -L * t, out[2] * t + (rng() - 0.5) * 0.15 + bz * bw))); }
      const pts = curve(ctrl, 14), hang = pts.map((_, q) => q / 13);
      strands.push({ pts, r: pts.map(() => 0.0035 * (1 - 0.5 * nearK)), hang });
      for (let b = 0; b < k.weepBeads; b++) { const t = Math.min(1, (b + rng() * 0.6) / k.weepBeads), q = Math.min(12, (t * 13) | 0), at = lerp3(pts[q], pts[q + 1], t * 13 - q); beads.push({ p: at, s: k.beadSize * (0.35 + 0.35 * rng()) * (1 - 0.3 * t), hang: t, rnd: rng() }); }
    }
    for (let i = 0; i < k.vines && lows.length; i++) {
      const { p, s } = lows[(rng() * lows.length) | 0], st = add(p, V((rng() - 0.5) * s, -s * 0.5, (rng() - 0.5) * s)), gy = (ctx.hooks?.groundY ? ctx.hooks.groundY(st[0], st[2]) : 0) - 0.05;
      const pts = curve([st, add(lerp3(st, V(st[0], gy, st[2]), 0.5), V((rng() - 0.5) * 0.4, 0, (rng() - 0.5) * 0.4)), V(st[0] + (rng() - 0.5) * 0.3, gy, st[2] + (rng() - 0.5) * 0.3)], 16);
      vines.push({ pts, r: pts.map(() => 0.005), hang: pts.map((_, q) => q / 15) });
    }
    return { strands, beads, vines };
  },
};

// ------------------------------------------------------------------------------------------------ ours, offered to the Blossom tree
export const CORAL_TIPS = {
  id: 'coralTips', from: 'ours', title: 'Coral tips', doc: 'Every chosen branch tip ends in a few short forked fingers with a polyp bead on each, like the coral world\'s finest twigs.',
  knobs: { coralTips: K(0, 0, 2000, 'Tips that grow fingers (0 none).', 'integer'), tipFingers: K(3, 1, 6, 'Fingers per tip.', 'integer'), tipLength: K(0.12, 0.02, 0.6, 'Finger length (m).'), tipSpread: K(0.55, 0, 1.2, 'How far the fingers open (rad).'), tipBead: K(0.012, 0, 0.1, 'The polyp bead at a finger\'s end (m; 0 none).') },
  build(ctx) {
    const { frames, knobs: k, rng } = ctx, curve = curveOf(ctx), tips = tipsOf(frames), strands = [], beads = [];
    for (let i = 0; i < k.coralTips && tips.length; i++) {
      const f = tips[(rng() * tips.length) | 0], d = f.dir, side = sideOf(d), up2 = norm(cross(d, side));
      for (let q = 0; q < k.tipFingers; q++) {
        const a = rng() * 6.283 + q * 2.1, o = k.tipSpread * (0.5 + 0.5 * rng()), L = k.tipLength * (0.6 + 0.4 * rng()), dir = norm(add(mul(d, Math.cos(o)), mul(add(mul(side, Math.cos(a)), mul(up2, Math.sin(a))), Math.sin(o))));
        const e = add(f.p, mul(dir, L)), pts = curve([f.p, add(lerp3(f.p, e, 0.5), V(0, L * 0.12, 0)), e], 6), r0 = Math.max(f.r * 0.7, 0.0015);
        strands.push({ pts, r: pts.map((_, j) => r0 * (1 - 0.7 * j / 5)) }); if (k.tipBead > 0) beads.push({ p: e, s: k.tipBead * (0.7 + 0.5 * rng()), hang: 0, rnd: rng() });
      }
    }
    return { strands, beads };
  },
};
export const TIP_LIGHTS = {
  id: 'tipLights', from: 'ours', title: 'Tip lights', doc: 'Small glowing lights on the tips, a few bright and most faint, lit from inside by the shader (no scene lights are added).',
  knobs: { tipLights: K(0, 0, 400, 'Glowing tip lights (0 none).', 'integer'), tipLightSize: K(0.02, 0.004, 0.15, 'Light radius (m).'), tipLightPower: K(1.4, 0, 6, 'How bright the brightest is.') },
  build(ctx) {
    const { frames, knobs: k, rng } = ctx, tips = tipsOf(frames), lights = [];
    for (let i = 0; i < k.tipLights && tips.length; i++) { const f = tips[(rng() * tips.length) | 0], x = rng(); lights.push({ p: add(f.p, mul(f.dir, k.tipLightSize * 0.6)), r: k.tipLightSize * (0.6 + 0.6 * rng()), power: k.tipLightPower * (x < 0.15 ? 1 : 0.2 + 0.4 * rng()) }); }
    return { lights };
  },
};
export const FINE_BLOOM = {
  id: 'fineBloom', from: 'ours', title: 'Fine bloom', doc: 'Tiny blooms on the tips: a ring of flat petals round a bead, in the colours of the tree.',
  knobs: { bloom: K(0, 0, 1500, 'Tips that carry a bloom (0 none).', 'integer'), bloomSize: K(0.03, 0.005, 0.2, 'Bloom radius (m).'), petals: K(5, 3, 9, 'Petals per bloom.', 'integer') },
  build(ctx) {
    const { frames, knobs: k, rng } = ctx, tips = tipsOf(frames), blobs = [], beads = [];
    for (let i = 0; i < k.bloom && tips.length; i++) {
      const f = tips[(rng() * tips.length) | 0], d = f.dir, side = sideOf(d), up2 = norm(cross(d, side)), c = add(f.p, mul(d, k.bloomSize * 0.4)), sz = k.bloomSize * (0.7 + 0.6 * rng()), a0 = rng() * 6.283, rn = rng();
      for (let q = 0; q < k.petals; q++) { const a = a0 + q / k.petals * 6.283; blobs.push({ p: add(c, mul(add(mul(side, Math.cos(a)), mul(up2, Math.sin(a))), sz * 0.55)), s: sz * 0.5, rot: [a, 0, 0], sy: sz * 0.14, rnd: rn }); }
      beads.push({ p: c, s: sz * 0.22, hang: 0, rnd: rn });
    }
    return { blobs, beads };
  },
};

const randRot = (rng) => [rng() * 6, rng() * 6, rng() * 6];
/* the first lobe half a ball past the tip, each next lobe 1.15 of a ball on in a random direction, a little smaller); draws per lobe size, three turns, squash, rnd, then the step */
export function pomCluster(c, tip, dir, rng) {
  const out = [], nl = 1 + ((rng() * c.pomLobes) | 0); let p = add(tip, mul(dir, c.pomSize * 0.5));
  for (let k = 0; k < nl; k++) {
    const s = c.pomSize * (0.6 + 0.45 * rng()) * (k ? 0.85 : 1); out.push({ p, s, rot: randRot(rng), sy: s * (0.85 + 0.25 * rng()), rnd: rng() });
    p = add(p, mul(norm(V(rng() - 0.5, (rng() - 0.3) * 0.8, rng() - 0.5)), s * 1.15));
  }
  return out;
}
export const POM_TIPS = {
  id: 'pomTips', from: 'blossom', title: 'Pom-pom tips', doc: 'His Blossom River pom-pom balls on the chosen branch tips: cauliflower florets and fine curls, lit through at the rim; one to a few lobes merged into each ball.',
  main: ['pomTips', 'pomSize', 'pomLobes'], on: 60, labels: { pomTips: 'Tips', pomSize: 'Ball size', pomLobes: 'Cluster', pomColour: 'Colour' },
  knobs: { pomTips: K(0, 0, 2000, 'Tips that carry a pom-pom ball (0 none).', 'integer'), pomSize: K(0.06, 0.01, 1.5, 'Ball lobe radius (m).'), pomLobes: K(3, 1, 6, 'Most lobes merged into one ball (the cluster).', 'integer'),
    pomColour: K('#faf2e2', undefined, undefined, 'Ball fibre colour (lit tips); the shade between the curls follows it.', 'color') },
  build(ctx) {
    const { frames, knobs: k, rng } = ctx, tips = tipsOf(frames), poms = [];
    for (let i = 0; i < k.pomTips && tips.length; i++) { const f = tips[(rng() * tips.length) | 0]; poms.push(...pomCluster(k, f.p, f.dir, rng)); }
    return { poms };
  },
};
export const COTTON_PUFFS = {
  id: 'cottonPuffs', from: 'ours', title: 'Cotton puffs', doc: 'Cotton wool puffs on the chosen tips: lumpy lobes with a soft fibrous edge, lit through by the sun (recipes/cotton.js, the member the cotton wool carpet uses).',
  main: ['cottonTips', 'cottonSize', 'cottonLobes'], on: 60, labels: { cottonTips: 'Tips', cottonSize: 'Puff size', cottonLobes: 'Lobes', cottonColour: 'Colour' },
  knobs: { cottonTips: K(0, 0, 2000, 'Tips that carry a cotton puff (0 none).', 'integer'), cottonSize: K(0.08, 0.01, 1.5, 'Puff radius (m).'), cottonLobes: K(3, 1, 6, 'Lumps merged into each puff.', 'integer'),
    cottonColour: K('#f6f2ea', undefined, undefined, 'Cotton colour; the shade underneath follows it.', 'color') },
  build(ctx) {
    const { frames, knobs: k, rng } = ctx, tips = tipsOf(frames), cotton = [];
    for (let i = 0; i < k.cottonTips && tips.length; i++) { const f = tips[(rng() * tips.length) | 0], s = k.cottonSize * (0.7 + 0.6 * rng()); cotton.push({ p: add(f.p, mul(f.dir, s * 0.6)), s, rot: randRot(rng), rnd: rng() }); }
    return { cotton };
  },
};

/* the first eight: the Parts row's own table (web/build-parts.js PART_MAIN) knows these. read part.main, part.on, part.labels and list TREE_PARTS_ALL */
export const TREE_PARTS = [ROPE_TRUNK, TENTACLE_LIMBS, BEAD_PUFFS, BEAD_TIPS, BEAD_THREADS, CORAL_TIPS, TIP_LIGHTS, FINE_BLOOM];
/* every part, the registry the engines use */
export const TREE_PARTS_ALL = [...TREE_PARTS, POM_TIPS, COTTON_PUFFS];
