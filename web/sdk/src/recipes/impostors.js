// impostors.js: OCTAHEDRAL IMPOSTORS for the shared LOD service. The trees' own impostor sheet (botany/treefield.js, 8 views in a ring) stays until the trees merge registers them here; this one is for every other kind the service holds. Build-time bake: a kind's bake runs when it registers. At register time each kind's finest level is rendered from N×N directions over the upper hemisphere (hemi-octahedral layout) into one shared atlas: albedo + coverage in one texture, object-space normal + depth in the other. At run time every kind's impostors are ONE indirect draw: a camera-facing quad per instance that picks the four nearest baked views, re-projects the view ray onto each view's plane with one step of depth parallax, and blends them. Albedo and normals go through the ordinary lit material, so impostors take the scene's sun, sky and shadows exactly like the real geometry. Method (no code taken): Ryan Brucks, "Octahedral Impostors" (shaderbits.com, 2018). Written from scratch (MIT).

import { qrot, qrotInv } from './cull.js';
import { tileWipe } from '../speed/tile-wipe.js';
import { reserveBytes, releaseBytes, retireLater } from '../speed/gpu-admit.js';   /* a grown atlas asks for its bytes, the old one goes after the frames that read it */
import { reallyDrawn, MISS_MAX } from '../speed/really-drawn.js';
import { marchOn, marchNodes, MARCH as MARCH_K } from './impostor-march.js';   /* the march in depth, after SamG's SmartImposter (MIT); the switch off is this file as before */

// hemi-octahedral map: direction with y >= 0  <->  uv in [0,1]²; the square's edge is the horizon
export function hemiOctEncode(d) {
  const s = Math.abs(d.x) + Math.abs(d.y) + Math.abs(d.z), px = d.x / s, pz = d.z / s;
  return [(px + pz) * 0.5 + 0.5, (px - pz) * 0.5 + 0.5];
}
export function hemiOctDecode(u, v, out) {
  const ax = u * 2 - 1, ay = v * 2 - 1, px = (ax + ay) * 0.5, pz = (ax - ay) * 0.5;
  return out.set(px, 1 - Math.abs(px) - Math.abs(pz), pz).normalize();
}

