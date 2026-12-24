// Recipe 5: trees. "L-system curves, using what Houdini's own tool does: extruding along the L-system curves and branches, and then the actual curve is animated with the wind." An L-system (lsystem.js, seeded) makes a graph of branch curves; each branch is a STRAND whose root is attached to its parent's curve (the solver keeps it riding the parent and turns its rest shape with the parent's bend), stiffness falls toward the tips, wind sways the trunk a little and the twigs a lot. Sweeps: tapering tube per branch (thick trunk -> thin twigs), optional leaf cards at the tips. LOD thins by branch level: far away the fine twigs drop out and the crown collapses onto its main branches.
import { TAU, v3, resample, clamp, mixHex } from './util.js';
import { fitProxy } from './scatter.js';
import { generate, PRESETS as LSYS } from './lsystem.js';
import { makeDangles } from './dangles.js';

export const schema = {
  preset:     { type: 'string', default: 'stringy', enum: ['stringy', 'coral', 'spiral', 'bouquet'], desc: 'the L-system: stringy trunk with a small crown, branching coral, alien spiral' },
  depth:      { type: 'integer', default: 5, min: 1, max: 6, desc: 'L-system iterations (more = finer branching; coral doubles per step)' },
  angle:      { type: 'number', default: 30, min: 5, max: 80, unit: 'deg', desc: 'branching angle' },
  decay:      { type: 'number', default: 0.62, min: 0.35, max: 0.95, desc: 'child branch length relative to its parent' },
  jitter:     { type: 'number', default: 0.25, min: 0, max: 0.8, desc: 'random variation of angles and lengths' },
  bend:       { type: 'number', default: 0.1, min: 0, max: 0.4, desc: 'how much a trunk wanders' },
  crown:      { type: 'number', default: 1.5, min: 0.3, max: 2, desc: 'crown width relative to the proxy radius (only the width: the height stays the tree\'s own)' },
  tiers:      { type: 'integer', default: 0, min: 0, max: 4, vary: 0, desc: 'whorls of side branches down the upper trunk below the crown, each with its own tufts (stringy only; 0 = a crown at the top only)' },
  thickness:  { type: 'number', default: 0.042, min: 0.004, max: 0.08, unit: 'm', desc: 'trunk radius in metres; with a trunk share (thicknessRel) the trunk follows the height and this sets how thick the first limbs are' },
  thicknessRel:{ type: 'number', default: 0, min: 0, max: 0.2, vary: 0, desc: 'trunk radius at the base as a share of the tree height (a 5 m tree with a 0.5 m trunk: 0.1); 0 = use thickness. The branches follow at radDecay per level' },
  rootFlare:  { type: 'number', default: 0, min: 0, max: 2, vary: 0, desc: 'buttress roots: the trunk spreads into roots that run out along the ground (0 = none, 1 = a natural flare)' },
  foliage:    { type: 'string', default: 'cards', enum: ['cards', 'needles', 'fur'], vary: 0, desc: 'what grows at the branch tips: round leaf cards, tufts of needle blades, or a fur ball of fine hairs' },
  radDecay:   { type: 'number', default: 0.55, min: 0.25, max: 0.9, desc: 'child branch radius relative to its parent' },
  sway:       { type: 'number', default: 1, min: 0, max: 3, desc: 'how much wind moves it' },
  stiffness:  { type: 'number', default: 0.1, min: 0.01, max: 0.4, desc: 'trunk stiffness (twigs are softer)' },
  fibres:     { type: 'integer', default: 10, min: 0, max: 24, desc: 'trunk and main branches drawn as a twisted bundle of this many fibre lines (0 = one plain tube)' },
  fibreTwist: { type: 'number', default: 1.4, min: 0, max: 5, unit: 'turns', desc: 'twist of the fibres along a branch' },
  tufts:      { type: 'integer', default: 3, min: 1, max: 6, desc: 'how full each tip\'s tuft is: leaf cards per tip, or needles x 3 (fur x 6)' },
  dangle:     { type: 'number', default: 0.35, min: 0, max: 1, desc: 'share of branch tips and branch points that hang a line (moss, ribbons)' },
  dangleLen:  { type: 'number', default: 0.3, min: 0.05, max: 1, desc: 'length of a hanging line relative to the tree height' },
  dangleGlue: { type: 'number', default: 0.4, min: 0, max: 1, desc: 'chance that a hanging line is glued at its far end to the nearest other point (a swag)' },
  dangleSag:  { type: 'number', default: 0.3, min: 0, max: 0.8, desc: 'how far a glued line sags' },
  dangleRibbon:{ type: 'number', default: 0, min: 0, max: 1, desc: '1 = hanging lines drawn as flat translucent ribbons, 0 = thin tendrils' },
  leaves:     { type: 'number', default: 1, min: 0, max: 1, desc: 'over 0.5 = foliage at the branch tips (cards, needles or fur), under = bare branches' },
  leafSize:   { type: 'number', default: 0.07, min: 0.02, max: 0.5, unit: 'm', desc: 'leaf card size' },
  colorBase:  { type: 'color', default: '#1b1424', desc: 'bark at the root' },
  colorMid:   { type: 'color', default: '#3b2c4c', desc: 'bark in the crown' },
  colorTip:   { type: 'color', default: '#a58ad0', desc: 'twig tips' },
  leafColor:  { type: 'color', default: '#2c9f86', desc: 'leaf colour' },
  glow:       { type: 'number', default: 1.2, min: 0, max: 6, desc: 'emissive glow at the tips and leaves' },
  glowColor:  { type: 'color', default: '#c8fff0', desc: 'colour of the glow' },
  rim:        { type: 'number', default: 0.5, min: 0, max: 2, desc: 'fresnel rim light' },
};
export const meta = { id: 'tree', note: "L-system branch curves, each one a strand: the wind moves the trunk, the branches add their own sway.", label: 'Trees', S: 6, hideProxy: true, proxyTint: '#111', tags: ['tree', 'trees', 'branch', 'branches', 'coral', 'twig', 'forest', 'lsystem'] };

