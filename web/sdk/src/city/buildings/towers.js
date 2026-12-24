// towers.js: skyscrapers. A tower is a base (the grammar's own podium), a shaft in one or more stages and a crown.
// Plans are functions of height (rectangle, chamfer, rounded, circle, rounded triangle, Y, eight-point star, cross),
// so a stage can taper, twist, bulge or set back. Glass towers are faceted curtain-wall bands drawn by one shader kind
// (glass 11: mullions, spandrels, plant floors, tint, rooms behind, lit floors at night); stone towers stack the
// grammar's own volumes so their windows are real. Real types are archetypes (Dubai spiral setbacks, New York Deco,
// Shanghai twist, London diagrid, Hong Kong prism, Chicago bundled tubes, twin towers, pencil towers, Hong Kong estates),
// not copies of named buildings. Everything is numbers and hashes: no models, no textures.
import { glassPack, woodPack, W_, G_, M_ } from './building.js';
import { lathe, filletPoly, insetPoly, MK, G2, M2 } from './scifi.js';

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp = (a, b, t) => add(a, mul(sub(b, a), t));
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const area2 = p => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const UP = [0, 1, 0];
const uvAuto = (p, n) => Math.abs(n[1]) > 0.7 ? [p[0], p[2]] : [p[0] * -n[2] + p[2] * n[0], p[1]];
const strip = (hue, w = 1, h = 0.08) => glassPack(hue / 8, w, h, G2.strip);
export const G_CURTAIN = 11;

// ---- plans (local metres, x along the footprint's long axis, z across) ------------------------------------------------
export const plans = {
  rect: (a, b) => [[-a, -b], [a, -b], [a, b], [-a, b]],
  chamfer: (a, b, c) => [[-a + c, -b], [a - c, -b], [a, -b + c], [a, b - c], [a - c, b], [-a + c, b], [-a, b - c], [-a, -b + c]],
  round: (a, b, r) => filletPoly([[-a, -b], [a, -b], [a, b], [-a, b]], r, 4),
  circle: (r, n = 32) => Array.from({ length: n }, (_, i) => [Math.cos(i * 2 * Math.PI / n) * r, Math.sin(i * 2 * Math.PI / n) * r]),
  tri: (r, f = 0.3) => filletPoly([0, 1, 2].map(k => [Math.cos(k * 2 * Math.PI / 3 - Math.PI / 2) * r, Math.sin(k * 2 * Math.PI / 3 - Math.PI / 2) * r]), r * f, 5),
  star: (r, k = 0.8) => Array.from({ length: 16 }, (_, i) => { const a = i * Math.PI / 8, rr = i % 2 ? r * k : r; return [Math.cos(a) * rr, Math.sin(a) * rr]; }),
  // three arms with round ends round a core: L = arm lengths, w = arm width
  Y: (L, w) => {
    const pts = [], cd = (w / 2) / Math.sin(Math.PI / 3);
    for (let k = 0; k < 3; k++) {
      const th = k * 2 * Math.PI / 3 + Math.PI / 2;
      pts.push([Math.cos(th - Math.PI / 3) * cd, Math.sin(th - Math.PI / 3) * cd]);
      const e = Math.max(L[k] - w / 2, cd * 0.6), ex = Math.cos(th) * e, ez = Math.sin(th) * e;
      for (let j = 0; j <= 6; j++) { const a = th - Math.PI / 2 + Math.PI * j / 6; pts.push([ex + Math.cos(a) * w / 2, ez + Math.sin(a) * w / 2]); }
    }
    return pts;
  },
  cross: (a, b) => [[-b, -a], [b, -a], [b, -b], [a, -b], [a, b], [b, b], [b, a], [-b, a], [-b, b], [-a, b], [-a, -b], [-b, -b]],
};

// ---- massing: what the grammar builds (podiums, stone stages) and the recipe volume that carries the rest -----------
export function towerMassing({ T, K, poly, P0, storeys, mkVol, vols, hh, rectPoly }) {
  const S = T.tower, kind = S.kind, sH = K.storeyHeight;
  const pod = S.podium ? Math.round(S.podium[0] + (S.podium[1] - S.podium[0]) * hh(3, 1, 4)) : 0;
  let y = vols.length ? 0 : null; void y;
  const base = mkVol(poly, Math.max(1, pod), 'flat', { main: true });
  if (pod) vols.push(base);
  const y0 = pod ? base.y0 + base.H : base.y0, rest = Math.max(4, storeys - pod);
  if (kind === 'hkres') {
    // an estate: a podium, then two to four cross-plan towers on it, each with its own real windows
    const n = P0.hl * P0.hw > 900 ? 4 : P0.hl * P0.hw > 420 ? 3 : 2, a = Math.min(P0.hw * 0.9, P0.hl / n * 0.95, 13), b = a * 0.42;
    for (let k = 0; k < n; k++) {
      const s = n === 1 ? 0 : (k / (n - 1) - 0.5) * 2 * (P0.hl - a), cx = P0.c[0] + P0.ax[0] * s, cz = P0.c[1] + P0.ax[1] * s;
      const q = plans.cross(a, b).map(([x, z]) => [cx + P0.ax[0] * x + P0.aw[0] * z, cz + P0.ax[1] * x + P0.aw[1] * z]);
      const st = rest - Math.floor(hh(k, 7, 7) * 6);
      vols.push(mkVol(area2(q) > 0 ? q : q.reverse(), st, 'flat', { y0, pl: 0, gH: sH, top: true, main: !pod && k === 0 }));
    }
    return;
  }
  if (S.facade === 'masonry') {
    // stone setbacks: each stage steps in on every side; a crown volume rides on the last
    const st = S.stages || 4, fr = [0.46, 0.24, 0.16, 0.14].slice(0, st), tot = fr.reduce((s2, f) => s2 + f, 0);
    let yy = y0, q = poly, left = rest, top = null;
    for (let k = 0; k < st && left > 0; k++) {
      const n = k === st - 1 ? left : Math.max(2, Math.round(rest * fr[k] / tot));
      if (k > 0) q = insetPoly(q, Math.min(P0.hw, P0.hl) * 0.13);
      top = mkVol(q, n, 'flat', k === 0 && !pod ? { y0: yy, main: true } : { y0: yy, pl: 0, gH: sH, top: true });
      vols.push(top); yy = top.y0 + top.H; left -= n;
    }
    vols.push(mkVol(top.poly, 1, 'flat', { y0: yy + K.parapet, pl: 0, gH: 1, top: true, customOnly: true, recipe: 'tower', spec: S, crownOnly: true }));
    return;
  }
  vols.push(mkVol(poly, rest, 'flat', { y0, pl: 0, gH: sH, top: true, main: !pod, customOnly: true, recipe: 'tower', spec: S }));
  void rectPoly;
}

