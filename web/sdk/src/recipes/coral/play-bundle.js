// play-bundle.js: THE RADIAL BUNDLE AS A PLAYGROUND CLIENT. The first client of the generic panel (sdk/src/recipes/playground.js): the bundle's knobs with their words and ranges, its presets, its steps for the map, and its drawing: every build in a Worker, the coral look's materials, the colours, Lift and Twist as live uniforms, the shared pearl on the seaweed blades. bundleClient(H, { extraPresets }) -> client H: play-host.js createPlayHost's; extraPresets: { name: the saves this browser kept under the coral world's Lab page load here unchanged (same origin, same key).
import { LBUNDLE_PRESETS, LBUNDLE_WORDS, LBUNDLE_GROUPS, LBUNDLE_STEPS, bedPlacements } from '../components/lbundle.js';
import { BUNDLE_LOOK_KEYS, bundleFill, bundleRestore, bundleShape } from './bundle-knobs.js';
// the shared pearl and a soft room for its clear coat to mirror
import { pearlMaterial, PEARL_PRESETS } from '../../materials/pearl.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { deformOn } from '../components/deform.js';
import { CROWN_SCHEMA, createCrownShade, crownOfBundle } from '../../materials/crown-shade.js';
import { createBakeMeter } from './bake-measure.js';
export { BUNDLE_LOOK_KEYS, bundleFill, bundleRestore, bundleShape };
const LOOKKEYS = BUNDLE_LOOK_KEYS;
let simpUrl;
const SIMP = () => { if (simpUrl === undefined) { try { simpUrl = import.meta.resolve('three/addons/libs/meshopt_simplifier.module.js'); } catch { simpUrl = null; } } return simpUrl; };
const abortErr =() => Object.assign(new Error('aborted'), { name: 'AbortError' });
/** one build worker: run(knobs, key, signal); an abort terminates it (a 12 s cluster build stops at once) and the next run starts a fresh one */
function buildWorker() {
  let w = null, id = 0; const pend = new Map();
  const get = () => (w ??= (() => {
    const x = new Worker(new URL('./bundle-worker.js', import.meta.url), { type: 'module' });
    x.onmessage = (e) => { const p = pend.get(e.data.id); pend.delete(e.data.id); if (e.data.error) p?.rej(new Error(e.data.error)); else p?.res(e.data); };
    x.onerror = (e) => { for (const p of pend.values()) p.rej(new Error('worker: ' + (e.message ?? e))); pend.clear(); w = null; };
    return x;
  })());
  return {
    run(knobs, key, signal) {
      return new Promise((res, rej) => {
        if (signal?.aborted) return rej(abortErr()); const i = ++id; pend.set(i, { res, rej });
        signal?.addEventListener('abort', () => { if (!pend.has(i)) return; w?.terminate(); w = null; for (const p of pend.values()) p.rej(abortErr()); pend.clear(); }, { once: true });
        get().postMessage({ id: i, knobs, key, simp: SIMP() });   /* the mesh simplifier's address for the worker (a worker has no import map), used only when bakeTarget is on */
      });
    },
  };
}

