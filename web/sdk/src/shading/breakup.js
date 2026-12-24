// breakup.js: THE PLAYGROUND ELEMENTS' SHARED COLOUR BREAKUP. Round 2: What we take from Burrow as a METHOD, written here as our own code: 1. One small baked, tileable 3D noise volume read with ONE fetch an octave (Burrow's uNoise; ours packs FOUR independent noises in the four channels, so one fetch is four decorrelated values and nothing is evaluated procedurally per pixel: no gradient-noise maths, no loops). 2. Every octave looks through its OWN rotation at scales that share no measure, and through a warp read from the octave below, so a tiling volume never shows its rows or lines up with the object. 3. An octave finer than a pixel is faded out by its feature size over the pixel's footprint (Burrow's keep(); ours from camera distance, never screen derivatives), so far surfaces neither shimmer nor pay. 4. Colour is built the Burrow way: a base moved by blotch noise at three scales (0.8 + 0.35 n1 + 0.2 n2 in its rocks), creases and hollows tint darker and richer (its bark "crease"), ribs run along the direction of the surface itself in space stretched along it (its root bark), and layers cross-fade along a warped line (its strata, y moved by a sin of a sin and a noise). F2 - F1 cells read as reptile scales (no cells), a warp gradient over about 0.5 streaks (the warp stays near 0.25), mx_cell_noise is grid aligned (never used). BREAKUP_SCHEMA, BREAKUP_DEFAULTS twelve sliders any recipe merges into its schema (breakup, breakHue, breakValue, breakSat, breakScale, partSoft, breakRibs, breakCrease, breakFacing, breakRim, breakIri, partWave), Burrow strength by default breakupKnobs(K) the twelve, read from a recipe's knobs with the defaults for a saved preset that predates them breakupUniforms(TSL, K) the twelve as uniform nodes, plus size and seed (m.userData.breakup in every consumer): a slider move, a new seed or a new height never recompiles breakupField(TSL, THREE, o) the four volume reads, once per material: { warped, coarse, fine, micro, keepFine, keepMicro }; share it between partBlend and colourBreakup stopRamp(TSL, s, stops) a multi-stop gradient: stops [[at, '#rrggbb' | [r, g, b]],...] ascending partBlend(TSL, s, stops, o) the seams: the ramp read at s moved by the field's seam noise; { plain, soft, delta }, delta added to a recipe's own colour colourBreakup(TSL, colour, o) hue, value and saturation breakup, creases, and warped ribs at two scales; the change only is added to the colour (noise 0.5 returns it exactly) seamShift(TSL, field, o) the seam noise as a float node about 0 (for a recipe whose parts live in a palette texture) breakupCPU(...) the CPU twin of the colour operation (the node test reads it) surfaceDetail(TSL, colour, o) THE ENGINE: layer 0 is colourBreakup (the twelve sliders), then up to twelve typed layers (detail-layers.js: blotch, fibre, cracks, scales, ribs, weathering, lichen crust, warp; saved in knobs.detailLayers) on the same field and volume; { colour, height, rough }. An element opts in by calling this instead of colourBreakup and passing o.L (breakupUniforms(..., THREE).L or layerUniforms); its set() moves the layers live. crease and cavity darkening (about 22 to 30 per cent, squared mask) and richer colour in the hollows, translucency where the surface faces the eye (its hide and petals), a rim term from the view angle (deeper colour, stronger blotches), an iridescent hue turn with the angle, the sin-of-sin strata line on the seams (partWave) and contrasts at its strength (value about 0.7 to 1.1, blotches +-20 per cent). No new fetch: the facing terms read the geometry normal. Cost: four 3D fetches per fragment (warp, coarse, fine, micro), no procedural noise; the fine two fade out with distance.
import * as NOISE from './breakup-volume.js';
import { detailLayers, layerUniforms, sanitizeLayers } from './detail-layers.js';
export * from './detail-layers.js';

