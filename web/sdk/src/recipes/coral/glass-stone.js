// GLASS STONE. River-worn glass: a pebble or a marble of coloured glass, clear (it refracts what is behind it) or frosted (sea glass: light through a milky skin), a bright rim where the light catches its edge. Not a new material: the shape is a displaced sphere and the look is the glass member (sdk/src/materials/glass-member.js: the refract tier for clear, translucent for frosted) over a standard material whose colour is the tint, per instance where a caller places many. GLASS_STONE_SCHEMA the knobs (a recipe schema: number knobs with min, max, default, words; tint a palette role) GLASS_STONE_VARIATIONS round (marbles), clear (river pebbles), frosted (sea glass) GLASS_TINTS the tint roles' colours when no palette is given (the coral valley's palette.js GLASS_ROLE is the same table) glassStoneGeometry(THREE, P) one stone of unit size standing on y = 0 at its middle (instance it with a scale of P.size) glassStoneMaterial(THREE, TSL, glassMember, P, o) -> { mat, glass } o: { colour (a TSL vec3 node: per-instance tint), sunDir, ambient }; glass.attach(mesh) for each mesh drawn with it Library: the glass member, this file).

const num = (def, min, max, desc, unit, plain) => ({ type: 'number', default: def, min, max, desc, ...(unit ? { unit } : {}), ...(plain ? { plain } : {}) });
export const GLASS_TINTS = { celadon: '#d8ebe4', peach: '#fbdcc6', ivory: '#f3eee2', blue: '#cfe0ea', deepCoral: '#d65e4e', lilac: '#8a78ab' };
export const GLASS_STONE_SCHEMA = {
  size: num(0.15, 0.02, 1.2, 'how big a stone is, across', 'm', 'size'),
  roundness: num(0.35, 0, 1, 'from a flat river pebble (0) to a round marble (1)', null, 'roundness'),
  lumps: num(0.45, 0, 1, 'how uneven its outline is, worn rather than turned', null, 'worn outline'),
  clarity: num(0.95, 0, 1, 'how clear the glass is: how much of what is behind it shows through', null, 'clarity'),
  frost: num(0, 0, 1, 'a frosted, sea-worn skin: light comes through milky instead of refracted', null, 'frost'),
  tint: { type: 'role', default: 'celadon', options: Object.keys(GLASS_TINTS), plain: 'tint', desc: 'its colour, a role of the palette (celadon, peach, ivory, blue, deep coral, lilac)' },
  rimGlint: num(0.6, 0, 1, 'the bright rim where the light catches its edge', null, 'rim glint'),
  glow: num(0.25, 0, 1, 'light held inside it, strongest against the sun', null, 'inner glow'),
  body: { type: 'enum', enum: ['refract', 'held'], options: ['refract', 'held'], default: 'refract', plain: 'glass body', tier: 'more', words: ['refracting glass', 'glowing glass', 'held light', 'cheaper glass'], desc: 'how the glass is drawn: refract (it bends what is behind it; a refraction pass, sorted) or held (the rocks pack\'s: an opaque body whose colour deepens with thickness, a caustic core and a back glow; one opaque draw for any number)' },
  seed: { type: 'integer', default: 1, min: 1, max: 99999, desc: 'seed' },
};
export const GLASS_STONE_DEFAULTS = Object.fromEntries(Object.entries(GLASS_STONE_SCHEMA).map(([k, d]) => [k, d.default]));
export const GLASS_STONE_VARIATIONS = {
  round: { about: 'round marbles of clear glass', knobs: { roundness: 0.92, lumps: 0.12, clarity: 0.97, frost: 0, rimGlint: 0.75, glow: 0.2 } },
  clear: { about: 'clear river-worn pebbles, flat and a little uneven', knobs: { roundness: 0.35, lumps: 0.45, clarity: 0.95, frost: 0, rimGlint: 0.6, glow: 0.25 } },
  frosted: { about: 'frosted sea glass: a milky skin, light through it', knobs: { roundness: 0.4, lumps: 0.5, clarity: 0.7, frost: 1, rimGlint: 0.6, glow: 0.5 } },
};

/** one stone, unit size: a sphere pressed flat by (1 - roundness) and worn uneven by lumps, seeded */
export function glassStoneGeometry(THREE, P = {}) {
  const K = { ...GLASS_STONE_DEFAULTS, ...P }, g = new THREE.IcosahedronGeometry(0.5, K.roundness > 0.8 ? 4 : 3), p = g.attributes.position, v = new THREE.Vector3(), s = K.seed * 1.618;
  const flat = 0.55 + 0.45 * K.roundness, wide = 1.18 - 0.18 * K.roundness;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = 1 + K.lumps * (0.17 * Math.sin(v.x * 6.2 + v.y * 4.6 + s) + 0.1 * Math.sin(v.z * 9.4 - v.x * 3.8 + s * 2.1));
    v.multiplyScalar(n); v.y *= flat; v.x *= wide; p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals(); return g;
}

