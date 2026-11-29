[![Bengkel Gravitasi](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![Rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/hidrasi/physics-sandbox-3d/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![Reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/hidrasi/physics-sandbox-3d/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

# Bengkel Gravitasi — Sandbox Fisika 3D

Entry for [Make the best physics sandbox game](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300) on make.fun.

A 3D physics sandbox that runs offline in a desktop browser. Build with wooden
blocks, planks, steel, stone and iron balls on two slabs split by a canyon,
then test your construction: fire the cannon at a Jenga tower, roll a ball
across a bridge you built, or stack the tallest tower you can in 90 seconds.

## What it is

- **Custom rigid-body physics** (`game/src/physics.js`): boxes and spheres with
  gravity, SAT collision, sequential-impulse solving, friction, restitution and
  sleeping — written from scratch, deterministic, fixed timestep.
- **Three.js 3D world** (`game/src/world.js`): dusk lighting with soft shadows,
  a procedural sky environment map, bloom and depth of field, fog, a red barn
  on the horizon.
- **Four ways to play**: Sandbox Bebas (free build), Runtuhkan Menara (knock a
  tower down with 3 cannon shots), Uji Jembatan (bridge the canyon, roll a ball
  across), Menara Tertinggi (stack 6 m in 90 seconds).
- **Precise controls**: snap-to-grid placement with a ghost preview, grab and
  move bodies, delete, orbit/zoom/pan camera, cannon aiming with a trajectory
  preview, gravity slider, slow motion.
- **Synthesized sound** (`game/src/audio.js`): impact thuds, cannon booms and
  win chimes, all WebAudio — no audio files.

## Controls

- `1–5` pick a part · click to place (0.3 m snap grid) · mouse wheel rotates
- Drag to orbit · Shift+drag to pan · wheel to zoom
- `V` move a placed part · `X` delete a part · `C` cannon mode
- Arrow keys aim the cannon · `Space` fire · `G` gravity · `T` slow motion
- `R` restart the mode · `M` mute · `H` help

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

## Hand it in

`main.ts` (Node 22) copies `game/` and `screenshots/` to `/output` and writes
`/output/dossier.json` with the kit's `buildDossier`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
