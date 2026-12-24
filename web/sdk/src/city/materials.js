// The city's layers: the materials that dress the grey driver meshes (WebGPU, three.js TSL). Every surface is a function of the vertex attributes (mesh.js) and world position; nothing is a texture.
//   facade   walls: floors x bays x windows from (bay, floor) coordinates, lit and dark rooms at night, shopfronts, awnings, roofs, parapets
//   slab     pavements, kerbs and lawns        mark   the road surface on a ribbon: asphalt, lane markings, lamp pools, wet shine, traffic lights
//   ground   the asphalt plane under everything   prop   lamps, trunks, crowns (they sway), parked cars     sky   gradient, sun / moon, stars, clouds
//   clay     the same drivers as plain grey (the "Grey" style, and what the Tron style restyles)
// Colours are linear HDR (emissive windows and lamps are > 1 so the post stack blooms them); the post stack (LensPost) tone-maps. One CityLook holds the light and the time of day for all of it.

import { createFacade } from './facade.js';
import { snowGround } from './snow.js';
import { slotTable, activePalette, onPalette, spreadOf, WALL_SLOTS, TRIM_SLOTS } from '../shading/palette.js';

// three's node builder asks every node for its type again on each reference: a deep graph with shared sub-expressions takes exponential time to build. Memoise it (as shaders-world.js does).
const NT_DONE = new WeakSet();
function cacheNodeTypes(THREE) {
  if (NT_DONE.has(THREE)) return; NT_DONE.add(THREE);
  for (const C of Object.values(THREE)) {
    const p = typeof C === 'function' ? C.prototype : null; if (!p || !Object.prototype.hasOwnProperty.call(p, 'getNodeType') || !(p instanceof THREE.Node || p === THREE.Node.prototype)) continue;
    const orig = p.getNodeType; p.getNodeType = function (builder, output) { if (output !== undefined || builder === undefined) return orig.call(this, builder, output); const m = (this.__nt ??= new WeakMap()); let t = m.get(builder); if (t === undefined) { t = orig.call(this, builder); m.set(builder, t); } return t; };
  }
}

