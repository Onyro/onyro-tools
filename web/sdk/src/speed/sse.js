// Screen-space error: a level of detail is good enough when its geometric error, projected to the screen, is under a tolerance in pixels. Distance alone switches a big rock and a pebble at the same range; size on screen (the LOD service's maxPixels) knows the object but not how coarse each level is; the error knows both. Pure maths, Node-tested. pxPerMetre(view, dist) pixels one metre covers at that distance (view: { fov (deg, vertical), height (px) } or a PerspectiveCamera plus height) screenErrorPx(errM, dist, view) a level's error on screen, in px levelForError(errors, dist, view, tolPx) the coarsest level whose error is under tolPx (errors: metres per level, 0 = full detail) errorOfLevel(radius, tris, tris0) an estimate when a level carries no error of its own: the sagitta of its mean edge on the bound's sphere, over the full mesh's maxPixelsForError(errM, radius, tolPx) the same rule in the LOD service's terms: the bound's diameter on screen at which this level's error reaches tolPx
export const pxPerRadian = (view) => view.height / (2 * Math.tan(((view.fov ?? 50) * Math.PI / 180) / 2));
export const pxPerMetre = (view, dist) => pxPerRadian(view) / Math.max(1e-4, dist);
export const screenErrorPx = (errM, dist, view) => errM * pxPerMetre(view, dist);
export function levelForError(errors, dist, view, tolPx = 1.5) {
  let pick = 0; for (let i = 0; i < errors.length; i++) if (screenErrorPx(errors[i], dist, view) <= tolPx) pick = i; else break;
  return pick;
}
const edgeOf = (radius, tris) => radius * Math.sqrt(16 * Math.PI / (Math.sqrt(3) * Math.max(1, tris)));   /* the mean edge of tris equal triangles over the bound's sphere */
export function errorOfLevel(radius, tris, tris0 = tris) { const a = edgeOf(radius, tris), a0 = edgeOf(radius, tris0); return Math.max(0, (a * a - a0 * a0) / (8 * radius)); }   /* the chord's sagitta a^2 / 8r, over the full mesh's own */
export function maxPixelsForError(errM, radius, tolPx = 1.5) { return errM > 0 ? tolPx * 2 * radius / errM : Infinity; }
