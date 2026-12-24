// villa-marks.js: WHAT EACH WALL IS MADE OF, seen from a few centimetres. Round 1 gave every stone, plaster and brick the same fine relief and they all read as orange peel: a close surface is mostly roughness that varies, colour that varies with it, and one or two marks only that material has. So each material here is a few lines of its own, in the words of its own trade: limestone fine sugary grain, shell fragments, a pit here and there, warm and cool clouds, saw marks one way in patches travertine thin bands, long holes along some of them, dense and nearly polished between plaster trowel sweeps in roughness, hairline cracks, lime specks (clay: sand and straw instead) paint nearly smooth, roller stipple and lap bands, a rare run terracotta sandy clay with grog, streaks from the mould, darker firing to the edges, white lime bloom brick folds and sand on the face, coarse pale mortar without them concrete air bubbles of mixed sizes with a pale rim, cement film, tide marks (board-formed: the wood's grain printed in it) granite, basalt, sandstone, slate, rust, render: below AND AT ARM'S LENGTH (STANDS): clouds, rain runs, a day's edge, salts, dirt in the joints: one broad read, which goes on where the close ones stop. HOW: up to four reads of the one baked relief volume (shading/relief-volume.js), each giving four noises (a height and its three slopes) on a tilted plane through the tile, so no repeat shows; everything else is arithmetic. Heights are under half a millimetre and go through the material's own bump (villa-bump.js): no second normal. Every feature fades where a pixel is larger than it, past 12 mm a pixel the close marks are skipped and past 6 cm all of it. villaMarks(THREE, TSL, { mark, uv, fp, field, d, amount, relief }) -> { colour(c), rough, h } | null uv in metres, fp metres a pixel; field 1 on the unit, 0 in the joint; d metres to the unit's edge
import { reliefVolume, RELIEF_VOLUME, RELIEF_DEPTH } from '../../../shading/relief-volume.js';
import { closeSwitchU } from '../../../shading/close-detail.js'; import { viewLayerOn } from '../../../shading/breakup.js';

const GRAIN = 0, CREASE = 1, PITS = 2, BEADS = 3;
/** the library's materials and the plain surface kinds (villa-surfaces.js), each to its marks */
export const MARK_OF = {
  'stone-limestone': 'limestone', 'stone-travertine': 'travertine', 'stone-sandstone': 'sandstone', 'stone-granite': 'granite', 'stone-basalt': 'basalt', 'stone-slate': 'slate', 'stone-quartzite': 'sandstone', 'stone-split-face': 'sandstone', 'gravel-pea': 'limestone',
  'render-white-silicone': 'render', 'render-lime': 'plaster', 'plaster-venetian': 'venetian', 'plaster-clay': 'clay', 'paint-matte': 'paint',
  'brick-long-handmade': 'brick', 'tile-terracotta': 'terracotta', 'concrete-fair-faced': 'concrete', 'concrete-board-formed': 'boardform', 'concrete-polished': 'polished', microcement: 'venetian', terrazzo: 'polished',
  'concrete-exposed-aggregate': 'concrete', 'concrete-precast-white': 'render', 'concrete-bush-hammered': 'concrete', 'steel-weathering': 'rust',
  'kind:render': 'render', 'kind:concrete': 'boardform', 'kind:panel': 'concrete', 'kind:brick': 'brick', 'kind:stone': 'limestone', 'kind:paving': 'concrete', 'kind:trim': 'limestone', 'kind:roof': 'concrete', 'kind:plaster': 'paint', 'kind:trimInt': 'paint',
};

