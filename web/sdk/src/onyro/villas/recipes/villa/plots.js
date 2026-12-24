// Plots: fill plot polygons from our road system with buildings. Each plot names its typology (or takes one from the mix), its street direction and party walls; the building is designed on its plot (lib/typology.js), placed with its street face on the setback line, and exposes its plot outputs (footprint, entrances, service access, bin and bike stores, parking). The demo preset is a street of 20 mixed plots built from polygons. Plot format: PLOTS.md.
import { create as createVilla, resolveKnobs } from './villa.js';
import { plotFrame } from './lib/typology.js';
import { Buckets } from './lib/geo.js';
import { materials } from './lib/mats.js';
import { hash } from './lib/rng.js';
export const meta = { id: 'villa-plots', label: 'Buildings on plots', note: 'Fills plot polygons with houses, terraces, apartment blocks, offices and mixed use; a street of 20 as the demo.', size_m: [40, 600], version: 1 };
export const schema = {
  plots: { type: 'object', default: null, section: 'Plots', desc: 'The plots: [{ id, polygon: [[x, z], ...], street: [dx, dz], typology, party: ["left","right"], setback, corner, slope, knobs }]. Empty: the demo street of 20.', words: ['plots', 'city block', 'fill the block'], rebuilds: 'plan', tier: 'essential' },
  roadW: { type: 'number', default: 8, min: 4, max: 24, step: 0.5, unit: 'm', section: 'Plots', desc: 'Width of the demo street (plus 2.5 m pavements).', words: ['wider street'], rebuilds: 'plan', tier: 'more' },
  style: { type: 'string', default: 'neighbours', enum: ['neighbours', 'free'], section: 'Plots', desc: 'Neighbours share materials by row (a terrace in one brick, shades varying); free lets every plot take its preset look.', words: ['matching street'], rebuilds: 'plan', tier: 'more' },
  buildingsOn: { type: 'boolean', default: true, section: 'Plots', desc: 'Build the buildings (off = only the street and pavements, for scenes that place each building as its own add).', words: ['street only'], rebuilds: 'plan', tier: 'more' },
  seed: { type: 'integer', default: 1, min: 1, max: 99999, step: 1, section: 'Plots', desc: 'Street seed: each building gets its own seed from it.', words: ['another street'], rebuilds: 'plan', tier: 'essential' },
};
// the demo: a straight street, plots both sides, as polygons (world metres); the street is z = 0
export function demoPlots(roadW = 8) {
  const out = [], y0 = roadW / 2 + 2.5, rect = (x0, w, d, side) => side > 0 ? [[x0, y0], [x0 + w, y0], [x0 + w, y0 + d], [x0, y0 + d]] : [[x0, -y0], [x0, -y0 - d], [x0 + w, -y0 - d], [x0 + w, -y0]];
  let x = -96; // north side (z < 0, street to +z): a terrace of 8, a mid-rise block, a corner mixed-use building
  for (let i = 0; i < 8; i++) { out.push({ id: `terrace-${i + 1}`, polygon: rect(x, 6, 30, -1), street: [0, 1], typology: 'terraced', party: [i > 0 ? 'right' : null, i < 7 ? 'left' : null].filter(Boolean), setback: 3 }); x += 6; }
  x += 4; out.push({ id: 'block-mid', polygon: rect(x, 46, 48, -1), street: [0, 1], typology: 'block-mid', setback: 5 }); x += 50;
  out.push({ id: 'corner-mixed', polygon: rect(x, 40, 42, -1), street: [0, 1], typology: 'corner-mixed', corner: 'left', setback: 0 });
  x = -96; // south side (z > 0, street to -z):
  const south = [['semi', 9.5, ['right']], ['semi', 9.5, ['left']], ['townhouse', 7.5, ['right']], ['townhouse', 7.5, ['left', 'right']], ['townhouse', 7.5, ['left']], /* local +x is world +x on this side */ ['office', 58, []], ['detached', 22, []], ['cottage', 16, []], ['bungalow', 22, []], ['block-low', 40, []]];
  for (const [t, w, party] of south) { if (t === 'office' || t === 'detached') x += 3; out.push({ id: `${t}-${out.length}`, polygon: rect(x, w, t === 'office' ? 50 : t === 'block-low' ? 44 : 32, 1), street: [0, -1], typology: t, party, setback: t === 'office' ? 6 : 4 }); x += w; }
  return out;
}
export const PRESETS = { 'street-20': { name: 'A street of 20 mixed plots', words: ['street', 'terraces', 'apartment block', 'office', 'mixed use'], knobs: {} } };

