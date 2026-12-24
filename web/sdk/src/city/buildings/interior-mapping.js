// interior-mapping.js: a fake room behind every window (interior mapping, after van Dongen 2008, methods only). The view ray is traced against an imaginary box behind the glass in the window's own frame: side walls, floor, ceiling and back wall each get a colour by room kind, so windows never read as flat black. No geometry, no textures. Room kinds:

export const interiorKnobs = {
  roomDepth:  { type: 'number', default: 3.6, min: 1, max: 8, step: 0.1, desc: 'How deep the fake rooms behind windows are, in metres.' },
  roomLight:  { type: 'number', default: 1, min: 0, max: 3, step: 0.05, desc: 'How bright rooms look by daylight through the glass.' },
  lampsOn:    { type: 'number', default: 0, min: 0, max: 1, step: 0.05, desc: 'Share of rooms with a warm lamp lit regardless of the hour.' },
  fill:       { type: 'number', default: 0.55, min: 0, max: 2, step: 0.05, desc: 'Light inside walk-in interiors: daylight bounced in through the windows by day, lamps at night.' },
  night:      { type: 'number', default: 0, min: 0, max: 1, step: 0.01, desc: 'Time of night: 0 day, 1 deep night. Lights windows by each building\'s occupancy, shops and street lamps.' },
};

