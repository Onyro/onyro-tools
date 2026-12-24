// @part job: one table of light fittings (area lights, spots, lamps) with datasheet lumens, colour temperature and beam, read by the villas, Add > Lights, the bounce light and the traced photo fixture-kinds.js: ONE TABLE OF LIGHT FITTINGS. Each kind of fitting a house holds is the physical light it really is, with its datasheet's lumens, colour temperature and beam, as a local light (local-lights.js: the live view, the bounce light and the traced photo read the same record). The villas' fittings (lamps.js roomLamps) and Add > Lights (light-items.js, presets web/presets/lights.json) take their defaults here. fixtureKindOf(name) -> a key of FIXTURE_KINDS (from a fitting's own words: 'downlight', 'LED in joinery', 'cove or slot strip', 'floor uplight'...) fixtureLight(L, { box, weight }) -> a local light def from a fitting record L ({ kind, position, direction, shape: { type, inner, outer, length, size, loop }, lumens, kelvin }): recessed downlight and wall light: a spot, the fitting's own beam (inner) with a soft spill (outer), aimed by its direction, so it pools on the floor and scallops the wall below; strips, soffits, coves, washers: a rectangle of light (one-sided, facing its direction), its length along the nearest wall of its room box, a few centimetres wide; a looped cove: the ceiling it lights, a downward panel the room's size less a metre, at the ceiling; table and floor lamps, pendants, candles: a small sphere of light (a point with the shade's radius as its size: its falloff and pool are a shade's, not a pin's). Units are lumens and kelvin; local-lights.js turns them into candela (a spot's lumens fill the cone its soft edge covers, spotSolidAngle).

