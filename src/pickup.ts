import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { grounded } from './look';

/** Full-size work pickups of our own design. No maker's badges, names or grilles. Nose points to +z, and every one shares the same box floor, wheelbase and hitch, so only the looks differ. */
export type PickupKind = 'new' | 'heavy' | 'old' | 'fleet';
/** Where add-ons bolt on: empty groups that ride with the body. roof sits on the cab roof, about 1.35 x 0.95 clear. rack is the middle of the box at rail height, rails at x 0.925 either side. toolbox is the front of the box, 0.5 long. The rest have their own +z facing out. */
export type Mount = 'roof' | 'rack' | 'toolbox' | 'front' | 'rear' | 'tail' | 'doorL' | 'doorR';
/** The same spots as sizes, in the body group's own metres. */
export interface Mounts { roof: { y: number; z: number; w: number; l: number }; rail: { y: number; x: number; z0: number; z1: number }; door: { x: number; y: number; z: number; w: number; h: number }; tail: { y: number; z: number; w: number; h: number }; front: { y: number; z: number }; rear: { y: number; z: number } }
export interface TruckModel { root: THREE.Group; body: THREE.Group; front: THREE.Group[]; wheels: THREE.Object3D[]; bed: THREE.Group; brake: THREE.MeshStandardMaterial; lamp: THREE.MeshStandardMaterial; /** Hinged at the bottom. setGate takes 0 for shut and 1 for down flat. */ gate: THREE.Object3D; setGate(open: number): void; mount: Record<Mount, THREE.Group>; mounts: Mounts }

interface Style { belt: number; cowl: number; nose: number; top: number; roof: number; round: number; crease: number; flare: number; dual: boolean; doors: 1 | 2; rake: number }
const NEW: Style = { belt: 1.46, cowl: 1.51, nose: 1.4, top: 2.14, roof: 0.77, round: 0.1, crease: 0.014, flare: 0.03, dual: false, doors: 2, rake: 0.1 };
const STYLE: Record<PickupKind, Style> = {
  new: NEW, fleet: NEW,
  heavy: { belt: 1.52, cowl: 1.61, nose: 1.57, top: 2.29, roof: 0.82, round: 0.07, crease: 0.02, flare: 0.045, dual: true, doors: 2, rake: 0 },
  old: { belt: 1.4, cowl: 1.44, nose: 1.28, top: 2.05, roof: 0.76, round: 0.2, crease: 0, flare: 0.025, dual: false, doors: 1, rake: 0.08 },
};
const AXLE = 1.95, HUB = 0.43, ARCH = 0.54, CAB = -0.93, NOSE = 3.02, TAIL = -3.08, RAIL = 1.5, FLOOR = 1.03, HINGE = new THREE.Vector3(0, 0.99, TAIL + 0.02);
const std = (color: string, roughness: number, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const lit = (color: string, emissive: string, k: number) => new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: k, roughness: 0.25 });
const P = {
  white: new THREE.MeshPhysicalMaterial({ color: '#eaf0f6', roughness: 0.42, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.1 }),
  glass: std('#46535c', 0.06, 0.9), black: std('#17181a', 0.65), seam: std('#2b2d2f', 0.9), well: new THREE.MeshStandardMaterial({ color: '#0d0e0f', roughness: 1, side: THREE.DoubleSide }),
  rubber: std('#1b1b1c', 0.95), chrome: std('#ccd1d5', 0.2, 0.95), alloy: std('#b3b8bd', 0.35, 0.8), steel: std('#8b8d8c', 0.6, 0.4), rust: std('#6f4a33', 0.95), lamp: lit('#ffffff', '#fff3d6', 0.55), back: std('#d9dbdc', 0.3), amber: lit('#e88a1c', '#ff8a10', 0.35), primer: std('#85888a', 0.95),
};
const clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep, V = THREE.Vector3;