/** S: vol(p, cell m, family, salt) four noises, about -1 to 1; line(t, at, width m) a thin even line where noise t.x is `at`; see(size m) 1 while a pixel is smaller than it. M and O are the colour (c x M + O), R rough, H height in m */
const MARKS = {
  limestone(S) {
    const g = S.vol(null, 0.0011, GRAIN, 0.1), b = S.vol(null, 0.0075, PITS, 0.37), w = S.vol(null, 0.045, GRAIN, 0.7);
    S.mul(S.v3(1.03, 0.97, 0.88), S.s(0.05, 0.7, w.x).mul(0.8)); S.mul(S.v3(0.91, 0.94, 0.98), S.s(0.1, 0.7, w.y).mul(0.7));   /* warm and cool clouds */
    S.tone(g.x.mul(0.05).add(g.y.mul(0.03)));   /* sugar: pale and grey crystals */
    const shell = S.line(b, 0.42, 0.00055).mul(S.s(0.15, 0.45, b.y)); S.paint(S.v3(0.88, 0.84, 0.75), shell.mul(0.8)); S.mul(0.7, S.line(b, 0.3, 0.00025).mul(S.s(0.2, 0.5, b.y)).mul(0.65));   /* a shell's edge, pale and denser, with its shadow line */
    const pit = S.s(1.25, 1.75, b.x.negate()).mul(S.s(-0.3, 0.1, w.z)).mul(S.see(0.002)); S.mul(0.45, pit.mul(0.8));
    const saw = S.sin(S.p.x.mul(0.34).add(S.p.y.mul(0.94)).mul(2 * Math.PI / 0.0034).add(w.z.mul(2.2))).mul(S.s(0.05, 0.6, w.w)).mul(S.see(0.003)); S.tone(saw.mul(0.025));
    S.rough(g.z.mul(0.05).sub(shell.mul(0.22)).add(saw.mul(0.05)).add(pit.mul(0.2))); S.high(g.x.mul(0.000015).add(saw.mul(0.000025)).sub(pit.mul(0.0004)));
  },
  travertine(S) {
    const band = S.vol([1 / 11, 1], 0.009, GRAIN, 0.2), hole = S.vol([1 / 5, 1], 0.0048, PITS, 0.61), g = S.vol(null, 0.0014, GRAIN, 0.9), open = S.s(-0.15, 0.35, band.y).toVar();
    S.mul(S.v3(0.86, 0.74, 0.58), S.s(0.1, 0.9, band.x).mul(0.62)); S.mul(S.v3(1.1, 1.1, 1.08), S.s(0.2, 0.9, band.x.negate()).mul(0.6)); S.mul(S.v3(0.62, 0.46, 0.32), S.line(band, 0.25, 0.0005).mul(S.s(0, 0.4, band.z)).mul(0.5));   /* cream, ochre and a thin rust line between */
    const h = S.s(0.7, 1.15, hole.x.negate()).mul(open).mul(S.see(0.003)).toVar(), lip = S.s(0.3, 0.7, hole.x.negate()).mul(open).mul(S.one(h));
    S.mul(S.v3(0.3, 0.23, 0.17), h.mul(0.9)); S.mul(S.v3(1.12, 1.1, 1.05), lip.mul(0.5)); S.tone(g.x.mul(0.02));
    S.rough(S.mixf(-0.2, 0.06, open).add(h.mul(0.45)).add(g.y.mul(0.02))); S.high(h.mul(-0.00045));
  },
  sweep(S, k, deep) {   /* a trowel's arcs: each stroke its own centre and turn, fine drag lines along it, polished where the steel pressed; strokes melt into each other where they meet */
    const q = S.p.mul(3.1), col = S.fl(q.x), c = S.fl(q.add(S.v2(0, S.hash(col, 4.2)))), e = q.add(S.v2(0, S.hash(col, 4.2))).sub(c), melt = S.s(0, 0.16, S.min(S.min(e.x, S.one(e.x)), S.min(e.y, S.one(e.y)))).mul(k).toVar(), a = S.hash(c.x, c.y), b = S.hash(c.y.add(7.7), c.x), o = S.p.sub(c.add(S.v2(a.mul(5).sub(2), b.mul(5).sub(3.4))).div(3.1)), r = S.len(o), t = S.vol(S.v2(r, r.mul(0.09).add(S.atan(o.y, o.x).mul(0.05))), 0.0042, CREASE, a);
    const press = S.s(-0.5, 0.8, t.y).toVar(); S.rough(press.sub(0.5).mul(-0.34).add(t.x.mul(0.05)).mul(melt)); S.tone(t.x.mul(-0.034).add(press.sub(0.5).mul(0.075)).mul(melt)); S.high(t.x.mul(melt).mul(0.000026 * deep)); return press;
  },
  plaster(S) {
    MARKS.sweep(S, 1, 1.4); const w = S.vol(null, 0.028, GRAIN, 0.33), f = S.vol(null, 0.0045, PITS, 0.12);
    S.mul(S.v3(1.0, 0.97, 0.91), S.s(0, 0.8, w.y).mul(0.6)); const crack = S.line(w, 0, 0.00022).mul(S.s(0.05, 0.4, w.z)).mul(S.see(0.0018)); S.mul(S.v3(0.5, 0.45, 0.4), crack.mul(0.75));
    const fleck = S.s(1.2, 1.5, f.x.negate()).mul(S.s(-0.3, 0.2, w.w)); S.paint(S.v3(0.93, 0.92, 0.88), fleck.mul(0.85)); S.rough(fleck.mul(0.06)); S.high(crack.mul(-0.00025));
  },
  clay(S) {
    const pr = MARKS.sweep(S, 0.7, 1), g = S.vol(null, 0.0013, GRAIN, 0.5), a = S.fl(S.p.mul(52)), t = S.hash(a.x, a.y).mul(6.2832), l = S.p.mul(52).sub(a).sub(0.5), u = l.x.mul(S.cos(t)).add(l.y.mul(S.sin(t))), v = l.y.mul(S.cos(t)).sub(l.x.mul(S.sin(t))).add(u.mul(u).mul(S.hash(a.y, a.x).sub(0.5))), w = S.vol(null, 0.03, GRAIN, 0.8);
    S.tone(g.x.mul(0.1).add(g.y.mul(0.05))); S.mul(S.v3(1.08, 0.94, 0.8), S.s(0, 0.8, w.x).mul(0.5)); S.mul(0.72, S.s(0.6, 1.1, g.x.negate()).mul(0.6));   /* sand: pale and dark grains */
    const px = S.fp.mul(52), straw = S.one(S.s(0.022, S.add(0.022, px), S.abs(v))).mul(S.one(S.s(0.3, 0.42, S.abs(u)))).mul(S.step(0.52, S.hash(a.x.add(3.1), a.y))).mul(S.see(0.0025)); S.paint(S.v3(0.62, 0.46, 0.2), straw.mul(0.85)); S.mul(0.55, S.one(S.s(0.05, 0.1, S.abs(v.add(0.05)))).mul(S.one(S.s(0.3, 0.42, S.abs(u)))).mul(S.step(0.52, S.hash(a.x.add(3.1), a.y))).mul(S.one(straw)).mul(0.5).mul(S.see(0.0025)));
    const crack = S.line(w, 0, 0.0002).mul(S.s(0.1, 0.5, w.z)).mul(S.see(0.0018)); S.mul(0.5, crack.mul(0.7)); S.rough(straw.mul(-0.2).add(pr.mul(-0.04))); S.high(g.x.mul(0.00003).add(straw.mul(0.0002)).sub(crack.mul(0.0002)));
  },
  venetian(S) { MARKS.sweep(S, 1.2, 0.4); const w = S.vol(null, 0.019, CREASE, 0.4), z = S.vol(null, 0.05, GRAIN, 0.1); S.mul(S.v3(0.88, 0.86, 0.83), S.s(-0.3, 1.1, w.x).mul(0.7)); S.mul(S.v3(1.07, 1.05, 1.0), S.s(0, 0.9, z.x).mul(0.7)); S.rough(w.x.mul(0.07)); },
  paint(S) {
    const st = S.vol(null, 0.0026, BEADS, 0.2), l = S.vol([1, 1 / 9], 0.05, GRAIN, 0.6), run = S.vol([1, 1 / 14], 0.013, PITS, 0.45);
    S.tone(st.x.mul(0.006).add(l.x.mul(0.012))); const lap = S.line(l, 0.3, 0.0016); S.tone(lap.mul(-0.014)); S.rough(l.x.mul(-0.09).add(st.y.mul(0.02)).sub(lap.mul(0.08)));
    const r = S.s(1.5, 1.9, run.x.negate()).mul(S.see(0.006)); S.tone(r.mul(-0.02)); S.rough(r.mul(-0.3)); S.high(st.x.mul(0.000022).add(r.mul(0.00022)));
  },
  render(S) {   /* a scraped mineral render: sharp sand in a pale binder, a float's faint swirl, a grain dragged out here and there */
    const g = S.vol(null, 0.0016, GRAIN, 0.3), a = S.vol(null, 0.0042, PITS, 0.7), w = S.vol(null, 0.03, GRAIN, 0.5), out = S.s(1, 1.4, a.x.negate()); S.tone(g.x.mul(0.075).add(g.y.mul(0.03)).add(w.x.mul(0.03)));
    S.mul(0.6, out.mul(0.75)); S.rough(g.y.mul(0.05).add(out.mul(0.05))); S.high(g.x.mul(0.00007).sub(out.mul(0.0003)));
  },
  terracotta(S) {
    const g = S.vol(null, 0.0019, PITS, 0.15), m = S.vol([1 / 10, 1], 0.0034, CREASE, 0.55), w = S.vol(null, 0.024, GRAIN, 0.85), edge = S.d ? S.one(S.s(0.004, 0.05, S.d)) : S.f(0), grog = S.s(0.95, 1.35, g.x.negate()), dark = S.s(-0.1, 0.1, w.z);
    S.tone(g.y.mul(0.05).add(g.z.mul(0.03))); S.paint(S.v3(0.17, 0.06, 0.03), grog.mul(dark).mul(0.75)); S.paint(S.v3(0.7, 0.46, 0.28), grog.mul(S.one(dark)).mul(0.8));   /* grog: crumbs of ground tile, dark here, buff there */
    S.mul(S.v3(0.8, 0.66, 0.58), S.s(0.1, 1.1, m.x.negate()).mul(0.75)); S.mul(S.v3(1.14, 1.07, 0.98), S.s(0.3, 1.2, m.x).mul(0.6)); S.mul(S.v3(0.6, 0.43, 0.38), edge.mul(0.55).add(S.s(0.1, 1.2, w.x).mul(0.45)));
    const bloom = S.s(-0.3, 1.5, w.x.negate().add(g.x.mul(0.1)).add(g.y.mul(0.1)).add(m.x.mul(0.2))).toVar(); S.paint(S.v3(0.74, 0.64, 0.55), bloom.mul(0.6)); S.rough(bloom.mul(0.22).add(m.x.mul(0.05))); S.high(m.x.mul(0.00005).add(g.x.mul(0.000015)));
  },
  brick(S) {
    const f = S.field ?? S.f(1), g = S.vol(null, 0.0021, PITS, 0.25), c = S.vol([1 / 3, 1], 0.012, CREASE, 0.7), mo = S.one(f), sand = S.s(0.85, 1.25, g.x.negate()), ds = S.s(-0.05, 0.1, c.z);
    const fold = S.s(0.55, 0.92, c.x.negate()).mul(f).toVar(), lip = S.s(0.1, 0.55, c.x.negate()).mul(S.one(fold)).mul(f); S.mul(S.v3(0.34, 0.27, 0.26), fold.mul(0.85)); S.mul(S.v3(1.2, 1.12, 1.05), lip.mul(0.4));   /* where the clay folded as it was thrown in the mould */
    S.mul(S.v3(1.3, 1.08, 0.88), S.s(0.05, 0.9, c.y).mul(f).mul(0.3)); S.mul(S.v3(0.55, 0.54, 0.64), S.s(0.05, 0.9, c.y.negate()).mul(f).mul(0.4)); S.tone(g.y.mul(S.mixf(0.12, 0.05, f)));   /* flashed orange to smoke blue */
    S.paint(S.v3(0.66, 0.56, 0.43), S.s(0.6, 1.05, g.x.negate()).mul(f).mul(0.75)); S.paint(S.v3(0.08, 0.07, 0.065), sand.mul(mo).mul(ds).mul(0.8)); S.paint(S.v3(0.74, 0.7, 0.62), sand.mul(mo).mul(S.one(ds)).mul(0.8));   /* moulding sand on the face; the mortar's own coarse sand */
    S.rough(fold.mul(0.05).sub(S.s(0.05, 0.8, c.y.negate()).mul(f).mul(0.25))); S.high(c.x.mul(f).mul(0.0001).sub(fold.mul(0.0003)).add(sand.mul(mo).mul(0.00016)));
  },
  bubbles(S, gate, k = 1) { const a = S.vol(null, 0.0052, PITS, 0.35), on = S.s(-0.2, 0.25, gate), h = S.s(1.15, 1.45, a.x.negate()).mul(on).mul(S.see(0.002)).toVar(), rim = S.s(0.75, 1.1, a.x.negate()).mul(on).mul(S.one(h)); S.mul(0.34, h.mul(0.92)); S.tone(rim.mul(0.07 * k)); S.rough(h.mul(0.25)); S.high(h.mul(-0.00045)); return a; },
  tide(S, k = 1, torn = null) {   /* where water stood and dried: a dark rim that fades inward, its edge frayed */
    const t = S.vol([1, 1 / 2.4], 0.13, GRAIN, 0.75), f = torn ?? S.vol(null, 0.0036, GRAIN, 0.05), x = t.x.add(f.x.mul(0.022)).toVar(), wet = S.s(0.3, 0.335, x), rim = wet.mul(S.one(S.s(0.32, 0.6, x))); S.mul(S.v3(0.92, 0.92, 0.91), wet.mul(0.8 * k)); S.mul(S.v3(0.8, 0.79, 0.77), rim.mul(0.45 * k)); S.rough(wet.mul(-0.08 * k)); t.f = f; return t; },
  concrete(S) { const t = MARKS.tide(S), f = t.f; S.tone(f.x.mul(0.028)); S.mul(S.v3(0.87, 0.885, 0.91), S.s(0.1, 0.9, f.y).mul(0.45)); S.mul(S.v3(1.07, 1.06, 1.03), S.s(0, 0.9, t.z).mul(0.7)); S.rough(f.y.mul(0.05).add(t.y.mul(0.08))); MARKS.bubbles(S, t.w.add(0.15)); },
  boardform(S) {
    const w = S.vol([1 / 13, 1], 0.0027, CREASE, 0.4); S.mul(S.v3(0.8, 0.79, 0.78), S.s(0.1, 1.3, w.x.negate()).mul(0.7)); S.tone(S.s(0.4, 1.4, w.x).mul(0.09)); S.rough(w.x.mul(0.05)); S.high(w.x.mul(0.00011)); const t = MARKS.tide(S, 0.8, w); MARKS.bubbles(S, t.w.sub(0.15), 0.9);
  },
  polished(S) { const f = S.vol(null, 0.012, GRAIN, 0.4), g = S.vol([1, 1 / 9], 0.003, CREASE, 0.6); S.tone(f.x.mul(0.03)); S.rough(f.y.mul(0.06).add(S.line(g, 0, 0.00012).mul(S.s(0.3, 0.7, g.y)).mul(0.14))); },
  sandstone(S) { const g = S.vol(null, 0.0011, GRAIN, 0.2), b = S.vol([1 / 9, 1], 0.007, GRAIN, 0.6), q = S.vol(null, 0.0024, PITS, 0.45), quartz = S.s(1, 1.35, q.x.negate()); S.mul(S.v3(0.78, 0.62, 0.46), S.s(-0.2, 1, b.x).mul(0.7)); S.mul(S.v3(0.62, 0.44, 0.34), S.line(b, 0.1, 0.0006).mul(S.s(0, 0.5, b.y)).mul(0.6)); S.tone(g.x.mul(0.1)); S.paint(S.v3(0.82, 0.78, 0.7), quartz.mul(0.7)); S.rough(quartz.mul(-0.35)); S.high(g.x.mul(0.00004)); },
  granite(S) { const a = S.vol(null, 0.0052, BEADS, 0.3), b = S.vol(null, 0.0021, GRAIN, 0.8), c = S.vol(null, 0.0033, PITS, 0.55), mica = S.s(0.95, 1.2, c.x.negate()); S.mul(S.v3(1.9, 1.8, 1.72), S.s(0.1, 0.5, a.x.add(b.x.mul(0.35)))); S.mul(S.v3(0.5, 0.5, 0.53), S.s(0.2, 0.6, a.x.negate().add(b.x.mul(0.35)))); S.paint(S.v3(0.21, 0.19, 0.18), S.s(0.6, 1, b.x.add(a.x.mul(0.3))).mul(0.6)); S.mul(0.16, mica.mul(0.9));   /* feldspar pale, quartz grey, mica black and bright */ S.rough(mica.mul(-0.2).add(b.y.mul(0.05))); },
  basalt(S) { const a = S.vol(null, 0.0038, PITS, 0.3), w = S.vol(null, 0.02, GRAIN, 0.6), g = S.vol(null, 0.0012, GRAIN, 0.1), h = S.s(1.25, 1.6, a.x.negate()).mul(S.s(-0.2, 0.7, w.x)); S.mul(0.35, h.mul(0.9)); S.tone(w.x.mul(0.07).add(g.x.mul(0.07))); S.rough(h.mul(0.2).add(w.x.mul(-0.08))); S.high(h.mul(-0.00035)); },
  slate(S) { const a = S.vol([1 / 3, 1], 0.022, CREASE, 0.3), g = S.vol([1 / 5, 1], 0.0016, GRAIN, 0.7), step = S.line(a, 0, 0.0007).mul(S.s(-0.1, 0.4, a.y)); S.mul(S.v3(0.6, 0.62, 0.66), step.mul(0.7)); S.mul(S.v3(0.9, 0.96, 1.08), S.s(0, 0.8, a.z).mul(0.6)); S.mul(S.v3(1.2, 0.92, 0.7), S.s(0.5, 1, a.w).mul(0.6)); S.tone(g.x.mul(0.06)); S.rough(g.y.mul(0.08).sub(S.s(0, 0.8, a.z).mul(0.15))); S.high(a.x.mul(0.0002).sub(step.mul(0.0002))); },
  rust(S) {   /* violet-black scale through brown to orange powder, one ramp drawn down the sheet by the rain, torn by the grain */
    const a = S.vol(null, 0.0024, PITS, 0.25), g = S.vol(null, 0.0013, GRAIN, 0.65), w = S.vol([1, 1 / 2.6], 0.019, GRAIN, 0.4), pit = S.s(0.9, 1.3, a.x.negate()), x = w.x.add(g.x.mul(0.35)).add(a.y.mul(0.5)).toVar();
    S.paint(S.v3(0.1, 0.038, 0.035), S.one(S.s(-1.1, -0.1, x)).mul(0.8)); S.paint(S.v3(0.58, 0.2, 0.04), S.s(0, 1, x).mul(0.65)); S.paint(S.v3(0.72, 0.36, 0.1), S.s(0.7, 1.5, x).mul(0.6));
    S.paint(S.v3(0.045, 0.02, 0.018), pit.mul(0.8)); S.tone(g.x.mul(0.1)); S.rough(S.one(S.s(-1.1, -0.1, x)).mul(-0.28)); S.high(g.x.mul(0.00003).sub(pit.mul(0.00025)));
  },
};

