// JOINT PLANTS: where a plant can root in a stone wall is where the stone tile has a gap, so the spots are found in the same tile the wall's material draws (stones.js), at the same place on the face (the material's uv: metres along the face and up it, its scale and seed offset), never on a stone's face. More with neglect and damp, thick in the bottom courses and thinning up the wall. The plants are the Library's own: wall polypody and hart's-tongue (gaps/fern.js; hart's-tongue only in the damp bottom courses) and the joint tuft of grass (gaps/tuft.js). This module is separate from index.js so a wall that wants no plants does not load botany. jointSpots(line, o) -> [{ x, y, z, yaw, scale, kind, side }] in the line's frame line: [[x, z],...] (plan, metres, the wall's centre line, as createFurniture's o.line) o: { kind ('drystone'), scale (the material's tile scale, fromMasonry's), seed (the material's seed: its uv offset), half (y) => half the wall's thickness at height y, top (the wall's top), care (1 kept, 0 let go), wet, perM (spots a metre at care 0.5, wet 0.3; default 1.6), low (the band the plants keep to, m above the foot; 0.75), plantSeed, sides ([1, -1]) } footSpots(line, o) -> the WALL-FOOT STRIP: the green strip where a wall meets the field or the lane, rank grass, nettles, ferns and red campion in runs and drifts, drawn by jointPlants too: jointPlants(env, [...jointSpots(..),...footSpots(..)]). o: { half, care, wet, exposure, mix, width, perM, seed, sides, ground } footMixOf(words) -> the strip's mix from a photo's or a detail's words ("nettles at the foot", "ferns", "campion", "rank grass"): { grass, nettle, fern, campion } multipliers jointPlants(env, spots, o) ->{ group, count, tris, update(camera, now), dispose() } env { THREE, TSL, wind?, botany? } o: { params: { polypody, hartstongue, tuft, rank, nettle... } overrides, seed }
import { revOf } from '../speed/depth-mode.js';
import { stoneTile, STONE_KINDS } from './stones.js';
import fern from '../recipes/gaps/fern.js';
import tuft from '../recipes/gaps/tuft.js';
import { createWind } from '../recipes/core.js';
import { createBotany } from '../recipes/botany/index.js';
import { BLOOMS } from '../recipes/botany/blooms.js';
import { definePetal } from '../recipes/botany/petals.js';
import { mulberry32 } from '../attrs/noise.js';

// ROWS FOR THE SHARED BOTANY TABLES. Nettle (Urtica dioica): clumps of upright stems, opposite pairs of toothed heart-shaped leaves shrinking up the stem, green tassel spikes at the top; Red campion (Silene dioica): loose branched stems 40 to 80 cm, opposite leaves, five deeply cleft pink petals in a dark red calyx; hedgerow and wall-foot, late spring to autumn.
definePetal('campion', { w: 0.6, peak: 0.66, b1: 0.62, b2: 0.3, notch: 0.3, veinN: 10, veinStr: 0.16, vein: '#a8285a', throat: '#f6dce6', throatSize: 0.16, crinkle: 0.04, trans: 0.9, sheen: 0.2, rough: 0.5, rIn: 0.8, nPet: 5 });
BLOOMS.nettle ??= { label: 'Common nettle', group: 'spike', tags: ['nettle', 'nettles', 'stinging nettle', 'urtica', 'wall foot', 'hedgerow', 'verge', 'weed', 'green'], note: 'Clumps of upright stems with opposite toothed heart-shaped leaves and green tassels, at a wall foot or a hedge bottom.',
  height: 0.78, stemR: 0.0032, bend: 0.08, sway: 0.5, stem: '#4b6630', stemBase: '#5a4a34', plant: { stalks: [4, 7], clump: 0.08, spread: 0.06 },
  head: { type: 'spike', color: '#71804a', calyx: '#5c6c3c', size: 0.0034, whorls: 8, per: 4, from: 0.6 },
  leaves: { shape: 'fl-heart', color: '#3a5f26', n: 7, size: 0.09, arr: 'opp', from: 0.1, to: 0.9, arch: 0.5 } };
