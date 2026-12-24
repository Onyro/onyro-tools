// under-kit.js: the small tools every under-canopy member of the grove engine shares: a blade record, a root record, the plain plant record, vector helpers. @part job: shared helpers of understorey.js and understorey-b3.js (moved out of understorey.js so a second file of members needs no circular import)
import { SPECIES } from './jungle-species.js';
import { BLADE } from './trees.js';
import { plainRoot } from './palms.js';

export const STUB = 16, GOLDEN = 2.39996, TAU = Math.PI * 2;
export const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const merge = (base, over) => { const out = JSON.parse(JSON.stringify(base)); for (const [k, v] of Object.entries(over)) out[k] = v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object' ? { ...out[k], ...v } : v; return out; };
/* the plain record every non-colonised jungle plant shares (jungle-species.js plantBase, as the monstera carries it) */
export const plant = (over) => { const b = merge(SPECIES.monstera, {}); delete b.herb; return merge(b, { region: 'both', group: 'under', ...over }); };

/* a blade leaving `base` at azimuth a and elevation e (the big-leaves.js leaf, with a face that may be given) */
export function blade(o) {
  const dir = norm([Math.cos(o.a) * Math.cos(o.e), Math.sin(o.e), Math.sin(o.a) * Math.cos(o.e)]);
  let face = o.face ?? cross(norm([-Math.sin(o.a), 0, Math.cos(o.a)]), dir); if (!o.face && face[1] < 0) face = face.map((v) => -v);
  return { base: o.base, dir, face, node: o.node, rnd: o.r, length: o.len, width: o.width, type: o.type ?? BLADE.entire, profile: o.profile ?? 'ovate', petiole: o.petiole ?? 0.06, count: o.count ?? 10,
    droop: o.droop ?? 0.3, fold: o.fold ?? 0.2, curl: o.curl ?? 0.2, twist: o.twist ?? 0, rows: o.rows ?? 12, cols: o.cols ?? 3, damage: o.damage ?? 0 };
}
/* a root record whose species can be retuned per plant (a buttress or a mound's flutes by its knobs) */
export const rootOf = (species, args, sp) => { const R = plainRoot(species, args); if (sp) R.sp = merge(R.sp, sp); return R; };
export const stubEnd = (G, i) => { G.flag[i] |= STUB; return i; };
