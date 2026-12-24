// Three.js layers the city uses: what the sun's shadow cameras draw (buildings, props, plants) and what the AO depth pre-pass draws (everything solid). the shadow layer must not be either, or the overlay pass draws every building and prop a second time each frame.
export const LAYER_SHADOW = 3, LAYER_AO = 2;
