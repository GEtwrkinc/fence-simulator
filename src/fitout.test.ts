import { describe, expect, it } from 'vitest';
import * as B from './biz';
import { makeBoard } from './config';
import * as T from './fitout';

const books = (x: Partial<B.Books> = {}): B.Books => ({ ...B.fresh('grind'), day: 20, jobs: 30, cash: 50000, ...x });
describe('fitting out your trucks', () => {
  it('goes on your own trucks only, once, for cash', () => {
    const b = books(); expect(T.bolt(b, '19', 'rack')).toBe(false); b.lease.push('19'); expect(T.bolt(b, '19', 'rack')).toBe(false);
    expect(T.bolt(b, 'dino', 'rack')).toBe(true); expect(T.bolt(b, 'dino', 'rack')).toBe(false); expect(b.cash).toBe(50000 - 1400); expect(T.bolt(b, 'dino', 'nothing')).toBe(false);
    b.cash = 100; expect(T.bolt(b, 'dino', 'box')).toBe(false); expect(b.cash).toBe(100);
  });
  it('helps only the truck it is on', () => {
    const b = books({ assets: ['19'] }); T.bolt(b, 'dino', 'rack'); T.bolt(b, 'dino', 'box');
    expect([T.loadRate(b, 'dino'), T.loadRate(b, '19')]).toEqual([2, 1]); expect([T.kitCost(b, 'dino', 45), T.kitCost(b, '19', 45)]).toEqual([11, 45]);
  });
  it('takes one set of wheels at a time and buys the old ones back', () => {
    const b = books(); T.bolt(b, 'dino', 'alloy'); const was = b.cash; expect(T.swaps(b, 'dino', 'mud')?.id).toBe('alloy'); T.bolt(b, 'dino', 'mud');
    expect(T.partsOn(b, 'dino').map(p => p.id)).toEqual(['mud']); expect(b.cash).toBe(was + 1320 - 2600);
  });
  it('a lettered truck lifts quotes, once', () => {
    const b = books({ assets: ['19'] }), was = B.looks(b); T.bolt(b, 'dino', 'letters'); expect(B.looks(b)).toBeCloseTo(was * 1.02); T.bolt(b, '19', 'letters'); expect(B.looks(b)).toBeCloseTo(was * 1.02);
    const j = makeBoard(20)[0]; expect(B.ceiling(b, j)).toBeGreaterThanOrEqual(B.ceiling(books({ assets: ['19'] }), j));
  });
  it('goes with the truck when you sell it, and never makes money', () => {
    const b = books({ assets: ['19'] }), bare = B.sellPrice(b, '19'), cash = b.cash; for (const p of T.PARTS) T.bolt(b, '19', p.id); const paid = cash - b.cash;
    const worth = B.sellPrice(b, '19') - bare; expect(worth).toBeGreaterThan(0); expect(worth).toBeLessThan(paid); B.sell(b, '19'); expect(b.fit?.['19']).toBeUndefined(); b.assets.push('19'); expect(T.partsOn(b, '19')).toEqual([]);
  });
  it('costs nothing in testing, and a new company keeps its name but not its parts', () => {
    const b: B.Books = { ...B.fresh('test'), day: 0, jobs: 0 }; for (const p of T.PARTS) { expect(T.bolt(b, 'yacht', p.id)).toBe(true); T.unbolt(b, 'yacht', p.id); } expect(b.cash).toBe(B.START.test); T.bolt(b, 'yacht', 'letters');
    T.setBrand(b, 'Test Fences', 2); B.startOver(b, 'grind'); expect(b.fit).toBeUndefined(); expect(T.nameOf(b)).toBe('Test Fences'); expect(T.colorOf(b)).toBe(T.COLORS[2][1]);
  });
  it('cleans up whatever gets typed', () => {
    expect(T.cleanName('  <img src=x>  A & B\n Fence ')).toBe('img src x A & B Fence'); expect(T.cleanName('Clôture Été')).toBe('Clôture Été'); expect([...T.cleanName('x'.repeat(90))].length).toBe(T.NAME_MAX); expect(T.cleanName('<>"`')).toBe('');
    const b = books(); expect(T.nameOf(b)).toBe(T.NO_NAME); T.setBrand(b, '   ', 99); expect(T.nameOf(b)).toBe(T.NO_NAME); expect(T.colorOf(b)).toBe(T.COLORS[0][1]);
  });
});
