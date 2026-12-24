// Recipes 9 and 10: A "anemone-sweep": the sweeping wave. METHOD 1 (built): a SPINE CURVE that lies along the ground for its tail and curves up into the body. At stations along it a circle (here an ellipse, flattened in the spine's plane so the body is a sheet) oriented to the spine (frames along the curve), its radius given by a PROFILE RAMP: a thin tail growing into a wide flaring top. N points on each circle; the corresponding points of all the circles are connected by LINES that follow the spine ("loft lines": each is one solver strand through the stations), and each line is swept as a thick tube: a dense ribbed body with fine grooves between the lines. At the top rim a FLARED FRINGE of fine tendrils (child strands of the line tips). Vellum-like animation of the lines: the shared wind, breathing, a slight sway of the raised part (wind grows along the body, so the tail on the ground stays put). METHOD 2: a tapered cylinder dropped with physics so it bends under gravity into the sweep, then shortest paths over its surface from the bottom ring to the top ring (ribpaths.js) -> lines -> tubes. It gives the same body with a physical, not authored, bend. C "anemone-cone": the small cone anemones: exactly the same, with other circles: the BOTTOM circle larger than the top. With a straight spine the construction is a REVOLVE: one vertical profile line shaped like the silhouette, copied round the circle (one per point), each extruded: the ribbed effect; the line curves outward at its tip into the little flared peak. Presets give several proportions for scattering. One generator, three spines (lying sweep, upright, straight) and one profile ramp; the cap (none / inward funnel) and the fringe are options. G "anemone-bulb": the green bulb creatures: one slightly curved line, revolved with a profile (a bulge at the top, narrow in the middle, widening a lot at the base); ribs as LINES (the loft lines) or as a cheap BUMP (smooth rounded ribbons with grooved normals: the pillow sweep); an optional dark mouth/eye on top (the funnel cap, shallow); BUDS: from the spine another line branches out and grows a little sibling bulb on the side (child strands of the parent's lines, so it sways with it; its own breathing rate). B "anemone-mouth": the upright tube with the spiral, eye-like mouth. The same construction (spine, circles, loft lines, tubes) but UPRIGHT, and from the outer circle at the top the lines continue INWARD toward the spine along a concave funnel (a depth ramp), swept as tubes that thin toward the centre, with an optional spiral twist, a dark core where they meet, a ring of fine orange tendrils on the rim; breathing pulses the mouth.
import { TAU, v3, catmull, resample, clamp, smooth, mixHex } from './util.js';
import { fitProxy } from './scatter.js';
import { flagNoRandom } from './norandom.js';

