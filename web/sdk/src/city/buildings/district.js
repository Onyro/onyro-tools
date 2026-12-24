// district.js: footprints in, a street out. createDistrict({ footprints: [{ polygon, height?, levels?, use?, tags?, style? }], streets: [{ line, width, kind }], heightAt, styleMix, seed }) fits a building to every footprint: its facade faces the nearest street, corners get two street facades (chamfered where the style says), terraces share party walls with no duplicated faces, levels come from the data or the style and step by at most one storey between neighbours, entrances sit at street level on slopes with a stone base below, and ground floors follow the use and the street kind. Streets, pavements and furniture come from street.js; everything merges per cell and LOD. Methods only: plot subdivision after Parish and Müller 2001 and Vanegas et al. 2012 (block → lots); nothing is fetched.

import { createBuilding, lazyBuilding, createStreet, buildingSystem, predictBuilding, TYPES } from './building.js';
import { FORT_RECIPES } from './fort.js';
import { INDUSTRY_RECIPES } from './industry.js';
const WET_TYPES = new Set([...FORT_RECIPES, ...INDUSTRY_RECIPES]);   /* a building that may declare water (a moat, a ditch, a dam) is made at once, as it carves the land the street stands on */
import { getStyle } from './building-styles.js';
import { createStreetscape, distToLine } from './street.js';
import { streetSegIndex } from './street-index.js';
import { makeSlicer, mapSlice } from '../slice.js';
import { mulberry } from '../../recipes/util.js';

const area2 = p => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const edges = p => p.map((a, i) => { const b = p[(i + 1) % p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); return { a, b, L, d: [(b[0] - a[0]) / L, (b[1] - a[1]) / L], m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; });
const outward = (e, ccw) => (ccw ? [e.d[1], -e.d[0]] : [-e.d[1], e.d[0]]);
function closestOnLine(line, x, z) {
  let best = { d: 1e9 };
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1], ab = [b[0] - a[0], b[1] - a[1]], L2 = ab[0] * ab[0] + ab[1] * ab[1];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * ab[0] + (z - a[1]) * ab[1]) / L2)), p = [a[0] + ab[0] * t, a[1] + ab[1] * t];
    const d = Math.hypot(x - p[0], z - p[1]); if (d < best.d) best = { d, p };
  }
  return best;
}

export const USE_TO_TYPE = { residential: 'house', house: 'house', apartments: 'apartment', shop: 'shop', retail: 'shop', cafe: 'shop', restaurant: 'shop',
  garage: 'house', office: 'apartment', civic: 'civic', church: 'church', religious: 'church', temple: 'temple', shrine: 'temple', industrial: 'warehouse',
  warehouse: 'warehouse', barn: 'barn', tower: 'tower', gate: 'gate', kiosk: 'kiosk', market: 'market' };

