// Texture tiles in the kit: a seamless tile of fine detail under the procedural layers, from two places: the stack's still layers (cache: true) rendered ONCE at load into a tileable texture through the periodic noises, then mipmapped, so the shader keeps only the live layers (o.cache in compileStack, withCache in stack.js) Either way a tile is { color, height, size,... }: colour a linear RGBA8 texture (value / 2, so 0..2), height a half-float texture (h, dh/du, dh/dv) with mipmaps. A mip of the gradient is the gradient of the mip, so a far bump is filtered as the colour is (no shimmer). tileKit(TSL).sample(tile, p, n, { scale, hex, sharp }) -> { d: vec4(h, dh/dp), color: vec3 } triplanar (no UVs), hex-tiled (Mikkelsen 2022, offsets only, so the stored gradient stays true) with textureGrad from the unbroken coordinates (no seams in the mips): 3 planes x 3 cells x 2 textures = 18 samples.
import { drawWhole } from '../lens/draw-whole.js';
import { noiseKit } from './noise.js';
import { compileStack, stillOf } from './stack.js';

const cache = new WeakMap();
export function tileKit(TSL) {
  let K = cache.get(TSL); if (K) return K;
  const { float, vec2, vec3, vec4, floor, fract, dot, abs, pow, step, texture, dFdx, dFdy } = TSL, N = noiseKit(TSL);
  /** one plane: three hex cells round the point, each the tile at its own random offset, blended by the cell weights (sharpened) */
  const plane = (t, uv, axis, hex) => {
    const dx = dFdx(uv), dy = dFdy(uv), at = (o) => ({ c: texture(t.color, uv.add(o)).grad(dx, dy), h: texture(t.height, uv.add(o)).grad(dx, dy) });
    if (!hex) { const s = at(vec2(0)); return { c: s.c.rgb, h: s.h.rgb }; }
    const st = uv.mul(3.4641016), sk = vec2(st.x, st.y.mul(1.15470054).sub(st.x.mul(0.57735027))).toVar(), base = floor(sk), f = fract(sk).toVar();
    const tz = float(1).sub(f.x).sub(f.y), s = step(0, tz.negate()), s2 = s.mul(2).sub(1);
    const w = pow(vec3(tz.negate().mul(s2), s.sub(f.y.mul(s2)), s.sub(f.x.mul(s2))), vec3(6)).toVar(), wn = w.div(dot(w, vec3(1))).toVar();
    const off = (v) => N.hash3(vec3(v, axis + 0.5).add(vec3(512, 512, 7))).xy;
    const a = at(off(base.add(vec2(s, s)))), b = at(off(base.add(vec2(s, float(1).sub(s))))), c = at(off(base.add(vec2(float(1).sub(s), s))));
    return { c: a.c.rgb.mul(wn.x).add(b.c.rgb.mul(wn.y)).add(c.c.rgb.mul(wn.z)), h: a.h.rgb.mul(wn.x).add(b.h.rgb.mul(wn.y)).add(c.h.rgb.mul(wn.z)) };
  };
  const sample = (t, p, n, { scale = 1, hex = true, sharp = 4 } = {}) => {
    const w = pow(abs(n), vec3(sharp)).toVar(), wn = w.div(dot(w, vec3(1))).toVar(), q = p.mul(scale).toVar();
    const X = plane(t, vec2(q.y, q.z), 0, hex), Y = plane(t, vec2(q.z, q.x), 1, hex), Z = plane(t, vec2(q.x, q.y), 2, hex);
    const h = X.h.x.mul(wn.x).add(Y.h.x.mul(wn.y)).add(Z.h.x.mul(wn.z));
    const g = vec3(0, X.h.y, X.h.z).mul(wn.x).add(vec3(Y.h.z, 0, Y.h.y).mul(wn.y)).add(vec3(Z.h.y, Z.h.z, 0).mul(wn.z)).mul(scale);
    const color = X.c.mul(wn.x).add(Y.c.mul(wn.y)).add(Z.c.mul(wn.z)).mul(2);
    return { d: vec4(h, g).toVar(), color: color.toVar() };
  };
  K = { sample, plane };
  cache.set(TSL, K);
  return K;
}

