// depth-mode.js: the one place that knows which way the depth buffer runs. Step 1 (this file today): helpers adopted everywhere, NO change of behaviour while the switch is off (?revz=1 or the Switches row turns the reversed path on, later steps). revOf(camera) the flag Frustum.setFromProjectionMatrix wants: cs undefined = three's own default, exactly as the bare call was isRev(renderer) renderer.reversedDepthBuffer isSkyDepth(TSL, d) 1 pixel of the sky: depth >= 0.99999 forward, <= 0.00001 reversed (three's isBackgroundDepth, with our tolerance) depthTexture(THREE, w, h, renderer) the one way to make a DepthTexture: float when the renderer is reversed
export const revOf = (camera) => camera?.reversedDepth === true;
export const isRev = (renderer) => renderer?.reversedDepthBuffer === true;
export function frustumFrom(f, m, camera, cs) { return f.setFromProjectionMatrix(m, cs, revOf(camera)); }
export function revzOn(query = typeof location !== 'undefined' ? location.search : '') { return /[?&]revz=1(&|$)/.test(query) || (() => { try { return globalThis.localStorage?.getItem('gl.speed.revz') === '1'; } catch { return false; } })(); }
let ACTIVE = null;
/** the page's renderer, noted once where it is made (web/build.js), so a shader built anywhere reads the same direction */
export function noteRenderer(r) { ACTIVE = r; return r; }
const rendererOf = (r) => r ?? ACTIVE;   /* never globalThis.BUILD: a shader built before BUILD exists must read the same direction; the page that makes a reversed renderer notes it first */
/** the sky pixel: depth >= 1 - tol forward, <= tol reversed. tol 0 is exactly the old greaterThanEqual(1) / not lessThan(1); 1e-5 the old 0.99999 */
/* the page's direction now (the renderer noted by noteRenderer): */
export const revNow = () => isRev(rendererOf());
export function isSkyDepth(TSL, d, tol = 0, renderer) { return isRev(rendererOf(renderer)) ? d.lessThanEqual(tol) : d.greaterThanEqual(1 - tol); }
/** the surface pixel: the old d.lessThan(1) (tol 0) or d.lessThan(0.99999) (tol 1e-5) */
export function notSkyDepth(TSL, d, tol = 0, renderer) { return isRev(rendererOf(renderer)) ? d.greaterThan(tol) : d.lessThan(1 - tol); }
export function depthTexture(THREE, w, h, renderer) { const t = new THREE.DepthTexture(w, h); if (isRev(rendererOf(renderer))) t.type = THREE.FloatType; return t; }
/** view z (negative in front) to the depth value the buffer holds: three's viewZToPerspectiveDepth is forward only, its reversed twin is a separate function */
export function viewZToDepth(TSL, viewZ, near, far, renderer) { return (isRev(rendererOf(renderer)) ? TSL.viewZToReversedPerspectiveDepth : TSL.viewZToPerspectiveDepth)(viewZ, near, far); }
