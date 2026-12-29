"""Separate misregistration, visibility and missing structure on the working decks.

This is a recognition test, not a claim about any 1805 measurement. Only
the three individually annotated tour views have quantitative landmarks.
Other positions in the same runs are contextual, guided by adjacent frames.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path

import numpy as np

from sightlines import calibration, read


GUN_ROOM, CAPSTAN, RANGE = (
    "ref19_middle_gun_deck_b_p7_083728",
    "ref19_middle_gun_deck_waist_p0_001466",
    "ref22_middle_gun_deck_p1_016317",
)

POSES = {
    GUN_ROOM: [15.28, 4.633, 0.059, 1.481, -0.015],
    "ref19_middle_gun_deck_waist_p0_001050": [-5.49, 4.668, -3.209, 3.04, -0.025],
    CAPSTAN: [-10.38, 4.814, -2.973, -2.519, 0.102],
    "ref19_middle_gun_deck_waist_p0_001200": [-7.126, 4.695, -2.832, 3.021, -0.069],
    "ref22_middle_gun_deck_p1_015852": [11.87, 4.694, 2.97, -0.114, -0.19],
    "ref22_middle_gun_deck_p1_015767": [10.33, 4.666, 2.688, 0.045, -0.286],
    "ref22_middle_gun_deck_p1_015982": [14.545, 4.719, 1.958, -0.024, -0.161],
    RANGE: [16.696, 4.513, 0.814, 1.322, -0.205],
}

# Positions measured by eye on the original tour frame, fractions of
# width and height. Tall stiles constrain only the horizontal direction.
# Retain additional movable objects as diagnostics, even when offset.
MARKS = {
    GUN_ROOM: [
        ("gun", [14.736, 4.26, -5.333], 0.403, 0.546, True),
        ("post", [15.708, 4.62, -1.546], 0.61, None, True),
        ("barrel", [16.036, 4.415, -1.331], 0.862, 0.547, False),
        ("onions", [16.104, 4.94, -1.309], 0.862, 0.162, False),
        ("sill", [15.747, 4.279, -1.47], 0.725, 0.835, False),
        ("peas", [16.195, 4.252, -0.869], 0.927, 0.862, True),
    ],
    CAPSTAN: [
        ("drum", [-12.4, 4.64, 0], 0.326, 0.667, True),
        ("post", [-10.90968, 4.71, -1.47], 0.143, None, True),
        ("rear", [-14.3677, 4.6, -1.47], 0.58, None, True),
        ("base", [-12.4, 3.59, 0], 0.337, 0.927, True),
        ("lamp", [-10.91, 4.981, -1.105], 0.21, 0.59, False),
    ],
    RANGE: [
        ("return", [16.809, 4.56, -1.595], 0.435, None, True),
        ("paddle", [16.612, 4.648, -1.508], 0.146, 0.335, False),
        ("fire", [17.368, 3.987, 0], 0.77, 0.756, True),
        ("gun", [17.961, 4.406, -4.823], 0.487, 0.31, True),
        ("barrel", [16.036, 4.415, -1.331], 0.037, 0.422, False),
        ("spit", [17.082, 4.267, 0], 0.592, 0.589, True),
    ],
}

# Check that the rendered ray first hits the right material in the
# fitted region. Projecting an object origin does not establish visibility.
REGIONS = {
    GUN_ROOM: {
        "port gun": ([14.736, 4.27, -5.34], [0.36, 0.36, 1.5], ["metalI","metal"]),
        "sash": ([15.78, 4.69, 0], [0.081, 0.395, 1.58], ["paint"]),
        "barrel": ([16.034, 4.397, -1.331], [0.158, 0.178, 0.158], ["wood","metal"]),
        "onions": ([16.104, 4.918, -1.309], [0.101, 0.203, 0.112], ["paint","wood","cloth"]),
        "bowl": ([16.195, 4.24, -0.869], [0.163, 0.071, 0.164], ["metal","paint","wood"]),
    },
    CAPSTAN: {
        "capstan": ([-12.4, 4.62, 0], [0.685, 0.22, 0.685], ["paint"]),
        "grate": ([-12.4, 3.477, 0], [2.1, 0.23, 1.22], ["wood","grating"]),
        "shot": ([-12.56, 3.52, -1.253], [1.974, 0.25, 0.091], ["metal"]),
        "pillar": ([-10.91, 4.53, -1.47], [0.16, 1, 0.18], ["paint"]),
        "lamp": ([-10.91, 4.98, -1.105], [0.115, 0.222, 0.111], ["metal","wood"]),
    },
    RANGE: {
        "port gun": ([17.96, 4.4, -4.9], [0.34, 0.33, 1.4], ["metalI","metal"]),
        "return": ([16.39, 4.4, -1.595], [0.51, 0.99, 0.061], ["paint"]),
        "paddle": ([16.619, 4.06, -1.51], [0.142, 0.772, 0.023], ["wood"]),
        "grate": ([17.34, 3.94, 0.06], [0.072, 0.17, 0.526], ["metal"]),
        "spit": ([17.054, 4.196, 0], [0.13, 0.12, 0.75], ["metal"]),
    },
}


def project_point(row, xyz, lens):
    x, y, z, yaw, pitch = row['pose']
    cy, sy = math.cos(yaw), math.sin(yaw)
    cp, sp = math.cos(pitch), math.sin(pitch)
    forward = np.array([cy*cp, sp, -sy*cp])
    right = np.array([sy, 0, cy])
    up = np.cross(right, forward)
    v = np.array(xyz)-[x,y,z]
    depth = np.dot(v, forward)
    if depth < .015:
        return None
    # Project into the actual OpenCV fisheye frame, including the tour roll.
    a, b = np.dot(v, right)/depth, -np.dot(v, up)/depth
    fx, fy, cx, cy, k1, k2, k3, k4, roll = lens
    t = math.atan(math.hypot(a,b))
    u = t*t
    s = (t/math.hypot(a,b) if t else 1)*(1+u*(k1+u*(k2+u*(k3+u*k4))))
    c,d = math.cos(roll), math.sin(roll)
    return [(cx+fx*s*(c*a-d*b))/1920, (cy+fy*s*(d*a+c*b))/1080]


def align(rows):
    keys = [r["key"] for r in rows]
    if len(set(keys)) != len(keys) or not POSES.keys() <= set(keys):
        raise ValueError("Missing or duplicated survey views")
    for row in rows:
        key = row["key"]
        if "rawPose" in row:
            raise ValueError("Use the unadjusted tour manifest")
        if key in POSES:
            yield dict(row, pose=POSES[key], rawPose=row["pose"],
                       alignment="landmarks" if key in MARKS else "adjacent")
        else:
            yield row


def registration(row, lens):
    errors = {}
    for name, xyz, u, v, primary in MARKS[row["key"]]:
        xy = project_point(row, xyz, lens)
        delta = None if xy is None else [abs(xy[0]-u), abs(xy[1]-v) if v is not None else 0.]
        # Coarse subject recognition. Do not let an average over good
        # landmarks conceal one outside the frame or badly misplaced.
        good = bool(xy is not None and all(0 <= a <= 1 for a in xy)
                    and delta[0] <= .08 and delta[1] <= .14)
        errors[name] = dict(target=[u, v], projected=xy, error=delta, required=primary, close=good)
    return errors


def image_hits(scene, row, labels, scale=6):
    x, y, z, yaw, pitch = row['pose']
    cy, sy = math.cos(yaw), math.sin(yaw)
    cp, sp = math.cos(pitch), math.sin(pitch)
    forward = np.array([cy*cp,sp,-sy*cp])
    right = np.array([sy,0,cy])
    v, u = np.mgrid[:1080//scale,:1920//scale].reshape(2,-1)
    f = 540/math.tan(math.radians(.5*row['fov']))
    direction = forward + np.outer(((u+.5)*scale-960)/f,right) + np.outer((540-(v+.5)*scale)/f,np.cross(right,forward))
    origin = np.tile(np.array([x,y,z],'f'),(len(u),1))
    hits = scene.run(origin,direction.astype('f'),output=1)
    keep = (hits['tfar']<30) & (hits['primID']>=0)
    return origin[keep] + direction[keep]*hits['tfar'][keep,None],labels[hits['primID'][keep]]

def visible(points, materials, subject):
    centre, box, kinds = subject
    delta = np.abs(points - centre)
    return int(np.count_nonzero(np.all(delta <= box,axis=1)&np.isin(materials,kinds)))


def shell(path):
    from embreex.mesh_construction import TriangleMesh
    from embreex.rtcore_scene import EmbreeScene
    meta = read(path / "shell.json")
    with (path / "shell.bin").open("rb") as source:
        if hashlib.file_digest(source, "sha256").hexdigest() != meta["sha256"]:
            raise ValueError("The geometry does not match this report")
    m = np.memmap(path / "shell.bin", "<i2", "r").reshape(meta["total"],10)
    labels = np.array(meta["kinds"])
    # Include obstructions on the middle deck even if the named subject
    # does not use that material. Transparent glazing permits a view.
    t = m[:,:9].reshape(-1,3,3)
    local = (t[:,:,1].max(1)>3000) & (t[:,:,1].min(1)<5600)
    scene = EmbreeScene()
    mesh = TriangleMesh(scene, t[local].astype("f")/1000)
    return scene, mesh, labels[m[local,9]], meta["sha256"]


def summarize(lib, row, scene, materials):
    plate = row["key"]
    # Correct the roll using the original measured pitch in both passes.
    base = dict(row,pose=row["rawPose"])
    optics = calibration(lib, base)
    def inspect(view):
        marks = registration(view, optics)
        xyz, kind = image_hits(scene,view,materials)
        counts = {name:visible(xyz,kind,roi) for name,roi in REGIONS[plate].items()}
        return dict(marks=marks, hits=counts,
                    aligned=all(m["close"] or not m["required"] for m in marks.values()),
                    visible=all(hits>=64 for hits in counts.values()))

    return dict(key=plate, shift=math.dist(row["pose"][:3],row["rawPose"][:3]),
                original=inspect(base), revised=inspect(row))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("library", type=Path)
    parser.add_argument("manifest", type=Path)
    parser.add_argument("shell", type=Path)
    parser.add_argument("--output",type=Path)
    args = parser.parse_args()
    if args.output and (args.output.resolve().is_relative_to(Path(__file__).resolve().parents[2])
                        or args.output.resolve().is_relative_to(args.library.resolve())):
        parser.error("Use a private directory outside the checkout and library")
    aligned = list(align(read(args.manifest)))
    scene, geometry, kinds, digest = shell(args.shell)
    results = [summarize(args.library.resolve(),row,scene,kinds)
               for row in aligned if row["key"] in MARKS]
    passed = True
    for result in results:
        old, new = result["original"], result["revised"]
        print(result["key"], "shift %.2f m" % result["shift"], old["aligned"],
              "->",new["aligned"], "visible",new["hits"])
        passed &= new["aligned"] and new["visible"] and not old["aligned"]
    if args.output:
        args.output.mkdir(exist_ok=False)
        (args.output/"report.json").write_text(json.dumps(dict(scene=digest,passed=passed,views=results),
                                                          indent=2,allow_nan=False),encoding="utf8")
        if passed:
            (args.output/"aligned.json").write_text(json.dumps(aligned,indent=2,allow_nan=False),encoding="utf8")
    if not passed:
        raise SystemExit("Review each rejected view before using it for comparison")


if __name__ == "__main__":
    main()
