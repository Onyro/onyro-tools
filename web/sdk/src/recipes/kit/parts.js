// Pure JavaScript on the hard-surface kit's Part (sdk/src/recipes/hard/kit.js): it runs in a Worker, in Node and in the page. Every part has knobs (a schema like every recipe's), tags by function word, and writes itself into a Part in metres, standing on y = 0. Pipes and railings follow a path: a 3D polyline, or a curve of the curve recipe (curve.js) drawn in plan. KIT_PARTS[id] = { label, tags, schema, path?, build(b, P, x) } x = { label (the Part label for every face), sides(n) (segments at this detail), path ([[x, y, z],...] or null) } kitInto(b, id, params, { label, labels, lod, path, attrs }) writes the part into a Part (the component op 'kit', the building grammar and the hull's fittings use it). lod 0 hero, 1 mid, 2 low, 3 a flat card; labels { frame, body, glass, metal, accent, accent2, stain } gives each role of a detail part its own Part label; attrs (a store reader or { age, wet, damage, care }) fills the knobs of the same names buildKitPart(id, params, o) -> Part.finish() kitDefaults(id), validateKit(id, params), pathOf(P, path) The three.js side (instanced, one draw per part type): kit/kit.js createKit.
import { Part, T, P as LAB } from '../hard/kit.js';

import { clamp, add, sub, mul, dot, len, unit, cross, UP, HALF_PI, D2R, num, int, bar, turn, drum, block, basis, sidesOf, along, plate, fillet, collar, route, pathOf } from './shapes.js';
import { DETAIL_PARTS, COMMON, ROLE, railingStyle, stainsInto, attrsOf, wearOf, varier, cube } from './detail.js';
// the masonry wall system: brick, coursed stone, ashlar, rubble, dry-stone and flint along a route
import { WALL_PART } from './masonry.js';
// the stone family for the ground: grit, pebbles, cobbles, rubble, fallen wall stones and boulders, one part with a size ladder (kit/stones.js)
import { STONES_PART } from './stones.js';
export { pathOf, attrsOf, ROLE };

