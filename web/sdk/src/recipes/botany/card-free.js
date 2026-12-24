// card-free.js: THE CARD-FREE CROWN OF OUR OWN ENGINE (build.js / meshbuild.js), the species the grove engine does not draw: birch, cherry, pines, spruce, plane, cypress, willow, lemon, the palms. Our engine's leaf mesh is cards: one card a leaf (addCard: 4 vertices, u across -1..1, v along 0..1) or a curved grid (addGridCard, addBlade: fronds, fans, nu x nv vertices, u across, v along). Each card is read back as a small surface S(u, v) (bilinear over its own vertices) and the species' own leaf form (grove/leaf-crown.js FORMS, by the card's shape id in the shape table) is laid on it: a simple, palmate or compound leaf, a needle sprig, a frond's leaflets, fitted into the card's own box and bent with its surface, so the leaf stands where the card's picture of it stood. Blossom, fruit and flower-head cards are not leaves: they stay cards (the rest geometry). Pure functions, no three.js: const C = cardFreeFromCards(leafGeo, { target }) leafGeo: buildTree(...).leaf (position, normal, aUV, aWind, aCol, index) -> { position, normal, color (linear rgb), index, rest: { keepCards }, stats: { cards, grids, leafCards, kept, scale, tris, forms } }
import { SHAPES, FAMILY } from './shapes.js';
import { leafTemplates, formOf, withBacksSteps, needleSizeErr } from './grove/leaf-crown.js';

const hash = (a, b = 0) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const LEAF_FAMILIES = new Set([FAMILY.simple, FAMILY.palmate, FAMILY.needles, FAMILY.compound, FAMILY.leaflets]);
export const CARD_FREE = { target: 600000, variants: 4, maxScale: 1.6, tag: 'o1' };

/** the cards of a leaf mesh: runs of vertices from u = -1 at the lowest v to u = 1 at the highest, rows of nu -> [{ v0, nu, nv, code }] (cards that do not parse are left out and counted) */
export function cardsOf(geo) {
  const uv = geo.aUV, n = uv.length / 4, out = []; let bad = 0, i = 0;
  while (i < n) {
    let nu = 1; while (i + nu < n && uv[(i + nu) * 4] > uv[(i + nu - 1) * 4]) nu++;
    if (nu < 2 || Math.abs(uv[i * 4] + 1) > 1e-3) { bad++; i++; continue; }
    let nv = 1; while (i + nv * nu + nu - 1 < n) { const j = i + nv * nu; if (Math.abs(uv[j * 4] + 1) > 1e-3 || uv[j * 4 + 1] <= uv[(j - nu) * 4 + 1]) break; let row = true; for (let k = 1; k < nu; k++) if (Math.abs(uv[(j + k) * 4] - uv[(i + k) * 4]) > 1e-3) { row = false; break; } if (!row) break; nv++; }
    if (nv < 2) { bad++; i += nu; continue; }
    out.push({ v0: i, nu, nv, code: uv[i * 4 + 2] }); i += nu * nv;
  }
  return { cards: out, bad };
}
const famOf = (code) => Math.round(code) % 8, catOf = (code) => Math.floor(Math.round(code) / 8) % 4, shapeOf = (code) => Math.floor(Math.round(code) / 32);
/** the form a card's shape asks for (the shape row's name, or the family's stand-in) */
export function formOfCode(code) { const s = SHAPES[shapeOf(code)], f = famOf(code); return formOf(s?.name ?? (f === FAMILY.needles ? 'pine' : f === FAMILY.palmate ? 'maple' : f === FAMILY.compound ? 'ash' : 'ovate')); }

/** one piece of the form, fitted to the card frame: x across -1..1 (the outline's own share of it for a simple leaf), y along 0..1, z in card lengths; cached by form */
const PIECES = new Map();
function piecesOf(F) {
  let P = PIECES.get(F.name); if (P) return P;
  const one = F.family === 'simple' || F.family === 'palmate' ? { leaves: 1 } : F.family === 'needles' ? { leaves: 1 } : { leaves: 1 };
  const T = leafTemplates({ form: F.name, sides: 1, variants: CARD_FREE.variants, ...one, len: 1 });
  P = T.variants.map((v) => {
    const n = v.pos.length / 3; let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < n; i++) { x0 = Math.min(x0, v.pos[i * 3]); x1 = Math.max(x1, v.pos[i * 3]); y0 = Math.min(y0, v.pos[i * 3 + 1]); y1 = Math.max(y1, v.pos[i * 3 + 1]); }
    const sy = 1 / Math.max(1e-6, y1 - y0), sx = (F.family === 'simple' ? 0.92 : 0.96) / Math.max(1e-6, Math.max(-x0, x1)), cx = 0, pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = (v.pos[i * 3] - cx) * sx; pos[i * 3 + 1] = (v.pos[i * 3 + 1] - y0) * sy; pos[i * 3 + 2] = v.pos[i * 3 + 2] * sy; nrm[i * 3] = v.nrm[i * 3] / sx; nrm[i * 3 + 1] = v.nrm[i * 3 + 1] / sy; nrm[i * 3 + 2] = v.nrm[i * 3 + 2] / sy; }
    return { pos, nrm, lk: v.lk, lv: v.lv, idx: v.idx, tris: v.idx.length / 3 };
  });
  P.per = P.reduce((a, p) => a + p.tris, 0) / P.length; PIECES.set(F.name, P); return P;
}

