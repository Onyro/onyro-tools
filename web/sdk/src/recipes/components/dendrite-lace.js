// dendrite-lace.js: THE CROWN'S LACE AS REAL GEOMETRY. The cards of dendrite-cards.js are quads that carry a net in an alpha texture (alpha to coverage), which the r187 meshlet pipeline never takes. This module cuts the same net out of its atlas lines: every atlas tile (the net that crownCards maps on a card) becomes a SPRIG, a handful of ribbon chains in tile space, at several detail levels, and each card of the crown is replaced by the sprig level its size has the triangles for. Opaque, FrontSide (each ribbon is a front and a back face so a lace seen from inside the dome still shows), smooth normals (the card's own surface normal), and the vertex attributes the coral look reads: u = the depth share along the net (0 stem.. 1 tip), v = the thickness share, shade = the glow ramp up the card. const S = laceSprigs(A, o) A: atlasLines / netAtlasLines result -> { tiles: [{ levels: [{ tris, chains: [{ pts: [[x, y, w, d, th]] }] }] }], levelTris } const L = laceBuild(cards, S, K, o) cards: crownCards' frames (o.lace branch) -> { pos, nrm, u, v, shade, xs, idx, tris, cards, dropped, levels } (field-ops' mesh shape, no uv) A budget in triangles (K.laceTris) is split by card size (area): lambda triangles per unit of card area, found by bisection, so the biggest cards carry the finest sprigs and the finest tip cards, too small for a ribbon, thin out by a hashed share (never all at once, never a hole). Pure JS (Node tests, the bundle Worker).
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const h3 = (a, b, c) => { let h = (a * 374761393 + b * 668265263 + c * 2147483647) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/** the triangles each detail level aims at, and the Douglas-Peucker tolerance (tile units) that simplifies its chains */
export const LACE_LEVELS = [{ tris: 14, eps: 0.07 }, { tris: 36, eps: 0.045 }, { tris: 90, eps: 0.03 }, { tris: 220, eps: 0.018 }, { tris: 520, eps: 0.011 }, { tris: 1200, eps: 0.006 }, { tris: 2800, eps: 0.004 }];

const key = (x, y) => x.toFixed(6) + ',' + y.toFixed(6);
/** a tile's segments as chains between forks, tips and joins: [{ pts: [[x, y, w, d, th]...], cov }] (w the width of the edge to the next point, averaged at the points) */
function chainsOf(segs) {
  const nodes = new Map(), edges = [];
  const nodeAt = (x, y) => { const k = key(x, y); let n = nodes.get(k); if (!n) nodes.set(k, (n = { x, y, e: [] })); return n; };
  for (const [x0, y0, x1, y1, w, d, th = 0] of segs) {
    const a = nodeAt(x0, y0), b = nodeAt(x1, y1); if (a === b) continue;
    const e = { a, b, w, d, th, used: false }; edges.push(e); a.e.push(e); b.e.push(e);
  }
  const chains = [];
  const walk = (n0, e0) => {
    const pts = [[n0.x, n0.y, e0.w, e0.d, e0.th]]; let n = n0, e = e0;
    for (;;) {
      e.used = true; const m = e.a === n ? e.b : e.a; pts.push([m.x, m.y, e.w, e.d, e.th]);
      if (m.e.length !== 2) break; const nx = m.e[0] === e ? m.e[1] : m.e[0]; if (nx.used) break; n = m; e = nx;
    }
    // the width at a point: the mean of the edges either side (the first and last take their own edge)
    for (let i = 1; i < pts.length - 1; i++) { pts[i][2] = (pts[i][2] + pts[i + 1][2]) * 0.5; pts[i][3] = Math.max(pts[i][3], pts[i + 1][3]); pts[i][4] = Math.max(pts[i][4], pts[i + 1][4]); }
    if (pts.length > 1) pts[pts.length - 1][2] = pts[pts.length - 2][2];
    return pts;
  };
  for (const n of nodes.values()) if (n.e.length !== 2) for (const e of n.e) if (!e.used) chains.push(walk(n, e));
  for (const e of edges) if (!e.used) chains.push(walk(e.a, e));
  return chains;
}
/** Douglas-Peucker on a chain (x, y only), the kept points carry their width, depth and thickness */
function rdp(pts, eps) {
  const n = pts.length; if (n <= 2) return pts.slice(); const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1; const st = [[0, n - 1]];
  while (st.length) {
    const [a, b] = st.pop(); if (b <= a + 1) continue; const ax = pts[a][0], ay = pts[a][1], dx = pts[b][0] - ax, dy = pts[b][1] - ay, L = Math.hypot(dx, dy) || 1e-9; let dm = 0, im = -1;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / L; if (d > dm) { dm = d; im = i; } }
    if (dm > eps && im > 0) { keep[im] = 1; st.push([a, im], [im, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const lenOf = (p) => { let s = 0; for (let i = 1; i < p.length; i++) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return s; };

/** the sprigs: per atlas tile, every level's chains (the most covering first until the level's triangles are spent, their widths widened to keep the tile's cover) */
export function laceSprigs(A, o = {}) {
  const levels = o.levels ?? LACE_LEVELS, wmax = o.wmax ?? 0.07, widen = o.widen ?? 1, kmin = o.kmin ?? 1, kmax = o.kmax ?? 2.5, taper = o.taper ?? 0.4, tipLift = o.tip ?? 0.5, tiles = [];
  for (const t of A.tiles) {
    const raw = chainsOf(t.segs); let cover = 0;
    // the net's colour at a height: the length-weighted mean depth share of every line at that height (every line is at least a pixel wide in the texture, so the fine tips set the look) (the card shows the fine tips almost everywhere, the stem only at its foot), so a thin pick of strands is coloured as the whole net
    const NB = 12, dsum = new Float64Array(NB), wsum = new Float64Array(NB); for (const [x0, y0, x1, y1, w, d] of t.segs) { const b = clamp(Math.floor(((y0 + y1) / 2) * NB), 0, NB - 1), l = Math.hypot(x1 - x0, y1 - y0); dsum[b] += d * l; wsum[b] += l; }
    const dAt = (y) => { const f = clamp(y * NB - 0.5, 0, NB - 1), i = Math.floor(f), j = Math.min(NB - 1, i + 1), a = wsum[i] > 0 ? dsum[i] / wsum[i] : 0.5, b = wsum[j] > 0 ? dsum[j] / wsum[j] : a; return a + (b - a) * (f - i); }; for (const c of raw) cover += lenOf(c) * (c.reduce((s, p) => s + p[2], 0) / c.length);
    const lv = levels.map((L) => {
      const cs = raw.map((c) => { const p = rdp(c, L.eps); return { pts: p, len: lenOf(p), w: p.reduce((s, q) => s + q[2], 0) / p.length, tri: 4 * (p.length - 1) }; }).filter((c) => c.len > 1e-5);
      cs.sort((a, b) => b.len * b.w - a.len * a.w);
      // the thickest chains first (a third of the triangles: the stem and the first forks), then a hashed pick of the rest, so the sprig keeps the net's even spread of fine strands
      const head = []; let ht = 0; for (const c of cs) { if (ht + c.tri > L.tris * 0.3) break; head.push(c); ht += c.tri; } const rest = cs.slice(head.length).map((c, i) => [h3(i, c.pts.length, 77), c]).sort((a, b) => a[0] - b[0]).map((x) => x[1]); cs.length = 0; cs.push(...head, ...rest);
      const kept = []; let tris = 0, cov = 0; for (const c of cs) { if (tris + c.tri > L.tris && kept.length) { if (tris >= L.tris * 0.8) break; continue; } kept.push(c); tris += c.tri; cov += c.len * c.w; if (tris >= L.tris) break; }
      const k = clamp(Math.sqrt(cover / Math.max(cov, 1e-9)) * widen, kmin, kmax);   /* the widening: half of the missing cover from width (a thicker line), the rest the thinner net's gaps */
      return { tris, k, chains: kept.map((c) => ({ pts: c.pts.map((q, qi, qa) => [q[0], q[1], Math.min(wmax, q[2] * k) * (qi === qa.length - 1 ? 1 - taper : qi === 0 ? 1 - taper * 0.4 : 1) + 1e-4, clamp(dAt(q[1]) + tipLift, 0, 1), q[4]]) })) };
    });
    // the net's envelope as a fan from the stem's foot (the card's alpha shape, notches kept): NB+1 rim points, each the farthest line point in its angular slice
    const foot = [0.5, 0.025], HB = 20, pa = []; for (const sg of t.segs) for (const q of [[sg[0], sg[1]], [sg[2], sg[3]]]) { const dx = q[0] - foot[0], dy = q[1] - foot[1]; pa.push([Math.atan2(dx, dy), Math.hypot(dx, dy)]); }
    let amin = 9, amax = -9; for (const q of pa) { amin = Math.min(amin, q[0]); amax = Math.max(amax, q[0]); } const hull = [];
    for (let j = 0; j <= HB; j++) { const a = amin + (amax - amin) * j / HB, st = (amax - amin) / HB * 0.6; let r = 0; for (const q of pa) if (Math.abs(q[0] - a) <= st && q[1] > r) r = q[1]; hull.push([a, r]); }
    for (let j = 0; j <= HB; j++) if (hull[j][1] < 0.12) hull[j][1] = Math.max(0.12, ((hull[Math.max(0, j - 1)][1] + hull[Math.min(HB, j + 1)][1]) / 2));
    tiles.push({ levels: lv, hull: hull.map(([a, r]) => [foot[0] + Math.sin(a) * r, foot[1] + Math.cos(a) * r]), foot });
  }
  return { tiles, levelTris: levels.map((l) => l.tris), avgTris: levels.map((_, i) => tiles.reduce((s, t) => s + t.levels[i].tris, 0) / Math.max(1, tiles.length)), cols: A.cols, rows: A.rows };
}

/**
 * Every card of the crown as its sprig. cards: [{ foot, sd, up, nn, w, h, flip, vi, ext, key, layer, bend (cardBend), puff, shape }] (crownCards records them with o.lace). The card maps a tile point
 * (tx, ty) to foot + sd (tx - 1/2) w flip + up ty h + nn bend(tx, ty), the same map the quad's uv used, so a ribbon sits where its line was drawn.
 */
export function laceBuild(cards, S, K, o = {}) {
  /* laceTube: 3 or 4 sides sweep the strands as low-res tubes; a tube segment costs 2 x sides triangles against a ribbon's 4, so the strand budget is scaled to keep laceTris the crown's total */
  const tubeN = Math.round(o.tube ?? K.laceTube ?? 0) >= 3 ? Math.min(6, Math.round(o.tube ?? K.laceTube ?? 0)) : 0, tubeW = o.tubeWidth ?? K.laceTubeWidth ?? 7;   /* 7: the strand's own width x 7 reads as the cards' cover */
  const budget = Math.max(1000, Math.round((K.laceTris ?? 600000) * (tubeN ? 4 / (2 * tubeN) : 1))), LV = S.levelTris, L0 = LV[0], nL = LV.length;
  // THE SHELL: the crown is 20 or more cards deep (22,648 cards, each about 0.45 m^2, on a 5 m tree), so what the eye meets is the outer layers and the sky through their gaps; the interior
  // cards cost triangles and show almost nothing. Per crown mass, the farthest card in each direction bin (azimuth x elevation, seen from the mass's middle) sets the envelope; a card within
  // laceShell (m) of it stays, a deeper one stays by a hashed share that falls with depth (laceInner at the shell, down to a thin scatter), so the crown keeps its depth and its gaps
  const shell = K.laceShell ?? 0.15, inner = K.laceInner ?? 0.3, NA = 20, NE = 8, env = new Map();
  const cen = cards.map((c) => [c.foot[0] + c.up[0] * c.h * 0.5, c.foot[1] + c.up[1] * c.h * 0.5, c.foot[2] + c.up[2] * c.h * 0.5]);
  const binOf = (c, i) => { const m = c.mass, v = [cen[i][0] - m[0], cen[i][1] - m[1], cen[i][2] - m[2]], r = Math.hypot(...v) || 1e-9, az = Math.floor(((Math.atan2(v[2], v[0]) + Math.PI) / (2 * Math.PI)) * NA) % NA, el = clamp(Math.floor(((Math.asin(clamp(v[1] / r, -1, 1)) + Math.PI / 2) / Math.PI) * NE), 0, NE - 1); return { r, k: az * NE + el }; };
  const mk = new Map(); const bins = cards.map((c, i) => { const b = binOf(c, i); let e = mk.get(c.mass); if (!e) mk.set(c.mass, (e = new Float32Array(NA * NE))); e[b.k] = Math.max(e[b.k], b.r); return { mass: e, ...b }; });
  const keep = cards.map((c, i) => { const b = bins[i], d = b.mass[b.k] - b.r; if (d <= shell) return true; return h3(c.key, c.layer, 41) < inner * Math.exp(-(d - shell) / (shell * 2)); });
  if (K.laceShell !== 0) { const kept = []; cards.forEach((c, i) => { if (keep[i]) kept.push(c); }); o.shelled = cards.length - kept.length; cards = kept; }
  const area = cards.map((c) => c.w * c.h);
  const take = (lam, a) => { const t = lam * a; return t >= L0 ? Math.min(nL - 1, LV.findIndex((x, i) => i === nL - 1 || LV[i + 1] > t)) : -1; };
  const cost = (lam) => { let s = 0; for (let i = 0; i < cards.length; i++) { const t = lam * area[i]; if (t >= L0) { const l = take(lam, area[i]); s += S.avgTris[l]; } else s += t; } return s; };
  let lo = 0, hi = 1; while (cost(hi) < budget && hi < 1e9) hi *= 2; for (let it = 0; it < 40; it++) { const mid = (lo + hi) / 2; if (cost(mid) < budget) lo = mid; else hi = mid; }
  const lam = lo, pos = [], nrm = [], U = [], V = [], S2 = [], idx = []; let nc = 0, dropped = 0; const used = new Array(nL).fill(0);
  const g = o.gauge ?? 1, sheet = K.laceSheet ?? 0.9, gap = K.laceGap ?? 0.35, tipL = K.laceTip ?? 0.5; let sheetTris = 0;
  for (let ci = 0; ci < cards.length; ci++) {
    const c = cards[ci], t = lam * area[ci]; let l = take(lam, area[ci]);
    let skip = false; if (l < 0) { if (h3(c.key, c.layer, 21) >= t / L0) skip = true; else l = 0; }
    const tile = S.tiles[c.vi % S.tiles.length], lvl = skip ? null : tile.levels[l]; if (!skip && !lvl.chains.length) skip = true;
    if (skip) dropped++; else { nc++; used[l]++; }
    const { foot, sd, up, nn, w, h, flip } = c, cb = K.cardBend ?? 0.25, pf = K.puff ?? 0.25, jit = 0.85 + 0.3 * h3(c.key, c.layer, 31);
    // the map of a tile point, and the card's smooth normal there (the quad's own: the bend turns it across)
    const P = (tx, ty, out) => { const fx = tx - 0.5, bend = -cb * (fx * fx * 4) * w * 0.5 + pf * c.ext * 0.5 * Math.sin(Math.PI * clamp(ty, 0, 1)) * 0.6;
      for (let k = 0; k < 3; k++) out[k] = foot[k] + sd[k] * fx * w * flip + up[k] * ty * h + nn[k] * bend; };
    // the soft shading of foliage: the card's normal blended toward the crown's radial direction (a dome lights as a dome, not as plates), by laceRound
    const rc = [foot[0] + up[0] * h * 0.5 - c.mass[0], foot[1] + up[1] * h * 0.5 - c.mass[1], foot[2] + up[2] * h * 0.5 - c.mass[2]], rl = Math.hypot(rc[0], rc[1], rc[2]) || 1, rd = K.laceRound ?? 0.7, rr = [rc[0] / rl * rd, rc[1] / rl * rd, rc[2] / rl * rd];
    const N = (tx, out) => { const fx = tx - 0.5; let x = nn[0] * (1 - rd) + rr[0] + sd[0] * fx * cb * 2 * flip, y = nn[1] * (1 - rd) + rr[1] + sd[1] * fx * cb * 2 * flip, z = nn[2] * (1 - rd) + rr[2] + sd[2] * fx * cb * 2 * flip; const l2 = Math.hypot(x, y, z) || 1; out[0] = x / l2; out[1] = y / l2; out[2] = z / l2; };
    // the winding that faces nn: cross(tile x, tile y) against nn
    const tx3 = [sd[0] * w * flip, sd[1] * w * flip, sd[2] * w * flip], ty3 = [up[0] * h, up[1] * h, up[2] * h];
    const cr = [tx3[1] * ty3[2] - tx3[2] * ty3[1], tx3[2] * ty3[0] - tx3[0] * ty3[2], tx3[0] * ty3[1] - tx3[1] * ty3[0]], ccw = cr[0] * nn[0] + cr[1] * nn[1] + cr[2] * nn[2] > 0;
    const pa = [0, 0, 0], pb = [0, 0, 0], nv = [0, 0, 0];
    // THE SHEET (laceSheet > 0): the net's envelope as a filled fan, front and back, shrunk toward the stem by laceSheet, pale at the rim: the cover the thin strands cannot give (the card crown is a solid dome from afar)
    if (sheet > 0 && tile.hull) {
      const hl = tile.hull, ft = tile.foot, base = pos.length / 3, n = hl.length, dep1 = K.laceSheetDep ?? 0.95, dep0 = dep1 * 0.25;
      const put = (x, y, dep, sg) => { P(x, y, pa); N(x, nv); pos.push(pa[0], pa[1], pa[2]); nrm.push(nv[0] * sg, nv[1] * sg, nv[2] * sg); U.push(dep); V.push(0); S2.push(0.55 + 0.45 * clamp(y, 0, 1)); };
      for (const sg of [1, -1]) { put(ft[0], ft[1], dep0, sg); for (let j = 0; j < n; j++) put(ft[0] + (hl[j][0] - ft[0]) * sheet, ft[1] + (hl[j][1] - ft[1]) * sheet, dep1, sg); }
      for (let j = 0; j < n - 1; j++) { if (gap > 0 && h3(c.key, j, 51) < gap) continue; const A = base, B = base + 1 + j, B2 = base + 2 + j, A2 = base + n + 1, C = A2 + 1 + j, C2 = A2 + 2 + j;
        ccw ? idx.push(A, B2, B) : idx.push(A, B, B2); ccw ? idx.push(A2, C, C2) : idx.push(A2, C2, C); }
      sheetTris += 2 * (n - 1);
    }
    if (skip) continue;
    if (tubeN >= 3) {
      /*
 * LOW-RES TUBES: each strand of the card's lace, at the
 * same place in 3D, swept as a tapering tube of laceTube sides (3 or 4) instead of a flat ribbon: real from every side, cheap, read as fine coral twigs. Its width the strand's own.
 */
      const pc = [0, 0, 0], pn = [0, 0, 0];
      for (const ch of lvl.chains) {
        const p = ch.pts, m = p.length; if (m < 2) continue; const base = pos.length / 3, C = [];
        for (let i = 0; i < m; i++) { P(p[i][0], p[i][1], pc); C.push([pc[0], pc[1], pc[2]]); }
        for (let i = 0; i < m; i++) {
          const a = C[Math.max(0, i - 1)], b = C[Math.min(m - 1, i + 1)]; let T = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const tl = Math.hypot(T[0], T[1], T[2]) || 1e-9; T = [T[0] / tl, T[1] / tl, T[2] / tl];
          let X = [T[1] * nn[2] - T[2] * nn[1], T[2] * nn[0] - T[0] * nn[2], T[0] * nn[1] - T[1] * nn[0]], xl = Math.hypot(X[0], X[1], X[2]); if (xl < 1e-6) { X = [T[1] * sd[2] - T[2] * sd[1], T[2] * sd[0] - T[0] * sd[2], T[0] * sd[1] - T[1] * sd[0]]; xl = Math.hypot(X[0], X[1], X[2]) || 1; }
          X = [X[0] / xl, X[1] / xl, X[2] / xl]; const Y = [T[1] * X[2] - T[2] * X[1], T[2] * X[0] - T[0] * X[2], T[0] * X[1] - T[1] * X[0]];
          const r = Math.max(1e-4, p[i][2] * 0.5 * jit * g * w * tubeW), fyv = 0.55 + 0.45 * clamp(p[i][1], 0, 1);
          for (let j = 0; j < tubeN; j++) { const th = (j / tubeN) * Math.PI * 2 + i * 0.4, cs = Math.cos(th), sn = Math.sin(th); for (let k = 0; k < 3; k++) pn[k] = X[k] * cs + Y[k] * sn;
            pos.push(C[i][0] + pn[0] * r, C[i][1] + pn[1] * r, C[i][2] + pn[2] * r); nrm.push(pn[0], pn[1], pn[2]); U.push(p[i][3]); V.push(p[i][4]); S2.push(fyv); }
        }
        for (let i = 0; i < m - 1; i++) for (let j = 0; j < tubeN; j++) { const j2 = (j + 1) % tubeN, a = base + i * tubeN + j, b = base + i * tubeN + j2, c2 = base + (i + 1) * tubeN + j, d = base + (i + 1) * tubeN + j2; idx.push(a, b, d, a, d, c2); }
      }
      continue;
    }
    for (const ch of lvl.chains) {
      const p = ch.pts, m = p.length, base = pos.length / 3;
      // the ribbon's two edges: a miter of the two segment normals (limited), half the width each side
      for (let i = 0; i < m; i++) {
        const a = p[Math.max(0, i - 1)], b = p[Math.min(m - 1, i + 1)]; let dx = b[0] - a[0], dy = b[1] - a[1]; const dl = Math.hypot(dx, dy) || 1e-9; dx /= dl; dy /= dl;
        const hw = p[i][2] * 0.5 * jit * g; const nx = -dy * hw, ny = dx * hw;
        P(p[i][0] + nx, p[i][1] + ny, pa); P(p[i][0] - nx, p[i][1] - ny, pb); N(p[i][0], nv);
        const fyv = 0.55 + 0.45 * clamp(p[i][1], 0, 1);
        // vertex order per point: [L front, R front, L back, R back]
        pos.push(pa[0], pa[1], pa[2], pb[0], pb[1], pb[2], pa[0], pa[1], pa[2], pb[0], pb[1], pb[2]);
        nrm.push(nv[0], nv[1], nv[2], nv[0], nv[1], nv[2], -nv[0], -nv[1], -nv[2], -nv[0], -nv[1], -nv[2]);
        for (let q = 0; q < 4; q++) { U.push(p[i][3]); V.push(p[i][4]); S2.push(fyv); }
      }
      for (let i = 0; i < m - 1; i++) {
        const a = base + i * 4, b = base + (i + 1) * 4;   // L = +0 / +2, R = +1 / +3; tile-CCW strip (R_i, R_i+1, L_i+1), (R_i, L_i+1, L_i)
        const f = [[a + 1, b + 1, b], [a + 1, b, a]], k = [[a + 3, b + 2, b + 3], [a + 3, a + 2, b + 2]];
        for (const t3 of f) ccw ? idx.push(t3[0], t3[1], t3[2]) : idx.push(t3[0], t3[2], t3[1]);
        for (const t3 of k) ccw ? idx.push(t3[0], t3[1], t3[2]) : idx.push(t3[0], t3[2], t3[1]);
      }
    }
  }
  return { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), u: Float32Array.from(U), v: Float32Array.from(V), shade: Float32Array.from(S2), xs: new Float32Array(U.length), idx: Uint32Array.from(idx), tris: idx.length / 3, cards: nc, dropped, levels: used, lambda: lam, shelled: o.shelled ?? 0, sheetTris };
}
