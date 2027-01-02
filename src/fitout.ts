// Fitting out your trucks: what you can bolt on, what it does, and the name on the door. No graphics.
// PLACEHOLDERS: every price here is made up.
import { Books, post, TERMS } from './biz';

export interface Part { id: string; name: string; note: string; price: number; works?: boolean; spot?: string }
/** `works` parts help on the job. The rest are for looks. Two parts with the same `spot` cannot both be on. */
export const PARTS: Part[] = [
  { id: 'letters', name: 'Your name on the truck', note: 'Lettering and a stripe on the doors and tailgate. People see you around town, so they will pay a bit more.', price: 900, works: true },
  { id: 'rack', name: 'Ladder rack', note: 'Everything slides on and off. Loading and unloading this truck goes twice as fast.', price: 1400, works: true },
  { id: 'box', name: 'Toolbox', note: 'Hinges, screws and bits always on board. Repair calls with this truck use a quarter of the material.', price: 600, works: true },
  { id: 'air', name: 'Air horn', note: 'Cars in front get out of the way quicker, and everybody hears you.', price: 800, works: true },
  { id: 'light', name: 'Amber light bar', note: 'Flashes when you are parked at a job. For looks.', price: 1200 },
  { id: 'bar', name: 'Push bar and driving lights', note: 'A tough front end. For looks.', price: 1500 },
  { id: 'alloy', name: 'Polished wheels', note: 'Shiny. For looks.', price: 2200, spot: 'wheels' },
  { id: 'mud', name: 'Black wheels and mud tires', note: 'Mean. For looks.', price: 2600, spot: 'wheels' },
  { id: 'stacks', name: 'Chrome stacks', note: 'Two pipes up behind the cab. For looks.', price: 1800 },
];
export const FIT = { lift: 1.02, load: 2, kit: 0.25 };
export const COLORS = [['Orange', '#e2601a'], ['Black', '#1d2023'], ['Blue', '#1f4f8f'], ['Green', '#23663f'], ['Red', '#a8261c']] as const;
export const NAME_MAX = 22;

/** Only a truck of your own. Nobody bolts parts on a lease. */
export const yours = (b: Books, truck: string) => b.mode === 'test' || truck === 'dino' || b.assets.includes(truck);
export const fitted = (b: Books, truck: string, id: string) => yours(b, truck) && !!b.fit?.[truck]?.includes(id);
export const partsOn = (b: Books, truck: string) => yours(b, truck) ? PARTS.filter(p => b.fit?.[truck]?.includes(p.id)) : [];
/** What everything on this truck would sell for. */
export const fitWorth = (b: Books, truck: string) => b.mode === 'test' ? 0 : partsOn(b, truck).reduce((t, p) => t + Math.round(p.price * TERMS.resale), 0);
/** In testing the parts are free, so you can try them all. */
export const priceOf = (b: Books, p: Part) => b.mode === 'test' ? 0 : p.price;
/** The part this one would push off the truck. */
export const swaps = (b: Books, truck: string, id: string) => { const p = PARTS.find(x => x.id === id)!; return p.spot ? partsOn(b, truck).find(x => x.spot === p.spot && x.id !== id) : undefined; };
export function bolt(b: Books, truck: string, id: string): boolean {
  const p = PARTS.find(x => x.id === id); if (!p || !yours(b, truck) || fitted(b, truck, id) || b.cash < priceOf(b, p)) return false;
  const off = swaps(b, truck, id); if (off) unbolt(b, truck, off.id);
  b.fit = { ...b.fit, [truck]: [...(b.fit?.[truck] ?? []), id] }; if (priceOf(b, p)) post(b, `Truck: ${p.name.toLowerCase()}`, -p.price); return true;
}
export function unbolt(b: Books, truck: string, id: string): boolean {
  if (!fitted(b, truck, id)) return false; const p = PARTS.find(x => x.id === id)!;
  b.fit = { ...b.fit, [truck]: b.fit![truck].filter(x => x !== id) }; if (b.mode !== 'test') post(b, `Sold: ${p.name.toLowerCase()}`, Math.round(p.price * TERMS.resale)); return true;
}
/** Any truck of yours with your name on it is a rolling sign. One is enough. */
export const seen = (b: Books) => Object.keys(b.fit ?? {}).some(t => fitted(b, t, 'letters')) ? FIT.lift : 1;
export const loadRate = (b: Books, truck: string) => fitted(b, truck, 'rack') ? FIT.load : 1;
export const kitCost = (b: Books, truck: string, cost: number) => Math.round(cost * (fitted(b, truck, 'box') ? FIT.kit : 1));

/** What the player typed, made safe to paint on a door: one line, no odd characters, not too long. */
export const cleanName = (s: string) => [...s.normalize('NFC').replace(/[^\p{L}\p{M}\p{N} &'’.,+\-]/gu, ' ').replace(/\s+/g, ' ').trim()].slice(0, NAME_MAX).join('').trim();
export const NO_NAME = 'Fences';
export const nameOf = (b: Books) => b.brand?.name || NO_NAME;
export const colorOf = (b: Books) => COLORS[b.brand?.color ?? 0]?.[1] ?? COLORS[0][1];
export function setBrand(b: Books, name: string, color = b.brand?.color ?? 0) { b.brand = { name: cleanName(name), color: color in COLORS ? color : 0 }; }
