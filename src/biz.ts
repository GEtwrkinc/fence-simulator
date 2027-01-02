// Running the company: leads and quotes, invoices, the bank, what you own or lease, and who works for you.
// PLACEHOLDERS: every price, wage and rate here is made up. This repo is public, so no real ones go in.
import { DELIVERY, fencePrice, KINDS, JobSpec, MAT_KEYS, MATS, MARKET, PAY, PER, Nails } from './config';
import * as J from './job';
import { POOL } from './pool';
import type { Topic } from './phone';
import { Account, acct, dayOne, fenceDone, fenceDropped } from './account';
import { Done, putUp } from './town';
import { fitWorth, seen } from './fitout';


export interface Entry { day: number; what: string; amt: number; job?: string }
export interface Invoice { id: string; customer: string; amt: number; sent: number; due: number; paid: boolean; note?: string; net?: number }
export interface Review { day: number; customer: string; stars: number; text: string }
export type Skill = 'dig' | 'build' | 'sell';
/** A job you have sold and still have to do. `job` is how it stood when you punched out on dig day; until then nothing is in the ground. */
export interface Signed { id: string; price: number; deposit: number; spec: JobSpec; due: number; co?: boolean; job?: J.Job; bought?: { mats: J.Bed; cost: number }; kit?: boolean; nails?: Nails; crew?: boolean; away?: Away; asked?: Topic[]; dug?: Pick<Away, 'mine' | 'skill' | 'short' | 'adj' | 'flop' | 'add'> } // `dug` is how the job stood the last time a crew was on it
/** Employees running a job without you: who went, hours into the part they are on, and how good the work is so far. `mine` means you dug it. */
export interface Away { crew: string[]; hours: number; total: number; skill: number; mine: boolean; half?: boolean; taped?: boolean; short?: boolean;
  call?: Topic; asked?: Topic[]; // on the phone now, and what they have already asked
  adj?: number; add?: number; flop?: boolean; late?: boolean; // what your answers did: points, hours on this part, a sure callback, staying late tonight
  shallow?: boolean; off?: boolean; gas?: boolean; pool?: 'ok' | 'low' }
export interface Books {
  cash: number; day: number; jobs: number;
  mode: 'test' | 'grind'; rep: number; ledger: Entry[]; invoices: Invoice[]; debt: number;
  staff: Hand[]; gone: string[]; goals: Record<string, number>; passed: string[]; bailed: boolean; assets: string[]; lease: string[]; lost: string[]; signed: Signed[];
  skills: Record<Skill, number>; wear: Record<string, number>; reviews: Review[]; garage: number; fixes: number; used: Record<string, number>; loan: string[]; age: Record<string, number>; shop?: boolean; news: { day: number; text: string }[]; pools?: number; acct?: Account; ups?: string[]; terms?: Term[]; finish?: { day: number; jobs: number }; past?: Past[]; fit?: Record<string, string[]>; brand?: { name: string; color: number };
  work?: Done[]; // every fence still standing around town. It outlives the company
}
/** A company that reached every goal: how many days and jobs it took, and on what terms. */
export interface Past { days: number; jobs: number; terms: Term[] }
export type Term = 'cheap' | 'dear' | 'slow';
/** Harder terms for a second company. Never all three: in test runs careful work on small jobs never earned the shop, and sloppy work went broke. */
export const HARDER: { id: Term; name: string; note: string }[] = [
  { id: 'cheap', name: 'Cheap town', note: 'Every job pays 15% less.' },
  { id: 'dear', name: 'Dear town', note: 'The overhead is $100 a day higher.' },
  { id: 'slow', name: 'Slow payers', note: 'Every invoice lands three days later.' },
];
export const HARD = { pay: 0.85, overhead: 100, days: 3, most: 2 };
/** Testing ignores the terms. */
export const on = (b: Books, t: Term) => b.mode === 'grind' && !!b.terms?.includes(t);
export const termsLine = (t: Term[] = []) => t.length ? HARDER.filter(x => t.includes(x.id)).map(x => x.name).join(' and ') : 'Normal terms';
/** What jobs pay in this town. Call it before the board is dealt. */
export function setTown(b: Books) { PAY.mult = on(b, 'cheap') ? HARD.pay : 1; }
/** A whole new company. Only the record of the ones you finished and the name on the door carry over. */
export function startOver(b: Books, mode: Books['mode'], terms: Term[] = []) { delete b.shop; delete b.ups; delete b.acct; delete b.pools; delete b.finish; delete b.terms; delete b.fit; Object.assign(b, fresh(mode), { day: 0, jobs: 0 }); if (terms.length) b.terms = terms.slice(0, HARD.most); setTown(b); }
/** Every goal is done: write it down and go again with the odds against you. */
export function retire(b: Books, terms: Term[]): boolean { if (!allDone(b) || !terms.length || terms.length > HARD.most) return false; const f = b.finish ?? { day: b.day, jobs: b.jobs }; b.past = [...(b.past ?? []), { days: f.day + 1, jobs: f.jobs, terms: b.terms ?? [] }].slice(-8); startOver(b, 'grind', terms); return true; }
export const START = { test: 25000, grind: 1200 };
export const fresh = (mode: Books['mode']) => ({ mode, cash: START[mode], rep: 50, ledger: [] as Entry[], invoices: [] as Invoice[], debt: 0, staff: [] as Hand[], gone: [] as string[], goals: {} as Record<string, number>, passed: [] as string[], bailed: false, assets: [] as string[], lease: [] as string[], lost: [] as string[], signed: [] as Signed[], skills: { dig: 0, build: 0, sell: 0 } as Record<Skill, number>, wear: (mode === 'grind' ? { dino: 55 } : {}) as Record<string, number>, reviews: [] as Review[], garage: -1, fixes: 0, used: {} as Record<string, number>, loan: [] as string[], age: {} as Record<string, number>, news: [] as Books['news'] });

