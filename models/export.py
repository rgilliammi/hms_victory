"""Export reusable static models from the shipped portable scene. Python 3.10+, NumPy and Pillow."""

from pathlib import Path
import gzip
import hashlib
import io
import json
import math
import struct
import sys
import zlib

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "web/src/materials"
SHIP = ROOT / "web/public/ship"
LEVELS = ["Hold", "Orlop", "Lower", "Middle", "Upper", "Quarter", "Poop", "Aloft"]
CREDIT = "Copyright (c) 2026 HMS Victory contributors, MIT. See companion LICENSE."
J = json.loads((SHIP / "ship.json").read_bytes())
# Every field of the portable scene is either exported below or deliberately
# left to the viewer. Stop if a new bake moves geometry into another field.
EXPORTED = {"kinds", "parts", "guns", "lids", "lights", "ropes", "blocks", "workingSpaces", "compact",
            "prints", "vessels"}
VIEWER_ONLY = {"collision", "sails"}


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-10)


def gun_matrix(g):
    # Same wheel plane and deck tangent as battery.js and aboardShip.js.
    base = g["base"]
    dx, dz, scale, level = [base[k] for k in ("dx", "dz", "scale", "level")]
    mid, height = (0.245, 0.99) if g["k"] == "carronade" else (0.5925, 1.105)
    x, z = base["x"] + mid * scale * dx, base["z"] + mid * scale * dz

    def deck(a, b):
        t = np.clip((level + 2) / 3.2, 0, 1)
        sheer = 1.6 * ((3 - a) / 31) ** 2 if a < 3 else 0.95 * ((a - 3) / 25) ** 2
        return level + sheer * t * t * (3 - 2 * t) + 0.16 * (1 - (b / 7.5) ** 2)

    fx = deck(x + 0.5, z) - deck(x - 0.5, z)
    fz = deck(x, z + 0.5) - deck(x, z - 0.5)
    up, forward = unit([-fx, 1, -fz]), unit([dx, dx * fx + dz * fz, dz])
    matrix = np.eye(4)
    matrix[:3, :3] = np.column_stack([forward, up, np.cross(forward, up)]) * scale
    matrix[:3, 3] = [x, deck(x, z) - 0.0019, z] + scale * (height * up - mid * forward)
    return matrix


# Linear colours of the desktop hull in ship.js, averaged over a strake.
OCHRE, BLACK, COPPER = (0.575, 0.4, 0.19), (0.016, 0.017, 0.02), (0.235, 0.122, 0.066)
BANDS = [(1.17, 2.46), (3.44, 4.66), (5.62, 6.74), (7.7, 8.5)]


def sheered(xyz):
    x, y = xyz[:, 0], xyz[:, 1]
    return y - np.where(x < 3, 1.6 * ((3 - x) / 31) ** 2, 0.95 * ((x - 3) / 25) ** 2)


def split(rows, faces, side):
    """Cut triangles where side() changes sign, so a colour can end on a clean line."""
    value = side(rows)
    value[np.abs(value) < 1e-5] = 0
    sign = np.sign(value)[faces]
    cut = (sign.min(1) < 0) & (sign.max(1) > 0)
    if not cut.any():
        return rows, faces
    out, extra, new = [faces[~cut]], [], len(rows)
    for tri in faces[cut]:
        halves = {-1: [], 1: []}
        for a, b in zip(tri, np.roll(tri, -1)):
            for half, corners in halves.items():
                if value[a] * half >= 0:
                    corners.append(a)
            if value[a] * value[b] < 0:
                extra.append(rows[a] + (rows[b] - rows[a]) * value[a] / (value[a] - value[b]))
                halves[-1].append(new)
                halves[1].append(new)
                new += 1
        for corners in halves.values():
            out.append(np.array([[corners[0], b, c] for b, c in zip(corners[1:], corners[2:])], int).reshape(-1, 3))
    return np.vstack([rows, extra]), np.concatenate(out)


