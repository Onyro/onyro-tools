// recipe-members.js: ANY RECIPE AS A LAYER MEMBER. A layered carpet (carpet-layers.js planLayers) places members by their size; the botany species go to the tree field and the coral bundles to coral/members.js. built ONCE per variant and colour set by the same maker Add uses, flattened into one geometry per material, and drawn as instances of the shared LOD service (lod-service.js): the real mesh near, a simplified one mid (vertex clustering), an octahedral impostor far for anything taller than a person, nothing past a few pixels for small props. member ids: 'r:<preset id>' (isRecipeMember, presetOf, memberOf) createRecipeMembers(env, { lod, camera, build, sizeOf, colours, variants }) -> { group, add(list) -> Promise<token>, remove(token), setVisible(on), update(), stats(), dispose() } build(presetId, variant, colours) -> Promise<{ object, main?, dispose() } | null> the host's maker (web/build-add-make.js), the object stood at the origin sizeOf(presetId) -> m the member's height the plan spaced it by; list: plan.trees entries whose species is a member id recolourParams(params, R) -> params with every colour knob (#rrggbb) moved to the forest's swatches (forest-colours.js resolveForestColours), each keeping its own lightness flattenObject(THREE, root) -> { parts: [{ geometry, material }], skipped } simplifyGeometry(THREE, geometry, cells) -> a lighter geometry (vertex clustering)
import { treeTint } from './botany/forest-colours.js';
import { tierValue } from '../speed/tier-table.js';
import { roleColours, roleOfKnob, ROLE_KEYS, placePose } from './member-knobs.js';
import { tipsOf, puffsAt, wantsPuffs } from './tip-puffs.js';
import { joinFits } from './whole-join.js';   /* the one join rule of the meshlet budget */
import { stillCopy } from './still-maker.js';
import { noteKindCost } from '../speed/culling-cap.js';   /* a copy's rows in the LOD table */
import { cardsFirst } from '../speed/level-budget.js';
import { dropTree } from './drop-object.js';   /* a dropped drawing's objects fire dispose */
import * as WW from './botany/whole-woods.js';   // o.tipPuffs (tip-puffs.js TIP_PUFF_SCHEMA) puts cotton or cumulus puffs on every member's tips

export const PREFIX = 'r:';
export const isRecipeMember = (id) => typeof id === 'string' && id.startsWith(PREFIX);
export const presetOf = (id) => String(id).slice(PREFIX.length);
export const memberOf = (presetId) => PREFIX + presetId;
/** the families a layer can grow through this path (their maker builds a static mesh), and what a layer says for the rest */
export const MEMBER_FAMILIES = ['components', 'gaps', 'furniture', 'grotto', 'blossom', 'organism'];
/*
 * NO FAMILY LIST TO FORGET. Any Add tile is a layer member 'r:<preset id>', built by the same maker Add uses with the preset's own dials (web/build-add-make.js recBuild); a botany flower or pot grows
 * on the botany flower field (its own full and cheap levels of the same dials), a botany tree on the tree field with its preset's dials. Only what is on REFUSED below is refused, each with its reason
 * . MEMBER_FAMILIES stays for old readers.
 */
export const REFUSED_FAMILIES = {
  buildings: 'A building has a footprint and a plot; buildings come as a settlement, not in a layer',
  villa: 'A villa has a footprint, a plot and its own garden; it is placed with Add',
  town: 'A town is a district of buildings; it is placed with Add', settlement: 'A settlement lays its own streets and plots; it is placed with Add',
  forest: 'A forest is a stack of layers; add its members to a layer instead',
  lake: 'Water is painted, not grown in a layer', landform: 'Land is shaped, not grown in a layer', terrain: 'Roads, streams and ground cover are painted, not grown in a layer',
  sim: 'A simulation runs on its own; a layer cannot repeat it', people: 'People walk; a crowd is placed with Add', life: 'Wildlife moves; it is placed with Add',
  flow: 'A flowing light or forest is a field of its own; it is placed with Add', light: 'A spotlight or an area light is aimed at what it lights; it is placed with Add ', strands: 'Webs and painted strands follow the surface they are drawn on; they are painted, not repeated',
  organic: 'is grown strand by strand, one at a time; a layer cannot repeat it (its living floor member is offered where one exists)',
};
export const REFUSED_BOTANY_KINDS = {
  hanging: 'hangs from anchors under a ceiling or a beam; it is placed with Add', arrangement: 'is a vase of cut flowers for a table; it is placed with Add',
  climber: 'climbs the wall it is given; it is placed with Add', hedge: 'is a hedgerow laid along a line; it is placed with Add', bramble: 'is a bramble patch, a field of its own',
  'tree-pair': 'is two trees grown into one crown, placed as one with Add', 'ivy-tree': 'is an oak grown into its ivy, placed as one with Add', 'meadow-field': 'is a whole meadow already (a carpet of its own)',
  jungle: 'is a jungle stand, a field of its own',
};
/*
 * the families whose Add maker a layer repeats (web/build-add-make.js build + RFILE): the node gate fails when an Add family is in neither this nor REFUSED_FAMILIES,
 * so a new family is decided (drawn or refused with its reason) the day it lands; the page gate proves each one draws
 */
export const DRAWN_FAMILIES = { botany: 'flower field / tree field (the preset\'s own dials)', gaps: 'recipe path', furniture: 'recipe path', vehicles: 'recipe path (parked)', components: 'recipe path', element: 'coral members or recipe path', grotto: 'recipe path (draws itself)', blossom: 'recipe path (draws itself)', organism: 'recipe path (draws itself)', grove: 'recipe path' };
/** kinds of a drawn family a layer still refuses, 'family:kind' -> why */
export const REFUSED_KINDS = { 'gaps:hanging moss': 'hangs from the branches or the ledge it is given; it is placed with Add or by the gaps fill' };
/** why an Add tile (an add-index entry) cannot be a layer member, or null when it can */
export function memberRefusal(ix) {
  const f = ix?.family, n = ix?.name ?? 'That';
  if (!ix?.id) return n + ' has no Library preset to build';
  if (f === 'botany' && REFUSED_BOTANY_KINDS[ix.kind]) return n + ' ' + REFUSED_BOTANY_KINDS[ix.kind];
  if (REFUSED_KINDS[f + ':' + ix.kind]) return n + ' ' + REFUSED_KINDS[f + ':' + ix.kind];
  if (REFUSED_FAMILIES[f]) return f === 'organic' ? n + ' ' + REFUSED_FAMILIES[f] : REFUSED_FAMILIES[f];
  return null;
}
export function whyNotMember(ix) { return memberRefusal(ix) ?? (ix?.name ?? 'That') + ' cannot be repeated in a layer yet'; }
/** which engine draws a recipe member: 'flower' (botany flower field), 'tree' (botany tree field) or 'recipe' (flattened on the LOD service, or drawn by itself) */
export const isBotanyFlowerPreset = (pid) => /^botany-flower-/.test(String(pid));
export const isBotanyTreePreset = (pid) => /^botany-tree-/.test(String(pid));
/*
 * the Add tile's slug, drawn by a carpet-members.js look-alike) -> that plant's preset member
 * ('r:botany-flower-foxglove') when the preset exists (has(presetId)). The look-alikes stay reachable by their own names: 'cheap:<slug>'
 */
