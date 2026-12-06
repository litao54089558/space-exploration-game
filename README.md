[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/litao54089558/space-exploration-game/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/litao54089558/space-exploration-game/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

# Farlight Survey

Pilot the survey skiff **Kestrel** through the Veil Reach, a procedurally charted star
map. Scan fourteen sites, haul their resources home to Beaconhome station, and bank
credits before the six-minute expedition clock runs out.

[Play it on make.fun](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

## How it plays

- **Thrust and drift** — WASD / arrow keys fly the skiff with real inertia. Every second
  of thrust burns fuel, so a route is a decision: the richest sites sit farthest from home.
- **Scan** — hold near an uncharted site and the scan ring fills. A finished scan charts
  the site, loads its resources into your hold, and writes the find into the discovery log.
- **Bank** — dock at Beaconhome to refuel and convert cargo to credits. Gas giants refuel
  a skimming ship, but their gravity pulls you in.
- **Discoveries change the next move** — charting an anomaly or a derelict triangulates a
  hidden site onto your chart; a derelict's chart marks the richest uncharted site.
- **Hazards** — drifting asteroids dent the hull, solar flares drain it, and an empty tank
  far from help means the tug tows you home for a fee.
- **Deep ping** — Space spends 5 fuel to point at the nearest hidden signal.
- **Mouse** — click a planet to target it, click empty space to set a waypoint. P pauses,
  M mutes, R restarts from the summary screen.

Ranks run from Greenhorn Scout to Legend of the Veil by banked credits.

## Run it locally

```sh
node serve.ts
# open http://localhost:8080
```

The game is plain static files under `game/` (one canvas, ES modules, no libraries, no
network requests) with synthesized WebAudio sounds. `main.ts` copies `game/` and
`screenshots/` to the output directory and writes `dossier.json` with the vendored
make.fun library:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Files

- `game/src/config.js` — every tunable number (world, ship, fuel, sites, ranks)
- `game/src/random.js` — seeded RNG so one seed always builds the same Reach
- `game/src/world.js` — world generation and the rules: physics, scanning, banking,
  hazards, rescue, the expedition clock
- `game/src/input.js` — keyboard and mouse
- `game/src/render.js` — everything drawn: nebulae, planets, the skiff, HUD, log, minimap
- `game/src/audio.js` — synthesized WebAudio sounds, no sound files
- `game/src/shots.js` — the screenshot autopilot (plays the real rules forward)
- `game/src/main.js` — boot, the fixed-step loop, screens, `?shot=` scenes
