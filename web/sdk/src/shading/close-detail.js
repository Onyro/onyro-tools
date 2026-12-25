// CLOSE DETAIL, the surface that keeps opening up as you walk to it. Every other noise of ours is sized by the object (breakup.js: the finest is size / 50) or stops at a fixed size, so close up it is one blur. Here the octaves are picked by the PIXEL: three rungs of a fixed ladder of real sizes (2^k metres, so the pattern is stuck to the surface), the finest about FINEST pixels wide. As the eye moves, the finest fades in and the coarsest out: never a pop, and never a feature small enough to shimmer. WHAT IT ADDS: relief (the volume's own exact slope: a bump with no second tap and no screen derivative, safe in a branch and on meshlets), creases darker and richer in the surface's own hue with crests a little paler, and a rougher crease with a smoother crest. The mean colour stays: what is baked from far (cards, tiles, solid levels) still matches. WHAT IT COSTS: three 3D fetches (relief-volume.js), and only near: closeSize is the largest feature a surface may show, so once a pixel is larger than closeSize / 4 (plaster at 3 cm: from about 9 m; bark at 6 cm: 17 m) a branch skips the whole block. One program per material as before: every number is a uniform. KEEPS: the paint is a difference over the base, so the relief stays on top of it) and the bakes (a card's or a tile's pixel is larger than closeSize / 4, so it bakes without it). CLOSE_SCHEMA, CLOSE_DEFAULTS, CLOSE_KEYS five sliders any recipe merges in: closeDetail (how much), closeRelief, closeSize (cm), closeCrease, closeKind (grain, crease, pits, beads) closeKnobs(K, def), closeUniforms(TSL, K, def) -> { U, set(k) } def: the class's own starting values; a value a saved item carries wins closeDetail(TSL, THREE, o) -> { h, crease, crest, grad, colour(c), rough, normal(n), normalView(nV, toView) } o { U, p (the rest point, metres; default positionGeometry), pw (the drawn world point), scale (metres a unit of p), gain (a node: how much of it this spot takes; a smooth bark less), axis (a direction in p's space) and stretch (features this many times longer along it: bark up its trunk, grain along a board), upright (true for anything drawn as copies or on meshlets: the turn from the rest shape to the world is read from the normal, before and after, since no matrix of the copy reaches the fragment) } colour a vec3 node -> vec3; rough is added to a roughness; normal bends a normal of p's own space; normalView bends a view-space normal, toView the turn from p's space to the view (default the object's) closeSwitch.set('new' | 'before') the one switch on the page (Camera card, Close detail): before = every surface as it was, the block skipped
import { reliefVolume, RELIEF_VOLUME, RELIEF_DEPTH } from './relief-volume.js';
import { viewLayerOn } from './breakup.js'; import { newLook } from './look-rounds.js';
import { veinTree, ribTilt } from './vein-tree.js';

export const FINEST = 6;   /* pixels across the finest rung's cell at the moment it is weightless; its cells hold one softer octave of half the size */
const FAM = RELIEF_VOLUME.families, num = (def, min, max, desc, plain) => ({ type: 'number', default: def, min, max, desc, plain, live: true, group: 'close' });
export const CLOSE_SCHEMA = {
  closeDetail: num(1, 0, 2, 'how much fine surface shows as you come close (0 off; far away nothing changes)', 'close detail'),
  closeRelief: num(0.12, 0, 0.6, 'how deep the fine surface is in the light', 'fine relief'),
  closeSize: num(4, 0.2, 40, 'the largest feature the fine surface may have, in centimetres: 3 for plaster, 12 for bark', 'largest feature'),
  closeCrease: num(0.3, 0, 1, 'how much darker and richer the hollows of the fine surface are', 'fine creases'),
  closeKind: { type: 'enum', enum: FAM.slice(), default: 'grain', desc: 'what the fine surface is made of: grain (plaster, skin), crease (bark, flesh), pits (stone, rust), beads (moss, leather)', plain: 'fine surface', live: true, group: 'close' },
};
export const CLOSE_KEYS = Object.keys(CLOSE_SCHEMA), CLOSE_DEFAULTS = Object.fromEntries(CLOSE_KEYS.map((k) => [k, CLOSE_SCHEMA[k].default]));
/** the five knobs: a saved item's own value, else the class's, else the default, held to its range */
export function closeKnobs(K = {}, def = {}) {
  const out = {}; for (const k of CLOSE_KEYS) { const d = CLOSE_SCHEMA[k], v = K?.[k] ?? def[k] ?? d.default; out[k] = d.type === 'enum' ? (d.enum.includes(v) ? v : d.default) : Number.isFinite(+v) ? Math.min(d.max, Math.max(d.min, +v)) : d.default; } return out;
}
/** what each family's creases take from the mean brightness (measured over the volume), given back so the mean colour stays */
const LIFT = [0.02, 0.001, 0.02, 0.014];
const vals = (B) => ({ amount: B.closeDetail, relief: B.closeRelief, size: B.closeSize / 100, crease: B.closeCrease, kind: Math.max(0, FAM.indexOf(B.closeKind)), lift: LIFT[Math.max(0, FAM.indexOf(B.closeKind))] });
/** the knobs as one vec4 and one float (a slider moves a value, nothing recompiles) */
export function closeUniforms(TSL, K = {}, def = {}) { const v = vals(closeKnobs(K, def)), U = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, TSL.uniform(x)])); let cur = { ...K }; return { U, set(k = {}) { cur = { ...cur, ...k }; const n = vals(closeKnobs(cur, def)); for (const x in n) U[x].value = n[x]; } }; }

const KEY = 'gl.look.close', G = () => (globalThis.__closeDetail ??= { mode: choice(), U: null });
function choice() { try { const q = new URLSearchParams(globalThis.location?.search ?? '').get('close'); if (q === 'new' || q === 'before') return q; return globalThis.localStorage?.getItem?.(KEY) === 'before' ? 'before' : 'new'; } catch { return 'new'; } }
/** New or Before for the whole page, kept for this device (?close=before the shortcut) */
export const closeSwitch = { get mode() { return G().mode; }, set(m, { keep = true } = {}) { const g = G(); g.mode = m === 'before' ? 'before' : 'new'; if (g.U) g.U.value = g.mode === 'new' ? 1 : 0; if (keep) try { globalThis.localStorage?.setItem?.(KEY, g.mode); } catch { /* storage off */ } return g.mode; } };
/** the bark's: 0 while bark waits for its round (look-rounds.js) */
export const barkSwitchU = (TSL) => (newLook('bark') ? closeSwitchU(TSL) : TSL.float(0));
export const closeSwitchU = (TSL) => { const g = G(); return (g.U ??= TSL.uniform(g.mode === 'new' ? 1 : 0)); };

/** a pixel's width in metres at a world point: from the camera's own projection and the size of the target being drawn, so a half-size render, a card bake and a telephoto each get their own octaves */
export const pixelAt = (TSL, pw) => { const c = TSL.cameraProjectionMatrix.mul(TSL.cameraViewMatrix.mul(TSL.vec4(pw, 1))); return TSL.abs(c.w).mul(2).div(TSL.abs(TSL.cameraProjectionMatrix.element(1).y).mul(TSL.screenSize.y)); };

