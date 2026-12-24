// fit-stats.js: what a crop of a reference photo says, as numbers a recipe's fit() turns into knob values (the fit contract: sdk/src/recipes/fit.js).
// Pure JS, no three.js and no DOM: the same numbers in Node (sharp's raw RGBA) and in a page (a canvas's getImageData). Deterministic: no random draws, k-means seeded by luma quantiles.
//
//   cropStats(img, box, o) -> { box, px: [w, h], colours, dark, light, median, luma, contrast, sat, warmth, bands, figure }
//     img  { width, height, data: RGBA bytes }      box [x0, y0, x1, y1] as shares of the photo
//     colours   k-means clusters of the whole crop [{ hex, share, luma, sat, hue }], most common first
//     bands     the crop cut in o.bands (4) horizontal bands, top first: each band's median colour (land: sky, far, middle, near)
//     figure    the thing standing in the crop, told from its background (the ring of pixels at the crop's border): { share, aspect (its height / its widest row, in pixels),
//               widestAt (0 foot .. 1 top), topTaper (width at 85 % of its height / widest), footWidth (width at 10 % / widest), lean (deg, + leans right), fill (its pixels / its row spans),
//               texture (luma spread inside it), colours (its own clusters), dark, light, profile: widths of 12 rows from the foot, as shares of the widest,
//               tilt (deg, + its top leans right) and elong (long axis over short) from its principal axes, major and minor (those axes' lengths, crop px), centre [x, y] (shares of the crop),
//               thirds (its median colour in the top, middle and bottom thirds), ridges (luma peaks a middle row crosses: folds, flutes, ribs) }
//   Colour helpers: hexOf, rgbOf, lumaOf, satOf, hueOf, mixHex, shadeHex, toAlbedo, clampKnobs(schema, params).

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const rgbOf = (hex) => { const h = String(hex).replace('#', ''); return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255]; };
export const hexOf = (c) => '#' + c.map((v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join('');
export const lumaOf = (c) => { const r = typeof c === 'string' ? rgbOf(c) : c; return 0.2126 * r[0] + 0.7152 * r[1] + 0.0722 * r[2]; };
export const satOf = (c) => { const r = typeof c === 'string' ? rgbOf(c) : c, mx = Math.max(...r), mn = Math.min(...r); return mx > 0 ? (mx - mn) / mx : 0; };
export const hueOf = (c) => { const [r, g, b] = typeof c === 'string' ? rgbOf(c) : c, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (d < 1e-6) return 0; let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; return h < 0 ? h + 360 : h; };
export const mixHex = (a, b, t) => { const A = rgbOf(a), B = rgbOf(b); return hexOf(A.map((v, i) => v + (B[i] - v) * t)); };
export const shadeHex = (a, k) => hexOf(rgbOf(a).map((v) => v * k));
/** a photo's colour as a material's base colour: the photo shows albedo times light; sunlit things read about a third brighter than their albedo, shaded ones darker (lit 0..1) */
export const toAlbedo = (hex, lit = 0.7, light = null) => shadeHex(light ? whiteBalance(hex, light) : hex, 1 / (0.75 + 0.6 * lit));
/** a colour seen under a tinted light (a golden evening, a blue noon) back to how it looks under white light: each channel over the light's, by k (0.8: most of the way) */
export const whiteBalance = (hex, light, k = 0.8) => { const c = rgbOf(hex), L = rgbOf(light), m = Math.max(...L) || 1; return hexOf(c.map((v, i) => v / (1 + ((L[i] / m) - 1) * k))); };
/** knob values held inside a schema's ranges (integers rounded, enums checked), unknown keys dropped */
export function clampKnobs(schema, p) {
  const out = {};
  for (const [k, v] of Object.entries(p)) {
    const d = schema[k]; if (!d || v == null || (typeof v === 'number' && !Number.isFinite(v))) continue;
    if (d.type === 'number' || d.type === 'integer') { let x = clamp(+v, d.min ?? -1e9, d.max ?? 1e9); if (d.type === 'integer') x = Math.round(x); out[k] = +x.toFixed(4); }
    else if (d.enum) { if (d.enum.includes(v)) out[k] = v; }
    else out[k] = v;
  }
  return out;
}

/** k-means on [r, g, b] samples, k clusters seeded at luma quantiles (deterministic) */
export function kmeans(px, k = 4, iters = 10) {
  if (!px.length) return [];
  const byL = px.map((p, i) => [lumaOf(p), i]).sort((a, b) => a[0] - b[0]), C = [];
  for (let j = 0; j < k; j++) C.push(px[byL[Math.min(byL.length - 1, Math.floor(((j + 0.5) / k) * byL.length))][1]].slice());
  const lab = new Int32Array(px.length);
  for (let it = 0; it < iters; it++) {
    const S = C.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < px.length; i++) { const p = px[i]; let best = 0, bd = 1e9; for (let j = 0; j < C.length; j++) { const c = C[j], d = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2; if (d < bd) { bd = d; best = j; } } lab[i] = best; const s = S[best]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++; }
    for (let j = 0; j < C.length; j++) if (S[j][3]) C[j] = [S[j][0] / S[j][3], S[j][1] / S[j][3], S[j][2] / S[j][3]];
  }
  const n = C.map(() => 0); for (let i = 0; i < px.length; i++) n[lab[i]]++;
  return C.map((c, j) => ({ hex: hexOf(c), rgb: c, share: +(n[j] / px.length).toFixed(3), luma: +lumaOf(c).toFixed(3), sat: +satOf(c).toFixed(3), hue: Math.round(hueOf(c)) })).filter((c) => c.share > 0).sort((a, b) => b.share - a.share);
}
const median = (px) => { if (!px.length) return '#808080'; const ch = [0, 1, 2].map((k) => px.map((p) => p[k]).sort((a, b) => a - b)[px.length >> 1]); return hexOf(ch); };
/** Otsu's threshold over values in 0..1 (64 bins) */
function otsu(vals) {
  const H = new Float64Array(64); for (const v of vals) H[clamp(Math.floor(v * 63.999), 0, 63)]++;
  const N = vals.length; let sum = 0; for (let i = 0; i < 64; i++) sum += i * H[i];
  let wB = 0, sB = 0, best = 0, t = 32; for (let i = 0; i < 64; i++) { wB += H[i]; if (!wB) continue; const wF = N - wB; if (!wF) break; sB += i * H[i]; const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) ** 2; if (v > best) { best = v; t = i; } }
  return (t + 0.5) / 64;
}

