// water-mirror.js: reflections for water that bends and falls: screen-space reflections first, one planar mirror behind them for what the screen cannot see, the sky behind both. Why both (and the cost): - A river falling down a valley has no single plane. Screen-space reflections (SSR) march each pixel's own reflected ray through the depth buffer, so every reach of the river, at any height or tilt, mirrors its own banks. They cost no extra scene render: the water already copies the frame and depth for refraction, so SSR is ~20 depth taps per water pixel inside the water pass. - SSR cannot show what is off screen: the trees above the top edge, the bank behind the camera, the far side of a stone. For that a single planar mirror is rendered at a fraction of the screen (0.25 on desktop) with its plane fitted each frame to the water nearest the camera; where SSR misses, the water falls back to it. It costs one extra scene render at 1/16 of the pixels (measured separately, see NOTES.md). Phones skip both: sky only. - Both are blurred by roughness (mip levels of the frame and of the mirror), broken up by the ripple normal and weighted by Fresnel in the water shader. Interface ssrNode({ frame, depth, posView, dirView, steps, maxDist, lod }) -> vec4 TSL: rgb reflected colour, a confidence (0 = miss). `frame` = sharedFrame(), `depth` = sharedDepth(), both shared with refraction. The march is a runtime Loop with arithmetic masks (no break), so control flow stays uniform; every sample uses an explicit mip level. new PlanarMirror({ scale, layers }) -> { texture (THREE.Texture), node(uv, lod) -> vec4, plane, fitPlane(camera, samples), render(renderer, scene, camera, hide[]), setSize(w, h), dispose() } mirrorRules: what the planar mirror leaves out. markMirror(object, on = true): include or exclude an object (and its children) from the planar mirror. skyNode({ zenith, horizon, ground, sun, sunColor }) -> Fn(dir) -> vec3: a simple analytic sky for the fallback. Credits: method only). Code:

import { depthTexture, revNow } from '../../speed/depth-mode.js';
import { revOf } from '../../speed/depth-mode.js';
import { nearExtra } from '../../speed/level-budget.js';   /* the mirror draws every near plant of the main view once more: the frame's line bills it from the next frame; until then they stay out of it */
import * as THREE from 'three';
import {
	Fn, Loop, If, Break, vec2, vec3, vec4, float, int, texture, max, min, step, smoothstep, mix, clamp, normalize, dot, pow,
	cameraProjectionMatrix, cameraNear, cameraFar, getScreenPosition, perspectiveDepthToViewZ,
	viewportMipTexture as _viewportMip, viewportDepthTexture as _viewportDepth,
} from 'three/tsl';

// One frame copy (with mips) and one depth copy per render, shared by every water body. three dedupes a viewport copy by
// the node's own texture, and each viewportMipTexture() / viewportDepthTexture() call makes a node with its own texture,
// so every call was a full-screen copy per render (10 in the falls scene). Read them with .sample(uv): a sample shares its
// base node's texture. The water (renderOrder 10-11) reads sharedFrame/sharedDepth, copied as the first water draws, so it
// sees the whole opaque scene but not other water (the fall sheet refracts the pool's bed, not its surface). Effects drawn
// after the water (spray, mist, haze: renderOrder 25+) cut against effectDepth, a second depth copy that holds the water.
let _frame = null, _depth = null, _fxDepth = null;
export const sharedFrame = () => (_frame ??= _viewportMip());
export const sharedDepth = () => (_depth ??= _viewportDepth(undefined, null, revNow() ? depthTexture(THREE) : undefined));   /* under reversed depth the copy target must be a float texture (a 24-bit one fails every frame) */
export const effectDepth = () => (_fxDepth ??= _viewportDepth(undefined, null, depthTexture(THREE)));