export function closeDetail(TSL, THREE, o) {
  if (o.U.off) return { colour: (c) => c, normalView: (n) => n, rough: TSL.float(0), h: TSL.float(0) };   /* a kind that waits for its round: nothing of it is in the shader */
  const { float, vec3, vec4, int, exp2, log2, floor, fract, clamp, length, max, min, mix, step, smoothstep, normalize, dot, cos, sin, abs, If, Loop, Fn } = TSL, U = o.U, tex = reliefVolume(THREE), n = RELIEF_VOLUME.size, on = U.amount.mul(closeSwitchU(TSL)).mul(viewLayerOn(TSL));
  const run = Fn(([p, px, k]) => {   /* -> the slope (a unit relief's) and the height, both already faded */
    const out = vec4(0).toVar('cdOut'), L = log2(max(px.mul(FINEST), 0.0004)).toVar('cdL');
    If(k.greaterThan(0.001).and(exp2(L).lessThan(U.size.mul(1.5))), () => {
      const r0 = floor(L).toVar('cdR'), f = L.sub(r0).toVar('cdF');
      Loop({ start: int(0), end: int(3), type: 'int', condition: '<' }, ({ i }) => {
        const j = float(i), cell = exp2(r0.add(j).add(1)).toVar('cdCell'), w = mix(float(1).sub(f), mix(float(1), f, step(1.5, j)), step(0.5, j)).mul(float(1).sub(j.mul(0.22))).mul(float(1).sub(smoothstep(U.size.mul(0.5), U.size.mul(1.5), cell))).toVar('cdW');
        /* each rung turned about y by its own angle, then tipped (0.8, 0.6), and shifted: the ladder never lines up and no face of a box lies along the volume */
        const a = r0.add(j).mul(2.399).toVar('cdA'), c = cos(a).toVar('cdC'), s = sin(a).toVar('cdS'), z1 = p.x.mul(s).add(p.z.mul(c)).toVar('cdZ');
        const q = vec3(p.x.mul(c).sub(p.z.mul(s)), p.y.mul(0.8).add(z1.mul(0.6)), z1.mul(0.8).sub(p.y.mul(0.6))).div(cell.mul(4)).add(a.mul(vec3(0.37, 0.71, 0.13))).toVar('cdQ');
        const t = TSL.texture3D(tex, vec3(q.xy, fract(q.z).mul(n).add(1).add(U.kind.mul(n + 2)).div(RELIEF_DEPTH))).level(0).mul(w).toVar('cdT');   /* + 1: past the guard slice */
        const gz = t.z.mul(0.6).add(t.w.mul(0.8)).toVar('cdG'); out.addAssign(vec4(t.y.mul(c).add(gz.mul(s)), t.z.mul(0.8).sub(t.w.mul(0.6)), gz.mul(c).sub(t.y.mul(s)), t.x));
      });
      out.assign(vec4(out.xyz.mul(0.25), out.w).mul(k));   /* a tile is four cells and the relief grows with its cell, so the slope is the same at every size */
    });
    return out;
  });   /* no setLayout: three keeps a laid-out Fn's text for every later build, and the uniforms read inside it (size, kind) would name the first build's slots; it is called once a material, so nothing is written twice */
  const p0 = vec3(o.p ?? TSL.positionGeometry), p1 = o.scale == null || o.scale === 1 ? p0 : p0.mul(o.scale), ax = o.axis ? vec3(o.axis) : null, sq = ax ? float(1).sub(float(1).div(o.stretch ?? 3)) : null, along = (v) => v.sub(ax.mul(dot(v, ax).mul(sq)));   /* the squash is its own transpose, so the slope comes back through the same sum */
  const r = run(ax ? along(p1) : p1, pixelAt(TSL, o.pw ?? TSL.positionWorld), o.gain ? on.mul(o.gain) : on).toVar('closeR'), h = r.w, grad = ax ? along(r.xyz) : r.xyz;
  const live = clamp(TSL.abs(h).mul(4), 0, 1);   /* the lift only where the block draws */
  const crease = clamp(h.negate().sub(0.35), 0, 1.2).toVar('closeCr'), crest = clamp(h.sub(0.35), 0, 1.2), slope = grad.mul(U.relief);
  const bend = (N, g) => { const s = g.sub(N.mul(dot(g, N))), l = length(s); return normalize(N.sub(s.mul(min(float(1), float(0.9).div(max(l, 1e-4)))))); };   /* the slope along the surface, never past about 42 degrees */
  /* a copy stands turned about its up: the angle between the rest normal and the drawn one, seen from above; a face that looks straight up tells nothing and keeps the rest turn */
  const turned = (g) => { const a = TSL.normalGeometry, b = TSL.normalWorldGeometry, c = a.x.mul(b.x).add(a.z.mul(b.z)), s = a.z.mul(b.x).sub(a.x.mul(b.z)), l = c.mul(c).add(s.mul(s)), k = TSL.inverseSqrt(max(l, 1e-8)), on2 = step(1e-5, l), C = mix(float(1), c.mul(k), on2).toVar(), S = s.mul(k).mul(on2).toVar(); return vec3(g.x.mul(C).add(g.z.mul(S)), g.y, g.z.mul(C).sub(g.x.mul(S))); };
  return {
    h, crease, crest, grad, U,
    /** the brightness alone (about 1), for a host whose colour is mixed later */
    tone: float(1).add(h.mul(0.3).add(crest.mul(0.55)).sub(crease.mul(0.75)).add(live.mul(U.lift)).mul(U.crease)),
    colour: (c0) => { const c = vec3(c0), k = crease.mul(U.crease), Y = dot(c, vec3(0.2126, 0.7152, 0.0722)); return max(mix(vec3(Y), c, float(1).add(k.mul(0.8)).sub(crest.mul(U.crease).mul(0.3))), 0).mul(float(1).add(h.mul(0.3).add(crest.mul(0.55)).sub(crease.mul(0.75)).add(live.mul(U.lift)).mul(U.crease))); },
    rough: crease.mul(0.14).sub(crest.mul(0.1)).mul(min(U.crease.mul(4), 1)),
    normal: (N) => bend(N, slope),
    normalView: (nV, toView = null) => bend(nV, toView ? toView(slope) : TSL.cameraViewMatrix.mul(vec4(o.upright ? turned(slope) : TSL.modelNormalMatrix.mul(slope), 0)).xyz),
  };
}
/** a view-space normal bent by a slope given in the rest shape's own space, for anything drawn as copies or on meshlets: the turn from the rest shape to the world is read from the normal before and after (no matrix of the
 *  copy reaches the fragment). The slope lies along the surface, never past about 42 degrees; no slope leaves the normal as it was */
