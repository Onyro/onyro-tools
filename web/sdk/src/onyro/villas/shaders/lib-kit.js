// Building blocks for the material library: one coordinate frame in metres, a pixel footprint so every pattern is
// filtered (no moire at any distance), layouts with per-element ids (grids, bonds, herringbone), noise, veins, wood grain,
// aggregate. Every function returns TSL nodes; nothing here allocates per frame.
export function makeKit(THREE, TSL, { map = 'uv' } = {}) {
  const { attribute, vec2, vec3, vec4, float, fract, floor, abs, min, max, mix, smoothstep, step, length, sin, cos, pow, clamp, fwidth,
    mx_noise_float, mx_fractal_noise_float, mx_worley_noise_float, modelWorldMatrixInverse, positionWorld, normalWorldGeometry } = TSL;
  const F = x => (typeof x === 'number' ? float(x) : x);
  // coordinates: the face-aligned `uvm` (metres) of merged villa meshes, or a box map in object space (kit instances, props)
  let uv;
  if (map === 'uv') uv = attribute('uvm', 'vec2');
  else {
    const p = modelWorldMatrixInverse.mul(vec4(positionWorld, 1)).xyz, n = modelWorldMatrixInverse.mul(vec4(normalWorldGeometry, 0)).xyz.abs();
    uv = n.y.greaterThan(max(n.x, n.z)).select(vec2(p.x, p.z.negate()), n.x.greaterThan(n.z).select(vec2(p.z, p.y), vec2(p.x, p.y)));
  }
  const fp = max(length(fwidth(uv)), 1e-5);                 // metres per pixel at this fragment
  const hash = (a, b) => fract(sin(F(a).mul(127.1).add(F(b).mul(311.7))).mul(43758.5453));
  const hash3 = (a, b) => vec3(hash(a, b), hash(F(a).add(17.3), b), hash(a, F(b).add(41.9)));
  const n3 = (p) => mx_noise_float(p);                       // about -1..1
  const fbm = (p, oct = 4) => mx_fractal_noise_float(p, oct, 2.0, 0.5, 1.0); // about -1..1
  const u01 = x => x.mul(0.5).add(0.5);
  // coverage of a feature line: d = distance to the line centre (m), w = half width (m); 1 inside the field, 0 on the line
  const field = (d, w) => smoothstep(F(w).sub(fp), F(w).add(fp), d);
  // how visible a feature of size s is at this footprint (1 near, 0 when it is under a pixel)
  const vis = s => float(1).sub(smoothstep(F(s).mul(0.3), F(s).mul(0.8), fp));
  const rot = (p, deg) => { const a = F(deg).mul(Math.PI / 180), c = cos(a), s = sin(a); return vec2(p.x.mul(c).sub(p.y.mul(s)), p.x.mul(s).add(p.y.mul(c))); };
  // rectangular units in courses: bond 0 = stack, 0.5 = half bond, 0.333 = third bond; jitter shifts each course randomly
  function grid(w, h, bond = 0.5, jitter = 0, p = uv) {
    w = F(w); h = F(h);
    const row = floor(p.y.div(h)), off = fract(row.mul(F(bond))).mul(w).add(hash(row, 9.1).mul(F(jitter)).mul(w));
    const x = p.x.add(off), col = floor(x.div(w)), lx = x.sub(col.mul(w)), ly = p.y.sub(row.mul(h));
    return { col, row, local: vec2(lx, ly), size: vec2(w, h), d: min(min(lx, w.sub(lx)), min(ly, h.sub(ly))), id: hash(col, row) };
  }
  // planks of random length in courses (floors, decking, cladding): length between lmin and lmax
  function planks(w, lmin, lmax, p = uv) {
    w = F(w); const row = floor(p.y.div(w)), L = F(lmin).add(hash(row, 3.3).mul(F(lmax).sub(F(lmin)))), off = hash(row, 7.7).mul(L);
    const x = p.x.add(off), col = floor(x.div(L)), lx = x.sub(col.mul(L)), ly = p.y.sub(row.mul(w));
    return { col, row, local: vec2(lx, ly), size: vec2(L, w), d: min(min(lx, L.sub(lx)), min(ly, w.sub(ly))), id: hash(col.add(row.mul(31)), row) };
  }
  // herringbone of planks n x 1 (width W), laid at `angle`; n may be a uniform (a floor's length / width knob); nMax then sets how many neighbours are searched (the largest n it can draw)
  function herringbone(W, n, angle = 45, p = uv, nMax = n) {
    W = F(W); const q = rot(p, angle).div(W), i0 = floor(q.x.add(q.y).mul(0.5)), j0 = floor(q.x.sub(q.y).div(typeof n === 'number' ? 2 * n : F(n).mul(2)));
    let lx = float(0), ly = float(0), cid = float(0), o = float(0);
    const dis = []; for (let d = -Math.ceil(nMax / 2); d <= 0; d++) dis.push(d);
    for (const di of dis) for (const dj of [0, 1]) {
      const i = i0.add(di), j = j0.add(dj), r = q.sub(vec2(i.add(j.mul(n)), i.sub(j.mul(n))));
      const inH = step(0, r.x).mul(step(r.x, n)).mul(step(0, r.y)).mul(step(r.y, 1)), inV = step(0, r.x).mul(step(r.x, 1)).mul(step(1, r.y)).mul(step(r.y, typeof n === 'number' ? 1 + n : F(n).add(1)));
      lx = mix(lx, r.x, inH); ly = mix(ly, r.y, inH); cid = mix(cid, hash(i, j), inH); o = mix(o, float(0), inH);
      lx = mix(lx, r.y.sub(1), inV); ly = mix(ly, r.x, inV); cid = mix(cid, hash(i.add(0.5), j), inV); o = mix(o, float(1), inV);
    }
    return { local: vec2(lx, ly).mul(W), size: vec2(W.mul(n), W), d: min(min(lx, F(n).sub(lx)), min(ly, float(1).sub(ly))).mul(W), id: cid, orient: o };
  }
  /*
 * every floor layout in one function, picked by a uniform (uniform control flow, so a
 * floor pays for its own layout only and every floor preset is one program). o: { w width, l length (framed panels: the panel), layout, lmin, lmax (random lengths), bond (running bond offset), n (slats a basketweave tile) }
 * layout 0 random lengths, 1 running bond of fixed length, 2 herringbone, 3 chevron (point de Hongrie: the ends cut on the column line), 4 basketweave / square tiles, 5 framed panels (a mitred border, the centre on the diagonal)
 * returns vec4(local along the board, local across it, distance to the nearest board edge, board id), all in metres
 */
  function parquet(o, p = uv) {
    const { Fn, If } = TSL, W = F(o.w), L = F(o.l), lay = F(o.layout), A = 0.70710678;
    return Fn(() => {
      const out = vec4(0, 0, 1, 0).toVar('pqOut'), is = (k) => abs(lay.sub(k)).lessThan(0.5);
      If(is(0), () => { const g = planks(W, o.lmin, o.lmax, p); out.assign(vec4(g.local, g.d, g.id)); });
      If(is(1), () => { const g = grid(L, W, o.bond, 0, p); out.assign(vec4(g.local, g.d, g.id)); });
      If(is(2), () => { const n = clamp(L.div(W), 2, 8), g = herringbone(W, n, 45, p, 8); out.assign(vec4(g.local, g.d, g.id)); });
      If(is(3), () => {
        const cw = L.mul(A), col = floor(p.x.div(cw)), xl = p.x.sub(col.mul(cw)), s = step(0.25, fract(col.mul(0.5))).mul(2).sub(1);
        const t = p.y.add(s.mul(xl)).mul(A), row = floor(t.div(W)), ly = t.sub(row.mul(W));
        out.assign(vec4(xl.div(A), ly, min(min(ly, W.sub(ly)), min(xl, cw.sub(xl))), hash(col, row)));
      });
      If(is(4), () => {
        const S = W.mul(F(o.n)), ti = floor(p.x.div(S)), tj = floor(p.y.div(S)), u = p.x.sub(ti.mul(S)), v = p.y.sub(tj.mul(S)), alt = step(0.25, fract(ti.add(tj).mul(0.5)));
        const along = mix(u, v, alt), across = mix(v, u, alt), k = floor(across.div(W)), ly = across.sub(k.mul(W));
        out.assign(vec4(along, ly, min(min(ly, W.sub(ly)), min(along, S.sub(along))), hash(ti.mul(7.1).add(tj.mul(13.7)), k.add(alt.mul(3)))));
      });
      If(is(5), () => {
        const S = L, ti = floor(p.x.div(S)), tj = floor(p.y.div(S)), u = p.x.sub(ti.mul(S)), v = p.y.sub(tj.mul(S)), eu = min(u, S.sub(u)), ev = min(v, S.sub(v)), e = min(eu, ev);
        const hz = step(ev, eu), side = hz.mul(2).add(step(S.mul(0.5), mix(u, v, hz))), tid = ti.add(tj.mul(31));
        const bd = vec4(mix(v, u, hz), e, min(min(e, W.sub(e)), abs(eu.sub(ev)).mul(A)), hash(tid, side.add(100)));
        const q = rot(vec2(u, v).sub(S.mul(0.5)), 45), row = floor(q.y.div(W)), ly = q.y.sub(row.mul(W));
        const inner = vec4(q.x, ly, min(min(ly, W.sub(ly)), e.sub(W)), hash(tid, row));
        out.assign(mix(inner, bd, step(e, W)));
      });
      return out;
    })();
  }
  // marble / stone veining on coordinates p (metres): returns { vein (0..1, 1 on a vein), cloud (0..1) }
  function veins(p, scale, angle, warp, width, seed = 0) {
    const q0 = rot(p, angle).div(F(scale)), sd = F(seed), q = vec2(q0.x.mul(0.38), q0.y);
    const w = vec2(fbm(vec3(q.mul(0.6), sd), 4), fbm(vec3(q.mul(0.6), sd.add(7.3)), 4)).mul(F(warp));
    const qw = q.add(w), n1 = fbm(vec3(qw, sd.add(2.1)), 5), n2 = fbm(vec3(qw.mul(2.7), sd.add(5.4)), 4), n3b = fbm(vec3(qw.mul(6.5), sd.add(8.8)), 3);
    const aw = fp.div(F(scale)).mul(1.4), W = F(width);
    const main = float(1).sub(smoothstep(0, max(W, aw), abs(n1))), halo = float(1).sub(smoothstep(0, W.mul(8), abs(n1)));
    const fine = float(1).sub(smoothstep(0, max(W.mul(0.35), aw), abs(n2))).mul(u01(fbm(vec3(qw.mul(0.9), sd.add(9.0)), 2)).mul(1.3));
    const hair = float(1).sub(smoothstep(0, max(W.mul(0.15), aw), abs(n3b))).mul(0.5).mul(vis(F(scale).mul(0.01)));
    return { vein: clamp(main.add(fine.mul(0.6)), 0, 1), main, fine: clamp(fine.add(hair), 0, 1), halo, cloud: u01(fbm(vec3(q0.mul(0.7), sd.add(3.3)), 5)) };
  }
  // flat-sawn wood figure inside a board: local.x along the grain, local.y across (m); ringW ring spacing (m)
  function wood(local, size, id, ringW, figure = 1, rift = 0) {
    const a = local.x, c = local.y, sd = id.mul(91.7); kit.grain = vec3(a.div(8), c, sd);   /* the board's own frame, for the close detail (villa-close.js) */
    const pith = size.y.mul(hash(id, 2.2).mul(1.6).sub(0.3)), depth = F(0.05 + rift * 0.4).add(hash(id, 4.4).mul(0.12)).add(a.mul(hash(id, 6.1).sub(0.5).mul(0.07)));
    const wob = n3(vec3(a.mul(0.35), c.mul(2.0), sd)).mul(0.006).add(n3(vec3(a.mul(0.07), sd, 1.0)).mul(0.02)).mul(F(figure));
    const r = length(vec2(c.sub(pith).add(wob), depth.add(n3(vec3(a.mul(0.12), sd, 3.0)).mul(0.015))));
    /*
 * the latewood is BOX-FILTERED over the pixel's footprint in ring units (fwidth of r / ringW, the true screen step,
 * so the cathedral arches where the rings spread out stay crisp while the packed rings between them average to their mean 0.25 instead of fading to 0, which lightened the far boards and
 * took their figure). Antiderivative of smoothstep(0.55, 0.95, fract(x)): floor(x) x 0.25 + 0.4 (u^3 - u^4 / 2) + max(fract(x) - 0.95, 0), u = clamp((fract(x) - 0.55) / 0.4).
 * The pores fade to their mean (0.08) by the footprint ACROSS the board (fwidth of local.y): boards running away from the camera keep them longer
 */
    const rx = r.div(F(ringW)).toVar(), rw = clamp(fwidth(rx), 0.002, 4).toVar(), ring = fract(rx);
    const RI = (x) => { const f = fract(x), u = clamp(f.sub(0.55).div(0.4), 0, 1); return floor(x).mul(0.25).add(u.mul(u).mul(u).mul(float(0.4).sub(u.mul(0.2)))).add(max(f.sub(0.95), 0)); };
    const late = RI(rx.add(rw.mul(0.5))).sub(RI(rx.sub(rw.mul(0.5)))).div(rw).toVar();
    const pa = clamp(fwidth(c), 0, 0.05);
    const pores = mix(float(0.08), smoothstep(0.55, 0.9, u01(n3(vec3(a.mul(2.5), c.mul(160.0), sd)))), float(1).sub(smoothstep(0.0012, 0.004, pa)));
    return { late, pores, ring, ringVis: float(1).sub(smoothstep(0.4, 1.2, rw)), streak: u01(fbm(vec3(a.mul(0.6), c.mul(12.0), sd.add(5)), 3)) };
  }
  // aggregate / chips: cell noise; returns { chip (0..1 coverage), id (per chip), edge }
  function chips(p, size, cover, seed = 0) {
    const q = vec3(p.div(F(size)), F(seed)), d = mx_worley_noise_float(q), id = hash(floor(q.x.add(n3(q.mul(0.5)))), floor(q.y));
    const r = F(cover), aa = fp.div(F(size)).mul(1.5);
    return { chip: float(1).sub(smoothstep(r.sub(aa), r.add(aa), d)).mul(vis(F(size).mul(0.5))), id, d };
  }
  const kit = { T: TSL, grain: null, uv, fp, F, hash, hash3, n3, fbm, u01, field, vis, rot, grid, planks, herringbone, parquet, veins, wood, chips };
  return kit;
}
// linear albedo from an sRGB hex (materials keep physically plausible base colours)
export const lin = hex => { const n = parseInt(hex.replace('#', ''), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255].map(c => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)); };
