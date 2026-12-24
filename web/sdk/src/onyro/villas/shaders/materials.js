// The material library: the 50 construction materials high-end villas are built from, plus 8 interior finishes.
// Each entry is a material layer any part can take: { name, cat, desc, words, synonyms, paint, knobs, build(K, P) }.
// build returns linear albedo `c`, roughness `r`, metalness `m`, height `h` in metres (bump), and optionally clearcoat,
// sheen, emissive or opacity. Base colours are physically plausible (white ~0.8 linear albedo, dark stone 0.05-0.1).
// Every pattern is filtered by the pixel footprint (lib-kit), so bricks, joints and veins never alias into moire.
import { makeKit } from './lib-kit.js';
import { objectUniforms, fadeMask } from './villa-objects.js';
import { wearLayer } from './villa-wear.js';
import { lampLayer, previewAO } from './villa-lamp.js';
import { bumpNormal } from './villa-bump.js';
import { shadowLean } from '../../../shading/detail-layers.js'; import { closeSwitchU } from '../../../shading/close-detail.js'; import { villaClose } from './villa-close.js'; import { newLook } from '../../../shading/look-rounds.js';
/* a chipped arris breaks off along a slope, not a step (the step drew a black ring); Before keeps the step */
const chipOf = (K, x) => !newLook('villas') ? K.T.step(0.74, x) : K.T.mix(K.T.step(0.74, x), K.T.smoothstep(0.68, 0.82, x), closeSwitchU(K.T));

const N = (d, min, max, step, desc, unit) => ({ type: 'number', default: d, min, max, step, desc, unit });
const C = (d, desc) => ({ type: 'color', default: d, desc });

// ---------- shared builders ----------
function masonry(K, P, o) {
  const { vec3, float, mix, smoothstep, step, clamp } = K.T;
  const g = K.grid(o.w, o.h, o.bond ?? 0.5, o.jitter ?? 0), j = o.joint, id = K.hash3(g.col, g.row);
  const field = K.field(g.d, j), arris = smoothstep(K.F(j), K.F(j).add(o.arris ?? 0.004), g.d);
  const face = K.fbm(vec3(K.uv.mul(o.faceFreq ?? 9), id.x.mul(20)), 3), big = K.u01(K.fbm(vec3(K.uv.mul(0.25), 3.0), 3));
  const tilt = g.local.x.sub(g.size.x.mul(0.5)).mul(id.y.sub(0.5)).mul(o.tilt ?? 0.01).add(g.local.y.sub(g.size.y.mul(0.5)).mul(id.z.sub(0.5)).mul(o.tilt ?? 0.01));
  const chip = float(1).sub(smoothstep(K.F(j), K.F(j).add(0.014), g.d)).mul(chipOf(K, K.u01(K.n3(vec3(K.uv.mul(55), id.x.mul(9)))))).mul(o.chips ?? 0.6).mul(K.vis(0.01));
  const shade = float(1).add(id.x.sub(0.5).mul(o.vary ?? 0.08)).add(big.sub(0.5).mul(0.06));
  const unit = o.unitColor ? o.unitColor(g, id, face) : o.base.mul(shade).mul(face.mul(o.faceTone ?? 0.03).add(1));
  const mortar = o.mortar.mul(K.u01(K.n3(vec3(K.uv.mul(40), 2.0))).mul(0.12).add(0.94));
  const h = mix(K.F(o.jointDepth ?? 0.008).negate(), arris.mul(0.0015).add(tilt).add(face.mul(o.faceH ?? 0.0008)).sub(chip.mul(0.003)), field).mul(K.vis(o.h ?? 0.05));
  return { c: mix(mortar, unit.mul(float(1).sub(chip.mul(0.12))), field), r: clamp(mix(K.F(o.mortarR ?? 0.92), K.F(o.rough).add(id.z.sub(0.5).mul(o.roughVary ?? 0.08)).add(chip.mul(0.35)), field), 0.03, 1), m: 0, h, g, field, id };
}
/*
 * timber boards (floors, decking, cladding, joinery veneers): THE plank block every timber in the library is made of.
 * optional layers, each off unless the material asks for it, so the older timbers draw as before:
 * hue (each board its own warmth: some redder, some yellower, seeded per board, C10 varied not chaotic), streak (how strong the slow figure along the board is, default 0.12),
 * lines (fine dark grain lines along the board, visible farther away than the rings), bevel (m: the micro-bevel each board edge falls over, a soft dark line and a catch of light in the normal),
 * roughVary (how far each board's sheen differs). `p` turns the layout (the angle knob of a floor)
 */
function boards(K, P, o) {
  const { vec3, float, mix, clamp, smoothstep } = K.T;
  const g = o.layout || K.planks(o.w, o.lmin ?? 0.9, o.lmax ?? 2.4, o.p), wd = K.wood(g.local, g.size, g.id, o.ring ?? 0.006, o.figure ?? 1, o.rift ?? 0);
  const field = K.field(g.d, o.joint ?? 0.0012), id = K.hash3(g.id, 5.5);
  /* where the rings fall under the pixel (wd.ringVis 0) the board's slower figure carries the grain instead: the streak (a few cm across) grows by up to `farFigure` */
  const streakK = o.farFigure ? K.F(o.streak ?? 0.12).mul(float(1).add(float(1).sub(wd.ringVis).mul(o.farFigure))) : (o.streak ?? 0.12);
  let tone = o.base.mul(float(1).add(id.x.sub(0.5).mul(o.vary ?? 0.22))).mul(wd.streak.sub(0.5).mul(streakK).add(1));
  if (o.hue) tone = tone.mul(mix(vec3(1), mix(vec3(0.93, 0.99, 1.08), vec3(1.07, 0.97, 0.86), id.y), o.hue));
  let c = mix(tone, tone.mul(o.late ?? 0.6), wd.late).mul(float(1).sub(wd.pores.mul(o.pore ?? 0.28)));
  let face = wd.late.mul(o.grainH ?? 0.0004).sub(wd.pores.mul(0.0003)), rough = K.F(o.rough).add(wd.late.mul(0.06));
  if (o.lines) { const glA = K.T.clamp(K.T.fwidth(g.local.y), 0, 0.05), gl = mix(K.F(0.05), smoothstep(0.62, 0.9, K.u01(K.n3(vec3(g.local.x.mul(0.9), g.local.y.mul(70), id.z.mul(53))))), float(1).sub(smoothstep(0.004, 0.012, glA))).toVar();   /* faded to its mean by the footprint across the board (was to 0 by the whole footprint: the far boards lost their lines and lightened) */ c = c.mul(float(1).sub(gl.mul(o.lines))); face = face.sub(gl.mul(0.0002)); rough = rough.add(gl.mul(0.04)); }
  if (o.flake) { const fl = K.chips(K.T.vec2(g.local.x.mul(0.15), g.local.y.mul(1.6)), 0.006, 0.12, 3).chip.mul(o.flake); c = mix(c, c.mul(1.25), fl); }
  let h = mix(K.F(o.gap ?? 0.003).negate(), face.add(id.y.sub(0.5).mul(0.0008)), field);
  if (o.bevel) { const bj = K.F(o.joint ?? 0.0012), bev = smoothstep(bj, bj.add(o.bevel), g.d).toVar(); h = h.add(bev.sub(1).mul(o.bevel * 0.5).mul(K.vis(o.bevel * 2))); c = c.mul(mix(0.82, 1, bev)); }
  return { c: mix(c.mul(0.35), c, field), r: clamp(rough.add(id.z.sub(0.5).mul(o.roughVary ?? 0.08)), 0.05, 1), m: 0, h, g, field };
}
/*
 * THE WOOD FLOOR. One build for every wood floor preset: the layout (K.parquet: random lengths, running bond, herringbone, chevron, basketweave, framed panels), the board size, the species
 * (tone, rings, figure, grain lines), the finish (roughness: lacquered 0.15, satin 0.3, oiled 0.4, matte 0.6), white wash, wear and end grain are all knobs, so all are uniforms: the presets
 * write the same WGSL, one program for every floor. The boards themselves are boards() above, as every timber
 */
const FLOOR_LAYOUT_DESC = 'Layout: 0 random lengths, 1 running bond (fixed length), 2 herringbone, 3 chevron, 4 basketweave or square tiles, 5 framed panels.';
function floorKnobs(d) {
  return { tone: C(d.tone, 'Wood colour.'), layout: { ...N(d.layout ?? 1, 0, 5, 1, FLOOR_LAYOUT_DESC), labels: ['random lengths', 'running bond', 'herringbone', 'chevron', 'basketweave', 'framed panels'] },
    plankW: N(d.plankW ?? 0.15, 0.03, 0.4, 0.005, 'Plank or block width.', 'm'), plankL: N(d.plankL ?? 1.2, 0.1, 3, 0.01, 'Plank or block length (framed panels: the panel).', 'm'),
    lmin: N(d.lmin ?? 1.4, 0.3, 3, 0.05, 'Shortest board (random lengths).', 'm'), lmax: N(d.lmax ?? 2.6, 0.5, 4, 0.05, 'Longest board (random lengths).', 'm'),
    bond: N(d.bond ?? 0.333, 0, 0.5, 0.001, 'How far each row is shifted (running bond: 0.5 half, 0.333 third).'), slats: N(d.slats ?? 4, 1, 8, 1, 'Slats in a basketweave tile (1: square blocks).'),
    angle: N(d.angle ?? 90, 0, 90, 1, 'Direction of the layout (90: along the room depth of the floor quad).', '°'), rough: N(d.rough ?? 0.35, 0.1, 0.8, 0.01, 'Finish: lacquered 0.15, satin 0.3, oiled 0.4, matte 0.6.'),
    vary: N(d.vary ?? 0.22, 0, 0.5, 0.01, 'Board to board tone.'), grain: N(d.grain ?? 1, 0, 2, 0.01, 'Grain strength.'), ring: N(d.ring ?? 0.006, 0.002, 0.012, 0.0005, 'Growth ring spacing (species).', 'm'),
    figure: N(d.figure ?? 0.8, 0, 1.5, 0.01, 'Figure: how much the rings wander (flat-sawn high, rift low).'), wash: N(d.wash ?? 0, 0, 1, 0.01, 'White wash: limed pigment in the grain.'),
    distress: N(d.distress ?? 0, 0, 1, 0.01, 'Wear: worn paths, dents and scratches.'), endgrain: N(d.endgrain ?? 0, 0, 1, 1, 'End grain: blocks cut across the tree, the rings as arcs.') };
}
function woodFloor(K, P) {
  const { vec2, vec3, float, mix, smoothstep, length, clamp } = K.T;
  const A = K.parquet({ w: P.plankW, l: P.plankL, layout: P.layout, lmin: P.lmin, lmax: P.lmax, bond: P.bond, n: P.slats }, K.rot(K.uv, P.angle)).toVar('floorLay');
  const id = A.w, ctr = vec2(K.hash(id, 3.1).mul(0.4).sub(0.2), K.hash(id, 4.7).mul(0.1).add(0.12).negate());
  const local = mix(A.xy, vec2(A.x.mul(0.04), length(A.xy.sub(ctr))), P.endgrain);
  const o = boards(K, P, { layout: { local, size: vec2(P.plankL, P.plankW), d: A.z, id }, base: P.tone, rough: P.rough, ring: P.ring, figure: P.figure, rift: 0.15, late: float(1).sub(P.grain.mul(0.3)), vary: P.vary, hue: 0.7, streak: P.grain.mul(0.3), farFigure: 2, lines: P.grain.mul(0.22).mul(float(1).sub(P.endgrain)), pore: 0.22, bevel: 0.0025, roughVary: 0.1, joint: 0.0007, gap: 0.0015 });
  const wash = P.wash.mul(o.field).mul(0.6), worn = smoothstep(0.5, 0.8, K.u01(K.fbm(vec3(K.uv.mul(0.45), 7.0), 3))).mul(P.distress).toVar('floorWorn');
  const dent = smoothstep(0.82, 0.95, K.u01(K.n3(vec3(K.uv.mul(38), 3.0)))).mul(P.distress).mul(K.vis(0.01)), scr = smoothstep(0.93, 0.99, K.u01(K.n3(vec3(K.uv.x.mul(4), K.uv.y.mul(160), id.mul(17))))).mul(P.distress).mul(K.vis(0.006));
  const c = mix(o.c, vec3(0.74, 0.72, 0.67), wash).mul(float(1).add(worn.mul(0.18)).sub(dent.mul(0.25)).add(scr.mul(0.2)));
  return { ...o, c, r: clamp(o.r.add(worn.mul(0.2)).add(scr.mul(0.1)).add(P.wash.mul(0.08)), 0.05, 1), h: o.h.sub(dent.mul(0.0006)).sub(scr.mul(0.0002)) };
}
const FLOOR = (name, desc, words, synonyms, d) => ({ name, cat: 'timber', floor: true, desc, words: [...words, 'wood floor', 'parquet', 'floors'], synonyms, paint: false, trace: { albedo: d.wash ? 0.9 : 0.84, rough: d.rough }, knobs: floorKnobs(d), build: woodFloor });
function slabStone(K, P, o) { // stone in slabs with joints; `vein` gives the figure inside a slab (book-matched if bm > 0.5)
  const { vec2, vec3, float, mix, abs, fract, clamp, step } = K.T;
  const g = K.grid(o.w, o.h, o.bond ?? 0, 0), field = K.field(g.d, o.joint ?? 0.0015);
  const lx = g.local.x, mirrored = fract(g.col.mul(0.5)).greaterThan(0.25).select(g.size.x.sub(lx), lx);
  const p = vec2(mix(lx.add(g.col.mul(g.size.x).mul(o.cont ?? 1)), mirrored, step(0.5, K.F(o.bm ?? 0))), g.local.y.add(g.row.mul(g.size.y)));
  const f = o.figure(p, g);
  return { c: mix(f.c.mul(0.55), f.c, field), r: clamp(mix(K.F(0.8), f.r, field), 0.02, 1), m: 0, h: mix(K.F(-0.0015), f.h ?? K.F(0), field).mul(K.vis(0.02)), g, field };
}
const marble = (K, P, base, vein, vein2, rough, scale, ang, warp, width, seed = 0) => (p) => {
  const { mix, float } = K.T; const v = K.veins(p, scale, ang, warp, width, seed);
  let c = base.mul(v.cloud.mul(0.1).add(0.94)); c = mix(c, mix(base, vein, 0.3), v.halo.mul(0.12)); c = mix(c, vein2, v.fine.mul(0.55)); c = mix(c, vein, v.main.mul(0.8)); c = mix(c, c.mul(0.985), v.cloud.mul(0.4));
  return { c, r: K.F(rough).add(v.main.mul(0.04)), h: v.main.mul(-0.00015) };
};

