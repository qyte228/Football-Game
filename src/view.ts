import glslangJS from "@babylonjs/core/assets/glslang/glslang.js?url";
import glslangWASM from "@babylonjs/core/assets/glslang/glslang.wasm?url";
import tintJS from "@babylonjs/core/assets/twgsl/twgsl.js?url";
import tintWASM from "@babylonjs/core/assets/twgsl/twgsl.wasm?url";
import { EngineInstrumentation } from "@babylonjs/core/Instrumentation/engineInstrumentation";
import "@babylonjs/core/Engines/Extensions/engine.query";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { athletes, spectator } from "./players";
import { turf } from "./turf";

import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import { Engine } from "@babylonjs/core/Engines/engine";
import { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import "@babylonjs/core/Engines/WebGPU/Extensions/engine.dynamicTexture";
import "@babylonjs/core/Engines/WebGPU/Extensions/engine.debugging";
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
      doNotHandleContextLost: true,
      preserveDrawingBuffer: false,
      powerPreference: "high-performance",
    });
  if (!(await WebGPUEngine.IsSupportedAsync)) throw Error("WebGPU unavailable");
  const e = new WebGPUEngine(canvas, {
    antialias: aa,
    doNotHandleContextLost: true,
  });
  try {
    await e.initAsync(
      { jsPath: glslangJS, wasmPath: glslangWASM },
      { jsPath: tintJS, wasmPath: tintWASM },
    );
    const fail = (reason: string) => {
      if (!e.isDisposed && canvas.isConnected) canvas.dataset.gpuError = reason;
    };
    void e._device.lost.then((info) =>
      fail(info.message || info.reason || "WebGPU device lost"),
    );
    e._device.addEventListener("uncapturederror", (event) =>
      fail(
        (event as Event & { error?: Error }).error?.message ||
          "GPU pipeline error",
      ),
    );
    return e;
  } catch (error) {
    e.dispose();
    throw error;
  }
}
export function sceneFor(e: Engine | WebGPUEngine, m: Match, me: number) {
  let inFlight = 0,
    probeFrames = 0;
  // Some WebGPU drivers submit work successfully but present a transparent swap chain.
  // Check only during startup. A dark stadium still has an opaque sky and ground.
  function checkPresentation() {
    if (++probeFrames !== 4 && probeFrames !== 8) return;
    const surface = e.getRenderingCanvas();
    if (!surface) return;
    const probe = document.createElement("canvas");
    probe.width = probe.height = 4;
    const ctx = probe.getContext("2d");
    if (!ctx) return;
    try {
      ctx.drawImage(surface, 0, 0, 4, 4);
      if (ctx.getImageData(0, 0, 4, 4).data.some((v) => v > 0)) probeFrames = 9;
      else if (probeFrames === 8)
        surface.dataset.gpuError = "WebGPU presented only transparent frames";
    } catch {
      // Readback is optional and can be disabled by a privacy policy.
      probeFrames = 9;
    }
  }
  const instrumentation = new EngineInstrumentation(e);
  const scene = new Scene(e),
    c = m.c,
    night = c.time === 2,
    evening = c.time === 1,
    snow = c.weather === 4;
  const profile = c.show || location.search.includes("profile");
  if (profile) {
    instrumentation.captureShaderCompilationTime = true;
    if (e.getCaps().timerQuery) instrumentation.captureGPUFrameTime = true;
  }
  scene.onDisposeObservable.addOnce(() => instrumentation.dispose());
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
  camera.minZ = 0.11;
  camera.fov = 0.715;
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
  if (c.quality && !snow) {
    const pitch = new PBRMaterial("ryegrass", scene);
    const tile = (name: string) => {
      const t = new Texture("./art/" + name + ".webp", scene);
      t.uScale = 24;
      t.vScale = 17;
      t.anisotropicFilteringLevel = 4;
      t.gammaSpace = false;
      return t;
    };
    pitch.albedoTexture = field.diffuseTexture;
    pitch.metallic = 0;
    pitch.roughness = 1 - m.wet * 0.53;
    pitch.metallicTexture = tile("Roughness");
    pitch.useRoughnessFromMetallicTextureAlpha = false;
    pitch.useRoughnessFromMetallicTextureGreen = true;
    pitch.bumpTexture = tile("NormalGL");
    pitch.bumpTexture.level = 0.39;
    pitch.ambientTexture = tile("AmbientOcclusion");
    pitch.ambientTextureStrength = 0.38;
    pitch.directIntensity = 1.58;
    pitch.specularIntensity = 0.25 + m.wet * 0.45;
    const albedo = new Image();
    albedo.onload = () => {
      if (scene.isDisposed) return;
      const skin = field.diffuseTexture as DynamicTexture;
      const ctx = skin.getContext() as CanvasRenderingContext2D;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = "soft-light";
      ctx.globalAlpha = 0.55;
      for (let i = 0; i < 16; i++)
        for (let j = 0; j < 12; j++)
          ctx.drawImage(albedo, i * 128, j * 128, 128, 128);
      ctx.restore();
      skin.update();
    };
    albedo.src = "./art/Color.webp";
    pitch.onError = () => {
      ground.material = field;
    };
    ground.material = pitch;
  }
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
  const flags: Mesh[] = [],
    frames: Mesh[] = [];
  const lattice = m.net;
  const wires = [-1, 1].map((s) => {
    const pos = new Float32Array(lattice.rest);
    const lines: V[][] = [];
    for (let i = 0; i < lattice.edges.length; i += 3)
      lines.push([
        V.FromArray(pos, lattice.edges[i]),
        V.FromArray(pos, lattice.edges[i + 1]),
      ]);
    const wire = B.CreateLineSystem("braid", { lines, updatable: true }, scene);
    wire.scaling.x = s;
    wire.color = new C(0.97, 0.985, 1);
    wire.alpha = 0.78;
    const coords = wire.getVerticesData(VertexBuffer.PositionKind)!;
    let active = false;
    return (time: number) => {
      const distance = Math.hypot(
        camera.position.x - s * 53,
        camera.position.z,
      );
      wire.alpha = clamp(4.1 / Math.max(1, distance), 0.075, 0.72);
      if (!active && !(lattice.awake && s === lattice.side)) return;
      active = lattice.awake > 0 && s === lattice.side;
      let k = 0;
      for (let i = 0; i < lattice.edges.length; i += 3)
        for (let j = 0; j < 2; j++) {
          const a = lattice.edges[i + j];
          for (let axis = 0; axis < 3; axis++)
            coords[k++] = lattice.points[a + axis];
        }
      wire.updateVerticesData(VertexBuffer.PositionKind, coords);
    };
  });
  for (const s of [-1, 1]) {
    for (const j of [-1, 1]) {
      frames.push(box(52.5 * s, 1.25, 3.72 * j, 0.12, 2.5, 0.12, white));
      box(52.5 * s, 0.8, 34 * j, 0.04, 1.6, 0.04, white);
      flags.push(box(52.7 * s, 1.45, 34 * j, 0.45, 0.29, 0.024, "#ff602a"));
      box(57 * s, 11, 36 * j, 0.4, 22, 0.4, dark);
      for (let k = 0; k < 3; k++)
        box(57 * s, 22 + k * 0.7, 36 * j, 5, 0.55, 0.4, white).material!.name =
          "light";
    }
    frames.push(box(s * 52.5, 2.5, 0, 0.12, 0.12, 7.56, white));
    for (const j of [-1, 1]) {
      box(54.5 * s, 1.25, 3.72 * j, 0.035, 2.5, 0.035, white);
      box(53.5 * s, 2.5, 3.72 * j, 2, 0.035, 0.035, white);
    }
    for (let i = -3; i <= 3; i++)
      box(i * 16, 0.62, 37 * s, 15.96, 1.15, 0.14, boards);
    for (let i = -2; i <= 2; i++)
      box(s * 56, 0.62, i * 15, 14.95, 1.15, 0.14, boards).rotation.y =
        Math.PI / 2;
    for (let i = 0; i < 15; i++) {
      box(0, i * 0.65, (41 + i) * s, 119, 1.1, 1.3, i % 5 ? dark : "#374560");
      box((60 + i) * s, i * 0.65, 0, 1.3, 1.1, 107, i % 5 ? dark : "#374560");
    }
    for (let k = -8; k <= 8; k++) {
      box(8 * k, 11.6, 50 * s, 0.18, 2.72, 0.27, "#bbc4d6");
      box(8 * k, 12.2, 49 * s, 0.16, 0.24, 12, "#91a1b3");
      box(k * 8, 11.8, 44 * s, 6, 0.33, 0.24, white);
      for (let j = 0; j < 4; j++)
        box(
          k * 8 + j * 2 - 3,
          11.8,
          44 * s,
          0.09,
          1.62,
          0.1,
          "#7c8ea4",
        ).rotation.z = j % 2 ? 0.82 : -0.82;
    }
    for (let j = 0; j < 3; j++) {
      box(0, 3.4 + j * 3.22, 45 * s + j * 5 * s, 119, 0.13, 0.2, "#bdc9d3");
      box((64 + j * 5) * s, 3.4 + j * 3.22, 0, 0.17, 0.13, 100, "#92a1bd");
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
      frames.includes(a) ||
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
    positions.forEach(([x, y, z, w, h, d, angle = 0], i) =>
      Matrix.Compose(
        new V(w, h, d),
        Quaternion.RotationYawPitchRoll(angle, 0, 0),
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
    const person = texture(96, 128, (g) => spectator(g, color));
    person.diffuseTexture!.hasAlpha = true;
    person.transparencyMode = 1;
    person.alphaCutOff = 0.48;
    person.backFaceCulling = false;
    person.emissiveColor = new C(0.085, 0.075, 0.075);
    a.material = person;
    fans.push(a);
    const positions: number[][] = [];
    for (const s of [-1, 1])
      for (let j = 0; j < 15; j += c.quality ? 1 : 2) {
        const y = 0.97 + j * 0.65;
        for (let seat = 0; seat < 152; seat++) {
          if (seat % 18 === 0) continue;
          const id = (seat * 23 + j * 17 + seat * j * 19 + s + 3) % 101;
          if (id % 5 !== fans.length - 1) continue;
          positions.push([
            seat * 0.78 - 59,
            y + id * 0.001,
            s * (41 + j),
            0.77,
            0.91,
            0.5,
            s > 0 ? 0 : Math.PI,
          ]);
          if (seat < 126)
            positions.push([
              s * (60 + j),
              y + id * 0.001,
              seat * 0.78 - 49,
              0.77,
              0.91,
              0.5,
              (s * Math.PI) / 2,
            ]);
        }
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
  const { update: players, number } = athletes(
    scene,
    camera,
    m,
    shadows,
    shadowMat,
  );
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
    number,
    render(dt: number) {
      if (inFlight >= 2) return;
      time += dt;
      const b = m.b,
        p = m.players[m.active[me]],
        d = m.dir(me);
      const x = clamp(b.x, -50, 50),
        z = b.z;
      const tStart = performance.now();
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
      const animationMs = performance.now() - tStart;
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
      for (const draw of wires) draw(time);
      for (const a of frames)
        a.rotation.z =
          Math.sign(a.position.x) === lattice.side
            ? Math.sin(time * 83) * lattice.vibration
            : 0;
      animateTurf(time, dt, x, z);
      if (shadows) sun.position.set(x - 18, 40, z + 16);
      ball.position.set(b.x, b.y, b.z);
      ball.rotation.x += b.sx * dt;
      ball.rotation.z += b.sz * dt;
      ball.rotation.y += b.sy * dt;
      shadow.position.set(b.x, 0.021, b.z);
      tracker.position.set(b.x, 0.025, b.z);
      tracker.isVisible = c.cam !== 7;
      const squash = Math.max(
        b.squash || 0,
        b.y < 0.145 ? Math.min(0.12, Math.abs(b.v) * 0.017) : 0,
      );
      const size = [7, 8, 4].includes(c.cam) ? 1 : 1.22;
      ball.scaling.set(size * (1 + squash), size * (1 - squash), size);
      marker.scaling.setAll(c.cam === 7 ? 0.54 : 1);
      marker.position.set(p.x, 2.38 + 0.06 * Math.sin(time * 5), p.z);
      ring.position.set(p.x, 0.037, p.z);
      const [h, r, behind] = [
        [14, 20.5, 0],
        [10, 16, 0],
        [17, 21, 0],
        [23, 24, 0],
        [6, 13, 0],
        [20, 31, 0],
        [42, 6, 0],
        [4.7, 9.1, 1],
        [6, 13, -1],
      ][c.cam];
      const k = first ? 1 : 1 - Math.exp(-dt * 4.4),
        zoom = 100 / c.zoom;
      const focus = new V(
        x +
          clamp(b.u * 0.23, -3, 3) +
          (behind ? 0 : d * (m.side === me ? 0.82 : -0.82)),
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
        h * zoom * (0.6 + c.height * 0.008),
        target.z +
          (behind ? -2.8 * d * zoom : -r * zoom * (1.36 - 0.0072 * c.angle)),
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
      const prior = e._drawCalls.current;
      e.beginFrame();
      try {
        scene.render();
      } finally {
        e.endFrame();
        if (e instanceof WebGPUEngine) {
          if (probeFrames < 9) checkPresentation();
          // Bound the queue on devices that submit frames faster than they can draw them.
          inFlight++;
          e._device.queue.onSubmittedWorkDone().then(
            () => inFlight--,
            () => inFlight--,
          );
        }
      }
      if (profile)
        Object.assign(((window as any).strikeStats ??= {}), {
          renderMs: performance.now() - tStart,
          animationMs,
          gpuMs: instrumentation.captureGPUFrameTime
            ? instrumentation.gpuFrameTimeCounter?.current / 1e6
            : null,
          shaderMs: instrumentation.shaderCompilationTimeCounter.total,
          draws: e._drawCalls.current - prior,
          meshes: scene.getActiveMeshes().length,
          triangles: scene.getActiveIndices() / 3,
          resolution: e.getRenderWidth() + "×" + e.getRenderHeight(),
        });
    },
  };
}
