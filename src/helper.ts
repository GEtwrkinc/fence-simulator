import * as THREE from 'three';
import { HELPER } from './config';
import * as J from './job';
import { box, M, makePerson, Shoulder, swing } from './models';
import { Rig, StoneCrew } from './rig';

/** What an employee needs to know about the site to get on with it. */
export interface Scene { rig: Rig; crew: StoneCrew; posts: THREE.Vector3[]; bay: (i: number) => THREE.Vector3; pile: (i: number) => THREE.Vector3; here: boolean; gunFree: boolean; drop: THREE.Vector3; spot: (what: 'rail' | 'mesh') => THREE.Vector3; held: 'rail' | 'mesh' | null; taken: Set<string> }
/** One employee on site. They keep at the chore they were given until there is none left, and pick up whatever is half done. */
export class Helper {
  p: ReturnType<typeof makePerson>; root: THREE.Group; load = 0; busy = false; i = -1; c?: J.Chore; private t = 0; private ph = 0; private ht = 0; private haul: 'rail' | 'mesh' | null = null; private up: Shoulder; private bucket = box(0.3, 0.26, 0.3, M.black, 0, -0.72, 0.1, 0.03);
  constructor(public role: J.Mate['role'], shirt: string, private side: number) { this.p = makePerson(shirt, '#f2f2f2'); this.root = this.p.root; this.p.arms[0].add(this.bucket); this.up = new Shoulder(this.p); this.root.visible = false; }
  get onSite() { return this.root.visible; }
  /** Lost track of the job: a new one was picked or the day rolled over. */
  clear() { this.load = 0; this.i = -1; this.t = 0; this.c = undefined; this.haul = null; this.busy = false; this.root.visible = false; }
  /** On chain link the rail and the mesh come before the ties. True while there is some to walk over. */
  private carry(j: J.Job, S: Scene) {
    if (this.haul) { if (J.nextCarry(j) === this.haul) return true; this.haul = null; }
    const w = J.nextCarry(j, +(S.held === 'rail')); return !!w && w !== (S.held === 'mesh' ? 'mesh' : null) && J.have(j, w === 'rail' ? 'rails' : 'boards') > +(S.held === 'rail') && J.canCarry(j, w);
  }
  /** Returns something worth telling the player, or nothing. 'save' means the job changed. */
  update(dt: number, j: J.Job, S: Scene): string | undefined {
    const m = j.crew.find(x => x.role === this.role), pos = this.root.position; this.busy = false;
    if (!m || !S.here || j.phase !== 'active') { if (this.load && j.holes[0]) { j.holes[0].dirt += this.load; this.load = 0; } this.root.visible = false; this.i = -1; return; }
    if (!this.root.visible) { this.root.visible = true; pos.copy(j.day === 2 ? J.isChain() ? S.drop.clone().add(new THREE.Vector3(-3, 0, this.side)) : S.rig.beside(this.side - 4, 3.4) : S.rig.behind(6.5 + this.side)); }
    let say: string | undefined; const c = j.tasks[m.id];
    if (c !== this.c) { if (this.load && j.holes[0]) { j.holes[0].dirt += this.load; this.load = 0; } this.c = c; this.i = -1; this.t = 0; this.haul = null; }
    let goal = j.day === 2 && J.isChain() ? S.drop.clone().add(new THREE.Vector3(-3, 0, this.side)) : j.day === 2 ? S.rig.beside(this.side - 4, 3.4) : S.rig.behind(7.5 + this.side), work = false;
    if (j.crewWet[m.id] && (c !== 'set' || !J.targets(j, 'set').length)) { J.putBack(j, m); say = 'save'; }
    const reach = (r: number) => Math.hypot(pos.x - goal.x, pos.z - goal.z) < r, wet = j.crewWet[m.id] ?? 0;
    if (c && c !== 'feed') {
      const open = J.targets(j, c).filter(i => !S.taken.has(c + i)); if (!open.includes(this.i)) { this.i = open.sort((a, b) => S.posts[Math.min(a, S.posts.length - 1)].distanceTo(pos) - S.posts[Math.min(b, S.posts.length - 1)].distanceTo(pos))[0] ?? -1; this.t = 0; }
      const i = this.i; if (i >= 0) S.taken.add(c + i);
      if (c === 'dig' && i >= 0) { goal = S.posts[i].clone().add(new THREE.Vector3(-1, 0, 0.3)); if (reach(0.6)) { work = true; if (J.mateDig(j, m, i, dt) === 'rock') say = `${m.name} hit rock at post ${i + 1}.`; else if (!J.targets(j, 'dig').includes(i)) say = 'save'; } }
      else if (c === 'set') {
        if (!wet) { if (i >= 0 && S.crew.state === 'site') { goal = S.crew.mixer.clone().add(new THREE.Vector3(-1.6, 0, this.side)); if (reach(1.2)) { work = true; S.crew.spin(dt); this.t += dt * J.mateSpeed(m, 'set'); if (this.t > HELPER.mix) { this.t = 0; J.mateMix(j, m); say = 'save'; } } } }
        else if (i >= 0) { goal = S.posts[i].clone().add(new THREE.Vector3(-0.9, 0, 0.3)); if (reach(0.6)) { work = true; this.t += dt * J.mateSpeed(m, 'set'); if (this.t > HELPER.set) { this.t = 0; J.mateSet(j, m, i, Math.random()); say = J.isPlumb(j.holes[i].lean) ? 'save' : `${m.name} left post ${i + 1} leaning. Straighten it before the concrete sets.`; } } }
      } else if (c === 'nail' && J.isChain() && this.carry(j, S)) {
        if (!this.haul) { goal = S.drop.clone().add(new THREE.Vector3(-1.5, 0, 0)); if (reach(1)) { this.haul = J.nextCarry(j, +(S.held === 'rail')); this.ht = 0; } }
        else { goal = S.spot(this.haul); if (reach(0.8)) { work = true; this.ht += dt * J.mateSpeed(m, 'nail'); if (this.ht > HELPER.hang * (this.haul === 'mesh' ? 2.5 : 1)) { J.mateHang(j, m, this.haul, Math.random()); if (this.haul === 'mesh' && j.mesh[j.mesh.length - 1] > 0.9) say = `${m.name} cranked that roll too tight.`; else say = 'save'; this.ht = 0; this.haul = null; } } }
      } else if (c === 'nail' && i >= 0 && (S.gunFree || J.isChain())) { const b = S.bay(i); goal = b.clone().add(new THREE.Vector3(-1.1, 0, 0)); if (reach(0.7)) { work = true; J.mateBuild(j, m, i, dt); if (j.sections[i] >= 1) say = 'save'; } }
      else if (c === 'dirt') {
        if (this.load >= HELPER.carry - 0.01 || (i < 0 && this.load > 0)) {
          const out = S.rig.behind(6.5), tail = S.rig.tail; goal = pos.distanceTo(tail) < 4.2 || pos.distanceTo(out) < 1 ? tail : out;
          if (pos.distanceTo(tail) < 1.3) { J.mateDump(j, m, this.load); this.load = 0; say = 'save'; }
        } else if (i >= 0) { goal = S.pile(i).clone().add(new THREE.Vector3(-0.9, 0, 0.3)); if (reach(0.6)) { const h = j.holes[i], n = Math.min(h.dirt, HELPER.carry - this.load, HELPER.shovel * J.mateSpeed(m, c) * dt); h.dirt -= n; this.load += n; if (h.dirt < 0.01) h.dirt = 0; work = true; } }
      }
      if (!J.choresNow(j).includes(c) && !this.load && !j.crewWet[m.id]) { delete j.tasks[m.id]; return `${m.name} is done ${J.choreName(c).doing}.`; }
      this.busy = true;
    }
    const d = goal.clone().sub(pos); d.y = 0; const len = d.length(), face = this.i >= 0 && work && c !== 'set' ? S.posts[Math.min(this.i, S.posts.length - 1)] : null;
    if (len > 0.4 && !work) { pos.addScaledVector(d, Math.min(1, HELPER.walk * dt / len)); this.root.rotation.y = Math.atan2(d.x, d.z); this.ph += dt * 9; swing(this.p, this.ph, 0.6); }
    else if (work) { this.ph += dt * 7; swing(this.p, 0, 0); this.p.arms[1].rotation.x = -0.9 + Math.sin(this.ph) * 0.5; if (face) this.root.rotation.y = Math.atan2(face.x - pos.x, face.z - pos.z); }
    else swing(this.p, 0, 0);
    this.up.show(this.haul);
    this.bucket.visible = c === 'dirt' || wet > 0; this.bucket.scale.y = 0.4 + 0.6 * Math.min(1, this.load / HELPER.carry);
    return say;
  }
}
