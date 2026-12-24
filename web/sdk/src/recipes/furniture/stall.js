// Market stalls: a timber counter under a striped awning on four posts, crates of produce tilted to the street, a scalloped valance. Built on the furniture kit (beams, bands, pillows)
// and aged like the seats: a sagging awning, crooked crates and grey timber when nobody looks after it. Fruit and veg, citrus, melons or cheese are the produce colours and size.
import { Part, FP, T, TAU, lerp, clamp, num, int, en, col, rngOf, hash32, defaultsOf, validateWith, variantWith, pillow, lodOf, beam, band, surface } from './kit.js';

export const schema = {
  width:    num(2.4, 1.4, 4, 'width', { unit: 'm', vary: 0.2 }),
  depth:    num(1.1, 0.7, 1.8, 'depth', { unit: 'm', vary: 0.15 }),
  counterH: num(0.85, 0.7, 1.0, 'counter height', { unit: 'm', vary: 0.1 }),
  eaveH:    num(2.1, 1.8, 2.6, 'height of the awning\'s front edge', { unit: 'm', vary: 0.1 }),
  roof:     en('pitched', ['pitched', 'gable', 'flat'], 'the awning: one slope to the front, two from a ridge, or nearly flat'),
  stripes:  int(9, 0, 16, 'stripes across the awning (0: plain)', { vary: 0 }),
  valance:  en('scallop', ['scallop', 'straight', 'none'], 'the hanging edge along the front'),
  front:    en('boards', ['boards', 'cloth'], 'the counter front: timber boards or a hanging cloth'),
  crates:   int(6, 0, 12, 'crates on the counter', { vary: 0 }),
  produceR: num(0.04, 0.02, 0.11, 'size of the produce (apples 0.04, melons 0.09)', { unit: 'm', vary: 0.15 }),
  colorCanopy:  col('#ece6d6', 'the awning'),
  colorCanopy2: col('#b03a2e', 'the stripes and the valance'),
  colorWood:    col('#8a6a4a', 'posts and counter'),
  colorCrate:   col('#c9a679', 'the crates'),
  colorProduce:  col('#e08a2c', 'produce, first colour'),
  colorProduce2: col('#b8282c', 'produce, second colour'),
  colorProduce3: col('#6f9a34', 'produce, third colour'),
  age:  num(0.35, 0, 1, 'age: grey timber, faded awning', { vary: 0.4 }),
  care: num(0.65, 0, 1, 'care: 1 kept, 0 let go (sagging, crooked)', { vary: 0.3 }),
  seed: int(1, 1, 999, 'which one of many', { vary: 0 }),
};
export const meta = { id: 'furniture-stall', label: 'Market stalls', family: 'furniture', tags: ['market stall', 'stall', 'market', 'awning', 'crates', 'fruit', 'vegetables', 'street', 'square', 'outdoor'], note: 'A timber counter under a striped awning on four posts, with crates of produce tilted to the street.' };
export const materials = (p) => ({ wood: surface('wood', p.colorWood, p.age, p.care), crate: surface('wood', p.colorCrate, p.age * 0.7, p.care), canopy: surface('fabric', p.colorCanopy, p.age * 0.7, p.care), canopy2: surface('fabric', p.colorCanopy2, p.age * 0.7, p.care),
  produce: { id: 'plastic-matte', overrides: { color: p.colorProduce, rough: 0.42 } }, produce2: { id: 'plastic-matte', overrides: { color: p.colorProduce2, rough: 0.38 } }, produce3: { id: 'plastic-matte', overrides: { color: p.colorProduce3, rough: 0.5 } } });