const CONE = {
  baseRadius: { type: 'number', default: 0.34, min: 0.1, max: 0.7, desc: 'radius of the bottom circle relative to the height (larger than the top: a cone)' },
  topRadius:  { type: 'number', default: 0.1, min: 0.03, max: 0.4, desc: 'radius of the top circle relative to the height' },
  tipFlare:   { type: 'number', default: 1.45, min: 1, max: 2.4, desc: 'how far the lines curve outward at their ends: the little flared peak' },
  lean:       { type: 'number', default: 0.04, min: 0, max: 0.4, desc: 'how far the top leans from the base (relative to the height)' },
};
const BULB = {
  baseRadius: { type: 'number', default: 0.46, min: 0.15, max: 0.8, desc: 'radius at the base relative to the height (it widens a lot)' },
  waist:      { type: 'number', default: 0.13, min: 0.05, max: 0.3, desc: 'radius at the narrow middle' },
  bulbRadius: { type: 'number', default: 0.27, min: 0.1, max: 0.5, desc: 'radius of the bulge at the top' },
  lean:       { type: 'number', default: 0.06, min: 0, max: 0.4, desc: 'how far the top leans from the base (relative to the height)' },
  ribs:       { type: 'string', default: 'lines', enum: ['lines', 'bump'], desc: "ribs as separate lines (near / hero) or as grooved ribbons with a bump normal (cheap, far)" },
  eye:        { type: 'number', default: 1, min: 0, max: 1, desc: '1 = a dark mouth / eye on the top (a shallow funnel)' },
  buds:       { type: 'integer', default: 2, min: 0, max: 5, desc: 'little sibling bulbs growing from the side of the spine' },
  budSize:    { type: 'number', default: 0.42, min: 0.2, max: 0.7, desc: 'bud height relative to the main body' },
};
const COMMON = {
  lines:      { type: 'integer', default: 72, min: 16, max: 160, desc: 'points on each circle = loft lines (more = a denser, finer ribbed body)' },
  flare:      { type: 'number', default: 1.0, min: 0.5, max: 1.8, desc: 'how wide the top circle is (relative to the default for this shape)' },
  tailRadius: { type: 'number', default: 0.09, min: 0.01, max: 0.15, desc: 'radius of the circle at the thin end, as a share of the height' },
  rampPow:    { type: 'number', default: 1.3, min: 0.8, max: 3, desc: 'how late the radius grows (higher = a thin tail for longer, then a sudden flare)' },
  flatten:    { type: 'number', default: 0.4, min: 0.25, max: 1, desc: 'thickness of the body in the spine plane relative to its width (1 = round tube)' },
  cover:      { type: 'number', default: 1.05, min: 0.7, max: 1.4, desc: 'line thickness so neighbours just touch (lower = visible grooves)' },
  tendrils:   { type: 'integer', default: 72, min: 0, max: 160, desc: 'fringe tendrils at the top rim' },
  tendrilLen: { type: 'number', default: 0.22, min: 0.05, max: 0.7, desc: 'tendril length relative to the height' },
  tendrilThick:{ type: 'number', default: 0.012, min: 0.004, max: 0.04, unit: 'm', desc: 'tendril radius once it has left the lip (it tapers from here)' },
  tendrilRoot: { type: 'number', default: 1, min: 0, max: 1.5, desc: 'how thick a tendril is where it leaves the lip, as a share of the rib width there: 1 = it continues the rib and thins out, so it grows out of the body; 0 = a thin hair stuck on the rim' },
  sway:       { type: 'number', default: 1, min: 0, max: 3, desc: 'wind on the raised part' },
  breathe:    { type: 'number', default: 1, min: 0, max: 3, desc: 'breathing: a slow pulse along the lines' },
  fuseRadius: { type: 'number', default: 0, min: 0, max: 0.2, unit: 'm', desc: 'fringe tendrils closer than this may fuse (0 = off)' },
  colorBase:  { type: 'color', default: '#2f7690', desc: 'the thin end (teal blue)' },
  colorMid:   { type: 'color', default: '#c27440', desc: 'the body (orange)' },
  colorTop:   { type: 'color', default: '#e8b588', desc: 'the top (peach)' },
  glow:       { type: 'number', default: 0.5, min: 0, max: 4, desc: 'a little emissive glow on the fringe' },
  glowColor:  { type: 'color', default: '#ffd9b0', desc: 'colour of the glow' },
  rim:        { type: 'number', default: 0.18, min: 0, max: 2, desc: 'fresnel rim light' },
};
const TILT = {
  tilt:       { type: 'number', default: 0, min: 0, max: 80, unit: 'deg', vary: 0, desc: 'lean the whole body over toward its aim (the proxy yaw: the direction it faces)' },
  curl:       { type: 'number', default: 0, min: 0, max: 150, unit: 'deg', vary: 0, desc: 'bend the top over toward the aim like a neck: about 90 turns the opening sideways, to face a viewer standing in that direction' },
};
const MOUTH = {
  spiral:     { type: 'number', default: 1.1, min: 0, max: 3, unit: 'turns', desc: 'how far the inward lines twist round as they spiral into the mouth' },
  mouthDepth: { type: 'number', default: 0.9, min: 0.2, max: 1.6, desc: 'depth of the funnel relative to the top circle radius' },
  mouthStart: { type: 'number', default: 0.07, min: 0.02, max: 0.3, desc: 'radius where the inward lines end, as a share of the rim radius (the dark core)' },
  colorCore:  { type: 'color', default: '#0b1b26', desc: 'the dark centre of the mouth' },
  colorFunnel:{ type: 'color', default: '#3c8aa0', desc: 'the funnel between rim and core (blue-teal)' },
};

