// The fences you built for customers, and where they stand around town. No graphics in here.
import { Built, FT, Grade, JobSpec, Kind, STREETS } from './config';
import type { Job } from './job';

/** One finished fence. `pins` are where you staked it. Once the lot is needed for the next job on that street it shows in a yard close by, and `plot` says which. */
export interface Done { id: string; day: number; customer: string; address: string; fence: string; lot: number; pins: [number, number][]; runs: number[]; kind?: Kind; grade?: Grade; score: number; stars: number; said: string; lean?: [number, number][]; bent?: number[]; dips?: number[]; plot?: number }

/** Yards on each street with room for a fence: where its first post goes, in the street's own metres, and which way it runs (0 is away from the main road, a quarter turn is toward the houses on the east side). Every one has 30 m ahead and 12 m to the left for a corner. */
export const PLOTS: { x: number; z: number; h: number; short?: boolean }[] = [
  { x: 178, z: -54, h: Math.PI / 2 }, { x: 208, z: -14, h: 0 }, { x: 155, z: -38, h: -Math.PI / 2, short: true }, { x: 178, z: -92, h: Math.PI / 2 },
  { x: 155, z: -66, h: -Math.PI / 2, short: true }, { x: 208, z: -50, h: 0 }, { x: 179, z: -101, h: -Math.PI / 2 },
];
/** Oak St backs onto your own yard, so nothing fits behind its west side. */
export const plotsOn = (lot: number) => PLOTS.map((_, i) => i).filter(i => !(PLOTS[i].short && STREETS[lot].dx < -200));

/** The same fence, post for post, with its first post on the plot. */
export function onPlot(pins: [number, number][], lot: number, plot: number): [number, number][] {
  const P = PLOTS[plot], [a, b] = pins[0], c = Math.cos(P.h), s = Math.sin(P.h), r = (n: number) => Math.round(n * 100) / 100;
  return pins.map(([x, z]) => [r(P.x + STREETS[lot].dx + (x - a) * c - (z - b) * s), r(P.z + (x - a) * s + (z - b) * c)]);
}
/** Write down a fence that just got finished, mistakes and all. */
export function putUp(list: Done[], spec: JobSpec, day: number, r: { score: number; stars: number; said: string }, j?: Job): Done[] {
  const dx = STREETS[spec.lot].dx, lean = (j?.holes ?? []).flatMap((h, i): [number, number][] => Math.abs(h.lean) > 0.3 ? [[i, Math.round(h.lean * 100) / 100]] : []);
  const d: Done = { id: spec.id, day, customer: spec.customer, address: spec.address, fence: spec.fence, lot: spec.lot, pins: spec.pins.map(([x, z], i) => (j?.stakes[i] ?? [x + dx, z]).map(n => Math.round(n * 100) / 100) as [number, number]), runs: [...spec.runs], score: r.score, stars: r.stars, said: r.said,
    ...(spec.kind ? { kind: spec.kind } : {}), ...(spec.grade ? { grade: spec.grade } : {}), ...(lean.length ? { lean } : {}), ...(j?.bent?.length ? { bent: [...j.bent] } : {}), ...(j?.tops?.length ? { dips: [...j.tops] } : {}) };
  return [...list, d];
}
/** Clears the lots that are needed (`busy`) and keeps one fence to a lot. When every yard on the street has one, the oldest makes room. Returns the same list if nothing moved. */
export function settle(list: Done[], busy: number[]): Done[] {
  let out = list;
  for (let lot = 0; lot < STREETS.length; lot++) {
    const here = list.filter(d => d.lot === lot && d.plot === undefined), stay = busy.includes(lot) ? undefined : here[here.length - 1];
    for (const d of here) { if (d === stay) continue;
      const taken = out.filter(o => o.lot === lot && o.plot !== undefined), free = plotsOn(lot).find(i => !taken.some(o => o.plot === i)), old = free === undefined ? taken[0] : undefined;
      out = out.filter(o => o !== old).map(o => o === d ? { ...d, plot: free ?? old!.plot } : o); }
  }
  return out;
}
export const standsAt = (d: Done): Built => ({ pins: d.plot === undefined ? d.pins : onPlot(d.pins, d.lot, d.plot), runs: d.runs, kind: d.kind ?? 'board', grade: d.grade, lean: d.lean, bent: d.bent, dips: d.dips, done: d.id, sign: d.stars >= 4 });
/** Everywhere a fence could end up, so nothing else gets planted there. */
export const reach = (): [number, number][][] => STREETS.flatMap((_, lot) => plotsOn(lot).flatMap(p => { const a = 177, z = -14, far = z - 96 * FT, mid = z - 60 * FT; return [[[a, z], [a, far]], [[a, z], [a, mid], [a + 40 * FT, mid], [a + 32 * FT, mid], [a + 32 * FT, mid + 16 * FT]]].map(l => onPlot(l as [number, number][], lot, p)); }));
