// MOSS CUSHIONS. The carpet's own moss is the grass tuft grown short on a low carpet (bloom-members.js mossMembers); in a mixed carpet every member shares the carpet's row height, so a short tuft cannot sit among the pearl grass. Not a new engine: mossCushion(THREE, o) -> BufferGeometry o: { r 0.11 m (across), h 0.05 m, lumps 7, seed }: a low lumpy dome of a few fused mounds, darker in the folds and at the foot, a fine stipple mossMember(CM, o) -> a carpet member o: { id, r, h, lumps, seed, fit } Library: the carpet engine's mesh member).

const rng = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };

export function mossCushion(THREE, o = {}) {
  const R = rng(((o.seed ?? 5) * 7919) % 2147483646 + 1), r = o.r ?? 0.11, h = o.h ?? 0.05, n = o.lumps ?? 7;
  const lumps = Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2 + R() * 0.8, d = i === 0 ? 0 : r * (0.35 + R() * 0.45); return [Math.cos(a) * d, Math.sin(a) * d, r * (0.38 + R() * 0.3), h * (0.6 + R() * 0.4)]; });
  const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position, v = new THREE.Vector3(), col = [], c = new THREE.Color(), lo = new THREE.Color('#5f6f5c'), hi = new THREE.Color('#d9e4d4');
  // the cushion: the sphere's upper half pressed onto the union of the mounds (the highest mound over each point), the lower half flattened to the ground
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const up = Math.max(0, v.y), x = v.x * r * 1.05, z = v.z * r * 1.05;
    let top = 0; for (const [lx, lz, lr, lh] of lumps) { const d2 = ((x - lx) ** 2 + (z - lz) ** 2) / (lr * lr); if (d2 < 1) top = Math.max(top, lh * Math.sqrt(1 - d2)); }
    const st = 0.5 + 0.5 * Math.sin(x * 210 + Math.sin(z * 170) * 2) * Math.sin(z * 190 + x * 60), y = v.y > 0 ? top * Math.min(1, up * 3) * (0.94 + 0.06 * st) : v.y * 0.004;
    p.setXYZ(i, x, y, z);
    const fold = top > 1e-4 ? Math.min(1, y / (h * 0.9)) : 0; c.copy(lo).lerp(hi, Math.pow(fold, 0.8) * (0.85 + 0.15 * st)); col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); g.userData.avgLum = 0.45;
  return g;
}

/** the moss as a carpet member: palette-coloured (the grass sets as its ramps), still, a slow breathe */
export function mossMember(CM, o = {}) {
  return CM.meshMember((THREE) => mossCushion(THREE, o), {
    id: o.id ?? 'moss', role: 'grass', colourRole: 'grass', size: o.h ?? 0.05, fit: o.fit ?? o.h ?? 0.05, spread: o.spread ?? 0.14, height: o.h ?? 0.05, sway: 0, flutter: 0, breathe: o.breathe ?? 0.15,
    roughness: 0.9, contrast: o.contrast ?? 0.55, heightRamp: 0.6, massSz: o.massSz ?? 4, avg: [0.36, 0.42, 0.36], avgLum: 0.42,
  });
}