// ---------- the catalog ----------
export const CATALOG = {
  // ===== concrete and cement =====
  'concrete-board-formed': { name: 'Board-formed concrete', cat: 'concrete', desc: 'In-situ concrete cast against rough sawn boards: the grain and the board edges printed into the surface, tie holes on a grid, pour lines, a few air pockets.', words: ['board-marked concrete', 'brutalist', 'cast in place', 'timber formwork'], synonyms: ['beton brut', 'board-form'], paint: true,
    knobs: { boardH: N(0.12, 0.06, 0.3, 0.005, 'Board width (course height).', 'm'), tone: C('#a9a59d', 'Concrete colour.'), tieGrid: N(0.6, 0.3, 1.5, 0.05, 'Tie hole spacing.', 'm'), relief: N(1, 0, 3, 0.05, 'Board print depth.') },
    build(K, P) { const { vec2, vec3, float, mix, smoothstep, step, length, fract, abs, clamp } = K.T;
      const g = K.grid(1.6, P.boardH, 0.37, 0.4), id = K.hash3(g.col, g.row), field = K.field(g.d, 0.0008);
      const grain = K.n3(vec3(g.local.x.mul(1.8), g.local.y.mul(60).add(id.x.mul(30)), id.y.mul(9))), knots = smoothstep(0.82, 0.95, K.u01(K.n3(vec3(K.uv.mul(3.5), 7.0))));
      const step2 = id.z.sub(0.5).mul(0.003), pour = K.u01(K.fbm(vec3(K.uv.x.mul(0.15), K.uv.y.mul(1.8), 4.0), 3)), cloud = K.u01(K.fbm(vec3(K.uv.mul(0.9), 2.0), 5));
      const tu = fract(K.uv.x.div(P.tieGrid).add(0.5)).sub(0.5).mul(P.tieGrid), tv = fract(K.uv.y.div(P.tieGrid).add(0.25)).sub(0.5).mul(P.tieGrid), tie = smoothstep(0.009, 0.016, length(vec2(tu, tv)));
      const pits = K.chips(K.uv, 0.008, 0.14, 2).chip.mul(smoothstep(0.55, 0.85, K.u01(K.n3(vec3(K.uv.mul(0.7), 9.0))))).mul(0.7);
      const c = P.tone.mul(cloud.mul(0.16).add(0.9)).mul(pour.mul(0.1).add(0.95)).mul(grain.mul(0.11).add(1)).mul(id.x.sub(0.5).mul(0.13).add(1)).mul(mix(0.55, 1, tie)).mul(float(1).sub(pits.mul(0.35))).mul(mix(0.96, 1, field));
      const h = grain.mul(0.0007).add(step2).add(knots.mul(0.0006)).sub(float(1).sub(field).mul(0.0012)).sub(float(1).sub(tie).mul(0.02)).sub(pits.mul(0.002)).mul(P.relief);
      return { c, r: clamp(float(0.84).add(grain.mul(0.05)).sub(cloud.mul(0.05)), 0.4, 1), m: 0, h }; } },
  'concrete-fair-faced': { name: 'Fair-faced concrete, panel formwork', cat: 'concrete', desc: 'Smooth architectural concrete from film-faced panels: soft cloudy tone, crisp panel joints, cone tie holes in rows, satin sheen.', words: ['smooth concrete', 'architectural concrete', 'tie holes', 'panel concrete'], synonyms: ['fair-faced', 'exposed concrete'], paint: true,
    knobs: { panelW: N(1.8, 0.6, 3.6, 0.05, 'Panel width.', 'm'), panelH: N(0.9, 0.45, 2.4, 0.05, 'Panel height.', 'm'), tone: C('#b8b5ae', 'Concrete colour.'), holes: N(1, 0, 1, 1, 'Tie holes on or off.') },
    build(K, P) { const { vec2, vec3, float, mix, smoothstep, length, fract, clamp } = K.T;
      const g = K.grid(P.panelW, P.panelH, 0, 0), id = K.hash3(g.col, g.row), field = K.field(g.d, 0.0015);
      const hu = fract(g.local.x.div(g.size.x).mul(3)).sub(0.5).mul(g.size.x.div(3)), hv = fract(g.local.y.div(g.size.y).mul(2)).sub(0.5).mul(g.size.y.div(2)), r = length(vec2(hu, hv));
      const cone = mix(float(1), smoothstep(0.008, 0.022, r), P.holes), ring = smoothstep(0.022, 0.03, r).oneMinus().mul(P.holes).mul(0.06);
      const cloud = K.u01(K.fbm(vec3(K.uv.mul(0.7), id.x.mul(3)), 5)), fine = K.u01(K.n3(vec3(K.uv.mul(70), 1.0))), pores = K.chips(K.uv, 0.006, 0.12, 5).chip;
      const c = P.tone.mul(cloud.mul(0.14).add(0.92)).mul(id.y.sub(0.5).mul(0.05).add(1)).mul(mix(0.82, 1, field)).mul(mix(0.5, 1, cone)).mul(float(1).sub(ring)).mul(float(1).sub(pores.mul(0.25)));
      return { c, r: clamp(float(0.55).add(cloud.mul(0.15)).add(fine.mul(0.05)).add(pores.mul(0.3)), 0.3, 1), m: 0, h: float(1).sub(field).mul(-0.004).sub(float(1).sub(cone).mul(0.022)).sub(pores.mul(0.0012)).add(fine.mul(0.0001)) }; } },
  'concrete-polished': { name: 'Polished concrete', cat: 'concrete', desc: 'Ground and polished floor slab: fine aggregate exposed in a cloudy grey matrix, glossy, a few saw-cut joints.', words: ['polished concrete floor', 'ground concrete', 'industrial floor'], synonyms: ['burnished concrete'], paint: true,
    knobs: { tone: C('#9e9a93', 'Matrix colour.'), aggregate: N(0.35, 0, 1, 0.01, 'How much aggregate shows.'), joint: N(4, 1, 10, 0.1, 'Saw-cut joint spacing.', 'm') },
    build(K, P) { const { vec3, float, mix, clamp } = K.T; const g = K.grid(P.joint, P.joint, 0), field = K.field(g.d, 0.002);
      const a = K.chips(K.uv, 0.012, P.aggregate.mul(0.5), 1), b = K.chips(K.uv, 0.004, P.aggregate.mul(0.45), 4), cloud = K.u01(K.fbm(vec3(K.uv.mul(0.5), 8.0), 5));
      let c = P.tone.mul(cloud.mul(0.22).add(0.86)); c = mix(c, vec3(0.42, 0.4, 0.37).mul(K.hash(a.id, 1).mul(0.6).add(0.6)), a.chip.mul(0.7)); c = mix(c, vec3(0.55, 0.53, 0.5), b.chip.mul(0.5));
      return { c: mix(c.mul(0.6), c, field), r: clamp(float(0.18).add(cloud.mul(0.12)), 0.05, 1), m: 0, h: float(1).sub(field).mul(-0.003).add(a.chip.mul(0.0002)) }; } },
  'microcement': { name: 'Microcement', cat: 'concrete', desc: 'Seamless trowelled microcement for walls, floors and wet rooms: overlapping trowel arcs, burnished highlights, soft cloud.', words: ['microcement', 'seamless floor', 'wet room', 'trowelled'], synonyms: ['micro-topping', 'tadelakt-look'], paint: true,
    knobs: { tone: C('#c9c2b7', 'Colour.'), trowel: N(1, 0, 2, 0.01, 'Trowel mark strength.'), burnish: N(0.5, 0, 1, 0.01, 'Burnished sheen.') },
    build(K, P) { const { vec2, vec3, float, mix, sin, clamp, smoothstep } = K.T;
      const cell = K.grid(0.45, 0.45, 0.5, 0.6), a = K.hash(cell.col, cell.row).mul(6.28), dir = vec2(K.T.cos(a), sin(a));
      const arc = K.u01(sin(K.T.dot(K.uv, dir).mul(28).add(K.n3(vec3(K.uv.mul(3), 1.0)).mul(4)))), blend = smoothstep(0, 0.12, cell.d);
      const cloud = K.u01(K.fbm(vec3(K.uv.mul(0.8), 2.0), 5)), str = arc.mul(blend).mul(P.trowel).mul(K.vis(0.03));
      return { c: P.tone.mul(cloud.mul(0.16).add(0.9)).mul(str.mul(0.05).add(0.975)), r: clamp(float(0.6).sub(P.burnish.mul(0.35)).add(str.mul(0.15)).add(cloud.mul(0.1)), 0.1, 1), m: 0, h: str.mul(0.00025).add(cloud.mul(0.0002)) }; } },
  'terrazzo': { name: 'Terrazzo', cat: 'concrete', desc: 'Venetian terrazzo: marble chips of three sizes in a pale cement matrix, ground flat and honed.', words: ['terrazzo', 'chips', 'venetian floor'], synonyms: ['seminato'], paint: false,
    knobs: { matrix: C('#dedad2', 'Matrix colour.'), chipA: C('#9e8f80', 'Chip colour 1.'), chipB: C('#5f6466', 'Chip colour 2.'), chipC: C('#c9b7a2', 'Chip colour 3.'), chipSize: N(0.02, 0.004, 0.08, 0.001, 'Largest chip size.', 'm'), density: N(0.45, 0.1, 0.8, 0.01, 'Chip density.') },
    build(K, P) { const { vec3, float, mix } = K.T;
      const a = K.chips(K.uv, P.chipSize, P.density.mul(0.48), 1), b = K.chips(K.uv, P.chipSize.mul(0.45), P.density.mul(0.45), 2), c3 = K.chips(K.uv, P.chipSize.mul(0.18), P.density.mul(0.4), 3);
      const pick = id => mix(mix(P.chipA, P.chipB, K.T.step(0.5, id)), P.chipC, K.T.step(0.8, id)).mul(K.hash(id, 7).mul(0.3).add(0.85));
      let c = P.matrix.mul(K.u01(K.n3(vec3(K.uv.mul(20), 1.0))).mul(0.05).add(0.97)); c = mix(c, pick(c3.id), c3.chip); c = mix(c, pick(b.id), b.chip); c = mix(c, pick(a.id), a.chip);
      return { c, r: float(0.32).add(a.chip.mul(0.05)), m: 0, h: a.chip.add(b.chip).mul(0.00008) }; } },
  'concrete-exposed-aggregate': { name: 'Exposed aggregate concrete', cat: 'concrete', desc: 'Washed concrete for terraces and paths: rounded pebbles standing proud of a recessed sandy matrix.', words: ['washed concrete', 'pebble concrete', 'exposed aggregate'], synonyms: ['beton lave'], paint: false,
    knobs: { matrix: C('#a99f90', 'Matrix colour.'), pebble: N(0.012, 0.004, 0.04, 0.001, 'Pebble size.', 'm') },
    build(K, P) { const { vec3, float, mix } = K.T; const a = K.chips(K.uv, P.pebble, 0.42, 6), b = K.chips(K.uv, P.pebble.mul(0.5), 0.35, 7);
      const pc = vec3(0.45, 0.4, 0.34).mul(K.hash(a.id, 3).mul(0.7).add(0.55)), pc2 = vec3(0.5, 0.47, 0.42).mul(K.hash(b.id, 5).mul(0.6).add(0.6));
      let c = P.matrix.mul(K.u01(K.n3(vec3(K.uv.mul(90), 1.0))).mul(0.15).add(0.85)); c = mix(c, pc2, b.chip); c = mix(c, pc, a.chip);
      return { c, r: mix(K.F(0.95), K.F(0.55), a.chip), m: 0, h: a.chip.mul(0.004).add(b.chip.mul(0.002)).sub(0.002) }; } },
  'concrete-precast-white': { name: 'Precast white concrete (UHPC panels)', cat: 'concrete', desc: 'Factory-cast white cement panels: smooth, very fine pinholes, sharp joints, slightly warm white.', words: ['white concrete', 'GRC', 'UHPC', 'precast panels'], synonyms: ['white cement'], paint: true,
    knobs: { panelW: N(2.4, 0.6, 4, 0.05, 'Panel width.', 'm'), panelH: N(1.2, 0.4, 3.6, 0.05, 'Panel height.', 'm'), tone: C('#dcd9d2', 'Colour.') },
    build(K, P) { const { vec3, float, mix } = K.T; const g = K.grid(P.panelW, P.panelH, 0, 0), field = K.field(g.d, 0.004), pin = K.chips(K.uv, 0.003, 0.1, 9).chip, id = K.hash(g.col, g.row);
      return { c: P.tone.mul(K.u01(K.fbm(vec3(K.uv.mul(0.6), id.mul(9)), 4)).mul(0.06).add(0.97)).mul(float(1).sub(pin.mul(0.25))).mul(mix(0.6, 1, field)), r: float(0.5).add(pin.mul(0.3)), m: 0, h: float(1).sub(field).mul(-0.008).sub(pin.mul(0.0006)) }; } },
  'concrete-bush-hammered': { name: 'Bush-hammered concrete', cat: 'concrete', desc: 'Concrete tooled to a rough, pitted face that shows the aggregate; matte and stony, with smooth margins at the edges.', words: ['bush hammered', 'tooled concrete', 'rough concrete'], synonyms: ['bouchardé'], paint: true,
    knobs: { tone: C('#aca79e', 'Colour.'), rough: N(1, 0, 2, 0.01, 'Pitting depth.') },
    build(K, P) { const { vec3, float, mix } = K.T; const pit = K.u01(K.n3(vec3(K.uv.mul(140), 1.0))), pit2 = K.chips(K.uv, 0.006, 0.3, 3), agg = K.chips(K.uv, 0.01, 0.25, 4);
      return { c: mix(P.tone.mul(pit.mul(0.18).add(0.86)), vec3(0.36, 0.34, 0.31).mul(K.hash(agg.id, 2).mul(0.6).add(0.7)), agg.chip.mul(0.6)), r: K.F(0.93), m: 0, h: pit.mul(0.0012).sub(pit2.chip.mul(0.0015)).mul(P.rough).mul(K.vis(0.005)) }; } },
  // ===== render and plaster =====
  'render-white-silicone': { name: 'White silicone render', cat: 'render', desc: 'Fine-grained exterior render (1 mm grain) in a soft warm white: the faintest float marks, rain-resistant matte.', words: ['white render', 'stucco', 'smooth render', 'white walls'], synonyms: ['rendered wall', 'silicone render'], paint: true,
    knobs: { tone: C('#e3e0d9', 'Colour.'), grain: N(1, 0, 3, 0.01, 'Grain strength.') },
    build(K, P) { const { vec3, float } = K.T; const g = K.u01(K.n3(vec3(K.uv.mul(220), 1.0))), float2 = K.fbm(vec3(K.uv.mul(1.4), 2.0), 4), big = K.u01(K.fbm(vec3(K.uv.mul(0.15), 5.0), 3));
      return { c: P.tone.mul(big.mul(0.05).add(0.975)).mul(float2.mul(0.015).add(1)).mul(g.mul(0.03).add(0.985)), r: float(0.88).add(g.mul(0.06)), m: 0, h: g.mul(0.0004).mul(P.grain).mul(K.vis(0.002)).add(float2.mul(0.0008)) }; } },
  'render-lime': { name: 'Lime render, hand-floated', cat: 'render', desc: 'Breathable lime render with a hand-floated, slightly undulating surface and a soft chalky tone variation.', words: ['lime render', 'Mediterranean wall', 'whitewash', 'chalky'], synonyms: ['lime plaster', 'calce'], paint: true,
    knobs: { tone: C('#ddd5c6', 'Colour.'), undulate: N(1, 0, 3, 0.01, 'Hand-floated undulation.') },
    build(K, P) { const { vec3, float } = K.T; const u = K.fbm(vec3(K.uv.mul(0.9), 3.0), 4), chalk = K.u01(K.fbm(vec3(K.uv.mul(3.2), 6.0), 4)), g = K.u01(K.n3(vec3(K.uv.mul(160), 2.0)));
      return { c: P.tone.mul(chalk.mul(0.1).add(0.95)).mul(u.mul(0.03).add(1)), r: float(0.9).add(g.mul(0.05)), m: 0, h: u.mul(0.003).mul(P.undulate).add(g.mul(0.0003)) }; } },
  'plaster-venetian': { name: 'Venetian plaster', cat: 'render', desc: 'Polished lime plaster: layered, marbled depth with burnished trowel highlights, silky to the touch.', words: ['venetian plaster', 'polished plaster', 'stucco veneziano', 'marmorino'], synonyms: ['marmorino'], paint: true,
    knobs: { tone: C('#e2dcd2', 'Colour.'), depth: N(1, 0, 2, 0.01, 'Marbled depth.'), polish: N(0.6, 0, 1, 0.01, 'Polish.') },
    build(K, P) { const { vec3, float, mix, abs, sin } = K.T; const s = K.fbm(vec3(K.uv.mul(1.6), 1.0), 5), t = abs(sin(K.uv.x.mul(6).add(s.mul(9)))), m = K.u01(K.fbm(vec3(K.uv.mul(4), 3.0), 4));
      return { c: P.tone.mul(mix(0.92, 1.04, m.mul(P.depth))).mul(t.mul(0.03).mul(P.depth).add(0.985)), r: float(0.55).sub(P.polish.mul(0.4)).add(t.mul(0.12)), m: 0, h: s.mul(0.0004) }; } },
  'plaster-clay': { name: 'Clay plaster', cat: 'render', desc: 'Natural earth plaster with straw and sand: warm, matte, fibrous flecks and gentle trowel waves.', words: ['clay plaster', 'earth plaster', 'warm wall', 'natural plaster'], synonyms: ['loam plaster'], paint: true,
    knobs: { tone: C('#b79c82', 'Earth colour.'), fibre: N(0.6, 0, 1, 0.01, 'Straw fibres.') },
    build(K, P) { const { vec2, vec3, float, mix } = K.T; const f = K.chips(vec2(K.uv.x.mul(0.2), K.uv.y.mul(1.0)), 0.004, 0.08, 4).chip.mul(P.fibre), sand = K.u01(K.n3(vec3(K.uv.mul(240), 3.0))), w = K.fbm(vec3(K.uv.mul(1.2), 2.0), 4);
      return { c: mix(P.tone.mul(sand.mul(0.14).add(0.93)).mul(w.mul(0.05).add(1)), vec3(0.62, 0.52, 0.32), f.mul(0.6)), r: K.F(0.95), m: 0, h: w.mul(0.0015).add(sand.mul(0.0004)).add(f.mul(0.0003)) }; } },
  'paint-matte': { name: 'Matte interior paint', cat: 'render', desc: 'Dead-flat mineral paint on skimmed plaster: even colour, the faintest roller stipple.', words: ['painted wall', 'matte paint', 'white wall', 'mineral paint'], synonyms: ['emulsion'], paint: true,
    knobs: { tone: C('#e4e1da', 'Colour (white is about 0.8 albedo).') },
    build(K, P) { const { vec3, float } = K.T; const s = K.u01(K.n3(vec3(K.uv.mul(300), 1.0))), w = K.u01(K.fbm(vec3(K.uv.mul(0.5), 2.0), 3));
      return { c: P.tone.mul(w.mul(0.02).add(0.99)), r: float(0.9).add(s.mul(0.04)), m: 0, h: s.mul(0.00012).mul(K.vis(0.002)) }; } },
  // ===== stone =====
  'stone-travertine': { name: 'Travertine, honed', cat: 'stone', desc: 'Vein-cut Roman travertine: warm beige bands with elongated voids, filled and honed; laid in large slabs.', words: ['travertine', 'honed travertine', 'warm stone', 'Roman stone'], synonyms: ['travertino'], paint: false,
    knobs: { tone: C('#d3c4a8', 'Base colour.'), band: C('#b4a07e', 'Band colour.'), slabW: N(1.2, 0.3, 3, 0.05, 'Slab length.', 'm'), slabH: N(0.6, 0.3, 1.5, 0.05, 'Slab width.', 'm'), voids: N(0.3, 0, 1, 0.01, 'Open voids.') },
    build(K, P) { const { vec2, vec3, float, mix, sin, abs, smoothstep } = K.T;
      return slabStone(K, P, { w: P.slabW, h: P.slabH, bond: 0.5, joint: 0.0012, figure: p => {
        const wv = K.fbm(vec3(p.x.mul(0.35), p.y.mul(2), 1.0), 4), b = K.u01(sin(p.y.mul(17).add(wv.mul(3.2)))), b2 = K.u01(K.fbm(vec3(p.x.mul(0.25), p.y.mul(14), 3.0), 4)), st = float(1).sub(smoothstep(0, 0.1, abs(sin(p.y.mul(160).add(wv.mul(2)))))).mul(0.07).mul(K.vis(0.006));
        const v = K.chips(vec2(p.x.mul(0.22), p.y.mul(1.8)), 0.012, P.voids.mul(0.32), 2).chip;
        return { c: mix(P.tone, P.band, b.mul(0.35).add(b2.mul(0.45))).mul(float(1).sub(st)).mul(float(1).sub(v.mul(0.32))), r: float(0.45).add(v.mul(0.4)), h: v.mul(-0.002).sub(st.mul(0.0003)) }; } }); } },
  'stone-limestone': { name: 'Limestone, honed', cat: 'stone', desc: 'Pale French limestone: creamy, very fine fossil speckle and soft cloud, honed matte; for cladding, floors and trims.', words: ['limestone', 'cream stone', 'French stone', 'honed'], synonyms: ['pierre calcaire'], paint: false,
    knobs: { tone: C('#dbd1be', 'Colour.'), slabW: N(0.9, 0.3, 3, 0.05, 'Slab length.', 'm'), slabH: N(0.45, 0.2, 1.5, 0.05, 'Slab height.', 'm'), fossils: N(0.5, 0, 1, 0.01, 'Fossil speckle.') },
    build(K, P) { const { vec3, float, mix } = K.T; return slabStone(K, P, { w: P.slabW, h: P.slabH, bond: 0.5, joint: 0.0015, figure: (p, g) => {
      const s = K.chips(p, 0.003, P.fossils.mul(0.22), 4).chip, cl = K.u01(K.fbm(vec3(p.mul(0.9), g.id.mul(6)), 5));
      return { c: P.tone.mul(cl.mul(0.13).add(0.93)).mul(K.hash(g.col, g.row).mul(0.08).add(0.96)).mul(float(1).sub(s.mul(0.24))), r: float(0.7).add(cl.mul(0.1)), h: s.mul(-0.0002) }; } }); } },
  'marble-calacatta': { name: 'Calacatta marble, book-matched', cat: 'stone', desc: 'White marble with bold grey and gold veins, book-matched across slab joints; honed or polished.', words: ['calacatta', 'white marble', 'bold veins', 'book-matched', 'luxury marble'], synonyms: ['bold-veined white marble'], paint: false,
    knobs: { veinScale: N(0.42, 0.15, 3, 0.01, 'Vein scale.', 'm'), veinAngle: N(35, -90, 90, 1, 'Vein direction.', '°'), bookMatch: N(0, 0, 1, 1, 'Book-match slabs.'), polish: N(0.6, 0, 1, 0.01, 'Polish (0 honed, 1 polished).'), slabW: N(1.6, 0.5, 3.2, 0.05, 'Slab width.', 'm'), slabH: N(3.0, 0.5, 3.2, 0.05, 'Slab height.', 'm') },
    build(K, P) { const { vec3, float } = K.T; const o = slabStone(K, P, { w: P.slabW, h: P.slabH, bm: P.bookMatch, joint: 0.0008, figure: marble(K, P, vec3(0.8, 0.78, 0.74), vec3(0.4, 0.38, 0.35), vec3(0.64, 0.55, 0.4), 0.2, P.veinScale, P.veinAngle, 0.55, 0.022, 1) });
      return { ...o, r: o.r.add(float(1).sub(P.polish).mul(0.35)).sub(P.polish.mul(0.12)) }; } },
  'marble-statuario': { name: 'Statuario / Carrara marble', cat: 'stone', desc: 'Cool white marble with fine soft grey veining; honed for floors, polished for vanities.', words: ['carrara', 'statuario', 'white marble', 'grey veins'], synonyms: ['bianco carrara'], paint: false,
    knobs: { veinScale: N(0.35, 0.1, 2, 0.01, 'Vein scale.', 'm'), veinAngle: N(20, -90, 90, 1, 'Vein direction.', '°'), polish: N(0.4, 0, 1, 0.01, 'Polish.'), slabW: N(1.2, 0.3, 3.2, 0.05, 'Slab width.', 'm'), slabH: N(0.6, 0.3, 3.2, 0.05, 'Slab height.', 'm') },
    build(K, P) { const { vec3, float } = K.T; const o = slabStone(K, P, { w: P.slabW, h: P.slabH, joint: 0.0012, figure: marble(K, P, vec3(0.77, 0.77, 0.76), vec3(0.5, 0.51, 0.53), vec3(0.62, 0.63, 0.65), 0.25, P.veinScale, P.veinAngle, 0.65, 0.03, 2) });
      return { ...o, r: o.r.add(float(1).sub(P.polish).mul(0.3)).sub(P.polish.mul(0.15)) }; } },
  'marble-nero': { name: 'Nero Marquina marble', cat: 'stone', desc: 'Deep black marble with crisp white veins; polished, for islands, vanities and fireplace surrounds.', words: ['black marble', 'nero marquina', 'dramatic', 'white veins'], synonyms: ['black and white marble'], paint: false,
    knobs: { veinScale: N(0.5, 0.1, 2, 0.01, 'Vein scale.', 'm'), veinAngle: N(-25, -90, 90, 1, 'Vein direction.', '°'), slabW: N(1.4, 0.3, 3.2, 0.05, 'Slab width.', 'm'), slabH: N(2.4, 0.3, 3.2, 0.05, 'Slab height.', 'm') },
    build(K, P) { const { vec3 } = K.T; return slabStone(K, P, { w: P.slabW, h: P.slabH, bm: 0, joint: 0.0008, figure: marble(K, P, vec3(0.03, 0.03, 0.032), vec3(0.3, 0.29, 0.28), vec3(0.09, 0.09, 0.09), 0.08, P.veinScale, P.veinAngle, 0.6, 0.011, 3) }); } },
  'stone-granite': { name: 'Granite, leathered', cat: 'stone', desc: 'Dark speckled granite with a leathered (brushed, softly undulating) finish: black, grey and white grains.', words: ['granite', 'dark stone', 'leathered', 'speckled'], synonyms: ['nero assoluto'], paint: false,
    knobs: { tone: C('#3a3939', 'Base colour.'), finish: N(0.5, 0, 1, 0.01, '0 flamed, 0.5 leathered, 1 polished.') },
    build(K, P) { const { vec3, float, mix } = K.T; const a = K.chips(K.uv, 0.004, 0.42, 1), b = K.chips(K.uv, 0.0025, 0.35, 2), u = K.fbm(vec3(K.uv.mul(5), 1.0), 3);
      let c = P.tone.mul(0.8); c = mix(c, vec3(0.45, 0.44, 0.43), b.chip.mul(0.7)); c = mix(c, vec3(0.04, 0.04, 0.04), a.chip.mul(0.8));
      return { c, r: mix(K.F(0.85), K.F(0.12), P.finish).add(u.mul(0.06)), m: 0, h: u.mul(0.0008).mul(float(1).sub(P.finish)) }; } },
  'stone-basalt': { name: 'Basalt, honed', cat: 'stone', desc: 'Volcanic basalt: near-uniform charcoal with tiny pores and the faintest lighter flecks.', words: ['basalt', 'charcoal stone', 'volcanic', 'dark paving'], synonyms: ['lava stone'], paint: false,
    knobs: { tone: C('#3b3b3c', 'Colour.'), slabW: N(0.8, 0.3, 2, 0.05, 'Slab length.', 'm'), slabH: N(0.4, 0.2, 1, 0.05, 'Slab width.', 'm') },
    build(K, P) { const { vec3, float } = K.T; return slabStone(K, P, { w: P.slabW, h: P.slabH, bond: 0.5, joint: 0.002, figure: (p, g) => { const pores = K.chips(p, 0.002, 0.2, 7).chip, cl = K.u01(K.fbm(vec3(p.mul(2), g.id.mul(4)), 4));
      return { c: P.tone.mul(cl.mul(0.12).add(0.92)).mul(float(1).sub(pores.mul(0.3))), r: float(0.6).add(pores.mul(0.3)), h: pores.mul(-0.0005) }; } }); } },
  'stone-slate': { name: 'Slate, riven', cat: 'stone', desc: 'Split slate with its natural riven, layered face: blue-grey with green and rust tints.', words: ['slate', 'riven slate', 'cleft stone'], synonyms: ['natural slate'], paint: false,
    knobs: { tone: C('#4b5054', 'Colour.'), slabW: N(0.6, 0.2, 1.5, 0.05, 'Slab length.', 'm'), slabH: N(0.4, 0.2, 1, 0.05, 'Slab width.', 'm') },
    build(K, P) { const { vec3, float, mix, smoothstep } = K.T; return slabStone(K, P, { w: P.slabW, h: P.slabH, bond: 0.5, joint: 0.003, figure: (p, g) => {
      const layers = K.fbm(vec3(p.x.mul(1.5), p.y.mul(6), g.id.mul(9)), 5), terr = smoothstep(0.1, 0.9, K.u01(layers)), tint = K.u01(K.fbm(vec3(p.mul(0.8), 4.0), 3));
      return { c: mix(P.tone, mix(vec3(0.24, 0.27, 0.24), vec3(0.32, 0.22, 0.15), tint), 0.25).mul(terr.mul(0.25).add(0.85)), r: float(0.7).sub(terr.mul(0.2)), h: terr.mul(0.004) }; } }); } },
  'stone-quartzite': { name: 'Quartzite, warm white', cat: 'stone', desc: 'Hard crystalline quartzite: warm white with soft taupe veins and a sparkle of quartz grains; polished.', words: ['quartzite', 'warm white stone', 'crystalline', 'worktop'], synonyms: ['warm quartzite'], paint: false,
    knobs: { veinScale: N(0.8, 0.2, 3, 0.01, 'Vein scale.', 'm'), veinAngle: N(10, -90, 90, 1, 'Vein direction.', '°') },
    build(K, P) { const { vec3, float } = K.T; const sp = K.chips(K.uv, 0.0015, 0.12, 8).chip, o = slabStone(K, P, { w: 3.0, h: 1.6, joint: 0.0008, figure: marble(K, P, vec3(0.72, 0.66, 0.57), vec3(0.5, 0.42, 0.33), vec3(0.62, 0.55, 0.45), 0.15, P.veinScale, P.veinAngle, 0.7, 0.09, 4) });
      return { ...o, r: o.r.sub(sp.mul(0.1)) }; } },
  'stone-onyx': { name: 'Onyx, backlit', cat: 'stone', desc: 'Translucent honey onyx with swirling bands; can be lit from behind (glow knob) for bars and feature walls.', words: ['onyx', 'backlit stone', 'translucent', 'feature wall'], synonyms: ['honey onyx'], paint: false,
    knobs: { glow: N(0, 0, 3, 0.01, 'Backlight brightness.'), tone: C('#e3c896', 'Colour.') },
    build(K, P) { const { vec3, float, mix, abs, sin } = K.T; const s = K.fbm(vec3(K.uv.mul(0.9), 2.0), 5), b = K.u01(sin(K.uv.x.mul(9).add(K.uv.y.mul(3)).add(s.mul(10)))), b2 = abs(sin(K.uv.y.mul(30).add(s.mul(22))));
      const c = mix(P.tone, P.tone.mul(vec3(0.75, 0.55, 0.3)), b.mul(0.6)).mul(b2.mul(0.1).add(0.92));
      return { c, r: K.F(0.08), m: 0, h: null, e: c.mul(P.glow).mul(b.mul(0.5).add(0.5)) }; } },
  'stone-sandstone': { name: 'Sandstone', cat: 'stone', desc: 'Fine-grained sandstone in sawn blocks: sandy texture with faint cross-bedding lines in warm ochre.', words: ['sandstone', 'ochre stone', 'warm cladding'], synonyms: ['grès'], paint: false,
    knobs: { tone: C('#c8af8a', 'Colour.') },
    build(K, P) { const { vec3, float, sin } = K.T; const o = masonry(K, P, { w: 0.6, h: 0.3, joint: 0.004, bond: 0.5, base: P.tone, mortar: vec3(0.55, 0.5, 0.42), rough: 0.9, tilt: 0.004, vary: 0.12, faceFreq: 4, faceH: 0.002,
      unitColor: (g, id, face) => P.tone.mul(id.x.sub(0.5).mul(0.15).add(1)).mul(K.u01(sin(g.local.y.mul(90).add(g.local.x.mul(12)).add(face.mul(3)))).mul(0.06).add(0.96)).mul(K.u01(K.n3(vec3(K.uv.mul(200), 1.0))).mul(0.08).add(0.96)) }); return o; } },
  'stone-split-face': { name: 'Split-face stone cladding', cat: 'stone', desc: 'Ledgestone of split strips in random lengths: deep relief, every piece a different height and shade.', words: ['split face', 'ledgestone', 'stacked stone', 'rough cladding'], synonyms: ['drystone look'], paint: false,
    knobs: { tone: C('#b6a993', 'Colour.'), relief: N(1, 0, 2, 0.01, 'Relief depth.') },
    build(K, P) { const { vec3, float, mix } = K.T; const g = K.planks(0.08, 0.2, 0.6), id = K.hash3(g.id, 2.0), f = K.field(g.d, 0.003), face = K.fbm(vec3(K.uv.mul(14), id.x.mul(9)), 4);
      return { c: mix(P.tone.mul(0.35), P.tone.mul(id.x.sub(0.5).mul(0.35).add(1)).mul(face.mul(0.12).add(1)), f), r: K.F(0.9), m: 0, h: mix(K.F(-0.02), id.y.mul(0.02).add(face.mul(0.006)), f).mul(P.relief).mul(K.vis(0.05)) }; } },
  // ===== brick and ceramic =====
  'brick-glazed-white': { name: 'Glazed white brick', cat: 'brick', desc: 'Kiln-glazed white bricks with thin pale mortar: each brick a slightly different white and gloss, glaze pooled at the arrises, a few chipped corners.', words: ['white brick', 'glazed brick', 'white masonry'], synonyms: ['glazed facing brick'], paint: true,
    knobs: { tone: C('#e7e6e1', 'Glaze colour.'), mortar: C('#d4d0c7', 'Mortar colour.'), brickW: N(0.24, 0.15, 0.5, 0.005, 'Brick length (with joint).', 'm'), brickH: N(0.075, 0.04, 0.12, 0.001, 'Course height.', 'm'), joint: N(0.005, 0.002, 0.012, 0.0005, 'Half joint width.', 'm'), gloss: N(0.6, 0, 1, 0.01, 'Glaze gloss.') },
    build(K, P) { const { float } = K.T; return masonry(K, P, { w: P.brickW, h: P.brickH, joint: P.joint, base: P.tone, mortar: P.mortar, rough: float(0.5).sub(P.gloss.mul(0.42)), roughVary: 0.14, tilt: 0.012, vary: 0.05, faceTone: 0.015, faceH: 0.0003, jointDepth: 0.004, chips: 0.5 }); } },
  'brick-long-handmade': { name: 'Long handmade brick', cat: 'brick', desc: 'Long, slim hand-moulded clay bricks with deep raked joints: smoky greys and browns, creased faces, firing variation.', words: ['long brick', 'handmade brick', 'roman brick', 'raked joints'], synonyms: ['linear brick'], paint: false,
    knobs: { tone: C('#7a5a48', 'Clay colour.'), mortar: C('#8f877a', 'Mortar colour.'), brickW: N(0.5, 0.3, 0.6, 0.005, 'Brick length.', 'm'), brickH: N(0.045, 0.03, 0.07, 0.001, 'Course height.', 'm') },
    build(K, P) { const { vec3, float, mix } = K.T; return masonry(K, P, { w: P.brickW, h: P.brickH, joint: 0.005, bond: 0.33, jitter: 0.2, base: P.tone, mortar: P.mortar, rough: 0.88, tilt: 0.02, vary: 0.4, faceFreq: 20, faceH: 0.0015, jointDepth: 0.012, chips: 0.8,
      unitColor: (g, id, face) => mix(P.tone, mix(vec3(0.12, 0.11, 0.1), vec3(0.4, 0.3, 0.22), id.y), id.z.mul(0.55)).mul(face.mul(0.12).add(1)) }); } },
  'tile-zellige': { name: 'Zellige tile', cat: 'ceramic', desc: 'Hand-cut glazed terracotta squares: uneven surfaces, glaze pooled dark at the edges, every tile a different depth of colour; splashbacks and showers.', words: ['zellige', 'handmade tile', 'moroccan tile', 'glossy splashback'], synonyms: ['zellij'], paint: true,
    knobs: { tone: C('#2f6a66', 'Glaze colour.'), size: N(0.1, 0.05, 0.2, 0.005, 'Tile size.', 'm'), grout: C('#d9d4c8', 'Grout colour.') },
    build(K, P) { const { vec3, float, mix, smoothstep } = K.T; const o = masonry(K, P, { w: P.size, h: P.size, joint: 0.0012, bond: 0, base: P.tone, mortar: P.grout, rough: 0.06, roughVary: 0.1, tilt: 0.05, vary: 0.35, faceFreq: 30, faceH: 0.0008, jointDepth: 0.002, chips: 1.2,
      unitColor: (g, id, face) => { const edge = smoothstep(0.0012, 0.012, g.d); return P.tone.mul(id.x.sub(0.5).mul(0.6).add(1)).mul(mix(0.55, 1, edge)).mul(face.mul(0.15).add(1)); } }); return o; } },
  'porcelain-large-format': { name: 'Large-format porcelain', cat: 'ceramic', desc: 'Thin 1.2 x 2.4 m porcelain slabs in a soft stone look: near-invisible joints, honed matte, for floors and walls.', words: ['large format tile', 'porcelain slab', 'stone look tile'], synonyms: ['gres porcellanato'], paint: true,
    knobs: { tone: C('#cdc8bf', 'Colour.'), slabW: N(1.2, 0.6, 3.2, 0.05, 'Slab width.', 'm'), slabH: N(2.4, 0.6, 3.2, 0.05, 'Slab length.', 'm') },
    build(K, P) { const { vec3, float } = K.T; return slabStone(K, P, { w: P.slabW, h: P.slabH, joint: 0.0012, cont: 0, figure: (p, g) => { const cl = K.u01(K.fbm(vec3(p.mul(0.7), g.id.mul(3)), 5)), sp = K.chips(p, 0.002, 0.1, 3).chip;
      return { c: P.tone.mul(cl.mul(0.08).add(0.96)).mul(float(1).sub(sp.mul(0.08))), r: float(0.45).add(cl.mul(0.1)) }; } }); } },
  'tile-terracotta': { name: 'Terracotta tile', cat: 'ceramic', desc: 'Handmade fired-clay floor tiles: orange to rose to buff, waxed, softly worn, wide lime joints.', words: ['terracotta', 'cotto', 'clay floor', 'Mediterranean floor'], synonyms: ['tomette'], paint: false,
    knobs: { tone: C('#b3653f', 'Clay colour.'), size: N(0.3, 0.1, 0.5, 0.01, 'Tile size.', 'm') },
    build(K, P) { const { vec3, float, mix } = K.T; return masonry(K, P, { w: P.size, h: P.size, joint: 0.004, bond: 0, base: P.tone, mortar: vec3(0.55, 0.5, 0.42), rough: 0.55, tilt: 0.008, vary: 0.25, faceFreq: 6, faceH: 0.001, jointDepth: 0.003,
      unitColor: (g, id, face) => mix(P.tone, vec3(0.62, 0.45, 0.33), id.y.mul(0.5)).mul(face.mul(0.1).add(1)) }); } },
  'mosaic-glass': { name: 'Glass mosaic (pools, showers)', cat: 'ceramic', desc: '25 mm glass mosaic in mixed tones of one colour: glossy, crisp white grout; pool basins and steam rooms.', words: ['mosaic', 'pool tile', 'glass mosaic'], synonyms: ['glass mosaic tile'], paint: true,
    knobs: { tone: C('#5aa3b6', 'Colour.'), mix: N(0.35, 0, 1, 0.01, 'Tone mix.') },
    build(K, P) { const { float } = K.T; return masonry(K, P, { w: 0.025, h: 0.025, joint: 0.001, bond: 0, base: P.tone, mortar: K.T.vec3(0.8, 0.8, 0.78), rough: 0.05, tilt: 0.02, vary: P.mix, faceTone: 0.02, faceH: 0.0002, jointDepth: 0.0015, chips: 0 }); } },
  'tile-marble-herringbone': { name: 'Marble herringbone tile', cat: 'ceramic', desc: 'Honed marble strips laid in herringbone: each strip its own piece of veining, fine grout.', words: ['herringbone tile', 'marble herringbone', 'bathroom floor'], synonyms: ['chevron marble'], paint: false,
    knobs: { stripW: N(0.075, 0.04, 0.15, 0.005, 'Strip width.', 'm') },
    build(K, P) { const { vec2, vec3, float, mix } = K.T; const g = K.herringbone(P.stripW, 4, 45), f = K.field(g.d, 0.0012), v = K.veins(vec2(g.local.x.add(g.id.mul(13)), g.local.y.add(g.id.mul(7))), 0.25, 30, 1.2, 0.03, 5);
      const c = mix(vec3(0.77, 0.76, 0.74).mul(K.hash(g.id, 2).mul(0.06).add(0.97)), vec3(0.45, 0.45, 0.46), v.main.mul(0.8));
      return { c: mix(vec3(0.62, 0.6, 0.57), c, f), r: mix(K.F(0.85), K.F(0.3), f), m: 0, h: f.sub(1).mul(0.0015) }; } },
  'tile-stacked-gloss': { name: 'Stacked gloss tile', cat: 'ceramic', desc: 'Slim handmade-look gloss tiles laid vertically stack-bonded: rippled glaze, tone shifts tile to tile.', words: ['stacked tiles', 'vertical tiles', 'gloss tile', 'finger tile'], synonyms: ['stack bond tile'], paint: true,
    knobs: { tone: C('#dcd7cc', 'Glaze colour.') },
    build(K, P) { return masonry(K, P, { w: 0.075, h: 0.3, joint: 0.0012, bond: 0, base: P.tone, mortar: K.T.vec3(0.82, 0.8, 0.76), rough: 0.08, tilt: 0.02, vary: 0.12, faceFreq: 18, faceH: 0.0005, jointDepth: 0.0015, chips: 0.2 }); } },
  'gravel-pea': { name: 'Pea gravel', cat: 'stone', desc: 'Rounded 10 mm pea gravel in warm greys and buffs, raked; garden paths and dry beds.', words: ['gravel', 'pea gravel', 'garden path'], synonyms: ['pea shingle'], paint: false,
    knobs: { tone: C('#a59c8c', 'Colour.') },
    build(K, P) { const { vec3, float, mix } = K.T; const a = K.chips(K.uv, 0.012, 0.47, 3), b = K.chips(K.uv, 0.007, 0.45, 8), pc = P.tone.mul(K.hash(a.id, 4).mul(0.6).add(0.65)), pc2 = P.tone.mul(K.hash(b.id, 6).mul(0.5).add(0.6));
      return { c: mix(mix(P.tone.mul(0.35), pc2, b.chip), pc, a.chip), r: K.F(0.8), m: 0, h: a.chip.mul(0.005).add(b.chip.mul(0.003)).mul(K.vis(0.01)) }; } },
  // ===== timber =====
  'oak-white-rift': { name: 'White oak, rift-sawn, matte oil', cat: 'timber', desc: 'Pale European white oak, rift and quarter-sawn: straight grain with silvery ray flecks, matte hard-wax oil; floors and joinery.', words: ['white oak', 'oak floor', 'light wood', 'rift oak'], synonyms: ['european oak'], paint: false,
    knobs: { tone: C('#c3a27c', 'Wood colour.'), plankW: N(0.22, 0.08, 0.4, 0.005, 'Plank width.', 'm'), rays: N(0.6, 0, 1, 0.01, 'Ray fleck.') },
    build(K, P) { return boards(K, P, { w: P.plankW, lmin: 1.2, lmax: 2.6, base: P.tone, rough: 0.55, ring: 0.0045, figure: 0.35, rift: 1, flake: P.rays, vary: 0.14, late: 0.78 }); } },
  'oak-smoked': { name: 'Smoked oak', cat: 'timber', desc: 'Fumed oak with deep tobacco tones and a satin finish; wide planks.', words: ['smoked oak', 'dark oak', 'fumed oak'], synonyms: ['fumed oak'], paint: false,
    knobs: { tone: C('#6a4b34', 'Wood colour.'), plankW: N(0.26, 0.08, 0.4, 0.005, 'Plank width.', 'm') },
    build(K, P) { return boards(K, P, { w: P.plankW, lmin: 1.6, lmax: 3, base: P.tone, rough: 0.48, ring: 0.006, figure: 0.5, late: 0.82, vary: 0.16, rift: 0.75 }); } },
  'walnut': { name: 'American black walnut', cat: 'timber', desc: 'Rich chocolate walnut with purple-grey heart and creamy sapwood streaks; oiled; joinery and panelling.', words: ['walnut', 'dark wood', 'joinery', 'panelling'], synonyms: ['black walnut'], paint: false,
    knobs: { tone: C('#4a3123', 'Wood colour.'), plankW: N(0.18, 0.08, 0.4, 0.005, 'Board width.', 'm') },
    build(K, P) { const { mix, vec3 } = K.T; const o = boards(K, P, { w: P.plankW, lmin: 1.5, lmax: 2.8, base: P.tone, rough: 0.45, ring: 0.0065, figure: 0.7, late: 0.8, vary: 0.2, rift: 0.6 });
      return { ...o, c: mix(o.c, vec3(0.42, 0.33, 0.22), K.T.smoothstep(0.85, 1, K.hash(o.g.id, 9)).mul(0.5)) }; } },
  'teak-decking': { name: 'Teak decking', cat: 'timber', desc: 'Outdoor teak boards with black caulked seams; golden when oiled, silvering to grey with age (weather knob).', words: ['teak deck', 'decking', 'boat deck', 'outdoor wood'], synonyms: ['teak'], paint: false,
    knobs: { tone: C('#8b6342', 'Oiled colour.'), weather: N(0.3, 0, 1, 0.01, 'Silvered by the weather.'), plankW: N(0.12, 0.06, 0.2, 0.005, 'Board width.', 'm') },
    build(K, P) { const { vec3, mix } = K.T; const o = boards(K, P, { w: P.plankW, lmin: 1.8, lmax: 4, base: P.tone, rough: 0.65, ring: 0.005, gap: 0.004, joint: 0.003, vary: 0.16, late: 0.85, figure: 0.5, rift: 0.8 });
      return { ...o, c: mix(o.c, vec3(0.36, 0.34, 0.31).mul(o.c.x.mul(0.8).add(0.7)), P.weather.mul(o.field)).mul(mix(0.12, 1, o.field)), r: o.r.add(P.weather.mul(0.2)) }; } },
  'thermo-ash-cladding': { name: 'Thermo-ash slat cladding', cat: 'timber', desc: 'Heat-treated ash in vertical slats with shadow gaps: even caramel brown, crisp edges.', words: ['timber cladding', 'vertical slats', 'thermally modified wood', 'battens'], synonyms: ['thermally modified timber'], paint: false,
    knobs: { tone: C('#6e4c33', 'Colour.'), slat: N(0.07, 0.03, 0.15, 0.005, 'Slat width.', 'm'), gap: N(0.012, 0.004, 0.04, 0.001, 'Shadow gap.', 'm') },
    build(K, P) { const { vec2, mix } = K.T; const lay = K.planks(P.slat, 3, 6, vec2(K.uv.y, K.uv.x)), o = boards(K, P, { layout: lay, base: P.tone, rough: 0.7, ring: 0.004, joint: P.gap.mul(0.5), gap: 0.02 });
      return { ...o, c: mix(K.T.vec3(0.01, 0.01, 0.01), o.c, o.field) }; } },
  'cedar-cladding': { name: 'Western red cedar cladding', cat: 'timber', desc: 'Horizontal shiplap cedar: honey to salmon to brown board by board, lightly weathered.', words: ['cedar', 'shiplap', 'timber siding', 'warm cladding'], synonyms: ['red cedar'], paint: false,
    knobs: { tone: C('#9a6747', 'Colour.'), board: N(0.14, 0.08, 0.25, 0.005, 'Board height.', 'm') },
    build(K, P) { const { vec2 } = K.T; const lay = K.planks(P.board, 2.5, 5), o = boards(K, P, { layout: lay, base: P.tone, rough: 0.8, ring: 0.006, vary: 0.32, late: 0.82, figure: 0.6, rift: 0.7, joint: 0.002, gap: 0.006 }); return o; } },
  'timber-charred': { name: 'Charred timber (yakisugi)', cat: 'timber', desc: 'Surface-charred cedar boards: black, alligator-cracked char with a silvery sheen on the ridges.', words: ['charred timber', 'shou sugi ban', 'black wood', 'burnt wood'], synonyms: ['yakisugi'], paint: false,
    knobs: { board: N(0.15, 0.08, 0.25, 0.005, 'Board width.', 'm'), crack: N(1, 0, 2, 0.01, 'Alligator cracking.') },
    build(K, P) { const { vec2, vec3, float, mix, smoothstep } = K.T; const g = K.planks(P.board, 2, 4, vec2(K.uv.y, K.uv.x)), f = K.field(g.d, 0.002);
      const wv = K.T.mx_worley_noise_vec2(vec3(g.local.x.mul(18), g.local.y.mul(42), g.id.mul(9))), edge = wv.y.sub(wv.x), ridge = smoothstep(0.05, 0.4, edge), crack = float(1).sub(smoothstep(0.0, 0.08, edge)).mul(P.crack);
      return { c: mix(vec3(0.01, 0.01, 0.01), vec3(0.04, 0.038, 0.036), ridge).mul(mix(0.4, 1, f)), r: mix(K.F(0.95), K.F(0.45), ridge), m: 0, h: ridge.mul(0.002).sub(crack.mul(0.002)).mul(K.vis(0.01)) }; } },
  'oak-herringbone': { name: 'Oak herringbone parquet', cat: 'timber', desc: 'Oak parquet blocks laid in herringbone: alternating grain direction, bevelled block edges, satin lacquer.', words: ['herringbone', 'parquet', 'oak floor', 'chevron'], synonyms: ['point de hongrie'], paint: false,
    knobs: { tone: C('#b58e64', 'Wood colour.'), blockW: N(0.09, 0.05, 0.15, 0.005, 'Block width.', 'm'), ratio: N(6, 3, 8, 1, 'Length / width.'), angle: N(45, 0, 90, 1, 'Pattern angle.', '°') },
    build(K, P) { const lay = K.herringbone(P.blockW, 6, 45); return boards(K, P, { layout: lay, base: P.tone, rough: 0.4, ring: 0.003, flake: 0.3, vary: 0.25, joint: 0.0008, gap: 0.0015 }); } },
  /*
 * the warm oak floor of a sunlit living room; the living floor of the modern-luxury interiors (interior/style.js floorLiving). trace: what the Ray/path tracer takes
 * for its bounces (the mean linear albedo as a share of the tone, the mean roughness), traceHints below.
 * fixed-length 1.2 m boards in a third bond, the first of the ten wood floor presets on woodFloor()
 */
  'oak-wide-plank': FLOOR('Honey oak planks, fixed length', 'European oak boards 15 cm wide and 1.2 m long laid in a third bond, oiled to a warm honey satin: each board its own tone, flat-sawn grain and fine lines along it, micro-bevelled edges, a sheen that catches the low sun.',
    ['oak floor', 'honey oak', 'warm wood floor', 'oiled oak', 'satin floor', 'floorboards', 'plank floor', 'running bond', 'wide plank oak'], ['engineered oak', 'plank floor'],
    { tone: '#a87448', layout: 1, plankW: 0.15, plankL: 1.2, bond: 0.333, rough: 0.3, vary: 0.32, grain: 1.6, ring: 0.012, figure: 1.1 }),
  'floor-oak-herringbone': FLOOR('Classic oak herringbone', 'Natural oak blocks 9 x 54 cm in a herringbone, satin lacquered: the grain turns with every block, crisp bevelled joints.',
    ['herringbone', 'oak herringbone', 'classic parquet', 'block parquet'], ['parquet a batons rompus'],
    { tone: '#b58e64', layout: 2, plankW: 0.09, plankL: 0.54, rough: 0.28, vary: 0.25, grain: 0.8, ring: 0.004, figure: 0.6, angle: 0 }),
  'floor-chevron-smoked': FLOOR('Smoked oak chevron', 'Fumed oak in a French chevron (point de Hongrie): blocks cut at 45 degrees meeting on a straight line, deep tobacco tones, oiled satin.',
    ['chevron', 'point de hongrie', 'smoked oak', 'dark parquet', 'french parquet'], ['hungarian point', 'fumed oak chevron'],
    { tone: '#6a4b34', layout: 3, plankW: 0.1, plankL: 0.6, rough: 0.34, vary: 0.18, grain: 0.9, ring: 0.006, figure: 0.5, angle: 0 }),
  'floor-versailles-oak': FLOOR('Versailles-style oak panels', 'Square oak panels 90 cm across, each framed by a mitred border with diagonal slats inside, waxed: the grand parquet of a salon.',
    ['versailles parquet', 'panel parquet', 'square panels', 'chateau floor', 'oak panels'], ['parquet de versailles'],
    { tone: '#a98058', layout: 5, plankW: 0.07, plankL: 0.9, rough: 0.4, vary: 0.2, grain: 0.9, ring: 0.005, figure: 0.6, angle: 0 }),
  'floor-basketweave-walnut': FLOOR('Walnut basketweave', 'American walnut slats in square tiles of four, each tile turned against its neighbours: a woven chequer of chocolate wood, satin.',
    ['basketweave', 'walnut parquet', 'square tiles', 'woven parquet', 'dark wood floor'], ['basket weave parquet'],
    { tone: '#4a3123', layout: 4, plankW: 0.07, plankL: 0.28, slats: 4, rough: 0.32, vary: 0.2, grain: 0.8, ring: 0.0065, figure: 0.7, angle: 0 }),
  'floor-oak-whitewash-wide': FLOOR('White-washed wide oak', 'Very wide oak boards in long random lengths, limed white in the grain and finished matte: Scandinavian calm.',
    ['white oak', 'limed oak', 'white washed floor', 'scandinavian floor', 'pale wood floor', 'wide plank'], ['whitewash oak', 'limed floor'],
    { tone: '#c9b190', layout: 0, plankW: 0.24, lmin: 1.8, lmax: 3.2, wash: 0.55, rough: 0.55, vary: 0.14, grain: 0.9, ring: 0.007, figure: 0.9 }),
  'floor-ash-strip': FLOOR('Narrow ash strip', 'Pale ash strips 7 cm wide in short random lengths, lacquered to a light gloss: a busy, bright classic.',
    ['ash floor', 'strip floor', 'narrow boards', 'pale wood', 'gym floor', 'light wood floor'], ['strip parquet'],
    { tone: '#d1b48a', layout: 0, plankW: 0.07, lmin: 0.5, lmax: 1.4, rough: 0.22, vary: 0.15, grain: 1.2, ring: 0.005, figure: 0.8 }),
  'floor-endgrain-mosaic': FLOOR('End-grain wood blocks', 'Small oak blocks cut across the tree and laid on end, each showing its rings as arcs: a rugged workshop mosaic, oiled matte.',
    ['end grain', 'wood block floor', 'mosaic parquet', 'workshop floor', 'wood tiles'], ['end-grain blocks', 'wood cobbles'],
    { tone: '#9a6a42', layout: 4, plankW: 0.06, plankL: 0.06, slats: 1, endgrain: 1, rough: 0.5, vary: 0.35, grain: 0.6, ring: 0.004, figure: 1 }),
  'floor-wenge-bond': FLOOR('Wenge running bond', 'Near-black wenge boards 12 cm by 90 cm in a half bond, its tight dark grain lines catching a satin sheen.',
    ['wenge', 'dark wood floor', 'black wood floor', 'espresso floor', 'running bond'], ['wenge parquet'],
    { tone: '#3a2a20', layout: 1, plankW: 0.12, plankL: 0.9, bond: 0.5, rough: 0.28, vary: 0.12, grain: 1.4, ring: 0.003, figure: 0.4 }),
  'floor-pine-reclaimed': FLOOR('Reclaimed pine boards', 'Old wide pine boards in long random lengths, worn pale along the paths, dented and scratched, matte: a floor with a past.',
    ['reclaimed wood', 'pine floor', 'distressed floor', 'rustic floor', 'farmhouse floor', 'old boards'], ['salvaged pine', 'barn boards'],
    { tone: '#b08453', layout: 0, plankW: 0.22, lmin: 1.6, lmax: 3.6, distress: 0.8, rough: 0.6, vary: 0.35, grain: 1.2, ring: 0.008, figure: 1.1 }),
  // ===== metals =====
  'steel-stainless-brushed': { name: 'Brushed stainless steel', cat: 'metal', desc: 'Satin-brushed stainless: fine directional lines, soft streaked reflections; worktops, appliances, trims.', words: ['stainless steel', 'brushed steel', 'satin steel'], synonyms: ['inox'], paint: false,
    knobs: { brush: N(1, 0, 2, 0.01, 'Brush strength.'), angle: N(0, 0, 180, 1, 'Brush direction.', '°') },
    build(K, P) { const { vec2, vec3, float } = K.T; const q = K.rot(K.uv, P.angle), l = K.u01(K.n3(vec3(q.x.mul(2), q.y.mul(900), 1.0))), s = K.u01(K.fbm(vec3(q.mul(1.5), 3.0), 3));
      return { c: vec3(0.55, 0.56, 0.57).mul(l.mul(0.06).mul(P.brush).add(0.97)), r: float(0.32).add(l.mul(0.12).mul(P.brush)).add(s.mul(0.05)), m: 1, h: l.mul(0.00003).mul(P.brush) }; } },
  'chrome-polished': { name: 'Polished chrome / nickel', cat: 'metal', desc: 'Mirror-polished chrome or nickel for taps, rails and fittings.', words: ['chrome', 'polished nickel', 'mirror metal'], synonyms: ['nickel'], paint: false,
    knobs: { warmth: N(0, 0, 1, 0.01, '0 chrome, 1 nickel.') },
    build(K, P) { const { vec3, mix } = K.T; return { c: mix(vec3(0.62, 0.63, 0.65), vec3(0.66, 0.6, 0.5), P.warmth), r: K.F(0.04), m: 1, h: null }; } },
  'brass-aged': { name: 'Aged brass, brushed', cat: 'metal', desc: 'Brushed brass with a soft living patina: warm gold, darker where hands do not polish it.', words: ['brass', 'aged brass', 'gold metal', 'unlacquered brass'], synonyms: ['antique brass'], paint: false,
    knobs: { patina: N(0.35, 0, 1, 0.01, 'Patina.') },
    build(K, P) { const { vec3, float, mix } = K.T; const l = K.u01(K.n3(vec3(K.uv.x.mul(2), K.uv.y.mul(600), 2.0))), pat = K.u01(K.fbm(vec3(K.uv.mul(6), 4.0), 4)).mul(P.patina);
      return { c: mix(vec3(0.82, 0.64, 0.32), vec3(0.42, 0.33, 0.2), pat).mul(l.mul(0.05).add(0.97)), r: float(0.3).add(pat.mul(0.35)).add(l.mul(0.08)), m: float(1).sub(pat.mul(0.3)), h: l.mul(0.00003) }; } },
  'bronze-patinated': { name: 'Patinated bronze', cat: 'metal', desc: 'Dark chemically patinated bronze: chocolate brown with warm highlights, waxed; door pulls, window frames, screens.', words: ['bronze', 'dark bronze', 'patina'], synonyms: ['statuary bronze'], paint: false,
    knobs: { tone: C('#5a4431', 'Patina colour.') },
    build(K, P) { const { vec3, float, mix } = K.T; const p = K.u01(K.fbm(vec3(K.uv.mul(3), 1.0), 5)), h = K.u01(K.n3(vec3(K.uv.mul(40), 2.0)));
      return { c: mix(P.tone, vec3(0.62, 0.45, 0.28), p.mul(0.4)), r: float(0.42).add(h.mul(0.15)), m: float(0.75), h: h.mul(0.00005) }; } },
  'steel-blackened': { name: 'Blackened steel', cat: 'metal', desc: 'Hot-rolled steel, blackened and waxed: blue-black mill scale with lighter clouds and grinder swirls; fireplaces, stairs, frames.', words: ['blackened steel', 'black steel', 'hot rolled', 'industrial'], synonyms: ['blued steel'], paint: false,
    knobs: { scale: N(0.6, 0, 1, 0.01, 'Mill scale variation.') },
    build(K, P) { const { vec3, float, mix, abs, sin } = K.T; const m = K.u01(K.fbm(vec3(K.uv.mul(2.5), 1.0), 5)).mul(P.scale), sw = abs(sin(K.T.length(K.uv.sub(K.T.floor(K.uv.mul(3)).div(3))).mul(400)));
      return { c: mix(vec3(0.03, 0.032, 0.035), vec3(0.11, 0.1, 0.09), m), r: float(0.45).add(m.mul(0.25)).add(sw.mul(0.05)), m: float(0.85), h: m.mul(0.0002) }; } },
  'steel-weathering': { name: 'Weathering steel', cat: 'metal', desc: 'Rusted weathering steel: deep orange-brown stable rust with darker streaks running down; planters, cladding, edging.', words: ['rusted steel', 'rust', 'weathering steel', 'oxidised'], synonyms: ['weathering steel'], paint: false,
    knobs: { age: N(0.6, 0, 1, 0.01, 'Rust depth.') },
    build(K, P) { const { vec3, float, mix } = K.T; const r1 = K.u01(K.fbm(vec3(K.uv.mul(5), 1.0), 5)), st = K.u01(K.fbm(vec3(K.uv.x.mul(6), K.uv.y.mul(0.4), 2.0), 3)), g = K.u01(K.n3(vec3(K.uv.mul(160), 3.0)));
      return { c: mix(vec3(0.48, 0.21, 0.08), vec3(0.18, 0.08, 0.04), r1.mul(P.age).mul(0.7)).mul(st.mul(0.25).add(0.85)), r: K.F(0.88), m: float(0.15), h: g.mul(0.0004).add(r1.mul(0.0005)) }; } },
  'aluminium-anodised': { name: 'Anodised aluminium', cat: 'metal', desc: 'Satin anodised aluminium for window frames, louvres and trims; any colour from black to champagne to bronze.', words: ['aluminium', 'anodised', 'window frames', 'black frames'], synonyms: ['aluminum'], paint: true,
    knobs: { tone: C('#2a2b2d', 'Colour.') },
    build(K, P) { const { vec3, float } = K.T; const g = K.u01(K.n3(vec3(K.uv.mul(400), 1.0))); return { c: P.tone.mul(g.mul(0.04).add(0.98)), r: float(0.38).add(g.mul(0.06)), m: float(0.85), h: null }; } },
  'zinc-standing-seam': { name: 'Zinc standing seam', cat: 'metal', desc: 'Pre-weathered blue-grey zinc in standing-seam trays: soft mottled patina, seams every half metre.', words: ['zinc roof', 'standing seam', 'metal roof', 'zinc cladding'], synonyms: ['titanium zinc'], paint: false,
    knobs: { seam: N(0.5, 0.3, 0.8, 0.01, 'Seam spacing.', 'm'), tone: C('#7d858a', 'Colour.') },
    build(K, P) { const { vec2, vec3, float, mix, smoothstep, abs, fract } = K.T; const x = fract(K.uv.x.div(P.seam)), seam = float(1).sub(smoothstep(0.0, 0.03, abs(x.sub(0.5)).mul(-1).add(0.5))), mot = K.u01(K.fbm(vec3(K.uv.mul(1.5), 1.0), 5));
      return { c: P.tone.mul(mot.mul(0.12).add(0.92)), r: float(0.5).add(mot.mul(0.15)), m: float(0.75), h: seam.mul(0.02).mul(K.vis(0.05)) }; } },
  // ===== glass =====
  'glass-low-iron': { name: 'Low-iron clear glass', cat: 'glass', desc: 'Extra-clear glass for glazing and balustrades: barely tinted, Fresnel reflections, a faint green only at the edges.', words: ['clear glass', 'low iron', 'glazing', 'glass balustrade'], synonyms: ['extra-clear glass'], paint: false, transparent: true,
    knobs: { opacity: N(0.15, 0.02, 0.9, 0.01, 'Opacity seen square-on.') },
    build(K, P) { const { vec3 } = K.T; return { c: vec3(0.85, 0.9, 0.89), r: K.F(0.02), m: 0, h: null, opacity: P.opacity }; } },
  'glass-smoked': { name: 'Smoked bronze glass', cat: 'glass', desc: 'Grey-bronze tinted toughened glass for full-height shower screens and partitions: what is behind it reads darker and warmer.', words: ['smoked glass', 'bronze glass', 'tinted glass', 'shower screen'], synonyms: ['grey glass'], paint: false, transparent: true,
    knobs: { opacity: N(0.42, 0.05, 0.9, 0.01, 'Opacity seen square-on.') },
    build(K, P) { const { vec3 } = K.T; return { c: vec3(0.33, 0.29, 0.25), r: K.F(0.03), m: 0, h: null, opacity: P.opacity }; } },
  'glass-reeded': { name: 'Reeded / fluted glass', cat: 'glass', desc: 'Glass with vertical reeds: blurs what is behind it into soft stripes; shower screens, cabinet doors, partitions.', words: ['reeded glass', 'fluted glass', 'ribbed glass', 'textured glass'], synonyms: ['cannelé glass'], paint: false, transparent: true,
    knobs: { reed: N(0.012, 0.004, 0.04, 0.001, 'Reed width.', 'm'), opacity: N(0.45, 0.1, 0.95, 0.01, 'Opacity.') },
    build(K, P) { const { vec3, float, fract, abs } = K.T; const x = fract(K.uv.x.div(P.reed)), prof = abs(x.sub(0.5)).mul(2); return { c: vec3(0.82, 0.86, 0.86), r: float(0.05), m: 0, h: prof.mul(prof).mul(P.reed).mul(0.25).mul(K.vis(P.reed)), opacity: P.opacity.add(prof.mul(0.15)) }; } },
  'mirror-antique': { name: 'Mirror, clear or antiqued', cat: 'glass', desc: 'Silvered mirror; the antique knob adds smoky veils and foxing spots at the edges.', words: ['mirror', 'antique mirror', 'smoked mirror'], synonyms: ['looking glass'], paint: false,
    knobs: { antique: N(0, 0, 1, 0.01, 'Antiqued.'), tint: C('#d9dcde', 'Tint (smoked or bronze).') },
    build(K, P) { const { vec3, float, mix } = K.T; const v = K.u01(K.fbm(vec3(K.uv.mul(3), 1.0), 5)).mul(P.antique), sp = K.chips(K.uv, 0.004, P.antique.mul(0.18), 2).chip; return { c: mix(P.tint, vec3(0.2, 0.18, 0.15), v.mul(0.6)).mul(float(1).sub(sp.mul(0.6))), r: float(0.02).add(v.mul(0.2)), m: float(1), h: null }; } },
  // ===== interior finishes =====
  'lacquer-gloss': { name: 'High-gloss lacquer', cat: 'finish', desc: 'Deep high-gloss lacquered joinery: a mirror clearcoat over a solid colour.', words: ['gloss lacquer', 'piano lacquer', 'glossy cabinets'], synonyms: ['polyester lacquer'], paint: true, physical: true,
    knobs: { tone: C('#e8e5df', 'Colour.') }, build(K, P) { return { c: P.tone, r: K.F(0.35), m: 0, h: null, cc: 1, ccr: 0.03 }; } },
  'lacquer-matte': { name: 'Matte lacquer', cat: 'finish', desc: 'Super-matte anti-fingerprint lacquer for handleless joinery: soft, velvety, no reflections.', words: ['matte lacquer', 'handleless kitchen', 'matte cabinets'], synonyms: ['super-matte laminate'], paint: true,
    knobs: { tone: C('#d9d5cd', 'Colour.') }, build(K, P) { const g = K.u01(K.n3(K.T.vec3(K.uv.mul(500), 1.0))); return { c: P.tone, r: K.F(0.85).add(g.mul(0.04)), m: 0, h: null }; } },
  'solid-surface': { name: 'Solid surface', cat: 'finish', desc: 'Seamless mineral-acrylic solid surface for basins, baths and worktops: warm white, satin, no joints.', words: ['solid surface', 'mineral composite', 'seamless basin'], synonyms: ['mineral composite'], paint: true,
    knobs: { tone: C('#e9e6e0', 'Colour.') }, build(K, P) { const c = K.u01(K.fbm(K.T.vec3(K.uv.mul(2), 1.0), 3)); return { c: P.tone.mul(c.mul(0.02).add(0.99)), r: K.F(0.3), m: 0, h: null }; } },
  'leather': { name: 'Full-grain leather', cat: 'fabric', desc: 'Aniline full-grain leather: pebbled grain, soft sheen, darker creases; wall panels, desk tops, handles.', words: ['leather', 'saddle leather', 'leather panel'], synonyms: ['hide'], paint: true, physical: true,
    knobs: { tone: C('#5b3a28', 'Colour.') },
    build(K, P) { const { vec3, float } = K.T; const c = K.T.mx_worley_noise_float(vec3(K.uv.mul(220), 1.0)), w = K.u01(K.fbm(vec3(K.uv.mul(4), 2.0), 4)); return { c: P.tone.mul(w.mul(0.2).add(0.88)), r: float(0.55).add(c.mul(0.2)), m: 0, h: c.mul(0.0002).mul(K.vis(0.002)), sheen: 0.3 }; } },
  'fabric-linen': { name: 'Linen', cat: 'fabric', desc: 'Washed linen: visible slub weave, soft matte; curtains, upholstered panels.', words: ['linen', 'natural fabric', 'curtains'], synonyms: ['flax'], paint: true, physical: true,
    knobs: { tone: C('#d6cfc1', 'Colour.'), weave: N(0.0012, 0.0005, 0.004, 0.0001, 'Thread spacing.', 'm') },
    build(K, P) { const { vec3, float, sin } = K.T; const wx = sin(K.uv.x.div(P.weave).mul(6.283)), wy = sin(K.uv.y.div(P.weave).mul(6.283)), slub = K.u01(K.n3(vec3(K.uv.x.mul(3), K.uv.y.mul(300), 1.0))), v = K.vis(P.weave.mul(4));
      return { c: P.tone.mul(slub.mul(0.08).add(0.95)).mul(wx.mul(wy).mul(0.04).mul(v).add(1)), r: K.F(0.92), m: 0, h: wx.mul(wy).mul(0.00015).mul(v), sheen: 0.4 }; } },
  'fabric-boucle': { name: 'Boucle', cat: 'fabric', desc: 'Looped boucle wool: nubbly, soft, catching light on every loop; headboards and upholstered walls.', words: ['boucle', 'nubby fabric', 'textured upholstery'], synonyms: ['bouclé'], paint: true, physical: true,
    knobs: { tone: C('#e2dccf', 'Colour.') },
    build(K, P) { const { vec3, float } = K.T; const l = K.T.mx_worley_noise_float(vec3(K.uv.mul(260), 1.0)), v = K.vis(0.004); return { c: P.tone.mul(l.mul(0.18).mul(v).add(0.9)), r: K.F(0.95), m: 0, h: float(0.5).sub(l).mul(0.0012).mul(v), sheen: 0.6 }; } },
  'fabric-velvet': { name: 'Velvet', cat: 'fabric', desc: 'Cotton velvet: deep colour that lightens at grazing angles, soft crush marks.', words: ['velvet', 'plush', 'rich fabric'], synonyms: ['velours'], paint: true, physical: true,
    knobs: { tone: C('#4c5848', 'Colour.') },
    build(K, P) { const { vec3 } = K.T; const cr = K.u01(K.fbm(vec3(K.uv.mul(5), 1.0), 4)); return { c: P.tone.mul(cr.mul(0.25).add(0.85)), r: K.F(0.9), m: 0, h: null, sheen: 1 }; } },
};

