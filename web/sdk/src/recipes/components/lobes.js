// lobes.js: the coral world's fine detail in the shader, shared TSL functions. Never a copy per member: the skin shader (skin.js, coral detail) and the clouds port call these same functions. cauliflowerLobes(TSL, p, { octaves, gain, lacunarity, R, beadR }) bumps on bumps: hemispherical caps sqrt(1 - F1^2 / R^2) round Worley points over turned octaves (after "Clouds" by @freeborn, MIT, fragcoord.xyz/s/ciytgaml; reference/oss/freeborn-clouds/SOURCE.md; a TSL rewrite, no pasted code). v2: up to five octaves, and the last one can be BEADS. p in lobe cells (the position times lobes per metre). -> about 0 (between).. 1 (a crown) pores(TSL, p, { R }) 1 at a pore's centre.. 0 off it (Worley) rdOf(TSL, tex, p, n, scale) the baked reaction-diffusion texture (rd.js; R maze, G spots, B holes) sampled triplanar at `scale` tiles per metre -> vec3 combed(TSL, p, d, { freq, stretch }) fine combed fibres running along the unit direction d (noise squeezed along d, ridged) -> 0 (a groove).. 1 (a fibre's crest) Each fades out where its cells would be finer than about two pixels (fwidth, or the texture's mips), so far off the detail goes quiet instead of shimmering. an orthonormal turn between octaves (about 37 deg on two axes)
const TURN = [[0.80, 0.36, -0.48], [-0.60, 0.48, -0.64], [0.0, 0.80, 0.60]];

export function cauliflowerLobes(TSL, p, o = {}) {
  const { float, vec3, sqrt, max, clamp, fwidth, length, cos, min, mx_worley_noise_float } = TSL, N = Math.max(1, Math.min(5, o.octaves ?? 3)), gain = o.gain ?? 0.5, lac = o.lacunarity ?? 2.13, R = o.R ?? 0.85, bR = o.beadR ?? R, bG = o.beadGain ?? null;
  // v3: soft: true gives each lobe a smooth dome (a raised cosine) instead of a hemisphere, whose vertical edge made a bright and dark ring round every cap in the bumped normal (rings like chain mail up close); the dome lights like a ball
  const soft = o.soft === true;
  let q = p, h = float(0), amp = 1, tot = 0;
  for (let k = 0; k < N; k++) {
    const r = k === N - 1 ? bR : R, f1 = mx_worley_noise_float(q, 0.9, 0), fade = clamp(float(1.6).sub(length(fwidth(q)).mul(2.2)), 0, 1);
    const cap = soft ? cos(min(f1.div(r), 1).mul(Math.PI)).mul(0.5).add(0.5) : sqrt(max(float(1).sub(f1.mul(f1).div(r * r)), 0));
    const a = k === N - 1 && bG != null ? bG : amp; h = h.add(cap.mul(a).mul(fade)); tot += a; amp *= gain;
    if (k < N - 1) q = vec3(q.x.mul(TURN[0][0]).add(q.y.mul(TURN[0][1])).add(q.z.mul(TURN[0][2])), q.x.mul(TURN[1][0]).add(q.y.mul(TURN[1][1])).add(q.z.mul(TURN[1][2])), q.x.mul(TURN[2][0]).add(q.y.mul(TURN[2][1])).add(q.z.mul(TURN[2][2]))).mul(lac).add(vec3(1.7, 9.2, 3.1).mul(k + 1));
  }
  return h.div(tot);
}
export function pores(TSL, p, o = {}) {
  const { float, smoothstep, clamp, fwidth, length, mx_worley_noise_float } = TSL, R = o.R ?? 0.32;
  const f1 = mx_worley_noise_float(p, 0.85, 0), fade = clamp(float(1.4).sub(length(fwidth(p)).mul(2.5)), 0, 1);
  // never smoothstep(high, low, x): WGSL leaves a reversed edge pair undefined
  return float(1).sub(smoothstep(float(R * 0.35), float(R), f1)).mul(fade);
}
/** the baked reaction-diffusion patterns (R maze, G spots, B holes), triplanar: three taps of one tileable texture, blended by the normal's fourth power */
export function rdOf(TSL, tex, p, n, scale) {
  const { texture, abs } = TSL, a = abs(n), a2 = a.mul(a), w4 = a2.mul(a2), w = w4.div(w4.x.add(w4.y).add(w4.z).add(1e-4)).toVar(), q = p.mul(scale).toVar();
  return texture(tex, q.yz).rgb.mul(w.x).add(texture(tex, q.xz).rgb.mul(w.y)).add(texture(tex, q.xy).rgb.mul(w.z));
}
/** fine fibres combed along d: a noise squeezed along d (stretch: how much longer than wide), ridged, two octaves; fades out under two pixels */
/*
 * STRATA:
 * bands across `d` (the trunk's axis, or world up for the strata land), warped by a slow noise so they flow and pinch, each band a rounded sheet with a sharp groove under it; fades out
 * where the bands would be finer than a pixel. p: position (m), d: unit direction across which the bands stack, o: { freq (bands per metre), warp (bands of flow), warpScale (per metre) }
 * -> 0 in a groove .. 1 on a sheet's crown. Shared by the coral skin (strataDepth) and the strata land.
 */
export function strata(TSL, p, d, o = {}) {
  const { float, abs, clamp, dot, fwidth, fract, pow, mx_noise_float } = TSL, f = o.freq ?? 40, w = o.warp ?? 1.6, ws = o.warpScale ?? 2.2;
  const s = dot(p, d).mul(f).add(mx_noise_float(p.mul(ws)).mul(w)).add(mx_noise_float(p.mul(ws * 3.1).add(7.3)).mul(w * 0.25)).toVar(), fade = clamp(float(1.6).sub(fwidth(s).mul(2.2)), 0, 1);
  const x = fract(s), sheet = float(1).sub(pow(abs(x.mul(2).sub(1)), 3));
  return sheet.sub(0.6).mul(fade).add(0.6);
}
export function combed(TSL, p, d, o = {}) {
  const { float, abs, clamp, dot, fwidth, length, mx_noise_float } = TSL, k = 1 / Math.max(1.5, o.stretch ?? 14), f = o.freq ?? 60;
  const q = p.sub(d.mul(dot(p, d).mul(1 - k))).mul(f).toVar(), fade = clamp(float(1.5).sub(length(fwidth(q)).mul(1.4)), 0, 1);
  const r1 = float(1).sub(abs(mx_noise_float(q))), r2 = float(1).sub(abs(mx_noise_float(q.mul(2.7).add(4.1))));
  return r1.mul(r1).mul(0.65).add(r2.mul(r2).mul(0.35)).sub(0.45).mul(fade).add(0.45);
}