/* proj, near and far default to the drawing camera's; a full-screen pass (sdk/src/light/reflect-live.js) hands its own uniforms, so the same march runs outside a material */
export const ssrNode = ({ frame, depth, posView, dirView, steps, maxDist, lod, need = float(1), minSteps = 3, proj = cameraProjectionMatrix, near = cameraNear, far = cameraFar, stepThick = false, want = 'rgb' }) => Fn(() => {
	const hit = float(0).toVar(), tLo = float(0).toVar(), tHi = float(0).toVar(), tPrev = float(0).toVar();
	// steps per pixel follow how much of the reflection can show (`need`, ~ Fresnel): steep near water, where the
	// reflection is a few percent, marches 3 steps; grazing far water marches all of them. Every sample below uses an
	// explicit mip level, so the per-pixel loop length and the early exit are legal WGSL (no implicit derivatives).
	const nPx = min(steps, max(int(minSteps), int(float(steps).mul(clamp(need, 0, 1)).ceil()))).toVar();
	const n = float(nPx);
	const sceneZ = (uv) => perspectiveDepthToViewZ(depth.sample(uv).level(0).x, near, far);
	const onScreen = (uv) => step(0, uv.x).mul(step(uv.x, 1)).mul(step(0, uv.y)).mul(step(uv.y, 1));
	const gone = float(0).toVar();   // left the screen before hitting
	Loop({ start: int(0), end: nPx, type: 'int', condition: '<' }, ({ i }) => {
		If(hit.add(gone).greaterThan(0.5), () => { Break(); });
		const f = float(i).add(1).div(n);
		const t = f.mul(f).mul(maxDist).add(0.04);   // finer steps near the water, where the banks are
		const p = posView.add(dirView.mul(t));
		const uv = getScreenPosition(p, proj);
		const inside = onScreen(uv);
		const behind = sceneZ(uv).sub(p.z);   // > 0: the ray has passed behind what the frame shows here
		const thick = stepThick ? max(max(0.3, t.mul(0.1)), t.sub(tPrev).mul(1.2)) : max(0.3, t.mul(0.1));   /* stepThick: long reaches step metres at a time; a wall thinner than a step was stepped over */
		const isHit = inside.mul(step(0, behind)).mul(step(behind, thick)).mul(hit.oneMinus()).mul(gone.oneMinus());
		tLo.assign(mix(tLo, tPrev, isHit));
		tHi.assign(mix(tHi, t, isHit));
		hit.assign(max(hit, isHit));
		gone.assign(max(gone, inside.oneMinus()));
		tPrev.assign(t);
	});
	// binary refinement between the last step in front and the first behind
	Loop(4, () => {
		const tm = tLo.add(tHi).mul(0.5);
		const p = posView.add(dirView.mul(tm));
		const isBehind = step(0, sceneZ(getScreenPosition(p, proj)).sub(p.z));
		tHi.assign(mix(tHi, tm, isBehind));
		tLo.assign(mix(tm, tLo, isBehind));
	});
	const uv = getScreenPosition(posView.add(dirView.mul(tHi)), proj).toVar();
	const edge = smoothstep(0, 0.06, uv.x).mul(smoothstep(1, 0.94, uv.x)).mul(smoothstep(0, 0.05, uv.y)).mul(smoothstep(1, 0.92, uv.y));
	const toward = smoothstep(0.55, 0.05, dirView.z);   // rays coming back at the camera find little
	const fade = smoothstep(maxDist, maxDist.mul(0.6), tHi);   /* was `far`, which shadowed the camera far the march reads */
	const conf = hit.mul(edge).mul(toward).mul(fade);
	// .rgb Cd of the reflected point, linear HDR (from the frame copy); .a confidence 0..1 (new: 0 = miss, use the fallback)
	if (want === 'uv') return vec4(uv, tHi, conf);   /* where the hit is, for the mirror-position test; the default build is unchanged */
	return vec4(frame.sample(clamp(uv, 0.001, 0.999)).level(lod).rgb, conf);
})();

export const mirrorRules = {
	water: 'always hidden: the mirror is drawn before the water and the water never mirrors itself',
	excluded: 'objects marked markMirror(obj, false) (userData.noMirror), e.g. grass blades, particles, the sky dome if drawn as a mesh',
	standIns: 'objects marked markMirror(obj, \'only\') are drawn in the mirror alone: a coarse terrain there halves the mirror pass',
	shadows: 'the mirror re-uses this frame\'s shadow maps (light.shadow.autoUpdate is held off while it renders)',
	plane: 'fitted each frame to the water nearest the camera (weighted by distance, inside the view)',
};

// on: true (default) mirrored, false left out, 'only' drawn in the mirror alone (a cheap stand-in, e.g. a coarse
// terrain): such objects stay hidden in the main view.
export function markMirror(object, on = true) {
	object.traverse(o => { o.userData.noMirror = on === false; o.userData.mirrorOnly = on === 'only'; if (on === 'only') o.visible = false; });
}

const _n = new THREE.Vector3(), _p = new THREE.Vector3(), _view = new THREE.Vector3(), _target = new THREE.Vector3();
const _look = new THREE.Vector3(), _rot = new THREE.Matrix4(), _plane = new THREE.Plane(), _clip = new THREE.Vector4();
const _q = new THREE.Vector4(), _frustum = new THREE.Frustum(), _pv = new THREE.Matrix4(), _cam = new THREE.Vector3();

