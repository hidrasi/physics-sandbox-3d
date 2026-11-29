// Bengkel Gravitasi — physics, powered by the vendored cannon-es library
// (v0.20.0, MIT) at game/vendor/cannon-es.min.js.
//
// The first version of this file was a hand-written sequential-impulse
// solver. It passed the basic logic tests but could not hold a resting
// stack: a 6-block column or a 13-block tower slowly walked itself apart
// (positional correction and corner friction fed energy back in), and the
// tower built for the runtuh challenge collapsed before the player fired.
// cannon-es is a mature, well-tested rigid-body engine with a proper
// Gauss-Seidel solver, warm starting and sleeping bodies, and it holds
// stacks, Jenga towers and plank bridges still.
//
// This file keeps the exact API the game and the logic tests were written
// against — Body / PhysicsWorld, plain {x,y,z} positions and velocities,
// b.sleeping, b.moved, b.spawnPos, physics.impacts — so no other game file
// changes. The cannon-es Body lives on `body._c`; pos/quat/vel/angVel are
// getters that return cannon's own Vec3/Quaternion, so reading them and
// assigning to their components (or replacing them wholesale) writes
// straight through to the simulation.
import * as CANNON from '../vendor/cannon-es.min.js';
import { v3 } from './math3.js';
import { CONFIG } from './config.js';

let nextBodyId = 1;

export class Body {
  constructor(def) {
    this.id = nextBodyId++;
    this.shape = def.shape; // 'box' | 'sphere'
    this.size = def.size.slice(); // box: full extents [x,y,z]; sphere: [diameter]
    this.half = this.shape === 'box'
      ? v3(this.size[0] / 2, this.size[1] / 2, this.size[2] / 2)
      : v3(this.size[0] / 2, this.size[0] / 2, this.size[0] / 2);
    this.radius = this.shape === 'sphere' ? this.size[0] / 2 : 0;
    this.mass = def.mass ?? 1;
    this.restitution = def.restitution ?? 0.1;
    this.friction = def.friction ?? 0.5;
    this.material = def.material ?? null; // cosmetic part id, e.g. 'kayu'
    this.userData = def.userData ?? {};
    this.isStatic = !!def.static || this.mass === 0;
    this.spawnPos = { x: def.pos.x, y: def.pos.y, z: def.pos.z };
    this.moved = 0; // metres travelled since creation (for "fallen" checks)
    this.mesh = null; // filled in by the game (Three.js mesh)

    const shape = this.shape === 'sphere'
      ? new CANNON.Sphere(this.radius)
      : new CANNON.Box(new CANNON.Vec3(this.half.x, this.half.y, this.half.z));
    this._c = new CANNON.Body({
      mass: this.isStatic ? 0 : this.mass,
      shape,
      position: new CANNON.Vec3(def.pos.x, def.pos.y, def.pos.z),
      quaternion: def.quat
        ? new CANNON.Quaternion(def.quat.x, def.quat.y, def.quat.z, def.quat.w)
        : new CANNON.Quaternion(),
      allowSleep: !this.isStatic,
      sleepSpeedLimit: 0.15, // matches the old engine: speed < ~0.15 m/s
      sleepTimeLimit: 0.4, // ...for 0.4 s counts as asleep
    });
    if (def.vel) this._c.velocity.set(def.vel.x, def.vel.y, def.vel.z);
    if (def.angVel) this._c.angularVelocity.set(def.angVel.x, def.angVel.y, def.angVel.z);
    // Back-reference so collide handlers can find this wrapper.
    this._c._wrapper = this;
  }

  // Position / rotation / velocities: cannon's own vectors, so reads and
  // component writes (b.pos.x = ..., b.vel.x = 0) act on the simulation.
  get pos() { return this._c.position; }
  set pos(v) { this._c.position.set(v.x, v.y, v.z); }
  get quat() { return this._c.quaternion; }
  set quat(q) { this._c.quaternion.set(q.x, q.y, q.z, q.w); }
  get vel() { return this._c.velocity; }
  set vel(v) { this._c.velocity.set(v.x, v.y, v.z); }
  get angVel() { return this._c.angularVelocity; }
  set angVel(v) { this._c.angularVelocity.set(v.x, v.y, v.z); }

