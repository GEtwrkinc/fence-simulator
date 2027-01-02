import * as THREE from 'three';
import { BUCKET, DIRT, MACHINE, TOW } from './config';
import { isBig, Job } from './job';
import { box, M, makeBarrow, makeBuildTrailer, makeCompressor, makeDumpTrailer, makeSaw, makeMammoth, makePlug, makeStoneTrailer, makeTruck } from './models';
import { Box2, rigHome } from './world';

const V = THREE.Vector3, dirOf = (yaw: number) => new V(Math.sin(yaw), 0, Math.cos(yaw));
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const touching = (x: number, z: number, r: number, solids: Box2[]) => solids.some(b => { const dx = x - Math.max(b.x0, Math.min(x, b.x1)), dz = z - Math.max(b.z0, Math.min(z, b.z1)); return dx * dx + dz * dz < r * r; });
/** Rotated things become a row of small squares, close enough for bumping into. */
export const row = (p: THREE.Vector3, yaw: number, at: number[], h: number): Box2[] => at.map(o => { const q = dirOf(yaw).multiplyScalar(o).add(p); return { x0: q.x - h, x1: q.x + h, z0: q.z - h, z1: q.z + h }; });

/** The dump trailer, the Mammoth and the wheelbarrow: where they are and how they move. */
export class Rig {
  tr = { ...makeDumpTrailer(), pos: new V(), yaw: 0, hitched: false, tilt: 0, tipping: false };
  mm = { ...makeMammoth(), pos: new V(), yaw: 0, on: false, k: 1, from: new V(), v: 0 };
  wb = { ...makeBarrow(), pos: new V(), yaw: 0, on: false };
  bt = { ...makeBuildTrailer(), pos: new V(), yaw: 0, hitched: false };
  comp = makeCompressor(); saw = makeSaw(); day = 1; // day two tows the build trailer
  root = new THREE.Group(); jack = false;
  private plugs: THREE.Group[] = []; private scraps = new THREE.Group(); private spin = 0; private held = makePlug(true); private heldSmall = makePlug(false);

  constructor() {
    for (let i = 0; i < 4; i++) { const p = makePlug(i >= 2); p.rotation.set(Math.PI / 2, 0, i * 0.7); p.position.set(-0.55 + i * 0.5, 0.3, 3.9 - (i % 2) * 0.35); this.plugs.push(p); this.tr.deck.add(p); }
    for (let i = 0; i < 9; i++) { const b = box(0.14, 0.03, 0.6 + (i % 3) * 0.2, M.wood, -0.5 + (i % 4) * 0.28, 0.5 + i * 0.03, 2.7 + (i % 2) * 0.25); b.rotation.y = i * 1.3; this.scraps.add(b); } this.tr.deck.add(this.scraps);
    for (const h of [this.held, this.heldSmall]) { h.position.set(0, 0.75, 1.6); this.mm.root.add(h); }
    this.root.add(this.tr.root, this.bt.root, this.comp, this.saw, this.mm.root, this.wb.root); this.home();
  }
  home() { const H = rigHome; this.bt.pos.set(H.build[0], 0, H.build[1]); this.bt.yaw = 0; this.bt.hitched = false; this.tr.pos.set(H.trailer[0], 0, H.trailer[1]); this.tr.yaw = 0; this.tr.hitched = this.tr.tipping = false; this.tr.tilt = 0; this.mm.pos.set(H.machine[0], 0, H.machine[1]); this.mm.yaw = Math.PI; this.mm.on = this.wb.on = true; this.mm.k = 1; this.mm.v = 0; this.wb.pos.set(H.barrow[0], 0, H.barrow[1]); this.wb.yaw = Math.PI; }
  data() { const f = (o: { pos: THREE.Vector3; yaw: number }, b: boolean) => [o.pos.x, o.pos.z, o.yaw, +b]; return { bt: f(this.bt, this.bt.hitched), t: f(this.tr, this.tr.hitched), m: f(this.mm, this.mm.on), b: f(this.wb, this.wb.on) }; }
  restore(d: ReturnType<Rig['data']>) { const f = (o: { pos: THREE.Vector3; yaw: number }, a: number[]) => { o.pos.set(a[0], 0, a[1]); o.yaw = a[2]; return !!a[3]; }; if (d.bt) this.bt.hitched = f(this.bt, d.bt); this.tr.hitched = f(this.tr, d.t); this.mm.on = f(this.mm, d.m); this.wb.on = f(this.wb, d.b); }

