import * as THREE from 'three';
import './style.css';
import { BUCKET, CHAIN, TOW, applyGear, applyKind, stuffOf, KINDS, SPEED, Built, TOWN, GATEKIT, ownJob, GEAR, HELPER, DELIVERY, DIG, DIRT, DRIVE, FT, HOSE, HOURS, JOB, CLASSIC, makeBoard, STREETS, MATS, MAT_KEYS, Mat, JobSpec, PER, pickJob, SLEDGE_HITS, TRUCKS } from './config';
import { Delivery } from './delivery';
import { FenceView, PILE } from './fence';
import * as J from './job';
import * as B from './biz';
import * as F from './fix';
import * as A from './away';
import * as O from './pool';
import * as C from './account';
import * as Town from './town';
import * as T from './fitout';
import { drawSign, FIT_SHINE, FitView } from './fitout3d';
import { NAILS, Nails, PICKET, TRIM, WORK, WX, upgrade, upgradeOf, fenceName } from './config';
import { box, look as madeOf, M, makePerson, SHINE, Shoulder, swing } from './models';
import { Rig, StoneCrew } from './rig';
import { Helper } from './helper';
import { tipFor } from './coach';
import { Traffic } from './traffic';
import { lawnSign } from './standing';
import { fillLoad, Truck } from './truck';
import { $, Input, sheet, sheetOpen, Sound, toast } from './ui';
import { flatten } from './surface';
import { along, local, PIN, setPins, setStakes, BOARD, BUTTON, CRATES, CUSTOMER, DROP, DUMP, GATE, inYard, lot, PILES, SCRAP, setLot, SITE, World, YARD, YARDGUY } from './world';

interface Profile extends B.Books { xp: number; clean: number; best: number; bestBy: Record<string, number>; owned: string[]; day: number; links: Record<number, 'down' | 'gate'>; built: Built[]; town: number[]; seen: string[]; noTips: boolean }
interface Act { label: string; tap?: () => void; hold?: (dt: number) => void; gauge?: number; pull?: number; line?: number; beat?: number }
const KEY = 'fence-sim-v7', OLD = 'fence-sim-v6', DEBUG = new URLSearchParams(location.search).has('debug');

const renderer = new THREE.WebGLRenderer({ canvas: $<HTMLCanvasElement>('view'), antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.CustomToneMapping; renderer.toneMappingExposure = 0.62; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const camera = new THREE.PerspectiveCamera(62, 1, 0.2, 5000);
const trucks = TRUCKS.map(t => new Truck(t)); let truck = trucks[0];
const SHINY = [...SHINE, ...FIT_SHINE], fits = trucks.map(t => new FitView(t));
const hands = [new Helper('labourer', '#d8c23a', 0), new Helper('carpenter', '#4f9a6a', 1.6)], traffic = new Traffic();
let carCool = 0;
const world = new World(), fence = new FenceView(), van = new Delivery(), me = makePerson('#e8571c', '#f2c521'), input = new Input(), sound = new Sound(), rig = new Rig(), crew = new StoneCrew();
world.scene.add(traffic.root, ...hands.map(h => h.root), rig.root, crew.root, van.extras, van.root, ...trucks.map(t => t.m.root), fence.root, me.root);
const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 14, 24, 1, true), new THREE.MeshBasicMaterial({ color: '#ffa45c', transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false })); beacon.position.y = 7; world.scene.add(beacon);

const load = new Shoulder(me);
const nailer = box(0.07, 0.22, 0.3, M.red, 0, -0.62, 0.1, 0.02); me.arms[1].add(nailer);
const hose = new THREE.Line(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 14 }, () => new THREE.Vector3())), new THREE.LineBasicMaterial({ color: '#e0641c' })); hose.frustumCulled = false; world.scene.add(hose);
const pos = new THREE.Vector3(-146, 0, -44); let yaw = Math.PI, driving = false, started = false, phase = 0, work = 0;
let camYaw = -2.4, camPitch = 0.28, camDist = 5;
let job = J.newJob(), prof: Profile = { ...B.fresh('test'), xp: 0, jobs: 0, clean: 0, best: 0, bestBy: {}, owned: [], day: 0, links: {}, built: [], town: [], seen: [], noTips: false };
let fix: F.Fix | null = null; // the repair call you are out on
let fresh = false; // nobody has played here before
let level: { i: number; t: number } | null = null, yellCool = 0, gateIdle = 0, arrived = false, loadTick = 0, digSound = 0;
let carry: 'rail' | 'mesh' | null = null, hook = -1, reel = 0, tug = 0, slide = 0, saw: { ft: number; h: number; v: number; off: number; lift: boolean; dips: number[] } | null = null, rock = 0, nailT = 0; // chain link: what is on your shoulder, where the roll is hooked (feet), how far it is out, how tight it is
/** Set down whatever you are carrying. It goes back on the pile. */
function dropCarry() { saw = null; fence.cut = null; carry = null; hook = -1; reel = tug = slide = 0; fence.live = null; }
let riding = false, pushing = false, gun = false, tipT = 0, mixT = 0, cutT = 0, jackCool = 0; // on the Mammoth, on the wheelbarrow, trailer tipping, mixer running

