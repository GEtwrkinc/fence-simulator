import * as THREE from 'three';
import './style.css';
import { DELIVERY, DIG, DRIVE, FT, HOURS, JOB, MATS, MAT_KEYS, Mat, P4P, PER } from './config';
import { Delivery } from './delivery';
import { FenceView } from './fence';
import * as J from './job';
import { makePerson, swing } from './models';
import { fillLoad, Truck } from './truck';
import { $, Input, sheet, sheetOpen, Sound, toast } from './ui';
import { alongZ, BOARD, BUTTON, CUSTOMER, DROP, GATE, inYard, LINE, PILES, SCRAP, SITE, World, YARD } from './world';

interface Profile { cash: number; xp: number; jobs: number; clean: number; best: number }
interface Act { label: string; tap?: () => void; hold?: (dt: number) => void; gauge?: number }
const KEY = 'fence-sim-v1', DEBUG = new URLSearchParams(location.search).has('debug');

const renderer = new THREE.WebGLRenderer({ canvas: $<HTMLCanvasElement>('view'), antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.55; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const camera = new THREE.PerspectiveCamera(62, 1, 0.2, 5000);
const world = new World(), truck = new Truck(), fence = new FenceView(), van = new Delivery(), me = makePerson('#e8571c', '#f2c521'), input = new Input(), sound = new Sound();
world.scene.add(van.root, truck.m.root, fence.root, me.root);
const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 14, 24, 1, true), new THREE.MeshBasicMaterial({ color: '#ffa45c', transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false })); beacon.position.y = 7; world.scene.add(beacon);

const pos = new THREE.Vector3(-146, 0, -44); let yaw = Math.PI, driving = false, started = false, phase = 0, work = 0;
let camYaw = -2.4, camPitch = 0.28, camDist = 5;
let job = J.newJob(), prof: Profile = { cash: 0, xp: 0, jobs: 0, clean: 0, best: 0 };
let level: { i: number; t: number } | null = null, yellCool = 0, gateIdle = 0, arrived = false, loadTick = 0, digSound = 0;

// ---------- save ----------
function save() { try { localStorage.setItem(KEY, JSON.stringify({ job, prof, truck: [truck.pos.x, truck.pos.z, truck.yaw], pos: [pos.x, pos.z], driving })); } catch { /* private mode: play without saving */ } }
function restore() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (!s) return;
    job = { ...J.newJob(), ...s.job }; prof = { ...prof, ...s.prof }; truck.pos.set(s.truck[0], 0, s.truck[1]); truck.yaw = s.truck[2]; pos.set(s.pos[0], 0, s.pos[1]); driving = !!s.driving;
    if (job.order) job.order.wait = Math.min(job.order.wait, 5);
    if (job.phase === 'done') newDay();
  } catch { localStorage.removeItem(KEY); }
}
function newDay() { job = J.newJob(); truck.pos.set(-140, 0, -40); truck.yaw = 0; truck.v = 0; pos.set(-146, 0, -44); yaw = Math.PI; camYaw = -2.4; driving = false; arrived = false; level = null; world.gateOpen = world.gateTarget = 0; world.scrap.visible = false; fence.reset(); van.reset(); save(); }

