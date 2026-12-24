// vein-tree.js: THE VEIN TREE. Veins that BRANCH, in a part's own coordinates: a few trunks leave the foot, fork again and again towards the rim, each fork thinner than its stem, and fine links join neighbours into cells. Where two meet they MERGE (a smooth union, MERGE of a vein's width), swelling at the fork like mycelium or a river mouth; nothing simply crosses. One field gives everything a shader wants from it: the vein (for colour), its round height as a slope (for relief) and how far the web between is from any vein (for the light through it). materials/blocks/veins.js is the other one: a Voronoi network in space, for a body with no length of its own; use that there and this on a petal, a leaf, a cup, a fin. HOW: a binary tree laid out by arithmetic, no texture and no baked data. Level g of LEVELS holds trunks x 2^g branches; a branch slides from its stem's place to its own along its level, so a pixel looks at four branches and the links in one gap, whatever the size of the tree. Sharp at any distance; `px` (the pixel, in u) softens the edges, and the caller fades it out once a gap is under a few pixels (`gap`, in u). VEIN_SCHEMA, veinUniforms(TSL, K) -> { U, set } veinTreeAt(k, u, v, seed) the JS twin: { vein, sx, sy, web, gap } veinTree(TSL, { U, u, v, seed, px, trunks, thick, links }) inside a Fn, named values any shader may read (names of attrs/registry.js): veinmask 1 on a vein, veinRound its round height 0..1, veinWeb 0 at a vein.. 1 in the middle of a cell, skinthick 1 on a vein.. 0.15 in the thinnest web, veinSize 1 a trunk.. 0.06 the last twig, curveu how far along the part; and slope (vec2, across and along, -1..1), gap (in u), light 0..1 (by veinLight in the web or in the vein). No colour in it: the caller brings its own wrap 1: u runs round a disc and closes on itself (0 a petal). u 0..1 across the part, v 0..1 from its foot to its rim, seed any number of the part's own (0..1 is fine)
const LEVELS = 4, AT = [0, 0.22, 0.45, 0.7, 1.02], THICK = 0.036, THIN = 0.66, MERGE = 0.45;
const num = (def, min, max, desc, plain) => ({ type: 'number', default: def, min, max, desc, plain, live: true, group: 'colour' });
export const VEIN_SCHEMA = {
  veinAmount: num(1, 0, 1, 'veins branching from the foot of a part to its rim (0 none)', 'veins'),
  veinTrunks: num(4, 1, 16, 'how many trunks leave the foot; each forks three times on its way', 'vein branching'),
  veinThick: num(1, 0.3, 2.5, 'how thick the veins are', 'vein thickness'),
  veinLinks: num(0.7, 0, 1, 'fine cross links that join the veins into cells', 'vein links'),
  veinRelief: num(1, 0, 2, 'how far the veins stand out of the web', 'vein relief'),
  veinNet: num(0.6, 0, 1, 'the finest net between the branches, almost lost', 'fine net'),
  veinGlow: num(1, 0, 3, 'the light of the veins and the web', 'vein glow'),
  veinLight: num(0, 0, 1, 'where the light is: 0 through the thin web between dark veins, 1 in the veins themselves with dark between', 'light in web or vein'),
};
export const VEIN_KEYS = Object.keys(VEIN_SCHEMA);
const held = (k, v) => { const d = VEIN_SCHEMA[k], x = +v; return v === undefined || v === null || v === '' || !Number.isFinite(x) ? d.default : Math.min(d.max, Math.max(d.min, x)); };
export function veinUniforms(TSL, K = {}) { const U = Object.fromEntries(VEIN_KEYS.map((k) => [k, TSL.uniform(held(k, K[k]))])); return { U, set(k = {}) { for (const n of VEIN_KEYS) if (k[n] !== undefined) U[n].value = held(n, k[n]); } }; }