export function create({ THREE, TSL, renderer = null, seed, params = {}, palette = null, wind = null } = {}) {
  const k = { ...Object.fromEntries(Object.entries(schema).map(([n, s]) => [n, s.default])), ...params }; if (seed !== undefined && params.seed === undefined) k.seed = seed;
  const object = new THREE.Group(); object.name = 'villa-plots';
  const M = materials(THREE, TSL), plots = k.plots && k.plots.length ? k.plots : demoPlots(k.roadW), houses = [], placed = [];
  const rowMat = { terraced: { wallMat: 'brick' }, townhouse: { wallMat: 'stone' }, semi: { wallMat: 'render' } };
  for (const [i, p] of (k.buildingsOn === false ? [] : plots).entries()) {
    const s = hash(k.seed, i) % 99991 + 1, F = plotFrame(p), knobs = { typology: p.typology || 'detached', plot: p, ...(k.style === 'neighbours' ? rowMat[p.typology] || {} : {}), wallColour: ['#efe8dc', '#e9e1d2', '#f2ede6', '#e6dccb'][s % 4], ...(p.knobs || {}) };
    const h = createVilla({ THREE, TSL, renderer, seed: s, params: knobs, palette });
    const yaw = F.yaw + (knobs.orientation === 'turned' ? Math.PI / 2 : 0); h.object.position.set(F.x, 0, F.z); h.object.rotation.y = yaw; object.add(h.object); houses.push(h);
    placed.push({ id: p.id || `plot-${i}`, recipe: 'villa', seed: s, typology: knobs.typology, position: [F.x, 0, F.z], rotation: [0, +yaw.toFixed(4), 0], scale: [1, 1, 1], ground: 0, plot: p.polygon || null });
  }
  // the street and pavements of the demo
  const B = new Buckets(), xs = plots.flatMap(p => p.polygon.map(q => q[0])), x0 = Math.min(...xs) - 4, x1 = Math.max(...xs) + 4, hw = k.roadW / 2;
  B.quad('road', [x0, 0.02, hw], [x1, 0.02, hw], [x1, 0.02, -hw], [x0, 0.02, -hw], [[0, 0], [x1 - x0, 0], [x1 - x0, k.roadW], [0, k.roadW]]);
  for (const sgn of [-1, 1]) { const a = sgn * hw, b = sgn * (hw + 2.5); B.box('path', x0, 0, Math.min(a, b), x1, 0.14, Math.max(a, b)); }
  const roads = new THREE.Group(); roads.name = 'plots-street';
  for (const [key, col] of [['road', '#3b3c3e'], ['path', '#cfccc4']]) { const g = B.geometry(THREE, key); if (g) { const m = new THREE.Mesh(g, M.surf.paving); m.userData = { tint: new THREE.Color(col), fade: 1, v: houses[0]?.values }; m.receiveShadow = true; roads.add(m); } }
  object.add(roads);
  const bounds = { x0, x1, z0: Math.min(...plots.flatMap(p => p.polygon.map(q => q[1]))), z1: Math.max(...plots.flatMap(p => p.polygon.map(q => q[1]))), y1: Math.max(...houses.map(h => h.plan?.bounds?.y1 || 10)) };
  return {
    object, houses, plan: { bounds }, plots,
    update(dt, camera) { for (const h of houses) h.update(dt, camera); },
    set(changes) { return houses.map(h => h.set(changes)); },
    setPalette(p) { for (const h of houses) h.setPalette(p); },
    setLevel(l) { for (const h of houses) h.setLevel(l); },
    instances() { return houses; },
    stats() { const s = { buildings: houses.length, triangles: 0, draws: roads.children.length, levels: {} }; for (const h of houses) { const x = h.stats(); s.triangles += x.triangles; s.draws += x.draws; s.levels[x.level] = (s.levels[x.level] || 0) + 1; } return s; },
    placements() { return placed; },
    // plot outputs: footprint, entrances, service access, stores and parking as slots, per plot
    outputs() { return houses.map((h, i) => { const P = h.plan, E = P.entrance, fp = P.volumes.filter(v => v.int || v.kind === 'box').map(v => ({ x: v.x, z: v.z, w: v.w, d: v.d }));
      return { id: placed[i].id, typology: placed[i].typology, footprint: fp, entrances: E ? [{ position: E.position, normal: E.normal, kind: 'main' }] : [], service: { side: 'rear' },
        slots: [{ slot: 'bin-store', size: [[1.6, 3.2], [1.0, 1.6], [1.4, 1.8]] }, { slot: 'bike-store', size: [[2, 6], [1.6, 2.4], [2.0, 2.4]] }, ...(P.k.driveway ? [{ slot: 'parking', kind: 'surface bay', count: 1 }] : []), ...(/block|tower|office/.test(placed[i].typology) ? [{ slot: 'parking', kind: 'undercroft or basement', count: Math.round((P.units?.length || 4) * 0.8) }] : [])] }; }); },
    dispose() { for (const h of houses) h.dispose(); roads.traverse(o => o.isMesh && o.geometry.dispose()); object.removeFromParent(); },
  };
}
export default { meta, schema, PRESETS, create };