// ---------- sheets ----------
const money = (n: number) => '$' + Math.round(n).toLocaleString('en-CA');
function briefSheet() {
  sheet(`${JOB.customer}, ${JOB.address.toLowerCase()}`, `<table><tr><td>Fence</td><td>${JOB.fence}</td></tr><tr><td>Length, customer measured</td><td>${JOB.saidFt} ft</td></tr><tr><td>Gate</td><td>One, ${JOB.gateFt} ft</td></tr><tr><td>Locates</td><td>Cleared. Gas line painted yellow</td></tr><tr><td>Budget</td><td>${JOB.budgetHours} crew hours</td></tr></table><p>The customer paced it off. Nobody from the crew has taped it yet.</p>`, [
    [`Load for ${JOB.saidFt} ft and go`, () => start(false)], [`Have someone tape it first (${HOURS.remeasure * 60} min)`, () => start(true)]], true);
}
function start(re: boolean) { J.accept(job, re); sound.tone([392, 523]); toast(re ? `Good thing you asked. It tapes out at ${JOB.actualFt} ft, not ${JOB.saidFt}.` : 'Job is yours. Pull the truck up beside the material.', re ? 'good' : '', 5000); save(); }
function clipboard() {
  if (job.phase === 'offer') return sheet('Clipboard', '<p>No job yet. The job board is on the side of the sea can.</p>', [['Close']]);
  const need = J.remaining(job);
  sheet('Clipboard', `<p>${JOB.fence}. ${job.planFt} ft with a ${JOB.gateFt} ft gate.</p><table><tr><th>Material</th><th>Need</th><th>Truck</th><th>On site</th></tr>${MAT_KEYS.map(m => `<tr><td>${MATS[m].name}</td><td>${need[m]}</td><td class="${J.have(job, m) < need[m] ? 'bad' : ''}">${job.bed[m]}</td><td>${job.ground[m]}</td></tr>`).join('')}</table>${job.order ? `<p><b>Delivery is on its way to the ${job.order.to}.</b></p>` : ''}<table><tr><td>Hours used</td><td>${job.hours.toFixed(1)} of ${JOB.budgetHours}</td></tr></table><ul><li>Equal sections, 8 ft or under</li><li>Holes 48 in, below frost</li><li>Hand dig beside painted lines</li><li>3/4 in gap at the gate</li></ul><p>${prof.jobs} jobs done, ${prof.clean} clean. ${prof.xp} XP. ${money(prof.cash)} in P4P.</p>`, [['Back to work'], ...(job.order ? [] : [['Order a delivery', () => orderSheet()] as [string, () => void]]), ['Restart this job', () => sheet('Restart this job?', '<p>You lose the work done on it so far.</p>', [['Keep going'], ['Restart', newDay]])]]);
}
const shortName = (m: Mat) => MATS[m].name.split(',')[0].toLowerCase();
function orderSheet(q?: J.Bed) {
  if (job.order) return toast('One is already on the way.');
  if (!q) { q = J.emptyBed(); const here = inYard(pos.x, pos.z); for (const s of J.shortList(job)) q[s.mat] = here ? Math.max(0, s.n - (job.stock[s.mat] ?? Infinity)) : s.n; } // in the yard, skip what the piles can cover
  const b = q, mats = J.orderCost(b), put = (to: 'site' | 'yard') => () => { if (!J.order(job, to, b)) return toast('Nothing on the order yet.'); sound.tone([440, 554, 440], 0.1); toast(`Ordered. The truck is heading to the ${to}. Keep working.`, 'good', 4500); save(); };
  sheet('Call the lumber yard', `<p>${inYard(pos.x, pos.z) ? 'Starts with what the yard cannot cover.' : 'Starts with what you are short.'} Change it if you need to.</p><table>${MAT_KEYS.map(m => `<tr><td>${MATS[m].name}</td><td><span class="step"><button data-m="${m}" data-d="-1" aria-label="Less">-</button><b>${b[m]}</b><button data-m="${m}" data-d="1" aria-label="More">+</button></span></td></tr>`).join('')}<tr><td>Material</td><td>${money(mats)}</td></tr><tr><td>Delivery</td><td>${money(DELIVERY.fee)}</td></tr></table>`, mats ? [['Deliver to the site', put('site')], ['Deliver to the yard', put('yard')], ['Never mind']] : [['Never mind']], true);
  document.querySelectorAll<HTMLElement>('#sheet .step button').forEach(e => (e.onclick = () => { const m = e.dataset.m as Mat; b[m] = Math.max(0, b[m] + Number(e.dataset.d) * MATS[m].step); const p = document.querySelector('.paper')!, y = p.scrollTop; orderSheet(b); p.scrollTop = y; }));
}
function layoutSheet() {
  const run = JOB.actualFt - JOB.gateFt, opt = (n: number) => { const t = run / n, ft = Math.floor(t + 1e-6), i = Math.round((t - ft) * 12); return `${n} sections at ${ft} ft${i ? ` ${i} in` : ''}`; };
  const pick = (n: number) => () => {
    if (!J.layout(job, n)) { toast(n < 8 ? 'Too wide. Nothing over 8 ft. Pull it again.' : 'That works, but it burns extra posts. Pull it again.', 'bad', 4500); sound.tone([180, 140]); return save(); }
    fence.sync(job); sound.tone([523, 659]); const s = J.shortList(job);
    s.length ? toast(`You're short: ${s.map(x => `${x.n} ${MATS[x.mat].name.split(',')[0].toLowerCase()}`).join(', ')}. Order it on the clipboard, or go back for it.`, 'bad', 8000) : toast('Laid out. Dig on the stakes.', 'good'); save();
  };
  sheet(`The tape says ${JOB.actualFt} ft`, `${job.planFt !== JOB.actualFt ? `<p class="bad">The customer said ${JOB.saidFt} ft.</p>` : ''}<p>Take out the ${JOB.gateFt} ft gate and you have ${run} ft of fence. How do you split it?</p>`, [[opt(7), pick(7)], [opt(8), pick(8)], [opt(9), pick(9)]], true);
}
function gateSheet() {
  const hang = (g: number) => () => { J.hangGate(job, g); fence.sync(job); sound.tone([330, 440]); toast(g === 0.75 ? 'Gate swings free and latches.' : g < 0.75 ? 'Hung. Feels tight on the latch side.' : 'Hung. That latch is barely catching.', g === 0.75 ? 'good' : ''); world.scrap.visible = true; save(); };
  sheet('Hang the gate', '<p>How much clearance on each side?</p>', [['1/4 in, nice and tight', hang(0.25)], ['3/4 in', hang(0.75)], ['1 1/2 in, lots of room', hang(1.5)]], true);
}
function report() {
  const r = J.inspect(job); job.phase = 'done'; prof.jobs++; prof.xp += r.xp; prof.cash += r.pool; prof.best = Math.max(prof.best, r.score); if (!r.callback && !r.notes.some(n => !n.good)) prof.clean++;
  save(); sound.tone(r.callback ? [220, 175, 147] : [523, 659, 784, 1047]);
  const why = r.callback ? 'A callback wipes the pool.' : job.gasHit ? 'The gas hit wipes the pool.' : r.saved > 0 ? `${r.saved.toFixed(1)} hours saved x $${P4P.ratePerHour} x ${P4P.crewShare * 100}%` : 'Over budget, so there is no pool.';
  sheet(r.callback ? 'They called back' : r.score >= 90 ? 'That is a good fence' : 'Job done', `<p class="big">${r.score}<small style="font-size:18px"> / 100</small></p><table><tr><td>Hours</td><td>${job.hours.toFixed(1)} of ${JOB.budgetHours}</td></tr><tr><td>P4P pool</td><td>${money(r.pool)}</td></tr><tr><td>XP</td><td>+${r.xp}</td></tr></table><p>${why}</p><ul>${r.notes.sort((a, b) => +a.good - +b.good).map(n => `<li class="${n.good ? '' : 'no'}">${n.text}</li>`).join('')}</ul>`, [['Next morning', newDay]]);
}

