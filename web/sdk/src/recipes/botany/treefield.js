// the web copies re-synced from this file after the held Hive panel merge was reverted A field of trees with level of detail: near (< tier.near m, at most tier.nearMax trees) the full geometry of the tree's model, instanced: bark tubes + leaf cards, wind, colliders, seasons mid impostors baked from the same model at load: 8 views of every model in one sheet (one render target), a billboard that turns to the camera and blends the two nearest views; lit with the real lights through a spherical normal, wind shear at the top; cross-faded into the near geometry with a dither (no pop) far the same impostor draw call, view blending switched off and fewer samples, up to `far` m: ALL trees beyond the near ring are one instanced draw (merged billboards) plus a soft contact shadow per tree (one instanced draw). Draw calls: 2 per near model in use + 1 impostor + 1 shadow, whatever the number of trees.
import { revOf } from '../../speed/depth-mode.js';
import { hashSeed } from './math.js';
import { instancedGeometry, writeInstances } from './geometry.js';
import { variantTree, validateTree, oursWanted } from './params.js';
import { SPECIES } from './species.js';
import { groveNameOf } from './forms.js';   /* a tree's second form may draw on the grove engine where its first does not */
import { createGroveField } from './grove/index.js';
import { queueRows } from './grove/trees.js';
import { tileWipe } from '../../speed/tile-wipe.js';
import { missedDraws } from '../../speed/really-drawn.js';
import { resolveForestColours, groundPalette } from './forest-colours.js';
import { createAttributes, boundsOf } from '../attributes.js';
import { meshletLive } from '../lod-solid.js';
import { tierValue } from '../../speed/tier-table.js';
import * as WW from './whole-woods.js';
import { joinFits, nearestTurn } from '../whole-join.js';   /* the one join rule of the meshlet budget */   /* the near crowns need the meshlet path */
/*
 * A WOOD OF OUR ENGINE'S SPECIES, CARD-FREE. A species asked card-free (params crownLeaves 'card-free', a wood's tree params, or
 * ?beechbaked=all) draws its near trees' leaves as the card-free crown (card-free.js, one mesh a model, made once) on one InstancedMesh a model, tagged for the meshlet path (its own levels and culling);
 * blossom and fruit stay cards, the bark stays ours, the impostors (mid and far) stay the cards' bake. Only while the meshlet path is live (else the near cards, as before). ?woodcf=0 keeps the cards.
 */
const WOOD_CF_TRIS = (() => { try { const v = +new URLSearchParams(globalThis.location?.search ?? '').get('woodcftris'); return v > 0 ? v : 300000; } catch { return 300000; } })();   /* a wood's near crown, half the playground's leaf triangles (?woodcftris=N) */
/* a tree's detail by its distance from the eye in 3D, its size on screen, not across the ground: seen from 130 m up the trees under the camera were full near geometry (and the near budget went to trees at the bottom edge of the frame or below it) */
/* globalThis.__view3d = false turns it off live */
/*
 * WHOLE WOODS OF OUR ENGINE'S SPECIES. With 'Whole woods on
 * meshlets' (whole-woods.js: live meshlets, the one budget, one variant a species on a small card) every model of a wood gets, once the path is live, its card-free crown (card-free.js, leaf backs, a whole
 * wood's target WHOLE_CF_TRIS) as ONE meshlet kind holding every tree of the model (placed once, never rewritten: the clusters lower the detail by distance) and its bark as a second kind for the trees
 * beyond the near ring (our textured, wind-moved bark stays the near trees'; a tree crossing the ring moves between the two, nothing else is rewritten). No impostor for those trees. A model the budget or the
 * route refuses keeps the cards; the path falling back later puts the whole field back on cards. Crowns are built in steps (cardFreeOfSteps, a slice of WHOLE_STEP_MS a frame).
 */
const WHOLE_CF_TRIS = () => { let v = 0; try { v = +(new URLSearchParams(globalThis.location?.search ?? '').get('wholecftris') ?? 0); } catch { v = 0; } return v > 0 ? v : tierValue('crownTris'); };   /* the front faces; leaf backs double it (?wholecftris=N) */
const WHOLE_STEP_MS = 8;
let KIND_MODEL_N = 0;   /* carpet-paint-2 */

const WOOD_CF = (() => { try { return new URLSearchParams(globalThis.location?.search ?? '').get('woodcf') !== '0'; } catch { return true; } })();
import { attributeWriter, STACKS } from '../../shading/index.js';
import { LOCKED_ON } from '../../speed/locked.js';
const TREE_WET = STACKS['tree-wet'];
const ONE_WIND = (() => { try { const q = new URLSearchParams(globalThis.location?.search ?? ''), o = q.get('onewind'); return o != null ? o !== '0' : LOCKED_ON.wholewoods === '1'; } catch { return false; } })();   /* grove/trees.js has the same switch; whole woods (locked on) turns it on: trunks and crowns sway as one */

