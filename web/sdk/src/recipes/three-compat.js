// What three r178+ changed under our materials (and r186's colour constants, below), put back where our shaders were written for r170. Idempotent; a no-op on r170. A custom material.normalNode: r170 multiplied it by faceDirection after the material set it (transformedNormalView = normalNode x faceDirection), so a double-sided card, petal, strand or thatch blade had its normal turned to the viewer on its back face. r178 uses normalNode as it is (only three's own default normal is turned, negateOnBackSide). Our normalNodes are written from the geometry's normal (normalViewGeometry since r178) and were never turned by hand except where r170's turn had to be undone (carpet, core, hive:.mul(faceDirection) on purpose), so the r170 product is restored here. threeCompat(THREE) call once THREE (three/webgpu) is in hand: shading/stack.js, recipes/shadercache.js, lens/nostall.js and studio/stage.js do (it lives in recipes/ so every mirror of sdk/src carries it)
import { packVaryings } from '../materials/varying-pack.js';   /* inter-stage slots packed for every material */
const KEY = Symbol.for('lens.threeCompat'), KEY_U = Symbol.for('lens.threeCompat.uniformGuard');

// A uniform built from a missing value: uniform(null), uniform(undefined), uniform([r, g, b]) (an Array has no TSL type) has no type, and three throws 'NodeBuilder: Uniform "null" not implemented' while building; the whole material then falls back to an empty one. Here such a uniform never reaches a shader: an Array of 2, 3, 4, 9 or 16 numbers becomes its vector or matrix (the node keeps the converted value), anything else a float 0; the material builds, and one console error names the uniform, material and object so the source is fixed (the light test set fails on any console error). Installed apart from the r170 patches so an older copy of this file cannot hide it.
export const missingUniforms = [];
function guardUniforms(THREE) {
  const UN = THREE?.UniformNode?.prototype; if (!UN || UN[KEY_U] || typeof UN.generateNodeType !== 'function') return;
  UN[KEY_U] = true;
  if (globalThis.__lensUniformTrace && THREE.Node) THREE.Node.captureStackTrace = true;
  if (globalThis.__lensUniformTrace) Object.defineProperty(UN, 'value', { configurable: true, get() { return this._lv; }, set(x) { this._lv = x; if (x == null || Array.isArray(x)) this._lvStack = new Error().stack; } });
  const gen = UN.generateNodeType, kinds = { 2: 'Vector2', 3: 'Vector3', 4: 'Vector4', 9: 'Matrix3', 16: 'Matrix4' }, types = { 2: 'vec2', 3: 'vec3', 4: 'vec4', 9: 'mat3', 16: 'mat4' };
  UN.generateNodeType = function (builder) {
    const t = gen.call(this, builder); if (t !== null && t !== undefined) return t;
    const v = this.value, n = Array.isArray(v) || ArrayBuffer.isView(v) ? v.length : 0, num = n > 0 && Array.from(v).every((x) => typeof x === 'number');
    const kind = num && kinds[n] ? kinds[n] : null, type = kind ? types[n] : 'float';
    if (!this._lensMissing) {
      this._lensMissing = true;
      const what = v === null ? 'null' : v === undefined ? 'undefined' : Array.isArray(v) ? `Array(${n})` : v?.constructor?.name || typeof v, m = builder?.material, o = builder?.object;
      const rec = { name: this.name || '', value: what, as: type, material: m ? (m.name || m.type) : '', object: o ? (o.name || o.type) : '', stack: this._lvStack };
      missingUniforms.push(rec); (globalThis.__lensMissingUniforms ||= []).push(rec);
      console.error(`Lens: uniform${rec.name ? ' "' + rec.name + '"' : ''} built from ${what} in material "${rec.material}" on "${rec.object}"; drawn as ${type}${kind ? '' : ' 0'} (three-compat.js)`);
    }
    this.value = kind ? new THREE[kind]().fromArray(Array.from(v)) : 0;
    this.nodeType = type;
    return type;
  };
}

