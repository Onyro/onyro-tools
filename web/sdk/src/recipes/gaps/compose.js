// THE COMPOSER: where one recipe stops, another grows on top of it or on its tips. A tree on a tower, blossoms on the tips of tendrils, tiny anemones on a fern, moss hanging from an anemone: instance recipes and stack them on each other, as deep as asked. compose(env, host, layers, { depth, seed, tier }) -> { group, update, step, grow, dispose, sockets, fields[] } host { gap: 'gap-tower', preset: 'column-tower', params?, placements? } or a field you made (anything with.sockets(kind) and.group) layer { at: 'tips' | 'top' | 'rim' | 'along' | 'base', WHERE: which socket of the host (every family exposes them, see below) recipe: 'gap-botany-tree' | 'gap-moss-hang' | 'gap-fern' | 'gap-tendrils' | 'gap-bubble-moss' | 'gap-rock' | 'gap-tower' | 'gap-botany-flower' | any core recipe id ('anemone-cone', 'grass'...), preset, params, WHAT, and its dials over the preset density: 0..1 (the share of sockets used, seeded), scale: a number, or 'fit' (the socket's own size x `fit`), fit: 1, align: 'up' (the recipe's own up) | 'world', yaw: 'random' | a number, follow: true (it sways with the host), layers: [...layers on this layer's sockets ] } SOCKETS: field.sockets(kind, { density, seed }) -> [{ p, up, n?, scale, rank, track?: [[strand, v],...] }]. A socket is a place on a recipe's own geometry that the recipe tells you about: tips the ends of its strands / fronds / ledges top the crown: one per object, its size is the radius there rim the edge ring of the top (the lip of a tower, a rock's top bed) along points along its length (the flutes of a tower, the middle of a frond, a face of a rock) base its foot (a ring or the middle on the ground) FOLLOW: sockets of a strand recipe carry `track` (strand, v). The composer reads those points back from the GPU one frame late (a probe kernel, one dispatch for every tracked point of a pool, the same method as the attached lights) and offsets the placed instance by the difference: a tree on a tower top sways with the tower, a flower on a tendril tip nods with it, moss hangs from a moving lip. Mesh hosts (rocks, ferns, trees) are static: their sockets have no track. Attached layers use THEIR OWN type's pipeline (one field per layer per recipe: a thousand attached flowers are one draw call).
import { mulberry, hashSeed, clamp, TAU, v3, N, I, E, C, makeGap, defaultsOfSchema } from './kit.js';
import { createBotany, TREE_SCHEMA, FLOWER_SCHEMA, treeDefaults, flowerDefaults, SPECIES_ORDER, FLOWER_ORDER } from '../botany/index.js';
import { RECIPES, createField } from '../index.js';

let GAPS = {};                                                                      // a page that loads it with a version query would get two copies of the cycle)
export const setGaps = (g) => { GAPS = g; };