export function libraryMemberId(id, has) {
  if (typeof id !== 'string' || !id || id.includes(':')) return id;
  const pid = 'botany-flower-' + id; return has(pid) ? PREFIX + pid : id;
}

const MID_PX = 260, IMP_PX = 90, SMALL_M = 1.6, CHUNK = 1500, VERT_CAP = 1.5e6;

const hexRe = /^#[0-9a-f]{6}$/i;
const toRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const toHex = (c) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('');
function rgb2hsl([r, g, b]) { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; if (mx === mn) return [0, 0, l]; const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h / 6, s, l]; }
function hsl2rgb([h, s, l]) { if (!s) return [l, l, l]; const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q, f = (t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; }; return [f(h + 1 / 3), f(h), f(h - 1 / 3)]; }
/** every colour knob of a preset toward the forest's swatches: hue and saturation from the swatch (main for the first half of the knobs, accent and tip after), its own lightness kept */
export function recolourParams(params, R) {
  const sw = R?.swatches; if (!params || !sw || !(sw.main || ROLE_KEYS.some((r) => sw[r]))) return params;
  const keys = Object.keys(params).filter((k) => typeof params[k] === 'string' && hexRe.test(params[k])); if (!keys.length) return params;
  const m0 = sw.main ?? sw.petal ?? sw.leaf ?? sw.centre ?? sw.stem, out = { ...params }, list = [m0, sw.accent ?? m0, sw.tip ?? sw.accent ?? m0].filter((h) => hexRe.test(h ?? ''));
  /* a knob named for a role (petal, centre, stem, leaf: member-knobs.js roleOfKnob) takes that role's swatch, set by hand (R.swatches.petal...) or from the forest slot behind it (petal <- main, leaf <- accent, centre <- tip, stem <- bark); only the knobs with no role keep the positional rule below */
  const roleSw = roleColours({ swatches: sw }, R);
  keys.forEach((k, i) => { const role = roleOfKnob(k), pick = role && roleSw[role]; if (!pick && !sw.main) return; const tgt = rgb2hsl(toRgb(pick || list[Math.min(list.length - 1, Math.floor((i / keys.length) * list.length))])), own = rgb2hsl(toRgb(params[k])), w = pick ? 0.75 : 0.3; out[k] = toHex(hsl2rgb([tgt[0], tgt[1] * (pick ? 1 : 0.85) + own[1] * (pick ? 0 : 0.15), own[2] * (1 - w) + tgt[2] * w])); });
  return out;
}
/** a preset's main colour (its first colour knob), the base the per-tree colour range is taken from */
export const mainHex = (params) => Object.values(params ?? {}).find((v) => typeof v === 'string' && hexRe.test(v)) ?? '#9a8f86';

