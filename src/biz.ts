// Running the company: leads and quotes, invoices, the bank, what you own or lease, and who works for you.
// PLACEHOLDERS: every price, wage and rate here is made up. This repo is public, so no real ones go in.
import { DELIVERY, JobSpec, MAT_KEYS, MATS, PER } from './config';
import * as J from './job';

export interface Entry { day: number; what: string; amt: number; job?: string }
export interface Invoice { id: string; customer: string; amt: number; sent: number; due: number; paid: boolean; note?: string }
export interface Books {
  cash: number; day: number; jobs: number;
  mode: 'test' | 'grind'; rep: number; ledger: Entry[]; invoices: Invoice[]; debt: number;
  staff: string[]; assets: string[]; lease: string[]; lost: string[]; won: { id: string; price: number; deposit: number; up?: boolean } | null;
}
export const START = { test: 25000, grind: 1200 };
export const fresh = (mode: Books['mode']) => ({ mode, cash: START[mode], rep: 50, ledger: [] as Entry[], invoices: [] as Invoice[], debt: 0, staff: [] as string[], assets: [] as string[], lease: [] as string[], lost: [] as string[], won: null as Books['won'] });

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
export const TERMS = { deposit: 0.3, holdback: 0.2, lateRush: 0.1, resale: 0.6, stone: 40, overhead: 250 };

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
  const deposit = round(price * TERMS.deposit); b.won = { id: spec.id, price, deposit, ...(spec.grade ? { up: true } : {}) }; post(b, `Deposit, ${spec.customer}`, deposit, spec.id); return true;
}
/** Job is done: the balance becomes an invoice. Nothing comes in until you send it. */
export function bill(b: Books, spec: JobSpec, callback: boolean, late = false) {
  if (!b.won) return null; const slow = late && !!spec.rush, hold = (callback ? round(b.won.price * TERMS.holdback) : 0) + (slow ? round(b.won.price * TERMS.lateRush) : 0);
  const inv: Invoice = { id: spec.id, customer: spec.customer, amt: b.won.price - b.won.deposit - hold, sent: -1, due: -1, paid: false, ...(hold ? { note: `They held back $${hold} ${callback && slow ? 'over the callback and for running late' : callback ? 'over the callback' : 'because the rush job ran late'}.` } : {}) };
  b.invoices.push(inv); b.won = null; return inv;
}
export function send(b: Books, inv: Invoice) { if (inv.sent >= 0) return; inv.sent = b.day; inv.due = b.day + 1 + (hash(inv.id + 'pay') < 0.35 ? 1 : 0); }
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
export function rate(b: Books, score: number, callback: boolean, over = 0) { const d = (callback ? -12 : score >= 95 ? 5 : score >= 85 ? 2 : score >= 70 ? -2 : -6) - (over > 0.1 ? 6 : over > 0 ? 3 : 0); b.rep = Math.max(0, Math.min(100, b.rep + d)); return d; }
/** A bad name means the phone rings less. */
export const leadCount = (rep: number) => rep < 30 ? 2 : 3;
export const wages = (b: Books, hours: number) => Math.round(STAFF.filter(s => b.staff.includes(s.id)).reduce((t, s) => t + s.rate, 0) * hours);
export const repWord = (rep: number) => rep >= 80 ? 'The name people ask for' : rep >= 60 ? 'Well thought of' : rep >= 40 ? 'Nobody knows you yet' : rep >= 20 ? 'People have heard things' : 'Bad name in town';
