import * as THREE from 'three';
import { Grade, JOB, Kind } from './config';
import { grounded } from './look';
import { alongRun, cutFrom, made } from './surface';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

let dice = 7; export const rnd = () => (dice = (dice * 16807) % 2147483647) / 2147483647;
/** Start the dice from a set spot, so the trees stand where they always have whatever gets drawn before them. */
export const reseed = (s: number) => { dice = s; };

/** Small procedural textures, so there are no image files to load. */
export function noiseTex(base: string, specks: string[], n: number, size: number, repeat: [number, number]) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < n; i++) {
    g.fillStyle = specks[(rnd() * specks.length) | 0]; g.globalAlpha = 0.15 + rnd() * 0.5;
    const s = 0.5 + rnd() * size; g.fillRect(rnd() * 256, rnd() * 256, s, s);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
export function textTex(lines: string[], bg: string, fg: string, w = 512, h = 256) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(12, 12, w - 24, h - 24);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  const lh = (h - 50) / lines.length;
  lines.forEach((l, i) => {
    let s = lh * 0.8; g.font = `800 ${s}px Arial`;
    while (g.measureText(l).width > w - 70 && s > 10) g.font = `800 ${--s}px Arial`;
    g.fillText(l, w / 2, 25 + lh * (i + 0.5));
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

const std = (color: string | number, rough = 0.8, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
export const M = {
  wood: made('wood', { roughness: 0.85 }), woodDark: made('wood', { color: '#cfae86' }), cedar: made('wood', { color: '#d9895a', roughness: 0.85 }), cedarDark: made('wood', { color: '#b5683f' }),
  grey: made('wood', { color: '#a8a8ae', roughness: 1 }), slab: made('boards'), greySlab: made('boards', { color: '#a8a8ae', roughness: 1 }), cedarSlab: made('boards', { color: '#d9895a' }),
  paint: new THREE.MeshPhysicalMaterial({ color: '#16385f', roughness: 0.5, metalness: 0.15, clearcoat: 0.45, clearcoatRoughness: 0.15 }),
  glass: std('#66757f', 0.06, 0.9), black: std('#17181a', 0.7), rubber: std('#1b1b1c', 0.95),
  chrome: std('#c9ced3', 0.22, 0.95), galv: std('#9aa3a8', 0.45, 0.7), orange: std('#ef6c1a', 0.6),
  concrete: made('concrete', { roughness: 0.95 }), bag: std('#d8cfb8', 0.95), dirt: std('#5d4430', 1), red: std('#a31515', 0.4), lamp: new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#fff3d0', emissiveIntensity: 0.6 }),
};

const BLACK = std('#1d1f22', 0.55, 0.4);
/** Diamonds of wire. White where there is wire, so the colour comes from the material and it fades out evenly far away. */
const wire = (() => { const c = document.createElement('canvas'), n = 128; c.width = c.height = n; const g = c.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, 0, n, n); g.strokeStyle = '#fff'; g.lineWidth = 12; for (const o of [-n, 0, n]) { g.beginPath(); g.moveTo(o - 9, -9); g.lineTo(o + n + 9, n + 9); g.moveTo(o + n + 9, -9); g.lineTo(o - 9, n + 9); g.stroke(); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; })();
const net = (c: string) => new THREE.MeshStandardMaterial({ color: c, alphaMap: wire, transparent: true, metalness: 0.3, roughness: 0.5, side: THREE.DoubleSide, depthWrite: false }), NET = net('#d3dadd'), NET_BLACK = net('#1b1d20');
/** Steel that may not be standing in the world yet when the sky goes up. */
export const SHINE = [...Object.values(M), BLACK, NET, NET_BLACK];
const DIAMOND = 0.12;
/** A sheet of chain link standing on the line, running from z = 0 to -len. */
export function netPanel(len: number, h: number, mat: THREE.Material, x = 0, y = 0) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, -h / 2, 0, 0, -h / 2, -len, 0, h / 2, -len, 0, h / 2, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, len / DIAMOND, 0, len / DIAMOND, h / DIAMOND, 0, h / DIAMOND], 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute([-1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const m = new THREE.Mesh(g, mat); m.position.set(x, y, 0); m.receiveShadow = true; return m; }
/** Roll a sheet out to this length. */
export function netLength(m: THREE.Mesh, len: number) { const p = m.geometry.attributes.position, u = m.geometry.attributes.uv; for (const i of [1, 2]) { p.setZ(i, -len); u.setX(i, len / DIAMOND); } p.needsUpdate = u.needsUpdate = true; m.frustumCulled = false; }
/** What the material for the job on the go is made of: wood or steel, and which grade. The fence, the piles, the truck and the delivery all go by this. */
export const look = () => lookOf(JOB.kind, JOB.grade);
export function lookOf(kind?: Kind, grade?: Grade) {
  const chain = kind === 'chain', black = grade === 'black', cedar = grade === 'cedar', steel = black ? BLACK : M.galv;
  return { chain, picket: kind === 'picket', main: chain ? steel : cedar ? M.cedar : M.wood, dark: chain ? steel : cedar ? M.cedarDark : M.woodDark, net: black ? NET_BLACK : NET, sig: `${kind}${grade}` };
}
export type Look = ReturnType<typeof look>;
export function box(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0, r = 0) {
  const m = new THREE.Mesh(cutFrom(r ? new RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d), [w, h, d], x * 3.1 + y * 5.7 + z * 2.3 + 99), mat);
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m;
}
/** Round pipe lying along x, y or z. Chain link is all pipe. */
export const pipeGeo = (r: number, len: number, along: 'x' | 'y' | 'z') => { const g = new THREE.CylinderGeometry(r, r, len, 14); return along === 'y' ? g : along === 'x' ? g.rotateZ(Math.PI / 2) : g.rotateX(Math.PI / 2); };
export function pipe(r: number, len: number, along: 'x' | 'y' | 'z', mat: THREE.Material, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(pipeGeo(r, len, along), mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; }

/** Side profile (z forward, y up) pushed out to a width, with softened edges. */
function profile(pts: [number, number][], width: number, mat: THREE.Material, bevel = 0.05) {
  const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3 });
  g.translate(0, 0, -(width - bevel * 2) / 2); g.rotateY(-Math.PI / 2);
  const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m;
}

export interface TruckModel { root: THREE.Group; body: THREE.Group; front: THREE.Group[]; wheels: THREE.Object3D[]; bed: THREE.Group; brake: THREE.MeshStandardMaterial }
/** Crew cab pickup, generic badging. Nose points to +z. */
export function makeTruck(color?: string): TruckModel {
  const paint = color ? M.paint.clone() : M.paint; if (color) paint.color.set(color);
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body, grounded(3.1, 7.6));
  // lower body with wheel arches
  const s = new THREE.Shape();
  s.moveTo(-3.05, 0.55); s.lineTo(-2.5, 0.55); s.absarc(-1.95, 0.5, 0.55, Math.PI, 0, true); s.lineTo(1.4, 0.5);
  s.absarc(1.95, 0.5, 0.55, Math.PI, 0, true); s.lineTo(3.0, 0.55); s.lineTo(3.08, 1.18); s.lineTo(2.9, 1.34); s.lineTo(1.3, 1.42); s.lineTo(-0.95, 1.42);
  s.lineTo(-0.95, 0.95); s.lineTo(-3.05, 0.95);
  const g = new THREE.ExtrudeGeometry(s, { depth: 1.88, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 3, curveSegments: 14 });
  g.translate(0, 0, -0.94); g.rotateY(-Math.PI / 2);
  const low = new THREE.Mesh(g, paint); low.castShadow = low.receiveShadow = true; body.add(low);
  // cab: glass block, then painted roof and pillars
  body.add(profile([[-0.9, 1.4], [1.25, 1.4], [0.55, 2.02], [-0.75, 2.05]], 1.72, M.glass, 0.03));
  body.add(box(1.62, 0.08, 1.4, paint, 0, 2.07, -0.1, 0.04));
  for (const x of [-0.84, 0.84]) {
    body.add(box(0.09, 0.64, 0.12, paint, x, 1.72, -0.82), box(0.07, 0.62, 0.1, paint, x * 1.01, 1.72, 0.0));
    const a = box(0.08, 0.95, 0.08, paint, x, 1.72, 0.9); a.rotation.x = -0.84; body.add(a);
    body.add(box(0.03, 0.05, 0.2, M.chrome, x * 1.2, 1.2, 0.2), box(0.03, 0.05, 0.2, M.chrome, x * 1.2, 1.2, -0.75));
    body.add(box(0.24, 0.24, 0.1, M.black, x * 1.36, 1.55, 0.85, 0.04));
    body.add(box(0.14, 0.1, 2.3, M.black, x * 1.18, 0.45, 0, 0.04));
    body.add(box(0.1, 0.5, 2.15, paint, x * 1.14, 1.2, -2.0, 0.04)); // bed sides
    body.add(box(0.13, 0.05, 2.15, M.black, x * 1.14, 1.47, -2.0));
  }
  for (const z of [0.56, -0.9]) body.add(box(2.01, 0.8, 0.012, M.black, 0, 1.0, z)); // door seams
  body.add(box(1.96, 0.5, 0.08, paint, 0, 1.2, -3.07, 0.03), box(1.8, 0.5, 0.06, M.black, 0, 1.2, -0.95));
  body.add(box(1.82, 0.04, 2.1, M.black, 0, 1.0, -2.0));
  // face
  body.add(box(1.3, 0.42, 0.08, M.black, 0, 1.0, 3.1, 0.03), box(1.34, 0.06, 0.1, M.chrome, 0, 1.0, 3.12));
  body.add(box(2.02, 0.24, 0.22, M.chrome, 0, 0.58, 3.1, 0.06), box(2.0, 0.2, 0.2, M.chrome, 0, 0.58, -3.15, 0.05));
  const brake = new THREE.MeshStandardMaterial({ color: '#8e0f0f', emissive: '#ff1a0a', emissiveIntensity: 0.15 });
  for (const x of [-0.84, 0.84]) body.add(box(0.3, 0.3, 0.1, M.lamp, x, 1.02, 3.08, 0.04), box(0.14, 0.42, 0.06, brake, x * 1.1, 1.18, -3.1, 0.02));
  const bed = new THREE.Group(); bed.position.set(0, 1.03, -2.0); body.add(bed);

  const front: THREE.Group[] = [], wheels: THREE.Object3D[] = [];
  const tire = new THREE.CylinderGeometry(0.43, 0.43, 0.3, 28).rotateZ(Math.PI / 2), rim = new THREE.CylinderGeometry(0.25, 0.25, 0.32, 18).rotateZ(Math.PI / 2);
  for (const z of [1.95, -1.95]) for (const x of [-0.86, 0.86]) {
    const steer = new THREE.Group(); steer.position.set(x, 0.43, z);
    const w = new THREE.Group(); const t = new THREE.Mesh(tire, M.rubber); t.castShadow = true; w.add(t, new THREE.Mesh(rim, M.chrome));
    for (let i = 0; i < 3; i++) { const sp = box(0.335, 0.08, 0.44, M.black); sp.rotation.x = i * Math.PI / 3; w.add(sp); }
    steer.add(w); root.add(steer); wheels.push(w); if (z > 0) front.push(steer);
  }
  return { root, body, front, wheels, bed, brake };
}

/** Lumber yard delivery truck. Nose points to +z, about 8 m long. */
export function makeFlatbed() {
  const root = new THREE.Group(), white = std('#e9e7e0', 0.45), wheels: THREE.Object3D[] = []; root.add(grounded(3.4, 9.5));
  root.add(box(2.2, 1.9, 1.9, white, 0, 1.65, 3.0, 0.14), box(2.0, 0.8, 0.1, M.glass, 0, 1.98, 3.94, 0.04), box(2.24, 0.62, 0.9, M.glass, 0, 2.0, 3.1, 0.04));
  root.add(box(2.24, 0.3, 0.3, M.black, 0, 0.62, 3.9, 0.06), box(1.4, 0.3, 0.06, M.black, 0, 1.15, 3.95), box(2.3, 0.14, 5.9, M.woodDark, 0, 1.03, -1.05), box(0.9, 0.3, 7.2, M.black, 0, 0.78, -0.4), box(2.3, 1.2, 0.1, M.black, 0, 1.6, 1.88));
  for (const x of [-0.85, 0.85]) root.add(box(0.34, 0.2, 0.06, M.lamp, x, 0.95, 3.96), box(0.3, 0.14, 0.06, M.red, x, 0.9, -4.0));
  const sign = textTex(['LUMBER YARD', 'DELIVERY'], '#1d5c3a', '#ffffff', 512, 200);
  for (const x of [-1, 1]) { const s = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.58), new THREE.MeshStandardMaterial({ map: sign, roughness: 0.6 })); s.position.set(x * 1.115, 1.25, 3.0); s.rotation.y = x * Math.PI / 2; root.add(s); }
  const tire = new THREE.CylinderGeometry(0.48, 0.48, 0.36, 24).rotateZ(Math.PI / 2), rim = new THREE.CylinderGeometry(0.26, 0.26, 0.38, 6).rotateZ(Math.PI / 2);
  for (const z of [2.9, -1.9, -3.0]) for (const x of [-0.92, 0.92]) { const w = new THREE.Group(), t = new THREE.Mesh(tire, M.rubber); t.castShadow = true; w.add(t, new THREE.Mesh(rim, M.chrome)); w.position.set(x, 0.48, z); root.add(w); wheels.push(w); }
  return { root, wheels };
}