// ------------------------------------------------------------------------------------------------ gaps that wrap the other families
const rotY = (yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw); return (p) => [p[0] * c + p[2] * s, p[1], p[2] * c - p[0] * s]; };
function botanyGap(kind) {
  const isTree = kind === 'tree', schema = isTree ? TREE_SCHEMA : FLOWER_SCHEMA, names = isTree ? SPECIES_ORDER : FLOWER_ORDER, defaults = isTree ? treeDefaults : flowerDefaults, key = isTree ? 'species' : 'flower';
  const presets = Object.fromEntries(names.map((n) => [n, { label: n.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()), description: `A ${n.replace(/-/g, ' ')} from the botany family, placed by the composer.`, tags: [n, kind, 'botany'], params: (({ seed, ...p }) => p)(defaults(n)) }]));
  const g = makeGap({ id: 'gap-botany-' + kind, label: isTree ? 'Tree (botany)' : 'Flower (botany)', note: `A botany ${kind} as a gap: put it on top of anything.`, tags: [kind, 'botany', ...(isTree ? ['tree', 'crown', 'canopy', 'trunk'] : ['flower', 'blossom', 'bloom'])], group: 'Trees on top', roles: isTree ? ['tree', 'crown', 'canopy', 'tree-on-top'] : ['flower', 'blossom', 'bloom'], schema, presets,
    create(env, o = {}) {
      const { THREE } = env, P = { ...defaults(o.params?.[key] ?? names[0]), ...(o.params ?? {}) }, placements = o.placements?.length ? o.placements : [{ x: 0, y: 0, z: 0 }], B = env.botany ??= createBotany(env, { tier: o.tier ?? 'desktop' }), group = new THREE.Group();
      const items = placements.map((pl, i) => { const seed = ((o.seed ?? 1) + (hashSeed(String(pl.id ?? i)) % 3)), place = { seed, x: pl.x ?? 0, y: pl.y ?? 0, z: pl.z ?? 0, scale: pl.scale ?? 1, yaw: pl.yaw ?? 0, shadow: pl.shadow !== false, q: o.tier === 'phone' ? 0.5 : undefined }; const item = isTree ? B.tree(P, place) : B.flowers.plant(P, place); group.add(item.group); return { item, pl, place }; });
      const state = { anim: false, on: true, t0: 0, dur: 1.6, g: 1 }, ease = (x) => { x = clamp(x, 0, 1); return 1 - Math.pow(1 - x, 3) * (1 + 1.4 * x); };
      const put = (a, off = [0, 0, 0]) => a.item.setPlace?.({ x: a.place.x + off[0], y: a.place.y + off[1], z: a.place.z + off[2], scale: Math.max(a.place.scale * state.g, 0.02), yaw: a.place.yaw });
      const f = { group, count: items.length, tris: 0, params: P, items,
        update(camera, now) { if (B._gapT !== now) { const dt = B._gapT == null ? 0 : Math.min(Math.max(now - B._gapT, 0), 0.1); B._gapT = now; B.update(camera, dt); } if (state.anim) { const k = clamp((now - state.t0) / Math.max(state.dur, 0.01), 0, 1); state.g = state.on ? ease(k) : 1 - ease(k); for (const a of items) put(a, a.off); if (k >= 1) state.anim = false; } },
        step() {}, grow(on, dur = 1.6, now = 0) { state.on = on; state.t0 = now; state.dur = dur; state.anim = true; state.g = on ? 0.02 : 1; for (const a of items) put(a, a.off); },
        setOffset(i, off) { const a = items[i]; if (a) { a.off = off; put(a, off); } },
        sockets(kind2, opts = {}) { const out = [], rng = mulberry(hashSeed('bg:' + kind2, opts.seed ?? 1)); for (const a of items) { if (opts.density != null && opts.density < 1 && rng() > opts.density) continue; const m = a.item.model ?? {}, s = a.place.scale, R = (m.radius ?? 1) * s, H = (m.height ?? 1) * s; const r3 = rotY(a.place.yaw);
            if (kind2 === 'top') out.push({ p: [a.place.x, a.place.y + H, a.place.z], up: [0, 1, 0], scale: R * 0.4, rank: 0 }); else if (kind2 === 'base') out.push({ p: [a.place.x, a.place.y, a.place.z], up: [0, 1, 0], scale: R, rank: 0 });
            else if (kind2 === 'rim' || kind2 === 'tips') for (let k = 0; k < 6; k++) { const ang = k / 6 * TAU, q = r3([Math.cos(ang) * R * 0.7, H * 0.7, Math.sin(ang) * R * 0.7]); out.push({ p: [a.place.x + q[0], a.place.y + q[1], a.place.z + q[2]], up: [0, 1, 0], n: [Math.cos(ang), 0, Math.sin(ang)], scale: R * 0.15, rank: rng() }); } }
          return out; },
        dispose() { for (const a of items) a.item.dispose?.(); group.removeFromParent(); } };
      return f;
    } });
  g.nominal = (P, env, seed = 1) => { if (!isTree) { return { radius: (P.height ?? 0.6) * 0.35, height: P.height ?? 0.6 }; } const B = env.botany ??= createBotany(env, { tier: 'desktop' }), m = B.model(P, seed); return { radius: m.radius ?? 3, height: m.height ?? 10 }; };
  return g;
}
export const botanyTree = botanyGap('tree'), botanyFlower = botanyGap('flower');

