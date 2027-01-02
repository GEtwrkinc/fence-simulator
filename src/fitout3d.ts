import * as THREE from 'three';
import type { Books } from './biz';
import * as T from './fitout';
import { box, M, pipe } from './models';
import type { Truck } from './truck';

const std = (color: string, roughness: number, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const KIT = { tin: std('#c3c8cc', 0.32, 0.85), polish: std('#eef1f3', 0.1, 1), black: std('#141517', 0.5, 0.3), ladder: std('#e07a22', 0.6), lens: std('#4a3208', 0.3) };
/** Steel that should show the sky. */
export const FIT_SHINE = Object.values(KIT);

/** The sign: company name over a stripe. Used on the doors and as the picture on the lettering sheet. */
export function drawSign(c: HTMLCanvasElement, name: string, color: string) {
  c.width = 768; c.height = 288; const g = c.getContext('2d')!; g.clearRect(0, 0, 768, 288); g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  const face = (px: number) => `800 ${px}px "Barlow","Avenir Next","Segoe UI",system-ui,sans-serif`, words = name.split(' '); let lines = [name];
  if (name.length > 11 && words.length > 1) { let best = 1e9; for (let i = 1; i < words.length; i++) { const two = [words.slice(0, i).join(' '), words.slice(i).join(' ')], w = Math.max(two[0].length, two[1].length); if (w < best) { best = w; lines = two; } } }
  let px = lines.length > 1 ? 104 : 150; g.font = face(px); const wide = Math.max(...lines.map(l => g.measureText(l).width)); if (wide > 724) { px *= 724 / wide; g.font = face(px); }
  lines.forEach((l, i) => g.fillText(l, 384, lines.length > 1 ? 62 + i * 108 : 106)); g.beginPath(); g.moveTo(40, 238); g.lineTo(744, 238); g.lineTo(728, 266); g.lineTo(24, 266); g.fill();
}

type Spot = 'roof' | 'rack' | 'toolbox' | 'front' | 'rear' | 'doorL' | 'doorR' | 'tail';
/** Where things bolt on, in the body's own metres. */
interface Mounts { roof: { y: number; z: number; w: number; l: number }; rail: { y: number; x: number; z0: number; z1: number }; door: { x: number; y: number; z: number; w: number; h: number }; tail: { y: number; z: number; w: number; h: number }; front: { y: number; z: number }; rear: { y: number; z: number } }
const PLAIN: Mounts = { roof: { y: 2.11, z: -0.1, w: 1.5, l: 1.3 }, rail: { y: 1.49, x: 0.96, z0: -3.05, z1: -0.95 }, door: { x: 1.01, y: 1.05, z: 0.02, w: 1.2, h: 0.5 }, tail: { y: 1.2, z: -3.115, w: 1.8, h: 0.45 }, front: { y: 0.58, z: 3.21 }, rear: { y: 0.58, z: -3.25 } };
function hookUp(m: Truck['m']) {
  const x = m as Truck['m'] & { lamp?: THREE.MeshStandardMaterial; mounts?: Mounts }, q = x.mounts ?? PLAIN;
  if (!x.lamp) { const l = (x.lamp = M.lamp.clone()); m.body.traverse(o => { const q = o as THREE.Mesh; if (q.material === M.lamp) q.material = l; }); }
  const at = (px: number, y: number, z: number, ry = 0) => { const g = new THREE.Group(); g.position.set(px, y, z); g.rotation.y = ry; m.body.add(g); return g; };
  const tail = at(0, q.tail.y, q.tail.z, Math.PI); m.gate.attach(tail); // swings with the tailgate
  return { lamp: x.lamp, q, mount: { roof: at(0, q.roof.y, q.roof.z), rack: at(0, q.rail.y, (q.rail.z0 + q.rail.z1) / 2), toolbox: at(0, q.rail.y, q.rail.z1 - 0.27), front: at(0, q.front.y, q.front.z), rear: at(0, q.rear.y, q.rear.z, Math.PI), doorL: at(q.door.x, q.door.y, q.door.z, Math.PI / 2), doorR: at(-q.door.x, q.door.y, q.door.z, -Math.PI / 2), tail } as Record<Spot, THREE.Group> };
}
/** Everything bolted to one truck, and its lights. Hangs off the truck's mounts, so it fits whatever body is under it. */
export class FitView {
  private sig = ''; private added: THREE.Object3D[] = []; private own: { dispose(): void }[] = []; private amber: THREE.MeshStandardMaterial[] = []; private t = 0;
  private lamp: THREE.MeshStandardMaterial; private mount: Record<Spot, THREE.Group>; private q: Mounts; private pool: THREE.Mesh; private stock: THREE.Object3D[][];
  constructor(private truck: Truck) {
    const m = truck.m; ({ lamp: this.lamp, mount: this.mount, q: this.q } = hookUp(m)); this.stock = m.wheels.map(w => { const r = w.getObjectByName('rim'); return r ? [r] : w.children.slice(1); });
    const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d')!, q = g.createRadialGradient(32, 92, 2, 32, 70, 58); q.addColorStop(0, 'rgba(255,240,205,1)'); q.addColorStop(1, 'rgba(255,240,205,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 128);
    this.pool = new THREE.Mesh(new THREE.PlaneGeometry(6, 11).rotateX(-Math.PI / 2).rotateY(Math.PI), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.pool.position.set(0, 0.07, 8.4); this.pool.visible = false; m.root.add(this.pool);
  }
  private put(at: Spot, ...o: THREE.Object3D[]) { this.mount[at].add(...o); this.added.push(...o); }
  /** Bolts on what the books say is on this truck. */
  show(b: Books) {
    const on = T.partsOn(b, this.truck.spec.id).map(p => p.id), sig = on.join() + (on.includes('letters') ? T.nameOf(b) + T.colorOf(b) : ''); if (sig === this.sig) return; this.sig = sig;
    for (const o of this.added) { o.removeFromParent(); o.traverse(x => (x as THREE.Mesh).geometry?.dispose()); } this.own.forEach(o => o.dispose()); this.added = []; this.own = []; this.amber = [];
    const has = (id: string) => on.includes(id);
    if (has('letters')) {
      const c = document.createElement('canvas'); drawSign(c, T.nameOf(b), T.colorOf(b)); const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
      const mat = new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); this.own.push(map, mat);
      for (const at of ['doorL', 'doorR', 'tail'] as const) { const d = at === 'tail' ? this.q.tail : this.q.door, w = Math.min(1.1, d.w * 0.94, d.h * 2.5), s = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.375), mat); s.position.z = 0.012; s.receiveShadow = true; this.put(at, s); }
    }
    if (has('rack')) {
      const K = KIT.black, W = this.q.rail.x - 0.02, H = Math.max(0.8, this.q.roof.y - this.q.rail.y + 0.16), parts: THREE.Object3D[] = []; for (const x of [-W, W]) { parts.push(pipe(0.028, 2.5, 'z', K, x, H, 0.22)); for (const z of [-0.95, 0.42]) parts.push(pipe(0.028, H, 'y', K, x, H / 2, z)); }
      for (const z of [-0.95, 0.42, 1.42]) parts.push(pipe(0.026, W * 2, 'x', K, 0, H, z));
      for (const x of [0.28, 0.66]) parts.push(box(0.035, 0.08, 3, KIT.ladder, x, H + 0.07, 0.1)); for (let i = 0; i < 10; i++) parts.push(pipe(0.014, 0.38, 'x', KIT.tin, 0.47, H + 0.07, -1.25 + i * 0.3)); this.put('rack', ...parts);
    }
    if (has('box')) { const w = has('stacks') ? 1.36 : 1.86; this.put('toolbox', box(w, 0.34, 0.44, KIT.tin, 0, 0.1, 0, 0.02), box(w + 0.05, 0.05, 0.47, KIT.tin, 0, 0.29, 0, 0.015), box(1.96, 0.03, 0.3, KIT.tin, 0, 0.015, 0), ...[-0.4, 0.4].map(x => box(0.12, 0.05, 0.03, KIT.black, x * w / 1.3, 0.24, -0.235))); }
    if (has('stacks')) for (const x of [-0.8, 0.8]) { const tip = pipe(0.062, 0.2, 'y', KIT.polish, x, 1.06, 0.1); tip.rotation.x = -0.35; this.put('toolbox', pipe(0.058, 1.4, 'y', KIT.polish, x, 0.3, 0.14), pipe(0.072, 0.5, 'y', KIT.tin, x, 0.42, 0.14), tip); }
    if (has('light')) { const L = [0, 1].map(() => { const m = new THREE.MeshStandardMaterial({ color: '#c9760a', emissive: '#ff9a1a', emissiveIntensity: 0.2, roughness: 0.25 }); this.own.push(m); return m; }); this.amber = L; this.put('roof', box(1.24, 0.045, 0.2, KIT.black, 0, 0.05, 0, 0.01), ...[-0.5, -0.3, -0.1, 0.1, 0.3, 0.5].map((x, i) => box(0.18, 0.1, 0.19, L[+(i > 2)], x, 0.12, 0, 0.03)), ...[-0.5, 0.5].map(x => box(0.06, 0.05, 0.1, KIT.black, x, 0.015, 0))); }
    if (has('bar')) {
      const K = KIT.black, parts: THREE.Object3D[] = [pipe(0.035, 1.1, 'x', K, 0, 0.62, 0.17), pipe(0.03, 1.1, 'x', K, 0, 0.3, 0.17)]; for (const x of [-0.52, 0.52]) parts.push(pipe(0.035, 0.72, 'y', K, x, 0.27, 0.17), box(0.05, 0.1, 0.2, K, x, 0, 0.08));
      for (const x of [-0.25, 0.25]) { parts.push(pipe(0.1, 0.08, 'z', K, x, 0.45, 0.16)); const lens = new THREE.Mesh(new THREE.CircleGeometry(0.085, 20), this.lamp); lens.position.set(x, 0.45, 0.205); parts.push(lens); } this.put('front', ...parts);
    }
    const shoes = has('alloy') || has('mud'); this.stock.forEach(l => l.forEach(o => (o.visible = !shoes)));
    if (shoes) for (const w of this.truck.m.wheels) { const r = w.getObjectByName('rim'), face = (r?.userData.face as number) ?? 0.16, R = (r?.userData.tire as number) ?? 0.43, o = has('mud') ? this.mud(R) : this.alloy(); o.scale.x = Math.max(1, Math.abs(face) / 0.16); w.add(o); this.added.push(o); }
  }
  private alloy() { const g = new THREE.Group(); g.add(pipe(0.285, 0.27, 'x', KIT.black)); const r = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.026, 8, 30).rotateY(Math.PI / 2), KIT.polish), r2 = r.clone(); r.position.x = 0.15; r2.position.x = -0.15; g.add(r, r2, pipe(0.07, 0.34, 'x', KIT.polish)); for (let i = 0; i < 4; i++) { const s = box(0.315, 0.055, 0.54, KIT.polish, 0, 0, 0, 0.015); s.rotation.x = i * Math.PI / 4; g.add(s); } return g; }
  private mud(R: number) {
    const g = new THREE.Group(); g.add(pipe(0.285, 0.315, 'x', KIT.black), pipe(0.08, 0.35, 'x', KIT.black)); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; g.add(pipe(0.02, 0.335, 'x', KIT.tin, 0, Math.cos(a) * 0.15, Math.sin(a) * 0.15)); }
    const n = 22, im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.15, 0.045, 0.06), M.rubber, n * 2), m = new THREE.Matrix4(), q = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), one = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2; m.compose(new THREE.Vector3(i % 2 ? 0.085 : -0.085, Math.cos(a) * R, Math.sin(a) * R), q.setFromAxisAngle(X, a), one); im.setMatrixAt(i, m); } im.castShadow = true; g.add(im); return g;
  }
  /** `wet` is a dark day with rain. The light bar runs when you are parked at a job. */
  lights(dt: number, driving: boolean, wet: boolean, parked: boolean) {
    this.t += dt; this.lamp.emissiveIntensity = driving ? (wet ? 5 : 1.6) : 0.25; this.pool.visible = driving && wet; if (wet && driving) this.truck.m.brake.emissiveIntensity = Math.max(0.9, this.truck.m.brake.emissiveIntensity);
    const p = this.t * 1.5 % 1; this.amber.forEach((m, i) => (m.emissiveIntensity = parked ? ((p + i * 0.5) % 1 < 0.14 || ((p + i * 0.5) % 1 > 0.24 && (p + i * 0.5) % 1 < 0.38) ? 6 : 0.3) : 0.25));
  }
}