def painted(xyz, normal, faces):
    """Give each hull face the colour of its strake. Bands die out against stem and sternpost."""
    rows = np.column_stack([xyz, normal])
    sides = [lambda r: r[:, 1] - 0.38, lambda r: r[:, 0] - 31, lambda r: r[:, 0]]
    sides += [lambda r, s=s: r[:, 2] - s * np.where(r[:, 0] >= 0, 0.3, 0.42) for s in (-1, 1)]
    sides += [lambda r, h=h: sheered(r) - h for band in BANDS for h in band]
    for side in sides:
        rows, faces = split(rows, faces, side)
    middle = rows[faces].mean(1)
    h = sheered(middle)
    ochre = np.any([(h > low) & (h < high) for low, high in BANDS], axis=0)
    ochre &= (middle[:, 0] < 31) & (np.abs(middle[:, 2]) > np.where(middle[:, 0] >= 0, 0.3, 0.42))
    paint = np.where(middle[:, 1] < 0.38, 2, ochre)
    # Neighbouring colours need their own corners.
    pick, ids = np.unique(faces.ravel() * 3 + np.repeat(paint, 3), return_inverse=True)
    rows = rows[pick // 3]
    return rows[:, :3], unit(rows[:, 3:]), np.array([BLACK, OCHRE, COPPER])[pick % 3], ids


def hull_paint():
    # Seams between the strakes. The colour itself is on the vertices.
    h = 14 - (np.arange(2048) + 0.5) * 24 / 2048
    grey = (255 * (1 - 0.15 * ((h % 0.285) < 0.015))).astype("u1")
    return png(np.broadcast_to(grey[:, None, None], (2048, 8, 3)))


def bunting(admiral):
    # Rasterize the portable shader's cross and canton into a standalone PNG.
    y, x = np.mgrid[:256, :512] / np.array([256.0, 512.0])[:, None, None]
    pixels = np.full(x.shape, 1)
    pixels[(abs(x - 0.5) < 0.036) | (abs(y - 0.5) < 0.067)] = 0
    if not admiral:
        a, b = abs(x - 0.25), abs(y - 0.25)
        canton = (x <= 0.5) & (y <= 0.5)
        pixels[canton] = 2
        pixels[canton & (abs(a - b) < 0.044)] = 1
        pixels[canton & (abs(a - b) < 0.014)] = 0
        pixels[canton & ((a < 0.048) | (b < 0.064))] = 1
        pixels[canton & ((a < 0.031) | (b < 0.045))] = 0
    rgb = np.array([[192, 34, 27], [249, 244, 230], [35, 59, 106]], "u1")[pixels]

    return png(rgb)


def folio(name):
    """The page artwork of the viewer as a PNG, since glTF has no WebP in its core."""
    with Image.open(SOURCE / "folios" / f"{name}.webp") as page:
        out = io.BytesIO()
        page.convert("RGB").save(out, "PNG", optimize=True)
    return out.getvalue()


def png(rgb):
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", rgb.shape[1], rgb.shape[0], 8, 2, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(b"".join(b"\0" + r.tobytes() for r in rgb)))
        + chunk(b"IEND", b"")
    )