// Lights in a stable order: three sorts a material's lights by light.id, and ids follow creation order, so a scene whose elements arrive in a timing-dependent order writes the light blocks of every lit shader in a different order per load, and Chrome's shader cache (byte-identical WGSL only) misses. Here the order is by what changes the code (kind, shadow, map, colour node); lights that write the same code keep three's order, so swapping them changes only which uniform holds which light, never the text. Installed under its own key, so an older copy of this file loaded first cannot hide it.
const KEY_L = Symbol.for('lens.threeCompat.lightOrder');
const LIGHT_RANK = (l) => (l.isAmbientLight ? 0 : l.isHemisphereLight ? 1 : l.isLightProbe ? 2 : l.isDirectionalLight ? 3 : l.isSpotLight ? 5 : l.isPointLight ? 4 : l.isRectAreaLight ? 6 : 7);
export function lightCodeKey(n) { const l = n?.light; if (!l) return '0'; return '1' + LIGHT_RANK(l) + (l.castShadow ? 1 : 0) + (l.map ? 1 : 0) + (l.colorNode ? 1 : 0) + (l.isIESSpotLight ? 1 : 0) + (l.isProjectorLight ? 1 : 0) + (l.constructor?.name || ''); }
function stableLights(THREE) {
  const LN = THREE?.LightsNode?.prototype; if (!LN || LN[KEY_L] || typeof LN.setupLightsNode !== 'function') return;
  LN[KEY_L] = true;
  const setup = LN.setupLightsNode;
  LN.setupLightsNode = function (builder) {
    const a = setup.call(this, builder); if (!Array.isArray(a) || a.length < 2) return a;
    const k = a.map((n, i) => ({ n, i, k: lightCodeKey(n) }));
    k.sort((x, y) => (x.k < y.k ? -1 : x.k > y.k ? 1 : x.i - y.i));
    for (let i = 0; i < a.length; i++) a[i] = k[i].n;
    return a;
  };
}

// A shared uniform struct in build order: three's Bindings.getSharedBindGroup sorts a shared group's uniforms (the 'render' group: camera, lights, fog) by node.id before the struct is written, and node ids follow creation order, so a light that arrived earlier or later in this load moved its members inside renderStruct. Kept in the order this material's build met them, which is fixed by the graph; the shared bind group's cache key still lists the node ids in that order, so two materials share it only when their layouts match. The group's array keeps the no-op sort for good: three sorts it again when it makes a render context's bindings (NodeBuilderState.createBindings), and a sort there after the WGSL was written moved the buffer's members under the compiled struct. WGSL functions in one fixed order: three writes a shader's functions in the order its build first met them, and a function another material built earlier is met at another moment, so one graph built twice could write the same functions in two orders (test-villa: the stone limestone's outside and inside materials, one graph, came out as two programs that differed only in the order of the MaterialX noise functions). Two orders are two GPU programs and miss the browser's shader cache on the next load. WGSL module-scope declarations may come in any order, so the WGSL builder sorts them by their text (GLSL, which needs declare-before-use, is left alone). globalThis.__lensCodeOrder = false before a build turns it off.
const KEY_C = Symbol.for('lens.threeCompat.codeOrder');
function stableCodeOrder(THREE) {
  const WB = THREE?.WGSLNodeBuilder?.prototype; if (!WB || WB[KEY_C] || typeof WB.getCodes !== 'function') return;
  WB[KEY_C] = true;
  const getCodes = WB.getCodes;
  WB.getCodes = function (shaderStage) {
    const codes = this.codes?.[shaderStage];
    if (globalThis.__lensCodeOrder === false || !Array.isArray(codes) || codes.length < 2) return getCodes.call(this, shaderStage);
    return codes.map((c) => c.code).sort().map((c) => c + '\n').join('');
  };
}
const KEY_B = Symbol.for('lens.threeCompat.bindOrder');
const keepOrder = function () { return this; };
function buildOrderBindings(THREE) {
  const NB = THREE?.NodeBuilder?.prototype; if (!NB || NB[KEY_B] || typeof NB._getBindGroup !== 'function') return;
  NB[KEY_B] = true;
  const get = NB._getBindGroup;
  NB._getBindGroup = function (groupName, bindings) {
    for (const b of bindings ?? []) if (b?.isNodeUniformsGroup && Array.isArray(b.uniforms) && b.uniforms.sort !== keepOrder) Object.defineProperty(b.uniforms, 'sort', { value: keepOrder, configurable: true, writable: true });
    return get.call(this, groupName, bindings);
  };
}

