// Plays a grind company job after job through the real game and prints the money. Usage: node e2e/career.cjs <url> [jobs] [profile file]
// Between jobs it buys the build trailer, then the Mammoth, once it can still cover the next job.
const { execFileSync } = require('child_process'), fs = require('fs');
const [url, jobs = 5, file = '/tmp/career.json'] = process.argv.slice(2);
if (fs.existsSync(file) && !process.env.RESUME) fs.unlinkSync(file); // RESUME=1: carry on with the company in the file
const BUY = [['build', 2600], ['mammoth', 6200], ['yacht', 6000], ['19', 10000]], KEEP = 800;
for (let n = 1; n <= +jobs; n++) {
  let out = ''; try { out = execFileSync('node', [__dirname + '/play.cjs', url, file + '-shots', 'ask', 'fail'], { env: { ...process.env, PROF: file }, encoding: 'utf8' }); } catch (e) { console.log(e.stdout); process.exit(1); }
  const g = re => (out.match(re) || [])[1], p = JSON.parse(fs.readFileSync(file)), owed = p.invoices.reduce((t, i) => t + i.amt, 0);
<<<<<<< HEAD
  console.log([`job ${n}`, g(/^job (.*)$/m), `score ${g(/(\d+) \/ 100/)}`, `hours ${g(/Hours\t(.*)/)}`, `quoted ${g(/Quoted\t(.*)/)}`, `kept ${g(/You keep.*\t(.*)/)}`, `${g(/minutes of play (.*)/)} min`, `day ${p.day}`, `bank ${p.cash}`, `owed ${owed}`, `name ${p.rep}`, ...(p.acct ? [`builder ${JSON.stringify(p.acct)}`] : []), out.includes('page errors: []') ? '' : 'PAGE ERRORS'].join(' | '));
  if (process.env.LATE) console.log(out.split('\n').filter(l => /^  /.test(l) || /^FAILED|^goal|^acts/.test(l)).join('\n'));
=======
  console.log([`job ${n}`, g(/^job (.*)$/m), `score ${g(/(\d+) \/ 100/)}`, `hours ${g(/Hours\t(.*)/)}`, `quoted ${g(/Quoted\t(.*)/)}`, `kept ${g(/You keep.*\t(.*)/)}`, `${g(/minutes of play (.*)/)} min`, `day ${p.day}`, `bank ${p.cash}`, `owed ${owed}`, `name ${p.rep}`, ...(p.acct ? [`builder ${JSON.stringify(p.acct)}`] : []), out.includes('a pool fence') ? 'pool' : '', out.includes('page errors: []') ? '' : 'PAGE ERRORS'].join(' | '));
>>>>>>> origin/main
  for (const [id, price] of BUY) { if (p.assets.includes(id)) continue; if (p.cash >= price + KEEP) { p.cash -= price; p.assets.push(id); console.log(`  bought ${id}`); continue; } break; }
  if (p.assets.length === 4 && !p.shop && p.cash >= 26500) { p.cash -= 25000; p.shop = true; console.log('  bought the shop'); }
  // A careful owner borrows before the lumber order, not after, and pays it down when the money lands.
  while (p.cash < 2000 && p.debt + 1000 <= Math.min(15000, 3000 + 500 * p.jobs)) { p.cash += 1000; p.debt += 1000; } while (p.debt > 0 && p.cash > 4500) { const k = Math.min(1000, p.debt); p.cash -= k; p.debt -= k; }
  fs.writeFileSync(file, JSON.stringify(p));
}