export function cropStats(img, box = [0, 0, 1, 1], o = {}) {
  const W = img.width, H = img.height, D = img.data, x0 = Math.floor(clamp(box[0], 0, 1) * W), y0 = Math.floor(clamp(box[1], 0, 1) * H), x1 = Math.max(x0 + 2, Math.ceil(clamp(box[2], 0, 1) * W)), y1 = Math.max(y0 + 2, Math.ceil(clamp(box[3], 0, 1) * H));
  const cw = x1 - x0, ch = y1 - y0, step = Math.max(1, Math.round(Math.sqrt((cw * ch) / (o.samples ?? 40000)))), gw = Math.ceil(cw / step), gh = Math.ceil(ch / step);
  const at = (x, y) => { const i = (y * W + x) * 4; return [D[i] / 255, D[i + 1] / 255, D[i + 2] / 255]; };
  const grid = new Array(gw * gh), all = [];
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const p = at(Math.min(x1 - 1, x0 + i * step), Math.min(y1 - 1, y0 + j * step)); grid[j * gw + i] = p; all.push(p); }
  const colours = kmeans(all, o.k ?? 4), ls = all.map(lumaOf), lm = ls.reduce((a, b) => a + b, 0) / ls.length, contrast = Math.sqrt(ls.reduce((a, b) => a + (b - lm) ** 2, 0) / ls.length);
  const big = colours.filter((c) => c.share >= 0.08), byL = [...(big.length ? big : colours)].sort((a, b) => a.luma - b.luma);
  const nb = o.bands ?? 4, bands = []; for (let b = 0; b < nb; b++) { const r0 = Math.floor((b / nb) * gh), r1 = Math.max(r0 + 1, Math.floor(((b + 1) / nb) * gh)), px = []; for (let j = r0; j < r1; j++) for (let i = 0; i < gw; i++) px.push(grid[j * gw + i]); bands.push(median(px)); }
  const mean = [0, 1, 2].map((k) => all.reduce((a, p) => a + p[k], 0) / all.length);
  const out = { box, px: [cw, ch], colours, dark: byL[0]?.hex, light: byL[byL.length - 1]?.hex, median: median(all), mean: hexOf(mean), luma: +lm.toFixed(3), contrast: +contrast.toFixed(3), sat: +satOf(mean).toFixed(3), warmth: +(mean[0] - mean[2]).toFixed(3), bands };
  if (o.figure !== false) out.figure = figureOf(grid, gw, gh, step);
  out.tones = { warm: toneOf(all, isWarm), cool: toneOf(all, isCool) };
  return out;
}

