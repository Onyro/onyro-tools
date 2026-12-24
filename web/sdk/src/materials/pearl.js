// THE PEARL: ONE nacre material for every bead of the coral world (the pearl grass's tips, the pearl clusters, the beads on coral rims, the seaweed's gas bladders), drawn by one shader whatever the body colour, so thousands of instances cost one pipeline. Lustre, orient and depth are live uniforms (no rebuild). const P = pearlMaterial(THREE, TSL, { body: 'white' | 'cream' | 'silver' | 'rose' | 'peach' | 'tahitian',...knobs, film, seed, ribbon, scale, edge, groove }) ribbon: true for thin blades and sheets: two-sided (back faces lit as their own side), light through the whole sheet in backlight (the thin knob), the baroque and grooves measured on the blade's own position over `scale` (m) instead of a sphere edge: a node or an attribute name, 0 down the middle.. 1 at the blade's edge (e.g. abs of the across share); without it the rim follows the outline seen from the eye groove: a node or an attribute name that runs ACROSS the blade (the across share): longitudinal grooves, `grooves` of them, shaded and bumped by grooveDepth P.material a MeshPhysicalNodeMaterial (opaque: compileAsync is safe on it) P.set({ lustre, orient, hue, milk, baroque, jitter, body, bodyColour, deep, orientA, orientB, orientC }) live: uniform writes only P.light(dirToLight, colour, intensity, ambient) the key light the backlight glow follows (world space, toward the light) and the light around it pearlGeometry(THREE, detail) a unit sphere hull (an icosphere; 8 for macro, 3 for a carpet of thousands, 1 far); its normals ARE the analytic sphere normals pearlDetail(radiusPx) the least detail whose outline strays under a quarter pixel at that on-screen radius (no facets at any distance) pearlInstances(THREE, P, list, { detail }) an InstancedMesh of pearls from [{ p: [x, y, z], r }], one draw PEARL_SCHEMA, PEARL_GROUPS, PEARL_PRESETS the playground's knob schema (sdk/src/recipes/playground.js): plain words, safe ranges, all live PEARL_ROLES the role colours a palette recolours (body, deep, orientA, orientB, orientC), for the Library-wide colour audit What each part does (view space, per fragment): lustre a sharp, bright core from a clear coat (roughness 0.1 down to 0.025) that also mirrors the environment, over a soft wide sheen from the base layer (roughness 0.55 down to 0.3) orient the nacre's thin-film overtone: a three-stop ramp in the palette's own colours (orientA > B > C, rose > green > blue by default) indexed by how far the surface turns from the eye, plus the hue knob and a little per pearl, so it shifts with the view angle toward the edges; it colours the sheen lobe (lit by the lights), tints the specular, and glows faintly at the rim; three's physical iridescence (thin film, IOR 1.6, thickness by hue) adds the real interference on top (film: false leaves it out) depth milkiness: a soft inner glow facing the eye, light through the rim when the key is behind (backlight translucency), and a warm wrapped terminator, all in the deep colour surface smooth: the hull's normals are the sphere's own (normalized position, interpolated and renormalized per fragment, exact on a sphere), so no facets at any distance; baroque adds faint growth rings round a per-pearl axis and tiny dimples, as a bump from screen derivatives (no tangents), in the lighting and the clear coat alike per pearl a hash of the instance index (or o.seed, a node, for merged meshes): lightness and warmth jitter, the overtone's hue, the rings' axis Never transparent. Needs an environment (scene.environment) for the clear coat's mirror; without one the base roughness stays at 0.3 or more so it never turns black.

const C = (THREE, h) => new THREE.Color(h);

