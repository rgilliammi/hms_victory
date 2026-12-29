"""Regenerate README WebP frames from external JPEG masters with ImageMagick."""
import argparse
import hashlib
import re
import subprocess
import tempfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
# Approved, already watermarked JPEG masters for the refit gallery.
# Review the visible mark before adding a replacement master and its hash.
approved = {
    "battery": "dcb237b06e09ff643a0044b88282876db017b24a25747d43968e8aed67df0eca",
    "cabin": "eba9035cd416b5a8b7cd8b6e35b59a5edf5bce77cd58fc6e06777ef540bac30e",
    "dining": "9d04477ec2ffefaadbe4322742ad4936875da49d7220c89c565a24e1b5855654",
    "dresser": "c285fb51a93152561379888f45bea462c7414955b9f7a350fa4572db1e9285e3",
    "galleries": "da75d14a5373a7ceaeaffee4c9c181a4a074af823bb3dd7f6966c73052d2eccd",
    "helm": "756ea0b1ea83ead9aa824090f0e656f31729ef0a4e17717d60e6521f65749d99",
    "orlop": "ff1103bb8b4c4c08a857f73755a624a24ed8dff452f1bf3a38c64321ea111f77",
    "poop": "5e9e4e897ec9da509fd7c8dba0aea26e2cf2ac3de92c88d54bf3b58f3daf6877",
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
        parser.error(f"{master.name}: expected the watermarked master for the refit gallery")
    print(digest, master.name)

if args.apply:
    with tempfile.TemporaryDirectory(dir=root / "docs/images") as scratch:
        for frame in frames:
            master = (archive / frame).with_suffix(".jpg")
            temp = Path(scratch) / Path(frame).name
            subprocess.run(["magick", master, "-strip", "-quality", "82",
                            "-define", "webp:method=6", "-define", "webp:use-sharp-yuv=true", temp], check=True)
            size = subprocess.check_output(["magick", temp, "-format", "%wx%h", "info:"], text=True)
            if size != "2560x1440":
                raise ValueError(f"Unexpected gallery size {size} for {frame}")
        for frame in frames:
            (Path(scratch) / Path(frame).name).replace(root / frame)
