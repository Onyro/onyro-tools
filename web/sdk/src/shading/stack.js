// Materials as data: a material is a stack of named layers; each takes a noise (or another layer, an input, an attribute), remaps it, masks it, and blends it into one target. The stack compiles to TSL nodes for one material; every number and colour becomes a uniform, so changing a stack's values (and a noise's kind within its family) changes uniforms, never code: one shader per stack structure. const S = compileStack(env, stack, { p, n, toView, inputs: { name: node }, attr: (name) => node, base: { color, roughness, metalness } }) S.color, S.roughness, S.metalness, S.emissive nodes for the material (null where no layer and no base gave one) S.height the summed bump height as a dual vec4(h, gradient), in metres S.normal / S.normalView the bumped normal in the stack's space / in view space (for material.normalNode) S.values[name] each layer's dual (after its remaps), S.attrs[name] what layers with target 'attr.NAME' give (attributeWriter, attr.js) S.set('lichen.amount', 0.4), S.set('furrows.type', 'turbulence'), S.get(path), S.uniforms, S.key (the structure; equal keys, equal WGSL) layeredMaterial(env, stack, o) -> { material, stack: S } a MeshStandardNodeMaterial in world (default) or object space A stack: { name, space: 'world' | 'object', base: { color, roughness, metalness }, bump: { strength }, layers: [layer] } A layer: { name, target: 'color' | 'roughness' | 'metalness' | 'emissive' | 'bump' | 'value' | 'attr.NAME' | 'style', blend: 'mix' | 'add' | 'multiply' | 'screen' | 'overlay' | 'min' | 'max' | 'difference' | 'subtract', noise: { type: 'perlin' | 'fbm' | 'turbulence' | 'ridged' | 'cells' | 'voronoi' | 'bands', scale, offset, seed, octaves, lacunarity, gain, jitter, out: 'f1' | 'f2' | 'edge' | 'id', axis (bands), wobble (bands), stretch: { axis, k }, warp: { amount, scale } } | from: 'another layer' | input: '@name' | (none: a constant 1, for a layer driven by its masks alone), remap: { levels: [lo, hi, gamma, outLo, outHi] } | { threshold, soft } | { invert: true } | { mul, add } | { ramp: [[at, v],...] }, or a list of them, mask: 'layer' | '@input' | { layer | input, levels | threshold | invert } (or a list: they multiply), amount, color: '#hex' (paints that colour where the layer's value is: the value is the coverage) | ramp: [[at, '#hex' | value],...] | value: number (roughness, metalness), depth: metres (bump), into: 'an earlier layer' (blend this value into that layer's value instead of a target: octaves of different kinds, a detail that fades), style: 'toon' | 'hatch' | 'watercolour' | 'clay' with its dials (target 'style': reshapes the lit result through S.output; style.js) } o.extra (or env.shadingLayers): Any number or colour may be '@name' instead: an input node the adopter passes (a bark row from a table, a vertex colour), '@attr.wet', '@up' (the normal's y in the stack's space), '@height' (p.y). From game engines: filter: true (stack or o.filter) every noise gets the pixel's footprint: octaves smaller than a pixel fade to their mean and are skipped, and a threshold widens its soft edge (o.footprint: a footprint node the caller computed, for a stack evaluated inside a branch, where WGSL allows no derivatives; the city facade does this) to the value's own footprint (|gradient| x pixel), so thin cracks fade instead of crawling in motion. Fragment stage only (screen derivatives). tile: { map: 'name', scale, hex } a source from a texture tile, triplanar and hex-tiled; its value is the tile's height with an exact gradient (stored with the tile), and a colour target with no color or ramp paints the tile's own colour cache: true on a layer a still layer (no inputs, attributes or masks from live layers; colour blends multiply, bumps add or subtract): bakeStill (tile.js) renders all of them into one tileable texture with mipmaps at load, and o.cache = that tile compiles the stack with one tile layer in their place o.periodic: { tile } (used by the bake) the noises wrap every `tile` metres in x and y: scales snap to whole periods, lacunarity to a whole number
import { noiseKit } from './noise.js';
import { threeCompat } from '../recipes/three-compat.js';
import { tileKit } from './tile.js';
import { blendKit } from './blend.js';
import { remapKit } from './remap.js';
import { projectKit } from './project.js';
import { bumpKit } from './bump.js';
import { styleKit } from './style.js';

