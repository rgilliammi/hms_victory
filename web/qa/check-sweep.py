"""Estimate how many slow camera jumps a 10% test budget would find.

Usage: python -B qa/check-sweep.py path/to/Atlas/samples.json
Only predicted geometry is available without rendering. Measured geometry
and draw counts are diagnostic comparisons. No smooth playback inference.
"""
import json
import sys
from pathlib import Path

import numpy as np


def score(rows, labels, fields):
    x = np.array([[1] + [v[k] for k in fields] for v in rows])
    y = np.array([v['ms'] for v in rows])
    assert np.all(np.isfinite(x)) and np.all(y > 0)
    estimates = np.empty_like(y)
    hits = budget = 0
    for fold in np.unique(labels):
        test = labels == fold
        fit = np.linalg.lstsq(x[~test], y[~test], rcond=None)[0]
        estimates[test] = x[test] @ fit
        count = int(np.ceil(test.sum() / 10))
        actual = set(y[test].argsort()[-count:])
        selected = set(estimates[test].argsort()[-count:])
        hits += len(actual & selected)
        budget += count
    error = np.mean(np.abs(y - estimates))
    print(f"{'+'.join(fields):36} {error:.2f} ms MAE   {hits}/{budget} found ({hits/budget:.1%})")


def main(path):
    data = json.loads(Path(path).read_text(encoding='utf-8'))
    # The map proxy uses one pitch. Do not mix in the other elevations.
    walk = [r for r in data['walk'] if r['pitch'] == -0.12]
    orbit = data['orbit']
    decks = np.array([r['deck'] for r in walk])
    # 24 azimuths, held out in contiguous groups of four across all lenses.
    arcs = np.array([round(12*r['yaw']/np.pi) % 24 // 4 for r in orbit])
    assert len(set(decks)) > 1 and len(set(arcs)) == 6
    print(len(walk), 'walking jumps, leave one deck out')
    score(walk, decks, ['predicted'])
    score(walk, decks, ['tri'])
    score(walk, decks, ['tri', 'calls'])
    print(len(orbit), 'orbit jumps, leave one arc out')
    score(orbit, arcs, ['tri'])
    score(orbit, arcs, ['tri', 'calls'])
    score(orbit, arcs, ['tri', 'calls', 'distance', 'fov', 'pitch'])


if __name__ == '__main__':
    main(sys.argv[1])
