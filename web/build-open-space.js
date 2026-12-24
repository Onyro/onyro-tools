// build-open-space.js. Draws what sdk/src/city/settlement.js planned in plan.open (the plan's frame, the settlement group's own origin): props each open space's items and centre with a Library id ({ kind, lib, fit, x, z, yaw }): the Library prop's own GLB as one InstancedMesh per material through street-props-draw.js ('lib:<id>' keys), the longest side fitted to `fit` metres. Never a primitive: a prop that does not load is left out and counted in stats.missing. ponds each park's pond as the land kit's own water (sdk/src/recipes/sea/water.js createWater 'pond', the clear preset): a disc of water a few centimetres above the lawn with a shallow bowl for its depth (the ground is not carved) const D = await drawOpenSpace({ THREE, TSL, renderer, lib, lodService }, plan, { sun, loadGlb, heightAt }); group.add(D.group); D.update(camera); D.dispose(); D.stats { props, kinds, ponds, missing } Trees, shrubs and lawns of the open spaces are not drawn here: they are in the plan's greenery (botany species and the lawn carpet), drawn by the forest stack.
export async function drawOpenSpace(env, plan, o = {}) {
  const { THREE, TSL } = env, group = new THREE.Group(); group.name = 'open spaces'; const stats = { props: 0, kinds: {}, ponds: 0, missing: [], spaces: plan.open?.length ?? 0 };
  const H = o.heightAt ?? plan.heightAt ?? (() => 0), props = [];
  for (const q of plan.open ?? []) for (const it of [...(q.items ?? []), ...(q.centre?.lib ? [q.centre] : [])]) if (it.lib && Number.isFinite(it.x)) props.push({ kind: it.kind, model: 'lib:' + it.lib, x: it.x, y: H(it.x, it.z), z: it.z, yaw: it.yaw ?? 0, fit: it.fit });
  let drawn = null;
  if (props.length && o.loadGlb) {
    const SPD = await import('/sdk/src/city/street-props-draw.js'), c = props.reduce((a, p) => ({ x: a.x + p.x / props.length, z: a.z + p.z / props.length }), { x: 0, z: 0 });
    drawn = await SPD.drawStreetProps({ THREE, TSL, lib: env.lib, lodService: env.lodService ?? null }, { props, markings: null }, { presets: new Map(), furn: null, centre: c, loadGlb: o.loadGlb });
    group.add(drawn.group); stats.props = Object.values(drawn.stats.kinds).reduce((a, b) => a + b, 0); stats.kinds = drawn.stats.kinds; stats.missing = drawn.stats.missing; stats.draws = drawn.stats.draws; stats.triangles = drawn.stats.triangles;
  }
  const waters = [];
  const ponds = (plan.open ?? []).filter((q) => q.pond);
  if (ponds.length && o.sun) {
    const W = await import('/sdk/src/recipes/sea/water.js'), U = { dir: TSL.uniform(new THREE.Vector3(0.3, 0.6, -0.7)), color: TSL.uniform(new THREE.Color(1, 0.95, 0.85)), ambient: TSL.uniform(new THREE.Color(0.4, 0.42, 0.45)) };
    const sync = () => { const s = o.sun(); if (s?.dir) U.dir.value.copy(s.dir); if (s?.colour || s?.col) U.color.value.copy(s.colour ?? s.col); }; sync();
    for (const q of ponds) try {
      const p = q.pond, ring = Array.from({ length: 12 }, (_, i) => H(p.x + Math.cos(i / 12 * 6.283) * p.r, p.z + Math.sin(i / 12 * 6.283) * p.r)), level = Math.max(H(p.x, p.z), ...ring) + 0.05, r = p.r;
      const ground = (x, z) => { const d = Math.hypot(x - p.x, z - p.z) / r, t = Math.min(1, Math.max(0, (d - 0.65) / 0.35)); return level - 0.7 * (1 - t * t * (3 - 2 * t)); };
      const w = await W.createWater({ THREE, TSL, renderer: env.renderer, sun: { dir: U.dir, color: U.color }, ambient: U.ambient }, 'pond', { shape: 'circle', x: p.x, z: p.z, r, level, ground, cell: Math.max(0.4, r / 14) }, 'river-clear-turquoise-pond', { tier: 'desktop' });
      group.add(w.group); waters.push(w); stats.ponds++;
    } catch (e) { console.warn('pond', e?.message ?? e); }
    let last = 0; group.userData.syncSun = () => { const n = performance.now(); if (n - last > 1500) { last = n; sync(); } };
  }
  return { group, stats, update(camera) { group.userData.syncSun?.(); for (const w of waters) w.update?.(camera, {}); }, dispose() { drawn?.dispose(); for (const w of waters) w.dispose?.(); group.removeFromParent(); } };
}
