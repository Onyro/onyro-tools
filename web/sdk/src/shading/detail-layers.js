// detail-layers.js: TYPED NOISE LAYERS ON THE SHARED BURROW STACK. An extension of breakup.js (re-exported there): breakup's twelve sliders stay the FIRST layer of every stack (the Burrow colour: blotches, creases, ribs, seams, facing, rim, iridescence), and up to MAX_LAYERS more go on top. The layer kinds are the ProcThreeTree bark's (after ProcThreeTree by SamG-Coder, MIT, src/bark.js: domain warp, anisotropic fibre noises, the cellular fissure net, second-level scales, weathering by cavity, lichen colonies with a raised crust rim) and ours (Burrow blotches from the one packed volume, warped ribs along the form), each with: scale, stretch along the form's axis, warp, contrast, a mask (cavity, exposed, height, along the part, facing the eye), two colours (a gradient), a blend (mix, multiply, add, paint where the pattern is), an amount, a height (relief) and a roughness. ONE ENGINE: breakup.js surfaceDetail() is the entry every recipe calls: layer 0 is breakup's Burrow colour (its twelve sliders, unchanged), these layers follow on the same field (its rest point, seed offset and size) and the same packed volume; nothing else in the app stacks noise layers on a playground element. GPU: ONE shader per material type. Every layer is six vec4 slots in uniform arrays (12 of each, always allocated), walked by a runtime Loop with a constant bound; a layer's kind picks its branch (a uniform, so the whole draw takes the same branch); a slider, a colour, a new layer up to the twelfth, a reorder or a preset only moves uniform values, never a recompile. A stack with no layers compiles none of this (the recipe passes no o.L; its material is keyed by has-layers and the first layer rebuilds it once), so every saved preset keeps its shader byte for byte. Noise: the Burrow volume (one fetch, four values, explicit level 0 inside the branches) for blotch, fibre, warp, weather and crust; a 3D Worley only for cells and scales. Far: each layer fades by its feature size over the pixel's footprint (camera distance, no screen derivatives, so it is safe inside the branches); a far level's material passes far: true and gets the input back. LAYER_KINDS, MASKS, BLENDS, MAX_LAYERS, LAYER_RANGE, LAYER_WORDS layerDefaults(kind), sanitizeLayers(list) a layer list as saved in an item's knobs (detailLayers), cleaned and capped DETAIL_PRESETS 'samg-bark' and the anemone stacks layerUniforms(TSL, THREE, list) -> { U, set(list) } the arrays (set: live, no recompile) detailLayers(TSL, THREE, colour | null, o) -> { colour, A, B, apply(c), height, rough, cavity } (colour x A + B: apply() lands the same stack on a colour made elsewhere) o { L (layerUniforms), p, size, axis, along, yN, cavity, facing, far } layerBumpView(TSL, normalView, height, metres) the layers' relief as a screen-derivative bump on a view normal (call it outside any branch). NOT on a material's normalNode when the colour also reads the stack: three builds the normal in its own scope and the whole loop is emitted twice; the anemones take colour and roughness only (sunk layers darken as cavities); an element with its own relief path folds height into it blendCPU, layerMaskCPU the CPU twins of the blend and the mask (the node test)
import { breakupVolume } from './breakup-volume.js';

export const MAX_LAYERS = 12;
/*
 * the meshlet bark's shadow shader held the whole layered colour): three r187 builds a shadow map's shader from the material's position, mask and
 * colorNode.a (Renderer._getShadowNodes). An opaque colour's alpha is 1, but reading it pulls the whole colour graph, surface layers included, into the shadow shader: a layer change then
 * recompiled the shadow pipeline in the swap frame, and every shadow draw ran the colour. shadowLean(TSL, mat), after the colorNode is set: an opaque material's colour reads its alpha as
 * the constant 1 (the node's own .a shadows the swizzle), so its shadow is position and mask only and a re-key leaves the shadow pipeline as it was. A cut-out or see-through material is left alone
 */
