/*
 * planet.js: THE planet radius, one number every piece reads.
 * 6360 km is the Hillaire sky's ground (EARTH.bottom, in km) and the cumulus clouds' curve (R_EARTH, in m); both were written out by hand, now both read this.
 * No value moved. The "Planet size" knob (skyPlanet) scales the SKY's planet only, as before; the curve of the land (world/curve.js, later) reads PLANET_R_M.
 */
export const PLANET_R_KM = 6360;
export const PLANET_R_M = PLANET_R_KM * 1000;
