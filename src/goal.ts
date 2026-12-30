import { H, M, R, clamp, type Ball } from "./physics";
// Shared edge vertices join the two flanks, roof and rear panel. Pinned boundary,
// damped Verlet integration, pre-tension and distance projections at 120 Hz.
export class GoalNet {
  rest: number[] = [];
  edges: number[] = [];
  pins: boolean[] = [];
  points: Float32Array;
  old: Float32Array;
  awake = 0;
  vibration = 0;
  side = 1;
  constructor() {
    const ids = new Map<string, number>(),
      links = new Set<string>();
    const node = (x: number, y: number, z: number) => {
      const key = [x, y, z].join();
      if (ids.has(key)) return ids.get(key)!;
      const i = this.rest.length;
      ids.set(key, i);
      this.rest.push(52.5 + x / 6, (y * 2.5) / 15, (z * 7.44) / 44 - 3.72);
      this.pins.push(!x || !y);
      return i;
    };
    const link = (a: number, b: number) => {
      const key = Math.min(a, b) + ":" + Math.max(a, b);
      if (links.has(key)) return;
      links.add(key);
      const q = this.rest;
      this.edges.push(
        a,
        b,
        Math.hypot(q[a] - q[b], q[a + 1] - q[b + 1], q[a + 2] - q[b + 2]),
      );
    };
    for (let x = 0; x <= 12; x++)
      for (let y = 0; y <= 15; y++)
        for (let z = 0; z <= 44; z++) {
          if (x !== 12 && y !== 15 && z !== 0 && z !== 44) continue;
          const i = node(x, y, z);
          if (x && (y === 15 || z === 0 || z === 44))
            link(i, node(x - 1, y, z));
          if (y && (x === 12 || z === 0 || z === 44))
            link(i, node(x, y - 1, z));
          if (z && (x === 12 || y === 15)) link(i, node(x, y, z - 1));
        }
    this.points = new Float32Array(this.rest);
    this.old = this.points.slice();
  }
  hit(b: Ball, axis: number, sign: number, speed: number) {
    this.awake = 320;
    this.side = Math.sign(b.x);
    const q = this.points,
      k = Math.min(1.1, speed * M * 0.086);
    for (let i = 0; i < q.length; i += 3) {
      if (this.pins[i / 3]) continue;
      const r =
        (q[i] - Math.abs(b.x)) ** 2 +
        (q[i + 1] - b.y) ** 2 +
        (q[i + 2] - b.z) ** 2;
      if (r < 1) this.old[i + axis] -= sign * k * Math.exp(-r * 6) * 0.126;
    }
  }
  frame(b: Ball) {
    this.vibration = 0.031;
    this.hit(b, 0, 1, 5);
  }
  step(b?: Ball) {
    this.vibration *= 0.94;
    const q = this.points,
      prev = this.old,
      base = this.rest;
    if (b) {
      const s = Math.sign(b.x);
      for (const [axis, sign, depth, speed] of [
        [0, 1, Math.abs(b.x) + R - 54.5, s * b.u],
        [1, 1, b.y + R - 2.5, b.v],
        [2, Math.sign(b.z), Math.abs(b.z) + R - 3.72, Math.sign(b.z) * b.w],
      ]) {
        if (depth <= 0) continue;
        // Transfer the incoming normal impulse to a neighbourhood of knots.
        if (speed > 0) this.hit(b, axis, sign, speed);
        if (axis === 0) {
          b.x -= depth * s;
          b.u = -s * Math.abs(speed) * 0.13;
        }
        if (axis === 1) {
          b.y -= depth;
          b.v = -Math.abs(speed) * 0.19;
        }
        if (axis === 2) {
          b.z -= depth * sign;
          b.w = -sign * Math.abs(speed) * 0.18;
        }
      }
    }
    if (this.awake <= 0) return;
    this.awake--;
    if (!this.awake) {
      q.set(base);
      prev.set(base);
      return;
    }
    for (let i = 0; i < q.length; i++) {
      const a = q[i];
      q[i] += (a - prev[i]) * 0.948 + (base[i] - a) * H * 1.24;
      prev[i] = a;
    }
    const e = this.edges;
    for (let sweep = 0; sweep < 2; sweep++)
      for (let i = 0; i < e.length; i += 3) {
        const a = e[i],
          b = e[i + 1],
          dx = q[b] - q[a],
          dy = q[b + 1] - q[a + 1],
          dz = q[b + 2] - q[a + 2];
        const wa = this.pins[a / 3] ? 0 : 1,
          wb = this.pins[b / 3] ? 0 : 1;
        const f =
          (clamp(
            1 - e[i + 2] / (Math.sqrt(dx * dx + dy * dy + dz * dz) || 1),
            -0.15,
            0.8,
          ) *
            0.67) /
          (wa + wb || 1);
        q[a] += wa * dx * f;
        q[a + 1] += wa * dy * f;
        q[a + 2] += wa * dz * f;
        q[b] -= wb * dx * f;
        q[b + 1] -= wb * dy * f;
        q[b + 2] -= wb * dz * f;
      }
  }
}