  get sleeping() { return this._c.sleepState === CANNON.Body.SLEEPING; }
  wake() { this._c.wakeUp(); }
}

export class PhysicsWorld {
  constructor() {
    this.bodies = [];
    this.impacts = []; // { speed, point } from this step's collisions
    this._world = new CANNON.World({
      gravity: new CANNON.Vec3(0, CONFIG.gravity, 0),
    });
    this._world.broadphase = new CANNON.SAPBroadphase(this._world);
    this._world.allowSleep = true;
    this._world.solver.iterations = CONFIG.solverIterations;
    this._world.defaultContactMaterial.friction = 0.5;
    this._world.defaultContactMaterial.restitution = 0.1;
    // cannon Materials keyed by "friction|restitution", so bodies with the
    // same surface behaviour share one material and every pair of surfaces
    // gets a ContactMaterial with the right friction/restitution.
    this._materials = new Map();
    this._impactPairs = new Set();
  }

  get gravity() { return this._world.gravity.y; }
  set gravity(g) { this._world.gravity.set(0, g, 0); }

  // cannon-es exposes the last step's contact equations here.
  get contacts() { return this._world.contacts; }

  _materialFor(friction, restitution) {
    const key = `${friction}|${restitution}`;
    let mat = this._materials.get(key);
    if (mat) return mat;
    mat = new CANNON.Material(`surface-${key}`);
    this._materials.set(key, mat);
    // Register contact materials against every surface seen so far,
    // including itself (a body pair needs an entry even for same-surface).
    for (const [otherKey, other] of this._materials) {
      const [of, or_] = otherKey.split('|').map(Number);
      const cm = new CANNON.ContactMaterial(mat, other, {
        friction: (friction + of) / 2,
        restitution: Math.min(restitution, or_),
      });
      this._world.addContactMaterial(cm);
    }
    return mat;
  }

  addBody(body) {
    body._c.material = this._materialFor(body.friction, body.restitution);
    body._c.addEventListener('collide', (e) => this._onCollide(body, e));
    this._world.addBody(body._c);
    this.bodies.push(body);
  }

  removeBody(body) {
    this._world.removeBody(body._c);
    const i = this.bodies.indexOf(body);
    if (i >= 0) this.bodies.splice(i, 1);
  }

  _onCollide(body, e) {
    const other = e.body && e.body._wrapper;
    if (!other) return;
    // Each collision fires once per body; record it only once per step.
    const key = body.id < other.id ? `${body.id}:${other.id}` : `${other.id}:${body.id}`;
    if (this._impactPairs.has(key)) return;
    this._impactPairs.add(key);
    const speed = Math.abs(e.contact.getImpactVelocityAlongNormal());
    if (speed > 1.5) {
      const p = e.contact.bi.position;
      const r = e.contact.ri;
      this.impacts.push({
        speed,
        point: { x: p.x + r.x, y: p.y + r.y, z: p.z + r.z },
      });
    }
  }

  // Advance the simulation by dt seconds, in fixed 1/120 s substeps so
  // results are identical on every run (the logic tests rely on this).
  step(dt) {
    this.impacts.length = 0;
    this._impactPairs.clear();
    const sub = Math.max(1, Math.round(dt / (1 / 120)));
    for (let i = 0; i < sub; i++) {
      const before = this.bodies.map((b) => [b._c.position.x, b._c.position.y, b._c.position.z]);
      this._world.step(1 / 120);
      this.bodies.forEach((b, j) => {
        const p = b._c.position;
        const dx = p.x - before[j][0];
        const dy = p.y - before[j][1];
        const dz = p.z - before[j][2];
        b.moved += Math.sqrt(dx * dx + dy * dy + dz * dz);
      });
    }
  }
}
