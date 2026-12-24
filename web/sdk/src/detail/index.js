// THE CLOSE DETAIL LAYER. Recipes call it by id instead of each drawing its own: the stone is laid stone by stone (stones.js), carved by parallax and shadowed by the sun (relief.js, from threejs-silhouette-pom, MIT), weathered where weather really lands (decals.js), with crumbs and grit at its foot (debris.js). It fades with distance on its own: the parallax stops at about a centimetre a pixel, the tile's mip chain settles every stone and gap to the wall's mean colour, the decals are low-frequency, so far away it costs a few texture reads. stoneMaterial(env, o) a MeshStandardNodeMaterial for a wall body, a coping stone, a barn wall: env { THREE, TSL } o: { kind: 'drystone' | 'coursed-rubble' | 'rough-stone', c1, c2 (the stone's two colours: '#hex' sRGB or linear [r, g, b]), mortar ('#hex', lime kinds), scale (the stones' size, relative), relief (the depth, relative; 0 flat), age, wet, care (1 kept, 0 let go), exposure, seed, top (the wall's top above its foot, m), sun (a THREE.Vector3 toward the sun, world; shared, so moving it moves every wall's shadows), pom (false: no parallax), palette (decals.js P), look (a LOOKS id: colours and palette fitted to a photo, e.g. 'dales-lane'), frameAttr (a vec3 attribute the tile is laid by where the mesh's normals curve: copes.js's 'frameN'), rosettes (false: no lichen rosettes, for a cost check), weather } detailStoneMaterial the same function under a name that does not clash with kit/stones.js's stoneMaterial material.userData.detail = { uniforms, tile: { kind, w, h, stats } }: set uniforms.age.value and the rest live fromMasonry(spec, o) the options for a masonry spec (kit/masonry.js masonrySpec: c1, c2, mortar linear; L, H the unit size), so the masonry shader's walls can take this layer by one hook DETAIL the registry by id (C15 `uses`): 'detail:drystone', 'detail:coursed-rubble', 'detail:rough-stone', 'detail:debris'
import { stoneTile, STONE_KINDS, STONE_KIND_IDS } from './stones.js';
import { frameOf, marchOf, shadowOf } from './relief.js';
import { decalsOf, rosettesOf } from './decals.js';
import { debrisAlong, debrisMesh } from './debris.js';
export { stoneTile, STONE_KINDS, STONE_KIND_IDS, frameOf, marchOf, shadowOf, decalsOf, rosettesOf, debrisAlong, debrisMesh };