const num = (def, min, max, desc, plain) => ({ type: 'number', default: def, min, max, desc, plain, live: true, group: 'colour' });   /* live: a uniform, never a rebuild (playground.js client.live) */

export const BREAKUP_SCHEMA = {
  breakup: num(1, 0, 2, 'how much the colour breaks up over the skin (blotches of hue, lightness and saturation at three scales, creases, ribs and rim colour; 0 is off, 1 the Burrow-strength default)', 'colour breakup'),
  breakHue: num(24, 0, 40, 'the hue wander at breakup 1 (degrees either way)', 'hue wander'),
  breakValue: num(0.2, 0, 0.6, 'the lightness wander at breakup 1 (a share, either way)', 'lightness wander'),
  breakSat: num(0.22, 0, 0.6, 'the saturation wander at breakup 1 (a share, either way)', 'saturation wander'),
  breakScale: num(1, 0.3, 3, 'the size of the blotches (1 is a third of the object, finer scales follow); above 1 bigger', 'blotch size'),
  partSoft: num(1.5, 0, 3, 'how far the noise moves the seam between two body parts, so the colours cross-fade along a wavy line (0 is the plain gradient)', 'soft seams'),
  breakRibs: num(3, 0, 6, 'fine warped ribs in the colour, two scales, along the direction of the surface itself (0 off)', 'colour ribs'),
  breakCrease: num(1, 0, 2, 'the creases and hollows of the noise go darker and richer in colour, as in the Burrow bark (0 off)', 'crease depth'),
  breakFacing: num(0.6, 0, 2, 'translucent glow where the surface faces you: light and a little paler comes through, added on top of the colour and the paint (0 off)', 'translucent face'),
  breakRim: num(0.8, 0, 2, 'a deeper, richer rim where the surface turns away, a layer on top of the colour and the paint (0 off)', 'rim colour'),
  breakIri: num(0.4, 0, 2, 'the hue turns a little with the viewing angle, most at the rims, a layer on top of the colour and the paint (0 off)', 'iridescence'),
  partWave: num(0.6, 0, 2, 'a slow wave on the seams between parts, a sine of a sine as in the Burrow strata, so a seam is never a straight band (0 off)', 'seam wave'),
};
/* the strength of the first version: for a consumer that wants the old subtle look (coral-look.js) */
export const BREAKUP_LEGACY = { breakup: 1, breakHue: 3, breakValue: 0.03, breakSat: 0.03, breakScale: 1, partSoft: 0.5, breakRibs: 0.35, breakCrease: 0, breakFacing: 0, breakRim: 0, breakIri: 0, partWave: 0 };
/** the fixed numbers of the colour model, read by the shader and by its CPU twin alike (one list, so they cannot drift) */
export const BK_MODEL = { creaseDark: 0.32, creaseSat: 0.3, facingLift: 0.22, facingSat: 0.12, rimDark: 0.1, rimSat: 0.35, rimBoost: 1.2, iriHue: 0.9, iriBase: 0.3, ribVal: 0.03, ribSat: 0.03, waveAmp: 0.6, creaseLo: -0.12, creaseHi: 0.5, hueW: [0.8, 0.2], valW: [0.5, 0.35, 0.15], satW: [0.7, 0.3], cavW: [0.55, 0.45] };
export const BREAKUP_DEFAULTS = Object.fromEntries(Object.entries(BREAKUP_SCHEMA).map(([k, d]) => [k, d.default]));
/** the breakup knobs of a recipe's knobs, defaults where absent, clamped to the schema's range */
export function breakupKnobs(K = {}) {
  const out = {};
  for (const [k, d] of Object.entries(BREAKUP_SCHEMA)) { const v = +K[k]; out[k] = Number.isFinite(v) && K[k] !== null && K[k] !== '' ? Math.min(d.max, Math.max(d.min, v)) : d.default; }
  return out;
}
/** the twelve knobs as uniform nodes (and size, seed): { U, set(K, size, seed) }. Built once per material; set() moves them, nothing recompiles. */
export function breakupUniforms(TSL, K = {}, size = 1, seed = 0, THREE = null) {
  const B = breakupKnobs(K), U = Object.fromEntries(Object.entries(B).map(([k, v]) => [k, TSL.uniform(v)]));
  U.size = TSL.uniform(Math.max(0.05, size)); U.seed = TSL.uniform(+seed || 0);
  const L = THREE ? layerUniforms(TSL, THREE, K.detailLayers) : null;   /* the typed layers over layer 0 (THREE given: the element runs the whole engine) */
  return { U, L, set(k = {}, s, sd) { const b = breakupKnobs(k); for (const x of Object.keys(b)) U[x].value = b[x]; if (s !== undefined) U.size.value = Math.max(0.05, s); if (sd !== undefined) U.seed.value = +sd || 0; L?.set(k.detailLayers); } };
}

