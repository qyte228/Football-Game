import { teams } from "./teams";
import type { Match } from "./game";
import { clamp } from "./physics";

// Canvas projection keeps the same simulation running on devices without a GPU context.
export function compatible(canvas: HTMLCanvasElement, m: Match, me: number) {
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw Error("Canvas 2D unavailable");
  const g = ctx,
    c = m.c;
  let cx = m.b.x,
    cz = m.b.z,
    time = 0;
  const skin = ["#a4603a", "#f1b694", "#6b3724", "#d58c59"];
  const crowd = document.createElement("canvas");
  crowd.width = 1024;
  crowd.height = 120;
  const bg = crowd.getContext("2d")!;
  bg.fillStyle = "#0a1c30";
  bg.fillRect(0, 0, 1024, 120);
  for (let i = 0; i < 6000; i++) {
    bg.fillStyle = ["#546077", "#b1aea0", "#159c99", "#bb4252", "#273951"][
      i % 5
    ];
    bg.fillRect(Math.random() * 1024, Math.random() * 100, 3, 4);
  }
  bg.fillStyle = "#b7ff44";
  bg.font = "bold italic 12px sans-serif";
  for (let x = 0; x < 1024; x += 110) bg.fillText("STRIKE 11", x, 115);
  function render(dt: number) {
    time += dt;
    const w = Math.min(1280, innerWidth),
      h = Math.round((innerHeight * w) / innerWidth);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const b = m.b,
      d = m.dir(me),
      behind = c.cam === 7 ? d : c.cam === 8 ? -d : 0;
    const k = 1 - Math.exp(-dt * 6);
    cx += (b.x + clamp(b.u * 0.16, -3, 3) - cx) * k;
    cz += (b.z + clamp(b.w * 0.16, -3, 3) - cz) * k;
    const zoom =
      (h * c.zoom) / ([19, 15, 22, 27, 12, 32, 48, 12, 16][c.cam] * 100);
    const slope = c.cam === 6 ? 0.96 : c.cam >= 7 ? 0.37 : 0.56;
    function project(x: number, z: number, y = 0) {
      const u = behind ? -(z - cz) * behind : x - cx,
        v = behind ? (x - cx) * behind : z - cz;
      const scale =
        zoom /
        Math.max(0.25, 1 + ((v * zoom) / h) * (c.cam === 6 ? 0.08 : 0.56));
      return [
        w / 2 + u * scale,
        h * 0.55 - (v * slope + y * 0.91) * scale,
        scale,
      ] as const;
    }
    type P = ReturnType<typeof project>;
    function path(points: P[], color: string, width = 0) {
      g.beginPath();
      for (const p of points) g.lineTo(p[0], p[1]);
      if (width) {
        g.strokeStyle = color;
        g.lineWidth = width;
        g.stroke();
      } else {
        g.fillStyle = color;
        g.fill();
      }
    }
    function rect(
      x: number,
      z: number,
      l: number,
      a: number,
      col: string,
      width = 0,
    ) {
      path(
        [
          project(x, z),
          project(x + l, z),
          project(x + l, z + a),
          project(x, z + a),
          project(x, z),
        ],
        col,
        width,
      );
    }
    function disc(x: number, y: number, r: number, col: string, ratio = 1) {
      g.fillStyle = col;
      g.beginPath();
      g.ellipse(x, y, r, r * ratio, 0, 0, 7);
      g.fill();
    }
    g.fillStyle = "#142e40";
    g.fillRect(0, 0, w, h);
    g.drawImage(crowd, 0, 0, w, h * 0.32);
    rect(-56, -38, 112, 76, "#296b42");
    const white = "#f1f9ef",
      line = Math.max(1, zoom * 0.08);
    for (let i = 0; i < 16; i++)
      rect(
        -52.5 + (105 * i) / 16,
        -34,
        105 / 16 + 0.01,
        68,
        c.weather === 4 ? "#a4bba6" : i % 2 ? "#418d50" : "#39834c",
      );
    rect(-52.5, -34, 105, 68, white, line);
    path([project(0, -34), project(0, 34)], white, line);
    path(
      Array.from({ length: 65 }, (_, i) =>
        project(
          9.15 * Math.cos((i * Math.PI) / 32),
          9.15 * Math.sin((i * Math.PI) / 32),
        ),
      ),
      white,
      line,
    );
    for (const s of [-1, 1]) {
      rect(s * 36, -20.16, s * 16.5, 40.32, white, line);
      rect(s * 47, -9.16, 5.5 * s, 18.32, white, line);
      const [x, y] = project(s * 41.5, 0);
      disc(x, y, 2, white);
      const post = (z: number, h: number, back = 0) =>
        project((52.5 + back) * s, z, h);
      for (let j = -3.66; j < 3.67; j += 0.3)
        path([post(j, 2.44), post(j, 2.44, 2), post(j, 0, 2)], "#ffffff73", 1);
      for (let j = 0; j < 2.44; j += 0.3)
        path([post(-3.66, j, 2), post(3.66, j, 2)], "#ffffff73", 1);
      path(
        [post(-3.66, 0), post(-3.66, 2.44), post(3.66, 2.44), post(3.66, 0)],
        white,
        3,
      );
    }
    g.lineCap = "round";
    for (const p of m.players
      .filter((p) => !p.out)
      .sort((a, b) => project(a.x, a.z)[1] - project(b.x, b.z)[1])) {
      const [x, y, r] = project(p.x, p.z);
      if (x < -60 || y < 0 || x > w + 60 || y > h + 3 * r) continue;
      const team = teams[p.t ? c.away : c.home],
        shirt = p.j ? team[2] : "#ffb028",
        face = skin[p.i % 4];
      g.save();
      g.translate(x, y);
      g.scale(r, r);
      disc(0.16, 0, 0.53, "#08251f70", 0.33);
      if (p.i === m.active[me]) {
        g.strokeStyle = "#bcff34";
        g.lineWidth = 0.055;
        g.beginPath();
        g.ellipse(0, 0, 0.65, 0.32, 0, 0, 7);
        g.stroke();
        g.fillStyle = "#bcff34";
        g.beginPath();
        g.moveTo(-0.21, -2.34);
        g.lineTo(0.21, -2.34);
        g.lineTo(0, -2);
        g.fill();
      }
      const speed = Math.min(1, Math.hypot(p.u, p.w) / 6),
        stride = Math.sin(time * 13 + p.i) * speed;
      g.translate(0, -0.85 - Math.abs(stride) * 0.07);
      g.rotate(p.slide > 0 ? 0.95 : p.dive > 0 ? -1.2 : stride * 0.06);
      function limb(
        x: number,
        y: number,
        u: number,
        v: number,
        color: string,
        width: number,
      ) {
        g.strokeStyle = color;
        g.lineWidth = width;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(u, v);
        g.stroke();
      }
      for (const s of [-1, 1]) {
        const foot =
          s * (0.13 + stride * 0.34) + (p.kick > 0 && s === 1 ? 0.38 : 0);
        limb(s * 0.1, 0, s * 0.15, 0.48, face, 0.145);
        limb(s * 0.15, 0.48, foot, 0.77, shirt, 0.135);
        limb(foot, 0.77, foot + 0.09, 0.8, "#141823", 0.125);
        limb(s * 0.1, 0, s * 0.14, 0.23, team[3], 0.21);
        limb(s * 0.19, -0.48, s * (0.34 - stride * 0.2), -0.03, face, 0.11);
        limb(s * 0.18, -0.48, s * 0.26, -0.3, shirt, 0.18);
      }
      limb(0, -0.12, 0, -0.47, shirt, 0.43);
      disc(0, -0.78, 0.15, face, 1.1);
      disc(0, -0.87, 0.15, "#271c17", 0.66);
      g.fillStyle = team[3];
      g.font = "bold .23px sans-serif";
      g.textAlign = "center";
      g.fillText(String(p.card.id + 1), 0, -0.2);
      g.restore();
    }
    const [x, y, r] = project(b.x, b.z, b.y);
    disc(x, project(b.x, b.z)[1], r * 0.2, "#001822aa", 0.45);
    disc(x, y, Math.max(4, r * 0.15), white);
    disc(x + r * 0.04, y, r * 0.058, "#15233b");
    if (c.time) {
      g.fillStyle = c.time === 2 ? "#02113838" : "#fe890c1a";
      g.fillRect(0, 0, w, h);
    }
  }
  return { render, scene: { dispose() {} }, number(_i: number, _n: number) {} };
}