export function shadowLean(TSL, mat) {
  const n = mat?.colorNode; if (!n?.isNode || mat.transparent || mat.alphaTest > 0 || mat.alphaMap || mat.alphaToCoverage || mat.opacityNode) return false;
  if (!Object.prototype.hasOwnProperty.call(n, 'a')) Object.defineProperty(n, 'a', { value: TSL.float(1), configurable: true });
  return true;
}
export const LAYER_KINDS = ['blotch', 'fibre', 'cells', 'scales', 'ribs', 'weather', 'crust', 'warp'];
export const MASKS = ['none', 'cavity', 'exposed', 'height', 'along', 'facing'];
export const BLENDS = ['mix', 'multiply', 'add', 'paint'];
/** slider ranges (amount and the rest), and the words shown beside them */
export const LAYER_RANGE = { amount: [0, 2], scale: [0.5, 120], stretch: [1, 12], warp: [0, 1], contrast: [0.25, 4], maskAmt: [0, 1], height: [-1, 1], rough: [-0.5, 0.5] };
export const LAYER_WORDS = {
  amount: ['amount', 'how strongly the layer shows (0 off)'], scale: ['scale', 'how many features across the object (higher is finer)'], stretch: ['stretch', 'how much longer the features run along the form'],
  warp: ['warp', 'how much the pattern wanders'], contrast: ['contrast', 'how sharp the pattern is'], maskAmt: ['mask', 'how much the mask limits the layer'], height: ['relief', 'raised (+) or sunk (-)'], rough: ['roughness', 'shinier (-) or rougher (+) where the layer is'],
  blotch: 'Blotches', fibre: 'Fibres', cells: 'Cracks', scales: 'Scales', ribs: 'Ribs', weather: 'Weathering', crust: 'Lichen crust', warp: 'Warp',
};
const KIND_DEF = {
  blotch: { scale: 3, stretch: 1, contrast: 1.2, blend: 'multiply', colA: '#7a7a7a', colB: '#ffffff', amount: 0.5 },
  fibre: { scale: 24, stretch: 6, contrast: 1.4, blend: 'multiply', colA: '#8a8a8a', colB: '#ffffff', amount: 0.4 },
  cells: { scale: 14, stretch: 2.5, contrast: 1.5, blend: 'paint', colA: '#14100c', colB: '#14100c', amount: 0.6, height: -0.6, rough: 0.1 },
  scales: { scale: 36, stretch: 1.3, contrast: 1, blend: 'paint', colA: '#2a221c', colB: '#d8cbb8', amount: 0.4, height: 0.3 },
  ribs: { scale: 28, stretch: 1, contrast: 1.2, blend: 'multiply', colA: '#9a9a9a', colB: '#ffffff', amount: 0.4, warp: 0.4, height: 0.2 },
  weather: { scale: 6, stretch: 2, contrast: 1, blend: 'paint', colA: '#b9b6ad', colB: '#5a4c3e', amount: 0.5, rough: 0.15 },
  crust: { scale: 5, stretch: 1, contrast: 1, blend: 'paint', colA: '#7d8a6a', colB: '#e4e4d6', amount: 0.3, height: 0.25, mask: 'exposed', maskAmt: 0.8, rough: 0.1 },
  warp: { scale: 2, stretch: 1, contrast: 1, blend: 'mix', colA: '#ffffff', colB: '#ffffff', amount: 0.5, warp: 0.5 },
};
/** a new layer of a kind, with that kind's own starting values */
export function layerDefaults(kind = 'blotch') {
  const k = LAYER_KINDS.includes(kind) ? kind : 'blotch';
  return { kind: k, on: true, amount: 0.5, scale: 4, stretch: 1, warp: 0.2, contrast: 1, mask: 'none', maskAmt: 1, blend: 'mix', colA: '#000000', colB: '#ffffff', height: 0, rough: 0, seed: 0, ...KIND_DEF[k] };
}
const HEX = /^#[0-9a-f]{6}$/i, clampR = (v, [a, b], d) => { const x = +v; return Number.isFinite(x) ? Math.min(b, Math.max(a, x)) : d; };
/** a saved layer list (an item's knobs.detailLayers) cleaned: unknown kinds dropped, every number held to its range, colours checked, at most MAX_LAYERS */
export function sanitizeLayers(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const L of list) {
    if (!L || typeof L !== 'object' || !LAYER_KINDS.includes(L.kind)) continue;
    const d = layerDefaults(L.kind), o = { kind: L.kind, on: L.on !== false };
    for (const k of Object.keys(LAYER_RANGE)) o[k] = clampR(L[k], LAYER_RANGE[k], d[k]);
    o.mask = MASKS.includes(L.mask) ? L.mask : d.mask; o.blend = BLENDS.includes(L.blend) ? L.blend : d.blend;
    o.colA = HEX.test(L.colA) ? L.colA : d.colA; o.colB = HEX.test(L.colB) ? L.colB : d.colB; o.seed = clampR(L.seed, [0, 999], 0);
    out.push(o); if (out.length >= MAX_LAYERS) break;
  }
  return out;
}

