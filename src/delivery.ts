import * as THREE from 'three';
import { DELIVERY } from './config';
import { Bed } from './job';
import { makeFlatbed } from './models';
import { fillLoad } from './truck';
import { Box2, DROP, GATE } from './world';

type State = 'idle' | 'in' | 'unload' | 'back' | 'out';
const path = (...p: [number, number][]) => new THREE.CatmullRomCurve3(p.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
const LANE = 2.5, TO_SITE = path([-246, LANE], [-120, LANE], [40, LANE], [DROP.x, LANE]), TO_YARD = path([-246, LANE], [-190, LANE], [-152, LANE], [-141, LANE], [-133, -2], [-130, -10], [-130, -18], [-130, -24]);

/** The lumber yard's flatbed. It drives the real road, waits if it is blocked, drops the load and leaves. */
export class Delivery {
  root = new THREE.Group(); state: State = 'idle'; solids: Box2[] = []; blocked = false;
  private load = new THREE.Group(); private wheels: THREE.Object3D[]; private curve = TO_SITE; private s = 0; private v = 0; private t = 0; private yard = false; private yaw = 0;
  constructor() { const m = makeFlatbed(); this.root.add(m.root); this.wheels = m.wheels; this.load.position.set(0, 1.12, -1.4); this.root.add(this.load); this.root.visible = false; }
  get busy() { return this.state !== 'idle'; }
  get pos() { return this.root.position; }
  reset() { this.state = 'idle'; this.root.visible = false; this.solids = []; this.blocked = false; }
  send(yard: boolean, mats: Bed) { this.yard = yard; this.curve = yard ? TO_YARD : TO_SITE; this.s = 0; this.v = 10; this.state = 'in'; fillLoad(this.load, mats); this.root.visible = true; this.place(0); }

  private place(move: number) {
    const u = THREE.MathUtils.clamp(this.s / this.curve.getLength(), 0, 1), t = this.curve.getTangentAt(u);
    this.root.position.copy(this.curve.getPointAt(u)); this.yaw = Math.atan2(t.x, t.z); this.root.rotation.y = this.yaw; this.wheels.forEach(w => (w.rotation.x += move / 0.48));
    const hx = Math.abs(Math.sin(this.yaw)) * 4.2 + Math.abs(Math.cos(this.yaw)) * 1.15, hz = Math.abs(Math.cos(this.yaw)) * 4.2 + Math.abs(Math.sin(this.yaw)) * 1.15, p = this.root.position;
    this.solids = [{ x0: p.x - hx, x1: p.x + hx, z0: p.z - hz, z1: p.z + hz }];
  }
  /** Returns true on the frame the material hits the ground. */
  update(dt: number, gateOpen: number, others: THREE.Vector3[]): boolean {
    if (this.state === 'idle') return false;
    const len = this.curve.getLength(), dir = this.state === 'back' ? -1 : 1;
    if (this.state === 'unload') {
      this.t += dt; this.v = 0; if (this.t < DELIVERY.unloadSec) return false;
      this.load.clear(); this.state = this.yard ? 'back' : 'out';
      if (!this.yard) { this.curve = path([this.pos.x, LANE], [200, LANE], [249, LANE]); this.s = 0; }
      return true;
    }
    // someone in the way?
    const f = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(dir);
    this.blocked = others.some(o => { const d = o.clone().sub(this.pos), along = d.dot(f); return along > 0 && along < 11 && Math.abs(d.x * f.z - d.z * f.x) < 2.6; });
    const shut = this.yard && gateOpen < 0.97 && Math.abs(this.pos.z - GATE.z) < 14 && Math.abs(this.pos.x - GATE.x) < 14 && (this.state === 'in' ? this.pos.z > GATE.z + 4 : this.pos.z < GATE.z - 3);
    const left = this.state === 'back' ? this.s - (len - 46) : len - this.s;
    const top = this.blocked || shut ? 0 : Math.min(this.yard && this.s > len - 62 ? 4.2 : 13, this.state === 'out' ? 13 : Math.sqrt(5 * Math.max(0, left)) + 0.25);
    this.v += THREE.MathUtils.clamp(top - this.v, -9 * dt, 3.5 * dt);
    this.s += this.v * dt * dir; this.place(this.v * dt * dir);
    if (left < 0.3) {
      if (this.state === 'in') { this.state = 'unload'; this.t = 0; }
      else if (this.state === 'back') { this.curve = path([this.pos.x, this.pos.z], [this.pos.x + 30, LANE], [0, LANE], [249, LANE]); this.s = 0; this.v = 0; this.yard = false; this.state = 'out'; }
      else this.reset();
    }
    return false;
  }
}