/** Bend a spine (points [x, y, 0] in the spine plane, x toward the aim, y up): every segment turns toward +x by tilt (the whole body) plus curl (growing toward the top, so the neck rolls over), lengths kept. */
function bendSpine(dense, tilt, curl) {
  if (!tilt && !curl) return dense;
  let L = 0; for (let i = 1; i < dense.length; i++) L += Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]);
  const out = [dense[0].slice()]; let acc = 0;
  for (let i = 1; i < dense.length; i++) {
    const dx = dense[i][0] - dense[i - 1][0], dy = dense[i][1] - dense[i - 1][1], l = Math.hypot(dx, dy), u = (acc + l / 2) / (L || 1), a = tilt + curl * Math.pow(smooth(0.15, 1, u), 1.3), c = Math.cos(a), sn = Math.sin(a), p = out[i - 1];
    out.push([p[0] + dx * c + dy * sn, Math.max(p[1] - dx * sn + dy * c, 0.012), 0]); acc += l;
  }
  return out;
}
const RAD = Math.PI / 180;
function spineFor(kind, H, Lh, tailR, topR, P, S) {
  const bend = (dense) => (kind === 'bud' ? dense : bendSpine(dense, (P.tilt ?? 0) * RAD, (P.curl ?? 0) * RAD));
  if (kind === 'bulb' || kind === 'bud') {
    const L = P.lean * H, ctrl = kind === 'bud' ? [[0, 0], [0.14 * H, 0.2 * H], [0.3 * H, 0.56 * H], [0.34 * H, H]] : [[0, 0.02], [L * 0.3, 0.3 * H], [L * 0.8, 0.65 * H], [L, H]], dense = bend(Array.from({ length: 80 }, (_, i) => { const p = catmull(ctrl, i / 79); return [p[0], p[1], 0]; })), rs = resample(dense, S).pts;
    const c = [P.baseRadius, P.baseRadius * 0.62, P.waist, P.bulbRadius, P.bulbRadius * 0.8].map((x) => [x * H * P.flare]);
    return { pts: rs, rad: (s) => Math.max(catmull(c, s)[0], 0.008) };
  }
  if (kind === 'cone') {
    const lean = P.lean * H, ctrl = [[0, 0.02], [lean * 0.25, 0.34 * H], [lean * 0.7, 0.7 * H], [lean, H]], dense = bend(Array.from({ length: 80 }, (_, i) => { const p = catmull(ctrl, i / 79); return [p[0], p[1], 0]; })), rs = resample(dense, S).pts;
    const c = [P.baseRadius, P.baseRadius * 0.8, P.baseRadius * 0.55, P.topRadius, P.topRadius * 0.9, P.topRadius * P.tipFlare].map((x) => [x * H]);
    return { pts: rs, rad: (s) => Math.max(catmull(c, s)[0], 0.01) };
  }
  // control points in the spine plane (x along the tail direction, 0 at the proxy centre; y up)
  const ctrl = kind === 'sweep'
    ? [[-Lh, 0.02 + tailR * H], [-0.7 * Lh, 0.03 + tailR * H * 1.1], [-0.38 * Lh, 0.1 * H], [-0.14 * Lh, 0.36 * H], [0.0, 0.66 * H], [0.06 * H, 0.88 * H], [0.16 * H, H]]
    : [[-0.06 * H, 0.02], [-0.045 * H, 0.14 * H], [-0.01 * H, 0.32 * H], [0.03 * H, 0.52 * H], [0.07 * H, 0.76 * H], [0.03 * H, H]];
  const dense = kind === 'sweep' ? Array.from({ length: 120 }, (_, i) => { const p = catmull(ctrl, i / 119); return [p[0], p[1], 0]; }) : bend(Array.from({ length: 120 }, (_, i) => { const p = catmull(ctrl, i / 119); return [p[0], p[1], 0]; })), rs = resample(dense, S).pts;
  const rad = kind === 'sweep'
    ? (s) => tailR * H + (topR - tailR * H) * Math.pow(s, P.rampPow) + 0.22 * topR * smooth(0.78, 1, s) ** 1.2
    : (s) => { const c = [0.46, 0.3, 0.26, 0.255, 0.3, 0.36].map((x) => x * H * P.flare / 0.9); const q = catmull(c.map((x) => [x]), s)[0]; return Math.max(q, tailR * H); };
  if (kind === 'sweep') for (let k = 0; k < rs.length; k++) rs[k][1] = Math.max(rs[k][1], rad(k / S) * P.flatten * 0.9 + 0.012);       // a tail that lies on the ground, not in it
  return { pts: rs, rad };
}

