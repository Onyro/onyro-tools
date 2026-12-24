// Gap recipe: HAY AND STRAW. One recipe, three forms, every one a static mesh built here from numbers (completely procedural): Add places one, the brush and a carpet layer repeat it ('r:preset-gap-hay-bale-<name>' through recipe-members.js: flattened, a mid made, an impostor far), a recipe cluster takes it like any Add tile. round a round bale lying on its side: a drum with rounded shoulders, the hay rolled in a spiral you see on the flat ends, sagged flat where it sits, optionally wrapped in black or green plastic (silage) square a small square bale: a block of compressed flakes with two twine bands, the cut ends shaggy, the long faces ridged by the flakes windrow cut hay raked into a long low row: a lumpy ridge tapering at the ends (the field before baling) Wear (the imperfection rule): the weathered grey-brown of a bale left out (age), damp darkening at the foot, loose wisps (rough), a seeded sag and lean, so no two in a field are alike. The colour is laid per vertex (straw streaks along the fibres, the spiral, the flakes, the foot's damp, the age) and moved by the shared breakup stack (shading/breakup.js colourBreakup) with a tinted Fresnel sheen of dry straw; ONE material per form, no positionNode (so the carpet's flatten keeps it still and whole). levels(THREE, P, level) -> BufferGeometry 0 near (full relief), 1 mid (coarse grid), 2 far (a few faces; the carpet's impostor takes over past it) hay-bale.lods.js reads the counts
import { N, E, C, makeGap, mulberry, hashSeed, TAU, clamp } from './kit.js';
import { colourBreakup, breakupUniforms } from '../../shading/breakup.js';

export const schema = {
  form:    E('round', ['round', 'square', 'windrow'], 'round bale, small square bale, or a raked row of cut hay', 'shape', { vary: 0 }),
  size:    N(1, 0.5, 1.6, 'size against a standard bale (round 1.5 m across, square 1 m long, row 6 m long)', 'shape', { unit: 'x', vary: 0.08 }),
  squash:  N(0.12, 0, 0.4, 'how far it has settled flat where it sits', 'shape', { vary: 0.3 }),
  lumps:   N(0.35, 0, 1, 'lumpy, uneven packing', 'shape', { vary: 0.3 }),
  rough:   N(0.4, 0, 1, 'loose hay: shaggy edges and wisps', 'shape', { vary: 0.3 }),
  wrap:    E('none', ['none', 'plastic'], 'bare hay or straw, or wrapped in plastic for silage (round bales)', 'shape', { vary: 0 }),
  rows:    N(1, 1, 8, 'raked rows side by side (a windrow form): one row, or a strip of the field raked into parallel rows', 'shape', { step: 1, vary: 0 }),
  gap:     N(4.5, 2.5, 9, 'metres between the raked rows', 'shape', { unit: 'm', vary: 0.05 }),
  length:  N(6, 3, 40, 'how long a raked row runs', 'shape', { unit: 'm', vary: 0.1 }),
  age:     N(0.2, 0, 1, 'weathering: fresh gold to the grey-brown of a bale left out all winter', 'wear', { vary: 0.3 }),
  damp:    N(0.4, 0, 1, 'damp darkening up from the ground', 'wear', { vary: 0.3 }),
  colorStraw: C('#d2b066', 'the hay or straw'),
  colorLight: C('#ecd9a0', 'sun-bleached straw on top'),
  colorOld:   C('#8c8064', 'weathered grey-brown'),
  colorDamp:  C('#4e4128', 'damp at the foot'),
  colorWrap:  C('#16191a', 'the plastic wrap'),
};

