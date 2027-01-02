import { afterEach, describe, expect, it } from 'vitest';
import * as A from './away';
import * as B from './biz';
import * as J from './job';
import * as O from './pool';
import { CLASSIC, JOB, JobSpec, makeBoard, pickJob } from './config';
const all = Array.from({ length: 200 }, (_, d) => O.poolJob(d, 90, makeBoard)).filter((j): j is JobSpec => !!j);
afterEach(() => pickJob(CLASSIC));
/** A pool fence with every post in and every bay up, gate hung. */
const built = (spec: JobSpec, gap: number, latch: number, turns: number, gate = 0.75) => { pickJob(spec); const j = J.newJob(); J.accept(j, true); J.layout(j, J.sectionsFor(spec.actualFt)); j.holes.forEach(h => { h.depth = 50; h.set = true; }); j.day = 2; O.setHeight(j, gap); j.sections.fill(1); j.gateGap = gate; j.pool!.latch = latch; O.wind(j, turns); return j; };
const right = (s: JobSpec) => built(s, O.POOL.under - O.dip(s.id), 56, O.spring(s.id));

describe('pool fences', () => {
  it('only come to a good name, pay more, and are never a low picket or a rush', () => {
    expect(all.length).toBeGreaterThan(50); for (let d = 0; d < 200; d++) expect(O.poolJob(d, O.POOL.rep - 1, makeBoard)).toBeNull();
    for (const j of all) { expect(j.kind).not.toBe('picket'); expect(j.rush).toBeUndefined(); expect(j.fence).not.toContain('picket'); const base = makeBoard(+j.id.split('-')[0] + 7000).find(x => x.actualFt === j.actualFt && x.customer === j.customer)!; expect(j.payout).toBeGreaterThan(base.payout / (base.rush ? 1.15 : 1) * 1.05); }
  });
  it('the flag does not stick to the next job picked', () => { pickJob(all[0]); expect(JOB.pool).toBe(true); expect(J.newJob().pool).toBeDefined(); pickJob(CLASSIC); expect(JOB.pool).toBeUndefined(); expect(J.newJob().pool).toBeUndefined(); });
  it('nothing gets nailed until the height is set', () => { pickJob(all[0]); const j = J.newJob(); J.accept(j, true); J.layout(j, J.sectionsFor(JOB.actualFt)); j.day = 2; j.cut = 9; j.old.forEach(o => { o.at = 'crate'; }); Object.assign(j.ground, { rails: 99, boards: 999 }); expect(J.canBuild(j, 0)).toBe(false); O.setHeight(j, 1); expect(J.canBuild(j, 0)).toBe(true); });
  it('every one can pass first time, and there is one best height and one right spring', () => {
    for (const s of all) { const j = right(s); expect(O.HEIGHTS).toContain(j.pool!.gap); expect(j.pool!.low).toBe(0); expect(O.visit(j)).toEqual([]); expect(j.pool).toMatchObject({ passed: true, fails: 0 }); expect(O.swing(s.id, O.spring(s.id) - 1)).toBe('short'); expect(O.swing(s.id, O.spring(s.id) + 1)).toBe('slams'); }
  });
  it('writes up each thing that is wrong, and fixing it costs money, hours and points', () => {
    const s = all[0], j = built(s, 4, 42, 0, 0.25); expect(O.visit(j).length).toBe(4); const h = j.hours, cost = O.redo(j); expect(cost).toBe(O.POOL.fee + 60); expect(j.hours).toBeGreaterThan(h + 2); expect(O.faults(j)).toEqual([]); expect(j.pool!.passed).toBe(true);
    const ok = right(s); O.visit(ok); expect(J.inspect(j).score).toBeLessThan(J.inspect(ok).score); expect(J.inspect(ok).notes.some(n => n.good && n.text.includes('pool inspection'))).toBe(true); const low = built(s, 1, 56, O.spring(s.id)); if (O.dip(s.id) < 3) expect(low.pool!.low).toBeGreaterThan(0);
  });
  it('a crew can build one, and telling them the latch height saves the second visit', () => {
    const run = (k: number, pick?: number) => all.slice(0, 40).filter(j => { const b: B.Books = { ...B.fresh('grind'), day: 1, jobs: 0, cash: 20000, staff: [{ id: 'c', name: 'Cam', role: 'carpenter', skill: k, sure: 1, rate: 20, want: 20, jobs: 5, missed: 0, sore: 0 }] }, s = B.sign(b, j, j.payout); A.sendOut(b, s, ['c']); let n = 0, rang = false; while (b.signed.length && n++ < 40) { if (s.away?.call === 'latch') { rang = true; if (pick !== undefined) A.pickUp(b, s, pick); } b.day++; A.dayOut(b); } expect(b.pools).toBe(1); return rang && b.ledger.some(e => e.what.startsWith('Pool inspector')); }).length;
    expect(run(1, 2)).toBe(0); expect(run(1)).toBeGreaterThan(5); expect(run(4)).toBe(0);
  });
});