/** Chalky old white with rust along the rockers and arches, a primer fender and a few scrapes. Laid along the side of the truck: nose at the right, ground at the bottom. */
function beater() {
  let s = 77; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, c = document.createElement('canvas'), W = 1024, H = 352; c.width = W; c.height = H; const g = c.getContext('2d')!, X = (z: number) => (z + 3.2) / 6.4 * W, Y = (y: number) => H - y / 2.2 * H;
  g.fillStyle = '#dcd9cd'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 260; i++) { g.globalAlpha = 0.05; g.fillStyle = i % 3 ? '#8d8672' : '#ffffff'; g.beginPath(); g.ellipse(r() * W, r() * H, 10 + r() * 50, 4 + r() * 14, 0, 0, 7); g.fill(); }
  g.globalAlpha = 1; g.fillStyle = '#8f9291'; g.fillRect(X(1.3), 0, W, H); g.fillStyle = '#dcd9cd'; g.fillRect(X(2.72), 0, W, H); g.fillRect(X(1.3), 0, W, Y(1.17)); // one fender off a donor truck, never painted
  const rust = (z: number, y: number, n: number, sz: number, sy: number) => { for (let i = 0; i < n; i++) { const a = r() * 6.3, d = Math.sqrt(r()); g.globalAlpha = 0.25 + r() * 0.5; g.fillStyle = ['#7a4322', '#98582c', '#5b3019', '#b0764a'][(r() * 4) | 0]; const q = (1 - d) * 7 + 1.5; g.beginPath(); g.ellipse(X(z + Math.cos(a) * d * sz), Y(y + Math.sin(a) * d * sy), q * 1.3, q, 0, 0, 7); g.fill(); } };
  for (const w of [-AXLE, AXLE]) for (let a = 0.15; a < 3; a += 0.16) rust(w + Math.cos(a) * 0.6, HUB + Math.sin(a) * 0.6, 16, 0.1, 0.07);
  rust(0, 0.56, 260, 1.3, 0.09); rust(-2.95, 0.72, 90, 0.16, 0.16); rust(-1.2, 1.44, 40, 0.14, 0.05); rust(0.35, 1.9, 24, 0.12, 0.05);
  g.globalAlpha = 0.5; g.strokeStyle = '#6d6a60'; for (let i = 0; i < 26; i++) { const x = r() * W, y = Y(0.7 + r() * 0.6); g.lineWidth = 0.6 + r() * 1.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 15 + r() * 70, y + (r() - 0.5) * 8); g.stroke(); }
  g.globalAlpha = 0.35; for (let i = 0; i < 30; i++) { const x = X(-3 + r() * 6), q = g.createLinearGradient(0, Y(0.95), 0, Y(0.45)); q.addColorStop(0, '#6b5a4400'); q.addColorStop(1, '#6b5a44'); g.fillStyle = q; g.fillRect(x, Y(0.95), 14 + r() * 30, H); } // road dirt
  g.globalAlpha = 1; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
let chalk: THREE.MeshStandardMaterial | undefined;

/** Collects shapes by material and turns each pile into one mesh, so a detailed truck still draws in a handful of calls. */
class Parts {
  private by = new Map<THREE.Material, THREE.BufferGeometry[]>();
  put(mat: THREE.Material, g: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { const n = g.index ? g.toNonIndexed() : g; n.applyMatrix4(new THREE.Matrix4().compose(new V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new V(1, 1, 1))); if (!n.attributes.uv) n.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2)); const l = this.by.get(mat); if (l) l.push(n); else this.by.set(mat, [n]); }
  box(mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, r = 0, rx = 0, ry = 0, rz = 0) { this.put(mat, r ? new RoundedBoxGeometry(w, h, d, r > 0.03 ? 2 : 1, r) : new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz); }
  /** A straight bar between two points. */
  bar(mat: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, w: number, h: number) { const g = new THREE.BoxGeometry(w, h, a.distanceTo(b)), o = new THREE.Object3D(); o.position.copy(a).lerp(b, 0.5); o.lookAt(b); o.updateMatrix(); g.applyMatrix4(o.matrix); this.put(mat, g); }
  /** A round bar between two points. */
  rod(mat: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, r: number) { const g = new THREE.CylinderGeometry(r, r, a.distanceTo(b), 10).rotateX(Math.PI / 2), o = new THREE.Object3D(); o.position.copy(a).lerp(b, 0.5); o.lookAt(b); o.updateMatrix(); g.applyMatrix4(o.matrix); this.put(mat, g); }
  /** A flat panel through these points, facing away from the middle of the cab. */
  plate(mat: THREE.Material, pts: THREE.Vector3[], lift = 0) { const n = pts[1].clone().sub(pts[0]).cross(pts[2].clone().sub(pts[0])).normalize(), mid = pts.reduce((a, p) => a.add(p), new V()).divideScalar(pts.length).sub(new V(0, 1.7, -0.2)), p = n.dot(mid) < 0 ? [...pts].reverse() : pts; if (n.dot(mid) < 0) n.negate(); const v: number[] = []; for (let i = 1; i + 1 < p.length; i++) for (const q of [p[0], p[i], p[i + 1]]) v.push(q.x + n.x * lift, q.y + n.y * lift, q.z + n.z * lift); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); this.put(mat, g); }
  into(root: THREE.Object3D, side = false) { for (const [mat, list] of this.by) { const g = mergeGeometries(list)!; if (side) { const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, (p.getZ(i) + 3.2) / 6.4, p.getY(i) / 2.2); } const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; root.add(m); } }
}
/** Skin stretched over a row of outlines. */
function skin(rows: THREE.Vector3[][]) {
  const n = rows[0].length, v = rows.flat().flatMap(p => [p.x, p.y, p.z]), ix: number[] = []; for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k + 1 < n; k++) { const a = i * n + k, b = a + n; ix.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}

