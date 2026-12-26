"""Regenerate README WebP frames from external JPEG masters with libwebp."""
import argparse
import hashlib
import os
import re
import subprocess
import tempfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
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
    print(hashlib.sha256(master.read_bytes()).hexdigest(), master.name)

if args.apply:
    with tempfile.TemporaryDirectory(dir=root / "docs/images") as scratch:
        for frame in frames:
            master = (archive / frame).with_suffix(".jpg")
            temp = Path(scratch) / Path(frame).name
            subprocess.run(["cwebp", "-quiet", "-mt", "-m", "6", "-sharp_yuv", "-q", "88", master, "-o", temp], check=True)
            subprocess.run(["dwebp", temp, "-quiet", "-o", os.devnull], check=True)
        for frame in frames:
            (Path(scratch) / Path(frame).name).replace(root / frame)