/** the glass look: the glass member over a standard material; frost above 0.5 takes the translucent tier, else the refracting one */
export function glassStoneMaterial(THREE, TSL, glassMember, P = {}, o = {}) {
  const K = { ...GLASS_STONE_DEFAULTS, ...P };
  if (K.body === 'held') return heldGlass(THREE, TSL, K, o);
  const { float, mx_noise_float, positionLocal, vec3 } = TSL, frosted = K.frost > 0.5, tier = frosted ? 'translucent' : 'refract-hd';
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.05 + 0.55 * K.frost, metalness: 0 });
  const colour = o.colour ?? vec3(...new THREE.Color(GLASS_TINTS[K.tint] ?? K.tint).toArray());
  m.colorNode = colour; const cloud = mx_noise_float(positionLocal.mul(3.0)).mul(0.5).add(0.5);
  m.emissiveNode = colour.mul(cloud.mul(0.05 + 0.17 * K.frost));
  const glass = glassMember(THREE, TSL, m, { tier, colour, thickness: float(0.6 + 0.3 * K.frost), clarity: K.clarity, absorb: 1.6, rim: K.rimGlint, glow: K.glow, sun: 1.4, sunDir: o.sunDir ?? [-0.32, 0.3, -0.9], dispersion: 0.45, strength: 0.35, ambient: o.ambient ?? '#d8cfc8' });
  m.userData.glass = glass; return { mat: m, glass, tier };
}

/*
 * THE HELD-LIGHT BODY: an opaque glass, no refraction pass and no sorting, so a thousand stones
 * cost one opaque draw. Glass reads as glass by three cues: a dark, nearly colourless diffuse body; colour that deepens with thickness (Beer-Lambert: pale edges, saturated middle); light carried
 * through, a bright caustic core on the side away from the sun and a glow when the sun is behind it; sharp highlights from a thin clearcoat. clarity: clear to milky (frost clouds it),
 * glow: how much light it holds, rimGlint: the edge. The cloud drifts slowly inside (5 % under prefers-reduced-motion). Same contract as the refracting body: { mat, glass, tier }.
 */
function heldGlass(THREE, TSL, K, o = {}) {
  const { float, vec3, uniform, mix, pow, exp, dot, saturate, normalize, smoothstep, cameraPosition, positionWorld, normalWorld, positionGeometry, mx_noise_float, time } = TSL;
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const U = { clarity: uniform(K.clarity * (1 - 0.6 * K.frost)), glow: uniform(0.55 + K.glow * 1.8), rim: uniform(K.rimGlint), sunDir: uniform(new THREE.Vector3(...(o.sunDir ?? [-0.32, 0.3, -0.9])).normalize()), sunColour: uniform(new THREE.Color(o.sunColour ?? '#fff1e0')) };
  const tint = o.colour ?? vec3(...new THREE.Color(GLASS_TINTS[K.tint] ?? K.tint).toArray());
  const m = new THREE.MeshPhysicalNodeMaterial({ metalness: 0 }); m.name = 'glass-stone-held';
  const N0 = normalize(normalWorld), V = normalize(cameraPosition.sub(positionWorld)), nv = saturate(dot(N0, V)).toVar();
  const q = positionGeometry, t = time.mul(reduced ? 0.0015 : 0.03), cloud = mx_noise_float(q.mul(2.2).add(vec3(0, t, 0))).mul(0.3).add(0.5).mul(0.6).add(mx_noise_float(q.mul(5.1)).mul(0.2).add(0.2)).toVar();
  /* a pale tint absorbs little: deepen it toward its own hue so the middle still saturates (the valley's tints are pale roles) */
  const deep = mix(tint, tint.mul(tint), 0.55).toVar();
  const thick = pow(nv, 0.7).mul(mix(cloud.mul(0.6).add(0.7), float(1), U.clarity));
  const through = exp(vec3(1).sub(deep).mul(mix(float(4.0), float(2.2), U.clarity)).mul(thick).negate()).mul(mix(vec3(1), deep, 0.35)).toVar();
  const caustic = pow(saturate(dot(N0, U.sunDir.negate()).mul(0.5).add(0.5)), 5).mul(nv).mul(1.4), back = pow(saturate(dot(V, U.sunDir.negate())), 4).mul(1.2);
  const milk = cloud.mul(U.clarity.oneMinus()).mul(0.35);
  const glow = through.mul(nv.mul(0.45).add(0.2).add(back).add(caustic)).mul(U.sunColour).add(tint.mul(milk)).mul(U.glow).mul(0.5);
  const rim = mix(tint, vec3(1), 0.5).mul(pow(nv.oneMinus(), 4).mul(0.7).mul(U.rim));
  m.colorNode = mix(through, tint, 0.3).mul(0.14); m.emissiveNode = glow.add(rim); m.roughnessNode = mix(float(0.18), float(0.05), U.clarity).add(K.frost * 0.3);
  m.clearcoatNode = float(1); m.clearcoatRoughnessNode = float(0.03); m.specularIntensityNode = float(1); void smoothstep;
  const glass = { tier: 'held', uniforms: U, renderOrder: null, attach: (mesh) => mesh,
    set(p = {}) { if (p.clarity != null) U.clarity.value = p.clarity; if (p.glow != null) U.glow.value = 0.55 + p.glow * 1.8; if (p.rim != null) U.rim.value = p.rim; if (p.sunDir) U.sunDir.value.set(...p.sunDir).normalize(); if (p.sunColour) U.sunColour.value.set(p.sunColour); } };
  m.userData.glass = glass; return { mat: m, glass, tier: 'held' };
}
