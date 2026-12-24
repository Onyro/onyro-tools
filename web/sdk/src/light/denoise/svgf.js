// svgf.js — real-time spatiotemporal denoiser for three r186 WebGPU, written in TSL. Method (no code taken from any of them): Schied et al. 2010 (edge-avoiding a-trous wavelets), Schied et al. 2018 "A-SVGF" (temporal gradients drive the history weight; here a cheaper block-mean gradient instead of re-shading with the same random numbers). Passes per frame: pack inputs -> packed G-buffer (depth, depth slope, octahedral normal, albedo luminance) + demodulated light gradient 1/16 res: how much the lighting changed per 4x4 block (moving shadows, switched lights) temporal reprojected history (bilinear, depth/normal tested), moments, variance; young pixels get a spatial 5x5 estimate instead a-trous x N, variance-guided, edge-stopping on depth, normal, luminance and albedo; the first pass is kept as next frame's colour history (SVGF feedback), the last multiplies the albedo back in. Every MRT stays within WebGPU's baseline 32 bytes per pixel.

export const SVGF_KNOBS = {
	iterations: { type: 'int', default: 4, min: 2, max: 8, desc: 'A-trous passes while moving; each doubles how far the blur reaches.' },
	kernel: { type: 'int', default: 3, min: 3, max: 5, step: 2, desc: 'Taps per pass side: 3 is cheapest, 5 is smoother.' },
	history: { type: 'int', default: 24, min: 2, max: 64, desc: 'Most frames blended into history while moving: higher is calmer but slower to react.' },
	phiDepth: { type: 'float', default: 1.0, min: 0.1, max: 8, desc: 'Depth edge tolerance, in multiples of the local depth slope.' },
	phiNormal: { type: 'float', default: 64, min: 4, max: 256, desc: 'Normal edge sharpness: higher keeps creases and blade edges crisper.' },
	phiLuminance: { type: 'float', default: 4, min: 0.5, max: 16, desc: 'Brightness edge tolerance, in noise standard deviations.' },
	phiAlbedo: { type: 'float', default: 0.12, min: 0.01, max: 1, desc: 'Albedo edge tolerance: lower stops the blur between differently coloured surfaces.' },
	depthTolerance: { type: 'float', default: 0.04, min: 0.005, max: 0.2, desc: 'How much depth may change (relative) before history counts as disoccluded.' },
	normalTolerance: { type: 'float', default: 0.85, min: 0.5, max: 0.99, desc: 'Minimum normal agreement (cosine) for history to be reused.' },
	responsiveness: { type: 'float', default: 3, min: 0, max: 12, desc: 'How hard a change in lighting (moving shadows) drops history; 0 = plain SVGF.' },
	gradientNoise: { type: 'float', default: 2, min: 0, max: 6, desc: 'Lighting changes smaller than this many noise deviations are ignored.' },
	debug: { type: 'int', default: 0, min: 0, max: 4, desc: 'View: 0 result, 1 variance, 2 history length, 3 lighting change, 4 lighting only.' },
};

const LUM = [ 0.2126, 0.7152, 0.0722 ];

