// Fine lit threads: stamens, filaments and sprays drawn as camera-facing lines at least about a pixel wide, from a base colour to a pale tip, growing out with their flower. The same idea as the Filament strands, small. const t = createThreads(env, lines, o) lines = [{ pts: [[x, y, z],...], r (m), c0: [r, g, b], c1: [r, g, b] (linear-ish 0..1 sRGB), delay (0..1) }] scene.add(t.mesh); t.setStart(g) g as the botany instances' grow value (wind time + 1 when the flower starts; 0 = grown; < 0 = hidden) env = { THREE, TSL, wind }; o = { growDur: botany's U.growDur (a uniform node) or seconds, minPx: 0.8 } One shader for every thread on a page, one draw per flower that has threads; WGSL is deterministic (no per-flower graphs).
export function createThreads(env, lines, o = {}) {
  const { THREE, TSL } = env, { Fn, attribute, uniform, float, vec4, mix, clamp, max, min, step, length, normalize, cross, smoothstep, positionGeometry, cameraPosition, cameraProjectionMatrix, screenSize, modelWorldMatrix, modelWorldMatrixInverse, varyingProperty } = TSL;
  let nv = 0, ni = 0; for (const l of lines) { nv += l.pts.length * 2; ni += (l.pts.length - 1) * 6; }
  const P = new Float32Array(nv * 3), TN = new Float32Array(nv * 4), AT = new Float32Array(nv * 4), C0 = new Float32Array(nv * 3), C1 = new Float32Array(nv * 3), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let v = 0, q = 0;
  const lin = (c) => c.map((x) => Math.pow(x, 2.2));
  for (const [li, l] of lines.entries()) {
    const n = l.pts.length, v0 = v, c0 = lin(l.c0), c1 = lin(l.c1 ?? l.c0), sd = ((li * 0.6180339) % 1);
    for (let k = 0; k < n; k++) {
      const a = l.pts[Math.max(0, k - 1)], b = l.pts[Math.min(n - 1, k + 1)], t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], tl = Math.hypot(t[0], t[1], t[2]) || 1;
      for (const side of [-1, 1]) { P.set(l.pts[k], v * 3); TN.set([t[0] / tl, t[1] / tl, t[2] / tl, side], v * 4); AT.set([k / (n - 1), l.r * (1 - 0.35 * k / (n - 1)), l.delay ?? 0, sd], v * 4); C0.set(c0, v * 3); C1.set(c1, v * 3); v++; }
    }
    for (let k = 0; k < n - 1; k++) { const a = v0 + k * 2, b = a + 1, c = a + 2, d = a + 3; I[q++] = a; I[q++] = c; I[q++] = b; I[q++] = b; I[q++] = c; I[q++] = d; }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aTan', new THREE.BufferAttribute(TN, 4)); g.setAttribute('aT', new THREE.BufferAttribute(AT, 4));
  g.setAttribute('aC0', new THREE.BufferAttribute(C0, 3)); g.setAttribute('aC1', new THREE.BufferAttribute(C1, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nv * 3).fill(0.577), 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  const U = { g: uniform(0), dur: typeof o.growDur === 'object' && o.growDur?.isNode ? o.growDur : uniform(o.growDur ?? 4.5), minPx: uniform(o.minPx ?? 1.0) };
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }), vA = varyingProperty('vec4', 'thA');
  m.alphaToCoverage = true; m.alphaTest = 0.02; m.transparent = false;
  m.positionNode = Fn(() => {
    const A = attribute('aTan', 'vec4'), B = attribute('aT', 'vec4'), along = B.x, r0 = B.y, delay = B.z;
    // the thread grows out after its flower has opened (time from the plant's own grow value), its tip a short taper behind the growing end
    const isPos = step(1e-4, U.g), gg = clamp(env.wind.U.time.sub(U.g.sub(1)).div(U.dur), 0, 1), prog = mix(float(1), clamp(gg.sub(0.62).sub(delay.mul(0.25)).div(0.3), 0, 1), isPos).mul(step(-1e-4, U.g)).toVar('thP');
    const grow = clamp(prog.sub(along).div(0.08).add(1), 0, 1).mul(step(along, prog.add(1e-4))).mul(step(1e-4, prog)), r = r0.mul(grow);
    const wp = modelWorldMatrix.mul(vec4(positionGeometry, 1)).xyz.toVar('thW'), tw = normalize(modelWorldMatrix.mul(vec4(A.xyz, 0)).xyz), toCam = cameraPosition.sub(wp), dist = max(length(toCam), 1e-4);
    const side = normalize(cross(tw, toCam)), px = dist.mul(2).div(max(cameraProjectionMatrix.element(1).y.mul(screenSize.y), 1e-3)), rr = max(r, px.mul(U.minPx).mul(step(1e-7, r)));
    vA.assign(vec4(along, r.div(max(rr, 1e-7)), delay, B.w));
    return modelWorldMatrixInverse.mul(vec4(wp.add(side.mul(rr.mul(A.w))), 1)).xyz;
  })();
  // a base colour to a pale tip with a brighter bead at the very end; a thread thinner than a pixel covers less of it (alpha to coverage)
  const along = vA.x, tipK = smoothstep(0.62, 1, along), bead = smoothstep(0.93, 0.985, along);
  const col = mix(attribute('aC0', 'vec3'), attribute('aC1', 'vec3'), tipK).mul(float(1.1).add(bead.mul(0.6)));
  m.colorNode = vec4(col, min(vA.y, 1));
  m.opacityNode = min(vA.y.mul(1.4), 1);
  m.name = 'botany-threads';
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.name = 'flower-threads';
  return { mesh, U, setStart(gv) { U.g.value = gv; }, count: lines.length, dispose() { g.dispose(); m.dispose(); mesh.removeFromParent(); } };
}