// ---------- the material factory ----------
const cache = new WeakMap();
export function uniformsFor(THREE, TSL, id) {
  let per = cache.get(TSL); if (!per) { per = {}; cache.set(TSL, per); }
  if (per[id]) return per[id];
  const P = {}; for (const [k, s] of Object.entries(CATALOG[id].knobs || {})) P[k] = s.type === 'color' ? TSL.uniform(new THREE.Color(s.default)) : TSL.uniform(s.default);
  return (per[id] = P);
}
const made = new WeakMap();
/*
 * THE FLOOR FINISH. Interior floors take two shared knobs over their material:
 * albedo (0: the material's own; else the floor's mean linear albedo, pale stone and limed oak 0.5 to 0.6, smoked oak 0.15 to 0.2: how far a room's light spreads is mostly this)
 * and gloss (0: the material's own roughness; 0.5 satin; 1 polished, the windows mirrored). One set of uniforms a page (the villa writes them from its knobs, villa.js
 * floorFinish); the traced photo reads a floor's sheen from material.roughness, which the villa sets with them (FLOOR_ROUGH)
 */
const floorCache = new WeakMap();
export function floorUniforms(THREE, TSL) { let u = floorCache.get(TSL); if (!u) { u = { albedo: TSL.uniform(0), gloss: TSL.uniform(0) }; floorCache.set(TSL, u); } return u; }
/** the roughness the traced photo takes for a floor of this gloss (1 below any sheen: the material as it was) */
export const FLOOR_ROUGH = (gloss) => (gloss > 0.001 ? 0.6 - 0.55 * Math.min(1, gloss) : 1);
/** a material's mean linear albedo, from its tone knob's default (0.5 without one): the scale the floor albedo knob divides by */
const toneLum = (id) => { const h = CATALOG[id]?.knobs?.tone?.default; if (!h) return 0.5; const n = parseInt(String(h).slice(1), 16), l = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return Math.max(0.03, 0.2126 * l(n >> 16 & 255) + 0.7152 * l(n >> 8 & 255) + 0.0722 * l(n & 255)); };
// use: 'ext' (wear layer) or 'int' (room lamps); map: 'uv' (merged villa meshes) or 'box' (kit instances, props); floor: the floor finish knobs on top (interior floors)
export function libraryMaterial(THREE, TSL, id, { use = 'ext', map = 'uv', floor = false } = {}) {
  let per = made.get(TSL); if (!per) { per = {}; made.set(TSL, per); }
  const key = `${id}:${use}:${map}${floor ? ':floor' : ''}`; if (per[key]) return per[key];
  const spec = CATALOG[id]; if (!spec) throw new Error('unknown material ' + id);
  if (!spec.transparent) return (per[key] = sharedMaterial(THREE, TSL, id, spec, per, { use, map, floor }));
  const K = makeKit(THREE, TSL, { map }), P = uniformsFor(THREE, TSL, id), U = objectUniforms(THREE, TSL), o = spec.build(K, P);
  const Ctor = spec.physical ? THREE.MeshPhysicalNodeMaterial : THREE.MeshStandardNodeMaterial, m = new Ctor();
  let col = spec.paint ? o.c.mul(U.tint) : o.c, rough = o.r;
  if (floor) { const F = floorUniforms(THREE, TSL); col = TSL.select(F.albedo.greaterThan(0.001), col.mul(F.albedo.div(toneLum(id))), col); rough = TSL.mix(rough, TSL.float(0.05), F.gloss); m.userData.floorFinish = true; }
  if (use === 'int') { m.emissiveNode = lampLayer(THREE, TSL, col); m.aoNode = previewAO(THREE, TSL); }
  if (o.e) m.emissiveNode = (m.emissiveNode ? m.emissiveNode.add(o.e) : o.e);
  m.colorNode = col; m.roughnessNode = TSL.clamp(rough, 0.02, 1); m.metalnessNode = (o.m === undefined || o.m === null || typeof o.m === 'number') ? TSL.float(o.m ?? 0) : o.m;
  if (o.h) m.normalNode = bumpNormal(THREE, TSL, o.h);
  if (use !== 'ext') { m.transparent = true; m.depthWrite = false; m.opacityNode = o.opacity; }
  else { m.colorNode = TSL.mix(TSL.vec3(0.02, 0.025, 0.03), col, TSL.clamp(o.opacity, 0, 1).mul(0.6)); m.metalnessNode = TSL.float(0.55); }   /* outside, a glass volume (a glass crown, channel glass, smoked bands) is opaque reflective glass, as the dark panes: no blending, so it draws on meshlets and sorts with nothing; the blended glass stays inside (shower screens, partitions) */
  if (o.cc) { m.clearcoat = o.cc; m.clearcoatRoughness = o.ccr ?? 0.05; }
  if (o.sheen) { m.sheen = o.sheen; m.sheenRoughness = 0.6; m.sheenColor = new THREE.Color(1, 1, 1); }
  m.maskNode = fadeMask(THREE, TSL); m.name = 'mat-' + id; shadowLean(TSL, m);   /* does nothing on the blended glass */
  traceHints(THREE, m, spec, o);
  return (per[key] = m);
}
/*
 * what the tracer reads of a library material (pathtrace/bvh.js ptMaterialOf: the plain
 * colour, metalness, roughness, lensClass). Every library material is made in its nodes, so the plain values were three's defaults: white, metalness 0, roughness 1 for all 62, the tracer saw
 * no metal and bounced a white or mid-grey colour until the page baked it, and the blended glass had no glass class (the G-buffers hid it, the trace lit what stood behind it). Here the
 * material carries them: albedoHint its colour knob (linear) or the mean of the constant colours its node mixes, metalness and, for a metal, roughness from its constant nodes (the drawn
 * picture never reads these: the nodes win), and the glass its class.
 */
