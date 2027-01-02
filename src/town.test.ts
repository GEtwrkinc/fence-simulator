import { describe, expect, it } from 'vitest';
import * as B from './biz';
import { makeBoard, STREETS, TOWN } from './config';
import * as T from './town';

const r = { score: 95, stars: 5, said: 'Good.' }, on = (lot: number, from = 1) => { for (let d = from; ; d++) { const j = makeBoard(d).find(x => x.lot === lot); if (j) return j; } };
const cross = (a: number[], b: number[], c: number[], d: number[]) => { const o = (p: number[], q: number[], s: number[]) => Math.sign((q[0] - p[0]) * (s[1] - p[1]) - (q[1] - p[1]) * (s[0] - p[0])); return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b); };
const segs = (p: [number, number][]) => p.slice(1).map((q, i) => [p[i], q]);

describe('fences that stay up', () => {
  it('a finished job is written down when it closes, and stands where it was built', () => {
    const b = { ...B.fresh('test'), day: 3, jobs: 0 } as B.Books, j = on(1); B.sign(b, j, 3000); B.closeJob(b, j, { score: 96, callback: false }, 10);
    expect(b.work!.length).toBe(1); const s = T.standsAt(b.work![0]); expect(s.pins[0][0]).toBeCloseTo(j.pins[0][0] - 120); expect(s.pins.length).toBe(j.pins.length); B.startOver(b, 'grind'); expect(b.work!.length).toBe(1);
  });
  it('it moves over when the street is needed, keeps its shape, and the oldest goes when the street is full', () => {
    let w: T.Done[] = []; for (let d = 1; d < 40; d++) { for (const j of makeBoard(d)) { w = T.settle(T.putUp(w, j, d, r), []); } }
    for (let lot = 0; lot < STREETS.length; lot++) { const here = w.filter(x => x.lot === lot), spots = here.map(x => x.plot); expect(here.length).toBe(T.plotsOn(lot).length + 1); expect(new Set(spots).size).toBe(spots.length); expect(here[here.length - 1].day).toBe(39); }
    const all = T.settle(w, [0, 1, 2]); expect(all.every(x => x.plot !== undefined)).toBe(true); expect(T.settle(all, [0])).toBe(all);
    for (const d of all) { const p = T.standsAt(d).pins; d.pins.slice(1).forEach((q, i) => expect(Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1])).toBeCloseTo(Math.hypot(q[0] - d.pins[i][0], q[1] - d.pins[i][1]), 1)); }
  });
  it('no two yards overlap, whatever shape lands on them, and none cross a working lot, a road or an old fence', () => {
    for (let d = 1; d < 160; d++) for (const big of [makeBoard(d)[2]]) for (let lot = 0; lot < 3; lot++) {
      const plots = T.plotsOn(lot), lines = plots.map(p => segs(T.onPlot(big.pins, lot, p))), work = segs(makeBoard(d + 1)[2].pins.map(([x, z]) => [x + STREETS[lot].dx, z] as [number, number]));
      for (let i = 0; i < lines.length; i++) for (const s of lines[i]) { for (const o of [...lines.slice(i + 1).flat(), ...work, ...TOWN.flatMap(t => segs(t.pins))]) expect(cross(s[0], s[1], o[0], o[1]), `day ${d} lot ${lot} plot ${plots[i]}`).toBe(false);
        for (const [x, z] of s) { expect(z).toBeLessThan(-8); expect(z).toBeGreaterThan(-127); const X = x - STREETS[lot].dx; if (z > -80) expect(X > 157 && X < 167).toBe(false); expect(Math.hypot(X - 162, z + 85)).toBeGreaterThan(13); } }
    }
  });
});
