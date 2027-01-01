// Every number worth tuning lives here.
// PLACEHOLDERS: prices, hours and P4P rates are made up. This repo is public, so no real ones go in.
export const FT = 0.3048;

export const JOB = {
  id: 'corner-lot-wood',
  customer: 'The Harpers',
  address: 'Corner lot, end of the street',
  fence: '6 ft wood privacy, board on board',
  saidFt: 56,
  actualFt: 64,
  gateFt: 4,
  payout: 6000,
  budgetHours: 24,
  oldPosts: [15, 45, 60.5], // feet along the line; the last one is the corner, with the big plug
  gasLinePost: 5, // post index the painted gas line runs past
};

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

export const DIG = { frost: 48, minSet: 36, over: 56, max: 62, auger: 16, hand: 4 }; // inches, inches/sec

export const HOURS = {
  remeasure: 0.25, layout: 0.5, relayout: 0.5, auger: 0.35, handDig: 0.8, setPost: 0.3,
  section: 0.5, gate: 1, clean: 0.25, pull: 0.25, barrowRun: 0.15, mix: 0.2, setup: 0.3, cut: 0.4, badCut: 0.25, dump: 0.5, gasHit: 3, extraTrip: 1.5,
  perSecond: 0.004, // the clock also runs while you walk and drive
};

// What the yard has on hand each morning. Portland comes from the yard. Lumber for a job this size gets delivered.
export const YARD_STOCK: Record<Mat, number> = { posts: 0, rails: 0, boards: 0, bags: 12, gate: 0 };

export const DIRT = { barrow: 3.5, shovel: 1.1, leave: 0.3 }; // in holes' worth; shovel is per second
export const SLEDGE_HITS = 5;
export const HOSE = 30; // metres of air line
export const TOW = { tongue: 3.6, hitchBack: 3.35, jack: 1.2, accel: 0.72, maxRev: 2.8, reach: 1.7 };
export const MACHINE = { speed: 2.6, turn: 1.7, tool: 1.6 };
export const DELIVERY = { fee: 60, callHours: 0.1, leadSec: 20, unloadSec: 13 };

export const P4P = { ratePerHour: 30, crewShare: 0.5 };

export const DRIVE = {
  accel: 5.2, brake: 11, drag: 0.35, roll: 0.9, maxFwd: 19, maxRev: 5,
  wheelbase: 3.9, steerLow: 0.62, steerHigh: 0.12, yardLimitKmh: 15,
};