// ---------- what can I do here ----------
const near = (x: number, z: number, r: number) => Math.hypot(pos.x - x, pos.z - z) < r;
const truckAt = (p: THREE.Vector3, r: number) => truck.pos.distanceTo(p) < r;
const gateBtn = (): Act => ({ label: world.gateTarget ? 'Close gate' : 'Open gate', tap: () => { world.gateTarget = world.gateTarget ? 0 : 1; gateIdle = 0; sound.tone([240, 200], 0.15, 'square'); } });

/** Gap between the player and the side of the truck. */
function truckReach() { const x = pos.x - truck.pos.x, z = pos.z - truck.pos.z, s = Math.sin(truck.yaw), c = Math.cos(truck.yaw); return Math.hypot(Math.max(0, Math.abs(x * s + z * c) - 3.1), Math.max(0, Math.abs(x * c - z * s) - 1)); }
function actions(): [Act?, Act?] {
  if (driving) { const out: Act | undefined = Math.abs(truck.v) < 1 ? { label: 'Get out', tap: exit } : undefined; const d = Math.hypot(truck.pos.x - GATE.x, truck.pos.z - GATE.z); return d < 18 && !world.gateTarget ? [gateBtn(), out] : [out]; }
  if (level) { const L = level; return [{ label: 'Lock it in', tap: () => lockPost(L.i) }]; }
  if (near(BOARD.x, BOARD.z, 2.6) && job.phase === 'offer') return [{ label: 'Read the job board', tap: briefSheet }];
  if (near(BUTTON.x, BUTTON.z, 2.2)) return [gateBtn()];
  const enter: Act | undefined = truckReach() < 2 ? { label: 'Drive the truck', tap: enterTruck } : undefined;
  if (job.phase !== 'active') return [enter];
  // tailgate: everything comes off here
  const back = truck.fwd.multiplyScalar(-3.9).add(truck.pos), atTail = near(back.x, back.z, 1.5), full = MAT_KEYS.some(m => job.bed[m] > 0);
  if (atTail && full && truckAt(SITE, 34)) return [enter, { label: 'Hold to unload', hold: dt => moveHold(() => J.unload(job, 'site'), dt) }];
  if (atTail && full && inYard(truck.pos.x, truck.pos.z)) return [enter, { label: 'Hold to unload', hold: dt => moveHold(() => J.unload(job, 'yard'), dt) }];
  if (near(DROP.x, DROP.z, 3) && MAT_KEYS.some(m => job.ground[m] > 0) && truckAt(SITE, 34)) return [enter, { label: 'Load it back on the truck', hold: dt => moveHold(() => J.pickUp(job), dt) }];
  for (const m of MAT_KEYS) if (near(PILES[m].x, PILES[m].z, 3.1)) {
    const need = J.remaining(job)[m], tag = `${MATS[m].name.split(',')[0]} ${job.bed[m]} of ${need}`;
    if (!truckAt(PILES[m], 21)) return [{ label: 'Bring the truck closer', tap: () => toast('Too far to carry. Pull the truck up beside the piles.') }];
    if (job.stock[m] === 0) return [{ label: job.order ? 'Yard is out, more is coming' : 'Yard is out, order more', tap: () => orderSheet() }, job.bed[m] ? { label: 'Put some back', hold: dt => loadHold(m, -1, dt) } : undefined];
    return [{ label: `Load ${tag}`, hold: dt => loadHold(m, 1, dt) }, job.bed[m] ? { label: 'Put some back', hold: dt => loadHold(m, -1, dt) } : undefined];
  }
  if (!job.laidOut) return near(LINE.x, alongZ(0), 3.2) ? [{ label: 'Pull the tape', tap: layoutSheet }] : [enter];
  const site = truckAt(SITE, 34), noTruck: Act = { label: 'Truck is too far away', tap: () => toast('Tools and material are on the truck. Bring it to the site.') };
  // nearest post that still needs work
  const open = job.holes.map((h, i) => ({ h, i, d: Math.hypot(pos.x - LINE.x, pos.z - fence.z[i]) })).filter(o => !o.h.set && o.d < 1.9).sort((a, b) => a.d - b.d)[0];
  if (open) {
    if (!site) return [noTruck];
    const { h, i } = open, gas = i === JOB.gasLinePost;
    const digA = (aug: boolean, label: string): Act => ({ label, gauge: h.depth, hold: dt => digHold(i, dt, aug) });
    const set: Act = { label: 'Set the post', tap: () => J.have(job, 'posts') < 1 || J.have(job, 'bags') < PER.bagsPerPost ? outOf() : (level = { i, t: 0 }) };
    if (digI === i && h.depth < DIG.max) { const k = digA(digAug, h.depth < DIG.frost ? 'Digging, stop in the green' : 'Let go'); return input.held.a2 ? [undefined, k] : [k]; }
    if (h.depth >= DIG.frost) return [set];
    if (h.depth >= DIG.minSet) return [digA(!gas, `Keep digging, ${Math.floor(h.depth)} in`), { ...set, label: 'Set it shallow' }];
    return gas ? [digA(false, 'Hand dig, gas line here'), digA(true, 'Auger it, faster')] : [digA(true, 'Hold to dig')];
  }
  if (job.holes.every(h => h.set)) {
    const s = job.sections.map((p, i) => ({ p, i, d: Math.hypot(pos.x - LINE.x, pos.z - fence.sectionMid(i)) })).filter(o => o.p < 1 && o.d < 3.2).sort((a, b) => a.d - b.d)[0];
    if (s) return !site ? [noTruck] : J.canBuild(job, s.i) ? [{ label: 'Hold to build', hold: dt => buildHold(s.i, dt) }] : [{ label: 'Out of material', tap: outOf }];
    const gz = alongZ(JOB.gateFt / 2);
    if (near(LINE.x, gz, 2.6) && job.sections.every(p => p >= 1)) {
      if (job.gateGap === null) return !site ? [noTruck] : [{ label: 'Hang the gate', tap: () => J.have(job, 'gate') ? gateSheet() : outOf() }];
      return [{ label: gateSwing ? 'Close it' : 'Try the gate', tap: () => { gateSwing = gateSwing ? 0 : 1; sound.burst(1800, 0.08, 0.3); } }];
    }
  }
  if (job.gateGap !== null && !job.cleaned && near(SCRAP.x, SCRAP.z, 3)) return [{ label: 'Clean up the scraps', tap: () => { J.cleanUp(job); sound.burst(600, 0.3); toast('Site is clean.', 'good'); save(); } }];
  if (J.stageOf(job) === 'Inspect' && near(CUSTOMER.x, CUSTOMER.z, 2.6)) return [{ label: 'Walk it with the customer', tap: () => job.cleaned ? report() : sheet('Done already?', '<p>There are still scraps on the lawn.</p>', [['Go clean up'], ['Call it done', report]]) }];
  return [enter];
}
let gateSwing = 0, digI = -1, digAug = false; // digI: the hole being dug right now, until the button comes up
function enterTruck() { driving = true; level = null; camYaw = truck.yaw; sound.burst(200, 0.15, 0.6); if (job.phase === 'active' && job.laidOut === false && J.shortList(job).length === 0) toast('Loaded up. Open the gate and take it slow.'); save(); }
function exit() {
  driving = false; truck.v = 0; const d = truck.door, o = truck.pos.clone().multiplyScalar(2).sub(d); pos.copy([d, o].find(p => !hitsPerson(p.x, p.z)) ?? d); yaw = truck.yaw; sound.burst(200, 0.15, 0.6); save();
}
function loadHold(m: Mat, dir: 1 | -1, dt: number) { loadTick -= dt; if (loadTick > 0) return; loadTick = 0.28; if (J.load(job, m, dir)) { work = 0.3; sound.burst(m === 'bags' ? 300 : 900, 0.09); save(); } }
function moveHold(fn: () => Mat | null, dt: number) { loadTick -= dt; if (loadTick > 0) return; loadTick = 0.16; const m = fn(); if (m) { work = 0.3; sound.burst(m === 'bags' ? 300 : 900, 0.09); save(); } }
function outOf() { job.order ? toast('That is on the delivery. Work on something else until it lands.') : orderSheet(); }
function digHold(i: number, dt: number, aug: boolean) {
  digI = i; digAug = aug; work = 0.2; digSound -= dt; if (digSound < 0) { digSound = aug ? 0.09 : 0.4; sound.burst(aug ? 160 : 420, 0.12, 0.6); }
  if (J.dig(job, i, dt, aug) === 'gas') { input.clear(); digI = -1; sound.tone([880, 660, 880, 660], 0.2, 'square'); sheet('You hit the gas line', `<p>It was painted. Everybody off site until the gas company clears it.</p><p class="bad">${HOURS.gasHit} hours gone, and there is no pool on this job.</p>`, [['Back to work']]); save(); }
}
function lockPost(i: number) { const lean = Math.sin(level!.t * 2.6); J.setPost(job, i, lean); level = null; fence.sync(job); J.isPlumb(lean) ? (sound.tone([660, 880], 0.07), toast('Plumb.', 'good', 1200)) : (sound.tone([200]), toast('That one is leaning.', 'bad', 1800)); save(); }
function buildHold(i: number, dt: number) { const a = Math.floor(job.sections[i] * 19); J.build(job, i, dt / 3.2); work = 0.2; if (Math.floor(job.sections[i] * 19) !== a) sound.burst(1500, 0.05, 0.7); if (job.sections[i] >= 1) save(); }

