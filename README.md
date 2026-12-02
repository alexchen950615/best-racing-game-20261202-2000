# Apex Drift GP

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/alexchen950615/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/alexchen950615/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

**Apex Drift GP** — a top-down arcade racer for the make.fun best racing game bounty. Six cars on the grid, three laps, one winner. Pick one of three tracks and one of three cars that drive differently, then fight through the field: brake early for the hairpins, drift the sweepers, ride the cyan boost pads, and mind the kerbs — the pack stays close all race thanks to rubber-band AI, so it is never over until the line.

The game shows what a racing game needs at a glance: a track you can recognise from one screenshot, a car on it, a lap counter, a speed readout, live standings, a minimap and a finish line that means something. Procedural WebAudio sound effects (engine, skid, countdown, boost, fanfare), no audio files, no network requests — plain static files under `game/`.

## How to play

- **Drive** — Arrows or WASD. `Space` (or Shift) is the handbrake: hold it through a corner to drift, with a small speed reward for holding a clean one.
- **Race** — 3 laps against 5 AI rivals (VEX, NOVA, ORION, JUNO, PIXEL), each with their own skill and car. You start last, P6.
- **Tracks** — Sunset Loop (fast and flowing), Harbor Hairpins (brake early or kiss the wall), Neon Ridge (long S-curves, one flat-out straight).
- **Cars** — Comet GT (balanced), Falcon S (fastest, slides wide), Badger X (grippy, rockets off the line).
- **Boost pads** — cyan chevrons on the road give you a surge. Off the asphalt you slow down fast; scrape a wall and you lose speed and spark.
- `P` pauses · `M` mutes · `R` restarts · `Enter` confirms · `1`/`2`/`3` pick a track on the menu.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 — no build step, no network requests, every file the game loads lives under `game/`.

## Files

- `game/index.html` — page and canvas
- `game/src/config.js` — tracks, cars, drivers, tuning and palette
- `game/src/track.js` — Catmull-Rom track geometry, boost pads, kerbs, decor
- `game/src/car.js` — car physics (steer, grip, drift, walls) and silhouettes
- `game/src/ai.js` — AI drivers: racing line, corner speed, mistakes, rubber band
- `game/src/world.js` — grid, countdown, laps, positions, timing, results
- `game/src/render.js` — camera, track, HUD, minimap, menus, results
- `game/src/audio.js` — WebAudio synth sound effects (no audio files)
- `game/src/input.js` — keyboard + mouse input
- `game/src/shots.js` — deterministic screenshot presets (`?shot=start|race|battle|finish`)
- `game/src/main.js` — boot and the one game loop
- `main.ts` — hand-in program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`
- `shots.json` — the four screenshot scenes
- `serve.ts` — tiny static server for local play

The four images under `screenshots/` are real renders of this code in a browser: the lights about to go out on the grid (cover), a mid-pack fight on Sunset Loop, a hairpin battle on Harbor Hairpins, and the results table after a close finish.

## License

MIT — see `LICENSE`.

<sub>Entered on [make.fun](https://make.fun/?ref=seh6ntm2&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
