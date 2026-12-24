// building-district.js: a whole town of the building engine as one field, drawn with our water. const town = await createTown(env, { preset: 'Cycladic village on a slope', seed }) one of DISTRICT_PRESETS (41: hill towns, high streets, medinas, canals, forts, skylines) const town = await createTown(env, { footprints, streets, heightAt, styleMix, streetStyle, climate }) footprints and streets of your own scene.add(town.group); each frame town.update(camera, now) town.setTime('night') town.set({ night,...any building knob }) town.dispose() const town = await createTown(env, { preset, people: 'market day' | 'auto', peopleKnobs, weather, shadowLight, fit }) people on its pavements, squares and lanes (town.people: people/town.js createTownPeople) A footprint becomes a building of a style pack (styleMix, or its own style), facing the nearest street, corners turned, party walls shared, levels stepped; the streets between are carriageways, kerbs, pavements, lanes, stairs, canals and quays with simple furniture (lamps, bollards, trees, poles and wires, bikes): Water is ours: Merge cells, levels of detail and the near queue are the engine's (createStreet).
import { loadPackEngine, applyPage } from './building-packs.js';

let DIST = null;
const loadDistrict = () => (DIST ??= import('../city/buildings/district.js'));
/** the district presets' names (the generators live in district.js, loaded on first use) */
export const DISTRICT_PRESETS = ['Tuscan hill town', 'English high street', 'Kyoto backstreet', 'Paris boulevard', 'Dutch canal', 'Cycladic village on a slope', 'Moroccan medina', 'Amalfi cliff village',
  'Jaipur bazaar', 'Tokyo backstreet', 'New England village green', 'Soviet microdistrict', 'Djenné earthen quarter', 'Frontier outpost (desert)', 'Cyberpunk street (night, rain)', 'Landing field',
  'Arcology terrace garden', 'Dubai downtown (skyline)', 'Manhattan midtown', 'Shanghai riverfront', 'Hong Kong harbour', 'Sci-fi megacity (night)', 'Garden city (utopia)', 'Roman forum',
  'Greek acropolis and agora', 'Egyptian Nile town', 'Walled hill town with a castle', 'Star fort', 'Great Wall on the ridges', 'Rock-cut valley', 'Venice canals', 'Stilt village on a lagoon',
  'Offshore platform', 'Favela hillside', 'Walled city (fused tower block)', 'Arch dam in a gorge', 'Imperial palace axis', 'Jiangnan water town and tulou valley', 'Medieval market town',
  'Skyline of 200 towers (performance)', 'Town of 1,000 (performance)'];
/** a town's knobs in the shared knob shape (the knob index reads it: schema:building-district.js:TOWN_SCHEMA); the buildings' own are the building recipe's (town.set passes them to every building) */
export const TOWN_SCHEMA = {
  preset: { type: 'string', default: 'Cycladic village on a slope', enum: DISTRICT_PRESETS, desc: 'which town: a hill town, a high street, a medina, canals, a fort, a skyline ...', group: 'Town', tier: 'essential', words: ['town', 'district', 'village', 'city', 'layout'] },
  seed: { type: 'integer', default: 1, min: 1, max: 9999, desc: 'another town of the same kind', group: 'Town', tier: 'essential', words: ['seed', 'another', 'variation'] },
  water: { type: 'string', default: 'ours', enum: ['ours', 'none', 'preview'], desc: 'the canals and moats: our water, none, or the flat stand-in', group: 'Town', tier: 'more', words: ['water', 'canal', 'moat'] },
  night: { type: 'number', default: 0, min: 0, max: 1, desc: 'time of night: windows light by occupancy, shops glow, lamps pool light on the paving', group: 'Light', tier: 'essential', words: ['night', 'dusk', 'lamps', 'lit windows'] },
  lodNear: { type: 'number', default: 60, min: 10, max: 250, unit: 'm', desc: 'within this distance buildings show full detail', group: 'Detail', tier: 'expert', words: ['detail', 'distance'] },
  lodFar: { type: 'number', default: 200, min: 40, max: 1200, unit: 'm', desc: 'beyond this distance buildings become single shells', group: 'Detail', tier: 'expert', words: ['far', 'shell', 'distance'] },
  people: { type: 'string', default: 'none', enum: ['none', 'auto', 'quiet village', 'market day', 'café terrace', 'Kyoto evening', 'rainy high street', 'beach', 'Onyro wanderers'], desc: 'people in the town: none, auto (the town\'s own region and kind of place), or a crowd preset (sdk/src/recipes/people/people-presets.js; every people knob is PEOPLE_SCHEMA)', group: 'People', tier: 'essential', plain: 'people in the town, by a crowd preset or as the town would have them', words: ['people', 'crowd', 'pedestrians', 'town life'] },
  peopleArea: { type: 'number', default: 160, min: 40, max: 400, unit: 'm', desc: 'the square of ground people use, round the camera\'s target (or peopleAt)', group: 'People', tier: 'expert', plain: 'how much ground the people use', words: ['crowd area', 'people range'] },
  cellSize: { type: 'number', default: 48, min: 16, max: 200, unit: 'm', desc: 'size of the blocks merged into one draw per material (larger: fewer draws in dense towns)', group: 'Detail', tier: 'expert', words: ['merge', 'cells', 'draw calls'] },
};
export const districtSlug =(name) => 'district-' + String(name).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const inPoly = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const distToLine = (line, x, z) => { let d = 1e9; for (let i = 0; i < line.length - 1; i++) { const a = line[i], b = line[i + 1], ab = [b[0] - a[0], b[1] - a[1]], L2 = ab[0] ** 2 + ab[1] ** 2 || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * ab[0] + (z - a[1]) * ab[1]) / L2)); d = Math.min(d, Math.hypot(x - a[0] - ab[0] * t, z - a[1] - ab[1] * t)); } return d; };

