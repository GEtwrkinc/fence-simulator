import * as THREE from 'three';
import { postsAt } from './job';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Built, FT, JOB, Mat, STREETS } from './config';
import { grounded, groundedAll } from './look';
import { box, Look, look, M, makeHouse, makePlug, makePerson, noiseTex, rnd, textTex, pipe, pipeGeo, netPanel } from './models';

const std2 = new THREE.MeshStandardMaterial({ color: '#7f8a45', roughness: 1 });
export interface Box2 { x0: number; x1: number; z0: number; z1: number; truckOnly?: boolean }
export const YARD = { x0: -160, x1: -100, z0: -75, z1: -10 };
export const GATE = { x: -130, z: -10, half: 4.2 };
export const BUTTON = new THREE.Vector3(-124.6, 0, -12);
export const BOARD = new THREE.Vector3(-150.2, 0, -50);
export const PILES: Record<Mat, THREE.Vector3> = {
  posts: new THREE.Vector3(-105, 0, -28), rails: new THREE.Vector3(-105, 0, -35), boards: new THREE.Vector3(-105, 0, -42),
  bags: new THREE.Vector3(-105, 0, -49), gate: new THREE.Vector3(-105, 0, -56),
};
export const SITE = new THREE.Vector3(177, 0, -24);
export const CUSTOMER = new THREE.Vector3(181, 0, -11.5);
export const SCRAP = new THREE.Vector3(180.5, 0, -25);
export const DROP = new THREE.Vector3(171.5, 0, -9.8); // where material lands on site
/** Moves the job site to one of the side streets. Sets the whole spot, because a fence of your own may have left it anywhere. */
export const lot = { dx: 0 };
export function setLot(dx: number) { lot.dx = dx; SITE.set(177 + dx, 0, -24); CUSTOMER.set(181 + dx, 0, -11.5); SCRAP.set(180.5 + dx, 0, -25); DROP.set(171.5 + dx, 0, -9.8); }

/** A fence line on the ground: the points it runs through and the feet in each straight run. */
export interface Link { a: THREE.Vector3; b: THREE.Vector3; mid: THREE.Vector3; yaw: number; len: number; g: THREE.Group; gate: THREE.Group | null; leaf: THREE.Group | null; box: Box2; solid: Box2; state: 'up' | 'down' | 'gate'; open: number; want: number }
export interface Frame { pts: THREE.Vector3[]; runs: number[] }
/** PIN is the true property line. LAY is where the crew put their stakes, which is where the fence gets built. */
export const PIN: Frame = { pts: [], runs: [] }, LAY: Frame = { pts: [], runs: [] };
export function setPins(pins: [number, number][], runs: number[], dx: number) { PIN.pts = pins.map(([x, z]) => new THREE.Vector3(x + dx, 0, z)); PIN.runs = LAY.runs = [...runs]; LAY.pts = PIN.pts.map(p => p.clone()); }
setPins(JOB.pins, JOB.runs, 0); // the first job's line, so the world can be built before a job is picked
export function setStakes(st: ([number, number] | null)[]) { LAY.pts = PIN.pts.map((p, i) => st[i] ? new THREE.Vector3(st[i]![0], 0, st[i]![1]) : p.clone()); }
function seg(F: Frame, ft: number) { let k = 0, f = ft; while (k < F.runs.length - 1 && f > F.runs[k]) f -= F.runs[k++]; const a = F.pts[k], b = F.pts[k + 1], d = b.clone().sub(a); return { a, d, t: f / F.runs[k], u: d.clone().normalize() }; }
/** The spot this many feet along the line, and `off` metres to the house side of it. */
export function along(ft: number, off = 0, F: Frame = LAY) { const { a, d, t, u } = seg(F, ft); return new THREE.Vector3(a.x + d.x * t - u.z * off, 0, a.z + d.z * t + u.x * off); }
/** Turn for a group whose own -z should run down the line. */
export function yawAt(ft: number, F: Frame = LAY) { const { u } = seg(F, ft); return Math.atan2(-u.x, -u.z); }
/** Feet along the line and metres off it, for a spot on the ground. */
export function local(p: THREE.Vector3, F: Frame = LAY) {
  let best = { ft: 0, off: 1e9 }, start = 0;
  F.runs.forEach((len, k) => { const a = F.pts[k], d = F.pts[k + 1].clone().sub(a), L = d.length(), u = d.clone().divideScalar(L), r = p.clone().sub(a), t = THREE.MathUtils.clamp((r.x * u.x + r.z * u.z) / L, 0, 1), q = a.clone().addScaledVector(d, t), dist = Math.hypot(p.x - q.x, p.z - q.z); if (dist < Math.abs(best.off)) best = { ft: start + t * len, off: (-(r.x * u.z) + r.z * u.x) >= 0 ? dist : -dist }; start += len; });
  return best;
}
export const rigHome = { trailer: [-138.5, -61], machine: [-132.5, -58], barrow: [-134.6, -62.5], build: [-144.5, -61] } as const;
// Van Duzen Lawn Care, next door to the yard
export const VD = { x0: -246, x1: -166, z0: -126, z1: -10, lane: -175 };
export const DUMP = new THREE.Vector3(-171, 0, -102);
export const YARDGUY = new THREE.Vector3(-181, 0, -50);
export const CRATES = { wood: new THREE.Vector3(-189, 0, -108), stone: new THREE.Vector3(-182, 0, -108) };
export const inYard = (x: number, z: number) => x > YARD.x0 && x < YARD.x1 && z > YARD.z0 && z < YARD.z1;