export function bendView(TSL, nV, slope) {
  const { float, vec3, vec4, step, mix, max, min, dot, length, normalize } = TSL, a = TSL.normalGeometry, b = TSL.normalWorldGeometry, c = a.x.mul(b.x).add(a.z.mul(b.z)), s = a.z.mul(b.x).sub(a.x.mul(b.z)), l = c.mul(c).add(s.mul(s)), k = TSL.inverseSqrt(max(l, 1e-8)), on = step(1e-5, l), C = mix(float(1), c.mul(k), on).toVar(), S = s.mul(k).mul(on).toVar(), g = vec3(slope).toVar();
  const v = TSL.cameraViewMatrix.mul(vec4(g.x.mul(C).add(g.z.mul(S)), g.y, g.z.mul(C).sub(g.x.mul(S)), 0)).xyz, N = vec3(nV).toVar(), t = v.sub(N.mul(dot(v, N))).toVar(), q = length(t); return normalize(N.add(t.mul(min(float(1), float(0.9).div(max(q, 1e-4))))));
}
/** the block on a finished node material whose colour, normal and roughness are its own: colourNode, normalNode and roughnessNode are wrapped, everything else stays (mat.userData.close = its uniforms: { U, set }) */
export function applyClose(TSL, THREE, mat, C, o = {}) {
  const D = closeDetail(TSL, THREE, { U: C.U, ...o }), c = mat.colorNode, nN = mat.normalNode; if (!c) return D;
  mat.colorNode = c.getNodeType && o.alpha ? TSL.vec4(D.colour(TSL.vec4(c).xyz), TSL.vec4(c).w) : D.colour(c);
  if (nN || o.normal !== false) mat.normalNode = D.normalView(nN ?? TSL.normalViewGeometry, o.toView);
  mat.roughnessNode = clampR(TSL, TSL.float(mat.roughnessNode ?? mat.roughness ?? 0.8).add(D.rough)); Object.defineProperty(mat.userData, 'close', { value: C, enumerable: false, configurable: true, writable: true }); return D;
}
const clampR = (TSL, r) => TSL.clamp(r, 0.03, 1);

