// rehearse.js. THE FIRST SHADER WRITES THE SAME TEXT AS THE SECOND. three keeps every laid-out Fn (its noises, our barkWarp) in one store a renderer (NodeBuilder.buildFunctionNode).
// The first shader to call one builds its body in the middle of its own build, which moves that shader's own lines about; every later build finds it in the store. So a warm-up wrote one text, the first
// drawn frame another, and the driver compiled the whole shader again inside that frame (the bark, 60 KB: 2.4 to 3 s, once a browser). rehearse() builds each material's text once and throws it away: no
// GPU object, no lights and no shadows (all it leaves is three's own small shared-uniform records). Without lights nothing would read the normal, so the thrown-away output reads it. After it the warm-up writes the text the frame will ask for.
//   rehearse(renderer, scene, camera, meshes) -> { built, failed, ms }      a build that fails is left to the real one, which reports it
import { vec4, normalView } from 'three/tsl';
const SEEN = new WeakMap();
export function rehearse(renderer, scene, camera, meshes) {
  const t0 = performance.now(), out = { built: 0, failed: 0, ms: 0 }, make = renderer?.backend?.createNodeBuilder; if (!make) return out;
  let seen = SEEN.get(renderer); if (!seen) SEEN.set(renderer, (seen = new WeakMap()));
  for (const o of meshes) for (const m of [].concat(o.material)) {
    if (!m?.isNodeMaterial || m.transparent || seen.get(m) === m.version) continue; seen.set(m, m.version);
    try { const b = make.call(renderer.backend, o, renderer); b.scene = scene; b.camera = camera; b.material = m; b.context.material = m; b.context.getOutput = (c) => c.add(vec4(normalView, 0).mul(0)); b.build(); out.built++; } catch (e) { out.failed++; out.why ??= String(e?.message ?? e).slice(0, 160); }
  }
  out.ms = Math.round(performance.now() - t0); return out;
}