/** The big stuff. Buy it, lease it by the day, or sell it back for a bit over half. The beat-up '03 and the dump trailer are yours from the start. */
export const ASSETS = [
  { id: 'build', name: 'Build trailer', the: 'the build trailer', note: 'Compressor, nailer and chop saw. No wood fence goes up without one. Chain link does not need it.', price: 2600, lease: 95 },
  { id: 'mammoth', name: 'Mammoth', the: 'the Mammoth', note: 'Augers the holes and pulls old posts. Without it you do both by hand, and posts set in concrete are slow.', price: 6200, lease: 200 },
  { id: 'yacht', name: 'The Yacht', the: 'the Yacht', note: 'Pulls a trailer like nothing is back there, and people will pay a bit more when you own it.', price: 6000, lease: 110 },
  { id: '19', name: 'The 19', the: 'the 19', note: 'Newest truck. Quick, and people will pay more when you own it.', price: 10000, lease: 180 },
];
/** The last big thing to save for. No more renting a yard. `keep` is what owned gear costs a day to insure, as a share of its price new. */
export const SHOP = { price: 25000, saves: 75, keep: 0.003 };
/** What you can add to the shop once you own one. Each costs a bit more a day to keep. They go with the shop if you sell it. */
export const UPGRADES = [
  { id: 'loaded', name: 'Loaded the night before', the: 'a loading bay', note: 'The sand, stone and everything the yard has for a customer\'s job is loaded when you start. You still pay for it. Go by the customer\'s number and it loads for that number.', price: 4000, keep: 10 },
  { id: 'tools', name: 'Tools for your crew', the: 'tools for your crew', note: 'People working without you take your second set, not a lease. It covers one job a day.', price: 5000, keep: 15 },
  { id: 'people', name: 'Room for more people', the: 'room for more people', note: 'A second labourer and a second carpenter. Only one of each works with you. Send the others out or they quit.', price: 6000, keep: 25 },
];
/** Testing has the people and the tools from the start. Loading stays by hand there, so there is something to test. */
export const up = (b: Books, id: string) => !!b.ups?.includes(id) || (b.mode === 'test' && id !== 'loaded');
export function buyUp(b: Books, id: string) { const u = UPGRADES.find(x => x.id === id)!; if (!b.shop || b.ups?.includes(id) || b.cash < u.price) return false; b.ups = [...(b.ups ?? []), id]; post(b, `Shop: ${u.name.toLowerCase()}`, -u.price); return true; }
/** What the shop and everything in it sells for. */
export const shopWorth = (b: Books) => Math.round((SHOP.price + UPGRADES.reduce((t, u) => t + (b.ups?.includes(u.id) ? u.price : 0), 0)) * TERMS.resale);
/** Too many people to go back to the yard. Somebody has to go before the shop does. */
export const crowded = (b: Books) => (Object.keys(ROLES) as J.Mate['role'][]).some(r => b.staff.filter(s => s.role === r).length > 1);
/** What a day costs before you lift a tool. The more you own, the more there is to insure. */
export const overhead = (b: Books) => TERMS.overhead + (on(b, 'dear') ? HARD.overhead : 0) - (b.shop ? SHOP.saves : 0) + UPGRADES.reduce((t, u) => t + (b.ups?.includes(u.id) ? u.keep : 0), 0) + (b.mode === 'grind' ? ASSETS.reduce((t, a) => t + (b.assets.includes(a.id) ? Math.round(a.price * SHOP.keep) : 0), 0) : 0);
export function buyShop(b: Books) { if (b.shop || b.mode !== 'grind' || b.cash < SHOP.price) return false; b.shop = true; post(b, 'Bought a shop of your own', -SHOP.price); return true; }
export function sellShop(b: Books) { if (!b.shop || crowded(b)) return false; const n = shopWorth(b); delete b.shop; delete b.ups; post(b, 'Sold the shop', n); return true; }
export const ROLES: Record<J.Mate['role'], { name: string; note: string; rate: number }> = {
  labourer: { name: 'Labourer', note: 'Best on dirt and feeding boards. Will dig, and can set posts or nail a step slower.', rate: 14 },
  carpenter: { name: 'Carpenter', note: 'Best on setting posts and nailing. Will dig and haul too.', rate: 21 },
};
/** One person on the payroll. `sure` is the chance they turn up in the morning, and nobody tells you that number. */
export interface Hand extends J.Mate { rate: number; want: number; sure: number; jobs: number; missed: number; missDay?: number; sore: number; off?: boolean; went?: boolean } // `went` is out on a job without you since your last one
export const BANK = { base: 3000, perJob: 500, max: 15000, rate: 0.01, overdraft: 0.03, chunk: 1000, odMax: 40, floor: 1500, bail: 3000 };
export const TERMS = { deposit: 0.3, holdback: 0.2, rough: [0, 0, 0.15, 0.08, 0, 0], late: 0.05, lateRush: 0.1, lateMax: 0.3, patience: 3, resale: 0.6, stone: 40, overhead: 150, upsell: 0.65, dayHours: 12, early: 0.2, builderNet: 3, builderCut: 0.92, subCut: 0.4, rock: 80, rockHours: 0.75, crewDate: 1.12 };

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