// the crop's TONES: k-means mixes a thin subject with what is behind it (orange hair over a teal canyon averages to tan), so the warm pixels and the cool ones are read apart, each by its own luma: low (its shadows: a root, a fold), body (its median), high (its lit top: a highlight, a golden rim), peak (the 95th luma: how far it glows past the light)
const isWarm = (p) => p[0] - p[2] > 0.1 && p[0] >= p[1] && satOf(p) > 0.28 && lumaOf(p) > 0.05, isCool = (p) => (p[1] + p[2]) / 2 - p[0] > 0.03 && lumaOf(p) > 0.05;
function toneOf(all, test) {
  const px = all.filter(test); if (px.length < Math.max(12, all.length * 0.015)) return null;
  const byL = px.map((p) => [lumaOf(p), p]).sort((a, b) => a[0] - b[0]), n = byL.length, part = (a, b) => byL.slice(Math.floor(a * n), Math.max(Math.floor(a * n) + 1, Math.floor(b * n))).map((x) => x[1]);
  return { share: +(n / all.length).toFixed(3), low: median(part(0, 0.2)), body: median(part(0.3, 0.7)), high: median(part(0.85, 1)), peak: +byL[Math.min(n - 1, Math.floor(n * 0.95))][0].toFixed(3), sat: +satOf(rgbOf(median(px))).toFixed(3) };
}