  /** The trailer this day's work tows. */
  get cur() { return this.day === 2 ? this.bt : this.tr; }
  get coupler() { return dirOf(this.cur.yaw).multiplyScalar(TOW.tongue).add(this.cur.pos); }
  /** Where you stand to get at the toolboxes, and where the tools go when they come out. */
  beside(along: number, out: number) { const y = this.bt.yaw; return new V(-Math.cos(y), 0, Math.sin(y)).multiplyScalar(out).addScaledVector(dirOf(y), along).add(this.bt.pos); }
  get tail() { return dirOf(this.tr.yaw).multiplyScalar(-2.9).add(this.tr.pos); }
  get tool() { return dirOf(this.mm.yaw).multiplyScalar(MACHINE.tool).add(this.mm.pos); }
  behind(d: number) { return dirOf(this.tr.yaw).multiplyScalar(-d).add(this.tr.pos); }
  trailerSolids(): Box2[] { return [this.tr, this.bt].flatMap(t => row(t.pos, t.yaw, [-1.6, -0.5, 0.6, 1.6], 0.72)); }
  parkedSolids(): Box2[] { return [this.tr, this.bt].filter(t => !t.hitched).flatMap(t => row(t.pos, t.yaw, [-1.6, -0.5, 0.6, 1.6], 0.72)); }
  machineSolids(): Box2[] { return this.mm.on ? [] : row(this.mm.pos, this.mm.yaw, [-0.3, 0.4], 0.4); }

  // ---- towing ----
  hitchOf(p: THREE.Vector3, yaw: number) { return dirOf(yaw).multiplyScalar(-TOW.hitchBack).add(p); }
  canHitch(p: THREE.Vector3, yaw: number) { return !this.cur.hitched && this.hitchOf(p, yaw).distanceTo(this.coupler) < TOW.reach && Math.abs(wrap(yaw - this.cur.yaw)) < 0.7; }
  hitch(p: THREE.Vector3, yaw: number) { const c = this.cur; c.hitched = true; c.pos.copy(dirOf(c.yaw).multiplyScalar(-TOW.tongue).add(this.hitchOf(p, yaw))); }
  /** How far the trailer is folded against the truck, in radians. */
  bend(yaw: number) { return this.cur.hitched ? Math.abs(wrap(yaw - this.cur.yaw)) : 0; }
  /** Folded up in a corner: jockey the trailer back in line behind the truck, or as near to it as there is room for. If there is no room at all it comes off the ball. */
  straighten(p: THREE.Vector3, yaw: number, solids: Box2[]): 'straight' | 'unhooked' {
    const c = this.cur, h = this.hitchOf(p, yaw), side = Math.sign(wrap(c.yaw - yaw)) || 1;
    for (const a of [0, 0.25, -0.25, 0.5, -0.5, 0.75, -0.75]) { const y = yaw + a * side, q = dirOf(y).multiplyScalar(-TOW.tongue).add(h); if (![-1.6, 0, 1.6].some(o => { const k = dirOf(y).multiplyScalar(o).add(q); return touching(k.x, k.z, 0.98, solids); })) { c.pos.copy(q); c.yaw = y; this.jack = false; return 'straight'; } }
    c.hitched = false; this.jack = false; return 'unhooked';
  }
  /** Try to drag or push the trailer to where the truck wants to go. False means the truck cannot go there. */
  tow(p: THREE.Vector3, yaw: number, solids: Box2[]): boolean {
    const c = this.cur; this.jack = false; if (!c.hitched) return true;
    const t = dirOf(c.yaw), h = this.hitchOf(p, yaw), d = h.clone().sub(this.coupler);
    const ny = c.yaw + (d.x * t.z - d.z * t.x) / TOW.tongue, np = dirOf(ny).multiplyScalar(-TOW.tongue).add(h);
    const bend = Math.abs(wrap(yaw - ny));
    if (bend > TOW.jack && bend > Math.abs(wrap(yaw - c.yaw)) + 1e-5) { this.jack = true; return false; } // folding up: only pulling ahead gets you out
    const hits = (q: THREE.Vector3, y: number) => [-1.6, 0, 1.6].some(o => { const c = dirOf(y).multiplyScalar(o).add(q); return touching(c.x, c.z, 0.98, solids); });
    if (hits(np, ny) && !hits(c.pos, c.yaw)) return false;
    this.spin += d.dot(t) / 0.36; c.pos.copy(np); c.yaw = ny; return true;
  }

