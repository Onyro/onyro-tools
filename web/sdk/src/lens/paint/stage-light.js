// @part job: the playground's studio light rig as one shared module: The values are the playground's (sdk/src/recipes/coral/play-host.js viewingLight, mode 'studio'), which now reads them from here: one rig, never two. RIG the studio's colours, intensities and its three directions (x along the camera's heading, y to its right, z up; see aimDir) stageLights(THREE) -> { hemi, key, fill, rim, all } made ONCE per page (the stage's materials compile with them), no shadows, added to a stage scene with scene.add(...all,...targets) aimStageLights(THREE, lights, camera, centre) the key above, in front, to the left of the camera's heading, the fill low on the right, the rim behind and above (the playground's follow())
export const RIG = {
  sky: '#e9e4dc', ground: '#3b3632', key: '#fff1e2', fill: '#a8bde4', rim: '#fff0e0',
  hemi: 0.5, fillI: 0.8, keyI: 3.0, rimI: 2.6,
  dirs: { key: [-0.55, -0.6, 0.85], fill: [-0.6, 0.8, 0.22], rim: [0.85, 0.25, 0.55] },
};
export function stageLights(THREE) {
  const hemi = new THREE.HemisphereLight(new THREE.Color(RIG.sky), new THREE.Color(RIG.ground), RIG.hemi), key = new THREE.DirectionalLight(new THREE.Color(RIG.key), RIG.keyI), fill = new THREE.DirectionalLight(new THREE.Color(RIG.fill), RIG.fillI), rim = new THREE.DirectionalLight(new THREE.Color(RIG.rim), RIG.rimI);
  for (const L of [key, fill, rim]) L.castShadow = false;
  return { hemi, key, fill, rim, all: [hemi, key, fill, rim, key.target, fill.target, rim.target] };
}
/** round 12j: THE RIG IS CAMERA-RELATIVE. The studio's world-referenced directions (RIG.dirs: x along the heading, y to its right, z up) are read in the camera space of the playground's DEFAULT view (elevation DEFAULT_ELEV, a little below the middle, frame-pose.js), and every capture camera lights its view from the same angles relative to ITSELF: its own forward, right and up, not the heading flattened on the ground (a top or bottom view no longer keeps one default heading). For a level camera this is the old rig tilted by the default elevation.
 *  rigDirOf(v, F, R, U) -> the world direction (arrays) of a rig vector v for a camera with forward F, right R, up U (R = F x U) */
export const DEFAULT_ELEV = -0.1;
export function rigDirOf(v, F, R, U, e = DEFAULT_ELEV) { const kF = v[0] * Math.cos(e) - v[2] * Math.sin(e), kU = v[0] * Math.sin(e) + v[2] * Math.cos(e), kR = v[1], o = [0, 1, 2].map((i) => kF * F[i] + kR * R[i] + kU * U[i]), n = Math.hypot(...o) || 1; return o.map((x) => x / n); }
/** round 12k: THE CAPTURE KEY IS A HEADLIGHT (the studio turntable version of the playground light): HEAD_DEG off the camera axis, a little above and to the left, so every face the camera sees has N.L > 0 (a face tilted t below the axis: cos(25) cos t - sin(25) (0.5 sin t), lit up to about 75 degrees below the axis; a face steeper than that is not). The fill and the rim stay camera-relative (rigDirOf).
 *  headDirOf(F, R, U) -> the world direction (toward the light) of the headlight for a camera with forward F, right R, up U */
/** round 12m (F1 rerun j3fjpm3: a803dc's litHi stayed 7, 20, 216, 6 with the headlight, so the light was never the cause): THE STAGE LIGHTS A SURFACE ON THE SIDE THE CAMERA SEES. A double-sided or back-sided stage material gets a normal turned toward the eye, whatever its winding or its stored normal says, so a thin single surface seen from its back (or a model whose normals point inward) is lit like its front, as a turntable shows it.
 *  The eye is three's positionViewDirection (the stage cameras are ORTHOGRAPHIC: it is (0, 0, 1) there, not the perspective ray to the point, which would turn the rim of a sphere dark).
 *  viewerFacingNormal(THREE, TSL) -> a node (view space, unit): the geometry's normal, negated when it points away from the eye. three-compat (r178+) multiplies a custom normalNode by faceDirection on a side that is not FrontSide; when it is installed this node carries one more faceDirection so the product is this normal as it is (faceDirection is +1 or -1). */
export function viewerFacingNormal(THREE, TSL) {
  const n = TSL.normalize(TSL.normalViewGeometry), eye = TSL.positionViewDirection, f = TSL.select(TSL.dot(n, eye).lessThan(0), n.negate(), n);
  return THREE?.NodeMaterial?.prototype?.[Symbol.for('lens.threeCompat')] ? f.mul(TSL.faceDirection) : f;
}
export const HEAD_DEG = 25, HEAD_UP = 0.5;
export function headDirOf(F, R, U, deg = HEAD_DEG, up = HEAD_UP) { const a = deg * Math.PI / 180, side = -Math.sqrt(1 - up * up), o = [0, 1, 2].map((i) => -Math.cos(a) * F[i] + Math.sin(a) * (up * U[i] + side * R[i])), n = Math.hypot(...o) || 1; return o.map((x) => x / n); }
export function aimStageLights(THREE, lights, camera, centre) {
  const F = new THREE.Vector3(), U = new THREE.Vector3(), R = new THREE.Vector3(), c = new THREE.Vector3(...centre); camera.updateMatrixWorld?.(true); camera.getWorldDirection(F); U.set(camera.matrixWorld.elements[4], camera.matrixWorld.elements[5], camera.matrixWorld.elements[6]).normalize(); R.crossVectors(F, U).normalize(); U.crossVectors(R, F).normalize();
  for (const [L, v] of [[lights.key, null], [lights.fill, RIG.dirs.fill], [lights.rim, RIG.dirs.rim]]) { const d = v ? rigDirOf(v, F.toArray(), R.toArray(), U.toArray()) : headDirOf(F.toArray(), R.toArray(), U.toArray()); L.position.copy(c).addScaledVector(new THREE.Vector3(...d), 20); L.target.position.copy(c); L.target.updateMatrixWorld(); }
}
