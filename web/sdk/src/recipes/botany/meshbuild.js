// Vertex accumulation for the botany meshes. Two layouts share the attribute names so one vertex program (wind, colliders, season) serves bark, leaves, petals and stems:
//   position   vec3   tree-local position of the vertex (a card corner already placed, a ring vertex on a branch)
//   normal     vec3   shading normal (for crowns: the card normal bent toward the outside of the crown, so a crown reads as one soft volume)
//   aUV        vec4   cards: u (-1..1 across), v (0..1 along), code, phase.   bark: tangent xyz, bark kind
//   aWind      vec4   sway weight (height^1.7, the whole tree bending), flutter amplitude (m), ao, autumn code (-1 evergreen, 0 yellow ... 1 red)
//   aHinge     vec4   cards only: hinge xyz (the leaf's petiole; the card scales toward it in the seasons), a hash + flags
//   aCol       vec4   unorm8: sRGB colour tint, branch flexibility (0 stiff wood .. 1 twig)
// code = family + 8 * category + 32 * shape id (shapes.js).
export class MeshBuilder {
  constructor(hinge = true) { this.hinge = hinge; this.p = []; this.n = []; this.uv = []; this.w = []; this.h = []; this.c = []; this.i = []; this.nv = 0; }
  v(px, py, pz, nx, ny, nz, u, v, code, phase, sway, flutter, ao, aut, hx, hy, hz, hk, r, g, b, amp) {
    this.p.push(px, py, pz); this.n.push(nx, ny, nz); this.uv.push(u, v, code, phase); this.w.push(sway, flutter, ao, aut);
    if (this.hinge) this.h.push(hx, hy, hz, hk);
    this.c.push(Math.round(Math.min(Math.max(r, 0), 1) * 255), Math.round(Math.min(Math.max(g, 0), 1) * 255), Math.round(Math.min(Math.max(b, 0), 1) * 255), Math.round(Math.min(Math.max(amp, 0), 1) * 255));
    return this.nv++;
  }
  tri(a, b, c) { this.i.push(a, b, c); }
  get tris() { return this.i.length / 3; }
  finish() {
    const big = this.nv > 65000;
    return { count: this.nv, tris: this.i.length / 3, position: new Float32Array(this.p), normal: new Float32Array(this.n), aUV: new Float32Array(this.uv), aWind: new Float32Array(this.w), aHinge: this.hinge ? new Float32Array(this.h) : null, aCol: new Uint8Array(this.c), index: big ? new Uint32Array(this.i) : new Uint16Array(this.i) };
  }
}