// ---- tiles on the CPU: seamless, flattened, detail-normalised; the height's gradient by central differences with wrap
const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
/** a box blur with wrap, separable, radius r, n passes (n = 2 or 3 is close to a gaussian); one channel */
function blurWrap(src, W, H, r, n = 2) {
  let a = Float32Array.from(src), b = new Float32Array(W * H); const k = 1 / (2 * r + 1);
  for (let pass = 0; pass < n; pass++) {
    for (let y = 0; y < H; y++) { let s = 0; const row = y * W; for (let i = -r; i <= r; i++) s += a[row + ((i % W) + W) % W]; for (let x = 0; x < W; x++) { b[row + x] = s * k; s += a[row + (x + r + 1) % W] - a[row + ((x - r) % W + W) % W]; } }
    for (let x = 0; x < W; x++) { let s = 0; for (let i = -r; i <= r; i++) s += b[(((i % H) + H) % H) * W + x]; for (let y = 0; y < H; y++) { a[y * W + x] = s * k; s += b[((y + r + 1) % H) * W + x] - b[(((y - r) % H + H) % H) * W + x]; } }
  }
  return a;
}
/** seamless by an offset blend that keeps the variance (Heitz and Neyret's idea, linear form): the picture and itself shifted by half, crossed with a tent per axis */
function seamless(ch, W, H) {
  const one = (src, axis) => {
    const out = new Float32Array(W * H); let mean = 0; for (let i = 0; i < src.length; i++) mean += src[i]; mean /= src.length;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const t = axis === 0 ? x / W : y / H, w = 1 - Math.abs(2 * t - 1), j = axis === 0 ? y * W + (x + W / 2) % W : ((y + H / 2) % H) * W + x, i = y * W + x;
      out[i] = mean + ((src[i] - mean) * w + (src[j] - mean) * (1 - w)) / Math.sqrt(w * w + (1 - w) * (1 - w));
    }
    return out;
  };
  return ch.map((c) => one(one(c, 0), 1));
}

/* a tile from linear pixels: rgb and h (Float32Array, a height). size: the metres one tile covers (for a baked tile) */
export function tileFromPixels(env, { width: W, height: H, rgb, h }, o = {}) {
  const { THREE } = env, col = new Uint8Array(W * H * 4), hd = new Uint16Array(W * H * 4), toH = THREE.DataUtils.toHalfFloat, mean = [0, 0, 0];
  for (let i = 0; i < W * H; i++) for (let c = 0; c < 3; c++) mean[c] += rgb[i * 3 + c] / (W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    for (let c = 0; c < 3; c++) col[i * 4 + c] = Math.max(0, Math.min(255, Math.round(rgb[i * 3 + c] * 127.5)));
    col[i * 4 + 3] = 255;
    const du = (h[y * W + (x + 1) % W] - h[y * W + (x - 1 + W) % W]) * 0.5 * W, dv = (h[((y + 1) % H) * W + x] - h[((y - 1 + H) % H) * W + x]) * 0.5 * H;
    hd[i * 4] = toH(h[i]); hd[i * 4 + 1] = toH(du); hd[i * 4 + 2] = toH(dv); hd[i * 4 + 3] = toH(1);
  }
  const tex = (data, type) => { const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, type); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = o.anisotropy ?? 8; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; return t; };
  return { color: tex(col, THREE.UnsignedByteType), height: tex(hd, THREE.HalfFloatType), size: o.size ?? 1, width: W, heightPx: H, mean, name: o.name ?? 'tile', dispose() { this.color.dispose(); this.height.dispose(); } };
}

/*
 * a tile from a photo: o.seamless (default true), o.flatten (its own light taken out, default true), o.chroma (0 grey.. 1 its colours), o.res (resample),
 * o.mean (the colour multiplier's mean, default [1, 1, 1]: a baked tile's mean, so the photo tile darkens as much as the layers it stands in for), o.depth (metres per unit of height)
 */
