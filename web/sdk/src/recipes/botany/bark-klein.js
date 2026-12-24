// botany (materials.js bark and its kit), grove (trees.js lit and solid bark). ONE texture array, ONE sampler: a slice per bark kind (the botany BARKS id, bark.js), each texel = the kind's detail RATIO in RGB and the height in A. Library: The switch and the Bark detail slider are two shared uniforms, no recompile. The bark kind is data the vertex already carries: botany's V.kind (a bark row id) and, in the grove's solid (meshlet) bark, the high part of the plates attribute (sbB.y = plates + 4 x slice): r187's meshlet batches update no per-object uniforms, so the kind is an attribute, never a uniform. The array is created at its FULL size at once and filled in place.
import { lazyTexture, pushBands, mipDown, mipCount, gpuOf } from '../../lens/paint/upload-pace.js';
import { presetLayers, layerUniforms } from '../../shading/detail-layers.js';
import { closeUniforms } from '../../shading/close-detail.js'; import { viewUniforms } from '../../shading/view-light.js'; import { newLook } from '../../shading/look-rounds.js';
export const BARK_SLICES = 32;          // slices in the array
export const BARK_PX = 512;             // texels a side
export const RATIO_MAX = 2.5;           // the stored ratio is byte / 255 x RATIO_MAX (1 = 102)
export const NEUTRAL = [102, 102, 102, 0];   // a real set stores 1 + height x 254
/** the grove species id -> the botany bark kind its trunk takes (the species table's own bark.kind where the grove species has a botany twin) */
export const GROVE_BARK = { spruce2: 'pine', oak2: 'fissured', field2: 'fissured', pine2: 'pine', aleppo: 'pine', oak: 'fissured', field: 'fissured', alder: 'fissured', maple: 'smooth', beech: 'beech', ash: 'ash', cypress: 'twig', pine: 'pine', stonepine: 'pine', olive: 'olive', hazel: 'hawthorn', hawthorn: 'hawthorn', box: 'twig',
  /* the jungle members (grove jungle-species, canopy-trees, canopy-b4, understorey-b3, climbers) */
  kapok: 'jbuttress', dipterocarp: 'jbuttress', samauma: 'jbuttress', hardwood: 'jbuttress', tualang: 'jbuttress', brazilnut: 'jbuttress', copaia: 'jbuttress',
  fig: 'jfig', banyan: 'jfig', piper: 'jmoss', psychotria: 'jmoss', seedlings: 'jmoss', dieffenbachia: 'jmoss', costus: 'jmoss',
  rattan: 'jpalmfibre', acai: 'jpalmfibre', buriti: 'jpalmfibre', inaja: 'jpalmfibre', bactris: 'jpalmfibre', coconut: 'jpalmfibre', oilpalm: 'jpalmfibre', stiltpalm: 'jpalmfibre', fanpalm: 'jpalmfibre', cycad: 'jpalmfibre',
  liana: 'jliana', jadevine: 'jliana', passion: 'jliana', hoya: 'jliana', aroid: 'jliana', treefern: 'jtreefern', durian: 'jfruit', mango: 'jfruit', tonka: 'jfruit', breadfruit: 'jfruit', limbkit: 'jepiphyte', rootcurtain: 'jepiphyte' };
/** metres one tile covers on a trunk, per bark kind (botany and the grove both sample in metres of the plant's own space) */
export const TILE_M = { fissured: 0.7, smooth: 0.5, plane: 0.7, birch: 0.5, palm: 0.6, palmfan: 0.5, eucalypt: 0.7, pine: 0.8, olive: 0.55, cherry: 0.45, willow: 0.6, citrus: 0.45, twig: 0.4, dead: 0.6, beech: 0.55, ash: 0.6, hawthorn: 0.5, jbuttress: 0.6, jfig: 0.7, jmoss: 0.5, jpalmfibre: 0.5, jliana: 0.4, jtreefern: 0.4, jfruit: 0.55, jepiphyte: 0.5 };