export function build({ proxy, params: P, rng, S, q = 1 }) {
  const f = fitProxy(proxy), out = [], H = f.kind === 'sphere' ? f.H * 0.95 : f.H, crownR = f.R * P.crown + 0.15, crownRef = f.R * 1.5 + 0.15;
  const tiers = P.preset === 'stringy' ? Math.round(P.tiers ?? 0) : 0, rules = tiers > 0 ? { ...LSYS.stringy.rules, T: [tieredTrunk(tiers)] } : undefined;   // tiers: whorls of crown branches down the upper trunk
  const br = generate(P.preset, { iterations: Math.max(1, Math.round(P.depth - (q < 0.5 ? 1 : 0))), angle: P.angle, decay: P.decay, jitter: P.jitter, bend: P.bend, ...(rules ? { rules } : {}) }, rng);
  let miny = 1e9, maxy = -1e9, rad = 1e-6; for (const b of br) for (const p of b.pts) { miny = Math.min(miny, p[1]); maxy = Math.max(maxy, p[1]); rad = Math.max(rad, Math.hypot(p[0], p[2])); }
  const ya = Number.isFinite(proxy.yaw) ? proxy.yaw : 0;                             // proxy.yaw: turns the whole tree about its vertical axis (the direction its crown leans / its first arm points), [cos yaw, 0, sin yaw]
  if (ya) { const ca = Math.cos(ya), sa = Math.sin(ya); for (const b of br) b.pts = b.pts.map((p) => [p[0] * ca - p[2] * sa, p[1], p[0] * sa + p[2] * ca]); }
  const sc = tiers > 0 ? H / Math.max(maxy - miny, 1e-6) : Math.min(H / Math.max(maxy - miny, 1e-6), crownRef / rad), sh = sc * crownR / crownRef, cx = f.center[0], cz = f.center[2], y0 = f.base[1], maxL = Math.max(...br.map((b) => b.level), 1), idxOf = new Map(), res = [];
  br.forEach((b, i) => { if (b.pts.length < 2) return; const pts = b.pts.map((p) => [p[0] * sh + cx, p[1] * sc + y0, p[2] * sh + cz]); res[i] = resample(pts, S); idxOf.set(i, out.length); out.push(b); });
  const arcOf = (b, ri) => { let a = 0; for (let k = 1; k <= ri && k < b.pts.length; k++) a += v3.len(v3.sub(b.pts[k], b.pts[k - 1])); return a; };
  const lens = br.map((b) => { let a = 0; for (let k = 1; k < b.pts.length; k++) a += v3.len(v3.sub(b.pts[k], b.pts[k - 1])); return a || 1; });
  const strands = [], map = new Map(); let n = 0;
  const limbK = 0.4 * clamp(P.thickness / 0.042, 0.1, 2);                              // with a trunk share the trunk is thicknessRel x height and thickness sets the first limbs (0.042: 0.4 of the trunk, as before); it was dead there
  const trunkK = P.thicknessRel > 0 ? (P.thicknessRel * H) / (1.15 * P.thickness) : 1;      // radius scale of the trunk: its base radius is exactly thicknessRel x height (the style's r0 is 1.15 x thickness)
  br.forEach((b, i) => {
    if (!res[i]) return;
    const pts = res[i].pts, rest = new Float32Array((S + 1) * 4);
    for (let k = 0; k <= S; k++) rest.set([pts[k][0] - pts[0][0], pts[k][1] - pts[0][1], pts[k][2] - pts[0][2], 0.15], k * 4);
    let par = b.parent; while (par >= 0 && !res[par]) par = br[par].parent;
    const attachU = par >= 0 ? clamp(arcOf(br[par], b.attachIdx ?? br[par].pts.length - 1) / lens[par], 0, 1) * S : 0, L = b.level / (maxL + 0.001);
    strands.push({ root: pts[0], rest, level: b.level, parent: par >= 0 ? map.get(par) : -1, attachU, axis: [cx, cz], sideAng: rng() * TAU, group: 'branch', rscale: P.thicknessRel > 0 ? trunkK * (b.level === 0 ? 1 : limbK * Math.pow(P.radDecay, b.level - 1)) : Math.pow(P.radDecay, b.level), rand: rng(), phase: rng() * TAU,
      rank: clamp((b.level + 0.7 * rng()) / (maxL + 1) * 0.92, 0, 0.99), stiff: P.stiffness * Math.pow(0.72, b.level), windK: (0.25 + 0.9 * L) * P.sway, damp: 0.945, wobble: 0.1 + 0.8 * L, gravity: 0, maxLevel: maxL, tip: false });
    map.set(i, n++);
  });
  const leafy = new Set(); for (const s of strands) if (s.level >= Math.max(1, maxL - 1)) leafy.add(s);
  for (const s of strands) s.leaf = leafy.has(s);
  if (P.rootFlare > 0) {                                                                // buttress roots: thick where they leave the trunk, tapering as they run out and down into the ground
    const Rt = P.thicknessRel > 0 ? P.thicknessRel * H : 1.15 * P.thickness, K = 5 + Math.round(2 * P.rootFlare), a0 = rng() * TAU, y00 = f.base[1];
    for (let k = 0; k < K; k++) {
      const a = a0 + (k + 0.5 * (rng() - 0.5)) / K * TAU, dx = Math.cos(a), dz = Math.sin(a), len = Rt * (1.3 + 1.1 * rng()) * (0.7 + 0.5 * P.rootFlare), h0 = Rt * (0.9 + 0.4 * rng()) * (0.6 + 0.4 * P.rootFlare), rest = new Float32Array((S + 1) * 4);
      for (let j = 0; j <= S; j++) { const t = j / S; rest.set([dx * len * t, -h0 * (2 * t - t * t), dz * len * t, 0], j * 4); }
      strands.push({ root: [cx + dx * Rt * 0.35, y00 + h0, cz + dz * Rt * 0.35], rest, level: 0, parent: -1, attachU: 0, axis: [cx, cz], sideAng: a, group: 'root', rscale: Math.max(trunkK * 0.55, 0.2) * (0.85 + 0.3 * rng()), rand: rng(), phase: rng() * TAU, rank: 0.02, stiff: 0.6, windK: 0, damp: 0.9, wobble: 0, gravity: 0, maxLevel: maxL, tip: false });
    }
  }
  if ((P.foliage === 'needles' || P.foliage === 'fur') && P.leaves > 0.5) {   // leaves 0: bare branches whatever the foliage; tufts of needle blades (or a fur ball of hairs) pinned to the branch tips and the last stretch of the leafy branches
    const fur = P.foliage === 'fur', perTip = P.tufts * (fur ? 6 : 3), len0 = P.leafSize * (fur ? 1.8 : 3.2), made = [], maxKept = Math.max(1, ...strands.filter((s) => s.group === 'branch').map((s) => s.level));
    const frame = (t) => { const ref = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], u = v3.norm(v3.cross(t, ref)); return { u, v: v3.cross(t, u) }; };
    const qk = Math.sqrt(q), nOf = (c) => Math.max(1, Math.round(c * qk));
    strands.forEach((s, i) => { if (s.group !== 'branch' || s.level < Math.min(2, maxKept)) return;   /* a shallow tree (depth 3: no level 2) grew no needles at all, so tufts, leaf size and leaves did nothing */                                // every twig of the crown carries tufts; the leafy ones (the last two levels) carry the most
      const tp = (u) => { const k = Math.min(Math.floor(u * S), S - 1), g = u * S - k, q = (c) => s.root[c] + s.rest[k * 4 + c] * (1 - g) + s.rest[(k + 1) * 4 + c] * g; return [q(0), q(1), q(2)]; };
      const tan = v3.norm([s.rest[S * 4] - s.rest[(S - 1) * 4], s.rest[S * 4 + 1] - s.rest[(S - 1) * 4 + 1], s.rest[S * 4 + 2] - s.rest[(S - 1) * 4 + 2]]), { u: fu, v: fv } = frame(tan);
      for (const [au, cnt] of s.leaf ? [[1, perTip], [0.75, perTip * 0.7], [0.5, perTip * 0.5]] : [[0.85, perTip * 0.35], [0.5, perTip * 0.25]]) for (let c = 0, nn = nOf(cnt); c < nn; c++) {
        const ang = (c + rng() * 0.8) / nn * TAU, phi = fur ? Math.acos(1 - 2 * rng()) : (0.45 + 0.55 * rng()) * 1.25, L = len0 * (0.55 + 0.9 * rng()) * (au < 1 ? 0.85 : 1), seg = L / S, rest = new Float32Array((S + 1) * 4);
        let dir = v3.norm(v3.add(v3.mul(tan, Math.cos(phi)), v3.mul(v3.add(v3.mul(fu, Math.cos(ang)), v3.mul(fv, Math.sin(ang))), Math.sin(phi)))), p = [0, 0, 0];
        for (let k = 1; k <= S; k++) { const t = k / S; dir = v3.norm(v3.add(dir, [0, -0.1 * t, 0])); p = v3.add(p, v3.mul(dir, seg)); rest.set([p[0], p[1], p[2], 0], k * 4); }
        made.push({ root: tp(au), rest, level: s.level + 1, parent: i, attachU: au * S, axis: [cx, cz], sideAng: rng() * TAU, group: 'needle', rscale: 1, rand: rng(), phase: rng() * TAU, rank: 0.3 + 0.65 * rng(), stiff: 0.05 + 0.04 * rng(), windK: 0.9 + 0.8 * rng(), damp: 0.95, wobble: 0.5 + rng(), gravity: 0, maxLevel: maxL, tip: false });
      }
    });
    strands.push(...made);
  }
  if (P.dangle > 0) {                                                                 // dots on branch tips and along branches, a line hung from each (docs: dangles)
    const anchors = []; strands.forEach((s, i) => { if (s.level < 1 || s.group !== 'branch') return;
      const tipP = [s.root[0] + s.rest[S * 4], s.root[1] + s.rest[S * 4 + 1], s.root[2] + s.rest[S * 4 + 2]];
      if (s.leaf) anchors.push({ p: tipP, parent: i, attachU: S, level: s.level + 1, rank: s.rank });
      else if (rng() < 0.5) { const u = 0.55 + 0.4 * rng(), k = Math.min(Math.floor(u * S), S - 1), f = u * S - k, q = (c) => s.root[c] + s.rest[k * 4 + c] * (1 - f) + s.rest[(k + 1) * 4 + c] * f; anchors.push({ p: [q(0), q(1), q(2)], parent: i, attachU: u * S, level: s.level + 1, rank: s.rank }); } });
    strands.push(...makeDangles({ anchors, rng, S, length: P.dangleLen * H, density: P.dangle, glueProb: P.dangleGlue, sag: P.dangleSag, group: 'dangle', rscale: 1 }));
  }
  void out;
  return { strands, bound: Math.hypot(crownR, H) * 0.9 };
}