/** any recipe of the recipes core as a gap: placements -> cylinder proxies, one pool; sockets from the proxies (rim, top, base, tips = the ring at the top), static */
export function coreGap(id) {
  const R = RECIPES[id]; if (!R) return null;
  const presets = Object.fromEntries(Object.entries(R.PRESETS ?? {}).map(([n, p]) => [n, { label: n, description: `${R.meta.label}, ${n}`, tags: [n], params: p }]));
  const g = makeGap({ id, label: R.meta.label ?? id, note: R.meta.note ?? '', tags: R.meta.tags ?? [], group: 'Core', roles: R.meta.tags ?? [], schema: R.schema, presets,
    create(env, o = {}) {
      const P = o.params ?? {}, pls = o.placements?.length ? o.placements : [{ x: 0, y: 0, z: 0 }], sc = (pl) => pl.scale ?? 1;
      const proxies = pls.map((pl, i) => ({ id: `${id}-${pl.id ?? i}`, shape: 'cylinder', pos: [pl.x ?? 0, (pl.y ?? 0) + (0.45 * sc(pl)), pl.z ?? 0], radius: 0.28 * sc(pl), height: 0.9 * sc(pl), yaw: pl.yaw }));
      const f = createField(env, id, proxies, { params: P, seed: o.seed ?? 1, tier: o.tier ?? 'desktop', movable: !!o.follow });
      f.sockets = (kind, opts = {}) => { const rng = mulberry(hashSeed('cg:' + kind, opts.seed ?? 1)), out = []; pls.forEach((pl, i) => { const s = sc(pl); if (opts.density != null && opts.density < 1 && rng() > opts.density) return; const base = [pl.x ?? 0, pl.y ?? 0, pl.z ?? 0];
        if (kind === 'top') out.push({ p: [base[0], base[1] + 0.9 * s, base[2]], up: [0, 1, 0], scale: 0.28 * s, rank: 0, host: i }); else if (kind === 'base') out.push({ p: base, up: [0, 1, 0], scale: 0.4 * s, rank: 0, host: i });
        else for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; out.push({ p: [base[0] + Math.cos(a) * 0.3 * s, base[1] + 0.9 * s, base[2] + Math.sin(a) * 0.3 * s], up: [0, 1, 0], n: [Math.cos(a), 0, Math.sin(a)], scale: 0.05 * s, rank: rng(), host: i }); } }); return out; };
      f.count = pls.length; return f;
    } });
  g.nominal = () => ({ radius: 0.28, height: 0.9 });
  return g;
}

/** every gap the composer can place, by id; core recipes resolve on demand */
const cache = new Map();
export function resolveGap(name) {
  if (GAPS[name]) return GAPS[name]; if (name === 'gap-botany-tree') return botanyTree; if (name === 'gap-botany-flower') return botanyFlower;
  if (!cache.has(name)) cache.set(name, coreGap(name)); return cache.get(name);
}
/** nominal size (radius, height) of a recipe with these dials, to fit it to a socket */
export function nominalOf(gap, P, env, seed) {
  if (gap.nominal) return gap.nominal(P, env, seed);
  const id = gap.meta.id;
  if (id === 'gap-tower') return { radius: P.radius * P.waist * P.flare, height: P.height };
  if (id === 'gap-tendrils') return { radius: P.spread, height: P.height };
  if (id === 'gap-moss-hang') return { radius: 1.2, height: P.length };
  if (id === 'gap-bubble-moss') return { radius: P.radius, height: P.height };
  if (id === 'gap-fern') return { radius: P.length * 1.1, height: P.length + (P.kind === 'tree' ? P.trunk : 0) };
  if (id === 'gap-rock') return { radius: P.radius * P.aspect, height: P.height };
  return { radius: 1, height: 1 };
}