/** Tandem trailer. Origin sits between the axles, coupler toward +z. `deck` tips about its back edge. */
function trailerBase(len: number, w: number, color: string) {
  const root = new THREE.Group(), deck = new THREE.Group(), steel = std(color, 0.55, 0.3), wheels: THREE.Object3D[] = []; root.add(grounded(w + 1.3, len + 1.1));
  const tire = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 22).rotateZ(Math.PI / 2), rim = new THREE.CylinderGeometry(0.2, 0.2, 0.26, 8).rotateZ(Math.PI / 2);
  for (const z of [-0.42, 0.42]) for (const x of [-1, 1]) { const g = new THREE.Group(), t = new THREE.Mesh(tire, M.rubber); t.castShadow = true; g.add(t, new THREE.Mesh(rim, M.chrome)); g.position.set(x * (w / 2 + 0.16), 0.36, z); root.add(g); wheels.push(g); }
  for (const x of [-1, 1]) root.add(box(0.3, 0.06, 1.75, steel, x * (w / 2 + 0.16), 0.8, 0, 0.02));
  root.add(box(w * 0.7, 0.12, len, M.black, 0, 0.48, 0));
  for (const s of [-1, 1]) { const a = box(0.09, 0.1, 1.6, M.black, s * 0.36, 0.48, len / 2 + 0.62); a.rotation.y = -s * 0.46; root.add(a); }
  root.add(box(0.14, 0.12, 0.3, M.galv, 0, 0.5, 3.5), box(0.07, 0.6, 0.07, M.galv, 0.14, 0.5, 3.1));
  deck.position.set(0, 0.58, -len / 2); root.add(deck); deck.add(box(w, 0.07, len, steel, 0, 0, len / 2));
  return { root, deck, wheels, steel };
}
export function makeDumpTrailer() {
  const L = 4.4, W = 1.9, t = trailerBase(L, W, '#26282b'), h = 0.75;
  for (const x of [-1, 1]) { t.deck.add(box(0.06, h, L, t.steel, x * W / 2, h / 2, L / 2)); for (let i = 0; i < 6; i++) t.deck.add(box(0.06, h, 0.08, t.steel, x * (W / 2 + 0.05), h / 2, 0.15 + i * (L - 0.3) / 5)); }
  t.deck.add(box(W, h, 0.06, t.steel, 0, h / 2, L));
  const ramps = new THREE.Group(); for (const x of [-0.6, 0.6]) { ramps.add(box(0.42, 0.06, 1.7, M.galv, x, 0, -0.85)); } ramps.rotation.x = -0.34; t.deck.add(ramps); // hinged at the tail: down is -0.34, folded up is past vertical
  const dirt = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.dirt); dirt.position.set(0, 0.03, L * 0.8); dirt.castShadow = dirt.receiveShadow = true; t.deck.add(dirt);
  return { ...t, ramps, dirt };
}
/** Stone trailer: bulk stone, bulk sand and a mixer on the back. */
export function makeStoneTrailer() {
  const L = 4.8, W = 1.95, t = trailerBase(L, W, '#3a3f44');
  for (const x of [-1, 1]) t.deck.add(box(0.06, 0.55, 3.3, M.woodDark, x * W / 2, 0.28, L - 1.65));
  for (const z of [L, L - 1.65, L - 3.3]) t.deck.add(box(W, 0.55, 0.06, M.woodDark, 0, 0.28, z));
  const heap = (z: number, c: string) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 8, 0, 6.3, 0, 1.57), new THREE.MeshStandardMaterial({ map: noiseTex(c, ['#6f6a62', '#d8d0c0', '#8d867a'], 3000, 5, [2, 2]), roughness: 1 })); m.scale.set(0.9, 0.62, 0.76); m.position.set(0, 0.16, z); m.castShadow = true; t.deck.add(m); return m; };
  const heaps = [heap(L - 0.83, '#8f8b85'), heap(L - 2.48, '#cdb07a')];
  const drum = new THREE.Group(), body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 0.8, 20, 1, true), new THREE.MeshStandardMaterial({ color: '#e0a21b', roughness: 0.5, side: THREE.DoubleSide })); body.castShadow = true;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 8, 0, 6.3, 1.57, 1.57), M.orange); cap.position.y = -0.4; drum.add(body, cap); for (let i = 0; i < 3; i++) { const f = box(0.06, 0.7, 0.05, M.black, 0.36 * Math.cos(i * 2.1), 0, 0.36 * Math.sin(i * 2.1)); drum.add(f); }
  const tilt = new THREE.Group(); tilt.position.set(0, 0.95, 0.62); tilt.rotation.x = -0.75; tilt.add(drum); t.deck.add(tilt, box(0.1, 0.9, 0.1, M.black, -0.52, 0.45, 0.62), box(0.1, 0.9, 0.1, M.black, 0.52, 0.45, 0.62), box(0.35, 0.4, 0.35, M.red, 0.72, 0.3, 0.7, 0.04));
  return { ...t, drum, heaps };
}
/** Build trailer: toolboxes down both sides and a rack over the top. */
export function makeBuildTrailer() {
  const L = 4.6, W = 1.95, t = trailerBase(L, W, '#2b3a4a'), silver = std('#b9bec2', 0.35, 0.7);
  for (const x of [-1, 1]) { t.deck.add(box(0.5, 0.55, L - 0.5, silver, x * (W / 2 - 0.25), 0.32, L / 2, 0.03)); for (const z of [0.25, L - 0.25]) t.deck.add(box(0.07, 1.75, 0.07, M.black, x * (W / 2 - 0.04), 0.88, z)); t.deck.add(box(0.07, 0.07, L - 0.4, M.black, x * (W / 2 - 0.04), 1.75, L / 2)); }
  for (const z of [0.25, L - 0.25]) t.deck.add(box(W, 0.07, 0.07, M.black, 0, 1.75, z));
  const ladder = new THREE.Group(); for (const x of [-0.2, 0.2]) ladder.add(box(0.05, 0.05, 3.4, std('#d9822b', 0.5), x, 0, 0)); for (let i = 0; i < 9; i++) ladder.add(box(0.4, 0.03, 0.03, silver, 0, 0, -1.5 + i * 0.375)); ladder.position.set(0.5, 1.84, L / 2); t.deck.add(ladder, box(W, 0.9, 0.06, t.steel, 0, 0.45, L));
  return t;
}
export function makeCompressor() {
  const g = new THREE.Group(), tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.5, 6, 14).rotateZ(Math.PI / 2), M.red); tank.position.y = 0.32; tank.castShadow = true;
  g.add(tank, box(0.34, 0.26, 0.3, M.black, -0.1, 0.62, 0, 0.04), box(0.16, 0.2, 0.2, M.galv, 0.2, 0.6, 0), box(0.04, 0.5, 0.04, M.black, 0.42, 0.6, 0.14), box(0.04, 0.5, 0.04, M.black, 0.42, 0.6, -0.14), box(0.04, 0.04, 0.32, M.black, 0.42, 0.85, 0));
  for (const z of [-0.22, 0.22]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 12).rotateX(Math.PI / 2), M.rubber); w.position.set(-0.28, 0.1, z); g.add(w); } return g;
}
export function makeSaw() {
  const g = new THREE.Group(), yel = std('#e5a913', 0.5, 0.2); for (const x of [-0.8, 0.8]) for (const s of [-1, 1]) { const l = box(0.04, 0.95, 0.04, M.black, x + s * 0.12, 0.45, 0); l.rotation.z = -s * 0.25; g.add(l); }
  g.add(box(2.3, 0.05, 0.32, M.galv, 0, 0.9, 0), box(0.5, 0.06, 0.45, yel, 0, 0.96, 0), box(0.18, 0.3, 0.2, yel, 0, 1.2, -0.22));
  const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.015, 24).rotateZ(Math.PI / 2), M.chrome); blade.position.set(0, 1.15, -0.02); g.add(blade, box(0.09, 0.04, 2.2, M.wood, -0.4, 0.95, 0.05)); (g.children.at(-1) as THREE.Mesh).rotation.y = Math.PI / 2; return g;
}
/** The little forklift that rides on the back of the delivery truck. Forks point to +z. */
export function makeForklift() {
  const g = new THREE.Group(), c = std('#d9531e', 0.5, 0.2), lift = new THREE.Group();
  g.add(box(1.0, 0.55, 1.3, c, 0, 0.55, -0.35, 0.06), box(0.06, 1.0, 0.06, M.black, -0.45, 1.3, -0.85), box(0.06, 1.0, 0.06, M.black, 0.45, 1.3, -0.85), box(1.0, 0.05, 0.9, M.black, 0, 1.82, -0.45));
  for (const x of [-0.42, 0.42]) g.add(box(0.07, 1.9, 0.09, M.black, x, 0.98, 0.36));
  for (const [x, z] of [[-0.55, 0.15], [0.55, 0.15], [0, -0.85]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.2, 16).rotateZ(Math.PI / 2), M.rubber); w.position.set(x, 0.24, z); w.castShadow = true; g.add(w); }
  for (const x of [-0.3, 0.3]) lift.add(box(0.09, 0.04, 1.15, M.galv, x, 0, 0.95)); lift.add(box(0.9, 0.5, 0.05, M.black, 0, 0.25, 0.42));
  const bundle = new THREE.Group(); bundle.add(box(1.1, 0.34, 2.5, M.wood, 0, 0.2, 0.98, 0.02), box(1.12, 0.03, 0.06, M.black, 0, 0.38, 0.4), box(1.12, 0.03, 0.06, M.black, 0, 0.38, 1.5)); (bundle.children[0] as THREE.Mesh).rotation.y = Math.PI / 2; bundle.children[0].position.set(0, 0.2, 0.98); lift.add(bundle);
  lift.position.y = 0.2; g.add(lift); return { root: g, lift, bundle };
}