/** What lumber and steel cost today next to normal. It drifts over a week or so, from about a fifth under to nearly a third over. */
export function marketOf(day: number, stuff: keyof typeof MARKET): number {
  const gap = 5, at = (k: number) => k === 0 ? 1 : 0.8 + 0.5 * hash(`${stuff} market ${k}`), k = Math.floor(day / gap), t = (day % gap) / gap, e = t * t * (3 - 2 * t); return Math.round((at(k) + (at(k + 1) - at(k)) * e) * 100) / 100;
}
/** Set before a job is picked, so everything prices off today. */
export function openMarket(day: number) { MARKET.wood = marketOf(day, 'wood'); MARKET.steel = marketOf(day, 'steel'); }
export function marketLine(day: number, stuff: keyof typeof MARKET): string {
  const p = Math.round((marketOf(day, stuff) - 1) * 100), d = day ? marketOf(day, stuff) - marketOf(day - 1, stuff) : 0;
  return `${stuff === 'wood' ? 'Lumber' : 'Steel'} is ${p > 1 ? `${p}% over normal` : p < -1 ? `${-p}% under normal` : 'about normal'}${d > 0.015 ? ' and climbing' : d < -0.015 ? ' and coming down' : ''}.`;
}
/** Buy the lumber for a signed job before you start it. The yard only has room for one job's worth at a time. */
export const roomInYard = (b: Books) => !b.signed.some(s => s.bought && !s.job && !s.away && !s.spec.sub); // a crew that is out took theirs along
export function buyAhead(b: Books, s: Signed, mats: J.Bed): boolean { const cost = J.orderCost(mats) + DELIVERY.fee; if (s.bought || s.job || !roomInYard(b) || !canSpend(b, cost)) return false; s.bought = { mats: { ...mats }, cost }; post(b, `Lumber bought ahead, ${s.spec.customer}`, -cost, s.id); return true; }

/** Money in or out, written in the books. Cash can go below zero: that is the overdraft, and it costs more than the line of credit. */
export function post(b: Books, what: string, amt: number, job?: string) { if (!amt) return; b.cash += amt; b.ledger.push({ day: b.day, what, amt, ...(job ? { job } : {}) }); if (b.ledger.length > 240) b.ledger.splice(0, b.ledger.length - 240); }
export const has = (b: Books, id: string) => id === 'dino' || b.mode === 'test' || b.assets.includes(id) || b.lease.includes(id) || b.loan.includes(id);
export const jobNet = (b: Books, job: string) => b.ledger.filter(e => e.job === job).reduce((t, e) => t + e.amt, 0);

/** Who is calling. Nobody tells you their budget, but how they found you is a hint. */
export function lead(spec: JobSpec, rep: number) {
  const h = hash(spec.id + 'who'), k = hash(spec.id + 'max'), lift = (rep - 50) / 400;
  const who = h < 0.3 ? { tip: 'Getting three quotes. Price matters.', lo: 0.86, hi: 1.02, slow: 1 } : h < 0.75 ? { tip: 'Wants it done right.', lo: 1, hi: 1.2, slow: 0 } : { tip: 'A neighbour gave them your name.', lo: 1.1, hi: 1.35, slow: 0 };
  return { fair: spec.payout, shopper: h < 0.3, tip: who.tip, max: round(spec.payout * (who.lo + (who.hi - who.lo) * k + lift)), slow: who.slow };
}
export const QUOTES: [string, number][] = [['Sharpen the pencil', 0.9], ['Fair price', 1], ['Good money', 1.15], ['Swing for it', 1.3]];
export const quotePrice = (spec: JobSpec, mult: number) => round(spec.payout * mult);
/** What the job costs you in material, stone and delivery, before wages and leases. Call it after the job is picked. */
export function estimate(spec: JobSpec) { const t = J.takeoff(spec.actualFt); return round(MAT_KEYS.reduce((s, m) => s + t[m] * MATS[m].price, 0) + Math.ceil(J.postsAt(spec.actualFt).length / PER.postsPerYard) * TERMS.stone + (spec.yardLumber ? 0 : DELIVERY.fee) + (spec.pool ? POOL.kit : 0)); }

// ---------- the schedule ----------
/** Days of work in a job for one person, and never less than a dig day and a build day. */
export const workDays = (spec: JobSpec) => Math.max(2, Math.ceil(spec.budgetHours / TERMS.dayHours));
export interface Promise { name: string; days: number; price: number }
/** When you say it will be done. A tight date is worth a bit more to them, a loose one a bit less. A rush job and a builder do not give you a choice. */
/** With people on the payroll you can also promise a longer job for tomorrow: dig it today, build it when the concrete is hard. That is worth real money to them, and being late costs double. One person can do a two-day job that fast, so nobody pays extra for it there. */
export function promises(spec: JobSpec, hands = 0): Promise[] {
  const w = workDays(spec); if (spec.acct) return [{ name: 'Their date', days: w + 5, price: 1 }]; if (spec.rush) return [{ name: 'Rush', days: w + 1, price: 1 }];
  return [{ name: 'Normal', days: w + 3, price: 1 }, { name: 'Tight', days: w, price: 1.03 }, { name: 'Loose', days: w + 5, price: 0.95 }, ...(hands && w > 2 ? [{ name: 'Crew', days: 1, price: TERMS.crewDate }] : [])];
}
export const deal = (b: Books, id: string) => b.signed.find(s => s.id === id);
/** One signed job to a street. There is only the one lot on each. */
export const streetFree = (b: Books, spec: JobSpec) => !b.signed.some(s => s.spec.lot === spec.lot);
/** Days past the promise, if it got finished today. */
export const daysLate = (b: Books, id: string) => Math.max(0, b.day - (deal(b, id)?.due ?? Infinity));
/** Nobody waits forever. If you are well past the day and have not dug a hole, they want the deposit back. `busy` is the job you are on right now. */
export function dropped(b: Books, busy = ''): Signed[] { const out = b.signed.filter(s => !s.job && !s.away && s.id !== busy && daysLate(b, s.id) >= TERMS.patience); out.forEach(s => walkAway(b, s.id)); return out; }

