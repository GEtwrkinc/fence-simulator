import { describe, expect, it } from 'vitest';
import * as B from './biz';
import { CLASSIC, fenceName, JOB, MATS, WX, makeBoard, pickJob, upgrade } from './config';
import * as J from './job';
import { poolJob } from './pool';

const books = (mode: B.Books['mode'] = 'grind'): B.Books => ({ ...B.fresh(mode), day: 0, jobs: 0 });

describe('running the company', () => {
  it('the grind starts with little and owns only the old truck', () => {
    const g = books(), t = books('test');
    expect(g.cash).toBe(B.START.grind); expect(B.has(g, 'dino')).toBe(true); expect(B.has(g, 'mammoth')).toBe(false); expect(B.has(g, 'build')).toBe(false);
    expect(B.ASSETS.every(a => B.has(t, a.id))).toBe(true);
    g.lease.push('build'); expect(B.has(g, 'build')).toBe(true); B.morning(g); expect(B.has(g, 'build')).toBe(false); // a lease is one day
  });
  it('a lead has a price it will not go over, and a better name lifts it', () => {
    const leads = Array.from({ length: 12 }, (_, d) => makeBoard(d)).flat();
    for (const j of leads) { const L = B.lead(j, 50); expect(L.max).toBeGreaterThan(j.payout * 0.8); expect(L.max).toBeLessThan(j.payout * 1.45); expect(B.lead(j, 100).max).toBeGreaterThan(L.max); expect(B.lead(j, 0).max).toBeLessThan(L.max); }
    expect(new Set(leads.map(j => B.lead(j, 50).tip)).size).toBe(3);
    const won = leads.filter(j => B.quotePrice(j, 1.3) <= B.lead(j, 50).max).length; expect(won).toBeGreaterThan(0); expect(won).toBeLessThan(leads.length / 2); // swinging for it mostly loses
  });
  it('a quote that is too rich loses the lead; a win pays the deposit', () => {
    const b = books(), j = makeBoard(3)[0], L = B.lead(j, b.rep);
    expect(B.quote(b, j, L.max + 10)).toBe(false); expect(b.lost).toEqual([j.id]); expect(b.cash).toBe(B.START.grind); expect(b.signed).toEqual([]);
    const k = makeBoard(3)[1], p = B.lead(k, b.rep).max; expect(B.quote(b, k, p)).toBe(true); const w = B.deal(b, k.id)!; expect(w.price).toBe(p); expect(b.cash).toBe(B.START.grind + w.deposit); expect(w.deposit).toBeCloseTo(p * 0.3, -2);
  });
  it('nothing comes in until the invoice is sent, then it pays a day or two later', () => {
    const b = books(), j = makeBoard(3)[1]; B.quote(b, j, j.payout); const dep = b.signed[0].deposit, inv = B.bill(b, j, false)!;
    expect(inv.amt).toBe(j.payout - dep); expect(b.signed).toEqual([]);
    for (let d = 0; d < 4; d++) { b.day++; B.morning(b); } expect(b.cash).toBe(B.START.grind + dep - 4 * B.TERMS.overhead); expect(b.invoices.length).toBe(1);
    B.send(b, inv); expect(inv.due - b.day).toBeGreaterThanOrEqual(1); expect(inv.due - b.day).toBeLessThanOrEqual(2);
    b.day = inv.due; const paid = B.morning(b); expect(paid.length).toBe(1); expect(b.cash).toBe(B.START.grind + j.payout - 5 * B.TERMS.overhead); expect(b.invoices.length).toBe(0); expect(B.jobNet(b, j.id)).toBe(j.payout);
  });
  it('a callback gets money held back and costs your name', () => {
    const b = books(), j = makeBoard(3)[1]; B.quote(b, j, j.payout); const dep = b.signed[0].deposit, inv = B.bill(b, j, true)!;
    expect(inv.amt).toBeLessThan(j.payout - dep); expect(inv.note).toContain('held back');
    expect(B.rate(b, 60, true)).toBeLessThan(0); expect(b.rep).toBe(38); expect(B.rate({ ...b }, 100, false, 1)).toBe(2); expect(B.rate({ ...b }, 100, false, 2)).toBe(0); expect(B.leadCount(20)).toBe(2);
    const r = books(); B.quote(r, j, 1000); expect(B.bill(r, j, false, 0, 3)!.amt).toBe(700 - 80); const r2 = books(); B.quote(r2, j, 1000); expect(B.bill(r2, j, false, 0, 2)!.note).toContain('touch-ups'); const r4 = books(); B.quote(r4, j, 1000); expect(B.bill(r4, j, false, 0, 4)!.amt).toBe(700);
    const rush = { ...j, rush: true as const }, c = books(); B.quote(c, rush, 1000); expect(B.bill(c, rush, false, 1)!.amt).toBe(1000 - 300 - 100); const calm = { ...j, rush: false }, d = books(); B.quote(d, calm, 1000); expect(B.bill(d, calm, false, 1)!.amt).toBe(650); const e = books(); B.quote(e, calm, 1000); const inv9 = B.bill(e, calm, true, 9)!; expect(inv9.amt).toBe(200); expect(inv9.note).toContain('9 days late'); expect(B.rate(b, 100, false)).toBe(5); b.rep = 99; B.rate(b, 100, false); expect(b.rep).toBe(100);
  });
  it('the bank lends up to a limit that grows with jobs, and charges for it', () => {
    const b = books(); expect(B.creditLimit(b)).toBe(3000); for (let i = 0; i < 3; i++) expect(B.borrow(b)).toBe(true); expect(B.borrow(b)).toBe(false); expect(b.debt).toBe(3000); expect(b.cash).toBe(4200);
    b.jobs = 4; expect(B.creditLimit(b)).toBe(5000); b.day++; B.morning(b); expect(b.cash).toBe(4170 - B.TERMS.overhead);
    expect(B.repay(b)).toBe(true); expect(b.debt).toBe(2000); b.cash = 0; expect(B.repay(b)).toBe(false);
    B.post(b, 'Lumber', -500); expect(b.cash).toBe(-500); b.day++; B.morning(b); expect(b.cash).toBe(-500 - B.TERMS.overhead - 20 - 21); // overhead, line interest, then the overdraft charge
  });
  it('crew are paid by the hour, and the estimate covers material', () => {
    const b = books(); b.day = 8; expect(B.wages(b, 10, [])).toBe(0); const [l] = B.applicants(b), c = B.applicants(b).find(h => h.role === 'carpenter')!;
    expect(B.hire(b, l)).toBe(true); expect(B.hire(b, { ...l, id: 'x' })).toBe(false); expect(B.wages(b, 10, [l])).toBe(Math.round(l.rate * 5)); B.hire(b, c); expect(B.wages(b, 12, [l, c])).toBe((l.rate + c.rate) * 4); expect(B.wages(b, 12, [c])).toBe(c.rate * 6); // you split the hours, and a no-show is not paid
    expect(B.extraDays(11, 1)).toBe(0); expect(B.extraDays(15, 1)).toBe(1); expect(B.extraDays(15, 2)).toBe(0); expect(B.extraDays(25, 1)).toBe(2);
    pickJob(CLASSIC); const e = B.estimate(CLASSIC); expect(e).toBeGreaterThan(800); expect(e).toBeLessThan(CLASSIC.payout * 0.5);
  });
  it('it is always summer: mostly sun, some heat, some rain, and rain costs hours', () => {
    const days = Array.from({ length: 200 }, (_, d) => B.weatherOf(d)), n = (k: B.Sky) => days.filter(x => x === k).length;
    expect(days[0]).toBe('sun'); expect(n('sun')).toBeGreaterThan(90); expect(n('rain')).toBeGreaterThan(25); expect(n('heat')).toBeGreaterThan(15);
    pickJob(CLASSIC); const dig = (w: B.Sky) => { WX.dig = B.WEATHER[w].dig; WX.hours = B.WEATHER[w].hours; const j = J.newJob(); J.accept(j, true); J.layout(j, 8); const h0 = j.hours; J.dig(j, 0, 1, true); return [j.hours - h0, j.holes[0].depth]; };
    const [sunH, sunD] = dig('sun'), [rainH, rainD] = dig('rain'); WX.dig = WX.hours = 1;
    expect(rainH).toBeGreaterThan(sunH * 1.3); expect(rainD).toBeLessThan(sunD * 0.75);
  });
  it('cedar and black chain link cost more to build and sell for more', () => {
    const j = makeBoard(3)[0], c = upgrade(j); pickJob(j); const base = B.estimate(j), post = MATS.posts.price;
    pickJob(c); expect(JOB.grade).toBe('cedar'); expect(c.fence).toContain('cedar'); expect(MATS.posts.name).toContain('Cedar'); expect(MATS.posts.price).toBeGreaterThan(post * 1.5); expect(B.estimate(c)).toBeGreaterThan(base * 1.3); expect(c.payout).toBeGreaterThan(j.payout * 1.25);
    expect(c.payout - B.estimate(c)).toBeGreaterThan(j.payout - base); // the upsell is worth it
    const chain = Array.from({ length: 30 }, (_, d) => makeBoard(d)).flat().find(s => s.kind === 'chain')!, k = upgrade(chain); expect(k.grade).toBe('black'); expect(k.fence).toContain('black');
    pickJob(CLASSIC); expect(JOB.grade).toBeUndefined(); expect(MATS.posts.name).toBe('Posts, 4x4');
    const b: B.Books = { ...B.fresh('grind'), day: 0, jobs: 0 }; B.quote(b, c, 100); expect(b.signed[0].spec.grade).toBe('cedar');
  });
  it('a signed job keeps its own spec, so it survives the board changing', () => {
    const b = books(), j = upgrade(makeBoard(3)[1]); B.quote(b, j, 100); expect(b.signed[0].spec.id).toBe(j.id); expect(b.signed[0].spec.grade).toBe(j.grade);
  });
  it('customers leave stars: fussy ones are harder to please, and late costs a star', () => {
    expect(B.stars(100, false)).toBe(5); expect(B.stars(96, false, 0, 5)).toBe(4); expect(B.stars(91, false, 0, -5)).toBe(5); expect(B.stars(100, false, 1)).toBe(4); expect(B.stars(100, false, 2)).toBe(3); expect(B.stars(100, true)).toBe(1); expect(B.stars(40, false, 2)).toBe(1);
    const leads = Array.from({ length: 20 }, (_, d) => makeBoard(d)).flat(); expect(new Set(leads.map(j => B.mood(j).fussy)).size).toBe(3);
    const b = books(); for (let i = 0; i < 10; i++) B.review(b, leads[i], 100, false); expect(b.reviews.length).toBe(8); expect(B.starAvg(b)).toBeGreaterThan(4); const r = B.review(b, leads[0], 100, true); expect(r.stars).toBe(1); expect(B.starAvg(b)).toBeLessThan(5);
  });
  it('skills level up with the work and top out at five', () => {
    const b = books(); expect(B.levelOf(0)).toBe(0); expect(B.skillMult(b, 'dig')).toBe(1); expect(B.learn(b, 'dig', 19)).toBe(false); expect(B.learn(b, 'dig', 1)).toBe(true); expect(B.skillMult(b, 'dig')).toBeCloseTo(1.06); b.skills.dig = 9999; expect(B.levelOf(b.skills.dig)).toBe(5); expect(B.skillMult(b, 'dig')).toBeCloseTo(1.3);
    const j = makeBoard(3)[1], max = B.lead(j, b.rep).max; expect(B.read(b, j)).toBeNull(); b.skills.sell = 20; const wide = B.read(b, j)!; b.skills.sell = 260; const tight = B.read(b, j)!;
    expect(wide[0]).toBeLessThanOrEqual(max); expect(wide[1]).toBeGreaterThanOrEqual(max); expect(tight[0]).toBeLessThanOrEqual(max); expect(tight[1]).toBeGreaterThanOrEqual(max); expect(tight[1] - tight[0]).toBeLessThan(wide[1] - wide[0]);
  });
  it('a worn truck can leave you at the garage, and a service fixes that', () => {
    const b = books(); expect(B.condition(b, 'dino')).toBe(55); expect(B.condition(b, 'mammoth')).toBe(100); B.wearOut(b, 'dino', 9); B.wearOut(b, 'dino', 9); expect(B.condition(b, 'dino')).toBe(37); expect(B.conditionWord(37)).toBe('On borrowed time');
    let broke = 0; for (let d = 1; d < 40; d++) { const c = { ...books(), wear: { dino: 30 }, day: d }; if (B.breakdown(c, 'dino')) { broke++; expect(c.cash).toBe(B.START.grind - B.WEAR.repair); expect(c.garage).toBe(d); expect(B.condition(c, 'dino')).toBe(70); } } expect(broke).toBeGreaterThan(8); expect(broke).toBeLessThan(32);
    for (let d = 1; d < 40; d++) expect(B.breakdown({ ...books(), wear: { dino: 80 }, day: d }, 'dino')).toBe(false);
    B.service(b, 'dino', "the '03"); expect(B.condition(b, 'dino')).toBe(100); expect(b.cash).toBe(B.START.grind - B.WEAR.service);
    b.wear.mammoth = 30; expect(B.augerMult(b)).toBe(0.6); b.lease.push('mammoth'); expect(B.augerMult(b)).toBe(1); B.wearOut(b, 'mammoth', 12); expect(b.wear.mammoth).toBe(30); // leased gear is not yours to wear out
  });
  it('a builder sends fixed-price work once you have a name, nothing down and paid slow', () => {
    const days = Array.from({ length: 60 }, (_, d) => d); expect(days.every(d => B.builderJob(d, 50, makeBoard) === null)).toBe(true);
    const got = days.map(d => B.builderJob(d, 70, makeBoard)).filter(Boolean) as ReturnType<typeof makeBoard>; expect(got.length).toBeGreaterThan(20); expect(got.length).toBeLessThan(50);
    const j = got[0], b = books(); expect(j.acct).toBe(true); expect(j.rush).toBeUndefined(); expect(j.saidFt).toBe(j.actualFt); expect(j.payout).toBeLessThan(j.actualFt * 50 + 500);
    B.sign(b, j, j.payout); expect(b.signed[0].deposit).toBe(0); expect(b.cash).toBe(B.START.grind); const inv = B.bill(b, j, false)!; expect(inv.amt).toBe(j.payout); B.send(b, inv); expect(inv.due - b.day).toBe(B.TERMS.builderNet);
  });
  it('rock is extra if the customer agrees, and a price shopper does not', () => {
    const leads = Array.from({ length: 20 }, (_, d) => makeBoard(d)).flat(), cheap = leads.find(j => B.lead(j, 50).shopper)!, fair = leads.find(j => !B.lead(j, 50).shopper)!;
    const b = books(); B.quote(b, fair, 100); expect(B.changeOrder(b, fair, 2)).toBe(2 * B.TERMS.rock); expect(b.signed[0].price).toBe(100 + 2 * B.TERMS.rock);
    expect(B.changeOrder(b, fair, 2)).toBe(0); expect(b.signed[0].price).toBe(100 + 2 * B.TERMS.rock); // one ask per signed job, even after starting it over
    const c = books(); B.quote(c, cheap, 100); expect(B.changeOrder(c, cheap, 2)).toBe(0); expect(c.signed[0].price).toBe(100);
  });
  it('people differ in skill, pay and turning up, and the board of applicants changes', () => {
    const all = Array.from({ length: 40 }, (_, w) => { const b = books(); b.day = w * 4; return B.applicants(b); }).flat();
    expect(new Set(all.map(h => h.skill)).size).toBeGreaterThanOrEqual(4); expect(new Set(all.map(h => B.reference(h))).size).toBe(3); expect(all.every(h => h.rate > 8 && h.rate < 45 && h.sure > 0.7 && h.sure < 1)).toBe(true);
    const mean = (l: B.Hand[]) => l.reduce((t, h) => t + h.rate, 0) / l.length, lab = all.filter(h => h.role === 'labourer'); expect(mean(lab.filter(h => h.skill >= 3))).toBeGreaterThan(mean(lab.filter(h => h.skill < 3)));
    const flaky = { ...all[0], sure: 0.75 }, steady = { ...all[0], sure: 0.98 }, miss = (h: B.Hand) => { const b = books(); b.staff.push({ ...h }); for (b.day = 0; b.day < 100; b.day++) B.rollCall(b); return b.staff[0].missed; }; expect(miss(flaky)).toBeGreaterThan(14); expect(miss(steady)).toBeLessThan(10);
  });
  it('a good employee gets better, wants a raise, and quits without one', () => {
    const b = books(), h = { ...B.applicants(b)[0], skill: 2 }; B.hire(b, h); const crew = [h], rate = h.rate; for (let i = 0; i < 4; i++) B.afterJob(b, crew); expect(b.staff[0].skill).toBe(3); expect(b.staff[0].want).toBe(rate + 2);
    const kept = structuredClone(b); B.raise(kept, h.id); for (let i = 0; i < 3; i++) B.afterJob(kept, crew); expect(kept.staff.length).toBe(1); expect(kept.staff[0].rate).toBe(rate + 2);
    for (let i = 0; i < 3; i++) B.afterJob(b, crew); expect(b.staff.length).toBe(0); expect(B.applicants(b).some(x => x.id === h.id)).toBe(false);
    const c = books(); B.hire(c, h); c.staff[0].off = true; expect(B.rollCall(c).here).toEqual([]); for (let i = 0; i < 3; i++) B.afterJob(c, []); expect(c.staff.length).toBe(0);
  });
  it('buying beats leasing after about ten jobs, and a day that runs on pays for the lease again', () => {
    for (const a of B.ASSETS) { const days = a.id === 'yacht' || a.id === '19' ? 2 : 1, n = a.price * (1 - B.TERMS.resale) / (a.lease * days); expect(n).toBeGreaterThan(8); expect(n).toBeLessThan(13); } // a truck works both days, the rest only one
    const b = books(); b.lease.push('build'); B.morning(b, true); expect(b.lease).toEqual(['build']); expect(b.cash).toBe(B.START.grind - B.TERMS.overhead - B.ASSETS[0].lease); B.morning(b); expect(b.lease).toEqual([]);
  });
  it('a signed job you cannot afford to finish still gets you to the bank', () => {
    const b = books(); B.sign(b, CLASSIC, 2000); b.debt = 3000; b.cash = -1300; expect(B.broke(b)).toBe(false); b.cash = -1480; expect(B.broke(b)).toBe(true); expect(B.broke({ ...b, debt: 0 })).toBe(false); B.bail(b); expect(B.canSpend(b, B.ASSETS[0].lease)).toBe(true); expect(B.broke(b)).toBe(false);
  });
  it('you can go broke: the bank says no, bails you out once, and a job can be handed back', () => {
    const b = books(); expect(B.canSpend(b, 2700)).toBe(true); expect(B.canSpend(b, 2701)).toBe(false); b.cash = -1000; expect(B.broke(b)).toBe(false); b.debt = 3000; expect(B.broke(b)).toBe(true); expect(B.broke({ ...b, assets: ['build'] })).toBe(false);
    expect(B.bail(b)).toBe(true); expect(b.cash).toBe(2000); expect(b.debt).toBe(6000); expect(B.bail(b)).toBe(false);
    const c = books(), j = makeBoard(3)[1]; B.sign(c, j, 1000); B.walkAway(c, j.id); expect(c.signed).toEqual([]); expect(c.cash).toBe(B.START.grind); expect(c.rep).toBe(42); expect(c.lost).toContain(j.id);
  });
  it('a pitch for better material can fall flat, and then they will pay a bit less', () => {
    const leads = Array.from({ length: 60 }, (_, d) => makeBoard(d)).flat().filter(j => !B.lead(j, 50).shopper), yes = leads.filter(j => B.pitch(books(), j)).length / leads.length; expect(yes).toBeGreaterThan(0.5); expect(yes).toBeLessThan(0.8);
    const b = books(), j = leads.find(j => !B.pitch(books(), j))!, max = B.ceiling(b, j); B.pitch(b, j); expect(b.passed).toEqual([j.id]); expect(B.ceiling(b, j)).toBeLessThan(max);
  });
  it('a new company has a first job it can do alone with what it has', () => { const j = makeBoard(0)[0], b = books(); expect(j.oldPosts).toEqual([]); expect(B.quote(b, j, B.quotePrice(j, 1))).toBe(true); pickJob(j); expect(b.cash).toBeGreaterThan(B.estimate(j) + B.ASSETS[0].lease + B.TERMS.overhead); pickJob(CLASSIC); });
  it('goals tick off once in the grind and stay done; testing has none', () => {
    const b = books(); expect(B.checkGoals(b)).toEqual([]); expect(B.nextGoal(b)!.id).toBe('paid'); b.assets.push('build'); b.day = 4; expect(B.checkGoals(b).map(g => g.id)).toEqual(['trailer']); b.assets = []; expect(B.checkGoals(b)).toEqual([]); expect(b.goals.trailer).toBe(4);
    const t = books('test'); t.cash = 1e6; expect(B.checkGoals(t)).toEqual([]); expect(B.nextGoal(t)).toBeUndefined();
    b.assets = B.ASSETS.map(a => a.id); b.cash = 20000; b.rep = 90; b.reviews = Array.from({ length: 8 }, () => ({ day: 0, customer: '', stars: 5, text: '' })); B.post(b, 'Paid, x', 1); B.hire(b, { ...B.applicants(b)[0], jobs: 5 }); B.checkGoals(b); expect(B.allDone(b)).toBe(false); b.shop = true; b.pools = 1; b.acct = { proven: 3, step: 1, done: 0, strikes: 0, won: 1 }; B.checkGoals(b); expect(B.allDone(b)).toBe(true);
  });
  it('you can hold a job on every street, and each has the day you promised', () => {
    const b = books(), [x, y, z] = makeBoard(3); for (const j of [x, y, z]) { expect(B.streetFree(b, j)).toBe(true); B.sign(b, j, 1000); expect(B.streetFree(b, j)).toBe(false); } expect(b.signed.length).toBe(3);
    const calm = { ...y, rush: false }, [n, tight, loose] = B.promises(calm); expect(tight.days).toBeLessThan(n.days); expect(loose.days).toBeGreaterThan(n.days); expect(tight.days).toBeGreaterThan(B.workDays(calm) - 1); expect(B.promises({ ...y, rush: true }).length).toBe(1);
    const c = books(), max = B.ceiling(c, calm); expect(B.quote(structuredClone(c), calm, Math.floor(max * tight.price), tight)).toBe(true); expect(B.quote(structuredClone(c), calm, Math.floor(max * tight.price))).toBe(false); expect(B.quote(structuredClone(c), calm, max, loose)).toBe(false);
  });
  it('wait three days past the promise without digging and they cancel; once it is dug they wait', () => {
    const b = books(), [x, y, z] = makeBoard(3); for (const j of [x, y, z]) B.sign(b, j, 1000); pickJob(y); B.deal(b, y.id)!.job = J.newJob(); pickJob(CLASSIC); b.day = Math.max(...b.signed.map(s => s.due)) + B.TERMS.patience - 1;
    b.signed.forEach(s => { s.due = b.day - 2; }); expect(B.dropped(b)).toEqual([]); b.day++; const cash = b.cash; expect(B.dropped(b, z.id).map(s => s.id)).toEqual([x.id]); expect(b.cash).toBe(cash - 300); expect(b.rep).toBe(42); expect(b.signed.map(s => s.id)).toEqual([y.id, z.id]);
  });
  it('closing a job does the review, the invoice and your name in one go', () => {
    const b = books(), j = { ...makeBoard(3)[1], rush: false }; B.sign(b, j, 2000); B.post(b, 'Lumber', -500, j.id); const late = structuredClone(b); late.day = late.signed[0].due + 2;
    const c = B.closeJob(b, j, { score: 100, callback: false }, j.budgetHours * 0.5); expect(c.late).toBe(0); expect(c.quick).toBe(true); expect(c.price).toBe(2000); expect(c.inv!.amt).toBe(1400); expect(c.net).toBe(1500); expect(b.rep).toBe(56); expect(b.reviews.length).toBe(1); expect(b.signed).toEqual([]);
    const d = B.closeJob(late, j, { score: 100, callback: false }, j.budgetHours * 0.5); expect(d.late).toBe(2); expect(d.quick).toBe(false); expect(d.rev.stars).toBe(3); expect(d.rev.text).toContain('longer'); expect(d.inv!.amt).toBe(1200);
  });
  it('lumber and steel drift day to day, and buying ahead locks the price', () => {
    const w = Array.from({ length: 300 }, (_, d) => B.marketOf(d, 'wood')), st = w.map((_, d) => B.marketOf(d, 'steel')); expect(w[0]).toBe(1); expect(Math.min(...w, ...st)).toBeGreaterThanOrEqual(0.8); expect(Math.max(...w, ...st)).toBeLessThanOrEqual(1.3); expect(Math.min(...w)).toBeLessThan(0.87); expect(Math.max(...w)).toBeGreaterThan(1.22);
    for (let d = 1; d < 300; d++) expect(Math.abs(w[d] - w[d - 1])).toBeLessThan(0.16); expect(w).not.toEqual(st);
    const high = w.indexOf(Math.max(...w)), low = w.indexOf(Math.min(...w)), price = (d: number) => { B.openMarket(d); pickJob(CLASSIC); return B.estimate(CLASSIC); }; expect(price(high)).toBeGreaterThan(price(low) * 1.3);
    const b = books(); b.cash = 5000; price(low); const s = B.sign(b, CLASSIC, 3000), t = B.sign(b, { ...CLASSIC, id: 'x', lot: 1 }, 3000), lot = J.lumberFor(CLASSIC.actualFt), cost = J.orderCost(lot) + 60; const cash = b.cash;
    expect(B.buyAhead(b, s, lot)).toBe(true); expect(b.cash).toBe(cash - cost); expect(B.buyAhead(b, t, lot)).toBe(false); // one job's worth at a time
    price(high); const j = J.newJob(); J.prepaid(j, s.bought!.mats); expect(j.stock.posts).toBe(lot.posts); for (const m of ['posts', 'rails', 'boards', 'gate'] as const) j.stock[m] = 0; expect(J.yardBill(j)).toBe(0);
    const mid = b.cash; B.walkAway(b, s.id); expect(b.cash).toBe(mid - s.deposit + Math.round(cost * 0.6)); B.openMarket(0); pickJob(CLASSIC);
  });
  it('small jobs pay for the yard lumber once, at the price of the day it left, and not at all if it was bought ahead', () => {
    const small = makeBoard(3)[0]; expect(small.yardLumber).toBe(true); pickJob(small); const t = J.takeoff(small.actualFt), j = J.newJob(); j.stock.posts -= t.posts; j.stock.rails -= t.rails; const first = J.yardBill(j); expect(first).toBe(Math.round(t.posts * MATS.posts.price + t.rails * MATS.rails.price)); expect(J.yardBill(j)).toBe(0); j.stock.posts -= 1; expect(J.yardBill(j)).toBe(MATS.posts.price);
    const k = J.newJob(), was = { ...k.stock }; J.prepaid(k, J.lumberFor(small.actualFt)); expect(k.stock).toEqual(was); k.stock.posts -= t.posts; k.stock.rails -= t.rails; expect(J.yardBill(k)).toBe(0); pickJob(CLASSIC);
  });
  it('used gear is cheap, worn, wears quicker and never services back to new', () => {
    const wk = (w: number) => ({ ...books(), day: B.USED.first + w * B.USED.days }), ads = Array.from({ length: 60 }, (_, w) => B.usedAds(wk(w))); expect(ads.every(l => l.length >= 1 && l.length <= 2 && new Set(l.map(u => u.id)).size === l.length)).toBe(true); expect(new Set(ads.flat().map(u => u.id)).size).toBe(4);
    for (const u of ads.flat()) { const a = B.ASSETS.find(x => x.id === u.id)!; expect(u.price).toBeLessThan(a.price * 0.62); expect(u.price).toBeGreaterThan(a.price * 0.35); }
    const u = ads.flat().find(x => x.id === 'mammoth')!, b = books(); b.cash = 9000; B.buyUsed(b, u); expect(b.cash).toBe(9000 - u.price); expect(B.has(b, 'mammoth')).toBe(true); expect(B.condition(b, 'mammoth')).toBe(u.cond); B.wearOut(b, 'mammoth', 12); expect(B.condition(b, 'mammoth')).toBe(u.cond - 18); B.service(b, 'mammoth', 'it'); expect(B.condition(b, 'mammoth')).toBe(80);
    const cash = b.cash; B.sell(b, 'mammoth'); expect(b.cash).toBe(cash + Math.round(u.price * 0.6 * (1 - 18 / 300))); expect(B.condition(b, 'mammoth')).toBe(100); expect(b.used).toEqual({}); b.used.build = 1500; b.assets.push('build'); expect(B.buildMult(b)).toBe(0.85);
  });
  it('worn gear sells for less, a service does not hide the age, and a beat compressor is slow', () => {
    const b = books(); b.assets.push('mammoth', 'build'); const fresh = B.sellPrice(b, 'mammoth'); expect(fresh).toBe(Math.round(B.ASSETS[1].price * 0.6)); for (let i = 0; i < 8; i++) B.wearOut(b, 'mammoth', 12);
    const beat = B.sellPrice(b, 'mammoth'); expect(beat).toBeLessThan(fresh * 0.7); B.service(b, 'mammoth', 'it'); expect(B.sellPrice(b, 'mammoth')).toBeLessThanOrEqual(beat + B.serviceCost('mammoth')); expect(B.sellPrice({ ...b, age: {}, wear: { mammoth: 4 } }, 'mammoth')).toBeLessThan(fresh * 0.7); // a company saved before this rule
    expect(B.buildMult(b)).toBe(1); b.wear.build = 30; expect(B.buildMult(b)).toBe(0.8); b.lease.push('build'); expect(B.buildMult(b)).toBe(1);
  });
  it('a bigger outfit lends the gear and the lumber until you own your own, and pays less for it', () => {
    const on = (day: number, more: Partial<B.Books> = {}) => B.subJob({ ...books(), day, ...more }, makeBoard), days = Array.from({ length: 80 }, (_, d) => d), got = days.map(d => on(d)).filter(Boolean) as ReturnType<typeof makeBoard>;
    expect(got.length).toBeGreaterThan(20); expect(got.length).toBeLessThan(45); expect(days.every(d => !on(d, { assets: ['build', 'mammoth'] }) && !on(d, { mode: 'test' }) && !on(d, { rep: 10 }))).toBe(true);
    const j = got[0], b = books(); pickJob(j); const mat = B.estimate(j), s = B.sign(b, j, j.payout); expect(b.cash).toBe(B.START.grind); expect(s.bought!.mats.posts).toBe(J.takeoff(j.actualFt).posts); expect(B.roomInYard(b)).toBe(true); expect(j.payout).toBeLessThan(j.payout / B.TERMS.subCut - mat); expect(J.newJob().spec.sub).toBe(true); pickJob(CLASSIC); expect(JOB.sub).toBeUndefined();
    expect(B.has(b, 'mammoth')).toBe(false); B.borrowGear(b); expect(B.has(b, 'mammoth') && B.has(b, 'build')).toBe(true); B.wearOut(b, 'mammoth', 12); expect(b.wear.mammoth).toBeUndefined(); const cash = b.cash; B.morning(b, true); expect(b.cash).toBe(cash - B.TERMS.overhead); expect(B.has(b, 'build')).toBe(true); B.morning(b); expect(B.has(b, 'build')).toBe(false);
  });
  it('an idle day deep in the hole costs a flat charge, and starting a job over does not count a missed day twice', () => {
    const b = books(); b.cash = -3000; B.morning(b); expect(b.cash).toBe(-3000 - B.TERMS.overhead - B.BANK.odMax);
    const c = books(); B.hire(c, { ...B.applicants(c)[0], sure: 0 }); B.rollCall(c); B.rollCall(c); expect(c.staff[0].missed).toBe(1); c.day++; B.rollCall(c); expect(c.staff[0].missed).toBe(2);
  });
});

describe('what was sold is what gets built', () => {
  it('every lead, pool, builder and sub job is named after the fence it is made of, and so is the better material', () => {
    const b = { ...B.fresh('grind'), rep: 100, jobs: 20 } as B.Books; let n = 0;
    for (let day = 0; day < 200; day++) { b.day = day; for (const j of [...makeBoard(day), poolJob(day, 100, makeBoard), B.builderJob(day, 100, makeBoard, true), B.subJob(b, makeBoard)]) { if (!j) continue; for (const s of j.grade ? [j] : [j, upgrade(j)]) { expect(s.fence).toBe(fenceName(s.kind ?? 'board', s.grade)); pickJob(s); expect([JOB.kind ?? 'board', JOB.fence]).toEqual([s.kind ?? 'board', s.fence]); n++; } } }
    pickJob(CLASSIC); expect(n).toBeGreaterThan(1000);
  });
});