/** the six bodies: role colours and the knobs that suit each (the Library's pearl kinds) */
export const PEARL_BODIES = {
  white: { words: 'white, the classic Akoya: silver-white with a rose overtone', body: '#cfcac4', deep: '#fff2ea', orientA: '#f6c9d4', orientB: '#c8ecd8', orientC: '#bcd2f4', lustre: 0.8, orient: 0.6, milk: 0.45 },
  cream: { words: 'cream: a warm ivory with a gold and green overtone', body: '#ddcdb0', deep: '#ffecd2', orientA: '#f7d6b6', orientB: '#d4ecc4', orientC: '#c6d8ee', lustre: 0.72, orient: 0.45, milk: 0.55 },
  silver: { words: 'silver: cool grey-white, a blue and green overtone, the brightest lustre', body: '#c3c8cc', deep: '#eaf2f8', orientA: '#d2c4ee', orientB: '#bfe8de', orientC: '#b7cff6', lustre: 0.9, orient: 0.55, milk: 0.3 },
  rose: { words: 'rose: a blush pink body with a rose and violet overtone', body: '#dcbab9', deep: '#ffe4e2', orientA: '#f7b6c8', orientB: '#d9c6f0', orientC: '#bfe1e6', lustre: 0.78, orient: 0.55, milk: 0.5 },
  peach: { words: 'peach: a soft apricot body with a gold and rose overtone, glowing warm', body: '#dfb39a', deep: '#ffd8c0', orientA: '#f8c0b8', orientB: '#f2e2a8', orientC: '#cfe2d6', lustre: 0.7, orient: 0.45, milk: 0.6 },
  tahitian: { words: 'black Tahitian: charcoal green with a peacock overtone (aubergine, green, gold)', body: '#2b302f', deep: '#3e5250', orientA: '#8a4f8c', orientB: '#3f8f6c', orientC: '#c9a24c', lustre: 0.92, orient: 0.85, milk: 0.12 },
};
export const PEARL_BODY_NAMES = Object.keys(PEARL_BODIES);

/** the role colours a palette recolours (C14: by role, never by member) */
export const PEARL_ROLES = {
  body: 'the pearl\'s body colour (what the eye sees facing it)',
  deep: 'the inner glow: light caught inside the nacre and through the rim in backlight',
  orientA: 'the overtone where the pearl faces the eye',
  orientB: 'the overtone half way round',
  orientC: 'the overtone at the edge',
  rimColour: 'the thin rim along a blade\'s edge (gold on the seaweed)',
};

export const PEARL_GROUPS = [['nacre', 'Nacre'], ['surface', 'Surface'], ['blade', 'Blade and rim'], ['colour', 'Colour']];
/** the playground's knob schema: plain words, safe ranges; every knob is live (uniforms) */
export const PEARL_SCHEMA = {
  body: { plain: 'body', words: 'the kind of pearl: its body colour, overtone and the lustre that suits it', type: 'choice', options: PEARL_BODY_NAMES.map((b) => [b, b === 'tahitian' ? 'Black Tahitian' : b[0].toUpperCase() + b.slice(1)]), group: 'colour', main: 1, live: true, named: { white: 'white', cream: 'cream', silver: 'silver', rose: 'rose', peach: 'peach', tahitian: 'black Tahitian' } },
  lustre: { plain: 'lustre', words: 'how sharp and bright the reflection is: a crisp mirror core over a soft wide sheen', range: [0, 1], group: 'nacre', main: 2, live: true, up: 'more lustrous', down: 'softer lustre' },
  orient: { plain: 'orient', words: 'the rainbow overtone that slides over the pearl as it turns', range: [0, 1], group: 'nacre', main: 3, live: true, up: 'stronger orient', down: 'quieter orient' },
  hue: { plain: 'overtone hue', words: 'turns the overtone round its colours (rose, green, blue by default)', range: [0, 1], group: 'nacre', main: 4, live: true, up: 'overtone turned', down: 'overtone turned back' },
  milk: { plain: 'milkiness', words: 'how much light glows inside: milky and soft, or clear and hard', range: [0, 1], group: 'nacre', main: 5, live: true, up: 'milkier', down: 'clearer' },
  baroque: { plain: 'baroque', words: 'faint growth rings and tiny dimples, as on a natural baroque pearl', range: [0, 1], group: 'surface', main: 6, live: true, up: 'more baroque', down: 'smoother' },
  jitter: { plain: 'variety', words: 'how much each pearl differs from its neighbours in lightness and warmth', range: [0, 0.5], group: 'surface', main: 7, live: true, up: 'more varied', down: 'more even' },
  bodyColour: { plain: 'body colour', words: 'the body colour itself (the palette\'s body role)', type: 'colour', group: 'colour', main: 8, live: true, noun: 'body' },
  deep: { plain: 'inner glow', words: 'the colour of the light inside (the palette\'s deep role)', type: 'colour', group: 'colour', live: true, noun: 'glow' },
  orientA: { plain: 'overtone, front', words: 'the overtone facing the eye', type: 'colour', group: 'colour', live: true, noun: 'overtone' },
  orientB: { plain: 'overtone, middle', words: 'the overtone half way round', type: 'colour', group: 'colour', live: true, noun: 'overtone' },
  orientC: { plain: 'overtone, edge', words: 'the overtone at the edge', type: 'colour', group: 'colour', live: true, noun: 'edge overtone' },
  thin: { plain: 'light through', words: 'how much light passes through a thin blade from behind (ribbons; 0 for solid pearls)', range: [0, 1], group: 'blade', live: true, up: 'more light through', down: 'more solid' },
  rim: { plain: 'rim', words: 'a thin bright rim along every edge, as the gold edge of the seaweed blades', range: [0, 1], group: 'blade', live: true, up: 'brighter rim', down: 'fainter rim' },
  rimWidth: { plain: 'rim width', words: 'how far in from the edge the rim reaches', range: [0.01, 0.5], group: 'blade', live: true, up: 'wider rim', down: 'finer rim' },
  rimColour: { plain: 'rim colour', words: 'the rim\'s colour (the palette\'s rim role)', type: 'colour', group: 'blade', live: true, noun: 'rim' },
  grooves: { plain: 'grooves', words: 'fine grooves running along the blade', range: [0, 40], int: true, group: 'blade', live: true, up: 'more grooves', down: 'fewer grooves' },
  grooveDepth: { plain: 'groove depth', words: 'how deep the grooves shade', range: [0, 1], group: 'blade', live: true, up: 'deeper grooves', down: 'shallower grooves' },
};
const RANGE = Object.fromEntries(Object.entries(PEARL_SCHEMA).filter(([, s]) => s.range).map(([k, s]) => [k, s.range]));