/** Hand in a price. Win it and the deposit lands the same day. */
export function quote(b: Books, spec: JobSpec, price: number, when = promises(spec)[0]): boolean {
  if (price > Math.round(ceiling(b, spec) * when.price)) { b.lost.push(spec.id); return false; }
  sign(b, spec, price, when); return true;
}
/** The job is yours at this price, for this date. A builder on account pays nothing down. */
export function sign(b: Books, spec: JobSpec, price: number, when = promises(spec)[0]): Signed { const deposit = spec.acct ? 0 : round(price * TERMS.deposit), s: Signed = { id: spec.id, price, deposit, due: b.day + when.days, spec: { ...spec }, ...(when.name === 'Crew' ? { crew: true } : {}) }; if (spec.sub) s.bought = { mats: J.lumberFor(spec.actualFt), cost: 0 }; b.signed.push(s); post(b, `Deposit, ${spec.customer}`, deposit, spec.id); return s; }
/** Job is done: the balance becomes an invoice. Every day late comes off it. Nothing comes in until you send it. */
/** `work` is the stars the work itself earned. Three or under and they keep some back for touch-ups. */
export function bill(b: Books, spec: JobSpec, callback: boolean, late = 0, work = 5) {
  const s = deal(b, spec.id); if (!s) return null; const cb = callback ? round(s.price * TERMS.holdback) : 0, slow = round(s.price * Math.min(TERMS.lateMax, late * (spec.rush || s.crew ? TERMS.lateRush : TERMS.late))), fix = callback ? 0 : round(s.price * TERMS.rough[work]), hold = cb + slow + fix;
  const inv: Invoice = { id: spec.id, customer: spec.customer, amt: s.price - s.deposit - hold, sent: -1, due: -1, paid: false, ...(spec.acct ? { net: TERMS.builderNet } : {}), ...(hold ? { note: `They held back $${hold} ${[cb && 'over the callback', fix && 'for touch-ups', slow && `for being ${late} day${late > 1 ? 's' : ''} late`].filter(Boolean).join(' and ')}.` } : {}) };
  b.invoices.push(inv); b.signed = b.signed.filter(x => x !== s); return inv;
}
/** The end of a job for a customer, all in one place: the review, the invoice, your name in town and what you kept. `hours` leaves out what the weather cost. */
export function closeJob(b: Books, spec: JobSpec, r: { score: number; callback: boolean }, hours: number, built?: J.Job) {
  const price = deal(b, spec.id)?.price ?? 0, late = daysLate(b, spec.id), rev = review(b, spec, r.score, r.callback, late), inv = bill(b, spec, r.callback, late, stars(r.score, false, 0, mood(spec).fussy)), word = rate(b, r.score, r.callback, late, mood(spec).fussy);
  const quick = !r.callback && !late && rev.stars >= 4 && hours < spec.budgetHours * (1 - TERMS.early); if (quick) b.rep = Math.min(100, b.rep + 1);
  const says = fenceDone(b, spec, r.score, r.callback, late); b.work = putUp(b.work ?? [], spec, b.day, { score: r.score, stars: rev.stars, said: rev.text }, built);
  return { price, late, rev, inv, word, quick, says, net: jobNet(b, spec.id) + (inv?.amt ?? 0) };
}
export function send(b: Books, inv: Invoice) { if (inv.sent >= 0) return; inv.sent = b.day; inv.due = b.day + (inv.net ?? 1 + (hash(inv.id + 'pay') < 0.35 ? 1 : 0)) + (on(b, 'slow') ? HARD.days : 0); }
export const creditLimit = (b: Books) => Math.min(BANK.max, BANK.base + b.jobs * BANK.perJob);
export function borrow(b: Books) { if (b.debt + BANK.chunk > creditLimit(b)) return false; b.debt += BANK.chunk; post(b, 'Line of credit, drawn', BANK.chunk); return true; }
export function repay(b: Books) { const n = Math.min(BANK.chunk, b.debt, Math.max(0, b.cash)); if (n <= 0) return false; b.debt -= n; post(b, 'Line of credit, paid down', -n); return true; }
/** A new morning: the overhead comes out whether you worked or not, sent invoices that are due get paid and the bank takes its interest. Leases end overnight, unless a long day `runsOn`, and then you pay for another day of them. */
export function morning(b: Books, runsOn = false, job?: string) {
  const paid: Invoice[] = []; post(b, 'Overhead: insurance, truck and yard', -overhead(b));
  if (runsOn) for (const a of ASSETS) if (b.lease.includes(a.id)) post(b, `Lease, ${a.the}, another day`, -a.lease, job);
  for (const i of b.invoices) if (!i.paid && i.sent >= 0 && b.day >= i.due) { i.paid = true; post(b, `Paid, ${i.customer}`, i.amt, i.id); paid.push(i); }
  b.invoices = b.invoices.filter(i => !i.paid);
  if (b.debt > 0) post(b, 'Interest, line of credit', -Math.ceil(b.debt * BANK.rate));
  if (b.cash < 0) post(b, 'Overdraft charge', -Math.min(BANK.odMax, Math.ceil(-b.cash * BANK.overdraft)));
  if (!runsOn) { b.lease = []; b.loan = []; } b.lost = []; b.passed = []; b.fixes = 0; tell(b, dayOne(b)); return paid;
}
/** Something the board should tell you in the morning. */
export function tell(b: Books, text: string) { if (text) b.news = [...b.news, { day: b.day - 1, text }].slice(-16); }
/** Word gets around. A clean job lifts what people will pay you; a callback costs you the street. */
/** `late` is days past the promise. Once people think well of you, the climb is half as quick. */
export function rate(b: Books, score: number, callback: boolean, late = 0, fussy = 0) { const s = STARS[stars(score, callback, late, fussy)], d = s > 0 && b.rep >= 60 ? Math.ceil(s / 2) : s; b.rep = Math.max(0, Math.min(100, b.rep + d)); return d; }
/** One to five stars. A fussy customer wants five more points for the same star; an easy one lets five go. Every day late costs a star. */
export const stars = (score: number, callback: boolean, late = 0, fussy = 0) => callback ? 1 : Math.max(1, (score >= Math.min(100, 95 + fussy) ? 5 : score >= 85 + fussy ? 4 : score >= 70 + fussy ? 3 : 2) - late);
const STARS = [0, -12, -6, 0, 2, 5];
/** What kind of customer this is. You only get a hint before you sign. */
export function mood(spec: JobSpec) { const h = hash(spec.id + 'mood'); return spec.sub ? { fussy: 0, hint: 'A bigger outfit with more work than hands. You bring yourself and your crew.' } : spec.acct ? { fussy: 0, hint: 'A builder. Fixed price, no haggling, and they pay slow.' } : h < 0.25 ? { fussy: 5, hint: 'Fussy. They will go over it with a level.' } : h < 0.6 ? { fussy: -5, hint: 'Easy to deal with.' } : { fussy: 0, hint: '' }; }
const SAID = ['', 'Had to call them back to fix it. Would not hire again.', 'Not happy with how it turned out.', 'It is a fence. It is fine.', 'Good fence, good people.', 'Best fence on the street. Call them.'];
/** The customer has their say, and the town reads it. */
export function review(b: Books, spec: JobSpec, score: number, callback: boolean, late = 0) {
  const n = stars(score, callback, late, mood(spec).fussy), r: Review = { day: b.day, customer: spec.customer, stars: n, text: late > 0 && !callback ? `${SAID[n]} Took longer than they said.` : SAID[n] };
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
  const w = [0, 0.2, 0.15, 0.1, 0.06, 0.03][l], max = ceiling(b, spec), c = 1 + (hash(spec.id + 'read') - 0.5) * w * 0.8;
  return [round(max * (c - w / 2)), round(max * (c + w / 2))];
}

