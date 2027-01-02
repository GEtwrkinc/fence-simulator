import * as THREE from 'three';
import { FT, JOB, PER, PICKET } from './config';
import { isBig, Job, meshed, postsAt, railsAlong, spacerFor } from './job';
import { grounded } from './look';
import { box, look, M, makePlug, netLength, netPanel, pipe } from './models';
import { along, Box2, gateFrame, LAY, PIN, yawAt } from './world';

const V = THREE.Vector3;
/** Dirt piles sit this far off the line, on the side you work from, so the bucket gets at them without going through the posts. */
export const PILE = -0.68;
/** A group sitting on the line with its own -z running down it, so parts can be laid out in plain local numbers. */
function onLine(ft: number, F = LAY) { const g = new THREE.Group(); g.position.copy(along(ft, 0, F)); g.rotation.y = yawAt(ft, F); return g; }

/** Chain link: height of the top rail, the mesh under it, and ties per bay. */
const TOP = 1.53, NET_H = 1.46, NET_Y = 0.8, TIES = 9;
/** Draws the fence exactly as the job state says it stands. */
export class FenceView {
  root = new THREE.Group();
  solids: Box2[] = [];
  /** Where each post goes, on the ground. Empty until the job is laid out. */
  at: THREE.Vector3[] = [];
  private posts: THREE.Group[] = []; private holes: THREE.Group[] = []; private marks: THREE.Object3D[] = [];
  private bays: { g: THREE.Group; rails: THREE.Mesh[]; boards: THREE.InstancedMesh; net?: THREE.Mesh }[] = [];
  private top: THREE.Group[] = []; private sheet: { g: THREE.Group; net: THREE.Mesh; roll: THREE.Mesh } | null = null;
  /** A roll of mesh on its way out: where it is hooked, how far it has come and how tight it is. */
  live: { from: number; to: number; pull: number } | null = null;
  /** How far the saw has come along the tops, in feet, while it is running. */
  cut: number | null = null; private scuffs: THREE.Mesh[] = []; private ragged: string[] = [];
  private piles: THREE.Mesh[] = []; private old: THREE.Group[] = []; private panels: THREE.Group[][] = [];
  private gate: THREE.Group | null = null; private hinge = new THREE.Group(); private strings: THREE.Mesh[] = []; private stakes: THREE.Mesh[] = []; private sig = '';
  swing = 0;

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
        g.add(grounded(0.9, len)); g.userData.lean = 0.05 - 0.03 * i; pieces.push(g); }
      this.panels.push(pieces);
    }
    if (this.old.length) this.root.add(...this.old, ...this.panels.flat());
    this.reset();
  }
  reset() {
    for (const o of [...this.posts, ...this.holes, ...this.piles, ...this.marks, ...this.bays.map(b => b.g), ...this.top, ...(this.sheet ? [this.sheet.g] : []), this.hinge]) this.root.remove(o);
    this.posts = []; this.holes = []; this.piles = []; this.marks = []; this.bays = []; this.top = []; this.sheet = null; this.live = null; this.cut = null; this.ragged = []; this.gate = null; this.at = []; this.swing = 0;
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
    const L = look(), wood = L.main, dark = L.dark, galv = L.main, chain = L.chain;
    let sum = 0; const ends = [0, JOB.gateFt, ...JOB.runs.map(r => (sum += r))], isEnd = (f: number) => ends.some(e => Math.abs(e - f) < 0.01); // gate, corner and end posts stand taller; the top rail runs over the rest
    const paint = new THREE.MeshBasicMaterial({ color: '#ff7a1a' }), kind = JOB.kind ?? 'board', ph = kind === 'picket' ? 1.35 : 1.95;
    ft.forEach((f, i) => {
      const p0 = this.at[i], s = new THREE.Mesh(new THREE.CircleGeometry(0.13, 14).rotateX(-Math.PI / 2), paint); s.position.set(p0.x, 0.045, p0.z); this.marks.push(s);
      const h = new THREE.Group(), disc = new THREE.Mesh(new THREE.CircleGeometry(0.19, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#1c130c' })); disc.position.y = 0.05; h.add(disc); h.position.copy(p0); this.holes.push(h);
      const pile = new THREE.Mesh(new THREE.SphereGeometry(0.4, 12, 8, 0, 6.3, 0, 1.5), M.dirt); pile.position.copy(along(f, PILE)); pile.castShadow = true; this.piles.push(pile);
      const p = onLine(f), c = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.07, 18), M.concrete); c.position.y = 0.04; if (chain) { const end = isEnd(f), h = end ? 1.66 : 1.5, r = end ? 0.04 : 0.032, cap = new THREE.Mesh(new THREE.SphereGeometry(r + 0.006, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), galv); cap.position.y = h - 0.005; cap.castShadow = true; p.add(pipe(r, h, 'y', galv, 0, h / 2, 0), cap, c); if (end) for (const y of [0.25, 0.7, 1.15, TOP]) p.add(pipe(r + 0.006, 0.03, 'y', galv, 0, y, 0)); else p.add(pipe(0.033, 0.045, 'z', galv, 0, TOP, 0)); } else p.add(box(0.1, ph, 0.1, wood, 0, ph / 2, 0), box(0.13, 0.03, 0.13, dark, 0, ph + 0.01, 0), c); p.add(grounded(0.75, 0.75)); this.posts.push(p);
    });
    for (let i = 1; i < ft.length - 1; i++) { // one bay: a group at its first post, pointing at the next
      const a = this.at[i], b = this.at[i + 1], len = a.distanceTo(b), g = new THREE.Group(); g.position.copy(a); g.rotation.y = Math.atan2(-(b.x - a.x), -(b.z - a.z));
      const rails = (chain ? [] : kind === 'picket' ? [0.3, 0.95] : [0.3, 0.98, 1.66]).map(y => box(0.045, 0.09, len, dark, 0.07, y, -len / 2));
      const n = PER.boards, m = new THREE.Matrix4(), c = new THREE.Color(); let im: THREE.InstancedMesh, net: THREE.Mesh | undefined;
      if (chain) { // the mesh hangs off the rail, and wire ties hold it: along the rail first, then down the post
        net = netPanel(len, NET_H, L.net, 0.042, NET_Y); g.add(net);
        im = new THREE.InstancedMesh(new THREE.TorusGeometry(0.034, 0.006, 6, 12), M.chrome, TIES); const post = new THREE.Matrix4().makeRotationX(Math.PI / 2);
        for (let k = 0; k < TIES; k++) { k < 6 ? im.setMatrixAt(k, m.makeTranslation(0.012, TOP, -len * (k + 0.5) / 6)) : im.setMatrixAt(k, m.makeTranslation(0.012, 1.25 - (k - 6) * 0.35, -len).multiply(post)); }
      } else if (kind === 'picket') { // one row, a gap between each
        im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.02, 1.15, 0.09), wood, n);
        for (let k = 0; k < n; k++) { im.setMatrixAt(k, m.makeTranslation(0.105, 0.62, -len * (k + 0.5) / n)); im.setColorAt(k, c.setScalar(0.86 + ((k * 37) % 10) / 55)); }
      } else { // board on board: back row first, then the front row over the gaps
        im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.02, 1.8, 0.145), wood, n);
        for (let k = 0; k < n; k++) { const back = k < n / 2, t = (k % (n / 2) + (back ? 0.25 : 0.75)) / (n / 2); im.setMatrixAt(k, m.makeTranslation(back ? 0.105 : 0.128, 0.98, -len * t)); im.setColorAt(k, c.setScalar(0.86 + ((k * 37) % 10) / 55)); }
      }
      im.castShadow = im.receiveShadow = true; im.frustumCulled = false; g.add(...rails, im); if (!chain) { const s = grounded(kind === 'picket' ? 0.5 : 0.8, len + 0.3, 0.115, -len / 2); im.userData.shade = s; g.add(s); } this.bays.push({ g, rails, boards: im, net });
    }
    if (chain) { // the top rail: long lengths, each one sleeved into the last, straight over the line posts
      for (const r of railsAlong(JOB.actualFt)) { const a = along(r.from + 0.01), b = along(r.to - 0.01), len = a.distanceTo(b), g = new THREE.Group(); g.position.copy(a); g.rotation.y = Math.atan2(-(b.x - a.x), -(b.z - a.z)); g.add(pipe(0.024, len, 'z', galv, 0, TOP, -len / 2)); if (!isEnd(r.from)) g.add(pipe(0.029, 0.16, 'z', galv, 0, TOP, 0)); this.top.push(g); }
      const g = new THREE.Group(), net = netPanel(1, NET_H, L.net, 0.055, NET_Y), roll = pipe(0.15, NET_H, 'y', galv, 0.18, NET_Y, 0); g.add(net, roll); this.sheet = { g, net, roll }; this.root.add(...this.top, g);
    }
    this.hinge = onLine(0); this.gate = gateFrame(L); this.gate.position.set(0.1, 0.02, -0.08); this.hinge.add(this.gate);
    this.root.add(...this.piles, ...this.marks, ...this.holes, ...this.posts, ...this.bays.map(b => b.g), this.hinge);
  }

  sync(j: Job) {
    this.old.forEach((g, i) => { g.visible = j.old[i].at === 'ground'; g.position.y = j.old[i].pulled * 0.7; });
    this.panels.forEach((ps, i) => { const t = j.tear[i] ?? 1; for (const g of ps) { g.visible = t < 1; g.rotation.z = g.userData.lean + t * 1.3; } });
    this.line(j); this.strings.forEach(s => (s.visible = !j.laidOut || j.sections.some(p => p === 0)));
    if (!j.laidOut) { this.scuffs.forEach(m => (m.visible = false)); if (this.at.length) this.reset(); return; }
    if (!this.at.length) this.build();
    this.solids = [];
    const solid = (p: THREE.Vector3, r: number) => this.solids.push({ x0: p.x - r, x1: p.x + r, z0: p.z - r, z1: p.z + r });
    j.holes.forEach((h, i) => {
      this.marks[i].visible = h.depth === 0 && j.marks[i] != null; this.holes[i].visible = h.depth > 0 && !h.set; this.posts[i].visible = h.set;
      const s = Math.min(1, h.depth / 48); this.holes[i].children[0].scale.setScalar(0.4 + 0.6 * s); this.piles[i].visible = h.dirt > 0.02; this.piles[i].scale.setScalar(0.3 + 0.75 * Math.cbrt(Math.min(1.3, h.dirt)));
      this.posts[i].rotation.x = h.lean * 0.09;
      if (h.set) solid(this.at[i], 0.1);
    });
    { const S = j.scuffs ?? []; while (this.scuffs.length < S.length) { const m = box(0.11, 0.2, 0.11, M.chrome, 0, 0, 0); this.scuffs.push(m); this.root.add(m); } this.scuffs.forEach((m, k) => { m.visible = k < S.length; if (m.visible) m.position.copy(along(S[k])).setY(1.05); }); }
    const hung = JOB.kind === 'chain' ? meshed(j) : 0; this.top.forEach((g, k) => (g.visible = k < j.topRail));
    if (this.sheet) { const s = this.sheet, L = this.live; s.g.visible = !!L; if (L) { const a = along(L.from + 0.01), b = along(Math.max(L.from + 0.3, L.to) - 0.01), len = a.distanceTo(b), t = Math.min(1, L.pull); s.g.position.copy(a); s.g.rotation.y = Math.atan2(-(b.x - a.x), -(b.z - a.z)); netLength(s.net, len); s.roll.position.z = -len; s.net.position.y = NET_Y - 0.09 * (1 - t); s.net.rotation.z = 0.05 * (1 - t); } }
    j.sections.forEach((p, i) => {
      const b = this.bays[i]; if (b.net) { const up = i < hung, k = Math.min(1, p * 1.6); b.net.visible = up; b.net.position.set(0.042 + 0.03 * (1 - k), NET_Y - 0.03 * (1 - k), 0); b.boards.count = Math.floor(p * TIES + 0.001); b.boards.visible = b.boards.count > 0; if (up) this.wall(i, solid); return; }
      const two = (JOB.kind ?? 'board') === 'board'; if (two && p > 0) this.tops(i, j); if (JOB.kind === 'picket' && p > 0) this.pickets(i, j);
      b.rails.forEach((r, k) => (r.visible = p > k * 0.1 * (two ? 0.5 : 1))); b.boards.count = two ? Math.floor((p < 0.5 ? Math.max(0, (p * 2 - 0.3) / 0.7) : p * 2) * PER.boards / 2 + 0.001) : JOB.kind === 'picket' ? Math.floor(Math.max(0, (p - PICKET.rails) / (1 - PICKET.rails)) * PER.boards + 0.01) : Math.floor(Math.max(0, (p - 0.3) / 0.7) * PER.boards + 0.001); b.boards.visible = b.boards.userData.shade.visible = b.boards.count > 0;
      if (p > 0) this.wall(i, solid);
    });
    this.gate!.visible = j.gateGap !== null; this.gate!.rotation.y = this.swing; { const br = this.gate!.getObjectByName('brace'); if (br) { const up = Math.abs(br.rotation.x); br.rotation.x = j.brace === 'down' ? -up : up; } } this.gate!.rotation.x = j.gateGap === 0.25 ? 0.02 : 0;
  }
  /** Pickets step off the gate side by the width of the block, so the wrong one leaves an odd gap at the far post. Crooked ones lean. */
  private pickets(i: number, j: Job) {
    const ft = postsAt(JOB.actualFt), n = PER.boards, len = (ft[i + 2] - ft[i + 1]) * FT, inch = FT / 12, bent = (j.bent ?? []).filter(b => Math.floor(b / n) === i), sig = `${j.spacer}|${bent}`; if (this.ragged[i] === sig) return; this.ragged[i] = sig;
    const im = this.bays[i].boards, step = j.spacer !== undefined && j.spacer !== spacerFor(j) ? (PICKET.wide + j.spacer) * inch : 0, m = new THREE.Matrix4(), q = new THREE.Quaternion(), x = new V(1, 0, 0), one = new V(1, 1, 1);
    for (let k = 0; k < n; k++) { const even = -len * (k + 1) / (n + 1), z = step ? Math.max(-len + 0.05, -(step * (k + 1) - PICKET.wide / 2 * inch)) : even; im.setMatrixAt(k, m.compose(new V(0.105, 0.62, z), q.setFromAxisAngle(x, bent.includes(i * n + k) ? (k % 2 ? 0.075 : -0.075) : 0), one)); }
    im.instanceMatrix.needsUpdate = true;
  }
  /** Board on board goes up with ragged tops. Everything behind the saw is cut to one height, bar the dips. */
  private tops(i: number, j: Job) {
    const ft = postsAt(JOB.actualFt), a = ft[i + 1], w = ft[i + 2] - a, done = j.tops || j.gateGap !== null ? Infinity : this.cut ?? -1, sig = `${done < a ? 0 : done >= a + w ? 1 : done.toFixed(1)}${j.tops ?? ''}`; if (this.ragged[i] === sig) return; this.ragged[i] = sig;
    const im = this.bays[i].boards, n = PER.boards, len = w * FT, m = new THREE.Matrix4(), q = new THREE.Quaternion(), dips = j.tops ?? [];
    for (let k = 0; k < n; k++) { const back = k < n / 2, t = (k % (n / 2) + (back ? 0.25 : 0.75)) / (n / 2), at = a + t * w, over = at > done ? 0.03 + ((k * 53 + i * 31) % 9) / 9 * 0.1 : dips.some(d => Math.abs(d - at) < 0.7) ? -0.07 : 0; im.setMatrixAt(k, m.compose(new V(back ? 0.105 : 0.128, 0.98 + over / 2, -len * t), q, new V(1, (1.8 + over) / 1.8, 1))); }
    im.instanceMatrix.needsUpdate = true;
  }
  /** A bay you cannot walk through: a wall of small blocks, so it works at any angle. */
  private wall(i: number, solid: (p: THREE.Vector3, r: number) => void) { const a = this.at[i + 1], e = this.at[i + 2], n = Math.ceil(a.distanceTo(e) / 0.3); for (let k = 0; k <= n; k++) solid(a.clone().lerp(e, k / n), 0.16); }
  sectionMid(i: number) { return this.at[i + 1].clone().lerp(this.at[i + 2], 0.5); }
}