/** our water over the town: one body per canal (its level 1.6 m under the street, its bed 2.2 m) and one per water body a building declared (flooded from its seed over floodAt). knobs: the water's own (sea/water.js) */
async function townWater(env, d, streets, knobs = {}) {
  const W = await import('./sea/water.js'), out = [];
  for (const st of streets.filter((s) => s.kind === 'canal')) {
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const p of st.line) { x0 = Math.min(x0, p[0]); z0 = Math.min(z0, p[1]); x1 = Math.max(x1, p[0]); z1 = Math.max(z1, p[1]); }
    const hw = st.width / 2, mid = st.line[Math.floor(st.line.length / 2)], level = d.heightAt(mid[0], mid[1]) - 1.6;
    out.push(W.createWaterBody(env, { shape: 'mask', inside: (x, z) => distToLine(st.line, x, z) < hw + 0.3, x0: x0 - hw, x1: x1 + hw, z0: z0 - hw, z1: z1 + hw, level, ground: (x, z) => d.heightAt(x, z) - 2.2, cell: Math.max(0.5, hw / 4) }, knobs));
  }
  for (const b of d.water ?? []) {
    const [bx0, bz0, bx1, bz1] = b.bounds, inside = (x, z) => d.floodAt(x, z) < b.level && (b.carve?.length ? b.carve.some((c) => inPoly(c.outer, x, z) && !(c.inner && inPoly(c.inner, x, z))) : true);
    out.push(W.createWaterBody(env, { shape: 'mask', inside, x0: bx0, x1: bx1, z0: bz0, z1: bz1, level: b.level, ground: d.floodAt, cell: Math.max(0.6, Math.max(bx1 - bx0, bz1 - bz0) / 160) }, knobs));
  }
  return out;
}

/** a town as one field: the engine's district (buildings and streets merged per cell and level of detail) plus our water. opts: { preset, seed, footprints, streets, heightAt, styleMix, streetStyle,
 *  climate, care, water: true (ours) | false (none) | 'preview' (the engine's flat stand-in), waterKnobs, lodNear, lodFar, cellSize, lazyNear } */