/*
 * THE PRESETS. 'samg-bark' is ProcThreeTree's bark as layers (their roles and order: warp first, fibre, the fissure net, scales inside the plates, weathering by cavity, lichen with its crust rim);
 * near-blacks, vivid accents at the ridges and rims, many noises). Each is a plain layer list (a preset sets knobs.detailLayers).
 */
export const DETAIL_PRESETS = {
  'samg-bark': { name: 'SamG bark', words: 'ProcThreeTree bark: wandering fibres, a fissure net, scales in the plates, ash on the ridges, dirt in the cracks, lichen with a pale crust rim', layers: [
    { kind: 'warp', amount: 0.6, scale: 1.5, warp: 0.6 },
    { kind: 'fibre', amount: 0.45, scale: 40, stretch: 7, contrast: 1.5, blend: 'multiply', colA: '#7d6f62', colB: '#ffffff', height: 0.15 },
    { kind: 'cells', amount: 0.75, scale: 16, stretch: 3, contrast: 1.6, colA: '#120e0b', colB: '#120e0b', height: -0.7, rough: 0.12 },
    { kind: 'scales', amount: 0.5, scale: 74, stretch: 1.32, contrast: 1, blend: 'add', colA: '#000000', colB: '#2a2520', height: 0.3 },   /* the grove bark's Scales, Weathering, Lichen sliders drive these three */
    { kind: 'weather', amount: 0.5, scale: 6, stretch: 3, colA: '#bdb9ae', colB: '#6a5a4c', rough: 0.15 },
    { kind: 'crust', amount: 0.3, scale: 3, colA: '#6b7860', colB: '#a8ab99', height: 0.25, mask: 'exposed', maskAmt: 0.85, rough: -0.05 },
  ] },
  'anemone-reef-neon': { name: 'Reef neon', words: 'near-black body, cyan and magenta glowing up the ridges, fine fibres along the form', layers: [
    { kind: 'blotch', amount: 0.55, scale: 2.5, contrast: 1.6, blend: 'multiply', colA: '#1a1420', colB: '#ffffff' },
    { kind: 'fibre', amount: 0.35, scale: 30, stretch: 8, contrast: 1.6, blend: 'multiply', colA: '#5a5a66', colB: '#ffffff', height: 0.1 },
    { kind: 'ribs', amount: 0.5, scale: 34, warp: 0.5, contrast: 2, blend: 'add', colA: '#000000', colB: '#21e6ff', mask: 'exposed', maskAmt: 0.9 },
    { kind: 'blotch', amount: 0.4, scale: 6, contrast: 2.5, blend: 'add', colA: '#000000', colB: '#ff2bd0', mask: 'along', maskAmt: 1, seed: 7 },
  ] },
  'anemone-velvet-veil': { name: 'Velvet veil', words: 'cream to gold veil, soft fibres, warm glow where it faces you', layers: [
    { kind: 'fibre', amount: 0.5, scale: 22, stretch: 10, contrast: 1.2, blend: 'mix', colA: '#c9a14a', colB: '#fff3d6' },
    { kind: 'blotch', amount: 0.35, scale: 4, contrast: 1.3, blend: 'multiply', colA: '#b88a58', colB: '#ffffff' },
    { kind: 'blotch', amount: 0.35, scale: 3, contrast: 1, blend: 'add', colA: '#000000', colB: '#ffcf7a', mask: 'facing', maskAmt: 1, seed: 3 },
  ] },
  'anemone-ember-crust': { name: 'Ember crust', words: 'charcoal skin cracked into scales, orange in the cracks, pale crust patches', layers: [
    { kind: 'cells', amount: 0.8, scale: 10, stretch: 2, contrast: 1.8, blend: 'add', colA: '#ff5a12', colB: '#ffb347', height: -0.5 },
    { kind: 'scales', amount: 0.5, scale: 26, colA: '#120c0a', colB: '#3b2a22', height: 0.3 },
    { kind: 'crust', amount: 0.35, scale: 4, colA: '#6d6a60', colB: '#efe6d2', height: 0.3, mask: 'exposed', maskAmt: 0.7 },
  ] },
};
/** a preset's layers, each completed from its kind's defaults and cleaned */
export const presetLayers = (id) => sanitizeLayers((DETAIL_PRESETS[id]?.layers ?? []).map((L) => ({ ...layerDefaults(L.kind), ...L })));

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
/** the packed slots of a list: A kind, amount (0 when off), scale, stretch; B warp, contrast, mask, maskAmt; C colA, blend; D colB, height; E rough, seed */
export function packLayers(list) {
  const L = sanitizeLayers(list), z = () => Array.from({ length: MAX_LAYERS }, () => [0, 0, 0, 0]), A = z(), B = z(), C = z(), D = z(), E = z();
  L.forEach((x, i) => {
    A[i] = [LAYER_KINDS.indexOf(x.kind), x.on ? x.amount : 0, x.scale, x.stretch]; B[i] = [x.warp, x.contrast, MASKS.indexOf(x.mask), x.maskAmt];
    C[i] = [...rgb(x.colA), BLENDS.indexOf(x.blend)]; D[i] = [...rgb(x.colB), x.height]; E[i] = [x.rough, x.seed, 0, 0];
  });
  return { A, B, C, D, E, count: L.length };
}
/** the uniform arrays of one material's stack: { U, set(list) } (set moves values only) */
export function layerUniforms(TSL, THREE, list = []) {
  const P = packLayers(list), arr = (rows) => TSL.uniformArray(rows.map((r) => new THREE.Vector4(...r)), 'vec4');
  const U = { A: arr(P.A), B: arr(P.B), C: arr(P.C), D: arr(P.D), E: arr(P.E), count: TSL.uniform(P.count) };
  return { U, set(next) { const Q = packLayers(next); for (const k of ['A', 'B', 'C', 'D', 'E']) Q[k].forEach((r, i) => U[k].array[i].set(...r)); U.count.value = Q.count; } };
}