const constOf = (n) => (typeof n === 'number' ? n : n?.isConstNode && typeof n.value === 'number' ? n.value : null);
/* with no colour knob: the mean of the constant colours its colour node mixes (a marble's three, a chrome's two), never past 600 nodes */
function constColour(n) {
  const seen = new Set(), st = [n], s = [0, 0, 0]; let k = 0;
  while (st.length && seen.size < 600) { const x = st.pop(); if (!x || typeof x !== 'object' || seen.has(x)) continue; seen.add(x); const v = x.isConstNode ? x.value : null;
    if (v && (v.isVector3 || v.isColor)) { s[0] += v.x ?? v.r; s[1] += v.y ?? v.g; s[2] += v.z ?? v.b; k++; continue; }
    try { for (const c of x.getChildren?.() ?? []) st.push(c.childNode ?? c); } catch { /* not a node */ } }
  return k ? s.map((v) => +(v / k).toFixed(4)) : null;
}
function traceHints(THREE, m, spec, o) {
  const tone = spec.knobs?.tone?.default ?? Object.values(spec.knobs ?? {}).find((k) => k?.type === 'color')?.default;
  if (tone && !m.userData.albedoHint) { const c = new THREE.Color(tone); m.userData.albedoHint = [c.r, c.g, c.b].map((v) => +v.toFixed(4)); }
  if (!m.userData.albedoHint) { const c = constColour(o.c); if (c) m.userData.albedoHint = c; }
  const metal = constOf(o.m) ?? (spec.cat === 'metal' ? 1 : 0); m.metalness = Math.min(1, Math.max(0, metal));
  if (m.metalness > 0.5) { const r = constOf(o.r); m.roughness = Math.min(1, Math.max(0.02, r ?? 0.35)); }
  /*
 * a material that declares `trace` gives the tracer's bounces its real mean albedo (a share of the tone: grain, joints and late wood are darker than the knob) and its sheen
 * (a GGX lobe at F0 0.04 in pathtrace/kernels.js evalBsdf; the camera's own hit reads the drawn roughness from the G-buffer). roughHint is what a floor falls back to with no floor gloss (villa.js floorFinish)
 */
  if (spec.trace) { if (spec.trace.albedo && m.userData.albedoHint) m.userData.albedoHint = m.userData.albedoHint.map((v) => +(v * spec.trace.albedo).toFixed(4)); if (spec.trace.rough && m.metalness <= 0.5) { m.roughness = spec.trace.rough; m.userData.roughHint = spec.trace.rough; } }
  if (spec.cat === 'glass' && m.transparent) m.userData.lensClass = 'glass';
  return m;
}
/*
 * ONE node graph per opaque material and map, shared by its outside, inside and floor uses.
 * The use is a per-draw value read from the drawn material's userData (libInt 1 inside, libFloor 1 a floor), so the three materials write the same
 * WGSL and the GPU compiles one program for them, not one each (test-villa: travertine, limestone, smoked oak, blackened steel, bronze and brushed
 * steel were two programs each). The wear layer runs in a branch on that per-draw value (uniform control flow), so inside surfaces do not pay for it;
 * the room lamps and the preview AO are selected by it (inside: as before; outside: emissive + 0 and AO 1, which is what three used without them).
 */