/** Trucks and the Mammoth wear out. Service them, or one morning the truck does not start. Leased gear is somebody else's problem. */
export const WEAR = { truck: 9, mammoth: 12, build: 6, slow: 0.8, age: 300, low: 40, chance: 0.5, service: 150, teeth: 120, repair: 650, lostHours: 2 };
export const condition = (b: Books, id: string) => b.lease.includes(id) || b.loan.includes(id) ? 100 : b.wear[id] ?? 100;
export const conditionWord = (n: number) => n >= 70 ? 'Runs fine' : n >= WEAR.low ? 'Getting tired' : 'On borrowed time';
/** All the wear it has ever had. A service brings the condition back, never the age. */
const aged = (b: Books, id: string) => b.age[id] ?? (b.used[id] ? 0 : 100 - condition(b, id));
export function wearOut(b: Books, id: string, n: number) { if (b.lease.includes(id) || b.loan.includes(id)) return; const w = Math.round(n * (b.used[id] ? USED.wear : 1)); b.age[id] = aged(b, id) + w; b.wear[id] = Math.max(0, condition(b, id) - w); }
/** As good as a service can make it. Somebody else's old gear never comes all the way back. */
export const best = (b: Books, id: string) => b.used[id] ? USED.best : 100;
export const serviceCost = (id: string) => id === 'mammoth' ? WEAR.teeth : WEAR.service;
export function service(b: Books, id: string, the: string) { post(b, id === 'mammoth' ? 'New auger teeth and a service' : `Serviced ${the}`, -serviceCost(id)); b.wear[id] = best(b, id); }
/** Dull teeth dig slow. */
export const augerMult = (b: Books) => { const c = condition(b, 'mammoth'); return c >= 70 ? 1 : c >= WEAR.low ? 0.85 : 0.6; };
/** A worn-out truck may not start. The garage takes the morning and a real bite of your money. */
export function breakdown(b: Books, id: string) { if (condition(b, id) >= WEAR.low || hash('bd' + b.day + id) >= WEAR.chance) return false; post(b, 'Tow and repair, the truck would not start', -WEAR.repair); b.wear[id] = 70; b.garage = b.day; return true; }

