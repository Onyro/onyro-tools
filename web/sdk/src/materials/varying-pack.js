// varying-pack.js. WebGPU gives a vertex shader 16 inter-stage slots by default (maxInterStageShaderVariables), and each three.js varying takes a whole slot: a float, a vec2 and a vec3 cost three slots though they fit in one vec4. paint looked up where the vertex rests, before the wind) broke their pipelines. This packs, for EVERY material, at the last step of three's WGSL build (the generated text, nothing in the node graph changes): pack: the plain float, vec2 and vec3 varyings (perspective interpolation, the default) are packed first-fit into vec4 slots; vec4s, flat ints and varyings with their own @interpolate keep their own slot. Interpolation is per component, so the fragment reads exactly the same values (look unchanged). The vertex shader writes an unpacked private struct (VaryingsStructU), which one function packs on return; the fragment unpacks with lets at the top of main. packVaryings(THREE) install once (three-compat.js calls it); ?vpack=0 turns it off for an A/B varyingPlans() the last plan per program (material and object names, every varying with its type and fate): the audit reads it slotsAfterPack(builder) how many slots this build will use once packed (call during a build, after the varyings exist): a feature that adds a varying asks this instead of builder.varyings.length
const KEY = Symbol.for('lens.varyingPack'), PLANS = new Map(), PLAN_CAP = 4000;
const SIZE = { 'f32': 1, 'vec2<f32>': 2, 'vec3<f32>': 3 }, SW = ['x', 'y', 'z', 'w'];
const off = () => globalThis.__vpackOff === true || /[?&]vpack=0(?![0-9])/.test(globalThis.location?.search ?? '');   /* __vpackOff: the audit's same-page A/B (set it, then rebuild the materials) */

/** the plan for one build: every interpolated varying, whether the fragment reads it, and its slot (own, packed into glPk<n>.<swizzle>, or dropped) */
function planOf(b) {
  /*
 * no dropping: a varying read only in
 * output.color = rec_noise(nodeVarying0, ...) lost its slot and the pipeline failed). Every interpolated varying keeps a slot; only the packing changes.
 */
  const list = [];
  for (const v of b.varyings ?? []) {
    if (!v.needsInterpolation) continue;
    const type = b.getType(v.type), read = true;
    const it = v.interpolationType ?? null, is = it ? (v.interpolationSampling ?? null) : null;
    list.push({ v, name: v.name, type, read, size: SIZE[type] ?? 0, own: !SIZE[type] || (it !== null && it !== 'perspective' && it !== 'linear' && it !== 'flat'), group: (it ?? '') + '|' + (is ?? '') });
  }
  /*
 * the components stream through the slots, so a vec3 may straddle two (vec4(a.xyz, b.x), vec4(b.yz,...)): ceil(components / 4) slots, the least possible.
 * Interpolation is per component, so a split vec3 reads back exactly as a whole one. Larger first keeps most vectors whole (one swizzle to unpack).
 * Round 4 (island-v2: the carpets' centroid and flat varyings kept a slot each): one stream per interpolation (default; perspective centroid; flat ...), each slot carrying its group's @interpolate.
 */
  const pack = list.filter((e) => e.read && !e.own).sort((a, c) => (a.group < c.group ? -1 : a.group > c.group ? 1 : c.size - a.size)), bins = []; let c = 0, g = null;
  for (const e of pack) { if (e.group !== g) { g = e.group; c = bins.length * 4; } e.parts = []; for (let j = 0; j < e.size; j++, c++) { const k = c >> 2, s = c & 3; (bins[k] ??= { used: 0, items: [], v: e.v }).used = s + 1; bins[k].items.push((e.size === 1 ? 'u.' + e.name : `u.${e.name}.${SW[j]}`)); e.parts.push([k, s]); } }
  for (const e of pack) { const k0 = e.parts[0][0], one = e.parts.every((p) => p[0] === k0); e.slot = 'glPk' + k0; e.sw = one ? e.parts.map((p) => SW[p[1]]).join('') : null; e.expr = one ? `glPk${k0}.${e.sw}` : `${e.type}( ${e.parts.map((p) => `glPk${p[0]}.${SW[p[1]]}`).join(', ')} )`; }
  const own = list.filter((e) => e.read && e.own), before = list.length, after = own.length + bins.length;
  return { list, own, bins, pack, before, after, dropped: 0, packed: after < before };
}
const interp = (b, v) => v.interpolationType ? ` @interpolate( ${v.interpolationType}${v.interpolationSampling !== null && v.interpolationSampling !== undefined ? ', ' + v.interpolationSampling + ' )' : ' )'}` : /^(int|uint|ivec|uvec)/.test(v.type) ? ' @interpolate(flat, either)' : '';