const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const rgb = (c, d) => (Array.isArray(c) ? c : /^#[0-9a-f]{6}$/i.test(String(c)) ? [1, 3, 5].map((i) => lin(parseInt(String(c).slice(i, i + 2), 16) / 255)) : d);

// LOOKS: a stone's colours and its weathering palette fitted to a reference photo's close crop (o.look; it wins over c1 and c2, so an owner opts in by naming it). Linear rgb. luma at the 10th, 50th and 90th percentile 47, 117, 170 of 255; ours in the Lab's lane view after the fit 29, 111, 163 (the mids and lights match, the darkest tenth is still too dark: deep gaps and parallax shadow). Pale lichen-grey to warm limestone, crust over about half of each face, yellow on the tops, moss in the lower joints. The photo is graded to orange (its blue is crushed, R/G 1.39 on the faces against our 1.09), so the hue is not copied: the warmth comes from the scene's evening sun, not the stone. the darkest tenth lifted: a gap's floor 0.26 of the stone, the crevice floor 0.84 (cavMin), the sun's shadow in the gaps 0.5 deep (shade; was 0.7), the ambient occlusion floor 0.5 (aoMin; was 0.35). the lane's crust read as camouflage on a barn from the field; colours stay the owner's.
export const LOOKS = {
  'dales-lane': { label: 'Dales lane limestone', c1: [0.53, 0.5, 0.43], c2: [0.4, 0.34, 0.25], gap: 0.26, cavMin: 0.84, shade: 0.5, aoMin: 0.5,
    palette: { crust: [0.56, 0.55, 0.5], crustShare: 0.6, lichen: [0.44, 0.44, 0.39], lichenSun: [0.5, 0.41, 0.15], lichenDark: [0.04, 0.037, 0.032], lichenShare: 1.1, moss: [0.05, 0.085, 0.018], mossLit: [0.16, 0.22, 0.045], soil: [0.12, 0.095, 0.065] } },
  'dales-barn': { label: 'Dales barn gritstone', palette: { crust: [0.42, 0.41, 0.37], crustShare: -0.45, lichenShare: 0.5 } },
};

// SHADE: how dark a kind's gaps, crevices and self-shadow read when no look names its own. A dry gap is lit by the sky and the verge, never black paint: the dry-stone and rough-stone defaults now carry the lane's lift; a look still wins key by key.
export const SHADE = {
  drystone:         { gap: 0.24, cavMin: 0.82, shade: 0.52, aoMin: 0.5 },
  'coursed-rubble': { gap: 0.07, cavMin: 0.62, shade: 0.7, aoMin: 0.35 },
  'rough-stone':    { gap: 0.2, cavMin: 0.78, shade: 0.55, aoMin: 0.48 },
};

const TEX = new Map();
/** the tile's two textures, shared by every material of the kind (one upload, mipmapped, wrapping) */
export function tileTextures(THREE, kind, o = {}) {
  const tile = stoneTile(kind, o), key = kind + '|' + tile.w + '|' + (o.seed ?? 1);
  if (TEX.has(key)) return TEX.get(key);
  const mk = (data, name) => { const t = new THREE.DataTexture(data, tile.w, tile.h, THREE.RGBAFormat, THREE.UnsignedByteType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.colorSpace = THREE.NoColorSpace; t.name = 'detail-' + kind + '-' + name; t.needsUpdate = true; return t; };
  const out = { tile, t1: mk(tile.t1, 'height'), t2: mk(tile.t2, 'normal') }; TEX.set(key, out); return out;
}

export function stoneMaterial(env, o = {}) {
  const { THREE, TSL } = env, kind = STONE_KINDS[o.kind] ? o.kind : 'drystone', K = STONE_KINDS[kind], { tile, t1, t2 } = tileTextures(THREE, kind, { seed: o.tileSeed ?? 1 });
  const { float, vec2, vec3, vec4, uniform, texture, normalize, mix, smoothstep, clamp, max, length, sqrt, dFdx, dFdy, positionWorld, positionLocal, cameraViewMatrix, modelNormalMatrix } = TSL;
  const L = LOOKS[o.look] ?? null, SH = { ...SHADE[kind], ...Object.fromEntries(Object.entries(L ?? {}).filter(([k]) => k in SHADE.drystone)) }, c1 = rgb(L?.c1 ?? o.c1, [0.36, 0.33, 0.28]), c2 = rgb(L?.c2 ?? o.c2, [0.2, 0.19, 0.17]), mo = rgb(o.mortar, [0.55, 0.52, 0.46]), pal = { ...(L?.palette ?? {}), ...(o.palette ?? {}) };
  const U = { c1: uniform(new THREE.Color(...c1)), c2: uniform(new THREE.Color(...c2)), mortar: uniform(new THREE.Color(...mo)), scale: uniform(o.scale ?? 1), relief: uniform(o.relief ?? 1),
    age: uniform(o.age ?? 0.5), wet: uniform(o.wet ?? 0.2), care: uniform(o.care ?? 0.6), exposure: uniform(o.exposure ?? 0.6), top: uniform(o.top ?? 1.4),
    seed: uniform(new THREE.Vector2(((o.seed ?? 1) * 0.6180339) % 1 * 37.0, ((o.seed ?? 1) * 0.3819660) % 1 * 11.0)), sun: o.sun?.isVector3 ? uniform(o.sun) : uniform(new THREE.Vector3(0.4, 0.6, 0.5).normalize()), sunOn: uniform(o.sun ? 1 : 0),
    weather: uniform(o.weather?.isVector3 ? o.weather : new THREE.Vector3(...(Array.isArray(o.weather) ? o.weather : WEATHER)).normalize()) };
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.92, metalness: 0 });
  const F = frameOf(TSL, { frame: o.frameAttr ? TSL.attribute(o.frameAttr, 'vec3') : null }), tileM = vec2(tile.tileW, tile.tileH).mul(U.scale), depthM = float(tile.depth).mul(U.scale).mul(U.relief);
  const uv0 = F.uvM.div(tileM).add(U.seed.div(vec2(tile.tileW, tile.tileH))).toVar(), gx = dFdx(uv0), gy = dFdy(uv0);
  // the pixel footprint: the parallax runs while a pixel is under about a centimetre, full under 4 mm
  const px = max(length(dFdx(positionWorld)), length(dFdy(positionWorld))), k = o.pom === false ? float(0) : smoothstep(0.012, 0.004, px).mul(U.relief.min(1)).toVar();
  const hit = marchOf(TSL, { tex: t1, uv: uv0, T: F.T, B: F.B, N: F.N, tileM, depthM, k, maxLayers: 48 }).toVar(), uvP = hit.xy;
  const lit = shadowOf(TSL, { tex: t1, uv: uvP, depth: hit.z, T: F.T, B: F.B, N: F.N, tileM, depthM, sun: U.sun, k: k.mul(U.sunOn) });
  const s1 = texture(t1, uvP).grad(gx, gy), s2 = texture(t2, uvP).grad(gx, gy);
  const mask = s1.y, tone = s1.z, cav = s1.w, ledge = s2.z, spots = s2.w;
  // the crust in the colour: a crest of the centimetre relief paler, a pit or crack darker (the height against itself two mips coarser, in mm); it settles to nothing with the mips
  const s1c = texture(t1, uvP).grad(gx.mul(5), gy.mul(5)), fineA = clamp(s1.x.sub(s1c.x).mul(tile.depth * 1000 * 0.13), -0.38, 0.24).mul(mask).mul(smoothstep(0.75, 0.98, s1c.y)).toVar();
  // the stone: each its own tone between the two colours, a few warmer (iron) and a few paler; the gap dark and deep in a dry wall, lime in a mortared one
  const warm = smoothstep(0.55, 0.72, tone).mul(float(1).sub(smoothstep(0.8, 0.95, tone)));
  const stoneC = mix(vec3(U.c1), vec3(U.c2), tone).mul(mix(vec3(1), vec3(1.1, 1.0, 0.82), warm.mul(0.7)));
  // a dry gap's floor: 7 % of the stone by default; a look may lift it
  const gapC = K.mortar ? vec3(U.mortar).mul(mix(float(0.5), float(1), cav)) : stoneC.mul(SH.gap);
  // the weathering is laid on the stone's albedo first, then the cavity and the sun's shadow in the gaps darken both (lichen in a hollow is in shadow too); the face's world normal, for the lichen rosettes (up faces and the weather side)
  const Nw = normalize(TSL.modelWorldMatrix.mul(vec4(F.N, 0)).xyz);
  const D = decalsOf(TSL, { color: mix(gapC, stoneC, mask), mask, cav, ledge, spots, uvM: F.uvM, above: positionLocal.y, top: U.top, U, P: pal, ...(o.rosettes === false ? {} : { Nw }) });
  const gapMoss = D.moss.mul(float(1).sub(mask)).toVar();
  const occ = mix(mix(float(1), float(0.5), float(1).sub(cav).mul(gapMoss)), mix(float(SH.cavMin), float(1), cav), mask);
  mat.colorNode = D.color.mul(occ).mul(fineA.mul(float(1).sub(D.moss.mul(0.7))).add(1)).mul(mix(float(1), lit, float(SH.shade).mul(float(1).sub(gapMoss.mul(0.6)))));
  mat.roughnessNode = D.rough;
  mat.aoNode = mix(mix(float(SH.aoMin), float(1), cav), float(0.85), gapMoss);
  // the normal: the tile's, at the landed point, in the wall frame, to view space (its mips flatten it far away); moss softens it
  mat.normalNode = TSL.Fn(() => {
    const nxy = s2.xy.mul(2).sub(1).mul(U.relief.min(1.5)).mul(float(1).sub(D.moss.mul(0.5))), nz = sqrt(clamp(float(1).sub(TSL.dot(nxy, nxy)), 0.02, 1));
    const nL = normalize(F.T.mul(nxy.x).add(F.B.mul(nxy.y)).add(F.N.mul(nz)));
    return normalize(cameraViewMatrix.mul(vec4(modelNormalMatrix.mul(nL), 0)).xyz);
  })();
  mat.name = 'detail-' + kind;
  mat.userData.detail = { uniforms: U, kind, look: o.look ?? null, palette: o.palette ?? null, c1, c2, tile: { kind, w: tile.w, h: tile.h, stats: tile.stats } };
  return mat;
}

