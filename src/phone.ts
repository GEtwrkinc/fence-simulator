// Calls from a crew that is running a job without you. Some things only the owner can answer, and if you do not pick up they decide for themselves. No graphics in here.
// PLACEHOLDERS: every number here is a guess.
import { DELIVERY } from './config';
import * as B from './biz';
import * as J from './job';
import { LATCHES, POOL } from './pool';

/** Odds of a call on a day they work, by skill. Better people need you less. `own` is where they start making the right guess by themselves. */
export const RING = { odds: [0, 0.8, 0.75, 0.65, 0.5, 0.4], own: 4, late: 4, half: 1.5 };
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; return ((h >>> 0) % 10000) / 10000; };
export type Topic = 'rock' | 'line' | 'gas' | 'gate' | 'boards' | 'latch' | 'late';
/** What the crew is up against today. `over` is how many hours past a full day they need to finish this part. */
interface Spot { b: B.Books; s: B.Signed; a: B.Away; skill: number; over: number }
interface Pick { label: string; go: (x: Spot) => string }
interface Call { fits: (x: Spot) => boolean; says: (x: Spot) => string; picks: Pick[]; good: number; lazy: number }
const lose = (a: B.Away, n: number) => { a.adj = (a.adj ?? 0) - n; }, slow = (a: B.Away, h: number) => { a.add = (a.add ?? 0) + h; }, rocks = (s: B.Signed) => s.spec.rock?.length ?? 0;

