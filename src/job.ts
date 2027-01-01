// Job rules and scoring. No graphics in here, so it can move to a server later as is.
import { DIG, HOURS, JOB, MATS, MAT_KEYS, Mat, P4P, PER } from './config';

export type Bed = Record<Mat, number>;
export interface Hole { depth: number; set: boolean; lean: number }
export interface Job {
  phase: 'offer' | 'active' | 'done';
  planFt: number;
  remeasured: boolean;
  laidOut: boolean;
  bed: Bed;
  holes: Hole[];
  sections: number[]; // 0..1 built
  gateGap: number | null; // inches
  cleaned: boolean;
  hours: number;
  yells: number;
  extraTrip: boolean;
  gasHit: boolean;
  badLayouts: number;
}

export const emptyBed = (): Bed => ({ posts: 0, rails: 0, boards: 0, bags: 0, gate: 0 });
export const newJob = (): Job => ({
  phase: 'offer', planFt: JOB.saidFt, remeasured: false, laidOut: false, bed: emptyBed(), holes: [], sections: [],
  gateGap: null, cleaned: false, hours: 0, yells: 0, extraTrip: false, gasHit: false, badLayouts: 0,
});

export const sectionsFor = (ft: number) => Math.ceil((ft - JOB.gateFt) / PER.maxSpacingFt);
export function takeoff(ft: number): Bed {
  const s = sectionsFor(ft), posts = s + 2; // one extra post for the far side of the gate
  return { posts, rails: s * PER.rails, boards: s * PER.boards, bags: posts * PER.bagsPerPost, gate: 1 };
}
/** Post positions in feet from the front stake. The gate sits between the first two. */
export function postsAt(ft: number): number[] {
  const s = sectionsFor(ft), w = (ft - JOB.gateFt) / s;
  return [0, ...Array.from({ length: s + 1 }, (_, i) => JOB.gateFt + i * w)];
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
  j.holes = postsAt(JOB.actualFt).map(() => ({ depth: 0, set: false, lean: 0 }));
  j.sections = Array(sections).fill(0);
  return true;
}

/** What the job still needs from the truck. */
export function remaining(j: Job): Bed {
  const need = takeoff(j.planFt);
  if (!j.laidOut) return need;
  const posts = j.holes.filter(h => !h.set).length;
  const secs = j.sections.filter(s => s === 0).length;
  return { posts, bags: posts * PER.bagsPerPost, rails: secs * PER.rails, boards: secs * PER.boards, gate: j.gateGap === null ? 1 : 0 };
}
export function shortList(j: Job): { mat: Mat; n: number }[] {
  const r = remaining(j);
  return MAT_KEYS.filter(m => r[m] > j.bed[m]).map(m => ({ mat: m, n: r[m] - j.bed[m] }));
}

export function load(j: Job, m: Mat, dir: 1 | -1): boolean {
  const next = j.bed[m] + dir * MATS[m].step;
  if (next < 0 && j.bed[m] === 0) return false;
  j.bed[m] = Math.max(0, next);
  if (j.laidOut && dir > 0 && !j.extraTrip) { j.extraTrip = true; j.hours += HOURS.extraTrip; } // crew stands around
  return true;
}

export function dig(j: Job, i: number, dt: number, auger: boolean): 'ok' | 'gas' {
  const h = j.holes[i];
  if (h.depth === 0) j.hours += auger ? HOURS.auger : HOURS.handDig;
  h.depth = Math.min(DIG.max, h.depth + dt * (auger ? DIG.auger : DIG.hand));
  if (auger && i === JOB.gasLinePost && !j.gasHit && h.depth > 20) { j.gasHit = true; j.hours += HOURS.gasHit; return 'gas'; }
  return 'ok';
}

/** lean: -1..1 from the level. Inside +/-0.3 is plumb. */
export const isPlumb = (lean: number) => Math.abs(lean) <= 0.3;
export function setPost(j: Job, i: number, lean: number): boolean {
  const h = j.holes[i];
  if (h.set || h.depth < DIG.minSet || j.bed.posts < 1 || j.bed.bags < PER.bagsPerPost) return false;
  j.bed.posts--; j.bed.bags -= PER.bagsPerPost;
  h.set = true; h.lean = lean; j.hours += HOURS.setPost;
  return true;
}

export const canBuild = (j: Job, i: number) =>
  j.sections[i] > 0 || (j.bed.rails >= PER.rails && j.bed.boards >= PER.boards);
export function build(j: Job, i: number, amount: number) {
  if (!canBuild(j, i)) return;
  if (j.sections[i] === 0) { j.bed.rails -= PER.rails; j.bed.boards -= PER.boards; j.hours += HOURS.section; }
  j.sections[i] = Math.min(1, j.sections[i] + amount);
}

export function hangGate(j: Job, gap: number): boolean {
  if (j.bed.gate < 1 || j.gateGap !== null) return false;
  j.bed.gate--; j.gateGap = gap; j.hours += HOURS.gate;
  return true;
}
export function cleanUp(j: Job) { if (!j.cleaned) { j.cleaned = true; j.hours += HOURS.clean; } }

export type Stage = 'Brief' | 'Load' | 'Layout' | 'Dig' | 'Set' | 'Build' | 'Gate' | 'Inspect';
export const STAGES: Stage[] = ['Brief', 'Load', 'Layout', 'Dig', 'Set', 'Build', 'Gate', 'Inspect'];
export function stageOf(j: Job): Stage {
  if (j.phase === 'offer') return 'Brief';
  if (!j.laidOut) return shortList(j).length ? 'Load' : 'Layout';
  if (j.holes.some(h => !h.set && h.depth < DIG.minSet)) return 'Dig';
  if (j.holes.some(h => !h.set)) return 'Set';
  if (j.sections.some(s => s < 1)) return 'Build';
  if (j.gateGap === null) return 'Gate';
  return 'Inspect';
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
  if (j.yells) hit(Math.min(8, j.yells * 2), `Speeding in the yard, ${j.yells} time${j.yells > 1 ? 's' : ''}`);
  j.cleaned ? ok('Site left clean') : hit(6, 'Scraps left on the lawn');
  const waste = MAT_KEYS.reduce((t, m) => t + j.bed[m] * MATS[m].price, 0);
  if (waste > 60) hit(Math.min(10, Math.ceil(waste / 60)), `$${waste} of extra material hauled around`);

  const callback = shallow >= 2 || crooked >= 3 || badGate;
  const saved = JOB.budgetHours - j.hours;
  const pool = callback || j.gasHit ? 0 : Math.max(0, Math.round(saved * P4P.ratePerHour * P4P.crewShare));
  score = Math.max(0, Math.round(score));
  return { score, callback, pool, saved, waste, xp: 50 + score + (callback ? 0 : 50), notes };
}
