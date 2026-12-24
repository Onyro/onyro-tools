// filament-cup-check.js: Open /play.html?play=component-filament-cup&filamentcuptest=1 and, once the element stands, it steps the playground through the level ladder (near, mid, far) and the four variations, and reports: built (triangles and build ms a level), every part drawn (rim, disc, stalk, free strands: partId counts on the drawn geometry, the mesh visible), the material meshlet-clean (sdk/src/speed/meshlet-rules.js), WGSL size and compile ms of one fresh pipeline, and the median frame ms over 90 frames a level. The result is window.FILAMENT_CUP_CHECK and one console line '[filament cup check]'; it also runs from the console: (await import('/sdk/src/recipes/filament-cup-check.js')).run()
import { meshletMaterialWhy } from '../speed/meshlet-rules.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const frames = (n) => new Promise((res) => { const t = []; let last = performance.now(); const f = (now) => { t.push(now - last); last = now; if (t.length < n) requestAnimationFrame(f); else res(t.slice(5)); }; requestAnimationFrame(f); });
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? +s[s.length >> 1].toFixed(2) : null; };
function drawn(H) { let m = null; H.group.traverse((o) => { if (o.isMesh && o.geometry?.attributes?.partId) m = o; }); return m; }
async function until(H, test, ms = 20000) { const t0 = performance.now(); while (performance.now() - t0 < ms) { const m = drawn(H); if (m && test(m)) return m; await wait(60); } return null; }

export async function run() {
  const L = window.LIBPLAY; if (!L?.pg || !L.H) return { ok: false, why: 'the playground is not open on the filament cup' };
  await L.pg.ready; const H = L.H, pg = L.pg, out = { ok: true, levels: {}, presets: {}, fails: [] }, fail = (w) => { out.ok = false; out.fails.push(w); };
  for (const [d, name] of [[0, 'near'], [1, 'mid'], [2, 'far']]) {
    const t0 = performance.now(); pg.set('detail', d, { commit: true });
    const m = await until(H, (x) => x.geometry.userData.level === name); if (!m) { fail(name + ': not built'); continue; }
    const ms = Math.round(performance.now() - t0), P = m.geometry.attributes.partId.array, counts = [0, 0, 0, 0]; for (let i = 0; i < P.length; i++) counts[P[i] | 0]++;
    const parts = { rim: counts[0], disc: counts[1], stalk: counts[2], free: counts[3] }; for (const k of ['rim', 'disc', 'stalk']) if (!parts[k]) fail(name + ': no ' + k + ' drawn');
    if (!m.visible) fail(name + ': hidden');
    const why = meshletMaterialWhy(m.material); if (why) fail(name + ': material refused on meshlets: ' + why);
    const f = await frames(95), info = H.renderer.info?.render ?? {};
    out.levels[name] = { tris: m.geometry.userData.tris, buildMs: m.geometry.userData.ms, landMs: ms, vertsWithPart: parts, frameMs: median(f), drawCalls: info.drawCalls ?? null, triangles: info.triangles ?? null };
  }
  pg.set('detail', 0, { commit: true }); await until(H, (x) => x.geometry.userData.level === 'near');
  /* one fresh pipeline: the element's material with one distinct constant, so the compile is real (three caches identical code) */
  try {
    const m = drawn(H), mat = m.material.clone(); mat.emissiveNode = m.material.emissiveNode.add(H.TSL.float(1e-7 * (1 + Math.random())));
    const probe = new H.THREE.Mesh(m.geometry, mat); probe.position.copy(m.position); H.group.add(probe);
    const t0 = performance.now(); await H.renderer.compileAsync(probe, H.camera, H.scene); out.compileMs = Math.round(performance.now() - t0);
    try { const s = await H.renderer.debug?.getShaderAsync?.(H.scene, H.camera, probe); if (s) out.wgslKB = +(((s.vertexShader?.length ?? 0) + (s.fragmentShader?.length ?? 0)) / 1024).toFixed(1); } catch { out.wgslKB = null; }
    H.group.remove(probe); mat.dispose();
  } catch (e) { out.compileMs = null; out.compileWhy = String(e?.message ?? e); }
  for (const p of ['Tall', 'Compact', 'Young', 'Mature', 'Filament cup']) {
    const before = drawn(H)?.geometry; pg.load(p); const m = await until(H, (x) => x.geometry !== before); if (!m) { fail(p + ': not built'); continue; }
    m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox; out.presets[p] = { tris: m.geometry.userData.tris, heightCm: +((b.max.y - b.min.y) * 100).toFixed(1), widthCm: +((b.max.x - b.min.x) * 100).toFixed(1), frameMs: median(await frames(45)) };
  }
  window.FILAMENT_CUP_CHECK = out; console.log('[filament cup check]', JSON.stringify(out)); return out;
}
let started = false;
export async function autoRun() {
  if (started) return; started = true;
  for (let i = 0; i < 300 && !window.LIBPLAY?.pg; i++) await wait(200);
  try { await run(); } catch (e) { window.FILAMENT_CUP_CHECK = { ok: false, why: String(e?.message ?? e) }; console.warn('[filament cup check]', e); }
}