/** one crate: a floor, two slats a side with a gap, corner posts; produce heaped in it (two layers, the top one a little pyramid) */
function crate(b, { w, d, h, r, role, K, rng, lod }) {
  const C = FP.crate, t = 0.012, sh = h * 0.42;
  b.box({ c: [0, t / 2, 0], s: [w, t, d], round: 0.002, seg: 1, part: C, shade: 0.5 });
  for (const yy of [h * 0.25, h * 0.75]) { for (const s of [-1, 1]) { b.box({ c: [0, yy, s * (d / 2 - t / 2)], s: [w, sh, t], round: 0.002, seg: 1, part: C, shade: 0.5 }); b.box({ c: [s * (w / 2 - t / 2), yy, 0], s: [t, sh, d - 2 * t], round: 0.002, seg: 1, part: C, shade: 0.5 }); } }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box({ c: [sx * (w / 2 - 0.018), h / 2, sz * (d / 2 - 0.018)], s: [0.026, h, 0.026], round: 0.003, seg: 1, part: C, shade: 0.5 });
  const iw = w - 2 * t - 0.01, id = d - 2 * t - 0.01;
  if (lod >= 2) { pillow(b, { c: [0, h * 0.62, 0], r: [iw / 2, h * 0.5, id / 2], e1: 0.6, e2: 0.4, seg: K.seg >> 1, rings: K.rings >> 1, part: role, shade: 0.5 }); return; }
  const nx = Math.max(1, Math.floor(iw / (2 * r))), nz = Math.max(1, Math.floor(id / (2 * r))), sx = iw / nx, sz = id / nz, seg = lod ? 6 : 8;
  const fruit = (x, y, z) => { const k = 1 + (rng() - 0.5) * 0.24; b.blob({ c: [x + (rng() - 0.5) * r * 0.25, y, z + (rng() - 0.5) * r * 0.25], r: [r * k, r * k * (0.88 + rng() * 0.12), r * k], seg, rings: Math.max(4, seg >> 1), part: role, shade: 0.5 }); };
  const y0 = h * 0.62 + r * 0.8;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) fruit(-iw / 2 + sx * (i + 0.5), y0, -id / 2 + sz * (j + 0.5));
  for (let i = 0; i < nx - 1; i++) for (let j = 0; j < nz - 1; j++) if (rng() < 0.85) fruit(-iw / 2 + sx * (i + 1), y0 + r * 1.35, -id / 2 + sz * (j + 1));
}

