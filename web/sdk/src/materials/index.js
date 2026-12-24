// The material library: 32 physically based presets in five classes, drawn by ONE shader per class from dials set per object. import { createMaterialLibrary } from './materials/index.js'; const lib = createMaterialLibrary({ THREE, TSL }, { wear, probe }); // nothing is built until a class is first used lib.apply(mesh, 'brushed silver'); // a name, an id, or words: "a silver lamp", "white room", "terracotta pot" lib.apply(room, 'white plaster', { color: '#f3efe6' }); // dials override the preset (colour, rough, scale, amount, bump, clearcoat, sheen...) lib.apply(group, lib.variant('oak', 7, 0.5)); // a deterministic sibling: another board of the same oak lib.fromWords('a mirrored ball in a white room') // -> [{ role: 'ball', id: 'chrome',...}, { role: 'room', id: 'white-plaster' }] lib.set(mesh, { rough: 0.6 }) // live: only uniforms change, no shader is rebuilt A mesh keeps `mesh.userData.lensMat = { preset, dials, buf }`; the class material reads `buf` when that mesh is drawn (kit.js dialNodes), so meshes share five materials and five pipelines. Textured surfaces: five more classes, ground, wall, stone, bark and foliage, ONE shader each, their textures baked on the GPU, so they need the renderer. Without one nothing changes (the words read the classic presets only). const lib = createMaterialLibrary({ THREE, TSL, renderer }); await lib.surfaceReady(); lib.apply(wall, 'old mossy wall'); lib.apply(ground, 'meadow ground', { grassCover: 0.8 }, null, { heightAt }); lib.apply(stone, 'a wet granite boulder') lib.set(wall, { moss: 0.3, tint: '#b99a6c' }) surface-schema.js knobs: each object's own (tint, seed, age, wetness, lod, attention) on the mesh, the rest on its material Material blocks and transitions: two blocks blended by height, slope, curvature, occlusion, noise or an influence field, ONE shader for every pair: const h = await lib.blend(rock, { a: 'concrete', b: 'moss', by: { slope: -1, occlusion: 0.6 }, coverage: 0.4 }); h.set({ b: 'rust', coverage: 0.7 }) uniforms only (loaded on first use, so the library's other users never load the field modules) inputs.utility = true | { anisotropy, curvatureSource }: the Redshift utility blocks as knobs (utility-nodes.js): const h = await lib.look(ball, 'volcanic', { glow: 2 }); h.set({ cells: 2 }); h.setLook('fracture') (same type: uniforms only) lib.update(dt) the leaves' wind clock and the followed weather (lib.surface.followWeather(weather))
import { PRESETS, byId, CLASSES, DIAL_DEFAULTS } from './presets.js';
import { createKit, KIND, KIND_NAME, DIAL, N_DIALS } from './kit.js';
import { buildClassMaterial, KINDS_OF } from './classes.js';
import { createWearHooks } from '../wear/hooks.js';
import { materialFromWords, findMaterials, materialsForPackage, applyRoleMaterials, rolesIn, surfaceFromWords, findSurfaceMaterials } from './words.js';
import { SURFACE_PRESETS, SURFACE_CLASSES, surfaceById } from './presets.js';
import { createSurfaceKit, tintOf } from './surface-kit.js';
import { stoneMaterial as detailStone } from '../detail/index.js';
import { mulberry32Raw } from '../attrs/noise.js';
import { registerInstanceTwin } from './instance-twin.js';   /* the LOD service finds a class material's per-instance twin */

export { PRESETS, byId, CLASSES, KIND, KIND_NAME, DIAL, KINDS_OF, materialFromWords, findMaterials, materialsForPackage, applyRoleMaterials, rolesIn };
export { SURFACE_PRESETS, SURFACE_CLASSES, surfaceById, surfaceFromWords, findSurfaceMaterials, createSurfaceKit };
export { SURFACE_KIT_SCHEMA } from './surface-schema.js';
/* a surface knob that belongs to each object (an attribute), not to its material */
const OBJECT_KEYS = new Set(['tint', 'seed', 'age', 'wetness', 'lod', 'attention']);
export { createProbe, ProbeEnv } from './probe.js';
export { mrtAware, mrtAwareAll } from './mrt.js';

