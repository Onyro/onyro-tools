// Fixture families: Generic shapes and proportions only: no brand names, logos or copies of any product. Each family picks a tap, basin, bath, WC, shower head, kitchen sink and kitchen tap type and a finish; every piece is built from the Room kit's primitives (cyl, tube, box, rbox, bowl) in the room's face frame (u along, d out, y up).
export const FAMILIES = {
  'sculpted-stone': { label: 'Sculpted stone', tap: 'sculpted', basin: 'stone-bowl', bath: 'oval-stone', wc: 'wall-hung', shower: 'round', ksink: 'undermount', ktap: 'sculpted', finish: 'bronze-patinated', stone: 'stone-travertine', ceramic: 'stone-travertine', words: 'carved stone basins and bath, soft sculpted bronze spouts' },
  'architect-minimal': { label: 'Architectural minimal', tap: 'square', basin: 'integrated', bath: 'monolith', wc: 'rimless', shower: 'square-plate', ksink: 'integrated', ktap: 'square', finish: 'steel-stainless-brushed', stone: 'solid-surface', ceramic: 'solid-surface', words: 'thin square-section spouts, integrated basins, flush plates' },
  'italian-luxe': { label: 'Italian luxe', tap: 'tall-tube', basin: 'block', bath: 'oval', wc: 'wall-hung', shower: 'square-plate', ksink: 'undermount', ktap: 'gooseneck', finish: 'brass-aged', stone: 'marble-calacatta', ceramic: 'white', words: 'tall slender mixers in aged brass, marble block basins' },
  'english-classic': { label: 'English classic', tap: 'cross-head', basin: 'console', bath: 'roll-top', wc: 'close-coupled', shower: 'riser', ksink: 'apron', ktap: 'bridge', finish: 'chrome-polished', stone: 'marble-statuario', ceramic: 'white', words: 'cross-head pillar taps, roll-top bath on feet, exposed riser, bridge mixer over a fireclay sink' },
  'japanese-wellness': { label: 'Japanese wellness', tap: 'wall-spout', basin: 'bowl', bath: 'soak-square', wc: 'low', shower: 'round', ksink: 'undermount', ktap: 'tube', finish: 'steel-blackened', stone: 'stone-basalt', ceramic: 'white', words: 'deep square soaking tub in timber, wall spouts over low bowls, a low integrated WC' },
  'professional-steel': { label: 'Professional steel', tap: 'tube', basin: 'cylinder', bath: 'monolith', wc: 'wall-hung', shower: 'round', ksink: 'integrated-steel', ktap: 'pro', finish: 'steel-stainless-brushed', stone: 'concrete-polished', ceramic: 'white', words: 'one-piece steel worktop and sink, pull-down spring spout, cylinder basins' },
};
// the family for a house: the knob, else by language and wall material (deterministic)
export function familyOf(k) {
  if (k.fixtureFamily && FAMILIES[k.fixtureFamily]) return k.fixtureFamily;
  const lux = k.interiorStyle !== 'minimal', h = Math.abs(Math.round((k.seedOffset || 0) + (k.wallMat || '').length * 7 + (k.storeyH || 3) * 10)) % 2;
  if (k.wallMat === 'concrete') return lux ? 'sculpted-stone' : 'professional-steel';
  if (k.wallMat === 'timber') return 'japanese-wellness';
  if (k.wallMat === 'brick') return lux ? 'english-classic' : 'architect-minimal';
  if (k.wallMat === 'stone') return lux ? 'italian-luxe' : 'sculpted-stone';
  return lux ? (h ? 'italian-luxe' : 'sculpted-stone') : (h ? 'architect-minimal' : 'japanese-wellness');
}
export const fam = R => FAMILIES[R.H.fixtureFamily || (R.H.fixtureFamily = familyOf(R.k))];

