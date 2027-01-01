import * as THREE from 'three';
import { HELPER, HOURS } from './config';
import { Job } from './job';
import { box, M, makePerson, swing } from './models';
import { Rig } from './rig';
import { SITE } from './world';

/** The hired hand. Day one runs the dirt to the dump trailer. Day two feeds you boards, so bays go up faster. */
export class Helper {
  p = makePerson('#d8c23a', '#f2f2f2'); root = this.p.root; load = 0; private ph = 0; private bucket = box(0.3, 0.26, 0.3, M.black, 0, -0.72, 0.1, 0.03);
  constructor() { this.p.arms[0].add(this.bucket); this.root.visible = false; }
  /** On site and working, so building goes faster. */
  get onSite() { return this.root.visible; }
  /** Returns true the moment a load of dirt lands in the trailer. */
  update(dt: number, j: Job, rig: Rig, zs: THREE.Vector3[]): boolean {
    const tr = rig.cur.pos, here = j.helper && j.phase === 'active' && tr.distanceTo(SITE) < 45;
    if (!here) { if (this.root.visible) { j.holes[0] && (j.holes[0].dirt += this.load); this.load = 0; } this.root.visible = false; return false; }
    if (!this.root.visible) { this.root.visible = true; this.root.position.copy(rig.behind(7)); }
    const pos = this.root.position; let goal: THREE.Vector3, work = false, dumped = false;
    const i = j.holes.findIndex(h => h.set && h.dirt > 0);
    if (j.day === 2) { goal = j.comp ? rig.beside(-3.2, 2.6) : rig.beside(0, 4); }
    else if (this.load >= HELPER.carry - 0.01 || (i < 0 && this.load > 0)) {
      const out = rig.behind(6.5); goal = pos.distanceTo(rig.tail) < 4.2 || pos.distanceTo(out) < 1 ? rig.tail : out;
      if (pos.distanceTo(rig.tail) < 1.3) { j.trailerDirt += this.load; j.hours += HOURS.barrowRun * (this.load / HELPER.carry) * 0.5; this.load = 0; dumped = true; }
    } else if (i >= 0) {
      goal = zs[i].clone().add(new THREE.Vector3(-1.1, 0, 0.5));
      if (pos.distanceTo(goal) < 0.5) { const h = j.holes[i], n = Math.min(h.dirt, HELPER.carry - this.load, HELPER.shovel * dt); h.dirt -= n; this.load += n; if (h.dirt < 0.01) h.dirt = 0; work = true; }
    } else goal = rig.behind(7);
    const d = goal.clone().sub(pos); d.y = 0; const len = d.length();
    if (len > 0.4 && !work) { pos.addScaledVector(d, Math.min(1, HELPER.walk * dt / len)); this.root.rotation.y = Math.atan2(d.x, d.z); this.ph += dt * 9; swing(this.p, this.ph, 0.6); }
    else if (work) { this.ph += dt * 7; swing(this.p, 0, 0); this.p.arms[1].rotation.x = -0.9 + Math.sin(this.ph) * 0.5; this.root.rotation.y = Math.atan2(zs[i].x - pos.x, zs[i].z - pos.z); }
    else swing(this.p, 0, 0);
    this.bucket.visible = j.day === 1; this.bucket.scale.y = 0.4 + 0.6 * Math.min(1, this.load / HELPER.carry);
    return dumped;
  }
}