// ------------------------------------------------------------------------------------------------ the follower: read tracked strand points back from the GPU, one frame late
export function createFollower(env, pool) {
  const { THREE, TSL, renderer } = env, { Fn, instanceIndex, storage, vec4, float } = TSL, tracks = [];
  let attr = null, out = null, kernel = null, reading = false, frame = 0, built = 0;
  const build = () => {
    const n = Math.max(tracks.length, 1), trk = new Float32Array(n * 4); tracks.forEach((t, i) => trk.set([t[0], t[1], 0, 0], i * 4));
    const tA = new THREE.StorageBufferAttribute(trk, 4); attr = new THREE.StorageBufferAttribute(new Float32Array(n * 4), 4); const T = storage(tA, 'vec4', n).toReadOnly(), W = storage(attr, 'vec4', n);
    kernel = Fn(() => { const k = instanceIndex, t = T.element(k), F = pool.frameAt(t.x.toUint(), t.y); W.element(k).assign(vec4(F.P, 1)); })().compute(n); built = tracks.length; out = null;
  };
  return {
    /** track [[strand (sorted), v], ...]; returns the first index */
    add(list) { const i0 = tracks.length; for (const t of list) tracks.push(t); return i0; },
    step() { if (!tracks.length) return; if (built !== tracks.length) build(); renderer.compute(kernel); frame++; if (!reading && frame % 2 === 0) { reading = true; renderer.getArrayBufferAsync(attr).then((b) => { out = new Float32Array(b); reading = false; }).catch(() => { reading = false; }); } },
    /** mean of tracked points i0..i0+n-1 now, or null before the first read */
    at(i0, n) { if (!out) return null; let x = 0, y = 0, z = 0, c = 0; for (let k = i0; k < i0 + n; k++) { const a = out[k * 4]; if (!Number.isFinite(a)) continue; x += a; y += out[k * 4 + 1]; z += out[k * 4 + 2]; c++; } return c ? [x / c, y / c, z / c] : null; },
    get count() { return tracks.length; },
  };
}

// ------------------------------------------------------------------------------------------------ compose
const AT = ['tips', 'top', 'rim', 'along', 'base', 'cracks'];   /* cracks: a rock's grikes and joints */
export function compose(env, hostSpec, layers = [], opts = {}) {
  const { THREE } = env, depth = opts.depth ?? 3, seed = opts.seed ?? 1, tier = opts.tier ?? 'desktop', group = new THREE.Group(), fields = [], follows = [], rng0 = mulberry(hashSeed('compose', seed)), maxFollow = opts.maxFollow ?? 240;
  group.name = 'gap-compose';
  const hostGap = hostSpec.sockets ? null : resolveGap(hostSpec.gap), host = hostSpec.sockets ? hostSpec : hostGap.create(env, { params: hostGap.preset(hostSpec.preset, hostSpec.params ?? {}), placements: hostSpec.placements, seed, tier, follow: false });
  const external = !!hostSpec.sockets;                                              // a field you made and already added to the scene: the composer only reads its sockets
  if (!external) { group.add(host.group); fields.push({ field: host, level: 0, gap: hostGap?.meta.id ?? 'host', delay: 0 }); }
  const followers = new Map();
  const place = (field, ls, level, path) => {
    if (level >= depth) return;
    ls.forEach((layer, li) => {
      const gap = resolveGap(layer.recipe); if (!gap) { console.warn('compose: unknown recipe', layer.recipe); return; }
      const rng = mulberry(hashSeed(`${path}/${li}`, seed)), P = gap.preset ? gap.preset(layer.preset, layer.params ?? {}) : layer.params ?? {}, socks = (field.sockets?.(layer.at ?? 'top', { density: layer.density ?? 1, seed: seed + li + level * 7 }) ?? []).filter((s) => (!layer.rank || (s.rank >= layer.rank[0] && s.rank <= layer.rank[1])) && (!layer.filter || layer.filter(s))).slice(0, layer.max ?? 600);
      if (!socks.length) return;
      const nominal = nominalOf(gap, P, env, seed), fit = layer.fit ?? 1;
      const pls = socks.map((s, i) => { const k = layer.scale === 'fit' ? clamp((s.scale * fit) / Math.max(nominal.radius, 1e-3), 0.03, 40) : (layer.scale ?? 1) * (layer.scaleVar ? 1 + (rng() * 2 - 1) * layer.scaleVar : 1);
        return { id: `${path}/${li}/${i}`, x: s.p[0], y: s.p[1], z: s.p[2], yaw: typeof layer.yaw === 'number' ? layer.yaw : rng() * TAU, scale: k, up: layer.align === 'world' ? [0, 1, 0] : s.up, anchors: undefined, socket: s }; });
      const wantFollow = layer.follow !== false && field.pool && socks.some((s) => s.track) && pls.length <= maxFollow;
      const child = gap.create(env, { params: P, placements: pls, seed: seed + li + level, tier, follow: wantFollow });
      group.add(child.group); fields.push({ field: child, level: level + 1, gap: gap.meta.id, delay: 0.55 * (level + 1) });
      if (wantFollow && child.setOffset) {
        let fl = followers.get(field); if (!fl) { fl = createFollower(env, field.pool); followers.set(field, fl); }
        pls.forEach((pl, i) => { const t = pl.socket.track; if (!t?.length) return; follows.push({ child, i, fl, i0: fl.add(t), n: t.length, rest: pl.socket.p }); });
      }
      if (layer.layers?.length) place(child, layer.layers, level + 1, `${path}/${li}`);
    });
  };
  place(host, layers, 0, hostSpec.id ?? 'h');
  const api = { group, host, fields, followers, follows, count: fields.length, external, get tris() { return fields.reduce((n, f) => n + (f.field.tris || 0), 0); },
    update(camera, now) { for (const { field } of fields) field.update?.(camera, now); for (const f of follows) { const c = f.fl.at(f.i0, f.n); if (c) f.child.setOffset(f.i, [c[0] - f.rest[0], c[1] - f.rest[1], c[2] - f.rest[2]]); } },
    step(dt) { for (const { field } of fields) field.step?.(dt); for (const fl of followers.values()) fl.step(); },
    grow(on, dur = 1.8, now = 0) { for (const { field, delay } of fields) field.grow?.(on, dur, now + (on ? delay : 0)); },
    sockets: (kind, o) => host.sockets?.(kind, o) ?? [],
    dispose() { for (const { field } of fields) field.dispose?.(); group.removeFromParent(); } };
  void rng0; return api;
}

