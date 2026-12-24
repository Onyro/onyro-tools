// typology.js: from a typology, area targets and a plot to the villa system's knobs and massing script. The plate is designed around the targets: flats per floor x the flat size (or tenancies x plate), then the plot's buildable rectangle caps it. Returns knob overrides for buildPlan; the script is written in metres with the script archetype's scale set to 1 (width 16, depth 10, storeyH 3.4 are its reference values).
import { BLD } from './rules-bld.js';
import { stream, hash } from './rng.js';
const n2 = x => +(+x).toFixed(2), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const TYPOLOGIES = ['villa', 'detached', 'semi', 'terraced', 'townhouse', 'bungalow', 'cottage', 'farmhouse', 'block-low', 'block-mid', 'tower', 'gallery-block', 'corridor-block', 'office', 'office-tower', 'mixed', 'mixed-office', 'corner-mixed', 'l-block'];
const IDENT = { archetype: 'script', width: 16, depth: 10, storeyH: 3.4, frameT: 0.4, recess: 1.2, panelW: 2.4, programmeFit: 'envelope' };

// the plot: a polygon (x, z) with the street on one side -> a buildable rectangle in the building's own frame
export function plotFrame(plot = {}, dflt = [30, 40]) {
  if (!plot.polygon) return { w: plot.w || dflt[0], d: plot.d || dflt[1], x: plot.x || 0, z: plot.z || 0, yaw: plot.yaw || 0, setback: plot.setback ?? 4, party: plot.party || [], corner: !!plot.corner, slope: plot.slope || 0 };
  const P = plot.polygon, n = P.length, st = plot.street || [0, -1]; let best = 0, bs = -1e9;
  for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, cx = P.reduce((s, p) => s + p[0], 0) / n, cz = P.reduce((s, p) => s + p[1], 0) / n, sc = (mx - cx) * st[0] + (mz - cz) * st[1]; if (sc > bs) { bs = sc; best = i; } }
  const a = P[best], b = P[(best + 1) % n], ux = b[0] - a[0], uz = b[1] - a[1], w = Math.hypot(ux, uz), tx = ux / w, tz = uz / w, nx = -tz, nz = tx; // front edge, its tangent and inward normal
  const inward = (P.reduce((s, p) => s + p[0], 0) / n - a[0]) * nx + (P.reduce((s, p) => s + p[1], 0) / n - a[1]) * nz > 0 ? 1 : -1;
  const d = Math.max(...P.map(p => ((p[0] - a[0]) * nx + (p[1] - a[1]) * nz) * inward));
  const cx = a[0] + tx * w / 2 + nx * inward * d / 2, cz = a[1] + tz * w / 2 + nz * inward * d / 2;
  // the building's -z faces the street: yaw turns local -z onto the outward street normal
  const yaw = Math.atan2(-(-nx * inward), -(-nz * inward));
  return { w: n2(w), d: n2(d), x: n2(cx), z: n2(cz), yaw, setback: plot.setback ?? 4, party: plot.party || [], corner: !!plot.corner, slope: plot.slope || 0 };
}

