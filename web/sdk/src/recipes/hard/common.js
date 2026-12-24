// Shared pieces of the hard-surface families: schema helpers, seeded variation, the wheel, lamps, LOD resolution tables.
import { P, ANIM, T, TAU, lerp, clamp } from './kit.js';
import { mulberry32Raw } from '../../attrs/noise.js';

export const num = (d, min, max, desc, o = {}) => ({ type: 'number', default: d, min, max, desc, ...o });
export const int = (d, min, max, desc, o = {}) => ({ type: 'integer', default: d, min, max, desc, ...o });
export const col = (d, desc, o = {}) => ({ type: 'color', default: d, desc, ...o });
export const en = (d, list, desc, o = {}) => ({ type: 'string', enum: list, default: d, desc, ...o });

/** mulberry32: a seeded generator. */
export const rngOf = (s) => mulberry32Raw(s);
export const hash32 = (...parts) => { let h = 0x811C9DC5; for (const p of parts) { const s = String(p); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } h ^= 0x9e; h = Math.imul(h, 0x01000193); } h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); h ^= h >>> 12; return h >>> 0; };

export const defaultsOf = (schema) => Object.fromEntries(Object.entries(schema).map(([k, d]) => [k, d.default]));
/** Fill defaults, clamp numbers to their range, drop unknown keys (the same contract as the strand recipes' validate). */
export function validateWith(schema, params = {}) {
  const out = {};
  for (const [k, d] of Object.entries(schema)) {
    let v = params[k] ?? d.default;
    if (d.type === 'number' || d.type === 'integer') { v = +v; if (!Number.isFinite(v)) v = d.default; v = clamp(v, d.min ?? -Infinity, d.max ?? Infinity); if (d.type === 'integer') v = Math.round(v); }
    else if (d.enum && !d.enum.includes(v)) v = d.default;
    out[k] = v;
  }
  return out;
}
/** Deterministic variation inside the schema's ranges: every numeric parameter moves by `amount` x its `vary` share of the range (default 0.25; 0 freezes it); colours shift in hue/lightness when `vary` is set. */
export function variantWith(schema, base, seed, amount = 0.5) {
  const r = rngOf(hash32('variant', seed)), out = { ...base };
  for (const [k, d] of Object.entries(schema)) {
    const w = d.vary ?? (d.type === 'number' ? 0.25 : 0); if (!w) { if (d.type === 'number' || d.type === 'integer') r(); continue; }
    if (d.type === 'number' || d.type === 'integer') { const span = (d.max - d.min) * w * amount, g = (r() + r() + r() - 1.5) / 1.5; out[k] = clamp(base[k] + g * span, d.min, d.max); if (d.type === 'integer') out[k] = Math.round(out[k]); }
  }
  return out;
}

/** Level-of-detail resolution tables: [full, mid, far, impostor]. Everything a family builds reads its counts from here, so a level is the same car with fewer segments, not another model. */
export const RES = [
  { n: 64, ring: 28, cn: 30, K: 8, ws: 24, spokes: 5, det: 3, lamp: 10, tube: 8 },
  { n: 30, ring: 16, cn: 16, K: 4, ws: 14, spokes: 0, det: 2, lamp: 6, tube: 6 },
  { n: 14, ring: 10, cn: 8, K: 2, ws: 8, spokes: 0, det: 1, lamp: 0, tube: 4 },
  { n: 6, ring: 8, cn: 4, K: 2, ws: 6, spokes: 0, det: 0, lamp: 0, tube: 3 },
];

/** Stations along a length: uniform mixed with cosine clustering so the ends (nose, tail) get closer rings. */
export const stationsOf = (x0, x1, mix = 0.5) => (i, n) => { const s = i / n, u = lerp(s, 0.5 - 0.5 * Math.cos(Math.PI * s), mix); return lerp(x0, x1, u); };

