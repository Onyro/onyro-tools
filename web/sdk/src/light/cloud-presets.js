// cloud-presets.js: the cumulus engine's plain-word controls and presets; Presets are written in those plain words; toFit() turns them into the createVolumeClouds fit ({ base, top, cover[4],... }) and toPuffs() into the createPuffs set({...}). autoName() names any combination of values, for auto-named presets. INTERFACE knobs [{ key, group: 'sky' | 'high' | 'puffs', label, say, min, max, step }] presets { id: { name, palette: 'photo' | 'pastel', sky: {...}, puffs?: {...}, kind? } } defaults plain values every preset starts from resolve(id) -> full plain values (defaults + preset) toFit(plain) -> vol.set() argument toPuffs(plain) -> puffs.set() argument autoName(plain) -> 'Scattered soft heaped cumulus, gilded' style name The sky colours themselves come from the photo fit in the app (shared uniforms). `palette` only tells the test page which stand-in sky to use: a photographic one or the Onyro pastel one.

export const knobs = [
  // the main layer
  { key: 'cover', group: 'sky', label: 'cover', say: 'How much of the sky overhead is cloud.', min: 0, max: 1, step: 0.01 },
  { key: 'farCover', group: 'sky', label: 'far cover', say: 'How much cloud sits toward the horizon.', min: 0, max: 1, step: 0.01 },
  { key: 'height', group: 'sky', label: 'height', say: 'How high the cloud bases are, in km.', min: 0.3, max: 8, step: 0.1 },
  { key: 'depth', group: 'sky', label: 'depth', say: 'How tall the clouds can grow above their bases, in km.', min: 0.2, max: 10, step: 0.1 },
  { key: 'size', group: 'sky', label: 'size', say: 'How wide one cloud is, in km.', min: 0.3, max: 6, step: 0.05 },
  { key: 'towering', group: 'sky', label: 'towering', say: 'How close the tallest towers come to the full depth.', min: 0.2, max: 1, step: 0.01 },
  { key: 'merge', group: 'sky', label: 'merge', say: 'How much neighbouring clouds join into banks.', min: 0, max: 1, step: 0.01 },
  { key: 'lobes', group: 'sky', label: 'lobes', say: 'How bumpy the tops are: cauliflower bumps on bumps.', min: 0, max: 1.5, step: 0.01 },
  { key: 'lobeSize', group: 'sky', label: 'lobe size', say: 'How big the biggest bumps are, in metres.', min: 40, max: 800, step: 5 },
  { key: 'fine', group: 'sky', label: 'fine billows', say: 'How much fine boiling texture rides on the bumps.', min: 0, max: 1, step: 0.01 },
  { key: 'softness', group: 'sky', label: 'softness', say: 'How soft the edges are, in metres (low = crisp, high = dreamy).', min: 10, max: 400, step: 1 },
  { key: 'density', group: 'sky', label: 'density', say: 'How thick and opaque the cloud is.', min: 0.1, max: 3, step: 0.01 },
  { key: 'wisps', group: 'sky', label: 'wisps', say: 'How much the edges are eaten away into wisps.', min: 0, max: 1, step: 0.01 },
  { key: 'darkBase', group: 'sky', label: 'dark base', say: 'How much darker the flat bases are than the tops.', min: 0, max: 1, step: 0.01 },
  { key: 'flat', group: 'sky', label: 'layered', say: 'How sheet-like the cloud is instead of heaped.', min: 0, max: 1, step: 0.01 },
  { key: 'rows', group: 'sky', label: 'ripples', say: 'How much the cloud lines up in rows, like a mackerel sky.', min: 0, max: 1, step: 0.01 },
  { key: 'streaks', group: 'sky', label: 'streaks', say: 'How stretched the cloud is along the wind.', min: 0, max: 1, step: 0.01 },
  { key: 'anvil', group: 'sky', label: 'anvil', say: 'How much tall towers spread out flat at the top.', min: 0, max: 1, step: 0.01 },
  { key: 'rain', group: 'sky', label: 'rain', say: 'How heavy the rain shafts under dense clouds are.', min: 0, max: 1, step: 0.01 },
  // light
  { key: 'warmth', group: 'sky', label: 'warmth', say: 'How much a low sun gilds the edges.', min: 0, max: 2, step: 0.01 },
  { key: 'glow', group: 'sky', label: 'glow', say: 'How strongly light shines through toward the sun: the silver lining.', min: 0, max: 3, step: 0.01 },
  { key: 'light', group: 'sky', label: 'sunlit', say: 'How bright the sunlit sides are.', min: 0.3, max: 2.5, step: 0.01 },
  { key: 'shade', group: 'sky', label: 'shade', say: 'How bright the shadow sides are: higher is more light-filled.', min: 0.3, max: 2.5, step: 0.01 },
  { key: 'haze', group: 'sky', label: 'haze', say: 'How far you see, in km, before haze takes over.', min: 10, max: 150, step: 1 },
  // motion
  { key: 'wind', group: 'sky', label: 'wind', say: 'How fast the clouds drift, in m/s.', min: 0, max: 30, step: 0.5 },
  { key: 'boil', group: 'sky', label: 'boil', say: 'How fast the billows rise.', min: 0, max: 3, step: 0.01 },
  // the high thin layer
  { key: 'high', group: 'high', label: 'high cloud', say: 'How much high thin cloud (cirrus, altocumulus) there is.', min: 0, max: 1, step: 0.01 },
  { key: 'highStreaks', group: 'high', label: 'high streaks', say: 'How stretched the high cloud is into mares’ tails.', min: 0, max: 1, step: 0.01 },
  { key: 'highRows', group: 'high', label: 'high ripples', say: 'How much the high cloud ripples into rows.', min: 0, max: 1, step: 0.01 },
  // puffs (trees, coral)
  { key: 'pDensity', group: 'puffs', label: 'density', say: 'How solid each puff is.', min: 0.1, max: 3, step: 0.01 },
  { key: 'pSoftness', group: 'puffs', label: 'softness', say: 'How gently each puff fades out at its edge.', min: 0, max: 1, step: 0.01 },
  { key: 'pFibre', group: 'puffs', label: 'fibre', say: 'How much the edge dissolves into spun strands.', min: 0, max: 1, step: 0.01 },
  { key: 'pLobes', group: 'puffs', label: 'lobes', say: 'How bumpy (cauliflower) the puffs are.', min: 0, max: 1.5, step: 0.01 },
  { key: 'pGlow', group: 'puffs', label: 'glow', say: 'How much light lives inside the puffs.', min: 0, max: 3, step: 0.01 },
  { key: 'pDrift', group: 'puffs', label: 'drift', say: 'How much the puffs drift and breathe.', min: 0, max: 2, step: 0.01 },
  { key: 'pSparkle', group: 'puffs', label: 'sparkle', say: 'How much sugary glitter shows up close.', min: 0, max: 1, step: 0.01 },
];

