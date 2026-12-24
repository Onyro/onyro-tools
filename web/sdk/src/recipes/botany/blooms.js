// Flowers for close-ups: every species as data plus a head builder, all heads in the petal mesh (petals.js, petalmat.js), leaves in the card mesh. Two draw calls per plant model. buildBloom(spec, seed, { q, lod: 'full' | 'cheap', wilt: 0..1, bloom }) -> { leaf, petal, height, crown, headPos, radius, stats } buildHanging(spec, seed, o) racemes and trailing stems that hang from a point (wisteria, flowering ivy, clematis) -> the same shape, the model's origin is the anchor and it hangs to -y buildBouquet(mix, seed, o) a vase of cut flowers for a table The heads (HEADS): cup (poppy, tulip, buttercup, clematis), rose (a spiral of layered petals), peony (guards round a dome of ruffled petaloids), composite (daisy, sunflower, cosmos, cornflower: rays round a phyllotaxis disc), bells (foxglove, bluebell), spike (lavender, foxtail lily), globe (allium, the pom-poms), umbel (cow parsley, Queen Anne's lace: rays of umbellets), clover, mophead (hydrangea), cyme (forget-me-not), orchid, raceme (wisteria). Garden masses: plume (a grass's feathery panicle: the spike's florets on short branches of a nodding axis; pampas, feather grass), topiary (a clipped form, ball, cone, column or tiers, covered in leaf sprigs over a dark core: the mophead's florets as leaves), shrub (a loose leafy mound studded with small heads of another type: the shrub rose). Heather: the shrub again, a low rounded cushion of fine scale-leaf sprigs studded with short upright SPIKES of tiny florets on their own wiry shoots (h.bloom a spike or bells head: the shrub gives it a stalk, h.upright how far the shoots stand up): ling (Calluna), bell heather (Erica cinerea) and winter heather (spent rust spikes) as its varieties. Every head can be a bud (closed, static), opens with the per-instance bloom of the shader, and wilts (o.wilt: petals droop, brown, some fall, the head nods).
import { mulberry, hashSeed, TAU, RAD, clamp, lerp, norm, cross, add, sub, mul, dot, rot, perp, hex, mix3, GOLDEN, smooth } from './math.js';
import { MeshBuilder } from './meshbuild.js';
import { defineShape, shapeId, FAMILY, CAT, SHAPES } from './shapes.js';
import { cardCode } from './build.js';
import { clumpBlooms } from '../grass-clumps.js';
import { PERENNIALS, PERENNIAL_ORDER, ENHANCE } from './perennials.js';
import { COUNTRY_FLORA } from './countryside-flora.js';   /* the countryside's herbs and wildflowers, varieties of ours */
import { FLOWER_FORMS, defineFormRows } from './forms2.js';   /* the new shapes of flowers we had */
import { PetalBuilder, PETALS, definePetal, petalId, addPetal, addFloret, addDisc, addRod, addBall, addLathe, addBlade, KIND } from './petals.js';

// ------------------------------------------------------------------------------------------------ petal rows (colours sRGB; the vertex colour is the body colour, the rows add the rest)
definePetal('stem', { veinN: 9, veinStr: 0.25, trans: 0, sheen: 0.1, rough: 0.6 });
definePetal('solid', { veinN: 0, veinStr: 0, trans: 0, sheen: 0.1, rough: 0.55 });
definePetal('pod', { veinN: 10, veinStr: 0.55, trans: 0, sheen: 0.2, rough: 0.5 });
definePetal('glaze', { veinN: 0, veinStr: 0, trans: 0, sheen: 0.5, rough: 0.28 });
definePetal('sepal', { w: 0.3, peak: 0.35, b1: 0.7, b2: 1.4, veinN: 5, veinStr: 0.25, vein: '#5c8040', trans: 0.35, sheen: 0.1, rough: 0.6, under: '#9ab880', underMix: 0.3 });
definePetal('phyllary', { w: 0.28, peak: 0.3, b1: 0.6, b2: 1.6, veinN: 3, veinStr: 0.3, vein: '#9fbf70', trans: 0.3, sheen: 0.1, rough: 0.65, edge: '#3a4a20', edgeW: 0.012 });
definePetal('poppy', { w: 0.74, peak: 0.62, b1: 0.6, b2: 0.3, notch: 0.02, veinN: 22, veinStr: 0.16, vein: '#a80c10', tip: '#ff5a32', tipMix: 0.32, blotch: '#0d0507', blotchSize: 0.23, crinkle: 0.55, trans: 1.25, sheen: 0.2, rough: 0.62, rIn: 0.78, nPet: 4, under: '#ffd0c0', underMix: 0.12 });
definePetal('poppy-stigma', { w: 0.5, rIn: 0.12, nPet: 9, veinN: 0, trans: 0.1, sheen: 0.1, rough: 0.6, throat: '#2c1c34', throatSize: 0.35 });
definePetal('rose', { w: 0.6, peak: 0.66, b1: 0.62, b2: 0.26, notch: 0.012, veinN: 14, veinStr: 0.14, vein: '#8a0a22', tip: '#f05878', tipMix: 0.18, throat: '#f8d060', throatSize: 0.06, crinkle: 0.08, trans: 0.6, sheen: 0.65, rough: 0.6, rIn: 0.82, nPet: 5, under: '#ffd8e0', underMix: 0.1 });
definePetal('tulip', { w: 0.42, peak: 0.6, b1: 0.75, b2: 0.55, veinN: 18, veinStr: 0.16, vein: '#9a1018', tip: '#ff6070', tipMix: 0.2, throat: '#f6d030', throatSize: 0.14, blotch: '#2a2412', blotchSize: 0.07, crinkle: 0.04, trans: 0.65, sheen: 0.25, rough: 0.34, rIn: 0.7, nPet: 6, under: '#f0a0a0', underMix: 0.18 });
definePetal('buttercup', { w: 0.55, peak: 0.62, b1: 0.55, b2: 0.35, veinN: 12, veinStr: 0.12, vein: '#e0a010', throat: '#e8b818', throatSize: 0.2, crinkle: 0.02, trans: 0.75, sheen: 0.35, rough: 0.12, rIn: 0.8, nPet: 5 });
definePetal('daisy-ray', { w: 0.13, peak: 0.55, b1: 0.4, b2: 0.35, teeth: 3, toothD: 0.035, veinN: 4, veinStr: 0.12, vein: '#e4e8e8', crinkle: 0.03, trans: 0.95, sheen: 0.15, rough: 0.55, under: '#f4e8ec', underMix: 0.35 });
definePetal('daisy-disc', { veinN: 9, tip: '#f8c818', tipMix: 0.22, throat: '#c8c040', throatSize: 0.22, blotch: '#e8a812', trans: 0, sheen: 0.1, rough: 0.7 });
definePetal('daisy-far', { rIn: 0.12, nPet: 24, throat: '#f2c020', throatSize: 0.36, trans: 0.7, sheen: 0.1, rough: 0.6 });
definePetal('sunflower-ray', { w: 0.2, peak: 0.45, b1: 0.6, b2: 1.1, veinN: 9, veinStr: 0.22, vein: '#d08008', tip: '#ffd23c', tipMix: 0.25, crinkle: 0.08, trans: 1.0, sheen: 0.15, rough: 0.55, under: '#e8b030', underMix: 0.2 });
definePetal('sunflower-disc', { veinN: 12, tip: '#d09020', tipMix: 0.24, throat: '#7a7a30', throatSize: 0.2, blotch: '#8a6030', trans: 0, sheen: 0.1, rough: 0.8 });
definePetal('sunflower-far', { rIn: 0.18, nPet: 21, throat: '#3a2210', throatSize: 0.48, trans: 0.7, sheen: 0.1, rough: 0.6 });
definePetal('cosmos-ray', { w: 0.42, peak: 0.72, b1: 0.85, b2: 0.3, teeth: 3, toothD: 0.07, veinN: 9, veinStr: 0.3, vein: '#b8306e', throat: '#a81e5c', throatSize: 0.16, crinkle: 0.05, trans: 1.05, sheen: 0.25, rough: 0.5, under: '#f8c8dc', underMix: 0.25 });
definePetal('cosmos-disc', { veinN: 6, tip: '#f8c020', tipMix: 0.4, throat: '#d8a018', throatSize: 0.3, blotch: '#e0a010', trans: 0, rough: 0.7 });
definePetal('cosmos-far', { rIn: 0.4, nPet: 8, throat: '#f2c020', throatSize: 0.22, trans: 0.8 });
definePetal('cornflower-ray', { w: 0.34, peak: 0.86, b1: 1.5, b2: 0.25, teeth: 5, toothD: 0.32, veinN: 6, veinStr: 0.35, vein: '#1a2a90', tip: '#5a7aff', tipMix: 0.25, crinkle: 0.06, trans: 0.95, sheen: 0.2, rough: 0.5 });
definePetal('cornflower-inner', { rIn: 0.18, nPet: 5, throat: '#28186a', throatSize: 0.4, trans: 0.6, rough: 0.55 });
definePetal('cornflower-far', { rIn: 0.3, nPet: 8, teeth: 0, throat: '#3a2a90', throatSize: 0.32, trans: 0.8 });
definePetal('peony-guard', { w: 0.7, peak: 0.66, b1: 0.6, b2: 0.3, notch: 0.05, veinN: 18, veinStr: 0.1, vein: '#c05878', tip: '#fbd8e2', tipMix: 0.35, crinkle: 0.12, trans: 0.75, sheen: 0.4, rough: 0.6, rIn: 0.85, nPet: 6, under: '#f8d8e0', underMix: 0.2 });
definePetal('peony-inner', { w: 0.42, peak: 0.6, b1: 0.6, b2: 0.35, notch: 0.08, teeth: 3, toothD: 0.05, veinN: 10, veinStr: 0.08, vein: '#c05878', tip: '#fde4ec', tipMix: 0.3, edge: '#fff0f4', edgeW: 0.018, crinkle: 0.2, trans: 0.7, sheen: 0.35, rough: 0.6 });
definePetal('hydrangea', { rIn: 0.76, nPet: 4, notch: 0.05, veinN: 6, veinStr: 0.15, vein: '#5a6ac0', throat: '#e8eaf8', throatSize: 0.16, tip: '#a8b8f0', tipMix: 0.25, trans: 0.85, sheen: 0.2, rough: 0.55 });
definePetal('forget-me-not', { rIn: 0.8, nPet: 5, veinN: 4, veinStr: 0.12, vein: '#4a7ad0', blotch: '#fbfbf2', blotchSize: 0.36, throat: '#f8d030', throatSize: 0.2, trans: 0.85, sheen: 0.15, rough: 0.5 });
definePetal('bluebell', { w: 0.24, peak: 0.55, b1: 0.6, b2: 0.8, veinN: 3, veinStr: 0.2, vein: '#30388a', tip: '#6878e8', tipMix: 0.2, crinkle: 0.02, trans: 0.75, sheen: 0.3, rough: 0.45, rIn: 0.3, nPet: 6, under: '#5a62c8', underMix: 0.1 });
definePetal('foxglove', { w: 0.5, peak: 0.72, b1: 0.6, b2: 0.38, veinN: 8, veinStr: 0.18, vein: '#8a3a88', tip: '#d880c8', tipMix: 0.15, spot: '#4a0a3a', spotAmt: 0.55, spotScale: 1.3, throat: '#f8eef4', throatSize: 0.55, crinkle: 0.03, trans: 0.7, sheen: 0.25, rough: 0.5, under: '#c060b0', underMix: 0.0, edge: '#fbeaf6', edgeW: 0.035 });
definePetal('lavender', { rIn: 0.4, nPet: 5, veinN: 0, throat: '#5a3a9a', throatSize: 0.25, trans: 0.6, sheen: 0.1, rough: 0.6 });
definePetal('allium', { rIn: 0.16, nPet: 6, veinN: 2, veinStr: 0.4, vein: '#5a2aa0', throat: '#d8c0f8', throatSize: 0.18, trans: 0.75, sheen: 0.25, rough: 0.5 });
definePetal('umbellifer', { rIn: 0.58, nPet: 5, notch: 0.22, veinN: 0, throat: '#e8eccc', throatSize: 0.22, trans: 0.85, sheen: 0.1, rough: 0.6 });
definePetal('umbellifer-dark', { rIn: 0.58, nPet: 5, notch: 0.2, throat: '#3a1a30', throatSize: 0.4, trans: 0.4 });
definePetal('clover', { w: 0.16, peak: 0.7, b1: 1.2, b2: 0.5, veinN: 2, veinStr: 0.15, vein: '#a04078', throat: '#f4e0ec', throatSize: 0.45, tip: '#d070a8', tipMix: 0.2, trans: 0.75, sheen: 0.15, rough: 0.55, rIn: 0.3, nPet: 9 });
definePetal('clematis', { w: 0.4, peak: 0.5, b1: 0.65, b2: 1.1, veinN: 12, veinStr: 0.22, vein: '#c8a0f0', tip: '#7a48c0', tipMix: 0.15, crinkle: 0.06, trans: 0.75, sheen: 0.35, rough: 0.5, rIn: 0.5, nPet: 4, under: '#b8a0d0', underMix: 0.35 });
definePetal('orchid-petal', { w: 0.56, peak: 0.6, b1: 0.6, b2: 0.38, veinN: 14, veinStr: 0.18, vein: '#d070b0', crinkle: 0.015, trans: 0.55, sheen: 0.45, rough: 0.35, under: '#f8f0f4', underMix: 0.2 });
definePetal('orchid-sepal', { w: 0.32, peak: 0.55, b1: 0.6, b2: 0.6, veinN: 9, veinStr: 0.14, vein: '#d070b0', crinkle: 0.01, trans: 0.55, sheen: 0.4, rough: 0.35 });
definePetal('orchid-lip', { w: 0.46, peak: 0.72, b1: 0.9, b2: 0.35, notch: 0.12, veinN: 10, veinStr: 0.35, vein: '#8a0a4a', tip: '#d02a78', tipMix: 0.6, throat: '#f8d040', throatSize: 0.3, spot: '#a01050', spotAmt: 0.5, spotScale: 2.2, trans: 0.4, sheen: 0.5, rough: 0.35 });
definePetal('wisteria-banner', { w: 0.56, peak: 0.6, b1: 0.6, b2: 0.35, notch: 0.06, veinN: 10, veinStr: 0.2, vein: '#7a5ac8', throat: '#f0f0c0', throatSize: 0.18, blotch: '#e8e070', blotchSize: 0.1, trans: 0.95, sheen: 0.2, rough: 0.5, rIn: 0.6, nPet: 3 });
definePetal('wisteria-keel', { w: 0.42, peak: 0.6, b1: 0.6, b2: 0.5, veinN: 4, veinStr: 0.12, vein: '#6a4ab8', tip: '#8a6ad8', tipMix: 0.3, trans: 0.9, sheen: 0.2, rough: 0.5 });
definePetal('geranium', { rIn: 0.74, nPet: 5, notch: 0.04, veinN: 5, veinStr: 0.3, vein: '#a8101c', throat: '#fff0e8', throatSize: 0.12, tip: '#ff4a3a', tipMix: 0.2, trans: 0.9, sheen: 0.2, rough: 0.5 });
definePetal('gypsophila', { rIn: 0.72, nPet: 5, notch: 0.15, veinN: 0, throat: '#f0f0e0', throatSize: 0.2, trans: 0.8, rough: 0.6 });
definePetal('toadflax', { rIn: 0.45, nPet: 5, veinN: 3, veinStr: 0.35, vein: '#7a50b0', throat: '#f8d838', throatSize: 0.22, trans: 0.85, rough: 0.55 });
definePetal('cheap-cup', { rIn: 0.78, nPet: 5, trans: 0.8, rough: 0.5 });
// garden masses: a foxtail lily's six-pointed star with a warm eye, a grass plume's hairy spikelet (a fine star that glows against the light), a box or yew sprig (small glossy leaves round a twig), a rose bush's leaf spray
definePetal('eremurus', { rIn: 0.3, nPet: 6, veinN: 1, veinStr: 0.3, vein: '#c06a28', throat: '#e07a30', throatSize: 0.2, tip: '#ffd8b0', tipMix: 0.12, trans: 0.95, sheen: 0.2, rough: 0.55 });
definePetal('plume', { rIn: 0.07, nPet: 11, veinN: 0, throat: '#fffaf0', throatSize: 0.3, tip: '#fffdf6', tipMix: 0.35, trans: 1.35, sheen: 0.4, rough: 0.6 });
/* a cereal's grain in its husk (wheat, barley, oats): two broad overlapping scales round a pale eye, plump and a little glossy (grass-clumps.js panicle.petal) */
definePetal('grain', { rIn: 0.78, nPet: 2, veinN: 3, vein: '#8a7a40', veinStr: 0.25, throat: '#fff6d8', throatSize: 0.35, tip: '#fffbe8', tipMix: 0.15, trans: 0.45, sheen: 0.35, rough: 0.5 });
definePetal('box', { rIn: 0.34, nPet: 6, notch: 0, veinN: 1, veinStr: 0.2, vein: '#1c3214', throat: '#1a2c12', throatSize: 0.24, tip: '#9ab860', tipMix: 0.18, trans: 0.3, sheen: 0.45, rough: 0.42 });
definePetal('shrubleaf', { rIn: 0.3, nPet: 5, notch: 0.03, veinN: 2, veinStr: 0.25, vein: '#24401c', throat: '#22381a', throatSize: 0.2, tip: '#7a9a50', tipMix: 0.15, trans: 0.4, sheen: 0.35, rough: 0.5 });
// the studio species: crease and tipCurl are the geometry defaults of a row's petals (petals.js)
definePetal('muscari', { w: 0.5, peak: 0.55, b1: 0.6, b2: 0.7, veinN: 5, veinStr: 0.15, vein: '#1a2a80', tip: '#2a3aa8', tipMix: 0.3, edge: '#eef2ff', edgeW: 0.07, crinkle: 0.01, trans: 0.7, sheen: 0.35, rough: 0.4, rIn: 0.6, nPet: 6, under: '#3848b0', underMix: 0.2, crease: 0, tipCurl: 0 });
definePetal('lupin-banner', { w: 0.62, peak: 0.6, b1: 0.6, b2: 0.35, notch: 0.05, veinN: 9, veinStr: 0.18, vein: '#4a3aa0', throat: '#f4f0fa', throatSize: 0.3, blotch: '#f8f6ff', blotchSize: 0.16, trans: 0.95, sheen: 0.25, rough: 0.5, crease: 0.3, tipCurl: 0.3 });
definePetal('lupin-keel', { w: 0.45, peak: 0.55, b1: 0.6, b2: 0.5, veinN: 4, veinStr: 0.12, vein: '#4a3aa0', tip: '#6a5ad8', tipMix: 0.3, trans: 0.9, sheen: 0.2, rough: 0.5, crease: 0.2, tipCurl: 0 });
definePetal('gerbera-ray', { w: 0.15, peak: 0.6, b1: 0.6, b2: 0.42, notch: 0.035, veinN: 5, veinStr: 0.16, vein: '#c0400a', tip: '#ffa040', tipMix: 0.35, throat: '#c84a10', throatSize: 0.18, crinkle: 0.02, trans: 1.15, sheen: 0.3, rough: 0.45, under: '#f0a070', underMix: 0.3, crease: 0.42, tipCurl: 0.3 });
definePetal('gerbera-inner', { w: 0.11, peak: 0.6, b1: 0.6, b2: 0.5, notch: 0.05, veinN: 3, veinStr: 0.12, vein: '#b0500a', tip: '#ffc040', tipMix: 0.45, trans: 1.0, sheen: 0.2, rough: 0.5, crease: 0.3, tipCurl: 0.15 });
definePetal('gerbera-disc', { veinN: 10, tip: '#f07a18', tipMix: 0.32, throat: '#160a06', throatSize: 0.42, blotch: '#4a1206', trans: 0, sheen: 0.15, rough: 0.7 });
definePetal('gerbera-far', { rIn: 0.18, nPet: 26, throat: '#2a0e06', throatSize: 0.42, trans: 0.8, sheen: 0.1, rough: 0.6 });
definePetal('lily', { w: 0.22, peak: 0.42, b1: 0.62, b2: 0.75, veinN: 7, veinStr: 0.2, vein: '#5a34b0', tip: '#6a90ff', tipMix: 0.72, throat: '#5a2aa8', throatSize: 0.14, spot: '#2a0a40', spotAmt: 0.22, spotScale: 1.6, crinkle: 0.025, trans: 1.25, sheen: 0.4, rough: 0.42, under: '#a080e0', underMix: 0.25, crease: 0.4, tipCurl: 0.7 });
definePetal('radiosa', { w: 0.62, peak: 0.6, b1: 0.6, b2: 0.38, notch: 0.02, veinN: 16, veinStr: 0.14, vein: '#5a2aa8', tip: '#c8a0ff', tipMix: 0.4, throat: '#3a1470', throatSize: 0.12, crinkle: 0.06, trans: 1.45, sheen: 0.35, rough: 0.5, under: '#b090e8', underMix: 0.2, crease: 0.18, tipCurl: 0.25 });
definePetal('bead', { veinN: 0, trans: 0.3, sheen: 0.7, rough: 0.25 });
// leaves are sheets too (petal shader): one draw call per plant, and the sun shines green through them. w = half width / length, slant > 0 = pinnate veins with a midrib
const LEAF = (o) => ({ leaf: 1, trans: 0.55, sheen: 0.06, rough: 0.78, veinStr: 0.13, vein: '#a8c488', tip: '#9ab860', tipMix: 0.12, under: '#98b088', underMix: 0.3, crinkle: 0.02, ...o });
definePetal('leaf-strap', LEAF({ w: 0.06, peak: 0.3, b1: 0.45, b2: 1.25, veinN: 14, veinStr: 0.14, tip: '#b8b060', tipMix: 0.22 }));
definePetal('leaf-linear', LEAF({ w: 0.04, peak: 0.25, b1: 0.4, b2: 1.6, veinN: 6, veinStr: 0.1, tip: '#8aa070', tipMix: 0.3 }));
definePetal('leaf-lance', LEAF({ w: 0.14, peak: 0.42, b1: 0.8, b2: 1.3, serr: 0.04, slant: 1.2, veinN: 9 }));
definePetal('leaf-ovate', LEAF({ w: 0.32, peak: 0.4, b1: 0.6, b2: 1.0, serr: 0.08, slant: 1.1, veinN: 8, veinStr: 0.3 }));
definePetal('leaf-heart', LEAF({ w: 0.4, peak: 0.28, b1: 0.35, b2: 1.2, serr: 0.07, slant: 1.0, veinN: 7, veinStr: 0.32, crinkle: 0.05 }));
definePetal('leaf-leaflet', LEAF({ w: 0.3, peak: 0.45, b1: 0.7, b2: 1.0, serr: 0.14, slant: 1.2, veinN: 7, veinStr: 0.28, vein: '#a8c080', under: '#8aa070' }));
definePetal('leaf-orchid', LEAF({ w: 0.22, peak: 0.55, b1: 0.45, b2: 0.55, veinN: 14, veinStr: 0.06, trans: 0.25, sheen: 0.3, rough: 0.28 }));
definePetal('leaf-spoon', LEAF({ w: 0.22, peak: 0.72, b1: 1.1, b2: 0.6, serr: 0.06, slant: 1.0, veinN: 6 }));
definePetal('leaf-poppy', LEAF({ w: 0.22, peak: 0.55, b1: 0.9, b2: 0.9, lobes: 5, lobeDepth: 0.55, serr: 0.05, slant: 1.3, veinN: 6, veinStr: 0.12, under: '#8aa070', crinkle: 0.04 }));
definePetal('leaf-round', LEAF({ w: 0.48, peak: 0.5, b1: 0.5, b2: 0.55, slant: 0.9, veinN: 5, veinStr: 0.12, vein: '#c8d4c8', tip: '#9ab0a8', tipMix: 0.2, under: '#c0d0c8', underMix: 0.5 }));
// chicory: straps widest near a squared end cut into five fine teeth, sky blue with fine darker veins; a ring of short ones and blue anthers at the heart
definePetal('chicory-ray', { w: 0.24, peak: 0.92, b1: 1.7, b2: 0.15, teeth: 5, toothD: 0.14, veinN: 5, veinStr: 0.28, vein: '#2c46b0', tip: '#5a7ee8', tipMix: 0.25, crinkle: 0.05, trans: 0.6, sheen: 0.08, rough: 0.6, under: '#6a88e0', underMix: 0.2 });
definePetal('chicory-inner', { rIn: 0.14, nPet: 6, throat: '#2e3c9c', throatSize: 0.36, trans: 0.7, rough: 0.55 });
definePetal('chicory-far', { rIn: 0.16, nPet: 16, teeth: 0, throat: '#3a4ab0', throatSize: 0.2, trans: 0.85 });
// heather: ling's floret (four rounded sepals round a darker heart, translucent at the rim), bell heather's urn seen end on (a deeper heart), and the scale-leaf sprig (six fine points round a twig)
definePetal('heather', { rIn: 0.62, nPet: 4, veinN: 0, throat: '#6a3a6e', throatSize: 0.3, tip: '#f0dcf0', tipMix: 0.18, trans: 0.9, sheen: 0.15, rough: 0.6 });
definePetal('heather-bell', { rIn: 0.7, nPet: 4, veinN: 2, veinStr: 0.2, vein: '#6a1450', throat: '#4a0a38', throatSize: 0.38, tip: '#e8a0cc', tipMix: 0.12, trans: 0.75, sheen: 0.3, rough: 0.5 });
definePetal('heatherleaf', { rIn: 0.12, nPet: 6, notch: 0, veinN: 0, throat: '#1c2412', throatSize: 0.3, tip: '#8a7a48', tipMix: 0.22, trans: 0.3, sheen: 0.05, rough: 0.85 });
// the hay meadow: yellow rattle's floret, a yellow two-lipped hood seen end on (two broad lobes over a darker throat), after the older rows so their ids hold
definePetal('rattle', { rIn: 0.5, nPet: 2, veinN: 3, veinStr: 0.12, vein: '#b88a08', throat: '#a07a10', throatSize: 0.34, tip: '#fff0a0', tipMix: 0.15, trans: 0.75, sheen: 0.2, rough: 0.45 });
// the perennials: a delphinium's open sepal (broad, veined, glowing blue against the light) and its dark bee seen end on, the coneflower's long notched hanging ray, its bristly orange cone and far disc, yarrow's five-lobed floret, knautia's four-lobed tubular floret and the larger outer one; after the older rows so their ids hold
definePetal('delphinium', { w: 0.52, peak: 0.55, b1: 0.6, b2: 0.55, notch: 0.02, veinN: 9, veinStr: 0.16, vein: '#2a3a98', tip: '#6a84e8', tipMix: 0.25, throat: '#c8d0f4', throatSize: 0.18, crinkle: 0.02, trans: 0.95, sheen: 0.25, rough: 0.5, edge: '#9aaaf0', edgeW: 0.02 });
definePetal('delphinium-bee', { rIn: 0.45, nPet: 4, notch: 0.1, veinN: 0, throat: '#120a1a', throatSize: 0.5, tip: '#5a4a6a', tipMix: 0.3, trans: 0.3, sheen: 0.2, rough: 0.6 });
definePetal('echinacea-ray', { w: 0.12, peak: 0.5, b1: 0.5, b2: 0.4, teeth: 2, toothD: 0.04, veinN: 5, veinStr: 0.18, vein: '#9a2a6a', tip: '#f0b8d8', tipMix: 0.2, throat: '#7a1a4a', throatSize: 0.1, crinkle: 0.025, trans: 0.9, sheen: 0.15, rough: 0.55, under: '#d890b8', underMix: 0.35 });
definePetal('echinacea-disc', { veinN: 14, tip: '#e8782a', tipMix: 0.4, throat: '#5a2410', throatSize: 0.24, blotch: '#a8481c', trans: 0, sheen: 0.2, rough: 0.8 });
definePetal('echinacea-far', { rIn: 0.3, nPet: 14, teeth: 0, throat: '#8a3a18', throatSize: 0.42, trans: 0.8, sheen: 0.1, rough: 0.6 });
definePetal('yarrow', { rIn: 0.7, nPet: 5, notch: 0.12, veinN: 0, throat: '#e8dcb0', throatSize: 0.24, trans: 0.85, sheen: 0.1, rough: 0.6 });
definePetal('knautia', { rIn: 0.35, nPet: 4, notch: 0.05, veinN: 2, veinStr: 0.2, vein: '#4a0a20', throat: '#3a0818', throatSize: 0.3, tip: '#b03a60', tipMix: 0.2, trans: 0.8, sheen: 0.2, rough: 0.5 });
definePetal('knautia-outer', { rIn: 0.25, nPet: 4, notch: 0.08, veinN: 3, veinStr: 0.2, vein: '#4a0a20', throat: '#4a0a22', throatSize: 0.22, tip: '#c04a70', tipMix: 0.25, trans: 0.9, sheen: 0.2, rough: 0.5 });
// mullein's flat yellow five-petal floret with its woolly purple-eyed heart, woodland sage's violet lipped floret, blazing star's fluffy thread floret, masterwort's papery veined bract, Russian sage's tiny lavender-blue floret, the vervain's lilac four-lobed floret
definePetal('verbascum', { rIn: 0.82, nPet: 5, notch: 0.03, veinN: 4, veinStr: 0.12, vein: '#c89a10', throat: '#8a4a7a', throatSize: 0.16, tip: '#fff2a0', tipMix: 0.15, trans: 0.85, sheen: 0.15, rough: 0.55 });
definePetal('salvia', { rIn: 0.4, nPet: 3, notch: 0.1, veinN: 2, veinStr: 0.2, vein: '#3a1a7a', throat: '#f0e8ff', throatSize: 0.14, tip: '#8a6ad8', tipMix: 0.2, trans: 0.85, sheen: 0.15, rough: 0.55 });
definePetal('liatris', { rIn: 0.08, nPet: 10, veinN: 0, throat: '#6a2a7a', throatSize: 0.3, tip: '#e0a8f0', tipMix: 0.3, trans: 1.0, sheen: 0.2, rough: 0.6 });
definePetal('astrantia-bract', { w: 0.24, peak: 0.45, b1: 0.6, b2: 1.2, veinN: 5, veinStr: 0.35, vein: '#6a8a5a', tip: '#7aa060', tipMix: 0.35, throat: '#c88aa0', throatSize: 0.15, trans: 0.95, sheen: 0.2, rough: 0.5, edge: '#ffffff', edgeW: 0.02 });
definePetal('perovskia', { rIn: 0.4, nPet: 4, veinN: 0, throat: '#4a4a9a', throatSize: 0.25, tip: '#b0b8f0', tipMix: 0.25, trans: 0.9, sheen: 0.1, rough: 0.6 });
definePetal('verbena', { rIn: 0.62, nPet: 4, notch: 0.1, veinN: 0, throat: '#6a3a9a', throatSize: 0.2, tip: '#d8b0f0', tipMix: 0.2, trans: 0.9, sheen: 0.1, rough: 0.55 });
/* the new shapes' rows, here and nowhere else, after arrangement.js's one row (spikelet, said here first with its own numbers), so every older row keeps its id whichever file a page loads */
definePetal('spikelet', { veinN: 0, trans: 0, sheen: 0.15, rough: 0.6 }); defineFormRows(definePetal);
const LEAF_ROW = { 'fl-strap': 'leaf-strap', tulipleaf: 'leaf-strap', 'fl-linear': 'leaf-linear', lavenderleaf: 'leaf-linear', 'fl-lance': 'leaf-lance', 'fl-ovate': 'leaf-ovate', ovate: 'leaf-ovate', foxgloveleaf: 'leaf-ovate', 'fl-heart': 'leaf-heart', linden: 'leaf-heart', 'fl-leaflet': 'leaf-leaflet', 'fl-orchid': 'leaf-orchid', spoon: 'leaf-spoon', poppyleaf: 'leaf-poppy', 'fl-round': 'leaf-round' };