/** How far out the body side is at this height and spot along the truck. */
function sideOf(S: Style) {
  return (y: number, z: number) => {
    let x = 0.985 - 0.07 * Math.max(0, (0.95 - y) / 0.45) ** 2 - 0.05 * Math.max(0, (y - 1) / 0.45) ** 2 + S.crease * Math.exp(-(((y - 1.14) / 0.05) ** 2));
    for (const w of [-AXLE, AXLE]) { const d = Math.max(0, Math.hypot(z - w, y - HUB) - ARCH); x += S.flare * Math.exp(-d * d / 0.012); if (S.dual && w < 0) x += 0.15 * Math.exp(-d * d / 0.02) * smooth(y, 0.4, 0.6); }
    if (z > 2.5) x -= S.round * ((z - 2.5) / 0.52) ** 2.4; if (z < -2.9) x -= 0.03 * ((-2.9 - z) / 0.18) ** 2; return x;
  };
}
/** Heights up the side: a few up to just over the arch, the rest at the same levels all along, so the skin stays smooth. */
const up = (lo: number, hi: number, i: number) => i < 7 ? lo + (1 - lo) * i / 7 : 1 + (hi - 1) * (i - 7) / 11;
const under = (z: number) => { const d = Math.min(Math.abs(z - AXLE), Math.abs(z + AXLE)); return Math.max(0.5, d < ARCH ? HUB + Math.sqrt(ARCH * ARCH - d * d) : 0); };
function stations(a: number, b: number) { const s = new Set<number>([a, b]); for (let z = a; z < b; z += 0.085) s.add(z); for (const w of [-AXLE, AXLE]) for (let i = 0; i <= 22; i++) s.add(w + ARCH * 1.0001 * Math.cos(i * Math.PI / 22)); for (const z of [2.7, 2.84, 2.92, 2.97, 3.0]) s.add(z); return [...s].filter(z => z >= a && z <= b).sort((p, q) => p - q); }