/** the location list both stages share: own slots first in their original order, then the packed vec4s */
function locations(b, P) {
  const out = []; let i = 0;
  for (const e of P.own) out.push(`@location( ${i++} )${interp(b, e.v)} ${e.name} : ${e.type}`);
  P.bins.forEach((bin, k) => out.push(`@location( ${i++} )${interp(b, bin.v)} glPk${k} : vec4<f32>`));   /* the group's own @interpolate (none for the default) */
  return out;
}

export function slotsAfterPack(builder) { try { return off() ? (builder.varyings ?? []).filter((v) => v.needsInterpolation).length : planOf(builder).after; } catch (e) { return builder?.varyings?.length ?? 0; } }
export function varyingPlans() { return [...PLANS.values()]; }

export function packVaryings(THREE) {
  const P = THREE?.WGSLNodeBuilder?.prototype; if (!P || P[KEY] || typeof P.getVaryings !== 'function' || typeof P._getWGSLVertexCode !== 'function' || typeof P._getWGSLFragmentCode !== 'function') return false;
  P[KEY] = true;
  const gv = P.getVaryings, gvc = P._getWGSLVertexCode, gfc = P._getWGSLFragmentCode;
  P.getVaryings = function (stage) {
    const orig = gv.call(this, stage);   /* its side effects stay (the clip-space builtin, non-interpolated varyings as vertex vars) */
    if (off() || (stage !== 'vertex' && stage !== 'fragment')) return orig;
    let plan; try { plan = planOf(this); } catch (e) { return orig; }
    this._glPack = plan; if (!plan.packed) return orig;
    const builtins = this.getBuiltins(stage), locs = locations(this, plan);
    if (stage === 'fragment') return [...locs, ...(builtins ? [builtins] : [])].join(',\n\t');
    const bl = builtins ? builtins.split(',\n\t') : [], plain = (s) => s.replace(/@invariant\s+/, '').replace(/@builtin\(\s*\w+\s*\)\s*/, '');
    const U = [...plan.list.map((e) => `${e.name} : ${e.type}`), ...bl.map(plain)], O = [...locs, ...bl];
    const props = bl.map((s) => /(\w+)\s*:/.exec(plain(s))[1]), copy = [...props, ...plan.own.map((e) => e.name)].map((n) => `\to.${n} = u.${n};`);
    plan.bins.forEach((bin, k) => { const parts = [...bin.items]; for (let j = bin.used; j < 4; j++) parts.push('0.0'); copy.push(`\to.glPk${k} = vec4<f32>( ${parts.join(', ')} );`); });
    return `\nstruct VaryingsStructU {\n\t${U.join(',\n\t')}\n};\nstruct VaryingsStruct {\n\t${O.join(',\n\t')}\n};\nfn glPackVaryings( u : VaryingsStructU ) -> VaryingsStruct {\n\tvar o : VaryingsStruct;\n${copy.join('\n')}\n\treturn o;\n}`;
  };
  P._getWGSLVertexCode = function (sd) {
    let code = gvc.call(this, sd); const plan = this._glPack;
    if (plan?.packed && !off()) { code = code.replace('var<private> varyings : VaryingsStruct;', 'var<private> varyings : VaryingsStructU;'); const k = code.lastIndexOf('return varyings;'); if (k >= 0) code = code.slice(0, k) + 'return glPackVaryings( varyings );' + code.slice(k + 16); }
    return code;
  };
  P._getWGSLFragmentCode = function (sd) {
    const plan = this._glPack;
    if (plan?.packed && !off()) {
      const lets = plan.pack.map((e) => `let ${e.name} = ${e.expr};`).join('\n\t');
      sd = { ...sd, flow: lets + '\n\t' + sd.flow };
      try { if (PLANS.size >= PLAN_CAP) PLANS.delete(PLANS.keys().next().value); const key = (this.material?.name || this.material?.type || '?') + '|' + (this.object?.name || '') + '|' + plan.list.map((e) => e.name).join(','); PLANS.set(key, { material: this.material?.name || this.material?.type || '', object: this.object?.name || '', before: plan.before, after: plan.after, dropped: plan.dropped, vars: plan.list.map((e) => ({ name: e.name, type: e.type, fate: e.own ? 'own' : e.expr })) }); } catch (e) { /* the audit is optional */ }
    } else if (plan) { try { const key = (this.material?.name || this.material?.type || '?') + '|' + (this.object?.name || '') + '|' + plan.list.map((e) => e.name).join(','); if (!PLANS.has(key) && PLANS.size < PLAN_CAP) PLANS.set(key, { material: this.material?.name || this.material?.type || '', object: this.object?.name || '', before: plan.before, after: plan.before, dropped: 0, vars: plan.list.map((e) => ({ name: e.name, type: e.type, fate: 'own' })) }); } catch (e) { /* optional */ } }
    this._glPack = null;
    return gfc.call(this, sd);
  };
  globalThis.__lensVaryingPlans = varyingPlans;
  return true;
}