/** the crown at once (a playground, a lone tree): cardFreeSteps run to the end */
export function cardFreeFromCards(geo, o = {}) { const g = cardFreeSteps(geo, o); let r = g.next(); while (!r.done) r = g.next(); return r.value; }
/*
 * THE CROWN IN STEPS. A wood's crown took 240 to 710 ms in one go (cypress, aleppo pine, lentisk in Node): the page froze for it. The same work as a
 * generator that yields when o.due() says its slice is spent
 */
export function* cardFreeSteps(geo, o = {}) {
  const due = o.due ?? (() => false), { cards, bad } = cardsOf(geo), target = o.target ?? CARD_FREE.target, pos = geo.position, nrm = geo.normal, col = geo.aCol, wnd = geo.aWind;
  const leaf = [], keep = [];
  for (const c of cards) { const f = famOf(c.code), cat = catOf(c.code); if (LEAF_FAMILIES.has(f) && (cat === 0 || cat === 3)) leaf.push(c); else keep.push(c); }
  /* the budget: the mean piece cost over the cards' forms; cards kept by their hashed number, the kept ones grown so the crown keeps its cover (as leaf-crown.js crownPlan) */
  let est = 0; for (const c of leaf) est += piecesOf(formOfCode(c.code)).per;
  const keepFrac = Math.min(1, target / Math.max(1, est)), scale = keepFrac >= 1 ? 1 : Math.min(o.maxScale ?? CARD_FREE.maxScale, Math.sqrt(1 / keepFrac) * 0.92);
  const P = [], N = [], C = [], I = []; let kept = 0; const forms = {};
  const S = (c, u, v) => {   /* the card's surface at (u, v): bilinear over its grid; returns [p, n] */
    const fu = (u + 1) / 2 * (c.nu - 1), fv = v * (c.nv - 1), i = Math.min(c.nu - 2, Math.max(0, Math.floor(fu))), j = Math.min(c.nv - 2, Math.max(0, Math.floor(fv))), a = fu - i, b = fv - j;
    const at = (ii, jj, arr) => { const k = (c.v0 + jj * c.nu + ii) * 3; return [arr[k], arr[k + 1], arr[k + 2]]; };
    const mix = (arr) => { const p00 = at(i, j, arr), p10 = at(i + 1, j, arr), p01 = at(i, j + 1, arr), p11 = at(i + 1, j + 1, arr); return [0, 1, 2].map((q) => (p00[q] * (1 - a) + p10[q] * a) * (1 - b) + (p01[q] * (1 - a) + p11[q] * a) * b); };
    return [mix(pos), mix(nrm)];
  };
  for (let ci = 0; ci < leaf.length; ci++) {
    if ((ci & 63) === 63 && due()) yield;
    const c = leaf[ci], r = hash(c.v0, 7); if (r >= keepFrac) continue;
    const F = formOfCode(c.code), pcs = piecesOf(F), pc = pcs[Math.floor(hash(c.v0, 11) * pcs.length) % pcs.length]; kept++; forms[F.name] = (forms[F.name] ?? 0) + 1;
    /* the card's frame at its middle: across (du), along (dv), its length; the piece grows about the card's middle by the cover scale */
    const [pA] = S(c, -1, 0.5), [pB] = S(c, 1, 0.5), [pC] = S(c, 0, 0), [pD] = S(c, 0, 1), L = Math.hypot(pD[0] - pC[0], pD[1] - pC[1], pD[2] - pC[2]) || 1e-3, W = Math.hypot(pB[0] - pA[0], pB[1] - pA[1], pB[2] - pA[2]) / 2 || 1e-3;
    const k0 = c.v0, ao = wnd ? wnd[k0 * 4 + 2] : 1, base = P.length / 3, cr = col[k0 * 4] / 255, cg = col[k0 * 4 + 1] / 255, cb = col[k0 * 4 + 2] / 255;
    const lin = (x) => Math.pow(x, 2.2), shade = 0.55 + 0.45 * Math.min(1, Math.max(0, ao)), R = lin(cr) * shade, G = lin(cg) * shade, B = lin(cb) * shade;
    const nv = pc.pos.length / 3;
    for (let q = 0; q < nv; q++) {
      const x = pc.pos[q * 3], y = pc.pos[q * 3 + 1], z = pc.pos[q * 3 + 2], u = x, v = 0.5 + (y - 0.5) * scale, uu = u * scale;
      const [p, sn] = S(c, Math.max(-1, Math.min(1, uu)), Math.max(0, Math.min(1, v))), ex = uu - Math.max(-1, Math.min(1, uu)), ey = v - Math.max(0, Math.min(1, v));
      const [pu1] = S(c, Math.min(1, Math.max(-1, uu)) + 0.02 > 1 ? 0.98 : Math.min(1, Math.max(-1, uu)) + 0.02, Math.max(0, Math.min(1, v))), [pv1] = S(c, Math.max(-1, Math.min(1, uu)), Math.min(1, Math.max(0, v)) + 0.02 > 1 ? 0.98 : Math.min(1, Math.max(0, v)) + 0.02);
      const du = [(pu1[0] - p[0]) / 0.02, (pu1[1] - p[1]) / 0.02, (pu1[2] - p[2]) / 0.02], dv = [(pv1[0] - p[0]) / 0.02, (pv1[1] - p[1]) / 0.02, (pv1[2] - p[2]) / 0.02];
      const sl = Math.hypot(...sn) || 1, nn = [sn[0] / sl, sn[1] / sl, sn[2] / sl], zz = z * L * scale;
      P.push(p[0] + du[0] * ex + dv[0] * ey + nn[0] * zz, p[1] + du[1] * ex + dv[1] * ey + nn[1] * zz, p[2] + du[2] * ex + dv[2] * ey + nn[2] * zz);
      const dul = Math.hypot(...du) || 1, dvl = Math.hypot(...dv) || 1, tx = pc.nrm[q * 3] / dul, ty = pc.nrm[q * 3 + 1] / dvl, tz = pc.nrm[q * 3 + 2] / (L * scale);   /* the inverse transpose of the card map */
      const wx = du[0] / dul * tx + dv[0] / dvl * ty + nn[0] * tz, wy = du[1] / dul * tx + dv[1] / dvl * ty + nn[1] * tz, wz = du[2] / dul * tx + dv[2] / dvl * ty + nn[2] * tz, wl = Math.hypot(wx, wy, wz) || 1;
      N.push(wx / wl, wy / wl, wz / wl);
      const h = ((pc.lk?.[q] ?? 0) + hash(c.v0, 17)) % 1, lv = pc.lv?.[q] ?? 0, warm = (h * 7.13) % 1 - 0.5, b0 = 1 + 0.08 * Math.max(0, 1 - lv * 3), yl = warm * 0.08;
      let rr = R * b0 * (1 + yl * 1.6), gg = G * b0 * (1 + yl * 0.5), bb = B * b0 * (1 - yl * 1.2); const Lm = rr * 0.3 + gg * 0.59 + bb * 0.11;
      if (h < 0.02) { rr += (Lm * 1.9 - rr) * 0.65; gg += (Lm * 1.45 - gg) * 0.65; bb += (Lm * 0.25 - bb) * 0.65; }
      C.push(rr, gg, bb);
    }
    for (const t of pc.idx) I.push(base + t);
  }
  /* o.backs adds every leaf's back face (leaf-crown.js withBacks: the same points, reversed, the normal flipped, the colour copied) */
  if (due()) yield; let position = Float32Array.from(P); if (due()) yield; let normal = Float32Array.from(N); if (due()) yield; let color = Float32Array.from(C), index = Uint32Array.from(I), backs = 0; if (due()) yield;
  if (o.backs) { const B = yield* withBacksSteps({ position: [position, 3], normal: [normal, 3], color: [color, 3] }, index, 0, due); position = B.cols.position[0]; normal = B.cols.normal[0]; color = B.cols.color[0]; index = B.index; backs = B.backs; }
  const nvAll = position.length / 3;
  return { position, normal, color, index: nvAll > 65535 ? index : Uint16Array.from(index), rest: { keepCards: keep },
    stats: { cards: cards.length, grids: cards.filter((c) => c.nu > 2 || c.nv > 2).length, unparsed: bad, leafCards: leaf.length, kept, scale: +scale.toFixed(2), tris: index.length / 3, backs, forms, sizeErr: needleSizeErr(forms) } };
}
/** the cards that stay cards (blossom, fruit, flower heads) as a leaf geometry of their own (same attributes), or null when there are none */
export function restCards(geo, keepCards) {
  if (!keepCards.length) return null; const nv = keepCards.reduce((a, c) => a + c.nu * c.nv, 0), map = new Int32Array(geo.position.length / 3).fill(-1); let k = 0;
  for (const c of keepCards) for (let q = 0; q < c.nu * c.nv; q++) map[c.v0 + q] = k++;
  const pick = (arr, w) => { if (!arr) return null; const o = new arr.constructor(nv * w); for (let i = 0; i < map.length; i++) if (map[i] >= 0) for (let q = 0; q < w; q++) o[map[i] * w + q] = arr[i * w + q]; return o; };
  const I = []; for (let t = 0; t < geo.index.length; t += 3) { const a = map[geo.index[t]], b = map[geo.index[t + 1]], c = map[geo.index[t + 2]]; if (a >= 0 && b >= 0 && c >= 0) I.push(a, b, c); }
  return { count: nv, tris: I.length / 3, position: pick(geo.position, 3), normal: pick(geo.normal, 3), aUV: pick(geo.aUV, 4), aWind: pick(geo.aWind, 4), aHinge: pick(geo.aHinge, 4), aCol: pick(geo.aCol, 4), aAxis: pick(geo.aAxis, 4), index: nv > 65000 ? Uint32Array.from(I) : Uint16Array.from(I) };
}