// ---- THE MACRO LADDER The same three reads picked by the pixel, but every rung is a thing of its own at its own real size, never the same noise smaller: 24 mm folds (valleys deep, crests pale) 8 mm pores or warts 2.7 mm dots in the accent colour 0.9 mm a net of cells 0.3 mm grain The coarse rung is read first and tells the next where to gather; rows round the part, bands along it, its valleys and its rim do the same by arithmetic. One height drives colour, relief, gloss and the light through. The light in the thin parts is the scene's own, coming through (veil): it flares when the light stands behind and calms in front. Only a trace is emission (macroTip). MACRO_SCHEMA, MACRO_KEYS, macroUniforms(TSL, THREE, K) -> { U, set } a material wears it when its knob `macro` is above 0 when built (alien-sheets/material.js) macroSkin(TSL, THREE, o) -> what livingSkin gives (living-skin.js), and glow o { U, L (livingUniforms), uv (across 0..1, metres along), along, bend, occ, thin, inside (1 in a mouth), rungs (a node: macroRungs(size)), on, veins (veinUniforms' U or none), seed }
const mnum = (def, min, max, desc, plain, x = {}) => ({ type: 'number', default: def, min, max, desc, plain, live: true, group: 'skin', ...x });
export const MACRO_SCHEMA = {
  macro: mnum(0, 0, 2, 'detail that keeps opening as you come close: folds, pores or warts, dots, cells, grain (0 the plain skin)', 'macro detail', { live: false }),
  macroRelief: mnum(1, 0, 2, 'how deep all of it stands in the light', 'macro relief'),
  macroFold: mnum(0.6, 0, 1.5, 'soft folds a couple of centimetres wide', 'soft folds'),
  macroLumps: mnum(0.5, -1.5, 1.5, 'under 0 pores, over 0 warts, about 8 mm', 'pores or warts'),
  macroDots: mnum(0.6, 0, 1.5, 'small dots in the accent colour, gathered where the larger forms say', 'accent dots'),
  macroCell: mnum(0.6, 0, 1.5, 'a net of cells under a millimetre', 'cell net'),
  macroGrain: mnum(0.5, 0, 1.5, 'the finest grain, for the nose', 'finest grain'),
  macroRows: mnum(0, 0, 60, 'dots and lumps in this many rows round the part (0 scattered)', 'in rows'),
  macroNet: mnum(0, 0, 1.5, 'a net of pale veins in the thin parts, on every scale, in place of lumps and dots', 'vein net'),
  macroBand: mnum(0, 0, 10, 'bands along the part, this many centimetres apart (0 none)', 'bands (cm)'),
  macroDepth: mnum(0.8, 0, 1.5, 'how deep and rich the foot, the valleys and the mouths go', 'deep colour'),
  macroTip: mnum(0.3, 0, 2, 'light held in the tips and dots', 'lit tips'),
  macroWalk: mnum(0.8, 0, 1.5, 'how far the colour walks from the foot over the body to the tips', 'foot to tip'),
  macroIris: mnum(0.4, 0, 1.5, 'the hue turning along the bends of the form', 'iridescence'),
  macroEdge: mnum(0.7, 0, 2, 'light from behind caught on the sides', 'backlit edge'),
  macroInner: mnum(0.35, 0, 1, 'how much light the thick body lets through', 'light in the body'),
  colFoot: { type: 'color', default: '#4a2470', desc: 'the foot', plain: 'foot', live: true, group: 'skin' },
  colTop: { type: 'color', default: '#ff9a6a', desc: 'the upper part and the light on the edges', plain: 'top', live: true, group: 'skin' },
  colDeep: { type: 'color', default: '#1b1f6e', desc: 'the valleys, mouths and pores', plain: 'valleys', live: true, group: 'skin' },
  colDots: { type: 'color', default: '#ffd9a0', desc: 'the dots, and the light in the tips', plain: 'accent', live: true, group: 'skin' },
};
/** a kind's character as knobs: pores in pores; polyp dots; bands and fuzz; a cell net the light comes through; beads in rows */
export const MACRO_LOOKS = {
  'sponge': { macro: 1, macroLumps: -1.3, macroFold: 0.4, macroDots: 0.2, macroCell: 0.5, macroGrain: 0.5, livingWet: 0, colDots: '#ffc27a', macroTip: 0.1, colFoot: '#5a1f66', colDeep: '#6a1430', sheen: 1.2, skinFilm: 0.6, skinCurve: 1, macroDepth: 0.6, macroIris: 0.35, macroEdge: 1.2, colTop: '#ff9440', through: 1.8, livingLight: 1.8, colTip: '#ff7a3a', macroInner: 0.5 },
  'soft coral': { macro: 1, macroLumps: 0.9, macroFold: 0.1, macroDots: 1.2, macroCell: 0.4, macroGrain: 0.2, livingLight: 2, colDots: '#fff0c4', macroTip: 0.8, colFoot: '#5b2bb0', colDeep: '#4a148a', sheen: 0.9, skinFilm: 0.5, skinCurve: 1, macroIris: 0.3, macroEdge: 1, colTop: '#ff5f9a', through: 1.8, colTip: '#ff4f9a', macroInner: 0.4 },
  'feather': { macro: 1, macroLumps: 0, macroFold: 0, macroBand: 0.25, macroDots: 0.15, macroCell: 0.8, macroGrain: 0.4, colDots: '#fff2b0', macroTip: 0.8, colFoot: '#9a1040', colDeep: '#3a0f3c', sheen: 0.8, skinFilm: 0.4, skinCurve: 1, macroIris: 0.4, macroEdge: 1.2, colTop: '#ffc23a', macroInner: 0.4 },
  'sheet': { macro: 1, macroLumps: 0, macroNet: 1.3, macroFold: 0.5, macroDots: 0, macroCell: 1.2, macroGrain: 0.5, macroRelief: 0.8, livingLight: 1.5, colDots: '#e8ff8a', macroTip: 0.3, colFoot: '#005f86', colDeep: '#073a78', sheen: 0.7, skinFilm: 0.5, skinCurve: 1, macroIris: 0.3, macroWalk: 1.5, macroEdge: 0.8, colTop: '#e4ff3a', through: 1.3, colTip: '#8fe860' },
  'anemone': { macro: 1, macroLumps: 1, macroFold: 0.5, macroRows: 24, macroDots: 1, macroCell: 0.9, macroGrain: 0.7, livingLight: 1.3, colDots: '#ffd76a', macroTip: 0.9, colFoot: '#5a2ab8', colDeep: '#141c7a', sheen: 1, skinFilm: 0.9, skinCurve: 1, macroIris: 0.6, macroEdge: 1.2, colTop: '#ff7f8a', macroWalk: 1, colTip: '#38b6ff', macroInner: 0.55, through: 1.6, macroDepth: 0.45 },
};
export const MACRO_KEYS = Object.keys(MACRO_SCHEMA);
/** the coat's own number (coatSkin): folds and undersides darker and richer, crests lighter and warmer, about the same mean */
export const FORM_SCHEMA = { macroForm: mnum(1, 0, 1.5, 'folds darker and richer, crests lighter and warmer', 'form contrast') };
/* no lit tips; iridescence 0: no turning hue; micro bump 0: no relief). The Close detail switch at Before gives the old look */
export const COATS = {
  'siphon': { macro: 1, macroForm: 1.2, macroLumps: 0.12, macroNet: 0.5, macroFold: 0.5, macroDots: 0.25, macroCell: 1.3, macroGrain: 0.9, macroRelief: 0.45, macroDepth: 0.6, macroIris: 0.14, macroEdge: 1.2, macroInner: 0.55, macroTip: 0.3, macroWalk: 0.1, livingWet: 0.7, livingLight: 0.45 },
  'bowl coral': { macro: 1, macroForm: 1.5, macroLumps: 0.15, macroFold: 0.6, macroRows: 0, macroDots: 0.12, macroCell: 1.5, macroGrain: 1, macroRelief: 0.35, macroDepth: 0.55, macroIris: 0.12, macroEdge: 1, macroInner: 0.4, macroTip: 0.08, macroWalk: 0.2, livingWet: 0.7, livingLight: 0.5 },
  'tideglass': { macro: 1, macroForm: 1, macroLumps: 0.08, macroNet: 0.5, macroFold: 0.5, macroDots: 0.12, macroCell: 1.5, macroGrain: 1, macroRelief: 0.4, macroDepth: 0.3, macroIris: 0.04, macroEdge: 1.1, macroInner: 0.5, macroTip: 0.3, macroWalk: 0.06, livingWet: 0.55, livingLight: 0.1 },
  'fluted': { macro: 1, macroForm: 1.25, macroLumps: 0.2, macroFold: 0.45, macroDots: 0.12, macroCell: 1.5, macroGrain: 1.2, macroRelief: 0.45, macroDepth: 0.75, macroIris: 0.15, macroEdge: 1.1, macroInner: 0.4, macroTip: 0.25, macroWalk: 0.08, livingWet: 0.8, livingLight: 0.05 },
  'disc': { macro: 1, macroForm: 1.05, macroLumps: 0.2, macroFold: 0.4, macroDots: 0.2, macroCell: 0.9, macroGrain: 0.5, macroRelief: 0.5, macroDepth: 0.5, macroIris: 0.04, macroEdge: 1, macroInner: 0.4, macroTip: 0.08, macroWalk: 0.1, livingWet: 0.45, livingLight: 0.3 },
};
/* a coat's knobs for one variation: */
/* own: the item's own knobs. Its four living sliders each scale what the coat has of theirs, so 1 is the coat as made and 0 takes it away; before, a coat's numbers simply replaced them and the sliders did nothing */
const OWN = { livingWet: ['livingWet'], livingLight: ['livingLight'], livingMarks: ['macroDots', 'macroGrain', 'macroLumps', 'macroNet'], livingDrift: ['macroDepth', 'macroInner', 'macroWalk', 'macroTip'] };
const scaled = (C, own) => { const o = { ...C }; if (own) for (const [k, L] of Object.entries(OWN)) { const x = +own[k]; if (own[k] != null && own[k] !== '' && Number.isFinite(x) && x !== 1) for (const n of L) if (o[n] !== undefined) o[n] *= Math.max(0, x); } return o; };
export const coatKnobs = (kind, { accent, off = {}, own = null } = {}) => ({ ...scaled(COATS[kind], own), ...(accent ? { colDots: accent } : {}), ...(off.glow ? { macroTip: 0 } : {}), ...(off.film ? { macroIris: 0 } : {}), ...(off.bump ? { macroRelief: 0 } : {}), ...(off.through ? { livingLight: 0 } : {}), ...(off.curve ? { macroForm: 0 } : {}) });
/** the rungs an item needs: folds go on by threes up to about a sixth of its size, so a five metre plant has form from ten metres and grain from three centimetres */
export const macroRungs = (size) => Math.min(9, Math.max(MACRO_RUNGS, Math.floor(Math.log((+size || 0.3) / 6 / MACRO_FINEST) / Math.log(MACRO_STEP)) + 1));
const mheld = (k, v) => { const d = MACRO_SCHEMA[k] ?? FORM_SCHEMA[k], x = +v; return v === undefined || v === null || v === '' || !Number.isFinite(x) ? d.default : Math.min(d.max, Math.max(d.min, x)); };
export function macroUniforms(TSL, THREE, K = {}) { const isC = (k) => MACRO_SCHEMA[k]?.type === 'color', U = Object.fromEntries(MACRO_KEYS.concat('macroForm').map((k) => [k, TSL.uniform(isC(k) ? new THREE.Color(K[k] ?? MACRO_SCHEMA[k].default) : mheld(k, K[k]))])); return { U, set(k = {}) { for (const n of Object.keys(U)) if (k[n] !== undefined) { if (isC(n)) U[n].value.set(k[n]); else U[n].value = mheld(n, k[n]); } } }; }
export const MACRO_FINEST = 0.0003, MACRO_STEP = 3, MACRO_RUNGS = 5;   /* metres of the smallest cell, the step between two rungs, how many */
export function macroSkin(TSL, THREE, o) {
  const { Fn, If, Loop, float, vec2, vec3, vec4, mat4, int, floor, fract, clamp, mix, smoothstep, step, length, max, min, abs, sin, cos, dot, exp2, log2 } = TSL, U = o.U, L = o.L, on = o.on, tex = reliefVolume(THREE), n = RELIEF_VOLUME.size, one = (x) => float(1).sub(x);
  const uv = vec2(o.uv), along = clamp(o.along, 0, 1).toVar('mcAlong'), bend = clamp(o.bend, -1, 1).toVar('mcBend'), thin = clamp(o.thin, 0, 1).toVar('mcThin'), S3 = Math.log2(MACRO_STEP), V = o.veins ?? null, RUNGS = o.rungs ?? float(MACRO_RUNGS);
  const run = Fn(() => {
    const p = vec3(o.p ?? TSL.positionGeometry).toVar('mcP'), fp = max(length(TSL.fwidth(p)).mul(0.7071), 1e-6).toVar('mcFp'), fu = length(vec2(TSL.dFdx(uv.x), TSL.dFdy(uv.x))).toVar('mcFu'), fv = length(vec2(TSL.dFdx(uv.y), TSL.dFdy(uv.y))).toVar('mcFv');   /* derivatives first, outside the branch */
    const tone = float(0).toVar('mcTone'), deep = float(0).toVar('mcDeep'), dots = float(0).toVar('mcDots'), rough = float(0).toVar('mcRough'), wet = float(0.4).toVar('mcWet'), N = vec3(0).toVar('mcN'), T = vec2(0).toVar('mcT'), web = float(0).toVar('mcWeb'), speck = float(0).toVar('mcSpeck'), vein = float(0).toVar('mcVein');
    const l = max(log2(fp.mul(9 / MACRO_FINEST)).div(S3), 0.55).toVar('mcL'), rows = U.macroRows, rowOn = step(0.5, rows).mul(one(smoothstep(0.15, 0.4, fu.mul(rows)))).toVar('mcRowOn'), row = cos(uv.x.mul(rows).mul(Math.PI * 2)).mul(rowOn).toVar('mcRow');
    const bs = max(U.macroBand.mul(0.01), 1e-4), bandOn = step(0.05, U.macroBand).mul(one(smoothstep(0.15, 0.4, fv.div(bs)))), band = smoothstep(-0.1, 0.7, sin(uv.y.div(bs).mul(Math.PI * 2))).mul(bandOn).toVar('mcBand');
    deep.addAssign(band.mul(0.6)); tone.addAssign(row.mul(0.06)); rough.addAssign(band.mul(0.06).add(step(U.macroLumps, -0.05).mul(0.3)));
    If(U.macro.mul(on).greaterThan(0.001).and(l.lessThan(RUNGS)), () => {
      const leaf0 = smoothstep(0.25, 0.6, thin).toVar('mcL0'), r0 = floor(l).toVar('mcR'), f = l.sub(r0).toVar('mcF'), carry = float(0).toVar('mcC');
      Loop({ start: int(0), end: int(3), type: 'int', condition: '<', name: 'mcI' }, ({ mcI }) => {
        const j = float(mcI), k = r0.add(2).sub(j).toVar('mcK'), w = mix(mix(f, 1, step(0.5, j)), one(f), step(1.5, j)).mul(step(k, RUNGS.sub(0.5))).toVar('mcW'), is = (x) => one(step(0.5, abs(k.sub(x))));
        const k4 = step(3.5, k).toVar('mcK4'), k3 = is(3).toVar('mcK3'), k2 = is(2).toVar('mcK2'), k1 = is(1).toVar('mcK1'), k0 = is(0).toVar('mcK0'), pit = step(U.macroLumps, 0).toVar('mcPit'), lump = abs(U.macroLumps), bore = pit.mul(k3.add(k2)).toVar('mcBo');   /* pores are the beads turned inside out, two sizes of them: small ones in the walls of the large */
        const net = U.macroNet.min(1).mul(leaf0).toVar('mcNt'), netOn = step(0.5, net), fam = k4.add(k1).add(k3.add(k2).mul(3)).add(k1.mul(netOn).mul(2)), cell = exp2(k.mul(S3)).mul(MACRO_FINEST), a = k.mul(2.399).add(0.7).toVar('mcA'), c = cos(a).toVar('mcCa'), s = sin(a).toVar('mcSa'), z1 = p.x.mul(s).add(p.z.mul(c)).toVar('mcZ');
        const q = vec3(p.x.mul(c).sub(p.z.mul(s)), p.y.mul(0.8).add(z1.mul(0.6)), z1.mul(0.8).sub(p.y.mul(0.6))).div(cell.mul(4)).add(a.mul(vec3(0.37, 0.71, 0.13)));
        const t = TSL.texture3D(tex, vec3(q.xy, fract(q.z).mul(n).add(1).add(fam.mul(n + 2)).div(RELIEF_DEPTH))).level(0).toVar('mcTx'), h = t.x.toVar('mcH'), gz = t.z.mul(0.6).add(t.w.mul(0.8)).toVar('mcG'), g = vec3(t.y.mul(c).add(gz.mul(s)), t.z.mul(0.8).sub(t.w.mul(0.6)), gz.mul(c).sub(t.y.mul(s))).mul(0.25);
        /* where the small gathers: on the crowns of the larger form, along the rows, at the rim, out of the far valleys */
        const here = smoothstep(-0.12, 0.42, carry.mul(0.7).add(row.mul(0.7)).add(bend.mul(0.5)).add(along.mul(0.25)).add(rowOn.mul(-0.25)).add(0.1)).toVar('mcHere');
        const hole = smoothstep(mix(0.46, 0.02, here), mix(0.78, 0.42, here), h).mul(pit), ring = smoothstep(-0.4, 0, h).mul(one(smoothstep(0.05, 0.3, h))).mul(pit), crown = smoothstep(0.3, 0.75, h).mul(one(pit)), moat = smoothstep(-0.45, 0, h).mul(one(smoothstep(0.1, 0.45, h))).mul(one(pit)), m3 = k3.add(k2.mul(pit).mul(0.8)).mul(one(netOn)).mul(lump).mul(w).mul(mix(here, here.mul(0.5).add(0.5), pit)).toVar('mcM3');
        const web1 = one(smoothstep(-0.44, -0.3, h)).mul(leaf0).mul(netOn).mul(k3.add(k2.mul(0.8)).add(k1.mul(0.6))).mul(w).toVar('mcW1'), valley = smoothstep(0.1, 0.65, h.negate()).toVar('mcVa'), line = smoothstep(0.42, 0.62, h.negate()).toVar('mcLn'), leaf = max(k4.add(k1).mul(net), k3.add(k2).mul(netOn).mul(net)).toVar('mcLf'), dot2 = smoothstep(mix(0.62, 0.2, here), mix(0.74, 0.46, here), h).mul(smoothstep(0.02, 0.35, here.mul(along.mul(1.4).add(0.1)).min(1))).mul(k2).mul(one(netOn)).mul(one(pit.mul(0.85))).mul(w).toVar('mcD2'), wm = w.mul(U.macro.min(1)).toVar('mcWm');
        deep.addAssign(smoothstep(-0.3, 0.1, h).mul(leaf).mul(k3.add(k2.mul(0.8)).add(k1.mul(0.5))).mul(w).mul(U.macroNet).mul(0.5).add(k4.mul(valley).mul(U.macroFold).mul(w).mul(0.65).add(m3.mul(hole.mul(1.1).add(moat.mul(0.4)))).add(k1.mul(line).mul(U.macroCell).mul(w).mul(0.8).mul(one(leaf))).add(k2.mul(w).mul(U.macroDots.min(1)).mul(smoothstep(-0.2, 0.12, h)).mul(one(smoothstep(0.2, 0.42, h))).mul(here).mul(one(pit)).mul(one(netOn)).mul(0.6))));
        tone.addAssign(k4.mul(h).mul(U.macroFold).mul(w).mul(0.14).add(web1.mul(U.macroNet).mul(0.5)).add(m3.mul(crown.mul(0.3).add(ring.mul(0.2)))).add(k1.mul(h).mul(U.macroCell).mul(w).mul(0.13)).add(k0.mul(h).mul(U.macroGrain).mul(w).mul(0.16)));
        web.addAssign(web1.mul(0.6)); dots.addAssign(dot2.mul(U.macroDots).add(m3.mul(smoothstep(0.62, 0.95, h)).mul(one(pit)).mul(0.5)));
        rough.addAssign(m3.mul(hole.mul(0.1).sub(crown.mul(0.22))).sub(dot2.mul(0.25)).add(k4.mul(h).mul(w).mul(-0.08)).add(k1.mul(valley).mul(w).mul(0.16)).add(k0.mul(h).mul(U.macroGrain).mul(w).mul(0.14)));
        wet.addAssign(m3.mul(crown.sub(hole).mul(0.6)).add(dot2.mul(0.6)).add(k4.mul(h).mul(w).mul(0.2)));
        N.subAssign(g.mul(k4.mul(U.macroFold).mul(0.3).add(one(netOn).mul(bore.mul(lump).mul(-0.6).add(k3.mul(lump).mul(here).mul(one(pit)).mul(0.5)).add(k2.mul(U.macroDots.min(1)).mul(here).mul(one(pit)).mul(0.4)))).sub(leaf.mul(k3.add(k2).add(k1.mul(0.5))).mul(0.12)).add(k1.mul(U.macroCell).mul(0.13)).add(k0.mul(U.macroGrain).mul(0.09))).mul(wm).mul(U.macroRelief).negate());
        speck.addAssign(smoothstep(0.24, 0.5, h).mul(k1.mul(0.7).add(k0)).mul(w).mul(U.macroGrain.add(U.macroCell).mul(0.6).min(1)));
        carry.assign(h.mul(w));
      });
      if (V) { const vt = veinTree(TSL, { U: V, u: uv.x, v: along, seed: o.seed ?? 0, px: fu }), vf = one(smoothstep(0.12, 0.42, fu.div(vt.gap).mul(1.2))).mul(V.veinAmount).toVar('mcVf'); vein.assign(vt.veinmask.mul(vf)); web.addAssign(vt.veinWeb.mul(vf)); tone.addAssign(vt.veinRound.mul(vf).mul(0.3)); deep.addAssign(vt.veinWeb.oneMinus().mul(one(vt.veinmask)).mul(vf).mul(0.3)); T.assign(vt.slope.mul(vf).mul(V.veinRelief).mul(-0.7)); }
    });
    const tilt = V ? ribTilt(TSL, vec2(uv.x, along), T) : vec3(0), k = min(U.macro, 1).mul(on);
    return mat4(vec4(tone.mul(k), clamp(deep, 0, 1.3).mul(k), clamp(dots, 0, 1).mul(k), rough.mul(k)), vec4(N.mul(on), wet), vec4(tilt, vein.mul(k)), vec4(web.mul(k), one(smoothstep(0.0004, 0.004, fp.div(max(float(o.size), 0.01)))), speck.mul(k), 0));
  });
  const r = run().toVar('macroR'), k = min(U.macro, 1).mul(on), shut = max(one(clamp(o.occ, 0, 1)).mul(1.1), float(o.inside ?? 0).mul(0.75)), low = one(smoothstep(0, 0.75, along)).mul(0.45), d = clamp(r.element(0).y.mul(0.75).add(shut.mul(0.85)).add(max(bend.negate(), 0).mul(0.8)).add(low).mul(U.macroDepth), 0, 0.94).mul(k).toVar('mcDk'), LUM = vec3(0.2126, 0.7152, 0.0722);
  /* the whole plant: its height and the way along the part together, so a branch near the ground is still a foot and every tip is a tip; the borders wander with the tone, never a line */
  const tall = clamp(TSL.positionGeometry.y.div(max(float(o.size), 0.01)), 0, 1), way = clamp(mix(tall.mul(0.6).add(along.mul(0.4)), along.mul(0.8).add(tall.mul(0.2)), smoothstep(0.25, 0.6, thin)).add(r.element(0).x.mul(0.12)), 0, 1).toVar('mcWay'), walk = U.macroWalk.mul(k).toVar('mcWalk');
  return {
    kind: 'macro',
    colour: (c0) => { const b0 = vec3(c0), Y0 = dot(b0, LUM), foot = one(smoothstep(0.04, mix(0.5, 0.82, smoothstep(0.25, 0.6, thin)), way)).mul(walk).mul(0.8).min(1), top = smoothstep(0.6, 1, way).mul(walk).mul(0.65).min(1), b1 = mix(mix(b0, vec3(U.colFoot).mul(Y0.mul(1.1).add(0.3)), foot), vec3(U.colTop).mul(Y0.mul(0.7).add(0.45)), top);
      /* the hue turns along the bends (never with the eye: baked paint reads this colour; the film on top turns with the eye) */
      const turn = cos(vec3(0, 2.1, 4.2).add(bend.mul(2.6)).add(r.element(3).z.mul(1.4)).add(way.mul(1.8)).add(r.element(0).x.mul(1.2)).add(0.4)), c = max(mix(b1, vec3(U.colTop).mul(Y0.mul(1.3).add(0.12)), r.element(3).z.mul(0.38)).mul(turn.mul(U.macroIris).mul(k).mul(0.55).add(1)), 0).toVar('mcCol'), Y = dot(c, LUM), dark = mix(max(mix(vec3(Y), c, 1.7), 0).mul(vec3(0.24, 0.17, 0.27)), vec3(U.colDeep).mul(Y.mul(0.9).add(0.25)), 0.7), lift = c.mul(max(float(1).add(r.element(0).x).add(smoothstep(0.55, 1, along).mul(0.12).add(max(bend, 0).mul(0.22)).mul(k)), 0.3)), q = mix(lift, dark, d); return mix(mix(q, q.mul(1.25).add(Y.mul(0.25)), r.element(2).w.mul(0.7)), vec3(U.colDots), r.element(0).z.mul(0.85).mul(one(d.mul(0.5)))); },
    rough: r.element(0).w,
    normal: (nV) => { const a = bendView(TSL, nV, r.element(1).xyz.negate()); return V ? TSL.normalize(a.sub(r.element(2).xyz)) : a; },
    wet: { k: clamp(r.element(1).w, 0, 1.4).mul(L.livingWet).mul(on).mul(one(d.mul(0.6))), film: float(0.7), pin: r.element(3).y, rim: L.livingWet.mul(on).mul(0.4) },
    /* the light that comes through: the thin web flares, the cords, valleys and dots stand dark in front of it */
    veil: mix(vec3(1), vec3(one(d.mul(0.85)).mul(one(r.element(2).w.mul(0.75))).mul(one(r.element(0).z.mul(0.4))).mul(r.element(3).x.mul(0.8).add(1))), k).toVar('mcVeil'),
    light: float(1).add(L.livingLight.mul(k).mul(thin.mul(1.2).add(max(bend, 0).mul(one(thin)).mul(1.6))))   /* a crest is thinner than the body behind it */,
    glow: vec3(U.colDots).mul(U.macroTip).mul(k).mul(smoothstep(0.82, 1, along).mul(thin.mul(0.2).add(0.05)).add(r.element(0).z.mul(0.22))),
    ao: one(d.mul(0.5)),
    scale: max(thin, U.macroInner.mul(k).max(0.15)),
    edge: { k: U.macroEdge.mul(k).mul(mix(0.6, 1, r.element(3).y)), colour: vec3(U.colTop) },
  };
}

