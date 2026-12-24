// block-kit.js: what the four new material blocks (film.js, light-through.js, cracks.js, strata.js) share, so each stays small and they behave the same way as Veins (blocks/veins.js): knobs in one table, colours as hex -> linear, every knob a uniform, a JS twin for the Node tests, apply(baseCd) that stacks, set(knobs) -> { rebuild: false }, and attach(material) for any node material. resolveBlock(KNOBS, COLOURS, spec) knobs defaulted and clamped, colours -> { name, nameHex } blockUniforms(env, KNOBS, COLOURS, spec) the uniforms made once ({ U, colour: { name: [r,g,b uniforms] }, spec }), for a host that builds inside its own Fn makeSet(...) the set() every block returns voronoiEdge(env, q, seedN) the TSL twin of veins.js levelEdge (F2 - F1 and two randoms), a runtime Loop of 8 cells cellHash(env, ic, seedN) the TSL twin of veins.js hashCell (uint) and f10(h, shift) -> 0..1 attachBlock(env, material, B, inputs) wraps the material's colourNode once and adds the block's emission to emissiveNode; returns what apply gave Opaque and meshlet-safe: colour, emission and a height out; no positionNode, no alpha, no texture, no attribute, no derivative of its own.
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const s2l = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const hexToLinear = (h) => [1, 3, 5].map((i) => s2l(parseInt(h.slice(i, i + 2), 16) / 255));
export const isHex = (h) => typeof h === 'string' && /^#[0-9a-f]{6}$/i.test(h);
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const fract = (x) => x - Math.floor(x);
export const K = [0x8da6b343, 0xd8163841, 0xcb1ab31f, 0x165667b1, 0x2c1b3c6d, 0x297a2d39];
export const JITTER = 0.8;

export function resolveBlock(KNOBS, COLOURS, spec = {}) {
  const o = { seed: Number.isFinite(spec.seed) ? spec.seed | 0 : 1 };
  for (const [k, d] of Object.entries(KNOBS)) { const v = Number(spec[k]); o[k] = clamp(Number.isFinite(v) ? v : d.def, d.min, d.max); }
  for (const [c, def] of Object.entries(COLOURS)) { o[c + 'Hex'] = isHex(spec[c]) ? spec[c] : def; o[c] = hexToLinear(o[c + 'Hex']); }
  return o;
}
export function blockUniforms(env, KNOBS, COLOURS, spec = {}) {
  const { uniform } = env.TSL, R = resolveBlock(KNOBS, COLOURS, spec);
  const U = Object.fromEntries(Object.keys(KNOBS).map((k) => [k, uniform(R[k])])); U.seed = uniform(R.seed);
  const colour = Object.fromEntries(Object.keys(COLOURS).map((c) => [c, [0, 1, 2].map((i) => uniform(R[c][i]))]));
  return { U, colour, spec: R };
}
export function makeSet(KNOBS, COLOURS, made, getR, setR) {
  return (k = {}) => {
    const cur = getR(), merged = { ...cur, ...k };
    for (const c of Object.keys(COLOURS)) merged[c] = k[c] ?? cur[c + 'Hex'];
    const R = resolveBlock(KNOBS, COLOURS, merged); setR(R);
    for (const n of Object.keys(KNOBS)) made.U[n].value = R[n];
    made.U.seed.value = R.seed;
    for (const c of Object.keys(COLOURS)) R[c].forEach((v, i) => { made.colour[c][i].value = v; });
    return { rebuild: false };
  };
}

