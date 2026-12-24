// coral-look.js: THE CORAL WORLD'S MATERIALS. One look for the radial bundle's presets wherever they are drawn: Uniforms for every colour and amount, so a palette, a slider or the viewing light never recompiles. createCoralLook -> { LOOK the coral body's uniforms: bgK (the art sky to a studio gradient), clay (every colour to one pale clay), clayC, top, low, mid; VIEW.bg the studio gradient node SKY the art sky's three colours; sky the background node (screen gradient, so it frames the same whatever the camera) SUNV, SUNU the light the thin ends glow toward; CENTRE the cluster's middle (the canopy's veins comb out from it) SWAY, SWAYK the playground's sway (metres at the farthest tip; its wave along each strand); swayPos() the sway as a position node for any material drawing the bundle DEF { on, lift, twist, iS }, deformPos(p), playPos() the shared Lift and Twist (deform.js) on the GPU, live in the playground; playPos() the sway then the deformers bodyMat the coral body: sage trunk, coral limbs, pale glowing tips, light through the thin ends; the ribbons' sheer, gloss and midrib cardMat the crown cards' lace (the atlas below), alpha to coverage; { ready, mat, tex }, retained for the caller (releaseAtlas(e) when its kind goes; the last one frees it); isCard(mat) true for the cards of every one atlasFor(knobs) (the playground's one shared atlas) redraws the lace atlas when its knobs changed (a 2D canvas: call on the page, never in a worker); ATLAS { px, cols, rows, mips }, atlasTex ROLES the look's colour roles for a palette (role -> the uniforms it sets), and setRoles({ role: hex }) } Library: material-coral-look (draft, madeOf: lobes.js, dendrite-cards.js, the coral studio's materials). The materials are byte-for-byte the studio's, so every picture stays the same.
import { atlasMips, atlasSteps, atlasPump } from '../recipes/components/dendrite-cards.js';
import { atlasKey, createAtlasBook } from './coral-atlases.js';
import { cauliflowerLobes, combed } from '../recipes/components/lobes.js';
import { breakupUniforms, breakupField, colourBreakup, viewBreakup, seamShift, BREAKUP_LEGACY } from '../shading/breakup.js';

