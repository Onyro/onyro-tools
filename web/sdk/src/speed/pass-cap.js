// pass-cap.js: THE MOST A ONE-OFF WHOLE-SCENE PASS MAY DRAW. @part pass-cap: a triangle cap for one-off scene renders from a second camera (sky occlusion's top-down heights, probes, bakes), worst case counted (full detail x copies) A render of the whole scene from another camera (sky-occlusion.js's top-down heights after settle) reaches every mesh in it. Under r187's meshlet pipeline a kind whose clusters are still being made, or a list past maxInstances, is drawn by the REGULAR pipeline at full detail (MeshletDrawingPipeline.js _waitingGeometry, maxInstances): a disc anemone is 101,664 triangles a copy, so one such pass over the mixed valley could reach hundreds of millions of triangles in one submit and hang the card (rule 1: about 50 ms a submit). One pass is one submit, it cannot be split; so each mesh is counted at its worst (its geometry's triangles x its copies) and: a mesh over meshCap is left out of the pass (a carpet's members, a whole wood); the rest are taken while the pass's sum stays under passCap; past it, the rest are left out too. capPass(meshes, { meshCap, passCap }) -> { keep: [mesh], drop: [mesh], tris, worst } worstTris(mesh) -> number
export const PASS_CAP = { meshCap: 2e6, passCap: 12e6 };   /* a whole-scene one-off pass: about 12 M triangles at most, one mesh at most 2 M */
export const PASS_STATS = (globalThis.__passCap ??= { passes: 0, dropped: 0, worstKept: 0, worstDropped: 0 });

/** a mesh's triangles at full detail times its copies (an instanced mesh's count; a batched mesh's whole geometry) */
export function worstTris(o) {
  const g = o?.geometry; if (!g) return 0;
  const idx = g.index, pos = g.attributes?.position, n = idx ? idx.count : (pos?.count ?? 0), dr = g.drawRange, per = Math.floor(Math.min(n, dr && Number.isFinite(dr.count) ? dr.count : n) / 3);
  const copies = Number.isFinite(o.userData?.worstCopies) ? Math.max(0, o.userData.worstCopies | 0) : o.isInstancedMesh || o.count > 1 ? Math.max(0, o.count | 0) : 1;   /* a mesh of the LOD service draws by the GPU's count (geometry.indirect) and has no count of its own: at worst its list's capacity (lod-service.js layout: every row of its kind); it read as one copy */
  return per * copies;
}

/** meshes (in the order the pass met them) -> which to draw: none over meshCap, and the sum under passCap */
export function capPass(meshes, { meshCap = PASS_CAP.meshCap, passCap = PASS_CAP.passCap } = {}) {
  const keep = [], drop = []; let tris = 0, worst = 0;
  for (const o of meshes) { const t = worstTris(o); if (t > meshCap || tris + t > passCap) { drop.push(o); if (t > PASS_STATS.worstDropped) PASS_STATS.worstDropped = t; continue; } keep.push(o); tris += t; if (t > worst) worst = t; }
  PASS_STATS.passes++; PASS_STATS.dropped += drop.length; if (worst > PASS_STATS.worstKept) PASS_STATS.worstKept = worst;
  return { keep, drop, tris, worst };
}
