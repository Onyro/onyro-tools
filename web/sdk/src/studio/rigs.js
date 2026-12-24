// Studio light rigs (sdk/src/studio/stage.js uses them): named setups of soft area lights, as a photographer would set them, for any subject and any scene. A rig is a list of lights, each a softbox, strip or window: where it stands (az, el in degrees round the subject, az 0 = from the camera, + = camera right; d = distance in subject radii), its size (w, h in subject radii), its colour temperature (K) and the light it puts on the subject (E, in three's units: a directional light of intensity E lights a surface facing it the same). The first light is the key: it casts the soft shadow. 'bg' is a light behind the subject aimed at the backdrop (the halo), 'amb' the soft bounce of the studio (a hemisphere light). Everything is in units of the subject's radius, so one rig lights a flower, a bust or a room the same way.

export const RIGS = {
  'three-point': { label: 'Three-point', note: 'A large soft key to one side, a gentle fill opposite, a strip behind for the edges.', amb: 0.16,
    lights: [{ role: 'key', az: -40, el: 32, d: 4.2, w: 2.4, h: 2.8, K: 5600, E: 2.5 }, { role: 'fill', az: 34, el: 24, d: 5.2, w: 3, h: 3, K: 5900, E: 0.55 }, { role: 'rim', az: 135, el: 30, d: 2.6, w: 0.55, h: 3.2, K: 5400, E: 2.1 }],
    bg: { E: 0.9, x: 0.35, y: 1.5, size: 1.6, K: 5600 } },
  clamshell: { label: 'Clamshell', note: 'A broad softbox above the camera and a fill from below: even, shadowless beauty light.', amb: 0.14,
    lights: [{ role: 'key', az: 0, el: 48, d: 4, w: 3, h: 1.6, K: 5600, E: 2.4 }, { role: 'fill', az: 0, el: -22, d: 3.6, w: 3, h: 0.9, K: 5600, E: 0.95 }, { role: 'rim', az: 180, el: 55, d: 2.6, w: 1.4, h: 1.4, K: 5600, E: 0.9 }],
    bg: { E: 1.1, x: 0, y: 1.4, size: 1.8, K: 5600 } },
  rembrandt: { label: 'Rembrandt', note: 'One smaller key high and to the side, almost no fill: a triangle of light on the shadow side.', amb: 0.07,
    lights: [{ role: 'key', az: -52, el: 42, d: 3.8, w: 1.3, h: 1.6, K: 5000, E: 2.9 }, { role: 'fill', az: 40, el: 20, d: 5, w: 2.4, h: 2.4, K: 5600, E: 0.14 }],
    bg: { E: 0.32, x: 0.9, y: 1.4, size: 1.2, K: 5000 } },
  butterfly: { label: 'Butterfly', note: 'The key straight in front and high, a shadow under the nose and chin, a halo on the backdrop.', amb: 0.12,
    lights: [{ role: 'key', az: 0, el: 56, d: 4, w: 1.5, h: 1.5, K: 5600, E: 2.8 }, { role: 'fill', az: 0, el: -18, d: 3.6, w: 2.2, h: 0.7, K: 5600, E: 0.35 }],
    bg: { E: 1.6, x: 0, y: 1.3, size: 1.4, K: 5600 } },
  rim: { label: 'Rim', note: 'Backlit: two strips behind the subject, little from the front. Edges and thin petals glow.', amb: 0.06,
    lights: [{ role: 'rim', az: 128, el: 24, d: 2.6, w: 0.5, h: 3.4, K: 5600, E: 2.9 }, { role: 'rim', az: -128, el: 24, d: 2.6, w: 0.5, h: 3.4, K: 5600, E: 2.6 }, { role: 'fill', az: 0, el: 22, d: 5.2, w: 3.2, h: 3.2, K: 5600, E: 0.22 }],
    bg: { E: 0.12, x: 0, y: 1.4, size: 1.4, K: 5600 } },
  top: { label: 'Top', note: 'One large softbox straight overhead: a pool of light, shadows tucked underneath.', amb: 0.13,
    lights: [{ role: 'key', az: 0, el: 86, d: 3.8, w: 3, h: 3, K: 5600, E: 3.1 }, { role: 'rim', az: 180, el: 30, d: 2.6, w: 2.4, h: 0.6, K: 5600, E: 0.6 }],
    bg: { E: 0.4, x: 0, y: 0.6, size: 2.2, K: 5600 } },
  window: { label: 'Window', note: 'A tall window to one side, cool daylight, a warm bounce from the room opposite.', amb: 0.2,
    lights: [{ role: 'key', az: -78, el: 14, d: 4.4, w: 2.6, h: 4.2, K: 6500, E: 2.6 }, { role: 'fill', az: 70, el: 22, d: 5, w: 3.4, h: 3.4, K: 4300, E: 0.42 }],
    bg: { E: 0.55, x: -1.6, y: 1.6, size: 2.4, K: 6500 } },
};
/** the stage's older light names */
export const RIG_ALIASES = { soft: 'three-point', macro: 'top' };
export const RIG_ORDER = ['three-point', 'clamshell', 'rembrandt', 'butterfly', 'rim', 'top', 'window'];

