# Onyro Tools: a guide for Claude and other coding agents

Playgrounds that grow plants, anemones and stranger things in the browser. Plain JavaScript modules, three.js 0.187 (WebGPU and TSL), no framework, MIT licence. Try them at https://tools.onyro.com. The code is at https://github.com/Onyro/onyro-tools.

## Take one tool

    git clone https://github.com/Onyro/onyro-tools
    cd onyro-tools
    node take.mjs                               # every tool and its module
    node take.mjs tideglass ../my-app/onyro     # copy one, with only the files it needs

The copy keeps its folder layout, its imports are relative, and it brings LICENSE and CREDITS.md. Keep both files.

## Use an element

Every tool below that names an export answers the same way:

    import * as THREE from 'three/webgpu';
    import * as TSL from 'three/tsl';
    import { HYBRID_ELEMENTS } from './onyro/sdk/src/recipes/hybrid/index.js';

    const el = HYBRID_ELEMENTS['component-hybrid-tree-tideglass'];
    const knobs = { ...el.defaults, seed: 12 };
    const geometry = el.geometryAsync ? await el.geometryAsync(THREE, knobs, 0, {}) : el.geometry(THREE, knobs);
    const made = el.material({ THREE, TSL, SUN: new THREE.Vector3(0.4, 0.8, 0.4).normalize() }, knobs);
    scene.add(new THREE.Mesh(geometry, made.mat ?? made));

- `el.schema` lists every knob: type, default, min, max and a line of words. Read it instead of guessing.
- `el.PRESETS` holds named starting points: `{ ...el.defaults, ...el.PRESETS['name'].knobs }`.
- `SUN` points from the scene towards the sun. Some materials carry light through thin parts and need it.
- Units are metres, Y is up, and the element stands on the ground at 0.
- `three` and `three/webgpu` must be the same copy: `"three": "three/build/three.webgpu.js"` in an import map, or an alias in your bundler.

## The tools

- tideglass: Tideglass. A branching reef of fluted anemones, petal sails and curling filaments. `web/sdk/src/recipes/hybrid/index.js`, `HYBRID_ELEMENTS['component-hybrid-tree-tideglass']`
- reef-maker: Reef maker. Grows anything that lives on the seabed, or a cross of two. `web/sdk/src/recipes/living/index.js`, `LIVING_ELEMENTS['component-reef-maker']`
- coral-studio: Coral Studio. Eleven kinds of coral and twenty starts: vaults, foams, terraces, ruffles and folds. `web/sdk/src/recipes/coral-studio/maker.js`, `CORAL_STUDIO_MAKER`
- coral-tree: Coral tree. A braided trunk opening into a lacy crown, or tendrils, seaweed and a pearl flame. `web/sdk/src/recipes/components/lbundle.js`, see The coral tree below
- weeping-tendril-willow: Weeping tendril willow. A willow whose curtains are long sea-green tendrils with coral beads. `web/sdk/src/recipes/hybrid/index.js`, `HYBRID_ELEMENTS['component-hybrid-tree-weeping-tendril-willow']`
- coral-tipped-spire: Coral-tipped spire. A tall spire in a peach fur of cilia, a glowing bulb at every tip. `web/sdk/src/recipes/hybrid/index.js`, `HYBRID_ELEMENTS['component-hybrid-tree-coral-tipped-spire']`
- beaded-fan: Beaded fan. A flat ivory sea fan strung with pearls. `web/sdk/src/recipes/hybrid/index.js`, `HYBRID_ELEMENTS['component-hybrid-tree-beaded-fan']`
- frilled-candelabra: Frilled candelabra. Level arms with ruffled collars and a scalloped cup on every candle. `web/sdk/src/recipes/hybrid/index.js`, `HYBRID_ELEMENTS['component-hybrid-tree-frilled-candelabra']`
- cilia-cloud: Cilia cloud. A round teal crown whose tips are small glowing anemones. `web/sdk/src/recipes/hybrid/index.js`, `HYBRID_ELEMENTS['component-hybrid-tree-cilia-cloud']`
- bulb-lantern: Bulb lantern. Bowed ribs hung with ember tendrils, gold bulbs at the ends. `web/sdk/src/recipes/hybrid/index.js`, `HYBRID_ELEMENTS['component-hybrid-tree-bulb-lantern']`
- fluted-anemone: Fluted anemone. A fluted teal column, ridged feet and a crown of curling tentacles. `web/sdk/src/recipes/fluted-anemone.js`, `FLUTED_ELEMENT`
- disc-anemone: Disc anemone. A giant disc on a gilled trunk, with a glowing rim and ribbons. `web/sdk/src/recipes/disc-anemone.js`, `DISC_ELEMENT`
- anemone-real: Real species. Beadlet, snakelocks, plumose, dahlia, giant green and more. `web/sdk/src/recipes/alien-sheets/index.js`, `ALIEN_SHEET_ELEMENTS['component-anemone-real']`
- anemone-alien: Alien crosses. 26 alien anemones: cross any two, vary each by its seed. `web/sdk/src/recipes/alien-sheets/index.js`, `ALIEN_SHEET_ELEMENTS['component-anemone-alien']`
- anemone-flower: Anemone flower. Curled magenta petals round beaded tendrils. `web/sdk/src/recipes/alien-sheets/index.js`, `ALIEN_SHEET_ELEMENTS['component-alien-anemone-flower']`
- filament-cup: Filament cup. A ridged teal disc in a ruff of salmon filaments. `web/sdk/src/recipes/coral/index.js`, `CORAL_ELEMENTS['component-filament-cup']`
- coral-bloom: Coral bloom. Ruffled petal blooms on a twisted stalk. `web/sdk/src/recipes/coral/index.js`, `CORAL_ELEMENTS['component-coral-bloom']`
- siphon-colony: Bulbous siphon colony. Ribbed onion bulbs on flowing green stalks. `web/sdk/src/recipes/alien-sheets/index.js`, `ALIEN_SHEET_ELEMENTS['component-alien-siphon-colony']`
- frilled-column: Frilled column. A channelled blue column flaring into a beaded crown. `web/sdk/src/recipes/alien-sheets/index.js`, `ALIEN_SHEET_ELEMENTS['component-alien-frilled-column']`
- petal-fungus: Petal fungus. White and lilac fan lobes glowing peach inside. `web/sdk/src/recipes/alien-sheets/index.js`, `ALIEN_SHEET_ELEMENTS['component-alien-petal-fungus']`
- wave-spire: Wave spire. A tall wave of layered folds, teal to peach. `web/sdk/src/recipes/alien-sheets/index.js`, `ALIEN_SHEET_ELEMENTS['component-alien-wave-spire']`
- tree-weeping-cherry: Weeping cherry. Pink blossom pouring to the ground. `web/sdk/src/recipes/botany/index.js`, preset `botany-tree-weeping-cherry`
- tree-yoshino-cherry: Yoshino cherry. A white cloud of spring blossom. `web/sdk/src/recipes/botany/index.js`, preset `botany-tree-yoshino-cherry`
- tree-banyan: Banyan. A wide jungle crown on its own hanging roots. `web/sdk/src/recipes/botany/index.js`, preset `botany-tree-banyan`
- tree-oak-ancient: Ancient oak. A broad old giant with heavy limbs. `web/sdk/src/recipes/botany/index.js`, preset `botany-tree-oak-ancient`
- tree-beech: Beech. A full, round summer crown. `web/sdk/src/recipes/botany/index.js`, preset `botany-tree-beech`
- tree-strangler-fig: Strangler fig. A tall jungle host trailing its roots. `web/sdk/src/recipes/botany/index.js`, preset `botany-tree-strangler-fig`
- plants: All plants. 665 trees, shrubs, flowers, grasses and ferns. `web/sdk/src/recipes/botany/index.js`