// ------------------------------------------------------------------------------------------------ the parts
export const KIT_PARTS = {
  pipe: {
    label: 'Pipe run', path: true, tags: ['pipe', 'pipework', 'pipeline', 'piping', 'duct', 'conduit', 'elbow', 'flange', 'pipe rack', 'industrial', 'maritime', 'refinery', 'factory'],
    desc: 'A pipe along a route with rounded elbows at every corner, flanged joints, risers from the ground and support posts under horizontal runs.',
    schema: {
      radius: num(0.09, 'pipe radius', 0.01, 1.5, 'm'), bend: num(1.5, 'elbow bend radius in pipe diameters', 0.6, 6),
      flange: num(1.45, 'flange radius over the pipe radius (1: no flanges)', 1, 2.2), flangeEvery: num(6, 'a flanged joint along straight runs every so many metres (0: only at elbows and ends)', 0, 40, 'm'),
      supportEvery: num(3, 'a support post to the ground under horizontal runs every so many metres (0: none)', 0, 20, 'm'),
      elevation: num(1.4, 'height of a route drawn in plan', 0, 30, 'm'), riseStart: int(1, 'a riser from the ground at the start (0 or 1)', 0, 1), riseEnd: int(1, 'a riser down to the ground at the end (0 or 1)', 0, 1),
      sides: int(12, 'segments round the pipe', 6, 24),
      route: route([[0, 0, 1], [4, 0, 1], [4, 3, 1], [8, 3, 1]], 'the route in plan, in metres (sharp points make elbows)'),
    },
    build(b, P, x) {
      let pts = pathOf(P, x.path); const r = P.radius;
      if (!x.path) { if (P.riseStart && pts[0][1] > r * 3) pts = [[pts[0][0], 0, pts[0][2]], ...pts]; const e = pts[pts.length - 1]; if (P.riseEnd && e[1] > r * 3) pts = [...pts, [e[0], 0, e[2]]]; }
      const f = fillet(pts, P.bend * 2 * r, x);
      b.tube({ pts: f.pts, r, sides: x.sides(P.sides), caps: true, part: x.label, crease: 0.3 });
      if (P.flange > 1.02) {
        const fw = r * 0.5, fr = r * P.flange; for (const j of f.joints) collar(b, j.p, j.t, fr, fw, x);
        if (P.flangeEvery > 0) for (let i = 0; i < pts.length - 1; i++) { const d = len(sub(pts[i + 1], pts[i])), n = Math.floor(d / P.flangeEvery), t = unit(sub(pts[i + 1], pts[i])); for (let k = 1; k <= n; k++) { const at = (k * d) / (n + 1); if (at > P.bend * 2 * r * 1.5 && d - at > P.bend * 2 * r * 1.5) collar(b, add(pts[i], mul(t, at)), t, fr, fw, x); } }
      }
      if (P.supportEvery > 0) for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], c = pts[i + 1], t = unit(sub(c, a)); if (Math.abs(t[1]) > 0.3) continue;
        const d = len(sub(c, a)), n = Math.floor(d / P.supportEvery), sd = unit(cross(UP, t));
        for (let k = 1; k <= n; k++) { const p = add(a, mul(t, (k * d) / (n + 1))), y = p[1] - r * 1.25; if (y < 0.2) continue; const pr = clamp(r * 0.55, 0.02, 0.2);
          bar(b, [p[0], 0, p[2]], [p[0], y, p[2]], pr, x, 8); bar(b, add([p[0], y, p[2]], mul(sd, -r * 1.6)), add([p[0], y, p[2]], mul(sd, r * 1.6)), pr * 0.8, x, 8); block(b, [pr * 4, 0.03, pr * 4], [p[0], 0.015, p[2]], x); }
      }
    },
  },
  railing: {
    label: 'Railing', path: true, tags: ['railing', 'handrail', 'guardrail', 'rail', 'guard rail', 'balustrade', 'stanchion', 'bulwark', 'fence', 'deck rail', 'maritime', 'industrial'],
    desc: 'Stanchions and rails along a route; a solid bulwark plate under them with stays behind it, and a kick plate, as knobs.',
    schema: {
      height: num(1.1, 'top rail height', 0.3, 2.5, 'm'), rails: int(3, 'number of rails', 1, 6), postSpacing: num(1.6, 'stanchion spacing', 0.3, 5, 'm'),
      postRadius: num(0.026, 'stanchion radius', 0.008, 0.1, 'm'), railRadius: num(0.02, 'rail radius', 0.006, 0.08, 'm'), topRail: num(1.25, 'top rail radius over the rail radius', 1, 2.5),
      toe: num(0, 'kick plate height (0: none)', 0, 0.3, 'm'), bulwark: num(0, 'solid bulwark plate height under the rails (0: none)', 0, 2, 'm'), plate: num(0.02, 'bulwark thickness', 0.005, 0.25, 'm'),
      stays: int(0, 'stays behind the bulwark at every other stanchion (0 or 1)', 0, 1),
      style: { type: 'enum', default: 'stanchion', options: ['stanchion', 'wrought', 'timber', 'tube'], desc: 'stanchion (a ship\'s posts and rails), wrought (iron balusters, finials and scrolls), timber (posts, flat rails, balusters), tube (stainless posts, a round top rail, cable infill)' },
      spacing: num(0.12, 'baluster spacing (wrought and timber)', 0.05, 0.4, 'm'), barSize: num(0.014, 'baluster side (wrought) or post width (timber)', 0.006, 0.05, 'm'), finial: int(1, 'finials on the posts (wrought, 0 or 1)', 0, 1), scroll: int(1, 'a scroll in every second bay (wrought, 0 or 1)', 0, 1),
      route: route([[0, 0], [4, 0.5], [8, 0]], 'the route in plan, in metres; the bulwark thickens to the left of travel'),
    },
    build(b, P, x) {
      const pts = pathOf(P, x.path), A = along(pts, P.postSpacing), yb = P.bulwark, top = Math.max(P.height, yb), V = varier(P), D = wearOf(P).D;
      if (P.style !== 'stanchion' || x.card) { railingStyle(b, P, x, pts); return; }
      if (yb > 0) { plate(b, pts, 0, yb, P.plate, x); if (P.stays) A.pts.forEach((q, k) => { if (k % 2 || k === 0 || k === A.pts.length - 1) return; const s = unit(cross(UP, [q.t[0], 0, q.t[2]])); b.push(basis(unit([q.t[0], 0, q.t[2]]), UP, s, add(q.p, mul(s, P.plate)))); stayShape(b, yb * 0.9, yb * 0.55, 0.012 + P.plate * 0.4, x); b.pop(); }); }
      if (P.toe > 0) plate(b, pts, yb, P.toe, 0.008, x);
      if (top - yb > 0.08) {
        A.pts.forEach((q, k) => { if (D > 0 && V.h(100 + k) < D * 0.4) return; bar(b, add(q.p, [0, yb, 0]), add(q.p, [0, top + P.railRadius, 0]), P.postRadius, x, 8); });
        for (let k = 1; k <= P.rails; k++) { const y = yb + ((top - yb) * k) / P.rails, r = k === P.rails ? P.railRadius * P.topRail : P.railRadius; b.tube({ pts: pts.map((p) => [p[0], p[1] + y, p[2]]), r, sides: x.sides(8), caps: true, part: x.label, crease: 0.5 }); }
      }
    },
  },
  ladder: {
    label: 'Ladder', tags: ['ladder', 'rungs', 'access ladder', 'cage ladder', 'step ladder', 'climb', 'maritime', 'industrial'],
    desc: 'A steel ladder: flat-bar stiles and round rungs, stiles that run on above the top, a safety cage and a lean, as knobs. Climbing face +z, the wall behind at -z.',
    schema: {
      height: num(3, 'height', 0.4, 40, 'm'), width: num(0.45, 'width between stiles', 0.25, 1.2, 'm'), rungSpacing: num(0.28, 'rung spacing', 0.18, 0.5, 'm'),
      rungRadius: num(0.016, 'rung radius', 0.006, 0.04, 'm'), stile: num(0.065, 'stile depth', 0.02, 0.15, 'm'), extend: num(0, 'stiles above the top rung (a handhold at a landing)', 0, 1.5, 'm'),
      cage: int(0, 'a safety cage above 2.3 m (0 or 1)', 0, 1), lean: num(0, 'lean back toward the wall', 0, 75, 'deg'),
    },
    build(b, P, x) {
      const H = P.height, w = P.width / 2, st = P.stile; b.push(T.rotX(-P.lean * D2R));
      for (const s of [-1, 1]) block(b, [0.016 + st * 0.15, H + P.extend, st], [s * w, (H + P.extend) / 2, 0], x, 0.004);
      for (let y = 0.2; y <= H - 0.05; y += P.rungSpacing) bar(b, [-w, y, 0], [w, y, 0], P.rungRadius, x, 6);
      if (P.cage && H > 2.6) {
        const y0 = 2.3, y1 = H + P.extend, rx = w + 0.14, rz = 0.72, arc = (y) => Array.from({ length: 9 }, (_, k) => { const a = (Math.PI * k) / 8; return [rx * Math.cos(a), y, rz * Math.sin(a)]; });
        for (let y = y0; y <= y1 + 1e-3; y += 0.9) b.tube({ pts: arc(y), r: 0.012, sides: x.sides(6), caps: true, part: x.label });
        for (const a of [0.35, 0.95, 1.57, 2.19, 2.79]) bar(b, [rx * Math.cos(a), y0, rz * Math.sin(a)], [rx * Math.cos(a), y1, rz * Math.sin(a)], 0.01, x, 5);
      }
      b.pop();
    },
  },
  stay: {
    label: 'Stay bracket', tags: ['stay', 'bracket', 'gusset', 'knee', 'brace', 'coaming stay', 'bulwark stay', 'maritime', 'industrial'],
    desc: 'A triangular plate bracket against a wall (the wall at z = 0, the bracket out along +z): coaming and bulwark stays.',
    schema: { height: num(1, 'height up the wall', 0.1, 6, 'm'), depth: num(0.8, 'reach out from the wall', 0.05, 4, 'm'), thickness: num(0.03, 'plate thickness', 0.005, 0.12, 'm') },
    build(b, P, x) { stayShape(b, P.height, P.depth, P.thickness, x); },
  },
  gooseneck: {
    label: 'Gooseneck vent', tags: ['vent', 'gooseneck', 'air pipe', 'breather', 'ventilator', 'air vent', 'maritime', 'industrial'],
    desc: 'A gooseneck air pipe: a riser, a half bend and a downturned outlet with its float housing.',
    schema: { height: num(0.9, 'riser height', 0.2, 4, 'm'), radius: num(0.1, 'pipe radius', 0.02, 0.4, 'm'), bend: num(0.22, 'bend radius', 0.06, 1, 'm'), drop: num(0.25, 'outlet length', 0.05, 1, 'm') },
    build(b, P, x) {
      const h = P.height, rb = P.bend, pts = [[0, 0, 0], [0, h * 0.5, 0], [0, h, 0]];
      for (let k = 1; k <= 8; k++) { const a = Math.PI - (Math.PI * k) / 8; pts.push([rb + rb * Math.cos(a), h + rb * Math.sin(a), 0]); }
      pts.push([2 * rb, h - P.drop, 0]);
      b.tube({ pts, r: P.radius, sides: x.sides(12), caps: true, part: x.label, crease: 0.3 });
      bar(b, [2 * rb, h - P.drop * 0.55, 0], [2 * rb, h - P.drop - P.radius * 0.6, 0], P.radius * 1.55, x, 12);
      drum(b, P.radius * 1.9, 0, 0.03, x, 16);
    },
  },
  mushroom: {
    label: 'Mushroom vent', tags: ['vent', 'mushroom vent', 'ventilator', 'air vent', 'cowl', 'maritime', 'industrial'],
    desc: 'A mushroom ventilator: a stem on a flange under a domed cap.',
    schema: { height: num(0.8, 'height to the cap', 0.2, 3, 'm'), stem: num(0.18, 'stem radius', 0.04, 0.8, 'm'), cap: num(0.43, 'cap radius', 0.1, 1.6, 'm') },
    build(b, P, x) {
      const h = P.height, s = P.stem, c = Math.max(P.cap, s * 1.3);
      turn(b, [[0, 0], [s * 1.35, 0], [s * 1.35, 0.03], [s, 0.06], [s, h - 0.05], [c, h - 0.04], [c, h], [c * 0.86, h + c * 0.18], [c * 0.5, h + c * 0.3], [0, h + c * 0.34]], x, 18);
    },
  },
  bollard: {
    label: 'Bollard', tags: ['bollard', 'bitt', 'mooring post', 'samson post', 'mooring', 'quay', 'dock', 'maritime'],
    desc: 'A mooring bollard: one or two waisted posts with capped heads on a base plate.',
    schema: { posts: int(2, 'posts (1: a single bitt)', 1, 2), spacing: num(1.2, 'between post centres', 0.3, 3, 'm'), radius: num(0.28, 'post radius', 0.04, 0.7, 'm'), height: num(0.8, 'post height', 0.15, 2, 'm'), base: int(1, 'a base plate (0 or 1)', 0, 1) },
    build(b, P, x) {
      const r = P.radius, h = P.height, bh = P.base ? r * 0.42 : 0, xs = P.posts > 1 ? [-P.spacing / 2, P.spacing / 2] : [0];
      if (P.base) block(b, [(P.posts > 1 ? P.spacing : 0) + r * 3.4, bh, r * 3.2], [0, bh / 2, 0], x, bh * 0.3);
      for (const px of xs) { b.push(T.move(px, bh, 0)); turn(b, [[0, 0], [r * 1.12, 0], [r * 1.04, h * 0.1], [r, h * 0.25], [r * 0.93, h * 0.6], [r, h * 0.84], [r * 1.28, h * 0.89], [r * 1.28, h], [r * 0.6, h * 1.03], [0, h * 1.035]], x, 18); b.pop(); }
    },
  },
  cleat: {
    label: 'Cleat', tags: ['cleat', 'horn cleat', 'mooring cleat', 'tie', 'hatch cleat', 'dock', 'boat', 'maritime'],
    desc: 'A horn cleat on two legs (boats, quays), or the quick-acting hatch cleat of a cargo ship.',
    schema: { length: num(0.3, 'length', 0.08, 1.6, 'm'), height: num(0.12, 'height', 0.04, 0.6, 'm'), style: { type: 'enum', default: 'horn', options: ['horn', 'hatch'], desc: 'horn (two horns on legs) or hatch (a block with a swing bolt)' } },
    build(b, P, x) {
      const L = P.length, h = P.height;
      if (P.style === 'hatch') { const k = L / 0.28; block(b, [0.22 * k, h * 0.58, 0.28 * k], [0, h * 0.29, 0], x); bar(b, [0, h * 0.55, 0.06 * k], [0, h * 1.05, 0.06 * k], 0.05 * k, x, 6); block(b, [0.1 * k, 0.06 * k, 0.18 * k], [0, h, 0.1 * k], x); return; }
      block(b, [L * 0.5, h * 0.12, L * 0.22], [0, h * 0.06, 0], x);
      for (const s of [-1, 1]) bar(b, [s * L * 0.16, 0, 0], [s * L * 0.14, h * 0.82, 0], L * 0.055, x, 8);
      b.tube({ pts: [[-L / 2, h * 0.78, 0], [-L * 0.25, h * 0.97, 0], [L * 0.25, h * 0.97, 0], [L / 2, h * 0.78, 0]], r: (t) => L * (0.03 + 0.04 * Math.sin(Math.PI * t)), sides: x.sides(10), sub: 3, caps: true, part: x.label, crease: 0.4 });
    },
  },
  fairlead: {
    label: 'Fairlead', tags: ['fairlead', 'chock', 'panama chock', 'roller fairlead', 'mooring', 'maritime'],
    desc: 'A roller fairlead: a frame with two vertical rollers that lead a mooring line over the side (faces +z, outboard).',
    schema: { width: num(1.8, 'width', 0.3, 4, 'm'), height: num(1, 'height', 0.2, 2, 'm'), roller: num(0.22, 'roller radius', 0.04, 0.5, 'm') },
    build(b, P, x) {
      const w = P.width, h = P.height, d = w * 0.5, rr = Math.min(P.roller, w * 0.2);
      block(b, [w, h * 0.15, d], [0, h * 0.075, 0], x); block(b, [w, h * 0.12, d], [0, h * 0.94, 0], x);
      for (const s of [-1, 1]) { b.push(T.move(s * w * 0.25, h * 0.15, 0)); drum(b, rr, 0, h * 0.73, x, 14); b.pop(); block(b, [w * 0.06, h * 0.74, d * 0.9], [s * w * 0.47, h * 0.52, 0], x); }
    },
  },
  winch: {
    label: 'Mooring winch', tags: ['winch', 'mooring winch', 'capstan', 'drum', 'hoist', 'windlass', 'maritime', 'industrial', 'crane'],
    desc: 'A mooring winch: a drum between flanges with a brake band, the motor and gearbox and an end frame on a bedplate (axis along x).',
    schema: { length: num(5.2, 'length (sets the size)', 0.8, 10, 'm'), drum: num(1, 'drum fill (the drum radius over its usual)', 0.4, 1.3) },
    build(b, P, x) {
      const k = P.length / 5.2, cy = 1.25 * k, dr = 0.75 * k * P.drum, along = (cx, fn) => { b.push(T.chain(T.move(cx, cy, 0), T.rotZ(HALF_PI))); fn(); b.pop(); };
      block(b, [5.2 * k, 0.3 * k, 2.2 * k], [0, 0.15 * k, 0], x);
      along(-0.4 * k, () => drum(b, dr, -1.2 * k, 1.2 * k, x, 22));
      for (const fx of [-1.65, 0.85]) along(fx * k, () => drum(b, 1.15 * k, -0.06 * k, 0.06 * k, x, 24));
      along(1.35 * k, () => drum(b, 0.9 * k, -0.18 * k, 0.18 * k, x, 20));
      block(b, [1.2 * k, 1.3 * k, 1.4 * k], [2.2 * k, 0.95 * k, 0], x); block(b, [0.25 * k, 1.6 * k, 2.0 * k], [-1.95 * k, 0.95 * k, 0], x);
    },
  },
  windlass: {
    label: 'Anchor windlass', tags: ['windlass', 'anchor windlass', 'gypsy', 'capstan', 'anchor', 'winch', 'maritime'],
    desc: 'An anchor windlass: a many-sided gypsy wheel, a warping drum and a flange beside a gearbox on a bedplate (axis along z).',
    schema: { size: num(1, 'scale (1 is a large ship\'s)', 0.15, 3), whelps: int(9, 'sides of the gypsy wheel', 5, 14) },
    build(b, P, x) {
      const k = P.size, cy = 1.25 * k, onZ = (cz, fn) => { b.push(T.chain(T.move(0, cy, cz), T.rotX(HALF_PI))); fn(); b.pop(); };
      block(b, [2.6 * k, 0.3 * k, 3.8 * k], [0, 0.15 * k, 0], x);
      onZ(-1.1 * k, () => b.revolve({ prof: [[-0.25 * k, 0], [-0.25 * k, 1.05 * k], [0.25 * k, 1.05 * k], [0.25 * k, 0]], seg: P.whelps, axis: 'y', part: x.label, crease: 0.6 }));
      onZ(0.5 * k, () => drum(b, 0.6 * k, -0.75 * k, 0.75 * k, x, 18)); onZ(1.35 * k, () => drum(b, 1.2 * k, -0.06 * k, 0.06 * k, x, 22));
      block(b, [1.6 * k, 1.5 * k, 0.9 * k], [0.9 * k, 0.9 * k, -0.1 * k], x);
    },
  },
  hydrant: {
    label: 'Fire hydrant', tags: ['hydrant', 'fire hydrant', 'valve', 'standpipe', 'fire main', 'maritime', 'industrial', 'street'],
    desc: 'A deck hydrant: a standpipe with a valve handwheel on top and a side outlet.',
    schema: { height: num(0.9, 'height', 0.3, 1.8, 'm'), radius: num(0.12, 'pipe radius', 0.04, 0.3, 'm') },
    build(b, P, x) {
      const h = P.height, r = P.radius;
      turn(b, [[0, 0], [r * 1.6, 0], [r * 1.6, 0.04], [r * 1.15, 0.06], [r, h * 0.94], [r * 0.5, h], [0, h]], x, 14);
      b.tube({ pts: Array.from({ length: 13 }, (_, i) => { const a = (Math.PI * 2 * i) / 12; return [Math.cos(a) * r * 1.35, h + r * 0.4, Math.sin(a) * r * 1.35]; }), r: r * 0.18, sides: x.sides(6), part: x.label });
      bar(b, [0, h * 0.66, 0], [r * 2.2, h * 0.66, 0], r * 0.75, x, 10); collar(b, [r * 2.1, h * 0.66, 0], [1, 0, 0], r, r * 0.3, x);
    },
  },
  lightPost: {
    label: 'Light post', tags: ['light post', 'lamp post', 'deck light', 'floodlight', 'mast light', 'lamp', 'lighting', 'maritime', 'industrial', 'street'],
    desc: 'A slim post with a lamp head on a short arm.',
    schema: { height: num(4, 'height', 0.8, 14, 'm'), arm: num(0.25, 'arm reach', 0, 1.5, 'm'), lamp: num(0.5, 'lamp head size', 0.12, 1.2, 'm') },
    build(b, P, x) {
      const h = P.height, s = P.lamp; b.tube({ pts: [[0, 0, 0], [0, h / 2, 0], [0, h, 0]], r: (t) => 0.09 - 0.025 * t, sides: x.sides(8), caps: true, part: x.label });
      drum(b, 0.16, 0, 0.04, x, 12);
      if (P.arm > 0.02) bar(b, [0, h - 0.06, 0], [P.arm, h - 0.06, 0], 0.03, x, 6);
      block(b, [s, s * 0.56, s * 0.7], [P.arm, h + s * 0.1, 0], x);
    },
  },
  hatch: {
    label: 'Access hatch', tags: ['hatch', 'access hatch', 'manhole', 'scuttle', 'hatchway', 'trapdoor', 'maritime', 'industrial'],
    desc: 'An access hatch: a raised coaming with a lid hinged at the back (open as a knob) and dogs at the front.',
    schema: { size: num(1.2, 'opening', 0.4, 4, 'm'), coaming: num(0.45, 'coaming height', 0.05, 1.2, 'm'), open: num(0, 'lid opening angle', 0, 120, 'deg'), dogs: int(2, 'dogs on the front', 0, 4) },
    build(b, P, x) {
      const s = P.size, c = P.coaming, t = 0.06;
      for (const sx of [-1, 1]) { block(b, [t, c, s + t], [sx * (s / 2), c / 2, 0], x); block(b, [s + t, c, t], [0, c / 2, sx * (s / 2)], x); }
      b.push(T.chain(T.move(0, c + 0.04, -s / 2 - 0.05), T.rotX(-P.open * D2R), T.move(0, 0, s / 2 + 0.05)));
      block(b, [s + 0.12, 0.08, s + 0.12], [0, 0, 0], x); for (const sx of [-0.25, 0.25]) block(b, [0.1, 0.1, s * 0.3], [sx * s, 0.08, 0.12 * s], x);
      b.pop();
      bar(b, [-s * 0.4, c + 0.06, -s / 2 - 0.08], [s * 0.4, c + 0.06, -s / 2 - 0.08], 0.05, x, 8);
      for (let i = 0; i < P.dogs; i++) { const px = P.dogs > 1 ? -s * 0.3 + (s * 0.6 * i) / (P.dogs - 1) : 0; block(b, [0.1, 0.14, 0.09], [px, c - 0.05, s / 2 + 0.07], x); }
    },
  },
  hatchCover: {
    label: 'Cargo hatch cover', tags: ['hatch cover', 'cargo hatch', 'hold', 'cover', 'coaming', 'bulk carrier', 'cargo ship', 'maritime'],
    desc: 'A side-rolling cargo hatch: the coaming with its top flange, two cambered cover panels meeting on the centre line, stiffener ribs, stays and cleats.',
    schema: { length: num(16.2, 'coaming length (x)', 2, 40, 'm'), width: num(20.4, 'coaming width (z)', 2, 50, 'm'), coaming: num(2.1, 'coaming height', 0.3, 4, 'm'), ribs: int(7, 'stiffener ribs per panel', 0, 16) },
    build(b, P, x) {
      const hx = P.length / 2, hz = P.width / 2, ch = P.coaming, t = 0.38, pl = P.length + 0.8, pw = hz + 0.3;
      for (const s of [-1, 1]) {
        block(b, [P.length + t, ch, t], [0, ch / 2, s * hz], x); block(b, [t, ch, P.width + t], [s * hx, ch / 2, 0], x);
        block(b, [P.length + 0.9, 0.12, 0.7], [0, ch - 0.06, s * (hz + 0.12)], x); block(b, [0.7, 0.12, P.width + 0.9], [s * (hx + 0.12), ch - 0.06, 0], x);
        for (let px = -hx + 1.2; px <= hx - 1.2; px += 2.35) { b.push(basis([1, 0, 0], UP, [0, 0, s], [px, 0, s * (hz + t / 2)])); stayShape(b, ch * 0.88, 1.15, 0.04, x); b.pop(); }
        const sec = [[0, 0], [pw, 0], [pw, 0.92], [pw - 0.18, 1.04], [0, 1.34]];
        b.push(T.chain(T.move(s * -pl / 2 * -1, ch + 0.02, 0), T.rotY(-s * HALF_PI))); b.extrude({ poly: sec, depth: pl, part: x.label, crease: 0.6 }); b.pop();
        const slope = Math.atan2(0.3, pw);
        for (let i = 0; i <= P.ribs - 1 && P.ribs > 0; i++) { const px = -pl / 2 + 0.35 + (i * (pl - 0.7)) / Math.max(1, P.ribs - 1), zc = (pw - 0.3) / 2, yc = ch + 0.02 + 1.34 - (0.3 * zc) / pw;
          b.push(T.chain(T.move(px, yc + 0.07, s * zc), T.rotX(s * slope))); block(b, [0.16, 0.14, pw - 0.35], [0, 0, 0], x, 0.02); b.pop(); }
        for (let px = -hx + 0.8; px <= hx - 0.8; px += 2.1) { b.push(T.chain(T.move(px, ch, s * (pw + 0.3)), T.rotY(s > 0 ? 0 : Math.PI))); KIT_PARTS.cleat.build(b, { length: 0.28, height: 0.6, style: 'hatch' }, x); b.pop(); }
      }
    },
  },
  liferaft: {
    label: 'Life raft', tags: ['life raft', 'liferaft', 'canister', 'raft', 'lifesaving', 'safety', 'maritime'],
    desc: 'A life raft canister (a white capsule) strapped on its cradle.',
    schema: { length: num(1.4, 'canister length', 0.5, 3, 'm'), radius: num(0.4, 'canister radius', 0.15, 0.9, 'm') },
    build(b, P, x) {
      const L = P.length, R = Math.min(P.radius, L / 2 - 0.02), cy = R + 0.12, prof = [];
      for (let k = 0; k <= 5; k++) { const a = (HALF_PI * k) / 5; prof.push([R * Math.sin(a), -L / 2 + R - R * Math.cos(a)]); }
      for (let k = 0; k <= 5; k++) { const a = (HALF_PI * k) / 5; prof.push([R * Math.cos(a), L / 2 - R + R * Math.sin(a)]); }
      b.push(T.chain(T.move(0, cy, 0), T.rotZ(HALF_PI))); turn(b, prof, x, 16); b.pop();
      block(b, [L * 0.9, 0.12, R * 2.2], [0, 0.06, 0], x);
      for (const sx of [-0.25, 0.25]) b.tube({ pts: Array.from({ length: 17 }, (_, i) => { const a = (Math.PI * 2 * i) / 16; return [sx * L, cy + Math.cos(a) * R * 1.03, Math.sin(a) * R * 1.03]; }), r: 0.012, sides: x.sides(5), part: x.label });
    },
  },
  block: {
    label: 'Plate block', tags: ['block', 'plate', 'box', 'store', 'housing', 'coaming', 'casing'],
    desc: 'A rounded steel box (coamings, stores, casings, walkways): the kit\'s filler.',
    schema: { sx: num(1, 'size x', 0.01, 60, 'm'), sy: num(1, 'size y', 0.01, 30, 'm'), sz: num(1, 'size z', 0.01, 60, 'm'), round: num(0.03, 'edge round', 0, 0.5, 'm') },
    build(b, P, x) { block(b, [P.sx, P.sy, P.sz], [0, P.sy / 2, 0], x, Math.min(P.round, P.sx / 2, P.sy / 2)); },
  },
};
/* a triangular plate in the x = 0 plane, against a wall at z = 0, reaching out along +z */
function stayShape(b, h, d, th, x) {
  b.push(T.chain(T.rotY(-HALF_PI), T.move(0, 0, -th / 2))); b.extrude({ poly: [[0, 0], [d, 0], [d * 0.12, h], [0, h]], depth: th, part: x.label, crease: 0.6 }); b.pop();
}

