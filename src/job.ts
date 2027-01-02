// Job rules and scoring. No graphics in here, so it can move to a server later as is.
import { BUCKET, CHAIN, TRIM, PICKET, Nails, WX, WORK, HELPER, DELIVERY, DIG, DIRT, HOURS, JOB, MATS, MAT_KEYS, Mat, P4P, PER, SLEDGE_HITS, yardStock, JobSpec } from './config';

export type Bed = Record<Mat, number>;
export interface Hole { depth: number; set: boolean; lean: number; dirt: number }
/** An old post and its concrete plug, on its way from the ground to the crate. */
export interface Old { pulled: number; at: 'ground' | 'machine' | 'trailer' | 'crate'; hits: number }
export interface Order { to: 'yard' | 'site'; mats: Bed; wait: number }
/** A pool fence has more to get right: height off the ground at the high spot, latch height, quarter turns on the gate spring. `low` is inches lower than it had to be. */
export interface Pool { gap: number | null; low: number; latch: number | null; turns: number; passed: boolean; fails: number }
export interface Job {
  pool?: Pool;
  bucket: boolean; // the Mammoth has the bucket on, not the auger
  scoop: number; // dirt in the bucket, in holes
  phase: 'offer' | 'active' | 'done';
  planFt: number;
  remeasured: boolean;
  laidOut: boolean;
  bed: Bed;
  holes: Hole[];
  topRail: number; // chain link: lengths of top rail up, in order from the gate
  mesh: number[]; // chain link: how tight each roll got stretched, in order from the gate
  sections: number[]; // 0..1 built
  tops: number[] | null; // board on board: null until the tops are cut, then where each dip is, in feet
  spacer?: number; // picket: the block between pickets, in inches
  bent?: number[]; // picket: the ones that went on crooked, counted from the gate
  nails?: Nails; // cedar: what it is nailed with
  scuffs?: number[]; // black chain link: where the coating got scratched, in feet
  brace?: 'up' | 'down'; // wood gate: up runs from the bottom of the hinge side to the top of the latch side
  gateGap: number | null; // inches
  hours: number;
  yells: number;
  extraTrip: boolean;
  gasHit: boolean;
  badLayouts: number;
  ground: Bed; // dropped at the site
  jobId: string; spec: JobSpec;
  stakes: ([number, number] | null)[]; // where each end stake was driven, in world metres
  stakeErr: number[]; // how far each one is off its pin, metres
  marks: (number | null)[]; // inches off for each sprayed post mark, null until it is sprayed
  carHits: number;
  crew: Mate[]; // employees who showed up today
  tasks: Record<string, Chore | undefined>; // what each of them has been told to do
  crewWet: Record<string, number>; // mixed concrete an employee is carrying, in posts
  dayStart: number; // hours on the job when today began
  wx: number; // hours lost to the weather; nobody holds those against you
  day: number; // 1 is dig day, 2 is build day
  comp: boolean; // compressor and saw are set up
  measured: boolean;
  cut: number; // bays of rails cut
  badCuts: number;
  old: Old[];
  barrow: number; // dirt in the wheelbarrow
  wet: number; // mixed concrete in the wheelbarrow, in posts
  stone: number; // sand and stone left on the stone trailer, in posts
  stoneBought: number; // yards
  stoneRuns: number; // times the crew had to go back for more
  trailerDirt: number;
  tipped: boolean;
  scraps: 'none' | 'lawn' | 'trailer' | 'crate';
  tear: number[]; // the old fence, in four stretches, 0 standing to 1 down
  oldWood: 'none' | 'lawn' | 'trailer' | 'crate';
  walked: boolean; // customer has seen it
  rigOut: boolean; // trailer has left the yard
  leftBehind: string[];
  stock: Bed; // left in the yard
  yardPaid: Bed; // what has been paid for out of the yard's piles so far
  order: Order | null;
  orders: number;
  rockHit: number[]; // holes where the rock has been found
  co: boolean; // the customer has been asked for a change order
}

export const emptyBed = (): Bed => ({ posts: 0, rails: 0, boards: 0, bags: 0, gate: 0 });
export const newJob = (): Job => ({
  phase: 'offer', planFt: JOB.saidFt, remeasured: false, laidOut: false, bed: emptyBed(), holes: [], topRail: 0, mesh: [], sections: [], tops: null,
  gateGap: null, hours: 0, yells: 0, extraTrip: false, gasHit: false, badLayouts: 0,
  carHits: 0, stakes: JOB.pins.map(() => null), stakeErr: [], marks: [], jobId: JOB.id, spec: { ...JOB, oldPosts: [...JOB.oldPosts] }, crew: [], tasks: {}, crewWet: {}, dayStart: 0, wx: 0, day: 1, comp: false, measured: false, cut: 0, badCuts: 0,
  old: JOB.oldPosts.map(() => ({ pulled: 0, at: 'ground' as const, hits: 0 })), barrow: 0, wet: 0, stone: 0, stoneBought: 0, stoneRuns: 0, trailerDirt: 0, tipped: false, scraps: 'none', tear: JOB.oldPosts.length ? [0, 0, 0, 0] : [], oldWood: 'none', walked: false, rigOut: false, leftBehind: [],
  ground: emptyBed(), stock: yardStock(), yardPaid: emptyBed(), order: null, orders: 0, rockHit: [], co: false, bucket: false, scoop: 0, ...(JOB.pool ? { pool: { gap: null, low: 0, latch: null, turns: 0, passed: false, fails: 0 } } : {}),
});