const hexRgb = (h) => (typeof h === 'string' ? [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) : h);

/** a multi-stop gradient on a float node (unrolled smoothsteps, no loop); stops [[at, colour], ...] with numbers or nodes */
export function stopRamp(TSL, s, stops) {
  const { vec3, mix, smoothstep } = TSL, col3 = (c) => (c?.isNode ? c : vec3(...hexRgb(c))), c = stops.map(([at, col]) => [at, col3(col)]);   /* at: a number or a node; colour: hex, [r,g,b] or a vec3 node (uniforms: a colour or a gradient point moving never recompiles) */
  let out = c[0][1];
  for (let i = 1; i < c.length; i++) out = mix(out, c[i][1], smoothstep(c[i - 1][0], c[i][0], s));
  return out;
}

/* Burrow's three rotations (its R1 R2 R3 are rotations of a lattice look; these are our own: three turns that share no axis), so every octave meets the volume at its own angle */
const rot = (TSL, a) => TSL.mat3(...a);
export const R1 = [0.36, 0.48, -0.8, -0.8, 0.6, 0, 0.48, 0.64, 0.6], R2 = [0, 0.8, 0.6, -0.8, 0.36, -0.48, -0.6, -0.48, 0.64], R3 = [0.6, 0, 0.8, 0.48, 0.8, -0.36, -0.64, 0.6, 0.48];

/** the four volume reads of a material (shared by the colour, the part look and the view layer). o { THREE, p (object-space point node, default positionGeometry: the rest position), size (number or node: the object's size in metres), seed (number or node), U (breakupUniforms().U: for breakScale) }
 *  coarse (a third of the object, then a sixth): r hue, g value, b saturation, a seam. fine (a twelfth, a twenty-fourth): r value, g saturation, b hue, a the ribs' warp. micro (a fiftieth): value. */
