// Pool fences: harder work that a good name brings in. Same fences, tighter rules, and an inspector before you get paid. No graphics in here.
// PLACEHOLDERS: the measurements, fees and prices are made up for the game. They are not a real pool code.
import { JobSpec, KINDS, fenceName } from './config';
import type { Job, Pool } from './job';

export const POOL = { rep: 70, chance: 0.4, price: 1.1, flat: 200, hours: 3, kit: 70, under: 4, latch: 54, fee: 75, wait: 0.5, turn: 0.05 };
export const LATCHES = [42, 50, 56], HEIGHTS = [1, 2, 3, 4];
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; return ((h >>> 0) % 10000) / 10000; };
export const RULES = [`No more than ${POOL.under} in under the fence, and that means at the low spot`, `Latch release ${POOL.latch} in up or higher, where a kid cannot reach`, 'The gate shuts and latches by itself, every time', '3/4 in gap at the gate, so the latch catches'];

/** People with pools ask around first. Nobody with a middling name gets the call. */
export function poolJob(day: number, rep: number, board: (seed: number) => JobSpec[]): JobSpec | null {
  if (rep < POOL.rep || hash('pool' + day) >= POOL.chance) return null;
  const { rush, ...j } = board(day + 7000)[hash('size' + day) < 0.6 ? 1 : 2], low = j.kind === 'picket', base = j.payout / (rush ? 1.15 : 1) / (low ? KINDS.picket.price : 1); // a picket is too low for a pool
  if (low) { delete j.kind; j.fence = fenceName('board'); }
  return { ...j, id: `${day}-p`, pool: true, blurb: `Pool going in. It has to pass inspection. ${j.blurb.replace('Rush job: tight hours, and it pays for it. ', '')}`, payout: Math.round((base * POOL.price + POOL.flat) / 10) * 10, budgetHours: Math.round(j.budgetHours / (rush ? 0.9 : 1)) + POOL.hours };
}
/** How far the ground drops between the high spot and the low spot, in inches. */
export const dip = (id: string) => 1 + Math.floor(hash(id + 'dip') * 3);
/** Quarter turns on the spring before this gate shuts itself. Every gate hangs a bit different. */
export const spring = (id: string) => 2 + Math.floor(hash(id + 'spring') * 4);
/** Open it, let it go and watch. */
export const swing = (id: string, turns: number): 'short' | 'good' | 'slams' => turns < spring(id) ? 'short' : turns > spring(id) ? 'slams' : 'good';
export function setHeight(j: Job, inches: number) { const p = j.pool; if (!p || p.gap !== null) return; p.gap = inches; p.low = Math.max(0, POOL.under - dip(j.jobId) - inches); }
export function wind(j: Job, by: number) { const p = j.pool!; p.turns = Math.max(0, p.turns + by); j.hours += POOL.turn; }

export interface Fault { text: string; fix: string; hours: number; cost: number; mend: (p: Pool) => void }
/** What the inspector writes up. */
export function faults(j: Job): Fault[] {
  const p = j.pool; if (!p) return []; const L: Fault[] = [], under = (p.gap ?? 0) + dip(j.jobId), sw = swing(j.jobId, p.turns);
  if (under > POOL.under) L.push({ text: `${under} in under the fence at the low spot. The most you get is ${POOL.under}.`, fix: 'Kick board along the bottom', hours: 1, cost: 60, mend: q => { q.gap = POOL.under - dip(j.jobId); } });
  if ((p.latch ?? 0) < POOL.latch) L.push({ text: `The latch release is at ${p.latch ?? 0} in. It has to be ${POOL.latch} or higher.`, fix: 'Move the latch up', hours: 0.5, cost: 0, mend: q => { q.latch = LATCHES[2]; } });
  if (sw !== 'good') L.push({ text: sw === 'short' ? 'The gate does not shut itself.' : 'The gate slams so hard it bounces back open.', fix: 'Set the spring right', hours: 0.25, cost: 0, mend: q => { q.turns = spring(j.jobId); } });
  if (j.gateGap !== 0.75) L.push({ text: 'The latch does not line up. The gap at the gate is wrong.', fix: 'Hang the gate over', hours: 0.75, cost: 0, mend: () => { j.gateGap = 0.75; } });
  return L;
}
/** The inspector goes over it. Pass and you can walk the customer through. */
export function visit(j: Job): Fault[] { const f = faults(j); if (j.pool) { if (f.length) j.pool.fails = 1; else j.pool.passed = true; } return f; }
/** Fix what got written up and have them back. Returns what it costs. */
export function redo(j: Job): number { const f = faults(j); f.forEach(x => { j.hours += x.hours; x.mend(j.pool!); }); j.hours += POOL.wait; j.pool!.passed = true; return POOL.fee + f.reduce((t, x) => t + x.cost, 0); }
/** Odds a crew on its own gets written up, skill 1 to 5, if nobody told them how the gate goes. */
export const CREW_FAIL = [0, 0.9, 0.7, 0.4, 0.15, 0.05];
export const crewFails = (id: string, skill: number) => hash(id + 'crew') < CREW_FAIL[Math.max(1, Math.min(5, Math.round(skill)))];
