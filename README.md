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


### Showcase V2.0 — cinematic environment

- Original Three.js geometry remains interactive at metre scale. The 36 m² cell
  is unchanged; the new surrounding corridor and ceiling are contextual, not a
  revised facility-area calculation.
- Added exposed architectural utilities, suspended HVAC, ceiling structural beams,
  corridor equipment, service conduit, wiring ducts, teach pendant, data I/O,
  calibration checkerboard, stack light, realistic material microdetail and wear.
- Eight deterministic 768px PBR material families with separate color, normal and
  roughness textures. Physically based environment light, directional and spot
  light shadows, optional depth-based screen-space ambient occlusion, subtle
  emissive bloom and vignette (requires WebGL2 float render target extension).
  Basic PBR rendering remains available if cinematic pass is unavailable.
- Blender Cycles ray-traced static fallback now follows the same model, four
  camera presets and an illustrative folding pose; V1 overview is preserved for
  direct comparison. Offline lighting and rendering differ from Three.js.
- The 12-second deterministic motion remains illustrative and is not validated
  physics, collision-free motion planning or a safety assessment.


To regenerate offline V2 stills from the web source (optional, Node.js + Blender):

```sh
npm install --no-save @napi-rs/canvas
node tools/export_showcase.mjs /tmp/robotgym-cell
blender -b --python tools/render_showcase.py -- /tmp/robotgym-cell /tmp/robotgym-stills
# Optional mild edge-preserving noise reduction (requires Pillow and NumPy):
for f in /tmp/robotgym-stills/preview*.jpg; do python tools/finish_showcase.py "$f" "showcase/$(basename "$f")"; done
```

The export utility tests every 0.1 s pose during a full sequence for finite
transforms; this is a numerical sanity check, not a collision or physics test.

### Showcase V3.0 — precision geometry & synthetic capture

- Replaced the two illustrative arms with metre-scale UR10e visual geometry
  from Universal Robots' ROS 2 description repository. Seven compressed link
  meshes contain approximately 41,049 triangles per robot. The assets and nominal
  kinematics are pinned to an upstream commit; see
  [asset provenance](showcase/assets/ur10e/SOURCES.json) and
  [BSD-3-Clause license](showcase/assets/ur10e/LICENSE.txt). These are optimized
  visual meshes, not certified CAD or calibrated models; no vendor endorsement
  is implied. The gripper and remainder of the cell remain original concepts.
- Six revolute joints and nominal frame transforms; a deterministic damped
  least-squares position-and-orientation IK trajectory for each robot, at 10 Hz.
  For the 121 sampled poses, observed tool0 residuals are at most 0.6 mm and
  0.0005 rad. These are numerical target residuals only; no collision, joint-limit,
  dynamics, contact, or robot safety validation has been conducted.
- Upgraded steel and concrete PBR texture maps to 2048 × 2048; other material
  families to 1024 × 1024. They are procedural (not scanned photographic surfaces).
  Updated offline Cycles stills with indirect path-traced lighting. WebGL2 uses
  image-based lighting, shadow maps and optional SSAO/filmic effects; it does not
  implement real-time path tracing or WebGPU. V1 and V2 hero images are archived.
- A collapsible **Synthetic capture** panel shows selectable virtual RGB and
  grayscale view-space depth previews (0.2–4 m, near white / far black).
  Preview resolution is 320 × 180 and refreshed at up to approximately 4.5 Hz.
  This is visualization, not recorded sensor imagery. Actual preview behavior
  depends on WebGL2 support; static fallback still allows file download.
- [capture-sample.json](showcase/capture-sample.json) contains 121 synchronized
  synthetic records across 12 seconds: both robots' six joint angles and tool0
  world pose, carton and flap poses, phase, virtual pinhole camera intrinsics
  and extrinsics. World convention: metres, Y up, XYZW quaternions. Camera
  convention: +X right, +Y up, -Z forward. No real hardware calibration,
  physical capture, image streams, collision truth, or operational commands
  are included. Regenerate with `node tools/export_showcase.mjs /tmp/cell data-only`.

The offline rendering and data pipeline were executed; the sample was checked
for finite transforms, timestamps, and unit quaternions. Interactive rendering
requires a compatible GPU/browser. Future milestones: physically validated
contact and collision models, photogrammetry textures, actual camera/robot
time synchronization, human demos, and WebGPU rendering.
