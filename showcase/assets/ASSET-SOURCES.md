# RobotGym V4 asset provenance

All third-party assets used in V4 are referenced below. The training-cell design, software, clothing adaptation, poses and training samples are original RobotGym work; no GTA game assets are used.

- Poly Haven, **Concrete Floor 02**, Rob Tuytel, CC0: https://polyhaven.com/a/concrete_floor_02. Original 4096×4096 diffuse, OpenGL normal and roughness maps from the asset's official CDN. Diffuse and roughness graded to resemble sealed indoor concrete; recompressed into four 2048×2048 WebP tiles per channel, stitched to 4096×4096 at runtime.
- Poly Haven, **Blue Metal Plate**, Rob Tuytel, CC0: https://polyhaven.com/a/blue_metal_plate. Original 2048×2048 diffuse, OpenGL normal and roughness maps, graded to graphite equipment cabinetry and recompressed.
- Poly Haven, **Aerodynamics Workshop**, Oliksiy Yakovlyev, CC0: https://polyhaven.com/a/aerodynamics_workshop. Actual HDR radiance map, downsampled from 1K to 512×256 for browser delivery. Used for light/reflections, not as a photographic background.
- MakeHuman hm08 baseline, explicitly CC0 per source header, September 2020. © 2020 Data Collection AB, Joel Palmius and Jonas Hauquier. Source: https://github.com/makehumancommunity/makehuman/blob/master/makehuman/data/3dobjs/base.obj . Only clipped head/eye/glove geometry and helper tights adapted to clothed workwear are redistributed; original body mesh is not included. No scan of a specific person, no mocap. See `tools/prepare_operator.py`.
- Three.js r169 official WebGPU build and RGBELoader (MIT), © 2010–2024 Three.js Authors. https://github.com/mrdoob/three.js/tree/r169 . See `vendor/THREE-LICENSE.txt`.
- Universal Robots UR10e: see [SOURCES.json](ur10e/SOURCES.json) and [LICENSE.txt](ur10e/LICENSE.txt) for pinned BSD-3-Clause assets.
- CC0 legal text: https://creativecommons.org/publicdomain/zero/1.0/legalcode

The geometry and synthetic trajectory are visualization aids; none of these sources endorses the project or certifies physical performance.
