# Fence Simulator

A 3D browser game about running a fence job the way a crew really does it.
One yard, the lawn care place next door, one street and one 6 ft wood privacy job.

## A day in the game

1. Read the job board. Take the customer's number or have it taped.
2. Next door: tell the yard guy how much sand and stone you want. Your second truck gets loaded and meets you at the job.
3. Order the lumber to the site, load portland from the yard, back up to the dump trailer and hook on.
4. On site: tape it, pull the old posts and auger the holes with the Mammoth. Hand dig at the gas line.
5. Mix at the stone trailer, run the barrow to the holes, set and plumb.
6. Shovel the dirt into the barrow and run it up into the dump trailer. Build, hang the gate, load the scraps.
7. Walk it with the customer, load the gear, dump next door (wood crate, concrete crate, dirt pile), park and punch out.

## Run it

```bash
npm install
npm run dev
```

`npm test` checks the job rules and scoring. `npm run build` makes the site in `dist/`.
`npm run preview`, then `node e2e/play.cjs http://localhost:4173/` has a bot play a full day (needs Playwright). Add `trust` after an output folder for the sloppy run.

## Controls

| | Keyboard | Phone |
|---|---|---|
| Walk, steer, run the Mammoth | WASD or arrows, Shift to run | Joystick |
| Gas, brake | W, S | Pedals |
| Look | Drag | Drag |
| Use, other choice | E, F | Buttons |
| In and out of the truck | Q | Button |
| Clipboard | C | Button |

## Where things are

- `src/config.ts`: every number worth tuning. Prices, hours and P4P rates are **placeholders**.
- `src/job.ts`: job rules and scoring, no graphics, tested.
- `src/world.ts`, `src/models.ts`, `src/fence.ts`, `src/truck.ts`, `src/delivery.ts`: the 3D side.
- `src/rig.ts`: the dump trailer and towing, the Mammoth, the wheelbarrow, and the second truck with the stone trailer.
- `src/main.ts`, `src/ui.ts`: game loop, controls, screens, sound.

Progress saves in the browser on that device. There is no login or server yet.
Do not commit real pricing, P4P rates, crew data, passwords or keys.

## Working together

Make a branch for your change, get it working, then merge to `main`. Every push to `main` is tested, built and published.