import { finNode } from '../finite.js';
export function createSVGF( { THREE, TSL, renderer, width, height, depthChannel = 'x', normalEncoding = 'signed', skyDepth = 9000 } ) {

	const { Fn, texture, uniform, float, ivec2, vec2, vec3, vec4, mat4, screenCoordinate, max, min, abs, exp, pow, dot, normalize,
		sqrt, mix, clamp, select, If, Loop, int, mrt, floor, fwidth, round, saturate } = TSL;

	const K = {};
	for ( const k in SVGF_KNOBS ) K[ k ] = SVGF_KNOBS[ k ].default;

	const U = {
		res: uniform( new THREE.Vector2( width, height ) ),
		maxLen: uniform( K.history ),
		phiDepth: uniform( K.phiDepth ), phiNormal: uniform( K.phiNormal ), phiLum: uniform( K.phiLuminance ), phiAlb: uniform( K.phiAlbedo ),
		depthTol: uniform( K.depthTolerance ), normalTol: uniform( K.normalTolerance ),
		resp: uniform( K.responsiveness ), gradNoise: uniform( K.gradientNoise ), debug: uniform( 0 ),
		skyDepth: uniform( skyDepth ),
		varCarry: uniform( 1 ), // 1 = SVGF (each pass passes on its reduced variance); still mode may keep the input variance
	};
	const resI = ivec2( U.res );
	const lumW = vec3( ...LUM );

	// ---- targets ----
	const base = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false };
	const half = { ...base, type: THREE.HalfFloatType };
	const multi = ( names, types ) => {
		const rt = new THREE.RenderTarget( width, height, { ...base, type: types[ 0 ], count: names.length } );
		names.forEach( ( n, i ) => { rt.textures[ i ].name = n; rt.textures[ i ].type = types[ i ]; } );
		return rt;
	};
	const F = THREE.FloatType, Hf = THREE.HalfFloatType;
	// pack: gbuf (z, dz, normal, albedo lum) f32 + light (demodulated radiance) f16 = 24 B
	const packRT = [ multi( [ 'gbuf', 'light' ], [ F, Hf ] ), multi( [ 'gbuf', 'light' ], [ F, Hf ] ) ];
	// temporal, moving: output (light, variance) f16 + aux (length, lambda, m1, m2) f16 = 16 B; colour history is the feedback
	// temporal, still: output f16 + hist (running mean of light, m2) f32 + aux (length, lambda) f16 = 32 B; f32 because a
	//   mean over 2000 frames moves by less than a half-float step per frame
	const tMoving = [ multi( [ 'output', 'aux' ], [ Hf, Hf ] ), multi( [ 'output', 'aux' ], [ Hf, Hf ] ) ];
	const tStill = [ multi( [ 'output', 'hist', 'aux' ], [ Hf, F, Hf ] ), multi( [ 'output', 'hist', 'aux' ], [ Hf, F, Hf ] ) ];
	const named = ( rt ) => ( rt.texture.name = 'output', rt );
	const feedback = named( new THREE.RenderTarget( width, height, half ) );
	const ping = [ named( new THREE.RenderTarget( width, height, half ) ), named( new THREE.RenderTarget( width, height, half ) ) ];
	const out = named( new THREE.RenderTarget( width, height, half ) );
	const grad = named( new THREE.RenderTarget( Math.ceil( width / 4 ), Math.ceil( height / 4 ), { ...half, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter } ) );
	const allTargets = [ ...packRT, ...tMoving, ...tStill, feedback, ...ping, out, grad ];
	let cur = 0; // index written this frame; 1 - cur holds last frame

	const quad = new THREE.QuadMesh();
	quad.name = 'svgf';
	const mats = {};
	let built = false;
	// texture nodes: inputs (built on the first denoise call) and the ping-pong targets (only .value changes)
	let tRad, tAlb, tNrm, tDep, tMot;
	const T = {};

	// ---- helpers ----
	const signNZ = ( v ) => select( v.greaterThanEqual( 0 ), float( 1 ), float( - 1 ) );
	// octahedral normal packed into one float as two 12-bit integers (exact in f32, so no NaN bit patterns)
	const packNormal = ( n ) => {
		const p = n.xy.div( abs( n.x ).add( abs( n.y ) ).add( abs( n.z ) ) ).toVar();
		const w = vec2( float( 1 ).sub( abs( p.y ) ).mul( signNZ( p.x ) ), float( 1 ).sub( abs( p.x ) ).mul( signNZ( p.y ) ) );
		const e = select( n.z.lessThan( 0 ), w, p );
		const q = round( saturate( e.mul( 0.5 ).add( 0.5 ) ).mul( 4095 ) );
		return q.x.mul( 4096 ).add( q.y );
	};
	const unpackNormal = ( v ) => {
		const a = floor( v.div( 4096 ) );
		const e = vec2( a, v.sub( a.mul( 4096 ) ) ).div( 4095 ).mul( 2 ).sub( 1 ).toVar();
		const nz = float( 1 ).sub( abs( e.x ) ).sub( abs( e.y ) ).toVar();
		const t = max( nz.negate(), 0 );
		return normalize( vec3( e.x.sub( signNZ( e.x ).mul( t ) ), e.y.sub( signNZ( e.y ).mul( t ) ), nz ) );
	};
	const inBounds = ( q ) => q.x.greaterThanEqual( 0 ).and( q.y.greaterThanEqual( 0 ) ).and( q.x.lessThan( resI.x ) ).and( q.y.lessThan( resI.y ) );
	const clampPix = ( q ) => clamp( q, ivec2( 0, 0 ), resI.sub( 1 ) );
	const isSky = ( z ) => z.greaterThanEqual( U.skyDepth ).or( z.lessThanEqual( 0 ) );
	const material = ( node, isMRT ) => {
		const m = new THREE.NodeMaterial();
		if ( isMRT ) { m.mrtNode = node; m.colorNode = vec4( 0 ); } else m.fragmentNode = node;
		m.depthTest = false; m.depthWrite = false;
		return m;
	};

	// ---- pass 0: pack ----
	function packNode() {
		const r = Fn( () => {
			const p = ivec2( screenCoordinate.xy );
			const z = tDep.load( p )[ depthChannel ].toVar();
			const nr = tNrm.load( p ).xyz;
			const n = normalize( normalEncoding === 'unit' ? nr.mul( 2 ).sub( 1 ) : nr );
			const a = tAlb.load( p ).rgb.toVar();
			const light = max( tRad.load( p ).rgb, vec3( 0 ) ).div( max( a, vec3( 1e-3 ) ) );
			const dz = min( fwidth( z ), z.mul( 0.1 ) );
			// gbuf.x: depth, linear view depth, m, 0..skyDepth, written by pack, read by gradient/temporal/a-trous
			// gbuf.y: depthslope (new), screen-space depth change per pixel, m, 0..0.1·depth, written by pack, read by temporal/a-trous
			// gbuf.z: N (packed), octahedral world normal as two 12-bit ints, 0..16777215, written by pack, read by temporal/a-trous
			// gbuf.w: albedolum (new), luminance of the input albedo, 0..1, written by pack, read by a-trous
			// light.rgb: light (new), radiance / albedo (demodulated), linear HDR, >= 0, written by pack, read by gradient/temporal
			// light.a: unused, 1
			return mat4( vec4( z, dz, packNormal( n ), dot( a, lumW ) ), vec4( light, 1 ), vec4( 0 ), vec4( 0 ) );
		} )().toVar( 'pack' );
		return mrt( { gbuf: r.element( 0 ), light: r.element( 1 ) } );
	}

	// ---- pass 1: lighting change per 4x4 block (A-SVGF style, block means instead of re-shading) ----
	function gradientNode( histNode ) {
		return Fn( () => {
			const b = ivec2( screenCoordinate.xy );
			const sc = float( 0 ).toVar(), sc2 = float( 0 ).toVar(), sh = float( 0 ).toVar(), cnt = float( 0 ).toVar();
			for ( let j = 1; j < 4; j += 2 ) for ( let i = 1; i < 4; i += 2 ) { // 4 of the 16 pixels per block
				const pc = clampPix( b.mul( 4 ).add( ivec2( i, j ) ) );
				const lc = dot( T.light.load( pc ).rgb, lumW ).toVar();
				const q = ivec2( floor( vec2( pc ).add( 0.5 ).sub( tMot.load( pc ).xy.mul( U.res ) ) ) );
				const ok = select( inBounds( q ), float( 1 ), float( 0 ) );
				const lh = dot( histNode.load( clampPix( q ) ).rgb, lumW );
				sc.addAssign( lc.mul( ok ) ); sc2.addAssign( lc.mul( lc ).mul( ok ) ); sh.addAssign( lh.mul( ok ) ); cnt.addAssign( ok );
			}
			const n = max( cnt, 1 );
			const mc = sc.div( n ), mh = sh.div( n );
			const stderr = sqrt( max( sc2.div( n ).sub( mc.mul( mc ) ), 0 ).div( n ) );
			const delta = max( abs( mc.sub( mh ) ).sub( U.gradNoise.mul( stderr ) ), 0 ).div( max( max( mc, mh ), 1e-3 ) );
			// grad.x: lambda (new), lighting change of this 4x4 block, 0 none..1 drop history, written by gradient, read by temporal (linear-filtered)
			// grad.y: lumnow (new), mean light luminance of the block this frame, linear, >= 0, written by gradient, read by nothing (debug)
			// grad.z: lumhist (new), mean history luminance of the block, linear, >= 0, written by gradient, read by nothing (debug)
			// grad.w: unused, 1
			return vec4( saturate( delta.mul( U.resp ) ), mc, mh, 1 );
		} )();
	}

	// ---- pass 2: temporal accumulation (+ spatial estimate where history is young) ----
	// moving: colour history = last frame's first a-trous pass (feedback), moments in aux; still: the plain running mean
	// (hist.rgb, whose luminance is the first moment). `fromStill` = the layout last frame wrote (differs on a switch).
	function temporalNode( still, fromStill ) {
		const r = Fn( () => {
			const p = ivec2( screenCoordinate.xy ).toVar();
			const g0 = T.gbuf.load( p ).toVar();
			const z = g0.x, zGrad = g0.y;
			const n = unpackNormal( g0.z ).toVar();
			const illum = finNode( TSL, T.light.load( p ).rgb ).toVar();
			const lum = dot( illum, lumW ).toVar();
			const sky = isSky( z );

			// bilinear reprojection; each of the 4 taps must agree in depth and normal
			const pp = screenCoordinate.xy.sub( tMot.load( p ).xy.mul( U.res ) ).sub( 0.5 ).toVar();
			const b0 = floor( pp ).toVar(); const f = pp.sub( b0 ).toVar(); const bi = ivec2( b0 ).toVar();
			const sumW = float( 0 ).toVar(), col = vec3( 0 ).toVar(), mean = vec3( 0 ).toVar(), m2 = float( 0 ).toVar(), len = float( 0 ).toVar(), m1h = float( 0 ).toVar();
			for ( const [ dx, dy ] of [ [ 0, 0 ], [ 1, 0 ], [ 0, 1 ], [ 1, 1 ] ] ) {
				const q = bi.add( ivec2( dx, dy ) );
				const qc = clampPix( q );
				const g = T.prevGbuf.load( qc );
				const ok = inBounds( q ).and( abs( g.x.sub( z ) ).lessThanEqual( U.depthTol.mul( z ) ) ).and( dot( n, unpackNormal( g.z ) ).greaterThanEqual( U.normalTol ) );
				const wb = ( dx ? f.x : f.x.oneMinus() ).mul( dy ? f.y : f.y.oneMinus() );
				const w = select( ok, wb, float( 0 ) ).toVar();
				const ax = finNode( TSL, ( fromStill ? T.prevAuxS : T.prevAuxM ).load( qc ), 4 ).toVar();
				len.addAssign( ax.x.mul( w ) );
				if ( fromStill ) { const h = finNode( TSL, T.prevHist.load( qc ), 4 ).toVar(); mean.addAssign( h.rgb.mul( w ) ); m2.addAssign( h.w.mul( w ) ); }
				else m2.addAssign( ax.w.mul( w ) );
				if ( ! still || ! fromStill ) col.addAssign( finNode( TSL, T.feedback.load( qc ).rgb ).mul( w ) );
				if ( ! fromStill ) m1h.addAssign( ax.z.mul( w ) ); // the moving layout keeps the first moment itself
				sumW.addAssign( w );
			}
			const valid = sumW.greaterThan( 0.01 ).and( sky.not() );
			const inv = float( 1 ).div( max( sumW, 1e-4 ) );
			const lambda = saturate( T.grad.sample( screenCoordinate.xy.div( U.res ) ).x );
			const newLen = min( select( valid, len.mul( inv ), float( 0 ) ).add( 1 ), U.maxLen );
			const alpha = select( valid, mix( float( 1 ).div( newLen ), float( 1 ), lambda ), float( 1 ) ).toVar();
			const effLen = float( 1 ).div( alpha ).toVar();
			// history mean: still <- still keeps the running mean; still <- moving starts it from the feedback colour
			const hMean = ( still && ! fromStill ) ? col.mul( inv ) : mean.mul( inv );
			const outMean = mix( hMean, illum, alpha ).toVar();
			const outM2 = mix( m2.mul( inv ), lum.mul( lum ), alpha ).toVar();
			const outCol = still ? outMean : mix( col.mul( inv ), illum, alpha );
			const hM1 = fromStill ? dot( mean.mul( inv ), lumW ) : m1h.mul( inv );
			const m1 = still ? dot( outMean, lumW ) : mix( hM1, lum, alpha ).toVar();
			const vT = max( outM2.sub( m1.mul( m1 ) ), 0 );
			// still: variance of the mean, so the filter fades as samples add up
			const cv = vec4( outCol, still ? vT.div( effLen ) : vT ).toVar();
			If( effLen.lessThan( 4 ).and( sky.not() ), () => {
				// young history: light and variance from a 5x5 bilateral neighbourhood of this frame's input
				const sI = vec3( 0 ).toVar(), s1 = float( 0 ).toVar(), s2 = float( 0 ).toVar(), sw = float( 0 ).toVar();
				// 3x3 taps at a 2 px stride (covers 5x5 for a third of the fetches: this branch runs wherever lighting changed)
				for ( let j = - 2; j <= 2; j += 2 ) for ( let i = - 2; i <= 2; i += 2 ) {
					const q = clampPix( p.add( ivec2( i, j ) ) );
					const g = T.gbuf.load( q );
					const iq = T.light.load( q ).rgb.toVar();
					const lq = dot( iq, lumW );
					const ez = abs( g.x.sub( z ) ).div( U.phiDepth.mul( zGrad ).mul( Math.max( Math.abs( i ), Math.abs( j ) ) ).add( z.mul( 2e-3 ) ).add( 1e-4 ) );
					const w = exp( ez.negate() ).mul( pow( max( dot( n, unpackNormal( g.z ) ), 1e-4 ), U.phiNormal ) ).toVar();
					sI.addAssign( iq.mul( w ) ); s1.addAssign( lq.mul( w ) ); s2.addAssign( lq.mul( lq ).mul( w ) ); sw.addAssign( w );
				}
				const iw = float( 1 ).div( max( sw, 1e-4 ) );
				const v = max( s2.mul( iw ).sub( s1.mul( iw ).pow( 2 ) ), 0 ).mul( float( 4 ).div( effLen ) );
				cv.assign( vec4( sI.mul( iw ), still ? v.div( max( sw, 1 ) ) : v ) );
			} );
			// output.rgb: light (new), temporally blended demodulated radiance, linear HDR, written by temporal, read by a-trous pass 1
			// output.a: variance (new), luminance variance (still: variance of the mean), >= 0, written by temporal, read by a-trous pass 1
			// hist.rgb (still only, f32): mean (new), running mean of light since the camera stopped, linear HDR, written/read by temporal, read by gradient and lastHistory
			// hist.a (still only, f32): m2 (new), running mean of luminance², >= 0, written/read by temporal
			// aux.x: age, history length at this pixel, frames, 1..history (still: ..2048), written/read by temporal, read by debug view 2 and den.age
			// aux.y: lambda (new), lighting change used this frame, 0..1, written by temporal, read by debug view 3
			// aux.z: m1 (new), first luminance moment, linear, >= 0, written/read by temporal (moving layout)
			// aux.w: m2 (new), second luminance moment, >= 0, written/read by temporal (moving layout)
			return mat4( select( sky, vec4( illum, 0 ), cv ), vec4( outMean, outM2 ), vec4( effLen, lambda, m1, outM2 ), vec4( 0 ) );
		} )().toVar( 'temporal' );
		return still ? mrt( { output: r.element( 0 ), hist: r.element( 1 ), aux: r.element( 2 ) } ) : mrt( { output: r.element( 0 ), aux: r.element( 2 ) } );
	}

	// ---- pass 3: edge-avoiding a-trous (variance-guided) ----
	function atrousNode( srcTex, step, ksize, final, debug ) {
		const hk = ksize === 5 ? [ 1 / 16, 1 / 4, 3 / 8, 1 / 4, 1 / 16 ] : [ 1 / 4, 1 / 2, 1 / 4 ];
		const r = ( ksize - 1 ) / 2;
		const src = texture( srcTex );
		const node = Fn( () => {
			const p = ivec2( screenCoordinate.xy ).toVar();
			const c = src.load( p ).toVar();
			const g = T.gbuf.load( p ).toVar();
			const z = g.x, zGrad = g.y, aL = g.w;
			const n = unpackNormal( g.z ).toVar();
			const lc = dot( c.rgb, lumW ).toVar();
			const sky = isSky( z );
			// variance prefilter first: 3x3 Gaussian over the inner taps (at this pass's spacing; SVGF uses 1 px)
			const gk = [ 0.25, 0.5, 0.25 ];
			const tapAt = ( i, j ) => { const q = p.add( ivec2( i * step, j * step ) ); return { q, qc: clampPix( q ) }; };
			// 3x3: every tap is loaded once up front and reused (measured fastest: 0.39 ms vs 0.50 looped)
			const taps3 = [];
			if ( ksize === 3 ) for ( let j = - 1; j <= 1; j ++ ) for ( let i = - 1; i <= 1; i ++ ) if ( i || j ) { const t = tapAt( i, j ); taps3.push( { i, j, q: t.q, c: src.load( t.qc ).toVar(), g: T.gbuf.load( t.qc ).toVar() } ); }
			let vb = c.w.mul( 0.25 );
			for ( let j = - 1; j <= 1; j ++ ) for ( let i = - 1; i <= 1; i ++ ) if ( i || j ) {
				const v = ksize === 3 ? taps3.find( t => t.i === i && t.j === j ).c.w : src.load( tapAt( i, j ).qc ).w;
				vb = vb.add( v.mul( gk[ i + 1 ] * gk[ j + 1 ] ) );
			}
			const lumScale = float( 1 ).div( U.phiLum.mul( sqrt( max( vb, 0 ) ) ).add( 1e-5 ) ).toVar();
			const zScale = float( 1 ).div( U.phiDepth.mul( zGrad ).mul( step ).add( z.mul( 1e-3 ) ).add( 1e-4 ) ).toVar();
			const aScale = float( 1 ).div( U.phiAlb );
			const h0 = hk[ r ] * hk[ r ];
			const sumC = c.rgb.mul( h0 ).toVar(), sumV = c.w.mul( h0 * h0 ).toVar(), sumW = float( h0 ).toVar();
			if ( ksize === 3 ) {
				for ( const t of taps3 ) {
					const e = abs( t.g.x.sub( z ) ).mul( zScale ).add( abs( dot( t.c.rgb, lumW ).sub( lc ) ).mul( lumScale ) ).add( abs( t.g.w.sub( aL ) ).mul( aScale ) );
					const wn = pow( max( dot( n, unpackNormal( t.g.z ) ), 1e-4 ), U.phiNormal );
					const w = exp( e.negate() ).mul( wn ).mul( hk[ t.i + 1 ] * hk[ t.j + 1 ] ).mul( select( inBounds( t.q ), float( 1 ), float( 0 ) ) ).toVar();
					sumC.addAssign( t.c.rgb.mul( w ) ); sumV.addAssign( t.c.w.mul( w ).mul( w ) ); sumW.addAssign( w );
				}
			} else {
			// 5x5: taps in a runtime Loop:
			const hw = ( k ) => ksize === 5 ? select( abs( k ).equal( 0 ), float( 3 / 8 ), select( abs( k ).equal( 1 ), float( 1 / 4 ), float( 1 / 16 ) ) )
				: select( k.equal( 0 ), float( 1 / 2 ), float( 1 / 4 ) );
			Loop( { start: int( - r ), end: int( r ), condition: '<=', name: 'ty' }, { start: int( - r ), end: int( r ), condition: '<=', name: 'tx' }, ( { ty, tx } ) => {
				If( tx.equal( 0 ).and( ty.equal( 0 ) ).not(), () => {
					const q = p.add( ivec2( tx, ty ).mul( step ) );
					const qc = clampPix( q );
					const tc = src.load( qc ).toVar(), tg = T.gbuf.load( qc ).toVar();
					const dist = float( max( abs( tx ), abs( ty ) ) );
					const e = abs( tg.x.sub( z ) ).mul( zScale ).div( dist )
						.add( abs( dot( tc.rgb, lumW ).sub( lc ) ).mul( lumScale ) )
						.add( abs( tg.w.sub( aL ) ).mul( aScale ) );
					const wn = pow( max( dot( n, unpackNormal( tg.z ) ), 1e-4 ), U.phiNormal );
					const w = exp( e.negate() ).mul( wn ).mul( hw( tx ).mul( hw( ty ) ) ).mul( select( inBounds( q ), float( 1 ), float( 0 ) ) ).toVar();
					sumC.addAssign( tc.rgb.mul( w ) ); sumV.addAssign( tc.w.mul( w ).mul( w ) ); sumW.addAssign( w );
				} );
			} );
			}
			// each pass hands on the variance it reduced (SVGF); with varCarry < 1 the wide later passes keep filtering the
			// low-frequency blotches the narrow passes leave behind
			// filtered.rgb: light (new), filtered demodulated radiance, linear HDR, written by a-trous i, read by a-trous i+1 (pass 1 also as next frame's feedback)
			// filtered.a: variance (new), reduced luminance variance, >= 0, written by a-trous i, read by a-trous i+1
			const filtered = vec4( sumC.div( sumW ), mix( c.w, sumV.div( sumW.mul( sumW ) ), U.varCarry ) ).toVar();
			if ( ! final ) return select( sky, c, filtered );
			// out.rgb: Cd, denoised radiance (albedo multiplied back in), linear HDR, written by the last a-trous pass, read by the host
			// out.a: Alpha, 1
			const result = select( sky, vec4( tRad.load( p ).rgb, 1 ), vec4( filtered.rgb.mul( max( tAlb.load( p ).rgb, vec3( 1e-3 ) ) ), 1 ) ).toVar();
			if ( ! debug ) return result;
			const ax = T.aux.load( p );
			const heat = ( x ) => vec3( saturate( x.mul( 3 ) ), saturate( x.mul( 3 ).sub( 1 ) ), saturate( x.mul( 3 ).sub( 2 ) ) );
			return select( U.debug.equal( 1 ), vec4( heat( sqrt( max( c.w, 0 ) ).mul( 2 ) ), 1 ),
				select( U.debug.equal( 2 ), vec4( heat( ax.x.div( U.maxLen ) ), 1 ),
					select( U.debug.equal( 3 ), vec4( heat( ax.y ), 1 ),
						select( U.debug.equal( 4 ), vec4( filtered.rgb, 1 ), result ) ) ) );
		} )();
		return { node, src };
	}

	function build( inp ) {
		tRad = texture( inp.radiance ); tAlb = texture( inp.albedo ); tNrm = texture( inp.normal ); tDep = texture( inp.depth ); tMot = texture( inp.motion );
		T.gbuf = texture( packRT[ 0 ].textures[ 0 ] ); T.light = texture( packRT[ 0 ].textures[ 1 ] ); T.prevGbuf = texture( packRT[ 1 ].textures[ 0 ] );
		T.prevHist = texture( tStill[ 1 ].textures[ 1 ] ); T.prevAuxS = texture( tStill[ 1 ].textures[ 2 ] ); T.prevAuxM = texture( tMoving[ 1 ].textures[ 1 ] );
		T.aux = texture( tMoving[ 0 ].textures[ 1 ] );
		T.feedback = texture( feedback.texture ); T.grad = texture( grad.texture );
		T.gradHist = texture( tStill[ 1 ].textures[ 1 ] );
		mats.pack = material( packNode(), true );
		mats.gradMoving = material( gradientNode( T.feedback ) );
		mats.gradStill = material( gradientNode( T.gradHist ) );
		for ( const [ k, st, fs ] of [ [ 'tempMoving', false, false ], [ 'tempMovingFromStill', false, true ], [ 'tempStill', true, true ], [ 'tempStillFromMoving', true, false ] ] )
			mats[ k ] = material( temporalNode( st, fs ), true );
		built = true;
	}

	function atrousMaterial( i, final, ksize, debug ) {
		const key = `atrous${ i }|${ final ? 'final' : '' }|${ ksize }|${ debug ? 'debug' : '' }`;
		if ( mats[ key ] ) return mats[ key ];
		const srcTex = i === 0 ? tMoving[ 0 ].textures[ 0 ] : ( i === 1 ? feedback.texture : ping[ ( i - 1 ) % 2 ].texture );
		const a = atrousNode( srcTex, 1 << i, ksize, final, debug );
		const m = material( a.node );
		m.srcNode = a.src;
		return ( mats[ key ] = m );
	}

	function pass( mat, target ) {
		quad.material = mat;
		renderer.setRenderTarget( target );
		quad.render( renderer );
	}

	let stillOn = false, lastStill = false, stages = Infinity, resetNext = true;
	const state = { ksize: 3, iterations: K.iterations };

	function denoise( inp ) {
		if ( ! built ) build( inp );
		if ( tRad.value !== inp.radiance ) tRad.value = inp.radiance;
		if ( tAlb.value !== inp.albedo ) tAlb.value = inp.albedo;
		if ( tNrm.value !== inp.normal ) tNrm.value = inp.normal;
		if ( tDep.value !== inp.depth ) tDep.value = inp.depth;
		if ( tMot.value !== inp.motion ) tMot.value = inp.motion;
		const prevRT = renderer.getRenderTarget();
		if ( resetNext ) { // empty history: zero length everywhere
			for ( const t of [ ...tMoving, ...tStill, ...packRT ] ) { renderer.setRenderTarget( t ); renderer.clear(); }
			resetNext = false; lastStill = stillOn;
		}
		const tset = stillOn ? tStill : tMoving;
		const PW = packRT[ cur ], PP = packRT[ 1 - cur ], TW = tset[ cur ];
		T.gbuf.value = PW.textures[ 0 ]; T.light.value = PW.textures[ 1 ]; T.prevGbuf.value = PP.textures[ 0 ];
		T.prevHist.value = tStill[ 1 - cur ].textures[ 1 ]; T.prevAuxS.value = tStill[ 1 - cur ].textures[ 2 ]; T.prevAuxM.value = tMoving[ 1 - cur ].textures[ 1 ];
		T.gradHist.value = tStill[ 1 - cur ].textures[ 1 ];
		T.aux.value = TW.textures[ stillOn ? 2 : 1 ];
		const tempMat = stillOn ? ( lastStill ? mats.tempStill : mats.tempStillFromMoving ) : ( lastStill ? mats.tempMovingFromStill : mats.tempMoving );
		let n = 0;
		if ( n ++ < stages ) pass( mats.pack, PW );
		if ( n ++ < stages ) pass( lastStill ? mats.gradStill : mats.gradMoving, grad );
		if ( n ++ < stages ) pass( tempMat, TW );
		lastStill = stillOn;
		const debug = U.debug.value > 0, iters = state.iterations;
		for ( let i = 0; i < iters; i ++ ) {
			if ( n ++ >= stages ) break;
			const final = i === iters - 1;
			const m = atrousMaterial( i, final, state.ksize, debug && final );
			if ( i === 0 ) m.srcNode.value = TW.textures[ 0 ]; // the first pass reads this frame's temporal output
			pass( m, final ? out : ( i === 0 ? feedback : ping[ i % 2 ] ) );
		}
		renderer.setRenderTarget( prevRT );
		cur = 1 - cur;
		return out.texture;
	}

	function set( knobs = {} ) {
		Object.assign( K, knobs );
		U.phiDepth.value = K.phiDepth; U.phiNormal.value = K.phiNormal; U.phiLum.value = K.phiLuminance; U.phiAlb.value = K.phiAlbedo;
		U.depthTol.value = K.depthTolerance; U.normalTol.value = K.normalTolerance; U.gradNoise.value = K.gradientNoise;
		U.debug.value = K.debug;
		if ( ! stillOn ) { U.resp.value = K.responsiveness; U.maxLen.value = K.history; state.iterations = K.iterations; state.ksize = K.kernel === 5 ? 5 : 3; }
		return { ...K };
	}

	return {
		denoise, set, knobs: K, uniforms: U, targets: { packRT, tMoving, tStill, feedback, ping, out, grad },
		get output() { return out.texture; },
		get lastHistory() { return tStill[ 1 - cur ].textures[ 1 ]; }, // the running mean written by the last still denoise()
		// read-only: per-pixel age (history length in frames) in .x of the aux texture the last denoise() wrote
		get age() { return { texture: stillOn ? tStill[ 1 - cur ].textures[ 2 ] : tMoving[ 1 - cur ].textures[ 1 ], channel: 'x', unit: 'frames' }; },
		depthChannel,
		get iterations() { return state.iterations; },
		setStill( on, { history, iterations, ksize, varCarry = 1, responsiveness = 0 } = {} ) {
			stillOn = on;
			if ( on ) { U.maxLen.value = Math.min( history, 2048 ); state.iterations = iterations; state.ksize = ksize; U.varCarry.value = varCarry; U.resp.value = responsiveness; } // aux is f16: lengths stay exact to 2048
			else { U.varCarry.value = 1; set(); }
		},
		get isStill() { return stillOn; },
		set stages( s ) { stages = s; }, get stages() { return stages; },
		reset() { resetNext = true; },
		materials: mats, quad,
		dispose() { allTargets.forEach( t => t.dispose() ); Object.values( mats ).forEach( m => m.dispose() ); },
	};

}
