"""Measure the bow and the switched lanterns in locked portfolio exposures."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image


def shots(folder):
    m = json.loads((folder / 'report.json').read_text(encoding='utf8'))
    if m['mode'] != 'standard' or not m['watch'] or m['sky'] != 'full':
        raise ValueError('Expected standard, underway, full sky and a standing watch')
    return {r['name']: r for r in m['results']}


def read(folder, name, digest):
    path = folder / (name + '.jpg')
    if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError('Stale image ' + name)
    with Image.open(path) as photo:
        if photo.size != (3840, 2160):
            raise ValueError('Use the UHD plate, before any resizing or crops')
        return np.array(photo.convert('RGB'), dtype=np.int16)


def same_view(a, b):
    if any(a[k] != b[k] for k in ('weather', 'buffer', 'fov')) or (
        abs(a['elapsed'] - b['elapsed']) > .00001
        or not np.allclose(a['world'], b['world'], rtol=0, atol=.000001)
    ):
        raise ValueError('View, lighting or time changed between builds')


def lamps(on, off, fixtures):
    """Count warm pixels close to the projected flame which go dark with the switch."""
    result = {}
    for point in fixtures:
        station = point['p'][0]
        if station not in (12.4, .6):
            continue
        x, y = np.rint(np.array(point['uv']) * [3840, 2160]).astype(int)
        if not (12 < x < 3828 and 12 < y < 2148):
            raise ValueError('Expected both fixtures in the field of view')
        crop = np.s_[y-12:y+13, x-12:x+13]
        red, green, blue = on[crop].transpose(2, 0, 1)
        rise = red - off[crop][:, :, 0]
        warm = (red > 145) & (green > 54) & (red-blue > 38) & (rise > 60)
        result[str(station)] = dict(pixel=[int(x), int(y)], warm=int(warm.sum()),
                                    peak=int(rise.max()))
    if len(result) != 2:
        raise ValueError('Missing lantern projection')
    return result


def bow(photo):
    # The lower mouldings, clear of the sail, open sky, deck and watch lamps.
    # Test spatial extent too, so an isolated highlight remains acceptable.
    region = photo[int(.825*2160):int(.881*2160), int(.554*3840):int(.620*3840)]
    red, _, blue = region.transpose(2, 0, 1)
    warm = (red > 65) & (red-blue > 22)
    return dict(pixels=int(warm.sum()), span=int(warm.any(axis=0).sum()))


def examine(folder, original, projected):
    m = shots(folder)
    results, checks = {}, {}
    for name in ('lunar', 'moonwake', 'nightsea'):
        rec = m[name]
        same_view(rec, original[name])
        dark = rec['unlit']
        if (abs(dark['exposure']/rec['exposure']-1) > .003
                or abs(dark['t']-rec['elapsed']) > 1e-5
                or not np.allclose(dark['world'], rec['world'], rtol=0, atol=.000001)):
            raise ValueError('Camera, exposure or animation changed with the switch')
        on = read(folder, name, rec['sha256'])
        off = read(folder, name+'-unlit', dark['sha256'])
        # Reprojected targets also locate the missing fittings in the earlier build.
        points = lamps(on, off, projected[name]['fixturePixels'])
        results[name] = dict(lights=points, exposure=rec['exposure'],
                             sha256=rec['sha256'], unlit=dark['sha256'])
        for station, light in points.items():
            # The fore lantern is hidden behind canvas from the other bearings.
            if name == 'moonwake' or station == '0.6':
                checks[name+' light at '+station] = light['warm'] >= 26 and light['peak'] >= 105
        if name == 'lunar':
            for label, image in [('bow', on), ('bow_off', off)]:
                sample = results[name][label] = bow(image)
                checks[label] = sample['span'] < 28 and sample['pixels'] < 88
    return dict(measurements=results, checks=checks)


def compare(before, after):
    old, now = shots(before), shots(after)
    previous = examine(before, old, now)
    new = examine(after, old, now)
    if previous['checks']['bow'] or previous['checks']['lunar light at 0.6']:
        raise ValueError('Negative control no longer reproduces both missed defects')
    return {'previous': previous, 'current': new}


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('before', type=Path)
    cli.add_argument('after', type=Path)
    args = cli.parse_args()
    outcome = compare(args.before, args.after)
    print(json.dumps(outcome, indent=2))
    if not all(outcome['current']['checks'].values()):
        raise SystemExit(1)
