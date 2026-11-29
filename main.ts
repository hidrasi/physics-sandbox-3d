// Bengkel Gravitasi — a make.fun best-physics-sandbox-game-20261129-0300 entry
// (Node 22, standard library only). The game is this directory's game/ folder:
// a 3D Three.js physics sandbox that a desktop browser loads offline
// (game/index.html and its ES modules, the vendored three.js module and
// post-processing modules under game/vendor/, plus the vendored cannon-es
// physics library game/vendor/cannon-es.min.js — the game runs its rigid-body
// simulation on cannon-es, no network request). This program hands it in: it
// copies game/ and screenshots/ from beside this file to /output and writes
// /output/dossier.json, the summary the judge reads, with the vendored
// make.fun library.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Validate the hand-in before copying: the game entry point must exist, the
// vendored Three.js the page loads must be there, and the screenshots must be
// 3 or 4 JPEG/PNG files within the gate's size cap.
const gameDir = join(here, 'game');
if (!existsSync(join(gameDir, 'index.html'))) {
  throw new Error('game/index.html is missing: the game cannot be handed in without it');
}
if (!existsSync(join(gameDir, 'vendor', 'three.module.min.js'))) {
  throw new Error('game/vendor/three.module.min.js is missing: the game loads Three.js from it');
}
if (!existsSync(join(gameDir, 'vendor', 'cannon-es.min.js'))) {
  throw new Error('game/vendor/cannon-es.min.js is missing: the game runs its physics on cannon-es from it');
}
// The gate caps game/ at 48 MiB in all; refuse a hand-in that would exceed it.
let gameBytes = 0;
let gameFiles = 0;
(function countGame(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) countGame(path);
    else {
      gameFiles++;
      gameBytes += statSync(path).size;
    }
  }
})(gameDir);
if (gameFiles > 993) throw new Error(`game/ holds ${gameFiles} files, over the 993 cap`);
if (gameBytes > 50331648) throw new Error(`game/ is ${gameBytes} bytes, over the 48 MiB cap`);
const shotsDir = join(here, 'screenshots');
const shots = existsSync(shotsDir) ? readdirSync(shotsDir).filter((name) => !name.startsWith('.')) : [];
if (shots.length < 3 || shots.length > 4) {
  throw new Error(`screenshots/ must hold 3 or 4 images, found ${shots.length}`);
}
for (const shot of shots) {
  const size = statSync(join(shotsDir, shot)).size;
  if (size > 262144) throw new Error(`screenshots/${shot} is ${size} bytes, over the 256 KiB cap`);
  if (!/\.(png|jpe?g)$/i.test(shot)) throw new Error(`screenshots/${shot} is not a PNG or JPEG`);
}

mkdirSync(out, { recursive: true });
cpSync(gameDir, join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(shotsDir)) cpSync(shotsDir, join(out, 'screenshots'), { recursive: true });

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the bytes; the others refuse an entry the
// scorer would refuse (more than 4 screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB of game
// files, in all, or a path under game/ over 1000 bytes: game/ counts beside /output's own 1000-entry cap, its
// screenshots/ and dossier.json).
writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);
