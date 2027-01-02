import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Built, FT, KINDS, PICKET } from './config';
import { grounded } from './look';
import { box, lookOf, M, netPanel, textTex } from './models';
import { Box2, Frame, gateFrame, along, yawAt } from './world';

const V = THREE.Vector3;
/** Everything in the group that shares a material becomes one mesh, so a whole fence is a handful of draws. */
export function bake(root: THREE.Object3D): THREE.Group {
  const by = new Map<THREE.Material, { geo: THREE.BufferGeometry[]; cast: boolean }>(), out = new THREE.Group(); root.updateMatrixWorld(true);
  root.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; const mat = m.material as THREE.Material, g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, m.geometry.attributes[k].clone()); g.setIndex(m.geometry.index!.clone()); g.applyMatrix4(m.matrixWorld);
    const e = by.get(mat) ?? { geo: [], cast: false }; e.geo.push(g); e.cast ||= m.castShadow; by.set(mat, e); });
  for (const [mat, e] of by) { const m = new THREE.Mesh(mergeGeometries(e.geo)!, mat); m.castShadow = e.cast; m.receiveShadow = true; out.add(m); } return out;
}
const pipe6 = (r: number, len: number, flat: boolean, mat: THREE.Material, x: number, y: number, z: number) => { const g = new THREE.CylinderGeometry(r, r, len, 7); if (flat) g.rotateX(Math.PI / 2); const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.castShadow = true; return m; };
const SIGN = new THREE.MeshStandardMaterial({ roughness: 0.7 }); let signSays = '?';
/** What the signs on people's lawns say: your name, in your color. */
export function lawnSign(name: string, color: string) { if (signSays === name + color) return; signSays = name + color; SIGN.map?.dispose(); SIGN.map = textTex(name ? ['FENCE BY', name.toUpperCase()] : ['NEW FENCE', 'ASK US WHO'], color, '#ffffff', 512, 300); SIGN.needsUpdate = true; }

