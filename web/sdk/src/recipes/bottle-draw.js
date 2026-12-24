// bottle-draw.js: the bottle recipe (bottle.js) as a three.js group: real glass (glass-member.js, its `real` option through the object's own wall when the host gives a real-glass pass, else the refract tier), the liquid, the label (its uploaded Library picture, or a plain paper label drawn in code), the closure, and the glazed or fired body of a jar or vase. Three detail levels in one THREE.LOD (lathe.js LATHE_LODS), switched by distance in heights. One material a kind per page: a bottle's colour, tint and frost are uniforms on it. createBottle({ THREE, TSL, realPass?, saveUrl? }, params, { lod?, levels: true }) -> { group, size, bounds, tris, parts, materials, setParams(p), dispose() } labelUrlOf(path, saveUrl) -> the URL of a label stored in the Library caustics: every glass mesh carries userData.caustic = { ior, tint, absorb } for the Ray/path tracer (trace/caustics.js); LIVE: the liquid glows with the key's light focused through it and the net its surface throws (water-caustics.js liquidGlow), and the hero level's liquid is a vessel surfaces under it read (lensCasters: the plinth)
import { build, validate } from './bottle.js';
import { liveCausticsOn, liquidGlow, lensCasters } from './sea/water-caustics.js';
import { glassMember, GLASS_ORDER } from '../materials/glass-member.js';
import { GLASS_IOR, absorbSigma, abbeIors } from '../materials/real-glass.js';
import { corkMaterial } from '../materials/cork.js';

export const labelUrlOf = (p, saveUrl) => (p ? `${String(saveUrl || globalThis.__lensSaveUrl || '/_saves').replace(/\/$/, '')}/library/f/${p}` : '');
const CLOSE = { cork: { color: '#a9814f', rough: 0.88 }, metal: { color: '#c9cbcf', rough: 0.28, metal: 1 }, gold: { color: '#d8b25a', rough: 0.22, metal: 1 }, black: { color: '#141416', rough: 0.4 }, white: { color: '#f1efe9', rough: 0.45 }, wood: { color: '#6b4a30', rough: 0.7 } };
const BODY = { ceramic: { rough: 0.22, cc: 0.7 }, terracotta: { rough: 0.92, cc: 0 }, stoneware: { rough: 0.6, cc: 0.15 } };

/** the plain paper label drawn in code: the paper, a double rule round it, a few lines of type as grey bars (no words), deterministic */
function paperLabel(THREE, colour, seed) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = colour; g.fillRect(0, 0, 512, 256);
  const ink = '#2a2622'; g.strokeStyle = ink; g.globalAlpha = 0.85; g.lineWidth = 3; g.strokeRect(22, 18, 468, 220); g.lineWidth = 1; g.strokeRect(30, 26, 452, 204);
  let s = seed | 0 || 1; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.fillStyle = ink; g.globalAlpha = 0.8; g.fillRect(156, 84, 200, 20); g.globalAlpha = 0.45; for (let i = 0; i < 3; i++) { const w = 120 + r() * 180; g.fillRect(256 - w / 2, 128 + i * 22, w, 7); }
  g.globalAlpha = 0.6; g.fillRect(236, 52, 40, 3);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/*
 * THE LIQUID. A clear volume, not a coloured shell. Per fragment of its front face, in the
 * bottle's own space: the view ray bent into it (Snell, the liquid's IOR), its path to where it leaves (the round wall as a cylinder of the radius here, or the top's radius for the top,
 * the floor and the fill level), Beer-Lambert over that path (light left = per_cm ^ path in cm: amber at a decanter's rim, deep across it), and the frame drawn so far read where the ray
 * leaves (one copy of the frame a frame, its own: the liquids draw after the opaque scene and before the glass, GLASS_ORDER - 1, so the glass's own copy then holds the liquid).
 * Fresnel by the IOR, a glossy surface for the lights' highlights, a cloudy liquid's scatter (milk white, a hint in olive oil) as its diffuse colour, rising bubbles for champagne.
 * Drawn opaque (alpha 1 on the page); its opacity, 1 less the light through, is what the tracer's G-buffer reads (photo.js clearMRT: the traced surface behind shows by it).
 * The tracer's BVH takes userData.pt: the colour one crossing leaves as a light-through sheet (coloured shadows), the IOR and attenuation as hints; transmission stays 0 there, since
 * every transmission-over-0.5 triangle becomes a window for the kernel's sky sampling (photo.js portalList, MAX_PORTALS 1024)
 */