/** options for stoneMaterial from a masonry spec (kit/masonry.js: masonrySpec(P, slot, palette)) and the wall's knobs P: the stone's colours and size carry over; masonry's care is neglect */
export function fromMasonry(spec, P = {}, o = {}) {
  const kind = P.kind === 'drystone' ? 'drystone' : P.kind === 'rubble' || P.kind === 'coursed' ? 'coursed-rubble' : 'rough-stone';
  return { kind, c1: spec.c1, c2: spec.c2, mortar: spec.mortar, scale: clamp01(P.unitScale ?? 1, 0.5, 2.5), relief: P.relief ?? 1, age: P.age ?? 0.5, wet: P.wet ?? 0.2, care: 1 - Math.min(1, (P.care ?? 0) * 2), seed: P.seed ?? 1, ...o };
}
const clamp01 = (x, a, b) => Math.max(a, Math.min(b, x));
/* the default weather side: the rain-bearing wind's direction in the world (toward where it comes from); an owner or the route passes o.weather (a shared THREE.Vector3, or [x, y, z]) */
export const WEATHER = [-0.6, 0, 0.8];

/* the registry: what a recipe names in its `uses` */
export const DETAIL = {
  'detail:drystone':       { label: 'Dry-stone up close', make: (env, o) => stoneMaterial(env, { ...o, kind: 'drystone' }), note: 'small irregular stones with deep shadowed gaps, pinning stones, lichen and moss where they collect' },
  'detail:coursed-rubble': { label: 'Coursed rubble up close', make: (env, o) => stoneMaterial(env, { ...o, kind: 'coursed-rubble' }), note: 'thin flat stones in tight courses, recessed lime, soot and lichen as decals' },
  'detail:rough-stone':    { label: 'Rough stone up close', make: (env, o) => stoneMaterial(env, { ...o, kind: 'rough-stone' }), note: 'one split rock face: facets, pits, hairline cracks; copings, through-stones, gateposts' },
  'detail:joint-plants':   { label: 'Ferns in the joints', module: './plants.js', note: 'small wall ferns (polypody, spleenwort: the fern) rooted in the gaps of the lower courses, found in the same stone tile; jointSpots(line, o) then jointPlants(env, spots)' },
  'detail:copes':          { label: 'Copes on edge', module: './copes.js', note: 'the top of a dry-stone wall as a jagged row of thin split stones stood on edge, leaning in runs, broken tops, a fallen one with neglect; copeRow(env, line, { top, width, care, look, sun })' },
  'detail:lichen-rosettes': { label: 'Lichen rosettes', in: 'stoneMaterial', note: 'crusty grey-green and yellow rosettes 1 to 5 cm, thick on the copes, the wall top and the weather side (o.weather), with age and exposure; in every stone material (decals.js rosettesOf; palette rosetteShare, rosetteYellowShare, rosetteSize)' },
  'detail:wall-foot':     { label: 'Wall-foot strip', module: './plants.js', note: 'the green strip where a wall meets the field or the lane: rank grass, nettles, ferns and red campion in runs, from the Library (tuft, fern, botany flower rows); footSpots(line, { care, wet, exposure, mix }) then jointPlants(env, spots)' },
  'detail:debris':       { label: 'Crumbs at the foot', make: (env, o) => debrisMesh(env, debrisAlong(o.line ?? [[-1, 0], [1, 0]], o), o), note: 'stone crumbs and grit along a wall foot, more with neglect' },
};
export { stoneMaterial as detailStoneMaterial };
export const meta = { id: 'detail', label: 'Close detail', owner: 'close-detail', uses: ['reference/oss/threejs-silhouette-pom'] };
