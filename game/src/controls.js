// Bengkel Gravitasi — mouse + keyboard: orbit camera, place parts precisely
// (snapped, with a ghost preview), grab and move bodies, delete, aim the
// cannon. A click places; a drag orbits — the two never fight.
import * as THREE from 'three';
import { CONFIG, PARTS } from './config.js';
import { createGhostMesh } from './objects.js';
import { clamp } from './math3.js';

export class Controls {
  constructor(game) {
    this.game = game;
    this.world = game.world;
    this.canvas = this.world.renderer.domElement;
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    // Orbit state.
    this.theta = 0.72;
    this.phi = 0.98;
    this.radius = 24;
    this.target = new THREE.Vector3(CONFIG.camera.startTarget.x, CONFIG.camera.startTarget.y, CONFIG.camera.startTarget.z);
    // Placement state.
    this.selectedPart = 'kayu';
    this.tool = 'place'; // place | move | delete | cannon
    this.ghost = null;
    this.ghostYaw = 0;
    this.ghostValid = false;
    this.ghostPos = { x: 0, y: 0.6, z: 0 };
    this.grabbed = null;
    this.grabPlaneY = 0.6;
    this.dragging = false;
    this.downPos = { x: 0, y: 0 };
    this.downTime = 0;
    this.moved = 0;
    this.panning = false;
    this.keys = {};
    this.aimYaw = CONFIG.cannon.aimYaw;
    this.aimPitch = CONFIG.cannon.aimPitch;
    this.power = CONFIG.cannon.power;

    this.canvas.addEventListener('pointerdown', (e) => this.onDown(e));
    this.canvas.addEventListener('pointermove', (e) => this.onMove(e));
    this.canvas.addEventListener('pointerup', (e) => this.onUp(e));
    this.canvas.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    this.setPart('kayu');
    this.applyCamera();
  }

  setPart(partId) {
    if (!PARTS[partId]) return;
    this.selectedPart = partId;
    this.tool = 'place';
    if (this.ghost) this.world.scene.remove(this.ghost);
    this.ghost = createGhostMesh(PARTS[partId]);
    this.world.scene.add(this.ghost);
    this.game.hud.setActivePart(partId);
    this.game.hud.setActiveTool('place');
    this.game.updateTrajectory();
  }

  setTool(tool) {
    this.tool = tool;
    if (this.ghost) this.ghost.visible = tool === 'place';
    this.game.hud.setActiveTool(tool);
    this.game.updateTrajectory();
    if (tool !== 'move') this.releaseGrab();
  }

  updateGhostFromPointer(clientX, clientY) {
    if (this.tool !== 'place' || !this.ghost) return;
    const hit = this.groundHit(clientX, clientY);
    if (!hit) {
      this.ghost.visible = false;
      this.ghostValid = false;
      return;
    }
    this.ghost.visible = true;
    // Snap to a 0.3 m grid so towers line up.
    const gx = Math.round(hit.x / 0.3) * 0.3;
    const gz = Math.round(hit.z / 0.3) * 0.3;
    const top = hit.y;
    this.ghostPos = { x: gx, y: top, z: gz };
    const part = PARTS[this.selectedPart];
    const halfY = part.shape === 'sphere' ? part.size[0] / 2 : part.size[1] / 2;
    this.ghost.position.set(gx, top + halfY, gz);
    this.ghost.rotation.y = this.ghostYaw;
    this.ghostValid = this.isPlacementValid(gx, top + halfY, gz, part);
    this.ghost.material.opacity = this.ghostValid ? 0.45 : 0.2;
    this.ghost.material.color.set(this.ghostValid ? 0xffffff : 0xff4444);
  }

