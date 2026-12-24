// local-exposure.js: local exposure for the camera. Re-derived from the published description of Unreal Engine 5's local exposure (a bilateral base of log luminance, the base pulled toward middle grey, the detail kept as it is), as rayzee by Atul Mourya (MIT, reference/oss/rayzee rayzee/src/Stages/LocalExposure.js) and Athenaion core-3 by Leon Lin (MIT, local tone mapping from a mip chain) also do. No code or constants taken from either (licence note N4: rayzee's file follows UE5's): the passes, kernels and the fit below are ours. const le = localExposure({ THREE, TSL, input, pixelLog, k, sigma }) input: the scene pass's colour (a texture node), pixelLog: log2 of this pixel's luminance (a node), k: the strength (a uniform; 0 = off: no pass runs and the factor is 1; under 0 it adds large-scale contrast). -> a node: the base (log2 luminance of the input, large scale, edge-aware) at this pixel atmosphere.js createCamera uses it: colour *= 2^((log2 pivot - base) * k) after the exposure (k fitted by rig.js adoptPhotoLight's step to the photo's large-scale spread; chain() in JS applies the same to a large even area, so the sky's calibration through the camera stays true). The passes, once a frame (TempNode.updateBefore, like three's GaussianBlurNode): a quarter-size mean luminance (four bilinear taps = 4x4 pixels), a sixteenth-size log of its mean (the guide), a separable bilateral blur of the guide (13 taps each way, range 0.7 stops: a bright sky does not bleed into the land under it), then at full size the base is read from the four nearest sixteenth texels weighted by their bilinear share and how close the guide is to this pixel's own luminance (joint bilateral upsampling: no halo along the horizon). Cost at 1920x1080: four small passes and eight taps a pixel;

