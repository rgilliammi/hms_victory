"""Extend an export.py output folder with the exterior GLB and solid hull."""
import gzip
from pathlib import Path
import struct
import sys

import numpy as np

from export import Model, SHIP, unit


def exterior(folder, out):
    data = gzip.decompress((folder / "roadstead.bin").read_bytes())
    starts = 0
    parts = []
    while starts < len(data):
        n, t = struct.unpack_from("<II", data, starts)
        starts += 8
        assert n and t and t % 3 == 0
        pos = np.frombuffer(data, "<i2", n * 3, starts).reshape(-1, 3).astype("f") / 450
        normal = np.frombuffer(data, "i1", n * 3, starts + 6*n).reshape(-1, 3).astype("f")
        rgb = np.frombuffer(data, "u1", n * 3, starts + 9*n).reshape(-1, 3)
        ids = np.frombuffer(data, "<u4", t, starts + 12*n)
        assert ids.max() < n
        starts += 12*n + 4*t
        parts.append((pos, unit(normal), rgb.astype("f") / 255, ids))
    assert starts == len(data)
    positions, normals, colors, faces = zip(*parts)
    offsets = np.cumsum([0] + [len(v) for v in positions[:-1]])
    ids = np.concatenate([f + int(offset) for f, offset in zip(faces, offsets)])
    model = Model()
    model.add("Exterior", "Victory", "Hull and rig",
              [("paint", *map(np.concatenate, (positions, normals, colors)), None, ids)], np.eye(4))
    model.save(out / "Victory-Exterior.glb")


def hull(out):
    # Follow the sampled half-breadths up each side. Keep a thin keel and close both ends.
    breadth = np.fromfile(SHIP / "hull.bin", "<f4").reshape(64, 256)
    rows, cols = breadth.shape
    # Align corresponding stations between the actual ends at each waterline.
    # Filling zero samples all the way to the grid boundary creates spurious fins.
    stations = np.arange(cols)
    ends = np.array([[use[0], use[-1]] for row in breadth
                     if len(use := np.flatnonzero(row > 0.02))])
    assert len(ends) == rows
    xs = np.linspace(ends[:, 0], ends[:, 1], cols).T
    grid = np.maximum([np.interp(x, stations, row) for row, x in zip(breadth, xs)], 0.12)
    points = []
    for j in range(cols):
        for side in (1, -1):
            for i in (range(rows) if side > 0 else reversed(range(rows))):
                points.append([xs[i, j] * 64 / (cols-1), side * grid[i, j], i * 20 / (rows-1)])
    faces = []
    width = rows * 2
    for j in range(cols - 1):
        for i in range(width):
            a, b = j * width + i, j * width + (i + 1) % width
            faces.extend([(a, b, b+width), (a, b+width, a+width)])
    for end in (0, (cols - 1)*width):
        for i in range(rows-1):
            a, b = end+i, end+width-1-i
            for face in [(a, a+1, b-1), (a, b-1, b)]:
                faces.append(face if end else face[::-1])
    tris = np.asarray(points)[faces] * (160 / np.ptp(np.asarray(points)[:, 0]))
    normals = np.cross(tris[:, 1]-tris[:, 0], tris[:, 2]-tris[:, 0])
    assert (np.linalg.norm(normals, axis=1) > 0).all()
    edges = {(a,b) for f in faces for a,b in zip(f, f[1:]+f[:1])}
    assert len(edges) == 3*len(faces) and all((b,a) in edges for a,b in edges)
    with (out / "Hull-study.stl").open("xb") as f:
        f.write(struct.pack("<80sI", b"HMS Victory hull study, millimetres", len(faces)))
        for normal, tri in zip(unit(normals), tris):
            f.write(struct.pack("<12fH", *normal, *tri.flat, 0))


if __name__ == "__main__":
    folder, out = map(Path, sys.argv[1:])
    exterior(folder, out)
    hull(out)
