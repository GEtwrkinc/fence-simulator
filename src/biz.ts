// Running the company: leads and quotes, invoices, the bank, what you own or lease, and who works for you.
// PLACEHOLDERS: every price, wage and rate here is made up. This repo is public, so no real ones go in.
import { DELIVERY, JobSpec, MAT_KEYS, MATS, PER } from './config';
import * as J from './job';

export interface Entry { day: number; what: string; amt: number; job?: string }
export interface Invoice { id: string; customer: string; amt: number; sent: number; due: number; paid: boolean; note?: string; net?: number }
export interface Review { day: number; customer: string; stars: number; text: string }
export type Skill = 'dig' | 'build' | 'sell';
export interface Books {
  cash: number; day: number; jobs: number;
  mode: 'test' | 'grind'; rep: number; ledger: Entry[]; invoices: Invoice[]; debt: number;
  staff: string[]; assets: string[]; lease: string[]; lost: string[]; won: { id: string; price: number; deposit: number; up?: boolean; spec?: JobSpec; co?: boolean } | null;
  skills: Record<Skill, number>; wear: Record<string, number>; reviews: Review[]; garage: number;
}
export const START = { test: 25000, grind: 1200 };
export const fresh = (mode: Books['mode']) => ({ mode, cash: START[mode], rep: 50, ledger: [] as Entry[], invoices: [] as Invoice[], debt: 0, staff: [] as string[], assets: [] as string[], lease: [] as string[], lost: [] as string[], won: null as Books['won'], skills: { dig: 0, build: 0, sell: 0 } as Record<Skill, number>, wear: (mode === 'grind' ? { dino: 55 } : {}) as Record<string, number>, reviews: [] as Review[], garage: -1 });

/** The big stuff. Buy it, lease it for one job, or sell it back for a bit over half. The beat-up '03 and the dump trailer are yours from the start. */
export const ASSETS = [
  { id: 'build', name: 'Build trailer', the: 'the build trailer', note: 'Compressor, nailer and chop saw. No building without one.', price: 4000, lease: 60 },
  { id: 'mammoth', name: 'Mammoth', the: 'the Mammoth', note: 'Augers the holes and pulls old posts. Without it you dig by hand and cannot pull posts set in concrete.', price: 12000, lease: 150 },
  { id: 'yacht', name: 'The Yacht', the: 'the Yacht', note: 'Pulls a trailer like nothing is back there.', price: 9000, lease: 120 },
  { id: '19', name: 'The 19', the: 'the 19', note: 'Newest truck. Quick.', price: 14000, lease: 160 },
];
export const STAFF = [
  { id: 'labourer', name: 'Labourer', note: 'Runs the dirt on dig day and feeds you boards on build day.', rate: 18 },
  { id: 'carpenter', name: 'Carpenter', note: 'Sections go up a third faster.', rate: 28 },
];
export const BANK = { base: 3000, perJob: 500, max: 15000, rate: 0.01, overdraft: 0.03, chunk: 1000 };
export const TERMS = { deposit: 0.3, holdback: 0.2, lateRush: 0.1, resale: 0.6, stone: 40, overhead: 250, builderNet: 3, builderCut: 0.92, rock: 80, rockHours: 0.75 };

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return ((h >>> 0) % 10000) / 10000; };
const round = (n: number, to = 10) => Math.round(n / to) * to;

/** Always summer. Some days it is just hot, and some days it rains. */
export type Sky = 'sun' | 'heat' | 'rain';
export const WEATHER: Record<Sky, { name: string; note: string; dig: number; hours: number }> = {
  sun: { name: 'Sunny', note: 'Good day for it.', dig: 1, hours: 1 },
  heat: { name: 'Heat wave', note: 'Everybody slows down. The work takes a fifth longer.', dig: 1, hours: 1.2 },
  rain: { name: 'Rain', note: 'Mud. Digging is slow and the work takes a third longer.', dig: 0.7, hours: 1.35 },
};
export const weatherOf = (day: number): Sky => { const h = hash('sky' + day); return day === 0 || h < 0.58 ? 'sun' : h < 0.76 ? 'heat' : 'rain'; };

