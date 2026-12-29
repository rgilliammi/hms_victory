"""Compare production walkthroughs. Requires Pillow and NumPy."""
from pathlib import Path
import json
import sys

import numpy as np
from PIL import Image


def frame(folder, name, i):
    with Image.open(folder / f"{name}{i:03}.jpg") as im:
        assert im.size == (960, 540)
        return np.asarray(im.convert("L"), dtype=np.int16)


def verify(before, after, isolated):
    records = [json.loads((d / "poses.json").read_text()) for d in (before, after, isolated)]
    reference = records[0]
    assert records[2]["isolate"] and not records[1].get("isolate")
    for record in records:
        assert record["views"] == reference["views"] and record["device"] == reference["device"]
        for name in [*reference["views"], "water", "rigging"]:
            poses = np.asarray(record["poses"][name])
            assert poses.shape == (1 if name in reference["views"] else 96, 9)
            np.testing.assert_allclose(poses, reference["poses"][name], atol=1e-5, rtol=0)

    # The bottom strip stays on interior boards, casks and carriages throughout
    # this pan. Keep a separate positive control where the ports cross the view.
    for name in ("water", "rigging"):
        delta, covered, hidden, peaks = [], [], [], []
        for i in range(96):
            a, b, off = [frame(d, name, i) for d in (before, after, isolated)]
            delta.append(np.mean(np.abs(a-b)))
            if name == "water":
                peaks.append(np.max(np.abs((b-off)[420:])))
                hidden.append(np.sum(np.abs((b-off)[170:330]) > 40))
            else:
                covered.append([np.sum(np.abs((v-off)[:260])>24) for v in (a,b)])
        print(name, "mean absolute luma change", round(np.mean(delta), 3))
        if name == "water":
            print("peak floor difference", max(peaks), "peak port pixel count", max(hidden))
            assert max(hidden) > 50, "Sea control did not alter visible water"
            assert max(peaks) < 60, "Check for bright water below the gun ports"
        else:
            old, new = np.mean(covered, axis=0)
            print("high contrast rig pixels", round(old), round(new))
            assert new > 100, "Rig vanished"
            assert new < old, "Expanded lines still dominate the sky"


if __name__ == "__main__":
    verify(*map(Path, sys.argv[1:]))