/** an object's static meshes, one geometry per material, every transform baked in (instanced meshes expanded); strands, skinned meshes, transparent and wind-moved materials are left out */
/* a swaying material at rest: the same material, its positionNode (and the sway's mask hooks) dropped; the ONE still maker, one twin per source whoever asks */
export function stillOf(m) { if (!m) return null; return m.userData?.still ?? stillCopy(m, { keepMask: true }); }
export function flattenObject(THREE, root) {
  root.updateMatrixWorld(true); const by = new Map(), skipped = {}, M = new THREE.Matrix4(), I = new THREE.Matrix4(); let verts = 0;
  const skip = (w) => { skipped[w] = (skipped[w] ?? 0) + 1; };
  root.traverseVisible((m) => {
    if (!m.isMesh) return; const mt = m.material, g = m.geometry;
    if (!mt || Array.isArray(mt)) return skip('several materials'); if (m.isSkinnedMesh || m.isBatchedMesh) return skip('skinned');
    if (mt.transparent && !mt.alphaTest) return skip('transparent');
    /*
 * railings, bollards, signs, awnings, windmills, boats drew nothing: their sway is a positionNode): a moving material is repeated as its STILL copy, the same material at rest
 * (a material whose shape needs its positionNode says userData.keepMoving and is skipped). The dry-stone wall blank was its dropped vertex attributes, kept now (below). The gaps fields that place their own instances go through Add's g.create instead (web/build-add-make.js recBuild)
 */
    const mat = !mt.positionNode || mt.userData?.keepMoving ? (mt.positionNode ? null : mt) : stillOf(mt); if (!mat) return skip('moves itself');
    if (!g?.attributes?.position || g.isInstancedBufferGeometry || g.indirect || g.drawRange?.count === 0) return skip('special geometry');
    if (mat !== mt) skipped.still = (skipped.still ?? 0) + 1;
    const n = m.isInstancedMesh ? m.count : 1;
    for (let i = 0; i < n; i++) {
      if (verts > VERT_CAP) return skip('over the vertex cap');
      if (m.isInstancedMesh) { m.getMatrixAt(i, I); M.multiplyMatrices(m.matrixWorld, I); } else M.copy(m.matrixWorld);
      /* the dry-stone wall's detail-rough-stone shader read its own vertex attributes, dropped here, and failed to compile): every per-vertex attribute is kept */
      const c = new THREE.BufferGeometry(); for (const [a, A] of Object.entries(g.attributes)) if (!A.isInstancedBufferAttribute && !A.isInterleavedBufferAttribute) c.setAttribute(a, A.clone()); if (g.index) c.setIndex(g.index.clone());
      if (!c.attributes.normal) c.computeVertexNormals(); c.applyMatrix4(M); verts += c.attributes.position.count;
      (by.get(mat) ?? by.set(mat, []).get(mat)).push(c);
    }
  });
  const parts = []; for (const [material, list] of by) { const geometry = mergeAll(THREE, list); if (geometry) parts.push({ geometry, material }); }
  return { parts, skipped };
}
/** merge geometries (position, normal and the attributes every one of them has; indexed throughout) */
function mergeAll(THREE, list) {
  if (!list.length) return null; const names = Object.keys(list[0].attributes).filter((a) => list.every((g) => g.attributes[a] && g.attributes[a].itemSize === list[0].attributes[a].itemSize));   /* every attribute they share (a material may read its own) */
  const nv = list.reduce((s, g) => s + g.attributes.position.count, 0), ni = list.reduce((s, g) => s + (g.index ? g.index.count : g.attributes.position.count), 0), out = new THREE.BufferGeometry(), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  for (const a of names) { const it = list[0].attributes[a].itemSize, arr = new Float32Array(nv * it); let o = 0; for (const g of list) { const A = g.attributes[a]; for (let i = 0; i < A.count; i++) for (let k = 0; k < it; k++) arr[o++] = A.getComponent(i, k); } out.setAttribute(a, new THREE.BufferAttribute(arr, it)); }
  let v0 = 0, i0 = 0; for (const g of list) { const n = g.attributes.position.count; if (g.index) for (let k = 0; k < g.index.count; k++) idx[i0++] = g.index.getX(k) + v0; else for (let k = 0; k < n; k++) idx[i0++] = k + v0; v0 += n; g.dispose(); }
  out.setIndex(new THREE.BufferAttribute(idx, 1)); out.computeBoundingBox(); out.computeBoundingSphere(); return out;
}
/** a lighter geometry by vertex clustering: vertices snapped to a grid of `cells` along the longest side, one vertex per cell (its mean), triangles that collapse dropped */
export function simplifyGeometry(THREE, g, cells = 28) {
  const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color, bb = g.boundingBox ?? (g.computeBoundingBox(), g.boundingBox), sz = bb.getSize(new THREE.Vector3()), step = Math.max(sz.x, sz.y, sz.z, 1e-4) / cells;
  const map = new Int32Array(P.count), cellOf = new Map(), acc = [];
  for (let i = 0; i < P.count; i++) {
    const k = Math.floor((P.getX(i) - bb.min.x) / step) + ',' + Math.floor((P.getY(i) - bb.min.y) / step) + ',' + Math.floor((P.getZ(i) - bb.min.z) / step);
    let c = cellOf.get(k); if (c == null) { c = acc.length; cellOf.set(k, c); acc.push({ f: i, n: 0, p: [0, 0, 0], q: [0, 0, 0], u: U ? [U.getX(i), U.getY(i)] : null, c: C ? [C.getX(i), C.getY(i), C.getZ(i)] : null }); }
    const a = acc[c]; a.n++; a.p[0] += P.getX(i); a.p[1] += P.getY(i); a.p[2] += P.getZ(i); if (N) { a.q[0] += N.getX(i); a.q[1] += N.getY(i); a.q[2] += N.getZ(i); } map[i] = c;
  }
  const src = g.index, tri = []; for (let t = 0; t < (src ? src.count : P.count); t += 3) { const a = map[src ? src.getX(t) : t], b = map[src ? src.getX(t + 1) : t + 1], c = map[src ? src.getX(t + 2) : t + 2]; if (a !== b && b !== c && a !== c) tri.push(a, b, c); }
  const n = acc.length, pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), uv = U ? new Float32Array(n * 2) : null, col = C ? new Float32Array(n * 3) : null;
  acc.forEach((a, i) => { for (let k = 0; k < 3; k++) pos[i * 3 + k] = a.p[k] / a.n; const l = Math.hypot(...a.q) || 1; for (let k = 0; k < 3; k++) nrm[i * 3 + k] = a.q[k] / l; if (uv) { uv[i * 2] = a.u[0]; uv[i * 2 + 1] = a.u[1]; } if (col) for (let k = 0; k < 3; k++) col[i * 3 + k] = a.c[k]; });
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); if (uv) out.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); if (col) out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  /* any other per-vertex attribute (a material's own: a stone's detail frame) rides along from the cell's first vertex, so the lighter level compiles the same shader */
  for (const [nm, A] of Object.entries(g.attributes)) { if (['position', 'normal', 'uv', 'color'].includes(nm) || A.isInstancedBufferAttribute || A.isInterleavedBufferAttribute) continue; const it = A.itemSize, arr = new Float32Array(n * it); acc.forEach((a, i) => { for (let k = 0; k < it; k++) arr[i * it + k] = A.getComponent(a.f, k); }); out.setAttribute(nm, new THREE.BufferAttribute(arr, it)); }
  out.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(tri) : new Uint16Array(tri), 1)); out.computeBoundingBox(); out.computeBoundingSphere(); return out;
}
const triCount = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
/*
 * THE NEAR LEVEL IS CAPPED BY HOW OFTEN A KIND REPEATS
 * and by what it covers on screen: nearCapOf(n) triangles a placement (2 M shared by n placements, between 6 k and 60 k), capGeometry clusters a heavier real mesh down to it; the real mesh is drawn only while the member spans
 * enough pixels for its triangles (midPxOf: about 12 px squared a triangle, never under MID_PX, never over 1000), the clustered one below that. HARD_TRIS is the line a whole set may not pass: past it the nearest placements
 * stay and the rest are not drawn.
 */
export const NEAR_CAP = { total: 2e6, min: 6000, max: 60000 }, HARD_TRIS = 8e6, LADDER_TRIS = 3e5;   /* LADDER_TRIS: a drawn-itself member whose placements together pass this takes the clustered ladder (single.js ladderMin) */
export const nearCapOf = (n) => Math.round(Math.max(NEAR_CAP.min, Math.min(NEAR_CAP.max, NEAR_CAP.total / Math.max(1, n))));
export const midPxOf = (tris) => Math.round(Math.min(1000, Math.max(MID_PX, Math.sqrt(12 * tris))));
/** a geometry clustered (simplifyGeometry) until it has at most `cap` triangles; the geometry itself when it already has */
export function capGeometry(THREE, g, cap) {
  let t = triCount(g); if (t <= cap) return g; let cells = Math.max(8, Math.round(26 * Math.sqrt(cap / 3000))), best = null;
  for (let i = 0; i < 6; i++) { const s = simplifyGeometry(THREE, g, cells), ts = triCount(s); if (ts <= cap) { best?.dispose?.(); return s; } best?.dispose?.(); best = s; cells = Math.max(6, Math.floor(cells * Math.sqrt(cap / ts) * 0.92)); }
  return best && triCount(best) < t ? best : g;
}