export const defaults = {
  cover: 0.4, farCover: 0.5, height: 1.4, depth: 1.8, size: 2.4, towering: 0.75, merge: 0.3, lobes: 0.9, lobeSize: 240,
  fine: 0.5, softness: 50, density: 1.2, wisps: 0.2, darkBase: 0.55, flat: 0, rows: 0, streaks: 0, anvil: 0, rain: 0,
  warmth: 0.5, glow: 1, light: 1, shade: 1, haze: 70, wind: 6, boil: 1, high: 0, highStreaks: 0.5, highRows: 0,
  pDensity: 1, pSoftness: 0.5, pFibre: 0, pLobes: 0.9, pGlow: 0.6, pDrift: 0.6, pSparkle: 0,
};

export const presets = {
  fair: { name: 'Fair-weather cumulus', palette: 'photo', sky: {
    cover: 0.36, farCover: 0.5, height: 1.4, depth: 1.5, size: 1.5, towering: 0.75, lobes: 1.05, lobeSize: 190, fine: 0.55,
    softness: 40, density: 1.2, wisps: 0.18, darkBase: 0.55, high: 0.12, highStreaks: 0.8 } },
  towering: { name: 'Towering cumulus', palette: 'photo', sky: {
    cover: 0.36, farCover: 0.45, height: 1.2, depth: 6, size: 3.0, towering: 1, merge: 0.35, lobes: 1.2, lobeSize: 480,
    fine: 0.6, softness: 50, density: 1.4, wisps: 0.15, darkBase: 0.7, boil: 1.4 } },
  mackerel: { name: 'Mackerel sky', palette: 'photo', sky: {
    cover: 0.55, farCover: 0.62, height: 5.5, depth: 0.5, size: 0.5, towering: 1, merge: 0.1, flat: 0.55, rows: 1,
    lobes: 0.55, lobeSize: 70, fine: 0.5, softness: 35, density: 0.8, wisps: 0.55, darkBase: 0.2, high: 0.2, highRows: 0.6, wind: 9 } },
  cirrus: { name: 'Cirrus', palette: 'photo', sky: {
    cover: 0, farCover: 0, high: 0.55, highStreaks: 0.95, highRows: 0.1, haze: 90, wind: 14 } },
  overcast: { name: 'Overcast', palette: 'photo', sky: {
    cover: 1, farCover: 1, height: 0.9, depth: 1.2, size: 3, towering: 1, flat: 1, merge: 1, lobes: 0.35, lobeSize: 320,
    softness: 160, density: 0.9, wisps: 0.5, darkBase: 0.5, light: 0.75, shade: 0.9, glow: 0.3, haze: 30, wind: 7 } },
  storm: { name: 'Storm with anvils', palette: 'photo', sky: {
    cover: 0.62, farCover: 0.85, height: 1.0, depth: 9, size: 5, towering: 1, merge: 0.4, anvil: 0.9, lobes: 1.0, lobeSize: 460,
    fine: 0.6, softness: 80, density: 2, wisps: 0.25, darkBase: 0.95, rain: 0.8, light: 0.9, shade: 0.55, haze: 40, wind: 10, boil: 1.6 } },
  golden: { name: 'Golden-hour cumulus', palette: 'photo', sky: {
    cover: 0.4, farCover: 0.55, height: 1.5, depth: 2.2, size: 2.0, towering: 0.8, lobes: 1.1, lobeSize: 260, softness: 55,
    density: 1.1, wisps: 0.18, warmth: 1.4, glow: 2, darkBase: 0.5, high: 0.2, highStreaks: 0.6 } },
  pastel: { name: 'Onyro pastel cumulus', palette: 'pastel', sky: {
    cover: 0.45, farCover: 0.55, height: 1.2, depth: 2.4, size: 2.2, towering: 0.85, merge: 0.35, lobes: 1.3, lobeSize: 300,
    fine: 0.7, softness: 110, density: 0.75, wisps: 0.1, darkBase: 0.2, warmth: 1.2, glow: 2.2, light: 1.15, shade: 1.5,
    haze: 45, wind: 3, boil: 0.6 } },
  cotton: { name: 'Cotton candy', palette: 'pastel', kind: 'cotton', sky: {
    cover: 0.3, farCover: 0.5, height: 1.4, depth: 2, size: 2.4, lobes: 1.2, lobeSize: 260, softness: 110, density: 0.7,
    darkBase: 0.2, warmth: 1.2, glow: 2, shade: 1.5, haze: 40, wind: 2, boil: 0.5 },
    puffs: { pDensity: 1.1, pSoftness: 0.65, pFibre: 0.85, pLobes: 0.25, pGlow: 1.3, pDrift: 0.6, pSparkle: 0.5 } },
};
/* kinds that only a PLACED cloud has (cloud-placed.js), not the sky's layer. a wide flat bank of thin cloud that lies in a valley */
export const placedOnly = {
  mist: { name: 'Valley mist', palette: 'photo', sky: { depth: 1.2, size: 3, flat: 1, light: 0.9, glow: 0.6 }, puffs: { pDensity: 0.18, pSoftness: 1, pFibre: 0, pLobes: 0.5, pGlow: 0.3, pDrift: 0.6, pSparkle: 0 } },
};
export const puffsCumulus = { pDensity: 1.4, pSoftness: 0.35, pFibre: 0, pLobes: 1.1, pGlow: 0.5, pDrift: 0.4, pSparkle: 0 };