// ---------------------------------------------------------------- the light and the time of day
const dir = (az, el) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)]; };
// all colours here are linear
export const TIMES = {
  day:   { sun: dir(315, 42), sunCol: [2.1, 1.9, 1.62], skyTop: [0.10, 0.28, 0.78], skyHor: [0.56, 0.7, 0.88], gnd: [0.11, 0.1, 0.09], amb: 1.0, fog: [0.55, 0.68, 0.84], fogK: 0.00042, night: 0, lit: 0.5, wet: 0.0, stars: 0 },
  // Athens, late afternoon: a low warm sun across the avenue (22 degrees), long hard shadows, a deep blue sky, dry air, high contrast
  athens: { sun: dir(158, 22), sunCol: [3.7, 2.55, 1.35], skyTop: [0.025, 0.1, 0.52], skyHor: [0.34, 0.5, 0.82], gnd: [0.1, 0.085, 0.07], amb: 0.78, fog: [0.5, 0.58, 0.74], fogK: 0.00048, night: 0.02, lit: 0.3, wet: 0.0, stars: 0 },
  dusk:  { sun: dir(116, 12), sunCol: [4.6, 2.2, 0.9], skyTop: [0.03, 0.05, 0.2], skyHor: [1.0, 0.3, 0.1], gnd: [0.06, 0.04, 0.04], amb: 1.1, fog: [0.42, 0.18, 0.12], fogK: 0.00062, night: 0.62, lit: 0.55, wet: 0.35, stars: 0.12 },
  night: { sun: dir(35, 42), sunCol: [0.15, 0.2, 0.38], skyTop: [0.0012, 0.0024, 0.01], skyHor: [0.012, 0.02, 0.05], gnd: [0.012, 0.012, 0.02], amb: 0.55, fog: [0.016, 0.024, 0.05], fogK: 0.0008, night: 1, lit: 0.56, wet: 0.55, stars: 1 },
};
// The procedural sky as light: radiance from a direction (the gradient the sky dome and the reflections use, without the sun's own lobe; below the horizon the street, with a warm bounce of the sunlit ground),
// projected onto 9 spherical-harmonic coefficients (the cosine lobe folded in) every time the time of day moves. Ambient light = irradiance(normal): a handful of multiply-adds, any time of day, no texture.
const SH_K = [0.282095, 0.488603, 0.488603, 0.488603, 1.092548, 1.092548, 0.315392, 1.092548, 0.546274], SH_A = [1, 2 / 3, 2 / 3, 2 / 3, 0.25, 0.25, 0.25, 0.25, 0.25];
export function skyRadiance(c, y) {
  const sunY = Math.max(c.sun[1] / (Math.hypot(...c.sun) || 1), 0), ring = Math.exp(-((y / 0.5) ** 2)) * (0.04 + 0.08 * sunY);     // light bounced from the sunlit walls and street: a warm band round the horizon
  let col;
  if (y >= 0) { const t = Math.sqrt(Math.min(y, 1)), lum = 0.09, k = 0.25; col = [0, 1, 2].map((i) => c.skyHor[i] + (c.skyTop[i] - c.skyHor[i]) * t); const l = col[0] * 0.2126 + col[1] * 0.7152 + col[2] * 0.0722 + lum; col = col.map((v) => l + (v - l) * k); }   // a little less saturated than the dome: real skylight is
  else col = [0, 1, 2].map((i) => c.gnd[i] + c.sunCol[i] * sunY * 0.07);
  return col.map((v, i) => v + c.sunCol[i] * ring);
}
/** The 9 coefficients (x3 channels) of a time of day's sky; the shader sums S[k] * poly_k(n) with poly = [1, y, z, x, xy, yz, 3z^2 - 1, xz, x^2 - y^2]. */
export function projectSH(c, out = new Float32Array(27)) {
  out.fill(0); const NY = 12, NX = 24;
  for (let iy = 0; iy < NY; iy++) { const th = (iy + 0.5) / NY * Math.PI, y = Math.cos(th), st = Math.sin(th), dO = st * (Math.PI / NY) * (2 * Math.PI / NX), rad = skyRadiance(c, y);
    for (let ix = 0; ix < NX; ix++) { const ph = (ix + 0.5) / NX * 2 * Math.PI, x = st * Math.cos(ph), z = st * Math.sin(ph), b = [1, y, z, x, x * y, y * z, 3 * z * z - 1, x * z, x * x - y * y];
      for (let k = 0; k < 9; k++) for (let ch = 0; ch < 3; ch++) out[k * 3 + ch] += rad[ch] * b[k] * dO; } }
  for (let k = 0; k < 9; k++) for (let ch = 0; ch < 3; ch++) out[k * 3 + ch] *= SH_A[k] * SH_K[k] * SH_K[k];
  return out;
}
export class CityLook {
  constructor(THREE, TSL) {
    const { uniform } = TSL, V = (a) => new THREE.Vector3(...a), C = (a) => new THREE.Color(a[0], a[1], a[2]); this.THREE = THREE; this.sh = new Float32Array(27);
    this.U = { sunDir: uniform(V([0, 1, 0])), sunCol: uniform(C([1, 1, 1])), skyTop: uniform(C([0, 0, 1])), skyHor: uniform(C([1, 1, 1])), skyAmb: uniform(C([0.5, 0.5, 0.5])), gnd: uniform(C([0.1, 0.1, 0.1])), fogCol: uniform(C([0.5, 0.6, 0.7])), fogK: uniform(0.0005), amb: uniform(1), night: uniform(0), lit: uniform(0.5), wet: uniform(0), stars: uniform(0), clay: uniform(0),
      sh: Array.from({ length: 9 }, () => uniform(new THREE.Vector3())), marble: uniform(0), weathered: uniform(1), worn: uniform(0),
      palTab: TSL.uniformArray(Array.from({ length: WALL_SLOTS + TRIM_SLOTS }, () => new THREE.Vector4(1, 1, 1, 1)), 'vec4'), palSpread: uniform(0.04) };
    this.setPalette(activePalette()); onPalette((p) => this.setPalette(p));
    this.cur = JSON.parse(JSON.stringify(TIMES.day)); this.to = this.cur; this.name = 'day'; this.#push();
  }
  /* The wall and trim colours of the coloured plaster (sdk/src/shading/palette.js): */
  setPalette(pal = activePalette()) { const t = slotTable(pal), a = this.U.palTab.array; for (let i = 0; i < a.length; i++) a[i].set(t[i * 4], t[i * 4 + 1], t[i * 4 + 2], 1); this.U.palSpread.value = spreadOf(pal); return this; }
  /** Material switches a style turns on (everything defaults to the generic city): { marble: irregular light-grey marble slabs on the pavements, weathered: off-white, beige and grey concrete with dark rain streaks under the slab edges, worn: 0..1 potholes, more patches and old, eroded crossing paint (side streets most) }. */
  setMaterials(o = {}) { if (o.marble !== undefined) this.U.marble.value = +!!o.marble; if (o.weathered !== undefined) this.U.weathered.value = +!!o.weathered; if (o.worn !== undefined) this.U.worn.value = +o.worn; return this; }
  /** Go to 'day' | 'dusk' | 'night' (eases over ~1.5 s); immediately: set(name, true). */
  set(name, now = false) { this.name = name; this.to = TIMES[name]; if (now) { this.cur = JSON.parse(JSON.stringify(this.to)); this.#push(); } }
  update(dt) {
    const k = 1 - Math.exp(-dt * 1.8), a = this.cur, b = this.to; let moving = false;
    const lerp = (x, y) => { const d = y - x; if (Math.abs(d) > 1e-5) moving = true; return x + d * k; };
    for (const key of ['sun', 'sunCol', 'skyTop', 'skyHor', 'gnd', 'fog']) a[key] = a[key].map((v, i) => lerp(v, b[key][i]));
    for (const key of ['amb', 'fogK', 'night', 'lit', 'wet', 'stars']) a[key] = lerp(a[key], b[key]);
    if (moving) this.#push(); return moving;
  }
  #push() {
    const U = this.U, c = this.cur, s = c.sun, L = Math.hypot(...s) || 1; U.sunDir.value.set(s[0] / L, s[1] / L, s[2] / L); U.sunCol.value.setRGB(...c.sunCol); U.skyTop.value.setRGB(...c.skyTop); U.skyHor.value.setRGB(...c.skyHor);
    U.skyAmb.value.setRGB((c.skyTop[0] * 0.6 + c.skyHor[0] * 0.4), (c.skyTop[1] * 0.6 + c.skyHor[1] * 0.4), (c.skyTop[2] * 0.6 + c.skyHor[2] * 0.4)); U.gnd.value.setRGB(...c.gnd); U.fogCol.value.setRGB(...c.fog);
    U.fogK.value = c.fogK; U.amb.value = c.amb; U.night.value = c.night; U.lit.value = c.lit; U.wet.value = c.wet; U.stars.value = c.stars;
    projectSH(c, this.sh); for (let k = 0; k < 9; k++) U.sh[k].value.set(this.sh[k * 3], this.sh[k * 3 + 1], this.sh[k * 3 + 2]);
  }
}

// ---------------------------------------------------------------- the materials
export function createCityMaterials(THREE, TSL, look, light = {}) {
  cacheNodeTypes(THREE);
  const { float, vec2, vec3, vec4, attribute, mix, clamp, step, fract, floor, abs, max, min, pow, exp, sin, cos, dot, normalize, length, reflect, select, positionWorld, positionLocal, cameraPosition, dFdx, dFdy, time, Fn } = TSL;
  const U = look.U, { shadows = null, lamps = null, ao = null, weather = null, lampEvery = 36 } = light;     // light.atlas { texture, tiles, columns, tileMetres }: painted facade tiles; light.weather { wall, roof, road, slab }: wetness and snow-cover hooks (sdk/src/weather)
  const aoAt = (P) => (ao ? ao.node(P, cameraPosition).toVar() : float(1));       // toVar: a node used several times is pasted at every use otherwise (shaders of megabytes)
  const vis = (P, N) => (shadows ? shadows.visibility(P, N, cameraPosition).toVar() : float(1));        // 1 = the sun reaches P
  // the three helpers every material calls dozens of times are real WGSL functions (a layout makes TSL emit a function instead of pasting the expression at every call): the shaders are a fraction of the size and compile in a fraction of the time
  const sstepF = Fn(([a, b, x]) => { const t = clamp(x.sub(a).div(b.sub(a)), 0, 1); return t.mul(t).mul(t.mul(-2).add(3)); }).setLayout({ name: 'cs_sstep', type: 'float', inputs: [{ name: 'a', type: 'float' }, { name: 'b', type: 'float' }, { name: 'x', type: 'float' }] });
  const sstep = (a, b, x) => sstepF(float(a), float(b), float(x));
  const h12 = Fn(([p]) => { const q = fract(p.div(1024)).mul(1024), p3 = fract(vec3(q.x, q.y, q.x).mul(0.1031)), d = dot(p3, p3.yzx.add(33.33)), r = p3.add(d); return fract(r.x.add(r.y).mul(r.z)); }).setLayout({ name: 'cs_h12', type: 'float', inputs: [{ name: 'p', type: 'vec2' }] });      // Hoskins' hash, world coordinates wrapped at 1024: exact in float32 anywhere in the city
  const vn2 = Fn(([p]) => { const i = floor(p), f = fract(p), u = f.mul(f).mul(f.mul(-2).add(3)); return mix(mix(h12(i), h12(i.add(vec2(1, 0))), u.x), mix(h12(i.add(vec2(0, 1))), h12(i.add(vec2(1, 1))), u.x), u.y); }).setLayout({ name: 'cs_vn2', type: 'float', inputs: [{ name: 'p', type: 'vec2' }] });
  const L = (r, g, b) => { const c = new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace); return vec3(c.r, c.g, c.b); };
  const pick = (idx, list) => { let r = list[list.length - 1]; for (let k = list.length - 2; k >= 0; k--) r = select(idx.lessThan(k + 0.5), list[k], r); return r; };
  const pix = (p) => max(length(dFdx(p)), length(dFdy(p)));                     // metres per pixel at p
  const A = { cn: attribute('cn', 'vec4'), fuv: attribute('fuv', 'vec2'), info: attribute('info', 'vec4') };
  const mkMat = (extra = {}) => new THREE.MeshBasicNodeMaterial({ fog: false, toneMapped: false, ...extra });

