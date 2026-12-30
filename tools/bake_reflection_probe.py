"""Bake one static A-01 local HDR probe; Blender Cycles, metre-aligned equirectangular coordinates."""
import bpy, sys, runpy, os
from pathlib import Path
from mathutils import Vector
import numpy as np
args=sys.argv[sys.argv.index('--')+1:];out=Path(args[1]);out.mkdir(parents=True,exist_ok=True)
ctx=runpy.run_path(str(Path(__file__).with_name('render_tour.py')))
sc=bpy.context.scene
for ob in sc.objects:
 if ob.name.startswith('DYNAMIC__'):ob.hide_render=True
# Centre aisle between benchmark cells, above the worktable, avoiding the robots.
o=sc.camera;cam=o.data;cam.type='PANO';cam.panorama_type='EQUIRECTANGULAR'
o.location=(.95,5.15,1.47) if os.getenv('RG_CAPTURE') else (0,.15,2.70);o.rotation_euler=Vector((1,0,0)).to_track_quat('-Z','Y').to_euler()
sc.render.resolution_x=512;sc.render.resolution_y=256;sc.cycles.samples=12;sc.cycles.adaptive_threshold=.16
sc.render.image_settings.file_format='OPEN_EXR';sc.render.image_settings.color_mode='RGB';sc.render.image_settings.color_depth='16'
sc.render.filepath=str(out/'benchmark-probe.exr');bpy.ops.render.render(write_still=True)
im=bpy.data.images.load(sc.render.filepath);a=np.empty(len(im.pixels),np.float32);im.pixels.foreach_get(a)
a=a.reshape(im.size[1],im.size[0],4)[::-1,:,:3]
np.save(out/'benchmark-probe.npy',a)
print('REFLECTION PROBE COMPLETE',flush=True)