BLOOMS['red-campion'] ??= { label: 'Red campion', group: 'cup', tags: ['campion', 'red campion', 'silene', 'pink', 'magenta', 'hedgerow', 'wall foot', 'verge', 'wildflower'], note: 'Loose branched stems of pink five-petalled flowers with deeply cleft petals in dark red calyces.',
  height: 0.6, stemR: 0.0018, bend: 0.22, sway: 1.0, stem: '#5c773c', stemBase: '#6a3a3a', plant: { stalks: [2, 4], branch: 2, buds: [1, 3], clump: 0.05 },
  head: { type: 'cup', color: '#cf3f7a', size: 0.024, whorls: [{ n: 5, petal: 'campion', len: 0.5, open: 1.1, cup: 0.25, curl: 0.12, rot: 0 }], centre: { type: 'boss', boss: '#f0d2de', stamens: 10, filament: '#f2c4d4', anther: '#faf0f4' }, sepals: { n: 5, color: '#6a2c34' } },
  leaves: { shape: 'fl-ovate', color: '#47703a', n: 4, size: 0.075, arr: 'opp', from: 0.1, to: 0.6, arch: 0.4 } };

/** the botany flower field as a joint-plant recipe (the same create(env, { params, placements, seed }) as the fern and the tuft): params is the species row's name */
const flowerRecipe = {
  preset: (name) => name,
  create(env, o) {
    const B = env.botany ??= createBotany(env, { tier: o.tier ?? 'desktop' }), fresh = !B._footPetals; B._footPetals = true; if (fresh) B.materials?.refreshPetals?.();
    const f = B.flowers.field(o.placements.map((p, i) => ({ type: o.params, x: p.x, y: p.y, z: p.z, scale: p.scale, yaw: p.yaw, seed: (o.seed ?? 1) * 131 + i })), { near: 5.5, far: 34, wilt: 0.05, noRegister: true });
    let t0 = null;
    return { group: f.group, tris: o.placements.length * (o.params === 'nettle' ? 1400 : 900),
      update(camera, now) { if (B._gapT !== now) { const dt = B._gapT == null ? 0 : Math.min(Math.max(now - B._gapT, 0), 0.1); B._gapT = now; B.update(camera, dt); } const dt = t0 == null ? 0.2 : now - t0; t0 = now; f.update(camera, dt); },
      dispose() { f.dispose(); } };
  },
};

const mul32 = (s) => mulberry32(s);
const fract = (x) => x - Math.floor(x);

/*
 * the joint plants: share: the weight among the kinds a joint's height allows; band: the share of `low` a kind keeps to
 * (hart's-tongue wants the damp bottom courses); params: overrides on the preset (a joint fern leans out of the wall a little more)
 */
const RECIPES = { fern, tuft, flower: flowerRecipe };
export const JOINT_PLANTS = {
  polypody:    { label: 'Wall polypody', recipe: 'fern', preset: 'wall-polypody', share: 0.34, scale: [0.7, 1.1], band: [0, 1], params: { tilt: 46 } },
  hartstongue: { label: "Hart's-tongue", recipe: 'fern', preset: 'harts-tongue', share: 0.2, scale: [0.65, 1.0], band: [0, 0.4], params: {} },
  tuft:        { label: 'Joint tuft', recipe: 'tuft', preset: 'joint-tuft', share: 0.46, scale: [0.9, 1.45], band: [0, 1], params: {} },
  // never chosen for a joint (its band is empty), only placed by footSpots
  foot:        { label: 'Wall-foot clump', recipe: 'tuft', preset: 'wall-foot', share: 0, scale: [0.6, 1.15], band: [-1, -1], params: {}, far: 18 },
  // Variations of the Library's members by knobs: rank grass is the wall-foot tuft taller and laxer (cocksfoot, false oat), the foot fern is bracken at a male fern's size, nettle and red campion are rows of the botany flower. far: the cell's draw distance (m); the big members carry the strip down the lane, the fine ones stop sooner
  rank:        { label: 'Rank grass', recipe: 'tuft', preset: 'wall-foot', share: 0, scale: [0.75, 1.25], band: [-1, -1], far: 42,
                 params: { blades: 40, height: 0.34, width: 0.006, spread: 0.07, tilt: 28, tiltSpread: 22, droop: 1.4, dry: 0.2, colorBlade: '#5f8f34', colorTip: '#a6c25e', colorDry: '#a89660' } },
  nettle:      { label: 'Nettle', recipe: 'flower', preset: 'nettle', share: 0, scale: [0.7, 1.2], band: [-1, -1], far: 40, params: {} },
  campion:     { label: 'Red campion', recipe: 'flower', preset: 'red-campion', share: 0, scale: [0.8, 1.15], band: [-1, -1], far: 30, params: {} },
  footfern:    { label: 'Foot fern', recipe: 'fern', preset: 'bracken', share: 0, scale: [0.75, 1.15], band: [-1, -1], far: 30,
                 params: { fronds: 8, length: 0.55, width: 0.13, stipe: 0.22, tilt: 42, tiltSpread: 22, droop: 0.95, colorLeaf: '#466f2a', colorLeaf2: '#6f9a40', colorOld: '#7a5a30', sway: 0.6 } },
};

