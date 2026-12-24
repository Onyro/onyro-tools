// jungle-presets.js: palettes and plain-named presets for every jungle member. Knobs are the trees build's (tree-presets.js KNOBS), plus `moss`, `sheen`, `standDensity` and `tatter`.
import { SPECIES, JUNGLE_ORDER } from './jungle-species.js';
import { KNOBS, knobDefaults, autoName as treeName } from './tree-presets.js';
export { KNOBS, knobDefaults };

// appearance palettes (shadow / lit, as in the trees build), for photoreal humid forest
export const PALETTES = {
  amazon: { label: 'Amazon, overcast noon', bark: '#7a7468', leaf: '#16230f', leafLit: '#5f8a2c', leafUnder: '#7f9a68', moss: '#56662c', flower: '#d4462a', dry: '#6f5d45',
    ground: '#3b3524', sky: '#a9bcc0', horizon: '#d3dcd6', haze: '#a7b8b0', water: '#4a4632' },
  borneo: { label: 'Borneo, humid morning', bark: '#80786a', leaf: '#132010', leafLit: '#57822f', leafUnder: '#86a070', moss: '#4f6a30', flower: '#e05a2e', dry: '#6c5c44',
    ground: '#38331f', sky: '#a7bcc4', horizon: '#d8e2de', haze: '#9fb6b2', water: '#41463a' },
  golden: { label: 'River at golden hour', bark: '#7e705e', leaf: '#1a2410', leafLit: '#8a9a36', leafUnder: '#9aa874', moss: '#5f6a2c', flower: '#e2522a', dry: '#9a7240',
    ground: '#40361f', sky: '#b9c3c6', horizon: '#ead9b8', haze: '#c9c0a2', water: '#5a4e34' },
  onyro: { label: 'Onyro pastel (unturned)', bark: '#b9a7c4', leaf: '#7f92b8', leafLit: '#f2d6e6', leafUnder: '#fff1f6', moss: '#c9e0d4', flower: '#ffc2a8', dry: '#e8d2c8',
    ground: '#c9c2dc', sky: '#c7d4f2', horizon: '#f6e8f0', haze: '#e9dff0', water: '#b8c4e8' },
};

// ages and storm damage as knob sets over each species
export const AGES = {
  young: { label: 'young', heightScale: 0.45, knobs: { age: 0.15, broken: 0, deadWood: 0.02, branchDensity: 0.75, tatter: 0.15 } },
  mature: { label: 'mature', heightScale: 1, knobs: { age: 0.55, broken: 0.2, deadWood: 0.12 } },
  ancient: { label: 'ancient', heightScale: 1.12, knobs: { age: 0.95, broken: 0.6, deadWood: 0.45, gnarl: 1.35, trunkGirth: 1.4, moss: 0.7, tatter: 0.55 } },
  storm: { label: 'storm-damaged', heightScale: 0.95, knobs: { age: 0.6, broken: 0.95, deadWood: 0.5, gaps: 1.6, lean: 0.06, tatter: 0.95 } },
};

const paletteFor = s => SPECIES[s].region === 'borneo' ? 'borneo' : 'amazon';
export const PRESETS = {};
for (const s of JUNGLE_ORDER) {
  const sp = SPECIES[s];
  for (const [a, age] of Object.entries(AGES)) {
    if (sp.group === 'epiphyte' && a !== 'mature') continue;
    PRESETS[`${s}-${a}`] = { label: `${age.label[0].toUpperCase() + age.label.slice(1)} ${sp.label.toLowerCase()}`, species: s, height: +(sp.height * age.heightScale).toFixed(1), palette: paletteFor(s), knobs: { ...age.knobs } };
  }
}
export function resolve(name) {
  const p = PRESETS[name]; if (!p) throw new Error(`no preset ${name}`);
  return { ...p, knobs: { ...knobDefaults(), ...p.knobs }, colours: PALETTES[p.palette] };
}
export function autoName(knobs, species) {
  const base = treeName(knobs, species), t = knobs.tatter ?? 0.35;
  return t > 0.75 ? base.replace(/^(\w)/, c => c) + ', torn by storms' : t < 0.1 ? base + ', unblemished' : base;
}
