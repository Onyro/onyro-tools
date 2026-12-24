// @part job: which form of a tree a param set or a carpet id asks for: the first (every tree saved before, byte for byte) or the second (better-trees.js), and which new placements take forms.js: A BETTER FORM IS A NEW VERSION. A tree already in a scene or a saved preset never changes: its params say no form, and no form is the first. New placements write form 'second' (Add, the brush, a jam, a new scene) and new carpets plant the second form's own ids (treeForms in the carpet's params). To switch an old tree: its card, or the playground, Shape: Old shape / New shape. params { species: 'aleppo-pine', form: 'second' } ids in a carpet 'aleppo-pine-f2', 'aleppo-pine-f2-lived', 'aleppo-pine-f2-swept' (lived.js aliases; never listed) Pure, imports nothing. THE LEVEL: a carpet, a painted set and a new scene save how far their plants were redrawn (treeForms), one number. 2: the oaks and pines; 3: the spruce; 4: the plants and flowers below. A species joining later is a higher level, in the order the branches land, so what was saved before keeps the plants it had: never put a species into a level that has shipped
/* their spec is BLOOMS['<id>-f2']) */
export const PLANT_FORMS = { thyme: 'thyme2', 'spiny-burnet': 'burnet2', gorse: 'gorse2', cistus: 'cistus2', 'greek-sage': 'sage2', 'prickly-pear': 'pear2', 'climbing-philodendron': 'philodendron2', cacao: 'cacao2', jacaranda: 'jacaranda2',
  orchid: 'orchid2', 'torch-ginger': 'torchginger2', 'pitcher-plant': 'pitcher2', 'buriti-palm': 'buriti2', 'understory-fan-palm': 'fanpalm2', 'fan-palm': 'washingtonia2', 'slime-mold': 'slimemold2' };
export const FLOWER_FORM_IDS = ['primrose', 'wood-anemone', 'red-campion', 'forget-me-not', 'gentian', 'lumen', 'pearl-bloom', 'topiary-ball', 'topiary-cone', 'topiary-column', 'topiary-tiers', 'teasel', 'spear-thistle', 'rose', 'grass-fountain', 'grass-fountain-autumn', 'grass-moor',
  'grass-moor-autumn', 'grass-switch', 'grass-switch-autumn', 'feather-grass', 'grass-mexican-feather', 'grass-mexican-feather-autumn'];
const FLOWER_SET = new Set(FLOWER_FORM_IDS), IN_A_CARPET = new Set(FLOWER_FORM_IDS.filter((id) => !['gentian', 'lumen', 'pearl-bloom'].includes(id)));   /* those three are redrawn in the meadow engine, which a carpet does not use */
export const FORMS = { oak: 'oak2', 'scots-pine': 'pine2', 'aleppo-pine': 'aleppo', 'field-tree': 'field2', spruce: 'spruce2', ...PLANT_FORMS }, FORM_TAG = '-f2', FORMS_MADE = 4, TREE_FORMS = 2;   /* TREE_FORMS: the level new things are placed at. held at 2, today's, so a new spruce, shrub, jungle plant or flower keeps its shape; */
export const FORM_LEVELS = { spruce: 3 };
const own = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
/** has this species (or its second form's id) a second form? */
export const hasForm = (id) => own(FORMS, id);
export const hasFlowerForm = (id) => FLOWER_SET.has(id);
/** the level a species' second form came with */
export const formLevel = (id) => (own(PLANT_FORMS, id) || FLOWER_SET.has(id) ? 4 : own(FORM_LEVELS, id) ? FORM_LEVELS[id] : 2);
export const isFormId = (id) => { if (typeof id !== 'string' || !id.endsWith(FORM_TAG)) return false; const b = id.slice(0, -FORM_TAG.length); return own(FORMS, b) || FLOWER_SET.has(b); };
/** the id a carpet of that level plants */
export const formId = (id, level = TREE_FORMS) => ((own(FORMS, id) || IN_A_CARPET.has(id)) && level >= formLevel(id) ? id + FORM_TAG : id);
/*
 * the trees every carpet draws in their
 * new shape, one saved before too, each added once its sheet is accepted and it has passed its review and its card run. Chosen when the carpet is drawn: no saved carpet is written. Only a species that is new on this page (leaf-real.js
 * LEAF.has, the one Before switch: the caller passes it), and never in a carpet that says treeForms 0 itself (Old shape chosen on its card)
 */