export function breakupField(TSL, o = {}) {
  const { float, vec3, texture3D, positionGeometry, length, cameraPosition, positionWorld, clamp } = TSL, p = o.p ?? positionGeometry,   /* the REST position (before sway, deformers and instancing): the pattern sticks to the surface */ tex = NOISE.breakupVolume(o.THREE);
  const size = typeof o.size === 'number' ? float(Math.max(0.05, o.size)) : float(o.size ?? 1), seed = float(o.seed ?? 0), sc = o.U?.breakScale ?? 1;
  const off = vec3(seed.mul(7.31), seed.mul(3.17), seed.mul(5.53)), P = p.add(off.mul(size).mul(0.1)).toVar();
  const unit = (div) => float(1).div(size.mul(div).mul(sc));   /* volume tiles per metre: one tile spans div x size x blotch size */
  const vol = (q) => texture3D(tex, q);
  /* the warp, read at a very low frequency from the volume's own gradient-free channels; small so the warp's gradient stays near 0.25 (streaks above about 0.5) */
  const w0 = vol(R3x(TSL, P).mul(unit(2.6))), warp = vec3(w0.r, w0.g, w0.b).mul(0.13).mul(size).mul(sc);
  const Pw = P.add(warp).toVar();
  const coarse = vol(rotate(TSL, R1, Pw).mul(unit(1.3))), fine = vol(rotate(TSL, R2, Pw).mul(unit(0.34)).add(0.37)), qm = rotate(TSL, R3, Pw).mul(unit(0.095)).add(0.61);
  /* o.lean (a uniform node, 0 or 1): 1 where the living skin draws the finest marks itself, and this read is skipped. A branch on a uniform: the same for every pixel, so the read keeps its own mip */
  const qv = o.lean ? qm.toVar() : null, micro = o.lean ? TSL.Fn(() => { const m = TSL.vec4(0).toVar(); TSL.If(o.lean.lessThan(0.5), () => { m.assign(vol(qv)); }); return m; })().toVar() : vol(qm);
  /* an octave finer than a pixel fades out (Burrow's keep()): the pixel's width in metres from the distance, about 0.0015 of it */
  const px = length(cameraPosition.sub(positionWorld)).mul(0.0015), keep = (feature) => clamp(feature.div(px.mul(2.5)).sub(0.6), 0, 1);
  return { P, warped: Pw, coarse, fine, micro, keepFine: keep(size.div(14).mul(sc)), keepMicro: keep(size.div(50).mul(sc)), size, sc, U: o.U };
}
const rotate = (TSL, R, v) => rot(TSL, R).mul(v);
const R3x = (TSL, v) => rot(TSL, R3).mul(v);

/** the seam noise about 0 (-1..1): where a seam between two parts moves to. A float node. */
export function seamShift(TSL, F) {
  const base = F.coarse.a.mul(0.7).add(F.fine.a.mul(0.3).mul(F.keepFine));
  if (!F.U?.partWave) return base;
  /* Burrow's strata line: y moved by a sin of a sin (no fetch), a slow wave round the body at the object's own size */
  const { sin, float } = TSL, k = float(Math.PI * 2).div(F.size.mul(0.4).mul(F.sc)), W = F.warped;
  return base.add(sin(W.y.mul(k).add(sin(W.x.mul(k.mul(1.3)).add(W.z.mul(k.mul(0.8)))).mul(1.9))).mul(F.U.partWave).mul(BK_MODEL.waveAmp));
}

/** the part seams soft: the same ramp read at s moved by the seam noise. s a float node through the parts, stops the ramp,
 *  o { field, THREE, p, size, seed, soft (partSoft: number or node), width (how far a full push moves s, default 0.12 of a part) }. Returns { plain, soft, delta } colour nodes. */
export function partBlend(TSL, s, stops, o = {}) {
  const soft = o.soft ?? BREAKUP_DEFAULTS.partSoft, width = o.width ?? 0.12, plain = stopRamp(TSL, s, stops);
  if (soft === 0) return { plain, soft: plain, delta: plain.mul(0) };
  const F = o.field ?? breakupField(TSL, o), shift = seamShift(TSL, F).mul(typeof soft === 'number' ? soft * width : soft.mul(width));
  const shifted = stopRamp(TSL, s.add(shift), stops);
  return { plain, soft: shifted, delta: shifted.sub(plain) };
}

/*
 * the colour breakup: Burrow's colour layers on a colour node, VIEW-INDEPENDENT:
 * holds only what belongs to the surface: blotches of hue, value and saturation at three scales, creases and hollows darker and richer, and warped ribs at two scales. The facing, rim and iridescence terms live in viewBreakup
 * (below), a layer that sits ON TOP of the paint. No fetch beyond the field's four. The result is clamped to 0..1.
 * o { field (share it with partBlend) | THREE, p, size, seed; K (constants) or U (breakupUniforms().U, live); ribs { coord (a float node across the ribs), freq (ribs round the whole: a number or a node), amp (number or node) } optional,
 * fade (0..1 node), creases (0..1 node a recipe may add: 1 deep in a hollow) }
 */
