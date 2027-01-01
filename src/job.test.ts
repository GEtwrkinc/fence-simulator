import { describe, expect, it } from 'vitest';
import { JOB, MAT_KEYS, MATS, Mat } from './config';
import * as J from './job';

const fill = (j: J.Job, ft: number) => { const t = J.takeoff(ft); MAT_KEYS.forEach(m => { j.stock = {}; while (j.bed[m] < t[m]) J.load(j, m, 1); }); };
function play(j: J.Job, o: { depth?: number; lean?: number; gap?: number } = {}) {
  J.layout(j, 8);
  j.holes.forEach((h, i) => { J.dig(j, i, 0.01, false); h.depth = o.depth ?? 50; });
  j.holes.forEach((_, i) => J.setPost(j, i, o.lean ?? 0));
  j.sections.forEach((_, i) => J.build(j, i, 1));
  J.hangGate(j, o.gap ?? 0.75);
  J.cleanUp(j);
}

describe('job', () => {
  it('keeps sections equal and at or under 8 ft', () => {
    const p = J.postsAt(64), gaps = p.slice(2).map((v, i) => v - p[i + 1]);
    expect(p.length).toBe(10);
    gaps.forEach(g => expect(g).toBeCloseTo(7.5));
    expect(p.at(-1)).toBeCloseTo(64);
  });
  it('pile steps land exactly on the takeoff, so a perfect load is possible', () => {
    for (const ft of [56, 64]) { const t = J.takeoff(ft); (Object.keys(t) as Mat[]).forEach(m => expect(t[m] % MATS[m].step).toBe(0)); }
  });
  it('scores a clean job 100 and pays the pool', () => {
    const j = J.newJob(); J.accept(j, true); fill(j, 64); play(j);
    j.hours = 15;
    const r = J.inspect(j);
    expect(r.score).toBe(100); expect(r.callback).toBe(false); expect(r.pool).toBe(45);
  });
  it('comes up short when the customer number is trusted', () => {
    const j = J.newJob(); J.accept(j, false); fill(j, JOB.saidFt);
    expect(J.shortList(j)).toEqual([]);
    J.layout(j, 8);
    expect(J.shortList(j)).toEqual([{ mat: 'posts', n: 1 }, { mat: 'rails', n: 3 }, { mat: 'boards', n: 16 }, { mat: 'bags', n: 2 }]);
    J.load(j, 'posts', 1);
    expect(j.extraTrip).toBe(true);
  });
  it('the yard runs out of concrete and a delivery to the yard restocks it', () => {
    const j = J.newJob(); J.accept(j, true);
    while (J.load(j, 'bags', 1));
    expect(j.bed.bags).toBe(12); expect(j.stock.bags).toBe(0);
    expect(J.order(j, 'yard', { ...J.emptyBed(), bags: 8 })).toBe(true);
    expect(J.order(j, 'yard', { ...J.emptyBed(), bags: 8 })).toBe(false); // one at a time
    J.deliver(j); expect(j.order).toBe(null); expect(j.stock.bags).toBe(8);
  });
  it('a site delivery counts once ordered, can be built from, and one order costs no points', () => {
    const j = J.newJob(); J.accept(j, true); fill(j, 64); j.bed.bags = 12;
    expect(J.stageOf(j)).toBe('Load');
    J.order(j, 'site', { ...J.emptyBed(), bags: 8 });
    expect(J.stageOf(j)).toBe('Layout'); expect(J.shortList(j)).toEqual([{ mat: 'bags', n: 8 }]);
    J.deliver(j); play(j); j.hours = 15;
    expect(J.inspect(j).score).toBe(100); expect(j.ground.bags + j.bed.bags).toBe(0);
  });
  it('unloading and picking up never loses or makes material', () => {
    const j = J.newJob(); J.accept(j, true); fill(j, 64); const t = J.takeoff(64);
    while (J.unload(j, 'site')); expect(j.ground).toEqual(t); expect(j.bed).toEqual(J.emptyBed());
    while (J.pickUp(j)); expect(j.bed).toEqual(t); expect(j.ground).toEqual(J.emptyBed());
  });
  it('dings extra deliveries and leftovers on the lawn', () => {
    const j = J.newJob(); J.accept(j, true); fill(j, 64); play(j); j.hours = 15; j.orders = 2; j.ground.bags = 2;
    expect(J.inspect(j).score).toBe(93);
  });
  it('a callback wipes the pool', () => {
    for (const o of [{ depth: 40 }, { lean: 0.8 }, { gap: 0.25 }]) {
      const j = J.newJob(); J.accept(j, true); fill(j, 64); play(j, o); j.hours = 10;
      expect(J.inspect(j)).toMatchObject({ callback: true, pool: 0 });
    }
  });
  it('augering the marked post hits gas once, hand digging does not', () => {
    const j = J.newJob(); J.accept(j, true); J.layout(j, 8);
    expect(J.dig(j, JOB.gasLinePost, 3, false)).toBe('ok');
    expect(J.dig(j, JOB.gasLinePost, 0.1, true)).toBe('gas');
    expect(J.dig(j, JOB.gasLinePost, 0.1, true)).toBe('ok');
  });
  it('cannot build with an empty truck', () => {
    const j = J.newJob(); J.accept(j, true); J.layout(j, 8);
    J.build(j, 0, 1); expect(j.sections[0]).toBe(0);
    expect(J.hangGate(j, 0.75)).toBe(false);
  });
  it('walks through the stages in order', () => {
    const j = J.newJob(); expect(J.stageOf(j)).toBe('Brief');
    J.accept(j, true); expect(J.stageOf(j)).toBe('Load');
    fill(j, 64); expect(J.stageOf(j)).toBe('Layout');
    play(j); expect(J.stageOf(j)).toBe('Inspect');
  });
});