/** Somebody's old gear for sale. Cheap, already worn, and it wears quicker than new. */
export const USED = { wear: 1.5, best: 80, slow: 0.85, days: 4, first: 12 };
export interface UsedAd { id: string; price: number; cond: number; says: string }
export function usedAds(b: Books): UsedAd[] {
  if (b.day < USED.first) return []; // nobody knows you yet, and the first trailer should be earned
  const wk = Math.floor(b.day / USED.days), n = hash('ads' + wk) < 0.45 ? 2 : 1, at = Math.floor(hash('ad' + wk) * ASSETS.length);
  return Array.from({ length: n }, (_, i): UsedAd => { const a = ASSETS[(at + i * 2 + (i ? Math.floor(hash('ad2' + wk) * 2) : 0)) % ASSETS.length], cond = 35 + Math.round(hash(a.id + 'cond' + wk) * 35); return { id: a.id, cond, price: round(a.price * (0.28 + cond / 250), 50), says: cond < 45 ? 'Runs when it wants to.' : cond < 58 ? 'Honest wear.' : 'Looked after, mostly.' }; }).filter(u => !b.assets.includes(u.id));
}
export function buyUsed(b: Books, u: UsedAd) { const a = ASSETS.find(x => x.id === u.id)!; post(b, `Bought ${a.the}, used`, -u.price); b.lease = b.lease.filter(x => x !== u.id); b.assets.push(u.id); b.used[u.id] = u.price; b.wear[u.id] = u.cond; }
/** What you get back for it. Used gear goes by what you paid, not what it costs new. Every job on it takes some off, down to half, and so does a service it needs. */
export const sellPrice = (b: Books, id: string) => Math.round((b.used[id] ?? ASSETS.find(a => a.id === id)!.price) * TERMS.resale * Math.max(0.5, 1 - aged(b, id) / WEAR.age)) - (!b.used[id] && condition(b, id) < 70 ? serviceCost(id) : 0) + fitWorth(b, id);
export function sell(b: Books, id: string) { post(b, `Sold ${ASSETS.find(a => a.id === id)!.the}`, sellPrice(b, id)); b.assets = b.assets.filter(x => x !== id); delete b.used[id]; delete b.wear[id]; delete b.age[id]; if (b.fit) delete b.fit[id]; }
/** An old compressor cannot keep up with the nailer, and a worn-out one is worse. */
export const buildMult = (b: Books) => b.lease.includes('build') || b.loan.includes('build') ? 1 : (b.used.build ? USED.slow : 1) * (condition(b, 'build') < WEAR.low ? WEAR.slow : 1);

/** A bigger outfit short on hands. They lend the big gear and supply the lumber, so the price is for the work. Gone once you own your own. */
export const OUTFIT = 'The big outfit';
export function subJob(b: Books, board: (seed: number) => JobSpec[]): JobSpec | null {
  if (b.mode === 'test' || b.rep < 20 || (b.assets.includes('build') && b.assets.includes('mammoth')) || hash('sub' + b.day) >= 0.4) return null;
  const j = board(b.day + 9000)[hash('sk' + b.day) < 0.6 ? 1 : 0], { rush: _r, ...rest } = j; void _r;
  return { ...rest, id: `${b.day}-s`, customer: OUTFIT, acct: true, sub: true, saidFt: j.actualFt, blurb: 'They lend you the gear and the lumber. You do the work.', payout: round(j.payout / (j.rush ? 1.15 : 1) * TERMS.subCut), budgetHours: Math.round(j.budgetHours / (j.rush ? 0.9 : 1)) };
}
/** The gear they lend you for the day, if you do not have your own. */
export function borrowGear(b: Books) { b.loan = ['build', 'mammoth'].filter(id => !b.assets.includes(id) && !b.lease.includes(id)); }

/** A builder you have a name with sends steady work: fixed price, nothing down, paid slow. */
export const BUILDER = 'Ridgeline Homes';
/** `steady` is when you hold the account: one every day. */
export function builderJob(day: number, rep: number, board: (seed: number) => JobSpec[], steady = false): JobSpec | null {
  if (!steady && (rep < 60 || hash('bld' + day) >= 0.6)) return null;
  const j = board(day + 5000)[!steady && hash('bk' + day) < 0.5 ? 1 : 2], { rush: _r, ...rest } = j; void _r;
  return { ...rest, id: `${day}-b`, customer: BUILDER, acct: true, saidFt: j.actualFt, blurb: `New house, fence goes in before they move in. ${j.blurb.replace('Rush job: tight hours, and it pays for it. ', '')}`, payout: round(Math.round(fencePrice(j.actualFt) * KINDS[j.kind ?? 'board'].price) * 100 * PAY.mult * TERMS.builderCut + (j.runs.length - 1) * 200), budgetHours: Math.round(j.budgetHours / (j.rush ? 0.9 : 1)) };
}
/** Rock in the holes is extra. You get to ask once per signed job, even if you start it over, so ask when you know how many. A price shopper says no. */
export function changeOrder(b: Books, spec: JobSpec, holes: number) { const s = deal(b, spec.id); if (!s || s.co) return 0; s.co = true; if (lead(spec, b.rep).shopper) return 0; const n = holes * TERMS.rock; s.price += n; return n; }
/** A bad name means the phone rings less. */
export const leadCount = (rep: number) => rep < 30 ? 2 : 3;

