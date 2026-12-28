# RobotGym · Physical AI Training Center

科學園區 **1,500 m²** Physical AI 數據採集與訓練中心的 Three.js 互動式 3D 比例模型。

**線上瀏覽：** https://ddronion.github.io/pAI/

## Features

- 50 × 30 公尺、九個功能分區，使用原始 Blender Mesh、材質、變換和文字 Mesh。
- 12 組雙臂機器人採集工站、8 組人類示範工站，以及概念性人形／移動機器人。
- 全場、正交俯視、採集工站、接待區四組視角；拖曳旋轉、平移及縮放。
- 以分區列表或模型標籤選擇區域、單區隔離、尺寸線開關及全螢幕。
- 使用 Three.js r169、InstancedMesh 及 gzip 壓縮場景，以減少瀏覽器載入／繪製成本。Three.js 和 OrbitControls 已本地化，執行時不依賴外部 CDN。

## Run locally

```sh
python -m http.server 8000
```

Open http://localhost:8000/ in a modern WebGL 2 browser. GitHub Pages serves the repository root directly; no npm build or server-side API is needed.

## Blender → Three.js

```sh
blender -b RobotGym_1500m2.blend --python tools/export_blender.py -- data/scene.json
python -c "import gzip,pathlib; p=pathlib.Path('data/scene.json'); p.with_suffix('.json.gz').write_bytes(gzip.compress(p.read_bytes(),compresslevel=9,mtime=0))"
```

The original Blender reference file is maintained separately in the RobotGym project. The exported scene preserves the Blender Z-up geometry; the web viewer rotates the model parent group to Three.js Y-up. Shared meshes are grouped by geometry/material/zone for instancing. Floating-point values are rounded to five decimal places in metres. Lighting is replaced by real-time WebGL lighting. Non-mesh camera/light objects and the large studio backdrop are not exported.

The gross zoning rectangles have been checked to total 1,500 m². The model is a concept visualization, not a construction, regulatory, robot safety, or engineering CAD deliverable.

## Third-party license

Three.js r169 and OrbitControls: MIT, © 2010–2024 Three.js Authors. See `vendor/THREE-LICENSE.txt`.

## Showcase — Cell 01

Online: https://ddronion.github.io/pAI/showcase/

A detailed 6 × 6 metre dual-arm data-acquisition workstation. This original procedural Three.js scene uses PBR materials, generated base-color/normal textures, environment reflections, shadow maps, detailed aluminum T-slot profiles, articulated robot housings, four RGB-D sensors, industrial signage, and an edge-compute cabinet. The 12-second visual folding sequence uses analytic two-link IK and scored-cardboard hinge animation; it is an illustrative demonstration, not collision-checked robot control or validated physics. Preset cameras, timeline scrubbing, labels, shell visibility, quality control, and full screen are available. Static meshes are batched by material; moving robot subassemblies retain their individual transforms.

If WebGL 2 is unavailable, the showcase falls back to Blender Cycles still renders of the same procedural mesh and materials (hero / close-up views); live-only controls are disabled. Lighting differs from the interactive renderer.
