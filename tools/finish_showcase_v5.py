from PIL import Image
import numpy as np,sys
from scipy.ndimage import gaussian_filter
a=np.asarray(Image.open(sys.argv[1]).convert('RGB'),dtype=np.float32)/255.
# Edge-aware reconstruction uses smoothed color guidance to avoid preserving random high-energy speckles.
# Two passes preserve edges but suppress finite-sample Monte Carlo noise.
for sigma,spread in [(.12,1.7),(.055,1.05)]:
 guide=gaussian_filter(a,(.72,.72,0));r=3
 p=np.pad(a,((r,r),(r,r),(0,0)),mode='edge');g=np.pad(guide,((r,r),(r,r),(0,0)),mode='edge')
 h,w,_=a.shape;ws=np.zeros((h,w,1),np.float32);acc=np.zeros_like(a)
 for dy in range(-r,r+1):
  for dx in range(-r,r+1):
   q=p[r+dy:r+dy+h,r+dx:r+dx+w];G=g[r+dy:r+dy+h,r+dx:r+dx+w];dc=np.mean((G-guide)**2,axis=2,keepdims=True)
   weight=np.exp(-dc/(2*sigma*sigma)-(dx*dx+dy*dy)/(2*spread*spread))
   acc+=q*weight;ws+=weight
 a=.10*a+.90*(acc/np.maximum(ws,1e-6))
Image.fromarray(np.uint8(np.clip(a,0,1)*255+.5),'RGB').save(sys.argv[2],quality=94,optimize=True,progressive=True)
