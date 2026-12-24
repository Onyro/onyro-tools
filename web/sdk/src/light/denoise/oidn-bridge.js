// oidn-bridge.js — the learned option: Open Image Denoise in the browser through oidn-web (MIT,
// https://github.com/pissang/oidn-web), run once on the still view with albedo and normal auxiliaries.
// The OIDN weights (.tza, Apache-2.0, https://github.com/RenderKit/oidn-weights) are NOT bundled: the host passes
// `weightsUrl` to a copy it serves itself (e.g. rt_hdr_alb_nrm.tza; the _small variant is faster). Without it the
// bridge reports `available = false` and the still path stays non-learned.
//
// Data path: a pack pass writes colour (accumulated lighting x albedo), albedo and normal into float targets, they are
// read back as Float32Array RGBA, oidn-web denoises them (HDR + aux) on its own WebGPU device, and the result is
// uploaded as a float DataTexture. A GPUBuffer path (shared device, no read-back) is possible with oidn-web but needs
// the renderer's device created with 'shader-f16'; left as a follow-up.

export async function createOidnBridge( { THREE, TSL, renderer, width, height, weightsUrl = null,
	moduleUrl = 'https://cdn.jsdelivr.net/npm/oidn-web/+esm', small = false } = {} ) {

	const bridge = { available: false, reason: '', lastMs: null, run: async () => null, dispose() {} };
	if ( ! weightsUrl ) { bridge.reason = 'no weightsUrl given (weights are not bundled)'; return bridge; }

	let unet;
	try {
		const mod = await import( /* @vite-ignore */ moduleUrl );
		unet = await mod.initUNetFromURL( weightsUrl, undefined, { hdr: true, aux: true } );
	} catch ( e ) { bridge.reason = 'oidn-web failed to load: ' + ( e?.message || e ); return bridge; }

	const { Fn, texture, screenCoordinate, ivec2, vec4, vec3, max, mrt, mat4, normalize } = TSL;
	const rt = new THREE.RenderTarget( width, height, { type: THREE.FloatType, count: 3, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter } );
	[ 'output', 'albedo', 'normal' ].forEach( ( n, i ) => rt.textures[ i ].name = n );
	const tHist = texture( rt.textures[ 0 ] ), tAlb = texture( rt.textures[ 0 ] ), tNrm = texture( rt.textures[ 0 ] ), tRad = texture( rt.textures[ 0 ] ), tDep = texture( rt.textures[ 0 ] );
	let depthChannel = 'x', skyDepth = 9000;
	const m = new THREE.NodeMaterial();
	const packed = Fn( () => {
		const p = ivec2( screenCoordinate.xy );
		const a = tAlb.load( p ).rgb, z = tDep.load( p )[ depthChannel ];
		const sky = z.greaterThanEqual( skyDepth ).or( z.lessThanEqual( 0 ) );
		const col = TSL.select( sky, tRad.load( p ).rgb, tHist.load( p ).rgb.mul( max( a, vec3( 1e-3 ) ) ) );
		// output.rgb: Cd, still mean with albedo back in (sky: raw radiance), linear HDR; albedo.rgb: albedo (new), 0..1; normal.xyz: N, world normal, -1..1;
		return mat4( vec4( col, 1 ), vec4( a, 1 ), vec4( normalize( tNrm.load( p ).xyz ), 1 ), vec4( 0 ) );
	} )().toVar( 'oidnPack' );
	m.mrtNode = mrt( { output: packed.element( 0 ), albedo: packed.element( 1 ), normal: packed.element( 2 ) } );
	m.colorNode = vec4( 0 );
	const quad = new THREE.QuadMesh( m );
	const outTex = new THREE.DataTexture( new Float32Array( width * height * 4 ), width, height, THREE.RGBAFormat, THREE.FloatType );
	outTex.flipY = false;

	async function read( i ) {
		const raw = await renderer.readRenderTargetPixelsAsync( rt, 0, 0, width, height, i );
		const stride = Math.ceil( width * 16 / 256 ) * 256 / 4; // rows are padded to 256 bytes
		const data = new Float32Array( width * height * 4 );
		for ( let y = 0; y < height; y ++ ) data.set( raw.subarray( y * stride, y * stride + width * 4 ), y * width * 4 );
		return { data, width, height };
	}

	bridge.available = true;
	bridge.run = async ( { svgf, inputs } ) => {
		const t0 = performance.now();
		tHist.value = svgf.lastHistory; tAlb.value = inputs.albedo; tNrm.value = inputs.normal; tRad.value = inputs.radiance; tDep.value = inputs.depth;
		depthChannel = svgf.depthChannel;
		const prev = renderer.getRenderTarget();
		renderer.setRenderTarget( rt ); quad.render( renderer ); renderer.setRenderTarget( prev );
		const [ color, albedo, normal ] = await Promise.all( [ read( 0 ), read( 1 ), read( 2 ) ] );
		const result = await new Promise( ( resolve, reject ) => unet.tileExecute( { color, albedo, normal, done: resolve, error: reject } ) );
		const d = result?.data || result;
		outTex.image.data.set( d instanceof Float32Array ? d : Float32Array.from( d ) );
		outTex.needsUpdate = true;
		bridge.lastMs = performance.now() - t0;
		return outTex;
	};
	bridge.dispose = () => { rt.dispose(); m.dispose(); outTex.dispose(); unet?.dispose?.(); };
	return bridge;

}
