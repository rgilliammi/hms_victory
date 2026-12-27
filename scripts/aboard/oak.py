"""Pack CC0 Oak Veneer 01 from Poly Haven. Supply the 2K JPG directory and a fresh output path."""
from pathlib import Path
import sys
import numpy as np
from PIL import Image

source, dest = map(Path, sys.argv[1:3])
size = int(sys.argv[3]) if len(sys.argv)>3 else 1024
def read(channel):
    with Image.open(source / f'oak_veneer_01_{channel}_2k.jpg') as im:
        assert im.size == (2048,2048)
        return np.asarray(im.convert('RGB').resize((size,size),Image.Resampling.LANCZOS),dtype=float)
# Preserve linear scalar data. Quantize after downsampling to suppress JPEG noise.
nx,ny,_ = read('nor_gl').transpose(2,0,1)
grain = read('diff')[...,1]
rough = read('rough')[...,0]
def pack(v, step):
    return (np.rint(v/step)*step).clip(1,255).astype('uint8')
channels = [pack(128+(nx-127)*3,4),pack(128+(ny-127)*3,4),
            pack(128+(grain-126)*2,4),pack(rough,8)]
with dest.open('xb') as out:
    Image.fromarray(np.stack(channels,axis=2)).save(out,format='WEBP',lossless=True,method=5)