/* the detail stack's three shared knobs (grove trees.js kleinAt), the Env Bark row's Crevices, Cracks and Grain */
export const DETAIL_KEYS = ['crevice', 'crack', 'grain', 'deep', 'mossy', 'tintVar', 'large', 'depth', 'rdebug'], DETAIL_DEF = { crevice: 0.6, crack: 0.5, grain: 0.6, deep: 0.6, mossy: 0.4, tintVar: 0.6, large: 0.6, depth: 0, rdebug: 0 };
/*
 * the ProcThreeTree bark techniques made ours, each a shared uniform
 * like the knobs above, each 0 = the bark as it was: join (a limb's bark flows from its parent's near the junction), young (thin wood gets a smoother skin)
 */
export const PORT_KEYS = ['join', 'young', 'parallax', 'scales', 'weather', 'lichen', 'juvenile', 'own'], PORT_DEF = { own: 1 /* the barks at real sizes, saved scenes too (bark.js REAL_BARKS) */, join: 0, young: 0, parallax: 0, scales: 0, weather: 0, lichen: 0, juvenile: 0 };   /* parallax: Carved depth, the near bark's relief marched (grove trees.js barkPom) */
DETAIL_KEYS.push(...PORT_KEYS); Object.assign(DETAIL_DEF, PORT_DEF);
/*
 * THE BARK UP CLOSE. fine: the shared close detail under every bark shader (the kit's, the grove's two, the far meshlet bark): bark's own crease noise, three
 * times longer up the trunk, the largest feature fineSize cm; it draws only within about 10 m of the eye. rimBark: a rim in the bark's own colour (shading/view-light.js). On by default; a saved
 * scene that sets a slider keeps it, and Camera > Close detail > Before is every bark as it was
 */
export const FINE_KEYS = ['fine', 'fineRelief', 'fineSize', 'rimBark'], FINE_DEF = { fine: 1, fineRelief: 0.22, fineSize: 6, rimBark: 0.25 }, BARK_CLOSE = { closeKind: 'crease', closeCrease: 0.42 }, BARK_STRETCH = 2.6;
DETAIL_KEYS.push(...FINE_KEYS); Object.assign(DETAIL_DEF, FINE_DEF);
const fineKnobs = (v) => ({ closeDetail: +(v.fine ?? FINE_DEF.fine), closeRelief: +(v.fineRelief ?? FINE_DEF.fineRelief), closeSize: +(v.fineSize ?? FINE_DEF.fineSize) }), rimKnobs = (v) => ({ viewRim: +(v.rimBark ?? FINE_DEF.rimBark) });
/* the Env Bark row's key (build-env-data.js BARK_KNOBS, saved in scene.json env.tweaks.bark) of each shared knob: */
export const ENV_KEY = { crevice: 'barkCrevice', crack: 'barkCrack', grain: 'barkGrain', deep: 'barkDeep', mossy: 'barkMoss', tintVar: 'barkTintVar', large: 'barkLarge', depth: 'barkDepth', join: 'barkJoin', young: 'barkYoung', parallax: 'barkParallax', scales: 'barkScales', weather: 'barkWeather', lichen: 'barkLichen', juvenile: 'barkJuvenile', own: 'barkOwn', fine: 'barkFine', fineRelief: 'barkFineRelief', fineSize: 'barkFineSize', rimBark: 'barkRim' };
/* the bark row's presets (Env, Bark keys): */
export const BARK_PRESETS = { 'samg-bark': { name: 'SamG bark', words: 'the ProcThreeTree bark: junctions, young skin, carved depth, scales, weathering and lichen', keys: { barkJoin: 1, barkYoung: 0.6, barkParallax: 1, barkScales: 0.5, barkWeather: 0.5, barkLichen: 0.3, barkJuvenile: 0, barkOwn: 1 } } };
/*
 * the bark's Scales, Weathering and Lichen sliders are the amounts of the SamG bark stack's scales, weather and crust layers
 * (detail-layers.js DETAIL_PRESETS['samg-bark']); 0 on a slider is that layer off, all three 0 is the bark as it was
 */
