// living-skin.js: THE LIVING SKIN. What every organism wears over its own palette, under one switch (Camera card, Close detail: Before is the material bit for bit), each family with its OWN marks in a few lines, as the villas' walls have (villa-marks.js), never one skin for all: drift the colour turns a little from throat to rim, the throat and the hollows deep and rich (never grey), the rims a touch brighter; every preset keeps its hue marks by region: beads on a disc, warts in rows on a column, spots under a bulb's skin, veins to a petal's edge, dust on its rim, pores on a base; two reads of the baked relief volume, four noises each wet a film of water: a second, tight highlight of its own on the relief, lit by every light and stopped by its shadow (materials/blocks/skin.js), its tint turning a little at grazing angles: the restrained iridescence light more of the light through where the flesh is thin glow an accent only: a family's few bright points, off in the hollows COST: at most two reads and one branch, skipped once a pixel is as large as the largest mark; sizes are shares of the organism's height, so a thumb-sized one and a tree wear the same skin. Colour stays view-independent and the marks are held off while a capture is taken; the film and the light are light. No attribute, no vertex buffer, no new program: every number is a uniform. LIVING_SCHEMA, LIVING_KEYS, livingUniforms(TSL, K) -> { U, set } livingSkin(TSL, THREE, o) -> { colour(c), rough, normal(nView), wet, light, veil } | null o { kind, U, size (node, metres of the rest shape), p (rest point), uv, along (0 root.. 1 tip), bend (-1 hollow.. 1 ridge), thin (0..1), part } applyLiving(TSL, mat, L) the colour, the roughness and the normal of a finished material (its skin block gets L.wet and L.light through skinNodes' inputs.living)
import { VEIN_KEYS } from './vein-tree.js';
import { reliefVolume, RELIEF_VOLUME, RELIEF_DEPTH } from './relief-volume.js';
import { closeSwitchU, bendView } from './close-detail.js'; import { viewLayerOn } from './breakup.js';

const num = (def, max, desc, plain) => ({ type: 'number', default: def, min: 0, max, desc, plain, live: true, group: 'colour' });
export const LIVING_SCHEMA = {
  livingMarks: num(1, 2, 'the marks of this skin: its beads, warts, spots, veins, pores or dust, by region (0 off)', 'skin marks'),
  livingDrift: num(1, 2, 'how far the colour turns and deepens from the throat to the rim (0 the plain palette)', 'throat to rim'),
  livingWet: num(1, 2, 'a film of water: small bright highlights of its own, with a little colour in them at the edges (0 dry)', 'wet film'),
  livingLight: num(1, 2, 'extra light through the thin parts: rims, petals and tentacles (0 as the material has it)', 'backlit rims'),
};
export const LIVING_KEYS = Object.keys(LIVING_SCHEMA);
/** the four sliders for a recipe's schema, in its own group (x: { group }) */
export const livingLike = (x = {}) => Object.fromEntries(LIVING_KEYS.map((k) => { const d = { ...LIVING_SCHEMA[k] }; delete d.group; return [k, { ...d, ...x }]; }));
/** a JSON.stringify replacer for a mesh cache's key: these sliders are the material's, one never rebuilds a mesh */
export const notLiving = (k, v) => (k === 'silk' ? (v > 0 ? 1 : undefined) : k in LIVING_SCHEMA || /^silk[A-Z]/.test(k) || VEIN_KEYS.includes(k) ? undefined : v);   /* silk on or off stays in the key: the point colours of a combed petal are baked without a step (fungus.js) */   /* and the silk skin's (silk-skin.js) */
const held = (k, v) => { const d = LIVING_SCHEMA[k], x = +v; return v === undefined || v === null || v === '' || !Number.isFinite(x) ? d.default : Math.min(d.max, Math.max(0, x)); };
export function livingUniforms(TSL, K = {}) { const U = Object.fromEntries(LIVING_KEYS.map((k) => [k, TSL.uniform(held(k, K[k]))])); return { U, set(k = {}) { for (const n of LIVING_KEYS) if (k[n] !== undefined) U[n].value = held(n, k[n]); } }; }

