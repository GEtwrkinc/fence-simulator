import { describe, expect, it } from 'vitest';
import * as A from './away';
import * as B from './biz';
import * as J from './job';
import { CLASSIC, JOB, JobSpec, makeBoard, pickJob } from './config';

const hand = (role: J.Mate['role'], skill: number, more: Partial<B.Hand> = {}): B.Hand => ({ id: role, name: role === 'labourer' ? 'Lou' : 'Cam', role, skill, sure: 1, rate: 20, want: 20, jobs: 5, missed: 0, sore: 0, ...more });
const books = (...staff: B.Hand[]): B.Books => ({ ...B.fresh('grind'), day: 1, jobs: 0, cash: 9000, staff });
const big = makeBoard(3)[1], jobs = Array.from({ length: 60 }, (_, d) => makeBoard(d)).flat();
/** Send them and let the days go by. */
const run = (b: B.Books, spec: JobSpec, ids: string[], dug?: J.Job) => { const s = B.sign(b, spec, spec.payout); if (dug) s.job = dug; expect(A.sendOut(b, s, ids)).toBe(true); let n = 0; while (B.deal(b, spec.id) && n++ < 40) { b.day++; A.dayOut(b); } return n; };

describe('sending somebody to run a job', () => {
  it('a job gets dug, sets overnight, gets built and billed, and your own picked job is left alone', () => {
    pickJob(CLASSIC); const b = books(hand('carpenter', 4)), s = B.sign(b, big, 3000), cash = b.cash, mat = A.material(s); expect(mat).toBeGreaterThan(200); expect(A.sendOut(b, s, ['carpenter'])).toBe(true); expect(b.cash).toBe(cash - mat);
    expect(A.free(b)).toEqual([]); expect(B.rollCall(b).here).toEqual([]); expect(A.sendOut(b, s, ['carpenter'])).toBe(false); // out is out
    let n = 0; while (!s.job && n++ < 20) { b.day++; A.dayOut(b); } expect(s.job!.day).toBe(2); expect(s.job!.holes.every(h => h.set)).toBe(true); expect(b.signed.length).toBe(1); // never dug and built the same day
    while (b.signed.length && n++ < 20) { b.day++; A.dayOut(b); } expect(b.invoices.length).toBe(1); expect(b.invoices[0].sent).toBe(-1); expect(b.reviews.length).toBe(1); expect(b.jobs).toBe(1); expect(b.staff[0].jobs).toBe(6); expect(A.free(b).length).toBe(1); expect(b.news.some(x => x.text.includes('finished'))).toBe(true); expect(JOB.id).toBe(CLASSIC.id); expect(b.day).toBe(1 + n);
  });
  it('nobody runs one until they have done a few with you, but they can go along', () => {
    const b = books(hand('carpenter', 4, { jobs: 4 }), hand('labourer', 4)), s = B.sign(b, big, 3000); expect(A.sendOut(b, s, ['carpenter'])).toBe(false); expect(A.sendOut(b, s, ['carpenter', 'labourer'])).toBe(true);
  });
  it('good people are quicker, score higher and get fewer callbacks', () => {
    const go = (k: number) => { let days = 0, score = 0, cb = 0, n = 0; for (const j of jobs) { const b = books(hand('carpenter', k)), s = B.sign(b, j, j.payout); s.away = { crew: ['carpenter'], hours: 0, total: 0, skill: k, mine: false }; const r = A.scoreAway(s); score += r.score; cb += +r.callback; n++; days += A.daysFor(s, b.staff); } return [days / n, score / n, cb / n]; };
    const [d1, s1, c1] = go(1), [d3, s3, c3] = go(3), [d5, s5, c5] = go(5); expect(d1).toBeGreaterThan(d3); expect(d3).toBeGreaterThan(d5); expect(s1).toBeLessThan(70); expect(s3).toBeGreaterThan(s1 + 12); expect(s5).toBeGreaterThan(93); expect(c1).toBeGreaterThan(0.2); expect(c3).toBeLessThan(0.15); expect(c5).toBe(0);
  });
  it('two go faster than one, and your own posts lift a green crew', () => {
    const b = books(hand('labourer', 2), hand('carpenter', 3)), s = B.sign(b, jobs.find(j => j.budgetHours > 30)!, 3000); expect(A.daysFor(s, b.staff)).toBeLessThan(A.daysFor(s, [b.staff[1]]));
    const a = { crew: ['x'], hours: 0, total: 0, skill: 1, mine: false }; s.away = a; const plain = A.scoreAway(s).score; s.away = { ...a, mine: true }; expect(A.scoreAway(s).score).toBeGreaterThan(plain);
  });
  it('a no-show costs the day but no pay, and they cannot cancel on a job somebody is on', () => {
    const b = books(hand('labourer', 3, { sure: 0 })), s = B.sign(b, big, 3000); A.sendOut(b, s, ['labourer']); const cash = b.cash; for (let i = 0; i < 12; i++) { b.day++; A.dayOut(b); } expect(b.cash).toBe(cash); expect(s.away!.hours).toBe(0); expect(b.staff[0].missed).toBe(12); expect(B.daysLate(b, s.id)).toBeGreaterThan(3); expect(B.dropped(b)).toEqual([]);
    B.letGo(b, 'labourer'); b.day++; A.dayOut(b); expect(s.away).toBeUndefined(); // it comes back to you
  });
  it('you can call them back once the posts are in and build it yourself, and lumber is not paid for twice', () => {
    const b = books(hand('carpenter', 3)), s = B.sign(b, big, 3000); A.sendOut(b, s, ['carpenter']); expect(A.callBack(s)).toBe(false); while (!s.job) { b.day++; A.dayOut(b); } expect(A.callBack(s)).toBe(true); expect(A.free(b).length).toBe(1); expect(A.material(s)).toBe(0);
    pickJob(s.spec); const t = J.takeoff(big.actualFt); expect(s.job!.ground.boards).toBe(t.boards); expect(J.remaining(s.job!).posts).toBe(0); expect(J.stageOf({ ...s.job!, rigOut: true })).toBe('Setup'); pickJob(CLASSIC);
    const c = books(hand('carpenter', 3)), own = c.signed, x = B.sign(c, big, 3000); pickJob(big); const lot = J.lumberFor(big.actualFt), full = A.material(x); B.buyAhead(c, x, lot); expect(A.material(x)).toBeLessThan(full - J.orderCost(lot) * 0.9); expect(own.length).toBe(1); pickJob(CLASSIC);
  });
  it('a crew cannot hide a bad dig of yours, and calling them back does not make their dig yours', () => {
    const dug = (depth: number, lean: number) => { pickJob(big); const j = J.newJob(); J.accept(j, true); J.layout(j, J.sectionsFor(big.actualFt)); j.tear.fill(1); j.old.forEach(o => { o.at = 'crate'; }); j.holes.forEach(h => { h.depth = depth; h.set = true; h.lean = lean; }); J.nextDay(j); pickJob(CLASSIC); return j; };
    const end = (j: J.Job) => { const b = books(hand('carpenter', 5)), s = B.sign(b, big, 3000); s.job = j; expect(A.sendOut(b, s, ['carpenter'])).toBe(true); s.away!.skill = 5; return A.scoreAway(s); };
    const good = end(dug(50, 0)), bad = end(dug(30, 3)); expect(good.score).toBeGreaterThan(95); expect(good.callback).toBe(false); expect(bad.score).toBeLessThan(50); expect(bad.callback).toBe(true); expect(JOB.id).toBe(CLASSIC.id);
    const b = books(hand('carpenter', 1)), s = B.sign(b, big, 3000); A.sendOut(b, s, ['carpenter']); while (!s.job) { b.day++; A.dayOut(b); } const was = A.scoreAway(s); A.callBack(s); A.sendOut(b, s, ['carpenter']); expect(A.scoreAway(s)).toEqual(was); expect(s.away!.mine).toBe(false);
    s.away!.call = 'boards'; A.pickUp(b, s, 1); const told = A.scoreAway(s); expect(told.score).toBeLessThan(was.score); A.callBack(s); A.sendOut(b, s, ['carpenter']); expect(A.scoreAway(s)).toEqual(told);
  });
  it('material and the pool kit are only paid for once, however often you call them back', () => {
    for (const spec of [big, { ...big, pool: true }, { ...big, kind: 'chain' as const }]) {
      pickJob(spec); const j = J.newJob(); J.accept(j, true); J.layout(j, J.sectionsFor(spec.actualFt)); j.tear.fill(1); j.old.forEach(o => { o.at = 'crate'; }); j.holes.forEach(h => { h.depth = 50; h.set = true; }); J.nextDay(j); pickJob(CLASSIC);
      const b = books(hand('carpenter', 5)), s = B.sign(b, spec, 3000); s.job = j; expect(A.material(s)).toBeGreaterThan(100); A.sendOut(b, s, ['carpenter']); const cash = b.cash; for (let i = 0; i < 3; i++) { expect(A.callBack(s)).toBe(true); expect(A.material(s)).toBe(0); expect(A.sendOut(b, s, ['carpenter'])).toBe(true); } expect(b.cash).toBe(cash);
      expect(s.job.ground.boards).toBeGreaterThan(0);
    }
    const b = books(hand('carpenter', 3)), s = B.sign(b, big, 3000), full = A.material(s); A.sendOut(b, s, ['carpenter']); B.letGo(b, 'carpenter'); b.day++; A.dayOut(b); expect(s.away).toBeUndefined(); expect(A.material(s)).toBeLessThan(full / 2);
  });
  it('you are not out of money while somebody is out earning, and they take the lumber out of your yard', () => {
    const b = books(hand('carpenter', 3)), s = B.sign(b, big, 3000); pickJob(big); B.buyAhead(b, s, J.lumberFor(big.actualFt)); pickJob(CLASSIC); expect(B.roomInYard(b)).toBe(false); A.sendOut(b, s, ['carpenter']); expect(B.roomInYard(b)).toBe(true);
    b.cash = -B.BANK.floor; b.debt = B.BANK.max; expect(B.broke(b)).toBe(false); delete s.away; expect(B.broke(b)).toBe(true);
  });
  it('pays, but less than doing it yourself', () => {
    const nets = (k: number) => { const l = jobs.filter(j => j.budgetHours < 40).slice(0, 60).map(j => { const b = books(hand('carpenter', k, { rate: 21 + (k - 2) * 2 })); b.cash = 20000; run(b, j, ['carpenter']); return [B.jobNet(b, j.id) + b.invoices[0].amt, j.payout]; }); return l.reduce((t, [n, p]) => t + n / p, 0) / l.length; };
    const [n1, n3, n5] = [nets(1), nets(3), nets(5)]; console.log('share of the price kept, green to best', n1.toFixed(2), n3.toFixed(2), n5.toFixed(2)); expect(n1).toBeGreaterThan(0.05); expect(n3).toBeGreaterThan(n1); expect(n5).toBeGreaterThan(n3); expect(n5).toBeLessThan(0.6);
  });
});