export const BARK_ENGINE = { scales: 'scales', weather: 'weather', lichen: 'crust' };
export function barkEngineLayers(v = {}) { const P = presetLayers('samg-bark'); return Object.entries(BARK_ENGINE).map(([k, kind]) => ({ ...P.find((L) => L.kind === kind), amount: Math.max(0, Math.min(2, +v[k] || 0)) })); }
/** a barkPatch (the row's values) as set()'s argument: { on, detail, crevice, ... } */
export const fromPatch = (P = {}) => ({ on: P.barkKlein > 0.5, detail: P.barkDetail, ...Object.fromEntries(Object.entries(ENV_KEY).map(([k, e]) => [k, P[e]])) });   /* rdebug 1: the bark draws its relief height as grey (grove: the kind's ridge hs; botany: h), to see which shader draws a trunk and whether its relief varies */
/*
 * BARK DEPTH (the Env Bark row's slider; 0 = the look before it, so every saved tree keeps its look). Each bark kind's own relief as data: one
 * Worley network in the tree's metres (cells a metre across and along the trunk), the crack width (wide = rounded oak furrows between ridges, narrow = flat pine plates split by thin cracks), the share of
 * horizontal peeling bands (birch, cherry) and the relief in metres at depth 1 on a trunk. Kinds not listed take a row from their bark table numbers (barkRelief).
 */
export const RELIEF = { fissured: [16, 2.6, 0.28, 0, 0.03], willow: [15, 2.4, 0.26, 0, 0.028], hawthorn: [13, 3, 0.22, 0, 0.022], olive: [11, 3.4, 0.2, 0, 0.024], ash: [14, 6, 0.12, 0, 0.016],
  pine: [6.5, 3.2, 0.06, 0, 0.026], plane: [4, 3, 0.05, 0, 0.008], eucalypt: [4, 2, 0.05, 0, 0.008], birch: [9, 7, 0.08, 0.85, 0.01], cherry: [8, 8, 0.1, 0.7, 0.006], beech: [6, 5, 0.18, 0, 0.004],
  smooth: [7, 4, 0.2, 0, 0.006], dead: [18, 2.5, 0.22, 0, 0.02], palm: [6, 6, 0.15, 0, 0.012], palmfan: [6, 6, 0.15, 0, 0.008] };
/** the relief row of a bark table row b (bark.js BARKS): [cells across, cells along (a metre), crack width, band share, metres at depth 1] */
export const barkRelief = (b) => RELIEF[b.name] ?? [Math.max(3, b.ridgeFreq * 1.6), Math.max(1.5, b.ridgeFreq * 1.6 * Math.min(1, b.stretch * 2.5)), b.crack > 0.5 ? 0.07 : 0.2, b.lenticel * 0.6, 0.004 + b.ridgeDepth * 0.03];
/* the proof's "before" WGSL size and compile time, and a way back) */
export const KLEIN_NODES = !/[?&]barkklein=off/.test(globalThis.location?.search ?? '');
/*
 * ONE registry per page, not per module instance. The page reaches this file by more than one URL (/sdk/src/... and the web/ copies), each its own module with its own
 * WeakMap, so the Bark switch could set uniforms no shader read. The registry lives on globalThis and set() flips every state at once
 */
