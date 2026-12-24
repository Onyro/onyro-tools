// The curve editor of the Recipe lab: any schema parameter of type 'curve' becomes a small drawing with points to drag. schema: { type: 'curve', default: [[x, y], [x, y, 1],...], curve: { kind: 'path' | 'ramp', title, x: [a, b], y: [a, b], min, max, grounded, axis, axes: ['across', 'up'] } } (sdk/src/recipes/curve.js) a point is [x, y] (smooth) or [x, y, 1] (sharp), plus optionally [.., ox, oy, ix, iy] for its two tangent handles; 'path' is a free line in a plane that may fold back over itself (grounded: its two feet stay at y = 0), 'ramp' is a value along a length (x increases). Hover the line and a + appears: click it (and drag) to add a point anywhere, behind the others too. Drag a point to move it; select one to see its handles and drag them to shape the curve (Alt bends one side only, double-click a handle makes it automatic again). Alt-click or right-click removes a point (Delete too); S (or the toggle) switches a point between smooth and sharp; Mirror makes it symmetric; Reset goes back to the default. Double-click on empty ground also adds a point (touch screens). The recipe reads the points on the CPU into its strands (storage buffers), so no curve has a shader of its own. The picture rebuilds when you pause or let go. closed: true: the line runs back from its last point to its first, every point can be moved or removed, a + appears on the closing stretch too. Used outside the Recipe lab too (the playground, sdk/src/recipes/playground.js): curveStyles() puts its look on a page that has no recipes-lab.css, in the app's own tokens.
import { sampleCurve as sampleAny, clampCurve, isSharp, hasHandle, handlesOf as handlesAny, withHandles, noHandles, limitHandle } from '/sdk/src/recipes/curve.js';

const HINT = { idle: 'Hover the line to add a point', add: 'Click to add a point, drag to place it', point: 'Drag to move, Alt-click to remove', foot: 'Drag to move', handle: 'Drag to shape the curve, Alt bends one side', picked: 'S smooth or sharp, Delete removes' };
const flag = (p, on) => (hasHandle(p) ? [p[0], p[1], on ? 1 : 0, ...p.slice(3)] : on ? [p[0], p[1], 1] : [p[0], p[1]]);