/** attachOnTop(env, host, recipe, params): the common case: one recipe on the top of a host (a tree on a tower), scaled to fit it, swaying with it */
export function attachOnTop(env, host, recipe, params = {}, opts = {}) {
  return compose(env, host, [{ at: 'top', recipe, preset: opts.preset, params, scale: opts.scale ?? 'fit', fit: opts.fit ?? 1.1, follow: opts.follow !== false, layers: opts.layers }], opts);
}

// ------------------------------------------------------------------------------------------------ combos:
export const COMBOS = {
  'tree-crowned-tower': { label: 'Tree-crowned tower', description: 'A fibre tower with an oak growing out of its top, roots draped over the lip, moss hanging from the flutes and a heap of bubble moss round its foot.', tags: ['tree', 'tower', 'roots', 'moss', 'crown'],
    host: { gap: 'gap-tower', preset: 'column-tower' }, layers: [
      { at: 'top', recipe: 'gap-botany-tree', preset: 'oak', scale: 'fit', fit: 1.05, follow: true },
      { at: 'rim', recipe: 'gap-moss-hang', preset: 'roots', density: 0.1, follow: true },
      { at: 'rim', recipe: 'gap-moss-hang', preset: 'drape', density: 0.28, follow: true, params: { length: 2.6 } },
      { at: 'along', recipe: 'gap-moss-hang', preset: 'beard', density: 0.4, params: { length: 1.6, strands: 8 } },
      { at: 'base', recipe: 'gap-bubble-moss', preset: 'green-carpet', scale: 1.8 }] },
  'tendril-blossoms': { label: 'Tendrils with blossom tips', description: 'Slim teal and copper tendrils, each ending in a flower that nods with it.', tags: ['tendril', 'blossom', 'flower', 'tips'],
    host: { gap: 'gap-tendrils', preset: 'blossom' }, layers: [{ at: 'tips', recipe: 'gap-botany-flower', preset: 'poppy', scale: 1.7, scaleVar: 0.3, follow: true, density: 0.9 }] },
  'fern-anemones': { label: 'Ferns with tiny anemones', description: 'Bracken whose frond tips carry tiny anemones.', tags: ['fern', 'anemone', 'tiny', 'tips'],
    host: { gap: 'gap-fern', preset: 'bracken' }, layers: [{ at: 'tips', recipe: 'anemone-cone', preset: 'tufted', scale: 0.22, scaleVar: 0.3, density: 0.9 }] },
  'anemone-hanging-moss': { label: 'Anemones with hanging moss', description: 'A ring of cone anemones with moss hanging from their rims.', tags: ['anemone', 'moss', 'hanging', 'rim'],
    host: { gap: 'anemone-cone', preset: 'tall' }, layers: [{ at: 'rim', recipe: 'gap-moss-hang', preset: 'drape', density: 0.7, params: { length: 0.5, strands: 5, width: 0.1, thickness: 0.004, tufts: 1, swag: 0 }, scale: 0.4 }] },
  'tower-tendril-crown': { label: 'Tower with a tendril crown', description: 'A fan tower with a clump of tall tendrils growing from its top, and ferns at its foot.', tags: ['tower', 'tendrils', 'crown', 'ferns'],
    host: { gap: 'gap-tower', preset: 'fan-tower' }, layers: [
      { at: 'top', recipe: 'gap-tendrils', preset: 'crooks', scale: 'fit', fit: 0.9, follow: true },
      { at: 'base', recipe: 'gap-fern', preset: 'bracken', scale: 2.4, density: 1 },
      { at: 'rim', recipe: 'gap-moss-hang', preset: 'pearl-strings', density: 0.2, follow: true }] },
  /* a Dales limestone pavement with hart's-tongue and wall-rue in its grikes; the bill places it fitted (rock knobs in its params go to the host) */
  'pavement-ferns': { label: 'Limestone pavement with ferns', description: 'A Dales limestone pavement whose grikes grow hart\'s-tongue and wall-rue: green shuttlecocks of fronds rising out of the cracks between grey clints.', tags: ['limestone', 'pavement', 'clints', 'grikes', 'ferns', 'harts-tongue', 'dales', 'karst'],
    host: { gap: 'gap-rock', preset: 'limestone-pavement' }, layers: [
      { at: 'cracks', recipe: 'gap-fern', preset: 'harts-tongue', density: 0.35, scale: 1.6, scaleVar: 0.35, align: 'world' },
      { at: 'cracks', recipe: 'gap-fern', preset: 'wall-rue', density: 0.3, scale: 1.8, scaleVar: 0.3, align: 'world' }] },
};
/** a combo as a composite, over placements */
export function composeCombo(env, name, opts = {}) {
  const c = COMBOS[name]; if (!c) throw new Error('no such combo: ' + name);
  return compose(env, { ...c.host, placements: opts.placements, params: opts.hostParams }, c.layers, opts);
}

