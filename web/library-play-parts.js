// library-play-parts.js: THE PARTS OF AN IMPORTED MODEL. Pure code, no three.js, so Node checks it. An Amazon Berkeley Objects product is one mesh with ONE baked material (610 of 612 sampled; its slot names are hashes), so its parts are found from what it looks like: the playground renders the model from five sides (web/library-play-model.js), every covered pixel is a sample { c: linear rgb, y: height 0..1 in its box, o: how far out 0..1, w }, and this clusters the colours (the lightness counts half: one fabric in light and shade stays one part) into at most four parts, then names each by where it sits and the product type: the lowest small part of a sofa is its legs, the highest of a table its top, the outermost of a picture its frame. A name, never "material_0". isModelItem(a) partFeature(rgb) -> [3] clusterParts(samples, { k, seed }) -> [{ centre, mean, share, y, o }] nameParts(parts, type) -> parts with.name dimsWords([w, h, d])
export const isModelItem = (a) => !!a && ((a.kind === 'mesh' && a.collection === 'abo') || /^abo-[A-Z0-9]{6,}$/.test(String(a.id ?? '')) || /^model[:]?/.test(String(a.playground?.client ?? '')));
/** the item a saved model element comes from (its playground.from), or the item itself */
export const modelSourceOf = (a) => (/^model[:]?/.test(String(a?.playground?.client ?? '')) && a.playground.from ? a.playground.from : a?.id ?? null);

/** the colour feature the parts are told apart by (the same sum as the shader's, library-play-model.js): sqrt of linear rgb, lightness weighted by LUMA_W */
export const LUMA_W = 0.3;
export function partFeature(c) { const p = [Math.sqrt(Math.max(0, c[0])), Math.sqrt(Math.max(0, c[1])), Math.sqrt(Math.max(0, c[2]))], Y = 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2], k = 1 - LUMA_W; return [p[0] - k * Y, p[1] - k * Y, p[2] - k * Y]; }
const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
const rng = (s) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);

/** at most k parts (default 4), largest first; MERGE: two parts closer than this in the feature are one; MIN_SHARE: a part smaller than this joins its nearest */
export const MERGE = 0.07, MIN_SHARE = 0.035;
export function clusterParts(samples, { k = 4, seed = 7, iters = 14 } = {}) {
  const S = samples.filter((s) => s && s.w > 0).map((s) => ({ ...s, f: partFeature(s.c) })); if (!S.length) return [];
  const R = rng(seed), K0 = Math.min(k + 2, S.length), C = [S[Math.floor(R() * S.length)].f.slice()];
  while (C.length < K0) {   /* k-means++ seeding, seeded: the same model gives the same parts */
    let tot = 0; const dd = S.map((s) => { const m = Math.min(...C.map((c) => d2(s.f, c))) * s.w; tot += m; return m; }); if (tot <= 1e-12) break;
    let t = R() * tot, i = 0; for (; i < dd.length - 1 && t > dd[i]; i++) t -= dd[i]; C.push(S[i].f.slice());
  }
  const assign = () => S.forEach((s) => { let b = 0, bd = Infinity; C.forEach((c, j) => { const x = d2(s.f, c); if (x < bd) { bd = x; b = j; } }); s.j = b; });
  const update = () => { const acc = C.map(() => [0, 0, 0, 0]); for (const s of S) { const a = acc[s.j]; a[0] += s.f[0] * s.w; a[1] += s.f[1] * s.w; a[2] += s.f[2] * s.w; a[3] += s.w; } acc.forEach((a, j) => { if (a[3] > 0) C[j] = [a[0] / a[3], a[1] / a[3], a[2] / a[3]]; }); };
  for (let it = 0; it < iters; it++) { assign(); update(); }
  const stats = () => { const W = S.reduce((t, s) => t + s.w, 0); return C.map((c, j) => { const m = S.filter((s) => s.j === j), w = m.reduce((t, s) => t + s.w, 0); return { j, w, share: w / W }; }); };
  for (;;) {   /* merge the closest pair while it is closer than MERGE, a part under MIN_SHARE, or more than k */
    assign(); update(); const st = stats().filter((x) => x.w > 0); const live = new Set(st.map((x) => x.j)); for (let j = C.length - 1; j >= 0; j--) if (!live.has(j)) C.splice(j, 1); if (C.length !== st.length) { assign(); update(); }
    const st2 = stats(); if (C.length <= 1) break;
    let bi = -1, bj = -1, bd = Infinity; for (let i = 0; i < C.length; i++) for (let j = i + 1; j < C.length; j++) { const x = d2(C[i], C[j]); if (x < bd) { bd = x; bi = i; bj = j; } }
    const small = st2.reduce((m, x, i) => (x.share < MIN_SHARE && (m < 0 || x.share < st2[m].share) ? i : m), -1);
    if (small >= 0) { let nj = -1, nd = Infinity; C.forEach((c, j) => { if (j !== small) { const x = d2(c, C[small]); if (x < nd) { nd = x; nj = j; } } }); const a = st2[small].w, b = st2[nj].w; C[nj] = C[nj].map((v, q) => (v * b + C[small][q] * a) / (a + b)); C.splice(small, 1); continue; }
    if (Math.sqrt(bd) < MERGE || C.length > k) { const a = st2[bi].w, b = st2[bj].w; C[bi] = C[bi].map((v, q) => (v * a + C[bj][q] * b) / (a + b)); C.splice(bj, 1); continue; }
    break;
  }
  assign(); const W = S.reduce((t, s) => t + s.w, 0);
  const out = C.map((centre, j) => { const m = S.filter((s) => s.j === j), w = m.reduce((t, s) => t + s.w, 0) || 1e-9, av = (f) => m.reduce((t, s) => t + f(s) * s.w, 0) / w;
    return { centre, mean: [av((s) => s.c[0]), av((s) => s.c[1]), av((s) => s.c[2])], share: w / W, y: av((s) => s.y), o: av((s) => s.o), lum: av((s) => 0.2126 * s.c[0] + 0.7152 * s.c[1] + 0.0722 * s.c[2]) }; });
  return out.sort((a, b) => b.share - a.share);
}

