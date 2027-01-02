import { describe, expect, it } from 'vitest';
import * as A from './away';
import * as B from './biz';
import * as P from './phone';
import { JobSpec, makeBoard } from './config';

const hand = (role: 'labourer' | 'carpenter', skill: number): B.Hand => ({ id: role, name: role === 'labourer' ? 'Lou' : 'Cam', role, skill, sure: 1, rate: 20, want: 20, jobs: 0, missed: 0, sore: 0 });
const books = (...staff: B.Hand[]): B.Books => ({ ...B.fresh('grind'), day: 1, jobs: 0, cash: 20000, staff }), jobs = Array.from({ length: 60 }, (_, d) => makeBoard(d)).flat();
const sent = (spec: JobSpec, k = 3) => { const b = books(hand('carpenter', k)), s = B.sign(b, spec, 3000); A.sendOut(b, s, ['carpenter']); return { b, s }; };
/** Run one to the end, answering with `pick` or letting it ring. */
const play = (spec: JobSpec, k: number, pick?: (t: P.Topic) => number) => { const { b, s } = sent(spec, k); let n = 0, calls = 0; while (b.signed.length && n++ < 40) { if (s.away?.call) { calls++; if (pick) A.pickUp(b, s, pick(s.away.call)); } b.day++; A.dayOut(b); } return { b, calls, days: n, stars: b.reviews[0].stars, cb: b.reviews[0].text.includes('call them back'), net: B.jobNet(b, spec.id) + b.invoices[0].amt }; };

describe('calls from a crew on its own', () => {
  it('green people call more, never twice about the same thing, and every job still gets finished', () => {
    const count = (k: number) => jobs.reduce((t, j) => t + play(j, k).calls, 0); expect(count(1)).toBeGreaterThan(count(5) * 1.3);
    const seen = new Set<string>(); for (const j of jobs) { const { b, s } = sent(j, 2), had: string[] = []; let n = 0; while (b.signed.length && n++ < 40) { const c = s.away?.call; if (c) { seen.add(c); expect(had).not.toContain(c); had.push(c); } b.day++; A.dayOut(b); } expect(b.signed.length).toBe(0); } expect([...seen].sort()).toEqual(['boards', 'gas', 'gate', 'late', 'line', 'rock']);
  });
  it('answering right beats letting a green crew guess, and guessing hardly hurts a good one', () => {
    const avg = (k: number, pick?: (t: P.Topic) => number) => { const r = jobs.map(j => play(j, k, pick)); return [r.reduce((t, x) => t + x.stars, 0), r.filter(x => x.cb).length, r.reduce((t, x) => t + x.net, 0)].map(x => +(x / r.length).toFixed(2)); };
    const good = (t: P.Topic) => P.CALLS[t].good, [g1, c1, n1] = avg(1), [a1, d1, m1] = avg(1, good), [g5] = avg(5), [a5] = avg(5, good); console.log('green: guess', g1, c1, n1, 'answered', a1, d1, m1, '| best', g5, a5);
    expect(a1).toBeGreaterThan(g1); expect(d1).toBeLessThan(c1); expect(m1).toBeGreaterThan(n1); expect(Math.abs(a5 - g5)).toBeLessThan(0.05);
  });
  it('the same call waits all day, answering clears it, and nothing is asked when nobody came in', () => {
    const j = jobs.find(x => sent(x, 1).s.away!.call)!, { b, s } = sent(j, 1), c = A.onPhone(b, s)!; expect(A.calling(b)).toBe(s); expect(c.name).toBe('Cam'); expect(c.picks.length).toBeGreaterThan(1); expect(A.onPhone(b, s)).toEqual(c); expect(A.pickUp(b, s, 0)).not.toBe(''); expect(A.calling(b)).toBeUndefined(); expect(A.pickUp(b, s, 0)).toBe('');
    const no = books({ ...hand('carpenter', 1), sure: 0 }), t = B.sign(no, j, 3000); A.sendOut(no, t, ['carpenter']); expect(t.away!.call).toBeUndefined();
  });
  it('staying late finishes today at time and a half', () => {
    let hit = 0; for (const j of jobs) { const { b, s } = sent(j, 3); let n = 0; while (b.signed.length && n++ < 40) { if (s.away!.call === 'late') { const was = !!s.job, cash = b.cash; A.pickUp(b, s, 0); b.day++; A.dayOut(b); expect(was ? b.signed.length === 0 : !!s.job).toBe(true); expect(cash - b.cash).toBeGreaterThan(12 * 20); hit++; break; } b.day++; A.dayOut(b); } } expect(hit).toBeGreaterThan(3);
  });
  it('shallow posts are still shallow if you take the job back, and calling back does not let them ask for the gate money twice', () => {
    const j = jobs.find(x => (x.rock?.length ?? 0) > 1)!, { b, s } = sent(j, 5); s.away!.call = 'rock'; A.pickUp(b, s, 2); let n = 0; while (!s.job && n++ < 20) { b.day++; A.dayOut(b); } expect(s.job!.holes.filter(h => h.depth < 48).length).toBe(j.rock!.length);
    s.away!.asked = ['rock', 'gate']; A.callBack(s); A.sendOut(b, s, ['carpenter']); expect(s.away!.asked).toContain('gate'); expect(s.away!.flop).toBe(true); expect(s.away!.adj).toBeLessThan(0);
  });
});