// ---------- objective ----------
function goal(): { text: string; at: THREE.Vector3 | null } {
  const s = J.stageOf(job), v = (x: number, z: number) => new THREE.Vector3(x, 0, z), closest = (idx: number[], f: (i: number) => number) => v(LINE.x, f(idx.sort((a, b) => Math.abs(pos.z - f(a)) - Math.abs(pos.z - f(b)))[0]));
  if (s === 'Brief') return { text: 'Check the job board on the sea can', at: BOARD };
  const short = J.shortList(job, true), atYard = inYard(pos.x, pos.z);
  if (s === 'Load' || (job.laidOut && atYard && short.length)) {
    const m = (short.find(x => job.stock[x.mat] !== 0) ?? short[0]).mat;
    if (job.stock[m] === 0) return { text: job.order ? 'Wait for the delivery, then load it' : `Yard is out of ${shortName(m)}. Order it on the clipboard`, at: PILES[m] };
    if (!truckAt(PILES[m], 21)) return { text: driving ? 'Pull up beside the material' : 'Get the truck and bring it to the material', at: driving ? v(-111, -42) : truck.pos };
    return { text: driving ? 'Get out and load' : `Load ${short.map(x => `${x.n} ${MATS[x.mat].name.split(',')[0].toLowerCase()}`).join(', ')}`, at: PILES[m] };
  }
  if (!truckAt(SITE, 34)) { if (!driving) return { text: 'Get in the truck', at: truck.pos }; return inYard(truck.pos.x, truck.pos.z) ? { text: 'Out through the gate, turn left', at: v(GATE.x, GATE.z) } : { text: 'Drive to the Harpers on Canal St', at: v(170, -20) }; }
  if (s === 'Layout') return { text: driving ? 'Park and get out' : 'Pull the tape from the front stake', at: v(LINE.x, alongZ(0)) };
  const idx = (f: (h: J.Hole) => boolean) => job.holes.flatMap((h, i) => f(h) ? [i] : []);
  const back = job.order?.to === 'site' ? { text: 'Delivery is on the way', at: DROP } : { text: `Short on ${shortName((J.shortList(job)[0] ?? { mat: 'bags' as Mat }).mat)}. Order it on the clipboard`, at: truck.pos };
  if (s === 'Dig') return { text: `Dig to 48 in. ${idx(h => !h.set && h.depth < DIG.minSet).length} holes left`, at: closest(idx(h => !h.set && h.depth < DIG.minSet), i => fence.z[i]) };
  if (s === 'Set') return J.have(job, 'posts') && J.have(job, 'bags') >= 2 ? { text: `Set and plumb. ${idx(h => !h.set).length} posts left`, at: closest(idx(h => !h.set), i => fence.z[i]) } : back;
  if (s === 'Build') { const o = job.sections.flatMap((p, i) => p < 1 && J.canBuild(job, i) ? [i] : []); return o.length ? { text: `Rails and boards. ${job.sections.filter(p => p < 1).length} sections left`, at: closest(o, i => fence.sectionMid(i)) } : back; }
  if (s === 'Gate') return J.have(job, 'gate') ? { text: 'Hang the gate', at: v(LINE.x, alongZ(2)) } : back;
  return job.cleaned ? { text: 'Walk the fence with the customer', at: CUSTOMER } : { text: 'Clean up the scraps', at: SCRAP };
}