// ------------------------------------------------------------------------------------------------ TSL helpers
export function cellHash(env, ic, seedN) {
  const T = env.TSL, { uint } = T, KU = K.map((k) => uint(k >>> 0));
  const m = T.uvec3(ic).mul(T.uvec3(KU[0], KU[1], KU[2]));
  const h1 = m.x.bitXor(m.y).bitXor(m.z).bitXor(uint(T.int(seedN)).mul(KU[3])).toVar(), s15 = uint(15), s12 = uint(12);
  const h2 = h1.bitXor(h1.shiftRight(s15)).mul(KU[4]).toVar(), h3 = h2.bitXor(h2.shiftRight(s12)).mul(KU[5]).toVar(), h0 = h3.bitXor(h3.shiftRight(s15)).toVar();
  return h0;
}
export const f10 = (env, h0, sh) => env.TSL.float(h0.shiftRight(env.TSL.uint(sh)).bitAnd(env.TSL.uint(1023))).div(1023);
/** { e, a, b } at q (scaled and warped): the TSL twin of levelEdge in veins.js */
export function voronoiEdge(env, q, seedN) {
  const T = env.TSL, { float, vec3, floor, sqrt, min, Loop, dot } = T;
  const ib = T.ivec3(floor(q.sub(0.5))).toVar();
  const F1 = float(1e9).toVar(), F2 = float(1e9).toVar(), H1 = float(0).toVar(), H2 = float(0).toVar();
  Loop(8, ({ i }) => {
    const c = ib.add(T.ivec3(i.bitAnd(1), i.shiftRight(1).bitAnd(1), i.shiftRight(2).bitAnd(1)));
    const h0 = cellHash(env, c, seedN), hx = f10(env, h0, 0), hy = f10(env, h0, 10), hz = f10(env, h0, 20);
    const pt = vec3(float(c.x).add(0.5).add(hx.sub(0.5).mul(JITTER)), float(c.y).add(0.5).add(hy.sub(0.5).mul(JITTER)), float(c.z).add(0.5).add(hz.sub(0.5).mul(JITTER)));
    const dv = q.sub(pt), d = dot(dv, dv).toVar();
    const m1 = T.step(d, F1).toVar(), m2 = T.step(d, F2).mul(float(1).sub(m1)).toVar();
    F2.assign(m1.mul(F1).add(float(1).sub(m1).mul(m2.mul(d).add(float(1).sub(m2).mul(F2)))));
    H2.assign(m1.mul(H1).add(float(1).sub(m1).mul(m2.mul(hx).add(float(1).sub(m2).mul(H2)))));
    F1.assign(min(d, F1)); H1.assign(m1.mul(hx).add(float(1).sub(m1).mul(H1)));
  });
  const s = H1.add(H2).toVar();
  return { e: sqrt(F2).sub(sqrt(F1)), a: s.mul(3.7).fract(), b: s.mul(11.3).fract() };
}
/** a material takes the block: colourNode wrapped once, emission added; returns what apply gave. The material must be a node material. */
export function attachBlock(env, mat, B, inputs = {}) {
  const T = env.TSL, base = mat.colorNode ?? T.materialColor, b4 = T.vec4(base), r = B.apply(inputs.base ?? b4.rgb);
  mat.colorNode = T.vec4(r.Cd, b4.a); mat.emissiveNode = (mat.emissiveNode ?? T.vec3(0)).add(r.emissive);
  if (r.rough) mat.roughnessNode = T.clamp((mat.roughnessNode ?? T.float(mat.roughness ?? 0.5)).add(r.rough), 0.04, 1);
  mat.needsUpdate = true;
  (mat.userData.blocks ??= []).push(B); return r;
}
/** the sphere of a stage or a test: a stand-in material showing a block over a base colour; env = { THREE, TSL } */
export function blockMaterial(env, B, base = [0.3, 0.3, 0.3], rough = 0.45, metal = 0) {
  const T = env.TSL, m = new env.THREE.MeshStandardNodeMaterial(), r = B.apply(T.vec3(...base));
  m.colorNode = r.Cd; m.emissiveNode = r.emissive; m.roughnessNode = r.rough ? T.clamp(T.float(rough).add(r.rough), 0.04, 1) : T.float(rough); m.metalnessNode = T.float(metal); m.userData.block = B; return m;
}