// ---------- the people ----------
const FIRST = ['Theo', 'Marnie', 'Joel', 'Priya', 'Wes', 'Nadia', 'Curt', 'Lena', 'Omar', 'Bea', 'Dex', 'Rosa', 'Hank', 'Ivy', 'Milo', 'Tess'];
export const SKILLED = ['', 'Green', 'Knows the basics', 'Solid', 'Really good', 'As good as they come'];
/** Who is looking for work. Four people, a new lot every four days. */
export function applicants(b: Books): Hand[] {
  const week = Math.floor(b.day / 4), at = Math.floor(hash('pool' + week) * FIRST.length);
  return Array.from({ length: 4 }, (_, i): Hand => {
    const id = `${week}-${i}`, role = i < 2 ? 'labourer' as const : 'carpenter' as const, skill = 1 + Math.floor(hash(id + 'skill') * (i % 2 ? 4 : 2.5)), sure = Math.round((0.72 + 0.27 * hash(id + 'sure')) * 100) / 100;
    const rate = ROLES[role].rate + (skill - 2) * 2 + (sure > 0.9 ? 1 : sure < 0.8 ? -2 : 0) + Math.floor(hash(id + 'ask') * 3) - 1;
    return { id, name: FIRST[(at + i * 5) % FIRST.length], role, skill, sure, rate, want: rate, jobs: 0, missed: 0, sore: 0 };
  }).filter(h => !b.gone.includes(h.id) && !b.staff.some(s => s.id === h.id || s.name === h.name));
}
/** What their last boss says. A hint, not a promise. */
export const reference = (h: Hand) => h.sure < 0.8 ? 'Three bosses this year.' : h.sure < 0.9 ? 'Sleeps in now and then.' : 'Last boss says never missed a day.';
/** One of each trade, or two once the shop has room. */
export const roomFor = (b: Books, role: J.Mate['role']) => b.staff.filter(s => s.role === role).length < (up(b, 'people') ? 2 : 1);
export function hire(b: Books, h: Hand): boolean { if (!roomFor(b, h.role) || b.staff.some(s => s.id === h.id)) return false; b.staff.push({ ...h }); return true; }
export function letGo(b: Books, id: string) { b.staff = b.staff.filter(s => s.id !== id); b.gone.push(id); }
export function raise(b: Books, id: string) { const h = b.staff.find(s => s.id === id); if (h) { h.rate = h.want; h.sore = 0; } }
/** The job they are out running without you, if there is one. */
export const outOn = (b: Books, id: string) => b.signed.find(s => s.away?.crew.includes(id));
/** Not told to stay home and not out on a job of their own. */
const idle = (b: Books) => b.staff.filter(h => !h.off && !outOn(b, h.id));
/** Who works with you: one of each trade, whoever is first in line for it. */
export const withYou = (b: Books) => idle(b).filter((h, i, l) => l.findIndex(x => x.role === h.role) === i);
/** People you pay who have no spot on your site. Send them out. They cover if the first in line does not show. */
export const spares = (b: Books) => { const w = withYou(b); return idle(b).filter(h => !w.includes(h)); };
/** Puts somebody first in line for your site. */
export function bring(b: Books, id: string) { const h = b.staff.find(s => s.id === id); if (h) b.staff = [h, ...b.staff.filter(s => s !== h)]; }
export const handsFree = (b: Books) => withYou(b).length;
/** Are they in today? Just looking, nothing goes on their record. */
export const isIn = (b: Books, h: Hand) => hash(h.id + 'in' + b.day) < h.sure;
/** Did they show up today? A miss goes on their record, once a day. */
export function turnsUp(b: Books, h: Hand): boolean { if (isIn(b, h)) return true; if (h.missDay !== b.day) h.missed++; h.missDay = b.day; return false; }
/** Who turns up this morning. Same day, same answer. */
export function rollCall(b: Books): { here: J.Mate[]; missing: Hand[] } {
  const here: Hand[] = [], missing: Hand[] = []; for (const h of idle(b)) if (!here.some(x => x.role === h.role)) (turnsUp(b, h) ? here : missing).push(h);
  return { here: here.map(({ id, name, role, skill }) => ({ id, name, role, skill })), missing };
}
/** Crew hours are everybody's hours added up, so each person is paid for their share of them. */
export const wages = (b: Books, hours: number, crew: J.Mate[]) => Math.round(crew.reduce((t, m) => t + (b.staff.find(h => h.id === m.id)?.rate ?? 0), 0) * hours / (1 + crew.length));
/** Calendar days a day's work spills into. One person only has so many hours in a day. */
export const extraDays = (hours: number, people: number) => Math.max(0, Math.ceil(hours / (TERMS.dayHours * people) - 1e-6) - 1);
/** A job is done. People get better with work, want paying for it, and walk if you do not. Anybody left at home twice running goes too, but only your own jobs count for that. */
export function afterJob(b: Books, crew: J.Mate[], yours = true): string[] {
  const say: string[] = [];
  const extra = yours ? spares(b).map(h => h.id) : [];
  for (const h of [...b.staff]) {
    if (h.off) { if (yours && ++h.sore >= 3) { letGo(b, h.id); say.push(`${h.name} got tired of sitting at home and took another job.`); } continue; }
    if (!crew.some(m => m.id === h.id)) { if (extra.includes(h.id) && !h.went && ++h.sore >= 3) { letGo(b, h.id); say.push(`${h.name} got tired of waiting for work and took another job.`); } if (yours) delete h.went; continue; }
    if (!yours) h.went = true;
    h.jobs++; if (h.want > h.rate) { if (++h.sore >= 3) { letGo(b, h.id); say.push(`${h.name} never got that raise and quit.`); continue; } } else h.sore = 0;
    if (h.jobs % 4 === 0 && h.skill < 5) { h.skill++; h.want = h.rate + 2; say.push(`${h.name} is getting better: ${SKILLED[h.skill].toLowerCase()} now, and wants $${h.want} an hour.`); }
  }
  return say;
}

