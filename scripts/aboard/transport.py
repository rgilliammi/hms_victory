"""Bake diffuse transport and local environment maps from the packed ship.
Run with Python, numpy, scipy and numba. No downloaded textures or external meshes.
"""
import gzip
import json
import sys
from pathlib import Path

import numpy as np
from numba import njit, prange
from scipy.ndimage import gaussian_filter

SOURCE = Path(__file__).resolve().parents[2] / 'web/src/materials'
# XYZ bounds, 12.5 cm cells. Texture order in the viewer is X,Z,Y.
ORIGIN = np.array([-33., -7., -8.])


@njit
def raster(grid, xyz, faces, colors, kinds):
    for face in faces:
        i, j, k = face
        kind = kinds[i]
        if kind in (9, 10, 12):
            continue
        a, b, c = xyz[i], xyz[j], xyz[k]
        if min(a[1], b[1], c[1]) >= 160:
            continue
        steps = max(1, int(max(np.linalg.norm(b-a), np.linalg.norm(c-a),
                               np.linalg.norm(c-b))*1.6)+1)
        for u in range(steps+1):
            for v in range(steps+1-u):
                x = int(np.floor(a[0]+((b[0]-a[0])*u+(c[0]-a[0])*v)/steps))
                y = int(np.floor(a[1]+((b[1]-a[1])*u+(c[1]-a[1])*v)/steps))
                z = int(np.floor(a[2]+((b[2]-a[2])*u+(c[2]-a[2])*v)/steps))
                if 0 <= x < 512 and 0 <= y < 160 and 0 <= z < 128:
                    for channel in range(3):
                        grid[y,z,x,channel] = colors[i,channel]
                    grid[y,z,x,3] = 255


def shell():
    grid = np.zeros((160,128,512,4),np.uint8)
    with gzip.open(SOURCE/'walkship.bin','rb') as f:
        n = int.from_bytes(f.read(4),'little')
        head = json.loads(f.read(n))
        assert head['compact'] == 1
        f.read(-n % 4)
        for name, n, count, reduced in head['parts']:
            f.read(n%2*2)
            xyz = np.frombuffer(f.read(n*6),'<i2').reshape(-1,3)/450
            kinds = np.frombuffer(f.read(n*4),'i1')[3::4]
            colors = np.frombuffer(f.read(n*4),'u1').reshape(-1,4)[:,:3]
            f.read(n*4)
            size = 2 if n <= 65535 else 4
            faces = np.frombuffer(f.read(size*count),'<u'+str(size)).reshape(-1,3)
            f.read(size*reduced+(-(size*(count+reduced))%4))
            if name.startswith(('cell/','plank/','shell/')):
                raster(grid, (xyz-ORIGIN)*8, faces.astype('i4'), colors, kinds)
    assert grid[...,3].sum()>100000*255
    return grid


@njit
def trace(grid, light, x, y, z, dx, dy, dz):
    # Skip the probe's own wall thickness. Limit horizontal travel through galleries.
    for t in range(2, 210):
        a,b,c = int(x+t*dx),int(y+t*dy),int(z+t*dz)
        if a<0 or b<0 or c<0 or a>=512 or b>=160 or c>=128:
            sky = .14+.85*max(0.,dy) if b>=56 else .005
            return sky*.78,sky*.91,sky,0.
        if grid[b,c,a,3]:
            q = light[b//2,c//4,a//4]
            return (q[0]*(grid[b,c,a,0]/255)**2, q[1]*(grid[b,c,a,1]/255)**2,
                    q[2]*(grid[b,c,a,2]/255)**2,q[3]*(grid[b,c,a,0]/255)**2)
    return 0.,0.,0.,0.


@njit(parallel=True)
def gather(grid, light, rays, dense):
    out = np.zeros_like(light)
    for y in prange(80):
        for z in range(32):
            for x in range(128):
                for d in rays:
                    # Stratify four origins within each voxel for the offline study.
                    ox = 1 + 2*(int(d[3]) % 2) if dense else 2
                    oz = 1 + 2*(int(d[3]) // 2 % 2) if dense else 2
                    hit = trace(grid,light,x*4+ox,y*2+1,z*4+oz,d[0],d[1],d[2])
                    for j in range(4):
                        out[y,z,x,j] += hit[j]/len(rays)
    return out


@njit(parallel=True)
def panoramas(grid, light):
    # Octahedral directions. Z is the fastest probe index for hardware interpolation.
    result = np.zeros((448,32,32,4),np.float32)
    for i in prange(448):
        x = -31+4*((i//4)%16)
        z = -6+4*(i%4)
        level = (-6.15,-1.75,.62,2.9,5.1,7.25,9.45)[i//64]
        sheer = (1.6*((x-3)/31)**2 if x<3 else .95*((x-3)/25)**2)
        y = level+1.23+(sheer if level>0 else 0.)
        for j in range(32):
            for k in range(32):
                a,b = 2*(k+.5)/32-1,2*(j+.5)/32-1
                c = 1-abs(a)-abs(b)
                if c<0:
                    a,b = np.sign(a)*(1-abs(b)),np.sign(b)*(1-abs(a))
                norm = (a*a+b*b+c*c)**.5
                hit = trace(grid,light,(x+33)*8,(y+7)*8,(z+8)*8,a/norm,c/norm,b/norm)
                for channel in range(4):
                    result[i,j,k,channel] = hit[channel]
    return result


def bake(folder):
    folder.mkdir()
    grid = shell()
    # Seed direct sky and lantern visibility from the existing probe survey.
    data = np.fromfile(SOURCE/'probes.bin','u1').reshape(100,80,320,4)
    coords = [np.floor((np.arange(n)+.5)*s/n).astype(int) for n,s in [(80,100),(32,80),(128,320)]]
    field = (data[np.ix_(*coords)].astype('f')/255)**2
    direct = np.empty_like(field)
    direct[...,:3] = np.minimum(.9,field[...,0:1]*2.9+field[...,3:4]*1.45+.022)
    direct[...,3] = np.minimum(1.,field[...,2]*2.7)
    dense = '--dense' in sys.argv
    samples = 256 if dense else 64
    t = np.arange(samples)+.5
    h = t*2/samples-1
    r = np.sqrt(1-h*h)
    rays = np.stack([r*np.cos(t*2.399963),h,r*np.sin(t*2.399963),t],axis=-1)
    light = direct
    for _ in range(2):
        diffuse = gather(grid,light,rays,dense)
        light = direct + diffuse*.78
    diffuse = gaussian_filter(diffuse,(.36,.38,.38,0) if dense else (.48,.58,.58,0))
    glossy = panoramas(grid,light)
    layers = [diffuse]+[gaussian_filter(glossy,(0,s,s,0)) for s in (.64,2.8)]
    # Six-bit square-root companding preserves dark values and compresses well.
    with (folder/'transport.bin').open('xb') as out:
        raw = b''.join(np.rint(np.rint(np.sqrt(a.clip(0,1))*63)*(255/63)).astype('u1').tobytes() for a in layers)
        out.write(gzip.compress(raw,compresslevel=6,mtime=0))
    print('Radiance bytes',len(raw),'packed',(folder/'transport.bin').stat().st_size)


if __name__ == '__main__':
    bake(Path(sys.argv[1]))
