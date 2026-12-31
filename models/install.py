"""Put a reviewed miniature and Quick Look model into the viewer.

python models/install.py "$OUT/mobile"

Records which ship they were made from. web/qa/exports-test.mjs fails when the
ship changes without new exports.
"""
import hashlib
import json
from pathlib import Path
import shutil
import sys

ROOT = Path(__file__).resolve().parents[1]
MATERIALS = ROOT / "web/src/materials"


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    ship = digest(MATERIALS / "walkship.bin")
    if (folder / "ship.txt").read_text().strip() != ship:
        raise SystemExit("These exports come from another version of the ship. Run the export again.")
    record = {"walkship.bin": ship}
    for name in ("roadstead.bin", "victory.usdz"):
        shutil.copyfile(folder / name, MATERIALS / name)
        record[name] = digest(MATERIALS / name)
    (ROOT / "models/exports.json").write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8", newline="\n")
    print("Installed", *record)
