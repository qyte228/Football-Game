import { input, type Match } from "./game";
import { clamp } from "./physics";
export const $ = <T extends HTMLElement = HTMLElement>(q: string) =>
  document.querySelector<T>(q)!;
const joystick = $("#stick"),
  knob = $("#stick i"),
  buttons = [
    ...document.querySelectorAll<HTMLButtonElement>("#buttons button"),
  ];
const keys = new Set<string>(),
  codes = ["KeyJ", "KeyK", "KeyL", "ShiftLeft"];
const down = new Map<number, { x: number; z: number; t: number }>();
let touch = -1,
  x = 0,
  z = 0,
  team = 0,
  match: Match,
  enabled = false;
function press(i: number, x = 0, z = 0) {
  if (!enabled || down.has(i)) return;
  buttons[i].classList.add("pressed");
  down.set(i, { x, z, t: performance.now() });
}
function release(i: number, x = 0, z = 0) {
  const start = down.get(i);
  down.delete(i);
  buttons[i].classList.remove("pressed");
  if (!start || !enabled) return;
  const k = match.controls[team],
    a = x - start.x,
    b = z - start.z;
  const swipe =
    Math.hypot(a, b) < 21
      ? ""
      : Math.abs(a) > Math.abs(b)
        ? a > 0
          ? "right"
          : "left"
        : b > 0
          ? "down"
          : "up";
  k.swipe = swipe;
  k.power = clamp((performance.now() - start.t) / 830, 0.14, 1);
  if (i !== 3 || swipe)
    k.action = (
      match.side === team
        ? ["pass", "through", "shoot", "skill"]
        : ["switch", "slide", "tackle", "tackle"]
    )[i];
  if (match.c.vibration) navigator.vibrate?.(12);
}
buttons.forEach((button, i) => {
  button.onpointerdown = (e) => {
    button.setPointerCapture(e.pointerId);
    press(i, e.clientX, e.clientY);
  };
  button.onpointerup = (e) => release(i, e.clientX, e.clientY);
  button.onpointercancel = () => {
    down.delete(i);
    button.classList.remove("pressed");
  };
});
joystick.onpointerdown = (e) => {
  touch = e.pointerId;
  joystick.setPointerCapture(touch);
  move(e);
};
function move(e: PointerEvent) {
  if (e.pointerId !== touch) return;
  const r = joystick.getBoundingClientRect(),
    a = e.clientX - r.x - r.width / 2,
    b = e.clientY - r.y - r.height / 2;
  const l = Math.max(
    (r.width * 0.34 * 100) / match.c.sensitivity,
    Math.hypot(a, b),
  );
  x = a / l;
  z = -b / l;
  knob.style.transform = "translate(" + x * 74 + "%," + -z * 74 + "%)";
}
joystick.onpointermove = move;
joystick.onlostpointercapture = () => {
  x = z = 0;
  touch = -1;
  knob.style.transform = "";
};
window.addEventListener("keydown", (e) => {
  if (enabled && !e.repeat) {
    keys.add(e.code);
    if (codes.includes(e.code)) press(codes.indexOf(e.code));
  }
});
window.addEventListener("keyup", (e) => {
  keys.delete(e.code);
  if (codes.includes(e.code)) release(codes.indexOf(e.code));
});
export function bind(m: Match, t: number, on = true) {
  match = m;
  team = t;
  enabled = on;
  keys.clear();
  down.clear();
  buttons.forEach((b) => b.classList.remove("pressed"));
  touch = -1;
  knob.style.transform = "";
  x = z = 0;
  Object.assign(m.controls[t], input());
  $("#hud").style.setProperty(
    "--size",
    "clamp(44px,min(" +
      m.c.hud * 0.09 +
      "vw," +
      m.c.hud * 0.144 +
      "vh), min(9.7vw,18vh))",
  );
  $("#hud").style.setProperty("--inset", 2 + m.c.offset * 0.075 + "vw");
  $("#hud").style.setProperty("--lift", 4 + m.c.raise * 0.125 + "vh");
  $("#hud").style.setProperty("--opacity", String(m.c.opacity / 100));
}
const padState = [false, false, false, false];
export function read(m: Match, t: number) {
  const k = m.controls[t],
    pad = navigator.getGamepads?.()[0];
  if (pad)
    for (let i = 0; i < 4; i++) {
      const v = !!pad.buttons[[0, 3, 2, 7][i]]?.pressed;
      if (v !== padState[i]) {
        if (v) press(i);
        else release(i);
        padState[i] = v;
      }
    }
  const axis = (i: number) =>
    Math.abs(pad?.axes[i] || 0) > 0.15 ? pad!.axes[i] : 0;
  const key = (a: string, b: string) => Number(keys.has(a) || keys.has(b));
  const h = x + key("KeyD", "ArrowRight") - key("KeyA", "ArrowLeft") + axis(0),
    v = z + key("KeyW", "ArrowUp") - key("KeyS", "ArrowDown") - axis(1);
  const d = m.dir(t);
  k.x = clamp(m.c.cam >= 7 ? v * d * (m.c.cam === 7 ? 1 : -1) : h);
  k.z = clamp(m.c.cam >= 7 ? -h * d * (m.c.cam === 7 ? 1 : -1) : v);
  k.run = down.has(3);
  const a = down.get(2) || down.get(0) || down.get(1);
  $("#power").hidden = !a;
  if (a)
    $("#power div").style.width =
      clamp((performance.now() - a.t) / 8.3, 0, 100) + "%";
  const labels =
    m.side === t
      ? ["Пас", "Вразрез", "Удар", "Спринт"]
      : ["Смена", "Подкат", "Отбор", "Пресс"];
  buttons.forEach((b, i) => {
    if (b.textContent !== labels[i]) b.textContent = labels[i];
  });
}
