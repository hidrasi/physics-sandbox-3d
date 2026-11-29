// Bengkel Gravitasi — the 3D scene: dusk sky, lights, ground, slabs, scenery
// and the post-processing chain (bloom + depth of field, all vendored).
import * as THREE from 'three';
import { EffectComposer } from '../vendor/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/jsm/postprocessing/RenderPass.js';
import { BokehPass } from '../vendor/jsm/postprocessing/BokehPass.js';
import { UnrealBloomPass } from '../vendor/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../vendor/jsm/postprocessing/OutputPass.js';
import { CONFIG } from './config.js';

// Procedural dusk sky on a canvas, turned into a PMREM environment map so
// metals shine and wood gets a warm rim. No image files, no network.
export function buildDuskEnvironment(renderer, scene) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#1b1440');
  grad.addColorStop(0.35, '#4a2a6e');
  grad.addColorStop(0.62, '#c65a3c');
  grad.addColorStop(0.78, '#ff9a4d');
  grad.addColorStop(1.0, '#3a2a1e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);
  // Sun disc with a soft halo, low on the horizon.
  const sun = ctx.createRadialGradient(512, 330, 8, 512, 330, 120);
  sun.addColorStop(0, 'rgba(255, 244, 200, 1)');
  sun.addColorStop(0.25, 'rgba(255, 190, 90, 0.9)');
  sun.addColorStop(1, 'rgba(255, 140, 60, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(360, 180, 304, 300);
  ctx.fillStyle = '#fff6d8';
  ctx.beginPath();
  ctx.arc(512, 330, 26, 0, Math.PI * 2);
  ctx.fill();
  // A few faint stars up high.
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  for (let i = 0; i < 90; i++) {
    const x = (i * 137.5) % 1024;
    const y = (i * 61.3) % 130;
    ctx.fillRect(x, y, 1.6, 1.6);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromEquirectangular(tex);
  scene.environment = env.texture;
  scene.background = tex;
  tex.dispose();
  pmrem.dispose();
}

function groundTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#5d7a3a';
  ctx.fillRect(0, 0, 512, 512);
  // Mottled grass.
  for (let i = 0; i < 5200; i++) {
    const g = 90 + Math.floor(Math.random() * 60);
    ctx.fillStyle = `rgba(${40 + Math.floor(Math.random() * 40)}, ${g}, ${30 + Math.floor(Math.random() * 30)}, 0.35)`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
  }
  // Faint mowing stripes.
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(0, i * 64, 512, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 10);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function slabTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#8a7a5c';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 4; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 64, 0);
    ctx.lineTo(i * 64, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i * 64);
    ctx.lineTo(256, i * 64);
    ctx.stroke();
  }
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class World {
  constructor(container) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x2a1e3f, 45, 110);
    buildDuskEnvironment(this.renderer, this.scene);

    this.camera = new THREE.PerspectiveCamera(55, container.clientWidth / container.clientHeight, 0.1, 300);
    this.camera.position.set(CONFIG.camera.startPos.x, CONFIG.camera.startPos.y, CONFIG.camera.startPos.z);

    // Sun: warm, low, long soft shadows.
    this.sun = new THREE.DirectionalLight(0xffb36b, 2.6);
    this.sun.position.set(-18, 26, 12);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.left = -28;
    this.sun.shadow.camera.right = 28;
    this.sun.shadow.camera.top = 28;
    this.sun.shadow.camera.bottom = -28;
    this.sun.shadow.camera.far = 90;
    this.sun.shadow.bias = -0.0002;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun);
    // Cool violet fill from the east so shadows are never dead black.
    const fill = new THREE.HemisphereLight(0x8a7bd8, 0x3a2a1e, 0.55);
    this.scene.add(fill);

    this.buildGround();
    this.buildScenery();

    // Post-processing: render -> depth of field -> bloom -> output.
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bokeh = new BokehPass(this.scene, this.camera, { focus: 18, aperture: 0.00045, maxblur: 0.009 });
    this.composer.addPass(this.bokeh);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1280, 720), 0.38, 0.5, 0.86);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.resizeObserver = new ResizeObserver(() => this.resize(container));
    this.resizeObserver.observe(container);
  }

  resize(container) {
    const w = container.clientWidth;
    const h = container.clientHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
  }

  buildGround() {
    // Grass field far below the slabs.
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(140, 140),
      new THREE.MeshStandardMaterial({ map: groundTexture(), roughness: 1, metalness: 0, envMapIntensity: 0.25 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // The two build slabs with the canyon between them.
    const slabMat = new THREE.MeshStandardMaterial({ map: slabTexture(), roughness: 0.9, metalness: 0, envMapIntensity: 0.35 });
    const slabEdge = new THREE.MeshStandardMaterial({ color: 0x6b5b40, roughness: 0.95, envMapIntensity: 0.2 });
    for (const s of CONFIG.slabs) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(s.w, s.h, s.d), [slabEdge, slabEdge, slabMat, slabEdge, slabEdge, slabEdge]);
      slab.position.set(s.x, s.top - s.h / 2, s.z);
      slab.receiveShadow = true;
      slab.castShadow = true;
      this.scene.add(slab);
    }
    // Canyon floor marker: dark strip so the gap reads at a glance.
    const canyon = new THREE.Mesh(
      new THREE.BoxGeometry(CONFIG.canyon.x1 - CONFIG.canyon.x0, 0.08, CONFIG.canyon.z1 - CONFIG.canyon.z0),
      new THREE.MeshStandardMaterial({ color: 0x2e2418, roughness: 1, envMapIntensity: 0.1 }),
    );
    canyon.position.set((CONFIG.canyon.x0 + CONFIG.canyon.x1) / 2, 0.05, 0);
    canyon.receiveShadow = true;
    this.scene.add(canyon);
  }

  buildScenery() {
    // Distant hills.
    const hillMat = new THREE.MeshStandardMaterial({ color: 0x4a5a35, roughness: 1, envMapIntensity: 0.15 });
    const hills = [
      { x: -34, z: -26, r: 16, h: 7 },
      { x: 6, z: -32, r: 20, h: 9 },
      { x: 34, z: -22, r: 14, h: 6 },
      { x: -30, z: 26, r: 15, h: 6 },
      { x: 30, z: 28, r: 17, h: 8 },
    ];
    for (const h of hills) {
      const hill = new THREE.Mesh(new THREE.ConeGeometry(h.r, h.h, 7), hillMat);
      hill.position.set(h.x, h.h / 2 - 0.5, h.z);
      this.scene.add(hill);
    }
    // A red barn silhouette on the horizon.
    const barn = new THREE.Group();
    const barnBody = new THREE.Mesh(
      new THREE.BoxGeometry(7, 4.5, 5),
      new THREE.MeshStandardMaterial({ color: 0x8a3226, roughness: 0.9, envMapIntensity: 0.2 }),
    );
    barnBody.position.y = 2.25;
    barn.add(barnBody);
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(5.2, 2.4, 4),
      new THREE.MeshStandardMaterial({ color: 0x5a2a1e, roughness: 0.95, envMapIntensity: 0.15 }),
    );
    roof.position.y = 5.7;
    roof.rotation.y = Math.PI / 4;
    barn.add(roof);
    barn.position.set(-26, 0, -20);
    barn.rotation.y = 0.5;
    this.scene.add(barn);
    // Fence posts around the slabs.
    const postMat = new THREE.MeshStandardMaterial({ color: 0x6e5233, roughness: 0.95, envMapIntensity: 0.2 });
    const postGeo = new THREE.BoxGeometry(0.18, 1.1, 0.18);
    for (let x = -13; x <= 17; x += 2) {
      for (const z of [-9.6, 9.6]) {
        if (x > -3 && x < 5) continue; // leave the canyon mouth open
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.set(x, 1.15, z);
        post.castShadow = true;
        this.scene.add(post);
      }
    }
    // A few crates and a barrel at the edges, for scale.
    const crateMat = new THREE.MeshStandardMaterial({ color: 0xa8874f, roughness: 0.85, envMapIntensity: 0.3 });
    const crates = [
      { x: -12.4, y: 1.2, z: -8.2, s: 1.2 },
      { x: -11.2, y: 1.2, z: -8.4, s: 1.2 },
      { x: -11.8, y: 2.4, z: -8.3, s: 1.2 },
      { x: 15.8, y: 1.35, z: 8.2, s: 1.5 },
    ];
    for (const c of crates) {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(c.s, c.s, c.s), crateMat);
      crate.position.set(c.x, c.y, c.z);
      crate.rotation.y = c.x * 0.3;
      crate.castShadow = true;
      crate.receiveShadow = true;
      this.scene.add(crate);
    }
  }

  render() {
    this.composer.render();
  }

  dispose() {
    this.resizeObserver.disconnect();
    this.renderer.dispose();
  }
}
