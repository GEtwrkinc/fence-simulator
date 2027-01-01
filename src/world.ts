import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FT, JOB, Mat } from './config';
import { box, M, makeHouse, makePerson, noiseTex, rnd, textTex } from './models';

export interface Box2 { x0: number; x1: number; z0: number; z1: number; truckOnly?: boolean }
export const YARD = { x0: -160, x1: -100, z0: -75, z1: -10 };
export const GATE = { x: -130, z: -10, half: 4.2 };
export const BUTTON = new THREE.Vector3(-124.6, 0, -12);
export const BOARD = new THREE.Vector3(-150.2, 0, -50);
export const PILES: Record<Mat, THREE.Vector3> = {
  posts: new THREE.Vector3(-105, 0, -28), rails: new THREE.Vector3(-105, 0, -35), boards: new THREE.Vector3(-105, 0, -42),
  bags: new THREE.Vector3(-105, 0, -49), gate: new THREE.Vector3(-105, 0, -56),
};
export const LINE = { x: 177, z: -14 }; // front stake; the fence runs straight back from here
export const alongZ = (ft: number) => LINE.z - ft * FT;
export const SITE = new THREE.Vector3(LINE.x, 0, -24);
export const CUSTOMER = new THREE.Vector3(181, 0, -11.5);
export const SCRAP = new THREE.Vector3(179.5, 0, -25);
export const DROP = new THREE.Vector3(171.5, 0, -9.8); // where material lands on site
export const inYard = (x: number, z: number) => x > YARD.x0 && x < YARD.x1 && z > YARD.z0 && z < YARD.z1;

export class World {
  scene = new THREE.Scene();
  solids: Box2[] = [];
  sun = new THREE.DirectionalLight('#fff0d6', 3.4);
  customer = makePerson('#7d9bb5', null);
  scrap = new THREE.Group();
  bags: THREE.Object3D[] = []; sitePile = new THREE.Group(); groundSolid: Box2 = { x0: DROP.x - 1, x1: DROP.x + 1, z0: DROP.z - 1.7, z1: DROP.z + 1.3 };
  gateOpen = 0; gateTarget = 0;
  gateSolid: Box2 = { x0: GATE.x - GATE.half, x1: GATE.x + GATE.half, z0: GATE.z - 0.3, z1: GATE.z + 0.3 };
  private gate = new THREE.Group();

