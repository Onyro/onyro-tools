// land-dry.js: WHERE A SETTLEMENT MAY STAND. One small, pure test for every scene with a sea, a lake or a river, and for every settlement preset: a point is dry when its ground stands above the water level (plus a beach margin for the waves' run-up), outside the lakes and rivers, and not steeper than a house can be built on. planSettlement (settlement.js) takes it as o.land and clips the town's area by it, so streets, lots, the hero, the details and the greenery all stay on the land; Pure JS, no three.js: the same code runs in Node for the checks. dryLand({ heightAt, level?, margin?, maxSlope?, wet? }) -> dry(x, z) -> bool heightAt(x, z): the ground (any frame, the same as level and the points); level: the water's height in that frame (null: no sea, only wet/slope count); margin (m above the level, default 1.2); maxSlope (degrees, default 38: a hillside terrace is fine, a cliff is not); wet(x, z) -> bool: lakes, rivers, the coast line (the scene's own tests) landReach(dry, cx, cz, maxR, o) -> { r, rays } how far the land runs from a dry point (32 rays, a step of 3 m): r = the median ray x 1.15, clamped to [min, maxR]; rays sorted landFor(dry, x, z, maxR, o) -> { x, z, r, snapped, share } | null the land under a click: the click itself when dry, else the nearest dry ground within snapR (default 0.6 maxR) that has room round it; r is the town's radius clamped to the land (landReach), share the dry part of that disc; null when there is no dry ground (the caller says so, never builds in the water)
export const LAND_KNOBS = { margin: 1.2, maxSlope: 40, minR: 24 };

export function dryLand(o = {}) {
  const hAt = o.heightAt ?? (() => 0), level = Number.isFinite(+o.level) && o.level !== null ? +o.level : null, margin = o.margin ?? LAND_KNOBS.margin, wet = o.wet ?? null, e = o.step ?? 3;
  const tanMax = Math.tan(((o.maxSlope ?? LAND_KNOBS.maxSlope) * Math.PI) / 180);
  const water = (x, z) => { const h = hAt(x, z); if (!Number.isFinite(h)) return false; if (level !== null && h < level + margin) return false; return !(wet && wet(x, z)); };
  const dry = (x, z) => {
    if (!water(x, z)) return false;
    const gx = (hAt(x + e, z) - hAt(x - e, z)) / (2 * e), gz = (hAt(x, z + e) - hAt(x, z - e)) / (2 * e); return Math.hypot(gx, gz) <= tanMax;
  };
  dry.water = water;   /* above the water and outside the lakes and rivers, steep or not: how far the LAND runs (a rugged island is still one island) */
  return dry;
}

export function landReach(dry, cx, cz, maxR, o = {}) {
  const N = o.rays ?? 32, step = o.step ?? 3, rays = [], land = dry.water ?? dry;
  for (let k = 0; k < N; k++) { const a = (k / N) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); let d = 0; while (d < maxR && land(cx + c * (d + step), cz + s * (d + step))) d += step; rays.push(Math.min(d, maxR)); }
  rays.sort((a, b) => a - b); const med = (rays[(N >> 1) - 1] + rays[N >> 1]) / 2;
  return { r: Math.max(o.minR ?? LAND_KNOBS.minR, Math.min(maxR, med * 1.15)), rays };
}

/** a dry point with room round it: itself dry and most of a ring 7 m round it dry too (a lone dry pixel on a reef is no site) */
const roomy = (dry, x, z) => { const land = dry.water ?? dry; if (!land(x, z)) return false; let n = 0; for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; if (land(x + Math.cos(a) * 7, z + Math.sin(a) * 7)) n++; } return n >= 6; };

export function landFor(dry, x, z, maxR = 200, o = {}) {
  let c = [x, z], snapped = 0;
  if (!roomy(dry, x, z)) {
    /* a click just off the land (the beach, a reef, a mis-click on the sea) slides to the best ground within snapR (default 0.3 maxR, at most 60 m): the one with the most land round it, nearer wins a tie; farther than that is the sea */
    const snapR = o.snapR ?? Math.min(60, maxR * 0.3); let best = null;
    for (let rr = 4; rr <= snapR; rr += 4) { const n = Math.max(8, Math.ceil((Math.PI * 2 * rr) / 5)); for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2, px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr;
      if (!roomy(dry, px, pz)) continue; const sc = landReach(dry, px, pz, maxR, { rays: 16 }).r - rr * 0.5; if (!best || sc > best.sc) best = { px, pz, rr, sc }; } }
    if (!best) return null; c = [best.px, best.pz]; snapped = best.rr;
  }
  const R = landReach(dry, c[0], c[1], maxR, o); let n = 0, tot = 0;
  for (let i = 0; i < 160; i++) { const a = i * 2.399, rr = R.r * Math.sqrt((i + 0.5) / 160); tot++; if (dry(c[0] + Math.cos(a) * rr, c[1] + Math.sin(a) * rr)) n++; }   /* share: the buildable part (not steep either) */
  return { x: +c[0].toFixed(2), z: +c[1].toFixed(2), r: +R.r.toFixed(1), snapped: +snapped.toFixed(1), share: +(n / tot).toFixed(2) };
}
