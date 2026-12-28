"""Bake the editable Material Maker graph into one packed, linear texture."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess

import numpy as np
from PIL import Image


def publish(graph):
    """Keep the artist graph free of paths and automatic writes."""
    if any(n["type"] == "autoexport" for n in graph["nodes"]):
        raise ValueError("Expected a clean source graph")
    links = graph["connections"]
    pins = {l["to_port"]: l["from"] for l in links if l["to"] == "Material"}
    if set(pins) != {0, 2, 4, 6}:
        raise ValueError("Expected pigment, roughness, OpenGL normal and height")
    size = next(n["parameters"]["size"] for n in graph["nodes"] if n["name"] == "Material")

    def node(name, kind, x, y, **params):
        graph["nodes"].append(dict(name=name, type=kind, node_position=dict(x=x, y=y), parameters=params))

    def wire(source, dest, port=0):
        links.append({"from": source, "from_port": 0, "to": dest, "to_port": port})

    node("Packed", "combine", 1540, 1500)
    for port, source in enumerate(["Stain", pins[6], pins[2]]):
        wire(source, "Packed", port)
    for j, (channel, source) in enumerate([
        ("color", pins[0]), ("roughness", pins[2]), ("normal", pins[4]),
        ("height", pins[6]), ("brush", "Packed"),
    ]):
        name = "Save_" + channel
        node(name, "autoexport", 1820, j * 350, size=size, filename=channel + ".png")
        wire(source, name)
    return 2**size


def measure(folder, resolution):
    def read(channel):
        with Image.open(folder / (channel + ".png")) as im:
            if im.size != (resolution, resolution) or im.mode not in ("RGB", "RGBA"):
                raise ValueError("Invalid export for " + channel)
            return np.asarray(im)[:, :, :3]

    packed = read("brush")
    for i, name in enumerate(("stain", "height", "roughness")):
        component = packed[:, :, i]
        if not 8 < component.std() < 64:
            raise ValueError("Unexpected range for " + name)
        if i and not np.array_equal(component, read(name)[:, :, 0]):
            raise ValueError("Packing changed " + name)
    normal = read("normal").astype(np.float32) / 127.5 - 1
    if normal[:, :, 2].mean() < .8 or np.abs(np.linalg.norm(normal, axis=2)-1).max() > .017:
        raise ValueError("Expected a positive-Z, unit-length normal")
    if read("color")[:, :, 0].std() < 5:
        raise ValueError("Empty color map")
    return {
        "size": resolution,
        "packed_sha256": hashlib.sha256((folder / "brush.png").read_bytes()).hexdigest(),
        "rgb_mean": packed.mean((0, 1)).round(3).tolist(),
        "rgb_deviation": packed.std((0, 1)).round(3).tolist(),
    }


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("maker", type=Path, help="Material Maker 1.8 executable")
    cli.add_argument("folder", type=Path, help="Fresh directory outside the project")
    args = cli.parse_args()
    maker = args.maker.resolve(strict=True)
    out = args.folder.resolve()
    if out.is_relative_to(Path(__file__).resolve().parents[2]):
        cli.error("Choose an external bake directory")
    src = Path(__file__).with_suffix(".ptex")
    graph = json.loads(src.read_text(encoding="utf-8"))
    resolution = publish(graph)
    out.mkdir(parents=True, exist_ok=False)
    path = out / "publish.ptex"
    path.write_text(json.dumps(graph), encoding="utf-8")
    # The 1.8 command-line exporter can exit during compute-shader startup.
    # Use the normal graph engine with finite lifetime and Auto Export nodes.
    with (out / "export.txt").open("xb") as log:
        subprocess.run(
            [str(maker), "--no-splash", "--quit-after", "350", path.as_posix()],
            cwd=maker.parent, stdout=log, stderr=subprocess.STDOUT,
            creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0,
            startupinfo=hidden_window(), check=True, timeout=120,
        )
    report = measure(out, resolution)
    report["graph_sha256"] = hashlib.sha256(src.read_bytes()).hexdigest()
    (out / "report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(report)


def hidden_window():
    if os.name == "nt":
        info = subprocess.STARTUPINFO()
        info.dwFlags |= subprocess.STARTF_USESHOWWINDOW
        info.wShowWindow = subprocess.SW_HIDE
        return info
    return None


if __name__ == "__main__":
    main()
