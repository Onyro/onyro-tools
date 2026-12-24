// part-look.js: THE GENERIC "PART LOOK" BLOCK. A recipe declares its parts (id, name, the part attribute, a 0..1 ramp along the part) and which colours are a part's default gradient; this block gives every part, from one shader: gradient up to 6 colour stops along the ramp (insert between two, remove one) noise amount, size, detail (colour noise from the shared baked volume, shading/breakup-volume.js), bump (a push on the normal) glow colour, strength, and where it sits: tips, creases, facing edges seam extra softness into the next and the previous part, on top of the global soft seams (partSoft) EVERYTHING IS A UNIFORM ARRAY INDEXED BY PART (stops, stop counts, noise, glow, seam): adding or removing a stop, picking a colour or moving a slider writes numbers and the shader graph is the same, so a change makes no pipeline. THE DEFAULT LOOK DOES NOT CHANGE: the block adds only (edited gradient minus the part's default gradient), both evaluated in the shader from uniforms, plus noise, bump and glow that default to 0. A part with no saved look reads the recipe's own default stops (from its colour knobs), so the existing colours and presets map onto it and the delta is exactly 0. Saved as one knob, partLook: { "<part index>": { stops: [[at, '#rrggbb'],...], noise, size, detail, bump, glowColor, glow, glowTips, glowCreases, glowEdges, seam } }, sparse (only what was edited). sanitizePartLook(raw, n) resolveParts(desc, K) insertStop(stops, i) removeStop(stops, i) rampCPU(stops, s) partLookNodes(TSL, THREE, o)
import { volumeAt } from './breakup.js';

export const MAX_STOPS = 6;
export const PL_DEFAULT = { noise: 0, size: 1, detail: 0.5, bump: 0, glowColor: '#9ffff0', glow: 0, glowTips: 1, glowCreases: 0, glowEdges: 0, seam: 0 };
export const PL_RANGE = { noise: [0, 1], size: [0.25, 4], detail: [0, 1], bump: [0, 1], glow: [0, 2], glowTips: [0, 1], glowCreases: [0, 1], glowEdges: [0, 1], seam: [0, 1] };
/** the plain words of each slider (the UI reads these) */
export const PL_WORDS = {
  noise: ['noise', 'how much the colour wanders over this part'], size: ['noise size', 'the size of the blotches (1 is about half the object; bigger is broader)'],
  detail: ['detail', 'how much finer noise rides on top'], bump: ['bump', 'how far the noise pushes the surface light, as if the form had grain'],
  glow: ['glow', 'how strongly this part shines in its glow colour'], glowTips: ['at the tips', 'glow towards the end of the part'], glowCreases: ['in the creases', 'glow deep in the hollows'],
  glowEdges: ['at facing edges', 'glow where the surface turns away from you'], seam: ['soft seam', 'extra blend into the next part, on top of the global soft seams'],
};
const HEX = /^#[0-9a-f]{6}$/i, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const toHex = (c) => '#' + c.map((v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join('');