/** each style's dials: [name, default, kind] (uniforms under 'layer.name') */
const STYLE_PARAMS = {
  toon: [['bands', 4], ['soft', 0.06], ['ink', 0.6]],
  hatch: [['scale', 14], ['exposure', 3.2], ['paper', '#f2ede2', 'color'], ['inkColor', '#2b2724', 'color']],
  watercolour: [['edge', 0.7], ['grain', 0.6], ['grainScale', 1], ['paper', '#f4efe4', 'color']],
  clay: [['soft', 0.75]],
};
const FRACTAL = { perlin: 0, fbm: 0, turbulence: 1, ridged: 2 }, CELLS = { f1: 0, f2: 1, edge: 2, edges: 2, id: 3, voronoi: 3 };
const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const seedOffset = (s) => { const h = hashStr(String(s)); return [((h & 1023) / 1023) * 97.3, (((h >>> 10) & 1023) / 1023) * 61.7, (((h >>> 20) & 1023) / 1023) * 83.1]; };
const isRef = (v) => typeof v === 'string' && v[0] === '@';
const vec3of = (v) => (Array.isArray(v) ? v : [v, v, v]);

/** the structure of a stack: what decides its WGSL (types, links, targets, blends, ramp lengths), none of its values */
export function stackKey(stack) {
  const ref = (v) => (isRef(v) ? v : typeof v);
  return JSON.stringify([stack.space ?? 'world', ref(stack.base?.color), ref(stack.base?.roughness), ref(stack.base?.metalness), (stack.layers ?? []).map((L) => [L.target ?? 'value', L.blend ?? '', L.from ?? '', L.input ?? '',
    L.noise ? [FRACTAL[L.noise.type] != null || !L.noise.type ? 'fractal' : L.noise.type === 'voronoi' ? 'cells' : L.noise.type, !!L.noise.stretch, !!L.noise.warp, ref(L.noise.scale)] : 0,
    [].concat(L.remap ?? []).map((r) => Object.keys(r).sort().join('+') + (r.ramp ? r.ramp.length : '')), [].concat(L.mask ?? []).map((m) => (typeof m === 'string' ? m : JSON.stringify(Object.keys(m).sort()) + (m.layer ?? m.input ?? ''))),
    L.ramp ? L.ramp.length : 0, L.color != null ? ref(L.color) : 0, L.value != null ? ref(L.value) : 0, L.style ?? 0, L.into ?? 0, L.tile ? 'tile' + (L.tile.hex === false ? '' : 'hex') : 0]), stack.filter ? 'filter' : 0]);
}

/** the stack as it is drawn with a baked tile: its cached layers (cache: true) give way to one tile layer (colour multiply, bump add) at the place of the first */
export function withCache(stack, tileName = 'cache') {
  const layers = [], still = (stack.layers ?? []).filter((L) => L.cache); let put = false;
  if (!still.length) return stack;
  for (const L of stack.layers) {
    if (!L.cache) { layers.push(L); continue; }
    if (put) continue; put = true;
    layers.push({ name: 'cache', tile: { map: tileName, scale: 1, hex: true, baked: true }, target: 'color', blend: 'multiply' }, { name: 'cache-bump', from: 'cache', target: 'bump', depth: 1 });
  }
  return { ...stack, name: (stack.name ?? 'stack') + '-cached', layers };
}

/** only the still layers, white base, no bump strength: what bakeStill renders */
export function stillOf(stack) {
  const layers = (stack.layers ?? []).filter((L) => L.cache);
  for (const L of layers) {
    if (L.input || (L.from && !layers.some((x) => x.name === L.from)) || (L.noise && (L.noise.stretch || L.noise.warp || L.noise.type === 'bands')) || [].concat(L.mask ?? []).some((m) => (typeof m === 'string' ? m[0] === '@' || !layers.some((x) => x.name === m) : m.input || !layers.some((x) => x.name === m.layer))))
      throw new Error('shading: the layer ' + L.name + ' cannot be cached (an input, a stretch, a warp, bands, or a mask from a live layer)');
    if (L.target === 'color' && (L.blend ?? 'mix') !== 'multiply') throw new Error('shading: a cached colour layer must multiply (' + L.name + ')');
  }
  return { name: (stack.name ?? 'stack') + '-still', base: { color: '#ffffff' }, layers };
}

