// view-size.js: THE STABLE VIEW HEIGHT FOR SIZE-DEPENDENT CHOICES. Quality Auto lowers the drawing ratio while the camera moves (down to 0.5) and gives it back after. A detail level, a reach or a pixel size chosen from renderer.domElement.height therefore shrinks while rotating and pops back on release. viewHeightPx returns the height at rest: the drawing buffer divided by the dynamic-resolution factor (1 when still). viewHeightPx(renderer, fallback) rest height in px; globalThis.__villaLodDrawn = true reads the drawing buffer again (the old code, for before/after checks)
export function dynFactor(g = globalThis) { const k = g.__quality?.dyn?.k; return Number.isFinite(k) && k > 0.05 && k <= 1 ? k : 1; }
export function viewHeightPx(renderer, fallback = 1080, g = globalThis) {
  const h = renderer?.domElement?.height || 0; if (!h) return fallback;
  return g.__villaLodDrawn ? h : h / dynFactor(g);
}