export function colourBreakup(TSL, colour, o = {}) {
  const { float, vec3, dot, sin, cos, max, abs, smoothstep, clamp } = TSL, B = breakupKnobs(o.K), M = BK_MODEL;
  if (!o.U && !(B.breakup > 0)) return colour;
  const kv = (n) => float(o.U?.[n] ?? B[n]), F = o.field ?? breakupField(TSL, { ...o, U: o.U }), k = kv('breakup').mul(o.fade ?? 1);
  /* three scales of blotch (Burrow: 0.8 + 0.35 n1 + 0.2 n2): hue from the coarse, value from all three, saturation from coarse and fine; each finer scale faded by its footprint */
  const kf = F.keepFine, km = F.keepMicro;
  const nH = F.coarse.r.mul(M.hueW[0]).add(F.fine.b.mul(M.hueW[1]).mul(kf)), nV = F.coarse.g.mul(M.valW[0]).add(F.fine.r.mul(M.valW[1]).mul(kf)).add(F.micro.r.mul(M.valW[2]).mul(km)), nS = F.coarse.b.mul(M.satW[0]).add(F.fine.g.mul(M.satW[1]).mul(kf));
  /* creases: the noise's own hollows (valleys of the coarse and fine value noise), squared as in Burrow's bark mask, or a recipe's own crease node */
  const cavN = F.coarse.g.mul(M.cavW[0]).add(F.fine.r.mul(M.cavW[1]).mul(kf)), cr0 = smoothstep(M.creaseLo, M.creaseHi, cavN.negate()), cr = o.creases ? max(cr0, o.creases) : cr0;
  const hue = nH.mul(kv('breakHue')).mul(Math.PI / 180).mul(k), val = nV.mul(kv('breakValue')).mul(k), sat0 = nS.mul(kv('breakSat')).mul(k);
  const Y = dot(colour, vec3(0.299, 0.587, 0.114)).toVar(), I = dot(colour, vec3(0.596, -0.274, -0.322)).toVar(), Q = dot(colour, vec3(0.211, -0.523, 0.312)).toVar();
  let dY = Y.mul(val.sub(kv('breakCrease').mul(M.creaseDark).mul(cr.mul(cr)).mul(k))), sat = sat0.add(kv('breakCrease').mul(M.creaseSat).mul(cr).mul(k));
  if (o.ribs && (o.U || B.breakRibs > 0)) {
    /* ribs along the surface's direction, in space stretched along it (Burrow's root bark): the coordinate warped by the fine volume, two scales, rounded crests and finer valleys; the valleys, its "crease",
       go a touch darker and richer, never a stripe pattern */
    const R = o.ribs, w = F.fine.a.mul(2.2).add(F.coarse.a.mul(1.2)), fr = float(R.freq).mul(Math.PI * 2), r1 = sin(R.coord.mul(fr).add(w)), r2 = sin(R.coord.mul(fr.mul(2.7)).add(w.mul(1.7)).add(1.3));
    const rib = r1.mul(0.65).add(r2.mul(0.35).mul(kf.mul(0.7).add(0.3))).mul(abs(r1).mul(0.35).add(0.65)), amt = kv('breakRibs').mul(R.amp ?? 1).mul(k);
    dY = dY.add(Y.mul(rib.mul(M.ribVal).mul(amt)));
    sat = sat.sub(rib.min(0).mul(M.ribSat).mul(amt));   /* valleys (rib below 0) a little richer */
  }
  sat = max(sat, -0.95);
  const c = cos(hue), s = sin(hue), I2 = I.mul(c).sub(Q.mul(s)).mul(float(1).add(sat)), Q2 = I.mul(s).add(Q.mul(c)).mul(float(1).add(sat));
  const dI = I2.sub(I).toVar(), dQ = Q2.sub(Q).toVar();   /* the change only, added to the original colour: noise at 0.5 returns it exactly */
  return clamp(colour.add(vec3(dY.add(dI.mul(0.956)).add(dQ.mul(0.621)), dY.sub(dI.mul(0.272)).sub(dQ.mul(0.647)), dY.sub(dI.mul(1.106)).add(dQ.mul(1.703)))), 0, 1);
}