class Model:
    def __init__(self):
        self.doc = dict(
            asset=dict(version="2.0", generator="HMS Victory model kit", copyright=CREDIT,
                       extras=dict(ship=hashlib.sha256((SOURCE / "walkship.bin").read_bytes()).hexdigest())),
            scene=0,
            scenes=[dict(nodes=[])],
            nodes=[],
            meshes=[],
            materials=[],
            accessors=[],
            bufferViews=[],
        )
        self.buf = bytearray()
        self.meshes, self.materials, self.groups, self.textures = {}, {}, {}, {}

    def view(self, data):
        rows = self.doc["bufferViews"]
        rows.append(dict(buffer=0, byteOffset=len(self.buf), byteLength=len(data)))
        self.buf.extend(data)
        self.buf.extend(bytes(-len(self.buf) % 4))
        return len(rows) - 1

    def array(self, a, pos=False):
        rows = self.doc["accessors"]
        a = np.ascontiguousarray(a)
        desc = dict(
            bufferView=self.view(a.tobytes()),
            count=len(a),
            componentType={"f": 5126, "H": 5123, "I": 5125, "L": 5125, "B": 5121}[a.dtype.char],
            type="SCALAR" if a.ndim == 1 else "VEC" + str(a.shape[1]),
        )
        self.doc["bufferViews"][desc["bufferView"]]["target"] = 34963 if a.ndim == 1 else 34962
        if pos:
            desc.update(min=a.min(0).tolist(), max=a.max(0).tolist())
        if a.dtype.char == "B":
            desc["normalized"] = True
        rows.append(desc)
        return len(rows) - 1

    def material(self, kind):
        if kind in self.materials:
            return self.materials[kind]
        pbr = dict(
            metallicFactor=0.57 if kind in ("metal", "copper", "gold") else 0.0,
            roughnessFactor=0.38 if kind in ("metal", "gold", "glass", "vessel") else 0.78,
        )
        mat = dict(name=kind, doubleSided=True, pbrMetallicRoughness=pbr)
        if kind in ("glass", "vessel"):
            pbr["baseColorFactor"] = [1, 1, 1, 0.26 if kind == "glass" else 0.45]
            mat["alphaMode"] = "BLEND"
        tex = (
            "timber"
            if kind in ("wood", "deck", "carved")
            else kind if kind in ("ensign", "admiral", "hull") or kind.startswith("page ") else None
        )
        if tex:
            if tex not in self.textures:
                wood = tex == "timber"
                if wood:
                    data = (SOURCE / "rough_wood_Diffuse.jpg").read_bytes()
                elif tex.startswith("page "):
                    data = folio(tex[5:])
                else:
                    data = hull_paint() if tex == "hull" else bunting(tex == "admiral")
                i = len(self.textures)
                self.textures[tex] = i
                self.doc.setdefault("images", []).append(
                    dict(name=tex, bufferView=self.view(data), mimeType="image/jpeg" if wood else "image/png")
                )
                self.doc.setdefault("textures", []).append(dict(source=i))
            pbr["baseColorTexture"] = dict(index=self.textures[tex])
        self.materials[kind] = len(self.materials)
        self.doc["materials"].append(mat)
        return self.materials[kind]

    def add(self, group, name, key, parts, matrix):
        if key not in self.meshes:
            prims = []
            for kind, xyz, normal, color, uv, indices in parts:
                attrs = dict(
                    POSITION=self.array(xyz, True), NORMAL=self.array(normal), COLOR_0=self.array(color)
                )
                if uv is not None:
                    attrs["TEXCOORD_0"] = self.array(uv)
                prims.append(
                    dict(attributes=attrs, indices=self.array(indices), material=self.material(kind))
                )
            self.meshes[key] = len(self.meshes)
            self.doc["meshes"].append(dict(name=key, primitives=prims))
        nodes = self.doc["nodes"]
        if group not in self.groups:
            self.doc["scenes"][0]["nodes"].append(len(nodes))
            self.groups[group] = len(nodes)
            nodes.append(dict(name=group, children=[]))
        nodes[self.groups[group]]["children"].append(len(nodes))
        nodes.append(dict(name=name, mesh=self.meshes[key], matrix=matrix.T.ravel().tolist()))

    def save(self, path):
        self.doc["buffers"] = [dict(byteLength=len(self.buf))]
        header = json.dumps(self.doc, separators=(",", ":"), allow_nan=False).encode()
        header += b" " * (-len(header) % 4)
        with path.open("xb") as f:
            f.write(
                struct.pack("<4sIII4s", b"glTF", 2, 28 + len(header) + len(self.buf), len(header), b"JSON")
            )
            f.write(header)
            f.write(struct.pack("<I4s", len(self.buf), b"BIN\0"))
            f.write(self.buf)
        print(path.name, len(self.meshes), len(self.buf), flush=True)


def primitive(kind, xyz, normal, rgb, idx, uv=None):
    if kind in ("wood", "deck", "carved"):
        face = np.abs(normal).argmax(1)
        uv = np.column_stack(
            [
                np.where(face == 0, xyz[:, 2], xyz[:, 0]) * 0.39,
                np.where(face == 1, xyz[:, 2], xyz[:, 1]) * 0.95,
            ]
        )
        rgb = rgb * [3.3, 4.1, 5.1]
    if kind == "hull":
        xyz, normal, rgb, idx = painted(xyz, normal, idx.reshape(-1, 3))
        uv = np.column_stack([(xyz[:, 0] + 34) / 70, (14 - sheered(xyz)) / 24])
    color = np.empty((len(xyz), 4), dtype="u1")
    color[:, :3] = np.clip(np.round(rgb * 255), 0, 255)
    color[:, 3] = 255
    return (
        kind,
        xyz.astype("<f4"),
        normal.astype("<f4"),
        color,
        None if uv is None else uv.astype("<f4"),
        idx.ravel().astype("<u2" if len(xyz) < 65535 else "<u4"),
    )