export const CALLS: Record<Topic, Call> = {
  rock: { good: 1, lazy: 2, fits: ({ s }) => !s.job && rocks(s) > 0 && !s.co, says: ({ s }) => `We hit rock in ${rocks(s) > 1 ? `${rocks(s)} holes` : 'a hole'}. What do you want to do?`, picks: [
    { label: 'Keep breaking it. We eat the time', go: () => 'They keep at it. Every hole goes to 48.' },
    { label: 'Hold on. I will ask the customer for more', go: ({ b, s, a }) => { slow(a, 1); const n = B.changeOrder(b, s.spec, rocks(s)); return n ? `The customer signed for $${n} more. The crew stood around an hour while you asked.` : 'The customer said no, rock is your problem. The crew lost an hour waiting.'; } },
    { label: 'Set those ones shallow', go: ({ s, a }) => { slow(a, -rocks(s) * 0.5); a.shallow = true; lose(a, rocks(s) * 5); if (rocks(s) > 1) a.flop = true; return 'Quick, and it will not show. Until the frost gets under it.'; } }] },
  line: { good: 0, lazy: 2, fits: ({ s }) => !s.job, says: () => 'The neighbour came out. They say our string is a foot onto their side.', picks: [
    { label: 'Stop and dig up the pins', go: ({ s, a }) => { slow(a, 2); return hash(s.id + 'line') < 0.45 ? 'The neighbour was right. They moved the string before anything got dug.' : 'The pins say you were right. Two hours gone, but nobody can argue now.'; } },
    { label: 'Pull it in a foot and keep the peace', go: ({ a }) => { lose(a, 6); return 'The neighbour is happy. The customer lost a foot of yard and noticed.'; } },
    { label: 'Our string is good. Keep going', go: ({ s, a }) => { if (hash(s.id + 'line') >= 0.45) return 'The neighbour went and looked at their survey. You were right.'; a.off = true; lose(a, 20); return 'The neighbour was right. The posts are over the line.'; } }] },
  gas: { good: 2, lazy: 1, fits: ({ s }) => !s.job && s.spec.gasLinePost >= 0, says: () => 'The yellow paint runs right through one of our post marks.', picks: [
    { label: 'Slide that post over a bit', go: ({ a }) => { lose(a, 4); return 'One short bay. It looks a little off, but nobody gets hurt.'; } },
    { label: 'Auger it, just go easy', go: ({ b, s, a }) => { if (hash(s.id + 'gas') >= 0.5) return 'They got away with it. Do not make a habit of that.'; a.gas = true; lose(a, 25); slow(a, 3); B.post(b, 'Gas line repair', -500, s.id); return 'They nicked the line. Everybody out, the gas company in, and a $500 bill.'; } },
    { label: 'Hand dig that one', go: ({ a }) => { slow(a, 1); return 'An hour with a shovel. The line is fine.'; } }] },
  gate: { good: 1, lazy: 0, fits: ({ s }) => !!s.job && !s.spec.acct, says: () => 'The customer wants the gate to swing the other way now. It is half hung.', picks: [
    { label: 'Tell them that is not what they signed', go: ({ a, s }) => { lose(a, B.mood(s.spec).fussy > 0 ? 7 : 3); return 'They let it go, but they are not thrilled.'; } },
    { label: 'Sure, for $120', go: ({ b, s, a }) => { if (B.lead(s.spec, b.rep).shopper) { lose(a, 2); return 'They said forget it, for that money.'; } slow(a, 1); s.price += 120; return 'They said fine. $120 more on the bill for an hour of work.'; } },
    { label: 'Just do it, no charge', go: ({ a }) => { slow(a, 1); lose(a, -4); return 'An hour for free. They will remember it.'; } }] },
  boards: { good: 2, lazy: 1, fits: ({ s }) => !!s.job && s.spec.kind !== 'chain', says: () => 'A lot of these boards are twisted. What do we do with them?', picks: [
    { label: 'Send for a fresh load', go: ({ b, s, a }) => { slow(a, 1.5); B.post(b, 'Another delivery', -DELIVERY.fee, s.id); return `The yard swapped them. $${DELIVERY.fee} for the truck and an hour and a half waiting.`; } },
    { label: 'Nail them up, good side out', go: ({ a }) => { lose(a, 7); return 'It is up. It looks like a twisted fence.'; } },
    { label: 'Pick through them and cut the bad ones for ends', go: ({ a, skill }) => { slow(a, 1); if (skill >= 3) return 'They sorted it out. You would never know.'; lose(a, 5); return 'They tried. Some bad ones still went up.'; } }] },
  latch: { good: 2, lazy: 0, fits: ({ s, a }) => !!s.job && !!s.spec.pool && !a.pool, says: () => 'Pool gate. How high do you want this latch?', picks: LATCHES.map((n): Pick => ({ label: `${n} in`, go: ({ a }) => { a.pool = n >= POOL.latch ? 'ok' : 'low'; return n >= POOL.latch ? 'That is where it goes.' : 'They put it there. The inspector will have something to say.'; } })) },
  late: { good: 0, lazy: 1, fits: ({ over }) => over > 0.05 && over <= RING.late, says: ({ s, over }) => `We can ${s.job ? 'finish' : 'get the last posts in'} tonight if we stay late. About ${Math.ceil(over)} more hour${over > 1 ? 's' : ''} each.`, picks: [
    { label: 'Stay and finish, time and a half', go: ({ a }) => { a.late = true; return 'They are staying.'; } },
    { label: 'Go home. Finish it tomorrow', go: () => 'They will be back in the morning.' }] },
};
/** Something came up today, or it did not. One call a day, and never the same thing twice on a job. Same day, same answer. */
export function ring(x: Spot) {
  const { b, s, a } = x; if (a.call || hash(`${s.id}ring${b.day}`) >= RING.odds[Math.max(1, Math.min(5, Math.round(x.skill)))]) return;
  const open = (Object.keys(CALLS) as Topic[]).filter(k => !a.asked?.includes(k) && CALLS[k].fits(x)); if (!open.length) return;
  a.call = open.includes('late') ? 'late' : open.includes('latch') ? 'latch' : open[Math.floor(hash(`${s.id}what${b.day}`) * open.length)]; a.asked = [...(a.asked ?? []), a.call];
}
/** You pick one. Returns how it went. */
export function answer(x: Spot, i: number): string { const c = x.a.call; if (!c) return ''; delete x.a.call; return CALLS[c].picks[i].go(x); }
/** Nobody picked up, so they guessed. Good people guess right. */
export function guess(x: Spot): string {
  const c = x.a.call; if (!c) return ''; const C = CALLS[c], ok = x.skill >= RING.own || (x.skill === RING.own - 1 && hash(`${x.s.id}guess${c}`) < 0.5), p = C.picks[ok ? C.good : C.lazy];
  return `You did not answer. They asked: "${C.says(x)}" They went with "${p.label}." ${answer(x, C.picks.indexOf(p))}`;
}
/** What is wrong with posts already in the ground, in points off. A new crew cannot nail that away. */
export const flaws = (j: J.Job) => { const low = j.holes.filter(h => h.depth < 48).length, bent = j.holes.filter(h => !J.isPlumb(h.lean)).length; return { adj: -(low * 5 + bent * 4 + (j.gasHit ? 25 : 0) + (Math.max(0, ...j.stakeErr) > 0.3 ? 20 : 0)), flop: low >= 2 || bent >= 3 }; };
