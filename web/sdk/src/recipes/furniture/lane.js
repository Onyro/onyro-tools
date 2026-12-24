// Country lanes and tracks. One system for a way you can drive or walk along, drawn ALONG A LINE with the kit's shared attributes (the line, the width, the surface, the wear, age, seed): the lanes engine's lane (lanes/lane.js: a surface for each kind of road, cut into the land or laid on it, ruts and puddles where the wheels run, potholes, grass down the middle, features compiled in only when on), what lines it (a wall style of 24 countries, a hedge or a fence: boundary.js's styles), gates and stiles, a cattle grid, a ford, and the verges (long grass, nettles and cow parsley, in clumps; the host's own grass takes the grass when it has some). 27 presets: 7 lane scenes and 20 paths. The lane is always drawn by the lanes engine (live.js: createFurniture loads it on first use); build() is only a plain ribbon for a view that cannot draw it. Reused, not redrawn: the walls, hedges and fences along it are furniture-boundary's styles (lanes/map.js boundaryPreset);
import { Part, FP, num, int, col, en, defaultsOf, validateWith, variantWith, hash32, routeKnob, lineOf, lineSampler, sweep } from './kit.js';
import { laneExtras, LANE_PRESETS } from './lanes/map.js';

export const schema = { route: routeKnob([[-12, 0], [12, 0]], 'the lane in plan (metres); a line drawn in the Builder takes its place'), ...laneExtras(num, int, en) };
export const meta = { id: 'furniture-lane', label: 'Lanes and tracks', family: 'furniture', line: true, live: true, uses: ['furniture-boundary', 'lanes engine'],
  tags: ['lane', 'country lane', 'track', 'farm track', 'dirt road', 'gravel road', 'tarmac', 'cobbles', 'cobbled street', 'footpath', 'bridleway', 'holloway', 'sunken lane', 'drove road', 'field track', 'cattle grid', 'ford', 'verge', 'rutted', 'potholes', 'puddles', 'dry stone walls', 'hedged lane', 'countryside', 'cotswold', 'tuscan white road', 'dales', 'boreen', 'alpine', 'japanese country road'],
  note: 'A country lane or track along a line: tarmac, gravel, dirt, cobbles or a grass field track, with ruts, potholes, puddles, grass down the middle, walls, hedges or fences along it, gates, a cattle grid, a ford, and long grass, nettles and cow parsley in the verges.' };
export const PRESETS = LANE_PRESETS;
export const liveOf = () => true;
export const liveKind = 'lane';

/** a plain ribbon along the line for a view that cannot draw the engine (the Part path of the family) */
export function draw(b, p, lod = 0, o = {}) {
  const line = lineOf(p, o), S = lineSampler(line).every(1.5), w = p.width / 2;
  sweep(b, S, [[-w, 0], [-w, 0.04], [w, 0.04], [w, 0]], { part: FP.stone, shade: 0.45, crease: 0.3, caps: true });
  return b;
}
export function build(p, lod = 0, o = {}) { return draw(new Part(), p, lod, o).finish(); }
export const materials = (p) => ({ stone: { id: 'rubber', overrides: { color: p.surface, color2: p.surface2 } } });
export const defaults = () => defaultsOf(schema);
export const validate = (params) => { const v = validateWith(schema, params); if (Array.isArray(params?.line)) v.line = params.line; return v; };
export const variant = (seed, base = defaults(), amount = 0.5) => validate({ ...variantWith(schema, validate(base), seed, amount), seed: 1 + (hash32('lane-variant', seed) % 999) });
export const preset = (name) => validate({ ...PRESETS[name] });
export default { meta, schema, build, draw, PRESETS, defaults, validate, variant, preset, materials, liveOf, liveKind };
