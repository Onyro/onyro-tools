// lod-drawn.js: IS THIS OBJECT DRAWN?. The LOD service's adoptMeshes (lod-service.js) hides every source it takes in (visible = false, userData.lodHidden) and draws it as an instance of its kind. three's Raycaster still hits the hidden source (it does not test visible), so a pick that then walks the parents' visible threw the hit away: every piece that repeats (dining chairs, armchairs, a pair of coffee tables) could not be picked, a unique sofa could. lodDrawn(o) is the one test for picks, brushes and surface walks: shown when o and every parent are visible, a source the service draws counting as visible. import { lodDrawn } from '/sdk/src/recipes/lod-drawn.js'; hits.find((h) => lodDrawn(h.object)) Tiny on purpose:
/** true when o and every parent are shown; a mesh the LOD service draws in its place (userData.lodHidden) counts as shown */
export function lodDrawn(o) {
  for (let q = o; q; q = q.parent) if (q.visible === false && !q.userData?.lodHidden) return false;
  return true;
}
