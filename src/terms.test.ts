import { afterEach, describe, expect, it } from 'vitest';
import * as B from './biz';
import * as C from './account';
import * as F from './fix';
import { makeBoard } from './config';

const books = (x: Partial<B.Books> = {}): B.Books => ({ ...B.fresh('grind'), day: 90, jobs: 41, ...x }), done = () => Object.fromEntries(B.GOALS.map(g => [g.id, 50]));
afterEach(() => B.setTown(books()));
describe('starting over on harder terms', () => {
  it('only after every goal, with one or two terms, and the record stays while everything else goes', () => {
    const b = books({ shop: true, ups: ['tools'], pools: 3, cash: 50000, acct: { proven: 3, step: 2, done: 1, strikes: 0, won: 2, from: 80 }, assets: ['build'] }); expect(B.retire(b, ['cheap'])).toBe(false); b.goals = done(); b.finish = { day: 70, jobs: 33 };
    expect(B.retire(b, [])).toBe(false); expect(B.retire(b, ['cheap', 'dear', 'slow'])).toBe(false); expect(B.retire(b, ['cheap', 'slow'])).toBe(true); expect(b.past).toEqual([{ days: 71, jobs: 33, terms: [] }]); expect(b.terms).toEqual(['cheap', 'slow']);
    expect([b.day, b.jobs, b.cash, b.assets.length, b.shop, b.ups, b.pools, b.acct, b.finish]).toEqual([0, 0, B.START.grind, 0, undefined, undefined, undefined, undefined, undefined]);
    b.goals = done(); b.day = 120; b.jobs = 60; expect(B.retire(b, ['dear'])).toBe(true); expect(b.past![1]).toEqual({ days: 121, jobs: 60, terms: ['cheap', 'slow'] }); const again = JSON.parse(JSON.stringify(b)); B.startOver(again, 'grind'); expect(again.past.length).toBe(2); expect(again.terms).toBeUndefined();
  });
  it('the last goal marks the day it was done', () => { const b = books({ goals: done() }); delete b.goals.trailer; b.assets = ['build']; B.checkGoals(b); expect(b.finish).toEqual({ day: 90, jobs: 41 }); b.day = 95; B.checkGoals(b); expect(b.finish!.day).toBe(90); });
  it('a cheap town pays less for every kind of job', () => {
    const b = books({ rep: 90 }), all = () => [...makeBoard(4).map(j => j.payout), B.builderJob(4, 90, makeBoard, true)!.payout, ...[1, 2, 3, 4, 5, 6].flatMap(d => F.calls(d).map(c => c.fair))], was = all(); b.terms = ['cheap']; B.setTown(b); all().forEach((n, i) => { expect(n / was[i]).toBeGreaterThan(0.82); expect(n / was[i]).toBeLessThan(0.88); }); b.mode = 'test'; B.setTown(b); expect(all()).toEqual(was);
  });
  it('a dear town costs more a day and slow payers take three days longer, builder too', () => {
    const b = books(), o = B.overhead(b), wait = (x: B.Books, net?: number) => { const i = { id: 'a', customer: 'x', amt: 1, sent: -1, due: -1, paid: false, ...(net ? { net } : {}) }; B.send(x, i); return i.due - x.day; }, w = wait(b), n = wait(b, 3); b.terms = ['dear', 'slow']; expect(B.overhead(b)).toBe(o + 100); expect(wait(b)).toBe(w + 3); expect(wait(b, 3)).toBe(n + 3); expect(C.live(b)).toBe(false);
  });
});