function liquidMaterial(THREE, TSL, q, mk) {
  const { float, vec2, vec3, vec4, uniform, normalize, dot, exp, sqrt, max, min, clamp, abs, pow, mix, select, step, smoothstep, floor, fract, length, hash, time, positionLocal, positionWorld, positionView, normalLocal, normalView,
    cameraPosition, cameraProjectionMatrix, cameraViewMatrix, modelWorldMatrix, modelWorldMatrixInverse, modelScale, viewportTexture, refract, output } = TSL;
  const sigma = q.per_cm.map((v) => -Math.log(Math.max(1e-4, Math.min(1, v))) * 100), f0 = ((q.ior - 1) / (q.ior + 1)) ** 2;
  const U = { sigma: uniform(new THREE.Vector3(...sigma)), eta: uniform(1 / q.ior), f0: uniform(f0), cloud: uniform(q.cloud), scatter: uniform(new THREE.Color(...q.scatter)), yFloor: uniform(q.yFloor),
    yTop: uniform(q.yTop + q.meniscus[0]), rTop: uniform(q.rTop), bubbles: uniform(q.bubbles ? 1 : 0) };
  const mat = mk(THREE.MeshStandardNodeMaterial, { roughness: 0.03, metalness: 0 }); mat.name = 'bottle-liquid';
  const p = positionLocal, Nl = normalize(normalLocal).toVar('lqN'), Vl = normalize(modelWorldMatrixInverse.mul(vec4(normalize(cameraPosition.sub(positionWorld)), 0)).xyz).toVar('lqV');
  const d = normalize(refract(Vl.negate(), Nl, U.eta)).toVar('lqD');
  const ph = p.xz, dh = d.xz, a = max(dot(dh, dh), 1e-6), b = dot(ph, dh), rho2 = dot(ph, ph), R = max(sqrt(rho2), U.rTop.mul(step(0.5, Nl.y)));
  const tc = b.negate().add(sqrt(max(b.mul(b).sub(a.mul(rho2.sub(R.mul(R)))), 0))).div(a);
  const tv = select(d.y.lessThan(0), p.y.sub(U.yFloor).div(max(d.y.negate(), 1e-4)), U.yTop.sub(p.y).div(max(d.y, 1e-4)));
  const t = clamp(min(tc, tv), 0, 1).toVar('lqT'), T = exp(U.sigma.mul(t.mul(modelScale.x)).negate()).toVar('lqTr');
  const clip = cameraProjectionMatrix.mul(cameraViewMatrix.mul(modelWorldMatrix.mul(vec4(p.add(d.mul(t)), 1)))), ndc = clip.xy.div(max(clip.w, 1e-4));
  const behind = viewportTexture(clamp(vec2(ndc.x.mul(0.5).add(0.5), ndc.y.mul(-0.5).add(0.5)), 0.002, 0.998)).rgb;
  const ndv = abs(dot(normalize(normalView), normalize(positionView.negate()))), F = U.f0.add(float(1).sub(U.f0).mul(pow(float(1).sub(ndv), 5))).toVar('lqF');
  /* toward the silhouette a real liquid darkens, its rays bent across the back wall and reflected there (the Commons whisky photo) */
  const clear = float(1).sub(U.cloud), through = behind.mul(T).mul(float(1).sub(F)).mul(clear).mul(mix(float(0.4), float(1), smoothstep(0.04, 0.6, ndv)));
  const bq = vec3(p.x, p.y.sub(time.mul(0.012)), p.z).mul(700), cell = floor(bq), bub = smoothstep(0.22, 0.08, length(fract(bq).sub(0.5))).mul(step(0.965, hash(cell.x.add(cell.y.mul(57)).add(cell.z.mul(113))))).mul(U.bubbles).mul(0.35);
  mat.colorNode = vec3(U.scatter).mul(max(U.cloud, 0.015));
  /* the key's light focused on the liquid's far side, its glint, and the moving surface's net */   /* a soft glow, the surface net almost off (strength 0.35, net 0.03 against 1 and 0.2) */
  const glow = liveCausticsOn() ? liquidGlow({ e: p.add(d.mul(t)), d, T, sigma: U.sigma, yTop: U.yTop, cloud: U.cloud, scale: modelScale.x, invWorld: modelWorldMatrixInverse, strength: float(0.35), netGain: 0.03 }) : vec3(0);
  mat.emissiveNode = through.add(vec3(bub)).add(glow);
  mat.opacityNode = clamp(float(1).sub(dot(T, vec3(0.2126, 0.7152, 0.0722)).mul(float(1).sub(F)).mul(clear)), 0, 1);
  mat.outputNode = vec4(output.rgb, 1);
  mat.transparent = true; mat.depthWrite = true; mat.side = THREE.FrontSide; mat.userData.lensClass = 'glass'; mat.userData.liquid = q.name;
  const across = q.per_cm.map((v) => Math.pow(v, 200 * q.rMax)), lum = 0.2126 * across[0] + 0.7152 * across[1] + 0.0722 * across[2];
  mat.userData.shadow = q.cloud > 0.5 || lum < 0.35;
  mat.userData.pt = q.cloud > 0.5 ? { albedo: q.scatter, rough: 0.3, metal: 0, transmission: 0, ior: q.ior, emissive: [0, 0, 0], twoSided: true, tint: [1, 1, 1] }
    : { albedo: across.map((v) => Math.sqrt(v)), rough: 0.03, metal: 0, transmission: 0, ior: q.ior, emissive: [0, 0, 0], twoSided: true, tint: [1, 1, 1], translucency: 1, liquid: { attColor: q.per_cm, attDist: 0.01, ior: q.ior } };
  mat.userData.albedoHint = q.cloud > 0.5 ? q.scatter : across.map((v) => v * 0.1);
  mat.userData.uniforms = U; mat.userData.across = across;
  return mat;
}
function geometryOf(THREE, m) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(m.positions, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.normals, 3)); g.setAttribute('uv', new THREE.BufferAttribute(m.uvs, 2));
  if (m.thick) g.setAttribute('glassT', new THREE.BufferAttribute(m.thick, 1));   /* the glass's own thickness a vertex (bottle.js wallThickness), read by thick real glass */
  g.setIndex(new THREE.BufferAttribute(m.index, 1)); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
}

