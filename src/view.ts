import { turf } from "./turf";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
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

export async function engine(
  canvas: HTMLCanvasElement,
  gpu: boolean,
  aa: boolean,
) {
  if (!gpu)
    return new Engine(canvas, aa, {
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: "high-performance",
    });
  if (!(await WebGPUEngine.IsSupportedAsync)) throw Error("WebGPU unavailable");
  const e = new WebGPUEngine(canvas, { antialias: aa });
  try {
    await e.initAsync();
    return e;
  } catch (error) {
    e.dispose();
    throw error;
  }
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
  const fieldScale = c.quality === 0 ? 0.5 : 1;
  const field = texture(2048 * fieldScale, 1536 * fieldScale, (g) => {
    const width = 2048 * fieldScale,
      height = 1536 * fieldScale;
    const grain = Float32Array.from(
      { length: width },
      (_, i) =>
        Math.sin(i * 0.62) * 2 + Math.cos(i * 0.047) * 2.1 + Math.random() * 3,
    );
    const rows = Float32Array.from(
      { length: height },
      (_, i) => Math.sin(i * 0.87) * 2.1 + Math.cos(i * 0.057) * 1.5,
    );
    const img = g.createImageData(width, height);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const i = 4 * (width * y + x),
          s = ~~((x / fieldScale - 64) / 120) % 2 ? 1 : 0,
          r =
            Math.random() * 27 -
            15 +
            s * 12 +
            grain[x] +
            rows[y] +
            (Math.floor(y / 96) % 2) * 3;
        img.data[i] = (snow ? 165 : 46) + r;
        img.data[i + 1] = (snow ? 190 : 126) + r;
        img.data[i + 2] = (snow ? 170 : 61) + r;
        img.data[i + 3] = 255;
      }
    g.putImageData(img, 0, 0);
    g.scale(fieldScale, fieldScale);
    // Worn goalmouths and centre spot.
    for (const x of [80, 1024, 1968]) {
      g.save();
      g.translate(x, 768);
      g.scale(x === 1024 ? 1 : 0.76, 1.45);
      const grad = g.createRadialGradient(0, 0, 0, 0, 0, 95);
      grad.addColorStop(0, "#a88c4e6b");
      grad.addColorStop(1, "#a9945200");
      g.fillStyle = grad;
      g.fillRect(-100, -100, 200, 200);
      g.restore();
    }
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
  const shadows = c.quality === 2 ? new ShadowGenerator(1024, sun) : null;
  if (shadows) {
    ground.receiveShadows = true;
    sun.shadowMinZ = 1;
    sun.shadowMaxZ = 100;
    sun.shadowFrustumSize = 46;
    shadows.usePercentageCloserFiltering = true;
    shadows.filteringQuality = ShadowGenerator.QUALITY_LOW;
    shadows.bias = 0.0004;
    shadows.normalBias = 0.021;
    shadows.setDarkness(0.32);
  }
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
  // Batch each material within a stand. Moving goal nets and flags stay independent.
  const stands = new Map<string, Mesh[]>();
  for (const a of scene.meshes) {
    if (
      !(a instanceof Mesh) ||
      a.name !== "box" ||
      flags.includes(a) ||
      nets.includes(a) ||
      !a.material
    )
      continue;
    const group =
      a.position.z > 36
        ? "north"
        : a.position.z < -36
          ? "south"
          : a.position.x > 0
            ? "east"
            : "west";
    const key = group + a.material.uniqueId;
    if (!stands.has(key)) stands.set(key, []);
    stands.get(key)!.push(a);
  }
  for (const parts of stands.values()) {
    const fixed = parts.length > 1 ? Mesh.MergeMeshes(parts, true) : parts[0];
    fixed?.freezeWorldMatrix();
  }
  ground.freezeWorldMatrix();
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
  const animateTurf = turf(scene, m);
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
      shadows?.addShadowCaster(src);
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
  // Cross sections traced from hem through ribs, shoulders and neckline.
  const jerseys = new Map<string, Mesh>();
  function jersey(body: TransformNode, color: string) {
    let source = jerseys.get(color);
    if (!source) {
      source = new Mesh("jersey", scene);
      const data = new VertexData(),
        positions: number[] = [],
        indices: number[] = [],
        normals: number[] = [];
      const rings = [
        [0.015, 0.202, 0.139],
        [0.086, 0.214, 0.155],
        [0.17, 0.191, 0.134],
        [0.32, 0.214, 0.151],
        [0.46, 0.245, 0.161],
        [0.55, 0.254, 0.139],
        [0.61, 0.178, 0.108],
        [0.64, 0.09, 0.085],
      ];
      rings.forEach(([y, rx, rz], r) => {
        for (let i = 0; i < 16; i++) {
          const a = (i * Math.PI) / 8;
          positions.push(Math.cos(a) * rx, y, Math.sin(a) * rz);
          if (r) {
            const k = (r - 1) * 16 + i,
              j = (r - 1) * 16 + ((i + 1) % 16);
            indices.push(k, j, k + 16, j, j + 16, k + 16);
          }
        }
      });
      VertexData.ComputeNormals(positions, indices, normals);
      data.positions = positions;
      data.indices = indices;
      data.normals = normals;
      data.applyToMesh(source);
      source.material = mat(color);
      source.isVisible = false;
      shadows?.addShadowCaster(source);
      jerseys.set(color, source);
    }
    const a = source.createInstance("kit");
    a.parent = body;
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
    const stature = 0.968 + ((i * 7) % 10) * 0.008;
    root.scaling.set(0.94 + ((i * 11) % 9) * 0.015, stature, 1);
    jersey(body, shirt);
    part(body, shorts, 0, 0.02, 0, 0.435, 0.24, 0.32);
    part(body, skin, 0, 0.664, 0, 0.158, 0.218, 0.15);
    part(body, shorts, 0, 0.631, 0, 0.235, 0.046, 0.21);
    const head = joint(body, 0, 0.815, 0.026);
    part(head, skin, 0, 0, 0, 0.238, 0.295, 0.255);
    part(head, skin, 0, -0.064, 0.034, 0.19, 0.162, 0.196);
    part(head, hair, 0, 0.084, -0.012, 0.251, 0.143 + (i % 3) * 0.024, 0.267);
    part(head, hair, 0, 0.009, -0.074, 0.228, 0.2, 0.145);
    const detail = joint(head, 0, 0, 0);
    const eyes = joint(detail, 0, 0.008, 0);
    if (c.quality) {
      part(detail, skin, 0, -0.014, 0.127, 0.036, 0.053, 0.045);
      part(detail, "#633132", 0, -0.067, 0.122, 0.067, 0.01, 0.009);
      for (const s of [-1, 1]) {
        part(eyes, "#231913", s * 0.047, 0, 0.117, 0.026, 0.015, 0.012);
        part(detail, hair, s * 0.046, 0.034, 0.116, 0.057, 0.012, 0.012);
        part(detail, skin, s * 0.119, -0.012, -0.007, 0.031, 0.06, 0.04);
        if (i % 3 === 0)
          part(detail, hair, 0.052 * s, 0.158, -0.01, 0.126, 0.079, 0.19);
        part(body, shorts, s * 0.131, 0.575, 0, 0.224, 0.035, 0.17);
      }
      part(body, shorts, 0.1, 0.471, 0.147, 0.061, 0.077, 0.014);
      part(body, white, -0.107, 0.462, 0.146, 0.064, 0.025, 0.014);
    }
    if (p) {
      const number = texture(64, 64, (g) => {
        g.fillStyle = p.j && shirt !== "#f3f6ff" ? "white" : "#0d2136";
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
      a.position.set(0, 0.39, -0.164);
    }
    const limbs = [-1, 1].map((s) => {
      const leg = joint(body, s * 0.115, 0, 0),
        shin = joint(leg, 0, -0.418, 0);
      part(leg, skin, 0, -0.28, 0, 0.174, 0.39, 0.182);
      part(leg, shorts, 0, -0.125, 0, 0.223, 0.39, 0.24);
      part(shin, skin, 0, -0.07, 0, 0.14, 0.25, 0.15);
      part(shin, shirt, 0, -0.231, 0, 0.131, 0.366, 0.14);
      part(shin, i % 2 ? lime : dark, 0, -0.427, 0.064, 0.153, 0.137, 0.318);
      const footColor = i % 2 ? lime : dark;
      part(shin, shorts, 0, -0.132, 0, 0.135, 0.041, 0.143);
      part(shin, footColor, 0, -0.414, 0.106, 0.153, 0.115, 0.247);
      if (c.quality) {
        part(shin, white, 0, -0.478, 0.068, 0.153, 0.034, 0.289);
        part(shin, white, 0, -0.384, 0.117, 0.098, 0.025, 0.08);
      }
      const arm = joint(body, s * 0.229, 0.548, 0),
        fore = joint(arm, 0, -0.28, 0);
      part(arm, shirt, 0, -0.059, 0, 0.18, 0.28, 0.216);
      part(arm, skin, 0, -0.214, 0, 0.116, 0.25, 0.13);
      part(fore, skin, 0, -0.152, 0, 0.109, 0.39, 0.112);
      part(arm, shorts, 0, -0.157, 0, 0.153, 0.036, 0.166);
      part(fore, skin, 0, -0.348, 0.012, 0.097, 0.151, 0.103);
      fore.rotation.x = -0.65;
      return { leg, shin, arm, fore, s };
    });
    let stride = i * 0.53,
      run = 0,
      lastYaw = 0,
      lean = 0;
    return (x: number, z: number, yaw: number, time: number, dt: number) => {
      if (p?.out) {
        root.setEnabled(false);
        return;
      }
      const distance = V.DistanceSquared(camera.position, root.position);
      detail.setEnabled(distance < 160);
      if (distance > 2800 && i % 2 !== Math.floor(time * 30) % 2 && dt < 0.05)
        return;
      root.position.set(x, 0, z);
      root.rotation.y = yaw;
      const speed = p ? Math.hypot(p.u, p.w) : 2;
      run += (Math.min(1, speed / 6) - run) * (1 - Math.exp(-dt * 12));
      const scale = run;
      stride += dt * speed * (3.75 - 2.04 * scale);
      const turn = Math.atan2(Math.sin(yaw - lastYaw), Math.cos(yaw - lastYaw));
      lastYaw = yaw;
      lean +=
        (clamp(turn / Math.max(0.01, dt), -4, 4) * scale * 0.052 - lean) *
        (1 - Math.exp(-dt * 8));
      const toBall = Math.atan2(m.b.x - x, m.b.z - z) - yaw;
      const gaze = clamp(
        Math.atan2(Math.sin(toBall), Math.cos(toBall)),
        -0.64,
        0.64,
      );
      head.rotation.y += (gaze - head.rotation.y) * (1 - Math.exp(-dt * 5));
      eyes.scaling.y = (time + i * 0.67) % 3.7 < 0.105 ? 0.08 : 1;
      head.rotation.x = 0.06 - 0.13 * scale - Math.min(0.38, m.b.y * 0.044);
      body.rotation.y = Math.sin(stride) * 0.086 * scale;
      const slide = p?.slide > 0,
        goal = m.phase === "goal" && p?.t === m.side;
      body.position.y = slide
        ? 0.31
        : 0.915 +
          Math.abs(Math.sin(stride)) * 0.052 * scale +
          (p?.jump > 0 ? 0.44 * Math.sin(p.jump * Math.PI * 2) : 0);
      body.rotation.z =
        p?.dive > 0
          ? Math.sign(p.w) * 1.14
          : Math.sin(stride) * 0.038 * scale + lean;
      body.rotation.x = slide
        ? -1
        : 0.18 * scale + 0.016 * Math.sin(time * 3 + i);
      for (const { leg, shin, arm, fore, s } of limbs) {
        const phase = stride + (s < 0 ? Math.PI : 0);
        const step = Math.sin(phase) * scale;
        const swing = Math.max(0, -Math.cos(phase));
        const kick = p?.kick > 0 && s === (p.card.foot === "Л" ? -1 : 1);
        // Keep the supporting ankle on the grass using a two-link knee solve.
        const reach = 0.45 * step;
        const height = clamp(
          body.position.y - 0.076 - 0.24 * scale * swing * swing,
          0.5,
          0.845,
        );
        const knee = Math.acos(
          clamp(
            (reach * reach + height * height - 0.418 ** 2 - 0.427 ** 2) /
              (2 * 0.418 * 0.427),
          ),
        );
        leg.rotation.x = slide
          ? -1.5
          : kick
            ? -Math.sin((Math.PI * p.kick) / 0.42) * 1.31
            : Math.atan2(reach, height) - knee * 0.5 - body.rotation.x;
        shin.rotation.x = slide ? 0.1 : kick ? 0.48 : knee;
        arm.rotation.z =
          s *
          (goal || p?.dive > 0 ? 2.18 : 0.16 + 0.113 * scale + Math.abs(lean));
        arm.rotation.x = -step * 0.92 + 0.12 * scale;
        fore.rotation.x = -0.22 - scale * 0.98;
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
      animateTurf(time, dt, x, z);
      if (shadows) sun.position.set(x - 18, 40, z + 16);
      ball.position.set(b.x, b.y, b.z);
      ball.rotation.x += b.sx * dt;
      ball.rotation.z += b.sz * dt;
      ball.rotation.y += b.sy * dt;
      shadow.position.set(b.x, 0.021, b.z);
      tracker.position.set(b.x, 0.025, b.z);
      tracker.isVisible = c.cam !== 7;
      const squash = b.y < 0.145 ? Math.min(0.12, Math.abs(b.v) * 0.017) : 0;
      const size = [7, 8, 4].includes(c.cam) ? 1 : 1.22;
      ball.scaling.set(size * (1 + squash), size * (1 - squash), size);
      marker.scaling.setAll(c.cam === 7 ? 0.54 : 1);
      marker.position.set(p.x, 2.38 + 0.06 * Math.sin(time * 5), p.z);
      ring.position.set(p.x, 0.037, p.z);
      const [h, r, behind] = [
        [11, 16, 0],
        [10, 16, 0],
        [17, 21, 0],
        [23, 24, 0],
        [6, 13, 0],
        [20, 31, 0],
        [42, 6, 0],
        [4.7, 9.1, 1],
        [6, 13, -1],
      ][c.cam];
      const k = first ? 1 : 1 - Math.exp(-dt * 5),
        zoom = 100 / c.zoom;
      const focus = new V(
        x + clamp(b.u * 0.18, -3, 3),
        0.65,
        z + clamp(b.w * 0.16, -2, 2),
      );
      if (behind === 1) {
        const distance = Math.hypot(b.x - p.x, b.z - p.z);
        const follow = clamp((distance - 3) / 16, 0, 1);
        focus.set(
          p.x + 2 * d + (b.x - p.x) * follow,
          0.88,
          p.z + (b.z - p.z) * follow,
        );
      }
      V.LerpToRef(target, focus, k, target);
      const pos = new V(
        target.x + (behind ? -behind * d * r * zoom : -x * 0.09),
        h * zoom,
        target.z + (behind ? -2.8 * d * zoom : -r * zoom),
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
