#!/bin/bash
# Run from the repository root after npm ci. Requires Python 3, NumPy,
# SciPy, curl and ImageMagick. Runtime never fetches these sources.
set -eu
assets=$(mktemp -d)
base=https://raw.githubusercontent.com/makehumancommunity/makehuman/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data
for file in 3dobjs/base.obj rigs/default.mhskel rigs/default_weights.mhw targets/macrodetails/caucasian-male-young.target targets/macrodetails/universal-male-young-maxmuscle-averageweight.target animations/walks/walk1.bvh
do
    curl -fsSL "$base/$file" -o "$assets/${file##*/}"
done
grass=https://raw.githubusercontent.com/SethJ-2006/GDAD-UnityPractical-2026-CRE340/5070013a274fa78c412f65f5695a616b123864af/Assets/_CRE343%20-%20VFX%20Tutorials/Textures/Stylised%20Textures/Grass001_1K/Grass001_1K-PNG
for map in Color NormalGL Roughness AmbientOcclusion
do
    curl -fsSL "${grass}_${map}.png" -o "$assets/$map.png"
done
checks="$PWD/tools/source.sha256"
(cd "$assets" && sha256sum -c "$checks")
python3 tools/kit.py "$assets"
node tools/lod.mjs "$assets/kit.json"
for map in Color NormalGL Roughness AmbientOcclusion
do
    convert "$assets/$map.png" -quality 86 public/art/"$map.webp"
done