const hsh = (a, b = 0, c = 0) => { let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const vn = (x, y, k) => { const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hsh(i, j, k), b = hsh(i + 1, j, k), c = hsh(i, j + 1, k), d = hsh(i + 1, j + 1, k); return (a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy) * 2 - 1; };
const hexRgb = (h) => [1, 3, 5].map((i) => Math.pow(parseInt(String(h).slice(i, i + 2), 16) / 255, 2.2));   /* linear: the colour attribute is read as linear light */
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
/** the detail of a level: [around or along, across] grid counts */
const GRID = { round: [[64, 30], [20, 10], [8, 4]], square: [[28, 14], [8, 4], [2, 2]], windrow: [[96, 14], [24, 5], [6, 2]] };

/** one bale's surface as arrays: positions, uvs (u along the fibres, v across), a fibre coordinate and a "where" mask (0 body, 1 end face, 2 foot), by the form's own builder */
function surface(P, level, rnd) {
  const [na, nb] = GRID[P.form][Math.min(2, Math.max(0, level))], pos = [], uv = [], wh = [], idx = [], s = P.size, detail = level === 0 ? 1 : level === 1 ? 0.4 : 0;
  const quad = (w, h, at) => { const b0 = pos.length / 3; for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) { const p = at(i / w, j / h); pos.push(p[0], p[1], p[2]); uv.push(p[3], p[4]); wh.push(p[5]); }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = b0 + j * (w + 1) + i, b = a + 1, c = a + w + 1, d = c + 1; idx.push(a, c, b, b, c, d); } };
  if (P.form === 'round') {
    const R = 0.75 * s, W = 1.2 * s, e = 0.16 * s, sag = P.squash * R, lump = P.lumps * 0.03 * s * detail, sp = 0.055 * s;
    /* the profile from the centre of one end, over the shoulder, across the drum, to the centre of the other end: [x, r, where, fibre] */
    const prof = (t) => { const Lf = R - e, La = Math.PI * e / 2, Ld = W - 2 * e, T = 2 * Lf + 2 * La + Ld; let d = t * T;
      if (d < Lf) return [-W / 2, d, 1, d]; d -= Lf; if (d < La) { const a = d / e; return [-W / 2 + e - Math.cos(a) * e, Lf + Math.sin(a) * e, 0, Lf + d]; } d -= La;
      if (d < Ld) return [-W / 2 + e + d, R, 0, R]; d -= Ld; if (d < La) { const a = Math.PI / 2 - d / e; return [W / 2 - e + Math.cos(a) * e, Lf + Math.sin(a) * e, 0, Lf + La - d]; } d -= La; return [W / 2, Math.max(0, Lf - d), 1, Lf - d]; };
    quad(na, nb, (u, v) => { const [x0, r0, where, fib] = prof(v), th = u * TAU, cs = Math.cos(th), sn = Math.sin(th);
      /* the spiral on the ends: the hay rolled round, a groove every sp metres turning with the angle; lumps and the seeded sag on the drum */
      let r = r0, x = x0; if (where === 1 && detail > 0) x += Math.sign(x0) * (0.012 * s * detail * Math.sin(TAU * (r0 / sp - th / TAU)) - 0.03 * s * (1 - r0 / R));
      r += lump * vn(th * 3, x0 * 4 / s, 3) * (r0 / R);
      let y = sn * r, z = cs * r; const floor = -R + sag; if (y < floor) y = floor + (y - floor) * 0.12;
      return [x, y + R - sag * 0.88, z, th * R / s, fib / s, where]; });
  } else if (P.form === 'square') {
    const L = 1.0 * s, Wd = 0.46 * s, H = 0.36 * s, rad = 0.035 * s, fl = 0.07 * s, rough = P.rough * 0.012 * s * detail, sag = P.squash * 0.04 * s;
    const faces = [[[1, 0, 0], [0, 0, 1], [0, 1, 0]], [[-1, 0, 0], [0, 0, -1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, 1]], [[0, -1, 0], [1, 0, 0], [0, 0, -1]], [[0, 0, 1], [1, 0, 0], [0, -1, 0]], [[0, 0, -1], [1, 0, 0], [0, 1, 0]]];   /* each face's (u, v) turned so its front faces out */
    const half = [L / 2, H / 2, Wd / 2];
    for (const [n, a, b] of faces) { const end = n[0] !== 0, nu = end ? Math.max(2, nb) : na, nv = Math.max(2, nb);
      quad(nu, nv, (u, v) => { const q = [0, 1, 2].map((i) => n[i] * half[i] + a[i] * (u - 0.5) * 2 * half[i] * Math.abs(a[i]) + b[i] * (v - 0.5) * 2 * half[i] * Math.abs(b[i]));
        /* round the box: the point pulled to the inner box, pushed out by the edge radius */
        const inner = q.map((c, i) => clamp(c, -half[i] + rad, half[i] - rad)), dv = q.map((c, i) => c - inner[i]), dl = Math.hypot(...dv) || 1; let p = inner.map((c, i) => c + dv[i] / dl * rad);
        const flake = Math.sin(TAU * p[0] / fl), band = Math.max(0, 1 - Math.abs(Math.abs(p[0]) - 0.25 * s) / (0.012 * s)), side = !end;
        const nrm = dv.map((c) => c / dl), out = (side ? 0.006 * s * flake * detail - 0.01 * s * band * detail : rough * vn(p[1] * 40 / s, p[2] * 40 / s, 5)) + rough * 0.4 * vn(p[0] * 20 / s, p[1] * 20 / s + p[2] * 20 / s, 7);
        p = p.map((c, i) => c + nrm[i] * out); if (p[1] > 0) p[1] -= sag * (1 - (p[0] / (L / 2)) ** 2) * (p[1] / (H / 2)); p[1] += H / 2;
        return [p[0], p[1], p[2], (end ? p[2] : p[0]) / s, (end ? p[1] : p[2] + p[1]) / s, end ? 1 : band > 0.2 ? 3 : 0]; }); }
  } else {
    /* a windrow form lays ROWS parallel rows of LENGTH metres GAP apart, each its own lumps and wander, so a carpet of them reads as a raked field (the planner has no rows) */
    const nr = Math.max(1, Math.round(P.rows)), along = Math.max(1, Math.round(P.length / 6));
    for (let r = 0; r < nr; r++) {
    const L = P.length * s, Wd = 1.1 * s, H = 0.32 * s, lump = P.lumps * detail, ph = rnd() * 50, oz = (r - (nr - 1) / 2) * P.gap * s + (rnd() - 0.5) * 0.4 * s, ox = (rnd() - 0.5) * 0.08 * L;
    quad(na * along, nb, (u, v) => { const x = (u - 0.5) * L, w = Wd * (0.85 + 0.25 * vn(u * 6 + ph, 1, 9)), z = (v - 0.5) * w + 0.18 * s * vn(u * 3 + ph, 2, 11), across = 1 - Math.pow(Math.abs(v - 0.5) * 2, 2), ends = Math.min(1, (0.5 - Math.abs(u - 0.5)) * L / (0.8 * s));
      const y = Math.max(0, H * Math.pow(across, 0.7) * Math.pow(ends, 0.6) * (1 + 0.35 * lump * vn(u * 26 + ph, v * 3, 13) + 0.15 * lump * vn(u * 80, v * 9, 17)));
      return [x + ox, y, z + oz, x / s, v * Wd / s, y < 0.02 * s ? 2 : 0]; });
    }
  }
  return { pos, uv, wh, idx };
}

