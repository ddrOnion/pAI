"""Create browseable contact sheets, raw RGB-D ZIP and top-level manifest."""
import json,sys,zipfile
from pathlib import Path
from PIL import Image,ImageDraw
import numpy as np
out=Path(sys.argv[1]); sources={'robot':Path(sys.argv[2]),'human':Path(sys.argv[3])}
out.mkdir(parents=True,exist_ok=True)
manifest={'version':'5.0','format':'RobotGym synthetic RGB-D / Instance snapshot dataset','notice':'Two fixed poses, four cameras each; synthetic Blender geometry, no physical sensor measurements or contact validation; transparent objects excluded from depth and ID rays. RGB is path traced. The preview uses a false-color depth scale; raw PNG encodes positive camera axial Z in mm.','modes':{},'zip':'robotgym-v5-rgbd.zip'}
with zipfile.ZipFile(out/'robotgym-v5-rgbd.zip','w',zipfile.ZIP_DEFLATED,compresslevel=9) as z:
 for mode,source in sources.items():
  cal=json.loads((source/'calibration.json').read_text());dest=out/mode;dest.mkdir(exist_ok=True)
  palette=np.array([[int(x['color'][i:i+2],16) for i in [1,3,5]] for x in cal['instances']],np.uint8)
  manifest['modes'][mode]={'timestamp_ms':cal['frame']['timestamp_ms'],'frame':cal['frame'],'cameras':cal['cameras'],'instances':cal['instances'],'depth_encoding':cal['depth_encoding'],'instance_encoding':cal['instance_encoding']}
  z.write(source/'calibration.json',mode+'/calibration.json')
  for c in cal['cameras']:
   w,h=c['width'],c['height'];ident=c['id']
   rgb=Image.open(source/c['files']['rgb']).convert('RGB');depth=np.asarray(Image.open(source/c['files']['depth']),dtype=np.int32);ids=np.asarray(Image.open(source/c['files']['instance']))
   assert rgb.size==(w,h) and depth.shape==ids.shape==(h,w)
   assert depth.max()<=10000 and depth.min()>=0 and ids.max()<=14 and np.all((depth==0)==(ids==0))
   assert np.count_nonzero(ids)>0
   if mode=='human':assert np.count_nonzero(ids==13)>0 or ident=='rgbd_2', (ident,np.unique(ids))
   # Display grayscale near-bright, far-dark; preserve raw metric depth in ZIP.
   val=np.uint8(np.clip(1-(depth-200)/3800,0,1)*255);val[depth==0]=0
   ims=[rgb,Image.fromarray(val).convert('RGB'),Image.fromarray(palette[ids])]
   sheet=Image.new('RGB',(w,h*3+60),'#172832');draw=ImageDraw.Draw(sheet)
   for j,(im,title) in enumerate(zip(ims,['RGB / CYCLES','DEPTH / 0.2-4.0 m (near white)','INSTANCE / opaque surface ID'])):
    y=j*(h+20);draw.text((8,y+4),title,fill='#e0e8ec');sheet.paste(im,(0,y+20))
   sheet.save(dest/(ident+'-preview.jpg'),quality=92,optimize=True)
   for name in c['files'].values():z.write(source/name,mode+'/'+name)
   c['preview']=mode+'/'+ident+'-preview.jpg'
  print(mode,'4 cameras',cal['frame']['timestamp_ms'],'ms')
 z.writestr('README.txt','RobotGym V5.0 synthetic data. Each camera has RGB PNG, grayscale uint16 axial depth mm, uint8 instance IDs. See per-mode calibration.json for camera poses, intrinsics, frame and ID mapping. Two static poses, not a video sequence or real sensor recordings. Transparent surfaces are ignored in geometric label rays.')
(out/'manifest.json').write_text(json.dumps(manifest,indent=2,ensure_ascii=False))
print('bundle', (out/'robotgym-v5-rgbd.zip').stat().st_size)