// ------------------------------------------------------------------------------------------ small colour helpers (sRGB hex)
const hex2rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const rgb2hex = (c) => '#' + c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('');
export function hexToHsl(hex) { const [r, g, b] = hex2rgb(hex), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let h = 0, s = 0; if (mx !== mn) { const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; } return [h, s, l]; }
export function hslToHex([h, s, l]) { h = ((h % 360) + 360) % 360; const f = (n) => { const k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }; return rgb2hex([f(0), f(8), f(4)]); }
const SEED_AT = DIAL.seed[0] * 4 + 'xyzw'.indexOf(DIAL.seed[1]), WEAR_AT = DIAL.wearAge[0] * 4 + 'xyzw'.indexOf(DIAL.wearAge[1]);
const WEATHER_AT = ['age', 'oxidation', 'edgeWear', 'dirt'].map((n) => DIAL[n][0] * 4 + 'xyzw'.indexOf(DIAL[n][1]));
/** the Weathering block's four knobs (weathering.js) of one object, written into its dial buffer: { age, oxidation, edgeWear, dirt } 0..1 (a missing one is left as it is) */
function putWeather(buf, k = {}) { ['age', 'oxidation', 'edgeWear', 'dirt'].forEach((n, i) => { if (k[n] != null) buf[WEATHER_AT[i]] = Math.min(1, Math.max(0, +k[n] || 0)); }); }
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const rng = (seed) => { let s = seed >>> 0; return mulberry32Raw(s); };
/*
 * a colour from outside is never taken raw: a surface is never pure white or pure black (real albedos run from about 0.03 to 0.9), a metal's reflectance is never dark.
 * Anything that is not #rrggbb gives the fallback.
 */
