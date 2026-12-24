// The studio's Light control (createStudio({ lightControl: true | { theme, position, parent } })): any studio page gets it for free.
// Closed, it is one small pill with the rig's name. Open: a row of setups, two dials (where the key stands, how warm the light is), and behind the (i) the lights in numbers and the
// path-traced still. Shadow DOM, no global styles. Esc or a click elsewhere closes it.
const ICON = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" aria-hidden="true"><rect x="2.2" y="3.2" width="7.2" height="9.6" rx="1.6"/><path d="M11.6 5.2l2.2-1M11.6 8h2.6M11.6 10.8l2.2 1"/></svg>';

export function createLightControl(studio, o = {}) {
  const dark = (o.theme ?? 'dark') !== 'light', pos = o.position ?? 'top-right', [vy, vx] = pos.split('-');
  const host = document.createElement('div'), root = host.attachShadow({ mode: 'open' });
  host.style.cssText = `position:fixed;z-index:30;${vy}:max(18px, env(safe-area-inset-${vy}));${vx}:max(18px, env(safe-area-inset-${vx}));`;
  const T = dark ? { ink: '#f5f1ec', dim: 'rgba(245,241,236,.62)', faint: 'rgba(245,241,236,.14)', glass: 'rgba(20,16,18,.46)', press: '#1a1418', on: '#f5f1ec' }
    : { ink: '#22221f', dim: 'rgba(34,34,31,.6)', faint: 'rgba(34,34,31,.12)', glass: 'rgba(240,239,234,.66)', press: '#f5f4ef', on: '#22221f' };
  root.innerHTML = `<style>
    :host { --ink: ${T.ink}; --dim: ${T.dim}; --faint: ${T.faint}; --glass: ${T.glass}; --accent: ${o.accent ?? '#f2b8c8'}; --ease: cubic-bezier(.2, .7, .2, 1);
      font: 12.5px/1.4 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; -webkit-font-smoothing: antialiased; color: var(--ink); }
    * { box-sizing: border-box; }
    .glass { background: var(--glass); backdrop-filter: blur(16px) saturate(1.25); -webkit-backdrop-filter: blur(16px) saturate(1.25); border: 1px solid var(--faint); }
    button { all: unset; cursor: pointer; }
    button:focus-visible, input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    #pill { display: inline-flex; align-items: center; gap: 8px; padding: 8px 13px 8px 11px; border-radius: 999px; color: var(--dim); transition: color .3s var(--ease); float: ${vx}; }
    #pill:hover, #pill[aria-expanded="true"] { color: var(--ink); }
    #pill svg { width: 15px; height: 15px; }
    #panel { clear: both; position: relative; top: 8px; width: min(316px, calc(100vw - 36px)); padding: 12px; border-radius: 16px; display: none; }
    #panel.open { display: block; animation: rise .28s var(--ease); }
    @keyframes rise { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }
    #rigs { display: flex; flex-wrap: wrap; gap: 4px; }
    #rigs button { padding: 6px 11px; border-radius: 999px; color: var(--dim); white-space: nowrap; transition: background .3s var(--ease), color .3s var(--ease); }
    #rigs button:hover { color: var(--ink); }
    #rigs button[aria-pressed="true"] { color: ${T.press}; background: ${T.on}; }
    .dial { display: grid; grid-template-columns: 58px 1fr; align-items: center; gap: 10px; margin-top: 12px; color: var(--dim); }
    input[type=range] { -webkit-appearance: none; appearance: none; width: 100%; height: 18px; background: transparent; margin: 0; }
    input[type=range]::-webkit-slider-runnable-track { height: 3px; border-radius: 3px; background: var(--track, var(--faint)); }
    input[type=range]::-moz-range-track { height: 3px; border-radius: 3px; background: var(--track, var(--faint)); }
    input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 14px; height: 14px; margin-top: -5.5px; border-radius: 50%; background: var(--ink); box-shadow: 0 1px 4px rgba(0,0,0,.3); }
    input[type=range]::-moz-range-thumb { width: 14px; height: 14px; border: 0; border-radius: 50%; background: var(--ink); }
    #warm { --track: linear-gradient(90deg, #9fc3ff, var(--faint) 50%, #ffb46b); }
    #foot { display: flex; align-items: center; gap: 8px; margin-top: 12px; }
    #note { flex: 1; color: var(--dim); font-size: 11.5px; }
    #info { width: 24px; height: 24px; flex: none; display: grid; place-items: center; border-radius: 50%; font: italic 600 12px Georgia, serif; color: var(--dim); }
    #info:hover, #info[aria-expanded="true"] { color: var(--ink); background: var(--faint); }
    #details { display: none; margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--faint); color: var(--dim); font-size: 11.5px; }
    #details.open { display: block; }
    table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
    td { padding: 1px 0; } td + td { text-align: right; color: var(--ink); }
    #trace { display: flex; align-items: center; gap: 8px; margin-top: 8px; padding: 6px 10px 6px 8px; border-radius: 999px; color: var(--dim); }
    #trace:hover { color: var(--ink); }
    #trace i { width: 7px; height: 7px; border-radius: 50%; background: currentColor; opacity: .45; }
    #trace[aria-pressed="true"] { color: var(--ink); } #trace[aria-pressed="true"] i { opacity: .9; }
    #trace[data-s="resolving"] i { background: var(--accent); animation: b 1.2s ease-in-out infinite; }
    #trace[data-s="traced"] i { background: var(--accent); opacity: 1; box-shadow: 0 0 8px var(--accent); }
    #tstat { margin-left: auto; font-variant-numeric: tabular-nums; }
    @keyframes b { 50% { opacity: .25; } }
    @media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }
  </style>
  <button id="pill" class="glass" type="button" aria-expanded="false" aria-controls="panel" title="Light">${ICON}<span id="name"></span></button>
  <div id="panel" class="glass" role="group" aria-label="Light">
    <div id="rigs" role="group" aria-label="Setups"></div>
    <label class="dial">Key<input id="angle" type="range" min="-90" max="90" step="1" aria-label="Where the key light stands"></label>
    <label class="dial">Warmth<input id="warm" type="range" min="-1" max="1" step="0.01" aria-label="Colour temperature of the light"></label>
    <div id="foot"><span id="note"></span><button id="info" type="button" aria-expanded="false" aria-label="Details" title="Details">i</button></div>
    <div id="details"><table id="tab"></table><button id="trace" type="button" hidden aria-pressed="false" title="Path-trace the picture whenever the camera rests"><i></i>Ray-traced still<span id="tstat"></span></button></div>
  </div>`;
  const $ = (id) => root.getElementById(id), pill = $('pill'), panel = $('panel');
  for (const id of studio.RIG_ORDER) { const b = document.createElement('button'); b.type = 'button'; b.textContent = studio.RIGS[id].label; b.dataset.rig = id; b.setAttribute('aria-pressed', 'false'); b.onclick = () => studio.setRig(id); $('rigs').append(b); }
  const open = (v) => { panel.classList.toggle('open', v); pill.setAttribute('aria-expanded', String(v)); };
  pill.onclick = () => open(!panel.classList.contains('open'));
  $('info').onclick = () => { const v = !$('details').classList.contains('open'); $('details').classList.toggle('open', v); $('info').setAttribute('aria-expanded', String(v)); };
  $('angle').oninput = (e) => studio.setRig(undefined, { angle: +e.target.value });
  $('warm').oninput = (e) => studio.setRig(undefined, { warmth: +e.target.value });
  $('angle').ondblclick = () => studio.setRig(undefined, { angle: 0 }); $('warm').ondblclick = () => studio.setRig(undefined, { warmth: 0 });
  let traceOn = false, tState = 'off', t0 = 0, tMs = null;
  $('trace').onclick = async () => { traceOn = !traceOn; $('trace').setAttribute('aria-pressed', String(traceOn)); try { await studio.setTrace(traceOn); } catch (e) { traceOn = false; $('trace').setAttribute('aria-pressed', 'false'); $('tstat').textContent = 'unavailable'; console.warn('[studio] trace', e); } };
  const offTrace = studio.on('trace', (s) => { tState = s.state; $('trace').dataset.s = tState; if (tState === 'resolving') { t0 = performance.now(); tMs = null; } if (tState === 'traced' && t0) tMs = Math.round(performance.now() - t0); stat(); });
  const stat = () => { const rt = studio.trace; $('tstat').textContent = !traceOn ? '' : tState === 'traced' ? `${rt?.samples ?? 0} spp, ${(tMs / 1000).toFixed(1)} s` : tState === 'resolving' ? `${rt?.samples ?? 0} spp` : 'when still'; };
  const statTimer = setInterval(() => { if (traceOn && tState === 'resolving') stat(); }, 500);
  const sync = () => {
    const rig = studio.RIGS[studio.rig]; $('name').textContent = rig.label; $('note').textContent = rig.note;
    for (const b of $('rigs').children) b.setAttribute('aria-pressed', String(b.dataset.rig === studio.rig));
    $('angle').value = String(studio.angle); $('warm').value = String(studio.warmth);
    const R = studio.radius, role = { key: 'Key', fill: 'Fill', rim: 'Rim' };
    $('tab').innerHTML = studio.lit.map((L, i) => `<tr><td>${i === 0 ? 'Key' : role[L.role] ?? L.role}</td><td>${Math.round(L.role === 'rim' ? L.K : 1e6 / (1e6 / L.K + studio.warmth * 70))} K &nbsp; ${(L.w * R).toFixed(2)} × ${(L.h * R).toFixed(2)} m &nbsp; ${L.E.toFixed(1)}</td></tr>`).join('')
      + `<tr><td>Backdrop</td><td>${studio.backdrop}</td></tr>`;
  };
  const offLight = studio.on('light', sync); sync();
  const onKey = (e) => { if (e.key === 'Escape') open(false); }, onDoc = (e) => { if (!e.composedPath().includes(host)) open(false); };
  addEventListener('keydown', onKey); addEventListener('pointerdown', onDoc);
  if (document.body.classList.contains('clean')) host.style.display = 'none';
  (o.parent ?? document.body).append(host);
  host.remove = ((rm) => () => { offLight(); offTrace(); clearInterval(statTimer); removeEventListener('keydown', onKey); removeEventListener('pointerdown', onDoc); rm.call(host); })(host.remove);
  return host;
}
