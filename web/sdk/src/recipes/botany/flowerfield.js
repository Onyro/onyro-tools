// Flower objects and fields: a single plant, a potted plant, a climber on a wall, a vase of cut flowers, hanging racemes, an instanced field of plants with levels of detail, natural drifts and meadows. const fl = botany.flowers; fl.plant('poppy', { x, z, bloom }) one plant, full geometry (bloom: 0 bud.. 1 open; leave it out for the plant's own mix of buds and open heads) fl.pot('geranium' | 'orchid', { x, y, z }) a pot with a plant fl.climber('clematis', wall) a climber following a wall { origin, right, up, normal, w, h } fl.vase({ x, y, z }, { mix: 'garden', stems }) a vase of cut flowers for a table fl.hanging('wisteria', anchors, o) racemes or trailing stems hanging from points under ceilings, window heads, pergolas: anchors [{ p: [x, y, z], len? }] fl.field(items, o) thousands of plants per (type, variant): full petals near, a cheap model (one floret card per head) to `far`, nothing beyond; a share wilting fl.drift(o) -> items, fl.assign(points, mix, seed) -> items natural distribution:
import { revOf } from '../../speed/depth-mode.js';
import { FLOWERS, FLOWER_ORDER, HANGING_ORDER, POTS, CLIMBERS, buildPot, buildClimber } from './flora.js';
import { BLOOMS, MIXES, buildBloom, buildHanging, buildBouquet, buildBloomClimber } from './blooms.js';
import { modelBuffers, instancedGeometry, writeInstances } from './geometry.js';
import { mulberry, hashSeed, TAU, hex } from './math.js';
import { resolveFlower, validateFlower } from './flowerparams.js';
import { flowerKey } from './forms.js';
import { createMeadowPlant, createMeadowItems, createMeadowField, MEADOW_PRESETS } from './meadow/index.js';
import { driftItems, assignSpecies } from './drift.js';
import { buildArrangement, ARRANGEMENT_STYLES, ARRANGEMENT_ORDER } from './arrangement.js';
import { createThreads } from './threads.js';
import { setGrowth } from '../../shading/palette.js';

export { FLOWERS, FLOWER_ORDER, HANGING_ORDER, POTS, CLIMBERS, MIXES, ARRANGEMENT_STYLES, ARRANGEMENT_ORDER };
/** levels of detail per tier: full petals within `near` (m), one card per head to `far`, at most nearCap full plants per model */
export const FLOWER_LOD = { phone: { near: 3, far: 16, nearCap: 50 }, desktop: { near: 6.5, far: 40, nearCap: 220 }, high: { near: 9, far: 55, nearCap: 360 } };