/** Stand-on mini skid with an auger. Tool end points to +z. */
export function makeMammoth() {
  const root = new THREE.Group(), yel = std('#e5a913', 0.45, 0.2); root.add(grounded(1.7, 2.2));
  for (const x of [-0.42, 0.42]) { root.add(box(0.22, 0.42, 1.35, M.rubber, x, 0.23, 0, 0.18)); for (let i = 0; i < 4; i++) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.25, 12).rotateZ(Math.PI / 2), M.galv); w.position.set(x, 0.2, -0.45 + i * 0.3); root.add(w); } }
  root.add(box(0.6, 0.62, 1.0, yel, 0, 0.72, -0.05, 0.07), box(0.56, 0.3, 0.3, M.black, 0, 1.1, -0.35, 0.05), box(0.56, 0.05, 0.42, M.black, 0, 0.26, -0.86), box(0.5, 0.04, 0.04, M.black, 0, 1.28, -0.5));
  for (const x of [-0.38, 0.38]) { const a = box(0.09, 0.13, 1.45, yel, x, 1.02, 0.35, 0.02); a.rotation.x = 0.16; root.add(a); }
  root.add(box(0.86, 0.34, 0.08, M.black, 0, 0.82, 1.02));
  const auger = new THREE.Group(), n = 64, g = new THREE.InstancedMesh(new THREE.BoxGeometry(0.17, 0.018, 0.1), M.galv, n), o = new THREE.Object3D();
  for (let i = 0; i < n; i++) { const a = i * 0.52; o.position.set(Math.cos(a) * 0.09, -0.15 - i * 0.0175, Math.sin(a) * 0.09); o.rotation.set(0, -a, 0); o.updateMatrix(); g.setMatrixAt(i, o.matrix); } g.castShadow = true;
  auger.add(box(0.06, 1.3, 0.06, M.galv, 0, -0.65, 0), g, box(0.24, 0.26, 0.24, M.black, 0, 0.06, 0, 0.04)); auger.position.set(0, 1.42, 1.6);
  const mast = new THREE.Group(); mast.add(box(0.1, 0.1, 0.62, M.black, 0, 1.5, 1.3)); root.add(mast, auger, box(0.1, 0.72, 0.08, M.black, 0, 1.18, 1.04));
  const bucket = new THREE.Group(), fill = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 8, 0, 6.3, 0, 1.57), M.dirt); // swaps on in place of the auger
  bucket.add(box(1.05, 0.5, 0.05, M.black, 0, 0.25, 0), box(1.05, 0.05, 0.62, M.black, 0, 0.02, 0.3), box(1.05, 0.05, 0.05, M.galv, 0, 0.03, 0.62)); for (const x of [-0.51, 0.51]) bucket.add(box(0.04, 0.34, 0.56, M.black, x, 0.17, 0.27));
  fill.position.set(0, 0.06, 0.3); bucket.add(fill); bucket.position.set(0, 0.12, 1.12); bucket.visible = false; root.add(bucket);
  return { root, auger, mast, bucket, fill };
}
export function makeBarrow() {
  const root = new THREE.Group(), s = new THREE.Shape([new THREE.Vector2(-0.34, 0), new THREE.Vector2(0.3, 0), new THREE.Vector2(0.56, 0.36), new THREE.Vector2(-0.5, 0.36)]);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.56, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.04, bevelSegments: 2 }); g.translate(0, 0, -0.28); g.rotateY(-Math.PI / 2);
  const tub = new THREE.Mesh(g, std('#2f6b46', 0.5, 0.2)); tub.position.y = 0.36; tub.castShadow = true; root.add(tub);
  const w = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.06, 8, 18).rotateY(Math.PI / 2), M.rubber); w.position.set(0, 0.21, 0.6); w.castShadow = true; root.add(w);
  for (const x of [-0.27, 0.27]) { const h = box(0.045, 0.045, 1.5, M.wood, x, 0.42, -0.2); h.rotation.x = 0.16; root.add(h, box(0.04, 0.34, 0.04, M.black, x, 0.18, -0.3)); }
  const fill = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 8, 0, 6.3, 0, 1.57), M.dirt); fill.position.set(0, 0.68, 0.02); root.add(fill);
  return { root, fill };
}
/** Concrete footing with the rotten stub of a post still in it. */
export function makePlug(big: boolean) {
  const g = new THREE.Group(), r = big ? 0.3 : 0.17, h = big ? 0.85 : 0.65, c = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.86, h, 11), M.concrete); c.castShadow = true;
  g.add(c, box(0.09, 0.35, 0.09, std('#7d7568', 1), 0, h / 2 + 0.16, 0)); return g;
}