// quality: 'auto' (default) is 'full' above blendPixels on screen and 'fast' below; 'full' blends the 4 nearest views with 2 parallax steps (16 fetches); 'fast' uses the nearest view with one
// step (3 fetches); 'flat' is a cost floor for benchmarks only. depthWrite: per-pixel depth from the parallax hit
// (correct overlaps with neighbours, but switches off early depth rejection; measured +3.5 ms on 75k impostors).
export function createImpostors({ THREE, TSL, renderer, cull, nodes, U, uLevel, tile = 72, frames = 8, capacity = 25, parallax = true, bakeTris = 24e6, maxViews = 64, minCols = 0, onCard = () => {}, onNone = () => {},
  quality = 'auto', blendPixels = 28, depthWrite = false }) {
  const { Fn, If, uniform, float, int, vec2, vec3, vec4, max, min, abs, floor, clamp, normalize, cross, dot, select, mix,
    texture, mrt, diffuseColor, normalWorld, positionWorld, positionGeometry, normalLocal, cameraPosition, cameraViewMatrix,
    property, sign, length } = TSL;
  /*
 * THE ATLAS GROWS. cols stay, so a card keeps its cell; the shader reads the height from a uniform (uAtlasH).
 * it grows by a few rows when a cell is wanted and none is free, the pictures it has COPIED into the taller one: no card baked again, none missing for a
 * frame, near plants on it or not (grow). minCols: a small start is made wide, so it can grow far before it meets the largest texture (10 columns: 160 cards)
 */
  const N = frames, cols = Math.max(Math.ceil(Math.sqrt(capacity)), minCols | 0), cell = tile * N; let rows = Math.ceil(capacity / cols);
  const W = cols * cell; let H = rows * cell; const uAtlasH = uniform(H), bakedKinds = new Map();
  const maxDim = () => { try { return renderer.backend?.device?.limits?.maxTextureDimension2D ?? 8192; } catch { return 8192; } };
  const target = (w, h) => { const t = new THREE.RenderTarget(w, h, { count: 2, type: THREE.UnsignedByteType, depthBuffer: true, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); t.textures[0].name = 'output'; t.textures[1].name = 'nd'; return t; };
  let rt = target(W, H);
  // atlas, RGBA8 each: kind cell c at ((c % cols)·N·tile, ⌊c / cols⌋·N·tile), view (fx, fy) at tile offset (fx, fy) inside it.
  // Written by bake() (bakeMRT below), read by the impostor material (sampleAll, shadowAlpha):
  //   texA.rgb: Cd, albedo of the kind's finest level seen from that view, linear RGB 0..1
  //   texA.a:   Alpha, coverage, 0 = empty, 1 = surface
  //   texB.rgb: N, surface normal in the kind's own space, encoded n·0.5 + 0.5
  //   texB.a:   depth, surface offset along the view direction from the bound centre, (d / R)·0.5 + 0.5, 0..253/255; 255 = empty
  let texA = rt.textures[0], texB = rt.textures[1]; const srcA = texture(texA), srcB = texture(texB);   /* srcA, srcB: the one node each every read of the pictures goes through: a grown atlas is a new value, no new shader */
  let used = 0; const freeCells = [];   /* a kind that unregisters gives its cell back (release); the atlas filled up with cells nobody drew ( atlas full) */

  // ---- bake -------------------------------------------------------------------------------------------------------
  const B = { dir: uniform(new THREE.Vector3(0, 1, 0)), centre: uniform(new THREE.Vector3()), radius: uniform(1) };
  // three r186: inside a renderer.setMRT() output, normalWorld / normalView read as zero for these materials; the
  // geometry normal (the bake mesh sits at identity) is what gets written. Cards are flipped to face the view.
  // depth: 255 is reserved for empty texels (extra MRT attachments clear to alpha 1); surfaces store 0..253/255
  const nSrc = TSL.normalWorldGeometry;
  const nFace = nSrc.mul(select(dot(nSrc, B.dir).lessThan(0), float(-1), float(1)));
  const bakeMRT = mrt({
    output: vec4(diffuseColor.xyz, 1),
    nd: vec4(normalize(nFace).mul(0.5).add(0.5), clamp(dot(positionWorld.sub(B.centre), B.dir).div(B.radius).mul(0.5).add(0.5), 0, 253 / 255)),
  });
  const bakeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.001, 10), bakeScene = new THREE.Scene();
  const _d = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const basis = d => { if (Math.abs(d.y) > 0.999) _r.set(1, 0, 0); else _r.crossVectors(Y, d).normalize(); _u.crossVectors(d, _r); };

  /*
 * A CARD IS BAKED IN VIEWS, A FEW A FRAME. Each of its 64 views is a render pass with the whole atlas attached, so the bakes are paced by what the card feels: at most maxViews passes
 * (64 on a desktop card, 16 else) and bakeTris triangles a frame, whichever comes first, a card over as many frames as it takes. Paced by triangles alone the lighter levels let 67 cards into one frame, 8,576 passes
 * . One card at a time, the one whose nearest copy is nearest and in view first (kind.cardRank, lod-service.js askCard). A kind is `rebaking` until all its views are in: nothing reads its cell (the
 * kind's rows say it has no card, far-atlas.js skips it), so nothing half-baked is ever shown.
 * THE CLEARS ride in the views' own passes (loadOp): the depth with a card's first view (the views never overlap), the colour once in the atlas's life. A freed cell taken again still holds another plant's picture: each
 * view first wipes its own tile (a quad in the same pass); clearing by the pass would empty every other card, a WebGPU pass clears its whole attachment whatever the scissor
 */
  const jobs = new Map(), st = { cards: 0, frames: 0, views: 0, viewsMax: 0, trisMax: 0, lastViews: 0, lastTris: 0, wiped: 0, growMB: null, growRefused: 0, leftOut: 0, gaveUp: 0 }; let atlasGrew = 0, cur = null, virgin = true, wipe = null;
  const levelOf = (k) => k.levels[Math.min(k.opts?.impostor?.level ?? 0, k.levels.length - 1)], trisOf = (k) => k.tris?.[Math.min(k.opts?.impostor?.level ?? 0, (k.tris?.length ?? 1) - 1)] ?? 0;
  const queue = (c, kind, reuse) => { kind.rebaking = true; jobs.set(c, { c, kind, v: 0, reuse, mesh: null }); };
  /** rows of cells for all that wait at once (a quarter more, two at least, never twice while an old atlas still stands: old and new are the most there ever is): a taller target, cleared by one empty pass (its depth too: a card half baked goes on in it), the two pictures copied in, the shader's nodes given the new ones, the
   *  old target let go three drawn frames later (this frame's passes may still read it). Old and new stand together until then: st.growMB. The pass and the two copies count as three of this frame's bake passes. -> how many of them were spent, 0 when it could not grow */
  function grow(need) {
    const r2 = Math.min(Math.max(Math.ceil(need / cols), rows + Math.max(2, Math.ceil(rows / 4))), Math.floor(maxDim() / cell)); if (r2 <= rows) return 0;
    const H2 = r2 * cell, bytes = W * H2 * 12, was = W * H * 12; if (!reserveBytes('card atlas', bytes)) { st.growRefused++; return 0; }
    const n = target(W, H2), old = rt;
    try { const leave = enter(n); try { renderer.autoClear = renderer.autoClearColor = renderer.autoClearDepth = true; renderer.autoClearStencil = false; renderer.render(emptyScene, bakeCam); } finally { leave(); }
      if (!virgin) for (const i of [0, 1]) renderer.copyTextureToTexture(old.textures[i], n.textures[i]); }
    catch (e) { n.dispose(); releaseBytes('card atlas', bytes); st.growRefused++; console.warn('impostors: the atlas could not grow', e?.message ?? e); return 0; }
    const cost = virgin ? 1 : 3; virgin = false; retiring = true; rt = n; texA = n.textures[0]; texB = n.textures[1]; srcA.value = texA; srcB.value = texB; rows = r2; H = H2; uAtlasH.value = H; atlasGrew++; st.growMB = { from: Math.round(was / 1048576), to: Math.round(bytes / 1048576), both: Math.round((was + bytes) / 1048576) };
    const paid = held; held = bytes; retireLater(() => { retiring = false; old.dispose(); if (paid) releaseBytes('card atlas', paid); }, { frames: 3 });
    console.info('impostors: atlas grew to ' + W + ' x ' + H + ' (' + cols * rows + ' cells), its ' + bakedKinds.size + ' cards copied; ' + st.growMB.both + ' MB while both stand');
    return cost;
  }
  let held = 0, retiring = false; const emptyScene = new THREE.Scene(), wants = new Set();
  /** a card asked for: the kind waits (rebaking) until step() has a cell for it and its views are in; onNone(kind) when there is no cell to be had */
  function bake(kind) { kind.rebaking = true; kind.cell = -1; wants.add(kind); }
  /** cells for the kinds that wait, the nearest first; the atlas grows once for all of them -> the passes that took */
  function seat() {
    if (!wants.size) return 0; const have = () => freeCells.length + cols * rows - used; let cost = 0; if (have() < wants.size) { if (retiring) return 0; cost = grow(used - freeCells.length + wants.size); }
    for (const k of [...wants].sort((x, y) => (x.cardRank ?? 1e6) - (y.cardRank ?? 1e6))) { wants.delete(k); if (!have()) { k.rebaking = false; onNone(k); continue; } const reuse = freeCells.length > 0; k.cell = reuse ? freeCells.pop() : used++; queue(k.cell, k, reuse); }
    return cost;
  }
  const next = (wait) => { if (cur) return cur; const r = (J) => J.kind.cardRank ?? 1e6; for (const J of jobs.values()) if (!wait.has(J) && (!cur || r(J) < r(cur))) cur = J; return cur; };
  /*
 * A VIEW COUNTS WHEN IT WAS REALLY DRAWN. The no-stall layer drops a draw whose pipeline is still being made (nostall.js bigAsync), and the view was counted all the same: a card with empty tiles, the plant gone from afar for
 * good. three counts a draw only when it is encoded (info.render.drawCalls, WebGPUBackend.draw), so a view that left one out is drawn again next frame; the card's place in the queue goes on to the next one meanwhile. After MISS_MAX frames without a
 * picture the kind has no card (onNone: said, billed, asked for again)
 */
  const MISSES = 2, threw = (what, e) => { st.threw = (st.threw ?? 0) + 1; if (st.threw === 1) console.warn('impostors: a card could not be made (' + what + ')', e); };
  const wipeMesh = () => tileWipe(THREE, TSL, { name: 'impostors.wipe', nodes: mrt({ output: vec4(0, 0, 0, 0), nd: vec4(0, 0, 0, 1) }) });   /* speed/tile-wipe.js: the one wipe quad, the far-tree sheet's too */
  /** the renderer set for a bake into target t -> a function that puts everything back */
  function enter(t) {
    const was = { rt: renderer.getRenderTarget(), mrt: renderer.getMRT(), auto: renderer.autoClear, colour: renderer.autoClearColor, depth: renderer.autoClearDepth, stencil: renderer.autoClearStencil, clear: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), debug: U.debug.value };
    renderer.setRenderTarget(t); renderer.setMRT(bakeMRT); renderer.setClearColor(0x000000, 0); U.debug.value = 0;
    return () => { t.viewport.set(0, 0, t.width, t.height); t.scissor.set(0, 0, t.width, t.height); t.scissorTest = false; renderer.setMRT(was.mrt); renderer.setRenderTarget(was.rt); renderer.setClearColor(was.clear, was.alpha); renderer.autoClear = was.auto; renderer.autoClearColor = was.colour; renderer.autoClearDepth = was.depth; renderer.autoClearStencil = was.stencil; U.debug.value = was.debug; };
  }
  /** once a frame (lod-service.js update): the cards waiting, at most maxViews passes and bakeTris triangles, always one view -> how many cards are left */
  function step() {
    st.lastViews = st.lastTris = 0; if (!jobs.size && !wants.size) return 0; let views = 0, tris = 0; try { views = seat(); } catch (e) { threw('no cells', e); for (const k of [...wants]) { wants.delete(k); k.rebaking = false; onNone(k); } } const from = views; if (!jobs.size) return wants.size;
    const done = [], none = [], wait = new Set(), leave = enter(rt);
    try { for (let J = next(wait); J; J = next(wait)) { const n = trisOf(J.kind); if (views > from && (views >= maxViews || tris + n > bakeTris)) break; let whole = false; try { whole = view(J); } catch (e) { threw(J.kind.name, e); J.missed = Infinity; } views++; tris += n;   /* a view that throws ends its card at once: thrown on, it came back every frame, the card owed and the cover up for ever */
      if (!whole) { st.leftOut++; wait.add(J); cur = null; J.missed = (J.missed ?? 0) + 1; if (J.missed > MISS_MAX) { st.gaveUp++; none.push(J.kind); } if (wait.size >= MISSES) break; continue; } J.missed = 0;
      if (++J.v < N * N) continue; jobs.delete(J.c); cur = null; J.kind.rebaking = false; bakedKinds.set(J.c, J.kind); st.cards++; done.push(J.kind); } }
    finally { leave(); }
    st.frames++; st.views += views; st.lastViews = views; st.lastTris = tris; if (views > st.viewsMax) st.viewsMax = views; if (tris > st.trisMax) st.trisMax = tris;
    for (const k of none) { release(k.cell); k.cell = -1; k.rebaking = false; onNone(k); }
    for (const k of done) onCard(k, true); if (jobs.size || wants.size) try { globalThis.__speed?.onDemand?.wake?.(250); } catch (e) { /* no loop to keep awake */ } return jobs.size + wants.size;
  }
  /* one view of a card: its own pass, its own tile */
  function view(J) {
    const { kind, c, v } = J, fx = v % N, fy = Math.floor(v / N), R = kind.bs.radius, C = kind.bs.center, x = (c % cols) * cell + fx * tile, y = Math.floor(c / cols) * cell + fy * tile;
    if (!J.mesh) { const lv = levelOf(kind); J.mesh = new THREE.Mesh(lv.geometry, lv.material); J.mesh.userData.lodBakeKind = kind.index; J.mesh.frustumCulled = false; }
    bakeScene.add(J.mesh); if (J.reuse) { bakeScene.add(wipe ??= wipeMesh()); st.wiped++; }
    renderer.autoClear = v === 0; renderer.autoClearColor = virgin; renderer.autoClearDepth = true; renderer.autoClearStencil = false; virgin = false;
    Object.assign(bakeCam, { left: -R, right: R, top: R, bottom: -R, near: R * 0.001, far: R * 4 }); bakeCam.updateProjectionMatrix(); B.radius.value = R; B.centre.value.copy(C);
    hemiOctDecode(fx / (N - 1), fy / (N - 1), _d); basis(_d); bakeCam.position.copy(C).addScaledVector(_d, R * 2); bakeCam.up.copy(_u); bakeCam.lookAt(C); bakeCam.updateMatrixWorld(); B.dir.value.copy(_d);
    rt.viewport.set(x, y, tile, tile); rt.scissor.set(x, y, tile, tile); rt.scissorTest = true;
    try { return reallyDrawn(renderer, () => renderer.render(bakeScene, bakeCam), J.reuse ? 2 : 1); } finally { bakeScene.remove(J.mesh); if (J.reuse) bakeScene.remove(wipe); }
  }
  /** a kind that goes: its want, its card in the making or its cell */
  const drop = (kind) => { wants.delete(kind); kind.rebaking = false; release(kind.cell); };
  const release = (c) => { if (!(c >= 0) || c >= used || freeCells.includes(c)) return; const J = jobs.get(c); if (J) { jobs.delete(c); if (cur === J) cur = null; J.kind.rebaking = false; } bakedKinds.delete(c); freeCells.push(c); };

  // ---- run-time impostor -------------------------------------------------------------------------------------------
  const b0 = nodes.kRow(0);
  const centreV = nodes.position.add(qrot(TSL, nodes.q, b0.xyz.mul(nodes.scale)));
  // packed: vImpC (centre, pscale) and vImpP (px, radius, cell, rough), eight varyings to four, so the velocity MRT's fit under Apple's 16
  const vCS = TSL.vec4(centreV, nodes.scale).toVarying('vImpC'), vC = vCS.xyz, vS = vCS.w, vQ = nodes.q.toVarying('vImpQ');
  const pxV = b0.w.mul(nodes.scale).mul(2).mul(cull.U.projScale).div(max(length(centreV.sub(U.camMain)), float(0.001)));
  // vertex → fragment, per impostor instance (written here, read by sampleAll / shadowAlpha / the material nodes):
  // vImpC: P of the bound centre in world space, m · vImpQ: orient quaternion · vImpS: pscale · vImpPx: on-screen size of the
  // bound sphere, px (picks 'auto' quality) · vImpR: bound radius unscaled, m · vImpCell: atlas cell, 0..capacity-1 ·
  // vImpRough: rough, 0..1
  const vP4 = TSL.vec4(pxV, b0.w, nodes.kRow(3).z, nodes.kRow(2).w).toVarying('vImpP'), vPx = vP4.x, vR = vP4.y, vCell = vP4.z, vRough = vP4.w;
  const vGlow = nodes.kRow(3).w.toVarying('vImpGlow');   /* a glowing member bakes its emissive into the albedo; this much of it is drawn unlit again */

  const card = sign => Fn(() => {
    const C = centreV, R = b0.w.mul(nodes.scale);
    const toCam = cameraPosition.sub(C), dist = max(length(toCam), R.mul(1.05)).toVar();
    const f = normalize(toCam).toVar();
    // the card sits at the FRONT of the bound sphere (so ground in front of the object's centre can't cut it), sized to
    // still cover the sphere's silhouette from there; the true surface depth is written per pixel (depthNode)
    // shadow pass (sign -1): the card goes BEHIND the object instead, so it never shadows its own surface; moving it
    // along the light direction leaves its shadow on the ground exactly where it was
    const push = R.mul(0.98 * sign), Rw = R.mul(dist.sub(push)).div(dist).div(TSL.sqrt(float(1).sub(R.mul(R).div(dist.mul(dist))))).mul(1.06);
    const rr = select(abs(f.y).greaterThan(0.999), vec3(1, 0, 0), normalize(cross(vec3(0, 1, 0), f))).toVar();
    const uu = cross(f, rr);
    normalLocal.assign(f);
    return C.add(f.mul(push)).add(rr.mul(positionGeometry.x).add(uu.mul(positionGeometry.y)).mul(Rw));
  })();
  const positionNode = card(1), shadowCasterNode = card(-1);

  const P = { blend: uniform(1), parallax: uniform(parallax ? 1 : 0), blendPx: uniform(blendPixels) };    // debug ablations: 0 = nearest view only / no depth step
  const fN = float(N - 1), tileUV = vec2(tile / W, float(tile).div(uAtlasH)), halfTexel = vec2(0.5 / W, float(0.5).div(uAtlasH));
  const decode = uv => { const a = uv.mul(2).sub(1), px = a.x.add(a.y).mul(0.5), pz = a.x.sub(a.y).mul(0.5);
    return normalize(vec3(px, float(1).sub(abs(px)).sub(abs(pz)), pz)); };
  const atlasUV = (fi, uv) => {
    const c = vCell, cxy = vec2(c.mod(cols), floor(c.div(cols)));
    const origin = cxy.mul(N).add(fi).mul(tileUV);
    const local = clamp(vec2(uv.x, float(1).sub(uv.y)), 0, 1).mul(tileUV);
    return clamp(origin.add(local), origin.add(halfTexel), origin.add(tileUV).sub(halfTexel));
  };
  // camera + pixel ray in the kind's own space (relative to its bound centre, unscaled)
  const localRay = () => {
    const camL = qrotInv(TSL, vQ, cameraPosition.sub(vC)).div(vS).toVar();
    const pL = qrotInv(TSL, vQ, positionWorld.sub(vC)).div(vS);
    return { camL, v: normalize(pL.sub(camL)).toVar() };
  };
  const viewGrid = camL => {
    const D = normalize(vec3(camL.x, max(camL.y, float(0)), camL.z));
    const s = abs(D.x).add(abs(D.y)).add(abs(D.z)), px = D.x.div(s), pz = D.z.div(s);
    return vec2(px.add(pz), px.sub(pz)).mul(0.5).add(0.5).mul(fN);
  };
  const frameUV = (fi, camL, v, R, depthOff) => {
    const Df = decode(fi.div(fN)).toVar();
    const rr = select(abs(Df.y).greaterThan(0.999), vec3(1, 0, 0), normalize(cross(vec3(0, 1, 0), Df)));
    const uu = cross(Df, rr);
    const denom = min(dot(v, Df), float(-1e-4));
    const t = depthOff.sub(dot(camL, Df)).div(denom);
    const h = camL.add(v.mul(t));
    const uv = vec2(dot(h, rr), dot(h, uu)).div(R.mul(2)).add(0.5);
    uv.rayT = t; return uv;
  };

  // per-fragment results of sampleAll: impAlbedo = Cd.rgb + Alpha (0..1), impNormal = N in world space (unit),
  // impDepth = clip-space depth of the parallax hit (0..1), read by colorNode/normalNode/maskNode/depthNode
  const impA = property('vec4', 'impAlbedo'), impN = property('vec3', 'impNormal'), impD = property('float', 'impDepth');
  const sampleAll = Fn(() => {
    const { camL, v } = localRay();
    const g = viewGrid(camL), f0 = clamp(floor(g), 0, N - 2).toVar(), w0 = clamp(g.sub(f0), 0, 1), w = mix(TSL.round(w0), w0, P.blend).toVar();
    const col = vec3(0).toVar(), alpha = float(0).toVar(), nrm = vec3(0).toVar(), tSum = float(0).toVar();
    // explicit level 0 (the atlas has no mips): allowed inside the per-instance branch below, where implicit-LOD
    // sampling is not
    const tex = (t, uv) => texture(t, uv).level(0);
    const accumulate = blend => {
      const views = blend ? [[0, 0], [1, 0], [0, 1], [1, 1]] : [[0, 0]], steps = blend ? 2 : 1;
      for (const [dx, dy] of views) {
        const fi = blend ? f0.add(vec2(dx, dy)) : clamp(floor(g.add(0.5)), 0, N - 1);
        const wt = blend ? (dx ? w.x : float(1).sub(w.x)).mul(dy ? w.y : float(1).sub(w.y)) : float(1);
        let uv = frameUV(fi, camL, v, vR, float(0));
        for (let it = 0; it < steps; it++) {    // fixed-point steps of depth parallax
          const e = tex(srcB, atlasUV(fi, uv)).w;
          const d0 = select(e.greaterThan(254 / 255), float(0), e.mul(2).sub(1)).mul(vR).mul(P.parallax);
          uv = frameUV(fi, camL, v, vR, d0);
        }
        const inside = uv.x.greaterThan(0).and(uv.x.lessThan(1)).and(uv.y.greaterThan(0)).and(uv.y.lessThan(1));
        const auv = atlasUV(fi, uv).toVar();
        const a = tex(srcA, auv), nd = tex(srcB, auv);
        const ca = select(inside, a.w, float(0)).mul(wt);
        col.addAssign(a.xyz.mul(ca)); alpha.addAssign(ca); tSum.addAssign(uv.rayT.mul(ca)); nrm.addAssign(nd.xyz.mul(2).sub(1).mul(ca));
      }
    };
    // 'auto': blend four views only while the impostor is big on screen; small ones take the nearest view
    if (quality === 'auto') If(vPx.greaterThan(P.blendPx), () => accumulate(true)).Else(() => accumulate(false));
    else accumulate(quality === 'full');
    impN.assign(normalize(qrot(TSL, vQ, nrm.add(vec3(0, 1e-4, 0)))));
    // depth of the blended surface point (falls back to the card where nothing was hit)
    const hitL = camL.add(v.mul(tSum.div(max(alpha, float(1e-4)))));
    const hitW = vC.add(qrot(TSL, vQ, hitL.mul(vS)));
    const clip = TSL.cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(hitW, 1)));
    impD.assign(select(alpha.greaterThan(0.01), clip.z.div(clip.w), TSL.depth));
    return vec4(col.div(max(alpha, float(1e-4))), alpha);
  });
  // shadow pass: silhouette from the single nearest view (no parallax) — cheap and close enough for a shadow
  const shadowAlpha = Fn(() => {
    const { camL, v } = localRay();
    const fi = clamp(floor(viewGrid(camL).add(0.5)), 0, N - 1);
    const uv = frameUV(fi, camL, v, vR, float(0));
    return texture(srcA, atlasUV(fi, uv)).w;
  });

  /*
 * THE MARCH IN DEPTH (impostor-march.js). Each pixel picks one of the three views around the eye by chance (weights to the fourth power), marches
 * that view's baked depth (texB.a; 255 empty) in fixed steps from the box entry, and writes the hit's depth. One view's colour and normal, no blend. Switch off (marchOn): sampleAll as before
 */
  const MARCH = marchOn(), MN = MARCH ? marchNodes(TSL) : null;
  const sampleMarch = Fn(() => {
    const { camL, v } = localRay(), tex = (t, uv) => texture(t, uv).level(0);
    const fi = MN.pickFrame(viewGrid(camL), N, MN.dither(TSL.fract(vCell.mul(0.618))));
    const Df = decode(fi.div(fN)).toVar(), rr = select(abs(Df.y).greaterThan(0.999), vec3(1, 0, 0), normalize(cross(vec3(0, 1, 0), Df))).toVar(), uu = cross(Df, rr).toVar();
    const { A, B } = MN.frameSpace(camL, v, vec3(0), vR, Df, rr, uu), tt = MN.clipBox(A, B);
    const M = MN.march({ A, B, t0: tt.x, t1: tt.y, height: (uv) => { const e = tex(srcB, atlasUV(fi, uv)).w; return vec2(e.mul(2).sub(1), select(e.lessThan(254 / 255), float(1), float(0))); }, cover: (uv) => tex(srcA, atlasUV(fi, uv)).w, big: vPx.greaterThan(MARCH_K.maxPx) });   /* over maxPx on screen: the plain read */
    const ok = M.hit.and(tt.x.lessThan(tt.y)).toVar(), auv = atlasUV(fi, M.s.xy).toVar(), a = tex(srcA, auv), nd = tex(srcB, auv);
    impN.assign(normalize(qrot(TSL, vQ, nd.xyz.mul(2).sub(1).add(vec3(0, 1e-4, 0)))));
    const hitW = vC.add(qrot(TSL, vQ, camL.add(v.mul(M.t)).mul(vS))), clip = TSL.cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(hitW, 1)));
    impD.assign(select(ok, clip.z.div(clip.w), TSL.depth));
    return vec4(min(a.xyz.div(max(a.w, float(1e-4))), vec3(1)), select(ok, float(1), float(0)));
  });
  const flat = Fn(() => { impN.assign(normalize(cameraPosition.sub(vC))); impD.assign(TSL.depth); return vec4(0.1, 0.2, 0.05, 1); });
  class ImpostorMaterial extends THREE.MeshStandardNodeMaterial {
    // the sample is needed by setupDepth (when there is a depth buffer) or else first by setupDiffuseColor: run it once
    ensure(builder) { if (builder.__impSampled !== this) { impA.assign(quality === 'flat' ? flat() : MARCH ? sampleMarch() : sampleAll()); builder.__impSampled = this; } }
    setupDepth(builder) { this.ensure(builder); return super.setupDepth(builder); }
    setupDiffuseColor(builder) { this.ensure(builder); super.setupDiffuseColor(builder); }
  }
  const material = new ImpostorMaterial({ metalness: 0 });
  material.positionNode = positionNode;
  material.colorNode = vec4(nodes.debugColour(impA.xyz.mul(nodes.tint), impN), 1);
  material.emissiveNode = impA.xyz.mul(nodes.tint).mul(vGlow);
  material.normalNode = normalize(cameraViewMatrix.mul(vec4(impN, 0)).xyz);
  material.roughnessNode = vRough;
  // three r186 reuses material.depthNode in the shadow pass, where impD is never assigned (it read 0 = at the light and
  // shadowed everything): only the lit material writes the reconstructed depth
  if (depthWrite || MARCH) material.depthNode =Fn((_, builder) => (builder.material === material ? impD : TSL.depth))();
  material.castShadowPositionNode = shadowCasterNode;
  // shadows are looked up where the view ray crosses the object's centre plane, not on the card in front of it. (The
  // sampled surface point is assigned too late for this hook in r186: it read zero and shadowed everything.) That
  // point is never behind the caster card, which sits a radius behind the centre, so impostors don't shadow themselves.
  material.receivedShadowPositionNode = Fn(() => {
    const v = normalize(positionWorld.sub(cameraPosition)), n = normalize(cameraPosition.sub(vC));
    return cameraPosition.add(v.mul(dot(vC.sub(cameraPosition), n).div(min(dot(v, n), float(-1e-4)))));
  })();
  material.shadowSide = THREE.DoubleSide;     // the card faces the light in the shadow pass; three's default would cull it
  material.maskNode = impA.w.greaterThan(0.5).and(nodes.keep);
  material.maskShadowNode = shadowAlpha().greaterThan(0.5).and(nodes.keep);

  const geo = new THREE.PlaneGeometry(2, 2);
  geo.setIndirect(cull.buffers.argsAttr, cull.IMP * 5 * 4);
  cull.setArgs(cull.IMP, geo.index.count);
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = 'impostors';
  mesh.userData.lodLevel = 4;

  return { release, drop, step, get owed() { return jobs.size + wants.size; }, /** a card is being made, or wanted for the first time (one refused before and only asked for again is not: it may never come) */ get busy() { if (jobs.size) return true; for (const k of wants) if (!k.cardAgain) return true; return false; }, /** the bakes: most passes and triangles a frame, the last frame's, cards done; limits */ get pace() { return { ...st, owed: jobs.size + wants.size, maxViews, bakeTris }; }, /** the atlas on the card: two RGBA8 pictures and the depth it is drawn with */ get mb() { return (W * H * 12) / 1048576; }, get cellsUsed() { return used - freeCells.length; }, get grew() { return atlasGrew; }, bake, mesh, material, get atlas() { return rt; }, P, quality, depthWrite: depthWrite || MARCH, march: MARCH, get texA() { return texA; }, get texB() { return texB; }, tile, frames: N, cols, get rows() { return rows; }, get size() { return [W, H]; },
    dispose() { rt.dispose(); if (held) releaseBytes('card atlas', held); geo.dispose(); material.dispose(); wipe?.geometry.dispose(); wipe?.material.dispose(); } };
}