// ------------------------------------------------------------------------------------------------ knobs and entry points
Object.assign(KIT_PARTS, DETAIL_PARTS, { wall: WALL_PART, stones: STONES_PART });
for (const K of Object.values(KIT_PARTS)) K.schema = { ...K.schema, ...Object.fromEntries(Object.entries(COMMON).filter(([k]) => !(k in K.schema))) };
export const KIT_IDS = Object.keys(KIT_PARTS);
export function kitDefaults(id) { return Object.fromEntries(Object.entries(KIT_PARTS[id].schema).map(([k, d]) => [k, d.default])); }
export function validateKit(id, params = {}) {
  const S = KIT_PARTS[id]?.schema; if (!S) throw new Error('kit: no part ' + id); const out = {};
  for (const [k, d] of Object.entries(S)) {
    let v = params[k] ?? d.default;
    if (d.type === 'number' || d.type === 'integer') { v = +v; if (!Number.isFinite(v)) v = d.default; v = clamp(v, d.min ?? -Infinity, d.max ?? Infinity); if (d.type === 'integer') v = Math.round(v); }
    else if (d.type === 'enum') { if (!d.options.includes(v)) v = d.default; }
    else if (d.type === 'curve') { if (!Array.isArray(v) || v.length < 2) v = d.default; }
    out[k] = v;
  }
  return out;
}
/**
 * write a kit part into a Part at its current transform. o: { label (default the metal label), labels (a label for each role of a detail part), lod 0..3 (0 hero, 1 mid, 2 low, 3 a flat card), path,
 * attrs (an attribute store reader, anything with attr(name), or a record { age, wet, damage, care }: fills the knobs of those names that params leaves out) }
 */