export function localExposure({ THREE, TSL, input, pixelLog, k, sigma = 0.7 }) {
  const { Fn, float, vec2, vec4, uv, uniform, texture, luminance, log2, exp, max, floor, fract, screenUV, context } = TSL;
  const mk = () => new THREE.RenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false });
  const U = { src: uniform(new THREE.Vector2(1, 1)), q4: uniform(new THREE.Vector2(1, 1)), q16: uniform(new THREE.Vector2(1, 1)), n16: uniform(new THREE.Vector2(1, 1)), sig: uniform(sigma) };
  const quad = new THREE.QuadMesh();
  let state;   // (resetRendererState takes undefined, not null)

  class LocalExposureNode extends THREE.TempNode {
    static get type() { return 'LocalExposureNode'; }
    constructor() {
      super('float');
      this.rt = { q: mk(), g: mk(), h: mk(), b: mk() }; this.mats = null; this.updateBeforeType = THREE.NodeUpdateType.FRAME; this.ms = null;
    }
    setSize(W, H) {
      const w4 = Math.max(1, Math.ceil(W / 4)), h4 = Math.max(1, Math.ceil(H / 4)), w16 = Math.max(1, Math.ceil(W / 16)), h16 = Math.max(1, Math.ceil(H / 16));
      if (this.rt.g.width === w16 && this.rt.g.height === h16 && this.rt.q.width === w4) return;
      U.src.value.set(1 / W, 1 / H); U.q4.value.set(1 / w4, 1 / h4); U.q16.value.set(1 / w16, 1 / h16); U.n16.value.set(w16, h16);
      this.rt.q.setSize(w4, h4); this.rt.g.setSize(w16, h16); this.rt.h.setSize(w16, h16); this.rt.b.setSize(w16, h16);
    }
    updateBefore(frame) {
      if (!(Math.abs(k.value) > 1e-4) || !this.mats) return;
      const { renderer } = frame, map = input.value; if (!map?.image?.width) return;
      state = THREE.RendererUtils.resetRendererState(renderer, state);
      this.setSize(map.image.width, map.image.height);
      for (const [m, rt] of [[this.mats.q, this.rt.q], [this.mats.g, this.rt.g], [this.mats.h, this.rt.h], [this.mats.b, this.rt.b]]) { quad.material = m; renderer.setRenderTarget(rt); quad.render(renderer); }
      THREE.RendererUtils.restoreRendererState(renderer, state);
    }
    setup(builder) {
      const at = uv();
      // 1. a quarter: four bilinear taps one source pixel off the centre (each the mean of 2x2) = the 4x4 block's mean luminance
      const q = Fn(() => { let s = float(0); for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) s = s.add(luminance(input.sample(at.add(U.src.mul(vec2(x, y)))).rgb.max(0))); return vec4(s.mul(0.25), 0, 0, 1); });
      // 2. a sixteenth: the same over the quarter, then its log (stops)
      const qT = texture(this.rt.q.texture, at);
      const g = Fn(() => { let s = float(0); for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) s = s.add(qT.sample(at.add(U.q4.mul(vec2(x, y)))).r); return vec4(log2(s.mul(0.25).max(1e-5)), 0, 0, 1); });
      // 3, 4. the bilateral blur of the guide, across then down: Gaussian in space (sigma 3 texels), and in range (the stops between a tap and the centre)
      const blur = (src, dir) => Fn(() => {
        const c = src.sample(at).r.toVar(); let s = c, w = float(1);
        for (let i = 1; i <= 6; i++) for (const sgn of [-1, 1]) {
          const v = src.sample(at.add(U.q16.mul(dir).mul(i * sgn))).r, d = v.sub(c), wi = exp(d.mul(d).div(U.sig.mul(U.sig).mul(-2))).mul(Math.exp(-(i * i) / 18));
          s = s.add(v.mul(wi)); w = w.add(wi);
        }
        return vec4(s.div(w), 0, 0, 1);
      });
      const gT = texture(this.rt.g.texture, at), hT = texture(this.rt.h.texture, at);
      const mat = (node, shared) => { const m = new THREE.NodeMaterial(); if (shared) m.contextNode = context(builder.getSharedContext()); m.fragmentNode = node; m.depthTest = false; m.depthWrite = false; return m; };
      this.mats = { q: mat(q(), true), g: mat(g()), h: mat(blur(gT, vec2(1, 0))()), b: mat(blur(hT, vec2(0, 1))()) };
      // the base at this pixel: the four nearest sixteenth texels, bilinear share times how near their guide is to this pixel's luminance
      const gF = texture(this.rt.g.texture), bF = texture(this.rt.b.texture);
      const p = screenUV.mul(U.n16).sub(0.5).toVar(), i0 = floor(p), f = fract(p);
      let sum = float(0), wsum = float(0);
      for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const t = i0.add(vec2(x, y)).add(0.5).mul(U.q16), wb = (x ? f.x : f.x.oneMinus()).mul(y ? f.y : f.y.oneMinus());
        const d = gF.sample(t).r.sub(pixelLog), wr = exp(d.mul(d).div(U.sig.mul(U.sig).mul(-2))).add(1e-3), wi = wb.mul(wr);
        sum = sum.add(bF.sample(t).r.mul(wi)); wsum = wsum.add(wi);
      }
      return sum.div(max(wsum, 1e-5));
    }
    dispose() { for (const r of Object.values(this.rt)) r.dispose(); if (this.mats) for (const m of Object.values(this.mats)) m.dispose(); super.dispose(); }
  }
  const node = new LocalExposureNode();
  node.uniforms = U;
  return node;
}

/** the factor on a large even area of linear luminance L (after the exposure): what the shader does where the base is the area's own luminance. The camera chain's JS twin uses it */
export function localFactorJS(L, local) {
  if (!local?.k) return 1;
  const f = Math.pow(2, (Math.log2(local.pivot ?? 0.18) - Math.log2(Math.max(1e-5, L))) * local.k);
  return Math.min(4, Math.max(0.25, f));
}

/*
 * One step of fitting the strength to the photo (rig.js adoptPhotoLight step): photo and render are pictureStats of the same boxes, each with `large` (the spread in stops of the
 * boxes' block means: the large-scale contrast, lit fields against shaded walls). The render was drawn at strength k0, so its spread without it was large / (1 - k0); the strength that
 * brings it to the photo's, damped, held to -0.3..0.45: past 0.45 the base flattens and it reads as HDR; under 0 it adds large-scale contrast where the render is flatter than the photo
 * , the detail never touched. -> the next k, or k0 when either lacks it
 */
export function localStep(k0, photo, render, { damp = 0.6, max: kMax = 0.45, min: kMin = -0.3 } = {}) {
  if (!(photo?.large > 0) || !(render?.large > 0)) return k0;
  const s0 = render.large / Math.max(0.05, 1 - k0), want = 1 - photo.large / s0;
  return Math.round(Math.min(kMax, Math.max(kMin, k0 + (want - k0) * damp)) * 1000) / 1000;
}