// ------------------------------------------------------------------------------------------------ leaf shapes (rows of the card table, drawn by the card shader)
defineShape('fl-strap', { w: 0.92, peak: 0.3, b1: 0.45, b2: 1.25, veinCount: 9, veinStr: 0.12, vein: '#a8c890', tip: '#b8b060', tipMix: 0.22, under: '#a8c0a0', underMix: 0.35 });
defineShape('fl-lance', { w: 0.7, peak: 0.42, b1: 0.8, b2: 1.3, serr: 0.03, veinCount: 7, veinStr: 0.22, vein: '#b8d090', tip: '#7a9a48', tipMix: 0.2, under: '#a0b888', underMix: 0.35 });
defineShape('fl-ovate', { w: 0.9, peak: 0.4, b1: 0.6, b2: 1.0, serr: 0.08, veinCount: 8, veinStr: 0.3, vein: '#b8d488', tip: '#6a9a40', tipMix: 0.15, under: '#9ab880', underMix: 0.3 });
defineShape('fl-heart', { w: 0.95, peak: 0.28, b1: 0.35, b2: 1.2, serr: 0.06, veinCount: 7, veinStr: 0.3, vein: '#c0d890', tip: '#6a9a3a', tipMix: 0.12, under: '#90b078', underMix: 0.3 });
defineShape('fl-linear', { w: 0.9, peak: 0.25, b1: 0.4, b2: 1.6, veinCount: 0, tip: '#8aa070', tipMix: 0.3, under: '#b0c0a8', underMix: 0.4 });
defineShape('fl-leaflet', { w: 0.78, peak: 0.45, b1: 0.7, b2: 1.0, serr: 0.14, veinCount: 6, veinStr: 0.3, vein: '#9ab870', tip: '#5a7a38', tipMix: 0.2, under: '#8aa070', underMix: 0.4 });
defineShape('fl-orchid', { w: 0.95, peak: 0.55, b1: 0.45, b2: 0.55, veinCount: 0, veinStr: 0.05, tip: '#4a7a38', tipMix: 0.1, under: '#7a9a60', underMix: 0.3 });
defineShape('fl-buttercup', { family: 1, w: 1.0, lobes: 5, lobeDepth: 0.72, serr: 0.22, veinCount: 5, veinStr: 0.3, vein: '#b8d08a', tip: '#4a7a30', tipMix: 0.2, under: '#8aa870', underMix: 0.3, x1: 0.2, x2: 0.3 });
defineShape('fl-trefoil', { family: 1, w: 1.0, lobes: 3, lobeDepth: 0.86, veinCount: 3, veinStr: 0.25, vein: '#d0e0b0', tip: '#4a7a34', tipMix: 0.15, under: '#8aaa78', underMix: 0.3, x1: 0.25, x2: 0.35 });
defineShape('fl-feather', { family: 3, w: 1.0, tip: '#6a9a40', tipMix: 0.2, x1: 9, x2: 0.45, x3: 0.32, x4: 0, under: '#90b070', underMix: 0.3, vein: '#c0d8a0', veinStr: 0.2 });
defineShape('fl-pinnate', { family: 3, w: 1.0, tip: '#6a9a40', tipMix: 0.2, x1: 5, x2: 0.5, x3: 0.85, x4: 0, under: '#90b070', underMix: 0.3, vein: '#c0d8a0', veinStr: 0.15 });

