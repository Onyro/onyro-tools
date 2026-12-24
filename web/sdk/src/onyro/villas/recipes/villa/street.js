// Street generator: N houses of a style along a curve or on a grid, each on its own plot with its own seed.
// The road (asphalt, kerbs, footpaths) is part of this recipe; every house is an ordinary villa handle.
import { create as createVilla, resolveKnobs } from './villa.js';
import { Buckets } from './lib/geo.js';
import { materials } from './lib/mats.js';
import { hash, stream } from './lib/rng.js';
import { STYLE_NAMES } from './styles.js';

export const meta = { id: 'villa-street', label: 'Villa street', note: 'A street of varied villas of one style (or a mix), each on its own plot and seed.', size_m: [60, 900] };
export const schema = {
  count: { type: 'integer', default: 20, min: 1, max: 80, step: 1, section: 'Street', desc: 'Number of houses.', words: ['more houses', 'longer street'], rebuilds: 'plan', tier: 'essential' },
  style: { type: 'string', default: 'white-frame', enum: ['mix', ...STYLE_NAMES], section: 'Street', desc: 'Style family of every house ("mix" draws a family per house from the photo families).', words: ['street style', 'mixed street'], rebuilds: 'plan', tier: 'essential' },
  layout: { type: 'string', default: 'curve', enum: ['curve', 'grid', 'line'], section: 'Street', desc: 'Houses along a curving road, a straight road, or blocks on a grid.', words: ['curving street', 'grid of houses'], rebuilds: 'plan', tier: 'essential' },
  plotW: { type: 'number', default: 36, min: 12, max: 120, step: 0.5, unit: 'm', section: 'Street', desc: 'Plot frontage.', words: ['bigger plots'], rebuilds: 'plan', tier: 'essential' },
  plotD: { type: 'number', default: 46, min: 15, max: 140, step: 0.5, unit: 'm', section: 'Street', desc: 'Plot depth.', words: ['deeper plots'], rebuilds: 'plan', tier: 'more' },
  roadW: { type: 'number', default: 7, min: 3, max: 20, step: 0.1, unit: 'm', section: 'Street', desc: 'Road width (plus a 2 m footpath each side).', words: ['wider road'], rebuilds: 'plan', tier: 'more' },
  bend: { type: 'number', default: 0.35, min: 0, max: 1, step: 0.01, section: 'Street', desc: 'How much the road curves.', words: ['more curve', 'straight road'], rebuilds: 'plan', tier: 'more' },
  bothSides: { type: 'boolean', default: true, section: 'Street', desc: 'Houses on both sides of the road.', words: ['one side only'], rebuilds: 'plan', tier: 'more' },
  housesOn: { type: 'boolean', default: true, section: 'Street', desc: 'Build the houses (off = only the road, kerbs and footpaths, for scenes that place each house as its own add).', words: ['road only'], rebuilds: 'plan', tier: 'expert' },
  seed: { type: 'integer', default: 1, min: 1, max: 99999, step: 1, section: 'Street', desc: 'Street seed: each house gets its own seed from it.', words: ['another street'], rebuilds: 'plan', tier: 'essential' },
};
export const PRESETS = {
  'white-frame-street': { name: 'Street of white frame villas', words: ['white villas', 'street'], knobs: { count: 20, style: 'white-frame', layout: 'curve' } },
  'concrete-street': { name: 'Street of concrete houses', words: ['concrete', 'brutalist street'], knobs: { count: 12, style: 'concrete-brutalist', layout: 'line' } },
  'mixed-street': { name: 'Mixed contemporary street', words: ['mixed', 'varied'], knobs: { count: 20, style: 'mix', layout: 'curve' } },
  'med-village': { name: 'Mediterranean villa lane', words: ['Mediterranean', 'shutters', 'tiles'], knobs: { count: 14, style: 'med-villa', layout: 'curve', plotW: 28 } },
  'office-park': { name: 'Office park', words: ['offices', 'campus'], knobs: { count: 6, style: 'office-glass', layout: 'grid', plotW: 60, plotD: 60 } },
};
const MIX = ['white-frame', 'white-frame', 'white-slab', 'white-curved', 'white-brick', 'concrete-brutalist', 'concrete-warm', 'concrete-panel'];

