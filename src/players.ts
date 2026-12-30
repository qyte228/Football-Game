import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Matrix, Vector3, Quaternion } from "@babylonjs/core/Maths/math.vector";
import { Skeleton } from "@babylonjs/core/Bones/skeleton";
import { Bone } from "@babylonjs/core/Bones/bone";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import type { Scene } from "@babylonjs/core/scene";
import type { Camera } from "@babylonjs/core/Cameras/camera";
import type { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import { teams } from "./teams";
import { clamp } from "./physics";
import type { Match } from "./game";
import athlete from "./athlete.json";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import type { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";

const cycle = Math.PI * 2;
function walk(track: number, t: number) {
  const data = athlete.walk[track],
    f = ((t / cycle) % 1) * data.length,
    i = Math.floor(f);
  return data[i] + (data[(i + 1) % data.length] - data[i]) * (f - i);
}
function geometry(scene: Scene, level: number) {
  const src = athlete.lods[level],
    data = new VertexData(),
    mesh = new Mesh("base-" + level, scene);
  const pos: number[] = [],
    normals: number[] = [],
    uv: number[] = [],
    weights: number[] = [],
    ids: number[] = [];
  for (const v of src.vs) {
    const x = v[0] * 0.0001,
      y = v[1] * 0.0001,
      z = v[2] * 0.0001,
      region = v[3];
    pos.push(x, y, z);
    if (region >= 6) {
      ids.push(region === 6 ? 16 : 15, 0, 0, 0);
      weights.push(1, 0, 0, 0);
    } else if (region === 1 && y < 1.07 && Math.abs(x) < 0.2) {
      const k = clamp((1.07 - y) * 5, 0, 0.55);
      ids.push(17, ...v.slice(4, 7));
      const sum = v[8] + v[9] + v[10];
      weights.push(k, ...v.slice(8, 11).map((n) => (n * (1 - k)) / sum));
    } else {
      ids.push(...v.slice(4, 8));
      weights.push(...v.slice(8).map((n) => n / 1000));
    }
    if (region === 1)
      uv.push(
        0.5 + clamp(x, -0.24, 0.24) * 1.84,
        0.52 + clamp(y - 0.94, 0, 0.45),
      );
    else uv.push((region + 0.5) / 10, 0.22);
  }
  const indices = src.faces.slice();
  for (let i = 0; i < indices.length; i += 3)
    [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
  VertexData.ComputeNormals(pos, indices, normals);
  data.positions = pos;
  data.normals = normals;
  data.uvs = uv;
  data.indices = indices;
  data.matricesIndices = ids;
  data.matricesWeights = weights;
  data.applyToMesh(mesh);
  mesh.setEnabled(false);
  return mesh;
}
export function athletes(
  scene: Scene,
  camera: Camera,
  m: Match,
  shadows: ShadowGenerator | null,
  shade: StandardMaterial,
) {
  const base = [0, 1, 2].map((i) => geometry(scene, i));
  const rough = new DynamicTexture(
    "kit surface",
    { width: 128, height: 128 },
    scene,
    false,
  );
  const mask = rough.getContext();
  mask.fillStyle = "#dadada";
  mask.fillRect(0, 0, 128, 128);
  [0.59, 0.82, 0.73, 0.78, 0.34, 0.47, 0.87, 0.17, 0.22].forEach((r, i) => {
    mask.fillStyle = "rgb(0," + Math.round(r * 255) + ",0)";
    mask.fillRect(12.8 * i, 64, 13, 64);
  });
  rough.gammaSpace = false;
  rough.update();
  const jerseys: ((n: number) => void)[] = [];
  const pivots = athlete.joints.map((a) => Vector3.FromArray(a));
  const template = MeshBuilder.CreateGround(
    "contact",
    { width: 1.36, height: 0.86 },
    scene,
  );
  template.material = shade;
  template.isVisible = false;
  const update = Array.from({ length: 26 }, (_, i) => {
    const p = m.players[i],
      team = teams[p?.t ? m.c.away : m.c.home],
      shirt = !p ? "#eac720" : p.j ? team[2] : p.t ? "#72f053" : "#ff991c",
      shorts = p ? team[3] : "#0d1421";
    const kit = new DynamicTexture(
      "shirt",
      { width: 256, height: 256 },
      scene,
      true,
    );
    const paint = (number: number) => {
      const g = kit.getContext() as CanvasRenderingContext2D;
      const palette = [
        ["#a26043", "#da976c", "#8c472d", "#e3aa80", "#633520"][i % 5],
        shirt,
        shorts,
        shirt,
        ["#f55025", "#0d1825", "#ffffbd", "#edede9"][i % 4],
        shorts,
        ["#211514", "#382316", "#191719", "#795037"][i % 4],
        "#f4ddcb",
        "#352119",
      ];
      palette.forEach((col, index) => {
        g.fillStyle = col;
        g.fillRect(index * 25.6, 128, 26, 128);
      });
      g.fillStyle = shirt;
      g.fillRect(0, 0, 256, 128);
      for (let j = 0; j < 256; j += 3) {
        g.fillStyle = "rgba(255,255,255,.06)";
        g.fillRect(j, 0, 1, 128);
      }
      for (let j = 0; j < 2; j++) {
        g.fillStyle = shorts;
        g.fillRect(8, 9 + j * 5, 240, 3);
      }
      if (number) {
        g.fillStyle = ["#f3f6ff", "#fbb91d", "#72f053", "#ff991c"].includes(
          shirt,
        )
          ? "#11223c"
          : "white";
        g.textAlign = "center";
        g.font = "bold 64px sans-serif";
        g.fillText(String(number), 128, 89);
      }
      kit.update();
    };
    jerseys.push(paint);
    paint(p ? p.card.id + 1 : 0);
    const material = new PBRMaterial("kit", scene);
    material.albedoTexture = kit;
    material.metallic = 0;
    material.roughness = 1;
    material.metallicTexture = rough;
    material.useRoughnessFromMetallicTextureAlpha = false;
    material.useRoughnessFromMetallicTextureGreen = true;
    material.backFaceCulling = false;
    material.directIntensity = 1.9;
    material.emissiveColor = new Color3(0.014, 0.014, 0.014);
    const rig = new Skeleton("athlete" + i, "rig" + i, scene);
    const bones: Bone[] = [];
    pivots.forEach((point, k) => {
      const parent = athlete.parents[k],
        v = parent === -1 ? point : point.subtract(pivots[parent]);
      bones.push(
        new Bone(
          "joint-" + k,
          rig,
          bones[parent] ?? null,
          Matrix.Translation(v.x, v.y, v.z),
        ),
      );
    });
    for (const [y, z, parent] of [
      [1.545, 0.125, 2],
      [1.56, 0.04, 2],
      [1.03, 0, 1],
    ]) {
      const origin = pivots[parent];
      bones.push(
        new Bone(
          "secondary" + bones.length,
          rig,
          bones[parent],
          Matrix.Translation(0, y - origin.y, z - origin.z),
        ),
      );
    }
    const eyes = new Vector3(1, 1, 1);
    const mesh = base[2].clone("player" + i, null, true);
    mesh.setEnabled(true);
    mesh.skeleton = rig;
    mesh.material = material;
    mesh.scaling.set(1.03 + 0.035 * (i % 4), 1.056 + 0.014 * (i % 6), 1.06);
    mesh.isPickable = false;
    mesh.alwaysSelectAsActiveMesh = false;
    mesh.doNotSyncBoundingInfo = false;
    const shadow = template.createInstance("contact" + i);
    shadows?.addShadowCaster(mesh);
    const rot = Quaternion.Identity();
    function pose(n: number, x = 0, y = 0, z = 0) {
      Quaternion.RotationYawPitchRollToRef(y, x, z, rot);
      bones[n].setRotationQuaternion(rot);
    }
    let stride = i * 0.7,
      level = 2,
      run = 0,
      prev = 0,
      lastYaw = 0,
      lean = 0;
    return (x: number, z: number, yaw: number, time: number, dt: number) => {
      const out = !!p?.out;
      mesh.setEnabled(!out);
      shadow.setEnabled(!out);
      if (out) return;
      mesh.position.set(x, mesh.position.y, z);
      shadow.position.set(x + 0.13, 0.014, z - 0.09);
      mesh.rotation.y = yaw;
      const dist = Vector3.Distance(camera.position, mesh.position);
      const lod =
        dist < (m.c.quality ? 11 : 6)
          ? 0
          : dist < (m.c.quality ? 24 : 15)
            ? 1
            : 2;
      if (level !== lod) {
        mesh.releaseSubMeshes();
        base[lod].geometry!.applyToMesh(mesh);
        mesh._createGlobalSubMesh(true);
        level = lod;
      }
      const speed = p ? Math.hypot(p.u, p.w) : i === 22 ? 2 : 0;
      stride += dt * speed * (3.68 - 1.93 * Math.min(1, speed / 6));
      if (
        time - prev < (lod === 2 ? 1 / 20 : lod === 1 ? 1 / 40 : 0) &&
        !(p?.kick > 0 || p?.windup > 0) &&
        prev
      )
        return;
      const elapsed = time - prev;
      prev = time;
      const blend = 1 - Math.exp(-elapsed * 13);
      run += (clamp(speed / 6, 0, 1) - run) * blend;
      lean +=
        (clamp(
          Math.atan2(Math.sin(yaw - lastYaw), Math.cos(yaw - lastYaw)) /
            Math.max(elapsed, 0.001),
          -5,
          5,
        ) *
          run *
          0.043 -
          lean) *
        blend;
      lastYaw = yaw;
      if (level === 0) {
        eyes.y = (time + i * 0.287) % 3.81 < 0.109 ? 0.09 : 1;
        bones[15].setScale(eyes);
        pose(
          16,
          0.023 * Math.sin(stride * 2) * run,
          0.002 * m.wind,
          0.012 * Math.sin(time * 6 + i),
        );
        pose(
          17,
          0.05 * Math.sin(stride * 2) * run,
          0.02 * Math.sin(time * 4) * run,
        );
      }
      const action = p?.kick || 0,
        slide = clamp((p?.slide || 0) * 6, 0, 1),
        dive = clamp((p?.dive || 0) * 6, 0, 1);
      const goal = m.phase === "goal" && m.side === p?.t;
      const jump = p?.jump > 0 ? 0.42 * Math.sin(p.jump * cycle) : 0;
      mesh.position.y =
        0.008 +
        jump +
        Math.abs(Math.sin(stride)) * 0.04 * run -
        slide * 0.53 -
        dive * 0.37;
      pose(
        0,
        -0.73 * slide,
        Math.cos(stride) * 0.075 * run,
        lean + dive * Math.sign(p?.w || 1) * 1.21,
      );
      pose(
        1,
        0.16 * run + 0.012 * Math.sin(i + time * 3),
        -0.145 * run * Math.cos(stride),
        0,
      );
      const gaze = Math.atan2(m.b.x - x, m.b.z - z) - yaw;
      pose(
        2,
        0.04 - 0.1 * run,
        clamp(Math.atan2(Math.sin(gaze), Math.cos(gaze)), -0.58, 0.58),
      );
      for (let side = 0; side < 2; side++) {
        const sign = side ? -1 : 1,
          k = side ? 9 : 3,
          t = stride + side * Math.PI;
        const sprint = clamp((speed - 2) / 4, 0, 1);
        const reach = 0.44 * Math.sin(t) * run;
        const height = 0.802 - 0.215 * run * Math.max(0, -Math.cos(t)) ** 2;
        const flex = Math.acos(
          clamp(
            (height ** 2 + reach ** 2 - 0.422 ** 2 - 0.38 ** 2) /
              (2 * 0.422 * 0.38),
          ),
        );
        const kick = p?.foot === side ? clamp(action / 0.32, 0, 1) : 0;
        const lift =
          p?.foot === side && p?.windup > 0
            ? -0.6 * Math.sin(clamp(p.windup / 0.145, 0, 1) * Math.PI)
            : Math.min(0.95, kick * 1.15);
        const hip =
          (Math.atan2(reach, height) - 0.49 * flex) * sprint +
          walk(0, t) * run * (1 - sprint);
        const knee = Math.max(
          0.035,
          flex * sprint + walk(1, t) * run * (1 - sprint),
        );
        pose(
          k,
          hip - 1.23 * lift - slide * (1.08 + side * 0.24),
          0,
          -sign * 0.084,
        );
        pose(k + 1, knee * (1 - lift) + 0.22 * lift, 0, -sign * 0.052);
        pose(k + 2, -0.66 * (hip + knee) + 0.37 * lift, sign * 0.06);
        const arm = clamp((walk(3, t) - 0.49) * 0.65, -0.7, 0.7);
        pose(
          k + 3,
          run * ((1 - sprint) * arm - 0.83 * sprint * Math.sin(t)) + 0.19,
          sign * 0.12,
          sign * (-0.52 + 2.36 * (goal ? 1 : dive) + 0.1 * run),
        );
        pose(k + 4, -0.08 - 0.54 * run, sign * 0.21, -sign * 0.16);
        pose(k + 5, 0.13);
      }
    };
  });
  return { update, number: (i: number, n: number) => jerseys[i](n) };
}

// Rasterize a seated spectator from the imported mesh once per kit, not per frame.
export function spectator(g: CanvasRenderingContext2D, shirt: string) {
  const { vs, faces } = athlete.lods[1];
  const pieces: number[][] = [];
  for (let i = 0; i < faces.length; i += 3) {
    const ids = faces.slice(i, i + 3);
    if (vs[ids[0]][1] < 7800) continue;
    pieces.push(ids);
  }
  const depth = (f: number[]) => vs[f[0]][2] + vs[f[1]][2] + vs[f[2]][2];
  const palette = [
    "#b77754",
    shirt,
    "#253148",
    shirt,
    "#080b14",
    "#f0f0ef",
    "#241812",
    "#ddccba",
    "#222",
  ];
  for (const ids of pieces.sort((a, b) => depth(a) - depth(b))) {
    g.beginPath();
    for (const id of ids) {
      const [x, y] = vs[id];
      g.lineTo(48 - x * 0.009, 133 - (y - 7600) * 0.014);
    }
    g.fillStyle = g.strokeStyle = palette[vs[ids[0]][3]];
    g.fill();
    g.stroke();
  }
}