  // ---- machine ----
  driveMachine(dt: number, x: number, y: number, solids: Box2[], quick = 1) {
    const m = this.mm; m.v += (y * MACHINE.speed * quick * (y < 0 ? 0.7 : 1) - m.v) * Math.min(1, dt * 6); m.yaw -= x * MACHINE.turn * dt;
    const d = dirOf(m.yaw).multiplyScalar(m.v * dt), stuck = touching(m.pos.x, m.pos.z, 0.62, solids);
    if (stuck || !touching(m.pos.x + d.x, m.pos.z, 0.62, solids)) m.pos.x += d.x; if (stuck || !touching(m.pos.x, m.pos.z + d.z, 0.62, solids)) m.pos.z += d.z;
    m.pos.x = THREE.MathUtils.clamp(m.pos.x, -250, 250); m.pos.z = THREE.MathUtils.clamp(m.pos.z, -128, 60);
  }
  loadMachine() { const m = this.mm; m.from.copy(m.pos); m.on = true; m.k = 0; m.v = 0; }
  unloadMachine() { const m = this.mm, p = this.behind(4.6); m.from.copy(this.deckPose(0.35)); m.on = false; m.k = 0; m.pos.copy(p); m.yaw = this.tr.yaw; }
  private deckPose(o: number) { const p = dirOf(this.tr.yaw).multiplyScalar(o).add(this.tr.pos); p.y = 0.62; return p; }

  /** Ramps fold up for the road and drop when you are out working. */
  rampsUp = true;
  update(dt: number, j: Job, augerDepth: number, spinning: boolean) {
    const { tr, mm, wb, bt } = this; bt.root.position.copy(bt.pos); bt.root.rotation.y = bt.yaw; bt.wheels.forEach(w => (w.rotation.x = this.spin));
    if (j.comp) { const a = this.beside(0.9, 2.7), b = this.beside(-1.6, 3); this.comp.position.copy(a); this.saw.position.copy(b); this.comp.rotation.y = this.saw.rotation.y = bt.yaw; } else { this.comp.position.copy(dirOf(bt.yaw).multiplyScalar(0.9).add(bt.pos)).setY(0.62); this.saw.position.copy(dirOf(bt.yaw).multiplyScalar(-0.9).add(bt.pos)).setY(0.62); this.comp.rotation.y = bt.yaw; this.saw.rotation.y = bt.yaw + Math.PI / 2; this.saw.scale.setScalar(1); } this.saw.scale.y = j.comp ? 1 : 0.35;
    if (tr.tipping) tr.tilt = Math.min(0.85, tr.tilt + dt * 0.35); else tr.tilt = Math.max(0, tr.tilt - dt * 0.3);
    tr.root.position.copy(tr.pos); tr.root.rotation.y = tr.yaw; tr.deck.rotation.x = -tr.tilt; tr.wheels.forEach(w => (w.rotation.x = this.spin)); tr.ramps.visible = tr.tilt === 0; tr.ramps.rotation.x += ((this.rampsUp && mm.k >= 1 ? 1.5 : -0.34) - tr.ramps.rotation.x) * Math.min(1, dt * 5);
    const f = Math.min(1, j.trailerDirt / 10) * (tr.tipping ? Math.max(0, 1 - tr.tilt / 0.7) : 1); tr.dirt.visible = f > 0.01; tr.dirt.scale.set(0.9, 0.12 + 0.3 * f, 0.5 + 0.6 * f);
    this.plugs.forEach((p, i) => (p.visible = j.old[i]?.at === 'trailer')); this.scraps.visible = j.scraps === 'trailer';
    mm.k = Math.min(1, mm.k + dt * 0.9); const goal = mm.on ? this.deckPose(0.35) : mm.pos, k = mm.k * mm.k * (3 - 2 * mm.k);
    mm.root.position.lerpVectors(mm.from, goal, k); mm.root.position.y = (mm.on ? k : 1 - k) * 0.62 * (mm.k < 1 || mm.on ? 1 : 0); mm.root.rotation.y = mm.on ? tr.yaw : mm.yaw;
    const big = j.old.findIndex(o => o.at === 'machine'); this.held.visible = big >= 0 && isBig(big); this.heldSmall.visible = big >= 0 && !isBig(big); mm.auger.visible = big < 0 && !j.bucket; mm.mast.visible = !j.bucket; mm.bucket.visible = j.bucket; mm.fill.visible = j.scoop > 0.01; mm.fill.scale.set(0.46, 0.08 + 0.34 * j.scoop / BUCKET.holds, 0.3);
    { const up = mm.on || j.scoop > 0.3 ? 0.5 : 0.12; mm.bucket.position.y += (up - mm.bucket.position.y) * Math.min(1, dt * 4); }
    mm.auger.position.y = 1.42 - augerDepth * 0.0254 * 0.92; if (spinning) mm.auger.rotation.y -= dt * 14;
    if (wb.on) { wb.root.position.copy(this.deckPose(-1.55)); wb.root.rotation.y = tr.yaw + Math.PI / 2; } else { wb.root.position.copy(wb.pos); wb.root.rotation.y = wb.yaw; }
    const fill = j.wet ? j.wet / 5 : j.barrow / DIRT.barrow; wb.fill.visible = fill > 0.01; (wb.fill as THREE.Mesh).material = j.wet ? M.concrete : M.dirt; wb.fill.scale.set(0.26, 0.05 + 0.2 * fill * (j.wet ? 0.3 : 1), 0.42);
  }
}

