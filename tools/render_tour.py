"""Bakes stills directly from the exported live 80-ping model. Requires Blender 4.x."""
import bpy, math, sys, json, os
from pathlib import Path
from mathutils import Vector
args=sys.argv[sys.argv.index('--')+1:]
base=Path(args[0]);out=Path(args[1]);out.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(base/'tour.gltf'))
sc=bpy.context.scene
def v(p):return (p[0],-p[2],p[1])
def aim(o,p):o.rotation_euler=(Vector(p)-o.location).to_track_quat('-Z','Y').to_euler()
def area(name,pos,target,energy,color,size,ysize):
 d=bpy.data.lights.new(name,'AREA');d.energy=energy;d.color=color;d.shape='RECTANGLE';d.size=size;d.size_y=ysize
 o=bpy.data.objects.new(name,d);sc.collection.objects.link(o);o.location=v(pos);aim(o,v(target));return o
for x in [-6,0,6]:
 for z in [-4.8,0,4.8]:
  area('Ceiling LED', (x,3.94,z),(x,0,z),850,(.92,.96,1),3.0,.42)
area('Portal skylight',(-3.3,3.4,11.2),(-3.8,1.15,7.45),510,(.84,.92,1),4.7,3.1)
area('Canopy wash',(-3.8,2.76,8.26),(-3.8,1.05,7.52),135,(1,.70,.43),4.8,.09)
area('Showcase warm ambient',(-6.7,2.6,6.2),(-7.5,1.25,6.5),150,(1,.78,.51),1.8,.25)
for z in [-5,0,4.5]:
 area('Window diffuse daylight',(-8.75,2.45,z),(-4,1.3,z),850,(.86,.94,1),3.6,2.8)
for x in [-6,0,6]:
 area('North diffuse daylight',(x,2.8,-7.15),(x,1,0),500,(.89,.96,1),3.3,1.5)
sc.world=bpy.data.worlds.new('Workshop HDRI');sc.world.use_nodes=True
nodes=sc.world.node_tree.nodes;env=nodes.new('ShaderNodeTexEnvironment')
env.image=bpy.data.images.load(str(Path(__file__).resolve().parent.parent/'showcase/assets/surfaces/workshop.hdr'))
sc.world.node_tree.links.new(env.outputs['Color'],nodes['Background'].inputs['Color']);nodes['Background'].inputs[1].default_value=.23
# The browser's optical-opacity glazing is represented by low-alpha Principled
# surfaces in Cycles, where stacked panes would otherwise wash out the image.
for mat in bpy.data.materials:
 if not mat.use_nodes:continue
 p=next((n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
 if p and .035<p.inputs['Alpha'].default_value<.15 and p.inputs['Roughness'].default_value<.2:
  p.inputs['Alpha'].default_value*=.38
sc.render.engine='CYCLES';sc.cycles.samples=int(os.getenv('RG_SAMPLES','28'));sc.cycles.use_denoising=False;sc.cycles.use_adaptive_sampling=True;sc.cycles.adaptive_threshold=.08;sc.cycles.max_bounces=6;sc.cycles.diffuse_bounces=3;sc.cycles.glossy_bounces=3;sc.cycles.transparent_max_bounces=8;sc.cycles.sample_clamp_indirect=5
sc.view_settings.view_transform='AgX';sc.view_settings.look='AgX - Medium High Contrast';sc.view_settings.exposure=-1.25
sc.render.resolution_x=int(os.getenv('RG_WIDTH','1040'));sc.render.resolution_y=round(sc.render.resolution_x/1.6);sc.render.resolution_percentage=100
sc.render.image_settings.file_format='JPEG';sc.render.image_settings.quality=95
cam=bpy.data.cameras.new('Tour camera');o=bpy.data.objects.new('Tour camera',cam);sc.collection.objects.link(o);sc.camera=o
cam.sensor_fit='VERTICAL';cam.sensor_height=24;cam.lens=24/(2*math.tan(math.radians(48)/2));cam.clip_start=.08;cam.clip_end=160
views=json.loads((base/'views.json').read_text())
for i in args[2:]:
 view=next(x for x in views if x['id']==i)
 cut=view['pos'][1]>3.9
 for ob in sc.objects:
  if ob.name.startswith(('CEILING__','FULL_SOUTH_WALL__','HIGH_WINDOW_TOP__')):ob.hide_render=cut
 o.location=v(view['pos']);aim(o,v(view['target']))
 sc.render.filepath=str(out/('preview-'+i+'.jpg'))
 bpy.ops.render.render(write_still=True)
 print('TOUR DONE',i,flush=True)