// ------------------------------------------------------------------------------------------------ the JS twin
const fr = (x) => x - Math.floor(x), ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mx = (a, b, t) => a + (b - a) * t;
const hash = (a, b, s) => { let x = fr(a * 0.1031), y = fr(b * 0.103), z = fr((s * 91.7 + 3.1) * 0.0973); const d = x * (y + 33.33) + y * (z + 33.33) + z * (x + 33.33); x += d; y += d; z += d; return fr((x + y) * z); };
export function veinTreeAt(k, u0, v0, seed = 0) {
  const K = Object.fromEntries(VEIN_KEYS.map((n) => [n, held(n, k?.[n])])), N0 = Math.round(K.veinTrunks), v = Math.min(0.9999, Math.max(0, v0));
  const u = u0 + 0.022 * Math.sin(v * 7 + seed * 40) + 0.008 * Math.sin(v * 19 + u0 * 13 + seed * 11);
  let g = 0; while (g < LEVELS - 1 && v >= AT[g + 1]) g++;
  const n = N0 * 2 ** g, loc = (v - AT[g]) / (AT[g + 1] - AT[g]), i0 = Math.floor(u * n), T = THICK * K.veinThick * THIN ** g / Math.sqrt(N0 / 4), Tc = T * THIN ** loc, kap = MERGE * Tc, X = (i, l) => (i + 0.5 + (hash(i, l * 7 + 1, seed) - 0.5) * 0.78) / (N0 * 2 ** l);
  let S = 1e-30, gx = 0, gy = 0, xL = -1e3, xR = 1e3, iL = 0; const add = (e, w, a, b) => { const q = w * Math.exp(-Math.min(60, Math.max(-20, e / kap))); S += q; gx += q * a; gy += q * b; };
  for (let c = -1; c <= 2; c++) {   /* both children of this stem and one of each neighbour's */
    const i = Math.floor(i0 / 2) * 2 + c, p = Math.floor(i / 2), a = g ? X(p, g - 1) : X(i, 0), b = X(i, g), s = ss(hash(p, g * 7 + 3, seed) * 0.5, 1, loc), x = mx(a, b, s), r = mx(0.3 + 1.35 * hash(p, (g - 1) * 7 + 5, seed), 0.3 + 1.35 * hash(i, g * 7 + 5, seed), s), d = u - x, sg = Math.min(1, Math.max(-1, d / (Tc * 0.5)));
    add(Math.abs(d) - T * mx(1, THIN, s) * r, g && (c === 0 || c === 1) ? mx(0.5, 1, s) : 1, sg, -sg * (b - a) * 2);   /* two children still in one stem count as one, so a stem does not jump in width where a level begins */
    if (d >= 0 && x >= xL) { xL = x; iL = i; } if (d < 0 && x < xR) xR = x;
  }
  const gap = Math.max(1e-4, xR - xL), f = Math.min(1, Math.max(0, (u - xL) / gap)), rows = n * 0.62, hk = hash(iL, g * 7 + 4, seed) - 0.5, q = v * rows + hash(iL, g * 7 + 2, seed) + ((f - 0.5) * 0.7 + 2.4 * (f - 0.5) ** 3) * (hk * 3 + Math.sign(hk) * 1.6) + f * (1 - f) * (hash(iL, g * 7 + 6, seed) - 0.5) * 3, row = Math.floor(q), dq = q - row - 0.5 - (hash(row, iL + g * 7, seed) - 0.5) * 0.4;
  const alive = hash(iL * 3.1 + row, g * 7 + 9, seed) < K.veinLinks ? ss(0, 0.14, loc) * ss(1, 0.86, loc) * ss(0.25 / n, 0.6 / n, gap) : 0, side = Math.abs(q - row - 0.5) * 2;
  add((Math.abs(dq) + 0.6 * side ** 4) / rows - T * 0.26, alive, 0, Math.min(1, Math.max(-1, dq / rows / (Tc * 0.3))));
  const sd = -kap * Math.log(S), rr = Math.min(1, Math.max(0, 1 + sd / Tc)), inside = sd < 0 ? 1 : 0, reach = 0.5 / (N0 * 2 ** (g + loc));
  return { vein: inside, round: inside * (1 - rr * rr), sx: inside * rr * gx / S, sy: inside * rr * gy / S, web: ss(0, reach, sd), gap: 1 / n, size: 0.5 ** (g + loc), skinthick: mx(0.15, 1, 1 - ss(0, reach, sd)) };
}

