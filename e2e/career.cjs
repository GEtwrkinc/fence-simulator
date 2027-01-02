// Plays a grind company job after job through the real game and prints the money. Usage: node e2e/career.cjs <url> [jobs] [profile file]
// Between jobs it buys the build trailer, then the Mammoth, once it can still cover the next job.
const { execFileSync } = require('child_process'), fs = require('fs');
const [url, jobs = 5, file = '/tmp/career.json'] = process.argv.slice(2);
if (fs.existsSync(file)) fs.unlinkSync(file);
const BUY = [['build', 3500], ['mammoth', 9000], ['yacht', 6000], ['19', 10000]], KEEP = 1200;
for (let n = 1; n <= +jobs; n++) {
  let out = ''; try { out = execFileSync('node', [__dirname + '/play.cjs', url, file + '-shots', 'ask', 'fail'], { env: { ...process.env, PROF: file }, encoding: 'utf8' }); } catch (e) { console.log(e.stdout); process.exit(1); }
  const g = re => (out.match(re) || [])[1], p = JSON.parse(fs.readFileSync(file)), owed = p.invoices.reduce((t, i) => t + i.amt, 0);
  console.log([`job ${n}`, g(/^job (.*)$/m), `score ${g(/(\d+) \/ 100/)}`, `hours ${g(/Hours\t(.*)/)}`, `quoted ${g(/Quoted\t(.*)/)}`, `kept ${g(/You keep.*\t(.*)/)}`, `${g(/minutes of play (.*)/)} min`, `day ${p.day}`, `bank ${p.cash}`, `owed ${owed}`, `name ${p.rep}`, out.includes('page errors: []') ? '' : 'PAGE ERRORS'].join(' | '));
  for (const [id, price] of BUY) { if (p.assets.includes(id)) continue; if (p.cash >= price + KEEP) { p.cash -= price; p.assets.push(id); console.log(`  bought ${id}`); continue; } break; }
  fs.writeFileSync(file, JSON.stringify(p));
}
