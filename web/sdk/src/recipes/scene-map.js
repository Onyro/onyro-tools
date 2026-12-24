// scene-map.js: which recipe preset grows on a grey proxy, decided by the proxy's CLASS. Pure data and functions, no THREE: usable in a worker, a Node tool or the page. const plan = planScene(items, presets, { palette, tier: 'desktop', seed: 3 }) // items: [{ id, cls, proxy, arch?, preset? }] presets: web/presets/presets.json's `presets` for (const g of plan.groups) { const f = createField(env, g.recipe, g.proxies, { params: g.params, seed: g.seed, tier });... } Classes: 'hero-lying' (a low box: the sweeping wave), 'hero' (a tall upright proxy: the mouth), 'small' (0.5 to 2.5 m: cones, now and then a mouth), 'tree', 'clump' (a bushy mound), 'carpet' (a flat patch of ground cover), 'bulb' (green creatures), 'floater' (a floating bouquet). `classOf(proxy)` guesses one from the shape when the planner gave none.

import { hashSeed, mulberry } from './util.js';

/** class -> the families a proxy of that class may grow, with the preset words that pick among the library's presets and the share of proxies each family takes. */
export const CLASS_MAP = {
  'hero-lying': [{ recipe: 'anemone-sweep', words: ['wave', 'sweep', 'long', 'tail'], share: 1 }],
  hero: [{ recipe: 'anemone-mouth', words: ['mouth', 'funnel', 'eye', 'spiral'], share: 1 }],
  small: [{ recipe: 'anemone-cone', words: ['cone', 'tall', 'tufted', 'squat', 'leaning'], share: 0.8 }, { recipe: 'anemone-mouth', words: ['mouth', 'eye'], share: 0.2 }],
  tree: [{ recipe: 'tree', words: ['tree', 'stringy', 'moor', 'dangles', 'moss'], share: 1 }],
  clump: [{ recipe: 'grass', words: ['moss', 'carpet', 'mounds', 'lichen', 'squiggly'], share: 1 }],
  carpet: [{ recipe: 'grass', words: ['moss', 'carpet', 'lichen', 'olive'], share: 1 }],
  bulb: [{ recipe: 'anemone-bulb', words: ['bulb', 'bumpy', 'mossy', 'green'], share: 1 }],
  floater: [{ recipe: 'bouquet', words: ['bouquet', 'floating', 'creature'], share: 1 }],
  tendril: [{ recipe: 'tentacles', words: ['tentacles', 'thick', 'short', 'stubby', 'tendrils'], share: 1 }],       // tall tendril clumps and tall grass tufts: the ladder between the moss and the anemones
  'tendril-tall': [{ recipe: 'tentacles', words: ['tentacles', 'thin', 'tall', 'tendrils'], share: 1 }],      // long, tall, thin tendril clumps (2 to 6 m, very fine, swaying): the tendril recipe with CLASS_DEFAULTS below
  'tuft-0': [{ recipe: 'grass', words: ['grass', 'meadow', 'field', 'blades'], share: 1 }],
  'tuft-1': [{ recipe: 'grass', words: ['grass', 'meadow', 'field', 'blades'], share: 1 }],
  'tuft-2': [{ recipe: 'grass', words: ['grass', 'meadow', 'field', 'blades'], share: 1 }],
  'tuft-3': [{ recipe: 'grass', words: ['grass', 'meadow', 'field', 'blades'], share: 1 }],
  'tree-far': [{ recipe: 'tree', words: ['tree', 'stringy', 'moor', 'dangles', 'moss'], share: 1 }],     // the same trees without the pedestal and the fur crowns: the cheap far rung
  'tree-foot': [{ recipe: 'anemone-cone', words: ['cone', 'tall'], share: 1 }],          // composite parts (see COMPOSITE)
  crown: [{ recipe: 'grass', words: ['moss', 'fur'], share: 1 }],
  // the GAP recipes: fibre towers, trees on top, ferns, bubble moss, rock. build-recipes.js makes them with GAPS[recipe].create when a scene has such a class.
  'giant-tower': [{ recipe: 'gap-tower', words: ['tower', 'column', 'pillar', 'giant', 'fibre'], share: 0.4 }, { recipe: 'gap-tower', words: ['wave', 'sheet', 'curl'], share: 0.3 }, { recipe: 'gap-tower', words: ['fan', 'frill', 'pleated'], share: 0.3 }],
  'tower-wave': [{ recipe: 'gap-tower', words: ['wave', 'sheet', 'curl'], share: 1 }],
  'tower-fan': [{ recipe: 'gap-tower', words: ['fan', 'frill', 'pleated'], share: 1 }],
  'tower-ghost': [{ recipe: 'gap-tower', words: ['ghost', 'pale', 'haze', 'distant'], share: 1 }],
  'tower-stub': [{ recipe: 'gap-tower', words: ['stub', 'short', 'platform'], share: 1 }],
  'tree-on-top': [{ recipe: 'gap-compose', words: ['tree', 'tower', 'roots', 'crown'], share: 1 }],
  'moss-bubble': [{ recipe: 'gap-bubble-moss', words: ['bubble', 'moss', 'green', 'carpet'], share: 0.7 }, { recipe: 'gap-bubble-moss', words: ['pearl', 'pale'], share: 0.3 }],
  fern: [{ recipe: 'gap-fern', words: ['bracken', 'fern', 'undergrowth'], share: 0.5 }, { recipe: 'gap-fern', words: ['maidenhair', 'delicate'], share: 0.3 }, { recipe: 'gap-fern', words: ['sword', 'upright'], share: 0.2 }],
  'fern-tree': [{ recipe: 'gap-fern', words: ['tree fern', 'trunk', 'crown'], share: 1 }],
  'rock-outcrop': [{ recipe: 'gap-rock', words: ['outcrop', 'rock', 'strata', 'ledge'], share: 0.7 }, { recipe: 'gap-rock', words: ['teal', 'copper', 'verdigris'], share: 0.3 }],
  cliff: [{ recipe: 'gap-rock', words: ['cliff', 'wall', 'long', 'layered'], share: 1 }],
  'rock-pillar': [{ recipe: 'gap-rock', words: ['pillar', 'hoodoo', 'spire'], share: 1 }],
};
/** the classes whose recipe is a gap (made by GAPS[recipe].create, not by createField's proxies), and how a class's `h` reads: height of the thing, or (moss-bubble) the mound's radius */
export const GAP_CLASSES = new Set(['giant-tower', 'tower-wave', 'tower-fan', 'tower-ghost', 'tower-stub', 'tree-on-top', 'moss-bubble', 'fern', 'fern-tree', 'rock-outcrop', 'cliff', 'rock-pillar']);
/** Parameters a class always has (under the scene's own tune): the tall thin tendrils are the tentacles recipe with a thin root, a fine tip, little droop and a lot of sway. */
export const CLASS_DEFAULTS = { 'tendril-tall': { count: 12, length: 1.9, lengthVar: 0.4, thickness: 0.0085, taper: 1.1, tipSize: 0.14, droop: 0.32, undulation: 1.8, separation: 0, windGain: 1.8, stiffness: 0.045, glow: 0.7, rim: 0.7 } };
/** Classes that need no preset variety (every group is a field, and a field costs 1 to 3 s of shader work): one preset each unless the scene says otherwise. */
export const VARIANTS_DEFAULT = { 'tendril-tall': 1, bulb: 1 };
/** A class that grows several things: a tree is a fluted pedestal (the cone recipe in bark colours) + the stringy L-system trunk + a shaggy fur crown. Each part is a proxy derived from the parent's. */
export const COMPOSITE = {
  tree: [
    { cls: 'tree-foot', make: (p) => ({ id: p.id + ':foot', shape: 'cylinder', radius: 0.1 * p.height, height: 0.4 * p.height, pos: [p.pos[0], p.pos[1] - 0.3 * p.height, p.pos[2]] }) },
    ...[[0, 0.86, 0, 0.12], [-0.09, 0.74, 0.03, 0.1], [0.08, 0.7, -0.05, 0.095]].map(([dx, y, dz, r], k) => ({ cls: 'crown', make: (p) => ({ id: p.id + ':crown' + k, shape: 'sphere', radius: r * p.height, pos: [p.pos[0] + dx * p.height, p.pos[1] - 0.5 * p.height + y * p.height, p.pos[2] + dz * p.height] }) })),
  ],
};
/** items + the extra parts of every composite class (ids 'parent:foot', 'parent:crown'). */
export function expandComposites(items) {
  const out = [];
  for (const it of items) { out.push(it); const cls = classOf({ ...it.proxy, cls: it.cls }), parts = COMPOSITE[cls]; if (parts) for (const c of parts) out.push({ id: it.id + ':' + c.cls, cls: c.cls, arch: it.arch, proxy: c.make(it.proxy), part: true }); }
  return out;
}