/* what the volume holds (2 to 98 per cent of it): grain x -0.9 to 0.9; crease -0.64 (the thin valleys: 5 per cent under -0.56) to 1.2; pits -0.92 (a hole's floor, rare, to -3) to 0.9; beads -0.6 (the joints) to 0.9 (a bead's crown).
   y, z and w are slopes, -3.7 to 3.7: masks, not tones */
const GRAIN = 0, CREASE = 1, PITS = 2, BEADS = 3;
/** each family: mean (what its marks and its light add, taken off the colour, so New is as bright as Before), veil (the same for the light through), hue (radians the colour turns from root to tip: a few degrees, a saved palette stays itself), deep (how dark and rich the throat goes), wet, thin (extra light through), film (colour in the film), rim (the skin's own colour caught at its edges), flow [noise
 *  tiles round, along] when it has veins, marks(S). Round 1 leaned on relief and every body turned to pebbled leather: what lives is smooth. The structure is colour that follows the body, seen through a wet clear skin; relief
 *  is a few hundredths, only where a real bump stands (a bead, a wart). Each has a motif to read at arm's length and a fine one for the nose */
const KINDS = {
  /* the disc: a plate of close pale beads with dark violet joints; its ribbons plain, their tips pale; pores between */
  disc: { mean: 0.96, veil: 0.9, hue: 0.12, deep: 0.5, wet: 0.8, thin: 0.35, film: 0.6, rim: 0.4, marks(S) {
    const b = S.vol(0.0082, BEADS, 0.2), g = S.vol(0.0011, BEADS, 0.6), plate = S.is(2), k = plate.mul(0.8).add(0.2);
    S.mul(S.v3(0.22, 0.26, 0.5), S.s(0.05, 0.6, b.x.negate()).mul(k)); S.lift(S.s(0.2, 0.9, b.x).mul(k).mul(0.6)); S.mul(S.v3(0.56, 0.62, 0.8), S.s(0.1, 0.6, g.x.negate()).mul(0.7)); S.lift(S.s(0.55, 0.95, g.x).mul(0.3));
    S.bump(b, 0.2, k); S.bump(g, 0.09); S.wet(S.s(0.1, 0.8, b.x).mul(0.7).add(0.3)); } },
  /* the column with its crown: sticky warts in the flutes, each a pale cushion in a dark ring; tentacles ringed, peppered with sting cells, clear at the tip */
  column: { mean: 0.9, veil: 0.9, hue: 0.12, deep: 0.5, wet: 0.7, thin: 0.5, film: 0.5, rim: 0.3, marks(S) {
    const t = S.is(4), w = S.vol(0.0125, BEADS, 0.35), g = S.vol(0.0013, PITS, 0.7), here = S.s(-0.4, 0.2, w.y).mul(S.one(t));
    S.mul(S.v3(0.26, 0.3, 0.5), S.s(-0.2, 0.3, w.x).mul(S.one(S.s(0.35, 0.6, w.x))).mul(here).mul(0.8)); S.lift(S.s(0.4, 0.8, w.x).mul(here).mul(1.1)); S.bump(w, 0.18, here);
    const ring = S.sin(S.along.mul(38).add(w.x.mul(0.9))); S.mul(S.v3(0.62, 0.42, 0.5), S.s(0.1, 0.9, ring).mul(t).mul(S.see(0.02)).mul(0.6)); S.mul(S.v3(0.35, 0.26, 0.34), S.s(0.7, 1.05, g.x.negate()).mul(t.mul(0.6).add(0.25))); S.tone(g.x.mul(0.05));
    S.wet(S.s(0.4, 0.8, w.x).mul(here).mul(0.6).add(t.mul(0.5)).add(0.3)); } },
  /* the bulb: a taut clear skin; soft pale spots under it, each in its own dark halo; fine blood vessels; pinprick pores. Smooth: the slime lies flat */
  bulb: { mean: 0.9, veil: 1, hue: 0.1, deep: 0.55, wet: 1, thin: 0.35, film: 0.8, rim: 0.35, marks(S) {
    const b = S.vol(0.0145, BEADS, 0.15), v = S.vol(0.0068, CREASE, 0.5), g = S.vol(0.0011, PITS, 0.75), spot = S.s(0.55, 1, b.x), halo = S.s(0.05, 0.5, b.x).mul(S.one(spot)), vessel = S.s(0.36, 0.6, v.x.negate());
    S.mul(S.v3(0.5, 0.26, 0.32), halo.mul(0.7)); S.lift(spot.mul(0.55)); S.mul(S.v3(0.5, 0.16, 0.2), vessel.mul(0.6).mul(S.one(spot))); S.mul(S.v3(0.5, 0.36, 0.38), S.s(0.75, 1.1, g.x.negate()).mul(0.6)); S.tone(g.x.mul(0.05)); S.wet(S.s(-0.5, 0.8, v.x).mul(0.5).add(0.5)); } },
  /* the petal: veins that run to the edge and fork, silk between them, pale dust gathering at the very rim; dry but for the throat */
  petal: { mean: 0.8, veil: 0.86, hue: -0.14, deep: 0.62, wet: 0.35, thin: 0.5, film: 0.7, rim: 0.4, flow: [10, 1.3], marks(S) {
    const v = S.flow(CREASE, 0.3), g = S.vol(0.0021, CREASE, 0.4), out = S.one(S.s(0.86, 1.04, S.along)).mul(0.7).add(0.3), vein = S.s(0.2, 0.5, v.x.negate()), net = S.s(0.12, 0.6, g.x.negate());
    S.mul(S.v3(0.5, 0.14, 0.3), vein.mul(out).mul(0.85)); S.mul(S.v3(0.74, 0.5, 0.64), net.mul(S.one(vein)).mul(0.42)); S.lift(S.s(0.1, 1.1, v.x).mul(0.2)); S.lift(S.s(0.1, 1.2, g.x).mul(0.12));
    S.rough(vein.mul(-0.1)); S.wet(S.one(S.s(0.1, 0.5, S.along)).add(vein.mul(0.6)).add(0.1)); } },
  /* sea glass: a clear body with nacre lying in it in drifts, small round windows, pinpricks of bubble */
  glass: { mean: 0.95, veil: 0.88, hue: 0.2, deep: 0.6, wet: 1.1, thin: 0.5, film: 1, rim: 0.55, marks(S) {
    const d = S.vol(0.0095, GRAIN, 0.25), g = S.vol(0.0016, BEADS, 0.6); S.mul(S.v3(0.3, 0.55, 0.95), S.s(0.1, 0.8, d.x).mul(0.6)); S.mul(S.v3(0.95, 0.52, 0.9), S.s(0.1, 0.8, d.x.negate()).mul(0.45)); S.lift(S.s(0.55, 0.9, g.x).mul(0.55)); S.mul(S.v3(0.35, 0.45, 0.66), S.s(0.1, 0.6, g.x.negate()).mul(0.5)); S.bump(g, 0.06); S.wet(S.s(0.2, 0.9, g.x).mul(0.5).add(0.45)); } },
  /* the willow: corded limbs with dark furrows; its tips pearls, banded in nacre, a dark breath at the waist */
  pearl: { mean: 0.93, veil: 0.88, hue: 0.14, deep: 0.55, wet: 1, thin: 0.4, film: 1, rim: 0.4, marks(S) {
    const c = S.vol(0.0052, CREASE, 0.55), g = S.vol(0.0011, GRAIN, 0.2), limb = S.one(S.s(1.4, 1.6, S.part)), tip = S.one(limb), band = S.sin(c.x.mul(2.4).add(S.along.mul(9)));
    S.mul(S.v3(0.36, 0.4, 0.5), S.s(0.2, 0.55, c.x.negate()).mul(limb).mul(0.8)); S.lift(S.s(0.4, 1.1, c.x).mul(limb).mul(0.4)); S.mul(S.v3(0.86, 0.74, 0.95), S.s(0, 0.9, band).mul(tip).mul(0.5)); S.mul(S.v3(0.74, 0.95, 0.92), S.s(0, 0.9, band.negate()).mul(tip).mul(0.45)); S.tone(g.x.mul(0.05)); S.bump(c, 0.12, limb); S.wet(tip.mul(0.8).add(0.2)); } },
  /* succulent fronds: clear windows in the skin where the light gets in, a fine net between them, salt on the ribs */
  succulent: { mean: 0.9, veil: 0.95, hue: -0.12, deep: 0.55, wet: 0.6, thin: 0.5, film: 0.7, rim: 0.35, marks(S) {
    const b = S.vol(0.0105, BEADS, 0.45), g = S.vol(0.0013, PITS, 0.1), win = S.s(0.4, 0.85, b.x); S.lift(win.mul(0.38)); S.mul(S.v3(0.5, 0.28, 0.46), S.s(-0.2, 0.4, b.x).mul(S.one(win)).mul(0.6)); S.paint(S.v3(0.95, 0.93, 0.9), S.s(0.75, 1.1, g.x.negate()).mul(S.s(0, 0.7, S.bend)).mul(0.8)); S.mul(S.v3(0.55, 0.34, 0.5), S.s(0.35, 0.8, g.x.negate()).mul(0.6)); S.lift(S.s(0.3, 0.8, g.x).mul(0.16)); S.wet(win.mul(0.6).add(0.3)); } },
  /* a skin that already carries its own marks (coral studio, the filament cup's fine grain): only the water, the light and the depth */
  film: { mean: 1, veil: 0.78, hue: 0.05, deep: 0.28, wet: 0.8, thin: 0.4, film: 0.7, rim: 0.25, marks(S) { const g = S.vol(0.0042, BEADS, 0.3); S.tone(g.x.mul(0.05)); S.bump(g, 0.08); S.wet(S.s(-0.2, 0.8, g.x)); } },
};
/** 1 while the living skin draws (New, and no capture): the breakup's finest octave is skipped there (shading/breakup.js o.lean), so the skin costs one read less than it adds */
export const livingLean = (TSL) => closeSwitchU(TSL).mul(viewLayerOn(TSL));
export const LIVING_KINDS = Object.keys(KINDS);

