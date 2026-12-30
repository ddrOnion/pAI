# RobotGym · Physical AI Training Center

科學園區 Physical AI 數據採集與訓練中心的 Three.js 互動式 3D 比例模型。現行首頁為 A-01 **80.04 坪／264.60 m²（18 × 14.7 m）**，12 個功能區；原始 1,500 m² 規劃與獨立 V5 工站為歷史／參考版本。

**線上瀏覽：** https://ddronion.github.io/pAI/

## A-01 第五階段 · 主入口與 Showroom

[主入口](https://ddronion.github.io/pAI/?view=entry) · [Showroom](https://ddronion.github.io/pAI/?view=01)

- 主入口改由室外看向門楣、木格柵、金屬收邊與雙扇玻璃門。導覽從鳥瞰下降後穿過主入口，再經展示區側門進出。
- 展示櫃配置縮尺機械臂與 RGB-D 相機。螢幕使用第 04 區的靜態渲染圖，非即時數據。
- 兩種模式均可直接開啟這兩個視角。重新匯出時先備妥 data/tour/preview-paired.jpg，再用 render_tour.py 渲染 entry 和 01。

## A-01 第四階段 · 立柱雙臂與人形機器人

[立柱雙臂](https://ddronion.github.io/pAI/?view=paired) · [人形特寫](https://ddronion.github.io/pAI/?view=human) · [第一座 UR 雙臂](https://ddronion.github.io/pAI/?view=macro)

- 第 04 區第一座保留兩支 UR10e，第二座使用共用肩架、黑銀雙臂、分節五指、上方雙相機與封閉機櫃。沿用 1.70 m 見方桌面，其餘尺寸依參考照片估算。
- 第 09 區兩台人形機器人採曲面分件外殼、肩肘軸承、腕部環件及分節指骨。腳底固定，展示動作由關節帶動。
- 十二區導覽路徑維持原設定。即時與離線模式可在同一特寫間切換。離線更新兩個新特寫、第 04、09 區、鳥瞰與平面，其餘沿用前版。
- 匯出後執行 `node tools/check_closeup.mjs /tmp/robotgym-tour`，每 0.1 秒檢查 60 秒展示動作中的 UR 末端與立柱雙掌高度。此測試僅驗證畫面中的垂直間距，未涵蓋實機碰撞與安全認證。

## A-01 第三階段 · 雙臂特寫與室內間接光

[即時特寫](https://ddronion.github.io/pAI/?view=macro) · [Cycles 特寫](https://ddronion.github.io/pAI/?stills=1&view=macro)

原導覽保留 12 區及既有路徑。另設雙臂特寫，兩座雙臂桌改成朝向中央治具的同步展示。此姿態只供視覺展示。特寫與第 04 區已重算，其他離線視角沿用前版。

- 牆面、天花與固定工站共 72 個物件、432 個面共用 1536² 間接光貼圖。材質使用獨立 UV1，移動設備不參與光照烘焙。單區隔離時關閉烘焙光。
- 第 03、04 區共用新拍攝的局部 HDR 反射，06、07 區保留原有探針。採集區的反射來自固定位置，無動態視差修正。
- 更動幾何時，請從專案根目錄重新匯出並烘焙。下列工具依賴 Blender 4.3、Node、@napi-rs/canvas、NumPy、SciPy 與 Pillow。

```sh
node tools/export_tour.mjs /tmp/r3
node tools/check_closeup.mjs /tmp/r3
blender -b -P tools/bake_interior.py -- /tmp/r3 /tmp/gi3
python tools/finish_floor_gi.py /tmp/gi3/interior.npy data/lighting/interior-v3.jpg
RG_CAPTURE=1 blender -b -P tools/bake_reflection_probe.py -- /tmp/r3 /tmp/p3
python tools/finish_reflection_probe.py /tmp/p3/benchmark-probe.npy data/lighting/capture-v3.hdr
RG_WIDTH=1200 RG_SAMPLES=36 blender -b -P tools/render_tour.py -- /tmp/r3 /tmp/stills3 macro
python tools/finish_tour_still.py /tmp/stills3/preview-macro.jpg data/tour/preview-macro.jpg
```

## A-01 第二階段：設備細節與混合光照（2026-12-29）

- 保留 18 × 14.7 m A-01 配置、全部 12 區及原一鏡到底導覽。
- 以原本 CAD 網格為基礎增設 UR10e 末端夾具／雙光學窗口、操作工站 I/O 及線束、GPU rack 單元與風口、基準工站安全門機構、AMR 外殼與輪圈、人形機器人關節及面罩等原創參數化細節。
- `equipment-detail.js` 將相同材質的靜態小件在原動畫父層內合批；機器人與關節依舊可動。模型為概念 CAD，非硬體控制、安全驗證或廠商的精確外殼資料。
- `data/lighting/floor-indirect.jpg` 是 Cycles 的 diffuse INDIRECT pass 地坪烘焙（768 × 628），不包含移動機器人，經線性去噪與 sRGB 編碼後作 Three.js lightMap。並非全場即時 GI。
- `data/lighting/benchmark-probe.hdr` 是從雙基準工站中間的靜態場景渲染出的 512 × 256 局部 RGBE HDR reflection probe。只指派至 06/07 高反射材質，其他區仍使用原有 HDRI。
- 加入對比自適應的螢幕邊緣平滑，保留既有電影畫質開關及無 WebGL 的 Blender 逐區模式。重算 12 區及預設視角；主要工站使用較高取樣與解析度，使用 `tools/finish_tour_still.py` 作邊緣感知降噪。
- 可重現烘焙（在上一版 export 步驟後）：

```sh
blender -b -t 8 -P tools/bake_floor_gi.py -- /tmp/robotgym-tour /tmp/robotgym-lighting
python tools/finish_floor_gi.py /tmp/robotgym-lighting/floor-indirect.npy data/lighting/floor-indirect.jpg
blender -b -t 8 -P tools/bake_reflection_probe.py -- /tmp/robotgym-tour /tmp/robotgym-lighting
python tools/finish_reflection_probe.py /tmp/robotgym-lighting/benchmark-probe.npy data/lighting/benchmark-probe.hdr
```

## A-01 寫實度升級（2026-12-29）
 
- 保留 `data/layout-80ping.js` 的格局、尺寸、12 區視角及既有一鏡到底路徑。
- 修正 UR10e 替換索引（確認 9 台官方高精網格）；修正模擬螢幕材質鍵值。
- 重組完整 CC0 實掃微水泥色彩／法線／粗糙度貼圖，加入金屬掃描、木材與織物微結構、設備圓角及可辨識的局部細節。
- 六盞室內實用光源、接地陰影、柔和 Fresnel 地板反射、室內自動顯示天花，以及深度感知的近場環境遮蔽／少量高光擴散。高畫質可關閉；這不是完整路徑追蹤或 GTA 6 遊戲引擎。
- 若 WebGL 2 不可用，即自動切換與同模型對應的 Blender 靜態逐區導覽；也可主動點「離線渲染」或使用 `?stills=1`。靜態模式沒有即時幾何旋轉或一鏡到底。
- `vendor/RoundedBoxGeometry.js` 為 Three.js r169 MIT 範例元件（見 THREE-LICENSE.txt）。貼圖來源見 `showcase/assets/ASSET-SOURCES.md`。

### Reproduce A-01 stills

```sh
npm install --no-save @napi-rs/canvas
node tools/export_tour.mjs /tmp/robotgym-tour
blender -b -t 8 -P tools/render_tour.py -- /tmp/robotgym-tour /tmp/robotgym-stills overview top entry amr 01 02 03 04 05 06 07 08 09 10 11 12
mkdir -p data/tour
for f in /tmp/robotgym-stills/*.jpg; do python tools/finish_showcase_v5.py "$f" "data/tour/$(basename "$f")"; done
```

The stills use Cycles and the live A-01 model at a fixed simulation timestamp, with offline light/material approximation and edge-aware denoising.

## Features (original 1,500 m² reference)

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

### Showcase V4.0 — Photoreal / human demonstration

- **Captured surface maps**: Poly Haven CC0 Concrete Floor 02 diffuse, OpenGL normal
  and roughness are delivered at 4096 × 4096 (four 2048 tiles per channel, stitched
  at startup, appropriately color-graded for sealed concrete). At 2 m per tile,
  the 6 m slab repeats three times. Graphite cabinet uses adapted 2048 × 2048
  Blue Metal Plate maps. The remaining texture families are procedural.
- **Actual HDRI**: Poly Haven Aerodynamics Workshop (downsampled to 512 × 256)
  supplies image-based lighting and reflection; Blender Cycles renders the
  same meshes with HDRI and diffuse/glossy indirect bounces. The interactive
  WebGL2 renderer continues using PBR, shadow maps, SSAO, and filmic tone
  mapping; it is not a real-time ray tracer or physically validated digital twin.
- **Human demo**, a separate workflow with both UR10e arms at nominal idle:
  CC0 MakeHuman anthropometric head/eye/glove mesh with original workwear
  adapted from helper tights, nominal height 1.67m, analytic two-segment
  shoulder/elbow/wrist posing and blended vertex deformation. Each hand has
  21 synthetic landmark positions. The fingers retain a nominal fixed
  relative configuration; this is not finger articulation, MoCap, contact,
  collision, ergonomics, nor safety validation.
- Two interchangeable 12 s workflows with a timeline and original robot
  RGB-D/pose visualization. The human example is separately downloadable:
  [human-capture-sample.json](showcase/human-capture-sample.json) contains
  121 × 42 synthetic hand points, shoulder/elbow positions, operator and carton
  poses and camera intrinsics/extrinsics at 10 Hz. V3 robot sample remains
  available. No actual RGB/depth frame sequences are included.
- **Experimental WebGPU**: visit `showcase/?renderer=webgpu`. The vendored
  official Three.js r169 WebGPU build is loaded only if a native adapter is
  reported; otherwise use WebGL2. This mode skips the WebGL SSAO and synthetic
  RGB-D preview shader (both sample downloads remain available). The
  experimental backend is not equivalent to UE5/Lumen or real-time path
  tracing. Actual GPU rendering must be validated on a compatible device.
- Five offline Blender stills, including dedicated human demo view, for
  devices without WebGL2. V1–V3 hero images remain accessible.

Asset origins, author credits and license information:
[ASSET-SOURCES.md](showcase/assets/ASSET-SOURCES.md).

Offline regeneration:

```sh
node tools/export_showcase.mjs /tmp/robotgym-v4
blender -b --python tools/render_showcase.py -- /tmp/robotgym-v4 /tmp/robotgym-v4-stills
node tools/export_showcase.mjs /tmp/robotgym-v4-human human
blender -b --python tools/render_showcase.py -- /tmp/robotgym-v4-human /tmp/robotgym-v4-stills human
```

The exporter verifies finite robot transforms and 21 landmarks for each hand
per time sample. The rendered views were inspected. The available headless
environment lacks a working Chromium binary/GPU, so native WebGPU/WebGL2
rendering remains unverified; static fallback and published assets are the
supported preview on such a device.

### Showcase V5.0 — Cinematic Digital Twin

- **Render:** WebGL2 high-quality mode adds a 768 px blurred planar floor
  reflection with a view-dependent Fresnel weight, alongside existing HDRI,
  PBR, contact AO and cinematic post-processing. This is a planar approximation,
  not ray-traced global illumination. WebGPU does not use this pass.
  Offline Cycles exports now preserve glTF clearcoat; the hero and close camera
  composition have been refined.
- **Human demonstration:** ten digit chains, each with three independently
  posed segments, deform the original glove mesh with cached rest-space weights.
  42 hand landmarks now change relative to the wrists. Each hand includes
  a normalized curl and five unsigned fingertip-to-idealized-flap-box gaps in
  metres; the gaps are proximity estimates, not validated grasp/contact force,
  collision avoidance, or physically simulated deformable cardboard.
- **Capture:** four calibrated virtual cameras, two fixed snapshots
  (robot 4.7 s, human 6.2 s). Each of the eight captures includes a
  320 × 180 RGB PNG (Cycles), uint16 grayscale axial-depth PNG in millimetres
  (0 invalid), and uint8 grayscale instance-ID PNG (0 background).
  Depth and masks come from nearest opaque mesh ray intersections, with
  camera intrinsics/extrinsics consistent with the RGB view. Transparent
  surfaces are excluded from geometric labels. Fourteen logical scene-object
  IDs distinguish the two robots, operator, flaps, carton, fixture, furniture and
  environment. No actual sensor noise, measured data, or continuous
  image sequence is included. The existing 121-frame 10 Hz pose trajectories
  remain separately downloadable.
- **Viewer:** RGB / depth visualization / instance preview in WebGL2; offline
  preview contact sheets are available even without WebGL, with mode and camera
  selection. The archive contains raw PNGs and per-mode calibration files.
- Data: [manifest](showcase/data/manifest.json) ·
  [raw capture ZIP](showcase/data/robotgym-v5-rgbd.zip) ·
  [robot poses](showcase/capture-sample.json) ·
  [human poses](showcase/human-capture-sample.json).
- Reproduce (optional offline pipeline with Blender, Node, @napi-rs/canvas,
  numpy and Pillow):

```sh
node tools/export_showcase.mjs /tmp/robotgym-robot
node tools/export_showcase.mjs /tmp/robotgym-human human
blender -b --python tools/render_showcase.py -- /tmp/robotgym-robot /tmp/robotgym-rgbd-robot dataset
blender -b --python tools/render_showcase.py -- /tmp/robotgym-human /tmp/robotgym-rgbd-human dataset
python tools/package_rgbd.py showcase/data /tmp/robotgym-rgbd-robot /tmp/robotgym-rgbd-human
```

Reflector is Three.js r169, MIT; see the vendored license. The human glove
articulation and planar reflection remain illustrative approximations. Production
GPU frame-rate validation and calibrated robot/physical interaction validation
are outside this release.
