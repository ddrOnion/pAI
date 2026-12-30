"""Blender -b -P tools/bake_interior.py -- exported-scene output-directory"""
import bpy,sys,runpy,numpy as np
from pathlib import Path
out=Path(sys.argv[sys.argv.index('--')+2])
runpy.run_path(str(Path(__file__).with_name('render_tour.py')))
sc=bpy.context.scene
bpy.ops.object.select_all(action='DESELECT')
receivers=[]
for ob in sc.objects:
 if ob.name.startswith('DYNAMIC__'):ob.hide_render=True
 if 'GI_' in ob.name and ob.type=='MESH':
  assert len(ob.data.uv_layers)==2,ob.name
  ob.data.uv_layers.active_index=1
  ob.select_set(True);receivers.append(ob)
print('receivers',len(receivers),flush=True)
bpy.context.view_layer.objects.active=receivers[0]
bpy.ops.object.join()
ob=bpy.context.object
ob.data.uv_layers.active_index=1
im=bpy.data.images.new('Indirect',width=1536,height=1536,alpha=False,float_buffer=True)
for m in set(ob.data.materials):
 t=m.node_tree.nodes.new('ShaderNodeTexImage');t.image=im;m.node_tree.nodes.active=t
sc.cycles.samples=18;sc.render.bake.margin=5;sc.render.bake.margin_type='EXTEND'
bpy.ops.object.bake(type='DIFFUSE',pass_filter={'INDIRECT'},uv_layer=ob.data.uv_layers[1].name)
a=np.empty(len(im.pixels),np.float32);im.pixels.foreach_get(a)
np.save(out/'interior.npy',a.reshape(1536,1536,4)[::-1,:,:3])
print('GI saved',flush=True)