/** The straight runs a fence of this length is made of. Only the taped length has corners; a guess is one straight line. */
const runsFor = (ft: number) => ft === JOB.actualFt && JOB.runs.length > 1 ? JOB.runs : [ft];
export const sectionsFor = (ft: number) => runsFor(ft).reduce((n, r, k) => n + Math.ceil((r - (k ? 0 : JOB.gateFt)) / PER.maxSpacingFt), 0);
export function takeoff(ft: number): Bed {
  const s = sectionsFor(ft), posts = s + 2; // one extra post for the far side of the gate
  return { posts, rails: isChain() ? railsAlong(ft).length : s * PER.rails, boards: s * PER.boards, bags: posts * PER.bagsPerPost, gate: 1 };
}
/** Post positions in feet from the front stake. The gate sits between the first two. */
export function postsAt(ft: number): number[] {
  const out = [0]; let start = 0; // every corner gets a post, and each run is split evenly between its corners
  runsFor(ft).forEach((r, k) => { const g = k ? 0 : JOB.gateFt, s = Math.ceil((r - g) / PER.maxSpacingFt), w = (r - g) / s; for (let i = k ? 1 : 0; i <= s; i++) out.push(start + g + i * w); start += r; });
  return out;
}

export function accept(j: Job, remeasure: boolean) {
  j.phase = 'active';
  if (remeasure) { j.remeasured = true; j.planFt = JOB.actualFt; j.hours += HOURS.remeasure; }
}

export function layout(j: Job, sections: number): boolean {
  if (sections !== sectionsFor(JOB.actualFt)) { j.badLayouts++; j.hours += HOURS.relayout; return false; }
  j.planFt = JOB.actualFt;
  j.laidOut = true;
  j.hours += HOURS.layout;
  j.holes = postsAt(JOB.actualFt).map(() => ({ depth: 0, set: false, lean: 0, dirt: 0 }));
  j.sections = Array(sections).fill(0);
  j.marks = j.holes.map((_, i) => i === 0 || i === j.holes.length - 1 ? 0 : null); // the end posts go at the stakes
  return true;
}

/** What the job still needs from the truck. */
export function remaining(j: Job): Bed {
  const need = takeoff(j.planFt);
  if (!j.laidOut) return need;
  const posts = j.holes.filter(h => !h.set).length;
  const secs = j.sections.filter(s => s === 0).length;
  return { posts, bags: Math.max(0, posts - j.wet - crewWet(j)) * PER.bagsPerPost, rails: isChain() ? railsAlong(JOB.actualFt).length - j.topRail : secs * PER.rails, boards: (isChain() ? j.sections.length - meshed(j) : secs) * PER.boards, gate: j.gateGap === null ? 1 : 0 };
}
/** Hours for work the weather slows down. */
function work(j: Job, h: number) { j.hours += h * WX.hours; j.wx += h * (WX.hours - 1); }
export const have = (j: Job, m: Mat) => j.bed[m] + j.ground[m];
/** What is still missing. Pass true to count a delivery already on its way to the site. */
export function shortList(j: Job, counting = false): { mat: Mat; n: number }[] {
  const r = remaining(j), got = (m: Mat) => have(j, m) + (counting && j.order?.to === 'site' ? j.order.mats[m] : 0);
  return MAT_KEYS.filter(m => r[m] > got(m)).map(m => ({ mat: m, n: r[m] - got(m) }));
}

export function load(j: Job, m: Mat, dir: 1 | -1): boolean {
  const n = dir > 0 ? Math.min(MATS[m].step, j.stock[m]) : Math.min(MATS[m].step, j.bed[m]);
  if (n <= 0) return false;
  j.bed[m] += dir * n;
  j.stock[m] -= dir * n;
  if (j.laidOut && dir > 0 && !j.extraTrip) { j.extraTrip = true; j.hours += HOURS.extraTrip; } // crew stands around
  return true;
}

/** Somebody loaded it the night before: the stone for the length you are going by, and whatever the yard has for it. Returns the yards to pay for. */
export function nightLoad(j: Job): number { const n = postsAt(j.planFt).length, y = Math.ceil(n / PER.postsPerYard), t = takeoff(j.planFt); buyStone(j, y); for (const m of MAT_KEYS) { const k = Math.min(j.stock[m], Math.max(0, t[m] - j.bed[m])); j.bed[m] += k; j.stock[m] -= k; } return y; }

export function dig(j: Job, i: number, dt: number, auger: boolean): 'ok' | 'gas' | 'rock' {
  const h = j.holes[i], rocky = !!JOB.rock?.includes(i) && h.depth >= DIG.rockAt;
  if (rocky && !j.rockHit.includes(i)) { j.rockHit.push(i); work(j, HOURS.rock); return 'rock'; }
  if (h.depth === 0) work(j, (auger ? HOURS.auger : HOURS.handDig) * WORK.dig);
  const d0 = h.depth; h.depth = Math.min(DIG.max, h.depth + dt * WX.dig * (rocky ? DIG.rock : 1) * (auger ? DIG.auger : DIG.hand));
  h.dirt += (h.depth - d0) / DIG.frost;
  if (auger && i === JOB.gasLinePost && !j.gasHit && h.depth > 20) { j.gasHit = true; j.hours += HOURS.gasHit; return 'gas'; }
  return 'ok';
}

/** Move one armload off the truck (or back on). Returns what moved. */
export function unload(j: Job, at: 'site' | 'yard'): Mat | null {
  const m = MAT_KEYS.find(k => j.bed[k] > 0);
  if (!m) return null;
  if (at === 'yard') load(j, m, -1);
  else { const n = Math.min(MATS[m].step, j.bed[m]); j.bed[m] -= n; j.ground[m] += n; }
  return m;
}
export function pickUp(j: Job): Mat | null {
  const m = MAT_KEYS.find(k => j.ground[k] > 0);
  if (!m) return null;
  const n = Math.min(MATS[m].step, j.ground[m]); j.ground[m] -= n; j.bed[m] += n;
  return m;
}
/** Use material: off the ground first, then off the truck. Never more than there is. */
function take(j: Job, m: Mat, n: number) { const g = Math.min(n, j.ground[m]); j.ground[m] -= g; j.bed[m] -= Math.min(n - g, j.bed[m]); }