export function build(p, lod = 0) {
  const b = new Part(), K = lodOf(lod), W = p.width, D = p.depth, W2 = W / 2, D2 = D / 2, cH = p.counterH, eH = p.eaveH, rng = rngOf(hash32('stall', p.seed, Math.round(W * 10))), letGo = 1 - p.care, jit = (k) => (rng() - 0.5) * 2 * k * (0.2 + letGo);
  const WO = FP.wood, pw = 0.075, px = W2 - 0.05, pz = D2 - 0.05, rise = p.roof === 'pitched' ? 0.5 : p.roof === 'gable' ? 0.42 : 0.08;
  // the awning's profile (z, y) from the back to the front edge: one slope, or two from a ridge; the frame sits under it
  const fz = D2 + 0.38, fy = eH - 0.07, prof = p.roof === 'gable' ? [[-fz, fy], [0, fy + rise], [fz, fy]] : [[-D2 - 0.12, fy + rise], [fz, fy]];
  const awY = (z) => { for (let i = 0; i < prof.length - 1; i++) { const [z0, y0] = prof[i], [z1, y1] = prof[i + 1]; if (z <= z1 || i === prof.length - 2) return lerp(y0, y1, (z - z0) / (z1 - z0)); } return fy; }, railY = (z) => awY(z) - 0.045;
  // ---- posts and the frame
  for (const s of [-1, 1]) {
    beam(b, [s * px + jit(0.02), 0, pz + jit(0.015)], [s * px, railY(pz) + 0.03, pz], { w: pw, d: pw, part: WO });
    beam(b, [s * px + jit(0.02), 0, -pz], [s * px, railY(-pz) + 0.03, -pz], { w: pw, d: pw, part: WO });
    if (p.roof === 'gable') { beam(b, [s * px, railY(pz), pz], [s * px, railY(0), 0], { w: 0.05, d: 0.07, part: WO }); beam(b, [s * px, railY(0), 0], [s * px, railY(-pz), -pz], { w: 0.05, d: 0.07, part: WO }); }
    else beam(b, [s * px, railY(pz), pz], [s * px, railY(-pz), -pz], { w: 0.05, d: 0.07, part: WO });
    beam(b, [s * px, cH * 0.35, pz], [s * px, cH * 0.35, -pz], { w: 0.04, d: 0.06, part: WO });
  }
  for (const z of p.roof === 'gable' ? [pz, 0, -pz] : [pz, -pz]) beam(b, [-px, railY(z), z], [px, railY(z), z], { w: 0.05, d: 0.07, part: WO, hint: [0, 0, 1] });
  if (W > 2.6) for (const z of [pz, -pz]) beam(b, [0, 0, z], [0, cH, z], { w: 0.06, d: 0.06, part: WO });
  // ---- the counter: planks on bearers, the front boards or a cloth
  const planks = 5, ct = 0.03, cd = D - 0.04, pd = cd / planks;
  for (let i = 0; i < planks; i++) b.at(T.chain(T.move(jit(0.01), cH - ct / 2 + jit(0.003), -cd / 2 + pd * (i + 0.5)), T.rotY(jit(0.008))), () => b.box({ c: [0, 0, 0], s: [W + 0.06, ct, pd - 0.006], round: 0.004, seg: 1, part: WO, shade: 0.5 }));
  for (const z of [pz - 0.01, -pz + 0.01]) beam(b, [-px, cH - ct - 0.03, z], [px, cH - ct - 0.03, z], { w: 0.04, d: 0.06, part: WO, hint: [0, 0, 1] });
  if (p.front === 'cloth') { const pts = []; for (let k = 0; k <= 40; k++) { const x = lerp(-W2 - 0.03, W2 + 0.03, k / 40); pts.push([x, cH * 0.5 + 0.02, D2 + 0.015 + 0.012 * Math.sin(x * 19 + p.seed)]); } band(b, { pts, h: cH - 0.05, t: 0.006, part: FP.canopy }); }
  else { const nb = 5, bh = (cH - 0.1) / nb; for (let i = 0; i < nb; i++) b.at(T.chain(T.move(jit(0.008), 0.08 + bh * (i + 0.5), D2 + 0.01), T.rotZ(jit(0.01))), () => b.box({ c: [0, 0, 0], s: [W - 0.02, bh - 0.008, 0.022], round: 0.004, seg: 1, part: WO, shade: 0.5 })); }
  // ---- crates: a front row tilted to the street and a back row raised on a riser
  if (p.crates > 0) {
    const nFront = Math.ceil(p.crates / 2), nBack = p.crates - nFront, cw = Math.min(0.56, (W - 0.12) / nFront - 0.03), cdp = Math.min(0.4, (D - 0.1) / 2 - 0.02), chh = 0.17, roles = [FP.produce, FP.produce2, FP.produce3];
    let pick = Math.floor(rng() * 3);
    const row = (n, z, y, tilt) => { for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * (cw + 0.03), role = roles[pick++ % 3]; b.at(T.chain(T.move(x + jit(0.015), y, z), T.rotY(jit(0.04)), T.rotX(tilt)), () => crate(b, { w: cw, d: cdp, h: chh, r: Math.min(p.produceR, cw / 3, cdp / 3), role, K, rng, lod })); } };
    row(nFront, D2 - 0.05 - cdp / 2, cH, 0.2);
    if (nBack > 0) { b.box({ c: [0, cH + 0.07, -D2 + 0.06 + cdp / 2], s: [W - 0.1, 0.14, cdp + 0.04], round: 0.006, seg: 1, part: WO, shade: 0.5 }); row(nBack, -D2 + 0.06 + cdp / 2, cH + 0.14, 0.14); }
  }
  // ---- the awning: stripes run down the profile to the front, with an overhang; a sag in the middle of each when it is old
  const ns = Math.max(1, p.stripes || 1), ow = W + 0.3, sw = ow / ns;
  const stripeRole = (i) => (p.stripes > 0 && i % 2 ? FP.canopy2 : FP.canopy);
  for (let i = 0; i < ns; i++) {
    const x = -ow / 2 + sw * (i + 0.5), sag = 0.03 * letGo * (0.6 + rng());
    for (let s = 0; s < prof.length - 1; s++) { const [z0, y0] = prof[s], [z1, y1] = prof[s + 1], pts = []; for (let k = 0; k <= 6; k++) { const t = k / 6; pts.push([x, lerp(y0, y1, t) - sag * Math.sin(Math.PI * t), lerp(z0, z1, t)]); } band(b, { pts, h: 0.008, t: sw + 0.002, part: stripeRole(i) }); }
  }
  // ---- the valance along the front: a scallop or a straight strip per stripe
  if (p.valance !== 'none') {
    const vh = 0.15, vy = fy - 0.004;
    for (let i = 0; i < ns; i++) {
      const x = -ow / 2 + sw * (i + 0.5), role = p.stripes > 0 ? stripeRole(i) : FP.canopy2, hw = sw / 2 - 0.001;
      if (p.valance === 'scallop') { const poly = [[hw, 0], [-hw, 0]], rr = Math.min(hw, vh * 0.6); for (let k = 0; k <= 8; k++) { const a = Math.PI + Math.PI * k / 8; poly.push([Math.cos(a) * hw, -(vh - rr) + Math.sin(a) * rr]); } b.at(T.move(x, vy, fz - 0.003), () => b.extrude({ poly, depth: 0.006, part: role, shade: 0.5 })); }
      else b.box({ c: [x, vy - vh / 2, fz], s: [sw, vh, 0.006], round: 0.001, seg: 1, part: role, shade: 0.5 });
    }
  }
  b.socket('counter', [0, cH, D2]);
  void TAU; void clamp;
  return b.finish();
}