// ------------------------------------------------------------------------------------------------ the TSL (the same lines; call it inside a Fn, outside or inside a branch: it holds no derivative and no read)
let HASH = null; const CORES = {};   /* one hash function in the shader, called with the seed: no uniform inside, so it may carry a layout */
export function veinTree(TSL, o) {
  HASH ??= TSL.Fn(([a, b, c]) => { const p = TSL.fract(TSL.vec3(a.mul(0.1031), b.mul(0.103), c)).toVar(); p.addAssign(p.x.mul(p.y.add(33.33)).add(p.y.mul(p.z.add(33.33))).add(p.z.mul(p.x.add(33.33)))); return TSL.fract(p.x.add(p.y).mul(p.z)); }).setLayout({ name: 'veinHash', type: 'float', inputs: [{ name: 'a', type: 'float' }, { name: 'b', type: 'float' }, { name: 'c', type: 'float' }] });
  const { float, vec3, floor, fract, sin, mix, smoothstep, abs, max, min, sqrt, select, step, pow, clamp } = TSL, one = (x) => float(1).sub(x);
  /* one function in the shader, so a second, finer tree costs its run and not its size; uniforms come in as arguments */
  const netted = o.links !== 0, CORE = CORES[netted] ??= TSL.Fn(([u0, v1, seed, px, trunks, thick, links, wrap]) => {
  const hs = seed.mul(91.7).add(3.1).mul(0.0973).toVar(), hash = (a, b) => HASH(float(a), float(b), hs);
  const N0 = floor(trunks.add(0.5)).toVar(), v = clamp(v1, 0, 0.9999).toVar(), u = u0.add(sin(v.mul(7).add(seed.mul(40))).mul(0.022)).add(sin(v.mul(19).add(u0.mul(mix(float(13), float(Math.PI * 4), wrap))).add(seed.mul(11))).mul(0.008)).toVar();
  const g = step(AT[1], v).add(step(AT[2], v)).add(step(AT[3], v)).toVar(), a0 = select(g.lessThan(0.5), float(AT[0]), select(g.lessThan(1.5), float(AT[1]), select(g.lessThan(2.5), float(AT[2]), float(AT[3])))).toVar(), a1 = select(g.lessThan(0.5), float(AT[1]), select(g.lessThan(1.5), float(AT[2]), select(g.lessThan(2.5), float(AT[3]), float(AT[4]))));
  const id = (i, m) => i.sub(floor(i.div(m)).mul(m).mul(wrap));   /* round a disc the last branch is the neighbour of the first */
  const two = floor(TSL.exp2(g).add(0.5)).toVar(), n = N0.mul(two).toVar(), loc = v.sub(a0).div(a1.sub(a0)).toVar(), i0 = floor(u.mul(n)).toVar(), T = thick.mul(THICK).mul(pow(float(THIN), g)).div(sqrt(N0.mul(0.25))).toVar(), g7 = g.mul(7).toVar(), root = one(step(0.5, g)).toVar();
  const Tc = T.mul(pow(float(THIN), loc)).toVar(), kap = Tc.mul(MERGE).toVar(), S = float(1e-30).toVar(), G = TSL.vec2(0).toVar(), xL = float(-1e3).toVar(), xR = float(1e3).toVar(), iL = float(0).toVar(), add = (e, w, a, b) => { const q = TSL.exp(clamp(e.div(kap), -20, 60).negate()).mul(w).toVar(); S.addAssign(q); G.addAssign(TSL.vec2(a, b).mul(q)); };
  const e0 = floor(i0.mul(0.5)).mul(2).sub(1).toVar();
  TSL.Loop({ start: TSL.int(0), end: TSL.int(4), type: 'int', condition: '<', name: 'vtI' }, ({ vtI: k }) => {
    const i = e0.add(float(k)).toVar(), p = floor(i.mul(0.5)).toVar(), wi = id(i, n).toVar(), wp = id(p, n.mul(0.5)).toVar(), b = i.add(0.5).add(hash(wi, g7.add(1)).sub(0.5).mul(0.78)).div(n).toVar(), a = mix(p.add(0.5).add(hash(wp, g7.sub(6)).sub(0.5).mul(0.78)).div(n.mul(0.5)), b, root).toVar();
    const s = smoothstep(hash(wp, g7.add(3)).mul(0.5), 1, loc).toVar(), x = mix(a, b, s).toVar(), t = T.mul(mix(1, THIN, s)).mul(mix(hash(wp, g7.sub(2)), hash(wi, g7.add(5)), s).mul(1.35).add(0.3)), d = u.sub(x).toVar(), sg = clamp(d.div(Tc.mul(0.5)), -1, 1).toVar(), left = d.greaterThanEqual(0).and(x.greaterThanEqual(xL)).toVar();
    add(abs(d).sub(t), mix(mix(0.5, 1, s), 1, max(root, step(1.1, abs(float(k).sub(1.5))))), sg, sg.mul(b.sub(a)).mul(-2));
    iL.assign(select(left, wi, iL)); xL.assign(select(left, x, xL)); xR.assign(select(d.lessThan(0), min(xR, x), xR));
  });
  if (netted) {   /* links: 0 as a plain number leaves the cross links out of the shader */
  const gap = max(xR.sub(xL), 1e-4).toVar(), f = clamp(u.sub(xL).div(gap), 0, 1).toVar(), rows = n.mul(0.62).toVar(), hk = hash(iL, g7.add(4)).sub(0.5).toVar(), fc = f.sub(0.5).toVar(), q = v.mul(rows).add(hash(iL, g7.add(2))).add(fc.mul(0.7).add(fc.mul(fc).mul(fc).mul(2.4)).mul(hk.mul(3).add(TSL.sign(hk).mul(1.6)))).add(f.mul(one(f)).mul(hash(iL, g7.add(6)).sub(0.5)).mul(3)).toVar(), row = floor(q).toVar(), fq = q.sub(row).sub(0.5).toVar(), dq = fq.sub(hash(row, iL.add(g7)).sub(0.5).mul(0.4)).toVar();
  const alive = one(step(links, hash(iL.mul(3.1).add(row), g7.add(9)))).mul(smoothstep(0, 0.14, loc)).mul(one(smoothstep(0.86, 1, loc))).mul(smoothstep(float(0.25).div(n), float(0.6).div(n), gap)), edge = fq.mul(fq).mul(4).toVar();
  add(abs(dq).add(edge.mul(edge).mul(0.6)).div(rows).sub(T.mul(0.26)), alive, float(0), clamp(dq.div(rows).div(Tc.mul(0.3)), -1, 1));
  }
  const sd = kap.mul(TSL.log(S)).negate().toVar(), rr = clamp(sd.div(Tc).add(1), 0, 1).toVar(), w = max(px, Tc.mul(0.04)).toVar(), vein = one(smoothstep(w.negate(), w, sd)).toVar(), round = one(rr.mul(rr)).mul(vein).toVar(), sx = G.x.div(S).mul(rr).mul(vein).toVar(), sy = G.y.div(S).mul(rr).mul(vein).toVar(), web = smoothstep(0, float(0.5).div(N0.mul(TSL.exp2(g.add(loc)))), sd).toVar();
  return TSL.mat3(vec3(vein, round, web), vec3(sx, sy, float(1).div(n)), vec3(TSL.exp2(g.add(loc).negate()), mix(1, 0.15, web), v));
  }).setLayout({ name: netted ? 'veinTreeCore' : 'veinTreeBare', type: 'mat3', inputs: ['u0', 'v1', 'seed', 'px', 'trunks', 'thick', 'links', 'wrap'].map((name) => ({ name, type: 'float' })) });
  const U = o.U, m = CORE(float(o.u), float(o.v), float(o.seed ?? 0), float(o.px ?? 0.0005), float(o.trunks ?? U.veinTrunks), float(o.thick ?? U.veinThick), float(o.links ?? U.veinLinks), float(o.wrap ?? 0)).toVar(), A = m.element(0), B = m.element(1), D = m.element(2);
  return { veinmask: A.x, veinRound: A.y, veinWeb: A.z, slope: B.xy, gap: B.z, veinSize: D.x, skinthick: D.y, curveu: D.z, light: U ? mix(A.z.mul(A.z).mul(one(A.x)), A.y.mul(A.y).mul(A.x), U.veinLight) : null };
}
/** a slope given across a part (x) and along it (y) as a tilt of the view-space normal: q = the part's own coordinates; call it outside any branch (it takes screen derivatives) */
export function ribTilt(TSL, q, T) {
  const { cross, dot, length, max, dFdx, dFdy } = TSL, P = TSL.positionView, N = TSL.normalize(TSL.normalViewGeometry), X = dFdx(P), Y = dFdy(P), r1 = cross(Y, N), r2 = cross(N, X), sg = TSL.sign(dot(X, r1)), gu = r1.mul(dFdx(q.x)).add(r2.mul(dFdy(q.x))).mul(sg), gv = r1.mul(dFdx(q.y)).add(r2.mul(dFdy(q.y))).mul(sg);
  return gu.div(max(length(gu), 1e-9)).mul(T.x).add(gv.div(max(length(gv), 1e-9)).mul(T.y));
}
