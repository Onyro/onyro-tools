// many-lights.js: MANY SMALL LIGHTS ON A HARD BUDGET. One light set any scene kind uses: hundreds to thousands of small point lights (a radius in metres, a colour, an intensity), culled to the view on the GPU, the nearest and brightest first, at most `budget` shaded a frame, binned into a clustered grid (Forward+, as three's addons/lighting/ClusteredLighting.js in r186, which this follows; its lights come from Light objects on the CPU, ours from GPU buffers, so a light can ride a member's sway without the CPU ever seeing its position). Every lit material in the scene takes them with no change of its own. const LS = createLightSet({ THREE, TSL, renderer }, { budget: 1024 }) LS.install() (renderer.lighting: one recompile of the scene's materials) LS.uninstall() LS.add({ position, colour, intensity, radius }) -> id LS.remove(id) LS.clear() a fixed light (a lantern, a test light) LS.ride({ points, matrices, sway, colour, intensity, radius }) -> rider lights on member points (a tendril tip, a frond tip) that follow the member's own vertex sway: points Float32Array (x, y, z, v) per light, in the space the member's sway works in (a plain Mesh: its local space; an InstancedMesh: the instance-transformed space) matrices Float32Array 16 per light (Matrix4.elements), that space to world; sway(p, v, t) the SAME TSL function the member's vertex shader calls (coral-look.js swayAt), run here in a compute pass each frame from the instance data, so the light sits on the tip as drawn. rider.setMatrices(arr) when the member moves. LS.fromFlow(flow, { count, intensity, radius }) -> rider a light on each of the first `count` points of a Flowing light (terrain/flow-light.js); the rest stay emissive only LS.addRecord(rec) -> id LS.setRecord(id, rec) a light of any kind: a 7 vec4 record of local-lights.js (point, spot, rect, disc; room box), world space sharedLightSet(env, o) -> the page's one set (the night look, the scene's lamps and placed lights share it: one renderer.lighting) LS.set({ budget, soft, gain }) LS.onFrame(fn(dt, camera)) await LS.probe() -> { sources, inView, shaded, budget, drops, localLum } LS.knobs LIGHT_SET_SCHEMA Falloff: colour x intensity / (d^2 + soft^2), windowed to 0 at the radius (Frostbite's window), so a light grazing a surface never burns to a point. The passes run in the lights node's updateBefore (as three's clustered node does), once per frame and camera: feed (riders, flow), score (frustum, bucket by brightness at the eye), threshold (one thread walks the buckets), compact (the chosen into the frame's list, view space), cluster clear, count (each light into the clusters its sphere truly touches), prefix sum (3 small passes), fill (packed lists, one pool). Fragment: its cluster's list only. 16x9x24 clusters (screen fractions, a near slice to 1 m, log slices beyond), the exact sphere-box test, packed lists; the Node test bins 2,000 lights with 0 overflow and 0 misses against brute force, where the old 96x54x24 grid with 32 slots dropped 77% of the light at lit points. probe() adds maxPerCluster, poolNeeded. Not here yet (next steps): shadows from point lights, fire, caves, god rays, a metered exposure (night.js estimates it from the light).

import { CLUSTER_DEFAULTS } from './clusters.js';

const LUMW = [0.2126, 0.7152, 0.0722];
export const LIGHT_SET_SCHEMA = {
  budget: { type: 'integer', default: 1024, min: 0, max: 4096, desc: 'how many small lights are shaded a frame at most (the nearest and brightest in view first)', words: ['more lights', 'fewer lights', 'light budget'], tier: 'more', group: 'lights' },
  soft: { type: 'number', default: 0.25, min: 0.02, max: 2, desc: 'how soft a light is close up, m (no burnt point where it grazes a surface)', words: ['soft glow', 'hard light'], tier: 'expert', group: 'lights' },
  gain: { type: 'number', default: 1, min: 0, max: 8, desc: 'how bright every small light is', words: ['brighter glows', 'dimmer glows'], tier: 'essential', group: 'lights' },
};