def surfaces(key, xyz, grain, paint, surf, faces, kinds):
    if key.startswith("flag/"):
        label = key.split("/")[1]
        x, y = surf[:, 2] / 255.0, 1 - surf[:, 3] / 255.0
        scale = 5.2 if label == "ensign" else 2.45
        xyz = J["flags"][label] + scale * np.column_stack(
            [
                -1.94 * x,
                -y - 0.27 * x * x,
                x * (0.38 + 0.12 * np.sin(9.5 * x - 1.2 * y) + 0.039 * np.sin(19 * x + 3 * y)),
            ]
        )
    a, b, c = xyz[faces].transpose(1, 0, 2)
    norm = np.cross(b - a, c - a)
    valid = np.linalg.norm(norm, axis=1) > 1e-10
    faces = faces[valid]
    normal = grain[:, :3].astype(float)
    missing = np.linalg.norm(normal, axis=1) < 1
    if key.startswith("flag/"):
        missing[:] = True
    if missing.any():
        normal[faces.ravel()] = np.repeat(unit(norm[valid]), 3, axis=0)
    normal = unit(normal)
    types = grain[faces[:, 0], 3]
    result = []
    for k in np.unique(types):
        kind = kinds[k] if k >= 0 else "paint"
        pick, indices = np.unique(faces[types == k].ravel(), return_inverse=True)
        rgb = (paint[pick, :3] / 255.0) ** 2
        uv = None
        if key.startswith("flag/"):
            kind, rgb, uv = label, np.ones_like(rgb), np.column_stack([x[pick], y[pick]])
        result.append(primitive(kind, xyz[pick], normal[pick], rgb, indices, uv))
    return result


def lines(raw):
    # Convert camera-facing rope ribbons to actual polygonal cables at rest.
    a, b = raw[:, :3], raw[:, 4:7]
    t = raw[:, 8:10, None]
    p = a[:, None, :] + t * (b - a)[:, None, :]
    p[:, :, 1] -= 4 * t[:, :, 0] * (1 - t[:, :, 0]) * (raw[:, 7] * np.linalg.norm(a - b, axis=1))[:, None]
    axis = p[:, 1] - p[:, 0]
    keep = np.linalg.norm(axis, axis=1) > 1e-6
    p, axis, raw = p[keep], unit(axis[keep]), raw[keep]
    side = unit(np.cross(axis, np.eye(3)[np.abs(axis).argmin(1)]))
    other = np.cross(axis, side)
    n = 6
    angles = np.arange(n) * math.tau / n
    radial = (
        side[:, None, :] * np.cos(angles)[None, :, None] + other[:, None, :] * np.sin(angles)[None, :, None]
    )
    xyz = p[:, :, None, :] + raw[:, None, None, 3, None] * radial[:, None, :, :]
    i = np.arange(len(p))[:, None] * 2 * n + np.arange(n)
    j = i + 1 - n * (i % n == n - 1)
    idx = np.stack([i, j, j + n, i, j + n, i + n], axis=-1)
    dye = raw[:, 12, None]
    rgb = np.where(np.isin(dye, [1, 6]), [0.04, 0.027, 0.015], [0.32, 0.193, 0.097])
    # Untarred hemp ratlines, as in the portable rope shader.
    rgb = np.where(dye == 4, [0.17, 0.125, 0.075], rgb)
    return [
        primitive(
            "cordage",
            xyz.reshape(-1, 3),
            radial.repeat(2, axis=0).reshape(-1, 3),
            rgb.repeat(2 * n, axis=0),
            idx,
        )
    ]


def blocks(rows):
    # The portable viewer instances one shell per block. Bake the same frames
    # at rest: centre, diameter, axis along the strop's fall. Split the shell
    # at the strop so its dark band has a clean edge.
    rows = np.asarray(rows, float)
    size = np.array([0.309, 0.535, 0.243])
    n = 10
    turn = np.arange(n) * math.tau / n
    axis = unit(rows[:, 4:7])
    side = np.eye(3)[np.abs(axis).argmin(1)]
    side = unit(side - (side * axis).sum(1, keepdims=True) * axis)
    frame = np.stack([side, axis, np.cross(side, axis)], axis=1)
    parts = []
    for heights, color in [
        ([-1, -0.8, -0.31], [0.224, 0.096, 0.031]),
        ([-0.31, 0.31], [0.028, 0.021, 0.014]),
        ([0.31, 0.8, 1], [0.224, 0.096, 0.031]),
    ]:
        h = np.repeat(heights, n)
        ring = np.sqrt(1 - h * h)
        ball = np.column_stack([ring * np.tile(np.cos(turn), len(heights)),
                                ring * np.tile(np.sin(turn), len(heights)), h])
        i = np.arange((len(heights) - 1) * n)
        j = i + 1 - n * (i % n == n - 1)
        faces = np.concatenate([np.stack([i, j, j + n], 1), np.stack([i, j + n, i + n], 1)])
        corner = ball[faces]
        area = np.linalg.norm(np.cross(corner[:, 1] - corner[:, 0], corner[:, 2] - corner[:, 0]), axis=1)
        faces = faces[area > 1e-9]
        xyz = rows[:, None, :3] + np.einsum("vk,bkj->bvj", ball * size, frame) * rows[:, None, 3, None]
        normal = np.einsum("vk,bkj->bvj", unit(ball / size), frame)
        ids = faces[None] + np.arange(len(rows))[:, None, None] * len(ball)
        rgb = np.tile(color, (len(rows) * len(ball), 1))
        parts.append(primitive("blocks", xyz.reshape(-1, 3), normal.reshape(-1, 3), rgb, ids))
    return parts


