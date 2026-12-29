import bpy, math, os, sys
from pathlib import Path
args=sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
base=Path(args[0] if args else "showcase-export").resolve()
out=Path(args[1] if len(args)>1 else base).resolve();out.mkdir(parents=True,exist_ok=True)
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(base/'cell.gltf'))
sc=bpy.context.scene
def v(x,y,z):return (x,-z,y)
def aim(o,p):o.rotation_euler=(Vector(p)-o.location).to_track_quat('-Z','Y').to_euler()
def area(name,pos,target,energy,color,size,size_y=None):
 d=bpy.data.lights.new(name,'AREA');d.energy=energy;d.color=color;d.shape='RECTANGLE' if size_y else 'DISK';d.size=size
 if size_y:d.size_y=size_y
 o=bpy.data.objects.new(name,d);sc.collection.objects.link(o);o.location=v(*pos);aim(o,v(*target));return o
# Physically motivated ceiling strips, local task lights and adjacent corridor bounce.
area('Main front ceiling light',(1.5,3.82,1.55),(0,1.1,-.38),780,(1,.91,.77),3.0,.28)
area('Main rear ceiling light',(-.8,3.77,-1.55),(0,1.1,-.3),720,(.87,.95,1),3.0,.35)
area('Workbench linear task light',(0,2.51,-.97),(0,1.06,-.25),118,(.90,.98,1),2.0,.125)
area('Left room window bounce',(-3.40,2.05,.2),(0,1.5,-.3),450,(.62,.82,1),2.9,1.55)
area('Front soft practical',(3.7,3.52,4.35),(0,1.25,-.3),420,(1,.94,.84),2.0,1.0)
area('Corridor rear strip',(-4.5,3.35,-3.6),(-4.5,0,-3.6),520,(.69,.87,1),2.5,.25)
area('Corridor front strip',(-4.5,3.35,0.5),(-4.5,0,.5),480,(.69,.87,1),2.5,.25)
area('Right aisle', (4.6,3.85,-1.8),(3.0,1.0,-.5),460,(.85,.93,1),2.3,.24)
# Keep all object meshes and same pose as Three.js. Materials adjusted through imported PBR maps; no fabricated photographic props.
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.272))
m=bpy.data.materials.new('Surrounding graphite');m.diffuse_color=(.025,.035,.037,1);m.use_nodes=True;m.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=m.diffuse_color;m.node_tree.nodes.get('Principled BSDF').inputs['Roughness'].default_value=.82
bpy.context.object.data.materials.append(m)
sc.world=bpy.data.worlds.new('Ambient sky');sc.world.use_nodes=True
# Actual workshop radiance contributes subtle physically based ambient reflections.
hdr_path=Path(__file__).resolve().parent.parent/'showcase/assets/surfaces/workshop.hdr'
if hdr_path.exists():
 nodes=sc.world.node_tree.nodes;env=nodes.new('ShaderNodeTexEnvironment');env.image=bpy.data.images.load(str(hdr_path));sc.world.node_tree.links.new(env.outputs['Color'],nodes['Background'].inputs['Color']);nodes['Background'].inputs[1].default_value=.17
else:
 sc.world.node_tree.nodes['Background'].inputs[0].default_value=(.24,.32,.39,1);sc.world.node_tree.nodes['Background'].inputs[1].default_value=.15
sc.render.engine='CYCLES';sc.cycles.samples=40;sc.cycles.use_denoising=False;sc.cycles.use_adaptive_sampling=True;sc.cycles.adaptive_threshold=.055;sc.cycles.max_bounces=9;sc.cycles.diffuse_bounces=5;sc.cycles.glossy_bounces=5;sc.cycles.transparent_max_bounces=12
sc.cycles.sample_clamp_indirect=5
sc.view_settings.view_transform='AgX';sc.view_settings.look='AgX - Medium High Contrast';sc.view_settings.exposure=-.48
sc.render.resolution_x=1440;sc.render.resolution_y=1008;sc.render.resolution_percentage=100
sc.render.image_settings.file_format='JPEG';sc.render.image_settings.quality=94
cam=bpy.data.cameras.new('Cell 01 camera');o=bpy.data.objects.new('Cell 01 camera',cam);sc.collection.objects.link(o);sc.camera=o
cam.sensor_width=36
if len(args)>2 and args[2]=='dataset':
 sys.path.insert(0,str(Path(__file__).resolve().parent))
 from capture_rgbd import capture_packet
 capture_packet(sc,cam,o,base,out)
 sys.exit(0)
# Enable moderate physically based lens DOF for close-up only, preserving inspection legibility.
def render(name,pos,target,lens,aperture=None):
 o.location=v(*pos);aim(o,v(*target));cam.lens=lens
 cam.dof.use_dof=bool(aperture)
 if aperture:cam.dof.focus_distance=(o.location-Vector(v(*target))).length;cam.dof.aperture_fstop=aperture
 sc.render.filepath=str(out/(name+'.jpg'))
 bpy.ops.render.render(write_still=True)
if len(args)>2 and args[2]=='human':
 sc.render.resolution_x=1200;sc.render.resolution_y=840;sc.cycles.samples=36
 render('preview-human',(2.69,1.98,1.43),(0,1.18,-.03),34,7.1)
 sys.exit(0)
if len(args)>2 and args[2]=='human-quick':
 sc.render.resolution_x=720;sc.render.resolution_y=504;sc.cycles.samples=16
 render('human-quick',(3.04,2.19,1.50),(0,1.19,-.03),32)
 sys.exit(0)
if len(args)>2 and args[2]=='quick':
 sc.render.resolution_x=640;sc.render.resolution_y=448;sc.cycles.samples=16
 render('quick',(1.75,2.10,2.95),(0,1.45,-.27),36)
 sys.exit(0)
render('preview',(4.05,2.53,5.70),(0,1.48,-.38),34)
render('preview-close',(1.65,1.94,2.56),(0,1.37,-.27),38,7.1)
# additional fallback views are lower resolution but actual geometry
sc.render.resolution_x=1000;sc.render.resolution_y=750;sc.cycles.samples=40
render('preview-operator',(.06,1.70,2.12),(0,1.44,-.29),27,8)
for ob in sc.objects:
 if ob.name.startswith('CEILING__'):ob.hide_render=True
render('preview-top',(.001,6.30,-.17),(0,1.03,-.18),32)