// ---------- per frame ----------
const groundSolids = () => MAT_KEYS.some(m => job.ground[m] > 0) ? [world.groundSolid] : [];
function hitsPerson(x: number, z: number) {
  for (const list of [world.solids, fence.solids, van.solids, groundSolids()]) for (const b of list) { const dx = x - Math.max(b.x0, Math.min(x, b.x1)), dz = z - Math.max(b.z0, Math.min(z, b.z1)); if (dx * dx + dz * dz < 0.1) return true; }
  const r = { x: x - truck.pos.x, z: z - truck.pos.z }, s = Math.sin(truck.yaw), c = Math.cos(truck.yaw); return Math.abs(r.x * s + r.z * c) < 3.4 && Math.abs(r.x * c - r.z * s) < 1.3;
}
function walk(dt: number) {
  let x = level ? 0 : input.x, y = level ? 0 : input.y; const l = Math.hypot(x, y);
  if (l > 0.12) {
    if (l > 1) { x /= l; y /= l; } const sp = input.run ? 6.2 : 3.6, s = Math.sin(camYaw), c = Math.cos(camYaw), dx = (s * y - c * x) * sp * dt, dz = (c * y + s * x) * sp * dt;
    const stuck = hitsPerson(pos.x, pos.z);
    if (stuck || !hitsPerson(pos.x + dx, pos.z)) pos.x += dx; if (stuck || !hitsPerson(pos.x, pos.z + dz)) pos.z += dz;
    pos.x = THREE.MathUtils.clamp(pos.x, -250, 250); pos.z = THREE.MathUtils.clamp(pos.z, -90, 60);
    const want = Math.atan2(dx, dz); yaw += Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)) * Math.min(1, dt * 12); phase += dt * sp * 2.4; swing(me, phase, input.run ? 0.85 : 0.55);
  } else { swing(me, 0, 0); if (work > 0) { work -= dt; const k = -1.1 + Math.sin(performance.now() / 60) * 0.35; me.arms[0].rotation.x = k; me.arms[1].rotation.x = k; } }
  me.root.position.copy(pos); me.root.rotation.y = yaw;
}
function drive(dt: number) {
  const solids = [...world.solids, ...fence.solids, ...van.solids, ...groundSolids()], hit = truck.update(dt, driving ? input.throttle : 0, driving ? input.x : 0, driving, solids);
  if (hit > 1.5) { sound.burst(120, 0.3, 1); if (hit > 3) toast('Easy! That is a company truck.', 'bad', 1800); }
  yellCool -= dt;
  if (driving) { pos.copy(truck.pos); if (inYard(truck.pos.x, truck.pos.z) && truck.kmh > DRIVE.yardLimitKmh + 3 && yellCool < 0) { yellCool = 7; if (job.phase === 'active') job.yells++; sound.tone([300, 260, 300], 0.13, 'sawtooth'); toast('SLOW DOWN IN THE YARD!', 'bad', 2400); } }
  // gate shuts itself once everyone is clear
  if (world.gateTarget) { const clear = [truck.pos, pos, ...(van.busy ? [van.pos] : [])].every(p => Math.hypot(p.x - GATE.x, p.z - GATE.z) > 9); gateIdle = clear ? gateIdle + dt : 0; if (gateIdle > 6) { world.gateTarget = 0; gateIdle = 0; } }
  if (!arrived && driving && job.phase === 'active' && truckAt(SITE, 30)) { arrived = true; save(); }
}
let honk = 0, groundSig = '';
function delivery(dt: number) {
  const o = job.order;
  if (o && !van.busy) { o.wait -= dt; if (o.wait <= 0) van.send(o.to === 'yard', o.mats); }
  if (van.busy && o?.to === 'yard' && van.pos.distanceTo(new THREE.Vector3(GATE.x, 0, GATE.z)) < 24) { world.gateTarget = 1; gateIdle = 0; }
  if (van.update(dt, world.gateOpen, [truck.pos, ...(driving ? [] : [pos])]) && o) {
    J.deliver(job); sound.burst(140, 0.4, 1); save();
    toast(o.to === 'site' ? 'Delivery is on the lawn by the corner.' : 'Delivery is in. The yard is stocked up.', 'good', 5000);
  }
  honk -= dt; if (van.blocked && honk < 0) { honk = 6; sound.tone([330, 330], 0.25, 'sawtooth'); toast('You are blocking the delivery truck.', 'bad'); }
}
function showMaterial() {
  world.bags.forEach((b, i) => (b.visible = i < (job.stock.bags ?? 99)));
  const sig = Object.values(job.ground).join(); if (sig !== groundSig) { groundSig = sig; fillLoad(world.sitePile, job.ground); }
}
const camPos = new THREE.Vector3(), look = new THREE.Vector3(); let camInit = false;
function cam(dt: number) {
  camYaw -= input.lookX * 0.0052; camPitch = THREE.MathUtils.clamp(camPitch + input.lookY * 0.004, -0.08, 1.2); input.lookX = input.lookY = 0;
  if (driving && performance.now() / 1000 - input.lastLook > 1.5 && Math.abs(truck.v) > 0.6) { const t = truck.yaw; camYaw += Math.atan2(Math.sin(t - camYaw), Math.cos(t - camYaw)) * Math.min(1, dt * 2.6); camPitch += (0.24 - camPitch) * Math.min(1, dt * 1.5); }
  const wide = innerWidth < innerHeight ? 1.25 : 1; camDist += ((driving ? 9.5 : 4.6) * wide - camDist) * Math.min(1, dt * 5);
  const target = new THREE.Vector3(pos.x, driving ? 1.7 : 1.5, pos.z), c = Math.cos(camPitch);
  look.lerp(target, camInit ? Math.min(1, dt * 18) : 1); camPos.set(look.x - Math.sin(camYaw) * c * camDist, Math.max(0.5, look.y + Math.sin(camPitch) * camDist), look.z - Math.cos(camYaw) * c * camDist); camInit = true;
  camera.position.copy(camPos); camera.lookAt(look);
}
const mapG = $<HTMLCanvasElement>('map').getContext('2d')!;
function minimap(at: THREE.Vector3 | null) {
  const g = mapG, k = driving ? 1.1 : 2; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#6f8a4f'; g.fillRect(0, 0, 240, 240); g.translate(120, 120); g.rotate(camYaw + Math.PI); g.scale(-k, -k); g.scale(-1, -1); g.translate(-pos.x, -pos.z);
  g.fillStyle = '#54585c'; g.fillRect(-280, -5, 560, 10); g.fillRect(158, -80, 8, 75); g.fillStyle = '#b3aa9c'; g.fillRect(YARD.x0, YARD.z0, 60, 65); g.fillRect(-134, -10, 8, 5); g.fillStyle = '#c9b79c'; g.fillRect(190, -28, 14, 10);
  g.fillStyle = '#9c3d22'; g.fillRect(-153.2, -56, 2.4, 12);
  const dot = (x: number, z: number, r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(x, z, r / k, 0, 7); g.fill(); };
  dot(truck.pos.x, truck.pos.z, 9, '#16385f'); if (van.busy) dot(van.pos.x, van.pos.z, 9, '#1d7a45'); if (at) { const dx = at.x - pos.x, dz = at.z - pos.z, d = Math.hypot(dx, dz), m = Math.min(1, 104 / k / (d || 1)); dot(pos.x + dx * m, pos.z + dz * m, 12, '#ef6c1a'); } dot(pos.x, pos.z, 8, '#fff');
}
const setBtn = (id: 'a1' | 'a2', a: Act | undefined, key: string) => { const b = $(id); b.hidden = !a; if (a && b.dataset.l !== a.label) { b.dataset.l = a.label; b.innerHTML = `<kbd>${key}</kbd>`; b.append(a.label); } };
function hud(a: [Act?, Act?], g: ReturnType<typeof goal>) {
  setBtn('a1', a[0], 'E'); setBtn('a2', a[1], 'F');
  $('goalStage').textContent = `${J.stageOf(job)}, step ${J.STAGES.indexOf(J.stageOf(job)) + 1} of 8`; $('goalText').textContent = g.text; $('goalDist').textContent = g.at && pos.distanceTo(g.at) > 4 ? `${Math.round(pos.distanceTo(g.at))} m` : '';
  document.body.classList.toggle('driving', driving); $('speed').hidden = $('pedals').hidden = !driving; if (driving) { $('kmh').textContent = String(Math.round(truck.kmh)); $('speed').classList.toggle('fast', truck.kmh > (inYard(truck.pos.x, truck.pos.z) ? DRIVE.yardLimitKmh : 53)); }
  const d = a[0]?.gauge ?? a[1]?.gauge; $('gauge').hidden = d === undefined; if (d !== undefined) { const q = $('gauge'), pc = (n: number) => `${n / DIG.max * 100}%`, b = q.querySelector<HTMLElement>('.band')!; b.style.top = pc(DIG.frost); b.style.height = pc(DIG.over - DIG.frost); q.querySelector<HTMLElement>('.fill')!.style.height = pc(d); q.querySelector('span')!.textContent = `${Math.floor(d)} in`; }
  $('level').hidden = !level; if (level) document.querySelector<HTMLElement>('#level .bub')!.style.left = `${50 + Math.sin(level.t * 2.6) * 50 * 0.86}%`;
}
function step(dt: number) {
  const busy = sheetOpen() || !started; let a: [Act?, Act?] = [];
  if (!busy) {
    job.hours += job.phase === 'active' ? dt * HOURS.perSecond : 0; if (level) level.t += dt;
    if (!input.held.a1 && !input.held.a2) { if (digI >= 0) save(); digI = -1; }
    delivery(dt); drive(dt); if (!driving) walk(dt);
    a = actions();
    (['a1', 'a2'] as const).forEach((k, i) => { const x = a[i]; if (input.tapped[k]) { if (x?.tap) x.tap(); else if (x?.hold) { loadTick = 0; } } if (input.held[k] && x?.hold && !sheetOpen()) x.hold(dt); });
  } else input.clear();
  input.tapped.a1 = input.tapped.a2 = false;
  a = busy ? a : actions();
  world.update(dt); fence.swing += ((gateSwing ? 1.3 : 0) - fence.swing) * Math.min(1, dt * 4); fence.sync(job); truck.showLoad(job.bed); showMaterial(); me.root.visible = !driving;
  world.scrap.visible = job.gateGap !== null && !job.cleaned; sound.engine(driving && !busy, Math.abs(truck.v), Math.abs(input.throttle)); cam(dt);
  const g = goal(); beacon.visible = !!g.at && started; if (g.at) { beacon.position.x = g.at.x; beacon.position.z = g.at.z; (beacon.material as THREE.MeshBasicMaterial).opacity = Math.min(0.35, pos.distanceTo(g.at) / 30); }
  if (started) { hud(a, g); minimap(g.at); } world.followSun(pos);
}