export interface Person { root: THREE.Group; legs: THREE.Group[]; arms: THREE.Group[] }
export function makePerson(shirt: string, hat: string | null): Person {
  const root = new THREE.Group(), skin = std('#c98f6b', 0.8), pants = std('#3a4250', 0.95), top = std(shirt, 0.85); root.add(grounded(0.95, 0.95));
  const limb = (r: number, len: number, mat: THREE.Material, x: number, y: number, end: THREE.Mesh) => {
    const p = new THREE.Group(); p.position.set(x, y, 0);
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 10), mat); m.position.y = -len / 2; m.castShadow = true;
    p.add(m, end); root.add(p); return p;
  };
  const legs = [-0.11, 0.11].map(x => limb(0.09, 0.66, pants, x, 0.86, box(0.15, 0.11, 0.3, M.black, 0, -0.8, 0.05, 0.04)));
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.36, 6, 14), top); torso.position.y = 1.18; torso.scale.set(1.1, 1, 0.75); torso.castShadow = true;
  const hand = () => { const h = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), skin); h.position.y = -0.56; return h; };
  const arms = [-0.28, 0.28].map(x => limb(0.06, 0.46, top, x, 1.4, hand()));
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 18, 14), skin); head.position.y = 1.65; head.scale.y = 1.12; head.castShadow = true;
  root.add(torso, head);
  if (hat) {
    const hm = std(hat, 0.5), dome = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), hm); dome.position.y = 1.68; dome.castShadow = true;
    root.add(dome, box(0.26, 0.02, 0.2, hm, 0, 1.69, 0.13, 0.01));
    const tape = std('#e9f0a0', 0.4); for (const x of [-0.11, 0.11]) root.add(box(0.05, 0.46, 0.32, tape, x, 1.2, 0, 0.02)); root.add(box(0.45, 0.05, 0.33, tape, 0, 1.06, 0, 0.02));
  } else { const hair = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 10, 0, Math.PI * 2, 0, 1.5), std('#59402b')); hair.position.set(0, 1.68, -0.015); root.add(hair); }
  return { root, legs, arms };
}
export function swing(p: Person, phase: number, amt: number) {
  const s = Math.sin(phase) * amt;
  p.legs[0].rotation.x = s; p.legs[1].rotation.x = -s; p.arms[0].rotation.x = -s * 0.8; p.arms[1].rotation.x = s * 0.8;
}