export function kitInto(b, id, params = {}, o = {}) {      // the ladder: hero, mid (merged into one mesh by its caller), low, card
  const K = KIT_PARTS[id], lod = o.lod ?? 0, card = lod >= 3, q = card ? 0.35 : [1, 0.6, 0.35][lod] ?? 1, P = validateKit(id, o.attrs ? { ...attrsOf(o.attrs), ...params } : params);
  const x = { label: o.label ?? LAB.metal, q, sides: (n) => Math.max(4, Math.round(n * q)), path: o.path ?? null, card, hero: lod === 0, labels: o.labels ?? null };
  x.as = (role) => ({ ...x, label: x.labels ? (x.labels[role] ?? o.label ?? ROLE[role]) : x.label });
  const v0 = b.pos.length / 3;
  if (card && !K.ownWear && !K.path) {          // the far level of a deck part: a card, one block of its bounds (the detail parts and the railing draw their own flat plate)
    const t = new Part(); K.build(t, P, { ...x, q: 0.35, card: false, hero: false, sides: (n) => Math.max(4, Math.round(n * 0.35)) });
    const f = t.finish(); if (f.verts) cube(b, f.bounds.min, f.bounds.max, x);
  } else K.build(b, P, x);
  if (!K.ownWear) stainsInto(b, v0, P, x);
  return b;
}
/** one part as a finished mesh (Part.finish(): pos, nrm, idx, bounds, tris) */
export function buildKitPart(id, params = {}, o = {}) { const b = new Part(); kitInto(b, id, params, o); return b.finish(); }