export async function createTown(env, opts = {}) {
  const { THREE, TSL } = env, [, D] = await Promise.all([loadPackEngine(), loadDistrict()]), t0 = performance.now();
  const spec = opts.preset ? D.districtPresets[opts.preset]?.(opts.seed ?? undefined) : null;
  if (opts.preset && !spec) throw new Error(`createTown: no district preset '${opts.preset}'`);
  const S = { ...(spec ?? {}), ...Object.fromEntries(Object.entries(opts).filter(([k, v]) => v !== undefined && !['preset', 'water', 'waterKnobs'].includes(k))) }, ours = opts.water !== false && opts.water !== 'preview';
  const d = await D.createDistrict({ cooperative: opts.cooperative === true, THREE, TSL, footprints: S.footprints, streets: S.streets ?? [], heightAt: S.heightAt, styleMix: S.styleMix, seed: S.seed ?? opts.seed ?? 1, climate: S.climate, care: S.care,
    streetStyle: { ...(S.streetStyle ?? {}), hostWater: ours }, bridges: S.bridges ?? [], previewWater: opts.water === 'preview', ...(S.lodNear ? { lodNear: S.lodNear } : {}), ...(S.lodFar ? { lodFar: S.lodFar } : {}), ...(S.cellSize ? { cellSize: S.cellSize } : {}), lazyNear: S.lazyNear ?? true, terrain: S.terrain ?? true, stream: opts.stream ?? null });
  const group = new THREE.Group(); group.name = 'town' + (opts.preset ? ': ' + opts.preset : ''); group.add(d.group);
  const water = ours ? await townWater(env, d, S.streets ?? [], opts.waterKnobs) : []; for (const w of water) group.add(w.group);
  const sys = (await loadPackEngine()).buildingSystem(THREE, TSL), look = { night: 0, wet: 0 }; let lastNow = null;
  /*
 * a town never brings its own sun. Its water's glitter and sky term and the buildings' window glints and facade light
 * had fixed suns of their own (water.js 0.3, 0.6, -0.7 at power 3; building.js 0.4, 0.8, 0.3), so a wide canal showed a bright sun where the scene had none. Now they follow the host's
 * sun, read and never written: opts.sun ({ dir, colour } or a function returning one), else the brightest DirectionalLight of the scene the town stands in (looked for again every
 * 120 frames while none); with no sun found the water's glitter is off. Nothing here adds a light or writes the sun record.
 */
  const sunV = new THREE.Vector3(), sunC = new THREE.Color(), tA = new THREE.Vector3(), tB = new THREE.Vector3(), wC = new THREE.Color(); let sunL = null, sunN = 0;
  const hostSun = () => {
    const s = typeof opts.sun === 'function' ? opts.sun() : opts.sun;
    if (s?.dir) { Array.isArray(s.dir) ? sunV.set(...s.dir) : sunV.copy(s.dir); const c = s.colour ?? s.color; if (c) Array.isArray(c) ? sunC.setRGB(...c) : sunC.copy(c); else sunC.setRGB(1, 0.95, 0.86); return { dir: sunV.normalize(), colour: sunC, on: 1 }; }
    if (sunL && !sunL.parent) sunL = null;
    if (!sunL && sunN++ % 120 === 0) { let r = group; while (r.parent) r = r.parent; let best = 0; if (r !== group) r.traverse((o) => { if (o.isDirectionalLight && o.visible && o.intensity > best) { best = o.intensity; sunL = o; } }); }
    if (!sunL) return null;
    sunL.getWorldPosition(tA); sunL.target.getWorldPosition(tB); sunV.subVectors(tA, tB); if (sunV.lengthSq() < 1e-8) sunV.set(0, 1, 0);
    return { dir: sunV.normalize(), colour: sunC.copy(sunL.color), on: sunL.intensity > 0 ? 1 : 0 };
  };
  const followSun = () => {
    const s = hostSun(), k = s ? s.on * (1 - look.night) : 0; wC.copy(s?.colour ?? wC.setRGB(0, 0, 0)).multiplyScalar(k);
    for (const w of water) w.update?.(null, s ? { sun: { dir: s.dir, colour: wC, power: 3 * k } } : { sun: { colour: wC, power: 0 } });
    if (s) sys.setSky({ sunDir: s.dir, sunColor: s.colour });
  };
  const town = {
    id: 'town', group, district: d, water, preset: opts.preset ?? null, spec: spec ? { cam: spec.cam, tgt: spec.tgt } : null, bounds: d.bounds, heightAt: d.heightAt,
    get stats() { return { ...d.stats, water: water.length, buildMs: +(performance.now() - t0).toFixed(0), districtMs: d.stats.buildMs }; },
    update(camera, now = 0, frameMs = 0) {
      d.update(camera, frameMs); followSun(); applyPage(sys, { night: look.night, wet: look.wet });
      if (town.people) town.people.update(lastNow == null ? 1 / 60 : Math.min(0.1, Math.max(0, now - lastNow)), camera); lastNow = now;
    },
    /* the time of day: night lights the windows by each building's occupancy, the shops, the lamps and their pools on the paving */
    setTime(name) { look.night = name === 'night' ? 1 : name === 'dusk' ? 0.55 : 0; look.wet = name === 'rain' ? 0.8 : 0; town.people?.set({ time: { night: 22.5, dusk: 20.5, rain: 15 }[name] ?? 12.5, ...(name === 'rain' ? { rain: 0.7 } : {}) }); },
    set(k = {}) { if (k.night != null) look.night = k.night; if (k.wet != null) look.wet = k.wet; const rest = { ...k }; delete rest.night; delete rest.wet; if (Object.keys(rest).length) d.set(rest); },
    flushNear: () => d.flushNear(), flushStream: () => d.flushStream(), get streaming() { return d.streaming; }, lod: (l) => d.lod(l),
    dispose() { town.people?.dispose(); d.dispose(); for (const w of water) w.dispose?.(); group.removeFromParent(); },
  };
  /* people (sdk/src/recipes/people/town.js): they read the district's streets, squares, lots and furniture; built after the town, on the same group */
  if (opts.people && opts.people !== 'none') {
    const TP = await import('./people/town.js'), tgt = spec?.tgt, A = opts.peopleArea ?? 160, auto = opts.people === 'auto';
    town.people = await TP.createTownPeople(env, town, { preset: auto ? undefined : opts.people, knobs: opts.peopleKnobs, place: opts.peoplePlace, weather: opts.weather, shadowLight: opts.shadowLight, sun: typeof opts.sun === 'function' ? opts.sun() : opts.sun, fit: opts.fit, seed: opts.seed ?? 1,
      area: opts.peopleAt ? { x: opts.peopleAt[0], z: opts.peopleAt[1], size: A } : tgt ? { x: tgt[0], z: tgt[2], size: A } : undefined, keepRegion: !auto, keepKind: !auto });
    group.add(town.people.group);
  }
  town.ready = Promise.resolve(town);
  return town;
}
