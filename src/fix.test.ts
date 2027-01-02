import { describe, expect, it } from 'vitest';
import * as B from './biz';
import * as F from './fix';
import { CLASSIC, pickJob } from './config';

const books = (): B.Books => ({ ...B.fresh('grind'), day: 1, jobs: 0 });
const all = Array.from({ length: 200 }, (_, d) => F.calls(d)).flat(), go = (kind: F.FixKind) => { const c = all.find(x => x.kind === kind)!, b = books(), f = F.quoteFix(b, c, c.max)!; pickJob(F.fixSpec(f)); const j = F.brokenFence(kind); f.step = 'clear'; return { b, f, j }; };

describe('repair calls', () => {
  it('come about every second day, always after rain, and never on the first', () => {
    expect(F.calls(0)).toEqual([]); expect(all.length).toBeGreaterThan(90); expect(all.length).toBeLessThan(170); expect(new Set(all.map(c => c.kind)).size).toBe(3); expect(new Set(all.map(c => c.lot)).size).toBe(3);
    for (let d = 1; d < 200; d++) { const c = F.calls(d); if (B.weatherOf(d - 1) === 'rain') expect(c[0].kind).toBe('section'); if (c.length === 2) expect(c[0].customer).not.toBe(c[1].customer); }
  });
  it('are quoted, and too rich loses them', () => {
    const won = (m: number) => all.filter(c => F.quoteFix(books(), c, Math.round(c.fair * m))).length / all.length; expect(won(0.9)).toBe(1); expect(won(1)).toBeGreaterThan(0.7); expect(won(1.3)).toBeGreaterThan(0.05); expect(won(1.3)).toBeLessThan(0.35);
    const b = books(); expect(F.quoteFix(b, all[0], all[0].max + 10)).toBeNull(); expect(b.lost).toEqual([all[0].id]);
  });
  it('a gate: off, plumb the post, hang it right', () => {
    const { b, f, j } = go('gate'); expect(j.holes[0].lean).toBeGreaterThan(1); expect(F.clearIt(f, j, 1)).toBe(false); expect(F.clearIt(f, j, 9)).toBe(true); expect(j.gateGap).toBeNull(); j.holes[0].lean = 0; j.gateGap = 0.75;
    const cash = b.cash, r = F.closeFix(b, f, j); expect(r.score).toBe(100); expect(r.stars).toBe(5); expect(b.cash).toBe(cash + f.price); expect(b.rep).toBe(52); expect(b.fixes).toBe(1); expect(b.lost).toContain(f.id); b.day++; B.morning(b); expect(b.fixes).toBe(0);
  });
  it('a post set shallow and crooked shows; a section is stripped and built', () => {
    const p = go('post'); F.clearIt(p.f, p.j, 9); expect(p.j.holes[F.FIX.at].set).toBe(false); Object.assign(p.j.holes[F.FIX.at], { set: true, depth: 40, lean: 0.9 }); const r = F.closeFix(p.b, p.f, p.j); expect(r.score).toBe(45); expect(r.stars).toBe(2); expect(p.b.rep).toBe(47);
    const s = go('section'); expect(s.j.sections[F.FIX.at]).toBeLessThan(1); F.clearIt(s.f, s.j, 9); expect(s.j.sections[F.FIX.at]).toBe(0); expect(s.j.scraps).toBe('lawn'); pickJob(CLASSIC);
  });
  it('pay for the day but not much more, so fences are still the living', () => { for (const k of ['gate', 'post', 'section'] as const) { const n = F.FIXES[k].fair - F.FIXES[k].cost - B.TERMS.overhead; expect(n).toBeGreaterThan(50); expect(n).toBeLessThan(300); } });
  it('dropping a call still burns half the day', () => { const b = books(), f = F.quoteFix(b, all[0], all[0].fair)!; F.dropFix(b, f); expect(b.fixes).toBe(1); expect(b.lost).toContain(f.id); });
});
