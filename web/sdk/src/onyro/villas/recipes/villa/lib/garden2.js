// Gardens, second round: the hardscape you build (gravel bands with steel edging, decks, pool steps and underwater lights,
// outdoor kitchen, fire pit, shade sail, raised beds, planters and pots, rill / water wall / bowl, bollards, uplights, step
// lights) and the garden placeholders our planner fills (lawn and bed areas, hedge lines, tree points, climber surfaces,
// pot plants, shade notes, water edges, outdoor furniture). gardenData() is pure; buildGarden2() makes the geometry.
import { stream, hash } from './rng.js';
const r3 = x => +x.toFixed(3);
export function gardenData(plan, k, style) {
  const B = plan.bounds, P = plan.plot, R = stream(hash('garden2', plan.seed)), fz = B.z1, top = plan.base ?? k.plinth;
  const lux = style.name !== 'minimal', feat = [], lights = [], ph = [], n = {};
  const id = kind => { n[kind] = (n[kind] || 0) + 1; return `garden.${kind}.${n[kind]}`; };
  const slot = (kind, o) => ph.push({ id: id(kind), room: 'garden', slot: kind, anchor: o.anchor || 'ground', facing: [0, 0, 1], group: null, clearance: 0, ...o, movable: true });
  const light = (kind, pos, o = {}) => lights.push({ id: id(kind.replace(/ /g, '-')), room: 'garden', kind, position: pos.map(r3), direction: o.dir || [0, -1, 0], shape: o.shape || { type: 'point' }, lumens: o.lumens || 200, kelvin: o.kelvin || 2700, group: o.group || 'garden.path', part: `garden.${(o.group || 'garden.path').split('.').pop()}.emit` });
  for (const L of plan.entrance?.lights || []) light(L.kind, L.position, { ...L, group: 'entrance' });
  if (plan.entrance) { const E = plan.entrance; // a feature tree in a bed beside the walk, low lights along it
    for (const pl of E.planters || []) slot('planting-bed', { position: [r3((pl.x0 + pl.x1) / 2), 0.5, r3((pl.z0 + pl.z1) / 2)], size: { w: [pl.x1 - pl.x0, pl.x1 - pl.x0], d: [pl.z1 - pl.z0, pl.z1 - pl.z0], h: [0.3, 0.6] }, words: 'low planter wall bed: grasses, lavender, box', anchor: 'planter' });
    if (E.hero?.kind === 'tree') slot('feature-tree', { position: [E.hero.pos[0], r3(E.hero.pos[1] + 0.55), E.hero.pos[2]], size: { w: [2.2, 3.5], d: [2.2, 3.5], h: [3.5, 5.5] }, words: 'the entrance tree: a multi-stem olive or a Japanese maple in a stone planter, uplit', anchor: 'planter', clearance: 0.6 });
    if (E.hero?.kind === 'sculpture') slot('sculpture', { position: [E.hero.pos[0], r3(E.hero.pos[1] + 0.6), E.hero.pos[2]], size: { w: [0.4, 0.6], d: [0.4, 0.6], h: [1.2, 2.0] }, words: 'a stone or bronze sculpture on a plinth, lit from the soffit', anchor: 'plinth', clearance: 0.4 });
    if (E.planters?.[0]) { const pl = E.planters[0]; slot('feature-tree', { position: [r3((pl.x0 + pl.x1) / 2), 0.5, r3((pl.z0 + pl.z1) / 2)], size: { w: [2.5, 4], d: [2.5, 4], h: [3.5, 5.5] }, words: 'multi-stem olive or amelanchier, the entrance tree', anchor: 'planter', clearance: 1 }); }
    for (const r of E.gallery ? [] : E.path || []) { const alongZ = r.z1 - r.z0 > r.x1 - r.x0, L = alongZ ? r.z1 - r.z0 : r.x1 - r.x0; for (let d = 1.5; d < L - 0.5; d += 3.2) { const p = alongZ ? [r.x0 - 0.12, 0.03, r.z0 + d] : [r.x0 + d, 0.03, r.z0 - 0.12];
      feat.push({ type: 'inground', x: p[0], z: p[2] }); light('inground', p, { group: 'entrance', lumens: 90, dir: [0, 1, 0], shape: { type: 'disk', radius: 0.04 } }); } } }
  const terrace = plan.garden.find(g => g.type === 'terrace'), pools = plan.garden.filter(g => g.type === 'pool');
  // gravel band with steel edging around the house where there is no terrace
  if (k.gravelBands !== false && !(k.slope > 0)) feat.push({ type: 'gravel', x0: B.x0 - 0.5, x1: B.x1 + 0.5, z0: B.z0 - 0.5, z1: terrace ? terrace.z0 : B.z1 + 0.5, w: 0.5, edging: style.edging });
  // deck at one end of the terrace
  const VR = plan.veranda; if (VR) for (const q of VR.deck) feat.push({ type: 'deck', x0: q[0], z0: q[1], x1: q[2], z1: q[3], y: terrace.y, mat: style.deck });
  else if (terrace && terrace.z1 - terrace.z0 > 3 && k.deck !== false) feat.push({ type: 'deck', x0: terrace.x1 - Math.min(5, (terrace.x1 - terrace.x0) * 0.3), x1: terrace.x1, z0: terrace.z0 + 0.3, z1: terrace.z1, y: terrace.y, mat: style.deck });
  // pool: steps at one end and underwater lights along the long sides
  for (const p of pools) if (p.depth > 0.6 && p.shape !== 'reflecting') { feat.push({ type: 'poolSteps', x: p.x - p.w / 2 + 0.05, z: p.z, w: Math.min(1.6, p.d - 0.4), y: p.y, n: 3 });
    const nl = Math.max(1, Math.round(p.w / 3)); for (let i = 0; i < nl; i++) for (const s of [-1, 1]) { const x = p.x - p.w / 2 + (i + 0.5) * p.w / nl, z = p.z + s * (p.d / 2 - 0.01); feat.push({ type: 'poolLight', x, z, y: p.y - 0.55, s }); light('underwater', [x, p.y - 0.55, z], { dir: [0, 0, -s], shape: { type: 'spot', inner: 40, outer: 70 }, lumens: 800, kelvin: 4000, group: 'garden.pool' }); }
    slot('water-edge', { polyline: [[p.x - p.w / 2, p.z - p.d / 2], [p.x + p.w / 2, p.z - p.d / 2], [p.x + p.w / 2, p.z + p.d / 2], [p.x - p.w / 2, p.z + p.d / 2], [p.x - p.w / 2, p.z - p.d / 2]].map(q => q.map(r3)), position: [r3(p.x), r3(p.y), r3(p.z)], words: 'pool edge: plants that like splash and sun', clearance: 0 }); }
  // outdoor kitchen and dining on the terrace, fire pit with a seating circle beyond it
  if (terrace && (VR ? VR.kitchen : (k.outdoorKitchen ?? lux))) { const x0 = VR ? VR.kitchen.x0 : terrace.x0 + 0.4, z = VR ? VR.kitchen.z : terrace.z1 - 0.8; feat.push({ type: 'outdoorKitchen', x0, x1: x0 + 3.2, z, y: terrace.y, top: lux ? 'stone-basalt' : 'steel-stainless-brushed' });
    if (!VR) slot('dining-table', { position: [r3(x0 + 1.6), r3(terrace.y), r3(z - 2.0)], facing: [0, 0, 1], size: { w: [1.8, 2.4], d: [0.9, 1.0], h: [0.72, 0.76] }, words: 'outdoor dining table, teak', group: 'garden.dining', clearance: 0.9 });
    if (!VR) for (let i = 0; i < 3; i++) for (const s of [-1, 1]) slot('dining-chair', { position: [r3(x0 + 0.9 + i * 0.7), r3(terrace.y), r3(z - 2.0 + s * 0.75)], facing: [0, 0, -s], size: { w: [0.5, 0.6], d: [0.5, 0.6], h: [0.75, 0.85] }, words: 'outdoor dining chair, rope', group: 'garden.dining', clearance: 0.4 });
    light('downlight', [x0 + 1.6, terrace.y + 2.4, z], { lumens: 400, group: 'garden.dining' }); }
  const fpX = (P.x0 + B.x0) / 2 < P.x0 + 4 ? Math.max(B.x1 + 5, (terrace?.x1 ?? 0) + 3.5) : Math.min(B.x0 - 6, (terrace?.x0 ?? 0) - 4.5), fpZ = Math.max(fz + 8, (terrace?.z1 ?? 0) + 3);
  if (k.firePit ?? true) { feat.push({ type: 'firePit', x: fpX, z: fpZ, r: 0.55, mat: lux ? 'stone-basalt' : 'steel-weathering' }); light('candle', [fpX, 0.4, fpZ], { lumens: 1500, kelvin: 1900, group: 'garden.fire' });
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.4; slot(i % 2 ? 'lounge-chair' : 'sofa', { position: [r3(fpX + Math.cos(a) * 2.2), 0, r3(fpZ + Math.sin(a) * 2.2)], facing: [r3(-Math.cos(a)), 0, r3(-Math.sin(a))], size: i % 2 ? { w: [0.7, 0.9], d: [0.7, 0.9], h: [0.65, 0.85] } : { w: [1.8, 2.4], d: [0.8, 1.0], h: [0.65, 0.8] }, words: 'outdoor lounge seating, weathered teak and outdoor fabric', group: 'garden.fire', clearance: 0.5 }); } }
  if (k.shadeSail) feat.push({ type: 'sail', x: (B.x0 + B.x1) / 2, z: fz + 3, w: 6, d: 4 });
  // raised beds and planters, bed areas along the boundary, pots on the terrace
  const beds = (k.raisedBeds ?? 2); for (let i = 0; i < beds; i++) { const x0 = P.x0 + 2 + i * 3.2, z0 = P.z1 - 3; feat.push({ type: 'raisedBed', x0, x1: x0 + 2.4, z0, z1: z0 + 1.0, h: 0.55, mat: style.edging });
    slot('bed-area', { polygon: [[x0 + 0.05, z0 + 0.05], [x0 + 2.35, z0 + 0.05], [x0 + 2.35, z0 + 0.95], [x0 + 0.05, z0 + 0.95]].map(q => q.map(r3)), position: [r3(x0 + 1.2), 0.55, r3(z0 + 0.5)], words: lux ? 'roses and lavender, kitchen herbs' : 'Mediterranean herbs, rosemary and thyme', clearance: 0 }); }
  for (const [x0, z0, x1, z1, w] of [[P.x0 + 0.5, P.z0 + 4, P.x0 + 2, P.z1 - 4, lux ? 'layered border: grasses, salvia, alliums' : 'ornamental grasses in drifts'], [P.x1 - 2, P.z0 + 4, P.x1 - 0.5, P.z1 - 4, lux ? 'layered border: roses, lavender, box balls' : 'grasses and silver-leaved shrubs']])
    slot('bed-area', { polygon: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(q => q.map(r3)), position: [r3((x0 + x1) / 2), 0, r3((z0 + z1) / 2)], words: w, clearance: 0 });
  const pots = k.planters ?? 3; if (terrace) for (let i = 0; i < pots; i++) { const x = terrace.x0 + 0.6 + i * (terrace.x1 - terrace.x0 - 1.2) / Math.max(1, pots - 1), z = terrace.z0 + 0.6, r = i % 2 ? 0.35 : 0.5;
    feat.push({ type: 'pot', x, z, y: terrace.y, r, h: i % 2 ? 0.6 : 0.85, mat: lux ? 'stone-travertine' : 'concrete-fair-faced' });
    slot('pot-plant', { position: [r3(x), r3(terrace.y + (i % 2 ? 0.6 : 0.85)), r3(z)], size: { w: [r * 1.2, r * 3], d: [r * 1.2, r * 3], h: [0.5, i % 2 ? 1.2 : 2.4] }, words: i % 2 ? 'clipped box ball' : 'multi-stem olive', clearance: 0 }); }
  // water feature
  const wf = k.waterFeature && k.waterFeature !== 'auto' ? k.waterFeature : lux ? 'rill' : 'bowl';
  if (wf === 'rill') { const x = (B.x0 + B.x1) / 2, z0 = P.z0 + 1, z1 = B.z0 - 1; if (z1 - z0 > 3) { feat.push({ type: 'rill', x: x + 2.5, z0, z1, w: 0.3 }); slot('water-edge', { polyline: [[x + 2.5, z0], [x + 2.5, z1]].map(q => q.map(r3)), position: [r3(x + 2.5), 0, r3((z0 + z1) / 2)], words: 'rill edge: low grasses', clearance: 0 }); } }
  else if (wf === 'wall' && terrace) feat.push({ type: 'waterWall', x: terrace.x0 + 0.3, z: (terrace.z0 + terrace.z1) / 2, w: 2.4, h: 1.8, y: terrace.y });
  else if (wf === 'bowl') feat.push({ type: 'waterBowl', x: fpX - 3, z: fpZ + 2, r: 0.7 });
  // lighting: bollards along the path and driveway, uplights at trees, step lights
  if (k.gardenLights ?? true) { for (const g of plan.garden.filter(g => g.type === 'path' && !g.entrance)) for (let z = g.z0 + 1.5; z < g.z1 - 1; z += 4) for (const x of [g.x0 - 0.4, g.x1 + 0.4]) { feat.push({ type: 'bollard', x, z }); light('bollard', [x, 0.75, z], { lumens: 150, group: 'garden.path' }); }
    for (const s of plan.slots.filter(s => s.type === 'tree').slice(0, 12)) { const [x, y, z] = s.position; feat.push({ type: 'uplight', x: x + 0.8, z, y }); light('floor uplight', [x + 0.8, y + 0.05, z], { dir: [-0.3, 1, 0], shape: { type: 'spot', inner: 15, outer: 35 }, lumens: 400, kelvin: 3000, group: 'garden.accent' }); }
    for (const g of plan.garden.filter(g => g.type === 'steps')) light('step light', [g.x, g.y + g.rise / 2, g.z], { shape: { type: 'line', length: g.w }, lumens: 80 * g.n, group: 'garden.path' }); }
  // the planting and furniture placeholders that stay with the planner
  const holes = [[B.x0 - 0.5, B.z0 - 0.5, B.x1 + 0.5, (terrace?.z1 ?? B.z1) + 0.2], ...pools.map(p => [p.x - p.w / 2 - 0.5, p.z - p.d / 2 - 0.5, p.x + p.w / 2 + 0.5, p.z + p.d / 2 + 0.5])];
  slot('lawn-area', { polygon: [[P.x0, P.z0], [P.x1, P.z0], [P.x1, P.z1], [P.x0, P.z1]].map(q => q.map(r3)), holes: holes.map(([a, b, c, d]) => [[a, b], [c, b], [c, d], [a, d]].map(q => q.map(r3))), position: [0, 0, r3((P.z0 + P.z1) / 2)], words: lux ? 'fine lawn' : 'meadow lawn with clover', clearance: 0 });
  for (const s of plan.slots) {
    if (s.type === 'tree') slot('tree-point', { position: s.position, size: s.size, words: (s.words || []).join(' ') || 'tree', clearance: 1 });
    else if (s.type === 'hedge' || s.type === 'shrub-row') { const L = s.size.w[1], c = Math.cos(s.yaw), sn = Math.sin(s.yaw), [x, y, z] = s.position;
      slot('hedge-line', { polyline: [[x - c * L / 2, z + sn * L / 2], [x + c * L / 2, z - sn * L / 2]].map(q => q.map(r3)), position: s.position, height: s.size.h[1], width: s.size.d[1], words: s.type === 'hedge' ? 'clipped evergreen hedge' : 'low clipped box', clearance: 0 }); }
    else if (['lounger', 'side-table', 'parasol', 'outdoor-dining', 'outdoor-sofa', 'fire-bowl'].includes(s.type)) slot(s.type === 'lounger' ? 'pool-lounger' : s.type === 'parasol' ? 'umbrella' : s.type === 'outdoor-dining' ? 'dining-table' : s.type === 'outdoor-sofa' ? 'sofa' : 'sculpture', { position: s.position, facing: [r3(Math.sin(s.yaw || 0)), 0, r3(Math.cos(s.yaw || 0))], size: s.size, words: (s.words || []).join(' '), group: 'garden.terrace', clearance: 0.4 });
  }
  for (const g of plan.garden.filter(g => g.type === 'bwall')) slot('climber-surface', { surface: { a: g.a.map(r3), b: g.b.map(r3), height: g.h }, position: [r3((g.a[0] + g.b[0]) / 2), r3(g.h / 2), r3((g.a[1] + g.b[1]) / 2)], words: 'climbers on the boundary wall: star jasmine, climbing roses', clearance: 0 });
  for (const g of plan.garden.filter(g => g.type === 'pergola')) slot('climber-surface', { surface: { a: [r3(g.x0), r3(g.z0)], b: [r3(g.x1), r3(g.z1)], height: g.h }, position: [r3((g.x0 + g.x1) / 2), r3(g.y + g.h), r3((g.z0 + g.z1) / 2)], words: 'vine or wisteria over the pergola', clearance: 0 });
  slot('shade-note', { polygon: [[B.x0, B.z0 - 4], [B.x1, B.z0 - 4], [B.x1, B.z0], [B.x0, B.z0]].map(q => q.map(r3)), position: [r3((B.x0 + B.x1) / 2), 0, r3(B.z0 - 2)], words: 'north side of the house: shade all day', clearance: 0 });
  return { features: feat, lights, placeholders: ph };
}
export function buildGarden2(THREE, plan, B, K, hero) {
  const G = plan.garden2; if (!G) return;
  const emit = (key, x0, y0, z0, x1, y1, z1) => B.box(key, x0, y0, z0, x1, y1, z1);
  for (const f of G.features) {
    if (f.type === 'gravel') { const w = f.w; for (const [x0, z0, x1, z1] of [[f.x0, f.z0, f.x1, f.z0 + w], [f.x0, f.z0 + w, f.x0 + w, f.z1], [f.x1 - w, f.z0 + w, f.x1, f.z1]]) { B.quad('g:gravel-pea', [x0, 0.015, z1], [x1, 0.015, z1], [x1, 0.015, z0], [x0, 0.015, z0], [[x0, -z1], [x1, -z1], [x1, -z0], [x0, -z0]]); }
      for (const [x0, z0, x1, z1] of [[f.x0, f.z0, f.x1, f.z0 + 0.006], [f.x0, f.z0, f.x0 + 0.006, f.z1], [f.x1 - 0.006, f.z0, f.x1, f.z1], [f.x0 + f.w, f.z0 + f.w, f.x1 - f.w, f.z0 + f.w + 0.006], [f.x0 + f.w, f.z0 + f.w, f.x0 + f.w + 0.006, f.z1], [f.x1 - f.w - 0.006, f.z0 + f.w, f.x1 - f.w, f.z1]]) B.sbox('g:' + f.edging, x0, -0.06, z0, x1, 0.04, z1, 0.001); }
    else if (f.type === 'deck') { for (let z = f.z0; z < f.z1 - 0.1; z += 0.15) B.sbox('g:' + f.mat, f.x0, f.y, z + 0.004, f.x1, f.y + 0.035, z + 0.146, 0.002); }
    else if (f.type === 'poolSteps') for (let i = 0; i < f.n; i++) B.sbox('tile', f.x, f.y - 0.12 - (i + 1) * 0.22, f.z - f.w / 2, f.x + 0.35 * (f.n - i), f.y - 0.12 - i * 0.22, f.z + f.w / 2, 0.01);
    else if (f.type === 'poolLight') { B.cyl('g:light', f.x, f.z, 0.07, f.y - 0.004, f.y + 0.004, 14); }
    else if (f.type === 'outdoorKitchen') { const z0 = f.z - 0.35, z1 = f.z + 0.35; B.sbox('g:stone-basalt', f.x0, f.y, z0, f.x1, f.y + 0.86, z1, 0.004); B.sbox('g:' + f.top, f.x0 - 0.02, f.y + 0.86, z0 - 0.03, f.x1 + 0.02, f.y + 0.9, z1 + 0.02, 0.003);
      B.sbox('dark', f.x0 + 0.3, f.y + 0.9, z0 + 0.08, f.x0 + 1.2, f.y + 0.93, z1 - 0.08, 0.002); for (let x = f.x0 + 0.33; x < f.x0 + 1.18; x += 0.04) B.box('g:steel-stainless-brushed', x, f.y + 0.93, z0 + 0.1, x + 0.008, f.y + 0.936, z1 - 0.1);
      B.bowl('g:steel-stainless-brushed', f.x1 - 0.6, f.z, 0.45, 0.38, 0.03, f.y + 0.7, f.y + 0.905, 0.01, 0.18); B.tube('g:steel-stainless-brushed', [[f.x1 - 0.6, f.y + 0.9, z0 + 0.06], [f.x1 - 0.6, f.y + 1.25, z0 + 0.06], [f.x1 - 0.6, f.y + 1.2, z0 + 0.25]], 0.012); }
    else if (f.type === 'firePit') { B.bowl('g:' + f.mat, f.x, f.z, f.r * 2, f.r * 2, f.r * 0.98, 0, 0.42, 0.06, 0.3); B.cyl('g:light', f.x, f.z, f.r * 0.45, 0.14, 0.2, 18); }
    else if (f.type === 'sail') { const y0 = 2.4, y1 = 3.2, a = [f.x - f.w / 2, y0, f.z - f.d / 2], b = [f.x + f.w / 2, y1, f.z - f.d / 2 + 0.5], c = [f.x, y0 + 0.3, f.z + f.d / 2];
      B.tri('g:fabric-linen', a, b, c, [[0, 0], [f.w, 0], [f.w / 2, f.d]]); B.tri('g:fabric-linen', a, c, b, [[0, 0], [f.w / 2, f.d], [f.w, 0]]); for (const p of [a, b, c]) B.tube('g:steel-blackened', [[p[0], 0, p[2]], [p[0], p[1] + 0.2, p[2]]], 0.04); }
    else if (f.type === 'raisedBed') { const t = 0.008; for (const [x0, z0, x1, z1] of [[f.x0, f.z0, f.x1, f.z0 + t], [f.x0, f.z1 - t, f.x1, f.z1], [f.x0, f.z0, f.x0 + t, f.z1], [f.x1 - t, f.z0, f.x1, f.z1]]) B.box('g:' + f.mat, x0, 0, z0, x1, f.h, z1); B.quad('g:gravel-pea', [f.x0, f.h - 0.05, f.z1], [f.x1, f.h - 0.05, f.z1], [f.x1, f.h - 0.05, f.z0], [f.x0, f.h - 0.05, f.z0], [[0, 0], [1, 0], [1, 1], [0, 1]]); }
    else if (f.type === 'pot') B.bowl('g:' + f.mat, f.x, f.z, f.r * 2, f.r * 2, f.r * 0.98, f.y, f.y + f.h, 0.04, 0.15);
    else if (f.type === 'rill') { B.sbox('g:stone-limestone', f.x - f.w / 2 - 0.12, -0.1, f.z0, f.x + f.w / 2 + 0.12, 0.03, f.z1, 0.004); B.quad('water', [f.x - f.w / 2, 0.01, f.z1], [f.x + f.w / 2, 0.01, f.z1], [f.x + f.w / 2, 0.01, f.z0], [f.x - f.w / 2, 0.01, f.z0], [[0, 0], [1, 0], [1, 1], [0, 1]]); }
    else if (f.type === 'waterWall') { B.sbox('g:stone-basalt', f.x, f.y, f.z - f.w / 2, f.x + 0.25, f.y + f.h, f.z + f.w / 2, 0.004); B.quad('water', [f.x + 0.252, f.y + 0.05, f.z + f.w / 2 - 0.1], [f.x + 0.252, f.y + 0.05, f.z - f.w / 2 + 0.1], [f.x + 0.252, f.y + f.h - 0.05, f.z - f.w / 2 + 0.1], [f.x + 0.252, f.y + f.h - 0.05, f.z + f.w / 2 - 0.1], [[0, 0], [1, 0], [1, 1], [0, 1]]); B.sbox('g:stone-basalt', f.x - 0.4, f.y, f.z - f.w / 2, f.x + 0.25, f.y + 0.3, f.z + f.w / 2, 0.004); }
    else if (f.type === 'waterBowl') { B.bowl('g:stone-limestone', f.x, f.z, f.r * 2, f.r * 2, f.r * 0.98, 0, 0.5, 0.06, 0.2); B.poly('water', THREE, roundCircle(f.x, f.z, f.r - 0.07), 0.46, true); }
    else if (f.type === 'inground') { B.cyl('g:steel-blackened', f.x, f.z, 0.06, 0.0, 0.032, 14); B.cyl('g:light', f.x, f.z, 0.04, 0.032, 0.036, 14); }
    else if (f.type === 'bollard') { B.cyl('g:steel-blackened', f.x, f.z, 0.06, 0, 0.75, 16); B.cyl('g:light', f.x, f.z, 0.058, 0.66, 0.72, 16); }
    else if (f.type === 'uplight') { B.cyl('g:steel-blackened', f.x, f.z, 0.07, (f.y || 0) - 0.02, (f.y || 0) + 0.03, 14); B.cyl('g:light', f.x, f.z, 0.05, (f.y || 0) + 0.03, (f.y || 0) + 0.035, 14); }
  }
}
function roundCircle(x, z, r, n = 24) { const o = []; for (let i = 0; i < n; i++) { const a = -i / n * Math.PI * 2; o.push([x + Math.cos(a) * r, z + Math.sin(a) * r]); } return o; }