  groundHit(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.world.camera);
    // Slabs first, then the grass: the first hit is where the part lands.
    const hits = this.raycaster.intersectObjects(this.game.slabMeshes.concat([this.game.groundMesh]), false);
    return hits.length > 0 ? hits[0].point : null;
  }

  isPlacementValid(x, y, z, part) {
    if (Math.abs(x) > CONFIG.bounds.x - 1 || Math.abs(z) > CONFIG.bounds.z - 1) return false;
    const r = part.shape === 'sphere' ? part.size[0] / 2 : Math.sqrt(part.size[0] ** 2 + part.size[2] ** 2) / 2;
    for (const b of this.game.physics.bodies) {
      if (b.isStatic) continue;
      const dx = b.pos.x - x;
      const dy = b.pos.y - y;
      const dz = b.pos.z - z;
      const rr = r + b.boundingRadius;
      if (dx * dx + dy * dy + dz * dz < rr * rr * 0.55) return false;
    }
    return true;
  }

  pickBody(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.world.camera);
    const meshes = this.game.physics.bodies.filter((b) => !b.isStatic && b.mesh).map((b) => b.mesh);
    const hits = this.raycaster.intersectObjects(meshes, false);
    if (hits.length === 0) return null;
    const mesh = hits[0].object;
    return this.game.physics.bodies.find((b) => b.mesh === mesh) || null;
  }

  onDown(e) {
    this.game.audio.unlock();
    this.dragging = true;
    this.downPos = { x: e.clientX, y: e.clientY };
    this.downTime = performance.now();
    this.moved = 0;
    this.panning = e.button === 2 || e.shiftKey;
    if (this.tool === 'move') {
      const body = this.pickBody(e.clientX, e.clientY);
      if (body) {
        this.grabbed = body;
        this.grabPlaneY = body.pos.y;
        body.wake();
      }
    }
  }

  onMove(e) {
    if (!this.dragging) {
      this.updateGhostFromPointer(e.clientX, e.clientY);
      if (this.grabbed) this.moveGrabbed(e.clientX, e.clientY);
      return;
    }
    const dx = e.movementX || 0;
    const dy = e.movementY || 0;
    this.moved += Math.abs(dx) + Math.abs(dy);
    if (this.grabbed) {
      this.moveGrabbed(e.clientX, e.clientY);
      return;
    }
    if (this.panning) {
      const scale = this.radius * 0.0012;
      const right = new THREE.Vector3().setFromMatrixColumn(this.world.camera.matrix, 0);
      const up = new THREE.Vector3().setFromMatrixColumn(this.world.camera.matrix, 1);
      this.target.addScaledVector(right, -dx * scale);
      this.target.y = clamp(this.target.y + dy * scale, 0.5, 12);
      this.target.addScaledVector(new THREE.Vector3(right.z, 0, -right.x).normalize(), 0);
      this.applyCamera();
      return;
    }
    // A real drag orbits; a plain click never reaches here with movement.
    if (this.moved > 6) {
      this.theta -= dx * 0.005;
      this.phi = clamp(this.phi - dy * 0.005, 0.25, 1.45);
      this.applyCamera();
    }
  }

  moveGrabbed(clientX, clientY) {
    if (!this.grabbed) return;
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.world.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.grabPlaneY);
    const hit = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(plane, hit)) {
      const b = this.grabbed;
      b.pos.x = clamp(Math.round(hit.x / 0.3) * 0.3, -CONFIG.bounds.x + 1, CONFIG.bounds.x - 1);
      b.pos.z = clamp(Math.round(hit.z / 0.3) * 0.3, -CONFIG.bounds.z + 1, CONFIG.bounds.z - 1);
      b.vel.x = 0;
      b.vel.y = 0;
      b.vel.z = 0;
      b.angVel.x = 0;
      b.angVel.y = 0;
      b.angVel.z = 0;
      b.wake();
    }
  }

  releaseGrab() {
    this.grabbed = null;
  }

  onUp(e) {
    const wasClick = this.moved < 6 && performance.now() - this.downTime < 400;
    this.dragging = false;
    this.panning = false;
    if (this.grabbed) {
      this.releaseGrab();
      return;
    }
    if (!wasClick) return;
    if (this.tool === 'place') {
      this.updateGhostFromPointer(e.clientX, e.clientY);
      if (this.ghostValid) {
        this.game.spawnPart(this.selectedPart, this.ghostPos, this.ghostYaw);
      } else {
        this.game.hud.toast('Tidak bisa ditaruh di sini — terlalu rapat atau di luar area.');
      }
    } else if (this.tool === 'delete') {
      const body = this.pickBody(e.clientX, e.clientY);
      if (body) this.game.removeBody(body);
    } else if (this.tool === 'cannon') {
      this.game.fireCannon();
    }
  }

  onWheel(e) {
    e.preventDefault();
    if (this.grabbed) {
      // Rotate the grabbed body.
      const b = this.grabbed;
      const yaw = (e.deltaY > 0 ? 1 : -1) * (Math.PI / 12);
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      const cur = new THREE.Quaternion(b.quat.x, b.quat.y, b.quat.z, b.quat.w);
      cur.premultiply(q);
      b.quat = { x: cur.x, y: cur.y, z: cur.z, w: cur.w };
      b.wake();
      return;
    }
    if (this.tool === 'place') {
      this.ghostYaw += (e.deltaY > 0 ? 1 : -1) * (Math.PI / 12);
      return;
    }
    this.radius = clamp(this.radius * (1 + Math.sign(e.deltaY) * 0.08), 8, 55);
    this.applyCamera();
  }

  onKey(e, down) {
    if (e.repeat) return;
    this.keys[e.code] = down;
    if (!down) return;
    const k = e.code;
    if (k.startsWith('Digit')) {
      const n = Number(k.slice(5));
      const partId = ['kayu', 'papan', 'baja', 'batu', 'bola'][n - 1];
      if (partId) {
        this.setPart(partId);
        this.game.audio.click();
      }
    } else if (k === 'KeyC') {
      this.setTool('cannon');
    } else if (k === 'KeyV') {
      this.setTool('move');
    } else if (k === 'KeyX') {
      this.setTool('delete');
    } else if (k === 'Space') {
      e.preventDefault();
      this.game.fireCannon();
    } else if (k === 'KeyG') {
      this.game.cycleGravity();
    } else if (k === 'KeyT') {
      this.game.toggleSlowMo();
    } else if (k === 'KeyR') {
      this.game.resetMode();
    } else if (k === 'KeyM') {
      this.game.toggleMute();
    } else if (k === 'KeyH') {
      this.game.hud.toggleHelp();
    } else if (k === 'Escape') {
      this.setTool('place');
      this.game.hud.hideOverlays();
    } else if (k === 'Delete' || k === 'Backspace') {
      if (this.grabbed) this.game.removeBody(this.grabbed);
    }
  }

  // Arrow-key aiming, called every frame from the game loop.
  updateAim(dt) {
    let changed = false;
    if (this.keys.ArrowLeft) {
      this.aimYaw += 0.9 * dt;
      changed = true;
    }
    if (this.keys.ArrowRight) {
      this.aimYaw -= 0.9 * dt;
      changed = true;
    }
    if (this.keys.ArrowUp) {
      this.aimPitch = clamp(this.aimPitch + 0.6 * dt, 0.08, 0.9);
      changed = true;
    }
    if (this.keys.ArrowDown) {
      this.aimPitch = clamp(this.aimPitch - 0.6 * dt, 0.08, 0.9);
      changed = true;
    }
    if (changed) this.game.updateTrajectory();
  }

  applyCamera() {
    const sp = Math.sin(this.phi);
    const x = this.target.x + this.radius * sp * Math.sin(this.theta);
    const y = this.target.y + this.radius * Math.cos(this.phi);
    const z = this.target.z + this.radius * sp * Math.cos(this.theta);
    this.world.camera.position.set(x, y, z);
    this.world.camera.lookAt(this.target);
  }

  setCamera(pos, target) {
    const dx = pos.x - target.x;
    const dz = pos.z - target.z;
    this.radius = Math.sqrt(dx * dx + (pos.y - target.y) ** 2 + dz * dz);
    this.theta = Math.atan2(dx, dz);
    this.phi = Math.acos((pos.y - target.y) / this.radius);
    this.target.set(target.x, target.y, target.z);
    this.applyCamera();
  }
}