export const PRESETS = {
  'fruit and veg, red stripes': {},
  'citrus, green awning': { colorCanopy2: '#2f6b46', colorProduce: '#e7a52a', colorProduce2: '#f0cf3a', colorProduce3: '#93b53c', produceR: 0.036, stripes: 11, seed: 2 },
  'melons, plain canvas': { roof: 'gable', stripes: 0, valance: 'straight', colorCanopy: '#d9cfb8', colorCanopy2: '#c9bc9c', crates: 4, produceR: 0.09, colorProduce: '#6f8f3a', colorProduce2: '#cdb24a', colorProduce3: '#8aa452', width: 2.2, seed: 3 },
  'cheese stall, blue stripes': { colorCanopy2: '#33558a', stripes: 7, valance: 'scallop', front: 'cloth', colorCanopy: '#efe9da', crates: 6, produceR: 0.085, colorProduce: '#e6c25a', colorProduce2: '#d9a441', colorProduce3: '#f0dc8c', seed: 4 },
  'worn and faded': { age: 0.85, care: 0.25, roof: 'flat', stripes: 7, valance: 'straight', colorCanopy2: '#7a3b2c', colorWood: '#6f5a46', colorCrate: '#a88d6d', seed: 5 },
};
export const defaults = () => defaultsOf(schema);
export const validate = (params) => validateWith(schema, params);
export const variant = (seed, base = defaults(), amount = 0.5) => validate({ ...variantWith(schema, validate(base), seed, amount), seed: 1 + (hash32('stall-variant', seed) % 999) });
export const preset = (name) => validate({ ...PRESETS[name] });
export default { meta, schema, build, PRESETS, defaults, validate, variant, preset, materials };
