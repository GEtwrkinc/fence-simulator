import { describe, expect, it } from 'vitest';
import * as A from './away';
import * as B from './biz';
import * as C from './account';
import { makeBoard } from './config';

const books = (x: Partial<B.Books> = {}): B.Books => ({ ...B.fresh('grind'), day: 10, jobs: 5, cash: 9000, rep: 70, ...x });
/** One of theirs, start to finish. */
function fence(b: B.Books, r: { score?: number; callback?: boolean; late?: number } = {}) {
  const j = { ...B.builderJob(b.day, 100, makeBoard, true)!, id: `t${b.day}-${b.ledger.length}-${Math.random()}` }; B.sign(b, j, j.payout); if (r.late) B.deal(b, j.id)!.due = b.day - r.late; return B.closeJob(b, j, { score: r.score ?? 95, callback: !!r.callback }, 20);
}
const held = () => { const b = books(); for (let i = 0; i < 3; i++) fence(b); expect(C.takeDeal(b)).toBe(true); return b; }, pass = (b: B.Books, n: number) => { for (let i = 0; i < n; i++) { b.day++; B.morning(b); } };
describe('the builder account', () => {
  it('three clean fences and a good name get you an offer, and bad ones do not count', () => {
    const b = books(); expect(C.offer(b)).toBeNull(); fence(b); fence(b, { score: 80 }); fence(b, { late: 1 }); fence(b, { callback: true }); expect(C.acct(b).proven).toBe(1); fence(b); fence(b); b.rep = 70; expect(C.offer(b)).toEqual({ need: 3, bonus: 2000, days: 20 }); b.rep = 50; expect(C.offer(b)).toBeNull(); expect(C.takeDeal(b)).toBe(false);
  });
  it('hit the number: the bonus lands that day, the next step is bigger and the last one repeats', () => {
    const b = held(); fence(b); fence(b); const was = b.cash, r = fence(b); expect(b.cash - was).toBe(2000); expect(r.says).toMatch(/bonus/); expect(C.live(b)).toBe(false); expect(B.GOALS.find(g => g.id === 'account')!.at(b)).toBe(1);
    expect(C.offer(b)).toMatchObject({ need: 4, bonus: 3500 }); for (const n of [4, 5, 5]) { expect(C.offer(b)!.need).toBe(n); C.takeDeal(b); for (let i = 0; i < n; i++) fence(b); }
  });
  it('one short is another go at the same step', () => { const b = held(); fence(b); fence(b); pass(b, 20); expect(C.live(b)).toBe(true); pass(b, 1); expect(C.live(b)).toBe(false); b.rep = 70; expect(C.offer(b)!.need).toBe(3); expect(b.news.at(-1)!.text).toMatch(/One fence short/); });
  it('two short loses it: the name drops, no work for twenty days, and you prove yourself again', () => {
    const b = held(); fence(b); const rep = b.rep; pass(b, 21); expect(b.rep).toBe(rep - 10); b.rep = 90; expect(C.acct(b).proven).toBe(0); for (let i = 0; i < 20; i++) { expect(C.builderWork(b, makeBoard)).toBeNull(); pass(b, 1); } expect(C.offer(b)).toBeNull(); expect(Array.from({ length: 12 }, () => { pass(b, 1); return C.builderWork(b, makeBoard); }).some(Boolean)).toBe(true);
  });
  it('two strikes loses it, a late fence and a callback both count, and so does handing one back', () => {
    for (const bad of [{ late: 1 }, { callback: true }, { score: 84 }]) { const b = held(); fence(b, bad); expect(C.acct(b).strikes).toBe(1); expect(C.live(b)).toBe(true); expect(fence(b, bad).says).toMatch(/dropped you/); expect(C.live(b)).toBe(false); }
    const b = held(), j = C.builderWork(b, makeBoard)!; B.sign(b, j, j.payout); B.walkAway(b, j.id); expect(C.acct(b).strikes).toBe(1);
  });
  it('while you hold it there is one every day on a free street, and never the same one twice', () => {
    const b = held(); for (let d = 0; d < 15; d++) { b.signed = []; for (let n = 0; n < 3; n++) { const j = { ...C.builderWork(b, makeBoard)! }; expect(B.streetFree(b, j)).toBe(true); const was = j.id; B.sign(b, { ...j, id: `x${n}` }, j.payout); expect(was).toBe(`${b.day}-b`); } expect(C.builderWork(b, makeBoard)).toBeNull(); b.signed = []; const j = C.builderWork(b, makeBoard)!; B.sign(b, j, j.payout); expect(C.builderWork(b, makeBoard)).toBeNull(); b.day++; }
  });
  it('saying no costs nothing and they ask again in ten days', () => { const b = books(); for (let i = 0; i < 3; i++) fence(b); const rep = b.rep; C.passDeal(b); expect(C.offer(b)).toBeNull(); expect(b.rep).toBe(rep); b.day += 10; expect(C.offer(b)).not.toBeNull(); });
  it('a fence your people ran counts', () => {
    const b = held(); B.hire(b, { ...B.applicants(b)[0], skill: 5, sure: 1, jobs: 9 }); let j = C.builderWork(b, makeBoard)!; while (A.scoreAway({ id: j.id, price: 0, deposit: 0, spec: j, due: 0, away: { crew: ['x'], hours: 0, total: 0, skill: 5, mine: false } }).score < 90) { b.day++; j = C.builderWork(b, makeBoard)!; }
    b.acct!.from = b.day; const s = B.sign(b, j, j.payout); s.due += 20; expect(A.sendOut(b, s, [b.staff[0].id])).toBe(true); for (let i = 0; i < 12 && b.signed.length; i++) { b.day++; A.dayOut(b); B.morning(b); } expect(C.acct(b).done).toBe(1);
  });
  it('an old save without an account just starts from nothing', () => { const b = books(); expect(b.acct).toBeUndefined(); expect(C.standing(b)).toBe(''); expect(C.live(b)).toBe(false); pass(b, 2); });
});