  // light: hemisphere ambient + sun (or moon); the same for every surface
  const S9 = U.sh, irr = (n) => S9[0].add(S9[1].mul(n.y)).add(S9[2].mul(n.z)).add(S9[3].mul(n.x)).add(S9[4].mul(n.x.mul(n.y))).add(S9[5].mul(n.y.mul(n.z))).add(S9[6].mul(n.z.mul(n.z).mul(3).sub(1))).add(S9[7].mul(n.x.mul(n.z))).add(S9[8].mul(n.x.mul(n.x).sub(n.y.mul(n.y))));   // sky irradiance(n), 9 coefficients
  // lit albedo with a soft shoulder: a white wall in full sun would be 2 or more in linear light and glow; above 0.9 the response bends toward 1.5 (windows and lamps do not pass through here, they stay HDR)
  const shoulder = (c) => { const k = float(0.9), over = max(c.sub(k), 0); return c.sub(over).add(float(1).sub(exp(over.div(0.7).negate())).mul(0.6)); };
  const litS = (n, alb, sh, aoK) => shoulder(alb.mul(max(irr(n), 0).mul(U.amb).mul(aoK ?? 1).add(vec3(U.sunCol).mul(max(dot(n, U.sunDir), 0)).mul(sh ?? 1))));
  const lit = (n, alb) => litS(n, alb);
  const skyEnv = (r) => { const t = clamp(r.y, 0, 1), sd = max(dot(r, U.sunDir), 0); return mix(vec3(U.skyHor), vec3(U.skyTop), pow(t, 0.5)).add(vec3(U.sunCol).mul(pow(sd, 220).mul(0.25).add(pow(sd, 14).mul(0.03)))); };
  // aerial haze: thinner with height, brighter toward the sun (forward scattering)
  const fog = (col, p) => { const v = p.sub(cameraPosition), d = length(v), vd = v.div(d.max(0.001)), hAvg = p.y.add(cameraPosition.y).mul(0.5).max(0), dens = U.fogK.mul(exp(hAvg.mul(-0.006)).mul(0.65).add(0.35));
    const t = clamp(float(1).sub(exp(pow(d.mul(dens), 1.35).negate())), 0, 1), scat = vec3(U.sunCol).mul(pow(max(dot(vd, U.sunDir), 0), 5)).mul(0.05); return mix(col, vec3(U.fogCol).add(scat), t); };
  const nightK = sstep(0.08, 0.9, U.night);

