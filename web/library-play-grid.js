// library-play-grid.js: THE PLAYGROUND'S GRID. white hairlines, a stronger line every few, small labels on the strong ones, one pixel wide at any distance), but sized to the ITEM, because that grid starts at 1 m and a moss cushion is 20 cm. Two parts: a ground grid centred on the item (a minor line every 1, 2 or 5 cm, dm or m, a labelled major line every 5 to 10 of those) and a height ruler beside it (ticks to the item's top, labelled at the major steps, and the item's own height read at the exact top). Off by default: a thumbnail or a first look stays clean; the toggle (an icon in the bar, or G) is remembered per viewer. Saving to the Library hides it for the picture (quiet()). mountGrid({ THREE, TSL, scene, camera, bar, subject }) subject: () => Object3D | Object3D[] (default: the scene's own content, without lights, the studio ground and our helpers) -> { on, set(on), toggle(), refresh(), readout() -> { height, text, step, major, box }, quiet(fn), button, group, dispose() }
const KEY = 'lpgrid';
const SEQ = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];
const DIV = { 1: 10, 2: 4, 5: 5 };   /* major 1 -> minor 0.1, 2 -> 0.5, 5 -> 1 */
const lead = (v) => { const e = 10 ** Math.floor(Math.log10(v)); return Math.round(v / e); };
/** the major step for an item this big: two to six majors across it */
export function stepsFor(extent) {
  const target = Math.max(1e-3, extent) / 4; let k = 1; while (target * k < 0.1) k *= 10;
  const base = SEQ.find((m) => m >= target * k) ?? 1000, major = base / k;
  const minor = major / (DIV[lead(base)] ?? 5);
  return { major, minor };
}
export const fmtLen = (v) => { const a = Math.abs(v); return a < 0.995 ? `${+(v * 100).toFixed(a < 0.1 ? 1 : 0)} cm` : `${+v.toFixed(a < 10 ? 2 : 1)} m`; };
const lab = (v) => { const a = Math.abs(v); return a === 0 ? '0' : a < 0.995 ? `${+(v * 100).toFixed(1)} cm` : `${+v.toFixed(2)} m`; };

