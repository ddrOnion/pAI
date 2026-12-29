"""Calibrated synthetic RGB, axial Z in mm, and semantic instance IDs.
Uses the same exported geometry and camera extrinsics for all three modalities.
Transparent surfaces are excluded from geometric labels (not a real optical sensor).
"""
import bpy, json, struct, zlib, math
from collections import Counter
from mathutils import Vector, Quaternion, Matrix
from mathutils.bvhtree import BVHTree

def png_gray(path,w,h,values,bits):
    def chunk(t,data):return struct.pack('>I',len(data))+t+data+struct.pack('>I',zlib.crc32(t+data)&0xffffffff)
    fmt='>'+('H' if bits==16 else 'B')*w
    body=b''.join(b'\x00'+struct.pack(fmt,*values[i:i+w]) for i in range(0,len(values),w))
    path.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',w,h,bits,0,0,0,0))+chunk(b'IDAT',zlib.compress(body,9))+chunk(b'IEND',b''))

def capture_packet(sc,cam,o,base,out):
    meta=json.loads((base/'capture-pose.json').read_text())
    out.mkdir(parents=True,exist_ok=True)
    bpy.context.view_layer.update()
    vertices=[]; faces=[]; labels=[]
    seen=set()
    for ob in sc.objects:
        if ob.type!='MESH' or ob.hide_render or bool(ob.get('label_surface',False)):continue
        ident=int(ob.get('instance_id',1));seen.add(ident)
        mesh=ob.data;mesh.calc_loop_triangles();offset=len(vertices);matrix=ob.matrix_world
        vertices.extend(matrix@v.co for v in mesh.vertices)
        for tri in mesh.loop_triangles:
            faces.append(tuple(offset+i for i in tri.vertices));labels.append(ident)
    assert set(range(1,13)).issubset(seen),seen
    print('CAPTURE: BVH',len(vertices),len(faces),'label IDs',seen,flush=True)
    tree=BVHTree.FromPolygons(vertices,faces,all_triangles=True)
    del vertices,faces
    convert=Matrix(((1,0,0),(0,0,-1),(0,1,0)))
    sc.cycles.samples=24;sc.cycles.adaptive_threshold=.085
    sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGB';sc.render.image_settings.color_depth='8'
    cam.sensor_fit='HORIZONTAL';cam.sensor_width=36;cam.dof.use_dof=False;cam.clip_start=.05;cam.clip_end=10
    meta['depth_encoding']={'unit':'millimetre','png_bit_depth':16,'invalid':0,'definition':'positive axial camera Z, not range along ray','clip_m':[.05,10]}
    meta['instance_encoding']={'png_bit_depth':8,'invalid':0,'definition':'integer instance ID of nearest opaque scene surface; transparent materials omitted. Logical object groups, not per-link or per-part labels.'}
    for c in meta['cameras']:
        ident=c['id'];w=c['width'];h=c['height'];i=c['intrinsics'];fx,fy,cx,cy=(i[k] for k in ['fx','fy','cx','cy'])
        p=c['camera_to_world'];x,y,z,ww=p['quaternion_xyzw']
        rot=convert@Quaternion((ww,x,y,z)).normalized().to_matrix()
        origin=convert@Vector(p['position_m']);o.location=origin;o.rotation_euler=rot.to_euler()
        cam.lens=fx*36/w;sc.render.resolution_x=w;sc.render.resolution_y=h
        depth=[];mask=[]
        for py in range(h):
            for px in range(w):
                u=Vector(((px+.5-cx)/fx,-(py+.5-cy)/fy,-1)).normalized()
                ray=rot@u;_,_,index,distance=tree.ray_cast(origin,ray,10/-u.z)
                axial=distance*-u.z if index is not None else 0
                val=round(axial*1000) if .05<=axial<=10 else 0
                depth.append(val);mask.append(labels[index] if val else 0)
        png_gray(out/(ident+'-depth-mm.png'),w,h,depth,16)
        png_gray(out/(ident+'-instance-id.png'),w,h,mask,8)
        sc.render.filepath=str(out/(ident+'-rgb.png'))
        bpy.ops.render.render(write_still=True)
        c['files']={'rgb':ident+'-rgb.png','depth':ident+'-depth-mm.png','instance':ident+'-instance-id.png'}
        c['valid_pixels']=sum(v>0 for v in depth);c['instance_pixel_counts']=dict(Counter(mask))
        print('CAPTURE',ident,c['valid_pixels'],c['instance_pixel_counts'],flush=True)
    (out/'calibration.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2))