/** a body's full knob set (its role colours and the knobs that suit it) */
export function pearlKnobs(body = 'white', over = {}) {
  const b = PEARL_BODIES[body] ?? PEARL_BODIES.white;
  return { body: PEARL_BODIES[body] ? body : 'white', lustre: b.lustre, orient: b.orient, hue: 0, milk: b.milk, baroque: 0, jitter: 0.12, bodyColour: b.body, deep: b.deep, orientA: b.orientA, orientB: b.orientB, orientC: b.orientC, rim: 0, rimWidth: 0.1, rimColour: '#d6a548', grooves: 0, grooveDepth: 0, ...over };
}
export const PEARL_PRESETS = Object.fromEntries(PEARL_BODY_NAMES.map((b) => [b, { words: PEARL_BODIES[b].words, knobs: pearlKnobs(b) }]).concat([
  ['baroque', { words: 'a natural baroque pearl: growth rings and dimples, a stronger orient', knobs: pearlKnobs('white', { baroque: 0.75, orient: 0.65, jitter: 0.2 }) }],
  ['seaweed nacre', { words: 'the seaweed blades: ivory and peach nacre, pink, lilac and green glints, light through, a thin gold rim, grooves along', ribbon: true, knobs: pearlKnobs('cream', { bodyColour: '#eadccb', deep: '#ffd6bc', orientA: '#f2b6c6', orientB: '#cbb6ee', orientC: '#b9e4cc', lustre: 0.7, orient: 0.75, milk: 0.6, thin: 0.8, rim: 0.9, rimWidth: 0.1, rimColour: '#d9a845', grooves: 12, grooveDepth: 0.45 }) }],
  ['seaweed slate', { words: 'the blue-grey and slate blades that alternate with the ivory ones, the same glints and gold rim', ribbon: true, knobs: pearlKnobs('silver', { bodyColour: '#7f8d99', deep: '#c9d6e6', orientA: '#e3b4d0', orientB: '#c3b6ec', orientC: '#a9dcc6', lustre: 0.75, orient: 0.7, milk: 0.4, thin: 0.6, rim: 0.9, rimWidth: 0.1, rimColour: '#d9a845', grooves: 12, grooveDepth: 0.45 }) }],
]));

/** safe values: numbers clamped to their ranges, colours kept as given */
export function validatePearl(k = {}) {
  const out = { ...k };
  for (const [key, [a, b]] of Object.entries(RANGE)) if (out[key] != null) out[key] = Math.max(a, Math.min(b, +out[key] || 0));
  if (out.body != null && !PEARL_BODIES[out.body]) out.body = 'white';
  return out;
}

