"""Bake diffuse INDIRECT-only irradiance for the exact static A-01 floor.
Usage: blender -b -t 6 -P tools/bake_floor_gi.py -- /tmp/robotgym-tour /tmp/robotgym-lighting
"""
import bpy, sys, runpy
from pathlib import Path
args=sys.argv[sys.argv.index('--')+1:]
out=Path(args[1]);out.mkdir(parents=True,exist_ok=True)
# Same scene and physically based area lights as the offline stills.
ctx=runpy.run_path(str(Path(__file__).with_name('render_tour.py')))
sc=bpy.context.scene
floor=next(o for o in sc.objects if o.name=='Floor slab')
for ob in sc.objects:
 if ob.name.startswith('DYNAMIC__'):
  ob.hide_render=True
 # No guide decals above the target ground; bake room and static equipment only.
 if ob.type=='MESH' and ob!=floor and ob.dimensions.z < .025 and abs(ob.location.z)<.06:
  ob.hide_render=True
# Bake white diffuse indirect component without the concrete color (no double-albedo).
m=bpy.data.materials.new('White diffuse bake receiver');m.use_nodes=True
nt=m.node_tree;nt.nodes.clear();diff=nt.nodes.new('ShaderNodeBsdfDiffuse');diff.inputs['Color'].default_value=(1,1,1,1);outn=nt.nodes.new('ShaderNodeOutputMaterial');nt.links.new(diff.outputs[0],outn.inputs[0])
im=bpy.data.images.new('Floor irradiance',width=768,height=628,alpha=False,float_buffer=True)
im.colorspace_settings.name='Linear Rec.709'
t=nt.nodes.new('ShaderNodeTexImage');t.image=im;nt.nodes.active=t
floor.data.materials.clear();floor.data.materials.append(m)
bpy.ops.object.select_all(action='DESELECT');floor.select_set(True);bpy.context.view_layer.objects.active=floor
sc.cycles.samples=32;sc.cycles.use_adaptive_sampling=True;sc.cycles.adaptive_threshold=.14
sc.render.bake.margin=4;sc.render.bake.use_clear=True
bpy.ops.object.bake(type='DIFFUSE',pass_filter={'INDIRECT'})
im.filepath_raw=str(out/'floor-indirect.exr');im.file_format='OPEN_EXR';im.save()
import numpy as np
a=np.empty(len(im.pixels),np.float32);im.pixels.foreach_get(a)
np.save(out/'floor-indirect.npy',a.reshape(im.size[1],im.size[0],4)[::-1,:,:3])
# Convert the linear irradiance to an ordinary sRGB texture without AgX compression.
sc.view_settings.view_transform='Standard';sc.view_settings.look='None';sc.view_settings.exposure=0
sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGB';sc.render.image_settings.color_depth='8'
im.save_render(str(out/'floor-indirect.png'),scene=sc)
print('GI BAKE COMPLETE',flush=True)