// ---------- save ----------
function save() { try { localStorage.setItem(KEY, JSON.stringify({ job, prof, fix, truck: [truck.pos.x, truck.pos.z, truck.yaw], cur: trucks.indexOf(truck), fleet: trucks.map(t => [t.pos.x, t.pos.z, t.yaw]), pos: [pos.x, pos.z], driving, rig: rig.data() })); } catch { /* private mode: play without saving */ } }
/** A save that will not load is thrown away and the day starts clean. */
function wipe() { try { localStorage.removeItem(KEY); } catch { /* nothing to clear */ } fix = null; pickJob(CLASSIC); setJob(); job = J.newJob(); truck = trucks[0]; trucks.forEach(t => t.home()); outfit(); swapSpot(); truck.pos.set(-140, 0, -40); truck.yaw = 0; truck.place(); pos.set(-146, 0, -44); driving = false; rig.day = 1; rig.home(); outfit(); crew.reset('yard'); level = null; dropCarry(); riding = pushing = gun = false; tipT = gateSwing = 0; syncWorld(); }
function restore() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (!s) { fresh = true; localStorage.removeItem(OLD); localStorage.removeItem('fence-sim-v1'); return; } // saves from older versions are dropped
    B.openMarket(s.prof?.day ?? 0); for (const x of (s.prof?.signed ?? []) as B.Signed[]) { pickJob(x.spec); if (x.job) J.oldChain(x.job); if (x.bought && J.isChain()) x.bought.mats.rails = Math.min(x.bought.mats.rails, J.takeoff(x.spec.saidFt).rails); } pickJob(s.job.spec ?? CLASSIC); J.oldChain(s.job); setJob(); job = { ...J.newJob(), ...s.job }; setStakes(job.stakes); prof = { ...prof, ...s.prof }; fix = s.fix ?? null; B.setTown(prof); truck = trucks[s.cur ?? 0] ?? trucks[0]; (s.fleet ?? []).forEach((f: number[], i: number) => { trucks[i]?.pos.set(f[0], 0, f[1]); if (trucks[i]) trucks[i].yaw = f[2]; }); truck.pos.set(s.truck[0], 0, s.truck[1]); truck.yaw = s.truck[2]; trucks.forEach(t => t.place()); pos.set(s.pos[0], 0, s.pos[1]); driving = !!s.driving;
    if (job.order) job.order.wait = Math.min(job.order.wait, 5);
    rig.day = job.day; if (s.rig) rig.restore(s.rig); outfit(); crew.reset(!job.stoneBought || (JOB.own && !J.staked(job)) ? 'yard' : job.laidOut && job.holes.every(h => h.set) ? 'gone' : 'site');
    if (job.phase === 'done') newDay();
  } catch { wipe(); }
}
function setJob() { const dx = STREETS[JOB.lot].dx; setLot(dx); setPins(JOB.pins, JOB.runs, dx); if (JOB.own) ownSite(); fence.setJob(); world.setJob(); crew.setLot(dx); if (JOB.own && JOB.pins[0][1] < 5000) { const q = along(JOB.runs[0] * 0.5, -7); crew.setTarget(q.x, q.z); } syncWorld(); }
/** A fence of your own has no driveway: the work spots sit around the line you staked. Until then the site is nowhere. */
function ownSite() { if (JOB.pins[0][1] > 5000) { SITE.set(0, 0, 9000); return; } const ft = JOB.runs[0]; SITE.copy(along(JOB.actualFt / 2)); DROP.copy(along(0, -4)); SCRAP.copy(along(ft * 0.4, 3.5)); CUSTOMER.copy(along(ft / 2, 4.5)); }
/** Chain link sections taken down, gates hung and fences built stay that way from day to day. */
function syncWorld() { world.links.forEach((l, i) => { const st = prof.links[i] ?? 'up'; if (l.state !== st) world.setLink(i, st); }); townSig = ''; }
let mapLines: Built[] = [], townSig = '';
/** Redraws the fences around town when a job starts, ends or gets signed. Not while a finished one is still being looked at. */
function syncTown() { if (job.phase === 'done') return; const sig = `${onSite()}${JOB.id}|${prof.signed.map(s => s.id + !!s.job)}|${prof.work?.length}|${prof.brand?.name}|${prof.brand?.color}`; if (sig === townSig) return; townSig = sig; makeRoom(); lawnSign(prof.brand?.name ?? '', T.colorOf(prof)); mapLines = standing(); world.setBuilt(mapLines); }
/** Every fence standing in the world: the town's old ones that have not been torn out, then your own. */
function standing(): Built[] { return [...TOWN.filter((_, i) => !prof.town.includes(i)), ...prof.built, ...(prof.work ?? []).map(Town.standsAt), ...prof.signed.filter(s => s.job && s.id !== (onSite() ? JOB.id : '')).map((s): Built => ({ pins: s.job!.stakes.map((p, i) => p ?? [s.spec.pins[i][0] + STREETS[s.spec.lot].dx, s.spec.pins[i][1]]), runs: s.spec.runs, kind: s.spec.kind, grade: s.spec.grade, lean: s.job!.holes.flatMap((h, i): [number, number][] => Math.abs(h.lean) > 0.3 ? [[i, h.lean]] : []), posts: true }))]; }
/** You have a job or a repair on the go. Until then there is nothing of it to see on the lot. */
const onSite = () => job.phase !== 'offer' || !!fix;
/** A street you have sold work on needs its lot back, so the last fence there shows in the yard next to it. */
function makeRoom() { prof.work &&= Town.settle(prof.work, [...prof.signed.map(s => s.spec.lot), ...(onSite() && !JOB.own ? [JOB.lot] : [])]); }
function setLink(i: number, st: 'up' | 'down' | 'gate') { if (st === 'up') delete prof.links[i]; else prof.links[i] = st; world.setLink(i, st); save(); }
const rain = (() => { const n = 2600, a = new Float32Array(n * 6); for (let i = 0; i < n; i++) { const x = Math.random() * 44 - 22, y = Math.random() * 22, z = Math.random() * 44 - 22; a.set([x, y, z, x + 0.08, y - 1.1, z], i * 6); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#e6edf2', transparent: true, opacity: 0.7, fog: false })); m.frustumCulled = false; m.visible = false; return m; })();
world.scene.add(rain);
const skyLine = (d: number) => { const W = B.WEATHER[B.weatherOf(d)]; return `${W.name}. ${W.note}`; };
/** Gear, crew and what is parked in the yard all follow the books: what you do not own or lease is not there. */
function outfit() {
  applyGear(prof.owned); DIG.auger *= B.augerMult(prof) * B.skillMult(prof, 'dig'); DIG.hand = 4 * B.skillMult(prof, 'dig'); SPEED.build *= B.skillMult(prof, 'build') * B.buildMult(prof); WORK.build /= B.buildMult(prof); WORK.dig /= B.skillMult(prof, 'dig'); WORK.build /= B.skillMult(prof, 'build'); SPEED.tie = B.skillMult(prof, 'build'); WORK.tie = 1 / SPEED.tie; const sky = B.weatherOf(prof.day), W = B.WEATHER[sky]; WX.dig = W.dig; WX.hours = W.hours; rain.visible = sky === 'rain';
  world.sky.set(renderer, sky, world.sun, world.scene, SHINY);
  trucks.forEach((t, i) => { const gone = t.pos.z > 5000; if (!B.has(prof, t.spec.id)) { if (!gone) { t.pos.set(i * 12, 0, 9000); t.v = 0; t.place(); } } else if (gone) t.home(); });
  if (!B.has(prof, truck.spec.id)) { truck = trucks.find(t => t.spec.id === 'dino')!; driving = false; }
  if (!B.has(prof, 'mammoth')) { rig.mm.on = false; rig.mm.pos.set(0, 0, 9000); }
  if (!B.has(prof, 'build')) rig.bt.pos.set(20, 0, 9000);
  fits.forEach(f => f.show(prof));
}
/** Your truck starts the day on the first spot, so the truck that lives there takes yours. */
function swapSpot() { const t = trucks[0], at = truck.spec.at; if (truck !== t && B.has(prof, '19')) { t.pos.set(at[0], 0, at[1]); t.yaw = at[2]; t.place(); } }
/** Today's prices at the lumber yard. */
function market() { B.openMarket(prof.day); applyKind(JOB.kind ?? 'board', JOB.grade); }
/** The sun comes up. `runsOn` is a day's work that went into the next one: the leases run on too, and you pay for them. */
function dawn(runsOn = false) {
  const away = A.dayOut(prof); market();
  const paid = B.morning(prof, runsOn, runsOn ? JOB.id : undefined), dead = B.breakdown(prof, truck.spec.id), gone = B.dropped(prof, job.phase === 'active' ? JOB.id : '');
  const msg = [away.join(' '), paid.length ? `${paid.map(i => i.customer).join(' and ')} paid. ${money(paid.reduce((t, i) => t + i.amt, 0))} in the bank.` : '', gone.length ? `${gone.map(s => s.spec.customer).join(' and ')} got tired of waiting and cancelled. The deposit went back.` : '', dead ? `${cap(truck.spec.name)} would not start. ${money(B.WEAR.repair)} at the garage and the morning is gone.` : ''].filter(Boolean).join(' '); if (msg) toast(msg, dead || gone.length ? 'bad' : 'good', 7000); cheer(); return msg;
}
/** Days a long day's work spills into. Each one is a real day: overhead, the bank, and money coming in. */
function spill() { const today = job.hours - job.dayStart, n = B.extraDays(today, 1 + job.crew.length); for (let i = 0; i < n; i++) { prof.day++; dawn(true); } return n ? `<p class="bad">That was ${today.toFixed(1)} hours of work for ${job.crew.length ? `${job.crew.length + 1} people` : 'one person'}, so it took ${n + 1} days. Overhead and leases came out for each.</p>` : ''; }
/** Pay the crew for today and see who turns up next. */
function payday() { B.post(prof, `Wages, ${(job.hours - job.dayStart).toFixed(1)} hours`, -B.wages(prof, job.hours - job.dayStart, job.crew), JOB.id); }
function roll() { const r = B.rollCall(prof); job.crew = r.here; job.tasks = {}; hands.forEach(h => h.clear()); for (const m of r.here) if (m.role === 'labourer') job.tasks[m.id] = job.day === 1 ? 'dirt' : 'feed'; else if (job.day === 2) job.tasks[m.id] = 'nail'; return r.missing.length ? `${r.missing.map(h => h.name).join(' and ')} did not show up today. You do not pay for it, but you are short a hand.` : ''; }
function cheer() { const g = B.checkGoals(prof); if (!g.length) return; sound.tone([523, 659, 784, 1047]); setTimeout(() => toast(`${g.map(x => x.name).join('. ')}. That one is done.`, 'good', 5000), 1500); }
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
/** Things that wear: the trucks you own, the Mammoth and the build trailer. */
const wearables = () => [...TRUCKS.filter(t => t.id === 'dino' || mine(t.id)).map(t => ({ id: t.id as string, the: t.name })), ...(mine('mammoth') ? [{ id: 'mammoth', the: 'the Mammoth' }] : []), ...(mine('build') ? [{ id: 'build', the: 'the build trailer' }] : [])];
function newDay() { if (job.phase === 'done') { prof.day++; dawn(); } fix = null; prof.loan = []; hands.forEach(h => h.clear()); B.setTown(prof); B.openMarket(prof.day); pickJob(makeBoard(prof.day)[1]); setJob(); job = J.newJob(); trucks.forEach(t => t.home()); outfit(); swapSpot(); truck.pos.set(-140, 0, -40); truck.yaw = 0; truck.place(); pos.set(-146, 0, -44); yaw = Math.PI; camYaw = -2.4; driving = false; arrived = false; level = null; dropCarry(); riding = pushing = gun = false; tipT = gateSwing = 0; rig.day = 1; rig.home(); outfit(); crew.reset(); world.dirtPile.visible = false; world.gateOpen = world.gateTarget = 0; world.scrap.visible = false; fence.reset(); van.reset(); save(); }

// ---------- sheets ----------
const money = (n: number) => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-CA');
type Btn = [string, (() => void)?];
const mine = (id: string) => prof.mode === 'test' || prof.assets.includes(id);
const NO_CREDIT = 'The bank will not cover it. Draw on the line, send your invoices or sell something.';
function shopSheet() {
  const test = prof.mode === 'test', ads = test ? [] : B.usedAds(prof), back = (n: number) => Math.round(n * B.TERMS.resale);
  const got = () => { cheer(); if (job.phase === 'offer') rig.home(); outfit(); swapSpot(); sound.tone([523, 784]); save(); shopSheet(); };
  const buy = (what: string, price: number, f: () => void) => () => { if (prof.cash < price) { toast(`Not yet. You are ${money(price - prof.cash)} short. The bank is in the books.`, 'bad', 4500); return shopSheet(); } B.post(prof, `Bought ${what}`, -price); f(); got(); };
  sheet('Equipment and gear', `<p>${money(prof.cash)} in the bank. ${test ? 'Testing, so the big stuff is all yours.' : 'Buy it, lease it by the day, or sell it back.'}</p><table>${B.ASSETS.map(a => `<tr><td><b>${a.name}</b><br>${a.note}</td><td>${mine(a.id) ? (prof.used[a.id] ? 'Owned, used' : 'Owned') : prof.lease.includes(a.id) ? 'Leased for today' : `${money(a.price)}<br>${money(a.lease)} a day`}</td></tr>`).join('')}${test ? '' : `<tr><td><b>A shop of your own</b><br>No more renting a yard. Takes ${money(B.SHOP.saves)} a day off the overhead, and you can add to it.</td><td>${prof.shop ? 'Owned' : money(B.SHOP.price)}</td></tr>${prof.shop ? B.UPGRADES.map(u => `<tr><td><b>Shop: ${u.name.toLowerCase()}</b><br>${u.note} ${money(u.keep)} a day to keep.</td><td>${prof.ups?.includes(u.id) ? 'Owned' : money(u.price)}</td></tr>`).join('') : ''}`}${GEAR.map(g => `<tr><td><b>${g.name}</b><br>${g.note}</td><td>${prof.owned.includes(g.id) ? 'Owned' : money(g.price)}</td></tr>`).join('')}</table>${ads.length ? `<p><b>Used, for sale this week</b></p><table>${ads.map(u => `<tr><td><b>${B.ASSETS.find(a => a.id === u.id)!.name}</b><br>"${u.says}" ${u.cond}% condition</td><td>${money(u.price)}</td></tr>`).join('')}</table><p>Used gear wears out half again as fast and a service only gets it to ${B.USED.best}%. A used build trailer nails slower.</p>` : ''}<p><b>Condition</b></p><table>${wearables().map(x => { const c = B.condition(prof, x.id); return `<tr><td>${cap(x.the)}</td><td class="${c < B.WEAR.low ? 'bad' : ''}">${c}%. ${B.conditionWord(c)}</td></tr>`; }).join('')}</table><p>A truck on borrowed time may not start one morning. That is ${money(B.WEAR.repair)} and a lost morning. Dull auger teeth dig slow.</p>`, [
    ['Fit out your trucks', () => fitSheet()],
    ...wearables().filter(x => B.condition(prof, x.id) < B.best(prof, x.id)).map((x): Btn => [`${x.id === 'mammoth' ? 'New teeth and a service for' : 'Service'} ${x.the}, ${money(B.serviceCost(x.id))}`, buy('', 0, () => B.service(prof, x.id, x.the))]),
    ...ads.map((u): Btn => { const a = B.ASSETS.find(x => x.id === u.id)!; return [`Buy ${a.the} used, ${money(u.price)}`, () => { if (prof.cash < u.price) { toast(`Not yet. You are ${money(u.price - prof.cash)} short.`, 'bad', 4500); return shopSheet(); } B.buyUsed(prof, u); got(); }]; }),
    ...(test ? [] : B.ASSETS.flatMap((a): Btn[] => mine(a.id) ? [[`Sell ${a.the}, ${money(B.sellPrice(prof, a.id))}`, () => { B.sell(prof, a.id); got(); }]]
      : [[`Buy ${a.the}, ${money(a.price)}`, buy(a.the, a.price, () => { prof.lease = prof.lease.filter(x => x !== a.id); prof.assets.push(a.id); delete prof.wear[a.id]; })], ...(prof.lease.includes(a.id) ? [] : [[`Lease ${a.the} for today, ${money(a.lease)}`, () => { if (!B.canSpend(prof, a.lease)) { toast(NO_CREDIT, 'bad', 5000); return shopSheet(); } B.post(prof, `Lease, ${a.the}`, -a.lease); prof.lease.push(a.id); got(); }] as Btn])])),
    ...(test ? [] : prof.shop ? [[`Sell the shop${prof.ups?.length ? ' and everything in it' : ''}, ${money(B.shopWorth(prof))}`, () => { if (!B.sellShop(prof)) { toast('There is only room for one of each trade without it. Somebody has to go first.', 'bad', 5000); return shopSheet(); } got(); }] as Btn, ...B.UPGRADES.filter(u => !prof.ups?.includes(u.id)).map((u): Btn => [`Add to the shop: ${u.name.toLowerCase()}, ${money(u.price)}`, () => { if (B.buyUp(prof, u.id)) return got(); toast(`Not yet. You are ${money(u.price - prof.cash)} short.`, 'bad', 4500); shopSheet(); }])] : [[`Buy a shop of your own, ${money(B.SHOP.price)}`, () => { if (B.buyShop(prof)) return got(); toast(`Not yet. You are ${money(B.SHOP.price - prof.cash)} short.`, 'bad', 4500); shopSheet(); }] as Btn]),
    ...GEAR.map((g): Btn => prof.owned.includes(g.id) ? [`Sell the ${g.name.toLowerCase()}, ${money(back(g.price))}`, () => { prof.owned = prof.owned.filter(x => x !== g.id); B.post(prof, `Sold the ${g.name.toLowerCase()}`, back(g.price)); got(); }] : [`Buy the ${g.name.toLowerCase()}, ${money(g.price)}`, buy(`the ${g.name.toLowerCase()}`, g.price, () => prof.owned.push(g.id))]),
    ['Back to the board', boardSheet]], true);
}
/** Bolt-on parts and the name on the door, for the trucks that are yours. */
function fitSheet(id?: string) {
  const own = TRUCKS.filter(t => T.yours(prof, t.id)), t = own.length === 1 ? own[0] : own.find(x => x.id === id), test = prof.mode === 'test', named = prof.brand?.name;
  const nameBtn: Btn = [named ? 'Change the name or the color' : 'Pick your company name', () => brandSheet(() => fitSheet(t?.id))];
  if (!t) return sheet('Fit out your trucks', `<p>Which one?</p><table>${own.map(x => `<tr><td><b>${cap(x.name)}</b></td><td>${T.partsOn(prof, x.id).length || 'Nothing'} added</td></tr>`).join('')}</table>`, [...own.map((x): Btn => [`Fit out ${x.name}`, () => fitSheet(x.id)]), nameBtn, ['Back to equipment', shopSheet]], true);
  const done = (snd: number[]) => { outfit(); sound.tone(snd); save(); cheer(); fitSheet(t.id); };
  sheet(`Fit out ${t.name}`, `<p>${test ? 'Testing, so the parts are free. Try them all.' : `${money(prof.cash)} in the bank. Parts stay on this truck. They sell with it, or on their own, for 60% of what you paid.`}</p><table>${T.PARTS.map(p => `<tr><td><b>${p.name}</b><br>${p.note}</td><td>${T.fitted(prof, t.id, p.id) ? 'On' : test ? 'Free' : money(p.price)}</td></tr>`).join('')}</table>`, [
    ...T.PARTS.map((p): Btn => { const on = T.fitted(prof, t.id, p.id), low = p.name.toLowerCase(), old = T.swaps(prof, t.id, p.id);
      return on ? [`${test ? 'Take off' : 'Sell'}: ${low}${test ? '' : `, ${money(p.price * B.TERMS.resale)}`}`, () => { T.unbolt(prof, t.id, p.id); done([392, 330]); }]
        : [`Add: ${low}${test ? '' : `, ${money(p.price)}`}${old ? `. The ${old.name.toLowerCase()} come off` : ''}`, () => { if (!T.bolt(prof, t.id, p.id)) { toast(`Not yet. You are ${money(p.price - prof.cash)} short.`, 'bad', 4500); return fitSheet(t.id); } sound.burst(1500, 0.12, 0.6); if (p.id === 'air') setTimeout(() => sound.horn(true), 350); if (p.id === 'letters' && !named) { outfit(); save(); return brandSheet(() => fitSheet(t.id)); } done([523, 784]); }]; }),
    nameBtn, ...(own.length > 1 ? [['Another truck', () => fitSheet()] as Btn] : []), ['Back to equipment', shopSheet]], true);
}
/** The name on the door. It is typed by the player, so it only ever goes on the page as plain text or a picture. */
function brandSheet(back: () => void) {
  let color = prof.brand?.color ?? 0; const keep = () => { T.setBrand(prof, $<HTMLInputElement>('coName').value, color); outfit(); save(); };
  sheet('Name on the truck', `<p>What is the company called? It stays on this phone or computer.</p><input id="coName" maxlength="${T.NAME_MAX}" autocomplete="off" spellcheck="false" aria-label="Company name" placeholder="Your company name"><canvas id="coSign"></canvas><div class="inks">${T.COLORS.map(([n, c]) => `<button type="button" aria-label="${n}" style="background:${c}"></button>`).join('')}</div><p>It shows on every truck that has the lettering.</p>`, [['Save it', () => { keep(); sound.tone([523, 784]); back(); }], ['Leave it as it was', back]]);
  const box = $<HTMLInputElement>('coName'), inks = [...document.querySelectorAll<HTMLElement>('#sheet .inks button')], draw = () => { drawSign($<HTMLCanvasElement>('coSign'), T.cleanName(box.value) || T.NO_NAME, T.COLORS[color][1]); inks.forEach((e, i) => e.classList.toggle('on', i === color)); };
  box.value = prof.brand?.name ?? ''; box.oninput = draw; box.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); document.querySelector<HTMLElement>('#sheet .btns button')!.click(); } }; inks.forEach((e, i) => (e.onclick = () => { color = i; draw(); })); draw();
}
let pressOn = -1; // the day you were told you are out of money and kept going
function boardSheet() {
  if (B.broke(prof) && pressOn !== prof.day) return brokeSheet(); const ng = B.nextGoal(prof);
  const pj = O.poolJob(prof.day, prof.rep, makeBoard), bj = C.builderWork(prof, makeBoard), deal = C.offer(prof), acctLine = C.standing(prof), sj = B.subJob(prof, makeBoard), leads = [...makeBoard(prof.day).slice(0, B.leadCount(prof.rep)), ...(pj ? [pj] : []), ...(bj ? [bj] : []), ...(sj ? [sj] : [])].filter(j => !prof.lost.includes(j.id) && B.streetFree(prof, j)), unsent = prof.invoices.filter(i => i.sent < 0).length, full = prof.signed.length >= STREETS.length, todo = [...prof.signed].sort((a, b) => a.due - b.due), calls = prof.fixes < F.FIX.aDay ? F.calls(prof.day).filter(c => !prof.lost.includes(c.id)) : [], half = prof.fixes > 0;
  const open = (j: JobSpec, f: () => void) => () => { pickJob(j); job = J.newJob(); setJob(); f(); }, left = (s: B.Signed) => s.due - prof.day, when = (s: B.Signed) => left(s) < 0 ? `${-left(s)} day${left(s) < -1 ? 's' : ''} late` : left(s) === 0 ? 'Promised today' : `Promised day ${s.due + 1}`;
  sheet('Job board', `<p>${full ? 'Every street has a job of yours on it. Finish one and the leads come back.' : leads.length ? `${leads.length} lead${leads.length > 1 ? 's' : ''} today. Nothing is sold until you quote it and they say yes.` : 'No leads left today.'}</p>${todo.length ? `<p><b>Your schedule</b></p><table>${todo.map(s => `<tr><td>${s.spec.customer}, ${s.spec.address}<br>${A.standing(prof, s)}</td><td class="${left(s) < 1 ? 'bad' : ''}">${when(s)}</td></tr>`).join('')}</table><p>${half ? 'Half the day is gone. The fences wait for tomorrow.' : 'One dig or one build a day. What gets done today?'}</p>` : ''}${prof.news.length ? `<p><b>While you were out</b></p>${prof.news.map(n => `<p>Day ${n.day + 1}. ${n.text}</p>`).join('')}` : ''}<p>${money(prof.cash)} in the bank. ${B.repWord(prof.rep)}.</p>${acctLine ? `<p>${acctLine}</p>` : ''}${ng ? `<p><b>Working toward:</b> ${ng.name}. ${ng.note}</p>` : ''}<p><b>Today, day ${prof.day + 1}:</b> ${skyLine(prof.day)}<br><b>Tomorrow:</b> ${B.WEATHER[B.weatherOf(prof.day + 1)].name}. <b>Day after:</b> ${B.WEATHER[B.weatherOf(prof.day + 2)].name}.</p><p><b>At the lumber yard:</b> ${B.marketLine(prof.day, 'wood')} ${B.marketLine(prof.day, 'steel')}</p>${prof.garage === prof.day ? `<p class="bad">The truck was at the garage this morning. A job started today is ${B.WEAR.lostHours} hours behind before you turn a wheel.</p>` : ''}${unsent ? `<p class="bad">${unsent} invoice${unsent > 1 ? 's are' : ' is'} not sent. Nobody pays a bill they never got.</p>` : ''}`,
    [...(deal ? [[`${B.BUILDER} wants to talk: ${deal.need} clean fences, ${money(deal.bonus)}`, dealSheet] as Btn] : []), ...prof.signed.filter(s => s.away?.call).map((s): Btn => [`Answer the phone: ${A.onPhone(prof, s)?.name ?? 'the crew'}, ${s.spec.address}`, () => phoneSheet(s, boardSheet)]),
      ...(half ? [] : todo.filter(s => !s.away)).map((s): Btn => [`${s.job ? 'Build' : 'Dig'}: ${s.spec.customer}, ${s.spec.address}. ${s.spec.actualFt > s.spec.saidFt && !s.job ? s.spec.saidFt : s.spec.actualFt} ft. ${when(s)}`, open(s.spec, briefSheet)]),
      ...(half ? todo.filter(s => !s.away && A.free(prof).length) : []).map((s): Btn => [`Send somebody to ${s.spec.customer}, ${s.spec.address}`, open(s.spec, () => sendSheet(s))]),
      ...todo.filter(s => s.away && s.job && !s.away.hours).map((s): Btn => [`Call them back from ${s.spec.address}`, () => { A.callBack(s); save(); boardSheet(); }]),
      ...calls.map((c): Btn => [`Repair call: ${c.customer}, ${c.address}. ${F.FIXES[c.kind].name}. Half a day`, () => callSheet(c)]),
      ...leads.map((j): Btn => j.acct ? [`${j.sub ? 'Sub work' : 'Builder work'}: ${j.customer}, ${j.address}. ${j.actualFt} ft, ${j.fence}. Fixed at ${money(j.payout)}`, open(j, () => leadSheet(j))] : [`${j.pool ? 'Pool fence' : 'Lead'}: ${j.customer}, ${j.address}. ${j.saidFt} ft, ${j.fence}. ${B.lead(j, prof.rep).tip}`, open(j, () => leadSheet(j))]),
      ['The books', booksSheet] as Btn, ...(prof.mode === 'grind' ? [['What you are working toward', goalSheet] as Btn] : []), ['Equipment and gear', shopSheet] as Btn, ...(half ? [] : [['Build a fence of your own, anywhere', ownSheet] as Btn]), [todo.length && !half ? 'Take the day off. Leases end tonight' : 'Call it a day', () => { prof.day++; dawn(); newDay(); boardSheet(); }] as Btn], true);
}
/** The builder has steady work for you, with a number to hit. */
function dealSheet() {
  const d = C.offer(prof); if (!d) return boardSheet();
  sheet(`${B.BUILDER} wants to talk`, `<p>"We like your fences. Keep up with us and there is money in it."</p><table><tr><td>The number</td><td>${d.need} clean fences</td></tr><tr><td>Time</td><td>${d.days} days, by day ${prof.day + d.days + 1}</td></tr><tr><td>Bonus</td><td>${money(d.bonus)}, paid the day you hit it</td></tr></table><p>Clean is ${C.ACCT.clean} or better, on their date, and no callback. There will be a fence of theirs on the board every day a street is free. Same fixed price, nothing down, and they still pay slow. Fences your people run count too.</p><p>One short and you get another go. Two short or ${C.ACCT.strikes} strikes and they are gone: your name takes a hit and there is no work from them for ${C.ACCT.away} days. A fence that is not clean is a strike, and so is handing one back.</p>`, [
    ['Take the deal', () => { C.takeDeal(prof); sound.tone([523, 659, 784]); toast(`You are on. ${d.need} clean fences in ${d.days} days.`, 'good', 5000); save(); boardSheet(); }], [`Not now. They ask again in ${C.ACCT.ask} days`, () => { C.passDeal(prof); save(); boardSheet(); }]], true);
}
/** A small one. Quote it, and if they say yes you go right now. */
function callSheet(c: F.Call) {
  const K = F.FIXES[c.kind];
  sheet(`Repair call: ${c.customer}, ${c.address}`, `<p>"${K.says}"</p><p>${K.todo}</p><table><tr><td>Time</td><td>Half a day</td></tr><tr><td>Your material</td><td>${money(T.kitCost(prof, truck.spec.id, K.cost))}</td></tr><tr><td>Gear</td><td>A truck and hand tools</td></tr></table><p>You do this one alone and go right now. They pay on the spot. You can fit two in a day, but not a repair and a fence.</p>`,
    [...B.QUOTES.map(([name, m]): Btn => { const p = Math.round(c.fair * m / 10) * 10; return [`${name}: quote ${money(p)}`, () => { const f = F.quoteFix(prof, c, p); if (!f) { sound.tone([220, 175]); toast('They will live with it at that price.', 'bad', 5000); save(); return boardSheet(); } startFix(f); }]; }), ['Back to the board', boardSheet]], true);
}
function startFix(f: F.Fix) { fix = f; pickJob(F.fixSpec(f)); setJob(); job = F.brokenFence(f.kind); fence.reset(); fence.sync(job); sound.tone([523, 659, 784]); toast(`They said yes at ${money(f.price)}. Load ${F.FIXES[f.kind].kit} and head over.`, 'good', 6000); save(); }
function fixDone() {
  const f = fix!, r = F.closeFix(prof, f, job); fix = null; B.wearOut(prof, truck.spec.id, F.FIX.wear); cheer(); save(); sound.tone([523, 659, 784]);
  sheet(r.stars >= 4 ? 'That is fixed' : 'It is done', `<p class="big">${r.score}<small style="font-size:18px"> / 100</small></p><table><tr><td>Paid on the spot</td><td>${money(f.price)}</td></tr><tr><td>You keep</td><td>${money(r.net)}</td></tr><tr><td>Your name in town</td><td>${r.word > 0 ? 'Up' : r.word < 0 ? 'Down' : 'Same'}. ${B.repWord(prof.rep)}</td></tr></table><p><b>${r.stars} of 5 stars.</b> "${r.text}"</p>${r.notes.map(n => `<p class="bad">${n}</p>`).join('')}<p>${prof.fixes < F.FIX.aDay ? 'Half the day is left. Head back to the board and see if anybody else called, or call it a day.' : 'That is a full day. Head home and call it a day at the board.'}</p>`, [['Head home']]);
}
/** Send somebody to run a signed job without you. */
function sendSheet(s: B.Signed) {
  const pool = A.free(prof), cost = A.material(s), gear = s.spec.sub ? 'The big outfit lends the gear.' : s.spec.kind === 'chain' ? `${!s.job && s.spec.oldPosts.length ? 'They lease a Mammoth to dig. ' : ''}Chain link goes up with hand tools. Your own gear stays with you.` : `${B.up(prof, 'tools') ? 'Your second set of tools covers one job a day. If it is out already, they' : 'They'} lease ${!s.job && s.spec.oldPosts.length ? 'a Mammoth to dig and ' : ''}a build trailer to build, by the day. Your own gear stays with you.`, spare = B.spares(prof), line = [...spare, ...pool.filter(h => !spare.includes(h))], teams = [...line.flatMap((h, i) => line.slice(i + 1).map(x => [h, x])), ...line.map(h => [h])].filter(t => t.some(A.ready)), green = pool.filter(h => !A.ready(h));
  sheet(`Send somebody: ${s.spec.customer}`, `<p>They ${s.job ? 'build it' : 'dig it, let it set and build it'} while you do something else. How good they are decides how it turns out, and it goes on your name.</p><table>${pool.map(h => `<tr><td><b>${h.name}</b>, ${B.ROLES[h.role].name.toLowerCase()}<br>${B.SKILLED[h.skill]}. ${B.reference(h)}</td><td>${money(h.rate)} an hour</td></tr>`).join('')}<tr><td>Material, paid now</td><td>${money(cost)}</td></tr><tr><td>Promised</td><td>Day ${s.due + 1}. Today is day ${prof.day + 1}</td></tr></table><p>${gear} You cannot use them on your own job until they are done. Running it without you, they get a quarter more than their usual pay, and they are slower with you away.</p>${green.map(h => `<p>${h.name} has done ${h.jobs} of the ${A.AWAY.learn} jobs it takes with you before running one.${teams.length ? ' They can go along with somebody who has.' : ''}</p>`).join('')}`, [
    ...teams.map((t): Btn => { const n = A.daysFor(s, t); return [`Send ${t.map(h => h.name).join(' and ')}. About ${n} day${n > 1 ? 's' : ''}`, () => { if (!A.sendOut(prof, s, t.map(h => h.id))) { toast(NO_CREDIT, 'bad', 5000); return sendSheet(s); } sound.tone([440, 554, 659]); toast(`${t.map(h => h.name).join(' and ')} ${t.length > 1 ? 'are' : 'is'} on the way to ${s.spec.address}.`, 'good', 5000); save(); boardSheet(); }]; }), ['Back to the board', boardSheet]], true);
}
const poolRules = () => `<p><b>It is going around a pool, so an inspector signs off before the customer does.</b></p><ul>${O.RULES.map(r => `<li>${r}</li>`).join('')}</ul>`;
/** The crew is on the phone and wants an answer. */
function phoneSheet(s: B.Signed, back?: () => void) {
  const c = A.onPhone(prof, s); if (!c) return back?.();
  sheet(`${c.name} is on the phone`, `<p>From ${s.spec.address}, the job for ${s.spec.customer}.</p><p>"${c.says}"</p>${s.spec.pool ? poolRules() : ''}<p>If you leave it, they will go with their own guess.</p>`, [...c.picks.map((p, i): Btn => [p, () => { const said = A.pickUp(prof, s, i); sound.tone([440, 554]); save(); sheet(`${c.name}, ${s.spec.address}`, `<p>${said}</p>`, [[back ? 'Back to the board' : 'Back to work', back]]); }]), ['Call them back later', back]], true);
}
let rang = '', ringT = 0;
/** The phone goes a little way into the day, once for each call. */
function phoneRing(dt: number) {
  const s = A.calling(prof), working = job.phase === 'active' || !!fix, key = s ? `${s.id}${s.away!.call}${prof.day}` : ''; if (key !== rang) { rang = key; ringT = 0; }
  const was = ringT; if (s && working) ringT += dt; const on = !!s && working && ringT > 20; $('bCall').hidden = !on;
  if (on && was <= 20) { const c = A.onPhone(prof, s!); $('bCall').textContent = `Answer ${c?.name ?? 'the crew'}`; sound.tone([880, 1100, 880, 1100], 0.16); toast(`${c?.name ?? 'The crew'} is calling from ${s!.spec.address}. Answer from the top corner.`, '', 6000); }
}
const shapeOf = (j: JobSpec) => j.runs.length === 1 ? 'One straight run' : j.runs.map(r => `${r} ft`).join(', then ') + `. ${j.runs.length - 1 === 1 ? 'One corner' : 'Two corners'}`;
/** Nothing left to sell and nobody left to lend. */
function brokeSheet() {
  sheet('Out of money', `<p>You are ${money(-prof.cash)} overdrawn, the line of credit is used up and there is nothing left to sell.</p>${prof.signed.length ? '<p>You cannot cover the gear to finish what you signed. A repair call or a new deposit might still get you there.</p>' : ''}${prof.bailed ? '<p class="bad">The bank already bailed you out once. They will not do it again.</p>' : `<p>The bank will lend you ${money(B.BANK.bail)} more, once. It goes on what you owe, and word gets around.</p>`}`, [
    ...(prof.bailed ? [] : [['Take the loan', () => { B.bail(prof); save(); boardSheet(); }] as Btn]), ...(prof.signed.length ? [['Keep going anyway', () => { pressOn = prof.day; boardSheet(); }] as Btn] : []), ['Close the doors and start over', () => { begin('grind'); boardSheet(); }]], true);
}
function goalSheet() {
  const n = B.GOALS.filter(g => prof.goals[g.id] !== undefined).length, done = B.allDone(prof), past = prof.past ?? [], f = prof.finish ?? { day: prof.day, jobs: prof.jobs };
  sheet(B.allDone(prof) ? 'You built a company' : 'What you are working toward', `${B.allDone(prof) ? `<p>From a beat-up '03 to all of this in ${f.day + 1} days and ${f.jobs} jobs. Keep going as long as you like, or close up and do it again with the odds against you.</p>` : `<p>${n} of ${B.GOALS.length} done. Any order.</p>`}${prof.terms?.length ? `<p><b>${B.termsLine(prof.terms)}.</b> ${B.HARDER.filter(t => prof.terms!.includes(t.id)).map(t => t.note).join(' ')}</p>` : ''}<table>${B.GOALS.map(g => { const d = prof.goals[g.id], at = Math.min(g.of, g.at(prof)); return `<tr><td><b>${g.name}</b><br>${g.note}</td><td>${d !== undefined ? `Done, day ${d + 1}` : g.of === 1 ? 'Not yet' : g.of > 100 ? `${money(at)}<br>of ${money(g.of)}` : `${Math.round(at)} of ${g.of}`}</td></tr>`; }).join('')}</table>${past.length ? `<p><b>Companies you built</b></p><table>${past.map(c => `<tr><td>${B.termsLine(c.terms)}</td><td>${c.days} days, ${c.jobs} jobs</td></tr>`).join('')}</table>` : ''}`, [...(done ? [['Start over on harder terms', () => termsSheet()] as Btn] : []), ['Back to the board', boardSheet]], true);
}
/** Every goal is done. Pick one or two things to make the next company harder. */
function termsSheet(pick: B.Term[] = []) {
  const flip = (t: B.Term) => () => { if (!pick.includes(t) && pick.length >= B.HARD.most) { toast('Two at most. Drop one first.', 'bad', 4500); return termsSheet(pick); } termsSheet(pick.includes(t) ? pick.filter(x => x !== t) : [...pick, t]); };
  sheet('Harder terms', `<p>Pick one or two. You start from the bottom again with ${money(B.START.grind)}, a beat-up '03 and a dump trailer.</p><table>${B.HARDER.map(t => `<tr><td><b>${t.name}</b><br>${t.note}</td><td>${pick.includes(t.id) ? 'Picked' : ''}</td></tr>`).join('')}</table>`, [
    ...B.HARDER.map((t): Btn => [`${pick.includes(t.id) ? 'Drop' : 'Pick'}: ${t.name.toLowerCase()}`, flip(t.id)]),
    ...(pick.length ? [[`Start over: ${B.termsLine(pick).toLowerCase()}`, () => sheet('Close this company?', `<p class="bad">The company, the money, the gear, the shop and your people are gone for good.</p><p>The fences you built around town stay up, and this one goes on the list of companies you built.</p>`, [['Keep this company', goalSheet], ['Close it and start over', () => { begin('grind', pick); sound.tone([392, 523, 659]); boardSheet(); }]], true)] as Btn] : []), ['Never mind', goalSheet]], true);
}
/** A lead is not a job. Look it over, put a price on it, and see if they sign. */
function leadSheet(j: JobSpec, when = B.promises(j)[0]) {
  const L = B.lead(j, prof.rep), Md = B.mood(j), rd = B.read(prof, j), lvl = (won: boolean) => B.learn(prof, 'sell', won ? 4 : 1) ? ` Selling is now level ${B.levelOf(prof.skills.sell)}.` : '';
  if (j.acct) return sheet(`${j.sub ? 'Sub work' : 'Builder work'}: ${j.customer}, ${j.address}`, `<p>${Md.hint}</p><p>${j.blurb}</p><table><tr><td>Fence</td><td>${j.fence}</td></tr><tr><td>Length, off the site plan</td><td>${j.actualFt} ft</td></tr><tr><td>Shape</td><td>${shapeOf(j)}</td></tr><tr><td>Time</td><td>${j.budgetHours} crew hours</td></tr><tr><td>Your material, roughly</td><td>${j.sub ? 'They supply it. You buy sand and stone' : money(B.estimate(j))}</td></tr>${j.sub ? '<tr><td>Gear</td><td>They lend you the Mammoth and a build trailer</td></tr>' : ''}<tr><td>Price</td><td>${money(j.payout)}, fixed</td></tr></table><p>Nothing down. They want it done by day ${prof.day + when.days + 1}. They pay ${B.TERMS.builderNet + (B.on(prof, 'slow') ? B.HARD.days : 0)} days after you send the invoice${j.sub ? '. Less money than your own job, but nothing to buy or lease' : ', so you carry the material. Do good work and they keep calling'}.</p>`,
    [[`Take it at ${money(j.payout)}`, () => { B.sign(prof, j, j.payout); sound.tone([523, 659, 784]); toast(`Signed with ${j.customer}. Nothing comes in until it is built and billed.`, 'good', 6000); save(); briefSheet(); }], ['Back to the board', boardSheet]], true);
  sheet(`${j.pool ? 'Pool fence' : 'Lead'}: ${j.customer}, ${j.address}`, `<p>"${L.tip}" ${Md.hint}</p>${j.pool ? poolRules() : ''}<p>${rd ? `Your read: they top out somewhere between ${money(rd[0])} and ${money(rd[1])}.` : 'You cannot read what a customer will pay yet. Quote a few and you will start to.'}</p><table><tr><td>Fence</td><td>${j.fence}</td></tr><tr><td>Length, customer measured</td><td>${j.saidFt} ft</td></tr><tr><td>Shape</td><td>${shapeOf(j)}</td></tr><tr><td>Old fence</td><td>${j.oldPosts.length ? `Tear it out. ${j.oldPosts.length} posts are still in concrete` : 'None, bare lot'}</td></tr><tr><td>Time</td><td>${j.budgetHours} crew hours, about ${B.workDays(j)} days alone</td></tr><tr><td>Done by</td><td>Day ${prof.day + when.days + 1}, ${when.days} day${when.days > 1 ? 's' : ''} from now${j.rush ? '. It is a rush, so no moving it' : ''}</td></tr><tr><td>Your material, roughly</td><td>${money(B.estimate(j))}</td></tr></table><p>That is at today's prices. ${B.marketLine(prof.day, stuffOf(j.kind))}</p><p>They pay ${B.TERMS.deposit * 100}% down when they sign. The rest comes in after you send the invoice. Every day past the date costs you ${(j.rush || when.name === 'Crew' ? B.TERMS.lateRush : B.TERMS.late) * 100}% and a star.</p>${j.oldPosts.length && !B.has(prof, 'mammoth') ? `<p>Posts in concrete are a fight by hand. Figure ${Math.round(J.handExtra(j))} more hours, or lease the Mammoth for ${money(mmLease)}.</p>` : ''}`,
    B.QUOTES.map(([name, m]): Btn => [`${name}: quote ${money(B.quotePrice(j, m * when.price))}`, () => { const p = B.quotePrice(j, m * when.price);
      if (B.quote(prof, j, p, when)) { sound.tone([523, 659, 784]); toast(`They signed at ${money(p)}. The ${money(B.deal(prof, j.id)!.deposit)} deposit is in the bank.${lvl(true)}`, 'good', 6000); save(); briefSheet(); }
      else { sound.tone([220, 175]); toast((p > L.fair * when.price * 1.2 ? 'Too rich for them. They went with someone else.' : 'They went with a cheaper quote.') + lvl(false), 'bad', 5000); save(); boardSheet(); } }]).concat(j.grade || prof.passed.includes(j.id) ? [] : [[`Pitch them ${fenceName(j.kind ?? 'board', upgradeOf(j.kind)).split(',')[0]} instead`, () => { if (!B.pitch(prof, j)) { toast(L.shopper ? 'Not interested. They want the cheapest fence that stands up.' : 'No thanks. They wondered why you were pushing it.', 'bad', 5000); save(); return leadSheet(j, when); } const u = upgrade(j); pickJob(u); job = J.newJob(); setJob(); toast('They like it. Price it.', 'good'); leadSheet(u, when); }] as Btn]).concat(B.promises(j, B.handsFree(prof)).filter(x => x.name !== when.name).map((x): Btn => [`${x.name} date instead: ${x.days} day${x.days > 1 ? 's' : ''}${x.name === 'Crew' ? ', everybody on it, and good money' : x.price > 1 ? ', and a bit more money' : x.price < 1 ? ', and a bit less money' : ''}`, () => leadSheet(j, x)])).concat([['Back to the board', boardSheet]]), true);
}
/** Where the money is: the bank, what you are owed, and the invoices you still have to send. */
function booksSheet() {
  const unsent = prof.invoices.filter(i => i.sent < 0), owed = prof.invoices.reduce((t, i) => t + i.amt, 0), last = prof.ledger.slice(-10).reverse(), idle = job.phase === 'offer' && !fix;
  const crew = prof.staff.map(h => `${h.name}, ${B.ROLES[h.role].name.toLowerCase()}`).join('<br>') || 'Just you';
  sheet(prof.brand?.name ? `The books, ${prof.brand.name}` : 'The books', `<table><tr><td>In the bank</td><td class="${prof.cash < 0 ? 'bad' : ''}">${money(prof.cash)}${prof.cash < 0 ? ' overdrawn' : ''}</td></tr><tr><td>Line of credit</td><td>${money(prof.debt)} owed of ${money(B.creditLimit(prof))}</td></tr><tr><td>Owed to you</td><td>${money(owed)}</td></tr><tr><td>Your name in town</td><td>${B.repWord(prof.rep)}</td></tr><tr><td>Reviews</td><td>${prof.reviews.length ? `${B.starAvg(prof)} stars over the last ${prof.reviews.length}` : 'None yet'}</td></tr><tr><td>Your fences around town</td><td>${prof.work?.length ? `${prof.work.length} standing, ${prof.work.reduce((t, d) => t + d.runs.reduce((a, b) => a + b, 0), 0).toLocaleString('en-CA')} ft` : 'None yet'}</td></tr><tr><td>Crew</td><td>${crew}</td></tr></table><p><b>What you are good at</b></p><table>${(Object.keys(B.SKILLS) as B.Skill[]).map(k => { const l = B.levelOf(prof.skills[k]); return `<tr><td>${B.SKILLS[k].name}<br>${B.SKILLS[k].note}</td><td>Level ${l} of 5${l < 5 ? `<br>${B.LEVELS[l + 1] - prof.skills[k]} to go` : ''}</td></tr>`; }).join('')}</table>${prof.reviews.length ? `<p><b>What people are saying</b></p><table>${prof.reviews.slice(-3).reverse().map(r => `<tr><td>${r.customer}<br>"${r.text}"</td><td class="${r.stars < 3 ? 'bad' : ''}">${r.stars} of 5</td></tr>`).join('')}</table>` : ''}${prof.invoices.length ? `<p><b>Invoices</b></p><table>${prof.invoices.map(i => `<tr><td>${i.customer}${i.note ? `<br>${i.note}` : ''}</td><td>${money(i.amt)}</td><td class="${i.sent < 0 ? 'bad' : ''}">${i.sent < 0 ? 'Not sent' : i.due - prof.day <= 1 ? 'Sent. Pays tomorrow' : `Sent. Pays in ${i.due - prof.day} days`}</td></tr>`).join('')}</table>` : ''}<p><b>Last in and out</b></p>${last.length ? `<table>${last.map(e => `<tr><td>Day ${e.day + 1}. ${e.what}</td><td class="${e.amt < 0 ? 'bad' : ''}">${money(e.amt)}</td></tr>`).join('')}</table>` : '<p>Nothing yet.</p>'}<p>${prof.mode === 'test' ? 'Testing: you start with everything and plenty of money.' : "The grind: you started with a beat-up '03, a dump trailer and not much else."}</p>`, [
    ...unsent.map((i): Btn => [`Send the invoice: ${i.customer}, ${money(i.amt)}`, () => { B.send(prof, i); sound.tone([659, 784]); toast(`Sent. ${i.customer} should pay in ${i.due - prof.day} day${i.due - prof.day > 1 ? 's' : ''}.`, 'good', 4500); save(); booksSheet(); }]),
    ['The bank', bankSheet], ...(idle ? [['Crew', () => staffSheet()] as Btn] : []),
    ...(idle ? [[prof.mode === 'test' ? 'Start the grind: a new company from the bottom' : 'Back to testing: own everything', modeSheet] as Btn] : []),
    [idle && !fix ? 'Back to the board' : 'Back to the clipboard', idle && !fix ? boardSheet : clipboard]], true);
}
function bankSheet() {
  const lim = B.creditLimit(prof);
  sheet('The bank', `<table><tr><td>In the bank</td><td class="${prof.cash < 0 ? 'bad' : ''}">${money(prof.cash)}</td></tr><tr><td>Line of credit</td><td>${money(prof.debt)} owed of ${money(lim)}</td></tr></table><p>Overhead is ${money(B.overhead(prof))} a day for insurance, the truck and the yard, whether you work or not. Every truck and trailer you own adds to the insurance. The line costs ${B.BANK.rate * 100}% a day on what you owe. Going overdrawn costs ${B.BANK.overdraft * 100}% a day, so draw on the line before that happens. Your limit grows with every job you finish.</p>`, [
    [`Draw ${money(B.BANK.chunk)}`, () => { if (!B.borrow(prof)) toast('That is your limit. Finish more jobs and it grows.', 'bad'); else sound.tone([392, 523]); save(); bankSheet(); }],
    [`Pay down ${money(B.BANK.chunk)}`, () => { if (!B.repay(prof)) toast(prof.debt ? 'Nothing in the bank to pay it with.' : 'You owe nothing on it.', 'bad'); else sound.tone([523, 392]); save(); bankSheet(); }],
    ['Back to the books', booksSheet]], true);
}
function staffSheet(back: () => void = booksSheet) {
  if (job.phase === 'active') return clipboard(); // the crew for a job is set once it starts
  const again = () => { outfit(); cheer(); save(); staffSheet(back); }, pool = B.applicants(prof), who = (h: B.Hand) => `<b>${h.name}</b>, ${B.ROLES[h.role].name.toLowerCase()}<br>${B.SKILLED[h.skill]}.`;
  sheet('Crew', `<p>${B.up(prof, 'people') ? 'Two labourers and two carpenters at most. One of each works with you. Send the others out to run a job, or they find other work.' : 'One labourer and one carpenter at most.'} Crew hours are everybody's hours added up, and each person is paid for their share. On site, walk up to one or open the clipboard to give them a job to do.</p>${prof.staff.length ? `<p><b>Working for you</b></p><table>${prof.staff.map(h => `<tr><td>${who(h)} ${h.jobs} job${h.jobs === 1 ? '' : 's'} with you${h.missed ? `, missed ${h.missed} day${h.missed > 1 ? 's' : ''}` : ''}.${B.outOn(prof, h.id) ? ` Out at ${B.outOn(prof, h.id)!.spec.address}.` : h.off ? ' Staying home this job.' : B.spares(prof).includes(h) ? ' No spot on your site.' : ''}${h.want > h.rate ? `<br><span class="bad">Wants ${money(h.want)} an hour. Will not wait long.</span>` : ''}</td><td>${money(h.rate)} an hour</td></tr>`).join('')}</table>` : ''}<p><b>Looking for work</b></p>${pool.length ? `<table>${pool.map(h => `<tr><td>${who(h)} ${B.reference(h)}</td><td>${money(h.rate)} an hour</td></tr>`).join('')}</table>` : '<p>Nobody right now.</p>'}<p>New people come looking every few days.</p>`, [
    ...prof.staff.flatMap((h): Btn[] => [...(h.want > h.rate ? [[`Give ${h.name} the raise to ${money(h.want)}`, () => { B.raise(prof, h.id); sound.tone([523, 659]); again(); }] as Btn] : []), ...(B.spares(prof).includes(h) ? [[`Put ${h.name} on your site instead of ${B.withYou(prof).find(x => x.role === h.role)!.name}`, () => { B.bring(prof, h.id); again(); }] as Btn] : []), ...(B.outOn(prof, h.id) ? [] : [[h.off ? `Bring ${h.name} back on` : `Leave ${h.name} home this job`, () => { h.off = !h.off; again(); }], [`Let ${h.name} go`, () => { B.letGo(prof, h.id); again(); }]] as Btn[])]),
    ...pool.filter(h => B.roomFor(prof, h.role)).map((h): Btn => [`Hire ${h.name}, ${B.ROLES[h.role].name.toLowerCase()}, ${money(h.rate)} an hour`, () => { B.hire(prof, h); sound.tone([523, 659]); again(); }]),
    ['Back', back]], true);
}
/** Hand somebody a chore. They keep at it while you do something else. */
function taskSheet(m: J.Mate) {
  const now = job.tasks[m.id], list = J.choresNow(job);
  sheet(`What should ${m.name} do?`, `<p>${m.name}, ${B.ROLES[m.role].name.toLowerCase()}. ${B.SKILLED[m.skill]}. ${now ? `Busy ${J.choreName(now).doing}.` : 'Standing around.'}</p><p>They keep at it until it is done, and pick up anything left half finished. ${job.day === 1 ? 'Green hands leave the odd post leaning.' : J.isChain() ? 'Green hands crank the odd roll too tight.' : prof.owned.includes('nailer') ? 'With two nailers you can both nail.' : 'There is one nailer. They wait while you have it.'}</p>`, [
    ...list.filter(c => c !== now).map((c): Btn => [`Have them ${J.choreName(c).name}${J.CHORES[c].role === m.role ? '' : J.CHORES[c].role ? '. Not their trade' : ''}`, () => assign(m, c)]), ['Leave them be']], true);
}
function assign(m: J.Mate, c: J.Chore) { job.tasks[m.id] = c; sound.tone([440, 554]); toast(`${m.name} is on it: ${J.choreName(c).doing}.`, 'good', 2500); save(); }
/** A new company. The fences you built around town stay up. */
function begin(mode: 'test' | 'grind', terms?: B.Term[]) { if (!terms || !B.retire(prof, terms)) B.startOver(prof, mode); Object.assign(prof, { xp: 0, clean: 0, best: 0, bestBy: {}, owned: [] }); job = J.newJob(); newDay(); }
function modeSheet() {
  const grind = prof.mode === 'test';
  sheet(grind ? 'Start the grind?' : 'Back to testing?', grind ? `<p>A new company from the bottom. You get ${money(B.START.grind)}, a beat-up '03 and a dump trailer. No Mammoth, no build trailer, no crew. Lease what a job needs, buy it when you can, and hire when the work pays for it.</p><p>This clears your money, gear and jobs done.</p>` : `<p>You own all the big stuff again and the bank has at least ${money(B.START.test)} in it.</p>`, [
    [grind ? 'Start the grind' : 'Back to testing', () => { if (grind) return begin('grind'), boardSheet(); prof.mode = 'test'; prof.cash = Math.max(prof.cash, B.START.test); newDay(); sound.tone([392, 523, 659]); boardSheet(); }],
    ['Never mind', booksSheet]], true);
}
function ownSheet() {
  sheet('A fence of your own', `<p>No customer and no pay. Load up, take it anywhere, and drive the stakes where you want the fence. It stays in the world when it is done. Every one has a 4 ft gate at the first stake.</p><p>The yard has the lumber for these. Sand and stone comes from next door, same as any job.</p>`,
    ([[28], [36], [44], [28, 16], [28, 16, 16]] as number[][]).map(runs => [runs.length === 1 ? `${runs[0]} ft, straight` : `${runs.join(' + ')} ft, ${runs.length === 2 ? 'one corner' : 'two corners'}`, () => { pickJob({ ...ownJob(runs), id: `own-${prof.day}-${runs.join('-')}` }); job = J.newJob(); setJob(); if (!B.has(prof, 'build')) { toast('No building without a build trailer. Lease or buy one first.', 'bad', 5000); return shopSheet(); } J.accept(job, false); const gone = roll(); sound.tone([392, 523]); toast(gone || 'Sand and stone first, next door. Then load up and go find your spot.', gone ? 'bad' : '', 6000); save(); }] as [string, () => void]).concat([['Back to the board', boardSheet]]), true);
}
function briefSheet() {
  const s = B.deal(prof, JOB.id), old = s?.job, crewLine = `${B.withYou(prof).length ? `Coming along: ${B.withYou(prof).map(h => h.name).join(' and ')}, if they show up.` : 'Working alone.'}${B.spares(prof).length ? ` No spot on your site for ${B.spares(prof).map(h => h.name).join(' and ')}. Send them out.` : ''} Each person gets about ${B.TERMS.dayHours} hours in a day. Anything over runs into the next.`;
  const signed = s ? `Signed at ${money(s.price)}, done by day ${s.due + 1}. ${money(s.deposit)} is paid.` : '', short = need().length ? `<p class="bad">You need ${need().map(a => a.the).join(' and ')} today.</p>` : '';
  const hand = !old && !JOB.sub && JOB.oldPosts.length > 0 && !B.has(prof, 'mammoth'), lease = [...need(), ...B.ASSETS.filter(a => hand && a.id === 'mammoth')].map((a): Btn => [`Lease ${a.the} for today, ${money(a.lease)}`, () => { if (!B.canSpend(prof, a.lease)) { toast(NO_CREDIT, 'bad', 5000); return briefSheet(); } B.post(prof, `Lease, ${a.the}`, -a.lease, JOB.id); prof.lease.push(a.id); rig.home(); outfit(); sound.tone([523, 784]); save(); briefSheet(); }]), crewBtn: Btn = ['Hire or change who is coming', () => staffSheet(briefSheet)], sendBtn: Btn[] = s && A.free(prof).length ? [['Send somebody to run it without you', () => sendSheet(s)]] : [];
  if (s && old) return sheet(`Build day: ${JOB.customer}, ${JOB.address}`, `<p>The posts are in and the concrete is hard.${J.isChain() ? ' Chain link goes up with hand tools, so take the pickup and leave the build trailer home.' : ''}</p><table><tr><td>Fence</td><td>${JOB.fence}, ${old.planFt} ft</td></tr><tr><td>On site</td><td>${MAT_KEYS.filter(m => old.ground[m]).map(m => `${old.ground[m]} ${shortName(m)}`).join(', ') || 'Nothing'}</td></tr><tr><td>On the truck</td><td>${MAT_KEYS.filter(m => old.bed[m]).map(m => `${old.bed[m]} ${shortName(m)}`).join(', ') || 'Nothing'}</td></tr><tr><td>Hours so far</td><td>${old.hours.toFixed(1)} of ${JOB.budgetHours}</td></tr></table>${JOB.pool ? poolRules() : ''}<p>${crewLine}</p><p>${signed}</p>${short}`, [...lease, ...sendBtn, crewBtn, ['Go build it', () => buildDay(s)], ['Back to the board', boardSheet]], true);
  const lot = J.lumberFor(JOB.saidFt), lotCost = J.orderCost(lot) + DELIVERY.fee, ahead: Btn[] = s && !s.bought && B.roomInYard(prof) ? [[`Buy the lumber now and lock in the price, ${money(lotCost)}`, () => { if (!B.buyAhead(prof, s, lot)) { toast(NO_CREDIT, 'bad', 5000); return briefSheet(); } sound.tone([440, 554]); toast('Bought. It will be in the yard when you start.', 'good'); save(); briefSheet(); }]] : [];
  sheet(`${JOB.customer}, ${JOB.address}`, `<table><tr><td>Fence</td><td>${JOB.fence}</td></tr><tr><td>Length</td><td>${JOB.saidFt} ft, customer measured</td></tr><tr><td>Shape</td><td>${shapeOf(JOB)}, one ${JOB.gateFt} ft gate</td></tr><tr><td>Old fence</td><td>${JOB.oldPosts.length ? `Tear it out, ${JOB.oldPosts.length} posts in concrete` : 'None, bare lot'}</td></tr><tr><td>Locates</td><td>${JOB.gasLinePost >= 0 ? 'Gas line painted yellow' : 'Clear'}</td></tr><tr><td>Lumber</td><td>${s?.bought ? JOB.sub ? 'Theirs. It is in the yard' : `Bought ahead for ${money(s.bought.cost)}. It is in the yard` : JOB.yardLumber ? 'Small job, load it from the yard' : 'Order it delivered'}</td></tr><tr><td>Budget</td><td>${JOB.budgetHours} crew hours</td></tr></table>${JOB.pool ? poolRules() : ''}<p>${B.marketLine(prof.day, stuffOf(JOB.kind))} ${s && !s.bought && !B.roomInYard(prof) ? ' The yard is full with the lumber for another job.' : ''} ${signed} ${crewLine}${B.has(prof, 'build') || JOB.sub || J.isChain() ? '' : ' You need a build trailer on build day, not today.'}</p>${short}${hand ? `<p><b>${JOB.oldPosts.length} old posts in concrete.</b> By hand is about ${Math.round(J.handExtra(JOB))} more hours. The Mammoth is ${money(mmLease)} a day.</p>` : ''}`, [
    ...lease, [`${hand ? 'Do it by hand: load' : 'Load'} for ${JOB.saidFt} ft and go`, () => start(false)], [`${hand ? 'By hand, but tape' : 'Have someone tape'} it first (${HOURS.remeasure * 60} min)`, () => start(true)],
    ...sendBtn, ...ahead, crewBtn, ['Back to the board', boardSheet],
    ...(s ? [['Walk away from this job', () => sheet('Walk away?', `<p>${s.deposit ? `The ${money(s.deposit)} deposit goes back and your` : 'Your'} name takes a hit.${C.live(prof) && C.isTheirs(s.spec) ? ` It is a strike with ${B.BUILDER} too.` : ''}</p>`, [['Keep the job', boardSheet] as Btn, ['Walk away', () => { B.walkAway(prof, s.id); save(); boardSheet(); }]], true)] as Btn] : [])], true);
}
/** The big gear today cannot be done without, that you neither own nor have leased. Only the build trailer on build day, and not for chain link. Old posts can come out by hand. */
const need = () => { if (JOB.sub) return []; const build = !!B.deal(prof, JOB.id)?.job && !J.isChain(); return B.ASSETS.filter(a => a.id === 'build' && build && !B.has(prof, a.id)); };
const mmLease = B.ASSETS.find(a => a.id === 'mammoth')!.lease;
const needToast = () => toast(`You need ${need().map(a => a.the).join(' and ')} today. Lease or buy it first.`, 'bad', 5000);
/** Back to a fence that already has its posts in. */
function buildDay(s: B.Signed) {
  if (spent()) return;
  if (need().length) { needToast(); return briefSheet(); }
  pickJob(s.spec); setJob(); job = { ...J.newJob(), ...structuredClone(s.job!), co: !!s.co, spec: { ...JOB, oldPosts: [...JOB.oldPosts] } }; setStakes(job.stakes); fence.reset(); fence.sync(job);
  if (prof.garage === prof.day) job.hours += B.WEAR.lostHours; if (JOB.sub) B.borrowGear(prof); const gone = roll(); setOut(); save(); sound.tone([392, 523]); toast(`${gone ? gone + ' ' : ''}${J.isChain() ? 'Hand tools are in the pickup. No trailer today. Head over and build it.' : 'Hook up the build trailer and go build it.'}`, gone ? 'bad' : '', 6000);
}
/** A repair took half of today, and a fence needs all of it. */
function spent() { if (!prof.fixes) return false; toast('Half the day is gone. Start it tomorrow.', 'bad', 4500); boardSheet(); return true; }
function start(re: boolean) { if (spent()) return; if (need().length) { needToast(); return briefSheet(); } J.accept(job, re); { const s = B.deal(prof, JOB.id); job.co = !!s?.co; if (s?.bought) J.prepaid(job, s.bought.mats); } if (JOB.sub) { B.borrowGear(prof); rig.home(); outfit(); } if (prof.garage === prof.day) job.hours += B.WEAR.lostHours; const gone = roll(), ld = B.up(prof, 'loaded'), y = ld ? J.nightLoad(job) : 0, next = ld ? J.shortList(job).length ? 'Stone is on the road and the portland is on your truck. Order the lumber off the clipboard, or at the piles.' : 'It is all loaded. The stone is already on the road.' : 'Sand and stone first, next door.'; if (ld) { B.post(prof, `Sand and stone, ${y} yd`, -y * B.TERMS.stone, JOB.id); crew.head(); } sound.tone([392, 523]); toast((gone && gone + ' ') + (!re ? `Job is yours. ${next}` : JOB.actualFt === JOB.saidFt ? `It tapes out right at ${JOB.actualFt} ft. ${next}` : `Good thing you asked. It tapes out at ${JOB.actualFt} ft, not ${JOB.saidFt}. ${next}`), gone ? 'bad' : re && JOB.actualFt !== JOB.saidFt ? 'good' : '', 6000); save(); }
function clipboard() {
  if (fix) { const f = fix, K = F.FIXES[f.kind]; return sheet('Clipboard', `<p><b>${K.name}</b> for ${f.customer}, ${f.address}. ${money(f.price)}, paid when it is fixed.</p><p>${K.todo}</p>`, [['Back to work'], ['The books', booksSheet], ['Drop this call', () => sheet('Drop it?', '<p>You told them yes. They will not be happy, and half the day is gone either way.</p>', [['Keep at it'], ['Drop it', () => { F.dropFix(prof, f); fix = null; save(); toast('You left them hanging.', 'bad'); }]])]]); }
  if (job.phase === 'offer') return sheet('Clipboard', '<p>No job yet. The job board is on the side of the sea can.</p>', [['Close']]);
  const need = J.remaining(job), left = J.todo(job).filter(x => x.n > 0), rk = job.rockHit.length;
  const co = () => { job.co = true; const got = B.changeOrder(prof, JOB, rk); if (got) { JOB.budgetHours += rk * B.TERMS.rockHours; job.spec.budgetHours = JOB.budgetHours; B.deal(prof, JOB.id)!.spec.budgetHours = JOB.budgetHours; sound.tone([523, 659]); toast(`They signed the change order. ${money(got)} more on the price and ${rk * B.TERMS.rockHours} more hours to do it.`, 'good', 6000); } else { sound.tone([220, 175]); toast('No. They say you quoted the job, and rock is your problem.', 'bad', 6000); } save(); };
  sheet('Clipboard', `<p>${JOB.fence}. ${job.planFt} ft with a ${JOB.gateFt} ft gate.</p><p><b>${J.progress(job)}% done.</b> Still to do: ${left.map(x => x.of === 1 ? x.text : `${x.n} ${x.text}`).join(', ')}.</p>${rk ? `<p class="bad">Rock in ${rk} hole${rk > 1 ? 's' : ''} so far.${JOB.own ? '' : job.co ? ' The change order has been asked for.' : ' You can ask for a change order once, so ask when you know how many.'}</p>` : ''}<table><tr><th>Material</th><th>Need</th><th>Truck</th><th>On site</th></tr>${MAT_KEYS.map(m => `<tr><td>${MATS[m].name}</td><td>${need[m]}</td><td class="${J.have(job, m) < need[m] ? 'bad' : ''}">${job.bed[m]}</td><td>${job.ground[m]}</td></tr>`).join('')}</table>${job.order ? `<p><b>Delivery is on its way to the ${job.order.to}.</b></p>` : ''}<table><tr><td>Hours used</td><td>${job.hours.toFixed(1)} of ${JOB.budgetHours}</td></tr>${job.wx > 0.05 ? `<tr><td>Lost to the weather, not held against you</td><td>${job.wx.toFixed(1)}</td></tr>` : ''}${job.crew.map(m => `<tr><td>${m.name}</td><td>${job.tasks[m.id] ? cap(J.choreName(job.tasks[m.id]!).doing) : 'Nothing to do'}</td></tr>`).join('')}<tr><td>Weather</td><td>${skyLine(prof.day)}</td></tr></table><ul><li>Equal sections, 8 ft or under</li><li>Holes 48 in, below frost</li><li>Hand dig beside painted lines</li><li>3/4 in gap at the gate</li></ul>${JOB.pool ? `${poolRules()}${job.measured || job.cut ? `<p>The ground drops ${O.dip(JOB.id)} in from the high spot to the low spot.</p>` : ''}` : ''}<p>${prof.jobs} jobs done, ${prof.clean} clean. ${prof.xp} XP. ${money(prof.cash)} in the bank.</p>`, [['Back to work'], ...(J.choresNow(job).length ? job.crew.map((m): Btn => [`Give ${m.name} a job`, () => taskSheet(m)]) : []), ...(rk && !job.co && B.deal(prof, JOB.id) ? [[`Ask for a change order: rock in ${rk} hole${rk > 1 ? 's' : ''}`, co] as Btn] : []), ['The books', booksSheet], [prof.noTips ? 'Turn the tips on' : 'Turn the tips off', () => { prof.noTips = !prof.noTips; prof.seen = []; save(); }], ...(job.order ? [] : [['Order a delivery', () => orderSheet()] as [string, () => void]]), ['Restart this job', () => sheet('Restart this job?', `<p>You lose the work done on it ${job.day === 2 && !JOB.own ? 'today. The posts stay in' : 'so far'}.</p>`, [['Keep going'], ['Restart', newDay]])]]);
}
const shortName = (m: Mat) => MATS[m].name.split(',')[0].toLowerCase();
function orderSheet(q?: J.Bed) {
  if (job.order) return toast('One is already on the way.');
  if (!q) { q = J.emptyBed(); const here = inYard(pos.x, pos.z); for (const s of J.shortList(job)) q[s.mat] = here ? Math.max(0, s.n - (job.stock[s.mat] ?? Infinity)) : s.n; } // in the yard, skip what the piles can cover
  const b = q, mats = J.orderCost(b), put = (to: 'site' | 'yard') => () => { if (!B.canSpend(prof, mats + DELIVERY.fee)) return toast(NO_CREDIT, 'bad', 5000); if (!J.order(job, to, b)) return toast('Nothing on the order yet.'); B.post(prof, 'Lumber yard, delivered', -(mats + DELIVERY.fee), JOB.id); sound.tone([440, 554, 440], 0.1); toast(`Ordered. The truck is heading to the ${to}. Keep working.`, 'good', 4500); save(); };
  sheet('Call the lumber yard', `<p>${inYard(pos.x, pos.z) ? 'Starts with what the yard cannot cover.' : 'Starts with what you are short.'} Change it if you need to. ${B.marketLine(prof.day, stuffOf(JOB.kind))}</p><table>${MAT_KEYS.map(m => `<tr><td>${MATS[m].name}</td><td><span class="step"><button data-m="${m}" data-d="-1" aria-label="Less">-</button><b>${b[m]}</b><button data-m="${m}" data-d="1" aria-label="More">+</button></span></td></tr>`).join('')}<tr><td>Material</td><td>${money(mats)}</td></tr><tr><td>Delivery</td><td>${money(DELIVERY.fee)}</td></tr></table>`, mats ? [...(JOB.own && !J.staked(job) ? [] : [[JOB.own ? 'Deliver to your fence' : 'Deliver to the site', put('site')] as [string, () => void]]), ['Deliver to the yard', put('yard')], ['Never mind']] : [['Never mind']], true);
  document.querySelectorAll<HTMLElement>('#sheet .step button').forEach(e => (e.onclick = () => { const m = e.dataset.m as Mat; b[m] = Math.max(0, b[m] + Number(e.dataset.d) * MATS[m].step); const p = document.querySelector('.paper')!, y = p.scrollTop; orderSheet(b); p.scrollTop = y; }));
}
function layoutSheet() {
  const run = JOB.actualFt - JOB.gateFt, n0 = J.sectionsFor(JOB.actualFt), opt = (n: number) => { const t = run / n, ft = Math.floor(t + 1e-6), i = Math.round((t - ft) * 12); return `${n} sections at ${ft} ft${i ? ` ${i} in` : ''}`; };
  const pick = (n: number) => () => {
    if (!J.layout(job, n)) { toast(n < n0 ? 'Too wide. Nothing over 8 ft. Pull it again.' : 'That works, but it burns extra posts. Pull it again.', 'bad', 4500); sound.tone([180, 140]); return save(); }
    fence.sync(job); sound.tone([523, 659]); const s = J.shortList(job);
    s.length ? toast(`You're short: ${s.map(x => `${x.n} ${MATS[x.mat].name.split(',')[0].toLowerCase()}`).join(', ')}. Order it on the clipboard, or go back for it.`, 'bad', 8000) : toast('Laid out. Dig on the stakes.', 'good'); save();
  };
  sheet(`The tape says ${JOB.actualFt} ft`, `${job.planFt !== JOB.actualFt ? `<p class="bad">The customer said ${JOB.saidFt} ft.</p>` : ''}<p>Take out the ${JOB.gateFt} ft gate and you have ${run} ft of fence. How do you split it?</p>`, [n0 - 1, n0, n0 + 1].map(n => [opt(n), pick(n)] as [string, () => void]), true);
}
function gateSheet() {
  const hang = (g: number) => () => { if (fix) job.gateGap = g; else J.hangGate(job, g); fence.sync(job); sound.tone([330, 440]); toast(g === 0.75 ? 'Gate swings free and latches.' : g < 0.75 ? 'Hung. Feels tight on the latch side.' : 'Hung. That latch is barely catching.', g === 0.75 ? 'good' : ''); save(); if (fix) fixDone(); else if (job.pool) latchSheet(); };
  if (!fix && !J.isChain() && !job.brace) return sheet('Brace the gate', '<p>One brace keeps the gate from sagging. Which way does it run?</p>', ([['Bottom of the hinge side, up to the top of the latch side', 'up'], ['Top of the hinge side, down to the bottom of the latch side', 'down']] as const).map(([t, b]): Btn => [t, () => { job.brace = b; sound.burst(1500, 0.06); gateSheet(); }]), true);
  sheet('Hang the gate', '<p>How much clearance on each side?</p>', [['1/4 in, nice and tight', hang(0.25)], ['3/4 in', hang(0.75)], ['1 1/2 in, lots of room', hang(1.5)]], true);
}
// ---------- pool fences ----------
function heightSheet() {
  sheet('How high off the ground?', `<p>The ground drops ${O.dip(JOB.id)} in from the high spot to the low spot. The fence runs level. How far off the ground is it at the high spot?</p><p>Stay as high as the rules let you, or the bottom sits wet and the mower chews it.</p>`, [...O.HEIGHTS.map((n): Btn => [`${n} in`, () => { O.setHeight(job, n); sound.tone([392, 523]); toast(J.isChain() ? `Set at ${n} in. Now the mesh.` : `Set at ${n} in. Grab the nailer and build it.`, 'good'); save(); }]), ['Look at the pool rules', () => sheet('Pool rules', poolRules(), [['Back', heightSheet]], true)]], true);
}
function latchSheet() {
  sheet('Where does the latch go?', '<p>Measure to the release, the part your hand works.</p>', [...O.LATCHES.map((n): Btn => [`${n} in off the ground`, () => { job.pool!.latch = n; { const s = B.deal(prof, JOB.id); if (!s?.kit) B.post(prof, 'Self-closing hinges and a pool latch', -O.POOL.kit, JOB.id); if (s) s.kit = true; } sound.tone([330, 440]); save(); springSheet(); }]), ['Look at the pool rules', () => sheet('Pool rules', poolRules(), [['Back', latchSheet]], true)]], true);
}
/** Wind the hinge, let the gate go and watch what it does. */
function springSheet(seen = '') {
  const p = job.pool!, turn = (n: number) => () => { O.wind(job, n); sound.burst(1500, 0.06); save(); springSheet(); };
  sheet('Set the gate spring', `<p>The hinge has to shut the gate by itself. It has ${p.turns ? `${p.turns} quarter turn${p.turns > 1 ? 's' : ''}` : 'no tension'} on it.</p>${seen ? `<p><b>${seen}</b></p>` : '<p>Open it, let it go and watch.</p>'}`, [
    ['Let it go and watch', () => { const r = O.swing(JOB.id, p.turns); fence.swing = 1.3; gateSwing = r === 'good' ? 0 : 1; sound.burst(r === 'slams' ? 90 : 1800, r === 'slams' ? 0.3 : 0.08, r === 'slams' ? 1 : 0.3); springSheet(r === 'good' ? 'It swings shut and clicks. That is the one.' : r === 'short' ? 'It stops short and sits there open.' : 'It slams and bounces back off the latch.'); }],
    ['Tighten a quarter turn', turn(1)], ...(p.turns ? [['Back off a quarter turn', turn(-1)] as Btn] : []), ['That will do', () => { gateSwing = 0; }]], true);
}
function inspectorSheet() {
  const f = O.visit(job); save();
  if (!f.length) { sound.tone([523, 659, 784]); return sheet('Pool inspector', '<p>"Height is good. Latch is good. Gate shuts itself." They sign the card.</p><p>Now walk it with the customer.</p>', [['Good']]); }
  const cost = O.POOL.fee + f.reduce((t, x) => t + x.cost, 0), hrs = O.POOL.wait + f.reduce((t, x) => t + x.hours, 0); sound.tone([220, 175]);
  sheet('It did not pass', `<ul>${f.map(x => `<li class="no">${x.text} ${x.fix}.</li>`).join('')}</ul><p>Nobody swims until this is right. The second visit is ${money(O.POOL.fee)}.</p>`, [[`Fix it and have them back, ${money(cost)} and ${hrs} hours`, () => { B.post(prof, 'Pool inspector and fixes', -O.redo(job), JOB.id); fence.sync(job); sound.tone([523, 659]); toast('Fixed and passed. Walk it with the customer.', 'good', 5000); save(); }]], true);
}
function stoneSheet() {
  const n = J.postsAt(job.planFt).length, buy = (y: number) => () => { J.buyStone(job, y); B.post(prof, `Sand and stone, ${y} yd`, -y * B.TERMS.stone, JOB.id); sound.tone([392, 494]); toast(`${y} yard${y > 1 ? 's' : ''} it is. Your second truck is pulling in to get loaded.`, 'good', 5000); save(); };
  sheet('Van Duzen Lawn Care', `<p>"Morning. Sand and stone for the mixer? How much are you after?"</p><p>You have ${n} posts to set at ${job.planFt} ft. A yard does about ${PER.postsPerYard} posts.</p>`, [['1 yard', buy(1)], ['2 yards', buy(2)], ['3 yards', buy(3)]], true);
}
function walkIt() { job.walked = true; sound.tone([523, 659, 784]); sheet(`${JOB.customer} sign off`, "<p>Not done yet. Pack up the tools, dump the scraps at Van Duzen's on the way back, then punch out at the sea can.</p>", [['On it']]); save(); }
function cutSheet() {
  sheet('Chop saw', '<p>What did that bay measure, post to post?</p>', J.cutChoices(job).map(n => [J.inText(n), () => {
    if (J.cutFirst(job, n)) { sound.burst(2400, 0.5, 0.8); toast('Rails fit. Cut the rest to match, or go nail these up.', 'good', 5000); if (job.pool && job.pool.gap === null) { save(); return heightSheet(); } } else { job.measured = false; sound.tone([200, 150]); toast('Wrong length. Three rails in the scrap pile. Go measure it again.', 'bad', 6000); } save();
  }] as [string, () => void]), true);
}
function cutHold(dt: number) { cutT += dt; work = 0.2; digSound -= dt; if (digSound < 0) { digSound = 0.5; sound.burst(2400, 0.4, 0.7); } if (cutT > 2.6) { cutT = 0; J.cutRest(job); toast('Every bay is cut. Nail them up.', 'good'); save(); } }
/** Whatever is not back in the yard. */
function gearOut() {
  const home = (p: THREE.Vector3) => inYard(p.x, p.z), t = home(rig.tr.pos);
  return [!t && 'the dump trailer', B.has(prof, 'build') && !home(rig.bt.pos) && 'the build trailer', job.comp && 'the compressor and saw', B.has(prof, 'mammoth') && !(rig.mm.on ? t : home(rig.mm.pos)) && 'the Mammoth', !(rig.wb.on ? t : home(rig.wb.pos)) && 'the wheelbarrow', !home(truck.pos) && 'the truck'].filter(Boolean) as string[];
}
/** A build day starts with everything back in its spot in the yard. */
function setOut() { rig.day = 2; rig.home(); outfit(); crew.reset('gone'); trucks.forEach(t => t.home()); outfit(); swapSpot(); truck.pos.set(-144.5, 0, -40); truck.yaw = 0; truck.place(); pos.set(-147.5, 0, -37); yaw = Math.PI; camYaw = -2.4; driving = riding = pushing = gun = arrived = false; dropCarry(); level = null; world.gateOpen = world.gateTarget = 0; }
/** Dig day is over. A customer's job goes back on the schedule until you come to build it. Your own fence carries straight on. */
function endDay() {
  job.leftBehind = gearOut(); B.post(prof, 'Material out of the yard', -J.yardBill(job), JOB.id); payday(); const h1 = job.hours, late = spill(), s = B.deal(prof, JOB.id), budget = JOB.budgetHours, who = JOB.customer; J.nextDay(job); let gone = '', news = '';
  prof.day++;
  if (s) { s.job = structuredClone(job); job = J.newJob(); news = dawn(); newDay(); }
  else { news = dawn(true); if (prof.garage === prof.day) job.hours += B.WEAR.lostHours; gone = roll(); setOut(); save(); }
  sound.tone([392, 523, 659]);
  sheet('Dig day is in the books', `<p>Posts are in. The concrete sets overnight.</p><table><tr><td>Hours so far</td><td>${h1.toFixed(1)} of ${budget}</td></tr><tr><td>In the bank</td><td class="${prof.cash < 0 ? 'bad' : ''}">${money(prof.cash)}</td></tr></table>${late}${news ? `<p>${news}</p>` : ''}<p><b>Day ${prof.day + 1}.</b> ${skyLine(prof.day)}</p>${gone ? `<p class="bad">${gone}</p>` : ''}<p>${s ? `${who} can be built any day now. They were promised day ${s.due + 1}.` : 'Hook up the build trailer and build it.'}</p>`, [['Next morning', s ? boardSheet : undefined]]);
}
function punchOut() { if (job.day === 1) return endDay(); job.leftBehind = [...new Set([...job.leftBehind, ...gearOut()])]; report(); }
function report() {
  const r = J.inspect(job), id = JOB.id; job.phase = 'done'; if (JOB.own) prof.built.push({ pins: JOB.pins, runs: JOB.runs }); if (!JOB.own) prof.jobs++; prof.xp += r.xp; prof.best = Math.max(prof.best, r.score); if (!r.callback && !r.notes.some(n => !n.good)) prof.clean++; if (job.pool?.passed) prof.pools = (prof.pools ?? 0) + 1;
  B.post(prof, 'Material out of the yard', -J.yardBill(job), id); payday(); const long = spill(), talk = B.afterJob(prof, job.crew);
  const ups = ([['dig', job.holes.length], ['build', job.sections.length]] as [B.Skill, number][]).filter(([k, n]) => B.learn(prof, k, n)).map(([k]) => `${B.SKILLS[k].name} is now level ${B.levelOf(prof.skills[k])}. ${B.SKILLS[k].note}`);
  B.wearOut(prof, truck.spec.id, B.WEAR.truck); if (B.has(prof, 'mammoth') && job.holes.length) B.wearOut(prof, 'mammoth', B.WEAR.mammoth); if (B.has(prof, 'build') && !J.isChain()) B.wearOut(prof, 'build', B.WEAR.build); const worn = wearables().filter(x => B.condition(prof, x.id) < B.WEAR.low).map(x => `${cap(x.the)} is on borrowed time. Service it at the shop.`);
  const c = JOB.own ? null : B.closeJob(prof, JOB, r, job.hours - job.wx, job), inv = c?.inv, over = job.hours - job.wx > JOB.budgetHours; cheer();
  save(); sound.tone(r.callback ? [220, 175, 147] : [523, 659, 784, 1047]);
  const rows = !c ? `<tr><td>Spent on it</td><td>${money(-B.jobNet(prof, id))}</td></tr>` : `<tr><td>Finished</td><td class="${c.late ? 'bad' : ''}">${c.late ? `${c.late} day${c.late > 1 ? 's' : ''} late` : 'On time'}</td></tr><tr><td>Quoted</td><td>${money(c.price)}</td></tr><tr><td>Still to bill</td><td>${money(inv?.amt ?? 0)}</td></tr><tr><td>You keep, once they pay</td><td class="${c.net < 0 ? 'bad' : ''}">${money(c.net)}</td></tr><tr><td>Your name in town</td><td>${c.word > 0 ? 'Up' : c.word < 0 ? 'Down' : 'Same'}. ${B.repWord(prof.rep)}</td></tr>`;
  sheet(r.callback ? 'They called back' : r.score >= 90 ? 'That is a good fence' : 'Job done', `<p class="big">${r.score}<small style="font-size:18px"> / 100</small></p><table><tr><td>Hours</td><td class="${over && c ? 'bad' : ''}">${job.hours.toFixed(1)} of ${JOB.budgetHours}${over && c ? ', over' : c?.quick ? ', quick' : ''}</td></tr>${job.wx > 0.05 ? `<tr><td>Of that, lost to weather</td><td>${job.wx.toFixed(1)}</td></tr>` : ''}${rows}<tr><td>XP</td><td>+${r.xp}</td></tr></table>${c ? `<p><b>${c.rev.stars} of 5 stars.</b> "${c.rev.text}"</p>` : ''}${c?.says ? `<p><b>${c.says}</b></p>` : ''}${long}${talk.map(u => `<p>${u}</p>`).join('')}${ups.map(u => `<p><b>${u}</b></p>`).join('')}${worn.map(u => `<p class="bad">${u}</p>`).join('')}${inv ? `<p>${inv.note ?? ''} The money is not yours until you send the invoice.</p>` : ''}<ul>${r.notes.sort((a, b) => +a.good - +b.good).map(n => `<li class="${n.good ? '' : 'no'}">${n.text}</li>`).join('')}</ul>`,
    inv ? [['Send the invoice and call it a day', () => { B.send(prof, inv); newDay(); }], ['Next morning, invoice later', newDay]] : [['Next morning', newDay]]);
}

// ---------- what can I do here ----------
const near = (x: number, z: number, r: number) => Math.hypot(pos.x - x, pos.z - z) < r;
const truckAt = (p: THREE.Vector3, r: number) => truck.pos.distanceTo(p) < r;
const gateBtn = (): Act => ({ label: world.gateTarget ? 'Close gate' : 'Open gate', tap: () => { world.gateTarget = world.gateTarget ? 0 : 1; gateIdle = 0; sound.tone([240, 200], 0.15, 'square'); } });

/** Gap between the player and the side of the truck. */
function truckReach(t = truck) { const x = pos.x - t.pos.x, z = pos.z - t.pos.z, s = Math.sin(t.yaw), c = Math.cos(t.yaw); return Math.hypot(Math.max(0, Math.abs(x * s + z * c) - 3.1), Math.max(0, Math.abs(x * c - z * s) - 1)); }
const nearV = (p: THREE.Vector3, r: number) => near(p.x, p.z, r), say = (label: string, msg: string): Act => ({ label, tap: () => toast(msg) });
const oldAt = (i: number) => along(JOB.oldPosts[i], 0, PIN), flat = (a: THREE.Vector3, b: THREE.Vector3) => Math.hypot(a.x - b.x, a.z - b.z), postFt = (i: number) => J.postsAt(JOB.actualFt)[i], ftIn = (ft: number) => J.inText(Math.round(ft * 12)), unset = () => job.holes.filter(h => !h.set).length;
const digAct = (i: number, aug: boolean, label: string): Act => ({ label, gauge: job.holes[i].depth, hold: dt => digHold(i, dt, aug) });
function hitch() { rig.hitch(truck.pos, truck.yaw); sound.tone([180, 240], 0.08, 'square'); toast('Hooked on. Swing wide and take it slow.', 'good'); save(); }
/** Folded up with nowhere to pull ahead: get out, crank the jack and walk it around. Costs time, but you are never stuck. */
function unjack() {
  const base = [...world.solids, ...fence.solids, ...van.solids, ...crew.solids, ...groundSolids(), ...rig.machineSolids(), ...rig.parkedSolids(), ...trucks.flatMap(t => t.solids())], r = rig.straighten(truck.pos, truck.yaw, base);
  truck.v = 0; if (job.phase === 'active') job.hours += HOURS.unjack; sound.tone([180, 240], 0.08, 'square'); toast(r === 'straight' ? 'Trailer is back in line. That took a while.' : 'No room to swing it. The trailer is unhooked. Pull clear and back up to it again.', r === 'straight' ? 'good' : 'bad', 5000); save();
}
function tipIt() {
  if (rig.mm.on || rig.wb.on) return toast('Get the Mammoth and the wheelbarrow off first.', 'bad');
  rig.tr.tipping = true; tipT = 3.4; truck.v = 0; sound.tone([110, 117, 124, 131], 0.5, 'sawtooth');
}
function mount() { riding = true; pushing = false; level = null; camYaw = rig.mm.yaw; sound.burst(160, 0.2, 0.7); }
function stepOff() { const m = rig.mm, b = new THREE.Vector3(Math.sin(m.yaw), 0, Math.cos(m.yaw)).multiplyScalar(-1.5).add(m.pos); riding = false; m.v = 0; pos.copy(b); yaw = m.yaw; save(); }
function machineActs(): [Act?, Act?] {
  const m = rig.mm, tool = rig.tool, off: Act = { label: 'Step off', tap: stepOff }, tail = rig.tail;
  if (job.old.some(o => o.at === 'machine')) return tool.distanceTo(tail) < 3.2 ? [{ label: 'Drop it in the trailer', tap: () => { J.dropPlug(job); sound.burst(90, 0.3, 1); save(); } }, off] : [undefined, off];
  const pile = job.laidOut ? job.holes.map((h, i) => ({ h, i, d: flat(tool, along(postFt(i), PILE)) })).filter(o => o.h.dirt > 0 && o.d < (job.bucket ? 2.1 : 2.4)).sort((a, b) => a.d - b.d)[0] : undefined;
  const swap = (to: string): Act => ({ label: `Switch to the ${to}`, tap: () => { J.swapTool(job); sound.tone([180, 240], 0.08, 'square'); toast(job.bucket ? 'Bucket is on. Run it into the piles.' : 'Auger is on.', 'good', 2500); save(); } });
  if (job.bucket) {
    if (job.scoop > 0 && tool.distanceTo(tail) < 3.2) return [{ label: 'Dump the bucket in the trailer', tap: () => { J.dumpBucket(job); sound.burst(110, 0.5, 1); save(); } }, off];
    if (pile) return [job.scoop > BUCKET.holds - 0.02 ? say('Bucket is full', 'Dump it in the trailer.') : { label: 'Hold to scoop the dirt', hold: dt => { if (J.scoop(job, pile.i, dt)) { digSound -= dt; if (digSound < 0) { digSound = 0.25; sound.burst(240, 0.2, 0.7); } } } }, off];
    if (!job.scoop && m.pos.distanceTo(rig.behind(4.6)) >= 2.8 && J.augerWork(job)) return [swap('auger'), off];
  }
  const oi = job.bucket ? -1 : job.old.findIndex((o, i) => o.at === 'ground' && tool.distanceTo(oldAt(i)) < 1.4);
  if (oi >= 0) return [{ label: 'Hold to pull the post', hold: dt => { digSound -= dt; if (digSound < 0) { digSound = 0.12; sound.burst(110, 0.14, 0.7); } if (J.pull(job, oi, dt / 2.4 * SPEED.pull)) { sound.burst(70, 0.4, 1); toast(J.isBig(oi) ? 'That corner plug is a monster. It gets the sledge at the dump.' : 'Out it comes. Drop it in the dump trailer.', 'good', 3500); save(); } } }, off];
  if (job.laidOut && !job.bucket) {
    const h = job.holes.map((h, i) => ({ h, i, d: flat(tool, fence.at[i]) })).filter(o => !o.h.set && job.marks[o.i] != null && o.d < 1.1).sort((a, b) => a.d - b.d)[0];
    if (h && h.h.depth < DIG.max) {
      if (digI === h.i) { const k = digAct(h.i, true, h.h.depth < DIG.frost ? 'Augering, stop in the green' : 'Let go'); return input.held.a2 ? [undefined, k] : [k]; }
      if (h.h.depth < DIG.frost) return [digAct(h.i, true, h.i === JOB.gasLinePost ? 'Auger it, gas line here' : h.h.depth ? `Keep going, ${Math.floor(h.h.depth)} in` : 'Hold to auger'), off];
    }
  }
  if (!job.scoop && m.pos.distanceTo(rig.behind(4.6)) < 2.8) return [{ label: 'Drive it up the ramps', tap: () => { const t = rig.tr, side = new THREE.Vector3(-Math.cos(t.yaw), 0, Math.sin(t.yaw)).multiplyScalar(2.2).add(rig.behind(3.6)); rig.loadMachine(); riding = false; pos.copy(side); sound.burst(160, 0.5, 0.8); save(); } }, off];
  if (!job.bucket && J.dirtLeft(job) > 0 && (pile || !J.augerWork(job))) return [swap('bucket'), off];
  return [undefined, off];
}
/** What the wheelbarrow can do here. */
function barrowAct(): Act | undefined {
  const tail = rig.tail;
  if (nearV(tail, 3.4)) return job.barrow > 0 ? { label: 'Dump it in the trailer', tap: () => { J.dumpBarrow(job); sound.burst(140, 0.35, 0.9); save(); } } : job.wet ? say('That is concrete', 'Mixed concrete goes in the holes, not the dump trailer.') : { label: 'Load the barrow on the trailer', tap: () => { rig.wb.on = true; pushing = false; sound.burst(500, 0.15); save(); } };
  if (crew.state === 'site' && nearV(crew.mixer, 3.6)) {
    if (job.wet) return say(`${job.wet} posts of mix in the barrow`, 'Run it to the holes before it goes off.');
    if (job.barrow) return say('Dump the dirt first', 'Nobody mixes concrete in a barrow full of dirt.');
    const n = J.batchSize(job); if (n > 0) return { label: `Hold to mix for ${n} posts`, hold: mixHold };
    if (!unset()) return undefined;
    return job.stone < 1 ? { label: 'Out of sand and stone', tap: () => sheet('Out of sand and stone', `<p>The stone trailer is empty and there are ${unset()} posts to go.</p><p class="bad">Sending your guy back next door costs ${HOURS.extraTrip} crew hours and ${money(B.TERMS.stone)} for another yard.</p>`, [['Send him', () => { J.moreStone(job); B.post(prof, 'Sand and stone, 1 more yd', -B.TERMS.stone, JOB.id); sound.tone([300, 240]); save(); }]]) } : { label: 'Out of portland', tap: outOf };
  }
  if (!job.laidOut) return undefined;
  const by = (off: number, r: number, ok: (h: J.Hole) => boolean) => job.holes.map((h, i) => ({ h, i, d: flat(pos, off ? along(postFt(i), off) : fence.at[i]) })).filter(o => ok(o.h) && o.d < r).sort((a, b) => a.d - b.d)[0];
  const open = by(0, 2.3, h => !h.set && h.depth >= DIG.minSet);
  if (open && job.wet) return { label: open.h.depth >= DIG.frost ? 'Set the post' : 'Set it shallow', tap: () => J.have(job, 'posts') < 1 ? outOf() : (level = { i: open.i, t: 0 }) };
  const pile = by(PILE, 2.5, h => h.dirt > 0);
  if (pile && !job.wet) return job.barrow > DIRT.barrow - 0.02 ? say('Barrow is full', 'Run it up into the dump trailer.') : { label: 'Hold to shovel', hold: dt => { if (J.shovel(job, pile.i, dt)) { work = 0.2; digSound -= dt; if (digSound < 0) { digSound = 0.35; sound.burst(380, 0.1, 0.5); } } } };
  return undefined;
}
function mixHold(dt: number) { mixT += dt; crew.spin(dt); work = 0.2; digSound -= dt; if (digSound < 0) { digSound = 0.2; sound.burst(95, 0.22, 0.6); } if (mixT > 2.6) { mixT = 0; const n = J.mix(job); sound.tone([330, 392]); toast(`${n} posts of concrete in the barrow.`, 'good', 2500); save(); } }
/** One of yours, still standing. */
function pastSheet(id: string) {
  const d = prof.work!.find(x => x.id === id)!, flaws = [d.lean && `${d.lean.length} post${d.lean.length > 1 ? 's' : ''} not plumb`, d.bent && `${d.bent.length} crooked picket${d.bent.length > 1 ? 's' : ''}`, d.dips && `${d.dips.length} dip${d.dips.length > 1 ? 's' : ''} in the tops`].filter(Boolean);
  sheet(`${d.customer}, ${d.address}`, `<table><tr><td>Fence</td><td>${d.fence}</td></tr><tr><td>Length</td><td>${d.runs.reduce((a, b) => a + b, 0)} ft</td></tr><tr><td>Finished</td><td>Day ${d.day + 1}</td></tr><tr><td>Score</td><td class="${d.score < 70 ? 'bad' : ''}">${d.score} of 100</td></tr></table><p><b>${d.stars} of 5 stars.</b> "${d.said}"</p>${flaws.length ? `<p class="bad">You can still see it: ${flaws.join(', ')}.</p>` : ''}`, [['Nice to see it up']]);
}
let takeT = 0, takeI = -1;
/** What the job offers first; if that is nothing, the world itself can be worked on. */
function actions(): [Act?, Act?] {
  const a = worldActs(); if (driving || riding || level || saw || tipT > 0 || job.phase !== 'active' || !job.crew.length) return a;
  const c = a[0] && !a[1] && !pushing ? choreHere(a[0].label) : undefined, m = c && !J.onIt(job, c) ? freeMate(c) : undefined;
  if (c && m) return [a[0], { label: `Have ${m.name} ${J.choreName(c).name}`, tap: () => assign(m, c) }];
  const h = hands.find(h => h.onSite && flat(pos, h.root.position) < 1.8), who = h && job.crew.find(x => x.role === h.role);
  return who && !a[0] && !pushing ? [{ label: `Give ${who.name} a job`, tap: () => taskSheet(who) }, a[1]] : a;
}
/** The chore that goes with what you are standing in front of. */
const choreHere = (l: string): J.Chore | undefined => { const c: J.Chore | undefined = /^(Hand dig|Keep digging)/.test(l) ? 'dig' : /^Set (the post|it shallow)/.test(l) ? 'set' : /^(Hold to build|No nailer|Hold to tie|Shoulder a|Rail goes up|Mesh goes up)/.test(l) ? 'nail' : undefined; return c && J.choresNow(job).includes(c) ? c : undefined; };
/** Somebody with nothing to do, whoever is best at it first. */
const freeMate = (c: J.Chore) => job.crew.filter(m => !job.tasks[m.id] || job.tasks[m.id] === 'feed').sort((x, y) => J.skillAt(y, c) - J.skillAt(x, c))[0];
function worldActs(): [Act?, Act?] {
  const a = jobActs(), idle = !driving && !riding && !pushing && !carry && !level && tipT <= 0 && a.every(x => !x || x.label === 'Drive the truck' || x.label.startsWith('Take '));
  if (!idle) return a;
  const enter = a.find(x => x), li = world.linkNear(pos, 1.5), holdFor = (i: number, secs: number, done: () => void) => (dt: number) => { if (takeI !== i) { takeI = i; takeT = 0; } takeT += dt; work = 0.3; digSound -= dt; if (digSound < 0) { digSound = 0.3; sound.burst(700, 0.08, 0.5); } if (takeT > secs) { takeT = 0; takeI = -1; done(); } };
  if (crew.state === 'site' && job.phase === 'active' && nearV(crew.pos, 4.5)) return [{ label: 'Have your guy move the stone truck', tap: () => { crew.move(); sound.burst(140, 0.4, 0.8); toast('He moved it. Ask again if it is still in the way.', 'good', 3500); } }, enter];
  if (li >= 0) { const l = world.links[li];
    if (l.state === 'up') return [{ label: 'Hold to take this section down', hold: holdFor(li, 2.2, () => { setLink(li, 'down'); toast('Section is down. A gate could go in that gap.', 'good'); }) }, enter];
    if (l.state === 'down') return [{ label: `Hang a gate here, ${money(GATEKIT.price)}`, tap: () => { if (prof.cash < GATEKIT.price) return toast(`A gate kit is ${money(GATEKIT.price)}. You have ${money(prof.cash)}.`, 'bad'); B.post(prof, 'Gate kit', -GATEKIT.price); setLink(li, 'gate'); sound.tone([523, 659]); toast('Gate is hung.', 'good'); } }, { label: 'Put the section back', tap: () => setLink(li, 'up') }];
    return [{ label: l.want ? 'Close the gate' : 'Open the gate', tap: () => { l.want = l.want ? 0 : 1; sound.tone([240, 200], 0.15, 'square'); } }, enter];
  }
  const gi = world.gateNear(pos, 2);
  if (gi >= 0) return [{ label: world.gateOpenAt(gi) ? 'Close the gate' : 'Open the gate', tap: () => { world.swingGate(gi); sound.tone([240, 200], 0.15, 'square'); } }, enter];
  const all = mapLines, bi = world.builtNear(all, pos, 1.5);
  if (bi >= 0 && all[bi].done) return [{ label: 'Look it over', tap: () => pastSheet(all[bi].done!) }, enter];
  if (bi >= 0 && !all[bi].posts && job.phase !== 'done') { const f = all[bi], secs = f.runs.reduce((x, y) => x + y, 0) / 11;
    return [{ label: f.town ? 'Hold to tear this old fence out' : 'Hold to tear this fence out', hold: holdFor(1000 + bi, secs, () => { if (f.town) prof.town.push(TOWN.indexOf(f)); else prof.built.splice(prof.built.indexOf(f), 1); syncWorld(); toast(f.town ? 'Old fence is out. The line is clear for a new one.' : 'Fence is out.', ''); save(); }) }, enter]; }
  return a;
}
function jobActs(): [Act?, Act?] {
  if (tipT > 0) return [];
  if (driving) {
    const still = Math.abs(truck.v) < 1, out: Act | undefined = still ? { label: 'Get out', tap: exit } : undefined, d = Math.hypot(truck.pos.x - GATE.x, truck.pos.z - GATE.z);
    if (d < 18 && !world.gateTarget) return [gateBtn(), out];
    if (still && rig.canHitch(truck.pos, truck.yaw)) return [{ label: 'Hook up the trailer', tap: hitch }, out];
    if (still && rig.tr.hitched && J.dumpTime(job) && job.trailerDirt > 0 && rig.tail.distanceTo(DUMP) < 26) return [{ label: 'Tip the trailer', tap: tipIt }, out];
    if (still && rig.bend(truck.yaw) > TOW.jack * 0.5) return [out, { label: 'Straighten the trailer out', tap: unjack }];
    return [out];
  }
  if (riding) return machineActs();
  if (saw) return [{ label: 'Hold to lift the saw', line: saw.h, hold: () => { saw!.lift = true; } }];
  if (level) { const L = level; return [{ label: 'Lock it in', tap: () => lockPost(L.i) }]; }
  if (pushing) return [barrowAct(), { label: 'Set the barrow down', tap: () => { pushing = false; save(); } }];
  if (carry) return carryActs();
  if (near(BOARD.x, BOARD.z, 2.6) && job.phase === 'offer' && !fix) return [{ label: 'Read the job board', tap: boardSheet }];
  if (near(BOARD.x, BOARD.z, 2.6) && job.phase === 'active' && J.dumpTime(job)) return [{ label: 'Punch out', tap: () => J.dumped(job) ? punchOut() : sheet('Punch out?', '<p>The trailer still has a load on it.</p>', [['Go dump it'], ['Punch out anyway', punchOut]]) }];
  if (near(BUTTON.x, BUTTON.z, 3.2) || (!world.gateTarget && near(GATE.x, GATE.z, 6.5))) return [gateBtn()];
  const other = trucks.find(t => t !== truck && truckReach(t) < 2);
  const enter: Act | undefined = truckReach() < 2 ? { label: 'Drive the truck', tap: enterTruck } : other ? { label: `Take ${other.spec.name}`, tap: () => {
    if (MAT_KEYS.some(m => job.bed[m] > 0)) return toast('Your load is on the other truck. Unload it first.', 'bad');
    if (rig.cur.hitched) return toast('The trailer is hooked to the other truck.', 'bad');
    truck = other; enterTruck(); toast(other.spec.note, '', 5000);
  } } : undefined;
  if (fix) return fixActs(enter);
  if (job.phase !== 'active') return [enter];
  if (nearV(YARDGUY, 3.8) && !job.stoneBought) return [{ label: 'Talk to the yard guy', tap: stoneSheet }];
  // the crates at the back of Van Duzen's
  if (J.dumpTime(job)) {
    const close = rig.cur.pos.distanceTo(DUMP) < 40, far = say('Bring the trailer closer', 'Too far to carry. Pull the trailer onto the pad.');
    if (near(CRATES.wood.x, CRATES.wood.z + 6.2, 3.4) && (job.scraps === 'trailer' || job.oldWood === 'trailer')) return [close ? { label: job.oldWood === 'trailer' ? 'Throw the old fence in' : 'Throw the scraps in', tap: () => { J.tossScraps(job); J.tossOld(job); work = 0.4; sound.burst(700, 0.25); save(); } } : far];
    const pi = job.old.findIndex(o => o.at === 'trailer');
    if (near(CRATES.stone.x, CRATES.stone.z + 6.2, 3.4) && pi >= 0) { const o = job.old[pi], smash = J.isBig(pi) && o.hits < SLEDGE_HITS; return [close ? { label: smash ? `Swing the sledge, ${o.hits} of ${SLEDGE_HITS}` : 'Toss a plug in', tap: () => { work = 0.5; J.tossPlug(job) === 'smash' ? sound.burst(1900, 0.09, 1) : sound.burst(80, 0.35, 1); save(); } } : far]; }
  }
  // gear
  const tail = rig.tail;
  const atRamps = nearV(tail, 3), ready = rig.mm.k >= 1;
  const mAct: Act | undefined = rig.mm.on ? (atRamps && ready ? { label: 'Back the Mammoth off', tap: () => { rig.unloadMachine(); sound.burst(160, 0.5, 0.8); save(); } } : undefined) : ready && nearV(rig.mm.pos, 2.3) ? { label: 'Run the Mammoth', tap: mount } : undefined;
  const bAct: Act | undefined = rig.wb.on ? (atRamps ? { label: 'Take the wheelbarrow off', tap: () => { rig.wb.on = false; pushing = true; sound.burst(500, 0.15); } } : undefined) : nearV(rig.wb.pos, 1.9) ? { label: 'Grab the wheelbarrow', tap: () => { pushing = true; sound.burst(500, 0.1); } } : undefined;
  if (mAct || bAct) return bAct && mAct ? [bAct, mAct] : [bAct ?? mAct, enter];
  // the old fence comes down before anything else
  if (JOB.own && !driving && !J.staked(job) && J.stageOf(job) === 'Stake') { // your own fence: the stakes go wherever you are standing
    const bad = inYard(pos.x, pos.z) ? 'Not in the yard. Take it out the gate.' : Math.abs(pos.z) < 7.5 ? 'Not on the road.' : '', k = job.stakes.findIndex(st => !st), hit = () => { work = 0.4; sound.burst(240, 0.12, 1); };
    if (k === 0) return [{ label: 'Drive the first stake here', tap: () => { if (bad) return toast(bad, 'bad'); J.stake(job, 0, [pos.x, pos.z], 0); setStakes(job.stakes); hit(); toast(`Gate post goes here. Walk ${JOB.runs[0]} ft the way you want it to run.`, 'good', 5000); save(); } }, enter];
    const p0 = job.stakes[k - 1]!, a = new THREE.Vector3(p0[0], 0, p0[1]), ft = JOB.runs[k - 1], d = flat(pos, a) / FT, ok = Math.abs(d - ft) <= 1.5, last = k === job.stakes.length - 1;
    return [{ label: ok ? `Drive the ${last ? 'end' : 'corner'} stake at ${ft} ft` : `Tape reads ${ftIn(d)}. This run is ${ft} ft`, tap: () => {
      if (!ok) return toast(d < ft ? 'Keep walking. The tape has more in it.' : 'Too far. Come back along the line.', 'bad'); if (bad) return toast(bad, 'bad');
      const b = a.clone().add(pos.clone().sub(a).setY(0).normalize().multiplyScalar(ft * FT));
      if (k > 1) { const q = job.stakes[k - 2]!, u = a.clone().sub(new THREE.Vector3(q[0], 0, q[1])).normalize(), w = b.clone().sub(a).normalize(); if (Math.abs(u.dot(w)) > 0.5) return toast('That corner is too sharp or too flat. Turn closer to square.', 'bad'); }
      J.stake(job, k, [b.x, b.z], 0); setStakes(job.stakes); hit();
      if (!last) { toast(`Corner is in. Now ${JOB.runs[k]} ft the next way.`, 'good', 5000); return save(); }
      JOB.pins = job.stakes.map(st => [st![0], st![1]] as [number, number]); job.spec = { ...job.spec, pins: JOB.pins }; setPins(JOB.pins, JOB.runs, 0); setStakes(job.stakes); ownSite(); world.setJob(); const q = along(JOB.runs[0] * 0.5, -7); crew.setTarget(q.x, q.z); toast('String is up. The stone trailer is on its way.', 'good', 5000); save(); } }, enter];
  }
  // end stakes first: on the survey pins, or at the ends of the old fence
  const sk = job.phase === 'active' && !driving ? job.stakes.findIndex((st, k) => !st && flat(pos, PIN.pts[k]) < 3) : -1;
  if (sk >= 0) { const e = flat(pos, PIN.pts[sk]), inch = Math.round(e / 0.0254), what = JOB.oldPosts.length ? 'old end post' : 'pin';
    return [{ label: inch < 2 ? `Drive the stake, right on the ${what}` : `Drive the stake, ${inch} in off the ${what}`, tap: () => { J.stake(job, sk, [pos.x, pos.z], e); setStakes(job.stakes); work = 0.4; sound.burst(240, 0.12, 1); if (J.staked(job)) toast(`String is up. It tapes out at ${JOB.actualFt} ft${job.planFt !== JOB.actualFt ? `, not ${job.planFt}` : ''}.`, job.planFt !== JOB.actualFt ? 'bad' : 'good', 6000); save(); } }, enter]; }
  const lp = local(pos, PIN), ti = job.phase === 'active' && Math.abs(lp.off) < 2.3 ? J.tearAt(job, lp.ft) : -1;
  if (ti >= 0) return [{ label: job.tear[ti] ? 'Keep tearing it out' : 'Hold to tear out the old fence', hold: dt => { work = 0.2; digSound -= dt; if (digSound < 0) { digSound = 0.45; sound.burst(500, 0.2, 0.8); } if (J.tearOut(job, ti, dt / 3.5)) { sound.burst(120, 0.5, 1); toast(J.torn(job) ? 'Old fence is down. Throw it in the dump trailer.' : 'That stretch is down.', 'good'); save(); } } }, enter];
  if (job.oldWood === 'lawn' && near(SCRAP.x, SCRAP.z, 3)) return [rig.tr.pos.distanceTo(SITE) < 45 ? { label: 'Throw the old fence in the trailer', tap: () => { J.loadOld(job); sound.burst(600, 0.3); toast('Old fence is loaded.', 'good'); save(); } } : say('Trailer is too far away', 'The old fence goes in the dump trailer. Bring it to the site.')];
  // build day: tools live in the build trailer
  if (job.day === 2 && !job.comp && nearV(rig.beside(0, 1.9), 2.6)) return rig.bt.pos.distanceTo(SITE) < 45 ? [{ label: 'Set up the compressor and saw', tap: () => { J.setUp(job); sound.burst(300, 0.3, 0.8); toast('Compressor is running. Measure a bay before you cut.', 'good', 5000); save(); if (J.needsNails(job)) nailSheet(); } }, enter] : [enter];
  if (job.comp) {
    const c = rig.comp.position, w = rig.saw.position, n = job.sections.length;
    if (near(c.x, c.z, 1.9)) return gun ? [{ label: 'Hang up the nailer', tap: () => { gun = false; sound.burst(900, 0.08); } }] : [{ label: 'Grab the nailer and hose', tap: () => { gun = true; sound.burst(900, 0.1); } }, { label: 'Pack up the tools', tap: () => { J.packUp(job); sound.burst(300, 0.3, 0.8); save(); } }];
    if (near(w.x, w.z, 2.1)) return [job.cut >= n ? say('Everything is cut', 'All the rails are cut. Go nail them up.') : !job.measured ? say('Measure first', 'Measure a bay before you cut anything.') : !job.cut ? { label: 'Cut the rails', tap: cutSheet } : { label: 'Hold to cut the rest', hold: cutHold }];
  }
  // tailgate: everything comes off here
  const back = truck.fwd.multiplyScalar(-3.9).add(truck.pos), atTail = rig.cur.hitched ? truckReach() < 2 : near(back.x, back.z, 1.5), full = MAT_KEYS.some(m => job.bed[m] > 0);
  { const w = J.nextCarry(job), L = w && J.canCarry(job, w) && nearV(pileAt(w), job.ground[w === 'rail' ? 'rails' : 'boards'] > 0 ? 3.4 : 2.9) ? w : null; // chain link: everything walks over from the pile, or straight off the truck
    if (L && truckAt(SITE, 40)) return [{ label: L === 'rail' ? 'Shoulder a length of top rail' : 'Shoulder a roll of mesh', tap: () => { dropCarry(); carry = L; sound.burst(1400, 0.12, 0.6); } }, atTail && full ? { label: 'Hold to unload', hold: dt => moveHold(() => J.unload(job, 'site'), dt) } : enter]; }
  if (atTail && full && truckAt(SITE, 34)) return [enter, { label: 'Hold to unload', hold: dt => moveHold(() => J.unload(job, 'site'), dt) }];
  if (atTail && full && inYard(truck.pos.x, truck.pos.z)) return [enter, { label: 'Hold to unload', hold: dt => moveHold(() => J.unload(job, 'yard'), dt) }];
  for (const m of MAT_KEYS) if (near(PILES[m].x, PILES[m].z, 3.1)) {
    const need = J.remaining(job)[m], tag = `${MATS[m].name.split(',')[0]} ${job.bed[m]} of ${need}`;
    if (job.stock[m] === 0) return [job.bed[m] >= need && need > 0 ? say('That is all you need', 'The pile is empty, but you have what this job takes.') : { label: job.order ? 'More is coming' : 'Spoken for, order yours', tap: () => orderSheet() }, job.bed[m] ? { label: 'Put some back', hold: dt => loadHold(m, -1, dt) } : undefined];
    if (!truckAt(PILES[m], 21)) return [say('Bring the truck closer', 'Too far to carry. Pull the truck up beside the piles.')];
    return [{ label: `Load ${tag}`, hold: dt => loadHold(m, 1, dt) }, job.bed[m] ? { label: 'Put some back', hold: dt => loadHold(m, -1, dt) } : undefined];
  }
  if (!job.laidOut) return J.staked(job) && flat(pos, along(0)) < 3.2 ? [{ label: 'Pull the tape', tap: layoutSheet }] : [enter];
  if (!J.marked(job)) { const q = local(pos); if (Math.abs(q.off) < 1.6) { // walk the string and spray each post
    const i = job.marks.map((m, k) => k).filter(k => job.marks[k] === null).sort((a, b) => Math.abs(q.ft - postFt(a)) - Math.abs(q.ft - postFt(b)))[0], err = (q.ft - postFt(i)) * 12, n = Math.round(Math.abs(err));
    return [{ label: n < 1 ? 'Spray the mark, dead on' : n < 36 ? `Spray the mark, ${n} in ${err > 0 ? 'long' : 'short'}` : `Post ${i + 1} goes at ${ftIn(postFt(i))}. You are at ${ftIn(q.ft)}`, tap: () => { if (J.spray(job, i, err)) { sound.burst(3200, 0.25, 0.5); if (J.marked(job)) toast('Every post is marked. Dig on the paint.', 'good'); else if (n > 3) toast(`${n} in off. It will do.`, '', 2500); } else { sound.tone([200, 150]); toast(`${n} in off. That bay would not take a rail. Spray it again.`, 'bad', 4500); } save(); } }, enter]; } }
  const op = job.day === 1 && !B.has(prof, 'mammoth') ? job.old.findIndex((o, i) => o.at === 'ground' && flat(pos, oldAt(i)) < 2) : -1; // no machine: dig around the plug and pry it out
  if (op >= 0) return [rig.tr.pos.distanceTo(SITE) < 45 ? { label: job.old[op].pulled ? 'Keep prying it out' : 'Hold to dig the old post out', hold: dt => { work = 0.2; digSound -= dt; if (digSound < 0) { digSound = 0.4; sound.burst(260, 0.14, 0.8); } if (J.pull(job, op, dt / 7, true)) { sound.burst(70, 0.4, 1); toast(J.isBig(op) ? 'That corner plug is a monster. It gets the sledge at the dump.' : 'Out it comes, and into the dump trailer.', 'good', 3500); save(); } } } : say('Trailer is too far away', 'The plugs go in the dump trailer. Bring it to the site.'), enter];
  const bent = job.day === 1 && !riding ? job.holes.findIndex((h, i) => h.set && !J.isPlumb(h.lean) && flat(pos, fence.at[i]) < 1.6) : -1;
  if (bent >= 0) return [{ label: 'Straighten this post', tap: () => { J.straighten(job, bent); fence.sync(job); work = 0.5; sound.tone([660, 880], 0.07); toast('Plumb.', 'good', 1200); save(); } }, enter];
  const site = truckAt(SITE, 40), noTruck = say('Truck is too far away', 'Tools and material are on the truck. Bring it to the site.');
  // nearest post that still needs work
  const open = job.holes.map((h, i) => ({ h, i, d: flat(pos, fence.at[i]) })).filter(o => !o.h.set && job.marks[o.i] != null && o.d < 1.9).sort((a, b) => a.d - b.d)[0];
  if (open) {
    if (!site) return [noTruck];
    const { h, i } = open, need = say(h.depth >= DIG.frost ? 'Set the post' : 'Set it shallow', 'Bring a wheelbarrow of mixed concrete from the stone trailer.');
    if (digI === i && h.depth < DIG.max) { const k = digAct(i, false, h.depth < DIG.frost ? 'Digging, stop in the green' : 'Let go'); return input.held.a2 ? [undefined, k] : [k]; }
    if (h.depth >= DIG.frost) return [need];
    return h.depth >= DIG.minSet ? [digAct(i, false, `Keep digging, ${Math.floor(h.depth)} in`), need] : [digAct(i, false, i === JOB.gasLinePost ? 'Hand dig, gas line here' : 'Hand dig, the slow way')];
  }
  if (job.holes.every(h => h.set)) {
    const s = job.sections.map((p, i) => ({ p, i, d: flat(pos, fence.sectionMid(i)) })).filter(o => o.p < 1 && o.d < 3.2).sort((a, b) => a.d - b.d)[0];
    if (s) {
      if (job.day === 1) return [say('Concrete has to set', 'It gets built tomorrow. Clean up the dirt, dump and punch out.')];
      if (!site) return [noTruck];
      if (J.isChain()) return J.canBuild(job, s.i) ? [{ label: 'Hold to tie the mesh', hold: dt => buildHold(s.i, dt) }] : job.pool?.gap === null && J.nextCarry(job) === null ? [{ label: 'Set the height', tap: heightSheet }] : [J.nextCarry(job) === 'rail' ? say('Rail goes up first', 'Shoulder a length of top rail from the pile or the truck and walk it over.') : say('Mesh goes up first', 'Shoulder a roll of mesh from the pile or the truck and hook it on the post.'), enter];
      if (!job.comp) return [say('No air yet', 'Set up the compressor and saw at the build trailer.')];
      if (!job.measured && !job.cut) return [{ label: 'Measure the bay', tap: () => { job.measured = true; sound.burst(1200, 0.05); toast(`${J.inText(J.bayIn(job))} post to post. Cut the rails at the saw.`, 'good', 7000); save(); } }];
      if (job.pool?.gap === null && job.cut) return [{ label: 'Set the height', tap: heightSheet }];
      if (J.isBoard() && s.p >= 0.5 && J.rowCap(job) < 1) return [say('Back row is up here', 'The front row waits until the back row is up from end to end.'), enter];
      if (gun && J.isPicket() && J.canBuild(job, s.i)) return !J.railsUp(job, s.i) ? [{ label: 'Hold to nail the rails', hold: dt => buildHold(s.i, dt, PICKET.rails - s.p) }] : job.spacer === undefined ? [{ label: 'Pick the spacer', tap: spacerSheet }] : [{ label: 'Nail when it sits flat', beat: Math.sin(rock * PICKET.rock), tap: () => nailTap(s.i) }];
      if (J.canBuild(job, s.i)) return [gun ? { label: J.isBoard() ? s.p < 0.5 ? 'Hold to nail the back row' : 'Hold to nail the front row' : 'Hold to build', hold: dt => buildHold(s.i, dt) } : say('No nailer', 'Grab the nailer and hose at the compressor.')];
      return job.sections.filter((p, k) => k !== s.i && p > 0).length >= job.cut ? [say('Nothing cut for this bay', 'Cut the rails at the saw first.')] : [{ label: 'Out of material', tap: outOf }];
    }
    if (J.needsTrim(job) && flat(pos, along(postFt(1))) < 2.4) return !site ? [noTruck] : [{ label: 'Run the saw along the tops', tap: startSaw }, enter];
    const sc = job.sections.every(p => p >= 1) ? (job.scuffs ?? []).findIndex(f => flat(pos, along(f)) < 2) : -1;
    if (sc >= 0) return [{ label: 'Touch up the scratch', tap: () => { J.dab(job, sc); work = 0.4; sound.burst(3200, 0.25, 0.4); const n = job.scuffs!.length; toast(n ? `Painted. ${n} more.` : 'Good as new.', 'good', 2000); save(); } }, enter];
    const gp = along(JOB.gateFt / 2);
    if (near(gp.x, gp.z, 2.6) && job.sections.every(p => p >= 1) && !J.needsTrim(job)) {
      if (job.gateGap === null) return !site ? [noTruck] : [{ label: 'Hang the gate', tap: () => J.have(job, 'gate') ? gateSheet() : outOf() }];
      if (job.pool && !job.pool.passed && !job.walked) return [{ label: 'Check the gate', tap: () => job.pool!.latch === null ? latchSheet() : springSheet() }];
      return [{ label: gateSwing ? 'Close it' : 'Try the gate', tap: () => { gateSwing = gateSwing ? 0 : 1; sound.burst(1800, 0.08, 0.3); } }];
    }
  }
  if (job.scraps === 'lawn' && near(SCRAP.x, SCRAP.z, 3)) return [J.isChain() ? truckAt(SITE, 40) ? { label: 'Throw the pipe ends in the pickup', tap: () => { J.loadScraps(job); sound.burst(1600, 0.3); toast('Site is clean. The ends go home for scrap.', 'good'); save(); } } : say('Truck is too far away', 'The pipe ends go in the pickup.') : rig.cur.pos.distanceTo(SITE) < 45 ? { label: 'Throw the scraps in the trailer', tap: () => { J.loadScraps(job); sound.burst(600, 0.3); toast('Site is clean.', 'good'); save(); } } : say('Trailer is too far away', 'Scraps go in the trailer. Bring it to the site.')];
  if (J.stageOf(job) === 'Inspect' && near(CUSTOMER.x, CUSTOMER.z, 2.6)) return job.pool && !job.pool.passed ? [{ label: 'Call the inspector over', tap: inspectorSheet }] : [{ label: JOB.own ? 'Stand back and look it over' : 'Walk it with the customer', tap: () => job.scraps !== 'lawn' && J.dirtLeft(job) + job.barrow <= DIRT.leave ? walkIt() : sheet('Done already?', '<p>There is still a mess on the lawn.</p>', [['Go clean up'], ['Call it done', walkIt]]) }];
  return [enter];
}
// ---------- chain link ----------
/** Where the thing on your shoulder goes: the middle of the next length of rail, or the post the next roll starts from. */
const carrySpot = (w: 'rail' | 'mesh') => { const r = J.railsAlong(JOB.actualFt)[job.topRail], k = J.rollsAlong()[job.mesh.length]; return w === 'rail' ? r ? along((r.from + r.to) / 2) : SITE : k ? along(postFt(k.a + 1)) : SITE; };
/** Where that is right now: on the lawn, or still on the back of the truck. */
const pileAt = (w: 'rail' | 'mesh') => job.ground[w === 'rail' ? 'rails' : 'boards'] > 0 ? DROP : truck.fwd.multiplyScalar(-3.9).add(truck.pos);
function carryActs(): [Act?, Act?] {
  const down: Act = { label: carry === 'rail' ? 'Put the rail back' : 'Put the roll back', tap: () => { dropCarry(); sound.burst(500, 0.15); } }, q = local(pos);
  if (carry === 'rail') { const r = J.railsAlong(JOB.actualFt)[job.topRail]; if (!r || Math.abs(q.off) > 2 || q.ft < r.from - 1 || q.ft > r.to + 1) return [undefined, down];
    return [{ label: r.cut ? `Hold to cut it at ${ftIn(r.to - r.from)} and slide it on` : 'Hold to slide the rail on', hold: dt => { work = 0.2; slide += dt * SPEED.tie; digSound -= dt; if (digSound < 0) { digSound = 0.25; sound.burst(r.cut && slide < 0.9 ? 2600 : 1100, 0.12, 0.5); } if (slide > (r.cut ? 1.9 : 1)) { J.layRail(job); dropCarry(); fence.sync(job); sound.tone([520, 390], 0.06); const n = J.railsAlong(JOB.actualFt).length - job.topRail; toast(n ? `On. ${n} more to go.` : 'Top rail is up, end to end.', 'good', 2200); save(); } } }, down]; }
  const k = J.rollsAlong()[job.mesh.length]; if (!k) return [undefined, down]; const from = postFt(k.a + 1), to = postFt(k.b + 1);
  if (hook < 0) return [flat(pos, along(from)) < 2.2 ? { label: 'Hook the mesh on this post', tap: () => { hook = from; reel = from; tug = 0; sound.burst(1800, 0.1, 0.7); toast('Hooked. Walk it out along the line.', 'good', 2500); } } : undefined, down];
  if (reel < to - 0.01) return [undefined, down];
  return [flat(pos, along(to)) < 3 ? { label: tug < CHAIN.lo ? 'Hold to stretch it, stop in the green' : 'Let go', pull: tug, hold: dt => { work = 0.2; tug = Math.min(CHAIN.max, tug + dt * CHAIN.crank); digSound -= dt; if (digSound < 0) { digSound = 0.22; sound.tone([200 + tug * 260], 0.04, 'square'); } if (tug >= CHAIN.max) pinMesh(); } } : undefined, down];
}
/** Let go of the stretcher: that is how tight it stays. */
function pinMesh() { const over = tug > CHAIN.hi; J.hangMesh(job, tug); dropCarry(); fence.sync(job); sound.tone(over ? [200, 150] : [523, 659], 0.1); toast(over ? 'Too tight. That pulled the post over a bit.' : 'Tight as a drum. Tie it off.', over ? 'bad' : 'good', 3000); save(); }
/** The roll comes off as you walk. */
function unroll() { if (carry !== 'mesh' || hook < 0) return; const k = J.rollsAlong()[job.mesh.length]; if (!k) return dropCarry(); const to = postFt(k.b + 1), q = local(pos); if (Math.abs(q.off) < 2.6 && q.ft > reel && q.ft < to + 3) reel = q.ft > to - 3 ? to : q.ft; fence.live = { from: hook, to: reel, pull: tug }; }
/** The next thing to do on a chain link fence. */
function chainGoal(back: { text: string; at: THREE.Vector3 | null }): { text: string; at: THREE.Vector3 | null } {
  if (driving) return { text: 'Park and get out', at: null };
  const k = J.rollsAlong()[job.mesh.length], rails = J.railsAlong(JOB.actualFt).length - job.topRail;
  if (carry === 'rail') return { text: 'Walk it to the line and slide it on', at: carrySpot('rail') };
  if (carry) return hook < 0 ? { text: 'Hook the end of the mesh on the post', at: carrySpot('mesh') } : reel < postFt(k.b + 1) - 0.01 ? { text: 'Walk the mesh out to the next marked post', at: along(postFt(k.b + 1)) } : { text: 'Stretch it tight, but not too tight', at: along(postFt(k.b + 1)) };
  const open = job.sections.flatMap((p, i) => p < 1 && J.canBuild(job, i) ? [i] : []), tie = open.length ? { text: `Tie the mesh. ${job.sections.filter(p => p < 1).length} sections left`, at: fence.sectionMid(open.sort((a, b) => flat(pos, fence.sectionMid(a)) - flat(pos, fence.sectionMid(b)))[0]) } : null, w = J.nextCarry(job);
  if (!w) return tie ?? (job.pool?.gap === null ? { text: 'Set how high the fence sits off the ground', at: fence.sectionMid(0) } : back);
  const from = pileAt(w), off = from === DROP ? 'the pile' : 'the truck';
  return !J.canCarry(job, w) ? tie ?? back : w === 'rail' ? { text: `Carry the top rail over from ${off}. ${rails} to go`, at: from } : { text: `Carry a roll of mesh over from ${off}. ${J.rollsAlong().length - job.mesh.length} to go`, at: from };
}
/** Where the trouble is, and what you can do about it from here. */
const fixSpot = (f: F.Fix) => f.step === 'finish' && f.kind === 'section' ? SCRAP : f.kind === 'section' ? fence.sectionMid(F.FIX.at) : f.kind === 'gate' ? along(f.step === 'work' ? 0 : JOB.gateFt / 2) : along(postFt(F.FIX.at));
function fixActs(enter?: Act): [Act?, Act?] {
  const f = fix!, K = F.FIXES[f.kind], noise = (dt: number, hz: number, gap: number) => { work = 0.2; digSound -= dt; if (digSound < 0) { digSound = gap; sound.burst(hz, 0.15, 0.7); } };
  if (f.step === 'kit') return near(PILES.posts.x, PILES.posts.z, 3.8) ? [inYard(truck.pos.x, truck.pos.z) ? { label: `Load ${K.kit}`, tap: () => { f.step = 'clear'; f.cost = T.kitCost(prof, truck.spec.id, K.cost); B.post(prof, `Material, ${K.name.toLowerCase()}`, -f.cost, f.id); work = 0.5; sound.burst(600, 0.25); toast('That is all you need. Head over there.', 'good'); save(); } } : say('Bring the truck back', 'Your truck is not in the yard.')] : [enter];
  const at = fixSpot(f), h = job.holes[F.FIX.at]; if (flat(pos, at) > 2.6) return [enter]; if (!truckAt(SITE, 40)) return [say('Truck is too far away', 'Your tools are on the truck. Bring it to the house.')];
  if (f.step === 'clear') return [{ label: K.clear, hold: dt => { noise(dt, 500, 0.4); if (F.clearIt(f, job, dt)) { fence.sync(job); sound.burst(120, 0.4, 1); save(); } } }];
  if (f.step === 'finish') return f.kind === 'gate' ? [{ label: 'Hang the gate', tap: gateSheet }] : [{ label: 'Throw the scraps on the truck', tap: () => { job.scraps = 'none'; sound.burst(600, 0.3); fixDone(); } }];
  if (f.kind === 'gate') return [{ label: 'Plumb the hinge post', tap: () => { level = { i: 0, t: 0 }; } }];
  if (f.kind === 'section') return [{ label: 'Hold to build the bay', hold: dt => { noise(dt, 1500, 0.35); job.sections[F.FIX.at] = Math.min(1, job.sections[F.FIX.at] + dt / F.FIX.build * B.skillMult(prof, 'build')); if (job.sections[F.FIX.at] >= 1) { f.step = 'finish'; toast('Solid. Pick up the scraps.', 'good'); save(); } } }];
  const dig: Act = { label: h.depth < DIG.frost ? `${h.depth > 13 ? 'Keep digging' : 'Hold to dig it out'}, ${Math.floor(h.depth)} in` : 'Let go', gauge: h.depth, hold: dt => { digI = F.FIX.at; noise(dt, 420, 0.4); h.depth = Math.min(DIG.max, h.depth + DIG.hand * dt); } }, set: Act = { label: h.depth >= DIG.frost ? 'Set the new post' : 'Set it shallow', tap: () => { level = { i: F.FIX.at, t: 0 }; } };
  if (digI === F.FIX.at) return input.held.a2 ? [undefined, dig] : [dig]; return h.depth >= DIG.frost ? [set] : h.depth >= DIG.minSet ? [dig, set] : [dig];
}
function fixLock(i: number) { const lean = Math.sin(level!.t * 2.6), h = job.holes[i], f = fix!; level = null; h.lean = lean; h.set = true; fence.sync(job); sound.tone(J.isPlumb(lean) ? [660, 880] : [200], 0.07); if (f.kind === 'gate') { f.step = 'finish'; toast(J.isPlumb(lean) ? 'Plumb. Hang the gate.' : 'That is leaning, but it is braced now. Hang the gate.', J.isPlumb(lean) ? 'good' : 'bad'); save(); } else fixDone(); }
function fixGoal(): { text: string; at: THREE.Vector3 | null } {
  const f = fix!, K = F.FIXES[f.kind], home = inYard(truck.pos.x, truck.pos.z);
  if (f.step === 'kit') return home ? { text: driving ? `Get out and load ${K.kit}` : `Load ${K.kit}`, at: PILES.posts } : { text: driving ? 'Back to the yard for material' : 'Get in the truck', at: driving ? new THREE.Vector3(GATE.x, 0, GATE.z) : truck.pos };
  if (!truckAt(SITE, 40)) return !driving ? { text: 'Get in the truck', at: truck.pos } : home ? { text: 'Out through the gate, turn left', at: new THREE.Vector3(GATE.x, 0, GATE.z) } : { text: `Drive to ${f.customer}, ${f.address}`, at: new THREE.Vector3(166 + lot.dx, 0, -20) };
  return driving ? { text: 'Park and get out', at: null } : { text: f.step === 'clear' ? K.todo : f.step === 'finish' ? (f.kind === 'gate' ? 'Hang the gate' : 'Pick up the scraps') : f.kind === 'gate' ? 'Plumb the hinge post' : f.kind === 'post' ? 'Dig it to 48 in and set the new post' : 'Build the bay', at: fixSpot(f) };
}
const EMPTY = J.emptyBed();
let gateSwing = 0, digI = -1; // digI: the hole being dug right now, until the button comes up
// ---------- cedar ----------
function nailSheet() {
  const d = B.deal(prof, JOB.id); if (d?.nails) { job.nails = d.nails; return save(); } // the box is already paid for
  const note: Record<Nails, string> = { plain: 'They rust, and the cedar goes black around them', dipped: 'They hold up fine in cedar', stainless: 'Never a mark. A fussy customer will notice' };
  sheet('What nails?', '<p>This one is cedar. What goes in the nailer?</p>', (Object.keys(NAILS) as Nails[]).map((n): Btn => [`${NAILS[n].name}, ${money(NAILS[n].cost)}`, () => { job.nails = n; if (d) d.nails = n; B.post(prof, `${NAILS[n].name} nails`, -NAILS[n].cost, JOB.id); sound.burst(900, 0.1); toast(`${note[n]}.`, n === 'plain' ? 'bad' : 'good', 5000); save(); }]), true);
}
// ---------- picket ----------
const inQ = (n: number) => { const w = Math.floor(n), q = Math.round((n - w) * 4); return `${w}${q ? ` ${['', '1/4', '1/2', '3/4'][q]}` : ''} in`; };
function spacerSheet() {
  sheet('Cut a spacer block', `<p>The bay is ${J.inText(J.bayIn(job))} post to post. ${PER.boards} pickets go in it, each ${inQ(PICKET.wide)} wide, with a gap at both posts. That makes ${PER.boards + 1} gaps.</p><p>How wide is the block?</p>`, J.spacerChoices(job).map((n): Btn => [inQ(n), () => { job.spacer = n; const off = n !== J.spacerFor(job), end = J.lastGap(job, n); sound.burst(2400, 0.3, 0.7); toast(off ? end > 0 ? `That leaves ${inQ(end)} at the far post. It will show.` : 'Too wide. The last picket is jammed on the post.' : 'That fills the bay even. Nail away.', off ? 'bad' : 'good', 5000); save(); }]), true);
}
function nailTap(i: number) {
  if (nailT > 0) return; nailT = PICKET.next; const r = Math.sin(rock * PICKET.rock), ok = J.sitsFlat(r); if (!J.nailPickets(job, i, r, hands[0].onSite && J.onIt(job, 'feed') ? 2 : 1)) return; work = 0.3; fence.sync(job);
  ok ? sound.burst(1500, 0.06, 0.8) : sound.tone([190], 0.1, 'sawtooth'); if (!ok) toast('That one went on crooked.', 'bad', 1400); if (job.sections[i] >= 1) { sound.tone([523, 659], 0.06); save(); }
}
// ---------- board on board ----------
/** Down the whole line in one go, with the blade on the chalk line. */
function startSaw() { saw = { ft: postFt(1), h: 0.5, v: 0, off: 0, lift: false, dips: [] }; camYaw = yawAlong(postFt(1)) - 0.5; sound.burst(2400, 0.4, 0.8); }
const yawAlong = (ft: number) => { const a = along(ft), b = along(ft + 0.5); return Math.atan2(b.x - a.x, b.z - a.z); };
function runSaw(dt: number) {
  const s = saw!, end = postFt(job.holes.length - 1), on = J.steerSaw(s, s.lift, dt); s.lift = false; s.ft = Math.min(end, s.ft + TRIM.walk * dt);
  if (on) s.off = 0; else { s.off += dt; if (s.off > TRIM.slip) { s.off = -0.7; s.dips.push(s.ft); sound.tone([190], 0.12, 'sawtooth'); } }
  digSound -= dt; if (digSound < 0) { digSound = 0.16; sound.burst(on ? 2500 : 1500, 0.15, 0.5); }
  const to = along(s.ft, TRIM.side), want = yawAlong(Math.min(s.ft, end - 0.6)), turn = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * Math.min(1, dt * k); pos.lerp(to, Math.min(1, dt * 9)); yaw = turn(yaw, want, 8); camYaw = turn(camYaw, want - 0.5, 1.5);
  phase += dt * 4; swing(me, phase, 0.3); me.arms[0].rotation.x = me.arms[1].rotation.x = -1.5 - (s.h - 0.5) * 0.5; me.root.position.copy(pos); me.root.rotation.y = yaw; fence.cut = s.ft;
  if (s.ft >= end) { const n = s.dips.length; J.trimTops(job, s.dips); saw = null; fence.cut = null; fence.sync(job); sound.tone(n ? [330, 294] : [523, 659, 784]); toast(n ? `Tops are cut, with ${n} dip${n > 1 ? 's' : ''} in the line.` : 'Dead straight from end to end.', n ? '' : 'good', 3500); save(); }
}
function enterTruck() { driving = true; level = null; camYaw = truck.yaw; sound.burst(200, 0.15, 0.6); save(); }
function exit() {
  driving = false; truck.v = 0; const d = truck.door, o = truck.pos.clone().multiplyScalar(2).sub(d); pos.copy([d, o].find(p => !hitsPerson(p.x, p.z)) ?? d); yaw = truck.yaw; sound.burst(200, 0.15, 0.6); save();
}
function loadHold(m: Mat, dir: 1 | -1, dt: number) { loadTick -= dt; if (loadTick > 0) return; loadTick = 0.28 / T.loadRate(prof, truck.spec.id); if (J.load(job, m, dir)) { work = 0.3; sound.burst(m === 'bags' ? 300 : 900, 0.09); save(); } }
function moveHold(fn: () => Mat | null, dt: number) { loadTick -= dt; if (loadTick > 0) return; loadTick = 0.16 / T.loadRate(prof, truck.spec.id); const m = fn(); if (m) { work = 0.3; sound.burst(m === 'bags' ? 300 : 900, 0.09); save(); } }
function outOf() { job.order ? toast('That is on the delivery. Work on something else until it lands.') : orderSheet(); }
function digHold(i: number, dt: number, aug: boolean) {
  digI = i; work = 0.2; digSound -= dt; if (digSound < 0) { digSound = aug ? 0.09 : 0.4; sound.burst(aug ? 160 : 420, 0.12, 0.6); }
  const hit = J.dig(job, i, dt, aug); if (hit === 'rock') { sound.burst(2600, 0.3, 1); toast(`Rock at post ${i + 1}. Slow going from here.${JOB.own ? '' : ' There is a change order on the clipboard.'}`, 'bad', 6000); save(); }
  if (hit === 'gas') { input.clear(); digI = -1; sound.tone([880, 660, 880, 660], 0.2, 'square'); sheet('You hit the gas line', `<p>It was painted. Everybody off site until the gas company clears it.</p><p class="bad">${HOURS.gasHit} hours gone, and it comes off your score.</p>`, [['Back to work']]); save(); }
}
function lockPost(i: number) { if (fix) return fixLock(i); const lean = Math.sin(level!.t * 2.6); J.setPost(job, i, lean); level = null; fence.sync(job); J.isPlumb(lean) ? (sound.tone([660, 880], 0.07), toast('Plumb.', 'good', 1200)) : (sound.tone([200]), toast('That one is leaning. Set the barrow down and you can straighten it today.', 'bad', 3500)); save(); }
function buildHold(i: number, dt: number, most = 1) { const a = Math.floor(job.sections[i] * 19); J.build(job, i, Math.min(most, dt / (J.isChain() ? 2.6 : 3.2) * (J.isChain() ? SPEED.tie : SPEED.build) * (hands[0].onSite && J.onIt(job, 'feed') ? HELPER.build : 1))); work = 0.2; if (Math.floor(job.sections[i] * 19) !== a) J.isChain() ? sound.burst(2600, 0.03, 0.4) : sound.burst(1500, 0.05, 0.7); if (job.sections[i] >= 1) save(); }

// ---------- objective ----------
function goal(): { text: string; at: THREE.Vector3 | null } {
  if (fix) return fixGoal();
  const s = J.stageOf(job), v = (x: number, z: number) => new THREE.Vector3(x, 0, z), closest = (idx: number[], f: (i: number) => THREE.Vector3) => f(idx.sort((a, b) => flat(pos, f(a)) - flat(pos, f(b)))[0]);
  if (s === 'Brief') return { text: 'Check the job board on the sea can', at: BOARD };
  if (s === 'Stone') return { text: "Next door to Van Duzen's. See the yard guy about sand and stone", at: YARDGUY };
  const short = J.shortList(job, true), atYard = inYard(pos.x, pos.z), tail = rig.tail, inTruck = (t: string, at: THREE.Vector3) => driving ? { text: t, at } : { text: riding ? 'Step off and get in the truck' : 'Get in the truck', at: truck.pos };
  const grab = () => rig.wb.on ? { text: 'Take the wheelbarrow off the trailer', at: tail } : { text: 'Grab the wheelbarrow', at: rig.wb.pos };
  if (s === 'Load' || (job.laidOut && atYard && short.length && !job.walked)) {
    const here = short.filter(x => job.stock[x.mat] > 0);
    if (!here.length) return { text: job.order ? 'Wait for the delivery, then load it' : JOB.yardLumber ? `Yard is short on ${shortName(short[0].mat)}. Order it on the clipboard` : 'Lumber gets delivered. Order it to the site on the clipboard', at: null };
    const m = here[0].mat;
    const list = here.map(x => `${x.n} ${shortName(x.mat)}`).join(', '), rest = MAT_KEYS.some(k => job.ground[k] > 0 || (job.order?.mats[k] ?? 0) > 0) ? 'The rest is covered. ' : '';
    if (!truckAt(PILES[m], 21)) return inTruck(`${rest}Still need ${list} from the yard. Pull up beside the pile`, v(-111, PILES[m].z));
    return { text: driving ? `Get out and load ${list}` : `Load ${list}`, at: PILES[m] };
  }
  if (s === 'Dump') {
    if (job.comp) return gun ? { text: 'Hang up the nailer', at: rig.comp.position } : { text: 'Pack up the compressor and saw', at: rig.comp.position };
    const off = B.has(prof, 'mammoth') && !rig.mm.on ? { text: riding ? 'Drive the Mammoth up the ramps' : 'Load the Mammoth on the trailer', at: riding ? rig.behind(4.6) : rig.mm.pos } : !rig.wb.on ? (pushing ? { text: 'Load the wheelbarrow on the trailer', at: tail } : grab()) : null;
    if (J.dumped(job)) return off ?? (inYard(truck.pos.x, truck.pos.z) && !driving ? { text: 'Punch out at the sea can', at: BOARD } : inTruck('Take it all home and park in the yard', v(-134, -40)));
    if (rig.cur.pos.distanceTo(DUMP) > 40) return off ?? inTruck("Dump run. Van Duzen's is next door to the yard, at the back by the pond", DUMP);
    if (job.scraps === 'trailer' || job.oldWood === 'trailer') return { text: driving ? 'Get out. Wood goes in the wood crate' : 'Throw the wood in the wood crate', at: v(CRATES.wood.x, CRATES.wood.z + 6.2) };
    if (job.old.some(o => o.at === 'trailer')) return { text: driving ? 'Get out. Plugs go in the concrete crate' : 'Plugs go in the concrete crate', at: v(CRATES.stone.x, CRATES.stone.z + 6.2) };
    if (rig.mm.on || rig.wb.on) return { text: 'Get the Mammoth and the wheelbarrow off so you can tip', at: tail };
    return inTruck('Tip the dirt out', DUMP);
  }
  if (s === 'Hitch' && !rig.cur.hitched) return inTruck(`Back up to the ${job.day === 2 ? 'build' : 'dump'} trailer and hook on`, rig.coupler);
  if (JOB.own && !J.staked(job)) { if (s !== 'Stake') { /* still loading up */ } else if (inYard(truck.pos.x, truck.pos.z)) return driving ? { text: 'Out through the gate, then anywhere you like', at: v(GATE.x, GATE.z) } : { text: 'Get in the truck', at: truck.pos };
    else return driving ? { text: 'Park where you want the fence and get out', at: null } : job.stakes[0] ? { text: `Tape out ${JOB.runs[job.stakes.findIndex(st => !st) - 1]} ft and drive the next stake`, at: null } : { text: 'Drive the first stake where the gate post goes', at: null }; }
  if (JOB.own && J.staked(job) && !truckAt(SITE, 40) && !riding) return driving ? { text: 'Drive back to your fence', at: SITE } : { text: 'Get in the truck', at: truck.pos };
  if (!truckAt(SITE, 40) && !riding) { if (!driving) return { text: 'Get in the truck', at: truck.pos }; return inYard(truck.pos.x, truck.pos.z) ? { text: 'Out through the gate, turn left', at: v(GATE.x, GATE.z) } : { text: `Drive to ${JOB.customer}, ${JOB.address}`, at: v(166 + lot.dx, -20) }; }
  if (s === 'Stake') { const k = job.stakes.findIndex(st => !st); return driving ? { text: 'Park and get out', at: null } : { text: JOB.oldPosts.length ? 'The old fence is the line. Drive a stake at its end post' : (JOB.pins.length > 2 ? `A stake on every survey pin, corners too. ${job.stakes.filter(st => !st).length} left` : 'Find the survey pin and drive a stake on it'), at: PIN.pts[k] }; }
  if (s === 'Mark') { const i = job.marks.findIndex(m => m === null); return { text: `Spray post ${i + 1} at ${ftIn(postFt(i))}`, at: fence.at[i] ?? along(postFt(i)) }; }
  if (s === 'Hitch' || s === 'Layout') return { text: driving ? 'Park and get out' : 'Pull the tape from the front stake', at: along(0) };
  const idx = (f: (h: J.Hole) => boolean) => job.holes.flatMap((h, i) => f(h) ? [i] : []);
  const back = job.order?.to === 'site' ? { text: 'Delivery is on the way', at: DROP } : { text: `Short on ${shortName((J.shortList(job)[0] ?? { mat: 'bags' as Mat }).mat)}. Order it on the clipboard`, at: null };
  if (s === 'Tear') { const i = job.tear.findIndex(t => t < 1); return driving ? { text: 'Park and get out', at: null } : { text: `Tear out the old fence. ${job.tear.filter(t => t < 1).length} stretches left`, at: along((i + 0.5) * JOB.actualFt / 4, 0, PIN) }; }
  if (s === 'Dig') {
    if (driving) return { text: 'Park and get out', at: null };
    if (job.old.some(o => o.at === 'machine')) return { text: 'Drop the plug in the dump trailer', at: tail };
    if (B.has(prof, 'mammoth')) { if (rig.mm.on) return { text: 'Back the Mammoth off the trailer', at: tail }; if (!riding) return { text: 'Get on the Mammoth', at: rig.mm.pos }; }
    const old = job.old.flatMap((o, i) => o.at === 'ground' ? [i] : []);
    if (old.length) return { text: `${B.has(prof, 'mammoth') ? 'Pull the old posts' : 'Dig the old posts out by hand'}. ${old.length} left`, at: closest(old, oldAt) };
    const h = idx(h => !h.set && h.depth < DIG.minSet); return { text: `${B.has(prof, 'mammoth') ? 'Auger' : 'Hand dig'} to 48 in. ${h.length} holes left`, at: closest(h, i => fence.at[i]) };
  }
  const bucketGoal = () => { const d = idx(h => h.dirt > 0); return !job.bucket ? { text: 'Switch to the bucket', at: null } : job.scoop && (!d.length || job.scoop > BUCKET.holds - 0.02) ? { text: 'Dump the bucket in the trailer', at: tail } : d.length ? { text: `Scoop up the dirt. ${d.length} piles left`, at: closest(d, i => along(postFt(i), PILE)) } : { text: 'Step off the Mammoth', at: null }; };
  if (s === 'Set') {
    if (riding) return J.dirtLeft(job) > DIRT.leave ? job.bucket ? bucketGoal() : { text: 'Switch to the bucket and clean up, or step off and set posts', at: null } : { text: 'Park the Mammoth and step off', at: null };
    if (crew.state !== 'site') return { text: 'The stone trailer is on its way', at: crew.pos };
    if (!pushing) return grab();
    if (job.barrow) return { text: 'Dump the dirt in the trailer', at: tail };
    if (job.wet) return J.have(job, 'posts') ? { text: `Set and plumb. ${unset()} posts left`, at: closest(idx(h => !h.set), i => fence.at[i]) } : back;
    return J.batchSize(job) ? { text: 'Mix a batch at the stone trailer', at: crew.mixer } : job.stone < 1 ? { text: 'Out of sand and stone. See the mixer', at: crew.mixer } : J.onIt(job, 'set') ? { text: `${J.onIt(job, 'set')!.name} has the last of the posts`, at: null } : back;
  }
  if (s === 'Haul' && job.oldWood === 'lawn') return { text: 'Throw the old fence in the dump trailer', at: SCRAP };
  if (s === 'Haul' && (riding || (job.day === 1 && !rig.mm.on && B.has(prof, 'mammoth') && !pushing && !job.barrow && !J.onIt(job, 'dirt')))) return riding ? bucketGoal() : { text: 'Get on the Mammoth and use the bucket', at: rig.mm.pos };
  if (s === 'Haul') { const d = idx(h => h.dirt > 0); return !pushing ? (J.onIt(job, 'dirt') ? { ...grab(), text: `${J.onIt(job, 'dirt')!.name} is on the dirt. Grab the barrow to pitch in` } : grab()) : job.barrow > DIRT.barrow - 0.02 || !d.length ? { text: 'Run it up into the dump trailer', at: tail } : { text: `Shovel the dirt. ${d.length} piles left`, at: closest(d, i => along(postFt(i), PILE)) }; }
  if (s === 'Setup') return { text: driving ? 'Park and get out' : 'Set up the compressor and saw at the build trailer', at: rig.beside(0, 1.9) };
  if (s === 'Build' && J.isChain()) return chainGoal(back);
  if (s === 'Build' && job.comp) {
    const o = job.sections.flatMap((p, i) => p < 1 && J.canBuild(job, i) ? [i] : []), saw = rig.saw.position;
    if (!job.measured && !job.cut) return { text: 'Measure the first bay', at: fence.sectionMid(0) };
    if (!job.cut) return { text: 'Cut the rails at the saw', at: saw };
    const row = J.rowCap(job); if (o.length) return gun ? { text: `${J.isBoard() ? row < 1 ? 'Nail the back row, gaps and all' : 'Nail the front row over the gaps' : KINDS[JOB.kind ?? 'board'].nail}. ${job.sections.filter(p => p < row).length} sections left`, at: closest(o, i => fence.sectionMid(i)) } : { text: 'Grab the nailer and hose at the compressor', at: rig.comp.position };
    return job.cut < job.sections.length ? { text: 'Cut the rest at the saw', at: saw } : back;
  }
  if (s === 'Build' && job.pool?.gap === null && job.cut) return { text: 'Set how high the fence sits off the ground', at: fence.sectionMid(0) };
  if (s === 'Build') { const o = job.sections.flatMap((p, i) => p < 1 && J.canBuild(job, i) ? [i] : []); return o.length ? { text: `${KINDS[JOB.kind ?? 'board'].build}. ${job.sections.filter(p => p < 1).length} sections left`, at: closest(o, i => fence.sectionMid(i)) } : back; }
  if (s === 'Trim') return saw ? { text: 'Keep the saw on the chalk line', at: null } : { text: 'Trim the tops. Start at the gate post', at: along(postFt(1)) };
  if (s === 'Gate') return J.have(job, 'gate') ? { text: 'Hang the gate', at: along(2) } : back;
  if (s === 'Inspect' && job.scuffs?.length) return { text: `Touch up the scratches in the black. ${job.scuffs.length} left`, at: closest(job.scuffs.map((_, i) => i), i => along(job.scuffs![i])) };
  if (s === 'Inspect' && job.pool && !job.pool.passed && job.scraps !== 'lawn') return { text: 'Call the pool inspector over', at: CUSTOMER };
  return job.scraps === 'lawn' ? { text: J.isChain() ? 'Throw the pipe ends in the pickup' : 'Throw the scraps in the trailer', at: SCRAP } : { text: JOB.own ? 'Stand back and look it over' : 'Walk the fence with the customer', at: CUSTOMER };
}

// ---------- per frame ----------
const groundSolids = () => MAT_KEYS.some(m => job.ground[m] > 0) ? [world.groundSolid] : [];
function hitsPerson(x: number, z: number) {
  for (const list of [world.solids, fence.solids, van.solids, crew.solids, traffic.solids, ...trucks.filter(t => t !== truck).map(t => t.solids()), rig.trailerSolids(), rig.machineSolids(), groundSolids()]) for (const b of list) { const dx = x - Math.max(b.x0, Math.min(x, b.x1)), dz = z - Math.max(b.z0, Math.min(z, b.z1)); if (dx * dx + dz * dz < 0.1) return true; }
  const r = { x: x - truck.pos.x, z: z - truck.pos.z }, s = Math.sin(truck.yaw), c = Math.cos(truck.yaw); return Math.abs(r.x * s + r.z * c) < 3.4 && Math.abs(r.x * c - r.z * s) < 1.3;
}
function walk(dt: number) {
  if (saw) return runSaw(dt); let x = level ? 0 : input.x, y = level ? 0 : input.y; const l = Math.hypot(x, y);
  if (l > 0.12) {
    if (l > 1) { x /= l; y /= l; } const sp = pushing ? (job.barrow + job.wet > 0.2 ? 2.7 : 3.4) : carry ? CHAIN.walk : input.run ? 6.2 : 3.6, s = Math.sin(camYaw), c = Math.cos(camYaw), dx = (s * y - c * x) * sp * dt, dz = (c * y + s * x) * sp * dt;
    const stuck = hitsPerson(pos.x, pos.z);
    if (stuck || !hitsPerson(pos.x + dx, pos.z)) pos.x += dx; if (stuck || !hitsPerson(pos.x, pos.z + dz)) pos.z += dz;
    pos.x = THREE.MathUtils.clamp(pos.x, -250, 250); pos.z = THREE.MathUtils.clamp(pos.z, -128, 60);
    const want = Math.atan2(dx, dz); yaw += Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)) * Math.min(1, dt * (carry === 'rail' ? 3.5 : 12)); phase += dt * sp * 2.4; swing(me, phase, input.run && !carry ? 0.85 : 0.55);
  } else { swing(me, 0, 0); if (work > 0) { work -= dt; const k = -1.1 + Math.sin(performance.now() / 60) * 0.35; me.arms[0].rotation.x = k; me.arms[1].rotation.x = k; } }
  me.root.position.copy(pos); me.root.rotation.y = yaw; unroll(); load.show(hook >= 0 ? null : carry);
  if (pushing) { me.arms[0].rotation.x = me.arms[1].rotation.x = -0.55; rig.wb.pos.set(pos.x + Math.sin(yaw) * 0.95, 0, pos.z + Math.cos(yaw) * 0.95); rig.wb.yaw = yaw; }
}
function drive(dt: number) {
  traffic.update(dt, [...trucks.flatMap(t => t.solids()), ...rig.trailerSolids(), ...rig.machineSolids(), ...crew.solids, ...van.solids, ...(driving || riding ? [] : [{ x0: pos.x - 0.4, x1: pos.x + 0.4, z0: pos.z - 0.4, z1: pos.z + 0.4 }])]);
  const base = [...world.solids, ...fence.solids, ...van.solids, ...crew.solids, ...traffic.solids, ...groundSolids(), ...rig.machineSolids(), ...rig.parkedSolids(), ...trucks.filter(t => t !== truck).flatMap(t => t.solids())], on = rig.cur.hitched;
  const hit = truck.update(dt, driving ? input.throttle : 0, driving ? input.x : 0, driving, base, on ? (p, y) => rig.tow(p, y, base) : undefined);
  carCool -= dt; if (hit > 1.5 && carCool < 0 && (fix || job.phase === 'active') && traffic.near(truck.pos, 6.5)) { carCool = 3; if (fix) fix.carHits++; else job.carHits++; sound.burst(90, 0.5, 1); toast('You hit a car. That comes off your score.', 'bad', 4000); save(); }
  jackCool -= dt; if (rig.jack && jackCool < 0) { jackCool = 4; toast('Jackknifed. Pull ahead to straighten it out, or stop and straighten it by hand.', 'bad', 3200); }
  if (on && !inYard(truck.pos.x, truck.pos.z) && !job.rigOut && job.phase === 'active') { job.rigOut = true; save(); }
  if (riding) { rig.driveMachine(dt, input.x, input.y, [...world.solids, ...fence.solids, ...crew.solids, ...traffic.solids, ...groundSolids(), ...trucks.flatMap(t => t.solids()), ...rig.trailerSolids()], job.bucket ? BUCKET.roll : 1); pos.copy(rig.mm.pos); }
  if (hit > 1.5 && !rig.jack) { sound.burst(120, 0.3, 1); if (hit > 3) toast('Easy! That is a company truck.', 'bad', 1800); }
  yellCool -= dt;
  if (driving) { pos.copy(truck.pos); if (inYard(truck.pos.x, truck.pos.z) && truck.kmh > DRIVE.yardLimitKmh + 3 && yellCool < 0) { yellCool = 7; if (job.phase === 'active') job.yells++; sound.tone([300, 260, 300], 0.13, 'sawtooth'); toast('SLOW DOWN IN THE YARD!', 'bad', 2400); } }
  // gate shuts itself once everyone is clear
  if (world.gateTarget) { const clear = [truck.pos, pos, crew.pos, ...(van.busy ? [van.pos] : [])].every(p => Math.hypot(p.x - GATE.x, p.z - GATE.z) > 9); gateIdle = clear ? gateIdle + dt : 0; if (gateIdle > 6) { world.gateTarget = 0; gateIdle = 0; } }
  if (!arrived && driving && job.phase === 'active' && truckAt(SITE, 30)) { arrived = true; save(); }
}
let honk = 0, groundSig = '', hornT = 0, reply = 0, waveT = 0;
/** Lean on it. Cars answer, and your people wave. */
function horn() {
  if (!driving || hornT > 0 || sheetOpen()) return; const big = T.fitted(prof, truck.spec.id, 'air'); hornT = big ? 1 : 0.45; sound.horn(big); if (traffic.honk(truck.pos, big) < 30) reply = 0.7 + Math.random() * 0.5; if (hands.some(h => h.onSite && h.root.position.distanceTo(truck.pos) < 45)) waveT = 1.8;
}
function lively(dt: number) {
  hornT -= dt; waveT -= dt; if (reply > 0 && (reply -= dt) <= 0) sound.horn(false, 0.35);
  if (waveT > 0) for (const h of hands) if (h.onSite) { h.p.arms[1].rotation.x = -2.7; h.p.arms[1].rotation.z = Math.sin(waveT * 14) * 0.35; } else h.p.arms[1].rotation.z = 0; else if (waveT > -dt * 2) hands.forEach(h => (h.p.arms[1].rotation.z = 0));
  const wet = B.weatherOf(prof.day) === 'rain'; fits.forEach((f, i) => { const t = trucks[i], me = t === truck; f.lights(dt, me && driving, wet, me && Math.abs(t.v) < 0.3 && (!!fix || job.phase === 'active') && truckAt(SITE, 45)); });
}
function stoneTruck(dt: number) {
  const S = { rig, crew, posts: fence.at, bay: (i: number) => fence.sectionMid(i), pile: (i: number) => along(postFt(i), PILE), here: truckAt(SITE, 45) && job.phase === 'active', gunFree: !gun || prof.owned.includes('nailer'), drop: pileAt(J.nextCarry(job) ?? 'rail'), spot: (w: 'rail' | 'mesh') => { const p = carrySpot(w), q = local(p); return along(q.ft, -1.1); }, held: carry, taken: new Set<string>() };
  for (const h of hands) { const said = h.update(dt, job, S); if (said) { save(); if (said !== 'save') { sound.tone([440, 392]); toast(said, /rock|leaning/.test(said) ? 'bad' : 'good', 3500); } } }
  const ev = crew.update(dt, job.stoneBought > 0 && (!JOB.own || J.staked(job)), job.laidOut && job.holes.every(h => h.set), world.gateOpen, [truck.pos, rig.tr.pos, ...(driving ? [] : [pos])]);
  if (crew.state === 'out' && crew.pos.x > -140 && crew.pos.z < -8 && crew.pos.z > -34) { world.gateTarget = 1; gateIdle = 0; }
  if (ev === 'loaded') toast('Sand and stone are on. Your guy will meet you at the job.', 'good', 4500);
  if (ev === 'arrived') toast(JOB.own ? 'Stone trailer is beside your line. The mixer is on the back.' : 'Stone trailer is in the driveway. The mixer is on the back.', 'good', 5000);
  if (ev === 'leaving') toast('Posts are in. The stone trailer is heading home.', '', 4000);
  honk -= dt; if (crew.blocked && honk < 0) { honk = 6; sound.tone([330, 330], 0.25, 'sawtooth'); toast('You are in the way of your other truck.', 'bad'); }
}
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
  const g = carry ? { ...job.ground, rails: Math.max(0, job.ground.rails - +(carry === 'rail')), boards: Math.max(0, job.ground.boards - (carry === 'mesh' ? CHAIN.roll * PER.boards : 0)) } : job.ground, sig = Object.values(g).join() + madeOf().sig; if (sig !== groundSig) { groundSig = sig; fillLoad(world.sitePile, g, 6.1); }
}
const camPos = new THREE.Vector3(), look = new THREE.Vector3(); let camInit = false;
function cam(dt: number) {
  camYaw -= input.lookX * 0.0052; camPitch = THREE.MathUtils.clamp(camPitch + input.lookY * 0.004, -0.08, 1.2); input.lookX = input.lookY = 0;
  if (driving && performance.now() / 1000 - input.lastLook > 1.5 && Math.abs(truck.v) > 0.6) { const t = truck.yaw; camYaw += Math.atan2(Math.sin(t - camYaw), Math.cos(t - camYaw)) * Math.min(1, dt * 2.6); camPitch += (0.24 - camPitch) * Math.min(1, dt * 1.5); }
  const wide = innerWidth < innerHeight ? 1.25 : 1; camDist += ((driving ? (rig.cur.hitched ? 12.5 : 9.5) : riding ? 6.2 : 4.6) * wide - camDist) * Math.min(1, dt * 5);
  const target = new THREE.Vector3(pos.x, driving ? 1.7 : 1.5, pos.z), c = Math.cos(camPitch);
  look.lerp(target, camInit ? Math.min(1, dt * 18) : 1); camPos.set(look.x - Math.sin(camYaw) * c * camDist, Math.max(0.5, look.y + Math.sin(camPitch) * camDist), look.z - Math.cos(camYaw) * c * camDist); camInit = true;
  camera.position.copy(camPos); camera.lookAt(look);
}
const mapG = $<HTMLCanvasElement>('map').getContext('2d')!;
function minimap(at: THREE.Vector3 | null) {
  const g = mapG, k = driving ? 1.1 : 2; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#6f8a4f'; g.fillRect(0, 0, 240, 240); g.translate(120, 120); g.rotate(camYaw + Math.PI); g.scale(-k, -k); g.scale(-1, -1); g.translate(-pos.x, -pos.z);
  g.fillStyle = '#54585c'; g.fillRect(-280, -5, 560, 10); for (const st of STREETS) { g.fillRect(158 + st.dx, -80, 8, 75); g.beginPath(); g.arc(162 + st.dx, -85, 13, 0, 7); g.fill(); } g.fillStyle = '#b3aa9c'; g.fillRect(YARD.x0, YARD.z0, 60, 65); g.fillRect(-134, -10, 8, 5); g.fillStyle = '#c9b79c'; for (const st of STREETS) g.fillRect(190 + st.dx, -28, 14, 10);
  g.fillStyle = '#9c3d22'; g.fillRect(-153.2, -56, 2.4, 12); g.fillStyle = '#a39a8b'; g.fillRect(-178.5, -85, 7, 80); g.fillRect(-204, -112, 40, 30); g.fillStyle = '#8b2a20'; g.fillRect(-212.8, -36.3, 17.6, 12.6); g.fillStyle = '#2d4f5c'; g.beginPath(); g.ellipse(-226, -104, 15, 11, 0, 0, 7); g.fill();
  g.lineWidth = 4 / k; for (const f of mapLines) { g.strokeStyle = f.town ? '#8d8a80' : '#f0d9a8'; g.beginPath(); f.pins.forEach(([x, z], i) => i ? g.lineTo(x, z) : g.moveTo(x, z)); g.stroke(); }
  const dot = (x: number, z: number, r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(x, z, r / k, 0, 7); g.fill(); };
  dot(rig.tr.pos.x, rig.tr.pos.z, 7, '#26282b'); dot(rig.bt.pos.x, rig.bt.pos.z, 7, '#2b3a4a'); if (!rig.mm.on && B.has(prof, 'mammoth')) dot(rig.mm.pos.x, rig.mm.pos.z, 6, '#e5a913'); if (crew.state !== 'gone') dot(crew.pos.x, crew.pos.z, 9, '#8a2f22'); traffic.cars.forEach(c => dot(c.x, c.dir * 2.5, 4, '#d8d8d8')); trucks.forEach(t => dot(t.pos.x, t.pos.z, t === truck ? 9 : 6, t.spec.color || '#16385f')); if (van.busy) dot(van.pos.x, van.pos.z, 9, '#1d7a45'); if (at) { const dx = at.x - pos.x, dz = at.z - pos.z, d = Math.hypot(dx, dz), m = Math.min(1, 104 / k / (d || 1)); dot(pos.x + dx * m, pos.z + dz * m, 12, '#ef6c1a'); } dot(pos.x, pos.z, 8, '#fff');
}
const setBtn = (id: 'a1' | 'a2', a: Act | undefined, key: string) => { const b = $(id); b.hidden = !a; if (a && b.dataset.l !== a.label) { b.dataset.l = a.label; b.innerHTML = `<kbd>${key}</kbd>`; b.append(a.label); } };
let tipAt: J.Stage | 'Chain' | 'Picket' | null = null;
/** The first-job walkthrough: one tip a stage, gone for good once you move past it or close it. */
function coach() {
  const st = J.stageOf(job), s = st === 'Build' && J.isChain() ? 'Chain' as const : st === 'Build' && J.isPicket() ? 'Picket' as const : st; if (tipAt && tipAt !== s && !prof.seen.includes(tipAt)) { if (!(tipAt === 'Brief' && job.phase === 'offer')) prof.seen.push(tipAt); } tipAt = s;
  const t = fix ? undefined : tipFor(s, prof.seen, prof.noTips), e = $('tip'); e.hidden = !t; if (!t) return; const touch = document.body.classList.contains('touch'), text = `${t.say} ${(touch ? t.t : t.k) ?? ''}`.trim(); if ($('tipText').textContent !== text) $('tipText').textContent = text;
}
function hud(a: [Act?, Act?], g: ReturnType<typeof goal>) { $('bCall').hidden ||= sheetOpen();
  coach();
  setBtn('a1', a[0], 'E'); setBtn('a2', a[1], 'F');
  $('goalStage').textContent = fix ? 'Repair call' : job.phase === 'offer' ? (prof.fixes ? 'Half the day left' : 'Morning') : `Day ${job.day}, ${J.stageOf(job).toLowerCase()}, ${J.progress(job)}%`; $('goalText').textContent = g.text; $('goalDist').textContent = g.at && pos.distanceTo(g.at) > 4 ? `${Math.round(pos.distanceTo(g.at))} m` : '';
  { const far = !!g.at && pos.distanceTo(g.at) > 4 && $('sheet').hidden; $('arrow').hidden = !far; if (far && g.at) { const f = camera.getWorldDirection(new THREE.Vector3()), rel = Math.atan2(g.at.x - pos.x, g.at.z - pos.z) - Math.atan2(f.x, f.z); $('arrow').querySelector('svg')!.style.transform = `rotate(${-Math.atan2(Math.sin(rel), Math.cos(rel))}rad)`; $('arrowDist').textContent = `${Math.round(pos.distanceTo(g.at))} m`; } }
  document.body.classList.toggle('driving', driving); $('speed').hidden = $('pedals').hidden = $('bHorn').hidden = !driving; if (driving) { $('kmh').textContent = String(Math.round(truck.kmh)); $('speed').classList.toggle('fast', truck.kmh > (inYard(truck.pos.x, truck.pos.z) ? DRIVE.yardLimitKmh : 53)); }
  const d = a[0]?.gauge ?? a[1]?.gauge, t = a[0]?.pull, ln = a[0]?.line; $('gauge').hidden = d === undefined && t === undefined && ln === undefined; document.querySelector<HTMLElement>('#gauge .fill')!.style.background = ln === undefined ? '' : 'transparent';
  if (ln !== undefined) { const q = $('gauge'), b = q.querySelector<HTMLElement>('.band')!; b.style.top = `${(1 - TRIM.hi) * 100}%`; b.style.height = `${(TRIM.hi - TRIM.lo) * 100}%`; q.querySelector<HTMLElement>('.fill')!.style.height = `${(1 - ln) * 100}%`; q.querySelector('span')!.textContent = ln > TRIM.hi ? 'High' : ln < TRIM.lo ? 'Low' : 'On the line'; }
  if (t !== undefined) { const q = $('gauge'), pc = (n: number) => `${n / CHAIN.max * 100}%`, b = q.querySelector<HTMLElement>('.band')!; b.style.top = pc(CHAIN.lo); b.style.height = pc(CHAIN.hi - CHAIN.lo); q.querySelector<HTMLElement>('.fill')!.style.height = pc(t); q.querySelector('span')!.textContent = t < CHAIN.lo ? 'Slack' : t > CHAIN.hi ? 'Tight' : 'Good'; }
  if (d !== undefined) { const q = $('gauge'), pc = (n: number) => `${n / DIG.max * 100}%`, b = q.querySelector<HTMLElement>('.band')!; b.style.top = pc(DIG.frost); b.style.height = pc(DIG.over - DIG.frost); q.querySelector<HTMLElement>('.fill')!.style.height = pc(d); q.querySelector('span')!.textContent = `${Math.floor(d)} in`; }
  const bub = level ? Math.sin(level.t * 2.6) : a[0]?.beat; $('level').hidden = bub === undefined; if (bub !== undefined) document.querySelector<HTMLElement>('#level .bub')!.style.left = `${50 + bub * 50 * 0.86}%`;
}
function step(dt: number) {
  const busy = sheetOpen() || !started; let a: [Act?, Act?] = [];
  if (!busy) {
    job.hours += job.phase === 'active' ? dt * HOURS.perSecond : 0; if (level) level.t += dt; rock += dt; nailT -= dt;
    if (!input.held.a1 && !input.held.a2) { if (digI >= 0) save(); digI = -1; if (carry === 'mesh' && tug >= CHAIN.lo) pinMesh(); mixT = cutT = 0; }
    if (tipT > 0) { tipT -= dt; if (tipT <= 0) { const q = rig.behind(4.4); J.tip(job); rig.tr.tipping = false; world.dirtPile.position.set(q.x, 0, q.z); world.dirtPile.scale.set(2.2, 0.9, 2.2); world.dirtPile.visible = true; sound.burst(70, 0.6, 1); toast('Dirt is out.', 'good'); save(); } }
    phoneRing(dt); delivery(dt); stoneTruck(dt); drive(dt); lively(dt); if (!driving && !riding) walk(dt);
    a = actions();
    (['a1', 'a2'] as const).forEach((k, i) => { const x = a[i]; if (input.tapped[k]) { if (x?.tap) x.tap(); else if (x?.hold) { loadTick = 0; } } if (input.held[k] && x?.hold && !sheetOpen()) x.hold(dt); });
  } else input.clear();
  input.tapped.a1 = input.tapped.a2 = false;
  a = busy ? a : actions();
  syncTown(); fence.root.visible = world.lotRoot.visible = onSite(); world.update(dt, pos); fence.swing += ((gateSwing ? 1.3 : 0) - fence.swing) * Math.min(1, dt * 4); fence.sync(job); trucks.forEach(t => t.showLoad(t === truck ? job.bed : EMPTY)); showMaterial(); me.root.visible = !driving;
  rig.rampsUp = driving || !rig.tr.hitched;
  rig.update(dt, job, riding && digI >= 0 ? job.holes[digI].depth : 0, riding && digI >= 0);
  if (riding) { const m = rig.mm; me.root.position.set(m.pos.x - Math.sin(m.yaw) * 0.86, 0.3, m.pos.z - Math.cos(m.yaw) * 0.86); me.root.rotation.y = m.yaw; swing(me, 0, 0); me.arms[0].rotation.x = me.arms[1].rotation.x = -1; }
  if (gun && (driving || riding || pushing || !job.comp)) gun = false;
  if (gun && pos.distanceTo(rig.comp.position) > HOSE) { gun = false; toast('Out of hose. The nailer is back at the compressor.', 'bad'); }
  nailer.visible = hose.visible = gun;
  if (gun) { const a = rig.comp.position, g = hose.geometry.attributes.position, d = pos.distanceTo(a); me.arms[1].rotation.x = -1; for (let i = 0; i < 14; i++) { const t = i / 13, y = 0.5 + 0.5 * t - Math.sin(Math.PI * t) * Math.min(0.95, 0.3 + (HOSE - d) * 0.06); g.setXYZ(i, a.x + (pos.x - a.x) * t, Math.max(0.04, y), a.z + (pos.z - a.z) * t); } g.needsUpdate = true; }
  world.crateWood.visible = (job.scraps === 'crate' && !J.isChain()) || job.oldWood === 'crate'; world.crateStone.children.forEach((c, i) => (c.visible = job.old[i]?.at === 'crate'));
  world.scrap.visible = job.scraps === 'lawn' || job.oldWood === 'lawn'; sound.engine((driving || riding) && !busy, riding ? Math.abs(rig.mm.v) * 3 : Math.abs(truck.v), riding ? Math.abs(input.y) : Math.abs(input.throttle)); cam(dt);
  const g = goal(); beacon.visible = !!g.at && started; if (g.at) { beacon.position.x = g.at.x; beacon.position.z = g.at.z; (beacon.material as THREE.MeshBasicMaterial).opacity = Math.min(0.35, pos.distanceTo(g.at) / 30); }
  if (started) { hud(a, g); minimap(g.at); } world.followSun(pos, camYaw, driving ? 38 : phone ? 24 : 30);
}

