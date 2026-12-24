// A small light rig for pages that have no city: the same uniform interface as the city's CityLook (U.sunDir, sunCol, skyTop, skyHor, gnd, fogCol, fogK, amb, night, sh[9]),
// so the vehicle materials take either. Day, dusk and night as colours and nine spherical-harmonic coefficients of the procedural sky; set(name) eases between them.
const dir = (az, el) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)]; };
export const TIMES = {      // linear colours
  day:   { sun: dir(330, 52), sunCol: [2.6, 2.35, 2.0], skyTop: [0.10, 0.28, 0.78], skyHor: [0.56, 0.7, 0.88], gnd: [0.11, 0.1, 0.09], amb: 1.0, fog: [0.55, 0.68, 0.84], fogK: 0.00042, night: 0 },
  dusk:  { sun: dir(116, 12), sunCol: [4.6, 2.2, 0.9], skyTop: [0.03, 0.05, 0.2], skyHor: [1.0, 0.3, 0.1], gnd: [0.06, 0.04, 0.04], amb: 1.1, fog: [0.42, 0.18, 0.12], fogK: 0.00062, night: 0.62 },
  night: { sun: dir(35, 42), sunCol: [0.15, 0.2, 0.38], skyTop: [0.0012, 0.0024, 0.01], skyHor: [0.012, 0.02, 0.05], gnd: [0.012, 0.012, 0.02], amb: 0.55, fog: [0.016, 0.024, 0.05], fogK: 0.0008, night: 1 },
};
const SH_K = [0.282095, 0.488603, 0.488603, 0.488603, 1.092548, 1.092548, 0.315392, 1.092548, 0.546274], SH_A = [1, 2 / 3, 2 / 3, 2 / 3, 0.25, 0.25, 0.25, 0.25, 0.25];
export function skyRadiance(c, y) {
  const sunY = Math.max(c.sun[1] / (Math.hypot(...c.sun) || 1), 0), ring = Math.exp(-((y / 0.5) ** 2)) * (0.04 + 0.08 * sunY); let col;
  if (y >= 0) { const t = Math.sqrt(Math.min(y, 1)), lum = 0.09, k = 0.25; col = [0, 1, 2].map((i) => c.skyHor[i] + (c.skyTop[i] - c.skyHor[i]) * t); const l = col[0] * 0.2126 + col[1] * 0.7152 + col[2] * 0.0722 + lum; col = col.map((v) => l + (v - l) * k); }
  else col = [0, 1, 2].map((i) => c.gnd[i] + c.sunCol[i] * sunY * 0.07);
  return col.map((v, i) => v + c.sunCol[i] * ring);
}
export function projectSH(c, out = new Float32Array(27)) {
  out.fill(0); const NY = 12, NX = 24;
  for (let iy = 0; iy < NY; iy++) { const th = (iy + 0.5) / NY * Math.PI, y = Math.cos(th), st = Math.sin(th), dO = st * (Math.PI / NY) * (2 * Math.PI / NX), rad = skyRadiance(c, y);
    for (let ix = 0; ix < NX; ix++) { const ph = (ix + 0.5) / NX * 2 * Math.PI, x = st * Math.cos(ph), z = st * Math.sin(ph), b = [1, y, z, x, x * y, y * z, 3 * z * z - 1, x * z, x * x - y * y];
      for (let k = 0; k < 9; k++) for (let ch = 0; ch < 3; ch++) out[k * 3 + ch] += rad[ch] * b[k] * dO; } }
  for (let k = 0; k < 9; k++) for (let ch = 0; ch < 3; ch++) out[k * 3 + ch] *= SH_A[k] * SH_K[k] * SH_K[k];
  return out;
}
export class HardLook {
  constructor(THREE, TSL) {
    const { uniform } = TSL, V = (a) => new THREE.Vector3(...a), C = (a) => new THREE.Color(a[0], a[1], a[2]); this.sh = new Float32Array(27);
    this.U = { sunDir: uniform(V([0, 1, 0])), sunCol: uniform(C([1, 1, 1])), skyTop: uniform(C([0, 0, 1])), skyHor: uniform(C([1, 1, 1])), gnd: uniform(C([0.1, 0.1, 0.1])), fogCol: uniform(C([0.5, 0.6, 0.7])), fogK: uniform(0.0005), amb: uniform(1), night: uniform(0), sh: Array.from({ length: 9 }, () => uniform(new THREE.Vector3())) };
    this.cur = JSON.parse(JSON.stringify(TIMES.day)); this.to = this.cur; this.name = 'day'; this.#push();
  }
  /** 'day' | 'dusk' | 'night'; set(name, true) jumps, otherwise update(dt) eases there in about a second and a half. */
  set(name, now = false) { this.name = name; this.to = TIMES[name]; if (now) { this.cur = JSON.parse(JSON.stringify(this.to)); this.#push(); } }
  update(dt) {
    const k = 1 - Math.exp(-dt * 1.8), a = this.cur, b = this.to; let moving = false; const lerp = (x, y) => { const d = y - x; if (Math.abs(d) > 1e-5) moving = true; return x + d * k; };
    for (const key of ['sun', 'sunCol', 'skyTop', 'skyHor', 'gnd', 'fog']) a[key] = a[key].map((v, i) => lerp(v, b[key][i])); for (const key of ['amb', 'fogK', 'night']) a[key] = lerp(a[key], b[key]);
    if (moving) this.#push(); return moving;
  }
  #push() {
    const U = this.U, c = this.cur, s = c.sun, L = Math.hypot(...s) || 1; U.sunDir.value.set(s[0] / L, s[1] / L, s[2] / L); U.sunCol.value.setRGB(...c.sunCol); U.skyTop.value.setRGB(...c.skyTop); U.skyHor.value.setRGB(...c.skyHor); U.gnd.value.setRGB(...c.gnd); U.fogCol.value.setRGB(...c.fog);
    U.fogK.value = c.fogK; U.amb.value = c.amb; U.night.value = c.night; projectSH(c, this.sh); for (let k = 0; k < 9; k++) U.sh[k].value.set(this.sh[k * 3], this.sh[k * 3 + 1], this.sh[k * 3 + 2]);
  }
}