export function makeHouse(wall: string, roof: string, w = 12, d = 9) {
  const g = new THREE.Group(), wm = made('siding', { color: wall }), rm = made('shingle', { color: new THREE.Color(roof).multiplyScalar(1.5), roughness: 0.95 }), trim = std('#f2efe8', 0.7);
  g.add(box(w, 3.1, d, wm, 0, 1.75, 0), box(w + 0.2, 0.4, d + 0.2, M.concrete, 0, 0.2, 0));
  const s = new THREE.Shape(); s.moveTo(-d / 2 - 0.5, 0); s.lineTo(d / 2 + 0.5, 0); s.lineTo(0, 2.5);
  const rg = alongRun(new THREE.ExtrudeGeometry(s, { depth: w + 0.9, bevelEnabled: false })); rg.translate(0, 0, -(w + 0.9) / 2); rg.rotateY(Math.PI / 2);
  const r = new THREE.Mesh(rg, rm); r.position.y = 3.3; r.castShadow = r.receiveShadow = true; g.add(r);
  for (const side of [1, -1]) for (const x of [-w * 0.32, w * 0.32]) g.add(box(1.8, 1.3, 0.1, trim, x, 1.95, side * d / 2), box(1.6, 1.1, 0.14, M.glass, x, 1.95, side * d / 2), box(0.05, 1.1, 0.17, trim, x, 1.95, side * d / 2));
  g.add(box(1.15, 2.2, 0.1, trim, 0, 1.45, d / 2), box(0.95, 2.05, 0.15, std('#7c2f22', 0.6), 0, 1.4, d / 2), box(2.4, 0.3, 1.4, M.concrete, 0, 0.15, d / 2 + 0.7));
  g.add(box(0.8, 1.6, 0.8, std('#8d5a48'), w * 0.3, 5.3, -d * 0.2));
  return g;
}

/** What somebody has up on their shoulder: a long length of top rail, or a roll of mesh. */
export class Shoulder {
  private rail = new THREE.Mesh(pipeGeo(0.024, 20 * 0.3048, 'z')); private roll = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.5, 16).rotateX(Math.PI / 2)); private core = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.51, 12).rotateX(Math.PI / 2), M.black);
  constructor(private who: Person) { this.roll.add(this.core); this.rail.position.set(-0.24, 1.56, 0.35); this.rail.rotation.x = 0.03; this.roll.position.set(-0.27, 1.66, 0.1); for (const m of [this.rail, this.roll]) { m.castShadow = true; m.visible = false; who.root.add(m); } }
  show(what: 'rail' | 'mesh' | null) { this.rail.visible = what === 'rail'; this.roll.visible = what === 'mesh'; if (!what) return; this.rail.material = this.roll.material = look().main; this.who.arms[1].rotation.x = -2.3; }
}
