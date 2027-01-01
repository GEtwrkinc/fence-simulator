import * as THREE from 'three';
import { TRAFFIC } from './config';
import { box, M } from './models';
import { Box2 } from './world';

function makeCar(color: string) {
  const g = new THREE.Group(), paint = new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.3 });
  g.add(box(1.8, 0.55, 4.3, paint, 0, 0.62, 0, 0.12), box(1.6, 0.5, 2.1, M.glass, 0, 1.12, -0.2, 0.1), box(1.62, 0.06, 1.9, paint, 0, 1.39, -0.2, 0.03));
  for (const x of [-0.86, 0.86]) for (const z of [-1.35, 1.35]) g.add(box(0.24, 0.62, 0.62, M.black, x, 0.31, z, 0.12));
  for (const x of [-0.6, 0.6]) g.add(box(0.34, 0.16, 0.06, M.lamp, x, 0.7, 2.15), box(0.34, 0.14, 0.06, new THREE.MeshStandardMaterial({ color: '#8e0f0f', emissive: '#ff1a0a', emissiveIntensity: 0.3 }), x, 0.72, -2.15));
  return g;
}

/** A few cars on the main road. They keep to their lane and stop for anything in it. Running into one is on you. */
export class Traffic {
  root = new THREE.Group(); solids: Box2[] = []; cars: { m: THREE.Group; x: number; dir: 1 | -1; v: number }[] = [];
  constructor() {
    const colors = ['#b7bcc2', '#2f4f7a', '#7a2f2f', '#e3dccb', '#3c3f44', '#3f6b4e'];
    for (let i = 0; i < TRAFFIC.cars; i++) { const dir = i % 2 ? -1 : 1, m = makeCar(colors[i % colors.length]); m.rotation.y = dir * Math.PI / 2; this.cars.push({ m, x: -230 + i * (460 / TRAFFIC.cars) + (i % 3) * 9, dir, v: TRAFFIC.speed }); this.root.add(m); }
    this.update(0, []);
  }
  /** `blocks` are the footprints of everything else that might be on the road. */
  update(dt: number, blocks: Box2[]) {
    const T = TRAFFIC;
    for (const c of this.cars) {
      const z = c.dir * T.lane; let gap = 1e9;
      const see = (x: number, oz: number, half: number) => { const a = (x - c.x) * c.dir - half; if (a > -2 && Math.abs(oz - z) < 1.9) gap = Math.min(gap, a); };
      for (const b of blocks) if (b.z0 < z + 1 && b.z1 > z - 1) see((b.x0 + b.x1) / 2, z, (b.x1 - b.x0) / 2);
      for (const o of this.cars) if (o !== c && o.dir === c.dir) { const a = (o.x - c.x) * c.dir; see(a < -300 ? o.x + 550 * c.dir : o.x, z, 2.2); }
      const room = gap - 2.2 - T.gap, top = room <= 0 ? 0 : Math.min(T.speed, Math.sqrt(2 * T.brake * room));
      c.v = room <= 0 ? 0 : c.v + THREE.MathUtils.clamp(top - c.v, -T.brake * 2 * dt, 2.5 * dt);
      c.x += c.v * dt * c.dir; if (c.x * c.dir > 275) c.x = -275 * c.dir;
      c.m.position.set(c.x, 0, z);
    }
    this.solids = this.cars.map(c => ({ x0: c.x - 2.1, x1: c.x + 2.1, z0: c.dir * T.lane - 0.9, z1: c.dir * T.lane + 0.9 }));
  }
  /** True if a car is right up against this spot. */
  near(p: THREE.Vector3, r: number) { return this.cars.some(c => Math.hypot(c.x - p.x, c.dir * TRAFFIC.lane - p.z) < r); }
}
