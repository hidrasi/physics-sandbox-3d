// Bengkel Gravitasi — game bootstrap and state machine: title, playing, end.
// Owns the world, the physics, the controls, the HUD and the challenges.
import * as THREE from 'three';
import { CONFIG, PARTS, CHALLENGES } from './config.js';
import { mulberry32 } from './random.js';
import { PhysicsWorld, Body } from './physics.js';
import { quatFromEuler } from './math3.js';
import { World } from './world.js';
import { createPartMesh, syncMesh, buildCannon, TrajectoryDots } from './objects.js';
import { Controls } from './controls.js';
import { Hud } from './hud.js';
import { SoundBank } from './audio.js';
import { runAutopilot } from './bot.js';
import { applyShot } from './shots.js';

export class Game {
  constructor(container) {
    this.container = container;
    this.world = new World(container);
    this.physics = new PhysicsWorld();
    this.audio = new SoundBank();
    this.hud = new Hud(this);
    this.cannon = buildCannon(this.world.scene, CONFIG.cannon.pos);
    this.dots = new TrajectoryDots(this.world.scene);
    this.controls = new Controls(this);
    this.state = 'title'; // title | playing | end
    this.mode = 'bebas';
    this.score = 0;
    this.timeScale = 1;
    this.slowMo = false;
    this.gravityPresets = [CONFIG.gravity, -6, 0, -25];
    this.gravityIndex = 0;
    this.cooldown = 0;
    this.shotsLeft = 0;
    this.settleTimer = -1;
    this.challengeTimer = 0;
    this.testBall = null;
    this.testAttempts = 0;
    this.fallenCount = 0;
    this.maxHeight = 0;
    this.towerBlocks = [];
    this.seed = 7;
    this.accumulator = 0;
    this.frozen = false; // screenshot poses freeze the sim after posing
    this.fpsFrames = 0;
    this.fpsTime = 0;
    this.fps = 0;
    this.slabMeshes = [];
    this.groundMesh = null;
    this.buildStatics();
    this.bindEndButtons();
    this.hud.showTitle();
    this.hud.setChallenge(CHALLENGES.bebas);
    this.hud.setScore(0);
    this.hud.setBlocks(0);
    this.hud.setMuted(false);
    this.hud.setGravityLabel(CONFIG.gravity);

    // Test and screenshot hooks. The game itself never reads these.
    window.__sandboxGame = this;
    window.__sandboxPageError = null;
    window.__sandboxFastForward = (seconds) => this.fastForward(seconds);
    window.__sandboxState = () => this.getState();
    window.__sandboxAutopilot = () => runAutopilot(this);
    const params = new URLSearchParams(window.location.search);
    const shot = params.get('shot');
    const autopilot = params.get('autopilot') === '1';
    if (shot) {
      applyShot(this, shot, Number(params.get('seed') || 7));
    } else if (autopilot) {
      this.startMode('runtuh');
    }
    let last = performance.now();
    const loop = (now) => {
      // Clamp dt at 0: the first RAF callback's timestamp can predate the
      // performance.now() above (headless especially), and a negative dt
      // would inflate the cannon cooldown instead of decaying it.
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
      last = now;
      this.update(dt);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  buildStatics() {
    // Grass field.
    const ground = new Body({ shape: 'box', size: [140, 1, 140], pos: { x: 0, y: -0.5, z: 0 }, mass: 1, static: true, material: 'ground' });
    this.physics.addBody(ground);
    // The two build slabs.
    for (const s of CONFIG.slabs) {
      const slab = new Body({ shape: 'box', size: [s.w, s.h, s.d], pos: { x: s.x, y: s.top - s.h / 2, z: s.z }, mass: 1, static: true, material: 'slab' });
      this.physics.addBody(slab);
    }
    // Keep the render meshes for raycasting placement.
    this.slabMeshes = [];
    this.world.scene.traverse((obj) => {
      if (obj.isMesh && obj.geometry && obj.geometry.type === 'BoxGeometry') {
        // Slabs are the only boxes with a slab texture; identify by size.
        const p = obj.geometry.parameters;
        if (p && (p.width === 11 || p.width === 13) && p.height === 0.6) this.slabMeshes.push(obj);
      }
    });
    // Ground mesh: the big rotated plane.
    this.world.scene.traverse((obj) => {
      if (obj.isMesh && obj.geometry && obj.geometry.type === 'PlaneGeometry') this.groundMesh = obj;
    });
  }

  bindEndButtons() {
    document.getElementById('againBtn').addEventListener('click', () => {
      this.hud.hideEnd();
      this.resetMode();
    });
    document.getElementById('freeBtn').addEventListener('click', () => {
      this.hud.hideEnd();
      this.startMode('bebas');
    });
  }

  startMode(modeId) {
    this.mode = modeId;
    this.state = 'playing';
    this.score = 0;
    this.shotsLeft = CHALLENGES[modeId].shots ?? 0;
    this.settleTimer = -1;
    this.challengeTimer = CHALLENGES[modeId].timeLimit ?? 0;
    this.testBall = null;
    this.testAttempts = 0;
    this.fallenCount = 0;
    this.maxHeight = 0;
    this.towerBlocks = [];
    this.clearDynamic();
    this.hud.hideTitle();
    this.hud.hideEnd();
    this.hud.setChallenge(CHALLENGES[modeId]);
    this.hud.setScore(0);
    this.updateTrajectory();
    if (modeId === 'runtuh') this.buildTower();
    if (modeId === 'jembatan') {
      this.hud.toast('Bangun jembatan di atas jurang, lalu tekan TEMBAK untuk menguji bola.');
      this.hud.setProgress('Percobaan: 3 tersisa');
    } else if (modeId === 'runtuh') {
      this.hud.setProgress(`Tembakan: ${this.shotsLeft} tersisa · Jatuh: 0/10`);
      this.hud.toast('Tembak menara itu! Panah untuk membidik, Spasi untuk menembak.');
    } else if (modeId === 'menara') {
      this.hud.setProgress('Waktu: 90 dtk · Tinggi: 0,0 m');
      this.hud.toast('Tumpuk setinggi mungkin! Menara harus tetap berdiri.');
    } else {
      this.hud.setProgress('');
    }
    this.audio.click();
  }

  resetMode() {
    this.startMode(this.mode);
  }

  clearDynamic() {
    for (const b of [...this.physics.bodies]) {
      if (!b.isStatic) {
        if (b.mesh) this.world.scene.remove(b.mesh);
        this.physics.removeBody(b);
      }
    }
    this.dots.hide();
  }

  buildTower() {
    // A 2x2-column tower: every cube sits directly on the cube below it,
    // so the tower stands on its own until the cannon hits it. (A Jenga
    // row layout looks nice but leaves the side cubes of each layer with
    // nothing underneath — they fall before the player ever fires.)
    const rng = mulberry32(this.seed);
    const tx = CONFIG.tower.x;
    const tz = CONFIG.tower.z;
    const layers = 4;
    for (let layer = 0; layer < layers; layer++) {
      const y = 0.6 + 0.6 + layer * 1.2;
      for (const sx of [-0.62, 0.62]) {
        for (const sz of [-0.62, 0.62]) {
          const body = new Body({
            shape: 'box',
            size: [1.2, 1.2, 1.2],
            pos: { x: tx + sx + (rng() - 0.5) * 0.04, y, z: tz + sz + (rng() - 0.5) * 0.04 },
            quat: quatFromEuler(0),
            mass: 2,
            restitution: 0.12,
            friction: 0.65,
            material: 'kayu',
            userData: { tower: true },
          });
          this.addBodyToScene(body, PARTS.kayu);
          this.towerBlocks.push(body);
        }
      }
    }
    // A steel cap on top.
    const cap = new Body({
      shape: 'box',
      size: [1.2, 1.2, 1.2],
      pos: { x: tx, y: 0.6 + 0.6 + layers * 1.2, z: tz },
      mass: 9,
      restitution: 0.05,
      friction: 0.35,
      material: 'baja',
      userData: { tower: true },
    });
    this.addBodyToScene(cap, PARTS.baja);
    this.towerBlocks.push(cap);
  }

  addBodyToScene(body, part) {
    body.mesh = createPartMesh(part, body.id);
    this.world.scene.add(body.mesh);
    this.physics.addBody(body);
    return body;
  }

  spawnPart(partId, surfacePos, yaw = 0) {
    if (this.state !== 'playing') return null;
    if (this.physics.bodies.filter((b) => !b.isStatic).length >= CONFIG.maxBodies) {
      this.hud.toast('Sudah terlalu banyak bagian — hapus sebagian dulu.');
      return null;
    }
    const part = PARTS[partId];
    const halfY = part.shape === 'sphere' ? part.size[0] / 2 : part.size[1] / 2;
    const body = new Body({
      shape: part.shape,
      size: part.size,
      pos: { x: surfacePos.x, y: surfacePos.y + halfY + 0.4, z: surfacePos.z },
      quat: quatFromEuler(yaw),
      mass: part.mass,
      restitution: part.restitution,
      friction: part.friction,
      material: partId,
    });
    this.addBodyToScene(body, part);
    this.score += 10;
    this.hud.setScore(this.score);
    this.audio.pop();
    return body;
  }

  // Place a part at an exact centre position (used by screenshot poses and
  // the bot): no drop, no score, no state requirement.
  spawnPartAt(partId, centerPos, yaw = 0, pitch = 0, roll = 0) {
    const part = PARTS[partId];
    const body = new Body({
      shape: part.shape,
      size: part.size,
      pos: { x: centerPos.x, y: centerPos.y, z: centerPos.z },
      quat: quatFromEuler(yaw, pitch, roll),
      mass: part.mass,
      restitution: part.restitution,
      friction: part.friction,
      material: partId,
    });
    this.addBodyToScene(body, part);
    return body;
  }

  removeBody(body) {
    if (!body || body.isStatic) return;
    if (body.mesh) this.world.scene.remove(body.mesh);
    this.physics.removeBody(body);
    this.audio.pop();
  }

  fireCannon() {
    if (this.state !== 'playing') return;
    if (this.mode === 'jembatan') {
      this.launchTestBall();
      return;
    }
    if (this.cooldown > 0) return;
    if (this.mode === 'runtuh' && this.shotsLeft <= 0) {
      this.hud.toast('Tembakan habis!');
      return;
    }
    this.cooldown = 0.8;
    const { pos, dir } = this.cannon.muzzleWorld(this.controls.aimYaw, this.controls.aimPitch);
    const power = this.controls.power;
    const ball = new Body({
      shape: 'sphere',
      size: [0.9],
      pos: { x: pos.x, y: pos.y, z: pos.z },
      mass: 6,
      restitution: 0.35,
      friction: 0.3,
      material: 'bola',
    });
    ball.vel = { x: dir.x * power, y: dir.y * power, z: dir.z * power };
    this.addBodyToScene(ball, PARTS.bola);
    this.audio.boom();
    if (this.mode === 'runtuh') {
      this.shotsLeft--;
      this.settleTimer = 4.5;
      this.hud.setProgress(`Tembakan: ${this.shotsLeft} tersisa · Jatuh: ${this.countFallen()}/${CHALLENGES.runtuh.targetFallen}`);
    }
    this.updateTrajectory();
  }

  launchTestBall() {
    if (this.cooldown > 0) return;
    if (this.testAttempts >= 3 && this.testBall === null) {
      this.hud.toast('Percobaan habis — tekan R untuk mengulang.');
      return;
    }
    this.cooldown = 1.2;
    if (this.testBall) this.removeBody(this.testBall);
    const ball = new Body({
      shape: 'sphere',
      size: [0.8],
      pos: { x: -1.6, y: 1.6, z: 0 },
      mass: 4,
      restitution: 0.2,
      friction: 0.4,
      material: 'bola',
      userData: { testBall: true },
    });
    ball.vel = { x: 9, y: 0.5, z: 0 };
    this.addBodyToScene(ball, PARTS.bola);
    this.testBall = ball;
    this.testAttempts++;
    this.hud.setProgress(`Percobaan: ${3 - this.testAttempts} tersisa`);
    this.audio.boom();
  }

  countFallen() {
    let fallen = 0;
    for (const b of this.towerBlocks) {
      const dx = b.pos.x - b.spawnPos.x;
      const dz = b.pos.z - b.spawnPos.z;
      const tipped = Math.abs(b.quat.x) + Math.abs(b.quat.z) > 0.35;
      if (Math.sqrt(dx * dx + dz * dz) > 1.2 || tipped || b.moved > 1.5) fallen++;
    }
    return fallen;
  }

  cycleGravity() {
    this.gravityIndex = (this.gravityIndex + 1) % this.gravityPresets.length;
    this.setGravity(this.gravityPresets[this.gravityIndex]);
    this.hud.toast(this.physics.gravity === 0 ? 'Gravitasi mati — semua melayang!' : `Gravitasi ${this.physics.gravity}`);
  }

  setGravity(g) {
    this.physics.gravity = g;
    this.hud.setGravityLabel(g);
    for (const b of this.physics.bodies) if (!b.isStatic) b.wake();
  }

  toggleSlowMo() {
    this.slowMo = !this.slowMo;
    this.timeScale = this.slowMo ? CONFIG.slowMo : 1;
    this.hud.toast(this.slowMo ? 'Gerak lambat — perhatikan runtuhnya.' : 'Kecepatan normal.');
  }

  toggleMute() {
    this.audio.setMuted(!this.audio.muted);
    this.hud.setMuted(this.audio.muted);
  }

  updateTrajectory() {
    // Guard: Controls calls setPart from its own constructor, before the
    // Game has stored it — fall back to the configured aim until then.
    const tool = this.controls ? this.controls.tool : 'place';
    const aimYaw = this.controls ? this.controls.aimYaw : CONFIG.cannon.aimYaw;
    const aimPitch = this.controls ? this.controls.aimPitch : CONFIG.cannon.aimPitch;
    const power = this.controls ? this.controls.power : CONFIG.cannon.power;
    if (this.state !== 'playing' || tool === 'cannon' || this.mode === 'runtuh') {
      const { pos, dir } = this.cannon.muzzleWorld(aimYaw, aimPitch);
      this.dots.show(pos, dir, power, this.physics.gravity);
    } else {
      this.dots.hide();
    }
  }

  fastForward(seconds) {
    const steps = Math.round(seconds / (1 / 60));
    for (let i = 0; i < steps; i++) {
      this.physics.step(1 / 60);
      // Fast-forwarding advances the game clock, so the cannon cooldown
      // decays too — otherwise a bot driving the game through fastForward
      // could only ever fire once.
      this.cooldown = Math.max(0, this.cooldown - 1 / 60);
      this.syncAll();
      this.updateChallenge(1 / 60, true);
    }
  }

  syncAll() {
    for (const b of this.physics.bodies) syncMesh(b);
  }

  updateChallenge(dt, fast = false) {
    if (this.state !== 'playing') return;
    if (this.mode === 'runtuh' && this.settleTimer > 0) {
      this.settleTimer -= dt;
      if (this.settleTimer <= 0) {
        this.fallenCount = this.countFallen();
        this.score += this.fallenCount * 25;
        this.hud.setScore(this.score);
        this.hud.setProgress(`Tembakan: ${this.shotsLeft} tersisa · Jatuh: ${this.fallenCount}/${CHALLENGES.runtuh.targetFallen}`);
        if (this.fallenCount >= CHALLENGES.runtuh.targetFallen) {
          this.endChallenge(true, `Menara runtuh! ${this.fallenCount} balok jatuh dari menara.`);
        } else if (this.shotsLeft <= 0) {
          this.endChallenge(false, `Hanya ${this.fallenCount} dari 10 balok yang jatuh. Coba bidik lebih rendah!`);
        }
      }
    }
    if (this.mode === 'jembatan' && this.testBall) {
      const b = this.testBall;
      if (b.pos.x > 4.5 && b.pos.y > 0.4) {
        this.score += 500;
        this.hud.setScore(this.score);
        this.endChallenge(true, 'Bola besi sampai ke seberang — jembatanmu kuat!');
        this.testBall = null;
      } else if (b.pos.y < 0.35 && b.pos.x > -2 && b.pos.x < 4) {
        this.audio.thud(0.5);
        this.hud.toast('Bola jatuh ke jurang! Coba perkuat jembatanmu.');
        this.removeBody(b);
        this.testBall = null;
        if (this.testAttempts >= 3) {
          this.endChallenge(false, 'Tiga percobaan habis — jembatan belum kuat. Bangun lagi!');
        }
      }
    }
    if (this.mode === 'menara') {
      this.challengeTimer -= dt;
      let top = 0.6;
      for (const b of this.physics.bodies) {
        if (!b.isStatic && b.shape === 'box') {
          const h = b.pos.y + b.half.y;
          if (h > top && (b.sleeping || Math.sqrt(b.vel.x ** 2 + b.vel.y ** 2 + b.vel.z ** 2) < 1.5)) top = h;
        }
      }
      this.maxHeight = Math.max(this.maxHeight, top - 0.6);
      this.hud.setProgress(`Waktu: ${Math.max(0, Math.ceil(this.challengeTimer))} dtk · Tinggi: ${this.maxHeight.toFixed(1)} m`);
      if (this.challengeTimer <= 0) {
        this.score += Math.round(this.maxHeight * 50);
        this.hud.setScore(this.score);
        this.endChallenge(
          this.maxHeight >= CHALLENGES.menara.targetHeight,
          this.maxHeight >= CHALLENGES.menara.targetHeight
            ? `Menara ${this.maxHeight.toFixed(1)} m berdiri tegak — target 6 m terlampaui!`
            : `Menara tertinggi ${this.maxHeight.toFixed(1)} m — target 6 m belum tercapai.`,
        );
      }
    }
    void fast;
  }

  endChallenge(won, text) {
    if (this.state !== 'playing') return;
    this.state = 'end';
    if (won) this.audio.chime();
    this.hud.showEnd(won ? 'BERHASIL!' : 'BELUM BERHASIL', text, this.score);
  }

  update(dt) {
    this.controls.updateAim(dt);
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.state === 'playing' && !this.frozen) {
      this.accumulator += dt * this.timeScale;
      const step = 1 / 60;
      let n = 0;
      while (this.accumulator >= step && n < 5) {
        this.physics.step(step);
        this.accumulator -= step;
        n++;
        this.updateChallenge(step);
      }
      if (n === 5) this.accumulator = 0;
      // Impact sounds from this frame's collisions.
      for (const impact of this.physics.impacts) {
        if (impact.speed > 2.5) this.audio.thud(Math.min(1, impact.speed / 14));
      }
      this.syncAll();
      this.hud.setBlocks(this.physics.bodies.filter((b) => !b.isStatic).length);
    }
    // FPS meter.
    this.fpsFrames++;
    this.fpsTime += dt;
    if (this.fpsTime >= 0.5) {
      this.fps = Math.round(this.fpsFrames / this.fpsTime);
      this.hud.setFps(this.fps);
      this.fpsFrames = 0;
      this.fpsTime = 0;
    }
    // Depth of field follows the camera target.
    const focusDist = this.world.camera.position.distanceTo(this.controls.target);
    if (this.world.bokeh && this.world.bokeh.uniforms && this.world.bokeh.uniforms.focus) {
      this.world.bokeh.uniforms.focus.value = focusDist;
    }
    this.world.render();
  }

  getState() {
    return {
      state: this.state,
      mode: this.mode,
      score: this.score,
      bodies: this.physics.bodies.filter((b) => !b.isStatic).length,
      shotsLeft: this.shotsLeft,
      fallen: this.mode === 'runtuh' ? this.countFallen() : 0,
      maxHeight: this.maxHeight,
      testAttempts: this.testAttempts,
      gravity: this.physics.gravity,
    };
  }
}

// Bootstrap: the page creates one Game when its DOM is ready.
window.addEventListener('error', (event) => {
  window.__sandboxPageError = String(event.message || event.error || 'page error');
});

const container = document.getElementById('game-container');
const game = new Game(container);