export function tileFromImage(env, img, o = {}) {
  const t0 = performance.now(), R = o.res ?? Math.min(img.width, img.height), cv = Object.assign(document.createElement('canvas'), { width: R, height: R }), g = cv.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, R, R); const px = g.getImageData(0, 0, R, R).data, n = R * R;
  let ch = [0, 1, 2].map((c) => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = srgbToLinear(px[i * 4 + c] / 255); return a; });
  if (o.seamless !== false) ch = seamless(ch, R, R);
  const lum = new Float32Array(n); for (let i = 0; i < n; i++) lum[i] = 0.2126 * ch[0][i] + 0.7152 * ch[1][i] + 0.0722 * ch[2][i];
  const low = o.flatten !== false ? blurWrap(lum, R, R, Math.max(4, Math.round(R / 10))) : null;
  let mean = [0, 0, 0]; for (let c = 0; c < 3; c++) { for (let i = 0; i < n; i++) mean[c] += ch[c][i]; mean[c] /= n; } const mL = 0.2126 * mean[0] + 0.7152 * mean[1] + 0.0722 * mean[2];
  const rgb = new Float32Array(n * 3), k = o.chroma ?? 1, mt = o.mean ?? [1, 1, 1], dep = o.depth ?? 1;
  for (let i = 0; i < n; i++) { const flat = low ? mL / Math.max(low[i], 1e-4) : 1, l = lum[i] * flat / mL; for (let c = 0; c < 3; c++) { const v = ch[c][i] * flat / mean[c]; rgb[i * 3 + c] = (l + (v - l) * k) * mt[c]; } }
  // height: the luminance high-passed (a few texels to a tenth of the tile), in units of its own spread
  const hp = blurWrap(lum, R, R, 1, 1), lo = blurWrap(lum, R, R, Math.max(3, Math.round(R / 24))), h = new Float32Array(n); let s2 = 0;
  for (let i = 0; i < n; i++) { h[i] = hp[i] - lo[i]; s2 += h[i] * h[i]; } const sd = Math.sqrt(s2 / n) || 1; for (let i = 0; i < n; i++) h[i] = Math.max(-3, Math.min(3, h[i] / sd)) * 0.5 * dep;
  const t = tileFromPixels(env, { width: R, height: R, rgb, h }, { ...o, name: o.name ?? 'photo' }); t.ms = +(performance.now() - t0).toFixed(1); return t;
}

/** Substance style: the stack's still layers (cache: true) rendered once into a tileable texture `size` metres wide at `res` texels, read back, gradient added, mipmapped.
 *  Returns the tile (with .ms { build, gpu, cpu } and .wgslKB if env.mods is a shader log), for compileStack(env, stack, { cache: tile }). */
export async function bakeStill(env, stack, o = {}) {
  const { THREE, TSL, renderer } = env, size = o.size ?? 1, res = o.res ?? 1024, t0 = performance.now();
  const still = stillOf(stack), uvN = TSL.uv(), S = compileStack(env, still, { p: TSL.vec3(uvN.x.mul(size), uvN.y.mul(size), 0), n: TSL.vec3(0, 0, 1), periodic: { tile: size } });
  const mat = new THREE.MeshBasicNodeMaterial(); mat.fragmentNode = TSL.vec4(S.color ?? TSL.vec3(1), S.height ? S.height.x : TSL.float(0));
  const rt = new THREE.RenderTarget(res, res, { type: THREE.FloatType, depthBuffer: false }), quad = new THREE.QuadMesh(mat), prev = renderer.getRenderTarget();
  const t1 = performance.now(); const dw = await drawWhole(renderer, () => { renderer.setRenderTarget(rt); quad.render(renderer); renderer.setRenderTarget(prev); });
  if (!dw.whole) console.warn('[tile] ' + (stack.name ?? 'stack') + ': the still was read before all of it was drawn');
  const buf = await renderer.readRenderTargetPixelsAsync(rt, 0, 0, res, res), t2 = performance.now();
  const n = res * res, rgb = new Float32Array(n * 3), h = new Float32Array(n);
  for (let i = 0; i < n; i++) { rgb[i * 3] = buf[i * 4]; rgb[i * 3 + 1] = buf[i * 4 + 1]; rgb[i * 3 + 2] = buf[i * 4 + 2]; h[i] = buf[i * 4 + 3]; }
  rt.dispose(); mat.dispose();
  const t = tileFromPixels(env, { width: res, height: res, rgb, h }, { size, name: (stack.name ?? 'stack') + '-still' });
  t.whole = dw.whole; t.ms = { build: +(t1 - t0).toFixed(1), gpu: +(t2 - t1).toFixed(1), cpu: +(performance.now() - t2).toFixed(1) }; t.layers = still.layers.map((L) => L.name); t.uniforms = S.paths().length;
  return t;
}
