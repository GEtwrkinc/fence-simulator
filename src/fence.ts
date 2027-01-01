import * as THREE from 'three';
import { FT, JOB, PER } from './config';
import { isBig, Job, postsAt } from './job';
import { box, M, makePlug } from './models';
import { alongZ, Box2, gateFrame, LINE } from './world';

/** Draws the fence exactly as the job state says it stands. */
export class FenceView {
  root = new THREE.Group();
  solids: Box2[] = [];
  z: number[] = [];
  private posts: THREE.Group[] = []; private holes: THREE.Group[] = []; private stakes: THREE.Object3D[] = [];
  private rails: THREE.Mesh[][] = []; private boards: THREE.InstancedMesh[] = [];
  private piles: THREE.Mesh[] = []; private old: THREE.Group[] = [];
  private gate: THREE.Group | null = null; private string: THREE.Object3D; swing = 0;

  constructor() {
    const e0 = this.e0, e1 = this.end;
    this.string = box(0.012, 0.012, 1, new THREE.MeshBasicMaterial({ color: '#ff5fa2' }), LINE.x, 0.4, alongZ(JOB.actualFt / 2));
    this.root.add(e0, e1, this.string); this.setJob();
  }
  private panels: THREE.Group[] = [];
  private end = box(0.05, 0.5, 0.05, M.orange, LINE.x, 0.25, 0); private e0 = box(0.05, 0.5, 0.05, M.orange, LINE.x, 0.25, alongZ(0));
  /** Old posts, end stake and string for the job that was just picked. */
  setJob() {
    this.root.remove(...this.old); this.old = []; this.e0.position.x = this.end.position.x = this.string.position.x = LINE.x; this.end.position.z = alongZ(JOB.actualFt); this.string.scale.z = JOB.actualFt * FT; this.string.position.z = alongZ(JOB.actualFt / 2);
    JOB.oldPosts.forEach((ft, i) => { // leaning old posts, footing still in the ground
      const g = new THREE.Group(), plug = makePlug(isBig(i)), grey = new THREE.MeshStandardMaterial({ color: '#8b857a', roughness: 1 }); plug.position.y = -0.36; g.add(plug, box(0.1, 1.25, 0.1, grey, 0, 0.62, 0)); g.position.set(LINE.x, 0, alongZ(ft)); g.rotation.set(0.1 * (i - 1), 0, 0.13); this.old.push(g);
    });
    if (this.old.length) this.root.add(...this.old); if (this.z.length) this.reset();
    this.root.remove(...this.panels); this.panels = [];
    if (JOB.oldPosts.length) for (let i = 0; i < 4; i++) { // the old fence, grey and leaning, in four stretches
      const len = JOB.actualFt / 4 * FT, g = new THREE.Group(), grey = new THREE.MeshStandardMaterial({ color: i % 2 ? '#a9a396' : '#9b9588', roughness: 1 });
      g.add(box(0.03, 1.55, len - 0.06, grey, 0, 0.85, 0), box(0.06, 0.09, len, grey, 0.04, 0.45, 0), box(0.06, 0.09, len, grey, 0.04, 1.3, 0));
      for (let k = 0; k < 2; k++) g.add(box(0.1, 1.7, 0.1, grey, 0.05, 0.85, (k - 0.5) * len * 0.5));
      g.position.set(LINE.x, 0, alongZ((i + 0.5) * JOB.actualFt / 4)); g.rotation.z = 0.05 - 0.03 * i; this.panels.push(g);
    }
    if (this.panels.length) this.root.add(...this.panels);
  }
  reset() { for (const o of [...this.posts, ...this.holes, ...this.piles, ...this.stakes, ...this.rails.flat(), ...this.boards]) this.root.remove(o); if (this.gate) this.root.remove(this.gate); this.posts = []; this.holes = []; this.piles = []; this.stakes = []; this.rails = []; this.boards = []; this.gate = null; this.z = []; this.swing = 0; }

