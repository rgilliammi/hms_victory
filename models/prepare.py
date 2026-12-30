"""Extend an export.py output folder with the exterior GLB and solid hull."""
import gzip
import math
from pathlib import Path
import struct
import sys

import numpy as np

from export import Model, scene, unit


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


def breadths(rows, cols):
    """Greatest half-breadth of the fitted shell, sampled in side view."""
    parts = next(r[3] for r in scene() if r[2] == "shell/all")
    tris = np.concatenate([xyz[ids.reshape(-1, 3)] for _, xyz, _, _, _, ids in parts]).astype(float)
    low, high = tris.min((0, 1)), tris.max((0, 1))
    step = (high[:2] - low[:2]) / [cols - 1, rows - 1]
    grid = np.full((rows, cols), -1.0)
    flat = (tris[:, :, :2] - low[:2]) / step
    for corner, side in zip(flat, np.abs(tris[:, :, 2])):
        x0, y0 = np.ceil(corner.min(0) - 1e-9).astype(int)
        x1, y1 = np.floor(corner.max(0) + 1e-9).astype(int)
        a, b, c = corner
        area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if x1 < x0 or y1 < y0 or abs(area) < 1e-12:
            continue
        x, y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        v = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / area
        w = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / area
        z = np.where((v >= -1e-9) & (w >= -1e-9) & (v + w <= 1 + 1e-9),
                     side[0] + v * (side[1] - side[0]) + w * (side[2] - side[0]), -1)
        block = grid[y0:y1 + 1, x0:x1 + 1]
        np.maximum(block, z, out=block)
    return grid, low, step


def smooth(values, sigma):
    """Gaussian blur along the first axis, holding the ends."""
    reach = math.ceil(3 * sigma)
    weights = np.exp(-0.5 * (np.arange(-reach, reach + 1) / sigma) ** 2)
    padded = np.pad(values, [(reach, reach)] + [(0, 0)] * (values.ndim - 1), "edge")
    return np.tensordot(weights / weights.sum(), np.lib.stride_tricks.sliding_window_view(
        padded, len(weights), axis=0), (0, values.ndim))


def hull(out):
    # Follow the shell up each side to the beakhead, where the full length ends.
    fine, cols = 200, 320
    breadth, low, step = breadths(fine, 640)
    found = [np.flatnonzero(row >= 0) for row in breadth]
    spans = np.array([use[-1] - use[0] if len(use) else 0 for use in found])
    bottom = np.flatnonzero(spans > 0.7 * spans.max())[0]
    top = np.flatnonzero(spans > 0.97 * spans.max())[-1]
    use = slice(bottom, top + 1)
    breadth, found = breadth[use], found[use]
    ends = np.array([[row[0], row[-1]] for row in found], float)
    # Drop single samples that catch a bolt or a plank edge, then ease the profile.
    window = np.lib.stride_tricks.sliding_window_view(np.pad(ends, ((3, 3), (0, 0)), "edge"), 7, axis=0)
    ends = smooth(np.median(window, axis=2), 2.5)
    # Every waterline runs between its own ends, so no level grows a fin.
    xs = np.linspace(ends[:, 0], ends[:, 1], cols).T
    # Carry the side across the gunports and ease out plank edges and wales.
    grid = np.array([np.interp(x, row, line[row]) for line, row, x in zip(breadth, found, xs)])
    grid = np.maximum(smooth(smooth(grid, 2.5).T, 1.5).T, 0.12)
    rows = 80
    level = np.linspace(0, len(xs) - 1, rows)
    xs, grid = [np.array([np.interp(level, np.arange(len(v)), c) for c in v.T]).T for v in (xs, grid)]
    height = level * step[1]
    points = []
    for j in range(cols):
        for side in (1, -1):
            for i in (range(rows) if side > 0 else reversed(range(rows))):
                points.append([xs[i, j] * step[0], side * grid[i, j], height[i]])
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