/** Pay today's price for what came out of the yard's own piles and has not been paid for yet. Returns the bill. */
export function yardBill(j: Job): number {
  const y = yardStock(); let t = 0; for (const m of MAT_KEYS) { const n = Math.max(0, y[m] - j.stock[m] - j.yardPaid[m]); j.yardPaid[m] += n; t += n * MATS[m].price; } return Math.round(t);
}
/** Lumber for a job this long. Portland is always in the yard. */
export const lumberFor = (ft: number): Bed => ({ ...takeoff(ft), bags: 0 });
/** Lumber you bought ahead is sitting in the yard, paid for. */
export function prepaid(j: Job, mats: Bed) { const y = yardStock(); for (const m of MAT_KEYS) { j.yardPaid[m] += mats[m]; j.stock[m] = Math.max(j.stock[m], Math.min(y[m] + mats[m], mats[m])); } }
export const orderCost = (b: Bed) => Math.round(MAT_KEYS.reduce((t, m) => t + b[m] * MATS[m].price, 0));
export function order(j: Job, to: Order['to'], mats: Bed): boolean {
  if (j.order || orderCost(mats) <= 0) return false;
  j.order = { to, mats: { ...mats }, wait: DELIVERY.leadSec }; j.orders++; j.hours += DELIVERY.callHours;
  return true;
}
export function deliver(j: Job) {
  const o = j.order; if (!o) return;
  for (const m of MAT_KEYS) { if (o.to === 'site') j.ground[m] += o.mats[m]; else j.stock[m] += o.mats[m]; }
  j.order = null;
}

/** lean: -1..1 from the level. Inside +/-0.3 is plumb. */
export const isPlumb = (lean: number) => Math.abs(lean) <= 0.3;
export function setPost(j: Job, i: number, lean: number): boolean {
  const h = j.holes[i];
  if (h.set || h.depth < DIG.minSet || have(j, 'posts') < 1 || j.wet < 1) return false;
  take(j, 'posts', 1); j.wet--;
  h.set = true; h.lean = lean; j.hours += HOURS.setPost;
  return true;
}

/** Push a leaning post back while the concrete is still wet. Tomorrow is too late. */
export function straighten(j: Job, i: number): boolean { const h = j.holes[i]; if (j.day !== 1 || !h?.set || isPlumb(h.lean)) return false; h.lean = 0; j.hours += HOURS.straighten; return true; }
export const canBuild = (j: Job, i: number) => isChain() ? i < meshed(j) && j.old.every(o => o.at !== 'ground') :
  j.pool?.gap !== null && j.old.every(o => o.at !== 'ground') && !(j.sections[i] >= rowCap(j)) && j.sections.filter((s, k) => k !== i && s > 0).length < j.cut && (j.sections[i] > 0 || (have(j, 'rails') >= PER.rails && have(j, 'boards') >= PER.boards));
export function build(j: Job, i: number, amount: number) {
  if (!canBuild(j, i)) return;
  if (j.sections[i] === 0 && isChain()) work(j, HOURS.tie * WORK.tie);
  else if (j.sections[i] === 0) { take(j, 'rails', PER.rails); take(j, 'boards', PER.boards); work(j, HOURS.section * WORK.build); }
  j.sections[i] = Math.min(rowCap(j), j.sections[i] + amount);
}

/** Dab paint on a scratch before it rusts. */
export function dab(j: Job, k: number): boolean { if (j.scuffs?.[k] === undefined) return false; j.scuffs.splice(k, 1); j.hours += HOURS.dab; return true; }
/** Cedar needs nails that will not rust into it. */
export const needsNails = (j: Job) => JOB.grade === 'cedar' && !isChain() && !j.nails && j.sections.some(s => s < 1);

// ---------- picket: two rails, a spacer block, then pickets in a rhythm ----------
export const isPicket = () => JOB.kind === 'picket';
/** The gap that fills a bay evenly, a space at both posts, to the nearest quarter inch. */
export const spacerFor = (j: Job) => Math.round((bayIn(j) - PER.boards * PICKET.wide) / (PER.boards + 1) * 4) / 4;
export const spacerChoices = (j: Job) => { const s = spacerFor(j); return [s - 0.75, s, s + 0.75]; };
/** What is left at the far post with this block. */
export const lastGap = (j: Job, block: number) => Math.round((bayIn(j) - PER.boards * (PICKET.wide + block)) * 4) / 4;
export const railsUp = (j: Job, i: number) => j.sections[i] >= PICKET.rails - 0.001;
/** The spacer rocks from -1 to 1. Near 0 it sits flat and the pickets go on plumb. */
export const sitsFlat = (rock: number) => Math.abs(rock) <= PICKET.flat;
/** Nail the next few. If the spacer was not flat the first of them goes on crooked. */
export function nailPickets(j: Job, i: number, rock: number, hands = 1): boolean {
  if (!isPicket() || !railsUp(j, i) || j.spacer === undefined || !canBuild(j, i)) return false; const per = (1 - PICKET.rails) / PER.boards, done = Math.round((j.sections[i] - PICKET.rails) / per), next = Math.min(PER.boards, done + PICKET.tap * hands);
  if (!sitsFlat(rock)) (j.bent ??= []).push(i * PER.boards + Math.min(done, PER.boards - 1)); j.sections[i] = next >= PER.boards ? 1 : PICKET.rails + next * per; return true;
}

// ---------- board on board: the whole back row, then the front row over the gaps, then one saw cut along the tops ----------
export const isBoard = () => (JOB.kind ?? 'board') === 'board';
/** The front row only starts once the back row is up from end to end, so 0.5 is as far as a bay goes until then. */
export const rowCap = (j: Job) => isBoard() && j.sections.some(s => s < 0.5) ? 0.5 : 1;
/** Every board is up and the tops are still ragged. */
export const needsTrim = (j: Job) => isBoard() && !j.tops && j.gateGap === null && j.sections.length > 0 && j.sections.every(s => s >= 1);
/** The saw made it to the end. `dips` is where it wandered off the chalk line, in feet. */
export function trimTops(j: Job, dips: number[]): boolean { if (!needsTrim(j)) return false; j.tops = dips.map(d => Math.round(d * 10) / 10); work(j, HOURS.trim * WORK.build); return true; }
/** One frame of the saw: it lifts while you hold and sinks when you let go. Returns false while it is off the line. */
export function steerSaw(s: { h: number; v: number }, lift: boolean, dt: number): boolean { s.v = Math.max(-TRIM.top, Math.min(TRIM.top, s.v + (lift ? 1 : -1) * TRIM.push * dt)); s.h += s.v * dt; if (s.h < 0 || s.h > 1) { s.h = Math.max(0, Math.min(1, s.h)); s.v = 0; } return s.h >= TRIM.lo && s.h <= TRIM.hi; }

