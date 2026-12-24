import { partModule } from './parts.js';
const M = partModule({ id: 'villa-wear', label: 'Villa wear', note: 'Age and weathering on every material, seeded per house: stains under sills, chipped render, moss on north faces, grime.', sections: ['Wear'], params: { level: 'hero' },
  presets: { new: { name: 'Brand new', words: ['new'], knobs: { age: 0, stains: 0, chips: 0, moss: 0, grime: 0 } }, weathered: { name: 'Twenty years on', words: ['weathered'], knobs: { age: 0.7, stains: 0.8, chips: 0.5, moss: 0.5, grime: 0.6 } }, ruinous: { name: 'Neglected', words: ['old', 'neglected'], knobs: { age: 1, stains: 1, chips: 1, moss: 1, grime: 1 } } } });
export const meta = M.meta, schema = M.schema, PRESETS = M.PRESETS, create = M.create;
export default M;