export function createFlowers(B, env, mats, tier) {
  const { THREE } = env, cache = new Map(), api = { FLOWERS, FLOWER_ORDER, HANGING_ORDER, POTS, CLIMBERS, MIXES, BLOOMS }, tierName = tier.flowers < 0.5 ? 'phone' : tier.flowers > 1.2 ? 'high' : 'desktop', LOD = FLOWER_LOD[tierName];
  const PARTS = [['bark', () => mats.bark], ['leaf', () => mats.card], ['petal', () => mats.petal]];
  const q = Math.max(0.3, tier.flowers);
  const getModel = (kind, name, seed, lod = 'full', extra = {}) => {
    const key = [kind, name, seed, lod, tier.flowers, extra.id ?? '', extra.wilt ?? 0, extra.length ?? ''].join('|'); let m = cache.get(key); if (m) return m;
    const t0 = performance.now(), o = { q, lod, wilt: extra.wilt ?? 0 };
    if (kind === 'flower') m = buildBloom(FLOWERS[name], seed, o);
    else if (kind === 'hanging') m = buildHanging(FLOWERS[name], seed, { ...o, length: extra.length });
    else if (kind === 'pot') m = buildPot(POTS[name], seed, o);
    else if (kind === 'bouquet') m = buildBouquet(name, seed, { ...o, ...(extra.vase ?? {}) });
    else if (kind === 'arrangement') m = buildArrangement(name, seed, { ...o, ...(extra.arr ?? {}) });
    else { const C = extra.spec ? { ...CLIMBERS[name], ...extra.spec } : CLIMBERS[name]; m = C.bloom ? buildBloomClimber(FLOWERS[C.bloom], extra.wall, seed, { q }) : buildClimber(C, extra.wall, seed, { q }); }
    m.buildMs = performance.now() - t0; m.buffers = {}; for (const [k] of PARTS) if (m[k] && m[k].count) m.buffers[k] = modelBuffers(THREE, m[k]);
    m.key = key; cache.set(key, m); return m;
  };
  const meshes = (m, cap) => { const out = []; for (const [k, mat] of PARTS) if (m.buffers[k]) { const mesh = new THREE.Mesh(instancedGeometry(THREE, m.buffers[k], cap), mat()); mesh.frustumCulled = false; mesh.name = 'flowers-' + k; out.push(mesh); } return out; };
  const write = (list, items) => { for (const mesh of list) writeInstances(mesh.geometry, items); };
  const instOf = (obj, item) => ({ x: item.x ?? 0, y: item.y ?? 0, z: item.z ?? 0, scale: item.scale ?? 1, yaw: item.yaw ?? 0, g: item.bloom != null ? -Math.max(item.bloom, 0.0002) : item.g ?? 0, fade: item.fade ?? 1, seed: item.seed01 ?? (hashSeed(obj.m.key) % 1000) / 1000 });
  const single = (m, place) => {
    const g = new THREE.Group(), list = meshes(m, 1); g.add(...list); const o = { group: g, model: m, meshes: list, m, item: null };
    // fine stamen threads (threads.js) ride the same place and grow with the flower: a held bloom shows them when it is mostly open
    if (m.threads?.length) { o.threads = createThreads(env, m.threads, { growDur: mats.U.growDur }); g.add(o.threads.mesh); }
    const threadStart = () => { if (!o.threads) return; const it = o.item, tm = o.threads.mesh; tm.position.set(it.x, it.y, it.z); tm.rotation.set(0, it.yaw, 0); tm.scale.setScalar(it.scale); o.threads.setStart(it.fade < 0.01 ? -1 : it.g > 0 ? it.g : it.g < 0 ? (-it.g > 0.6 ? 0 : -1) : 0); };
    o.setPlace = (p) => { o.item = instOf(o, { ...(o.item ?? {}), ...p }); write(list, [o.item]); threadStart(); }; o.setPlace(place);
    o.grow = (on = true) => { o.item.g = on ? env.wind.U.time.value + 1 : 0; o.item.fade = on ? 1 : 0; write(list, [o.item]); threadStart(); return o; };
    o.dispose = () => { for (const mesh of list) mesh.geometry.dispose(); o.threads?.dispose(); g.removeFromParent(); }; return o;
  };
  /* a flower with a meadow key draws with it (place.meadow false keeps ours, for before and after); it is updated by B.update */
  const meadowP = (what) => { const p = typeof what === 'string' ? { flower: what } : what, F = FLOWERS[flowerKey(p)]; return F?.meadow || (F?.meadowAs && p.engine === 'meadow') ? validateFlower({ ...p, flower: p.flower ?? p.type }) : null; };
  api.plant = (what, place = {}) => {
    { const mp = place.meadow === false ? null : meadowP(what); if (mp) { const m = createMeadowPlant(env, mp, place, { FLOWERS }); B._fields?.push(m); const d = m.dispose; m.dispose = () => { m.disposed = true; d(); }; return m; } }
    if (typeof what === 'string') return single(getModel(FLOWERS[what]?.hanging ? 'hanging' : 'flower', what, place.seed ?? 1, place.lod ?? 'full', { wilt: place.wilt ?? 0 }), place);
    return single(paramModel(what, place.seed ?? what.seed ?? 1, place.lod ?? 'full', place.wilt ?? 0), place);
  };
  /* a plant model from a preset's own dials (resolveFlower), the one Add places; shared by plant() and a field item carrying `params` */
  function paramModel(what, seed, lod, wilt) {
    const key = 'p:' + JSON.stringify(what) + seed + lod + (wilt ?? 0); let m = cache.get(key);
    if (!m) { m = buildBloom(resolveFlower(what), seed, { q, lod, wilt: wilt ?? 0 }); m.buffers = {}; for (const [k] of PARTS) if (m[k] && m[k].count) m.buffers[k] = modelBuffers(THREE, m[k]); m.key = key; m.buildMs = 0; cache.set(key, m); }
    return m;
  }
  api.pot = (name, place = {}) => single(getModel('pot', name, place.seed ?? 1, place.lod ?? 'full'), place);
  /** place.spec: knobs over the species (flora.js buildClimber: thick, depth, sun, sunBias, fallen, bract colours ...), so one species grows many varied climbers (a mass: components op 'climber') */
  api.climber = (name, wall, place = {}) => { const { spec, ...pl } = place; return single(getModel('climber', name, pl.seed ?? 1, 'full', { wall, spec, id: JSON.stringify([wall.origin, wall.right, wall.up, wall.w, wall.h, spec ?? null]) }), { ...pl, x: 0, y: 0, z: 0 }); };
  /** an arranged bouquet (arrangement.js): place = { x, y, z (the table top), yaw, scale, seed }, o = { style: 'garden' | 'ikebana' | 'peony' | 'wildflower-jar' | 'bucket' | 'window-box', species, stems, length (window box),
   *  colors: { rose: '#hex' }, mix, vase: a materials-library id ('glass-clear', 'ceramic-glaze', 'porcelain', 'carrara-marble', 'aluminium-matte', 'terracotta' ...), vaseColor, lib (createMaterialLibrary; or env.lib) } */
  api.arrangement = (place = {}, o = {}) => {
    const style = o.style in ARRANGEMENT_STYLES ? o.style : 'garden', seed = place.seed ?? o.seed ?? 1, arr = { species: o.species, stems: o.stems, length: o.length, colors: o.colors, mix: o.mix };
    const m = getModel('arrangement', style, seed, place.lod ?? 'full', { id: JSON.stringify(arr), arr }), obj = single(m, place), V = m.vase, lib = o.lib ?? env.lib, matId = o.vase || V.material, vc = o.vaseColor || null;
    const vg = new THREE.Group(), mat = vaseMaterial(THREE, matId, vc ?? V.color), shells = []; vg.name = 'vase';
    if (V.box) {
      const [L, Hb, D] = V.box, w = V.wall, wall = (sx, sy, sz, x, y, z) => { const mm = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat); mm.position.set(x, y, z); vg.add(mm); shells.push(mm); };
      wall(L, w, D, 0, w / 2, 0); wall(L, Hb, w, 0, Hb / 2, D / 2 - w / 2); wall(L, Hb, w, 0, Hb / 2, -D / 2 + w / 2); wall(w, Hb, D, L / 2 - w / 2, Hb / 2, 0); wall(w, Hb, D, -L / 2 + w / 2, Hb / 2, 0);
      const soil = new THREE.Mesh(new THREE.BoxGeometry(L - 2 * w, 0.01, D - 2 * w), new THREE.MeshStandardNodeMaterial({ color: 0x3a2a1c, roughness: 1 })); soil.position.set(0, V.neck, 0); vg.add(soil);
    } else {
      const out = V.profile.map(([r, h]) => new THREE.Vector2(r, h)), inner = V.profile.slice().reverse().map(([r, h]) => new THREE.Vector2(Math.max(r - V.wall, 0.002), Math.max(h, V.wall))), pts = [new THREE.Vector2(0.0005, 0), ...out, ...inner, new THREE.Vector2(0.0005, V.wall)];
      const mm = new THREE.Mesh(new THREE.LatheGeometry(pts, 48), mat); vg.add(mm); shells.push(mm);
      if (V.water) {
        const rw = rAt(V.profile, V.water) - V.wall * 1.2, wm = new THREE.Mesh(new THREE.CircleGeometry(rw, 40).rotateX(-Math.PI / 2), vaseMaterial(THREE, 'water', '#cfe2d8')); wm.position.y = V.water; vg.add(wm);
        const hW = V.water - V.wall * 1.5, wc = new THREE.Mesh(new THREE.CylinderGeometry(rw * 0.995, rw * 0.98, hW, 40, 1, true), new THREE.MeshStandardMaterial({ color: 0xcfe6dc, transparent: true, opacity: 0.17, roughness: 0.05, depthWrite: false, side: THREE.DoubleSide }));
        wc.position.y = V.wall * 1.5 + hW / 2; wc.renderOrder = 2; vg.add(wc);
        const men = new THREE.Mesh(new THREE.TorusGeometry(rw * 0.995, Math.max(0.0008, rw * 0.02), 4, 56).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, depthWrite: false })); men.position.y = V.water; men.renderOrder = 3; vg.add(men);
        if (lib) { try { lib.apply(wm, 'glass-tinted', { color: '#e6f0ea' }); } catch (e) { void e; } }
      }
      if (V.kenzan) { const k = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.012, 20), new THREE.MeshStandardNodeMaterial({ color: 0x4a4a48, metalness: 0.6, roughness: 0.5 })); k.position.set(0.045, V.neck - 0.012, -0.02); vg.add(k); }
    }
    if (lib) for (const mm of shells) { try { lib.apply(mm, matId, { color: vc ?? V.color }); } catch (e) { void e; } }
    obj.group.add(vg); obj.vase = vg; obj.style = style;
    const sp = obj.setPlace; obj.setPlace = (p2) => { sp(p2); const it = obj.item; vg.position.set(it.x, it.y, it.z); vg.rotation.y = it.yaw; vg.scale.setScalar(it.scale); }; obj.setPlace(place);
    return obj;
  };
  api.vase = (place = {}, o = {}) => api.arrangement(place, { style: o.style ?? 'garden', ...o, mix: o.mix && o.mix !== 'vase' && o.mix !== 'garden' ? o.mix : undefined });
  api.model = getModel;
  /* one set written over the palette's flower role through setGrowth, so it is the same path a palette takes (palette.js); null hands the palette's own flowers back */
  api.setTint = (color, amount = 0.6) => { setGrowth(color ? { flower: [{ id: 'tint', name: 'Tint', hex: color, weight: 1 }], amount: { flower: Math.max(0, Math.min(1, amount)) } } : { flower: null }); };

  /** an instanced field: items = [{ type: flower or pot name, x, y, z, scale, yaw, seed, bloom? }]; o = { near, far, nearCap, variants, wilt (share of wilting plants, 0.06) } */
  api.field = (items, o = {}) => {
    const mine = o.meadow === false ? [] : items.filter((it) => FLOWERS[it.type]?.meadow || (FLOWERS[it.type]?.meadowAs && (it.params?.engine ?? o.engine) === 'meadow'));
    if (mine.length) { const rest = items.filter((it) => !mine.includes(it)), ours = fieldOurs(rest, { ...o, noRegister: true }), M = createMeadowItems(env, mine.map((it) => ({ params: validateFlower({ flower: it.type, ...(it.params ?? {}) }), x: it.x, y: it.y, z: it.z, scale: it.scale, yaw: it.yaw, seed: it.seed })), { FLOWERS });
      ours.group.add(M.group); const u = ours.update, d = ours.dispose, g = ours.grow; ours.meadow = M; ours.update = (camera, dt) => { u.call(ours, camera, dt); M.update(camera, dt); }; ours.dispose = () => { M.dispose(); d.call(ours); }; if (g) ours.grow = (on, opt, now) => { M.grow(on); return g.call(ours, on, opt, now); };
      if (!o.noRegister) B._fields?.push(ours); return ours; }
    return fieldOurs(items, o);
  };
  const fieldOurs = (items, o = {}) => {
    const group = new THREE.Group(), V = o.variants ?? 3, nearD = o.near ?? LOD.near, farD = o.far ?? LOD.far, groups = new Map(), stats = { near: 0, far: 0, plants: items.length }, wiltShare = o.wilt ?? 0.06;
    for (const it of items) {
      const isPot = it.type in POTS, hang = !isPot && FLOWERS[it.type]?.hanging, kind = isPot ? 'pot' : hang ? 'hanging' : 'flower', hs = hashSeed(String(it.seed ?? 0), 9), wilt = !isPot && !hang && (hs % 1000) / 1000 < wiltShare ? 0.55 + 0.4 * ((hs >>> 10) % 100) / 100 : 0;
      /*
 * an item with `params` (a Library preset's dials) grows that preset's own model, variant 0 at
 * the preset's own seed (it.seed0): the plant Add places; its cheap level is the same dials at lod 'cheap'. it.lodScale (its height over 0.6 m) stretches the near and far lines for a tall plant
 */
      const own = !isPot && it.params && typeof it.params === 'object' ? it.params : null, pk = own ? (it.pkey ?? JSON.stringify(own)) : '';
      const v = hs % V, key = it.type + ':' + v + (wilt ? ':w' : '') + (own ? '|' + pk : ''); let g = groups.get(key);
      if (!g) { const seed = own ? (it.seed0 ?? 1) + v * 17 : 1 + v * 17, wl = wilt ? 0.8 : 0; g = own ? { items: [], k: Math.max(1, +it.lodScale || 1), full: paramModel(own, seed, 'full', wl), cheap: paramModel(own, seed, 'cheap', wl) } : { items: [], k: 1, full: getModel(kind, it.type, seed, 'full', { wilt: wl }), cheap: getModel(kind, it.type, seed, 'cheap', { wilt: wl }) }; groups.set(key, g); }
      g.items.push({ x: it.x, y: it.y ?? 0, z: it.z, scale: it.scale ?? 1, yaw: it.yaw ?? 0, seed: ((it.seed ?? 0) * 0.6180339) % 1, g: it.bloom != null ? -Math.max(it.bloom, 0.0002) : 0, fade: 1, src: it });
    }
    const nearCap = o.nearCap ?? LOD.nearCap;
    for (const g of groups.values()) { g.fullM = meshes(g.full, Math.min(g.items.length, nearCap)); g.cheapM = meshes(g.cheap, g.items.length); group.add(...g.fullM, ...g.cheapM); }
    const frus = new THREE.Frustum(), pm = new THREE.Matrix4(), cp = new THREE.Vector3(), sph = new THREE.Sphere(new THREE.Vector3(), 0.6); let acc = 1;
    const field = { group, stats, groups, items, update(camera, dt) {
      acc += dt ?? 0.016; if (acc < 0.15 && !field.dirty) return; acc = 0; field.dirty = false; camera.updateMatrixWorld(); pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frus.setFromProjectionMatrix(pm, undefined, revOf(camera)); cp.setFromMatrixPosition(camera.matrixWorld); stats.near = stats.far = 0;
      const n2 = nearD * nearD, f2 = farD * farD;
      for (const g of groups.values()) {
        const full = [], cheap = [], capF = g.fullM[0]?.geometry.userData.capacity ?? 0, k2 = g.k * g.k, n2g = n2 * k2, f2g = f2 * k2;
        for (const t of g.items) { const dx = t.x - cp.x, dz = t.z - cp.z, d2 = dx * dx + dz * dz + (t.y - cp.y) * (t.y - cp.y); if (d2 > f2g) continue; sph.center.set(t.x, t.y + 0.3 * t.scale, t.z); if (!frus.intersectsSphere(sph) && d2 > 4) continue; if (d2 < n2g && full.length < capF) full.push(t); else cheap.push(t); }
        write(g.fullM, full); write(g.cheapM, cheap); for (const m of g.fullM) m.visible = full.length > 0; for (const m of g.cheapM) m.visible = cheap.length > 0; stats.near += full.length; stats.far += cheap.length;
      }
      stats.drawCalls = [...groups.values()].reduce((n, g) => n + g.fullM.filter((m) => m.visible).length + g.cheapM.filter((m) => m.visible).length, 0);
    },
    /** grow in: on = true starts every plant at its own moment over `spread` seconds (or outward from `origin` at `speed` m/s), the shader does the rest (rise, then the buds open over U.growDur);
     *  on = false hides them until the next grow. Accepts grow(on, dur, now) (Overgrown's schedule: dur = the layer's seconds) or grow(on, { spread, dur, origin, speed }). */
    grow(on = true, opt = {}, now) {
      const o2 = typeof opt === 'number' ? { spread: opt } : opt ?? {}, t0 = env.wind.U.time.value + (o2.delay ?? 0), spread = o2.spread ?? 6, org = o2.origin, speed = o2.speed ?? 2.5;
      if (o2.dur) mats.U.growDur.value = o2.dur;
      for (const g of groups.values()) for (const t of g.items) { if (!on) { t.fade = 0; continue; } const h = ((hashSeed(String(t.seed), 77) % 10000) / 10000), d = org ? Math.hypot(t.x - org[0], t.z - org[2]) / speed : 0; t.fade = 1; t.g = t0 + 1 + d + h * spread; }
      field.dirty = true; void now; return field;
    },
    step() {}, dispose() { field.disposed = true; group.removeFromParent(); for (const g of groups.values()) for (const m of [...g.fullM, ...g.cheapM]) m.geometry.dispose(); } };
    if (!o.noRegister) B._fields?.push(field); return field;
  };

  api.drift = (o) => driftItems(o);
  /** a whole meadow by the meadow engine's own field (drifts, clumps, rows; full plants near, baked cards, a painted far speckle; growing in): o { region, mix (our flower names), density, knobs,
   *  palette, layout, preset: 'meadow' | 'poppyField' | 'lavenderRows' | 'alpine' | 'onyro', seed, camera, heightAt }; updated by B.update */
  api.meadowField = (o = {}) => { const m = createMeadowField(env, o), d = m.dispose; m.dispose = () => { m.disposed = true; d(); }; B._fields?.push(m); return m; };
  api.MEADOW_PRESETS = MEADOW_PRESETS;
  /** a border along a strip: { x0, x1, z0, z1, mix ('soft', 'cottage', 'meadow' ... or { name: weight }), density, seed, heightAt(x, z), back: 'x0' | 'x1' | 'z0' | 'z1' (the tall edge; default the side away from the origin, a house at the centre) }.
   *  Drifts and clumps as a meadow, graded by height: tall plants (foxgloves, cow parsley, peonies) toward the back, low ones to the front. Returns the field plus proxies() for a path tracer. */
  api.border = (o) => {
    const x0 = Math.min(o.x0, o.x1), x1 = Math.max(o.x0, o.x1), z0 = Math.min(o.z0, o.z1), z1 = Math.max(o.z0, o.z1), alongX = x1 - x0 > z1 - z0;
    const back = o.back ?? (alongX ? (Math.abs(z0) > Math.abs(z1) ? 'z0' : 'z1') : (Math.abs(x0) > Math.abs(x1) ? 'x0' : 'x1'));
    const depth = (x, z) => (back === 'x0' ? (x1 - x) / (x1 - x0) : back === 'x1' ? (x - x0) / (x1 - x0) : back === 'z0' ? (z1 - z) / (z1 - z0) : (z - z0) / (z1 - z0));
    const Hmax = 1.2, fit = (name, x, z) => { const t = depth(x, z), want = Math.min(1, (FLOWERS[name]?.height ?? 0.5) / Hmax); return Math.exp(-((t - want) * (t - want)) / 0.09) + 0.05; };
    const items = driftItems({ area: { type: 'rect', cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0 }, mix: o.mix ?? 'soft', density: (o.density ?? 9) * Math.min(1, tier.flowers + 0.1), seed: o.seed ?? 1, heightAt: o.heightAt, y: o.y, fit, drift: o.drift ?? 1.6 });
    const f = api.field(items, { ...o, noRegister: false });
    const lin = (h) => hex(h).map((v) => Math.pow(v, 2.2));
    f.proxies = () => items.map((it) => { const S = FLOWERS[it.type], h = S.height * (it.scale ?? 1), r = Math.max((S.head.size ?? 0.06) * 0.6, h * 0.18) * (it.scale ?? 1); return { x: it.x, y: it.y ?? 0, z: it.z, r, h, type: it.type, color: lin(S.head.color) }; });
    return f;
  };
  api.assign = (points, mix = 'wildflower', seed = 1, o = {}) => assignSpecies(points, mix, seed, o);
  /** racemes or trails hanging from anchors: [{ p: [x, y, z], len? }] or [{ x, y, z }]; o = { length (m), near, far } */
  api.hanging = (name, anchors, o = {}) => {
    const spec = FLOWERS[name]; if (!spec?.hanging) throw new Error('not a hanging flower: ' + name);
    const rng = mulberry(hashSeed('hang:' + name, o.seed ?? 1)), L0 = spec.head.type === 'raceme' ? spec.head.size : spec.height;
    const items = anchors.map((a, i) => { const p = a.p ?? [a.x, a.y, a.z], len = a.len ?? o.length ?? L0 * (0.8 + 0.5 * rng()); return { type: name, x: p[0], y: p[1], z: p[2], scale: Math.max(0.3, Math.min(2.5, len / L0)), yaw: rng() * TAU, seed: (o.seed ?? 1) * 7919 + i }; });
    return api.field(items, { near: o.near ?? LOD.near * 1.4, far: o.far ?? LOD.far * 0.8, wilt: 0, ...o });
  };
  /** a meadow: a natural drift of flowers over an area (+ the grass recipe underneath when `grass.createField` is given)
   *  o = { shape: { type: 'disc', cx, cz, r } | { type: 'rect', cx, cz, w, d }, mix: name or { poppy: 3, daisy: 5, ... }, density: plants / m2, seed, y, heightAt(x, z), weight(x, z), grass: { createField, params, tier, camera } } */
  api.meadow = (o) => {
    const items = driftItems({ area: o.shape, mix: o.mix ?? 'meadow', density: (o.density ?? 12) * Math.min(1, tier.flowers + 0.1) * (o.densityScale ?? 1), seed: o.seed ?? 1, y: o.y, heightAt: o.heightAt, weight: o.weight, edge: o.edge, drift: o.drift });
    const flowers = api.field(items, { ...o, noRegister: true }), group = new THREE.Group(); let clock = 0; group.add(flowers.group);
    let grass = null; const sh = o.shape;
    if (o.grass?.createField) {
      const G = o.grass, proxy = sh.type === 'rect' ? { id: 'meadow', shape: 'box', w: sh.w, d: sh.d, h: 0.1, pos: [sh.cx, (o.y ?? 0) + 0.05, sh.cz] } : { id: 'meadow', shape: 'cylinder', radius: sh.r, height: 0.1, pos: [sh.cx, (o.y ?? 0) + 0.05, sh.cz] };
      grass = G.createField(env, 'grass', [proxy], { params: { ...(G.params ?? {}), density: (G.params?.density ?? 500) * (G.densityScale ?? 1) }, seed: o.seed ?? 3, tier: G.tier ?? 'desktop' }); group.add(grass.group); grass.update(G.camera, 0); grass.grow(true, 1.5, 0);
    }
    const mead = { group, flowers, grass, items, stats: flowers.stats, update(camera, dt) { clock += dt; flowers.update(camera, dt); if (grass) { grass.update(camera, clock); grass.step(dt); } }, grow(on, opt, now) { flowers.grow(on, opt, now); return mead; }, dispose() { mead.disposed = true; flowers.dispose(); grass?.dispose(); group.removeFromParent(); } };
    B._fields?.push(mead); return mead;
  };
  return api;
}
const rAt = (profile, h) => { for (let i = 1; i < profile.length; i++) if (profile[i][1] >= h) { const a = profile[i - 1], b = profile[i], t = (h - a[1]) / Math.max(b[1] - a[1], 1e-6); return a[0] + (b[0] - a[0]) * t; } return profile[profile.length - 1][0]; };
/** a vase material without the materials library: clear glass (transmission), glazed ceramic, porcelain, stone, metal, terracotta, water */
function vaseMaterial(THREE, id = 'ceramic-glaze', color = '#e4ddd0') {
  const c = new THREE.Color(color);
  if (/glass|water/.test(id)) { const m = new THREE.MeshPhysicalNodeMaterial({ color: c, roughness: id === 'water' ? 0.02 : 0.04, metalness: 0, transmission: 1, thickness: id === 'water' ? 0.05 : 0.004, ior: id === 'water' ? 1.33 : 1.5, depthWrite: false }); m.name = 'vase-' + id; return m; }
  const metal = /aluminium|steel|zinc|silver|copper|brass|gold|chrome/.test(id), rough = metal ? 0.42 : /marble|porcelain|glaze|lacquer/.test(id) ? 0.18 : /terracotta|concrete|stone/.test(id) ? 0.85 : 0.5;
  const m = new THREE.MeshStandardNodeMaterial({ color: c, roughness: rough, metalness: metal ? 1 : 0 }); m.name = 'vase-' + id; return m;
}
