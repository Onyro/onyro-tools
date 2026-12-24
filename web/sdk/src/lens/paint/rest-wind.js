// rest-wind.js: the wind held at zero for one SYNCHRONOUS draw, so a bake that is going to WRITE the frame memory lays it where the surface RESTS, not where this frame's gust had put it. Everything that sways reads one of two things: the scene wind (sdk/src/fields/wind.js sceneWind():.on,.k,.sync() copies it to the uniforms) or a recipe wind (sdk/src/recipes/core.js createWind: U.ws, the strength uniform). Both are held at 0 round the draw and put back in a finally, so the live page never sees the stop: three writes a uniform at the render call and submits that render before the next one is written, so the page's next frame draws with its own wind again. atRestWind(fn, on = true) -> fn()'s value fn must be synchronous (a render call); an async fn would hold the wind off across frames windUniforms() the registry of recipe winds' U (globalThis.__windUs): createWind adds its U there as a WeakRef; a wind not in it is not held ?lensrestwind=0 puts the old behaviour back (the bake draws at the live wind).
export const windUniforms = () => (globalThis.__windUs ??= new Set());
export const restWindOn = () => !/[?&]lensrestwind=0(?![0-9])/.test(globalThis.location?.search ?? '');
export function atRestWind(fn, on = restWindOn()) {
  if (!on) return fn();
  const held = [], W = globalThis.__wind; let was = false;
  try {
    if (W && typeof W.on === 'boolean') { was = W.on; held.push(() => { W.on = was; W.sync?.(); }); W.on = false; W.sync?.(); }
    for (const ref of [...windUniforms()]) { const U = ref?.deref ? ref.deref() : ref; if (!U) { windUniforms().delete(ref); continue; } const ws = U?.ws; if (ws && typeof ws.value === 'number' && ws.value !== 0) { const v = ws.value; ws.value = 0; held.push(() => { ws.value = v; }); } }
    return fn();
  } finally { for (let i = held.length - 1; i >= 0; i--) { try { held[i](); } catch (e) { /* put back what can be */ } } }
}