export class World {
  scene = new THREE.Scene();
  solids: Box2[] = [];
  sun = new THREE.DirectionalLight('#fff0d6', 3.4);
  customer = makePerson('#7d9bb5', null);
  scrap = new THREE.Group(); private gas = new THREE.Group();
  pins: THREE.Group[] = [];
  /** The yard's piles and gate kits are whatever today's job is made of. */
  private rolls!: THREE.InstancedMesh; private stacks: THREE.InstancedMesh[] = []; private kits: THREE.Object3D[][] = [[], [], []];
  setJob() {
    { const L = look(); this.stacks.forEach((s, i) => { s.material = i === 1 ? L.dark : L.main; s.geometry = L.chain && i < 2 ? PIPES[i] : s.userData.wood; }); this.stacks[2].visible = !L.chain; this.rolls.visible = L.chain; this.rolls.material = L.main; this.kits.forEach((ks, k) => ks.forEach(h => (h.visible = k === (L.chain ? 1 : L.picket ? 2 : 0)))); }
    this.sitePile.position.set(DROP.x, 0.06, DROP.z); this.customer.root.position.copy(CUSTOMER); this.customer.root.visible = !JOB.own; this.scrap.position.copy(SCRAP);
    const ft = postsAt(JOB.actualFt)[JOB.gasLinePost]; this.gas.visible = ft !== undefined; if (ft !== undefined) { this.gas.position.copy(along(ft, 0, PIN)); this.gas.rotation.y = yawAt(ft, PIN); }
    this.scene.remove(...this.pins); this.pins = (JOB.own ? [] : PIN.pts).map(p => { // survey pins: a bar in the ground with a pink flag
      const g = new THREE.Group(), pink = new THREE.MeshBasicMaterial({ color: '#ff4fa0' }); g.add(box(0.03, 0.16, 0.03, M.galv, 0, 0.08, 0), box(0.07, 0.03, 0.07, M.orange, 0, 0.17, 0), box(0.012, 0.75, 0.012, M.galv, 0.12, 0.37, 0), box(0.2, 0.13, 0.01, pink, 0.22, 0.68, 0)); g.position.copy(p); return g;
    });
    if (this.pins.length) this.scene.add(...this.pins);
  }
  bags: THREE.Object3D[] = []; crateWood = new THREE.Group(); crateStone = new THREE.Group(); dirtPile!: THREE.Mesh; sitePile = new THREE.Group(); groundSolid: Box2 = { x0: DROP.x - 1, x1: DROP.x + 1, z0: DROP.z - 1.7, z1: DROP.z + 1.3 };
  gateOpen = 0; gateTarget = 0;
  gateSolid: Box2 = { x0: GATE.x - GATE.half, x1: GATE.x + GATE.half, z0: GATE.z - 0.3, z1: GATE.z + 0.3 };
  private gate = new THREE.Group();

