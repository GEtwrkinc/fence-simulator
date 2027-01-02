# Fence Simulator: working rules

A browser game about running a small fence company: find the jobs, quote them, build them, bill them.
Live at https://getwrkinc.github.io/fence-simulator/. Every push to `main` is tested, built and published by GitHub Actions.

## Rules that do not bend

- **This repo is public.** Every price, wage, rate and hour in the game is a made-up placeholder. Never commit real pricing, real pay rates, real supplier or customer names, real people, or any key or password.
- The made-up town and the names already in the game stay as they are.
- **Graphics come last.** Only fix a visual if it blocks play.
- **No backend, logins or multiplayer** until the game itself is done. GitHub Pages only.
- **Old saves do not matter** while this is in testing. Bump the save key in `src/main.ts` when the save shape changes.
- Push straight to `main`. No pull requests.
- Take ideas and mechanics from other simulator games, never their names, art, levels or look.

## The direction

An owner-operator grind. You start with a beat-up truck and a dump trailer, earn money, then buy, lease or sell better equipment and hire employees (not whole crews). Testing mode starts with everything unlocked. Jobs never arrive sold: they are leads you quote. It is always summer, with weather but no seasons.

## Writing in the game

Plain, short, trade language. The in-game ledger is "the books". No brand names for software or suppliers.

## How the code is laid out

- `src/config.ts`: every number worth tuning, job specs and the daily job board.
- `src/job.ts`: job rules and scoring. No graphics. Tested in `src/job.test.ts`.
- `src/biz.ts`: the company: leads, quotes, invoices, bank, equipment, wear, skills, reviews, weather. No graphics. Tested in `src/biz.test.ts` and, for the shop, `src/shop.test.ts`.
- `src/fix.ts`: small repair calls. Tested in `src/fix.test.ts`.
- `src/away.ts`: employees running a signed job without you. Tested in `src/away.test.ts`.
- `src/phone.ts`: calls from that crew that the owner answers. Tested in `src/phone.test.ts`.
- `src/pool.ts`: pool fences and the inspector. Tested in `src/pool.test.ts`.
- `src/account.ts`: the builder account: the deal, strikes, bonus and losing it. Tested in `src/account.test.ts`.
- `src/town.ts`: the fences you built that still stand around town, and which yard each one is in. Tested in `src/town.test.ts`. `src/standing.ts` draws them, each fence baked down to a few meshes so a full town stays cheap on a phone.
- `src/fitout.ts`: bolt-on truck parts, what they do, and the company name on the door. Tested in `src/fitout.test.ts`. `src/fitout3d.ts` draws them and runs the truck lights. Parts hang off the mounts the truck body gives. The name is player input: it never goes through `innerHTML`.
- `src/coach.ts`: the first-job tips, one per stage.
- `src/main.ts`, `src/ui.ts`: game loop, controls, screens, sound.
- `src/world.ts`, `src/models.ts`, `src/fence.ts`, `src/truck.ts`, `src/rig.ts`, `src/traffic.ts`, `src/delivery.ts`, `src/helper.ts`: the 3D side.
- `src/pickup.ts`: the pickup bodies, drawn from cross-sections and merged into a few meshes each. One `STYLE` per body (`new`, `heavy`, `old`; `fleet` is the yard's). Every truck the player owns is white. No maker's names, badges or grilles. `mounts` says where add-ons bolt on.
- `src/surface.ts`: wood, grass, gravel and so on: pictures with bumps, laid out in metres. Make a material with `made('wood')`. The photos are in `src/photos` (free licence only, see the README there) and replace the drawn pictures once they load. `src/look.ts`: shadow edges, dark corners and the colour grade, all inside the normal draw. `src/sky.ts`: one sky per kind of weather, which also lights the shade and shows in steel, paint and glass.
- Put new rules in `job.ts` or `biz.ts` with a test, then wire them into `main.ts`.

## Checking your work

```bash
npx tsc --noEmit
npx vitest run
npx vite build
npx vite preview --port 4173 --strictPort
```

With the preview running, a bot plays a whole job through the real controls:

```bash
node e2e/play.cjs http://localhost:4173/ /tmp/shots ask report
```

It should end with a score out of 100 and `page errors: []`. Environment switches pick the case:
`JOB=0|1|2` (small, medium, long), `DAY=n` (which board and weather), `GRIND=1` (grind start, add `MM=1` to lease a Mammoth; without it the bot digs and pulls old posts by hand), `HAND=1` (with `GRIND=1`: turn down the Mammoth on an old-post job), `HELPER=1` (hire both employees and hand them the work), `UP=1` (pitch the better material), `KIND=board|picket|chain` (that fence, straight and sunny, or with `SHAPE` or `POOL` the first one that matches), `SHAPE=L|U`, `OWN=1|L` (a fence of your own), `AFTEROWN=1` (start a fence of your own and drop it first), `SECOND=1` (sell a second job after dig day and keep both on the schedule), `SEND=1` (after dig day, send both employees to run a second job without you, and answer their phone call), `LOADED=1` (own the shop with every upgrade and the trailer loaded the night before; `trust` too, for a number that was short), `TERMS=cheap+dear` (finish a company, start over on those terms and play the first job; also `slow`), `ACCT=1` (take the builder's deal and finish the last fence of it), `POOL=1|fail` (a pool fence, done right or all wrong), `BUCKET=1` (clean up the dirt with the Mammoth), `SUB=1` (sub work on lent gear), `BUY=1` (buy the lumber ahead), `FIX=gate|post|section` (one repair call, nothing else), `SLOPPY=1` (every build choice wrong), `NICE=1` (with `UP=1`: stainless nails), `BIG=1` (sell the longest job on the board first), `FITOUT=1` (every part on the truck, a name on the door, and the horn), `TOWN=1` (every yard in town already has a fence of yours in it), `TOUCH=1` (phone screen, every press through the on-screen stick, pedals and buttons; `SIZE=740x340` for another size).

`node e2e/career.cjs http://localhost:4173/ 5` plays five grind jobs in a row and prints the money. Add `HELPER=1` for a crew, `BIG=1` for the long jobs, `ACCT=1` to take builder work first and sign their deal, `LATE=1` with `RESUME=1` and a late company in the file to run four employees, the shop and the builder off the board, `RESUME=1` to carry on with the company in the file. `src/pace.test.ts` plays 30 to 45 jobs through the money rules alone in under a second, so check there first when you change a price.

`node e2e/monkey.cjs http://localhost:4173/ 3000 2` presses buttons at random on every sheet of a late company (last number is the seed) and checks the books after each press. It builds nothing by hand.

Add `?debug` to the game's address to get `window.sim` for poking at state.

Run the tests and at least one bot job before every push, and say plainly what was not tested.