/** the figure in a crop: pixels unlike the crop's border ring (k-means of the ring, distance to its nearest centre, Otsu), then its silhouette by rows */
function figureOf(grid, gw, gh, step) {
  const ring = [], rw = Math.max(1, Math.round(Math.min(gw, gh) * 0.07));
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) if (i < rw || i >= gw - rw || j < rw) ring.push(grid[j * gw + i]);   // the foot row is left out of the ring: a figure stands on it
  const bg = kmeans(ring, 3).filter((c) => c.share > 0.05).map((c) => c.rgb), dist = grid.map((p) => Math.sqrt(Math.min(...bg.map((c) => (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2))) / 1.732);
  const t = Math.max(0.06, otsu(dist)), on = dist.map((d) => d > t);
  const rows = []; for (let j = 0; j < gh; j++) { let a = -1, b = -1, n = 0; for (let i = 0; i < gw; i++) if (on[j * gw + i]) { if (a < 0) a = i; b = i; n++; } rows.push(n >= Math.max(2, gw * 0.03) ? { a, b, n, c: (a + b) / 2 } : null); }
  const live = rows.map((r, j) => (r ? j : -1)).filter((j) => j >= 0); if (live.length < 3) return { share: 0 };
  const top = live[0], foot = live[live.length - 1], hgt = foot - top + 1, wOf = (r) => (r ? r.b - r.a + 1 : 0), maxW = Math.max(...rows.map(wOf)), wAt = (f) => { const j = Math.round(foot - f * (hgt - 1)), rs = [-1, 0, 1].map((d) => wOf(rows[clamp(j + d, 0, gh - 1)])); return rs.reduce((a, b) => a + b, 0) / 3; };
  let widest = 0, wv = 0; for (let j = top; j <= foot; j++) if (wOf(rows[j]) > wv) { wv = wOf(rows[j]); widest = (foot - j) / Math.max(1, hgt - 1); }
  let sx = 0, sy = 0, sxy = 0, syy = 0, n = 0; for (let j = top; j <= foot; j++) { const r = rows[j]; if (!r) continue; const y = (foot - j), x = r.c; sx += x; sy += y; sxy += x * y; syy += y * y; n++; }
  const slope = n > 2 ? (n * sxy - sx * sy) / Math.max(1e-6, n * syy - sy * sy) : 0;
  let inside = 0, span = 0; const fpx = []; for (let j = top; j <= foot; j++) { const r = rows[j]; if (!r) continue; span += r.b - r.a + 1; inside += r.n; for (let i = r.a; i <= r.b; i++) if (on[j * gw + i]) fpx.push(grid[j * gw + i]); }
  const fl = fpx.map(lumaOf), flm = fl.reduce((a, b) => a + b, 0) / Math.max(1, fl.length), cols = kmeans(fpx, 4), big = cols.filter((c) => c.share >= 0.08), byL = [...(big.length ? big : cols)].sort((a, b) => a.luma - b.luma);
  // its principal axes (second moments of its pixels): the true lean and length of a tilted egg, which the box and the row centres miss; its colour in thirds, top first; where it sits;
  // and the ridges a row crosses in its middle (folds, flutes, ribs: luma peaks across the row)
  const A = axesOf(on, gw, gh, step);
  // the smooth part of it (low local luma spread, its largest connected piece): a bulb, an egg, a cap told from the tendrils, hair or leaves in front of it
  const lum = grid.map(lumaOf), sm = new Uint8Array(gw * gh);
  for (let j = 1; j < gh - 1; j++) for (let i = 1; i < gw - 1; i++) { const k = j * gw + i; if (!on[k]) continue; let s = 0, s2 = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const v = lum[k + dj * gw + di]; s += v; s2 += v * v; } const sd = Math.sqrt(Math.max(0, s2 / 9 - (s / 9) ** 2)); if (sd < Math.max(0.012, 0.06 * s / 9)) sm[k] = 1; }
  const comp = largestOf(sm, gw, gh), S = comp.n > 12 ? axesOf(comp.mask, gw, gh, step) : null;
  const depth = depthOf(on, gw, gh, lum);
  const thirds = [0, 1, 2].map((k) => { const r0 = top + Math.floor((k / 3) * hgt), r1 = top + Math.floor(((k + 1) / 3) * hgt), px = []; for (let j = r0; j < r1; j++) for (let i = 0; i < gw; i++) if (on[j * gw + i]) px.push(grid[j * gw + i]); return median(px); });
  let ridges = 0, nr = 0; for (let j = top + Math.floor(hgt * 0.3); j <= top + Math.floor(hgt * 0.7); j++) { const r = rows[j]; if (!r || r.b - r.a < 8) continue; const L = []; for (let i = r.a; i <= r.b; i++) L.push(lumaOf(grid[j * gw + i])); const S = L.map((_, i) => (L[Math.max(0, i - 1)] + L[i] + L[Math.min(L.length - 1, i + 1)]) / 3); let c = 0; for (let i = 2; i < S.length - 2; i++) if (S[i] > S[i - 1] && S[i] >= S[i + 1] && S[i] - Math.min(S[i - 2], S[i + 2]) > Math.max(0.006, S[i] * 0.04)) c++; ridges += c; nr++; }
  return { tilt: A.tilt, elong: A.elong, major: A.major, minor: A.minor, centre: A.centre, smooth: S && { ...S, share: +(comp.n / Math.max(1, A.n)).toFixed(3) }, thirds, ridges: +(ridges / Math.max(1, nr)).toFixed(2), share: +(fpx.length / grid.length).toFixed(3), aspect: +(hgt / Math.max(1, maxW)).toFixed(3), heightShare: +(hgt / gh).toFixed(3), widest: +widest.toFixed(3), topTaper: +(wAt(0.85) / maxW).toFixed(3), footWidth: +(wAt(0.08) / maxW).toFixed(3),
    lean: +(Math.atan(slope) * 180 / Math.PI).toFixed(2), fill: +(inside / Math.max(1, span)).toFixed(3), texture: +Math.sqrt(fl.reduce((a, b) => a + (b - flm) ** 2, 0) / Math.max(1, fl.length)).toFixed(3),
    colours: cols, dark: byL[0]?.hex, light: byL[byL.length - 1]?.hex, median: median(fpx), profile: Array.from({ length: 12 }, (_, k) => +(wAt(k / 11) / maxW).toFixed(2)), step, ...depth };
}
/*
 * a figure's depth: how its light falls from the rim to the core. Each pixel's distance in from the outline (two-pass chamfer); core = the median luma of the
 * innermost third, rim = of the outer quarter, coreRim = core / rim (a lush crown in sun: a shaded core under a glowing rim, about 0.6; a thin see-through one near 1), and holes = the share
 * of the pixels inside its outline (the outline's rows and columns both) that are background: daylight through the crown
 */