/** THE ENGINE: layer 0 (colourBreakup, the twelve sliders) then the typed layers (o.L). o as colourBreakup, plus THREE, L, axis, along, yN, cavity, facing, far.
 *  With no layers saved the loop skips every slot, so the colour is layer 0's exactly. */
export function surfaceDetail(TSL, colour, o = {}) {
  const c0 = colourBreakup(TSL, colour, o), F = o.field;
  if (!o.L || !F) return { colour: c0, height: TSL.float(0), rough: TSL.float(0) };
  return detailLayers(TSL, o.THREE, c0, { L: o.L, p: F.P, size: F.size, axis: o.axis, along: o.along, yN: o.yN, cavity: o.cavity, facing: o.facing, far: o.far });
}

/*
 * THE VIEW LAYER: translucent where the surface faces the eye (lighter, a little paler), deeper and richer at the rims, and an iridescent hue turn with the angle. It depends on the view, so it is
 * NEVER part of the albedo: it returns an ADDED light (a colour, never below 0) for the emissive or sheen slot, computed from the albedo it sits on (the breakup's colour, the paint's colour), so a paint stored over the
 * o { U (live uniforms) | K, field (for the iridescence's noise, optional), facing (0..1 node, 1 facing the eye: default from the geometry normal and the view), fade }.
 */
export function viewBreakup(TSL, colour, o = {}) {
  const { float, vec3, dot, sin, cos, max, abs, clamp, normalViewGeometry, positionView } = TSL, B = breakupKnobs(o.K), M = BK_MODEL, kv = (n) => float(o.U?.[n] ?? B[n]), k = kv('breakup').mul(o.fade ?? 1);
  const f = o.facing ?? clamp(abs(dot(normalViewGeometry, positionView.negate().normalize())), 0, 1), q = float(1).sub(f), rim = q.mul(q), tr = f.mul(f);
  const iri = kv('breakIri').mul(M.iriHue).mul(q.sub(M.iriBase)).mul(float(0.85).add((o.field?.coarse.r ?? float(0)).mul(0.15))).mul(k);
  const Y = dot(colour, vec3(0.299, 0.587, 0.114)).toVar(), I = dot(colour, vec3(0.596, -0.274, -0.322)).toVar(), Q = dot(colour, vec3(0.211, -0.523, 0.312)).toVar();
  const lift = kv('breakFacing').mul(M.facingLift).mul(tr).sub(kv('breakRim').mul(M.rimDark).mul(rim)), sat = max(kv('breakRim').mul(M.rimSat).mul(rim).sub(kv('breakFacing').mul(M.facingSat).mul(tr)).mul(k), -0.95);
  const c = cos(iri), s = sin(iri), I2 = I.mul(c).sub(Q.mul(s)).mul(float(1).add(sat)), Q2 = I.mul(s).add(Q.mul(c)).mul(float(1).add(sat)), dY = Y.mul(lift.mul(k)), dI = I2.sub(I), dQ = Q2.sub(Q);
  return max(vec3(dY.add(dI.mul(0.956)).add(dQ.mul(0.621)), dY.sub(dI.mul(0.272)).sub(dQ.mul(0.647)), dY.sub(dI.mul(1.106)).add(dQ.mul(1.703))), vec3(0)).mul(viewLayerOn(TSL));
}
/*
 * the one switch of every view layer on the page:
 * Shared through globalThis.__viewLayer.
 */
export function viewLayerOn(TSL) { const g = globalThis; return (g.__viewLayer ??= { U: TSL.uniform(1) }).U; }

/** the CPU twin of colourBreakup on one colour (view-independent). n = [nHue, nValue, nSat]: the blotch sums as the shader forms them (each about -1..1, 0 = no change); B the breakup knobs; k the breakup share;
 *  x { cr: crease mask 0..1, rib: the rib value -1..1 and ribAmp }. Returns the albedo, clamped to 0..1. The shader and this read the same BK_MODEL numbers. */
