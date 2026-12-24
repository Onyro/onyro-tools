// tiers-cards.js: the FAR RING of the detail tiers: impostor cards baked at load from the SAME recipes. The same method as the botany trees' impostors (botany/treefield.js): every variant is drawn from 8 sides into one render target (the baked loop of tiers-baked.js at its first frame, lit by white ambient light so the sheet holds albedo and coverage), and a billboard that turns to the camera shows the two nearest views, lit by the scene's real lights through a spherical normal, with the scene's fog on top. One instanced draw for every card, whatever their number; the CPU culls them (frustum, distance) each frame. const sheet = createCardSheet(ctx, { tile: 96, slots: 24 }); sheet.bake(slot, object3D, E, cy) -> 8 views of the object (half extent E, looking at height cy) const cards = createCards(ctx, sheet, 4000); cards.set([{ x, y, z, yaw, slot, E, tint }]); each frame: cards.cull(frustum, camPos, maxDist)
export function createCardSheet(ctx, o = {}) {
  const { THREE, renderer } = ctx, TS = o.tile ?? 96, SLOTS = o.slots ?? 24, W = TS * 8, H = TS * SLOTS;
  const rt = new THREE.RenderTarget(W, H, { samples: o.samples ?? 4, depthBuffer: true, type: THREE.HalfFloatType, generateMipmaps: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter });
  rt.texture.name = 'tier-cards'; rt.scissorTest = true;
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 600); scene.add(new THREE.AmbientLight(0xffffff, Math.PI));
  const sheet = { rt, TS, SLOTS, used: 0, cleared: false, ms: 0 };
  /** 8 views of `obj` (anything the renderer can draw, standing at the origin on y = 0) into the row `slot`; E = half the tile's world size, the view looks at height cy */
  sheet.bake = (slot, obj, E, cy, afterEach) => {
    const t0 = performance.now(), sc = new THREE.Color(), sa = renderer.getClearAlpha(); renderer.getClearColor(sc); const ac = renderer.autoClear, parent = obj.parent;
    renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0);
    if (!sheet.cleared) { rt.scissorTest = false; rt.viewport.set(0, 0, W, H); renderer.clear(true, true, false); sheet.cleared = true; }
    renderer.autoClear = false; rt.scissorTest = true; scene.add(obj); cam.left = -E; cam.right = E; cam.top = E; cam.bottom = -E; cam.updateProjectionMatrix();
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2, el = 0.2, d = 120;
      cam.position.set(Math.sin(a) * Math.cos(el) * d, cy + Math.sin(el) * d, Math.cos(a) * Math.cos(el) * d); cam.lookAt(0, cy, 0); cam.updateMatrixWorld();
      const x = k * TS, y = (SLOTS - 1 - slot) * TS; rt.viewport.set(x, y, TS, TS); rt.scissor.set(x, y, TS, TS); afterEach?.(k); renderer.render(scene, cam);
    }
    scene.remove(obj); parent?.add(obj); renderer.autoClear = ac; renderer.setRenderTarget(null); renderer.setClearColor(sc, sa); rt.viewport.set(0, 0, W, H); sheet.ms += performance.now() - t0;
  };
  sheet.dispose = () => rt.dispose();
  return sheet;
}

