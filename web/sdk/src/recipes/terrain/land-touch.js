// land-touch.js: every in-place land height edit says so. landTouch(mesh?, mesh2?...) bumps userData.occluderVersion on each land mesh given and calls globalThis.__lodTouch?.() (a no-op when the LOD rest is not merged or not on this page) landTouches() how many touches so far (checks)
let n = 0;
export function landTouch(...meshes) {
  n++; for (const m of meshes) if (m && typeof m === 'object') { const u = m.userData ?? (m.userData = {}); u.occluderVersion = (u.occluderVersion | 0) + 1; }
  try { globalThis.__lodTouch?.(); } catch (e) { void e; }
}
export const landTouches = () => n;
globalThis.__landTouch = landTouch;