const REG = (globalThis[Symbol.for('lens.barkKlein')] ??= { map: new WeakMap(), all: new Set() }), STATE = REG.map;
/** the shared state for one THREE: { on, detail (uniforms), tex, ready (promise), ensure(base) } */
export function barkKlein(THREE, TSL) {
  let S = STATE.get(THREE); if (S) return S;
  const { uniform } = TSL, data = new Uint8Array(BARK_PX * BARK_PX * 4 * BARK_SLICES);
  for (let i = 0; i < data.length; i += 4) { data[i] = NEUTRAL[0]; data[i + 1] = NEUTRAL[1]; data[i + 2] = NEUTRAL[2]; data[i + 3] = NEUTRAL[3]; }
  const tex = new THREE.DataArrayTexture(data, BARK_PX, BARK_PX, BARK_SLICES);
  tex.format = THREE.RGBAFormat; tex.type = THREE.UnsignedByteType; tex.colorSpace = THREE.NoColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = true; tex.anisotropy = 8; tex.needsUpdate = true;
  /*
 * arm A18: this array's first upload was the open's texture burst, 32 MB in one second, each of three's 32
 * on a page with the one upload pacer the array is allocated EMPTY (lazyTexture, mips made on the CPU) and its slices go up ONE AT A TIME, each with
 * its mip chain, on the pacer's rate lane (upload-pace.js RATE_BYTES_S); a slice is sent again only when its texels change (a set loaded into it). A pacer that fails a slice: three uploads the whole
 * array once, as before. No pacer (another page): as before. S.up { paced, slices, fails }
 */
  const SL = BARK_PX * BARK_PX * 4, paced = !!(globalThis.BUILD?.renderer ?? globalThis.lensHost?.renderer), up = { paced, slices: 0, fails: 0, queue: [], busy: false };
  if (paced) { tex.mipmapsAutoUpdate = false; lazyTexture(tex); tex.addEventListener?.('dispose', () => { up.dead = true; }); }
  /*
 * three makes the array on the card
 * on the card) for that first draw: the burst A18 removed. A slice now goes up only once the array lives on the card (looked at every second, nothing queued in the pacer meanwhile); up.waitCard counts the looks (gb-stall-6 below: the fallback)
 */
  /*
 * A SLICE THAT IS LATE IS ASKED AGAIN, NEVER SENT WHOLE. Each slice goes up as its mip levels in
 * paced bands (pushBands, the reason of a failure kept): late (deadline, expired, refused, rejected, not on the card) puts it back in the queue after a rest that doubles (2 s to 60 s); only a write that
 * threw or failed validation sends THAT ONE LAYER by three (level 0, addLayerUpdate; counted up.threeLayers), never the whole array; a disposed array ends the drain. The look for the array on the card
 * backs off (1 s to 8 s) and stops when nothing is queued
 */
  const pushSlice = async (sl) => { const whys = []; let a = data.subarray(sl * SL, (sl + 1) * SL), sz = BARK_PX; const jobs = [];
    for (let m = 0; m < mipCount(BARK_PX) && sz >= 1; m++) { const arr = a, s = sz, rb = s * 4, lv = m;
      jobs.push(pushBands(tex, 'bark' + sl + 'm' + lv, { rate: true, rows: s, rowBytes: rb, onFail: (w) => whys.push(String(w ?? '')), write: (dev, gt, y0, y1) => dev.queue.writeTexture({ texture: gt, mipLevel: lv, origin: { x: 0, y: y0, z: sl } }, arr.subarray(y0 * rb, y1 * rb), { bytesPerRow: rb, rowsPerImage: y1 - y0 }, { width: s, height: y1 - y0, depthOrArrayLayers: 1 }) }));
      if (s > 1) { await new Promise((r) => setTimeout(r, 0)); a = mipDown(a, s, false); } sz = s >> 1; }
    const ok = (await Promise.all(jobs)).every(Boolean); return { ok, whys }; };
  const later = (f, ms) => { const t = setTimeout(f, ms); t?.unref?.(); };
  const drain = async () => { if (up.busy || up.dead) return; up.busy = true; let wait = 0;
    try { while (up.queue.length && up.paced && !up.dead) {
      if (!gpuOf(tex)) { up.waitCard = (up.waitCard ?? 0) + 1; up.lookMs = Math.min(8000, (up.lookMs || 500) * 2); wait = up.lookMs; break; }
      up.lookMs = 0; const sl = up.queue.shift(), r = await pushSlice(sl);
      if (r.ok) { up.slices++; up.restMs = 0; continue; }
      if (r.whys.some((w) => /^cancelled: the texture was disposed/.test(w))) { up.dead = true; break; }
      if (r.whys.length && r.whys.every((w) => /^(threw|validation)/.test(w))) { up.fails++; up.threeLayers = (up.threeLayers ?? 0) + 1; tex.source.dataReady = true; tex.addLayerUpdate?.(sl); tex.needsUpdate = true; continue; }
      up.late = (up.late ?? 0) + 1; up.lastWhy = r.whys[0] ?? null; if (!up.queue.includes(sl)) up.queue.push(sl); up.restMs = Math.min(60000, Math.max(2000, (up.restMs ?? 0) * 2)); wait = up.restMs; break; } }
    finally { up.busy = false; } if (wait && up.queue.length && !up.dead) later(drain, wait); };
  const sendSlices = (list) => { if (!up.paced) { tex.needsUpdate = true; return; } for (const sl of list) if (!up.queue.includes(sl)) up.queue.push(sl); drain(); };
  if (paced) sendSlices(Array.from({ length: BARK_SLICES }, (_, k) => k));
  S = { up, on: uniform(0), detail: uniform(1), ...Object.fromEntries(DETAIL_KEYS.map((k) => [k, uniform(DETAIL_DEF[k])])), tex, loaded: null, stats: { kinds: 0, ms: 0, errors: [] } };
  S.sendSlices = sendSlices;   /* gb-stall-6: slices sent again (a set loaded into them; the drain's test) */
  S.close = closeUniforms(TSL, fineKnobs({}), BARK_CLOSE); S.view = viewUniforms(TSL, rimKnobs({}), { viewFilm: 0.25, viewRimWidth: 3.5 }); if (!newLook('bark')) S.close.U.off = S.view.U.off = true;   /* the bark up close, one set for every bark shader */
  S.layers = layerUniforms(TSL, THREE, barkEngineLayers(DETAIL_DEF));   /* the bark's layers on the one surface engine (trees.js kleinAt) */
  /*
 * R6: the bark shaders compile the layers only while Scales, Weathering or Lichen is above 0 (layersHas, read when a shader is built); the change re-keys every registered
 * bark material once (rekeys: trees.js rekeyOn rebuilds its nodes, needsUpdate; the new pipeline goes through nostall like any re-key), later moves are uniforms
 */
  S.layersHas = false; S.rekeys = new Set();
  /* the barks at real sizes the same way: */
  const ownUp = () => S.own.value > 0 && !(S.on.value > 0.5); S.ownHas = ownUp();
  const rekey = (list) => { if (!list.length) return; const W = globalThis[Symbol.for('lens.layerWarm')]; if (typeof W === 'function') W(list); else for (const f of list) f(); };
  S.ensure = (base = '/library/texture-sets-bark', ids = null) => (S.loaded ??= (async () => {
    const t0 = performance.now(), idx = await (await fetch(base + '/index.json')).json(), canvas = (globalThis.OffscreenCanvas ? new OffscreenCanvas(BARK_PX, BARK_PX) : Object.assign(document.createElement('canvas'), { width: BARK_PX, height: BARK_PX })), g = canvas.getContext('2d', { willReadFrequently: true });
    const px = async (u) => { const bm = await createImageBitmap(await (await fetch(u)).blob()); g.clearRect(0, 0, BARK_PX, BARK_PX); g.drawImage(bm, 0, 0, BARK_PX, BARK_PX); return g.getImageData(0, 0, BARK_PX, BARK_PX).data; };
    for (const [name, s] of Object.entries(idx.sets ?? {})) {
      if (s.status !== 'accepted' || s.slice == null || s.slice >= BARK_SLICES || (ids && !ids.includes(name))) continue;
      try { const a = await px(`${base}/${name}/albedo.webp`), h = await px(`${base}/${name}/height.webp`), o = s.slice * BARK_PX * BARK_PX * 4;
        for (let i = 0, n = BARK_PX * BARK_PX; i < n; i++) { data[o + i * 4] = a[i * 4]; data[o + i * 4 + 1] = a[i * 4 + 1]; data[o + i * 4 + 2] = a[i * 4 + 2]; data[o + i * 4 + 3] = 1 + Math.round(h[i * 4] * 254 / 255); }
        S.stats.kinds++; (S.loadedSlices ??= []).push(s.slice); } catch (e) { S.stats.errors.push(name + ': ' + (e?.message ?? e)); }
    }
    sendSlices(S.loadedSlices ?? []); S.stats.ms = Math.round(performance.now() - t0); return S.stats;
  })());
  /** the switch and the slider: the page's one way to flip it (loads the sets on first use) */
  S.setOne = ({ on, detail, base, ...o } = {}) => { if (detail != null) S.detail.value = detail; if (on != null) { S.on.value = on ? 1 : 0; for (const k of ['fine', 'rimBark']) if (o[k] == null) S[k].value = on ? 0 : FINE_DEF[k]; } for (const k of DETAIL_KEYS) if (o[k] != null && Number.isFinite(+o[k])) S[k].value = +o[k]; { const v = Object.fromEntries(FINE_KEYS.map((k) => [k, S[k].value])); S.close.set(fineKnobs(v)); S.view.set(rimKnobs(v)); } S.layers.set(barkEngineLayers({ scales: S.scales.value, weather: S.weather.value, lichen: S.lichen.value })); { const has = S.scales.value > 0 || S.weather.value > 0 || S.lichen.value > 0, own = ownUp(); if (has !== S.layersHas || own !== S.ownHas) { S.layersHas = has; S.ownHas = own; rekey([...S.rekeys]); } } if (on != null) { S.on.value = on ? 1 : 0; if (on) return S.ensure(base); } return Promise.resolve(S.stats); };   /* a page with a warm (shading/layer-warm.js, the library playground) compiles the new bark off the frame first, the old one drawn meanwhile */
  /* the Env Bark row sets with scene: true and is remembered; a tree's own control is Scene (follow(): the remembered */
  S.set = (o = {}) => { if (o.scene) REG.scene = { ...REG.scene, ...Object.fromEntries(Object.entries(o).filter(([k, v]) => v != null && k !== 'scene')) }; return Promise.all([...REG.all].map((x) => x.setOne(o))).then(() => { const k = [S.on, S.detail, ...DETAIL_KEYS.map((d) => S[d])].map((u) => u.value).join('|'); if (REG.last !== undefined && REG.last !== k) for (const f of REG.subs ?? []) f(); REG.last = k; return S.stats; }); };
  S.follow = () => S.set(REG.scene ?? { on: false, detail: 1 });
  /** subs: called once the switch or the detail really changed and the sets are in (the grove re-bakes its far cards, which carry the bark's shade) */
  S.subs = (REG.subs ??= new Set());
  const first = [...REG.all][0]; if (first) { for (const k of ['on', 'detail', ...DETAIL_KEYS]) S[k].value = first[k].value; { const v = Object.fromEntries(FINE_KEYS.map((k) => [k, S[k].value])); S.close.set(fineKnobs(v)); S.view.set(rimKnobs(v)); } S.ownHas = ownUp(); if (first.on.value > 0.5) S.ensure(); }
  STATE.set(THREE, S); REG.all.add(S); return S;
}

