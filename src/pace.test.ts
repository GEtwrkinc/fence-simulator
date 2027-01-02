import { describe, expect, it } from 'vitest';
import * as B from './biz';
import * as A from './away';
import * as F from './fix';
import * as C from './account';
import { poolJob } from './pool';
import { fencePrice, HOURS, JobSpec, makeBoard, pickJob, upgrade, CLASSIC } from './config';
import * as J from './job';

// Plays whole companies through the money rules, no graphics, to keep the long grind honest. Hours come from what the bot needs to do the same work.
interface Way { big?: boolean; crew?: boolean; used?: boolean; fixes?: boolean; sub?: boolean; stack?: boolean; greedy?: boolean; send?: boolean; quit?: number; fast?: boolean; upsell?: boolean; quote?: number; acct?: boolean; ups?: string[]; terms?: B.Term[]; score?: number; slow?: number; flop?: number }
interface Row { jobs: number; day: number; cash: number; debt: number; assets: string; rep: number }
function career(w: Way, jobs = 30) {
  const b: B.Books = { ...B.fresh('grind'), day: 0, jobs: 0, ...(w.terms ? { terms: w.terms } : {}) }, rows: Row[] = [], got: Record<string, number> = {}, net: number[] = []; B.setTown(b); let low = 0, fixes = 0, subs = 0, end = '', idle = 0, turns = 0, late = 0, sent = 0;
  const own = (id: string) => B.has(b, id), night = (on = false, job?: string) => { b.day++; B.morning(b, on, job); const n = b.jobs; A.dayOut(b); sent += b.jobs - n; b.invoices.forEach(i => B.send(b, i)); B.dropped(b); if (B.breakdown(b, 'dino')) got.tow = (got.tow ?? 0) + 1; B.checkGoals(b).forEach(g => (got[g.id] = b.jobs)); low = Math.min(low, b.cash); };
  const buy = () => { for (const a of B.ASSETS) { if (b.assets.includes(a.id)) continue; const ad = w.used ? B.usedAds(b).find(u => u.id === a.id) : undefined, pr = ad?.price ?? a.price; if (b.debt || b.cash < pr + 900) break; if (ad) B.buyUsed(b, ad); else { B.post(b, 'Bought', -pr); b.assets.push(a.id); } got['buy ' + a.id] = b.jobs; } if (b.assets.length === 4 && b.cash > B.SHOP.price + 1500) B.buyShop(b); for (const id of w.ups ?? []) if (b.shop && b.cash > B.UPGRADES.find(u => u.id === id)!.price + 1500 && B.buyUp(b, id)) got['up ' + id] = b.jobs; };
  const work = (spec: JobSpec, hrs: number) => { const { here } = B.rollCall(b), k = (w.slow ?? 1) * (here.length ? 1.04 : 1), h = hrs * k * B.WEATHER[B.weatherOf(b.day)].hours; B.post(b, 'Wages', -B.wages(b, h, here), spec.id); return { extra: B.extraDays(h, 1 + here.length), here, h }; };
  while (b.jobs < jobs && turns++ < 900) {
    B.openMarket(b.day);
    if (B.broke(b) && !B.bail(b)) { end = 'closed'; break; }
    while (b.cash < 0 && B.borrow(b)); while (b.debt > 0 && b.cash > 1800) B.repay(b); buy();
    for (const x of ['dino', ...(b.assets.includes('mammoth') ? ['mammoth'] : [])]) if (B.condition(b, x) < 46 && b.cash > 400) B.service(b, x, x);
    if (w.crew && (b.jobs >= 3 || w.quit === 0)) { B.applicants(b).sort((p, q) => q.skill - p.skill).forEach(h => B.hire(b, h)); b.staff.forEach(h => h.want > h.rate && B.raise(b, h.id)); }
    const room = w.stack || w.greedy ? 3 : 1, load = () => b.signed.filter(x => !x.away).reduce((t, x) => t + B.workDays(x.spec), 0);
    if (w.acct && C.offer(b)) C.takeDeal(b);
    if (b.signed.length < room) {
      const bj = C.builderWork(b, makeBoard), sj = w.sub ? B.subJob(b, makeBoard) : null, pj = poolJob(b.day, b.rep, makeBoard), L = [...(pj ? [pj] : []), ...(sj && b.cash < 2600 ? [sj] : []), ...(bj ? [bj] : []), ...makeBoard(b.day).slice(0, B.leadCount(b.rep))]; if (w.big) L.sort((p, q) => q.payout - p.payout); if (w.acct && bj && (C.live(b) || C.acct(b).proven < 3)) { L.splice(L.indexOf(bj), 1); L.unshift(bj); }
      for (const j0 of L) { if (b.signed.length >= room) break; if (b.lost.includes(j0.id) || !B.streetFree(b, j0)) continue; const home = w.quit !== undefined && b.jobs >= w.quit, need = home ? 0 : load() + B.workDays(j0), date = (home && w.fast ? B.promises(j0, 1).find(x => x.name === 'Crew') : undefined) ?? (!w.stack && !w.greedy ? B.promises(j0, B.handsFree(b)).find(x => x.name === 'Crew') : undefined) ?? B.promises(j0).find(x => x.days >= need) ?? (w.greedy ? B.promises(j0)[0] : undefined); if (!date) continue; if (j0.acct) { B.sign(b, j0, j0.payout); if (j0.sub) subs++; continue; } const j = w.upsell && B.pitch(b, j0) ? upgrade(j0) : j0, rd = B.read(b, j), p = rd && w.quote ? Math.max(B.quotePrice(j, 0.9), Math.min(rd[0], B.quotePrice(j, 1.3))) : B.quotePrice(j, 1); B.quote(b, j, Math.floor(p * date.price / 10) * 10, date); }
    }
    const mine = b.signed.filter(x => !x.away).sort((p, q) => p.due - q.due), s = mine.find(x => x.job) ?? mine[0];
    if (w.quit !== undefined && b.jobs >= w.quit && b.staff.length) { for (const x of mine) { const h = A.free(b).find(A.ready); if (h) A.sendOut(b, x, [h.id]); } idle++; night(); if (b.day > 200) break; continue; } // the owner sits at home and sends each of them to a job
    if (w.send && mine.length > 1) { const two = B.spares(b), gang = two.some(A.ready) ? two : A.free(b); if (gang.length) A.sendOut(b, mine.find(x => x !== s)!, gang.map(h => h.id)); }
    const calls = w.fixes && (!s || (!s.job && s.due - b.day > load() + 1)) ? F.calls(b.day).slice(0, 2) : [];
    if (!s || calls.length) { for (const call of calls) { const f = F.quoteFix(b, call, call.fair); if (f) { B.post(b, 'Kit', -F.FIXES[f.kind].cost); B.post(b, 'Paid on the spot', f.price); b.rep = Math.min(100, b.rep + 1); B.wearOut(b, 'dino', F.FIX.wear); fixes++; } } if (!calls.length) idle++; night(); continue; }
    const j = s.spec; pickJob(j); if (j.sub) B.borrowGear(b); 
    const n = J.postsAt(j.actualFt).length, hard = 2 + (j.oldPosts.length ? 2.2 : 0), lease = (id: 'build' | 'mammoth') => { if (!own(id)) { B.post(b, 'Lease', -B.ASSETS.find(a => a.id === id)!.lease, j.id); b.lease.push(id); } };
    if (!j.sub && (j.oldPosts.length || j.actualFt > 50)) lease('mammoth'); const mm = own('mammoth');
    const est = j.sub ? 0 : B.estimate(j); B.post(b, 'Material', -est, j.id); const dig = hard + n * ((mm ? HOURS.auger : HOURS.handDig) + 0.55) + 2.6, D = work(j, dig); for (let i = 0; i < D.extra; i++) night(true, j.id); night(); if (j.sub) B.borrowGear(b); if (j.kind !== 'chain') lease('build');
    const secs = J.sectionsFor(j.actualFt), E = work(j, (j.kind === 'chain' ? J.railsAlong(j.actualFt).length * HOURS.rail + J.rollsAlong().length * HOURS.roll + 1.9 + secs * 0.5 : 3.2 + secs * 0.62) + (j.pool ? 1 : 0)); for (let i = 0; i < E.extra; i++) night(true, j.id);
    b.jobs++; B.wearOut(b, 'dino', B.WEAR.truck); if (b.assets.includes('mammoth')) B.wearOut(b, 'mammoth', B.WEAR.mammoth); B.learn(b, 'dig', n); B.learn(b, 'build', secs); B.learn(b, 'sell', 4);
    const flop = !!w.flop && b.jobs % w.flop === 0, c = B.closeJob(b, j, { score: flop ? 60 : w.score ?? 97, callback: flop }, D.h + E.h); if (c.late) late++; net.push(c.net); if (c.inv) B.send(b, c.inv); B.afterJob(b, E.here); night();
    if (b.jobs % 5 === 0) rows.push({ jobs: b.jobs, day: b.day, cash: b.cash, debt: b.debt, assets: b.assets.join('+'), rep: b.rep });
  }
  pickJob(CLASSIC); B.setTown({ ...b, terms: undefined }); return { b, rows, got, low, fixes, subs, sent, end, idle, late, net };
}
const MIX = { fixes: true, sub: true, used: true, stack: true }, before = (r: ReturnType<typeof career>, k: string) => r.got[k] ?? 99;
describe('the long grind', () => {
  it('a careful owner taking the dearest job keeps having something to save for', () => {
    for (const w of [{ big: true }, { big: true, crew: true }]) { const r = career(w, 35); expect(r.end).toBe(''); expect(before(r, 'mammoth')).toBeGreaterThan(3); expect(before(r, 'own')).toBeGreaterThan(9); expect(before(r, 'own')).toBeLessThan(20); expect(before(r, 'shop')).toBeGreaterThan(19); expect(before(r, 'shop')).toBeLessThan(33); }
  });
  it('a crew earns its wages on long jobs: fewer days and more money per job', () => {
    const made = (w: Way) => { const { b } = career(w, 40); return { days: b.day, worth: b.cash - b.debt + (b.shop ? B.SHOP.price : 0) + b.assets.reduce((t, id) => t + B.ASSETS.find(a => a.id === id)!.price, 0) }; };
    const alone = made({ big: true }), crew = made({ big: true, crew: true }); expect(crew.days).toBeLessThan(alone.days * 0.75); expect(crew.worth).toBeGreaterThan(alone.worth * 1.03); expect(crew.worth).toBeLessThan(alone.worth * 1.3);
  });
  it('a company does not run itself: nobody goes alone until they have worked with you, and sitting at home earns far less than working', () => {
    const w = { big: true, crew: true, stack: true }; expect(career({ ...w, quit: 0 }, 20).sent).toBe(0);
    const at = career(w, 12).b, worth = (b: B.Books) => b.cash - b.debt + (b.shop ? B.SHOP.price : 0) + b.assets.reduce((t, id) => t + B.ASSETS.find(a => a.id === id)!.price, 0), a = (x: Way) => { const { b } = career(x, 40); return worth(b) / b.day; }, alone = a({ big: true }), crew = a({ big: true, crew: true });
    for (const fast of [false, true]) { const home = career({ ...w, quit: 12, fast }, 45), idle = (worth(home.b) - worth(at)) / (home.b.day - at.day); expect(home.sent).toBeGreaterThan(20); expect(idle).toBeGreaterThan(0); expect(idle).toBeLessThan(alone * 0.9); expect(idle).toBeLessThan(crew * 0.5); }
  });
  it('reading every customer right and selling up gets you there sooner, but not in a dozen jobs', () => {
    for (const crew of [false, true]) { const r = career({ big: true, upsell: true, quote: 1, used: true, crew }, 30); expect(before(r, 'shop')).toBeGreaterThan(14); expect(before(r, 'shop')).toBeLessThan(before(career({ big: true, crew }, 35), 'shop')); }
  });
  it('a mixed diary with used gear gets there too, and a slower, rougher hand still moves ahead', () => {
    expect(before(career({ ...MIX, crew: true }, 45), 'shop')).toBeLessThan(45); const h = career({ ...MIX, crew: true, slow: 1.25, score: 88 }, 30); expect(h.end).toBe(''); expect(before(h, 'mammoth')).toBeLessThan(15); expect(before(h, 'own')).toBeLessThan(30);
  });
  it('small jobs only is slow but never stuck', () => { const r = career({}, 30); expect(r.end).toBe(''); expect(before(r, 'mammoth')).toBeLessThan(15); expect(before(r, 'buy yacht')).toBeLessThan(25); });
  it('overbooking and bad work hold you back without killing you', () => {
    const g = career({ greedy: true, big: true }, 30), s = career({ slow: 1.35, score: 74, flop: 4 }, 30); expect(g.late).toBeGreaterThan(4); for (const r of [g, s]) { expect(r.end).toBe(''); expect(before(r, 'own')).toBe(99); expect(before(r, 'trailer')).toBeLessThan(10); }
  });
});
describe('the builder account over a whole company', () => {
  it('steady work beats small jobs, never beats picking the best job every time, and the shop still has to be earned', () => {
    const per = (w: Way) => { const r = career(w, 45), b = r.b; return { r, day: (b.cash - b.debt + (b.shop ? B.SHOP.price : 0) + b.assets.reduce((t, id) => t + B.ASSETS.find(a => a.id === id)!.price, 0)) / b.day }; };
    const small = per({}), held = per({ acct: true }), big = per({ big: true }), both = per({ big: true, acct: true }); expect(held.r.end).toBe(''); expect(before(held.r, 'account')).toBeLessThan(15); expect(held.day).toBeGreaterThan(small.day * 1.1); expect(both.day).toBeGreaterThan(big.day * 0.8); expect(both.day).toBeLessThan(big.day * 1.2); expect(before(held.r, 'shop')).toBeGreaterThan(19);
  });
});
describe('starting over on harder terms', () => {
  const T: B.Term[][] = [['cheap'], ['dear'], ['slow'], ['cheap', 'dear'], ['cheap', 'slow'], ['dear', 'slow']];
  it('a careful owner can finish on any one or any pair, and it takes longer', () => {
    const plain = before(career({ big: true }, 50), 'shop'); for (const terms of T) { const r = career({ big: true, terms }, 50); expect(r.end).toBe(''); expect(r.b.bailed).toBe(false); expect(before(r, 'trailer')).toBeLessThan(8); expect(before(r, 'own')).toBeLessThan(26); expect(before(r, 'shop')).toBeLessThan(50); expect(before(r, 'shop')).toBeGreaterThan(plain); }
    for (const terms of T) { const r = career({ big: true, crew: true, acct: true, terms }, 50); expect(B.GOALS.filter(g => r.b.goals[g.id] === undefined).map(g => g.id)).toEqual(['pool']); } // these runs do not count pool fences
  });
  it('small jobs only still gets a trailer', () => { for (const terms of T) { const r = career({ terms }, 40); expect(r.end).toBe(''); expect(before(r, 'trailer')).toBeLessThan(18); } });
});
describe('the shop upgrades over a whole company', () => {
  it('a second crew is worth more than it costs, and tools for the crew pay back slowly', () => {
    const w = { big: true, crew: true, stack: true, send: true }, per = (ups: string[]) => { const worth = (b: B.Books) => b.cash - b.debt, p = career({ ...w, ups }, 50).b, r = career({ ...w, ups }, 90); expect(r.end).toBe(''); return (worth(r.b) - worth(p)) / (r.b.day - p.day); };
    const none = per([]), tools = per(['tools']), both = per(['people', 'tools']); expect(tools).toBeGreaterThan(none); expect(tools).toBeLessThan(none * 1.2); expect(both).toBeGreaterThan(none * 1.2); expect(both).toBeLessThan(none * 2);
  });
});
describe('a shop of your own', () => {
  it('needs the cash, cuts the overhead, and sells back; gear you own costs something to insure', () => {
    const b: B.Books = { ...B.fresh('grind'), day: 0, jobs: 0 }; expect(B.overhead(b)).toBe(B.TERMS.overhead); expect(B.buyShop(b)).toBe(false); b.assets.push('mammoth'); expect(B.overhead(b)).toBeGreaterThan(B.TERMS.overhead);
    b.cash = B.SHOP.price; const o = B.overhead(b); expect(B.buyShop(b)).toBe(true); expect(b.cash).toBe(0); expect(B.overhead(b)).toBe(o - B.SHOP.saves); expect(B.buyShop(b)).toBe(false); B.sellShop(b); expect(b.cash).toBe(B.SHOP.price * B.TERMS.resale); expect(b.shop).toBeUndefined();
  });
  it('testing mode does not pay for the gear it is lent', () => { expect(B.overhead({ ...B.fresh('test'), day: 0, jobs: 0 })).toBe(B.TERMS.overhead); });
  it('past sixty feet each foot is worth less, but a longer fence still pays more', () => { expect(fencePrice(60)).toBe(30); expect(fencePrice(100)).toBeLessThan(50); expect(fencePrice(100)).toBeGreaterThan(fencePrice(92)); });
});
describe('a date only a crew can make', () => {
  it('needs somebody free to work, pays more and has no slack', () => {
    const b: B.Books = { ...B.fresh('grind'), day: 0, jobs: 5 }, has = () => B.promises(CLASSIC, B.handsFree(b)).find(p => p.name === 'Crew'); expect(has()).toBeUndefined(); B.hire(b, B.applicants(b)[0]); expect(has()).toBeUndefined(); const long = { ...CLASSIC, budgetHours: 30 }, has3 = () => B.promises(long, B.handsFree(b)).find(p => p.name === 'Crew'); expect(has3()!.days).toBe(1); expect(has3()!.price).toBeGreaterThan(1.05);
    b.staff[0].off = true; expect(has3()).toBeUndefined(); expect(B.promises({ ...CLASSIC, rush: true }, 2).length).toBe(1);
  });
});
describe('what the gear is worth', () => {
  it('no cheap trailer turns up in the first weeks', () => {
    const b: B.Books = { ...B.fresh('grind'), day: 0, jobs: 0 };
    for (b.day = 0; b.day < B.USED.first; b.day++) expect(B.usedAds(b)).toEqual([]); expect([0, 4, 8, 12].some(d => B.usedAds({ ...b, day: B.USED.first + d }).length)).toBe(true);
  });
  it('a good truck lifts what people will pay, and a tight date has no slack in it', () => {
    const b: B.Books = { ...B.fresh('grind'), day: 0, jobs: 0 }, j = makeBoard(3)[1], was = B.ceiling(b, j); b.assets.push('yacht'); const y = B.ceiling(b, j); b.assets.push('19'); expect(y).toBeGreaterThan(was); expect(B.ceiling(b, j)).toBeGreaterThan(y);
    expect(B.promises(CLASSIC).find(p => p.name === 'Tight')!.days).toBe(B.workDays(CLASSIC));
  });
});