/*
 * Sea 1's 22 Ony_Blossom woods:
 * with the mid and far rungs clustered from the near mesh). WHOLE WOODS OF HIS MEMBERS (whole-woods.js: live meshlets, the one budget shared with the grove and our engine, one variant on a small card):
 * a member that draws itself gets its STILL COPY on the meshlet route, made once per kind: each part in the material the pipeline takes (the maker's own still copy, blossom.js puffNodes, or the part
 * without its sway and cut-out), a one-piece part (the rope trunk) as it is, a many-piece part (puffs, pearls) joined into one mesh within WHOLE_MEMBER_TRIS (the pieces thinned evenly, grown to keep
 * the cover). Every placement beyond the near line (WHOLE_NEAR_PX on screen) is drawn by it; A part too small to cluster
 * is drawn near only; ?wholenearpx=N, ?wholemembertris=N
 */
const WHOLE_MEMBER_TRIS = () => { const v = +(globalThis.location ? new URLSearchParams(globalThis.location.search).get('wholemembertris') ?? 0 : 0); return v > 0 ? v : tierValue('memberTris'); };
const WHOLE_PIECE_TRIS = 200;
const WHOLE_NEAR_PX = () => { const v = +(globalThis.location ? new URLSearchParams(globalThis.location.search).get('wholenearpx') ?? 0 : 0); return v > 0 ? v : 360; };
const strHash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
/* the still copy of a member that draws itself, on the meshlet route: { kinds: [{ h, L }], mb, tris, parts } or null */
export async function wholeKindsOf(THREE, lod, key, parts, pid, o = {}) {
  if (!WW.WHOLE || !lod || !parts?.length) return null;
  if (!(await WW.wholeReady())) { WW.wholeNote('cards', WW.meshletWhy() || 'meshlets not live', 'members'); return null; }
  const geos = await wholeGeometriesOf(THREE, parts, { ...o, key, pid }); if (!geos) return null;
  return wholeKindsTake(THREE, lod, key, geos, pid);
}
/** a member's parts as the geometries of its still copy: [{ p, still, tris, solo, geometry, kept, of }] or null (a part the pipeline cannot take: the reason told); o.cap the member's triangles */
export async function wholeGeometriesOf(THREE, parts, o = {}) {
  const pid = o.pid ?? 'member', plan = [];
  for (const [pi, p] of parts.entries()) {
    const still = WW.stillMaterial(p.material), tris = triCount(p.geometry) * Math.max(1, p.locals?.length ?? 1);
    if (tris < 1500) continue;
    if (!still) { WW.wholeNote('cards', pid + ': a part the meshlet pipeline cannot draw (' + (p.material?.name || p.material?.type || 'material') + ')', 'members'); return null; }
    plan.push({ p, pi, still, tris, solo: (p.locals?.length ?? 1) === 1 });
  }
  if (!plan.length) return null;
  /*
 * a many-piece part's piece beyond the near trees needs far fewer faces: the piece is clustered to at most
 * WHOLE_PIECE_TRIS once before the pieces are joined (simplifyGeometry), its per-piece numbers (rnd) kept; a piece with other per-vertex data keeps its own mesh
 */
  for (const x of plan) { if (x.solo || triCount(x.p.geometry) <= WHOLE_PIECE_TRIS) continue; const g0 = x.p.geometry, own = Object.entries(g0.attributes).filter(([, a]) => !a.isInstancedBufferAttribute).map(([n]) => n);
    if (!own.every((n) => ['position', 'normal', 'uv', 'color'].includes(n))) continue; let cells = 5, s = null; if (!g0.boundingBox) g0.computeBoundingBox();
    for (let k = 0; k < 4; k++) { s?.dispose(); s = simplifyGeometry(THREE, g0, cells); if (triCount(s) <= WHOLE_PIECE_TRIS || cells <= 3) break; cells--; }
    if (!s || triCount(s) >= triCount(g0)) continue; for (const [n, a] of Object.entries(g0.attributes)) if (a.isInstancedBufferAttribute) s.setAttribute(n, a);
    x.p = { ...x.p, geometry: s }; x.tris = triCount(s) * x.p.locals.length; x.piece = triCount(s); }
  /* the cap: the one-piece parts as they are, then the many-piece parts from the fewest pieces up (the puffs that hold the crown's shape before the pearls on them), each at most 60 % of the room left */
  const key = o.key ?? '', cap = o.cap ?? WHOLE_MEMBER_TRIS(), soloT = plan.filter((x) => x.solo).reduce((a, x) => a + x.tris, 0);
  { let room = Math.max(cap * 0.25, cap - soloT); const many = plan.filter((x) => !x.solo).sort((a, b) => a.p.locals.length - b.p.locals.length);
    many.forEach((x, i) => { const give = Math.min(x.tris, i === many.length - 1 ? room : room * 0.6); x.capTris = Math.max(1500, Math.floor(give)); room = Math.max(0, room - Math.min(give, x.tris)); }); }
  const geos = [];
  for (const x of plan) {
    const lp = !!x.p.material?.userData?.still;
    const G = x.solo ? { geometry: WW.soloGeometry(THREE, x.p, { lpos: lp }), kept: 1, of: 1 } : WW.flatGeometry(THREE, x.p, x.capTris);
    G.geometry.userData.clusterKey = 'whole-member|' + strHash(key) + '|' + geos.length + '|' + G.kept + '/' + G.of; if (!x.solo) G.geometry.userData.foliage = { from: 0, errScale: WW.WHOLE_THIN() };   /* many separate pieces (puffs, pearls): the foliage levels thin them and grow the rest (meshlet-cluster-core.js), as a crown's leaves */
    geos.push({ ...x, ...G });
    if (!o.sync) await new Promise((r) => (globalThis.requestAnimationFrame ?? setTimeout)(() => r()));
  }
  return geos;
}
/* split out of wholeKindsOf so a measurement makes the very geometries a page takes */
async function wholeKindsTake(THREE, lod, key, geos, pid) {
  const tris = geos.reduce((a, x) => a + triCount(x.geometry), 0), mb = WW.mbOfTris(tris);
  if (!WW.wholeReserve(mb, 'members')) { for (const x of geos) x.geometry.dispose(); return null; }
  const route = WW.wholeRoute(THREE, lod, null), kinds = [];
  for (const [i, x] of geos.entries()) {
    const h = WW.wholeTake(route, 'recipe.' + strHash(key) + '.whole' + i, { geometry: x.geometry, material: x.still, count: 64, castShadow: x.p.mesh ? !!x.p.mesh.castShadow : true });
    if (h) for (const m of h.meshes) Object.assign(m.userData, { member: pid, memberPart: x.pi });   /* which member and part a whole kind draws (web/still-test.js) */
    if (!h) { for (const k of kinds) k.h.dispose(); for (const y of geos) y.geometry.dispose(); WW.wholeRelease(mb, 'members'); WW.wholeNote('cards', 'the meshlet route refused ' + pid + ': ' + (Object.keys(route.stats?.().refused ?? {}).join(', ') || 'no reason'), 'members'); return null; }
    kinds.push({ h, L: x.solo ? x.p.locals?.[0] ?? null : null });
  }
  return { kinds, mb, tris, covered: geos.map((x) => x.pi), parts: geos.map((x) => ({ tris: triCount(x.geometry), kept: x.kept, of: x.of, solo: x.solo, material: x.still.name || x.still.type })) };
}
/* every kind of a whole copy is re-bounded after a pass, not only the solo kinds (a many-piece part such as the puffs kept the bounds of its first add, near the origin, and was frustum-culled whenever the origin was out of view); ?wholebound=0 gives the old pass */
const REBOUND = (() => { try { return new URLSearchParams(globalThis.location?.search ?? '').get('wholebound') !== '0'; } catch { return true; } })();
/** the placements of one group on a member's still copy (single.js lodInstancer opt.whole): add(i) / remove(i) as placement i crosses the near line, flush() once a pass */
function wholeFor(THREE, W, list, scaleOf) {
  const ids = new Array(list.length).fill(null), zero = new Uint8Array(list.length), Z0 = new THREE.Matrix4().makeScale(0, 0, 0), M = new THREE.Matrix4(), Mi = new THREE.Matrix4(), Pv = new THREE.Vector3(), Qy = new THREE.Quaternion(), Sv = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), dirty = new Set();
  return { nearPx: WHOLE_NEAR_PX(), live: WW.meshletLive, covers: (k) => !Array.isArray(W.covered) || W.covered.includes(k),
    /* is part k's whole kind drawing now (its clusters exist, so meshlet-baked.js watch shows it)? */
    coveredList: () => (Array.isArray(W.covered) ? W.covered.slice() : null),
    drawsPart: (k) => { if (W.dead) return false; const i = Array.isArray(W.covered) ? W.covered.indexOf(k) : k, h = W.kinds[i]?.h; return !!h?.meshes?.[0]?.visible; },
    stop() { if (W.dead) return; W.dead = true; for (const k of W.kinds) k.h.dispose(); WW.wholeRelease(W.mb, 'members'); },   /* the path fell back: the kinds go */
    /*
 * a placement crossing the near line, or a hidden wood, keeps its slots at scale 0 (zero[i]), so the room it holds in the page budget is never
 * lost to another wood (a remove gave it back, and the add when it came back out went to the safety net, drawing nothing); free() gives the slots back when the group goes
 */
    add(i) { if (W.dead) return; const t = list[i], s = scaleOf(t), pl = { x: t.x, y: t.y ?? 0, z: t.z, scale: s, yaw: t.yaw ?? 0 };
      if (ids[i]) { if (!zero[i]) return; zero[i] = 0; W.kinds.forEach((k, j) => { const id = ids[i][j]; if (k.L) { Mi.compose(Pv.set(pl.x, pl.y, pl.z), Qy.setFromAxisAngle(Y, pl.yaw), Sv.set(s, s, s)); k.h.pose(id, M.multiplyMatrices(Mi, k.L)); } else k.h.update([id], [pl]); dirty.add(k); }); return; }
      ids[i] = W.kinds.map((k) => { const id = k.h.add([pl])[0]; if (REBOUND) dirty.add(k); if (k.L) { Mi.compose(Pv.set(pl.x, pl.y, pl.z), Qy.setFromAxisAngle(Y, pl.yaw), Sv.set(s, s, s)); k.h.pose(id, M.multiplyMatrices(Mi, k.L)); dirty.add(k); } return id; }); },
    remove(i) { const a = ids[i]; if (!a || zero[i] || W.dead) return; zero[i] = 1; const t = list[i]; W.kinds.forEach((k, j) => { if (k.L) k.h.pose(a[j], Z0); else k.h.update([a[j]], [{ x: t.x, y: t.y ?? 0, z: t.z, scale: 0, yaw: t.yaw ?? 0 }]); dirty.add(k); }); },
    free() { if (W.dead) { ids.fill(null); return; } ids.forEach((a, i) => { if (a) W.kinds.forEach((k, j) => k.h.remove([a[j]])); ids[i] = null; zero[i] = 0; }); },
    flush() { for (const k of dirty) { if (k.L) k.h.posed(); try { const m = k.h.meshes[0]; m.computeBoundingSphere(); if (m.boundingSphere) m.boundingSphere.radius *= 1.06; } catch { /* empty */ } } dirty.clear(); },
    count: () => ids.reduce((a, x, i) => a + (x && !zero[i] ? 1 : 0), 0) };
}
/** the shared kinds per LOD service (every forest and layer that grows the same preset, variant and colours draws the same kinds) */
const SHARED = new WeakMap();
/*
 * WHO USES EACH SHARED KIND. A kind stayed in SHARED and on the service for the page's life, so every key that changed (a Library mesh's key carries the
 * forest's mesh budget per placement, which moved with the placement count: a density move or a neighbouring wood made a new set) left the old set's geometry, mid level and service kind behind
 * . Each members set counts the keys it used; when the last set using a key is disposed the kind leaves the service and SHARED. A set
 * made before the old one goes (a retune draws the new wood first) joins the kind, so nothing is built twice. A kind that draws itself (made.instance) keeps the old rule: never released here.
 */