export async function createDistrict({ THREE, TSL, footprints, streets, heightAt = () => 0, styleMix = { tuscan: 1 }, seed = 1, climate, streetStyle = {},
  lodNear, lodFar, cellSize = 48, terrain = true, care, bridges = [], lazyNear = true, previewWater = true, stream = null, cooperative = false }) {
  const t0 = performance.now(), slc = makeSlicer(cooperative);   /* cooperative hands the thread back every 8 ms at the loops below (the 10,000 city's district was one 20 s task) */
  const sys = buildingSystem(THREE, TSL);
  const rnd = mulberry(seed * 7717 + 5);
  const mix = Array.isArray(styleMix) ? styleMix : Object.entries(styleMix).map(([style, weight]) => ({ style, weight }));
  const pickStyle = () => { const tot = mix.reduce((s, m) => s + (m.weight ?? 1), 0); let r = rnd() * tot; for (const m of mix) { r -= m.weight ?? 1; if (r <= 0) return m; } return mix[0]; };

  // parks are open ground with trees, not buildings
  const parks = footprints.filter(f => f.use === 'park').map(f => f.polygon);
  footprints = footprints.filter(f => f.use !== 'park');
  // ---- 1. every footprint: orientation, street facades, corners --------------------------------------------------------
  const SXd = streetSegIndex(streets, { cell: 32, pad: 26 });   /* which streets are near an edge, from a hash (the facade search asked every street about every edge: the district was quadratic in the lots) */
  const lots = await mapSlice(footprints, slc, (f, i) => {
    let poly = f.polygon.map(p => [p[0], p[1]]);
    const ccw = area2(poly) > 0, E = edges(poly);
    const reach = e => {
      const n = outward(e, ccw); let best = null;
      for (const [si, c] of SXd.closest(e.m[0] + n[0] * 0.5, e.m[1] + n[1] * 0.5)) {
        const st = streets[si]; if (st.kind === 'canal' && !st.facing) continue;
        const toward = (c.p[0] - e.m[0]) * n[0] + (c.p[1] - e.m[1]) * n[1];
        if (!(toward > 0 && c.d < st.width / 2 + 13 && Math.abs(((c.p[0] - e.m[0]) * e.d[0] + (c.p[1] - e.m[1]) * e.d[1])) < e.L * 0.5 + 1)) continue;
        if (!best || c.d < best.d) best = { si, d: c.d, facing: true };
      }
      return best;
    };
    const inner = f.inner?.length ? new Set(f.inner) : null;   /* a building in steps down a hill (settle-ground.js stepFootprints): the walls it shares with its own parts are no front */
    let R = E.map((e, k) => (inner?.has(k) ? null : reach(e, k))), noDoor = false;
    let fronts = R.map((r, k) => (r ? k : -1)).filter(k => k >= 0 && E[k].L > 1.5);
    if (!fronts.length) { /* no street in reach: face the nearest one anyway */
      noDoor = !!inner; let best = inner ? E.findIndex((e, k) => !inner.has(k)) : 0, bd = 1e9; if (best < 0) best = 0; E.forEach((e, k) => { if (inner?.has(k)) return; const n = outward(e, ccw); for (const st of streets) { const d = distToLine(st.line, e.m[0] + n[0] * 3, e.m[1] + n[1] * 3); if (d < bd) { bd = d; best = k; } } });
      fronts = [best];
    }
    fronts.sort((a, b) => (R[a]?.d ?? 99) - (R[b]?.d ?? 99) || E[b].L - E[a].L);
    if (f.front != null && !inner?.has(f.front)) { fronts = [f.front]; noDoor = false; } /* a footprint may name its own front (a wall's outer face) */
    // a corner: two street facades meeting at a convex vertex
    let corner = null;
    for (const a of fronts) for (const b of fronts) if ((a + 1) % poly.length === b && Math.abs(E[a].d[0] * E[b].d[0] + E[a].d[1] * E[b].d[1]) < 0.4) corner = { a, b, v: b };
    return { f, i, poly, ccw, fronts, corner, R, noDoor };
  });

  // ---- 2. style, type, chamfer -----------------------------------------------------------------------------------------
  for (const lot of lots) {
    await slc();
    const m = lot.f.style ? { style: lot.f.style } : pickStyle();
    lot.style = m.style; lot.pack = getStyle(m.style);
    const streetKind = streets[lot.R[lot.fronts[0]]?.si]?.kind || 'residential';
    let use = lot.f.use || m.use || 'residential';
    if (lot.corner && use === 'residential' && ['high', 'main', 'boulevard'].includes(streetKind) && rnd() < (lot.pack.city?.cornerShop ?? 0.6)) use = 'shop';
    else if (use === 'residential' && ['high', 'boulevard'].includes(streetKind) && rnd() < (lot.pack.city?.shops ?? 0.5)) use = rnd() < 0.3 ? 'cafe' : 'shop';
    lot.use = use; lot.streetKind = streetKind;
    let type = lot.f.type || m.type || USE_TO_TYPE[use] || 'house';
    if (type === 'church' && !(lot.pack.types || []).includes('church') && (lot.pack.types || []).includes('temple')) type = 'temple';
    const areaM2 = Math.abs(area2(lot.poly));
    if (type === 'house' && areaM2 > 420 && (lot.pack.types || []).includes('apartment')) type = 'apartment';
    lot.type = type;
    // chamfered corner: cut the corner vertex, the cut becomes a third street facade with the door
    const ch = lot.corner && (lot.pack.city?.chamfer ?? 0);
    if (ch > 0.3) {
      const v = lot.corner.v, n = lot.poly.length, P = lot.poly[v], A = lot.poly[(v - 1 + n) % n], B = lot.poly[(v + 1) % n];
      const da = Math.hypot(P[0] - A[0], P[1] - A[1]), db = Math.hypot(B[0] - P[0], B[1] - P[1]), c = Math.min(ch, da * 0.3, db * 0.3);
      const p1 = [P[0] + (A[0] - P[0]) * c / da, P[1] + (A[1] - P[1]) * c / da], p2 = [P[0] + (B[0] - P[0]) * c / db, P[1] + (B[1] - P[1]) * c / db];
      lot.poly.splice(v, 1, p1, p2);
      lot.fronts = lot.fronts.map(k => (k >= v ? k + 1 : k)); lot.fronts.push(v);
      lot.doorEdges = [v];
    } else if (lot.corner && lot.use !== 'residential') lot.doorEdges = [lot.fronts[0]];
    lot.ground = (() => { const e = edges(lot.poly)[lot.fronts[0]], n = outward(e, lot.ccw); return heightAt(e.m[0] + n[0] * 1.2, e.m[1] + n[1] * 1.2); })();
  }

  // ---- 3. party walls: edges shared with a neighbour (collinear, overlapping), via a coarse spatial hash ---------------
  const G = 8, hash = new Map(), key = (x, z) => `${Math.floor(x / G)},${Math.floor(z / G)}`;
  lots.forEach(l => edges(l.poly).forEach((e, k) => { const kk = key(e.m[0], e.m[1]); if (!hash.has(kk)) hash.set(kk, []); hash.get(kk).push({ l, k, e }); }));
  for (const l of lots) {
    await slc();
    l.party = []; l.neighbours = new Set();
    edges(l.poly).forEach((e, k) => {
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const o of hash.get(`${Math.floor(e.m[0] / G) + dx},${Math.floor(e.m[1] / G) + dz}`) || []) {
        if (o.l === l) continue;
        if (Math.abs(e.d[0] * o.e.d[1] - e.d[1] * o.e.d[0]) > 0.03) continue;
        const off = Math.abs((o.e.a[0] - e.a[0]) * e.d[1] - (o.e.a[1] - e.a[1]) * e.d[0]); if (off > 0.15) continue;
        const t = p => (p[0] - e.a[0]) * e.d[0] + (p[1] - e.a[1]) * e.d[1], t0 = Math.min(t(o.e.a), t(o.e.b)), t1 = Math.max(t(o.e.a), t(o.e.b));
        if (Math.min(t1, e.L) - Math.max(t0, 0) > 0.5) { if (!l.party.includes(k)) l.party.push(k); l.neighbours.add(o.l); }
      }
    });
    l.fronts = l.fronts.filter(k => !l.party.includes(k));
    if (!l.fronts.length) l.fronts = [0];
  }

  /* a part of a stepped building: its door on its own street wall, none when it has no street side (a back row, or one closed in by neighbours); without a door it stands on its own floor, not on the ground outside a wall */
  for (const l of lots) if (l.f.inner) { const open = edges(l.poly).map((e, k) => k).filter((k) => !l.party.includes(k)); if (!l.noDoor && l.party.includes(l.fronts[0])) l.noDoor = true;
    if (l.noDoor) { if (l.party.includes(l.fronts[0]) && open.length) l.fronts = [open[0]]; l.doorEdges = []; let x = 0, z = 0; for (const p of l.poly) { x += p[0] / l.poly.length; z += p[1] / l.poly.length; } l.ground = heightAt(x, z); }
    else if (!l.doorEdges || l.party.includes(l.doorEdges[0])) l.doorEdges = [l.fronts[0]]; }

  // ---- 4. levels: from the data, else the style; terraces step by at most one storey between neighbours ---------------
  for (const l of lots) {
    await slc();
    const predicted = predictBuilding({ style: l.pack, type: l.type, seed: seed * 1000 + l.i, knobs: l.f.knobs });
    l.sH = predicted.K.storeyHeight; l.gH = predicted.K.groundStorey > 0 ? predicted.K.groundStorey : l.sH; l.pl = predicted.K.plinth;
    l.fixed = l.f.levels != null || l.f.height != null;
    l.levels = l.f.levels ?? (l.f.height != null ? Math.max(1, Math.round((l.f.height - l.pl - l.gH) / l.sH) + 1) : predicted.storeys);
    if (!l.fixed && Number.isFinite(+l.f.levelsScale) && +l.f.levelsScale !== 1) l.levels = Math.max(1, Math.round(l.levels * +l.f.levelsScale));   /* the District playground's Height (district-data.js storeys) */
  }
  for (let pass = 0; pass < 3; pass++) for (const l of lots) if (!l.fixed) for (const o of l.neighbours) if (Math.abs(o.levels - l.levels) > 1) l.levels = o.levels + Math.sign(l.levels - o.levels);
  for (const l of lots) l.top = l.ground + l.pl + l.gH + (l.levels - 1) * l.sH;

  // ---- 5. buildings ----------------------------------------------------------------------------------------------------
  // water bodies and earthworks declared by buildings (a reservoir behind a dam, a moat, a wet ditch): the terrain is
  // carved with them, and the host floods each body with the shared water (createLake(env, { level, heightAt: floodAt, bounds, seed }))
  // water body struct, pushed by recipes (dam, star fort, castle) and returned as district.water:
  //  id: name (string, deduplicated); level: P.y of the still surface, m; seed: [x, z] m, a point inside the body to flood from;
  //  bounds: [x0, z0, x1, z1] m; carve[]: { outer: [[x, z]] m, inner?: [[x, z]] m, floor: m } terrain lowered to floor inside
  //  outer and outside inner; barrier[]: { poly: [[x, z]] m, top: m } solid ground for floodAt (a dam's footprint).
  //  floodAt(x, z): carved terrain height raised to each barrier's top inside its poly, m; read by the host's createLake
  const waterBodies = new Map(), water = { push: d => waterBodies.set(d.id, d) };
  const buildings = await mapSlice(lots, slc, l => {
    const knobs = { ...(l.f.knobs || {}) };
    if (l.use === 'cafe') knobs.awnings = 1;
    if (l.use === 'garage') { knobs.door = 'barn'; knobs.doorWidth = 2.6; knobs.doorHeight = 2.3; }
    if (l.use === 'office') knobs.interior = 'office';
    const neighbours = [...l.neighbours].map(o => ({ poly: o.poly, top: o.top - 0.05, base: o.ground }));
    return (stream && !WET_TYPES.has(l.type) ? lazyBuilding : createBuilding)({ THREE, TSL, style: l.pack, type: l.type, seed: seed * 1000 + l.i, footprint: l.poly, storeys: l.levels, front: l.fronts[0], fronts: l.fronts,
      doorEdges: l.doorEdges, party: l.party, ground: l.ground, groundAt: heightAt, water, neighbours, knobs, climate: l.f.climate ?? climate, care: l.f.care ?? care,
      occupancy: 0.35 + rnd() * 0.5 });
  });

  // ---- 6. the street between -------------------------------------------------------------------------------------------
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (const st of streets) for (const p of st.line) { x0 = Math.min(x0, p[0]); z0 = Math.min(z0, p[1]); x1 = Math.max(x1, p[0]); z1 = Math.max(z1, p[1]); }
  for (const l of lots) for (const p of l.poly) { x0 = Math.min(x0, p[0]); z0 = Math.min(z0, p[1]); x1 = Math.max(x1, p[0]); z1 = Math.max(z1, p[1]); }
  const pad = 40, bounds = [x0 - pad, z0 - pad, x1 + pad, z1 + pad];
  const WB = [...waterBodies.values()], ground0 = heightAt, inP = (poly, x, z) => insidePoly(poly, x, z);
  const carved = WB.some(d => d.carve?.length) ? (x, z) => { let h = ground0(x, z); for (const d of WB) for (const c of d.carve || []) if (inP(c.outer, x, z) && !(c.inner && inP(c.inner, x, z))) h = Math.min(h, c.floor ?? h - c.depth); return h; } : ground0;
  const floodAt = (x, z) => { let h = carved(x, z); for (const d of WB) for (const b of d.barrier || []) if (inP(b.poly, x, z)) h = Math.max(h, b.top); return h; };
  const scape = await createStreetscape({ THREE, TSL, streets, heightAt: carved, pools: previewWater ? WB.map(d => ({ ...d, floodAt })) : [], seed, style: streetStyle, bounds, terrain, cooperative, climate: climate || 'temperate', avoid: lots.map(l => l.poly), parks, holes: lots.filter(l => TYPES[l.type]?.cut).map(l => l.poly) });
  // skybridges: { a: [x, z], b: [x, z], y, w?, style? } slung between towers across a street
  const spans = bridges.map((b, k) => {
    const dx = b.b[0] - b.a[0], dz = b.b[1] - b.a[1], L = Math.hypot(dx, dz), u = [dx / L, dz / L], n = [-u[1], u[0]], w = (b.w ?? 3.2) / 2;
    const q = [[b.a[0] - n[0] * w, b.a[1] - n[1] * w], [b.b[0] - n[0] * w, b.b[1] - n[1] * w], [b.b[0] + n[0] * w, b.b[1] + n[1] * w], [b.a[0] + n[0] * w, b.a[1] + n[1] * w]];
    return createBuilding({ THREE, TSL, style: b.style || lots[0]?.pack || 'cyberpunk', type: 'skybridge', seed: seed * 1000 + 900 + k, footprint: area2(q) > 0 ? q : q.reverse(), ground: b.y, storeys: 1 });
  });
  buildings.push(...spans);
  const merged = createStreet({ THREE, TSL, buildings: [...buildings, ...scape.chunks], cellSize, lodNear, lodFar, compact: true, lazyNear, stream });   /* stream = { seed, params, tier, cap, meshlets }: blocks built near-first in slices (city-rings.js) */
  const buildMs = performance.now() - t0;

  const lampsSorted = (cx, cz) => scape.lamps.map(l => [l, (l[0] - cx) ** 2 + (l[2] - cz) ** 2]).sort((a, b) => a[1] - b[1]).slice(0, 32).map(a => a[0]);
  let lastLampPos = null;
  return {
    group: merged.group, buildings, lots, streets, parks, heightAt: carved, groundBefore: heightAt, water: WB, floodAt, bounds, lamps: scape.lamps,
    get stats() { return { ...merged.stats, footprints: footprints.length, streets: streets.length, lamps: scape.lamps.length, buildMs: +buildMs.toFixed(0) }; },
    hero: k => merged.hero(k),
    update(camera, frameMs = 0) {
      merged.update(camera, frameMs);
      const p = camera.position;
      if (!lastLampPos || Math.hypot(p.x - lastLampPos[0], p.z - lastLampPos[1]) > 4) { sys.materials.setLamps(lampsSorted(p.x, p.z)); lastLampPos = [p.x, p.z]; }
    },
    lod: l => merged.lod(l),
    flushNear: () => merged.flushNear(), get nearPending() { return merged.nearPending; }, flushStream: () => merged.flushStream(), get streaming() { return merged.streaming; },
    set(k = {}) { if (k.night != null) sys.interior.U.night.value = k.night; const rest = { ...k }; delete rest.night; if (Object.keys(rest).length) merged.set(rest); },
    rebuild: () => merged.rebuild(),
    dispose() { merged.dispose(); scape.dispose(); },
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Footprint generators for the presets. A district is a grid (or a warped strip) of streets; blocks between them are cut
// into perimeter lots: corner lots face two streets, side lots face one; the block's middle stays open as yards.
// ---------------------------------------------------------------------------------------------------------------------
const R = (rnd, r) => (Array.isArray(r) ? r[0] + (r[1] - r[0]) * rnd() : r);
const rot = (p, c, a) => { const x = p[0] - c[0], z = p[1] - c[1]; return [c[0] + x * Math.cos(a) - z * Math.sin(a), c[1] + x * Math.sin(a) + z * Math.cos(a)]; };

// lots round one rectangular block [bx0,bx1]×[bz0,bz1] (local frame). plot: { w, d, gap, corner }
export function blockLots(rnd, bx0, bx1, bz0, bz1, plot) {
  const out = [], D = Math.min(R(rnd, plot.d), (bz1 - bz0) / 2, (bx1 - bx0) / 2), gap = plot.gap ?? 0;
  const corners = plot.corner !== false;
  const side = (ax, az, ux, uz, L, nx, nz) => { /* along an edge starting at (ax,az), direction u, inward n */
    const start = corners ? D : 0, end = L - (corners ? D : 0);
    let s = start;
    while (s < end - 1.5) {
      let w = R(rnd, plot.w); if (end - (s + w) < R(rnd, plot.w) * 0.5) w = end - s;
      const g = Math.min(gap, w * 0.3), a = s + g / 2, b = s + w - g / 2, d = D * (gap > 0 ? 0.7 + 0.3 * rnd() : 1);
      const p0 = [ax + ux * a, az + uz * a], p1 = [ax + ux * b, az + uz * b];
      out.push([p0, p1, [p1[0] + nx * d, p1[1] + nz * d], [p0[0] + nx * d, p0[1] + nz * d]]);
      s += w;
    }
  };
  side(bx0, bz0, 1, 0, bx1 - bx0, 0, 1); side(bx1, bz1, -1, 0, bx1 - bx0, 0, -1);
  side(bx1, bz0, 0, 1, bz1 - bz0, -1, 0); side(bx0, bz1, 0, -1, bz1 - bz0, 1, 0);
  if (corners) for (const [cx, cz, sx, sz] of [[bx0, bz0, 1, 1], [bx1, bz0, -1, 1], [bx1, bz1, -1, -1], [bx0, bz1, 1, -1]]) {
    const q = [[cx, cz], [cx + sx * D, cz], [cx + sx * D, cz + sz * D], [cx, cz + sz * D]];
    out.push(area2(q) > 0 ? q : q.reverse());
  }
  // detached plots: the house stands back from the street (setback) and off its side boundaries (inset)
  const S = plot.setback ?? 0, I = plot.inset ?? 0;
  const shrink = q => {
    if (!S && !I) return q;
    const e0 = [q[1][0] - q[0][0], q[1][1] - q[0][1]], L0 = Math.hypot(...e0), u = [e0[0] / L0, e0[1] / L0], e3 = [q[3][0] - q[0][0], q[3][1] - q[0][1]], L3 = Math.hypot(...e3), n = [e3[0] / L3, e3[1] / L3];
    const w = L0 - 2 * I, d = L3 - S - I; if (w < 4 || d < 4) return q;
    const o = [q[0][0] + u[0] * I + n[0] * S, q[0][1] + u[1] * I + n[1] * S];
    return [o, [o[0] + u[0] * w, o[1] + u[1] * w], [o[0] + u[0] * w + n[0] * d, o[1] + u[1] * w + n[1] * d], [o[0] + n[0] * d, o[1] + n[1] * d]];
  };
  return out.map(shrink).map(q => (area2(q) > 0 ? q : q.slice().reverse()));
}

// a street grid: xs, zs are street centre positions (local), widths per line; returns streets and lots, rotated
export function gridDistrict({ rnd, xs, zs, wx, wz, kindX, kindZ, plot, angle = 0, origin = [0, 0], skipBlock = () => false, useOf = () => 'residential' }) {
  const streets = [], footprints = [];
  const T = p => rot([p[0] + origin[0], p[1] + origin[1]], origin, angle);
  xs.forEach((x, i) => streets.push({ line: [T([x, zs[0] - 20]), T([x, zs.at(-1) + 20])], width: wx[i], kind: kindX[i] }));
  zs.forEach((z, j) => streets.push({ line: [T([xs[0] - 20, z]), T([xs.at(-1) + 20, z])], width: wz[j], kind: kindZ[j] }));
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
    if (skipBlock(i, j)) continue;
    const bx0 = xs[i] + wx[i] / 2, bx1 = xs[i + 1] - wx[i + 1] / 2, bz0 = zs[j] + wz[j] / 2, bz1 = zs[j + 1] - wz[j + 1] / 2;
    for (const q of blockLots(rnd, bx0, bx1, bz0, bz1, typeof plot === 'function' ? plot(i, j) : plot)) footprints.push({ polygon: q.map(T), use: useOf(i, j, q) });
  }
  return { streets, footprints };
}

