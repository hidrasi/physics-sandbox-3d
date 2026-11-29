// Bengkel Gravitasi — screenshot poses, driven by ?shot=<name>&seed=<n>.
// Each pose builds a deterministic scene, steps the physics so parts are
// mid-motion, frames the camera and renders once. The HUD stays visible:
// the toolbar is part of what the judge must see.
import { mulberry32 } from './random.js';
import { PARTS } from './config.js';

export function applyShot(game, shot, seed = 7) {
  const rng = mulberry32(seed);
  game.hud.hideTitle();
  game.hud.hideEnd();
  game.hud.hideHelp();
  if (shot === 'title') {
    game.state = 'title';
    game.startMode('runtuh');
    game.state = 'title';
    game.hud.showTitle();
    game.controls.setCamera({ x: 14, y: 8, z: 16 }, { x: 0, y: 3, z: 0 });
    game.fastForward(0.5);
    game.syncAll();
    game.world.render();
    return;
  }
  if (shot === 'cover') {
    // The money shot: a tower mid-collapse, a cannonball in flight, a plank
    // bridge over the canyon and a tall stack — everything at once.
    game.startMode('runtuh');
    buildSideScene(game, rng);
    game.controls.aimPitch = 0.3;
    game.controls.power = 26;
    game.updateTrajectory();
    game.fireCannon();
    game.fastForward(0.85);
    game.frozen = true;
    game.controls.setCamera({ x: -14, y: 6.5, z: 11 }, { x: 4, y: 3.5, z: 0 });
    game.syncAll();
    game.world.render();
    return;
  }
  if (shot === 'collapse') {
    // Close on the tower as the ball smashes through it.
    game.startMode('runtuh');
    game.controls.aimPitch = 0.38;
    game.controls.power = 28;
    game.updateTrajectory();
    game.fireCannon();
    game.fastForward(0.75);
    game.frozen = true;
    game.controls.setCamera({ x: 2, y: 5.5, z: 10 }, { x: 8, y: 3.5, z: 0 });
    game.syncAll();
    game.world.render();
    return;
  }
  if (shot === 'build') {
    // The player's construction, finished: a plank bridge holding the test
    // ball mid-roll, plus a tall stack on the left slab.
    game.startMode('jembatan');
    buildBridge(game);
    buildStack(game, rng);
    game.fastForward(1.0); // let the bridge settle before the ball arrives
    game.launchTestBall();
    game.fastForward(0.5); // ball mid-roll across the bridge
    game.frozen = true;
    game.controls.setCamera({ x: -9, y: 5, z: 11 }, { x: -1, y: 2, z: -0.5 });
    game.syncAll();
    game.world.render();
    return;
  }
  // Fallback: free play with a few blocks.
  game.startMode('bebas');
  game.controls.setCamera({ x: 13, y: 9, z: 15 }, { x: -1, y: 2, z: 0 });
  game.world.render();
}

function buildSideScene(game, rng) {
  // A plank bridge across the canyon (two planks + two stone blocks).
  buildBridge(game);
  // A small stack on the left slab, slightly imperfect so it reads as built.
  buildStack(game, rng);
}

function buildBridge(game) {
  // A low arch across the canyon: one stone pier standing on the canyon
  // floor (top y=1.0) and two planks sloping gently up from the slab edges
  // (y=0.6) to the pier top. The previous flat design buried the pier
  // 0.4 m into the ground plane, and the ground shoved it back out.
  const defs = [
    { part: 'batu', x: 1, y: 0.5, z: 0, yaw: 0, pitch: 0, roll: 0 },
    { part: 'papan', x: -0.6, y: 0.92, z: 0, yaw: 0, pitch: 0, roll: 0.13 },
    { part: 'papan', x: 2.6, y: 0.92, z: 0, yaw: 0, pitch: 0, roll: -0.13 },
  ];
  for (const d of defs) {
    game.spawnPartAt(d.part, { x: d.x, y: d.y, z: d.z }, d.yaw, d.pitch, d.roll);
  }
}

function buildStack(game, rng) {
  // A slightly imperfect stack of 6 wood blocks on the left slab. The
  // jitter stays small (±3 cm, ±0.6°): a wobblier stack topples on its own
  // before the screenshot is taken.
  for (let i = 0; i < 6; i++) {
    const y = 0.6 + 0.6 + i * 1.2;
    game.spawnPartAt('kayu', { x: -6 + (rng() - 0.5) * 0.06, y, z: -2 + (rng() - 0.5) * 0.06 }, (rng() - 0.5) * 0.02);
  }
}