  constructor() {
    this.light(); this.ground(); this.yard(); this.vanDuzen(); this.street(); this.site(); this.add(groundedAll(this.shade));
  }
  /** What gets a soft dark patch under it: where, and how big. */
  private shade: [number, number, number, number][] = [];
  private add(...o: THREE.Object3D[]) { this.scene.add(...o); }
  private solid(x: number, z: number, w: number, d: number) { this.solids.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 }); }

  private light() {
    const sky = new Sky(); sky.scale.setScalar(4000);
    const u = sky.material.uniforms; u.turbidity.value = 5; u.rayleigh.value = 1.4; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.8;
    const dir = new THREE.Vector3(0.55, 0.6, 0.58).normalize(); u.sunPosition.value.copy(dir);
    this.add(sky, new THREE.HemisphereLight('#cfe4ff', '#6d7a4c', 1.25));
    const s = this.sun; s.castShadow = true; s.shadow.mapSize.set(2048, 2048); s.shadow.bias = -0.0004; s.shadow.normalBias = 0.04; s.shadow.radius = 1.8;
    Object.assign(s.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 160 });
    s.userData.dir = dir; this.add(s, s.target);
    this.scene.fog = new THREE.Fog('#c5d6e2', 120, 420);
  }
  /** Shadows cover a square `half` metres each way, set mostly in front of the camera, where you can see them. It moves in whole shadow pixels so the edges do not crawl. */
  followSun(p: THREE.Vector3, yaw = 0, half = 38) {
    const s = this.sun, c = s.shadow.camera; if (c.right !== half) { Object.assign(c, { left: -half, right: half, top: half, bottom: -half }); c.updateProjectionMatrix(); }
    const ax = this.sunAxes, px = half * 2 / s.shadow.mapSize.x, q = p.clone().add(new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(half * 0.5));
    for (const a of ax) { const d = q.dot(a); q.addScaledVector(a, Math.round(d / px) * px - d); }
    s.target.position.copy(q); s.position.copy(q).addScaledVector(s.userData.dir, 80);
  }
  private get sunAxes() { const d = this.sun.userData.dir as THREE.Vector3, x = new THREE.Vector3(0, 1, 0).cross(d).normalize(); return [x, d.clone().cross(x)]; }

  private flat(x: number, z: number, w: number, d: number, y: number, mat: THREE.Material) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), mat); m.position.set(x, y, z); m.receiveShadow = true; this.add(m); return m;
  }
  private ground() {
    const grass = new THREE.MeshStandardMaterial({ map: noiseTex('#5f8040', ['#4c6c31', '#7c9a50', '#8aa35a', '#3f5d2a'], 5000, 3, [170, 170]), roughness: 1 });
    this.flat(0, 0, 900, 900, 0, grass);
    const tar = (r: [number, number]) => new THREE.MeshStandardMaterial({ map: noiseTex('#4a4b4d', ['#3a3b3d', '#5f6062', '#6a6a6a'], 5000, 2, r), roughness: 0.95 });
    this.flat(0, 0, 560, 10, 0.03, tar([90, 2]));
    for (const { dx } of STREETS) { this.flat(162 + dx, -42.5, 8, 75, 0.028, tar([2, 12])); const bulb = new THREE.Mesh(new THREE.CircleGeometry(13, 44).rotateX(-Math.PI / 2), tar([4, 4])); bulb.position.set(162 + dx, 0.027, -85); bulb.receiveShadow = true; this.add(bulb); } // room to swing a trailer around
    const gravel = (r: [number, number]) => new THREE.MeshStandardMaterial({ map: noiseTex('#9a938a', ['#7d776e', '#b8b1a5', '#6b665e', '#c9c3b8'], 7000, 4, r), roughness: 1 });
    this.flat(-130, -42.5, 59, 64, 0.02, gravel([12, 13])); this.flat(-130, -7.5, 9, 6, 0.025, gravel([2, 1]));
    const line = new THREE.MeshStandardMaterial({ color: '#e8c33f', roughness: 0.8 }), n = 70;
    const dash = new THREE.InstancedMesh(new THREE.BoxGeometry(3, 0.01, 0.14), line, n), m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) dash.setMatrixAt(i, m.makeTranslation(-276 + i * 8, 0.04, 0)); this.add(dash);
    const cuts = [[-179, -171], [-134.5, -125.5], ...STREETS.map(st => [158 + st.dx, 166 + st.dx])].sort((p, q) => p[0] - q[0]);
    for (const z of [5.15, -5.15]) for (const [a, b] of z > 0 ? [[-280, 280]] : cuts.map((c, k) => [k ? cuts[k - 1][1] : -280, c[0]]).concat([[cuts[cuts.length - 1][1], 280]])) this.add(box(b - a, 0.14, 0.3, M.concrete, (a + b) / 2, 0.07, z));
    this.flat(0, 7.2, 560, 1.6, 0.05, M.concrete);
  }

  /** Every 3 m panel of chain link is its own piece: it can come down, and a gate can go in the gap. */
  links: Link[] = []; private built: { g: THREE.Group; solids: Box2[]; hinge: THREE.Group; yaw: number; gate: Box2[]; open: boolean; at: THREE.Vector3 }[] = []; private mesh?: THREE.Material;
  private chainMat() {
    if (this.mesh) return this.mesh;
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!;
    g.strokeStyle = '#a9b1b5'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, 32); g.lineTo(32, 0); g.lineTo(64, 32); g.lineTo(32, 64); g.closePath(); g.stroke();
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(15, 9.5); t.colorSpace = THREE.SRGBColorSpace;
    return (this.mesh = new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.25, side: THREE.DoubleSide, metalness: 0.5, roughness: 0.5 }));
  }
  private chain(x0: number, z0: number, x1: number, z1: number) {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.round(len / 3), h = 1.9, L = len / n, yaw = -Math.atan2(z1 - z0, x1 - x0), at = (i: number) => new THREE.Vector3(x0 + (x1 - x0) * i / n, 0, z0 + (z1 - z0) * i / n);
    const post = () => new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, h + 0.1, 8), M.galv);
    for (let i = 0; i < n; i++) {
      const a = at(i), b = at(i + 1), mid = a.clone().lerp(b, 0.5), g = new THREE.Group(), net = new THREE.Mesh(new THREE.PlaneGeometry(L, h), this.chainMat()); net.position.y = h / 2;
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, L, 8).rotateZ(Math.PI / 2), M.galv); rail.position.y = h; const p = post(); p.position.set(-L / 2, h / 2, 0); p.castShadow = rail.castShadow = true;
      g.add(net, rail, p); g.position.copy(mid); g.rotation.y = yaw; this.add(g);
      const box = { x0: Math.min(a.x, b.x) - 0.15, x1: Math.max(a.x, b.x) + 0.15, z0: Math.min(a.z, b.z) - 0.15, z1: Math.max(a.z, b.z) + 0.15 }, solid = { ...box }; this.solids.push(solid);
      this.links.push({ a, b, mid, yaw, len: L, g, gate: null, leaf: null, box, solid, state: 'up', open: 0, want: 0 });
    }
    const e = post(); e.position.set(x1, h / 2, z1); this.add(e);
  }
  setLink(i: number, state: Link['state']) {
    const l = this.links[i]; if (!l) return; l.state = state; l.g.visible = state === 'up'; l.open = l.want = 0;
    if (state === 'gate' && !l.gate) { // two posts that stay put, and a leaf that swings on the first one
      const h = 1.75, L = l.len - 0.12, leaf = new THREE.Group(), net = new THREE.Mesh(new THREE.PlaneGeometry(L - 0.1, h - 0.1), this.chainMat()); net.position.set(L / 2 + 0.06, h / 2 + 0.1, 0);
      leaf.add(net, box(L, 0.05, 0.05, M.galv, L / 2 + 0.06, h + 0.08, 0), box(L, 0.05, 0.05, M.galv, L / 2 + 0.06, 0.12, 0), box(0.05, h, 0.05, M.galv, 0.08, h / 2 + 0.1, 0), box(0.05, h, 0.05, M.galv, L + 0.04, h / 2 + 0.1, 0), box(0.1, 0.16, 0.09, M.orange, L - 0.02, 1.05, 0.05));
      l.gate = new THREE.Group(); l.gate.add(box(0.09, 2.05, 0.09, M.galv, 0, 1.02, 0), box(0.09, 2.05, 0.09, M.galv, l.len, 1.02, 0), leaf); l.leaf = leaf; l.gate.position.copy(l.a); l.gate.rotation.y = l.yaw; this.add(l.gate);
    }
    if (l.gate) { l.gate.visible = state === 'gate'; l.leaf!.rotation.y = 0; }
    this.linkSolid(l);
  }
  private linkSolid(l: Link) { Object.assign(l.solid, l.state === 'up' || (l.state === 'gate' && l.open < 0.5) ? l.box : { x0: 1e9, x1: 1e9, z0: 1e9, z1: 1e9 }); }
  /** The panel within reach of this spot, or -1. */
  linkNear(p: THREE.Vector3, r: number) {
    let best = -1, d = r;
    this.links.forEach((l, i) => { const ab = l.b.clone().sub(l.a), t = THREE.MathUtils.clamp(p.clone().sub(l.a).dot(ab) / ab.lengthSq(), 0.08, 0.92), q = l.a.clone().addScaledVector(ab, t), k = Math.hypot(p.x - q.x, p.z - q.z); if (k < d) { d = k; best = i; } });
    return best;
  }
  /** Fences that stand in the world from day to day: the ones you built for yourself, and the old ones around town. */
  setBuilt(list: Built[]) {
    for (const b of this.built) { this.scene.remove(b.g); for (const s of [...b.solids, ...b.gate]) { const k = this.solids.indexOf(s); if (k >= 0) this.solids.splice(k, 1); } }
    this.built = list.map(f => {
      const g = new THREE.Group(), solids: Box2[] = [], F: Frame = { pts: f.pins.map(([x, z]) => new THREE.Vector3(x, 0, z)), runs: f.runs }, total = f.runs.reduce((a, b) => a + b, 0), post: number[] = [0]; let c = 0;
      f.runs.forEach((r, k) => { const gate = k ? 0 : 4, n = Math.ceil((r - gate) / 8); for (let i = k ? 1 : 0; i <= n; i++) post.push(c + gate + i * (r - gate) / n); c += r; });
      const wood = f.town ? this.grey : M.wood, dark = f.town ? this.grey : M.woodDark, at = post.map(ft => along(Math.min(ft, total), 0, F));
      at.forEach(p => { g.add(box(0.1, 1.95, 0.1, wood, p.x, 0.97, p.z)); solids.push({ x0: p.x - 0.1, x1: p.x + 0.1, z0: p.z - 0.1, z1: p.z + 0.1 }); });
      for (let i = 1; i < at.length - 1; i++) { const a = at[i], b = at[i + 1], len = a.distanceTo(b), bay = new THREE.Group(), n = Math.ceil(len / 0.3); bay.position.copy(a); bay.rotation.y = Math.atan2(-(b.x - a.x), -(b.z - a.z));
        bay.add(...[0.3, 0.98, 1.66].map(y => box(0.045, 0.09, len, dark, 0.07, y, -len / 2)), box(0.04, 1.8, len - 0.02, wood, 0.115, 0.98, -len / 2)); g.add(bay);
        for (let k = 0; k <= n; k++) { const q = a.clone().lerp(b, k / n); solids.push({ x0: q.x - 0.16, x1: q.x + 0.16, z0: q.z - 0.16, z1: q.z + 0.16 }); } }
      const gate = gateFrame({ ...look(), chain: false, picket: false, main: wood, dark }), hinge = new THREE.Group(); gate.position.set(0.1, 0.02, -0.08); hinge.add(gate); hinge.position.copy(at[0]); const yaw = yawAt(1, F); hinge.rotation.y = yaw + 1.2; g.add(hinge); // left standing open
      const gs: Box2[] = []; for (let k = 1; k < 4; k++) { const q = at[0].clone().lerp(at[1], k / 4); gs.push({ x0: q.x - 0.16, x1: q.x + 0.16, z0: q.z - 0.16, z1: q.z + 0.16 }); }
      g.traverse(o => { o.castShadow = true; }); for (let i = 1; i < at.length; i++) { const s = grounded(0.9, at[i - 1].distanceTo(at[i]) + 0.3); s.position.lerpVectors(at[i - 1], at[i], 0.5).setY(0.056); s.rotation.y = Math.atan2(at[i].x - at[i - 1].x, at[i].z - at[i - 1].z); if (i > 1) g.add(s); } this.scene.add(g); this.solids.push(...solids); return { g, solids, hinge, yaw, gate: gs, open: true, at: at[0].clone().lerp(at[1], 0.5) };
    });
  }
  private grey = new THREE.MeshStandardMaterial({ color: '#9b9588', roughness: 1 });
  /** The gate of a standing fence within reach, or -1. */
  gateNear(p: THREE.Vector3, r: number) { return this.built.findIndex(b => Math.hypot(p.x - b.at.x, p.z - b.at.z) < r); }
  gateOpenAt(i: number) { return this.built[i].open; }
  swingGate(i: number) { const b = this.built[i]; b.open = !b.open; b.hinge.rotation.y = b.yaw + (b.open ? 1.2 : 0); if (b.open) for (const s of b.gate) { const k = this.solids.indexOf(s); if (k >= 0) this.solids.splice(k, 1); } else this.solids.push(...b.gate); }
  builtNear(list: Built[], p: THREE.Vector3, r: number) { return list.findIndex(f => Math.abs(local(p, { pts: f.pins.map(([x, z]) => new THREE.Vector3(x, 0, z)), runs: f.runs }).off) < r); }
  private sign(x: number, z: number, lines: string[], bg: string, fg: string, w = 1.3, h = 0.65, yaw = 0, y = 1.7) {
    const g = new THREE.Group();
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: textTex(lines, bg, fg, 512, Math.round(512 * h / w)), roughness: 0.6 }));
    face.position.set(0, y, 0.03); g.add(face, box(w, h, 0.04, M.galv, 0, y, 0), box(0.07, y, 0.07, M.galv, 0, y / 2, -0.03));
    g.position.set(x, 0, z); g.rotation.y = yaw; this.add(g);
  }

  private yard() {
    const Y = YARD, g0 = GATE.x - GATE.half, g1 = GATE.x + GATE.half;
    this.chain(Y.x0, Y.z1, g0, Y.z1); this.chain(g1, Y.z1, Y.x1, Y.z1);
    this.chain(Y.x0, Y.z0, Y.x1, Y.z0); this.chain(Y.x0, Y.z0, Y.x0, Y.z1); this.chain(Y.x1, Y.z0, Y.x1, Y.z1);
    // rolling gate
    const w = GATE.half * 2;
    for (const y of [0.25, 1.1, 1.9]) this.gate.add(box(w, 0.07, 0.07, M.galv, 0, y, 0));
    for (let i = 0; i <= 14; i++) this.gate.add(box(0.035, 1.7, 0.035, M.galv, -w / 2 + w * i / 14, 1.08, 0));
    this.gate.position.set(GATE.x, 0, GATE.z + 0.25); this.add(this.gate); this.solids.push(this.gateSolid);
    this.add(box(0.3, 1.2, 0.25, M.orange, BUTTON.x, 0.6, BUTTON.z, 0.03), box(0.12, 0.12, 0.06, M.red, BUTTON.x, 1.0, BUTTON.z - 0.14));
    this.sign(-135.8, -11.2, ['SLOW', '15 km/h'], '#f4f4f0', '#15181b', 1.1, 1.0, Math.PI); this.sign(-135.8, -8.6, ['YARD', '15 km/h'], '#f4f4f0', '#15181b', 1.1, 1.0);
    // sea can with the job board on its side
    const can = new THREE.Group(), steel = new THREE.MeshStandardMaterial({ color: '#9c3d22', roughness: 0.65, metalness: 0.35 });
    can.add(box(2.4, 2.5, 12, steel, 0, 1.35, 0));
    const ribs = new THREE.InstancedMesh(new THREE.BoxGeometry(2.48, 2.3, 0.14), steel, 38), m = new THREE.Matrix4();
    for (let i = 0; i < 38; i++) ribs.setMatrixAt(i, m.makeTranslation(0, 1.35, -5.8 + i * 0.313)); ribs.castShadow = true; can.add(ribs);
    for (const x of [-1.2, 1.2]) for (const z of [-6, 6]) can.add(box(0.16, 2.6, 0.16, M.black, x, 1.35, z));
    can.position.set(-152, 0, -50); this.add(can); this.solid(-152, -50, 2.6, 12.2); this.shade.push([-152, -50, 4.2, 13.8]);
    const jb = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.3), new THREE.MeshStandardMaterial({ map: textTex(['JOB BOARD', 'Today: 3 jobs', 'Pick one'], '#f3ecd9', '#22303a', 512, 300), roughness: 0.8 }));
    jb.position.set(-150.68, 1.6, -50); jb.rotation.y = Math.PI / 2; this.add(jb, box(0.06, 1.42, 2.32, M.wood, -150.73, 1.6, -50));
    // material piles
    const P = PILES, stack = (c: THREE.Vector3, nx: number, ny: number, w2: number, h2: number, len: number, mat: THREE.Material) => {
      const im = new THREE.InstancedMesh(new THREE.BoxGeometry(len, h2 * 0.94, w2 * 0.94), mat, nx * ny);
      for (let i = 0; i < nx * ny; i++) im.setMatrixAt(i, m.makeTranslation(c.x + (rnd() - 0.5) * 0.06, 0.2 + h2 * (((i / nx) | 0) + 0.5), c.z + (i % nx - (nx - 1) / 2) * w2));
      im.castShadow = im.receiveShadow = true; im.userData.wood = im.geometry; this.add(im); this.stacks.push(im);
      for (const x of [-len / 3, len / 3]) this.add(box(0.12, 0.2, nx * w2, M.woodDark, c.x + x, 0.1, c.z));
      this.solid(c.x, c.z, len, nx * w2); this.shade.push([c.x, c.z, len + 0.9, nx * w2 + 0.9]);
    };
    stack(P.posts, 14, 7, 0.11, 0.11, 2.8, M.wood); stack(P.rails, 16, 9, 0.1, 0.05, 2.5, M.woodDark); stack(P.boards, 11, 26, 0.15, 0.028, 1.9, M.wood);
    this.rolls = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.155, 0.155, 1.5, 14).rotateZ(Math.PI / 2), M.galv, 10); for (let i = 0; i < 10; i++) this.rolls.setMatrixAt(i, m.makeTranslation(P.boards.x, 0.36 + ((i / 5) | 0) * 0.32, P.boards.z + (i % 5 - 2) * 0.33)); this.rolls.castShadow = true; this.add(this.rolls); // chain link mesh
    const bags = new THREE.Group();
    for (let y = 0; y < 5; y++) for (let i = 0; i < 6; i++) bags.add(box(0.62, 0.15, 0.42, M.bag, (i % 2 - 0.5) * 0.66, 0.24 + y * 0.145, ((i >> 1) - 1) * 0.45, 0.06));
    this.bags = [...bags.children]; bags.position.copy(P.bags); this.add(bags, box(1.5, 0.16, 1.5, M.woodDark, P.bags.x, 0.08, P.bags.z)); this.solid(P.bags.x, P.bags.z, 1.5, 1.5); this.shade.push([P.bags.x, P.bags.z, 2.3, 2.3]);
    for (let i = 0; i < 3; i++) { const L = { ...look(), chain: false, picket: false }; for (const [k, h] of [gateFrame(), gateFrame({ ...L, chain: true, main: M.galv }), gateFrame({ ...L, picket: true })].entries()) { h.position.set(P.gate.x + 0.2 * i, 0.02, P.gate.z + 0.6); h.rotation.set(0, Math.PI / 2, 0.14); h.visible = !k; this.kits[k].push(h); this.add(h); } } this.solid(P.gate.x + 0.2, P.gate.z, 0.9, 1.4);
    const names: Record<Mat, string> = { posts: 'POSTS', rails: 'RAILS', boards: 'FENCING', bags: 'PORTLAND', gate: 'GATE KITS' };
    for (const k of Object.keys(P) as Mat[]) this.sign(P[k].x + 2.6, P[k].z, [names[k]], '#ef6c1a', '#ffffff', 1.5, 0.45, -Math.PI / 2, 1.9);
    for (const [x, z] of [[-158, -25], [-158, -30], [-157, -68]]) this.add(box(1.2, 0.9, 1.2, M.woodDark, x, 0.45, z, 0.03));
  }

  private vanDuzen() {
    const gravel = new THREE.MeshStandardMaterial({ map: noiseTex('#a39a8b', ['#857d70', '#c2b8a6', '#6f685d'], 6000, 4, [3, 22]), roughness: 1 }), pad = gravel.clone(); pad.map = gravel.map!.clone(); pad.map.repeat.set(10, 8);
    this.flat(VD.lane, -45, 7, 80, 0.022, gravel); this.flat(-184, -97, 40, 30, 0.024, pad); this.flat(-189, -48, 24, 46, 0.02, pad);
    this.sign(-181.5, -9, ['VAN DUZEN', 'LAWN CARE'], '#1f5a34', '#ffffff', 2.6, 1.1, 0, 1.9);
    // barn
    const barn = new THREE.Group(), red = new THREE.MeshStandardMaterial({ color: '#8b2a20', roughness: 0.85 }), white = new THREE.MeshStandardMaterial({ color: '#eee9dd', roughness: 0.8 }), tin = new THREE.MeshStandardMaterial({ color: '#8f979b', roughness: 0.4, metalness: 0.6 });
    const sh = new THREE.Shape(); [[-6, 0], [6, 0], [6, 4.6], [4.1, 7.4], [0, 9.2], [-4.1, 7.4], [-6, 4.6]].forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y)));
    const shell = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 17, bevelEnabled: false }), red); shell.position.z = -8.5; shell.castShadow = shell.receiveShadow = true; barn.add(shell);
    for (const s of [-1, 1]) for (const [x0, y0, x1, y1] of [[6.4, 4.2, 4.1, 7.5], [4.1, 7.5, 0, 9.35]]) { const L = Math.hypot(x1 - x0, y1 - y0), r = box(L + 0.1, 0.12, 18, tin, s * (x0 + x1) / 2, (y0 + y1) / 2, 0); r.rotation.z = -s * Math.atan2(y1 - y0, x0 - x1); barn.add(r); }
    barn.add(box(4.2, 4, 0.12, white, 0, 2, 8.52), box(3.9, 3.7, 0.16, red, 0, 1.95, 8.52)); for (const a of [-0.76, 0.76]) { const c = box(0.2, 5.1, 0.2, white, 0, 1.95, 8.55); c.rotation.z = a; barn.add(c); } barn.add(box(1.4, 1.4, 0.15, white, 0, 6.4, 8.52));
    barn.position.set(-204, 0, -30); barn.rotation.y = Math.PI / 2; this.add(barn); this.solid(-204, -30, 17.6, 12.6); this.shade.push([-204, -30, 21, 16], [-202, -60, 21, 21], [CRATES.wood.x, CRATES.wood.z, 6.4, 11], [CRATES.stone.x, CRATES.stone.z, 6.4, 11], [-191.5, -40, 3.6, 5]);
    // salt dome
    const dome = new THREE.Mesh(new THREE.SphereGeometry(8.5, 40, 18, 0.5, Math.PI * 2 - 1, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#c9ccc6', roughness: 0.75, side: THREE.DoubleSide })); dome.scale.y = 0.95; dome.position.set(-202, 1.2, -60); dome.rotation.y = Math.PI; dome.castShadow = true; this.add(dome);
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(8.55, 8.55, 1.3, 40, 1, true, 2.08, Math.PI * 2 - 1), M.concrete); (wall.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide; wall.position.set(-202, 0.65, -60); this.add(wall);
    const salt = new THREE.Mesh(new THREE.ConeGeometry(5.6, 3.9, 28), new THREE.MeshStandardMaterial({ color: '#e6ebee', roughness: 0.9 })); salt.position.set(-203, 1.95, -60); salt.castShadow = true; this.add(salt); this.solid(-202, -60, 15, 15);
    // sand and stone bays, a loader and the yard guy
    for (const [z, c] of [[-41.5, '#cdb07a'], [-46.5, '#8f8b85']] as const) { const h = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 8, 0, 6.3, 0, 1.57), new THREE.MeshStandardMaterial({ color: c, roughness: 1 })); h.scale.set(2.6, 1.5, 2.1); h.position.set(-196.6, 0, z); h.castShadow = true; this.add(h); }
    for (const z of [-39, -44, -49]) this.add(box(5, 1.5, 0.6, M.concrete, -196.5, 0.75, z)); this.add(box(0.6, 1.5, 10.6, M.concrete, -199.2, 0.75, -44)); this.solid(-196.8, -44, 5.6, 10.8);
    const ld = new THREE.Group(), yel = new THREE.MeshStandardMaterial({ color: '#e0a21b', roughness: 0.5 });
    ld.add(box(1.5, 0.9, 2.6, yel, 0, 1, 0, 0.1), box(1.2, 1, 1.2, M.black, 0, 1.9, -0.4, 0.08), box(1.9, 0.7, 0.9, yel, 0, 0.6, 2.2, 0.05)); for (const x of [-0.85, 0.85]) { ld.add(box(0.14, 0.14, 1.6, yel, x * 0.8, 1, 1.5)); for (const z of [-0.8, 0.8]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.4, 16).rotateZ(Math.PI / 2), M.rubber); w.position.set(x, 0.55, z); w.castShadow = true; ld.add(w); } }
    ld.position.set(-191.5, 0, -40); ld.rotation.y = 0.5; this.add(ld); this.solid(-191.5, -40, 2.6, 3.4);
    const guy = makePerson('#2d6a3e', '#f4f4f0'); guy.root.position.copy(YARDGUY); guy.root.rotation.y = 0.6; this.add(guy.root);
    // pond at the back
    const pond = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#2d4f5c', roughness: 0.06, metalness: 0.35 })); pond.scale.set(15, 1, 11); pond.position.set(-226, 0.05, -104); this.add(pond);
    const bank = new THREE.Mesh(new THREE.RingGeometry(0.98, 1.1, 48).rotateX(-Math.PI / 2), M.dirt); bank.scale.copy(pond.scale); bank.position.set(-226, 0.045, -104); bank.receiveShadow = true; this.add(bank); this.solid(-226, -104, 27, 18);
    for (let i = 0; i < 26; i++) { const a = rnd() * 6.3; const r = box(0.03, 1 + rnd() * 0.6, 0.03, std2, -226 + Math.cos(a) * 15.6, 0.6, -104 + Math.sin(a) * 11.5); r.rotation.z = (rnd() - 0.5) * 0.3; this.add(r); }
    // two open-top crates, like sea cans with the lids off
    for (const [p, c] of [[CRATES.wood, '#2c5c82'], [CRATES.stone, '#a5602a']] as const) {
      const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, metalness: 0.3 }), g = new THREE.Group();
      g.add(box(4.6, 0.1, 9, m, 0, 0.1, 0), box(0.1, 1.5, 9, m, -2.3, 0.8, 0), box(0.1, 1.5, 9, m, 2.3, 0.8, 0), box(4.6, 1.5, 0.1, m, 0, 0.8, -4.5), box(4.6, 1.5, 0.1, m, 0, 0.8, 4.5));
      for (let i = 0; i < 14; i++) for (const x of [-2.37, 2.37]) g.add(box(0.07, 1.4, 0.3, m, x, 0.8, -4.2 + i * 0.646)); for (let i = 0; i < 7; i++) g.add(box(0.3, 1.4, 0.07, m, -1.95 + i * 0.65, 0.8, 4.57));
      g.position.copy(p); this.add(g); this.solid(p.x, p.z, 4.9, 9.3);
    }
    this.sign(CRATES.wood.x, -103, ['WOOD'], '#f4f4f0', '#15181b', 1.3, 0.5, 0, 1.15); this.sign(CRATES.stone.x, -103, ['CONCRETE'], '#f4f4f0', '#15181b', 1.3, 0.5, 0, 1.15);
    for (let i = 0; i < 70; i++) { const b = box(0.14, 0.03, 0.7 + rnd() * 1.2, i % 3 ? M.woodDark : M.wood, (rnd() - 0.5) * 3.4, 0.3 + i * 0.007, (rnd() - 0.5) * 7); b.rotation.set((rnd() - 0.5) * 0.5, rnd() * 3, 0); b.castShadow = false; b.position.add(CRATES.wood); this.add(b); }
    for (let i = 0; i < 16; i++) { const g = makePlug(i % 5 === 0); g.position.set(CRATES.stone.x + (rnd() - 0.5) * 3.4, 0.45, CRATES.stone.z + (rnd() - 0.5) * 7); g.rotation.set(1.57, 0, rnd() * 6); this.add(g); }
    for (let i = 0; i < 9; i++) { const b = box(0.14, 0.03, 0.9, M.wood, (rnd() - 0.5) * 2.4, 0.95 + i * 0.03, 2.6 + rnd()); b.rotation.y = rnd() * 3; this.crateWood.add(b); } this.crateWood.position.copy(CRATES.wood); this.add(this.crateWood);
    for (let i = 0; i < 4; i++) { const g = makePlug(i >= 2); g.position.set(-1.3 + i * 0.85, 0.95, 3); g.rotation.set(1.57, 0, i * 2); this.crateStone.add(g); } this.crateStone.position.copy(CRATES.stone); this.add(this.crateStone);
    this.dirtPile = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.dirt); this.dirtPile.castShadow = this.dirtPile.receiveShadow = true; this.dirtPile.visible = false; this.add(this.dirtPile);
  }

  private street() {
    const walls = ['#c9b79c', '#a3b1b5', '#b58a70', '#d8d2c2', '#8d9c86', '#9a8f9c'], roofs = ['#4b4745', '#5d4a40', '#3d454d'];
    const houses: [number, number, number][] = [];
    for (let i = 0; i < 11; i++) houses.push([-150 + i * 34, 24, Math.PI]);
    for (let i = 0; i < 6; i++) houses.push([-72 + i * 36, -24, 0]);
    for (let i = houses.length - 1; i >= 0; i--) if (houses[i][1] < 0 && STREETS.some(s => houses[i][0] > 138 + s.dx && houses[i][0] < 215 + s.dx)) houses.splice(i, 1);
    houses.push([236, -24, 0]); for (const { dx } of STREETS) houses.push([147 + dx, -52, Math.PI / 2], [147 + dx, -24, Math.PI / 2], [199 + dx, -66, -Math.PI / 2]);
    houses.forEach(([x, z, r], i) => {
      if (x === 108 && z < 0) x = 112;
      const h = makeHouse(walls[i % 6], roofs[i % 3]); h.position.set(x, 0, z); h.rotation.y = r; this.add(h); const t = Math.abs(Math.sin(r)) > 0.5; this.solid(x, z, t ? 9.4 : 12.4, t ? 12.4 : 9.4); this.shade.push([x, z, t ? 12.4 : 15.4, t ? 15.4 : 12.4]);
      if (!t) this.flat(x + 8.6 * (z < 0 ? 1 : -1), z < 0 ? -12.5 : 15.5, 3.4, 15, 0.035, M.concrete);
    });
    // trees
    const spots: [number, number, number][] = [];
    for (let i = 0; i < 1500 && spots.length < 210; i++) {
      const x = -290 + rnd() * 580, z = -150 + rnd() * 250;
      const clear = Math.abs(z) < 11 || (x > -250 && x < -94 && z > -130 && z < 0) || STREETS.some(s => x > 145 + s.dx && x < 222 + s.dx && z > -102 && z < 0) || houses.some(h => Math.hypot(h[0] - x, h[1] - z) < 11) || (Math.abs(z) < 34 && rnd() < 0.72);
      if (!clear) spots.push([x, z, 0.8 + rnd() * 0.7]);
    }
    for (const { dx } of STREETS) spots.push([205 + dx, -42, 1.2], [194 + dx, -46, 1], [211 + dx, -12, 0.8]);
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.13, 0.22, 2.6, 7), M.dirt, spots.length);
    const leafG = mergeVertices(new THREE.IcosahedronGeometry(1, 3).deleteAttribute('normal').deleteAttribute('uv')), p = leafG.attributes.position; // lumpy crowns
    for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i), k = 1 + 0.16 * Math.sin(v.x * 7 + v.y * 5) * Math.cos(v.z * 6); p.setXYZ(i, v.x * k, v.y * k, v.z * k); } leafG.computeVertexNormals();
    const leaf = new THREE.InstancedMesh(leafG, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 }), spots.length * 3);
    const o = new THREE.Object3D(), c = new THREE.Color();
    spots.forEach(([x, z, s], i) => { this.shade.push([x, z, 4.6 * s, 4.6 * s]);
      o.rotation.set(0, rnd() * 6, 0); o.position.set(x, 1.3 * s, z); o.scale.setScalar(s); o.updateMatrix(); trunk.setMatrixAt(i, o.matrix);
      for (let k = 0; k < 3; k++) {
        o.position.set(x + (rnd() - 0.5) * 1.6 * s, (3.1 + k * 0.85) * s, z + (rnd() - 0.5) * 1.6 * s); o.scale.set(1.75 * s, 1.35 * s, 1.75 * s).multiplyScalar(1 - k * 0.15); o.updateMatrix();
        leaf.setMatrixAt(i * 3 + k, o.matrix); leaf.setColorAt(i * 3 + k, c.setHSL(0.24 + rnd() * 0.06, 0.38, 0.27 + rnd() * 0.08));
      }
      if (Math.abs(x) < 255 && z > -130 && z < 65) this.solid(x, z, 0.6, 0.6);
    });
    trunk.castShadow = leaf.castShadow = leaf.receiveShadow = true; this.add(trunk, leaf);
    const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.15, 8, 8), M.woodDark, 15), m = new THREE.Matrix4(); poles.castShadow = true;
    for (let i = 0; i < 15; i++) { const x = -266 + i * 38; poles.setMatrixAt(i, m.makeTranslation(x, 4, 9)); this.solid(x, 9, 0.4, 0.4); this.add(box(0.1, 0.12, 2, M.woodDark, x, 7.4, 9)); }
    this.add(poles);
    for (const z of [8.2, 9.8]) this.add(box(560, 0.025, 0.025, M.black, 0, 7.48, z));
    for (const s of STREETS) this.sign(156.8 + s.dx, -6.6, [s.name.toUpperCase()], '#1d5c3a', '#ffffff', 1.5, 0.4, 0, 2.5);
    for (const x of [-80, 60]) this.sign(x, 6.3, ['MAX', '50'], '#f4f4f0', '#15181b', 0.7, 0.9, -Math.PI / 2, 2);
  }

  private site() {
    STREETS.forEach(({ dx }, i) => {
      const h = makeHouse(['#dcd6c6', '#c4cdd1', '#d9c9a8'][i], ['#454b52', '#5a4238', '#3d4a3f'][i], 14, 10); h.position.set(197 + dx, 0, -23); this.add(h); this.solid(197 + dx, -23, 14.4, 10.4); this.shade.push([197 + dx, -23, 17.4, 13.4]);
      this.flat(185.5 + dx, -12.5, 4, 15, 0.035, M.concrete);
    });
    this.add(this.sitePile); this.customer.root.rotation.y = -0.9; this.add(this.customer.root);
    // painted gas line with flags, moved to suit the job
    const y = new THREE.MeshBasicMaterial({ color: '#f5d21f' });
    for (let i = 0; i < 13; i++) this.gas.add(box(0.9, 0.012, 0.09, y, -8 + i * 1.5, 0.05, 0.12));
    for (let i = 0; i < 5; i++) { const x = -7 + i * 3.4; if (Math.abs(x) < 0.5) continue; this.gas.add(box(0.015, 0.5, 0.015, M.galv, x, 0.25, 0.12), box(0.16, 0.11, 0.01, y, x + 0.08, 0.45, 0.12)); }
    this.add(this.gas);
    for (let i = 0; i < 9; i++) { const b = box(0.14, 0.03, 0.4 + rnd() * 0.5, M.wood, (rnd() - 0.5) * 1.1, 0.03 + i * 0.025, (rnd() - 0.5) * 0.9); b.rotation.y = rnd() * 3; this.scrap.add(b); }
    this.scrap.visible = false; this.add(this.scrap); this.setJob();
  }

  update(dt: number) {
    for (const l of this.links) if (l.state === 'gate' && l.open !== l.want) { l.open += Math.sign(l.want - l.open) * Math.min(Math.abs(l.want - l.open), dt * 1.6); l.leaf!.rotation.y = l.open * 1.5; this.linkSolid(l); }
    this.gateOpen += Math.sign(this.gateTarget - this.gateOpen) * Math.min(Math.abs(this.gateTarget - this.gateOpen), dt * 0.45);
    this.gate.position.x = GATE.x - this.gateOpen * GATE.half * 2;
    this.gateSolid.x1 = GATE.x + GATE.half - this.gateOpen * GATE.half * 2;
  }
}

