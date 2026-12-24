// build-knob-log.js: THE LOG KNOB. A knob option: any slider row may declare `log: true` (min > 0). Equal travel then gives equal ratios (0.001 -> 0.01 -> 0.1 -> 1 take the same distance), the value shows with enough digits to read 0.0015, a click on the value types an exact number, and Shift while dragging moves ten times finer. logPos(v, min, max) -> 0..1 logVal(p, min, max) -> v knobPos(row) / knobVal(row, p) (log or linear by row.log) fmtKnob(v) -> '0.0015' parseKnob('1.5e-3') -> 0.0015 or null roundKnob(v) -> v kept to 3 significant digits (what a log row saves; the old r2 rounding turned 0.0015 into 0) fineDrag(input, { pos, set, done }) -> Shift + drag on a range input moves it at a tenth of the pointer's travel (pos(): 0..1 now; set(p) while dragging; done(p0, p1) on release)
export const LOG_STEPS = 1000;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const logPos = (v, min, max) => (max > min && min > 0 ? clamp(Math.log(Math.max(min, v) / min) / Math.log(max / min), 0, 1) : 0);
export const logVal = (p, min, max) => min * (max / min) ** clamp(p, 0, 1);
export const knobPos = (r) => (r.log ? logPos(+r.value, +r.min, +r.max) : clamp((+r.value - +r.min) / (+r.max - +r.min || 1), 0, 1));
export const knobVal = (r, p) => (r.log ? logVal(p, +r.min, +r.max) : +r.min + clamp(p, 0, 1) * (+r.max - +r.min));
export const roundKnob = (v) => (v === 0 || !Number.isFinite(v) ? v : +(+v).toPrecision(3));
/** three significant digits, no trailing zeros: 0.0015, 0.0123, 0.25, 1.25, 12.5, 200 */
export function fmtKnob(v) { if (!Number.isFinite(+v)) return ''; const a = Math.abs(+v); if (a >= 100) return String(Math.round(+v)); return String(+(+v).toPrecision(3)); }
export function parseKnob(t) { const v = parseFloat(String(t ?? '').trim().replace(',', '.').replace(/^×/, '')); return Number.isFinite(v) ? v : null; }

/** Shift + drag: a tenth of the pointer's travel (the native slider is bypassed for that drag) */
export function fineDrag(input, { pos, set, done }) {
  input.addEventListener('pointerdown', (e) => {
    if (!e.shiftKey || e.button !== 0) return; e.preventDefault(); e.stopPropagation();
    const w = Math.max(40, input.getBoundingClientRect().width), x0 = e.clientX, p0 = pos(); let p = p0;
    const mv = (ev) => { p = clamp(p0 + ((ev.clientX - x0) / w) * 0.1, 0, 1); set(p); };
    const up = () => { removeEventListener('pointermove', mv, true); removeEventListener('pointerup', up, true); done(p0, p); };
    addEventListener('pointermove', mv, true); addEventListener('pointerup', up, true);
  });
}
