"""Regenerate README WebP frames from external JPEG masters with libwebp."""
import argparse
import hashlib
import re
import subprocess
import tempfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
# Approved, already watermarked JPEG masters for the wake gallery.
# Review the visible mark before adding a replacement master and its hash.
approved = {
    "battery": "f514521face1b5aab670d2cb55ae7de218f82b42cbe928515eb5e0fd49d9a602",
    "cabin": "0c45ae05eccbc6f7f3f878a5b319d060d3d8d7829be2b3ca3c86204287b68258",
    "galleries": "f16937ea3d7a9d83b2599bbe7b62e8372e24366eabfd188e096dcc660bb9fbd2",
    "helm": "7aaace8097e04355f5ba4aea86b3a2dbc14ac72cd3d206472dd666e1d22b9052",
    "orlop": "ae8c3c9c71c1c0357eb749b6810c8d32ddbae80ffae5f788da799405841efba9",
    "poop": "947a93463c8294a6d28d7fc0a806b629870788743de03c68ae8db4336c1c39ba",
}
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("archive", type=Path, help="external folder containing docs/images/*.jpg")
parser.add_argument("--apply", action="store_true", help="replace the WebP files after verification")
args = parser.parse_args()
archive = args.archive.resolve()
if archive.is_relative_to(root):
    parser.error("Choose a folder outside the checkout")
text = (root / "README.md").read_text(encoding="utf-8")
frames = sorted(set(re.findall(r'docs/images/[\w-]+\.webp', text)))
for frame in frames:
    master = (archive / frame).with_suffix(".jpg")
    if not master.is_file():
        parser.error(f"Missing original: {master.name}")
    digest = hashlib.sha256(master.read_bytes()).hexdigest()
    if digest != approved.get(master.stem):
        parser.error(f"{master.name}: expected the watermarked master for the wake gallery")
    print(digest, master.name)

if args.apply:
    with tempfile.TemporaryDirectory(dir=root / "docs/images") as scratch:
        for frame in frames:
            master = (archive / frame).with_suffix(".jpg")
            temp = Path(scratch) / Path(frame).name
            subprocess.run(["cwebp", "-quiet", "-mt", "-m", "6", "-sharp_yuv", "-q", "82", master, "-o", temp], check=True)
            subprocess.run(["dwebp", temp, "-quiet", "-ppm", "-o", temp.with_suffix(".ppm")], check=True)
        for frame in frames:
            (Path(scratch) / Path(frame).name).replace(root / frame)