/** The billboards: one instanced quad, instance = iPos (x, y of the CENTRE, z, yaw) + iAux (slot, half extent, 0, tint). */
export function createCards(ctx, sheet, capacity, o = {}) {
  const { THREE, TSL, wind, renderer } = ctx, { Fn, attribute, float, vec2, vec3, mix, normalize, dot, length, max, clamp, floor, fract, sqrt, atan: atan2, pow, texture, positionGeometry, varyingProperty, transformNormalToView, cameraPosition, mod, smoothstep } = TSL;
  const mk = (type, name) => ({ w: varyingProperty(type, name), r: varyingProperty(type, name) });
  const vUV0 = mk('vec2', 'cUV0'), vUV1 = mk('vec2', 'cUV1'), vMix = mk('float', 'cMix'), vN = mk('vec3', 'cN'), vT = mk('float', 'cTint');
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.9, metalness: 0, side: THREE.DoubleSide }); mat.name = 'tier-cards';
  const TS = sheet.TS, inset = 1 - 3 / TS, SL = sheet.SLOTS, blend = o.blend ?? [140, 320];
  mat.positionNode = Fn(() => {
    const iPos = attribute('iPos', 'vec4'), iAux = attribute('iAux', 'vec4'), g = positionGeometry, O = iPos.xyz, yaw = iPos.w, slot = iAux.x, E = iAux.y;
    const toCam = cameraPosition.sub(O), dxz = normalize(vec3(toCam.x, 0, toCam.z).add(vec3(1e-5, 0, 0))), right = vec3(dxz.z, 0, dxz.x.negate()), up = vec3(0, 1, 0);
    const hh = g.y.mul(0.5).add(0.5), g0 = wind.at(O.add(vec3(0, 4, 0))), bend = g0.mul(pow(hh, 1.7).mul(0.03).mul(clamp(E.mul(2).div(12), 0.3, 1.6))).mul(vec3(1, 0.2, 1));
    const world = O.add(right.mul(g.x.mul(E))).add(up.mul(g.y.mul(E))).add(bend);
    const phi = atan2(toCam.x, toCam.z).sub(yaw), t = fract(phi.div(Math.PI * 2)).mul(8), k0 = floor(t), f = fract(t), k1 = mod(k0.add(1), 8), fs = smoothstep(0.3, 0.7, f);
    const dist = length(toCam), far = smoothstep(blend[0], blend[1], dist), pu = g.x.mul(0.5).add(0.5).mul(inset).add((1 - inset) / 2), pv = hh.mul(inset).add((1 - inset) / 2);
    const uvOf = (k) => vec2(k.add(pu).div(8), float(SL - 1).sub(slot).add(float(1).sub(pv)).div(SL));
    vUV0.w.assign(uvOf(k0)); vUV1.w.assign(uvOf(k1)); vMix.w.assign(fs.mul(float(1).sub(far))); vT.w.assign(iAux.w);
    const nl = vec3(g.x.mul(0.95), g.y.mul(0.85).sub(0.05), sqrt(max(float(1).sub(g.x.mul(g.x).mul(0.9)).sub(g.y.mul(g.y).mul(0.6)), 0.12))), toC = normalize(toCam);
    vN.w.assign(normalize(right.mul(nl.x).add(up.mul(nl.y)).add(toC.mul(nl.z))));
    return world;
  })();
  const tex = sheet.rt.texture, s0 = texture(tex, vUV0.r), s1 = texture(tex, vUV1.r), p = mix(s0, s1, vMix.r), a = p.a, albedo = p.rgb.div(max(a, 0.02));
  mat.colorNode = albedo.mul(float(1).add(vT.r.sub(0.5).mul(0.3))); mat.alphaToCoverage = true; mat.alphaTest = 0.4; mat.transparent = false; mat.opacityNode = a;
  mat.normalNode = transformNormalToView(normalize(vN.r));
  const quad = new THREE.InstancedBufferGeometry(); quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3)); quad.setIndex([0, 1, 2, 1, 3, 2]); quad.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
  const iP = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4), iA = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4); iP.setUsage(THREE.DynamicDrawUsage); iA.setUsage(THREE.DynamicDrawUsage);
  quad.setAttribute('iPos', iP); quad.setAttribute('iAux', iA); quad.instanceCount = 0;
  const mesh = new THREE.Mesh(quad, mat); mesh.frustumCulled = false; mesh.name = 'tier-far-cards'; mesh.visible = false; void renderer;   /* no draw until cull() finds a card (a scene with no far cards kept one empty draw) */
  const cards = { mesh, mat, list: [], count: 0, nVis: 0,
    capacity, set(list, len = list.length) { cards.list = list; cards.count = Math.min(len, capacity); },   /* the list is kept, not copied (the infinite ring passes its pooled list each crossing); cull reads the first count */
    cull(frustum, cam, maxDist = 1e9, sph = new THREE.Sphere()) {
      const L = cards.list, pa = iP.array, aa = iA.array; let v = 0;
      for (let i = 0; i < cards.count && v < capacity; i++) { const c = L[i], dx = c.x - cam.x, dz = c.z - cam.z; if (dx * dx + dz * dz > maxDist * maxDist) continue; sph.center.set(c.x, c.y + c.E, c.z); sph.radius = c.E * 1.45; if (!frustum.intersectsSphere(sph)) continue;
        const k = v * 4; pa[k] = c.x; pa[k + 1] = c.y + c.E; pa[k + 2] = c.z; pa[k + 3] = c.yaw; aa[k] = c.slot; aa[k + 1] = c.E; aa[k + 2] = 0; aa[k + 3] = c.tint ?? 0; v++; }
      quad.instanceCount = v; iP.needsUpdate = true; iA.needsUpdate = true; cards.nVis = v; mesh.visible = v > 0; return v;
    },
    dispose() { mesh.removeFromParent(); quad.dispose(); mat.dispose(); },
  };
  return cards;
}
