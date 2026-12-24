// blade-crown.js: THE SOLID BLADE CROWN. @part job: the big leaves of a grove plant as one opaque mesh for the meshlet route The grove's blades (big leaves, fronds, bracts: trees.js buildBlades) draw two-sided with an alpha cut-out and a wind shader, which r187's meshlet pipeline refuses (meshlet-rules.js: double sided, alphaToCoverage, maskNode), so a plant with blades never joined the whole-woods crown (trees.js crownWhyNot 'blades'). A species that asks for it (its description's solidBlades, the jungle under-canopy members of understorey.js) is drawn instead as ONE solid mesh a variant, the trees' card-free crown format: its bark (the solid bark's vertices) then its blades as real opaque geometry, each with its back face, coloured per vertex in sbA (leaf in shade to leaf in sun by the open sky, the palette's flower for bracts, its dry colour for wood, calathea stripes), drawn by the one solid bark material (a leaf vertex: sbE zero), leaning with the one wind by its instance matrices. What the cut-out did is geometry here: a pinnate frond is its leaflets (three triangles a side each, angled to the tip as the shader's own), the other kinds keep their outline (the profile is already the geometry); insect holes and tears are left to the live path. bladeLeafMesh(blade attributes) -> { pos, nrm, u, v, info (type + rnd), n, idx, tris } the blades as solid triangles with their backs (pure arrays, no three.js) bladeColour(o, type, rnd, u, v, sky) -> [r, g, b] one vertex's colour (o: leaf, leafLit, flower, dry as { r, g, b }, tint)

const PIN = 3, STRIPED = 6, WOOD = 7, BRACT = 5;

/** the blade grids of a buildBlades geometry: every blade is (rows + 1) x (2 cols + 1) vertices in a row-major block, starting at v = 0, u = -1 */
export function bladeGrids(uv, n) {
  const out = []; let i = 0;
  while (i < n) {
    let rc = 1; while (i + rc < n && Math.abs(uv[(i + rc) * 2 + 1] - uv[i * 2 + 1]) < 1e-6) rc++;   /* the first row: the same v */
    let rows = 0; for (let k = i; k < n && (k === i || !(uv[k * 2 + 1] === 0 && uv[k * 2] <= -0.999)); k += rc) rows++;   /* rows until the next blade's first vertex */
    out.push({ start: i, rc, rows1: rows }); i += rc * rows;
  }
  return out;
}