// ------------------------------------------------------------------------------------------------ the species
// common fields: label, group, tags, note, height (m), stemR, bend, sway (wind gain), stem colour, head { type, color, size (m) ... }, leaves { color, shape, n, size, arr, ... }, plant { stalks, branch, buds }
const T = (o) => o;
export const BLOOMS = {
  poppy: T({ label: 'Poppy', group: 'cup', tags: ['poppy', 'papaver', 'red', 'wild', 'meadow', 'field', 'summer', 'wildflower', 'remembrance'], note: 'Four crinkled translucent scarlet petals round a black eye, a pod and a ring of dark stamens.',
    height: 0.55, stemR: 0.0022, bend: 0.25, sway: 1.1, stem: '#8fae6a', plant: { stalks: [1, 3], buds: [1, 2], nodBud: true },
    head: { type: 'cup', color: '#e2251c', size: 0.085, whorls: [{ n: 2, petal: 'poppy', len: 0.56, open: 1.0, cup: 0.62, curl: 0.38, crinkle: 0.045, ruffle: 0.04, rot: 0 }, { n: 2, petal: 'poppy', len: 0.52, open: 0.78, cup: 0.7, curl: 0.34, crinkle: 0.045, ruffle: 0.035, rot: 90 }],
      centre: { type: 'pod', pod: '#8fa878', stigma: 'poppy-stigma', stamens: 64, filament: '#2a1a28', anther: '#3a2a48' }, sepals: { n: 2, color: '#6a8a48', caducous: true } },
    leaves: { shape: 'poppyleaf', color: '#6a8c52', n: 5, size: 0.11, arr: 'basal', rise: 0.5, arch: 0.6, stemLeaves: 2 } }),
  rose: T({ label: 'Rose', group: 'rose', tags: ['rose', 'rosa', 'pink', 'red', 'layered', 'garden', 'romantic', 'bloom', 'velvet'], note: 'A spiral of velvet petals, tight in the heart, rolled back at the rim.',
    height: 0.7, stemR: 0.0042, bend: 0.1, sway: 0.7, stem: '#4a6a32', plant: { stalks: [1, 2], buds: [1, 1], thorns: 7 },
    head: { type: 'rose', color: '#d4234a', size: 0.095, petals: 34 }, leaves: { shape: 'fl-leaflet', color: '#2f5a2a', n: 6, size: 0.05, arr: 'compound', leaflets: 5 } }),
  tulip: T({ label: 'Tulip', group: 'cup', tags: ['tulip', 'tulipa', 'red', 'spring', 'cup', 'bulb', 'garden', 'park'], note: 'Six glossy tepals closing into a goblet, a yellow heart.',
    height: 0.42, stemR: 0.0045, bend: 0.08, sway: 0.6, stem: '#6a9a62', plant: { stalks: [1, 1] },
    head: { type: 'cup', color: '#d8243a', size: 0.13, whorls: [{ n: 3, petal: 'tulip', len: 0.55, open: 0.3, cup: 0.85, cupTip: 0.9, curl: -0.08, rot: 0 }, { n: 3, petal: 'tulip', len: 0.52, open: 0.2, cup: 0.9, cupTip: 0.9, curl: -0.12, rot: 60 }],
      centre: { type: 'pistil', stamens: 6, filament: '#3a3020', anther: '#2a2418', stigma: '#e8e0a0' } },
    leaves: { shape: 'fl-strap', color: '#5f8a64', n: 3, size: 0.24, hw: 0.032, arr: 'basal', rise: 1.35, arch: 0.7, fold: 0.35, twist: 0.4 } }),
  daisy: T({ label: 'Ox-eye daisy', group: 'composite', tags: ['daisy', 'oxeye', 'leucanthemum', 'white', 'meadow', 'wild', 'summer', 'wildflower', 'chamomile', 'white specks', 'tiny white flowers', 'white dots in the grass', 'lawn daisies'], note: 'White rays round a domed golden disc of spiralling florets.',
    height: 0.45, stemR: 0.0019, bend: 0.22, sway: 1.1, stem: '#5f8a3e', plant: { stalks: [1, 3], buds: [0, 1] },
    head: { type: 'composite', color: '#fbfbf5', size: 0.05, rays: 26, ray: 'daisy-ray', rayLen: 0.44, rayOpen: 1.5, rayCurl: 0.3, disc: 'daisy-disc', discR: 0.19, dome: 0.32, phyllary: '#5a7a38', far: 'daisy-far' },
    leaves: { shape: 'spoon', color: '#4f8a38', n: 6, size: 0.07, arr: 'basal', rise: 0.4, arch: 0.4, stemLeaves: 3, stemShape: 'fl-linear' } }),
  sunflower: T({ label: 'Sunflower', group: 'composite', tags: ['sunflower', 'helianthus', 'yellow', 'tall', 'summer', 'field', 'phyllotaxis', 'seeds'], note: 'A heavy head of spiralling seeds in golden rays, nodding on a tall rough stem.',
    height: 1.7, stemR: 0.012, bend: 0.25, sway: 0.35, stem: '#5a7a3a', plant: { stalks: [1, 1], nod: 0.9 },
    head: { type: 'composite', color: '#f6b70f', size: 0.3, rays: 34, whorls: 2, ray: 'sunflower-ray', rayLen: 0.3, rayOpen: 1.5, rayCurl: 0.4, rayTwist: 0.5, disc: 'sunflower-disc', discR: 0.34, dome: 0.06, phyllary: '#4a6a28', phyllaries: 24, far: 'sunflower-far' },
    leaves: { shape: 'fl-heart', color: '#4a7a2c', n: 11, size: 0.2, arr: 'alt', from: 0.06, to: 0.78, arch: 0.9, yellow: 0.25 } }),
  lavender: T({ label: 'Lavender', group: 'spike', tags: ['lavender', 'lavandula', 'purple', 'violet', 'scent', 'provence', 'bees', 'spike', 'mediterranean'], note: 'Slim spikes of violet florets over a grey-green tuft.',
    height: 0.6, stemR: 0.0014, bend: 0.25, sway: 1, stem: '#7a8a62', plant: { stalks: [9, 14], clump: 0.06 },
    head: { type: 'spike', color: '#8a6ad6', calyx: '#7a68a0', size: 0.0048, whorls: 13, per: 5, from: 0.72 },
    leaves: { shape: 'lavenderleaf', color: '#7a8f72', n: 22, size: 0.08, hw: 0.004, arr: 'tuft', rise: 1.2, arch: 0.4 } }),
  foxglove: T({ label: 'Foxglove', group: 'bells', tags: ['foxglove', 'digitalis', 'purple', 'pink', 'bells', 'tall', 'woodland', 'spike', 'bell', 'cottage', 'spotted'], note: 'Spotted bells down one side of a tall spire, buds at the top.',
    height: 1.2, stemR: 0.006, bend: 0.12, sway: 0.6, stem: '#5a7a3a', plant: { stalks: [1, 1] },
    head: { type: 'bells', color: '#c862b6', bell: 'foxglove', lobes: 5, size: 0.06, count: 44, from: 0.36, oneSide: false, nod: 0.85, lip: 1.2, tube: 1.55, taper: 0.45 },
    leaves: { shape: 'fl-ovate', color: '#4a7a3a', n: 8, size: 0.24, arr: 'basal', rise: 0.35, arch: 0.5, stemLeaves: 4 } }),
  allium: T({ label: 'Allium', group: 'globe', tags: ['allium', 'onion', 'garlic', 'umbel', 'globe', 'purple', 'ball', 'star', 'garden'], note: 'A globe of star florets on fine pedicels, high on a bare stem.',
    height: 0.85, stemR: 0.0045, bend: 0.06, sway: 0.6, stem: '#5a8a50', plant: { stalks: [1, 1] },
    head: { type: 'globe', color: '#a070e0', petal: 'allium', size: 0.11, count: 96, florR: 0.0085 },
    leaves: { shape: 'fl-strap', color: '#4a8a58', n: 4, size: 0.32, hw: 0.018, arr: 'basal', rise: 0.8, arch: 1.0, fold: 0.3 } }),
  'queen-annes-lace': T({ label: "Queen Anne's lace", group: 'umbel', tags: ['queen anne', 'lace', 'wild carrot', 'white', 'umbel', 'meadow', 'hedgerow', 'wildflower'], note: 'A flat lace of tiny white florets in umbellets, one dark floret in the middle.',
    height: 0.9, stemR: 0.003, bend: 0.2, sway: 0.9, stem: '#6a8a48', plant: { stalks: [1, 2], branch: 1 },
    head: { type: 'umbel', color: '#fbfbf2', petal: 'umbellifer', size: 0.11, rays: 20, flat: 0.9, umbellet: 13, florR: 0.0021, dark: true, carpet: { florR: 0.0034, umbellet: 12 } },
    leaves: { shape: 'fern', color: '#6a9a52', n: 4, size: 0.16, arr: 'basal', rise: 0.5, arch: 0.5, stemLeaves: 2 } }),
  'cow-parsley': T({ label: 'Cow parsley', group: 'umbel', tags: ['cow parsley', 'anthriscus', 'white', 'umbel', 'hedgerow', 'verge', 'lace', 'wildflower', 'spring', 'woodland edge'], note: 'Frothy domes of white umbellets over fern-like leaves, the hedgerow lace.',
    height: 1.0, stemR: 0.0032, bend: 0.25, sway: 1, stem: '#7a8a52', stemBase: '#7a4a5a', plant: { stalks: [1, 2], branch: 3 },
    head: { type: 'umbel', color: '#fbfbf4', petal: 'umbellifer', size: 0.085, rays: 11, flat: 0.35, umbellet: 11, florR: 0.0018, carpet: { florR: 0.0034, umbellet: 15, flat: 0.25 } },
    leaves: { shape: 'fern', color: '#5f8a3a', n: 5, size: 0.2, arr: 'basal', rise: 0.55, arch: 0.6, stemLeaves: 2 } }),
  buttercup: T({ label: 'Buttercup', group: 'cup', tags: ['buttercup', 'ranunculus', 'yellow', 'glossy', 'meadow', 'wild', 'wildflower', 'spring', 'pasture'], note: 'Five varnished yellow petals in a cup on branching stems.',
    height: 0.5, stemR: 0.0016, bend: 0.25, sway: 1.2, stem: '#5f8a3e', plant: { stalks: [1, 2], branch: 3, buds: [1, 2] },
    head: { type: 'cup', color: '#f8d018', size: 0.024, whorls: [{ n: 5, petal: 'buttercup', len: 0.46, open: 0.78, cup: 0.6, curl: 0.12, rot: 0 }], centre: { type: 'boss', boss: '#9ab040', stamens: 18, filament: '#e8c020', anther: '#f0c818' }, sepals: { n: 5, color: '#a0b058' },
      carpet: { size: 0.026, whorls: [{ n: 5, petal: 'buttercup', len: 0.46, open: 1.05, cup: 0.4, curl: 0.06, rot: 0 }] } },   /* a carpet's cup opens wider, so the lit inside shows and a deep cup does not read as a dark hole */
    leaves: { shape: 'fl-buttercup', color: '#3f7a2e', n: 5, size: 0.06, arr: 'basal', rise: 0.5, arch: 0.3, petiole: 0.08, stemLeaves: 2 } }),
  clover: T({ label: 'Red clover', group: 'clover', tags: ['clover', 'trifolium', 'pink', 'purple', 'meadow', 'lawn', 'bees', 'wildflower', 'pasture'], note: 'A globe of pink tubular florets above three-leaved leaves.',
    height: 0.22, stemR: 0.0016, bend: 0.2, sway: 0.9, stem: '#6a8a48', plant: { stalks: [1, 3] },
    head: { type: 'clover', color: '#d47aaa', petal: 'clover', size: 0.026, count: 110 },
    leaves: { shape: 'fl-trefoil', color: '#4a7a34', n: 6, size: 0.045, arr: 'basal', rise: 0.6, arch: 0.2, petiole: 0.07 } }),
  'forget-me-not': T({ label: 'Forget-me-not', group: 'cyme', tags: ['forget-me-not', 'myosotis', 'blue', 'sky blue', 'woodland', 'spring', 'wildflower', 'cottage', 'small'], note: 'Coils of tiny sky-blue flowers with yellow eyes, pink buds at the tips.',
    height: 0.26, stemR: 0.0012, bend: 0.25, sway: 1.1, stem: '#6a8a48', plant: { stalks: [4, 7], clump: 0.05 },
    head: { type: 'cyme', color: '#6aa6ec', petal: 'forget-me-not', size: 0.0042, count: 9, bud: '#e8a8c8' },
    leaves: { shape: 'fl-lance', color: '#5a8a42', n: 8, size: 0.045, arr: 'basal', rise: 0.5, arch: 0.4, stemLeaves: 2 } }),
  bluebell: T({ label: 'Bluebell', group: 'bells', tags: ['bluebell', 'hyacinthoides', 'blue', 'violet', 'woodland', 'spring', 'bells', 'wildflower', 'carpet'], note: 'Nodding violet-blue bells hung down one side of an arching stem.',
    height: 0.34, stemR: 0.0022, bend: 0.12, sway: 0.9, stem: '#5a8a4a', plant: { stalks: [1, 2], arch: 0.9 },
    head: { type: 'bells', color: '#5664dc', bell: 'bluebell', lobes: 6, size: 0.02, count: 10, from: 0.55, oneSide: true, nod: 1.15, recurve: 1.4 },
    leaves: { shape: 'fl-strap', color: '#3f7a3a', n: 5, size: 0.3, hw: 0.009, arr: 'basal', rise: 0.85, arch: 1.1, fold: 0.25 } }),
  cornflower: T({ label: 'Cornflower', group: 'composite', tags: ['cornflower', 'centaurea', 'blue', 'cobalt', 'meadow', 'field', 'wildflower', 'cornfield', 'summer'], note: 'Ragged cobalt florets round a dark heart on wiry grey stems.',
    height: 0.6, stemR: 0.0015, bend: 0.28, sway: 1.1, stem: '#7a9070', plant: { stalks: [1, 2], branch: 2, buds: [1, 2] },
    head: { type: 'composite', color: '#3c5ce4', size: 0.036, rays: 12, whorls: 2, ray: 'cornflower-ray', rayLen: 0.46, rayOpen: 0.8, rayCurl: 0.45, rayCup: 0.85, disc: null, inner: 'cornflower-inner', involucre: '#7a8a68', far: 'cornflower-far' },
    leaves: { shape: 'fl-linear', color: '#7a9070', n: 6, size: 0.08, hw: 0.004, arr: 'alt', from: 0.08, to: 0.7 } }),
  // tall stiff wiry stems, nearly bare, branching wide, the flat sky-blue heads open along them in ones and twos, more buds than flowers; a dandelion-like rosette of lobed leaves at the foot
  chicory: T({ label: 'Chicory', group: 'composite', tags: ['chicory', 'cichorium', 'blue', 'sky blue', 'wayside', 'roadside', 'verge', 'dirt road', 'track', 'wildflower', 'summer', 'dry', 'mediterranean'], note: 'Flat sky-blue heads of square-ended rays along stiff, nearly bare, wide-branching stems.',
    height: 0.85, stemR: 0.0021, bend: 0.14, sway: 0.75, stem: '#6f8660', stemBase: '#5c6e4c', plant: { stalks: [1, 2], branch: 4, buds: [2, 3], nod: 0.7 },
    head: { type: 'composite', color: '#4a6ee0', size: 0.056, rays: 17, whorls: 1, ray: 'chicory-ray', rayLen: 0.5, rayOpen: 1.0, rayCurl: 0.12, rayCup: 0.2, disc: null, inner: 'chicory-inner', involucre: '#6a8458', far: 'chicory-far' },
    leaves: { shape: 'poppyleaf', color: '#5c7c48', n: 7, size: 0.12, arr: 'basal', rise: 0.22, arch: 0.45, stemLeaves: 3, stemShape: 'fl-lance' } }),
  cosmos: T({ label: 'Cosmos', group: 'composite', tags: ['cosmos', 'pink', 'magenta', 'white', 'garden', 'cottage', 'meadow', 'airy', 'summer'], note: 'Eight broad notched petals, pink with a darker ring, over feathery leaves.',
    height: 0.9, stemR: 0.002, bend: 0.3, sway: 1.2, stem: '#5f8a3e', plant: { stalks: [1, 2], branch: 2, buds: [1, 2] },
    head: { type: 'composite', color: '#e8649f', size: 0.07, rays: 8, ray: 'cosmos-ray', rayLen: 0.42, rayOpen: 1.42, rayCurl: 0.12, rayCup: 0.18, disc: 'cosmos-disc', discR: 0.13, dome: 0.5, phyllary: '#5a7a38', far: 'cosmos-far' },
    leaves: { shape: 'fl-feather', color: '#5a8a3a', n: 7, size: 0.1, arr: 'alt', from: 0.1, to: 0.75 } }),
  peony: T({ label: 'Peony', group: 'peony', tags: ['peony', 'paeonia', 'pink', 'garden', 'romantic', 'double', 'bloom', 'ruffled', 'cottage'], note: 'A bowl of broad guard petals round a dome of ruffled petals.',
    height: 0.8, stemR: 0.0045, bend: 0.12, sway: 0.5, stem: '#4a6a3a', stemBase: '#8a3a40', plant: { stalks: [2, 4], clump: 0.12, buds: [1, 2] },
    head: { type: 'peony', color: '#f2a2bc', inner: '#ec88a8', size: 0.13, guards: 7, inner_n: 60 },
    leaves: { shape: 'fl-lance', color: '#3f6a32', n: 7, size: 0.1, arr: 'compound', leaflets: 3 } }),
  hydrangea: T({ label: 'Hydrangea', group: 'mophead', tags: ['hydrangea', 'mophead', 'blue', 'pink', 'garden', 'shrub', 'cottage', 'cluster', 'lilac'], note: 'Domes of four-petalled florets, blue to lilac, on a leafy shrub.',
    height: 0.9, stemR: 0.006, bend: 0.12, sway: 0.4, stem: '#5a7a3a', plant: { stalks: [4, 6], clump: 0.25, spread: 0.35 },
    head: { type: 'mophead', color: '#7f9cea', color2: '#b08ae0', petal: 'hydrangea', size: 0.18, count: 150 },
    leaves: { shape: 'fl-ovate', color: '#3f7a34', n: 4, size: 0.12, arr: 'opp', from: 0.35, to: 0.85 } }),
  clematis: T({ label: 'Clematis', group: 'cup', tags: ['clematis', 'purple', 'violet', 'climber', 'star', 'garden', 'trellis', 'wall'], note: 'Broad violet stars with a cream boss, on a twining climber.',
    height: 0.45, stemR: 0.0016, bend: 0.3, sway: 0.8, stem: '#5a6a3a', plant: { stalks: [1, 2] },
    head: { type: 'cup', color: '#6a3cae', size: 0.11, whorls: [{ n: 6, petal: 'clematis', len: 0.48, open: 1.42, cup: 0.18, curl: 0.12, ruffle: 0.02, twist: 0.12, rot: 0 }], centre: { type: 'stamens', stamens: 56, filament: '#f0e8d8', anther: '#c8b8e8', len: 0.12 } },
    leaves: { shape: 'fl-ovate', color: '#3f6a32', n: 3, size: 0.06, arr: 'alt', from: 0.3, to: 0.8 } }),
  orchid: T({ label: 'Orchid', group: 'orchid', tags: ['orchid', 'phalaenopsis', 'moth orchid', 'white', 'pink', 'indoors', 'pot', 'windowsill', 'elegant'], note: 'An arching spike of moth orchids over broad glossy leaves, in a glazed pot.',
    height: 0.55, stemR: 0.0026, bend: 0.1, sway: 0.25, stem: '#4a5a32', plant: { stalks: [1, 1] },
    head: { type: 'orchid', color: '#fbf4f8', lip: '#c8306e', size: 0.085, count: 7 },
    leaves: { shape: 'fl-orchid', color: '#3a6a30', n: 4, size: 0.2, hw: 0.045, arr: 'basal', rise: 0.25, arch: 0.6, fold: 0.15 } }),
  wisteria: T({ label: 'Wisteria', group: 'raceme', tags: ['wisteria', 'lilac', 'purple', 'hanging', 'raceme', 'pergola', 'ceiling', 'climber', 'cascade'], note: 'Long hanging racemes of lilac pea flowers, opening from the top, buds at the tips.',
    height: 0.4, stemR: 0.002, bend: 0, sway: 1, stem: '#6a5a40', hanging: true,
    head: { type: 'raceme', color: '#b8a0ec', color2: '#8468d0', size: 0.32, count: 90 }, leaves: { shape: 'fl-pinnate', color: '#5a8a3a', n: 2, size: 0.15 } }),
  geranium: T({ label: 'Geranium', group: 'globe', tags: ['geranium', 'pelargonium', 'red', 'scarlet', 'balcony', 'window box', 'pot', 'mediterranean', 'athens', 'terrace'], note: 'Domed umbels of scarlet florets over scalloped, zoned leaves.',
    height: 0.34, stemR: 0.0025, bend: 0.2, sway: 0.6, stem: '#6a8a48', plant: { stalks: [2, 4], clump: 0.05, buds: [1, 1] },
    head: { type: 'globe', color: '#e8241e', petal: 'geranium', size: 0.055, count: 26, florR: 0.0105, cap: 1.25, lift: 0.3 },
    leaves: { shape: 'geranium', color: '#3e7a30', n: 9, size: 0.08, arr: 'basal', rise: 0.55, arch: 0.25, petiole: 0.12 } }),
  'flowering-ivy': T({ label: 'Flowering ivy', group: 'trail', tags: ['ivy', 'toadflax', 'trailing', 'hanging', 'wall', 'lilac', 'small', 'climber', 'cascade'], note: 'Trailing stems of small ivy leaves and tiny lilac flowers with yellow eyes.',
    height: 0.8, stemR: 0.0012, bend: 0, sway: 1, stem: '#6a5a50', hanging: true,
    head: { type: 'trail', color: '#c4a8ee', petal: 'toadflax', size: 0.0045, strands: 4 }, leaves: { shape: 'ivy', color: '#3f6a34', size: 0.026 } }),
  gerbera: T({ label: 'Gerbera', group: 'composite', tags: ['gerbera', 'daisy', 'orange', 'studio', 'florist', 'bright'], note: 'Three rows of creased orange rays, long outside and short inside, round a ringed disc from orange to near-black.',
    height: 0.45, stemR: 0.0032, bend: 0.12, sway: 0.7, stem: '#5a8a3e', plant: { stalks: [1, 1] },
    head: { type: 'composite', color: '#f2731c', size: 0.11, rows: [{ ray: 'gerbera-ray', n: 26, len: 0.42, open: 1.5, curl: 0.12 }, { ray: 'gerbera-ray', n: 22, len: 0.31, open: 1.3, curl: 0.06, color: '#e2541a' }, { ray: 'gerbera-inner', n: 30, len: 0.13, open: 0.95, curl: 0, color: '#f6b030' }], disc: 'gerbera-disc', discR: 0.3, dome: 0.14, phyllary: '#4a6a28', far: 'gerbera-far' },
    leaves: { shape: 'spoon', color: '#3f7a30', n: 7, size: 0.16, arr: 'basal', rise: 0.35, arch: 0.6 } }),
  lily: T({ label: 'Lily, violet', group: 'cup', tags: ['lily', 'lilium', 'violet', 'blue', 'purple', 'trumpet', 'garden', 'studio'], note: 'Six creased tepals, violet at the heart and blue at the tips, curling back; long stamens with orange anthers.',
    height: 0.75, stemR: 0.0038, bend: 0.1, sway: 0.6, stem: '#4a7a3a', plant: { stalks: [1, 1], buds: [1, 2] },
    head: { type: 'cup', color: '#a060f0', size: 0.16, whorls: [{ n: 3, petal: 'lily', len: 0.62, open: 1.1, cup: 0.3, curl: 0.5, rot: 0 }, { n: 3, petal: 'lily', len: 0.6, open: 1.2, cup: 0.25, curl: 0.55, rot: 60 }], centre: { type: 'stamens', stamens: 6, filament: '#7a50c8', anther: '#e8581a', len: 0.36, threads: true, antherK: 2.2 } },
    leaves: { shape: 'fl-lance', color: '#3f6a30', n: 12, size: 0.09, arr: 'alt', from: 0.1, to: 0.8 } }),
  muscari: T({ label: 'Muscari', group: 'bells', tags: ['muscari', 'grape hyacinth', 'blue', 'cobalt', 'spring', 'bulb', 'spike', 'bells'], note: 'A spiralling cone of tiny cobalt urn bells with white rims, big at the bottom and closed at the tip.',
    height: 0.2, stemR: 0.0022, bend: 0.08, sway: 0.5, stem: '#5a8a4a', plant: { stalks: [1, 1] },
    head: { type: 'bells', color: '#3446c0', bell: 'muscari', lobes: 6, size: 0.0085, count: 46, from: 0.5, oneSide: false, nod: 1.35, urn: true, taper: 0.5 },
    leaves: { shape: 'fl-strap', color: '#3f7a3a', n: 3, size: 0.22, hw: 0.005, arr: 'basal', rise: 0.75, arch: 1.0, fold: 0.3 } }),
  lupin: T({ label: 'Lupin', group: 'bells', tags: ['lupin', 'lupinus', 'violet', 'blue', 'spike', 'tall', 'cottage', 'pea'], note: 'A tall tapering spire of violet pea flowers with white banners, buds at the tip.',
    height: 0.9, stemR: 0.005, bend: 0.08, sway: 0.5, stem: '#5a7a42', plant: { stalks: [1, 1] },
    head: { type: 'bells', color: '#6a52d0', bell: 'lupin-keel', banner: 'lupin-banner', pea: true, size: 0.022, count: 44, from: 0.42, oneSide: false, nod: -0.15, taper: 0.55 },
    leaves: { shape: 'fl-lance', color: '#4a7a3a', n: 9, size: 0.1, arr: 'basal', rise: 0.5, arch: 0.4 } }),
  radiosa: T({ label: 'Radial blossom', group: 'radial', tags: ['radial', 'radiosa', 'violet', 'studio', 'peony', 'stamens', 'firework'], note: 'Broad translucent violet petals round a dome of violet beads, and a burst of fine red-orange stamens with pale tips.',
    height: 0.35, stemR: 0.004, bend: 0.06, sway: 0.4, stem: '#4a6a3a', plant: { stalks: [1, 1] },
    head: { type: 'radial', color: '#8a52e0', inner: '#b488ff', size: 0.2, petal: 'radiosa', rows: [{ n: 9, len: 0.46, open: 1.45, curl: 0.25 }, { n: 8, len: 0.36, open: 1.08, curl: 0.2 }], beads: 120, bead: '#9a60f0', burst: 140, burstCol: '#ff4a1c', burstTip: '#ffe8c8' },
    leaves: { shape: 'fl-ovate', color: '#3f6a30', n: 3, size: 0.09, arr: 'alt', from: 0.3, to: 0.7 } }),
  // ---- garden flowers and masses: variations of the families above, not new recipes
  'allium-pompom': T({ label: 'Allium pom-pom', group: 'globe', tags: ['allium', 'pom-pom', 'pompom', 'globemaster', 'giant allium', 'ball', 'violet', 'purple', 'garden', 'border', 'cottage'], note: 'A big tight ball of violet star florets over a dark heart, on a tall bare stem: the giant allium.',
    height: 1.0, stemR: 0.0055, bend: 0.05, sway: 0.5, stem: '#5a8a50', plant: { stalks: [1, 1] },
    head: { type: 'globe', color: '#8a5ad8', petal: 'allium', size: 0.19, count: 260, countLow: 200, florR: 0.0125, cap: 1.9, core: 0.7, coreDark: 0.6, jag: 0.12 },
    leaves: { shape: 'fl-strap', color: '#4a8a58', n: 4, size: 0.34, hw: 0.024, arr: 'basal', rise: 0.6, arch: 1.1, fold: 0.3, yellow: 0.4 } }),
  'allium-drumstick': T({ label: 'Drumstick allium', group: 'globe', tags: ['allium', 'drumstick', 'sphaerocephalon', 'wine', 'maroon', 'egg', 'small', 'garden', 'border', 'meadow'], note: 'Small egg-shaped heads, wine red at the top and green below, on wiry stems in a drift.',
    height: 0.7, stemR: 0.002, bend: 0.12, sway: 1, stem: '#6a8a50', plant: { stalks: [1, 2] },
    head: { type: 'globe', color: '#8a2450', color2: '#8aa060', petal: 'allium', size: 0.042, count: 70, countLow: 56, florR: 0.0045, cap: 1.95, core: 0.8, coreDark: 0.35, jag: 0.06, egg: 1.35 },
    leaves: { shape: 'fl-linear', color: '#5a8a50', n: 3, size: 0.25, hw: 0.004, arr: 'basal', rise: 0.8, arch: 1.0 } }),
  eremurus: T({ label: 'Foxtail lily', group: 'spike', tags: ['foxtail lily', 'eremurus', 'desert candle', 'peach', 'apricot', 'orange', 'spike', 'tall', 'spire', 'garden', 'border'], note: 'A tall candle of tiny peach stars opening from the bottom up, buds to the tip, over a rosette of strap leaves.',
    height: 1.7, stemR: 0.0065, bend: 0.06, sway: 0.45, stem: '#6a8a48', plant: { stalks: [1, 1] },
    head: { type: 'spike', color: '#f0924a', calyx: '#c87a40', petal: 'eremurus', size: 0.0135, whorls: 56, whorlsLow: 40, per: 9, perLow: 8, from: 0.5, reach: 2.6, calyxK: 0, buds: 0.78, core: 0.6 },
    leaves: { shape: 'fl-strap', color: '#5a8a4a', n: 7, size: 0.42, hw: 0.026, arr: 'basal', rise: 0.45, arch: 1.2, fold: 0.35, yellow: 0.3 } }),
  pampas: T({ label: 'Pampas plume', group: 'plume', tags: ['pampas', 'cortaderia', 'grass', 'plume', 'feathery', 'cream', 'tall', 'ornamental grass', 'garden', 'soft'], note: 'Tall cream plumes, soft and dense, on stiff stems over a fountain of long grassy leaves.',
    height: 1.8, stemR: 0.004, bend: 0.06, sway: 0.7, stem: '#b0a878', plant: { stalks: [3, 5], clump: 0.1, spread: 0.08 },
    head: { type: 'plume', color: '#efe4c8', color2: '#fffaf0', petal: 'plume', size: 0.55, width: 0.2, branches: 44, per: 6, florR: 0.016, droop: 0.12 },
    leaves: { shape: 'fl-strap', color: '#6a8a5a', n: 18, size: 0.85, hw: 0.009, arr: 'tuft', rise: 1.0, arch: 1.4, fold: 0.4, yellow: 0.4 } }),
  'feather-grass': T({ label: 'Feather grass', group: 'plume', tags: ['feather grass', 'stipa', 'pony tail', 'grass', 'plume', 'blonde', 'soft', 'ornamental grass', 'garden', 'border', 'meadow'], note: 'A soft fountain of fine blonde plumes that nod and sway in the lightest air.',
    height: 0.6, stemR: 0.0011, bend: 0.35, sway: 1.4, stem: '#b8b080', plant: { stalks: [6, 9], clump: 0.05, spread: 0.3 },
    head: { type: 'plume', color: '#d8c48a', color2: '#f4ecc8', petal: 'plume', size: 0.26, width: 0.11, branches: 18, per: 4, florR: 0.009, droop: 0.85 },
    leaves: { shape: 'fl-linear', color: '#8a9a60', n: 16, size: 0.4, hw: 0.0025, arr: 'tuft', rise: 1.2, arch: 1.2, yellow: 0.5 } }),
  'topiary-ball': T({ label: 'Box ball', group: 'topiary', tags: ['topiary', 'box', 'buxus', 'ball', 'clipped', 'evergreen', 'formal', 'garden', 'parterre', 'green'], note: 'A clipped ball of small glossy box leaves, darker inside, the new growth lighter on top.',
    height: 0.05, stemR: 0.012, bend: 0, sway: 0.08, stem: '#5a4a32', plant: { stalks: [1, 1] },
    head: { type: 'topiary', shape: 'ball', color: '#41702e', color2: '#86a64e', core: '#2c4a22', leaf: 'box', size: 0.6, count: 2300, sprig: 0.023, clip: 0.04, shells: 3 },
    leaves: { shape: 'fl-ovate', color: '#36602a', n: 0, size: 0.05, arr: 'basal' } }),
  'topiary-cone': T({ label: 'Yew cone', group: 'topiary', tags: ['topiary', 'yew', 'taxus', 'cone', 'clipped', 'evergreen', 'formal', 'garden', 'dark', 'green'], note: 'A dark clipped yew cone, crisp against soft planting.',
    height: 0.05, stemR: 0.015, bend: 0, sway: 0.05, stem: '#5a3a28', plant: { stalks: [1, 1] },
    head: { type: 'topiary', shape: 'cone', color: '#2e5426', color2: '#5e7e3c', core: '#22401c', leaf: 'box', size: 0.62, tall: 2.1, count: 2300, sprig: 0.023, clip: 0.03, shells: 3 },
    leaves: { shape: 'fl-ovate', color: '#24461f', n: 0, size: 0.05, arr: 'basal' } }),
  'topiary-column': T({ label: 'Yew column', group: 'topiary', tags: ['topiary', 'yew', 'column', 'cypress', 'pillar', 'clipped', 'evergreen', 'formal', 'garden', 'tall'], note: 'A tall clipped yew column with a rounded top, the cypress of a formal garden.',
    height: 0.05, stemR: 0.015, bend: 0, sway: 0.05, stem: '#5a3a28', plant: { stalks: [1, 1] },
    head: { type: 'topiary', shape: 'column', color: '#2e5426', color2: '#5e7e3c', core: '#22401c', leaf: 'box', size: 0.42, tall: 3.4, count: 2400, sprig: 0.022, clip: 0.03, shells: 3 },
    leaves: { shape: 'fl-ovate', color: '#24461f', n: 0, size: 0.05, arr: 'basal' } }),
  'topiary-tiers': T({ label: 'Box tiers', group: 'topiary', tags: ['topiary', 'box', 'tiers', 'cake stand', 'cloud', 'pom-pom', 'clipped', 'formal', 'garden', 'green'], note: 'Three clipped box balls stacked on one trunk, smaller to the top.',
    height: 0.05, stemR: 0.014, bend: 0, sway: 0.06, stem: '#5a4a32', plant: { stalks: [1, 1] },
    head: { type: 'topiary', shape: 'tiers', color: '#41702e', color2: '#86a64e', core: '#2c4a22', leaf: 'box', size: 0.5, count: 2300, sprig: 0.021, clip: 0.04, shells: 3 },
    leaves: { shape: 'fl-ovate', color: '#36602a', n: 0, size: 0.05, arr: 'basal' } }),
  'rose-shrub': T({ label: 'Shrub rose', group: 'shrub', tags: ['rose', 'shrub rose', 'rose bush', 'english rose', 'pink', 'shrub', 'mass', 'cottage', 'garden', 'border', 'romantic'], note: 'A rounded bush of dark leaves studded with cupped pink roses and a few buds.',
    height: 0.08, stemR: 0.008, bend: 0, sway: 0.25, stem: '#4a3a28', plant: { stalks: [1, 1] },
    head: { type: 'shrub', color: '#e57a94', leafColor: '#3a6a30', leafColor2: '#6a8a40', core: '#2a4420', leaf: 'shrubleaf', size: 0.9, squash: 0.72, count: 2200, sprig: 0.032, loose: 0.12, shells: 3,
      bloom: { type: 'rose', size: 0.095, petals: 18 }, blooms: 18 },
    leaves: { shape: 'fl-ovate', color: '#2f5a2a', n: 0, size: 0.05, arr: 'basal' } }),
  // HEATHER: the shrub's mound, low and lumpy, of fine dark scale-leaf sprigs, studded with upright spikes of tiny mauve florets on bare wiry shoots (bloom.length the spike's shoot, bloom.from where its florets start, bloom.stemR the shoot); a carpet member as garden-members.js 'heather' and the moor brush (recipes/heather.js)
  heather: T({ label: 'Heather (ling)', group: 'shrub', tags: ['heather', 'ling', 'calluna', 'heath', 'moor', 'moorland', 'purple', 'mauve', 'lilac', 'shrub', 'carpet', 'upland', 'scottish', 'highland', 'yorkshire', 'autumn'], note: 'A low rounded cushion of tiny dark scale leaves studded with short upright spikes of mauve florets.',
    height: 0.04, stemR: 0.006, bend: 0, sway: 0.35, stem: '#4a3a2a', plant: { stalks: [1, 1] },
    head: { type: 'shrub', color: '#b47ec4', leafColor: '#3a3422', leafColor2: '#5e5434', core: '#2a2618', leaf: 'heatherleaf', size: 0.62, squash: 0.52, count: 700, sprig: 0.024, loose: 0.24, shells: 3, upright: 2.2,
      bloom: { type: 'spike', petal: 'heather', size: 0.0055, whorls: 14, whorlsLow: 6, per: 4, perLow: 3, from: 0.3, reach: 0.9, calyxK: 0, buds: 0.9, core: 0.95, coreSides: 3, calyx: '#a476ac', length: 0.1, stemR: 0.0011, stem: '#5a4430' }, blooms: 84 },
    leaves: { shape: 'fl-linear', color: '#3a4626', n: 0, size: 0.03, arr: 'basal' } }),
  // CLIMBER SPRAYS: the cluster a climber carries at a shoot's end, the spray head (HEADS.spray) studded with the family's own head
  'rose-spray': T({ label: 'Climbing rose spray', group: 'rose', tags: ['rose', 'climbing rose', 'rambler', 'climber', 'spray', 'wall', 'pergola', 'arch', 'pink', 'cottage', 'garden', 'romantic'], note: 'Three to five small open roses and their buds on one bowed shoot, with toothed leaflets: how a climbing rose flowers on a wall.',
    height: 0.2, stemR: 0.0026, bend: 0.3, sway: 0.6, stem: '#4a6a32', plant: { stalks: [1, 1], thorns: 3 },
    head: { type: 'spray', color: '#e8889c', size: 0.16, bloom: { type: 'rose', size: 0.055, petals: 11 }, blooms: 4, buds: 2, reach: 0.075, arch: 0.45, leaves: 2, leaflets: 5, leafSize: 0.02, leaf: 'fl-leaflet', leafColor: '#2f5a2a' },
    leaves: { shape: 'fl-leaflet', color: '#2f5a2a', n: 2, size: 0.04, arr: 'compound', leaflets: 5 } }),
  'clematis-cluster': T({ label: 'Clematis cluster', group: 'cup', tags: ['clematis', 'climber', 'star', 'cluster', 'wall', 'trellis', 'violet', 'purple', 'garden'], note: 'A few broad violet stars and a bud on short stalks, facing out from the wall, with a pair of leaves.',
    height: 0.18, stemR: 0.0016, bend: 0.3, sway: 0.8, stem: '#5a6a3a', plant: { stalks: [1, 1] },
    head: { type: 'spray', color: '#6a3cae', size: 0.2, bloom: { type: 'cup', size: 0.075, whorls: [{ n: 6, petal: 'clematis', len: 0.48, open: 1.42, cup: 0.18, curl: 0.12, ruffle: 0.02, twist: 0.12, rot: 0 }], centre: { type: 'stamens', stamens: 18, filament: '#f0e8d8', anther: '#c8b8e8', len: 0.12 } },
      blooms: 3, buds: 1, reach: 0.07, arch: 0.25, face: 1.1, leaves: 2, leaflets: 3, leafSize: 0.026, leaf: 'fl-ovate', leafColor: '#3f6a32' },
    leaves: { shape: 'fl-ovate', color: '#3f6a32', n: 2, size: 0.05, arr: 'alt', from: 0.3, to: 0.8 } }),
  'wisteria-hanging': T({ label: 'Wisteria, hanging', group: 'raceme', tags: ['wisteria', 'climber', 'hanging', 'raceme', 'cascade', 'pergola', 'wall', 'lilac', 'purple', 'garden'], note: 'Two or three lilac racemes hanging straight down from a short bowed shoot among pinnate leaflets, opening from the top.',
    height: 0.15, stemR: 0.0022, bend: 0.2, sway: 0.9, stem: '#6a5a40', plant: { stalks: [1, 1] },
    head: { type: 'spray', color: '#b8a0ec', size: 0.3, bloom: { type: 'raceme', size: 0.24, count: 34, color2: '#8468d0' }, blooms: 3, buds: 0, reach: 0.06, arch: 0.9, leaves: 2, leaflets: 7, leafSize: 0.028, leaf: 'fl-leaflet', leafColor: '#5a8a3a' },
    leaves: { shape: 'fl-leaflet', color: '#5a8a3a', n: 2, size: 0.05, arr: 'compound', leaflets: 7 } }),
};
/* the perennial engine: its species join the table, and the spires it improves take its fields (before the colour varieties copy them) */
for (const [id, S] of Object.entries(PERENNIALS)) BLOOMS[id] = JSON.parse(JSON.stringify(S));
for (const [id, E] of Object.entries(ENHANCE)) if (BLOOMS[id]) { const S = BLOOMS[id]; Object.assign(S, { ...E, head: { ...S.head, ...E.head }, plant: { ...S.plant, ...E.plant }, leaves: E.leaves ?? S.leaves }); }
// the colour range of the wild plant: head.ramp runs deep (a bud, the heart, shade) to pale (old, sun-bleached, the white forms), head.color in between. A plant takes its place on it by seed, bed and age (shading/palette.js growthPick, speciesSet), so a field of one species is not one flat colour. A species without one gets a derived ramp (palette.js rampOf).
const RAMPS = {
  poppy: ['#b0141a', '#e2251c', '#f2602c'], cosmos: ['#b8286e', '#e8649f', '#f8dceb'], foxglove: ['#9a3c8c', '#c862b6', '#efd6ea'], daisy: ['#efe2d6', '#fbfbf5', '#ffffff'],
  cornflower: ['#2a40b8', '#3c5ce4', '#8aa2f0'], chicory: ['#3450c0', '#4a6ee0', '#8aa6ee'], lupin: ['#46349e', '#6a52d0', '#c4b4f0'], peony: ['#d8708e', '#f2a2bc', '#fbe2ea'], rose: ['#a01838', '#d4234a', '#ec6a82'],
  clover: ['#b0507e', '#d47aaa', '#efc8dc'], lavender: ['#6a4cb8', '#8a6ad6', '#bcaaea'], buttercup: ['#e0b008', '#f8d018', '#fbe878'], 'forget-me-not': ['#4a84d8', '#6aa6ec', '#b8d4f6'],
  geranium: ['#b81a18', '#e8241e', '#f2645a'], allium: ['#7e4cc4', '#a070e0', '#cfb6f2'], bluebell: ['#3a44b8', '#5664dc', '#9aa4ee'], hydrangea: ['#5a74d0', '#7f9cea', '#c0cff4'],
  // the garden masses: a plant takes its place on its ramp by seed, bed and age, so a drift of pom-poms runs violet to lilac, a hedge of box balls dark to fresh green, a fountain of grass straw to cream
  'allium-pompom': ['#5a2ea8', '#8a5ad8', '#cdb2f4'], 'allium-drumstick': ['#4a1430', '#8a2450', '#c890b0'], eremurus: ['#c8602a', '#f0924a', '#fbd4a8'],
  pampas: ['#c8b48a', '#efe4c8', '#fffaf0'], 'feather-grass': ['#a89058', '#d8c48a', '#f4ecc8'], 'rose-shrub': ['#b03a5a', '#e57a94', '#f8d0da'],
  'topiary-ball': ['#2c4a22', '#41702e', '#86a64e'], 'topiary-cone': ['#1e3a1c', '#2e5426', '#5e7e3c'], 'topiary-column': ['#1e3a1c', '#2e5426', '#5e7e3c'], 'topiary-tiers': ['#2c4a22', '#41702e', '#86a64e'],
  'rose-spray': ['#c04a68', '#e8889c', '#f8d4dc'], 'clematis-cluster': ['#4a2490', '#6a3cae', '#c8b0ec'], 'wisteria-hanging': ['#8468d0', '#b8a0ec', '#e6def8'],
  heather: ['#7a4a8a', '#b47ec4', '#e2c6ea'],
};
for (const [id, ramp] of Object.entries(RAMPS)) if (BLOOMS[id]) BLOOMS[id].head.ramp = ramp;
/** colour varieties of a species (same structure, another colour): usable by name in mixes, fields and plant(); not separate lab entries. A new colour without its own ramp drops the species' ramp (rampOf derives one) */
const variety = (base, label, head, extra = {}) => { const S = JSON.parse(JSON.stringify(BLOOMS[base])); S.label = label; S.variety = base; if (head.color && !head.ramp) delete S.head.ramp; Object.assign(S.head, head); Object.assign(S, extra); S.tags = [...S.tags, ...(extra.addTags ?? [])]; return S; };
Object.assign(BLOOMS, {
  'cosmos-white': variety('cosmos', 'Cosmos, white', { color: '#f6f3ee' }, { addTags: ['white', 'soft'] }),
  'cosmos-blush': variety('cosmos', 'Cosmos, blush', { color: '#f2bfd2' }, { addTags: ['blush', 'soft'] }),
  'peony-blush': variety('peony', 'Peony, blush', { color: '#f7d2d8', inner: '#f2b8c4' }, { addTags: ['blush', 'soft', 'white'] }),
  'foxglove-white': variety('foxglove', 'Foxglove, white', { color: '#f1ecee' }, { addTags: ['white', 'soft'] }),
  'rose-blush': variety('rose', 'Rose, blush', { color: '#f2b8c2' }, { addTags: ['blush', 'soft', 'pink'] }),
  'rose-white': variety('rose', 'Rose, white', { color: '#f6f1ea' }, { addTags: ['white', 'soft'] }),
  'tulip-white': variety('tulip', 'Tulip, white', { color: '#f5f2ea' }, { addTags: ['white'] }),
  'tulip-yellow': variety('tulip', 'Tulip, yellow', { color: '#f6cc2a' }, { addTags: ['yellow'] }),
  'clover-white': variety('clover', 'White clover', { color: '#f4f0f0' }, { addTags: ['white', 'lawn'] }),
  'hydrangea-pink': variety('hydrangea', 'Hydrangea, pink', { color: '#f0a8c8', color2: '#d888c0' }, { addTags: ['pink'] }),
  'hydrangea-white': variety('hydrangea', 'Hydrangea, white', { color: '#f2f4ee', color2: '#dfe8d4' }, { addTags: ['white', 'soft'] }),
  'orchid-pink': variety('orchid', 'Orchid, pink', { color: '#f2a6cc', lip: '#a81a5a' }, { addTags: ['pink'] }),
  // the garden masses' colours, each with a ramp of its own (deep, mid, pale)
  'allium-white': variety('allium-pompom', 'Allium pom-pom, white', { color: '#f2f0ea', ramp: ['#c8ccb8', '#f2f0ea', '#ffffff'] }, { addTags: ['white', 'mount everest', 'soft'] }),
  'eremurus-cream': variety('eremurus', 'Foxtail lily, cream', { color: '#f4eed8', ramp: ['#d8cfa8', '#f4eed8', '#fffbf0'] }, { addTags: ['cream', 'white', 'himalaicus', 'soft'] }),
  'eremurus-yellow': variety('eremurus', 'Foxtail lily, yellow', { color: '#f2c838', ramp: ['#d8a010', '#f2c838', '#fbe890'] }, { addTags: ['yellow', 'bungei', 'gold'] }),
  'eremurus-pink': variety('eremurus', 'Foxtail lily, pink', { color: '#f0aab4', ramp: ['#d07a8a', '#f0aab4', '#fbe0e2'] }, { addTags: ['pink', 'robustus', 'soft'] }),
  'pampas-pink': variety('pampas', 'Pampas plume, pink', { color: '#e6c4c0', color2: '#f8ece8', ramp: ['#b88a8a', '#e6c4c0', '#f8ece8'] }, { addTags: ['pink', 'rosea', 'blush'] }),
  'rose-shrub-apricot': variety('rose-shrub', 'Shrub rose, apricot', { color: '#f2a878', ramp: ['#d8784a', '#f2a878', '#fbe0c8'] }, { addTags: ['apricot', 'peach', 'orange'] }),
  'rose-shrub-white': variety('rose-shrub', 'Shrub rose, white', { color: '#f6f1ea', ramp: ['#e0d4c8', '#f6f1ea', '#ffffff'] }, { addTags: ['white', 'soft'] }),
  'rose-spray-white': variety('rose-spray', 'Climbing rose spray, white', { color: '#f6f1ea', ramp: ['#e0d4c8', '#f6f1ea', '#ffffff'] }, { addTags: ['white', 'soft', 'rambler'] }),
  'wisteria-hanging-white': variety('wisteria-hanging', 'Wisteria, hanging, white', { color: '#f2eef4', ramp: ['#d8d0e0', '#f2eef4', '#ffffff'], bloom: { type: 'raceme', size: 0.24, count: 34, color2: '#d8cce4' } }, { addTags: ['white', 'soft'] }),
  'clematis-cluster-pink': variety('clematis-cluster', 'Clematis cluster, pink', { color: '#f0b4cc', ramp: ['#d886a8', '#f0b4cc', '#fbe4ee'] }, { addTags: ['pink', 'montana', 'soft'] }),
  // heather's varieties: bell heather's fewer, fatter magenta urns at the shoot tips over darker leaves; winter heather the same plant after the flowers, rust-brown spent spikes over bronzed leaves
  'heather-bell': variety('heather', 'Bell heather', { color: '#a8307e', ramp: ['#6e1656', '#a8307e', '#dc8cbc'], leafColor: '#2c3420', leafColor2: '#4a4c2c', blooms: 84,
    bloom: { type: 'spike', petal: 'heather-bell', size: 0.008, whorls: 7, whorlsLow: 4, per: 4, perLow: 3, from: 0.6, reach: 1.1, calyxK: 0, buds: 0.92, core: 0.8, coreSides: 3, calyx: '#9a3a7e', length: 0.075, stemR: 0.0011, stem: '#4a3628' } }, { addTags: ['bell heather', 'erica', 'erica cinerea', 'magenta', 'crimson'] }),
  'heather-winter': variety('heather', 'Heather, winter', { color: '#8e5c40', ramp: ['#5a3424', '#8e5c40', '#c49674'], leafColor: '#3a3220', leafColor2: '#5e5030', core: '#1a140c',
    bloom: { type: 'spike', petal: 'heather', size: 0.005, whorls: 14, whorlsLow: 6, per: 4, perLow: 3, from: 0.3, reach: 0.85, calyxK: 0, buds: 0.8, core: 0.95, coreSides: 3, calyx: '#8a5a3e', length: 0.09, stemR: 0.0011, stem: '#4a3626' } }, { addTags: ['winter', 'burnt', 'brown', 'rust', 'dead', 'spent', 'bronze', 'november'] }),
  // the hay meadow's plants. YELLOW RATTLE (Rhinanthus minor): lavender's spike made short and sparse, a pair of yellow hooded florets to a node, each standing out of a big inflated pale-green calyx (the rattle's seed purse: calyxK), on a dark wiry stem with opposite narrow toothed leaves. YORKSHIRE FOG (Holcus lanatus): feather grass's plume made a meadow grass, a soft upright pinkish-buff panicle over grey-green blades, the seed heads that make a hay meadow grey-pink in June
  'yellow-rattle': variety('lavender', 'Yellow rattle', { color: '#f2cc28', ramp: ['#c89a10', '#f2cc28', '#fae68a'], calyx: '#a8b878', petal: 'rattle', size: 0.0085, whorls: 5, whorlsLow: 4, per: 2, perLow: 2, from: 0.55, reach: 0.95, calyxK: 0.95, buds: 0.8, core: 0.25, coreSides: 3 },
    { height: 0.38, stemR: 0.0014, bend: 0.15, sway: 0.9, stem: '#4a4a2a', plant: { stalks: [1, 2], clump: 0.03, branch: 1 }, note: 'Yellow hooded flowers in pairs, each out of a swollen pale-green purse, on a dark wiry stem: the rattle of the hay meadow.',
      leaves: { shape: 'fl-lance', color: '#5a7a34', n: 6, size: 0.035, arr: 'opp', from: 0.1, to: 0.6, arch: 0.3 }, addTags: ['yellow rattle', 'rhinanthus', 'hay rattle', 'hay meadow', 'meadow', 'yellow', 'wildflower', 'june'] }),
  'yorkshire-fog': variety('feather-grass', 'Yorkshire fog', { color: '#bcae98', color2: '#e4dccb', ramp: ['#8a7e6a', '#bcae98', '#e4dccb'], size: 0.09, width: 0.04, branches: 14, per: 4, florR: 0.0075, droop: 0.2 },
    { height: 0.7, stemR: 0.0012, bend: 0.2, sway: 1.3, stem: '#9aa278', plant: { stalks: [3, 6], clump: 0.05, spread: 0.18 }, note: 'Soft upright pinkish-buff panicles over grey-green blades, the seed heads that turn a hay meadow grey-pink.',
      leaves: { shape: 'fl-linear', color: '#8a9e6a', n: 10, size: 0.3, hw: 0.0035, arr: 'tuft', rise: 1.1, arch: 1.0, yellow: 0.2 }, addTags: ['yorkshire fog', 'holcus', 'meadow grass', 'seed heads', 'grass seed', 'hay meadow', 'hay', 'pink', 'june'] }),
});
export const BLOOM_ORDER = ['poppy', 'rose', 'tulip', 'daisy', 'sunflower', 'lavender', 'foxglove', 'allium', 'queen-annes-lace', 'cow-parsley', 'buttercup', 'clover', 'forget-me-not', 'bluebell', 'cornflower', 'chicory', 'cosmos', 'peony', 'hydrangea', 'clematis', 'geranium', 'orchid', 'wisteria', 'flowering-ivy', 'gerbera', 'lily', 'muscari', 'lupin', 'radiosa',
  'allium-pompom', 'allium-drumstick', 'eremurus', 'pampas', 'feather-grass', 'rose-shrub', 'topiary-ball', 'topiary-cone', 'topiary-column', 'topiary-tiers', 'rose-spray', 'clematis-cluster', 'wisteria-hanging', 'heather', ...PERENNIAL_ORDER];