/*
 * THE WALL-FOOT STRIP's members and their base weights, each moved by the attributes: rank grass with exposure, nettles with neglect and damp (and in patches), ferns with damp and
 * shelter, campion with neglect; the short coarse clump fills the strip's outer edge. o.mix multiplies them ({ grass, nettle, fern, campion }: footMixOf(words) or a fit).
 */
export const FOOT_STRIP = {
  rank:     { w: (a) => 0.46 * (0.6 + 0.6 * a.exposure), mix: 'grass' },
  foot:     { w: () => 0.2, mix: 'grass', outer: true },
  nettle:   { w: (a) => 0.22 * (1.25 - a.care) * (0.5 + a.wet), mix: 'nettle', patch: 0.45 },
  footfern: { w: (a) => 0.12 * (0.35 + 1.4 * a.wet) * (1.25 - a.exposure), mix: 'fern', patch: 0.3 },
  campion:  { w: (a) => 0.11 * (1.15 - a.care), mix: 'campion', patch: 0.15 },
};
/** the strip's mix from words (a photo's region, a detail the enhancer heard, the scene's words): a member named is doubled, "no nettles" drops it; grass alone thins the rest */
export function footMixOf(words = '') {
  const w = String(words).toLowerCase(), out = { grass: 1, nettle: 1, fern: 1, campion: 1 }, say = (re) => re.test(w), no = (re) => new RegExp('\\b(no|without|not)\\s+(\\w+\\s+)?' + re.source).test(w);
  if (say(/\bnettles?\b/)) out.nettle = no(/nettles?/) ? 0 : 2.2;
  if (say(/\b(ferns?|bracken)\b/)) out.fern = no(/ferns?/) ? 0 : 2.2;
  if (say(/\b(campions?|wild ?flowers?|pink flowers?|flowers)\b/)) out.campion = no(/(campions?|flowers?)/) ? 0 : 2.4;
  if (say(/\b(rank|long|tall|coarse|lush) grass\b|\bgrass(es)?\b/)) out.grass = 1.4;
  if (say(/\b(mown|grazed|short|tidy|kept)\b/)) { out.grass *= 0.8; out.nettle *= 0.3; out.campion *= 0.4; out.fern *= 0.5; }
  return out;
}

/*
 * THE WALL-FOOT STRIP along both feet. line as jointSpots; o: { half (y) => half the thickness at y, care (1 kept: a narrow short strip; 0 let go:
 * wide and rank), wet, exposure, mix (FOOT_STRIP multipliers, footMixOf), width,
 * perM (plants a metre a side at care 0.5; default 9), seed, sides ([1, -1]), ground (x, z) => y } -> spots (kinds rank, foot, nettle, footfern, campion)
 * Thick against the wall and thinning out to the strip's edge; in runs (a slow noise along the wall); nettles, ferns and campion in drifts of their own (a member's patch noise).
 */
