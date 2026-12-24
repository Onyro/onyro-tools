import { partModule } from './parts.js';
const M = partModule({ id: 'villa-massing', label: 'Villa massing', note: 'Plot and massing: footprint, volumes per storey, wings, cantilevers, slabs, on any slope (shown as blocks).', sections: ['Style', 'Massing', 'Upper', 'Frames and slabs'], params: { interior: false, pool: 'none', boundary: 'none', trees: 0, level: 'far' },
  presets: { cantilever: { name: 'Cantilevered upper box', words: ['cantilever'], knobs: { archetype: 'cantilever', upperPush: 3 } }, sandwich: { name: 'Floating slabs', words: ['slabs'], knobs: { archetype: 'sandwich', overhang: 4, taper: 3, storeys: 2, upperType: 'none' } }, tartan: { name: 'Tartan boxes', words: ['crossing bars'], knobs: { archetype: 'tartan', count: 3 } }, slope: { name: 'Bars on a slope', words: ['hillside'], knobs: { archetype: 'bars', storeys: 2, upperRot: 14, slope: 0.25 } } } });
export const meta = M.meta, schema = M.schema, PRESETS = M.PRESETS, create = M.create;
export default M;