// ------------------------------------------------------------------------------------------------ the composer as a recipe with dials (the lab's Compose section)
const HOSTS = ['gap-tower:wave-tower', 'gap-tower:fan-tower', 'gap-tower:column-tower', 'gap-tower:stub-column', 'gap-tendrils:tall', 'gap-tendrils:blossom', 'gap-fern:bracken', 'gap-fern:tree-fern', 'gap-rock:outcrop', 'gap-rock:pillar', 'gap-rock:limestone-pavement', 'gap-rock:basalt-columns', 'gap-bubble-moss:green-carpet', 'anemone-cone:tall'];
const LAYERS = ['none', 'gap-botany-tree:oak', 'gap-botany-tree:maple', 'gap-botany-tree:olive', 'gap-botany-tree:cypress', 'gap-botany-flower:poppy', 'gap-botany-flower:daisy', 'gap-moss-hang:drape', 'gap-moss-hang:roots', 'gap-moss-hang:beard', 'gap-moss-hang:pearl-strings', 'gap-fern:bracken', 'gap-fern:maidenhair', 'gap-fern:tree-fern', 'gap-fern:harts-tongue', 'gap-fern:wall-rue',
  'gap-tendrils:tall', 'gap-tendrils:crooks', 'gap-tendrils:fill-instance', 'gap-bubble-moss:green-carpet', 'gap-bubble-moss:pearl-moss', 'gap-rock:outcrop', 'gap-tower:stub-column', 'anemone-cone:tufted', 'anemone-cone:tall'];
