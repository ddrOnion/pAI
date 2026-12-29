"""Convert CC0 MakeHuman hm08 base OBJ to a compact, clothed, metre-scale
operator visualization. No nude body mesh is exported. Run with source OBJ
and output directory as arguments. Requires NumPy.
"""
import sys, math, struct, json, pathlib
import numpy as np
source=pathlib.Path(sys.argv[1]);out=pathlib.Path(sys.argv[2]);out.mkdir(parents=True,exist_ok=True)
verts=[];uv=[];groups={};g=''
for l in source.read_text().splitlines():
 if l.startswith('v '):verts.append([float(x) for x in l.split()[1:4]])
 elif l.startswith('vt '):uv.append([float(x) for x in l.split()[1:3]])
 elif l.startswith('g '):g=l[2:];groups.setdefault(g,[])
 elif l.startswith('f '):groups.setdefault(g,[]).append([[int(k)-1 if k else -1 for k in x.split('/')] for x in l.split()[1:]])
v=np.asarray(verts)*.1;v[:,1]+=.822
def center(g):
 return np.mean(v[list(set(i[0] for f in groups[g] for i in f))],axis=0)
joints={g[6:]:center(g).tolist() for g in groups if g.startswith('joint-')}
parts={}
def add(name,face,adjust=lambda p:p):
 # Deduplicate per OBJ vertex and UV index, smooth across shared triangle vertices.
 p=parts.setdefault(name,{'map':{},'p':[],'uv':[],'indices':[]})
 n=[]
 for f in face:
  a,b=f[:2];k=(a,b)
  if k not in p['map']:
   p['map'][k]=len(p['p']);p['p'].append(adjust(v[a].copy()));p['uv'].append(uv[b] if b>=0 else [0,0])
  n.append(p['map'][k])
 for i in range(1,len(n)-1):p['indices'] += [n[0],n[i],n[i+1]]
def clothing(p):
 x,y,z=p
 if y>.90:
  # Jacket: slightly relaxed fit and drape, with broad torso relative to skin.
  torso=max(0,min(1,(.22-abs(x))/.10));p[0]*=1+.04*torso;p[2]*=1+.20*torso
 else:
  # Work trousers cover the original helper tights, wider calves/seat.
  leg=max(.015,.14-abs(x));p[0]+=math.copysign(.009,x);p[2]*=1.10
 if y<.16:
  p[0]+=math.copysign(.006,x);p[2]*=1.08;p[1]=max(.012,p[1])
 return p
for face in groups['helper-tights']:
 mid=np.mean(v[[f[0] for f in face]],axis=0);x,y,z=mid
 name='boots' if y<.148 else 'trousers' if y<.905 else 'jacket'
 if name=='jacket' and 1.19<y<1.225 and abs(x)>.23: name='reflective'
 add(name,face,clothing)
for face in groups['body']:
 mid=np.mean(v[[f[0] for f in face]],axis=0);x,y,z=mid
 if y>1.405 and abs(x)<.145:
  add('head',face)
 # Anatomical glove mesh cut at the wrist, tucked under sleeve.
 elif abs(x)>.412 and .90<y<1.10:
  add('gloves',face, lambda p: p+np.array([math.copysign(.0015,p[0]),.001,0]))
for key in ['helper-l-eye','helper-r-eye']:
 for face in groups[key]:add('eyes',face)
for key in ['helper-l-eyelashes-1','helper-l-eyelashes-2','helper-r-eyelashes-1','helper-r-eyelashes-2']:
 for face in groups[key]:add('lashes',face)
# Compact binary: ordered chunks, mm quantization 0.1 mm, UV float32, indices uint16.
data=bytearray(b'HMX1'+struct.pack('<I',len(parts)));manifest=[]
for name,p in parts.items():
 data+=struct.pack('<II',len(p['p']),len(p['indices']))
 data+=np.round(np.array(p['p'])*10000).astype('<i2').tobytes()
 data+=np.array(p['uv'],dtype='<f4').tobytes()
 data+=np.array(p['indices'],dtype='<u2').tobytes()
 manifest.append({'name':name,'vertices':len(p['p']),'triangles':len(p['indices'])//3})
(out/'operator.bin').write_bytes(data)
(out/'operator.json').write_text(json.dumps({'source':'MakeHuman hm08 CC0 baseline; clipped head and glove meshes, helper-tights workwear; no identity or motion capture.', 'height_m':round(float(v[:,1].max()),4),'joints':joints,'parts':manifest},indent=2))
print(manifest,'bytes',len(data))