// A phone gets a softer picture from the start, and shadows redrawn every other frame: they are most of the drawing.
const phone = matchMedia('(pointer:coarse)').matches; let ratio = Math.min(devicePixelRatio, phone ? 1.5 : 2), slow = 0, shadowEvery = phone ? 2 : 1, tick = 0;
renderer.shadowMap.autoUpdate = false; if (phone) world.sun.shadow.mapSize.set(1024, 1024);
function resize() { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize);
let last = performance.now(), avg = 16, drops = 0, crashes = 0;
function frame(t: number) {
  const ms = t - last; last = t;
  try { step(Math.min(0.05, ms / 1000)); crashes = 0; } catch (e) { console.error(e); if (++crashes > 3) { crashes = 0; wipe(); toast('Something broke, so the day was reset.', 'bad', 6000); } } // never leave the game frozen
  if (rain.visible) { const g = rain.geometry.attributes.position as THREE.BufferAttribute, a = g.array as Float32Array, d = 0.016 * 19; for (let i = 0; i < a.length; i += 6) { a[i + 1] -= d; a[i + 4] -= d; if (a[i + 4] < 0) { const y = 20 + Math.random() * 2; a[i + 1] = y; a[i + 4] = y - 1.1; } } g.needsUpdate = true; rain.position.set(camera.position.x, 0, camera.position.z); }
  renderer.shadowMap.needsUpdate = tick++ % shadowEvery === 0; renderer.render(world.scene, camera);
  // if the phone is struggling: a softer picture first, then no bumps, then softer again
  if (ms < 200) avg += (ms - avg) * 0.05; if (avg > 27) { if (++slow > 40) { slow = 0; if (drops++ === 1) flatten(); else if (ratio > 0.8) { ratio = Math.max(0.8, ratio - 0.3); resize(); } else shadowEvery = 5; } } else slow = 0;
}