  // ---------------------------------------------------------------- the road surface (shared by the ground plane and the ribbons)
  // aggregate and patches, sparse cracks, manhole covers on a loose grid, tyre tracks in the lanes (ribbons only), puddles; every octave fades to its average before it is smaller than a pixel (a hash of a metre-scale coordinate shimmers)
  const sq = (x) => x.mul(x);      // never .pow(x, 2): WGSL pow of a negative base is NaN, and NaN * 0 is still NaN
  const asphalt = (P, V, N, wet, sh, aoK, lane) => {
    const px = pix(P), x = P.xz, fd = (n, a, b) => mix(float(0.5), n, sstep(a, b, px)), n1 = fd(vn2(x.mul(0.31)), 1.4, 0.5), n2 = fd(vn2(x.mul(2.7)), 0.2, 0.07), n3 = fd(vn2(x.mul(41)), 0.012, 0.004), patch = sstep(0.62, 0.7, vn2(x.mul(0.083).add(11.3)));
    // cracks are hairlines (about a millimetre wide), sparse, and gather near the kerbs and along the joints of patch repairs; a repair is a darker, sharp-edged rectangle (a utility cut)
    const wq = x.add(vec2(vn2(x.mul(2.3)), vn2(x.mul(2.3).add(7.7))).mul(0.6)), ridge = abs(vn2(wq.mul(1.1)).sub(0.5)), kerbNear = lane ? sstep(lane.hw.sub(2.6), lane.hw.sub(0.4), abs(lane.a)) : float(0), region = max(sstep(0.66, 0.8, vn2(x.mul(0.045).add(2.2))).mul(0.45), kerbNear.mul(sstep(0.45, 0.7, vn2(x.mul(0.11).add(5.5)))));
    const pc = floor(x.div(7)), pr = x.sub(pc.add(vec2(0.3, 0.3).add(vec2(h12(pc.add(1.7)), h12(pc.add(4.2))).mul(0.35))).mul(7)), aaP = px.mul(1.2).add(0.004), repair = step(0.82, h12(pc.add(vec2(9.1, 2.3)))).mul(sstep(float(1.4).add(h12(pc).mul(1.3)).add(aaP), float(1.4).add(h12(pc).mul(1.3)).sub(aaP), abs(pr.x))).mul(sstep(float(0.7).add(h12(pc.add(3)).mul(0.5)).add(aaP), float(0.7).add(h12(pc.add(3)).mul(0.5)).sub(aaP), abs(pr.y))), repEdge = repair.mul(0.0).add(sstep(0.04, 0.0, abs(abs(pr.x).sub(float(1.4).add(h12(pc).mul(1.3)))))).mul(step(0.82, h12(pc.add(vec2(9.1, 2.3))))).mul(step(abs(pr.y), float(0.9).add(h12(pc.add(3)).mul(0.5)))).mul(sstep(0.3, 0.08, px));
    const crack = sstep(float(0.0011).add(px.mul(0.3)), 0.0, ridge).mul(region.add(repEdge.mul(0.8))).mul(sstep(0.35, 0.1, px));
    // potholes (look.setMaterials({ worn })): irregular dark hollows with a pale broken rim, a third of the 9 m cells at full wear, more on side streets
    const hc = floor(x.div(9)), hp = hc.add(vec2(h12(hc.add(2.2)), h12(hc.add(6.1))).mul(0.7).add(0.15)).mul(9), hr = x.sub(hp), hd = length(vec2(hr.x, hr.y.mul(1.35))).add(vn2(x.mul(2.6)).sub(0.5).mul(0.22)), side = lane ? sstep(1.5, 3.0, lane.cls) : float(0.4), hAA = px.mul(1.2).add(0.01);
    const hole = step(float(1).sub(U.worn.mul(float(0.3).add(side.mul(0.35)))), h12(hc.add(vec2(5.5, 1.1)))).mul(sstep(float(0.22).add(h12(hc).mul(0.3)).add(hAA), float(0.22).add(h12(hc).mul(0.3)).sub(hAA), hd)).mul(sstep(0.4, 0.08, px)), rim = step(float(1).sub(U.worn.mul(float(0.3).add(side.mul(0.35)))), h12(hc.add(vec2(5.5, 1.1)))).mul(sstep(0.08, 0.0, abs(hd.sub(float(0.26).add(h12(hc).mul(0.3)))))).mul(sstep(0.4, 0.08, px));
    const mc = floor(x.div(15)), mp = mc.add(vec2(0.2, 0.2).add(vec2(h12(mc), h12(mc.add(5.5))).mul(0.6))).mul(15), md = length(x.sub(mp)), mAA = px.mul(1.2).add(0.004), manhole = sstep(float(0.36).add(mAA), float(0.36).sub(mAA), md).mul(step(0.62, h12(mc.add(vec2(3.3, 8.1))))).mul(sstep(0.3, 0.06, px));
    const cover = mix(vec3(0.045, 0.045, 0.05), vec3(0.1, 0.095, 0.09), step(0.5, fract(md.mul(15))).mul(step(md, 0.31)));
    let trackW = float(0); if (lane) { const laneW = select(lane.cls.lessThan(0.5), lane.hw.mul(0.5), lane.hw), q = abs(lane.a).div(laneW), dc = fract(q).sub(0.5).mul(laneW); trackW = exp(sq(abs(dc).sub(0.8)).div(-0.06)).mul(sstep(0.3, 0.06, px).mul(0.7).add(0.3)).mul(select(lane.cls.greaterThan(2.5), float(0.5), float(1))); }
    const albS = vec3(0.085, 0.088, 0.095).mul(float(0.78).add(n1.mul(0.4))).mul(float(0.92).add(n2.mul(0.16))).mul(float(1).add(patch.mul(0.45))).mul(float(1).sub(trackW.mul(0.13))).mul(float(1).sub(crack.mul(0.3))).mul(float(1).sub(repair.mul(0.34))).mul(float(1).sub(hole.mul(0.6))).mul(float(1).add(rim.mul(0.5))), alb = mix(albS.mul(float(0.94).add(n3.mul(0.14))), cover, manhole);
    const puddle = sstep(0.55, 0.64, vn2(x.mul(0.19).add(3.1))).mul(wet), shine = clamp(wet.mul(0.55).add(puddle.mul(0.85)).add(trackW.mul(0.08)).add(manhole.mul(0.2)), 0, 1);
    const fr = float(0.03).add(float(0.97).mul(pow(float(1).sub(max(dot(N, V.negate()), 0)), 5))), r = reflect(V, N), env = skyEnv(vec3(r.x, abs(r.y), r.z));
    return { alb, albS, shine, fr, env, puddle, diffuse: litS(N, alb, sh, aoK), refl: env.mul(fr.mul(shine).mul(float(0.5).add(puddle)).mul(float(1).add(nightK))) };
  };

