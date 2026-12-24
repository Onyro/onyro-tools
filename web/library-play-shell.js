// library-play-shell.js: THE ONE PLACE TO THEME THE PLAYGROUND. Every stage (the coral host, the Cave, the Clouds) takes its look from here: ENV (the stage's backdrop), the UI tokens (--lp-*, set on:root, falling back to the app's own --glass2 / --hair / --ink), and the shared classes:.lproot (the full-screen stage),.lpanel (the folding side panel: title.nm, chips, preset buttons.ps, rows label+range, details), #lpbar (the top bar, library-play.js). A stage adds only its own geometry and sections. shellCss() -> the CSS text; mountShell(css = '') -> adds it once (a stage's own extras after it); ENV.set({ bg }) restyles the backdrop of every stage at once THE STAGE ENVIRONMENT: one soft studio for every stage with no world of its own. ENV.looks are the presets (sky gradient, ground, key, fill, rim); ENV.look names the one in use; ENV.set({ look }) re-lights every stage made with stageEnv(). The frame's places (the bar, the column, the panels) are one block of numbers in library-play-bar.js FRAME_CSS. A stage with its own environment opts out by not calling stageEnv (ENV.optOut says who and why).
import { WORDS } from '/sdk/src/ui/words.js';
export const ENV = {
  bg: '#14161a', look: 'studio', stages: new Set(), optOut: { coral: 'own viewing light (play-host.js)', cave: 'an interior', clouds: 'own sky and ground dome' },
  looks: {
    studio: { name: 'Studio', top: '#6c7f9c', hor: '#aeb0b0', gnd: '#8a857c', key: 0xfff1dc, keyI: 3.0, sky: 0xdfe8ff, skyG: 0x8a8378, hemiI: 1.5, fill: 0xb8c8ee, fillI: 0.6, rim: 0xfff4e6, rimI: 0.9, pos: [60, 90, 40], exp: 1 },
    dusk: { name: 'Dusk', top: '#3f4f80', hor: '#e8b48e', gnd: '#6d6460', key: 0xffa869, keyI: 2.2, sky: 0x9fb0e6, skyG: 0x5a4a48, hemiI: 1.0, fill: 0x8da0d8, fillI: 0.5, rim: 0xffc9a0, rimI: 1.1, pos: [-90, 22, 50], exp: 1 },
    night: { name: 'Night', top: '#080d1c', hor: '#27324f', gnd: '#252a36', key: 0x9db4ff, keyI: 0.9, sky: 0x4a5c92, skyG: 0x1c212c, hemiI: 0.55, fill: 0x5a70b8, fillI: 0.35, rim: 0xbcd0ff, rimI: 0.7, pos: [-40, 70, -60], exp: 1.1 },
  },
  set(o) { if (o.look && !this.looks[o.look]) delete o.look; Object.assign(this, o); document.documentElement.style.setProperty('--lp-bg', this.bg); if (o.look) for (const s of this.stages) s.apply(this.look); },
};
const gradTex = (THREE, top, hor, gnd) => { const c = document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, top); gr.addColorStop(0.55, hor); gr.addColorStop(0.58, hor); gr.addColorStop(1, gnd); g.fillStyle = gr; g.fillRect(0, 0, 4, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
const fadeTex = (THREE) => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), gr = g.createRadialGradient(128, 128, 0, 128, 128, 128); gr.addColorStop(0, '#fff'); gr.addColorStop(0.45, '#fff'); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); return new THREE.CanvasTexture(c); };
// stageEnv({ THREE, scene, renderer, radius }) -> { sun, fill, rim, hemi, ground, apply(look), dispose() }: a calm gradient sky, a soft ground disc that fades out and takes the shadow, key + sky + fill + rim. The stage fits sun.shadow.camera itself.
export function stageEnv({ THREE, scene, renderer, radius = 400 }) {
  const sun = new THREE.DirectionalLight(0xffffff, 1); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.radius = 4;
  const hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1), fill = new THREE.DirectionalLight(0xffffff, 0.5), rim = new THREE.DirectionalLight(0xffffff, 0.5); fill.position.set(-70, 30, 60); rim.position.set(-30, 50, -90);
  const mat = new THREE.MeshStandardNodeMaterial({ color: 0xb4aea3, roughness: 0.95, transparent: true, alphaMap: fadeTex(THREE), depthWrite: false });
  const ground = new THREE.Mesh(new THREE.CircleGeometry(radius, 64), mat); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; ground.renderOrder = -1;
  scene.add(sun, sun.target, hemi, fill, rim, ground);
  const row = Object.assign(document.createElement('div'), { className: 'lplook ps' }); row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Stage light');
  const st = { sun, fill, rim, hemi, ground, tex: null,
    apply(name) { const L = ENV.looks[name] ?? ENV.looks.studio; this.tex?.dispose(); this.tex = scene.background = gradTex(THREE, L.top, L.hor, L.gnd); mat.color.set(L.gnd);
      sun.color.set(L.key); sun.intensity = L.keyI; sun.position.set(...L.pos); hemi.color.set(L.sky); hemi.groundColor.set(L.skyG); hemi.intensity = L.hemiI; fill.color.set(L.fill); fill.intensity = L.fillI; rim.color.set(L.rim); rim.intensity = L.rimI; if (renderer) renderer.toneMappingExposure = L.exp;
      for (const b of row.children) b.classList.toggle('on', b.dataset.look === name); },
    dispose() { ENV.stages.delete(st); row.remove(); scene.remove(sun, sun.target, hemi, fill, rim, ground); } };
  for (const [k, L] of Object.entries(ENV.looks)) { const b = Object.assign(document.createElement('button'), { textContent: L.name }); b.dataset.look = k; b.onclick = () => ENV.set({ look: k }); row.append(b); }
  document.body.append(row); ENV.stages.add(st); st.apply(ENV.look); return st;
}
export const shellCss = () => `
:root { --lp-bg: ${ENV.bg}; --lp-accent: #8ee0cf; --lp-warm: #f3d3a0; }
body.lplay { overflow: hidden; } body.lplay .libhead, body.lplay #lmain, body.lplay #workshop, body.lplay #msg { display: none !important; }
.lproot { position: fixed; inset: 0; background: var(--lp-bg); } .lproot canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; outline: none; }
.lpanel { overflow-y: auto; scrollbar-width: thin; z-index: 6; padding: 13px 14px 14px; border-radius: 12px; box-sizing: border-box; box-shadow: 0 10px 40px rgba(0,0,0,.28);
  background: var(--glass2, rgba(13,14,17,.78)); backdrop-filter: blur(18px) saturate(1.25); -webkit-backdrop-filter: blur(18px) saturate(1.25); border: 1px solid var(--hair, rgba(255,255,255,.09)); font: 400 12px/1.45 var(--sans, Inter, system-ui, sans-serif); color: var(--ink, #ece8df); }

.lpanel h2 { margin: 3px 0 12px; font: 500 13.5px/1.45 var(--sans, Inter, sans-serif); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .lpanel h3 { margin: 10px 0 0; padding: 9px 0 3px; border-top: 1px solid var(--hair, rgba(255,255,255,.09)); font: 500 12px/1.45 var(--sans, Inter, sans-serif); } .lpanel .rz-un { display: none; } .lpanel .nm { color: var(--ink3, rgba(236,232,223,.45)); margin: -6px 0 10px; font-size: 12px; line-height: 1.45; } .lpanel .nm:not(:has(.busy)):has(.chip) { display: none; }
.lpanel .chip { display: inline-block; padding: 1px 8px; border-radius: 999px; font-size: 12px; background: rgba(142,224,207,.1); color: var(--teal, #8ee0cf); } .lpanel .chip.busy { background: rgba(233,179,106,.14); color: #f3d3a0; }
.lpanel:not(#lpcv) .ps { display: none !important; } 
.lpanel .ps { display: flex; flex-wrap: wrap; gap: 4px; margin: 0 0 10px; } .lpanel .ps button { appearance: none; border: 0; border-radius: 999px; padding: 3px 9px; background: rgba(255,255,255,.06); color: var(--ink2, rgba(236,232,223,.7)); font: inherit; font-size: 12px; cursor: pointer; }
.lpanel .ps button:hover { background: rgba(255,255,255,.1); color: var(--ink, #ece8df); } .lpanel .ps button.on { background: rgba(142,224,207,.16); color: var(--ink, #ece8df); box-shadow: inset 0 0 0 1px rgba(142,224,207,.45); } .lpanel .ps button:focus-visible { outline: 1.5px solid var(--teal, #8ee0cf); outline-offset: 2px; }
.lpanel details summary { cursor: pointer; color: var(--ink3, rgba(236,232,223,.45)); font-size: 12px; margin: 8px 0 0; padding: 4px 0; display: flex; align-items: center; gap: 6px; list-style: none; } .lpanel details summary::-webkit-details-marker { display: none; } .lpanel details summary::before { content: ""; flex: none; width: 5px; height: 5px; border-right: 1.5px solid currentColor; border-bottom: 1.5px solid currentColor; transform: rotate(-45deg); } .lpanel details[open] > summary::before { transform: rotate(45deg); } .lpanel details summary:hover { color: var(--ink, #ece8df); } .lpanel details summary:focus-visible { outline: 1.5px solid var(--teal, #8ee0cf); outline-offset: 2px; }
.lpanel label { display: grid; grid-template-columns: 132px 1fr 46px; align-items: center; gap: 6px; min-height: 24px; margin: 3px 0; color: var(--ink2, rgba(236,232,223,.7)); } .lpanel label b { font-weight: 400; color: var(--ink3, rgba(236,232,223,.45)); text-align: right; font-size: 12px; }
.lpanel input[type=range] { width: 100%; accent-color: #8ee0cf; } .lpanel label > span:first-child { display: flex; align-items: center; gap: 4px; min-width: 0; line-height: 1.25; } .lpanel label > span > .inf { order: 2; }
.lpanel label:has(> select) { grid-template-columns: 132px 1fr; } .lpanel label > select + b:empty { display: none; } .lpanel select { width: 100%; appearance: none; -webkit-appearance: none; background: rgba(255,255,255,.05) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='5'%3E%3Cpath d='M.5.5 4 4 7.5.5' fill='none' stroke='%23ece8df' stroke-opacity='.6'/%3E%3C/svg%3E") no-repeat right 9px center; color: var(--ink, #ece8df); border: 1px solid var(--hair2, rgba(255,255,255,.16)); border-radius: 8px; font: 400 12px/1.2 var(--sans, Inter, system-ui, sans-serif); padding: 6px 24px 6px 9px; cursor: pointer; } .lpanel select option { background: #1a1c20; color: #ece8df; }
.lplook button { appearance: none; border: 0; border-radius: 999px; padding: 3px 10px; background: none; color: var(--ink2, rgba(236,232,223,.7)); font: 400 12px var(--sans, Inter, system-ui, sans-serif); cursor: pointer; } .lplook button:hover { color: var(--ink, #ece8df); } .lplook button.on { background: rgba(142,224,207,.16); color: var(--ink, #ece8df); box-shadow: inset 0 0 0 1px rgba(142,224,207,.45); } .lplook button:focus-visible { outline: 1.5px solid var(--teal, #8ee0cf); outline-offset: 2px; }
.lplook { position: fixed; left: var(--ui-gutter, 14px); bottom: 14px; z-index: 6; margin: 0 !important; padding: 4px; border-radius: 999px; background: var(--glass2, rgba(13,14,17,.82)); border: 1px solid var(--hair, rgba(255,255,255,.09)); backdrop-filter: blur(18px); }

.lpcol { overflow-y: auto; scrollbar-width: thin; z-index: 6; box-sizing: border-box; padding: 2px 12px; border-radius: 14px; display: flex; flex-direction: column;
  background: var(--glass2, rgba(13,14,17,.82)); backdrop-filter: blur(18px) saturate(1.25); -webkit-backdrop-filter: blur(18px) saturate(1.25); border: 1px solid var(--hair, rgba(255,255,255,.09)); font: 400 12px/1.4 var(--sans, Inter, system-ui, sans-serif); color: var(--ink, #ece8df); }
.lpcol:not(:has(.lpfold > .ui-fold-b > :not([hidden]))), .lpfold:not(:has(> .ui-fold-b > :not([hidden]))) { display: none; }
.lpfold { flex: none; } .lpfold:first-child { border-top: 0; } .lpfold > .ui-fold-h { font: 500 13px/1.3 var(--sans, Inter, sans-serif); color: var(--ink, #ece8df); cursor: pointer; user-select: none; } .lpfold > .ui-fold-h:focus-visible { outline: 1.5px solid var(--teal, #8ee0cf); outline-offset: -2px; border-radius: 6px; }
.lpfold > .ui-fold-h small { margin-left: auto; font: 400 12px/1.3 var(--sans, Inter, sans-serif); color: var(--ink3, rgba(236,232,223,.45)); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .lpfold[data-open="true"] > .ui-fold-h small { display: none; }
.lpfold > .ui-fold-b { grid-template-columns: minmax(0, 1fr); } .lpfold .lpfx { order: 1; } .lpfold .lpdisp { order: 2; }
.lplight[hidden] { display: none; } .lplight:not([hidden]) { display: grid; grid-template-columns: 52px 1fr; align-items: center; gap: 8px; } .lplight > span { color: var(--ink2, rgba(236,232,223,.64)); } .lplight .ui-tabs > button { width: auto; }
.lpanel .lplook { position: static; margin: 10px 0 0 !important; padding: 0; border: 0; background: none; backdrop-filter: none; border-radius: 0; display: flex; flex-wrap: wrap; gap: 4px; }
`;
/* THE RIGHT-HAND COLUMN, in three folds: rightColumn('stage' | 'item' | 'picture') -> the fold a section joins; no name: On this item. Which folds are open is kept in this browser (lens.play.folds) */
export const FOLDS = [['stage', WORDS.stage, 'Block, light, ground'], ['item', WORDS.onItem, 'Paint, carpets, effectors'], ['picture', WORDS.picture, 'Ray/path tracer']];
const FOLD_KEY = 'lens.play.folds', foldsKept = () => { try { return JSON.parse(localStorage.getItem(FOLD_KEY) ?? 'null') ?? {}; } catch { return {}; } };
const CHEV = '<svg class="ui-chev" viewBox="0 0 10 10" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" aria-hidden="true"><path d="M2 3.5 5 6.5 8 3.5"/></svg>';
export function rightColumn(where = 'item') {
  let c = document.querySelector('.lpcol');
  if (!c) {
    c = Object.assign(document.createElement('div'), { className: 'lpcol' }); const kept = foldsKept(), roomy = globalThis.innerWidth > 720;   /* a phone opens them folded; a wide window opens the first two */
    for (const [id, name, hint] of FOLDS) {
      const f = document.createElement('section'), on = kept[id] ?? (roomy && id !== 'picture'); f.className = 'ui-fold lpfold'; f.dataset.fold = id; f.dataset.open = String(on);
      f.innerHTML = `<button type="button" class="ui-fold-h" aria-expanded="${on}">${CHEV}<span>${name}</span><small>${hint}</small></button><div class="ui-fold-b"></div>`;
      f.querySelector('.ui-fold-h').onclick = (e) => { const open = f.dataset.open !== 'true'; f.dataset.open = String(open); e.currentTarget.setAttribute('aria-expanded', String(open)); try { localStorage.setItem(FOLD_KEY, JSON.stringify({ ...foldsKept(), [id]: open })); } catch { /* private window */ } };
      c.append(f);
    }
    document.body.append(c);
  }
  return c.querySelector(`[data-fold="${where}"] > .ui-fold-b`) ?? c;
}
/** the line a closed fold shows beside its name */
export function foldHint(where, text) { const s = document.querySelector(`.lpcol [data-fold="${where}"] > .ui-fold-h small`); if (s) s.textContent = text; }
/** THE ONE LIGHT CONTROL of a stage with its own world (the strands, the Buildings): views() is the open panel's (pg.views); it sits in the Stage fold as on every other stage (library-play-studio.js) */
export function stageLight(views) {
  const el = Object.assign(document.createElement('div'), { className: 'lplight', hidden: true }); el.setAttribute('role', 'group'); el.setAttribute('aria-label', WORDS.light); rightColumn('stage').prepend(el); let shown = '';
  const draw = () => { const V = views(), key = JSON.stringify([V?.value, V?.options?.map((x) => x[0])]); el.hidden = !V; if (!V || key === shown) return; shown = key;
    el.innerHTML = `<span>${WORDS.light}</span><div class="ui-tabs is-sm is-fill">${V.options.map(([v, l, t]) => `<button type="button" data-v="${v}" title="${String(t ?? '').replace(/"/g, '&quot;')}" aria-pressed="${v === V.value}">${l}</button>`).join('')}</div>`; };
  el.onclick = (e) => { const b = e.target.closest('[data-v]'); if (b) { views()?.set(b.dataset.v); draw(); } };
  document.addEventListener('pg-history', draw); draw(); return el;
}
export function mountShell(extra = '') { document.head.append(Object.assign(document.createElement('style'), { textContent: shellCss() + extra })); document.body.classList.add('lplay'); }