/** THE LAYERS on a colour. o { L (layerUniforms), p (the rest point, default positionGeometry), size (metres or a node: the object's size; scale counts features across it), axis (the form's direction,
 *  a vec3 node in the same space as p, default up), along (0..1 along the part), yN (0..1 up the object), cavity (0..1, a recipe's own hollows), facing (0..1, 1 facing the eye), far (true: none) }.
 *  Returns { colour, height (relief, about -1..1), rough (added), cavity (the input deepened by sunk layers) }. */
export function detailLayers(TSL, THREE, colour, o = {}) {
  const { float, vec3, vec4, int, mix, smoothstep, clamp, abs, sin, dot, cross, normalize, length, max, min, fract, Loop, If, Fn, positionGeometry, cameraPosition, positionWorld } = TSL;
  if (o.far || !o.L) return { colour, A: vec3(1), B: vec3(0), height: float(0), rough: float(0), cavity: o.cavity ?? float(0), apply: (c) => c };
  const U = o.L.U, tex = breakupVolume(THREE);
  /* the stack is AFFINE in the colour it lands on (every blend is col x a + b): the loop carries (A, B), so the result is colour x A + B and an element whose colour is made elsewhere (the bark:
     its light is shaded after) applies the same layers there. Out: a mat4 (A, height; B, roughness; cavity), one loop for every reader */
  const run = Fn(([pIn, sizeIn, ax0, alongIn, yNIn, cav0, facingIn]) => {
    /* every input evaluated here, before the uniform branch: TSL emits a node where it is first used, so an input first read inside the If would put its whole chain in the branch */
    const p0 = vec3(pIn).toVar('dlP'), size = float(sizeIn).toVar('dlSize'), along = float(alongIn).toVar('dlAlong'), yN = float(yNIn).toVar('dlYN'), facing = float(facingIn).toVar('dlFacing');
    const A0 = vec3(1).toVar('dlA0'), B0 = vec3(0).toVar('dlB0'), h = float(0).toVar('dlH'), rough = float(0).toVar('dlRough'), cav = float(cav0).toVar('dlCav'), wacc = vec3(0).toVar('dlWarp');
    const ax = normalize(ax0).toVar('dlAx'), side = normalize(cross(ax, select3(TSL, ax))).toVar('dlSide');
    const px = length(cameraPosition.sub(positionWorld)).mul(0.0015).toVar('dlPx');   /* a pixel in metres from the distance (breakup.js keep), no derivatives: safe in the branches */
    If(U.count.greaterThan(0.5), () => {   /* one uniform branch round the loop; the loop's end stays the constant MAX_LAYERS, never the count */
    Loop({ start: int(0), end: int(MAX_LAYERS), type: 'int', condition: '<' }, ({ i }) => {
      const A = U.A.element(i).toVar('dlA');
      If(float(i).lessThan(U.count).and(A.y.greaterThan(0.001)), () => {
        const B = U.B.element(i), C = U.C.element(i), D = U.D.element(i), E = U.E.element(i), kind = A.x, freq = A.z.div(size).toVar('dlFreq');
        const feature = float(1).div(freq), keep = clamp(feature.div(px.mul(2.5)).sub(0.6), 0, 1).toVar('dlKeep');
        If(keep.greaterThan(0.001), () => {
          /* the point: warped by the warp layers above, the seed's shift, then squeezed along the axis by stretch (features run longer along the form) */
          const q0 = p0.add(wacc).add(vec3(E.y.mul(1.31), E.y.mul(2.07), E.y.mul(0.73))), qa = dot(q0, ax), q = q0.sub(ax.mul(qa)).add(ax.mul(qa.div(A.w))).mul(freq).toVar('dlQ');
          const vol = (r, off) => TSL.texture3D(tex, r.add(off)).level(0);   /* four values about -1..1; explicit level: no derivatives in a branch */
          const n0 = vol(q.mul(0.25), 0.11).toVar('dlN0'), w = n0.xyz.mul(B.x).mul(0.35), qw = q.add(w).toVar('dlQw');
          const v = float(0).toVar('dlV'), m2 = float(0).toVar('dlM2'), sink = float(0).toVar('dlSink');
          If(kind.lessThan(0.5), () => { const a = vol(qw.mul(0.25), 0.37), b = vol(qw.mul(0.6), 0.71); v.assign(a.x.mul(0.65).add(b.y.mul(0.35)).mul(0.5).add(0.5)); });   /* blotch: two octaves */
          If(kind.greaterThan(0.5).and(kind.lessThan(1.5)), () => { const a = vol(qw.mul(0.5), 0.23), b = vol(qw.mul(1.3), 0.59); v.assign(abs(a.z).mul(-1).add(1).mul(0.6).add(b.w.mul(0.2)).add(0.1)); });   /* fibre: ridged, stretched */
          If(kind.greaterThan(1.5).and(kind.lessThan(3.5)), () => {   /* cells (fissure net) and scales (faults plus a bevelled lip): one Worley */
            const c = TSL.mx_worley_noise_vec2(qw.mul(0.5)).toVar('dlCell'), e = c.y.sub(c.x).toVar('dlEdge');   /* held, so ONE Worley an iteration (it was four:.y and.x, in each of the two branches) */
            If(kind.lessThan(2.5), () => { v.assign(float(1).sub(smoothstep(0, 0.09, e))); sink.assign(v); });
            If(kind.greaterThan(2.5), () => { const fault = float(1).sub(smoothstep(0, 0.05, e)), lip = smoothstep(0.05, 0.12, e).mul(float(1).sub(smoothstep(0.12, 0.3, e))); v.assign(lip); m2.assign(fault); sink.assign(fault); });
          });
          If(kind.greaterThan(3.5).and(kind.lessThan(4.5)), () => { const t = dot(qw, side), r1 = sin(t.mul(6.2832).add(n0.w.mul(B.x).mul(4))); v.assign(r1.mul(0.5).add(0.5)); });   /* ribs: along the axis, warped */
          If(kind.greaterThan(4.5).and(kind.lessThan(5.5)), () => { const a = vol(qw.mul(0.4), 0.83); v.assign(smoothstep(0.1, 0.6, a.x.mul(0.5).add(0.5)).mul(float(1).sub(cav))); m2.assign(cav); });   /* weather: ash on the exposed, dirt in the cavity */
          If(kind.greaterThan(5.5).and(kind.lessThan(6.5)), () => {   /* crust: colonies from a three-scale island noise, a pale ring at the margin, kept out of the cavities */
            const a = vol(qw.mul(0.3), 0.19), b = vol(qw.mul(0.95), 0.47), c = vol(qw.mul(2.9), 0.91), isl = a.y.mul(0.55).add(b.z.mul(0.3)).add(c.x.mul(0.15)).mul(0.5).add(0.5);
            const thr = float(0.68).sub(A.y.mul(0.25)), fill = smoothstep(thr, thr.add(0.025), isl).mul(float(1).sub(cav.mul(0.85)));
            v.assign(fill); m2.assign(fill.mul(float(1).sub(smoothstep(thr.add(0.02), thr.add(0.07), isl))));
          });
          If(kind.greaterThan(6.5), () => { wacc.addAssign(n0.xyz.mul(B.x).mul(A.y).div(freq)); });   /* warp: moves every layer below it */
          If(kind.lessThan(6.5), () => {
            const vc = clamp(v.sub(0.5).mul(B.y).add(0.5), 0, 1).toVar('dlVc'), mk = B.z;
            const mv = select6(TSL, mk, [float(1), cav, float(1).sub(cav), yN, along, facing]), wt = A.y.mul(mix(float(1), mv, B.w)).mul(keep).min(1).toVar('dlWt')   /* above 1 an amount only widens (the crust's colonies); the blend stays within its colours */;
            const ca = C.xyz, cb = D.xyz, grad = mix(ca, cb, vc), bl = C.w;
            /* weather paints ash (colour A) by its pattern and dirt (colour B) by the cavity; crust fills with A and rings with B; the rest blend their gradient */
            const isW = TSL.step(4.5, kind).mul(TSL.step(kind, 5.5)), isC = TSL.step(5.5, kind), special = isW.add(isC);
            const paintCol = mix(ca, cb, m2.mul(isC)), cov = mix(vc, v, special);
            /* each blend as (a, b) with col -> col a + b: mix (1 - w, grad w), multiply (mix(1, grad, w), 0), add (1, grad vc w), paint (1 - c, paintCol c) */
            const one = vec3(1), zero = vec3(0), c = cov.mul(wt), pa = one.mul(float(1).sub(c)), pb = paintCol.mul(c);
            const aSel = mix(mix(one.mul(float(1).sub(wt)), mix(one, grad, wt), TSL.step(0.5, bl)), mix(one, pa, TSL.step(2.5, bl)), TSL.step(1.5, bl));
            const bSel = mix(mix(grad.mul(wt), zero, TSL.step(0.5, bl)), mix(grad.mul(vc).mul(wt), pb, TSL.step(2.5, bl)), TSL.step(1.5, bl));
            const isS = TSL.step(2.5, kind).mul(TSL.step(kind, 3.5)), dk = mix(one, cb, m2.mul(wt).mul(isW).mul(0.6)).mul(float(1).sub(m2.mul(isS).mul(wt).mul(0.3))).toVar('dlDk');   /* weather: the cavities darken toward colour B; scales: the fault lines 30 % darker */
            const a = mix(aSel, pa, special).mul(dk).toVar('dlAa'), b = mix(bSel, pb, special).mul(dk);
            B0.assign(B0.mul(a).add(b)); A0.assign(A0.mul(a));
            h.addAssign(D.w.mul(mix(vc, cov, special)).mul(wt).add(m2.mul(isC).mul(wt).mul(D.w.abs()).mul(0.5)).sub(m2.mul(TSL.step(2.5, kind).mul(TSL.step(kind, 3.5))).mul(wt).mul(D.w.abs()).mul(1.5)));   /* scales: the faults sunk 1.5 x the lips' rise (ProcThreeTree's 0.45 to 0.18) */
            rough.addAssign(E.x.mul(cov).mul(wt));
            cav.assign(max(cav, sink.mul(wt).mul(min(float(1), D.w.negate().max(0).mul(2).add(TSL.step(2.5, kind).mul(TSL.step(kind, 3.5)).mul(0.6))))));
          });
        });
      });
    });
    });
    return TSL.mat4(vec4(A0, h), vec4(B0, rough), vec4(cav, 0, 0, 0), vec4(0));
  });
  const p = o.p ?? positionGeometry, size = typeof o.size === 'number' ? float(Math.max(0.05, o.size)) : (o.size ?? float(1)), axis = o.axis ?? vec3(0, 1, 0);
  const res = run(p, size, axis, o.along ?? float(0.5), o.yN ?? float(0.5), o.cavity ?? float(0), o.facing ?? float(1)).toVar('dlOut');
  const A = res.element(0).xyz, B = res.element(1).xyz, height = res.element(0).w, rough = res.element(1).w, cavity = res.element(2).x;
  return { colour: colour ? clamp(colour.mul(A).add(B), 0, 4) : null, A, B, height, rough, cavity, apply: (c) => clamp(c.mul(A).add(B), 0, 4) };
}
/* a vector not parallel to the axis */
const select3 = (TSL, ax) => TSL.mix(TSL.vec3(1, 0, 0), TSL.vec3(0, 0, 1), TSL.step(0.9, TSL.abs(ax.x)));
/* the mask value by index (an arithmetic select: a uniform index, every candidate cheap) */
function select6(TSL, k, vals) { let out = vals[0]; for (let j = 1; j < vals.length; j++) out = TSL.mix(out, vals[j], TSL.step(j - 0.5, k).mul(TSL.step(k, j + 0.5))); return out; }