// One sampler per sampler state: three binds a sampler for every filtered texture, even when filter, wrap, anisotropy and compare are the same, and WebGPU allows 16 samplers per stage on every card. The backend already makes one GPUSampler per state (its samplerKey); here the binding is shared too: a texture whose sampler state matches one already bound in the same stage and group reads that sampler (its own binding is dropped, the WGSL renamed and renumbered). Shared groups (render) are left alone, their bind groups are cached across materials. globalThis.__lensSamplerShare = false before a build turns it off. builder._lensSamplersShared counts what was saved.
const KEY_S = Symbol.for('lens.threeCompat.samplerShare');
let offQ = null;
const shareOff = () => { if (globalThis.__lensSamplerShare === false) return true; if (offQ === null) { try { offQ = new URLSearchParams(globalThis.location?.search || '').get('samplershare') === '0'; } catch (e) { offQ = false; } } return offQ; };   /* Switches row 'Shared texture samplers' (web/app/switches.js) writes ?samplershare=0 */
function shareSamplers(THREE) {
  const WB = THREE?.WGSLNodeBuilder?.prototype; if (!WB || WB[KEY_S] || typeof WB.getUniformFromNode !== 'function' || typeof WB.buildCode !== 'function') return;
  WB[KEY_S] = true;
  const getU = WB.getUniformFromNode, buildCode = WB.buildCode;
  WB.getUniformFromNode = function (node, type, shaderStage, name = null) {
    const data = this.getDataFromNode(node, shaderStage, this.globalCache), fresh = data.uniformGPU === undefined;
    const out = getU.call(this, node, type, shaderStage, name), u = data.uniformGPU;
    if (!fresh || shareOff() || !Array.isArray(u) || u.length !== 2 || !u[0]?.isSampler) return out;
    const samp = u[0], group = node.groupNode, tex = samp.texture, tn = samp.textureNode;
    if (!tex || !group || group.shared === true) return out;
    const cmp = this.isSampleCompare?.(tex) === true && tn?.isSampleCompare?.() === true, depth = tex.isDepthTexture === true;
    const key = [shaderStage, group.name, tex.minFilter, tex.magFilter, tex.wrapS, tex.wrapT, tex.wrapR || 0, tex.anisotropy, depth ? 1 : 0, cmp ? 'c' + tex.compareFunction : depth ? 'n' : 'f'].join('|');
    const seen = (this._lensSamplerKeys ||= new Map()), first = seen.get(key);
    if (!first) { seen.set(key, samp); return out; }
    const bindings = this.getBindGroupArray(group.name, shaderStage), at = bindings.indexOf(samp);
    if (at < 0) return out;
    bindings.splice(at, 1); data.uniformGPU = [u[1]];
    (this._lensSamplerAlias ||= []).push({ from: samp.name, to: first.name });
    this._lensSamplersShared = (this._lensSamplersShared || 0) + 1;
    return out;
  };
  WB.buildCode = function () {
    const r = buildCode.call(this), alias = this._lensSamplerAlias;
    if (!alias?.length) return r;
    const stages = ['vertexShader', 'fragmentShader', 'computeShader'].filter((k) => typeof this[k] === 'string'), gone = new Map();
    for (const { from } of alias) for (const k of stages) {
      const re = new RegExp(`@binding\\( (\\d+) \\) @group\\( (\\d+) \\) var ${from} : sampler(?:_comparison)?;\\n?`);
      const m = this[k].match(re); if (!m) continue;
      this[k] = this[k].replace(re, ''); const g = +m[2]; if (!gone.has(g)) gone.set(g, []); gone.get(g).push(+m[1]);
    }
    for (const k of stages) {
      let s = this[k].replace(/@binding\( (\d+) \) @group\( (\d+) \)/g, (all, b, g) => { const list = gone.get(+g); if (!list) return all; const n = list.filter((x) => x < +b).length; return n ? `@binding( ${+b - n} ) @group( ${g} )` : all; });
      for (const { from, to } of alias) s = s.replace(new RegExp(`\\b${from}\\b`, 'g'), to);
      this[k] = s;
    }
    return r;
  };
}