def pages(rows):
    # Printed sheets keep their sampled camber, 0.1 mm to the unit.
    parts = []
    for key, nx, ny, grid in rows:
        xyz = np.array(grid, float).reshape(-1, 3) * 0.0001
        i = (np.arange(ny)[:, None] * (nx + 1) + np.arange(nx)).ravel()
        below = i + nx + 1
        faces = np.concatenate([np.stack([i, below, i + 1], 1), np.stack([below, below + 1, i + 1], 1)])
        a, b, c = xyz[faces].transpose(1, 0, 2)
        normal = np.zeros_like(xyz)
        np.add.at(normal, faces, np.cross(b - a, c - a)[:, None])
        uv = np.stack(np.meshgrid(np.arange(nx + 1) / nx, np.arange(ny + 1) / ny), -1).reshape(-1, 2)
        parts.append(primitive("page " + str(key), xyz, unit(normal), np.ones_like(xyz), faces, uv))
    return parts


def vessels(rows):
    # Bottles, decanters and glasses are turned from the same profiles as in the viewer.
    n = 18
    turn = np.arange(n) * math.tau / n
    points, normals, colors, faces, at = [], [], [], [], 0
    for v in rows:
        path = [(a * v["r"], b * v["h"]) for a, b in v["profile"]]
        if v["type"] == "decanter":
            path += [(0.011, v["h"] + 0.011), (0.023, v["h"] + 0.026), (0, v["h"] + 0.045)]
        path = np.array(path)
        slope = np.gradient(path, axis=0)
        m = len(path)
        ring = np.stack([np.sin(turn), np.zeros(n), np.cos(turn)], 1)
        points.append((ring[None] * path[:, None, :1] + path[:, None, 1:] * [0, 1, 0]).reshape(-1, 3)
                      + [v["x"], v["y"], v["z"]])
        normals.append(unit((ring[None] * slope[:, None, 1:] - slope[:, None, :1] * [0, 1, 0]).reshape(-1, 3)))
        colors.append(np.tile(v["tint"], (m * n, 1)))
        i = np.arange((m - 1) * n)
        j = i + 1 - n * (i % n == n - 1)
        quads = np.concatenate([np.stack([i, j, j + n], 1), np.stack([i, j + n, i + n], 1)])
        a, b, c = points[-1][quads].transpose(1, 0, 2)
        quads = quads[np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-10]
        faces.append(quads + at)
        at += m * n
    return [primitive("vessel", *map(np.concatenate, (points, normals, colors, faces)))]


