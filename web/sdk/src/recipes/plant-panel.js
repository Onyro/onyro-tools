// plant-panel.js: ONE PANEL FOR EVERY PLANT. The same plain sections whatever grows: Form, Crown (a flower's: Flower), Leaves, Bark and stem, Season, Age and history, Wind, Light and colour, Detail, Variation; the essentials first, the rest of a section under its Fine tuning (every knob stays reachable). Reads a recipe's knobs in the menu's form (web/presets/menu.json recipes[recipe].knobs; the Plants page's copy is web/presets/plants-knobs.json). plantSections(recipe, params, { knobs, entry }) -> building-panel.js sectionsFor's shape: { recipe, sections: [{ id, name, rows, more }], counts: {..., orphans } } only the knobs that do something to this plant: a conifer's autumn and blossom, a shrub's stand of flowers, a carpet's density are left out (skipped: counted in counts.skipped, named in info.skipped) the panel's rows and the way back are building-panel.js panelRows and fromPanel
import { panelRows, fromPanel } from './building-panel.js';
import { hasForm, hasFlowerForm, newForm, isHisOwn } from './botany/forms.js'; import { livedId } from './botany/lived.js';
export { panelRows, fromPanel };
export const SECTIONS = [['form', 'Form'], ['crown', 'Crown'], ['leaves', 'Leaves'], ['stem', 'Bark and stem'], ['season', 'Season'], ['age', 'Age and history'], ['wind', 'Wind'], ['light', 'Light and colour'], ['detail', 'Detail'], ['variation', 'Variation']].map(([id, name]) => ({ id, name }));
/* a preset's knobs as Add would place them: a tree in its New shape, with its history, exactly as the general stage shows it (library-play-general.js add); The same params when nothing applies */
export function asPlaced(recipe, params = {}, id = null, object = null) {
  if ((recipe !== 'botany-tree' && recipe !== 'botany-flower') || object || isHisOwn(id)) return { ...params };   /* object: a hedge, a pot, a climber on a wall is made whole by its own maker, as Add's livesOn leaves it */ const P = { ...newForm(params) }; if (P.species && livedId(P.species) !== P.species) P.history ??= 1; return P;
}
/** knob -> [section, essential?, plain label]; per recipe where one word means two things */
const TREE = {
  form: ['form', 1, 'Shape'], crownRound: ['crown', 1, 'Crown roundness'], branchLevels: ['crown', 0, 'Branching levels'],
  height: ['form', 1, 'Height'], crown: ['form', 1, 'Crown width'], lean: ['form', 1, 'Lean'], leanDir: ['form', 0, 'Leans toward'], taper: ['form', 0, 'Crown taper'], widest: ['form', 0, 'Widest at'], trunk: ['form', 1, 'Clear trunk'], branchAngle: ['form', 0, 'Branch angle'], droop: ['form', 1, 'Droop'],
  fullness: ['crown', 1, 'Fullness'], gaps: ['crown', 1, 'Gaps in the crown'], clumps: ['crown', 0, 'Clumps'], blossomAmount: ['crown', 1, 'Flowers'], blossomColor: ['crown', 1, 'Flower colour'], fruitAmount: ['crown', 0, 'Fruit'], fruitColor: ['crown', 0, 'Fruit colour'], fineTwigs: ['crown', 0, 'Fine twigs'], depth: ['light', 0, 'Shade inside the crown'], crownDepth: ['crown', 0, 'Crown depth'], crownSmooth: ['crown', 0, 'Crown smoothness'],
  leafSize: ['leaves', 1, 'Leaf size'], leafDensity: ['leaves', 1, 'How many'], leafColor: ['leaves', 1, 'Leaf colour'], leafColor2: ['leaves', 0, 'Second leaf colour'], leaflets: ['leaves', 0, 'Leaflets'], leafCup: ['leaves', 0, 'Curl'], turn: ['leaves', 0, 'Turn to the light'], leafTint: ['leaves', 0, 'Leaf tint'], tatter: ['age', 0, 'Torn leaves'], leafShare: ['detail', 0, 'Leaf share'], crownLeaves: ['detail', 0, 'Leaf drawing'],
  girth: ['stem', 1, 'Trunk thickness'], barkColor: ['stem', 1, 'Bark tint'], moss: ['stem', 1, 'Moss'], barkContrast: ['stem', 0, 'Bark contrast'], barkDetail: ['stem', 0, 'Bark detail'], barkKlein: ['stem', 0, 'Painted bark'],
  autumn: ['season', 1, 'Autumn'], history: ['age', 1, 'History'], age: ['age', 1, 'Age'], gnarl: ['age', 1, 'Gnarled'], windBent: ['age', 1, 'Bent by wind'], windBentDir: ['age', 0, 'Wind came from'], broken: ['age', 1, 'Broken limbs'], deadWood: ['age', 1, 'Dead wood'], seekLight: ['age', 0, 'Reaches for light'], limbDroop: ['age', 0, 'Heavy limbs'],
  species: ['form', 0, 'Species'],
};
const FLOWER = {
  form: ['form', 1, 'Shape'],
  height: ['form', 1, 'Height'], stemBend: ['form', 1, 'Stem bend'], heads: ['form', 1, 'Heads on a plant'], leafiness: ['leaves', 1, 'Leafiness'], headSize: ['crown', 1, 'Flower size'], petalColor: ['crown', 1, 'Petal colour'], petalCup: ['crown', 1, 'Cupped'], petalRuffle: ['crown', 1, 'Ruffled'], veins: ['crown', 0, 'Veins'], speckle: ['crown', 0, 'Speckle'], pearl: ['crown', 0, 'Pearl sheen'],
  leafSize: ['leaves', 1, 'Leaf size'], leafColor: ['leaves', 1, 'Leaf colour'], budShare: ['season', 1, 'Still in bud'], spentShare: ['season', 1, 'Gone over'], colourJitter: ['light', 1, 'Colour variety'], saturation: ['light', 1, 'Colour strength'], flower: ['form', 0, 'Flower'],
};
const SMALL = { kind: ['form', 1, 'Kind'], variety: ['form', 1, 'Variety'], form: ['form', 1, 'Grows'], length: ['form', 1, 'Length'], width: ['form', 1, 'Width'], height: ['form', 1, 'Height'], fronds: ['crown', 1, 'Fronds'], blades: ['crown', 1, 'Blades'], count: ['crown', 1, 'How many'], density: ['crown', 1, 'Density'], strands: ['crown', 1, 'Strands'], spread: ['form', 1, 'Spread'], droop: ['form', 1, 'Droop'], tilt: ['form', 0, 'Tilt'],
  leaflets: ['leaves', 1, 'Leaflets'], leafSize: ['leaves', 1, 'Leaf size'], colorLeaf: ['leaves', 1, 'Leaf colour'], colorBlade: ['leaves', 1, 'Blade colour'], colour: ['leaves', 1, 'Colour'], trunk: ['stem', 1, 'Trunk'], skirt: ['age', 1, 'Dead skirt'], dry: ['season', 1, 'Dry'], bloom: ['season', 1, 'In flower'], sway: ['wind', 1, 'Sway'], age: ['age', 1, 'Age'], coverage: ['crown', 1, 'Coverage'], spill: ['crown', 0, 'Spill'], sun: ['light', 0, 'Sun'] };
