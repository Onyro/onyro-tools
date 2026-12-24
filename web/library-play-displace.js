// library-play-displace.js: Displace, on any object in the Library playground. A height field of the Field contract (a Loom height, sdk/src/fields/loom/heights.js, or the soft noise) moves every mesh of the subject along its welded normal in the vertex stage: UV-free, no cracks across seams, lighting from the rebuilt normal. The field's sliders and the amount are uniforms (no new shader while dragging); picking another field builds a new one. A mesh the client rebuilds is picked up on the next tick. Nothing is saved: it is a way of looking, the knobs stay the recipe's. mountDisplace({ H }) H: the play host (sdk/src/recipes/coral/play-host.js): its group holds the subject, its THREE the classes, onTick a per-frame hook
import { rangeInput, rangeEl } from './app/pick.js';
import { normalDisplacement } from '/sdk/src/fields/loom/displace.js';
import { prepareGeometry } from '/sdk/src/fields/loom/prepare.js';
import { LOOM_HEIGHTS } from '/sdk/src/fields/loom/heights.js';
import { rightColumn } from './library-play-shell.js';
import { NOISE_FRACTAL } from '/sdk/src/fields/noise-fractal.js';

const FIELDS = [...LOOM_HEIGHTS.map((d) => [d, d.id.replace(/^loom\.|@\d+$/g, '')]), [NOISE_FRACTAL, 'soft noise']];
const MAX_VERTS = 600000;
const CSS = `.lpdisp { box-sizing: border-box; font: 400 12px/1.4 var(--sans, Inter, system-ui, sans-serif); color: var(--ink, #ece8df); }
.lpdisp summary { display: flex; align-items: center; gap: 8px; cursor: pointer; list-style: none; } .lpdisp summary::-webkit-details-marker { display: none; }
.lpdisp summary::after { content: ''; width: 5px; height: 5px; border-right: 1.3px solid var(--ink3, rgba(236,232,223,.45)); border-bottom: 1.3px solid var(--ink3, rgba(236,232,223,.45)); transform: rotate(-45deg); transition: transform .2s; }
.lpdisp[open] summary::after { transform: rotate(45deg) translateY(-2px); } .lpdisp summary b { font: 500 12px/1.3 var(--sans, Inter, sans-serif); flex: 1; } .lpdisp summary i { font-style: normal; color: var(--ink3, rgba(236,232,223,.45)); cursor: help; }
.lpdisp .bd { margin-top: 6px; } .lpdisp .chip { font-size: 12px; color: var(--ink3, rgba(236,232,223,.45)); } .lpdisp .on { display: flex; align-items: center; gap: 6px; min-height: 22px; color: var(--ink2, rgba(236,232,223,.7)); cursor: pointer; }
.lpdisp label:not(.on) { display: grid; grid-template-columns: 70px 1fr 40px; align-items: center; gap: 6px; min-height: 22px; color: var(--ink2, rgba(236,232,223,.7)); } .lpdisp label b { font-weight: 400; color: var(--ink3, rgba(236,232,223,.45)); text-align: right; font-size: 12px; }
.lpdisp input[type=range] { width: 100%; accent-color: #8ee0cf; } .lpdisp select { width: 100%; margin: 0 0 4px; background: rgba(255,255,255,.06); color: inherit; border: 1px solid var(--hair, rgba(255,255,255,.09)); border-radius: 6px; font: inherit; padding: 2px 4px; }
.lpdisp input:focus-visible, .lpdisp select:focus-visible, .lpdisp summary:focus-visible { outline: 1.5px solid var(--teal, #8ee0cf); outline-offset: 2px; }`;