// ---------- chain link: top rail, then mesh, then ties. No air, no saw, no build trailer ----------
export const isChain = () => JOB.kind === 'chain';
/** Where each length of top rail goes, in feet along the line. It runs unbroken past the line posts and only stops at a corner or an end, so the last one of each run gets cut. */
export function railsAlong(ft: number): { from: number; to: number; cut: boolean }[] {
  const out: { from: number; to: number; cut: boolean }[] = []; let start = 0;
  runsFor(ft).forEach((r, k) => { const end = start + r; for (let a = start + (k ? 0 : JOB.gateFt); a < end - 0.01; a += CHAIN.rail) out.push({ from: a, to: Math.min(end, a + CHAIN.rail), cut: end - a < CHAIN.rail - 0.01 }); start = end; });
  return out;
}
/** Which bays each roll of mesh covers, `b` not included. A roll never goes around a corner. */
export function rollsAlong(): { a: number; b: number }[] {
  const out: { a: number; b: number }[] = []; let n = 0;
  JOB.runs.forEach((r, k) => { const s = Math.ceil((r - (k ? 0 : JOB.gateFt)) / PER.maxSpacingFt); for (let a = 0; a < s; a += CHAIN.roll) out.push({ a: n + a, b: n + Math.min(s, a + CHAIN.roll) }); n += s; });
  return out;
}
/** Bays with mesh hanging on them. */
export const meshed = (j: Job) => j.mesh.length ? rollsAlong()[j.mesh.length - 1].b : 0;
/** What the next trip to the pile is for. `held` is how many lengths of rail somebody is already walking over with. Mesh waits until the whole top rail is up. */
export function nextCarry(j: Job, held = 0): 'rail' | 'mesh' | null {
  if (!j.laidOut || !isChain() || j.day !== 2) return null;
  return j.topRail + held < railsAlong(JOB.actualFt).length ? 'rail'  : held || j.pool?.gap === null ? null : j.mesh.length < rollsAlong().length && j.topRail >= railsAlong(JOB.actualFt).length ? 'mesh' : null;
}
const rollPieces = (j: Job) => { const r = rollsAlong()[j.mesh.length]; return r ? (r.b - r.a) * PER.boards : 0; };
/** Is there enough on site to carry one over? */
export const canCarry = (j: Job, what: 'rail' | 'mesh') => what === 'rail' ? have(j, 'rails') >= 1 : have(j, 'boards') >= rollPieces(j);
/** Thread the next length through the loops and onto the last one. */
export function layRail(j: Job): boolean { if (nextCarry(j) !== 'rail' || !canCarry(j, 'rail')) return false; take(j, 'rails', 1); j.topRail++; work(j, HOURS.rail * WORK.tie); return true; }
/** The roll is out, stretched this tight and pinned to the post. */
export function hangMesh(j: Job, pull: number): boolean { if (nextCarry(j) !== 'mesh' || !canCarry(j, 'mesh')) return false; take(j, 'boards', rollPieces(j)); if (JOB.grade === 'black') (j.scuffs ??= []).push(postsAt(JOB.actualFt)[rollsAlong()[j.mesh.length].b + 1]); j.mesh.push(Math.round(pull * 100) / 100); work(j, HOURS.roll * WORK.tie); return true; }
/** A chain link job saved before it had its own steps: put the new material on site and start the build day's work over. Anything finished stays finished. */
export function oldChain(j: Job) {
  if (!isChain() || j.topRail !== undefined) return; const all = railsAlong(JOB.actualFt).length, done = j.laidOut && j.sections.every(s => s >= 1);
  j.topRail = done ? all : 0; j.mesh = done ? rollsAlong().map(() => 0.77) : []; j.comp = false;
  for (const b of [j.bed, j.ground, j.stock, j.yardPaid, ...(j.order ? [j.order.mats] : [])]) b.rails = Math.min(b.rails, takeoff(j.planFt).rails);
  if (j.laidOut && j.day === 2 && !done) { j.sections.fill(0); j.bed.rails = j.bed.boards = 0; j.ground.rails = all; j.ground.boards = j.sections.length * PER.boards; }
}

export function hangGate(j: Job, gap: number): boolean {
  if (have(j, 'gate') < 1 || j.gateGap !== null) return false;
  take(j, 'gate', 1); j.gateGap = gap; j.scraps = 'lawn'; j.hours += HOURS.gate;
  return true;
}

