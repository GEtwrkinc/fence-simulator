import * as THREE from 'three';

/** How the picture is finished: soft shadow edges, dark corners and the colour grade. All of it rides along in the normal draw, with no extra pass over the screen, so a phone can take it. */
function patch(chunk: keyof typeof THREE.ShaderChunk, from: string, to: string) { const s = THREE.ShaderChunk[chunk]; if (!s.includes(from)) { console.warn(`look: ${chunk} changed, left alone`); return; } THREE.ShaderChunk[chunk] = s.replace(from, () => to); }

// Shadows are only drawn around the player. They fade out at the edge of that patch in place of stopping on a line.
patch('shadowmap_pars_fragment', 'return mix( 1.0, shadow, shadowIntensity );', `vec2 inFrom = min( shadowCoord.xy, 1.0 - shadowCoord.xy );
			shadow = mix( 1.0, shadow, smoothstep( 0.0, 0.1, min( inFrom.x, inFrom.y ) ) );
			return mix( 1.0, shadow, shadowIntensity );`);

// Walls, posts and tires get darker where they meet the ground, and so do undersides, because less sky reaches them.
THREE.ShaderChunk.aomap_fragment += `
#ifdef STANDARD
	{
		vec3 skyward = viewMatrix[ 1 ].xyz; float facing = dot( geometryNormal, skyward ), high = max( 0.0, cameraPosition.y - dot( skyward, vViewPosition ) );
		float open = 1.0 - ( 1.0 - max( 0.0, facing ) ) * 0.55 * exp( - high * 3.0 ) - max( 0.0, - facing ) * 0.35;
		reflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= open; reflectedLight.directDiffuse *= 0.5 + 0.5 * open;
	}
#endif
`;

// The colour grade: green pulled toward dry summer grass, cool lifted shadows, warm highlights. Paint marks, flags and scuffs keep their own colours.
patch('tonemapping_pars_fragment', 'vec3 CustomToneMapping( vec3 color ) { return color; }', `vec3 CustomToneMapping( vec3 color ) {
	vec3 c = sqrt( ACESFilmicToneMapping( color ) ); float leaf = max( 0.0, c.g - max( c.r, c.b ) );
	c += leaf * vec3( 0.32, -0.06, 0.1 );
	vec3 d = ( 1.0 - c ) * ( 1.0 - c ); c += d * d * vec3( 0.05, 0.055, 0.06 );
	float l = dot( c, vec3( 0.3, 0.59, 0.11 ) );
	c = mix( vec3( l ), c, 1.06 ) * mix( vec3( 0.98, 1.0, 1.03 ), vec3( 1.04, 1.01, 0.95 ), smoothstep( 0.1, 0.8, l ) );
	return c * c;
}`);

const soft = (() => { const n = 64, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d')!, im = g.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const e = (v: number) => { const t = Math.min(1, Math.min(v, n - 1 - v) / (n * 0.3)); return t * t * (3 - 2 * t); }, v = 255 * e(x) * e(y); im.data.set([v, v, v, 255], (y * n + x) * 4); }
  g.putImageData(im, 0, 0); return new THREE.CanvasTexture(c); })();
const dark = (opacity: number) => new THREE.MeshBasicMaterial({ color: '#0b0f08', alphaMap: soft, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
const GROUNDED = dark(0.5), FLAT = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), UP = 0.056;
/** The soft dark patch under something standing on the ground, w across by d deep, so it does not look like it floats. */
export function grounded(w: number, d: number, x = 0, z = 0) { const m = new THREE.Mesh(FLAT, GROUNDED); m.scale.set(w, 1, d); m.position.set(x, UP, z); return m; }
/** The same under everything that never moves, in one draw. */
export function groundedAll(spots: [x: number, z: number, w: number, d: number][]) { const im = new THREE.InstancedMesh(FLAT, GROUNDED, spots.length), m = new THREE.Matrix4(); spots.forEach(([x, z, w, d], i) => im.setMatrixAt(i, m.makeScale(w, 1, d).setPosition(x, UP, z))); im.frustumCulled = false; return im; }
