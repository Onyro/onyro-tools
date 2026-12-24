// clearings.js: WHERE A FOREST GIVES WAY. One field over every keep-out a planned forest must respect (carpet-layers.js planLayers o.clearings), pure JS. Each clearing clears what is inside it and THINS a band round it, so it reads as a glade, never a punched hole; water clearings (lakes, falls and their pools) mark their band wet, where the planner brings water-loving trees and bank shrubs in. const F = clearingField(list) F.at(x, z, pad = 0) -> { clear 0..1 (gone), band 0..1 (the thinning ring round it), wet 0..1 (a water clearing's band and inside), ground 0..1 (clear for the ground layers) } clearings (records, saved as they are): { kind: 'disc', x, z, r, margin, trees } an Add item's footprint (a house, a rock, a person) plus its margin (the forest's knob `clearing`); trees: false leaves the trees to make room by relaxing aside (space.js makeRoom) and clears only the ground layers under it, the glade band still thinning { kind: 'lake', lake | outline: [[x, z]...], margin } the lake's own outline (sea/lake-land.js outlineOf, its spline through the nodes), not a disc; wet { kind: 'fall', fall, margin } a waterfall: the run from top to bottom (its width and gorge) and its plunge pool; wet { kind: 'stroke', pts: [[x, z]...], r, erase, ground } the clearing brush: a soft capsule along the stroke; erase brings the trees back; ground false leaves the ground layers standing Strokes apply in order, so an erase stroke takes back only what came before it.
import { outlineOf } from './sea/lake-land.js';

const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/* THE KNOB: `clearing` on a forest add (params.clearing), metres of thinning ring round an item set in the wood; a lake's ring is 1.6 x it */
export const CLEARING_KNOB = { key: 'clearing', def: 6, min: 0, max: 30, step: 0.5, label: 'Clearing', plain: 'How wide the glade round a house, rock or lake set in the wood is: the trees thin out across it', words: ['glade', 'clearing', 'open round the house', 'trees close in'] };

/** distance from (x, z) to the segment a-b */
const segD = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
/** signed distance to a closed polygon [[x, z]...]: negative inside */
const polySD = (P, x, z) => { let d = Infinity, inside = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; d = Math.min(d, segD(x, z, xj, zj, xi, zi)); if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi || 1e-9) + xi) inside = !inside; } return inside ? -d : d; };
const lineD = (P, x, z) => { if (P.length === 1) return Math.hypot(x - P[0][0], z - P[0][1]); let d = Infinity; for (let i = 1; i < P.length; i++) d = Math.min(d, segD(x, z, P[i - 1][0], P[i - 1][1], P[i][0], P[i][1])); return d; };

/** one clearing -> { sd(x, z) signed distance to its edge (negative inside), margin, wet, ground, erase, box } */
function shapeOf(c, knob) {
  const M = (k) => Math.max(0, c.margin ?? knob * k);
  if (c.kind === 'disc') return { sd: (x, z) => Math.hypot(x - c.x, z - c.z) - c.r, margin: M(1), wet: !!c.wet, ground: c.ground !== false, trees: c.trees !== false, box: [c.x, c.z, c.r] };
  if (c.kind === 'lake') { const P = c.outline ?? (c.lake ? outlineOf(c.lake, 10) : []); if (P.length < 3) return null; const cx = P.reduce((a, p) => a + p[0], 0) / P.length, cz = P.reduce((a, p) => a + p[1], 0) / P.length, r = Math.max(...P.map((p) => Math.hypot(p[0] - cx, p[1] - cz)));
    const shelf = c.lake?.knobs?.shelf ?? 3; return { sd: (x, z) => polySD(P, x, z) - shelf * 0.35, margin: M(1.6), wet: true, ground: true, box: [cx, cz, r] }; }
  if (c.kind === 'fall') { const f = c.fall ?? c, T = f.top, Bt = f.bottom; if (!T || !Bt) return null; const w = (f.width ?? 4) * (1 + (f.knobs?.gorge ?? 0.5)) + 2, pr = Math.max(5, (f.width ?? 4) * 2.2 * (f.knobs?.pool ?? 1));
    return { sd: (x, z) => Math.min(segD(x, z, T[0], T[1], Bt[0], Bt[1]) - w, Math.hypot(x - Bt[0], z - Bt[1]) - pr), margin: M(1.4), wet: true, ground: true, box: [(T[0] + Bt[0]) / 2, (T[1] + Bt[1]) / 2, Math.hypot(T[0] - Bt[0], T[1] - Bt[1]) / 2 + pr] }; }
  if (c.kind === 'stroke') { const P = c.pts ?? []; if (!P.length) return null; const r = c.r ?? 4, cx = P.reduce((a, p) => a + p[0], 0) / P.length, cz = P.reduce((a, p) => a + p[1], 0) / P.length;
    return { sd: (x, z) => lineD(P, x, z) - r, margin: c.margin ?? r * 0.6, soft: r * 0.35, wet: false, ground: c.ground !== false, erase: !!c.erase, box: [cx, cz, Math.max(...P.map((p) => Math.hypot(p[0] - cx, p[1] - cz))) + r] }; }
  return null;
}

/** the field over a list of clearings (see the header); knob: the forest's `clearing` margin (m) */
export function clearingField(list = [], knob = CLEARING_KNOB.def) {
  const S = (list ?? []).map((c) => shapeOf(c, knob)).filter(Boolean);
  /*
 * SPEED: a 16 m grid of the
 * clearings that can reach each cell (box + margin + a pad of up to GPAD), in list order so erase strokes still apply in order; a wider pad or a short list loops over all, as before
 */
  const GC = 16, GPAD = 8, G = S.length > 8 ? new Map() : null, NONE = [];
  if (G) S.forEach((sh) => { const [bx, bz, br] = sh.box, R = br + sh.margin + GPAD + 1; for (let gx = Math.floor((bx - R) / GC); gx <= Math.floor((bx + R) / GC); gx++) for (let gz = Math.floor((bz - R) / GC); gz <= Math.floor((bz + R) / GC); gz++) { const k = gx * 100003 + gz; let l = G.get(k); if (!l) G.set(k, (l = [])); l.push(sh); } });
  const at = (x, z, pad = 0) => {
    let clear = 0, band = 0, wet = 0, ground = 0;
    const L = G && pad <= GPAD ? G.get(Math.floor(x / GC) * 100003 + Math.floor(z / GC)) ?? NONE : S;
    for (const s of L) {
      const [bx, bz, br] = s.box; if (Math.hypot(x - bx, z - bz) > br + s.margin + pad + 1) continue;
      const d = s.sd(x, z) - pad, soft = s.soft ?? 0.6, c = 1 - sm(-soft, soft, d), b = d > 0 && s.margin > 0 ? 1 - sm(0, s.margin, d) : d <= 0 ? 1 : 0;
      if (s.erase) { clear *= 1 - c; band *= 1 - c; ground *= 1 - c; continue; }
      if (s.trees !== false) clear = Math.max(clear, c); band = Math.max(band, s.trees === false ? (d > 0 ? b * 0.5 : 0) : b); if (s.wet) wet = Math.max(wet, b); if (s.ground) ground = Math.max(ground, c);
    }
    return { clear, band, wet, ground };
  };
  return { at, count: S.length, empty: !S.length };
}