/** Money in or out, written in the books. Cash can go below zero: that is the overdraft, and it costs more than the line of credit. */
export function post(b: Books, what: string, amt: number, job?: string) { if (!amt) return; b.cash += amt; b.ledger.push({ day: b.day, what, amt, ...(job ? { job } : {}) }); if (b.ledger.length > 80) b.ledger.splice(0, b.ledger.length - 80); }
export const has = (b: Books, id: string) => id === 'dino' || b.mode === 'test' || b.assets.includes(id) || b.lease.includes(id);
export const jobNet = (b: Books, job: string) => b.ledger.filter(e => e.job === job).reduce((t, e) => t + e.amt, 0);

/** Who is calling. Nobody tells you their budget, but how they found you is a hint. */
export function lead(spec: JobSpec, rep: number) {
  const h = hash(spec.id + 'who'), k = hash(spec.id + 'max'), lift = (rep - 50) / 250;
  const who = h < 0.3 ? { tip: 'Getting three quotes. Price matters.', lo: 0.86, hi: 1.02, slow: 1 } : h < 0.75 ? { tip: 'Wants it done right.', lo: 1, hi: 1.2, slow: 0 } : { tip: 'A neighbour gave them your name.', lo: 1.12, hi: 1.38, slow: 0 };
  return { fair: spec.payout, shopper: h < 0.3, tip: who.tip, max: round(spec.payout * (who.lo + (who.hi - who.lo) * k + lift)), slow: who.slow };
}
export const QUOTES: [string, number][] = [['Sharpen the pencil', 0.9], ['Fair price', 1], ['Good money', 1.15], ['Swing for it', 1.3]];
export const quotePrice = (spec: JobSpec, mult: number) => round(spec.payout * mult);
/** What the job costs you in material, stone and delivery, before wages and leases. Call it after the job is picked. */
export function estimate(spec: JobSpec) { const t = J.takeoff(spec.actualFt); return round(MAT_KEYS.reduce((s, m) => s + t[m] * MATS[m].price, 0) + Math.ceil(J.postsAt(spec.actualFt).length / PER.postsPerYard) * TERMS.stone + (spec.yardLumber ? 0 : DELIVERY.fee)); }
/** Hand in a price. Win it and the deposit lands the same day. */
export function quote(b: Books, spec: JobSpec, price: number): boolean {
  if (price > lead(spec, b.rep).max) { b.lost.push(spec.id); return false; }
  sign(b, spec, price); return true;
}
/** The job is yours at this price. A builder on account pays nothing down. */
export function sign(b: Books, spec: JobSpec, price: number) { const deposit = spec.acct ? 0 : round(price * TERMS.deposit); b.won = { id: spec.id, price, deposit, spec: { ...spec }, ...(spec.grade ? { up: true } : {}) }; post(b, `Deposit, ${spec.customer}`, deposit, spec.id); }
/** Job is done: the balance becomes an invoice. Nothing comes in until you send it. */
export function bill(b: Books, spec: JobSpec, callback: boolean, late = false) {
  if (!b.won) return null; const slow = late && !!spec.rush, hold = (callback ? round(b.won.price * TERMS.holdback) : 0) + (slow ? round(b.won.price * TERMS.lateRush) : 0);
  const inv: Invoice = { id: spec.id, customer: spec.customer, amt: b.won.price - b.won.deposit - hold, sent: -1, due: -1, paid: false, ...(spec.acct ? { net: TERMS.builderNet } : {}), ...(hold ? { note: `They held back $${hold} ${callback && slow ? 'over the callback and for running late' : callback ? 'over the callback' : 'because the rush job ran late'}.` } : {}) };
  b.invoices.push(inv); b.won = null; return inv;
}
export function send(b: Books, inv: Invoice) { if (inv.sent >= 0) return; inv.sent = b.day; inv.due = b.day + (inv.net ?? 1 + (hash(inv.id + 'pay') < 0.35 ? 1 : 0)); }
export const creditLimit = (b: Books) => Math.min(BANK.max, BANK.base + b.jobs * BANK.perJob);
export function borrow(b: Books) { if (b.debt + BANK.chunk > creditLimit(b)) return false; b.debt += BANK.chunk; post(b, 'Line of credit, drawn', BANK.chunk); return true; }
export function repay(b: Books) { const n = Math.min(BANK.chunk, b.debt, Math.max(0, b.cash)); if (n <= 0) return false; b.debt -= n; post(b, 'Line of credit, paid down', -n); return true; }
/** A new morning: the overhead comes out whether you worked or not, sent invoices that are due get paid, the bank takes its interest, and one-job leases are over. */
export function morning(b: Books) {
  const paid: Invoice[] = []; post(b, 'Overhead: insurance, truck and yard', -TERMS.overhead);
  for (const i of b.invoices) if (!i.paid && i.sent >= 0 && b.day >= i.due) { i.paid = true; post(b, `Paid, ${i.customer}`, i.amt, i.id); paid.push(i); }
  b.invoices = b.invoices.filter(i => !i.paid);
  if (b.debt > 0) post(b, 'Interest, line of credit', -Math.ceil(b.debt * BANK.rate));
  if (b.cash < 0) post(b, 'Overdraft charge', -Math.ceil(-b.cash * BANK.overdraft));
  b.lease = []; b.lost = []; return paid;
}
/** Word gets around. A clean job lifts what people will pay you; a callback costs you the street. */
/** `over` is how far past the promised hours the job ran, as a fraction. */
export function rate(b: Books, score: number, callback: boolean, over = 0, fussy = 0) { const d = STARS[stars(score, callback, over, fussy)]; b.rep = Math.max(0, Math.min(100, b.rep + d)); return d; }
/** One to five stars. A fussy customer wants five more points for the same star; an easy one lets five go. Running late costs a star, very late two. */
export const stars = (score: number, callback: boolean, over = 0, fussy = 0) => callback ? 1 : Math.max(1, (score >= Math.min(100, 95 + fussy) ? 5 : score >= 85 + fussy ? 4 : score >= 70 + fussy ? 3 : 2) - (over > 0.1 ? 2 : over > 0 ? 1 : 0));
const STARS = [0, -12, -6, -2, 2, 5];
/** What kind of customer this is. You only get a hint before you sign. */
export function mood(spec: JobSpec) { const h = hash(spec.id + 'mood'); return spec.acct ? { fussy: 0, hint: 'A builder. Fixed price, no haggling, and they pay slow.' } : h < 0.25 ? { fussy: 5, hint: 'Fussy. They will go over it with a level.' } : h < 0.6 ? { fussy: -5, hint: 'Easy to deal with.' } : { fussy: 0, hint: '' }; }
const SAID = ['', 'Had to call them back to fix it. Would not hire again.', 'Not happy with how it turned out.', 'It is a fence. It is fine.', 'Good fence, good people.', 'Best fence on the street. Call them.'];
/** The customer has their say, and the town reads it. */
export function review(b: Books, spec: JobSpec, score: number, callback: boolean, over = 0) {
  const n = stars(score, callback, over, mood(spec).fussy), r: Review = { day: b.day, customer: spec.customer, stars: n, text: over > 0 && n < 5 && !callback ? `${SAID[n]} Took longer than they said.` : SAID[n] };
  b.reviews.push(r); if (b.reviews.length > 8) b.reviews.shift(); return r;
}
export const starAvg = (b: Books) => b.reviews.length ? Math.round(b.reviews.reduce((t, r) => t + r.stars, 0) / b.reviews.length * 10) / 10 : 0;