/** the TSL side: sample a slice by uv (the grove's bark uv) or tri-planar by position and normal (botany's solid bark). Returns vec4(ratio rgb, height). `kind` is a float node (the slice). */
/*
 * THE one registration of a bark material that draws the surface layers (the grove's trees.js and the botany kit's materials.js, index.js): when layersHas flips its nodes
 * are built again by setup(M) and it re-keys once. f.mat and f.setup let a page's warm (shading/layer-warm.js rekeyWarm) compile a twin first, so the frame never compiles
 */
export function rekeyOn(K, mat, setup) { const f = () => { setup(mat); mat.needsUpdate = true; }; f.mat = mat; f.setup = setup; K.rekeys?.add(f); mat.addEventListener('dispose', () => K.rekeys?.delete(f)); return f; }
export function barkKleinNodes(THREE, TSL) {
  const K = barkKlein(THREE, TSL), { texture, float, vec2, vec3, vec4, abs, pow, max, clamp } = TSL;
  const fetch = (uv, kind) => { const t = texture(K.tex, uv).depth(clamp(kind, 0, BARK_SLICES - 1)); return vec4(t.rgb.mul(RATIO_MAX), t.a); };
  const done = (v) => ({ ratio: v.rgb, height: clamp(v.a.sub(1 / 255).div(254 / 255), 0, 1), has: TSL.step(0.001, v.a) });   /* has: 1 where the kind has a set, 0 on the neutral slices */
  const uvSample = (uv, kind) => done(fetch(uv, kind));
  /*
 * HEX TILING (Mikkelsen 2022, as the land's surface-kit stochasticTile): three taps on a
 * skewed triangle grid of about 0.6 tiles, each at its own random offset (no rotation: the bark's furrows keep their direction), blended by the barycentric weights^5 and the tap's brightness, with the
 * sampler's true gradients. hex = true on the two side projections of triSample (the trunk's), the top one plain
 */
  const { floor, fract, sin, dot, step, mix, dFdx, dFdy } = TSL;
  const h2 = (v) => fract(sin(vec2(dot(v, vec2(127.1, 311.7)), dot(v, vec2(269.5, 183.3)))).mul(43758.5453));
  const fetchG = (uv, kind, dx, dy) => { const t = texture(K.tex, uv).depth(clamp(kind, 0, BARK_SLICES - 1)).grad(dx, dy); return vec4(t.rgb.mul(RATIO_MAX), t.a); };
  const hexFetch = (uv, kind) => {
    const dx = dFdx(uv), dy = dFdy(uv), q = uv.mul(1.7), sk = vec2(q.x.sub(q.y.mul(0.57735027)), q.y.mul(1.15470054)), b = floor(sk), f = fract(sk), z = float(1).sub(f.x).sub(f.y), up = step(0, z);
    const w = mix(vec3(z.negate(), float(1).sub(f.y), float(1).sub(f.x)), vec3(z, f.y, f.x), up);
    const v1 = b.add(mix(vec2(1, 1), vec2(0, 0), up)), v2 = b.add(mix(vec2(1, 0), vec2(0, 1), up)), v3 = b.add(mix(vec2(0, 1), vec2(1, 0), up));
    const t = [v1, v2, v3].map((v) => fetchG(uv.add(h2(v)), kind, dx, dy).toVar()), ww = [w.x, w.y, w.z].map((x, i) => pow(x, float(5)).mul(t[i].r.add(t[i].g).add(0.6)));
    const s = ww[0].add(ww[1]).add(ww[2]).add(1e-6); return t[0].mul(ww[0]).add(t[1].mul(ww[1])).add(t[2].mul(ww[2])).div(s);
  };
  const triSample = (p, n, kind, hex = false) => {
    const w = pow(abs(n), vec3(4)), ws = w.div(max(w.x.add(w.y).add(w.z), 1e-4)), side = hex ? hexFetch : fetch;
    return done(side(vec2(p.z, p.y), kind).mul(ws.x).add(fetch(vec2(p.x, p.z), kind).mul(ws.y)).add(side(vec2(p.x, p.y), kind).mul(ws.z)));
  };
  return { K, uvSample, triSample };
}