const RAD = Math.PI / 180;
/** a colour temperature as linear RGB of luminance 1, white balanced to `ref` K (a camera set for 5600 K flash): the Planckian locus (Kim et al.), XYZ, linear sRGB, then a von Kries scale */
export function kelvin(K, ref = 5600) {
  const xyz = (T) => {
    T = Math.min(25000, Math.max(1667, T)); const t = 1e3 / T, t2 = t * t, t3 = t2 * t;
    const x = T <= 4000 ? -0.2661239 * t3 - 0.2343589 * t2 + 0.8776956 * t + 0.17991 : -3.0258469 * t3 + 2.1070379 * t2 + 0.2226347 * t + 0.24039;
    const y = T <= 2222 ? -1.1063814 * x ** 3 - 1.3481102 * x * x + 2.18555832 * x - 0.20219683 : T <= 4000 ? -0.9549476 * x ** 3 - 1.37418593 * x * x + 2.09137015 * x - 0.16748867 : 3.081758 * x ** 3 - 5.8733867 * x * x + 3.75112997 * x - 0.37001483;
    const X = x / y, Z = (1 - x - y) / y; return [3.2406 * X - 1.5372 - 0.4986 * Z, -0.9689 * X + 1.8758 + 0.0415 * Z, 0.0557 * X - 0.204 + 1.057 * Z];
  };
  const a = xyz(K), w = xyz(ref), c = a.map((v, i) => Math.max(0, v / w[i])), l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  return c.map((v) => v / Math.max(l, 1e-6));
}
/** the light a w x h rectangle of radiance 1 puts on a point d in front of its centre, facing it (the projected solid angle); E = L x this */
export function rectFormFactor(w, h, d) {
  const X = w / 2 / d, Y = h / 2 / d, a = Math.sqrt(1 + X * X), b = Math.sqrt(1 + Y * Y);
  return 2 * (X / a * Math.atan(Y / a) + Y / b * Math.atan(X / b));
}
/** a mired shift (warmth -1..1 -> about +-70 mired: 5600 K becomes about 4200 K or 7200 K) */
export const warmK = (K, warmth) => 1e6 / Math.max(80, 1e6 / K + warmth * 70);
/** a direction round the subject: az, el in degrees, yaw0 the camera's base yaw (radians) */
export const around = (yaw0, az, el) => { const A = yaw0 + az * RAD, E = el * RAD; return [Math.sin(A) * Math.cos(E), Math.sin(E), Math.cos(A) * Math.cos(E)]; };

/** An area light's soft shadow for three r170's WebGPU shadow maps (set as light.shadow.filterNode): percentage-closer soft shadows on an orthographic shadow map.
 *  A blocker search finds how far the occluders are, and the filter widens with the gap, as a softbox's shadow does: crisp where an object meets the floor, soft further away.
 *  U: { size (the light's width / the shadow camera's width, in shadow-map UV), near, far (the shadow camera's) } as TSL uniforms. 12 + 16 taps in runtime loops, rotated per pixel. */
export function softShadowFilter(TSL, U) {
  const { Fn, Loop, float, vec2, ivec2, int, texture, textureLoad, screenCoordinate, fract, dot, sin, cos, sqrt, max, min, clamp, step, reference, renderGroup } = TSL;
  return Fn(({ depthTexture, shadowCoord, shadow }) => {
    const mapSize = reference('mapSize', 'vec2', shadow).setGroup(renderGroup), uv0 = shadowCoord.xy.toVar(), zr = shadowCoord.z.toVar();
    // three r186: every texture node of one texture shares a single binding, declared by the first one built; the centre's compare tap comes first so the shadow map
    // is bound with a comparison sampler (the blocker search's textureLoad first gave it a plain sampler and the shader failed to compile)
    const centre = texture(depthTexture, uv0).compare(zr).toVar();
    const rot = fract(float(52.9829189).mul(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715))))).mul(6.2831853).toVar();
    const span = U.far.sub(U.near).toVar(), dR = U.near.add(zr.mul(span)).toVar();
    // 1. blockers: the mean depth of what lies between this point and the light, inside the light's footprint
    const search = clamp(U.size.mul(0.5), 0.0015, 0.06).toVar(), sum = float(0).toVar(), n = float(0).toVar(), maxI = ivec2(mapSize).sub(ivec2(1, 1)).toVar();
    Loop(12, ({ i }) => {
      const fi = float(i), r = sqrt(fi.add(0.5).div(12)), a = fi.mul(2.39996323).add(rot);
      const uv = uv0.add(vec2(cos(a), sin(a)).mul(r).mul(search));
      const zb = textureLoad(depthTexture, clamp(ivec2(uv.mul(mapSize)), ivec2(0, 0), maxI));
      const blk = step(zb, zr.sub(0.002)); sum.addAssign(zb.mul(blk)); n.addAssign(blk);
    });
    const zb = sum.div(max(n, 1)), dB = max(U.near.add(zb.mul(span)), 1e-4);
    // 2. the penumbra: light size x gap / distance of the blockers from the light; at least a texel and a half, at most the search radius
    const pen = clamp(U.size.mul(dR.sub(dB)).div(dB), float(1.5).div(mapSize.x), search).toVar(), lit = float(0).toVar();
    Loop(16, ({ i }) => {
      const fi = float(i), r = sqrt(fi.add(0.5).div(16)), a = fi.mul(2.39996323).add(rot.mul(1.37));
      lit.addAssign(texture(depthTexture, uv0.add(vec2(cos(a), sin(a)).mul(r).mul(pen))).compare(zr));
    });
    return min(float(1), lit.add(centre).div(17).add(step(n, 0.5)));
  });
}