export function layoutStreet(k) {
  const R = stream(hash('street', k.seed)), n = k.count, out = [], sides = k.bothSides ? 2 : 1, perSide = Math.ceil(n / sides), L = perSide * k.plotW;
  const path = t => { const x = -L / 2 + t * L; return [x, k.bend * L * 0.12 * Math.sin(t * Math.PI * 1.3)]; };
  const tangent = t => { const a = path(t - 1e-3), b = path(t + 1e-3); const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); return [dx / l, dz / l]; };
  for (let i = 0; i < n; i++) {
    const side = sides === 2 ? (i % 2 ? -1 : 1) : 1, j = sides === 2 ? Math.floor(i / 2) : i;
    const style = k.style === 'mix' ? MIX[hash('mix', k.seed, i) % MIX.length] : k.style, seed = hash(k.seed, i) % 99991 + 1;
    let x, z, yaw;
    if (k.layout === 'grid') { const cols = Math.ceil(Math.sqrt(n)); x = (i % cols - (cols - 1) / 2) * (k.plotW + k.roadW + 4); z = (Math.floor(i / cols) - (Math.ceil(n / cols) - 1) / 2) * (k.plotD + k.roadW + 4); yaw = 0; }
    else { const t = (j + 0.5) / perSide, p = k.layout === 'line' ? [-L / 2 + t * L, 0] : path(t), tg = k.layout === 'line' ? [1, 0] : tangent(t), nrm = [-tg[1], tg[0]];
      const off = k.roadW / 2 + 2 + k.plotD / 2; x = p[0] + nrm[0] * off * side; z = p[1] + nrm[1] * off * side;
      // the house's street face (-Z) looks at the road
      yaw = Math.atan2(nrm[0] * side, nrm[1] * side) + Math.PI * 0; yaw = Math.atan2(-nrm[0] * side, -nrm[1] * side) + Math.PI; }
    out.push({ i, style, seed, position: [+x.toFixed(2), 0, +z.toFixed(2)], yaw: +yaw.toFixed(4), plot: [k.plotW - 2, k.plotD] });
  }
  return { houses: out, path: k.layout === 'grid' ? null : (t => k.layout === 'line' ? [-L / 2 + t * L, 0] : path(t)), length: L };
}

export function create({ THREE, TSL, renderer = null, seed, params = {}, palette = null, wind = null } = {}) {
  const k = { ...Object.fromEntries(Object.entries(schema).map(([n, s]) => [n, s.default])), ...params };
  if (seed !== undefined && params.seed === undefined) k.seed = seed;
  const object = new THREE.Group(); object.name = 'villa-street';
  const M = materials(THREE, TSL), lay = layoutStreet(k), houses = [];
  for (const h of k.housesOn === false ? [] : lay.houses) {
    const v = createVilla({ THREE, TSL, renderer, seed: h.seed, params: { style: h.style, plotW: h.plot[0], plotD: h.plot[1], programmeFit: 'envelope', ...(params.house || {}) }, palette });
    v.object.position.fromArray(h.position); v.object.rotation.y = h.yaw; object.add(v.object); houses.push(v);
  }
  // the road ribbon, kerbs and footpaths
  const B = new Buckets(), roads = new THREE.Group(); roads.name = 'street-road';
  if (lay.path) {
    const N = 120, hw = k.roadW / 2;
    for (let i = 0; i < N; i++) {
      const a = lay.path(i / N), b = lay.path((i + 1) / N), d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(d[0], d[1]), n = [-d[1] / l, d[0] / l];
      const band = (o0, o1, y, key) => B.quad(key, [a[0] + n[0] * o0, y, a[1] + n[1] * o0], [a[0] + n[0] * o1, y, a[1] + n[1] * o1], [b[0] + n[0] * o1, y, b[1] + n[1] * o1], [b[0] + n[0] * o0, y, b[1] + n[1] * o0], [[0, i * l], [o1 - o0, i * l], [o1 - o0, (i + 1) * l], [0, (i + 1) * l]]);
      band(hw, -hw, 0.02, 'road'); band(-hw - 2.2, -hw, 0.14, 'path'); band(hw, hw + 2.2, 0.14, 'path');
    }
  }
  const road = B.geometry(THREE, 'road'), path = B.geometry(THREE, 'path');
  const roadCol = new THREE.Color('#3b3c3e'), pathCol = new THREE.Color('#cfccc4');
  if (road) { const m = new THREE.Mesh(road, M.surf.paving); m.userData = { tint: roadCol, fade: 1, v: houses[0]?.values }; m.receiveShadow = true; roads.add(m); }
  if (path) { const m = new THREE.Mesh(path, M.surf.paving); m.userData = { tint: pathCol, fade: 1, v: houses[0]?.values }; m.receiveShadow = true; roads.add(m); }
  object.add(roads);
  return {
    object, houses, layout: lay,
    update(dt, camera) { for (const h of houses) h.update(dt, camera); },
    set(changes) { const r = []; for (const h of houses) r.push(h.set(changes)); return r; },
    setPalette(p) { for (const h of houses) h.setPalette(p); },
    setLevel(l) { for (const h of houses) h.setLevel(l); },
    instances() { return houses; },
    stats() { const s = { houses: houses.length, triangles: 0, draws: roads.children.length, levels: {} }; for (const h of houses) { const x = h.stats(); s.triangles += x.triangles; s.draws += x.draws; s.levels[x.level] = (s.levels[x.level] || 0) + 1; } return s; },
    placements() { return lay.houses.map((h, i) => ({ id: `villa-${i}`, recipe: 'villa', seed: h.seed, style: h.style, position: h.position, rotation: [0, h.yaw, 0], scale: [1, 1, 1], ground: 0 })); },
    dispose() { for (const h of houses) h.dispose(); roads.traverse(o => o.isMesh && o.geometry.dispose()); object.removeFromParent(); },
  };
}
export default { meta, schema, PRESETS, create };
