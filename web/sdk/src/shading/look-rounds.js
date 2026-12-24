// look-rounds.js: THE NEW LOOK, ONE KIND AT A TIME. The new surfaces are in the code for every kind; Until then its shader, its mesh, its sliders and its saved variations are the ones the app had before: chosen when the material is built, so a kind that waits compiles nothing of the new look. newLook(kind) -> true | false an unknown kind waits ROUNDS: the switches. Open a round by turning one to true; nothing else has to change Tests that measure the waiting coats open them all:
export const ROUNDS = {
  fluted: true,                       /* fluted anemone: the first round */
  reef: true,                         /* the Reef maker and what it grows: new things, never seen another way */
  disc: false, 'bowl coral': false, tideglass: false,
  'siphon colony': false, 'frilled column': false, 'anemone flower': false, 'petal fungus': false, 'wave spire': false, anemones: false,
  'hybrid trees': false, 'coral bloom': false, 'coral fronds': false, 'coral studio': false, 'filament cup': false,
  villas: false,
  bark: true,                         /* every trunk: the close detail and the rim on bark. The barks at real sizes have their own switch, Environment, Bark, New bark (botany/bark.js) */
};
export const newLook = (kind) => ROUNDS[kind] === true || (globalThis[Symbol.for('lens.lookRounds')] === 'all' && kind in ROUNDS);
/** a schema's rows for a kind: none while it waits, so its playground shows today's sliders and its mesh keys stay as they were */
export const roundRows = (kind, rows) => (newLook(kind) ? rows() : {});