// ------------------------------------------------------------------------------------------------ the impostor sheet
export function createSheet(B, env, mats, tier) {
  const { THREE, TSL, renderer, wind } = env, TS = tier.tile, SLOTS = tier.slots, W = TS * 8, Hh = TS * SLOTS;
  const rt = new THREE.RenderTarget(W, Hh, { samples: 4, depthBuffer: true, generateMipmaps: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter });
  rt.texture.name = 'botany-impostors'; rt.scissorTest = true;
  const sheet = { rt, TS, SLOTS, slots: new Map(), used: 0, bakes: [], baked: 0, ms: 0 };
  const scene = new THREE.Scene(), amb = new THREE.AmbientLight(0xffffff, Math.PI); scene.add(amb);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
  /* a slot per model and colour set */
  sheet.sets = new Map();
  sheet.slotOf = (model, ck = '', set = null) => { const key = model.key + (ck ? '|' + ck : ''); let s = sheet.slots.get(key); if (s === undefined) { if (sheet.used >= SLOTS) return -1; s = sheet.used++; sheet.slots.set(key, s); if (set) sheet.sets.set(key, set);  sheet.bakes.push({ model, slot: s, set }); } return s; };
  sheet.E = (model) => Math.max(model.height * 0.5, model.radius * 1.02, 0.8) * 1.06;
  /*
 * A MODEL'S ROW A FRAME. The rows were drawn the moment a field was made, and ALL of them (up to 28 models x 8 passes over the whole 4x sheet) once FOR EVERY FIELD on the page
 * when a season ended or a palette came. Now a row waits its turn in the grove's queue (trees.js queueRows: one row of 8 passes a frame, two on a desktop card), a slot asked for twice is drawn once, and a row is wiped by a quad in its
 * own passes (a clear would empty every other row), so a row's old picture stands until its new one, drawn in one frame, is in. A tree whose slot has no picture yet draws from the frame it lands (ready, ver)
 */
  const of = new Map(), pend = new Set(), tries = new Map(), left = () => missedDraws(renderer);   /* a row the no-stall layer drew with a hole (a pipeline still being made) is drawn again, 900 frames at most */ sheet.ready = new Set(); sheet.ver = 0; sheet.busy = false; let wipe = null;
  const wipeOf = () => tileWipe(THREE, TSL, { name: 'botany-sheet-wipe', farDepth: true, reversed: !!renderer.reversedDepthBuffer });
  /** one model's 8 views into its row */
  function bakeRow(slot) {
    const b = of.get(slot); if (!b) return; const { model, set } = b, t0 = performance.now(), l0 = left(), U = mats.U, saved = { thin: U.thinOn.value, trans: U.trans.value, ws: wind.U.ws.value, ac: renderer.autoClear, rt: renderer.getRenderTarget?.() ?? null }, meshes = [];
    try {
      U.thinOn.value = 0; U.trans.value = 0; wind.U.ws.value = 0; renderer.setRenderTarget(rt); renderer.autoClear = false; rt.scissorTest = true; scene.add(wipe ??= wipeOf());
      const E = sheet.E(model), cy = Math.max(model.height * 0.5, E * 0.95 - 0.2 * 0);
      for (const part of ['bark', 'leaf']) { const g = instancedGeometry(THREE, model.buffers[part], 1); writeInstances(g, [{ x: 0, y: 0, z: 0, scale: 1, yaw: 0 }]); const m = new THREE.Mesh(g, part === 'bark' ? mats.bark : mats.card); if (set) m.userData.leafSet = set; m.frustumCulled = false; scene.add(m); meshes.push(m); }
      cam.left = -E; cam.right = E; cam.top = E; cam.bottom = -E; cam.updateProjectionMatrix();
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2, el = 0.2, d = 120;
        cam.position.set(Math.sin(a) * Math.cos(el) * d, cy + Math.sin(el) * d, Math.cos(a) * Math.cos(el) * d); cam.lookAt(0, cy, 0); cam.updateMatrixWorld();
        const x = k * TS, y = (SLOTS - 1 - slot) * TS; rt.viewport.set(x, y, TS, TS); rt.scissor.set(x, y, TS, TS);
        renderer.render(scene, cam);
      }
    } finally {
      for (const m of meshes) { scene.remove(m); m.geometry.dispose(); } if (wipe) scene.remove(wipe);
      renderer.autoClear = saved.ac; renderer.setRenderTarget(saved.rt); U.thinOn.value = saved.thin; U.trans.value = saved.trans; wind.U.ws.value = saved.ws; rt.scissorTest = false; rt.viewport.set(0, 0, W, Hh);
    }
    if (left() > l0 && (tries.get(slot) ?? 0) < 900) { tries.set(slot, (tries.get(slot) ?? 0) + 1); sheet.again = (sheet.again ?? 0) + 1; pend.add(slot); return; }
    tries.delete(slot); sheet.ready.add(slot); sheet.ver++; sheet.baked++; sheet.ms += performance.now() - t0;
  }
  function* rows() { while (pend.size) yield () => { const slot = pend.values().next().value; if (slot === undefined) return; pend.delete(slot); bakeRow(slot); }; }
  /** the rows asked for since the last call (all: every row again, after a season or a palette) take their turns; -> how many were asked for */
  sheet.bake = (all = false) => {
    let n = 0, fresh = false; for (const { model, slot, set } of sheet.bakes) { of.set(slot, { model, set }); pend.add(slot); n++; if (!sheet.ready.has(slot)) fresh = true; } sheet.bakes = [];
    if (all) for (const slot of sheet.slots.values()) if (!pend.has(slot)) { pend.add(slot); n++; }
    if (pend.size && !sheet.busy) { sheet.busy = true; queueRows(rows(), { first: fresh }).then(() => { sheet.busy = false; if (pend.size) sheet.bake(); }); } return n;
  };
  /* the fields made again from new models (web/build-recipes.js rebuildTrees): a slot's old picture stands until its new one is in */
  sheet.clear = () => { sheet.slots.clear(); sheet.sets.clear(); sheet.used = 0; sheet.bakes = []; pend.clear(); of.clear(); tries.clear(); };
  return sheet;
}