function depthOf(on, gw, gh, lum) {
  const D = new Float32Array(gw * gh), BIG = 1e6;
  for (let k = 0; k < D.length; k++) D[k] = on[k] ? BIG : 0;
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const k = j * gw + i; if (!D[k]) continue; let v = D[k]; if (i > 0) v = Math.min(v, D[k - 1] + 1); if (j > 0) v = Math.min(v, D[k - gw] + 1); if (i > 0 && j > 0) v = Math.min(v, D[k - gw - 1] + 1.414); if (i < gw - 1 && j > 0) v = Math.min(v, D[k - gw + 1] + 1.414); if (i === 0 || j === 0 || i === gw - 1) v = Math.min(v, 1); D[k] = v; }
  for (let j = gh - 1; j >= 0; j--) for (let i = gw - 1; i >= 0; i--) { const k = j * gw + i; if (!D[k]) continue; let v = D[k]; if (i < gw - 1) v = Math.min(v, D[k + 1] + 1); if (j < gh - 1) v = Math.min(v, D[k + gw] + 1); if (i < gw - 1 && j < gh - 1) v = Math.min(v, D[k + gw + 1] + 1.414); if (i > 0 && j < gh - 1) v = Math.min(v, D[k + gw - 1] + 1.414); D[k] = v; }
  let mx = 0; for (let k = 0; k < D.length; k++) if (D[k] > mx) mx = D[k];
  const med = (a) => { if (!a.length) return 0; a.sort((x, y) => x - y); return a[a.length >> 1]; }, core = [], rim = [];
  for (let k = 0; k < D.length; k++) if (on[k]) { if (D[k] >= mx * 0.62) core.push(lum[k]); else if (D[k] <= Math.max(1, mx * 0.25)) rim.push(lum[k]); }
  // holes: background pixels enclosed both across (between the row's first and last figure pixel) and up and down (between the column's)
  const ca = new Int32Array(gw).fill(-1), cb = new Int32Array(gw).fill(-1); for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) if (on[j * gw + i]) { if (ca[i] < 0) ca[i] = j; cb[i] = j; }
  let inner = 0, holes = 0; for (let j = 0; j < gh; j++) { let a = -1, b = -1; for (let i = 0; i < gw; i++) if (on[j * gw + i]) { if (a < 0) a = i; b = i; } if (a < 0) continue; for (let i = a; i <= b; i++) { if (j < ca[i] || j > cb[i]) continue; inner++; if (!on[j * gw + i]) holes++; } }
  const c = med(core), r = med(rim);
  return { core: +c.toFixed(3), rim: +r.toFixed(3), coreRim: +(c / Math.max(0.02, r)).toFixed(3), holes: +(holes / Math.max(1, inner)).toFixed(3), depthPx: +mx.toFixed(1) };
}
/*
 * A TREE'S CROWN in a crop: the ellipse inscribed in `box` (set round the crown, the trunk below it), read the same way on a photo and on a drawing of ours.
 * A pixel is a hole (daylight or the land behind seen through the crown) when its colour is near the background's (the box's corners outside the ellipse) and it is smooth (its 3 x 3 luma
 * spread under 7 %): a crown's leaves are never smooth at this size, a hill or the sky behind is. -> { cover (1 - the holes' share inside 0.85 of the radius), core (median luma inside 0.45),
 * rim (of the leaves between 0.62 and 0.95), coreRim, lit, shade, median (colours of the leaves: their lightest quarter, darkest third, all), px }
 */