const sharedUse = new WeakMap();
function useUniforms(TSL) { let u = sharedUse.get(TSL); if (!u) { const rd = (k) => TSL.uniform(0).onObjectUpdate(({ material }) => material?.userData?.[k] || 0); u = { int: rd('libInt'), floor: rd('libFloor') }; sharedUse.set(TSL, u); } return u; }
function sharedMaterial(THREE, TSL, id, spec, per, { use, map, floor }) {
  const gk = `${id}:graph:${map}`;
  let G = per[gk];
  if (!G) {
    const { Fn, If, float, vec3, vec4, select, clamp } = TSL;
    const K = makeKit(THREE, TSL, { map }), P = uniformsFor(THREE, TSL, id), U = objectUniforms(THREE, TSL), o = spec.build(K, P), S = useUniforms(TSL);
    const base = spec.paint ? o.c.mul(U.tint) : o.c, wears = o.m !== 1, isInt = S.int.greaterThan(0.5), F = floorUniforms(THREE, TSL);
    const shade = Fn(() => {
      const c = vec3(base).toVar('libCol'), r = float(o.r).toVar('libRough');
      if (wears) If(isInt.not(), () => { const w = wearLayer(THREE, TSL, c, { chips: spec.cat === 'render', moss: spec.cat !== 'metal' && spec.cat !== 'glass' }); const wc = w.color.toVar(); r.addAssign(w.rough); c.assign(wc); });
      If(S.floor.greaterThan(0.5), () => { If(F.albedo.greaterThan(0.001), () => { c.assign(c.mul(F.albedo.div(spec.floor ? TSL.max(TSL.luminance(P.tone), 0.03) : toneLum(id)))); }); r.assign(TSL.mix(r, float(0.05), F.gloss)); });
      return vec4(c, r);
    })().toVar('libShade');
    const col = shade.xyz, lamp = select(isInt, lampLayer(THREE, TSL, col), vec3(0));
    const CL = !newLook('villas') ? { colour: col, rough: shade.w, emissive: o.e ? lamp.add(o.e) : lamp, normal: o.h ? bumpNormal(THREE, TSL, o.h) : null } : villaClose(THREE, TSL, { id, cat: spec.cat, colour: col, height: o.h ?? null, bump: (h) => (h ? bumpNormal(THREE, TSL, h) : null), rough: shade.w, emissive: o.e ? lamp.add(o.e) : lamp, grain: K.grain, uv: K.uv, fp: K.fp, field: o.field ?? null, d: o.g?.d ?? null, inside: S.int });   /* the surface up close and its rim (villa-close.js) */
    G = per[gk] = { col: CL.colour, rough: clamp(CL.rough, 0.02, 1), emissive: CL.emissive, ao: select(isInt, previewAO(THREE, TSL), float(1)), metal: (o.m === undefined || o.m === null || typeof o.m === 'number') ? float(o.m ?? 0) : o.m, normal: CL.normal, o, mask: fadeMask(THREE, TSL) };
  }
  const Ctor = spec.physical ? THREE.MeshPhysicalNodeMaterial : THREE.MeshStandardNodeMaterial, m = new Ctor(), o = G.o;
  m.colorNode = G.col; m.roughnessNode = G.rough; m.metalnessNode = G.metal; m.emissiveNode = G.emissive; m.aoNode = G.ao; if (G.normal) m.normalNode = G.normal;
  if (o.cc) { m.clearcoat = o.cc; m.clearcoatRoughness = o.ccr ?? 0.05; }
  if (o.sheen) { m.sheen = o.sheen; m.sheenRoughness = 0.6; m.sheenColor = new THREE.Color(1, 1, 1); }
  m.userData.libInt = use === 'int' ? 1 : 0; m.userData.libFloor = floor ? 1 : 0; if (floor) m.userData.floorFinish = true;
  m.maskNode = G.mask; m.name = 'mat-' + id; shadowLean(TSL, m);   /* the shadow map never compiles or runs the colour (detail-layers.js) */
  return traceHints(THREE, m, spec, o);
}
export const MATERIAL_IDS = Object.keys(CATALOG);
export const meta = { id: 'villa-materials', label: 'Villa material library', note: `${Object.keys(CATALOG).length} high-end construction materials and finishes as TSL layers.` };
export const schema = Object.fromEntries(Object.entries(CATALOG).flatMap(([id, s]) => Object.entries(s.knobs || {}).map(([k, v]) => [`${id}.${k}`, { ...v, section: 'Materials: ' + s.name, words: s.words }])));
export function create({ THREE, TSL, params = {} }) {
  const id = params.id || 'concrete-board-formed', P = uniformsFor(THREE, TSL, id);
  const set = p => { for (const [k, v] of Object.entries(p)) if (P[k]) { if (P[k].value.isColor) P[k].value.set(v); else P[k].value = v; } }; set(params);
  const material = libraryMaterial(THREE, TSL, id, { use: params.use || 'ext', map: params.map || 'uv' });
  return { material, uniforms: P, set, dispose() { material.dispose(); } };
}