export function typologyKnobs(p = {}, seed = 1) {
  const t = p.typology || 'villa'; if (t === 'villa') return {};
  const R = stream(hash('typology', t, seed)), F = plotFrame(p.plot, /corridor-block|gallery-block/.test(t) ? [96, 46] : t === 'l-block' ? [64, 60] : /block|tower|mixed/.test(t) ? [62, 46] : /office/.test(t) ? [64, 52] : [22, 36]), sb = F.setback, partyL = F.party.includes('left'), partyR = F.party.includes('right');
  if (p.orientation === 'turned') { const w = F.w; F.w = F.d; F.d = w; } /* turned on its plot: the end faces the street, the long faces look sideways */
  const maxW = F.w - (partyL ? 0 : 2.5) - (partyR ? 0 : 2.5), maxD = F.d - sb - 6; // side gaps unless a party wall; front setback; a rear garden of 6 m
  const faces = (f, b, l, r) => `f=${f} b=${b} l=${partyL ? 'solid' : l} r=${partyR ? 'solid' : r}`;
  const out = { ...IDENT, typology: t, multiUnit: false, plinth: 0.15, terraceD: 0, pool: 'none', boundary: 'none', driveway: false, gate: false, hedges: false, entrancePools: false, entranceWater: false, entranceApproach: 'open', firePit: ['detached', 'bungalow', 'farmhouse'].includes(t) };
  if (!['detached', 'semi', 'terraced', 'townhouse', 'bungalow', 'cottage', 'farmhouse'].includes(t)) Object.assign(out, { entrance: 'plane', streetStores: (F.setback ?? 4) >= 3 && !/mixed/.test(t) }); /* shopfronts keep their glass clear */ /* blocks and offices: a floating canopy plane over the lobby door, bin and bike stores at the street */
  const trad = ['semi', 'terraced', 'cottage', 'farmhouse', 'bungalow', 'detached'].includes(t); if (trad) Object.assign(out, { entrance: 'plain', interiorStyle: 'minimal' }); // a street house: its own door and step, no villa set piece
  const z0 = n2(-F.d / 2 + sb); // the street-side face line in the plot's frame (the plot centre is the origin)
  const at = (D) => n2(z0 + D / 2); // a block whose street face sits on the setback line
  // ---------- homes: houses on the villa planner ----------
  if (['detached', 'semi', 'terraced', 'townhouse', 'bungalow', 'cottage', 'farmhouse'].includes(t)) {
    const spec = { detached: { w: [11, 15], d: [9, 11], st: 2, roof: 'gable', f: 'punched', b: 'punched' }, semi: { w: [7, 9], d: [9, 10], st: 2, roof: 'hip', f: 'punched', b: 'punched' },
      terraced: { w: [5, 6.5], d: [8, 10], st: 2, roof: 'gable', f: 'punched', b: 'punched' }, townhouse: { w: [6, 8], d: [10, 12], st: 3, roof: 'parapet', f: 'bays', b: 'punched' },
      bungalow: { w: [12, 16], d: [9, 11], st: 1, roof: 'hip', f: 'punched', b: 'punched' }, cottage: { w: [8, 10], d: [6.5, 7.5], st: 2, roof: 'gable', f: 'punched', b: 'punched' },
      farmhouse: { w: [14, 18], d: [8, 9], st: 2, roof: 'gable', f: 'punched', b: 'punched' } }[t];
    const w = n2(clamp(spec.w[0] + R.f() * (spec.w[1] - spec.w[0]), 5, partyL || partyR ? Math.min(maxW, F.w) : maxW)), d = n2(clamp(spec.d[0] + R.f() * (spec.d[1] - spec.d[0]), 6, maxD)), h = n2(spec.st * 2.95 + 0.3);
    const roof = spec.roof === 'parapet' ? '' : ` roof=${spec.roof}`, x = partyL && !partyR ? n2(-F.w / 2 + w / 2) : partyR && !partyL ? n2(F.w / 2 - w / 2) : 0;
    let m = `box ${x} ${at(d)} ${w} ${d} ${h} st=${spec.st}${roof} ${faces(spec.f, spec.b, 'punched', 'punched')} pc=${Math.max(1, Math.round(w / 3.2))}`;
    if (t === 'farmhouse') m += `; box ${n2(x + w / 2 + 3.5)} ${n2(at(d) + 1)} 7 6 3.2 st=1 roof=gable f=punched b=punched l=solid r=punched pc=2`;
    return { ...out, massing: m, roofType: spec.roof === 'parapet' ? 'parapet' : spec.roof, roofPitch: t === 'cottage' ? 40 : t === 'farmhouse' ? 38 : 32, punchW: 1.0, punchH: 1.4, interior: true, planner: 'livable', bedrooms: spec.st > 1 ? 3 : 2, plotW: F.w, plotD: F.d };
  }
  // ---------- flats: corridor (double-loaded) and deck (gallery) access blocks ----------
  if (t === 'corridor-block' || t === 'gallery-block') {
    const deck = t === 'gallery-block', S = p.storeys || (deck ? 5 : 6), n = p.flatsPerFloor && p.flatsPerFloor > 4 ? p.flatsPerFloor : deck ? 6 : 8;
    const fmin = p.flatMin || BLD.flats.min, fmax = Math.min(p.flatMax || BLD.flats.max, BLD.flats.cap), A = fmin + (fmax - fmin) * (0.25 + R.f() * 0.35);
    const Dh = deck ? clamp(9 + A / 80, 9.5, 11) : clamp(7.8 + A / 80, 8, 10), D0 = deck ? Dh : 2 * Dh + 1.6, uw = A / (0.92 * Dh);
    const Wd = n2(clamp(7.2 + (deck ? n : Math.ceil(n / 2)) * uw + (deck ? 0 : 3.4), 20, Math.max(20, maxW))), D = n2(clamp(D0, 10, Math.max(10, maxD))), hf = 3.15, parts = [];
    const acc = deck ? 'deck' : 'corridor', lf = 'bays';
    parts.push(`box 0 ${at(D)} ${Wd} ${D} ${n2(hf)} st=1 prog=flats acc=${acc} pe=3.6 ${faces(lf, deck ? 'punched' : lf, 'punched', 'punched')} pw=2.4 pc=${deck ? 3 : 2}`);
    parts.push(`box 0 ${at(D)} ${Wd} ${D} ${n2((S - 1) * hf)} y=${hf} st=${S - 1} prog=flats acc=${acc} pe=3.6 ${faces(lf, deck ? 'punched' : lf, 'punched', 'punched')} pw=${n2(clamp(Wd / Math.round(Wd / 3.0), 2.4, 3.6))} pc=${deck ? 3 : 2}`);
    if (deck) for (let s = 1; s < S; s++) { if (p.maisonettes && (s - 1) % 2 === 1) continue; /* maisonettes: a deck every other storey */ const y = n2(s * hf); parts.push(`slab ${n2(3.6)} ${n2(at(D) - D / 2 - 0.9)} ${n2(Wd - 7.2)} 1.8 0.25 y=${n2(y - 0.25)}`, `rail ${n2(3.6)} ${n2(at(D) - D / 2 - 1.75)} ${n2(Wd - 7.2)} 1.1 y=${y}`); } // the access decks along the street face, one per upper storey
    if (deck && p.deckPosts !== false) { const zp = n2(at(D) - D / 2 - 1.65), np = Math.max(2, Math.round((Wd - 7.2) / 6) + 1); for (let i = 0; i < np; i++) parts.push(`post ${n2(3.6 - (Wd - 7.2) / 2 + i * (Wd - 7.2 - 0.3) / (np - 1) + 0.15)} ${zp} 0.25 0.25 ${n2((S - 1) * hf)} mat=wall`); } /* slender posts carrying the deck edges down to the ground */
    else if (p.balconies !== false && p.balconyType === 'strip') for (let s = 1; s < S; s++) { const y = n2(s * hf); parts.push(`slab 0 ${n2(at(D) + D / 2 + 0.7)} ${n2(Wd * 0.8)} 1.4 0.2 y=${y}`, `rail 0 ${n2(at(D) + D / 2 + 1.35)} ${n2(Wd * 0.8)} 1.05 y=${n2(y + 0.2)}`); }
    return { ...out, punchW: 1.2, punchH: 1.5, massing: parts.join('; '), multiUnit: true, programme: 'flats', access: acc, flatsPerFloor: n, roofType: 'parapet', parapetH: 0.6, interior: true, plotW: F.w, plotD: F.d, flatTarget: n2(A) };
  }
  // ---------- flats: an L-plan, a street bar of dual-aspect flats round one core and a turned corridor wing running back
  // from the street at one end, its own core and residents' door at the knuckle (the main bar blinds that end, so the wing
  // puts stores there), single-aspect flats either side of its corridor, an escape stair at the garden end
  if (t === 'l-block') {
    const S = p.storeys || 6, ws = p.wingSide === 'left' ? -1 : 1, hf = 3.15;
    const fmin = p.flatMin || BLD.flats.min, fmax = Math.min(p.flatMax || BLD.flats.max, BLD.flats.cap), A = fmin + (fmax - fmin) * (0.3 + R.f() * 0.35);
    const D = n2(clamp(Math.sqrt(A / (0.92 * 1.35)), 9.5, 13)), Dh = clamp(7.8 + A / 80, 8, 10), Dw = n2(2 * Dh + 1.6), per = clamp(Math.ceil((p.wingFlats || 4) / 2), 1, 4), uw = A / (0.92 * Dh);
    const Wm = n2(clamp(2 * A / (0.92 * D) + 7.4, 20, Math.max(20, maxW - Dw))), Lw = n2(clamp(D + per * uw + 3.4, D + 16, Math.max(D + 16, maxD)));
    const xm = n2(-ws * Dw / 2), xw = n2(ws * Wm / 2), joint = ws > 0 ? 'l=punched r=solid' : 'l=solid r=punched';
    const parts = [`box ${xm} ${at(D)} ${Wm} ${D} ${n2(S * hf)} st=${S} prog=flats pe=3.6 f=bays b=bays ${joint} pw=${n2(clamp(Wm / Math.round(Wm / 3.0), 2.4, 3.6))} pc=2`,
      `box ${xw} ${n2(z0 + Lw / 2)} ${Lw} ${Dw} ${n2(S * hf)} rot=-90 st=${S} prog=flats acc=corridor cl=${D} cov=${ws > 0 ? 'front' : 'back'} fpf=${per * 2} pe=3.6 f=bays b=bays l=punched r=punched pw=${n2(clamp(Lw / Math.round(Lw / 3.0), 2.4, 3.6))} pc=2`];
    return { ...out, punchW: 1.2, punchH: 1.5, massing: parts.join('; '), multiUnit: true, programme: 'flats', flatsPerFloor: 2, roofType: 'parapet', parapetH: 0.6, interior: true, plotW: F.w, plotD: F.d, flatTarget: n2(A), wingSide: ws > 0 ? 'right' : 'left' };
  }
  // ---------- flats: blocks around one core ----------
  if (['block-low', 'block-mid', 'tower', 'mixed', 'corner-mixed'].includes(t)) {
    const S = p.storeys || { 'block-low': 4, 'block-mid': 8, tower: 16, 'gallery-block': 5, mixed: 5, 'corner-mixed': 6 }[t], n = p.flatsPerFloor || (t === 'tower' ? 4 : 2);
    const fmin = p.flatMin || BLD.flats.min, fmax = Math.min(p.flatMax || BLD.flats.max, BLD.flats.cap), A = fmin + (fmax - fmin) * (0.35 + R.f() * 0.4);
    let D = n <= 2 ? clamp(Math.sqrt(A / (0.92 * 1.35)), 9.5, 13) : clamp(19.5 + A / 100, 19.5, 23); // dual-aspect flats wider than deep either side of the core, or four single-aspect flats a half-depth each
    const uw = n <= 2 ? A / (0.92 * D) : A / (0.92 * D / 2); let Wd = (n === 1 ? 1 : 2) * uw + 7.4;
    Wd = n2(clamp(Wd, 14, Math.max(14, maxW))); D = n2(clamp(D, 10, Math.max(10, maxD)));
    const hf = 3.15, gfShops = t.startsWith('mixed') || t === 'corner-mixed', gfH = gfShops ? 4.5 : hf, ph = p.penthouse !== false && S >= 5;
    const bodyS = S - 1 - (ph ? 1 : 0), parts = [];
    const lf = t === 'tower' ? 'bays' : 'bays', side = 'punched';
    const cs = t === 'corner-mixed' || F.corner ? (p.plot?.cornerSide || (typeof p.plot?.corner === 'string' ? p.plot.corner : 'right')) : null; /* the corner: the side street gets a street face */
    const sideF = (gf) => [cs === 'left' ? (gf && gfShops ? 'glass' : lf) : side, cs === 'right' ? (gf && gfShops ? 'glass' : lf) : side];
    parts.push(`box 0 ${at(D)} ${Wd} ${D} ${n2(gfH)} st=1 prog=flats gf=${gfShops ? 'shops' : 'flats'} pe=3.6 ${faces(gfShops ? 'glass' : lf, gfShops ? 'glass' : lf, ...sideF(true))} pw=2.4 pc=2`);
    parts.push(`box 0 ${at(D)} ${Wd} ${D} ${n2(bodyS * hf)} y=${n2(gfH)} st=${bodyS} prog=flats pe=3.6 ${faces(lf, lf, ...sideF(false))} pw=${n2(clamp(Wd / Math.round(Wd / 3.0), 2.4, 3.6))} pc=2`);
    const yTop = gfH + bodyS * hf;
    if (cs) { const sx = cs === 'right' ? 1 : -1, zf = n2(at(D) - D / 2), L = n2(Math.min(9, Wd * 0.3)), Lz = n2(Math.min(9, D * 0.6)), cy = n2(yTop); /* a corner crown: two blades rising over the roof on both street faces */
      parts.push(`slab ${n2(sx * (Wd / 2 - L / 2))} ${n2(zf + 0.15)} ${L} 0.3 2.4 y=${cy} mat=wall`, `slab ${n2(sx * (Wd / 2 - 0.15))} ${n2(zf + Lz / 2)} 0.3 ${Lz} 2.4 y=${cy} mat=wall`); }
    if (ph) parts.push(`box 0 ${n2(at(D) + 1)} ${n2(Wd * 0.8)} ${n2(D - 2)} ${hf} y=${n2(yTop)} st=1 prog=flats pe=3.6 f=glass b=bays l=glass r=punched pw=2.6; rail 0 ${at(D)} ${n2(Wd)} ${n2(D)} 1.1 y=${n2(yTop)} loop=1 inset=0.1`);
    if (p.balconies !== false && p.balconyType === 'strip') for (let s = 1; s <= bodyS; s++) { const y = n2(gfH + (s - 1) * hf + 0.0); if (s === 1 && gfShops) continue;
      parts.push(`slab 0 ${n2(at(D) + D / 2 + 0.8)} ${n2(Wd * 0.74)} 1.6 0.2 y=${y}`, `rail 0 ${n2(at(D) + D / 2 + 1.55)} ${n2(Wd * 0.74)} 1.05 y=${n2(y + 0.2)}`); } // garden-side balconies, one per storey
    if (gfShops) { const shopW = (Wd - 7.4) / 2; for (const sx of [-1, 1]) parts.push(`slab ${n2(sx * (Wd / 2 - shopW / 2))} ${n2(at(D) - D / 2 - 0.7)} ${n2(shopW - 0.6)} 1.4 0.12 y=3.25 mat=g:steel-blackened`, `slab ${n2(sx * (Wd / 2 - shopW / 2))} ${n2(at(D) - D / 2 - 0.06)} ${n2(Math.min(4, shopW * 0.5))} 0.08 0.5 y=3.55 mat=g:steel-blackened`); } // awnings and blank signage panels over the shopfronts
    return { ...out, punchW: 1.2, punchH: 1.5, massing: parts.join('; '), multiUnit: true, programme: 'flats', flatsPerFloor: n, shopsPerFloor: 2, roofType: 'parapet', parapetH: 0.6, interior: true, plotW: F.w, plotD: F.d, flatTarget: n2(A), cornerSide: cs || 'none' };
  }
  // ---------- offices: floor plates up to 1,000 m2, 1 to 3 tenancies per floor ----------
  if (['office', 'office-tower', 'mixed-office'].includes(t)) {
    const S = p.storeys || (t === 'office-tower' ? 14 : 5), pmin = p.plateMin || BLD.office.plateMin, pmax = Math.min(p.plateMax || BLD.office.plateMax, 1600), A = pmin + (pmax - pmin) * (0.5 + R.f() * 0.5);
    let D = clamp(Math.sqrt(A / 1.7), 18, 26), Wd = A / D; Wd = n2(clamp(Wd, 18, Math.max(18, maxW))); D = n2(clamp(D, 14, Math.max(14, maxD)));
    const hf = 3.9, gfH = 4.8, parts = [];
    parts.push(`box 0 ${at(D)} ${Wd} ${D} ${gfH} st=1 prog=office gf=${t === 'mixed-office' ? 'shops' : 'office'} ${faces('glass', 'glass', 'glass', 'glass')} pw=3`);
    parts.push(`box 0 ${at(D)} ${Wd} ${D} ${n2((S - 1) * hf)} y=${gfH} st=${S - 1} prog=office ${faces('glass', 'glass', 'bays', 'bays')} pw=${n2(clamp(Wd / Math.round(Wd / 3.0), 2.7, 3.3))}`);
    return { ...out, massing: parts.join('; '), multiUnit: true, programme: 'office', tenantsPerFloor: p.tenantsPerFloor || 1 + Math.floor(R.f() * 3), tenantSplit: p.tenantSplit || '50/30/20', shopsPerFloor: 2, roofType: 'parapet', parapetH: 0.9, interior: true, plotW: F.w, plotD: F.d, plateTarget: n2(A) };
  }
  return {};
}