// ---------- tear-out, dirt and the dump run ----------
export const staked = (j: Job) => j.stakes.every(s => s !== null);
/** Drive an end stake. `err` is how far it is off the pin, in metres. */
export function stake(j: Job, k: number, at: [number, number], err: number) { if (j.stakes[k]) return; j.stakes[k] = at; j.stakeErr[k] = err; j.hours += HOURS.stake; }
export const marked = (j: Job) => j.marks.every(m => m !== null);
/** Spray a post mark. More than 8 inches out and the bay will not take an 8 ft rail, so it has to be done again. */
export function spray(j: Job, i: number, errIn: number): boolean { if (Math.abs(errIn) > 8) { j.hours += HOURS.respray; return false; } j.marks[i] = errIn; return true; }
export const torn = (j: Job) => j.tear.every(t => t >= 1);
/** Which stretch of old fence is still standing at this many feet along the line, or -1. */
export function tearAt(j: Job, ft: number) { const i = Math.floor(ft / (JOB.actualFt / 4)); return j.tear[i] !== undefined && j.tear[i] < 1 ? i : -1; }
export function tearOut(j: Job, i: number, amount: number): boolean {
  if (j.tear[i] === undefined || j.tear[i] >= 1) return false;
  if (j.tear[i] === 0) j.hours += HOURS.tear;
  j.tear[i] = Math.min(1, j.tear[i] + amount); if (torn(j)) j.oldWood = 'lawn'; return j.tear[i] >= 1;
}
export function loadOld(j: Job) { if (j.oldWood === 'lawn') { j.oldWood = 'trailer'; j.hours += HOURS.clean; } }
export function tossOld(j: Job) { if (j.oldWood === 'trailer') j.oldWood = 'crate'; }
/** Get an old post out. The machine holds on to the plug until you drop it. By hand you dig around it, pry it out and roll it to the trailer. Returns true when it is out. */
export function pull(j: Job, i: number, amount: number, byHand = false): boolean {
  const o = j.old[i]; if (!torn(j) || o.at !== 'ground' || j.old.some(x => x.at === 'machine')) return false;
  if (o.pulled === 0) { if (byHand) work(j, HOURS.handPull); else j.hours += HOURS.pull * WORK.pull; }
  o.pulled = Math.min(1, o.pulled + amount); if (o.pulled < 1) return false;
  o.at = byHand ? 'trailer' : 'machine'; return true;
}
export function dropPlug(j: Job) { const o = j.old.find(x => x.at === 'machine'); if (o) o.at = 'trailer'; }
/** About how many more hours it takes to pull the old posts and dig the holes without the Mammoth. */
export const handExtra = (spec: JobSpec) => spec.oldPosts.length * (HOURS.handPull - HOURS.pull * WORK.pull) + postsAt(spec.saidFt).length * (HOURS.handDig - HOURS.auger) * WORK.dig;
export const dirtLeft = (j: Job) => j.holes.reduce((t, h) => t + h.dirt, j.scoop);
/** One mixer batch: portland off the pile, sand and stone off the trailer. Never mixes more than the posts need. */
export function batchSize(j: Job) { return Math.min(PER.batch, Math.max(0, j.holes.filter(h => !h.set).length - crewWet(j)), Math.floor(have(j, 'bags') / PER.bagsPerPost), j.stone); }
export function buyStone(j: Job, yards: number) { j.stoneBought += yards; j.stone += yards * PER.postsPerYard; }
export function moreStone(j: Job) { j.stoneRuns++; j.stone += PER.postsPerYard; j.hours += HOURS.extraTrip; }
export function mix(j: Job): number {
  const n = j.wet || j.barrow ? 0 : batchSize(j); if (n < 1) return 0;
  take(j, 'bags', n * PER.bagsPerPost); j.stone -= n; j.wet = n; j.hours += HOURS.mix; return n;
}
export function shovel(j: Job, i: number, dt: number): boolean {
  if (j.wet) return false;
  const h = j.holes[i], n = Math.min(h.dirt, DIRT.barrow - j.barrow, dt * DIRT.shovel);
  h.dirt -= n; j.barrow += n; if (h.dirt < 0.01) h.dirt = 0; return n > 0;
}
export function dumpBarrow(j: Job) { if (j.barrow > 0) { j.trailerDirt += j.barrow; j.barrow = 0; j.hours += HOURS.barrowRun; } }
/** Trade the auger for the bucket, or back. Not with something still in it. */
export function swapTool(j: Job): boolean { if (j.scoop > 0 || j.old.some(o => o.at === 'machine')) return false; j.bucket = !j.bucket; j.hours += HOURS.swap; return true; }
/** Run the bucket into a pile. */
export function scoop(j: Job, i: number, dt: number): boolean { const h = j.holes[i]; if (!j.bucket || !h) return false; const n = Math.min(h.dirt, BUCKET.holds - j.scoop, dt * BUCKET.scoop); if (n <= 0) return false; h.dirt -= n; j.scoop += n; if (h.dirt < 0.01) h.dirt = 0; return true; }
export function dumpBucket(j: Job) { if (j.scoop > 0) { j.trailerDirt += j.scoop; j.scoop = 0; j.hours += HOURS.bucketRun; } }
/** The auger still has work: posts to pull or holes to drill. */
export const augerWork = (j: Job) => j.old.some(o => o.at === 'ground' || o.at === 'machine') || j.holes.some(h => !h.set && h.depth < DIG.frost);
/** Chain link leaves a few ends of pipe. They ride home in the pickup for scrap, so there is no dump run. */
export function loadScraps(j: Job) { if (j.scraps === 'lawn') { j.scraps = isChain() ? 'crate' : 'trailer'; j.hours += HOURS.clean; } }
export function tossScraps(j: Job) { if (j.scraps === 'trailer') j.scraps = 'crate'; }
/** The corner plug is too big to throw until it has been broken up. */
export const isBig = (i: number) => i === JOB.oldPosts.length - 1;
export function tossPlug(j: Job): 'smash' | 'tossed' | null {
  const i = j.old.findIndex(o => o.at === 'trailer'); if (i < 0) return null;
  if (isBig(i) && j.old[i].hits < SLEDGE_HITS) { j.old[i].hits++; return 'smash'; }
  j.old[i].at = 'crate'; return 'tossed';
}
export function tip(j: Job) { j.tipped = true; j.trailerDirt = 0; j.hours += HOURS.dump; }
export const emptied = (j: Job) => j.scraps !== 'trailer' && j.oldWood !== 'trailer' && j.old.every(o => o.at !== 'trailer') && j.trailerDirt === 0;
/** Today's dump run is done. Day two only has the scraps. */
export const dumped = (j: Job) => j.day === 2 ? j.scraps !== 'trailer' : emptied(j);
/** Dig day wraps once the posts are in. Build day wraps once the customer has walked it. */
export const dumpTime = (j: Job) => j.day === 1 ? j.laidOut && j.holes.every(h => h.set) : j.walked;
/** Dig day is done. Anything still on the road gets dropped off before morning. */
export function nextDay(j: Job) { if (j.order) deliver(j); if (j.scoop && j.holes[0]) j.holes[0].dirt += j.scoop; j.scoop = 0; j.bucket = false; j.day = 2; j.rigOut = false; j.dayStart = j.hours; j.tasks = {}; j.crewWet = {}; }