/** the colour of every vertex (straw streaks along the fibres, sun on top, age, damp at the foot, the wrap): deterministic, so the cards and the impostor bake read the same bale */
function paint(P, S, rnd) {
  const straw = hexRgb(P.colorStraw), light = hexRgb(P.colorLight), old = hexRgb(P.colorOld), damp = hexRgb(P.colorDamp), wrap = hexRgb(P.colorWrap), col = [], n = S.pos.length / 3, top = S.pos.reduce((m, v, i) => (i % 3 === 1 && v > m ? v : m), -Infinity);
  const sd = rnd() * 100;
  for (let i = 0; i < n; i++) {
    const y = S.pos[i * 3 + 1], u = S.uv[i * 2], v = S.uv[i * 2 + 1], where = S.wh[i], hN = y / Math.max(0.01, top);
    if (P.wrap === 'plastic' && P.form === 'round') { const w = mix(wrap, [wrap[0] * 1.6 + 0.004, wrap[1] * 1.6 + 0.004, wrap[2] * 1.6 + 0.004], 0.5 + 0.5 * vn(u * 3 + sd, v * 2, 21)); col.push(...w); continue; }
    const streak = 0.5 + 0.5 * vn(u * 1.5 + sd, v * 60, 23), fleck = vn(u * 30, v * 30 + sd, 29);
    let c = mix(straw, light, clamp(0.25 + 0.5 * hN + 0.25 * streak, 0, 1) * 0.7);
    if (where === 1) c = mix(c, mix(straw, old, 0.25), 0.35 + 0.2 * Math.sin(TAU * v * 18));   /* the cut ends and the spiral: the inner hay, a shade deeper */
    if (where === 3) c = mix(c, [0.08, 0.07, 0.05], 0.6);   /* the twine */
    c = mix(c, old, clamp(P.age * (0.55 + 0.45 * hN) + 0.1 * fleck * P.age, 0, 1));
    c = mix(c, damp, clamp(P.damp * Math.pow(1 - clamp(hN * 2.4, 0, 1), 1.6) + (where === 2 ? 0.3 * P.damp : 0), 0, 1));
    const k = 0.9 + 0.2 * streak; col.push(c[0] * k, c[1] * k, c[2] * k);
  }
  return col;
}

