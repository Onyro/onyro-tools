// coral-studio/maker.js: CORAL STUDIO AS ONE TOOL: eleven species from the one generator and nine more grown from them, each a picture to press and a start for the sliders
import { resolveStudio, studioGeometry, studioGeometryAsync, CORAL_STUDIO_SCHEMA } from './index.js';
import { presets as SPECIES } from './geometry.js';
import { coralStudioMaterial } from './material.js';
const of = (id, x = {}) => { const { name, tones, ...sp } = SPECIES[id - 1], [a, b, c] = tones.split(' '); return resolveStudio({ ...sp, rootTint: '#' + a, stemTint: '#' + b, tipTint: '#' + c, capDetail: 0, ...x, id }); };
const ABOUT = ['Slim arches that split into open lace', 'Plump cushions packed like foam', 'Fluted silk trunks leaning into a fine crown', 'One soft canopy on parted stems', 'Dark antlers with glowing tips', 'A cluster of small bright spires', 'Blunt stony fingers, full of pores', 'Every branch feeds one great crown', 'Rose shelves stacked on a crowded foot', 'Ruffled skirts, tier over tier', 'A crown folded like a brain'];
const MORE = {
  'Midnight vault': ['Deep blue trunks under a violet crown', 8, { seed: 2119, height: 4.2, leaders: 4, spread: 1.45, width: 1.3, relief: 0.8, rootTint: '#1a1440', stemTint: '#4a4fc0', tipTint: '#5a4dff', crestTint: '#ffd9f4', iridescence: 1.9 }],
  'Sun parasol': ['A single stem under a wide golden canopy', 4, { seed: 88, height: 4.4, leaders: 2, spread: 0.8, bend: 0.3, width: 1.4, relief: 0.72, trunk: 80, rootTint: '#4a2437', stemTint: '#c0704f', tipTint: '#ffc24a', crestTint: '#fff3c4' }],
  'Frost lattice': ['Pale arches, every branch joined to the next', 1, { seed: 501, height: 4.1, leaders: 5, spread: 1.6, bridges: 1, depth: 8, width: 1, rootTint: '#3d5f7d', stemTint: '#a9d3e6', tipTint: '#f4fbff', crestTint: '#ffffff', iridescence: 1.8 }],
  'Sunset terraces': ['Wide dark shelves full of apricot polyps', 9, { seed: 79, height: 2.3, leaders: 6, spread: 1.8, relief: 0.62, rootTint: '#5a3410', stemTint: '#d0a050', tipTint: '#ffe600', crestTint: '#fff6c8' }],
  'Golden foam': ['Amber cushions on olive stems', 2, { seed: 930, height: 2.9, leaders: 5, relief: 0.95, polyp: 0.12, rootTint: '#2f3a24', stemTint: '#8a8a3c', tipTint: '#ffb62e', crestTint: '#fff2b8' }],
  'Violet ruffles': ['Many deep skirts, violet to lilac', 10, { seed: 318, height: 3.6, leaders: 3, spread: 1.3, frills: 11, wave: 100, rootTint: '#1d1440', stemTint: '#5a36a8', tipTint: '#b06cf0', frillTint: '#f3d6ff', iridescence: 1.7 }],
  'Ember labyrinth': ['Black trunks, a crown of glowing folds', 11, { seed: 645, height: 2.7, leaders: 4, spread: 1.35, maze: 16, relief: 0.85, rootTint: '#17121c', stemTint: '#4a2a3a', tipTint: '#ff4a26', crestTint: '#ffd36a' }],
  'Emerald silk': ['Tall green silk with lime ends', 3, { seed: 1204, height: 5.2, leaders: 4, spread: 1.35, bend: 0.35, width: 1.2, rootTint: '#0f3a3a', stemTint: '#3aa684', tipTint: '#d8f06a', crestTint: '#fbffd8' }],
  'Coral candles': ['White fingers dipped in coral', 7, { seed: 41, height: 3.2, leaders: 7, spread: 1.45, width: 0.62, relief: 1.05, polyp: 0.1, rootTint: '#d9cfc4', stemTint: '#f6eee2', tipTint: '#ff6f59', crestTint: '#ffd9c2' }],
};
const EACH = SPECIES.map((s, i) => [s.name, { about: ABOUT[i], knobs: of(i + 1) }]);
export const MAKER_PRESETS = { ...Object.fromEntries([EACH[7], ...EACH.filter((_, i) => i !== 7)]), ...Object.fromEntries(Object.entries(MORE).map(([n, [about, id, x]]) => [n, { about, knobs: of(id, x) }])) };
const FIRST = 'Reef vault', D = MAKER_PRESETS[FIRST].knobs, over = (K) => ({ ...D, ...(K ?? {}) }), slug = (n) => n.toLowerCase().replace(/[^a-z0-9]+/g, '-');
const CSS = '.cs-all { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px 6px; margin: 2px 0 6px; } .cs-all button { all: unset; box-sizing: border-box; display: grid; gap: 5px; align-content: start; cursor: pointer; text-align: center; font-size: 11px; line-height: 1.25; color: var(--ink2, rgba(236,232,223,.64)); } .cs-all img { display: block; width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 10px; background: #1a1c21; box-shadow: 0 0 0 1px rgba(255,255,255,.07); } .cs-all button:hover { color: var(--ink, #ece8df); } .cs-all button:hover img { box-shadow: 0 0 0 1px rgba(255,255,255,.3); } .cs-all [aria-pressed="true"] { color: var(--ink, #ece8df); } .cs-all [aria-pressed="true"] img, .cs-all button:focus-visible img { box-shadow: 0 0 0 2px var(--teal, #8ee0cf); }';
function decorate(client) {
  for (const x of ['frills', 'wave']) Object.defineProperty(client.schema[x], 'when', { get: () => (globalThis.PLAYGROUND?.state?.k?.id === 10 ? undefined : { shared: 1 }) });   /* Ruffle bloom wears its skirts on every stem */
  client.groups = [['corals', 'Corals', true], ...client.groups]; const prev = client.groupExtra, build = client.build.bind(client);
  client.build = (k, o) => { const L = globalThis.LIBPLAY, n = globalThis.PLAYGROUND?.state?.preset; if (L?.id === 'component-coral-studio' && MAKER_PRESETS[n]) L.name = n; return build(k, o); };   /* a save is named after the coral it began as */
  client.groupExtra = (g, body, k, ctl) => {
    prev?.(g, body, k, ctl); if (g !== 'corals') return; if (!document.getElementById('cs-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'cs-css', textContent: CSS }));
    const w = Object.assign(document.createElement('div'), { className: 'cs-all' }), cur = globalThis.PLAYGROUND?.state?.preset ?? FIRST; w.setAttribute('role', 'group'); w.setAttribute('aria-label', 'Corals');
    for (const [n, p] of Object.entries(MAKER_PRESETS)) { const b = Object.assign(document.createElement('button'), { type: 'button', title: p.about }); b.setAttribute('aria-pressed', String(n === cur)); const im = Object.assign(new Image(), { src: `/pictures/coral-studio/${slug(n)}.webp`, alt: '', loading: 'lazy' }), t = document.createElement('span'); t.textContent = n; b.append(im, t); b.onclick = () => globalThis.PLAYGROUND?.load(n); w.append(b); }
    body.append(w);
  };
  return client;
}
export const CORAL_STUDIO_MAKER = {
  meta: { id: 'coral-studio', library: 'component-coral-studio', name: 'Coral Studio', kind: 'component', words: 'Eleven kinds of coral from one seeded generator: fluted trunks, branch fans, soft crowns, polyps, ruffles and folds', tags: ['coral', 'reef'], realm: 'abstract-organic' },
  schema: CORAL_STUDIO_SCHEMA, defaults: D, PRESETS: MAKER_PRESETS, extraKnobs: ['id'], roles: {}, upgrade: (k) => (k.capDetail == null ? { ...k, capDetail: 0 } : k), build: null,
  geometry: (THREE, K) => studioGeometry(THREE, over(K), 'hero'), geometryAsync: (THREE, K, i, o) => studioGeometryAsync(THREE, over(K), 'hero', o),
  layout: () => [{ at: [0, 0, 0], yaw: 0, scale: 1, knobs: {} }], material: (H, K) => ({ mat: coralStudioMaterial(H.THREE, H.TSL, resolveStudio(over(K)), { sun: H.SUN }) }), decorate, play: 'mesh',
};
