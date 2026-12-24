// disc-anemone-test.js: THE DISC ANEMONE'S PAGE CHECK. Mounted by the element's pageTest (coral/index.js) on <app>/play.html?play=component-disc-anemone&discanemonetest=1 await window.__discAnemoneTest.run({ presets?, frames? }) draws in a scene of its own on the playground's renderer and returns, per preset: levels hero, mid, far: triangles, build ms, drew (the renderer's triangle count for that draw), frame ms (the median of `frames` renders, GPU work awaited) parts per level: every part (rim, ribbons, dome, trunk, roots) has triangles in the drawn geometry shader WGSL KB and modules the first draw made the device compile, and its ms meshlet the still material against sdk/src/speed/meshlet-rules.js (ok or the reason); the moving one is the only one with a positionNode live a colour and a glow change did not rebuild the mesh; a shape change did ok every level drew, every part is there, the still material is clean
import * as D from './disc-anemone.js';
const median = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)] ?? 0;

export function install(H) {
  if (globalThis.__discAnemoneTest || !H?.renderer) return;
  async function run(o = {}) {
    const { THREE, TSL, renderer } = H, R = await import('../speed/meshlet-rules.js'), frames = o.frames ?? 12, out = { presets: {}, errors: [] };
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 1.5, 0.1, 400); scene.add(new THREE.HemisphereLight(0xbfd8e0, 0x203030, 1.2)); const sun = new THREE.DirectionalLight(0xffffff, 2.5); sun.position.set(4, 8, 3); scene.add(sun);
    const dev = renderer.backend?.device, done = async () => { try { await dev?.queue?.onSubmittedWorkDone?.(); } catch (e) { /* no queue */ } };
    const draw = async () => { const t = performance.now(); renderer.render(scene, cam); await done(); return performance.now() - t; }, tri = () => renderer.info?.render?.triangles ?? 0;
    try {
      for (const pid of o.presets ?? Object.keys(D.PRESETS)) {
        const row = (out.presets[pid] = { levels: {}, parts: {}, shader: {}, meshlet: {}, live: {}, ok: false }), K = D.normalize(D.PRESETS[pid].knobs);
        cam.position.set(K.discDiameter * 1.5, K.height * 1.1, K.discDiameter * 1.5); cam.lookAt(0, K.height * 0.55, 0);
        /* the shader bill of the first draw: every module the device makes while this one appears */
        let kb = 0, mods = 0; const csm = dev?.createShaderModule?.bind(dev); if (csm) dev.createShaderModule = (d) => { if (typeof d?.code === 'string') { kb += d.code.length / 1024; mods++; } return csm(d); };
        const mv = D.create({ THREE, TSL, renderer, params: K }); scene.add(mv.object);
        const c0 = performance.now(); await draw(); row.shader = { firstDrawMs: Math.round(performance.now() - c0), wgslKB: +kb.toFixed(1), modules: mods }; if (csm) dev.createShaderModule = csm;
        for (const lv of D.LEVEL_KEYS) {
          mv.setLevel(lv); mv.update(0.016, cam); await draw(); const st = mv.stats(), want = st.levels[lv]?.tris ?? 0, drawn = tri(), ms = []; for (let i = 0; i < frames; i++) ms.push(await draw());
          row.levels[lv] = { tris: want, drawn, drew: want > 0 && drawn >= want * 0.98, frameMs: +median(ms).toFixed(2), buildMs: st.levels[lv]?.ms ?? null };
          const parts = mv.mesh.geometry.userData.parts ?? {}; row.parts[lv] = Object.fromEntries(D.PARTS.map((p) => [p, parts[p]?.[2] ?? 0]));
        }
        mv.setLevel('hero'); const g0 = mv.mesh.geometry; mv.set({ rimTip: '#ffffff', glow: 3 }); await draw(); row.live.lookKeptMesh = mv.mesh.geometry === g0; mv.set({ ribbonCount: 24 }); await draw(); row.live.shapeRebuilt = mv.mesh.geometry !== g0;
        const still = D.discMaterial(THREE, TSL, K, { still: true }), sm = new THREE.Mesh(D.discGeometry(THREE, K, 2), still); sm.position.set(0, 0, -K.discDiameter * 1.4); scene.add(sm); await draw();
        row.meshlet = { still: R.meshletMaterialWhy(still) || 'ok', stillSolidRoute: R.solidRefusedNode(still) || 'ok', stillMoves: !!still.positionNode, movingSways: !!mv.material.positionNode };
        row.ok = D.LEVEL_KEYS.every((l) => row.levels[l].drew && D.PARTS.every((p) => row.parts[l][p] > 0)) && row.meshlet.still === 'ok' && !row.meshlet.stillMoves && row.live.lookKeptMesh && row.live.shapeRebuilt;
        scene.remove(sm); sm.geometry.dispose(); still.userData.disc?.dispose?.(); mv.dispose();
      }
    } catch (e) { out.errors.push(String(e?.stack ?? e).slice(0, 400)); }
    out.ok = !out.errors.length && Object.values(out.presets).length > 0 && Object.values(out.presets).every((r) => r.ok);
    out.gpu = await import('../speed/device-tier.js').then((M) => M.deviceReady(renderer)).then((d) => (d.vendor || d.architecture ? { vendor: d.vendor, architecture: d.architecture, cls: d.cls } : null)).catch(() => null);   /* r187 keeps no backend.adapter */
    globalThis.__discAnemoneTest.last = out; console.log('[discanemonetest]', JSON.stringify(out)); return out;
  }
  globalThis.__discAnemoneTest = { run, last: null };
  console.info('[discanemonetest] window.__discAnemoneTest.run() ready');
}
