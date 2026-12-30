import type { Match } from "./game";
import { snapshot, apply } from "./net";
import { clamp } from "./physics";
type Frame = ReturnType<typeof snapshot>;
export class Replay {
  frames: Frame[] = [];
  running = false;
  elapsed = 0;
  last = -100;
  record(m: Match) {
    if (m.phase === "play" && !m.restart && m.tick - this.last >= 5) {
      this.frames.push(structuredClone(snapshot(m)));
      if (this.frames.length > 64) this.frames.shift();
      this.last = m.tick;
    } else if (m.restart) this.frames.length = 0;
    else if (m.phase === "goal" && this.frames.length > 6 && m.delay < 2.62) {
      this.running = true;
      this.elapsed = 0;
    }
  }
  draw(m: Match, dt: number, render: (t: number) => void) {
    const original = snapshot(m),
      prev = m.c.cam;
    original.p = original.p.map((row) => row.slice());
    this.elapsed += dt;
    const f = this.elapsed * 15;
    const index = Math.floor(f);
    if (index >= this.frames.length - 1) {
      this.end();
      return;
    }
    const a = this.frames[index],
      b = this.frames[index + 1],
      alpha = clamp(f - index, 0, 1);
    apply(m, a);
    m.b = { ...a.b };
    for (const k of ["x", "z", "y"] as const)
      m.b[k] += (b.b[k] - m.b[k]) * alpha;
    m.players.forEach((p, i) => {
      p.x += (Number(b.p[i][0]) - p.x) * alpha;
      p.z += (Number(b.p[i][1]) - p.z) * alpha;
    });
    m.c.cam = this.elapsed < 2 ? 4 : 3;
    render(dt * 0.62);
    apply(m, original);
    m.c.cam = prev;
  }
  end() {
    this.running = false;
    this.frames.length = 0;
  }
}
