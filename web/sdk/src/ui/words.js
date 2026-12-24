// words.js: THE APP'S ONE TABLE OF WORDS. A label, a tooltip or a toast that names one of these things reads it from here; WORDS.save keep what is here: WORDS.saveNew keep it as another thing: always asks its name. Where it lands is said in the card and the toast, never in the button. WORDS.saveCarpet, saveTown the same two where the page has a Save of its own (the scene's, the cave's): the button says which thing it keeps. WORDS.carpet anything grown over ground or an object, from moss to a jungle: never forest, woods or grove as the name of a tool. A species or a place may still be called what it is ("Woodland sage", a scene named Red forest).
export const WORDS = Object.freeze({
  save: 'Save', saveNew: 'Save as new', saveCarpet: 'Save carpet', saveCarpetNew: 'Save carpet as new', saveTown: 'Save settlement', rename: 'Rename', saving: 'Saving…', checking: 'Checking the name…', saved: 'Saved', notSaved: 'Not saved',
  undo: 'Undo', redo: 'Redo', reset: 'Reset', more: 'More like this',
  carpet: 'Carpet', carpets: 'Carpets', carpetMaker: 'Carpet maker', carpetThis: 'Carpet this object',
  light: 'Light', lights: 'Lights', stage: 'Stage', onItem: 'On this item', picture: 'Picture',
});
/** what a toast says after a save: the name it got, and where it lies */
export const savedWith = (of, name) => `Saved with ${of}: ${name}`;
export const savedNew = (name) => `Saved as new: ${name}`;