// ------------------------------------------------------------------------------------------------ the impostor material (one for every species)
function impostorMaterial(env, mats, sheet) {
  const { THREE, TSL, wind } = env, { Fn, attribute, float, vec2, vec3, vec4, mix, sin, cos, normalize, dot, length, max, min, clamp, floor, fract, sqrt, atan: atan2, pow, texture, positionGeometry, varyingProperty, transformNormalToView, cameraPosition, positionWorld, mod, uniform } = TSL;
  const smoothstep = (e0, e1, x) => { const t = clamp(float(x).sub(float(e0)).div(float(e1).sub(float(e0))), 0, 1); return t.mul(t).mul(float(3).sub(t.mul(2))); };
  const mk = (type, name) => ({ w: varyingProperty(type, name), r: varyingProperty(type, name) });
  const vUV0 = mk('vec2', 'iUV0'), vUV1 = mk('vec2', 'iUV1'), vMix = mk('float', 'iMix'), vFade = mk('float', 'iFade'), vN = mk('vec3', 'iN'), vG = mk('vec2', 'iG');
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
  mat.name = 'botany-impostor';
  const TS = sheet.TS, inset = 1 - 3 / TS, SL = sheet.SLOTS;
  mat.positionNode = Fn(() => {
    const iPos = attribute('iPos', 'vec4'), iAux = attribute('iAux', 'vec4'), g = positionGeometry, O = iPos.xyz, yaw = iPos.w, slot = iAux.x, E = iAux.y;
    const toCam = cameraPosition.sub(O), dxz = normalize(vec3(toCam.x, 0, toCam.z).add(vec3(1e-5, 0, 0))), right = vec3(dxz.z, 0, dxz.x.negate()), up = vec3(0, 1, 0);
    const hh = g.y.mul(0.5).add(0.5), g0 = wind.at(O.add(vec3(0, 4, 0))), bend = g0.mul(pow(hh, 1.7).mul(0.036).mul(clamp(E.mul(2).div(12), 0.3, 1.6)).mul(mats.U.windGain)).mul(vec3(1, 0.2, 1));
    const world = O.add(right.mul(g.x.mul(E))).add(up.mul(g.y.mul(E))).add(ONE_WIND ? vec3(0) : bend);   /* under the one wind the far billboards stand still (the field fades out by 110 m), one wind source per tree */
    const phi = atan2(toCam.x, toCam.z).sub(yaw), t = fract(phi.div(Math.PI * 2)).mul(8), k0 = floor(t), f = fract(t), k1 = mod(k0.add(1), 8), fs = smoothstep(0.3, 0.7, f);
    const dist = length(toCam), far = smoothstep(90, 160, dist), pu = g.x.mul(0.5).add(0.5).mul(inset).add((1 - inset) / 2), pv = hh.mul(inset).add((1 - inset) / 2);
    const uvOf = (k) => vec2(k.add(pu).div(8), float(SL - 1).sub(slot).add(float(1).sub(pv)).div(SL));
    vUV0.w.assign(uvOf(k0)); vUV1.w.assign(uvOf(k1)); vMix.w.assign(fs.mul(float(1).sub(far))); vFade.w.assign(iAux.z); vG.w.assign(vec2(g.x, g.y));
    // the billboard's round normal spans the tree's own width (iAux.w, its half width over the tile's; 0 = the whole tile): a slim cypress catches the light on one side and darkens on the other
    const gx = clamp(g.x.div(mix(float(1), iAux.w, TSL.step(0.01, iAux.w))), -1, 1);
    const nl = vec3(gx.mul(0.95), g.y.mul(0.85).sub(0.05), sqrt(max(float(1).sub(gx.mul(gx).mul(0.9)).sub(g.y.mul(g.y).mul(0.6)), 0.12))), toC = normalize(toCam);
    vN.w.assign(normalize(right.mul(nl.x).add(up.mul(nl.y)).add(toC.mul(nl.z))));
    return world;
  })();
  const ign = () => fract(float(52.9829189).mul(fract(dot(TSL.screenCoordinate.xy, vec2(0.06711056, 0.00583715)))));
  const tex = sheet.rt.texture, s0 = texture(tex, vUV0.r), s1 = texture(tex, vUV1.r), p = mix(s0, s1, vMix.r), a = p.a, albedo = p.rgb.div(max(a, 0.02));
  mat.colorNode = albedo; mat.alphaToCoverage = true; mat.alphaTest = 0.33; mat.transparent = false;
  mat.shadowNode = Fn(() => { a.lessThan(0.4).discard(); return vec4(0, 0, 0, 1); })(); mat.maskShadowNode = a.greaterThanEqual(0.4);   // maskShadowNode: the same silhouette for three r183+ (its shadow pass no longer reads shadowNode)   // in the sun's shadow pass the billboard turns to the sun and casts the tree's silhouette, not its square
  mat.opacityNode = a.mul(float(vFade.r.lessThan(ign()).or(vFade.r.lessThan(0.001))));      // fade < 0.001 = fully there; otherwise complementary to the near geometry's dither (visible where noise > near fade)
  mat.normalNode = transformNormalToView(normalize(vN.r));
  const sunDot = clamp(dot(normalize(positionWorld.sub(cameraPosition)), mats.U.sun), 0, 1);
  mat.emissiveNode = albedo.mul(mats.U.sunCol).mul(pow(sunDot, 3.5).mul(0.5).add(0.06)).mul(mats.U.trans).mul(0.4);
  void uniform; void sin; void cos; void vec4; void min; void length;
  return mat;
}
/** a tree model's trunk and branches as the whole wood's plain bark: its colours in the vertices */
export const barkSolidGeometry = (THREE, m) => { const b = m.bark, n = b.position.length / 3, col = new Float32Array(n * 3), lin = (x) => Math.pow(x / 255, 2.2) * 0.9, kd = b.aUV?.length === n * 4 ? b.aUV : null;   /* the bark's kind stands in the green (2 x (kind + 1)), its row at real sizes in the blue (2 x row): the far bark wears the near one's colours (index.js barkSolidMat) */
    for (let i = 0; i < n; i++) { const ao = b.aWind ? 0.6 + 0.4 * Math.min(1, Math.max(0, b.aWind[i * 4 + 2] ?? 1)) : 1; col[i * 3] = lin(b.aCol[i * 4]) * ao; col[i * 3 + 1] = lin(b.aCol[i * 4 + 1]) * ao; col[i * 3 + 2] = lin(b.aCol[i * 4 + 2]) * ao; if (kd) { col[i * 3 + 1] += 2 * (Math.round(kd[i * 4 + 3]) + 1); col[i * 3 + 2] += 2 * Math.round(b.aWind?.[i * 4 + 3] ?? 0); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(b.position), 3)); g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(b.normal), 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? Uint32Array.from(b.index) : Uint16Array.from(b.index), 1)); g.computeBoundingSphere(); return g; };

