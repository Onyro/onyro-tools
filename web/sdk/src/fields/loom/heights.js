// heights.js: the first Loom height fields, loom.<name>@1, each 0..1 so a positive amount always moves a surface outward. Each is a Loom graph wrapped by wrap.js, so its frequency and seed are live uniforms (0 new pipelines).
import { F, Param } from './field.js';
import { defineLoomField } from './wrap.js';

const FREQ = (d, words = 'bumps per metre') => ({ type: 'number', default: d, min: 0.1, max: 40, words });
const SEED = { type: 'int', default: 1, min: 0, max: 100000, words: 'which pattern' };
const DETAIL = { type: 'number', default: 0.35, min: 0, max: 1, words: 'how much fine grain rides on top' };

function rock() {
  const freq = new Param('frequency', 3), seed = new Param('seed', 1), detail = new Param('detail', 0.35);
  const big = F.fbm({ freq, seed, octaves: 4, kind: 'ridged' }).remap(-1, 1, 0, 1), fine = F.fbm({ seed, octaves: 3 }, F.position().mul(F.param(freq).mul(6))).remap(-1, 1, 0, 1);
  return big.mix(fine, F.param(detail).mul(0.5)).saturate();
}
function cells() {
  const freq = new Param('frequency', 4), seed = new Param('seed', 1), detail = new Param('detail', 0.35);
  const v = F.voronoi({ freq, seed }), dome = v.x.oneMinus().saturate().pow(1.5);
  return dome.mix(F.fbm({ seed, octaves: 2 }, F.position().mul(F.param(freq).mul(5))).remap(-1, 1, 0, 1), F.param(detail).mul(0.4)).saturate();
}
function ripples() {
  const freq = new Param('frequency', 2), seed = new Param('seed', 1), detail = new Param('detail', 0.35);
  const warp = F.fbm({ freq, seed, octaves: 3 }), band = F.position().y.mul(F.param(freq)).mul(6.2832).add(warp.mul(F.param(detail).mul(8).add(1)));
  return band.sin().mul(0.5).add(0.5);
}

export const LOOM_HEIGHTS = [
  defineLoomField({ name: 'rock', graph: rock(), words: 'rough ridged rock with a fine grain', params: { frequency: FREQ(3), seed: SEED, detail: DETAIL } }),
  defineLoomField({ name: 'cells', graph: cells(), words: 'rounded cells like a sponge or a coral skin', params: { frequency: FREQ(4, 'cells per metre'), seed: SEED, detail: DETAIL } }),
  defineLoomField({ name: 'ripples', graph: ripples(), words: 'flowing bands, warped like sand ripples or growth rings', params: { frequency: FREQ(2, 'bands per metre'), seed: SEED, detail: { ...DETAIL, words: 'how much the bands wander' } } }),
].map((x) => x.def);