// ---------------------------------------------------------------------------------------------------------------------
// District presets: each returns { footprints, streets, heightAt, styleMix, streetStyle, climate, cam, tgt }
// ---------------------------------------------------------------------------------------------------------------------
const hill = (cx, cz, h, s) => (x, z) => h * Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (2 * s * s));
const even = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1));
const box = (cx, cz, w, d, a = 0) => { const q = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([x, z]) => [cx + x * Math.cos(a) - z * Math.sin(a), cz + x * Math.sin(a) + z * Math.cos(a)]); return area2(q) > 0 ? q : q.reverse(); };
const smooth01 = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const pick = (rnd, list) => list[Math.floor(rnd() * list.length)];
const lv = (type, rnd) => { const r2 = TYPES[type].storeys; return Math.round(r2[0] + (r2[1] - r2[0]) * rnd()); };
// a tower footprint of its type's own size (or w across) at (cx, cz), turned by a
const tower = (type, style, cx, cz, a, rnd, w) => { const T = TYPES[type], W2 = w ?? T.width[0] + (T.width[1] - T.width[0]) * rnd(), D = w ?? T.depth[0] + (T.depth[1] - T.depth[0]) * rnd(); return { polygon: box(cx, cz, W2, D, a), type, style, levels: lv(type, rnd) }; };
// a footprint's long side and short side (or with centre = true, its centre)
const sizeOf = (q, centre) => { if (centre) return [q.reduce((s2, p) => s2 + p[0], 0) / q.length, q.reduce((s2, p) => s2 + p[1], 0) / q.length]; const e = q.map((p, i) => Math.hypot(q[(i + 1) % q.length][0] - p[0], q[(i + 1) % q.length][1] - p[1])); return [Math.max(...e), Math.min(...e)]; };
const smoothEdge = (r, a, b) => { const t = Math.min(1, Math.max(0, (r - a) / (b - a))); return 0.15 + 0.85 * t * t * (3 - 2 * t); };
const insidePoly = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };


// a fortified line along a path of [x, z]: wall stretches between towers, gatehouses on chosen stretches. Every piece is
// its own footprint (so the terrain stays whole inside); a stretch's first edge is its outer face (front: 0)
export function fortLine(path, { closed = true, every = 34, style = 'english', wall = 'citywall', tower = 'walltower', T = 3.2, towerW = 9, gates = [], centre = [0, 0] } = {}) {
  const P = closed ? [...path, path[0]] : path, pts = [];
  for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / every)); for (let k = 0; k < n; k++) pts.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); }
  if (!closed) pts.push(P.at(-1));
  const fp = [], ccw4 = q => (area2(q) > 0 ? q : [q[1], q[0], q[3], q[2]]);
  const rect = (p, q, w, outN) => { const d = [q[0] - p[0], q[1] - p[1]], L = Math.hypot(...d), dn = [d[0] / L, d[1] / L]; return ccw4([[p[0] + outN[0] * w / 2, p[1] + outN[1] * w / 2], [q[0] + outN[0] * w / 2, q[1] + outN[1] * w / 2], [q[0] - outN[0] * w / 2, q[1] - outN[1] * w / 2], [p[0] - outN[0] * w / 2, p[1] - outN[1] * w / 2]]); };
  const nS = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < nS; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], d = [b[0] - a[0], b[1] - a[1]], L = Math.hypot(...d), dn = [d[0] / L, d[1] / L];
    let n = [-dn[1], dn[0]]; const m = [(a[0] + b[0]) / 2 - centre[0], (a[1] + b[1]) / 2 - centre[1]]; if (n[0] * m[0] + n[1] * m[1] < 0) n = [-n[0], -n[1]];
    const p0 = [a[0] + dn[0] * towerW * 0.42, a[1] + dn[1] * towerW * 0.42], p1 = [b[0] - dn[0] * towerW * 0.42, b[1] - dn[1] * towerW * 0.42];
    if (gates.includes(i) && L > 30) { const g = 20, mA = [(a[0] + b[0]) / 2 - dn[0] * g / 2, (a[1] + b[1]) / 2 - dn[1] * g / 2], mB = [(a[0] + b[0]) / 2 + dn[0] * g / 2, (a[1] + b[1]) / 2 + dn[1] * g / 2];
      fp.push({ polygon: rect(p0, mA, T, n), type: wall, style, levels: 1, front: 0 }, { polygon: rect(mB, p1, T, n), type: wall, style, levels: 1, front: 0 }, { polygon: rect(mA, mB, 11, n), type: 'gatehouse', style, levels: 1, front: 0 }); }
    else fp.push({ polygon: rect(p0, p1, T, n), type: wall, style, levels: 1, front: 0 });
    if (closed || i > 0) { const ang = Math.atan2(dn[1], dn[0]); fp.push({ polygon: box(a[0], a[1], towerW, towerW, ang), type: tower, style, levels: 1 }); }
  }
  return fp;
}

