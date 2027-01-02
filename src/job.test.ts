import { describe, expect, it } from 'vitest';
import { BUCKET, CHAIN, HOURS, WORK, WX, applyGear, DIG, DIRT, PER, JOB, CLASSIC, makeBoard, MAT_KEYS, MATS, Mat, pickJob, yardStock } from './config';
import * as J from './job';

const accept = (j: J.Job, re: boolean) => { J.accept(j, re); J.buyStone(j, 2); j.stone = 99; j.tear.forEach((_, i) => J.tearOut(j, i, 1)); J.loadOld(j); J.tossOld(j); j.stakes.forEach((_, k) => J.stake(j, k, [k, 0], 0.05)); };
const fill = (j: J.Job, ft: number) => { const t = J.takeoff(ft); MAT_KEYS.forEach(m => { j.stock = { posts: 999, rails: 999, boards: 999, bags: 999, gate: 9 }; while (j.bed[m] < t[m]) J.load(j, m, 1); }); };
function play(j: J.Job, o: { depth?: number; lean?: number; gap?: number } = {}) {
  J.layout(j, 8); j.marks.forEach((m, i) => m === null && J.spray(j, i, 1));
  j.old.forEach((_, i) => { J.pull(j, i, 1); J.dropPlug(j); });
  j.holes.forEach((h, i) => { J.dig(j, i, 0.01, false); h.depth = o.depth ?? 50; });
  j.holes.forEach((_, i) => { if (!j.wet) J.mix(j); J.setPost(j, i, o.lean ?? 0); });
  j.holes.forEach((h, i) => { h.dirt = 1; while (h.dirt > 0) { J.shovel(j, i, 1); J.dumpBarrow(j); } });
  J.nextDay(j); j.rigOut = true; J.setUp(j); J.cutFirst(j, J.bayIn(j)); J.cutRest(j);
  for (let row = 0; row < 2; row++) j.sections.forEach((_, i) => J.build(j, i, 1)); J.trimTops(j, []);
  J.hangGate(j, o.gap ?? 0.75);
  J.loadScraps(j); j.walked = true; J.tossScraps(j); while (J.tossPlug(j)); J.tip(j);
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
    const j = J.newJob(); accept(j, true); fill(j, 64); play(j);
    j.hours = 21;
    const r = J.inspect(j);
    expect(r.score).toBe(100); expect(r.callback).toBe(false); expect(r.pool).toBe(45);
  });
  it('comes up short when the customer number is trusted', () => {
    const j = J.newJob(); accept(j, false); fill(j, JOB.saidFt);
    expect(J.shortList(j)).toEqual([]);
    J.layout(j, 8); j.marks.forEach((m, i) => m === null && J.spray(j, i, 1));
    expect(J.shortList(j)).toEqual([{ mat: 'posts', n: 1 }, { mat: 'rails', n: 3 }, { mat: 'boards', n: 16 }, { mat: 'bags', n: 1 }]);
    J.load(j, 'posts', 1);
    expect(j.extraTrip).toBe(true);
  });
  it('the yard runs out of concrete and a delivery to the yard restocks it', () => {
    const j = J.newJob(); accept(j, true);
    while (J.load(j, 'bags', 1));
    expect(j.bed.bags).toBe(yardStock().bags); expect(j.stock.bags).toBe(0);
    expect(J.order(j, 'yard', { ...J.emptyBed(), bags: 8 })).toBe(true);
    expect(J.order(j, 'yard', { ...J.emptyBed(), bags: 8 })).toBe(false); // one at a time
    J.deliver(j); expect(j.order).toBe(null); expect(j.stock.bags).toBe(8);
  });
  it('a site delivery counts once ordered, can be built from, and one order costs no points', () => {
    const j = J.newJob(); accept(j, true); fill(j, 64); j.bed.bags = 2;
    expect(J.stageOf(j)).toBe('Load');
    J.order(j, 'site', { ...J.emptyBed(), bags: 8 });
    expect(J.stageOf(j)).toBe('Hitch'); expect(J.shortList(j)).toEqual([{ mat: 'bags', n: 8 }]);
    J.deliver(j); play(j); j.hours = 15;
    expect(J.inspect(j).score).toBe(100); expect(j.ground.bags + j.bed.bags).toBe(0);
  });
  it('unloading and picking up never loses or makes material', () => {
    const j = J.newJob(); accept(j, true); fill(j, 64); const t = J.takeoff(64);
    while (J.unload(j, 'site')); expect(j.ground).toEqual(t); expect(j.bed).toEqual(J.emptyBed());
    while (J.pickUp(j)); expect(j.bed).toEqual(t); expect(j.ground).toEqual(J.emptyBed());
  });
  it('dings extra deliveries and leftovers on the lawn', () => {
    const j = J.newJob(); accept(j, true); fill(j, 64); play(j); j.hours = 15; j.orders = 2; j.ground.bags = 2;
    expect(J.inspect(j).score).toBe(93);
  });
  it('the corner plug has to be smashed before it can be tossed', () => {
    const j = J.newJob(); j.old.forEach(o => (o.at = 'trailer'));
    const r: unknown[] = []; for (let k = J.tossPlug(j); k; k = J.tossPlug(j)) r.push(k);
    expect(r).toEqual(['tossed', 'tossed', 'smash', 'smash', 'smash', 'smash', 'smash', 'tossed']);
  });
  it('no building over old posts, and the machine carries one plug at a time', () => {
    const j = J.newJob(); accept(j, true); fill(j, 64); J.layout(j, 8);
    expect(J.canBuild(j, 0)).toBe(false);
    expect(J.pull(j, 0, 1)).toBe(true); expect(J.pull(j, 1, 1)).toBe(false); J.dropPlug(j); expect(J.pull(j, 1, 1)).toBe(true);
  });
  it('old posts come out by hand too, straight to the trailer, for a lot more hours', () => {
    const j = J.newJob(); accept(j, true); fill(j, 64); J.layout(j, 8); const h0 = j.hours;
    expect(J.pull(j, 0, 0.5, true)).toBe(false); expect(J.pull(j, 0, 0.5, true)).toBe(true); expect(j.old[0].at).toBe('trailer'); const byHand = j.hours - h0;
    expect(J.pull(j, 1, 1)).toBe(true); expect(byHand).toBeGreaterThan(3 * (j.hours - h0 - byHand)); expect(J.handExtra(JOB)).toBeGreaterThan(JOB.oldPosts.length);
  });
  it('mixes only what the posts need and never in a dirty barrow', () => {
    const j = J.newJob(); accept(j, true); fill(j, 64); J.layout(j, 8); j.holes.forEach(h => (h.depth = 50));
    expect(J.setPost(j, 0, 0)).toBe(false); // nothing mixed yet
    j.barrow = 1; expect(J.mix(j)).toBe(0); j.barrow = 0;
    expect(J.mix(j)).toBe(5); expect(J.mix(j)).toBe(0); for (let i = 0; i < 5; i++) expect(J.setPost(j, i, 0)).toBe(true);
    expect(J.mix(j)).toBe(5); expect(J.have(j, 'bags')).toBe(0);
    const k = J.newJob(); accept(k, true); fill(k, 64); J.layout(k, 8); k.stone = 2; expect(J.batchSize(k)).toBe(2); k.stone = 0; expect(J.mix(k)).toBe(0); J.moreStone(k); expect(J.mix(k)).toBe(5);
  });
  it('dirt goes hole to barrow to trailer without getting lost, and a full barrow stops', () => {
    const j = J.newJob(); accept(j, true); J.layout(j, 8); j.holes.forEach((_, i) => J.dig(j, i, 6, false));
    const all = J.dirtLeft(j); j.holes.forEach((_, i) => J.shovel(j, i, 99));
    expect(j.barrow).toBeCloseTo(3.5); expect(J.shovel(j, 9, 1)).toBe(false);
    J.dumpBarrow(j); expect(J.dirtLeft(j) + j.trailerDirt).toBeCloseTo(all);
  });
  it('dings dirt, scraps and gear left behind', () => {
    const j = J.newJob(); accept(j, true); fill(j, 64); play(j); j.holes[0].dirt = 1; j.scraps = 'lawn'; j.leftBehind = ['the Mammoth'];
    expect(J.inspect(j).score).toBe(78);
  });
  it('dig day ends at the dump, build day starts at the hitch', () => {
    const j = J.newJob(); accept(j, true); fill(j, 64); j.rigOut = true; J.layout(j, 8); j.marks = j.marks.map(() => 0);
    j.old.forEach((_, i) => { J.pull(j, i, 1); J.dropPlug(j); }); j.holes.forEach((h, i) => { h.depth = 50; h.dirt = 0; if (!j.wet) J.mix(j); J.setPost(j, i, 0); });
    expect(J.stageOf(j)).toBe('Dump'); expect(J.dumpTime(j)).toBe(true); expect(J.dumped(j)).toBe(false);
    while (J.tossPlug(j)); expect(J.dumped(j)).toBe(true);
    J.nextDay(j); expect(J.stageOf(j)).toBe('Hitch'); j.rigOut = true; expect(J.stageOf(j)).toBe('Setup'); J.setUp(j); expect(J.stageOf(j)).toBe('Build'); expect(J.dumpTime(j)).toBe(false);
  });
  it('nothing gets nailed until it is cut, and a bad cut costs rails', () => {
    const j = J.newJob(); accept(j, true); fill(j, 64); J.layout(j, 8); j.old.forEach(o => (o.at = 'crate')); j.holes.forEach(h => (h.set = true));
    expect(J.bayIn(j)).toBe(90); expect(J.inText(90)).toBe('7 ft 6 in'); expect(J.cutChoices(j)).toEqual([87, 90, 96]);
    expect(J.canBuild(j, 0)).toBe(false);
    const rails = J.have(j, 'rails'); expect(J.cutFirst(j, 96)).toBe(false); expect(J.have(j, 'rails')).toBe(rails - 3); expect(j.badCuts).toBe(1);
    expect(J.cutFirst(j, 90)).toBe(true); expect(J.canBuild(j, 0)).toBe(true); J.build(j, 0, 0.5);
    expect(J.canBuild(j, 1)).toBe(false); expect(J.canBuild(j, 0)).toBe(false); J.cutRest(j); expect(J.canBuild(j, 1)).toBe(true);
  });
  it('board on board goes up in two rows, and the tops get cut before the gate', () => {
    const j = J.newJob(); accept(j, true); fill(j, 64); J.layout(j, 8); j.old.forEach(o => (o.at = 'crate')); j.holes.forEach(h => { h.set = true; h.depth = 50; h.dirt = 0; }); j.marks.fill(0); J.nextDay(j); j.rigOut = true; J.setUp(j); J.cutFirst(j, 90); J.cutRest(j);
    J.build(j, 0, 1); expect(j.sections[0]).toBe(0.5); J.build(j, 0, 1); expect(j.sections[0]).toBe(0.5); // the front row waits
    j.sections.forEach((_, i) => J.build(j, i, 1)); expect(j.sections.every(s => s === 0.5)).toBe(true); expect(J.trimTops(j, [])).toBe(false);
    j.sections.forEach((_, i) => J.build(j, i, 1)); expect(J.stageOf(j)).toBe('Trim'); expect(J.trimTops(j, [12.04, 40])).toBe(true); expect(j.tops).toEqual([12, 40]); expect(J.stageOf(j)).toBe('Gate'); expect(J.trimTops(j, [])).toBe(false);
    J.hangGate(j, 0.75); const wavy = J.inspect(j).score; j.tops = []; const flat = J.inspect(j).score; expect(flat - wavy).toBe(4); j.brace = 'down'; expect(flat - J.inspect(j).score).toBe(6); j.brace = 'up'; expect(J.inspect(j).score).toBe(flat);
    const s = { h: 0.5, v: 0 }; let on = true; for (let i = 0; i < 300; i++) on = J.steerSaw(s, s.h + s.v * 0.4 < 0.5, 1 / 30) && on; expect(on).toBe(true); for (let i = 0; i < 90; i++) on = J.steerSaw(s, false, 1 / 30); expect(on).toBe(false);
  });
  it('pickets need the right spacer, and go on crooked when it is not flat', () => {
    const P = { ...CLASSIC, id: 'pk', kind: 'picket' as const, oldPosts: [], gasLinePost: -1 }; pickJob(P); const j = J.newJob(); accept(j, true); J.layout(j, 8); j.holes.forEach(h => { h.set = true; h.depth = 50; }); J.nextDay(j); Object.assign(j.ground, { rails: 16, boards: 96, gate: 1 }); J.setUp(j); J.cutFirst(j, J.bayIn(j)); J.cutRest(j);
    const s = J.spacerFor(j); expect(s).toBe(3.75); expect(Math.abs(J.lastGap(j, s) - s)).toBeLessThan(1); expect(J.spacerChoices(j)).toContain(s); expect(J.nailPickets(j, 0, 0)).toBe(false);
    J.build(j, 0, 0.2); expect(J.nailPickets(j, 0, 0)).toBe(false); j.spacer = s; let n = 0; while (J.nailPickets(j, 0, 0)) n++; expect(n).toBe(4); expect(j.sections[0]).toBe(1); expect(j.bent ?? []).toEqual([]);
    const a = { id: 'a', name: 'A', role: 'carpenter' as const, skill: 5 }; J.mateBuild(j, a, 1, 2); J.nailPickets(j, 1, 0.9); expect(j.bent!.length).toBe(1); while (J.nailPickets(j, 1, 0, 2)); expect(j.sections[1]).toBe(1); // finishing what an employee started
    j.sections.forEach((_, i) => J.build(j, i, 1)); J.hangGate(j, 0.75); const one = J.inspect(j).score; j.bent = []; expect(J.inspect(j).score).toBe(one + 1); j.spacer = s + 0.75; expect(J.inspect(j).score).toBe(one - 3); expect(J.needsTrim(j)).toBe(false); pickJob(CLASSIC);
  });
  it('cedar wants the right nails, and black chain link gets its scratches painted', () => {
    const mk = (spec: object) => { pickJob({ ...CLASSIC, oldPosts: [], gasLinePost: -1, ...spec }); const j = J.newJob(); accept(j, true); J.layout(j, 8); j.holes.forEach(h => { h.set = true; h.depth = 50; }); J.nextDay(j); return j; };
    const c = mk({ id: 'ced', grade: 'cedar' }); expect(J.needsNails(c)).toBe(true); const s = J.inspect(c).score; c.nails = 'dipped'; expect(J.needsNails(c)).toBe(false); expect(J.inspect(c).score).toBe(s); c.nails = 'plain'; expect(J.inspect(c).score).toBe(s - 10); c.nails = 'stainless'; expect(J.inspect(c).score).toBe(Math.min(100, s + 3));
    const b = mk({ id: 'blk', kind: 'chain', grade: 'black' }); expect(J.needsNails(b)).toBe(false); Object.assign(b.ground, { rails: 9, boards: 99 }); while (J.layRail(b)); while (J.hangMesh(b, 0.77)); expect(b.scuffs).toEqual([34, 64]); const raw = J.inspect(b).score; expect(J.dab(b, 5)).toBe(false); J.dab(b, 0); J.dab(b, 0); expect(J.inspect(b).score).toBe(raw + 4);
    expect(J.needsNails(mk({}))).toBe(false); pickJob(CLASSIC);
  });
  it('every board has three jobs that lay out, cut and clear their old posts and gas line', () => {
    for (let seed = 0; seed < 60; seed++) {
      const board = makeBoard(seed); expect(board.length).toBe(3); expect(new Set(board.map(b => b.lot)).size).toBe(3); expect(new Set(board.map(b => b.customer)).size).toBe(3);
      expect(makeBoard(seed)).toEqual(board);
      for (const spec of board) {
        pickJob(spec); const j = J.newJob(); expect(j.spec).toEqual(spec); accept(j, true); fill(j, spec.actualFt);
        const n = J.sectionsFor(spec.actualFt); expect(J.layout(j, n - 1)).toBe(false); expect(J.layout(j, n)).toBe(true);
        const at = J.postsAt(spec.actualFt); expect(at.length).toBe(j.holes.length); expect(spec.gasLinePost).toBeLessThan(at.length - 1);
        for (const o of spec.oldPosts) expect(Math.min(...at.map(p => Math.abs(p - o)))).toBeGreaterThan(3);
        expect(new Set(spec.oldPosts).size).toBe(spec.oldPosts.length); expect(spec.oldPosts.length).toBeLessThanOrEqual(4);
        expect(J.cutChoices(j)).toContain(J.bayIn(j)); expect(new Set(J.cutChoices(j)).size).toBe(3); expect(J.bayIn(j)).toBeLessThanOrEqual(96);
        expect(j.old.length).toBe(spec.oldPosts.length); expect(J.shortList(j)).toEqual([]); expect(J.newJob().stock.posts > 0).toBe(spec.yardLumber);
      }
    }
    pickJob(CLASSIC);
  });
  it('the old fence comes down before posts get pulled, and the wood has to leave', () => {
    const j = J.newJob(); J.accept(j, true); expect(j.tear.length).toBe(4); expect(J.stageOf({ ...j, stoneBought: 2, bed: J.takeoff(64), rigOut: true, stakes: [[0, 0], [0, 9]] })).toBe('Tear'); expect(J.torn(j)).toBe(false); expect(J.pull(j, 0, 1)).toBe(false);
    expect(J.tearAt(j, 1)).toBe(0); expect(J.tearAt(j, JOB.actualFt - 1)).toBe(3); expect(J.tearAt(j, JOB.actualFt + 5)).toBe(-1);
    const h0 = j.hours; for (let i = 0; i < 4; i++) { J.tearOut(j, i, 0.5); expect(J.tearAt(j, (i + 0.5) * JOB.actualFt / 4)).toBe(i); J.tearOut(j, i, 0.6); }
    expect(J.torn(j)).toBe(true); expect(j.oldWood).toBe('lawn'); expect(j.hours).toBeGreaterThan(h0); expect(J.tearAt(j, 1)).toBe(-1); expect(J.pull(j, 0, 1)).toBe(true);
    J.loadOld(j); expect(J.emptied(j)).toBe(false); J.tossOld(j); expect(j.oldWood).toBe('crate');
    pickJob({ ...CLASSIC, oldPosts: [] }); const b = J.newJob(); expect(b.tear).toEqual([]); expect(J.torn(b)).toBe(true); pickJob(CLASSIC);
  });
  it('stakes and spray marks come before digging, and sloppy ones cost points', () => {
    const j = J.newJob(); J.accept(j, true); J.buyStone(j, 2); j.tear = []; const ready = { ...j, bed: J.takeoff(64), rigOut: true };
    expect(J.stageOf(ready)).toBe('Stake'); J.stake(ready, 0, [1, 1], 0.1); expect(J.staked(ready)).toBe(false); J.stake(ready, 1, [1, 9], 0.5); J.stake(ready, 1, [5, 5], 0); expect(ready.stakes[1]).toEqual([1, 9]);
    expect(J.stageOf(ready)).toBe('Layout'); J.layout(ready, 8); expect(J.stageOf(ready)).toBe('Mark'); expect(ready.marks.filter(m => m === null).length).toBe(8);
    const h = ready.hours; expect(J.spray(ready, 1, 9)).toBe(false); expect(ready.hours).toBeGreaterThan(h); expect(ready.marks[1]).toBe(null);
    ready.marks.forEach((m, i) => m === null && J.spray(ready, i, -6)); expect(J.marked(ready)).toBe(true); expect(J.stageOf(ready)).toBe('Dig');
    const notes = J.inspect(ready).notes.map(n => n.text); expect(notes).toContain('Fence is 20 in off the property line'); expect(notes).toContain('Post spacing is sloppy');
    ready.stakeErr = [1.4, 0]; expect(J.inspect(ready).notes.map(n => n.text)).toContain('Fence is built off the property line');
  });
  it('a fence with corners puts a post on every corner and keeps every bay at 8 ft', () => {
    let seen = 0;
    for (let seed = 0; seed < 80; seed++) { const spec = makeBoard(seed)[2]; if (spec.runs.length < 2) continue; seen++; pickJob(spec);
      expect(spec.runs.reduce((a, b) => a + b, 0)).toBe(spec.actualFt); expect(spec.pins.length).toBe(spec.runs.length + 1); expect(spec.saidFt).toBe(spec.actualFt);
      const at = J.postsAt(spec.actualFt), n = J.sectionsFor(spec.actualFt); expect(at.length).toBe(n + 2); expect(J.takeoff(spec.actualFt).posts).toBe(at.length);
      let c = 0; for (const r of spec.runs) { c += r; expect(at.some(f => Math.abs(f - c) < 1e-6)).toBe(true); }
      for (let i = 2; i < at.length; i++) expect(at[i] - at[i - 1]).toBeCloseTo(8, 6);
      spec.runs.forEach((r, k) => { const [x0, z0] = spec.pins[k], [x1, z1] = spec.pins[k + 1]; expect(Math.hypot(x1 - x0, z1 - z0) / 0.3048).toBeCloseTo(r, 0); });
      const j = J.newJob(); J.accept(j, true); j.tear.forEach((_, i) => J.tearOut(j, i, 1)); expect(j.stakes.length).toBe(spec.pins.length); expect(J.layout(j, n)).toBe(true); expect(J.bayIn(j)).toBe(96);
    }
    expect(seen).toBeGreaterThan(20); pickJob(CLASSIC);
  });
  it('rush jobs show up after the first days, cut the hours and double the pool', () => {
    expect(makeBoard(0).concat(makeBoard(1)).some(s => s.rush)).toBe(false);
    const rush = Array.from({ length: 40 }, (_, d) => makeBoard(d + 2)).flat().filter(s => s.rush); expect(rush.length).toBeGreaterThan(10);
    for (const s of rush) expect(s.blurb).toContain('Rush job');
    pickJob(CLASSIC); const j = J.newJob(); J.accept(j, true); const base = J.inspect({ ...j, hours: 10 }).pool; JOB.rush = true; expect(J.inspect({ ...j, hours: 10 }).pool).toBe(base * 2); pickJob(CLASSIC); expect(JOB.rush).toBeUndefined();
  });
  it('each kind of fence has its own bill of materials, and the board shows all three', () => {
    const kinds = new Set(Array.from({ length: 30 }, (_, d) => makeBoard(d)).flat().map(s => s.kind ?? 'board')); expect([...kinds].sort()).toEqual(['board', 'chain', 'picket']);
    const chain = Array.from({ length: 30 }, (_, d) => makeBoard(d)).flat().find(s => s.kind === 'chain')!; pickJob(chain);
    expect(PER.rails).toBe(1); expect(MATS.boards.name).toContain('Mesh'); expect(JOB.fence).toContain('chain link'); const s = J.sectionsFor(chain.actualFt), need = J.takeoff(chain.actualFt); expect(need.rails).toBe(J.railsAlong(chain.actualFt).length); expect(need.boards).toBe(s * 2);
    pickJob(CLASSIC); expect(PER.rails).toBe(3); expect(PER.boards).toBe(16); expect(MATS.boards.name).toContain('1x6'); expect(JOB.kind).toBeUndefined();
  });
  it('bought gear changes the numbers and selling it back resets them', () => {
    applyGear(['barrow', 'bit', 'drum']); expect([DIRT.barrow, DIG.auger, PER.batch]).toEqual([5, 24, 7]);
    applyGear([]); expect([DIRT.barrow, DIG.auger, PER.batch]).toEqual([3.5, 16, 5]);
  });
  it('a callback wipes the pool', () => {
    for (const o of [{ depth: 40 }, { lean: 0.8 }, { gap: 0.25 }]) {
      const j = J.newJob(); accept(j, true); fill(j, 64); play(j, o); j.hours = 10;
      expect(J.inspect(j)).toMatchObject({ callback: true, pool: 0 });
    }
  });
  it('augering the marked post hits gas once, hand digging does not', () => {
    const j = J.newJob(); accept(j, true); J.layout(j, 8);
    expect(J.dig(j, JOB.gasLinePost, 7, false)).toBe('ok');
    expect(J.dig(j, JOB.gasLinePost, 0.1, true)).toBe('gas');
    expect(J.dig(j, JOB.gasLinePost, 0.1, true)).toBe('ok');
  });
  it('cannot build with an empty truck', () => {
    const j = J.newJob(); accept(j, true); J.layout(j, 8);
    J.build(j, 0, 1); expect(j.sections[0]).toBe(0);
    expect(J.hangGate(j, 0.75)).toBe(false);
  });
  it('walks through the stages in order', () => {
    const j = J.newJob(); expect(J.stageOf(j)).toBe('Brief');
    accept(j, true); expect(J.stageOf(j)).toBe('Load');
    fill(j, 64); expect(J.stageOf(j)).toBe('Hitch'); j.rigOut = true; expect(J.stageOf(j)).toBe('Layout');
    play(j); expect(J.stageOf(j)).toBe('Dump'); expect(J.dumped(j)).toBe(true); j.walked = false; expect(J.stageOf(j)).toBe('Inspect');
  });
  it('rock turns up partway down, slows the hole and costs time once', () => {
    pickJob({ ...CLASSIC, rock: [3] }); const j = J.newJob(); J.accept(j, true); J.layout(j, 8);
    let hit = 0; for (let k = 0; k < 40 && j.holes[3].depth < 48; k++) if (J.dig(j, 3, 0.1, true) === 'rock') hit++; expect(hit).toBe(1); expect(j.rockHit).toEqual([3]);
    const t = (i: number) => { const g = J.newJob(); J.accept(g, true); J.layout(g, 8); let n = 0; while (g.holes[i].depth < 48 && n++ < 500) J.dig(g, i, 0.1, true); return [n, g.hours]; };
    const [slowN, slowH] = t(3), [fastN, fastH] = t(2); expect(slowN).toBeGreaterThan(fastN * 1.5); expect(slowH).toBeGreaterThan(fastH); pickJob(CLASSIC);
    const days = Array.from({ length: 40 }, (_, d) => makeBoard(d)).flat(), rocky = days.filter(s => s.rock); expect(rocky.length).toBeGreaterThan(20); expect(rocky.length).toBeLessThan(110); expect(makeBoard(0).some(s => s.rock)).toBe(false); expect(rocky.every(s => !s.rock!.includes(s.gasLinePost) && !s.rock!.includes(0))).toBe(true);
  });
  it('progress runs from nothing to a hundred and the list says what is left', () => {
    pickJob(CLASSIC); const j = J.newJob(); expect(J.progress(j)).toBe(0); J.accept(j, true); const p0 = J.progress(j); expect(p0).toBeLessThan(10);
    j.stakes = j.stakes.map(() => [0, 0] as [number, number]); j.tear = j.tear.map(() => 1); J.layout(j, 8); j.marks = j.marks.map(() => 0); const p1 = J.progress(j); expect(p1).toBeGreaterThan(p0);
    j.old.forEach(o => (o.at = 'crate')); j.holes.forEach(h => { h.depth = 50; h.set = true; }); const p2 = J.progress(j); expect(p2).toBeGreaterThan(p1 + 30); expect(J.todo(j).find(x => x.text === 'sections to build')!.n).toBe(8);
    j.sections = j.sections.map(() => 1); j.gateGap = 0.75; j.walked = true; expect(J.progress(j)).toBeGreaterThan(90); expect(J.progress(j)).toBeLessThan(100); j.phase = 'done'; expect(J.progress(j)).toBe(100);
  });
  it('wrong cuts never take more rails than there are', () => {
    pickJob(CLASSIC); const j = J.newJob(); accept(j, true); J.layout(j, 8); j.bed.rails = 4; j.ground.rails = 0;
    J.cutFirst(j, 1); J.cutFirst(j, 1); J.cutFirst(j, 1); expect(j.bed.rails).toBe(0); expect(j.badCuts).toBe(3);
  });
  it('an employee can be handed a chore and finishes what is half done', () => {
    pickJob(CLASSIC); const mk = () => { const j = J.newJob(); J.accept(j, true); J.layout(j, J.sectionsFor(64)); j.marks = j.marks.map(() => 0); j.tear = [1, 1, 1, 1]; j.old = []; for (const m of ['posts', 'rails', 'boards', 'bags', 'gate'] as const) j.ground[m] = J.takeoff(64)[m]; j.stone = 10; return j; };
    const ace: J.Mate = { id: 'a', name: 'A', role: 'carpenter', skill: 5 }, green: J.Mate = { id: 'g', name: 'G', role: 'labourer', skill: 1 }, j = mk(); j.crew = [ace]; expect(J.choresNow(j)).toEqual(['dig', 'set', 'dirt']); expect(J.choresNow(J.newJob())).toEqual([]);
    J.dig(j, 2, 5, false); const half = j.holes[2].depth; expect(J.targets(j, 'dig')).toContain(2); while (J.targets(j, 'dig').length) J.mateDig(j, ace, J.targets(j, 'dig')[0], 0.5);
    expect(half).toBeLessThan(48); expect(j.holes.every(h => h.depth >= 48 && h.depth <= 56)).toBe(true); expect(j.gasHit).toBe(false); expect(J.choresNow(j)).not.toContain('dig');
    for (let k = 0; k < 50 && J.targets(j, 'set').length; k++) { if (!j.crewWet.a) J.mateMix(j, ace); J.mateSet(j, ace, J.targets(j, 'set')[0], 0); } expect(j.holes.every(h => h.set && J.isPlumb(h.lean))).toBe(true); expect(j.ground.bags).toBe(0); expect(j.stone).toBe(0); expect(j.wet).toBe(0);
    const hours = (m: J.Mate) => { const x = mk(), h = x.hours; J.mateDig(x, m, 1, 1); return x.hours - h; }; expect(hours(green)).toBeGreaterThan(hours(ace) * 1.5);
    const w = mk(); w.crew = [ace]; w.holes.forEach(h => (h.depth = 50)); const was = [w.stone, J.have(w, 'bags')]; J.mateMix(w, ace); expect(J.crewWet(w)).toBeGreaterThan(0); J.putBack(w, ace); expect([w.stone, J.have(w, 'bags')]).toEqual(was); expect(J.crewWet(w)).toBe(0); // told to do something else with a full bucket
    const k = mk(); k.crew = [green]; k.holes.forEach(h => (h.depth = 50)); J.mateMix(k, green); expect(J.batchSize(k)).toBe(5); J.mateSet(k, green, 0, 0.1); expect(J.isPlumb(k.holes[0].lean)).toBe(false); expect(J.straighten(k, 0)).toBe(true); expect(J.isPlumb(k.holes[0].lean)).toBe(true); expect(J.straighten(k, 0)).toBe(false); k.holes[0].lean = 0.5; k.day = 2; expect(J.straighten(k, 0)).toBe(false); // the odd one leans, and it can be fixed the same day
    j.day = 2; j.comp = true; j.cut = j.sections.length; J.build(j, 0, 0.5); while (J.targets(j, 'nail').length) J.mateBuild(j, ace, J.targets(j, 'nail')[0], 0.5); expect(j.sections.every(x => x >= 1)).toBe(true); expect(J.choresNow(j)).toEqual([]); expect(j.ground.boards).toBe(0);
  });
  it('hours lost to the weather are kept apart, and better gear takes hours off', () => {
    pickJob(CLASSIC); const cost = () => { const j = J.newJob(); J.accept(j, true); J.layout(j, 8); const h = j.hours; J.dig(j, 0, 1, true); return [j.hours - h, j.wx]; };
    const [dry, none] = cost(); WX.hours = 1.35; const [wet, lost] = cost(); WX.hours = 1; WORK.dig = 0.8; const [sharp] = cost(); WORK.dig = 1; expect(none).toBe(0); expect(wet - lost).toBeCloseTo(dry); expect(sharp).toBeCloseTo(dry * 0.8);
  });
});