export function bundleClient(H, o = {}) {
  const { THREE, TSL, renderer, group, clear, geomOf, LOOK, IV, SUNV, light } = H, mats = { bodyMat: H.bodyMat, cardMat: H.cardMat, laceMat: H.laceMat, ivBody: H.ivBody, ivCanopy: H.ivCanopy };
  const presets = { ...LBUNDLE_PRESETS, ...(o.extraPresets ?? {}) };
  const CS = createCrownShade(THREE, TSL); CS.apply(mats.bodyMat); CS.apply(mats.cardMat);   /* crown shading: the one layer on the coral body and cards; live knobs, crownOfBundle(r.M) in apply() */
  let PRL = null, ENV = null;   // the pearl look's two materials and its room, made on first use
  H.onTick(() => { if (PRL) { PRL.A.light(SUNV.value, null, 1.1); PRL.B.light(SUNV.value, null, 1.1); } });

  // ---- the colours: the main colour of each part is the tint, its companions keep their offset from it (in hue, saturation and lightness)
  const SETS = { trunk: [[LOOK.sageLo, '#6f8f8a', 'main'], [LOOK.sageHi, '#c9dcd5'], [IV.trunkLo, '#8197a3', 'main'], [IV.trunkHi, '#cfd9d8']],
    crown: [[LOOK.coral, '#e9806d', 'main'], [LOOK.coralHi, '#f4a08c'], [LOOK.tip, '#fcd8c8'], [IV.ivory, '#f5f0e4', 'main'], [IV.shadeC, '#c3d2cf'], [IV.blue, '#a8c0cc']] };
  const C = new THREE.Color(), hsl = (hex) => { const r = {}; C.set(hex).getHSL(r); return r; };
  function tint(set, hex) {
    let mainHsl = null;
    for (const [U, def, main] of SETS[set]) {
      if (main) { mainHsl = hsl(def); U.value.set(hex); continue; }
      const t = hsl(hex), d = hsl(def); U.value.setHSL((d.h + t.h - mainHsl.h + 1) % 1, Math.min(1, Math.max(0, d.s + t.s - mainHsl.s)), Math.min(1, Math.max(0, d.l + t.l - mainHsl.l)));
    }
  }
  // the tendrils' sway: metres at the farthest tip, only on a bare crown (every tree stands still); the ribbons' look, the sway's wave, and a bed redrawn as instances when its knobs move
  const bare = (k) => k.canopy === 'none', bedKey = (k) => (bare(k) && Math.round(+k.bed || 1) > 1 ? [Math.round(k.bed), +k.bedSpread, k.seed ?? 1].join() : '');
  // THE PEARL LOOK: the shared pearl material in ribbon mode, two of it for the two roles, each blade drawn by the role its tag gives, the rim on the blade's edge (the across share), the grooves across it, each blade its own seed; a soft room for the clear coat to mirror
  const pearlOn = (k) => bare(k) && +k.pearl > 0, drawKey = (k) => bedKey(k) + (pearlOn(k) ? '|pearl ' + (+k.roleMix || 0) : '');
  function pearls() {
    if (PRL) return PRL;
    if (!ENV) { const pm = new THREE.PMREMGenerator(renderer); ENV = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); }
    const xw = TSL.attribute('xw', 'float'), mk = (name) => { const P = pearlMaterial(THREE, TSL, { ...PEARL_PRESETS[name].knobs, ribbon: true, scale: 0.08, edge: TSL.abs(xw), groove: xw, seed: TSL.attribute('tg', 'float') });
      if (H.playPos ?? H.swayPos) P.material.positionNode = (H.playPos ?? H.swayPos)(); P.material.envMap = ENV; P.material.envMapIntensity = 1.0; return P; };
    PRL = { A: mk('seaweed nacre'), B: mk('seaweed slate') }; return PRL;
  }
  /** a mesh's triangles parted by role: [[geometry, 0 | 1]] (the attributes shared, two index lists); a strand's tag below the mix is the second role */
  function byRole(g, part, mix) {
    const tg = part.tag, idx = part.idx, A = [], B = []; if (!tg) return [[g, 0]];
    for (let t = 0; t < idx.length; t += 3) (tg[idx[t]] < mix ? B : A).push(idx[t], idx[t + 1], idx[t + 2]);
    const out = []; for (const [list, r] of [[A, 0], [B, 1]]) { if (!list.length) continue; const h = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(g.attributes)) h.setAttribute(n, a); h.setIndex(new THREE.BufferAttribute(Uint32Array.from(list), 1)); h.boundingSphere = g.boundingSphere; out.push([h, r]); }
    return out;
  }
  const num = (v) => (v === undefined || v === null || v === '' || !Number.isFinite(+v) ? undefined : +v), defined = (x) => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined));
  const live = (k) => {
    if (k.trunkTint) tint('trunk', k.trunkTint); if (k.crownTint) tint('crown', k.crownTint); if (k.tipTint) LOOK.tip.value.set(k.tipTint);
    LOOK.tipFrom.value = +k.tipFrom || 0.55; for (const x of ['sheer', 'gloss', 'midrib']) LOOK[x].value = bare(k) ? +k[x] || 0 : 0;
    if (LOOK.bk) LOOK.bk.breakup.value = num(k.breakup) ?? 1;   /* the shared colour breakup (shading/breakup.js): a saved variation without it gets the subtle default */
    if (H.SWAY) H.SWAY.value = bare(k) ? (+k.sway || 0) * 0.25 : 0; if (H.SWAYK) H.SWAYK.value = bare(k) ? +k.swayWave || 0 : 0;
    deformLive(k); CS.set(k);
    // the pearl: a gold line wide enough to read on a blade's thin edge, grooves shallow
    if (pearlOn(k)) { const P = pearls(), c = defined({ rim: num(k.goldRim), rimWidth: 0.2, grooves: num(k.grooves), grooveDepth: 0.3, orient: num(k.irid), thin: num(k.sheer) }); P.A.set({ ...c, ...(k.tintA ? { bodyColour: k.tintA } : {}) }); P.B.set({ ...c, ...(k.tintB ? { bodyColour: k.tintB } : {}) }); }
    if (tree?.r && drawKey(k) !== tree.bed) apply(tree.r, k);
  };
  // LIFT AND TWIST LIVE: deform.js's map on the GPU (coral-look.js DEF), so the two sliders never rebuild; the worker builds them at 0 and the reach (the farthest vertex from the root, the size the lift scales by) comes back with each build. A bed keeps the CPU deform (instancing comes first on the GPU), built in the worker.
  const gpuDeform = (k) => !!H.DEF && !bedKey(k);
  function deformLive(k) {
    if (!H.DEF) return; const on = gpuDeform(k) && deformOn(k); H.DEF.on.value = on ? 1 : 0; H.DEF.lift.value = +k.upLift || 0; H.DEF.twist.value = ((+k.upTwist || 0) * Math.PI) / 180;
    if (tree?.r?.M?.reach) H.DEF.iS.value = 1 / Math.max(1e-4, tree.r.M.reach);
    for (const m of group.children[0]?.children ?? []) m.frustumCulled = !on;   // a lifted crown leaves its built bounds
  }

  // ---- the studio camera: fitted once per preset round the tree's crown points (and the whole bed when there is one)
  function frame(r, k = null) {
    const c = r.marks.crown, b = r.marks.base, box = new THREE.Box3().expandByPoint(new THREE.Vector3(b[0], 0, b[2]));
    for (let i = 0; i < c.length; i += 3) box.expandByPoint(new THREE.Vector3(c[i], c[i + 1], c[i + 2]));
    if (k && bedKey(k)) { const e = +k.bedSpread || 0; box.min.x -= e; box.max.x += e; box.min.z -= e; box.max.z += e; }
    H.frame(box, { base: b, centre: r.marks.centre });
  }

  // ---- building: a light preview worker and a full one; the full build of a preset as it stands is cached in IndexedDB (key), a tweak never is
  const PW = buildWorker(), FW = buildWorker(), shapeOf = bundleShape, fill = bundleFill;
  // the last build of the knobs as they stand (release reuses it), the one in flight, how long the last full build took (ms), and the coarse pass of the same network
  let memo = null, pend = null, slow = 0;
  const coarseOf = (knobs) => ({ ...knobs, lod: 1, sides: 4, cells: Math.max(24, Math.round((+knobs.cells || 110) * 0.5)) });
  const isPreset = (s) => Object.values(presets).some((p) => JSON.stringify(shapeOf(fill(p.knobs))) === JSON.stringify(shapeOf(fill(s))));
  let tree = null;
  function apply(r, k, { frame: doFrame = false } = {}) {
    const atlas = k.canopy === 'cards' ? H.atlasFor(k) : Promise.resolve();   // the lace atlas is drawn here in slices (a 2D canvas), only when its knobs changed (while dragging too: what shows is what release gives); apply() returns the promise: a thumbnail or snapshot caller awaits it
    CS.setCrown(crownOfBundle(r.M)); clear(); const root = new THREE.Group(), ivory = k.canopy === 'pillows', body = ivory ? mats.ivBody : mats.bodyMat;
    light.kind(ivory);   // the two studios' fills
    const bed = bedKey(k) ? bedPlacements(k) : null, Mx = new THREE.Matrix4(), Q = new THREE.Quaternion(), Yax = new THREE.Vector3(0, 1, 0);
    const P = pearlOn(k) ? pearls() : null;
    for (const [part, mat0] of [[r.M.field, body], [r.M.tubes, body], [r.M.canopy, mats.ivCanopy], [r.M.cards, mats.cardMat], [r.M.lace, mats.laceMat], [r.M.skin, mats.laceMat]]) {
      if (!part || !part.idx.length) continue; const g0 = CS.bake(geomOf(part)); if (part.uv && mat0 === mats.cardMat) g0.setAttribute('uv', new THREE.BufferAttribute(part.uv, 2));
      for (const [g, role] of P && mat0 === body ? byRole(g0, part, +k.roleMix || 0) : [[g0, -1]]) {
        const mat = role < 0 ? mat0 : role ? P.B.material : P.A.material;
        let m;
        if (bed) { m = new THREE.InstancedMesh(g, mat, bed.length); bed.forEach((b, i) => m.setMatrixAt(i, Mx.compose(new THREE.Vector3(b.x, 0, b.z), Q.setFromAxisAngle(Yax, b.yaw), new THREE.Vector3(b.s, b.s, b.s)))); m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); }
        else m = new THREE.Mesh(g, mat);
        m.castShadow = mat !== mats.cardMat && mat !== mats.laceMat; m.receiveShadow = true; root.add(m);
      }
    }
    group.add(root); tree = { tris: r.M.tris * (bed?.length ?? 1), ms: r.ms, marks: r.marks, r, k, bed: drawKey(k) }; deformLive(k); if (doFrame) frame(r, k);
    return atlas;
  }
  const meter = createBakeMeter({ geomOf });   /* the Optimise section's readout: triangles, levels, clusters, saved MB (bake-measure.js) */
  const client = {
    id: 'lbundle', title: 'Radial bundle', moreOpen: true, groupExtra: (g, body) => { if (g === 'optimise') meter.fill(body); },
    schema: { ...LBUNDLE_WORDS, ...CROWN_SCHEMA, upLift: { ...LBUNDLE_WORDS.upLift, live: true }, upTwist: { ...LBUNDLE_WORDS.upTwist, live: true },   /* on the GPU: no rebuild (deformLive) */
      trunkTint: { plain: 'trunk colour', words: 'the trunk\'s main colour; its lighter and darker streaks follow', type: 'colour', group: 'colour', main: 16, live: true, noun: 'trunk' },
      crownTint: { plain: 'crown colour', words: 'the crown\'s main colour; the tips and the shade follow', type: 'colour', group: 'colour', main: 17, live: true, noun: 'crown' },
      // the ribbons' look: shown on bare crowns; 0 leaves every tree's material as it was
      tipTint: { plain: 'tip colour', words: 'the colour the strands pale to at their tips', type: 'colour', group: 'colour', live: true, noun: 'tips', when: { canopy: 'none' } },
      sheer: { plain: 'translucency', words: 'how much light glows through the thin blades, most when the light is behind them', range: [0, 1], group: 'colour', live: true, when: { canopy: 'none' }, up: 'translucent', down: 'opaque' },
      gloss: { plain: 'gloss', words: 'how wet and glossy the surface reads', range: [0, 1], group: 'colour', live: true, when: { canopy: 'none' }, up: 'glossy', down: 'matte' },
      breakup: { plain: 'colour breakup', words: 'very subtle blotches of hue, lightness and saturation at several scales, soft seams between the parts and faint growth rings (0 plain, 1 subtle)', range: [0, 2], group: 'colour', live: true, up: 'more breakup', down: 'plain colour' },
      midrib: { plain: 'midrib', words: 'a faint pale midrib down each blade, with fine veins leaving it', range: [0, 1], group: 'colour', live: true, when: { canopy: 'none' }, up: 'veined', down: 'plain blades' },
      // the pearl look: live, never a rebuild
      pearl: { plain: 'surface', words: 'the blades\' surface: the plain look, or pearlescent nacre with a gold rim and grooves (the shared pearl)', type: 'choice', options: [['0', 'Plain'], ['1', 'Pearl']], group: 'colour', live: true, when: { canopy: 'none' }, named: { 0: 'plain', 1: 'pearl' } },
      roleMix: { plain: 'blue-grey share', words: 'the share of blades in the second colour: 0 all ivory, 1 all blue-grey, a half alternating round the foot', range: [0, 1], group: 'colour', live: true, when: { canopy: 'none', pearl: '1' }, up: 'more blue-grey', down: 'more ivory' },
      tintA: { plain: 'ivory colour', words: 'the first blades\' nacre colour (the ivory and peach ones)', type: 'colour', group: 'colour', live: true, noun: 'ivory', when: { canopy: 'none', pearl: '1' } },
      tintB: { plain: 'slate colour', words: 'the second blades\' nacre colour (the blue-grey ones)', type: 'colour', group: 'colour', live: true, noun: 'slate', when: { canopy: 'none', pearl: '1' } },
      goldRim: { plain: 'gold rim', words: 'how bright the thin gold rim along every blade\'s edge is', range: [0, 1], group: 'colour', live: true, when: { canopy: 'none', pearl: '1' }, up: 'gilded edges', down: 'plain edges' },
      grooves: { plain: 'grooves', words: 'how many fine grooves run along each side of a blade', range: [0, 6], int: true, group: 'colour', live: true, when: { canopy: 'none', pearl: '1' }, up: 'more grooves', down: 'fewer grooves' },
      irid: { plain: 'iridescence', words: 'how strongly the pink, lilac and green glints slide over the blades as they turn', range: [0, 1], group: 'colour', live: true, when: { canopy: 'none', pearl: '1' }, up: 'iridescent', down: 'quiet sheen' } },
    groups: [...LBUNDLE_GROUPS.filter(([g]) => g !== 'seed'), ['colour', 'Colour'], ['crown', 'Crown shading']],
    presets, steps: [...LBUNDLE_STEPS, { id: 'look', title: 'Colour', words: 'the studio\'s materials: the trunk\'s streaks, the crown paling to the tips', ins: ['cluster'], keys: LOOKKEYS }],
    validate: fill,
    restore: bundleRestore,
    live,
    // LIVE AND FAITHFUL WHILE DRAGGING: a drag builds the real element, every strand and card, in the drag worker (the playground keeps one build in flight, the latest value waiting, the last finished build on screen). When the last full build took over 150 ms, a coarse pass of the SAME network (fewer sides, a coarser foot field) draws first and the full one follows unless a newer value is waiting (then it is stopped). Release reuses the drag's build of the same knobs.
    async build(k, { preview = false, frame: doFrame = false, signal, stale, partial } = {}) {
      const s = shapeOf(k), knobs = { lod: 0, ...s, ...(s.crownMode === 'baked' ? { bakeChunk: 1e9 } : {}),...(gpuDeform(k) ? { upLift: 0, upTwist: 0 } : {}) }, kk = JSON.stringify(knobs);
      const wrap = (r) => ({ tris: r.M.tris, ms: r.ms, hit: r.hit, apply: () => { live(k); const ready = apply(r, k, { frame: doFrame }); if (!preview) meter.measure(k.crownMode === 'baked' ? r : null); return ready; } });
      if (memo?.kk === kk) return wrap(memo.r);
      if (pend?.kk === kk) { try { return wrap(await pend.p); } catch (e) { if (e?.name !== 'AbortError') throw e; } }
      const key = !preview && isPreset(s) ? 'lbundle14:' + kk : null, W = preview ? PW : FW;
      // a newer value waiting stops a slow drag build (its worker is ended; the coarse pass stays on screen)
      const ctl = new AbortController(), off = () => ctl.abort(); signal?.addEventListener('abort', off, { once: true });
      const poll = preview && stale ? setInterval(() => { if (stale()) ctl.abort(); }, 40) : 0;
      try {
        if (preview && slow > 150) { const c = await W.run(coarseOf(knobs), null, ctl.signal); if (stale?.()) return wrap(c); partial?.(wrap(c)); }
        const p = W.run(knobs, key, ctl.signal); pend = { kk, p };
        const r = await p; memo = { kk, r }; if (!r.hit) slow = r.ms; return wrap(r);
      } finally { clearInterval(poll); signal?.removeEventListener('abort', off); if (pend?.kk === kk) pend = null; }
    },
    reframe: () => { if (tree?.r) frame(tree.r, tree.k); },
    /** the element as it stands: its preset's Library item, what it was made from (for Save as new element) */
    tree: () => tree, pearls: () => PRL,
  };
  return client;
}