export function pearlRolesFrom(palette = {}) {
  const r = {}, pick = (...ks) => ks.map((k) => palette[k]).find((v) => typeof v === 'string');
  const body = pick('pearl', 'body', 'ivory', 'highlight'); if (body) r.bodyColour = body;
  const deep = pick('deep', 'glow', 'pearlGlow'); if (deep) r.deep = deep;
  const ot = palette.overtone ?? palette.orient; if (Array.isArray(ot)) [r.orientA, r.orientB, r.orientC] = ot;
  return r;
}

export function pearlMaterial(THREE, TSL, o = {}) {
  const { float, vec3, vec4, uniform, normalize, abs, dot, pow, mix, clamp, smoothstep, fract, sin, cos, cross, sign, max, length, positionView, normalView, normalViewGeometry, normalGeometry, positionGeometry, faceDirection, cameraViewMatrix, instanceIndex, hash, varying, dFdx, dFdy, mx_noise_float, nodeObject, attribute } = TSL;
  const RIB = !!o.ribbon, k0 = validatePearl(pearlKnobs(o.body ?? 'white', { thin: RIB ? 0.75 : 0, ...o }));
  const nodeOf = (x) => x == null ? null : typeof x === 'string' ? attribute(x, 'float') : nodeObject(x);
  const U = {
    lustre: uniform(k0.lustre), orient: uniform(k0.orient), hue: uniform(k0.hue), milk: uniform(k0.milk), baroque: uniform(k0.baroque), jitter: uniform(k0.jitter),
    body: uniform(C(THREE, k0.bodyColour)), deep: uniform(C(THREE, k0.deep)), oA: uniform(C(THREE, k0.orientA)), oB: uniform(C(THREE, k0.orientB)), oC: uniform(C(THREE, k0.orientC)),
    lightDir: uniform(new THREE.Vector3(...(o.lightDir ?? [-0.5, 0.7, 0.4])).normalize()), lightColour: uniform(C(THREE, o.lightColour ?? '#fff3e6')), lightI: uniform(o.lightIntensity ?? 2.5),
    ambient: uniform(C(THREE, o.ambient ?? '#9a948c')),
    thin: uniform(k0.thin), rim: uniform(k0.rim), rimWidth: uniform(k0.rimWidth), rimColour: uniform(C(THREE, k0.rimColour)), grooves: uniform(k0.grooves), grooveDepth: uniform(k0.grooveDepth),
  };
  const m = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.4, metalness: 0, side: RIB ? THREE.DoubleSide : THREE.FrontSide });

  // ---- per pearl: four hashes of the instance index (in the vertex stage, flat across the pearl), or the caller's seed node for a merged mesh
  const iSeed = o.seed != null ? nodeObject(o.seed).mul(9973).toUint() : instanceIndex.add(o.seedOffset ?? 0);
  const R4 = varying(vec4(hash(iSeed.mul(4)), hash(iSeed.mul(4).add(1)), hash(iSeed.mul(4).add(2)), hash(iSeed.mul(4).add(3)))).toVar('pR');

  // ---- surface: the hull's normals are the sphere's (smooth); baroque bumps them by screen derivatives of a height (growth rings round a per-pearl axis, tiny dimples)
  const nL = (RIB ? positionGeometry.div(o.scale ?? 0.05) : normalize(normalGeometry)).toVar('pNL');
  const axis = normalize(vec3(R4.y.sub(0.5).mul(0.6), float(1), R4.z.sub(0.5).mul(0.6)));
  const t = dot(nL, axis), rings = sin(t.mul(float(9).add(R4.w.mul(6))).mul(Math.PI)).mul(0.5).add(0.5);
  const dimp = mx_noise_float(nL.mul(9).add(R4.xyz.mul(37))), fine = mx_noise_float(nL.mul(23).add(R4.zxy.mul(17)));
  // the pearl's size on screen and in metres from the same derivatives (the unit sphere's change against the view position's): the bump is a share of the radius at any scale,
  // and each detail fades out before it is finer than a few pixels (no glitter on a far pearl)
  const sx = dFdx(positionView), sy = dFdy(positionView), dn = max(length(dFdx(nL)).add(length(dFdy(nL))), 1e-6), rad = length(sx).add(length(sy)).div(dn), ppu = float(2).div(dn);
  const gN = nodeOf(o.groove), ridge = gN ? cos(gN.mul(U.grooves).mul(Math.PI * 2)).mul(0.5).add(0.5).toVar('pRidge') : null;
  const hu = U.baroque.mul(rings.mul(0.35).mul(smoothstep(20, 50, ppu)).add(dimp.mul(0.9).mul(smoothstep(25, 70, ppu))).add(fine.mul(0.3).mul(smoothstep(70, 200, ppu)))).mul(0.005).add(ridge ? ridge.mul(U.grooveDepth).mul(0.01).mul(smoothstep(30, 90, ppu.div(max(U.grooves, 1)))) : float(0)).toVar('pHu');
  const h = hu.mul(rad).toVar('pH');
  // a ribbon's back face is lit as its own side: the geometry's normal turned to face the eye here;
  const N0 = (RIB ? normalize(normalViewGeometry).mul(faceDirection) : normalView).toVar('pN0');
  const r1 = cross(sy, N0), r2 = cross(N0, sx), det = dot(sx, r1);
  const grad = sign(det).mul(dFdx(h)).mul(r1).add(sign(det).mul(dFdy(h)).mul(r2));
  const N = normalize(abs(det).mul(N0).sub(grad)).toVar('pN');
  m.normalNode = RIB ? N.mul(faceDirection) : N; m.clearcoatNormalNode = N;

  const V = normalize(positionView.negate()).toVar('pV'), ndv = clamp(dot(N, V), 0, 1).toVar('pNdv'), edge = float(1).sub(ndv).toVar('pEdge');

  // ---- orient: the overtone ramp (A > B > C > A) by how far the surface turns from the eye, the hue knob, and a little per pearl
  const f = fract(U.hue.add(edge.mul(0.85)).add(R4.w.sub(0.5).mul(0.12)).add(hu.mul(6))).mul(3).toVar('pF');
  const ot = mix(mix(mix(vec3(U.oA), vec3(U.oB), smoothstep(0, 1, f)), vec3(U.oC), smoothstep(1, 2, f)), vec3(U.oA), smoothstep(2, 3, f)).toVar('pOt');

  // ---- body: per-pearl lightness and warmth, darker and a touch richer toward the rim, milky lift where it faces the eye
  const lift = R4.x.sub(0.5).mul(U.jitter).mul(0.9), warm = R4.y.sub(0.5).mul(U.jitter);
  const bodyJ = clamp(vec3(U.body).mul(float(1).add(lift)).add(vec3(warm.mul(0.06), warm.mul(0.01), warm.mul(-0.07))), 0.005, 1).toVar('pBody');
  const facing = pow(ndv, 0.6);
  const shaded = bodyJ.mul(mix(float(0.58), float(1), facing));
  const otSat = pow(ot.div(max(ot.x, max(ot.y, max(ot.z, 0.05)))), vec3(2.2)).toVar('pOtS');
  const tintK = U.orient.mul(smoothstep(0.1, 0.9, edge).mul(0.7).add(0.22));
  const groove = ridge ? mix(float(1), float(0.62).add(ridge.mul(0.38)), U.grooveDepth) : float(1);
  // the rim: a thin band in from the blade's edge (or the outline seen from the eye), a warm metal there
  const eN = nodeOf(o.edge), rimK = U.rim.mul(smoothstep(float(1).sub(U.rimWidth), float(1), eN ? clamp(eN, 0, 1) : edge)).toVar('pRim');
  m.colorNode = mix(mix(shaded.mul(mix(vec3(1), otSat, tintK)), vec3(U.deep), U.milk.mul(0.22).mul(pow(ndv, 2))).mul(groove), vec3(U.rimColour), rimK);
  m.metalnessNode = rimK.mul(0.85);

  // ---- lustre: the clear coat's sharp core and mirror, the base layer's soft wide sheen
  m.clearcoatNode = mix(float(0.55), float(1), U.lustre);
  m.clearcoatRoughnessNode = mix(float(0.1), float(0.025), U.lustre);
  m.roughnessNode = mix(float(0.55), float(0.3), U.lustre);
  m.specularIntensityNode = mix(float(0.6), float(1), U.lustre);
  m.specularColorNode = mix(vec3(1), ot, U.orient.mul(0.8));
  m.iorNode = float(1.6);
  m.sheenNode = ot.mul(U.orient).mul(1.2);
  m.sheenRoughnessNode = float(0.38);
  if (o.film !== false) {
    m.iridescenceNode = U.orient.mul(0.55);
    m.iridescenceIORNode = float(1.6);
    m.iridescenceThicknessNode = mix(float(280), float(560), fract(U.hue.add(R4.w.mul(0.15))));
  }

  // ---- depth: the glow inside (facing the eye), light through the rim when the key is behind, a warm wrapped terminator; the overtone's faint rim
  const L = normalize(cameraViewMatrix.mul(vec4(U.lightDir, 0)).xyz).toVar('pL'), nl = dot(N, L);
  const key = vec3(U.lightColour).mul(U.lightI);
  const back = pow(clamp(dot(L, V.negate()), 0, 1), 2).mul(mix(pow(edge, 1.2).mul(0.8).add(0.2), float(1), U.thin)).mul(0.5);
  // a thin sheet: light on its far side comes through, stained by the deep colour, darker in the grooves
  const through = clamp(nl.negate(), 0, 1).mul(0.7).mul(U.thin).mul(groove);
  const wrapT = clamp(nl.mul(0.5).add(0.5), 0, 1).sub(clamp(nl, 0, 1)).mul(0.22);
  const inner = vec3(U.ambient).mul(pow(ndv, 2).mul(0.18)).add(key.mul(back.add(wrapT).add(through)));
  const deepJ = vec3(U.deep).mul(mix(float(0.6), float(1), max(bodyJ.x, max(bodyJ.y, bodyJ.z))));
  m.emissiveNode = deepJ.mul(inner).mul(U.milk.mul(float(1).sub(U.thin)).add(U.thin)).add(ot.mul(vec3(U.ambient)).mul(pow(edge, 2.5)).mul(U.orient).mul(0.35)).add(vec3(U.rimColour).mul(vec3(U.ambient)).mul(rimK).mul(0.35));

  const set = (k = {}) => {
    if (k.body && PEARL_BODIES[k.body] && k.body !== cur.body) k = { ...pearlKnobs(k.body), ...k };
    const v = validatePearl(k);
    for (const n of ['lustre', 'orient', 'hue', 'milk', 'baroque', 'jitter', 'thin', 'rim', 'rimWidth', 'grooves', 'grooveDepth']) if (v[n] != null) U[n].value = v[n];
    for (const [n, u] of [['bodyColour', 'body'], ['deep', 'deep'], ['orientA', 'oA'], ['orientB', 'oB'], ['orientC', 'oC'], ['rimColour', 'rimColour']]) if (v[n] != null) U[u].value.set(v[n]);
    Object.assign(cur, v);
  };
  const cur = { ...k0 };
  const light = (dir, colour, intensity, ambient) => {
    if (dir) U.lightDir.value.set(...(Array.isArray(dir) ? dir : [dir.x, dir.y, dir.z])).normalize();
    if (colour != null) U.lightColour.value.set(colour); if (intensity != null) U.lightI.value = intensity; if (ambient != null) U.ambient.value.set(ambient);
  };
  m.name = 'pearl'; m.userData.pearl = true;
  return { material: m, U, set, light, get knobs() { return { ...cur }; } };
}