/*
 * WHAT A WALL IS AT ARM'S LENGTH AND ACROSS A ROOM: one more read, 14 cm wide and drawn out down the wall, for what weather, water and hands do to a whole piece: each material's own again. It carries on
 * where the close marks have faded (12 mm a pixel) and goes at 6 cm a pixel, so a wall is never blank between the two. t: four noises; S.d (metres to the unit's edge) where a material has units
 */
const joints = (S, t, c, a) => { if (S.d) S.mul(c, S.one(S.s(0.001, 0.014, S.d)).mul(S.s(-0.4, 0.5, t.w)).mul(a)); };
const STANDS = {
  wall(S, t, k = 1) {   /* lime and clay dry in clouds; a day's work ends in a soft line; the damp keeps some of it dark and close */
    S.mul(S.v3(0.86, 0.83, 0.78), S.s(-0.1, 0.9, t.x).mul(0.55 * k)); S.mul(S.v3(1.09, 1.08, 1.06), S.s(-0.1, 0.9, t.x.negate()).mul(0.6 * k)); const day = S.line(t, 0.12, 0.0016).mul(S.s(0, 0.5, t.y)); S.mul(0.86, day.mul(0.7 * k)); S.rough(t.z.mul(0.08 * k)); },
  plaster: (S, t) => STANDS.wall(S, t), clay: (S, t) => STANDS.wall(S, t, 1.1), venetian: (S, t) => STANDS.wall(S, t, 0.8), render: (S, t) => { STANDS.wall(S, t, 0.55); STANDS.rain(S, t, 0.4); },
  paint(S, t) { S.tone(t.x.mul(0.012)); S.rough(t.y.mul(0.07)); },
  rain(S, t, k = 1) { const run = S.s(0, 1, t.x); S.mul(S.v3(0.76, 0.76, 0.75), run.mul(0.75 * k)); S.mul(S.v3(1.12, 1.12, 1.1), S.s(0, 1, t.x.negate()).mul(0.7 * k)); S.rough(run.mul(-0.05 * k)); },   /* washed pale, run dark */
  concrete: (S, t) => STANDS.rain(S, t, 0.85), boardform: (S, t) => STANDS.rain(S, t, 0.8), polished(S, t) { S.tone(t.x.mul(0.05)); S.rough(t.y.mul(0.07)); },
  limestone(S, t) { S.mul(S.v3(1.06, 1.0, 0.9), S.s(0, 0.8, t.x).mul(0.8)); S.mul(S.v3(0.88, 0.9, 0.93), S.s(0, 0.8, t.x.negate()).mul(0.75)); joints(S, t, S.v3(0.62, 0.58, 0.52), 0.75); S.rough(t.z.mul(0.05)); },
  travertine(S, t) { S.mul(S.v3(0.95, 0.82, 0.68), S.s(0, 1, t.x).mul(0.65)); S.mul(S.v3(1.1, 1.12, 1.12), S.s(0, 0.8, t.x.negate()).mul(0.6)); joints(S, t, S.v3(0.6, 0.52, 0.42), 0.7); S.rough(t.z.mul(0.06)); },   /* iron let in here, bleached there */
  sandstone(S, t) { S.mul(S.v3(0.86, 0.66, 0.48), S.s(0, 0.9, t.x).mul(0.6)); S.mul(S.v3(1.12, 1.1, 1.05), S.s(0, 0.9, t.x.negate()).mul(0.6)); joints(S, t, S.v3(0.6, 0.5, 0.42), 0.6); },
  granite(S, t) { S.tone(t.x.mul(0.07)); S.rough(t.y.mul(0.06)); }, basalt(S, t) { S.tone(t.x.mul(0.12)); S.mul(S.v3(1.25, 1.22, 1.15), S.s(0.4, 0.8, t.y).mul(0.5)); joints(S, t, S.v3(1.4, 1.35, 1.25), 0.5); }, slate(S, t) { S.mul(S.v3(0.8, 0.88, 1.02), S.s(0, 0.9, t.x).mul(0.7)); S.mul(S.v3(1.2, 1.02, 0.86), S.s(0.1, 0.9, t.x.negate()).mul(0.7)); },
  brick(S, t) { const salt = S.s(0.3, 0.9, t.x); S.paint(S.v3(0.62, 0.56, 0.5), salt.mul(S.s(-0.3, 0.6, t.y)).mul(0.3)); S.mul(S.v3(0.62, 0.6, 0.62), S.s(0.1, 0.9, t.x.negate()).mul(0.6)); S.mul(S.v3(1.18, 1.04, 0.94), S.s(0, 0.8, t.z).mul(0.5)); S.rough(salt.mul(0.08)); },   /* salts drawn out to bloom, soot where the rain never reaches */
  terracotta(S, t) { S.mul(S.v3(0.72, 0.6, 0.56), S.s(0.1, 0.9, t.x).mul(0.55)); S.mul(S.v3(1.12, 1.08, 1.02), S.s(0, 0.9, t.x.negate()).mul(0.6)); S.rough(t.y.mul(0.07)); },
  rust(S, t) { S.mul(S.v3(0.66, 0.56, 0.54), S.s(-0.2, 1, t.x).mul(0.7)); S.mul(S.v3(1.25, 1.18, 1.05), S.s(-0.2, 1, t.x.negate()).mul(0.7)); S.rough(t.y.mul(0.05)); },
};
/** what the standing marks take or give on average, given back the same way */
export const STAND_MEAN = { limestone: [1.01, 1.01, 1.02], sandstone: [1.01, 1.025, 1.05], basalt: [0.97, 0.97, 0.98], rust: [1.02, 1.03, 1.05], terracotta: [1.01, 1.01, 1.02], concrete: [1.01, 1.01, 1.01], boardform: [1.01, 1.01, 1.01] };

