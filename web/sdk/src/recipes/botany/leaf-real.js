// leaf-real.js: THE LEAF UP CLOSE. @part job: veins, relief, wax, underside, spots and dry edges on every near leaf, from one table of values a leaf kind Every near leaf was one flat colour a vertex: its mesh carried no place on the leaf, so no shader could draw a vein. Now a near mesh says where on its leaf a point lies (leafCode: two floats: across and along, with the leaf's kind, side and own number packed in), and ONE function, leafSurface, draws the rest for every leaf shader we have: the lean crown, the solid blade crown, the grass blade. WHAT A KIND IS: a row of 24 numbers (KINDS). A new leaf is a row, never a shader. WHAT IT DRAWS: the midrib, the side veins leaving it at the kind's own angle and curve, finer veins between them, and the net (one small picture made here from two sizes of cells, 512 px, no bought picture); each as relief (sunk on top, raised below), as colour and in the light coming through; a waxy top and a dull paler underside; tones, spots, a dry edge on some leaves; a calathea's painted pattern. WHAT IT COSTS: two picture reads, and only where a leaf is more than about 24 pixels long (a branch skips the rest); no cut-out, no overdraw, no triangle. Each line fades out before it is thinner than a pixel, and what fades leaves its mean behind, so a far leaf is exactly the leaf it was: the middle cards and the baked far cards still match it. LEAF.mode 'out' (the app): the trees of TREES_OUT, accepted one species at a time, are new and everything else is as it was; 'new': every new tree and leaf, the trial (?leaf=new); 'before': today's trees all over (?leaf=before, or the camera card's Trees: Before), kept for this device, read when a page builds its first tree LEAF.has(grove name) is this species new here? LEAF.on the trial: all of it LEAF.any anything new at all kindId(name) a kind's row; crownKind(form, family), bladeKind(species, type) pick one for a tree's leaf form or a big blade leafCode(kind, back, u, v, rnd) -> [x, y] the two floats of a vertex; decodeLeaf(TSL, xy) reads them back leafSurface(TSL, THREE, o) -> { col, near, vein, rough(r0), through(c), normalView(nV) } o { u, v, row, rnd, back, col, keep }
const N_ROW = 24;
export const LEAF_KEYS = ['lat', 'slant', 'curve', 'latK', 'sub', 'along', 'aspect', 'mid', 'net', 'netK', 'relief', 'quilt', 'gloss', 'under', 'pale', 'thru', 'tone', 'spots', 'dry', 'pattern', 'margin', 'veinTint', 'wide', 'glow'];
/* lat side veins a side along the leaf; slant how far they climb toward the tip by the edge (leaf lengths); curve their bend (more climb near the edge); latK how strongly they show; sub finer lines between two of them;
   along 1 = the lines run the length of the leaf (grass, palm); aspect half width over length; mid the midrib's half width (share of the half width); net tiles of the net along a leaf, netK its strength; relief how deep the
   veins are; quilt how much the blade bulges between them; gloss the top's roughness, under the underside's; pale how pale the underside; thru how much brighter (+) or darker (-) veins are against the light; tone the spread
   within and between leaves; spots, dry the share of leaves with them; pattern a calathea's; margin a pale edge line; veinTint how yellow-white the veins are; wide makes the side veins broader (needles: the dark gaps between them); glow how much light comes through, over what the crown's own leaf light gives */
