import * as THREE from 'three';
import { DELIVERY } from './config';
import { Bed } from './job';
import { look, makeFlatbed, makeForklift, makePerson, swing } from './models';
import { fillLoad } from './truck';
import { Box2, DROP, GATE } from './world';

type State = 'idle' | 'in' | 'unload' | 'back' | 'out';
const path = (...p: [number, number][]) => new THREE.CatmullRomCurve3(p.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
const LANE = 2.5, toSite = () => path([-246, LANE], [(DROP.x - 246) / 2, LANE], [DROP.x - 20, LANE], [DROP.x, LANE]), TO_YARD = path([-246, LANE], [-190, LANE], [-152, LANE], [-141, LANE], [-133, -2], [-130, -10], [-130, -18], [-130, -24]);

/** The lumber yard's flatbed. It drives the real road, waits if it is blocked, drops the load and leaves. */
export class Delivery {
  root = new THREE.Group(); state: State = 'idle'; solids: Box2[] = []; blocked = false;
  private load = new THREE.Group(); private wheels: THREE.Object3D[]; private curve = toSite(); private s = 0; private v = 0; private t = 0; private yard = false; private yaw = 0;
  /** The driver and the forklift, which leave the truck, so they live beside it in the scene. */
  extras = new THREE.Group(); private fork = makeForklift(); private man = makePerson('#1d5c3a', '#f4f4f0'); private drop = new THREE.Vector3(); private landed = false;
  private at(x: number, z: number) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); return new THREE.Vector3(this.pos.x + s * z - c * x, 0, this.pos.z + c * z + s * x); }
  private ride() { this.fork.root.position.copy(this.at(0, -5.1)).setY(0.55); this.fork.root.rotation.y = this.yaw + Math.PI; this.fork.bundle.visible = this.man.root.visible = false; this.extras.visible = this.root.visible; }
  /** Driver hops out, drops the forklift off the back, picks the load off the deck and sets it down. */
  private unload(u: number, dt: number): boolean {
    const side = Math.sign(this.drop.clone().sub(this.pos).dot(this.at(1, 0).sub(this.pos))) || 1, f = this.fork, m = this.man;
    const cab = this.at(side * 1.7, 2.6), hop = this.at(side * 1.7, -5.6), off = this.at(0, -7), deck = this.at(side * 3.4, -1.4), set = this.drop.clone().lerp(deck, 2.3 / Math.max(2.4, deck.distanceTo(this.drop)));
    const legs: [number, THREE.Vector3, THREE.Vector3][] = [[0.2, this.at(0, -5.1), off], [0.32, off, deck], [0.4, deck, deck], [0.58, deck, set], [0.64, set, set], [0.82, set, off], [0.9, off, this.at(0, -5.1)]];
    const seg = (t: number, a: number, b: number) => THREE.MathUtils.clamp((t - a) / (b - a), 0, 1);
    m.root.visible = true; f.bundle.visible = u > 0.36 && u < 0.61;
    if (u < 0.12 || u > 0.9) { const k = u < 0.12 ? seg(u, 0, 0.12) : 1 - seg(u, 0.9, 1), p = cab.clone().lerp(hop, k); m.root.position.copy(p); m.root.rotation.y = this.yaw + (u < 0.12 ? Math.PI : 0); swing(m, u * 90, 0.6); }
    else { swing(m, 0, 0); m.root.position.copy(f.root.position).setY(f.root.position.y + 0.32).addScaledVector(new THREE.Vector3(Math.sin(f.root.rotation.y), 0, Math.cos(f.root.rotation.y)), -0.5); m.root.rotation.y = f.root.rotation.y; }
    let a0 = 0.12; for (const [b, from, to] of legs) { if (u <= b || b === 0.9) { const k = seg(u, a0, b), p = from.clone().lerp(to, k * k * (3 - 2 * k)); f.root.position.copy(p).setY(u < 0.16 || u > 0.86 ? 0.55 * (u < 0.5 ? 1 - seg(u, 0.12, 0.16) : seg(u, 0.86, 0.9)) : 0); if (from.distanceTo(to) > 0.2 && u > 0.2 && u < 0.82) { const d = to.clone().sub(from), want = Math.atan2(d.x, d.z) + (b === 0.82 ? Math.PI : 0); f.root.rotation.y += Math.atan2(Math.sin(want - f.root.rotation.y), Math.cos(want - f.root.rotation.y)) * Math.min(1, dt * 6); } break; } a0 = b; }
    if (u > 0.32 && u < 0.4) { const d = this.pos.clone().sub(f.root.position), want = Math.atan2(d.x, d.z); f.root.rotation.y += Math.atan2(Math.sin(want - f.root.rotation.y), Math.cos(want - f.root.rotation.y)) * Math.min(1, dt * 6); }
    f.lift.position.y = 0.2 + 1.05 * (u < 0.5 ? seg(u, 0.32, 0.36) - seg(u, 0.42, 0.5) : 0);
    if (u > 0.36) this.load.clear();
    if (u > 0.61 && !this.landed) { this.landed = true; return true; }
    return false;
  }
  constructor() { const m = makeFlatbed(); this.extras.add(this.fork.root, this.man.root); this.extras.visible = false; this.root.add(m.root); this.wheels = m.wheels; this.load.position.set(0, 1.12, -1.4); this.root.add(this.load); this.root.visible = false; }
  get busy() { return this.state !== 'idle'; }
  get pos() { return this.root.position; }
  reset() { this.state = 'idle'; this.root.visible = this.extras.visible = false; this.solids = []; this.blocked = false; }
  send(yard: boolean, mats: Bed) { this.yard = yard; this.curve = yard ? TO_YARD : toSite(); this.s = 0; this.v = 10; this.state = 'in'; fillLoad(this.load, mats); (this.fork.bundle.children[0] as THREE.Mesh).material = look().main; this.root.visible = true; this.landed = false; this.place(0); }

  private place(move: number) {
    const u = THREE.MathUtils.clamp(this.s / this.curve.getLength(), 0, 1), t = this.curve.getTangentAt(u);
    this.root.position.copy(this.curve.getPointAt(u)); this.yaw = Math.atan2(t.x, t.z); this.root.rotation.y = this.yaw; this.wheels.forEach(w => (w.rotation.x += move / 0.48));
    const hx = Math.abs(Math.sin(this.yaw)) * 4.2 + Math.abs(Math.cos(this.yaw)) * 1.15, hz = Math.abs(Math.cos(this.yaw)) * 4.2 + Math.abs(Math.sin(this.yaw)) * 1.15, p = this.root.position;
    if (this.state !== 'unload') this.ride();
    this.solids = [{ x0: p.x - hx, x1: p.x + hx, z0: p.z - hz, z1: p.z + hz }];
  }
  /** Returns true on the frame the material hits the ground. */
  update(dt: number, gateOpen: number, others: THREE.Vector3[]): boolean {
    if (this.state === 'idle') return false;
    const len = this.curve.getLength(), dir = this.state === 'back' ? -1 : 1;
    if (this.state === 'unload') {
      this.t += dt; this.v = 0; if (this.t < DELIVERY.unloadSec) return this.unload(this.t / DELIVERY.unloadSec, dt);
      this.ride(); this.state = this.yard ? 'back' : 'out';
      if (!this.yard) { this.curve = path([this.pos.x, LANE], [200, LANE], [249, LANE]); this.s = 0; }
      return false;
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
      if (this.state === 'in') { this.state = 'unload'; this.t = 0; this.drop.copy(this.yard ? this.at(-6, -1.4) : DROP); }
      else if (this.state === 'back') { this.curve = path([this.pos.x, this.pos.z], [this.pos.x + 30, LANE], [0, LANE], [249, LANE]); this.s = 0; this.v = 0; this.yard = false; this.state = 'out'; }
      else this.reset();
    }
    return false;
  }
}