export function footSpots(line, o = {}) {
  const seed = o.seed ?? 1, rnd = mul32(0x7f4a ^ (seed * 2246822519)), half = o.half ?? (() => 0.3), care = o.care ?? 0.5, wet = o.wet ?? 0.3, exposure = o.exposure ?? 0.6, A = { care, wet, exposure };
  const width = (o.width ?? 0.45) * (0.55 + 0.9 * (1 - care)) * (0.85 + 0.3 * wet), perM = (o.perM ?? 9) * (1.4 - 0.8 * care) * (0.75 + 0.5 * wet), sides = o.sides ?? [1, -1], ground = o.ground ?? null, out = [];
  const mix = o.mix ?? {}, W = Object.entries(FOOT_STRIP).map(([id, m]) => [id, m, Math.max(0, m.w(A) * (mix[m.mix] ?? 1))]), sum = W.reduce((a, [, , w]) => a + w, 0) || 1;
  const pick = (r, s, sg, k, outer) => {
    // a member with a patch noise only grows inside its drifts (a slow sine product along the wall, its own phase); the rest share the remainder
    let x = r * sum;
    for (const [id, m, w] of W) {
      const drift = m.patch ? 0.5 + 0.5 * Math.sin(s * (0.9 + m.patch) + id.length * 2.3 + k + sg * 1.1 + seed) * Math.sin(s * 0.37 + id.length) : 1, ww = w * (m.patch ? Math.max(0, drift * 2 - 0.5) : 1) * (m.outer ? 0.4 + 1.2 * outer : 1);
      x -= ww; if (x <= 0) return id;
    }
    return 'rank';
  };
  for (let k = 0; k + 1 < line.length; k++) {
    const [ax, az] = line[k], [bx, bz] = line[k + 1], L = Math.hypot(bx - ax, bz - az); if (L < 0.05) continue;
    const tx = (bx - ax) / L, tz = (bz - az) / L;
    for (const sg of sides) {
      const nx = -tz * sg, nz = tx * sg, n = Math.round(L * perM * (0.75 + 0.5 * rnd()));
      for (let c = 0; c < n; c++) {
        // in runs: a slow noise along the wall thins the strip for a stretch (a gateway's trodden foot, a dry stretch), then it closes up again
        const s = rnd() * L, run = 0.5 + 0.5 * Math.sin(s * 1.3 + k * 1.7 + sg + seed) * Math.sin(s * 0.53 + 2.3 * sg); if (rnd() > 0.45 + 0.55 * run) continue;
        const u = rnd() ** 1.7, kind = pick(rnd(), s, sg, k, u), J = JOINT_PLANTS[kind], off = half(0.02) + 0.02 + width * u, x = ax + tx * s + nx * off, z = az + tz * s + nz * off;
        // the plants against the wall are the tallest (the strip's shoulder), lower toward its edge
        const sc = (J.scale[0] + (J.scale[1] - J.scale[0]) * rnd()) * (1.08 - 0.3 * u) * (0.8 + 0.4 * (1 - care));
        out.push({ x, y: ground ? ground(x, z) : 0, z, yaw: rnd() * Math.PI * 2, scale: sc, kind, side: sg });
      }
    }
  }
  return out;
}
/** a kind for a joint at height share f of the plants' band (0 the foot, 1 its top) */
function kindAt(f, r) {
  const ok = Object.entries(JOINT_PLANTS).filter(([, J]) => f >= J.band[0] && f <= J.band[1]), sum = ok.reduce((a, [, J]) => a + J.share, 0);
  let x = r * sum; for (const [id, J] of ok) { x -= J.share; if (x <= 0) return id; } return ok[ok.length - 1][0];
}

export function jointSpots(line, o = {}) {
  const kind = STONE_KINDS[o.kind] ? o.kind : 'drystone', T = stoneTile(kind, { seed: o.tileSeed ?? 1 }), sc = o.scale ?? 1, seed = o.seed ?? 1, rnd = mul32(0x3a5f ^ ((o.plantSeed ?? seed) * 2654435761));
  const offU = (((seed * 0.6180339) % 1) * 37) / T.tileW, offV = (((seed * 0.381966) % 1) * 11) / T.tileH, half = o.half ?? (() => 0.3), low = o.low ?? 0.75, care = o.care ?? 0.5, wet = o.wet ?? 0.3;
  const perM = (o.perM ?? 2.4) * (1.5 - care) * (0.6 + wet * 1.3), sides = o.sides ?? [1, -1], out = [];
  // the tile at a place on a face: the gap's depth there (0 a stone's face or shallow, up to 1 the back of the deepest gap)
  const gapAt = (u, v) => { const i = Math.floor(fract(u) * T.w) % T.w, j = Math.floor(fract(v) * T.h) % T.h, at = (j * T.w + i) * 4; return T.t1[at + 1] > 100 ? 0 : 1 - T.t1[at] / 255; };
  for (let k = 0; k + 1 < line.length; k++) {
    const [ax, az] = line[k], [bx, bz] = line[k + 1], L = Math.hypot(bx - ax, bz - az); if (L < 0.05) continue;
    const tx = (bx - ax) / L, tz = (bz - az) / L;
    for (const sg of sides) {
      // the face's outward normal and the material's along-face direction (relief.js frameOf: fd = normalize(-n.z, n.x))
      const nx = -tz * sg, nz = tx * sg, fdx = -nz, fdz = nx, n = Math.round(L * perM * (0.7 + 0.6 * rnd()));
      for (let c = 0; c < n; c++) {
        // a height: most in the bottom courses, a few up to `low`
        const s0 = 0.05 + rnd() * (L - 0.1), y0 = 0.04 + low * rnd() ** 1.8;
        let best = 0.25, bs = s0, by = y0;
        for (let dy = -0.045; dy <= 0.045; dy += 0.009) for (let ds = -0.06; ds <= 0.06; ds += 0.012) {
          const s = s0 + ds, y = y0 + dy; if (y < 0.02 || s < 0.02 || s > L - 0.02) continue;
          const h = half(y), px = ax + tx * s + nx * h, pz = az + tz * s + nz * h, u = (px * fdx + pz * fdz) / (T.tileW * sc) + offU, v = y / (T.tileH * sc) + offV, g = gapAt(u, v);
          if (g > best) { best = g; bs = s; by = y; }
        }
        if (best <= 0.25) continue;
        const h = half(by) - 0.012, kindId = kindAt(Math.min(1, by / Math.max(low, 0.1)), rnd()), J = JOINT_PLANTS[kindId];
        out.push({ x: ax + tx * bs + nx * h, y: by - 0.01, z: az + tz * bs + nz * h, yaw: rnd() * Math.PI * 2, scale: J.scale[0] + (J.scale[1] - J.scale[0]) * rnd() * (1.1 - 0.4 * by / Math.max(low, 0.1)), kind: kindId, side: sg });
      }
    }
  }
  return out;
}

