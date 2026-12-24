// @part job: a painted carpet's edge made natural: the rim bends, small plants reach furthest, two carpets interlock where they meet
/*
 * natural-edge.js.
 * ONE KNOB on a carpet, `naturalEdge` 0..1, carried on its area as plain data: area.nat (a disc) or area.data.nat (a painted mask: the tile workers and the split masks keep data whole) = { k, r, g }:
 * k the knob, r the tip's radius (m), g what the carpet is (its preset's id: two strokes of one g never share ground, they are one carpet). No nat, or k 0: the area as it was, to the byte.
 * Every reader of an area goes through carpet-layers.js areaOf, so the near plants, the far cards and the live grass read one edge:
 * 1 core    a plant's lean from a slow world noise, not from its own stroke's middle
 * 2 at      the mask read at a point moved by two world noises, so the rim bends, frays and leaves gaps; any, reach, stack and the bounds are padded by the most it can move (natPad)
 * 3 rim     0 inside .. 1 at the rim: the tall plants hold back from it (rimKeep) and those that stand there are lower (rimLow), so the edge steps down as a wood's does
 * 4 share   where carpets of different kinds hold one place in one tier (tierOf), a noise each decides whose it is (shareOf); each fades toward its own rim, so they interlock over the whole overlap.
 * A carpet with the knob at 0 takes no part: it keeps every plant it had. The two tiers never share: a wood keeps the meadow painted under it.
 * Pure and deterministic in world metres
 */
import { noise2e } from '../attrs/noise.js';

export const NATURAL_EDGE = { def: 0, min: 0, max: 1, step: 0.05, stroke: 0.7, label: 'Natural edge', plain: 'How freely this carpet ends: 0 keeps the brush\u2019s own outline; higher bends the edge, lets small plants reach furthest and lets it interlock with the carpets it meets',
  words: ['natural edge', 'soft border', 'ragged edge', 'interlock', 'no patchwork', 'blend carpets'] };   /* stroke: what a new painted stroke starts with */
/* bend: [the move, the noise's length] as shares of the tip's radius; top: the radius past which the bends stop growing (m). fray: small gaps in the rim zone, [their size m, how far they open]. rim: the zone's width, a share of the radius, [least, most] m */
export const NAT = { bend: [[0.42, 0.95], [0.16, 0.24]], top: 90, rim: 0.24, rimM: [1.5, 14], coreM: 45, tall: 0.92, low: 0.45, patch: [[13, 0.6], [4.5, 0.4]], fray: [1.7, 0.72], sharp: 15, fade: 1.8 };

/* a lattice hash in integers (no sin: the workers and the page agree to the bit) */
const lh = (i, j, k) => { let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1274126177)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const vn = (x, z, m, k) => noise2e(x / m, z / m, lh, k), bold = (v) => { const t = Math.max(0, Math.min(1, (v - 0.18) / 0.64)); return t * t * (3 - 2 * t); };   /* bold: value noise keeps to its middle; this uses the whole range, never past it */
export const seedOfKind = (g) => { let h = 2166136261; const s = String(g ?? ''); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h | 0; };

/** the nat of an area that has one switched on, else null */
export const natOf = (A) => { const n = A?.nat ?? A?.data?.nat ?? null; return n && n.k > 0 && n.r > 0 ? n : null; };
/** the knob's value for an area: undefined at 0, so a carpet without it is saved and keyed as before */
export const makeNat = (k, r, g) => { const v = Math.max(0, Math.min(1, +k || 0)); return v > 0 && r > 0 ? { k: +v.toFixed(3), r: +(+r).toFixed(2), g: String(g ?? '') } : undefined; };
/** the most the edge moves along one axis (m) */
export const natReach = (n) => (n ? Math.min(NAT.top, n.r) * n.k * (NAT.bend[0][0] + NAT.bend[1][0]) : 0);
/** the most the edge moves in any direction: what an area's bounds grow by */
export const natPad = (n) => (n ? natReach(n) * Math.SQRT2 + 0.01 : 0);

/* THE BENT EDGE KEPT IN BLOCKS: at and rim are worked out once a cell (half a metre, more for a wide tip) and kept by the nat (one a stroke: its layers share it, on the page and in each worker), so a dart
 * reads a number. A block is made when a place in it is first asked */
const KEPT = new WeakMap(), BN = 32, bk = (a, b) => (a + 1048576) * 2097152 + b + 1048576;
export const cellOfNat = (n) => Math.max(0.5, Math.min(2, n.r / 120));

/** an area as areaOf made it ({ at, bounds, any?, ready? }) with its natural edge. raw: the painted area's own answers; c: { cx, cz, r } its unpadded middle and reach (the old lean); out: its padded bounds.
 *  raw.ready(): is its grid here yet (a worker is sent a mask when a tile first needs it)? Until then nothing is kept and the ask goes through, so the worker hears what is missing */