  // ---------------------------------------------------------------- facade (facade.js)
  const facade = createFacade({ THREE, TSL, U, A, vis, aoAt, litS, fog, skyEnv, nightK, sstep, h12, vn2, L, pick, pix, mkMat, lamps, atlas: light.atlas ?? null, weather: light.weather ?? null, rooms: light.rooms !== false, detail: light.detail !== false, stonePhoto: light.stonePhoto ?? null });

  // ---------------------------------------------------------------- slab: pavement, kerb, lawn
  const slab = mkMat();
  slab.colorNode = Fn(() => {
    const P = positionWorld, N = normalize(A.cn.xyz), V = normalize(P.sub(cameraPosition)), px = pix(P), lawn = A.fuv.x, top = step(0.7, N.y), sh = vis(P, N), aoK = aoAt(P);
    const j = abs(fract(P.xz.div(1.4)).sub(0.5)), joint = sstep(0.455, 0.49, max(j.x, j.y)).mul(sstep(0.3, 0.05, px)), tone = vn2(P.xz.mul(0.9)).mul(0.25).add(0.82), fine = vn2(P.xz.mul(33)).mul(sstep(0.2, 0.03, px)).mul(0.12);
    // marble slabs (look.setMaterials({ marble: true })): rows 0.74 m wide, slabs of 0.8 to 1.5 m, joints that do not line up, a tone and veins per slab, sparse hairline cracks, a polish that reflects the sky
    const rowH = 0.74, rr = floor(P.z.div(rowH)), uu = P.x.add(h12(vec2(rr, 7.7)).mul(2.0)), cwv = float(0.8).add(h12(vec2(rr, 1.3)).mul(0.7)), cell = floor(uu.div(cwv)), fxm = fract(uu.div(cwv)), fzm = fract(P.z.div(rowH)), jm = min(min(fxm, float(1).sub(fxm)).mul(cwv), min(fzm, float(1).sub(fzm)).mul(rowH));
    const aaM = px.mul(1.2).add(0.002), jointM = float(1).sub(sstep(float(0.006).sub(aaM).max(0), float(0.006).add(aaM), jm)).mul(sstep(0.3, 0.06, px).mul(0.7).add(0.3)), tm = h12(vec2(cell.add(rr.mul(17)), rr)), vein = sstep(0.04, 0.0, abs(vn2(vec2(P.x.mul(1.7).add(tm.mul(9)), P.z.mul(0.8))).sub(0.5))).mul(0.14).mul(sstep(0.2, 0.03, px));
    const wqM = P.xz.add(vec2(vn2(P.xz.mul(2.3)), vn2(P.xz.mul(2.3).add(7.7))).mul(0.5)), crackM = sstep(float(0.0025).add(px.mul(0.4)), 0.0, abs(vn2(wqM.mul(1.9)).sub(0.5))).mul(sstep(0.7, 0.84, vn2(P.xz.mul(0.06).add(3.3)))).mul(sstep(0.3, 0.08, px));
    const marble = vec3(0.6, 0.6, 0.575).mul(float(0.86).add(tm.mul(0.28))).mul(float(1).add(vein.mul(h12(vec2(cell, 3.3)).sub(0.5).mul(2)))).mul(float(1).sub(jointM.mul(0.4))).mul(float(1).sub(crackM.mul(0.55)));
    const wetK = U.wet.mul(0.5), paveSq = vec3(0.3, 0.3, 0.29).mul(tone).mul(float(1).sub(joint.mul(0.28))).mul(float(0.94).add(fine)), pave = mix(paveSq, marble, U.marble).mul(float(1).sub(wetK.mul(0.35)));
    const grass = mix(L(0.12, 0.3, 0.1), L(0.2, 0.4, 0.14), vn2(P.xz.mul(0.7))).mul(float(0.85).add(vn2(P.xz.mul(14)).mul(0.3)));
    const kerb = vec3(0.5, 0.5, 0.48); let alb = select(top.greaterThan(0.5), mix(pave, grass, lawn), kerb);
    if (weather && weather.slab) { const w = weather.slab({ albedo: alb, roughness: float(0.8), normal: N, position: P, ao: aoK, lawn }); alb = w.albedo ?? alb; }      // <- pavements and lawns: wetness and snow cover
    alb = snowGround({ THREE, TSL, col: alb, P, up: N.y, vn2 });      // the page's snow (sdk/src/city/snow.js), the same that lies on the roofs
    const fr = float(0.03).add(float(0.97).mul(pow(float(1).sub(max(dot(N, V.negate()), 0)), 5))), r = reflect(V, N), env = skyEnv(vec3(r.x, abs(r.y), r.z)).mul(fr).mul(wetK).mul(float(1).sub(lawn)).mul(top);
    return vec4(fog(litS(N, alb, sh, aoK).add(env.mul(U.marble.mul(3).add(1))).add(alb.mul(lamps ? lamps.at(P) : vec3(0))), P), 1);      // polished marble reflects the sky three times as much
  })();

