import * as THREE from 'three';
import { FT, JOB, PER } from './config';
import { isBig, Job, postsAt } from './job';
import { box, M, makePlug } from './models';
import { along, Box2, gateFrame, LAY, PIN, yawAt } from './world';

const V = THREE.Vector3;
/** Dirt piles sit this far off the line, on the side you work from, so the bucket gets at them without going through the posts. */
export const PILE = -0.68;
/** A group sitting on the line with its own -z running down it, so parts can be laid out in plain local numbers. */
function onLine(ft: number, F = LAY) { const g = new THREE.Group(); g.position.copy(along(ft, 0, F)); g.rotation.y = yawAt(ft, F); return g; }

/** Draws the fence exactly as the job state says it stands. */
const CEDAR = M.wood.clone(), CEDAR_DARK = M.woodDark.clone(), BLACK = new THREE.MeshStandardMaterial({ color: '#1d1f22', roughness: 0.55, metalness: 0.4 }); CEDAR.color.set('#d9895a'); CEDAR_DARK.color.set('#b5683f');
export class FenceView {
  root = new THREE.Group();
  solids: Box2[] = [];
  /** Where each post goes, on the ground. Empty until the job is laid out. */
  at: THREE.Vector3[] = [];
  private posts: THREE.Group[] = []; private holes: THREE.Group[] = []; private marks: THREE.Object3D[] = [];
  private bays: { g: THREE.Group; rails: THREE.Mesh[]; boards: THREE.InstancedMesh }[] = [];
  private piles: THREE.Mesh[] = []; private old: THREE.Group[] = []; private panels: THREE.Group[][] = [];
  private gate: THREE.Group | null = null; private hinge = new THREE.Group(); private strings: THREE.Mesh[] = []; private stakes: THREE.Mesh[] = []; private sig = '';
  swing = 0;
  private net = new THREE.MeshStandardMaterial({ color: '#c3cace', transparent: true, opacity: 0.45, metalness: 0.5, roughness: 0.5, side: THREE.DoubleSide });

  constructor() { this.setJob(); }
  /** The old fence and its posts, for the job that was just picked. They stand on the true property line. */
  setJob() {
    if (this.old.length) this.root.remove(...this.old, ...this.panels.flat()); this.old = []; this.panels = []; this.sig = '';
    JOB.oldPosts.forEach((ft, i) => { // leaning old posts, footing still in the ground
      const g = onLine(ft, PIN), plug = makePlug(isBig(i)), grey = new THREE.MeshStandardMaterial({ color: '#8b857a', roughness: 1 }); plug.position.y = -0.36; g.add(plug, box(0.1, 1.25, 0.1, grey, 0, 0.62, 0)); g.rotation.x = 0.1 * (i - 1); g.rotation.z = 0.13; this.old.push(g);
    });
    if (JOB.oldPosts.length) for (let i = 0; i < 4; i++) { // the old fence, grey and leaning, in four stretches
      const q = JOB.actualFt / 4, grey = new THREE.MeshStandardMaterial({ color: i % 2 ? '#a9a396' : '#9b9588', roughness: 1 }), cuts = [i * q, (i + 1) * q], pieces: THREE.Group[] = []; let c = 0;
      for (const r of JOB.runs.slice(0, -1)) { c += r; if (c > cuts[0] + 0.5 && c < cuts[cuts.length - 1] - 0.5) cuts.splice(cuts.length - 1, 0, c); } // a stretch that turns a corner is drawn in two pieces
      for (let k = 0; k + 1 < cuts.length; k++) { const len = (cuts[k + 1] - cuts[k]) * FT, g = onLine((cuts[k] + cuts[k + 1]) / 2, PIN);
        g.add(box(0.03, 1.55, len - 0.06, grey, 0, 0.85, 0), box(0.06, 0.09, len, grey, 0.04, 0.45, 0), box(0.06, 0.09, len, grey, 0.04, 1.3, 0));
        for (let n = 0; n < 2; n++) g.add(box(0.1, 1.7, 0.1, grey, 0.05, 0.85, (n - 0.5) * len * 0.5));
        g.userData.lean = 0.05 - 0.03 * i; pieces.push(g); }
      this.panels.push(pieces);
    }
    if (this.old.length) this.root.add(...this.old, ...this.panels.flat());
    this.reset();
  }
  reset() {
    for (const o of [...this.posts, ...this.holes, ...this.piles, ...this.marks, ...this.bays.map(b => b.g), this.hinge]) this.root.remove(o);
    this.posts = []; this.holes = []; this.piles = []; this.marks = []; this.bays = []; this.gate = null; this.at = []; this.swing = 0;
  }
  /** Stakes go in where the crew drove them, and the string runs between the ones that are in. */
  private line(j: Job) {
    const sig = JSON.stringify(j.stakes); if (sig === this.sig) return; this.sig = sig;
    if (this.stakes.length) this.root.remove(...this.stakes, ...this.strings); this.stakes = []; this.strings = [];
    const pink = new THREE.MeshBasicMaterial({ color: '#ff5fa2' });
    j.stakes.forEach((s, k) => { if (!s) return; this.stakes.push(box(0.05, 0.5, 0.05, M.orange, s[0], 0.25, s[1]));
      const n = j.stakes[k + 1]; if (!n) return; const a = new V(s[0], 0.4, s[1]), b = new V(n[0], 0.4, n[1]), m = box(0.012, 0.012, a.distanceTo(b), pink, (a.x + b.x) / 2, 0.4, (a.z + b.z) / 2); m.rotation.y = Math.atan2(b.x - a.x, b.z - a.z); this.strings.push(m); });
    if (this.stakes.length) this.root.add(...this.stakes, ...this.strings);
  }