/* the part words of each interior type: roles outer (the rim), low, top, main (the largest left), small, then the others in order */
export const PART_WORDS = {
  sofa: { low: 'legs', top: 'cushions', main: 'upholstery', small: 'piping', other: ['frame', 'trim', 'accent'] },
  chair: { low: 'legs', top: 'back', main: 'seat', small: 'trim', other: ['frame', 'accent'] },
  stool: { low: 'legs', top: 'seat', main: 'frame', small: 'footrest', other: ['trim'] },
  ottoman: { low: 'legs', top: 'cushion', main: 'cover', small: 'trim', other: ['base'] },
  bed: { low: 'legs', top: 'bedding', main: 'frame', small: 'trim', other: ['headboard', 'accent'] },
  table: { low: 'legs', top: 'top', main: 'base', small: 'trim', other: ['frame', 'accent'] },
  office: { low: 'legs', top: 'top', main: 'body', small: 'handles', other: ['frame', 'panel'] },
  cabinet: { low: 'feet', top: 'top', main: 'body', small: 'handles', other: ['doors', 'trim'] },
  shelf: { low: 'feet', top: 'top', main: 'frame', small: 'trim', other: ['shelves', 'back'] },
  lamp: { low: 'base', top: 'shade', main: 'stand', small: 'fittings', other: ['trim'] },
  'light fixture': { low: 'shade', top: 'canopy', main: 'body', small: 'fittings', other: ['arms'] },
  rug: { outer: 'border', main: 'field', small: 'motif', other: ['pattern', 'accent'] },
  'wall art': { outer: 'frame', main: 'picture', small: 'detail', other: ['mat', 'accent'] },
  pillow: { outer: 'trim', main: 'cover', small: 'piping', other: ['pattern'] },
  decor: { low: 'base', main: 'body', small: 'detail', other: ['accent', 'trim'] },
};
const GENERIC = { low: 'base', top: 'top', main: 'body', small: 'detail', other: ['accent', 'trim', 'panel'] };

/** a name for each part by its place and the type's words; every part gets a different one */
export function nameParts(parts, type) {
  const V = PART_WORDS[type] ?? GENERIC, P = parts.map((p) => ({ ...p, role: null, name: null })), left = () => P.filter((p) => !p.role);
  if (P.length === 1) { P[0].role = 'whole'; P[0].name = type || 'body'; return P; }   /* one colour all over: the part is the thing itself (a sofa, a table), not "its base" */
  const avgY = P.reduce((t, p) => t + p.y * p.share, 0), avgO = P.reduce((t, p) => t + p.o * p.share, 0);
  if (P.length > 1 && V.outer) { const p = left().reduce((m, x) => (!m || x.o > m.o ? x : m), null); if (p && p.o > avgO + 0.06 && p.share < 0.5) p.role = 'outer'; }
  if (P.length > 1 && V.low) { const p = left().reduce((m, x) => (!m || x.y < m.y ? x : m), null); if (p && p.y < 0.33 && p.share < 0.45 && left().length > 1) p.role = 'low'; }
  if (V.top && left().length > 1) { const p = left().reduce((m, x) => (!m || x.y > m.y ? x : m), null); if (p && p.y > avgY + 0.12) p.role = 'top'; }
  { const p = left()[0]; if (p) p.role = 'main'; }
  { const p = left().find((x) => x.share < 0.1); if (p && V.small) p.role = 'small'; }
  const used = new Set(); for (const p of P) if (p.role) { p.name = V[p.role]; used.add(p.name); }
  const pool = [...(V.other ?? []), ...GENERIC.other, 'detail', 'accent'].filter((w) => !used.has(w));
  for (const p of P) if (!p.name) { p.name = pool.shift() ?? 'part ' + (P.indexOf(p) + 1); used.add(p.name); }
  return P;
}
export const metres = (v) => (v >= 1 ? v.toFixed(2) + ' m' : Math.round(v * 100) + ' cm');
export const dimsWords = (s) => `${metres(s[0])} wide, ${metres(s[2])} deep, ${metres(s[1])} tall`;
/** the linear rgb of a part as the hex a colour row shows (sRGB) */
export function hexOf(c) { const e = (x) => { x = Math.max(0, Math.min(1, x)); const v = x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055; return Math.round(v * 255).toString(16).padStart(2, '0'); }; return '#' + e(c[0]) + e(c[1]) + e(c[2]); }
