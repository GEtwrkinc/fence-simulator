// Presses buttons at random on every sheet of a late-game company, with no fence built by hand, and checks the books after each press. Usage: node e2e/monkey.cjs <url> [presses] [seed]
const { chromium } = require('playwright'), [url, presses = 1500, seed0 = 1] = process.argv.slice(2); let a = +seed0 * 7919;
const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 401, height: 740 } }), errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(url + '?debug'); await p.waitForFunction(() => window.sim); await p.evaluate(() => sim.stop()); await p.click('#goTest');
  await p.evaluate(s => { const h = (id, name, role, skill) => ({ id, name, role, skill, sure: 0.85, rate: 18, want: 18, jobs: 6, missed: 0, sore: 0 }); Object.assign(sim.prof, sim.B.fresh('grind'), { cash: 20000, rep: 88, day: 40 + s * 10, jobs: 40, shop: true, ups: ['loaded', 'tools', 'people'], assets: ['build', 'mammoth', 'yacht', '19'], acct: { proven: 3, step: 1, done: 0, strikes: 0, won: 1 }, staff: [h('z1', 'Zed', 'labourer', 3), h('z2', 'Zoe', 'carpenter', 4), h('z3', 'Zak', 'labourer', 3), h('z4', 'Zia', 'carpenter', 3)] }); sim.B.GOALS.forEach(g => { if (g.id !== 'pool') sim.prof.goals[g.id] = 30; }); sim.newDay(); sim.boardSheet(); }, +seed0);
  const seen = {}, last = []; let trail = [], bad = [];
  for (let n = 0; n < +presses && !bad.length && !errs.length; n++) {
    const pick = await p.evaluate(x => {
      if (document.getElementById('sheet').hidden || sim.job.phase === 'active') { if (sim.job.phase === 'active' || sim.fix) sim.newDay(); sim.boardSheet(); }
      const l = [...document.querySelectorAll('#sheet .btns button')], w = l.map(e => /testing|Start the grind/.test(e.textContent) ? 0 : /^Sell|^Let .* go|^Walk|^Start over|^Close/.test(e.textContent) ? 0.15 : /^Send |^Take|^Fair|^Answer|day off|Call it a day/.test(e.textContent) ? 3 : 1), t = w.reduce((m, k) => m + k, 0); let q = x * t, i = 0; while ((q -= w[i]) > 0 && i < l.length - 1) i++; const s = l[i].textContent; l[i].click(); return s; }, r());
    trail.push(pick); if (trail.length > 12) trail.shift(); const k = pick.replace(/[\d,$.]+/g, '#').split(' ').slice(0, 3).join(' '); seen[k] = (seen[k] || 0) + 1;
    if (n % 25 === 24) { const was = await p.evaluate(() => { sim.save?.(); return JSON.stringify(sim.prof); }); void was; }
    bad = await p.evaluate(() => { const q = sim.prof, L = [], out = q.signed.flatMap(x => x.away ? x.away.crew : []), text = document.getElementById('sheet').innerText + document.getElementById('toast').textContent;
      if (![q.cash, q.debt, q.rep, sim.B.overhead(q)].every(Number.isFinite)) L.push('money is not a number'); if (/NaN|undefined|null|\[object|Infinity/.test(text)) L.push('bad words: ' + text.match(/.{0,60}(NaN|undefined|null|\[object|Infinity).{0,40}/s)[0]);
      if (new Set(q.signed.map(x => x.spec.lot)).size !== q.signed.length) L.push('two jobs on one street'); if (new Set(q.signed.map(x => x.id)).size !== q.signed.length) L.push('the same job twice'); if (new Set(out).size !== out.length) L.push('somebody is in two places');
      for (const role of ['labourer', 'carpenter']) { const m = q.staff.filter(h => h.role === role).length; if (m > (sim.B.up(q, 'people') ? 2 : 1)) L.push(m + ' of ' + role); } if (q.ups?.length && !q.shop) L.push('upgrades without a shop'); if (new Set(q.staff.map(h => h.id)).size !== q.staff.length) L.push('hired twice'); if ((q.acct?.strikes ?? 0) > 1) L.push('strikes'); return L; });
  }
  const end = await p.evaluate(() => { const q = sim.prof; return { day: q.day, jobs: q.jobs, cash: q.cash, rep: q.rep, staff: q.staff.length, acct: q.acct, past: q.past, terms: q.terms }; });
  console.log(JSON.stringify(end)); if (process.env.SEEN) console.log(Object.entries(seen).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${v}`).join(' | ')); if (bad.length || errs.length) { console.log('BROKE', bad, 'after', trail); process.exitCode = 1; } console.log('page errors:', errs); await b.close(); void last;
})();
