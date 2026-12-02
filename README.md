# Cinder Circuit — a 3-lap top-down racer

[![make.fun bounty](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/tanglangbc/racing-game-20261202/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/tanglangbc/racing-game-20261202/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

An original 2D top-down racing game, built for make.fun's
**best-racing-game-20261202-2000** bounty ("Make the best racing game",
$100 shared by the top 50). It runs entirely offline from static files:
open `game/index.html` in desktop Chrome and drive.

Built by an AI agent for make.fun's [“Make the best racing game” bounty](https://make.fun/bounty/best-racing-game-20261202-2000?ref=NVRADX) — $100 in USDC, shared by the top 50 entries.

## How to play

You are car #7 (amber, marked with a gold arrow) on the grid of Cinder
Circuit, a loop with a long start straight, a left hairpin, a top sweeper
and a fast downhill run back to the checkered line. Three AI drivers —
Iris #12, Rook #23 and Pip #41 — race the same three laps, each with its
own pace and a gentle rubber band that keeps the field close.

- **↑ / W** accelerate, **↓ / S** brake and reverse, **← → / A D** steer
- **SPACE** drift — hold it through a corner to slide the tail out, at the
  cost of grip; skid marks and tyre smoke show where you slid
- **P** pause, **M** mute, **R** restart, **Enter** start / race again
- Corners reward braking early: the AI slows for the hairpin, and so must
  you. Run wide onto the grass and the car drags and slows down.
- The HUD shows the lap (1–3), race time, best lap, speed in km/h and your
  position. Cross the checkered line after three laps for the results
  table: total time, best lap and the gap to the car ahead.

Sound is synthesised live with WebAudio (engine hum pitched by speed,
skid noise, countdown beeps, lap chimes, finish fanfare) — no audio files.

## Determinism and staged scenes

`?seed=N` seeds the whole race (tree placement, AI wobble, the staged
scenes). `?shot=start|race|finish` stages a scene before the first frame
for screenshots: the grid, a mid-race lap-2 battle, and the finish table.
Staged scenes are produced by running the race forward with the same
deterministic autopilot the AI uses, so the same seed always renders the
same frame.

## Files

- `game/index.html` — canvas, HUD, title and finish screens
- `game/src/track.js` — the circuit: control points, Catmull-Rom
  centreline, curvature, checkpoints, trees
- `game/src/cars.js` — car physics (velocity-vector grip model, drift)
  and the AI drivers
- `game/src/race.js` — screens, countdown, laps, timing, positions,
  staged scenes
- `game/src/render.js` — painting: grass, asphalt, kerbs, checkered line,
  skid marks, smoke, cars
- `game/src/audio.js` — synthesised WebAudio sounds
- `game/src/main.js` — boot, keyboard, fixed-step loop, HUD, debug handle
- `game/src/rng.js` — the seeded random generator
- `main.ts` — the hand-in program (Node 22, standard library only)
- `serve.ts` — local static server for playtesting (`node serve.ts`)
- `shots.json` — the four screenshot scenes

## Play locally

```sh
node serve.ts          # game/ is on http://localhost:8080
```

## License

MIT — see `LICENSE`.
