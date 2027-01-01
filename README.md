# Fence Simulator

A 3D browser game about running a fence job: load the truck, drive to site, build it right.
One yard, one street, one 6 ft wood privacy job, with deliveries from the lumber yard.

## Run it

```bash
npm install
npm run dev
```

`npm test` checks the job rules and scoring. `npm run build` makes the site in `dist/`.
`npm run preview`, then `node e2e/play.cjs http://localhost:4173/` has a bot play a full job (needs Playwright).

## Controls

| | Keyboard | Phone |
|---|---|---|
| Walk, steer | WASD or arrows, Shift to run | Joystick |
| Gas, brake | W, S | Pedals |
| Look | Drag | Drag |
| Use, other choice | E, F | Buttons |
| In and out of the truck | Q | Button |
| Clipboard | C | Button |

## Where things are

- `src/config.ts`: every number worth tuning. Prices, hours and P4P rates are **placeholders**.
- `src/job.ts`: job rules and scoring, no graphics, tested.
- `src/world.ts`, `src/models.ts`, `src/fence.ts`, `src/truck.ts`, `src/delivery.ts`: the 3D side.
- `src/main.ts`, `src/ui.ts`: game loop, controls, screens, sound.

Progress saves in the browser on that device. There is no login or server yet.
Do not commit real pricing, P4P rates, crew data, passwords or keys.

## Working together

Make a branch for your change, get it working, then merge to `main`. Every push to `main` is tested, built and published.