for (const [ours, m] of [['poppy', 'poppy'], ['buttercup', 'buttercup'], ['daisy', 'daisy'], ['cornflower', 'cornflower'], ['cow-parsley', 'cowParsley'], ['clover', 'clover'], ['lavender', 'lavender'], ['foxglove', 'foxglove'], ['rose', 'rose'], ['geranium', 'geranium']]) if (BLOOMS[ours]) BLOOMS[ours].meadowAs = m;   /* selectable: engine 'meadow' (ours stays the default) */
/* the six ornamental grasses in each season, one head of type grassclump each (HEADS.grassclump), in BLOOM_ORDER so the brush, the menu and Add list them */
for (const [id, b] of Object.entries(clumpBlooms())) { BLOOMS[id] = b; BLOOM_ORDER.push(id); }
/* the countryside's herbs and wildflowers (countryside-flora.js), each a variety of a flower we draw, in BLOOM_ORDER so they are presets */
for (const [id, base, label, head, extra] of COUNTRY_FLORA) { if (!BLOOMS[base] || BLOOMS[id]) continue; BLOOMS[id] = variety(base, label, head, extra); BLOOM_ORDER.push(id); }
for (const id of ['yellow-rattle', 'yorkshire-fog', 'clover-white']) if (BLOOMS[id] && !BLOOM_ORDER.includes(id)) BLOOM_ORDER.push(id);   /* the hay meadow's own as presets too, so a carpet layer reaches them */
/*
 * six members it brings that we had not, drawn by the meadow engine (the meadow key; flowerfield.js routes them), each
 * from the nearest of ours for the old paths (the near-card sheet, old callers); colours are the engine's palette roles (meadow/index.js PETAL_ROLE). They are in BLOOM_ORDER (presets, the menu, Add)
 */
BLOOMS["gentian"] = { ...BLOOMS["bluebell"], meadow: 'gentian', label: "Trumpet gentian", note: "Deep blue trumpets held up in a low cushion: the alpine turf flower.", tags: ["gentian","trumpet gentian","alpine","mountain","blue","cushion","wildflower"], height: 0.09, head: { ...BLOOMS["bluebell"].head, color: '#1c37b4' } };
BLOOM_ORDER.push("gentian");
BLOOMS["meadow-grass"] = { ...BLOOMS["feather-grass"], meadow: 'grass', label: "Meadow grass", note: "The floor between the flowers: fine tufts of meadow grass with a few seed heads.", tags: ["meadow grass","grass","tufts","floor","meadow","long grass"], height: 0.5, head: { ...BLOOMS["feather-grass"].head, color: '#bba774' } };
BLOOM_ORDER.push("meadow-grass");
BLOOMS["bougainvillea"] = { ...BLOOMS["clematis"], meadow: 'bougainvillea', label: "Bougainvillea on a wall", note: "Magenta paper bracts in loose sprays over a wall, on long arching woody canes.", tags: ["bougainvillea","magenta","bracts","wall","mediterranean","climber","greek","cycladic"], height: 2.3, head: { ...BLOOMS["clematis"].head, color: '#c0167a' } };
BLOOM_ORDER.push("bougainvillea");
BLOOMS["pearl-bloom"] = { ...BLOOMS["radiosa"], meadow: 'pearlBloom', label: "Pearl bloom", note: "An Onyro floret: layered pearl petals with a soft inner light.", tags: ["pearl bloom","pearl","onyro","floret","glowing","pastel","dream"], height: 0.4, head: { ...BLOOMS["radiosa"].head, color: '#f4eef6' } };
BLOOM_ORDER.push("pearl-bloom");
BLOOMS["lumen"] = { ...BLOOMS["radiosa"], meadow: 'lumen', label: "Lumen", note: "An Onyro floret: a small lantern of light held in pastel petals.", tags: ["lumen","lantern","onyro","floret","glowing","pastel","dream"], height: 0.35, head: { ...BLOOMS["radiosa"].head, color: '#ffe8bf' } };
BLOOM_ORDER.push("lumen");
BLOOMS["veil"] = { ...BLOOMS["bluebell"], meadow: 'veil', label: "Veil bell", note: "An Onyro floret: translucent pastel bells hanging in a veil.", tags: ["veil","veil bell","onyro","bells","translucent","pastel","dream"], height: 0.5, head: { ...BLOOMS["bluebell"].head, color: '#f6c6d8' } };
BLOOM_ORDER.push("veil");
/* the new shapes of flowers we had (forms2.js; one mechanism with the trees: forms.js), as BLOOMS['<id>-f2']: not enumerable and not in BLOOM_ORDER, so no list, menu or word meets them */
for (const [base, head, extra] of FLOWER_FORMS) { if (!BLOOMS[base]) continue; const F = variety(base, BLOOMS[base].label, { ...head, color: head.color ?? BLOOMS[base].head.color, ...(BLOOMS[base].head.ramp ? { ramp: BLOOMS[base].head.ramp } : {}) }, extra); F.formOf = base; F.head.size0 = F.head.size; if (F.clumpH) { F.head.color0 = F.head.color; F.head.leaf0 = F.leaves.color; }
  Object.defineProperty(BLOOMS, base + '-f2', { value: F, enumerable: false, configurable: true, writable: true }); }
export const MIXES = {
  wildflower: { poppy: 3, 'cow-parsley': 1.2, daisy: 4, buttercup: 4, clover: 3, cornflower: 1.6, 'forget-me-not': 1.2, 'queen-annes-lace': 0.8 },
  // the hay meadows (recipes/hay-meadow.js): a buttercup pasture in June, and the hay meadow with its rattle and seed heads
  buttercup: { buttercup: 9, daisy: 1.2, clover: 0.8, 'clover-white': 0.8, 'yellow-rattle': 0.5, 'yorkshire-fog': 1.2 },
  'hay-meadow': { buttercup: 4, daisy: 2.2, clover: 1.6, 'yellow-rattle': 2, 'yorkshire-fog': 2.4, 'clover-white': 0.8 },
  meadow: { daisy: 5, buttercup: 4, poppy: 2.4, clover: 2, 'queen-annes-lace': 1.2, cornflower: 1, lavender: 0.4, foxglove: 0.3 },
  cottage: { foxglove: 1.2, cosmos: 2.2, lavender: 2, peony: 0.8, rose: 0.7, allium: 0.8, 'forget-me-not': 2, daisy: 1.2 },
  woodland: { bluebell: 6, 'forget-me-not': 2, foxglove: 0.8, 'cow-parsley': 1.4 },
  garden: { rose: 2, peony: 2, tulip: 2, allium: 1, cosmos: 1.5, hydrangea: 0.6, lavender: 1 },
  vase: { rose: 3, peony: 2, tulip: 2, cosmos: 1.5, allium: 0.7, daisy: 1.4, 'cow-parsley': 1.2, foxglove: 0.5 },
  mediterranean: { poppy: 3, lavender: 3, daisy: 2, cornflower: 1, chicory: 1.2 },
  border: { 'allium-pompom': 1.2, eremurus: 0.8, 'feather-grass': 1.6, 'rose-shrub': 0.6, lavender: 2, 'allium-drumstick': 1.4, foxglove: 0.8, 'cosmos-white': 1 },
  soft: { 'peony-blush': 1.2, 'cosmos-white': 1.6, 'cosmos-blush': 1.4, lavender: 2.2, 'foxglove-white': 0.7, daisy: 1.6, 'cow-parsley': 0.6, 'rose-blush': 0.4 },
};

// ------------------------------------------------------------------------------------------------ the build context and small helpers
const UP = [0, 1, 0], DOWN = [0, -1, 0], srgb = hex, BROWN = hex('#7a5a34'), STRAW = hex('#b4a060');
const jit = (rl, c, v = 0.07) => { const k = 1 + (rl() - 0.5) * 2 * v; return [c[0] * k, c[1] * k * (1 + (rl() - 0.5) * 0.05), c[2] * k * (1 + (rl() - 0.5) * 0.06)]; };
const range = (rng, r, d = 1) => (Array.isArray(r) ? r[0] + Math.floor(rng() * (r[1] - r[0] + 1)) : r ?? d);
const frame = (P, U, sway) => { const u = norm(U), A = perp(u); return { P, U: u, A, B: cross(u, A), sway }; };
const radial = (F, az) => add(mul(F.A, Math.cos(az)), mul(F.B, Math.sin(az)));
const famOf = (name) => SHAPES[shapeId(name)]?.family ?? 0;
function makeCtx(spec, seed, o = {}) {
  const q = o.q ?? 1, cheap = o.lod === 'cheap', wilt = clamp(o.wilt ?? 0, 0, 1), rng = mulberry(hashSeed(spec.label, seed)), rl = mulberry(hashSeed('bloom:' + spec.label, seed));
  const H = (o.height ?? spec.height) * (spec.hanging ? 1 : 0.85 + 0.3 * rng()), ctx = { spec, seed, q, cheap, wilt, rng, rl, H, pb: new PetalBuilder(), leaf: new MeshBuilder(true), sway: spec.sway ?? 1, heads: [], threads: [] };
  // sway weight
  ctx.sw = spec.hanging ? (y) => 0.55 * ctx.sway * Math.pow(clamp(-y / Math.max(H, 0.05), 0, 1.2), 1.3) * clamp(H, 0.3, 1.3) : (y) => 0.55 * ctx.sway * Math.pow(clamp(y / Math.max(H, 0.05), 0, 1.2), 1.5) * clamp(H, 0.3, 1.3);
  ctx.wcol = (c) => (wilt > 0 ? mix3(c, mix3(BROWN, mul(c, 0.5), 0.35), wilt * 0.6) : c);
  return ctx;
}
const ids = {}; const pid = (n) => (ids[n] ??= petalId(n));
/** a petal in a head's frame: az round the axis; the head's sway; wilting droops, curls and crinkles it */
function petal(ctx, F, az, o) {
  const w = ctx.wilt, row = PETALS[pid(o.petal)], plain = o.wrapR || o.kind === KIND.static || o.kind === KIND.sepal || o.kind === KIND.caducous || row.leaf;
  const crease = o.crease ?? (plain ? 0 : row.crease ?? 0.2), tipCurl = o.tipCurl ?? (plain || (o.open ?? 1) < 0.5 ? 0 : (row.tipCurl ?? 0.18) * (0.6 + 0.8 * ctx.rl()));
  const order = ((((az / TAU) % 1) + 1) % 1) * 0.7 + ctx.rl() * 0.3;
  const po = { C: F.P, U: F.U, R: radial(F, az), seed: (ctx.rl() * 1e6) | 0, phase: ctx.rl() * TAU, hk: order * 0.999, sway: F.sway, flutter: 0.0012, nu: ctx.cheap ? 3 : 5, nv: ctx.cheap ? 3 : 7, crease, tipCurl,
    ...o, id: pid(o.petal), droop: (o.droop ?? 0) + w * 1.1, curl: (o.curl ?? 0) + w * 0.4, crinkle: (o.crinkle ?? 0) + w * 0.05, col: ctx.wcol(o.col) };
  if (ctx.res) { po.nu = Math.max(2, Math.round(po.nu * ctx.res)); po.nv = Math.max(3, Math.round(po.nv * ctx.res)); po.nuLock = true; }
  return addPetal(ctx.pb, po);
}
function rod(ctx, pts, col, o = {}) { addRod(ctx.pb, pts, { id: pid(o.row ?? 'stem'), sides: o.sides ?? (ctx.cheap ? 3 : 4), col, colAt: o.colAt, swayAt: o.swayAt ?? ((y) => ctx.sw(y)), flexAt: o.flexAt ?? ((z) => 0.08 + 0.5 * z), kind: o.kind ?? KIND.static, delay: o.delay ?? 0, phase: ctx.rl() * TAU, hk: ctx.rl(), cap: o.cap }); }
function ball(ctx, P, r, col, o = {}) { addBall(ctx.pb, P, r, { id: pid(o.row ?? 'solid'), col: ctx.wcol(col), sway: o.sway ?? ctx.sw(P[1]), kind: o.kind ?? KIND.centre, delay: o.delay ?? 0, U: o.U, stretch: o.stretch, hinge: o.hinge, sides: o.sides ?? (ctx.cheap || r < 0.0016 ? 3 : 5), rings: o.rings, phase: ctx.rl() * TAU, hk: ctx.rl() }); }
function floret(ctx, P, N, r, row, col, o = {}) { addFloret(ctx.pb, { P, N, A: o.A, r, id: pid(row), col: ctx.wcol(col), sway: o.sway ?? ctx.sw(P[1]), flutter: 0.0006, kind: o.kind ?? KIND.petal, delay: o.delay ?? 0, cup: o.cup ?? 0.25, grid: o.grid ?? (ctx.cheap || r < 0.003 ? 2 : 3), hinge: o.hinge, phase: ctx.rl() * TAU, hk: ctx.rl() * 0.999 }); }
/** a leaf blade in the card mesh */
function blade(ctx, B, d, L, hw, shape, col, o = {}) {
  const fam = famOf(shape), w = ctx.wilt, c = o.yellow ? mix3(col, STRAW, Math.min(o.yellow, 0.35)) : col, lr = LEAF_ROW[shape];
  if (lr) {   // a simple leaf: a sheet in the petal mesh, its spine leaving at d and arching down, its halves folded up along the midrib
    const dn = norm(d), hz = Math.hypot(dn[0], dn[2]) > 0.02 ? norm([dn[0], 0, dn[2]]) : perp(UP), row = PETALS[pid(lr)];
    addPetal(ctx.pb, { C: B, U: UP, R: hz, L, id: pid(lr), open: Math.acos(clamp(dn[1], -1, 1)), curl: (o.arch ?? 0.4) + w * 0.9, curlP: 1.3, cup: (o.fold ?? 0.22) * 1.4, cupTip: 0.5, twist: o.twist ?? (ctx.rl() - 0.5) * 0.5, wide: (hw / L) / row.w,
      col: ctx.wcol(jit(ctx.rl, c, 0.1)), kind: KIND.static, delay: o.delay ?? 0, theta: 0, sway: ctx.sw(B[1]) * (o.swayK ?? 1), flutter: 0.002, seed: (ctx.rl() * 1e6) | 0, phase: ctx.rl() * TAU, hk: ctx.rl() * 0.999, nu: ctx.cheap ? 2 : 3, nv: ctx.cheap ? 3 : (L > 0.12 ? 7 : 5), ao0: 0.7, ao1: 1, flex: 0.35 });
    return;
  }
  addBlade(ctx.leaf, { B, d, L, hw: fam === FAMILY.palmate ? L * 0.62 : hw, v0: fam === FAMILY.palmate ? 0.38 : 0, code: cardCode(fam, CAT.always, shapeId(shape)), col: ctx.wcol(jit(ctx.rl, c, 0.1)), arch: (o.arch ?? 0.4) + w * 0.9, fold: o.fold ?? (fam === FAMILY.palmate ? 0.1 : 0.22),
    twist: o.twist ?? (ctx.rl() - 0.5) * 0.5, swayAt: (y) => ctx.sw(y) * (o.swayK ?? 1), phase: ctx.rl() * TAU, hk: ctx.rl() * 0.999, nu: ctx.cheap ? 2 : 3, nv: ctx.cheap ? 2 : (L > 0.12 ? 6 : 4), flex: 0.35, flutter: 0.003, taper: o.taper });
}
/** a stem as points [x, y, z, r]: leans, bends with height, nods over at the top */
function stemPts(ctx, base, Hs, o) {
  const n = ctx.cheap ? 4 : Hs > 0.9 ? 16 : 10, az = o.az, hd = [Math.cos(az), 0, Math.sin(az)], pts = []; let p = base.slice(0, 3), phi0 = o.lean ?? 0;
  for (let i = 0; i <= n; i++) { const t = i / n, r = (o.r ?? ctx.spec.stemR) * (1 - 0.35 * t) * (i === 0 ? 1.3 : 1); pts.push([p[0], p[1], p[2], r]); if (i === n) break;
    const tm = (i + 0.5) / n, phi = phi0 + (o.bend ?? 0) * tm * tm + (o.nod ?? 0) * smooth(o.nodFrom ?? 0.72, 1, tm) + (o.wobble ?? 0.04) * Math.sin(tm * 7 + az * 3), d = [hd[0] * Math.sin(phi), Math.cos(phi), hd[2] * Math.sin(phi)];
    p = add(p, mul(d, Hs / n)); }
  const tan = norm(sub(pts[n], pts[n - 1])); return { pts, top: pts[n].slice(0, 3), tan };
}
const at = (pts, t) => { const n = pts.length - 1, f = clamp(t, 0, 1) * n, i = Math.min(Math.floor(f), n - 1), u = f - i, a = pts[i], b = pts[i + 1]; return { p: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u], d: norm(sub(b, a)), r: a[3] + (b[3] - a[3]) * u }; };