// ---------- handing work to an employee ----------
/** An employee on this job. Skill runs 1 to 5. */
export interface Mate { id: string; name: string; role: 'labourer' | 'carpenter'; skill: number }
export type Chore = 'dig' | 'set' | 'dirt' | 'feed' | 'nail';
export const CHORES: Record<Chore, { name: string; doing: string; day: 1 | 2; role: Mate['role'] | null }> = {
  dig: { name: 'dig holes by hand', doing: 'digging', day: 1, role: null },
  set: { name: 'mix and set posts', doing: 'setting posts', day: 1, role: 'carpenter' },
  dirt: { name: 'haul the dirt', doing: 'hauling dirt', day: 1, role: 'labourer' },
  feed: { name: 'feed you boards', doing: 'feeding you boards', day: 2, role: 'labourer' },
  nail: { name: 'nail up sections', doing: 'nailing', day: 2, role: 'carpenter' },
};
/** What the chore is called on this fence. There is nothing to nail on chain link. */
export const choreName = (c: Chore) => isChain() && c === 'nail' ? { name: 'carry rail, hang mesh and tie', doing: 'putting up chain link' } : isChain() && c === 'feed' ? { name: 'hand you ties', doing: 'handing you ties' } : CHORES[c];
export const crewWet = (j: Job) => Object.values(j.crewWet).reduce((a, b) => a + b, 0);
/** How good they are at this chore, 1 to 5. Out of their trade they work a step below. */
export const skillAt = (m: Mate, c: Chore) => Math.max(1, m.skill - (CHORES[c].role && CHORES[c].role !== m.role ? 1 : 0));
export const mateSpeed = (m: Mate, c: Chore) => 0.7 + 0.15 * skillAt(m, c);
/** What their hours cost next to yours. Green hands take longer; a good one beats you. */
export const mateHours = (m: Mate, c: Chore) => 1.2 - 0.1 * skillAt(m, c);
/** Chores there is work for right now. */
export function choresNow(j: Job): Chore[] {
  if (j.phase !== 'active' || j.walked) return [];
  const all = (Object.keys(CHORES) as Chore[]).filter(c => CHORES[c].day === j.day);
  return all.filter(c => c === 'dig' ? j.holes.some((h, i) => digFor(j, h, i)) : c === 'set' ? j.holes.some(h => !h.set) && j.holes.length > 0 : c === 'dirt' ? j.holes.some(h => h.dirt > 0 || !h.set) && j.holes.length > 0 : j.sections.some(s => s < 1));
}
const digFor = (j: Job, h: Hole, i: number) => !h.set && h.depth < DIG.frost + 1 && j.marks[i] != null;
/** Holes, posts or sections an employee on this chore could start on, in order. Empty means they are waiting or done. */
export function targets(j: Job, c: Chore): number[] {
  const ix = <T>(l: T[], f: (x: T, i: number) => boolean) => l.flatMap((x, i) => f(x, i) ? [i] : []);
  if (c === 'dig') return torn(j) ? ix(j.holes, (h, i) => digFor(j, h, i)) : [];
  if (c === 'set') return ix(j.holes, h => !h.set && h.depth >= DIG.frost);
  if (c === 'dirt') return ix(j.holes, h => h.set && h.dirt > 0);
  return j.comp || isChain() ? ix(j.sections, (s, i) => s < 1 && canBuild(j, i)) : [];
}
/** Everything a mate does costs hours at their rate, not yours. */
function asMate<T>(j: Job, m: Mate, c: Chore, f: () => T): T { const h = j.hours, w = j.wx, r = f(), k = mateHours(m, c); j.hours = h + (j.hours - h) * k; j.wx = w + (j.wx - w) * k; return r; }
export const mateDig = (j: Job, m: Mate, i: number, dt: number) => asMate(j, m, 'dig', () => { const r = dig(j, i, dt * HELPER.dig / DIG.hand * mateSpeed(m, 'dig'), false), h = j.holes[i]; if (h.depth > DIG.frost + 1) { h.dirt -= (h.depth - DIG.frost - 1) / DIG.frost; h.depth = DIG.frost + 1; } return r; });
export const mateBuild = (j: Job, m: Mate, i: number, dt: number) => { if (isPicket()) j.spacer ??= spacerFor(j); return asMate(j, m, 'nail', () => build(j, i, dt / HELPER.nail * mateSpeed(m, 'nail'))); };
/** One length of rail or one roll of mesh, start to finish. A green hand cranks the odd roll too tight. */
export const mateHang = (j: Job, m: Mate, what: 'rail' | 'mesh', luck: number) => asMate(j, m, 'nail', () => what === 'rail' ? layRail(j) : hangMesh(j, luck < [0, 0.3, 0.15, 0.06, 0.02, 0][skillAt(m, 'nail')] ? 1 : 0.77));
/** They mix their own batch, for holes that are ready and that nobody else is carrying for. */
export function mateMix(j: Job, m: Mate): number {
  const ready = targets(j, 'set').length - j.wet - crewWet(j), n = Math.min(3, ready, Math.floor(have(j, 'bags') / PER.bagsPerPost), j.stone, have(j, 'posts') - j.wet - crewWet(j)); if (n < 1) return 0;
  take(j, 'bags', n * PER.bagsPerPost); j.stone -= n; j.crewWet[m.id] = (j.crewWet[m.id] ?? 0) + n; asMate(j, m, 'set', () => { j.hours += HOURS.mix; }); return n;
}
/** Mixed for nothing: told to do something else, or somebody beat them to the holes. It goes back, or nobody could mix for those posts again. */
export function putBack(j: Job, m: Mate) { const n = j.crewWet[m.id] ?? 0; j.stone += n; j.ground.bags += n * PER.bagsPerPost; delete j.crewWet[m.id]; }
/** `luck` is 0 to 1. A green hand leaves the odd post leaning. */
export function mateSet(j: Job, m: Mate, i: number, luck: number): boolean {
  const wet = j.wet, ok = luck >= [0, 0.2, 0.1, 0.04, 0.01, 0][skillAt(m, 'set')]; if (!j.crewWet[m.id]) return false;
  j.wet = 1; const did = asMate(j, m, 'set', () => setPost(j, i, ok ? 0.1 : 0.45)); j.wet = wet; if (did) j.crewWet[m.id]--; return did;
}
export const mateDump = (j: Job, m: Mate, load: number) => { j.trailerDirt += load; asMate(j, m, 'dirt', () => { j.hours += HOURS.barrowRun * load / HELPER.carry * 0.5; }); };
/** Does this task belong to somebody already? */
export const onIt = (j: Job, c: Chore) => j.crew.find(m => j.tasks[m.id] === c);

