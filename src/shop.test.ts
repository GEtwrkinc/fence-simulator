import { afterEach, describe, expect, it } from 'vitest';
import * as A from './away';
import * as B from './biz';
import * as J from './job';
import { CLASSIC, JOB, makeBoard, pickJob } from './config';

afterEach(() => pickJob(CLASSIC));
const books = (x: Partial<B.Books> = {}): B.Books => ({ ...B.fresh('grind'), day: 20, jobs: 30, cash: 60000, shop: true, ...x });
const hand = (id: string, role: J.Mate['role'], more: Partial<B.Hand> = {}): B.Hand => ({ id, name: id, role, skill: 4, sure: 1, rate: 20, want: 20, jobs: 6, missed: 0, sore: 0, ...more });
const board = Array.from({ length: 80 }, (_, d) => makeBoard(d)).flat();
describe('adding to the shop', () => {
  it('needs the shop, costs a bit every day, and sells with the shop', () => {
    const b = books({ shop: undefined }); expect(B.buyUp(b, 'loaded')).toBe(false); b.shop = true; const o = B.overhead(b), cash = b.cash;
    for (const u of B.UPGRADES) { expect(B.up(b, u.id)).toBe(false); expect(B.buyUp(b, u.id)).toBe(true); expect(B.buyUp(b, u.id)).toBe(false); expect(B.up(b, u.id)).toBe(true); } expect(cash - b.cash).toBe(15000); expect(B.overhead(b)).toBe(o + 50); expect(B.shopWorth(b)).toBe(24000);
    const was = b.cash; expect(B.sellShop(b)).toBe(true); expect(b.cash).toBe(was + 24000); expect(B.up(b, 'loaded')).toBe(false); expect(B.overhead(b)).toBe(B.TERMS.overhead);
  });
  it('the night before, the stone and everything in the yard gets loaded for the length you are going by', () => {
    const short = board.find(j => j.saidFt < j.actualFt)!, small = board.find(j => j.yardLumber && j.saidFt === j.actualFt)!;
    for (const tape of [false, true]) { pickJob(short); const j = J.newJob(); J.accept(j, tape); const n = J.postsAt(tape ? JOB.actualFt : JOB.saidFt).length; expect(J.nightLoad(j)).toBe(Math.ceil(n / 5)); expect(j.bed.bags).toBe(n); J.layout(j, J.sectionsFor(JOB.actualFt)); expect(J.shortList(j).some(x => x.mat === 'bags')).toBe(!tape); }
    pickJob(small); const k = J.newJob(); J.accept(k, true); J.nightLoad(k); expect(J.shortList(k)).toEqual([]); expect(J.yardBill(k)).toBeGreaterThan(50); expect(J.stageOf(k)).not.toBe('Stone');
    pickJob(short); const p = J.newJob(); J.accept(p, true); J.prepaid(p, J.lumberFor(JOB.actualFt)); J.nightLoad(p); expect(J.shortList(p)).toEqual([]); // bought ahead, so it was sitting in the yard
  });
  it('tools for the crew save the lease, one job a day', () => {
    const spend = (ups?: string[]) => { const b = books({ ups, staff: [hand('a', 'carpenter'), hand('b', 'labourer')] }), olds = board.filter(j => j.oldPosts.length), one = olds[0], two = olds.find(j => j.lot !== one.lot)!; for (const [j, who] of [[one, 'a'], [two, 'b']] as const) { A.sendOut(b, B.sign(b, j, 3000), [who]); } b.day++; A.dayOut(b); return b.ledger.filter(e => e.what.startsWith('Lease')).length; };
    expect(spend()).toBe(2); expect(spend(['tools'])).toBe(1);
  });
  it('room for more people: two of each, one of each on your site, and the other covers when they do not show', () => {
    const b = books({ staff: [hand('a', 'carpenter'), hand('b', 'labourer')] }); expect(B.hire(b, hand('c', 'carpenter'))).toBe(false); b.ups = ['people']; expect(B.hire(b, hand('c', 'carpenter'))).toBe(true); expect(B.hire(b, hand('d', 'carpenter'))).toBe(false);
    expect(B.handsFree(b)).toBe(2); expect(B.spares(b).map(h => h.id)).toEqual(['c']); expect(B.rollCall(b).here.map(h => h.id)).toEqual(['a', 'b']); B.bring(b, 'c'); expect(B.withYou(b).map(h => h.id)).toEqual(['c', 'b']); b.staff[0].sure = 0; const r = B.rollCall(b); expect(r.here.map(h => h.id)).toEqual(['a', 'b']); expect(r.missing.map(h => h.id)).toEqual(['c']);
    expect(B.sellShop(b)).toBe(false); B.letGo(b, 'c'); expect(B.sellShop(b)).toBe(true);
  });
  it('a spare who never gets sent out quits, one who does go out stays', () => {
    const go = (sent: boolean) => { const b = books({ ups: ['people'], staff: [hand('a', 'carpenter'), hand('c', 'carpenter')] }), crew = [b.staff[0]]; for (let i = 0; i < 3; i++) { if (sent) B.afterJob(b, [b.staff[1]], false); B.afterJob(b, crew); } return b.staff.length; }; expect(go(false)).toBe(1); expect(go(true)).toBe(2);
  });
  it('a busy night is never cut short: every crew that finished gets its line', () => {
    const b = books({ staff: ['a', 'c'].map(x => hand(x, 'carpenter')).concat(['b', 'd'].map(x => hand(x, 'labourer'))), ups: ['people'], rep: 50, news: Array.from({ length: 6 }, () => ({ day: 20, text: 'old' })) }), L = [0, 1, 2].map(lot => board.find(j => j.lot === lot && j.saidFt === j.actualFt)!);
    L.forEach((j, i) => { const s = B.sign(b, j, 3000); A.sendOut(b, s, [b.staff[i].id]); }); let most = 0; for (let i = 0; i < 9; i++) { b.day++; const say = A.dayOut(b); most = Math.max(most, say.length); expect(b.news.slice(-say.length || b.news.length).filter(n => n.text !== 'old').length).toBeGreaterThanOrEqual(say.length); } expect(b.jobs).toBe(33); expect(most).toBeGreaterThan(2);
  });
  it('testing has the room and the tools, and still loads by hand', () => { const b = books({ mode: 'test', shop: undefined }); expect(B.up(b, 'people')).toBe(true); expect(B.up(b, 'tools')).toBe(true); expect(B.up(b, 'loaded')).toBe(false); });
});