export function createLightSet(env, o = {}) {
  const { THREE, TSL, renderer } = env;
  const { Fn, If, Loop, Break, uniform, float, int, uint, vec3, vec4, instancedArray, storage, instanceIndex, atomicAdd, atomicLoad, atomicStore, max, min, clamp, floor, log2, log, dot, abs, sqrt, normalize, screenUV, positionView, mix, smoothstep, positionWorld, cameraViewMatrix, cross, select } = TSL;
  /*
 * the cluster grid: GX x GY screen tiles as fractions of the screen x NZ depth slices (slice 0 is [near, zNear], the rest log-spaced to far), packed lists from one pool
 * (count, prefix sum, fill: a cluster holds as many lights as touch it, nothing dropped while the pool holds); the rules and their Node test:
 */
  const [GX, GY, NZ] = o.grid ?? [CLUSTER_DEFAULTS.nx, CLUSTER_DEFAULTS.ny, CLUSTER_DEFAULTS.nz], NCL = GX * GY * NZ, ZNEAR = o.zNear ?? CLUSTER_DEFAULTS.zNear;
  const CAP = o.capacity ?? 8192, BMAX = o.budgetMax ?? 4096, NB = 128, POOL = o.pool ?? NCL * CLUSTER_DEFAULTS.poolPer, SCANB = 256, NSB = Math.ceil(NCL / SCANB), SHADEMAX = o.shadeMax ?? 512;
  const K = { budget: LIGHT_SET_SCHEMA.budget.default, soft: LIGHT_SET_SCHEMA.soft.default, gain: 1, ...(o.knobs ?? {}) };

  // ---------------------------------------------------------------- buffers
  const SA = instancedArray(CAP, 'vec4').setName('lsSrcA');   /* xyz world position, w radius (0 = off) */
  const SB = instancedArray(CAP, 'vec4').setName('lsSrcB');   /* rgb colour x intensity, w kind (0 point, 1 spot, 2 rect, 3 disc: local-lights.js) */
  const SC = instancedArray(CAP * 5, 'vec4').setName('lsSrcC');   /* rows 2 to 6 of a local light's record (direction and cones, area axes and size, the room box); 0 for a plain point */
  const BK = instancedArray(CAP, 'uint').setName('lsBucket');
  const HI = instancedArray(NB, 'uint').setName('lsHist').toAtomic();
  const ST = instancedArray(8, 'uint').setName('lsStats').toAtomic();   /* 0 in view, 1 chosen, 2 threshold-bucket count, 3 pairs past the pool, 4 light at the eye x1e5, 5 most lights in one cluster, 6 pool needed */
  const TH = instancedArray(2, 'uint').setName('lsThresh');
  const LA = instancedArray(BMAX, 'vec4').setName('lsLightA');   /* view-space position, radius */
  const LB = instancedArray(BMAX * 7, 'vec4').setName('lsLightB');   /* 7 vec4 a chosen light: world position + radius, rgb + kind, then SC's five rows */
  const CC = instancedArray(NCL, 'uint').setName('lsClusterN').toAtomic();
  const CCr = storage(CC.value, 'uint', NCL).toReadOnly().setName('lsClusterNr');
  const CF = instancedArray(NCL, 'uint').setName('lsClusterFill').toAtomic();
  const OF = instancedArray(NCL, 'uint').setName('lsClusterOff');
  const OFr = storage(OF.value, 'uint', NCL).toReadOnly().setName('lsClusterOffr');
  const SB2 = instancedArray(NSB, 'uint').setName('lsScanBlocks');
  const CL = instancedArray(POOL, 'uint').setName('lsClusterL');
  const u = {
    n: uniform(0, 'uint'), budget: uniform(K.budget, 'uint'), V: uniform(new THREE.Matrix4()), p00: uniform(1), p11: uniform(1), near: uniform(0.1), far: uniform(1000),
    zNear: uniform(ZNEAR), logK: uniform(1), soft: uniform(K.soft), gain: uniform(K.gain), time: uniform(0),
  };
  /* clusters.js sliceOf, sliceEdge, clusterBox, boxDist2, line for line */
  const sliceOf = (d) => TSL.select(d.lessThan(u.zNear), int(0), clamp(int(floor(log(d.div(u.zNear)).mul(u.logK))).add(1), int(1), int(NZ - 1)));
  const sliceEdge = (s) => TSL.select(s.lessThanEqual(int(0)), u.near, TSL.select(s.greaterThanEqual(int(NZ)), u.far, u.zNear.mul(TSL.exp(float(s.sub(1)).div(u.logK)))));
  const boxDist2 = (cx, cy, cz, p) => {
    const d0 = sliceEdge(cz).toVar(), d1 = sliceEdge(cz.add(1)).toVar();
    const ax = float(cx).div(GX).mul(2).sub(1), bx = float(cx.add(1)).div(GX).mul(2).sub(1), ay = float(1).sub(float(cy.add(1)).div(GY).mul(2)), by = float(1).sub(float(cy).div(GY).mul(2));
    const lo = vec3(min(ax.mul(d0), ax.mul(d1)).div(u.p00), min(ay.mul(d0), ay.mul(d1)).div(u.p11), d0), hi = vec3(max(bx.mul(d0), bx.mul(d1)).div(u.p00), max(by.mul(d0), by.mul(d1)).div(u.p11), d1);
    const q = max(max(lo.sub(p), vec3(0)), p.sub(hi)); return dot(q, q);
  };

  // ---------------------------------------------------------------- the passes
  const cClear = Fn(() => { const i = instanceIndex; atomicStore(HI.element(i), uint(0)); If(i.lessThan(uint(8)), () => { atomicStore(ST.element(i), uint(0)); }); })().compute(NB).setName('lsClear');
  const viewOf = (p) => u.V.mul(vec4(p, 1)).xyz;
  const cScore = Fn(() => {
    const i = instanceIndex;
    If(i.lessThan(u.n), () => {
      const a = SA.element(i).toVar(), b = SB.element(i).toVar(), r = a.w, lum = dot(b.xyz, vec3(...LUMW)).mul(u.gain).toVar(), vp = viewOf(a.xyz).toVar(), d = vp.z.negate();
      const sx = abs(vp.x).mul(u.p00).sub(d).div(sqrt(u.p00.mul(u.p00).add(1))), sy = abs(vp.y).mul(u.p11).sub(d).div(sqrt(u.p11.mul(u.p11).add(1)));
      const seen = r.greaterThan(0).and(lum.greaterThan(1e-5)).and(d.add(r).greaterThan(u.near)).and(d.sub(r).lessThan(u.far)).and(sx.lessThanEqual(r)).and(sy.lessThanEqual(r));
      BK.element(i).assign(uint(0));
      If(seen, () => {
        const s = lum.mul(r).mul(r).div(dot(vp, vp).add(r.mul(r))), bk = uint(clamp(floor(log2(max(s, 1e-12)).mul(4).add(64)), 0, NB - 1)).toVar();
        BK.element(i).assign(bk.add(1)); atomicAdd(HI.element(bk), uint(1)); atomicAdd(ST.element(0), uint(1));
      });
    });
  })().computeKernel([64]).setName('lsScore');
  const cThresh = Fn(() => {
    const acc = uint(0).toVar(), T = uint(0).toVar(), q = u.budget.toVar();
    Loop({ start: int(0), end: int(NB), type: 'int', condition: '<', name: 'b' }, ({ b }) => {
      const k = uint(int(NB - 1).sub(b)), h = atomicLoad(HI.element(k)).toVar();
      If(acc.add(h).greaterThanEqual(u.budget), () => { T.assign(k); q.assign(u.budget.sub(acc)); Break(); });
      acc.addAssign(h);
    });
    TH.element(uint(0)).assign(T); TH.element(uint(1)).assign(q);
  })().compute(1).setName('lsThresh');
  const cCompact = Fn(() => {
    const i = instanceIndex;
    If(i.lessThan(u.n), () => {
      const k = BK.element(i).toVar();
      If(k.greaterThan(uint(0)), () => {
        const bk = k.sub(1), T = TH.element(uint(0)), ok = bk.greaterThan(T).toVar();
        If(bk.equal(T), () => { const c = atomicAdd(ST.element(2), uint(1)); ok.assign(c.lessThan(TH.element(uint(1)))); });
        If(ok, () => {
          const slot = atomicAdd(ST.element(1), uint(1));
          If(slot.lessThan(u.budget), () => {
            const a = SA.element(i).toVar(), col = SB.element(i).xyz.mul(u.gain).toVar(), vp = viewOf(a.xyz).toVar();
            LA.element(slot).assign(vec4(vp, a.w)); const lb = slot.mul(uint(7)), sc = i.mul(uint(5));
            LB.element(lb).assign(a); LB.element(lb.add(1)).assign(vec4(col, SB.element(i).w));
            for (let k = 0; k < 5; k++) LB.element(lb.add(2 + k)).assign(SC.element(sc.add(k)));
            const e = dot(col, vec3(...LUMW)).div(dot(vp, vp).add(a.w.mul(a.w)));   /* the light near the eye, softened by the radius (the night exposure reads its sum) */
            atomicAdd(ST.element(4), uint(clamp(e.mul(1e5), 0, 1e7)));
          });
        });
      });
    });
  })().computeKernel([64]).setName('lsCompact');
  const cClusters = Fn(() => { atomicStore(CC.element(instanceIndex), uint(0)); atomicStore(CF.element(instanceIndex), uint(0)); })().compute(NCL).setName('lsClusterClear');
  /* each chosen light visits the clusters its sphere touches (clusters.js candidates + touches); fill=false counts, fill=true writes into the packed lists */
  const visit = (fill) => Fn(() => {
    const j = instanceIndex, cnt = min(atomicLoad(ST.element(1)), u.budget);
    If(j.lessThan(cnt), () => {
      const L = LA.element(j).toVar(), vp = L.xyz, r = L.w, d = vp.z.negate().toVar(), pc = vec3(vp.x, vp.y, d).toVar(), r2 = r.mul(r).toVar();
      const zn = max(d.sub(r), u.near).toVar(), zf = min(d.add(r), u.far).toVar();
      const xa = vp.x.sub(r).mul(u.p00), xb = vp.x.add(r).mul(u.p00), ya = vp.y.sub(r).mul(u.p11), yb = vp.y.add(r).mul(u.p11);
      const x0 = min(xa.div(zn), xa.div(zf)).toVar(), x1 = max(xb.div(zn), xb.div(zf)).toVar(), y0 = min(ya.div(zn), ya.div(zf)).toVar(), y1 = max(yb.div(zn), yb.div(zf)).toVar();
      If(zf.greaterThan(zn).and(x1.greaterThanEqual(-1)).and(x0.lessThanEqual(1)).and(y1.greaterThanEqual(-1)).and(y0.lessThanEqual(1)), () => {
        const s0 = sliceOf(zn), s1 = sliceOf(zf);
        const tx0 = clamp(int(floor(x0.mul(0.5).add(0.5).mul(GX))), int(0), int(GX - 1)).toVar(), tx1 = clamp(int(floor(x1.mul(0.5).add(0.5).mul(GX))), int(0), int(GX - 1)).toVar();
        const ty0 = clamp(int(floor(float(0.5).sub(y1.mul(0.5)).mul(GY))), int(0), int(GY - 1)).toVar(), ty1 = clamp(int(floor(float(0.5).sub(y0.mul(0.5)).mul(GY))), int(0), int(GY - 1)).toVar();
        Loop({ start: s0, end: s1.add(1), type: 'int', condition: '<', name: 'cz' }, ({ cz }) => {
          Loop({ start: ty0, end: ty1.add(1), type: 'int', condition: '<', name: 'cy' }, ({ cy }) => {
            Loop({ start: tx0, end: tx1.add(1), type: 'int', condition: '<', name: 'cx' }, ({ cx }) => {
              If(boxDist2(cx, cy, cz, pc).lessThanEqual(r2), () => {
                const c = uint(cx.add(cy.mul(GX)).add(cz.mul(GX * GY)));
                if (!fill) { const k = atomicAdd(CC.element(c), uint(1)); TSL.atomicMax(ST.element(5), k.add(1)); return; }
                const at = OF.element(c).add(atomicAdd(CF.element(c), uint(1)));
                If(at.lessThan(uint(POOL)), () => { CL.element(at).assign(j); }).Else(() => { atomicAdd(ST.element(3), uint(1)); });
              });
            });
          });
        });
      });
    });
  })().computeKernel([64]).setName(fill ? 'lsBinFill' : 'lsBinCount');
  const cCount = visit(false), cFill = visit(true);
  /* the prefix sum over the clusters' counts, in three small passes: block sums (SCANB clusters a thread), one thread over the blocks, offsets inside each block */
  const cScanA = Fn(() => {
    const b = instanceIndex, s = uint(0).toVar();
    Loop({ start: uint(0), end: uint(SCANB), type: 'uint', condition: '<', name: 'k' }, ({ k }) => { const c = b.mul(uint(SCANB)).add(k); If(c.lessThan(uint(NCL)), () => { s.addAssign(atomicLoad(CC.element(c))); }); });
    SB2.element(b).assign(s);
  })().compute(NSB).setName('lsScanA');
  const cScanB = Fn(() => {
    const s = uint(0).toVar();
    Loop({ start: uint(0), end: uint(NSB), type: 'uint', condition: '<', name: 'b' }, ({ b }) => { const v = SB2.element(b).toVar(); SB2.element(b).assign(s); s.addAssign(v); });
    atomicStore(ST.element(6), s);
  })().compute(1).setName('lsScanB');
  const cScanC = Fn(() => {
    const b = instanceIndex, s = SB2.element(b).toVar();
    Loop({ start: uint(0), end: uint(SCANB), type: 'uint', condition: '<', name: 'k' }, ({ k }) => { const c = b.mul(uint(SCANB)).add(k); If(c.lessThan(uint(NCL)), () => { OF.element(c).assign(s); s.addAssign(atomicLoad(CC.element(c))); }); });
  })().compute(NSB).setName('lsScanC');

  // ---------------------------------------------------------------- sources: fixed lights (CPU), riders and flow (GPU feeds)
  const sa = SA.value.array, sb = SB.value.array, scA = SC.value.array; let nFixed = 0; const free = [], feeds = [], frameFns = [];
  const lin = (c) => { const k = new THREE.Color(); if (Array.isArray(c)) k.setRGB(c[0], c[1], c[2]); else k.set(c ?? '#ffd9a0'); return k; };
  let top = 0;   /* sources [0, top) are live; fixed lights take free slots, a rider takes a contiguous range */
  const alloc = (n) => { const at = top; if (at + n > CAP) throw new Error('light set full (' + CAP + ')'); top += n; u.n.value = top; return at; };
  function add({ position = [0, 0, 0], colour, intensity = 1, radius = 3 } = {}) {
    const i = free.length ? free.pop() : alloc(1), c = lin(colour); nFixed++;
    sa.set([position[0], position[1], position[2], radius], i * 4); sb.set([c.r * intensity, c.g * intensity, c.b * intensity, 0], i * 4); scA.fill(0, i * 20, i * 20 + 20); SA.value.needsUpdate = SB.value.needsUpdate = SC.value.needsUpdate = true; stillKey = ''; return i;
  }
  function remove(i) { sa[i * 4 + 3] = 0; sb.fill(0, i * 4, i * 4 + 4); scA.fill(0, i * 20, i * 20 + 20); free.push(i); nFixed--; SA.value.needsUpdate = SB.value.needsUpdate = SC.value.needsUpdate = true; stillKey = ''; }
  /* a light of any kind from its local-lights.js record (28 floats, world space) */
  function setRecord(i, r) { sa.set(r.subarray(0, 4), i * 4); sb.set(r.subarray(4, 8), i * 4); scA.set(r.subarray(8, 28), i * 20); SA.value.needsUpdate = SB.value.needsUpdate = SC.value.needsUpdate = true; stillKey = ''; return i; }
  function addRecord(r) { const i = free.length ? free.pop() : alloc(1); nFixed++; return setRecord(i, r); }
  function colourRange(at, n, colour, intensity, each) {
    for (let i = 0; i < n; i++) { const c = lin(each ? each(i) : colour), s = intensity; sb.set([c.r * s, c.g * s, c.b * s, 0], (at + i) * 4); }
    SB.value.needsUpdate = true;
  }
  /** lights on member points that follow the member's own vertex sway (computed on the GPU each frame) */
  function ride({ points, matrices, sway = null, colour = '#ffd9a0', colourOf = null, intensity = 1, radius = 3 }) {
    const n = points.length / 4, at = alloc(n), RP = instancedArray(points, 'vec4'), rows = new Float32Array(n * 12), RM = instancedArray(rows, 'vec4'), PR = instancedArray(n, 'vec4');
    const R = { radius: uniform(radius), on: uniform(1) };
    const setMatrices = (m) => { for (let i = 0; i < n; i++) { const e = m.length === 16 ? m : m.subarray(i * 16, i * 16 + 16); for (let r = 0; r < 3; r++) { rows[i * 12 + r * 4] = e[r]; rows[i * 12 + r * 4 + 1] = e[4 + r]; rows[i * 12 + r * 4 + 2] = e[8 + r]; rows[i * 12 + r * 4 + 3] = e[12 + r]; } } RM.value.needsUpdate = true; };
    setMatrices(matrices); colourRange(at, n, colour, intensity, colourOf);
    const feed = Fn(() => {
      const i = instanceIndex;
      If(i.lessThan(uint(n)), () => {
        const q = RP.element(i).toVar(), p = vec3(sway ? sway(q.xyz, q.w, u.time) : q.xyz).toVar(), b = i.mul(uint(3));
        const w = vec3(dot(RM.element(b).xyz, p).add(RM.element(b).w), dot(RM.element(b.add(1)).xyz, p).add(RM.element(b.add(1)).w), dot(RM.element(b.add(2)).xyz, p).add(RM.element(b.add(2)).w)).toVar();
        SA.element(i.add(uint(at))).assign(vec4(w, R.radius.mul(R.on))); PR.element(i).assign(vec4(w, u.time));
      });
    })().compute(n).setName('lsRide');
    const rider = { at, n, kind: 'ride', feed, uniforms: R, setMatrices, async probe() { return new Float32Array(await renderer.getArrayBufferAsync(PR.value)); }, set({ radius: rr, on } = {}) { if (rr != null) R.radius.value = rr; if (on != null) R.on.value = on ? 1 : 0; } };
    feeds.push(rider); return rider;
  }
  /** lights placed by any TSL function of the light's index (a carpet's tip lights: the drawn list and the member's own sway): pos(i) -> vec4(world xyz, on 0..1); pos may be two functions
   *  with pick() choosing one each frame (a list double-buffered by the cull) */
  function rideNodes({ n, pos, pick = null, colour = '#ffd9a0', colourOf = null, intensity = 1, radius = 3 }) {
    const at = alloc(n), R = { radius: uniform(radius), on: uniform(1) }, fns = Array.isArray(pos) ? pos : [pos];
    colourRange(at, n, colour, intensity, colourOf);
    const PR = instancedArray(n, 'vec4');
    const ks = fns.map((f, k) => Fn(() => { const i = instanceIndex; If(i.lessThan(uint(n)), () => { const q = vec4(f(i)).toVar(); SA.element(i.add(uint(at))).assign(vec4(q.xyz, R.radius.mul(R.on).mul(q.w))); PR.element(i).assign(vec4(q.xyz, q.w)); }); })().compute(n).setName('lsRideN' + k));
    const rider = { at, n, kind: 'nodes', feed: ks[0], ks, pick, uniforms: R, async probe() { return new Float32Array(await renderer.getArrayBufferAsync(PR.value)); }, set({ radius: rr, on, colour: c, intensity: s } = {}) { if (rr != null) R.radius.value = rr; if (on != null) R.on.value = on ? 1 : 0; if (c != null || s != null) colourRange(at, n, c ?? colour, s ?? intensity); } };
    feeds.push(rider); return rider;
  }
  /** a light on each of the first `count` points of a Flowing light; colour and fade as the point is drawn (its speed or height colour, its fade in and out) */
  function fromFlow(flow, { count = 300, intensity = 0.6, radius = 2.5 } = {}) {
    const n = Math.min(count, flow.state.P.value.count ?? count), at = alloc(n), { P, V, u: fu } = flow.state, R = { radius: uniform(radius), intensity: uniform(intensity) };
    const feed = Fn(() => {
      const i = instanceIndex;
      If(i.lessThan(min(uint(n), fu.n)), () => {
        const p = P.element(i).toVar(), v = V.element(i).toVar(), sp = TSL.length(vec3(v.x, v.z, v.y));
        const t = mix(clamp(sp.div(fu.speed.mul(6)), 0, 1), clamp(p.y.sub(fu.hLo).div(max(fu.hHi.sub(fu.hLo), 1)), 0, 1), fu.colourBy);
        const fade = smoothstep(0, 0.8, p.w).mul(TSL.select(v.w.lessThan(0), float(1), float(1).sub(smoothstep(v.w.sub(0.9), v.w, p.w)))).mul(TSL.select(p.w.greaterThanEqual(0), float(1), float(0)));
        SA.element(i.add(uint(at))).assign(vec4(p.xyz, R.radius.mul(TSL.step(0.02, fade))));
        SB.element(i.add(uint(at))).assign(vec4(mix(vec3(fu.colA), vec3(fu.colB), t).mul(R.intensity).mul(fade), 0));
      });
    })().compute(n).setName('lsFlow');
    const rider = { at, n, kind: 'flow', feed, uniforms: R, set({ radius: rr, intensity: ii } = {}) { if (rr != null) R.radius.value = rr; if (ii != null) R.intensity.value = ii; } };
    feeds.push(rider); return rider;
  }

  // ---------------------------------------------------------------- the frame
  let lastKey = '', lastT = null, stillKey = '', cleared = false;
  function frameTick(rd, camera, time, fid) {
    if (!camera || !camera.isPerspectiveCamera) return; const key = fid + ':' + camera.uuid; if (key === lastKey) return; lastKey = key;
    const dt = lastT == null ? 0 : Math.min(0.1, Math.max(0, time - lastT)); lastT = time; for (const f of frameFns) f(dt, camera);
    camera.updateMatrixWorld(); u.V.value.copy(camera.matrixWorldInverse); const pm = camera.projectionMatrix.elements; u.p00.value = pm[0]; u.p11.value = pm[5];
    u.near.value = camera.near; u.far.value = camera.far; u.zNear.value = Math.min(Math.max(ZNEAR, camera.near * 1.0001), camera.far * 0.5); u.logK.value = (NZ - 1) / Math.log(camera.far / u.zNear.value); u.time.value = time; u.budget.value = Math.min(BMAX, Math.max(0, Math.round(K.budget)));
    /* nothing moves (no riders or flow, the same fixed lights, the same view): the lists from the last frame stand; no sources at all: one clear, then nothing */
    if (!feeds.length) { if (top === 0) { if (cleared) return; cleared = true; rd.compute(cClear); rd.compute(cClusters); return; } cleared = false;
      const sk = u.V.value.elements.join() + pm[0] + ',' + pm[5] + ',' + camera.near + ',' + camera.far + ',' + top + ',' + u.budget.value + ',' + K.gain; if (sk === stillKey) return; stillKey = sk; }
    const ns = Math.max(1, top), nb = Math.max(1, u.budget.value);
    for (const f of feeds) rd.compute(f.pick ? f.ks[f.pick()] ?? f.feed : f.feed);
    rd.compute(cClear); rd.compute(cScore, ns); rd.compute(cThresh); rd.compute(cCompact, ns); rd.compute(cClusters); rd.compute(cCount, nb); rd.compute(cScanA); rd.compute(cScanB); rd.compute(cScanC); rd.compute(cFill, nb);
  }

  // ---------------------------------------------------------------- the lights node: three's lighting with our clusters added to every lit material
  const self = { K };
  class ManyLightsNode extends THREE.LightsNode {
    static get type() { return 'ManyLightsNode'; }
    constructor() { super(); this.updateBeforeType = THREE.NodeUpdateType.RENDER; }
    customCacheKey() { return super.customCacheKey() + 7919; }
    get hasLights() { return true; }
    updateBefore(frame) { frameTick(frame.renderer, frame.camera, frame.time ?? performance.now() / 1000, frame.frameId); }
    setupLights(builder, lightNodes) {
      const rl = builder.context.reflectedLight; rl.directDiffuse.toStack(); rl.directSpecular.toStack();
      super.setupLights(builder, lightNodes);
      Fn(() => {
        /* the tile from the screen fraction (clusters.js clusterOfView), so the fragment and the binning agree at every resolution */
        const cx = clamp(int(floor(screenUV.x.mul(GX))), int(0), int(GX - 1)), cy = clamp(int(floor(screenUV.y.mul(GY))), int(0), int(GY - 1)), cz = sliceOf(max(positionView.z.negate(), u.near));
        const c = uint(cx.add(cy.mul(GX)).add(cz.mul(GX * GY))).toVar(), off = OFr.element(c).toVar(), n = min(min(CCr.element(c), uint(SHADEMAX)), uint(POOL).sub(min(off, uint(POOL)))).toVar();
        Loop({ start: uint(0), end: n, type: 'uint', condition: '<', name: 'li' }, ({ li }) => {
          /*
 * every kind in world space (local-lights.js evalCPU line for line): a point or spot at the light, an area light from its point nearest the surface with
 * d^2 + area / pi, spots between their cones, area lights one-sided, a room box; a plain point (riders, flow, Glow) has rows 2 to 6 at 0 and takes the old path's light
 */
          const j = CL.element(off.add(li)), b = j.mul(uint(7)).toVar(), R0 = LB.element(b).toVar(), q = positionWorld.sub(R0.xyz).toVar(), dc2 = dot(q, q).toVar();
          If(dc2.lessThan(R0.w.mul(R0.w)), () => {
            const R1 = LB.element(b.add(1)).toVar(), R2 = LB.element(b.add(2)).toVar(), R3 = LB.element(b.add(3)).toVar(), R4 = LB.element(b.add(4)).toVar(), kd = R1.w;
            const area = kd.greaterThan(1.5), disc = kd.greaterThan(2.5), vx = cross(R2.xyz, R3.xyz).toVar(), cu = dot(q, R3.xyz).toVar(), cv = dot(q, vx).toVar();
            const ds = min(float(1), R4.x.div(max(sqrt(cu.mul(cu).add(cv.mul(cv))), 1e-6)));
            const ou = select(disc, cu.mul(ds), clamp(cu, R4.x.negate(), R4.x)), ov = select(disc, cv.mul(ds), clamp(cv, R4.y.negate(), R4.y));
            const lp = select(area, R0.xyz.add(R3.xyz.mul(ou)).add(vx.mul(ov)), R0.xyz), lv = lp.sub(positionWorld).toVar(), d2 = max(dot(lv, lv), 1e-8).toVar(), wi = lv.div(sqrt(d2)).toVar();
            const ar = select(disc, R4.x.mul(R4.x).mul(Math.PI), R4.x.mul(R4.y).mul(4)), soft2 = select(R4.w.greaterThan(0), R4.w.mul(R4.w), u.soft.mul(u.soft)).add(select(area, ar.div(Math.PI), float(0)));
            const cone = dot(wi, R2.xyz).negate().toVar(), spot = select(kd.greaterThan(0.5).and(kd.lessThan(1.5)), smoothstep(R2.w, R3.w, cone), float(1)), front = select(area, max(cone, 0), float(1));
            const w = clamp(float(1).sub(dc2.mul(dc2).div(R0.w.mul(R0.w).mul(R0.w).mul(R0.w))), 0, 1), bx = float(1).toVar();
            If(R4.z.greaterThan(0.5), () => { const R5 = LB.element(b.add(5)).toVar(), R6 = LB.element(b.add(6)).toVar(), c = positionWorld.sub(R5.xyz), lx = c.x.mul(R6.w).sub(c.z.mul(R5.w)), lz = c.x.mul(R5.w).add(c.z.mul(R6.w));
              bx.assign(float(1).sub(smoothstep(R6.x, R6.x.add(0.15), abs(lx))).mul(float(1).sub(smoothstep(R6.y, R6.y.add(0.15), abs(c.y)))).mul(float(1).sub(smoothstep(R6.z, R6.z.add(0.15), abs(lz))))); });
            const ldv = normalize(cameraViewMatrix.mul(vec4(wi, 0)).xyz);
            builder.lightsNode.setupDirectLight(builder, this, { lightDirection: ldv, lightColor: R1.xyz.mul(w.mul(w).mul(spot).mul(front).mul(bx)).div(d2.add(soft2)) });
          });
        });
      }, 'void')();
    }
  }
  class ManyLighting extends THREE.Lighting { createNode(lights = []) { return new ManyLightsNode().setLights(lights); } }
  const lighting = new ManyLighting(); let prev = null;

  Object.assign(self, {
    lighting, uniforms: u, knobs: K, buffers: { LA, CC, OF, CL, ST }, get sources() { return top; }, get fixed() { return nFixed; }, riders: feeds,
    install() { if (renderer.lighting !== lighting) { prev = renderer.lighting; renderer.lighting = lighting; } return self; },
    uninstall() { if (renderer.lighting === lighting && prev) renderer.lighting = prev; },
    add, remove, ride, rideNodes, fromFlow, addRecord, setRecord,
    /* clears the fixed lights and gives their slots back */
    clear() {
      free.length = 0; let end = 0; for (const f of feeds) end = Math.max(end, f.at + f.n);
      for (let i = top - 1; i >= 0; i--) if (!feeds.some((f) => i >= f.at && i < f.at + f.n)) { sa[i * 4 + 3] = 0; sb.fill(0, i * 4, i * 4 + 4); if (i < end) free.push(i); }
      top = end; u.n.value = top; nFixed = 0; SA.value.needsUpdate = SB.value.needsUpdate = true;
    },
    set(k = {}) { Object.assign(K, k); u.soft.value = K.soft; u.gain.value = K.gain; u.budget.value = Math.min(BMAX, Math.round(K.budget)); stillKey = ''; },
    onFrame(fn) { frameFns.push(fn); return () => { const i = frameFns.indexOf(fn); if (i >= 0) frameFns.splice(i, 1); }; },
    /** a readback for checks and the exposure: sources, how many were in view, how many were shaded (never over the budget), bin overflow, the small lights' light at the eye */
    async probe() {
      const s = new Uint32Array(await renderer.getArrayBufferAsync(ST.value));
      return { sources: top, inView: s[0], shaded: Math.min(s[1], u.budget.value), budget: u.budget.value, drops: s[3], localLum: s[4] / 1e5, maxPerCluster: s[5], poolNeeded: s[6], pool: POOL, grid: [GX, GY, NZ] };
    },
  });
  return self;
}

/* the page's one light set: the night look, the scene's lamps and the lights placed from Add share one renderer.lighting (a second install would drop the first's lights) */
const SHARED = new WeakMap();
export function sharedLightSet(env, o = {}) {
  let S = SHARED.get(env.renderer); if (S) { if (o.knobs) S.set(o.knobs); return S; }
  S = createLightSet(env, o); SHARED.set(env.renderer, S); globalThis.__lightSetShared = S; return S;
}
