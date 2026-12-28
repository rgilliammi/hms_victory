"""Add the finite daylight sources used in the Cycles sections to the sky bake.

The sections use extra area sources for light returning through a port or
from a hatch and whitewashed beams. Integrate these on the same opaque shell
as interior.py. No extra per-pixel loop, texture or view-dependent exposure.
Powers are relative irradiance at 1 m in the probe basis, not lamp watts.
"""
import argparse
import gzip
import hashlib
import json
import math
from pathlib import Path
import time

import numpy as np
from scipy.spatial import cKDTree
from interior import (F, ROOT, SIZE, directions, gather, geometry, paths,
                      probes, smooth)


def sources():
    ship = json.loads((ROOT/'web/public/ship/ship.json').read_bytes())
    # The forward batteries narrow by more than a metre. Use the actual
    # hinge centres and splay the plane with its own lid.
    for lid in ship['lids']:
        x, y, z = lid['h']
        if x < 12.5 or lid['t'] not in ('LGD', 'UGD'):
            continue
        n = -np.array(lid['n'])
        c = (x, y-lid['hh']*.43, z) + n*.64
        yield c, n, lid['w'], lid['hh'], (.285 if lid['t']=='UGD' else .144)

    # Finite return from the crown of the forward and after beams, the
    # sick berth and the quarter galleries. Keep the amidships waist open.
    def crown(x):
        return 1.6*((x-3)/31)**2 if x<3 else .95*((x-3)/25)**2
    for x in (13.9, 18.2, 21.5):
        yield (x, 6.98+crown(x), 0), (0,-1,0), 1.42, 1.5, .128
        yield (x, 2.68+crown(x), 0), (0,-1,0), 1.42, 1.5, .175
    for x in (-25.2, -20.35):
        yield (x, 2.67+crown(x), 0), (0,-1,0), 1.45, 1.5, .154
    yield (17.2,7.04,1.46), (.2,-.47,1), 2.2, 1.2, .202
    yield (-24,8.04,-3.5), (-.5,-1,.23), 1.25, 1.15, .119
    yield (-26.95,7.96,5.11), (-.14,-.31,-1), 1.25, 1.15, .092
    for z in (-2.7, -1.35, 0, 1.35, 2.7):
        yield (-28.72,3.23,z), (1,-.17,-.054*z), .95, .87, .148

    # Daylight through companionways. The hold has no gun ports. The
    # existing shader attenuates atmospheric light below the waterline.
    for x in (-8.2, 13.9):
        yield (x,.41+crown(x),0), (0,-1,0), 1.5, 1.2, 1.16
    for x in (-8.2, 5.6, 13.9):
        yield (x,-1.98+crown(x),0), (0,-1,0), 1.5, 1.2, 1.15


def areas(scene, points, count):
    """Cosine receiver and cosine emitter with stratified visibility."""
    tree = cKDTree(points)
    out = np.zeros((len(points),12), F)
    # A low-discrepancy pattern covers a rectangle even at proof settings.
    for centre, normal, width, height, energy in sources():
        v = np.asarray(normal, F)
        v /= np.linalg.norm(v)
        up = (0.,0.,1.) if abs(v[1])>.99 else (0.,1.,0.)
        u = np.cross(v, up)
        u /= np.linalg.norm(u)
        w = np.cross(v, u)
        ids = tree.query_ball_point(centre, 6)
        q = points[ids]
        ids = np.asarray(ids)[np.dot(q-centre, v) > 0]
        q = points[ids]
        a = np.zeros((len(q), 6), F)
        for i in range(count):
            pos = centre + u*width*((i+.5)/count-.5) + w*height*(((i+.5)*.61803398875)%1-.5)
            s = pos.astype(F)-q
            d = np.linalg.norm(s, axis=1).clip(.001)
            r = s/d[:,None]
            t = scene.run(q, r, output=1)['tfar']
            vis = np.clip((t-d+.125)/.08, 0, 1) * np.clip((6-d)/1.5, 0, 1)
            weight = np.maximum(0, -r@v)*vis*(energy/count)/(d*d + width*height/math.pi)
            light = r*weight[:,None]
            a[:, :3] += np.maximum(0, light)
            a[:, 3:] += np.maximum(0, -light)
        out[ids, :6] += a
    return out