export function mountDisplace({ H }) {
  const { THREE } = H, st = { on: false, field: FIELDS[0][0], params: {}, amount: 0, radius: 1, live: [] };
  document.head.append(Object.assign(document.createElement('style'), { textContent: CSS }));
  const el = Object.assign(document.createElement('details'), { className: 'lpdisp' }); el.dataset.on = '0'; el.setAttribute('aria-label', 'Displace');   /* a collapsed section of the right column */
  el.innerHTML = `<summary><b>Displace</b><i title="Moves the surface along its own normal by a height field. Works on any mesh with no UVs and no cracks at seams. While you drag, nothing recompiles.">i</i></summary><div class="bd"><label class="on"><input type="checkbox" aria-label="Displace on or off"> On</label><select aria-label="Height field"></select><div class="kn"></div><span class="chip"></span></div>`;
  rightColumn().append(el);
  const tog = el.querySelector('input'), sel = el.querySelector('select'), kn = el.querySelector('.kn'), chip = el.querySelector('.chip');
  for (const [d, name] of FIELDS) sel.append(Object.assign(document.createElement('option'), { value: d.id, textContent: name, title: d.words }));

  const meshes = () => { const out = []; H.group.traverse((o) => { if (o.isMesh && !Array.isArray(o.material) && o.material?.isNodeMaterial && o.geometry?.attributes?.position) out.push(o); }); return out; };
  function size() { const b = new THREE.Box3().setFromObject(H.group), s = b.getBoundingSphere(new THREE.Sphere()); return Number.isFinite(s.radius) && s.radius > 0 ? s.radius : 1; }
  const clones = new Map();
  function displaceOne(m) {
    if (m.userData.lpDisp || m.geometry.attributes.position.count > MAX_VERTS) return;
    try { prepareGeometry(m.geometry); } catch (e) { console.warn('[displace]', e.message); return; }
    const orig = m.material; let c = clones.get(orig);
    if (!c) {
      const mat = orig.clone(), D = normalDisplacement({ field: st.field.id, params: st.params }, { amount: st.amount, eps: Math.max(1e-4, st.radius * 0.002), ...(orig.positionNode ? { base: orig.positionNode } : {}) });
      mat.positionNode = D.positionNode; c = { mat, D }; clones.set(orig, c); st.live.push(D);
    }
    m.userData.lpDisp = orig; m.material = c.mat;
  }
  function clear() {
    for (const m of meshes()) if (m.userData.lpDisp) { m.material = m.userData.lpDisp; delete m.userData.lpDisp; }
    for (const { mat } of clones.values()) mat.dispose(); clones.clear(); st.live = [];
  }
  function apply() { clear(); if (!st.on) { chip.textContent = ''; return; } const ms = meshes(); for (const m of ms) displaceOne(m); chip.textContent = `${ms.filter((m) => m.userData.lpDisp).length} of ${ms.length} meshes`; }

  function row(name, s, value, onInput, fmt = (v) => (Math.abs(v) >= 10 ? Math.round(v) : +v.toFixed(3))) {
    const L = document.createElement('label'), r = rangeEl({ min: s.min, max: s.max, step: s.step, value }), b = document.createElement('b');
    L.title = s.words ?? ''; L.append(name, r, b); b.textContent = fmt(+value); r.oninput = () => { b.textContent = fmt(+r.value); onInput(+r.value); }; kn.append(L);
  }
  function knobs() {
    kn.replaceChildren();
    row('amount', { min: 0, max: +(st.radius * 0.15).toPrecision(2), step: +(st.radius * 0.15 / 300).toPrecision(2), words: 'how far the surface moves (m)' }, st.amount, (v) => { st.amount = v; for (const D of st.live) D.amount.value = v; });
    for (const [k, s] of Object.entries(st.field.params)) {
      if (s.type !== 'number' && s.type !== 'int') continue;
      row(k, { ...s, step: s.type === 'int' ? 1 : (s.max - s.min) / 300 }, st.params[k] ?? s.default, (v) => { st.params[k] = v; for (const D of st.live) if (D.F.set({ [k]: v }).rebuild) return apply(); });
    }
  }
  tog.onchange = () => { st.on = tog.checked; el.dataset.on = st.on ? '1' : '0'; if (st.on) { st.radius = size(); if (!st.amount) st.amount = +(st.radius * 0.03).toPrecision(2); knobs(); } apply(); };
  sel.onchange = () => { st.field = FIELDS.find(([d]) => d.id === sel.value)[0]; st.params = {}; knobs(); apply(); };
  let n = 0; H.onTick?.(() => { if (!st.on || ++n % 30) return; const fresh = meshes().filter((m) => !m.userData.lpDisp); if (fresh.length) { for (const m of fresh) displaceOne(m); chip.textContent = `${meshes().filter((m) => m.userData.lpDisp).length} of ${meshes().length} meshes`; } });
  return { el, apply, clear, state: st };
}