/** Palette roles -> the recipe parameters that carry them (every recipe's colour keys follow the same names). */
export const COLOR_ROLES = { base: ['colorBase', 'colorFoot'], low: ['colorLow'], mid: ['colorMid'], top: ['colorTop', 'colorTip'], glow: ['glowColor'], leaf: ['leafColor'], core: ['colorCore'], funnel: ['colorFunnel'] };

/** Guess a class from a proxy's shape and size (metres) when the planner did not name one. */
export function classOf(proxy) {
  if (proxy.cls) return proxy.cls;
  if (proxy.shape === 'box') return proxy.h < 0.6 * Math.max(proxy.w, proxy.d) ? 'hero-lying' : 'hero';
  const r = proxy.radius, h = proxy.height ?? 2 * r;
  if (proxy.shape === 'cylinder' && h < 0.4 && r > 0.8) return 'carpet';
  if (h >= 4 && r < h * 0.25) return 'tree';
  if (h >= 2.6) return 'hero';
  if (h >= 0.6) return 'small';
  return 'clump';
}

/** Rank the presets of one recipe by how many of the words their tags (and id) contain; the library order breaks ties. */
export function rankPresets(presets, recipe, words = []) {
  const sc = (p) => words.reduce((n, w) => n + ((p.tags ?? []).includes(w) ? 2 : 0) + (p.id.includes(w) ? 1 : 0), 0);
  return presets.filter((p) => p.recipe === recipe).map((p, i) => ({ p, s: sc(p), i })).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.p);
}