/** the layers' relief as a bump on a view-space normal, from the screen derivatives of the height (call it OUTSIDE any branch); metres: how deep a height of 1 is */
export function layerBumpView(TSL, nView, height, metres = 0.004) {
  const { dFdx, dFdy, positionView, cross, dot, normalize, max, min, length, float } = TSL, h = height.mul(metres), dpx = dFdx(positionView), dpy = dFdy(positionView), nv = normalize(nView);
  const r1 = cross(dpy, nv), r2 = cross(nv, dpx), det = dot(dpx, r1), pert = r1.mul(dFdx(h)).add(r2.mul(dFdy(h))).mul(det.sign()).div(max(det.abs(), 1e-8));
  return normalize(nv.sub(pert.mul(min(float(1), float(0.85).div(max(length(pert), 1e-6))))));
}

/* CPU twins: the blend of one layer given its pattern value v (before contrast), and its mask value */
export function blendCPU(col, layer, v, x = {}) {
  const L = { ...layerDefaults(layer.kind), ...layer }, wt = (L.on === false ? 0 : L.amount) * (1 + (layerMaskCPU(L, x) - 1) * L.maskAmt) * (x.keep ?? 1);
  if (L.kind === 'warp' || wt <= 0) return col.slice();
  const ca = rgb(L.colA), cb = rgb(L.colB), vc = Math.min(1, Math.max(0, (v - 0.5) * L.contrast + 0.5)), lerp = (a, b, t) => a + (b - a) * t, g = ca.map((a, i) => lerp(a, cb[i], vc));
  if (L.kind === 'weather') { const ash = col.map((c, i) => lerp(c, ca[i], v * wt)); return ash.map((c, i) => lerp(c, c * cb[i], (x.cav ?? 0) * wt * 0.6)); }
  if (L.kind === 'crust') { const m2 = x.m2 ?? 0, pc = ca.map((a, i) => lerp(a, cb[i], m2)); return col.map((c, i) => lerp(c, pc[i], v * wt)); }
  if (L.kind === 'scales' && x.m2) col = col.map((c) => c * (1 - x.m2 * wt * 0.3));
  if (L.blend === 'mix') return col.map((c, i) => lerp(c, g[i], wt));
  if (L.blend === 'multiply') return col.map((c, i) => c * lerp(1, g[i], wt));
  if (L.blend === 'add') return col.map((c, i) => c + g[i] * vc * wt);
  return col.map((c, i) => lerp(c, ca[i], vc * wt));
}
export function layerMaskCPU(L, x = {}) { const cav = x.cav ?? 0; return { none: 1, cavity: cav, exposed: 1 - cav, height: x.yN ?? 0.5, along: x.along ?? 0.5, facing: x.facing ?? 1 }[L.mask ?? 'none']; }