// ---------- money trouble ----------
/** The bank lets you go a little overdrawn and then says no. */
export const canSpend = (b: Books, amt: number) => b.cash - amt >= -BANK.floor;
/** Out of cash, out of credit and nothing left to sell. With a signed job you are only stuck once the bank will not cover a build trailer to finish one, and not while somebody is out earning. */
export const broke = (b: Books) => b.mode === 'grind' && !b.signed.some(s => s.away) && (b.signed.length ? !canSpend(b, ASSETS[0].lease) : b.cash < -BANK.floor / 2) && b.debt + BANK.chunk > creditLimit(b) && !b.assets.length && !b.shop && !b.invoices.length;
/** One bail-out per company. It all has to be paid back. */
export function bail(b: Books) { if (b.bailed) return false; b.bailed = true; b.debt += BANK.bail; post(b, 'Bail-out loan from the bank', BANK.bail); b.rep = Math.max(0, b.rep - 10); return true; }
/** Hand a signed job back before you dig it. The deposit goes back and the street hears about it. */
export function walkAway(b: Books, id: string) { const s = deal(b, id); if (!s) return; post(b, 'Deposit handed back', -s.deposit, id); if (s.bought) post(b, 'Lumber sent back', Math.round(s.bought.cost * TERMS.resale), id); b.lost.push(id); b.signed = b.signed.filter(x => x !== s); b.rep = Math.max(0, b.rep - 8); tell(b, fenceDropped(b, s.spec)); }
/** Ask for the better material. Price shoppers never go for it, and some others do not either. You get one ask, and a no cools them off a bit. */
export function pitch(b: Books, spec: JobSpec): boolean { if (!lead(spec, b.rep).shopper && hash(spec.id + 'up') < TERMS.upsell) return true; if (!b.passed.includes(spec.id)) b.passed.push(spec.id); return false; }
/** People judge you by the truck in the driveway. The best one you own is the one that counts, and they can tell a lease. */
export const looks = (b: Books) => b.mode === 'test' ? 1 : (b.assets.includes('19') ? 1.07 : b.assets.includes('yacht') ? 1.04 : 1) * seen(b);
/** The most this customer will pay you today. */
export const ceiling = (b: Books, spec: JobSpec) => round(lead(spec, b.rep).max * looks(b) * (b.passed.includes(spec.id) ? 0.95 : 1));

// ---------- something to work toward ----------
export const GOALS: { id: string; name: string; note: string; of: number; at: (b: Books) => number }[] = [
  { id: 'paid', name: 'First one paid', note: 'Finish a job for a customer and get the money in.', of: 1, at: b => b.ledger.some(e => e.what.startsWith('Paid,')) ? 1 : 0 },
  { id: 'trailer', name: 'Your own build trailer', note: 'Stop leasing one for every job.', of: 1, at: b => b.assets.includes('build') ? 1 : 0 },
  { id: 'hand', name: 'Somebody who stays', note: 'Keep one employee for five jobs.', of: 5, at: b => Math.max(0, ...b.staff.map(h => h.jobs)) },
  { id: 'stars', name: 'Good word', note: 'Eight reviews that average 4.5 stars or better.', of: 8, at: b => b.reviews.length < 8 ? b.reviews.length : starAvg(b) >= 4.5 ? 8 : 7 },
  { id: 'mammoth', name: 'Your own Mammoth', note: 'Buy it. No more digging by hand.', of: 1, at: b => b.assets.includes('mammoth') ? 1 : 0 },
  { id: 'pool', name: 'Pool work', note: 'Keep your name climbing and people with pools start to call. Pass the inspection on one.', of: 1, at: b => b.pools ?? 0 },
  { id: 'account', name: 'Steady work', note: `Do three clean fences for ${BUILDER}, take the deal they offer and hit their number.`, of: 1, at: b => acct(b).won },
  { id: 'name', name: 'The name people ask for', note: 'Get your name in town to the top.', of: 80, at: b => b.rep },
  { id: 'own', name: 'Own it all, owe nothing', note: 'Every truck and trailer is yours and the line of credit is at zero.', of: ASSETS.length + 1, at: b => b.assets.length + (b.debt === 0 && b.cash >= 0 && b.assets.length === ASSETS.length ? 1 : 0) },
  { id: 'cushion', name: 'Sleep at night', note: 'Put $15,000 in the bank with nothing owed.', of: 15000, at: b => Math.max(0, b.cash - b.debt) },
  { id: 'shop', name: 'A shop of your own', note: `Save up $${SHOP.price.toLocaleString('en-US')} and stop renting the yard.`, of: 1, at: b => b.shop ? 1 : 0 },
];
/** Marks off anything newly reached and returns it. Once reached it stays reached. Testing owns everything, so it has no goals. */
export function checkGoals(b: Books) { if (b.mode !== 'grind') return []; const hit = GOALS.filter(g => b.goals[g.id] === undefined && g.at(b) >= g.of); hit.forEach(g => { b.goals[g.id] = b.day; }); if (hit.length && allDone(b)) b.finish ??= { day: b.day, jobs: b.jobs }; return hit; }
export const nextGoal = (b: Books) => b.mode === 'grind' ? GOALS.find(g => b.goals[g.id] === undefined) : undefined;
export const allDone = (b: Books) => GOALS.every(g => b.goals[g.id] !== undefined);
export const repWord = (rep: number) => rep >= 80 ? 'The name people ask for' : rep >= 60 ? 'Well thought of' : rep >= 40 ? 'Nobody knows you yet' : rep >= 20 ? 'People have heard things' : 'Bad name in town';