export const CARPET_NOW = ['spruce', 'oak'];   /* scots-pine and aleppo-pine join when their new crowns read as pines (leaf-real.js TREES_OUT holds the spruce back too) */
export const nowId = (id, P, has) => (has && P?.treeForms !== 0 && CARPET_NOW.includes(id) && has(FORMS[id]) ? id + FORM_TAG : id);
/** a flower's spec in BLOOMS for a param set: its second form's when it says so */
export const flowerKey = (params) => { const f = params?.flower ?? params?.type; return params?.form === 'second' && FLOWER_SET.has(f) ? f + FORM_TAG : f; };
/** [first, second]: where a redrawn flower's own height, bend or leaf colour differs (forms2-test holds them to the specs): a dial still at one shape's own number moves to the other's */
export const FLOWER_OWN = { primrose: [{ height: 0.12, stemBend: 0.1 }, { height: 0.105, stemBend: 0.3 }], 'forget-me-not': [{ height: 0.26, leafColor: '#5a8a42' }, { height: 0.24, leafColor: '#5a8a48' }], 'topiary-ball': [{ height: 0.05 }, { height: 0.07 }], 'topiary-cone': [{ height: 0.05 }, { height: 0.07 }],
  'topiary-column': [{ height: 0.05 }, { height: 0.07 }], 'topiary-tiers': [{ height: 0.05 }, { height: 0.12 }], rose: [{ stemBend: 0.1 }, { stemBend: 0.42 }], 'grass-fountain': [{ height: 0.02 }, { height: 0.8 }], 'grass-fountain-autumn': [{ height: 0.02 }, { height: 0.8 }], 'grass-moor': [{ height: 0.02 }, { height: 1.4 }],
  'grass-moor-autumn': [{ height: 0.02 }, { height: 1.4 }], 'grass-switch': [{ height: 0.02 }, { height: 1.5 }], 'grass-switch-autumn': [{ height: 0.02 }, { height: 1.5 }], 'feather-grass': [{ height: 0.6, stemBend: 0.35, leafColor: '#8a9a60' }, { height: 0.72, stemBend: 0, leafColor: '#7f9258' }],
  'grass-mexican-feather': [{ height: 0.02 }, { height: 0.62 }], 'grass-mexican-feather-autumn': [{ height: 0.02 }, { height: 0.62 }] };
export function moveOwn(params, to = 'second') { const o = FLOWER_OWN[params?.flower]; if (!o) return params; const [from, dest] = to === 'second' ? o : [o[1], o[0]], out = { ...params }; for (const k of Object.keys(from)) if (out[k] == null || out[k] === from[k]) out[k] = dest[k]; return out; }
/** the same for a tree: [what every older save says without anybody choosing it (its first shape has no fruit), the New shape's own]. Moved once, when a plant takes its New shape (newForm), so any colour can be chosen after */
export const TREE_OWN = { 'understory-fan-palm': { fruitColor: ['#e6a030', '#b0281e'] } };
export const treeOwn = (params) => { const o = own(TREE_OWN, params?.species) ? TREE_OWN[params.species] : null; if (!o) return params; const out = { ...params }; for (const [k, [was, is]] of Object.entries(o)) if (out[k] == null || out[k] === was) out[k] = is; return out; };
export const firstId = (id) => (isFormId(id) ? id.slice(0, -FORM_TAG.length) : id);
/** the grove engine's record for a species id or a param set ({ species, form }), or null when our own engine draws it (the first Aleppo pine) */
export function groveNameOf(params, SPECIES) { const sp = typeof params === 'string' ? params : params?.species ?? 'oak', S = SPECIES?.[sp]; return (typeof params === 'object' && params?.form === 'second' && own(FORMS, sp) ? FORMS[sp] : null) ?? S?.grove ?? null; }
export const isHisOwn = (id) => /^(r:)?mine-/.test(String(id ?? ''));
/** a new placement's params with the second form, when its species has one and the params say none (the same object otherwise) */
export const newForm = (params, level = TREE_FORMS) => { if (!params || params.form != null) return params; const tree = own(FORMS, params.species); if (tree ? params.engine === 'ours' || level < formLevel(params.species) : !(FLOWER_SET.has(params.flower) && level >= 4)) return params;
  return tree ? { ...treeOwn(params), form: 'second' } : { ...moveOwn(params), form: 'second' }; };