const D = { lat: 7, slant: 0.3, curve: 0.1, latK: 0.6, sub: 0, along: 0, aspect: 0.33, mid: 0.045, net: 2.4, netK: 0.5, relief: 0.6, quilt: 0.5, gloss: 0.42, under: 0.8, pale: 0.45, thru: 0.5, tone: 0.2, spots: 0.25, dry: 0.25, pattern: 0, margin: 0, veinTint: 0.5, wide: 0, glow: 1.5 };
export const KINDS = {
  broad: { ...D, tone: 0.32, gloss: 0.42 },
  oak: { ...D, lat: 6, slant: 0.33, curve: 0.02, latK: 0.75, aspect: 0.44, mid: 0.028, net: 2.2, netK: 0.55, relief: 0.75, quilt: 0.6, gloss: 0.42, pale: 0.6, thru: 0.55, tone: 0.32, spots: 0.35, dry: 0.3 },
  beech: { ...D, lat: 8, slant: 0.24, curve: 0.02, latK: 0.7, relief: 0.7, quilt: 0.9, netK: 0.35, tone: 0.32, gloss: 0.4 },
  small: { ...D, lat: 5, slant: 0.35, latK: 0.25, netK: 0.2, aspect: 0.2, mid: 0.09, gloss: 0.36, pale: 0.8, spots: 0.1 },
  leaflet: { ...D, lat: 7, latK: 0.4, netK: 0.3, aspect: 0.2, mid: 0.07 },
  palmate: { ...D, lat: 1, latK: 0, mid: 0, net: 2.4, netK: 0.55 },
  /* a needle crown's triangle stands for a length of shoot with its needles (a crown of single needles would be millions): needles slanting off a shoot, or a bundle of long ones, a dark gap between two */
  needle: { ...D, lat: 26, slant: 0.2, curve: 0.06, latK: -1, aspect: 0.11, mid: 0.075, net: 1.5, netK: 0, relief: 0.35, quilt: 3, gloss: 0.5, under: 0.6, pale: 0.4, thru: 0.1, tone: 0.5, spots: 0, dry: 0.06, veinTint: 0.8, wide: 1.6, glow: 1.2 },
  bundle: { ...D, lat: 2.5, along: 1, latK: -1, aspect: 0.05, mid: 0, net: 1, netK: 0, relief: 0.35, quilt: 3, gloss: 0.45, under: 0.55, pale: 0.3, thru: 0.1, tone: 0.5, spots: 0, dry: 0.08, veinTint: 0.75, wide: 0.6, glow: 1.2 },
  aroid: { ...D, lat: 6, slant: 0.2, curve: 0.22, latK: 0.8, aspect: 0.4, mid: 0.035, net: 5, netK: 0.3, relief: 0.9, quilt: 0.8, gloss: 0.27, under: 0.62, pale: 0.35, margin: 0.2, thru: 0.55, spots: 0.15, dry: 0.12, veinTint: 0.65 },
  calathea: { ...D, lat: 9, slant: 0.2, curve: 0.16, latK: 0.3, sub: 5, aspect: 0.3, mid: 0.035, net: 6, netK: 0.12, quilt: 0.7, gloss: 0.33, under: 0.7, pale: 0.2, thru: 0.3, spots: 0.06, dry: 0.15, pattern: 1, margin: 0.4, veinTint: 0.6 },
  banana: { ...D, lat: 46, slant: 0.05, curve: 0.03, latK: 0.5, sub: 7, aspect: 0.16, mid: 0.05, net: 9, netK: 0.08, quilt: 0.45, gloss: 0.34, under: 0.75, pale: 0.4, thru: -0.35, spots: 0.12, dry: 0.4, veinTint: 0.55 },
  frond: { ...D, lat: 5, along: 1, latK: 0.55, sub: 4, aspect: 0.04, mid: 0.13, net: 1.5, netK: 0.06, quilt: 0.35, gloss: 0.32, under: 0.7, pale: 0.35, thru: -0.3, tone: 0.3, spots: 0.35, dry: 0.45, veinTint: 0.6 },
  fern: { ...D, lat: 9, slant: 0.12, curve: 0.03, latK: 0.5, aspect: 0.1, mid: 0.09, net: 2, netK: 0.2, gloss: 0.55, pale: 0.4, dry: 0.2 },
  bract: { ...D, lat: 5, slant: 0.28, curve: 0.25, latK: 0.35, aspect: 0.45, net: 4, netK: 0.25, relief: 1.1, quilt: 1.1, gloss: 0.2, under: 0.45, pale: 0.05, thru: 0.2, spots: 0.03, dry: 0.04, veinTint: 0.12 },
  dead: { ...D, netK: 0.5, relief: 1, quilt: 1, gloss: 0.88, under: 0.9, pale: 0.1, thru: 0.2, tone: 0.6, spots: 0.7, dry: 0.4, veinTint: 0.35 },
  /* a petal: fine lines from the heart to the edge, a satin face, nothing dry or spotted */
  petal: { ...D, lat: 2, along: 1, latK: 0.12, sub: 3, aspect: 0.5, mid: 0, net: 1, netK: 0, relief: 0.25, quilt: 0.2, gloss: 0.55, under: 0.62, pale: 0, thru: 0.1, tone: 0.05, spots: 0, dry: 0, veinTint: 0, glow: 1 },
  grass: { ...D, lat: 3, along: 1, latK: 0.55, sub: 3, aspect: 0.03, mid: 0.1, net: 1, netK: 0, quilt: 0.4, gloss: 0.5, under: 0.6, pale: 0.08, thru: 0.25, tone: 0.3, spots: 0.12, dry: 0, margin: 0.15, veinTint: 0.3 },
  /* an oak's leaf cut to its own outline (leaf-spray.js): its true width */
  oakleaf: { ...D, lat: 5, slant: 0.4, curve: 0.02, latK: 0.75, aspect: 0.3, mid: 0.04, net: 1.6, netK: 0.5, relief: 0.75, quilt: 0.6, gloss: 0.4, pale: 0.6, thru: 0.55, spots: 0.35, dry: 0.12 },
};
export const KIND_NAMES = Object.keys(KINDS);
export const kindId = (n) => Math.max(0, KIND_NAMES.indexOf(n));
const FORM_KIND = { oak: 'oak', oakcluster: 'oak', oaktwig: 'oak', oakspray: 'oakleaf', hawthorn: 'oak', beech: 'beech', hazel: 'beech', birch: 'beech', linden: 'beech', cherry: 'beech', chestnut: 'beech', olive: 'small', box: 'small', lanceolate: 'small', willow: 'small', eucalypt: 'small', shrublet: 'small', bamboo: 'grass', palmfrond: 'frond', fern: 'fern', yew: 'needle', cypress: 'needle', pine: 'bundle', stonepine: 'bundle', pinetuft: 'bundle', pinetwig: 'bundle', alepptwig: 'bundle', pinebunch: 'bundle' };
export const crownKind = (form, family) => kindId(FORM_KIND[form] ?? (family === 'needles' || family === 'scale' ? 'needle' : family === 'blossom' ? 'petal' : family === 'palmate' ? 'palmate' : family === 'compound' ? 'leaflet' : 'broad'));
/** a big blade's kind: by the plant when it has a row of its own, else by the blade's type (trees.js binfo.x: 1 shredded, 2 holed, 3 pinnate, 4 fan, 5 bract, 6 striped, 7 wood or dead) */
export const bladeKind = (species, type) => { const s = species ?? ''; return kindId(type === 7 ? 'dead' : type === 5 ? 'bract' : type === 6 ? 'calathea' : type === 3 ? (/fern/.test(s) ? 'fern' : 'frond') : type === 4 ? 'frond' : type === 1 || /banana|heliconia|ginger/.test(s) ? 'banana' : /bromeliad|pandanus|orchid/.test(s) ? 'grass' : 'aroid'); };

