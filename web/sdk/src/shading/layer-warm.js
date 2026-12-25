// layer-warm.js. A SHADER CHANGE NEVER BLOCKS A FRAME: the new variant is compiled off the frame first, in the scene pass's own context, while the old look stays drawn; then it is swapped in one frame, and because the new WGSL is the same text three finds the programs and the pipeline it already made (Pipelines: programs keyed by the shader string, pipelines by programs + render state), so the swap builds nodes (tens of ms) and no driver compile. warmObjects(ctx, objects) compileAsync of objects not drawn yet (a group, a mesh), in ctx.target()'s render target and MRT, through lens/slice-pace.js budgetedCompile (the one warm path: it awaits the meshlet pipeline's async prepare BEFORE setting the target, swaps in the plain pipeline for the call, and keeps the page's target as the output; run 3 set the target around compileAsync itself, the prepare's await lost it, the twin compiled for the canvas: a 7 s frame at the swap and 8 validation errors) and the compile guard; a transparent object is never compiled (CLAUDE.md): false, the caller re-keys as before. ctx { renderer, scene, camera, target?: () => ({ rt, mrt }) }. Resolves when every pipeline is made. rekeyWarm(ctx, list) the re-keys of a material set: each drawn material gets a TWIN (mat.clone(), setup(twin): the new nodes), proxies of its drawn meshes (same geometry, instancing, shadows, matrix) compile the twin; then each live re-key runs (setup(mat), needsUpdate) and the twins are disposed 3 frames later (after the live draws hold the pipelines). A re-key whose material is not drawn runs at once. installLayerWarm(ctx) registers rekeyWarm for this page (globalThis[Symbol.for('lens.layerWarm')]); a run waits for 0) }
import { guardCompileAsync } from '../speed/compile-guard.js';
import { budgetedCompile } from '../lens/slice-pace.js';
import { rehearse } from './rehearse.js';

const ST = (globalThis.__layerWarm ??= { runs: 0, warmMs: 0, lastMs: 0, proxies: 0, live: 0, failed: 0, pending: 0, last: null });
const frames = (n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); if (typeof requestAnimationFrame === 'function') requestAnimationFrame(f); else r(); });

/** compile objects off the frame in the drawn pass's context (its target and MRT); the renderer's target, MRT and transparent flag are put back before this returns its promise */
export async function warmObjects(ctx, objects) {
  const { renderer: r, scene, camera } = ctx; if (!r?.compileAsync || !scene || !camera || !objects) return false;
  let clear = true; objects.traverse?.((o) => { if (o.isMesh && [].concat(o.material).some((m) => m?.transparent)) clear = false; }); if (!clear) return false;
  /* ctx.target(): one target or a list, one per pass the objects draw in ({ rt, mrt, name, admit(material) }: a pass that draws only some materials with their own shader). Each is compiled in turn
     through the one lock; the meshes a pass does not admit are hidden for its compile (they are not drawn: proxies or a build not yet shown) */
  { const L = []; objects.traverse?.((o) => { if (o.isMesh) L.push(o); }); const q = rehearse(r, scene, camera, L), T = (ST.rehearsed ??= { built: 0, failed: 0, ms: 0 }); T.built += q.built; T.failed += q.failed; T.ms += q.ms; T.why ??= q.why; }   /* each text written once and thrown away, so the warm-up writes the one the frame asks for */
  guardCompileAsync(r); const ts = [].concat(ctx.target?.() ?? {}); ST.pending++; ST.passes ??= {};
  try {
    for (const t of ts) {
      const off = []; if (t.admit) objects.traverse?.((o) => { if (o.isMesh && o.visible && ![].concat(o.material).some((m) => m && t.admit(m))) { o.visible = false; off.push(o); } });
      let any = !t.admit; if (!any) objects.traverse?.((o) => { if (o.isMesh && o.visible) any = true; });
      try { if (any) { await budgetedCompile(r, objects, camera, scene, { target: t.rt ?? null, ...(t.mrt !== undefined ? { mrt: t.mrt } : {}), name: 'layer warm' }); const k = t.name ?? 'pass'; ST.passes[k] = (ST.passes[k] ?? 0) + 1; } }
      finally { for (const o of off) o.visible = true; }
    }
    return true;
  } finally { ST.pending = Math.max(0, ST.pending - 1); }
}

/** a stand-in of a drawn mesh for the compile: its geometry, instancing (the same count: three's instance path and so the WGSL depend on it), shadows, layers and world matrix */
export function proxyOf(THREE, m, mat) {
  let p; if (m.isInstancedMesh) { p = new THREE.InstancedMesh(m.geometry, mat, m.count); p.instanceMatrix = m.instanceMatrix; if (m.instanceColor) p.instanceColor = m.instanceColor; p.count = m.count; }
  else p = new THREE.Mesh(m.geometry, mat);
  p.matrixAutoUpdate = false; p.matrix.copy(m.matrixWorld); p.matrixWorld.copy(m.matrixWorld); p.frustumCulled = false; p.castShadow = m.castShadow; p.receiveShadow = m.receiveShadow;
  p.layers.mask = m.layers.mask; p.renderOrder = m.renderOrder; p.userData = m.userData; p.name = 'layer-warm proxy';
  return p;
}

