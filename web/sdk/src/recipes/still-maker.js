// still-maker.js: THE ONE STILL MAKER. A material that moves itself (positionNode) or cuts itself (maskNode, maskShadowNode) has ONE still twin, made here, cached in ONE WeakMap keyed by the source material; recipe-members.js stillOf, botany/whole-woods.js stillMaterial and still-member.js stillMaterialFor all delegate to it, so one source through any of them gives the same twin (one clone, one pipeline). stillCopy(m) -> the twin (m itself when there is nothing to drop) stillCopy(m, { keepMask }) -> the twin that keeps the cut-out (maskNode): the carpet flatten (stillOf) noteStill(twin, source) -> a still another maker built (disc-anemone, blossom, tip-members) joins this book and the listeners stillCopy(m, { oneSided }) -> the same twin, but a glass, glow or two sided source becomes an opaque one sided look-alike (still-member.js; a plain source gives the same twin as above) onStillMade(fn) -> fn(twin, source) runs when a twin is made (nostall.js prebuilds its pipeline then, instead of rescanning the scene every 5 s); returns the unsubscribe No THREE needed: the constants used are three's FrontSide 0 and NormalBlending 1.
const CORE = new WeakMap(), LISTEN = new Set(), FRONT = 0, NORMAL = 1;
export const stillStats = { made: 0, oneSided: 0 };
export const onStillMade = (fn) => { LISTEN.add(fn); return () => LISTEN.delete(fn); };
/** a still some other maker built by hand (a recipe's own stillMaterial, blossom's lpos puffs): it joins this maker's book (the source's twin when given) and the listeners hear it, so every -still is prebuilt by one rule */
export function noteStill(c, source = null) { if (!c) return c; if (source) { let e = CORE.get(source); if (!e) CORE.set(source, e = { base: undefined, keep: undefined, one: undefined }); if (e.base === undefined) e.base = c; } tell(c, source); return c; }
/** a recipe's own stillMaterial result: named -still (the one naming rule nostall matches) and noted */
export const madeStill = (m) => { if (m && !/-still$/.test(m.name || '')) m.name = (m.name || m.type || 'material') + '-still'; return noteStill(m); };
/** a mesh now draws a still (a mesh attach): nostall scans again soon */
export const markStillsDirty = () => { for (const f of LISTEN) { try { f(null, null); } catch (e) { /* never stops a build */ } } };
const tell = (c, m) => { stillStats.made++; for (const f of LISTEN) { try { f(c, m); } catch (e) { /* a listener never stops a build */ } } };
const clone = (m) => { const ud = m.userData; m.userData = {}; try { return m.clone(); } finally { m.userData = ud; } };   /* the source's userData (holding its own twin pointers) is not cloned into the twin */
/** a source that draws as glass or glow: what a still copy for the meshlet pipeline must make opaque */
export const isGlass = (m) => !!(m.transparent || m.transmission > 0 || m.depthWrite === false || (m.blending != null && m.blending !== NORMAL) || m.alphaHash || m.alphaToCoverage);
export const hasMotion = (m) => !!(m.positionNode || m.maskNode || m.maskShadowNode);
/** every asker also marks the stills dirty (a mesh is about to draw this twin: nostall looks again soon) */
export function stillCopy(m, o = {}) { const r = pick(m, o); if (r && r !== m) markStillsDirty(); return r; }
function pick(m, { oneSided = false, keepMask = false }) {
  if (!m || Array.isArray(m) || m.userData?.stillOf) return m;
  let e = CORE.get(m); if (!e) CORE.set(m, e = { base: undefined, keep: undefined, one: undefined });
  if (e.base === undefined) {
    if (!hasMotion(m)) e.base = m;
    else { const c = clone(m); c.positionNode = null; c.maskNode = null; c.maskShadowNode = null; c.name = (m.name || m.type || 'material') + '-still';
      const { carpetStill, still, ...keep } = m.userData ?? {}; c.userData = { ...keep, stillOf: m.uuid }; e.base = c; tell(c, m); }
  }
  if (keepMask && !oneSided) {   /* the carpet flatten (stillOf): only the sway and the shadow mask go, the cut-out (maskNode: cave fur and lace, blossom puffs, villa fades) stays */
    if (e.keep === undefined) { if (!m.maskNode || !hasMotion(m)) e.keep = e.base; else { const c = clone(m); c.positionNode = null; c.maskShadowNode = null; c.name = (m.name || m.type || 'material') + '-still'; const { carpetStill, still, ...keep } = m.userData ?? {}; c.userData = { ...keep, stillOf: m.uuid, keepMask: true }; e.keep = c; tell(c, m); } }
    return e.keep;
  }
  if (!oneSided) return e.base;
  if (e.one === undefined) {
    const side = m.side ?? FRONT, glass = isGlass(m);
    if (!glass && side === FRONT) e.one = e.base;
    else {
      const b = e.base, c = clone(b);
      if (glass) { c.transparent = false; c.opacity = 1; c.opacityNode = null; c.alphaTest = 0; c.alphaHash = false; c.alphaToCoverage = false; c.depthWrite = true; c.depthTest = true; c.blending = NORMAL;
        if ('transmission' in c) { c.transmission = 0; c.transmissionNode = null; c.thicknessNode = null; c.dispersionNode = null; c.attenuationDistance = Infinity; } }
      c.side = FRONT; c.name = (m.name || m.type || 'material') + '-still'; const still = m.userData?.still;   /* a fresh userData: the source's own is not carried (glass-stone's userData.glass is an object) */
      c.userData = { stillOf: m.uuid, twoSided: side !== FRONT, glass, ...(still ? { still } : {}), ...(m.userData?.kindPreset != null ? { kindPreset: m.userData.kindPreset } : {}), ...(m.userData?.kindDrawnH != null ? { kindDrawnH: m.userData.kindDrawnH } : {}) };   /* carpet-paint-2: the still twin is the same kind (kind-identity.js) */ stillStats.oneSided++; e.one = c; tell(c, m);
    }
  }
  return e.one;
}