def scene():
    data = gzip.decompress((SOURCE / "walkship.bin").read_bytes())
    (size,) = struct.unpack_from("<I", data)
    meta = json.loads(data[4 : 4 + size])
    if meta["compact"] != 1:
        raise ValueError("Unsupported fitted data")
    if set(meta) - EXPORTED - VIEWER_ONLY:
        raise ValueError(f"Export or exclude new fields {set(meta) - EXPORTED - VIEWER_ONLY}")
    # The fitted helm supersedes the station in the original ship data.
    wheel = meta["workingSpaces"].get("wheel", J["wheel"])
    off = 4 + ((size + 3) & ~3)
    records = []

    def add(group, name, parts, matrix=None, key=None):
        records.append((group, name, key or name, parts, np.eye(4) if matrix is None else matrix))

    for key, n, count, low in meta["parts"]:
        off += 2 * (n % 2)
        xyz = np.frombuffer(data, "<i2", n * 3, off).reshape(-1, 3) / 450.0
        attr = np.frombuffer(data, "u1", n * 12, off + n * 6).reshape(3, n, 4)
        off += 18 * n
        dtype = "<u2" if n <= 65535 else "<u4"
        ids = np.frombuffer(data, dtype, count + low, off)
        off += (ids.nbytes + 3) & ~3
        category, tag, *rest = key.split("/")
        pivot = np.zeros(3)
        if category == "pivot":
            pivot = np.array(
                dict(
                    bell=J["bell"],
                    wheel=wheel,
                    rudder=J["rudder"][0],
                    capMain=[J["capstans"]["main"], 0, 0],
                    capFore=[J["capstans"]["fore"], 0, 0],
                )[tag]
            )
        if category in ("sail", "yard"):
            sail = J["sails"].get(tag.replace("_c", "_course"), {})
            pivot = np.array(sail.get("o", sail.get("tack", xyz.mean(0))))
        parts = surfaces(
            key, xyz, attr[0].view("i1"), attr[1], attr[2], ids[:count].reshape(-1, 3), meta["kinds"]
        )
        if not parts:
            raise ValueError(key)
        if category == "gun":
            for g in meta["guns"]:
                if g["k"] == tag and g["shift"] == float(rest[0]):
                    add(
                        {
                            "CAR": "Quarter",
                            "FC": "Quarter",
                            "QD": "Quarter",
                            "LGD": "Lower",
                            "MGD": "Middle",
                            "UGD": "Upper",
                        }[g["deck"]],
                        g["name"],
                        parts,
                        gun_matrix(g),
                        key,
                    )
        elif category == "lid":
            for i, lid in enumerate(meta["lids"]):
                if lid["id"] != key:
                    continue
                c, s = math.cos(lid["open"]), math.sin(lid["open"])
                mat = np.array(lid["m"]).reshape(4, 4).T @ [
                    [c, -s, 0, 0],
                    [s, c, 0, 0],
                    [0, 0, 1, 0],
                    [0, 0, 0, 1],
                ]
                add("Ports", f"Port {i+1}", parts, mat, key)
        else:
            group = (
                LEVELS[int(tag)]
                if category in ("cell", "plank")
                else {
                    "shell": "Hull",
                    "pivot": "Fittings",
                    "sail": "Sails",
                    "yard": "Yards",
                    "flag": "Colours",
                }[category]
            )
            mat = np.eye(4)
            mat[:3, 3] = pivot
            for part in parts:
                part[1][:] -= pivot
            if key == "pivot/wheel":
                points = np.concatenate([part[1] for part in parts])
                if np.abs(points.min(0) + points.max(0)).max() > 0.1:
                    raise ValueError("The wheel does not turn about its axle")
            add(group, key, parts, mat)
    raw = np.frombuffer(data, "<f4", offset=off).reshape(meta["ropes"], 13)
    add("Rigging", "Standing and running lines", lines(raw))
    add("Rigging", "Blocks", blocks(meta["blocks"]))
    add("Fittings", "Books and charts", pages(meta["prints"]))
    add("Fittings", "Glassware", vessels(meta["vessels"]))
    glass = np.array(meta["lights"] + meta["workingSpaces"]["sash"]).reshape(-1, 3)
    a, b, c = glass.reshape(-1, 3, 3).transpose(1, 0, 2)
    normals = unit(np.cross(b - a, c - a)).repeat(3, axis=0)
    add(
        "Hull",
        "Glazing",
        [primitive("glass", glass, normals, np.array([0.51, 0.66, 0.72]), np.arange(len(glass)))],
    )
    return records


def export(out):
    out.mkdir()
    records = scene()

    def save(label, selected):
        model = Model()
        for item in selected:
            model.add(*item)
        model.save(out / (label + ".glb"))

    save("Victory-Fitted", records)
    for group in LEVELS[:7]:
        save(group, [r for r in records if r[0] == group])
    save("Rig", [r for r in records if r[0] in ("Aloft", "Rigging", "Yards", "Sails", "Colours")])
    save("Hull", [r for r in records if r[0] in ("Hull", "Ports")])
    save("Fittings", [r for r in records if r[0] == "Fittings"])
    for key in ["gun/gun/0", "gun/carronade/0", "pivot/wheel", "pivot/bell", "pivot/capMain", "pivot/rudder"]:
        parts = next(r[3] for r in records if r[2] == key)
        label = key.split("/")[1]
        if label.startswith("cap"):
            label = "capstan"
        mat = np.eye(4)
        bottom = min(p[1][:, 1].min() for p in parts)
        mat[1, 3] = -bottom
        save(label, [("Fittings", label, label, parts, mat)])


if __name__ == "__main__":
    export(Path(sys.argv[1]))
