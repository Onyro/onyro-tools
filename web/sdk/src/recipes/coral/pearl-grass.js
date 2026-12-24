// WHITE PEARL GRASS: a meadow of thin short stalks, each tipped with a small white pearl, swaying gently. Not a new engine: What this file adds is the tuft: - a pearl on each tip, its size per stalk (fine to fat), white with a faint blush underneath; - aFlex on every vertex (the share along the stalk, the stalk's phase), so each stalk sways on its own slow, damped beat (meshMember's FLEX), most at the pearl. Per instance (the carpet's rows): height, yaw, and the wind's bend; variety between tufts comes from several tuft variants (variants: different stalk counts, leans and pearl sizes). pearlTuft(THREE, o) -> BufferGeometry o: { stalks 6, height 0.24 m, lean 0.32 rad, pearl [0.007, 0.014] m, seed } pearlGrassMember(CM, o) -> a carpet member o: { id, variant, stalks, height, lean, pearl, seed, translucent, glow, sway, flutter } Library: the carpet engine's mesh member).

const rng = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };

/** one tuft of pearl-tipped stalks standing on y = 0 */
export function pearlTuft(THREE, o = {}) {
  const R = rng(((o.seed ?? 7) * 7919) % 2147483646 + 1), n = o.stalks ?? 6, H = o.height ?? 0.24, leanMax = o.lean ?? 0.32, pr = o.pearl ?? [0.005, 0.01];
  const pos = [], nrm = [], col = [], flex = [], idx = [];
  const foot = new THREE.Color('#aebfb2'), top = new THREE.Color('#ebefe6'), pearl = new THREE.Color('#fdfbf6'), blush = new THREE.Color('#f3e2dc'), c = new THREE.Color();
  const SEG = 5, SIDES = 3, icoLo = new THREE.IcosahedronGeometry(1, 1), icoHi = new THREE.IcosahedronGeometry(1, 2), fine = o.fine ?? 0.0062;
  for (let s = 0; s < n; s++) {
    const a = R() * Math.PI * 2, lean = (0.15 + 0.85 * R()) * leanMax, len = H * (0.62 + 0.38 * R()), curl = (R() - 0.5) * 0.6, ph = R(), r0 = 0.0024 + R() * 0.0008, rx = (R() - 0.5) * 0.03, rz = (R() - 0.5) * 0.03;
    // the stalk's spine: rising, bending toward its lean as it goes (a soft arc), a slight curl sideways
    const spine = []; for (let k = 0; k <= SEG; k++) { const t = k / SEG, b = lean * t * (0.6 + 0.4 * t), aa = a + curl * t; spine.push([rx + Math.sin(b) * Math.cos(aa) * len * t * 0.9, Math.cos(b * 0.6) * len * t, rz + Math.sin(b) * Math.sin(aa) * len * t * 0.9]); }
    const base = pos.length / 3;
    for (let k = 0; k <= SEG; k++) {
      const t = k / SEG, p = spine[k], q = spine[Math.min(SEG, k + 1)], o2 = spine[Math.max(0, k - 1)], d = [q[0] - o2[0], q[1] - o2[1], q[2] - o2[2]], dl = Math.hypot(...d) || 1, T = d.map((x) => x / dl);
      const ax = Math.abs(T[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], U = [T[1] * ax[2] - T[2] * ax[1], T[2] * ax[0] - T[0] * ax[2], T[0] * ax[1] - T[1] * ax[0]], ul = Math.hypot(...U) || 1; U[0] /= ul; U[1] /= ul; U[2] /= ul;
      const V = [T[1] * U[2] - T[2] * U[1], T[2] * U[0] - T[0] * U[2], T[0] * U[1] - T[1] * U[0]], r = r0 * (1 - 0.55 * t);
      c.copy(foot).lerp(top, Math.pow(t, 0.8));
      for (let j = 0; j < SIDES; j++) { const th = (j / SIDES) * Math.PI * 2, cs = Math.cos(th), sn = Math.sin(th), nx = U[0] * cs + V[0] * sn, ny = U[1] * cs + V[1] * sn, nz = U[2] * cs + V[2] * sn;
        pos.push(p[0] + nx * r, p[1] + ny * r, p[2] + nz * r); nrm.push(nx, ny, nz); col.push(c.r, c.g, c.b); flex.push(t * 0.96, ph); }
    }
    for (let k = 0; k < SEG; k++) for (let j = 0; j < SIDES; j++) { const a0 = base + k * SIDES + j, a1 = base + k * SIDES + ((j + 1) % SIDES), b0 = a0 + SIDES, b1 = a1 + SIDES; idx.push(a0, b0, a1, a1, b0, b1); }
    // the pearl: a sphere on the tip, its size per stalk
    const tip = spine[SEG], pr0 = pr[0] + (pr[1] - pr[0]) * Math.pow(R(), 1.4), pb = pos.length / 3;
    // the bigger pearls get the finer sphere (320 triangles), the small ones keep 80
    const ico = pr0 > fine ? icoHi : icoLo, ip = ico.attributes.position, iN = ico.attributes.normal;
    for (let i = 0; i < ip.count; i++) { const nx = iN.getX(i), ny = iN.getY(i), nz = iN.getZ(i); pos.push(tip[0] + ip.getX(i) * pr0, tip[1] + pr0 * 0.7 + ip.getY(i) * pr0, tip[2] + ip.getZ(i) * pr0); nrm.push(nx, ny, nz);
      c.copy(pearl).lerp(blush, Math.max(0, -ny) * 0.6); col.push(c.r, c.g, c.b); flex.push(1, ph); }
    const ii = ico.index; if (ii) for (let i = 0; i < ii.count; i++) idx.push(pb + ii.getX(i)); else for (let i = 0; i < ip.count; i++) idx.push(pb + i);
  }
  icoLo.dispose(); icoHi.dispose();
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aFlex', new THREE.Float32BufferAttribute(flex, 2)); g.setIndex(idx); g.userData.avgLum = 0.85;
  return g;
}

/** the pearl grass as a carpet member (the mesh member with the tuft above): white, a soft sheen and light through the pearls, a slow damped sway per stalk */
export function pearlGrassMember(CM, o = {}) {
  const H = o.height ?? 0.24;
  return CM.meshMember((THREE) => pearlTuft(THREE, o), {
    id: o.id ?? 'pearl-grass', role: 'grass', growth: false, size: H, fit: o.fit ?? H, spread: o.spread ?? 0.16, height: H, sway: o.sway ?? 0.35, flutter: o.flutter ?? 0.12, breathe: o.breathe ?? 0.4,
    translucent: o.translucent ?? 0.55, glow: o.glow ?? 0.12, roughness: 0.42, avg: [0.86, 0.87, 0.84], avgLum: 0.86, contrast: 0.3,
  });
}