export function breakupCPU(c, n, B = BREAKUP_DEFAULTS, k = 1, x = {}) {
  const M = BK_MODEL, cr = x.cr ?? 0, hue = n[0] * B.breakHue * Math.PI / 180 * k, val = n[1] * B.breakValue * k, sat0 = n[2] * B.breakSat * k;
  let sat = sat0 + (B.breakCrease ?? 0) * M.creaseSat * cr * k;
  const Y = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2], I = 0.596 * c[0] - 0.274 * c[1] - 0.322 * c[2], Q = 0.211 * c[0] - 0.523 * c[1] + 0.312 * c[2];
  let dY = Y * (val - (B.breakCrease ?? 0) * M.creaseDark * cr * cr * k);
  if (x.rib !== undefined) { const amt = B.breakRibs * (x.ribAmp ?? 1) * k; dY += Y * x.rib * M.ribVal * amt; sat -= Math.min(x.rib, 0) * M.ribSat * amt; }
  sat = Math.max(sat, -0.95);
  const I2 = (I * Math.cos(hue) - Q * Math.sin(hue)) * (1 + sat), Q2 = (I * Math.sin(hue) + Q * Math.cos(hue)) * (1 + sat), dI = I2 - I, dQ = Q2 - Q, cl = (v) => Math.min(1, Math.max(0, v));
  return [cl(c[0] + dY + 0.956 * dI + 0.621 * dQ), cl(c[1] + dY - 0.272 * dI - 0.647 * dQ), cl(c[2] + dY - 1.106 * dI + 1.703 * dQ)];
}
/** the CPU twin of viewBreakup: the added light on an albedo c at facing f (1 at the eye) with the coarse noise value iriN; never below 0 */
export function viewBreakupCPU(c, B = BREAKUP_DEFAULTS, k = 1, x = {}) {
  const M = BK_MODEL, f = x.f ?? 1, q = 1 - f, rim = q * q, tr = f * f, iri = (B.breakIri ?? 0) * M.iriHue * (q - M.iriBase) * (0.85 + 0.15 * (x.iriN ?? 0)) * k;
  const lift = (B.breakFacing ?? 0) * M.facingLift * tr - (B.breakRim ?? 0) * M.rimDark * rim, sat = Math.max(((B.breakRim ?? 0) * M.rimSat * rim - (B.breakFacing ?? 0) * M.facingSat * tr) * k, -0.95);
  const Y = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2], I = 0.596 * c[0] - 0.274 * c[1] - 0.322 * c[2], Q = 0.211 * c[0] - 0.523 * c[1] + 0.312 * c[2];
  const I2 = (I * Math.cos(iri) - Q * Math.sin(iri)) * (1 + sat), Q2 = (I * Math.sin(iri) + Q * Math.cos(iri)) * (1 + sat), dY = Y * lift * k, dI = I2 - I, dQ = Q2 - Q;
  return [Math.max(0, dY + 0.956 * dI + 0.621 * dQ), Math.max(0, dY - 0.272 * dI - 0.647 * dQ), Math.max(0, dY - 1.106 * dI + 1.703 * dQ)];
}

/** the field on the CPU (the node test and a still script): the same four volume reads as breakupField, from the baked data V (bakeBreakupData) at a point p [x, y, z] of an object of this size and seed;
 *  dist the camera distance in metres. Returns { coarse, fine, micro, warped, keepFine, keepMicro } (arrays r g b a), and the colour model's inputs { nH, nV, nS, cr, iriN }. */
