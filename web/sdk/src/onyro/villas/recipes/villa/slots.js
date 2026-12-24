import { partModule } from './parts.js';
const M = partModule({ id: 'villa-slots', label: 'Villa furnishing slots', note: 'Named furnishing and planting slots (type, size range, style words, position, facing) for the planner; grey stand-ins show them.', sections: ['Interior', 'Garden'], params: { level: 'hero', slotProxies: true }, after: h => h.interiorNow(),
  presets: { villa: { name: 'Villa with slots shown', words: ['slots'], knobs: {} } } });
export const meta = M.meta, schema = M.schema, PRESETS = M.PRESETS, create = M.create;
export default M;
