// Shared per-object uniforms for every villa material layer. One material per material type serves every house:
// each mesh carries userData { tint, kind, fade, glow, v } and v (shared by all meshes of one house) carries
// { wear: Vector4(age, stains, chips, moss), grime, seed, groundY, night, lampCol, lampPower, poolLight }.
// The uniforms read those values per draw (onObjectUpdate), so changing a house's colour or wear is a value write, never a rebuild.
const cache = new WeakMap();
export const meta = { id: 'villa-objects', label: 'Villa per-object values', note: 'Per-draw uniforms shared by the villa layers (no look of its own).' };
export const schema = {};
export function objectUniforms(THREE, TSL) {
  let U = cache.get(TSL); if (U) return U;
  const { uniform } = TSL, W = new THREE.Color(1, 1, 1), Z4 = new THREE.Vector4(0, 0, 0, 0), WARM = new THREE.Color(1, 0.72, 0.45);
  const ou = (def, get) => uniform(def).onObjectUpdate(({ object }) => { const v = get(object.userData); return v === undefined || v === null ? def : v; });
  U = {
    tint: uniform(new THREE.Color(1, 1, 1)).onObjectUpdate(({ object }) => object.userData.tint || W),
    kind: ou(0, u => u.kind),
    fade: ou(1, u => u.fade),
    glow: ou(1, u => u.glow),
    wear: uniform(new THREE.Vector4()).onObjectUpdate(({ object }) => object.userData.v?.wear || Z4),
    grime: ou(0, u => u.v?.grime),
    seed: ou(0, u => u.v?.seed),
    groundY: ou(0, u => u.v?.groundY),
    night: ou(0, u => u.v?.night),
    lampPower: ou(1, u => u.v?.lampPower),
    poolLight: ou(0, u => u.v?.poolLight),
    lampSurf: ou(1, u => u.v?.lampSurf),
    lampsOn: ou(0, u => u.v?.lampsOn),   /* the room lamps' level (villa.js syncLamps), so a fitting glows as brightly as the light it gives */
    lampCol: uniform(new THREE.Color(1, 0.72, 0.45)).onObjectUpdate(({ object }) => object.userData.v?.lampCol || WARM),
  };
  cache.set(TSL, U); return U;
}
// helpers shared by the layers
export function helpers(TSL) {
  const { fract, sin, vec2, float, dot, screenCoordinate, floor } = TSL;
  const hash2 = (a, b) => fract(sin(float(a).mul(127.1).add(float(b).mul(311.7))).mul(43758.5453));
  const dither = () => hash2(floor(screenCoordinate.x), floor(screenCoordinate.y));
  return { hash2, dither };
}
// LOD cross-fade: fade in [0,1] = keep where dither < fade (incoming), fade in (1,2] = keep where dither >= fade-1 (outgoing)
export function fadeMask(THREE, TSL) {
  const U = objectUniforms(THREE, TSL), { dither } = helpers(TSL), d = dither();
  return U.fade.lessThanEqual(1).select(d.lessThan(U.fade), d.greaterThanEqual(U.fade.sub(1)));
}
