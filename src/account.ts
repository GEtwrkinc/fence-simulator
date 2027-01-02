// The builder account: steady work from one builder, and a number of fences to hit. Miss it or do bad work and they are gone. No graphics in here.
// PLACEHOLDERS: every number here is a guess.
import { JobSpec, STREETS } from './config';
import * as B from './biz';

/** `proven` is clean fences done for them so far. `from` is the day the deal on now started. `wait` is the first day they will talk again, and `gone` means they left. */
export interface Account { proven: number; step: number; from?: number; done: number; strikes: number; wait?: number; gone?: boolean; won: number }
export const ACCT = { rep: 60, prove: 3, clean: 85, days: 20, strikes: 2, drop: 10, away: 20, ask: 10 };
export const STEPS = [{ need: 3, bonus: 2000 }, { need: 4, bonus: 3500 }, { need: 5, bonus: 6000 }];
const none = (): Account => ({ proven: 0, step: 0, done: 0, strikes: 0, won: 0 });
export const acct = (b: B.Books): Account => b.acct ?? none();
export const live = (b: B.Books) => b.acct?.from !== undefined;
export const isTheirs = (j: JobSpec) => !!j.acct && !j.sub;
const many = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`, usd = (n: number) => `$${n.toLocaleString('en-US')}`;
/** Days left to hit the number, counting tomorrow as one. */
export const daysLeft = (b: B.Books) => Math.max(0, (b.acct?.from ?? b.day) + ACCT.days - b.day);
/** What they will offer today, if anything. */
export function offer(b: B.Books): { need: number; bonus: number; days: number } | null { const a = acct(b); return live(b) || a.proven < ACCT.prove || b.rep < ACCT.rep || b.day < (a.wait ?? 0) ? null : { ...STEPS[a.step], days: ACCT.days }; }
export function takeDeal(b: B.Books) { if (!offer(b)) return false; b.acct = { ...acct(b), from: b.day, done: 0, strikes: 0 }; delete b.acct.wait; return true; }
/** Costs nothing. They ask again in a while. */
export function passDeal(b: B.Books) { if (offer(b)) b.acct = { ...acct(b), wait: b.day + ACCT.ask }; }

/** Their job on the board today. Before you have the account it comes and goes. While you hold it there is one every day, as long as a street is free. After you lose it, nothing for a while. */
export function builderWork(b: B.Books, board: (seed: number) => JobSpec[]): JobSpec | null {
  if (acct(b).gone && b.day < (acct(b).wait ?? 0)) return null;
  const j = B.builderJob(b.day, b.rep, board, live(b)); if (!j || !live(b)) return j;
  if (b.signed.some(s => s.id === j.id) || b.lost.includes(j.id)) return null; // today's is already spoken for
  const lot = [j.lot, 0, 1, 2].find(n => !b.signed.some(s => s.spec.lot === n)); return lot === undefined ? null : { ...j, lot, address: `${j.address.split(' ')[0]} ${STREETS[lot].name}` };
}
function lose(b: B.Books, why: string): string {
  b.acct = { ...none(), won: acct(b).won, gone: true, wait: b.day + ACCT.away }; b.rep = Math.max(0, b.rep - ACCT.drop);
  return `${B.BUILDER} dropped you. ${why} Your name takes a hit, and there is no work from them for ${ACCT.away} days.`;
}
function strike(b: B.Books, why: string): string { const a = b.acct!; a.strikes++; return a.strikes >= ACCT.strikes ? lose(b, `${why} That was strike ${a.strikes}.`) : `${why} That is a strike with ${B.BUILDER}. One more and they are gone.`; }
/** One of their fences is finished, by you or by your people. Returns what they say about it. */
export function fenceDone(b: B.Books, spec: JobSpec, score: number, callback: boolean, late: number): string {
  if (!isTheirs(spec)) return ''; const clean = score >= ACCT.clean && !callback && !late, why = callback ? 'They had to call you back.' : late ? 'It was late.' : `It came in under ${ACCT.clean}.`;
  if (!live(b)) { if (!clean) return `${why} It does not count toward an account with ${B.BUILDER}.`; const a = (b.acct = { ...acct(b) }); a.proven++; return a.proven < ACCT.prove ? `That is ${a.proven} of ${ACCT.prove} clean fences for ${B.BUILDER}. Do ${ACCT.prove} and they will talk about steady work.` : a.proven === ACCT.prove ? `${many(ACCT.prove, 'clean fence')} for ${B.BUILDER}. They want to talk about steady work.` : ''; }
  if (!clean) return strike(b, why);
  const a = b.acct!, S = STEPS[a.step]; a.done++; if (a.done < S.need) return `${B.BUILDER}: ${a.done} of ${S.need} done, ${many(daysLeft(b), 'day')} left.`;
  B.post(b, `Bonus, ${B.BUILDER}`, S.bonus); a.won++; a.step = Math.min(STEPS.length - 1, a.step + 1); delete a.from; a.done = a.strikes = 0; return `You hit the number for ${B.BUILDER}. The ${usd(S.bonus)} bonus is in the bank, and they want to talk about more.`;
}
/** You handed one of theirs back, or let it sit until they took it away. */
export const fenceDropped = (b: B.Books, spec: JobSpec) => live(b) && isTheirs(spec) ? strike(b, 'You handed back a fence.') : '';
/** Every morning: is the time up? One short is another try. More than that and they find somebody else. */
export function dayOne(b: B.Books): string {
  if (!live(b) || b.day <= b.acct!.from! + ACCT.days) return ''; const a = b.acct!, short = STEPS[a.step].need - a.done;
  if (short > 1) return lose(b, `You came up ${short} fences short.`); delete a.from; a.done = a.strikes = 0; return `One fence short for ${B.BUILDER}. No bonus, but they will give you another go at it.`;
}
/** One line for the board. */
export function standing(b: B.Books): string {
  const a = acct(b); if (live(b)) { const S = STEPS[a.step]; return `${B.BUILDER}: ${a.done} of ${many(S.need, 'clean fence')}, ${many(daysLeft(b), 'day')} left, ${a.strikes ? `${many(a.strikes, 'strike')}. One more and they are gone` : 'no strikes'}. ${usd(S.bonus)} if you make it.`; }
  if (a.gone && b.day < (a.wait ?? 0)) return `${B.BUILDER} will not call before day ${a.wait! + 1}.`;
  return a.proven && a.proven < ACCT.prove ? `${B.BUILDER}: ${a.proven} of ${ACCT.prove} clean fences before they talk about steady work.` : '';
}
