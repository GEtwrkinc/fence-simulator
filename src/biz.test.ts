import { describe, expect, it } from 'vitest';
import * as B from './biz';
import { CLASSIC, makeBoard, pickJob } from './config';

const books = (mode: B.Books['mode'] = 'grind'): B.Books => ({ ...B.fresh(mode), day: 0, jobs: 0 });

describe('running the company', () => {
  it('the grind starts with little and owns only the old truck', () => {
    const g = books(), t = books('test');
    expect(g.cash).toBe(B.START.grind); expect(B.has(g, 'dino')).toBe(true); expect(B.has(g, 'mammoth')).toBe(false); expect(B.has(g, 'build')).toBe(false);
    expect(B.ASSETS.every(a => B.has(t, a.id))).toBe(true);
    g.lease.push('build'); expect(B.has(g, 'build')).toBe(true); B.morning(g); expect(B.has(g, 'build')).toBe(false); // a lease is one job
  });
  it('a lead has a price it will not go over, and a better name lifts it', () => {
    const leads = Array.from({ length: 12 }, (_, d) => makeBoard(d)).flat();
    for (const j of leads) { const L = B.lead(j, 50); expect(L.max).toBeGreaterThan(j.payout * 0.8); expect(L.max).toBeLessThan(j.payout * 1.45); expect(B.lead(j, 100).max).toBeGreaterThan(L.max); expect(B.lead(j, 0).max).toBeLessThan(L.max); }
    expect(new Set(leads.map(j => B.lead(j, 50).tip)).size).toBe(3);
    const won = leads.filter(j => B.quotePrice(j, 1.3) <= B.lead(j, 50).max).length; expect(won).toBeGreaterThan(0); expect(won).toBeLessThan(leads.length / 2); // swinging for it mostly loses
  });
  it('a quote that is too rich loses the lead; a win pays the deposit', () => {
    const b = books(), j = makeBoard(3)[0], L = B.lead(j, b.rep);
    expect(B.quote(b, j, L.max + 10)).toBe(false); expect(b.lost).toEqual([j.id]); expect(b.cash).toBe(B.START.grind); expect(b.won).toBeNull();
    const k = makeBoard(3)[1], p = B.lead(k, b.rep).max; expect(B.quote(b, k, p)).toBe(true); expect(b.won!.price).toBe(p); expect(b.cash).toBe(B.START.grind + b.won!.deposit); expect(b.won!.deposit).toBeCloseTo(p * 0.3, -2);
  });
  it('nothing comes in until the invoice is sent, then it pays a day or two later', () => {
    const b = books(), j = makeBoard(3)[1]; B.quote(b, j, j.payout); const dep = b.won!.deposit, inv = B.bill(b, j, false)!;
    expect(inv.amt).toBe(j.payout - dep); expect(b.won).toBeNull();
    for (let d = 0; d < 4; d++) { b.day++; B.morning(b); } expect(b.cash).toBe(B.START.grind + dep); expect(b.invoices.length).toBe(1);
    B.send(b, inv); expect(inv.due - b.day).toBeGreaterThanOrEqual(1); expect(inv.due - b.day).toBeLessThanOrEqual(2);
    b.day = inv.due; const paid = B.morning(b); expect(paid.length).toBe(1); expect(b.cash).toBe(B.START.grind + j.payout); expect(b.invoices.length).toBe(0); expect(B.jobNet(b, j.id)).toBe(j.payout);
  });
  it('a callback gets money held back and costs your name', () => {
    const b = books(), j = makeBoard(3)[1]; B.quote(b, j, j.payout); const dep = b.won!.deposit, inv = B.bill(b, j, true)!;
    expect(inv.amt).toBeLessThan(j.payout - dep); expect(inv.note).toContain('held back');
    expect(B.rate(b, 60, true)).toBeLessThan(0); expect(b.rep).toBe(38); expect(B.rate(b, 100, false)).toBe(5); b.rep = 99; B.rate(b, 100, false); expect(b.rep).toBe(100);
  });
  it('the bank lends up to a limit that grows with jobs, and charges for it', () => {
    const b = books(); expect(B.creditLimit(b)).toBe(3000); for (let i = 0; i < 3; i++) expect(B.borrow(b)).toBe(true); expect(B.borrow(b)).toBe(false); expect(b.debt).toBe(3000); expect(b.cash).toBe(4200);
    b.jobs = 4; expect(B.creditLimit(b)).toBe(5000); b.day++; B.morning(b); expect(b.cash).toBe(4170);
    expect(B.repay(b)).toBe(true); expect(b.debt).toBe(2000); b.cash = 0; expect(B.repay(b)).toBe(false);
    B.post(b, 'Lumber', -500); expect(b.cash).toBe(-500); b.day++; B.morning(b); expect(b.cash).toBe(-500 - 20 - 16); // line interest, then the overdraft charge
  });
  it('crew are paid by the hour, and the estimate covers material', () => {
    const b = books(); expect(B.wages(b, 10)).toBe(0); b.staff.push('labourer'); expect(B.wages(b, 10)).toBe(180); b.staff.push('carpenter'); expect(B.wages(b, 10)).toBe(460);
    pickJob(CLASSIC); const e = B.estimate(CLASSIC); expect(e).toBeGreaterThan(800); expect(e).toBeLessThan(CLASSIC.payout * 0.5);
  });
});