/** a level's geometry: position, normal, uv, colour */
export function levels(THREE, params, level = 0, seed = 1) {
  const P = hayBale.validate(params), rnd = mulberry(hashSeed('hay-bale', seed)), S = surface(P, level, rnd), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(S.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(S.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(paint(P, S, rnd), 3));
  g.setIndex(S.idx); g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
}
export const trianglesOf = (params, level = 0) => { const P = hayBale.validate(params), [a, b] = GRID[P.form][level]; return P.form === 'square' ? 2 * (4 * a * Math.max(2, b) + 2 * Math.max(2, b) * Math.max(2, b)) : P.form === 'windrow' ? 2 * a * b * Math.max(1, Math.round(P.rows)) * Math.max(1, Math.round(P.length / 6)) : 2 * a * b; };

/** the one material of a form: the vertex colour, fine fibre ribs along u, the shared breakup, a tinted sheen of dry straw toward the rim; plastic is glossy and near-black */
function material(env, P, seed) {
  const { THREE, TSL } = env, { attribute, uv, float, vec3, mix: tmix, sin, abs, dot, normalize, pow, clamp: tc, positionView, normalView } = TSL;
  const plastic = P.wrap === 'plastic' && P.form === 'round', B = breakupUniforms(TSL, { breakup: 1, breakValue: 0.06, breakRibs: 0.5, breakCrease: 0.3 }, P.size, seed % 97);
  const m = new THREE.MeshStandardNodeMaterial({ roughness: plastic ? 0.3 : 0.88, metalness: 0 }), base = attribute('color', 'vec3'), q = uv();
  const fibre = float(0.9).add(sin(q.y.mul(420).add(sin(q.x.mul(37)).mul(2))).mul(0.06)).add(sin(q.y.mul(1310).add(q.x.mul(5))).mul(0.04));
  const col = colourBreakup(TSL, base.mul(plastic ? float(1) : fibre), { THREE, U: B.U, size: P.size, seed: seed % 97 });
  const ndv = abs(dot(normalize(normalView), normalize(positionView.negate()))), rim = pow(float(1).sub(ndv), 3);
  m.colorNode = col;
  m.emissiveNode = plastic ? vec3(0) : tmix(vec3(0), vec3(0.32, 0.25, 0.1), rim.mul(0.35)).mul(tc(float(1).sub(float(P.age)), 0, 1));
  m.userData.breakup = B; m.name = 'hay-' + P.form + (plastic ? '-wrapped' : '');
  return m;
}

export function create(env, o = {}) {
  const { THREE } = env, P = hayBale.validate(o.params ?? {}), placements = o.placements?.length ? o.placements : [{ x: 0, y: 0, z: 0 }], group = new THREE.Group(), lv = o.lod ?? (o.tier === 'phone' ? 1 : 0);
  const mat = material(env, P, o.seed ?? 1), geos = [];
  placements.forEach((pl, i) => { const seed = hashSeed(String(pl.id ?? i), o.seed ?? 1), r = mulberry(seed), g = levels(THREE, P, lv, seed); geos.push(g);
    const mesh = new THREE.Mesh(g, mat); mesh.position.set(pl.x ?? 0, pl.y ?? 0, pl.z ?? 0); mesh.rotation.set(0, (pl.yaw ?? 0) + (r() - 0.5) * 0.2, (r() - 0.5) * 0.04); mesh.scale.setScalar(pl.scale ?? 1);
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = 'gap-hay-bale'; group.add(mesh); });
  /*
 * its own lower levels for a carpet (recipe-members.js reads group.userData.lodLevels: the mid and far bodies of the first placement, the same material, never drawn
 * here), so the cells draw hay-bale.lods.js's 3 rungs, not a clustered quarter (a 6 m windrow's mid had been 38 triangles)
 */
  if (lv === 0) { const seed = hashSeed(String(placements[0].id ?? 0), o.seed ?? 1); group.userData.lodLevels = [1, 2].map((l) => { const g = levels(THREE, P, l, seed); geos.push(g); return new THREE.Mesh(g, mat); }); group.userData.lodPixels = [220, 60]; }
  const tris = geos.slice(0, placements.length).reduce((s, g) => s + g.index.count / 3, 0);
  const sockets = (kind) => placements.map((pl, i) => { const bb = geos[i].boundingBox; return { p: [pl.x ?? 0, (pl.y ?? 0) + (kind === 'top' ? bb.max.y : 0), pl.z ?? 0], up: [0, 1, 0], scale: bb.max.x - bb.min.x, rank: 0, host: i }; });
  return { group, count: placements.length, tris, sockets, params: P, material: mat, update() {}, step() {}, setOffset() {}, grow() {}, dispose() { for (const g of geos) g.dispose(); mat.dispose(); group.removeFromParent(); } };
}

const PRESETS = {
  'round-bale': { label: 'Round hay bale', description: 'A round bale of fresh hay lying on its side, the spiral rolled into its ends, settled a little flat where it sits.', tags: ['round bale', 'hay bale', 'bale', 'hay', 'harvest', 'field', 'farm', 'english countryside', 'summer'], params: { form: 'round' } },
  'round-bale-old': { label: 'Round bale, weathered', description: 'A round bale left out all winter: grey-brown, sagging and dark with damp at the foot.', tags: ['round bale', 'old', 'weathered', 'grey', 'winter', 'rotting', 'farm'], params: { form: 'round', age: 0.85, damp: 0.8, squash: 0.28, lumps: 0.6, rough: 0.7 } },
  'round-bale-wrapped': { label: 'Wrapped silage bale', description: 'A round bale wrapped tight in glossy black plastic for silage.', tags: ['silage', 'wrapped bale', 'black bale', 'plastic', 'round bale', 'farm'], params: { form: 'round', wrap: 'plastic', squash: 0.16, lumps: 0.2 } },
  'square-bale': { label: 'Small square straw bale', description: 'A small square bale of golden straw tied with two bands of twine, the flakes ridging its sides.', tags: ['square bale', 'small bale', 'straw bale', 'hay bale', 'bale', 'straw', 'twine', 'farm', 'stack'], params: { form: 'square', colorStraw: '#dcbc70', colorLight: '#f0e0a8', age: 0.1 } },
  'windrows-raked': { label: 'Raked hay rows', description: 'A strip of a cut hay field raked into four long parallel rows, drying before the baler comes.', tags: ['windrow', 'windrows', 'rows of hay', 'raked hay', 'cut hay', 'haymaking', 'hay field', 'field', 'english countryside'], params: { form: 'windrow', rows: 4, gap: 4.5, length: 24, colorStraw: '#b8a85a', colorLight: '#dccf8a', age: 0.05, damp: 0.2, lumps: 0.45, rough: 0.5 } },
  'windrow': { label: 'Hay windrow', description: 'Cut hay raked into a long low row across the field, drying in the sun before baling.', tags: ['windrow', 'cut hay', 'hay row', 'raked hay', 'drying hay', 'haymaking', 'hay meadow', 'field'], params: { form: 'windrow', colorStraw: '#b8a85a', colorLight: '#d8c888', age: 0.05, damp: 0.2 } },
};
export const hayBale = makeGap({
  id: 'gap-hay-bale', label: 'Hay and straw', note: 'Round and square bales and raked rows of cut hay, every one a little different, weathered by its own age.',
  tags: ['hay', 'straw', 'bale', 'bales', 'harvest', 'farm', 'field', 'english countryside', 'haymaking'], group: 'Farm', roles: ['bale', 'hay', 'straw', 'prop', 'field-prop'],
  schema, presets: PRESETS, create, extra: { levels, trianglesOf },
});
export default hayBale;
