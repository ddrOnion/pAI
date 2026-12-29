"""Denoise and encode linear Cycles irradiance with a documented display scale."""
import sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
a=np.load(sys.argv[1]).astype(np.float32)
# 3 pixels ~= 7 cm; removes Monte Carlo noise without inventing lighting.
a=np.maximum(0,gaussian_filter(a,(2.4,2.4,0)))
a=np.clip(a*.40,0,1)
srgb=np.where(a<=.0031308,12.92*a,1.055*a**(1/2.4)-.055)
out=Path(sys.argv[2]);out.parent.mkdir(parents=True,exist_ok=True)
Image.fromarray(np.uint8(srgb*255+.5),'RGB').save(out,quality=92,subsampling=0,optimize=True)
print(out, 'range',float(a.min()),float(a.max()))
