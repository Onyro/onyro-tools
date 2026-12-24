// contract.js: the Field contract in one import (field.js, the built-in fields, and the GPU side lives apart in field-tsl.js so this loads without three.js).
// Import field.js only as './field.js' everywhere: a different URL is a second module and a second, empty registry.
export * from './field.js';
export { NOISE_FRACTAL } from './noise-fractal.js';
export { INFLUENCE_SPHERE, INFLUENCE_BOX, INFLUENCE_SHAPES, defineInfluence, isInfluence } from './influence.js';
export { EFFECTOR_SPHERE, EFFECTOR_BOX, EFFECTOR_RING, EFFECTOR_CHANNELS, defineEffector, isEffector, effectorRef, effectorStack, combineChannelJS } from './effectors.js';
export { NOISE_GRADIENT, NOISE_CURL, NOISE_VORONOI } from './noise-gradient.js';