// ---------- build day ----------
export function setUp(j: Job) { if (!j.comp) { j.comp = true; j.hours += HOURS.setup; } }
export function packUp(j: Job) { j.comp = false; }
/** Post to post, in inches. Every bay is the same once it is laid out right. */
export const bayIn = (j: Job) => Math.round((JOB.actualFt - JOB.gateFt) / j.sections.length * 12);
export const inText = (n: number) => `${Math.floor(n / 12)} ft${n % 12 ? ` ${n % 12} in` : ''}`;
export const cutChoices = (j: Job) => { const b = bayIn(j); return [b - 3, b, b === 96 ? 93.5 : 96].sort((x, y) => x - y); };
/** Cut the first bay. A wrong length is three rails in the scrap pile. */
export function cutFirst(j: Job, inches: number): boolean {
  if (inches === bayIn(j)) { j.cut = Math.max(j.cut, 1); return true; }
  j.badCuts++; j.hours += HOURS.badCut; take(j, 'rails', PER.rails); return false;
}
export function cutRest(j: Job) { if (j.cut >= 1 && j.cut < j.sections.length) { j.cut = j.sections.length; j.hours += HOURS.cut; } }

/** What is left on the job, in plain counts, and how far along it is. */
export function todo(j: Job): { text: string; n: number; of: number }[] {
  const posts = j.laidOut ? j.holes.length : postsAt(j.planFt).length, secs = j.laidOut ? j.sections.length : sectionsFor(j.planFt), L: { text: string; n: number; of: number }[] = [], add = (text: string, n: number, of: number) => { if (of > 0) L.push({ text, n, of }); };
  add('stakes to drive', j.stakes.filter(s => !s).length, j.stakes.length);
  add('stretches of old fence to tear out', j.tear.filter(t => t < 1).length, j.tear.length);
  add('old posts to pull', j.old.filter(o => o.at === 'ground' || o.at === 'machine').length, j.old.length);
  add('post marks to spray', j.laidOut ? j.marks.filter(m => m === null).length : posts - 2, posts - 2);
  add('holes to dig', j.laidOut ? j.holes.filter(h => !h.set && h.depth < DIG.minSet).length : posts, posts);
  add('posts to set', j.laidOut ? j.holes.filter(h => !h.set).length : posts, posts);
  add('dirt piles to haul', j.laidOut ? j.holes.filter(h => h.dirt > 0 || !h.set).length : posts, posts);
  if (isChain()) { const r = railsAlong(j.laidOut ? JOB.actualFt : j.planFt).length; add('lengths of top rail to put up', r - j.topRail, r); if (j.laidOut) { const m = rollsAlong().length; add('rolls of mesh to hang', m - j.mesh.length, m); } }
  add(isChain() ? 'sections to tie' : 'sections to build', j.laidOut ? j.sections.filter(s => s < 1).length : secs, secs);
  if (isBoard()) add('tops to trim', j.tops || j.gateGap !== null ? 0 : 1, 1);
  add('gate to hang', j.gateGap === null ? 1 : 0, 1);
  add('walk-through with the customer', j.walked ? 0 : 1, 1);
  add('dump run and punch out', j.phase === 'done' ? 0 : 1, 1);
  return L;
}
export const progress = (j: Job) => { const t = todo(j), of = t.reduce((a, x) => a + x.of, 0); return j.phase === 'offer' ? 0 : Math.round(100 * (1 - t.reduce((a, x) => a + x.n, 0) / of)); };

export type Stage = 'Brief' | 'Stone' | 'Load' | 'Hitch' | 'Stake' | 'Tear' | 'Layout' | 'Mark' | 'Dig' | 'Set' | 'Haul' | 'Setup' | 'Build' | 'Trim' | 'Gate' | 'Inspect' | 'Dump';
export const STAGES: Stage[] = ['Brief', 'Stone', 'Load', 'Hitch', 'Layout', 'Dig', 'Set', 'Haul', 'Setup', 'Build', 'Trim', 'Gate', 'Inspect', 'Dump'];
export function stageOf(j: Job): Stage {
  if (j.phase === 'offer') return 'Brief';
  if (!j.laidOut) return !j.stoneBought ? 'Stone' : shortList(j, true).length ? 'Load' : !j.rigOut ? 'Hitch' : !staked(j) ? 'Stake' : torn(j) ? 'Layout' : 'Tear';
  if (!marked(j)) return 'Mark';
  if (j.old.some(o => o.at === 'ground' || o.at === 'machine')) return 'Dig';
  if (j.holes.some(h => !h.set && h.depth < DIG.minSet)) return 'Dig';
  if (j.holes.some(h => !h.set)) return 'Set';
  if (j.sections.every(s => s === 0) && (dirtLeft(j) + j.barrow > DIRT.leave || j.oldWood === 'lawn')) return 'Haul';
  if (j.day === 1) return 'Dump';
  if (!j.rigOut && !isChain()) return 'Hitch';
  if (!j.comp && !isChain() && j.gateGap === null) return 'Setup';
  if (j.sections.some(s => s < 1)) return 'Build';
  if (needsTrim(j)) return 'Trim';
  if (j.gateGap === null) return 'Gate';
  return j.walked ? 'Dump' : 'Inspect';
}