/** the stringy trunk with n whorls below the crown: 6 trunk steps as before, the top n of them each throwing two crown branches (B) 144 degrees apart */
function tieredTrunk(n) { n = Math.max(0, Math.min(4, n)); return 'Fw'.repeat(5 - n) + 'F[&B]//[&B]/w'.repeat(n) + 'FC'; }

export function styles(P, S) {
  const thick = P.thicknessRel > 0, th = P.thickness * 1.0, tipR = thick ? 0.42 : 0.05, tipB = thick ? Math.min(P.radDecay * 0.9, 0.9) : 0.05, rk = thick ? 0.2 : 1, fibreMax = thick ? 1 : 2,   // a thick trunk is the only fibre bundle (over a solid core); the arms and twigs are plain tubes whose ends meet their children's bases
     plain = (s) => s.group === 'branch' && (P.fibres < 2 || s.level >= fibreMax), st = [{ id: 'branch', kind: 'tube', sides: 6, select: plain, rings: S * 2, radius: { r0: th * 1.15, tip: tipB, taper: 0.9 }, color: { a: P.colorBase, b: P.colorMid, c: P.colorTip, vary: 0.2, fade: 0.4 },
    glow: { color: P.glowColor, start: 0.8, strength: P.glow * 0.5, pulse: 0.4, pulseHz: 0.4 }, rim: { color: P.glowColor, strength: P.rim * rk, power: 3 }, surface: { roughness: 0.55 } }];
  if (P.fibres >= 2) st.push({ id: 'fibre', kind: 'tube', sides: thick ? 5 : 4, select: (s) => s.group === 'branch' && s.level < fibreMax, rings: S * 2, bundle: { count: P.fibres, twist: P.fibreTwist, cover: thick ? 1.04 : 0.96 }, radius: { r0: th * 1.15, tip: tipR, taper: 0.9 }, color: { a: P.colorBase, b: P.colorMid, c: P.colorTip, vary: 0.35, fade: 0.4 }, glow: { color: P.glowColor, start: 0.8, strength: P.glow * 0.4, pulse: 0.4, pulseHz: 0.4 }, rim: { color: P.glowColor, strength: P.rim * rk, power: 3 }, surface: { roughness: 0.5 } });
  if (P.dangle > 0) st.push(P.dangleRibbon > 0.5 ? { id: 'dangle', kind: 'ribbon', select: (s) => s.group === 'dangle', rings: S * 2, radius: { r0: 0.022, tip: 0.1, taper: 0.4 }, twist: 1.4, twistNoise: 1.0, face: { wind: 0.3 }, cup: 0.5, color: { a: P.colorTip, b: P.leafColor, c: P.glowColor, vary: 0.3, fade: 0 }, glow: { color: P.glowColor, start: 0.5, strength: P.glow * 0.5, pulse: 0.4, pulseHz: 0.35 }, rim: { color: P.glowColor, strength: P.rim, power: 2.5 }, surface: { roughness: 0.4 }, glass: { opacity: 0.55, fresnel: 0.6, thickness: 0.3, tint: P.leafColor, iridescence: 0.15 }, order: 6 }
    : { id: 'dangle', kind: 'tube', sides: 4, select: (s) => s.group === 'dangle', rings: S * 2, radius: { r0: 0.006, tip: 0.2, taper: 0.5, bulb: 0.004 }, color: { a: P.colorTip, b: P.leafColor, c: P.glowColor, vary: 0.3, fade: 0 }, glow: { color: P.glowColor, start: 0.6, strength: P.glow, pulse: 0.5, pulseHz: 0.35 }, rim: { color: P.glowColor, strength: P.rim * 0.6, power: 2.5 }, surface: { roughness: 0.4 } });
  if (thick && P.fibres >= 2) st.push({ id: 'core', kind: 'tube', sides: 8, select: (s) => s.group === 'branch' && s.level < fibreMax, rings: S * 2, radius: { r0: th * 1.15 * 0.8, tip: tipR, taper: 0.9 }, color: { a: P.colorBase, b: P.colorMid, c: P.colorTip, vary: 0.1, fade: 0.4 }, glow: { color: P.glowColor, start: 0.95, strength: 0, pulse: 0, pulseHz: 0.4 }, rim: { color: P.glowColor, strength: P.rim * rk, power: 3 }, surface: { roughness: 0.55 } });   // fills the hollow inside the ring of fibres
  if (P.rootFlare > 0) st.push({ id: 'root', kind: 'tube', sides: 8, select: (s) => s.group === 'root', rings: S * 2, radius: { r0: th * 1.15, tip: 0.06, taper: 1.0 }, color: { a: P.colorBase, b: P.colorBase, c: P.colorMid, vary: 0.2, fade: 0.2 }, glow: { color: P.glowColor, start: 0.95, strength: 0, pulse: 0, pulseHz: 0.4 }, rim: { color: P.glowColor, strength: P.rim * 0.5 * rk, power: 3 }, surface: { roughness: 0.6 } });
  if (P.foliage === 'needles' && P.leaves > 0.5) st.push({ id: 'needle', kind: 'blade', select: (s) => s.group === 'needle', rings: S + 1, radius: { r0: P.leafSize * 0.14, tip: 0, taper: 0.8 }, cup: 0.4, face: { camera: 0.35 }, color: { a: mixHex(P.leafColor, P.colorMid, 0.35), b: P.leafColor, c: P.glowColor, vary: 0.3, fade: 0.1 }, glow: { color: P.glowColor, start: 0.5, strength: P.glow * 0.25, pulse: 0.5, pulseHz: 0.35 }, rim: { color: P.glowColor, strength: P.rim * 0.4, power: 2 }, surface: { roughness: 0.7 } });
  if (P.foliage === 'fur' && P.leaves > 0.5) st.push({ id: 'needle', kind: 'tube', sides: 3, select: (s) => s.group === 'needle', rings: S + 1, radius: { r0: P.leafSize * 0.045, tip: 0.1, taper: 0.7 }, color: { a: mixHex(P.leafColor, P.colorMid, 0.35), b: P.leafColor, c: P.glowColor, vary: 0.35, fade: 0.1 }, glow: { color: P.glowColor, start: 0.4, strength: P.glow * 0.3, pulse: 0.5, pulseHz: 0.35 }, rim: { color: P.glowColor, strength: P.rim * 0.5, power: 2 }, surface: { roughness: 0.7 } });
  if (P.leaves > 0.5 && (P.foliage ?? 'cards') === 'cards') st.push({ id: 'leaf', kind: 'card', repeat: P.tufts, select: (s) => s.leaf, cardSize: P.leafSize, color: { a: P.leafColor, b: P.leafColor, c: P.leafColor, vary: 0.3, fade: 0 }, glow: { color: P.glowColor, start: 0, strength: P.glow * 0.12, pulse: 0.5, pulseHz: 0.35 },
    rim: { color: P.glowColor, strength: P.rim * 0.4, power: 2 }, surface: { roughness: 0.8 } });
  return st;
}
export default { meta, schema, build, styles };