export function naturalArea(raw, n, c, out) {
  const R = Math.min(NAT.top, n.r), [b1, b2] = NAT.bend, a1 = R * b1[0] * n.k * 2, a2 = R * b2[0] * n.k * 2, l1 = Math.max(2, R * b1[1]), l2 = Math.max(1, R * b2[1]), pad = natReach(n), W = Math.max(NAT.rimM[0], Math.min(NAT.rimM[1], R * NAT.rim)), h = W / 2, C = cellOfNat(n), f1 = Math.max(2 * C, NAT.fray[0]);
  let X = 0, Z = 0; const wv = (x, z, l, k) => bold(vn(x, z, l, k)) - 0.5, move = (x, z) => { X = x + wv(x, z, l1, 11) * a1 + wv(x, z, l2, 13) * a2; Z = z + wv(x, z, l1, 17) * a1 + wv(x, z, l2, 19) * a2; };
  const B = out, inB = (x, z) => { const dx = x - B.cx, dz = z - B.cz; return dx * dx + dz * dz <= B.r * B.r; }, ready = raw.ready ?? (() => true);
  /* how near the rim, 0..1: the share of eight points round the moved one (at W and W / 2) the area does not hold */
  const rimAt = () => { const g = raw.at; let q = 0; if (!(g(X + W, Z) > 0)) q++; if (!(g(X - W, Z) > 0)) q++; if (!(g(X, Z + W) > 0)) q++; if (!(g(X, Z - W) > 0)) q++; if (!q) return 0;
    if (!(g(X + h, Z + h) > 0)) q++; if (!(g(X - h, Z - h) > 0)) q++; if (!(g(X - h, Z + h) > 0)) q++; if (!(g(X + h, Z - h) > 0)) q++; return q >= 5 ? 1 : q / 5; };
  let M = KEPT.get(n); if (!M) KEPT.set(n, (M = new Map())); let lk = NaN, lb = null;
  const block = (a, b) => { const k = bk(a, b); if (k === lk) return lb; let q = M.get(k); if (!q) { q = { v: new Uint16Array(BN * BN), e: new Uint8Array(BN * BN) };
      for (let i = 0; i < BN; i++) for (let j = 0; j < BN; j++) { const x = (a * BN + i + 0.5) * C, z = (b * BN + j + 0.5) * C; if (!inB(x, z)) continue; move(x, z); const v = raw.at(X, Z); if (v > 0) { const e = rimAt(); if (e > 0 && vn(x, z, f1, 29) < e * NAT.fray[1] * n.k) continue; q.v[i * BN + j] = Math.max(1, Math.round(v * 1000)); q.e[i * BN + j] = Math.round(e * 5); } }
      M.set(k, q); } lk = k; lb = q; return q; };
  const at = (x, z) => { if (!inB(x, z)) return 0; const i = Math.floor(x / C), j = Math.floor(z / C); if (!ready()) { move((i + 0.5) * C, (j + 0.5) * C); return raw.at(X, Z); } const a = Math.floor(i / BN), b = Math.floor(j / BN); return block(a, b).v[(i - a * BN) * BN + j - b * BN] / 1000; };
  const rim = (x, z) => { if (!inB(x, z) || !ready()) return 0; const i = Math.floor(x / C), j = Math.floor(z / C), a = Math.floor(i / BN), b = Math.floor(j / BN); return block(a, b).e[(i - a * BN) * BN + j - b * BN] / 5; };
  const core = (x, z) => { const t = Math.max(0, Math.min(1, 1 - Math.min(1, Math.hypot(x - c.cx, z - c.cz) / c.r))), mid = t * t * (3 - 2 * t); return mid + (vn(x, z, NAT.coreM, 23) - mid) * n.k; };
  return { ...raw, at, rim, core, ready, nat: n, bounds: B, ...(raw.any ? { any: (x0, z0, x1, z1) => raw.any(x0 - pad - C, z0 - pad - C, x1 + pad + C, z1 + pad + C) } : {}) };
}
/** how many of a member keep standing in the rim zone (e: rim 0..1, rel: its height against the carpet's tallest, 0..1): the tall hold back, the small ones stay */
export const rimKeep = (n, e, rel) => { const v = 1 - NAT.tall * n.k * e * Math.min(1, Math.sqrt(rel)); return v * v * v; };   /* cubed: a full layer throws several darts for each plant that stands */
/** its size there against the same plant further in */
export const rimLow = (n, e) => 1 - NAT.low * n.k * e;

/* the two tiers that share ground: trees (emergent, canopy) with trees, the understorey and the ground with each other */
export const tierOf = (rank) => (rank <= 1 ? 0 : 1);
/** WHO OWNS A PLACE. areas: [{ key, tag, rank, A }] (A an areaOf answer), one a carpet and tier (tierOf). -> null (nobody shares), else share(key, x, z): what the carpet keeps of its plants there, 0..1.
 *  Every owner's claim is e^(its own noise), fading toward its own rim; a rival counts by the smaller of the two knobs, so at 0 on either side nothing is shared. The strongest stroke speaks for a kind */
