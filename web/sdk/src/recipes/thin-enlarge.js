// thin-enlarge.js: THIN AND ENLARGE WITH DISTANCE, one rule for everything that is a heap of small pieces. As the camera gets further, a hedge, a shrub, a tree's crown, a floral mass or a carpet keeps FEWER and LARGER pieces (leaf cards, blades, flower heads) so its silhouette and its coverage hold while its cost falls. The idea is ez-tree's area-preserving level of detail (Daniel Greenheck, MIT, github.com/dgreenheck/ez-tree, src/lib/tree.js: every second leaf kept and the leaf up by 1.25 to 1.3, under the exact sqrt 2 because that looks like balloons); the rule below is ours: a ladder of distance (from, to) and the share kept at `to` (floor), the same curve the carpet engine's cull always had. keep(d) 1 inside `from`, falling smoothly to `floor` at `to` (the share of the pieces that stand) grow(d) keep^-comp, capped: how much larger each piece is (comp 0.45 for a 2D piece such as a leaf card: 1.43 at a keep of 0.45, 2.2 at 0.16; measured on the countryside, a crown keeps its coverage to within 1 per cent at 0.45 and loses 3 per cent at 0.36; 0.5 is the exact area rule, used for a blade width) scale(d, h) the size a piece with hash h (0..1, fixed per piece) is drawn at: 0 once it is thinned out (a soft band, so none pops), grow(d) while it stands One ladder, two engines: the carpet (carpet.js) reads it for the rows it keeps and the size of their members, the botany leaf cards (botany/materials.js, driven by treefield.js) for the cards of a hedge, a shrub or a tree. The JS twins (thinKeep, thinGrow) are the same arithmetic for the checks and the CPU packers.
export const THIN_COMP = 0.45, THIN_BAND = 0.1;

const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a || 1))); return t * t * (3 - 2 * t); };
/** the share of pieces kept at distance d (m) on the ladder { from, to, floor } */
export const thinKeep = (d, L) => 1 + (L.floor - 1) * sstep(L.from, L.to, d);
/** how much larger each kept piece is drawn */
export const thinGrow = (keep, comp = THIN_COMP, cap = 3) => Math.min(cap, Math.pow(Math.max(keep, 1e-3), -comp));
/** the size factor of a piece with hash h at distance d: 0 when thinned out, thinGrow when it stands */
export const thinScale = (d, h, L, comp = THIN_COMP, cap = 3) => { const k = thinKeep(d, L); return Math.min(1, Math.max(0, (k - h * (1 - THIN_BAND)) / THIN_BAND)) * thinGrow(k, comp, cap); };

/*
 * The shader twin. o: { from, to, floor, comp, cap } as numbers or uniform nodes (the carpet passes its own uniforms, so a tier change moves both). Returns node builders and the uniforms.
 * Arithmetic masks, no select(); keep is a.toVar() where it is reused.
 */
export function createThin(env, o = {}) {
  const { TSL } = env, { uniform, float, clamp, pow, min } = TSL;
  const asU = (v, d) => (v !== undefined && typeof v === 'object' ? v : uniform(v ?? d));
  const U = { from: asU(o.from, 10), to: asU(o.to, 30), floor: asU(o.floor, 0.45), comp: asU(o.comp, THIN_COMP), cap: asU(o.cap, 3) };
  const sstep3 = (a, b, x) => { const t = clamp(float(x).sub(a).div(float(b).sub(a).max(1e-4)), 0, 1); return t.mul(t).mul(float(3).sub(t.mul(2))); };
  /* o.mul(d), a node of the distance, scales the share kept (the carpet budget's density past its near core); grow follows it, so the survivors cover */
  const keep0 = (d) => float(1).add(U.floor.sub(1).mul(sstep3(U.from, U.to, d))), keep = o.mul ? (d) => keep0(d).mul(o.mul(d)) : keep0;
  const grow = (d, comp, cap) => min(cap ?? U.cap, pow(keep(d).max(1e-3), (comp === undefined ? U.comp : float(comp)).negate()));
  const scale = (d, h, comp, cap) => { const k = keep(d).toVar(), live = clamp(k.sub(float(h).mul(1 - THIN_BAND)).div(THIN_BAND), 0, 1); return live.mul(min(cap ?? U.cap, pow(k.max(1e-3), (comp === undefined ? U.comp : float(comp)).negate()))); };
  return { U, keep, grow, scale, set(p = {}) { for (const k of Object.keys(U)) if (p[k] != null && U[k].value !== undefined) U[k].value = p[k]; } };
}
