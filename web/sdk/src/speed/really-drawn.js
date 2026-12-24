// @part job: did a render really draw? three counts a draw only when it is encoded, so a one-shot bake can tell a draw the no-stall layer dropped
/*
 * really-drawn.js. The no-stall layer (lens/nostall.js) skips a draw whose pipeline is still being made: the page shows it a frame later, a picture baked once keeps the hole for good. Its own counters
 * (draw-whole.js leftOut) miss two of its ways out (a new pipeline's wait, a dropped pending one). three's info.render.drawCalls goes up in WebGPUBackend.draw, when the draw is encoded, whoever skipped it: count that.
 * reallyDrawn(renderer, draw, n) -> true when draw() encoded at least n draws (and where the renderer has no count: nothing to tell by) *   missedDraws(renderer)           every draw the layer left out so far, all of its ways out: for a picture whose number of draws nobody knows (a whole scene's cube face): it grew over a draw, so the draw had a hole
 */
import { leftOut } from '../lens/draw-whole.js';
export function missedDraws(renderer) { const ns = renderer?.[Symbol.for('lens.nostall')] ?? null, big = renderer?.backend?.[Symbol.for('lens.bigasync')] ?? null; return leftOut(ns) + (ns?.stats?.newWait ?? 0) + (big?.skipped ?? 0) + (big?.dropped ?? 0); }
export const drawCount = (renderer) => renderer?.info?.render?.drawCalls ?? null;
export function reallyDrawn(renderer, draw, n = 1) { const a = drawCount(renderer); draw(); return a === null || drawCount(renderer) - a >= n; }
export const MISS_MAX = 900;   /* frames a bake waits for a pipeline before it is given up (named, never silent) */
