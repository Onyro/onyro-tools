// SMALL DEBRIS: the crumbs of stone and grit that collect where a wall meets the ground, scattered along a line, thick against the foot and thinning out a hand's breadth away; more and bigger with neglect (a let-go wall sheds its stones). Pure JS placement (debrisAlong) and one InstancedMesh of a chipped rock (debrisMesh), drawn with the stone's colours. debrisAlong(line, o) -> Float32Array of instances, 8 floats each: x, y, z, size, yaw, pitch, roll, tone line: [[x, z],...] (plan, metres) o: { half (half the wall's thickness at its foot, m), care (1 kept, 0 let go), density (per metre at care 0.5), seed, ground (x, z) => y } debrisMesh(env, inst, o) -> THREE.InstancedMesh o: { c1, c2 (linear rgb), age }
import { mulberry32 } from '../attrs/noise.js';
const mul32 = (s) => mulberry32(s);

export function debrisAlong(line, o = {}) {
  const rnd = mul32(0x51ed ^ ((o.seed ?? 1) * 2654435761)), half = o.half ?? 0.3, care = o.care ?? 0.6, perM = (o.density ?? 26) * (1.6 - care), ground = o.ground ?? (() => 0), out = [];
  for (let i = 0; i + 1 < line.length; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < 1e-3) continue;
    const tx = (bx - ax) / L, tz = (bz - az) / L, nx = -tz, nz = tx, n = Math.round(L * perM);
    for (let k = 0; k < n; k++) {
      // most against the foot, a few further out; a few bigger stones fallen off a let-go wall
      const s = rnd() * L, side = rnd() < 0.5 ? -1 : 1, away = half + 0.005 + 0.22 * rnd() ** 2.6, fallen = rnd() < 0.06 * (1.2 - care);
      const size = fallen ? 0.06 + 0.1 * rnd() : 0.008 + 0.035 * rnd() ** 2.2, x = ax + tx * s + nx * side * (away + (fallen ? 0.15 * rnd() : 0)), z = az + tz * s + nz * side * (away + (fallen ? 0.15 * rnd() : 0));
      out.push(x, ground(x, z) + size * 0.25, z, size, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.9, (rnd() - 0.5) * 0.9, rnd());
    }
  }
  return new Float32Array(out);
}

/** a chipped rock: an icosahedron with its corners pushed in and out and squashed flat (a crumb of split stone) */
function rockGeometry(THREE) {
  const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, rnd = mul32(77), seen = new Map();
  for (let i = 0; i < p.count; i++) {
    const key = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join(','); if (!seen.has(key)) seen.set(key, 0.72 + 0.4 * rnd());
    const k = seen.get(key); p.setXYZ(i, p.getX(i) * k * 1.25, p.getY(i) * k * 0.55, p.getZ(i) * k);
  }
  g.computeVertexNormals(); return g;
}

export function debrisMesh(env, inst, o = {}) {
  const { THREE, TSL } = env, n = inst.length / 8, g = rockGeometry(THREE), c1 = o.c1 ?? [0.4, 0.38, 0.33], c2 = o.c2 ?? [0.26, 0.25, 0.22];
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.95, metalness: 0 });
  const tone = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); g.setAttribute('dTone', tone);
  mat.colorNode = TSL.mix(TSL.vec3(...c1), TSL.vec3(...c2), TSL.attribute('dTone', 'float')).mul(TSL.float(1).sub(TSL.float(o.age ?? 0.5).mul(0.15)));
  const mesh = new THREE.InstancedMesh(g, mat, n), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), Pv = new THREE.Vector3();
  for (let i = 0; i < n; i++) { const b = i * 8; E.set(inst[b + 5], inst[b + 4], inst[b + 6]); Q.setFromEuler(E); S.setScalar(inst[b + 3]); Pv.set(inst[b], inst[b + 1], inst[b + 2]); M.compose(Pv, Q, S); mesh.setMatrixAt(i, M); tone.array[i] = inst[b + 7]; }
  mesh.instanceMatrix.needsUpdate = true; mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = 'detail-debris';
  return mesh;
}