/** Recolour a preset's parameters from a palette { base, mid, top, glow, leaf, core, funnel } of hex strings (missing roles keep the preset's own colours). */
export function recolor(recipeSchema, params, palette = {}) {
  const out = { ...params };
  for (const [role, keys] of Object.entries(COLOR_ROLES)) if (palette[role]) for (const k of keys) if (!recipeSchema || recipeSchema[k]) out[k] = palette[role];
  return out;
}

/** Plan a whole scene. items: [{ id, cls?, proxy, arch? }]. opts: { palette: { [class]: palette } | palette, tune: { [class]: params }, variants: 3 | { [class]: n, default: 3 } (presets per family), maxFields: { [recipe]: n } | n, seed, schemas: RECIPES (for recolour) }.
 *  Returns { groups: [{ key, cls, recipe, preset, params, seed, proxies, items }], skipped }. */
export function planScene(items, presets, opts = {}) {
  const seed = opts.seed ?? 1, nVar = (cls) => (typeof opts.variants === 'number' ? opts.variants : opts.variants?.[cls] ?? VARIANTS_DEFAULT[cls] ?? opts.variants?.default ?? 3), groups = new Map(), skipped = [];
  const palFor = (cls, it) => { const p = (opts.palette && (opts.palette[cls] ?? (opts.palette.base || opts.palette.mid ? opts.palette : null))) || {}; return Array.isArray(p) ? p[Math.floor(mulberry(hashSeed(String(it.id), seed + 9))() * p.length) % p.length] : p; };         // a class may list several palettes: each proxy takes one
  for (const it of opts.composite === false ? items : expandComposites(items)) {
    const cls = classOf({ ...it.proxy, cls: it.cls }), forced = it.preset ? presets.find((q) => q.id === it.preset) : null, fams = CLASS_MAP[cls] ?? (forced ? [{ recipe: forced.recipe, words: [], share: 1 }] : null); if (!fams) { skipped.push({ id: it.id, cls, why: 'no family for this class' }); continue; }       // it.preset: a hand-picked preset id (a brush stamp) wins over the class's family
    const r = mulberry(hashSeed(String(it.id), seed + 17))(); let acc = 0, fam = fams[fams.length - 1];
    for (const f of fams) { acc += f.share; if (r < acc) { fam = f; break; } }
    const ranked = forced ? [forced] : rankPresets(presets, fam.recipe, fam.words); if (!ranked.length) { skipped.push({ id: it.id, cls, why: 'no preset of ' + fam.recipe }); continue; }
    const k = (it.arch ?? Math.floor(mulberry(hashSeed(String(it.id), seed + 5))() * 997)) % Math.min(nVar(cls), ranked.length), preset = ranked[k], pal = palFor(cls, it), pk = opts.palette && Array.isArray(opts.palette[cls]) ? opts.palette[cls].indexOf(pal) : 0, key = cls + '|' + preset.id + '|' + pk;
    if (!groups.has(key)) {
      const base = { ...preset.params, ...(CLASS_DEFAULTS[cls] ?? {}), ...(opts.tune?.[cls] ?? {}) }, params = recolor(opts.schemas?.[preset.recipe]?.schema, base, pal);
      groups.set(key, { key, cls, recipe: preset.recipe, preset: preset.id, params, seed: (preset.seed ?? 1) + seed, proxies: [], items: [] });
    }
    const g = groups.get(key); g.proxies.push(it.proxy); g.items.push(it);
  }
  // a group of fewer than `minGroup` proxies is not worth a field (1 to 3 s each): it joins the largest group of its class
  { const minGroup = opts.minGroup ?? 12, byCls = {}; for (const g of groups.values()) (byCls[g.cls] ??= []).push(g); for (const gs of Object.values(byCls)) { if (gs.length < 2) continue; gs.sort((a, b) => b.proxies.length - a.proxies.length); for (const g of gs.slice(1)) if (g.proxies.length < minGroup) { gs[0].proxies.push(...g.proxies); gs[0].items.push(...g.items); groups.delete(g.key); } } }
  // fewer fields when asked (a phone, a slow first frame): the smallest groups of a recipe join its largest group (the large group's preset and colours)
  const cap = (recipe) => (typeof opts.maxFields === 'number' ? opts.maxFields : opts.maxFields?.[recipe] ?? Infinity);
  const list = [...groups.values()], by = {}; for (const g of list) (by[g.recipe + '|' + g.cls] ??= []).push(g);
  for (const [k, gs] of Object.entries(by)) { const c = cap(k.split('|')[0]); if (gs.length <= c) continue; gs.sort((a, b) => b.proxies.length - a.proxies.length); for (const g of gs.slice(c)) { const to = gs[0]; to.proxies.push(...g.proxies); to.items.push(...g.items); groups.delete(g.key); } }
  return { groups: [...groups.values()], skipped };
}