/** The yard's steel posts and top rail. */
const PIPES = [pipeGeo(0.052, 2.8, 'x'), pipeGeo(0.026, 2.5, 'x')];
/** 4 ft gate. Hinge at z = 0, opens away to -z. */
export function gateFrame(L?: Look) {
  const g = new THREE.Group(), w = JOB.gateFt * FT - 0.16, wood = L?.main ?? M.wood, dark = L?.dark ?? M.woodDark;
  if (L?.chain) { // a pipe frame with mesh in it
    for (const y of [0.12, 1.55]) g.add(pipe(0.024, w, 'z', wood, 0, y, -w / 2)); for (const z of [-0.02, -w + 0.02]) g.add(pipe(0.024, 1.47, 'y', wood, 0, 0.84, z));
    const m = netPanel(w - 0.06, 1.4, L.net, 0, 0.84); m.position.z = -0.03; g.add(m, box(0.05, 0.14, 0.05, M.black, -0.045, 1.05, -w + 0.05)); return g;
  }
  if (L?.picket) { // same height and spacing as the fence beside it
    for (const y of [0.28, 0.93]) g.add(box(0.05, 0.09, w, dark, 0.03, y, -w / 2));
    const br = box(0.045, 0.08, Math.hypot(w, 0.6), dark, 0.035, 0.6, -w / 2); br.name = 'brace'; br.rotation.x = Math.atan2(0.6, w); g.add(br);
    for (let i = 0; i < 6; i++) g.add(box(0.022, 1.15, 0.09, wood, -0.012, 0.6, -0.05 - (w - 0.1) * i / 5));
    for (const y of [0.3, 0.92]) g.add(box(0.02, 0.06, 0.3, M.black, -0.03, y, -0.14)); g.add(box(0.05, 0.12, 0.05, M.black, -0.045, 0.85, -w + 0.05)); return g;
  }
  for (const y of [0.3, 1.0, 1.62]) g.add(box(0.05, 0.1, w, dark, 0.03, y, -w / 2));
  const br = box(0.045, 0.1, Math.hypot(w, 1.2), dark, 0.035, 0.96, -w / 2); br.name = 'brace'; br.rotation.x = Math.atan2(1.2, w); g.add(br);
  for (let i = 0; i < 8; i++) g.add(box(0.022, 1.78, w / 8 - 0.006, wood, -0.012, 0.97, -w * (i + 0.5) / 8));
  for (const y of [0.35, 1.58]) g.add(box(0.02, 0.06, 0.35, M.black, -0.03, y, -0.14));
  g.add(box(0.05, 0.14, 0.05, M.black, -0.045, 1.05, -w + 0.05));
  return g;
}
