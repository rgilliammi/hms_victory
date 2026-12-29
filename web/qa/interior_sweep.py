"""Compare deterministic sweeps with and without the sea. Requires NumPy and Pillow."""
import json
import sys
from pathlib import Path
import numpy as np
from PIL import Image


def read(folder, name):
    with Image.open(folder / (name + ".jpg")) as im:
        return np.asarray(im.convert("L"), dtype=np.int16)


def compare(wet, dry):
    a, b = [json.loads((d / "report.json").read_text()) for d in (wet, dry)]
    assert a["device"] == b["device"] and not a["errors"] and not b["errors"]
    assert not a.get("hidden") and b["hidden"]
    rows = []
    assert len(a["records"]) == len(b["records"]) == 960
    for first, second in zip(a["records"], b["records"]):
        name = first["id"]
        for k in ("id", "deck", "x", "y", "z", "pitch", "yaw"):
            assert first[k] == second[k], (name, k)
        assert not second["visible"]
        assert first["visible"] == (first["deck"] not in ("ORL", "HOLD"))
        camera_match = np.allclose(first["camera"], second["camera"], atol=1e-5, rtol=0)
        image = read(wet, name)
        delta = image - read(dry, name)
        # A delayed swap chain may hand back the previous frame. Exclude
        # global scene motion from all local point and floor measurements.
        aligned = bool(camera_match and np.mean(np.abs(delta) > 20) < (0.04 if first["visible"] else 0.001))
        if name == "lowerR15":
            assert aligned and np.sum(np.abs(delta[165:245, 385:470]) > 40) > 100, "Check the open gunport control"
            # One-frame halo beside the rope, well away from the ports.
            assert image[260:275, 500:515].mean() < 140, "Flash beside the mess table"
        if not aligned:
            rows.append(dict(id=name, aligned=False))
            continue
        # Exclude the one-pixel border. Look for isolated bright centres
        # surrounded by dark pixels, separately from broad port openings.
        c = image[1:-1, 1:-1]
        n = np.maximum.reduce([
            image[1:-1, :-2], image[1:-1, 2:], image[:-2, 1:-1], image[2:, 1:-1]
        ])
        peaks = (c - n > 45) & (n < 85)
        y, x = np.unravel_index(delta.argmax(), delta.shape)
        rows.append(dict(
            id=name, aligned=True, peak=int(delta.max()), x=int(x), y=int(y),
            floor=int(np.sum(delta[405:] > 40)),
            changed=int(np.sum(np.abs(delta) > 40)),
            specks=int(peaks.sum()),
            seaSpecks=int(np.sum(peaks & (delta[1:-1, 1:-1] > 40))),
        ))
    assert sum(r["aligned"] for r in rows) >= 900, "Too many mismatched captures"
    return rows


if __name__ == "__main__":
    result = compare(*map(Path, sys.argv[1:]))
    print(json.dumps(result))
    suspects = [r["id"] for r in result if r["aligned"] and (r["floor"] or r["seaSpecks"])]
    if suspects:
        sys.exit("Review possible sea flashes in " + ", ".join(suspects))
