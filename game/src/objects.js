// Bengkel Gravitasi — meshes for parts and the cannon, kept in sync with the
// physics bodies. Materials carry the weight: heavy steel shines, wood is matte.
import * as THREE from 'three';
import { PARTS } from './config.js';
import { mulberry32 } from './random.js';

const geoCache = new Map();

function boxGeo(w, h, d) {
  const key = `box:${w},${h},${d}`;
  if (!geoCache.has(key)) geoCache.set(key, new THREE.BoxGeometry(w, h, d));
  return geoCache.get(key);
}

function sphereGeo(r) {
  const key = `sph:${r}`;
  if (!geoCache.has(key)) geoCache.set(key, new THREE.SphereGeometry(r, 28, 20));
  return geoCache.get(key);
}

export function partMaterial(part, seed = 1) {
  const rng = mulberry32(seed * 7919 + part.color);
  const jitter = 0.92 + rng() * 0.16;
  const color = new THREE.Color(part.color).multiplyScalar(jitter);
  return new THREE.MeshStandardMaterial({
    color,
    roughness: part.rough,
    metalness: part.metal,
    envMapIntensity: 0.55,
  });
}

export function createPartMesh(part, seed = 1) {
  let mesh;
  if (part.shape === 'sphere') {
    mesh = new THREE.Mesh(sphereGeo(part.size[0] / 2), partMaterial(part, seed));
  } else {
    mesh = new THREE.Mesh(boxGeo(part.size[0], part.size[1], part.size[2]), partMaterial(part, seed));
    // A thin darker edge so stacked boxes stay readable.
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(mesh.geometry),
      new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.18 }),
    );
    mesh.add(edges);
  }
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// Ghost preview while placing: same shape, see-through, green when valid.
export function createGhostMesh(part) {
  const mesh = createPartMesh(part, 99);
  mesh.material = mesh.material.clone();
  mesh.material.transparent = true;
  mesh.material.opacity = 0.45;
  mesh.material.depthWrite = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.traverse((child) => {
    if (child.isLineSegments) child.visible = false;
  });
  return mesh;
}

export function syncMesh(body) {
  if (!body.mesh) return;
  body.mesh.position.set(body.pos.x, body.pos.y, body.pos.z);
  body.mesh.quaternion.set(body.quat.x, body.quat.y, body.quat.z, body.quat.w);
}

// The cannon: a wooden carriage, iron barrel and two wheels, aimed by the
// controls. The muzzle is where balls spawn.
export function buildCannon(scene, pos) {
  const group = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x6e4a26, roughness: 0.85, envMapIntensity: 0.3 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x2e3138, roughness: 0.35, metalness: 0.9, envMapIntensity: 0.7 });
  const carriage = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.5, 1.0), wood);
  carriage.position.y = 0.55;
  carriage.castShadow = true;
  group.add(carriage);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 2.4, 20), iron);
  barrel.rotation.z = Math.PI / 2;
  barrel.position.set(0.9, 1.05, 0);
  barrel.castShadow = true;
  group.add(barrel);
  const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.25, 20), iron);
  muzzle.rotation.z = Math.PI / 2;
  muzzle.position.set(2.1, 1.05, 0);
  muzzle.castShadow = true;
  group.add(muzzle);
  const wheelGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.18, 20);
  for (const z of [-0.6, 0.6]) {
    const wheel = new THREE.Mesh(wheelGeo, wood);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(0.1, 0.55, z);
    wheel.castShadow = true;
    group.add(wheel);
  }
  group.position.set(pos.x, pos.y - 0.6, pos.z);
  scene.add(group);
  // Muzzle world position for a given aim (yaw around Y, pitch up).
  function muzzleWorld(yaw, pitch) {
    const dir = new THREE.Vector3(Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch), -Math.cos(pitch) * Math.sin(yaw));
    const base = new THREE.Vector3(pos.x + 1.6, pos.y + 0.45, pos.z);
    const muzzlePos = base.clone().addScaledVector(dir, 0.9);
    return { pos: { x: muzzlePos.x, y: muzzlePos.y, z: muzzlePos.z }, dir: { x: dir.x, y: dir.y, z: dir.z } };
  }
  return { group, barrel, muzzleWorld };
}

// Small glowing dots that preview the cannonball's arc.
export class TrajectoryDots {
  constructor(scene, count = 22) {
    this.dots = [];
    const mat = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.85 });
    const geo = new THREE.SphereGeometry(0.09, 8, 6);
    for (let i = 0; i < count; i++) {
      const dot = new THREE.Mesh(geo, mat);
      dot.visible = false;
      scene.add(dot);
      this.dots.push(dot);
    }
  }

  show(from, dir, power, gravity) {
    const dt = 0.09;
    let p = { x: from.x, y: from.y, z: from.z };
    let v = { x: dir.x * power, y: dir.y * power, z: dir.z * power };
    for (let i = 0; i < this.dots.length; i++) {
      v.y += gravity * dt;
      p = { x: p.x + v.x * dt, y: p.y + v.y * dt, z: p.z + v.z * dt };
      this.dots[i].position.set(p.x, p.y, p.z);
      this.dots[i].visible = p.y > 0.1;
      if (p.y <= 0.1) {
        for (let j = i + 1; j < this.dots.length; j++) this.dots[j].visible = false;
        break;
      }
    }
  }

  hide() {
    for (const d of this.dots) d.visible = false;
  }
}