export function mountGrid({ THREE, TSL, scene, camera, bar, subject, extent }) {   /* extent: () => [[x, y, z], [x, y, z]] | null, the box the stage knows its item has (used when the meshes' own is empty or far off) */
  const { uniform, float, vec2, positionWorld, fwidth, fract, abs, min, max, clamp, smoothstep, length } = TSL;
  const U = { minor: uniform(0.1), major: uniform(0.5), op: uniform(0.34), centre: uniform(new THREE.Vector2()), half: uniform(2) };
  const lines = (s) => { const q = positionWorld.xz.div(s), d = abs(fract(q.sub(0.5)).sub(0.5)).div(max(fwidth(q), vec2(1e-5))); return float(1).sub(min(min(d.x, d.y), float(1))); };
  const edge = float(1).sub(smoothstep(U.half.mul(0.5), U.half.mul(0.98), length(positionWorld.xz.sub(U.centre))));
  const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, toneMapped: false });
  mat.colorNode = TSL.vec3(0.97, 0.96, 0.93); mat.opacityNode = clamp(max(lines(U.minor).mul(0.5), lines(U.major)), 0, 1).mul(U.op).mul(edge);
  mat.polygonOffset = true; mat.polygonOffsetFactor = -2; mat.polygonOffsetUnits = -4;
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat); plane.frustumCulled = false; plane.renderOrder = 3; plane.name = 'lp-grid-ground';
  const group = new THREE.Group(); group.name = 'lp-grid'; group.userData.lpgrid = true; group.visible = false; group.add(plane); scene.add(group);
  const dyn = new THREE.Group(); group.add(dyn);   /* ruler + labels, rebuilt when the item changes */
  const S = { on: false, key: '', timer: 0, read: null, hold: 0 };

  const label = (text, size, strong) => {
    const c = document.createElement('canvas'); c.width = 160; c.height = 48; const x = c.getContext('2d'); x.font = `${strong ? 600 : 500} 24px system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = 'rgba(0,0,0,.55)'; x.fillText(text, 81, 26); x.fillStyle = 'rgba(255,255,255,.95)'; x.fillText(text, 80, 24);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.SpriteNodeMaterial({ map: t, transparent: true, depthWrite: false, depthTest: false, fog: false, toneMapped: false });
    const s = new THREE.Sprite(m); s.renderOrder = 6; s.scale.set(size, size * 0.3, 1); s.userData.lpgrid = true; return s;
  };
  const clearDyn = () => { for (const o of [...dyn.children]) { dyn.remove(o); o.material?.map?.dispose(); o.material?.dispose(); o.geometry?.dispose(); } };

  const pieces = () => { const s = subject?.(); if (Array.isArray(s) && s.length) return s; if (s && !Array.isArray(s)) return [s]; return scene.children.filter((o) => o.visible && !o.isLight && !o.isCamera && !o.userData.lpgrid && !o.userData.shared && o !== group && !(o.isMesh && o.geometry?.type === 'CircleGeometry')); };
  function measure() {
    const box = new THREE.Box3(), one = new THREE.Box3();
    for (const o of pieces()) { one.setFromObject(o); if (!one.isEmpty() && Number.isFinite(one.min.y + one.max.y)) box.union(one); }
    /* the stage's own box wins where the meshes' say nothing (a grove tree's bounding box is empty until its first update) or are far off its height (an instanced field keeps an 80 m one) */
    let fb = null; try { const e = extent?.(); if (e && e.flat().every(Number.isFinite)) fb = new THREE.Box3(new THREE.Vector3(...e[0]), new THREE.Vector3(...e[1])); } catch { /* none */ }
    if (fb && !fb.isEmpty()) { const h = box.max.y - box.min.y, fh = fb.max.y - fb.min.y; if (box.isEmpty() || !(h > fh * 0.15 && h < fh * 4)) return fb; }
    return box;
  }
  function build(box) {
    clearDyn(); if (box.isEmpty()) { S.read = null; return; }
    const sz = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3()), height = sz.y, extent = Math.max(sz.x, sz.z, height * 0.6, 1e-3), { major, minor } = stepsFor(extent), y0 = box.min.y;
    U.minor.value = minor; U.major.value = major; const half = Math.max(extent * 1.1, major * 3); U.half.value = half; U.centre.value.set(c.x, c.z);
    plane.scale.set(half * 2, 1, half * 2); plane.position.set(c.x, y0 + Math.max(2e-3, extent * 0.006), c.z);
    const ls = major * 0.34, kx = Math.round(half * 0.8 / major), x0 = Math.round(c.x / major) * major, z0 = Math.round(c.z / major) * major;
    for (let k = -kx; k <= kx; k++) {
      if (k !== 0) { const s = label(lab(x0 + k * major), ls); s.position.set(x0 + k * major, y0 + ls * 0.12, z0 + ls * 0.22); dyn.add(s); const t = label(lab(z0 + k * major), ls); t.position.set(x0 + ls * 0.4, y0 + ls * 0.12, z0 + k * major); dyn.add(t); }
    }
    /* the height ruler: beside the item on its +x side, ticks every minor, longer every major, to the item's top rounded up to a minor */
    const rx = box.max.x + Math.max(minor, extent * 0.1), rz = c.z, top = y0 + Math.ceil(height / minor - 1e-6) * minor, pts = [rx, y0, rz, rx, top, rz], tk = minor * 0.9;
    for (let i = 0, n = Math.round((top - y0) / minor); i <= n; i++) { const y = y0 + i * minor, big = Math.abs((i * minor) / major - Math.round((i * minor) / major)) < 1e-6, len = big ? tk * 1.9 : tk; pts.push(rx, y, rz, rx + len, y, rz); }
    pts.push(rx - minor * 0.6, y0 + height, rz, rx + tk * 2.6, y0 + height, rz);   /* the exact top */
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const lm = new THREE.LineBasicNodeMaterial({ color: 0xfff6e4, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false, fog: false, toneMapped: false }), ln = new THREE.LineSegments(g, lm); ln.renderOrder = 5; ln.frustumCulled = false; ln.userData.lpgrid = true; dyn.add(ln);
    for (let i = 0, n = Math.floor((top - y0) / major + 1e-6); i <= n; i++) { if (i === 0) continue; const s = label(lab(i * major), ls * 0.9); s.position.set(rx + tk * 1.9 + ls * 0.5, y0 + i * major, rz); dyn.add(s); }
    const text = fmtLen(height), top2 = label(text, ls * 1.15, true); top2.position.set(rx + tk * 2.6 + ls * 0.62, y0 + height, rz); dyn.add(top2);
    S.read = { height, text, step: minor, major, box: { min: box.min.toArray(), max: box.max.toArray() } };
    if (btn) btn.title = `Grid (G): ${text} high, a line every ${fmtLen(minor)}`;
  }
  function refresh() {
    if (!S.on) return; const box = measure(), key = box.isEmpty() ? 'none' : [...box.min.toArray(), ...box.max.toArray()].map((v) => Math.round(v * 1000)).join('|');
    if (key !== S.key) { S.key = key; build(box); }
  }
  let btn = null;
  const store = (on) => { try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* private window */ } };
  const G = {
    get on() { return S.on; }, group, get button() { return btn; },
    set(on, keep = false) {
      S.on = !!on; group.visible = S.on && !S.hold; btn?.setAttribute('aria-pressed', String(S.on)); btn?.classList.toggle('on', S.on); if (!keep) store(S.on);
      clearInterval(S.timer); if (S.on) { S.key = ''; refresh(); S.timer = setInterval(refresh, 400); } else { clearDyn(); S.key = ''; S.read = null; }
      return S.on;
    },
    toggle() { return G.set(!S.on); }, refresh,
    readout() { refresh(); return S.read; },
    /** run fn with the grid hidden (a thumbnail of the view must not carry it) */
    async quiet(fn) { S.hold++; group.visible = false; try { return await fn(); } finally { S.hold--; group.visible = S.on && !S.hold; } },
    dispose() { G.set(false, true); scene.remove(group); mat.dispose(); plane.geometry.dispose(); removeEventListener('keydown', onKey); btn?.remove(); },
  };
  const onKey = (e) => { if (e.key !== 'g' && e.key !== 'G') return; if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input,textarea,select,[contenteditable]')) return; e.preventDefault(); G.toggle(); };
  addEventListener('keydown', onKey);
  if (bar) {
    btn = Object.assign(document.createElement('button'), { type: 'button', className: 'lpgridbtn' }); btn.setAttribute('aria-pressed', 'false'); btn.setAttribute('aria-label', 'Grid for scale and height'); btn.title = 'Grid (G): scale and height';
    btn.innerHTML = '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" aria-hidden="true"><path d="M2.5 5.5h11M2.5 10.5h11M5.5 2.5v11M10.5 2.5v11"/></svg>';
    btn.onclick = () => G.toggle(); bar.append(btn);
    if (!document.getElementById('lpgrid-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'lpgrid-css', textContent: '.lpgridbtn { cursor: pointer; }' }));
  }
  let saved = false; try { saved = localStorage.getItem(KEY) === '1'; } catch { /* none */ }
  if (saved) G.set(true, true);
  return G;
}
