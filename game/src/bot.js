// Bengkel Gravitasi — autopilot: plays the runtuh challenge end to end, then
// reports the result. Driven synchronously with fast-forward so headless
// tests finish in seconds instead of minutes.
export function runAutopilot(game) {
  game.startMode('runtuh');
  // Three shots at different heights: low, middle, high.
  const pitches = [0.22, 0.34, 0.45];
  const results = [];
  for (let i = 0; i < 3; i++) {
    game.controls.aimPitch = pitches[i];
    game.controls.aimYaw = 0;
    game.controls.power = 26;
    game.updateTrajectory();
    game.fireCannon();
    game.fastForward(5);
    results.push(game.countFallen());
  }
  game.fastForward(2);
  const fallen = game.countFallen();
  const state = game.getState();
  return {
    mode: 'runtuh',
    shotsFired: 3,
    fallenAfterEachShot: results,
    fallen,
    won: state.state === 'end' && fallen >= 10,
    state: state.state,
    score: state.score,
    bodies: state.bodies,
  };
}
