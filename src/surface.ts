import * as THREE from 'three';

/** What things are made of: wood, grass, stone and so on, each with a colour picture and a bump map worked out from it. Everything is laid out in metres, so a board is a board whatever size it is cut to. */
type Ctx = CanvasRenderingContext2D;
export type Surface = 'wood' | 'boards' | 'grass' | 'gravel' | 'tar' | 'concrete' | 'siding' | 'shingle' | 'leaf';
const roll = (() => { let s = 41; return () => (s = (s * 16807) % 2147483647) / 2147483647; })(); // its own dice, so a change here never moves a tree
/** Photos from Poly Haven, free for any use, toned to suit. See src/photos/README.md. The game starts on the drawn pictures and swaps these in as they land, so a slow connection never holds it up. */
const PHOTOS = import.meta.glob('./photos/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export function photo(name: string, then: (i: HTMLImageElement) => void) { const url = PHOTOS[`./photos/${name}.webp`]; if (!url || typeof Image === 'undefined') return; const i = new Image(); i.onload = () => then(i); i.src = url; }
const phone = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;

function specks(g: Ctx, n: number, colors: string[], count: number, size: number) { for (let i = 0; i < count; i++) { g.fillStyle = colors[(roll() * colors.length) | 0]; g.globalAlpha = 0.15 + roll() * 0.5; const s = (0.5 + roll() * size) * n / 256; g.fillRect(roll() * n, roll() * n, s, s); } g.globalAlpha = 1; }
function fill(g: Ctx, n: number, c: string) { g.fillStyle = c; g.fillRect(0, 0, n, n); }
/** Grain runs up the picture. Lines start and end at the same spot so it repeats. */
function wood(g: Ctx, n: number) {
  fill(g, n, '#c49a66');
  for (let i = 0; i < 420; i++) { g.strokeStyle = roll() > 0.45 ? '#8a6034' : '#e0bd8d'; g.globalAlpha = 0.08 + roll() * 0.28; g.lineWidth = (0.3 + roll() * roll() * 3) * n / 512; const x = roll() * n, a = (roll() - 0.5) * 30; for (const o of [-n, 0, n]) { g.beginPath(); g.moveTo(x + o, 0); g.bezierCurveTo(x + o + a, n * 0.3, x + o - a, n * 0.7, x + o, n); g.stroke(); } }
  for (let i = 0; i < 4; i++) { const x = (0.1 + roll() * 0.8) * n, y = (0.1 + roll() * 0.8) * n, r = (5 + roll() * 7) * n / 512; for (let k = 5; k >= 0; k--) { g.globalAlpha = 0.3; g.fillStyle = k % 2 ? '#a87a48' : '#6b4524'; g.beginPath(); g.ellipse(x, y, r * (0.4 + k * 0.28), r * (0.6 + k * 0.55), 0, 0, 7); g.fill(); } }
  g.globalAlpha = 1;
}
/** The wood picture is eight boards side by side. Every part is cut from the middle of one of them. */
const LANES = 8;
/** All eight with the gaps showing, for the old fences that are drawn as one piece. */
function boards(g: Ctx, n: number) { const w = n / 8, src = SHEET.wood!.color; for (let i = 0; i < 8; i++) { g.drawImage(src, i * src.width / LANES, 0, src.width / LANES, src.height, i * w, 0, w, n); g.globalAlpha = 0.14; g.fillStyle = i % 3 ? '#fff' : '#000'; g.fillRect(i * w, 0, w, n); g.globalAlpha = 1; g.fillStyle = '#1d1510'; g.fillRect(i * w, 0, n / 128, n); } }
function siding(g: Ctx, n: number) { fill(g, n, '#f4f4f4'); const h = n / 8; for (let i = 0; i < 8; i++) { const q = g.createLinearGradient(0, i * h, 0, (i + 1) * h); q.addColorStop(0, '#dedede'); q.addColorStop(0.82, '#ffffff'); q.addColorStop(0.86, '#8c8c8c'); q.addColorStop(1, '#9a9a9a'); g.fillStyle = q; g.fillRect(0, i * h, n, h); } }
function shingle(g: Ctx, n: number) { fill(g, n, '#8f8f8f'); const h = n / 8, w = n / 6; for (let r = 0; r < 8; r++) for (let i = -1; i < 7; i++) { const v = 150 + ((r * 5 + ((i + 6) % 6) * 7 + (r * i * i) % 5) % 9) * 11; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect((i + (r % 2) / 2) * w + 1, r * h, w - 3, h - n / 90); g.fillStyle = '#3a3a3a'; g.fillRect(0, (r + 1) * h - n / 90, n, n / 90); } specks(g, n, ['#000', '#fff'], 5000, 1.2); }
function leaf(g: Ctx, n: number) { fill(g, n, '#9a9a9a'); for (let i = 0; i < 1900; i++) { const v = 70 + i / 1900 * 185 | 0, x = roll() * n, y = roll() * n, r = (4 + roll() * 6) * n / 256, a = roll() * 6.3; g.fillStyle = `rgb(${v},${v},${v * 0.92 | 0})`; for (const ox of [0, -n, n]) for (const oy of [0, -n, n]) { if (x + ox < -r || x + ox > n + r || y + oy < -r || y + oy > n + r) continue; g.beginPath(); g.ellipse(x + ox, y + oy, r, r * 0.5, a, 0, 7); g.fill(); } } }

/** tile: metres one picture covers, across and up. bump: how deep the relief reads. */
const SPEC: Record<Surface, { draw: (g: Ctx, n: number) => void; n: number; tile: [number, number]; bump: number }> = {
  wood: { draw: wood, n: 1024, tile: [1.2, 1.9], bump: 0.7 },
  boards: { draw: boards, n: 512, tile: [1.16, 1.9], bump: 1 },
  grass: { draw: (g, n) => { fill(g, n, '#5f8040'); specks(g, n, ['#4c6c31', '#7c9a50', '#8aa35a', '#3f5d2a'], 16000, 2); }, n: 512, tile: [3, 3], bump: 0.9 },
  gravel: { draw: (g, n) => { fill(g, n, '#9a938a'); specks(g, n, ['#7d776e', '#b8b1a5', '#6b665e', '#c9c3b8'], 7000, 4); }, n: 512, tile: [2.4, 2.4], bump: 1.2 },
  tar: { draw: (g, n) => { fill(g, n, '#4a4b4d'); specks(g, n, ['#3a3b3d', '#5f6062', '#6a6a6a'], 9000, 1.4); }, n: 512, tile: [2.5, 2.5], bump: 0.5 },
  concrete: { draw: (g, n) => { fill(g, n, '#a9a69e'); specks(g, n, ['#9c9991', '#b5b2aa', '#8f8c85'], 6000, 2); }, n: 256, tile: [1.5, 1.5], bump: 0.35 },
  siding: { draw: siding, n: 256, tile: [1.5, 1.5], bump: 1.4 }, shingle: { draw: shingle, n: 256, tile: [1.8, 1.4], bump: 1.2 }, leaf: { draw: leaf, n: 256, tile: [1, 1], bump: 1.6 },
};
interface Sheet { color: HTMLCanvasElement; rough: HTMLCanvasElement; map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture }
const SHEET: Partial<Record<Surface, Sheet>> = {}, bumpy: THREE.MeshStandardMaterial[] = [];
const canvas = (n: number) => { const c = document.createElement('canvas'); c.width = c.height = n; return c; };
/** Light is high and dark is low. That is close enough to true for grain, stones and blades of grass. */
function relief(from: HTMLCanvasElement, to: HTMLCanvasElement) {
  const n = to.width, t = canvas(n).getContext('2d', { willReadFrequently: true })!; t.drawImage(from, 0, 0, n, n); const s = t.getImageData(0, 0, n, n).data, g = to.getContext('2d')!, out = g.createImageData(n, n), h = new Float32Array(n * n);
  for (let i = 0; i < h.length; i++) h[i] = (s[i * 4] * 0.3 + s[i * 4 + 1] * 0.6 + s[i * 4 + 2] * 0.1) / 255;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const dx = (h[y * n + (x + 1) % n] - h[y * n + (x + n - 1) % n]) * 3, dy = (h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x]) * 3, k = 127 / Math.hypot(dx, dy, 1), i = (y * n + x) * 4; out.data[i] = 128 - dx * k; out.data[i + 1] = 128 + dy * k; out.data[i + 2] = 128 + k; out.data[i + 3] = 255; }
  g.putImageData(out, 0, 0);
}
function sheet(k: Surface): Sheet {
  const have = SHEET[k]; if (have) return have; const S = SPEC[k], color = canvas(S.n), rough = canvas(Math.max(256, S.n / 2)); if (k === 'boards') sheet('wood');
  const tex = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / S.tile[0], 1 / S.tile[1]); t.anisotropy = phone ? 4 : 8; return t; };
  S.draw(color.getContext('2d', { willReadFrequently: true })!, S.n); relief(color, rough); const s = (SHEET[k] = { color, rough, map: tex(color), normalMap: tex(rough) }); s.map.colorSpace = THREE.SRGBColorSpace;
  photo(k, i => { const redo = (q: Surface, draw: () => void) => { const t = SHEET[q]; if (!t) return; draw(); relief(t.color, t.rough); t.map.needsUpdate = t.normalMap.needsUpdate = true; }; redo(k, () => color.getContext('2d')!.drawImage(i, 0, 0, S.n, S.n)); if (k === 'wood') redo('boards', () => boards(SHEET.boards!.color.getContext('2d')!, SPEC.boards.n)); });
  return s;
}
/** A material cut from one of the surfaces. Parts drawn in bulk each get their own piece of the picture, so no two boards match. */
export function made(k: Surface, o: THREE.MeshStandardMaterialParameters = {}) {
  const s = sheet(k), b = SPEC[k].bump, m = new THREE.MeshStandardMaterial({ map: s.map, normalMap: s.normalMap, normalScale: new THREE.Vector2(b, b), roughness: 0.9, ...o }); bumpy.push(m);
  if (k === 'wood') { m.onBeforeCompile = p => { p.vertexShader = p.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
#if defined( USE_INSTANCING ) && defined( USE_MAP )
	{ vec2 cut = fract( vec2( dot( instanceMatrix[ 3 ].xyz, vec3( 1.7, 2.3, 3.1 ) ), dot( instanceMatrix[ 3 ].xyz, vec3( 5.3, 7.1, 4.7 ) ) ) ); cut.x = floor( cut.x * 8.0 ) / 8.0; vMapUv += cut;
	#ifdef USE_NORMALMAP
		vNormalMapUv += cut;
	#endif
	}
#endif`); }; }
  if (k === 'grass') { m.onBeforeCompile = p => { p.fragmentShader = p.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
	diffuseColor.rgb *= 0.6 + 1.85 * texture2D( map, vMapUv * 0.073 ).g;`); }; } // big soft patches, so the lawn does not look like tiles
  return m;
}
/** Last resort on a slow phone: flat light, same colours. */
export function flatten() { for (const m of bumpy) { m.normalMap = null; m.needsUpdate = true; } }

/** A profile pushed out along z: turn the picture on its long sides, so courses and boards run the way they are nailed. Call it before the shape is turned. */
export function alongRun<T extends THREE.BufferGeometry>(g: T): T { const q = g.attributes.normal, u = g.attributes.uv; for (let i = 0; i < u.count; i++) if (Math.abs(q.getZ(i)) < 0.5) u.setXY(i, u.getY(i), u.getX(i)); return g; }

/** Lay a shape out in metres with the grain down its longest side. Slabs, which stand for a run of boards, get it straight up. */
export function cutFrom<T extends THREE.BufferGeometry>(g: T, size: [number, number, number], seed = 0): T {
  const p = g.attributes.position, q = g.attributes.normal, u = g.attributes.uv; if (!u) return g;
  const order = [0, 1, 2].sort((a, b) => size[b] - size[a]), long = size[order[1]] > 0.5 ? 1 : order[0], lane = Math.floor(Math.abs(seed * 7.37) % LANES), a = (lane + 0.5) * 0.15, b = (seed * 0.73) % 1; // 0.15 m is one board of the eight
  for (let i = 0; i < p.count; i++) { const n = [Math.abs(q.getX(i)), Math.abs(q.getY(i)), Math.abs(q.getZ(i))], v = [p.getX(i), p.getY(i), p.getZ(i)], face = n.indexOf(Math.max(...n)), up = face === long ? (long + 1) % 3 : long, side = 3 - face - up; u.setXY(i, v[side] + a, v[up] + b); }
  return g;
}