/*
 * what each set of marks takes from the wall's average colour, given back, so a wall keeps its colour as you walk to it; a fourth number is the
 * pixel size in metres at which fine marks have faded and there is nothing left to give back
 */
export const MEAN = { limestone: [1.014, 1.012, 1.009], venetian: [1.018, 1.023, 1.033], rust: [1.041, 1.074, 1.113, 0.007], travertine: [1.018, 1.034, 1.054, 0.006], clay: [0.996, 1.01, 1.034], sandstone: [1.059, 1.099, 1.136, 0.004], granite: [0.925, 0.94, 0.95, 0.0022], brick: [1.02, 1.037, 1.039], terracotta: [1.022, 0.927, 0.838], slate: [1.003, 1.041, 1.054], concrete: [1.01, 1.013, 1.022], boardform: [1.015, 1.016, 1.019], plaster: [1.006, 1.014, 1.03] };
export function villaMarks(THREE, TSL, { mark, uv, fp, field = null, d = null, amount, relief }) {
  const build = MARKS[mark]; if (!build) return null;
  const { Fn, If, vec2, vec3, vec4, float, floor, fract, clamp, mix, smoothstep, step, length, max, abs, sin, cos, atan } = TSL, steep = new Map(), tex = reliefVolume(THREE), n = RELIEF_VOLUME.size, on = amount.mul(closeSwitchU(TSL)).mul(viewLayerOn(TSL));
  const run = Fn(() => {
    /* everything with a screen derivative in it is held before the branch: a derivative inside a branch the pixels disagree on is not allowed (WGSL derivative uniformity) */
    const fpH = float(fp).toVar('vmFp'), fieldH = field ? float(field).toVar('vmField') : null, dH = d ? float(d).toVar('vmD') : null;
    const M = vec3(1).toVar('vmM'), O = vec3(0).toVar('vmO'), Z = vec3(0).toVar('vmZ');   /* Z: roughness, height, spare */
    const stand = STANDS[mark], p = vec2(uv).toVar('vmP');
    If(on.greaterThan(0.001).and(fpH.lessThan(stand ? 0.06 : 0.012)), () => {
      const see = (s) => float(1).sub(smoothstep(0.35, 1, fpH.div(s)));
      const S = { p, fp: fpH, field: fieldH, d: dH, see, f: float, v2: vec2, v3: vec3, len: length, sin, cos, abs, atan, step, min: TSL.min, fl: floor, add: (a, b) => float(a).add(b), one: (x) => float(1).sub(x), s: (a, b, x) => smoothstep(a, b, x), mixf: (a, b, t) => mix(float(a), float(b), t),
        hash: (a, b) => fract(sin(float(a).mul(127.1).add(float(b).mul(311.7))).mul(43758.5453)),
        /* q: null the wall's metres, [x, y] stretched (1/9: nine times longer that way), or a point */
        vol(q, cell, fam, salt) { const st = Array.isArray(q) ? q : [1, 1], u = (q?.isNode ? q : p.mul(vec2(st[0], st[1]))).div(cell * 4).toVar(), r = vec3(u.x.mul(0.8).sub(u.y.mul(0.6)), u.x.mul(0.36).add(u.y.mul(0.48)), u.x.mul(0.48).add(u.y.mul(0.64))).add(vec3(float(salt), float(salt).mul(1.7), float(salt).mul(2.3))).toVar(); const t = TSL.texture3D(tex, vec3(r.xy, fract(r.z).mul(n).add(1 + fam * (n + 2)).div(RELIEF_DEPTH))).level(0).toVar(), out = vec4(t.x, t.yzw.div(3.6)).mul(float(1).sub(smoothstep(0.2, 0.6, fpH.div(cell)))).toVar(); steep.set(out, { t, st, cell }); return out; },
        /* the distance to where a noise has a value is the difference over its slope along the wall (the volume holds the slope): a line of one width, in metres, wherever it runs, never thinner than a pixel (then paler) */
        line(v, at, w) { const { t, st, cell } = steep.get(v), g = max(length(vec2(t.y.mul(0.8).add(t.z.mul(0.36)).add(t.w.mul(0.48)).mul(st[0]), t.z.mul(0.48).add(t.w.mul(0.64)).sub(t.y.mul(0.6)).mul(st[1]))), 0.4).div(cell * 4), dist = abs(t.x.sub(at)).div(g), ww = max(float(w * 0.5), fpH.mul(0.35)).toVar(); return float(1).sub(smoothstep(ww, ww.add(fpH.mul(0.7)), dist)).mul(clamp(float(w * 0.5).div(ww).mul(1.4), 0, 1)).mul(see(cell)); },
        tone: (x) => { M.mulAssign(float(1).add(x)); }, mul: (m, a) => { const k = mix(vec3(1), vec3(m), a).toVar(); M.mulAssign(k); O.mulAssign(k); }, paint: (c, a) => { const k = clamp(a, 0, 1).toVar(); M.mulAssign(float(1).sub(k)); O.assign(mix(O, vec3(c), k)); },
        rough: (x) => { Z.x.addAssign(x); }, high: (x) => { Z.y.addAssign(x); } };
      If(fpH.lessThan(0.012), () => {
      build(S); if (MEAN[mark]) { const [r, g, b, gone] = MEAN[mark], back = gone ? mix(vec3(r, g, b), vec3(1), smoothstep(gone * 0.3, gone, fpH)).toVar() : vec3(r, g, b); M.mulAssign(back); O.mulAssign(back); } const k = clamp(on, 0, 2).mul(float(1).sub(smoothstep(0.006, 0.012, fpH))); M.assign(max(mix(vec3(1), M, k), 0)); O.mulAssign(k); Z.assign(vec3(Z.x.mul(k), Z.y.mul(k).mul(relief), 0));
      });
      if (stand) { const M1 = M.toVar(), O1 = O.toVar(), z1 = Z.x.toVar(), t = S.vol([1, 1 / 2.6], 0.14, GRAIN, 0.27); M.assign(vec3(1)); O.assign(vec3(0)); Z.x.assign(0); stand(S, t); const m = STAND_MEAN[mark]; if (m) { M.mulAssign(vec3(...m)); O.mulAssign(vec3(...m)); }
        /* weather comes in places, not everywhere: a metre-wide field (arithmetic, no read), its edge torn by the marks themselves, says where; without it the 14 cm marks are even spots across a room */
        const q = p.mul(vec2(1.15, 0.8)).add(t.yz.mul(0.16)).toVar(), c = floor(q).toVar(), e = q.sub(c).toVar(), w = e.mul(e).mul(vec2(3).sub(e.mul(2))).toVar(), h = (a, b) => S.hash(c.x.add(a), c.y.add(b)), where = smoothstep(0.32, 0.78, mix(mix(h(0, 0), h(1, 0), w.x), mix(h(0, 1), h(1, 1), w.x), w.y));
        const k = clamp(on, 0, 2).mul(where.mul(0.9).add(0.22)).mul(float(1).sub(smoothstep(0.03, 0.06, fpH))).toVar(); M.assign(max(mix(vec3(1), M, k), 0)); O.mulAssign(k); O.addAssign(O1.mul(M)); M.mulAssign(M1); Z.x.assign(Z.x.mul(k).add(z1)); }
    });
    return TSL.mat3(M, O, Z);
  });
  const r = run().toVar('villaMarks'); return { colour: (c) => c.mul(r.element(0)).add(r.element(1)), rough: r.element(2).x, h: r.element(2).y };
}