export interface Report {
  score: number; callback: boolean; pool: number; saved: number; waste: number; xp: number;
  notes: { text: string; good: boolean }[];
}
export function inspect(j: Job): Report {
  const notes: Report['notes'] = [];
  let score = 100;
  const hit = (pts: number, text: string) => { score -= pts; notes.push({ text, good: false }); };
  const ok = (text: string) => notes.push({ text, good: true });

  const shallow = j.holes.filter(h => h.depth < DIG.frost).length;
  const deep = j.holes.filter(h => h.depth > DIG.over).length;
  const crooked = j.holes.filter(h => !isPlumb(h.lean)).length;
  const badGate = j.gateGap !== 0.75;
  shallow ? hit(shallow * 5, `${shallow} post${shallow > 1 ? 's' : ''} above the 48 in frost line`) : ok('Every post is below frost');
  if (deep) hit(Math.min(8, deep * 2), `${deep} hole${deep > 1 ? 's' : ''} dug deeper than needed`);
  crooked ? hit(crooked * 4, `${crooked} post${crooked > 1 ? 's' : ''} out of plumb`) : ok('Posts are plumb');
  badGate ? hit(12, j.gateGap! < 0.75 ? 'Gate is tight and will bind' : 'Gate gap is too wide for the latch') : ok('Gate swings and latches');
  if (j.gasHit) hit(25, 'Augered into a marked gas line');
  if (j.extraTrip) hit(6, 'Second trip to the yard for material');
  else ok('One trip for material');
  if (j.badLayouts) hit(j.badLayouts * 4, 'Layout had to be redone');
  const off = Math.max(0, ...j.stakeErr.filter(e => e > 0)), sl = j.marks.filter(m => m !== null).reduce<number>((a, m) => a + Math.abs(m!), 0) / Math.max(1, j.marks.length - 2);
  if (off > 1) hit(20, 'Fence is built off the property line'); else if (off > 0.3) hit(6, `Fence is ${Math.round(off / 0.0254)} in off the property line`); else if (j.stakeErr.length) ok('Fence is on the property line');
  if (sl > 4) hit(4, 'Post spacing is sloppy');
  if (j.carHits) hit(Math.min(15, j.carHits * 5), `Hit a car, ${j.carHits} time${j.carHits > 1 ? 's' : ''}`);
  if (j.yells) hit(Math.min(8, j.yells * 2), `Speeding in the yard, ${j.yells} time${j.yells > 1 ? 's' : ''}`);
  const mess = dirtLeft(j) + j.barrow > DIRT.leave;
  if (mess) hit(6, 'Dirt left on the lawn');
  if (j.scraps === 'lawn') hit(6, 'Scraps left on the lawn');
  if (j.oldWood === 'lawn' || !torn(j)) hit(8, 'Old fence left on the lawn');
  if (!mess && j.scraps !== 'lawn') ok('Site left clean');
  if (j.leftBehind.length) hit(10 * j.leftBehind.length, `Did not make it home: ${j.leftBehind.join(', ')}`);
  else if (!emptied(j)) hit(6, 'Trailer came home full');
  else ok('Dump run done, all the gear came home');
  if (j.pool) { j.pool.fails ? hit(8 * j.pool.fails, 'Failed the pool inspection the first time') : ok('Passed the pool inspection first time'); if (j.pool.low) hit(j.pool.low * 2, `Fence sits ${j.pool.low} in lower than it had to`); }
  if (j.mesh.length) { const over = j.mesh.filter(t => t > CHAIN.hi).length; over ? hit(Math.min(10, over * 4), `Mesh stretched too tight, it pulled ${over > 1 ? 'the posts' : 'a post'} over`) : ok('Mesh is tight and the top rail runs straight through'); }
  if (j.tops) j.tops.length ? hit(Math.min(8, j.tops.length * 2), `Tops are wavy, ${j.tops.length} dip${j.tops.length > 1 ? 's' : ''} in the saw cut`) : ok('Tops are cut dead straight');
  if (j.nails) j.nails === 'plain' ? hit(10, 'Plain steel nails, and the cedar is streaking black') : ok(j.nails === 'stainless' ? 'Stainless nails. They will never streak' : 'Hot-dipped nails, so the cedar stays clean');
  if (j.scuffs) j.scuffs.length ? hit(Math.min(6, j.scuffs.length * 2), `${j.scuffs.length} bare scratch${j.scuffs.length > 1 ? 'es' : ''} on the black. They will rust`) : ok('Scratches are touched up');
  if (j.spacer !== undefined) { const n = j.bent?.length ?? 0; j.spacer !== spacerFor(j) ? hit(4, 'Wrong spacer, so every bay ends on an odd gap') : ok('Pickets are spaced even'); if (n) hit(Math.min(10, n), `${n} crooked picket${n > 1 ? 's' : ''}`); }
  if (j.brace) j.brace === 'down' ? hit(6, 'Gate brace runs the wrong way, so it will sag') : ok('Gate brace runs the right way');
  if (j.badCuts) hit(3 * j.badCuts, `Cut rails wrong, ${j.badCuts} time${j.badCuts > 1 ? 's' : ''}`);
  if (j.stoneRuns) hit(4 * j.stoneRuns, 'Ran out of sand and stone');
  if (j.stoneBought * PER.postsPerYard - j.holes.length >= PER.postsPerYard) hit(2, 'Hauled more stone than the job needed');
  const waste = Math.round(MAT_KEYS.reduce((t, m) => t + have(j, m) * MATS[m].price, 0));
  if (waste > 60) hit(Math.min(10, Math.ceil(waste / 60)), `$${waste} of extra material hauled around`);

  if (MAT_KEYS.some(m => j.ground[m] > 0)) hit(4, 'Leftover material left on the lawn');
  if (j.orders > 1) hit(Math.min(9, (j.orders - 1) * 3), `${j.orders} deliveries, $${j.orders * DELIVERY.fee} in fees. One order would have done it`);

  const callback = shallow >= 2 || crooked >= 3 || badGate;
  const saved = JOB.budgetHours + j.wx - j.hours;
  const pool = callback || j.gasHit ? 0 : Math.max(0, Math.round(saved * P4P.ratePerHour * P4P.crewShare * (JOB.rush ? 2 : 1)));
  if (j.nails === 'stainless') score = Math.min(100, score + 3);
  score = Math.max(0, Math.round(score));
  return { score, callback, pool, saved, waste, xp: 50 + score + (callback ? 0 : 50), notes };
}
