"""Encode linear equirectangular HDR in Radiance RGBE for Three.js RGBELoader."""
import sys, numpy as np
from scipy.ndimage import gaussian_filter
a=np.maximum(0,np.load(sys.argv[1]).astype(np.float32))
a=gaussian_filter(a,(.7,.7,0),mode=('nearest','wrap','nearest'))
# Compress extremely bright outliers to keep the local specular response restrained.
a=np.minimum(a,20.0)*.45
v=np.max(a,axis=2);m,e=np.frexp(v)
scale=np.divide(m*256,v,out=np.zeros_like(v),where=v>1e-20)
rgb=np.uint8(np.clip(a*scale[:,:,None],0,255));ex=np.uint8(np.where(v>1e-20,e+128,0))
p=np.dstack([rgb,ex]);h,w=p.shape[:2]
with open(sys.argv[2],'wb') as f:
 f.write(f'#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y {h} +X {w}\n'.encode())
 for row in p:
  f.write(bytes([2,2,w>>8,w&255]))
  for c in range(4):
   for x in range(0,w,128):
    b=row[x:x+128,c].tobytes();f.write(bytes([len(b)]));f.write(b)
print('HDR encoded',w,h)