`web/tools.json` has the same list as data. `web/variations.json` lists Anthony's saved variations: each one's `library/component/<id>/asset.json` has `playground.from` (the element), `playground.preset` and `playground.knobs`.

## The coral tree

Pure JavaScript, no three.js: it gives you the meshes and you choose the material.

    import { bundleMeshes, LBUNDLE_DEFAULTS, LBUNDLE_PRESETS } from './onyro/sdk/src/recipes/components/lbundle.js';

    const M = bundleMeshes({ ...LBUNDLE_DEFAULTS, ...LBUNDLE_PRESETS['tendrils'].knobs, seed: 12 });
    for (const m of [M.field, M.tubes, M.canopy]) if (m?.idx.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.nrm, 3)); g.setIndex(new THREE.BufferAttribute(m.idx, 1));
      scene.add(new THREE.Mesh(g, material));
    }

A tree takes from under a second to several: build it in a Worker, as `web/sdk/src/recipes/coral/bundle-worker.js` does. The playground also adds the lace cards of the crown there.

## Plants

These are engines, not single meshes. `web/presets/plants-gallery.json` lists everything they make, and the family files beside them hold the knobs. `web/build-add-make.js` is the working example of making any of them in a scene: start there. Bark comes from `web/library/texture-sets-bark`, stone from `web/tex/pbr`; serve both folders at the same addresses.

## Run the whole site

    npm install
    npm start            # http://localhost:4990, straight from web/
    npm run build        # dist/, bundled for hosting

It needs a browser with WebGPU. Saved work stays in the browser (`web/my-saves.js`); there is no server side.

## Be kind to the graphics card

- Several elements are 50 to 200 thousand triangles. Use them as heroes, and use instances for crowds.
- Build geometry in a worker or behind a loading cover, and never compile many materials in one frame.

The building engine is here too (`web/sdk/src/recipes/building.js`, `web/presets/buildings-gallery.json`), but it is not on the site yet: some of its stone still draws with dark speckles.