/** A fence that is done, or just its posts, drawn cheap because the town fills up with them. */
export interface Standing { g: THREE.Group; solids: Box2[]; hinge: THREE.Group; yaw: number; gate: Box2[]; open: boolean; at: THREE.Vector3; mid: THREE.Vector3 }
export function standing(f: Built): Standing {
  const raw = new THREE.Group(), solids: Box2[] = [], F: Frame = { pts: f.pins.map(([x, z]) => new V(x, 0, z)), runs: f.runs }, total = f.runs.reduce((a, b) => a + b, 0), post: number[] = [0], ends = [0, 4]; let c = 0;
  f.runs.forEach((r, k) => { const gate = k ? 0 : 4, n = Math.ceil((r - gate) / 8); for (let i = k ? 1 : 0; i <= n; i++) post.push(c + gate + i * (r - gate) / n); ends.push(c += r); });
  const kind = f.kind ?? 'board', L = lookOf(kind, f.grade ?? 'std'), wood = f.town ? M.grey : L.main, dark = f.town ? M.grey : L.dark, slab = f.town ? M.greySlab : f.grade === 'cedar' ? M.cedarSlab : M.slab;
  const at = post.map(ft => along(Math.min(ft, total), 0, F)), solid = (p: THREE.Vector3, r: number) => solids.push({ x0: p.x - r, x1: p.x + r, z0: p.z - r, z1: p.z + r }), lean = new Map(f.lean), n = KINDS[kind].boards;
  at.forEach((p, i) => { const g = new THREE.Group(), end = ends.some(e => Math.abs(e - post[i]) < 0.01); g.position.copy(p); g.rotation.y = yawAt(Math.min(post[i], total), F); g.rotation.x = (lean.get(i) ?? 0) * 0.09;
    if (L.chain) g.add(pipe6(end ? 0.04 : 0.032, end ? 1.66 : 1.5, false, wood, 0, end ? 0.83 : 0.75, 0)); else { const h = kind === 'picket' ? 1.35 : 1.95; g.add(box(0.1, h, 0.1, wood, 0, h / 2, 0)); if (!f.town) g.add(box(0.13, 0.03, 0.13, dark, 0, h + 0.01, 0)); } if (f.posts) g.add(pipe6(0.18, 0.07, false, M.concrete, 0, 0.04, 0)); raw.add(g); solid(p, 0.1); });
  if (!f.posts) for (let i = 1; i < at.length - 1; i++) {
    const a = at[i], b = at[i + 1], len = a.distanceTo(b), bay = new THREE.Group(), w = post[i + 1] - post[i], k0 = (i - 1) * n; bay.position.copy(a); bay.rotation.y = Math.atan2(-(b.x - a.x), -(b.z - a.z)); raw.add(bay);
    if (L.chain) bay.add(netPanel(len, 1.46, L.net, 0.042, 0.8), pipe6(0.024, len, true, wood, 0, 1.53, -len / 2));
    else if (kind === 'picket') { bay.add(...[0.3, 0.95].map(y => box(0.045, 0.09, len, dark, 0.07, y, -len / 2))); for (let k = 0; k < n; k++) { const p = box(0.02, 1.15, PICKET.wide * FT / 12, wood, 0.105, 0.62, -len * (k + 1) / (n + 1)); if (f.bent?.includes(k0 + k)) p.rotation.x = k % 2 ? 0.075 : -0.075; bay.add(p); } }
    else { bay.add(...[0.3, 0.98, 1.66].map(y => box(0.045, 0.09, len, dark, 0.07, y, -len / 2)));
      const low = (f.dips ?? []).filter(d => d >= post[i] && d < post[i + 1]); bay.add(box(f.town ? 0.04 : 0.02, low.length ? 1.73 : 1.8, len - 0.02, slab, f.town ? 0.115 : 0.105, low.length ? 0.945 : 0.98, -len / 2));
      if (!f.town) for (let k = 0; k < n / 2; k++) { const t = (k + 0.75) / (n / 2), dip = low.some(d => Math.abs(d - post[i] - t * w) < 0.7); bay.add(box(0.02, dip ? 1.73 : 1.8, 0.145, wood, 0.128, dip ? 0.945 : 0.98, -len * t)); } }
    for (let k = 0, m = Math.ceil(len / 0.3); k <= m; k++) solid(a.clone().lerp(b, k / m), 0.16);
    const s = grounded(0.9, len + 0.3); s.position.lerpVectors(a, b, 0.5).setY(0.056); s.rotation.y = Math.atan2(b.x - a.x, b.z - a.z); raw.add(s);
  }
  if (f.sign) { // they let you leave a sign on the lawn
    const g = new THREE.Group(); g.position.copy(along(0, -0.9, F)); g.rotation.y = yawAt(1, F);
    for (const s of [0, Math.PI]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.47), SIGN); p.rotation.y = s; p.position.set(0, 0.62, s ? -0.011 : 0.011); g.add(p); } g.add(box(0.8, 0.47, 0.018, M.galv, 0, 0.62, 0), box(0.02, 0.5, 0.02, M.galv, -0.3, 0.2, 0), box(0.02, 0.5, 0.02, M.galv, 0.3, 0.2, 0)); raw.add(g); }
  const g = bake(raw), hinge = new THREE.Group(), yaw = yawAt(1, F), open = !f.done, gs: Box2[] = [];
  if (!f.posts) { const gate = gateFrame({ ...L, main: wood, dark }); gate.position.set(0.1, 0.02, -0.08); gate.updateMatrix(); const q = new THREE.Group(); q.add(gate); hinge.add(bake(q)); hinge.position.copy(at[0]); hinge.rotation.y = yaw + (open ? 1.2 : 0); g.add(hinge); // your own and the old ones are left standing open
    for (let k = 1; k < 4; k++) { const p = at[0].clone().lerp(at[1], k / 4); gs.push({ x0: p.x - 0.16, x1: p.x + 0.16, z0: p.z - 0.16, z1: p.z + 0.16 }); } }
  return { g, solids, hinge, yaw, gate: gs, open, at: f.posts ? new V(0, 0, 1e5) : at[0].clone().lerp(at[1], 0.5), mid: at[at.length >> 1] };
}