export function safeColour(hex, fallback, metal = false) {
  if (typeof hex !== 'string' || !/^#[0-9a-f]{6}$/i.test(hex)) return fallback; const [h, s, l] = hexToHsl(hex); return hslToHex([h, s, metal ? Math.max(0.45, Math.min(0.98, l)) : Math.max(0.035, Math.min(0.88, l))]);
}
const num = (v, a, b, d) => (Number.isFinite(+v) && v !== null && v !== '' ? Math.min(b, Math.max(a, +v)) : d);
/** recolour: keep the lightness of `hex`, take hue and saturation from `to` (a wall painted blue is as light as it was) with `keep` (0..1) of the lightness; lightness of `to` otherwise */
export function recolour(hex, to, keep = 0.5) { const a = hexToHsl(hex), b = hexToHsl(to); return hslToHex([b[0], Math.min(1, b[1]), a[2] * keep + b[2] * (1 - keep)]); }

/**
 * A deterministic sibling of a preset: colours drift a little, roughness and scale move, the pattern gets another seed. amount 0..1 (0.4 = a different board of the same oak).
 * Same arguments, same result. The class, the pattern kind and the words stay.
 */
export function variant(preset, seed = 1, amount = 0.4) {
  const p = typeof preset === 'string' ? byId[preset] : preset, r = rng(hash(p.id + '|' + seed)), a = amount, out = { ...p, id: p.id + '~' + seed, parent: p.parent ?? p.id, axis: [...p.axis] };
  const shift = (hex, k = 1) => { const [h, s, l] = hexToHsl(hex); return hslToHex([h + (r() - 0.5) * 28 * a * k, Math.min(1, Math.max(0, s + (r() - 0.5) * 0.22 * a * k)), Math.min(0.97, Math.max(0.02, l + (r() - 0.5) * 0.14 * a * k))]); };
  out.color = shift(p.color, p.cls === 'metal' ? 0.25 : 1); out.color2 = shift(p.color2); out.color3 = shift(p.color3);
  out.rough = Math.min(1, Math.max(0.01, p.rough * (1 + (r() - 0.5) * 0.5 * a))); if (p.rough2 != null) out.rough2 = Math.min(1, Math.max(0.01, p.rough2 * (1 + (r() - 0.5) * 0.4 * a)));
  out.scale = p.scale * (1 + (r() - 0.5) * 0.7 * a); out.amount = Math.min(1, Math.max(0, p.amount * (1 + (r() - 0.5) * 0.6 * a))); out.seed = p.seed + Math.floor(r() * 1000);
  if (p.plank) out.plank = p.plank * (1 + (r() - 0.5) * 0.6 * a);
  return out;
}

// ------------------------------------------------------------------------------------------ the library
/**
 * env: { THREE, TSL };  opts: { wear: an Age & Wear layer (createWear) or its hooks, probe: a reflection probe (createProbe) }
 */
export function createMaterialLibrary(env, opts = {}) {
  const { THREE, TSL } = env, K = createKit(THREE, TSL), classes = {}, built = [], tmpColor = new THREE.Color();
  const toHooks = (w) => (!w ? null : w.wall ? w : w.surface ? createWearHooks(w) : null);       // hooks as they are, or an Age & Wear layer (createWear)
  let wearHooks = toHooks(opts.wear), probeNode = opts.probe?.envNode ?? null;
  /* the textured surface classes (surface-kit.js): made on first use once the library has a renderer */
  let renderer = env.renderer ?? opts.renderer ?? null, skit = null, skitReady = null;
  const surfaceKit = () => { if (skit || !renderer) return skit; skit = createSurfaceKit({ THREE, TSL, renderer, size: opts.surfaceSize ?? 1024, anisotropy: opts.anisotropy ?? 4 }); skitReady = skit.ready(); return skit; };
  /** a surface preset for this spec, or null: its id, a preset object (surface: true), or words that a surface preset answers better than a classic one (only when the kit can be made) */
  function surfaceSpec(spec, overrides = {}) {
    if (spec && typeof spec === 'object' && spec.surface) return { preset: spec, overrides };
    if (typeof spec !== 'string') return null;
    const p = surfaceById[spec] ?? surfaceById[spec.toLowerCase().replace(/[^a-z0-9]+/g, '-')];
    if (p) return { preset: p, overrides };
    if (!renderer || byId[spec] || byId[spec.toLowerCase().replace(/[^a-z0-9]+/g, '-')]) return null;
    const s = surfaceFromWords(spec), c = materialFromWords(spec).best;
    return s && (!c || s.score > c.score) ? { preset: s.preset, overrides: { ...s.overrides, ...overrides }, words: s } : null;
  }
  /* a wall preset as our detail stone: its tint colours the two stones, age and wet go across, moss and streaks are less care (cached per preset and overrides) */
  const walls = new Map(), WALL_C = [[0.36, 0.33, 0.28], [0.2, 0.19, 0.17]];
  const wallOpts = (q) => { const t = q.tint ? tintOf(q.tint) : [1, 1, 1]; return { c1: WALL_C[0].map((v, i) => v * t[i]), c2: WALL_C[1].map((v, i) => v * t[i]), age: q.age ?? 0.5, wet: q.wet ?? 0.2, care: Math.max(0, 0.6 - 0.6 * (q.moss ?? 0) - 0.25 * (q.streaks ?? 0) - 0.2 * (q.wear ?? 0)) }; };
  function wallMaterial(p, own = {}) {
    const key = p.id + '|' + JSON.stringify(own); if (walls.has(key)) return walls.get(key);
    const m = detailStone({ THREE, TSL }, { kind: 'coursed-rubble', ...wallOpts({ ...p.params, ...own }) }); m.name = 'surface-' + p.id; m.userData.surfacePreset = p.id; m.userData.surfaceClass = 'wall'; m.userData.surfaceParams = { ...p.params, ...own };
    walls.set(key, m); return m;
  }
  const split = (o = {}) => { const own = {}, obj = {}; for (const [k, v] of Object.entries(o)) (OBJECT_KEYS.has(k) ? obj : own)[k] = v; return { own, obj }; };

  const lin = (hex) => { tmpColor.set(hex); return [tmpColor.r, tmpColor.g, tmpColor.b]; };
  /** a preset (id, object or words) with the overrides on top, as a full set of dials in the units the shader reads */
  function resolve(spec, overrides = {}) {
    let p = typeof spec === 'string' ? (byId[spec] ?? byId[spec.toLowerCase().replace(/[^a-z0-9]+/g, '-')] ?? null) : spec;
    let ov = overrides, words = null;
    if (!p && typeof spec === 'string') { words = materialFromWords(spec); if (!words.best) throw new Error('no material for "' + spec + '"'); p = words.best.preset; ov = { ...words.best.overrides, ...overrides }; }
    const q = { ...DIAL_DEFAULTS, ...p, ...ov }, metal = (q.cls ?? p.cls) === 'metal';
    const glass = (q.cls ?? p.cls) === 'glass';      // glass is allowed to be colourless
    for (const k of ['color', 'color2', 'color3']) q[k] = glass && k === 'color' ? safeColour(q[k], '#ffffff', true) : safeColour(q[k], p[k] ?? DIAL_DEFAULTS[k], metal && k === 'color');
    q.sheenColor = safeColour(q.sheenColor, DIAL_DEFAULTS.sheenColor); q.attColor = safeColour(q.attColor, DIAL_DEFAULTS.attColor, true);
    q.rough = num(q.rough, 0.01, 1, p.rough); if (q.rough2 != null) q.rough2 = num(q.rough2, 0.01, 1, q.rough); q.scale = num(q.scale, 0.1, 8, 1); q.amount = num(q.amount, 0, 1, 1); q.bump = num(q.bump, 0, 5, 0); q.clearcoat = num(q.clearcoat, 0, 1, 0);
    const kind = typeof q.kind === 'string' ? (KIND[q.kind] ?? 0) : q.kind ?? 0;
    const dials = {
      color: lin(q.color), rough: q.rough, color2: lin(q.color2), rough2: q.rough2 ?? q.rough, color3: lin(q.color3), metal: q.cls === 'metal' ? (q.metal || 1) : q.metal,
      kind, scale: q.scale, amount: q.amount, bump: q.bump, axis: q.axis, plank: q.plank,
      clearcoat: q.clearcoat, ccRough: q.ccRough, sheen: q.sheen, sheenRough: q.sheenRough, sheenColor: lin(q.sheenColor), space: q.space,
      transmission: q.transmission, thickness: q.thickness, attDist: q.attDist, ior: q.ior, attColor: lin(q.attColor), emissive: q.emissive,
      seed: q.seed, rvar: q.rvar, specular: q.specular, mottle: q.mottle,
    };
    return { preset: { ...p, ...ov }, id: p.id, cls: q.cls ?? p.cls, dials, words };
  }

  function classMaterial(cls) {
    if (classes[cls]) return classes[cls];
    const t0 = performance.now(), m = buildClassMaterial(env, cls, { wear: wearHooks, probe: probeNode });
    built.push({ cls, buildMs: Math.round((performance.now() - t0) * 10) / 10 }); registerInstanceTwin(m, () => instanceClass(cls)); return (classes[cls] = m);
  }

  /** PER-INSTANCE CLASS (R9-6): the class's material that reads its dials from a preset table by attribute, so one InstancedMesh (or one merged mesh) of any number of presets draws on meshlets with ONE program.
   *  const c = lib.instanceClass('dielectric'); mesh.material = c.material; c.attach(mesh.geometry, count, (i) => ({ spec: 'oak', overrides: {...}, seed, age, oxidation, edgeWear, dirt }))
   *  rows are allocated by (preset, overrides) the first time they are used; setRow writes the table (uniforms), never a rebuild. */
  const instClasses = {};
  function instanceClass(cls) {
    if (instClasses[cls]) return instClasses[cls];
    const t0 = performance.now(), material = buildClassMaterial(env, cls, { wear: wearHooks, probe: probeNode, perInstance: true }), table = material.userData.lensTable, rows = new Map();
    built.push({ cls: cls + '-inst', buildMs: Math.round((performance.now() - t0) * 10) / 10 });
    const rowOf = (spec, overrides = {}) => {
      const r = resolve(spec, overrides); if (r.cls !== cls) throw new Error('"' + r.id + '" is a ' + r.cls + ' preset; this is the ' + cls + ' class');
      const key = r.id + '|' + JSON.stringify(overrides); let row = rows.get(key);
      if (row === undefined) { row = alloc(); if (row < 0) throw new Error('the ' + cls + ' preset table is full (' + table.rows + ' rows)'); rows.set(key, row); table.setRow(row, K.packDials(r.dials)); }
      return row;
    };
    /*
 * a row from a mesh's own packed dials (userData.lensMat.buf), shared by every mesh with the same dials and freed
 * when the last one lets go (a slider drag rewrites one row, never fills the table). The seed and the per-object Age and Wear ride in the instance attribute, so two chairs of one fabric share a row.
 */
    let top = 0; const freeRows = [], bufRows = new Map(), bufRefs = new Map(), rowBuf = new Float32Array(N_DIALS * 4);
    function alloc() { return freeRows.length ? freeRows.pop() : top < table.rows ? top++ : -1; }
    const instOf = (buf) => {
      const b = buf instanceof Float32Array ? buf : buf ? Float32Array.from(Object.values(buf)) : K.DEFAULT_BUF;
      rowBuf.fill(0); rowBuf.set(b.subarray(0, N_DIALS * 4)); const seed = rowBuf[SEED_AT], wa = b[WEAR_AT] ?? 0, wc = b[WEAR_AT + 1] ?? 0; rowBuf[SEED_AT] = 0; rowBuf.fill(0, DIAL.wearAge[0] * 4, DIAL.wearAge[0] * 4 + 4);
      let key = ''; for (let i = 0; i < rowBuf.length; i++) key += (Math.round(rowBuf[i] * 1e5) / 1e5) + ',';
      let row = bufRows.get(key);
      if (row === undefined) { row = alloc(); if (row < 0) return null; bufRows.set(key, row); bufRefs.set(row, { key, n: 0 }); table.setRow(row, rowBuf); }
      bufRefs.get(row).n++; return { row, inst: [row, seed, wa, wc] };
    };
    const dropRow = (row) => { const r = bufRefs.get(row); if (!r || --r.n > 0) return; bufRows.delete(r.key); bufRefs.delete(row); freeRows.push(row); };
    const attach = (geometry, count, fill, o = {}) => { const A = K.instanceAttributes(count, (i) => { const q = fill(i) ?? {}; return { ...q, row: q.row ?? rowOf(q.spec, q.overrides) }; }, o); for (const [k, a] of Object.entries(A)) geometry.setAttribute(k, a); return A; };
    return (instClasses[cls] = { cls, material, table, rowOf, attach, rows, instOf, dropRow, get rowsUsed() { return top - freeRows.length; } });
  }

  const lib = {
    instanceClass,
    presets: PRESETS, byId, classes: CLASSES, variant,
    resolve, classMaterial, K,
    /** a handle to put on a mesh: { material, cls, preset, dials, buf } */
    make(spec, overrides = {}, opts_ = {}) {
      const sp = surfaceSpec(spec, overrides);
      if (sp) {
        if (sp.preset.cls === 'wall') { const { own, obj } = split(sp.overrides); return { material: wallMaterial(sp.preset, own), cls: 'wall', id: sp.preset.id, preset: sp.preset, surface: true, objectParams: obj, words: sp.words ?? null }; }
        const kit = surfaceKit(); if (!kit) throw new Error('surface material "' + sp.preset.id + '" needs the renderer: createMaterialLibrary({ THREE, TSL, renderer }) or lib.setRenderer(renderer)');
        const { own, obj } = split(sp.overrides), mat = kit.make(sp.preset, { params: Object.keys(own).length ? own : undefined, heightAt: opts_.heightAt, key: opts_.key, perInstance: opts_.perInstance });
        return { material: mat, cls: sp.preset.cls, id: sp.preset.id, preset: sp.preset, surface: true, objectParams: obj, words: sp.words ?? null };
      }
      const r = resolve(spec, overrides), buf = K.packDials(r.dials);
      return { material: classMaterial(r.cls), cls: r.cls, id: r.id, preset: r.preset, dials: r.dials, buf, words: r.words };
    },
    /** dress a mesh, or every mesh under an object (filter(mesh) -> bool to skip some). opts_: { perMeshSeed, wear: [age, care] (this object's shift against the Age and Wear layer, -1..1), weather: { age, oxidation, edgeWear, dirt } (the Weathering block, 0..1) }. Returns the handles. */
    apply(root, spec, overrides = {}, filter = null, opts_ = {}) {
      const h = lib.make(spec, overrides, opts_), out = [];
      if (h.surface) {   /* a textured surface: its class's shader; each mesh keeps its own attributes (and its own seed, so two walls are two walls) */
        const put = (m) => { if (!m.isMesh || (filter && !filter(m))) return; m.material = h.material; const params = { ...(opts_.perMeshSeed === false ? {} : { seed: (hash(m.uuid) % 997) / 997 }), ...h.objectParams }; skit?.setKnobs(m, params); const lm = { id: h.id, cls: h.cls, surface: true, params }; m.userData.lensMat = lm; out.push(lm); };
        if (root.isMesh) put(root); else root.traverse(put);
        return out;
      }      // userData.lensMat is plain data only (no material in it): three clones userData through JSON when a mesh is cloned      // every mesh gets its own seed: two oak tables are two boards, and each ages with its own history (Age and Wear)
      const put = (m) => { if (!m.isMesh || (filter && !filter(m))) return; m.material = h.material; const lm = { id: h.id, cls: h.cls, preset: h.preset, dials: h.dials, words: h.words, buf: h.buf.slice(), seedOffset: opts_.perMeshSeed === false ? 0 : hash(m.uuid) % 997 }; lm.buf[SEED_AT] += lm.seedOffset; if (opts_.wear) { lm.buf[WEAR_AT] = +opts_.wear[0] || 0; lm.buf[WEAR_AT + 1] = +opts_.wear[1] || 0; } if (opts_.weather) putWeather(lm.buf, opts_.weather); m.userData.lensMat = lm; out.push(lm); };
      if (root.isMesh) put(root); else root.traverse(put);
      return out;
    },
    /** the Weathering block on a mesh or every mesh under an object: { age, oxidation, edgeWear, dirt } 0..1, uniforms only (no new program). Class materials (metal, dielectric, coated, cloth) take it; returns the number of meshes touched */
    weather(root, knobs = {}, filter = null) { let n = 0; const each = (m) => { const lm = m.userData?.lensMat; if (!m.isMesh || !lm?.buf || (filter && !filter(m))) return; putWeather(lm.buf, knobs); n++; }; if (root.isMesh) each(root); else root.traverse(each); return n; },
    /** change dials live: only uniforms change. `changes` use the preset's names (color: '#aabbcc', rough, scale, amount, bump, clearcoat ...). */
    set(root, changes) {
      const each = (m) => { const lm = m.userData.lensMat; if (!lm) return; if (lm.surface && lm.cls === 'wall') { const U = m.material.userData.detail?.uniforms, q = { ...m.material.userData.surfaceParams, ...changes }, o = wallOpts(q); if (U) { U.age.value = o.age; U.wet.value = o.wet; U.care.value = o.care; U.c1.value.setRGB(...o.c1); U.c2.value.setRGB(...o.c2); } m.material.userData.surfaceParams = q; lm.params = { ...lm.params, ...changes }; return; }
        if (lm.surface) { const { own, obj } = split(changes); skit?.setKnobs(m, obj); skit?.setKnobs(m.material, own); lm.params = { ...lm.params, ...obj }; return; } lm.preset = { ...lm.preset, ...changes }; const r = resolve(lm.preset); lm.dials = r.dials; K.packDials(r.dials, lm.buf); lm.buf[SEED_AT] += lm.seedOffset ?? 0; };
      if (root.isMesh) each(root); else root.traverse(each);
    },
    /** two material blocks blended on a mesh or every mesh under an object (blocks.js: spec { a, b, by: { height, slope, curvature, occlusion, noise, influence }, coverage, ... },
     *  inputs: TSL nodes for the sources the caller knows, such as { occlusion: attribute('ao') }). One material per call, one pipeline for all: returns { material, set(spec) -> { rebuild } } */
    async blend(root, spec = {}, inputs = {}, filter = null) {
      const { createBlendMaterial } = await import('./blocks-tsl.js'), meshes = [];
      let material = createBlendMaterial(env, spec, inputs), utility = null, uVals = {};
      const util = async () => { if (!inputs.utility) return; const { utilityLayer } = await import('./utility-nodes.js'); utility = utilityLayer(env, material, inputs.utility === true ? {} : inputs.utility); utility.set(uVals); };
      await util();
      const tag = (m) => { m.material = material; m.userData.lensMat = { id: 'blend', cls: 'blend', blend: { a: material.userData.blend.spec.A.id, b: material.userData.blend.spec.B.id } }; };
      const put = (m) => { if (!m.isMesh || (filter && !filter(m))) return; meshes.push(m); tag(m); };
      if (root?.isMesh) put(root); else root?.traverse?.(put);
      return {
        get material() { return material; }, meshes, get spec() { return material.userData.blend.spec; },
        utility: { set: (v = {}) => { uVals = { ...uVals, ...v }; return utility ? utility.set(v) : { rebuild: false }; }, get U() { return utility?.U ?? null; } },
        /** uniforms only, unless the influence member changes: then one new material, the same pipeline shape (returns { rebuild }) */
        set(next = {}) {
          const r = material.userData.blend.set(next);
          if (r.rebuild) { const old = material, sp = old.userData.blend.spec; material = createBlendMaterial(env, { a: sp.A, b: sp.B, ...sp.t, influence: sp.influence, ...next }, inputs); old.dispose?.(); util(); }
          meshes.forEach(tag); return r;
        },
      };
    },
    /* the six material balls and the effect filters) on a mesh or every mesh under an object; one material per call */
    async look(root, id, values = {}, filter = null) {
      const { createLook } = await import('./looks-tsl.js'), meshes = [];
      let h = createLook(env, id, values);
      const tag = (m) => { m.material = h.material; m.userData.lensMat = { id: 'look-' + h.id, cls: 'look', look: h.id }; };
      const put = (m) => { if (!m.isMesh || (filter && !filter(m))) return; meshes.push(m); tag(m); };
      if (root?.isMesh) put(root); else root?.traverse?.(put);
      return {
        get material() { return h.material; }, get id() { return h.id; }, get U() { return h.U; }, meshes,
        set: (v) => h.set(v),
        /** another look: same type -> uniforms only; another type -> a new material on the same meshes ({ rebuild: true }) */
        setLook(next, v = {}) { const r = h.setLook(next, v); if (r.rebuild) { const old = h.material; h = createLook(env, next, v); old.dispose?.(); } meshes.forEach(tag); return r; },
      };
    },
    /** words -> the best presets for each thing named (see words.js) */
    fromWords: materialFromWords, find: findMaterials,
    /** a reflection probe: every class reflects the room it captured (call before the first render, or it rebuilds the classes on next use) */
    setProbe(probe) {
      probeNode = probe?.envNode ?? null; for (const m of Object.values(classes)) { m.envNode = probeNode; m.needsUpdate = true; }
    },
    /** the Age & Wear layer: its hooks go into every class, so a lived-in table and a ruined wall use the same dials (age, care) */
    setWear(wear) {
      wearHooks = toHooks(wear); for (const [cls, m] of Object.entries(classes)) { const n = buildClassMaterial(env, cls, { wear: wearHooks, probe: probeNode }); for (const k of ['colorNode', 'roughnessNode', 'metalnessNode', 'normalNode', 'emissiveNode']) m[k] = n[k]; m.needsUpdate = true; }
    },
    get built() { return built; },
    /** the textured surface kit (surface-kit.js), made on first use; null without a renderer */
    get surface() { return surfaceKit(); },
    /** give the library the renderer the surface classes bake their textures with */
    setRenderer(r) { renderer = r ?? null; return lib; },
    /** resolves once the surface textures are baked (at once when no surface class is in use) */
    surfaceReady() { surfaceKit(); return skitReady ?? Promise.resolve(null); },
    /** once a frame: the leaves' wind clock and the followed weather */
    update(dt, o = {}) { skit?.update(dt, o); },
    /** words -> the best surface preset with its knobs ("a wet mossy stone wall"), or null */
    surfaceFromWords, findSurface: findSurfaceMaterials,
    /** the shader of each class is built on first use; call this to build them all up front (returns ms) */
    prepare(list = CLASSES) { const t0 = performance.now(); for (const c of list) classMaterial(c); return Math.round(performance.now() - t0); },
    dispose() { for (const m of Object.values(classes)) m.dispose?.(); },
  };
  return lib;
}
