// carpet-scale.js: ONE SCALE RANGE FOR EVERY CARPET. Every carpet engine reads its Scale through here: object carpets (carpet-over-mesh.js OBJECT_CARPET_SCHEMA), cave carpets (cave-carpet-core.js), the layers planner (carpet-layers.js, a layer's Scale and o.scale) and ground carpets (carpet.js o.scale, the Bloom brush and Add's laid carpets). Scale multiplies a member's size; 1 is the carpet as it is; a saved value above 1 loads as 1. CARPET_SCALE { min: 0.001, max: 1 } carpetScale(v, def = 1) v clamped to the range; a missing or broken value is def (so an old scene without a Scale lays as it did) scaleKnob(def, extra) the schema knob every engine shares: a log slider from 0.001 to 1 ROW_CAPS the instance cap of each engine (the count follows 1 / scale^2 until it): object carpet the bill a tier, cave the rows a carpet, ground carpets the tier's rows a m2 (carpet.js CARPET_TIERS dmax: their ring buffer is sized by it, so a ground carpet's count never rises with a smaller Scale)
export const CARPET_SCALE = Object.freeze({ min: 0.001, max: 5 })   /* above 1 the rows thin by 1 / scale^2 in carpet.js, so bigger members keep their spacing */;
export const carpetScale = (v, def = 1) => { const x = Number(v); return Number.isFinite(x) && x > 0 ? Math.min(CARPET_SCALE.max, Math.max(CARPET_SCALE.min, x)) : def; };
export const scaleKnob = (def = 1, extra = {}) => ({ type: 'number', default: def, min: CARPET_SCALE.min, max: CARPET_SCALE.max, step: 0.001, log: true, group: 'carpet', tier: 'essential', plain: 'Scale', ...extra });
export const ROW_CAPS = Object.freeze({ object: { desktop: 60000, laptop: 30000, mobile: 12000 }, cave: 400000, groundPerM2: { phone: 14, laptop: 28, desktop: 44, high: 48 } });
/*
 * FINENESS: s from 0.25 to 2, 1 is the carpet as it is. Every element's size x s and the placements 1 / s^2 (more rows with
 * their own seeds, the cover holds). The caps still rule: a layer's 6000 placements, a ground carpet's rows a m2 (dmax); past them the layer says "Thinned to fit".
 * fineness(v, def = 1)   v clamped to 0.25..2; a missing or broken value is def, so an old carpet is as it was
 * FINENESS_KNOB          the plain name and line the three cards share
 */
export const FINENESS = Object.freeze({ min: 0.25, max: 2 });
export const fineness = (v, def = 1) => { const x = Number(v); return Number.isFinite(x) && x > 0 ? Math.min(FINENESS.max, Math.max(FINENESS.min, x)) : def; };
export const FINENESS_KNOB = Object.freeze({ label: 'Fineness', info: 'How big each plant is. 1 is normal; below 1, smaller plants and more of them; above 1 (up to 2), bigger plants and fewer of them. The cover stays the same.' });