export function createInterior({ TSL, wear }) {
  const { Fn, uniform, float, vec2, vec3, normalize, cross, dot, abs, min, max, mix, step, smoothstep, saturate, floor, fract, sign, select,
    positionWorld, cameraPosition, normalWorldGeometry, exp } = TSL;
  const U = {}; for (const [k, d] of Object.entries(interiorKnobs)) U[k] = uniform(d.default);
  const eq = (x, k) => float(1).sub(step(0.5, abs(x.sub(k))));

  // gu, gv: 0..1 across the glass; gw, gh: glass size (m); seed 0..1; kind: room kind; daylight: scalar sky level
  const room = Fn(([gu, gv, gw, gh, seed, kind, daylight, occ]) => {
    const n = normalWorldGeometry;
    const T = normalize(cross(vec3(0, 1, 0), n)).toVar(); /* along the window, left to right seen from outside */
    const V = normalize(positionWorld.sub(cameraPosition)).toVar();
    const d = vec3(dot(V, T).negate(), V.y, dot(V, n).negate()).toVar(); /* x right, y up, z into the room */
    const W = gw.add(1.4).add(seed.mul(1.2)), D = U.roomDepth.mul(float(0.8).add(seed.mul(0.4)));
    const floorY = gv.mul(0).sub(0.9), ceilY = floorY.add(2.75);
    const p = vec3(gu.sub(0.5).mul(gw), gv.mul(gh), 0).toVar();
    const fy = floorY, cy = ceilY.max(gh.add(0.3));
    const tx = select(d.x.greaterThan(0), W.mul(0.5).sub(p.x), W.mul(-0.5).sub(p.x)).div(select(abs(d.x).lessThan(1e-4), float(1e-4), d.x));
    const ty = select(d.y.greaterThan(0), cy.sub(p.y), fy.sub(p.y)).div(select(abs(d.y).lessThan(1e-4), float(1e-4), d.y));
    const tz = D.sub(p.z).div(max(d.z, 1e-3));
    const t = min(min(abs(tx), abs(ty)), tz).toVar();
    const h = p.add(d.mul(t)).toVar();
    const isSide = step(abs(tx), min(abs(ty), tz)), isFlat = step(abs(ty), min(abs(tx), tz)).mul(float(1).sub(isSide));
    const isFloor = isFlat.mul(step(d.y, 0)), isCeil = isFlat.mul(step(0, d.y));
    const isBack = float(1).sub(isSide).sub(isFlat).max(0);

    // palettes by kind
    const home = mix(vec3(0.62, 0.56, 0.46), vec3(0.50, 0.56, 0.50), step(0.5, fract(seed.mul(7.3))));
    const wallC = mix(mix(mix(mix(home, vec3(0.75, 0.73, 0.68), eq(kind, 1)), vec3(0.78, 0.72, 0.58), eq(kind, 2)), vec3(0.80, 0.81, 0.80), eq(kind, 3)),
      mix(vec3(0.55, 0.42, 0.28), vec3(0.20, 0.16, 0.12), eq(kind, 5)), eq(kind, 4).add(eq(kind, 5)));
    const plank = fract(h.x.mul(5.0)).mul(0.08).add(wear.hash12(vec2(floor(h.x.mul(5.0)), 3.0)).mul(0.1));
    const tatami = smoothstep(0.02, 0.0, abs(fract(h.z.div(0.9)).sub(0.5)).sub(0.48).abs()).mul(0.3);
    const floorC = mix(mix(vec3(0.36, 0.25, 0.16).add(plank), vec3(0.55, 0.52, 0.36).sub(tatami), eq(kind, 2)), vec3(0.45, 0.45, 0.46), eq(kind, 3));
    const ceilC = mix(vec3(0.82, 0.80, 0.76), vec3(0.42, 0.32, 0.22), eq(kind, 2).add(eq(kind, 4)).min(1));
    // lab / habitat module (7): white panelled walls, grey deck, a cool light strip along the ceiling
    const isLab = eq(kind, 7);
    // back wall furniture: a dark band low down (sofa, counter, shelves), pictures higher up; shops get lit shelves
    const hy = h.y.sub(fy);
    const furn = step(hy, mix(0.85, 1.9, eq(kind, 1))).mul(step(0.15, fract(h.x.mul(0.37).add(seed.mul(3.0)))));
    const shelf = eq(kind, 1).mul(smoothstep(0.03, 0.0, abs(fract(hy.mul(2.5)).sub(0.5)).sub(0.45).abs())).mul(step(hy, 2.0));
    const pic = step(1.4, hy).mul(step(hy, 1.95)).mul(step(abs(fract(h.x.mul(0.5).add(seed)).sub(0.5)), 0.12)).mul(eq(kind, 0));
    // greenhouse: beds of plants on the floor and along the back, bright from the glass roof
    const isGreen = eq(kind, 6), leaf = wear.N(h.xz.mul(1.3)).b.mul(0.6).add(wear.N(h.xy.mul(2.1)).g.mul(0.4));
    const plantC = mix(vec3(0.10, 0.22, 0.06), vec3(0.30, 0.45, 0.12), leaf).add(step(0.82, leaf).mul(vec3(0.5, 0.2, 0.25)));
    let col = mix(mix(wallC, vec3(0.86, 0.88, 0.9).mul(float(0.9).add(step(0.97, fract(h.x.div(1.2))).mul(-0.3))), isLab), mix(floorC, vec3(0.3, 0.32, 0.34), isLab), isFloor);
    col = mix(col, ceilC, isCeil);
    const backC = mix(mix(wallC.mul(0.9), wallC.mul(0.35), furn), vec3(0.8, 0.75, 0.6), shelf);
    col = mix(col, mix(backC, vec3(0.30, 0.22, 0.18), pic), isBack);
    col = mix(col, mix(plantC, vec3(0.75, 0.8, 0.82), isCeil), isGreen.mul(isFloor.add(isBack.mul(step(hy, 1.6))).add(isCeil).min(1)));
    // light: falls off away from the window, brighter by day, a warm lamp in some rooms
    const fall = exp(h.z.mul(mix(-0.32, -0.08, isGreen.add(isLab).min(1)))).mul(float(1).sub(isCeil.mul(0.35))).mul(float(1).add(isGreen.mul(1.2)));
    const lit = step(fract(seed.mul(13.7)), max(U.lampsOn, occ.mul(U.night).mul(1.15)).add(eq(kind, 1).mul(U.night).mul(2.0)));
    const lampPos = vec3(seed.sub(0.5).mul(W.mul(0.5)), cy.sub(0.6), D.mul(0.55));
    const lamp = mix(vec3(1.0, 0.72, 0.42), vec3(0.75, 0.9, 1.0), isLab).mul(float(1.6).add(eq(kind, 1).mul(1.5)).add(eq(kind, 3).mul(0.6)).div(float(1).add(h.sub(lampPos).dot(h.sub(lampPos)).mul(0.9)))).mul(lit);
    const roomLit = col.mul(fall.mul(daylight).mul(U.roomLight).mul(0.35).add(lamp)).toVar();

    // layers just behind the glass, traced along the same ray so they slide against the room and the glazing bars:
    // homes get curtains, nets or a roller blind; offices venetian blinds; Japanese rooms a sudare; halls heavy drapes
    const dz = max(d.z, 0.05);
    const hb = vec2(p.x.add(d.x.mul(float(0.06).div(dz))), p.y.add(d.y.mul(float(0.06).div(dz)))).toVar();
    const hc = vec2(p.x.add(d.x.mul(float(0.16).div(dz))), p.y.add(d.y.mul(float(0.16).div(dz)))).toVar();
    const s2 = fract(seed.mul(31.7)), s3 = fract(seed.mul(57.1)), s4 = fract(seed.mul(91.3));
    const front = vec3(1.0, 0.98, 0.94).mul(daylight.mul(U.roomLight).mul(0.45)).add(lamp.mul(0.6)); /* light on a layer from outside and behind */
    const isHome = eq(kind, 0), isOffice = eq(kind, 3), isJp = eq(kind, 2), isHall = eq(kind, 4);
    // venetian blinds: lowered to a random height, slats 5 cm with gaps that let the room through
    const vbBottom = gh.mul(float(0.45).add(s2.mul(0.5))), slat = step(0.32, fract(hb.y.div(0.05)));
    const venetian = isOffice.mul(step(0.6, s3)).mul(step(vbBottom, hb.y)).mul(slat);
    // roller blind from the top
    const roller = isHome.mul(step(0.7, s3)).mul(step(gh.mul(float(1).sub(s4.mul(0.7))), hb.y));
    // sudare: split bamboo, half down
    const sudare = isJp.mul(step(0.5, s3)).mul(step(gh.mul(0.45), hb.y)).mul(step(0.25, fract(hb.y.div(0.012))));
    // curtains drawn to the sides, with folds; nets across the middle
    const cw = gw.mul(float(0.12).add(s2.mul(0.28))), edge = gw.mul(0.5).sub(abs(hc.x));
    const folds = float(0.75).add(fract(hc.x.div(0.09)).sub(0.5).abs().mul(0.5));
    const curtain = isHome.add(isHall).min(1).mul(step(0.35, s4)).mul(step(edge, cw));
    const nets = isHome.mul(step(0.55, s2)).mul(step(cw, edge)).mul(0.55);
    const fabricC = mix(mix(vec3(0.72, 0.66, 0.55), vec3(0.55, 0.18, 0.16), step(0.75, s3)), vec3(0.30, 0.38, 0.50), step(0.9, s2));
    let out = roomLit.toVar();
    out = mix(out, front.mul(vec3(0.82, 0.82, 0.80)), venetian);
    out = mix(out, front.mul(vec3(0.85, 0.80, 0.70)), roller);
    out = mix(out, front.mul(vec3(0.55, 0.45, 0.30)), sudare);
    out = mix(out, front.mul(vec3(0.9, 0.9, 0.88)).mul(float(0.85).add(fract(hc.x.mul(40.0)).mul(0.15))), nets);
    out = mix(out, front.mul(fabricC).mul(folds), curtain);
    return out;
  });
  return { knobs: interiorKnobs, U, room, set(k) { for (const [n, v] of Object.entries(k || {})) if (U[n]) U[n].value = v; } };
}