/* ---------------------------------------------------------------- the switch */
/** the species that are in the app, by the grove engine's name, each added once its sheet is accepted and its review and card run have passed */
export const TREES_OUT = ['oak2', 'yoshino', 'shidare'];
const KEY = 'gl.look.leaf', G = () => (globalThis.__leafReal ??= { mode: choice() }), modeOf = () => { const g = G(); return g.mode ?? (g.on ? 'new' : 'before'); };
function choice() { try { const q = new URLSearchParams(globalThis.location?.search ?? '').get('leaf'); if (q === 'new' || q === 'before' || q === 'out') return q; return globalThis.localStorage?.getItem?.(KEY) === 'before' ? 'before' : 'out'; } catch { return 'out'; } }   /* kept: 'before' only, the one value the camera card writes; the trial opens from the address alone (a 'new' left from an earlier trial opened every parked tree) */
/** read when a tree's near mesh and shader are made, so a change shows on the next load */
export const LEAF = { get mode() { return modeOf(); }, /** the leaf's surface: every tree and plant */ get on() { return modeOf() !== 'before'; }, get any() { return modeOf() !== 'before'; },
  /** the Trees switch: kept for the next open; this page keeps the trees it has (half its trees in one form and half in the other would be neither) */
  keep(v) { try { if (v === 'before') globalThis.localStorage?.setItem?.(KEY, v); else globalThis.localStorage?.removeItem?.(KEY); } catch { /* storage off */ } }, get next() { try { return globalThis.localStorage?.getItem?.(KEY) === 'before' ? 'before' : 'out'; } catch { return modeOf(); } }, has(name) { const m = modeOf(); return m === 'new' || (m === 'out' && TREES_OUT.includes(name)); },
  /* needles cut out of a conifer's cords (needle-skin.js), a switch of its own inside this one, off until its card run has measured the shimmer (?needles=cut) */
  get needles() { const g = G(); if (g.needles === undefined) { try { g.needles = new URLSearchParams(globalThis.location?.search ?? '').get('needles') === 'cut'; } catch { g.needles = false; } } return modeOf() === 'new' && !!g.needles; }, set(m) { const v = m === true || m === 1 ? 'new' : m === false || m === 0 ? 'before' : ['new', 'before'].includes(m) ? m : 'out'; G().mode = v; try { if (v === 'before') globalThis.localStorage?.setItem?.(KEY, v); else globalThis.localStorage?.removeItem?.(KEY); } catch { /* storage off */ } return v; } };