/** A grey proxy of the shape each class expects, standing on y = 0 at (x, z), `h` metres tall (a clump's `h` is its radius, a carpet's its radius too). The recipes fit to it; a manifest's sizes go in here. */
export function proxyFor(cls, id, x, z, h, y0 = 0, yaw) {
  const p = proxyShape(cls, id, x, z, h, y0); if (yaw != null) p.yaw = yaw; return p;                                    // yaw (radians): the way a sweep / mouth / cone / tree faces, [cos yaw, 0, sin yaw]
}
function proxyShape(cls, id, x, z, h, y0) {
  switch (cls) {
    case 'hero-lying': return { id, shape: 'box', w: 1.3 * h, d: 0.5 * h, h: 0.4 * h, pos: [x, 0.2 * h + y0, z] };        // the recipe makes the body 0.5 x the long side tall (plus its fringe), the tail twice that long, along the long axis
    case 'hero': return { id, shape: 'cylinder', radius: 0.22 * h, height: h, pos: [x, h / 2 + y0, z] };
    case 'small': return { id, shape: 'cylinder', radius: 0.3 * h, height: h, pos: [x, h / 2 + y0, z] };
    case 'bulb': return { id, shape: 'cylinder', radius: 0.4 * h, height: h, pos: [x, h / 2 + y0, z] };
    case 'tree': case 'tree-far': return { id, shape: 'cylinder', radius: 0.18 * h, height: h, pos: [x, h / 2 + y0, z] };                    // the L-system's crown is ~0.29 h wide at its widest: radius 0.18 h x crown 2 fits it to the full height
    case 'giant-tower': case 'tower-wave': case 'tower-fan': case 'tower-ghost': case 'tower-stub': case 'tree-on-top': case 'rock-pillar': return { id, shape: 'cylinder', radius: 0.1 * h, height: h, pos: [x, h / 2 + y0, z] };   // a slim tall proxy: the gap recipe reads h as its height
    case 'fern': return { id, shape: 'cylinder', radius: 0.55 * h, height: h, pos: [x, h / 2 + y0, z] }; case 'fern-tree': return { id, shape: 'cylinder', radius: 0.4 * h, height: h, pos: [x, h / 2 + y0, z] };
    case 'rock-outcrop': return { id, shape: 'cylinder', radius: 0.75 * h, height: h, pos: [x, h / 2 + y0, z] }; case 'cliff': return { id, shape: 'cylinder', radius: 0.9 * h, height: h, pos: [x, h / 2 + y0, z] };
    case 'moss-bubble': return { id, shape: 'cylinder', radius: h, height: 0.35 * h + 0.2, pos: [x, (0.35 * h + 0.2) / 2 + y0, z] };               // h = the mound's radius
    case 'tendril-tall': return { id, shape: 'cylinder', radius: 0.1 * h, height: 0.4 * h, pos: [x, 0.2 * h + y0, z] };      // a narrow bunch: the lines leave almost upright
    case 'tendril': return { id, shape: 'cylinder', radius: 0.2 * h, height: 0.4 * h, pos: [x, 0.2 * h + y0, z] };       // h = how tall the tendrils stand: roots on the top rim, leaving outward and up; the recipe's length is relative to the cylinder's height
    case 'tuft-0': case 'tuft-1': case 'tuft-2': case 'tuft-3': return { id, shape: 'cylinder', radius: 0.3 * h, height: 0.02, pos: [x, 0.01 + y0, z] };   // a disc the blades grow from; h = blade height
    case 'clump': return { id, shape: 'sphere', radius: h, pos: [x, 0.4 * h + y0, z] };                                  // half sunk: a mound
    case 'carpet': return { id, shape: 'cylinder', radius: h, height: 0.02, pos: [x, 0.01 + y0, z] };                   // a flat disc of ground cover at ground level
    default: return { id, shape: 'cylinder', radius: 0.3 * h, height: h, pos: [x, h / 2 + y0, z] };
  }
}
/** Where something stands, for walking and rolling: a vertical cylinder { r, h } a ball cannot cross (low things return h 0 and are rolled over). */
export function footprint(cls, h) {
  switch (cls) {
    case 'hero-lying': return { r: 0.42 * h, h };
    case 'hero': return { r: 0.17 * h, h };
    case 'small': return { r: 0.2 * h, h };
    case 'bulb': return { r: 0.3 * h, h };
    case 'tree': case 'tree-far': return { r: 0.03 * h + 0.12, h };
    case 'giant-tower': case 'tower-wave': case 'tower-fan': case 'tower-ghost': case 'tower-stub': case 'tree-on-top': return { r: 0.09 * h, h };
    case 'rock-outcrop': case 'cliff': return { r: 0.6 * h, h };
    default: return { r: 0, h: 0 };
  }
}
