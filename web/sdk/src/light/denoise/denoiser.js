// denoiser.js — one denoiser for anything noisy (path tracing, ray-traced GI, AO, volumetrics) in three r186 WebGPU.
//
//   const den = await createDenoiser( { THREE, TSL, renderer, width, height } );
//   const tex = den.denoise( { radiance, depth, normal, albedo, motion } ); // every frame, returns a texture
//   den.still( true );   // camera stopped: converge towards a reference (heavier filter, plain mean, optional OIDN)
//   den.set( { iterations: 5 } ); den.knobs → { name: { type, default, min, max, desc } }
//   await den.measure( 60 ) → ms per pass (wall clock);  den.dispose();
//   den.node( { radiance, depth, normal, albedo, motion } ) → a TSL node for a RenderPipeline (inputs are texture nodes)
//
// Input conventions (all textures the host already has; float or half). Standard names: radiance = Cd, depth = depth,
// normal = N, albedo = albedo (new), motion = v (screen-space). Full list in ATTRIBUTES.md.
//   radiance  rgb, linear, one or more samples per pixel, noisy.
//   depth     linear view depth (metres along the view axis) in .x, or in .w with { depthChannel: 'w' };
//             depth >= skyDepth (default 9000) or <= 0 is background and passes through unfiltered.
//   normal    world-space normal in .xyz, -1..1 (or 0..1 with { normalEncoding: 'unit' }).
//   albedo    rgb surface colour of the first hit (use 1 for media/AO with no albedo).
//   motion    .xy = current uv - previous uv, uv measured from the top-left in 0..1 (WebGPU texture space).
//             From three's `velocity` node (NDC delta): motion = velocity.xy * vec2( 0.5, -0.5 ).

import { createSVGF, SVGF_KNOBS } from './svgf.js';
import { createStill, STILL_KNOBS } from './still.js';
import { createOidnBridge } from './oidn-bridge.js';

export const DENOISER_KNOBS = { ...SVGF_KNOBS, ...STILL_KNOBS };

export async function createDenoiser( { THREE, TSL, renderer, width, height, depthChannel = 'x', normalEncoding = 'signed',
	skyDepth = 9000, oidnWeightsUrl = null, oidnModuleUrl } = {} ) {

	const svgf = createSVGF( { THREE, TSL, renderer, width, height, depthChannel, normalEncoding, skyDepth } );
	const knobs = {};
	for ( const k in DENOISER_KNOBS ) knobs[ k ] = DENOISER_KNOBS[ k ].default;
	const bridge = await createOidnBridge( { THREE, TSL, renderer, width, height, weightsUrl: oidnWeightsUrl, moduleUrl: oidnModuleUrl } );
	const still = createStill( { svgf, knobs, bridge } );
	let last = null, lastOut = null;

	function denoise( inputs ) {
		last = inputs;
		const t = svgf.denoise( inputs );
		lastOut = still.after( inputs, t );
		return lastOut;
	}

	function set( k = {} ) {
		Object.assign( knobs, k );
		svgf.set( knobs );
		if ( still.on ) still.set( true );
		return { ...knobs };
	}

	// wall-clock timing with the queue drained: n back-to-back runs per variant, variants interleaved, median of rounds
	async function measure( n = 60, rounds = 5 ) {
		if ( ! last ) throw new Error( 'measure() needs one denoise() call first' );
		const queue = renderer.backend.device.queue;
		const iters = svgf.isStill ? knobs.stillIterations : knobs.iterations;
		const variants = { pack: 1, gradient: 2, temporal: 3, all: 3 + iters };
		for ( let i = 1; i <= iters; i ++ ) variants[ 'atrous' + i ] = 3 + i;
		const times = {};
		for ( const k in variants ) times[ k ] = [];
		const keep = svgf.stages;
		for ( let r = 0; r < rounds; r ++ ) for ( const [ k, s ] of Object.entries( variants ) ) {
			svgf.stages = s;
			for ( let w = 0; w < 3; w ++ ) svgf.denoise( last );
			await queue.onSubmittedWorkDone();
			const t0 = performance.now();
			for ( let i = 0; i < n; i ++ ) svgf.denoise( last );
			await queue.onSubmittedWorkDone();
			times[ k ].push( ( performance.now() - t0 ) / n );
		}
		svgf.stages = keep;
		const med = a => a.slice().sort( ( x, y ) => x - y )[ a.length >> 1 ];
		const m = {};
		for ( const k in times ) m[ k ] = med( times[ k ] );
		const r3 = x => Math.round( x * 1000 ) / 1000;
		const perPass = [];
		for ( let i = 1; i <= iters; i ++ ) perPass.push( r3( m[ 'atrous' + i ] - ( i === 1 ? m.temporal : m[ 'atrous' + ( i - 1 ) ] ) ) );
		return { width, height, mode: svgf.isStill ? 'still' : 'moving', iterations: iters, total: r3( m.all ), pack: r3( m.pack ), gradient: r3( m.gradient - m.pack ),
			temporal: r3( m.temporal - m.gradient ), atrous: r3( m.all - m.temporal ), perPass, note: 'pack includes the fixed cost of a submit' };
	}

	// a node for three's RenderPipeline: renders the passes in updateBefore, outputs the denoised texture
	class DenoiseNode extends THREE.TempNode {
		static get type() { return 'DenoiseNode'; }
		constructor( inputs ) {
			super( 'vec4' );
			this.inputs = inputs;
			this.updateBeforeType = THREE.NodeUpdateType.FRAME;
			this._out = TSL.texture( svgf.output );
		}
		updateBefore( frame ) {
			const state = THREE.RendererUtils.resetRendererState( frame.renderer );
			const tex = {};
			for ( const k in this.inputs ) tex[ k ] = this.inputs[ k ].value;
			this._out.value = denoise( tex );
			THREE.RendererUtils.restoreRendererState( frame.renderer, state );
		}
		setup() {
			// touch the inputs so the passes that produce them update before this node
			const i = this.inputs;
			return this._out.add( i.radiance.mul( 0 ) );
		}
	}

	return {
		denoise, set, measure,
		still( on ) { still.set( !! on ); },
		get isStill() { return still.on; },
		node( inputs ) { return TSL.nodeObject( new DenoiseNode( inputs ) ); },
		knobs: DENOISER_KNOBS, values: knobs,
		get output() { return lastOut || svgf.output; },
		get age() { return svgf.age; }, // per-pixel history length (Houdini `age`, frames), read-only
		get learned() { return { available: bridge.available, reason: bridge.reason, ms: bridge.lastMs, shown: still.learnedShown }; },
		svgf, stillState: still,
		dispose() { svgf.dispose(); bridge.dispose(); },
	};

}