/*
 * THE SWARD: a ragged patch of short turf under each wall-foot plant, flat on the ground (its y), 0.3 to 0.5 m across, so the strip closes into one green band; 12 triangles a patch,
 * alpha-tested (no transparency: no sorting, no compileAsync trap). dark green under the wall, lighter and straw-flecked
 * at the edge). One shared material. o: { seed, dark, mid, light, straw (linear rgb) } -> { group, tris, update(), dispose() }
 */
const SWARD = new Map();
/* the sward's draw distances (m): it fades from SWARD_FADE and is gone at SWARD_FAR, under the tallest strip member's (rank grass 42), so the strip costs nothing past it */
export const SWARD_FADE = 24, SWARD_FAR = 36;
function swardMaterial(env, o = {}) {
  const { THREE, TSL } = env, key = JSON.stringify([o.dark, o.mid, o.light, o.straw]); if (SWARD.has(key)) return SWARD.get(key);
  const { float, vec2, vec3, mix, smoothstep, length, uv, positionWorld, cameraPosition, distance, fract, sin, dot, floor } = TSL, c3 = (a, d) => vec3(...(a ?? d));
  const h = (p) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453)), vn = (p) => { const i = floor(p), f = fract(p), w = f.mul(f).mul(f.mul(-2).add(3)); return mix(mix(h(i), h(i.add(vec2(1, 0))), w.x), mix(h(i.add(vec2(0, 1))), h(i.add(vec2(1, 1))), w.x), w.y); };
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.95, metalness: 0, side: THREE.DoubleSide }); m.alphaTest = 0.5; m.name = 'detail-sward';
  const q = positionWorld.xz, r = length(uv().sub(0.5)).mul(2), rag = vn(q.mul(9)).mul(0.35).add(vn(q.mul(31)).mul(0.2));
  // the patch shrinks to nothing between SWARD_FADE and SWARD_FAR from the eye (per fragment: no pop, no cell edge), before its cell stops drawing
  const fade = smoothstep(float(SWARD_FADE), float(SWARD_FAR), distance(cameraPosition, positionWorld));
  m.opacityNode = smoothstep(float(1.05), float(0.6), r.add(rag.sub(0.27)).add(fade.mul(1.4)));
  const t = vn(q.mul(2.3)).mul(0.6).add(vn(q.mul(13)).mul(0.4)), blades = vn(q.mul(vec2(140, 60))).mul(0.25).add(0.85);
  const col = mix(mix(c3(o.dark, [0.055, 0.1, 0.022]), c3(o.mid, [0.12, 0.2, 0.045]), smoothstep(0.25, 0.65, t)), c3(o.light, [0.2, 0.29, 0.075]), smoothstep(0.7, 0.95, t).mul(0.6));
  m.colorNode = mix(col, c3(o.straw, [0.3, 0.25, 0.12]), smoothstep(0.82, 0.95, vn(q.mul(6).add(4.1))).mul(0.5)).mul(blades);
  m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2;
  SWARD.set(key, m); return m;
}
function swardField(env, spots, o = {}) {
  const { THREE } = env, rnd = mul32(0x5a1d ^ ((o.seed ?? 1) * 2654435761)), geo = new THREE.CircleGeometry(0.5, 12).rotateX(-Math.PI / 2), mesh = new THREE.InstancedMesh(geo, swardMaterial(env, o), spots.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), V = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  spots.forEach((s, i) => { const d = 0.4 + 0.25 * rnd() * (s.kind === 'foot' ? 0.6 : 1); Q.setFromAxisAngle(Y, rnd() * 6.28); S.set(d * (0.8 + 0.4 * rnd()), 1, d); V.set(s.x, s.y + 0.012, s.z); M.compose(V, Q, S); mesh.setMatrixAt(i, M); });
  mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere(); mesh.frustumCulled = true; mesh.receiveShadow = true; mesh.name = 'detail-sward';
  const group = new THREE.Group(); group.add(mesh);
  return { group, tris: spots.length * 12, update() {}, dispose() { geo.dispose(); mesh.dispose?.(); group.removeFromParent(); } };
}

