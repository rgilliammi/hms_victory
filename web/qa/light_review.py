"""Check real frame landmarks and list lighting discrepancies against locked Cycles shots.

Measure original, unedited captures. Downsampling is for statistics only. A percentage
of views with smaller errors is descriptive and cannot approve an asset or a camera.
"""
import argparse
from hashlib import sha256
import json
from pathlib import Path

import numpy as np
from PIL import Image


def frame(path, digest):
    if sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError(f'Changed plate {path}')
    with Image.open(path) as src:
        if src.width * 9 != src.height * 16:
            raise ValueError(f'Unexpected aspect ratio {path}')
        return src.convert('L')


def landmarks(key, grey):
    """Probe the paper, the independent glass stem and the wall behind the writing desk."""
    if key not in ('ChartLight_meridian', 'Below_lights'):
        return {}
    pixels = np.asarray(grey, dtype=np.int16)
    h, w = pixels.shape

    def cut(x, y, r, b):
        # Coordinates in a 720 by 405 proof of the original frame.
        return pixels[int(y*h/405):int(b*h/405), int(x*w/720):int(r*w/720)]

    if key == 'Below_lights':
        wall = cut(31, 3, 116, 26)
        return dict(white_sliver=float((wall > 198).mean()))
    lit, shade = cut(280, 282, 318, 304), cut(419, 300, 490, 363)
    # A stem a few pixels across should carry a glint along its length.
    # The exact width and continuity vary with Cycles depth of field.
    mid, high = np.quantile(cut(339, 154, 348, 176), [.50, .99], axis=1)
    return dict(paper_sun=float(np.median(lit)), paper_shade=float(np.median(shade)),
                stem=float(np.mean(high - mid > 33)))


def details(observations):
    return dict(wall=observations['white_sliver'] < .002,
                shadow=observations['paper_sun'] - observations['paper_shade'] > 65,
                stem=observations['stem'] >= .20)


def review(root, old, new):
    def rows(folder):
        r = json.loads((root / folder / 'report.json').read_bytes())
        return {x['name']: x for x in r['results']}

    before, after, fronts = rows(old), rows(new), rows('SphereFronts')
    if set(before) != set(after) or len(before) != 84:
        raise ValueError('Expected the original set of 84 camera records')
    tests = {k: {} for k in ('before', 'after', 'cycles')}
    numbers = {}
    for key, item in before.items():
        other = after[key]
        shot = item['source']
        if (shot != other['source'] or item['weather'] != other['weather']
                or not np.allclose(item['world'], other['world'], atol=1e-6, rtol=0)
                or abs(item['fov'] - other['fov']) > 1e-6):
            raise ValueError(f'Camera or lighting changed for {key}')
        reference = ((root / 'SphereFronts' / (key+'.jpg'), fronts[key]['sha256'])
                     if shot['pitch'] is not None else
                     (root / shot['folder'] / (shot['key']+'.png'), shot['sha256']))
        tiles = {}
        for build, (filename, digest) in {
            'before': (root / old / (key+'.jpg'), item['sha256']),
            'after': (root / new / (key+'.jpg'), other['sha256']),
            'cycles': reference,
        }.items():
            with frame(filename, digest) as img:
                tests[build].update(landmarks(key, img))
                # Compare broad light placement, without registering or recolouring.
                tiles[build] = np.asarray(img.resize((64, 36), Image.Resampling.BOX), dtype=float)
        numbers[key] = {s: round(float(np.abs(tiles[s] - tiles['cycles']).mean()), 3)
                        for s in ('before', 'after')}
    verdict = {name: details(x) for name, x in tests.items()}
    averages = {s: round(float(np.mean([d[s] for d in numbers.values()])), 3)
                for s in ('before', 'after')}
    return dict(landmarks=tests, checks=verdict, views=numbers, mean=averages,
                closer=sum(v['after'] < v['before'] for v in numbers.values()))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--before', default='LiveDesktop')
    parser.add_argument('--after', default='AfterDesktop')
    parser.add_argument('--json', action='store_true')
    args = parser.parse_args()
    result = review(args.root, args.before, args.after)
    if args.json:
        print(json.dumps(result, allow_nan=False))
    else:
        for name, fields in result['landmarks'].items():
            print(name, fields, result['checks'][name])
        print('Display luma MAE', result['mean'], result['closer'], 'closer out of 84 views')
        for key, row in sorted(result['views'].items(), key=lambda item:
                               item[1]['before']-item[1]['after'])[:8]:
            print(key, row)
    if not all(result['checks']['after'].values()) or not all(result['checks']['cycles'].values()):
        raise SystemExit('Inspect failed landmarks at full resolution')
