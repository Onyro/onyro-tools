// One material per material type, shared by every house (cached per TSL instance).
import { surfaceMaterial, TYPES } from '../../../shaders/villa-surfaces.js';
import { glassMaterials, uniforms as glassUniforms } from '../../../shaders/villa-glass.js';
import { waterMaterial } from '../../../shaders/villa-water.js';
import { lightMaterial } from '../../../shaders/villa-lamp.js';
import { blocksMaterial } from '../../../shaders/villa-blocks.js';
import { libraryMaterial, CATALOG } from '../../../shaders/materials.js';
// which library material each bucket key draws with, from the knobs
const WALL = { render: 'render-white-silicone', concrete: 'concrete-board-formed', panel: 'concrete-fair-faced', brick: 'brick-glazed-white', stone: 'stone-limestone', timber: 'thermo-ash-cladding' };
const FLOORLIB = { oak: 'oak-white-rift', stone: 'stone-limestone', terrazzo: 'terrazzo', concrete: 'concrete-polished' };
export function libFor(key, k) {
  const wall = k.wallMaterial && k.wallMaterial !== 'auto' ? k.wallMaterial : WALL[k.wallMat] || 'render-white-silicone';
  const slab = k.slabMaterial && k.slabMaterial !== 'auto' ? k.slabMaterial : k.slabMat === 'wall' ? wall : WALL[k.slabMat] || wall;
  if (key === k.wallMat || key === 'fin') return wall;
  if (key === '_slab') return slab;
  switch (key) {
    case 'render': case 'concrete': case 'panel': case 'brick': return WALL[key];
    case 'stone': return k.trimMaterial || 'stone-limestone';
    case 'timber': return k.deckMaterial || 'teak-decking';
    case 'paving': return k.pavingMaterial || 'stone-limestone';
    case 'trim': return k.trimMaterial || 'stone-limestone';
    case 'tile': return 'mosaic-glass';
    case 'floor': return k.floorMaterial && k.floorMaterial !== 'auto' ? k.floorMaterial : FLOORLIB[k.floorMat] || 'oak-white-rift';
    case 'plaster': case 'trimInt': return 'paint-matte';
    case 'cabinet': return k.joineryMaterial || 'lacquer-matte';
    case 'worktop': return k.worktopMaterial || 'marble-calacatta';
    case 'tileInt': return k.bathTileMaterial || 'porcelain-large-format';
    case 'timberInt': return 'oak-white-rift';
    case 'metalInt': return 'steel-stainless-brushed';
    case 'mirror': return 'mirror-antique';
    case 'fabric': return 'fabric-linen';
  }
  return null;
}
const INTERIOR = new Set(['floor', 'plaster', 'trimInt', 'cabinet', 'worktop', 'tileInt', 'timberInt', 'metalInt', 'mirror', 'fabric']);
const cache = new WeakMap();
export function materials(THREE, TSL) {
  let M = cache.get(TSL); if (M) return M;
  const surf = {}; for (const t of TYPES) surf[t] = surfaceMaterial(THREE, TSL, t);
  const glass = glassMaterials(THREE, TSL), water = waterMaterial(THREE, TSL), light = lightMaterial(THREE, TSL), blocks = blocksMaterial(THREE, TSL);
  const clay = new THREE.MeshStandardNodeMaterial({ color: 0x8e8c88, roughness: 0.92 }); clay.name = 'villa-clay';
  M = {
    surf, glass, water, light, blocks, clay, glassU: glassUniforms(THREE, TSL),
    get(key, k, glassMode = 'dark') {
      if (key.startsWith('g:')) { const id = key.slice(2).split('#')[0]; return id === 'light' ? light : libraryMaterial(THREE, TSL, id, { use: 'ext', map: 'uv' }); }
      const lib = libFor(key, k); if (lib) return libraryMaterial(THREE, TSL, lib, { use: INTERIOR.has(key) ? 'int' : 'ext', map: key === 'fin' ? 'box' : 'uv', floor: key === 'floor' });   /* the floor finish knobs (materials.js floorUniforms) */
      if (key === 'fin') return surf[k.wallMat] || surf.render;
      if (surf[key]) return surf[key];
      if (key === 'metal') return glass.metal;
      if (key === 'glass') return glassMode === 'clear' ? glass.clear : glass.dark;
      if (key === 'glassSolid') return glass.solid;
      if (key === 'water') return water;
      if (key === 'light') return light;
      if (key === 'vc') return blocks;
      return surf.render;
    },
    all() { return [...Object.values(surf), ...Object.values(glass), water, light, blocks]; },
  };
  cache.set(TSL, M); return M;
}
export const FLOOR = { oak: ['#b08458', 0], stone: ['#cdc7bb', 1], terrazzo: ['#e2ddd3', 2], concrete: ['#a8a6a1', 3] };
export const ROOFK = { membrane: 0, tile: 1, slate: 2, metal: 3 };
// colour (hex) and sub-kind for a bucket key, from the knobs
const toLin = h => { const n = parseInt(String(h).replace('#', ''), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255].map(c => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)); };
const toHex = l => '#' + l.map(c => Math.round(255 * Math.min(1, Math.max(0, c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055)))).map(v => v.toString(16).padStart(2, '0')).join('');
const ratio = (h, d) => { const a = toLin(h), b = toLin(d); return toHex(a.map((x, i) => Math.min(1, x / Math.max(0.02, b[i])))); };
export function tintFor(key, k) {
  if (key.startsWith('g:')) { const [id, hx] = key.slice(2).split('#'); return hx && CATALOG[id]?.paint ? ratio('#' + hx, CATALOG[id].knobs?.tone?.default || '#f0eee8') : '#ffffff'; }
  const lib = libFor(key, k);
  if (lib) { const s = CATALOG[lib];
    if (!s.paint) return '#ffffff';
    if (key === k.wallMat || key === 'fin') return ['concrete', 'panel'].includes(k.wallMat) ? ratio(k.concreteTone, '#b9b4aa') : ratio(k.wallColour, '#f2f0ea');
    if (key === 'tile') return ratio(k.poolTile, '#5aa3b6');
    return '#ffffff'; }
  const wallKnob = k.wallMat === 'concrete' || k.wallMat === 'panel' ? k.concreteTone : k.wallMat === 'stone' ? mixHex('#b9ab92', k.wallColour) : k.wallColour;
  switch (key) {
    case 'render': case 'brick': return k.wallColour;
    case 'concrete': case 'panel': return k.concreteTone;
    case 'stone': return k.wallMat === 'stone' ? mixHex('#b9ab92', k.wallColour) : '#bdb4a4';
    case 'timber': return k.wallMat === 'timber' ? k.wallColour : '#8f6a46';
    case 'fin': return wallKnob;
    case 'paving': return k.paving;
    case 'trim': return k.trimColour;
    case 'tile': case 'water': return k.poolTile;
    case 'roof': return k.roofColour;
    case 'glass': case 'glassSolid': return k.glassTint;
    case 'plaster': return '#efece6';
    case 'floor': return (FLOOR[k.floorMat] || FLOOR.oak)[0];
    case 'cabinet': return k.programme === 'office' ? '#d9d6cf' : '#e7e3db';
    case 'worktop': return '#cfccc5';
    case 'white': return '#f2f2f0';
    case 'dark': return '#1c1b1a';
    case 'metalInt': return '#8d8d8d';
    case 'timberInt': return '#a67c55';
    case 'trimInt': return '#ebe8e1';
    case 'tileInt': return '#e8e6e1';
    case 'fabric': return k.programme === 'office' ? '#b9b6ae' : '#e9e3d6';
    case 'mirror': return '#d8dadc';
    default: return '#ffffff';
  }
}
export function kindFor(key, k) { if (key === 'floor') return (FLOOR[k.floorMat] || FLOOR.oak)[1]; if (key === 'roof') return ROOFK[k.roofMat] ?? 0; return 0; }
function mixHex(a, b) { const p = h => parseInt(h.slice(1), 16), x = p(a), y = p(b); const c = s => Math.round(((x >> s & 255) + (y >> s & 255)) / 2); return '#' + ((c(16) << 16) | (c(8) << 8) | c(0)).toString(16).padStart(6, '0'); }
export function kelvin(K) { // approximate black-body colour (sRGB 0..1)
  const t = K / 100; let r, g, b;
  if (t <= 66) { r = 255; g = 99.47 * Math.log(t) - 161.12; b = t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04; }
  else { r = 329.7 * Math.pow(t - 60, -0.1332); g = 288.12 * Math.pow(t - 60, -0.0755); b = 255; }
  const c = v => Math.min(1, Math.max(0, v / 255)); return [c(r), c(g), c(b)];
}