  private build() {
    this.z = postsAt(JOB.actualFt).map(alongZ);
    this.z.forEach(z => {
      const s = box(0.04, 0.45, 0.04, M.orange, LINE.x, 0.22, z); this.stakes.push(s);
      const h = new THREE.Group(), disc = new THREE.Mesh(new THREE.CircleGeometry(0.19, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#1c130c' })); disc.position.y = 0.05;
      const pile = new THREE.Mesh(new THREE.SphereGeometry(0.4, 12, 8, 0, 6.3, 0, 1.5), M.dirt); pile.position.set(LINE.x + 0.68, 0, z); pile.castShadow = true; this.piles.push(pile); h.add(disc); h.position.set(LINE.x, 0, z); this.holes.push(h);
      const p = new THREE.Group(); p.add(box(0.1, 1.95, 0.1, M.wood, 0, 0.97, 0), box(0.13, 0.03, 0.13, M.woodDark, 0, 1.96, 0)); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.07, 18), M.concrete); c.position.y = 0.04; p.add(c); p.position.set(LINE.x, 0, z); this.posts.push(p);
    });
    for (let i = 1; i < this.z.length - 1; i++) {
      const a = this.z[i], b = this.z[i + 1], len = a - b, mid = (a + b) / 2;
      this.rails.push([0.3, 0.98, 1.66].map(y => box(0.045, 0.09, len, M.woodDark, LINE.x + 0.07, y, mid)));
      // board on board: back row first, then the front row over the gaps
      const n = PER.boards, im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.02, 1.8, 0.145), M.wood, n), m = new THREE.Matrix4(), c = new THREE.Color();
      for (let k = 0; k < n; k++) { const back = k < n / 2, t = (k % (n / 2) + (back ? 0.25 : 0.75)) / (n / 2); im.setMatrixAt(k, m.makeTranslation(LINE.x + (back ? 0.105 : 0.128), 0.98, a - len * t)); im.setColorAt(k, c.setScalar(0.86 + ((k * 37) % 10) / 55)); }
      im.castShadow = im.receiveShadow = true; im.frustumCulled = false; this.boards.push(im);
    }
    this.gate = gateFrame(); this.gate.position.set(LINE.x + 0.1, 0.02, this.z[0] - 0.08);
    this.root.add(...this.piles, ...this.stakes, ...this.holes, ...this.posts, ...this.rails.flat(), ...this.boards, this.gate);
  }

  sync(j: Job) {
    this.old.forEach((g, i) => { g.visible = j.old[i].at === 'ground'; g.position.y = j.old[i].pulled * 0.7; });
    this.panels.forEach((g, i) => { const t = j.tear[i] ?? 1; g.visible = t < 1; g.rotation.z = 0.05 - 0.03 * i + t * 1.3; });
    if (!j.laidOut) { if (this.z.length) this.reset(); this.string.visible = j.phase === 'active'; return; }
    if (!this.z.length) this.build();
    this.string.visible = j.sections.some(s => s === 0);
    this.solids = [];
    j.holes.forEach((h, i) => {
      this.stakes[i].visible = h.depth === 0; this.holes[i].visible = h.depth > 0 && !h.set; this.posts[i].visible = h.set;
      const s = Math.min(1, h.depth / 48); this.holes[i].children[0].scale.setScalar(0.4 + 0.6 * s); this.piles[i].visible = h.dirt > 0.02; this.piles[i].scale.setScalar(0.3 + 0.75 * Math.cbrt(Math.min(1.3, h.dirt)));
      this.posts[i].rotation.x = h.lean * 0.09;
      if (h.set) this.solids.push({ x0: LINE.x - 0.1, x1: LINE.x + 0.1, z0: this.z[i] - 0.1, z1: this.z[i] + 0.1 });
    });
    j.sections.forEach((p, i) => {
      this.rails[i].forEach((r, k) => (r.visible = p > k * 0.1)); this.boards[i].count = Math.floor(Math.max(0, (p - 0.3) / 0.7) * PER.boards + 0.001); this.boards[i].visible = this.boards[i].count > 0;
      if (p > 0) this.solids.push({ x0: LINE.x - 0.1, x1: LINE.x + 0.2, z0: this.z[i + 2], z1: this.z[i + 1] });
    });
    this.gate!.visible = j.gateGap !== null; this.gate!.rotation.y = this.swing; this.gate!.rotation.x = j.gateGap === 0.25 ? 0.02 : 0;
  }
  sectionMid(i: number) { return (this.z[i + 1] + this.z[i + 2]) / 2; }
}