describe('the Mammoth bucket', () => {
  const dug = () => { pickJob(CLASSIC); const j = J.newJob(); J.accept(j, true); J.layout(j, J.sectionsFor(64)); return j; };
  it('scoops what it holds, dumps in the trailer, and will not come off loaded', () => {
    const j = dug(); j.holes.forEach(h => { h.depth = 50; h.dirt = 1.2; }); j.old.forEach(o => { o.at = 'crate'; }); const all = J.dirtLeft(j);
    expect(J.scoop(j, 0, 1)).toBe(false); expect(J.swapTool(j)).toBe(true); j.holes.forEach((_, i) => J.scoop(j, i, 9)); expect(j.scoop).toBeCloseTo(Math.min(all, BUCKET.holds)); expect(J.dirtLeft(j)).toBeCloseTo(all); expect(J.swapTool(j)).toBe(false);
    const h = j.hours; J.dumpBucket(j); expect(j.trailerDirt).toBeCloseTo(Math.min(all, BUCKET.holds)); expect(j.hours - h).toBeCloseTo(HOURS.bucketRun); expect(J.swapTool(j)).toBe(true); expect(J.augerWork(j)).toBe(false);
  });
  it('dirt left in it overnight is back on the lawn, and the auger is on in the morning', () => {
    const j = dug(); j.holes[2].dirt = 1; expect(J.augerWork(j)).toBe(true); J.swapTool(j); J.scoop(j, 2, 9); J.nextDay(j); expect(j.scoop).toBe(0); expect(j.bucket).toBe(false); expect(J.dirtLeft(j)).toBeCloseTo(1);
  });
});

