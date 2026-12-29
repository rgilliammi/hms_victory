"""Compare matched, unmodified 4K frames. Print local error for the audit."""
import json
import sys
from pathlib import Path
from hashlib import sha256
import numpy as np
from PIL import Image


def residual(a, b):
    if a.shape != b.shape or a.shape != (2160, 3840, 3):
        raise ValueError('Expected two RGB UHD frames')
    change = np.abs(a.astype(np.int16) - b).max(axis=2)
    tiles = change.reshape(135, 16, 240, 16).mean(axis=(1, 3))
    y, x = np.unravel_index(tiles.argmax(), tiles.shape)
    return dict(mean=float(change.mean()), worst=float(tiles[y, x]),
                x=int(x*16), y=int(y*16), changed=int((change > 20).sum()))


def plate(folder, entry):
    path = folder / entry['file']
    if sha256(path.read_bytes()).hexdigest() != entry['sha256']:
        raise ValueError(f'Changed frame {path}')
    with Image.open(path) as image:
        return np.asarray(image.convert('RGB'))


def review(before, after):
    def load(folder):
        return json.loads((folder / 'report.json').read_text())
    old, new = load(before), load(after)
    for field in ['device','viewport','mode','watch','chrome','lenses']:
        if old[field] != new[field]:
            raise ValueError(f'Changed {field}')
    result = {}
    for a,b in zip(old['results'], new['results'], strict=True):
        for field in ['name','pose','fov','weather','elapsed','buffer','world']:
            if a[field] != b[field]:
                raise ValueError(f'Changed {field} for {a["name"]}')
        result[a['name']] = residual(plate(before,a), plate(after,b))
    return result


if __name__ == '__main__':
    print(json.dumps(review(*map(Path,sys.argv[1:]))))
