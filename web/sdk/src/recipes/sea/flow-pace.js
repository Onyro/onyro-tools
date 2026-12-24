// flow-pace.js. A river's three flow textures (water-river.js bakeFlowAsync: flow, wake, shape, rgba16float over the river's footprint at 0.5 m) went to the card whole in one second: arm A19, 530 x 4096 each, 51.3 MB at t 70 s, the open's texture spike. On a page with the one upload pacer (sdk/src/lens/paint/upload-pace.js) they are made EMPTY on the card and their rows go up in bands on the pacer's RATE lane (12 MB a second, one band a step a texture). F.ready resolves true once all three are on the card; the water binds them only then (waterMaterial keeps its zero texture till then): never a half-written field on screen. A band the pacer gives up on (a deadline, a failed write): three uploads that texture whole, as before, and ready still resolves. Node-testable: the pacer and the renderer are passed in. paceFlowTextures(F, { W, H, list: [[tex, halves, name],...] }, renderer, UP) -> F.ready; F.up { paced, bands, bytes, fails }
export function paceFlowTextures(F, { W, H, list }, R, UP, { deadlineMs = 20000 } = {}) {
  const rb = W * 8, up = (F.up = { paced: true, bands: 0, bytes: 0, fails: 0 });
  const whole = (t) => { up.fails++; t.source.dataReady = true; t.needsUpdate = true; return true; };
  const one = (t, h, name) => {
    t.source.dataReady = false; try { R?.initTexture?.(t); } catch (e) { /* made at its first use */ }
    return UP.pushBands(t, 'flow-' + name, { rows: H, rowBytes: rb, rate: true, deadlineMs, write: (dev, gt, y0, y1) => { dev.queue.writeTexture({ texture: gt, origin: { x: 0, y: y0 } }, h.subarray(y0 * W * 4, y1 * W * 4), { offset: 0, bytesPerRow: rb }, { width: W, height: y1 - y0 }); up.bands++; up.bytes += (y1 - y0) * rb; } })
      .then((ok) => (ok ? true : whole(t)), () => whole(t));
  };
  F.ready = Promise.all(list.map(([t, h, name]) => one(t, h, name))).then(() => true);
  return F.ready;
}