export function breakupFieldCPU(V, p, size = 1, seed = 0, sc = 1, dist = 4) {
  const n = NOISE.VOLUME.size, wrap = (i) => ((i % n) + n) % n, at = (x, y, z, c) => V[((wrap(z) * n + wrap(y)) * n + wrap(x)) * 4 + c];
  const vol = (q) => { const u = q[0] * n - 0.5, v = q[1] * n - 0.5, w = q[2] * n - 0.5, x0 = Math.floor(u), y0 = Math.floor(v), z0 = Math.floor(w), fx = u - x0, fy = v - y0, fz = w - z0, out = [0, 0, 0, 0];
    for (let c = 0; c < 4; c++) { const l = (a, b, t) => a + (b - a) * t; out[c] = l(l(l(at(x0, y0, z0, c), at(x0 + 1, y0, z0, c), fx), l(at(x0, y0 + 1, z0, c), at(x0 + 1, y0 + 1, z0, c), fx), fy), l(l(at(x0, y0, z0 + 1, c), at(x0 + 1, y0, z0 + 1, c), fx), l(at(x0, y0 + 1, z0 + 1, c), at(x0 + 1, y0 + 1, z0 + 1, c), fx), fy), fz); }
    return out; };
  /* rows, as TSL.mat3(...nine) reads them */
  const mat = (R, v) => [0, 1, 2].map((i) => R[3 * i] * v[0] + R[3 * i + 1] * v[1] + R[3 * i + 2] * v[2]), sz = Math.max(0.05, size), unit = (d) => 1 / (sz * d * sc), cl = (x, a, b) => Math.min(b, Math.max(a, x));
  const P = [p[0] + seed * 7.31 * sz * 0.1, p[1] + seed * 3.17 * sz * 0.1, p[2] + seed * 5.53 * sz * 0.1], w0 = vol(mat(R3, P).map((v) => v * unit(2.6))), Pw = P.map((v, i) => v + w0[i] * 0.13 * sz * sc);
  const coarse = vol(mat(R1, Pw).map((v) => v * unit(1.3))), fine = vol(mat(R2, Pw).map((v) => v * unit(0.34) + 0.37)), micro = vol(mat(R3, Pw).map((v) => v * unit(0.095) + 0.61));
  const px = dist * 0.0015, keep = (feature) => cl(feature / (px * 2.5) - 0.6, 0, 1), kf = keep(sz / 14 * sc), km = keep(sz / 50 * sc), M = BK_MODEL;
  const nH = coarse[0] * M.hueW[0] + fine[2] * M.hueW[1] * kf, nV = coarse[1] * M.valW[0] + fine[0] * M.valW[1] * kf + micro[0] * M.valW[2] * km, nS = coarse[2] * M.satW[0] + fine[1] * M.satW[1] * kf;
  const cavN = coarse[1] * M.cavW[0] + fine[0] * M.cavW[1] * kf, t = cl((-cavN - M.creaseLo) / (M.creaseHi - M.creaseLo), 0, 1), cr = t * t * (3 - 2 * t);
  return { coarse, fine, micro, warped: Pw, keepFine: kf, keepMicro: km, nH, nV, nS, cr, iriN: coarse[0], ribW: fine[3] * 2.2 + coarse[3] * 1.2 };
}
/** the rib value on the CPU: coord along the ribs, freq ribs round the whole, w the field's ribW, kf its keepFine */
export function ribCPU(coord, freq, w, kf = 1) {
  const fr = freq * Math.PI * 2, r1 = Math.sin(coord * fr + w), r2 = Math.sin(coord * fr * 2.7 + w * 1.7 + 1.3);
  return (r1 * 0.65 + r2 * 0.35 * (kf * 0.7 + 0.3)) * (Math.abs(r1) * 0.35 + 0.65);
}

/*
 * one read of the baked volume at its own frequency: the field's warped point turned by one of the three rotations (1 to 3), freq tiles per metre (a node or a number), off a shift.
 * Four decorrelated values in -1..1 (r g b a). Same volume as the field's, so no new texture.
 */
export function volumeAt(TSL, THREE, F, freq, which = 1, off = 0) {
  return TSL.texture3D(NOISE.breakupVolume(THREE), rotate(TSL, [R1, R2, R3][which - 1], F.warped).mul(freq).add(off));
}