export const districtPresets = {
  'Tuscan hill town': (seed = 1) => {
    const rnd = mulberry(seed * 11 + 1), heightAt = hill(0, 0, 26, 95);
    const g = gridDistrict({ rnd, xs: even(-120, 120, 6), zs: even(-110, 110, 6), wx: [5, 5, 6, 6, 5, 5], wz: [5, 5, 6, 6, 5, 5], kindX: Array(6).fill('lane'), kindZ: Array(6).fill('lane'), angle: 0.32,
      plot: { w: [6, 11], d: [9, 13] }, skipBlock: (i, j) => i === 2 && j === 2 });
    g.footprints.push({ polygon: [[-6, -16], [6, -16], [6, 12], [-6, 12]].map(p => rot(p, [0, 0], 0.32)), use: 'church' });
    return { ...g, heightAt, styleMix: { tuscan: 1 }, streetStyle: { surface: { lane: 'setts' }, lamps: 'bracket' }, climate: 'temperate', cam: [-150, 75, 170], tgt: [0, 15, 0] };
  },
  'English high street': (seed = 2) => {
    const rnd = mulberry(seed * 11 + 1);
    const g = gridDistrict({ rnd, xs: [-150, -60, 30, 120], zs: [-75, 0, 75], wx: [9, 9, 9, 9], wz: [9, 15, 9], kindX: Array(4).fill('residential'), kindZ: ['residential', 'high', 'residential'],
      plot: { w: [4.8, 7.2], d: [9, 13], corner: true } });
    return { ...g, heightAt: () => 0, styleMix: [{ style: 'english', weight: 3 }, { style: 'georgian', weight: 2 }], streetStyle: { bollards: true }, climate: 'humid', cam: [30, 6.5, 4.5], tgt: [-30, 4, -1] };
  },
  'Kyoto backstreet': (seed = 3) => {
    const rnd = mulberry(seed * 11 + 1), heightAt = (x, z) => 0.05 * x + 0.02 * z;
    const g = gridDistrict({ rnd, xs: [-90, -20, 50, 120], zs: [-30, 0, 30], wx: [4, 3.5, 4, 4], wz: [4, 4.5, 4], kindX: Array(4).fill('lane'), kindZ: Array(3).fill('lane'),
      plot: { w: [5.4, 7.3], d: [11, 13.5] } });
    g.footprints.push({ polygon: [[-2, 2.5], [2, 2.5], [2, 6], [-2, 6]].map(p => [p[0] + 85, p[1]]), use: 'gate', style: 'temple' });
    return { ...g, heightAt, styleMix: [{ style: 'machiya', weight: 10 }, { style: 'japan-modern', weight: 1 }], streetStyle: { poles: true, bikes: true, surface: { lane: 'flagstones' }, lamps: 'bracket' }, climate: 'humid', cam: [26, 4.6, 1.2], tgt: [-10, 3.2, 0] };
  },
  'Paris boulevard': (seed = 4) => {
    const rnd = mulberry(seed * 11 + 1);
    const g = gridDistrict({ rnd, xs: [-160, -80, 0, 80, 160], zs: [-70, 0, 70], wx: [14, 14, 14, 14, 14], wz: [14, 34, 14], kindX: Array(5).fill('main'), kindZ: ['main', 'boulevard', 'main'],
      plot: { w: [14, 22], d: [15, 18] } });
    return { ...g, heightAt: () => 0, styleMix: { haussmann: 1 }, streetStyle: {}, climate: 'temperate', cam: [34, 7, 9], tgt: [-20, 8, 0] };
  },
  'Dutch canal': (seed = 5) => {
    const rnd = mulberry(seed * 11 + 1), streets = [], footprints = [];
    streets.push({ line: [[-140, 0], [140, 0]], width: 14, kind: 'canal' });
    for (const s of [-1, 1]) streets.push({ line: [[-140, s * 10.5], [140, s * 10.5]], width: 7, kind: 'quay', waterSide: -s });
    streets.push({ line: [[-140, -36], [140, -36]], width: 8, kind: 'residential' }, { line: [[-140, 36], [140, 36]], width: 8, kind: 'residential' });
    for (const s of [-1, 1]) { let x = -130; while (x < 125) { const w = R(rnd, [5.5, 7.5]), d = R(rnd, [12, 15]), z0 = s * 14, z1 = s * (14 + d); const q = [[x, z0], [x + w, z0], [x + w, z1], [x, z1]]; footprints.push({ polygon: area2(q) > 0 ? q : q.reverse(), use: 'residential' }); x += w; } }
    return { streets, footprints, heightAt: () => 0, styleMix: { dutch: 1 }, streetStyle: { bikes: true }, climate: 'coastal', cam: [34, 5.5, 4], tgt: [-20, 5, 0] };
  },
  'Cycladic village on a slope': (seed = 6) => {
    const rnd = mulberry(seed * 11 + 1), heightAt = (x, z) => 0.24 * (z + 80) + 2.5 * Math.sin(x * 0.05);
    const g = gridDistrict({ rnd, xs: even(-80, 80, 7), zs: even(-75, 75, 7), wx: Array(7).fill(3.2), wz: Array(7).fill(3.6), kindX: Array(7).fill('lane'), kindZ: Array(7).fill('lane'), angle: 0.12,
      plot: { w: [6, 9.5], d: [6.5, 9], gap: 0 } });
    return { ...g, heightAt, styleMix: { cycladic: 1 }, streetStyle: { surface: { lane: 'cycladic' }, lamps: 'bracket' }, climate: 'coastal', cam: [-70, 50, -110], tgt: [0, 18, 0] };
  },
  'Moroccan medina': (seed = 7) => {
    const rnd = mulberry(seed * 11 + 1), heightAt = (x, z) => 1.5 * Math.sin(x * 0.02) * Math.cos(z * 0.025);
    const g = gridDistrict({ rnd, xs: even(-110, 110, 6), zs: even(-100, 100, 6), wx: [3, 3, 4.5, 3, 3, 3], wz: [3, 3, 4.5, 3, 3, 3], kindX: ['alley', 'alley', 'lane', 'alley', 'alley', 'alley'], kindZ: ['alley', 'alley', 'lane', 'alley', 'alley', 'alley'], angle: -0.2,
      plot: { w: [11, 15], d: [12, 15] } });
    return { ...g, heightAt, styleMix: [{ style: 'riad', weight: 6 }, { style: 'kasbah', weight: 1 }], streetStyle: { surface: { lane: 'earth', alley: 'earth' } }, climate: 'arid', cam: [45, 26, 55], tgt: [0, 4, 0] };
  },
  'Amalfi cliff village': (seed = 9) => {
    // contour lanes across a steep cliff, stair-lanes straight up it; every house takes its own lane's level
    const rnd = mulberry(seed * 11 + 1), heightAt = (x, z) => 0.62 * (z + 70) + 3 * Math.sin(x * 0.04) + 0.0012 * x * x;
    const g = gridDistrict({ rnd, xs: even(-96, 96, 6), zs: even(-62, 82, 9), wx: Array(6).fill(3), wz: Array(9).fill(3.4), kindX: Array(6).fill('stairs'), kindZ: Array(9).fill('lane'), angle: 0.05,
      plot: { w: [5.5, 9], d: [6.5, 8] } });
    g.footprints.push({ polygon: [[-6, -8], [6, -8], [6, 6], [-6, 6]].map(p => [p[0] + 2, p[1] + 3]), use: 'church' });
    return { ...g, heightAt, styleMix: { amalfi: 1 }, streetStyle: { surface: { lane: 'flagstones' }, lamps: 'bracket' }, climate: 'coastal', cam: [-30, 14, -105], tgt: [5, 42, 15] };
  },
  'Jaipur bazaar': (seed = 10) => {
    // a bazaar street of havelis with shops below, side lanes, wires everywhere
    const rnd = mulberry(seed * 11 + 1);
    const g = gridDistrict({ rnd, xs: [-120, -50, 20, 90], zs: [-60, 0, 60], wx: [5, 5, 5, 5], wz: [5, 11, 5], kindX: Array(4).fill('lane'), kindZ: ['lane', 'high', 'lane'],
      plot: { w: [9, 13], d: [11, 14] } });
    return { ...g, heightAt: () => 0, styleMix: { haveli: 1 }, streetStyle: { poles: true, bikes: true, surface: { lane: 'earth', high: 'setts' }, lamps: 'bracket' }, climate: 'arid', cam: [28, 5, 3], tgt: [-25, 6, -1] };
  },
  'Tokyo backstreet': (seed = 11) => {
    // narrow mid-rises on small plots, glowing vertical signs, vending machines, poles and wires
    const rnd = mulberry(seed * 11 + 1);
    const g = gridDistrict({ rnd, xs: [-90, -30, 30, 90], zs: [-45, 0, 45], wx: [6, 5, 6, 6], wz: [6, 5.5, 6], kindX: ['residential', 'lane', 'residential', 'lane'], kindZ: ['lane', 'lane', 'lane'],
      plot: { w: [5, 9], d: [11, 15] } });
    return { ...g, heightAt: () => 0, styleMix: [{ style: 'tokyo', weight: 4 }, { style: 'japan-modern', weight: 1 }], streetStyle: { poles: true, bikes: true, vending: true, lamps: 'bracket', surface: { lane: 'asphalt' } }, climate: 'humid', cam: [26, 4.5, 1.5], tgt: [-15, 8, 0] };
  },
  'New England village green': (seed = 12) => {
    // detached clapboard houses set back on big lots round a green with its white church
    const rnd = mulberry(seed * 11 + 1);
    const g = gridDistrict({ rnd, xs: [-150, -60, 30, 120], zs: [-110, -20, 70], wx: [9, 9, 9, 9], wz: [9, 9, 9], kindX: Array(4).fill('residential'), kindZ: Array(3).fill('residential'),
      plot: { w: [18, 26], d: [22, 30], setback: 8, inset: 3.5 }, skipBlock: (i, j) => i === 1 && j === 0 });
    const b0 = [-60 + 4.5, -20 + 4.5 - 90 + 4.5], green = [[-55.5, -105.5], [25.5, -105.5], [25.5, -24.5], [-55.5, -24.5]];
    g.footprints.push({ polygon: green, use: 'park' });
    g.footprints.push({ polygon: [[-21, -45], [-9, -45], [-9, -25], [-21, -25]], use: 'church', style: 'newengland' });
    void b0;
    return { ...g, heightAt: (x, z) => 2 * Math.sin(x * 0.012) + 1.5 * Math.cos(z * 0.015), styleMix: { newengland: 1 }, streetStyle: { kinds: { residential: { pavement: 2.4, trees: true } } }, climate: 'cold', cam: [70, 22, -150], tgt: [-15, 4, -60] };
  },
  'Soviet microdistrict': (seed = 13) => {
    // long panel slabs along service roads, open ground and trees between, a ring road outside
    const rnd = mulberry(seed * 11 + 1), streets = [], footprints = [];
    streets.push({ line: [[-180, -150], [180, -150]], width: 16, kind: 'main' }, { line: [[-180, 150], [180, 150]], width: 16, kind: 'main' });
    streets.push({ line: [[-180, -150], [-180, 150]], width: 16, kind: 'main' }, { line: [[180, -150], [180, 150]], width: 16, kind: 'main' });
    for (const z of [-90, -10, 70]) {
      streets.push({ line: [[-172, z], [172, z]], width: 7, kind: 'residential' });
      let x = -160;
      while (x < 140) {
        const w = R(rnd, [48, 84]); if (x + w > 165) break;
        for (const s of [-1, 1]) { const z0 = z + s * 14, z1 = z + s * 26; const q = [[x, z0], [x + w, z0], [x + w, z1], [x, z1]]; footprints.push({ polygon: area2(q) > 0 ? q : q.reverse(), use: 'apartments', levels: Math.round(R(rnd, [5, 9])) }); }
        x += w + R(rnd, [14, 26]);
      }
      const q = [[-165, z + 30], [165, z + 30], [165, z + 46], [-165, z + 46]];
      if (z + 46 < 140) footprints.push({ polygon: q, use: 'park' });
    }
    return { streets, footprints, heightAt: () => 0, styleMix: [{ style: 'panel', weight: 6 }, { style: 'brutalist', weight: 1 }], streetStyle: {}, climate: 'cold', cam: [-150, 40, -190], tgt: [-40, 10, -60] };
  },
  'Djenné earthen quarter': (seed = 14) => {
    // Sahel mud-brick houses on sandy lanes in the rainy season, an open market square
    const rnd = mulberry(seed * 11 + 1), heightAt = (x, z) => 1.2 * Math.sin(x * 0.03) * Math.cos(z * 0.02);
    const g = gridDistrict({ rnd, xs: even(-100, 100, 6), zs: even(-90, 90, 6), wx: [4, 3.5, 6, 3.5, 4, 4], wz: [4, 3.5, 6, 3.5, 4, 4], kindX: ['alley', 'alley', 'lane', 'alley', 'alley', 'alley'], kindZ: ['alley', 'alley', 'lane', 'alley', 'alley', 'alley'], angle: 0.15,
      plot: { w: [7, 11], d: [8, 11] }, skipBlock: (i, j) => i === 2 && j === 2 });
    return { ...g, heightAt, styleMix: { sahel: 1 }, streetStyle: { surface: { lane: 'earth', alley: 'earth' }, lamps: 'bracket' }, climate: 'humid', cam: [32.3, 4.2, -13.3], tgt: [-17.1, 5, -20.8] };
  },
  'Frontier outpost (desert)': (seed = 15) => {
    // prefab modules and container stacks along a dirt track, hangars and a pad with a ship, a dome, a mast; dunes all round
    const rnd = mulberry(seed * 11 + 1), dunes = (x, z) => 2.6 * Math.sin(x * 0.045 + Math.sin(z * 0.02) * 2) * Math.cos(z * 0.035) + 1.2 * Math.sin((x + z) * 0.09);
    const heightAt = (x, z) => dunes(x, z) * smoothEdge(Math.hypot(x / 1.2, z), 70, 150);
    const streets = [{ line: [[-150, 0], [150, 0]], width: 9, kind: 'main' }, { line: [[-30, -110], [-30, 0]], width: 7, kind: 'residential' }, { line: [[40, 0], [40, 90]], width: 7, kind: 'residential' }];
    const fp = [];
    for (let x = -120; x < 100; x += 16 + rnd() * 6) for (const s of [-1, 1]) {
      if (Math.abs(x + 30) < 10 || Math.abs(x - 40) < 10) continue;
      const t = rnd(), type = t < 0.55 ? 'house' : t < 0.8 ? 'containers' : 'warehouse', w = type === 'containers' ? 13 : 9 + rnd() * 6, d = type === 'containers' ? 8 : 7 + rnd() * 3;
      fp.push({ polygon: box(x + w / 2, s * (4.5 + 3 + d / 2 + rnd() * 3), w, d, 0), type, style: 'frontier', levels: type === 'containers' ? 2 + Math.floor(rnd() * 2) : 1 + Math.floor(rnd() * 1.6) });
    }
    fp.push({ polygon: box(-60, -50, 26, 36, 0), type: 'hangar', style: 'frontier', levels: 1 }, { polygon: box(-5, -50, 24, 34, 0), type: 'hangar', style: 'frontier', levels: 1 });
    fp.push({ polygon: box(80, 45, 30, 30, 0), type: 'landingpad', style: 'frontier', levels: 1 }, { polygon: box(80, 85, 36, 24, Math.PI / 2 + 0.3), type: 'spaceship', style: 'frontier', levels: 1 });
    fp.push({ polygon: box(15, 50, 24, 24, 0), type: 'domehab', style: 'arcology', levels: 1 }, { polygon: box(-70, 45, 18, 14, 0), type: 'commsmast', style: 'frontier', levels: 1 });
    fp.push({ polygon: box(48, 36, 11, 11, 0), type: 'controltower', style: 'frontier', levels: 1 });
    return { streets, footprints: fp, heightAt, styleMix: { frontier: 1 }, streetStyle: { surface: { main: 'earth', residential: 'earth' }, lamps: 'pole' }, climate: 'arid', care: 0.4, cam: [-110, 26, 95], tgt: [0, 2, 10] };
  },
  'Cyberpunk street (night, rain)': (seed = 16) => {
    // narrow canyons of stained megablocks, neon and holo billboards, skybridges between the towers, everything wet
    const rnd = mulberry(seed * 11 + 1), xs = even(-110, 110, 6), zs = even(-90, 90, 5);
    const g = gridDistrict({ rnd, xs, zs, wx: xs.map((_, i) => (i === 2 ? 14 : 9)), wz: zs.map((_, i) => (i === 2 ? 14 : 8)), kindX: xs.map((_, i) => (i === 2 ? 'high' : 'main')), kindZ: zs.map((_, i) => (i === 2 ? 'high' : 'main')),
      plot: { w: [11, 18], d: [14, 20] } });
    for (const f of g.footprints) f.levels = Math.round(6 + Math.pow(rnd(), 1.6) * 18);
    const bridges = [];
    const holder = (x, z) => g.footprints.find(f => insidePoly(f.polygon, x, z));
    for (let i = 1; i < xs.length - 1; i++) for (let k = 0; k < 3; k++) {
      const x = xs[i], w = i === 2 ? 14 : 9, z = zs[0] + 12 + rnd() * (zs.at(-1) - zs[0] - 24), A = holder(x - w / 2 - 3, z), B = holder(x + w / 2 + 3, z);
      if (!A || !B) continue;
      const y = 3.1 * (2 + Math.floor(rnd() * (Math.min(A.levels, B.levels) - 4)));
      if (y > 3.1 * (Math.min(A.levels, B.levels) - 2) || y < 8) continue;
      bridges.push({ a: [x - w / 2 - 0.4, z], b: [x + w / 2 + 0.4, z], y, w: 3.2 });
    }
    return { ...g, bridges, heightAt: () => 0, styleMix: [{ style: 'cyberpunk', weight: 6 }, { style: 'tokyo', weight: 1 }], streetStyle: { lamps: 'pole' }, climate: 'humid', care: 0.25,
      wear: { wet: 0.9, age: 0.7 }, night: 1, cam: [-24, 3.2, -82], tgt: [-21, 13, -10] };
  },
  'Landing field': (seed = 17) => {
    // a concrete apron with pads and parked ships, a row of hangars, a control tower, fuel and comms, container stores
    const rnd = mulberry(seed * 11 + 1);
    const streets = [{ line: [[-180, 0], [180, 0]], width: 46, kind: 'main' }, { line: [[-180, -62], [180, -62]], width: 10, kind: 'residential' }, { line: [[150, -62], [150, 90]], width: 10, kind: 'residential' }];
    const fp = [];
    for (let k = 0; k < 5; k++) fp.push({ polygon: box(-130 + k * 40, -38, 30, 36, 0), type: 'hangar', style: 'frontier', levels: 1 });
    for (let k = 0; k < 4; k++) fp.push({ polygon: box(-120 + k * 62, 46, 32, 32, 0), type: 'landingpad', style: k % 2 ? 'arcology' : 'frontier', levels: 1 });
    for (let k = 0; k < 4; k++) fp.push({ polygon: box(-140 + k * 70 + rnd() * 10, 3, 38 + rnd() * 6, 22 + rnd() * 6, rnd() * 0.6 - 0.3), type: 'spaceship', style: 'frontier', levels: 1 });
    fp.push({ polygon: box(120, 40, 12, 12, 0), type: 'controltower', style: 'arcology', levels: 1 }, { polygon: box(120, 78, 18, 14, 0), type: 'commsmast', style: 'frontier', levels: 1 });
    for (let k = 0; k < 4; k++) fp.push({ polygon: box(70 + k * 18, -84, 14, 13, 0), type: 'containers', style: 'frontier', levels: 2 + (k % 2) });
    fp.push({ polygon: box(-60, -86, 40, 18, 0), type: 'warehouse', style: 'frontier', levels: 2 });
    return { streets, footprints: fp, heightAt: () => 0, styleMix: { frontier: 1 }, streetStyle: { surface: { main: 'asphalt', residential: 'asphalt' }, lamps: 'pole' }, climate: 'arid', care: 0.6, cam: [-170, 40, 130], tgt: [-20, 0, 0] };
  },
  'Arcology terrace garden': (seed = 18) => {
    // white terraced arcologies round a central garden with glass domes, a pad and its control tower on the edge
    const rnd = mulberry(seed * 11 + 1), streets = [], fp = [];
    for (const z of [-75, 75]) streets.push({ line: [[-170, z], [170, z]], width: 18, kind: 'boulevard' });
    for (const x of [-120, 120]) streets.push({ line: [[x, -170], [x, 170]], width: 18, kind: 'boulevard' });
    for (const [cx, cz, a] of [[-60, -125, 0], [60, -125, 0], [-60, 125, 0], [60, 125, 0], [-170, 0, Math.PI / 2], [170, 0, Math.PI / 2]])
      fp.push({ polygon: box(cx, cz, 70 + rnd() * 20, 48 + rnd() * 10, a), type: 'apartment', style: 'arcology', levels: 9 + Math.floor(rnd() * 7) });
    for (const [cx, cz] of [[-90, -40], [90, 40]]) fp.push({ polygon: box(cx, cz, 44, 34, 0), type: 'civic', style: 'arcology', levels: 6 + Math.floor(rnd() * 3) });
    fp.push({ polygon: box(0, 0, 150, 90, 0), use: 'park' });
    for (const [cx, cz, d] of [[-30, 10, 28], [28, -15, 22], [55, 22, 16]]) fp.push({ polygon: box(cx, cz, d, d, 0), type: 'domehab', style: 'arcology', levels: 1 });
    fp.push({ polygon: box(-90, 45, 30, 30, 0), type: 'landingpad', style: 'arcology', levels: 1 }, { polygon: box(-65, 58, 11, 11, 0), type: 'controltower', style: 'arcology', levels: 1 });
    return { streets, footprints: fp, heightAt: () => 0, styleMix: { arcology: 1 }, streetStyle: { surface: { boulevard: 'slabs' } }, climate: 'temperate', care: 0.95, cam: [-150, 60, -150], tgt: [0, 8, 0] };
  },
  'Dubai downtown (skyline)': (seed = 19) => {
    // a desert grid of wide boulevards and a canal; a supertall in the middle, glass towers on stone podiums round it
    const rnd = mulberry(seed * 11 + 1), streets = [], fp = [], xs = even(-330, 330, 6), zs = even(-260, 260, 5);
    xs.forEach(x => streets.push({ line: [[x, -300], [x, 300]], width: 26, kind: 'boulevard' }));
    zs.forEach((z, j) => streets.push({ line: [[-370, z], [370, z]], width: j === 2 ? 70 : 24, kind: j === 2 ? 'canal' : 'boulevard' }));
    for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
      const x0 = xs[i] + 22, x1 = xs[i + 1] - 22, z0 = zs[j] + (j === 2 ? 50 : 20), z1 = zs[j + 1] - (j === 1 ? 50 : 20), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      if (i === 2 && j === 1) { fp.push(tower('supertall', 'gulf', cx, cz, 0, rnd, 78)); continue; }
      const n = 1 + Math.floor(rnd() * 2.2);
      for (let k = 0; k < n; k++) {
        const t = pick(rnd, ['twisttower', 'glasstower', 'penciltower', 'diagridtower', 'glasstower', 'twisttower']), u = n === 1 ? 0.5 : (k + 0.5) / n;
        fp.push(tower(t, 'gulf', x0 + (x1 - x0) * u, cz + (rnd() - 0.5) * (z1 - z0) * 0.3, (rnd() - 0.5) * 0.3, rnd));
      }
      fp.push({ polygon: box(cx, z0 + 10, (x1 - x0) * 0.8, 14), type: 'apartment', style: 'gulf', levels: 4 + Math.floor(rnd() * 4) });
    }
    return { streets, footprints: fp, heightAt: (x, z) => 1.5 * Math.sin(x * 0.01) * Math.cos(z * 0.012) * smoothEdge(Math.hypot(x, z), 380, 600), styleMix: { gulf: 1 }, streetStyle: { surface: { boulevard: 'asphalt' } },
      climate: 'arid', care: 0.9, fog: 0.00045, shadow: 520, cellSize: 120, cam: [-520, 140, -560], tgt: [0, 160, 0] };
  },
  'Manhattan midtown': (seed = 20) => {
    // avenues and cross streets on the rotated grid; Deco towers, glass slabs, pencils and one bundled giant among
    // ten- to twenty-storey blocks of stone and brick
    const rnd = mulberry(seed * 11 + 1), A = 0.5, xs = even(-420, 420, 4), zs = even(-220, 220, 6);
    const g = gridDistrict({ rnd, xs, zs, wx: xs.map(() => 30), wz: zs.map(() => 18), kindX: xs.map(() => 'boulevard'), kindZ: zs.map(() => 'main'), angle: A,
      plot: { w: [18, 34], d: [26, 31] } });
    for (const f of g.footprints) {
      const r = rnd(), [w, d] = sizeOf(f.polygon);
      if (r < 0.1 && w > 24) Object.assign(f, { type: 'decotower', style: 'artdeco', levels: lv('decotower', rnd) });
      else if (r < 0.17 && w > 22) Object.assign(f, { type: 'glasstower', style: 'corporate', levels: lv('glasstower', rnd) });
      else if (r < 0.22 && w < 26) Object.assign(f, { type: 'penciltower', style: 'corporate', levels: lv('penciltower', rnd) });
      else Object.assign(f, { style: rnd() < 0.7 ? 'artdeco' : 'corporate', type: 'apartment', levels: 8 + Math.floor(rnd() ** 1.5 * 14) });
      void d;
    }
    const big = g.footprints.reduce((b2, f) => (sizeOf(f.polygon)[0] > sizeOf(b2.polygon)[0] ? f : b2));
    Object.assign(big, { type: 'bundletower', style: 'corporate', levels: lv('bundletower', rnd) });
    return { ...g, heightAt: () => 0, styleMix: { artdeco: 1 }, streetStyle: {}, climate: 'temperate', care: 0.6, fog: 0.0007, shadow: 420, cellSize: 96, cam: [-380, 60, -420], tgt: [0, 120, 0] };
  },
  'Shanghai riverfront': (seed = 21) => {
    // a wide river bend; on the far bank a cluster of supertalls and glass towers, on the near bank a stone embankment
    const rnd = mulberry(seed * 11 + 1), streets = [], fp = [];
    streets.push({ line: [[-800, -60], [-300, -20], [0, 0], [300, -30], [800, -80]], width: 300, kind: 'canal' });
    streets.push({ line: [[-700, -230], [700, -240]], width: 22, kind: 'boulevard' }, { line: [[-700, 200], [700, 190]], width: 24, kind: 'boulevard' }, { line: [[-700, 420], [700, 410]], width: 24, kind: 'boulevard' });
    for (const x of [-400, -150, 100, 350]) streets.push({ line: [[x, 160], [x, 600]], width: 22, kind: 'boulevard' });
    const cl = [['twisttower', 0, 300, 50], ['supertall', -95, 330, 70], ['glasstower', 100, 300, 50], ['prismtower', -230, 300, 48], ['diagridtower', 230, 320, 42], ['linkedtowers', 200, 520, 72]];
    for (const [t, x, z, w] of cl) fp.push(tower(t, 'corporate', x, z, (rnd() - 0.5) * 0.4, rnd, w));
    for (let k = 0; k < 26; k++) { const x = -620 + rnd() * 1240, z = 250 + rnd() * 320; if (fp.some(f => Math.hypot(sizeOf(f.polygon, true)[0] - x, sizeOf(f.polygon, true)[1] - z) < 60)) continue; fp.push(tower(pick(rnd, ['glasstower', 'penciltower', 'glasstower', 'twisttower']), 'corporate', x, z, (rnd() - 0.5) * 0.6, rnd)); }
    for (let x = -600; x < 600; x += 34 + rnd() * 10) fp.push({ polygon: box(x, -268, 30, 24), type: rnd() < 0.5 ? 'civic' : 'apartment', style: rnd() < 0.6 ? 'artdeco' : 'haussmann', levels: 5 + Math.floor(rnd() * 4) });
    return { streets, footprints: fp, heightAt: () => 0, styleMix: { corporate: 1 }, streetStyle: { surface: { boulevard: 'asphalt' } }, climate: 'humid', care: 0.85, fog: 0.0006, shadow: 600, cellSize: 120, cam: [-80, 22, -120], tgt: [0, 160, 300] };
  },
  'Hong Kong harbour': (seed = 22) => {
    // the harbour in front, a waterfront of glass and prism towers, estates climbing a steep green slope behind
    const rnd = mulberry(seed * 11 + 1), streets = [], fp = [];
    const heightAt = (x, z) => (z < -80 ? 0 : Math.pow((z + 80) / 420, 1.5) * 150 + 12 * Math.sin(x * 0.012) * smooth01((z + 20) / 200));
    streets.push({ line: [[-700, -260], [700, -260]], width: 300, kind: 'canal' }, { line: [[-700, -95], [700, -95]], width: 22, kind: 'main' });
    for (const z of [40, 160, 270]) streets.push({ line: [[-650, z], [650, z + 10]], width: 10, kind: 'residential' });
    for (const x of [-450, -100, 250]) streets.push({ line: [[x, -95], [x + 60, 330]], width: 9, kind: 'residential' });
    for (const [t, x, w] of [['prismtower', -60, 50], ['glasstower', 70, 54], ['glasstower', -200, 46], ['twisttower', 220, 46], ['penciltower', 330, 22], ['glasstower', -340, 44], ['prismtower', 450, 46]])
      fp.push(tower(t, 'corporate', x, -50 + rnd() * 10, 0, rnd, w));
    for (const z of [95, 210, 320]) for (let x = -600; x < 600; x += 95 + rnd() * 40) if (rnd() < 0.8) fp.push({ polygon: box(x, z, 80 + rnd() * 20, 32, (rnd() - 0.5) * 0.3), type: 'hkestate', style: 'hongkong', levels: lv('hkestate', rnd) });
    for (let x = -620; x < 620; x += 24 + rnd() * 8) if (rnd() < 0.6) fp.push({ polygon: box(x, 10 + rnd() * 10, 18, 20), type: 'apartment', style: 'hongkong', levels: 12 + Math.floor(rnd() * 14) });
    return { streets, footprints: fp, heightAt, styleMix: { hongkong: 1 }, streetStyle: {}, climate: 'humid', care: 0.5, fog: 0.0006, shadow: 650, cellSize: 96, cam: [120, 70, -400], tgt: [0, 110, 100] };
  },
  'Sci-fi megacity (night)': (seed = 23) => {
    // cyberpunk blocks and skybridges at the foot, supertalls of every sci-fi kind above, a space elevator far off
    const rnd = mulberry(seed * 11 + 1), xs = even(-360, 360, 7), zs = even(-300, 300, 6);
    const g = gridDistrict({ rnd, xs, zs, wx: xs.map((_, i) => (i === 3 ? 24 : 14)), wz: zs.map(() => 14), kindX: xs.map(() => 'main'), kindZ: zs.map(() => 'main'), plot: { w: [16, 26], d: [18, 26] } });
    for (const f of g.footprints) Object.assign(f, { style: 'cyberpunk', levels: Math.round(8 + rnd() ** 1.8 * 22) });
    const keep = [], big = [['arcospire', 'arcology', 0, 120, 100], ['cybertower', 'cyberpunk', -170, -60, 48], ['cybertower', 'cyberpunk', 200, -20, 46], ['cybertower', 'cyberpunk', -60, 240, 44], ['linkedtowers', 'arcology', 250, 220, 74], ['decktower', 'arcology', -250, 160, 56], ['megablock', 'megastructure', -260, -220, 120], ['podtower', 'arcology', 120, -220, 54]];
    for (const f of g.footprints) { const [cx, cz] = sizeOf(f.polygon, true); if (!big.some(([, , x, z, w]) => Math.abs(cx - x) < w * 0.75 + 12 && Math.abs(cz - z) < w * 0.75 + 12)) keep.push(f); }
    for (const [t, st, x, z, w] of big) keep.push(tower(t, st, x, z, 0, rnd, w));
    keep.push(tower('spaceelevator', 'frontier', 0, 1900, 0, rnd, 150));
    const bridges = [], holder = (x, z) => keep.find(f => f.style === 'cyberpunk' && insidePoly(f.polygon, x, z));
    for (let i = 1; i < xs.length - 1; i++) for (let k = 0; k < 4; k++) {
      const x = xs[i], w = i === 3 ? 24 : 14, z = zs[0] + 10 + rnd() * (zs.at(-1) - zs[0] - 20), A = holder(x - w / 2 - 3, z), B = holder(x + w / 2 + 3, z);
      if (!A || !B) continue;
      const y = 3.15 * (3 + Math.floor(rnd() * Math.max(1, Math.min(A.levels, B.levels) - 5)));
      if (y < 3.15 * (Math.min(A.levels, B.levels) - 2)) bridges.push({ a: [x - w / 2 - 0.4, z], b: [x + w / 2 + 0.4, z], y, w: 3.2 });
    }
    return { streets: g.streets, footprints: keep, bridges, heightAt: () => 0, styleMix: { cyberpunk: 1 }, streetStyle: { lamps: 'pole' }, climate: 'humid', care: 0.3, wear: { wet: 0.6, age: 0.65 }, night: 1,
      fog: 0.0005, shadow: 600, cellSize: 96, cam: [-640, 170, -700], tgt: [0, 150, 150] };
  },
  'Garden city (utopia)': (seed = 25) => {
    // a river through parkland; rounded, terraced garden blocks along tree-lined boulevards, garden towers, glass
    // domes in the park, an arcology spire at the heart
    const rnd = mulberry(seed * 11 + 1), streets = [], fp = [];
    const heightAt = (x, z) => 3 * Math.sin(x * 0.008) * Math.cos(z * 0.01) + 2 * Math.sin((x - z) * 0.015);
    streets.push({ line: [[-500, -40], [-200, 10], [0, 0], [200, -30], [500, 20]], width: 34, kind: 'canal' });
    for (const z of [-170, 150]) streets.push({ line: [[-460, z], [460, z]], width: 22, kind: 'boulevard' });
    for (const x of [-300, 300]) streets.push({ line: [[x, -340], [x, 320]], width: 18, kind: 'boulevard' });
    fp.push({ polygon: box(0, 40, 380, 120), use: 'park' });
    for (const [x, z, d] of [[-80, 70, 26], [70, 75, 20], [130, 50, 16]]) fp.push({ polygon: box(x, z, d, d), type: 'domehab', style: 'arcology', levels: 1 });
    fp.push(tower('arcospire', 'arcology', -10, -110, 0, rnd, 90));
    for (const [x, z] of [[-200, -120], [180, -110], [-380, 60], [380, 70], [-180, 240], [190, 245]]) fp.push(tower('gardentower', 'utopia', x, z, (rnd() - 0.5) * 0.4, rnd));
    for (const z of [-230, 210]) for (let x = -420; x < 420; x += 60 + rnd() * 20) {
      if (fp.some(f => insidePoly(f.polygon, x, z))) continue;
      fp.push({ polygon: box(x, z, 40 + rnd() * 14, 26 + rnd() * 8, (rnd() - 0.5) * 0.2), type: rnd() < 0.8 ? 'apartment' : 'civic', style: 'utopia', levels: 4 + Math.floor(rnd() * 5) });
    }
    return { streets, footprints: fp, heightAt, styleMix: { utopia: 1 }, streetStyle: { surface: { boulevard: 'slabs' } }, climate: 'temperate', care: 1, fog: 0.0007, shadow: 420, cellSize: 96, cam: [-330, 70, -330], tgt: [0, 40, 0] };
  },
  'Roman forum': (seed = 26) => {
    // a paved forum between a podium temple and a basilica, an arch at its mouth, a round temple, a rotunda; insulae
    // over shops in the blocks round it, courtyard houses further out, an amphitheatre and an aqueduct at the edge
    const rnd = mulberry(seed * 11 + 1), xs = even(-240, 240, 9), zs = even(-200, 200, 8);
    const forum = (i, j) => i >= 3 && i <= 4 && j >= 3 && j <= 4, amphiB = (i, j) => i >= 6 && j <= 1;
    const g = gridDistrict({ rnd, xs, zs, wx: xs.map((_, i) => (i === 3 || i === 5 ? 9 : 6)), wz: zs.map((_, j) => (j === 3 || j === 5 ? 9 : 6)), kindX: xs.map(() => 'main'), kindZ: zs.map(() => 'main'),
      plot: (i, j) => ({ w: Math.abs(i - 4) + Math.abs(j - 4) < 4 ? [12, 20] : [16, 26], d: [12, 18], corner: true }), skipBlock: (i, j) => forum(i, j) || amphiB(i, j) });
    for (const f of g.footprints) { const [cx, cz] = sizeOf(f.polygon, true), inner = Math.hypot(cx, cz) < 150; Object.assign(f, inner ? { style: 'roman', type: rnd() < 0.85 ? 'apartment' : 'shop', levels: 3 + Math.floor(rnd() * 3) } : { style: 'roman', type: 'house', levels: 1 }); }
    const fx = xs[4], fz = zs[4], fp = g.footprints;
    fp.push({ polygon: box(fx, fz + 52, 22, 34, 0), type: 'romantemple', style: 'roman', levels: 1 });
    fp.push({ polygon: box(fx + 26, fz, 18, 70, 0), type: 'civic', style: 'roman', levels: 2 });
    fp.push({ polygon: box(fx - 24, fz - 10, 60, 16, Math.PI / 2), type: 'stoa', style: 'roman', levels: 1 });
    fp.push({ polygon: box(fx, fz - 58, 22, 8, 0), type: 'triumphalarch', style: 'roman', levels: 1 });
    fp.push({ polygon: box(fx - 28, fz + 46, 16, 16, 0), type: 'tholos', style: 'roman', levels: 1 });
    fp.push({ polygon: box((xs[1] + xs[2]) / 2, (zs[5] + zs[6]) / 2, 44, 58, Math.PI / 2), type: 'rotunda', style: 'roman', levels: 1 });
    fp.push({ polygon: box((xs[6] + xs[8]) / 2 + 10, (zs[0] + zs[2]) / 2, 170, 140, 0), type: 'amphitheatre', style: 'roman', levels: 1 });
    fp.push({ polygon: box(-300, 60, 260, 3.2, 0.9), type: 'aqueduct', style: 'roman', levels: 1 });
    return { ...g, footprints: fp, heightAt: () => 0, styleMix: { roman: 1 }, streetStyle: { surface: { main: 'setts' }, lamps: 'none' }, climate: 'temperate', care: 0.8, fog: 0.0012, shadow: 260, cellSize: 64,
      cam: [fx + 14, 7, fz - 52], tgt: [fx, 11, fz + 50] };
  },
  'Greek acropolis and agora': (seed = 27) => {
    // a temple-crowned rock, a theatre at its foot, an agora of stoas round a tholos, houses on the lower slopes
    const rnd = mulberry(seed * 11 + 1), top = 52, ac = [0, -140];
    const rock = (x, z) => { const d = Math.hypot((x - ac[0]) / 1.6, z - ac[1]); return top * smooth01((88 - d) / 26) + 6 * smooth01((115 - d) / 40); };
    const heightAt = (x, z) => rock(x, z) + 6 * Math.sin(x * 0.01) * Math.cos(z * 0.012) * (1 - smooth01((90 - Math.hypot((x - ac[0]) / 1.6, z - ac[1])) / 45));
    const fp = [], streets = [{ line: [[-260, 30], [260, 40]], width: 7, kind: 'main' }, { line: [[-60, 40], [-60, 260]], width: 5, kind: 'lane' }, { line: [[120, 40], [130, 260]], width: 5, kind: 'lane' }];
    fp.push({ polygon: box(ac[0] + 8, ac[1] + 6, 30, 66, Math.PI / 2 + 0.05), type: 'greektemple', style: 'greek', levels: 1 });
    fp.push({ polygon: box(ac[0] - 46, ac[1] - 14, 20, 30, Math.PI / 2 + 0.08), type: 'greektemple', style: 'greek', levels: 1 });
    fp.push({ polygon: box(ac[0] + 60, ac[1] - 6, 16, 16, 0), type: 'tholos', style: 'greek', levels: 1 });
    fp.push({ polygon: box(ac[0] + 140, ac[1] + 30, 110, 72, 0), type: 'theatre', style: 'greek', levels: 1 });
    const ag = [20, 120];
    fp.push({ polygon: box(ag[0], ag[1] - 46, 90, 15, 0), type: 'stoa', style: 'greek', levels: 1 }, { polygon: box(ag[0] - 56, ag[1], 70, 15, Math.PI / 2), type: 'stoa', style: 'greek', levels: 1 }, { polygon: box(ag[0] + 56, ag[1], 70, 15, Math.PI / 2), type: 'stoa', style: 'greek', levels: 1 });
    fp.push({ polygon: box(ag[0], ag[1] + 8, 15, 15, 0), type: 'tholos', style: 'greek', levels: 1 });
    for (let k = 0; k < 160; k++) {
      const x = -250 + rnd() * 500, z = 50 + rnd() * 230; if (Math.abs(x - ag[0]) < 80 && Math.abs(z - ag[1]) < 65) continue;
      const q = box(x, z, 11 + rnd() * 7, 10 + rnd() * 6, (rnd() - 0.5) * 0.5); if (fp.some(f => q.some(p => insidePoly(f.polygon, p[0], p[1])) || f.polygon.some(p => insidePoly(q, p[0], p[1])))) continue;
      fp.push({ polygon: q, type: 'house', style: 'greek', levels: 1 + (rnd() < 0.3 ? 1 : 0) });
    }
    return { streets, footprints: fp, heightAt, styleMix: { greek: 1 }, streetStyle: { surface: { main: 'earth', lane: 'earth' }, lamps: 'none' }, climate: 'arid', care: 0.7, fog: 0.0011, shadow: 300, cellSize: 64,
      cam: [-95, 78, 30], tgt: [0, 56, -130] };
  },
  'Egyptian Nile town': (seed = 28) => {
    // the river, a mud-brick town on a grid, a pylon temple on its axis with an avenue of sphinxes to the quay,
    // obelisks, and pyramids out on the desert edge
    const rnd = mulberry(seed * 11 + 1), streets = [{ line: [[-900, -230], [900, -250]], width: 160, kind: 'canal' }, { line: [[-500, -140], [500, -140]], width: 8, kind: 'main' }];
    const g = gridDistrict({ rnd, xs: even(-320, 320, 9), zs: even(-120, 160, 5), wx: Array(9).fill(5), wz: Array(5).fill(5), kindX: Array(9).fill('lane'), kindZ: Array(5).fill('lane'), angle: 0.04,
      plot: { w: [8, 13], d: [9, 13] }, skipBlock: (i, j) => i >= 3 && i <= 4 });
    for (const f of g.footprints) Object.assign(f, { style: 'egyptian', type: 'house', levels: 1 + (rnd() < 0.35 ? 1 : 0) });
    const fp = g.footprints;
    fp.push({ polygon: box(0, 40, 64, 190, 0), type: 'egtemple', style: 'egyptian', levels: 1 });
    for (const x of [-26, 26]) fp.push({ polygon: box(x, -118, 3.4, 3.4, 0), type: 'obelisk', style: 'egyptian', levels: 1 });
    for (const [x, z, s2] of [[-260, 620, 230], [60, 760, 215], [300, 640, 110]]) fp.push({ polygon: box(x, z, s2, s2, 0.03), type: 'pyramid', style: 'egyptian', levels: 1 });
    const heightAt = (x, z) => (z > 250 ? 3 * smooth01((z - 250) / 200) + 2.5 * Math.sin(x * 0.02 + z * 0.01) * smooth01((z - 300) / 200) : 0);
    return { streets: [...g.streets, ...streets], footprints: fp, heightAt, styleMix: { egyptian: 1 }, streetStyle: { surface: { lane: 'earth', main: 'earth' }, lamps: 'none' }, climate: 'arid', care: 0.6, fog: 0.0006, shadow: 520, cellSize: 96,
      cam: [-120, 45, -330], tgt: [20, 15, 150] };
  },
  'Walled hill town with a castle': (seed = 29) => {
    // a town on a hill inside a ring of walls and towers with two gatehouses, a castle on the summit
    const rnd = mulberry(seed * 11 + 1), heightAt = (x, z) => hill(10, -20, 30, 120)(x, z) + 2.5 * Math.sin(x * 0.02) * Math.cos(z * 0.017);
    const ring = Array.from({ length: 28 }, (_, k) => { const a = k / 28 * Math.PI * 2, r = 1 + 0.06 * Math.sin(3 * a + 1) + 0.04 * Math.cos(5 * a); return [Math.cos(a) * 165 * r, Math.sin(a) * 130 * r]; });
    const g = gridDistrict({ rnd, xs: even(-130, 130, 6), zs: even(-100, 100, 5), wx: Array(6).fill(5), wz: Array(5).fill(5), kindX: Array(6).fill('lane'), kindZ: Array(5).fill('lane'), angle: 0.12,
      plot: { w: [6, 10], d: [9, 13] }, skipBlock: (i, j) => i >= 2 && i <= 3 && j >= 1 && j <= 2 });
    const fp = g.footprints.filter(f => f.polygon.every(p => { const a = Math.atan2(p[1], p[0]), r = 1 + 0.06 * Math.sin(3 * a + 1) + 0.04 * Math.cos(5 * a); return Math.hypot(p[0] / (165 * r), p[1] / (130 * r)) < 0.9; }));
    for (const f of fp) Object.assign(f, { style: 'tuscan' });
    fp.push(...fortLine(ring, { every: 36, style: 'medieval', gates: [0, 14], centre: [0, 0] }));
    fp.push({ polygon: box(12, -24, 84, 64, 0.12), type: 'castle', style: 'medieval', levels: 1 });
    return { ...g, footprints: fp, heightAt, styleMix: { tuscan: 1 }, streetStyle: { surface: { lane: 'setts' }, lamps: 'bracket' }, climate: 'temperate', fog: 0.0008, shadow: 360, cellSize: 64,
      cam: [-260, 120, 260], tgt: [0, 20, 0] };
  },
  'Star fort': (seed = 30) => {
    // a Vauban star fort on flat polder: five or six bastions, the moat ditch, glacis; a road and a hamlet outside
    const rnd = mulberry(seed * 11 + 1), streets = [{ line: [[-500, 220], [500, 220]], width: 7, kind: 'main' }, { line: [[0, 150], [0, 230]], width: 6, kind: 'lane' }];
    const fp = [{ polygon: box(0, 0, 250, 250, 0), type: 'starfort', style: 'vauban', levels: 1, front: 2 }];
    for (let k = 0; k < 30; k++) { const x = -260 + k * 18 + rnd() * 4; if (Math.abs(x) < 12) continue; fp.push({ polygon: box(x, 238 + rnd() * 2, 7 + rnd() * 3, 10 + rnd() * 2, 0), type: 'house', style: 'dutch', levels: 2 + (rnd() < 0.3 ? 1 : 0) }); }
    return { streets, footprints: fp, heightAt: (x, z) => 0.6 * Math.sin(x * 0.01) * Math.cos(z * 0.013), styleMix: { dutch: 1 }, streetStyle: { surface: { main: 'gravel', lane: 'gravel' }, lamps: 'none' }, climate: 'humid', fog: 0.0006, shadow: 420, cellSize: 96,
      cam: [-230, 150, 300], tgt: [0, 0, 0] };
  },
  'Great Wall on the ridges': (seed = 31) => {
    // a broad wall climbing along a ridge crest with square watchtowers astride it every hundred metres or so
    const zr = x => 40 * Math.sin(x / 150) + 15 * Math.sin(x / 47 + 1);
    const heightAt = (x, z) => 70 * Math.exp(-((z - zr(x)) ** 2) / (2 * 55 * 55)) * (0.75 + 0.25 * Math.sin(x / 90)) + 8 * Math.sin(x * 0.013 + z * 0.02) + 4 * Math.cos(z * 0.031);
    const path = Array.from({ length: 41 }, (_, k) => { const x = -500 + k * 25; return [x, zr(x)]; });
    const fp = fortLine(path, { closed: false, every: 110, style: 'chinese', wall: 'greatwall', tower: 'watchtower', T: 6.4, towerW: 11, centre: [0, -400] });
    return { streets: [{ line: [[-600, 260], [600, 260]], width: 5, kind: 'lane' }], footprints: fp, heightAt, styleMix: { chinese: 1 }, streetStyle: { surface: { lane: 'earth' }, lamps: 'none' }, climate: 'temperate', fog: 0.0007, shadow: 600, cellSize: 128,
      cam: [-420, 150, 200], tgt: [-120, 60, 0] };
  },
  'Rock-cut valley': (seed = 32) => {
    // a sandstone valley: a temple front cut at the end of the gorge, colossi and a cliff dwelling in its walls,
    // fairy chimneys and cave houses on the far slope, and a church hewn down into the level rock at its mouth
    const ridge = (x, z) => 34 * smooth01((Math.abs(z) - 55) / 30) + 14 * smooth01((x - 150) / 60) * smooth01((70 - Math.abs(z)) / 40);
    const heightAt = (x, z) => ridge(x, z) + 2 * Math.sin(x * 0.03) * Math.cos(z * 0.05);
    const fp = [], streets = [{ line: [[-260, 0], [160, 0]], width: 6, kind: 'lane' }];
    fp.push({ polygon: box(185, 0, 34, 52, Math.PI / 2), type: 'rockfacade', style: 'nabataean', levels: 1, front: 1 });
    fp.push({ polygon: box(40, -78, 56, 34, 0), type: 'rockcolossi', style: 'egyptian', levels: 1, front: 2 });
    fp.push({ polygon: box(-60, -76, 62, 32, 0), type: 'cliffdwelling', style: 'nabataean', levels: 1, front: 2 });
    fp.push({ polygon: box(-30, 78, 60, 26, 0), type: 'cavehouses', style: 'cappadocia', levels: 1, front: 0 });
    fp.push({ polygon: box(60, 80, 48, 48, 0), type: 'fairychimneys', style: 'cappadocia', levels: 1 });
    fp.push({ polygon: box(-150, 30, 38, 38, 0), type: 'rockchurch', style: 'nabataean', levels: 1, front: 0 });
    return { streets, footprints: fp, heightAt, styleMix: { nabataean: 1 }, streetStyle: { surface: { lane: 'earth' }, lamps: 'none' }, climate: 'arid', care: 0.6, fog: 0.0008, shadow: 360, cellSize: 96,
      cam: [-250, 60, 0], tgt: [40, 15, 0] };
  },
  'Venice canals': (seed = 33) => {
    // palazzi rising straight from a grid of canals, a wide canal through the middle, gondolas and mooring poles
    const rnd = mulberry(seed * 11 + 1);
    const g = gridDistrict({ rnd, xs: even(-150, 150, 6), zs: [-110, -55, 0, 55, 110], wx: [10, 3.2, 10, 3.2, 10, 3.2], wz: [3.2, 10, 40, 10, 3.2], kindX: ['canal', 'lane', 'canal', 'lane', 'canal', 'lane'], kindZ: ['lane', 'canal', 'canal', 'canal', 'lane'],
      plot: { w: [8, 14], d: [12, 18] } });
    for (const st of g.streets) if (st.kind === 'canal') st.facing = true;
    for (const f of g.footprints) Object.assign(f, { style: 'venetian', type: rnd() < 0.7 ? 'apartment' : 'house', levels: 3 + Math.floor(rnd() * 3) });
    const fp = g.footprints;
    for (let k = 0; k < 14; k++) { const x = -140 + rnd() * 280, z = (rnd() < 0.5 ? -1 : 1) * (8 + rnd() * 9); fp.push({ polygon: box(x, z, 10.8, 1.45, (rnd() - 0.5) * 0.3), type: 'gondola', style: 'venetian', levels: 1 }); }
    for (let k = 0; k < 18; k++) { const x = -140 + rnd() * 280, z = (rnd() < 0.5 ? -1 : 1) * 18.5; fp.push({ polygon: box(x, z, 4, 1.2, 0), type: 'mooring', style: 'venetian', levels: 1 }); }
    return { ...g, footprints: fp, heightAt: () => 0, styleMix: { venetian: 1 }, streetStyle: { surface: { lane: 'flagstones' }, lamps: 'bracket' }, climate: 'coastal', fog: 0.0009, shadow: 260, cellSize: 128,
      cam: [-120, 28, 0], tgt: [40, 8, 0] };
  },
  'Stilt village on a lagoon': (seed = 34) => {
    // timber houses on posts in the shallows, threaded on boardwalks out from the shore; houseboats moored off them
    const rnd = mulberry(seed * 11 + 1), streets = [{ line: [[-400, 160], [400, 160]], width: 320, kind: 'canal' }, { line: [[-400, -30], [400, -30]], width: 6, kind: 'lane' }], fp = [];
    for (let r = 0; r < 4; r++) { const x0 = -180 + r * 110, spine = [[x0, 5], [x0 + 12 * (rnd() - 0.5), 150]];
      const L = Math.hypot(spine[1][0] - spine[0][0], spine[1][1] - spine[0][1]), d = [(spine[1][0] - spine[0][0]) / L, (spine[1][1] - spine[0][1]) / L], a = Math.atan2(d[1], d[0]);
      for (let s = 0; s < L; s += 30) { const c = [spine[0][0] + d[0] * (s + 15), spine[0][1] + d[1] * (s + 15)]; fp.push({ polygon: box(c[0], c[1], 30, 2, a), type: 'boardwalk', style: 'kampung', levels: 1 }); }
      for (let s = 12; s < L - 6; s += 16 + rnd() * 6) for (const sd of [-1, 1]) { if (rnd() < 0.2) continue; const w = 7 + rnd() * 3, dd = 7 + rnd() * 3, c = [spine[0][0] + d[0] * s - d[1] * sd * (dd / 2 + 4.5), spine[0][1] + d[1] * s + d[0] * sd * (dd / 2 + 4.5)];
        const q = box(c[0], c[1], w, dd, a + Math.PI / 2 * 0); fp.push({ polygon: q, type: 'stilthouse', style: 'kampung', levels: 1, front: sd > 0 ? 3 : 1 }); }
      if (rnd() < 0.8) fp.push({ polygon: box(x0 + 30, 120 + rnd() * 20, 16, 4.5, 0.2), type: 'houseboat', style: 'kampung', levels: 1 }); }
    return { streets, footprints: fp, heightAt: () => 0, styleMix: { kampung: 1 }, streetStyle: { surface: { lane: 'earth' }, lamps: 'none' }, climate: 'humid', fog: 0.0008, shadow: 260, cellSize: 64,
      cam: [-230, 30, 230], tgt: [-40, 0, 60] };
  },
  'Offshore platform': (seed = 35) => {
    const streets = [{ line: [[-800, 0], [800, 0]], width: 1200, kind: 'canal' }];
    return { streets, footprints: [{ polygon: box(0, 0, 100, 100, 0.2), type: 'oilrig', style: 'corporate', levels: 1 }, { polygon: box(120, 40, 18, 5, 0.6), type: 'houseboat', style: 'kampung', levels: 1 }], heightAt: () => 0, styleMix: { corporate: 1 }, streetStyle: {}, climate: 'coastal', fog: 0.0006, shadow: 260, cellSize: 128,
      cam: [-160, 60, -120], tgt: [0, 30, 0] };
  },
  'Favela hillside': (seed = 36) => {
    // small self-built houses packed up a steep hill, stairs winding up between them, a road along the foot
    const rnd = mulberry(seed * 11 + 1), heightAt = (x, z) => 0.42 * Math.max(0, z + 20) + 6 * Math.sin(x * 0.03) * smooth01((z + 20) / 60) + 3 * Math.cos(x * 0.011 + z * 0.02);
    const streets = [{ line: [[-260, -40], [260, -40]], width: 8, kind: 'main' }], fp = [];
    for (let k = 0; k < 7; k++) { const x0 = -210 + k * 70 + rnd() * 10, pts = [[x0, -36]]; for (let z = -20; z < 170; z += 20) pts.push([pts.at(-1)[0] + (rnd() - 0.5) * 22, z]); streets.push({ line: pts, width: 2.6, kind: 'stairs' }); }
    const occ = [];
    for (let t = 0; t < 9000 && fp.length < 950; t++) {
      const x = -240 + rnd() * 480, z = -30 + rnd() * 200, w = 4.5 + rnd() * 3, d = 4.5 + rnd() * 3, a = (rnd() - 0.5) * 0.25, q = box(x, z, w, d, a);
      if (streets.slice(1).some(st => distToLine(st.line, x, z) < 1.3 + Math.max(w, d) / 2)) continue;
      if (occ.some(o => Math.abs(o[0] - x) < (o[2] + w) / 2 + 0.15 && Math.abs(o[1] - z) < (o[3] + d) / 2 + 0.15)) continue;
      occ.push([x, z, w, d]); fp.push({ polygon: q, type: 'house', style: 'favela', levels: 2 + Math.floor(rnd() * 3) });
    }
    return { streets, footprints: fp, heightAt, styleMix: { favela: 1 }, streetStyle: { surface: { main: 'asphalt', stairs: 'concrete' }, lamps: 'pole', poles: true }, climate: 'humid', fog: 0.0009, shadow: 300, cellSize: 128,
      cam: [-170, 40, -150], tgt: [0, 40, 60] };
  },
  'Walled city (fused tower block)': (seed = 37) => {
    // a whole block of ten- to fourteen-storey buildings fused together, alleys a metre and a half wide, roofs of tanks
    // and antennas
    const rnd = mulberry(seed * 11 + 1), streets = [{ line: [[-160, -70], [160, -70]], width: 10, kind: 'main' }, { line: [[-160, 70], [160, 70]], width: 10, kind: 'main' }], fp = [];
    for (let x = -120; x < 120;) { const w = 7 + rnd() * 7; for (let z = -62; z < 62;) { const d = 7 + rnd() * 8; if (rnd() < 0.06) { z += d; continue; } fp.push({ polygon: box(x + w / 2, Math.min(z + d / 2, 62 - d / 2), w - (rnd() < 0.15 ? 1.5 : 0), d, 0), type: 'apartment', style: 'hongkong', levels: 10 + Math.floor(rnd() * 5), knobs: { waterTanks: 0.7, antennas: 0.8, rebar: 0.2 } }); z += d; } x += w + (rnd() < 0.2 ? 1.5 : 0); }
    return { streets, footprints: fp, heightAt: () => 0, styleMix: { hongkong: 1 }, streetStyle: { poles: true, vending: true }, climate: 'humid', fog: 0.0008, shadow: 300, cellSize: 128,
      cam: [-190, 90, -170], tgt: [0, 25, 0] };
  },
  'Arch dam in a gorge': (seed = 38) => {
    // a concrete arch dam wedged into a narrow gorge, the river bed below it, a road down the valley side
    const heightAt = (x, z) => { const d = Math.abs(x + 6 * Math.sin(z * 0.02)); return 70 * smooth01((d - 30) / 70) + 4 * Math.sin(z * 0.03) * smooth01((d - 30) / 40) + 2 * Math.cos(x * 0.05); };
    return { streets: [{ line: [[0, -400], [0, 400]], width: 18, kind: 'canal' }, { line: [[-90, -400], [-90, 400]], width: 6, kind: 'lane' }], footprints: [{ polygon: box(0, 0, 190, 40, 0), type: 'dam', style: 'brutalist', levels: 1, front: 2 }],
      heightAt, styleMix: { brutalist: 1 }, streetStyle: { surface: { lane: 'asphalt' }, lamps: 'none' }, climate: 'temperate', fog: 0.0006, shadow: 360, cellSize: 96, cam: [40, 45, 210], tgt: [0, 30, 0] };
  },
  'Imperial palace axis': (seed = 39) => {
    // a walled palace on its north-south axis: a gate tower, a paifang, three halls of state on marble terraces in
    // turn, side halls flanking each court, a round hall of prayer beyond, red walls with square corner towers
    const fp = [], ring = [[-150, -260], [150, -260], [150, 260], [-150, 260]];
    fp.push(...fortLine(ring, { every: 75, style: 'imperial', wall: 'citywall', tower: 'watchtower', T: 4, towerW: 12, centre: [0, 0] }).filter(f => !(f.type === 'citywall' && Math.abs(f.polygon[0][1] + 260) < 3 && Math.abs((f.polygon[0][0] + f.polygon[1][0]) / 2) < 40)));
    fp.push({ polygon: box(0, -255, 48, 18, 0), type: 'citygate', style: 'imperial', levels: 1, front: 0 });
    fp.push({ polygon: box(0, -205, 16, 2.6, 0), type: 'paifang', style: 'imperial', levels: 1, knobs: { bays: 1 } });
    for (const [z, w, d, k] of [[-120, 66, 42, { hallTerraces: 3, doubleEave: 1 }], [-20, 50, 32, { hallTerraces: 2, doubleEave: 0 }], [70, 60, 38, { hallTerraces: 2, doubleEave: 1 }]]) {
      fp.push({ polygon: box(0, z, w, d, 0), type: 'palacehall', style: 'imperial', levels: 1, front: 0, knobs: k });
      for (const s of [-1, 1]) fp.push({ polygon: box(s * 92, z, 22, 40, Math.PI / 2), type: 'palacehall', style: 'imperial', levels: 1, knobs: { hallTerraces: 1, doubleEave: 0 } }); }
    fp.push({ polygon: box(0, 190, 60, 60, 0), type: 'templeofheaven', style: 'imperial', levels: 1 });
    return { streets: [{ line: [[0, -400], [0, -265]], width: 14, kind: 'main' }, { line: [[-300, -300], [300, -300]], width: 10, kind: 'main' }], footprints: fp, heightAt: () => 0, styleMix: { imperial: 1 }, streetStyle: { surface: { main: 'flagstones' }, lamps: 'none' }, climate: 'temperate', fog: 0.0006, shadow: 520, cellSize: 128,
      cam: [-160, 140, -420], tgt: [0, 10, -60] };
  },
  'Jiangnan water town and tulou valley': (seed = 40) => {
    // whitewashed houses along a canal crossed by stone arch bridges, pavilions and moon-gate walls in a garden, and up
    // the valley a cluster of round earth houses
    const rnd = mulberry(seed * 11 + 1), streets = [{ line: [[-260, 0], [260, 0]], width: 14, kind: 'canal', facing: true }, { line: [[-260, 20], [260, 20]], width: 4, kind: 'lane' }, { line: [[-260, -20], [260, -20]], width: 4, kind: 'lane' }];
    const fp = [];
    for (const s of [-1, 1]) for (let x = -240; x < 240; x += 9 + rnd() * 3) fp.push({ polygon: box(x, s * 13, 8, 11, 0), type: 'house', style: 'hakka', levels: 1 + (rnd() < 0.5 ? 1 : 0) });
    for (const x of [-150, 0, 150]) fp.push({ polygon: box(x, 0, 26, 6, 0), type: 'archbridge', style: 'hakka', levels: 1, knobs: { arches: x === 0 ? 1 : 0 } });
    fp.push({ polygon: box(60, 50, 9, 9, 0), type: 'pavilion', style: 'hakka', levels: 1 }, { polygon: box(85, 62, 8, 8, 0), type: 'pavilion', style: 'hakka', levels: 1, knobs: { sides: 2 } }, { polygon: box(70, 34, 18, 1.4, 0), type: 'moongate', style: 'hakka', levels: 1, front: 0 });
    const hill = (x, z) => 30 * smooth01((z - 120) / 140);
    for (const [x, z] of [[-120, 220], [-40, 250], [50, 230], [130, 260]]) fp.push({ polygon: box(x, z, 56, 56, 0), type: 'tulou', style: 'hakka', levels: 1 });
    return { streets, footprints: fp, heightAt: hill, styleMix: { hakka: 1 }, streetStyle: { surface: { lane: 'flagstones' }, lamps: 'bracket' }, climate: 'humid', fog: 0.0008, shadow: 420, cellSize: 96,
      cam: [-120, 45, -110], tgt: [0, 8, 40] };
  },
  'Medieval market town': (seed = 41) => {
    // a walled town on a river: a Romanesque church and cloister by the square, a market house in it, tower houses,
    // a house bridge and a watermill on the river, a tithe barn and a motte outside the walls
    const rnd = mulberry(seed * 11 + 1), river = { line: [[-400, 95], [400, 115]], width: 30, kind: 'canal', facing: true };
    const g = gridDistrict({ rnd, xs: even(-130, 130, 6), zs: even(-110, 60, 4), wx: Array(6).fill(5), wz: Array(4).fill(5), kindX: Array(6).fill('lane'), kindZ: Array(4).fill('lane'), angle: 0.05,
      plot: { w: [5, 8], d: [9, 13] }, skipBlock: (i, j) => (i === 2 || i === 3) && (j === 1 || j === 2) });
    const fp = g.footprints.filter(f => f.polygon.every(p => Math.hypot(p[0] / 175, (p[1] + 25) / 115) < 0.92));
    for (const f of fp) Object.assign(f, { style: 'medieval', levels: 2 + (rnd() < 0.4 ? 1 : 0) });
    fp.push({ polygon: box(-22, -40, 30, 58, Math.PI / 2 + 0.05), type: 'romanesque', style: 'medieval', levels: 1, knobs: { westTowers: 1 } });
    fp.push({ polygon: box(-28, 12, 52, 52, 0.05), type: 'cloister', style: 'medieval', levels: 1 });
    fp.push({ polygon: box(30, -12, 12, 8, 0.05), type: 'markethall', style: 'medieval', levels: 2 });
    for (const [x, z] of [[62, -60], [70, -48], [-80, -30], [95, 20]]) fp.push({ polygon: box(x, z, 8, 8, 0), type: 'towerhouse', style: 'medieval', levels: 1 });
    const ring = Array.from({ length: 24 }, (_, k) => { const a = k / 24 * Math.PI * 2; return [Math.cos(a) * 180, -25 + Math.sin(a) * 120]; });
    fp.push(...fortLine(ring, { every: 40, style: 'medieval', gates: [0, 12], centre: [0, -25] }).filter(f => f.polygon.every(p => p[1] < 88)));
    fp.push({ polygon: box(-60, 104, 56, 18, 0.025), type: 'housebridge', style: 'medieval', levels: 1, front: 0 });
    fp.push({ polygon: box(120, 80, 16, 14, 0.025), type: 'watermill', style: 'medieval', levels: 1, front: 2 });
    fp.push({ polygon: box(-250, -40, 44, 12, 0.3), type: 'tithebarn', style: 'medieval', levels: 1 });
    fp.push({ polygon: box(260, -60, 90, 50, -0.4), type: 'motte', style: 'medieval', levels: 1 });
    return { ...g, streets: [...g.streets, river], footprints: fp, heightAt: (x, z) => 2 * Math.sin(x * 0.012) - 1.5 * smooth01((z - 60) / 40), styleMix: { medieval: 1 }, streetStyle: { surface: { lane: 'setts' }, lamps: 'bracket' }, climate: 'temperate', fog: 0.0008, shadow: 420, cellSize: 96,
      cam: [-200, 90, -230], tgt: [0, 10, 0] };
  },
  'Skyline of 200 towers (performance)': (seed = 24) => {
    const rnd = mulberry(seed * 11 + 1), streets = [], fp = [], types = ['glasstower', 'twisttower', 'penciltower', 'diagridtower', 'prismtower', 'decotower', 'cybertower', 'bundletower'];
    const xs = even(-900, 900, 16), zs = even(-900, 900, 14);
    xs.forEach(x => streets.push({ line: [[x - 60, -960], [x - 60, 960]], width: 20, kind: 'boulevard' }));
    for (const x of xs) for (const z of zs) { const t = pick(rnd, types); fp.push(tower(t, t === 'decotower' ? 'artdeco' : t === 'cybertower' ? 'cyberpunk' : 'corporate', x + (rnd() - 0.5) * 30, z + (rnd() - 0.5) * 30, (rnd() - 0.5) * 0.4, rnd)); }
    return { streets, footprints: fp.slice(0, 200), heightAt: () => 0, styleMix: { corporate: 1 }, streetStyle: { lamps: 'none' }, climate: 'temperate', fog: 0.0004, shadow: 900, cellSize: 200, cam: [-1300, 350, -1300], tgt: [0, 120, 0] };
  },
  'Town of 1,000 (performance)': (seed = 8) => {
    const rnd = mulberry(seed * 11 + 1), xs = even(-330, 330, 12), zs = even(-300, 300, 11);
    const g = gridDistrict({ rnd, xs, zs, wx: xs.map((_, i) => (i % 4 === 0 ? 14 : 9)), wz: zs.map((_, i) => (i % 4 === 0 ? 14 : 9)), kindX: xs.map((_, i) => (i % 4 === 0 ? 'high' : 'residential')), kindZ: zs.map((_, i) => (i % 4 === 0 ? 'high' : 'residential')),
      plot: { w: [6, 11], d: [10, 14] } });
    return { ...g, heightAt: () => 0, styleMix: [{ style: 'english', weight: 2 }, { style: 'georgian', weight: 1 }, { style: 'tuscan', weight: 1 }, { style: 'fachwerk', weight: 1 }], streetStyle: {}, climate: 'temperate', cam: [-380, 160, 420], tgt: [0, 0, 0] };
  },
};