world.sky.set(renderer, 'sun', world.sun, world.scene, SHINY); restore(); syncWorld(); resize();
try { fence.sync(job); step(0.016); } catch (e) { console.error(e); wipe(); fence.sync(job); step(0.016); } // a save that breaks the first frame is dropped, so Start always works
const go = () => { started = true; $('start').hidden = true; $('hud').hidden = false; sound.start(); camInit = false; if (driving) camYaw = truck.yaw; if (!fix && job.phase === 'active' && job.comp && J.needsNails(job)) nailSheet(); }; // closed the page on that question, so it comes back
$('go').onclick = () => { if (fresh) begin('grind'); go(); }; $('goTest').onclick = () => { prof.noTips = true; go(); };
if (fresh) { $('go').textContent = 'Start from the bottom'; $('goTest').hidden = $('goNote').hidden = false; }
$('bTip').onclick = () => { if (tipAt) prof.seen.push(tipAt); save(); }; $('bTipsOff').onclick = () => { prof.noTips = true; save(); };
$('bClip').onclick = clipboard; $('bCall').onclick = () => { const s = A.calling(prof); if (s && !sheetOpen()) phoneSheet(s); }; $('bMute').onclick = () => { sound.mute(!sound.muted); $('bMute').textContent = sound.muted ? 'Sound off' : 'Sound on'; };
$('bHorn').addEventListener('pointerdown', e => { e.preventDefault(); horn(); });
input.onKey = k => { if (!started) return; if (k === 'KeyH') horn(); if (k === 'KeyC') clipboard(); if (k === 'KeyQ') { if (driving) { if (Math.abs(truck.v) < 1) exit(); } else { const e = actions().find(x => x?.label === 'Drive the truck'); e?.tap?.(); } } };
addEventListener('pagehide', save); document.addEventListener('visibilitychange', () => document.hidden && save());
renderer.setAnimationLoop(frame);
if (DEBUG) Object.assign(window, { sim: { flatten, Town, info: renderer.info.render, camera, T, outfit, shopSheet, fitSheet, brandSheet, horn, fits, sky: (k: B.Sky) => { world.sky.set(renderer, k, world.sun, world.scene, SHINY); rain.visible = k === 'rain'; }, B, pickJob, booksSheet, boardSheet, newDay, report, JOB, lot, makeBoard, setLink, syncWorld, spots: { SITE, DROP, SCRAP, CUSTOMER }, along, local, PIN, postFt, pos, get truck() { return truck; }, trucks, van, rig, crew, orderSheet, clipboard, staffSheet, hands, assign, J, F, A, O, BUCKET, sendSheet, callSheet, get fix() { return fix; }, get riding() { return riding; }, get carry() { return carry; }, get tug() { return tug; }, get saw() { return saw; }, get pushing() { return pushing; }, get gun() { return gun; }, traffic, world, fence, input, step, get job() { return job; }, get driving() { return driving; }, actions, get prof() { return prof; }, render: () => { renderer.shadowMap.needsUpdate = true; renderer.render(world.scene, camera); }, frame, stop: () => renderer.setAnimationLoop(null), view: (y: number, p: number) => { camYaw = y; camPitch = p; }, FT } });