const layerDials = (n, rec, at, density, scale) => ({
  ['l' + n + 'Recipe']: E(rec, LAYERS, `layer ${n}: what grows (recipe:preset)`, 'layer ' + n, { vary: 0 }), ['l' + n + 'At']: E(at, AT, `layer ${n}: on which socket of the host`, 'layer ' + n, { vary: 0 }),
  ['l' + n + 'Density']: N(density, 0.02, 1, `layer ${n}: the share of the sockets used`, 'layer ' + n, { vary: 0.2 }), ['l' + n + 'Scale']: N(scale, 0.05, 6, `layer ${n}: size (fit = scaled to the socket when 0)`, 'layer ' + n, { vary: 0.2 }),
  ['l' + n + 'Fit']: I(1, 0, 1, `layer ${n}: 1 = scale to fit the socket, 0 = use the size above`, 'layer ' + n, { vary: 0 }) });
export const composeSchema = {
  combo: E('tree-crowned-tower', [...Object.keys(COMBOS), 'custom'], 'a ready-made stack (choosing one fills the layers below)', 'host', { vary: 0 }),
  host: E('gap-tower:column-tower', HOSTS, 'what everything grows on (recipe:preset)', 'host', { vary: 0 }),
  depth: I(3, 1, 4, 'how deep the stacking may go', 'host', { vary: 0 }),
  ...layerDials(1, 'gap-botany-tree:oak', 'top', 1, 1), ...layerDials(2, 'gap-moss-hang:roots', 'rim', 0.12, 1), ...layerDials(3, 'gap-bubble-moss:green-carpet', 'base', 1, 1.8),
};
const splitId = (s) => { const [g, p] = String(s).split(':'); return { gap: g, preset: p }; };
/** the layers of a params object (the dials above) */
export function layersOf(P) {
  const out = [];
  for (const n of [1, 2, 3]) { const r = P['l' + n + 'Recipe']; if (!r || r === 'none') continue; const { gap, preset } = splitId(r), fit = P['l' + n + 'Fit'] === 1; out.push({ at: P['l' + n + 'At'], recipe: gap, preset, density: P['l' + n + 'Density'], scale: fit ? 'fit' : P['l' + n + 'Scale'], fit: fit ? P['l' + n + 'Scale'] : 1, follow: true }); }
  return out;
}
/** the dials a combo sets */
export function paramsOfCombo(name) {
  const c = COMBOS[name]; if (!c) return {};
  const P = { combo: name, host: `${c.host.gap}:${c.host.preset}` };
  c.layers.slice(0, 3).forEach((l, i) => { const n = i + 1; Object.assign(P, { ['l' + n + 'Recipe']: `${l.recipe}:${l.preset}`, ['l' + n + 'At']: l.at, ['l' + n + 'Density']: l.density ?? 1, ['l' + n + 'Scale']: l.scale === 'fit' ? (l.fit ?? 1) : (l.scale ?? 1), ['l' + n + 'Fit']: l.scale === 'fit' ? 1 : 0 }); });
  for (let n = c.layers.length + 1; n <= 3; n++) P['l' + n + 'Recipe'] = 'none';
  return P;
}
export const composer = makeGap({
  id: 'gap-compose', label: 'Compose', note: 'Stack recipes: a host and up to three layers that grow on its tips, top, rim, sides or foot.', tags: ['compose', 'stack', 'attach', 'tree on top', 'tips', 'layers'], group: 'Compose', roles: ['compose', 'stack', 'composite'],
  schema: composeSchema, presets: Object.fromEntries(Object.entries(COMBOS).map(([k, c]) => [k, { label: c.label, description: c.description, tags: c.tags, params: paramsOfCombo(k) }])),
  create(env, o = {}) {
    const raw = o.params ?? {}, P = composer.validate({ ...paramsOfCombo(raw.combo ?? 'tree-crowned-tower'), ...raw }), { gap, preset } = splitId(P.host), hg = resolveGap(gap);
    const hostParams = hg ? Object.fromEntries(Object.entries(raw).filter(([k]) => !(k in composeSchema) && k in hg.schema)) : {};   /* a fitted host: knobs of the host's own schema pass through (the bill fits a pavement's colours) */
    const f = compose(env, { gap, preset, params: hostParams, placements: o.placements }, layersOf(P), { depth: P.depth, seed: o.seed ?? 1, tier: o.tier });
    f.params = P; return f;
  } });
void v3; void C; void defaultsOfSchema;
export default composer;
