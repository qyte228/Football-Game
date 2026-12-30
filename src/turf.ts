import { Vector2 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import type { Scene } from "@babylonjs/core/scene";
import type { Match } from "./game";

// One indexed draw. Wrap at patch edges so moving the camera never drags the lawn.
const vertexSource = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 viewProjection;
uniform vec2 focus;
uniform float clock;
uniform float wind;
uniform sampler2D wear;
varying vec3 tint;
void main(){
 vec2 centre=mod(position.xz-focus+vec2(10.,7.),vec2(20.,14.))-vec2(10.,7.);
 vec2 field=centre+focus;
 float edge=1.-smoothstep(.75,1.,length(centre/vec2(10.,7.)));
 float bent=texture2D(wear,field/vec2(112.,80.)+.5).r;
 float wave=sin(field.x*1.8+clock*2.)+sin(field.y*3.4+clock*3.2);
 float y=position.y*edge*(1.-bent*.89);
 field+=vec2(uv.x*edge,uv.x*.48)+y*vec2(.19*wave+wind*.06+uv.y-.5,.24*wave+bent);
 gl_Position=viewProjection*vec4(field.x,y,field.y,1.);
 float stripe=mod(floor((field.x+52.5)/6.5625),2.);
 tint=mix(vec3(.09,.31,.125),vec3(.35,.62,.24),uv.y*.54+position.y*4.)*(.9+stripe*.11-bent*.26);
}`;
const fragmentSource = `
precision mediump float;
varying vec3 tint;
uniform float brightness;
void main(){gl_FragColor=vec4(tint*brightness,1.);}
`;
export function turf(scene: Scene, m: Match) {
  const c = m.c,
    snow = c.weather === 4;
  const engine = scene.getEngine();
  let shader: ShaderMaterial | undefined,
    wear: DynamicTexture | undefined,
    patch: Mesh | undefined;
  if (
    c.quality &&
    !snow &&
    !engine.isWebGPU &&
    engine.getCaps().maxVertexTextureImageUnits > 0 &&
    engine.getCaps().uintIndices
  ) {
    const data = new VertexData(),
      count = c.quality === 2 ? 36000 : 14500;
    const verts = new Float32Array(count * 9),
      uv = new Float32Array(count * 6),
      indices = new Uint32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const x = Math.random() * 20,
        z = Math.random() * 14,
        y = 0.036 + Math.random() * 0.061,
        k = Math.random();
      verts.set([x, 0, z, x, 0, z, x, y, z], 9 * i);
      uv.set([-0.012, k, 0.012, k, 0, k], 6 * i);
      indices.set([3 * i, 3 * i + 1, 3 * i + 2], 3 * i);
    }
    data.positions = verts;
    data.indices = indices;
    data.uvs = uv;
    patch = new Mesh("turf", scene);
    data.applyToMesh(patch);
    patch.alwaysSelectAsActiveMesh = true;
    wear = new DynamicTexture(
      "wear",
      { width: 448, height: 320 },
      scene,
      false,
    );
    shader = new ShaderMaterial(
      "sway",
      scene,
      { vertexSource, fragmentSource },
      {
        attributes: ["position", "uv"],
        uniforms: ["viewProjection", "focus", "clock", "wind", "brightness"],
        samplers: ["wear"],
      },
    );
    shader.backFaceCulling = false;
    patch.material = shader;
    shader.setTexture("wear", wear);
    shader.setFloat("wind", m.wind);
    shader.setFloat("brightness", c.time === 2 ? 0.73 : c.time === 1 ? 0.9 : 1);
  }
  const soil = new StandardMaterial("clippings", scene);
  soil.diffuseColor = Color3.FromHexString(
    snow ? "#eeffff" : m.wet > 0.5 ? "#725137" : "#85ae3a",
  );
  const clod = MeshBuilder.CreateBox(
    "dirt",
    { width: 0.034, height: 0.022, depth: 0.063 },
    scene,
  );
  clod.material = soil;
  clod.isVisible = false;
  const debris = Array.from({ length: c.quality ? 44 : 10 }, () => ({
    mesh: clod.createInstance("particle"),
    u: 0,
    v: 0,
    w: 0,
  }));
  let index = 0,
    stamp = 0;
  const last = m.players.map(() => 0);
  return (t: number, dt: number, x: number, z: number) => {
    if (shader && patch && wear) {
      patch.setEnabled(![3, 5, 6].includes(c.cam));
      shader.setVector2("focus", new Vector2(x, z));
      shader.setFloat("clock", t);
      if (t >= stamp) {
        stamp = t + 0.066;
        const g = wear.getContext() as CanvasRenderingContext2D;
        g.fillStyle = "rgba(0,0,0,.035)";
        g.fillRect(0, 0, 448, 320);
        g.fillStyle = "white";
        for (const p of m.players)
          if (!p.out && Math.hypot(p.u, p.w) > 0.5) {
            const r = p.slide > 0 ? 2 : 1;
            g.fillRect(224 + p.x * 4 - r, 160 + p.z * 4 - r, r * 2, r * 2);
          }
        if (m.b.y < 0.22) g.fillRect(223 + 4 * m.b.x, 159 + 4 * m.b.z, 2, 2);
        wear.update(false);
      }
    }
    for (const p of m.players) {
      if (
        p.out ||
        Math.abs(p.x - x) > 14 ||
        Math.abs(p.z - z) > 11 ||
        last[p.i] > t
      )
        continue;
      const slide = p.slide > 0;
      if (!slide && p.kick < 0.34 && Math.hypot(p.u, p.w) < 7.6) continue;
      last[p.i] = t + (slide ? 0.07 : 0.23);
      for (let i = 0; i < (slide ? 6 : 3); i++) {
        const q = debris[index++ % debris.length];
        q.mesh.setEnabled(true);
        q.mesh.position.set(p.x, 0.05, p.z);
        q.u = Math.random() * 2 - 1 - p.u * 0.18;
        q.w = Math.random() * 2 - 1 - p.w * 0.18;
        q.v = 1 + Math.random() * 1.6;
      }
    }
    for (const q of debris) {
      const pos = q.mesh.position;
      if (pos.y <= 0) {
        q.mesh.setEnabled(false);
        continue;
      }
      pos.x += q.u * dt;
      pos.z += q.w * dt;
      q.v -= 9.81 * dt;
      pos.y += q.v * dt;
      q.mesh.rotation.x += dt * 17;
    }
  };
}
