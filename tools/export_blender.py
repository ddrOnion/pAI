"""Export the RobotGym reference .blend into batched Three.js mesh data.
Usage: blender -b RobotGym_1500m2.blend --python tools/export_blender.py -- data/scene.json
Blender's Z-up coordinate system is preserved; the viewer rotates a parent group to Y-up.
"""
import bpy, json, sys, math
from pathlib import Path
from collections import defaultdict
from mathutils import Quaternion

target=Path(sys.argv[sys.argv.index('--')+1])
target.parent.mkdir(parents=True, exist_ok=True)
deps=bpy.context.evaluated_depsgraph_get()
meshes=[]; mesh_lookup={}; materials=[]; mat_lookup={}; batches=defaultdict(list)
def rnd(v): return round(float(v),5)
def material(m):
    key=m.name if m else 'Default'
    if key in mat_lookup:return mat_lookup[key]
    color=list(m.diffuse_color[:3]) if m else [.8,.8,.8]
    metallic=0.; rough=.6; opacity=1.; emission=[0,0,0]; strength=0
    if m and m.use_nodes:
        node=next((n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
        if node:
            color=list(node.inputs['Base Color'].default_value[:3]); metallic=node.inputs['Metallic'].default_value; rough=node.inputs['Roughness'].default_value
            emission=list(node.inputs['Emission Color'].default_value[:3]); strength=node.inputs['Emission Strength'].default_value
        if key.startswith('Glazing'):opacity=.24
    mat_lookup[key]=len(materials)
    materials.append({'name':key,'color':[rnd(x) for x in color],'metallic':rnd(metallic),'roughness':rnd(rough),'opacity':opacity,'emission':[rnd(x*strength) for x in emission]})
    return mat_lookup[key]

def geometry(mesh,key):
    if key in mesh_lookup:return mesh_lookup[key]
    mesh.calc_loop_triangles()
    pos=[]; norm=[]; idx=[]; table={}
    for tri in mesh.loop_triangles:
        for li in tri.loops:
            loop=mesh.loops[li]
            p=tuple(rnd(v) for v in mesh.vertices[loop.vertex_index].co)
            n=tuple(rnd(v) for v in mesh.corner_normals[li].vector)
            k=p+n
            if k not in table:
                table[k]=len(pos)//3;pos.extend(p);norm.extend(n)
            idx.append(table[k])
    if not idx:return None
    mesh_lookup[key]=len(meshes);meshes.append({'positions':pos,'normals':norm,'indices':idx})
    return mesh_lookup[key]

counts=defaultdict(int)
for ob in bpy.context.scene.objects:
    if ob.type not in {'MESH','FONT'} or ob.name=='Presentation ground':continue
    zone=ob.users_collection[0].name.split(' | ')[0] if ob.users_collection else '00'
    if len(zone)!=2 or not zone.isdigit() or zone=='10':zone='00'
    if ob.type=='MESH':
        mesh=ob.data
        # Shared cube, cylinder, and sphere meshes differ only in material.
        key=mesh.name.split(' | ')[0] if mesh.name.split(' | ')[0] in ('cube','cyl','sphere') else mesh.name
        gi=geometry(mesh,key)
        mi=material(mesh.materials[0] if mesh.materials else None)
    else:
        eva=ob.evaluated_get(deps);mesh=eva.to_mesh()
        gi=geometry(mesh,'TEXT:'+str(ob.data.body)+':'+str(ob.data.size)+':'+ob.data.align_x)
        mi=material(ob.data.materials[0] if ob.data.materials else None)
        eva.to_mesh_clear()
    if gi is None:continue
    loc,rot,scale=ob.matrix_world.decompose()
    tr=[rnd(v) for v in loc]+[rnd(rot.x),rnd(rot.y),rnd(rot.z),rnd(rot.w)]+[rnd(v) for v in scale]
    batches[(zone,gi,mi)].extend(tr);counts[zone]+=1
zone_meta=[
('01','工業場景訓練區','Industrial training',[-25,0,-3,15],450,'#397DA5','12 組雙臂協作工站、RGB-D 影像、工業操作數據。', '12 組雙臂工站'),
('02','通用場景訓練區','General scenarios',[2.5,25,5,15],225,'#A48649','居家廚房、零售、物流場景及機器人操作任務。','3 種通用場景'),
('03','人類示範採集區','Human demonstration',[-12.5,0,-15,-3],150,'#258D90','8 組人類示範工站，包含多視角攝影機與穿戴式感測器。','8 組示範工站'),
('04','客戶專屬工站區','Client projects',[-25,-12.5,-15,-3],150,'#5976A9','兩組客戶專屬專案空間與獨立入口。','2 組專案空間'),
('05','技能驗證區','Skill validation',[2.5,17.5,-5,5],150,'#3C9469','操作技能、移動能力與通用場景的驗證及量測。','移動與操作測試'),
('06','AI 訓練中心','AI training',[10,25,-15,-5],150,'#7D6BA5','AI 模型訓練、模擬、數據管理與 GPU 算力機房。','12 座示意機櫃'),
('07','創客與維修區','Maker & service',[17.5,25,-5,5],75,'#A58B59','快速治具、3D 列印、機具維修與零件準備。','維修與治具製作'),
('08','展示與接待區','Reception',[2.5,10,-15,-5],75,'#BA8550','對外接待、產品展示與客戶導覽。','公共接待'),
('09','中央公共通道','Public spine',[0,2.5,-15,15],75,'#647B88','2.5 公尺寬的主動線，串連各個功能分區。','2.5 m 寬主動線'),
]
zones=[]
for n,title,en,rect,area,color,desc,metric in zone_meta:
    x0,x1,y0,y1=rect
    floor=next(o for o in bpy.context.scene.objects if o.name.endswith('floor exact gross allocation') and o.users_collection[0].name.startswith(n+' |'))
    assert abs(floor.dimensions.x*floor.dimensions.y-area)<1e-5
    zones.append(dict(id=n,title=title,en=en,rect=rect,area=area,color=color,desc=desc,metric=metric,count=counts[n]))
assert sum(z['area'] for z in zones)==1500
result={'schema':1,'source':'RobotGym_1500m2.blend','units':'m','dimensions':[50,30],'objectCount':sum(counts.values()),'materials':materials,'geometries':meshes,'batches':[dict(zone=z,geometry=g,material=m,transforms=t) for (z,g,m),t in batches.items()],'zones':zones}
target.write_text(json.dumps(result,ensure_ascii=False,separators=(',',':')),encoding='utf8')
print(f'Exported {result["objectCount"]} objects, {len(meshes)} geometries, {len(batches)} batches, {len(materials)} materials, {target.stat().st_size:,} bytes')