/*
 * THE COAT'S OWN SHADER: It holds only what a coat uses: no nets, pores, rows, bands or palettes of its own;
 * greys stay white and grey. What it adds is FORM, seen from across the scene: the folds darker and richer, the crests lighter and warmer, wet on the crests and matt between, about the same mean brightness.
 * o as macroSkin's, and: vary (a node, -1 in shade .. 1 lit: what a kind knows about its own crown and neck), seat (1 at a bead's top to 0 at its foot) with seatOn, flow { on, girth, len } (the grain runs with the growth: the
 * noise is read round the part and along it, drawn out twice, and closes at the seam; its slope goes back to the shape through two screen steps taken outside the branch), sheet, gel
 */
export function coatSkin(TSL, THREE, o) {
  const { Fn, If, Loop, float, vec3, vec4, mat3, int, floor, fract, clamp, mix, smoothstep, step, length, max, abs, sin, cos, dot, exp2, log2 } = TSL, U = o.U, L = o.L, on = o.on, tex = reliefVolume(THREE), n = RELIEF_VOLUME.size, one = (x) => float(1).sub(x), S3 = Math.log2(MACRO_STEP), W = o.flow ?? null, TAU = Math.PI * 2;
  const along = clamp(o.along, 0, 1).toVar('mcAlong'), bend = clamp(o.rib ? float(o.bend).add(float(o.rib).mul(on)) : o.bend, -1, 1).toVar('mcBend') /* o.rib: a host's own ribs, drawn at every pixel (its mesh has 1.6 points a rib, too few to carry them) */, thin = clamp(o.thin, 0, 1).toVar('mcThin'), k = U.macro.min(1).mul(on), RUNGS = o.rungs ?? float(MACRO_RUNGS);
  const run = Fn(() => {
    const p0 = vec3(TSL.positionGeometry).toVar('mcP0'), fp0 = max(length(TSL.fwidth(p0)).mul(0.7071), 1e-6).toVar('mcFp0'), A = vec4(0).toVar('mcA4'), wet = float(0.4).toVar('mcWet'), N = vec3(0).toVar('mcN'), speck = float(0).toVar('mcSpeck'); let p = p0, fp = fp0, X = null;
    if (W) { const a = o.uv.x.mul(TAU).toVar('mcAng'), R = W.girth.div(TAU), pe = vec3(cos(a).mul(R), o.uv.y.mul(W.len).div(2), sin(a).mul(R)).toVar('mcPe'); X = [p0, pe].map((v, i) => [TSL.dFdx(v).div(fp0).toVar('mcDx' + i), TSL.dFdy(v).div(fp0).toVar('mcDy' + i)]); p = mix(p0, pe, step(0.5, W.on)).toVar('mcP'); fp = mix(fp0, max(length(TSL.fwidth(pe)).mul(0.7071), 1e-6), step(0.5, W.on)).toVar('mcFp'); }
    const l = max(log2(fp.mul(9 / MACRO_FINEST)).div(S3), 0.55).toVar('mcL');
    If(k.greaterThan(0.001).and(l.lessThan(RUNGS)), () => {
      const r0 = floor(l).toVar('mcR'), f = l.sub(r0).toVar('mcF'), carry = float(0).toVar('mcC');
      Loop({ start: int(0), end: int(3), type: 'int', condition: '<', name: 'mcI' }, ({ mcI }) => {
        const j = float(mcI), g0 = r0.add(2).sub(j).toVar('mcK'), w = mix(mix(f, 1, step(0.5, j)), one(f), step(1.5, j)).mul(step(g0, RUNGS.sub(0.5))).mul(W ? smoothstep(0.1, 0.9, abs(W.on.mul(2).sub(1))).mul(W.calm ?? 1) : 1).toVar('mcW') /* the grain has two spaces, along the growth and plain; it fades out where one hands over to the other (mixed, it came out squeezed into lines) */, is = (x, nm) => one(step(0.5, abs(g0.sub(x)))).mul(w).toVar(nm);
        /* the weight of each rung: folds, warts, dots, cells, grain */
        const k4 = step(3.5, g0).mul(w).toVar('mcK4'), k3 = is(3, 'mcK3'), k2 = is(2, 'mcK2'), k1 = is(1, 'mcK1'), k0 = is(0, 'mcK0'), a = g0.mul(2.399).add(0.7).toVar('mcA'), c = cos(a).toVar('mcCa'), s = sin(a).toVar('mcSa'), z1 = p.x.mul(s).add(p.z.mul(c)).toVar('mcZ');
        const q = vec3(p.x.mul(c).sub(p.z.mul(s)), p.y.mul(0.8).add(z1.mul(0.6)), z1.mul(0.8).sub(p.y.mul(0.6))).div(exp2(g0.mul(S3)).mul(MACRO_FINEST * 4)).add(a.mul(vec3(0.37, 0.71, 0.13))).toVar('mcQ');
        const t = TSL.texture3D(tex, vec3(q.xy, fract(q.z).mul(n).add(1).add(step(1.5, g0).mul(step(g0, 3.5)).mul(3).add(step(g0, 3.5).oneMinus()).add(step(0.5, g0).mul(step(g0, 1.5))).mul(n + 2)).div(RELIEF_DEPTH))).level(0).toVar('mcTx'), h = t.x, gz = t.z.mul(0.6).add(t.w.mul(0.8)).toVar('mcG');
        const here = smoothstep(-0.12, 0.42, carry.mul(0.7).add(bend.mul(0.5)).add(along.mul(0.25)).add(0.1)).toVar('mcHere'), wart = k3.mul(U.macroLumps).mul(here).toVar('mcM3'), crown = wart.mul(smoothstep(0.3, 0.75, h)).toVar('mcCr'), valley = smoothstep(0.1, 0.65, h.negate()).toVar('mcVa'), dot2 = smoothstep(mix(0.62, 0.2, here), mix(0.74, 0.46, here), h).mul(here).mul(k2).toVar('mcD2');
        A.addAssign(vec4(h.mul(k4.mul(U.macroFold).mul(0.24).add(k1.add(k2.mul(0.9)).add(k3.mul(0.5)).mul(U.macroCell).mul(0.26)).add(k0.mul(U.macroGrain).mul(0.3))).add(crown.mul(0.3)), valley.mul(k4.mul(U.macroFold).mul(0.65).add(k1.mul(U.macroCell).mul(0.6)).add(k2.mul(U.macroDots).mul(here).mul(0.3))), dot2.mul(U.macroDots), k1.mul(valley).mul(0.16).add(h.mul(k0.mul(U.macroGrain).mul(0.14).sub(k4.mul(0.08)))).sub(crown.mul(0.22)).sub(dot2.mul(0.25))));
        wet.addAssign(crown.add(dot2).mul(0.6)); speck.addAssign(smoothstep(0.24, 0.5, h).mul(k1.mul(0.7).add(k0)).mul(0.65));
        N.addAssign(vec3(t.y.mul(c).add(gz.mul(s)), t.z.mul(0.8).sub(t.w.mul(0.6)), gz.mul(c).sub(t.y.mul(s))).mul(k4.mul(U.macroFold).mul(0.3).add(wart.mul(0.5)).add(k2.mul(U.macroDots).mul(here).mul(0.4)).add(k1.mul(U.macroCell).mul(0.13)).add(k0.mul(U.macroGrain).mul(0.09)).mul(U.macroRelief).mul(0.25)));
        carry.assign(h.mul(w));
      });
    });
    if (W) { const [[ax, ay], [ex, ey]] = X, c = TSL.cross(ax, ay).toVar('mcCx'); N.assign(mix(N, TSL.cross(ay, c).mul(dot(N, ex)).add(TSL.cross(c, ax).mul(dot(N, ey))).div(max(dot(c, c), 1e-6)), step(0.5, W.on))); }
    return mat3(vec3(A.xy, A.z), N, vec3(A.w, wet, speck));
  });
  const r = run().toVar('macroR'), tone = o.rib ? r.element(0).x.add(float(o.rib).mul(0.22)) : r.element(0).x, spots = clamp(r.element(0).z, 0, 1).mul(k).toVar('mcDots'), speck = r.element(2).z.mul(k), pin = one(smoothstep(0.0004, 0.004, length(TSL.fwidth(TSL.positionGeometry)).div(max(float(o.size), 0.01)))).toVar('mcPin'), LUM = vec3(0.2126, 0.7152, 0.0722), turn0 = length(TSL.fwidth(TSL.normalWorldGeometry)).toVar('mcTurn'), turn = smoothstep(0.2, 0.6, turn0).toVar('mcEven'), calm = one(smoothstep(0.35, 1.1, turn0)).toVar('mcCalm'), vary = float(o.vary ?? 0).mul(calm).toVar('mcVary');
  /* a rib finer than two pixels gives its mean, never sparkle; calm: a thread or ribbon a pixel or two wide takes no form of its own */
  const shade = U.macroForm.mul(k).toVar('mcForm'), keep = one(smoothstep(0.35, 1.9, TSL.fwidth(bend))).mul(calm).toVar('mcKeep'), fold = mix(float(0.07), smoothstep(0.05, 0.75, bend.negate()), keep), crest = mix(float(0.1), smoothstep(0.25, 0.9, bend), keep).toVar('mcCrest'), seat = o.seat ? one(smoothstep(0, 0.95, o.seat)).mul(o.seatOn) : float(0);
  const d = clamp(max(clamp(r.element(0).y, 0, 1.3).mul(0.75).add(one(o.occ).mul(0.95)).mul(U.macroDepth), max(max(fold, vary.negate().mul(0.8)), seat).mul(0.92).mul(shade)), 0, 0.92).mul(k).toVar('mcDk');
  const way = clamp(mix(clamp(TSL.positionGeometry.y.div(max(float(o.size), 0.01)), 0, 1), along, mix(float(0.4), float(0.8), smoothstep(0.25, 0.6, thin))).add(tone.mul(0.12)), 0, 1).toVar('mcWay'), walk = U.macroWalk.mul(k);
  return {
    kind: 'coat',
    /*
 * HIS COLOURS STAY: every step here is a brightness or a richness of the colour that is there, never another colour's tint.
 * The hue turns only with what averages to nothing over the item (the noise, crest against fold), so its own mean stays (coat-colour-test.mjs)
 */
    colour: (c0) => { const b0 = vec3(c0).toVar('mcB0'), hi = max(max(b0.x, b0.y), max(b0.z, 1e-4)), sat = clamp(hi.sub(TSL.min(TSL.min(b0.x, b0.y), b0.z)).div(hi).mul(1.5), 0.12, 1).toVar('mcSat'), foot = one(smoothstep(0.04, 0.6, way)).mul(walk), top = smoothstep(0.6, 1, way).mul(walk);
      const turn = vec3(0.5, -0.12, -0.5).mul(tone.mul(1.4)).mul(U.macroIris).mul(sat).mul(k).add(1), c = b0.mul(turn).mul(float(1).sub(foot.mul(0.25)).add(top.mul(0.16)).add(speck.mul(0.18))).toVar('mcCol'), Y = dot(c, LUM);
      const dark = max(mix(vec3(Y), c, sat.mul(0.3).add(1.25)), c.mul(0.45)).mul(mix(float(0.62), float(0.52), smoothstep(0.1, 0.8, sat))), light = max(mix(vec3(Y), c, float(o.gel ?? 0).mul(0.14).add(1.13)), 0).mul(max(tone.mul(k).add(1), 0.3)).mul(crest.add(max(vary, 0).mul(0.8)).sub(0.25).mul(shade).mul(0.28).add(1));
      return mix(mix(light, dark, d), mix(max(mix(vec3(Y), c, 1.5), 0).mul(1.35), vec3(U.colDots), 0.25), spots.mul(0.85).mul(one(d.mul(0.5)))).mul(one(crest).mul(shade).mul(0.16).add(1)); },
    rough: r.element(2).x.mul(k).add(shade.mul(float(0.16).sub(crest.mul(0.34)))),
    normal: (nV) => bendView(TSL, nV, r.element(1).mul(k).negate()),
    wet: { k: clamp(r.element(2).y, 0, 1.4).mul(L.livingWet).mul(on).mul(o.dry ? one(o.dry) : 1).mul(one(d.mul(0.6))).mul(mix(float(1), crest.mul(1.2).add(0.35), shade.min(1))), film: float(0.7), pin, rim: L.livingWet.mul(on).mul(0.4) },
    veil: vec3(one(d.mul(0.85).mul(k)).mul(one(spots.mul(0.4)))).toVar('mcVeil'),
    light: float(1).add(L.livingLight.mul(k).mul(thin.mul(1.2).add(max(bend, 0).mul(one(thin)).mul(1.6)))),
    glow: vec3(U.colDots).mul(U.macroTip).mul(k).mul(smoothstep(0.35, 1, along).pow(2).mul(thin).mul(0.2).add(spots.mul(0.06))),
    /* undersides stand in their own shade, in the light of the sky only */
    ao: one(d.mul(0.25)).mul(mix(float(1), smoothstep(-0.9, 0.5, TSL.normalWorldGeometry.y).mul(0.3).add(0.72), shade.min(1).mul(calm))),
    /* the shape in the light: the side toward a lamp a little stronger, the turn away from it a little deeper, about the same sum (skin.js) */
    sculpt: shade.mul(calm).mul(0.9),
    /* a host's own glow follows the form too: less from the folds, more from what stands out */
    lit: one(d.mul(0.3)).mul(max(vary, 0).mul(0.5).add(crest.mul(0.3)).mul(shade).add(1)),
    scale: max(thin, U.macroInner.mul(k).max(0.15)),
    /* sheet: the light a petal lets through to its far side; gel: a small clear body, bright on the side away from the lamp */
    edge: { k: U.macroEdge.mul(k).mul(mix(0.6, 1, pin)), even: turn, sheet: float(o.sheet ?? 0).mul(L.livingLight).mul(k).mul(0.42), gel: float(o.gel ?? 0).mul(L.livingLight).mul(k).mul(0.38), colour: vec3(U.colDots) },
  };
}
