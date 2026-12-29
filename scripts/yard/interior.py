"""Trace a small ambient cube and candle field from the assembled ship.
Requires NumPy, SciPy, Numba and embreex. All positions are ship-local metres.
No pixels from reference photographs or from still renders enter the field.
"""
import argparse
import gzip
import hashlib
import json
import math
from pathlib import Path
import time

import numpy as np
from embreex.mesh_construction import TriangleMesh
from embreex.rtcore_scene import EmbreeScene
from numba import njit
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parents[2]
SIZE = (100, 80, 320)  # C order, x then z then height
F = np.float32


def geometry(folder):
    info = json.loads((folder/'shell.json').read_text())
    src = folder/'shell.bin'
    with src.open('rb') as handle:
        if hashlib.file_digest(handle, 'sha256').hexdigest() != info['sha256']:
            raise ValueError('Lighting shell identity')
    raw = np.fromfile(src, '<i2').reshape(info['total'], 10)
    faces = raw[:, :9].astype(F).reshape(-1, 3, 3)*F(.001)
    kinds = raw[:, 9]
    if not info.get('openHatches', {}).get('soffit'):
        raise ValueError('Export the current physical openings before baking')
    # Approximate hemispheric reflectance, used for the diffuse bounces only.
    rho = dict(cloth=.21, metal=.095, gold=.36, paint=.54, deck=.38, wood=.23, grating=.19,
               carved=.24, hull=.12, copper=.16)
    reflect = np.array([rho.get(k.rstrip('IF'), .25) for k in info['kinds']], F)
    scene = EmbreeScene()
    mesh = TriangleMesh(scene, np.ascontiguousarray(faces))
    return info, scene, mesh, reflect[kinds]


def probes():
    iy, iz, ix = np.indices(SIZE, dtype=F)
    x, y, z = (ix+.5)/5-33, (iy+.5)/5-7, (iz+.5)/5-8
    profile = np.fromfile(ROOT/'web/public/ship/hull.bin', '<f4').reshape(64, 256)
    beam = map_coordinates(profile, [(y+8)*3.2-.5, (x+33)*4-.5], order=1, mode='nearest')
    beam = np.maximum(beam, ((x<-22) & (y>2.2))*5.9)
    h = y - np.where(x < 3, 1.6*((x-3)/31)**2, .95*((x-3)/25)**2)
    valid = ((abs(z) < beam+.62) & (h > -6.62) & (h < np.where(x<-16, 10.2, 8.1))
             & (x < 27.2) & (x > -32.95))
    return np.stack([x[valid], y[valid], z[valid]], axis=1), np.flatnonzero(valid)


def directions(n):
    i = np.arange(n)
    v = (i+.5)*2/n-1
    r = (1-v*v)**.5
    return np.stack([np.sin(i*2.39996323)*r, v, np.cos(i*2.39996323)*r], 1).astype(F)


@njit
def paths(p, rays, azimuth):
    # Rotate the spherical quadrature separately for each probe.
    count = len(p)*len(rays)
    d = np.empty((count, 3), np.float32)
    o = np.empty_like(d)
    for i in range(len(p)):
        c, s = math.cos(azimuth[i]), math.sin(azimuth[i])
        for k in range(len(rays)):
            j = i*len(rays)+k
            d[j, 0] = rays[k, 0]*c+rays[k, 2]*s
            d[j, 1] = rays[k, 1]
            d[j, 2] = rays[k, 2]*c-rays[k, 0]*s
            o[j, 0], o[j, 1], o[j, 2] = p[i, 0], p[i, 1], p[i, 2]
    return o, d


