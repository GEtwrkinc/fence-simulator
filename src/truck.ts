import * as THREE from 'three';
import { cutFrom } from './surface';
import { DRIVE, TOW, TRUCKS, TruckSpec } from './config';
import { Bed } from './job';
import type { Look } from './models';
import { box, look, M, makeTruck, pipeGeo } from './models';
import { Box2, gateFrame } from './world';

export class Truck {
  m: ReturnType<typeof makeTruck>; pos = new THREE.Vector3(); yaw = 0; v = 0; steer = 0; private load = new THREE.Group(); private sig = ''; private gate = 0; private pitch = 0;
  constructor(public spec: TruckSpec = TRUCKS[0]) { this.m = makeTruck(spec.body); this.m.bed.add(this.load); this.home(); }
  home() { this.pos.set(this.spec.at[0], 0, this.spec.at[1]); this.yaw = this.spec.at[2]; this.v = this.steer = 0; this.place(); }
  place() { this.m.root.position.copy(this.pos); this.m.root.rotation.y = this.yaw; }
  solids(): Box2[] { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); return [-2.2, -0.75, 0.75, 2.2].map(o => ({ x0: this.pos.x + s * o - 0.9, x1: this.pos.x + s * o + 0.9, z0: this.pos.z + c * o - 0.9, z1: this.pos.z + c * o + 0.9 })); }
  get fwd() { return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  get door() { return this.pos.clone().add(new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).multiplyScalar(1.9)).addScaledVector(this.fwd, 0.5); }
  get kmh() { return Math.abs(this.v) * 3.6; }

  private blocked(p: THREE.Vector3, yaw: number, solids: Box2[]) {
    const s = Math.sin(yaw), c = Math.cos(yaw);
    for (const o of [-2.2, -0.75, 0.75, 2.2]) { const x = p.x + s * o, z = p.z + c * o; for (const b of solids) { const dx = x - Math.max(b.x0, Math.min(x, b.x1)), dz = z - Math.max(b.z0, Math.min(z, b.z1)); if (dx * dx + dz * dz < 1.1) return true; } }
    return Math.abs(p.x) > 250 || p.z > 60 || p.z < -128;
  }
  /** Returns impact speed if it ran into something. */
  update(dt: number, gas: number, turn: number, driving: boolean, solids: Box2[], tow?: (p: THREE.Vector3, yaw: number) => boolean): number {
    const D = DRIVE, S = this.spec, v0 = this.v;
    if (!driving) this.v -= Math.sign(this.v) * Math.min(Math.abs(this.v), D.brake * dt);
    else if (gas && Math.sign(gas) !== Math.sign(this.v) && Math.abs(this.v) > 0.4) this.v += Math.sign(gas) * D.brake * Math.abs(gas) * dt;
    else { const top = gas < 0 ? (tow ? TOW.maxRev : D.maxRev) : D.maxFwd * S.top; this.v += gas * D.accel * S.accel * (tow ? S.tow : 1) * Math.max(0, 1 - Math.abs(this.v) / top) * dt; if (!gas) this.v -= Math.sign(this.v) * Math.min(Math.abs(this.v), (D.roll + D.drag * Math.abs(this.v)) * dt); }
    const lim = THREE.MathUtils.lerp(D.steerLow, D.steerHigh, Math.min(1, Math.abs(this.v) / D.maxFwd)) * S.steer, want = turn * lim;
    this.steer += (want - this.steer) * Math.min(1, dt * 5);
    const yaw = this.yaw - (this.v / D.wheelbase) * Math.tan(this.steer) * dt, p = this.pos.clone().add(new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(this.v * dt));
    let hit = 0;
    if (this.v && this.blocked(p, yaw, solids) && !this.blocked(this.pos, this.yaw, solids) || (this.v && tow && !tow(p, yaw))) { hit = Math.abs(this.v); this.v *= -0.15; } else { this.pos.copy(p); this.yaw = yaw; }
    this.pitch += ((v0 - this.v) / Math.max(dt, 0.001) * 0.004 - this.pitch) * Math.min(1, dt * 6);
    this.m.root.position.copy(this.pos); this.m.root.rotation.y = this.yaw; this.m.body.rotation.x = THREE.MathUtils.clamp(this.pitch, -0.05, 0.05); this.m.body.rotation.z = -this.steer * this.v * 0.006;
    this.m.front.forEach(f => (f.rotation.y = -this.steer)); this.m.wheels.forEach(w => (w.rotation.x += this.v * dt / 0.43));
    this.m.brake.emissiveIntensity = driving && gas < 0 && this.v > 0.3 ? 3 : 0.15;
    return hit;
  }
  /** What you loaded is what you see in the box. */
  showLoad(b: Bed, dt: number) {
    const down = b.posts + b.rails > 0 ? 1 : 0; if (this.gate !== down) { this.gate = down ? Math.min(1, this.gate + dt * 2.5) : Math.max(0, this.gate - dt * 2.5); this.m.setGate(this.gate); } // posts and rails are longer than the box
    const sig = Object.values(b).join() + look().sig; if (sig === this.sig) return; this.sig = sig; fillLoad(this.load, b);
  }
}