/* ---------------------------------------------------------------- the two floats of a vertex */
/** x = 4 (2 kind + back) + u, y = 2 n + v: across -1 to 1, along 0 to 1, n the leaf's own number in 64 steps. The kind, side and number are the same at every corner of a leaf, so they survive interpolation */
export const leafCode = (kind, back, u, v, rnd) => [4 * (2 * kind + (back ? 1 : 0)) + Math.max(-1, Math.min(1, u)), 2 * Math.floor((((rnd % 1) + 1) % 1) * 63.99) + Math.max(0, Math.min(1, v))];
export function decodeLeaf(TSL, xy) {
  const { floor } = TSL, k = floor(xy.x.add(2).div(4)).toVar('lfK'), n = floor(xy.y.add(0.5).div(2)).toVar('lfN');
  return { u: xy.x.sub(k.mul(4)), v: xy.y.sub(n.mul(2)), row: floor(k.div(2)), back: k.sub(floor(k.div(2)).mul(2)), rnd: n.div(63) };
}

/* ---------------------------------------------------------------- the net */
export const NET = { size: 512, coarse: 9, fine: 34, mean: 0 };
/** the net's picture (it tiles): x, y the slope of the blade between the veins, z the veins (1 on a vein), w soft blotches. Two sizes of cells, as a leaf's: coarse fields, each filled with a fine mesh */
export function netData(S = NET.size, C = NET.coarse, F = NET.fine) {
  const h = (x, y, s) => { let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 506952113); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const cells = (n, s) => { const a = new Float32Array(n * n * 2); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { a[(y * n + x) * 2] = 0.12 + 0.76 * h(x, y, s); a[(y * n + x) * 2 + 1] = 0.12 + 0.76 * h(x, y, s + 1); } return a; };
  const edge = (n, P, u, v) => { const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9; for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const X = ((i + p) % n + n) % n, Y = ((j + q) % n + n) % n, k = (Y * n + X) * 2, dx = i + p + P[k] - x, dy = j + q + P[k + 1] - y, d = dx * dx + dy * dy; if (d < a) { b = a; a = d; } else if (d < b) b = d; } return Math.sqrt(b) - Math.sqrt(a); };
  const Pc = cells(C, 3), Pf = cells(F, 11), sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const H = new Float32Array(S * S), L = new Float32Array(S * S), W = new Float32Array(S * S); let sum = 0;
  const val = (n, s, u, v) => { const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), a = sm(0, 1, x - i), b = sm(0, 1, y - j), g = (p, q) => h((p % n + n) % n, (q % n + n) % n, s); return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b; };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = (x + 0.5) / S, v = (y + 0.5) / S, wu = u + 0.012 * (val(12, 31, u, v) - 0.5), wv = v + 0.012 * (val(12, 37, u, v) - 0.5), c = edge(C, Pc, wu, wv), f = edge(F, Pf, wu, wv), k = y * S + x;
    const lc = 1 - sm(0.02, 0.13, c), lf = 1 - sm(0.03, 0.24, f); L[k] = Math.max(lc, lf * 0.5); sum += L[k]; H[k] = sm(0, 0.5, c) * 0.6 + sm(0, 0.6, f) * 0.28; W[k] = 0.5 * val(5, 41, u, v) + 0.3 * val(11, 43, u, v) + 0.2 * val(27, 47, u, v);
  }
  const out = new Uint8Array(S * S * 4), q = (x) => Math.max(0, Math.min(255, Math.round(x)));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const k = y * S + x, gx = H[y * S + (x + 1) % S] - H[y * S + (x + S - 1) % S], gy = H[((y + 1) % S) * S + x] - H[((y + S - 1) % S) * S + x]; out[k * 4] = q(127.5 + gx * 382); out[k * 4 + 1] = q(127.5 + gy * 382); out[k * 4 + 2] = q(L[k] * 255); out[k * 4 + 3] = q(W[k] * 255); }
  return { data: out, mean: sum / (S * S) };
}
let NETTEX = null;
export function netTexture(THREE) {
  if (NETTEX) return NETTEX; const N = netData(); NET.mean = N.mean;
  const t = new THREE.DataTexture(N.data, NET.size, NET.size, THREE.RGBAFormat, THREE.UnsignedByteType); t.name = 'leaf-net'; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return (NETTEX = t);
}