/** the stops tidied: hex colours, ascending, a gap of at least 0.004 between neighbours, 1 to 6 of them (null when none is usable) */
export function cleanStops(raw) {
  if (!Array.isArray(raw)) return null;
  const s = raw.filter((x) => Array.isArray(x) && Number.isFinite(+x[0]) && HEX.test(String(x[1]))).slice(0, MAX_STOPS).map((x) => [clamp(+x[0], 0, 2), String(x[1]).toLowerCase()]).sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < s.length; i++) if (s[i][0] < s[i - 1][0] + 0.004) s[i][0] = s[i - 1][0] + 0.004;
  return s.length ? s : null;
}
/** a saved partLook knob made safe: only parts 0..n-1, numbers clamped, hex checked, stops tidied */
export function sanitizePartLook(raw, n = 8) {
  const out = {}; if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw)) {
    const i = +k; if (!(i >= 0 && i < n) || !v || typeof v !== 'object') continue; const o = {}, st = cleanStops(v.stops); if (st) o.stops = st;
    for (const [key, [a, b]] of Object.entries(PL_RANGE)) { const x = +v[key]; if (v[key] !== undefined && v[key] !== null && Number.isFinite(x)) o[key] = clamp(x, a, b); }
    if (HEX.test(String(v.glowColor))) o.glowColor = String(v.glowColor).toLowerCase();
    if (Object.keys(o).length) out[i] = o;
  }
  return out;
}
/** every part resolved: [{ id, name, part, stops (the edited or the recipe's default), defStops, custom, ...noise, glow, seam }] */
export function resolveParts(desc, K) {
  const saved = sanitizePartLook(K?.partLook, desc.parts.length);
  return desc.parts.map((p, i) => { const def = cleanStops(desc.defaultStops(K, i)) ?? [[0, '#808080']], v = saved[i] ?? {};
    return { ...PL_DEFAULT, ...p, ...v, stops: v.stops ?? def, defStops: def, custom: !!saved[i] }; });
}
/** the ramp on the CPU (the shader's twin): stops [[at, '#hex'], ...], s a number; returns [r, g, b] 0..1 */
export function rampCPU(stops, s, conv = (v) => v) {
  const c = stops.map(([at, h]) => [at, hexRgb(h).map(conv)]); let out = c[0][1];
  for (let i = 1; i < c.length; i++) { const t = clamp((s - c[i - 1][0]) / (c[i][0] - c[i - 1][0]), 0, 1), w = t * t * (3 - 2 * t); out = out.map((v, k) => v + (c[i][1][k] - v) * w); }
  return out;
}
/** a new stop after stop i (between i and i+1; after the last, towards the end of the ramp), its colour what the gradient is there, so the look does not jump. Six at most. */
export function insertStop(stops, i, gamma = 2.2) {
  if (stops.length >= MAX_STOPS) return stops;
  const a = stops[i][0], b = i + 1 < stops.length ? stops[i + 1][0] : Math.max(a + 0.02, 1), at = +((a + b) / 2).toFixed(3), out = stops.map((x) => [...x]);
  out.splice(i + 1, 0, [at, toHex(rampCPU(stops, at, (v) => Math.pow(v, gamma)).map((v) => Math.pow(v, 1 / gamma)))]);   /* mixed in linear light, as the shader does (the stops are linearised) */ return cleanStops(out) ?? stops;
}
/** stop i taken out (one stays) */
export function removeStop(stops, i) { return stops.length <= 1 ? stops : stops.filter((_, j) => j !== i).map((x) => [...x]); }
/** a part's look patched: returns a new partLook (never changes the old one: undo reads it) */
export function patchPart(partLook, i, patch) { const out = { ...(partLook ?? {}) }; out[i] = { ...(out[i] ?? {}), ...patch }; return out; }
/** a part's look back to the recipe's own */
export function resetPart(partLook, i) { const out = { ...(partLook ?? {}) }; delete out[i]; return out; }

/** The shader block. o { part (float node: the part id), s (float node: the ramp the default gradients read), along (0..1 along the part), creases (0..1 node, 1 deep in a hollow), edge (0..1 node, 1 at a silhouette),
 *  field (breakupField, shared), shadeBy (a colour node: the colour the mesh already has, so edits keep its shading), nParts, toShader('#hex') -> [r, g, b] }.
 *  Returns { delta (vec3 added to the colour), bump (vec3 added to the object-space normal, faded by distance), glow (vec3 added to the emission), highlight (vec3 added to the emission),
 *            set(resolvedParts), setHighlight(i) }. Nothing here depends on a value: change the uniforms, the graph stays. */
