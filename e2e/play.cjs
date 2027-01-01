// Plays the whole job, dig day and build day, through the real controls. Usage: node e2e/play.cjs <url> [outDir] [trust]
// "trust" takes the customer's number and one yard of stone, so it has to order more of both.
const { chromium } = require('playwright');
const [url, out = '/tmp/shots', mode = 'ask', only = trust0()] = process.argv.slice(2), trust = mode === 'trust';
function trust0() { return process.argv[4] === 'trust' ? 'report|fail|stone' : '.'; } // 4th argument: only take screenshots whose name matches
require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1100, height: 640 } }); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto(url + '?debug'); await p.waitForFunction(() => window.sim); await p.evaluate(() => sim.stop());
  let n = 0; const shot = async (name, yaw, pitch) => { if (!new RegExp(only).test(name)) return; await p.evaluate(([y, q]) => { if (y !== undefined) sim.view(y, q); sim.step(1 / 60); sim.render(); }, [yaw, pitch]); await p.screenshot({ path: `${out}/${String(n++).padStart(2, '0')}-${name}.png` }); };
  await p.click('#go');
  await p.evaluate(() => {
    const I = sim.input, D = 1 / 30, ang = a => Math.atan2(Math.sin(a), Math.cos(a)), at = o => `${o.x.toFixed(1)},${o.z.toFixed(1)}`;
    window.run = k => { for (let i = 0; i < k; i++) sim.step(D); };
    const walk1 = (x, z, r) => { let best = 1e9, since = 0; for (let i = 0; i < 3000; i++) { const d = Math.hypot(x - sim.pos.x, z - sim.pos.z); if (d < r) { I.keys.clear(); sim.step(D); return true; } if (d < best - 0.05) { best = d; since = 0; } else if (++since > 60) break; sim.view(Math.atan2(x - sim.pos.x, z - sim.pos.z), 0.28); I.keys.add('KeyW'); sim.step(D); } I.keys.clear(); return false; };
    // straight there, or around whatever is parked in the way
    window.walkTo = (x, z, r = 0.6) => { for (let k = 0; k < 4; k++) { if (walk1(x, z, r)) return true; for (const o of [sim.truck.pos, sim.rig.tr.pos].filter(o => Math.hypot(o.x - sim.pos.x, o.z - sim.pos.z) < 12)) for (const [dx, dz] of [[6, 0], [-6, 0], [0, 6], [0, -6], [6, 6], [-6, -6], [6, -6], [-6, 6]]) { if (walk1(o.x + dx, o.z + dz, 1) && walk1(x, z, r)) return true; } run(90); } throw Error(`walk stuck at ${at(sim.pos)} going ${x},${z}`); };
    window.stopTruck = () => { I.keys.clear(); for (let i = 0; i < 400 && Math.abs(sim.truck.v) > 0.3; i++) { I.keys.add(sim.truck.v > 0 ? 'KeyS' : 'KeyW'); sim.step(D); I.keys.clear(); } run(20); };
    window.driveTo = (pts, max = 13) => { for (const [x, z, lim] of pts) { let ok = false; for (let i = 0; i < 9000; i++) { const t = sim.truck, d = Math.hypot(x - t.pos.x, z - t.pos.z); if (d < 3) { ok = true; break; } const e = ang(Math.atan2(x - t.pos.x, z - t.pos.z) - t.yaw); ['KeyA', 'KeyD', 'KeyW', 'KeyS'].forEach(k => I.keys.delete(k)); if (e > 0.05) I.keys.add('KeyA'); if (e < -0.05) I.keys.add('KeyD'); const v = lim || max, wait = Math.abs(t.pos.z) > 8.5 && Math.abs(t.pos.z) < 14 && Math.abs(z) < 8 && sim.traffic.cars.some(c => { const a = (t.pos.x - c.x) * c.dir; return a > -8 && a < 45; }); if (wait) { if (t.v > 0.2) I.keys.add('KeyS'); } else if (t.v < v) I.keys.add('KeyW'); else if (t.v > v + 1) I.keys.add('KeyS'); sim.step(D); } if (!ok) throw Error(`drive stuck at ${at(sim.truck.pos)} going ${x},${z}`); } stopTruck(); };
    // reverse until the ball is under the coupler
    window.backUp = () => { const R = sim.rig; for (let i = 0; i < 3000; i++) { const t = sim.truck, h = R.hitchOf(t.pos, t.yaw), c = R.coupler; if (h.distanceTo(c) < 0.8) return stopTruck(); const e = ang(Math.atan2(h.x - c.x, h.z - c.z) - t.yaw); I.keys.clear(); if (e > 0.02) I.keys.add('KeyD'); if (e < -0.02) I.keys.add('KeyA'); if (t.v > -1.6) I.keys.add('KeyS'); sim.step(D); } throw Error(`could not line up on the trailer from ${at(sim.truck.pos)}`); };
    // the Mammoth: turn on the spot, then go. tool=true lines up the auger instead of the seat
    window.ride = (x, z, r, tool) => { for (let i = 0; i < 5000; i++) { const m = sim.rig.mm, q = tool ? sim.rig.tool : m.pos; if (Math.hypot(x - q.x, z - q.z) < r) { I.keys.clear(); run(12); return; } const e = ang(Math.atan2(x - m.pos.x, z - m.pos.z) - m.yaw); I.keys.clear(); if (e > 0.05) I.keys.add('KeyA'); else if (e < -0.05) I.keys.add('KeyD'); if (Math.abs(e) < 0.4) I.keys.add('KeyW'); sim.step(D); } I.keys.clear(); throw Error(`Mammoth stuck at ${at(sim.rig.mm.pos)} going ${x},${z}`); };
    { const sx = x => x > 100 ? x + (window.DX || 0) : x, w0 = walkTo, r0 = ride, d0 = driveTo; window.walkTo = (x, z, r) => w0(sx(x), z, r); window.ride = (x, z, r, t) => r0(sx(x), z, r, t); window.driveTo = (pts, max) => d0(pts.filter(([x]) => !(window.DX && x >= 0 && x <= 100)).map(([x, z, l]) => [sx(x), z, l]), max); }
    window.act = re => { const a = sim.actions(), i = a.findIndex(x => x && new RegExp(re).test(x.label)); if (i < 0) throw Error(`no action ${re} at ${at(sim.pos)}; have ${a.map(x => x && x.label)}`); return i ? 'a2' : 'a1'; };
    window.tap = re => { const k = act(re); I.press(k); I.held[k] = false; sim.step(D); };
    window.hold = (re, until) => { for (let i = 0; i < 2500; i++) { if (until()) { I.held.a1 = I.held.a2 = false; sim.step(D); return; } const k = act(re); I.held[k] = true; sim.step(D); } throw Error(`hold ${re} never finished at ${at(sim.pos)}`); };
    window.toTruck = () => { const t = sim.truck, r = { x: -Math.cos(t.yaw), z: Math.sin(t.yaw) }; for (const s of [1.9, -1.9]) { try { walkTo(t.pos.x + r.x * s, t.pos.z + r.z * s, 0.8); break; } catch (e) {} } tap('Drive the truck'); };
    window.tailSpot = () => { const q = sim.rig.behind(4.4), y = sim.rig.tr.yaw; return [q.x - Math.cos(y) * 1.5, q.z + Math.sin(y) * 1.5]; }; // just off the ramps
    window.grab = () => { const w = sim.rig.wb.pos; walkTo(w.x, w.z, 1.4); tap('Grab'); };
    window.unloadGear = (dx, dz) => { let [x, z] = tailSpot(); walkTo(x, z, 0.7); tap('Take the wheelbarrow off'); walkTo(x + dx, z + dz, 0.8); tap('Set the barrow down'); walkTo(x, z, 0.7); tap('Back the Mammoth off'); run(45); tap('Run the Mammoth'); };
    window.loadGear = () => { grab(); const [x, z] = tailSpot(); walkTo(x, z, 0.8); tap('Load the barrow'); const m = sim.rig.mm.pos; walkTo(m.x, m.z, 1.9); tap('Run the Mammoth'); const b = sim.rig.behind(9), y = sim.rig.tr.yaw, rx = -Math.cos(y), rz = Math.sin(y), sd = (sim.rig.mm.pos.x - b.x) * rx + (sim.rig.mm.pos.z - b.z) * rz < 0 ? -4 : 4; ride(b.x + rx * sd, b.z + rz * sd, 1.5); ride(b.x, b.z, 1.2); const q = sim.rig.behind(4.6); ride(q.x, q.z, 1.2); tap('Drive it up'); run(45); };
  });
  const btn = t => p.locator('#sheet .btns button', { hasText: t }).first().click();
  const label = () => p.evaluate(() => document.getElementById('a1').textContent);
  const ev = (f, a) => p.evaluate(f, a);
  const PICK = +(process.env.JOB || 1); let LEN, OLD, GAS, NSEC, CUT; // 0 small, 1 medium, 2 long
  const HELP = !!process.env.HELPER;
  try {
    if (process.env.SLOPPY) await ev(() => { window.SLOPPY = 1; });
    if (process.env.OLD) await ev(() => { window.WANTOLD = 1; });
    if (process.env.SHAPE) await ev(n => { for (let d = 0; d < 200; d++) if (sim.makeBoard(d)[2].runs.length === n && (!window.WANTOLD || sim.makeBoard(d)[2].oldPosts.length)) { sim.prof.day = d; return; } throw Error('no such board'); }, process.env.SHAPE === 'U' ? 3 : 2);
    await ev(() => { window.runOf = f => { let c = 0, k = 0; for (const r of sim.JOB.runs) { if (f <= c + r + 1e-6) break; c += r; k++; } return Math.min(k, sim.JOB.runs.length - 1); };
      window.sd = f => runOf(f) >= 2 ? 1 : -1; window.CUR = 0;
      window.goOut = (ft, off = 1.6, r = 0.6) => { const ends = []; let c = 0; for (const len of sim.JOB.runs.slice(0, -1)) { c += len; ends.push(c); }
        window.CUR = sim.local(sim.pos).ft; const lo = Math.min(CUR, ft), hi = Math.max(CUR, ft), via = ends.filter(e => e > lo + 0.5 && e < hi - 0.5); if (ft < CUR) via.reverse();
        for (const e of via) { const a = sim.along(e - 0.01, -2.3), b = sim.along(e + 0.01, -2.3), pin = sim.along(e); walkTo(a.x + b.x - pin.x, a.z + b.z - pin.z, 0.7); }
        const q = sim.along(ft, -off); window.CUR = ft; return walkTo(q.x, q.z, r); }; });
    await ev(() => walkTo(-148.8, -50, 0.5)); if (HELP) await ev(() => { sim.prof.cash = 300; }); await ev(() => tap('job board')); await shot('board'); if (HELP) { await btn('Gear shop'); await shot('shop'); for (const g of ['wheelbarrow', 'auger bit', 'mixer drum']) await btn(g + ','); await shot('shop-owned'); await btn('Back to the board'); } if (process.env.OWN) { await btn('Build a fence of your own'); await shot('own'); await btn(process.env.OWN === 'L' ? '28 + 16 ft' : '44 ft'); } else await p.locator('#sheet .btns button').nth(PICK).click(); { const q = await ev(() => { window.DX = sim.lot.dx; return [sim.JOB.actualFt, sim.JOB.oldPosts, sim.JOB.gasLinePost, sim.JOB.customer, sim.JOB.address, sim.JOB.saidFt]; }); [LEN, OLD, GAS] = q; NSEC = Math.ceil((LEN - 4) / 8); const INCH = Math.round((LEN - 4) / NSEC * 12); CUT = INCH % 12 ? `${(INCH / 12) | 0} ft ${INCH % 12} in` : `${INCH / 12} ft`; console.log('job', q.join(' | '), 'dx', await ev(() => DX)); } if (!process.env.OWN) { if (HELP) { await btn('Bring a helper'); } await shot('brief'); await btn(trust ? 'Load for' : 'Have someone'); }
    // next door for sand and stone
    await ev(() => { walkTo(-126, -14); tap('Open gate'); run(90); walkTo(-130, -14); walkTo(-130, -6.5); walkTo(-172, -6.5); walkTo(-177.5, -20); walkTo(-180, -48, 0.5); tap("yard guy"); }); await shot('stone-guy', -0.4, 0.25); await btn(trust ? '1 yard' : '2 yards');
    await ev(() => run(600)); await shot('stone-loading', -2.2, 0.25);
    await ev(() => { walkTo(-177.5, -20); walkTo(-172, -6.5); walkTo(-130, -7, 0.5); if (!sim.world.gateTarget) tap('Open gate'); run(90); walkTo(-130, -16); walkTo(-145, -30); walkTo(-145, -38); walkTo(-142.2, -39.5, 0.5); tap('Drive the truck'); backUp(); }); await shot('hitch', 0.4, 0.4);
    await ev(() => { tap('Hook up'); driveTo([[-139, -30, 3], [-128, -21, 3], [-115, -27, 3], [-111.5, -44, 3]]); tap('Get out'); const t = sim.truck.pos; walkTo(t.x - 3.2, t.z - 2); walkTo(t.x - 3.2, t.z - 6); walkTo(-108.5, t.z - 6); });
    for (const z of [-28, -35, -42, -49, -56]) {
      await ev(z => { walkTo(-107.6, z); sim.step(1 / 30); }, z); const l = await label();
      if (/Spoken for/.test(l)) { await ev(() => tap('Spoken for')); await shot('order'); await btn('to the site'); }
      else if (/^.?Load/.test(l)) await ev(() => hold('^Load', () => { const r = document.getElementById('a1').textContent.match(/(\d+) of (\d+)/); return !/Load/.test(document.getElementById('a1').textContent) || (r && +r[1] >= +r[2]); }));
    }
    console.log('on the truck', JSON.stringify(await ev(() => sim.job.bed)), 'ordered', JSON.stringify(await ev(() => sim.job.order && sim.job.order.mats)));
    await ev(() => { toTruck(); driveTo([[-113, -56, 3], [-120, -64, 3], [-129, -58, 3], [-130, -40, 3], [-130, -22, 2.5]]); tap('Open gate'); run(90); }); await shot('yard-out', 0, 0.35);
    await ev(() => driveTo([[-130, -5, 3], [-121, 2.5, 4], [-100, 2.5], [60, 2.5]])); await shot('towing', 1.2, 0.3);
    await ev(() => { driveTo([[140, 2.5, 8], [155, 0, 4], [164, -9, 3.5], [164, -28, 4]]); tap('Get out'); walkTo(169, -14); const sloppy = window.SLOPPY ? 0.5 : 0.04; if (sim.JOB.own) { let P = [180.5, -15], h = 0.12; walkTo(P[0], P[1], 0.3); sim.step(1 / 30); window.STAKE = document.getElementById('a1').textContent; tap('Drive the first stake'); for (const r of sim.JOB.runs) { const L = r * 0.3048, Q = [P[0] + Math.sin(h) * L, P[1] - Math.cos(h) * L]; walkTo((P[0] + Q[0]) / 2, (P[1] + Q[1]) / 2, 0.5); sim.step(1 / 30); window.STAKE += ' / ' + document.getElementById('a1').textContent; walkTo(Q[0], Q[1], 0.25); tap('Drive the (end|corner) stake'); P = Q; h += Math.PI / 2; } } else sim.PIN.pts.forEach((q, k) => { walkTo(q.x - 1.6, q.z, 0.5); sim.pos.set(q.x - sloppy, 0, q.z); sim.step(1 / 30); if (k === 0) { sim.view(1.3, 0.5); sim.step(1 / 60); sim.render(); window.STAKE = document.getElementById('a1').textContent; } tap('Drive the stake'); }); if (sim.job.tear.length) { for (let i = 0; i < 4; i++) { const q = sim.along((i + 0.5) * sim.JOB.actualFt / 4, -1.5, sim.PIN); walkTo(q.x, q.z, 0.5); hold('tear', () => sim.job.tear[i] >= 1); if (i === 1) { sim.view(2.6, 0.3); sim.step(1 / 60); sim.render(); } } } });
    await shot('tear-out', 2.6, 0.3); await ev(() => { if (sim.job.tear.length) { walkTo(175.4, -12); { const q = sim.spots.SCRAP; walkTo(q.x - 0.4, q.z + 1.2, 0.8); }; tap('old fence'); walkTo(175.4, -12); } const a0 = sim.along(0, -1.5); walkTo(a0.x, a0.z, 0.6); tap('tape'); }); await btn(new RegExp(`^${NSEC} sections`));
    if (trust) { await ev(() => sim.orderSheet()); await btn(/to the site|Never mind/); }
    console.log('stake label:', await ev(() => STAKE), '| marks', await ev(() => { const n = sim.job.marks.length; for (let i = 1; i < n - 1; i++) { const q = sim.along(sim.postFt(i) + (window.SLOPPY ? 0.45 : 0.05), -0.8); walkTo(q.x + 0.5, q.z, 0.8); sim.pos.set(q.x, 0, q.z); sim.step(1 / 30); if (i === 2) { sim.view(2.6, 0.45); sim.step(1 / 60); sim.render(); window.MARK = document.getElementById('a1').textContent; } tap('Spray'); } return [window.MARK, sim.job.marks.map(m => m === null ? 'x' : Math.round(m)).join(',')]; }));
    await shot('marked', 2.6, 0.4);
    await ev(() => unloadGear(5, 3)); await shot('mammoth', 2.2, 0.3);
    const zs = await ev(() => sim.fence.at.map(q => [q.x, q.z])), FT = 0.3048;
    for (const [i, ft] of OLD.map((ft, i) => [i, ft])) await ev(([i, ft]) => { const a = sim.along(ft, 3.6 * sd(ft), sim.PIN), b = sim.along(ft, 0, sim.PIN); ride(a.x, a.z, 0.8); ride(b.x, b.z, 1.15, true); hold('pull', () => sim.job.old[i].at === 'machine'); const q = sim.rig.behind(8); ride(q.x, q.z, 1); const t = sim.rig.tail; ride(t.x, t.z, 3, true); tap('Drop it'); }, [i, ft]);
    await shot('plugs', 0.5, 0.5);
    for (let i = 0; i < zs.length; i++) { if (i === GAS) continue; await ev(([i]) => { const f = sim.postFt(i), a = sim.along(f, 3.6 * sd(f)), b = sim.along(f); ride(a.x, a.z, 0.8); ride(b.x, b.z, 0.9, true); hold('auger|Auger|Keep going|Let go', () => sim.job.holes[i].depth >= 50); }, [i]); if (i === 3) await shot('auger', 2.4, 0.4); }
    await ev(([z, g]) => { ride(171, -38, 1); tap('Step off'); walkTo(174.5, -38); if (g < 0) return; goOut(sim.postFt(g), 1.2, 0.5); hold('Hand dig|Digging|Keep digging|Let go', () => sim.job.holes[g].depth >= 50); }, [zs[GAS], GAS]);
    console.log('waited for trucks', await ev(() => { let k = 0; while ((sim.crew.state !== 'site' || sim.job.order) && k++ < 9000) sim.step(1 / 30); return [(k / 30).toFixed(0) + 's', sim.crew.state, JSON.stringify(sim.job.ground)]; }));
    await ev(() => grab());
    for (let round = 0; round < 5 && await ev(() => sim.job.holes.some(h => !h.set)); round++) {
      await ev(() => { if (sim.JOB.own) { const m = sim.crew.mixer; walkTo(m.x + 1.6, m.z - 1.6, 1.4); return; } walkTo(175, -11.5); walkTo(180, -9); walkTo(184.8, -8.2, 0.8); }); if (round === 0) await shot('mixer', 2.6, 0.3);
      if (/Out of sand/.test(await label())) { await ev(() => tap('Out of sand')); await shot('stone-out'); await btn('Send him'); }
      await ev(() => { hold('mix', () => sim.job.wet > 0); if (sim.JOB.own) return; walkTo(180, -9); walkTo(175, -11.5); });
      for (let i = 0; i < zs.length; i++) await ev(([z, i]) => { const h = sim.job.holes[i]; if (h.set || !sim.job.wet) return; goOut(sim.postFt(i), 1.2, 0.5); tap('Set the post'); for (let k = 0; k < 300; k++) { if (Math.abs(parseFloat(document.querySelector('#level .bub').style.left) - 50) < 6) break; sim.step(1 / 30); } tap('Lock'); }, [zs[i], i]);
      if (round === 0) await shot('setting', 1.2, 0.35);
    }
    if (HELP) { await ev(() => { tap('Set the barrow down'); walkTo(172.5, -12); run(260); }); await shot('helper', 2.75, 0.3); console.log('helper cleared the dirt in', await ev(() => { let k = 0; while ((sim.job.holes.some(h => h.dirt > 0) || sim.helper.load > 0) && k++ < 20000) sim.step(1 / 30); grab(); return [(k / 30).toFixed(0) + 's', sim.job.trailerDirt.toFixed(1)]; })); } else
    for (let i = 0; i < zs.length; i++) await ev(([z, i]) => { const h = sim.job.holes[i], j = sim.job, dump = () => { const [x, y] = tailSpot(); goOut(0, 2.5, 1); walkTo(170, -13); walkTo(x, y, 0.8); tap('Dump it'); walkTo(170, -13); };
      while (h.dirt > 0) { goOut(sim.postFt(i), 1.2, 0.5); hold('shovel|full', () => h.dirt === 0 || j.barrow > 3.45); if (j.barrow > 3.45) dump(); } if (i === sim.fence.at.length - 1 && j.barrow) dump(); }, [zs[i], i]);
    await shot('hauled', 0.6, 0.45);
    const toDump = () => ev(() => { toTruck(); driveTo([[164, -68, 5], [168.5, -80, 3], [168, -90, 3], [161, -94.5, 3], [154.5, -89, 3], [155, -79, 3], [160, -68, 4], [160, -22, 6], [160, -9, 3], [150, -2.5, 4], [60, -2.5]]); driveTo([[-140, -2.5], [-163, -2.5, 6], [-173, -6, 3], [-175, -16, 3], [-175, -78, 5], [-178, -90, 3]]); tap('Get out'); walkTo(-185, -97); });
    const toYard = () => ev(() => { toTruck(); driveTo([[-190, -95, 3], [-194, -87, 3], [-188, -79, 3], [-179, -77, 3], [-175, -66, 4], [-175, -14, 5], [-171, -5, 3], [-160, 2.5, 4], [-140, 2.5, 5], [-133, -1, 3]]); tap('Open gate'); run(90); driveTo([[-130, -12, 3], [-130, -32, 3], [-136, -44, 3]]); tap('Get out'); walkTo(-146, -46); walkTo(-148.8, -50, 0.5); tap('Punch out'); });
    // day one wraps: gear on, plugs and dirt out next door, home
    await ev(() => { tap('Set the barrow down'); { const q = sim.fence.sectionMid(2); walkTo(q.x - 1.6, q.z); }; sim.step(1 / 30); }); console.log('day one, at a bay:', await label());
    await ev(() => { walkTo(172, -12); loadGear(); }); await toDump();
    await ev(() => { walkTo(-182, -101, 0.8); }); await shot('crates', 3.14, 0.35);
    await ev(() => { while (sim.job.old.some(o => o.at === 'trailer')) tap('Toss|Swing'); if (sim.job.oldWood === 'trailer') { walkTo(-189, -101, 0.8); tap('old fence'); walkTo(-182, -101, 0.8); } walkTo(-170, -98); walkTo(-167, -84); unloadGear(4, 2); const m = sim.rig.mm.pos; ride(m.x + 6, m.z + 3, 1); tap('Step off'); walkTo(-167, -84); walkTo(-170, -98); toTruck(); tap('Tip'); run(60); }); await shot('tipping', 0.8, 0.3);
    await ev(() => { run(80); tap('Get out'); walkTo(-170, -98); walkTo(-167, -84); loadGear(); walkTo(-167, -84); walkTo(-170, -98); }); await toYard(); await shot('day-one'); console.log((await p.locator('#sheet .paper').innerText()).replace(/\n+/g, ' | ')); await btn('Next morning');
    // day two: build trailer, compressor, measure, cut, nail
    await ev(() => { run(3); walkTo(-146.6, -39.5, 0.5); tap('Drive the truck'); backUp(); }); await shot('build-trailer', 0.4, 0.4);
    await ev(() => { tap('Hook up'); driveTo([[-144, -32, 3], [-138, -25, 3], [-131.5, -20, 2.5]]); tap('Open gate'); run(90); driveTo([[-130, -5, 3], [-121, 2.5, 4], [-100, 2.5], [60, 2.5]]); driveTo([[140, 2.5, 8], [155, 0, 4], [164, -9, 3.5], [164, -28, 4]]); tap('Get out'); const q = sim.rig.beside(0, 2.2); walkTo(q.x, q.z, 0.8); tap('Set up'); run(5); }); await shot('setup', 2.4, 0.35);
    const saw = () => ev(() => { walkTo(170, -14); { const q = sim.fence.sectionMid(0); walkTo(q.x - 1.6, q.z); }; tap('Measure'); walkTo(170, -14); const w = sim.rig.saw.position; walkTo(w.x + 1.3, w.z, 0.9); tap('Cut the rails'); });
    await saw(); await shot('saw'); if (trust) { await p.locator('#sheet .btns button').filter({ hasNotText: new RegExp(`^${CUT}$`) }).first().click(); await saw(); } await btn(new RegExp(`^${CUT}$`));
    if (trust) { await ev(() => sim.orderSheet()); await btn(/to the site|Never mind/); console.log('bad cut, rails reordered, waited', await ev(() => { let k = 0; while (sim.job.order && k++ < 9000) sim.step(1 / 30); return (k / 30).toFixed(0) + 's'; })); }
    await ev(() => { hold('cut the rest', () => sim.job.cut >= sim.job.sections.length); const c = sim.rig.comp.position; walkTo(c.x + 1.1, c.z, 0.9); tap('Grab the nailer'); walkTo(170, -14); for (let i = 0; i < sim.job.sections.length; i++) { goOut(sim.local(sim.fence.sectionMid(i)).ft);; hold('Hold to build', () => sim.job.sections[i] >= 1); if (i === 3) { sim.view(0.9, 0.35); sim.step(1 / 60); sim.render(); } } });
    await shot('nailing', 0.9, 0.35); await ev(() => { goOut(2, 1.5); tap('Hang'); }); await btn('3/4 in');
    await ev(() => { walkTo(175.4, -12); walkTo(179, -12.5); { const q = sim.spots.SCRAP; walkTo(q.x - 0.4, q.z + 1.2, 0.8); }; tap('scraps'); { const q = sim.spots.CUSTOMER; walkTo(q.x - 0.8, q.z - 1, 0.8); } }); await shot('finished-fence', 2.85, 0.15); await ev(() => tap('Walk it|look it over')); await btn('On it');
    await ev(() => { walkTo(178.5, -11.5); walkTo(170, -14); const c = sim.rig.comp.position; walkTo(c.x + 1.1, c.z, 0.9); tap('Hang up'); tap('Pack up'); }); await toDump();
    await ev(() => { walkTo(-189, -101, 0.8); tap('scraps'); }); await toYard(); await shot('report'); console.log(await p.locator('#sheet .paper').innerText());
  } catch (e) { console.log('FAILED', e.message.split('\n')[0]); console.log('goal:', await p.evaluate(() => document.getElementById('goalText').textContent + ' | stage ' + document.getElementById('goalStage').textContent)); await shot('fail'); process.exitCode = 1; }
  console.log('page errors:', errs); await b.close();
})();