// ------------------------------------------------------------------------------------------------ the heads. HEADS[type](ctx, F, h, o): F = frame at the top of a stalk (P, U facing, A, B, sway),
// o = { scale, bud (closed and static), delay (0..0.99: later than the plant's first flower), color, stalk (the stem points, for spikes and bells) }
const HEADS = {};
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
HEADS.cup = (ctx, F, h, o) => {
  const S = h.size * (o.scale ?? 1), col0 = srgb(o.color ?? h.color), bud = o.bud, rl = ctx.rl, w = ctx.wilt;
  if (ctx.cheap && !bud) {
    const goblet = h.whorls[0].open < 0.6;
    if (goblet) { for (let k = 0; k < 3; k++) petal(ctx, F, k * TAU / 3, { petal: h.whorls[0].petal, L: S * h.whorls[0].len, open: h.whorls[0].open, cup: 0.9, col: jit(rl, col0), nu: 2, nv: 3, kind: KIND.petal, theta: h.whorls[0].open - 0.08, delay: o.delay }); }
    else floret(ctx, add(F.P, mul(F.U, S * 0.08)), F.U, S * 0.48, h.whorls[0].petal, col0, { delay: o.delay, cup: 0.5 });
    return;
  }
  if (h.sepals) { const n = h.sepals.n, sc = srgb(h.sepals.color);
    for (let k = 0; k < n; k++) { const az = k * TAU / n + 0.4, cad = h.sepals.caducous;
      if (bud || cad) petal(ctx, F, az, { petal: 'sepal', L: S * (cad ? 0.38 : 0.22), open: cad ? 0.14 : 0.2, cup: 1.05, cupTip: 1, curl: -0.3, col: jit(rl, sc), kind: bud ? KIND.static : KIND.caducous, theta: 0, delay: o.delay, wide: cad ? 1.7 : 1, ao0: 0.7 });
      else petal(ctx, F, az, { petal: 'sepal', L: S * 0.2, open: 1.9, cup: 0.4, curl: 0.4, col: jit(rl, sc), kind: KIND.sepal, theta: 1.65, delay: o.delay }); } }
  h.whorls.forEach((wh, wi) => {
    for (let k = 0; k < wh.n; k++) {
      if (!bud && w > 0.45 && rl() < (w - 0.35) * 0.9) continue;
      const az = k * TAU / wh.n + (wh.rot ?? 0) * RAD + (rl() - 0.5) * 0.22, closedA = 0.06 + 0.04 * wi, open = bud ? closedA : wh.open + (rl() - 0.5) * 0.16;
      petal(ctx, F, az, { petal: wh.petal, L: S * wh.len * (0.92 + 0.16 * rl()) * (bud ? 0.55 : 1), open, curl: bud ? -0.15 : wh.curl * (0.85 + 0.3 * rl()), cup: bud ? Math.max(wh.cup, 0.85) : wh.cup, cupTip: wh.cupTip ?? 0.7, ruffle: bud ? 0 : wh.ruffle ?? 0.01, crinkle: wh.crinkle ?? 0.01,
        twist: (wh.twist ?? 0.08) * (rl() - 0.5) * 2, lift: wi * S * 0.004, col: jit(rl, col0), kind: bud ? KIND.static : KIND.petal, theta: bud ? 0 : open - closedA, delay: o.delay, ao0: 0.5 + 0.1 * wi, ao1: 1, flutter: 0.0018 });
    } });
  if (bud) return;
  const c = h.centre; if (!c) return; const P = F.P, U = F.U, q = clamp(ctx.q, 0.4, 1.2);
  const stamens = (n, ring, len, out, fil, anth, ar) => { for (let k = 0; k < n; k++) { const az = k * GOLDEN, rr = ring * (0.85 + 0.3 * rl()), b = add(add(P, mul(radial(F, az), rr)), mul(U, S * 0.01)), d = norm(add(mul(U, Math.cos(out)), mul(radial(F, az), Math.sin(out)))), L = len * (0.8 + 0.4 * rl()), tip = add(add(b, mul(d, L)), mul(U, L * 0.15));
    if (c.threads) ctx.threads.push({ pts: [b, add(lerp3(b, tip, 0.5), mul(U, L * 0.08)), tip], r: ar * 0.4, c0: fil, c1: mix3(fil, [1, 0.95, 0.9], 0.5), delay: Math.min(0.99, (o.delay ?? 0) + 0.2) }); else rod(ctx, [[b[0], b[1], b[2], ar * 0.28], [tip[0], tip[1], tip[2], ar * 0.2]], fil, { sides: 3, kind: KIND.centre, delay: o.delay, cap: false, swayAt: () => F.sway }); ball(ctx, tip, ar, anth, { delay: o.delay, U: d, stretch: 1.4, sway: F.sway, hinge: P }); } };
  if (c.type === 'pod') {
    const R = S * 0.075, pc = srgb(c.pod);
    addLathe(ctx.pb, [[0.0005, 0], [R * 0.75, S * 0.02], [R, S * 0.07], [R * 0.95, S * 0.11], [R * 0.62, S * 0.135], [R * 0.2, S * 0.14]], { C: P, U, segs: 10, id: pid('pod'), col: ctx.wcol(pc), colAt: (t) => ctx.wcol(mix3(pc, mul(pc, 1.15), t)), sway: F.sway, kind: KIND.centre, delay: o.delay, hinge: P, phase: rl() * TAU, hk: rl() });
    floret(ctx, add(P, mul(U, S * 0.139)), U, R * 1.18, c.stigma, srgb('#4a3050'), { kind: KIND.centre, delay: o.delay, cup: -0.35, hinge: P, sway: F.sway });
    stamens(Math.round(c.stamens * q), R * 1.05, S * 0.085, 0.55, srgb(c.filament), srgb(c.anther), S * 0.0062);
  } else if (c.type === 'boss') {
    ball(ctx, add(P, mul(U, S * 0.05)), S * 0.085, srgb(c.boss), { delay: o.delay, U, stretch: 0.8, sway: F.sway, hinge: P });
    stamens(Math.round(c.stamens * q), S * 0.07, S * 0.075, 0.75, srgb(c.filament), srgb(c.anther), S * 0.011);
  } else if (c.type === 'stamens') {
    ball(ctx, add(P, mul(U, S * 0.02)), S * 0.05, srgb('#d8e0a0'), { delay: o.delay, U, sway: F.sway, hinge: P });
    stamens(Math.round(c.stamens * q), S * 0.03, S * (c.len ?? 0.1), 0.6, srgb(c.filament), srgb(c.anther), S * 0.006 * (c.antherK ?? 1));
  } else if (c.type === 'pistil') {
    const top = add(P, mul(U, S * 0.2)); rod(ctx, [[P[0], P[1], P[2], S * 0.03], [top[0], top[1], top[2], S * 0.025]], srgb('#c8d080'), { sides: 5, kind: KIND.centre, delay: o.delay, swayAt: () => F.sway });
    for (let k = 0; k < 3; k++) ball(ctx, add(top, mul(radial(F, k * TAU / 3), S * 0.02)), S * 0.022, srgb(c.stigma), { delay: o.delay, sway: F.sway, hinge: P });
    stamens(c.stamens, S * 0.05, S * 0.17, 0.12, srgb(c.filament), srgb(c.anther), S * 0.014);
  }
};
HEADS.rose = (ctx, F, h, o) => {
  const S = h.size * (o.scale ?? 1), col0 = srgb(o.color ?? h.color), rl = ctx.rl, bud = o.bud, P = F.P, U = F.U, gc = srgb('#4a6a2c');
  addLathe(ctx.pb, [[0.0005, -S * 0.1], [S * 0.05, -S * 0.07], [S * 0.07, -S * 0.03], [S * 0.06, 0]], { C: P, U, segs: ctx.cheap ? 6 : 10, id: pid('solid'), col: gc, sway: F.sway, kind: KIND.static, hinge: P, phase: 0, hk: 0.5 });
  for (let k = 0; k < 5; k++) petal(ctx, F, k * TAU / 5 + 0.3, { petal: 'sepal', L: S * 0.36, open: bud ? 0.35 : 2.0, cup: 0.3, curl: bud ? 0 : 0.7, col: jit(rl, gc), kind: bud ? KIND.static : KIND.sepal, theta: bud ? 0 : 1.65, delay: o.delay, wide: 0.7, nu: 3, nv: 4 });
  if (ctx.cheap && !bud) { floret(ctx, add(P, mul(U, S * 0.12)), U, S * 0.44, 'rose', col0, { delay: o.delay, cup: 0.9 }); ball(ctx, add(P, mul(U, S * 0.15)), S * 0.16, mul(col0, 0.8), { delay: o.delay, sway: F.sway }); return; }
  // the heart: petals wrapped round the axis on a spiral (each the next by the golden angle, a little wider and taller), tight and incurved; the outer ring opens, cupped, margins rolled back to points
  const N = bud ? 9 : Math.round(h.petals * clamp(ctx.q, 0.6, 1.2)), w = ctx.wilt, row = PETALS[pid('rose')], heartK = 0.55;
  for (let i = 0; i < N; i++) {
    const k = N > 1 ? i / (N - 1) : 1; if (!bud && w > 0.45 && k > 0.5 && rl() < (w - 0.35)) continue;
    const az = i * GOLDEN + (rl() - 0.5) * 0.2, col = mix3(jit(rl, col0, 0.05), mul(col0, 0.8), (1 - k) * 0.3);
    if (bud || k < heartK) {
      const kh = bud ? k : k / heartK, r0 = S * lerp(0.018, 0.075, Math.pow(kh, 0.8)), L = S * (bud ? lerp(0.24, 0.32, kh) : lerp(0.24, 0.36, kh)), span = lerp(3.4, 2.1, kh), open = bud ? 0.02 + 0.06 * kh : lerp(0.03, 0.32, kh) + (rl() - 0.5) * 0.05;
      petal(ctx, F, az, { petal: 'rose', L, open, wrapR: r0, wrapGrow: bud ? 0.1 : 0.25 + 0.35 * kh, wide: (span * 0.5 * r0 / L) / row.w, r0, lift: S * 0.03 * (1 - kh), curl: bud ? -0.1 : lerp(-0.15, 0.35, kh), curlP: 3, roll: bud ? 0 : 0.25 * kh, ruffle: 0.006, crinkle: 0.01,
        col, kind: bud ? KIND.static : KIND.petal, theta: bud ? 0 : open * 0.5, delay: o.delay, ao0: lerp(0.35, 0.5, kh), ao1: lerp(0.55, 0.85, kh), nv: 7, flutter: 0.0004 });
    } else {
      const ko = (k - heartK) / (1 - heartK), closedA = lerp(0.2, 0.35, ko), open = lerp(0.55, 1.45, Math.pow(ko, 1.1)) + (rl() - 0.5) * 0.1;
      petal(ctx, F, az, { petal: 'rose', L: S * lerp(0.4, 0.52, ko), open, cup: lerp(0.85, 0.5, ko), cupTip: lerp(0.7, 0.3, ko), curl: lerp(0.35, 0.95, ko), curlP: 3, roll: lerp(0.9, 1.6, ko), wide: lerp(1.25, 1.0, ko), r0: S * lerp(0.07, 0.05, ko), ruffle: 0.012 + 0.012 * ko, crinkle: 0.012, twist: (rl() - 0.5) * 0.15,
        col, kind: KIND.petal, theta: Math.max(open - closedA, 0), delay: o.delay, ao0: lerp(0.5, 0.65, ko), ao1: 1, nu: 6, nv: 8, flutter: 0.0008 });
    }
  }
};
HEADS.peony = (ctx, F, h, o) => {
  const S = h.size * (o.scale ?? 1), c1 = srgb(o.color ?? h.color), c2 = srgb(h.inner ?? h.color), rl = ctx.rl, bud = o.bud, gc = srgb('#4a6a2c');
  for (let k = 0; k < 5; k++) petal(ctx, F, k * TAU / 5, { petal: 'sepal', L: S * 0.2, open: bud ? 0.4 : 1.7, cup: 0.7, curl: 0.3, col: jit(rl, gc), kind: bud ? KIND.static : KIND.sepal, theta: bud ? 0 : 1.2, delay: o.delay, wide: 1.4, nu: 3, nv: 4 });
  if (bud) { for (let k = 0; k < 5; k++) petal(ctx, F, k * TAU / 5 + 0.6, { petal: 'peony-guard', L: S * 0.24, open: 0.1, cup: 1.1, curl: -0.6, col: jit(rl, mix3(c1, gc, 0.25)), kind: KIND.static, wide: 1.3, nu: 4, nv: 5 }); return; }
  if (ctx.cheap) { floret(ctx, add(F.P, mul(F.U, S * 0.1)), F.U, S * 0.48, 'peony-guard', c1, { delay: o.delay, cup: 0.8 }); ball(ctx, add(F.P, mul(F.U, S * 0.16)), S * 0.2, c2, { delay: o.delay, sway: F.sway }); return; }
  for (let k = 0; k < h.guards; k++) { const az = k * TAU / h.guards + (rl() - 0.5) * 0.3, open = 1.0 + (rl() - 0.5) * 0.25;
    petal(ctx, F, az, { petal: 'peony-guard', L: S * 0.46 * (0.9 + 0.2 * rl()), open, cup: 0.8, curl: 0.25, ruffle: 0.035, ruffleN: 4, crinkle: 0.045, col: jit(rl, c1), kind: KIND.petal, theta: open - 0.15, delay: o.delay, ao0: 0.5, nu: 6, nv: 7 }); }
  const N = Math.round(h.inner_n * clamp(ctx.q, 0.5, 1.2));
  for (let i = 0; i < N; i++) { const k = i / Math.max(N - 1, 1), az = i * GOLDEN + (rl() - 0.5) * 0.5, open = lerp(0.12, 0.95, Math.pow(k, 0.8)) + (rl() - 0.5) * 0.3;
    petal(ctx, F, az, { petal: 'peony-inner', L: S * lerp(0.2, 0.32, rl()), open, cup: 0.6 + 0.3 * rl(), curl: (rl() - 0.5) * 0.9, twist: (rl() - 0.5) * 1.0, ruffle: 0.06, ruffleN: 5, crinkle: 0.07, r0: S * lerp(0.01, 0.14, k), lift: S * 0.06 * (1 - k),
      col: jit(rl, mix3(c2, c1, k * 0.6)), kind: KIND.petal, theta: Math.max(open - 0.05, 0) * 0.6, delay: o.delay, ao0: lerp(0.3, 0.6, k), ao1: lerp(0.6, 1, k), nu: 4, nv: 5, flutter: 0.0006 }); }
};
HEADS.composite = (ctx, F, h, o) => {
  const S = h.size * (o.scale ?? 1), col0 = srgb(o.color ?? h.color), rl = ctx.rl, bud = o.bud, P = F.P, U = F.U, dR = S * (h.discR ?? 0.1), pc = srgb(h.phyllary ?? '#5a7a38');
  if (bud) { ball(ctx, add(P, mul(U, S * 0.06)), S * 0.13, pc, { kind: KIND.static, U, stretch: 0.85, sway: F.sway }); if (!ctx.cheap) for (let k = 0; k < 6; k++) petal(ctx, F, k * TAU / 6, { petal: h.ray, L: S * 0.16, open: 0.12, cup: 0.6, col: col0, kind: KIND.static, nu: 2, nv: 3, lift: S * 0.05 }); return; }
  if (ctx.cheap) { floret(ctx, add(P, mul(U, S * 0.02)), U, S * 0.5, h.far, col0, { delay: o.delay, cup: 0.15 }); return; }
  if (h.disc) addDisc(ctx.pb, { C: add(P, mul(U, S * 0.006)), U, r: dR, dome: dR * (h.dome ?? 0.2), rings: S > 0.15 ? 8 : 5, segs: S > 0.15 ? 28 : 16, id: pid(h.disc), col: [1, 1, 1], sway: F.sway, kind: KIND.centre, delay: o.delay, phase: rl() * TAU, hk: rl() });
  if (h.inner) { for (let k = 0; k < 9; k++) { const az = k * GOLDEN, rr = S * 0.07 * Math.sqrt((k + 0.5) / 9), d = norm(add(U, mul(radial(F, az), 0.8 * rr / (S * 0.07)))); floret(ctx, add(add(P, mul(radial(F, az), rr)), mul(U, S * 0.06)), d, S * 0.05, h.inner, mul(col0, 0.55), { kind: KIND.centre, delay: o.delay, cup: 0.5, hinge: P, sway: F.sway }); }
    addLathe(ctx.pb, [[0.0005, -S * 0.2], [S * 0.055, -S * 0.17], [S * 0.085, -S * 0.09], [S * 0.08, -S * 0.01], [S * 0.06, S * 0.03]], { C: P, U, segs: 10, id: pid('pod'), col: srgb(h.involucre), sway: F.sway, kind: KIND.static, hinge: P, phase: 0, hk: 0.5 }); }
  // rows: h.rows = [{ ray, n, len, open, curl, color }] from the outside in (each row a step shorter, sitting a little higher, opening a little later); else the whorls of one ray
  const rows = h.rows ?? Array.from({ length: h.whorls ?? 1 }, (_, wi) => ({ ray: h.ray, n: h.rays, len: (h.rayLen ?? 0.4) * (1 - wi * 0.06), open: (h.rayOpen ?? 1.5) + wi * 0.06, curl: h.rayCurl ?? 0.2, r0k: 0.88, liftK: -wi * 0.004, step: 0 }));
  rows.forEach((rw, wi) => { const n = rw.n, crow = rw.color ? srgb(rw.color) : col0, r0k = rw.r0k ?? 0.94 - 0.16 * wi, liftK = rw.liftK ?? 0.009 * wi, dl = rw.step ?? 0.12 * wi;
    for (let k = 0; k < n; k++) {
      if (ctx.wilt > 0.45 && rl() < ctx.wilt - 0.35) continue;
      const az = (k + wi * 0.5) * TAU / n + (rl() - 0.5) * 0.12, open = rw.open + (rl() - 0.5) * 0.18;
      petal(ctx, F, az, { petal: rw.ray, L: S * rw.len * (0.9 + 0.2 * rl()), open, curl: rw.curl * (0.7 + 0.6 * rl()), cup: rw.cup ?? h.rayCup ?? 0.12, twist: (rl() - 0.5) * (h.rayTwist ?? 0.25), r0: h.inner ? S * 0.06 : dR * r0k, lift: liftK * S,
        ruffle: 0.012, crinkle: 0.02, col: jit(rl, crow, 0.05), kind: KIND.petal, theta: open - 0.22, delay: Math.min(0.99, (o.delay ?? 0) + dl), ao0: 0.6, ao1: 1, nu: rw.ray === 'daisy-ray' ? 3 : 4, nv: S > 0.15 ? 7 : 5 });
    } });
  if (h.disc) { const np = h.phyllaries ?? Math.round(rows[0].n * 0.7); for (let k = 0; k < np; k++) petal(ctx, F, k * GOLDEN, { petal: 'phyllary', L: S * (S > 0.15 ? 0.14 : 0.1), open: rows[0].open + 0.35, curl: 0.4, cup: 0.4, r0: dR * 0.7, lift: -S * 0.01, col: jit(rl, pc), kind: KIND.sepal, theta: rows[0].open + 0.05, delay: o.delay, nu: 3, nv: 3 }); }
};
// the radial blossom (reference 8): broad translucent petals in two rows round a dome of beads, and a firework of fine red-orange stamens with pale tips (threads)
HEADS.radial = (ctx, F, h, o) => {
  const S = h.size * (o.scale ?? 1), col0 = srgb(o.color ?? h.color), cin = srgb(h.inner ?? h.color), rl = ctx.rl, P = F.P, U = F.U, dR = S * 0.17, dl0 = o.delay ?? 0;
  if (o.bud) { for (let k = 0; k < 6; k++) petal(ctx, F, k * TAU / 6 + 0.3, { petal: h.petal, L: S * 0.22, open: 0.12, cup: 1.1, curl: -0.2, col: mix3(col0, srgb('#6a8a50'), 0.35), kind: KIND.static, nu: 4, nv: 5 }); return; }
  (h.rows ?? []).forEach((rw, j) => { for (let k = 0; k < rw.n; k++) { const az = (k + j * 0.5) * TAU / rw.n + (rl() - 0.5) * 0.15, open = rw.open + (rl() - 0.5) * 0.12;
    petal(ctx, F, az, { petal: h.petal, L: S * rw.len * (0.9 + 0.2 * rl()), open, cup: 0.42 + 0.2 * j, curl: rw.curl * (0.8 + 0.4 * rl()), r0: dR * (0.95 - 0.4 * j), lift: S * 0.025 * j, ruffle: 0.02, crinkle: 0.03,
      col: jit(rl, j ? mix3(col0, cin, 0.45) : col0, 0.05), kind: KIND.petal, theta: Math.max(0.2, open - 0.25), delay: Math.min(0.99, dl0 + 0.14 * j), ao0: 0.45 + 0.1 * j, ao1: 1, nu: ctx.cheap ? 3 : 6, nv: ctx.cheap ? 3 : 8 }); } });
  const nb = Math.round((h.beads ?? 100) * (ctx.cheap ? 0.25 : clamp(ctx.q, 0.5, 1.2))), bc = srgb(h.bead ?? h.color);
  for (let i = 0; i < nb; i++) { const y = 1 - (i + 0.5) / nb * 0.95, r = Math.sqrt(Math.max(0, 1 - y * y)), az = i * GOLDEN, dir = norm(add(mul(U, y), mul(radial(F, az), r))), p = add(add(P, mul(U, dR * 0.15)), add(mul(U, dR * 0.62 * y), mul(radial(F, az), dR * 0.92 * r)));
    ball(ctx, p, S * 0.016 * (0.8 + 0.45 * rl()) * (0.8 + 0.3 * y), jit(rl, mix3(bc, srgb('#e8d8ff'), 0.25 * y), 0.08), { row: 'bead', kind: KIND.centre, delay: Math.min(0.99, dl0 + 0.25), U: dir, sides: ctx.cheap ? 3 : 6, rings: ctx.cheap ? 2 : 4, sway: F.sway, hinge: P }); }
  if (!ctx.cheap) { const nt = Math.round((h.burst ?? 120) * clamp(ctx.q, 0.5, 1.2)), c0 = srgb(h.burstCol ?? '#ff4a1c'), c1 = srgb(h.burstTip ?? '#ffe8c8');
    for (let i = 0; i < nt; i++) { const az = i * GOLDEN + rl() * 0.2, e = 0.55 + 0.7 * Math.pow(rl(), 0.8), d = norm(add(mul(radial(F, az), Math.cos(e)), mul(U, Math.sin(e)))), b = add(add(P, mul(U, dR * 0.35)), mul(radial(F, az), dR * (0.8 + 0.25 * rl()))), L = S * (0.32 + 0.32 * rl()), pts = [];
      for (let k = 0; k <= 5; k++) { const t = k / 5; pts.push(add(add(b, mul(d, L * t)), mul(U, -0.12 * L * t * t))); }
      ctx.threads.push({ pts, r: S * 0.0024, c0, c1, delay: Math.min(0.99, dl0 + 0.35 + 0.2 * rl()) }); } }
};
HEADS.bells = (ctx, F, h, o) => {
  const pts = o.stalk, col0 = srgb(o.color ?? h.color), rl = ctx.rl, n = Math.round(h.count * (ctx.cheap ? 0.45 : clamp(ctx.q, 0.6, 1.2))), side0 = rl() * TAU, nl = h.lobes;
  for (let i = 0; i < n; i++) {
    const s = n > 1 ? i / (n - 1) : 1, t = lerp(h.from, 0.985, s), a = at(pts, t), budB = s > 0.8 || o.bud, S = h.size * (o.scale ?? 1) * lerp(1, h.taper ?? 0.62, s) * (budB ? 0.55 : 1);
    const az = h.oneSide ? side0 + (rl() - 0.5) * 1.6 : i * GOLDEN, hz = norm([Math.cos(az), 0, Math.sin(az)]), out = norm(sub(hz, mul(a.d, dot(hz, a.d)))), nod = h.nod * (0.85 + 0.3 * rl()) + (budB ? 0.4 : 0);
    const Ub = norm(add(mul(out, Math.cos(nod)), mul(DOWN, Math.sin(nod)))), ped = add(a.p, mul(norm(add(out, mul(a.d, 0.4))), S * 0.32)), sw = ctx.sw(a.p[1]);
    rod(ctx, [[a.p[0], a.p[1], a.p[2], a.r * 0.35], [ped[0], ped[1], ped[2], a.r * 0.25]], srgb(ctx.spec.stem), { sides: 3, cap: false, swayAt: () => sw, delay: s * 0.85 });
    const Fb = frame(ped, Ub, sw);
    if (ctx.cheap) { floret(ctx, add(ped, mul(Ub, S * 0.5)), Ub, S * 0.42, h.bell, budB ? mix3(col0, srgb('#7a9a5a'), 0.4) : col0, { delay: s * 0.85 }); continue; }
    if (h.pea) {   // a pea flower facing out: an upright banner with a pale heart, two keel petals below; buds are small closed pods
      const Fp = frame(ped, norm(add(out, [0, 0.35, 0])), sw), upIn = norm(sub(UP, mul(Fp.U, dot(UP, Fp.U)))), azUp = Math.atan2(dot(upIn, Fp.B), dot(upIn, Fp.A));
      if (budB) { ball(ctx, add(ped, mul(Fp.U, S * 0.3)), S * 0.26, mix3(col0, srgb('#8a9a6a'), 0.3), { kind: KIND.static, U: Fp.U, stretch: 1.4, sway: sw }); continue; }
      petal(ctx, Fp, azUp, { petal: h.banner, L: S * 0.9, open: 0.35, cup: 0.5, curl: 0.55, col: jit(rl, mix3(col0, srgb('#f4f0ff'), 0.2)), kind: KIND.petal, theta: 0.3, delay: s * 0.85, nu: ctx.q > 1 ? 4 : 3, nv: ctx.q > 1 ? 5 : 4, ao0: 0.6 });
      for (const sg of [-1, 1]) petal(ctx, Fp, azUp + Math.PI + sg * 0.6, { petal: h.bell, L: S * 0.75, open: 0.9, cup: 0.9, curl: -0.1, col: jit(rl, col0, 0.05), kind: KIND.petal, theta: 0.5, delay: s * 0.85, nu: ctx.q > 1 ? 3 : 2, nv: ctx.q > 1 ? 4 : 3, ao0: 0.5 });
      continue; }
    if (h.flare) {   // an open flower facing out: sepals spread flat round a dark bee, a spur behind standing up; buds are small round pods
      if (budB) { ball(ctx, add(ped, mul(Ub, S * 0.25)), S * 0.24, mix3(col0, srgb('#7a9a6a'), 0.35), { kind: KIND.static, U: Ub, stretch: 1.25, sway: sw }); continue; }
      for (let k = 0; k < nl; k++) petal(ctx, Fb, k * TAU / nl + 0.3 + (rl() - 0.5) * 0.2, { petal: h.bell, L: S * 0.55 * (0.9 + 0.2 * rl()), open: h.flare + (rl() - 0.5) * 0.15, cup: 0.35, curl: 0.15, col: jit(rl, col0, 0.05), kind: KIND.petal, theta: h.flare - 0.2, delay: s * 0.85, nu: ctx.q > 1 ? 4 : 3, nv: ctx.q > 1 ? 5 : 3, ao0: 0.55, ao1: 1 });
      if (h.eye) floret(ctx, add(ped, mul(Ub, S * 0.1)), Ub, S * 0.16, h.eye, srgb(h.eyeCol ?? '#2a1a3a'), { kind: KIND.centre, delay: s * 0.85, cup: 0.6, sway: sw });
      if (h.spur) { const sp = add(add(ped, mul(Ub, -S * h.spur)), mul(UP, S * h.spur * 0.45)); rod(ctx, [[ped[0], ped[1], ped[2], S * 0.06], [sp[0], sp[1], sp[2], S * 0.02]], mix3(col0, srgb('#4a5aa0'), 0.2), { sides: 3, cap: false, kind: KIND.static, swayAt: () => sw, delay: s * 0.85 }); }
      continue; }
    for (let k = 0; k < nl; k++) {
      const azl = k * TAU / nl + 0.3, R = radial(Fb, azl), lower = Math.max(0, -dot(R, UP)), lip = 1 + ((h.lip ?? 1) - 1) * lower;
      petal(ctx, Fb, azl, { petal: h.bell, L: S * lip * (h.tube ?? 1), open: budB ? 0.03 : h.urn ? 0.07 : h.tube ? 0.09 : 0.16, cup: (Math.PI / nl) / 1.25 * 1.2, cupTip: budB ? 1 : 0.55, curl: budB ? -0.05 : h.urn ? 0.02 : (h.recurve ?? 0.55) * (0.8 + 0.4 * lower) * (h.tube ? 0.3 : 1), curlP: 5, wide: 1.18, tipCurl: h.urn && !budB ? 1.0 : h.tube && !budB ? 0.8 : undefined, col: budB ? mix3(jit(rl, col0), srgb('#7a9a5a'), 0.35) : jit(rl, col0, 0.05),
        kind: budB ? KIND.static : KIND.petal, theta: budB ? 0 : 0.12, delay: s * 0.85, ao0: 0.35, ao1: 1, nu: ctx.q > 1 ? 4 : 3, nv: ctx.q > 1 ? 6 : 4 });
    }
  }
};
HEADS.pincushion = (ctx, F, h, o) => {
  // a dome of tubular florets over a dark core, each turned out along the dome, the outer ring larger (h.outerK) and of its own row (h.outer), pale anthers (h.pins) standing out of every other floret; h.cover how far down the dome the florets go (0..2 of the radius from the top), green bracts under it. Cheap: one floret card over the core
  const S = h.size * (o.scale ?? 1), R = S * 0.5, P = F.P, U = F.U, C = add(P, mul(U, R * 0.35)), col0 = srgb(o.color ?? h.color), rl = ctx.rl, pc = srgb(h.phyllary ?? '#5a7a40');
  if (o.bud) { ball(ctx, add(P, mul(U, R * 0.4)), R * 0.55, mix3(col0, pc, 0.6), { kind: KIND.static, U, stretch: 0.9, sway: F.sway }); return; }
  ball(ctx, C, R * 0.82, mul(col0, 0.55), { kind: KIND.centre, U, stretch: 0.7, sides: ctx.cheap ? 5 : 7, rings: ctx.cheap ? 3 : 4, delay: o.delay, sway: F.sway, hinge: P });
  if (ctx.cheap) { floret(ctx, add(C, mul(U, R * 0.5)), U, R * 1.15, h.far ?? h.petal, col0, { delay: o.delay, cup: 0.45, sway: F.sway }); return; }
  const n = Math.round(h.count * clamp(ctx.q, 0.4, 1.2)), cover = h.cover ?? 0.8, coarse = ctx.q < 0.5;
  for (let i = 0; i < n; i++) { const y = 1 - (i + 0.5) / n * cover, r = Math.sqrt(Math.max(0, 1 - y * y)), d = norm(add(mul(U, y), mul(radial(F, i * GOLDEN), r))), rim = smooth(0.35, 0.9, 1 - y), p = add(C, add(mul(U, R * 0.6 * y), mul(radial(F, i * GOLDEN), R * r)));
    const outer = h.outer && rim > 0.55;
    floret(ctx, add(p, mul(d, R * 0.08)), norm(add(d, mul(U, 0.3))), h.florR * lerp(1, h.outerK ?? 1.8, rim) * (0.85 + 0.3 * rl()), outer ? h.outer : h.petal, jit(rl, outer ? mix3(col0, srgb('#ffffff'), 0.08) : col0, 0.06), { delay: Math.min(0.99, (o.delay ?? 0) + rim * 0.3 + rl() * 0.15), cup: outer ? 0.2 : 0.55, sway: F.sway, hinge: P, grid: ctx.res ? 2 : undefined });
    if (h.pins && !coarse && i % 2 === 0) ball(ctx, add(p, mul(d, R * 0.32)), S * 0.018, srgb(h.pins), { kind: KIND.centre, delay: Math.min(0.99, (o.delay ?? 0) + 0.35), sides: 3, rings: 2, sway: F.sway, hinge: P }); }
  if (h.collar) { const nc = coarse ? Math.ceil(h.collarN * 0.5) : h.collarN, cc = srgb(h.collarCol ?? h.color); for (let k = 0; k < nc; k++) petal(ctx, F, k * TAU / nc + (rl() - 0.5) * 0.15, { petal: h.collar, L: S * (h.collarLen ?? 0.6) * (0.9 + 0.2 * rl()), open: 1.4 + (rl() - 0.5) * 0.15, cup: 0.3, curl: 0.2, r0: R * 0.45, col: jit(rl, cc, 0.05), kind: KIND.petal, theta: 1.2, delay: o.delay, nu: 3, nv: coarse ? 3 : 4, ao0: 0.55 }); return; }
  const nb = coarse ? 5 : 9; for (let k = 0; k < nb; k++) petal(ctx, F, k * TAU / nb + 0.2, { petal: 'phyllary', L: S * 0.32, open: 1.75, cup: 0.4, curl: 0.3, r0: R * 0.5, col: jit(rl, pc), kind: KIND.sepal, theta: 1.4, delay: o.delay, nu: 2, nv: 3 });
};
HEADS.spike = (ctx, F, h, o) => {
  // h.petal the floret row (lavender), h.reach how far a floret stands out from the stem (in floret sizes, 0.8), h.calyxK the calyx under a floret (0.55; 0: none, a foxtail lily's stars stand on bare pedicels), h.buds the share of the spike from its foot where the buds start (0.7), h.perLow and h.whorlsLow the florets to a whorl and the whorls on a coarse head (a carpet's: florets cost two triangles there, so keep them dense), h.core a tapering candle under the florets in the calyx's colour, so the gaps between them read as the spike's body and not as sky
  const pts = o.stalk, col0 = srgb(o.color ?? h.color), cal = srgb(h.calyx), rl = ctx.rl, coarse = ctx.q < 0.5, nw = coarse && h.whorlsLow ? h.whorlsLow : Math.round(h.whorls * clamp(ctx.q, 0.6, 1.2)), per = h.perLow && coarse ? h.perLow : h.per;
  const row = h.petal ?? 'lavender', reach = h.reach ?? 0.8, calK = h.calyxK ?? 0.55, budAt = h.buds ?? 0.7;
  if (ctx.cheap) { for (let k = 0; k < 3; k++) { const a = at(pts, lerp(h.from + 0.04, 0.97, k / 2)); ball(ctx, a.p, h.size * 2.2 * (1 - 0.2 * k), mix3(cal, col0, 0.6), { kind: KIND.static, U: a.d, stretch: 1.9, sway: ctx.sw(a.p[1]) }); } return; }
  if (h.core) rod(ctx, Array.from({ length: 7 }, (_, i) => { const s = i / 6, a = at(pts, lerp(h.from - 0.01, 0.995, s)); return [a.p[0], a.p[1], a.p[2], Math.max(0.0008, h.size * (o.scale ?? 1) * reach * h.core * (1 - 0.35 * s) * (1 - 0.75 * s * s))]; }),
    mul(mix3(cal, col0, 0.5), 0.62), { sides: h.coreSides ?? 5, kind: KIND.static });
  for (let w = 0; w < nw; w++) { const s = w / Math.max(nw - 1, 1), t = lerp(h.from, 1, s), a = at(pts, t), S = h.size * (o.scale ?? 1) * (1 - 0.35 * s), sw = ctx.sw(a.p[1]), side = perp(a.d), jw = h.core ? rl() * 1.2 : 0;
    for (let k = 0; k < per; k++) { const dir = rot(side, a.d, (k / per) * TAU + w * 0.9 + jw), budB = (h.topDown ? 1 - s : s) > budAt || o.bud || rl() < 0.15, p = add(a.p, mul(dir, S * (budB && !calK ? reach * 0.45 : reach)));
      if (calK) ball(ctx, p, S * calK, jit(rl, cal), { kind: KIND.static, U: norm(add(dir, a.d)), stretch: 1.7, sway: sw });
      else if (budB) ball(ctx, p, S * 0.42 * (1 - 0.4 * s), jit(rl, mix3(cal, col0, 0.5)), { kind: KIND.static, U: a.d, stretch: 1.5, sides: 3, rings: 2, sway: sw });
      if (!budB) floret(ctx, add(p, mul(norm(add(dir, mul(a.d, 0.8))), S * 1.2)), norm(add(dir, mul(a.d, 0.6))), S * 1.05, row, jit(rl, col0), { delay: s * 0.8, cup: 0.4, sway: sw, grid: ctx.res ? 2 : undefined }); } }
};
HEADS.globe = (ctx, F, h, o) => {
  // h.countLow the florets on a coarse head (a carpet's, where a floret is two triangles), h.coreDark how much darker the pom-pom's core is than its florets (0.2), h.jag how far a floret's tip sinks into the ball (0..1 of R), so the ball reads as stars over a dark heart with a broken edge and not as a smooth sphere
  const S = h.size * (o.scale ?? 1), R = S * 0.5, C = add(F.P, mul(F.U, R * (h.lift ?? 0.95))), col0 = srgb(o.color ?? h.color), rl = ctx.rl, n = !ctx.cheap && ctx.q < 0.5 && h.countLow ? h.countLow : Math.round(h.count * (ctx.cheap ? 0.28 : clamp(ctx.q, 0.5, 1.2))), jag = h.jag ?? 0;
  if (o.bud) { ball(ctx, add(F.P, mul(F.U, S * 0.2)), S * 0.2, mix3(col0, srgb('#a0b080'), 0.6), { kind: KIND.static, U: F.U, stretch: 1.6, sway: F.sway }); return; }
  ball(ctx, C, R * 0.18, srgb('#6a5a80'), { kind: KIND.centre, delay: o.delay, sway: F.sway });
  // a POM-POM (h.core, 0..1 of the radius): a ball in the head's own colour, darker, under the florets, so a head of few florets (a carpet's coarse one) still reads as one dense ball; h.egg stretches the head up (the drumstick);
  // h.color2 the colour of the lower florets (a drumstick opens from the top, green below)
  const E = h.egg ?? 1, c2 = h.color2 ? srgb(h.color2) : null;
  if (h.core) ball(ctx, C, R * h.core, mul(col0, 1 - (h.coreDark ?? 0.2)), { kind: KIND.petal, U: F.U, stretch: E, sides: ctx.cheap ? 6 : 10, rings: ctx.cheap ? 4 : 6, delay: o.delay, sway: F.sway, hinge: C });
  const fine = !ctx.cheap && ctx.q >= 0.5;
  for (let i = 0; i < n; i++) { const y = 1 - (i + 0.5) / n * (h.cap ?? 1.8), r = Math.sqrt(Math.max(0, 1 - y * y)), d = norm(add(mul(F.U, y), mul(radial(F, i * GOLDEN), r))), tip = add(C, add(mul(d, R * (jag ? 1 - jag * rl() : 1)), mul(F.U, (E - 1) * y * R)));
    if (fine) rod(ctx, [[C[0], C[1], C[2], 0.0005], [tip[0], tip[1], tip[2], 0.00035]], srgb('#7a8a50'), { sides: 3, cap: false, kind: KIND.centre, delay: o.delay, swayAt: () => F.sway });
    const col = c2 ? mix3(col0, c2, clamp((0.25 - y) * 0.9, 0, 1)) : col0;
    floret(ctx, tip, d, h.florR * (ctx.cheap ? 1.5 : 1), h.petal, jit(rl, col, 0.08), { delay: (o.delay ?? 0) + rl() * 0.3, cup: 0.6, sway: F.sway, hinge: C, grid: ctx.res ? 2 : undefined }); }
};
HEADS.umbel = (ctx, F, h, o) => {
  const S = h.size * (o.scale ?? 1), col0 = srgb(o.color ?? h.color), rl = ctx.rl, n = Math.round(h.rays * (ctx.cheap ? 0.45 : clamp(ctx.q, 0.5, 1.2))), m = ctx.cheap ? 5 : Math.round(h.umbellet * clamp(ctx.q, 0.5, 1.2)), sc = srgb(ctx.spec.stem);
  if (o.bud) { ball(ctx, add(F.P, mul(F.U, S * 0.08)), S * 0.12, srgb('#8aa060'), { kind: KIND.static, U: F.U, stretch: 1.3, sway: F.sway }); return; }
  for (let j = 0; j < n; j++) {
    const az = j * GOLDEN, rho = Math.sqrt((j + 0.5) / n), end = add(add(F.P, mul(radial(F, az), S * 0.5 * rho)), mul(F.U, S * (0.2 + 0.1 * (1 - h.flat) * (1 - rho * rho)) + (rl() - 0.5) * S * 0.03)), mid = add(lerp3(F.P, end, 0.5), mul(F.U, -S * 0.04 * rho));
    if (!ctx.cheap || j % 2 === 0) rod(ctx, [[F.P[0], F.P[1], F.P[2], 0.0006], [mid[0], mid[1], mid[2], 0.0005], [end[0], end[1], end[2], 0.0004]], sc, { sides: 3, cap: false, kind: KIND.centre, delay: o.delay, swayAt: () => F.sway });
    const Ru = S * (0.1 + 0.03 * (1 - h.flat)), Fu = frame(end, norm(add(F.U, mul(radial(F, az), rho * (1 - h.flat) * 0.8))), F.sway);
    for (let f = 0; f < m; f++) { const a2 = f * GOLDEN + rl(), r2 = Math.sqrt((f + 0.5) / m), p = add(add(end, mul(radial(Fu, a2), Ru * r2)), mul(Fu.U, Ru * 0.35 * (1 - r2 * r2))), big = 1 + 0.5 * r2 * rho;
      if (!ctx.cheap && f % 3 === 0) rod(ctx, [[end[0], end[1], end[2], 0.0003], [p[0], p[1], p[2], 0.00022]], sc, { sides: 3, cap: false, kind: KIND.centre, delay: o.delay, swayAt: () => F.sway });
      floret(ctx, p, norm(add(Fu.U, mul(radial(Fu, a2), r2 * 0.5))), h.florR * big * (ctx.cheap ? 1.8 : 1), h.petal, jit(rl, col0, 0.04), { delay: (o.delay ?? 0) + rl() * 0.3, cup: 0.3, sway: F.sway, hinge: end, grid: ctx.res ? 2 : undefined }); }
  }
  if (h.dark && !ctx.cheap) floret(ctx, add(F.P, mul(F.U, S * 0.24)), F.U, h.florR * 1.8, 'umbellifer-dark', srgb('#5a2048'), { delay: o.delay, sway: F.sway });
};
HEADS.clover = (ctx, F, h, o) => {
  const S = h.size * (o.scale ?? 1), R = S * 0.5, C = add(F.P, mul(F.U, R * 0.8)), col0 = srgb(o.color ?? h.color), rl = ctx.rl, n = ctx.cheap ? 10 : Math.round(h.count * clamp(ctx.q, 0.5, 1.2));
  ball(ctx, C, R * 0.62, mix3(col0, srgb('#f0d8e4'), 0.35), { kind: KIND.centre, delay: o.delay, sway: F.sway, sides: ctx.cheap ? 5 : 10, rings: ctx.cheap ? 3 : 6 });
  if (o.bud) return;
  for (let i = 0; i < n; i++) { const y = 1 - (i + 0.5) / n * 1.55, d = norm(add(mul(F.U, y), mul(radial(F, i * GOLDEN), Math.sqrt(Math.max(0, 1 - y * y))))), old = y < -0.25, open = Math.acos(clamp(dot(d, F.U), -1, 1)) + (old ? 0.45 : -0.1);
    const hz = sub(d, mul(F.U, dot(d, F.U))), Fr = { ...F, P: add(C, mul(d, R * 0.5)) }, az = Math.atan2(dot(hz, F.B), dot(hz, F.A));
    petal(ctx, Fr, az, { petal: h.petal, L: R * 0.5, open, cup: 1.0, curl: old ? 0.6 : 0.25, col: old ? mix3(col0, BROWN, 0.65) : jit(rl, col0, 0.08), kind: KIND.petal, theta: 0, delay: (o.delay ?? 0) + (1 - y) * 0.3, nu: 2, nv: 3, ao0: 0.6, flutter: 0.0003 }); }
};
HEADS.mophead = (ctx, F, h, o) => {
  const S = h.size * (o.scale ?? 1), R = S * 0.5, C = add(F.P, mul(F.U, R * 0.5)), c1 = srgb(o.color ?? h.color), c2 = srgb(h.color2 ?? h.color), rl = ctx.rl, n = Math.round(h.count * (ctx.cheap ? 0.2 : clamp(ctx.q, 0.5, 1.2))), tint = rl();
  ball(ctx, C, R * 0.8, srgb('#3a5a2a'), { kind: KIND.static, U: F.U, stretch: 0.85, sway: F.sway });
  if (o.bud) return;
  for (let i = 0; i < n; i++) { const y = 1 - (i + 0.5) / n * 1.3, d = norm(add(mul(F.U, y), mul(radial(F, i * GOLDEN), Math.sqrt(Math.max(0, 1 - y * y))))), m = clamp(0.5 + 0.5 * Math.sin(d[0] * 5 + d[2] * 3 + tint * 6) * 0.8 + (tint - 0.5) * 0.6, 0, 1);
    floret(ctx, add(C, mul(d, R * (0.92 + 0.08 * rl()))), norm(add(d, mul(F.U, 0.3))), S * 0.085 * (ctx.cheap ? 1.8 : 0.9 + 0.2 * rl()), h.petal, jit(rl, mix3(c1, c2, m), 0.06), { delay: (o.delay ?? 0) + rl() * 0.4, cup: 0.35, sway: F.sway, hinge: C, A: radial(F, rl() * TAU) }); }
};
// ---- the garden masses. PLUME: a grass's panicle, the spike's florets on short branches up an axis that leaves the stem top and nods over by h.droop (0 upright pampas.. 1 a feather grass's pony tail); h.size the plume's length, h.width its widest half width (x size), h.branches, h.per florets to a branch, h.florR, h.color at the foot, h.color2 at the tips; the plume is fullest a third of the way up, fine at its tip
HEADS.plume = (ctx, F, h, o) => {
  const S = h.size * (o.scale ?? 1), rl = ctx.rl, c1 = srgb(o.color ?? h.color), c2 = srgb(h.color2 ?? h.color), sc = srgb(ctx.spec.stem), q = ctx.cheap ? 0.4 : clamp(ctx.q, 0.5, 1.2);
  const side = radial(F, rl() * TAU), dr = (h.droop ?? 0.2) * (0.8 + 0.4 * rl()), na = 7, ax = []; let p = F.P.slice();
  for (let i = 0; i <= na; i++) { const t = i / na, phi = dr * 1.7 * t * t, d = norm(add(mul(F.U, Math.cos(phi)), mul(side, Math.sin(phi)))); ax.push([p[0], p[1], p[2], 0.0016 * (1 - 0.6 * t)]); p = add(p, mul(d, S / na)); }
  if (o.bud) { ball(ctx, at(ax, 0.3).p, S * 0.05, mix3(c1, sc, 0.5), { kind: KIND.static, U: F.U, stretch: 4, sway: F.sway }); return; }
  rod(ctx, ax, mix3(sc, c1, 0.5), { sides: 3, cap: false, kind: KIND.centre, delay: o.delay, swayAt: () => F.sway });
  const nb = Math.max(4, Math.round(h.branches * (ctx.cheap ? 0.4 : clamp(ctx.q, 0.8, 1.2)))), per = Math.max(2, Math.round(h.per * (ctx.cheap ? 0.6 : 1))), W = S * (h.width ?? 0.15);
  for (let j = 0; j < nb; j++) {
    const t = (j + 0.5) / nb, a = at(ax, 0.04 + 0.94 * t), prof = Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.95)), 0.7), L = W * prof * (0.7 + 0.6 * rl()) + S * 0.02;
    const out = rot(perp(a.d), a.d, j * GOLDEN + rl() * 0.5), dir = norm(add(mul(out, 0.55 + 0.35 * dr), mul(a.d, 0.9 - 0.4 * dr))), end = add(a.p, mul(dir, L));
    if (!ctx.cheap && ctx.q >= 0.5) rod(ctx, [[a.p[0], a.p[1], a.p[2], 0.0005], [end[0], end[1], end[2], 0.0003]], mix3(sc, c1, 0.7), { sides: 3, cap: false, kind: KIND.centre, delay: o.delay, swayAt: () => F.sway });
    for (let k = 0; k < per; k++) { const s = (k + 0.6) / per, fp = add(add(a.p, mul(dir, L * s)), mul(perp(dir), (rl() - 0.5) * L * 0.2)), col = mix3(c1, c2, clamp(s * 0.5 + t * 0.5 + (rl() - 0.5) * 0.2, 0, 1));
      floret(ctx, fp, norm(add(out, mul(dir, 0.4))), h.florR * (1.15 - 0.35 * t) * (ctx.cheap ? 1.6 : 0.85 + 0.3 * rl()), h.petal ?? 'plume', jit(rl, col, 0.05), { delay: Math.min(0.95, (o.delay ?? 0) + (1 - t) * 0.5), cup: -0.15, sway: F.sway, hinge: a.p, A: dir, grid: ctx.res ? 2 : undefined }); }
    /* barley's awns, a long fine bristle from each grain up along the ear (h.awn metres) */
    if (h.awn > 0 && !ctx.cheap) for (let k = 0; k < per; k++) { const s = (k + 0.6) / per, fp = add(a.p, mul(dir, L * s)), ad = norm(add(mul(a.d, 0.85), mul(out, 0.25 + 0.2 * rl()))), ae = add(fp, mul(ad, h.awn * (o.scale ?? 1) * (0.8 + 0.4 * rl())));
      rod(ctx, [[fp[0], fp[1], fp[2], 0.00035], [ae[0], ae[1], ae[2], 0.00012]], mix3(c1, c2, 0.6), { sides: 3, cap: false, kind: KIND.centre, delay: o.delay, swayAt: () => F.sway }); }
  }
};
// GRASSCLUMP: a whole ornamental grass as one head, in its frame (F.P the crown on the ground, F.U up). h.blades blades rooted h.sink below the ground on a crown of radius h.crown, each a tapered sheet folded into a V along its midrib (h.fold), standing at h.rise in the centre and h.riseEdge at the edge (the habit), curling over by h.arch; a share h.dry dead and straw; then h.culms flowering stems leaning out by h.culmLean and nodding by h.culmNod, each carrying the panicle h.panicle (HEADS.plume). Counts are the species' own (not ctx.q): the carpet bakes it once
HEADS.grassclump = (ctx, F, h, o) => {
  if (ctx.spec.clumpH) { const kH = ctx.H / ctx.spec.clumpH, kS = h.size / (h.size0 || h.size); const dyed = h.color0 && h.color !== h.color0 ? { color: h.color, color2: h.color } : {}, green = h.leaf0 && ctx.spec.leaves?.color !== h.leaf0 ? { leaf: ctx.spec.leaves.color, leaf2: ctx.spec.leaves.color } : {}; h = { ...h, ...green, leafH: h.leafH * kH, culmH: h.culmH * kH, panicle: { ...h.panicle, ...dyed, size: h.panicle.size * kH * kS } }; }   /* a clump that answers the Height, Flower size and colour sliders (the older ones never did) */
  const rl = ctx.rl, cheap = ctx.cheap, n = Math.max(6, Math.round(h.blades * (cheap ? 0.4 : 1))), L1 = srgb(h.leaf), L2 = srgb(h.leaf2 ?? h.leaf), DRY = srgb(h.dryCol ?? '#b4a060'), CU = srgb(h.culm ?? ctx.spec.stem);
  const row = PETALS[pid('leaf-linear')], sink = h.sink ?? 0.02, R = h.crown ?? 0.08;
  for (let i = 0; i < n; i++) {
    const az = i * GOLDEN + rl() * 0.6, rr = Math.sqrt((i + 0.5) / n) * (0.8 + 0.2 * rl()), rise = lerp(h.rise ?? 1.2, h.riseEdge ?? 0.6, rr) + (rl() - 0.5) * 0.25, hz = radial(F, az);
    const B = add(add(F.P, mul(hz, R * rr)), mul(F.U, -sink)), Lb = (h.leafH / Math.max(0.7, Math.sin(rise))) * (1 - (h.lenVar ?? 0.3) * 0.5 + (h.lenVar ?? 0.3) * rl()) * (1 - 0.25 * rr) + sink;
    const dry = rl() < (h.dry ?? 0), col = dry ? mix3(DRY, L1, 0.15 * rl()) : mix3(L1, L2, 0.25 + 0.5 * rl() * (1 - rr * 0.5));
    addPetal(ctx.pb, { C: B, U: F.U, R: hz, L: Lb, id: pid('leaf-linear'), open: Math.PI / 2 - rise, curl: (h.arch ?? 0.8) * (0.6 + 0.6 * rl()) * (0.5 + rr) * (dry ? 1.3 : 1), curlP: 1.6, cup: (h.fold ?? 0.35) * 1.4, cupTip: 0.6,
      twist: (rl() - 0.5) * 0.6, wide: (h.bladeW * 2 / Lb) / row.w, ...(h.thin ? { thin: true } : {}), col: ctx.wcol(jit(rl, col, 0.06)), kind: KIND.static, delay: 0.02 + 0.3 * rl(), theta: 0, sway: ctx.sw(h.leafH),
      flutter: 0.002, seed: (rl() * 1e6) | 0, phase: rl() * TAU, hk: rl() * 0.999, nu: h.thin ? 2 : 3, nv: cheap ? 3 : h.nv ?? 5, ...(h.thin ? { nuLock: true } : {}), ao0: 0.45, ao1: 1, flex: 0.35 });
  }
  if (o.bud) return;
  const nc = !(h.culms[1] > 0) ? 0 : cheap ? 3 : h.culms[0] + Math.floor(rl() * (h.culms[1] - h.culms[0] + 1));   /* culms [0, 0] (stubble) has no heads, cheap or not */
  for (let c = 0; c < nc; c++) {
    const az = c * GOLDEN * 1.3 + rl(), rr = Math.sqrt(rl()) * 0.7, hz = radial(F, az), Hc = h.culmH * (0.82 + 0.3 * rl()) * (1 - 0.15 * rr), lean = (h.culmLean ?? 0.1) * (0.4 + 0.6 * rr + 0.3 * rl()), nod = (h.culmNod ?? 0) * (0.7 + 0.6 * rl());
    let p = add(add(F.P, mul(hz, R * rr)), mul(F.U, -sink)); const pts = [], ns = cheap ? 3 : 6;
    for (let k = 0; k <= ns; k++) { const t = k / ns; pts.push([p[0], p[1], p[2], 0.0013 * (1 - 0.5 * t)]); if (k === ns) break; const phi = lean + nod * t * t * 1.4, d = norm(add(mul(F.U, Math.cos(phi)), mul(hz, Math.sin(phi)))); p = add(p, mul(d, (Hc + sink) / ns)); }
    rod(ctx, pts, CU, { sides: 3, cap: false, kind: KIND.static, delay: 0.2 + 0.3 * rl() });
    const top = pts[ns].slice(0, 3), tan = norm(sub(top, pts[ns - 1].slice(0, 3)));
    (HEADS[h.panicle.type] ?? HEADS.plume)({ ...ctx, spec: { ...ctx.spec, stem: h.culm ?? ctx.spec.stem } }, frame(top, tan, ctx.sw(top[1])), h.panicle, { scale: 0.85 + 0.3 * rl(), delay: 0.35 + 0.4 * rl(), stalk: pts });
  }
};
// TOPIARY: a clipped form, h.shape ball | dome | column | cone | tiers, covered in leaf sprigs (h.leaf, a floret row of small leaves) over a dark core, so the surface reads closed and crisp; h.size its width (m), h.tall height over width (column, cone), h.count sprigs, h.sprig their radius (m), h.clip how far a sprig strays from the clipped surface (x the radius), h.color the leaves, h.color2 the fresh growth on top, h.core inside. The sprigs open like petals (they leaf out as it grows) and take the species' ramp in a carpet; the core keeps its colour. h.shells: the sprigs come in that many layers, the inner ones sunk into the form, bigger and shaded toward the core, the outer ones small and fresh, so the surface reads as a dense fuzz of tiny leaves with depth (the fur trick's stacked cut-out layers, made of the petal mesh's own cut-out florets: a sprig is two triangles in a carpet)
const shellsOf = (h, ctx) => { const NS = ctx.cheap ? 1 : Math.max(1, h.shells | 0 || 1), inK = h.shellIn ?? 0.86;
  return Array.from({ length: NS }, (_, s) => { const t = NS > 1 ? s / (NS - 1) : 1; return { s, sink: 1 - lerp(inK, 1, t), size: NS > 1 ? lerp(1.35, 0.85, t) : 1, shade: NS > 1 ? lerp(0.5, 0, t) : 0, share: NS > 1 ? lerp(0.6, 1.4, t) / NS : 1 }; }); };
