import { Engine } from "@babylonjs/core/Engines/engine";
import { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import { Scene } from "@babylonjs/core/scene";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import {
  Vector3 as V,
  Matrix,
  Quaternion,
} from "@babylonjs/core/Maths/math.vector";
import { Color3 as C, Color4 } from "@babylonjs/core/Maths/math.color";
import { MeshBuilder as B } from "@babylonjs/core/Meshes/meshBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import "@babylonjs/core/Meshes/thinInstanceMesh";
import "@babylonjs/core/Meshes/instancedMesh";
import { teams } from "./teams";
import { clamp } from "./physics";
import type { Match } from "./game";

export async function engine(canvas: HTMLCanvasElement) {
  if (await WebGPUEngine.IsSupportedAsync) {
    try {
      const e = new WebGPUEngine(canvas, { antialias: true });
      await e.initAsync();
      return e;
    } catch (e) {
      console.warn(e);
    }
  }
  return new Engine(canvas, true, { stencil: true });
}
export function sceneFor(e: Engine | WebGPUEngine, m: Match, me: number) {
  const scene = new Scene(e),
    c = m.c,
    night = c.time === 2,
    evening = c.time === 1,
    snow = c.weather === 4;
  scene.clearColor = night
    ? new Color4(0.03, 0.07, 0.16, 1)
    : evening
      ? new Color4(0.98, 0.61, 0.45, 1)
      : new Color4(0.51, 0.75, 0.91, 1);
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogDensity = c.weather === 5 ? 0.022 : night ? 0.004 : 0.005;
  scene.fogColor = new C(
    scene.clearColor.r,
    scene.clearColor.g,
    scene.clearColor.b,
  );
  const hemi = new HemisphericLight("sky", new V(0, 1, 0), scene);
  hemi.intensity = night ? 0.65 : 0.81;
  hemi.groundColor = new C(0.44, 0.48, 0.41);
  const sun = new DirectionalLight("sun", new V(0.45, -1, -0.4), scene);
  sun.intensity = night ? 0.58 : 0.65 - 0.24 * m.wet;
  sun.diffuse = evening ? new C(1, 0.76, 0.52) : new C(0.98, 0.98, 1);
  const camera = new FreeCamera("TV", new V(0, 12, -18), scene);
  camera.minZ = 0.08;
  camera.maxZ = 210;
  const materials = new Map<string, StandardMaterial>();
  function mat(color: string) {
    let a = materials.get(color);
    if (!a) {
      a = new StandardMaterial(color, scene);
      a.diffuseColor = C.FromHexString(color);
      a.specularColor = new C(0.055, 0.055, 0.055);
      materials.set(color, a);
    }
    return a;
  }
  function texture(
    w: number,
    h: number,
    paint: (ctx: CanvasRenderingContext2D) => void,
  ) {
    const a = new StandardMaterial("paint", scene),
      t = new DynamicTexture("t", { width: w, height: h }, scene, true);
    paint(t.getContext() as CanvasRenderingContext2D);
    t.update();
    t.anisotropicFilteringLevel = 8;
    a.diffuseTexture = t;
    a.specularColor = C.Black();
    return a;
  }
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    col: string | StandardMaterial,
  ) {
    const a = B.CreateBox("box", { width: w, height: h, depth: d }, scene);
    a.position.set(x, y, z);
    a.material = typeof col === "string" ? mat(col) : col;
    return a;
  }
  const field = texture(2048, 1536, (g) => {
    const img = g.createImageData(2048, 1536);
    for (let y = 0; y < 1536; y++)
      for (let x = 0; x < 2048; x++) {
        const i = 4 * (2048 * y + x),
          s = ~~((x - 64) / 120) % 2 ? 1 : 0,
          r =
            Math.random() * 24 -
            12 +
            s * 13 +
            Math.sin(x * 0.62) * 2 +
            Math.sin(y * 0.8) * 3 +
            Math.cos(x * 0.07 + y * 0.03) * 2;
        img.data[i] = (snow ? 165 : 46) + r;
        img.data[i + 1] = (snow ? 190 : 126) + r;
        img.data[i + 2] = (snow ? 170 : 61) + r;
        img.data[i + 3] = 255;
      }
    g.putImageData(img, 0, 0);
    g.translate(1024, 768);
    g.scale(1920 / 105, 1280 / 68);
    g.strokeStyle = "#f5fff0";
    g.fillStyle = "white";
    g.lineWidth = 0.115;
    function arc(x: number, y: number, r: number, a = 0, b = Math.PI * 2) {
      g.beginPath();
      g.arc(x, y, r, a, b);
      g.stroke();
    }
    g.strokeRect(-52.5, -34, 105, 68);
    g.fillRect(-0.06, -34, 0.12, 68);
    arc(0, 0, 9.15);
    arc(0, 0, 0.12);
    for (let i = 0; i < 2; i++) {
      g.scale(-1, 1);
      g.strokeRect(36, -20.16, 16.5, 40.32);
      g.strokeRect(47, -9.16, 5.5, 18.32);
      arc(41.5, 0, 0.11);
      arc(41.5, 0, 9.15, 2.216, 4.067);
      arc(52.5, 34, 1, Math.PI, 1.5 * Math.PI);
      arc(52.5, -34, 1, Math.PI * 0.5, Math.PI);
    }
  });
  field.specularColor = new C(0.13, 0.16, 0.15).scale(m.wet);
  const ground = B.CreateGround("grass", { width: 112, height: 81.6 }, scene);
  ground.material = field;
  const white = "#f9fafc",
    dark = "#121c30",
    lime = "#c0ff36";
  const boards = texture(1024, 64, (g) => {
    g.fillStyle = "#0d1a30";
    g.fillRect(0, 0, 1024, 64);
    g.fillStyle = "#afff2f";
    g.font = "italic 900 43px sans-serif";
    g.fillText("⚡ STRIKE  11       / / /      PLAY THE GAME", 35, 49);
  });
  boards.emissiveColor = new C(0.12, 0.13, 0.15);
  const net = texture(512, 512, (g) => {
    g.fillStyle = "#ffffffae";
    for (let i = 0; i < 512; i += 16) {
      g.fillRect(i, 0, 1.5, 512);
      g.fillRect(0, i, 512, 1.5);
    }
  });
  net.diffuseTexture!.hasAlpha = true;
  net.useAlphaFromDiffuseTexture = true;
  net.backFaceCulling = false;
  const nets: Mesh[] = [],
    flags: Mesh[] = [];
  for (const s of [-1, 1]) {
    for (const j of [-1, 1]) {
      box(52.5 * s, 1.25, 3.72 * j, 0.12, 2.5, 0.12, white);
      box(52.5 * s, 0.8, 34 * j, 0.04, 1.6, 0.04, white);
      flags.push(box(52.7 * s, 1.45, 34 * j, 0.45, 0.29, 0.024, "#ff602a"));
      box(57 * s, 11, 36 * j, 0.4, 22, 0.4, dark);
      for (let k = 0; k < 3; k++)
        box(57 * s, 22 + k * 0.7, 36 * j, 5, 0.55, 0.4, white).material!.name =
          "light";
    }
    box(s * 52.5, 2.5, 0, 0.12, 0.12, 7.56, white);
    nets.push(box(s * 54.5, 1.24, 0, 0.02, 2.48, 7.44, net));
    box(s * 53.5, 2.49, 0, 2, 0.02, 7.44, net);
    for (const j of [-1, 1]) box(s * 53.5, 1.24, j * 3.72, 2, 2.48, 0.02, net);
    for (let i = -3; i <= 3; i++)
      box(i * 16, 0.62, 37 * s, 15.96, 1.15, 0.14, boards);
    for (let i = -2; i <= 2; i++)
      box(s * 56, 0.62, i * 15, 14.95, 1.15, 0.14, boards).rotation.y =
        Math.PI / 2;
    for (let i = 0; i < 15; i++) {
      box(0, i * 0.65, (41 + i) * s, 119, 1.1, 1.3, i % 5 ? dark : "#374560");
      box((60 + i) * s, i * 0.65, 0, 1.3, 1.1, 107, i % 5 ? dark : "#374560");
    }
    box(0, 12.9, 52 * s, 149, 0.46, 16, dark);
    box(67 * s, 12.9, 0, 14, 0.46, 90, dark);
    box(0, 12.6, 44 * s, 124, 0.22, 0.2, white);
  }
  function batch(mesh: Mesh, positions: number[][]) {
    const matrices = new Float32Array(positions.length * 16);
    positions.forEach(([x, y, z, w, h, d], i) =>
      Matrix.Compose(
        new V(w, h, d),
        Quaternion.Identity(),
        new V(x, y, z),
      ).copyToArray(matrices, i * 16),
    );
    mesh.thinInstanceSetBuffer("matrix", matrices, 16);
  }
  const fans: Mesh[] = [];
  const rain =
    c.weather >= 2 && c.weather <= 4
      ? B.CreateBox("precipitation", { size: 1 }, scene)
      : null;
  if (rain) {
    rain.material = mat("#e0f3ff");
    rain.material.alpha = snow ? 0.89 : 0.42;
    batch(
      rain,
      Array.from({ length: c.weather === 3 ? 1750 : 840 }, () => [
        Math.random() * 32 - 16,
        Math.random() * 22 - 11,
        Math.random() * 24 - 12,
        snow ? 0.056 : 0.018,
        snow ? 0.065 : 0.3,
        0.018,
      ]),
    );
  }
  for (const color of [
    teams[c.home][2],
    teams[c.away][2],
    "#ddd5bd",
    "#29436a",
    "#10162b",
  ]) {
    const a = B.CreatePlane(
      "fans",
      { size: 1, sideOrientation: Mesh.DOUBLESIDE },
      scene,
    );
    a.material = mat(color);
    fans.push(a);
    const positions = [];
    for (let i = 0; i < (c.quality ? 2200 : 500); i++) {
      const j = ~~(Math.random() * 15),
        s = i % 2 ? 1 : -1,
        y = 1.02 + j * 0.65 + Math.random() * 0.24;
      positions.push(
        i % 4 < 2
          ? [Math.random() * 118 - 59, y, s * (41 + j), 0.53, 0.91, 0.48]
          : [s * (60 + j), y, Math.random() * 100 - 50, 0.48, 0.91, 0.53],
      );
    }
    batch(a, positions);
  }
  let grass: Mesh | undefined;
  if (c.quality === 2) {
    grass = B.CreateCylinder(
      "blades",
      { diameterTop: 0, diameterBottom: 1, height: 1, tessellation: 3 },
      scene,
    );
    grass.material = mat("#639649");
    batch(
      grass,
      Array.from({ length: 32000 }, () => [
        Math.random() * 28 - 14,
        0.018,
        Math.random() * 18 - 9,
        0.02,
        0.035 + Math.random() * 0.06,
        0.015,
      ]),
    );
  }
  const shadowMat = texture(64, 64, (g) => {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, "#071725aa");
    grad.addColorStop(1, "#07172500");
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  });
  shadowMat.diffuseTexture!.hasAlpha = true;
  shadowMat.useAlphaFromDiffuseTexture = true;
  const sources = new Map<string, Mesh>();
  function part(
    parent: TransformNode,
    col: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    let src = sources.get(col);
    if (!src) {
      src = B.CreateSphere(
        "body",
        { segments: c.quality === 2 ? 5 : 3 },
        scene,
      );
      src.material = mat(col);
      src.isVisible = false;
      sources.set(col, src);
    }
    const a = src.createInstance("joint");
    a.parent = parent;
    a.position.set(x, y, z);
    a.scaling.set(w, h, d);
    return a;
  }
  function joint(parent: TransformNode, x: number, y: number, z: number) {
    const a = new TransformNode("bone", scene);
    a.position.set(x, y, z);
    a.parent = parent;
    return a;
  }
  const numbers: DynamicTexture[] = [];
  function human(i: number) {
    const p = m.players[i],
      team = teams[p?.t ? c.away : c.home],
      shirt = !p ? "#ffe51c" : !p.j ? (p.t ? "#45ef53" : "#ff8c13") : team[2],
      shorts = p ? team[3] : dark;
    const skin = ["#af6946", "#efb281", "#703b29", "#db9264", "#512f26"][i % 5],
      hair = i % 4 ? "#251c1c" : "#744125";
    const root = new TransformNode("human", scene),
      body = joint(root, 0, 0.91, 0);
    const shade = B.CreateGround("shade", { width: 1.48, height: 0.9 }, scene);
    shade.material = shadowMat;
    shade.parent = root;
    shade.position.set(0.17, 0.016, -0.13);
    part(body, shirt, 0, 0.36, 0, 0.47, 0.69, 0.32);
    part(body, shirt, 0, 0.17, 0, 0.41, 0.45, 0.29);
    part(body, shorts, 0, 0.01, 0, 0.42, 0.26, 0.31);
    part(body, skin, 0, 0.68, 0, 0.17, 0.26, 0.16);
    part(body, skin, 0, 0.84, 0.025, 0.252, 0.322, 0.268);
    part(body, hair, 0, 0.935, -0.006, 0.276, 0.172 + (i % 3) * 0.029, 0.28);
    if (c.quality)
      for (const s of [-1, 1]) {
        part(body, hair, s * 0.054, 0.86, 0.147, 0.027, 0.019, 0.014);
        part(body, skin, 0.13 * s, 0.83, 0, 0.034, 0.07, 0.04);
      }
    if (p) {
      const number = texture(64, 64, (g) => {
        g.fillStyle = p.j ? "white" : "black";
        g.textAlign = "center";
        g.font = "bold 52px sans-serif";
        g.fillText(String(p.card.id + 1), 32, 52);
      });
      numbers[i] = number.diffuseTexture as DynamicTexture;
      number.diffuseTexture!.hasAlpha = true;
      number.useAlphaFromDiffuseTexture = true;
      const a = B.CreatePlane("number", { size: 0.28 }, scene);
      a.material = number;
      a.parent = body;
      a.position.set(0, 0.39, -0.157);
    }
    const limbs = [-1, 1].map((s) => {
      const leg = joint(body, s * 0.115, 0, 0),
        shin = joint(leg, 0, -0.418, 0);
      part(leg, skin, 0, -0.28, 0, 0.174, 0.39, 0.182);
      part(leg, shorts, 0, -0.125, 0, 0.223, 0.39, 0.24);
      part(shin, skin, 0, -0.07, 0, 0.14, 0.25, 0.15);
      part(shin, shirt, 0, -0.231, 0, 0.131, 0.366, 0.14);
      part(shin, i % 2 ? lime : dark, 0, -0.427, 0.064, 0.153, 0.137, 0.318);
      const arm = joint(body, s * 0.229, 0.548, 0),
        fore = joint(arm, 0, -0.28, 0);
      part(arm, shirt, 0, -0.059, 0, 0.18, 0.28, 0.216);
      part(arm, skin, 0, -0.214, 0, 0.116, 0.25, 0.13);
      part(fore, skin, 0, -0.152, 0, 0.109, 0.39, 0.112);
      fore.rotation.x = -0.65;
      return { leg, shin, arm, s };
    });
    let stride = 0;
    return (x: number, z: number, yaw: number, time: number, dt: number) => {
      root.setEnabled(!p?.out);
      root.position.set(x, 0, z);
      root.rotation.y = yaw;
      const speed = p ? Math.hypot(p.u, p.w) : 2;
      const scale = Math.min(1, speed / 6);
      stride += dt * speed * 2.04;
      const slide = p?.slide > 0,
        goal = m.phase === "goal" && p?.t === m.side;
      body.position.y = slide
        ? 0.31
        : 0.921 +
          Math.abs(Math.sin(stride)) * 0.065 * scale +
          (p?.jump > 0 ? 0.44 * Math.sin(p.jump * Math.PI * 2) : 0);
      body.rotation.z =
        p?.dive > 0 ? Math.sign(p.w) * 1.14 : Math.sin(stride) * 0.045 * scale;
      body.rotation.x = slide
        ? -1
        : 0.18 * scale + 0.016 * Math.sin(time * 3 + i);
      for (const { leg, shin, arm, s } of limbs) {
        const step = Math.sin(stride) * scale * s;
        leg.rotation.x = slide
          ? -1.48
          : !p || p.kick <= 0 || s === -1
            ? step * 0.75 - 0.16 * scale
            : Math.sin(p.kick * 13) * 0.97;
        shin.rotation.x =
          0.06 + Math.max(0, -s * Math.cos(stride)) * 1.08 * scale;
        arm.rotation.z = s * (goal || p?.dive > 0 ? 2.18 : 0.18 + 0.09 * scale);
        arm.rotation.x = -step * 0.84 - 0.12;
      }
    };
  }
  const players = Array.from({ length: 26 }, (_, i) => human(i));
  const marker = B.CreateCylinder(
    "pointer",
    { height: 0.4, diameterTop: 0.46, diameterBottom: 0, tessellation: 4 },
    scene,
  );
  marker.material = mat(lime);
  mat(lime).emissiveColor = C.FromHexString(lime);
  const ring = B.CreateTorus(
    "active",
    { diameter: 1.48, thickness: 0.055, tessellation: 36 },
    scene,
  );
  ring.material = marker.material;
  const tracker = B.CreateTorus(
    "ball indicator",
    { diameter: 0.79, thickness: 0.055, tessellation: 28 },
    scene,
  );
  tracker.material = mat("#ffffeb");
  mat("#ffffeb").emissiveColor = C.White();
  const ball = B.CreateSphere("ball", { diameter: 0.224, segments: 12 }, scene);
  ball.material = texture(256, 128, (g) => {
    g.fillStyle = "white";
    g.fillRect(0, 0, 256, 128);
    g.fillStyle = "#101526";
    for (let i = 0; i < 16; i++) {
      g.beginPath();
      g.arc((i % 5) * 51 + (~~(i / 5) % 2) * 24, ~~(i / 5) * 43, 12, 0, 7);
      g.fill();
    }
  });
  const shadow = B.CreateGround(
    "ballShadow",
    { width: 0.46, height: 0.46 },
    scene,
  );
  shadow.material = shadowMat;
  let first = true,
    time = 0;
  const target = new V();
  return {
    scene,
    number(i: number, n: number) {
      const tex = numbers[i],
        g = tex.getContext();
      g.clearRect(0, 0, 64, 64);
      g.fillText(String(n), 32, 52);
      tex.update();
    },
    render(dt: number) {
      time += dt;
      const b = m.b,
        p = m.players[m.active[me]],
        d = m.dir(me);
      const x = clamp(b.x, -50, 50),
        z = b.z;
      players.forEach((fn, i) => {
        const q = m.players[i];
        if (q) fn(q.x, q.z, q.face, time, dt);
        else
          fn(
            i === 22
              ? x * 0.75 - 4
              : i === 25
                ? 0
                : i === 23
                  ? Math.max(0, x)
                  : Math.min(0, x),
            i === 22 ? z * 0.65 - 5 : i === 23 ? 35 : -35,
            0,
            time,
            dt,
          );
      });
      if (rain)
        rain.position.set(
          camera.position.x,
          ((time * -(snow ? 1.4 : 11)) % 6) + camera.position.y,
          camera.position.z + 6,
        );
      flags.forEach((a, i) => (a.rotation.y = Math.sin(time * 4 + i) * 0.36));
      fans.forEach(
        (a, i) =>
          (a.position.y =
            Math.sin(time * 7 + i) * (m.phase === "goal" ? 0.44 : 0.043)),
      );
      nets.forEach(
        (a, i) =>
          (a.position.x =
            (i ? 1 : -1) *
            (54.5 +
              (m.phase === "goal"
                ? (0.27 * Math.sin(time * 24) * m.delay) / 3
                : 0))),
      );
      if (grass) grass.position.set(Math.floor(x), 0, Math.floor(z));
      ball.position.set(b.x, b.y, b.z);
      ball.rotation.x += b.w * dt * 9;
      ball.rotation.z -= b.u * dt * 9;
      ball.rotation.y += b.sy * dt;
      shadow.position.set(b.x, 0.021, b.z);
      tracker.position.set(b.x, 0.025, b.z);
      tracker.isVisible = c.cam !== 7;
      ball.scaling.setAll([7, 8, 4].includes(c.cam) ? 1 : 1.32);
      marker.position.set(p.x, 2.38 + 0.06 * Math.sin(time * 5), p.z);
      ring.position.set(p.x, 0.037, p.z);
      const [h, r, behind] = [
        [13, 18, 0],
        [10, 16, 0],
        [17, 21, 0],
        [23, 24, 0],
        [6, 13, 0],
        [20, 31, 0],
        [42, 6, 0],
        [4, 8, 1],
        [6, 13, -1],
      ][c.cam];
      const k = first ? 1 : 1 - Math.exp(-dt * 5),
        zoom = 100 / c.zoom;
      const focus = new V(
        x + clamp(b.u * 0.18, -3, 3),
        0.65,
        z + clamp(b.w * 0.16, -2, 2),
      );
      if (behind === 1) focus.set(p.x + 3 * d, 1, p.z);
      V.LerpToRef(target, focus, k, target);
      const pos = new V(
        target.x + (behind ? -behind * d * r * zoom : -x * 0.09),
        h * zoom,
        target.z + (behind ? 0 : -r * zoom),
      );
      if (behind === -1) pos.set(d * 58, 6, 0);
      V.LerpToRef(
        camera.position,
        pos,
        first ? 1 : 1 - Math.exp(-dt * 9),
        camera.position,
      );
      camera.setTarget(target);
      first = false;
      scene.render();
    },
  };
}