const shells = new Map<PickupKind, THREE.Group>();
function shell(kind: PickupKind, paint: THREE.Material, brake: THREE.Material) {
  const S = STYLE[kind], old = kind === 'old', heavy = kind === 'heavy', B = new Parts(), side = sideOf(S), trim = heavy ? P.chrome : P.black;
  const lid = (z: number) => { const t = clamp((z - 1.15) / (NOSE - 1.15), 0, 1); return (z > 1.15 ? S.cowl + (S.nose - S.cowl) * t ** 1.7 : S.belt) - (z > 2.84 ? (old ? 0.16 : 0.07) * ((z - 2.84) / 0.18) ** 2 : 0); };
  const both = (half: THREE.Vector3[]) => [...half, ...half.slice(0, -1).reverse().map(p => new V(-p.x, p.y, p.z))];
  // cab and hood
  B.put(paint, skin(stations(CAB, NOSE).map(z => { const t = lid(z), r = old ? 0.11 : 0.07, lo = under(z), h: THREE.Vector3[] = []; for (let i = 0; i <= 18; i++) { const y = up(lo, t - r, i); h.push(new V(side(y, z), y, z)); } const e = side(t - r, z) - r; for (let i = 1; i <= 4; i++) { const a = i * Math.PI / 8; h.push(new V(e + Math.cos(a) * r, t - r + Math.sin(a) * r, z)); } for (const f of [0.86, 0.72, 0.6, 0.5, 0.3, 0]) { const hood = z > 1.15 ? 1 - smooth(z, 2.75, 3) : 0; h.push(new V(e * f, t + hood * (0.025 * (1 - f * f) + (heavy ? 0.045 : old ? 0 : 0.022) * smooth(0.72 - f, 0, 0.2)), z)); } return both(h); })));
  // box: outside, over the rail, down the inside and across the floor
  B.put(paint, skin(stations(TAIL, CAB - 0.045).map(z => { const lo = under(z), h: THREE.Vector3[] = []; for (let i = 0; i <= 18; i++) { const y = up(lo, RAIL - 0.03, i); h.push(new V(side(y, z), y, z)); } const e = side(RAIL - 0.03, z); h.push(new V(e - 0.01, RAIL - 0.008, z), new V(e - 0.03, RAIL, z), new V(0.875, RAIL, z), new V(0.862, RAIL - 0.02, z), new V(0.862, FLOOR, z), new V(0, FLOOR, z)); return both(h); })));
  B.box(P.black, 1.74, 0.03, 2.08, 0, FLOOR - 0.005, -2.02); for (let i = 0; i < 7; i++) B.box(P.seam, 0.05, 0.012, 2.04, -0.72 + i * 0.24, FLOOR + 0.008, -2.02);
  B.box(paint, 1.9, RAIL - 0.55, 0.05, 0, (RAIL + 0.55) / 2, CAB - 0.065); for (const x of [-0.925, 0.925]) B.box(heavy || kind === 'new' ? P.black : paint, 0.1, 0.022, 2.1, x, RAIL + 0.006, -2.02, 0.008);
  for (const z of [-AXLE, AXLE]) for (const x of [-1, 1]) { const g = new THREE.CylinderGeometry(ARCH, ARCH, 0.36, 18, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(Math.PI); g.computeBoundingBox(); if (g.boundingBox!.max.y < 0.1) g.rotateX(Math.PI); B.put(P.well, g, x * 0.78, HUB, z); }
  B.box(P.well, 1.24, 0.5, 5.9, 0, 0.74, 0); B.box(P.black, 1.7, 0.1, 2.5, 0, 0.5, 0); // frame, floor pan
  // tailgate end
  const T = new Parts(), C = new Parts(); T.box(paint, 1.74, 0.46, 0.07, 0, 1.27, TAIL + 0.02, 0.02); T.box(paint, 1.5, 0.08, 0.02, 0, 1.44, TAIL - 0.02, 0.008); T.box(P.black, 0.3, 0.05, 0.03, 0, 1.44, TAIL - 0.025, 0.01);
  for (const x of [-1, 1]) C.bar(P.steel, new V(x * 0.865, 1.38, TAIL + 0.05), new V(x * 0.85, HINGE.y + 0.03, TAIL - 0.34), 0.012, 0.012); // cables that hold it level
  B.box(paint, 1.88, 0.42, 0.06, 0, 0.84, TAIL + 0.04);
  for (const x of [-1, 1]) { B.box(paint, 0.1, 0.94, 0.05, x * 0.91, 1.02, TAIL + 0.02); B.box(brake, 0.13, old ? 0.34 : 0.44, 0.07, x * 0.918, old ? 1.2 : 1.23, TAIL - 0.005, 0.02); B.box(P.back, 0.1, 0.07, 0.075, x * 0.918, old ? 1.0 : 1.16, TAIL - 0.008, 0.01); }
  B.box(brake, 0.34, 0.03, 0.03, 0, S.top + 0.01, -0.77);
  const rb = heavy || old ? P.chrome : kind === 'new' ? paint : P.black;
  B.box(rb, 1.96, 0.2, 0.2, 0, 0.62, -3.14, 0.05, 0, 0, old ? 0.018 : 0); B.box(P.black, 1.5, 0.03, 0.17, 0, 0.73, -3.15, 0.01); B.box(P.white, 0.32, 0.15, 0.02, 0, 0.62, -3.245); B.box(P.black, 0.1, 0.1, 0.36, 0, 0.47, -3.14); B.put(P.chrome, new THREE.SphereGeometry(0.032, 10, 8), 0, 0.57, -3.32); B.box(P.black, 0.07, 0.03, 0.16, 0, 0.52, -3.3);
  B.put(P.steel, new THREE.CylinderGeometry(0.045, 0.045, 0.22, 12, 1, true).rotateX(Math.PI / 2), 0.72, 0.43, -2.98);

  // cab glass, then the painted frame around it
  const bw = side(S.belt - 0.02, 0) - 0.06, tw = S.roof, zf = 1.2, zt = zf - 0.54 - S.rake * 0.3, zb = -0.88, zr = old ? -0.79 : -0.76, belt = S.belt - 0.01, top = S.top;
  const pt = (x: number, t: number, z: number) => new V(x * (bw + (tw - bw) * t), belt + (top - belt) * t, z), F = (t: number) => zf + (zt - zf) * t, R = (t: number) => zb + (zr - zb) * t;
  const mid = (k: number, t: number) => F(t) + (R(t) - F(t)) * k;
  for (const x of [-1, 1]) {
    const on = (m: THREE.Material, pts: [number, number][], lift: number) => B.plate(m, pts.map(([k, t]) => pt(x, t, mid(k, t))), lift);
    on(P.glass, [[0, 0], [1, 0], [1, 1], [0, 1]], 0); on(paint, [[0, 0], [0.055, 0], [0.12, 1], [0, 1]], 0.014); on(paint, [[0, 0.9], [1, 0.9], [1, 1], [0, 1]], 0.014); on(trim, [[0, 0], [1, 0], [1, 0.07], [0, 0.07]], 0.018);
    if (S.doors === 2) { on(P.black, [[0.47, 0.05], [0.53, 0.05], [0.53, 0.92], [0.485, 0.92]], 0.016); on(paint, [[0.87, 0], [1, 0], [1, 1], [0.9, 1]], 0.014); }
    else { on(paint, [[0.6, 0], [0.66, 0], [0.655, 1], [0.6, 1]], 0.014); on(paint, [[0.9, 0], [1, 0], [1, 1], [0.92, 1]], 0.014); }
B.rod(paint, pt(x * 0.985, 0, F(0) - 0.02), pt(x * 0.975, 1, F(1) - 0.02), 0.04); B.rod(paint, pt(x * 0.98, 0, R(0) + 0.02), pt(x * 0.97, 1, R(1) + 0.02), 0.045); B.rod(paint, pt(x * 0.975, 0.985, F(0.985) - 0.02), pt(x * 0.975, 0.985, R(0.985) + 0.02), 0.045);
  }
  B.plate(P.glass, [pt(-1, 0, F(0)), pt(1, 0, F(0)), pt(1, 1, F(1)), pt(-1, 1, F(1))]); B.plate(P.glass, [pt(-1, 0, R(0)), pt(1, 0, R(0)), pt(1, 1, R(1)), pt(-1, 1, R(1))]);
  for (const [z] of [[F(1) - 0.02], [R(1) + 0.02]]) B.rod(paint, pt(-0.975, 0.985, z), pt(0.975, 0.985, z), 0.045);
  B.plate(P.black, [pt(-1, 0.93, F(0.93)), pt(1, 0.93, F(0.93)), pt(1, 1, F(1)), pt(-1, 1, F(1))], 0.006); B.plate(paint, [pt(-1, 0.86, R(0.86)), pt(1, 0.86, R(0.86)), pt(1, 1, R(1)), pt(-1, 1, R(1))], 0.008); for (const x of [-0.3, 0.3]) B.bar(P.black, pt(x, 0, R(0) - 0.008), pt(x, 0.86, R(0.86) - 0.008), 0.02, 0.012);
  B.box(P.black, 1.6, 0.03, 0.16, 0, S.cowl + 0.012, 1.22); for (const x of [-0.62, 0.1]) B.bar(P.black, new V(x, S.cowl + 0.03, 1.2), pt(x / bw + 0.55, 0.2, F(0.2) + 0.02), 0.016, 0.016);
  { const rows: THREE.Vector3[][] = [], n = 12; for (let i = 0; i <= n; i++) { const v = i / n * 2 - 1, z = (F(1) + R(1)) / 2 + v * ((F(1) - R(1)) / 2 + 0.03); rows.push(Array.from({ length: n + 1 }, (_, k) => { const u = 1 - k / n * 2; return new V(u * (tw + 0.03), top + (old ? 0.085 : 0.06) * (1 - u ** 4) * (1 - v ** 4) - 0.012, z); })); } B.put(paint, skin(rows)); }
  if (heavy) for (const x of [-0.5, -0.12, 0.12, 0.5, 0]) B.box(P.amber, 0.09, 0.035, 0.05, x, top + 0.035, zt - 0.02, 0.012); // five running lights
  if (kind === 'new') B.box(P.black, 0.05, 0.06, 0.14, 0, top + 0.07, -0.55, 0.02); else B.bar(P.black, new V(0.8, S.cowl, 1.5), new V(0.82, S.cowl + 0.75, 1.36), 0.008, 0.008);

  // doors, handles, mirrors, steps
  const seam = (z: number, lo: number, hi: number) => { for (const x of [-1, 1]) for (let i = 0; i < 14; i++) { const a = lo + (hi - lo) * i / 14, b = lo + (hi - lo) * (i + 1) / 14; B.bar(P.seam, new V(x * (side(a, z) - 0.002), a, z), new V(x * (side(b, z) - 0.002), b, z), 0.013, 0.012); } };
  const mids = S.doors === 2 ? [1.12, 0.1, -0.8] : [1.12, -0.28]; mids.forEach((z, i) => seam(z, S.doors === 2 && i === 2 ? 0.98 : 0.6, S.belt - 0.07)); seam(CAB - 0.022, 0.5, S.belt - 0.03);
  for (const x of [-1, 1]) {
    B.bar(P.seam, new V(x * side(0.6, 0.5), 0.6, 1.12), new V(x * side(0.6, -0.5), 0.6, S.doors === 2 ? -0.72 : -0.28), 0.012, 0.012);
    for (const z of S.doors === 2 ? [0.22, -0.68] : [-0.16]) { const y = S.belt - 0.14, q = side(y, z); B.box(P.black, 0.012, 0.055, 0.2, x * q, y, z, 0.005); B.box(heavy ? P.chrome : old ? P.black : paint, 0.03, 0.03, 0.19, x * (q + 0.022), y + 0.006, z, 0.01); }
    const mz = 0.98, mx = bw + 0.02, my = S.belt + 0.14;
    if (heavy) { for (const y of [my - 0.02, my + 0.24]) B.bar(P.black, new V(x * (mx - 0.06), y, mz), new V(x * (mx + 0.24), y, mz - 0.02), 0.03, 0.025); B.box(paint, 0.2, 0.36, 0.11, x * (mx + 0.3), my + 0.11, mz - 0.02, 0.035); B.box(P.glass, 0.16, 0.2, 0.02, x * (mx + 0.3), my + 0.17, mz - 0.075); B.box(P.glass, 0.16, 0.08, 0.02, x * (mx + 0.3), my, mz - 0.075); B.box(P.amber, 0.06, 0.05, 0.02, x * (mx + 0.37), my + 0.02, mz + 0.036); }
    else { const m = old ? (x > 0 ? P.chrome : P.black) : kind === 'new' ? paint : P.black, h = old ? 0.16 : 0.2; B.bar(P.black, new V(x * (mx - 0.05), my - 0.05, mz), new V(x * (mx + 0.14), my - 0.01, mz), 0.05, 0.03); B.box(m, 0.25, h, 0.11, x * (mx + 0.2), my + 0.04, mz, 0.04); B.box(P.glass, 0.2, h - 0.05, 0.02, x * (mx + 0.2), my + 0.04, mz - 0.055); }
    if (!old) { B.box(heavy ? P.chrome : P.black, 0.13, 0.05, 2.1, x * 0.99, 0.4, 0.1, 0.022); for (const z of [0.9, -0.7]) B.box(P.black, 0.3, 0.04, 0.06, x * 0.84, 0.43, z); }
    for (const z of heavy ? [-2.56, 1.34] : [-2.56]) if (!old || x > 0) B.box(P.rubber, heavy && z < 0 ? 0.42 : 0.3, 0.34, 0.02, x * (heavy && z < 0 ? 0.95 : 0.87), 0.42, z); // Dino lost a flap
    if (x < 0) { const z = -1.3, y = 1.2; B.put(P.seam, new THREE.TorusGeometry(0.085, 0.006, 5, 20).rotateY(Math.PI / 2), -side(y, z), y, z); }
  }
  // hood shut lines
  for (const x of [-1, 1]) for (let i = 0; i < 6; i++) { const a = 1.25 + i * 0.27, b = a + 0.27, at = (z: number) => new V(x * (side(lid(z) - 0.07, z) - (old ? 0.16 : 0.1)), lid(z) + 0.008, z); B.bar(P.seam, at(a), at(b), 0.012, 0.01); }

  // the face: our own, three ways
  const face = NOSE, f0 = 0.56; { const w = side(0.9, face), t = lid(face); B.box(paint, w * 2, t - f0, 0.05, 0, (t + f0) / 2, face - 0.035); }
  if (heavy) { // tall chrome surround with four deep louvres and stacked lamps outboard
    B.box(P.chrome, 1.16, 0.6, 0.09, 0, 1.11, face + 0.01, 0.035); B.box(P.well, 1.02, 0.47, 0.03, 0, 1.11, face + 0.045); for (let i = 0; i < 6; i++) B.box(P.chrome, 1.02, 0.022, 0.06, 0, 0.92 + i * 0.076, face + 0.045, 0.008, 0.6);
    for (const x of [-1, 1]) { B.box(P.black, 0.26, 0.46, 0.09, x * 0.74, 1.14, face - 0.002, 0.03); for (const y of [1.05, 1.24]) B.box(P.lamp, 0.19, 0.13, 0.05, x * 0.74, y, face + 0.035, 0.03); B.box(P.amber, 0.2, 0.04, 0.06, x * 0.74, 0.95, face + 0.03, 0.012); B.box(P.lamp, 0.15, 0.07, 0.03, x * 0.72, 0.6, 3.215, 0.02); for (const q of [0.3]) B.put(P.black, new THREE.TorusGeometry(0.05, 0.016, 8, 14, Math.PI).rotateX(Math.PI / 2), x * q, 0.5, 3.2); }
    B.box(P.chrome, 2.02, 0.3, 0.24, 0, 0.62, 3.1, 0.06); B.box(P.well, 0.8, 0.13, 0.03, 0, 0.62, 3.212);
  } else if (old) { // plain slotted panel, square sealed lamps
    B.box(P.black, 0.98, 0.26, 0.05, 0, 0.9, face + 0.002, 0.015); for (let i = 0; i < 19; i++) B.box(P.steel, 0.008, 0.22, 0.02, -0.45 + i * 0.05, 0.9, face + 0.02); for (let i = 0; i < 5; i++) B.box(P.steel, 0.94, 0.008, 0.024, 0, 0.81 + i * 0.045, face + 0.02);
    for (const x of [-1, 1]) { B.box(P.chrome, 0.3, 0.25, 0.05, x * 0.645, 0.9, face, 0.02); B.box(P.lamp, 0.24, 0.16, 0.04, x * 0.645, 0.925, face + 0.018, 0.015); B.box(P.amber, 0.24, 0.045, 0.04, x * 0.645, 0.81, face + 0.018, 0.01); }
    B.box(P.chrome, 1.9, 0.2, 0.18, 0, 0.62, 3.09, 0.05, 0, 0, -0.022); B.box(P.rust, 0.34, 0.05, 0.185, -0.6, 0.55, 3.092, 0.015); B.box(P.black, 1.5, 0.12, 0.1, 0, 0.47, 3.05, 0.03);
  } else { // low wide mouth under a body-colour brow, thin lamps running into it
    const dark = P.black; B.box(dark, 1.3, 0.42, 0.06, 0, 1.02, face, 0.03); for (let r = 0; r < 5; r++) for (let i = 0; i < 11 - (r % 2); i++) B.box(kind === 'new' ? P.seam : P.steel, 0.085, 0.018, 0.03, (i - (10 - (r % 2)) / 2) * 0.11, 0.87 + r * 0.075, face + 0.028, 0, 0.5); if (kind === 'new') B.box(paint, 1.34, 0.035, 0.07, 0, 1.24, face + 0.004, 0.012);
    for (const x of [-1, 1]) { B.box(dark, 0.3, 0.26, 0.09, x * 0.755, 1.13, face - 0.022, 0.03, 0, x * 0.22); B.box(P.lamp, 0.26, 0.035, 0.05, x * 0.755, 1.23, face + 0.008, 0.012, 0, x * 0.22); for (const q of [0.69, 0.82]) B.box(P.lamp, 0.085, 0.085, 0.05, x * q, 1.13, face + 0.018 - (q - 0.69) * 0.22, 0.02, 0, x * 0.22); B.box(P.amber, 0.04, 0.2, 0.05, x * 0.892, 1.12, face - 0.03, 0.01, 0, x * 0.4); B.box(P.lamp, 0.16, 0.05, 0.03, x * 0.7, 0.62, 3.185, 0.015); }
    B.box(kind === 'new' ? paint : P.black, 1.94, 0.24, 0.22, 0, 0.64, 3.08, 0.07); B.box(dark, 1.1, 0.11, 0.03, 0, 0.62, 3.18, 0.012); B.box(dark, 1.6, 0.1, 0.16, 0, 0.49, 3.06, 0.04); for (const x of [-0.42, 0.42]) B.box(P.chrome, 0.07, 0.05, 0.06, x, 0.52, 3.16, 0.015);
  }
  const g = new THREE.Group(), gate = new THREE.Group(), cables = new THREE.Group(); B.into(g, true); T.into(gate, true); C.into(cables); gate.name = 'gate'; cables.name = 'cables'; gate.position.copy(HINGE); gate.children.forEach(m => (m as THREE.Mesh).geometry.translate(0, -HINGE.y, -HINGE.z)); g.add(gate, cables); return g;
}

const tyre = new THREE.LatheGeometry([[0.26, -0.125], [0.33, -0.15], [0.395, -0.145], [0.422, -0.12], [0.43, -0.09], [0.43, 0.09], [0.422, 0.12], [0.395, 0.145], [0.33, 0.15], [0.26, 0.125]].map(([r, y]) => new THREE.Vector2(r, y)), 30).rotateZ(-Math.PI / 2);
const disc = (r: number, w: number, n = 24) => new THREE.CylinderGeometry(r, r, w, n).rotateZ(Math.PI / 2);
/** A wheel whose good side faces +x. */
function wheel(kind: PickupKind, rear: boolean, spare: boolean) {
  const T = new Parts(), W = new Parts(), turn = (n: number, f: (a: number) => void) => { for (let i = 0; i < n; i++) f(i * Math.PI * 2 / n); }, at = (m: THREE.Material, g: THREE.BufferGeometry, r: number, a: number, x: number) => { g.rotateX(-a); W.put(m, g, x, Math.cos(a) * r, -Math.sin(a) * r); };
  const t = (x: number) => { for (let i = 0; i < 24; i += 1) { const a = i * Math.PI / 12; T.put(P.black, new THREE.BoxGeometry(0.24, 0.012, 0.045).translate(0, 0.428, 0).rotateX(a), x); } T.put(P.rubber, tyre.clone(), x); T.put(P.well, disc(0.262, 0.03), x - 0.02); T.put(P.well, new THREE.CylinderGeometry(0.262, 0.262, 0.24, 24, 1, true).rotateZ(Math.PI / 2), x); };
  if (kind === 'heavy') { const o = rear ? 0.15 : 0; t(o); if (rear) t(-0.17); const face = rear ? o + 0.04 : 0.1; W.put(P.chrome, new THREE.TorusGeometry(0.262, 0.016, 8, 28).rotateY(Math.PI / 2), o + 0.118); W.put(P.chrome, disc(0.255, 0.03), face); turn(8, a => at(P.well, disc(0.034, 0.034, 12), 0.185, a, face)); W.put(P.chrome, disc(0.085, rear ? 0.16 : 0.1, 16), face + 0.05); turn(8, a => at(P.steel, disc(0.012, 0.05, 6), 0.115, a, face + 0.01)); }
  else if (kind === 'new') { t(0); W.put(P.alloy, new THREE.TorusGeometry(0.262, 0.018, 8, 30).rotateY(Math.PI / 2), 0.115); turn(6, a => { for (const s of [-0.1, 0.1]) { const g = new THREE.BoxGeometry(0.035, 0.21, 0.036); g.rotateX(s * 0.9); at(P.alloy, g, 0.155, a + s, 0.105); } }); W.put(P.alloy, disc(0.07, 0.05, 20), 0.108); W.put(P.black, disc(0.04, 0.056, 16), 0.109); }
  else { const m = kind === 'old' ? (spare ? P.black : P.rust) : P.steel; t(0); W.put(m, new THREE.TorusGeometry(0.258, 0.016, 8, 26).rotateY(Math.PI / 2), 0.115); W.put(m, disc(0.25, 0.03), 0.07); W.put(m, new THREE.CylinderGeometry(0.1, 0.16, 0.05, 20).rotateZ(-Math.PI / 2), 0.1); turn(8, a => at(P.well, new THREE.BoxGeometry(0.034, 0.045, 0.07), 0.205, a, 0.071)); W.put(P.black, disc(0.045, 0.03, 12), 0.13); turn(6, a => at(P.chrome, disc(0.011, 0.03, 6), 0.075, a, 0.127)); }
  const g = new THREE.Group(), rim = new THREE.Group(); rim.name = 'rim'; rim.userData.face = kind === 'heavy' && rear ? 0.27 : 0.13; T.into(g); W.into(rim); g.add(rim); return g;
}
const wheels3 = new Map<string, THREE.Group>();

export function makePickup(kind: PickupKind = 'new'): TruckModel {
  const old = kind === 'old', S = STYLE[kind], brake = new THREE.MeshStandardMaterial({ color: '#8e0f0f', emissive: '#ff1a0a', emissiveIntensity: 0.15, roughness: 0.3 }), lamp = P.lamp.clone(), root = new THREE.Group(), body = new THREE.Group(); root.add(body, grounded(3.1, 7.6));
  let made = shells.get(kind); if (!made) { made = shell(kind, old ? (chalk ??= new THREE.MeshStandardMaterial({ map: beater(), roughness: 0.75 })) : P.white, LAMP); shells.set(kind, made); }
  const s = made.clone(); s.traverse(o => { const m = o as THREE.Mesh; if (m.material === LAMP) m.material = brake; if (m.material === P.lamp) m.material = lamp; }); if (old) s.rotation.z = 0.012; body.add(s);
  const bed = new THREE.Group(); bed.position.set(0, FLOOR, -2.0); body.add(bed);
  const front: THREE.Group[] = [], wheels: THREE.Object3D[] = [];
  for (const z of [AXLE, -AXLE]) for (const x of [-1, 1]) {
    const steer = new THREE.Group(), w = new THREE.Group(), spare = old && z < 0 && x > 0, k = `${kind}${z > 0}${spare}`, rear = z < 0; steer.position.set(x * (kind === 'heavy' && rear ? 0.9 : 0.85), HUB, z);
    let g = wheels3.get(k); if (!g) wheels3.set(k, (g = wheel(kind, rear, spare))); const q = g.clone(); if (x < 0) q.rotation.y = Math.PI; w.add(q); steer.add(w); root.add(steer); wheels.push(w); if (!rear) front.push(steer);
  }
  const dz = old ? 0.45 : 0.6, mounts: Mounts = { roof: { y: S.top + (old ? 0.07 : 0.045), z: -0.06, w: 1.35, l: 0.95 }, rail: { y: RAIL + 0.017, x: 0.925, z0: TAIL + 0.1, z1: -1.02 }, door: { x: sideOf(S)(0.9, dz) + 0.006, y: 0.9, z: dz, w: 0.9, h: 0.36 }, tail: { y: 1.24, z: TAIL - 0.035, w: 1.5, h: 0.3 }, front: { y: 0.63, z: 3.22 }, rear: { y: 0.62, z: -3.25 } };
  const spot = (x: number, y: number, z: number, yaw = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = yaw; body.add(g); return g; }, { roof, rail, door, tail, front: f, rear: b } = mounts;
  const mount = { roof: spot(0, roof.y, roof.z), rack: spot(0, rail.y, -2.02), toolbox: spot(0, rail.y, rail.z1 - 0.25), front: spot(0, f.y, f.z), rear: spot(0, b.y, b.z, Math.PI), tail: spot(0, tail.y, tail.z, Math.PI), doorL: spot(door.x, door.y, door.z, Math.PI / 2), doorR: spot(-door.x, door.y, door.z, -Math.PI / 2) };
  const gate = s.getObjectByName('gate')!, cables = s.getObjectByName('cables')!, setGate = (open: number) => { gate.rotation.x = -open * Math.PI / 2; cables.visible = open > 0.95; }; gate.attach(mount.tail); setGate(0);
  return { root, body, front, wheels, bed, brake, lamp, gate, setGate, mount, mounts };
}
const LAMP = new THREE.MeshStandardMaterial();