/* ---------------------------------------------------------------- the surface */
const TABLES = new WeakMap(), GROOVE = 3.2;
/** the kinds as one uniform array (six vec4 a kind); gain: how much of all of it shows */
export function leafTable(TSL, THREE) {
  let T = TABLES.get(TSL); if (T) return T; const rows = KIND_NAMES.flatMap((k) => { const a = LEAF_KEYS.map((q) => KINDS[k][q]); return Array.from({ length: N_ROW / 4 }, (_, i) => new THREE.Vector4(...a.slice(i * 4, i * 4 + 4))); });
  T = { u: TSL.uniformArray(rows, 'vec4'), gain: TSL.uniform(1), rows }; TABLES.set(TSL, T); return T;
}
/** o: { u, v (nodes: across -1..1, along 0..1), row, rnd, back (0 or 1), col (the leaf's colour), keep (0..1: how much of all of it this pixel takes) } */
export function leafSurface(TSL, THREE, o) {
  const { float, vec2, vec3, vec4, abs, sign, fract, floor, max, min, mix, clamp, smoothstep, dFdx, dFdy, length, dot, normalize, log2, int, step, sin, cos, If, Fn, mat3 } = TSL, T = leafTable(TSL, THREE), tex = netTexture(THREE), LUM = vec3(0.2126, 0.7152, 0.0722);
  const u = float(o.u).toVar('lfU'), v = float(o.v).toVar('lfV'), au = abs(u).toVar('lfAu'), rnd = float(o.rnd).toVar('lfR'), back = float(o.back).toVar('lfBk'), R = (i) => T.u.element(int(o.row).mul(N_ROW / 4).add(i));
  const c0 = vec3(o.col).toVar('lfC0'), A = R(1).toVar('lfA1'), ux = (o.ux ?? vec2(dFdx(u), dFdy(u))).toVar('lfUx'), vx = (o.vx ?? vec2(dFdx(v), dFdy(v))).toVar('lfVx'), dpx = dFdx(TSL.positionView).toVar('lfPx'), dpy = dFdy(TSL.positionView).toVar('lfPy');
  /* a pixel in leaf lengths, along and across: what a line must be wider than */
  const fv = length(vx).add(1e-7).toVar('lfFv'), fu = length(ux).add(1e-7).toVar('lfFu'), fp = max(fv, fu.mul(A.z)).toVar('lfFp'), near = float(1).sub(smoothstep(1 / 70, 1 / 24, fp)).mul(o.keep ?? 1).mul(T.gain).toVar('lfNear');
  /* outC the colour and the vein's share; outS the slopes across and along, the roughness, the light the vein adds */
  const e_ = R(5);
  const got = Fn(() => { const outC = vec4(c0, 0).toVar('lfOutC'), outS = vec4(0, 0, 0.72, 0).toVar('lfOutS');
  If(near.greaterThan(0.002), () => {
    const a = R(0).toVar('lfA0'), b = R(2).toVar('lfA2'), c = R(3).toVar('lfA3'), d = R(4).toVar('lfA4'), e = R(5).toVar('lfA5'), sg = sign(u.add(1e-5)).toVar('lfSg');
    /* the net and the blotches: q in leaf lengths, turned and moved by the leaf's own number, so no two leaves show the same piece */
    const an = rnd.mul(6.28), cs = cos(an).toVar('lfCs'), sn = sin(an).toVar('lfSn'), qx = u.mul(A.z).toVar('lfQx'), q = vec2(qx.mul(cs).sub(v.mul(sn)), qx.mul(sn).add(v.mul(cs))).toVar('lfQ'), lod = log2(max(fp.mul(b.x).mul(NET.size), 1e-4)).toVar('lfLod');
    const t = TSL.texture(tex, q.mul(b.x).add(rnd.mul(vec2(7.31, 3.17)))).level(max(lod, 0)).toVar('lfT'), w = TSL.texture(tex, q.mul(0.9).add(rnd.mul(vec2(2.7, 9.1)))).level(max(lod.sub(log2(b.x)), 0)).toVar('lfW'), blot = w.w.sub(0.5).toVar('lfBlot');
    /* side veins: s counts them. Leaving the midrib they climb toward the tip (slant, then curve); the two sides alternate; each wanders a little */
    const climb = a.y.mul(au).add(a.z.mul(au).mul(au)), latU = a.y.add(a.z.mul(au).mul(2)), sL = v.sub(climb).mul(a.x).add(sg.mul(0.23)).add(blot.mul(0.35)), sA = u.mul(a.x).add(0.5), s = mix(sL, sA, A.y).toVar('lfS');
    const dsu = mix(latU.mul(a.x).mul(sg).negate(), a.x, A.y).toVar('lfDsu'), dsv = mix(a.x, float(0), A.y).toVar('lfDsv'), fs = length(ux.mul(dsu).add(vx.mul(dsv))).add(1e-6).toVar('lfFs');
    /* one set of lines: half the width w0, never thinner than a pixel (its strength falls instead, so its mean, 1.55 w0, stays); gone before two lines share a pixel */
    const line = (S, f, w0) => { const dd = fract(S).sub(0.5).toVar(), ww = max(float(w0), f.mul(0.9)).toVar(), k = float(w0).div(ww).mul(float(1).sub(smoothstep(0.3, 0.7, f))).toVar(), ad = float(0.5).sub(abs(dd)); return { l: float(1).sub(smoothstep(ww.mul(0.25), ww.mul(1.3), ad)).mul(k), dd, k, w: ww, m: float(w0).mul(1.55).mul(k) }; };
    const w1 = mix(float(1).sub(au.mul(0.55)), float(1), A.y).mul(e.z.add(1)).mul(0.055).toVar('lfW1'), n2 = max(A.x, 1), hasSub = step(0.5, A.x), L1 = line(s, fs, w1), L2 = line(s.mul(n2), fs.mul(n2), 0.11), subK = a.w.mul(0.45).mul(hasSub);
    /* the midrib, thinner toward the tip */
    const mw = A.w.mul(float(1.15).sub(v.mul(0.8))).add(1e-5).toVar('lfMw'), mAA = max(mw, fu.mul(0.8)), midL = float(1).sub(smoothstep(mAA.mul(0.55), mAA.mul(1.25), au)).mul(mw.div(mAA)).mul(step(1e-4, A.w)).toVar('lfMid');
    const netF = float(1).sub(smoothstep(0.5, 3.4, lod)).mul(b.y).toVar('lfNf'), netL = t.z.sub(NET.mean).mul(netF).toVar('lfNet'), lat = L1.l.mul(a.w).toVar('lfLat'), sub = L2.l.mul(subK).toVar('lfSub');
    const lines = lat.sub(L1.m.mul(a.w)).add(sub.sub(L2.m.mul(subK))).mul(float(1).sub(midL)).toVar('lfLines'), vein = clamp(max(midL, lat).add(sub.mul(0.5)).add(t.z.mul(netF).mul(0.5)), 0, 1).toVar('lfVein');
    /* colour: veins paler and yellower by the kind's own tint, the blade a little darker beside them, blotches; every change about its mean */
    const Y = dot(c0, LUM).toVar('lfY'), pale = mix(c0.mul(1.45), vec3(0.9, 1.0, 0.55).mul(Y.mul(1.9).add(0.025)), e.y).toVar('lfPale'), k0 = clamp(lines.mul(0.85).add(netL.mul(0.75)), -0.7, 1).toVar('lfKv'), col = c0.toVar('lfCol');
    col.assign(mix(col, mix(vec3(0.62, 0.45, 0.24).mul(Y.mul(1.6).add(0.01)), pale, step(0, a.w)), max(k0, 0).add(midL.mul(0.85)).min(0.92)).div(A.w.mul(step(0, a.w)).mul(0.7).add(1)).mul(float(1).add(min(k0, 0).mul(1.1)).add(blot.mul(d.x).mul(1.6))));
    /* a leaf's own tone: a few lighter and yellower, a few bluer */
    col.mulAssign(mix(vec3(1), vec3(1.12, 1.03, 0.8), fract(rnd.mul(17.3)).sub(0.5).mul(d.x).mul(1.6)));
    col.mulAssign(float(1).add(fract(rnd.mul(5.71)).sub(0.5).mul(min(d.x, 0.32)).mul(1.5))); col.mulAssign(mix(vec3(1), vec3(0.6, 0.7, 0.62), step(0.88, fract(rnd.mul(11.9))).mul(min(d.x.mul(2.5), 1))));   /* lighter and darker neighbours; about one in eight is old and dark */
    /* the calathea's paint: dark tongues out of the midrib along every side vein, long and short in turn, on a pale silver-green, a green edge; the underside has little of it */
    If(d.w.greaterThan(0.01), () => {
      const i = floor(s), odd = i.sub(floor(i.mul(0.5)).mul(2)), reach = mix(float(0.42), float(0.74), odd).toVar('lfPr'), px = fract(s).sub(0.5).div(0.34), py = au.sub(reach.mul(0.56)).div(reach.mul(0.5)), rr = length(vec2(px, py)), aaP = max(fs.mul(3), 0.06), tongue = float(1).sub(smoothstep(float(1).sub(aaP), float(1).add(aaP), rr.add(blot.mul(0.25))));
      const edgeB = smoothstep(0.8, 0.88, au.add(blot.mul(0.06))), midB = float(1).sub(smoothstep(0.03, 0.07, au)), dark = max(max(tongue, edgeB.mul(0.8)), midB.mul(0.6)).mul(float(1).sub(back.mul(0.75))), silver = mix(c0, vec3(0.74, 1.0, 0.44).mul(Y.mul(1.75).add(0.03)), 0.78), deep = c0.mul(vec3(0.34, 0.42, 0.62));
      const paint = mix(silver.mul(float(1).sub(max(k0, 0).mul(0.7))), deep.mul(float(1).add(max(k0, 0).mul(1.4))), dark); col.assign(mix(col, paint, d.w.mul(float(1).sub(midL.mul(0.8)))));
    });
    /* the edge: a thin pale line; on some leaves it dried, from the tip in; on some, spots */
    col.assign(mix(col, pale, smoothstep(float(0.965).sub(fu), float(0.985), au).mul(step(0.02, v)).mul(e.x)));
    const dryOn = step(float(1).sub(d.z), fract(rnd.mul(7.77))), reachD = max(smoothstep(0.55, 1.05, v), smoothstep(0.72, 1.05, au).mul(0.95)).add(blot.mul(0.55)).toVar('lfRd'), dryK = smoothstep(0.62, 0.72, reachD).mul(dryOn).toVar('lfDry'), burn = smoothstep(0.54, 0.64, reachD).mul(float(1).sub(dryK)).mul(dryOn);
    col.assign(mix(mix(col, vec3(0.62, 0.38, 0.13).mul(Y.mul(1.5).add(0.03)).mul(float(1).add(netL.mul(1.2))), dryK), col.mul(vec3(1.25, 0.95, 0.45)), burn.mul(0.8)));
    const spot = smoothstep(0.235, 0.275, t.w.mul(0.45).add(w.w.mul(0.55)).sub(0.5)).mul(step(float(1).sub(d.y), fract(rnd.mul(3.33)))).toVar('lfSpot'); col.assign(mix(col, vec3(0.3, 0.17, 0.08).mul(Y.add(0.05)), spot.mul(0.8)));
    /* the underside: paler, greyer */
    const Yc = dot(col, LUM); col.assign(mix(col, mix(col, vec3(0.82, 1.06, 0.5).mul(Yc.add(0.006)), c.z.mul(float(1).sub(vein.mul(0.45)))), back)); outC.assign(vec4(max(col, 0), vein));
    /* relief, as slopes (a height over a length): veins sunk on top and raised below, the blade bulging between them, the net's small fields */
    const hK = back.mul(2).sub(1), bulge = (L) => L.dd.mul(2).mul(smoothstep(0, L.w, float(0.5).sub(abs(L.dd)))).mul(L.k), groove = (L) => { const ad = float(0.5).sub(abs(L.dd)); return smoothstep(0, L.w.mul(0.7), ad).mul(float(1).sub(smoothstep(L.w.mul(0.7), L.w.mul(1.9), ad))).mul(sign(L.dd)).mul(L.k); };
    const across = bulge(L1).mul(b.w).mul(0.16).add(groove(L1).mul(b.z).mul(0.35 * GROOVE / 3).mul(a.w)).add(bulge(L2).mul(b.w).mul(0.1).mul(hasSub)).mul(hK).toVar('lfAcross'), sdir = vec2(dsu.div(A.z), dsv).toVar('lfSd');
    const nt = t.xy.sub(0.5).mul(2).mul(netF).mul(b.z).mul(0.5).mul(hK.negate()).toVar('lfNg'), ng = vec2(nt.x.mul(cs).add(nt.y.mul(sn)), nt.y.mul(cs).sub(nt.x.mul(sn))), sl = across.mul(sdir.div(max(length(sdir), 1e-4)));
    const midG = smoothstep(0, mw, au).mul(float(1).sub(smoothstep(mw, mw.mul(2.4), au))).mul(sg).mul(b.z).mul(0.7).mul(hK.negate()).mul(step(1e-4, A.w)).mul(float(1).sub(smoothstep(0.3, 1, fu.div(mw))));
    outS.assign(vec4(sl.x.add(ng.x).add(midG), sl.y.add(ng.y), clamp(mix(c.x, c.y, back).add(vein.mul(0.1)).add(blot.mul(0.16)).add(dryK.add(spot).mul(0.35)), 0.12, 1), c.w.mul(clamp(lines.add(netL), -0.5, 1)).sub(midL.mul(0.45)).sub(dryK.mul(0.3)).sub(spot.mul(0.5))));
  });
  return mat3(outC.xyz, outS.xyz, vec3(outC.w, outS.w, e_.w)); })().toVar('lfOut'), gC = got.element(0), gS = got.element(1), gV = got.element(2);   /* the colour; the slopes and the roughness; the vein's share and its light */
  const slope = (o.tilt ? gS.xy.mul(near).add(o.tilt) : gS.xy.mul(near)).toVar('lfSlope');   /* tilt: a leaf that lies on a shared card (leaf-spray.js) leans its own way at any distance */
  return {
    near, vein: gV.x.mul(near), col: mix(c0, gC, near).toVar('lfColour'),
    /** the roughness: the kind's wax near, the host's own value far */
    rough: (r0 = 0.72) => { const f = float(1).sub(abs(dot(normalize(TSL.normalViewGeometry), TSL.positionViewDirection))).toVar('lfGr'); return mix(float(r0), mix(gS.z, max(gS.z, 0.7), f.mul(f)), near); },   /* satin at a skimming view: a wax that sharp flashes white against the sun */
    /** the light through the leaf: richer and yellower than its face, brighter or darker along the veins by the kind; a midrib is thick and dark */
    through: (c) => { const x = vec3(c), y = dot(x, LUM); return mix(x, max(mix(vec3(y), x, 1.25), 0).mul(mix(vec3(1), vec3(1.1, 1.06, 0.6), clamp(gV.z.sub(1).mul(2), 0, 1))).mul(gV.z), near).mul(max(float(1).add(gV.y.mul(near)), 0.1)).mul(mix(vec3(1), mix(vec3(0.62, 0.68, 0.7), vec3(1.42, 1.3, 1.0), fract(rnd.mul(9.17))), near)); },   /* young thin leaves glow, old ones hold the light back: about 1 on the mean */
    /** a view-space normal bent by the relief: the leaf's own two directions are read from the screen, so a leaf needs no tangents */
    normalView: (n0) => {
      const N = normalize(n0).toVar('lfN0'), k = sign(ux.x.mul(vx.y).sub(ux.y.mul(vx.x))), Pu = dpx.mul(vx.y).sub(dpy.mul(vx.x)).mul(k), Pv = dpy.mul(ux.x).sub(dpx.mul(ux.y)).mul(k);
      const g = Pu.div(max(length(Pu), 1e-9)).mul(slope.x).add(Pv.div(max(length(Pv), 1e-9)).mul(slope.y)).toVar('lfG'), l = length(g); return normalize(N.sub(g.mul(min(float(1), float(0.8).div(max(l, 1e-4))))));
    },
  };
}
/** a carpet's grass blade (carpet-members.js tuftMember): its colour, sheen and relief on the material it already has. side -1..1, along 0..1, rnd its number, blade 0 for a seed head */
export function leafBlade({ THREE, TSL, mat, side, along, rnd, blade, kind = 'grass' }) {
  const LS = leafSurface(TSL, THREE, { u: side, v: along, row: TSL.float(kindId(kind)), rnd, back: TSL.select(TSL.frontFacing, 0, 1), col: mat.colorNode, keep: blade });
  mat.colorNode = LS.col; mat.roughnessNode = LS.rough(mat.roughnessNode ?? mat.roughness); mat.normalNode = LS.normalView(mat.normalNode ?? TSL.normalView); return LS;
}