const topiaryLobes = (h, R) => {
  const T = h.tall ?? 1;
  if (h.shape === 'column') return [{ y: R * T, r: R, sy: T, p: 4 }];
  if (h.shape === 'dome') return [{ y: R * 0.15, r: R, sy: 0.72 }];
  if (h.shape === 'tiers') { const r = [R, R * 0.74, R * 0.5], gap = R * 0.38; let y = 0; return r.map((ri) => { const c = y + ri; y += 2 * ri + gap; return { y: c, r: ri, sy: 0.92 }; }); }
  return [{ y: R, r: R, sy: 1 }];
};
HEADS.topiary = (ctx, F, h, o) => {
  const R = h.size * 0.5 * (o.scale ?? 1), rl = ctx.rl, c1 = srgb(o.color ?? h.color), c2 = srgb(h.color2 ?? h.color), ck = srgb(h.core ?? '#1a2e14'), clip = h.clip ?? 0.04, row = h.leaf ?? 'box';
  const n = Math.round(h.count * (ctx.cheap ? 0.3 : ctx.res && h.shells > 1 ? 0.6 : clamp(ctx.q, 0.8, 1.2))), sp = (h.sprig ?? 0.03) * (o.scale ?? 1) * (ctx.cheap ? 1.8 : 1), del = o.delay ?? 0;
  const SH = shellsOf(h, ctx), kc = SH.length > 1 ? (h.shellIn ?? 0.86) - 0.03 : 0.95;
  const put = (P, N, up, S, Rl = R) => { const fresh = S.shade ? 0 : clamp(up * 1.3 - 0.2, 0, 1) * rl(), col = mix3(mix3(c1, c2, fresh * 0.75), ck, S.shade);
    floret(ctx, add(P, mul(N, ((rl() - 0.5) * clip - S.sink) * Rl)), norm(add(N, mul(radial(F, rl() * TAU), 0.35))), sp * S.size * (0.8 + 0.4 * rl()), row, jit(rl, col, 0.07),
      { kind: KIND.petal, delay: Math.min(0.95, del + (1 - up) * 0.25 + S.s * 0.08 + rl() * 0.3), cup: -0.25, sway: F.sway * 0.3, hinge: P, A: radial(F, rl() * TAU), grid: ctx.res ? 2 : undefined }); };
  if (h.shape === 'cone') {
    const Hc = R * 2 * (h.tall ?? 2), segs = ctx.cheap ? 8 : 14, k = kc / 0.95;
    addLathe(ctx.pb, [[R * 0.94 * k, 0], [R * 0.55 * k, Hc * 0.42], [R * 0.2 * k, Hc * 0.78], [0.0005, Hc * (0.97 - (1 - k) * 0.5)]], { C: F.P, U: F.U, segs, id: pid('solid'), col: ck, sway: F.sway * 0.3, kind: KIND.static, hinge: F.P, phase: 0, hk: 0.5 });
    const sl = Math.hypot(R, Hc);
    for (const S of SH) { const m = Math.round(n * S.share);
      for (let i = 0; i < m; i++) { const t = Math.sqrt((i + 0.5) / m), az = i * GOLDEN + S.s * 2.4 + rl() * 0.3, rr = R * t, y = Hc * (1 - t), rad = radial(F, az), N = norm(add(mul(rad, Hc / sl), mul(F.U, R / sl)));
        put(add(add(F.P, mul(F.U, y)), mul(rad, rr)), N, 1 - t * 0.8, S); } }
    return;
  }
  const lobes = topiaryLobes(h, R), area = lobes.map((L) => L.r * L.r * (1 + L.sy) * 0.5), tot = area.reduce((a, b) => a + b, 0);
  if (lobes.length > 1) { const top = lobes[lobes.length - 1]; rod(ctx, [[F.P[0], F.P[1], F.P[2], 0.012], [...add(F.P, mul(F.U, top.y)), 0.008]], srgb(ctx.spec.stem ?? '#5a4a32'), { sides: 5, kind: KIND.static }); }
  lobes.forEach((L, li) => {
    const C = add(F.P, mul(F.U, L.y)), low = -0.75, pe = L.p ?? 2;
    if (pe > 2) addLathe(ctx.pb, Array.from({ length: 9 }, (_, k) => { const yy = -1 + 2 * k / 8; return [Math.max(0.0005, Math.pow(Math.max(0, 1 - Math.pow(Math.abs(yy), pe)), 1 / pe) * L.r * kc), L.y + yy * L.r * L.sy * (kc + 0.02)]; }), { C: F.P, U: F.U, segs: ctx.cheap ? 8 : 14, id: pid('solid'), col: ck, sway: F.sway * 0.3, kind: KIND.static, hinge: F.P, phase: 0, hk: 0.5 });
    else ball(ctx, C, L.r * kc, ck, { kind: KIND.static, U: F.U, stretch: L.sy, sides: ctx.cheap ? 7 : 12, rings: ctx.cheap ? 5 : 8, sway: F.sway * 0.3, hinge: F.P });
    for (const S of SH) { const m = Math.max(12, Math.round(n * S.share * area[li] / tot));
      for (let i = 0; i < m; i++) { const y = 1 - (i + 0.5) / m * (1 - low), r = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(y), pe)), 1 / pe), az = i * GOLDEN + S.s * 2.4, rad = radial(F, az), P = add(add(C, mul(rad, r * L.r)), mul(F.U, y * L.r * L.sy)), N = norm(add(mul(rad, Math.pow(r, pe - 1) / L.r), mul(F.U, Math.sign(y) * Math.pow(Math.abs(y), pe - 1) / (L.r * L.sy))));
        put(P, N, (y + 1) * 0.5 * (0.6 + 0.4 * (li + 1) / lobes.length), S, L.r); } }
  });
};
// SHRUB: a loose leafy mound (the topiary's sprigs, unclipped: h.loose strays them, KIND static, so a carpet keeps their green) studded with h.blooms heads of another type (h.bloom: { type, size, petals ... }) on its upper
// two thirds, facing out and up, a few of them buds; h.size its width, h.squash its height over width, h.leafColor / leafColor2 the leaves, h.color the flowers (the palette and the ramps repaint those)
HEADS.shrub = (ctx, F, h, o) => {
  const R = h.size * 0.5 * (o.scale ?? 1), sy = h.squash ?? 0.75, rl = ctx.rl, l1 = srgb(h.leafColor ?? '#2f5a2a'), l2 = srgb(h.leafColor2 ?? h.leafColor ?? '#5a7a3a'), ck = srgb(h.core ?? '#16280f'), C = add(F.P, mul(F.U, R * sy * 0.82));
  const n = Math.round(h.count * (ctx.cheap ? 0.3 : ctx.res && h.shells > 1 ? 0.6 : clamp(ctx.q, 0.8, 1.2))), sp = (h.sprig ?? 0.045) * (o.scale ?? 1) * (ctx.cheap ? 1.8 : 1), loose = h.loose ?? 0.14;
  // h.shells: the leaves in layers like the topiary's (shellsOf), the inner ones sunk and shaded, so the mound reads dense and leafy with depth, not cards over a dark ball
  const SH = shellsOf(h, ctx), kc = SH.length > 1 ? (h.shellIn ?? 0.86) - 0.04 : 0.9;
  ball(ctx, C, R * kc, ck, { kind: KIND.static, U: F.U, stretch: sy, sides: ctx.cheap ? 7 : 12, rings: ctx.cheap ? 5 : 8, sway: F.sway * 0.4, hinge: F.P });
  const lump = rl() * TAU;
  for (const S of SH) { const m = Math.round(n * S.share);
    for (let i = 0; i < m; i++) { const y = 1 - (i + 0.5) / m * 1.7, r = Math.sqrt(Math.max(0, 1 - y * y)), az = i * GOLDEN + S.s * 2.4, rad = radial(F, az), bump = (1 + 0.12 * Math.sin(az * 3 + lump) * r + (rl() - 0.5) * loose) * (1 - S.sink);
      const P = add(add(C, mul(rad, r * R * bump)), mul(F.U, y * R * sy * bump)), N = norm(add(mul(rad, r), mul(F.U, y / sy)));
      floret(ctx, P, norm(add(N, mul(radial(F, rl() * TAU), 0.5))), sp * S.size * (0.75 + 0.5 * rl()), h.leaf ?? 'shrubleaf', jit(rl, mix3(mix3(l1, l2, rl() * (y + 1) * 0.4), ck, S.shade), 0.08), { kind: KIND.static, cup: -0.2, sway: F.sway * 0.5, hinge: P, A: radial(F, rl() * TAU), grid: ctx.res ? 2 : undefined }); } }
  const B = h.bloom ?? { type: 'rose', size: 0.07, petals: 16 }, build = HEADS[B.type], nb = Math.max(1, Math.round((h.blooms ?? 7) * (ctx.cheap ? 0.6 : ctx.res ? 0.45 : 1)));
  if (!build || o.bud) return;
  // a spike or bells head needs a stalk to climb: its own wiry shoot from just inside the mound, out along the face and turned up by h.upright, bowing a little; the bare foot of the shoot below B.from is drawn as a twig
  const stalked = B.type === 'spike' || B.type === 'bells', top = h.upright ?? 0;
  for (let k = 0; k < nb; k++) { const y = 0.92 - (k + 0.5) / nb * 0.95, r = Math.sqrt(Math.max(0, 1 - y * y)), az = k * GOLDEN + lump, rad = radial(F, az), P = add(add(C, mul(rad, r * R * (SH.length > 1 ? 0.95 : 0.98))), mul(F.U, y * R * sy * (SH.length > 1 ? 0.96 : 1))), N = norm(add(mul(rad, r), mul(F.U, y / sy + 0.6)));
    if (!stalked) { build(ctx, frame(P, N, F.sway * 0.6), { ...B, color: h.color, ramp: h.ramp }, { scale: 0.8 + 0.4 * rl(), bud: rl() < 0.15, delay: Math.min(0.9, (o.delay ?? 0) + rl() * 0.6), color: o.color }); continue; }
    const up = norm(add(N, mul(F.U, top + rl() * 0.4))), L = (B.length ?? 0.08) * (o.scale ?? 1) * (0.65 + 0.7 * rl()), side = radial(F, az + 1.57), bow = (rl() - 0.5) * 0.25, foot = add(P, mul(N, -L * 0.22)), sr = (B.stemR ?? 0.0012) * (o.scale ?? 1);
    const stalk = Array.from({ length: 6 }, (_, i) => { const t = i / 5, q = add(add(foot, mul(up, L * t)), mul(side, L * bow * t * t)); return [q[0], q[1], q[2], sr * (1 - 0.45 * t)]; }), cut = Math.max(1, Math.round((B.from ?? 0.3) * 5));
    rod(ctx, stalk.slice(0, cut + 1), srgb(B.stem ?? ctx.spec.stem ?? '#4a3a2a'), { sides: 3, cap: false, kind: KIND.static, swayAt: () => F.sway * 0.6 });
    build(ctx, frame(stalk[5], up, F.sway * 0.6), { ...B, color: h.color, ramp: h.ramp }, { scale: 0.85 + 0.3 * rl(), bud: false, delay: Math.min(0.9, (o.delay ?? 0) + rl() * 0.6), color: o.color, stalk }); }
};
// SPRAY: the cluster a climber carries at a shoot's end. h.blooms open heads of h.bloom's type ({ type, size,... } as the shrub's) and h.buds closed ones, each on its own pedicel (h.reach m) fanning out from the node and bowing over by h.arch (0 a fan up and out, 1 over and down), the first (the king flower) short and upright in the middle; a raceme (bloom type raceme) hangs straight down from its pedicel's end, so a wisteria spray hangs instead of standing up as a spire. h.leaves compound leaves of h.leaflets leaflets (h.leaf, a LEAF_ROW shape, h.leafSize m) on short rachises round the node, small and in the petal mesh so a carpet keeps them green (KIND static). h.color the flowers (palette and ramps repaint them).
HEADS.spray = (ctx, F, h, o) => {
  const sc = o.scale ?? 1, rl = ctx.rl, B = h.bloom ?? { type: 'rose', size: 0.05, petals: 12 }, build = HEADS[B.type], stemC = srgb(ctx.spec.stem ?? '#4a6a32'), leafC = srgb(h.leafColor ?? ctx.spec.leaves?.color ?? '#3f6a32');
  if (!build) return;
  const nOpen = o.bud ? 0 : Math.max(1, Math.round((h.blooms ?? 4) * (ctx.cheap ? 0.5 : 1))), nBud = (o.bud ? 2 : ctx.cheap ? 0 : h.buds ?? 2), n = nOpen + nBud, reach = (h.reach ?? 0.08) * sc, arch = h.arch ?? 0.35, az0 = rl() * TAU, ns = ctx.cheap ? 2 : 4;
  const shoot = (az, L, lift, bow) => { const pts = []; let p = F.P.slice(), d = norm(add(mul(F.U, lift), radial(F, az)));
    for (let i = 0; i <= ns; i++) { pts.push([p[0], p[1], p[2], (h.pedR ?? 0.0011) * sc * (1 - 0.35 * i / ns)]); if (i === ns) break; d = norm(sub(d, mul(F.U, bow / ns))); p = add(p, mul(d, L / ns)); }
    rod(ctx, pts, stemC, { sides: 3, cap: false, swayAt: () => F.sway }); return { end: pts[ns].slice(0, 3), tan: norm(sub(pts[ns].slice(0, 3), pts[ns - 1].slice(0, 3))) }; };
  for (let k = 0; k < n; k++) {
    const bud = k >= nOpen, king = k === 0 && nOpen > 0, az = az0 + k * GOLDEN + (rl() - 0.5) * 0.4, L = reach * (king ? 0.45 : bud ? 0.55 + 0.3 * rl() : 0.75 + 0.45 * rl());
    const S = shoot(az, L, king ? 2.2 : 0.7 + 0.5 * rl(), arch * (king ? 0.3 : 0.8 + 0.4 * rl()) * 1.6), hang = B.type === 'raceme';
    const Fh = frame(S.end, hang ? DOWN : norm(add(S.tan, mul(F.U, h.face ?? 0.7))), F.sway);
    // a bud is a small closed egg, green going to the flower's colour at its tip (a full closed head is a few hundred triangles a bud in a carpet; at a climber's size an egg reads the same)
    if (bud && !hang) { const bs = (B.size ?? 0.05) * (B.scale ?? 1) * (0.16 + 0.06 * rl()); ball(ctx, add(S.end, mul(S.tan, bs * 0.8)), bs, mix3(srgb(h.color ?? '#e8889c'), stemC, 0.45), { kind: KIND.static, U: S.tan, stretch: 1.7, sides: 5, rings: 3, sway: F.sway, hinge: S.end }); continue; }
    build(ctx, Fh, { ...B, color: h.color, ramp: h.ramp }, { scale: (B.scale ?? 1) * (king ? 1.05 : 0.75 + 0.3 * rl()), bud, delay: Math.min(0.9, (o.delay ?? 0) + (king ? 0 : 0.12 + 0.45 * rl())), color: o.color });
  }
  if (ctx.cheap) return;
  const nl = h.leaves ?? 3, nf = Math.max(1, h.leaflets ?? 5), ls = (h.leafSize ?? 0.022) * sc, shp = h.leaf ?? 'fl-leaflet';
  for (let j = 0; j < nl; j++) {
    const az = az0 + 0.9 + j * TAU / nl + (rl() - 0.5) * 0.5, R = norm(add(radial(F, az), mul(F.U, 0.15 - 0.3 * rl()))), len = ls * (1.2 + 0.4 * (nf >> 1)), tip = add(F.P, mul(R, len)), side = norm(cross(R, F.U));
    rod(ctx, [[F.P[0], F.P[1], F.P[2], 0.0007 * sc], [tip[0], tip[1], tip[2], 0.0004 * sc]], stemC, { sides: 3, cap: false, swayAt: () => F.sway });
    for (let i = 0; i < nf; i++) {
      const term = i === nf - 1 && nf % 2 === 1, t = term ? 1 : 0.35 + 0.6 * Math.floor(i / 2) / Math.max(1, (nf >> 1)), sg = i % 2 ? 1 : -1, at0 = add(F.P, mul(R, len * t)), d = term ? R : norm(add(mul(side, sg), mul(R, 0.5)));
      blade(ctx, at0, norm(add(d, mul(F.U, 0.12))), ls * (term ? 1.1 : 0.8 + 0.3 * t) * (0.85 + 0.3 * rl()), ls * 0.3, shp, leafC, { arch: 0.3, fold: 0.3, swayK: 0.5 });
    }
  }
};
HEADS.cyme = (ctx, F, h, o) => {
  const col0 = srgb(o.color ?? h.color), bc = srgb(h.bud), rl = ctx.rl, n = ctx.cheap ? 4 : h.count, sc = srgb(ctx.spec.stem);
  for (let arm = 0; arm < 2; arm++) {
    const side = norm(radial(F, arm * Math.PI + rl())), pts = []; let p = F.P.slice(), d = norm(add(F.U, mul(side, 0.5)));
    for (let i = 0; i < n; i++) { const s = i / Math.max(n - 1, 1); pts.push([p[0], p[1], p[2], 0.0008 * (1 - 0.5 * s)]); d = norm(rot(d, norm(cross(d, side)), -0.08 - 0.32 * s * s)); p = add(p, mul(d, h.size * 2.1 * (1 - 0.55 * s))); }
    rod(ctx, pts, sc, { sides: 3, cap: false });
    for (let i = 0; i < n; i++) { const s = i / Math.max(n - 1, 1), q = pts[i], fp = add(q.slice(0, 3), mul(norm(add(side, UP)), h.size * 0.8)), sw = ctx.sw(q[1]);
      if (s < 0.55 && !o.bud) floret(ctx, fp, norm(add(UP, mul(side, 0.3))), h.size * (1 - 0.25 * s) * (0.9 + 0.2 * rl()), h.petal, jit(rl, col0, 0.06), { delay: s, cup: 0.25, sway: sw });
      else ball(ctx, fp, h.size * 0.32 * (1 - 0.4 * s), mix3(bc, col0, Math.max(0, 0.7 - s) * 0.8), { kind: KIND.static, sway: sw }); }
  }
};
HEADS.raceme = (ctx, F, h, o) => {
  const Lr = h.size * (o.scale ?? 1) * (0.8 + 0.4 * ctx.rl()), c1 = srgb(o.color ?? h.color), c2 = srgb(h.color2 ?? h.color), rl = ctx.rl, n = Math.round(h.count * (ctx.cheap ? 0.35 : clamp(ctx.q, 0.5, 1.2))), bend = (rl() - 0.5) * 0.4, az0 = rl() * TAU;
  const axis = (s) => [F.P[0] + Math.sin(s * 2.2) * Lr * 0.08 * Math.cos(az0) + bend * s * s * Lr * 0.3, F.P[1] - s * Lr, F.P[2] + Math.sin(s * 2.2) * Lr * 0.08 * Math.sin(az0)];
  const ap = []; for (let i = 0; i <= 8; i++) { const s = i / 8, p = axis(s); ap.push([p[0], p[1], p[2], 0.0018 * (1 - 0.6 * s)]); }
  rod(ctx, ap, srgb('#6a7a40'), { sides: ctx.cheap ? 3 : 4 });
  for (let i = 0; i < n; i++) {
    const s = (i + 0.5) / n, p = axis(s), az = i * GOLDEN, out = [Math.cos(az), 0, Math.sin(az)], f = 0.024 * (1 - 0.5 * s) * (0.9 + 0.2 * rl()), col = jit(rl, mix3(c1, c2, smooth(0.2, 1, s)), 0.05), sw = ctx.sw(p[1]), budB = s > 0.7 || o.bud;
    const fp = add(p, mul(norm(add(out, [0, -0.3, 0])), f * 0.7));
    if (budB || ctx.cheap) { ball(ctx, fp, f * (budB ? 0.33 : 0.45), budB ? mix3(c2, srgb('#5a4a90'), 0.35) : col, { kind: KIND.static, U: norm(add(out, [0, -0.6, 0])), stretch: 1.5, sway: sw }); continue; }
    const Uf = norm(add(out, [0, -0.35, 0])), Ff = frame(fp, Uf, sw), upIn = norm(sub(UP, mul(Uf, dot(UP, Uf)))), azUp = Math.atan2(dot(upIn, Ff.B), dot(upIn, Ff.A));
    petal(ctx, Ff, azUp, { petal: 'wisteria-banner', L: f, open: 1.25, cup: 0.45, curl: 0.45, col, kind: KIND.petal, theta: 1.0, delay: s * 0.9, nu: 3, nv: 4, ao0: 0.6, flutter: 0.0004 });
    for (const sg of [-1, 1]) petal(ctx, Ff, azUp + Math.PI + sg * 0.55, { petal: 'wisteria-keel', L: f * 0.72, open: 0.55, cup: 0.9, curl: -0.2, col: mul(col, 0.92), kind: KIND.petal, theta: 0.4, delay: s * 0.9, nu: 3, nv: 3, ao0: 0.5, flutter: 0.0004 });
  }
};
// one moth orchid flower facing N: dorsal sepal up, two lateral sepals down, two broad petals, a curled lip and the column
function orchidFlower(ctx, P, N, h, S, col0, delay, sw, bud) {
  const rl = ctx.rl, F = frame(P, N, sw), upIn = norm(sub(UP, mul(F.U, dot(UP, F.U)))), a0 = Math.atan2(dot(upIn, F.B), dot(upIn, F.A)), lipC = srgb(h.lip ?? '#c8306e');
  if (bud) { ball(ctx, P, S * 0.12, mix3(col0, srgb('#a8b880'), 0.45), { kind: KIND.static, U: N, stretch: 1.25, sway: sw }); return; }
  const parts = [[0, 'orchid-sepal', 0.44, 1.45, 0.3], [2.3, 'orchid-sepal', 0.44, 1.45, 0.3], [-2.3, 'orchid-sepal', 0.44, 1.45, 0.3], [1.15, 'orchid-petal', 0.5, 1.5, 0.35], [-1.15, 'orchid-petal', 0.5, 1.5, 0.35]];
  for (const [da, row, L, open, cup] of parts) petal(ctx, F, a0 + da + (rl() - 0.5) * 0.08, { petal: row, L: S * L, open: open + (rl() - 0.5) * 0.06, cup, curl: 0.1, col: jit(rl, col0, 0.03), kind: KIND.petal, theta: 1.1, delay, ao0: 0.75, nu: 5, nv: 6, flutter: 0.0005 });
  petal(ctx, F, a0 + Math.PI, { petal: 'orchid-lip', L: S * 0.3, open: 1.0, cup: 0.9, cupTip: 0.6, curl: -0.7, lift: S * 0.02, col: lipC, kind: KIND.petal, theta: 0.8, delay, ao0: 0.6, nu: 5, nv: 6 });
  for (const sg of [-1, 1]) petal(ctx, F, a0 + Math.PI + sg * 0.75, { petal: 'orchid-lip', L: S * 0.15, open: 0.7, cup: 1.0, curl: -0.4, col: mix3(lipC, srgb('#f8e0a0'), 0.45), kind: KIND.petal, theta: 0.5, delay, nu: 3, nv: 4 });
  ball(ctx, add(P, mul(N, S * 0.06)), S * 0.035, srgb('#f8f0e0'), { delay, U: norm(add(N, mul(upIn, -0.5))), stretch: 1.8, sway: sw });
}