export function createCoralLook(THREE, TSL, o = {}) {
  const IVORY = !!o.ivory, PLAY = !!o.play, SUN = o.sun ?? new THREE.Vector3(-0.55, 0.62, -0.56).normalize();
  const { float, vec3, mix, pow, clamp, dot, normalize, positionWorld, cameraPosition, smoothstep, attribute, uniform, screenUV, length } = TSL;
  const SUNV = uniform(SUN.clone());
  // THE VIEWING LIGHT's uniforms: CLAY turns every colour to one pale clay (the form alone) and the glow off. Both 0:
  const VIEW = { bgK: uniform(0), clay: uniform(0), clayC: uniform(new THREE.Color('#d6d1ca')), top: uniform(new THREE.Color('#5f5953')), low: uniform(new THREE.Color('#2f2b28')), mid: uniform(new THREE.Color('#6e6761')) };
  const unclay = (c) => mix(c, VIEW.clayC, VIEW.clay), glowOn = float(1).sub(VIEW.clay);
  const SKY = IVORY ? { cream: uniform(new THREE.Color('#f5cdb4')), peach: uniform(new THREE.Color('#eeb2a0')), pink: uniform(new THREE.Color('#df958e')) }
    : { cream: uniform(new THREE.Color('#f8e2cc')), peach: uniform(new THREE.Color('#f1bea6')), pink: uniform(new THREE.Color('#e79d8f')) };
  let sky;
  {
    // soft peach-pink, cream where the light comes from behind the crown (high left), deeper pink to the right; salmon pink, a peach-cream glow high in the middle
    const u = screenUV.x, v = screenUV.y, glowAt = clamp(float(1).sub(length(screenUV.sub(IVORY ? TSL.vec2(0.42, 0.12) : TSL.vec2(0.12, 0.08))).mul(1.25)), 0, 1);
    const art = mix(mix(SKY.peach, SKY.pink, smoothstep(0.35, 1.0, u).mul(0.8).add(v.mul(0.15))), SKY.cream, pow(glowAt, 1.6));
    // the studio's: darker toward the floor, a soft lift behind the subject (the middle of the frame), so pale crowns stand out
    const lift = clamp(float(1).sub(length(screenUV.sub(TSL.vec2(0.5, 0.45)).mul(TSL.vec2(1.1, 1.4)))), 0, 1);
    VIEW.bg = mix(mix(VIEW.top, VIEW.low, smoothstep(0.15, 1.0, v)), VIEW.mid, pow(lift, 1.8).mul(0.7));
    sky = mix(art, VIEW.bg, VIEW.bgK);
  }

  // ---- the coral material: sage trunk, coral limbs, pale glowing tips, light through the thin ends (one shader for the base and the lines; uniforms for the batch, no recompile)
  const LOOK = { glow: uniform(0.55), fwd: uniform(1.4), tipFrom: uniform(0.55), sageLo: uniform(new THREE.Color('#6f8f8a')), sageHi: uniform(new THREE.Color('#c9dcd5')),
    coral: uniform(new THREE.Color('#e9806d')), coralHi: uniform(new THREE.Color('#f4a08c')), tip: uniform(new THREE.Color('#fcd8c8')) };
  const SWAY = uniform(0), SWAYK = uniform(0);   // metres at the farthest tip (the playground's sway knob, live); the sway's wave along each strand (radians foot to tip, swayWave)
  // THE RIBBONS' LOOK: uniforms, 0 for every other preset
  Object.assign(LOOK, { sheer: uniform(0), gloss: uniform(0), midrib: uniform(0) });
  /* live uniforms, on at the subtle defaults; breakup 0 draws exactly as before */
  const CORAL_BREAKUP = {}, BREAKUP = breakupUniforms(TSL, CORAL_BREAKUP, 2, 0), BK = BREAKUP.U; LOOK.bk = BK;   /* ON by default; LOOK.bk.breakup is the one switch, returned as BREAKUP for every consumer */
  /* the playground's sway as a position node */
  /* the sway as a pure function of a point, its share along the strand and the time, so a light riding a tip (sdk/src/light/many-lights.js ride) runs the same code */
  const swayAt = (p, v, t = TSL.time) => {
    const f = pow(clamp(v, 0, 1), 1.7), ph = p.x.mul(1.3).add(p.z.mul(0.9)).add(p.y.mul(0.6)).sub(v.mul(SWAYK));
    const d = vec3(TSL.sin(t.mul(0.53).add(ph)).add(TSL.sin(t.mul(0.23).add(ph.mul(0.7)).add(2.1)).mul(0.6)), TSL.sin(t.mul(0.37).add(ph.mul(1.2)).add(0.9)).mul(0.3), TSL.cos(t.mul(0.47).add(ph.mul(0.8))).add(TSL.cos(t.mul(0.19).add(ph).add(4.0)).mul(0.6)));
    return p.add(d.mul(SWAY.mul(f)));
  };
  function swayPos() { return swayAt(TSL.positionLocal, attribute('vd', 'float')); }
  // THE SHARED DEFORMERS ON THE GPU: deform.js's Lift and Twist as uniforms, the same point map about the root (the origin), so the playground moves them with no rebuild; the normals by the map's own differences (two nearby points along the surface). DEF.on 0 leaves every mesh exactly as built. A bed (instanced) keeps the CPU deform: three applies the position node after the instance matrix, so the map would turn about the bed's middle.
  const DEF = { on: uniform(0), lift: uniform(0), twist: uniform(0), iS: uniform(1) };
  const defMap = (p) => {
    const r = TSL.max(length(p.xz), 1e-6), d = length(p), f = TSL.atan(p.y, r), H = Math.PI / 2;
    const g = clamp(f.add(DEF.lift.mul(d).mul(DEF.iS).mul(TSL.cos(f))), -H, H), s = d.mul(TSL.cos(g)).div(r), x = p.x.mul(s), z = p.z.mul(s), y = d.mul(TSL.sin(g));
    const a = DEF.twist.mul(y), c = TSL.cos(a), sn = TSL.sin(a);
    return vec3(c.mul(x).sub(sn.mul(z)), y, sn.mul(x).add(c.mul(z)));
  };
  /** a position node through the deformers (the normal turned with it) */
  const deformPos = (p0 = TSL.positionLocal) => TSL.Fn(() => {
    const p = vec3(p0).toVar(), n = normalize(TSL.normalLocal).toVar(), ax = TSL.select(TSL.abs(n.y).lessThan(0.9), vec3(0, 1, 0), vec3(1, 0, 0)), t1 = normalize(TSL.cross(n, ax)).toVar(), t2 = TSL.cross(n, t1).toVar();
    const q = defMap(p).toVar(), e = float(0.002), n2 = normalize(TSL.cross(defMap(p.add(t1.mul(e))).sub(q), defMap(p.add(t2.mul(e))).sub(q)));
    TSL.normalLocal.assign(mix(n, n2, DEF.on));
    return mix(p, q, DEF.on);
  })();
  /** the playground's position node for any material drawing the bundle: the sway, then the deformers */
  const playPos = () => deformPos(swayPos());
  const bodyMat = (() => {
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.62, metalness: 0 }), u = attribute('uw', 'float'), v = attribute('vd', 'float');
    const trunk = mix(LOOK.sageLo, LOOK.sageHi, smoothstep(0.0, 0.12, u).mul(0.6).add(0.25)).toVar();
    const limb = mix(LOOK.coral, LOOK.coralHi, smoothstep(0.3, LOOK.tipFrom, u)).toVar();
    // a ribbon's midrib (the across share xw, 0 down the middle) and faint veins leaving it toward the tip: paler, and less light through them
    const ax = TSL.abs(attribute('xw', 'float')), rib = float(1).sub(smoothstep(0.0, 0.08, ax)).add(pow(TSL.abs(TSL.sin(v.mul(420).sub(ax.mul(14)))), 30).mul(0.35).mul(smoothstep(0.1, 0.5, ax))).mul(LOOK.midrib).mul(smoothstep(0.2, 0.4, u)).toVar();
    const chain = (x) => mix(mix(mix(trunk, limb, smoothstep(0.16, 0.34, x)), LOOK.tip, smoothstep(LOOK.tipFrom, 1.0, x).mul(0.85)), LOOK.tip, rib.mul(0.45));
    /* the seams trunk to limb to tip cross-fade along a warped line (the same chain read a little way along the strand), then the multi-scale breakup with growth-ring ribs along the strand */
    const bkField = breakupField(TSL, { THREE, size: BK.size, seed: BK.seed, U: BK }), col0 = chain(u).toVar(), soft = chain(u.add(seamShift(TSL, bkField).mul(BK.partSoft).mul(0.05))).sub(col0);
    const col = colourBreakup(TSL, col0.add(soft), { field: bkField, U: BK, ribs: { coord: v, freq: 36, amp: 0.6 } }).toVar();
    m.colorNode = unclay(col);
    m.roughnessNode = mix(float(0.62), float(0.3), LOOK.gloss);
    // through the thin ends: a soft glow everywhere they are thin, strongest looking toward the light behind them; a sheer blade glows through its whole length, most in backlight
    const thin = smoothstep(0.3, 1.0, u), toward = pow(clamp(dot(normalize(positionWorld.sub(cameraPosition)), SUNV), 0, 1), 3);
    const sheer = LOOK.sheer.mul(toward.mul(LOOK.fwd).mul(0.9).add(0.14)).mul(float(1).sub(rib.mul(0.6)));
    m.emissiveNode = col.mul(vec3(1.0, 0.82, 0.74)).mul(thin.mul(LOOK.glow.mul(0.35).add(toward.mul(LOOK.fwd).mul(0.5))).add(sheer)).mul(glowOn).add(viewBreakup(TSL, col, { field: bkField, U: BK }).mul(0.5));   /* the facing, rim and iridescence ride on top of the colour, never in it (441 review) */
    // THE TENDRILS' SWAY: a slow, damped drift of the whole strand, nothing at the foot and most at the tips; SWAY 0 (every tree) leaves the shape exactly as built. SWAYK (the ribbons) lags the phase by the distance from the foot, so the sway travels up each strand as a wave instead of rocking it stiffly
    if (PLAY) m.positionNode = playPos();
    return m;
  })();

  // ---- THE CROWN CARDS (canopy 'cards'): fine dendritic branching grown from the bundle's own rules into an atlas (drawn here, on the page, at build time), on curved cards in the crown's
  // masses; coral, paling and glowing toward the tips (the atlas's green is the depth share). 512 px tiles, every mip level redrawn from the lines (lines stay lines at distance), the cover
  // sharpened to a crisp anti-aliased edge by alpha to coverage
  const ATLAS = { px: 512, key: '', cols: 4, rows: 2, ready: Promise.resolve(), job: null, done: null }, mkCanvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  ATLAS.mips = atlasMips({ tiles: [], cols: 4, rows: 2 }, ATLAS.px, mkCanvas);
  const atlasTex = new THREE.CanvasTexture(ATLAS.mips[0]); atlasTex.colorSpace = THREE.NoColorSpace; atlasTex.anisotropy = 8;
  atlasTex.mipmaps = ATLAS.mips; atlasTex.generateMipmaps = false; atlasTex.minFilter = THREE.LinearMipmapLinearFilter; atlasTex.magFilter = THREE.LinearFilter;
  /* one maker per atlas texture, so each knob set (atlasOf below) has its own card material over its own atlas; the colours and glow are the look's shared uniforms */
  const makeCardMat = (atlasTex) => {
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.7, metalness: 0, side: THREE.DoubleSide }), t = TSL.texture(atlasTex), dep = t.g, thick = t.b, u = attribute('uw', 'float');
    // coral, paling to the tips; the thick stems take the limbs' warmer coral so a limb runs on into its card unseen
    const col = mix(mix(mix(LOOK.coral, LOOK.coralHi, smoothstep(0.0, 0.6, dep)), LOOK.tip, smoothstep(0.78, 1.0, dep).mul(0.75)), LOOK.coralHi, smoothstep(0.3, 1.0, thick).mul(0.5)).toVar();
    m.colorNode = unclay(col); m.opacityNode = t.a; m.alphaTest = 0.5; m.alphaToCoverage = true; if (PLAY) m.positionNode = deformPos();
    const toward = pow(clamp(dot(normalize(positionWorld.sub(cameraPosition)), SUNV), 0, 1), 3);
    m.emissiveNode = col.mul(vec3(1.0, 0.82, 0.74)).mul(smoothstep(0.2, 1.0, dep).mul(LOOK.glow.mul(0.35).add(toward.mul(LOOK.fwd).mul(0.5)))).mul(u.mul(0.4).add(0.6)).mul(glowOn);
    return m;
  };
  const cardMat = makeCardMat(atlasTex);
  // ---- THE CROWN AS GEOMETRY: the same net as opaque ribbons, so the r187 meshlet pipeline can take it (FrontSide, no alpha, no texture). The colour is the card's: the depth share (uw) and thickness share (vd) ride on the vertices where the atlas's green and blue were, the glow ramp up the card on ao. Roles and the palette are the same uniforms.
  const laceMat = (() => {
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.7, metalness: 0, side: THREE.FrontSide }), dep = attribute('uw', 'float'), thick = attribute('vd', 'float'), u = attribute('ao', 'float');
    const col = mix(mix(mix(LOOK.coral, LOOK.coralHi, smoothstep(0.0, 0.6, dep)), LOOK.tip, smoothstep(0.78, 1.0, dep).mul(0.75)), LOOK.coralHi, smoothstep(0.3, 1.0, thick).mul(0.5)).toVar();
    m.colorNode = unclay(col); if (PLAY) m.positionNode = deformPos();
    const toward = pow(clamp(dot(normalize(positionWorld.sub(cameraPosition)), SUNV), 0, 1), 3);
    m.emissiveNode = col.mul(vec3(1.0, 0.82, 0.74)).mul(smoothstep(0.2, 1.0, dep).mul(LOOK.glow.mul(0.35).add(toward.mul(LOOK.fwd).mul(0.5)))).mul(u.mul(0.4).add(0.6)).mul(glowOn);
    return m;
  })();
  /** -> a promise that resolves when the atlas for these knobs is fully drawn and flagged (thumbnails, impostor bakes and snapshots await it: no blank lace) */
  function atlasFor(knobs) {
    const net = knobs.cardNet === 'net', key = atlasKey(knobs);
    if (key === ATLAS.key) return ATLAS.ready; ATLAS.key = key; if (ATLAS.job) ATLAS.job.cancel(); else ATLAS.ready = new Promise((r) => { ATLAS.done = r; });
    // sliced over frames (the lines, then the mips smallest first, 8 ms a frame at most); the texture is flagged once at the end, the cards keep the last atlas meanwhile
    const gen = atlasSteps(knobs, net, ATLAS.mips.map((c, k) => ({ ctx: c.getContext('2d'), px: ATLAS.px >> k })), { variants: 8 });
    ATLAS.job = atlasPump(gen, () => { ATLAS.job = null; atlasTex.needsUpdate = true; ATLAS.done(); });
    return ATLAS.ready;
  }
  /* the atlas for THESE knobs, in its own book entry { ready, mat, tex,... } (coral-atlases.js): another knob set never cancels or redraws it, each has its own card material; the legacy atlasFor above is the playground's one shared atlas */
  const CARDS = new Set([cardMat]), ATLASES = createAtlasBook({
    make: () => { const mips = atlasMips({ tiles: [], cols: 4, rows: 2 }, ATLAS.px, mkCanvas), tex = new THREE.CanvasTexture(mips[0]); tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = 8;
      tex.mipmaps = mips; tex.generateMipmaps = false; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
      const mat = makeCardMat(tex); mat.userData = { ...cardMat.userData }; CARDS.add(mat); return { mips, tex, mat, mb: mips.reduce((a, c) => a + c.width * c.height * 4, 0) / 1048576 }; },
    steps: (knobs, e) => atlasSteps(knobs, knobs.cardNet === 'net', e.mips.map((c, k) => ({ ctx: c.getContext('2d'), px: ATLAS.px >> k })), { variants: 8 }),
    pump: (gen, done) => atlasPump(gen, done), flag: (e) => { e.tex.needsUpdate = true; }, dispose: (e) => { CARDS.delete(e.mat); e.tex.dispose(); e.mat.dispose(); for (const c of e.mips) { c.width = 1; c.height = 1; } e.mips = []; e.tex.mipmaps = []; } });   /* the last user let go: texture, canvases and card material freed, nothing here keeps the entry */
  const atlasOf = (knobs) => ATLASES.retain(ATLASES.get(knobs)), releaseAtlas = (e) => ATLASES.release(e), isCard = (m) => CARDS.has(m);

  // ---- THE IVORY FAN TREE's materials (one for the trunks, foot and veins, one for the pillow canopy). The light is behind the trees: SUNU is set with the camera, so the veins and the
  // canopy's rim glow whatever azimuth the camera takes
  const SUNU = uniform(new THREE.Vector3(0, 1, 0)), CENTRE = uniform(new THREE.Vector3());
  const IV = { ivory: uniform(new THREE.Color('#f5f0e4')), shadeC: uniform(new THREE.Color('#c3d2cf')), blue: uniform(new THREE.Color('#a8c0cc')), trunkHi: uniform(new THREE.Color('#cfd9d8')),
    trunkLo: uniform(new THREE.Color('#8197a3')), blush: uniform(new THREE.Color('#d8958f')), blushH: uniform(0.45), glow: uniform(0.55), grain: uniform(1.0), grainF: uniform(60), lobeF: uniform(8),
    lobeD: uniform(0.014), veins: uniform(0.55), aoK: uniform(0.5) };
  /** a height (m) as a bumped normal, by screen derivatives (skin.js's way): no tangents, any mesh */
  const bumpNormal = (hgt) => TSL.Fn(() => {
    const { normalWorldGeometry, dFdx, dFdy, cross, sign, abs, cameraViewMatrix, vec4 } = TSL, Pw = positionWorld, Ng = normalize(normalWorldGeometry), dPx = dFdx(Pw), dPy = dFdy(Pw), q1 = cross(dPy, Ng), q2 = cross(Ng, dPx), det = dot(dPx, q1);
    const g = sign(det).mul(dFdx(hgt).mul(q1).add(dFdy(hgt).mul(q2)));
    return normalize(cameraViewMatrix.mul(vec4(normalize(abs(det).mul(Ng).sub(g)), 0)).xyz);
  })();
  const ivBody = IVORY || PLAY ? (() => {
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.55, metalness: 0 }); if (PLAY) m.positionNode = deformPos(); const u = attribute('uw', 'float'), p = positionWorld;
    // the trunk: braided fibres streaked blue-grey (combed along the trunk), a pink blush at the foot;
    const fib = combed(TSL, p, vec3(0, 1, 0), { freq: 70, stretch: 16 }).toVar();
    const trunk = mix(IV.blush, mix(IV.trunkLo, IV.trunkHi, fib), smoothstep(0.0, IV.blushH, p.y)).toVar();
    const col = mix(trunk, mix(IV.blue, IV.ivory, smoothstep(0.35, 1.0, u)), smoothstep(0.1, 0.34, u)).toVar();
    m.colorNode = unclay(col);
    const toward = pow(clamp(dot(normalize(positionWorld.sub(cameraPosition)), SUNU), 0, 1), 3);
    m.emissiveNode = col.mul(vec3(1.0, 0.9, 0.7)).mul(smoothstep(0.25, 1.0, u).mul(IV.glow.mul(0.3).add(toward.mul(0.9)))).mul(glowOn);
    return m;
  })() : null;
  const ivCanopy = IVORY || PLAY ? (() => {
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.82, metalness: 0 }); if (PLAY) m.positionNode = deformPos(); const p = positionWorld, ao = attribute('ao', 'float');
    // bumps on bumps (soft lobes, two octaves) and the fine sugar grain (one octave of small beads), both in the shader: the mesh carries only the big pillows
    const lob = cauliflowerLobes(TSL, p.mul(IV.lobeF), { octaves: 2, soft: true }).toVar(), grain = cauliflowerLobes(TSL, p.mul(IV.grainF), { octaves: 1, beadR: 0.62, soft: true }).toVar();
    m.normalNode = bumpNormal(lob.mul(IV.lobeD).add(grain.mul(0.0022).mul(IV.grain)));
    const Ng = normalize(TSL.normalWorldGeometry), under = float(1).sub(smoothstep(-0.65, 0.15, Ng.y)).toVar();
    // the underside: celadon in its shade, with the veins running out under it (fibres combed outward from the cluster's middle), glowing when the light is behind
    const out = normalize(vec3(p.x.sub(CENTRE.x), 0.6, p.z.sub(CENTRE.z))), vein = combed(TSL, p, out, { freq: 34, stretch: 12 });
    const col = mix(IV.ivory, IV.shadeC, under.mul(0.55)).mul(mix(float(1).sub(IV.aoK), float(1), ao)).mul(mix(float(0.9), float(1.03), grain)).toVar();
    const colV = mix(col, IV.blue, under.mul(smoothstep(0.5, 0.8, vein)).mul(IV.veins)).toVar();
    m.colorNode = mix(colV, VIEW.clayC.mul(mix(float(1).sub(IV.aoK), float(1), ao)), VIEW.clay);
    const V = normalize(cameraPosition.sub(positionWorld)), fres = float(1).sub(clamp(TSL.abs(dot(Ng, V)), 0, 1)), toward = pow(clamp(dot(V.negate(), SUNU), 0, 1), 2);
    m.emissiveNode = colV.mul(vec3(1.0, 0.88, 0.7)).mul(toward.mul(fres.mul(0.8).add(under.mul(0.35))).mul(IV.glow).add(IV.glow.mul(0.06))).mul(glowOn);
    return m;
  })() : null;

  // ---- the look's colour roles (a palette by role recolours it: C14, the same roles the valley's palette and the Library's palettes speak)
  const ROLES = { trunk: [LOOK.sageLo, LOOK.sageHi], limb: [LOOK.coral, LOOK.coralHi], tip: [LOOK.tip], ivory: [IV.ivory], shade: [IV.shadeC], vein: [IV.blue], bark: [IV.trunkLo, IV.trunkHi], blush: [IV.blush] };
  const setRoles = (by = {}) => { for (const [r, hex] of Object.entries(by)) for (const U of ROLES[r] ?? []) U.value.set(hex); };

  return { BREAKUP, SUN, SUNV, SUNU, CENTRE, VIEW, SKY, sky, LOOK, IV, SWAY, SWAYK, swayPos, swayAt, DEF, deformPos, playPos, bodyMat, cardMat, laceMat, ivBody, ivCanopy, atlasFor, atlasOf, releaseAtlas, isCard, ATLASES, ATLAS, atlasTex, bumpNormal, unclay, glowOn, ROLES, setRoles };
}