/*
 * TWO RULES FOR THE WARM OF STILLS:
 * stillWarmOrder(scene, camera, { max })   the still twins that are LIKELY NEXT: visible, opaque meshes drawing a still (named -still or userData.stillOf), nearest the camera first, at most max (8).
 * The prebuild takes them in this order and compiles each into the live scene pass's own target and MRT.
 * swapStillWhenReady(mesh, twin, { ready, maxMs })   the mesh keeps drawing its ORIGINAL until ready(twin) says the twin's pipeline exists (the prebuild's answer: setStillReady(fn)), checked once a
 * frame, then swaps in one tick; after maxMs (10 s) it swaps anyway. Resolves true when swapped on ready, false on the time limit or when the mesh changed hands.
 * setStillReady(fn)                         the prebuild tells which twins are warm: fn(twin) -> boolean. Without one every twin is ready (the old immediate swap).
 */
let READY = () => true;
export const setStillReady = (fn) => { READY = typeof fn === 'function' ? fn : () => true; };
export const stillReady = (twin) => { try { return !!READY(twin); } catch { return true; } };
const isStill = (m) => !!m && !Array.isArray(m) && !m.transparent && (!!m.userData?.stillOf || /-still$/.test(m.name || ''));
export function stillWarmOrder(scene, camera, { max = 8 } = {}) {
  if (!scene?.traverse) return []; const e = camera?.matrixWorld?.elements, cx = e ? e[12] : 0, cy = e ? e[13] : 0, cz = e ? e[14] : 0, out = [], seen = new Set();
  scene.traverse((x) => { if (!x.isMesh || !isStill(x.material) || seen.has(x.material)) return; for (let p = x; p; p = p.parent) if (p.visible === false) return; seen.add(x.material);
    const w = x.matrixWorld?.elements; const d = w ? (w[12] - cx) ** 2 + (w[13] - cy) ** 2 + (w[14] - cz) ** 2 : 0; out.push({ mesh: x, material: x.material, d }); });
  out.sort((a, b) => a.d - b.d); return out.slice(0, max);
}
export function swapStillWhenReady(mesh, twin, { ready = stillReady, maxMs = 10000, now = () => (globalThis.performance?.now?.() ?? Date.now()), frame = null } = {}) {
  if (!mesh || !twin || mesh.material === twin) return Promise.resolve(true);
  const orig = mesh.material, t0 = now(), wait = frame ?? ((f) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(f) : setTimeout(f, 16)));
  stillStats.held = (stillStats.held ?? 0) + 1;
  return new Promise((res) => { const step = () => {
    if (mesh.material !== orig) { res(false); return; }
    if (ready(twin)) { mesh.material = twin; res(true); return; }
    if (now() - t0 > maxMs) { mesh.material = twin; stillStats.lateSwaps = (stillStats.lateSwaps ?? 0) + 1; res(false); return; }
    wait(step); }; step(); });
}