export function partLookNodes(TSL, THREE, o) {
  const { uniformArray, length, float, vec3, mix, smoothstep, step, clamp: cl, max, min, abs, dot, pow } = TSL, n = o.nParts, M = MAX_STOPS, V = (len) => Array.from({ length: len }, () => new THREE.Vector4());
  /* ONE vec4 uniform array, sections by offset: stops, default stops, then per part noise, glow, where+seam, counts */
  const U = uniformArray(V(n * (2 * M + 4)), 'vec4'), sec = (off, len) => ({ off, element: (i) => U.element(i.add(off)), array: { get length() { return len; }, at: (i) => U.array[off + i] } });
  const ST = sec(0, n * M), SD = sec(n * M, n * M), A = sec(2 * n * M, n), G = sec(2 * n * M + n, n), W = sec(2 * n * M + 2 * n, n), C = sec(2 * n * M + 3 * n, n);
  const HL = TSL.uniform(-1), pf = cl(o.part.add(0.5).floor(), 0, n - 1).toVar(), pi = pf.toInt(), base = pi.mul(M), F = o.field, toS = o.toShader ?? hexRgb;
  const cntE = C.element(pi).x, cntD = C.element(pi).y, a = A.element(pi), g = G.element(pi), w = W.element(pi);
  const ramp = (arr, b0, cnt, s) => { let out = arr.element(b0).yzw;
    for (let i = 1; i < M; i++) out = mix(out, arr.element(b0.add(i)).yzw, smoothstep(arr.element(b0.add(i - 1)).x, arr.element(b0.add(i)).x, s).mul(step(i + 0.5, cnt)));   /* a stop past the count is masked, never read */
    return out; };
  /* noise: two reads of the shared volume at this part's own size (a coarse and a finer one); r g b a each an independent value in -1..1; the finer one fades with distance */
  const freq = float(1).div(F.size.mul(0.5).mul(a.y).mul(F.sc));
  const n1 = volumeAt(TSL, THREE, F, freq, 1, 0.21), n2 = volumeAt(TSL, THREE, F, freq.mul(3.1), 2, 0.43), kf = F.keepFine, d = a.z;
  const nv = n1.rgb.mul(float(1).sub(d)).add(n2.rgb.mul(d).mul(kf));   /* three independent wanders, the finer share by detail */
  /* the gradient: this part's own ramp, plus the extra seam into its neighbours (the neighbour's first or last colour, across a band moved by the noise) */
  const s = o.s, along = o.along ?? s, sm = w.w, on = step(0.002, sm), bw = sm.mul(0.35).add(0.001), a2 = along.add(n1.a.mul(sm).mul(0.15));
  const hasNext = step(pf.add(0.5), float(n - 1)), hasPrev = step(0.5, pf), nxt = min(pi.add(1), n - 1), prv = max(pi.sub(1), 0);
  const nextCol = ST.element(nxt.mul(M)).yzw, prevCol = ST.element(prv.mul(M).add(cl(C.element(prv).x, 1, M).toInt().sub(1))).yzw;
  const wEnd = smoothstep(float(1).sub(bw), 1, a2).mul(0.5).mul(on).mul(hasNext), wStart = float(1).sub(smoothstep(0, bw, a2)).mul(0.5).mul(on).mul(hasPrev);
  const gDef = ramp(SD, base, cntD, s).toVar(), gEdit = mix(mix(ramp(ST, base, cntE, s), nextCol, wEnd), prevCol, wStart);
  const gNoise = gEdit.mul(float(1).add(nv.mul(a.x).mul(0.55)));   /* each channel on its own: value and hue wander together, black stays black */
  const lum = (c) => dot(c, vec3(0.299, 0.587, 0.114)), shade = o.shadeBy ? cl(lum(o.shadeBy).div(max(lum(gDef), 0.02)), 0, 1.6) : float(1);
  const delta = gNoise.sub(gDef).mul(shade);
  /* bump: the finer read as a vector pushed on the normal */
  const bump0 = n2.rgb.mul(a.w).mul(0.5).mul(kf), bump = bump0.mul(min(float(1), float(0.6).div(max(length(bump0), 1e-4))));   /* never longer than 0.6, so with the recipe's own push the normal cannot flip */
  /* glow: tips, creases, facing edges, each its own share, moved a little by the noise */
  const tipM = pow(smoothstep(0.5, 1, along), 1.5), where = tipM.mul(w.x).add((o.creases ?? float(0)).mul(w.y)).add((o.edge ?? float(0)).mul(w.z));
  const glow = g.xyz.mul(g.w).mul(where).mul(float(1).add(n1.g.mul(a.x).mul(0.5)));
  const highlight = vec3(0.05, 0.075, 0.085).mul(step(abs(o.part.sub(HL)), 0.5));
  const set = (parts, hl) => {
    for (let i = 0; i < n; i++) { const p = parts[i] ?? parts[0], put = (arr, list) => { for (let j = 0; j < M; j++) { const k = Math.min(j, list.length - 1), c = toS(list[k][1]), at = list[k][0] + (j >= list.length ? 0.004 * (j - list.length + 1) : 0); arr.array.at(i * M + j).set(at, c[0], c[1], c[2]); } };
      put(ST, p.stops); put(SD, p.defStops); const gc = toS(p.glowColor);
      A.array.at(i).set(p.noise, Math.max(0.05, p.size), p.detail, p.bump); G.array.at(i).set(gc[0], gc[1], gc[2], p.glow); W.array.at(i).set(p.glowTips, p.glowCreases, p.glowEdges, p.seam); C.array.at(i).set(p.stops.length, p.defStops.length, 0, 0); }
    if (hl !== undefined) HL.value = hl;
  };
  return { delta, bump, glow, highlight, set, setHighlight: (i) => { HL.value = i; }, arrays: { ST, SD, A, G, W, C }, uniformArrays: [U] };
}
