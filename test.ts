import test from "node:test";
import assert from "node:assert/strict";
import { ball, flight, H, R } from "./src/physics.ts";
import { Match } from "./src/game.ts";
import { defaults } from "./src/teams.ts";
import { snapshot, apply, remote } from "./src/net.ts";
function play() {
  const m = new Match(defaults);
  m.restart = "";
  m.players.forEach((p) => (p.out = true));
  return m;
}
test("post and crossbar reflect fast shots", () => {
  for (const [z, y] of [
    [3.72, 1],
    [0, 2.5],
  ]) {
    const b = { ...ball(52, z), y, u: 40 };
    for (let i = 0; i < 16; i++) flight(b, 0, 0, H / 5);
    assert.ok(b.u < 0);
  }
});
test("Magnus and rolling resistance", () => {
  const b = { ...ball(), y: 1, v: 5, u: 20, sy: 40 };
  for (let i = 0; i < 120; i++) flight(b, 0, 0, H);
  assert.ok(b.z < -1);
  for (let i = 0; i < 1800; i++) flight(b, 0, 0, H);
  assert.equal(b.y, R);
  assert.ok(Math.abs(b.u) < 0.01);
});
test("whole ball crossing and direction change", () => {
  for (const half of [1, 2]) {
    const m = play();
    m.half = half;
    m.b = ball(52.58, 1);
    m.step();
    assert.equal(m.phase, "play");
    m.b.u = 20;
    m.step();
    assert.equal(m.phase, "goal");
    assert.equal(m.score[half - 1], 1);
  }
});
test("throw, goal kick and corner", () => {
  for (const [x, z, last, kind] of [
    [0, 34.2, 1, "Аут"],
    [52.7, 8, 2, "Удар от ворот"],
    [52.7, 8, 13, "Угловой"],
  ] as const) {
    const m = new Match(defaults);
    m.last = last;
    m.b = ball(x, z);
    m.boundary();
    assert.equal(m.restart, kind);
  }
});
test("host snapshot and client input", () => {
  const m = new Match(defaults),
    g = new Match(defaults);
  m.score[1] = 3;
  m.players[8].x = 21;
  apply(g, structuredClone(snapshot(m)));
  assert.equal(g.players[8].x, 21);
  assert.equal(g.score[1], 3);
  remote(m, { x: 12, z: 0, power: 14, action: "shoot" });
  assert.equal(m.controls[1].power, 1);
});
test("full CPU match, finite ball, both halves", () => {
  const m = new Match(defaults);
  m.humans = [false, false];
  for (let i = 0; i < 105000; i++) {
    m.step();
    assert.ok(Number.isFinite(m.b.x + m.b.y + m.b.z));
    if (m.phase === "break") m.next();
  }
  assert.equal(m.half, 2);
  assert.ok(["draw", "end"].includes(m.phase));
  assert.ok(m.stats.every((s) => s.passes > 0));
});
test("offside is evaluated at the pass, then whistled on involvement", () => {
  const m = new Match(defaults);
  m.restart = "";
  const p = m.players[9],
    q = m.players[10];
  m.place(p, 20, 2);
  m.place(q, 47, 2);
  m.b = ball(20, 2);
  m.strike(p, "pass");
  assert.ok(m.off.includes(q.i));
  m.b = ball(q.x, q.z);
  m.step();
  assert.equal(m.restart, "Офсайд");
  assert.equal(m.stats[0].off, 1);
});
test("extra time and early shootout win", () => {
  const m = new Match(defaults);
  m.half = 2;
  m.clock = 2700;
  m.restart = "";
  m.step();
  assert.equal(m.phase, "draw");
  m.next();
  assert.equal(m.half, 3);
  m.next();
  m.clock = 900;
  m.restart = "";
  m.step();
  assert.equal(m.phase, "series");
  m.nextPen();
  assert.equal(m.restart, "Пенальти");
  m.kicks = [3, 3];
  m.pens = [3, 0];
  m.nextPen();
  assert.equal(m.phase, "end");
});
test("restart only on user input, lob and user shot", () => {
  const m = new Match(defaults, true);
  for (let i = 0; i < 240; i++) m.step();
  assert.equal(m.b.x, 30);
  Object.assign(m.controls[0], { action: "shoot", power: 0.8, swipe: "up" });
  m.step();
  assert.ok(m.players[m.taker].windup > 0);
  assert.equal(m.b.v, 0);
  for (let i = 0; i < 19; i++) m.step();
  assert.ok(m.b.v > 7);
  assert.equal(m.stats[0].shots, 1);
});
test("swept collision prevents crossing a post within one long step", () => {
  const b = { ...ball(52, 3.72), y: 1, u: 38 };
  assert.equal(flight(b, 0, 0, 0.027), "post");
  assert.ok(b.u < 0 && b.x < 52.33);
  const centre = { ...ball(0, 0), y: 1, u: 10 };
  assert.equal(flight(centre, 0, 0, H), "");
  assert.ok(centre.u > 0);
});
test("spin at contact affects rebound, rain reduces the bounce", () => {
  const front = { ...ball(), v: -8, u: 10, sz: -85 };
  const back = { ...front, sz: 60 },
    wet = { ...front };
  for (const b of [front, back, wet]) flight(b, b === wet ? 1 : 0, 0, H);
  assert.ok(front.u > back.u);
  assert.ok(front.v > wet.v && wet.v > 0);
});
test("resting ball stays at rest in wind", () => {
  const b = ball();
  for (let i = 0; i < 600; i++) flight(b, 0.1, 7, H);
  assert.ok(Math.hypot(b.x, b.z) < 0.001);
});

import { GoalNet } from "./src/goal.ts";
test("net transfers energy locally, shares seams and damps with fixed posts", () => {
  const net = new GoalNet(),
    b = { ...ball(54.6, 1.3), y: 1.15, u: 28 };
  net.step(b);
  assert.ok(b.u < 0 && b.x + R <= 54.50001);
  let peak = 0;
  for (let n = 0; n < 12; n++) {
    net.step();
    for (let i = 0; i < net.points.length; i += 3) {
      const offset = Math.abs(net.points[i] - net.rest[i]);
      if (net.pins[i / 3]) assert.ok(offset < 0.00001);
      if (net.rest[i + 2] < -2) assert.ok(offset < 0.035);
      peak = Math.max(peak, offset);
    }
  }
  assert.ok(peak > 0.08);
  for (let i = 0; i < 320; i++) net.step();
  assert.ok(net.points.every((x, i) => Math.abs(x - net.rest[i]) < 0.00001));
});
test("ground passes stay down and crosses go up", () => {
  for (const high of [false, true]) {
    const m = new Match(defaults);
    m.controls[0].swipe = high ? "up" : "";
    m.strike(m.players[m.taker], "pass");
    const b = m.b,
      initial = Math.hypot(b.u, b.w);
    for (let i = 0; i < 50; i++) flight(b, 0, 0, H);
    assert.ok(high ? b.y > 0.4 : b.y === R);
    assert.ok(Math.hypot(b.u, b.w) < initial);
  }
});
test("a missed windup cannot kick a distant ball", () => {
  const m = new Match(defaults, true);
  m.restart = "";
  const p = m.players[9];
  m.prepare(p, "shoot");
  m.b = ball(0, 20);
  for (let i = 0; i < 24; i++) m.step();
  assert.equal(m.stats[0].shots, 0);
});
