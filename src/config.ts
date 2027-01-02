// Every number worth tuning lives here.
// PLACEHOLDERS: prices, hours and P4P rates are made up. This repo is public, so no real ones go in.
export const FT = 0.3048;

export interface JobSpec {
  id: string; customer: string; address: string; fence: string; blurb: string;
  saidFt: number; actualFt: number; gateFt: number; payout: number; budgetHours: number;
  oldPosts: number[]; // feet along the line; the last one is the corner, with the big plug
  gasLinePost: number; // post index the painted gas line runs past, -1 for none
  yardLumber: boolean; // small enough to load out of the yard
  lot: number; // which street in STREETS
  kind?: Kind; // which fence; board on board when left out
  grade?: Grade; // what it is made of; pressure treated or galvanized when left out
  rush?: boolean; // tight hours, double bonus
  own?: boolean; // your own build: no customer, you pick the spot
  acct?: boolean; // a builder on account: fixed price, nothing down, pays slow
  sub?: boolean; // sub work for a bigger outfit: they lend the gear and supply the lumber
  pool?: boolean; // around a pool: tighter rules and an inspector
  rock?: number[]; // posts that hit rock partway down. Nobody knows until the auger finds it
  pins: [number, number][]; // property pins in lot space, one per end and corner
  runs: number[]; // feet in each straight run; they add up to actualFt
}
const WOOD = '6 ft wood privacy, board on board';
export type Kind = 'board' | 'picket' | 'chain';
/** What it is made of. Wood comes pressure treated or cedar; chain link comes galvanized or black. Cost and price factors are placeholders. */
export type Grade = 'std' | 'cedar' | 'black';
export const GRADES: Record<Grade, { name: string; cost: number; price: number }> = { std: { name: '', cost: 1, price: 1 }, cedar: { name: 'Cedar', cost: 1.8, price: 1.38 }, black: { name: 'Black', cost: 1.4, price: 1.2 } };
export const fenceName = (kind: Kind, grade: Grade = 'std') => grade === 'cedar' ? KINDS[kind].name.replace('wood', 'cedar') : grade === 'black' ? KINDS[kind].name.replace('galvanized', 'black vinyl coated') : KINDS[kind].name;
/** The better material for this kind of fence, if the customer can be talked into it. */
export const upgradeOf = (kind: Kind = 'board'): Grade => kind === 'chain' ? 'black' : 'cedar';
export function upgrade(spec: JobSpec): JobSpec { const g = upgradeOf(spec.kind); return { ...spec, grade: g, fence: fenceName(spec.kind ?? 'board', g), payout: Math.round(spec.payout * GRADES[g].price / 10) * 10 }; }
/** Today's weather slows the work down. Set each morning. */
export const WX = { dig: 1, hours: 1 };
/** What the lumber yard is charging today next to a normal day. Set each morning. */
export const MARKET = { wood: 1, steel: 1 };
export const stuffOf = (kind: Kind = 'board'): keyof typeof MARKET => kind === 'chain' ? 'steel' : 'wood';
/** What your gear and your own skill take off the hours each kind of work costs. Lower is quicker. */
export const WORK = { dig: 1, build: 1, pull: 1, tie: 1 };
/** What each kind of fence is made of: rails and boards per bay, and what the material is called. Prices are placeholders. */
export const KINDS: Record<Kind, { name: string; price: number; rails: number; boards: number; posts: [string, number]; rail: [string, number]; board: [string, number, number]; gate: [string, number]; nail: string; build: string }> = {
  board: { name: WOOD, price: 1, rails: 3, boards: 16, posts: ['Posts, 4x4', 20], rail: ['Rails, 2x4', 8], board: ['Fence boards, 1x6', 8, 4], gate: ['Gate kit, 4 ft', 150], nail: 'Nail it up', build: 'Rails and boards' },
  picket: { name: '4 ft wood picket', price: 0.9, rails: 2, boards: 12, posts: ['Posts, 4x4', 16], rail: ['Rails, 2x4', 8], board: ['Pickets, 1x4', 6, 3], gate: ['Picket gate kit, 4 ft', 110], nail: 'Nail the pickets', build: 'Rails and pickets' },
  chain: { name: '5 ft chain link, galvanized', price: 0.92, rails: 1, boards: 2, posts: ['Steel posts, 2-3/8 in', 24], rail: ['Top rail, 20 ft', 28], board: ['Mesh, 4 ft piece', 2, 18], gate: ['Chain link gate, 4 ft', 130], nail: 'Tie the mesh', build: 'Top rail and mesh' },
};
/** Chain link goes up by hand, out of the pickup. A length of top rail, how many bays a roll of mesh does, the good zone on the stretcher and how fast it cranks. */
export const CHAIN = { rail: 20, roll: 4, lo: 0.68, hi: 0.86, max: 1.15, crank: 0.3, walk: 2.5 };
/** Trimming the tops of a board fence: feet a second down the line, the good zone for the blade, how hard it lifts and drops, and the seconds off the line before it leaves a dip. */
export const TRIM = { walk: 5, lo: 0.34, hi: 0.66, push: 0.9, top: 0.5, slip: 0.35, side: -0.95 };
/** Nailing pickets: how wide one is, how much of a bay the two rails are, how many go up on a tap, how fast the spacer rocks, how flat it has to sit, and the seconds to set the next one. */
export const PICKET = { wide: 3.5, rails: 0.2, tap: 3, rock: 3, flat: 0.35, next: 0.4 };
/** What to nail cedar with. Plain steel turns the wood black. Costs are placeholders. */
export const NAILS = { plain: { name: 'Plain steel', cost: 20 }, dipped: { name: 'Hot-dipped', cost: 45 }, stainless: { name: 'Stainless', cost: 110 } };
export type Nails = keyof typeof NAILS;
/** Side streets off the main road. Every one has the same lot, shifted along x. */
export const STREETS = [{ name: 'Canal St', dx: 0 }, { name: 'Mill St', dx: -120 }, { name: 'Oak St', dx: -240 }];
/** The job the game was built around. Tests use it too. */
export const CLASSIC: JobSpec = { id: 'corner-lot-wood', customer: 'The Harpers', address: '14 Canal St', fence: WOOD, blurb: 'Old fence to tear out, gas line on the lot.', saidFt: 56, actualFt: 64, gateFt: 4, payout: 3200, budgetHours: 24, oldPosts: [15, 45, 60.5], gasLinePost: 5, yardLumber: false, lot: 0, pins: [[177, -14], [177, -14 - 64 * FT]], runs: [64] };
/** What a straight fence goes for, in hundreds. The first stretch carries the setup, so past that each foot is worth less: everybody wants a break on a long one. */
export const LONG = { from: 60, foot: 0.35 };
export const fencePrice = (ft: number) => Math.min(ft, LONG.from) * 0.5 + Math.max(0, ft - LONG.from) * LONG.foot;
/** Tearing out an old fence is work, so it goes on the price. */
export const TEAROUT = { base: 200, post: 40 };
export const NAMES = ['Bakers', 'Harpers', 'Morgans', 'Clarks', 'Youngs', 'Walkers', 'Reids', 'Fosters', 'Grants', 'Coles', 'Pratts', 'Dunns'];
/** Rock is where it is. About one hole in nine, and never the same place twice. */
const rockAt = (seed: number, k: number, i: number) => { let h = Math.imul(seed + 1, 0x9e3779b1) ^ Math.imul(k + 1, 0x85ebca6b) ^ Math.imul(i + 1, 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; return ((h >>> 0) % 100) < 11; };
/** The very first small job is always a bare lot, so a new company can start without a Mammoth. */
/** What jobs pay in this town next to normal. One of the harder terms brings it down. */
export const PAY = { mult: 1 };
/** Three jobs for the morning: a small, a medium and a long one, one on each street. Same seed, same board. */
export function makeBoard(seed: number): JobSpec[] {
  let a = (Math.imul(seed + 1, 2654435761) >>> 0) || 1;
  const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const take = <T>(l: T[]) => l.splice(Math.floor(r() * l.length), 1)[0], names = [...NAMES], lots = [0, 1, 2];
  return [[28, 36, 44], [52, 60, 64, 68], [84, 92, 96]].map((sizes, k) => {
    // the big job is often a backyard: down the side, across the back, and sometimes back up to the house. Every bay is 8 ft so the corners land on posts.
    const bend = k === 2 ? r() : 1, back = [24, 32, 40][Math.floor(r() * 3)], runs = bend < 0.3 ? [60, Math.min(back, 32), 16] : bend < 0.65 ? [60, back] : [sizes[Math.floor(r() * sizes.length)]], corner = runs.length > 1;
    const ft = runs.reduce((x, y) => x + y, 0), n = Math.ceil((ft - 4) / 8), w = (ft - 4) / n, old = r() < (k ? 0.7 : 0.45) && seed + k > 0, gas = k > 0 && r() < 0.6, short = !corner && k > 0 && r() < 0.6;
    const bays = Array.from({ length: n - 1 }, (_, i) => i), picks: number[] = []; for (let i = 0; old && i < k + 1 && bays.length; i++) picks.push(take(bays));
    const skew = (r() - 0.5) * (corner ? 0.05 : 0.16), ax = corner ? 177 : 177 + (r() - 0.5) * 1.2, pins: [number, number][] = [[ax, -14]];
    runs.forEach((len, i) => { const h = skew + i * Math.PI / 2, [x, z] = pins[i]; pins.push([+(x + Math.sin(h) * len * FT).toFixed(2), +(z - Math.cos(h) * len * FT).toFixed(2)]); }); // each run turns left, toward the house
    const oldPosts = old ? [...picks.sort((x, y) => x - y), n - 1].map(b => +(4 + (b + 0.5) * w).toFixed(1)) : [], lot = take(lots);
    const gasPost = gas ? 2 + Math.floor(r() * (n - 2)) : -1, rush = seed >= 2 && r() < 0.34, hours = 9 + 0.23 * ft + (old ? 3 : 0) + (gas ? 0.5 : 0) + (runs.length - 1);
    const kr = r(), kind: Kind = kr < 0.5 ? 'board' : kr < 0.75 ? 'picket' : 'chain';
    const rock = Array.from({ length: n + 2 }, (_, i) => i).filter(i => i > 0 && i !== gasPost && seed > 0 && rockAt(seed, k, i));
    return {
      ...(rush ? { rush } : {}), ...(kind !== 'board' ? { kind } : {}), ...(rock.length ? { rock } : {}), id: `${seed}-${k}`, customer: `The ${take(names)}`, address: `${10 + 2 * Math.floor(r() * 20)} ${STREETS[lot].name}`, fence: KINDS[kind].name, lot,
      blurb: [rush ? 'Rush job: tight hours, and it pays for it.' : '', runs.length === 3 ? 'Three sides, ties back to the house.' : corner ? 'Side and back, one corner.' : '', old ? 'Old fence to tear out.' : 'Bare lot.', gas ? 'Gas line on the lot.' : '', ft <= 44 ? 'Loads out of the yard.' : ''].filter(Boolean).join(' '),
      saidFt: short ? ft - 8 : ft, actualFt: ft, gateFt: 4, payout: Math.round((Math.round(fencePrice(ft) * KINDS[kind].price * (rush ? 1.15 : 1)) * 100 + (runs.length - 1) * 200 + (old ? TEAROUT.base + TEAROUT.post * (k + 2) : 0)) * PAY.mult / 10) * 10, budgetHours: Math.round(hours * (rush ? 0.9 : 1)),
      pins, runs, oldPosts, gasLinePost: gasPost, yardLumber: ft <= 44,
    };
  });
}
/** The job on the go. Picking one on the board copies it in here, so everything reads the same object. */
export const JOB: JobSpec = { ...CLASSIC };
/** A fence of your own, anywhere. The pins are placeholders until you drive the stakes. */
export const ownJob = (runs: number[], ft = runs.reduce((a, b) => a + b, 0)): JobSpec => ({ id: 'own-' + runs.join('-'), customer: 'Your own build', address: 'Anywhere you like', fence: WOOD, blurb: 'No customer. Put it where you want it.', saidFt: ft, actualFt: ft, gateFt: 4, payout: 0,
  budgetHours: Math.round(6 + 0.25 * ft), oldPosts: [], gasLinePost: -1, yardLumber: true, lot: 0, own: true, pins: [[0, 9000], ...runs.map((_, i) => [i + 1, 9000] as [number, number])], runs });
export const GATEKIT = { price: 60 }; // a chain link gate for a gap in the yard fence
/** Old fences that stand around town between the houses north of the road. They come out like anything else. */
export const TOWN: Built[] = [[-99, 1], [3, 1], [71, 1], [173, 1]].map(([x]) => ({ pins: [[x, 16], [x, 16 + 44 * FT]] as [number, number][], runs: [44], town: true }))
  .concat([{ pins: [[-65, 16], [-65, 16 + 44 * FT], [-65 - 32 * FT, 16 + 44 * FT]], runs: [44, 32], town: true }]);
/** A fence standing in the world. `town` is somebody's old one, `done` is the job it came from, `posts` means only the posts are in. Leaning posts, crooked pickets and dips in the tops show. */
export interface Built { pins: [number, number][]; runs: number[]; town?: boolean; kind?: Kind; grade?: Grade; lean?: [number, number][]; bent?: number[]; dips?: number[]; done?: string; sign?: boolean; posts?: boolean }
/** Swaps the bill of materials over to the kind of fence the job calls for. */
export function applyKind(kind: Kind, grade: Grade = 'std') { const k = KINDS[kind], g = GRADES[grade], nm = (n: string) => g.name ? `${g.name} ${n[0].toLowerCase()}${n.slice(1)}` : n, pr = (n: number) => Math.round(n * g.cost * MARKET[stuffOf(kind)] * 100) / 100; PER.rails = k.rails; PER.boards = k.boards; Object.assign(MATS.posts, { name: nm(k.posts[0]), price: pr(k.posts[1]) }); Object.assign(MATS.rails, { name: nm(k.rail[0]), price: pr(k.rail[1]), step: k.rails }); Object.assign(MATS.boards, { name: nm(k.board[0]), step: k.board[1], price: pr(k.board[2]) }); Object.assign(MATS.gate, { name: nm(k.gate[0]), price: pr(k.gate[1]) }); }
export function pickJob(spec: JobSpec) { delete JOB.own; delete JOB.rush; delete JOB.acct; delete JOB.sub; delete JOB.pool; delete JOB.rock; delete JOB.kind; delete JOB.grade; applyKind(spec.kind ?? 'board', spec.grade); Object.assign(JOB, { pins: CLASSIC.pins, runs: [spec.actualFt] }, spec, { oldPosts: [...spec.oldPosts] }); }

/** Trucks you can take. The fourth truck in the yard is the one your crew drives with the stone trailer. */
export const TRUCKS = [
  { id: '19', name: 'the 19', note: 'Newest truck. Quick, but it feels a trailer.', body: 'new', accel: 1.1, top: 1, tow: 0.72, steer: 1, at: [-140, -40, 0] },
  { id: 'yacht', name: 'the Yacht', note: 'Slow off the line, but it pulls a trailer like nothing is back there.', body: 'heavy', accel: 0.8, top: 0.88, tow: 1, steer: 0.92, at: [-151, -17, 1.5708] },
  { id: 'dino', name: 'Dino', note: "Your beat-up '03. Turns on a dime. Hates a trailer.", body: 'old', accel: 0.95, top: 0.9, tow: 0.5, steer: 1.25, at: [-151, -23.5, 1.5708] },
] satisfies { body: 'new' | 'heavy' | 'old'; [k: string]: unknown }[];
export type TruckSpec = typeof TRUCKS[number];

export type Mat = 'posts' | 'rails' | 'boards' | 'bags' | 'gate';
export const MATS: Record<Mat, { name: string; step: number; price: number }> = {
  posts: { name: 'Posts, 4x4', step: 1, price: 20 },
  rails: { name: 'Rails, 2x4', step: 3, price: 8 },
  boards: { name: 'Fence boards, 1x6', step: 8, price: 4 },
  bags: { name: 'Portland bags', step: 1, price: 14 },
  gate: { name: 'Gate kit, 4 ft', step: 1, price: 150 },
};
export const MAT_KEYS = Object.keys(MATS) as Mat[];

export const PER = { rails: 3, boards: 16, bagsPerPost: 1, batch: 5, postsPerYard: 5, maxSpacingFt: 8 };

export const DIG = { frost: 48, minSet: 36, over: 56, max: 62, auger: 16, hand: 4, rockAt: 22, rock: 0.35 }; // inches, inches/sec

export const HOURS = {
  remeasure: 0.25, layout: 0.5, relayout: 0.5, auger: 0.15, handDig: 0.5, setPost: 0.3, straighten: 0.15,
  section: 0.5, rail: 0.2, roll: 0.3, tie: 0.4, trim: 0.3, dab: 0.05, gate: 1, rock: 0.5, clean: 0.25, pull: 0.25, handPull: 1.5, unjack: 0.25, tear: 0.3, swap: 0.1, bucketRun: 0.1, stake: 0.1, respray: 0.05, barrowRun: 0.15, mix: 0.2, setup: 0.3, cut: 0.4, badCut: 0.25, dump: 0.5, gasHit: 3, extraTrip: 1.5,
  perSecond: 0.003, // the clock also runs while you walk and drive
};

// What the yard has on hand each morning. Portland comes from the yard. Lumber for a job this size gets delivered.
export const yardStock = (): Record<Mat, number> => JOB.yardLumber ? { posts: 10, rails: 24, boards: 112, bags: 16, gate: 1 } : { posts: 0, rails: 0, boards: 0, bags: 16, gate: 0 };

/** The bucket that comes with the Mammoth: how many holes of dirt it holds, and how many it scoops in a second. It rolls quicker with no auger hanging off the front. */
export const BUCKET = { holds: 9, scoop: 5, roll: 1.7 };
export const DIRT = { barrow: 3.5, shovel: 1.1, leave: 0.3 }; // in holes' worth; shovel is per second
export const SLEDGE_HITS = 5;
export const TRAFFIC = { cars: 6, speed: 14, lane: 2.5, gap: 4, brake: 6 }; // m/s, metres

/** Bought once with pool money, kept for good. Prices are placeholders. */
export const GEAR = [
  { id: 'barrow', name: 'Big wheelbarrow', note: 'Holds five holes of dirt, not three and a half.', price: 40 },
  { id: 'bit', name: 'Sharp auger bit', note: 'Augers half again as fast and takes a fifth off the digging hours.', price: 60 },
  { id: 'drum', name: 'Bigger mixer drum', note: 'Mixes seven posts a batch, not five.', price: 90 },
  { id: 'nailer', name: 'Second nailer', note: 'You and an employee can both nail, and sections take a fifth less time.', price: 150 },
  { id: 'puller', name: 'Post puller jaws', note: 'Old posts and plugs come out twice as fast, in half the hours.', price: 180 },
];
export function applyGear(owned: string[]) { DIRT.barrow = owned.includes('barrow') ? 5 : 3.5; DIG.auger = owned.includes('bit') ? 24 : 16; PER.batch = owned.includes('drum') ? 7 : 5; SPEED.build = owned.includes('nailer') ? 1.25 : 1; WORK.dig = owned.includes('bit') ? 0.8 : 1; WORK.build = owned.includes('nailer') ? 0.8 : 1; WORK.pull = owned.includes('puller') ? 0.5 : 1; SPEED.pull = owned.includes('puller') ? 2 : 1; }
/** Multipliers that bought gear changes. */
export const SPEED = { build: 1, pull: 1, tie: 1 };
/** How fast an employee works at a middling skill. Skill moves it up or down. */
export const HELPER = { carry: 1.5, shovel: 1, walk: 3, build: 1.6, dig: 3.2, nail: 5, mix: 4, set: 3, hang: 2.5 }; // nail, mix, set and hang are seconds
export const HOSE = 30; // metres of air line
export const TOW = { tongue: 3.6, hitchBack: 3.35, jack: 1.2, accel: 0.72, maxRev: 2.8, reach: 1.7 };
export const MACHINE = { speed: 2.6, turn: 1.7, tool: 1.6 };
export const DELIVERY = { fee: 60, callHours: 0.1, leadSec: 20, unloadSec: 13 };

export const P4P = { ratePerHour: 30, crewShare: 0.5 };

export const DRIVE = {
  accel: 5.2, brake: 11, drag: 0.35, roll: 0.9, maxFwd: 19, maxRev: 5,
  wheelbase: 3.9, steerLow: 0.62, steerHigh: 0.12, yardLimitKmh: 15,
};
