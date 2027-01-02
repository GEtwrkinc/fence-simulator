// Small repair calls: a sagging gate, a rotted post, a section blown down. Half a day, paid on the spot. No graphics in here.
// PLACEHOLDERS: every price here is made up.
import { CLASSIC, DIG, FT, JobSpec, NAMES, PAY, STREETS } from './config';
import { Books, learn, post, weatherOf } from './biz';
import * as J from './job';

export type FixKind = 'gate' | 'post' | 'section';
export type FixStep = 'kit' | 'clear' | 'work' | 'finish' | 'done';
/** Somebody on the phone with a small problem. `max` is what they will pay, and they do not say. */
export interface Call { id: string; kind: FixKind; customer: string; address: string; lot: number; fair: number; max: number }
export interface Fix extends Call { price: number; step: FixStep; t: number; carHits: number; cost?: number } // `cost` is what the material came to, when it was not the usual
export const FIXES: Record<FixKind, { name: string; says: string; kit: string; cost: number; fair: number; clear: string; secs: number; todo: string }> = {
  gate: { name: 'Sagging gate', says: 'The gate drags and will not latch.', kit: 'hinges and a brace', cost: 45, fair: 380, clear: 'Hold to take the gate off', secs: 3, todo: 'Take the gate off, plumb the hinge post, hang it again.' },
  post: { name: 'Rotted post', says: 'One post is rotted off and the fence is leaning on it.', kit: 'a post and two bags of dry mix', cost: 50, fair: 480, clear: 'Hold to work the rotted post out', secs: 4.5, todo: 'Get the old post out, dig it to 48 in, set the new one.' },
  section: { name: 'Blown-down section', says: 'The wind took a whole section down.', kit: 'rails and boards for one bay', cost: 90, fair: 530, clear: 'Hold to strip the broken section', secs: 4, todo: 'Strip what is broken, build the bay, pick up the scraps.' },
};
export const FIX = { aDay: 2, wear: 3, drop: 3, build: 8, at: 2 };

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; return ((h >>> 0) % 10000) / 10000; };
const round = (n: number) => Math.round(n / 10) * 10;
/** Who calls this morning. About every second day, and always after rain, when things blow down. Not on your first day. */
export function calls(day: number): Call[] {
  if (day < 1) return []; const wet = weatherOf(day - 1) === 'rain', h = hash('calls' + day), n = wet ? (h < 0.4 ? 2 : 1) : h < 0.45 ? 1 : 0;
  return Array.from({ length: n }, (_, i): Call => {
    const id = `fix-${day}-${i}`, r = (k: string) => hash(id + k), kind: FixKind = wet && !i ? 'section' : (['gate', 'post', 'section'] as const)[Math.floor(r('kind') * 3)], lot = (Math.floor(r('lot') * 3) + i) % STREETS.length, fair = round(FIXES[kind].fair * PAY.mult * (0.85 + 0.3 * r('fair')));
    return { id, kind, customer: `The ${NAMES[(Math.floor(hash('who' + day) * NAMES.length) + i * 5) % NAMES.length]}`, address: `${11 + 2 * Math.floor(r('no') * 20)} ${STREETS[lot].name}`, lot, fair, max: round(fair * (0.92 + 0.45 * r('max'))) };
  });
}
/** Name a price. They say yes or no on the spot, and a yes means you go now. */
export function quoteFix(b: Books, c: Call, price: number): Fix | null { if (price > c.max) { b.lost.push(c.id); return null; } return { ...c, price, step: 'kit', t: 0, carHits: 0 }; }
/** The customer's fence, standing, with one thing wrong with it. It goes through the same Job the builds use, so it is drawn and bumped into the same way. */
export const fixSpec = (f: Call): JobSpec => ({ ...CLASSIC, id: f.id, customer: f.customer, address: f.address, lot: f.lot, blurb: '', saidFt: 36, actualFt: 36, payout: f.fair, budgetHours: 5, oldPosts: [], gasLinePost: -1, yardLumber: true, pins: [[177, -14], [177, -14 - 36 * FT]], runs: [36] });
/** Call after the spec is picked. */
export function brokenFence(kind: FixKind): J.Job {
  const j = J.newJob(); J.layout(j, J.sectionsFor(36)); j.hours = 0; j.holes.forEach(h => { h.depth = 50; h.set = true; }); j.sections.fill(1); j.tops = []; j.gateGap = 0.75;
  if (kind === 'gate') j.holes[0].lean = 2.5; if (kind === 'post') j.holes[FIX.at].lean = 3; if (kind === 'section') j.sections[FIX.at] = 0.4; return j;
}
/** Hold to clear what is broken. True when it is out of the way. */
export function clearIt(f: Fix, j: J.Job, dt: number): boolean {
  if (f.step !== 'clear') return false; f.t += dt; if (f.t < FIXES[f.kind].secs) return false; f.t = 0; f.step = 'work';
  if (f.kind === 'gate') j.gateGap = null; if (f.kind === 'post') Object.assign(j.holes[FIX.at], { set: false, lean: 0, depth: 12 }); if (f.kind === 'section') { j.sections[FIX.at] = 0; j.scraps = 'lawn'; } return true;
}
/** One careful job each: score out of 100. */
export function scoreFix(f: Fix, j: J.Job): { score: number; notes: string[] } {
  const notes: string[] = []; let score = 100; const off = (n: number, t: string) => { score -= n; notes.push(t); }, h = j.holes[f.kind === 'gate' ? 0 : FIX.at];
  if (f.kind === 'post' && h.depth < DIG.frost) off(30, 'The new post is above the 48 in frost line'); if (f.kind === 'post' && h.depth > DIG.over) off(5, 'Dug deeper than it needed');
  if (f.kind !== 'section' && !J.isPlumb(h.lean)) off(25, 'The post is out of plumb'); if (f.kind === 'gate' && j.gateGap !== 0.75) off(30, j.gateGap! < 0.75 ? 'The gate is tight and will bind' : 'The latch is barely catching');
  if (f.carHits) off(10 * f.carHits, 'You hit a car on the way'); return { score: Math.max(0, score), notes };
}
export const fixStars = (score: number) => score >= 95 ? 5 : score >= 85 ? 4 : score >= 70 ? 3 : 2;
const SAID = ['', '', 'Still not right.', 'It will do.', 'Quick and tidy.', 'Came when they said and fixed it right.'], NAME = [0, 0, -3, 0, 1, 2];
/** Done. They pay you right there, and a small job still gets talked about. */
export function closeFix(b: Books, f: Fix, j: J.Job) {
  const s = scoreFix(f, j), stars = fixStars(s.score), word = NAME[stars]; f.step = 'done'; b.fixes++; b.lost.push(f.id); post(b, `Paid on the spot, ${f.customer}`, f.price, f.id); b.rep = Math.max(0, Math.min(100, b.rep + word));
  b.reviews.push({ day: b.day, customer: f.customer, stars, text: SAID[stars] }); if (b.reviews.length > 8) b.reviews.shift(); const up = learn(b, f.kind === 'post' ? 'dig' : 'build', 2); return { ...s, stars, word, text: SAID[stars], up, net: f.price - (f.cost ?? FIXES[f.kind].cost) };
}
/** Told them yes and never showed. */
export function dropFix(b: Books, f: Fix) { b.fixes++; b.lost.push(f.id); b.rep = Math.max(0, b.rep - FIX.drop); }