/** You get better at what you do. Five levels each, and each level is worth a bit of speed or a sharper read on a customer. */
export const SKILLS: Record<Skill, { name: string; note: string }> = { dig: { name: 'Digging', note: 'Holes go down faster.' }, build: { name: 'Carpentry', note: 'Sections go up faster.' }, sell: { name: 'Selling', note: 'You read what a customer will pay.' } };
export const LEVELS = [0, 20, 50, 100, 170, 260], PER_LEVEL = 0.06;
export const levelOf = (pts: number) => LEVELS.filter(n => pts >= n).length - 1;
export const skillMult = (b: Books, s: Skill) => 1 + PER_LEVEL * levelOf(b.skills[s]);
/** Returns true when that pushed you up a level. */
export function learn(b: Books, s: Skill, pts: number) { const l = levelOf(b.skills[s]); b.skills[s] += pts; return levelOf(b.skills[s]) > l; }
/** Your guess at the most this customer will pay. Nothing until you have sold a few; tighter the better you get. */
export function read(b: Books, spec: JobSpec): [number, number] | null {
  const l = levelOf(b.skills.sell); if (!l) return null;
  const w = [0, 0.2, 0.15, 0.1, 0.06, 0.03][l], max = lead(spec, b.rep).max, c = 1 + (hash(spec.id + 'read') - 0.5) * w * 0.8;
  return [round(max * (c - w / 2)), round(max * (c + w / 2))];
}