export function livingSkin(TSL, THREE, o) {
  const D = KINDS[o.kind]; if (!D) return null; const { Fn, If, float, vec2, vec3, vec4, mat4, floor, fract, clamp, mix, smoothstep, step, length, max, abs, sin, cos, cross, dot } = TSL;
  const tex = reliefVolume(THREE), n = RELIEF_VOLUME.size, U = o.U, on = closeSwitchU(TSL).mul(viewLayerOn(TSL)), H = float(o.size), ZERO = float(0);
  const along = clamp(o.along ?? ZERO, 0, 1).toVar('lsAlong'), bend = clamp(o.bend ?? ZERO, -1, 1).toVar('lsBend'), thin = clamp(o.thin ?? ZERO, 0, 1).toVar('lsThin'), part = float(o.part ?? 0), p0 = vec3(o.p ?? TSL.positionGeometry);
  const PAINTS = /S\.paint/.test(String(D.marks)), BUMPS = /S\.bump/.test(String(D.marks));   /* a family that lays no foreign colour, or no relief, carries neither */
  const run = Fn(() => {
    /* everything with a screen derivative is held before the branch (WGSL derivative uniformity) */
    const p = p0.div(H).toVar('lsP'), fp = max(length(TSL.fwidth(p)).mul(0.7071), 1e-6).toVar('lsFp'), fl = D.flow ? vec3(vec2(o.uv).x.mul(D.flow[0]), along.mul(D.flow[1]), part.mul(0.37)).toVar('lsFlow') : null, ff = fl ? length(TSL.fwidth(fl.xy)).mul(4 * 0.7071).toVar('lsFf') : null;
    const M = vec3(1).toVar('lsM'), O = vec3(0).toVar('lsO'), N = vec3(0).toVar('lsN'), Z = vec3(0).toVar('lsZ');   /* Z: roughness, wet, spare */
    If(U.livingMarks.mul(on).greaterThan(0.001).and(fp.lessThan(0.012)), () => {
      const read = (r, fam) => TSL.texture3D(tex, vec3(r.xy, fract(r.z).mul(n).add(1 + fam * (n + 2)).div(RELIEF_DEPTH))).level(0).toVar(), grad = new Map();
      const S = { v3: vec3, along, bend, thin, part, sin, one: (x) => float(1).sub(x), s: (a, b, x) => (a < b ? smoothstep(a, b, x) : float(1).sub(smoothstep(b, a, x))), is: (id) => float(1).sub(step(0.5, abs(part.sub(id)))), see: (c) => float(1).sub(smoothstep(0.15, 0.45, fp.div(c))),
        /* four noises at a point of the rest shape: a height and its three slopes; cell a share of the organism's height. Turned off the axes so no face shows the volume's grid */
        vol(cell, fam, salt) { const q = p.div(cell * 4).toVar(), r = vec3(q.x.mul(0.8).add(q.z.mul(0.6)), q.y.mul(0.8).add(q.x.mul(0.36)).sub(q.z.mul(0.48)), q.z.mul(0.64).sub(q.x.mul(0.48)).add(q.y.mul(0.6))).add(vec3(salt, salt * 1.7, salt * 2.3)).toVar(), t = read(r, fam), k = S.see(cell).toVar();
          const w = vec4(t.x, t.yzw.div(3.6)).mul(k).toVar(); grad.set(w, () => vec3(t.y.mul(0.8).add(t.z.mul(0.36)).sub(t.w.mul(0.48)), t.z.mul(0.8).add(t.w.mul(0.6)), t.y.mul(0.6).sub(t.z.mul(0.48)).add(t.w.mul(0.64))).mul(k).mul(0.25)); return w; },
        /* the same along the part's own flow (round it, up it): what runs to the edge */
        flow(fam, salt) { const t = read(fl.add(vec3(0, salt, salt * 1.3)), fam), k = float(1).sub(smoothstep(0.15, 0.45, ff)); return vec4(t.x, t.yzw.div(3.6)).mul(k).toVar(); },
        tone: (x) => M.mulAssign(float(1).add(x)), mul: (m, a) => { const k = mix(vec3(1), vec3(m), a); if (PAINTS) { const q = k.toVar(); M.mulAssign(q); O.mulAssign(q); } else M.mulAssign(k); }, paint: (c, a) => { const k = clamp(a, 0, 1).toVar(); M.mulAssign(float(1).sub(k)); O.assign(mix(O, vec3(c), k)); }, lift: (a) => M.mulAssign(float(1).add(a)),
        rough: (x) => Z.x.addAssign(x), wet: (x) => Z.y.addAssign(x), bump: (w, a, m) => N.subAssign(grad.get(w)().mul(m == null ? float(a) : float(m).mul(a))) };
      D.marks(S); const k = U.livingMarks.mul(on); M.assign(max(mix(vec3(1), M, k), 0)); O.mulAssign(k); N.mulAssign(k); Z.mulAssign(vec3(k, 1, 1));
    }).Else(() => { Z.y.assign(0.35); });
    return mat4(vec4(M, Z.x), vec4(O, Z.y), vec4(N, 0), vec4(float(1).sub(smoothstep(0.0004, 0.004, fp)), float(1).sub(smoothstep(0.002, 0.012, fp).mul(0.8)), 0, 0));
  });
  const r = run().toVar('livingR'), dk = U.livingDrift.mul(on).toVar('lsDk'), fine = r.element(3).y, throat = float(1).sub(smoothstep(0, 0.6, along)).mul(D.deep).mul(fine.mul(0.55).add(0.45)).toVar(), hollow = max(bend.negate(), 0).mul(fine), ridge = max(bend, 0).mul(fine);   /* folds finer than a pixel ease off: from far they only sparkle */
  const LUM = vec3(0.2126, 0.7152, 0.0722), ang = along.sub(0.5).mul(D.hue).mul(dk), cs = cos(ang).toVar(), sn = sin(ang).toVar(), K1 = 0.57735;
  return {
    kind: o.kind,
    /** the colour: turned round the grey axis from root to tip, the throat and hollows darker and richer in their own hue, the rims a little brighter; then the marks */
    colour: (c0) => { const c = vec3(c0).toVar(), axis = vec3(K1), turned = max(c.mul(cs).add(cross(axis, c).mul(sn)).add(axis.mul(dot(axis, c)).mul(float(1).sub(cs))), 0).toVar(), dp = throat.add(hollow.mul(0.75)).mul(dk).toVar(), Y = dot(turned, LUM);
      const rich = max(mix(vec3(Y), turned, float(1).add(dp.mul(1.1))), 0).mul(float(1).sub(dp.mul(0.74).min(0.86))).mul(float(1).add(smoothstep(0.55, 1, along).mul(0.1).add(ridge.mul(0.1)).add(throatBack(D)).mul(dk))).mul(mix(float(1), float(D.mean), on)); const marked = rich.mul(r.element(0).xyz); return PAINTS ? marked.add(r.element(1).xyz) : marked; },
    rough: r.element(0).w,
    normal: BUMPS ? (nV) => bendView(TSL, nV, r.element(2).xyz) : null,
    /** the film: how wet here, and how far its highlight's hue turns at a grazing angle (light: never in the albedo) */
    wet: { k: r.element(1).w.mul(U.livingWet).mul(on).mul(D.wet), film: float(D.film), pin: r.element(3).x, rim: U.livingWet.mul(on).mul(D.rim).mul(r.element(3).y.mul(0.7).add(0.3)) },
    /** what the light through the flesh passes: the marks, deeper than on the lit side, and the throat and hollows */
    veil: mix(vec3(1), TSL.pow(max(r.element(0).xyz, 1e-4), vec3(1.45)).mul(D.veil ?? 1), on).toVar('lsVeil'),
    light: float(1).add(U.livingLight.mul(on).mul(D.thin).mul(thin)),
  };
}
/** what the deep throat takes from the mean, given back along the rest of the part, so a preset keeps its brightness */
const throatBack = (D) => D.deep * 0.16;
/** the skin on a finished material */
export function applyLiving(TSL, mat, L, { alpha = false } = {}) {
  if (!L) return mat; Object.defineProperty(mat.userData, 'newLook', { value: true, configurable: true, enumerable: false }); /* the Playground's New look and Today chips ask for it */ const c = mat.colorNode, a = c && Object.prototype.hasOwnProperty.call(c, 'a') ? c.a : null; void alpha;
  mat.colorNode = L.colour(c); if (a) Object.defineProperty(mat.colorNode, 'a', { value: a, configurable: true });
  if (L.normal) mat.normalNode = L.normal(mat.normalNode ?? TSL.normalize(TSL.normalViewGeometry)); mat.roughnessNode = TSL.clamp(TSL.float(mat.roughnessNode ?? mat.roughness ?? 0.6).add(L.rough), 0.05, 1); return mat;
}