// ------------------------------------------------------------------------------------------------ plants ------------------------------------------------------------------------------------------------ the better forms
/** an open flat flower: a calyx tube, n petals spread flat from its mouth, a small eye (stamens, or a corona), the whole face turned a little to one side. Primrose, campion, anemone */
HEADS.flat = (ctx, F0, h, o) => {
  const S = h.size * (o.scale ?? 1), rl = ctx.rl, col0 = srgb(o.color ?? h.color), gc = srgb(h.calyx ?? '#7a9a50'), tl = (h.face ?? 0) * (0.4 + 0.9 * rl()), U = norm(add(mul(F0.U, Math.cos(tl)), mul(radial(F0, rl() * TAU), Math.sin(tl)))), F = frame(F0.P, U, F0.sway), T = S * (h.tube ?? 0), R = S * (h.tubeR ?? 0.08);
  if (T > 0) addLathe(ctx.pb, [[0.0004, 0], [R * 0.75, T * 0.18], [R, T * 0.55], [R * 0.8, T]], { C: F.P, U, segs: ctx.cheap ? 4 : 6, id: pid('pod'), col: gc, sway: F.sway, kind: KIND.static, hinge: F.P, phase: 0, hk: 0.5 });
  const C = add(F.P, mul(U, T * 0.96));
  if (o.bud) { ball(ctx, add(C, mul(U, S * 0.07)), S * 0.1, mix3(col0, gc, 0.35), { kind: KIND.static, U, stretch: 1.9, sway: F.sway }); return; }
  if (ctx.cheap) { floret(ctx, C, U, S * 0.52, h.petal, col0, { delay: o.delay, cup: h.cupA ?? 0.1 }); return; }
  const G = frame(C, U, F.sway), n = h.n + (h.n === 6 && rl() < 0.3 ? 1 : 0), a0 = rl() * TAU, shut = 0.12;
  for (let k = 0; k < n; k++) { const open = h.open + (rl() - 0.5) * 0.14; petal(ctx, G, a0 + (k * TAU) / n + (rl() - 0.5) * 0.08, { petal: h.petal, L: S * 0.5 * (0.93 + 0.14 * rl()), open, cup: h.cupA ?? 0.1, cupTip: 0.4, curl: (h.curl ?? 0.1) * (0.6 + 0.8 * rl()), crinkle: 0.006, lift: (k % 2) * S * 0.004, col: jit(rl, col0, 0.05), kind: KIND.petal, theta: open - shut, delay: o.delay, ao0: 0.75, ao1: 1, nu: h.nu ?? 5, nv: h.nv ?? 6, tipCurl: 0.12, crease: 0.14, flutter: 0.0012 }); }
  if (h.corona) for (let k = 0; k < 5; k++) { const az = a0 + (k * TAU) / 5, q = add(C, mul(radial(G, az), S * 0.075)); petal(ctx, frame(q, U, F.sway), az, { petal: h.petal, L: S * 0.085, open: 0.25, cup: 0.2, col: srgb(h.corona), kind: KIND.centre, theta: 0, delay: o.delay, nu: 2, nv: 3 }); }
  if (h.boss) ball(ctx, add(C, mul(U, S * 0.05)), S * 0.06, srgb(h.boss), { delay: o.delay, U, sway: F.sway, hinge: C }); else ball(ctx, add(C, mul(U, S * 0.004)), S * 0.03, mix3(col0, gc, 0.3), { delay: o.delay, U, sway: F.sway, hinge: C, sides: 4 });
  const ns = Math.round((h.stamens ?? 0) * clamp(ctx.q, 0.4, 1)); for (let k = 0; k < ns; k++) { const az = k * GOLDEN, out = 0.35 + 0.6 * rl(), d = norm(add(mul(U, Math.cos(out)), mul(radial(G, az), Math.sin(out)))), tip = add(C, mul(d, S * (h.stamenLen ?? 0.12) * (0.8 + 0.4 * rl())));
    rod(ctx, [[C[0], C[1], C[2], S * 0.0045], [tip[0], tip[1], tip[2], S * 0.0035]], srgb(h.filament), { sides: 3, kind: KIND.centre, delay: o.delay, cap: false, swayAt: () => F.sway }); ball(ctx, tip, S * 0.013, srgb(h.anther), { delay: o.delay, U: d, stretch: 1.5, sway: F.sway, hinge: C, sides: 3, rings: 2 }); }
};
/** a small domed cluster of tiny flat flowers looking up, a short coil of buds beside it: the forget-me-not */
HEADS.cluster = (ctx, F, h, o) => {
  const rl = ctx.rl, k0 = o.scale ?? 1, R = h.spread * k0, col0 = srgb(o.color ?? h.color), sc = srgb(ctx.spec.stem), bc = srgb(h.bud), n = o.bud ? 0 : ctx.cheap ? 4 : Math.max(5, Math.round(h.count * (0.8 + 0.4 * rl()))), fr = h.florR * (h.size0 ? h.size / h.size0 : 1) * k0;
  for (let i = 0; i < n; i++) { const az = i * GOLDEN + rl() * 0.4, rr = Math.sqrt((i + 0.4) / n), out = radial(F, az), p = add(add(F.P, mul(out, R * rr)), mul(F.U, R * (0.75 - 0.5 * rr * rr) * (0.85 + 0.3 * rl())));
    if (!ctx.cheap) rod(ctx, [[F.P[0], F.P[1], F.P[2], 0.0004], [p[0], p[1], p[2], 0.0003]], sc, { sides: 3, cap: false, delay: o.delay }); floret(ctx, p, norm(add(F.U, mul(out, 0.55 * rr))), fr * (0.85 + 0.3 * rl()) * (ctx.cheap ? 1.5 : 1), h.petal, jit(rl, col0, 0.06), { delay: Math.min(0.95, (o.delay ?? 0) + 0.3 * rr), cup: 0.1, sway: F.sway, grid: 3 }); }
  const side = radial(F, rl() * TAU), ax = norm(cross(F.U, side)); let p = F.P.slice(), d = norm(add(F.U, mul(side, 0.9))); const pts = [], nb = ctx.cheap ? 2 : h.buds;
  for (let i = 0; i <= nb; i++) { pts.push([p[0], p[1], p[2], 0.0004]); d = norm(rot(d, ax, 0.5 + 0.1 * i)); p = add(p, mul(d, R * 0.36 * (1 - 0.1 * i))); }
  rod(ctx, pts, sc, { sides: 3, cap: false }); for (let i = 1; i <= nb; i++) ball(ctx, pts[i].slice(0, 3), fr * 0.42 * (1 - 0.08 * i), mix3(bc, col0, Math.max(0, 0.5 - i * 0.12)), { kind: KIND.static, sway: F.sway, sides: 3, rings: 2, stretch: 1.4 });
};
/** a hedge plant clipped by hand: a body of revolution over a dark core, its trunk running up into it, its surface pushed in and out a little and cut a little flat in places, fine sprigs lying along it, a few strays */
HEADS.clipped = (ctx, F, h, o) => {
  const rl = ctx.rl, R = h.size * 0.5 * (o.scale ?? 1), T = h.tall ?? 1, U = F.U, c1 = srgb(o.color ?? h.color), c2 = srgb(h.color2 ?? h.color), ck = srgb(h.core ?? '#1a2e14'), ph = [rl() * TAU, rl() * TAU, rl() * TAU], un = h.uneven ?? 0.03, cuts = Array.from({ length: 4 }, () => [rl() * TAU, 0.2 + 0.6 * rl()]);
  /* bodies: y0 the foot, H the height, r(t) the radius at t 0..1 up it */
  const ball = (y0, r, sy = 1) => ({ y0, H: 2 * r * sy, r: (t) => r * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)) });
  const B = h.shape === 'cone' ? [{ y0: 0, H: R * 2 * T, r: (t) => R * (t < 0.03 ? 0.75 + 8 * t : 1 - Math.pow(t, 1.06)) }] : h.shape === 'column' ? [{ y0: 0, H: 2 * R * T, r: (t) => R * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(2 * t - 1), 9)), 1 / 3) }]
    : h.shape === 'tiers' ? (() => { let y = 0; return [R, R * 0.74, R * 0.5].map((r) => { const b = ball(y, r, 0.92); y += b.H + R * 0.3; return b; }); })() : [ball(0, R)];
  const push = (az, y) => { let k = 1 + un * (Math.sin(2 * az + ph[0] + 5 * y / R) * 0.5 + Math.sin(3 * az - ph[1] + 3 * y / R) * 0.35 + Math.sin(7 * az + ph[2]) * 0.2); for (const [a, w] of cuts) { const d = Math.abs(((az - a + 3 * Math.PI) % TAU) - Math.PI); if (d < w) k -= un * 0.9 * (1 - (d / w) ** 2); } return k; };
  const top = B[B.length - 1], stemC = srgb(ctx.spec.stem ?? '#5a4a32'), yT = top.y0 + top.H * 0.5; rod(ctx, [[F.P[0], F.P[1] - ctx.H, F.P[2], ctx.spec.stemR * 1.25], [F.P[0], F.P[1], F.P[2], ctx.spec.stemR], [...add(F.P, mul(U, yT)), ctx.spec.stemR * 0.6]], stemC, { sides: ctx.cheap ? 3 : 6, kind: KIND.static, cap: false });
  const areaOf = (b) => { let a = 0; for (let k = 0; k < 16; k++) a += b.r((k + 0.5) / 16) * b.H / 16; return a; }, A = B.map(areaOf), sum = A.reduce((x, y) => x + y, 0), n = Math.round(h.count * (ctx.cheap ? 0.16 : ctx.res ? 0.4 : clamp(ctx.q, 0.6, 1.1))), sp = (h.sprig ?? 0.016) * (o.scale ?? 1) * Math.sqrt(R / 0.3) * (ctx.cheap ? 2.6 : ctx.res ? 1.6 : 1);
  B.forEach((b, bi) => {
    const nr = ctx.cheap ? 5 : 9, prof = Array.from({ length: nr }, (_, k) => ((t) => [Math.max(0.0005, b.r(t) * 0.94), b.y0 + b.H * (0.015 + 0.97 * t)])(0.5 - 0.5 * Math.cos((Math.PI * k) / (nr - 1)))); addLathe(ctx.pb, prof, { C: F.P, U, segs: ctx.cheap ? 7 : 12, id: pid('solid'), col: ck, sway: F.sway * 0.3, kind: KIND.static, hinge: F.P, phase: 0, hk: 0.5 });
    /* sprigs evenly over the skin: t by its share of the area */
    const cum = [0]; for (let k = 0; k < 64; k++) { const t = (k + 0.5) / 64, dr = (b.r((k + 1) / 64) - b.r(k / 64)) * 64; cum.push(cum[k] + b.r(t) * Math.hypot(b.H, dr)); } const m = Math.round((n * A[bi]) / sum); let k = 0;
    for (let i = 0; i < m; i++) { const want = ((i + 0.5) / m) * cum[64]; while (k < 63 && cum[k + 1] < want) k++; const t = clamp((k + (want - cum[k]) / Math.max(1e-9, cum[k + 1] - cum[k])) / 64, 0.002, 0.998), az = i * GOLDEN + rl() * 0.2, r = b.r(t), y = b.y0 + b.H * t, e = 0.01, dr = (b.r(Math.min(1, t + e)) - b.r(Math.max(0, t - e))) / (2 * e * b.H), rad = radial(F, az), N = norm(add(rad, mul(U, -clamp(dr, -6, 6)))), kp = push(az, y), stray = rl() < (h.stray ?? 0.05);
      const P = add(add(F.P, mul(U, y)), mul(rad, r * kp + (stray ? sp * 0.9 : 0))), up = clamp(N[1] * 0.5 + 0.5, 0, 1), deep = 1 - clamp((kp - 1) / un, -1, 1), fresh = stray ? 1 : up * rl();
      floret(ctx, add(P, mul(N, (rl() - 0.6) * sp * 0.35)), norm(add(N, mul(radial(F, rl() * TAU), 0.3))), sp * (0.8 + 0.45 * rl()), h.leaf ?? 'box', jit(rl, mix3(mix3(c1, c2, fresh * 0.6), ck, 0.16 * deep * rl()), 0.07), { kind: KIND.static, cup: 0, sway: F.sway * 0.3, hinge: F.P, A: radial(F, rl() * TAU), grid: 2 }); }
  });
};
const spine = (ctx, p, d, L, r, col, o, F) => { const e = add(p, mul(d, L)); rod(ctx, [[p[0], p[1], p[2], r], [e[0], e[1], e[2], r * 0.15]], col, { sides: 3, cap: false, kind: KIND.static, delay: o.delay, swayAt: () => F.sway }); };
/** the teasel: a tall spiny egg, a belt of tiny flowers round it, long thin bracts curving up past it */
HEADS.egg = (ctx, F, h, o) => {
  const S = h.size * (o.scale ?? 1) * (o.bud ? 0.6 : 1), rl = ctx.rl, U = F.U, R = S * 0.5, Hh = S * (h.tall ?? 1.7), c0 = srgb(o.color ?? h.color), pc = srgb(h.phyllary ?? '#6a7a4a'), C = add(F.P, mul(U, Hh * 0.5));
  ball(ctx, C, R * 0.84, mul(c0, 0.6), { kind: KIND.static, U, stretch: Hh / S, sides: ctx.cheap ? 5 : 8, rings: ctx.cheap ? 3 : 6, sway: F.sway, hinge: F.P });
  const n = Math.round(h.spines * (ctx.cheap ? 0.16 : ctx.res ? 0.45 : 1)); for (let i = 0; i < n; i++) { const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), rad = radial(F, i * GOLDEN), p = add(add(C, mul(U, (y * Hh) / 2)), mul(rad, r * R * 0.9)), d = norm(add(mul(rad, r), mul(U, 0.55 + 0.5 * Math.max(0, y)))); spine(ctx, p, d, S * (0.2 + 0.1 * rl()) * (ctx.cheap ? 1.3 : 1), S * (ctx.cheap ? 0.03 : 0.013), jit(rl, mix3(c0, pc, rl() * 0.5), 0.08), o, F); }
  if (!o.bud && !ctx.cheap) { const nb = ctx.res ? 14 : 34, bc = srgb(h.belt); for (let i = 0; i < nb; i++) { const az = i * GOLDEN, y = 0.05 + 0.22 * rl(), r = Math.sqrt(1 - y * y), rad = radial(F, az); floret(ctx, add(add(C, mul(U, (y * Hh) / 2)), mul(rad, R * r * 1.04)), rad, h.florR * (0.8 + 0.5 * rl()), 'knautia', jit(rl, bc, 0.06), { delay: o.delay, sway: F.sway, hinge: F.P }); } }
  const nb = ctx.cheap ? 3 : h.bracts; for (let k = 0; k < nb; k++) petal(ctx, F, (k * TAU) / nb + rl() * 0.4, { petal: 'phyllary', L: Hh * (1.0 + 0.55 * rl()), open: 1.45, curl: -1.25, curlP: 0.8, cup: 0.3, wide: 0.22, col: jit(rl, pc), kind: KIND.static, theta: 0, r0: R * 0.4, nu: 2, nv: ctx.cheap ? 3 : 6 });
};
/** the spear thistle: a spiny green ball under a brush of purple threads */
HEADS.thistle = (ctx, F, h, o) => {
  const S = h.size * (o.scale ?? 1), rl = ctx.rl, U = F.U, R = S * 0.5, c0 = srgb(o.color ?? h.color), pc = srgb(h.phyllary ?? '#5a7040'), C = add(F.P, mul(U, R * 0.95)), w = PETALS[pid('awn-2')].w;
  ball(ctx, C, R * 0.86, mul(pc, 0.8), { kind: KIND.static, U, stretch: 1.1, sides: ctx.cheap ? 5 : 8, rings: ctx.cheap ? 3 : 5, sway: F.sway, hinge: F.P });
  const n = Math.round(h.spines * (ctx.cheap ? 0.2 : ctx.res ? 0.5 : 1)); for (let i = 0; i < n; i++) { const y = 0.7 - (1.6 * (i + 0.5)) / n, r = Math.sqrt(Math.max(0, 1 - y * y)), rad = radial(F, i * GOLDEN), p = add(add(C, mul(U, y * R)), mul(rad, r * R * 0.9)); spine(ctx, p, norm(add(rad, mul(U, 0.25 + 0.5 * y))), S * (0.24 + 0.12 * rl()), S * (ctx.cheap ? 0.035 : 0.018), jit(rl, mix3(pc, STRAW, 0.35 * rl()), 0.06), o, F); }
  const m = o.bud ? (ctx.cheap ? 3 : 10) : ctx.cheap ? 7 : ctx.res ? 20 : h.tuft, mouth = add(C, mul(U, R * 0.72)); for (let i = 0; i < m; i++) { const rr = Math.sqrt((i + 0.5) / m), rad = radial(F, i * GOLDEN), L = S * (o.bud ? 0.28 : 0.62) * (0.85 + 0.3 * rl());
    addPetal(ctx.pb, { C: add(mouth, mul(rad, rr * R * 0.42)), U, R: rad, L, id: pid('awn-2'), open: (o.bud ? 0.1 : 0.62) * rr, curl: 0.25 * rr, curlP: 1.5, cup: 0, twist: rl() - 0.5, wide: ((ctx.cheap ? 0.13 : 0.05) * S / L) / w, thin: true, nuLock: true, nu: 2, nv: 3, col: ctx.wcol(jit(rl, mix3(c0, [1, 0.9, 1], 0.25 * rl()), 0.08)), kind: KIND.centre, delay: o.delay ?? 0, theta: 0, sway: F.sway, flutter: 0.001, seed: (rl() * 1e6) | 0, phase: rl() * TAU, hk: rl() * 0.999, ao0: 0.6, ao1: 1, flex: 0.6 }); }
};
/** long silky awns streaming from a culm's tip, all one way (feather grasses): each one thin bright sheet */
HEADS.awns = (ctx, F, h, o) => {
  const rl = ctx.rl, k0 = o.scale ?? 1, c1 = srgb(o.color ?? h.color), c2 = srgb(h.color2 ?? h.color), n = ctx.cheap ? Math.max(2, Math.round(h.count * 0.4)) : h.count, side0 = rl() * TAU, w = PETALS[pid('awn-2')].w;
  for (let i = 0; i < n; i++) { const a = o.stalk ? at(o.stalk, 0.86 + (0.14 * (i + 1)) / n) : { p: F.P, d: F.U }, L = h.size * k0 * (0.75 + 0.5 * rl()), az = side0 + (rl() - 0.5) * 1.5, R = norm(sub(radial(F, az), mul(a.d, dot(radial(F, az), a.d))));
    addPetal(ctx.pb, { C: a.p, U: a.d, R, L, id: pid('awn-2'), open: 0.12 + 0.3 * rl(), curl: (h.droop ?? 1) * (0.7 + 0.6 * rl()), curlP: 1.4, cup: 0, twist: (rl() - 0.5) * 1.2, wide: (h.wide ?? 1) * (0.0035 / L) / w, thin: true, nuLock: true, nu: 2, nv: ctx.cheap ? 4 : 7, col: ctx.wcol(mix3(c1, c2, rl())), kind: KIND.centre, delay: o.delay ?? 0, theta: 0, sway: F.sway * 1.15, flutter: 0.004, seed: (rl() * 1e6) | 0, phase: rl() * TAU, hk: rl() * 0.999, ao0: 0.8, ao1: 1, flex: 0.9 }); }
};

