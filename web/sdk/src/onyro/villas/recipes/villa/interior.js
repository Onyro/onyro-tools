import { partModule } from './parts.js';
const M = partModule({ id: 'villa-interior', label: 'Villa interior', note: 'Rooms laid out inside the massing by programme, interior walls, doors, stairs, built-in fixtures; the same windows as outside.', sections: ['Interior'], params: { level: 'hero', boundary: 'none', trees: 0 }, after: h => h.interiorNow(),
  presets: { house: { name: 'Three-bedroom house', words: ['house'], knobs: { programme: 'house', bedrooms: 3 } }, office: { name: 'Office floors', words: ['office'], knobs: { programme: 'office', archetype: 'office', storeys: 3, width: 26, depth: 16 } }, closed: { name: 'Separate kitchen, fireplace', words: ['fireplace'], knobs: { openPlan: false, fireplace: true } } } });
export const meta = M.meta, schema = M.schema, PRESETS = M.PRESETS, create = M.create;
export default M;