export const FIXTURE_KINDS = {
  downlight: { light: 'spot', lumens: 650, kelvin: 2700, inner: 20, outer: 52, soft: 0.12, words: ['recessed downlight', 'can light', 'pot light', 'ceiling spot'] },
  wall: { light: 'spot', lumens: 450, kelvin: 2700, inner: 30, outer: 80, soft: 0.15, words: ['wall light', 'sconce', 'wall washer spot'] },
  strip: { light: 'rect', lumensPerM: 300, kelvin: 3000, width: 0.05, words: ['LED strip', 'LED in joinery', 'linear soffit', 'step light', 'wall washer', 'grazing uplight'] },
  cove: { light: 'rect', lumensPerM: 400, kelvin: 2700, width: 0.12, words: ['cove', 'slot strip', 'ceiling cove'] },
  panel: { light: 'rect', lumens: 2000, kelvin: 4000, words: ['ceiling panel', 'light panel', 'mirror light'] },
  lamp: { light: 'sphere', lumens: 800, kelvin: 2700, radius: 0.2, words: ['table lamp', 'floor lamp', 'floor uplight', 'reading lamp', 'pendant', 'chandelier'] },
  softbox: { light: 'rect', lumens: 6000, kelvin: 5600, width: 0.9, height: 0.6, words: ['softbox', 'studio softbox', 'studio light', 'key light', 'fill light', 'area light'] },   /* the studio fitting of Add > Lights */
  flame: { light: 'sphere', lumens: 900, kelvin: 1900, radius: 0.25, words: ['candle', 'fire', 'fireplace', 'hearth', 'torch', 'brazier'] },
  /*
 * the outdoor and shop fittings of the city and the kit props. A street lamp's head (an LED
 * luminaire, about 4,000 lm at 3000 K) is a wide spot straight down; a bollard a low spot; a lantern (a wall lantern, a chochin, a stone toro) a small warm sphere; a lit window a one-sided
 * rectangle of the room's light facing out, lumens per square metre of glass (about a fifth of a room lamp's flux leaves through its panes)
 */
  streetlamp: { light: 'spot', lumens: 4000, kelvin: 3000, inner: 50, outer: 110, soft: 0.2, words: ['street lamp', 'street light', 'lamp post', 'light post', 'lamppost', 'floodlight', 'deck light', 'mast light', 'swan neck'] },
  bollard: { light: 'spot', lumens: 150, kelvin: 2700, inner: 60, outer: 130, soft: 0.3, words: ['bollard light', 'path light', 'garden light'] },
  lantern: { light: 'sphere', lumens: 350, kelvin: 2200, radius: 0.15, words: ['lantern', 'wall lantern', 'chochin', 'paper lantern', 'toro', 'hurricane lamp'] },
  window: { light: 'rect', lumensPerM2: 160, kelvin: 2700, words: ['lit window', 'window light', 'shop window', 'shopfront'] },
};
const MATCH = [[/street ?(lamp|light)|lamp ?post|light ?post|floodlight|deck light|mast light|swan neck/i, 'streetlamp'], [/bollard|path light|garden light/i, 'bollard'], [/lantern|chochin|toro/i, 'lantern'],
  [/lit window|window light|shop ?window|shopfront/i, 'window'], [/down ?light|can light|pot light/i, 'downlight'], [/wall light|sconce/i, 'wall'], [/cove|slot/i, 'cove'], [/candle|fire|hearth|flame|torch|brazier/i, 'flame'],
  [/lamp|uplight(?! \()|pendant|chandelier/i, 'lamp'], [/softbox|studio/i, 'softbox'], [/panel|mirror/i, 'panel'], [/joinery|strip|soffit|step|washer|grazing|linear/i, 'strip']];
export function fixtureKindOf(name = '') { for (const [re, k] of MATCH) if (re.test(name)) return k; return 'lamp'; }

const r3 = (v) => Math.round(v * 1000) / 1000;
/** the horizontal axis along the wall nearest p in a room box ({ centre, half }): a strip runs along its wall */
function wallAxis(p, box) {
  if (!box) return [1, 0, 0]; const dx = box.half[0] - Math.abs(p[0] - box.centre[0]), dz = box.half[2] - Math.abs(p[2] - box.centre[2]);
  return dx < dz ? [0, 0, 1] : [1, 0, 0];
}
/** a fitting record -> a local light def (house or world space alike: positions and directions are the record's own); weight scales its lumens (the switch group's) */
export function fixtureLight(L, { box = null, weight = 1, offset = 0.08 } = {}) {
  const key = fixtureKindOf(L.kind), K = FIXTURE_KINDS[key], sh = L.shape ?? {}, d = L.direction ?? [0, -1, 0], len = Math.max(0.1, +(sh.length ?? 1));
  const at = (p, o = offset) => [r3(p[0] + d[0] * o), r3(p[1] + d[1] * o), r3(p[2] + d[2] * o)];
  const lumens = (L.lumens ?? (L.candela ? L.candela * 4 * Math.PI : (K.lumensPerM ? K.lumensPerM * len : K.lumensPerM2 ? K.lumensPerM2 * (sh.size ? sh.size[0] * sh.size[1] : 1) : K.lumens))) * weight, base = { lumens, kelvin: L.kelvin ?? K.kelvin, fixture: key };
  if (K.light === 'spot') {
    const outer = Math.min(120, Math.max(K.outer, (sh.outer ?? K.outer / 1.3) * 1.3)), inner = Math.min(outer - 10, Math.max(12, sh.inner ?? K.inner));
    return { ...base, kind: 'spot', position: at(L.position), direction: d, inner, outer, soft: K.soft };
  }
  if (key === 'cove' && sh.loop && box) {
    const w = Math.max(0.4, 2 * box.half[0] - 1.1), dd = Math.max(0.4, 2 * box.half[2] - 1.1);
    return { ...base, kind: 'rect', position: [r3(box.centre[0]), r3(box.centre[1] + box.half[1] - 0.12), r3(box.centre[2])], direction: [0, -1, 0], uAxis: [1, 0, 0], size: [r3(w), r3(dd)], soft: 0.05 };
  }
  if (K.light === 'rect') {
    if (sh.type === 'area' && sh.size) return { ...base, kind: 'rect', position: at(L.position), direction: d, size: sh.size.map(r3), soft: 0.05 };
    const ax = wallAxis(L.position, box), vert = Math.abs(d[1]) < 0.5;
    /* a strip facing sideways (a wall washer, a mirror strip) lies along the wall it faces; one facing up or down along its nearest wall */
    const u = vert ? [-d[2], 0, d[0]] : ax, ul = Math.hypot(u[0], u[1], u[2]) || 1;
    return { ...base, kind: 'rect', position: at(L.position, 0.02), direction: d, uAxis: u.map((v) => r3(v / ul)), size: [r3(len), K.width], soft: 0.03 };
  }
  return { ...base, kind: 'point', position: at(L.position), soft: K.radius ?? 0.2 };
}

/*
 * the kit props that ARE fittings but drew no light (library components, geometry only): the fitting record each one carries, in the item's own frame (its base at the origin,
 * y up), from its own knobs. propFixture(recipeId, params) -> a record for fixtureLight / the feed, or null. Add and the carpet placers turn it to world with the item's transform (a hand-off row).
 */
export const PROP_FIXTURES = {
  'component-kit-light-post': (P) => ({ kind: 'street lamp', position: [P.arm ?? 0.25, (P.height ?? 4) - 0.12, 0], direction: [0, -1, 0] }),
  'component-kit-wall-lamp': (P) => ({ kind: 'wall lantern', position: [0, -((P.drop ?? 0.08) + (P.size ?? 0.42) * 0.5), P.reach ?? 0.6] }),
  'component-kit-bollard': (P) => ({ kind: 'bollard light', position: [0, (P.height ?? 0.9) - 0.05, 0], direction: [0, -1, 0] }),
  'component-hybrid-tree-bulb-lantern': (P) => ({ kind: 'lantern', position: [0, (P.height ?? 2) * 0.8, 0] }),
};
export function propFixture(id, params = {}) { const f = PROP_FIXTURES[id]; return f ? f(params) : null; }
