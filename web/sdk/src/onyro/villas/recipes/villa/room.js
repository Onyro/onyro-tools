// Rooms as a recipe: one fitted room (kitchen, bathroom, living, bedroom, dining, study, library, cinema, gym, spa, hall)
// in a plain box with a glazed garden side, in either design language. Every room knob of the villa applies.
import { create as createVilla, schema as ALL } from './villa.js';
export const meta = { id: 'villa-room', label: 'Room', note: 'One fitted interior room in modern-luxury or minimal: joinery, fixtures, lighting plan, placeholders, hero views.', size_m: [3, 12], version: 1 };
export const schema = Object.fromEntries(Object.entries(ALL).filter(([, v]) => ['Interior design', 'Interior', 'Light', 'Materials'].includes(v.section)));
const BOX = (w, d, h, back = 'solid') => `box 0 0 ${w} ${d} ${h} f=glass b=${back} l=solid r=solid pw=2.4`;
const ROOMS = {
  kitchen: { w: 7, d: 6, words: ['kitchen', 'island', 'designer kitchen'], name: { 'modern-luxury': 'Marble kitchen with a waterfall island', minimal: 'Handleless minimal kitchen with a monolithic island' } },
  bath: { w: 4.4, d: 3.4, words: ['bathroom', 'walk-in shower', 'freestanding bath'], name: { 'modern-luxury': 'Book-matched marble bathroom, freestanding bath', minimal: 'Minimal microcement bathroom, walk-in shower' } },
  living: { w: 7.5, d: 6, words: ['living room', 'fireplace', 'media wall'], name: { 'modern-luxury': 'Living room with a stone fireplace and cove ceiling', minimal: 'Calm living room with a linear fire and slot lights' } },
  bedroom: { w: 5.5, d: 5, words: ['bedroom', 'headboard wall', 'wardrobes'], name: { 'modern-luxury': 'Bedroom with an upholstered headboard wall', minimal: 'Minimal bedroom with a slatted oak headboard' } },
  dining: { w: 6, d: 4.6, words: ['dining room', 'sideboard', 'chandelier'], name: { 'modern-luxury': 'Dining room with a stone sideboard', minimal: 'Minimal dining room' } },
  study: { w: 4.5, d: 4, words: ['study', 'built-in desk', 'home office'], name: { 'modern-luxury': 'Walnut study with a built-in desk', minimal: 'Oak study with a built-in desk' } },
  library: { w: 6, d: 5, type: 'lounge', loungeAs: 'library', words: ['library', 'bookshelves', 'ladder'], name: { 'modern-luxury': 'Library walls with a rolling ladder', minimal: 'Oak library with a rolling ladder' } },
  cinema: { w: 6, d: 6.5, type: 'lounge', loungeAs: 'cinema', glazed: false, words: ['home cinema', 'media room'], name: { 'modern-luxury': 'Velvet home cinema with a star ceiling', minimal: 'Minimal media room' } },
  gym: { w: 6, d: 5, type: 'lounge', loungeAs: 'gym', words: ['home gym', 'fitness'], name: { 'modern-luxury': 'Home gym with a mirror wall', minimal: 'Minimal home gym' } },
  spa: { w: 6.5, d: 5, type: 'lounge', loungeAs: 'spa', words: ['spa', 'sauna', 'steam room'], name: { 'modern-luxury': 'Spa with a sauna and steam room', minimal: 'Minimal spa with a sauna' } },
  hall: { w: 4, d: 5, words: ['entrance hall', 'console'], name: { 'modern-luxury': 'Entrance hall with a stone console', minimal: 'Minimal entrance hall' } },
};
export const PRESETS = {};
for (const [id, r] of Object.entries(ROOMS)) for (const style of ['modern-luxury', 'minimal']) PRESETS[`${id}-${style}`] = { name: r.name[style], words: [...r.words, style], room: id,
  knobs: { archetype: 'script', massing: BOX(r.w, r.d, style === 'minimal' ? 3.0 : 3.3, r.glazed === false ? 'solid' : 'solid').replace('f=glass', r.glazed === false ? 'f=solid' : 'f=glass'), roomOnly: r.type || id, loungeAs: r.loungeAs || 'auto', interiorStyle: style, interior: true, doors: 0, pool: 'none', terraceD: 0, boundary: 'none', trees: 0, driveway: false, gate: false, hedges: false, plinth: 0.1, gardenLights: false, firePit: false, outdoorKitchen: false, raisedBeds: 0, planters: 0, waterFeature: 'none', gravelBands: false, deck: false, mediaWall: id === 'living' && style === 'modern-luxury', dressingRoom: id === 'bedroom' && style === 'modern-luxury', interiorNear: 60 } };
export function create(opts = {}) { return createVilla({ ...opts, params: { ...PRESETS['kitchen-modern-luxury'].knobs, ...(opts.params || {}) } }); }
export default { meta, schema, PRESETS, create };
