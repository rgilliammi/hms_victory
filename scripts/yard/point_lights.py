"""Render short-range shadow maps from fixed lights in the orlop and hold."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path

import numpy as np
from embreex.mesh_construction import TriangleMesh
from embreex.rtcore_scene import EmbreeScene

D = 640
LIMIT = 4.
PROJECT = Path(__file__).resolve().parents[2]


def directions():
    # Down is the centre of the square. The fold (along the horizon)
    # keeps all directions on the sphere without a longitude singularity.
    v, u = (np.mgrid[:D, :D].astype('f') + .5) * (2 / D) - 1
    y = np.abs(u) + np.abs(v) - 1
    x = np.where(y <= 0, u, np.sign(u)*(1-np.abs(v)))
    z = np.where(y <= 0, v, np.sign(v)*(1-np.abs(u)))
    unit = np.stack((x, y, z), axis=-1).reshape(-1, 3)
    return unit / np.linalg.norm(unit, axis=1)[:, None]


def bake(shell, destination):
    lights = json.loads((PROJECT / 'web/src/materials/pointLights.json').read_bytes())
    meta = json.loads((shell/'shell.json').read_bytes())
    with (shell/'shell.bin').open('rb') as f:
        if hashlib.file_digest(f, 'sha256').hexdigest() != meta['sha256']:
            raise ValueError('Invalid light shell')
    faces = np.memmap(shell/'shell.bin', np.dtype('<i2'), 'r').reshape(-1, 10)
    vertices = faces[:, :9].reshape(-1, 3, 3)
    scene = EmbreeScene()
    geometry = TriangleMesh(scene, vertices[vertices[:, :, 1].min(1)<2400].astype('f') / 1000)
    rays = directions()
    maps, checks = [], []
    for index, centre in enumerate(lights):
        candle = index < 4
        origins = meta['lights']['candles'] if candle else meta['lamps']
        tip = np.array(centre) - [0,.022 if candle else 0,0]
        if not any(np.linalg.norm(tip-p)<.00015 for p in origins):
            raise ValueError('Unfitted light ' + str(centre))
        # Exclude each wick and the lantern's own frame. Cast from
        # just above the stand so the stand can throw its own shadow.
        near = .027 if candle else .162
        origin = np.asarray(centre, 'f') + near * rays
        distances = scene.run(origin, rays, output=1)['tfar'] + near
        checks.append([float(v) for v in np.percentile(distances, [5, 50, 95])])
        # The long central hold has open views beyond the light radius.
        # The median ray should still reach a local wall, deck or object.
        if np.median(distances) > LIMIT or np.mean(distances < near+.02) > .3:
            raise ValueError('Invalid or embedded source ' + str(centre))
        # Keep four neighbouring depths separate for the comparison in
        # the shader. Never interpolate a depth across an occluder edge.
        q = np.rint(np.sqrt(distances.clip(0, LIMIT) / LIMIT) * 255).astype('u1')
        tile = q.reshape(D//2,2,D//2,2).transpose(0,2,1,3).copy()
        assert tile.nbytes == 4 * 320 * 80 * 4
        maps.append(tile.tobytes())
    output = gzip.compress(b''.join(maps), compresslevel=9, mtime=0)
    report = dict(scene=meta['sha256'], lamps=lights, size=D, range_m=LIMIT,
                  distances_m=checks, bytes=len(output), sha256=hashlib.sha256(output).hexdigest())
    destination.mkdir(exist_ok=False)
    (destination/'occlusion.bin').write_bytes(output)
    (destination/'report.json').write_text(json.dumps(report, indent=2),encoding='utf8')
    print(report)


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('shell', type=Path)
    cli.add_argument('destination', type=Path)
    args = cli.parse_args()
    if args.destination.resolve().is_relative_to(PROJECT):
        cli.error('Choose an external bake directory')
    bake(args.shell, args.destination)