export function resolve(id) {
  const p = presets[id] || placedOnly[id] || presets.fair;
  return { ...defaults, ...(p.kind === 'cumulus' ? puffsCumulus : {}), ...p.sky, ...(p.puffs || {}) };
}

export function toFit(v, kind) {
  const base = v.height * 1000, w = v.wind;
  return {
    kind: kind || 'cumulus',
    base, top: base + Math.max(200, v.depth * 1000), tile: v.size * 1000,
    coverR: [3000, 12000, 30000, 70000],
    cover: [v.cover, v.cover, (v.cover + v.farCover) / 2, v.farCover],
    reach: v.towering, merge: 0.05 + v.merge * 0.5, lobes: v.lobes, lobeSize: v.lobeSize, fineK: v.fine, soft: v.softness,
    sigmaK: v.density, erode: v.wisps * 0.7, dark: v.darkBase, flat: v.flat, rows: v.rows, stretch: v.streaks, anvil: v.anvil,
    rain: v.rain, warmth: v.warmth, glow: v.glow, litGain: v.light, shadeGain: v.shade, haze: v.haze * 1000,
    wind: [w * 0.95, w * 0.31], boil: v.boil, worley: 0.5,
    layer1: v.high > 0.001 ? { base: 8200, top: 9000, cover: v.high, stretch: v.highStreaks, rows: v.highRows, tile: 5200 } : null,
  };
}