  private build() {
    const ft = postsAt(JOB.actualFt); this.at = ft.map(f => along(f));
    const cedar = JOB.grade === 'cedar', black = JOB.grade === 'black', wood = cedar ? CEDAR : M.wood, dark = cedar ? CEDAR_DARK : M.woodDark, galv = black ? BLACK : M.galv; this.net.color.set(black ? '#26282b' : '#c3cace'); this.net.opacity = black ? 0.6 : 0.45;
    const paint = new THREE.MeshBasicMaterial({ color: '#ff7a1a' }), kind = JOB.kind ?? 'board', chain = kind === 'chain', ph = chain ? 1.6 : kind === 'picket' ? 1.35 : 1.95, pm = chain ? galv : wood, pw = chain ? 0.07 : 0.1;
    ft.forEach((f, i) => {
      const p0 = this.at[i], s = new THREE.Mesh(new THREE.CircleGeometry(0.13, 14).rotateX(-Math.PI / 2), paint); s.position.set(p0.x, 0.045, p0.z); this.marks.push(s);
      const h = new THREE.Group(), disc = new THREE.Mesh(new THREE.CircleGeometry(0.19, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#1c130c' })); disc.position.y = 0.05; h.add(disc); h.position.copy(p0); this.holes.push(h);
      const pile = new THREE.Mesh(new THREE.SphereGeometry(0.4, 12, 8, 0, 6.3, 0, 1.5), M.dirt); pile.position.copy(along(f, PILE)); pile.castShadow = true; this.piles.push(pile);
      const p = onLine(f), c = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.07, 18), M.concrete); c.position.y = 0.04; p.add(box(pw, ph, pw, pm, 0, ph / 2, 0), box(pw + 0.03, 0.03, pw + 0.03, chain ? galv : dark, 0, ph + 0.01, 0), c); this.posts.push(p);
    });
    for (let i = 1; i < ft.length - 1; i++) { // one bay: a group at its first post, pointing at the next
      const a = this.at[i], b = this.at[i + 1], len = a.distanceTo(b), g = new THREE.Group(); g.position.copy(a); g.rotation.y = Math.atan2(-(b.x - a.x), -(b.z - a.z));
      const rails = (chain ? [1.55] : kind === 'picket' ? [0.3, 0.95] : [0.3, 0.98, 1.66]).map(y => box(chain ? 0.04 : 0.045, chain ? 0.04 : 0.09, len, chain ? galv : dark, chain ? 0 : 0.07, y, -len / 2));
      const n = PER.boards, m = new THREE.Matrix4(), c = new THREE.Color(); let im: THREE.InstancedMesh;
      if (chain) { // the mesh goes up in pieces, each one a see-through panel
        im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.012, 1.45, len / n), this.net, n);
        for (let k = 0; k < n; k++) { im.setMatrixAt(k, m.makeTranslation(0.03, 0.8, -len * (k + 0.5) / n)); im.setColorAt(k, c.setScalar(1)); }
      } else if (kind === 'picket') { // one row, a gap between each
        im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.02, 1.15, 0.09), wood, n);
        for (let k = 0; k < n; k++) { im.setMatrixAt(k, m.makeTranslation(0.105, 0.62, -len * (k + 0.5) / n)); im.setColorAt(k, c.setScalar(0.86 + ((k * 37) % 10) / 55)); }
      } else { // board on board: back row first, then the front row over the gaps
        im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.02, 1.8, 0.145), wood, n);
        for (let k = 0; k < n; k++) { const back = k < n / 2, t = (k % (n / 2) + (back ? 0.25 : 0.75)) / (n / 2); im.setMatrixAt(k, m.makeTranslation(back ? 0.105 : 0.128, 0.98, -len * t)); im.setColorAt(k, c.setScalar(0.86 + ((k * 37) % 10) / 55)); }
      }
      im.castShadow = im.receiveShadow = true; im.frustumCulled = false; g.add(...rails, im); this.bays.push({ g, rails, boards: im });
    }
    this.hinge = onLine(0); this.gate = gateFrame(); this.gate.position.set(0.1, 0.02, -0.08); this.hinge.add(this.gate);
    this.root.add(...this.piles, ...this.marks, ...this.holes, ...this.posts, ...this.bays.map(b => b.g), this.hinge);
  }

  sync(j: Job) {
    this.old.forEach((g, i) => { g.visible = j.old[i].at === 'ground'; g.position.y = j.old[i].pulled * 0.7; });
    this.panels.forEach((ps, i) => { const t = j.tear[i] ?? 1; for (const g of ps) { g.visible = t < 1; g.rotation.z = g.userData.lean + t * 1.3; } });
    this.line(j); this.strings.forEach(s => (s.visible = !j.laidOut || j.sections.some(p => p === 0)));
    if (!j.laidOut) { if (this.at.length) this.reset(); return; }
    if (!this.at.length) this.build();
    this.solids = [];
    const solid = (p: THREE.Vector3, r: number) => this.solids.push({ x0: p.x - r, x1: p.x + r, z0: p.z - r, z1: p.z + r });
    j.holes.forEach((h, i) => {
      this.marks[i].visible = h.depth === 0 && j.marks[i] != null; this.holes[i].visible = h.depth > 0 && !h.set; this.posts[i].visible = h.set;
      const s = Math.min(1, h.depth / 48); this.holes[i].children[0].scale.setScalar(0.4 + 0.6 * s); this.piles[i].visible = h.dirt > 0.02; this.piles[i].scale.setScalar(0.3 + 0.75 * Math.cbrt(Math.min(1.3, h.dirt)));
      this.posts[i].rotation.x = h.lean * 0.09;
      if (h.set) solid(this.at[i], 0.1);
    });
    j.sections.forEach((p, i) => {
      const b = this.bays[i]; b.rails.forEach((r, k) => (r.visible = p > k * 0.1)); b.boards.count = Math.floor(Math.max(0, (p - 0.3) / 0.7) * PER.boards + 0.001); b.boards.visible = b.boards.count > 0;
      if (p > 0) { const a = this.at[i + 1], e = this.at[i + 2], n = Math.ceil(a.distanceTo(e) / 0.3); for (let k = 0; k <= n; k++) solid(a.clone().lerp(e, k / n), 0.16); } // a wall of small blocks, so it works at any angle
    });
    this.gate!.visible = j.gateGap !== null; this.gate!.rotation.y = this.swing; this.gate!.rotation.x = j.gateGap === 0.25 ? 0.02 : 0;
  }
  sectionMid(i: number) { return this.at[i + 1].clone().lerp(this.at[i + 2], 0.5); }
}