function makeRecipe(kind) {
  const isMouth = kind === 'mouth', isCone = kind === 'cone', isBulb = kind === 'bulb', schema = flagNoRandom({ ...COMMON, ...(isMouth || isBulb ? MOUTH : {}), ...(isCone ? CONE : {}), ...(isBulb ? BULB : {}), ...(isMouth || isCone || isBulb ? TILT : {}) }, 'anemone');
  if (isBulb) { Object.assign(schema, { flatten: { ...schema.flatten, default: 1 }, lines: { ...schema.lines, default: 48 }, tendrils: { ...schema.tendrils, default: 20 }, tendrilLen: { ...schema.tendrilLen, default: 0.07 }, rampPow: { ...schema.rampPow, default: 1 }, colorBase: { ...schema.colorBase, default: '#2a5a22', desc: 'the base (deep green)' }, colorMid: { ...schema.colorMid, default: '#6c9a2c', desc: 'the body (green)' }, colorTop: { ...schema.colorTop, default: '#cadb62', desc: 'the highlights (yellow-lime)' },
    spiral: { ...schema.spiral, default: 0.35 }, mouthDepth: { ...schema.mouthDepth, default: 0.35 }, mouthStart: { ...schema.mouthStart, default: 0.2 }, colorCore: { ...schema.colorCore, default: '#0b1a0a' }, colorFunnel: { ...schema.colorFunnel, default: '#35641c' }, cover: { ...schema.cover, default: 1.0 } }); }
  if (isCone) { schema.flatten.default = 1; schema.lines.default = 56; schema.tendrils.default = 36; schema.tendrilLen.default = 0.1; schema.rampPow.default = 1; schema.colorBase.default = '#3a7288'; schema.colorMid.default = '#b86e3c'; schema.colorTop.default = '#dfa374'; schema.cover.default = 1.0; }
  if (isMouth) { schema.flatten.default = 1; schema.lines.default = 80; schema.tendrils.default = 64; schema.tendrilLen.default = 0.16; schema.colorBase.default = '#2c6f88'; schema.colorMid.default = '#b86e3c'; schema.colorTop.default = '#d98f58'; schema.rampPow.default = 1; }
  const meta = { id: isMouth ? 'anemone-mouth' : isCone ? 'anemone-cone' : isBulb ? 'anemone-bulb' : 'anemone-sweep', label: isMouth ? 'Mouth' : isCone ? 'Cones' : isBulb ? 'Bulbs' : 'Sweep', S: isCone ? 10 : 12, hideProxy: true, proxyTint: '#0b2a30', tags: isBulb ? ['bulb', 'bud', 'green', 'pod', 'sprout', 'creature'] : isCone ? ['cone', 'peak', 'tulip', 'small', 'anemones'] : isMouth ? ['mouth', 'funnel', 'eye', 'spiral', 'tube', 'upright'] : ['sweep', 'wave', 'flowing', 'fringe', 'ribbed', 'sheet'],
    note: isBulb ? 'A curved line revolved with a profile: wide base, narrow waist, bulge on top, a dark eye, and little sibling buds branching off the side.' : isCone ? 'The same generator with the bottom circle wider than the top: a revolved profile line, curving outward at the tip into a little flared peak.' : isMouth ? 'The same construction upright, with the lines continuing inward along a concave funnel into a dark, spiralling mouth.' : 'A spine along the ground curving up, circles of growing radius, lines connecting their points, each swept as a tube: a ribbed wave with a fringe.' };

  function build({ proxy, params: P, rng, S, q = 1 }) {
    const f = fitProxy(proxy), lying = f.kind === 'box' && f.h < 0.6 * Math.max(f.w, f.d), out = [], M = Math.max(12, Math.round(P.lines * Math.sqrt(q))), sway = P.sway, net = P.fuseRadius > 0 ? 1 : 0, hasCap = isMouth || (isBulb && P.eye > 0.5);
    const H0 = isBulb ? Math.max(f.H, f.R * 1.3) : isCone ? Math.max(f.H, f.R * 1.1) * (0.85 + 0.35 * rng()) : isMouth ? Math.max(f.H, f.R * 1.6) : lying ? Math.max(f.w, f.d) * 0.5 : Math.max(f.H, f.R * 1.2);
    const Lh0 = isBulb ? 0.2 * H0 : isCone ? 0.3 * H0 : isMouth ? 0.5 * H0 : lying ? Math.max(f.w, f.d) * 0.95 : Math.max(f.R * 3.2, H0 * 1.1);
    const thAuto = f.kind === 'box' ? (f.w >= f.d ? 0 : Math.PI / 2) + (rng() < 0.5 ? 0 : Math.PI) : rng() * TAU, th0 = Number.isFinite(proxy.yaw) ? proxy.yaw : thAuto;   // proxy.yaw: the azimuth it faces / leans / curls toward, [cos yaw, 0, sin yaw] (atan2(dz, dx)); without it, a random one per proxy id (a lying box: along its long side)

    /** one body (the main one, or a bud): spine, rings, loft lines, the funnel cap, the fringe. spec: { sk: spine kind, origin, th, H, Lh, parent?: { gi, pt }, level } */
    const body = (spec) => {
      const { sk, origin, th, H, Lh } = spec, dv = [Math.cos(th), 0, Math.sin(th)], sv = [-Math.sin(th), 0, Math.cos(th)], lvl = spec.level ?? 0, mine = [];
      const topR = (isCone ? 0.1 : isMouth ? 0.36 : 0.4) * H * P.flare, sp = spineFor(sk, H, Lh, P.tailRadius, topR, P, S);
      const W = (lx, ly, lz) => [origin[0] + dv[0] * lx + sv[0] * lz, origin[1] + ly, origin[2] + dv[2] * lx + sv[2] * lz];                  // spine-plane coordinates -> world
      const tan = sp.pts.map((p, k) => { const a = sp.pts[Math.max(k - 1, 0)], b = sp.pts[Math.min(k + 1, S)]; return v3.norm([b[0] - a[0], b[1] - a[1], 0]); });
      const nrm = tan.map((t) => [-t[1], t[0], 0]), ring = (k, phi) => { const r = sp.rad(k / S), c = sp.pts[k], ca = Math.cos(phi), sa = Math.sin(phi); return { p: [c[0] + nrm[k][0] * sa * r * P.flatten, c[1] + nrm[k][1] * sa * r * P.flatten, ca * r], r }; };
      const lineW = (r) => (Math.PI * r * (1 + P.flatten) * 0.5 / M) * P.cover, tips = [], pAttach = spec.parent?.pt;                       // half-width of one line so that neighbours touch
      for (let j = 0; j < M; j++) {
        const phi = (j + 0.03 * (rng() - 0.5)) / M * TAU, rest = new Float32Array((S + 1) * 4), p0 = ring(0, phi).p, w0 = W(p0[0], p0[1], p0[2]), ref = pAttach ?? w0;
        for (let k = 0; k <= S; k++) { const rg = ring(k, phi), w = W(rg.p[0], rg.p[1], rg.p[2]); rest.set([w[0] - ref[0], w[1] - ref[1], w[2] - ref[2], lineW(rg.r)], k * 4); }
        const gi = out.length;
        out.push({ root: ref, rest, level: lvl, parent: spec.parent ? spec.parent.gi : undefined, attachU: spec.parent ? spec.parent.u : 0, axis: [origin[0], origin[2]], around: M, sideAng: (() => { const m = ring(S >> 1, phi).p, wm = W(m[0], m[1], m[2]); return Math.atan2(wm[2] - origin[2], wm[0] - origin[0]) + Math.PI / 2; })(), group: spec.bud ? 'bud' : 'line', rand: rng(), phase: rng() * TAU, rank: rng() * 0.98, stiff: 0.12, windK: (spec.bud ? 0.9 : 0.55) * sway, damp: 0.93, wobble: 0.35 });
        const end = ring(S, phi), wEnd = W(end.p[0], end.p[1], end.p[2]); tips.push({ gi, phi, wEnd, end }); mine.push(gi);
      }
      if (hasCap) {                                                                               // the funnel: from every rim point inward and down toward the spine, spiralling
        const tT = tan[S], nT = nrm[S], rimR = sp.rad(1), depth = P.mouthDepth * rimR, r1 = P.mouthStart;
        for (const tp of tips) {
          const rest = new Float32Array((S + 1) * 4), phi0 = tp.phi; let base = null;
          for (let k = 0; k <= S; k++) {
            const u = k / S, rho = rimR * (1 - (1 - r1) * Math.pow(u, 0.85)), d = depth * Math.pow(Math.sin(u * Math.PI / 2), 1.6), ph = phi0 + P.spiral * TAU * Math.pow(u, 1.35);
            const lz = Math.cos(ph) * rho, ln = Math.sin(ph) * rho * P.flatten, c = sp.pts[S], pl = [c[0] + nT[0] * ln - tT[0] * d, c[1] + nT[1] * ln - tT[1] * d, lz], w = W(pl[0], pl[1], pl[2]);
            base = base ?? w; rest.set([w[0] - base[0], w[1] - base[1], w[2] - base[2], Math.max(lineW(rho) * 0.95, 0.0025)], k * 4);
          }
          out.push({ root: tp.wEnd, rest, level: lvl + 1, parent: tp.gi, attachU: S, axis: [origin[0], origin[2]], sideAng: th, group: 'cap', rand: rng(), phase: rng() * TAU, rank: rng() * 0.98, stiff: 0.1, windK: 0.25 * sway, damp: 0.93, wobble: 0.25 });
        }
      }
      const thick = P.tendrilThick, tprof = (t) => thick * (0.2 + 0.8 * Math.pow(1 - t, 0.8)) + thick * 0.5 * smooth(0.82, 0.96, t) * (1 - smooth(0.97, 1, t));   // the tendril's own profile: a fine taper with a small bead at its end
      const T = Math.round(P.tendrils * Math.sqrt(q) * (spec.bud ? 0.5 : 1));                    // the fringe: fine tendrils from the rim tips, leaning outward, curling over
      for (let j = 0; j < T; j++) {
        const tp = tips[Math.floor((j + rng() * 0.6) / Math.max(T, 1) * tips.length) % tips.length], rest = new Float32Array((S + 1) * 4), len = P.tendrilLen * H * (0.4 + 0.9 * rng()), seg = len / S, tT = tan[S], rad = [Math.cos(tp.phi), Math.sin(tp.phi) * P.flatten];
        const collar = Math.max(lineW(tp.end.r) * P.tendrilRoot - tprof(0), 0), wAt = (t) => tprof(t) + collar * (1 - smooth(0, 0.5, t));   // it starts as wide as the rib it grows from (the lip's last ring) and thins to its own profile over the first half
        rest[3] = wAt(0); let dir = v3.norm([tT[0] + nrm[S][0] * rad[1] * 0.3, tT[1] + nrm[S][1] * rad[1] * 0.3, rad[0] * 0.3 + 0.03]), p = [0, 0, 0]; const out0 = isMouth ? 0.28 : 0.22, curl = 0.1 + 0.2 * rng();
        for (let k = 1; k <= S; k++) { const t = k / S; dir = v3.norm([dir[0] + (nrm[S][0] * rad[1] * out0) * t * 0.5, dir[1] - curl * t * t - (isMouth ? 0 : 0.02) + nrm[S][1] * rad[1] * out0 * t * 0.5, dir[2] + rad[0] * out0 * t]); p = v3.add(p, v3.mul(dir, seg)); const wp = [dv[0] * p[0] + sv[0] * p[2], p[1], dv[2] * p[0] + sv[2] * p[2]]; rest.set([wp[0], wp[1], wp[2], wAt(t)], k * 4); }
        out.push({ root: tp.wEnd, rest, level: lvl + 1, parent: tp.gi, attachU: S, axis: [origin[0], origin[2]], sideAng: tp.phi, group: 'tendril', rand: rng(), phase: rng() * TAU, rank: 0.05 + 0.95 * rng(), stiff: 0.02 + 0.015 * rng(), windK: (0.9 + 0.8 * rng()) * sway, gravity: 0.05, damp: 0.96, wobble: 1 + rng(), net, rscale: 1 });
      }
      return { sp, W, ring, mine, dv, sv, th };
    };

    const origin = [f.center[0], f.base[1], f.center[2]], main = body({ sk: kind, origin, th: th0, H: H0, Lh: Lh0 });
    if (isBulb) for (let b = 0; b < P.buds; b++) {                                                  // a branch off the spine grows a little sibling bud on the side: smaller, its own phase
      const u = 0.3 + 0.28 * rng(), k = Math.round(u * S), phi = (b + rng() * 0.6) / Math.max(P.buds, 1) * TAU, j = Math.round(phi / TAU * M) % M, rg = main.ring(k, phi), pt = main.W(rg.p[0], rg.p[1], rg.p[2]);
      const away = Math.atan2(pt[2] - origin[2], pt[0] - origin[0]), Hb = H0 * P.budSize * (0.8 + 0.4 * rng());
      body({ sk: 'bud', origin: pt, th: away, H: Hb, Lh: 0, parent: { gi: main.mine[j], u: k, pt }, level: 1, bud: true });
    }
    return { strands: out, bound: Math.hypot(Lh0, H0) * 1.1 + P.tendrilLen * H0 };
  }

  const fuse = (P) => (P.fuseRadius > 0 ? { radius: P.fuseRadius, prob: 0.25, strength: 0.5 } : null);
  function styles(P, S) {
    const lineCol = { a: P.colorBase, b: mixHex(P.colorBase, P.colorMid, 0.3), c: P.colorMid, d: P.colorTop, vary: 0.22, fade: 0.25 }, fringe = { a: P.colorMid, b: P.colorTop, c: P.colorTop, vary: 0.2, fade: 0 }, glow = { color: P.glowColor, start: 0.6, strength: P.glow, pulse: 0.3, pulseHz: 0.4 };
    const bump = isBulb && P.ribs === 'bump', body = bump ? { kind: 'pillow', cols: 5, depth: 0.3, cover: 1.04, seam: 0.7 } : { kind: 'tube', sides: 6, widthFromRest: true, cover: 1.0 };
    const st = [{ id: 'line', ...body, select: (s) => s.group === 'line', rings: S * 2, pulse: { amp: 0.045 * P.breathe, hz: 0.45 }, color: lineCol, glow: { ...glow, strength: P.glow * 0.2, start: 0.85 }, rim: { color: P.colorTop, strength: P.rim, power: 3 }, surface: { roughness: isBulb ? 0.32 : 0.4 } }];
    if (isBulb && P.buds > 0) st.push({ id: 'bud', ...body, select: (s) => s.group === 'bud', rings: S * 2, pulse: { amp: 0.08 * P.breathe, hz: 0.58 }, color: lineCol, glow: { ...glow, strength: P.glow * 0.2, start: 0.85 }, rim: { color: P.colorTop, strength: P.rim, power: 3 }, surface: { roughness: 0.32 } });
    if (isMouth || (isBulb && P.eye > 0.5)) st.push({ id: 'cap', kind: 'tube', sides: 5, select: (s) => s.group === 'cap', rings: S * 2, widthFromRest: true, cover: 1.0, pulse: { amp: 0.12 * P.breathe, hz: 0.45 }, color: { a: P.colorMid, b: P.colorFunnel, c: P.colorFunnel, d: P.colorCore, vary: 0.2, fade: 0 }, glow: { ...glow, strength: P.glow * 0.15 }, rim: { color: P.colorFunnel, strength: P.rim, power: 3 }, surface: { roughness: 0.35 } });
    st.push({ id: 'tendril', kind: 'tube', sides: 5, select: (s) => s.group === 'tendril', rings: S * 2, widthFromRest: true, cover: 1.0, color: fringe, glow, rim: { color: P.colorTop, strength: P.rim, power: 2.6 }, surface: { roughness: 0.4 } });
    return st;
  }
  return { meta, schema, build, styles, fuse };
}

export const sweep = makeRecipe('sweep'), mouth = makeRecipe('mouth'), cone = makeRecipe('cone'), bulb = makeRecipe('bulb');
bulb.PRESETS = { bumpy: { ribs: 'bump', lines: 40, tendrils: 0, buds: 3 }, mossy: { colorBase: '#26401a', colorMid: '#5f8a28', colorTop: '#b8cf58', eye: 0, buds: 4 }, tall: { baseRadius: 0.34, waist: 0.1, bulbRadius: 0.22, lean: 0.14 } };
/** several cone proportions for scattering (pick by rng per proxy, or by prompt words) */
export const CONE_PRESETS = { tall: { baseRadius: 0.24, topRadius: 0.07, tipFlare: 1.6 }, squat: { baseRadius: 0.46, topRadius: 0.16, tipFlare: 1.3 }, tufted: { baseRadius: 0.3, topRadius: 0.12, tipFlare: 1.9, tendrils: 70, tendrilLen: 0.16 }, leaning: { baseRadius: 0.3, topRadius: 0.09, tipFlare: 1.5, lean: 0.25 } };
cone.PRESETS = CONE_PRESETS;
export default sweep;
