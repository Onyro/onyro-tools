// Attributes: the shared language of every instance. Like Houdini's point attributes, every instance of every recipe carries the same short named attributes, and every system reads and writes them by name. A standard for new work; old recipes adopt it when touched. The first loop is interaction: the pointer and the walker write touched, pressure, heat, attention and a lasting trail where they pass, and recipes react by reading them (grass leans towards the cursor and keeps a soft glow; tree leaves stir and brighten). const touch = createTouch(THREE, TSL, { renderer }); one per page: the writers (pointer, walker), the decay rates and the reaction dials (touch.U) touch.pointer(camera, canvas, { heightAt }); the mouse like a website (the air field's pointer path, sdk/src/fields/velocity.js): the first hit on the ground or a pickable store createField({...env, attrs: touch },...) a family made with env.attrs gets a store (createPool does it); botany: treeField(list, { attrs: touch }) const A = createAttributes(env, { count, centre: (i) => vec3, reach: (i) => float, bounds }) or bodies: Float32Array (x, y, z, radius per instance; the pointer can hit them) A.attr('touched', i) a TSL value for instance i (vertex or compute; pass it on as a varying for the fragment stage) each frame, before render: touch.update(dt, camera, { walking, heightAt }) moves the writers and runs the writer kernel of every store they reach (or that is still fading) Storage: ONE vec4 storage buffer per store, rows of four floats per instance; only the rows a family asks for are allocated, so a family without a store costs nothing and an unallocated name reads its default. Rows: core [pos, scale] · frame [up, yaw] · ident [id, seed, age, -] · tint [tint, -] · state [wet, damage, stage, lens] · touch [touched, pressure, heat, attention] · trail [trail, x_toward] · x_body [centre, radius]. The doc's suggested packing put tint (a vec3) in the ident row and had no row for trail; here tint has its own row and trail shares one with x_toward. The core names usually stay in the family's own buffers: a store maps the touch body through centre()/reach().

/** the rows, in buffer order: one vec4 each */
export const ATTR_ROWS = ['core', 'frame', 'ident', 'tint', 'state', 'touch', 'trail', 'x_body'];
/* every standard name: its row, its components, its default when the row is not allocated */
export const ATTRS = {
  pos:       { row: 'core', at: 'xyz', type: 'vec3', def: [0, 0, 0] },
  scale:     { row: 'core', at: 'w', type: 'float', def: 1 },
  up:        { row: 'frame', at: 'xyz', type: 'vec3', def: [0, 1, 0] },
  yaw:       { row: 'frame', at: 'w', type: 'float', def: 0 },
  id:        { row: 'ident', at: 'x', type: 'float', def: 0 },
  seed:      { row: 'ident', at: 'y', type: 'float', def: 0 },
  age:       { row: 'ident', at: 'z', type: 'float', def: 0 },
  tint:      { row: 'tint', at: 'xyz', type: 'vec3', def: [1, 1, 1] },
  wet:       { row: 'state', at: 'x', type: 'float', def: 0 },
  damage:    { row: 'state', at: 'y', type: 'float', def: 0 },
  stage:     { row: 'state', at: 'z', type: 'float', def: 0 },
  lens:      { row: 'state', at: 'w', type: 'float', def: 0 },
  touched:   { row: 'touch', at: 'x', type: 'float', def: 0 },
  pressure:  { row: 'touch', at: 'y', type: 'float', def: 0 },
  heat:      { row: 'touch', at: 'z', type: 'float', def: 0 },
  attention: { row: 'touch', at: 'w', type: 'float', def: 0 },
  trail:     { row: 'trail', at: 'x', type: 'float', def: 0 },
  x_toward:  { row: 'trail', at: 'yz', type: 'vec2', def: [0, 0] },       // custom (rule 2): where the touch came from in xz, its length the strength (the pointer pulls, the walker parts)
  x_body:    { row: 'x_body', at: 'xyzw', type: 'vec4', def: [0, 0, 0, 0] },  // custom: the touch body (a tree's crown: centre and radius), with a CPU twin for picking
};