const curve = (...p: [number, number][]) => new THREE.CatmullRomCurve3(p.map(([x, z]) => new V(x, 0, z)), false, 'centripetal');
// Out of the yard, next door to get loaded, around the pad, then down the road to the customer's driveway.
const routeTo = (dx: number) => curve([-122, -66], [-122, -54], [-122, -42], [-126, -28], [-130, -14], [-130.5, -5], [-138, -2.5], [-150, -2.5], [-165, -2.5], [-172.5, -5], [-175, -14], [-175.5, -30], [-179, -42], [-186, -50],
  [-190, -57], [-187, -63], [-181, -63], [-176.5, -56], [-175, -44], [-175, -28], [-175, -14], [-173, -4], [-165, 2.5], [-150, 2.5], ...(dx > -200 ? [[dx / 2, 2.5] as [number, number]] : []), [150 + dx, 2.5], [172 + dx, 2.5], [181 + dx, 0.5], [185.3 + dx, -6], [185.5 + dx, -14], [185.5 + dx, -20]);
/** The same run next door for sand and stone, then off the road to a spot beside a fence of your own. */
const routeOwn = (x: number, z: number) => { const e = x >= -150 ? 1 : -1, side = z > 0 ? 1 : -1, pre = routeTo(0).points.slice(0, 24).map(p => [p.x, p.z] as [number, number]);
  return curve(...pre, ...(Math.abs(x + 150) > 60 ? [[(x - 150) / 2, 2.5] as [number, number]] : []), [x - 16 * e, 2.5], [x - 5 * e, 2.5 + side * 3], [x, side * Math.max(9, Math.abs(z) * 0.5)], [x, z]); };
const PARK = 23;