export function toPuffs(v) {
  return { density: v.pDensity, softness: v.pSoftness, fibre: v.pFibre, lobes: v.pLobes, glow: v.pGlow, drift: v.pDrift, sparkle: v.pSparkle };
}

export function autoName(v, palette) {
  const amount = v.cover <= 0.02 ? (v.high > 0.05 ? '' : 'Clear') : v.cover < 0.25 ? 'Few' : v.cover < 0.5 ? 'Scattered' : v.cover < 0.85 ? 'Broken' : 'Overcast';
  const feel = v.softness > 100 ? 'soft' : v.softness < 35 ? 'crisp' : '';
  let form = 'heaped cumulus';
  if (v.flat > 0.75) form = 'stratus';
  else if (v.rows > 0.5) form = 'mackerel';
  else if (v.flat > 0.35) form = 'stratocumulus';
  else if (v.anvil > 0.5 && v.depth > 5) form = 'thunderheads';
  else if (v.depth > 4) form = 'towering cumulus';
  const parts = [amount, feel, v.cover > 0.02 ? form : ''].filter(Boolean);
  const extra = [];
  if (v.high > 0.3) extra.push(v.highRows > 0.5 ? 'altocumulus above' : 'cirrus above');
  if (v.rain > 0.3) extra.push('rain');
  if (v.warmth > 1) extra.push('gilded');
  if (palette === 'pastel') extra.push('pastel');
  if (v.pFibre > 0.5) extra.push('cotton-candy puffs');
  let name = parts.join(' ') || 'High cloud';
  if (!parts.length && v.high > 0.05) name = v.highStreaks > 0.5 ? 'Cirrus streaks' : 'Thin high cloud';
  return name.charAt(0).toUpperCase() + name.slice(1) + (extra.length ? ', ' + extra.join(', ') : '');
}