/** a unit sphere hull: three's icosphere has 20 (d + 1)^2 triangles and about 10 (d + 1) edges round its outline: detail 8 for macro (1620), 3 for a carpet of thousands (320), 1 far (80) */
export function pearlDetail(radiusPx) { const segs = Math.PI / Math.acos(Math.max(-1, 1 - 0.25 / Math.max(1, radiusPx))); return Math.max(0, Math.min(12, Math.ceil(segs / 10) - 1)); }
export function pearlGeometry(THREE, detail = 8) {
  const g = new THREE.IcosahedronGeometry(1, Math.max(0, Math.min(12, detail | 0))), p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), l = Math.hypot(x, y, z) || 1; n.setXYZ(i, x / l, y / l, z / l); }
  n.needsUpdate = true; return g;
}

/** pearls as one InstancedMesh from [{ p: [x, y, z], r }] (one draw, one shader) */
export function pearlInstances(THREE, P, list, o = {}) {
  const geo = o.geometry ?? pearlGeometry(THREE, o.detail ?? 3), mesh = new THREE.InstancedMesh(geo, P.material, list.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), T = new THREE.Vector3();
  list.forEach((b, i) => { T.set(...b.p); S.setScalar(b.r); M.compose(T, Q, S); mesh.setMatrixAt(i, M); });
  mesh.instanceMatrix.needsUpdate = true; mesh.castShadow = o.castShadow ?? true; mesh.receiveShadow = o.receiveShadow ?? true; mesh.name = o.name ?? 'pearls';
  return mesh;
}