// A WGSL function's own includes: three builds a layout Fn (Fn().setLayout) ONCE per backend (NodeBuilder.buildFunctionNode caches its code) and remembers what it needs only for nested layout Fns (addInclude). A wgslFn called inside it wrote its declaration into the FIRST builder only; every later material that reached the cached function without calling hexHash itself got the call and no declaration, and WebGPU refused the shader. Here a wgslFn / code node called while a layout Fn is being written becomes an include of that function, so every builder that writes the function writes its dependencies too. globalThis.__lensFnIncludes = false before a build turns it off.
const KEY_I = Symbol.for('lens.threeCompat.fnIncludes');
function keepFnIncludes(THREE) {
  const FC = THREE?.FunctionCallNode?.prototype; if (!FC || FC[KEY_I] || typeof FC.generate !== 'function') return;
  FC[KEY_I] = true;
  const gen = FC.generate;
  /* one parameter, as three's own: Node.build caches a generate(builder) snippet and formats it (generate-once); a second parameter would change how the call is built */
  FC.generate = function (builder) {
    const cur = builder?.currentFunctionNode, fn = this.functionNode;
    if (cur && fn?.isCodeNode && fn !== cur && globalThis.__lensFnIncludes !== false && typeof builder.addInclude === 'function') builder.addInclude(fn);
    return gen.apply(this, arguments);
  };
}

export function threeCompat(THREE) {
  guardUniforms(THREE);
  keepFnIncludes(THREE);
  shareSamplers(THREE);
  stableLights(THREE);
  buildOrderBindings(THREE);
  stableCodeOrder(THREE);
  packVaryings(THREE);
  const NM = THREE?.NodeMaterial?.prototype, T = THREE?.TSL;
  if (!NM || NM[KEY] || !T?.faceDirection || !(+THREE.REVISION >= 178)) return false;
  NM[KEY] = true;
  const setupNormal = NM.setupNormal;
  NM.setupNormal = function (builder) {
    const n = setupNormal.call(this, builder);
    return this.normalNode && this.side !== THREE.FrontSide ? n.mul(T.faceDirection) : n;   // FrontSide: faceDirection is 1, and front_facing would cost a fragment input
  };
  // Alpha to coverage with an alpha test: r170 discarded below the test and let the alpha itself drive the coverage; r18x replaced the alpha by
  // smoothstep(test, test + fwidth(alpha), alpha), which thins every minified card (far impostor trees came out as bare branches). r170's order, kept here.
  const setupDiffuseColor = NM.setupDiffuseColor;
  if (typeof setupDiffuseColor === 'function' && T.diffuseColor && T.materialAlphaTest) NM.setupDiffuseColor = function (builder) {
    if (this.alphaToCoverage !== true || !(this._alphaTest > 0 || this.alphaTestNode !== null)) return setupDiffuseColor.call(this, builder);
    const t = this._alphaTest, tn = this.alphaTestNode; this._alphaTest = 0; this.alphaTestNode = null;   // _alphaTest: the setter would bump the version and rebuild
    try { setupDiffuseColor.call(this, builder); } finally { this._alphaTest = t; this.alphaTestNode = tn; }
    T.diffuseColor.a.lessThanEqual(tn !== null ? T.float(tn) : T.materialAlphaTest).discard();
  };
  // vec3(aColor) / vec4(aColor): r170 read a THREE.Color as a colour constant; r186 folds it into a vec3 constant and writes its.x.y.z, which a Color lacks, so the WGSL says vec3<f32>( undefined, undefined, undefined ), the pipeline is invalid and the mesh draws black. Read a Color's r g b there (a vec4 gets alpha 1).
  const NB = THREE.NodeBuilder?.prototype, genConst = NB?.generateConst;
  if (typeof genConst === 'function') NB.generateConst = function (type, value = null) {
    if (value?.isColor && /^[iu]?vec[34]$/.test(type)) value = type.endsWith('4') ? { x: value.r, y: value.g, z: value.b, w: 1 } : { x: value.r, y: value.g, z: value.b };
    return genConst.call(this, type, value);
  };
  return true;
}
