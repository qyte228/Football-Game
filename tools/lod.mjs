import { MeshoptSimplifier as simplifier } from "meshoptimizer";
import fs from "node:fs";
const { tri, ids, weights, positions, joints, parents, walk } = JSON.parse(
  fs.readFileSync(process.argv[2]),
);
const flat = new Float32Array(positions.flat());
await simplifier.ready;
const lods = [0.49, 0.125, 0.044].map((factor) => {
  const vs = [],
    faces = [];
  for (let region = 0; region <= 8; region++) {
    const triangles = tri
      .filter((q) => q[3] === region)
      .flatMap((q) => q.slice(0, 3));
    const [indexes] = simplifier.simplify(
      new Uint32Array(triangles),
      flat,
      3,
      Math.max(9, 3 * Math.floor((triangles.length * factor) / 3)),
      0.15,
      ["Sparse", "LockBorder"],
    );
    const remap = new Map();
    for (const i of indexes) {
      if (!remap.has(i)) {
        remap.set(i, vs.length);
        vs.push([
          ...positions[i].map((x) => Math.round(x * 10000)),
          region,
          ...ids[i],
          ...weights[i].map((x) => Math.round(x * 1000)),
        ]);
      }
      faces.push(remap.get(i));
    }
  }
  console.log(vs.length, faces.length / 3);
  return { vs, faces };
});
fs.writeFileSync(
  "src/athlete.json",
  JSON.stringify({ joints, parents, walk, lods }),
);