/** the drawn meshes of each re-keyed material, one proxy per geometry and instancing (at most 12 a material) */
function proxiesFor(THREE, scene, mat, twin) {
  const seen = new Set(), out = [];
  scene.traverse((o) => { if (!o.isMesh || o.material !== mat || out.length >= 12) return; const k = (o.geometry?.uuid ?? '') + (o.isInstancedMesh ? ':i' + o.count : ''); if (seen.has(k)) return; seen.add(k); out.push(proxyOf(THREE, o, twin)); });
  return out;
}

/** the re-keys of a shader change, compiled first: see the header */
export async function rekeyWarm(ctx, list) {
  const { THREE, scene } = ctx, now = [], jobs = [], t0 = performance.now(); ST.runs++; ST.pending++;
  try {
    for (const f of list) {
      if (!f?.mat || typeof f.setup !== 'function' || !THREE || !scene) { now.push(f); continue; }
      let twin = null;
      try { twin = f.mat.clone(); const proxies = proxiesFor(THREE, scene, f.mat, twin); if (!proxies.length) { twin.dispose(); now.push(f); continue; } f.setup(twin); jobs.push({ f, twin, proxies }); }
      catch (e) { ST.failed++; console.warn('[layer-warm] twin:', e?.message ?? e); try { twin?.dispose(); } catch (e2) { /* gone */ } now.push(f); }   /* review LOW: a twin that cannot be made re-keys at once */
    }
    for (const f of now) { ST.live++; f(); }   /* not drawn on this page (or no twin): nothing to keep; it builds when first drawn */
    if (!jobs.length) return { warmed: 0, live: now.length };
    const grp = new THREE.Group(); for (const j of jobs) for (const p of j.proxies) grp.add(p); ST.proxies += grp.children.length;
    let ok = false;
    try {
      try { ok = await warmObjects(ctx, grp); } catch (e) { ST.failed++; console.warn('[layer-warm] the warm compile failed; re-keying anyway:', e?.message ?? e); }
      ST.lastMs = Math.round(performance.now() - t0); ST.warmMs += ST.lastMs; ST.last = { at: Math.round(t0), ms: ST.lastMs, materials: jobs.map((j) => j.f.mat.name || j.f.mat.type), proxies: grp.children.length, ok };
      for (const j of jobs) j.f();   /* the live materials: the same WGSL, so the warmed programs and pipelines are found; the old look was drawn until this frame */
      await frames(3);
    } finally { for (const j of jobs) { for (const p of j.proxies) grp.remove(p); try { j.twin.dispose(); } catch (e) { /* gone */ } } }   /* review LOW: the twins always go */
    return { warmed: jobs.length, live: now.length, ms: ST.lastMs, ok };
  } finally { ST.pending = Math.max(0, ST.pending - 1); }
}

/*
 * the first move to the far view of the beech showed no frame for 9 s): a new item's every drawable, its hidden detail levels and far cards
 * included, compiled off the frame before it is shown (the playground's build, behind its loading state). One stand-in per pipeline: a material with a geometry layout (its attributes, index,
 * instancing); a see-through material is never compiled here (drawn a frame instead). Returns { proxies, ms, ok, release() }; window.__layerWarm.subject the last.
 * The stand-ins keep their compiled render objects (three's, subscribed to the lights and the shared materials) until release(): call it when the item is replaced or disposed, never
 * earlier (that would undo the warm). release() sends each stand-in a 'dispose' event (three drops its render objects); never stand-in.dispose(): an instanced one shares instanceMatrix.
 * window.__layerWarm.standins: the stand-ins not yet released
 */
export async function warmSubject(ctx, root, { cap = 64 } = {}) {
  const { THREE } = ctx; if (!root?.traverse) return null; const t0 = performance.now(), seen = new Set(), g = new THREE.Group(); g.name = 'layer-warm subject';
  root.traverse((o) => { if (!(o.isMesh && !o.isPoints && !o.isLine) || g.children.length >= cap) return; const ms = [].concat(o.material); if (!ms.length || ms.some((m) => !m || m.transparent)) return;
    const G = o.geometry, lay = Object.keys(G?.attributes ?? {}).sort().map((k) => k + G.attributes[k].itemSize + (G.attributes[k].isInstancedBufferAttribute ? 'i' : '')).join(',') + (G?.index ? ':x' : '') + (o.isInstancedMesh ? ':I' : '') + (G?.isInstancedBufferGeometry ? ':IG' : '');
    const k = ms.map((m) => m.uuid).join('+') + '/' + lay + '/' + o.side; if (seen.has(k)) return; seen.add(k); const p = proxyOf(THREE, o, o.material); p.visible = true; g.add(p); });
  if (!g.children.length) return { proxies: 0, ms: 0, ok: true, release() {} };
  let ok = false; try { ok = await warmObjects(ctx, g); } catch (e) { console.warn('[layer warm] subject:', e?.message ?? e); }
  const held = [...g.children]; g.clear(); ST.standins = (ST.standins ?? 0) + held.length; let done = false;
  const r = { proxies: held.length, ms: Math.round(performance.now() - t0), ok, release() { if (done) return; done = true; for (const p of held) { try { p.dispatchEvent({ type: 'dispose' }); } catch (e) { /* gone */ } } ST.standins = Math.max(0, ST.standins - held.length); held.length = 0; } };
  ST.subject = { proxies: r.proxies, ms: r.ms, ok }; return r;
}

export function installLayerWarm(ctx) { const W = (list) => rekeyWarm(ctx, list); globalThis[Symbol.for('lens.layerWarm')] = W; return W; }
