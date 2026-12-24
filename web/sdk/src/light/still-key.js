// still-key.js: an accumulator that restarts every frame shows one noisy sample with a frame-0 noise pattern). step(parts, forced): parts = [camera, projection, sun direction, sun intensity, version] as strings; still when every part equals last frame's. diag counts frames, still / moving frames and which part changed.
export const STILL_PARTS = ['cam', 'proj', 'sun', 'intensity', 'version'];
export function createStillTracker() {
  let prev = null; const diag = { frames: 0, still: 0, moving: 0, why: Object.fromEntries([...STILL_PARTS, 'forced'].map((k) => [k, 0])), last: '', run: 0, maxRun: 0 };
  return {
    diag,
    step(parts, forced = false) {
      diag.frames++; let same = prev !== null && !forced;
      if (forced) { diag.why.forced++; diag.last = 'forced'; }
      else if (prev === null) diag.last = 'first';
      else for (let i = 0; i < parts.length; i++) if (parts[i] !== prev[i]) { same = false; diag.why[STILL_PARTS[i]]++; diag.last = STILL_PARTS[i]; break; }
      prev = parts; if (same) { diag.still++; diag.run++; if (diag.run > diag.maxRun) diag.maxRun = diag.run; } else { diag.moving++; diag.run = 0; }
      return same;
    },
  };
}
// the settle's two small decisions, pure so a node test can hold them.
/** the tap rotation of settle frame n (0: live, the taps stay where they were; n >= 1: a golden-ratio step, so the shadow and depth-of-field taps of 32 frames cover the disc instead of repeating one pattern) */
export const stillSeedAt = (n) => (n > 0 ? (n * 0.6180339887498949) % 1 : 0);
/* a settled picture holds when every frame is folded, the denoised picture has faded in (or there is no denoiser) and no light is still coming */
export const canHold = ({ n = 0, frames = 32, denoise = true, hasDen = false, fade = 0, lightComing = false, denoiseFailed = false } = {}) => n >= frames && !lightComing && (!denoise || denoiseFailed || (hasDen && fade >= 1));
/** the scene's cheap change key: what appears or disappears (children, geometries, textures) changes it; with the camera, the inputs and the page's own hold it returns a held still to live */
export const sceneKey = (scene, renderer) => (scene?.children?.length ?? 0) + ':' + (renderer?.info?.memory?.geometries ?? 0) + ':' + (renderer?.info?.memory?.textures ?? 0);
/*
 * contact shadows at rest. rest(frame) is true when the last march still holds: the camera, the sun and the knobs are unchanged (frame.still, past the first
 * three still frames), no caster was added, moved or hidden and nothing was invalidated (the page's shadow cache, sdk/src/speed/shadow-cache.js, as globalThis.__speed.shadows), and
 * this is not a wind frame (every 8th still frame, only while something sways and the wind is not held: __lensFrozen, the still photo holds it while it rests). A page with no shadow
 * cache redraws every 8th still frame. One rule for screen-light.js, onyro-light.js and screen-light.js. Pure: Node tests it (light-still-test.mjs)
 */
export function createContactRest(g = globalThis) {
  let world = null;
  return (frame) => {
    if (!frame?.still || frame.count <= 2) { world = null; return false; }
    const sc = g.__speed?.shadows?.stats; if (!sc?.reasons) return frame.count % 8 !== 0;
    const w = sc.reasons.casters + ':' + sc.reasons.invalidate; if (world === null) world = w;
    if (w !== world) { world = w; return false; }
    return !(sc.swayers !== 0 && !g.__lensFrozen && frame.count % 8 === 0);
  };
}