/*
 * Field attributes: values that live over the world rather than on instances, read at a position. A family that owns such a field writes it into one
 * RGBA half-float texture over a square of the world (the sea's foam field: sdk/src/recipes/sea/sea.js) and hands it to the page's touch hub (hub.setField);
 * reads hub.field(name, positionWorld) as a TSL float, whether or not a field exists yet (0 until one does, and outside its square). Under the sea wet is 1; on the land behind the
 * swash it is the run-up's wetness, drying over about half a minute.
 */
export const FIELD_ATTRS = {
  wet: { at: 'a', def: 0 },
  x_foam: { at: 'r', def: 0 },          // custom: white water on the surface (0..1.2)
  x_foam_age: { at: 'g', def: 0 },      // custom: the foam's mean age in seconds (fresh foam is dense and blotchy, old foam lacy)
  x_disturbed: { at: 'b', def: 0 },     // custom: aerated water (the turquoise under fresh foam and in a wake)
};
/** a field's reader: F = { node: a texture node (its value the field's texture), map: a vec4 uniform (centre x, centre z, size, on) } -> TSL float of `name` at p (a vec3 or vec2 world xz) */
export function fieldAttr(TSL, F, name, p) {
  const a = FIELD_ATTRS[name]; if (!a) throw new Error('attributes: no field attribute named ' + name + ' (FIELD_ATTRS)');
  const xz = p.xz ?? p, q = xz.sub(F.map.xy).div(F.map.z).add(0.5), inside = TSL.step(0, q.x).mul(TSL.step(q.x, 1)).mul(TSL.step(0, q.y)).mul(TSL.step(q.y, 1)).mul(F.map.w);
  return F.node.sample(q).level(0)[a.at].mul(inside).add(TSL.float(a.def).mul(TSL.float(1).sub(inside)));
}

/**
 * A family's attribute store.
 * o: { count, rows = ['touch', 'trail'], centre?: (i) => TSL vec3 and reach?: (i) => TSL float (the touch body read from the family's own buffers),
 *      bodies?: Float32Array (x, y, z, radius per instance: allocates x_body and keeps the CPU twin), pickable?: true (the pointer can hit the bodies),
 *      bounds?: { min: [x, y, z], max: [x, y, z] }, name, hub? (default env.attrs) }
 */
export function createAttributes(env, o = {}) {
  const { THREE, TSL } = env, hub = o.hub ?? env.attrs ?? null, n = Math.max(1, o.count | 0), want = new Set(o.rows ?? ['touch', 'trail']);
  if (o.bodies || !o.centre) want.add('x_body');
  const rows = ATTR_ROWS.filter((g) => want.has(g)), G = rows.length, slot = Object.fromEntries(rows.map((g, i) => [g, i])), data = new Float32Array(n * G * 4);
  if (o.bodies && slot.x_body != null) for (let i = 0; i < Math.min(n, o.bodies.length / 4); i++) data.set(o.bodies.subarray(i * 4, i * 4 + 4), (i * G + slot.x_body) * 4);
  const buffer = new THREE.StorageBufferAttribute(data, 4), RO = TSL.storage(buffer, 'vec4', n * G).toReadOnly(), RW = TSL.storage(buffer, 'vec4', n * G);
  const row = (g, i, write = false) => (write ? RW : RO).element(TSL.nodeObject(i).toUint().mul(G).add(slot[g]));
  const dflt = (a) => (Array.isArray(a.def) ? TSL[a.type](...a.def) : TSL.float(a.def));
  const attr = (name, i) => {
    const a = ATTRS[name]; if (!a) throw new Error('attributes: no attribute named ' + name + ' (docs/ATTRIBUTES.md; a custom one starts with x_)');
    if (slot[a.row] == null) return dflt(a);
    const v = row(a.row, i); return a.at === 'xyzw' ? v : v[a.at];
  };
  const store = { name: o.name ?? 'store', count: n, rows, G, slot, buffer, bytes: data.byteLength, bodies: o.bodies ?? null, pickable: !!(o.pickable && o.bodies), bounds: o.bounds ?? null, hub, env,
    attr, row, ro: RO, rw: RW,
    /** a reader bound to one index: const A = store.at(i); A('touched') */
    at: (i) => (name) => attr(name, i),
    /** the touch body: where a touch is measured from, and how far it reaches */
    centre: (i, write = false) => (o.centre ? o.centre(i) : row('x_body', i, write).xyz), reach: (i, write = false) => (o.reach ? o.reach(i) : o.centre ? TSL.float(0) : row('x_body', i, write).w),   // write: read through the writable binding (a kernel that writes this buffer may not also bind it read-only)
    dispose() { hub?.remove?.(store); } };
  hub?.add?.(store);
  return store;
}