// ---- the recipe ------------------------------------------------------------------------------------------------------
export function towerRecipe(v, x) {
  const { out, rec0, hh, K, hue, P0, THREE, pack } = x, S = v.spec, kind = S.kind;
  const near = out[0], mid = out[1], far = out[2], all = [near, mid, far];
  const c = [P0.c[0], v.y0, P0.c[1]], ax = [P0.ax[0], 0, P0.ax[1]], aw = [P0.aw[0], 0, P0.aw[1]], hl = P0.hl, hw = P0.hw;
  const fh = K.storeyHeight, H = v.H, yB = v.y0, pitch = clamp(K.bayWidth, 1.2, 3.15);
  const tints = pack.tints || [1], tint = S.tint ?? tints[Math.floor(hh(9, 9, 1) * tints.length)];
  const gk = glassPack(tint / 8, pitch, clamp(fh - 1.0, 0.1, 3.15), G_CURTAIN);
  const W = (p, y, ang = 0, o = c) => { const ca = Math.cos(ang), sa = Math.sin(ang), x2 = p[0] * ca - p[1] * sa, z2 = p[0] * sa + p[1] * ca; return [o[0] + ax[0] * x2 + aw[0] * z2, y, o[2] + ax[2] * x2 + aw[2] * z2]; };
  const ringW = (pts, y, ang = 0, s = 1, o = c) => { const r = pts.map(p => W([p[0] * s, p[1] * s], y, ang, o)); return area2(r.map(q => [q[0], q[2]])) > 0 ? r : r.reverse(); };
  // a faceted curtain band between two rings of equal length (flat normals; u runs round the perimeter, v up)
  const band = (gb, A, B, k = gk, ctr = null, uScale = 1) => {
    let u = 0;
    for (let i = 0; i < (ctr ? A.length - 1 : A.length); i++) {
      const j = (i + 1) % A.length, e = sub(A[j], A[i]), L = Math.hypot(e[0], e[2]);
      if (L < 1e-4) continue;
      let out2 = [e[2] / L, 0, -e[0] / L];
      if (ctr) { const m = sub(mul(add(A[i], A[j]), 0.5), ctr); if (out2[0] * m[0] + out2[2] * m[2] < 0) out2 = mul(out2, -1); } let n = norm(cross(e, sub(B[i], A[i]))); if (dot(n, out2) < 0) n = mul(n, -1);
      gb.poly([A[i], A[j], B[j], B[i]], n, [[u, A[i][1] - yB], [u + L * uScale, A[j][1] - yB], [u + L * uScale, B[j][1] - yB], [u, B[i][1] - yB]], rec0, k);
      u += L * uScale;
    }
  };
  const cap = (gb, R, kind2 = MK.concrete, up = true) => {
    const tris = THREE.ShapeUtils.triangulateShape(R.map(p => new THREE.Vector2(p[0], p[2])), []);
    for (const t of tris) { const q = t.map(i => R[i]); gb.poly(q, up ? UP : [0, -1, 0], q.map(p => [p[0], p[2]]), rec0, kind2); }
  };
  // a shaft: plan(t) between y0 and y1, twist ang(t), scale s(t); bands per LOD
  const shaft = (plan, y0, y1, { ang = () => 0, s = () => 1, o = c, k = gk, bands = null, capTop = true, sets = all } = {}) => {
    const curved = bands ?? 1;
    sets.forEach((gb, li) => {
      const n = curved === 1 ? 1 : Math.max(1, Math.round(curved / [1, 2.5, 6][li]));
      let prev = ringW(plan(0), y0, ang(0), s(0), o);
      for (let i = 1; i <= n; i++) { const t = i / n, R2 = ringW(plan(t), y0 + (y1 - y0) * t, ang(t), s(t), o); band(gb.glass, prev, R2, k); prev = R2; }
      if (capTop) cap(gb.masonry, prev);
    });
    return ringW(plan(1), y1, ang(1), s(1), o);
  };
  const lamp = (gb, p, sz = 0.25, h = 4) => gb.box(p, [sz, 0, 0], [0, sz, 0], [0, 0, sz], rec0, strip(h, sz * 2, sz * 2), uvAuto, null);
  const avLights = (R, every = 1) => { R.forEach((p, i) => { if (i % every === 0) { lamp(near.glass, add(p, [0, 0.4, 0]), 0.22); lamp(mid.glass, add(p, [0, 0.4, 0]), 0.5); } }); };
  const crownStrip = (R, h = 0.5, sets = [near, mid]) => { for (const gb of sets) band(gb.glass, R.map(p => add(p, [0, -h - 0.4, 0])), R.map(p => add(p, [0, -0.4, 0])), strip(hue, 2, h)); };
  const needle = (p, h, r0, sets = [near, mid, far]) => { for (const gb of sets) gb.metal.cyl(p, add(p, [0, h, 0]), r0, gb === near ? 12 : 6, rec0, M2.white, { r1: r0 * 0.08 }); lamp(near.glass, add(p, [0, h + 0.3, 0]), 0.3); lamp(mid.glass, add(p, [0, h + 0.3, 0]), 0.8); };
  const parapetRing = (R, h = 1.2) => { for (const gb of [near, mid]) band(gb.masonry, R, R.map(p => add(p, [0, h, 0])), MK.concrete); };
  const bmu = R => { /* window-cleaning crane on a roof track */
    const cc = mul(R.reduce((s2, p) => add(s2, p), [0, 0, 0]), 1 / R.length), y = R[0][1];
    near.metal.box(add(cc, [0, 1.2, 0]), mul(ax, 1.2), [0, 1.2, 0], mul(aw, 1.2), rec0, M2.white, uvAuto, null);
    near.metal.beam(add(cc, [0, 2.6, 0]), add(add(cc, mul(aw, Math.min(14, hw * 0.9))), [0, 3.4, 0]), 0.25, 0.35, rec0, M2.white);
    void y;
  };
  const sw = [0, 0, 0];
  const H0 = yB, top = yB + H;

  if (S.crownOnly) {
    // stone towers: only the crown is ours (the stages are the grammar's)
    const R = v.poly.map(p => [p[0], yB, p[1]]), side = Math.min(hl, hw);
    if (S.crown === 'deco' && hh(1, 2, 3) < 0.6) {
      let s = side * 0.92, y = yB;
      for (let k = 0; k < 5; k++) {
        const h = 3.4 - k * 0.25, q = ringW(plans.rect(s, s), y);
        for (const gb of [near, mid, far]) { band(gb.metal, q, q.map(p => add(p, [0, h, 0])), M2.white); cap(gb.metal, q.map(p => add(p, [0, h, 0])), M2.white); }
        for (let f = 0; f < 4; f++) { /* a fan of triangular windows over each face */
          const a = q[f], b = q[(f + 1) % 4], n = norm([b[2] - a[2], 0, -(b[0] - a[0])]);
          for (let i = 0; i < 5; i++) { const t0 = 0.12 + i * 0.16, p0 = add(lerp(a, b, t0), add(mul(n, 0.05), [0, 0.5, 0])), p1 = add(lerp(a, b, t0 + 0.1), add(mul(n, 0.05), [0, 0.5, 0])), p2 = add(lerp(a, b, t0 + 0.05), add(mul(n, 0.05), [0, h - 0.4, 0])); for (const gb of [near.glass, mid.glass]) gb.poly([p0, p1, p2], n, [[0, 0], [1, 0], [0.5, 1]], rec0, glassPack(0.5, 0.6, 1.4, G_.lamp)); }
        }
        y += h; s *= 0.8;
      }
      needle([c[0], y, c[2]], 26 + hh(2, 2, 2) * 12, 0.7);
    } else {
      // stepped drums, a lit band, a mast
      let y = yB, r = side * 0.7;
      for (let k = 0; k < 3; k++) { const h = 6 - k; for (const gb of [near, mid, far]) lathe(gb.masonry, [c[0], y, c[2]], [[r, 0], [r, h], [r * 0.82, h + 0.02], [0.01, h + 0.03]], gb === near ? 8 : 8, rec0, 2, { ph: Math.PI / 8 }); for (const gb of [near, mid]) lathe(gb.glass, [c[0], y + h * 0.4, c[2]], [[r + 0.05, 0], [r + 0.05, 1.2]], 8, rec0, strip(hue, 2, 1.2), { ph: Math.PI / 8 }); y += h; r *= 0.72; }
      needle([c[0], y, c[2]], 55 + hh(3, 3, 3) * 15, 1.4);
    }
    avLights(R);
    return;
  }

  if (kind === 'supertall') {
    // three arms round a core; each stage pulls one arm in, turning a spiral of setbacks; a long spire
    const L0 = Math.min(hw, hl) * 0.98, w = L0 * 0.44, spire = H * 0.22, shaftH = H - spire * 0.35;
    const fr = [0.22, 0.17, 0.15, 0.13, 0.12, 0.11, 0.1], L = [L0, L0, L0];
    let y = yB, lastR = null;
    for (let s = 0; s < fr.length; s++) {
      if (s > 0) L[(s - 1) % 3] *= 0.74;
      const y1 = y + shaftH * fr[s], Lc = L.slice(), pl = () => plans.Y(Lc, w * (1 - s * 0.05));
      lastR = shaft(pl, y, y1, {});
      if (s % 2 === 1) crownStrip(lastR, 0.3);
      y = y1;
    }
    const core = () => plans.circle(w * 0.42, 12);
    const ctop = shaft(core, y, y + spire * 0.35, {});
    for (const gb of [near, mid, far]) lathe(gb.metal, [c[0], y + spire * 0.35, c[2]], [[w * 0.36, 0], [w * 0.2, spire * 0.5], [0.15, spire]], gb === near ? 16 : 8, rec0, M2.white);
    lamp(near.glass, [c[0], y + spire * 1.35 + 0.4, c[2]], 0.35); lamp(mid.glass, [c[0], y + spire * 1.35 + 0.4, c[2]], 1.0);
    avLights(ctop, 3); void lastR;
  } else if (kind === 'slab') {
    const a = hl * 0.96, b = hw * 0.92, R = shaft(() => plans.rect(a, b), H0, top, {});
    parapetRing(R, 1.6);
    const pR = ringW(plans.rect(a * 0.55, b * 0.6), top);
    for (const gb of [near, mid, far]) { band(gb.masonry, pR, pR.map(p => add(p, [0, fh * 1.6, 0])), MK.concrete); cap(gb.masonry, pR.map(p => add(p, [0, fh * 1.6, 0]))); }
    for (const gb of [near, mid]) band(gb.metal, pR.map(p => add(p, [0, fh * 0.4, 0])), pR.map(p => add(p, [0, fh * 1.3, 0])), M2.dark);
    bmu(R); avLights(R);
    near.metal.box(add(W([0, -b - 3], H0 + 4.6), [0, 0, 0]), mul(ax, Math.min(a, 9)), [0, 0.18, 0], mul(aw, 3), rec0, M2.dark, uvAuto, null);
  } else if (kind === 'twist') {
    // a rounded triangle (or square) turning as it rises and tapering; garden floors every fifteen storeys
    const r = Math.min(hw, hl) * 0.98, tri = hh(4, 4, 4) < 0.6, tw = (1.3 + hh(5, 5, 5) * 1.1) * (hh(6, 6, 6) < 0.5 ? 1 : -1), tp = 0.3 + hh(7, 7, 7) * 0.15;
    const pl = () => (tri ? plans.tri(r, 0.32) : plans.round(r * 0.8, r * 0.8, r * 0.3)), ang = t => tw * t, s = t => 1 - tp * t;
    const R = shaft(pl, H0, top, { ang, s, bands: Math.round(H / (fh * 3)) });
    for (let y = H0 + fh * 15; y < top - fh * 4; y += fh * 15) { const t = (y - H0) / H; const q = ringW(pl(), y, ang(t), s(t) * 1.012); for (const gb of [near, mid]) band(gb.masonry, q, q.map(p => add(p, [0, 0.9, 0])), MK.concrete); }
    crownStrip(R, 0.8); parapetRing(R, 2.5); avLights(R, 4);
  } else if (kind === 'diagrid') {
    // a bullet: round plan swelling then closing to a cap, a diagonal steel grid over the glass
    const R0 = Math.min(hw, hl) * 0.92, prof = t => R0 * (0.78 + 0.32 * Math.sin(Math.PI * (0.12 + 0.72 * t))) * (t < 0.8 ? 1 : Math.sqrt(Math.max(0.03, 1 - ((t - 0.8) / 0.2) ** 2)));
    const pl = () => plans.circle(1, 32), s = t => prof(t);
    shaft(pl, H0, top, { s, bands: 40 });
    const N = 18, lv = Math.max(6, Math.round(H / (fh * 2.2))), P = (k, j) => { const t = j / lv, a = (2 * Math.PI * k) / N + j * Math.PI / N, r = prof(t) + 0.25; return W([Math.cos(a) * r, Math.sin(a) * r], H0 + H * t); };
    for (let j = 0; j < lv; j++) for (let k = 0; k < N; k++) {
      near.metal.beam(P(k, j), P(k, j + 1), 0.22, 0.22, rec0, M2.white); near.metal.beam(P(k, j), P(k - 1, j + 1), 0.22, 0.22, rec0, M2.white);
      if (j % 2 === 0) { mid.metal.beam(P(k, j), P(k, j + 2), 0.35, 0.35, rec0, M2.white); mid.metal.beam(P(k, j), P(k - 2, j + 2), 0.35, 0.35, rec0, M2.white); }
    }
    lamp(near.glass, [c[0], top + 0.3, c[2]], 0.3);
  } else if (kind === 'prism') {
    // a square split on its diagonals into four triangular shafts of different heights with sloped glass tops,
    // giant X-braces on the faces, two masts on the tallest
    const sd = Math.min(hw, hl) * 0.95, Cn = plans.rect(sd, sd), order = [0, 1, 2, 3].sort((p, q) => hh(p, 11, 1) - hh(q, 11, 1));
    const hts = [0.6, 0.73, 0.86, 1].map(f => H0 + H * f), dz = sd * 0.9;
    for (let q = 0; q < 4; q++) {
      const hq = hts[order[q]], a = W(Cn[q], H0), b = W(Cn[(q + 1) % 4], H0), o = [c[0], H0, c[2]];
      const at = (p, y) => [p[0], y, p[2]];
      for (const [li, gb] of all.entries()) {
        band(gb.glass, [a, b], [at(a, hq - dz), at(b, hq - dz)], gk, o); /* outer face */
        for (const [p, other] of [[a, b], [b, a]]) { const qd = [o, p, at(p, hq - dz), at(o, hq)]; let n = norm(cross(sub(p, o), UP)); if (dot(n, sub(other, o)) > 0) n = mul(n, -1); gb.glass.poly(qd, n, [[0, 0], [sd * 1.4, 0], [sd * 1.4, hq - dz - H0], [0, hq - H0]], rec0, gk); }
        const tq = [at(a, hq - dz), at(b, hq - dz), at(o, hq)];
        gb.glass.poly(tq, norm(cross(sub(tq[1], tq[0]), sub(tq[2], tq[0]))), [[0, hq - dz - H0], [2 * sd, hq - dz - H0], [sd, hq - H0]], rec0, gk);
        void li;
      }
      // X-braces on the outer face, one diamond per storey band of the face's width
      for (let y = H0; y + 2 * sd <= hq - dz + 0.01; y += 2 * sd) {
        const p0 = at(a, y), p1 = at(b, y), p2 = at(b, y + 2 * sd), p3 = at(a, y + 2 * sd), nn = norm([b[2] - a[2], 0, -(b[0] - a[0])]), o2 = mul(nn, 0.3);
        for (const [gb, r] of [[near.metal, 0.35], [mid.metal, 0.5]]) { gb.beam(add(p0, o2), add(p2, o2), r, r, rec0, M2.white); gb.beam(add(p1, o2), add(p3, o2), r, r, rec0, M2.white); gb.beam(add(p3, o2), add(p2, o2), r * 0.8, r * 0.8, rec0, M2.white); }
      }
      if (order[q] === 3) for (const t of [0.35, 0.65]) needle(lerp(at(o, hq), at(lerp(a, b, t), hq - dz), 0.15), 40, 0.6);
    }
  } else if (kind === 'bundle') {
    // nine square tubes, stopping at different heights, dark glass and black frames, two masts
    const sd = Math.min(hw, hl) * 0.95 / 1.5, pattern = [[0.55, 0.88, 0.62], [0.8, 1, 0.92], [0.5, 0.74, 0.66]].map(r => r.map(f => f * (0.92 + hh(f * 100, 3, 3) * 0.12)));
    pattern[1][1] = 1; pattern[1][2] = Math.max(pattern[1][2], 0.96);
    const ht = (i, j) => (i < 0 || j < 0 || i > 2 || j > 2 ? 0 : H0 + H * Math.min(1, pattern[i][j]));
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      const o = W([(i - 1) * sd, (j - 1) * sd], H0), h = ht(i, j), q = ringW(plans.rect(sd / 2, sd / 2), H0, 0, 1, o), e = sd / 2;
      // each side is drawn only where it rises above its neighbour
      const sides = [[[-e, -e], [e, -e], i, j - 1], [[e, -e], [e, e], i + 1, j], [[e, e], [-e, e], i, j + 1], [[-e, e], [-e, -e], i - 1, j]];
      for (const gb of all) {
        for (const [pa, pb, ni, nj] of sides) {
          const y0 = Math.max(H0, ht(ni, nj)); if (h - y0 < 0.5) continue;
          const a = W([(i - 1) * sd + pa[0], (j - 1) * sd + pa[1]], y0), b = W([(i - 1) * sd + pb[0], (j - 1) * sd + pb[1]], y0);
          band(gb.glass, [a, b], [[a[0], h, a[2]], [b[0], h, b[2]]], gk, o);
        }
        cap(gb.masonry, q.map(p => [p[0], h, p[2]]));
      }
      parapetRing(q.map(p => [p[0], h, p[2]]), 1.2);
      if (i === 1 && j === 1) for (const s2 of [-1, 1]) needle(add(W([s2 * sd * 0.25, 0], h + 1.2, 0, o), [0, 0, 0]), H * 0.18, 1.0);
    }
  } else if (kind === 'twins') {
    // two eight-point-star towers stepping back in six stages, pinnacles, a two-storey bridge on V legs
    const d = Math.max(hl * 0.5, 14), r = Math.min(hw * 0.95, hl * 0.45), sc = [1, 0.95, 0.89, 0.81, 0.7, 0.56], fr = [0.42, 0.18, 0.13, 0.11, 0.09, 0.07];
    const tops = [];
    for (const sgn of [-1, 1]) {
      const o = W([sgn * d, 0], H0); let y = H0, R = null;
      for (let s = 0; s < 6; s++) { const y1 = y + H * 0.9 * fr[s]; R = shaft(() => plans.star(r * sc[s], 0.8), y, y1, { o }); crownStrip(R, 0.25); y = y1; }
      let rr = r * 0.4;
      for (let k = 0; k < 5; k++) { for (const gb of [near, mid]) lathe(gb.metal, [o[0], y, o[2]], [[rr, 0], [rr, 1.6], [rr * 0.85, 1.7]], 16, rec0, M2.white); y += 1.7; rr *= 0.85; }
      needle([o[0], y, o[2]], H * 0.16, 0.9); tops.push({ o, y });
    }
    const yb = H0 + H * 0.42, A = W([-d + r * 0.82, 0], yb), B = W([d - r * 0.82, 0], yb), L2 = len(sub(B, A)), mc = lerp(A, B, 0.5);
    for (const gb of [near, mid, far]) { gb.masonry.box(add(mc, [0, 0.4, 0]), mul(ax, L2 / 2), [0, 0.4, 0], mul(aw, 3.2), rec0, MK.panels, uvAuto, null); gb.masonry.box(add(mc, [0, fh * 2, 0]), mul(ax, L2 / 2), [0, 0.35, 0], mul(aw, 3.3), rec0, MK.panels, uvAuto, null); }
    for (const s2 of [-1, 1]) for (const gb of [near, mid]) gb.glass.poly([add(add(A, mul(aw, 3.2 * s2)), [0, 0.8, 0]), add(add(B, mul(aw, 3.2 * s2)), [0, 0.8, 0]), add(add(B, mul(aw, 3.2 * s2)), [0, fh * 2 - 0.3, 0]), add(add(A, mul(aw, 3.2 * s2)), [0, fh * 2 - 0.3, 0])], mul(aw, s2), [[0, 0], [L2, 0], [L2, fh * 2], [0, fh * 2]], rec0, gk);
    for (const s2 of [-1, 1]) for (const gb of [near, mid]) gb.metal.beam(mc, W([s2 * (d - r * 0.8), 0], H0 + H * 0.29), 0.6, 0.6, rec0, M2.white);
    void tops;
  } else if (kind === 'pencil') {
    // very slim: clear glass, a concrete band and an open plant floor every twelve storeys, an open frame on top
    const a = hl * 0.95, b = hw * 0.95, R = shaft(() => plans.rect(a, b), H0, top, {});
    for (let y = H0 + fh * 12; y < top - fh; y += fh * 12) { const q = ringW(plans.rect(a + 0.25, b + 0.25), y); for (const gb of [near, mid, far]) band(gb.masonry, q, q.map(p => add(p, [0, fh, 0])), MK.concrete); }
    const q = ringW(plans.rect(a, b), top);
    for (const gb of [near, mid]) for (let f = 0; f < 4; f++) { const p = q[f]; gb.masonry.box(add(p, [0, fh * 1.5, 0]), [0.6, 0, 0], [0, fh * 1.5, 0], [0, 0, 0.6], rec0, MK.concrete, uvAuto, null); }
    for (const gb of [near, mid]) band(gb.masonry, q.map(p => add(p, [0, fh * 2.6, 0])), q.map(p => add(p, [0, fh * 3, 0])), MK.concrete);
    avLights(R);
  } else if (kind === 'arcospire') {
    // stacked glass drums narrowing upwards, a planted ring deck at every step, two cantilevered pads, a spire
    const R0 = Math.min(hw, hl) * 0.78, n = 6;
    let y = H0;
    for (let s = 0; s < n; s++) {
      const r = R0 * (1 - 0.12 * s), y1 = y + H / n, Rr = shaft(() => plans.circle(r, 36), y, y1, { capTop: s === n - 1 });
      const rn = s < n - 1 ? R0 * (1 - 0.12 * (s + 1)) : r * 0.4, dr = r + 6;
      for (const gb of [near, mid, far]) lathe(gb.masonry, [c[0], y1, c[2]], [[r - 0.2, -0.8], [dr, -0.6], [dr, 0.4], [rn, 0.45]], gb === near ? 48 : 24, rec0, MK.composite);
      for (const gb of [near, mid]) lathe(gb.glass, [c[0], y1 - 0.75, c[2]], [[dr + 0.02, 0], [dr + 0.02, 0.3]], 48, rec0, strip(hue, 2, 0.3));
      for (let k = 0; k < 20; k++) { const a = k * 2 * Math.PI / 20 + s, rr = (r + dr) / 2 + 1, p = [c[0] + Math.cos(a) * rr, y1 + 0.4, c[2] + Math.sin(a) * rr]; near.wood.cyl(p, add(p, [0, 2.5, 0]), 0.12, 5, rec0, woodPack(W_.raw, 0.2, 2.5)); near.wood.dome(add(p, [0, 2.2, 0]), 1.6, 2.4, rec0, woodPack(W_.foliage, 1, 1), 8, 3); if (k % 3 === 0) mid.wood.dome(add(p, [0, 2, 0]), 2, 2.6, rec0, woodPack(W_.foliage, 1, 1), 6, 2); }
      if (s === 1 || s === 3) {
        const a = s * 1.7, pc = [c[0] + Math.cos(a) * (dr + 8), y1 + 0.2, c[2] + Math.sin(a) * (dr + 8)], pts = Array.from({ length: 28 }, (_, i) => { const t = -i * 2 * Math.PI / 28; return [pc[0] + Math.cos(t) * 10, pc[1], pc[2] + Math.sin(t) * 10]; });
        for (const gb of [near, mid]) { gb.paving.poly(pts, UP, pts.map(p => [p[0] - pc[0], p[2] - pc[2]]), rec0, 11.1); lathe(gb.masonry, [pc[0], pc[1] - 1, pc[2]], [[10, 0], [10, 1.0]], 28, rec0, MK.composite); }
        for (const t of [-0.3, 0.3]) near.metal.beam([c[0] + Math.cos(a + t * 0.2) * r, y1 - 10, c[2] + Math.sin(a + t * 0.2) * r], add(pc, [Math.cos(a) * 4, -1, Math.sin(a) * 4]), 0.4, 0.4, rec0, M2.white);
      }
      void Rr; y = y1;
    }
    needle([c[0], y, c[2]], H * 0.12, 2.0);
  } else if (kind === 'cyber') {
    // a black chamfered supertall: neon running up the chamfers, holo screens wrapped round the crown
    const a = Math.min(hl, hw) * 0.95, b = a * (0.75 + hh(1, 1, 9) * 0.25), ch = a * 0.22, R = shaft(() => plans.chamfer(a, b, ch), H0, top, { k: glassPack(3 / 8, pitch, clamp(fh - 1, 0.1, 3.15), G_CURTAIN) });
    const R0 = ringW(plans.chamfer(a, b, ch), H0);
    for (let i = 1; i < 8; i += 2) { const p = lerp(R0[i], R0[(i + 1) % 8], 0.5), n = norm([p[0] - c[0], 0, p[2] - c[2]]), q = add(p, mul(n, 0.25)); for (const gb of [near, mid, far]) gb.glass.beam(q, [q[0], top, q[2]], 0.18, 0.18, rec0, strip(hue, 0.3, 0.3)); }
    const h0 = top - H * 0.12;
    for (let f = 0; f < 8; f += 2) {
      const p = R0[f], q = R0[(f + 1) % 8], n = norm([q[2] - p[2], 0, -(q[0] - p[0])]), o2 = mul(n, 0.9), Lf = len(sub(q, p)), hk = glassPack(((hue + f) % 8) / 8, 3.15, 3.15, G2.holo);
      for (const gb of [near, mid, far]) gb.glass.poly([add([p[0], h0, p[2]], o2), add([q[0], h0, q[2]], o2), add([q[0], top - 2, q[2]], o2), add([p[0], top - 2, p[2]], o2)], n, [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, hk);
      if (f === 0) for (const gb of [near, mid]) { const ym = H0 + H * 0.45; gb.glass.poly([add(lerp([p[0], ym, p[2]], [q[0], ym, q[2]], 0.15), o2), add(lerp([p[0], ym, p[2]], [q[0], ym, q[2]], 0.85), o2), add(lerp([p[0], ym + Lf * 1.2, p[2]], [q[0], ym + Lf * 1.2, q[2]], 0.85), o2), add(lerp([p[0], ym + Lf * 1.2, p[2]], [q[0], ym + Lf * 1.2, q[2]], 0.15), o2)], n, [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, glassPack(((hue + 3) % 8) / 8, 3.15, 3.15, G2.holo)); }
    }
    for (let k = 0; k < 5; k++) needle(W([(hh(k, 3, 1) - 0.5) * a, (hh(k, 3, 2) - 0.5) * b], top), 8 + hh(k, 3, 3) * 18, 0.25, [near, mid]);
    avLights(R);
  } else if (kind === 'linked') {
    // three slim towers in a triangle, joined by skybridges at three levels
    const s = Math.min(hw, hl) * 0.42, d = Math.min(hw, hl) * 0.55, fh3 = [1, 0.82, 0.68], os = [0, 1, 2].map(k => W([Math.cos(k * 2 * Math.PI / 3 + 0.3) * d, Math.sin(k * 2 * Math.PI / 3 + 0.3) * d], H0));
    os.forEach((o, k) => { const R = shaft(() => plans.round(s, s, s * 0.35), H0, H0 + H * fh3[k], { o }); crownStrip(R, 0.5); parapetRing(R, 1.5); avLights(R, 4); });
    for (const [yf, i, j] of [[0.3, 0, 1], [0.5, 1, 2], [0.62, 2, 0], [0.45, 0, 2]]) {
      if (yf > Math.min(fh3[i], fh3[j]) - 0.05) continue;
      const y = H0 + H * yf, A = add(os[i], [0, y - H0, 0]), B = add(os[j], [0, y - H0, 0]), dd = norm(sub(B, A)), A2 = add(A, mul(dd, s * 0.9)), B2 = add(B, mul(dd, -s * 0.9)), mc = lerp(A2, B2, 0.5), L2 = len(sub(B2, A2)), sd = norm(cross(UP, dd));
      for (const gb of [near, mid, far]) gb.masonry.box(add(mc, [0, fh * 1.5, 0]), mul(dd, L2 / 2), [0, fh * 1.5, 0], mul(sd, 3.5), rec0, MK.composite, uvAuto, null);
      for (const s2 of [-1, 1]) for (const gb of [near, mid]) gb.glass.poly([add(add(A2, mul(sd, 3.55 * s2)), [0, 0.8, 0]), add(add(B2, mul(sd, 3.55 * s2)), [0, 0.8, 0]), add(add(B2, mul(sd, 3.55 * s2)), [0, fh * 3 - 0.6, 0]), add(add(A2, mul(sd, 3.55 * s2)), [0, fh * 3 - 0.6, 0])], mul(sd, s2), [[0, 0], [L2, 0], [L2, fh * 3], [0, fh * 3]], rec0, gk);
    }
  } else if (kind === 'decks') {
    // a round shaft with landing decks cantilevered off it at four heights, struts below, rim lights
    const r = Math.min(hw, hl) * 0.5, R = shaft(() => plans.circle(r, 32), H0, top, {});
    for (let k = 0; k < 4; k++) {
      const y = H0 + H * [0.36, 0.55, 0.72, 0.88][k], a = k * 1.9 + hh(k, 5, 5), Rd = r * 0.95, pc = [c[0] + Math.cos(a) * (r + Rd - 2), y, c[2] + Math.sin(a) * (r + Rd - 2)];
      const pts = Array.from({ length: 32 }, (_, i) => { const t = -i * 2 * Math.PI / 32; return [pc[0] + Math.cos(t) * Rd, y, pc[2] + Math.sin(t) * Rd]; });
      for (const gb of [near, mid, far]) { gb.paving.poly(pts, UP, pts.map(p => [p[0] - pc[0], p[2] - pc[2]]), rec0, 11 + Math.min(0.45, Rd / 100)); lathe(gb.masonry, [pc[0], y - 1.6, pc[2]], [[0.01, 0], [Rd, 0], [Rd, 1.6]], gb === near ? 32 : 12, rec0, MK.composite); }
      for (let i = 0; i < 16; i++) { const t = i * Math.PI / 8; lamp(near.glass, [pc[0] + Math.cos(t) * (Rd - 0.4), y + 0.1, pc[2] + Math.sin(t) * (Rd - 0.4)], 0.18, i % 2 ? 2 : 5); }
      for (const t of [-0.5, 0, 0.5]) for (const gb of [near, mid]) gb.metal.beam([c[0] + Math.cos(a + t * 0.4) * r, y - Rd * 1.1, c[2] + Math.sin(a + t * 0.4) * r], [pc[0] + Math.cos(a + t) * Rd * 0.6, y - 1.6, pc[2] + Math.sin(a + t) * Rd * 0.6], 0.45, 0.45, rec0, M2.white);
    }
    crownStrip(R, 1.0); needle([c[0], top, c[2]], 30, 1.0);
  } else if (kind === 'megablock') {
    // a city block 200 storeys high: dark glass walls in a deep concrete grid, a light well through the middle
    const a = hl * 0.98, b = hw * 0.98, ia = a * 0.32, ib = b * 0.32, outer = ringW(plans.rect(a, b), H0), inner = ringW(plans.rect(ia, ib), H0);
    for (const gb of all) {
      band(gb.glass, outer, outer.map(p => [p[0], top, p[2]]), glassPack(3 / 8, pitch, clamp(fh - 1, 0.1, 3.15), G_CURTAIN));
      const inn = inner.slice().reverse(); band(gb.glass, inn, inn.map(p => [p[0], top, p[2]]), glassPack(7 / 8, pitch, clamp(fh - 1, 0.1, 3.15), G_CURTAIN));
      const tris = THREE.ShapeUtils.triangulateShape(outer.map(p => new THREE.Vector2(p[0], p[2])), [inner.map(p => new THREE.Vector2(p[0], p[2]))]), pts = [...outer, ...inner];
      for (const t of tris) { const q = t.map(i => [pts[i][0], top, pts[i][2]]); gb.masonry.poly(q, UP, q.map(p => [p[0], p[2] + 4096]), rec0, MK.concrete); }
    }
    for (let f = 0; f < 4; f++) {
      const p = outer[f], q = outer[(f + 1) % 4], n = norm([q[2] - p[2], 0, -(q[0] - p[0])]), Lf = len(sub(q, p)), nP = Math.max(2, Math.round(Lf / 14));
      for (let i = 0; i <= nP; i++) { const m = lerp(p, q, i / nP); for (const gb of [near, mid, far]) gb.masonry.box(add(m, add(mul(n, 0.8), [0, H / 2, 0])), mul(norm(sub(q, p)), 1.2), [0, H / 2, 0], mul(n, 0.8), rec0, MK.concrete, uvAuto, null); }
    }
    for (let y = H0 + fh * 10; y < top; y += fh * 10) { const q = ringW(plans.rect(a + 1.6, b + 1.6), y); for (const gb of [near, mid]) band(gb.masonry, q, q.map(p => add(p, [0, 1.2, 0])), MK.concrete); }
    for (let k = 0; k < 6; k++) { const p = W([(hh(k, 8, 1) - 0.5) * a * 1.6, (hh(k, 8, 2) < 0.5 ? -1 : 1) * b * 0.66], top); const h = 10 + hh(k, 8, 3) * 25; for (const gb of [near, mid, far]) gb.masonry.box(add(p, [0, h / 2, 0]), mul(ax, 4), [0, h / 2, 0], mul(aw, 4), rec0, MK.concrete, uvAuto, null); lamp(near.glass, add(p, [0, h + 0.4, 0]), 0.3); }
  } else if (kind === 'pods') {
    // a concrete core with outriggers at three levels; glazed pods hang from the arm ends on cables
    const rc = Math.min(hw, hl) * 0.28, Lr = Math.min(hw, hl) * 0.95;
    for (const gb of [near, mid, far]) lathe(gb.masonry, [c[0], H0 - 0.5, c[2]], [[rc * 1.3, 0], [rc, H * 0.1], [rc, H + 0.5], [0.01, H + 0.6]], gb === near ? 32 : 12, rec0, MK.concrete);
    for (const [li, yf] of [0.32, 0.56, 0.8].entries()) {
      const y = H0 + H * yf, nA = 6;
      for (let k = 0; k < nA; k++) {
        const a = k * 2 * Math.PI / nA + li * 0.5, d = [Math.cos(a), 0, Math.sin(a)], e = add([c[0], y, c[2]], mul(d, Lr));
        for (const gb of [near, mid, far]) gb.masonry.box(add([c[0], y, c[2]], mul(d, Lr / 2)), mul(d, Lr / 2), [0, 1.2, 0], mul([-d[2], 0, d[0]], 1.0), rec0, MK.concrete, uvAuto, null);
        const pc = add(e, [0, -fh * 4, 0]), pr = 4.2, ph = 7.5;
        for (const gb of [near, mid]) { lathe(gb.masonry, pc, [[0.01, -ph / 2], [pr * 0.8, -ph * 0.4], [pr, -ph * 0.15], [pr, -ph * 0.05]], 16, rec0, MK.composite); lathe(gb.masonry, pc, [[pr, ph * 0.18], [pr * 0.8, ph * 0.42], [0.01, ph / 2]], 16, rec0, MK.composite); }
        for (const gb of [near, mid]) { const A = ringW(plans.circle(pr, 16), pc[1] - ph * 0.05, 0, 1, pc), B = ringW(plans.circle(pr, 16), pc[1] + ph * 0.18, 0, 1, pc); band(gb.glass, A, B); }
        for (const s2 of [-1, 1]) near.metal.cyl(add(e, [0, -1.2, 0]), add(pc, [s2 * 1.2, ph / 2 - 0.3, 0]), 0.05, 4, rec0, M_.wire, {});
        lamp(near.glass, add(pc, [0, -ph / 2 - 0.2, 0]), 0.15, hue);
      }
    }
    needle([c[0], H0 + H + 0.6, c[2]], H * 0.1, 1.2);
  } else if (kind === 'garden') {
    // a garden tower: clear glass, a planted balcony slab on two or three sides of every floor (staggered), trees on
    // them, a roof garden with vertical-axis wind turbines
    const a = Math.min(hw, hl) * 0.6, b = a * 0.92, R = shaft(() => plans.round(a, b, a * 0.35), H0, top, { k: glassPack(7 / 8, pitch, clamp(fh - 1, 0.1, 3.15), G_CURTAIN) });
    const FOL = woodPack(W_.foliage, 1, 1), dirs = [[1, 0, a], [0, 1, b], [-1, 0, a], [0, -1, b]], o0 = W([0, 0], 0);
    for (let f = 1; f < Math.floor(H / fh); f++) {
      const y = H0 + f * fh;
      for (let sd = 0; sd < 4; sd++) {
        if (hh(f, sd, 31) > 0.62) continue;
        const [dx, dz, ext] = dirs[sd], dep = 2.6 + hh(f, sd, 32) * 1.2, wid = 4 + hh(f, sd, 33) * (2 * (dx ? b : a) - 6), off = (hh(f, sd, 34) - 0.5) * ((dx ? b : a) * 2 - wid) * 0.8;
        const cl = [dx * (ext + dep / 2 - 0.4) + dz * off, dz * (ext + dep / 2 - 0.4) + dx * off], cw = W(cl, y), dw = sub(W([dx, dz], 0), o0), tw = sub(W([-dz, dx], 0), o0);
        for (const gb of [near, mid]) gb.masonry.box(add(cw, [0, -0.15, 0]), mul(norm(tw), wid / 2), [0, 0.15, 0], mul(norm(dw), dep / 2), rec0, MK.composite, uvAuto, null);
        const edge = add(cw, mul(norm(dw), dep / 2 - 0.3));
        near.masonry.box(add(edge, [0, 0.3, 0]), mul(norm(tw), wid / 2), [0, 0.3, 0], mul(norm(dw), 0.3), rec0, MK.composite, uvAuto, null);
        for (const gb of [near.wood, mid.wood]) gb.box(add(edge, [0, 0.75, 0]), mul(norm(tw), wid / 2 - 0.1), [0, 0.18, 0], mul(norm(dw), 0.26), rec0, FOL, uvAuto, null);
        const nT = 1 + Math.floor(hh(f, sd, 35) * 2);
        for (let k = 0; k < nT; k++) {
          const p = add(add(cw, mul(norm(tw), (k - (nT - 1) / 2) * wid * 0.4)), mul(norm(dw), -0.2)), h = 2.2 + hh(f, sd * 7 + k, 36) * 1.6;
          near.wood.cyl(p, add(p, [0, h * 0.5, 0]), 0.09, 5, rec0, woodPack(W_.raw, 0.2, h));
          near.wood.dome(add(p, [0, h * 0.4, 0]), 1.0 + hh(f, k, 37) * 0.8, h * 0.65, rec0, FOL, 8, 3);
        }
        if (f % 2 === 0) mid.wood.dome(add(cw, [0, 0.4, 0]), wid * 0.3, 2, rec0, FOL, 6, 2);
        for (let k = 0; k < Math.floor(wid / 1.5); k++) if (hh(f, sd * 11 + k, 38) < 0.4) { const p = add(add(edge, mul(norm(tw), -wid / 2 + 0.75 + k * 1.5)), mul(norm(dw), 0.35)); near.wood.box(add(p, [0, -0.7, 0]), mul(norm(tw), 0.4), [0, 0.7 + hh(f, k, 39) * 0.6, 0], mul(norm(dw), 0.08), rec0, FOL, uvAuto, null); }
      }
    }
    // roof garden and turbines
    for (const gb of [near, mid]) cap(gb.paving, R.map(p => add(p, [0, 0.3, 0])), 7);
    for (let k = 0; k < 3; k++) {
      const p = W([(k - 1) * a * 0.55, (hh(k, 40, 1) - 0.5) * b * 0.5], top + 0.3), hT = 7;
      for (const gb of [near.metal, mid.metal]) gb.cyl(p, add(p, [0, hT, 0]), 0.18, 8, rec0, M2.white, {});
      for (let bl = 0; bl < 3; bl++) { let prev = null; for (let i = 0; i <= 8; i++) { const t = i / 8, an = bl * 2 * Math.PI / 3 + t * 1.2, q = add(p, [Math.cos(an) * 1.6, 2.5 + t * 4, Math.sin(an) * 1.6]); if (prev) near.metal.beam(prev, q, 0.06, 0.25, rec0, M2.white); prev = q; } }
      for (const yy of [2.5, 6.5]) for (let bl = 0; bl < 3; bl++) { const an = bl * 2 * Math.PI / 3 + (yy > 3 ? 1.2 : 0); near.metal.beam(add(p, [0, yy, 0]), add(p, [Math.cos(an) * 1.6, yy, Math.sin(an) * 1.6]), 0.03, 0.03, rec0, M2.white); }
    }
    for (let k = 0; k < 10; k++) { const p = W([(hh(k, 41, 1) - 0.5) * a * 1.4, (hh(k, 41, 2) - 0.5) * b * 1.4], top + 0.3); near.wood.dome(p, 0.8 + hh(k, 41, 3) * 1.2, 1.2 + hh(k, 41, 4) * 2, rec0, FOL, 8, 3); }
    crownStrip(R, 0.3);
  } else if (kind === 'elevator') {
    // a space-elevator anchor: a ring station on legs, a tapering pylon, the tether climbing out of sight, a climber
    const Rt = Math.min(hw, hl) * 0.75, a = 6, yr = H0 + 22, ph = 140, tether = 2600;
    const prof = Array.from({ length: 17 }, (_, i) => { const f = i * 2 * Math.PI / 16; return [Rt + a * Math.cos(f), a * Math.sin(f)]; });
    for (const gb of [near, mid, far]) lathe(gb.masonry, [c[0], yr, c[2]], prof, gb === near ? 64 : gb === mid ? 32 : 16, rec0, MK.composite);
    for (const gb of [near, mid]) lathe(gb.glass, [c[0], yr - 1.2, c[2]], [[Rt + a + 0.05, 0], [Rt + a + 0.05, 2.4]], 64, rec0, gk);
    for (let k = 0; k < 8; k++) { const t = k * Math.PI / 4, p = [c[0] + Math.cos(t) * Rt, yr - a, c[2] + Math.sin(t) * Rt]; for (const gb of [near, mid, far]) gb.masonry.cyl([p[0], H0 - 0.5, p[2]], p, 1.6, 10, rec0, MK.concrete, {}); for (const gb of [near, mid]) gb.metal.beam([c[0] + Math.cos(t) * Rt, yr, c[2] + Math.sin(t) * Rt], [c[0] + Math.cos(t) * 10, yr + 10, c[2] + Math.sin(t) * 10], 0.8, 0.6, rec0, M2.white); }
    for (const gb of [near, mid, far]) lathe(gb.masonry, [c[0], H0 - 0.5, c[2]], [[18, 0], [12, ph * 0.4], [6, ph], [0.01, ph + 0.5]], gb === near ? 32 : 12, rec0, MK.concrete);
    for (const gb of [near, mid, far]) gb.metal.cyl([c[0], H0 + ph, c[2]], [c[0], H0 + tether, c[2]], 1.0, 8, rec0, M2.white, {});
    for (let y = H0 + ph + 150; y < H0 + tether; y += 150) { lamp(near.glass, [c[0] + 1.1, y, c[2]], 0.4); lamp(mid.glass, [c[0] + 1.2, y, c[2]], 1.0); lamp(far.glass, [c[0] + 1.3, y, c[2]], 2.0); }
    const yc = H0 + 520 + hh(4, 4, 4) * 400;
    for (const gb of [near, mid, far]) { gb.metal.cyl([c[0], yc, c[2]], [c[0], yc + 14, c[2]], 7, 12, rec0, M2.dark, { caps: true }); gb.glass.cyl([c[0], yc + 6, c[2]], [c[0], yc + 7.5, c[2]], 7.05, 12, rec0, strip(hue, 2, 1.5)); }
    void sw;
  }
}