// ---------- basin taps (deck at y on the worktop, d from the wall) ----------
export function basinTap(R, f, u, d, y, F, name) {
  const m = F.finish;
  switch (F.tap) {
    case 'square': R.box(name, m, f, u - 0.016, y, d - 0.016, u + 0.016, y + 0.24, d + 0.016, 0.002); R.box(name, m, f, u - 0.016, y + 0.21, d, u + 0.016, y + 0.24, d + 0.17, 0.002); R.box(name, m, f, u + 0.03, y + 0.12, d - 0.01, u + 0.05, y + 0.135, d + 0.06, 0.002); break;
    case 'tall-tube': R.cyl(name, m, f, u, d, 0.02, y, y + 0.05); R.tube(name, m, f, [[u, y + 0.04, d], [u, y + 0.36, d], [u, y + 0.4, d + 0.04], [u, y + 0.38, d + 0.18]], 0.011); R.tube(name, m, f, [[u, y + 0.25, d], [u + 0.07, y + 0.27, d]], 0.006); break;
    case 'cross-head': for (const s of [-1, 1]) { const uu = u + s * 0.11; R.cyl(name, m, f, uu, d, 0.022, y, y + 0.09); R.cyl(name, 'white', f, uu, d, 0.012, y + 0.09, y + 0.11); for (const [a, b] of [[0.04, 0], [0, 0.04]]) R.tube(name, m, f, [[uu - a, y + 0.115, d - b], [uu + a, y + 0.115, d + b]], 0.006); }
      R.tube(name, m, f, [[u, y, d], [u, y + 0.12, d], [u, y + 0.16, d + 0.06], [u, y + 0.14, d + 0.12]], 0.012); break;
    case 'sculpted': R.tube(name, m, f, [[u, y, d], [u, y + 0.08, d + 0.01], [u, y + 0.16, d + 0.05], [u, y + 0.19, d + 0.12], [u, y + 0.17, d + 0.17]], 0.024); R.cyl(name, m, f, u + 0.07, d, 0.018, y, y + 0.07); break;
    case 'wall-spout': R.cyl(name, m, f, u, 0.002, 0.035, y + 0.3, y + 0.3); R.tube(name, m, f, [[u, y + 0.3, 0.0], [u, y + 0.3, d + 0.16]], 0.01); R.tube(name, m, f, [[u + 0.12, y + 0.3, 0.0], [u + 0.12, y + 0.3, 0.05]], 0.012); break;
    default: R.cyl(name, m, f, u, d, 0.02, y, y + 0.05); R.tube(name, m, f, [[u, y + 0.04, d], [u, y + 0.28, d], [u, y + 0.32, d + 0.04], [u, y + 0.3, d + 0.16]], 0.012); R.tube(name, m, f, [[u + 0.05, y + 0.08, d], [u + 0.05, y + 0.12, d + 0.05]], 0.008);
  }
}
// ---------- basins on a worktop at height yt ----------
export function basin(R, f, u, d, yt, F, name) {
  switch (F.basin) {
    case 'stone-bowl': R.bowl(name, F.stone, f, u, d, 0.46, 0.4, 0.2, yt, yt + 0.15, 0.025, 0.12); break;
    case 'block': R.box(name, F.stone, f, u - 0.27, yt, d - 0.2, u + 0.27, yt + 0.16, d + 0.2, 0.004); R.bowl(name + '.well', F.stone, f, u, d, 0.42, 0.3, 0.12, yt + 0.04, yt + 0.161, 0.01, 0.09); break;
    case 'integrated': R.bowl(name, F.stone, f, u, d, 0.55, 0.34, 0.12, yt - 0.14, yt + 0.001, 0.01, 0.12); break;
    case 'cylinder': R.bowl(name, F.ceramic, f, u, d, 0.4, 0.4, 0.2, yt, yt + 0.2, 0.012, 0.17); break;
    case 'console': R.rbox(name, F.ceramic, f, u, d, 0.6, 0.45, 0.06, yt, yt + 0.12); R.bowl(name + '.well', F.ceramic, f, u, d, 0.46, 0.32, 0.12, yt + 0.0, yt + 0.121, 0.01, 0.1); break;
    default: R.bowl(name, F.ceramic, f, u, d, 0.42, 0.42, 0.21, yt, yt + 0.14, 0.012, 0.12);
  }
}
// ---------- baths (u along the wall, d its centre out from the wall) ----------
export function tub(R, f, u, d, F, S) {
  const m = F.finish;
  switch (F.bath) {
    case 'roll-top': R.bowl('bath.tub', F.ceramic, f, u, d, 1.7, 0.78, 0.36, 0.14, 0.66, 0.04, 0.45); R.tube('bath.tub.roll', F.ceramic, f, [[u - 0.83, 0.66, d], [u + 0.83, 0.66, d]], 0.025);
      for (const [a, b] of [[-0.62, -0.26], [-0.62, 0.26], [0.62, -0.26], [0.62, 0.26]]) R.cyl('bath.feet', m, f, u + a, d + b, 0.035, 0, 0.16);
      R.cyl('bath.filler', m, f, u + 0.98, d, 0.018, 0, 0.9); R.tube('bath.filler', m, f, [[u + 0.98, 0.9, d], [u + 0.98, 0.98, d - 0.06], [u + 0.93, 0.94, d - 0.14]], 0.012); R.tube('bath.filler', m, f, [[u + 0.98, 0.78, d - 0.05], [u + 0.98, 0.78, d + 0.05]], 0.01); break;
    case 'soak-square': R.box('bath.surround', 'oak-white-rift', f, u - 0.75, 0, d - 0.55, u + 0.75, 0.62, d + 0.55, 0.004); R.bowl('bath.tub', 'oak-white-rift', f, u, d, 1.3, 0.95, 0.15, 0.06, 0.625, 0.04, 0.5);
      R.box('bath.stool', 'oak-white-rift', f, u + 1.0, 0, d - 0.15, u + 1.32, 0.42, d + 0.15, 0.004); R.tube('bath.spout', m, f, [[u - 0.6, 1.05, 0.0], [u - 0.6, 1.05, 0.14]], 0.012); break;
    case 'monolith': R.box('bath.tub', F.stone, f, u - 0.85, 0, d - 0.4, u + 0.85, 0.55, d + 0.4, 0.006); R.bowl('bath.tub.well', F.stone, f, u, d, 1.5, 0.62, 0.2, 0.12, 0.551, 0.02, 0.4);
      R.box('bath.spout', m, f, u - 0.02, 0.62, 0.0, u + 0.02, 0.64, 0.18, 0.002); break;
    case 'oval-stone': R.bowl('bath.tub', F.stone, f, u, d, 1.75, 0.85, 0.42, 0, 0.58, 0.05, 0.45); R.tube('bath.filler', m, f, [[u + 1.0, 0, d], [u + 1.0, 0.92, d], [u + 1.0, 0.98, d - 0.08], [u + 0.92, 0.92, d - 0.2]], 0.022); break;
    default: R.bowl('bath.tub', F.ceramic, f, u, d, 1.7, 0.8, 0.38, 0, 0.56, 0.03, 0.44); R.cyl('bath.filler', m, f, u + 0.95, d, 0.022, 0, 0.95); R.tube('bath.filler', m, f, [[u + 0.95, 0.94, d], [u + 0.95, 1.0, d - 0.08], [u + 0.9, 0.95, d - 0.18]], 0.012);
  }
}
// ---------- WCs (u centre along the wall) ----------
export function toilet(R, f, u, F, S) {
  const c = F.ceramic, m = F.finish;
  switch (F.wc) {
    case 'close-coupled': R.rbox('wc.cistern', c, f, u, 0.1, 0.46, 0.18, 0.04, 0.4, 0.82); R.rbox('wc.pan', c, f, u, 0.42, 0.38, 0.6, 0.17, 0, 0.42); R.rbox('wc.seat', 'oak-smoked', f, u, 0.43, 0.38, 0.5, 0.16, 0.42, 0.44); R.cyl('wc.lever', m, f, u + 0.2, 0.18, 0.012, 0.74, 0.76); break;
    case 'low': R.box('wc.box', S.wallBath, f, u - 0.35, 0, 0, u + 0.35, 0.85, 0.16, 0.003); R.rbox('wc.pan', c, f, u, 0.43, 0.38, 0.56, 0.17, 0, 0.38); R.rbox('wc.seat', c, f, u, 0.43, 0.39, 0.55, 0.17, 0.38, 0.41); R.box('wc.panel', 'dark', f, u + 0.42, 0.65, 0.0, u + 0.52, 0.75, 0.02, 0.002); break;
    case 'rimless': R.box('wc.box', S.wallBath, f, u - 0.4, 0, 0, u + 0.4, 1.15, 0.2, 0.003); R.box('wc.flush', m, f, u - 0.13, 1.0, 0.2, u + 0.13, 1.08, 0.204, 0.001); R.rbox('wc.pan', c, f, u, 0.2 + 0.27, 0.36, 0.54, 0.06, 0.3, 0.4); R.rbox('wc.seat', c, f, u, 0.2 + 0.28, 0.37, 0.52, 0.06, 0.4, 0.418); break;
    default: R.box('wc.box', S.wallBath, f, u - 0.35, 0, 0, u + 0.35, 1.1, 0.18, 0.003); R.box('wc.flush', m, f, u - 0.12, 0.95, 0.18, u + 0.12, 1.07, 0.186, 0.002); R.rbox('wc.pan', c, f, u, 0.18 + 0.27, 0.36, 0.54, 0.16, 0.3, 0.4); R.rbox('wc.seat', c, f, u, 0.18 + 0.28, 0.37, 0.52, 0.16, 0.4, 0.425);
  }
  R.tube('wc.roll', m, f, [[u + 0.45, 0.75, 0.18], [u + 0.45, 0.75, 0.3]], 0.006);
}
// ---------- shower heads (nu along the wet wall) ----------
export function showerHead(R, f, nu, F) {
  const m = F.finish, top = R.h;
  if (F.shower === 'riser') { R.tube('shower.riser', m, f, [[nu, 1.05, 0.06], [nu, 2.05, 0.06], [nu, 2.12, 0.14], [nu, 2.1, 0.3]], 0.014); R.cyl('shower.head', m, f, nu, 0.32, 0.11, 2.04, 2.08); R.tube('shower.riser.valve', m, f, [[nu - 0.12, 1.05, 0.06], [nu + 0.12, 1.05, 0.06]], 0.02); return; }
  if (F.shower === 'square-plate') { R.box('shower.head', m, f, nu - 0.25, top - 0.012, 0.35, nu + 0.25, top - 0.002, 0.85, 0.002); return; }
  R.tube('shower.arm', m, f, [[nu, top - 0.01, 0.6], [nu, top - 0.07, 0.6]], 0.012); R.cyl('shower.head', m, f, nu, 0.6, 0.15, top - 0.085, top - 0.07);
}
// ---------- kitchen: sink in the worktop cut-out [c0, c1] at top height H (worktop thickness tk) and its tap ----------
export function kitchenSink(R, f, c0, c1, H, tk, F) {
  const w = c1 - c0, cu = (c0 + c1) / 2;
  if (F.ksink === 'apron') { R.box('run.sink', F.ceramic, f, c0 - 0.02, H - 0.26, 0.04, c1 + 0.02, H + 0.005, 0.62, 0.004); R.bowl('run.sink.well', F.ceramic, f, cu, 0.33, w - 0.06, 0.46, 0.1, H - 0.24, H + 0.006, 0.012, 0.21); }
  else if (F.ksink === 'integrated-steel' || F.ksink === 'integrated') { const mat = F.ksink === 'integrated' ? F.stone : 'steel-stainless-brushed'; R.bowl('run.sink', mat, f, cu, 0.3, w + 0.02, 0.44, 0.1, H - tk - 0.2, H + 0.001, 0.006, 0.19); for (let i = 0; i < 6; i++) R.box('run.sink.drainer', mat, f, c1 + 0.08, H - 0.002, 0.12 + i * 0.05, c1 + 0.45, H + 0.0005, 0.135 + i * 0.05, 0.0); }
  else R.bowl('run.sink', 'metalInt', f, cu, 0.3, w + 0.02, 0.42, 0.03, H - tk - 0.2, H - tk, 0.012, 0.19);
  kitchenTap(R, f, cu, 0.06, H, F);
}
export function kitchenTap(R, f, u, d, y, F) {
  const m = F.finish, n = 'run.tap';
  switch (F.ktap) {
    case 'bridge': for (const s of [-1, 1]) { R.cyl(n, m, f, u + s * 0.1, d, 0.02, y, y + 0.12); R.cyl(n, 'white', f, u + s * 0.1, d, 0.012, y + 0.12, y + 0.15); } R.tube(n, m, f, [[u - 0.1, y + 0.1, d], [u + 0.1, y + 0.1, d]], 0.012); R.tube(n, m, f, [[u, y + 0.1, d], [u, y + 0.36, d], [u, y + 0.42, d + 0.08], [u, y + 0.38, d + 0.2]], 0.012); break;
    case 'pro': R.cyl(n, m, f, u, d, 0.025, y, y + 0.08); R.tube(n, 'dark', f, Array.from({ length: 10 }, (_, i) => [u, y + 0.08 + i * 0.04, d]), 0.024); R.tube(n, m, f, [[u, y + 0.48, d], [u, y + 0.56, d + 0.05], [u, y + 0.54, d + 0.24], [u, y + 0.44, d + 0.28]], 0.012); break;
    case 'square': R.box(n, m, f, u - 0.018, y, d - 0.018, u + 0.018, y + 0.42, d + 0.018, 0.002); R.box(n, m, f, u - 0.018, y + 0.39, d, u + 0.018, y + 0.42, d + 0.24, 0.002); break;
    case 'sculpted': R.tube(n, m, f, [[u, y, d], [u, y + 0.2, d + 0.01], [u, y + 0.36, d + 0.06], [u, y + 0.4, d + 0.16], [u, y + 0.34, d + 0.24]], 0.02); break;
    default: R.cyl(n, m, f, u, d, 0.022, y, y + 0.06); R.tube(n, m, f, [[u, y + 0.04, d], [u, y + 0.3, d], [u, y + 0.38, d + 0.06], [u, y + 0.36, d + 0.2], [u, y + 0.3, d + 0.22]], 0.012); R.tube(n, m, f, [[u + 0.05, y + 0.08, d], [u + 0.05, y + 0.12, d + 0.05]], 0.008);
  }
}
