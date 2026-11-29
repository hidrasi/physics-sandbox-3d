// Bengkel Gravitasi — small vector/quaternion math (plain objects, no allocation
// in hot paths where it matters: most helpers write into a target object).
export function v3(x = 0, y = 0, z = 0) {
  return { x, y, z };
}

export function v3copy(a, out = v3()) {
  out.x = a.x;
  out.y = a.y;
  out.z = a.z;
  return out;
}

export function v3add(a, b, out = v3()) {
  out.x = a.x + b.x;
  out.y = a.y + b.y;
  out.z = a.z + b.z;
  return out;
}

export function v3sub(a, b, out = v3()) {
  out.x = a.x - b.x;
  out.y = a.y - b.y;
  out.z = a.z - b.z;
  return out;
}

export function v3scale(a, s, out = v3()) {
  out.x = a.x * s;
  out.y = a.y * s;
  out.z = a.z * s;
  return out;
}

export function v3dot(a, b) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function v3cross(a, b, out = v3()) {
  out.x = a.y * b.z - a.z * b.y;
  out.y = a.z * b.x - a.x * b.z;
  out.z = a.x * b.y - a.y * b.x;
  return out;
}

export function v3len(a) {
  return Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
}

export function v3lenSq(a) {
  return a.x * a.x + a.y * a.y + a.z * a.z;
}

export function v3normalize(a, out = v3()) {
  const l = v3len(a);
  if (l < 1e-12) {
    out.x = 1;
    out.y = 0;
    out.z = 0;
    return out;
  }
  return v3scale(a, 1 / l, out);
}

// Quaternion {x, y, z, w}, unit length.
export function quatIdentity() {
  return { x: 0, y: 0, z: 0, w: 1 };
}

export function quatFromAxisAngle(axis, angle, out = quatIdentity()) {
  const half = angle / 2;
  const s = Math.sin(half);
  out.x = axis.x * s;
  out.y = axis.y * s;
  out.z = axis.z * s;
  out.w = Math.cos(half);
  return out;
}

export function quatFromEuler(yaw, pitch = 0, roll = 0) {
  // Yaw (Y) then pitch (X) then roll (Z), applied Y * X * Z.
  const qy = quatFromAxisAngle(v3(0, 1, 0), yaw);
  const qx = quatFromAxisAngle(v3(1, 0, 0), pitch);
  const qz = quatFromAxisAngle(v3(0, 0, 1), roll);
  return quatMul(quatMul(qy, qx), qz);
}

export function quatMul(a, b, out = quatIdentity()) {
  out.x = a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y;
  out.y = a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x;
  out.z = a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w;
  out.w = a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z;
  return out;
}

export function quatConjugate(q, out = quatIdentity()) {
  out.x = -q.x;
  out.y = -q.y;
  out.z = -q.z;
  out.w = q.w;
  return out;
}

export function quatNormalize(q, out = q) {
  const l = Math.sqrt(q.x * q.x + q.y * q.y + q.z * q.z + q.w * q.w);
  if (l < 1e-12) {
    out.x = 0;
    out.y = 0;
    out.z = 0;
    out.w = 1;
    return out;
  }
  out.x = q.x / l;
  out.y = q.y / l;
  out.z = q.z / l;
  out.w = q.w / l;
  return out;
}

// Rotate vector v by unit quaternion q (v' = q * v * q^-1).
export function quatRotate(q, vec, out = v3()) {
  const x = vec.x;
  const y = vec.y;
  const z = vec.z;
  const qx = q.x;
  const qy = q.y;
  const qz = q.z;
  const qw = q.w;
  // t = 2 * cross(q.xyz, v)
  const tx = 2 * (qy * z - qz * y);
  const ty = 2 * (qz * x - qx * z);
  const tz = 2 * (qx * y - qy * x);
  // v' = v + qw * t + cross(q.xyz, t)
  out.x = x + qw * tx + (qy * tz - qz * ty);
  out.y = y + qw * ty + (qz * tx - qx * tz);
  out.z = z + qw * tz + (qx * ty - qy * tx);
  return out;
}

// Integrate orientation: q += 0.5 * dt * (omega_quat * q), then normalize.
export function quatIntegrate(q, angVel, dt) {
  const half = dt / 2;
  const ox = angVel.x;
  const oy = angVel.y;
  const oz = angVel.z;
  const x = q.x;
  const y = q.y;
  const z = q.z;
  const w = q.w;
  q.x = x + half * (w * ox + y * oz - z * oy);
  q.y = y + half * (w * oy + z * ox - x * oz);
  q.z = z + half * (w * oz + x * oy - y * ox);
  q.w = w + half * (-x * ox - y * oy - z * oz);
  quatNormalize(q);
  return q;
}

// The three world-space axes of a body (columns of its rotation matrix).
export function bodyAxes(q, out = [v3(), v3(), v3()]) {
  const x = { x: 1, y: 0, z: 0 };
  const y = { x: 0, y: 1, z: 0 };
  const z = { x: 0, y: 0, z: 1 };
  quatRotate(q, x, out[0]);
  quatRotate(q, y, out[1]);
  quatRotate(q, z, out[2]);
  return out;
}

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}
