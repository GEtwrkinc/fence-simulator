// Sending employees to run a signed job without you. They dig it, the concrete sets overnight, they build it. How good they are decides how long it takes and how it turns out. No graphics in here.
// PLACEHOLDERS: every number here is a guess.
import { DELIVERY, HOURS, JOB, JobSpec, MAT_KEYS, PER, pickJob, yardStock } from './config';
import * as B from './biz';
import * as J from './job';

/** Score a job run by somebody this good lands around, and the odds of a callback. Skill 1 to 5. */
export const AWAY = { score: [0, 66, 77, 86, 93, 97], callback: [0, 0.35, 0.2, 0.08, 0.03, 0], luck: 5, dig: 0.6, tapes: 3, asks: 4, short: 6, pair: 2 };
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; return ((h >>> 0) % 10000) / 10000; };

/** The job rules read whatever job is picked. Look at another one and put yours back after. */
function withJob<T>(spec: JobSpec, f: () => T): T { const mine = structuredClone(JOB); pickJob(spec); try { return f(); } finally { pickJob(mine); } }
const chore = (s: B.Signed): J.Chore => s.job ? 'nail' : 'dig';
/** Who could go: on the payroll, not told to stay home, and not already out on one. */
export const free = (b: B.Books) => b.staff.filter(h => !h.off && !B.outOn(b, h.id));
/** Crew hours in the part they are on now. Rock takes longer. */
const stageHours = (s: B.Signed) => s.job ? s.spec.budgetHours * (1 - AWAY.dig) : s.spec.budgetHours * AWAY.dig + (s.spec.rock?.length ?? 0) * HOURS.rock;
const pace = (s: B.Signed, crew: J.Mate[]) => crew.reduce((t, m) => t + J.mateSpeed(m, chore(s)), 0);
/** The best of them at this. */
const lead = (crew: J.Mate[], c: J.Chore) => Math.max(...crew.map(m => J.skillAt(m, c)));
/** Work days it should take in good weather if everybody shows up. */
export function daysFor(s: B.Signed, crew: J.Mate[]): number {
  const part = (x: B.Signed, done = 0) => Math.max(1, Math.ceil((stageHours(x) - done) / (B.TERMS.dayHours * pace(x, crew)) - 1e-6));
  return s.job ? part(s, s.away?.hours) : part(s, s.away?.hours) + part({ ...s, job: {} as J.Job });
}
/** Lumber, portland and stone to do it, at today's prices, less what you already bought. */
export function material(s: B.Signed): number {
  return withJob(s.spec, () => {
    const need = J.emptyBed(), t = J.takeoff(s.spec.actualFt), j = s.job, y = yardStock();
    for (const m of MAT_KEYS) need[m] = !j ? Math.max(0, t[m] - (s.bought?.mats[m] ?? 0)) : m === 'bags' || m === 'posts' ? 0 : Math.max(0, t[m] - J.have(j, m) - (s.spec.yardLumber ? Math.max(0, j.yardPaid[m] - (y[m] - j.stock[m])) : j.stock[m]));
    const lumber = MAT_KEYS.some(m => m !== 'bags' && need[m] > 0);
    return J.orderCost(need) + (lumber && !s.spec.yardLumber ? DELIVERY.fee : 0) + (j ? 0 : Math.ceil(t.posts / PER.postsPerYard) * B.TERMS.stone);
  });
}
const leaseOf = (id: string) => B.ASSETS.find(a => a.id === id)!;
/** They lease what they need by the day, so your own gear stays with you. A bigger outfit lends theirs. */
export const gearToday = (s: B.Signed) => s.spec.sub ? undefined : s.job ? leaseOf('build') : s.spec.oldPosts.length ? leaseOf('mammoth') : undefined;

/** Off they go. The material is paid for now; wages and gear come out day by day. */
export function sendOut(b: B.Books, s: B.Signed, ids: string[]): boolean {
  const crew = free(b).filter(h => ids.includes(h.id)), cost = material(s); if (!crew.length || s.away || !B.canSpend(b, cost)) return false;
  s.away = { crew: crew.map(h => h.id), hours: 0, mine: !!s.job && !s.dug, total: s.job?.hours ?? 0, skill: s.dug?.skill ?? 0, ...(s.dug?.short ? { short: true } : {}) };
  B.post(b, `Material, for ${crew.map(h => h.name).join(' and ')}`, -cost, s.id); return true;
}
/** Call them off. Only once the posts are in, because nobody can pick up half a dig. */
export function callBack(s: B.Signed): boolean { if (!s.away || !s.job || s.away.hours > 0) return false; delete s.away; return true; }