/** Your second truck. Once the yard guy has the order it pulls in next door to get loaded, then parks in the customer's driveway until the posts are in. */
export class StoneCrew {
  root = new THREE.Group(); state: 'yard' | 'out' | 'load' | 'site' | 'back' | 'gone' = 'yard'; solids: Box2[] = []; blocked = false; pos = new V(); private tpos = new V(); private tyaw = 0;
  private truck = makeTruck('#8a2f22'); private tr = makeStoneTrailer(); private s = PARK; private v = 0; private route = routeTo(0); private len = 0; private stop = 0; private c = this.route; private yaw = 0; private t = 0; private loaded = false;
  constructor() { this.root.add(this.truck.root, this.tr.root); this.setLot(0); }
  /** Points the route at the street the job is on. */
  setLot(dx: number, at: 'yard' | 'site' | 'gone' = 'yard') { this.use(routeTo(dx)); this.reset(at); }
  /** Send the crew to a fence of your own instead of a customer's driveway. */
  setTarget(x: number, z: number) { const at = this.state; this.use(routeOwn(x, z)); if (at === 'yard' || at === 'site' || at === 'gone') this.reset(at); }
  private use(route: THREE.CatmullRomCurve3) {
    this.route = route; this.len = this.route.getLength(); let d = 1e9;
    for (let i = 0; i < 1200; i++) { const u = i / 2000, q = this.route.getPointAt(u), k = Math.hypot(q.x + 186, q.z + 50); if (k < d) { d = k; this.stop = u * this.len; } }
  }
  reset(at: 'yard' | 'site' | 'gone' = 'yard') { this.state = at; this.back = 0; this.c = this.route; this.s = at === 'site' ? this.len : PARK; this.v = this.t = 0; this.loaded = at !== 'yard'; this.root.visible = at !== 'gone'; this.fill(this.loaded ? 1 : 0); this.place(0); }
  /** Loaded since last night and already out on the road. */
  head() { this.reset('yard'); this.loaded = true; this.fill(1); this.state = 'out'; let d = 1e9; for (let s = this.stop; s < this.len && s < this.stop + 160; s += 0.5) { const q = this.at(s).p, k = Math.hypot(q.x + 150, q.z - 2.5); if (k < d) { d = k; this.s = s; } } this.place(0); }
  /** Parked in the way? He backs it up the drive a truck length at a time, then comes back to where he started. */
  private back = 0;
  move() { if (this.state !== 'site') return; this.back = (this.back + 6) % 18; this.s = this.len - this.back; this.place(0); }
  get mixer() { return dirOf(this.tyaw).multiplyScalar(-2.9).add(this.tpos); }
  spin(dt: number) { this.tr.drum.rotation.y += dt * 5; }
  fill(k: number) { this.tr.heaps.forEach(h => { h.visible = k > 0.02; h.scale.set(0.9 * (0.4 + 0.6 * k), 0.62 * k, 0.76 * (0.4 + 0.6 * k)); }); }
  private at(s: number) { const L = this.c.getLength(), u = THREE.MathUtils.clamp(s / L, 0, 1); return { p: this.c.getPointAt(u), t: this.c.getTangentAt(u) }; }
  private place(move: number) {
    const a = this.at(this.s), hitch = this.at(this.s - TOW.hitchBack).p, axle = this.at(this.s - TOW.hitchBack - TOW.tongue).p; // the trailer tracks the same line
    this.pos.copy(a.p); this.yaw = Math.atan2(a.t.x, a.t.z); this.truck.root.position.copy(a.p); this.truck.root.rotation.y = this.yaw;
    const d = hitch.clone().sub(axle); if (d.lengthSq() > 0.01) this.tyaw = Math.atan2(d.x, d.z); this.tpos.copy(hitch).addScaledVector(dirOf(this.tyaw), -TOW.tongue); this.tr.root.position.copy(this.tpos); this.tr.root.rotation.y = this.tyaw;
    [...this.truck.wheels, ...this.tr.wheels].forEach(w => (w.rotation.x += move / 0.42));
    this.solids = this.state === 'gone' ? [] : [...row(this.pos, this.yaw, [-2.2, -0.75, 0.75, 2.2], 0.9), ...row(this.tpos, this.tyaw, [-1.5, 0, 1.5], 0.8)];
  }
  update(dt: number, go: boolean, done: boolean, gateOpen: number, others: THREE.Vector3[]): 'loaded' | 'arrived' | 'leaving' | null {
    if (this.state === 'yard') { if (!go) return null; this.state = 'out'; }
    if (this.state === 'gone') return null;
    if (this.state === 'load') { this.t += dt; this.fill(Math.min(1, this.t / 6)); if (this.t < 7) return null; this.t = 0; this.loaded = true; this.state = 'out'; return 'loaded'; }
    if (this.state === 'site') { if (!done) return null; this.t += dt; if (this.t < 4) return null; this.t = 0; this.state = 'back'; return 'leaving'; }
    const home = this.c !== this.route, dir = this.state === 'back' && !home ? -1 : 1, end = home ? this.c.getLength() : this.loaded ? this.len : this.stop, left = dir < 0 ? this.s - (this.len - 44) : end - this.s;
    const f = dirOf(this.yaw).multiplyScalar(dir), lead = dir < 0 ? this.tpos : this.pos, atGate = !home && dir > 0 && this.pos.z < -12 && this.pos.z > -24 && this.pos.x > -140 && this.pos.x < 0 && gateOpen < 0.97;
    this.blocked = others.some(o => { const d = o.clone().sub(lead), a = d.dot(f); return a > 0 && a < 11 && Math.abs(d.x * f.z - d.z * f.x) < 2.5; });
    const slow = this.pos.z < -1 || (dir > 0 && !home && left < 50) ? 4 : 12.5;
    const top = this.blocked || atGate ? 0 : dir < 0 ? Math.min(3, Math.sqrt(3 * Math.max(0, left)) + 0.25) : Math.min(slow, Math.sqrt(5 * Math.max(0, left)) + 0.25);
    this.v += THREE.MathUtils.clamp(top - this.v, -9 * dt, 3.2 * dt); this.s += this.v * dt * dir; this.place(this.v * dt * dir);
    if (left < 0.3) {
      this.v = 0;
      if (home) { this.state = 'gone'; this.root.visible = false; this.solids = []; }
      else if (dir < 0) { const p = this.pos; this.c = curve([p.x - 9, p.z], [p.x, p.z], [p.x + 22, 2.5], [212, 2.5], [249, 2.5]); this.s = 9; }
      else if (!this.loaded) this.state = 'load';
      else { this.state = 'site'; return 'arrived'; }
    }
    return null;
  }
}
