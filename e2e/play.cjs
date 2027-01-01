// Plays a full job through the real controls. Usage: node e2e/play.cjs <url> [outDir] [trust]
const { chromium } = require('playwright');
const [url, out = '/tmp/shots', mode = 'ask'] = process.argv.slice(2);
require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1100, height: 640 } }); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto(url + '?debug'); await p.waitForFunction(() => window.sim); await p.evaluate(() => sim.stop());
  let n = 0; const shot = async (name, yaw, pitch) => { if (mode === 'trust' && !/short|report|fail|order|delivery|unloaded/.test(name)) return; await p.evaluate(([y, q]) => { if (y !== undefined) sim.view(y, q); for (let i = 0; i < 3; i++) sim.step(0.0001); sim.render(); }, [yaw, pitch]); await p.screenshot({ path: `${out}/${String(++n).padStart(2, '0')}-${name}.png` }); };
  await shot('start'); await p.click('#go');
  await p.evaluate(() => {
    const I = sim.input, D = 1 / 30; const ang = a => Math.atan2(Math.sin(a), Math.cos(a));
    window.walkTo = (x, z, r = 0.6) => { for (let i = 0; i < 3000; i++) { const d = Math.hypot(x - sim.pos.x, z - sim.pos.z); if (d < r) { I.keys.clear(); sim.step(D); return true; } sim.view(Math.atan2(x - sim.pos.x, z - sim.pos.z), 0.28); I.keys.add('KeyW'); sim.step(D); } I.keys.clear(); throw Error(`walk stuck at ${sim.pos.x.toFixed(1)},${sim.pos.z.toFixed(1)} going ${x},${z}`); };
    window.driveTo = (pts, max = 14) => { for (const [x, z, lim] of pts) { let ok = false; for (let i = 0; i < 6000; i++) { const t = sim.truck, d = Math.hypot(x - t.pos.x, z - t.pos.z); if (d < 3) { ok = true; break; } const e = ang(Math.atan2(x - t.pos.x, z - t.pos.z) - t.yaw); ['KeyA', 'KeyD', 'KeyW', 'KeyS'].forEach(k => I.keys.delete(k)); if (e > 0.05) I.keys.add('KeyA'); if (e < -0.05) I.keys.add('KeyD'); const v = lim || max; if (t.v < v) I.keys.add('KeyW'); else if (t.v > v + 1) I.keys.add('KeyS'); sim.step(D); } if (!ok) throw Error(`drive stuck at ${sim.truck.pos.x.toFixed(1)},${sim.truck.pos.z.toFixed(1)} going ${x},${z}`); } stopTruck(); };
    window.stopTruck = () => { I.keys.clear(); for (let i = 0; i < 400 && Math.abs(sim.truck.v) > 0.3; i++) { I.keys.add(sim.truck.v > 0 ? 'KeyS' : 'KeyW'); sim.step(D); } I.keys.clear(); for (let i = 0; i < 20; i++) sim.step(D); };
    window.act = (re, which) => { const a = sim.actions(), i = a.findIndex(x => x && new RegExp(re).test(x.label)); if (i < 0) throw Error(`no action ${re} at ${sim.pos.x.toFixed(1)},${sim.pos.z.toFixed(1)}; have ${a.map(x => x && x.label)}`); return i ? 'a2' : 'a1'; };
    window.tap = re => { const k = act(re); I.press(k); I.held[k] = false; sim.step(D); };
    window.hold = (re, until) => { for (let i = 0; i < 2000; i++) { if (until()) { I.held.a1 = I.held.a2 = false; sim.step(D); return; } const k = act(re); I.held[k] = true; sim.step(D); } throw Error('hold never finished ' + re); };
  });
  const btn = t => p.locator('#sheet .btns button', { hasText: t }).first().click();
  const label = () => p.evaluate(() => document.getElementById('a1').textContent);
  // Loads every pile. When the yard runs out of concrete it orders the rest to the site (ask) or the yard (trust).
  const loadUp = async () => {
    await p.evaluate(() => { walkTo(sim.truck.pos.x - 3, sim.truck.pos.z + 5.5); walkTo(-108.5, sim.truck.pos.z + 6); });
    const full = () => p.evaluate(() => hold('^Load|Yard is out', () => { const t = document.getElementById('a1').textContent, r = t.match(/(\d+) of (\d+)/); return /Yard is out/.test(t) || (r && +r[1] >= +r[2]); }));
    for (const z of [-28, -35, -42, -49, -56]) {
      await p.evaluate(z => { walkTo(-107.6, z); sim.step(1 / 30); }, z); await full();
      if (/Yard is out/.test(await label())) {
        await p.evaluate(() => tap('Yard is out')); await shot('order'); await btn(mode === 'trust' ? 'to the yard' : 'to the site');
        if (mode === 'trust') { const s = await p.evaluate(() => { let n = 0, max = 0; while (sim.job.order && n++ < 6000) { sim.step(1 / 30); max = Math.max(max, sim.world.gateOpen); } return [n / 30, max, sim.van.pos.x, sim.van.pos.z]; }); console.log('yard delivery: seconds, gate, x, z', s.map(x => +x.toFixed(1))); await shot('yard-delivery', -0.9, 0.3); await full(); }
      }
    }
  };
  try {
    await p.evaluate(() => { walkTo(-148.8, -50, 0.5); }); await shot('board', -1.2, 0.2); await p.evaluate(() => tap('job board')); await shot('brief');
    await btn(mode === 'trust' ? 'Load for' : 'Have someone');
    await p.evaluate(() => { walkTo(-145, -38); walkTo(-142.2, -39.5, 0.5); tap('Drive the truck'); driveTo([[-138, -28, 3], [-126, -22, 3], [-114, -30, 3], [-111.5, -42, 3]]); }); await shot('yard-drive', -0.5, 0.35);
    await p.evaluate(() => tap('Get out')); await loadUp(); await shot('loaded', 2.4, 0.3);
    await p.evaluate(() => { const d = sim.truck.pos; for (const [x, z] of [[d.x + 1.9, d.z], [d.x - 1.9, d.z]]) { try { walkTo(x, z, 0.7); break; } catch (e) {} } tap('Drive'); });
    await p.evaluate(() => { driveTo([[-113, -54, 3], [-120, -62, 3], [-130, -54, 3], [-130, -21, 2.5]]); tap('Open gate'); for (let i = 0; i < 90; i++) sim.step(1 / 30); }); await shot('gate');
    await p.evaluate(() => { driveTo([[-130, -5, 3], [-121, 2.5, 4], [-100, 2.5], [60, 2.5]], 14); }); await shot('street', 1.57, 0.2);
    await p.evaluate(() => { driveTo([[140, 2.5, 8], [155, 0, 4], [164, -9, 3.5], [165, -25, 4]]); tap('Get out'); walkTo(162.5, -17); walkTo(170, -14); walkTo(174.5, -14); }); await shot('site', 2.3, 0.2);
    await p.evaluate(() => { const t = sim.truck, f = t.fwd; walkTo(168.5, -14.5); walkTo(t.pos.x - f.x * 4.6, t.pos.z - f.z * 4.6, 0.4); hold('Hold to unload', () => Object.values(sim.job.bed).every(n => n === 0)); let n = 0; while (sim.job.order && n++ < 6000) sim.step(1 / 30); for (let i = 0; i < 20; i++) sim.step(1 / 30); walkTo(168, -16); walkTo(175, -14.5); }); await shot('unloaded', 2.5, 0.25);
    await p.evaluate(() => tap('tape')); await shot('tape'); await btn('8 sections');
    const zs = await p.evaluate(() => sim.fence.z);
    const posts = async from => { for (let i = from; i < zs.length; i++) { const r = await p.evaluate(([z, i]) => { walkTo(175.8, z, 0.5); const h = sim.job.holes[i]; if (!h.depth || h.depth < 48) hold(i === 5 ? 'Hand dig|Digging|Let go' : 'Hold to dig|Digging|Let go', () => h.depth >= 50); if (sim.job.bed.posts + sim.job.ground.posts < 1 || sim.job.bed.bags + sim.job.ground.bags < 2) return 'short'; tap('Set the post'); for (let k = 0; k < 300; k++) { const c = parseFloat(document.querySelector('#level .bub').style.left); if (Math.abs(c - 50) < 6) break; sim.step(1 / 30); } tap('Lock'); return 'ok'; }, [zs[i], i]); if (i === 4) await shot('digging', 1.2, 0.35); if (r === 'short') return i; } return -1; };
    let left = await posts(0); console.log('after posts', left);
    if (left >= 0) { // came up short: order it to the site and wait
      await p.evaluate(() => tap('Set the post')); await shot('short'); await btn('to the site');
      console.log('site delivery seconds', await p.evaluate(() => { let n = 0; while (sim.job.order && n++ < 6000) sim.step(1 / 30); return n / 30; })); left = await posts(left);
    }
    for (let i = 0; i < 8; i++) { await p.evaluate(i => { walkTo(175.4, sim.fence.sectionMid(i)); hold('Hold to build', () => sim.job.sections[i] >= 1); }, i); if (i === 4) await shot('building', 0.9, 0.25); }
    await p.evaluate(() => { walkTo(175.4, -14.6); tap('Hang'); }); await shot('gate-sheet'); await btn('3/4 in');
    await p.evaluate(() => { walkTo(175.4, -12); walkTo(179, -12.5); walkTo(179.6, -23.4, 0.8); tap('Clean'); walkTo(180, -13, 0.8); }); await shot('done', 2.6, 0.2);
    await p.evaluate(() => { walkTo(173, -6, 0.8); }); await shot('finished-fence', 2.85, 0.15); await p.evaluate(() => { walkTo(180, -12.8, 0.8); tap('Walk it'); }); await shot('report');
    console.log(await p.locator('#sheet .paper').innerText());
    await p.evaluate(() => [...document.querySelectorAll('.btns button')][0].click()); await p.evaluate(() => { for (let i = 0; i < 9000; i++) sim.step(1 / 30); }); console.log('van gone', await p.evaluate(() => !sim.van.busy)); await p.reload(); await p.waitForFunction(() => window.sim); console.log('after reload', JSON.stringify(await p.evaluate(() => [sim.prof, sim.job.phase])));
  } catch (e) { console.log('FAILED', e.message.split('\n')[0]); await shot('fail'); process.exitCode = 1; }
  console.log('page errors:', errs); await b.close();
})();