/** How it stands once somebody else has set the posts, so you could walk on and build it yourself. */
function dugJob(s: B.Signed, skill: number): J.Job {
  return withJob(s.spec, () => {
    const j = J.newJob(), ft = s.spec.actualFt; J.accept(j, true); J.layout(j, J.sectionsFor(ft)); const t = J.takeoff(ft), leaning = Math.max(0, 3 - Math.round(skill));
    j.holes.forEach((h, i) => { h.depth = 50; h.set = true; h.lean = i > 0 && i <= leaning ? 0.5 : 0; }); j.marks.fill(0); j.tear.fill(1); if (j.old.length) j.oldWood = 'crate'; j.old.forEach(o => { o.pulled = 1; o.at = 'crate'; });
    Object.assign(j.ground, { rails: t.rails, boards: t.boards, gate: t.gate }); j.stoneBought = Math.ceil(t.posts / PER.postsPerYard); j.tipped = true; j.hours = s.away!.total; J.nextDay(j); return j;
  });
}
/** What is wrong with a dig you did yourself. A good crew can build on it, but they cannot fix it. */
function digFaults(s: B.Signed): { off: number; callback: boolean } {
  return withJob(s.spec, () => { const j = structuredClone(s.job!); j.ground = J.emptyBed(); j.bed = J.emptyBed(); j.sections.fill(1); j.gateGap = 0.75; j.scraps = 'crate'; const r = J.inspect(j); return { off: 100 - r.score, callback: r.callback }; });
}
export function scoreAway(s: B.Signed): { score: number; callback: boolean } {
  const a = s.away!, k = Math.min(5, Math.max(1, a.skill)), lo = Math.floor(k), at = (l: number[]) => l[lo] + (l[Math.min(5, lo + 1)] - l[lo]) * (k - lo);
  let n = at(AWAY.score) + (hash(s.id + 'luck') * 2 - 1) * AWAY.luck + (a.crew.length > 1 ? AWAY.pair : 0) - (a.short ? AWAY.short : 0); const yours = a.mine && s.job ? digFaults(s) : { off: 0, callback: false }; if (a.mine) n += (100 - n) / 2 - yours.off; // half of it was up to you
  const callback = yours.callback || hash(s.id + 'call') < at(AWAY.callback) * (a.mine ? 0.5 : 1); return { score: Math.max(0, Math.min(100, Math.round(n - (callback ? 15 : 0)))), callback };
}

/** What everybody you sent out got done on the day that just ended. Call it with the day already moved on. Returns what there is to tell. */
export function dayOut(b: B.Books): string[] {
  const say: string[] = []; b.day--;
  for (const s of [...b.signed]) { const a = s.away; if (!a) continue;
    const gang = b.staff.filter(h => a.crew.includes(h.id)); if (!gang.length) { delete s.away; say.push(`Nobody is left to work at ${s.spec.address}. It is yours to finish.`); continue; }
    const here = gang.filter(h => B.turnsUp(b, h)), out = gang.filter(h => !here.includes(h)); if (out.length) say.push(`${out.map(h => h.name).join(' and ')} did not show up at ${s.spec.address}.`); if (!here.length) continue;
    const names = here.map(h => h.name).join(' and '), c = chore(s), slow = B.WEATHER[B.weatherOf(b.day)].hours, left = stageHours(s) - a.hours, p = pace(s, here), each = Math.min(B.TERMS.dayHours, left * slow / p), g = gearToday(s), digging = !s.job;
    a.hours += each * p / slow; a.total += each * here.length; if (!a.mine || !digging) a.skill = a.skill ? (digging || a.half ? a.skill : (a.skill + lead(here, c)) / 2) : lead(here, c); if (!digging) a.half = true;
    B.post(b, `Wages, ${names}`, -Math.round(each * here.reduce((t, h) => t + h.rate, 0)), s.id); if (g) B.post(b, `Lease, ${g.the}, for ${names}`, -g.lease, s.id);
    if (digging && !a.taped) { a.taped = true; if (s.spec.saidFt !== s.spec.actualFt && lead(here, 'dig') < AWAY.tapes) { a.short = true; B.post(b, 'A second delivery', -DELIVERY.fee, s.id); say.push(`${names} went by the customer's number at ${s.spec.address} and came up short. That was a second delivery.`); } }
    if (a.hours < stageHours(s) - 1e-6) continue;
    if (digging) {
      const rock = s.spec.rock?.length ?? 0, extra = rock && lead(here, 'dig') >= AWAY.asks ? B.changeOrder(b, s.spec, rock) : 0; s.job = dugJob(s, a.skill); s.dug = { skill: a.skill, ...(a.short ? { short: true } : {}) }; a.hours = 0;
      say.push(`${names} set the posts at ${s.spec.address}.${extra ? ` They hit rock and got $${extra} more for it.` : ''} They build next.`); continue;
    }
    const r = scoreAway(s), crew = gang.map(({ id, name, role, skill }) => ({ id, name, role, skill })), d = B.closeJob(b, s.spec, r, Infinity); b.jobs++; // closing it takes it off the schedule
    say.push(`${names} finished ${s.spec.customer} at ${s.spec.address}${d.late ? `, ${d.late} day${d.late > 1 ? 's' : ''} late` : ''}. ${r.score} out of 100, ${d.rev.stars} of 5 stars: "${d.rev.text}" You keep $${d.net.toLocaleString('en-CA')} once they pay. Send the invoice.`, ...B.afterJob(b, crew, false));
  }
  b.day++; b.news = [...b.news.filter(n => n.day > b.day - 3), ...say.map(text => ({ day: b.day - 1, text }))].slice(-6); return say;
}
/** One line for the schedule. */
export function standing(b: B.Books, s: B.Signed): string {
  const a = s.away; if (!a) return s.job ? 'Posts are set. Ready to build.' : 'Not dug yet.'; const gang = b.staff.filter(h => a.crew.includes(h.id)), n = gang.length ? daysFor(s, gang) : 0;
  return `${gang.map(h => h.name).join(' and ')} ${gang.length > 1 ? 'are' : 'is'} on it. ${s.job ? 'Building' : 'Digging'}, about ${n} day${n > 1 ? 's' : ''} to go.`;
}