/** o.cell (m, default 6): the plants are grouped in square cells so a cell further than o.far (m, default 16: a 15 cm fern is a few pixels there) stops drawing (it simply goes, too small to see go) */
export function jointPlants(env, spots, o = {}) {
  const { THREE, TSL } = env; env.wind ??= createWind(THREE, TSL);
  const group = new THREE.Group(), fields = [], cell = o.cell ?? 6, far = o.far ?? 16, cells = new Map(), P = new THREE.Vector3(), C = new THREE.Vector3(), FR = new THREE.Frustum(), PV = new THREE.Matrix4(), VI = new THREE.Matrix4(), SP = new THREE.Sphere();
  // a field's bounding radius: its farthest spot from the cell's centre plus the plants' own reach (pad: height and sway)
  const radiusOf = (c, list, pad) => Math.sqrt(list.reduce((a, s) => Math.max(a, (s.x - c[0]) ** 2 + (s.y - c[1]) ** 2 + (s.z - c[2]) ** 2), 0)) + pad;
  group.name = 'detail-joint-plants';
  for (const s of spots) { const k = Math.floor(s.x / cell) + ',' + Math.floor(s.z / cell); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(s); }
  let n = 0;
  for (const list of cells.values()) {
    const c = list.reduce((a, s) => [a[0] + s.x / list.length, a[1] + s.y / list.length, a[2] + s.z / list.length], [0, 0, 0]);
    for (const [id, J] of Object.entries(JOINT_PLANTS)) {
      const pl = list.filter((s) => s.kind === id).map((s) => ({ id: id + n++, x: s.x, y: s.y, z: s.z, yaw: s.yaw, scale: s.scale }));
      if (!pl.length) continue;
      const R = RECIPES[J.recipe], f = R.create(env, { params: R.preset(J.preset, { ...J.params, ...(o.params?.[id] ?? {}) }), placements: pl, seed: (o.seed ?? 1) * 31 + id.length });
      f.centre = c; f.radius = radiusOf(c, pl, 1.1); f.shown = true; f.far = J.far ?? far; f.kind = id; group.add(f.group); fields.push(f);
    }
    // the sward under the strip: one patch of turf under each strip plant, so the strip reads as a continuous green band, never plants dotted on bare soil
    const sw = list.filter((s) => s.kind in FOOT_STRIP);
    if (sw.length && o.sward !== false) { const f = swardField(env, sw, { seed: (o.seed ?? 1) * 17 + n, ...(o.swardColours ?? {}) }); f.centre = c; f.radius = radiusOf(c, sw, 0.9); f.shown = true; f.far = SWARD_FAR; f.kind = 'sward'; group.add(f.group); fields.push(f); }
  }
  return { group, count: spots.length, cells: cells.size, tris: fields.reduce((a, f) => a + f.tris, 0),
    update(camera, now) {
      camera.getWorldPosition(P); group.updateWorldMatrix(true, false); VI.copy(camera.matrixWorld).invert(); FR.setFromProjectionMatrix(PV.multiplyMatrices(camera.projectionMatrix, VI), undefined, revOf(camera));
      for (const f of fields) {
        // a field draws only inside its distance AND the camera's frustum (its cell's sphere; the plants' own meshes never cull themselves: wind and instancing)
        C.set(...f.centre); group.localToWorld(C); SP.set(C, f.radius ?? cell); const on = C.distanceTo(P) < f.far + cell * 0.7 && FR.intersectsSphere(SP);
        if (on !== f.shown) { f.shown = on; f.group.visible = on; }
        if (on) f.update(camera, now);
      }
    },
    dispose() { for (const f of fields) f.dispose(); group.removeFromParent(); } };
}