const randI = (rng, r) => range(rng, r, 1);
/** heads that stand up whatever the stem's last lean: spires (bells, spike) and the clipped and shrubby masses */
const UPRIGHT = new Set(['bells', 'spike', 'topiary', 'shrub']), MASSES = new Set(['topiary', 'shrub', 'plume', 'spray']);
function leaves(ctx, base, stalks) {
  if (!ctx.spec.leaves || ctx.spec.leaves.n === 0) return;
  const L = ctx.spec.leaves, rl = ctx.rl, col = srgb(L.color), q = ctx.cheap ? 0.4 : clamp(ctx.q, 0.4, 1.2), n = Math.max(ctx.cheap ? 2 : 3, Math.round(L.n * q)), shape = L.shape, sc = srgb(ctx.spec.stem);
  if (L.arr === 'basal' || L.arr === 'tuft') {
    for (let i = 0; i < n; i++) { const az = (i / n) * TAU + rl() * 0.7, rise = (L.rise ?? 0.5) * (0.75 + 0.5 * rl()) * (L.arr === 'tuft' ? 1 : 1), d = norm([Math.cos(az) * Math.cos(rise), Math.sin(rise), Math.sin(az) * Math.cos(rise)]), size = L.size * (0.75 + 0.5 * rl()), low = rl() < (L.yellow ?? 0.15);
      let B = add(base, [Math.cos(az) * 0.006, 0.002, Math.sin(az) * 0.006]);
      if (L.petiole) { const top = add(B, mul(norm(add(d, [0, 0.8, 0])), L.petiole * (0.7 + 0.6 * rl()))); rod(ctx, [[B[0], B[1], B[2], 0.0011], [top[0], top[1], top[2], 0.0008]], sc, { sides: 3, cap: false }); B = top; }
      blade(ctx, B, L.petiole ? norm(add(d, [0, 0.25, 0])) : d, size, L.hw ?? size * 0.34, shape, col, { arch: (L.arch ?? 0.5) * (0.7 + 0.6 * rl()), fold: L.fold, twist: L.twist ? (rl() - 0.5) * L.twist * 2 : undefined, yellow: low ? 0.55 : 0, delay: 0.02 + 0.12 * i / n }); }
  }
  if (L.arr === 'ruff') {   /* a ring of leaves part way up each stem under its flower (the wood anemone) */
    for (const st of stalks) { const a = at(st.pts, L.at ?? 0.6), a0 = rl() * TAU; for (let i = 0; i < L.n; i++) { const az = a0 + (i * TAU) / L.n + (rl() - 0.5) * 0.3, d = norm([Math.cos(az), 0.35, Math.sin(az)]), B = add(a.p, mul(d, L.petiole ?? 0.01));
      rod(ctx, [[a.p[0], a.p[1], a.p[2], 0.0006], [B[0], B[1], B[2], 0.0005]], sc, { sides: 3, cap: false }); blade(ctx, B, norm([d[0], 0.12, d[2]]), L.size * (0.85 + 0.3 * rl()), L.size * 0.5, shape, col, { arch: 0.5, delay: 0.3 }); } }
    return;
  }
  if (L.arr === 'palmate') {   // a fan of leaflets radiating flat from the top of a long stalk, at the foot and (stemLeaves) up the stem
    const fan = (B, d, size, delay) => { const tilt = norm(add(d, [0, 2.2, 0])), A = perp(tilt), Bv = cross(tilt, A), nl = Math.max(5, Math.round((L.leaflets ?? 9) * (ctx.cheap ? 0.6 : 1)));
      for (let k = 0; k < nl; k++) { const az = k * TAU / nl + rl() * 0.2, out = norm(add(add(mul(A, Math.cos(az)), mul(Bv, Math.sin(az))), mul(tilt, 0.15))); blade(ctx, B, out, size * (0.85 + 0.3 * rl()), size * 0.2, shape, col, { arch: 0.35, fold: 0.35, delay }); } };
    const stalkTo = (B, d, len) => { const top = add(B, mul(norm(add(d, [0, 1.2, 0])), len)); rod(ctx, [[B[0], B[1], B[2], 0.0012], [top[0], top[1], top[2], 0.0008]], sc, { sides: 3, cap: false }); return top; };
    for (let i = 0; i < n; i++) { const az = (i / n) * TAU + rl() * 0.7, rise = (L.rise ?? 0.5) * (0.75 + 0.5 * rl()), d = [Math.cos(az) * Math.cos(rise), Math.sin(rise), Math.sin(az) * Math.cos(rise)], B = add(base, [Math.cos(az) * 0.008, 0.002, Math.sin(az) * 0.008]);
      fan(stalkTo(B, d, (L.petiole ?? 0.15) * (0.7 + 0.6 * rl())), d, L.size * (0.8 + 0.4 * rl()), 0.02 + 0.12 * i / n); }
    const ns = Math.round((L.stemLeaves ?? 0) * q); for (const st of stalks.slice(0, 3)) for (let i = 0; i < ns; i++) { const t = lerp(0.12, 0.4, ns > 1 ? i / (ns - 1) : 0.5), a = at(st.pts, t), az = i * GOLDEN + st.az, d = [Math.cos(az), 0.3, Math.sin(az)];
      fan(stalkTo(a.p, d, (L.petiole ?? 0.15) * 0.4), d, (L.stemSize ?? L.size * 0.7) * (1 - 0.4 * t), Math.min(0.95, t * 0.9)); }
    return;
  }
  if (L.arr === 'compound') {
    const st = stalks[0]; for (let i = 0; i < n; i++) { const t = lerp(0.15, 0.8, i / Math.max(n - 1, 1)), a = at(st.pts, t), az = i * GOLDEN, out = norm(add([Math.cos(az), 0.35, Math.sin(az)], mul(a.d, 0.2))), Lr = L.size * 2.4 * (1 - 0.3 * t), tip = add(a.p, mul(out, Lr));
      rod(ctx, [[a.p[0], a.p[1], a.p[2], 0.0012], [tip[0], tip[1] - Lr * 0.12, tip[2], 0.0006]], sc, { sides: 3, cap: false });
      const nl = L.leaflets ?? 5, side = norm(cross(out, UP));
      for (let k = 0; k < nl; k++) { const term = k === nl - 1, f = term ? 1 : 0.3 + 0.6 * Math.floor(k / 2) / Math.max(1, Math.floor((nl - 1) / 2)), p = add(lerp3(a.p, tip, f), [0, -Lr * 0.12 * f * f, 0]), sg = k % 2 ? 1 : -1, d = term ? out : norm(add(mul(side, sg), mul(out, 0.5)));
        blade(ctx, p, norm(add(d, [0, -0.15, 0])), L.size * (term ? 1.1 : 0.9), L.size * 0.36, shape, col, { arch: 0.25, fold: 0.3, delay: Math.min(0.95, t * 0.9) }); } }
  }
  if (L.arr === 'alt' || L.arr === 'opp' || L.stemLeaves) {
    const per = L.arr === 'opp' ? 2 : 1, ns = L.arr === 'alt' || L.arr === 'opp' ? n : Math.round(L.stemLeaves * q), shp = L.stemShape ?? shape;
    for (const st of stalks.slice(0, 3)) for (let i = 0; i < ns; i++) { const t = lerp(L.from ?? 0.12, L.to ?? 0.55, ns > 1 ? i / (ns - 1) : 0.3), a = at(st.pts, t);
      for (let k = 0; k < per; k++) { const az = i * (per > 1 ? 1.571 : GOLDEN) + k * Math.PI + st.az, hz = [Math.cos(az), 0, Math.sin(az)], d = norm(add(add(mul(hz, 0.85), mul(a.d, 0.4)), [0, 0.15, 0])), size = (L.stemSize ?? L.size) * (1 - 0.45 * t) * (0.85 + 0.3 * rl());
        blade(ctx, a.p, d, size, L.hw ?? size * 0.34, shp, col, { arch: (L.arch ?? 0.5) * (0.7 + 0.6 * rl()), yellow: t < 0.2 && rl() < (L.yellow ?? 0.1) ? 0.5 : 0, delay: Math.min(0.95, t * 0.9) }); } }
  }
}
export function buildBloom(spec, seed = 1, o = {}) {
  if (spec.hanging) return buildHanging(spec, seed, o);
  const ctx = makeCtx(spec, seed, o), h = spec.head, pl = spec.plant ?? {}, rng = ctx.rng, rl = ctx.rl, H = ctx.H, sc = srgb(spec.stem ?? '#5f8a3e'), sb = srgb(spec.stemBase ?? spec.stem ?? '#5f8a3e'), base0 = o.base ?? [0, 0, 0];
  if (h.type === 'orchid') return buildOrchid(ctx, spec, o);
  let ns = randI(rng, pl.stalks ?? 1), nb = randI(rng, pl.buds ?? 0); if (ctx.cheap) { ns = Math.max(1, Math.round(ns * 0.6)); nb = Math.min(nb, 1); }
  const stalks = [], clump = pl.clump ?? 0.012;
  for (let s = 0; s < ns + nb; s++) {
    const bud = s >= ns, az = rng() * TAU, off = s === 0 ? 0 : clump * Math.sqrt(rng()), b = add(base0, [Math.cos(az) * off, 0, Math.sin(az) * off]), Hs = pl.stemless ? 0.02 : H * (bud ? 0.68 + 0.2 * rng() : s === 0 ? 1 : 0.78 + 0.25 * rng());
    const lean = (spec.bend ?? 0.2) * (0.3 + 0.7 * rng()) + (ns + nb > 2 ? (pl.spread ?? 0.12) * Math.sqrt(off / Math.max(clump, 1e-4)) : 0) + ctx.wilt * 0.25, nod = (bud && pl.nodBud ? 2.6 : pl.nod ?? 0) + (pl.arch ?? 0) + ctx.wilt * 1.4;
    const st = stemPts(ctx, b, Hs, { az: s === 0 ? rng() * TAU : az, lean, bend: (spec.bend ?? 0.2) * 0.6, nod, nodFrom: pl.arch ? 0.45 : 0.72 }); st.az = az; stalks.push(st);
    rod(ctx, st.pts, sc, { colAt: (z) => mix3(sb, sc, smooth(0, 0.25, z)), sides: ctx.cheap ? 3 : Hs > 0.8 ? 6 : 4, delay: s === 0 ? 0 : bud ? 0.3 + 0.08 * (s - ns) : 0.12 + 0.05 * s });
    const F = frame(st.top, UPRIGHT.has(h.type) ? UP : st.tan, ctx.sw(st.top[1])), delay = s === 0 ? 0.28 : 0.15 + 0.5 * rl();
    HEADS[h.type](ctx, F, h, { scale: bud ? 1 : 0.88 + 0.24 * rl(), bud, delay, stalk: st.pts });
    ctx.heads.push(st.top);
    // side branches (buttercup, cornflower, cow parsley, cosmos): a thinner stem from the main one ending in a smaller, later head or a bud
    const nbr = ctx.cheap ? Math.min(1, pl.branch ?? 0) : pl.branch ?? 0;
    if (!bud) for (let k = 0; k < nbr; k++) { const t = lerp(0.45, 0.82, (k + rl()) / Math.max(nbr, 1)), a = at(st.pts, t), baz = az + k * 2.4 + rl(), Lb = Hs * (1 - t) * (0.9 + 0.5 * rl()), bb = [a.p[0], a.p[1], a.p[2]];
      const br = stemPts(ctx, bb, Lb, { az: baz, lean: 0.55 + 0.3 * rl(), bend: -0.3, r: spec.stemR * 0.7, nod: 0 }); rod(ctx, br.pts, sc, { sides: 3, delay: Math.min(0.9, t * 0.8 + 0.08 * k) });
      const isB = rl() < 0.3; HEADS[h.type](ctx, frame(br.top, UPRIGHT.has(h.type) ? UP : br.tan, ctx.sw(br.top[1])), h, { scale: 0.8, bud: isB, delay: 0.35 + 0.5 * rl(), stalk: br.pts }); }
  }
  if (pl.thorns && !ctx.cheap) for (let i = 0; i < pl.thorns; i++) { const a = at(stalks[0].pts, 0.1 + 0.75 * rl()), d = norm(add(perp(a.d), mul(a.d, 0.6))), dd = rot(d, a.d, rl() * TAU), tip = add(a.p, mul(dd, 0.006)); rod(ctx, [[a.p[0], a.p[1], a.p[2], 0.0016], [tip[0], tip[1], tip[2], 0.0002]], srgb('#8a5a3a'), { sides: 3, cap: false }); }
  leaves(ctx, base0, stalks);
  if (MASSES.has(h.type)) ctx.fitTop = true;
  // the stalks (points [x, y, z, r, sway weight] in model space) go with the model: a host for dress() (hairs on a stem, grass at its foot)
  return finish(ctx, { stalks: stalks.map((s) => s.pts.map((q) => [q[0], q[1], q[2], q[3], ctx.sw(q[1])])) });
}
function finish(ctx, extra = {}) {
  if (ctx.facing) extra = { facing: ctx.facing, ...extra };
  const Lf = ctx.leaf.finish(), Pt = ctx.pb.finish();
  // a MASS (a clipped ball on a 5 cm trunk, a shrub, a plume on its stem) stands well above its stem top: its height and spread are read from the mesh, so a thumbnail, a crown or a field frames all of it
  let H = Math.max(ctx.H, 0.05), Rm = 0;
  if (ctx.fitTop && Pt.count) { const P = Pt.position; for (let i = 0; i < P.length; i += 3) { H = Math.max(H, P[i + 1]); Rm = Math.max(Rm, Math.hypot(P[i], P[i + 2])); } }
  return { bark: null, leaf: Lf.count ? Lf : null, petal: Pt.count ? Pt : null, threads: ctx.threads?.length ? ctx.threads : null, height: H, crown: { c: [0, H * 0.7, 0], rx: Math.max(H * 0.35, Rm * 0.9, 0.1), ry: H * 0.45, rz: Math.max(H * 0.35, Rm * 0.9, 0.1) }, headPos: (ctx.heads[0] ?? [0, H, 0]).slice(0, 3), heads: ctx.heads, radius: Math.max(H * 0.3, Rm, 0.12), trunkR: ctx.spec.stemR,
    stats: { cards: Lf.count / 4, petalVerts: Pt.count, leafTris: Lf.tris, petalTris: Pt.tris, barkTris: 0, tris: Lf.tris + Pt.tris, verts: Lf.count + Pt.count }, ...extra };
}
function buildOrchid(ctx, spec, o) {
  const h = spec.head, rl = ctx.rl, H = ctx.H, col0 = srgb(o.color ?? h.color), sc = srgb(spec.stem), az = rl() * TAU, hz = [Math.cos(az), 0, Math.sin(az)];
  let base = o.base ?? [0, 0, 0];
  if (o.pot) { const ph = 0.13, pr = 0.07, gc = srgb(o.potColor ?? '#ece6dc');   // a glazed pot of bark chips
    addLathe(ctx.pb, [[pr * 0.7, 0], [pr * 0.78, 0.004], [pr * 0.95, ph * 0.6], [pr, ph * 0.97], [pr * 1.04, ph], [pr * 0.94, ph], [pr * 0.9, ph * 0.94]], { C: [0, 0, 0], U: UP, segs: ctx.cheap ? 12 : 26, id: pid('glaze'), col: gc, sway: 0, kind: KIND.static, phase: 0, hk: 0.5 });
    addLathe(ctx.pb, [[pr * 0.9, ph * 0.9], [pr * 0.45, ph * 0.93], [0.0005, ph * 0.94]], { C: [0, 0, 0], U: UP, segs: 12, id: pid('solid'), col: srgb('#5a3a22'), sway: 0, kind: KIND.static, phase: 0, hk: 0.5 });
    if (!ctx.cheap) for (let i = 0; i < 26; i++) { const a = rl() * TAU, r = Math.sqrt(rl()) * pr * 0.85; ball(ctx, [Math.cos(a) * r, ph * 0.93, Math.sin(a) * r], 0.006 + 0.004 * rl(), jit(rl, srgb('#7a5030'), 0.2), { kind: KIND.static, stretch: 0.5, sway: 0 }); }
    base = [0, ph * 0.92, 0]; const sw0 = ctx.sw, y0 = base[1]; ctx.sw = (y) => sw0(Math.max(0, y - y0)); }
  // the spike rises, then arches over; flowers face outward along the arch, buds at the tip
  const pts = []; let p = base.slice(), d = norm([hz[0] * 0.15, 1, hz[2] * 0.15]); const n = 14;
  d = norm([hz[0] * 0.3, 1, hz[2] * 0.3]);
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push([p[0], p[1], p[2], spec.stemR * (1 - 0.4 * t)]); d = norm(add(d, mul(hz, 0.16 * smooth(0.3, 0.9, t)))); d = norm([d[0], d[1] - 0.11 * smooth(0.45, 1, t), d[2]]); p = add(p, mul(d, H / n)); }
  rod(ctx, pts, sc, { sides: 5, colAt: (z) => mix3(srgb('#3a4a2a'), sc, z) });
  const side = norm(cross(hz, UP)), nf = ctx.cheap ? 4 : h.count;
  for (let i = 0; i < nf + 3; i++) { const s = lerp(0.42, 0.99, i / (nf + 2)), a = at(pts, s), bud = i >= nf, S = h.size * (bud ? 0.6 : 1 - 0.12 * i / nf), sg = i % 2 ? 1 : -1, N = norm(add(add(mul(side, 0.9), mul(hz, 0.25 * sg)), [0, 0.05, 0])), fp = add(add(a.p, mul(N, S * 0.12)), [0, -S * 0.22, 0]);
    rod(ctx, [[a.p[0], a.p[1], a.p[2], 0.0012], [fp[0], fp[1], fp[2], 0.001]], sc, { sides: 3, cap: false });
    if (ctx.cheap && !bud) floret(ctx, fp, N, S * 0.45, 'orchid-petal', col0, { delay: s }); else orchidFlower(ctx, fp, N, h, S, col0, (i / nf) * 0.8, ctx.sw(fp[1]), bud); }
  const L = spec.leaves, lc = srgb(L.color);
  for (let i = 0; i < L.n; i++) { const a2 = az + Math.PI * (i % 2) + (rl() - 0.5) * 0.6, d2 = norm([Math.cos(a2), 0.3 + 0.1 * i, Math.sin(a2)]); blade(ctx, add(base, [0, 0.005 * i, 0]), d2, L.size * (0.8 + 0.3 * rl()), L.hw, L.shape, lc, { arch: L.arch, fold: L.fold, twist: 0.1 }); }
  for (let i = 0; i < 3 && !ctx.cheap; i++) { const a3 = rl() * TAU, r0 = [Math.cos(a3) * 0.02, 0.01, Math.sin(a3) * 0.02], tip = add(base, [Math.cos(a3) * 0.09, -0.02 + 0.03 * rl(), Math.sin(a3) * 0.09]); rod(ctx, [[base[0] + r0[0], base[1] + r0[1], base[2] + r0[2], 0.0028], [tip[0], tip[1], tip[2], 0.0022]], srgb('#a8b0a0'), { sides: 5 }); }
  ctx.heads.push(pts[Math.round(n * 0.7)].slice(0, 3)); ctx.facing = side;
  return finish(ctx);
}

/** a hanging piece: wisteria racemes, trailing flowering ivy (the origin is the anchor; everything hangs to -y). o.length scales it. */
export function buildHanging(spec, seed = 1, o = {}) {
  const ctx = makeCtx(spec, seed, { ...o, height: (o.length ?? spec.height) }), h = spec.head, rl = ctx.rl, L = spec.leaves, lc = srgb(L.color), sc = srgb(spec.stem);
  if (h.type === 'raceme') {
    const n = ctx.cheap ? 1 : 1 + Math.floor(rl() * 3);
    for (let r = 0; r < n; r++) { const az = rl() * TAU, off = r === 0 ? [0, 0, 0] : [Math.cos(az) * 0.05, -0.01 * rl(), Math.sin(az) * 0.05];
      if (r > 0) rod(ctx, [[0, 0, 0, 0.003], [off[0], off[1], off[2], 0.002]], sc, { sides: 4, cap: false });
      HEADS.raceme(ctx, frame(off, DOWN, 0), h, { scale: (o.length ?? 1) * (r === 0 ? 1 : 0.7 + 0.3 * rl()), delay: r * 0.2 }); ctx.heads.push(off); }
    if (!ctx.cheap) for (let k = 0; k < L.n; k++) { const az = rl() * TAU, d = norm([Math.cos(az), -0.35, Math.sin(az)]); blade(ctx, [0, -0.005, 0], d, L.size * (0.8 + 0.4 * rl()), L.size * 0.4, L.shape, lc, { arch: 0.6, fold: 0.1, swayK: 0.4 }); }
    ctx.H = h.size * (o.length ?? 1);
  } else {
    const ns = ctx.cheap ? 2 : h.strands, col0 = srgb(o.color ?? h.color);
    for (let s = 0; s < ns; s++) {
      const len = ctx.H * (0.45 + 0.55 * rl()), az = rl() * TAU, pts = []; let p = [Math.cos(az) * 0.02, 0, Math.sin(az) * 0.02]; const nseg = ctx.cheap ? 4 : 10;
      for (let i = 0; i <= nseg; i++) { const t = i / nseg; pts.push([p[0], p[1], p[2], spec.stemR * (1 - 0.4 * t)]); p = add(p, [Math.cos(az + t * 3) * len * 0.05, -len / nseg, Math.sin(az + t * 3) * len * 0.05]); }
      rod(ctx, pts, sc, { sides: 3, swayAt: (y) => ctx.sw(y), flexAt: (z) => 0.2 + 0.6 * z });
      const nl = Math.round(len / 0.035 * (ctx.cheap ? 0.4 : 1));
      for (let k = 0; k < nl; k++) { const t = (k + 0.5) / nl, a = at(pts, t), side = k % 2 ? 1 : -1, d = norm(add(rot([1, 0, 0], UP, az + side * 1.3 + rl()), [0, 0.3 - 0.5 * rl(), 0]));
        blade(ctx, a.p, d, L.size * (0.75 + 0.5 * rl()) * (1 - 0.3 * t), L.size * 0.4, L.shape, lc, { arch: 0.3, fold: 0.1, swayK: 1 });
        if (k % 2 === 0 && rl() < 0.75) { const fd = norm(add(d, [0, 0.5, 0])), fp = add(a.p, mul(fd, 0.012)); rod(ctx, [[a.p[0], a.p[1], a.p[2], 0.0005], [fp[0], fp[1], fp[2], 0.0004]], sc, { sides: 3, cap: false });
          if (h.petal) floret(ctx, fp, norm(add(d, [0, 0.4, 0])), h.size * (0.85 + 0.3 * rl()), h.petal, jit(rl, col0, 0.07), { delay: t * 0.7, cup: 0.35 });
          else HEADS.cup(ctx, frame(fp, norm(add(d, [0, 0.3, 0])), ctx.sw(fp[1])), h, { scale: 0.8 + 0.3 * rl(), delay: t * 0.7 }); } }
      ctx.heads.push(pts[pts.length - 1].slice(0, 3));
    }
  }
  const r = finish(ctx); r.hanging = true; r.height = ctx.H; r.crown = { c: [0, -ctx.H * 0.5, 0], rx: 0.15, ry: ctx.H * 0.5, rz: 0.15 }; return r;
}

/** a vase of cut flowers: a glazed stoneware vase and stems of a mix, heads in a loose dome. o = { mix, stems, vase: '#hex', height } */
export function buildBouquet(mixName = 'vase', seed = 1, o = {}) {
  const spec = { label: 'Bouquet', height: o.height ?? 0.55, stemR: 0.0026, sway: 0.25, stem: '#5a7a3a', leaves: { color: '#3f6a32' } }, ctx = makeCtx(spec, seed, o), rl = ctx.rl, mix = typeof mixName === 'string' ? MIXES[mixName] ?? MIXES.vase : mixName;
  const names = Object.keys(mix).filter((k) => BLOOMS[k] && !['bells', 'cyme', 'raceme', 'trail', 'orchid', 'clover', 'topiary', 'shrub', 'plume', 'spray'].includes(BLOOMS[k].head.type)), wts = names.map((k) => mix[k]), tot = wts.reduce((a, b) => a + b, 0);
  const pick = () => { let a = rl() * tot; for (let i = 0; i < names.length; i++) { a -= wts[i]; if (a < 0) return names[i]; } return names[0]; };
  const vh = 0.22, vr = 0.075, vc = srgb(o.vase ?? '#d9d2c2');
  addLathe(ctx.pb, [[vr * 0.62, 0], [vr * 0.9, vh * 0.08], [vr, vh * 0.35], [vr * 0.82, vh * 0.72], [vr * 0.48, vh * 0.92], [vr * 0.52, vh], [vr * 0.46, vh * 0.98], [vr * 0.4, vh * 0.85]], { C: [0, 0, 0], U: UP, segs: ctx.cheap ? 12 : 28, id: pid('glaze'), col: vc, colAt: (t) => mix3(mul(vc, 0.9), vc, t), sway: 0, kind: KIND.static, phase: 0, hk: 0.5 });
  const n = ctx.cheap ? 5 : o.stems ?? 9, mouth = [0, vh * 0.9, 0];
  for (let i = 0; i < n; i++) {
    const name = pick(), S = BLOOMS[name], az = i * GOLDEN + rl() * 0.4, k = (i + 0.5) / n, spread = 0.18 + 0.55 * Math.sqrt(k), len = (o.height ?? 0.55) * (0.55 + 0.3 * (1 - k) + 0.15 * rl()), b = add(mouth, [Math.cos(az) * vr * 0.25 * rl(), -vh * 0.3, Math.sin(az) * vr * 0.25 * rl()]);
    const st = stemPts(ctx, b, len, { az, lean: spread, bend: 0.25, r: Math.max(S.stemR, 0.0022) });
    rod(ctx, st.pts, srgb(S.stem ?? '#5a7a3a'), { sides: ctx.cheap ? 3 : 4 });
    const h = S.head, F = frame(st.top, h.type === 'spike' ? UP : st.tan, ctx.sw(st.top[1]));
    HEADS[h.type](ctx, F, h, { scale: 0.9 + 0.2 * rl(), bud: rl() < 0.12, delay: rl() * 0.4, stalk: st.pts, color: o.colors?.[name] });
    if (!ctx.cheap) for (let j = 0; j < 2; j++) { const a = at(st.pts, 0.45 + 0.2 * j), d = norm(add([Math.cos(az + j * 2.6), 0.2, Math.sin(az + j * 2.6)], mul(a.d, 0.3))); blade(ctx, a.p, d, 0.06 + 0.03 * rl(), 0.02, S.leaves.shape === 'fern' ? 'fl-lance' : S.leaves.shape, srgb(S.leaves.color), { arch: 0.5 }); }
    ctx.heads.push(st.top);
  }
  ctx.H = (o.height ?? 0.55) + vh * 0.5;
  return finish(ctx, { radius: 0.2 });
}

/** a flowering climber on a wall (clematis, wisteria, flowering ivy): wall = { origin, right, up, normal, w, h } as in flora.js buildClimber */
export function buildBloomClimber(spec, wall, seed = 1, o = {}) {
  const ctx = makeCtx({ ...spec, hanging: false }, seed, { ...o, height: wall.h }), rl = ctx.rl, h = spec.head, W = wall.w, Hh = wall.h, sc = srgb(spec.stem), lc = srgb(spec.leaves.color);
  const to3 = (x, y, z) => add(add(add(wall.origin, mul(wall.right, x)), mul(wall.up, y)), mul(wall.normal, z));
  ctx.sw = (y) => 0.35 * clamp((y - wall.origin[1]) / Math.max(Hh, 0.5), 0, 1);
  const ns = Math.max(2, Math.round(W / 0.7)), woody = h.type === 'raceme';
  for (let s = 0; s < ns; s++) {
    const x0 = W * (s + 0.5) / ns + (rl() - 0.5) * 0.2, pts = []; let x = x0, y = 0; const n = 14, top = Hh * (0.7 + 0.3 * rl());
    for (let i = 0; i <= n; i++) { const t = i / n; pts.push([...to3(x, y, 0.03 + 0.02 * Math.sin(t * 9)), (woody ? 0.018 : 0.004) * (1 - 0.6 * t)]); x += (rl() - 0.5) * 0.18 + Math.sin(t * 5 + s) * 0.06; y += top / n; }
    rod(ctx, pts, woody ? srgb('#5a4a3a') : sc, { sides: woody ? 6 : 3, swayAt: (yy) => ctx.sw(yy) * 0.3 });
    // side shoots along the wall with leaves and flowers
    const nb = Math.round(top / 0.25);
    for (let b = 0; b < nb; b++) { const t = 0.15 + 0.85 * (b + rl()) / nb, a = at(pts, t), dir = norm(add(mul(wall.right, (b % 2 ? 1 : -1) * (0.6 + 0.4 * rl())), mul(wall.up, woody ? -0.1 : 0.4))), len = 0.2 + 0.25 * rl(), end = add(a.p, mul(dir, len));
      rod(ctx, [[a.p[0], a.p[1], a.p[2], woody ? 0.007 : 0.0025], [end[0], end[1], end[2], woody ? 0.004 : 0.0015]], woody ? srgb('#6a5a44') : sc, { sides: 3, cap: false });
      const nl = ctx.cheap ? 1 : 3; for (let k = 0; k < nl; k++) { const p = lerp3(a.p, end, (k + 1) / (nl + 1)), d = norm(add(add(wall.normal, mul(wall.up, 0.2 - 0.5 * rl())), mul(wall.right, (rl() - 0.5) * 1.4))); blade(ctx, p, d, spec.leaves.size * (woody ? 1 : 1.4) * (0.8 + 0.4 * rl()), spec.leaves.size * 0.4, spec.leaves.shape, lc, { arch: 0.4, swayK: 0.5 }); }
      if (woody) { HEADS.raceme(ctx, frame(end, DOWN, 0), h, { scale: 0.7 + 0.5 * rl(), delay: rl() * 0.5 }); }
      else if (h.petal) { for (let k = 0; k < 3; k++) { const p = add(lerp3(a.p, end, 0.3 + 0.25 * k), mul(wall.normal, 0.015)); floret(ctx, p, norm(add(wall.normal, mul(wall.up, 0.3))), h.size * (0.9 + 0.3 * rl()), h.petal, jit(rl, srgb(h.color), 0.06), { delay: rl() * 0.6, cup: 0.35 }); } }
      else HEADS[h.type](ctx, frame(add(end, mul(wall.normal, 0.02)), norm(add(wall.normal, mul(wall.up, 0.15 + 0.2 * rl()))), ctx.sw(end[1])), h, { scale: 0.85 + 0.3 * rl(), delay: rl() * 0.6, bud: rl() < 0.15 });
    }
  }
  ctx.H = Hh; const r = finish(ctx); r.crown = { c: to3(W / 2, Hh / 2, 0.1), rx: W / 2, ry: Hh / 2, rz: 0.3 }; r.radius = Math.max(W, Hh) * 0.5; return r;
}
export { HEADS };
/** the building blocks, for arrangement.js and other composers */
export const KIT = { makeCtx, frame, radial, petal, rod, ball, floret, blade, stemPts, at, finish, jit, pid, srgb, leaves };