export class PlanarMirror {
	constructor({ scale = 0.25 } = {}) {
		this.scale = scale;
		this.rt = new THREE.RenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: true });
		(this.rt.userData ??= {}).lensPerFrame = true;   /* the reflection is shown on the water this frame; never held by nostall's offscreen cap (holes in the reflection) */
		this.rt.texture.generateMipmaps = true;
		this.rt.texture.minFilter = THREE.LinearMipmapLinearFilter;
		this.texture = this.rt.texture;
		this.tex = texture(this.texture);
		this.camera = new THREE.PerspectiveCamera();
		this.plane = { point: new THREE.Vector3(), normal: new THREE.Vector3(0, 1, 0) };   // P (m, world) and N (unit) of the fitted water plane; written by fitPlane, read by render
		this.enabled = true;
	}
	// The reflected view lines up with the screen, mirrored left to right (as three's ReflectorNode samples it).
	node(uv, lod) { return this.tex.sample(vec2(uv.x.oneMinus(), uv.y)).level(lod); }
	setSize(w, h) { this.rt.setSize(Math.max(1, Math.round(w * this.scale)), Math.max(1, Math.round(h * this.scale))); }
	// samples: [{ x, y, z, nx, ny, nz }] on the water surface. Weighted by nearness and by being in view.
	fitPlane(camera, samples) {
		_pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); _frustum.setFromProjectionMatrix(_pv, undefined, revOf(camera));
		camera.getWorldPosition(_cam);
		let w = 0; _p.set(0, 0, 0); _n.set(0, 0, 0);
		const s = new THREE.Vector3();
		for (const q of samples) {
			s.set(q.x, q.y, q.z);
			const inView = _frustum.containsPoint(s) ? 1 : 0.02;
			const k = inView / (1 + s.distanceTo(_cam) / 12) ** 2;
			_p.addScaledVector(s, k); _n.x += q.nx * k; _n.y += q.ny * k; _n.z += q.nz * k; w += k;
		}
		if (w > 0) { this.plane.point.copy(_p.multiplyScalar(1 / w)); this.plane.normal.copy(_n.normalize()); }
		if (this.plane.normal.y < 0.97) { this.plane.normal.y = 0.97; this.plane.normal.normalize(); }   // never tilt far
		return this.plane;
	}
	render(renderer, scene, camera, hide = []) {
		if (!this.enabled) return;
		const { point, normal } = this.plane, vc = this.camera;
		camera.getWorldPosition(_cam);
		_view.subVectors(point, _cam);
		if (_view.dot(normal) > 0) return;   // under the water, looking up: nothing to mirror
		_view.reflect(normal).negate().add(point);
		_rot.extractRotation(camera.matrixWorld);
		_look.set(0, 0, -1).applyMatrix4(_rot).add(_cam);
		_target.subVectors(point, _look).reflect(normal).negate().add(point);
		vc.position.copy(_view);
		vc.up.set(0, 1, 0).applyMatrix4(_rot).reflect(normal);
		vc.lookAt(_target);
		vc.near = camera.near; vc.far = camera.far;
		vc.updateMatrixWorld();
		vc.projectionMatrix.copy(camera.projectionMatrix);
		vc.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
		// oblique near plane = the water plane, so nothing under the water shows in the mirror
		_plane.setFromNormalAndCoplanarPoint(normal, point).applyMatrix4(vc.matrixWorldInverse);
		_clip.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant);
		const e = vc.projectionMatrix.elements;
		_q.x = (Math.sign(_clip.x) + e[8]) / e[0];
		_q.y = (Math.sign(_clip.y) + e[9]) / e[5];
		_q.z = -1;
		_q.w = (1 + e[10]) / e[14];
		_clip.multiplyScalar(1 / _clip.dot(_q));
		e[2] = _clip.x; e[6] = _clip.y; e[10] = _clip.z; e[14] = _clip.w;   // WebGPU depth range 0..1
		// hide what the rules leave out; hold shadow maps
		const hidden = [];
		for (const o of hide) if (o.visible) { o.visible = false; hidden.push(o); }
		const shown = [], billed = nearExtra();
		scene.traverse(o => { if ((o.userData.noMirror || (!billed && o.userData.nearLine?.() === true)) && o.visible) hidden.push(o); if (o.userData.mirrorOnly && !o.visible) shown.push(o); });
		for (const o of hidden) o.visible = false;
		for (const o of shown) o.visible = true;
		const held = [];
		scene.traverse(o => { if (o.isLight && o.shadow && o.shadow.autoUpdate) { o.shadow.autoUpdate = false; held.push(o); } });
		// the host's MRT is put aside while the mirror draws (a page with a post pipeline writes several targets; the mirror writes one), as three's ReflectorNode does
		const prevRT = renderer.getRenderTarget(), prevClear = renderer.autoClear, prevMRT = renderer.getMRT?.() ?? null;
		renderer.setMRT?.(null); renderer.setRenderTarget(this.rt); renderer.autoClear = true;
		vc.userData.waterMirror = true;
		renderer.render(scene, vc);
		renderer.setRenderTarget(prevRT); renderer.autoClear = prevClear; renderer.setMRT?.(prevMRT);
		for (const o of held) o.shadow.autoUpdate = true;
		for (const o of hidden) o.visible = true;
		for (const o of shown) o.visible = false;
	}
	dispose() { this.rt.dispose(); }
}

