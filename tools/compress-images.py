"""Regenerate README WebP frames from external JPEG masters with libwebp."""
import argparse
import hashlib
import re
import subprocess
import tempfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
# Approved, already watermarked JPEG masters from commit 6227590.
# Review the visible mark before adding a replacement master and its hash.
approved = {
    "battery": "4e99a1e587e2e06fb69309bdea9d9ba497d9369c05afce8ffbe1435b6b45021d",
    "cabin": "65c4898d6df7acff3a9ed990c0e95c0fce1ec09485133325a55d5038bf51fe99",
    "galleries": "34c8d32f65cf0c3cfd876918118386ee01777b3a91e33ad5c8b7829425b28423",
    "helm": "f7d25dbcac1e092c9b3dc60b24f3dc8992b3c671f24251427d20f368563d2bac",
    "orlop": "77cb2144e379f6481cd1450e9a84c72d7dccc815dfc41768f77611a1b7b7265e",
    "poop": "c5a5f3097bbe342a670a5352b96f30c93debeb39f675847b3eaf6e802fb7aa63",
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
        parser.error(f"{master.name}: expected the watermarked master from 6227590")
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