  constructor() {
    this.light(); this.ground(); this.yard(); this.street(); this.site();
  }
  private add(...o: THREE.Object3D[]) { this.scene.add(...o); }
  private solid(x: number, z: number, w: number, d: number) { this.solids.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 }); }

  private light() {
    const sky = new Sky(); sky.scale.setScalar(4000);
    const u = sky.material.uniforms; u.turbidity.value = 5; u.rayleigh.value = 1.4; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.8;
    const dir = new THREE.Vector3(0.55, 0.6, 0.58).normalize(); u.sunPosition.value.copy(dir);
    this.add(sky, new THREE.HemisphereLight('#cfe4ff', '#6d7a4c', 1.25));
    const s = this.sun; s.castShadow = true; s.shadow.mapSize.set(2048, 2048); s.shadow.bias = -0.0004; s.shadow.normalBias = 0.04;
    Object.assign(s.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 160 });
    s.userData.dir = dir; this.add(s, s.target);
    this.scene.fog = new THREE.Fog('#c5d6e2', 120, 420);
  }
  followSun(p: THREE.Vector3) { this.sun.target.position.copy(p); this.sun.position.copy(p).addScaledVector(this.sun.userData.dir, 80); }

  private flat(x: number, z: number, w: number, d: number, y: number, mat: THREE.Material) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), mat); m.position.set(x, y, z); m.receiveShadow = true; this.add(m); return m;
  }
  private ground() {
    const grass = new THREE.MeshStandardMaterial({ map: noiseTex('#5f8040', ['#4c6c31', '#7c9a50', '#8aa35a', '#3f5d2a'], 5000, 3, [170, 170]), roughness: 1 });
    this.flat(0, 0, 900, 900, 0, grass);
    const tar = (r: [number, number]) => new THREE.MeshStandardMaterial({ map: noiseTex('#4a4b4d', ['#3a3b3d', '#5f6062', '#6a6a6a'], 5000, 2, r), roughness: 0.95 });
    this.flat(0, 0, 560, 10, 0.03, tar([90, 2])); this.flat(162, -42.5, 8, 75, 0.028, tar([2, 12]));
    const gravel = (r: [number, number]) => new THREE.MeshStandardMaterial({ map: noiseTex('#9a938a', ['#7d776e', '#b8b1a5', '#6b665e', '#c9c3b8'], 7000, 4, r), roughness: 1 });
    this.flat(-130, -42.5, 59, 64, 0.02, gravel([12, 13])); this.flat(-130, -7.5, 9, 6, 0.025, gravel([2, 1]));
    const line = new THREE.MeshStandardMaterial({ color: '#e8c33f', roughness: 0.8 }), n = 70;
    const dash = new THREE.InstancedMesh(new THREE.BoxGeometry(3, 0.01, 0.14), line, n), m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) dash.setMatrixAt(i, m.makeTranslation(-276 + i * 8, 0.04, 0)); this.add(dash);
    for (const z of [5.15, -5.15]) for (const [a, b] of z > 0 ? [[-280, 280]] : [[-280, -134.5], [-125.5, 158], [166, 280]]) this.add(box(b - a, 0.14, 0.3, M.concrete, (a + b) / 2, 0.07, z));
    this.flat(0, 7.2, 560, 1.6, 0.05, M.concrete);
  }

  private chain(x0: number, z0: number, x1: number, z1: number) {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.round(len / 3), h = 1.9;
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!;
    g.strokeStyle = '#a9b1b5'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, 32); g.lineTo(32, 0); g.lineTo(64, 32); g.lineTo(32, 64); g.closePath(); g.stroke();
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(len * 5, h * 5); t.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(len, h), new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.25, side: THREE.DoubleSide, metalness: 0.5, roughness: 0.5 }));
    mesh.position.set((x0 + x1) / 2, h / 2, (z0 + z1) / 2); mesh.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
    const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.035, h + 0.1, 8), M.galv, n + 1), m = new THREE.Matrix4();
    for (let i = 0; i <= n; i++) posts.setMatrixAt(i, m.makeTranslation(x0 + (x1 - x0) * i / n, h / 2, z0 + (z1 - z0) * i / n));
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, len, 8).rotateZ(Math.PI / 2), M.galv); rail.position.copy(mesh.position); rail.position.y = h; rail.rotation.y = mesh.rotation.y;
    posts.castShadow = rail.castShadow = true; this.add(mesh, posts, rail);
    this.solid((x0 + x1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0) + 0.3, Math.abs(z1 - z0) + 0.3);
  }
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
    can.position.set(-152, 0, -50); this.add(can); this.solid(-152, -50, 2.6, 12.2);
    const jb = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.3), new THREE.MeshStandardMaterial({ map: textTex(['JOB BOARD', 'Today: 1 job', '6 ft wood + gate'], '#f3ecd9', '#22303a', 512, 300), roughness: 0.8 }));
    jb.position.set(-150.68, 1.6, -50); jb.rotation.y = Math.PI / 2; this.add(jb, box(0.06, 1.42, 2.32, M.wood, -150.73, 1.6, -50));
    // material piles
    const P = PILES, stack = (c: THREE.Vector3, nx: number, ny: number, w2: number, h2: number, len: number, mat: THREE.Material) => {
      const im = new THREE.InstancedMesh(new THREE.BoxGeometry(len, h2 * 0.94, w2 * 0.94), mat, nx * ny);
      for (let i = 0; i < nx * ny; i++) im.setMatrixAt(i, m.makeTranslation(c.x + (rnd() - 0.5) * 0.06, 0.2 + h2 * (((i / nx) | 0) + 0.5), c.z + (i % nx - (nx - 1) / 2) * w2));
      im.castShadow = im.receiveShadow = true; this.add(im);
      for (const x of [-len / 3, len / 3]) this.add(box(0.12, 0.2, nx * w2, M.woodDark, c.x + x, 0.1, c.z));
      this.solid(c.x, c.z, len, nx * w2);
    };
    stack(P.posts, 14, 7, 0.11, 0.11, 2.8, M.wood); stack(P.rails, 16, 9, 0.1, 0.05, 2.5, M.woodDark); stack(P.boards, 11, 26, 0.15, 0.028, 1.9, M.wood);
    const bags = new THREE.Group();
    for (let y = 0; y < 5; y++) for (let i = 0; i < 6; i++) bags.add(box(0.62, 0.15, 0.42, M.bag, (i % 2 - 0.5) * 0.66, 0.24 + y * 0.145, ((i >> 1) - 1) * 0.45, 0.06));
    this.bags = [...bags.children]; bags.position.copy(P.bags); this.add(bags, box(1.5, 0.16, 1.5, M.woodDark, P.bags.x, 0.08, P.bags.z)); this.solid(P.bags.x, P.bags.z, 1.5, 1.5);
    for (let i = 0; i < 3; i++) { const g = gateFrame(); g.position.set(P.gate.x + 0.2 * i, 0.02, P.gate.z + 0.6); g.rotation.set(0, Math.PI / 2, 0.14); this.add(g); } this.solid(P.gate.x + 0.2, P.gate.z, 0.9, 1.4);
    const names: Record<Mat, string> = { posts: 'POSTS', rails: 'RAILS', boards: 'BOARDS', bags: 'CONCRETE', gate: 'GATE KITS' };
    for (const k of Object.keys(P) as Mat[]) this.sign(P[k].x + 2.6, P[k].z, [names[k]], '#ef6c1a', '#ffffff', 1.5, 0.45, -Math.PI / 2, 1.9);
    for (const [x, z] of [[-158, -25], [-158, -30], [-157, -68]]) this.add(box(1.2, 0.9, 1.2, M.woodDark, x, 0.45, z, 0.03));
  }

  private street() {
    const walls = ['#c9b79c', '#a3b1b5', '#b58a70', '#d8d2c2', '#8d9c86', '#9a8f9c'], roofs = ['#4b4745', '#5d4a40', '#3d454d'];
    const houses: [number, number, number][] = [];
    for (let i = 0; i < 11; i++) houses.push([-150 + i * 34, 24, Math.PI]);
    for (let i = 0; i < 6; i++) houses.push([-72 + i * 36, -24, 0]);
    houses.push([236, -24, 0], [147, -52, Math.PI / 2], [147, -24, Math.PI / 2]);
    houses.forEach(([x, z, r], i) => {
      if (x === 108 && z < 0) x = 112;
      const h = makeHouse(walls[i % 6], roofs[i % 3]); h.position.set(x, 0, z); h.rotation.y = r; this.add(h); const t = Math.abs(Math.sin(r)) > 0.5; this.solid(x, z, t ? 9.4 : 12.4, t ? 12.4 : 9.4);
      if (!t) this.flat(x + 8.6 * (z < 0 ? 1 : -1), z < 0 ? -12.5 : 15.5, 3.4, 15, 0.035, M.concrete);
    });
    // trees
    const spots: [number, number, number][] = [];
    for (let i = 0; i < 1500 && spots.length < 210; i++) {
      const x = -290 + rnd() * 580, z = -150 + rnd() * 250;
      const clear = Math.abs(z) < 11 || (x > -166 && x < -94 && z > -81 && z < 0) || (x > 153 && x < 222 && z > -90 && z < 0) || houses.some(h => Math.hypot(h[0] - x, h[1] - z) < 11) || (Math.abs(z) < 34 && rnd() < 0.72);
      if (!clear) spots.push([x, z, 0.8 + rnd() * 0.7]);
    }
    spots.push([205, -42, 1.2], [194, -46, 1], [211, -12, 0.8]);
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.13, 0.22, 2.6, 7), M.dirt, spots.length);
    const leafG = mergeVertices(new THREE.IcosahedronGeometry(1, 3).deleteAttribute('normal').deleteAttribute('uv')), p = leafG.attributes.position; // lumpy crowns
    for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i), k = 1 + 0.16 * Math.sin(v.x * 7 + v.y * 5) * Math.cos(v.z * 6); p.setXYZ(i, v.x * k, v.y * k, v.z * k); } leafG.computeVertexNormals();
    const leaf = new THREE.InstancedMesh(leafG, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 }), spots.length * 3);
    const o = new THREE.Object3D(), c = new THREE.Color();
    spots.forEach(([x, z, s], i) => {
      o.rotation.set(0, rnd() * 6, 0); o.position.set(x, 1.3 * s, z); o.scale.setScalar(s); o.updateMatrix(); trunk.setMatrixAt(i, o.matrix);
      for (let k = 0; k < 3; k++) {
        o.position.set(x + (rnd() - 0.5) * 1.6 * s, (3.1 + k * 0.85) * s, z + (rnd() - 0.5) * 1.6 * s); o.scale.set(1.75 * s, 1.35 * s, 1.75 * s).multiplyScalar(1 - k * 0.15); o.updateMatrix();
        leaf.setMatrixAt(i * 3 + k, o.matrix); leaf.setColorAt(i * 3 + k, c.setHSL(0.24 + rnd() * 0.06, 0.38, 0.27 + rnd() * 0.08));
      }
      if (Math.abs(x) < 255 && z > -95 && z < 65) this.solid(x, z, 0.6, 0.6);
    });
    trunk.castShadow = leaf.castShadow = leaf.receiveShadow = true; this.add(trunk, leaf);
    const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.15, 8, 8), M.woodDark, 15), m = new THREE.Matrix4(); poles.castShadow = true;
    for (let i = 0; i < 15; i++) { const x = -266 + i * 38; poles.setMatrixAt(i, m.makeTranslation(x, 4, 9)); this.solid(x, 9, 0.4, 0.4); this.add(box(0.1, 0.12, 2, M.woodDark, x, 7.4, 9)); }
    this.add(poles);
    for (const z of [8.2, 9.8]) this.add(box(560, 0.025, 0.025, M.black, 0, 7.48, z));
    this.sign(156.8, -6.6, ['CANAL ST'], '#1d5c3a', '#ffffff', 1.5, 0.4, 0, 2.5);
    for (const x of [-80, 60]) this.sign(x, 6.3, ['MAX', '50'], '#f4f4f0', '#15181b', 0.7, 0.9, -Math.PI / 2, 2);
  }

  private site() {
    const h = makeHouse('#dcd6c6', '#454b52', 14, 10); h.position.set(197, 0, -23); this.add(h); this.solid(197, -23, 14.4, 10.4);
    this.flat(185.5, -12.5, 4, 15, 0.035, M.concrete);
    this.sign(182.5, -7.4, ['HARPER'], '#f3ecd9', '#22303a', 0.9, 0.35, 0, 1.1);
    this.sitePile.position.set(DROP.x, 0.06, DROP.z); this.add(this.sitePile);
    this.customer.root.position.copy(CUSTOMER); this.customer.root.rotation.y = -0.9; this.add(this.customer.root);
    // painted gas line with flags
    const ft = JOB.gateFt + (JOB.gasLinePost - 1) * 7.5, z = alongZ(ft), y = new THREE.MeshBasicMaterial({ color: '#f5d21f' });
    for (let i = 0; i < 13; i++) this.flat(169 + i * 1.5, z + 0.12, 0.9, 0.09, 0.045, y);
    for (let i = 0; i < 5; i++) { const x = 170 + i * 3.4; if (Math.abs(x - LINE.x) < 0.5) continue; this.add(box(0.015, 0.5, 0.015, M.galv, x, 0.25, z + 0.12), box(0.16, 0.11, 0.01, y, x + 0.08, 0.45, z + 0.12)); }
    for (let i = 0; i < 9; i++) { const b = box(0.14, 0.03, 0.4 + rnd() * 0.5, M.wood, (rnd() - 0.5) * 1.1, 0.03 + i * 0.025, (rnd() - 0.5) * 0.9); b.rotation.y = rnd() * 3; this.scrap.add(b); }
    this.scrap.position.copy(SCRAP); this.scrap.visible = false; this.add(this.scrap);
  }

  update(dt: number) {
    this.gateOpen += Math.sign(this.gateTarget - this.gateOpen) * Math.min(Math.abs(this.gateTarget - this.gateOpen), dt * 0.45);
    this.gate.position.x = GATE.x - this.gateOpen * GATE.half * 2;
    this.gateSolid.x1 = GATE.x + GATE.half - this.gateOpen * GATE.half * 2;
  }
}

/** 4 ft gate. Hinge at z = 0, opens away to -z. */
export function gateFrame() {
  const g = new THREE.Group(), w = JOB.gateFt * FT - 0.16;
  for (const y of [0.3, 1.0, 1.62]) g.add(box(0.05, 0.1, w, M.woodDark, 0.03, y, -w / 2));
  const br = box(0.045, 0.1, Math.hypot(w, 1.2), M.woodDark, 0.035, 0.96, -w / 2); br.rotation.x = Math.atan2(1.2, w); g.add(br);
  for (let i = 0; i < 8; i++) g.add(box(0.022, 1.78, w / 8 - 0.006, M.wood, -0.012, 0.97, -w * (i + 0.5) / 8));
  for (const y of [0.35, 1.58]) g.add(box(0.02, 0.06, 0.35, M.black, -0.03, y, -0.14));
  g.add(box(0.05, 0.14, 0.05, M.black, -0.045, 1.05, -w + 0.05));
  return g;
}
