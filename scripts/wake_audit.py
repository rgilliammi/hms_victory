"""Compare matched calm-tow or normal-sailing PNG studies from web/qa/underway.mjs.

Requires NumPy and OpenCV. Prints JSON to stdout. Values describe the rendered
image at this framing and exposure, not physical wake width or bubble size.
"""
import argparse
import json
from pathlib import Path

import cv2
import numpy as np


def read(folder, name):
    path = folder / (name + '.png')
    frame = cv2.imread(str(path))
    if frame is None or frame.shape != (1440, 2560, 3):
        raise ValueError(f'Expected 2560 x 1440 at {path}')
    return frame @ np.array([.0722, .7152, .2126], dtype='f')


def repetition(a):
    """Peak high-pass autocorrelation outside the central 32 pixel radius."""
    h, w = a.shape
    a = a - cv2.GaussianBlur(a, (0, 0), 10)
    power = np.mean(a*a)
    if power < 1e-6:
        raise ValueError('No visible texture in sample')
    # Zero padding avoids false correlations between opposite crop borders.
    f = np.fft.rfft2(a, s=(2*h, 2*w), axes=(0, 1))
    q = np.fft.irfft2(abs(f)**2, axes=(0, 1))
    q = np.roll(q, h, 0)[h-h//3:h+h//3, :w//2]
    y, x = np.indices(q.shape)
    y -= h//3
    q /= ((h-abs(y))*(w-x))*power
    q[x*x + y*y < 32**2] = 0
    i, j = np.unravel_index(np.argmax(q), q.shape)
    return dict(peak=round(float(q[i, j]), 4), dx=int(j), dy=int(i-h//3))


def patch(a):
    _, _, stats, _ = cv2.connectedComponentsWithStats((a > 170).astype('uint8'))
    return dict(brightPercent=round(100*float(np.mean(a > 180)), 3),
                largestBrightAreaPx=int(max(stats[1:, 4], default=0)),
                peak48=round(float(cv2.blur(a, (48, 48))[24:-24, 24:-24].max()), 2),
                nearWhitePx=int((a >= 250).sum()))


def trail(a):
    # Deskew the track. Estimate background from flanking bands and use
    # equivalent width to avoid counting a lone glint as the foam edge.
    y, x = np.indices((401, 1100))
    track = a[y + np.round(345 + x*.19).astype(int), x]
    bands = []
    for left in [20, 290, 560, 830]:
        profile = track[:, left:left+250].mean(axis=1)
        bg = np.mean(np.r_[profile[:45], profile[-45:]])
        excess = np.maximum(0, profile-bg-6)
        width = float(excess.sum())**2 / max(float(excess @ excess), 1e-6)
        bands.append(dict(left=left, widthPx=round(width, 1),
                          contrast=round(float(profile.max()-bg), 1)))
    return dict(bands=bands, repetition=repetition(track[145:255]))


def audit(folder):
    study = json.loads((folder / 'study.json').read_text(encoding='utf8'))
    shots = study['records']
    if study.get('tow'):
        if len(shots) != 9 or study['weather']['wind'] or study['weather']['swell']:
            raise ValueError('Expected a complete calm tow')
        result = {}
        # Avoid the hull, horizon and sky. Track both repetition and
        # contrast so flattening the reflection cannot count as success.
        for name, rows, cols in [('03-Bow', (880, 1150), (840, 1660)),
                                 ('07-Stern', (960, 1320), (1430, 2350))]:
            a = read(folder, name)[slice(*rows), slice(*cols)]
            result[name] = dict(repetition=repetition(a), contrast=round(float(a.std()), 3))
        return study, result
    if len(shots) != 15 or study['weather']['wind'] != 19:
        raise ValueError('Run the full normal-sailing camera sequence')
    result = {}
    for i in (2, 3, 7, 10, 11, 12, 13, 14, 15):
        name = shots[i-1]['name']
        a = read(folder, name)
        if i == 2:
            result[name] = trail(a)
        elif 'Bow' in name:
            result[name] = patch(a[725:958, 880:1610])
            if name == '03-Bow':
                # Dark planking above the water, fixed at the first bow camera.
                # Dense mist lifts the local mean. Fine spray leaves isolated glints.
                strip = a[800:840, 916:1550]
                result[name]['spray'] = dict(
                    peakMean16=round(float(cv2.blur(strip, (16, 16))[8:-8, 8:-8].max()), 2),
                    glints=int(np.sum(strip > 70)))
        elif 'Stern' in name:
            crop = a[970:1400, 1520:2480]
            result[name] = dict(**patch(crop), repetition=repetition(crop))
        else:
            raise ValueError('Unexpected camera order')
    return study, result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('before', type=Path)
    parser.add_argument('after', type=Path)
    args = parser.parse_args()
    old, before = audit(args.before)
    new, after = audit(args.after)
    if old['weather'] != new['weather'] or old['samples'] != new['samples']:
        raise ValueError('Weather or sampling changed')
    for a, b in zip(old['records'], new['records']):
        if any(a[k] != b[k] for k in ('name', 'pos', 'target', 'fov')) or abs(a['time']-b['time']) > 1e-5:
            raise ValueError('Camera or time changed')
    print(json.dumps(dict(before=before, after=after), indent=2))