export function shareOf(areas) {
  const list = [], by = new Map(), G = 32, cells = new Map(), kinds = new Set();
  for (const q of areas) { const n = q.A?.nat; if (!n) continue; const g = n.g || 'tag:' + q.tag, e = { ...q, n, g, s: seedOfKind(g), i: list.length }; kinds.add(q.rank + '|' + g); list.push(e); by.set(q.key, e); }
  if (kinds.size < 2) return null;
  for (const e of list) { const B = e.A.bounds; for (let a = Math.floor((B.cx - B.r) / G); a <= Math.floor((B.cx + B.r) / G); a++) for (let b = Math.floor((B.cz - B.r) / G); b <= Math.floor((B.cz + B.r) / G); b++) { const k = e.rank + ',' + a + ',' + b; (cells.get(k) ?? cells.set(k, []).get(k)).push(e); } }
  /* a cell with one kind has no rival: dropped, so a place there costs one lookup */
  for (const [k, L] of cells) if (L.every((e) => e.g === L[0].g)) cells.delete(k);
  const idx = new Map(); for (const [k, L] of cells) { const [r, a, b] = k.split(',').map(Number); (idx.get(r) ?? idx.set(r, new Map()).get(r)).set(bk(a, b), L); }
  if (!idx.size) return null;
  const [p1, p2] = NAT.patch, noise = (x, z, s) => vn(x, z, p1[0], s) * p1[1] + vn(x, z, p2[0], s ^ 0x5bd1) * p2[1];
  const claim = (e, x, z) => { const v = e.A.at(x, z); return v > 0 ? v * Math.exp(-NAT.fade * e.A.rim(x, z)) : 0; };
  /* kept a half-metre cell, in 16 m blocks a carpet: a fine layer throws hundreds of darts in one */
  const C = 0.5, KM = new Map();
  const ask = (me, L, x, z) => { let rival = null, mine = 0; for (const e of L) { if (e.g === me.g) continue; const w = claim(e, x, z); if (w > 0) { rival ??= new Map(); const o = rival.get(e.g); if (!o || w > o.w) rival.set(e.g, { w, e }); } }
    if (!rival) return 1; for (const e of L) if (e.g === me.g) { const w = claim(e, x, z); if (w > mine) mine = w; } if (!(mine > 0)) return 1;
    const a = mine * Math.exp(NAT.sharp * noise(x, z, me.s)); let top = 0; for (const { w, e } of rival.values()) top = Math.max(top, Math.min(1, me.n.k, e.n.k) * w * Math.exp(NAT.sharp * noise(x, z, e.s))); const t = Math.max(0, Math.min(1, (a / (a + top) - 0.3) / 0.4)); return t * t * (3 - 2 * t); };   /* the strongest rival decides, and under 0.3 nothing stands: a fine layer throws so many darts that a share of a few hundredths still filled the ground */
  return (key, x, z) => {
    const me = by.get(key); if (!me) return 1; const i = Math.floor(x / C), j = Math.floor(z / C), cx = (i + 0.5) * C, cz = (j + 0.5) * C, L = idx.get(me.rank)?.get(bk(Math.floor(cx / G), Math.floor(cz / G))); if (!L) return 1;
    for (const e of L) if (!e.A.ready()) return ask(me, L, cx, cz);
    const a = Math.floor(i / BN), b = Math.floor(j / BN), k = bk(a, b); let m = KM.get(me.i); if (!m) KM.set(me.i, (m = new Map())); let q = m.get(k); if (!q) { if (m.size > 1024) m.clear(); m.set(k, (q = new Float32Array(BN * BN).fill(-1))); }
    const p = (i - a * BN) * BN + j - b * BN; let v = q[p]; if (v < 0) v = q[p] = ask(me, L, cx, cz); return v;
  };
}
/** the same for a scene's layers, made once a list: [{ L, A, rank }] -> each A with its share in at (a new object; the areas with no rival come back as they are) */
export function shareAreas(rows) {
  const uniq = new Map(); for (const q of rows) if (q.A?.nat) { const k = tierOf(q.rank) + '|' + (q.tag ?? ''); if (!uniq.has(k)) uniq.set(k, { key: k, tag: q.tag, rank: tierOf(q.rank), A: q.A }); }
  const S = uniq.size > 1 ? shareOf([...uniq.values()]) : null; if (!S) return rows.map((q) => q.A);
  return rows.map((q) => { if (!q.A?.nat) return q.A; const at0 = q.A.at, key = tierOf(q.rank) + '|' + (q.tag ?? ''); return { ...q.A, at: (x, z) => { const v = at0(x, z); return v > 0 ? v * S(key, x, z) : v; } }; });
}