  // ---------------------------------------------------------------- the ground plane (asphalt under everything) and the road ribbons (asphalt + markings + lamp pools + traffic)
  const roadColour = (P, V, N, ribbonData) => {
    const wet = U.wet, sh = vis(P, N), aoK = aoAt(P);
    const R = ribbonData ? (() => { const clsRaw = ribbonData.cls, startF = floor(clsRaw.div(4)).mod(2), endF = floor(clsRaw.div(8)).mod(2), tact = floor(clsRaw.div(16)); return { startF, endF, tact, cls: clsRaw.sub(startF.mul(4)).sub(endF.mul(8)).sub(tact.mul(16)) }; })() : null;
    const S = asphalt(P, V, N, wet, sh, aoK, ribbonData ? { a: ribbonData.a, hw: ribbonData.hw, cls: R.cls } : null); let col = S.diffuse.add(S.refl);
    // the weather hook (sdk/src/weather: wetness, puddles, snow cover) takes the lit road colour; the plain ground plane under everything gets it too
    const wx0 = (c) => { if (!(weather && weather.road)) return c; const w = weather.road({ albedo: c, roughness: float(0.7), normal: N, position: P, ao: aoK, wet: S.puddle }); return w.albedo ?? c; };
    const wx = (c) => snowGround({ THREE, TSL, col: wx0(c), P, up: N.y, vn2, lit: (n, a) => litS(n, a, sh, aoK), trodden: ribbonData ? 0.6 : 0 });      // the page's snow: slush on the roads
    if (!ribbonData) return wx(col);
    const { s, a, hw, ph, anchor } = ribbonData, cls = R.cls, aa = pix(P).mul(1.2).add(0.003), wear = sstep(0.25, 0.7, vn2(vec2(s.mul(0.7), a.mul(3.1)))).mul(0.8).add(0.15).mul(float(1).sub(U.worn.mul(0.5).mul(float(0.5).add(sstep(2.5, 3.5, cls).mul(0.5))))).mul(float(1).sub(U.worn.mul(sstep(0.45, 0.75, vn2(vec2(s.mul(2.1), a.mul(7.3)))).mul(0.6)))), isMaj = cls.lessThan(0.5), isCol = cls.greaterThan(0.5).and(cls.lessThan(1.5)), isLoc = cls.greaterThan(1.5).and(cls.lessThan(2.5)), isSt = cls.greaterThan(2.5);
    const line = (c, w) => sstep(w.add(aa), w.sub(aa), abs(a.sub(c))), dash = (len, gap) => step(fract(s.div(len.add(gap))), len.div(len.add(gap)));
    // the end of a road at a junction: a zebra crossing 3 m deep (bars 0.5 m wide across the carriageway), a stop line for the lane that arrives, no lane marks through it. The vertex carries which end it is and where it starts (decimetres, mod 25.6 m).
    const hasX = max(R.startF, R.endF), ux = select(R.startF.greaterThan(0.5), fract(s.sub(anchor).div(25.6).add(0.5)).sub(0.5).mul(25.6), fract(anchor.sub(s).div(25.6).add(0.5)).sub(0.5).mul(25.6));
    const zone = hasX.mul(sstep(5.4, 4.8, ux)).mul(sstep(-0.5, 0.0, ux)), bars = step(0.5, fract(a.add(hw).div(1.0))).mul(sstep(0.5, 0.6, ux)).mul(sstep(3.6, 3.5, ux)).mul(step(abs(a), hw.sub(0.6))).mul(hasX);
    const arriving = select(R.startF.greaterThan(0.5), a, a.negate()), stopL = step(0.25, arriving).mul(sstep(4.4, 4.5, ux)).mul(sstep(4.95, 4.85, ux)).mul(step(abs(a), hw.sub(0.45))).mul(hasX).mul(select(isSt, float(0.0), float(1)));
    const keep = float(1).sub(zone);
    const yel = float(0).add(line(0.22, float(0.06))).add(line(-0.22, float(0.06))).mul(select(isMaj, float(1), float(0))).mul(keep);
    const whiteC = line(0, float(0.065)).mul(dash(float(4), float(7))).mul(select(isCol.or(isLoc), float(1), float(0))).mul(keep);
    const lane = line(hw.mul(0.5), float(0.055)).add(line(hw.mul(-0.5), float(0.055))).mul(dash(float(3), float(6))).mul(select(isMaj, float(1), float(0))).mul(keep);
    const edge = line(hw.sub(0.35), float(0.06)).add(line(hw.sub(0.35).negate(), float(0.06))).mul(select(isSt, float(0), float(1)));
    const paint = clamp(clamp(yel.add(whiteC).add(lane).add(edge), 0, 1).mul(wear).add(clamp(bars.add(stopL), 0, 1).mul(wear.mul(0.8).add(0.2))), 0, 1), paintCol = mix(vec3(0.62, 0.6, 0.58), vec3(0.75, 0.55, 0.12), clamp(yel.mul(2), 0, 1));
    col = mix(col, litS(N, paintCol, sh, aoK).mul(float(1).sub(S.shine.mul(0.35))).add(S.refl.mul(0.5)), paint);
    // lamp pools: a gaussian under each lamp, on both sides, at the spacing the furniture was placed with; brighter in the wet where the road mirrors them
    const sp = float(lampEvery), ds = fract(s.div(sp).sub(0.5)).sub(0.5).mul(sp), off = hw.add(1.5), pool = exp(ds.mul(ds).add(a.sub(off).mul(a.sub(off))).div(-44)).add(exp(ds.mul(ds).add(a.add(off).mul(a.add(off))).div(-44))), on = sstep(0.12, 0.65, U.night);
    col = col.add(vec3(1.0, 0.74, 0.42).mul(pool).mul(on).mul(S.albS.mul(5).add(S.shine.mul(S.fr.mul(0.4).add(0.04)).mul(0.4))).mul(sstep(0.3, 0.9, U.night).mul(0.6).add(0.4)));      // a warm pool, not a spotlight: dimmer while the sky is still bright
    // traffic: lights of cars driving both ways in two lanes (a flat glow on the road; headlights white, rear lights red)
    const laneCar = (side, speed) => { const lane = a.sub(hw.mul(0.5).mul(side)), u = s.mul(side).sub(time.mul(speed)), cell = floor(u.div(23)), fu = fract(u.div(23)).mul(23).sub(11.5), has = step(h12(vec2(cell, ph.add(side.mul(7)))), 0.34).mul(step(abs(lane), hw.mul(0.3)));
      const head = exp(sq(fu.sub(2.1)).div(-1.3).sub(sq(lane).div(0.5))), tail = exp(sq(fu.add(2.1)).div(-1.3).sub(sq(lane).div(0.5)));
      return vec3(1.0, 0.95, 0.8).mul(head).mul(3.2).add(vec3(1.0, 0.1, 0.06).mul(tail).mul(2.4)).mul(has); };
    const traffic = laneCar(float(1), 9.0).add(laneCar(float(-1), 8.0)).mul(select(isSt, float(0.0), float(1))).mul(sstep(0.05, 0.6, U.night));
    // tactile paving (a style's furniture.tactile): ribs along the kerb in a yellowish grey, on a strip of its own
    const rib = step(0.5, fract(a.mul(18))), tactCol = litS(N, vec3(0.44, 0.4, 0.24).mul(float(0.78).add(rib.mul(0.4))).mul(float(1).sub(sstep(0.25, 0.7, vn2(vec2(s.mul(0.5), a)).mul(0.5)).mul(0.3))), sh, aoK).add(S.refl.mul(0.2));
    col = mix(col, tactCol, R.tact); col = wx(col);
    return col.add(traffic.mul(float(1).add(S.shine.mul(0.6))).mul(float(1).sub(R.tact)));
  };
  const ground = mkMat();
  ground.colorNode = Fn(() => { const P = positionWorld, V = normalize(P.sub(cameraPosition)); return vec4(mix(fog(roadColour(P, V, vec3(0, 1, 0), null), P), vec3(U.fogCol), sstep(900, 1400, length(P.sub(cameraPosition)))), 1); })();
  const mark = mkMat({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  mark.colorNode = Fn(() => {
    const P = positionWorld, V = normalize(P.sub(cameraPosition)), data = { s: A.fuv.x, a: A.fuv.y, cls: A.info.x.mul(255).add(0.5).floor(), hw: A.info.y.mul(25.5), anchor: A.info.z.mul(25.5), ph: A.info.w.mul(255) };      // anchor: where the crossing at this piece's end starts, metres mod 25.6
    return vec4(fog(roadColour(P, V, vec3(0, 1, 0), data), P), 1);
  })();

  // ---------------------------------------------------------------- props: lamps, trunks, crowns, cars
  const prop = mkMat();
  prop.positionNode = Fn(() => { const part = A.fuv.x, w = A.fuv.y, sw = step(2.5, part).mul(step(part, 3.5)), P0 = positionLocal, ph = A.info.y.mul(255).mul(0.0246), gust = sin(time.mul(1.2).add(ph).add(P0.x.mul(0.05))).mul(0.5).add(sin(time.mul(2.7).add(ph.mul(1.7))).mul(0.2)), k = w.mul(w).mul(sw).mul(0.26);
    return P0.add(vec3(gust.mul(k), gust.mul(k).mul(0.25), cos(time.mul(1.0).add(ph)).mul(k).mul(0.6))); })();
  prop.colorNode = Fn(() => {
    const part = A.fuv.x, w = A.fuv.y, N = normalize(A.cn.xyz), P = positionWorld, V = normalize(P.sub(cameraPosition)), seed = A.info.y, ci = A.info.x.mul(255).add(0.5).floor(), is = (k) => abs(part.sub(k)).lessThan(0.5), sh = vis(P, N), aoK = aoAt(P), lit = (n, a) => litS(n, a, sh, aoK).add(a.mul(lamps ? lamps.at(P) : vec3(0)));
    const pole = lit(N, vec3(0.07, 0.075, 0.08)), head = mix(lit(N, vec3(0.5, 0.5, 0.5)), vec3(1.0, 0.78, 0.5).mul(7.5), sstep(0.12, 0.65, U.night)), trunk = lit(N, vec3(0.17, 0.12, 0.09));
    const leaf = mix(L(0.12, 0.3, 0.1), L(0.3, 0.42, 0.12), seed.mul(0.9).add(vn2(P.xz.mul(0.4)).mul(0.1))).mul(float(0.55).add(w.mul(0.5))).mul(float(0.9).add(vn2(P.xz.mul(3.0).add(P.y.mul(2))).mul(0.2)));
    const crown = lit(N, leaf).add(leaf.mul(vec3(U.skyHor)).mul(0.28).mul(aoK)).add(leaf.mul(vec3(U.sunCol)).mul(0.1).mul(float(1).sub(N.y.mul(0.5).add(0.5))));
    const carBase = pick(ci, [L(0.7, 0.7, 0.72), L(0.08, 0.08, 0.09), L(0.55, 0.08, 0.08), L(0.1, 0.2, 0.45), L(0.82, 0.8, 0.74), L(0.3, 0.32, 0.34), L(0.15, 0.35, 0.22), L(0.8, 0.6, 0.12)]), R = reflect(V, N);
    const carC = lit(N, carBase).add(skyEnv(vec3(R.x, abs(R.y), R.z)).mul(0.1)), glassC = lit(N, vec3(0.02, 0.025, 0.03)).add(skyEnv(vec3(R.x, abs(R.y), R.z)).mul(0.22));
    const hedgeC = lit(N, mix(L(0.07, 0.2, 0.06), L(0.16, 0.34, 0.1), vn2(P.xz.mul(5).add(P.y.mul(7))))).mul(float(0.85).add(vn2(P.xz.mul(31).add(P.y.mul(23))).mul(0.3)));
    const col = select(is(0), pole, select(is(1), head, select(is(2), trunk, select(is(3), crown, select(is(4), carC, select(is(6), hedgeC, glassC))))));
    return vec4(fog(col, P), 1);
  })();

  // ---------------------------------------------------------------- sky dome
  const sky = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false });
  sky.colorNode = Fn(() => {
    const d = normalize(positionLocal), t = clamp(d.y, 0, 1), sd = max(dot(d, U.sunDir), 0), horizonGlow = exp(abs(d.y).mul(-5.5)).mul(0.5);
    let col = mix(vec3(U.skyHor), vec3(U.skyTop), pow(t, 0.42)).add(vec3(U.skyHor).mul(horizonGlow).mul(0.35));
    const q = d.xz.div(d.y.max(0.04).add(0.22)).mul(1.1).add(vec2(time.mul(0.004), 0)), cl = sstep(0.5, 0.82, vn2(q.mul(1.3)).mul(0.62).add(vn2(q.mul(3.1)).mul(0.3)).add(vn2(q.mul(8)).mul(0.08))), cloudLit = vec3(U.sunCol).mul(0.22).add(vec3(U.skyHor).mul(0.55)).mul(float(1).sub(nightK.mul(0.8)));
    col = mix(col, cloudLit, cl.mul(sstep(0.0, 0.25, d.y)).mul(0.55));
    col = col.add(vec3(U.sunCol).mul(pow(sd, 700).mul(10).add(pow(sd, 18).mul(0.16)).add(pow(sd, 4).mul(0.025))));
    const sdisc = sstep(0.99965, 0.99985, sd).mul(40), moon = vec3(0.7, 0.8, 1.0);
    col = col.add(mix(vec3(U.sunCol).normalize().mul(1.0), moon, nightK).mul(sdisc));
    const sg = floor(d.mul(vec3(260, 260, 260))), sh = h12(sg.xy.add(sg.z.mul(17.3))), stars = step(0.9962, sh).mul(sstep(0.04, 0.35, d.y)).mul(float(0.4).add(h12(sg.xz).mul(1.4))).mul(U.stars);
    col = col.add(vec3(0.85, 0.9, 1).mul(stars).mul(1.4));
    return vec4(mix(vec3(U.fogCol), col, sstep(-0.02, 0.07, d.y)), 1);
  })();