// ------------------------------------------------------------------------------------------------ the field
// Sun shadows (o.shadows): near trees taller than o.shadowMinH (6 m) cast and take shadows, the impostors cast; small trees and hedge shrubs do neither (their shade is short and the hedge body casts it), since the shadow pass of a near hedgerow cost 12 ms at 1080p.
export function createTreeField(B, env, mats, tier, list, o = {}) {
  const { THREE } = env, V = WW.wholeSmall() ? 1 : o.variants ?? 3, group = new THREE.Group(), field = { group, stats: {}, items: [], models: [] }, LOD0 = env.lod ?? null;   /* one variant a species on a small card in a whole wood; the service the field was made on */
  /* o.colours (a forest's colour spec, forest-colours.js): one rule for both engines; its leaf sets and bark ride on this field's meshes (userData.leafSet), the grove's on its worlds' palette */
  const RC = o.colours ? resolveForestColours(o.colours) : null, LSET = RC && mats.leafSetOf ? mats.leafSetOf({ ...RC.leafSet, bark: RC.swatches?.bark ?? null }) : null, CK = RC?.key ?? ''; field.colours = RC; if (RC) RC.groundPalette = groundPalette(RC);
  const slotOf = new Map();
  // THE GROVE ENGINE: the species that draw with it leave this field's list and grow as grove forests in its group (their own LOD, or the LOD service through env.lod or field.useLod); o.grove false keeps every species on our build (before and after pictures)
  const baseOf = (it) => (typeof it.species === 'string' && !it.params ? { species: it.species } : (it.params ?? it)), groveList = o.grove === false ? [] : list.filter((it) => groveNameOf(baseOf(it), SPECIES) && !oursWanted(baseOf(it)));
  if (groveList.length) { list = list.filter((it) => !groveList.includes(it)); field.grove = createGroveField(env, groveList.map((it, i) => ({ params: validateTree(baseOf(it)), x: it.x, y: it.y, z: it.z, scale: it.scale, yaw: it.yaw, seed: it.seed ?? i + 1 })), { SPECIES, variants: Math.min(3, V), colours: RC, ...(o.forest != null ? { forest: o.forest } : {}) /* a wood asks to grow over frames whatever its size */ }); group.add(field.grove.group); field.useLod = (svc) => field.grove.useLod(svc); }
  const sheet = (B._sheet ??= createSheet(B, env, mats, tier)), imp = (B._impostorMat ??= impostorMaterial(env, mats, sheet));
  const t0 = performance.now();
  // ---- models: a few variants per species (different dials and seed), built now, baked into the sheet
  const byKey = new Map(); let built = 0;
  const cfModels = new Set(), cfWanted = (b) => WOOD_CF && !!B.cardFreeOf && (B.allCardFree || validateTree(b).crownLeaves === 'card-free') && meshletLive();   /* the card-free near crowns (top of the file) */
  field.items = list.map((it, i) => {
    const base = typeof it.species === 'string' && !it.params ? { species: it.species } : (it.params ?? it), sp = base.species ?? 'oak', seed = it.seed ?? hashSeed(sp, i), v = hashSeed(String(seed), 7) % V, ms = it.modelSeed, key = sp + ':' + JSON.stringify(base) + ':' + v + (ms != null ? ':s' + ms : '');   /* it.modelSeed, a placed tree's own model (botany/index.js treeCopy) */
    let m = byKey.get(key); if (!m) { const pv = v === 0 ? base : { ...variantTree(base, 11 + v, 0.35) }; const tb = performance.now(); m = B.model(pv, ms ?? 100 + v * 7); if (m.buildMs !== undefined && performance.now() - tb > 1) built++; byKey.set(key, m); field.models.push(m); if (cfWanted(base)) cfModels.add(m); }
    if (!slotOf.has(m)) slotOf.set(m, sheet.slotOf(m, CK, LSET));
    return { i, x: it.x ?? 0, y: it.y ?? 0, z: it.z ?? 0, scale: it.scale ?? 1, yaw: it.yaw ?? ((hashSeed(String(seed), 3) % 6283) / 1000), model: m, seed: (hashSeed(String(seed), 5) % 1000) / 1000, fade: 1, lod: 0 };
  });
  const bakedN = sheet.bake(); field.stats.buildMs = performance.now() - t0; field.stats.modelsBuilt = built; field.stats.bakedModels = bakedN;
  // ---- draw calls: near meshes per model, one impostor mesh, one shadow mesh
  const N = field.items.length, near = new Map();
  // ---- ATTRIBUTES (attributes.js): o.attrs (the page's touch hub) gives the field a store, one row set per tree (x_body = its crown: centre and radius, which the pointer can hit; touched, pressure, heat, attention; trail);
  //      the near leaves read it through their instance's index (iAttr) and stir and brighten as the cursor passes. Without o.attrs nothing changes.
  let AT = null, leafMat = mats.card; const kitBark = mats.shading === 'kit' && !!mats.barkFor;
  if (o.attrs && N && mats.touchCard) { const core = new Float32Array(N * 4); field.items.forEach((t, i) => { const m = t.model, s = t.scale; core.set([t.x, t.y + m.height * 0.55 * s, t.z, Math.max(m.radius, m.height * 0.3) * s], i * 4); });
    AT = createAttributes(env, { name: 'botany-trees', hub: o.attrs, count: N, bodies: core, pickable: true, rows: kitBark ? ['touch', 'trail', 'state'] : undefined, bounds: boundsOf(field.items.map((t, i) => ({ center: [core[i * 4], core[i * 4 + 1], core[i * 4 + 2]], bound: core[i * 4 + 3] })), 2) }); leafMat = mats.touchCard(AT); field.attrs = AT;
    // the kit's bark reads each tree's 'wet' (sdk/src/shading): a small stack writes it, a damp pattern across the land (off: field.wet.set('damp.amount', 1)) and where a hand passed (the trail)
    if (kitBark) { field.wet = attributeWriter(env, AT, TREE_WET); field.wet.run(); } }
  const barkMat = mats.barkFor ? mats.barkFor(AT) : mats.bark, barkX = AT && kitBark ? 4 : 0;
  const nearOf = (m) => { let e = near.get(m); if (!e) {
    const wr = WH.on.get(m), cf = wr ? null : cfModels.has(m) ? B.cardFreeOf(m, { target: WOOD_CF_TRIS }) : null, leafBuf = cf ? cf.rest : m.buffers.leaf, sh = !!o.shadows && m.height > (o.shadowMinH ?? 6);   /* a card-free model's leaves are its crown (blossom and fruit cards stay, when it has any) */
    e = { bark: new THREE.Mesh(instancedGeometry(THREE, m.buffers.bark, tier.nearMax, barkX), barkMat), leaf: (wr ? wr.rest : leafBuf) ? new THREE.Mesh(instancedGeometry(THREE, wr ? wr.rest : leafBuf, tier.nearMax, AT ? 4 : 0), leafMat) : null, crown: null, list: [] };   /* a whole model: the near trees keep only the cards that are not leaves (blossom, fruit); its crown is the whole kind */
    for (const x of [e.bark, e.leaf]) if (x) { x.frustumCulled = false; x.receiveShadow = x.castShadow = sh; if (LSET) x.userData.leafSet = LSET; x.userData.kindModel = (m.kindModel ??= 'tf' + (++KIND_MODEL_N)); x.userData.kindPreset = 'botany-' + String(m.P?.params?.species ?? 'tree'); group.add(x); }   /* carpet-paint-2: one painted kind a species, its stage the parts of one model (the bark material is shared by every species: kind-identity.js) */
    if (cf) { const c = new THREE.InstancedMesh(cf.geometry, B.crownSolidMat(), tier.nearMax); c.count = 0; c.frustumCulled = false; c.castShadow = sh; c.receiveShadow = false; c.name = 'botany-crown-near'; c.userData.meshlet = true; c.userData.groveSolid = true; c.visible = false; group.add(c); e.crown = c; field.stats.cardFree = (field.stats.cardFree ?? 0) + 1; }
    near.set(m, e); } return e; };
  const cfM = new THREE.Matrix4(), cfQ = new THREE.Quaternion(), cfP = new THREE.Vector3(), cfS = new THREE.Vector3(), cfY = new THREE.Vector3(0, 1, 0);
  const crownWrite = (e) => { const c = e.crown, L = e.list, n = Math.min(L.length, c.instanceMatrix.count); for (let i = 0; i < n; i++) { const t = L[i]; c.setMatrixAt(i, cfM.compose(cfP.set(t.x, t.y, t.z), cfQ.setFromAxisAngle(cfY, t.yaw ?? 0), cfS.setScalar(t.scale ?? 1))); } c.count = n; c.instanceMatrix.clearUpdateRanges(); c.instanceMatrix.addUpdateRange(0, Math.max(1, n) * 16); c.instanceMatrix.needsUpdate = true; c.visible = n > 0; };
  const quad = new THREE.InstancedBufferGeometry(); quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3)); quad.setIndex([0, 1, 2, 1, 3, 2]); quad.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
  const iP = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), iA = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); iP.setUsage(THREE.DynamicDrawUsage); iA.setUsage(THREE.DynamicDrawUsage); quad.setAttribute('iPos', iP); quad.setAttribute('iAux', iA); quad.instanceCount = 0;
  const impMesh = new THREE.Mesh(quad, imp); impMesh.frustumCulled = false; impMesh.name = 'botany-impostors'; impMesh.castShadow = !!o.shadows; group.add(impMesh);
  const blobGeo = new THREE.InstancedBufferGeometry(); blobGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, -1, 1, 0, -1, -1, 0, 1, 1, 0, 1]), 3)); blobGeo.setIndex([0, 2, 1, 1, 2, 3]); blobGeo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
  const bP = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); bP.setUsage(THREE.DynamicDrawUsage); blobGeo.setAttribute('iPos', bP); blobGeo.instanceCount = 0;
  const blob = new THREE.Mesh(blobGeo, mats.blob); blob.frustumCulled = false; blob.renderOrder = -1; blob.name = 'botany-shadows'; group.add(blob);
  impMesh.visible = blob.visible = false;   /* nothing to draw until the first LOD pass fills them */
  // ---- LOD each 0.12 s
  const frus = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere(), camP = new THREE.Vector3(); let acc = 1, time = 0; const farD = o.far ?? 320, nearD = o.near ?? tier.near, band = Math.min(6, nearD * 0.25);
  const counts = { near: 0, mid: 0, far: 0, shadow: 0, culled: 0 }, lodG = { a: [], v: -1, n: 0 };
  // THIN AND ENLARGE: the near leaf cards thin out and grow with distance across the near ring, so the crown or hedge holds its coverage while the cards a draw has to shade fall; o.thin = false is the old full cards
  const thinOn = o.thin !== false; if (thinOn) mats.thin.set({ from: o.thinFrom ?? nearD * 0.3, to: nearD + band, floor: o.thinFloor ?? 0.45 });
  /* THE WHOLE WOOD (top of the file). WH.state: off | wait (the path starting) | build (crowns in steps) | on */
  const WH = { state: WW.WHOLE && WOOD_CF && !!B.cardFreeOfSteps && !!B.crownSolidMat && field.items.length ? 'wait' : 'off', on: new Map(), job: null, mb: 0, why: '', shown: true }; field.whole = WH;
  const dropNear = (m) => { const e = near.get(m); if (!e) return; for (const x of [e.bark, e.leaf, e.crown]) if (x) { x.removeFromParent(); x.geometry?.dispose?.(); if (x.isInstancedMesh) x.dispose?.(); } near.delete(m); };
  const barkSolidOf = (m) => barkSolidGeometry(THREE, m);
  const placeOf = (t) => ({ x: t.x, y: t.y, z: t.z, scale: t.scale, yaw: t.yaw }), zeroOf = (t) => ({ x: t.x, y: t.y, z: t.z, scale: 0, yaw: t.yaw }), barkPl = (t) => (t.wbz ? zeroOf(t) : placeOf(t));
  /*
 * a model this wood cannot put on the shared kinds stays on ITS CARDS
 * WITH LEAVES (near leaf cards, impostors mid and far), never the card-free near crown
 */
  const toCards = (m, why) => { WH.cards = (WH.cards ?? 0) + field.items.filter((t) => t.model === m).length; if (cfModels.delete(m)) dropNear(m); if (why) WW.wholeNote('cards', why, 'ours'); field.lodVer = (field.lodVer ?? 0) + 1; };
  /* ONE KIND A MODEL for every wood on the same route (Sea 1: 17 Mediterranean woods grow the same few models): the crown and bark kinds, their cluster store and the budget are shared, each wood adds
   * and removes its own trees (a kind counted once: woods x models would have spent the small card's budget on copies) */
  const SHARE = (globalThis.__wholeOurs ??= new WeakMap()), WQ = (globalThis.__wholeOursQ ??= { woods: new Set() });   /* WQ: the woods building now, the nearest steps (whole-join.js nearestTurn) */
  function* wholeBuild() {
    const route = WW.wholeRoute(THREE, LOD0, group), target = WHOLE_CF_TRIS(), kinds = SHARE.get(route) ?? SHARE.set(route, new Map()).get(route); let t0 = performance.now(); const due = () => performance.now() - t0 > WHOLE_STEP_MS;
    /* the models nearest the eye first (their nearest tree), as the woods are (wholeTick's queue), so the room goes to what is seen up close */
    const nearestOf = new Map(); for (const t of field.items) { const e = WH.eye; const d = e ? (t.x - e.x) ** 2 + (t.z - e.z) ** 2 : 0; if (!(nearestOf.get(t.model) <= d)) nearestOf.set(t.model, d); }
    for (const m of [...field.models].sort((a, b) => (nearestOf.get(a) ?? Infinity) - (nearestOf.get(b) ?? Infinity))) {
      if (WH.state !== 'build') return; const mine = field.items.filter((t) => t.model === m); if (!mine.length) continue; WH.mid = true;
      const tgt = Math.round(target * Math.min(1, Math.max(0.3, m.height / 12))), key = 'botany-whole|' + m.key + '|' + tgt + (B.leafBacks ? 'b' : ''); let K = kinds.get(key);   /* triangles by size: a 1.7 m lentisk needs fewer leaves than a 17 m cypress */
      if (!K) {
        const cf = yield* B.cardFreeOfSteps(m, { target: tgt, due }); t0 = performance.now(); K = kinds.get(key);   /* another wood may have made it meanwhile */
        if (!K) {
          if (!cf.stats.tris) { toCards(m, 'no leaves to make a crown of (' + (m.P?.params?.species ?? 'tree') + ')'); continue; }
          const barkTris = m.bark.index.length / 3, mb = WW.mbOfTris(cf.stats.tris + barkTris); if (!WW.wholeReserve(mb, 'ours')) { toCards(m, ''); continue; }
          cf.geometry.userData.clusterKey = key + '|crown'; cf.geometry.userData.foliage = { from: 0, errScale: WW.WHOLE_THIN(), ...(cf.stats.sizeErr ? { sizeErr: cf.stats.sizeErr } : {}) };   /* the leaves thin by distance as the grove's whole crowns do */ const sh = !!o.shadows && m.height > (o.shadowMinH ?? 6);
          const crown = WW.wholeTake(route, key + '|crown', { geometry: cf.geometry, material: B.crownSolidMat(), count: mine.length, castShadow: sh });
          const bg = crown ? barkSolidOf(m) : null; if (bg) bg.userData.clusterKey = key + '|bark2';
          const bark = crown ? WW.wholeTake(route, key + '|bark', { geometry: bg, material: B.barkSolidMat(), count: mine.length, castShadow: sh }) : null;
          if (!crown || !bark) { crown?.dispose(); bg?.dispose(); WW.wholeRelease(mb, 'ours'); toCards(m, 'the meshlet route refused it: ' + (Object.keys(route.stats?.().refused ?? {}).join(', ') || 'no reason')); continue; }
          K = { key, crown, bark, mb, rest: cf.rest, tris: cf.stats.tris, barkTris, refs: 0, kinds }; kinds.set(key, K);
        }
      }
      /* a wood joining a kind another wood made asks the page budget first (both kinds, every copy: whole-join.js); refused, the model's trees stay on their leafy cards */
      if (!joinFits([K.crown, K.bark], mine.length)) { WH.mid = false; toCards(m, 'over the meshlet budget of copies x clusters'); yield; continue; }
      K.refs++; const cids = K.crown.add(mine.map(placeOf)), ids = K.bark.add(mine.map(placeOf)); mine.forEach((t, i) => { t.wb = ids[i]; t.wbz = false; });
      WH.on.set(m, { ...K, K, cids, rest: K.rest }); dropNear(m); field.lodVer = (field.lodVer ?? 0) + 1;
      WH.mid = false; yield;
    }
    WH.mid = false; WH.state = WH.on.size ? 'on' : 'off'; WQ.woods.delete(WH); field.lodVer = (field.lodVer ?? 0) + 1;
  }
  const wholeStop = (why) => { WQ.woods.delete(WH); WH.mid = false; if (WH.state === 'off' && !WH.on.size) return; WH.state = 'off'; WH.job = null; WH.why = why;
    for (const [m, r] of WH.on) { const K = r.K; if (r.cids) K.crown.remove(r.cids); const ids = field.items.filter((t) => t.model === m && t.wb !== undefined).map((t) => t.wb); if (ids.length) K.bark.remove(ids);
      if (--K.refs <= 0) { K.crown.dispose(); K.bark.dispose(); WW.wholeRelease(K.mb, 'ours'); K.kinds.delete(K.key); } dropNear(m); }
    for (const t of field.items) { t.wb = undefined; t.wbz = false; } if (WH.on.size && why) WW.wholeNote('cards', why, 'ours'); WH.on.clear(); field.lodVer = (field.lodVer ?? 0) + 1; };
  const wholeTick = () => {
    if (WH.state === 'wait') { if (!WW.wholeSettled()) { WW.wholeReady(); return; } if (!WW.meshletLive()) { WH.state = 'off'; WH.why = WW.meshletWhy() || 'meshlets not live'; WW.wholeNote('cards', WH.why, 'ours'); return; } WH.state = 'build'; WH.job = wholeBuild(); WQ.woods.add(WH); }
    if (WH.state === 'build' && WH.job) WH.seen = performance.now();
    if (WH.state === 'build' && WH.job && nearestTurn(WQ, WH, performance.now())) { const r = WH.job.next(); if (r.done) { WH.job = null; WQ.woods.delete(WH); } try { globalThis.__speed?.onDemand?.wake?.(200); } catch { /* no on-demand render */ } }   /* keep frames coming while the crowns build */
    if ((WH.state === 'on' || WH.state === 'build') && WH.on.size && !WW.meshletLive()) wholeStop(WW.meshletWhy() || 'meshlets not live');
  };
  /* the wood hidden: its trees leave the shared kinds (they live in the service's group, not this one) and come back with it */
  /*
 * hidden copies are set to scale 0 and keep their slots, so the room they hold in the page budget is still theirs when the wood shows again (a remove
 * gave it back, another wood took it, and the add on show went to the safety net, drawing nothing)
 */
  const wholeShow = (on) => { WH.shown = on;
    for (const [m, r] of WH.on) { const mine = field.items.filter((t) => t.model === m), wb = mine.filter((t) => t.wb !== undefined);
      if (r.cids) r.K.crown.update(r.cids, mine.map(on ? placeOf : zeroOf)); if (wb.length) r.K.bark.update(wb.map((t) => t.wb), wb.map(on ? barkPl : zeroOf)); }
    field.lodVer = (field.lodVer ?? 0) + 1; };
  field.wholeTick = wholeTick;
  /* move the trees in place (the same trees in the same order, new x, y, z, scale, yaw: a placed tree growing in or dragged), the whole-woods placements with them; no rebuild */
  field.setPlaces = (list) => { if (!list || list.length !== field.items.length) return false;
    list.forEach((p, i) => { const t = field.items[i]; t.x = p.x ?? t.x; t.y = p.y ?? t.y; t.z = p.z ?? t.z; t.scale = p.scale ?? t.scale; t.yaw = p.yaw ?? t.yaw; });
    for (const [m, r] of WH.on) { const mine = field.items.filter((t) => t.model === m); if (r.cids) r.K.crown.update(r.cids, mine.map(WH.shown ? placeOf : zeroOf)); const wb = mine.filter((t) => t.wb !== undefined); if (wb.length) r.K.bark.update(wb.map((t) => t.wb), wb.map(WH.shown ? barkPl : zeroOf)); }
    field.lodVer = (field.lodVer ?? 0) + 1; return true; };
  /* hidden at once, without waiting for an update the hidden wood no longer gets: its own meshes (group), its grove trees on the service, its whole-woods crowns */
  field.setShown = (on) => { on = !!on; group.visible = on; field.grove?.setShown?.(on); if (WH.on.size && WH.shown !== on) wholeShow(on); field.lodVer = (field.lodVer ?? 0) + 1; return field; };
  field.update = (camera, dt) => {
    field.grove?.update(camera, dt);
    if (WH.state === 'wait' || WH.state === 'build') { const e = camera.matrixWorld.elements, x = e[12], z = e[14];   /* the eye, and this wood's nearest tree to it, for the woods queue */
      if (!WH.eye || Math.abs(WH.eye.x - x) + Math.abs(WH.eye.z - z) > 4 || WH.eyeD === undefined) { WH.eye = { x, z }; let d = Infinity; for (const t of field.items) { const q = (t.x - x) ** 2 + (t.z - z) ** 2; if (q < d) d = q; } WH.eyeD = Math.sqrt(d); } }
    if (WH.state !== 'off') wholeTick(); if (WH.on.size && group.visible !== WH.shown) wholeShow(group.visible);
    { const g = !globalThis.__noTreeGate; impMesh.visible = !g || quad.instanceCount > 0; blob.visible = !g || blobGeo.instanceCount > 0; }   /* globalThis.__noTreeGate turns the gate off live (one load, before and after) */
    if (thinOn) { mats.U.thinCam.value.setFromMatrixPosition(camera.matrixWorld); mats.U.thinOn.value = 1; }   // thin and enlarge: every frame, so the cards follow the camera smoothly
    time += dt; acc += dt; if (acc < 0.12) return; acc = 0;
    if (field.wet && o.attrs?.stats?.runs) field.wet.run();                                // the touch loop wrote this frame: the trees' 'wet' follows their trail
    camera.updateMatrixWorld(); pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frus.setFromProjectionMatrix(pm, undefined, revOf(camera)); camP.setFromMatrixPosition(camera.matrixWorld);
    /* the trees are fixed in place, so the lists depend only on the eye (pose, fov, aspect, near, far) and the sheet: an eye that has not moved since the last pass leaves them and the uploads alone */
    { const ce = camera.matrixWorld.elements, pe = camera.projectionMatrix.elements, g = lodG; let same = g.v === (field.lodVer ?? 0) && g.n === 22 && !globalThis.__noSigSkip; let n = 0; const put = (x) => { if (g.a[n] !== x) same = false; g.a[n++] = x; }; for (let k = 0; k < 16; k++) put(ce[k]); put(pe[0]); put(pe[5]); put(pe[10]); put(pe[14]); put(field.items.length); put(sheet.ver); g.v = field.lodVer ?? 0; g.n = n; if (same) return; }
    for (const e of near.values()) e.list.length = 0;
    const cand = []; let nImp = 0, nBlob = 0; counts.near = counts.mid = counts.far = counts.culled = 0;
    for (const t of field.items) {
      const m = t.model, R = Math.max(m.radius, m.height * 0.5) * t.scale; sph.center.set(t.x, t.y + m.height * 0.5 * t.scale, t.z); sph.radius = R;
      const d = ((globalThis.__view3d !== false ? Math.hypot(camP.x - t.x, camP.y - sph.center.y, camP.z - t.z) : Math.hypot(camP.x - t.x, camP.z - t.z)) - m.radius * t.scale * 0.5) / Math.min(2.4, Math.max(1, m.radius * t.scale / 5));   // a big tree stays geometry further out (an old oak at 60 m fills a third of the frame; its impostor tile would be soft)
      if (d > farD || !frus.intersectsSphere(sph)) { counts.culled++; continue; }
      cand.push({ t, d });
    }
    cand.sort((a, b) => a.d - b.d); let used = 0; counts.whole = 0;
    const iPa = iP.array, iAa = iA.array, bPa = bP.array;
    for (const { t, d } of cand) {
      const m = t.model, wr = WH.on.get(m), ent = (used < tier.nearMax && d < nearD + band) ? nearOf(m) : null;
      let f = 0; if (ent && ent.list.length < tier.nearMax) { f = d < nearD - band ? 1 : Math.max(0, Math.min(1, (nearD + band - d) / (2 * band))); }
      if (wr && !WH.shown) continue;
      if (wr) {   /* a whole model: near trees (no dither: the crown is the whole kind) wear our bark, the rest the solid bark; never an impostor */
        if (f > 0) { if (t.wb !== undefined && !t.wbz) { t.wbz = true; wr.bark.update([t.wb], [zeroOf(t)]); } ent.list.push({ x: t.x, y: t.y, z: t.z, scale: t.scale, yaw: t.yaw, fade: 1, seed: t.seed, idx: t.i }); used++; counts.near++; }
        else { if (t.wbz) { t.wbz = false; wr.bark.update([t.wb], [placeOf(t)]); } if (d > 90)   /* a tree crossing the near ring keeps its bark slot (scale 0 inside the ring), so its room in the page budget is never lost to another wood */ counts.far++; else counts.mid++; }
        counts.whole++; if (d < 140) { const k = nBlob * 4; bPa[k] = t.x; bPa[k + 1] = t.y; bPa[k + 2] = t.z; bPa[k + 3] = m.radius * t.scale * 0.85; nBlob++; } continue;
      }
      if (f > 0) { ent.list.push({ x: t.x, y: t.y, z: t.z, scale: t.scale, yaw: t.yaw, fade: f < 0.999 ? f : 1, seed: t.seed, idx: t.i }); used++; counts.near++; }
      if (f < 0.999 && sheet.ready.has(slotOf.get(m))) {                              // impostor: whole where the near tree is not, the complement of the dither where they cross-fade
        const E = sheet.E(m) * t.scale, k = nImp * 4; iPa[k] = t.x; iPa[k + 1] = t.y + m.height * 0.5 * t.scale; iPa[k + 2] = t.z; iPa[k + 3] = t.yaw;
        const cy = Math.max(m.height * 0.5, sheet.E(m) * 0.95) * t.scale; iPa[k + 1] = t.y + cy; iAa[k] = slotOf.get(m); iAa[k + 1] = E; iAa[k + 2] = f > 0 ? f : 0; iAa[k + 3] = Math.min(1, Math.max(0.08, m.radius / sheet.E(m))); nImp++; if (d > 90) counts.far++; else counts.mid++;
      }
      if (d < 140) { const k = nBlob * 4; bPa[k] = t.x; bPa[k + 1] = t.y; bPa[k + 2] = t.z; bPa[k + 3] = m.radius * t.scale * 0.85; nBlob++; }
    }
    for (const e of near.values()) { writeInstances(e.bark.geometry, e.list); if (e.leaf) writeInstances(e.leaf.geometry, e.list); e.bark.visible = e.list.length > 0; if (e.leaf) e.leaf.visible = e.list.length > 0; if (e.crown) crownWrite(e); }
    quad.instanceCount = nImp; iP.needsUpdate = true; iA.needsUpdate = true; blobGeo.instanceCount = nBlob; bP.needsUpdate = true; counts.shadow = nBlob;
    if (!globalThis.__noTreeGate) { impMesh.visible = nImp > 0; blob.visible = nBlob > 0; }
    field.stats.lod = { ...counts, impostors: nImp, drawCalls: [...near.values()].filter((e) => e.list.length).reduce((a, e) => a + 1 + (e.leaf ? 1 : 0) + (e.crown ? 1 : 0), 0) + (nImp ? 1 : 0) + (nBlob ? 1 : 0) };
  };
  field.seasonChanged = () => { field.lodVer = (field.lodVer ?? 0) + 1; sheet.bake(true); };
  field.rebake = () => { field.lodVer = (field.lodVer ?? 0) + 1; sheet.bake(true); };
  field.sheet = sheet;
  field.dispose = () => { field.disposed = true; wholeStop(''); field.grove?.dispose(); AT?.dispose(); group.removeFromParent(); for (const e of near.values()) { e.bark.geometry.dispose(); e.leaf?.geometry.dispose(); e.crown?.dispose(); } quad.dispose(); blobGeo.dispose(); };
  return field;
}
