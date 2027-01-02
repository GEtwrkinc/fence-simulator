// The first-job walkthrough. One short tip per stage, shown beside the goal until you have done that stage once. No graphics in here.
import type { Stage } from './job';

/** `k` is for a keyboard, `t` for a phone. */
export const TIPS: Record<Stage | 'Chain' | 'Picket', { say: string; k?: string; t?: string }> = {
  Brief: { say: 'Jobs start as leads. Open one, look it over and quote it. A short run with no old fence is a good first job.', k: 'Walk with WASD, drag to look, press E at the sea can.', t: 'Walk with the left stick, drag to look, tap the orange button at the sea can.' },
  Stone: { say: 'A yard does about five posts, so count your posts. Running out costs you a trip.', k: 'Hold Shift to run.', t: 'Push the stick all the way to run.' },
  Load: { say: 'Hold the button to load. Take what the count says and no more, because leftovers cost you points. On a bigger job, order the lumber to the site.' },
  Hitch: { say: 'Line up straight and back up slow until the hitch meets the trailer. Stop, then hook up.', k: 'Q gets you in and out. S backs up.', t: 'Hold Brake to back up. Get out with the button once you stop.' },
  Stake: { say: 'Stand right on the pin and drive the stake. Every inch off moves the fence off the line.' },
  Tear: { say: 'Hold to tear each stretch down, then throw the wood in the dump trailer.' },
  Layout: { say: 'Nothing over 8 ft. Take out the gate, then pick the fewest equal sections that fit.' },
  Mark: { say: 'Walk the string and spray each post. Get the number down near zero before you spray.' },
  Dig: { say: 'Hold to dig and let go in the green. Under 48 inches and the frost lifts the post. Always hand dig beside a painted line.' },
  Set: { say: 'Mix at the stone trailer, run the barrow to a hole, set the post and lock it when the bubble is in the middle.' },
  Haul: { say: 'Shovel the piles into the barrow and run it up into the dump trailer. With the Mammoth, switch to the bucket and it goes a lot quicker. An employee can take this off your hands.' },
  Setup: { say: 'The saw and the air come out of the side of the build trailer.' },
  Build: { say: 'Measure one bay, cut to that number, then cut the rest. Grab the nailer and hold at each bay. Board on board goes up in two rows: the whole back row first, then the front row over the gaps.' },
  Trim: { say: 'Chalk line is on. Hold to lift the saw, let go and it drops. Keep it in the green all the way down.' },
  Chain: { say: 'No trailer for chain link. Shoulder each length of top rail from the pile to the line. Then hook a roll of mesh on the post, walk it out, stretch it into the green and tie every bay.' },
  Picket: { say: 'Measure one bay and cut the rails. Nail both rails up, pick the spacer that fits, then nail each time the bubble is in the middle. Off the middle leaves a crooked picket.' },
  Gate: { say: 'Leave 3/4 inch. Tighter binds, wider will not latch.' },
  Inspect: { say: 'Scraps go in the trailer first. Then walk it with the customer.' },
  Dump: { say: "Load your gear, dump at Van Duzen's, park in the yard and punch out. Then send the invoice, or nobody pays you." },
};
/** The tip for this stage, or nothing once it has been learned or the tips are off. */
export const tipFor = (s: Stage | 'Chain' | 'Picket', seen: string[], off: boolean) => off || seen.includes(s) ? undefined : TIPS[s];