/** Trucks and the Mammoth wear out. Service them, or one morning the truck does not start. Leased gear is somebody else's problem. */
export const WEAR = { truck: 9, mammoth: 12, low: 40, chance: 0.5, service: 150, teeth: 120, repair: 650, lostHours: 2 };
export const condition = (b: Books, id: string) => b.lease.includes(id) ? 100 : b.wear[id] ?? 100;
export const conditionWord = (n: number) => n >= 70 ? 'Runs fine' : n >= WEAR.low ? 'Getting tired' : 'On borrowed time';
export function wearOut(b: Books, id: string, n: number) { if (!b.lease.includes(id)) b.wear[id] = Math.max(0, condition(b, id) - n); }
export const serviceCost = (id: string) => id === 'mammoth' ? WEAR.teeth : WEAR.service;
export function service(b: Books, id: string, the: string) { post(b, id === 'mammoth' ? 'New auger teeth and a service' : `Serviced ${the}`, -serviceCost(id)); b.wear[id] = 100; }
/** Dull teeth dig slow. */
export const augerMult = (b: Books) => { const c = condition(b, 'mammoth'); return c >= 70 ? 1 : c >= WEAR.low ? 0.85 : 0.6; };
/** A worn-out truck may not start. The garage takes the morning and a real bite of your money. */
export function breakdown(b: Books, id: string) { if (condition(b, id) >= WEAR.low || hash('bd' + b.day + id) >= WEAR.chance) return false; post(b, 'Tow and repair, the truck would not start', -WEAR.repair); b.wear[id] = 70; b.garage = b.day; return true; }

/** A builder you have a name with sends steady work: fixed price, nothing down, paid slow. */
export const BUILDER = 'Ridgeline Homes';
export function builderJob(day: number, rep: number, board: (seed: number) => JobSpec[]): JobSpec | null {
  if (rep < 60 || hash('bld' + day) >= 0.6) return null;
  const j = board(day + 5000)[hash('bk' + day) < 0.5 ? 1 : 2], { rush: _r, ...rest } = j; void _r;
  return { ...rest, id: `${day}-b`, customer: BUILDER, acct: true, saidFt: j.actualFt, blurb: `New house, fence goes in before they move in. ${j.blurb.replace('Rush job: tight hours, and it pays for it. ', '')}`, payout: round(Math.round(j.actualFt * 0.5) * 100 * TERMS.builderCut + (j.runs.length - 1) * 200), budgetHours: Math.round(j.budgetHours / (j.rush ? 0.9 : 1)) };
}
/** Rock in the holes is extra. You get to ask once per signed job, even if you start it over, so ask when you know how many. A price shopper says no. */
export function changeOrder(b: Books, spec: JobSpec, holes: number) { if (!b.won || b.won.co) return 0; b.won.co = true; if (lead(spec, b.rep).shopper) return 0; const n = holes * TERMS.rock; b.won.price += n; return n; }
/** A bad name means the phone rings less. */
export const leadCount = (rep: number) => rep < 30 ? 2 : 3;
export const wages = (b: Books, hours: number) => Math.round(STAFF.filter(s => b.staff.includes(s.id)).reduce((t, s) => t + s.rate, 0) * hours);
export const repWord = (rep: number) => rep >= 80 ? 'The name people ask for' : rep >= 60 ? 'Well thought of' : rep >= 40 ? 'Nobody knows you yet' : rep >= 20 ? 'People have heard things' : 'Bad name in town';