/** ctx: { params: () => the live params object, base: () => the saved values, onChange(final), info(text) -> markup, esc, toast, mark(box, changed) } */
export function curveEditor(ctx, k, d) {
  const spec = d.curve ?? { kind: 'ramp', x: [0, 1], y: [0, 1] }, path = spec.kind === 'path', closed = path && !!spec.closed, [sx0, x1] = spec.x, x0 = spec.lathe ? -x1 : sx0, [y0, y1] = spec.y, lathe = path && !!spec.lathe;   /* lathe, a profile turned round its axis: the drawing shows both halves, the points live on the right one */
  /*
 * portrait, the drawing's height as a multiple of its width; true: [xKnob, yKnob], the curve
 * drawn in the object's own proportions (one scale for x by ctx.knobs()[xKnob] and y by [yKnob], the foot on the floor, centred on the axis), so the line sits on the bottle as built
 */
  const W = 300, H = spec.portrait ? Math.round(W * spec.portrait) : spec.height ?? (path ? 196 : 150), ML = 16, MR = 16, MT = 14, MB = 20, pw = W - ML - MR, ph = H - MT - MB, MIN = spec.min ?? (closed ? 3 : 2), MAX = spec.max ?? 12, PER = 14;
  const sampleCurve = (P, n) => sampleAny(P, n, closed), handlesOf = (P, i) => handlesAny(P, i, closed), last = (P) => (closed ? P.length : P.length - 1);   // an end point (fixed feet, no outer handle) only on an open line
  let vx0 = x0, vx1 = x1, vy0 = y0, vy1 = y1;   /* the drawn ranges: the curve's own unless true proportions widen one of them */
  const fit = () => {
    const kn = spec.true && ctx.knobs?.(), sx = +kn?.[spec.true[0]], sy = +kn?.[spec.true[1]];
    if (!(sx > 0 && sy > 0)) { vx0 = x0; vx1 = x1; vy0 = y0; vy1 = y1; return; }
    const s = Math.min(pw / ((x1 - x0) * sx), ph / ((y1 - y0) * sy)), half = pw / (2 * s * sx), xc = (x0 + x1) / 2;
    vx0 = xc - half; vx1 = xc + half; vy0 = y0; vy1 = y0 + ph / (s * sy);
  };
  const X = (x) => ML + ((x - vx0) / (vx1 - vx0)) * pw, Y = (y) => MT + ph - ((y - vy0) / (vy1 - vy0)) * ph, ux = (px) => vx0 + ((px - ML) / pw) * (vx1 - vx0), uy = (py) => vy0 + ((MT + ph - py) / ph) * (vy1 - vy0);
  const box = document.createElement('div'); box.className = 'curve'; let sel = -1, drag = false, spot = null;
  const get = () => ctx.params()[k], set = (pts) => { ctx.params()[k] = clampCurve(pts, spec); }, clone = (P) => P.map((q) => q.slice());
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const tip = (closed ? 'This outline is closed: its last point runs back to the first. Hover the line and click the + to add a point, then drag it anywhere; the outline may fold over itself. ' : path ? 'Hover the line and click the + to add a point, then drag it anywhere, even back behind the others: this line may fold over itself. ' : 'Hover the line and click the + to add a point, then drag it. This line runs left to right. ')
    + 'Drag a point to move it. Select one to see its handles and drag them to shape the curve (Alt bends one side only, double-click a handle makes it automatic again). Alt-click or right-click a point removes it (the feet stay). S switches the selected point between smooth and sharp, Delete removes it, the arrow keys nudge it. The picture grows again when you pause or let go.';
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="group" aria-label="${ctx.esc(spec.title ?? k)} curve" tabindex="0"><g class="grid"></g><path class="fill"/><path class="ghost"/><path class="line"/><g class="hl"></g><g class="pts"></g><g class="hs"></g><g class="plus" visibility="hidden"><circle class="add" r="9"/><path class="pm" d="M-3.4 0H3.4M0 -3.4V3.4"/></g><text class="hint" x="${W / 2}" y="10" text-anchor="middle">${ctx.esc(HINT.idle)}</text><text class="cap" x="${ML}" y="${H - 5}">${ctx.esc(spec.axes?.[0] ?? '')}</text><text class="cap" x="${W - MR}" y="${H - 5}" text-anchor="end">${ctx.esc(spec.axes?.[1] ?? '')}</text></svg>
    <div class="ctl"><div class="seg2 ui-tabs is-sm" role="group" aria-label="Point"><button type="button" data-m="smooth">Smooth</button><button type="button" data-m="sharp">Sharp</button></div>${closed || lathe ? '' : '<button type="button" class="tb" data-a="mirror" title="Make it symmetric about the middle">Mirror</button>'}<button type="button" class="tb" data-a="reset" title="Back to the default curve">Reset</button>${ctx.info(tip)}</div>`;
  const svg = box.querySelector('svg'), pts = svg.querySelector('.pts'), hs = svg.querySelector('.hs'), hl = svg.querySelector('.hl'), plus = svg.querySelector('.plus'), hint = svg.querySelector('.hint'), ctl = box.querySelector('.ctl'), grid = svg.querySelector('.grid');
  /** the grid: quarter lines of the curve's own height (with true proportions they mark the object's quarters, the top one its lip), the axis */
  const drawGrid = () => { let g = '';
    for (let i = 0; i <= 4; i++) { const gy = spec.true ? Y(y0 + ((y1 - y0) * i) / 4) : MT + (ph * i) / 4; g += `<line class="gl" x1="${ML}" x2="${W - MR}" y1="${gy}" y2="${gy}"/>`; }
    if (lathe) g += `<line class="ax" x1="${X(0)}" x2="${X(0)}" y1="${MT}" y2="${MT + ph}"/>`;
    if (path && spec.axis !== false && !lathe) g += `<line class="ax" x1="${X(0.5)}" x2="${X(0.5)}" y1="${MT}" y2="${MT + ph}"/>`;
    if (path && spec.grounded) g += `<line class="gnd" x1="${ML}" x2="${W - MR}" y1="${Y(0)}" y2="${Y(0)}"/>`;
    if (grid.innerHTML !== g) grid.innerHTML = g; };
  const say = (t) => { if (hint.textContent !== t) hint.textContent = t; };
  const hidePlus = () => { spot = null; plus.setAttribute('visibility', 'hidden'); };
  const draw = () => {
    if (!drag) { fit(); drawGrid(); }
    const P = get(), poly = sampleCurve(P, PER).map(([x, y]) => [X(x), Y(y)]), dd = 'M' + poly.map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L');
    svg.querySelector('.line').setAttribute('d', dd); const mir = lathe ? 'M' + poly.slice().reverse().map((p) => (2 * X(0) - p[0]).toFixed(1) + ' ' + p[1].toFixed(1)).join('L') : ''; svg.querySelector('.ghost').setAttribute('d', mir); svg.querySelector('.fill').setAttribute('d', lathe ? dd + 'L' + mir.slice(1) + 'Z' : path ? '' : `${dd}L${X(P[P.length - 1][0])} ${Y(y0)}L${X(P[0][0])} ${Y(y0)}Z`);
    pts.innerHTML = P.map((p, i) => { const cx = X(p[0]), cy = Y(p[1]), on = i === sel ? ' on' : '';
      return `<circle class="hit" data-i="${i}" cx="${cx}" cy="${cy}" r="13"/>` + (isSharp(p) ? `<rect class="hd sharp${on}" data-i="${i}" x="${cx - 5}" y="${cy - 5}" width="10" height="10" rx="1.5" transform="rotate(45 ${cx} ${cy})"/>` : `<circle class="hd${on}" data-i="${i}" cx="${cx}" cy="${cy}" r="5.5"/>`); }).join('');
    let lines = '', knobs = '';
    if (sel >= 0 && sel < P.length) { const p = P[sel], h = handlesOf(P, sel), cx = X(p[0]), cy = Y(p[1]);
      for (const [w, v] of [['o', h.o], ['i', h.i]]) if (v) { const hx = X(p[0] + v[0]), hy = Y(p[1] + v[1]); lines += `<line class="hln" x1="${cx}" y1="${cy}" x2="${hx}" y2="${hy}"/>`; knobs += `<circle class="hh" data-h="${w}" cx="${hx}" cy="${hy}" r="9"/><circle class="hk${h.auto ? ' auto' : ''}" data-h="${w}" cx="${hx}" cy="${hy}" r="3.8"/>`; } }
    hl.innerHTML = lines; hs.innerHTML = knobs;
    for (const b of ctl.querySelectorAll('[data-m]')) { b.disabled = sel < 0; b.setAttribute('aria-pressed', sel >= 0 && (b.dataset.m === 'sharp') === isSharp(P[sel])); }
    ctx.mark(box, !same(P, ctx.base()[k]));
  };
  const changed = (final) => { draw(); ctx.onChange(final); };
  const sv = (e) => { const b = svg.getBoundingClientRect(); return [((e.clientX - b.left) * W) / b.width, ((e.clientY - b.top) * H) / b.height]; };
  const at = (e) => { const [sx, sy] = sv(e); return [ux(sx), uy(sy)]; };
  const remove = (i) => { const P = get(); if (P.length <= MIN || (!closed && (i <= 0 || i >= P.length - 1))) return; set(P.filter((_, j) => j !== i)); sel = -1; changed(true); };
  /** the nearest place on the drawn curve to a spot (svg units): its distance, the spot, and the segment it lies on (a + there adds a point after that segment's first point) */
  const nearest = (sx, sy) => {
    const P = get(), poly = sampleCurve(P, PER).map(([x, y]) => [X(x), Y(y)]); let best = 1e9, bp = null, bj = 0;
    for (let j = 0; j < poly.length - 1; j++) { const [ax, ay] = poly[j], [bx, by] = poly[j + 1], vx = bx - ax, vy = by - ay, L2 = vx * vx + vy * vy || 1e-9, t = Math.max(0, Math.min(1, ((sx - ax) * vx + (sy - ay) * vy) / L2)), qx = ax + vx * t, qy = ay + vy * t, dd = (sx - qx) ** 2 + (sy - qy) ** 2; if (dd < best) { best = dd; bp = [qx, qy]; bj = j; } }
    return { d: Math.sqrt(best), p: bp, seg: Math.min(last(P) - 1, Math.floor(bj / PER)) };
  };
  /** run a drag: move(ev) on every pointer move, and the final rebuild on release */
  const run = (e, move) => {
    e.preventDefault(); drag = true; hidePlus(); try { svg.setPointerCapture(e.pointerId); } catch (err) { /* a synthetic pointer (tests) */ }
    const up = () => { drag = false; svg.removeEventListener('pointermove', move); svg.removeEventListener('pointerup', up); svg.removeEventListener('pointercancel', up); set(get()); changed(true); };
    svg.addEventListener('pointermove', move); svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
  };
  const dragPoint = (e, idx) => {
    sel = idx; draw();
    run(e, (ev) => {
      const P = clone(get()), [x, y] = at(ev), end = idx === 0 || idx === P.length - 1; let nx = x, ny = y;
      if (!path) { const lo = idx > 0 ? P[idx - 1][0] + 0.01 : x0, hi = idx < P.length - 1 ? P[idx + 1][0] - 0.01 : x1; nx = end ? P[idx][0] : Math.min(hi, Math.max(lo, x)); }
      if (spec.grounded && end) ny = 0; P[idx][0] = Math.min(x1, Math.max(x0, nx)); P[idx][1] = Math.min(y1, Math.max(y0, ny)); ctx.params()[k] = P; changed(false);
    });
  };
  /** how much of a handle (offset v from point pt) fits inside the drawing: 1 = all of it */
  const room = (pt, v) => {
    const px = X(pt[0]), py = Y(pt[1]), dx = X(pt[0] + v[0]) - px, dy = Y(pt[1] + v[1]) - py; let kk = 1;
    if (dx > 0) kk = Math.min(kk, (W - 5 - px) / dx); if (dx < 0) kk = Math.min(kk, (5 - px) / dx); if (dy > 0) kk = Math.min(kk, (H - 5 - py) / dy); if (dy < 0) kk = Math.min(kk, (5 - py) / dy); return Math.max(0, kk);
  };
  const dragHandle = (e, which) => {
    const idx = sel; if (idx < 0) return;
    run(e, (ev) => {
      const P = clone(get()), pt = P[idx], N = P.length, [x, y] = at(ev), cur = handlesOf(P, idx), gapN = idx < N - 1 ? P[idx + 1][0] - pt[0] : 0, gapP = idx > 0 ? pt[0] - P[idx - 1][0] : 0, h = [x - pt[0], y - pt[1]], both = !ev.altKey && !isSharp(pt);
      let o = cur.o ?? [0, 0], i = cur.i ?? [0, 0];
      if (which === 'o') { o = limitHandle(h, 1, spec, gapN); if (both) i = limitHandle([-o[0], -o[1]], -1, spec, gapP); }
      else { i = limitHandle(h, -1, spec, gapP); if (both) o = limitHandle([-i[0], -i[1]], 1, spec, gapN); }
      if (!closed && idx === 0) i = [0, 0]; if (!closed && idx === N - 1) o = [0, 0];
      const kk = Math.min(room(pt, o), room(pt, i)); if (kk < 1) { o = [o[0] * kk, o[1] * kk]; i = [i[0] * kk, i[1] * kk]; }      // both knobs stay inside the drawing, so neither is ever out of reach
      P[idx] = withHandles(pt, o, i); ctx.params()[k] = P; changed(false);
    });
  };
  const addAfter = (e, seg, px, py) => {
    const P = get(); if (P.length >= MAX) { ctx.toast('That is as many points as this line takes'); return; }
    const np = clone(P); np.splice(seg + 1, 0, [+ux(px).toFixed(4), +uy(py).toFixed(4)]); set(np); dragPoint(e, seg + 1);
  };
  svg.addEventListener('pointerdown', (e) => {
    const t = e.target; svg.focus({ preventScroll: true });
    if (t.dataset?.h) { dragHandle(e, t.dataset.h); return; }
    if (t.classList?.contains('add') && spot) { addAfter(e, spot.seg, spot.p[0], spot.p[1]); return; }
    const i = t.dataset?.i; if (i == null) { sel = -1; draw(); return; }
    const idx = +i; if (e.altKey || e.button === 2) { e.preventDefault(); remove(idx); return; }
    dragPoint(e, idx);
  });
  svg.addEventListener('pointermove', (e) => {
    if (drag) return; const t = e.target;
    if (t.dataset?.h) { hidePlus(); say(HINT.handle); return; }
    if (t.dataset?.i != null) { hidePlus(); const i = +t.dataset.i, P = get(); say(spec.grounded && (i === 0 || i === P.length - 1) ? HINT.foot : HINT.point); return; }
    if (t.classList?.contains('add')) { say(HINT.add); return; }
    const [sx, sy] = sv(e), n = nearest(sx, sy), P = get();
    const far = P.every((p) => Math.hypot(X(p[0]) - n.p[0], Y(p[1]) - n.p[1]) > 15) && ![...hs.querySelectorAll('.hk')].some((c) => Math.hypot(+c.getAttribute('cx') - n.p[0], +c.getAttribute('cy') - n.p[1]) <= 13);
    if (n.d < 11 && far && P.length < MAX) { spot = n; plus.setAttribute('transform', `translate(${n.p[0].toFixed(1)} ${n.p[1].toFixed(1)})`); plus.setAttribute('visibility', 'visible'); say(HINT.add); }
    else { hidePlus(); say(sel >= 0 ? HINT.picked : HINT.idle); }
  });
  svg.addEventListener('pointerleave', () => { if (!drag) hidePlus(); });
  svg.addEventListener('contextmenu', (e) => { e.preventDefault(); const i = e.target.dataset?.i; if (i != null) remove(+i); });
  svg.addEventListener('dblclick', (e) => {
    const h = e.target.dataset?.h; if (h != null && sel >= 0) { const P = clone(get()); P[sel] = noHandles(P[sel]); set(P); changed(true); return; }   // a handle: automatic again
    if (e.target.dataset?.i != null || e.target.classList?.contains('add')) return; const P = get(); if (P.length >= MAX) { ctx.toast('That is as many points as this line takes'); return; } const [x, y] = at(e); let ins;
    if (!path) { ins = P.findIndex((q) => q[0] > x); if (ins < 1) return; }
    else { const poly = sampleCurve(P, PER), per = poly.length - 1, n = P.length - 1, sx = (ph / (vy1 - vy0)) / (pw / (vx1 - vx0)); let best = 1e9, bi = 0; poly.forEach(([px, py], j) => { const dd = (px - x) ** 2 + ((py - y) * sx) ** 2; if (dd < best) { best = dd; bi = j; } }); ins = Math.min(n, Math.max(1, Math.ceil(bi / (per / n)))); }
    const np = clone(P); np.splice(ins, 0, [x, y]); set(np); sel = ins; changed(true);
  });
  svg.addEventListener('keydown', (e) => {
    if (sel < 0) return; const P = clone(get()), i = sel, end = i === 0 || i === P.length - 1;
    if (e.key === 's' || e.key === 'S') { P[i] = flag(P[i], !isSharp(P[i])); set(P); changed(true); e.preventDefault(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { remove(i); e.preventDefault(); }
    else if (e.key.startsWith('Arrow')) { const st = e.shiftKey ? 0.05 : 0.01;
      if (e.key === 'ArrowLeft' && !(!path && end)) P[i][0] -= st; if (e.key === 'ArrowRight' && !(!path && end)) P[i][0] += st;
      if (e.key === 'ArrowUp' && !(spec.grounded && end)) P[i][1] += st * (y1 - y0); if (e.key === 'ArrowDown' && !(spec.grounded && end)) P[i][1] -= st * (y1 - y0); set(P); changed(false); e.preventDefault(); }
  });
  ctl.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return; const P = clone(get());
    if (b.dataset.m && sel >= 0) { P[sel] = flag(P[sel], b.dataset.m === 'sharp'); set(P); changed(true); }
    else if (b.dataset.a === 'reset') { set(JSON.parse(JSON.stringify(d.default))); sel = -1; changed(true); }
    else if (b.dataset.a === 'mirror') { set(mirror(P)); sel = -1; changed(true); }
  });
  box.refresh = draw; draw(); return box;
}
/** the editor's look (and the (i) tip's) for a page without recipes-lab.css and the app shell (the playground): the app's own tokens, so a restyled panel carries it; once a page */
export function curveStyles() {
  if (document.getElementById('curve-css')) return;
  const css = `
.curve { --c-ink: var(--ink, #ece8df); --c-ink2: var(--ink2, rgba(236,232,223,.64)); --c-ink3: var(--ink3, rgba(236,232,223,.38)); --c-hair: var(--hair, rgba(255,255,255,.09)); --c-hair2: var(--hair2, rgba(255,255,255,.16)); --c-teal: var(--teal, #8ee0cf); --c-sans: var(--sans, Inter, ui-sans-serif, system-ui, "Segoe UI", sans-serif); margin: 4px 0 10px; }
.curve svg { display: block; width: 100%; border-radius: 10px; background: rgba(255,255,255,.03); box-shadow: inset 0 0 0 1px var(--c-hair); touch-action: none; outline: none; } .curve svg:focus-visible { box-shadow: inset 0 0 0 1.5px rgba(142,224,207,.6); }
.curve .gl { stroke: rgba(255,255,255,.06); stroke-width: 1; } .curve .ax { stroke: rgba(255,255,255,.16); stroke-width: 1; stroke-dasharray: 2 4; } .curve .gnd { stroke: rgba(255,255,255,.28); stroke-width: 1.2; }
.curve .line { fill: none; stroke: var(--c-teal); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; } .curve .fill { fill: rgba(142,224,207,.1); stroke: none; } .curve .ghost { fill: none; stroke: rgba(142,224,207,.38); stroke-width: 1.2; stroke-dasharray: 3 3; }
.curve .hd { fill: #101215; stroke: var(--c-ink); stroke-width: 1.6; cursor: grab; transition: stroke .15s, fill .15s; } .curve .hd:hover, .curve .hd.on { stroke: var(--c-teal); } .curve .hd.on { fill: rgba(142,224,207,.35); } .curve .hit { fill: transparent; cursor: grab; }
.curve .cap, .curve .hint { font: 400 10px var(--c-sans); fill: var(--c-ink3); pointer-events: none; } .curve .hint { opacity: 0; transition: opacity .25s; } .curve svg:hover .hint, .curve svg:focus-visible .hint { opacity: 1; }
.curve .add { fill: #101215; stroke: var(--c-teal); stroke-width: 1.4; cursor: copy; } .curve .add:hover { fill: rgba(142,224,207,.25); } .curve .pm { stroke: var(--c-teal); stroke-width: 1.6; stroke-linecap: round; fill: none; pointer-events: none; }
.curve .hln { stroke: rgba(142,224,207,.5); stroke-width: 1; pointer-events: none; } .curve .hk { fill: #101215; stroke: var(--c-teal); stroke-width: 1.4; cursor: grab; transition: fill .15s; } .curve .hk.auto { stroke-opacity: .7; } .curve .hh { fill: transparent; cursor: grab; } .curve .hh:hover + .hk, .curve .hk:hover { fill: rgba(142,224,207,.45); }
.curve .ctl { display: flex; align-items: center; gap: 6px; margin-top: 6px; } .curve .ctl .inf { margin-left: auto; }
.curve .tb { border: 1px solid var(--c-hair); background: transparent; color: var(--c-ink2); font: 500 12px var(--c-sans); padding: 4px 9px; border-radius: 6px; cursor: pointer; transition: background .2s, color .2s; }
.curve .tb:hover { color: var(--c-ink); }
.inf { appearance: none; position: relative; display: inline-flex; align-items: center; justify-content: center; flex: none; width: 15px; height: 15px; margin-left: 6px; padding: 0; vertical-align: -2px; border-radius: 50%; border: 1px solid var(--hair2, rgba(255,255,255,.16)); background: transparent; color: var(--ink3, rgba(236,232,223,.38)); cursor: help; font: italic 500 9.5px/1 Georgia, "Times New Roman", serif; }
.inf::before { content: "i"; } .inf::after { content: ""; position: absolute; inset: -7px; }
.inf:hover, .inf:focus-visible, .inf[aria-describedby] { color: var(--teal, #8ee0cf); border-color: rgba(142,224,207,.5); background: rgba(142,224,207,.08); outline: none; }
#infotip { position: fixed; z-index: 90; left: 0; top: 0; max-width: min(280px, calc(100vw - 16px)); padding: 9px 12px; border-radius: 10px; background: rgba(13,14,17,.94); border: 1px solid var(--hair2, rgba(255,255,255,.16)); box-shadow: 0 10px 34px rgba(0,0,0,.45); color: var(--ink2, rgba(236,232,223,.64)); font: 400 11.5px/1.5 var(--sans, Inter, system-ui, sans-serif); white-space: pre-line; pointer-events: none; opacity: 0; transform: translateY(3px); transition: opacity .18s, transform .18s; }
#infotip.on { opacity: 1; transform: none; }
@media (prefers-reduced-motion: reduce) { .curve *, #infotip { transition: none !important; } }`;
  document.head.append(Object.assign(document.createElement('style'), { id: 'curve-css', textContent: css }));
}
/** symmetric about the middle between the first and the last point: the left half is kept, the right half is its mirror image (the point on the axis stays once); handles are mirrored with their points */
export function mirror(P) {
  const xc = (P[0][0] + P[P.length - 1][0]) / 2, L = P.filter((q) => q[0] < xc - 0.02), C = P.filter((q) => Math.abs(q[0] - xc) <= 0.02);
  const flip = (q) => { const f = [2 * xc - q[0], q[1]]; if (isSharp(q) || hasHandle(q)) f.push(isSharp(q) ? 1 : 0); if (hasHandle(q)) f.push(-q[5], q[6], -q[3], q[4]); return f; };
  const R = L.map(flip).reverse(), mid = C.length ? [[xc, C.reduce((a, q) => Math.max(a, q[1]), 0), ...(C.some(isSharp) ? [1] : [])]] : [];
  return [...L, ...mid, ...R];
}
