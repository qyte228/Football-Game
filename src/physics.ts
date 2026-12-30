export type Point = { x: number; z: number };
export const clamp = (v: number, l = -1, h = 1) => Math.min(h, Math.max(l, v));
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
export const H = 1 / 120,
  R = 0.11,
  M = 0.43;
export const ball = (x = 0, z = 0) => ({
  x,
  z,
  y: R,
  u: 0,
  v: 0,
  w: 0,
  squash: 0,
  sx: 0,
  sy: 0,
  sz: 0,
});
export type Ball = ReturnType<typeof ball>;
export function impact(b: Ball, x: number, y: number, z: number, e: number) {
  const d = Math.hypot(x, y, z) || 1;
  x /= d;
  y /= d;
  z /= d;
  const f = -(b.u * x + b.v * y + b.w * z) * (1 + e);
  if (f <= 0) return;
  b.u += x * f;
  b.v += y * f;
  b.w += z * f;
  // Tangential impulse at the contact point of a thin hollow sphere (I=2mr²/3).
  const inward = b.u * x + b.v * y + b.w * z;
  const tx = b.u - inward * x - R * (b.sy * z - b.sz * y);
  const ty = b.v - inward * y - R * (b.sz * x - b.sx * z);
  const tz = b.w - inward * z - R * (b.sx * y - b.sy * x);
  const friction = Math.min(0.4, (0.23 * f) / (Math.hypot(tx, ty, tz) || 1));
  b.u -= friction * tx;
  b.v -= friction * ty;
  b.w -= friction * tz;
  const torque = (1.5 * friction) / R;
  b.sx += torque * (y * tz - z * ty);
  b.sy += torque * (z * tx - x * tz);
  b.sz += torque * (x * ty - y * tx);
}
export function flight(b: Ball, wet: number, wind: number, dt: number) {
  const grounded = b.y <= R + 0.00001 && b.v <= 0 && b.v > -0.15;
  const oldX = b.x,
    oldZ = b.z,
    oldY = b.y;
  const u = b.u,
    w = b.w - wind * (grounded ? 0.13 : 1),
    v = b.v,
    s = Math.hypot(u, w, v),
    drag = ((0.5 * 1.22 * Math.PI * R * R * 0.27) / M) * s;
  const knuckle =
    s > 23 && Math.abs(b.sy) + Math.abs(b.sz) < 4
      ? Math.sin(b.x * 0.53 + b.z * 0.42) * 2.8 +
        Math.sin(b.x * 1.23 - b.z * 0.8) * 1.4
      : 0;
  b.u += dt * (-drag * u + 0.005 * (b.sy * w - b.sz * v));
  b.w += dt * (-drag * w + 0.005 * (b.sx * v - b.sy * u) + knuckle);
  b.v +=
    dt * (-9.81 - drag * v + (grounded ? 0 : 0.005) * (b.sz * u - b.sx * w));
  b.sx *= 1 - 0.35 * dt;
  b.sy *= 1 - 0.35 * dt;
  b.sz *= 1 - 0.35 * dt;
  b.x += b.u * dt;
  b.z += b.w * dt;
  b.y += b.v * dt;
  let sound = "";
  if (b.y < R) {
    b.y = R;
    if (b.v < -1) {
      sound = "bounce";
      const restitution = clamp(
        0.69 - 0.011 * Math.abs(b.v) - 0.12 * wet,
        0.36,
        0.67,
      );
      impact(b, 0, 1, 0, restitution);
    } else {
      b.v = 0;
      const k = Math.max(
        0,
        1 - (dt * (1.65 - 0.5 * wet)) / Math.max(0.01, Math.hypot(b.u, b.w)),
      );
      b.u *= k;
      b.w *= k;
      // Friction progressively brings skidding contacts into pure rolling.
      const slipX = b.u + R * b.sz,
        slipZ = b.w - R * b.sx;
      const grip = Math.min(
        0.4,
        ((6 - 2 * wet) * dt) / (Math.hypot(slipX, slipZ) || 1),
      );
      b.u -= grip * slipX;
      b.w -= grip * slipZ;
      b.sz -= (grip * slipX * 1.5) / R;
      b.sx += (grip * slipZ * 1.5) / R;
      if (Math.hypot(b.u, b.w) < 0.035) {
        b.u = b.w = b.sx = b.sz = 0;
      }
    }
  }
  // Solve the first contact of the swept centre against the goal cylinders.
  if (Math.max(Math.abs(oldX), Math.abs(b.x)) >= 52.33) {
    const side = Math.sign(oldX || b.x);
    const dx = oldX - side * 52.5,
      vx = b.x - oldX;
    for (const bar of [false, true]) {
      const offset = bar ? oldY - 2.5 : oldZ - (Math.sign(oldZ) || 1) * 3.72;
      const vy = bar ? b.y - oldY : b.z - oldZ;
      const a = vx * vx + vy * vy,
        dot = dx * vx + offset * vy;
      const det = dot * dot - a * (dx * dx + offset * offset - 0.17 ** 2);
      if (!a || dot >= 0 || det < 0) continue;
      const t = Math.max(0, (-dot - Math.sqrt(det)) / a);
      if (t > 1) continue;
      const x = dx + vx * t,
        y = offset + vy * t;
      if (
        bar
          ? Math.abs(oldZ + (b.z - oldZ) * t) > 3.72
          : oldY + (b.y - oldY) * t > 2.5
      )
        continue;
      impact(b, x, bar ? y : 0, bar ? 0 : y, 0.79);
      b.x = oldX + vx * t + b.u * dt * (1 - t);
      b.z = oldZ + (b.z - oldZ) * t + b.w * dt * (1 - t);
      b.y = Math.max(R, oldY + (b.y - oldY) * t + b.v * dt * (1 - t));
      sound = "post";
      break;
    }
  }
  return sound;
}
