"""Catch interrupted dark strokes on the clear chase in fixed studio views."""
import sys
from pathlib import Path
import numpy as np
from PIL import Image


def suspect_rows(pixels):
    # Compare to both immediate flanks. Continuous dark iron is allowed.
    a = pixels.astype(float)
    middle = a[:, 2:-2]
    stroke = (middle < 12) & (np.minimum(a[:, 4:], a[:, :-4]) - middle > 18)
    return int(stroke.any(axis=1).sum())


def inspect(folder):
    failed = []
    for name in ('gun.jpg', 'gun-rake.jpg'):
        with Image.open(folder / name) as photo:
            if photo.size != (2400, 1600):
                raise ValueError('Expected a 3 by 2 studio sheet at 800 pixels per angle')
            data = np.asarray(photo.convert('L'))
        # Both profiles between the trunnions and forward moulding. Retune
        # these boxes if the camera, subject bounds or panel layout changes.
        for start in (990, 1980):
            patch = data[315:351, start:start + 160]
            count = suspect_rows(patch)
            print(name, start, count, 'rows with potential dropouts')
            if count >= 4 or np.ptp(patch) < 5:
                failed.append((name, start))
    return failed


if __name__ == '__main__':
    if sys.argv[1:] == ['--test']:
        patch = np.full((36, 160), 85, dtype=np.uint8)
        assert not suspect_rows(patch)
        patch[::3, 57] = 2
        assert suspect_rows(patch) == 12
        patch[:, :80] = 2
        assert not suspect_rows(patch)
    elif inspect(Path(sys.argv[1])):
        sys.exit('Inspect barrel lighting and geometry before acceptance.')