const MESH_ROLL = 8; // 4 ft pieces that go in one roll
/** Chain link comes rolled up. Two wide, stacked. */
function meshRolls(n: number, L: Look) { return Array.from({ length: n }, (_, i) => { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 1.5, 14).rotateX(Math.PI / 2), L.main), core = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.51, 10).rotateX(Math.PI / 2), M.black); r.add(core); r.castShadow = true; r.position.set(0.36 + (i % 2) * 0.32, 0.155 + ((i / 2) | 0) * 0.32, 0); return r; }); }
/** Stacks material into a group. Used by the truck, the delivery flatbed and the pile on site. */
export function fillLoad(g0: THREE.Group, b: Bed, pipeLen = 3.6) {
  g0.clear(); const L = look(), steel = L.chain;
  const row = (n: number, per: number, w: number, h: number, len: number, mat: THREE.Material, x: number, y: number, z = 0.0) => { if (!n) return; const im = new THREE.InstancedMesh(steel ? pipeGeo(h * 0.47, len, 'z') : cutFrom(new THREE.BoxGeometry(w * 0.94, h * 0.92, len), [w, h, len]), mat, n), m = new THREE.Matrix4(); for (let i = 0; i < n; i++) im.setMatrixAt(i, m.makeTranslation(x + (i % per) * w, y + h * (((i / per) | 0) + 0.5), z)); im.castShadow = true; g0.add(im); };
  row(b.posts, 4, steel ? 0.085 : 0.11, steel ? 0.08 : 0.11, 2.7, L.main, -0.72, 0, -0.35); row(b.rails, 4, steel ? 0.06 : 0.1, 0.05, steel ? pipeLen : 2.4, L.dark, -0.2, 0, steel ? 1 - pipeLen / 2 : -0.2); if (steel && b.boards > 0) g0.add(...meshRolls(Math.ceil(b.boards / MESH_ROLL), L)); else if (!steel) row(Math.ceil(b.boards / 2), 5, 0.15, 0.03, L.picket ? 1.2 : 1.85, L.main, 0.2, 0);
  // bags sit on whatever is really under them, or on the ground
  const pile = { posts: Math.ceil(b.posts / 4) * (steel ? 0.08 : 0.11), rails: Math.ceil(b.rails / 4) * 0.05, boards: steel ? Math.ceil(b.boards / MESH_ROLL / 2) * 0.32 : Math.ceil(Math.ceil(b.boards / 2) / 5) * 0.03 };
  const under = (x: number) => (x < -0.27 ? pile.posts : x < 0.13 ? pile.rails : pile.boards), base = Math.max(pile.posts, pile.rails, pile.boards);
  for (let i = 0; i < Math.min(b.bags, 30); i++) { const x = -0.58 + (i % 4) * 0.39; g0.add(box(0.42, 0.14, 0.34, M.bag, x, under(x) + 0.07 + ((i / 8) | 0) * 0.14, 0.7 - (((i % 8) / 4) | 0) * 0.37, 0.05)); }
  if (b.gate) { const g = gateFrame(L); g.rotation.set(0, 0, 1.45); g.position.set(0.85, base + 0.24, -0.1); g0.add(g); }
}