export function compileStack(env, stack, o = {}) {
  const { THREE, TSL } = env, { uniform, float, vec3, vec4, normalize, dot, max, length, dFdx, dFdy } = TSL; threeCompat(THREE);
  if (o.cache) stack = withCache(stack, o.cache.name ?? 'cache');
  const per = o.periodic ?? null, N = noiseKit(TSL, { periodic: !!per }), B = blendKit(TSL), R = remapKit(TSL), P = projectKit(TSL), BU = bumpKit(TSL);
  const tiles = { ...(o.tiles ?? {}), ...(o.cache ? { [o.cache.name ?? 'cache']: o.cache } : {}) };
  const sp = o.p ? { name: 'custom', p: o.p, n: o.n ?? vec3(0, 1, 0), toView: o.toView ?? null } : stack.space === 'object' ? P.object() : P.world();
  const tag = (stack.name ?? 'stack').replace(/[^a-z0-9]/gi, '_');
  const p = vec3(sp.p).toVar(tag + '_p'), n = vec3(sp.n).toVar(tag + '_n');
  // the pixel's footprint in the stack's space (filter: octaves below a pixel fade, thresholds widen)
  const filter = !per && (o.filter ?? stack.filter ?? false), fwP = filter ? (o.footprint ? float(o.footprint) : max(length(dFdx(p)), length(dFdy(p)))).toVar(tag + '_fw') : null;   // o.footprint: the caller's own (a stack inside a branch, where derivatives are not allowed)
  const snap = (s) => Math.max(1, Math.round(s * per.tile)) / per.tile;
  const U = {}, values = {}, attrs = {};
  const uni = (path, v, kind) => {
    let u;
    if (kind === 'color') u = uniform(new THREE.Color(v));
    else if (kind === 'vec3') { const a = vec3of(v); u = uniform(new THREE.Vector3(a[0], a[1], a[2])); }
    else u = uniform(+v);
    U[path] = { u, kind: kind ?? 'float' }; return u;
  };
  const input = (ref) => {
    const name = ref.slice(1);
    if (name.startsWith('attr.')) { const a = o.attr?.(name.slice(5)); return a ?? float(0); }
    if (name === 'up') return n.y;
    if (name === 'height') return p.y;
    const v = o.inputs?.[name]; if (v == null) throw new Error('shading: the stack ' + (stack.name ?? '') + ' asks for an input @' + name + ' it was not given'); return v;
  };
  const val = (path, v, kind) => (isRef(v) ? input(v) : uni(path, v, kind));

  // ---- a noise: the domain (stretch, scale, offset, warp), the family's WGSL function, and the gradient carried back to p (the chain rule through the domain)
  const noise = (spec, pre) => {
    const type = spec.type ?? 'fbm';
    let q = p, ax = null, k = null, exact = true;
    if (spec.stretch) { ax = normalize(vec3(val(pre + 'stretch.axis', spec.stretch.axis ?? [0, 1, 0], 'vec3'))).toVar(); k = val(pre + 'stretch.k', spec.stretch.k ?? 1); q = q.add(ax.mul(dot(q, ax)).mul(k.sub(1))); }
    let scale = spec.scale ?? 1, lac = spec.lacunarity ?? 2, perV = null;
    if (per) {                                                                              // the bake: whole periods across the tile, a whole-number lacunarity
      if (isRef(scale) || spec.stretch || spec.warp || type === 'bands') throw new Error('shading: ' + pre + ' cannot be baked periodic');
      scale = vec3of(scale).map(snap); lac = Math.max(1, Math.round(lac)); perV = vec3(scale[0] * per.tile, scale[1] * per.tile, 1);
    }
    const sc = val(pre + 'scale', scale, 'vec3'), off = val(pre + 'offset', spec.offset ?? seedOffset(spec.seed ?? pre), 'vec3');
    q = q.mul(sc).add(off);
    if (spec.warp) { q = q.add(N.curl(q.mul(val(pre + 'warp.scale', spec.warp.scale ?? 0.5))).mul(val(pre + 'warp.amount', spec.warp.amount ?? 0.3))); exact = false; }
    q = q.toVar();
    // the footprint in the noise's units: the stack's, times the largest scale (and the stretch, when it adds frequency)
    const fw = filter ? fwP.mul(max(max(sc.x, sc.y), sc.z)).mul(k ? max(k, 1) : 1) : float(0);
    let d;
    if (FRACTAL[type] != null) { const u = uni(pre + 'mode', FRACTAL[type]); U[pre + 'mode'].family = FRACTAL; d = N.fractal(q, val(pre + 'octaves', spec.octaves ?? (type === 'perlin' ? 1 : 4)), val(pre + 'lacunarity', lac), val(pre + 'gain', spec.gain ?? 0.5), u, fw, perV); }
    else if (type === 'cells' || type === 'voronoi') { const u = uni(pre + 'mode', CELLS[spec.out ?? (type === 'voronoi' ? 'id' : 'f1')]); U[pre + 'mode'].family = CELLS; d = N.cells(q, val(pre + 'jitter', spec.jitter ?? 1), u, fw, perV); }
    else if (type === 'bands') d = N.bands(q, val(pre + 'axis', spec.axis ?? [0, 1, 0], 'vec3'), val(pre + 'wobble', spec.wobble ?? 0.3), fw);
    else throw new Error('shading: no noise type ' + type);
    d = d.toVar();
    let g = d.yzw.mul(sc);
    if (ax) g = g.add(ax.mul(dot(ax, g)).mul(k.sub(1)));
    // a filtered cell noise also says how far it has faded: a colour ramp on it then fades to the ramp's own mean (a voronoi value is uniform), not to the ramp at 0.5
    const fade = filter && (type === 'cells' || type === 'voronoi') ? TSL.clamp(float(2).sub(fw.mul(2.5)), 0, 1) : null;
    return { d: vec4(d.x, g), exact, fade };
  };
  const remap = (d, r, pre) => {
    if (r.levels) { const [lo = 0, hi = 1, ga = 1, o0 = 0, o1 = 1] = r.levels; return R.levels(d, val(pre + 'lo', lo), val(pre + 'hi', hi), val(pre + 'gamma', ga), val(pre + 'outLo', o0), val(pre + 'outHi', o1)); }
    if (r.threshold != null) { const s = val(pre + 'soft', r.soft ?? 0.05); return R.threshold(d, val(pre + 'threshold', r.threshold), filter ? max(s, length(d.yzw).mul(fwP).mul(0.6)) : s); }
    if (r.invert) return R.invert(d);
    if (r.mul != null || r.add != null) return R.affine(d, val(pre + 'mul', r.mul ?? 1), val(pre + 'add', r.add ?? 0));
    if (r.ramp) return R.rampD(d, r.ramp.map(([a, v], i) => [val(pre + 'ramp.' + i + '.at', a), val(pre + 'ramp.' + i + '.v', v)]));
    throw new Error('shading: unknown remap ' + JSON.stringify(r));
  };
  const remaps = (d, list, pre) => { [].concat(list ?? []).forEach((r, i) => { d = remap(d, r, pre + 'remap.' + i + '.'); }); return d; };
  const maskOf = (m, pre) => {
    if (typeof m === 'string') return isRef(m) ? float(input(m)) : values[m]?.d.x ?? (() => { throw new Error('shading: mask ' + m + ' is not an earlier layer'); })();
    const src = m.layer ? values[m.layer].d : vec4(float(input(m.input)), 0, 0, 0);
    return remaps(src, [m.levels ? { levels: m.levels } : null, m.threshold != null ? { threshold: m.threshold, soft: m.soft } : null, m.invert ? { invert: true } : null].filter(Boolean), pre).x;
  };

  // ---- the targets, from the base
  const baseOf = (k, def, kind) => (o.base?.[k] != null ? o.base[k] : stack.base?.[k] != null ? val('base.' + k, stack.base[k], kind) : def);
  let C = baseOf('color', null, 'color'), Rg = baseOf('roughness', null), Mt = baseOf('metalness', null), E = null, H = null;
  if (C != null) C = vec3(C).toVar(tag + '_c');
  const styles = [], layers = [...(stack.layers ?? []), ...(o.extra ?? env.shadingLayers ?? [])];
  for (const L of layers) {
    const id = L.name ?? 'layer' + Object.keys(values).length, pre = id + '.', target = L.target ?? 'value', safe = tag + '_' + id.replace(/[^a-z0-9]/gi, '_');
    let src;
    if (L.from) { src = values[L.from]; if (!src) throw new Error('shading: layer ' + id + ' reads ' + L.from + ', which is not an earlier layer'); }
    else if (L.noise) src = noise(L.noise, pre + 'noise.');
    else if (L.tile) {                                                                    // a texture tile: triplanar, hex-tiled, its height with the gradient stored beside it
      const t = tiles[L.tile.map]; if (!t) throw new Error('shading: layer ' + id + ' reads the tile ' + L.tile.map + ', which was not given (o.tiles)');
      const s = tileKit(TSL).sample(t, p, n, { scale: L.tile.baked ? 1 / t.size : val(pre + 'tile.scale', L.tile.scale ?? 1), hex: L.tile.hex !== false, sharp: L.tile.sharp ?? 4 });
      src = { d: s.d, exact: true, color: s.color };
    }
    else if (L.input) src = { d: vec4(float(input(L.input)), 0, 0, 0), exact: false };
    else src = { d: vec4(1, 0, 0, 0), exact: true };
    const d = remaps(src.d, L.remap, pre).toVar(safe), cur = { d, exact: src.exact, color: src.color ?? null, fade: L.remap ? null : src.fade ?? null }; values[id] = cur;
    if (target === 'value' && !L.into && L.mask == null && L.amount == null) continue;
    let w = val(pre + 'amount', L.amount ?? 1);
    for (const [j, m] of [].concat(L.mask ?? []).entries()) w = w.mul(maskOf(m, pre + 'mask.' + j + '.'));
    if (target === 'value' && !L.into) { cur.d = d.mul(w).toVar(safe + '_m'); continue; }   // a value layer's masks and amount scale its value (the mask counts as flat in the gradient)
    if (L.into) {                                                                        // a noise blended into an earlier layer's value (octaves of different kinds, detail that fades with distance)
      const dst = values[L.into]; if (!dst) throw new Error('shading: layer ' + id + ' blends into ' + L.into + ', which is not an earlier layer');
      dst.d = B.blendD(L.blend ?? 'add', dst.d, d, w).toVar(safe + '_into'); dst.exact = dst.exact && cur.exact; continue;
    }
    if (target === 'color' || target === 'emissive') {
      let op, cov = null;
      if (L.ramp) {
        const st = L.ramp.map(([a, c], i) => [val(pre + 'ramp.' + i + '.at', a), vec3(val(pre + 'ramp.' + i + '.color', c, 'color'))]); op = R.ramp(d.x, st);
        if (cur.fade) { let mean = st[0][1].mul(st[0][0]); for (let i = 0; i + 1 < st.length; i++) mean = mean.add(st[i][1].add(st[i + 1][1]).mul(0.5).mul(float(st[i + 1][0]).sub(st[i][0]))); mean = mean.add(st[st.length - 1][1].mul(float(1).sub(st[st.length - 1][0]))); op = TSL.mix(mean, op, cur.fade); }
      }
      else if (L.color != null) { op = vec3(val(pre + 'color', L.color, 'color')); cov = d.x; }
      else if (cur.color) op = cur.color;
      else op = vec3(d.x);
      const wt = cov ? w.mul(cov) : w;
      if (target === 'color') C = B.blend(L.blend ?? 'mix', C ?? vec3(0.5), op, wt).toVar(safe + '_c');
      else E = B.blend(L.blend ?? 'add', E ?? vec3(0), op, wt).toVar(safe + '_e');
    } else if (target === 'roughness' || target === 'metalness') {
      let op, cov = null;
      if (L.ramp) op = R.rampD(d, L.ramp.map(([a, v], i) => [val(pre + 'ramp.' + i + '.at', a), val(pre + 'ramp.' + i + '.v', v)])).x;
      else if (L.value != null) { op = float(val(pre + 'value', L.value)); cov = d.x; }
      else op = d.x;
      const wt = cov ? w.mul(cov) : w, curV = target === 'roughness' ? Rg ?? float(0.8) : Mt ?? float(0);
      const nv = B.blend(L.blend ?? 'mix', float(curV), op, wt).toVar(safe + '_' + target[0]);
      if (target === 'roughness') Rg = nv; else Mt = nv;
    } else if (target === 'bump') {
      const g = cur.exact ? d.yzw : BU.ssGradient(d.x, p, n), h = vec4(d.x, g).mul(val(pre + 'depth', L.depth ?? 0.01));
      H = B.blendD(L.blend ?? 'add', H ?? vec4(0), h, w).toVar(safe + '_h');
    } else if (target === 'style') {
      if (!STYLE_PARAMS[L.style]) throw new Error('shading: no style ' + L.style + ' (' + Object.keys(STYLE_PARAMS).join(', ') + ')');
      const P = {}; for (const [k, def, kind] of STYLE_PARAMS[L.style]) P[k] = kind === 'color' ? vec3(val(pre + k, L[k] ?? def, 'color')) : val(pre + k, L[k] ?? def);
      styles.push({ kind: L.style, P, w: L.noise || L.from || L.input ? w.mul(d.x) : w });
    } else if (target.startsWith('attr.')) attrs[target.slice(5)] = d.x.mul(w);
    else if (target !== 'value') throw new Error('shading: unknown target ' + target);
  }
  const strength = H ? val('bump.strength', stack.bump?.strength ?? 1) : null;
  const normal = H ? BU.normal(n, H.yzw, strength).toVar(tag + '_nb') : n;
  // style layers reshape the lit result, in order (material.outputNode = S.output)
  let out = null;
  if (styles.length) {
    const SK = styleKit(TSL), ctx = { albedo: C ?? vec3(0.5), p, n: normal, nv: normalize(TSL.normalViewGeometry), v: normalize(TSL.positionView.negate()) };
    out = TSL.output;
    for (const s of styles) out = TSL.mix(out, SK[s.kind](out, ctx, s.P), s.w);
  }
  const S = {
    name: stack.name, key: stackKey({ ...stack, layers }), space: sp.name, p, n, color: C, roughness: Rg, metalness: Mt, emissive: E, height: H, normal, output: out,
    normalView: H && sp.toView ? sp.toView(normal) : null, values, attrs, uniforms: U, kit: N,
    /** change a value: S.set('lichen.amount', 0.4), S.set('lichen.color', '#9aa585'), S.set('furrows.noise.scale', [9, 9, 0.6]), S.set('furrows.noise.type', 'turbulence') */
    set(path, v) {
      if (path.endsWith('.type') || path.endsWith('.out')) { const e = U[path.replace(/\.(type|out)$/, '.mode')]; const m = e?.family?.[v]; if (m == null) return false; e.u.value = m; return true; }
      const e = U[path]; if (!e) return false;
      if (e.kind === 'color') e.u.value.set(v); else if (e.kind === 'vec3') { const a = vec3of(v); e.u.value.set(a[0], a[1], a[2]); } else e.u.value = +v;
      return true;
    },
    get(path) { const e = U[path]; return e ? (e.kind === 'color' ? '#' + e.u.value.getHexString() : e.kind === 'vec3' ? e.u.value.toArray() : e.u.value) : undefined; },
    paths() { return Object.keys(U); },
  };
  return S;
}

/** a lit material from a stack alone (plain meshes: a rock, a wall, a stranger's model). o: compileStack's options plus { material: extra MeshStandardNodeMaterial params } */
export function layeredMaterial(env, stack, o = {}) {
  const { THREE } = env, S = compileStack(env, stack, o), m = new THREE.MeshStandardNodeMaterial({ roughness: 0.85, metalness: 0, ...(o.material ?? {}) });
  m.name = 'layered-' + (stack.name ?? 'stack');
  if (S.color) m.colorNode = S.color; if (S.roughness) m.roughnessNode = S.roughness; if (S.metalness) m.metalnessNode = S.metalness; if (S.emissive) m.emissiveNode = S.emissive; if (S.normalView) m.normalNode = S.normalView; if (S.output) m.outputNode = S.output;
  return { material: m, stack: S };
}
