import { ball, flight, clamp, dist, H, R, type Point } from "./physics.ts";
import { card, shape, type Config } from "./teams.ts";
export const input = () => ({
  x: 0,
  z: 0,
  run: false,
  action: "",
  power: 0,
  swipe: "",
});
export type Input = ReturnType<typeof input>;
const stats = () => ({
  pos: 0,
  shots: 0,
  target: 0,
  xg: 0,
  passes: 0,
  ok: 0,
  saves: 0,
  fouls: 0,
  off: 0,
});
function squad(c: Config, t: number) {
  return shape(t ? 0 : c.formation).map(({ x, z, role }, j) => ({
    x,
    z,
    role,
    base: x,
    lane: z,
    t,
    j,
    i: t * 11 + j,
    card: card(t ? c.away : c.home, t ? j : c.order[j]),
    dx: 0,
    dz: 0,
    u: 0,
    w: 0,
    face: 0,
    energy: 1,
    cool: 0,
    slide: 0,
    kick: 0,
    dive: 0,
    jump: 0,
    yellow: 0,
    out: false,
  }));
}
export type Player = ReturnType<typeof squad>[number];
export class Match {
  players: Player[];
  used: number[] = [];
  buffer = [0, 0];
  b = ball();
  controls = [input(), input()];
  active = [9, 20];
  humans = [true, false];
  score = [0, 0];
  stats = [stats(), stats()];
  half = 1;
  clock = 0;
  added = 0;
  tick = 0;
  phase = "play";
  event = "";
  notice = 0;
  delay = 0;
  restart = "";
  taker = 0;
  last = 0;
  side = 0;
  off: number[] = [];
  pass = -1;
  shot = -1;
  target = -1;
  lock = 0;
  think = 0;
  wet = 0;
  wind = 0;
  gold = false;
  series = false;
  kicks = [0, 0];
  pens = [0, 0];
  sound = (kind: string) => {};
  constructor(
    public c: Config,
    public training = false,
  ) {
    this.players = [...squad(c, 0), ...squad(c, 1)];
    this.wet = [0, 0.1, 0.7, 1, 0.55, 0, 0, 0, 0.1][c.weather];
    this.wind = c.weather === 7 ? 7 : this.wet * 2;
    if (training)
      this.players.forEach((p) => (p.out = p.i !== 9 && p.i !== 11));
    this.kickoff(0);
  }
  dir(t: number) {
    return (t ? -1 : 1) * (this.half % 2 ? 1 : -1);
  }
  say(s: string, d = 2) {
    this.event = s;
    this.notice = d;
  }
  team(t: number) {
    return this.players.filter((p) => p.t === t && !p.out);
  }
  nearest(t: number, b: Point = this.b) {
    return this.team(t).sort((p, q) => dist(p, b) - dist(q, b))[0];
  }
  place(p: Player, x: number, z: number) {
    Object.assign(p, {
      x,
      z,
      u: 0,
      w: 0,
      dx: x,
      dz: z,
      face: (this.dir(p.t) * Math.PI) / 2,
      cool: 0,
      slide: 0,
      dive: 0,
    });
  }
  kickoff(t: number) {
    for (const p of this.players) {
      const d = this.dir(p.t);
      this.place(p, p.base > 0 ? -2 - (p.j % 3) * 1.9 : p.base * d, p.lane * d);
    }
    this.set(
      this.training ? "Тренировка" : "Начальный удар",
      t,
      this.training ? 30 * this.dir(0) : 0,
      0,
    );
  }
  set(kind: string, t: number, x: number, z: number) {
    this.controls.forEach((k) => (k.action = ""));
    this.buffer = [0, 0];
    this.restart = kind;
    this.side = t;
    this.b = ball(x, z);
    this.off = [];
    this.pass = this.shot = this.target = -1;
    this.lock = 0;
    this.delay = 0.45;
    this.think = 0;
    this.added += this.clock ? 4 : 0;
    const d = this.dir(t),
      pen = kind === "Пенальти";
    let a = this.nearest(t);
    if (kind === "Удар от ворот") a = this.team(t)[0];
    if (pen || kind === "Начальный удар")
      a = this.team(t).find((p) => p.j === 9) || a;
    if (kind === "Удар от ворот") {
      for (const p of this.team(t)) if (p.j) this.place(p, d * p.base, p.lane);
      for (const p of this.team(1 - t))
        if (p.j) this.place(p, -d * p.base, p.lane);
    }
    if (pen || kind === "Штрафной" || kind === "Угловой") {
      for (const p of this.players)
        if (p.j && p !== a && !p.out)
          this.place(p, d * (22 + p.j * 0.72), p.lane * 0.58);
      if (kind === "Угловой")
        for (const p of this.players)
          if (p.j && (p.t === t ? p.j > 6 : p.j <= 4))
            this.place(p, d * (40 + (p.j % 4) * 2), p.lane * 0.22);
      if (kind === "Штрафной" && Math.abs(x - 52 * d) < 32) {
        const l = Math.hypot(52 * d - x, z);
        this.team(1 - t)
          .slice(1, 5)
          .forEach((p, i) =>
            this.place(
              p,
              x + (10 * (52 * d - x)) / l,
              z - (10 * z) / l + (i - 1.5) * 0.7,
            ),
          );
      }
    }
    for (const p of this.team(1 - t)) {
      if (!p.j && pen) this.place(p, d * 52.1, 0);
      else if (dist(p, this.b) < (kind === "Аут" ? 2 : 9.15))
        this.place(p, x - d * 9.5, z);
    }
    this.taker = this.active[t] = this.last = a.i;
    this.active[1 - t] = pen ? this.team(1 - t)[0].i : this.nearest(1 - t).i;
    this.place(a, x - 0.62 * d, z);
    this.say(kind, 2);
    this.sound("whistle");
  }
  step() {
    const b = this.b;
    this.notice -= H;
    this.tick++;
    if (this.phase === "goal" || this.phase === "miss") {
      this.delay -= H;
      if (this.phase === "goal") {
        flight(b, this.wet, 0, H);
        if (Math.abs(b.x) > 54.34) {
          b.x = Math.sign(b.x) * 54.34;
          b.u *= -0.17;
        }
        if (Math.abs(b.z) > 3.53) {
          b.z = Math.sign(b.z) * 3.53;
          b.w *= -0.2;
        }
        if (b.y > 2.32) {
          b.y = 2.32;
          b.v = -Math.abs(b.v) * 0.21;
        }
      }
      if (this.delay <= 0) {
        if (this.series) this.nextPen();
        else if (this.gold) this.phase = "end";
        else {
          this.phase = "play";
          this.kickoff(this.training ? 0 : 1 - this.side);
        }
      }
      return;
    }
    if (this.phase !== "play") return;
    this.lock -= H;
    if (this.restart) {
      this.delay -= H;
      const a = this.players[this.taker],
        k = this.controls[a.t];
      if (this.restart === "Пенальти") {
        const g = this.team(1 - a.t)[0];
        if (this.humans[g.t])
          g.z = clamp(g.z + this.controls[g.t].z * H * 5, -3.4, 3.4);
      }
      if (
        this.delay < 0 &&
        (this.humans[a.t]
          ? k.action ||
            (!["Штрафной", "Угловой", "Пенальти", "Аут"].includes(
              this.restart,
            ) &&
              Math.hypot(k.x, k.z) > 0.3)
          : this.delay < -0.65)
      ) {
        const kind = this.restart;
        this.restart = "";
        this.strike(
          a,
          k.action ||
            (this.humans[a.t]
              ? "touch"
              : kind === "Пенальти"
                ? "shoot"
                : kind === "Угловой"
                  ? "through"
                  : "pass"),
          kind,
        );
        k.action = "";
      }
      return;
    }
    if (!this.training && !this.series) {
      this.clock += (H * 45) / this.c.minutes;
      if (
        this.clock >=
        (this.half <= 2 ? 2700 : 900) + Math.min(180, this.added)
      ) {
        this.phase =
          this.half % 2
            ? "break"
            : this.score[0] === this.score[1]
              ? this.half === 2
                ? "draw"
                : "series"
              : "end";
        this.sound("whistle");
        return;
      }
    }
    this.stats[this.side].pos += H;
    if (this.tick % 10 === 0) this.ai();
    for (const p of this.players) {
      if (p.out) continue;
      const human = this.humans[p.t] && p.i === this.active[p.t],
        k = this.controls[p.t];
      p.cool -= H;
      p.kick -= H;
      p.slide -= H;
      p.dive -= H;
      p.jump -= H;
      let x = human ? k.x : p.dx - p.x,
        z = human ? k.z : p.dz - p.z;
      if (human && k.run && this.side !== p.t && Math.hypot(x, z) < 0.1) {
        x = b.x - p.x;
        z = b.z - p.z;
      }
      const l = Math.hypot(x, z),
        sprint = human ? k.run : dist(p, b) < 9;
      const rate =
        (p.card.pace * 0.035 + 3.05) *
        (sprint ? 1.38 : 1) *
        (0.68 + 0.32 * p.energy) *
        (p.role === p.card.role ? 1 : 0.93);
      p.energy = clamp(
        p.energy +
          H *
            (1.5 - p.card.power * 0.006) *
            (sprint && l > 0.3
              ? this.c.weather === 6
                ? -0.006
                : -0.004
              : 0.001),
        0.08,
        1,
      );
      const speed = rate / Math.max(l, human ? 1 : 2);
      const a = H * (6 - this.wet * 2) * (p.slide > 0 ? 0.05 : 1);
      p.u += (x * speed - p.u) * a;
      p.w += (z * speed - p.w) * a;
      p.x = clamp(p.x + p.u * H, -52.4, 52.4);
      p.z = clamp(p.z + p.w * H, -33.95, 33.95);
      const angle =
        l > 0.18 ? Math.atan2(x, z) : Math.atan2(b.x - p.x, b.z - p.z);
      p.face += clamp(
        Math.atan2(Math.sin(angle - p.face), Math.cos(angle - p.face)),
        -H * 10,
        H * 10,
      );
      const d = dist(p, b);
      if (human && k.action) {
        if (!this.buffer[p.t]) this.buffer[p.t] = this.tick + 48;
        if (k.action === "switch") {
          this.active[p.t] =
            this.team(p.t)
              .filter((q) => q !== p)
              .sort((a, b2) => dist(a, b) - dist(b2, b))[0]?.i ?? p.i;
          this.lock = 1.5;
        } else if (k.action === "slide" || k.action === "tackle") {
          const slide = k.action === "slide";
          p.slide = slide ? 0.62 : 0.16;
          p.u = ((b.x - p.x) * 9) / (d || 1);
          p.w = ((b.z - p.z) * 9) / (d || 1);
          const q = this.nearest(1 - p.t, p);
          if (slide && dist(q, p) < 1.3 && dist(q, b) < d && d > 1) {
            this.stats[p.t].fouls++;
            p.yellow++;
            p.out = p.yellow >= 2 && this.team(p.t).length > 7;
            const pen = p.x * this.dir(p.t) < -36 && Math.abs(p.z) < 20;
            this.set(
              pen ? "Пенальти" : "Штрафной",
              q.t,
              pen ? -41.5 * this.dir(p.t) : p.x,
              pen ? 0 : p.z,
            );
            this.say(p.out ? "Красная карточка" : "Жёлтая карточка");
            k.action = "";
            return;
          }
        } else if (d < 1.62 && b.y < 2.3 && p.cool <= 0.11) {
          if (this.off.includes(p.i)) {
            this.stats[p.t].off++;
            this.set("Офсайд", 1 - p.t, p.x, p.z);
            k.action = "";
            return;
          }
          this.strike(p, k.action);
          k.action = "";
          this.buffer[p.t] = 0;
          continue;
        } else if (this.tick < this.buffer[p.t]) continue;
        k.action = "";
        this.buffer[p.t] = 0;
      }
      const keeper = !p.j && p.x * this.dir(p.t) < -36 && Math.abs(p.z) < 20;
      if (
        keeper &&
        d < 3.4 + p.card.save * 0.029 - this.wet * 0.3 &&
        Math.abs(b.u) > 11 &&
        b.u * this.dir(p.t) < 0 &&
        p.cool <= 0 &&
        (!this.humans[p.t] || this.active[p.t] !== p.i)
      ) {
        p.dive = 0.4;
        p.w = clamp((b.z + ((p.x - b.x) * b.w) / b.u - p.z) * 7, -7, 7);
      }
      if (
        p.cool <= 0 &&
        d < (keeper ? 1.38 : p.slide > 0 ? 0.96 + p.card.def * 0.005 : 0.83) &&
        b.y < (keeper ? 2.35 : 1.94)
      ) {
        if (this.off.includes(p.i)) {
          this.stats[p.t].off++;
          this.set("Офсайд", 1 - p.t, p.x, p.z);
          return;
        }
        if (this.pass !== -1) {
          if (this.players[this.pass].t === p.t && p.i !== this.pass)
            this.stats[p.t].ok++;
          this.pass = -1;
        }
        if (keeper && this.shot !== -1 && this.players[this.shot].t !== p.t) {
          this.stats[p.t].saves++;
          this.stats[1 - p.t].target++;
          this.sound("bounce");
        }
        this.shot = -1;
        if (this.side !== p.t) this.off = [];
        this.side = p.t;
        this.target = -1;
        if (this.c.auto && this.humans[p.t]) this.active[p.t] = p.i;
        if (keeper && this.training) {
          this.kickoff(0);
          this.say("Сейв");
          return;
        }
        if (keeper) {
          this.strike(p, "pass");
        } else if (!this.humans[p.t]) {
          const goal = 52 * this.dir(p.t) - p.x;
          const enemy = this.nearest(1 - p.t, p);
          this.strike(
            p,
            Math.hypot(goal, p.z) < 11 + this.c.level * 1.2
              ? "shoot"
              : dist(p, enemy) < 2.8 || Math.random() < 0.085
                ? "pass"
                : "touch",
          );
        } else if (Math.hypot(k.x, k.z) > 0.12 || p.slide > 0)
          this.strike(p, "touch");
        else {
          if (this.last !== p.i || Math.hypot(b.u, b.w) > 2) {
            b.u *= 0.12;
            b.v = 0;
            b.w *= 0.12;
          }
          this.last = p.i;
          p.cool = 0.09;
        }
      }
    }
    for (let i = 0; i < 22; i++)
      for (let j = i + 1; j < 22; j++) {
        const p = this.players[i],
          q = this.players[j];
        if (p.out || q.out) continue;
        const x = p.x - q.x,
          z = p.z - q.z,
          l = x * x + z * z;
        if (l < 0.45 && l > 0) {
          const f = (0.67 / Math.sqrt(l) - 1) * 0.5;
          p.x += x * f;
          p.z += z * f;
          q.x -= x * f;
          q.z -= z * f;
        }
      }
    const n = Math.max(1, Math.ceil((Math.hypot(b.u, b.v, b.w) * H) / 0.08));
    for (let i = 0; i < n; i++) {
      const s = flight(b, this.wet, this.wind, H / n);
      if (s) this.sound(s);
      if (Math.abs(b.x) > 52.5 + R || Math.abs(b.z) > 34 + R) {
        this.boundary();
        return;
      }
    }
    if (
      this.series &&
      (this.tick - this.think > 480 || this.side !== this.players[this.taker].t)
    ) {
      this.phase = "miss";
      this.delay = 1;
      this.say("Сейв / промах");
    }
  }
  boundary() {
    const b = this.b,
      x = Math.sign(b.x),
      z = Math.sign(b.z),
      attack = this.dir(0) === x ? 0 : 1,
      t = this.players[this.last].t;
    if (
      Math.abs(b.x) > 52.5 + R &&
      Math.abs(b.z) < 3.66 - R &&
      b.y <= 2.44 - R
    ) {
      this.phase = "goal";
      this.side = attack;
      this.delay = 3;
      this.say("ГОЛ!", 3);
      this.sound("goal");
      if (this.series) this.pens[attack]++;
      else {
        this.score[attack]++;
        this.stats[attack].target++;
      }
    } else if (this.series) {
      this.phase = "miss";
      this.delay = 1;
      this.say("Мимо");
    } else if (this.training) this.kickoff(0);
    else if (Math.abs(b.z) > 34 + R)
      this.set("Аут", 1 - t, clamp(b.x, -52, 52), 34 * z);
    else if (attack === t) this.set("Удар от ворот", 1 - t, 47 * x, 8 * z);
    else this.set("Угловой", attack, 52 * x, 33.5 * z);
  }
  nextPen() {
    this.series = true;
    this.phase = "play";
    if (
      [0, 1].some(
        (t) =>
          this.pens[t] >
            this.pens[1 - t] + Math.max(0, 5 - this.kicks[1 - t]) &&
          (this.kicks[t] <= 5 || this.kicks[0] === this.kicks[1]),
      )
    ) {
      this.phase = "end";
      return;
    }
    const t = this.kicks[0] === this.kicks[1] ? 0 : 1;
    this.kicks[t]++;
    this.set("Пенальти", t, 41.5 * this.dir(t), 0);
  }
  next() {
    this.half++;
    this.clock = this.added = 0;
    this.phase = "play";
    this.kickoff((this.half + 1) % 2);
  }
  ai() {
    const b = this.b;
    for (const t of [0, 1]) {
      const d = this.dir(t),
        team = this.team(t),
        near = this.nearest(t),
        own = this.side === t;
      if (!this.humans[t] && this.tick % (10 * (5 - this.c.level))) continue;
      if (
        !this.series &&
        this.lock <= 0 &&
        this.c.auto &&
        this.humans[t] &&
        (!own || dist(this.players[this.active[t]], b) > 2.2)
      )
        this.active[t] = own && this.target >= 0 ? this.target : near.i;
      for (const p of team) {
        const lead = clamp(dist(p, b) / 12, 0, 0.6);
        if (!p.j) {
          p.dx = d * (-51 + clamp((53 + b.x * d) * 0.25, 0, 5));
          p.dz = clamp(b.z * 0.32, -3, 3);
          if (dist(p, b) < 7) {
            p.dx = b.x;
            p.dz = b.z;
          }
        } else if (p === near || this.target === p.i) {
          p.dx = b.x + b.u * lead * 0.68;
          p.dz = b.z + b.w * lead * 0.68;
        } else {
          const depth = t
            ? clamp(this.score[0] - this.score[1]) * 4
            : (this.c.depth - 50) * 0.19;
          p.dx =
            d *
            clamp(
              p.base * 0.8 + b.x * d * 0.61 + (own ? 9 : -6) + depth,
              -47,
              47,
            );
          p.dz = clamp(
            p.lane * (t ? 0.82 : 0.52 + this.c.width * 0.006) + b.z * 0.27,
            -31,
            31,
          );
          if (
            !own &&
            dist(p, b) < (t ? 5 + this.c.level : 4 + this.c.press * 0.06)
          ) {
            p.dx = b.x - 2 * d;
            p.dz = b.z;
          }
        }
      }
    }
  }
  strike(p: Player, mode: string, kind = "") {
    const b = this.b,
      t = p.t,
      d = this.dir(t),
      human = this.humans[t],
      k = this.controls[t],
      power = human ? k.power : 0.42 + Math.random() * 0.32,
      swipe = human ? k.swipe : "";
    let x = human ? k.x : d,
      z = human ? k.z : -p.z * 0.045,
      speed = 6,
      lift = 0,
      spin = 0;
    if (Math.hypot(x, z) < 0.1) {
      x = d;
      z = 0;
    }
    this.side = t;
    this.last = p.i;
    this.target = -1;
    this.off = [];
    this.shot = this.pass = -1;
    if (this.series && kind === "Пенальти") this.think = this.tick;
    if (mode === "shoot" && swipe === "left") mode = "skill";
    if (kind === "Пенальти") mode = "shoot";
    if (mode === "shoot") {
      const range = Math.hypot(52.5 * d - p.x, p.z);
      const err =
        (Math.random() - 0.5) *
        (1.16 -
          p.card.shot * 0.009 +
          (human ? 0 : (4 - this.c.level) * 0.44) +
          0.4 * (1 - p.energy)) *
        range *
        0.14;
      if (!human || this.c.assist) {
        x = 52.5 * d - p.x;
        z =
          (human
            ? clamp(k.z * 1.4) * 3.16
            : (Math.random() > 0.5 ? 1 : -1) * (2.25 + Math.random() * 1.35)) -
          p.z +
          err;
      }
      const posture = clamp(
        (Math.sin(p.face) * x + Math.cos(p.face) * z) / Math.max(1, range),
      );
      const run = (p.u * x + p.w * z) / Math.max(1, range);
      const pressure = clamp(
        (2.8 - dist(this.nearest(1 - t, p), p)) / 2.8,
        0,
        1,
      );
      const weakSide = (p.card.foot === "Л" ? 1 : -1) * (b.z - p.z) * d < -0.28;
      const quality =
        0.91 +
        0.001 * p.card.shot -
        0.07 * (1 - p.energy) -
        0.05 * (1 - posture) -
        pressure * 0.04 -
        (weakSide ? (5 - p.card.weak) * 0.022 : 0);
      speed =
        (18 + power * 14 + 0.23 * run) *
        quality *
        (swipe === "right" ? 1.2 : swipe === "down" ? 0.82 : 1);
      lift =
        swipe === "up"
          ? 8.4
          : swipe === "down"
            ? 2.3
            : 1.8 + power * 3.4 + Math.max(0, range - 20) * 0.08;
      if (swipe === "up") {
        speed *= 0.64;
        if (kind === "Пенальти") {
          speed = 10;
          lift = 6.25;
        }
      }
      if (b.y > 1.48) {
        speed *= 0.66;
        lift = 0.85;
      } else if (b.y > 0.65) {
        speed *= 0.94;
        lift = 1.55;
      }
      if (swipe === "down") {
        spin = d * (p.z > 0 ? 40 : -40);
        z += (spin * d * 0.0018 * range * range) / 5;
      }
      this.stats[t].shots++;
      this.stats[t].xg += clamp(6 / (range + 2), 0.02, 0.85);
      this.shot = p.i;
    } else if (mode === "pass" || mode === "through" || kind === "Аут") {
      const through = mode === "through",
        long = swipe === "up" || kind === "Угловой";
      const cost = (q: Player) => {
        const l = dist(q, p) || 1;
        return (
          Math.abs(l - (long ? 31 : 12 + 12 * power)) * 0.52 -
          (19 * ((q.x - p.x) * x + (q.z - p.z) * z)) / l +
          (q.j ? 0 : 9) +
          (long ? Math.abs(q.z) * 0.55 : 0)
        );
      };
      const q = this.team(t)
        .filter((q) => q !== p)
        .sort((a, b) => cost(a) - cost(b))[0];
      if (q && (!human || this.c.assist)) {
        this.target = q.i;
        x = q.x - b.x + (through ? 6 * d : q.u * 0.44);
        z = q.z - b.z + q.w * 0.42;
        if (human && this.c.auto) this.active[t] = q.i;
      }
      const l = q ? Math.hypot(x, z) : 18;
      z += (Math.random() - 0.5) * (100 - p.card.pass) * l * 0.0025;
      speed = clamp(6 + l * 0.48 + power * 5, 9, 30);
      lift = long ? Math.min(11, l * 0.36) : kind === "Аут" ? 5 : 0.55;
      if (kind === "Аут") b.y = 2;
      this.pass = p.i;
      this.stats[t].passes++;
    } else {
      speed = human ? Math.hypot(k.x, k.z) * 5 + (k.run ? 4.3 : 1) : 7.6;
      if (mode === "skill") {
        const turn = swipe === "left" || swipe === "up" ? -1 : 1;
        if (swipe === "down") {
          x = -x;
          z = -z;
        } else [x, z] = [x - z * 0.74 * turn, z + x * 0.74 * turn];
        speed = 8 + p.card.tech * 0.02;
      }
      if (p.slide > 0) speed = 13;
    }
    if (!["Угловой", "Аут", "Удар от ворот"].includes(kind)) {
      const line = this.team(1 - t)
        .map((q) => q.x * d)
        .sort((a, b) => b - a)[1];
      this.off = this.team(t)
        .filter((q) => q !== p && q.x * d > Math.max(0, b.x * d, line))
        .map((q) => q.i);
    }
    const l = Math.hypot(x, z) || 1;
    b.u = (x / l) * speed;
    b.w = (z / l) * speed;
    b.v = lift;
    b.sy = spin;
    const roll =
      mode === "touch"
        ? -speed / R
        : mode === "shoot"
          ? swipe === "up"
            ? 27
            : swipe === "right"
              ? 0
              : swipe === "down"
                ? -17
                : 8
          : lift > 2
            ? 22
            : (-speed * 0.55) / R;
    b.sz = (roll * x) / l;
    b.sx = (-roll * z) / l;
    p.cool = mode === "touch" ? 0.32 - p.card.tech * 0.001 : 0.35;
    p.kick = mode === "touch" ? 0.18 : 0.42;
    if (b.y > 1.2) p.jump = 0.5;
    if (mode !== "touch") this.sound("kick");
  }
}