describe('chain link', () => {
  const all = Array.from({ length: 200 }, (_, d) => makeBoard(d)).flat().filter(s => s.kind === 'chain');
  const posts = (spec: typeof all[0]) => { pickJob(spec); const j = J.newJob(); J.accept(j, true); j.stakes = spec.pins.map(() => [0, 0]); J.layout(j, J.sectionsFor(spec.actualFt)); j.marks.fill(0); j.tear.fill(1); j.old.forEach(o => (o.at = 'crate')); j.holes.forEach(h => { h.depth = 50; h.set = true; }); const t = J.takeoff(spec.actualFt); Object.assign(j.ground, { rails: t.rails, boards: t.boards, gate: 1 }); J.nextDay(j); return j; };
  it('the top rail runs end to end, stops at corners, and only the last length of a run gets cut', () => {
    expect(all.some(s => s.runs.length > 1)).toBe(true);
    for (const s of all) { pickJob(s); const R = J.railsAlong(s.actualFt), ends = [4]; let c = 0; for (const r of s.runs) ends.push(c += r); expect(R[0].from).toBe(4); expect(R[R.length - 1].to).toBe(s.actualFt); R.forEach((r, i) => { expect(r.to - r.from).toBeLessThanOrEqual(CHAIN.rail); if (i) expect(r.from).toBe(R[i - 1].to); if (r.to - r.from < CHAIN.rail - 0.01) expect(ends).toContain(r.to); for (const e of ends) expect(r.from < e - 0.01 && r.to > e + 0.01).toBe(false); }); const M = J.rollsAlong(); expect(M[M.length - 1].b).toBe(J.sectionsFor(s.actualFt)); }
    pickJob(CLASSIC);
  });
  it('goes rail, mesh, ties, with no trailer, no air and no dump run, and uses exactly what the takeoff says', () => {
    for (const s of all.slice(0, 12)) {
      const j = posts(s); expect(J.stageOf(j)).toBe('Build'); J.build(j, 0, 1); expect(j.sections[0]).toBe(0); expect(J.hangMesh(j, 0.77)).toBe(false); expect(J.nextCarry(j)).toBe('rail');
      while (J.nextCarry(j) === 'rail') expect(J.layRail(j)).toBe(true); expect(J.layRail(j)).toBe(false); while (J.nextCarry(j) === 'mesh') expect(J.hangMesh(j, 0.77)).toBe(true);
      j.sections.forEach((_, i) => J.build(j, i, 1)); expect(J.stageOf(j)).toBe('Gate'); expect([j.ground.rails, j.ground.boards]).toEqual([0, 0]); expect(J.remaining(j)).toMatchObject({ rails: 0, boards: 0 }); J.hangGate(j, 0.75); J.loadScraps(j); expect(J.dumped(j)).toBe(true); expect(J.emptied(j)).toBe(true); j.walked = true; expect(J.todo(j).filter(x => x.n).length).toBe(1);
      const good = J.inspect(j).score; j.mesh[0] = CHAIN.max; expect(J.inspect(j).score).toBe(good - 4);
    }
    pickJob(CLASSIC);
  });
  it('an employee can do all of it, and somebody already carrying a rail is counted', () => {
    const j = posts(all[0]), m: J.Mate = { id: 'a', name: 'A', role: 'carpenter', skill: 5 }, n = J.railsAlong(JOB.actualFt).length; expect(J.nextCarry(j, 1)).toBe('rail'); for (let i = 0; i < n - 1; i++) J.mateHang(j, m, 'rail', 0.5); expect(J.nextCarry(j, 1)).toBeNull(); expect(J.targets(j, 'nail')).toEqual([]); J.mateHang(j, m, 'rail', 0.5);
    while (J.nextCarry(j)) J.mateHang(j, m, 'mesh', 0); expect(j.mesh.every(t => t < CHAIN.hi)).toBe(true); while (J.targets(j, 'nail').length) J.mateBuild(j, m, J.targets(j, 'nail')[0], 0.5); expect(j.sections.every(s => s >= 1)).toBe(true); pickJob(CLASSIC);
  });
  it('a pool fence waits for its height before the mesh', () => { const j = posts({ ...all[0], pool: true }); while (J.nextCarry(j)) J.layRail(j); expect(j.topRail).toBe(J.railsAlong(JOB.actualFt).length); expect(j.mesh.length).toBe(0); j.pool!.gap = 2; expect(J.nextCarry(j)).toBe('mesh'); pickJob(CLASSIC); });
  it('a job saved before this existed can still be finished', () => {
    const old = (secs: number) => { const j = posts(all[1]); j.sections.fill(secs); j.comp = true; j.ground.rails = 9; delete (j as Partial<J.Job>).topRail; delete (j as Partial<J.Job>).mesh; J.oldChain(j); return j; };
    const half = old(0.5); while (J.nextCarry(half) === 'rail') expect(J.layRail(half)).toBe(true); while (J.nextCarry(half)) expect(J.hangMesh(half, 0.77)).toBe(true); expect(J.canBuild(half, 0)).toBe(true); expect(half.ground.rails).toBe(0); const done = old(1); expect(J.nextCarry(done)).toBeNull(); expect(J.stageOf(done)).toBe('Gate'); pickJob(CLASSIC);
  });
});