/** the blades as solid triangles: pinnate fronds as leaflets, the rest as their grid; every triangle with its back face (the same points, the normal flipped, the winding reversed) */
export function bladeLeafMesh({ position, normal, uv, info, index }) {
  const n = position.length / 3, P = [], N = [], U = [], V = [], I = [], idx = [];
  const LU = [], LV = [], LN = [];   /* the place on its own leaf (a frond's leaflet is a leaf of its own) and the leaf's number */
  const put = (p, q, u, v, inf, lu = u, lv = v, ln = 0) => { P.push(p[0], p[1], p[2]); N.push(q[0], q[1], q[2]); U.push(u); V.push(v); I.push(inf); LU.push(lu); LV.push(lv); LN.push((inf % 1 + ln) % 1); return P.length / 3 - 1; };
  for (const g of bladeGrids(uv, n)) {
    const s = g.start, type = Math.floor(info[s * 4]), inf = info[s * 4], cnt = info[s * 4 + 1], rc = g.rc, cols = (rc - 1) / 2, rows = g.rows1 - 1;
    if (type !== PIN) {   /* the grid as drawn: its own vertices, its own triangles (index range of this blade: every triangle whose first vertex is inside) */
      const map = new Map(), at = (k) => { let m = map.get(k); if (m === undefined) { m = put([position[k * 3], position[k * 3 + 1], position[k * 3 + 2]], [normal[k * 3], normal[k * 3 + 1], normal[k * 3 + 2]], uv[k * 2], uv[k * 2 + 1], info[k * 4]); map.set(k, m); } return m; };
      for (let r = 0; r < rows; r++) for (let c = 0; c < rc - 1; c++) { const a = s + r * rc + c, e = a + rc; idx.push(at(a), at(e), at(e + 1), at(a), at(e + 1), at(a + 1)); }
      continue;
    }
    /* a pinnate frond: its leaflets. Sample the frond's grid at (u, v): bilinear over rows (v) and columns (u from -1 to 1) */
    const samp = (u, v, out = [0, 0, 0], nr = [0, 0, 0]) => {
      const fr = Math.min(rows - 1e-4, Math.max(0, v * rows)), r0 = Math.floor(fr), tr = fr - r0, fc = Math.min(rc - 1 - 1e-4, Math.max(0, (u + 1) / 2 * (rc - 1))), c0 = Math.floor(fc), tc = fc - c0;
      for (let a = 0; a < 3; a++) { const v00 = s + r0 * rc + c0, v01 = v00 + 1, v10 = v00 + rc, v11 = v10 + 1, l = (arr, k) => arr[k * 3 + a];
        out[a] = (l(position, v00) * (1 - tc) + l(position, v01) * tc) * (1 - tr) + (l(position, v10) * (1 - tc) + l(position, v11) * tc) * tr;
        nr[a] = (l(normal, v00) * (1 - tc) + l(normal, v01) * tc) * (1 - tr) + (l(normal, v10) * (1 - tc) + l(normal, v11) * tc) * tr; }
      return [out, nr];
    };
    const L = Math.max(4, Math.round(cnt));
    for (let k = 0; k < L; k++) {
      const vk = 0.03 + (k + 0.5) / L * 0.95, hw = 0.32 / L;   /* the shader's leaflet line: v = k/N + 0.09 |u| (angled to the tip), its width 0.66/N at the rachis to a point at the rim */
      for (const sd of [-1, 1]) {
        const pts = [[0, vk - hw], [0.5 * sd, vk + 0.045 - hw * 0.6], [1 * sd, vk + 0.09], [0.5 * sd, vk + 0.045 + hw * 0.6], [0, vk + hw]].map(([u, v], j) => { const [p, q] = samp(u, Math.min(1, v)); return put(p, q, u, Math.min(1, v), inf, [-1, -0.6, 0, 0.6, 1][j], Math.abs(u), k * 0.618 + (sd > 0 ? 0.31 : 0)); });
        const tri = sd > 0 ? [[0, 4, 1], [1, 4, 3], [1, 3, 2]] : [[0, 1, 4], [1, 3, 4], [1, 2, 3]];   /* wound so the face normal agrees with the frond's own normal */
        for (const [a, b, c] of tri) idx.push(pts[a], pts[b], pts[c]);
      }
    }
  }
  /* the backs */
  const nf = P.length / 3, nt = idx.length;
  for (let i = 0; i < nf; i++) { P.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); N.push(-N[i * 3], -N[i * 3 + 1], -N[i * 3 + 2]); U.push(U[i]); V.push(V[i]); I.push(I[i]); LU.push(LU[i]); LV.push(LV[i]); LN.push(LN[i]); }
  for (let t = 0; t < nt; t += 3) idx.push(idx[t] + nf, idx[t + 2] + nf, idx[t + 1] + nf);
  void index;
  return { pos: Float32Array.from(P), nrm: Float32Array.from(N), u: Float32Array.from(U), v: Float32Array.from(V), info: Float32Array.from(I), lu: Float32Array.from(LU), lv: Float32Array.from(LV), ln: Float32Array.from(LN), front: nf, n: P.length / 3, idx: Uint32Array.from(idx), tris: idx.length / 3 };
}

const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** one vertex's colour: leaf in shade to leaf in sun by the open sky (as the card-free crown, fillCrownColours), a narrow spread by the blade's own number, a paler midrib; bracts the palette's flower,
 *  wood (fungus brackets, dead leaves) its dry colour, calathea (striped) feathered bands between the laterals and a dark margin */
export function bladeColour(o, type, rnd, u, v, sky, count = 8, plain = false) {   /* plain: the leaf's own shader draws the stripes and the midrib; the stripes' mean stays */
  const au = Math.abs(u), t = sm(0.12, 0.82, sky), hv = 0.86 + 0.28 * rnd, tn = o.tint ?? [1, 1, 1];
  let c;
  if (type === BRACT) c = [o.flower.r * (0.75 + 0.35 * t), o.flower.g * (0.75 + 0.35 * t), o.flower.b * (0.75 + 0.35 * t)];
  else if (type === WOOD) { const k = (0.8 + 0.35 * t) * (0.85 + 0.3 * rnd) * (1 - 0.25 * sm(0.6, 1, au)); c = [o.dry.r * k * 1.05, o.dry.g * k, o.dry.b * k * 0.9]; }
  else { const lerp = 0.35 + 0.55 * t; c = [(o.leaf.r + (o.leafLit.r - o.leaf.r) * lerp) * tn[0] * hv * 1.1, (o.leaf.g + (o.leafLit.g - o.leaf.g) * lerp) * tn[1] * hv * 1.1, (o.leaf.b + (o.leafLit.b - o.leaf.b) * lerp) * tn[2] * hv * 1.1]; }
  let k = 1;
  if (type !== WOOD && type !== BRACT) k *= 1 + 0.14 * (1 - sm(0.015, 0.06, au));
  if (plain) k = type === STRIPED ? 0.79 : 1;
  else if (type === STRIPED) { const cb = ((v * count - au * 0.9) % 1 + 1) % 1, f = sm(0.3, 0.45, cb) * (1 - sm(0.7, 0.85, cb)) * (1 - sm(0.7, 0.85, au)); k *= (0.6 + 0.62 * f) * (au > 0.8 ? 0.72 : 1); }
  return [c[0] * k, c[1] * k, c[2] * k];
}