/** bounds of a list of spheres { center: [x, y, z], bound } (a pool's proxies) with a margin */
export function boundsOf(list, margin = 1) {
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (const p of list) { const c = p.center ?? p.pos ?? [p.x ?? 0, p.y ?? 0, p.z ?? 0], r = (p.bound ?? p.r ?? 1) * 1.2 + margin; if (!(Number.isFinite(c[0] + c[1] + c[2] + r))) continue; for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], c[k] - r); mx[k] = Math.max(mx[k], c[k] + r); } }
  return Number.isFinite(mn[0]) ? { min: mn, max: mx } : null;
}

/**
 * The writers and the reactions' dials, one per page. Sources are plain uniforms (a uniform array was not refreshed between compute dispatches, colliders.js): the pointer (pulls:
 * plants lean towards it) and the walker (parts: plants lean away), plus the pointer's ray for attention. Every store gets one small writer kernel over its instances, run only
 * while a source is near its bounds or its values are still fading, with the exact exponential decay for the time since its last run.
 * o: { renderer, rise = 0.3 s, fall = 1.2 s (touched), build = 1 s (pressure), heatFill = 2 s, cool = 6 s, trailLife = 90 s, lean, glow, glowColor, stir, bright }
 */
export function createTouch(THREE, TSL, o = {}) {
  const { uniform, Fn, If, instanceIndex, float, vec2, vec3, vec4, max, length, mix, step, clamp, exp, dot } = TSL, renderer = o.renderer;
  const src = [0, 1].map(() => ({ a: uniform(new THREE.Vector4(0, -1e4, 0, 1)), q: uniform(new THREE.Vector4(0, -1e4, 0, 0)), b: uniform(new THREE.Vector4(0, 0, 0, 0)) }));   // capsules: a [p.xyz, radius]  q [the other end]  b [strength, pressed, on, sign]
  const ray = { o: uniform(new THREE.Vector4(0, 0, 0, 0)), d: uniform(new THREE.Vector4(0, -1, 0, 2.5)) };                             // the pointer's ray: o [origin, on]  d [direction, radius]
  const U = { src, ray, rise: uniform(o.rise ?? 0.3), fall: uniform(o.fall ?? 1.2), build: uniform(o.build ?? 1), heatFill: uniform(o.heatFill ?? 2), cool: uniform(o.cool ?? 6), trailLife: uniform(o.trailLife ?? 90),
    lean: uniform(o.lean ?? 0.7), glow: uniform(o.glow ?? 0.6), glowColor: uniform(new THREE.Color(o.glowColor ?? 0xffd79a)), stir: uniform(o.stir ?? 1), bright: uniform(o.bright ?? 0.3) };
  const W = new Map(), stats = { stores: 0, instances: 0, bytes: 0, runs: 0, pointer: null, walker: false };
  let time = 0, ptr = null, walk = o.walker !== false;
  const blank = new THREE.DataTexture(new Uint16Array(4), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType); blank.needsUpdate = true;
  const field = { level: uniform(-1e5), node: TSL.texture(blank), map: uniform(new THREE.Vector4(0, 0, 1, 0)), owner: null };   // the field attributes (FIELD_ATTRS): one shared texture node, its value swapped by the field's owner

  function writerOf(st) {
    const dtU = uniform(1 / 60), cnt = st.count;
    const k = Fn(() => {
      If(instanceIndex.lessThan(TSL.uint(cnt)), () => {
        const i = instanceIndex, p = vec3(st.centre(i, true)).toVar('ap'), reach = float(st.reach(i, true)).toVar('ar');
        p.assign(TSL.select(length(p).lessThan(1e7), p, vec3(0, -1e4, 0)));                     // a strand whose state is NaN (clamp(NaN) reads as 0: a touch at full strength) is sent far away, so no NaN reaches the rows
        const T = st.row('touch', i, true), L = st.row('trail', i, true), t0 = vec4(T).toVar('at0'), l0 = vec4(L).toVar('al0');
        const c = float(0).toVar('ac'), pr = float(0).toVar('apr'), tw = vec2(0, 0).toVar('atw');
        for (const s of src) {
          const ab = s.q.xyz.sub(s.a.xyz), cp = s.a.xyz.add(ab.mul(clamp(dot(p.sub(s.a.xyz), ab).div(max(dot(ab, ab), 1e-6)), 0, 1))).toVar();
          const r = max(s.a.w, 1e-3), d = max(length(p.sub(cp)).sub(reach), 0), x = clamp(d.div(r), 0, 1), ck = float(1).sub(x.mul(x).mul(float(3).sub(x.mul(2)))).mul(s.b.z).mul(s.b.x);
          c.assign(max(c, ck)); pr.assign(max(pr, ck.mul(s.b.y)));
          const dx = vec2(cp.x.sub(p.x), cp.z.sub(p.z)); tw.addAssign(dx.div(max(length(dx), r.mul(0.5))).mul(ck).mul(s.b.w));
        }
        const rp = p.sub(ray.o.xyz), along = max(dot(rp, ray.d.xyz), 0), rd = max(length(rp.sub(ray.d.xyz.mul(along))).sub(reach), 0), ra = clamp(rd.div(ray.d.w), 0, 1);
        const att = float(1).sub(ra.mul(ra).mul(float(3).sub(ra.mul(2)))).mul(ray.o.w).mul(float(1).sub(clamp(along.div(120), 0, 1)));      // attention: how near the cursor ray passes (fading with distance)
        const up = float(1).sub(exp(dtU.negate().div(U.rise))), dn = float(1).sub(exp(dtU.negate().div(U.fall))), bu = float(1).sub(exp(dtU.negate().div(U.build)));   // rise faster than fall, both eased: never a snap
        const touched = t0.x.add(c.sub(t0.x).mul(mix(dn, up, step(t0.x, c)))), pressure = t0.y.add(pr.sub(t0.y).mul(mix(dn, bu, step(t0.y, pr))));   // a held press builds
        const heat = clamp(t0.z.add(c.mul(dtU).div(U.heatFill)).mul(exp(dtU.negate().div(U.cool))), 0, 1), attention = t0.w.add(att.sub(t0.w).mul(mix(dn, up, step(t0.w, att))));
        const trail = max(l0.x.mul(exp(dtU.negate().div(U.trailLife))), touched), toward = l0.yz.add(tw.sub(l0.yz).mul(mix(dn, up, step(0.002, c))));
        T.assign(vec4(touched, pressure, heat, attention)); L.assign(vec4(trail, toward.x, toward.y, l0.w));
      });
    })().compute(cnt);
    return { k, dtU, acc: 0, hot: -1e9 };
  }
  const hub = {
    U, stats, renderer,
    add(st) { if (st.slot.touch == null || st.slot.trail == null) return; W.set(st, writerOf(st)); },
    remove(st) { W.delete(st); },
    get stores() { return [...W.keys()]; },
    /** the writer kernels (for a bench: renderer.compute each) */
    get writers() { return [...W.values()].map((w) => w.k); },
    /** the mouse like a website (sdk/src/fields/velocity.js pointer): the ray under the pointer, its first hit on a pickable store's bodies or the ground (heightAt), smoothed. po: { heightAt, r = 1.2 m, maxDist = 400 } */
    pointer(camera, dom, po = {}) {
      const rc = new THREE.Raycaster(), ndc = new THREE.Vector2(), hit = new THREE.Vector3(), at = new THREE.Vector3(), q = new THREE.Vector3(), st = { inside: false, has: false, pressed: 0, what: null, at, dist: 0 };
      const mv = (e) => { const b = dom.getBoundingClientRect(); ndc.set(((e.clientX - b.left) / b.width) * 2 - 1, -(((e.clientY - b.top) / b.height) * 2 - 1)); st.inside = true; st.pressed = e.buttons ? (e.pressure || 0.5) * 2 : 0; };
      const lv = () => { st.inside = false; st.has = false; }, lastN = new THREE.Vector2(NaN, NaN), lastM = new THREE.Matrix4();
      for (const ev of ['pointermove', 'pointerdown', 'pointerup']) dom.addEventListener(ev, mv, { passive: true }); dom.addEventListener('pointerleave', lv);
      const firstHit = (r) => {
        let best = po.maxDist ?? 400, what = null;
        for (const s of W.keys()) { if (!s.pickable) continue; const c = s.bodies; for (let i = 0; i < s.count; i++) {           // bodies (tree crowns): the nearest entry
          const ox = c[i * 4] - r.origin.x, oy = c[i * 4 + 1] - r.origin.y, oz = c[i * 4 + 2] - r.origin.z, R = c[i * 4 + 3], tc = ox * r.direction.x + oy * r.direction.y + oz * r.direction.z; if (tc < 0 || tc - R > best) continue;
          const d2 = ox * ox + oy * oy + oz * oz - tc * tc; if (d2 > R * R) continue; const t = tc - Math.sqrt(R * R - d2); if (t > 0 && t < best) { best = t; what = s.name; } } }
        if (po.heightAt) {                                                                       // the ground: march (steps growing with the distance), then bisect
          let t0 = 0, t = 0.2, found = false; while (t < best) { r.at(t, q); if (q.y <= po.heightAt(q.x, q.z)) { found = true; break; } t0 = t; t += Math.max(0.2, t * 0.03); }
          if (found) { let a = t0, b = t; for (let k = 0; k < 10; k++) { const m = (a + b) / 2; r.at(m, q); if (q.y <= po.heightAt(q.x, q.z)) b = m; else a = m; } best = b; what = 'ground'; }
        }
        if (!what) return null; r.at(best, hit); st.dist = best; return what;
      };
      ptr = { state: st, r: po.r ?? 1.2, ray: rc.ray,
        setNDC(x, y, pressed = 0) { ndc.set(x, y); st.inside = true; st.pressed = pressed; }, leave: lv,
        update(dt, cam) {
          if (!st.inside || document.pointerLockElement) { st.has = false; return false; }
          if (!st.same || !lastN.equals(ndc) || !lastM.equals(cam.matrixWorld)) { rc.setFromCamera(ndc, cam); st.what = firstHit(rc.ray); lastN.copy(ndc); lastM.copy(cam.matrixWorld); st.same = true; }   // the march and the crown tests only when the pointer or the camera moved
          const w = st.what; if (!w) { st.has = false; return false; }
          if (!st.has || at.distanceTo(hit) > 2.5) at.copy(hit); else at.lerp(hit, 1 - Math.exp(-dt / 0.06));   // a jump (off a crown onto the ground behind it) moves at once; small moves are smoothed
          st.has = true; return true;
        },
        dispose() { for (const ev of ['pointermove', 'pointerdown', 'pointerup']) dom.removeEventListener(ev, mv); dom.removeEventListener('pointerleave', lv); ptr = null; } };
      return ptr;
    },
    /** the walker writes where its feet pass (on by default; it parts the plants) */
    walker(on = true) { walk = on; },
    /** a field attribute at a world position (FIELD_ATTRS: wet, x_foam, x_foam_age, x_disturbed): a TSL float, 0 until a field's owner (the sea) sets it */
    field(name, p) { return fieldAttr(TSL, field, name, p); },
    /* 1 well inside the field's square, falling to 0 over its last `edge` share and outside it (0 with no field), so a reader can fall back to its own value without a pop */
    /* the field owner's water level (the sea's U.level), a uniform; far below everything until a sea sets it */
    get fieldLevel() { return field.level; },
    fieldFade(p, edge = 0.1) { const xz = p.xz ?? p, q = xz.sub(field.map.xy).div(field.map.z).sub(0.5).abs().mul(2), m = TSL.max(q.x, q.y); return TSL.float(1).sub(TSL.smoothstep(1 - edge, 1, m)).mul(field.map.w); },
    /** the owner of the field (the sea, each frame): its texture and the square it covers */
    setField(tex, cx, cz, size, owner = null) { const lv = owner?.U?.level?.value; if (Number.isFinite(lv)) field.level.value = lv; if (field.node.value !== tex) field.node.value = tex; field.map.value.set(cx, cz, size, 1); field.owner = owner; },
    clearField(owner = null) { if (owner && field.owner !== owner) return; field.node.value = blank; field.map.value.w = 0; field.owner = null; },
    get fieldOwner() { return field.owner; },
    /** the touch sources this frame (the sea's wakes read them): [{ x, y, z, r, on, kind: 'pointer' | 'walker' }] */
    sources() { return src.map((s, k) => ({ x: s.a.value.x, y: s.a.value.y, z: s.a.value.z, r: s.a.value.w, on: s.b.value.z, kind: k ? 'walker' : 'pointer' })); },
    /** each frame before render: dt (s), the camera, { walking, heightAt } */
    update(dt, camera, f = {}) {
      dt = Math.min(Math.max(dt, 0), 0.1); time += dt; stats.runs = 0;
      const on = [], p0 = ptr?.update(dt, camera);
      if (p0) {                                                                                  // the pointer's capsule runs back up the ray from the hit: tall grass the cursor is over on screen, before the ray meets the ground, is touched too
        const a = ptr.state.at, R = ptr.ray, Lb = Math.min(2.5, 0.3 * ptr.state.dist); src[0].a.value.set(a.x, a.y, a.z, ptr.r); src[0].q.value.set(a.x - R.direction.x * Lb, a.y - R.direction.y * Lb, a.z - R.direction.z * Lb, 0);
        src[0].b.value.set(1, Math.min(ptr.state.pressed, 1), 1, 1); ray.o.value.set(R.origin.x, R.origin.y, R.origin.z, 1); ray.d.value.set(R.direction.x, R.direction.y, R.direction.z, 2.5); on.push([a.x, a.y, a.z, ptr.r + Lb]); }
      else { src[0].b.value.set(0, 0, 0, 0); ray.o.value.w = 0; }
      const cp = camera.position, wv = (hub._wp ??= cp.clone()), speed = Math.hypot(cp.x - wv.x, cp.z - wv.z) / Math.max(dt, 1e-3); wv.copy(cp);
      const g = f.groundY ?? (f.heightAt ? f.heightAt(cp.x, cp.z) : null);
      if (walk && f.walking && g != null && cp.y - g < 3 && speed > 0.3) { src[1].a.value.set(cp.x, g + 0.3, cp.z, 0.8); src[1].q.value.set(cp.x, g + 0.3, cp.z, 0); src[1].b.value.set(1, 0, 1, -1); on.push([cp.x, g + 0.3, cp.z, 0.8]); stats.walker = true; } else { src[1].b.value.set(0, 0, 0, 0); stats.walker = false; }
      stats.pointer = p0 ? { what: ptr.state.what, at: ptr.state.at.toArray().map((v) => +v.toFixed(2)) } : null;
      let inst = 0, bytes = 0; const run = [];
      for (const [s, w] of W) {
        inst += s.count; bytes += s.bytes; w.acc += dt; const B = s.bounds;
        const near = on.some(([x, y, z, r]) => !B || (x > B.min[0] - r && x < B.max[0] + r && y > B.min[1] - r && y < B.max[1] + r && z > B.min[2] - r && z < B.max[2] + r));
        if (near || (p0 && s.pickable)) w.hot = time; const age = time - w.hot;                  // a pickable store also takes the ray's attention
        if (!(near || age < 15 || (age < 400 && w.acc >= 0.5))) continue;                        // still fading: every frame for 15 s, then twice a second while the trail lasts
        w.dtU.value = Math.min(w.acc, 600); w.acc = 0; run.push(w.k);
      }
      if (run.length) renderer.compute(run);                                                     // every writer in one compute pass and one submit (one submit per store cost far more on a shared card)
      stats.runs = run.length; stats.stores = W.size; stats.instances = inst; stats.bytes = bytes;
    },
    dispose() { ptr?.dispose(); W.clear(); },
  };
  return hub;
}