const USERS = new WeakMap();
const usersOf = (S) => USERS.get(S) ?? USERS.set(S, new Map()).get(S);
/** the shared kinds on a service and their users (forests.live(), the rig) */
export const sharedKindStats = (lod) => { const S = SHARED.get(lod), U = S ? USERS.get(S) : null; return { kinds: S?.size ?? 0, users: U ? [...U.values()].reduce((a, n) => a + n, 0) : 0 }; };
/** a Library mesh member's near level per placement (the forest's mesh budget over its placements) on a ladder of steps 2^(1/4) apart, floored so it never passes the budget: a placement count that
 *  moves a little keeps the same key, so the same kinds (before, every count was a new key and every Library mesh was built again) */
export const libPerOf = (x) => { const v = Math.max(400, Math.min(20000, +x || 400)); return Math.min(20000, Math.round(400 * Math.pow(2, Math.floor(Math.log2(v / 400) * 4 + 1e-9) / 4))); };
export function releaseKind(K, lod) {
  if (!K || K.instance || K.released) return false; K.released = true;
  /* the service disposes its level geometries after the frames that may still draw them (lod-service.js unregister, retireLater); they share these parts' attributes, so the parts are only let go, never disposed here (a source disposed now would free buffers a frame in flight still binds) */
  for (const p of K.parts ?? []) { if (p.handle && lod?.unregister) { try { lod.unregister(p.handle); } catch { /* already gone */ } } p.handle = null; p.mid = null; p.far = null; p.geometry = null; }
  K.parts = []; return true;
}
export async function createRecipeMembers(env, o = {}) {
  const { THREE } = env, group = new THREE.Group(); group.name = 'recipe-members';
  const lod = o.lod || null, V = Math.max(1, o.variants ?? (WW.wholeSmall() ? 1 : 2)),   /* one variant on a small card in a whole wood */ colours = o.colours ?? null, cKey = JSON.stringify(colours?.swatches ?? {}), errors = [], fallback = [];
  const S = lod ? (SHARED.get(lod) ?? SHARED.set(lod, new Map()).get(lod)) : new Map();
  const Mx = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), t0 = performance.now();
  /** one preset and variant: built by the host's maker, flattened, simplified and registered (a kind a frame: nothing grows in all at once) */
  /*
 * a Library mesh member ('lib:...') shares the forest's MESH BUDGET (o.meshBudget
 * { cap, per, used }: the tier's carpet cap, per = cap / the forest's mesh placements, between 400 and 20 k): its near level is clustered to `per` and its placements stop at the cap (the nearest stay, onBudget says so)
 */
  const libCap = (pid) => (o.meshBudget && String(pid).startsWith('lib:') ? Math.round(o.meshBudget.per) : 0);
  const UR = usersOf(S), mine = new Set(), use = (key) => { if (mine.has(key)) return; mine.add(key); UR.set(key, (UR.get(key) ?? 0) + 1); };
  const kindOf = (pid, v, n = 1) => { const lc = libCap(pid), key = pid + '|' + v + '|' + cKey + (lc ? '|c' + lc : ''); use(key); if (!S.has(key)) S.set(key, (async () => {
    let made = null; try { made = await o.build(pid, v, colours); } catch (e) { errors.push(pid + ': ' + String(e?.message ?? e).slice(0, 160)); return null; } if (!made?.object) return null;
    /* a member that draws itself: kept, never flattened or disposed */
    if (made.instance) { const bb = new THREE.Box3().setFromObject(made.object), H0 = Math.max(0.05, bb.max.y - Math.min(0, bb.min.y)); let it = 0; made.object.traverse((m) => { if (m.isMesh && m.geometry?.attributes?.position) it += triCount(m.geometry) * (m.isInstancedMesh ? m.count : 1); });
      /* the kept template stood at the scene's origin and was DRAWN there, whole. The placements are made from its parts (instance(matrices)), so the template is kept for its parts and updates, never drawn */
      if (!/[?&]templateshown=1(&|$)/.test(globalThis.location?.search ?? '')) made.object.visible = false;
      for (const p of made.instance.parts ?? []) { const u = p.material?.userData; if (u) { if (u.kindPreset == null) u.kindPreset = pid; u.kindDrawnH = +(o.sizeOf?.(pid) ?? H0) || H0; } }   /* carpet-paint-2: as below, for a member that draws itself */
      let whole = null; if (WW.WHOLE && made.instance.parts && o.camera) { try { whole = await wholeKindsOf(THREE, lod, key, made.instance.parts, pid); } catch (e) { whole = null; errors.push(pid + ' whole: ' + String(e?.message ?? e).slice(0, 120)); } }
      return { pid, H0, main: made.main ?? null, tris: 0, instTris: it, parts: [], instance: made.instance, tips: null, whole }; }   /* instTris: what one placement draws (the guard below) */
    const main = made.main ?? null, tips = wantsPuffs(o.tipPuffs) ? tipsOf(THREE, made.object, { count: Math.min(o.tipPuffs.puffCount ?? 60, 120), size: o.tipPuffs.puffSize ?? 1 }) : null; let F, LV = null; try { F = flattenObject(THREE, made.object); const lo = made.object?.userData?.lodLevels; if (Array.isArray(lo) && lo.length) LV = lo.map((ob) => { try { return flattenObject(THREE, ob).parts; } catch { return null; } }); } finally { made.dispose?.(); }   /* a recipe's OWN lower levels (object.userData.lodLevels: [mid, far] objects, the same materials as its parts; lodPixels their screen sizes), drawn as the service's mid and far rungs in place of a clustered quarter */
    if (!F.parts.length) { errors.push(pid + ': nothing static to repeat ' + JSON.stringify(F.skipped)); return null; }
    const capT = lc || nearCapOf(n), allT = F.parts.reduce((s, p) => s + triCount(p.geometry), 0) || 1; for (const p of F.parts) { const g2 = capGeometry(THREE, p.geometry, lc ? Math.max(200, Math.round(lc * triCount(p.geometry) / allT)) : capT);   /* a mesh member's cap is shared by its parts */ if (g2 !== p.geometry) { p.geometry.dispose(); p.geometry = g2; } }   /* a repeated kind's near level is capped by how often it repeats */
    const bb = new THREE.Box3(); for (const p of F.parts) bb.union(p.geometry.boundingBox);
    const H0 = Math.max(0.05, bb.max.y - Math.min(0, bb.min.y)), tris = F.parts.reduce((s, p) => s + triCount(p.geometry), 0);
    for (const p of F.parts) { const u = p.material?.userData; if (u) { if (u.kindPreset == null) u.kindPreset = pid; u.kindDrawnH = +(o.sizeOf?.(pid) ?? H0) || H0; } }   /* carpet-paint-2: the kind sets' identity (its preset) and the flower-scale rule's placed height (kind-identity.js); copied to its still twin */
    /* a rock or lane member drew its full 8 k triangles at 96 m: the mid was made only past 3 k triangles and at a fixed 26 cells, often not 30 % lighter, and anything under 1.6 m had no far card): every part over 800 triangles gets a mid clustered to a quarter (capGeometry), and every member over 600 triangles and 0.4 m tall its impostor baked from the same mesh (the atlas grows, impostors.js) */
    const own = (k, i) => { const q = LV?.[k]?.[i]; return q && q.material === F.parts[i].material && triCount(q.geometry) < triCount(F.parts[i].geometry) ? q.geometry : null; }, LP = made.object?.userData?.lodPixels ?? [];
    const parts = F.parts.map((p, i) => { const t = triCount(p.geometry), om = own(0, i), of = own(1, i), m = om ?? (lod && t > 800 ? capGeometry(THREE, p.geometry, Math.max(240, Math.round(t * 0.25))) : null); return { ...p, mid: m && m !== p.geometry ? m : null, far: of && (!m || triCount(of) < triCount(m)) ? of : null, own: !!om }; });
    if (lod) for (const [i, p] of parts.entries()) {
      const small = (o.sizeOf?.(pid) ?? H0) < SMALL_M;
      try { p.handle = lod.register(`recipe.${key}.${i}`, { levels: [{ geometry: p.geometry, material: p.material, maxPixels: Infinity }, ...(p.mid && (p.own || triCount(p.mid) < triCount(p.geometry) * 0.7) ? [{ geometry: p.mid, material: p.material, maxPixels: LP[0] ?? midPxOf(triCount(p.geometry)) }] : []), ...(p.far ? [{ geometry: p.far, material: p.material, maxPixels: LP[1] ?? Math.max(24, Math.round(midPxOf(triCount(p.geometry)) * 0.3)) }] : [])],
        impostor: tris < 600 || H0 < 0.4 ? null : { bake: true, maxPixels: Math.min(small ? Math.round(IMP_PX * 0.6) : IMP_PX, p.far ? Math.round((LP[1] ?? 60) * 0.5) : Infinity) },   /* an own far rung draws down to half its size, then the card */ far: false, castShadow: !(small && tris > 3000), receiveShadow: true, minPixels: small ? 5 : 1.5 }); }
      catch (e) { p.handle = null; errors.push(pid + '.' + i + ': ' + String(e?.message ?? e).slice(0, 160)); }
      await new Promise((r) => requestAnimationFrame(() => r()));
    }
    return { pid, H0, main, tris, parts, tips };
  })()); return S.get(key); };
  const scaleOf = (K, t) => ((o.sizeOf?.(K.pid) ?? K.H0) / K.H0) * (t.scale ?? 1);
  /* a member's sink, align and turn (member-knobs.js placePose; o.normalAt(x, z) -> [nx, ny, nz] gives the ground's lean); a tree with none of them is placed exactly as before */
  const poseOf = (K, t) => (t.sink > 0 || t.align > 0 || t.turn != null ? placePose(t, o.sizeOf?.(K.pid) ?? K.H0, t.align > 0 ? o.normalAt?.(t.x, t.z) ?? null : null) : { y: t.y ?? 0, yaw: t.yaw ?? 0, q: null });
  const tintOf = (K, t) => (o.tint === false || !colours ? undefined : treeTint(colours, K.main ?? '#9a8f86', t.x, t.z, t.seed ?? 1) ?? undefined);
  /* the carpet cells' copies (o.route 'service') stand on the near plants' line (lod-service.js lineBudget, speed/level-budget.js), as the coral members' do */
  const costed = new Set(), lineOn = (tok, p, tr) => { if (o.route !== 'service' || !p.handle?.levelInfo || !lod?.lineBudget) return; p.handle.onLine(true); (tok.line ??= []).push(lod.lineBudget.add(p.handle.cardOwed ? p.handle.levelInfo : (p.lineInfo ??= p.handle.levelInfo), tr)); }, lineOff = (tok) => { for (const t of tok.line ?? []) lod.lineBudget.remove(t); tok.line = null; };
  const tokens = new Set(), by = new Map(); let added = 0, resident = 0, asked = 0, dropped = 0, notified = false, wholeCards = 0;
  async function add(items, again = false) {
    const tok = { ids: [], dead: false, items }; tokens.add(tok); const cam = o.camera?.position, d2 = (t) => (cam ? (t.x - cam.x) ** 2 + (t.z - cam.z) ** 2 : 0), groups = new Map();
    for (const t of items) { if (!isRecipeMember(t.species)) continue; const v = (t.seed ?? 1) % V, k = t.species + '|' + v; (groups.get(k) ?? groups.set(k, { pid: presetOf(t.species), v, list: [] }).get(k)).list.push(t); if (!again) by.set(t.species, (by.get(t.species) ?? 0) + 1); }
    for (const G of groups.values()) {
      const K = await kindOf(G.pid, G.v, G.list.length); if (!K || tok.dead) continue; G.list.sort((a, b) => d2(a) - d2(b));
      /* the guard: what this group can put in a frame at worst (every placement at its near level; a drawn-itself member with a ladder, a tenth of that) against HARD_TRIS for the whole set; past it the nearest stay */
      { const per = K.instance ? K.instTris * (K.instTris > Math.max(8000, LADDER_TRIS / G.list.length) ? 0.1 : 1) : K.tris, room = Math.max(0, HARD_TRIS - resident), keep = per > 0 ? Math.floor(room / per) : G.list.length;
        if (!again) asked += G.list.length; if (keep < G.list.length) { if (!again) dropped += G.list.length - keep; G.list.length = Math.max(0, keep); if (!notified && !again) { notified = true; try { o.onBudget?.({ asked, kept: asked - dropped, tris: resident, budget: HARD_TRIS, member: G.pid }); } catch { /* the host's notice failed */ } } }
        if (libCap(G.pid) && G.list.length) { const MB = o.meshBudget, k2 = per > 0 ? Math.max(0, Math.floor((MB.cap - MB.used) / per)) : G.list.length;   /* the forest's mesh budget: the nearest placements stay */
          if (k2 < G.list.length) { if (!again) dropped += G.list.length - k2; G.list.length = k2; if (!notified && !again) { notified = true; try { o.onBudget?.({ asked, kept: asked - dropped, tris: MB.used, budget: MB.cap, member: G.pid, mesh: true }); } catch { /* the host's notice failed */ } } }
          MB.used += per * G.list.length; tok.mres = (tok.mres ?? 0) + per * G.list.length; }
        resident += per * G.list.length; tok.res = (tok.res ?? 0) + per * G.list.length; if (!G.list.length) continue; }
      /*
 * a group joins its member's whole kinds only when every kind has room for all of it in the page budget (whole-join.js);
 * ladder draws it, leaves and all
 */
      const WF = K.instance && K.whole && !K.whole.dead && joinFits(K.whole.kinds.map((k) => k.h), G.list.length) ? wholeFor(THREE, K.whole, G.list, (t) => scaleOf(K, t)) : null; if (K.instance && K.whole && !K.whole.dead && !WF) { wholeCards += G.list.length; WW.wholeNote('cards', G.pid + ': over the meshlet budget of copies x clusters', 'members'); }
      if (K.instance) { const g = K.instance(G.list.map((t) => { const s = scaleOf(K, t); return new THREE.Matrix4().compose(new THREE.Vector3(t.x, t.y ?? 0, t.z), new THREE.Quaternion().setFromAxisAngle(Y, t.yaw ?? 0), new THREE.Vector3(s, s, s)); }), { camera: o.camera, height: o.viewHeight, ladderMin: Math.max(8000, LADDER_TRIS / G.list.length), whole: WF }); if (WF) { const d0 = g.dispose; g.dispose = () => { d0?.(); WF.free(); }; } g.count = G.list.length; g.userData.member = G.pid; group.add(g); tok.ids.push([null, g]); added += G.list.length; continue; }
      if (o.route === 'service' && !costed.has(G.pid)) { costed.add(G.pid); noteKindCost('r:' + G.pid, { rows: K.parts.filter((p) => p.handle).length }); }
      if (o.route === 'service') { await cardsFirst(K.parts.map((p) => p.handle), G.list, o.camera); if (tok.dead) continue; }   /* their cards first, as the coral members' */
      for (const p of K.parts) {
        if (p.handle) { for (let i = 0; i < G.list.length && !tok.dead; i += CHUNK) { let ids; try { const tr = G.list.slice(i, i + CHUNK).map((t) => { const P = poseOf(K, t); return { x: t.x, y: P.y, z: t.z, scale: scaleOf(K, t), yaw: P.yaw, ...(P.q ? { q: P.q } : {}), seed: ((t.seed ?? 1) % 997) / 997, tint: tintOf(K, t) }; }); ids = p.handle.add(tr); lineOn(tok, p, tr); } catch (e) { if (errors.length < 8) errors.push(G.pid + ': ' + String(e?.message ?? e).slice(0, 120)); break; } tok.ids.push([p.handle, ids]); added += ids.length; if (i + CHUNK < G.list.length) await new Promise((r) => requestAnimationFrame(() => r())); } continue; }
        const im = new THREE.InstancedMesh(p.geometry, p.material, G.list.length); G.list.forEach((t, i) => { const s = scaleOf(K, t); const P = poseOf(K, t); if (P.q) Q.set(P.q[0], P.q[1], P.q[2], P.q[3]); else Q.setFromAxisAngle(Y, P.yaw); im.setMatrixAt(i, Mx.compose(new THREE.Vector3(t.x, P.y, t.z), Q, new THREE.Vector3(s, s, s))); }); im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.castShadow = true; im.receiveShadow = true; group.add(im); fallback.push(im); tok.ids.push([null, im]); added += G.list.length;
      }
      if (K.tips?.n && !tok.dead) { const mesh = await puffsAt(env, { tips: K.tips, matrices: G.list.map((t) => { const s = scaleOf(K, t); return new THREE.Matrix4().compose(new THREE.Vector3(t.x, t.y ?? 0, t.z), new THREE.Quaternion().setFromAxisAngle(Y, t.yaw ?? 0), new THREE.Vector3(s, s, s)); }), knobs: o.tipPuffs, max: o.tipPuffs.maxPuffs ?? 1500 }).catch((e) => { errors.push('tip puffs: ' + String(e?.message ?? e).slice(0, 120)); return null; }); if (mesh) { group.add(mesh); (tok.puffs ??= []).push(mesh); } }   /* the tip puffs, one draw per member variant */
    }
    return tok;
  }
  function remove(tok) { if (!tok || tok.dead) return; tok.dead = true; lineOff(tok); resident = Math.max(0, resident - (tok.res ?? 0)); if (tok.mres && o.meshBudget) o.meshBudget.used = Math.max(0, o.meshBudget.used - tok.mres); tokens.delete(tok); for (const m of tok.puffs ?? []) { m.removeFromParent(); m.dispose?.(); } tok.puffs = null; for (const [h, ids] of tok.ids) { if (h) { h.remove(ids); added -= ids.length; } else { added -= ids.count; ids.dispose?.(); dropTree(ids); } } tok.ids.length = 0; }   /* a member that draws itself made a Group of instanced meshes a batch (onyro/single.js instancer) with no dispose of its own; taken out of the scene only, three r187 kept each mesh's render objects, buffers and geometry (drop-object.js) */
  let shown = true;
  async function setVisible(on) { on = !!on; if (on === shown) return; shown = on; if (!on) resident = 0; for (const tok of tokens) for (const [h, g] of tok.ids) if (!h) g?.userData?.wholeShow?.(on);   /* a whole wood's meshlet placements leave and come back with it */ if (!lod) { group.visible = on; return; } for (const tok of [...tokens]) { if (!on) { lineOff(tok); for (const [h, ids] of tok.ids) if (h) { h.remove(ids); added -= ids.length; } tok.ids = tok.ids.filter(([h]) => !h); } else { const back = await add(tok.items, true); tok.ids.push(...back.ids); tok.line = back.line ?? null; tokens.delete(back); } } }
  /* a member that draws itself may need a tick (a gaps field writes its placements and sways in its update): g.userData.tick(camera, now), called by the host's frame */
  const api = { group, lod, add, remove, setVisible, update(cam, now) { if (!shown) return; for (const tok of tokens) for (const [h, g] of tok.ids) if (!h) g?.userData?.tick?.(cam, now); }, get visible() { return shown; },
    stats: () => ({ budget: { asked, kept: asked - dropped, wholeCards, resident: Math.round(resident), hard: HARD_TRIS }, errors: errors.slice(0, 8), whole: [...tokens].flatMap((t) => t.ids.map(([h, g]) => (!h ? g?.userData?.lod?.whole?.() : null)).filter(Boolean)), members: Object.fromEntries(by), kinds: S.size, instances: added, instanced: fallback.length, lod: !!lod, ms: Math.round(performance.now() - t0) }),
    dispose() { for (const t of [...tokens]) remove(t); group.removeFromParent();
      for (const key of mine) { const n = (UR.get(key) ?? 1) - 1; if (n > 0) { UR.set(key, n); continue; } UR.delete(key); const pr = S.get(key); S.delete(key); Promise.resolve(pr).then((K) => { if (K?.instance) { if (!S.has(key)) S.set(key, pr); return; } releaseKind(K, lod); }).catch(() => null); }
      mine.clear(); } };
  return api;
}