  // ---------------------------------------------------------------- clay: the drivers as grey boxes (Grey style; what Tron restyles)
  const clay = mkMat();
  clay.colorNode = Fn(() => {
    const P = positionWorld, N = normalize(A.cn.xyz), kind = A.info.x.mul(255).add(0.5).floor().div(32).floor(), ao = sstep(0, 14, P.y).mul(0.3).add(0.7);
    const alb = select(N.y.greaterThan(0.55), vec3(0.34, 0.34, 0.35), vec3(0.62, 0.62, 0.6)).mul(ao).mul(select(kind.equal(1), float(0.8), float(1)));
    return vec4(fog(litS(N, alb, vis(P, N), aoAt(P)), P), 1);
  })();
  const clayRoad = mkMat();
  clayRoad.colorNode = Fn(() => { const P = positionWorld; return vec4(fog(litS(vec3(0, 1, 0), vec3(0.18, 0.18, 0.19), vis(P, vec3(0, 1, 0))), P), 1); })();
  const claySlab = mkMat();
  claySlab.colorNode = Fn(() => { const P = positionWorld, N = normalize(A.cn.xyz); return vec4(fog(litS(N, select(N.y.greaterThan(0.7), vec3(0.28, 0.28, 0.29), vec3(0.45, 0.45, 0.44)), vis(P, N)), P), 1); })();

  // the shading kit, for the instanced plants (foliage.js): the same sun, sky, shadows, AO, lamps and haze as everything above
  const kit = { U, vis, aoAt, litS, fog, skyEnv, sstep, h12, vn2, nightK, lampLight: (P) => (lamps ? lamps.at(P) : vec3(0)) };
  return { facade, slab, mark, ground, prop, sky, clay, clayRoad, claySlab, kit, all: [facade, slab, mark, ground, prop, sky, clay, clayRoad, claySlab] };
}
