// still.js — the still-view path. When the camera stops, the same SVGF passes switch to:
//  - history = the plain running mean of every frame since the stop (up to `stillHistory` frames, float32), instead
//    of the filtered feedback the moving path uses (that would blur the mean more every frame);
//  - variance of the mean (variance / samples), so the luminance edge-stop tightens as samples add up and the
//    filter fades out by itself: the image converges to the plain accumulation, i.e. the reference;
//  - a heavier filter (5x5 kernel, more a-trous passes) for the first seconds;
//  - optionally, once `learnedAfter` ms have passed, one run of the learned denoiser (oidn-bridge.js) on the
//    accumulated image with albedo and normal; its result is shown until the camera moves again.

export const STILL_KNOBS = {
	stillIterations: { type: 'int', default: 5, min: 2, max: 8, desc: 'A-trous passes once the camera has stopped.' },
	stillKernel: { type: 'int', default: 5, min: 3, max: 5, step: 2, desc: 'Taps per pass side once still (5 = smoother).' },
	stillHistory: { type: 'int', default: 2048, min: 64, max: 2048, desc: 'Most frames averaged while still; the image converges towards a reference.' },
	stillVarianceCarry: { type: 'float', default: 1, min: 0, max: 1, desc: 'Once still, how much each pass trusts its own reduced noise estimate: lower smooths blotches more, 1 = plain SVGF.' },
	stillResponsiveness: { type: 'float', default: 0, min: 0, max: 12, desc: 'Once still, how hard a lighting change drops history; 0 converges cleanest (call still(false) when things move).' },
	learned: { type: 'bool', default: false, desc: 'Run the learned denoiser (Open Image Denoise) once on the still view, if its weights are available.' },
	learnedAfter: { type: 'float', default: 1500, min: 200, max: 10000, desc: 'Milliseconds of stillness before the learned denoiser runs.' },
};

export function createStill( { svgf, knobs, bridge = null, now = () => performance.now() } ) {

	let on = false, since = 0, learnedTex = null, learnedPending = false, learnedMs = null, token = 0;

	function enter() {
		on = true; since = now(); learnedTex = null; learnedPending = false; token ++;
		svgf.setStill( true, { history: knobs.stillHistory, iterations: knobs.stillIterations, ksize: knobs.stillKernel === 3 ? 3 : 5, varCarry: knobs.stillVarianceCarry, responsiveness: knobs.stillResponsiveness } );
	}
	function leave() {
		on = false; learnedTex = null; learnedPending = false; token ++;
		svgf.setStill( false );
	}

	// called once per frame after svgf.denoise(); returns the texture to show
	function after( inputs, svgfOut ) {
		if ( ! on ) return svgfOut;
		if ( learnedTex ) return learnedTex;
		if ( knobs.learned && bridge && bridge.available && ! learnedPending && now() - since >= knobs.learnedAfter ) {
			learnedPending = true;
			const my = token, t0 = now();
			bridge.run( { inputs, svgf } ).then( tex => {
				if ( my !== token ) return; // moved meanwhile
				learnedMs = now() - t0; learnedTex = tex;
			} ).catch( e => { console.warn( 'learned denoiser failed:', e?.message || e ); } );
		}
		return svgfOut;
	}

	return {
		set( value ) { if ( value && ! on ) enter(); else if ( ! value && on ) leave(); else if ( on ) svgf.setStill( true, { history: knobs.stillHistory, iterations: knobs.stillIterations, ksize: knobs.stillKernel === 3 ? 3 : 5, varCarry: knobs.stillVarianceCarry, responsiveness: knobs.stillResponsiveness } ); },
		after,
		get on() { return on; }, get elapsed() { return on ? now() - since : 0; },
		get learnedMs() { return learnedMs; }, get learnedShown() { return !! learnedTex; },
	};

}