export function crownStats(img, box) {
  const W = img.width, H = img.height, D = img.data, x0 = Math.floor(clamp(box[0], 0, 1) * W), y0 = Math.floor(clamp(box[1], 0, 1) * H), x1 = Math.max(x0 + 3, Math.ceil(clamp(box[2], 0, 1) * W)), y1 = Math.max(y0 + 3, Math.ceil(clamp(box[3], 0, 1) * H));
  const cw = x1 - x0, ch = y1 - y0, at = (x, y) => { const i = (y * W + x) * 4; return [D[i] / 255, D[i + 1] / 255, D[i + 2] / 255]; }, px = [], lum = new Float32Array(cw * ch), rr = new Float32Array(cw * ch), corners = [];
  for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) { const p = at(x0 + i, y0 + j), k = j * cw + i, r = Math.hypot((i + 0.5 - cw / 2) / (cw / 2), (j + 0.5 - ch / 2) / (ch / 2)); px.push(p); lum[k] = lumaOf(p); rr[k] = r; if (r > 1.08) corners.push(p); }
  const bg = corners.length > 8 ? kmeans(corners, 3).filter((c) => c.share > 0.08).map((c) => c.rgb) : [];
  // a background far from the crown's core colour (a yellow meadow behind a dark shrub, the sky) tells a hole by its colour alone, textured or not
  const coreC = []; for (let k = 0; k < px.length; k++) if (rr[k] < 0.4) coreC.push(px[k]); const cm = rgbOf(median(coreC)), apart = bg.length && Math.min(...bg.map((c) => Math.hypot(c[0] - cm[0], c[1] - cm[1], c[2] - cm[2]) / 1.732)) > 0.13;
  const hole = (k) => { if (!bg.length) return false; const p = px[k], d = Math.sqrt(Math.min(...bg.map((c) => (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2))) / 1.732; if (d > 0.07) return false; if (apart) return true;
    const i = k % cw, j = (k - i) / cw; let s = 0, s2 = 0, n = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= cw || jj >= ch) continue; const v = lum[jj * cw + ii]; s += v; s2 += v * v; n++; } return Math.sqrt(Math.max(0, s2 / n - (s / n) ** 2)) < 0.07 * Math.max(0.05, s / n); };
  let inner = 0, holes = 0; const core = [], rim = [], leaves = [];
  for (let k = 0; k < px.length; k++) { const r = rr[k]; if (r > 0.95) continue; const h = hole(k); if (r < 0.85) { inner++; if (h) holes++; } if (h) continue; leaves.push(px[k]); if (r < 0.45) core.push(lum[k]); else if (r > 0.62) rim.push(lum[k]); }
  const med = (a) => { if (!a.length) return 0; const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; }, byL = leaves.map((p) => [lumaOf(p), p]).sort((a, b) => a[0] - b[0]), nL = byL.length;
  const c = med(core), r = med(rim), part = (a, b) => median(byL.slice(Math.floor(a * nL), Math.max(Math.floor(a * nL) + 1, Math.floor(b * nL))).map((q) => q[1]));
  return { cover: +(1 - holes / Math.max(1, inner)).toFixed(3), core: +c.toFixed(3), rim: +r.toFixed(3), coreRim: +(c / Math.max(0.02, r)).toFixed(3), lit: nL ? part(0.75, 1) : null, shade: nL ? part(0, 0.33) : null, median: nL ? median(leaves) : null, around: corners.length ? median(corners) : null, px: [cw, ch] };
}
/** principal axes of a mask: tilt (deg, + its top leans right), elong (long over short), major and minor (axis lengths, px), centre [x, y] (shares), n (pixels) */
function axesOf(m, gw, gh, step) {
  let mx = 0, my = 0, n = 0; for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) if (m[j * gw + i]) { mx += i; my += j; n++; } mx /= Math.max(1, n); my /= Math.max(1, n);
  let cxx = 0, cyy = 0, cxy = 0; for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) if (m[j * gw + i]) { const dx = i - mx, dy = j - my; cxx += dx * dx; cyy += dy * dy; cxy += dx * dy; } cxx /= Math.max(1, n); cyy /= Math.max(1, n); cxy /= Math.max(1, n);
  const tr = cxx + cyy, dt = Math.sqrt(Math.max(0, (cxx - cyy) ** 2 / 4 + cxy * cxy)), l1 = tr / 2 + dt, l2 = Math.max(1e-6, tr / 2 - dt), ev = Math.abs(cxy) > 1e-9 ? [l1 - cyy, cxy] : cxx >= cyy ? [1, 0] : [0, 1];
  let ax = ev[0], ay = ev[1]; if (ay > 0) { ax = -ax; ay = -ay; }   // the axis pointing up the picture (y grows down)
  return { tilt: +(Math.atan2(ax, -ay) * 180 / Math.PI).toFixed(2), elong: +Math.sqrt(l1 / l2).toFixed(3), major: +(4 * Math.sqrt(l1) * step).toFixed(1), minor: +(4 * Math.sqrt(l2) * step).toFixed(1), centre: [+(mx / gw).toFixed(3), +(my / gh).toFixed(3)], n };
}
/** the largest 4-connected piece of a 0/1 mask -> { mask, n } */
function largestOf(m, gw, gh) {
  const lab = new Int32Array(gw * gh), st = []; let best = 0, bestN = 0, id = 0;
  for (let k0 = 0; k0 < m.length; k0++) { if (!m[k0] || lab[k0]) continue; id++; let n = 0; st.push(k0); lab[k0] = id; while (st.length) { const k = st.pop(); n++; const i = k % gw, j = (k - i) / gw; for (const q of [i > 0 ? k - 1 : -1, i < gw - 1 ? k + 1 : -1, j > 0 ? k - gw : -1, j < gh - 1 ? k + gw : -1]) if (q >= 0 && m[q] && !lab[q]) { lab[q] = id; st.push(q); } } if (n > bestN) { bestN = n; best = id; } }
  const mask = new Uint8Array(gw * gh); for (let k = 0; k < m.length; k++) if (lab[k] === best && best) mask[k] = 1; return { mask, n: bestN };
}