/*
 * scenes) puts this node in the water's colour graph, and the renderer runs it before each render that draws the water: the water's clock steps by the frame's time (o.tick(dt)), the
 * mirror's plane is fitted to o.samples(), and the mirror redraws when the view or the plane moved, else every o.rate() frames (Athenaion water-2's lesson: one mirror per camera pose).
 * Never inside the mirror's own render. o: { mirror (a PlanarMirror or null), samples() -> rows, hide() -> objects left out, tick(dt), rate() -> int, motion() -> 0..2 }
 */
let _inMirror = false;
/* node tools (menu.mjs, the checks) load this file against three's core build, which has no Node: an empty base there, never built (a page always runs the webgpu build) */
const NodeBase = THREE.Node ?? class {};
export class WaterDriverNode extends NodeBase {
	constructor(o) { super('float'); this.o = o; this.updateBeforeType = THREE.NodeUpdateType.RENDER; this.lastFrame = -1; this.last = new Float32Array(20); this.n = 0; this.hasOutput = false; }
	setup() { return float(0); }
	updateBefore(frame) {
		const { renderer, scene, camera } = frame; if (_inMirror || !camera || camera.userData?.waterMirror) return;
		const o = this.o;
		if (frame.frameId !== this.lastFrame) { this.lastFrame = frame.frameId; o.tick?.(Math.min(0.1, frame.deltaTime ?? 1 / 60)); }
		const M = o.mirror; if (!M || !renderer || !scene) return;
		const size = renderer.getDrawingBufferSize(new THREE.Vector2()); M.setSize(size.x, size.y);
		M.fitPlane(camera, o.samples?.() ?? []);
		const e = camera.matrixWorld.elements, p = M.plane, L = this.last; let moved = !this.hasOutput;
		for (let i = 0; i < 16; i++) if (Math.abs(L[i] - e[i]) > 1e-4) { moved = true; break; }
		if (Math.abs(L[16] - p.point.y) > 1e-3 || Math.abs(L[17] - p.normal.x) > 1e-4 || Math.abs(L[18] - p.normal.z) > 1e-4) moved = true;
		if (!moved && ++this.n % Math.max(1, o.rate?.() ?? 1) !== 0) return;
		for (let i = 0; i < 16; i++) L[i] = e[i]; L[16] = p.point.y; L[17] = p.normal.x; L[18] = p.normal.z; this.n = 0;
		_inMirror = true;
		try { M.render(renderer, scene, camera, o.hide?.() ?? []); this.hasOutput = true; } finally { _inMirror = false; }
	}
}

// A simple analytic sky: the fallback reflection and, in the test page, the background. dir must be normalised.
export const skyNode = ({ zenith, horizon, ground, sun, sunColor, bright = float(1) }) => Fn(([dir]) => {
	const up = clamp(dir.y, -1, 1);
	const t = pow(clamp(up, 0, 1), 0.45);
	const base = mix(horizon, zenith, t).toVar();
	const cosS = max(dot(dir, sun), 0);
	const halo = pow(cosS, 6).mul(0.35).add(pow(cosS, 48).mul(0.9));
	const disk = smoothstep(0.99955, 0.9998, cosS).mul(40);
	const sky = base.add(sunColor.mul(halo.add(disk)).mul(smoothstep(-0.02, 0.04, up)));
	const below = mix(horizon.mul(0.8), ground, smoothstep(0, -0.25, up));
	return mix(below, sky, smoothstep(-0.03, 0.01, up)).mul(bright);
});