/** A wheel at the origin, axle along Z, outer face toward +Z (mirror it for the other side). r: radius, w: tyre width. anim: 'wheel' (spins) or 'steerWheel' (steers and spins). */
export function wheel(b, { r, w, lod = 0, anim = 'wheel', rim = 0.6, spokes = 5, hubR = 0.15, tyreCol = 0.1, dish = true }) {
  const res = RES[lod], A = ANIM[anim], seg = res.ws, o = w * 0.5, rr = r * rim;
  b.with({ anim: A, pivot: [0, 0, 0], part: P.tyre, shade: tyreCol }, () => {
    b.revolve({ prof: [[-o, rr * 0.98], [-o, r * 0.88], [-o * 0.86, r * 0.975], [0, r], [o * 0.86, r * 0.975], [o, r * 0.88], [o, rr * 0.98]], seg, axis: 'z', crease: 0.95 });
    if (lod >= 3) return;
    const out = o - 0.004;
    b.revolve({ prof: [[out - 0.015, 0], [out - 0.015, hubR * r], [out - 0.04 * (dish ? 1 : 0), hubR * r * 1.15], [out - 0.05 * (dish ? 1 : 0.2), rr * 0.82], [out - 0.012, rr], [out, rr * 1.02]], seg, axis: 'z', part: P.rim, out: [0, 0, -9], shade: 0.6, crease: 0.4 });
    if (res.spokes && lod === 0) for (let k = 0; k < res.spokes; k++) b.at(T.chain(T.rotZ(TAU * k / res.spokes), T.move(0, 0, out - 0.05)), () => b.extrude({ poly: [[hubR * r, -rr * 0.07], [rr * 0.95, -rr * 0.12], [rr * 0.95, rr * 0.12], [hubR * r, rr * 0.07]], depth: 0.045, part: P.chrome, shade: 0.8, crease: 0.3 }));
    if (lod <= 1) b.revolve({ prof: [[out - 0.03, 0], [out - 0.03, hubR * r * 0.9], [out - 0.005, hubR * r * 0.85], [out + 0.005, 0]], seg: Math.max(6, seg >> 1), axis: 'z', part: P.chrome, out: [0, 0, -9], shade: 0.9 });
  });
}

/** A lamp lens: a flattened ellipsoid sitting on a surface; `c` centre, `r` [depth, height, width] along the local X (outward), Y, Z. rotY turns it to follow a curved nose. */
export function lamp(b, { c, r, part, rotY = 0, seg = 8, shade = 0.5 }) {
  if (seg <= 0) return;
  b.at(T.chain(T.move(c[0], c[1], c[2]), T.rotY(rotY)), () => b.blob({ c: [0, 0, 0], r, seg, rings: Math.max(3, seg >> 1), part, shade }));
}

/** Soft contact shadow under a vehicle (blended pass): a dark disc flattened to the footprint. */
export function shadowBlob(b, L, W, y = 0.015) {
  b.with({ part: P.shadow, shade: 0.5 }, () => b.at(T.chain(T.move(0, y, 0), T.scale(L * 0.62, 1, W * 0.7)), () => b.disc({ r: 1, seg: 14, out: [0, -1, 0] })));
}

/** The far level of a boxy vehicle: one body box, a glass band on both sides, four dark wheel blocks (about 150 triangles). Drawn from several hundred metres, where it is a few pixels. */
export function impostor(b, { L, W, H, y0 = 0.35, band = null, wheels = [], wheelR = 0.4, bodyPart = P.body, nose = 'x' }) {
  b.with({ part: bodyPart, shade: 0.5 }, () => b.box({ c: [0, (H + y0) / 2, 0], s: [L, H - y0, W], round: Math.min(0.25, W * 0.1), seg: 1 }));
  if (band) b.mirror((bb) => bb.quad([-L / 2 + 0.6, band[0], W / 2 + 0.004], [L / 2 - 0.4, band[0], W / 2 + 0.004], [L / 2 - 0.4, band[1], W / 2 + 0.004], [-L / 2 + 0.6, band[1], W / 2 + 0.004], { part: P.glass, shade: 1 }));
  b.quad([L / 2 + 0.004, band ? band[0] : H * 0.5, W * 0.4], [L / 2 + 0.004, band ? band[0] : H * 0.5, -W * 0.4], [L / 2 + 0.004, band ? band[1] : H * 0.8, -W * 0.4], [L / 2 + 0.004, band ? band[1] : H * 0.8, W * 0.4], { part: P.glass, shade: 1 });
  b.with({ part: P.tyre, shade: 0.1 }, () => b.mirror((bb) => { for (const x of wheels) bb.box({ c: [x, wheelR, W / 2 - 0.08], s: [wheelR * 2, wheelR * 2, 0.22], round: wheelR * 0.5, seg: 1 }); }));
  return b.finish();
}