const TABLE = { 'botany-tree': TREE, 'botany-flower': FLOWER };
/** the menu's own group words -> our section, for every knob no table names */
const GROUP = { shape: 'form', detail: 'detail', light: 'light', colour: 'light', color: 'light', motion: 'wind', field: null, '': 'detail' };
const NAMED = [[/colou?r.*(old|dry)|dry/i, 'season'], [/colou?r.*(stem|bark|base)|trunk|stem|stipe/i, 'stem'], [/leaf|frond|blade|tuft/i, 'leaves'], [/flower|petal|bract|bloom/i, 'crown'], [/sway|wind|gust|flutter|damp|stiff/i, 'wind'], [/glow|rim|light|shade|sheen|gloss/i, 'light']];
/** knobs a plant of its type does not have: the engine's choice and the numbers of a carpet are never a plant's */
const NEVER = new Set(['seed', 'engine', 'density', 'grass', 'clumping', 'drift', 'patchiness', 'bareness', 'growTime', 'nearDist', 'midDist', 'standDensity', 'lodMid', 'lodFar', 'fade', 'triBudget', 'woodMin', 'motion']), EVER = new Set(['conifers', 'palms']);
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s), words = (k) => cap(k.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/colou?r/gi, 'colour').toLowerCase());
const option = (v) => (v === 'auto' ? 'Auto' : v === true ? 'On' : v === false ? 'Off' : cap(String(v).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/-/g, ' ')));
function rowOf(k, d, P, label, tier) {
  const base = { key: k, label, desc: d.desc ?? '', tier }, v = P[k] ?? d.default;
  if (d.type === 'color') return { ...base, kind: 'color', value: String(v ?? '#ffffff') };
  if (d.type === 'boolean') return { ...base, kind: 'select', options: [['false', 'Off'], ['true', 'On']], value: String(v === true || v === 'true') };
  if (d.type === 'enum' || d.options) return { ...base, kind: 'select', options: (d.options ?? []).map((o) => [String(o), option(o)]), value: String(v ?? d.options?.[0] ?? '') };
  if (d.type === 'string') return null;
  const min = Number.isFinite(+d.min) ? +d.min : 0, max = Number.isFinite(+d.max) ? +d.max : Math.max(1, +v || 1);
  return { ...base, kind: 'range', min, max, step: d.step ?? (d.type === 'integer' ? 1 : (max - min) / 100), value: Math.min(max, Math.max(min, Number.isFinite(+v) ? +v : min)) };
}
/** seed: the plant's own roll (every seed is another plant of the same kind): its section, always last, always there */
export function plantSections(recipe, params = {}, { knobs = {}, entry = null, seed = 1 } = {}) {
  const T = TABLE[recipe] ?? SMALL, field = TABLE[recipe] != null, by = Object.fromEntries(SECTIONS.map((s) => [s.id, { ...s, rows: [], more: [] }])), skipped = [], text = [], orphans = [], order = Object.keys(T);
  if (recipe === 'botany-flower') by.crown.name = 'Flower';
  for (const [k, d] of Object.entries(knobs)) {
    if (k === 'form' && field && !(recipe === 'botany-flower' ? hasFlowerForm(params.flower) : hasForm(params.species))) { skipped.push(k); continue; }   /* only a species drawn again has an old and a new shape */
    if (d.type === 'curve' || (field && NEVER.has(k)) || k === 'seed' || (EVER.has(entry?.type) && ['autumn', 'blossomAmount', 'blossomColor'].includes(k))) { skipped.push(k); continue; }
    const t = T[k], sid = t?.[0] ?? NAMED.find(([re]) => re.test(k))?.[1] ?? GROUP[String(d.group ?? '').toLowerCase()]; if (!sid || !by[sid]) { orphans.push(k); continue; }
    const essential = t ? !!t[1] : d.tier === 'essential' && !field, row = rowOf(k, d, params, t?.[2] ?? (d.plain && d.plain.length < 26 ? cap(d.plain) : words(k)), essential ? 'essential' : 'more'); if (!row) { text.push(k); continue; } if (k === 'form' && field) row.options = [['first', 'Old shape'], ['second', 'New shape']];
    (essential ? by[sid].rows : by[sid].more).push(row);
  }
  by.variation.rows.push({ key: 'seed', label: 'Another one', desc: 'Every number is another plant of the same kind', tier: 'essential', kind: 'range', min: 1, max: 9999, step: 1, value: Math.min(9999, Math.max(1, Math.round(+seed || 1))) });
  const at = (r) => { const i = order.indexOf(r.key); return i < 0 ? 999 : i; };
  for (const s of Object.values(by)) { s.rows.sort((a, b) => at(a) - at(b)); if (!s.rows.length && s.more.length) s.rows.push(...s.more.splice(0, Math.min(2, s.more.length)).map((r) => ({ ...r, tier: 'essential' }))); }   /* a section always opens on something */
  const sections = SECTIONS.map((s) => by[s.id]).filter((s) => s.rows.length + s.more.length), sum = (f) => sections.reduce((n, s) => n + f(s), 0);
  return { recipe, sections, skipped, counts: { sections: sections.length, rows: sum((s) => s.rows.length + s.more.length), essential: sum((s) => s.rows.length), fine: sum((s) => s.more.length), text: text.length, textKeys: text, skipped: skipped.length, orphans } };
}