/** a bundle mesh (field-ops' arrays: pos, nrm, u, v, idx; shade, xs, tag when present) as a BufferGeometry with the attributes the coral look reads (uw, vd, ao, xw, tg) */
export function coralGeometry(THREE, M, withAo = true) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(M.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(M.nrm, 3)); g.setAttribute('uw', new THREE.BufferAttribute(M.u, 1)); g.setAttribute('vd', new THREE.BufferAttribute(M.v, 1));
  if (withAo) g.setAttribute('ao', new THREE.BufferAttribute(M.shade ?? new Float32Array(M.u.length).fill(1), 1)); g.setAttribute('xw', new THREE.BufferAttribute(M.xs ?? new Float32Array(M.u.length), 1)); if (M.tag) g.setAttribute('tg', new THREE.BufferAttribute(M.tag, 1));
  g.setIndex(new THREE.BufferAttribute(M.idx, 1)); g.computeBoundingSphere(); return g;
}
/** the coral sway on the CPU (checks only: a light riding a tip is compared with where the vertex shader puts that tip); p [x, y, z], v the share along the strand, t s, sway m, swayK */
export function coralSwayCPU(p, v, t, sway, swayK = 0) {
  const f = Math.pow(Math.min(Math.max(v, 0), 1), 1.7), ph = p[0] * 1.3 + p[2] * 0.9 + p[1] * 0.6 - v * swayK, S = Math.sin, C = Math.cos, k = sway * f;
  return [p[0] + k * (S(t * 0.53 + ph) + S(t * 0.23 + ph * 0.7 + 2.1) * 0.6), p[1] + k * S(t * 0.37 + ph * 1.2 + 0.9) * 0.3, p[2] + k * (C(t * 0.47 + ph * 0.8) + C(t * 0.19 + ph + 4.0) * 0.6)];
}
