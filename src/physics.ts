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
  b.sx += (y * b.w - z * b.v) * 0.36;
  b.sz += (x * b.v - y * b.u) * 0.36;
}
export function flight(b: Ball, wet: number, wind: number, dt: number) {
  const u = b.u,
    w = b.w - wind,
    v = b.v,
    s = Math.hypot(u, w, v),
    drag = ((0.5 * 1.22 * Math.PI * R * R * 0.27) / M) * s;
  const knuckle =
    s > 23 && Math.abs(b.sy) + Math.abs(b.sz) < 4
      ? Math.sin(b.x * 1.54 + b.z) * 3
      : 0;
  b.u += dt * (-drag * u + 0.005 * (b.sy * w - b.sz * v));
  b.w += dt * (-drag * w + 0.005 * (b.sx * v - b.sy * u) + knuckle);
  b.v += dt * (-9.81 - drag * v + 0.005 * (b.sz * u - b.sx * w));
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
      b.v *= -0.61 + 0.12 * wet;
      b.u *= 0.87 + 0.08 * wet;
      b.w *= 0.87 + 0.08 * wet;
    } else {
      b.v = 0;
      const k = Math.max(
        0,
        1 - (dt * (1.65 - 0.5 * wet)) / Math.max(0.01, Math.hypot(b.u, b.w)),
      );
      b.u *= k;
      b.w *= k;
    }
    b.sz = -b.u / R;
    b.sx = b.w / R;
  }
  const side = Math.sign(b.x),
    dx = b.x - side * 52.5,
    dz = b.z - Math.sign(b.z) * 3.72,
    dy = b.y - 2.5;
  if (Math.abs(dx) < 0.17) {
    if (Math.hypot(dx, dz) < 0.17 && dy <= 0) {
      impact(b, dx, 0, dz, 0.79);
      sound = "post";
    } else if (Math.hypot(dx, dy) < 0.17 && Math.abs(b.z) <= 3.72) {
      impact(b, dx, dy, 0, 0.79);
      sound = "post";
    }
  }
  return sound;
}
