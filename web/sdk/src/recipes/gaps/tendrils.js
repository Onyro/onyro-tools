// Gap recipe 7: long, tall, thin TENDRIL clumps. Clumps of 2 to 6 m, very thin strands with fine tips, a slight sway, curling over at the top. The fill between objects and the middle ring: so there is a cheap `detail: 'light'` variant (3-sided tubes, half the rings) and the presets named `...-instance`; one pool draws any number of clumps. One solver chain per tendril (the recipes core), one tube style: the same WGSL as every other tube-drawn recipe (tentacles, grass reeds), no new shader.
import { N, I, C, E, makeGap, strandCreate, gapExtras, mulberry, TAU, v3, clamp } from './kit.js';

export const schema = {
  count:      I(36, 3, 140, 'tendrils in one clump', 'shape', { vary: 0.3 }),
  height:     N(3.6, 0.6, 10, 'mean height of a tendril', 'shape', { unit: 'm', vary: 0.4 }),
  heightVar:  N(0.35, 0, 0.8, 'relative spread of heights', 'shape'),
  spread:     N(0.35, 0.03, 2.5, 'radius of the clump at the ground', 'shape', { unit: 'm', vary: 0.3 }),
  thickness:  N(0.011, 0.002, 0.06, 'radius at the root: very thin', 'shape', { unit: 'm', vary: 0.3 }),
  tipSize:    N(0.05, 0, 0.5, 'tip radius as a share of the root radius (0 = a fine point)', 'shape', { vary: 0.2 }),
  taper:      N(0.85, 0.3, 2.5, 'how fast it thins toward the tip', 'shape', { vary: 0.2 }),
  lean:       N(0.38, 0, 1.3, 'how far the tendrils lean out from the vertical at the base', 'shape', { unit: 'rad' }),
  waviness:   N(0.55, 0, 1.6, 'a slow S in the shape', 'shape'),
  curl:       N(1.7, 0, 3.4, 'how far the top bends over (about 1.6 = horizontal, 3 = a full crook)', 'shape', { unit: 'rad' }),
  curlStart:  N(0.62, 0.2, 0.95, 'where along the length the curl starts', 'shape'),
  curlVar:    N(0.5, 0, 1, 'relative spread of the curl between tendrils', 'shape'),
  detail:     E('full', ['full', 'light'], "'light' = the instance-friendly variant: 3-sided tubes, half the rings", 'detail', { vary: 0 }),
  sway:       N(0.5, 0, 2.5, 'how much of the shared wind reaches them (slight)', 'motion'),
  stiffness:  N(0.045, 0.01, 0.2, 'spring back to the rest shape', 'motion'),
  colorBase:  C('#16808a', 'teal at the root'),
  colorMid:   C('#b86f3a', 'copper in the middle'),
  colorTip:   C('#f4e2c8', 'pale at the tips'),
  glow:       N(0.6, 0, 4, 'glow in the last third', 'light'),
  glowColor:  C('#ffe7c4', 'colour of the glow', 'light'),
  rim:        N(0.55, 0, 2, 'back-light rim', 'light'),
};
const S = 10;
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export const recipe = {
  meta: { id: 'gap-tendrils', label: 'Tendrils', S, hideProxy: true, proxyTint: '#0b2a30', tags: ['tendril', 'tendrils', 'strand', 'strands', 'tall', 'thin', 'filament', 'fibre', 'hair', 'reed', 'curl'], note: 'Clumps of long thin strands that curl over at the top.' },
  schema,
  build({ proxy, params: P, rng, q = 1 }) {
    const c = proxy.pos, sc = proxy.scale ?? 1, n = Math.max(2, Math.round(P.count * Math.sqrt(q))), spread = P.spread * sc, out = [], tips = [], along = [], base = [], up = proxy.up ?? [0, 1, 0];
    const fr = (() => { const u = v3.norm(up), ref = Math.abs(u[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0], a = v3.norm(v3.cross(u, ref)); return { u, a, b: v3.cross(u, a) }; })();
    const o0 = [c[0], c[1] - proxy.height / 2, c[2]];
    for (let i = 0; i < n; i++) {
      const r = spread * Math.sqrt((i + 0.5) / n), az = i * 2.39996 + rng() * 0.5, off = v3.add(v3.mul(fr.a, Math.cos(az) * r), v3.mul(fr.b, Math.sin(az) * r)), root = v3.add(o0, off);
      const out0 = r > 1e-3 ? v3.norm(off) : fr.a, side = v3.cross(fr.u, out0), edge = r / Math.max(spread, 1e-3);
      const L = P.height * sc * (1 + (rng() * 2 - 1) * P.heightVar) * (0.78 + 0.35 * rng()) * (1 - 0.18 * edge), seg = L / S;
      const a0 = P.lean * (0.2 + 0.8 * edge) * (0.55 + 0.9 * rng()), curl = P.curl * (1 - P.curlVar + 2 * P.curlVar * rng()), ph = rng() * TAU, wv = P.waviness * (0.6 + 0.8 * rng()), cs = clamp(P.curlStart + (rng() - 0.5) * 0.2, 0.15, 0.97);
      const rest = new Float32Array((S + 1) * 4); let p = [0, 0, 0];
      for (let k = 1; k <= S; k++) {
        const t = (k - 0.5) / S, ang = a0 + curl * Math.pow(smoothstep(cs, 1, t), 1.35), w = wv * 0.5 * Math.sin(ph + t * 5.2), sw = Math.sin(ph * 1.7 + t * 6.3) * wv * 0.16 * Math.min(t * 3, 1);
        const horiz = v3.add(v3.mul(out0, Math.cos(w)), v3.mul(side, Math.sin(w))), d = v3.norm(v3.add(v3.add(v3.mul(fr.u, Math.cos(ang)), v3.mul(horiz, Math.sin(ang))), v3.mul(side, sw)));
        p = v3.add(p, v3.mul(d, seg)); rest.set([p[0], p[1], p[2], 0], k * 4);
      }
      const gi = out.length, last = [rest[S * 4] - rest[(S - 1) * 4], rest[S * 4 + 1] - rest[(S - 1) * 4 + 1], rest[S * 4 + 2] - rest[(S - 1) * 4 + 2]], rk = rng();
      out.push({ root, rest, level: 0, axis: [c[0], c[2]], sideAng: Math.atan2(side[2], side[0]), group: 'tendril', rand: rng(), phase: rng() * TAU, rank: rk, stiff: P.stiffness * (0.7 + 0.6 * rng()), windK: P.sway * (0.7 + 0.6 * rng()),
        gravity: 0.02, damp: 0.965, wobble: 0.5 + rng() * 0.6, net: 0, rscale: 0.85 + 0.3 * rng() });
      tips.push({ p: v3.add(root, [rest[S * 4], rest[S * 4 + 1], rest[S * 4 + 2]]), up: v3.norm(last), scale: P.thickness * 0.2, rank: rk, track: [[gi, 1]] });
      const vA = 0.3 + 0.55 * rng(), kA = Math.round(vA * S); along.push({ p: v3.add(root, [rest[kA * 4], rest[kA * 4 + 1], rest[kA * 4 + 2]]), up: v3.norm([rest[kA * 4] - rest[(kA - 1) * 4], rest[kA * 4 + 1] - rest[(kA - 1) * 4 + 1], rest[kA * 4 + 2] - rest[(kA - 1) * 4 + 2]]), scale: P.thickness * 0.6, rank: rng(), track: [[gi, kA / S]] });
      if (i % 3 === 0) base.push({ p: root, up: fr.u, scale: P.thickness * 2, rank: rng() });
    }
    const top = tips.reduce((a, t) => v3.add(a, t.p), [0, 0, 0]).map((x) => x / tips.length);
    return { strands: out, bound: Math.hypot(spread, P.height * sc) * 1.15 + 0.5, sockets: { tips, along, base, top: [{ p: top, up: fr.u, scale: spread, rank: 0, track: tips.slice(0, 6).map((t) => t.track[0]) }] } };
  },
  styles(P) {
    const light = P.detail === 'light';
    return [{ id: 'tendril', kind: 'tube', sides: light ? 3 : 5, select: () => true, rings: light ? S : S * 2, radius: { r0: P.thickness, tip: P.tipSize, taper: P.taper },
      color: { a: P.colorBase, b: P.colorMid, c: P.colorTip, vary: 0.2, fade: 0.1 }, glow: { color: P.glowColor, start: 0.7, strength: P.glow, pulse: 0.25, pulseHz: 0.35 }, rim: { color: P.colorTip, strength: P.rim * 0.6, power: 2.6 }, surface: { roughness: 0.38 } }];
  },
  poolOpts: (P) => ({ wobble: 0.05 + 0.03 * Math.min(P.sway, 2), wobbleHz: 0.22 }),
  extras: gapExtras,
};

const PRESETS = {
  tall: { label: 'Tall tendrils', description: 'A clump of long thin teal-to-copper strands with pale tips, swaying slightly and curling over at the top.', tags: ['tendrils', 'tall', 'teal', 'copper', 'curl', 'onyro'], params: {} },
  reeds: { label: 'Copper reeds', description: 'Stiffer, straighter copper strands with a slight lean and a small hook at the tip.', tags: ['reeds', 'copper', 'straight', 'hook'], params: { height: 4.6, curl: 0.9, curlStart: 0.78, lean: 0.22, waviness: 0.25, stiffness: 0.08, count: 30, colorBase: '#7a3a1c', colorMid: '#c47c44', colorTip: '#f2d4b0', glow: 0.3 } },
  crooks: { label: 'Giant crooks', description: 'Very tall strands that arch and curl over like shepherd crooks.', tags: ['crook', 'giant', 'arch', 'curl'], params: { height: 6.4, curl: 2.8, curlStart: 0.5, lean: 0.5, count: 24, thickness: 0.016, spread: 0.55, colorBase: '#0e5f6a', colorMid: '#c07a48', colorTip: '#fff0da', sway: 0.7 } },
  fill: { label: 'Fill tendrils', description: 'Short fine tendrils, a dense soft fill for between objects.', tags: ['fill', 'dense', 'fine', 'short'], params: { height: 2.2, count: 60, thickness: 0.006, spread: 0.45, curl: 1.4, lean: 0.45, tipSize: 0.03 } },
  'fill-instance': { label: 'Fill tendrils, instance', description: 'The light variant of the fill: 3-sided tubes and fewer, slightly thicker strands. Place hundreds.', tags: ['fill', 'instance', 'light', 'middle ring'], params: { height: 2.4, count: 16, thickness: 0.013, spread: 0.35, curl: 1.4, lean: 0.45, tipSize: 0.04, detail: 'light', glow: 0.25 } },
  'tall-instance': { label: 'Tall tendrils, instance', description: 'The light variant of the tall clump for the middle ring: 3-sided tubes, a third of the strands.', tags: ['tall', 'instance', 'light', 'middle ring'], params: { count: 14, thickness: 0.015, detail: 'light', glow: 0.3 } },
  blossom: { label: 'Blossom tips', description: 'Slim tendrils in pink and cream, made to carry a blossom at each tip (compose: tips).', tags: ['blossom', 'pink', 'tips', 'carrier'], params: { height: 3.2, count: 18, curl: 1.1, colorBase: '#2c7a72', colorMid: '#d98aa0', colorTip: '#fff1ea', glow: 0.5, glowColor: '#ffd6e0' } },
};

export const tendrils = makeGap({
  id: 'gap-tendrils', label: 'Tendrils', note: recipe.meta.note, tags: recipe.meta.tags, group: 'Tendrils', roles: ['tendril', 'filament', 'reed', 'stalk', 'fill', 'strand', 'hair', 'thread'],
  schema, presets: PRESETS, create: strandCreate(recipe, (P) => ({ radius: P.spread, height: P.height })),
});
tendrils.recipe = recipe;
export default tendrils;
