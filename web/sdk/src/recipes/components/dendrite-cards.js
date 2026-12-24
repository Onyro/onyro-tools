// dendrite-cards.js: THE CROWN'S FINE BRANCHING ON CARDS. The swept bundle keeps the trunk and the first few split levels; beyond them the crown's masses are filled with fine dendritic branching drawn on small curved cards, grown from THE SAME L-system rules into a texture atlas of several variants at build time. Pure JS (Node tests, a Worker, the studio): the atlas is drawn by the caller into any 2D context (drawAtlas), the cards are plain arrays in field-ops' mesh shape plus uv. A general op: sea fans, frost, winter crowns or a mycelial mat are other knobs. const A = atlasLines(K, o) -> { tiles: [{ segs: [[x0, y0, x1, y1, width, depth],...] }], cols, rows } (tile space 0..1, the stem at the bottom middle) drawAtlas(ctx, A, px, minPx) the atlas into a 2D context of (cols x px) by (rows x px): R G B = 255, depth share (0 stem.. 1 tip), thickness share; alpha = the line's cover const A = netAtlasLines(K, o) the dendritic net (step 3), the same shape; atlasMips(A, px, make) -> every mip level redrawn; cardStems(B, K) -> the tube ends' radii const C = crownCards(B, K, o) -> { pos, nrm, uv, idx, u, v, shade, tris, cards, masses } (B: a radialBundle result; one curved card per subtree from cardLevel on) step 3: cardNet 'net' draws the atlas by netAtlasLines (space colonisation in a lobed fan, the tips fusing into their neighbours: sky through small many-sided gaps), atlasMips redraws every mip level from the lines (lines stay lines at distance, never mush), limb cards wrap the limbs from limbCardFrom up, and cardStems gives the tube ends their card's stem width so the swept limb runs on into the card's net.
import * as F from './field-ops.js';
import { flatLSystem, LBUNDLE_DEFAULTS } from './lbundle.js';   /* the same URL as the studio's import, so the module loads once */
import { FACES } from './simplify.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), DEG = Math.PI / 180;
const h3 = (a, b, c) => { let h = (a * 374761393 + b * 668265263 + c * 2147483647) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const rngOf = (seed) => { let s = ((seed >>> 0) * 2654435761 + 1013904223) >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };

/* the card knobs and their defaults */
export const CARD_DEFAULTS = {
  canopy: 'none',            // the tip hook, one option of three kinds: 'cards', 'pillows', 'cloud' (cotton candy, later)
  cardLevel: 3, cardLayers: 2, cardScale: 1.25, cardAspect: 0.95, cardBend: 0.25, puff: 0.25, masses: 6, tubeTo: 4,
  cardDepth: 6, cardVariants: 8, cardSpread: 0, cardFan: 95,
  tipCards: 0, tipCardSize: 0.35, massPull: 0.15,   // THE MASSES: the share of the finest tips carrying a card (0 off), its size (m), the pull toward its mass's middle
  // step 3: the atlas's pattern ('lsystem' step 2's sprigs | 'net' the dendritic net); the net's first line, its shortening, its shortest line, the fork angle, the curl (deg a step),
  // the pull toward the fan's outward direction, the fusing reach, the fused share, the step; the line at the fine end and the stem (all tile units)
  cardNet: 'lsystem', netLen: 0.1, netRatio: 0.8, netMinLen: 0.04, netSplit: 52, netCurl: 13, netOpen: 0.06, netJoin: 0.015, netJoinChance: 0.8, netStep: 0.006, netPipe: 2.4, cardLine: 0.0024, cardStem: 0.03,
  crownMode: 'cards', twigTo: 7, twigThick: 1, twigCount: 1.9, clusterDepth: 4, clusterVariants: 8, clusterDensity: 2.5, clusterFrom: 2, clusterScaleMin: 0.6, clusterScaleMax: 1.6, laceTris: 600000, laceSheet: 0.9,   // 'cards' (alpha-textured quads) or 'geometry' (the same net cut into opaque ribbons, dendrite-lace.js) and the triangles it may use for the whole crown
  // the limbs wrapped: cards along every line from limbCardFrom to tubeTo (per metre of line, 0 off), as tall as limbCardScale of the reach beyond them; cardOverlap: the card's foot
  // set back down its limb by this share of its height (the stem overlaps the tube's end); taperLen (m): the tube's end eased to its card's stem over this length
  limbCards: 0, limbCardFrom: 2, limbCardScale: 0.7, cardOverlap: 0.06, taperLen: 0.35, cardFollow: 0.65,   // cardFollow: with the net, how much a subtree card follows its limb's line
};

/*
 * THE DENDRITIC NET (step 3; thin branches dividing again and again, river-like confluences, nearly even thin lines at the fine end, sky through small many-sided
 * gaps, like a sea fan or a leafless tree's twig net). Per variant: a lobed fan from the stem's foot (notches between the lobes), grown by dichotomous
 * forking (every line divides in two, again and again) with fusion (a tip meeting another line joins it: anastomosis, the closed many-sided gaps, river-like confluences), then
 * smoothed. Space colonisation was tried first: Widths by the pipe model with a floor (cardLine), the stem cardStem wide.
 * -> the atlasLines shape ({ tiles: [{ segs: [[x0, y0, x1, y1, width, depth, thick]] }], cols, rows }) plus each tile's stats
 */
export function netAtlasLines(K0 = {}, o = {}) {
  const K = { ...LBUNDLE_DEFAULTS, ...CARD_DEFAULTS, ...K0 }, n = Math.max(1, Math.round(o.variants ?? K.cardVariants)), cols = Math.ceil(Math.sqrt(n * 2)), rows = Math.ceil(n / cols), tiles = [];
  for (let vi = o.from ?? 0; vi < (o.to ?? n); vi++) {
    const R = rngOf((K.seed ?? 1) * 7919 + vi * 131 + 29), foot = [0.5, 0.025], half = clamp(K.cardFan * 0.5 * (0.85 + 0.3 * R()), 25, 75) * DEG;
    const lobes = 2 + Math.floor(R() * 3), ph = R() * Math.PI * 2, depthL = 0.1 + 0.08 * R();
    // the fan's reach at angle a from the vertical: lobed (notches between), kept inside the tile
    const reach = (a) => { const t = (a + half) / (2 * half), lobe = 1 - depthL * Math.pow(Math.abs(Math.sin(Math.PI * lobes * t + ph * 0.1)), 0.6) * (t > 0.04 && t < 0.96 ? 1 : 0); return Math.min(0.95 * lobe * (0.94 + 0.06 * Math.cos(a * 2)), 0.47 / Math.max(1e-3, Math.abs(Math.sin(a)))); };
    const inside = (x, y) => { const dx = x - foot[0], dy = y - foot[1], r = Math.hypot(dx, dy), a = Math.atan2(dx, dy); return Math.abs(a) < half && r > 0.16 && r < reach(a) && y < 0.975 && x > 0.02 && x < 0.98; };
    // DICHOTOMOUS GROWTH WITH FUSION: every line runs netLen, then divides in two (netSplit degrees apart, the next length netRatio of it, never under netMinLen: the fine end
    // divides at an even pace); it curls a little as it goes and eases toward the fan's outward direction; a tip that comes within netJoin of another line (not its own nearby
    // kin) fuses into it (netJoinChance) or stops: the closed many-sided gaps and the river-like confluences; a tip leaving the fan stops (the lobed, notched rim)
    const cs = 0.03, gw = Math.ceil(1 / cs) + 2, key = (x, y) => Math.floor(x / cs) * gw + Math.floor(y / cs), grid = new Map(), P = [], par = [], joins = [];
    const add = (p, q) => { P.push(p); par.push(q); const kk = key(p[0], p[1]); (grid.get(kk) ?? grid.set(kk, []).get(kk)).push(P.length - 1); return P.length - 1; };
    const step = K.netStep, fuse = K.netJoin, kin = Math.max(fuse * 5, K.netMinLen * 1.6), split = K.netSplit * DEG, curl = K.netCurl * DEG;
    const ancestors = (i, lim) => { const s = new Set(); let a = i, d = 0; while (a >= 0 && d < lim) { s.add(a); const p = par[a]; if (p >= 0) d += Math.hypot(P[a][0] - P[p][0], P[a][1] - P[p][1]); a = p; } return s; };
    const kinOf = (S, j, lim) => { let a = j, d = 0; while (a >= 0 && d < lim) { if (S.has(a)) return true; const p = par[a]; if (p >= 0) d += Math.hypot(P[a][0] - P[p][0], P[a][1] - P[p][1]); a = p; } return false; };
    let at = add(foot.slice(), -1); for (let s = 0; s < Math.round(0.14 / step); s++) at = add([foot[0], P[at][1] + step], at);
    // a tip: [node, heading (rad from vertical), length left to the fork, this line's length]
    let live = []; { const h = (R() - 0.5) * 0.2, L0 = K.netLen; live.push([at, h - split * 0.5, L0, L0], [at, h + split * 0.5, L0, L0]); }
    for (let it = 0; it < 900 && live.length; it++) {
      const next = [];
      for (const [ni, h0, left, len] of live) {
        const q = P[ni], rx = q[0] - foot[0], ry = q[1] - foot[1], ra = Math.atan2(rx, ry);
        let h = h0 + (R() - 0.5) * curl + (ra - h0) * K.netOpen; const np = [q[0] + Math.sin(h) * step, q[1] + Math.cos(h) * step];
        if (!inside(np[0], np[1]) && Math.hypot(np[0] - foot[0], np[1] - foot[1]) > 0.2) continue;
        // fusion: the nearest line point within reach that is not close kin
        const gx = Math.floor(np[0] / cs), gy = Math.floor(np[1] / cs); let bj = -1, bd = fuse, S = null;
        for (let ix = gx - 1; ix <= gx + 1; ix++) for (let iy = gy - 1; iy <= gy + 1; iy++) for (const j of grid.get(ix * gw + iy) ?? []) { const d = Math.hypot(P[j][0] - np[0], P[j][1] - np[1]); if (d >= bd) continue; S ??= ancestors(ni, kin); if (S.has(j) || kinOf(S, j, kin)) continue; bd = d; bj = j; }
        if (bj >= 0) { if (R() < K.netJoinChance) joins.push([ni, bj]); continue; }
        const k = add(np, ni), l2 = left - step;
        if (l2 > 0) { next.push([k, h, l2, len]); continue; }
        const nl = Math.max(K.netMinLen, len * K.netRatio) * (0.8 + 0.4 * R()), sk = (R() - 0.5) * split * 0.35, sp = split * (0.75 + 0.5 * R());
        next.push([k, h - sp * 0.5 + sk, nl, nl], [k, h + sp * 0.5 + sk, nl, nl]);
      }
      live = next;
    }
    // smooth (the fused ends held), then the depth along the lines
    const S = F.subdivideSmooth({ pts: P.map((p) => [p[0], p[1], 0]), parent: par }, { spacing: step * 0.8, iterations: 2, amount: 0.4, pin: new Set(joins.flat()) }), pts = S.pts, parent = S.parent, N = pts.length;
    const { tips } = F.retip(parent), dist = new Float64Array(N), order = [...Array(N).keys()];
    const dOf = (i) => { const st = []; let j = i; while (j > 0 && !dist[j] && parent[j] >= 0) { st.push(j); j = parent[j]; } while (st.length) { const k = st.pop(), p = parent[k]; dist[k] = dist[p] + Math.hypot(pts[k][0] - pts[p][0], pts[k][1] - pts[p][1]) + 1e-9; } return dist[i]; };
    let dmax = 1e-9; for (const i of order) dmax = Math.max(dmax, dOf(i));
    // widths: the pipe model from the stem, floored at the fine line; the thickness share for colour (0 fine .. 1 stem)
    const tR = Math.max(1, tips[0]), wOf = (i) => Math.max(K.cardLine, K.cardStem * Math.pow(Math.max(1, tips[i]) / tR, 1 / K.netPipe)), thOf = (w) => clamp((w - K.cardLine) / Math.max(1e-6, K.cardStem - K.cardLine), 0, 1);
    const segs = [];
    for (let i = 0; i < N; i++) { const p = parent[i]; if (p < 0) continue; const w = wOf(i); segs.push([pts[p][0], pts[p][1], pts[i][0], pts[i][1], w, dist[i] / dmax, thOf(w)]); }
    for (const [i, j] of joins) { const w = K.cardLine * 1.05; segs.push([pts[i][0], pts[i][1], pts[j][0], pts[j][1], w, Math.max(dist[i], dist[j]) / dmax, 0]); }
    segs.sort((a, b) => b[4] - a[4]); tiles.push({ segs, stats: { nodes: N, joins: joins.length, tips: tR } });
  }
  return { tiles, cols, rows, net: true };
}

/** every mip level of the atlas drawn again from its lines (lines stay lines at distance: a line thinner than minPx is drawn minPx wide, its alpha eased down), px the level 0
 * tile; make(w, h) -> a canvas. -> [canvas level 0, level 1, ...] down to tiles of `minTile` px (texture.mipmaps, generateMipmaps off) */
export function atlasMips(A, px, make, o = {}) {
  const out = [], minTile = o.minTile ?? 8, minPx = o.minPx ?? 0.9;
  for (let p = px; p >= minTile; p = Math.floor(p / 2)) { const c = make(A.cols * p, A.rows * p); drawAtlas(c.getContext('2d'), A, p, minPx); out.push(c); }
  return out;
}

/** several variants of one small flat L-system, the bundle's own rules (curved forks, lift, smoothing), each fitted into a unit tile; -> segments with width (tile units) and depth share */
export function atlasLines(K0 = {}, o = {}) {
  const K = { ...LBUNDLE_DEFAULTS, ...CARD_DEFAULTS, ...K0 }, n = Math.max(1, Math.round(o.variants ?? K.cardVariants)), cols = Math.ceil(Math.sqrt(n * 2)), rows = Math.ceil(n / cols), tiles = [];
  for (let vi = o.from ?? 0; vi < (o.to ?? n); vi++) {
    const seed = (K.seed ?? 1) * 7919 + vi * 131 + 17;
    const L = flatLSystem({ ...K, trunk: 0.08, trunkPts: 4, limbs: 2 + (vi % 3), fan: K.cardFan * (0.8 + 0.4 * h3(seed, 1, 1)), depth: Math.round(K.cardDepth), spread: K.cardSpread || K.spread,
      limbLen: 0.32, limbSeg: 5, seg: 3, bend: (h3(seed, 2, 2) - 0.5) * 16, flat: 0, peel: 0.5 }, seed);
    let pts = L.pts.map((p) => [p[0], p[1], 0]), parent = L.parent.slice(), level = L.level.slice();
    if (K.wind > 0) F.liftSettle({ pts, parent }, { lift: K.wind * 0.35, p: K.windP, falloff: K.windFalloff, iterations: K.windIter });
    const S = F.subdivideSmooth({ pts, parent }, { spacing: 0.012, iterations: 3, amount: 0.5 }); pts = S.pts; parent = S.parent; level = S.from.map((k) => level[k]);
    const { tips } = F.retip(parent);
    // the tile: the stem's foot at the bottom middle, the whole fitted with a margin, the aspect kept
    let mnx = Infinity, mxx = -Infinity, mny = Infinity, mxy = -Infinity; for (const p of pts) { mnx = Math.min(mnx, p[0]); mxx = Math.max(mxx, p[0]); mny = Math.min(mny, p[1]); mxy = Math.max(mxy, p[1]); }
    const half = Math.max(Math.abs(mnx), Math.abs(mxx)), s = 0.94 / Math.max(2 * half, mxy - mny), ox = 0.5, oy = 0.02;
    let dmax = 1e-9; const dist = new Float64Array(pts.length);
    const dOf = (i) => { const st = []; let j = i; while (j >= 0 && !dist[j] && parent[j] >= 0) { st.push(j); j = parent[j]; } while (st.length) { const k = st.pop(), p = parent[k]; dist[k] = dist[p] + Math.hypot(pts[k][0] - pts[p][0], pts[k][1] - pts[p][1]) + 1e-9; } return dist[i]; };
    for (let i = 0; i < pts.length; i++) dmax = Math.max(dmax, dOf(i));
    const segs = [];
    for (let i = 0; i < pts.length; i++) { const p = parent[i]; if (p < 0) continue; const w = (o.rTip ?? 0.0018) * Math.pow(Math.max(1, tips[i]), 1 / (K.pipe ?? 2.3)) * 2 * s; segs.push([ox + pts[p][0] * s, oy + (pts[p][1] - mny) * s, ox + pts[i][0] * s, oy + (pts[i][1] - mny) * s, w, dist[i] / dmax]); }
    segs.sort((a, b) => b[4] - a[4]); tiles.push({ segs, level });
  }
  return { tiles, cols, rows };
}

/** the atlas into a 2D context (a canvas of cols x px by rows x px): lines thick first, the depth share in green, cover in alpha */
export function drawAtlas(ctx, A, px = 256, minPx = null, part = null) {
  if (!part || (part.tile === 0 && part.s0 === 0)) ctx.clearRect(0, 0, A.cols * px, A.rows * px); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  A.tiles.forEach((t, k) => {
    if (part && k !== part.tile) return;
    const cx = (k % A.cols) * px, cy = Math.floor(k / A.cols) * px;
    for (const [x0, y0, x1, y1, w, d, th = 0] of part ? t.segs.slice(part.s0, part.s1) : t.segs) {
      ctx.strokeStyle = `rgb(255,${Math.round(clamp(d, 0, 1) * 255)},${Math.round(clamp(th, 0, 1) * 255)})`;
      if (minPx == null) { ctx.globalAlpha = 1; ctx.lineWidth = Math.max(1.6, w * px * 1.5); }   /* step 2's sprigs, as drawn then */
      else { const wp = w * px; ctx.lineWidth = Math.max(minPx, wp); ctx.globalAlpha = wp >= minPx ? 1 : Math.pow(wp / minPx, 0.4); }
      ctx.beginPath(); ctx.moveTo(cx + x0 * px, cy + (1 - y0) * px); ctx.lineTo(cx + x1 * px, cy + (1 - y1) * px); ctx.stroke();
    }
  });
  ctx.globalAlpha = 1;
}

/*
 * THE ATLAS IN SLICES: the same lines and the same strokes as atlasLines + drawAtlas on every mip, as a generator that yields after each small
 * piece (one variant's lines; at most `chunk` strokes of one tile on one mip), the smallest mip first so the cards have a lowest-ready level early; the mip's clear comes with its first
 * chunk. mips: [{ ctx, px }, ...] level 0 first. -> yields { kind: 'lines'|'draw', mip?, strokes? }; returns A when done. Run it with a time budget a frame (atlasPump).
 */
export function* atlasSteps(K, net, mips, o = {}) {
  const n = Math.max(1, Math.round(o.variants ?? 8)), cols = Math.ceil(Math.sqrt(n * 2)), rows = Math.ceil(n / cols), chunk = o.chunk ?? 60, A = { tiles: [], cols, rows };
  for (let vi = 0; vi < n; vi++) { A.tiles[vi] = (net ? netAtlasLines : atlasLines)(K, { variants: n, from: vi, to: vi + 1 }).tiles[0]; yield { kind: 'lines' }; }
  for (let m = mips.length - 1; m >= 0; m--) for (let k = 0; k < n; k++) {
    const N = A.tiles[k].segs.length;
    for (let s0 = 0; s0 < Math.max(N, 1); s0 += chunk) { drawAtlas(mips[m].ctx, A, mips[m].px, net ? 1.1 : null, { tile: k, s0, s1: s0 + chunk }); yield { kind: 'draw', mip: m, strokes: Math.min(chunk, N - s0) }; }
  }
  return A;
}

/** runs a generator in slices: next() until budgetMs has passed (at least once), the rest on the next animation frame, or after fallbackMs by a timer when no frame comes (a covered or hidden
 * window: rAF is idle there, the atlas must still finish); onDone(A) at the end; cancel() stops it */
export function atlasPump(gen, onDone, o = {}) {
  const now = o.now ?? (() => performance.now()), raf = o.raf ?? ((f) => requestAnimationFrame(f)), later = o.later ?? ((f, ms) => setTimeout(f, ms)), unlater = o.unlater ?? ((t) => clearTimeout(t)), fb = o.fallbackMs ?? 100, budget = o.budgetMs ?? 8; let dead = false;
  const schedule = () => { let fired = false, t = null; const go = () => { if (fired) return; fired = true; if (t != null) unlater(t); tick(); }; raf(go); t = later(go, fb); };
  const tick = () => {
    if (dead) return; const t0 = now();
    for (;;) { const r = gen.next(); if (r.done) { onDone(r.value); return; } if (now() - t0 >= budget) break; }
    schedule();
  };
  schedule();
  return { cancel() { dead = true; } };
}

/**
 * THE CARDS: every subtree that starts at cardLevel (and, with cardLayers 2, at the level after it too) gets one curved card, its foot on the subtree's first point, standing along the
 * subtree's flow (its first point to its middle), as tall as the subtree reaches (x cardScale), facing out of its crown mass (the copies grouped round the ring into `masses`, each mass a
 * dome round its middle, pushed out by `puff` so the masses round out with notches between); bent like a shell (cardBend). -> one mesh, uv into the atlas tile of a hashed variant.
 */
export function crownCards(B, K0 = {}, o = {}) {
  const K = { ...LBUNDLE_DEFAULTS, ...CARD_DEFAULTS, ...K0 }, P = B.net.pts, par = B.net.parent, lev = B.level, N = P.length, L0 = Math.max(1, Math.round(K.cardLevel)), layers = Math.max(1, Math.round(K.cardLayers));
  const nCopies = Math.max(1, Math.round(K.count)), M = clamp(Math.round(K.masses), 1, nCopies), massOf = (i) => Math.floor((B.copy[i] * M) / nCopies), cols = o.cols ?? 4, rows = o.rows ?? 2, nv = Math.max(1, o.variants ?? K.cardVariants);
  // the masses' middles: the mean of each mass's points from the card level on
  const mc = Array.from({ length: M }, () => [0, 0, 0, 0]);
  for (let i = 0; i < N; i++) if (lev[i] >= L0 && !B.trunkOf[i]) { const m = mc[massOf(i)]; m[0] += P[i][0]; m[1] += P[i][1]; m[2] += P[i][2]; m[3]++; }
  for (const m of mc) if (m[3]) { m[0] /= m[3]; m[1] /= m[3]; m[2] /= m[3]; }
  const pos = [], nrm = [], uv = [], U = [], V = [], S = [], idx = []; let cards = 0, tipCards = 0, limbCards = 0; const NET = K.cardNet === 'net';
  const tol = FACES.reduce && o.tol > 0 ? o.tol : 0, LACE = o.lace ? [] : null;
  /** one curved card: its foot at R (or its middle there, centred; or set back by a share of its height), standing toward c, facing out of the mass middle m, ext tall; key and layer
   * seed its variant, turn and flip; onLine: the foot stays on its line (no puff), so the card's stem runs on from the limb */
  const card = (R, c, m, ext, key, layer, centred = false, onLine = false) => {
    const back = centred === true ? 0.5 : +centred || 0;
    let up = [c[0] - R[0], c[1] - R[1], c[2] - R[2]]; const ul = Math.hypot(...up); if (ul < 1e-6) return false; up = up.map((x) => x / ul);
    let out = [R[0] + up[0] * ext * 0.5 - m[0], R[1] + up[1] * ext * 0.5 - m[1], R[2] + up[2] * ext * 0.5 - m[2]]; const od = up[0] * out[0] + up[1] * out[1] + up[2] * out[2]; out = [out[0] - od * up[0], out[1] - od * up[1], out[2] - od * up[2]];
    let ol = Math.hypot(...out); if (ol < 1e-5) { out = Math.abs(up[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; const d2 = up[0] * out[0] + up[1] * out[1] + up[2] * out[2]; out = [out[0] - d2 * up[0], out[1] - d2 * up[1], out[2] - d2 * up[2]]; ol = Math.hypot(...out); }
    out = out.map((x) => x / ol); const side = [up[1] * out[2] - up[2] * out[1], up[2] * out[0] - up[0] * out[2], up[0] * out[1] - up[1] * out[0]];
    const turn = (h3(key, layer, 5) - 0.5) * 0.5, cs = Math.cos(turn), sn = Math.sin(turn), sd = side.map((x, k) => x * cs + out[k] * sn), nn = out.map((x, k) => x * cs - side[k] * sn);
    const h = ext, w = ext * K.cardAspect, foot = R.map((x, k) => x + (onLine ? 0 : nn[k] * K.puff * ext * 0.5) - up[k] * h * back), vi = Math.floor(h3(key, layer, 9) * nv), tu = (vi % cols) / cols, tv = 1 - (Math.floor(vi / cols) + 1) / rows;   /* a canvas texture is flipped: the atlas's top row is the top of uv */
    const base = pos.length / 3, flip = h3(key, layer, 13) < 0.5 ? -1 : 1;
    if (LACE) { LACE.push({ foot, sd, up, nn, w, h, flip, vi, ext, key, layer, mass: m }); return true; }
    // a card is split across only where its bend strays more than o.tol from flat, and along only where its puff does (else one quad that way)
    const sx = tol > 0 && K.cardBend * w * 0.5 <= tol ? 1 : 2, sy = tol > 0 && K.puff * ext * 0.3 <= tol ? 1 : 2;
    for (let yy = 0; yy <= sy; yy++) for (let xx = 0; xx <= sx; xx++) {
      const fx = xx / sx - 0.5, fy = yy / sy, bend = -K.cardBend * (fx * fx * 4) * w * 0.5 + K.puff * ext * 0.5 * Math.sin(Math.PI * fy) * 0.6;
      pos.push(...[0, 1, 2].map((k) => foot[k] + sd[k] * fx * w * flip + up[k] * fy * h + nn[k] * bend));
      const tn = [nn[0] + sd[0] * fx * K.cardBend * 2 * flip, nn[1] + sd[1] * fx * K.cardBend * 2 * flip, nn[2] + sd[2] * fx * K.cardBend * 2 * flip], tl = Math.hypot(...tn); nrm.push(tn[0] / tl, tn[1] / tl, tn[2] / tl);
      uv.push(tu + (fx + 0.5) / cols, tv + fy / rows); U.push(0.55 + 0.45 * fy); V.push(1); S.push(0.95);
    }
    for (let yy = 0; yy < sy; yy++) for (let xx = 0; xx < sx; xx++) { const a = base + yy * (sx + 1) + xx, W = sx + 1; idx.push(a, a + 1, a + 1 + W, a, a + 1 + W, a + W); }
    return true;
  };
  // 1. THE SUBTREE CARDS: one per subtree from cardLevel on, along the subtree's flow
  for (let layer = 0; layer < layers; layer++) {
    const acc = subtreesAt(B, L0 + layer);
    for (const [r, a] of acc) {
      if (a[3] < 3) continue; const ext = a[4] * K.cardScale * (layer ? 0.8 : 1); if (ext < 1e-3) continue; const c = [a[0] / a[3], a[1] / a[3], a[2] / a[3]];
      if (NET && par[r] >= 0) {   // step 3: the card stands along its limb (the stem runs on from the tube's end), turned toward its subtree's middle by a share
        const t = unit(sub(P[r], P[par[r]])), toC = unit(sub(c, P[r])), f = clamp(K.cardFollow ?? 0.65, 0, 1), up = unit(t.map((x, k) => x * f + toC[k] * (1 - f)));
        if (card(P[r], P[r].map((x, k) => x + up[k]), mc[massOf(r)], ext, r, layer, layer ? 0 : K.cardOverlap, !layer)) cards++;
      } else if (card(P[r], c, mc[massOf(r)], ext, r, layer)) cards++;
    }
  }
  // 1b. THE LIMBS WRAPPED: cards along every line from limbCardFrom to tubeTo, each standing along its limb and leaning out of its mass, as tall as a share of the reach still beyond it, so the net rises off the limbs and they vanish into it
  if (K.limbCards > 0) {
    const { dist, far } = reachOf(B), lf = Math.round(K.limbCardFrom), lt = Math.round(K.tubeTo);
    for (let i = 0; i < N; i++) {
      const p = par[i]; if (p < 0 || B.trunkOf[i] || lev[i] < lf || lev[i] > lt) continue; const hop = Math.hypot(P[i][0] - P[p][0], P[i][1] - P[p][1], P[i][2] - P[p][2]);
      if (h3(i, 11, 3) >= K.limbCards * hop) continue; const m = mc[massOf(i)], t = unit(sub(P[i], P[p])), ou = unit(sub(P[i], m));
      const up = unit([0, 1, 2].map((k) => t[k] * 0.6 + ou[k] * 0.4 + (k === 1 ? 0.15 : 0))), ext = clamp((far[i] - dist[i]) * K.limbCardScale, 0.12, 1.6) * (0.75 + 0.5 * h3(i, 11, 4));
      if (card(P[i], P[i].map((x, k) => x + up[k]), m, ext, i, 8, K.cardOverlap, true)) { cards++; limbCards++; }
    }
  }
  // 2. THE MASSES (tipCards > 0): a share of the finest tips each carries a card centred on it, facing out of its mass and drawn toward the mass's middle by massPull, so each mass rounds into a dense dome of fine branching with notches between the masses
  if (K.tipCards > 0) {
    const isTip = B.net.isTip, pull = clamp(K.massPull ?? 0, 0, 0.9);
    for (let i = 0; i < N; i++) {
      if (!isTip[i] || B.trunkOf[i] || h3(i, 7, 7) >= K.tipCards) continue; const m = mc[massOf(i)], p = par[i] >= 0 ? P[par[i]] : P[i];
      const R = [0, 1, 2].map((k) => P[i][k] + (m[k] - P[i][k]) * pull), d = [P[i][0] - p[0], P[i][1] - p[1], P[i][2] - p[2]], dl = Math.hypot(...d) || 1, ou = [P[i][0] - m[0], P[i][1] - m[1], P[i][2] - m[2]], oul = Math.hypot(...ou) || 1;
      const dir = [0, 1, 2].map((k) => d[k] / dl * 0.5 + ou[k] / oul * 0.5 + (k === 1 ? 0.35 : 0)), ext = K.tipCardSize * (0.65 + 0.7 * h3(i, 7, 8));
      if (card(R, R.map((x, k) => x + dir[k]), m, ext, i, 7, true)) { cards++; tipCards++; }
    }
  }
  if (LACE) return { frames: LACE, cards, tipCards, limbCards, masses: M, tris: 0 };
  return { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), uv: Float32Array.from(uv), u: Float32Array.from(U), v: Float32Array.from(V), shade: Float32Array.from(S), idx: Uint32Array.from(idx), tris: idx.length / 3, cards, tipCards, limbCards, masses: M };
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** the subtrees that start at level Lv (the first point whose parent is below it): Map(root -> [sum x, sum y, sum z, count, the farthest point's distance from the root]) */
export function subtreesAt(B, Lv) {
  const P = B.net.pts, par = B.net.parent, lev = B.level, N = P.length, root = new Int32Array(N).fill(-2);
  const rootOf = (i) => { if (root[i] !== -2) return root[i]; const st = []; let j = i, r = -1; while (j >= 0) { if (root[j] !== -2) { r = root[j]; break; } if (lev[j] < Lv) { r = -1; break; } st.push(j); const p = par[j]; if (p < 0 || lev[p] < Lv) { r = j; break; } j = p; } for (const k of st) root[k] = r; return r; };
  const acc = new Map();
  for (let i = 0; i < N; i++) { if (lev[i] < Lv) continue; const r = rootOf(i); if (r < 0) continue; let a = acc.get(r); if (!a) acc.set(r, (a = [0, 0, 0, 0, 0])); a[0] += P[i][0]; a[1] += P[i][1]; a[2] += P[i][2]; a[3]++; a[4] = Math.max(a[4], Math.hypot(P[i][0] - P[r][0], P[i][1] - P[r][1], P[i][2] - P[r][2])); }
  return acc;
}
/** each point's distance along the lines from the foot and the farthest such distance at or beyond it (its reach is far - dist) */
export function reachOf(B) {
  const P = B.net.pts, par = B.net.parent, N = P.length, dist = new Float64Array(N), done = new Uint8Array(N), far = new Float64Array(N);
  for (let i = 0; i < N; i++) { const st = []; let j = i; while (j >= 0 && !done[j]) { st.push(j); j = par[j]; } while (st.length) { const k = st.pop(), p = par[k]; dist[k] = p >= 0 ? dist[p] + Math.hypot(P[k][0] - P[p][0], P[k][1] - P[p][1], P[k][2] - P[p][2]) : 0; done[k] = 1; } }
  const by = [...Array(N).keys()].sort((a, b) => dist[b] - dist[a]); for (const i of by) { far[i] = Math.max(far[i], dist[i]); if (par[i] >= 0) far[par[i]] = Math.max(far[par[i]], far[i]); }
  return { dist, far };
}
/*
 * THE SEAM (step 3): the radius each tube end should taper to, so the swept limb runs on into its cards' stems (the cards' stems by the pipe model where two or three leave one end):
 * Map(the tube's last point -> radius).
 */
export function cardStems(B, K0 = {}) {
  const K = { ...LBUNDLE_DEFAULTS, ...CARD_DEFAULTS, ...K0 }, par = B.net.parent, out = new Map(), pp = K.pipe ?? 2.3; if (K.cardNet !== 'net') return out;
  for (const [r, a] of subtreesAt(B, Math.max(1, Math.round(K.cardLevel)))) { const e = par[r]; if (e < 0 || a[3] < 3) continue; const rs = 0.5 * K.cardStem * a[4] * K.cardScale * K.cardAspect; out.set(e, (out.get(e) ?? 0) + Math.pow(rs, pp)); }
  for (const [e, s] of out) out.set(e, Math.pow(s, 1 / pp));
  return out;
}