@njit
def gather(o, d, prim, dist, normals, reflect, previous, n, direct):
    # Positive X,Y,Z and negative X,Y,Z diffuse lobes, reflected skylight,
    # proximity, three incident lamp components and diffuse lamp return.
    a = np.zeros((len(d)//n, 12), np.float32)
    for j in range(len(d)):
        k = j//n
        t = dist[j]
        if direct:
            a[k, 7] += min(1., max(0., t*2.2)) / n
            if prim[j] >= 0:
                continue
            # Bright sky above the waterline, much dimmer sea below it.
            energy = (.19+.81*min(1., max(0., .54+2.8*d[j, 1])))*min(1., max(0., o[j, 1]+.15))
        else:
            if prim[j] < 0 or t>12 or t<.012:
                continue
            nx, ny, nz = normals[j, 0], normals[j, 1], normals[j, 2]
            flip = -1. if nx*d[j, 0]+ny*d[j, 1]+nz*d[j, 2]>0 else 1.
            r = flip / math.sqrt(max(1e-18, nx*nx+ny*ny+nz*nz))
            nx, ny, nz = nx*r, ny*r, nz*r
            # Use the point on the receiving side of the hit. Retain sharp
            # boundaries between the batteries and either side of a screen.
            step = max(0., t-.067)
            x = int((o[j, 0]+d[j, 0]*step+nx*.124+33)*5)
            y = int((o[j, 1]+d[j, 1]*step+ny*.124+7)*5)
            z = int((o[j, 2]+d[j, 2]*step+nz*.124+8)*5)
            if not (0<=x<320 and 0<=z<80 and 0<=y<100):
                continue
            f = previous[(y*80+z)*320+x]
            b = reflect[prim[j]]
            energy = b*(nx*nx*f[0 if nx>0 else 3]+ny*ny*f[1 if ny>0 else 4]+nz*nz*f[2 if nz>0 else 5])
            a[k, 6] += energy / n
            a[k, 11] += b*max(0., f[8]*nx+f[9]*ny+f[10]*nz+f[11])/n
        energy *= 4./n
        for axis in range(3):
            c = d[j, axis]
            a[k, axis if c>0 else axis+3] += abs(c)*energy
    return a


def candles(scene, a, points, lights, rng):
    # Sample emitters over a finite extent, leaving room around the flame
    # for glass, the wick and the candle stems. Retain the direction so
    # relief in the table, books and casks receives local raking light.
    tree = cKDTree(lights)
    for start in range(0, len(points), 65536):
        p = points[start:start+65536]
        target = a[start:start+len(p), 8:11]
        dist, near = tree.query(p, k=5)
        for r, index in zip(dist.T, near.T):
            hit = np.flatnonzero(r < 6)
            q, centre = p[hit], lights[index[hit]]
            delta = centre-q
            intensity = np.where(centre[:, 1]<-2, 2., 1.)
            l = np.linalg.norm(delta, axis=1).clip(.001)
            mask = np.zeros(len(q), F)
            for _ in range(4):
                area = delta + F(.072)*rng.uniform(-1., 1., delta.shape).astype(F)
                length = np.linalg.norm(area, axis=1)
                first = scene.run(q, area/length.clip(.001)[:, None], output=1)['tfar']
                mask += .25*(first>=length-.162)
            strength = (mask*intensity*np.clip((6-l)/2, 0., 1.)/(.051+l*l)/l).astype(F)
            target[hit] += strength[:, None]*delta


def smooth(a, indices, std):
    grid = np.zeros((np.prod(SIZE), 12), F)
    grid[indices] = a
    for j in range(12):
        if std[j]:
            grid[:, j] = gaussian_filter(grid[:, j].reshape(SIZE), std[j], truncate=2.4).ravel()
    return grid


def bake(src, dst, samples, paths_per_bounce, bounces):
    dst.mkdir(exist_ok=False)
    base = time.perf_counter()
    def log(*args):
        print(f'{time.perf_counter()-base:6.1f}s', *args, flush=True)
    info, scene, mesh, reflect = geometry(src)
    p, indices = probes()
    rng = np.random.default_rng(1805)
    lights = np.array(info['lamps'], F)
    log(len(p), 'probes,', len(reflect), 'faces')
    total = np.zeros((np.prod(SIZE), 12), F)
    for iteration in range(bounces+1):
        n = paths_per_bounce if iteration else samples
        a = np.zeros((len(p), 12), F)
        basis = directions(n)
        batch = max(64, 393216//n)
        mark = 0
        for i in range(0, len(p), batch):
            q = p[i:i+batch]
            o, d = paths(q, basis, rng.uniform(0., 2*math.pi, len(q)).astype(F))
            hit = scene.run(o, d, output=1)
            a[i:i+len(q)] = gather(o, d, hit['primID'], hit['tfar'], hit['Ng'],
                                    reflect, total if iteration==0 else previous, n, iteration==0)
            if (i+len(q))/len(p) >= mark:
                log('bounce', iteration, f'{i+len(q):7d}/{len(p)}')
                mark += .1
        if not iteration:
            candles(scene, a, p, lights, rng)
        previous = smooth(a, indices, [.59]*6+[.71, .33]+[.38]*3+[.65])
        total += previous
        log('pass', iteration, 'average', np.round(a.mean(axis=0), 5).tolist())
    if not np.isfinite(total).all() or total[:, 1].max()<.2 or total[:, 11].max()<.1:
        raise ValueError('Invalid light field')
    # Square-root encoding preserves light well below 1% of outside illumination.
    # Store positive and negative axes with the warm return and cavity channels.
    data = np.zeros((3, len(total), 4), np.uint8)
    for layer in range(2):
        triplet = total[:, 3*layer:3*layer+3]
        data[layer, :, :3] = np.rint(255*np.sqrt(triplet.clip(0, 1)))
    data[0, :, 3] = np.rint(255*np.sqrt((total[:, 6]*4).clip(0, 1)))
    data[1, :, 3] = np.rint(255*total[:, 7].clip(0, 1))
    v = total[:, 8:11].clip(-16, 16)
    data[2, :, :3] = 128+np.rint(127*np.sign(v)*np.sqrt(np.abs(v)/16))
    data[2, :, 3] = np.rint(255*np.sqrt((total[:, 11]*.5).clip(0, 1)))
    packed = gzip.compress(data.tobytes(), compresslevel=6, mtime=0)
    (dst/'interior.bin').write_bytes(packed)
    report = dict(source_sha256=info['sha256'], triangles=len(reflect), lights=len(lights),
                  probes=len(p), samples=samples, paths=paths_per_bounce, bounces=bounces,
                  bytes=len(packed), sha256=hashlib.sha256(packed).hexdigest(), seconds=time.perf_counter()-base)
    (dst/'field.json').write_text(json.dumps(report, indent=2))
    log(report)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--samples', type=int, default=512)
    parser.add_argument('--paths', type=int, default=96)
    parser.add_argument('--bounces', type=int, default=3)
    args = parser.parse_args()
    if min(args.samples, args.paths)<8 or not 1<=args.bounces<=8:
        parser.error('Need eight or more rays and one to eight bounces')
    bake(args.source, args.output, args.samples, args.paths, args.bounces)