export function createBottle(env, params = {}, o = {}) {
  const { THREE, TSL } = env, P = validate(params), t0 = performance.now(), group = new THREE.Group(); group.name = 'bottle';
  const own = [], geos = [], unreg = [];
  const mk = (Ctor, props) => { const m = new Ctor(props); own.push(m); return m; };
  // ---- the glass: tinted toward its colour by the tint, frosted by lower clarity and a soft white bloom; real through the wall when the host draws the back faces
  const gc = new THREE.Color(P.glassColor), clear = new THREE.Color(1, 1, 1), tintC = clear.clone().lerp(gc, Math.min(1, 0.25 + P.tint)), thick = P.realGlass === 1, real = !thick && !!env.realPass;
  const strength = (0.014 + 0.03 * (P.ior - 1.5)) * (1 - 0.6 * P.frost);   /* a screen-space bend sized for a small vessel (0.4 sent the whole decanter to the backdrop) */
  const sigma = absorbSigma([gc.r, gc.g, gc.b], P.tint, P.ior), iors = abbeIors(P.ior, P.abbe);
  let glassMat, G;
  if (thick) {
    /*
 * THICK REAL GLASS, on by default (the Real glass switch): the glass's
 * own thickness from the mesh (bottle.js wallThickness), Beer-Lambert by the path through it, the IOR per colour from the Abbe number, exact Fresnel, frost as the copy's blur and the
 * reflection's roughness; the reflections and the crisp highlight are MeshPhysical's own (its ior). One program for every bottle: every knob below is a uniform or a material number.
 */
    glassMat = mk(THREE.MeshPhysicalNodeMaterial, { roughness: 0.012 + 0.5 * P.frost * P.frost + 0.12 * P.frost, metalness: 0, ior: P.ior, specularIntensity: 1, envMapIntensity: 1 });
    G = glassMember(THREE, TSL, glassMat, { tier: 'refract-hd', strength, ambient: '#d9d4cc', real: { thick: true, ior: P.ior, abbe: P.abbe, sigma, frost: P.frost, fringe: 8 } });
  } else {
    glassMat = mk(THREE.MeshStandardNodeMaterial, { roughness: 0.05, metalness: 0 }); const tintU = TSL.uniform(tintC); glassMat.colorNode = tintU;   /* uniforms, not constants: every bottle shares one glass program */
    G = glassMember(THREE, TSL, glassMat, { tier: 'refract-hd', colour: tintU, thickness: TSL.float(0.5), clarity: 0.96 - 0.5 * P.tint - 0.35 * P.frost, absorb: real ? (0.5 + 2.4 * P.tint) / Math.max(0.001, P.wall) : 0.4 + 3 * P.tint,
      strength, dispersion: 0.3, rim: 0.35 + 0.4 * P.frost, glow: 0.08 + 0.4 * P.frost, sun: 0.6, ambient: '#d9d4cc', ...(real ? { real: { pass: env.realPass, ior: P.ior } } : {}) });
    /* bright green plastic, a milky decanter): glass is almost no diffuse and a crisp gloss; its depth of colour darkens what comes through and what glows in it (dark), not its own surface */
    const dark = TSL.uniform(1 - 0.82 * Math.pow(P.tint, 0.8)); glassMat.colorNode = tintU.mul(0.015); glassMat.emissiveNode = glassMat.emissiveNode.mul(dark); glassMat.roughness = 0.04 + 0.45 * P.frost; glassMat.metalness = 0;
  }
  glassMat.transparent = true; glassMat.depthWrite = true; glassMat.userData.lensClass = 'glass'; glassMat.userData.albedoHint = [tintC.r * 0.04, tintC.g * 0.04, tintC.b * 0.04];   /* the tracer leaves glass to the page's own pixel (photo.js glassMRT) */
  /* the tracer's and the caustics' hints: the glass's optics as numbers (ior, the per-colour IORs and Abbe number, sigma per metre, frost); the caustic block keeps its first keys */
  glassMat.userData.traceHints = { ior: P.ior, abbe: P.abbe, iors, dispersion: +(iors[2] - iors[0]).toFixed(5), absorb: sigma.map((v) => +v.toFixed(2)), absorbUnit: 'per metre', frost: P.frost, wall: P.wall, base: P.base, thick };
  const caustic = { ior: P.ior ?? GLASS_IOR, tint: P.glassColor, absorb: P.tint, iors, sigma: glassMat.userData.traceHints.absorb, abbe: P.abbe };
  // ---- the body of a jar or vase that is not glass: a glaze, terracotta, stoneware
  const B = BODY[P.body], bodyMat = B ? mk(THREE.MeshPhysicalNodeMaterial, { color: P.glassColor, roughness: B.rough, metalness: 0, clearcoat: B.cc, clearcoatRoughness: 0.08 }) : null;
  // ---- the liquid, the label, the closure
  const built0 = build(P, o.levels === false ? (o.lod ?? 0) : 0), liqInfo = built0.liquid, liqMat = liqInfo ? liquidMaterial(THREE, TSL, liqInfo, mk) : null;
  if (liqInfo) { const L = liqMat.userData.across, k = 0.15 + 0.85 * (0.2126 * L[0] + 0.7152 * L[1] + 0.0722 * L[2]);
    /* the light behind the glass that it glows with passes through the liquid first, so a dark wine dims it */
    G.set({ strength: -0.6 * (0.014 + 0.03 * (P.ior - 1.5)) * (1 - 0.6 * P.frost), sun: 0.6 * k, glow: (0.08 + 0.4 * P.frost) * (0.3 + 0.7 * k) }); }   /* a full vessel is a lens that magnifies what is in it; the bend outward drew the liquid 11 px in from each wall */
  let tex = null; const labelMat = mk(THREE.MeshStandardNodeMaterial, { roughness: 0.72, metalness: 0 });
  const url = labelUrlOf(P.labelUrl, env.saveUrl);
  const paper = () => { tex?.dispose(); tex = paperLabel(THREE, P.labelColor, P.seed); labelMat.map = tex; labelMat.needsUpdate = true; };
  paper();
  if (url) new THREE.TextureLoader().load(url, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; tex?.dispose(); tex = t; labelMat.map = t; labelMat.needsUpdate = true; }, undefined, (e) => console.warn('[bottle] the label did not load:', url, e?.message ?? e));
  /*
 * a cork closure, and the cork shank under a wooden bar-top cap, take the cork material (materials/cork.js: granules, pores, lenticels, a pressed ringed
 * top, a grained timber cap above the flange); natural or agglomerated follows the seed, so a shelf of bottles is not one cork
 */
  const cs = CLOSE[P.closureMat], corkish = P.closureMat === 'cork' || P.closureMat === 'wood';
  let closeMat;
  if (corkish && built0.neck) { const nk = built0.neck, S = P.closureShape, k = S.findIndex((q, i) => i > 0 && q[0] > S[0][0] * 1.1), capY = nk.y + nk.r * (k > 0 ? (S[k - 1][1] + S[k][1]) / 2 : 0.075);
    closeMat = corkMaterial(THREE, TSL, { kind: P.seed % 3 === 0 ? 'agglomerated' : 'natural', tone: P.closureMat === 'cork' ? '#c39a62' : '#b98d58', seed: P.seed, ...(P.closureMat === 'wood' ? { woodColor: P.woodColor, capFrom: capY } : {}) }); own.push(closeMat); }
  else closeMat = P.closureMat === 'glass' ? glassMat : mk(THREE.MeshPhysicalNodeMaterial, { color: P.closureMat === 'wood' ? P.woodColor : cs.color, roughness: cs.rough, metalness: cs.metal ?? 0 });
  /* the seal band (foil, paper or wax), the coat (matte, satin or gloss paint) and the coat's edge line; plain materials, made only when the bottle has them */
  const SEAL = { black: { color: '#121214', rough: 0.55 }, gold: CLOSE.gold, red: { color: '#7a1418', rough: 0.45 }, white: { color: '#efece4', rough: 0.6 } }, FIN = { matte: [0.86, 0], satin: [0.5, 0.25], gloss: [0.15, 1] };
  const plainMat = (s) => mk(THREE.MeshPhysicalNodeMaterial, { color: s.color, roughness: s.rough, metalness: s.metal ?? 0 });
  const sealMat = P.seal !== 'none' && SEAL[P.seal] ? plainMat(SEAL[P.seal]) : null;
  const coatMat = P.coat ? mk(THREE.MeshPhysicalNodeMaterial, { color: P.coatColor, roughness: FIN[P.coatFinish][0], metalness: 0, clearcoat: FIN[P.coatFinish][1], clearcoatRoughness: 0.12 }) : null;
  const edgeMat = P.coat && P.coatEdge !== 'none' ? plainMat(P.coatEdge === 'silver' ? CLOSE.metal : CLOSE[P.coatEdge] ?? CLOSE.gold) : null;
  const partMat = { seal: sealMat, coat: coatMat, coatEdge: edgeMat };
  // ---- three levels: the hero, the mid, the far (the far has no label or liquid of its own past 40 heights: still drawn, lighter)
  const levels = o.levels === false ? [o.lod ?? 0] : [0, 1, 2], lod = new THREE.LOD(), built = levels.map((l, i) => (i === 0 ? built0 : build(P, l))), b0 = built[0];
  built.forEach((b, i) => {
    const lv = new THREE.Group(); lv.name = 'bottle-lod' + levels[i];
    for (const [k, m] of Object.entries(b.parts)) {
      if (!m || (k === 'liquid' && !liqMat) || (k in partMat && !partMat[k])) continue; const g = geometryOf(THREE, m); geos.push(g);
      const mat = k in partMat ? partMat[k] : k === 'glass' ? (bodyMat ?? glassMat) : k === 'liquid' ? liqMat : k === 'label' ? labelMat : closeMat, mesh = new THREE.Mesh(g, mat); mesh.name = 'bottle-' + k; mesh.userData.role = k;
      const isGlass = mat === glassMat; mesh.castShadow = !isGlass || P.tint > 0.45; mesh.receiveShadow = true; if (isGlass) { G.attach(mesh); mesh.userData.caustic = caustic; if (real && i === 0) env.realPass.mark(mesh); }
      else if (mat === liqMat && P.liquid !== false) mesh.userData.caustic = { ior: 1.34, tint: P.liquidColor, liquid: true };   /* the liquid refracts too, in its own colour */
      if (k === 'label') mesh.renderOrder = 1;
      if (k === 'liquid') { mesh.renderOrder = GLASS_ORDER - 1; mesh.castShadow = liqMat.userData.shadow; mesh.userData.ptMaterial = liqMat.userData.pt;
        /* the hero level's liquid is a vessel for the surface under it (lensShadow): its radius at 8 heights from the mesh, its colour per metre, the two glass walls */
        if (i === 0 && liveCausticsOn() && liqInfo && P.liquid !== false && !(liqInfo.cloud > 0.5)) {
          const pos = m.positions, R8 = new Array(8).fill(0), y0 = liqInfo.yFloor, y1 = liqInfo.yTop;
          for (let v = 0; v < pos.length; v += 3) { const h = (pos[v + 1] - y0) / Math.max(1e-5, y1 - y0); if (h < 0 || h > 1) continue; const bin = Math.min(7, Math.round(h * 7)); R8[bin] = Math.max(R8[bin], Math.hypot(pos[v], pos[v + 2])); }
          for (let q = 0; q < 8; q++) if (!R8[q]) R8[q] = R8[q - 1] || liqInfo.rMax;
          const gS = glassMat.userData.traceHints.absorb, glassT = bodyMat ? [0, 0, 0] : gS.map((s) => Math.exp(-s * 2 * P.wall)), liqMesh = mesh, glassCasts = P.tint > 0.45 && !bodyMat;
          lensCasters.register(liqMesh, { radii: R8, yFloor: y0, yTop: y1, sigma: [...liqMat.userData.uniforms.sigma.value.toArray()], glass: glassT, ior: liqInfo.ior, casts: () => glassCasts || liqMesh.castShadow });
          unreg.push(liqMesh);
        } }
      lv.add(mesh);
    }
    lod.addLevel(lv, [0, 12, 40][i] * Math.max(0.1, b0.size[1]));
  });
  group.add(lod);
  const api = { id: 'furniture-bottle', params: P, group, size: b0.size, bounds: [b0.bounds.min, b0.bounds.max], sockets: {}, mesh: { bounds: b0.bounds, sockets: {}, tris: b0.tris }, tris: b0.tris, ms: +(performance.now() - t0).toFixed(1), plants: [],
    levels: built.map((b) => b.tris), materials: { glass: glassMat, body: bodyMat, liquid: liqMat, label: labelMat, closure: closeMat, seal: sealMat, coat: coatMat, coatEdge: edgeMat }, glass: G, caustic,
    dispose() { for (const m of unreg) lensCasters.unregister(m); for (const lv of lod.levels) if (env.realPass) lv.object.traverse((m) => m.isMesh && env.realPass.unmark(m)); for (const g of geos) g.dispose(); for (const m of own) m.dispose(); tex?.dispose(); group.removeFromParent(); } };
  return api;
}
