import * as THREE from 'three';
import { TRAFFIC } from './config';
import { grounded } from './look';
import { box, M } from './models';
import { Box2 } from './world';

function makeCar(color: string) {
  const g = new THREE.Group(), paint = new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.3 }); g.add(grounded(3, 6));
  g.add(box(1.8, 0.55, 4.3, paint, 0, 0.62, 0, 0.12), box(1.6, 0.5, 2.1, M.glass, 0, 1.12, -0.2, 0.1), box(1.62, 0.06, 1.9, paint, 0, 1.39, -0.2, 0.03));
  for (const x of [-0.86, 0.86]) for (const z of [-1.35, 1.35]) g.add(box(0.24, 0.62, 0.62, M.black, x, 0.31, z, 0.12));
  for (const x of [-0.6, 0.6]) g.add(box(0.34, 0.16, 0.06, M.lamp, x, 0.7, 2.15), box(0.34, 0.14, 0.06, new THREE.MeshStandardMaterial({ color: '#8e0f0f', emissive: '#ff1a0a', emissiveIntensity: 0.3 }), x, 0.72, -2.15));
  return g;
}

/** A few cars on the main road. They keep to their lane, stop for anything in it, and after a short wait pull out around it: the other lane if nothing is coming, or else the shoulder. Running into one is on you. */
export class Traffic {
  root = new THREE.Group(); solids: Box2[] = []; cars: { m: THREE.Group; x: number; dir: 1 | -1; v: number; oz: number; tz: number; wait: number }[] = [];
  constructor() {
    const colors = ['#b7bcc2', '#2f4f7a', '#7a2f2f', '#e3dccb', '#3c3f44', '#3f6b4e'];
    for (let i = 0; i < TRAFFIC.cars; i++) { const dir = i % 2 ? -1 : 1, m = makeCar(colors[i % colors.length]); m.rotation.y = dir * Math.PI / 2; this.cars.push({ m, x: -230 + i * (460 / TRAFFIC.cars) + (i % 3) * 9, dir, v: TRAFFIC.speed, oz: 0, tz: 0, wait: 0 }); this.root.add(m); }
    this.update(0, []);
  }
  /** `blocks` are the footprints of everything else that might be on the road. */
  update(dt: number, blocks: Box2[]) {
    const T = TRAFFIC;
    for (const c of this.cars) {
      const home = c.dir * T.lane;
      // how far ahead the first thing is, if the car sat `off` metres out of its lane; `from` looks a little behind too
      const ahead = (off: number, from = -2) => { const z = home + off; let gap = 1e9, car = false;
        for (const b of blocks) if (b.z0 < z + 1.15 && b.z1 > z - 1.15) { const a = ((b.x0 + b.x1) / 2 - c.x) * c.dir - (b.x1 - b.x0) / 2; if (a > from && a < gap) { gap = a; car = false; } }
        for (const o of this.cars) if (o !== c) { const oz = o.dir * T.lane + o.oz; if (Math.abs(oz - z) > 1.9) continue; let ox = o.x; if ((ox - c.x) * c.dir < -300) ox += 550 * c.dir;
          const d = (ox - c.x) * c.dir - 2.2, a = from < -2 && o.dir !== c.dir && d > from ? Math.max(from + 0.01, d - 70 - o.v * 3) : d; if (a > from && a < gap) { gap = a; car = true; } } // when pulling out, an oncoming car has to be a long way off
        return { gap, car }; };
      const here = ahead(c.oz), room = here.gap - 2.2 - T.gap, out = Math.abs(c.oz) > 0.1 || c.tz !== 0;
      const top = room <= 0 ? 0 : Math.min(out ? 5 : T.speed, Math.sqrt(2 * T.brake * room));
      c.v = room <= 0 ? 0 : c.v + THREE.MathUtils.clamp(top - c.v, -T.brake * 2 * dt, 2.5 * dt);
      // stuck behind something that is not a car: after a moment, look for a way round, the other lane first and then the shoulder
      c.wait = c.v < 0.3 && !here.car && c.tz === 0 ? c.wait + dt : 0;
      if (c.wait > 2.5) { c.wait = 0; for (const off of [-c.dir * 2 * T.lane, c.dir * 2.4, c.dir * 4.2]) if (ahead(off, -8).gap > 26) { c.tz = off; break; } }
      if (c.tz !== 0 && ahead(0, -7).gap > 16) c.tz = 0; // past it: back into the lane
      if (c.tz !== 0 && c.v < 0.3 && ahead(c.tz).gap < 8 && Math.abs(c.oz - c.tz) < 0.1) c.tz = 0; // the way round closed up: give it up
      if (c.v > 0.4 || Math.abs(c.oz - c.tz) > 0.05) c.oz += THREE.MathUtils.clamp(c.tz - c.oz, -2.2 * dt, 2.2 * dt) * (c.v > 0.4 ? 1 : 0.4);
      c.x += c.v * dt * c.dir; if (c.x * c.dir > 275) { c.x = -275 * c.dir; c.oz = c.tz = 0; }
      c.m.position.set(c.x, 0, home + c.oz); c.m.rotation.y = c.dir * Math.PI / 2 + THREE.MathUtils.clamp((c.tz - c.oz) * 0.12, -0.3, 0.3) * (c.v > 0.4 ? 1 : 0);
    }
    this.solids = this.cars.map(c => ({ x0: c.x - 2.1, x1: c.x + 2.1, z0: c.dir * T.lane + c.oz - 0.9, z1: c.dir * T.lane + c.oz + 0.9 }));
  }
  /** You leaned on the horn. A car stuck behind something looks for a way round sooner. Tells you how far off the nearest car is. */
  honk(p: THREE.Vector3, big: boolean) { let best = 1e9; for (const c of this.cars) { const d = Math.hypot(c.x - p.x, c.dir * TRAFFIC.lane + c.oz - p.z); best = Math.min(best, d); if (d < (big ? 45 : 22) && c.v < 0.3) c.wait += big ? 9 : 1; } return best; }
  /** True if a car is right up against this spot. */
  near(p: THREE.Vector3, r: number) { return this.cars.some(c => Math.hypot(c.x - p.x, c.dir * TRAFFIC.lane + c.oz - p.z) < r); }
}
