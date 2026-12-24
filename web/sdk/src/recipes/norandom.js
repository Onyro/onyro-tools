// norandom.js: THE ONE LIST of the knobs Randomize leaves alone because a change forces a heavy rebuild. Wild moves 60 to 90 knobs in one rebuild; still settable by hand, pins unaffected; Randomize varies shape, colour, proportion and look. One list per family; each schema file calls flagNoRandom(schema, FAMILY) once after it is built.
export const HEAVY = {
  /* trunks x6, tipBall x10.5 (pillow size 0.3), depth x1.6, count x1.2; the rest scale the canopy, the crown cards and the bake */
  coral: ['count', 'depth', 'trunks', 'limbs', 'leaders', 'roots', 'tipSplit', 'bed', 'tipBall', 'crownMode', 'bakeMB', 'pillowCount', 'pillowCells', 'pillowLines', 'clusterLumps', 'clusterDensity', 'clusterVariants', 'clusterFrom', 'twigCount', 'twigTo', 'bakeTarget', 'laceTris'],
  /** the botany tree schema, which the grove engine's trees share (botany/params.js TREE_SCHEMA): branch and twig counts, leaf counts and the near detail */
  tree: ['fullness', 'leafDensity', 'leaflets', 'fineTwigs', 'detail', 'woodMin', 'triBudget', 'leafShare', 'leafCup', 'crownLeaves', 'lodMid', 'lodFar', 'barkDetail'],
  /** anemones (anemone.js, anemone-sweep.js, disc-anemone.js, fluted-anemone.js): lines, tendrils, ribbons, gills, roots; the shortest-path ribs and the fuse pass cost the most */
  anemone: ['meridians', 'ribPaths', 'tendrils', 'fuseRadius', 'fuseProb', 'buds', 'lines', 'microDensity', 'ribbonCount', 'gillCount', 'rootCount', 'flutes', 'feet', 'tentacles', 'rows'],
  /** villas and every building of the style packs (building.js): storeys, window bays, the Library kit's real fittings, towers' tiers, colonnades, glazing grids */
  building: ['floors', 'windowSpacing', 'fittings', 'belfry', 'lights', 'ribs', 'columns', 'cottages', 'terraces', 'glazingCols', 'glazingRows', 'colonnade', 'houses', 'roofChimneys', 'levels', 'courses'],
};
/** mark a family's heavy knobs on a schema (a knob the schema does not have is left out); returns the schema, so it chains */
export function flagNoRandom(schema, family) {
  for (const k of HEAVY[family] ?? family) if (schema?.[k] && typeof schema[k] === 'object') schema[k].norandom = true;
  return schema;
}
