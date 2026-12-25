// pieces.js: where each piece of the front page's stage comes from; the page and its worker both read it
const FROM = [
  [/^component-hybrid-tree-/, async () => (await import('/sdk/src/recipes/hybrid/index.js')).HYBRID_ELEMENTS],
  [/^component-coral-studio$/, async () => ({ 'component-coral-studio': (await import('/sdk/src/recipes/coral-studio/maker.js')).CORAL_STUDIO_MAKER })],
  [/^component-reef-maker$/, async () => { const m = await import('/sdk/src/recipes/living/index.js'); await m.loadLiving(); return m.LIVING_ELEMENTS; }],
  [/^component-fluted-anemone$/, async () => ({ 'component-fluted-anemone': (await import('/sdk/src/recipes/fluted-anemone.js')).FLUTED_ELEMENT })],
  [/^component-disc-anemone$/, async () => ({ 'component-disc-anemone': (await import('/sdk/src/recipes/disc-anemone.js')).DISC_ELEMENT })],
  [/^component-(coral-bloom|filament-cup)$/, async () => (await import('/sdk/src/recipes/coral/index.js')).CORAL_ELEMENTS],
  [/./, async () => (await import('/sdk/src/recipes/alien-sheets/index.js')).ALIEN_SHEET_ELEMENTS],
];
/** the element a piece is grown from */
export async function elementOf(of) { const el = (await FROM.find(([r]) => r.test(of))[1]())[of]; if (!el) throw new Error('no element ' + of); return el; }
export const growShape = async (THREE, el, knobs) => { const K = { ...el.defaults, ...knobs }; return el.geometryAsync ? el.geometryAsync(THREE, K, 0, {}) : el.geometry(THREE, K); };