def distribution(src, dst, count, rays, bounces):
    dst.mkdir(exist_ok=False)
    start = time.perf_counter()
    info, scene, mesh, reflect = geometry(src)
    p, indices = probes()
    a = areas(scene, p, count)
    print(len(list(sources())), 'area returns', round(time.perf_counter()-start, 1), flush=True)
    previous = smooth(a, indices, [.68]*6 + [0]*6)
    total = previous.copy()
    rng = np.random.default_rng(1805)
    for i in range(bounces):
        basis = directions(rays)
        step = max(64, 393216//rays)
        for j in range(0, len(p), step):
            q = p[j:j+step]
            o, d = paths(q, basis, rng.uniform(0., 2*math.pi, len(q)).astype(F))
            hit = scene.run(o, d, output=1)
            a[j:j+len(q)] = gather(o, d, hit['primID'], hit['tfar'], hit['Ng'],
                                    reflect, previous, rays, False)
        previous = smooth(a, indices, [.69]*7+[0]*5)
        total += previous
        print('Diffuse bounce', i+1, round(time.perf_counter()-start,1), flush=True)
    if not np.isfinite(total).all() or total.min()<0 or total.max()<=.001:
        raise ValueError('Invalid area light transfer')
    # Retain these channels in the scratch folder only, before quantisation.
    np.save(dst/'returns.npy', total[:,:7].astype('<f2'))
    meta = dict(source_sha256=info['sha256'], probes=len(p), count=count, rays=rays, bounces=bounces,
                sources=len(list(sources())), seconds=round(time.perf_counter()-start,2))
    (dst/'area.json').write_text(json.dumps(meta, indent=2),encoding='utf8')


def combine(base, supplemental, output):
    field = json.loads((base/'field.json').read_bytes())
    area = json.loads((supplemental/'area.json').read_bytes())
    raw = (base/'interior.bin').read_bytes()
    if (field['source_sha256'] != area['source_sha256'] or 'returns' in field
            or field['probes'] != area['probes'] or hashlib.sha256(raw).hexdigest()!=field['sha256']):
        raise ValueError('Use matching sky and area bakes of the same scene')
    grid = np.frombuffer(gzip.decompress(raw), np.uint8).reshape(3, np.prod(SIZE), 4).copy()
    delta = np.load(supplemental/'returns.npy', allow_pickle=False).astype(F)
    if delta.shape != (grid.shape[1], 7) or not np.isfinite(delta).all():
        raise ValueError('Incompatible transfer')
    for i in range(7):
        layer, channel = divmod(i, 3) if i<6 else (0,3)
        v = grid[layer,:,channel]
        combined = np.square(v.astype(F)/255) + delta[:,i]*(4 if i==6 else 1)
        v[:] = np.rint(255*np.sqrt(np.clip(combined, 0, 1)))
    output.mkdir(exist_ok=False)
    data = gzip.compress(grid.tobytes(), compresslevel=6, mtime=0)
    (output/'interior.bin').write_bytes(data)
    field.update(returns=area, sky_sha256=field['sha256'], sha256=hashlib.sha256(data).hexdigest(),
                 bytes=len(data))
    (output/'field.json').write_text(json.dumps(field, indent=2), encoding='utf8')
    print(field)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('shell', type=Path)
    parser.add_argument('base', type=Path)
    parser.add_argument('intermediate', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--samples', type=int, default=64)
    parser.add_argument('--paths', type=int, default=128)
    parser.add_argument('--bounces', type=int, default=3)
    args = parser.parse_args()
    if args.samples<4 or args.paths<8 or not 1<=args.bounces<=6:
        parser.error('Require at least four samples, eight paths and one to six bounces')
    distribution(args.shell, args.intermediate, args.samples, args.paths, args.bounces)
    combine(args.base, args.intermediate, args.output)