let ratio = Math.min(devicePixelRatio, 2), slow = 0;
function resize() { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize);
let last = performance.now(), avg = 16;
function frame(t: number) {
  const ms = t - last; last = t; step(Math.min(0.05, ms / 1000)); renderer.render(world.scene, camera);
  // drop resolution if the phone is struggling
  if (ms < 200) avg += (ms - avg) * 0.05; if (avg > 27) { if (++slow > 90 && ratio > 0.8) { ratio = Math.max(0.8, ratio - 0.3); slow = 0; resize(); } } else slow = 0;
}

restore(); resize(); fence.sync(job); step(0.016);
$('go').onclick = () => { started = true; $('start').hidden = true; $('hud').hidden = false; sound.start(); camInit = false; if (driving) camYaw = truck.yaw; };
$('bClip').onclick = clipboard; $('bMute').onclick = () => { sound.mute(!sound.muted); $('bMute').textContent = sound.muted ? 'Sound off' : 'Sound on'; };
input.onKey = k => { if (!started) return; if (k === 'KeyC') clipboard(); if (k === 'KeyQ') { if (driving) { if (Math.abs(truck.v) < 1) exit(); } else { const e = actions().find(x => x?.label === 'Drive the truck'); e?.tap?.(); } } };
addEventListener('pagehide', save); document.addEventListener('visibilitychange', () => document.hidden && save());
renderer.setAnimationLoop(frame);
if (DEBUG) Object.assign(window, { sim: { pos, truck, van, world, fence, input, step, get job() { return job; }, get driving() { return driving; }, actions, get prof() { return prof; }, render: () => renderer.render(world.scene, camera), stop: () => renderer.setAnimationLoop(null), view: (y: number, p: number) => { camYaw = y; camPitch = p; }, FT } });
