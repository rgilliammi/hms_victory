"""Compare paired local bay runs. Requires Pillow and NumPy. Writes only HTML."""
from pathlib import Path
import argparse
import hashlib
import html
import json
import math
import re

import numpy as np
from PIL import Image


def read(folder):
    data = json.loads((folder / 'report.json').read_text(encoding='utf8'))
    rows = {}
    for r in data['reports']:
        key = r['mode'] + '-' + r['id']
        if key in rows or not re.fullmatch(r'(aboard|standard|reflection|temporal|cinema)-[a-z0-9]+', key):
            raise ValueError('Invalid or repeated view ' + key)
        path = folder / (key + '.jpg')
        if hashlib.sha256(path.read_bytes()).hexdigest() != r['sha256']:
            raise ValueError('Stale frame ' + key)
        rows[key] = r
    return data, rows


def pixels(path):
    with Image.open(path) as im:
        rgb = np.asarray(im.convert('RGB'), dtype=np.float32)
    if rgb.mean(axis=-1).std() < 5:
        raise ValueError('Blank capture ' + path.name)
    return rgb


def inspect(a, b):
    if a.shape != b.shape:
        raise ValueError('Different frame sizes')
    x, y = (im @ np.array([.213, .715, .072], np.float32) for im in (a, b))
    def edge(luma):
        return np.hypot(*np.gradient(luma))
    structure = abs(edge(x) - edge(y))
    colour = np.abs((a - x[..., None]) - (b - y[..., None])).mean(axis=-1)
    diff = abs(x-y) + structure + colour
    height, width = diff.shape
    tiles = diff.reshape(9, height // 9, 16, width // 16).mean(axis=(1, 3))
    y, x = np.unravel_index(tiles.argmax(), tiles.shape)
    return (int(x * width // 16), int(y * height // 9)), tiles.max(), structure.mean(), colour.mean()


def compare(root, first, second):
    src, before = read(root / first)
    dst, after = read(root / second)
    if any(src[k] != dst[k] for k in ('viewport', 'views', 'browser')) or before.keys() != after.keys():
        raise ValueError('Mismatched camera sets, browser or viewport')
    modes = {r['mode'] for r in before.values()}
    if modes == {'aboard'}:
        raise ValueError('Missing desktop run')
    expected = {mode + '-' + view[0] for mode in modes for view in src['views']}
    if before.keys() != expected or not before:
        raise ValueError('Incomplete run')
    yield """<!doctype html><meta charset="utf-8"><title>Victory · Middle battery</title>
<style>body{margin:auto;padding:3vw;background:#101d24;color:#f4e5c7;font:16px/1.5 system-ui;max-width:1600px}
h1,h2{font-family:Georgia,serif;font-weight:400}h1{font-size:42px}h2{margin-bottom:.2em}
div{display:grid;grid-template-columns:1fr 1fr;gap:12px}a{color:#f5c375}img{display:block;width:100%}
small{color:#aed2d5}section{border-top:1px solid #44565c;margin:30px 0}
@media(max-width:760px){div{grid-template-columns:1fr}}</style>
<small>HMS VICTORY &nbsp; / &nbsp; MIDDLE GUN DECK &nbsp; / &nbsp; PORT 09</small>
<h1>The working battery</h1>
<p>Select an image for full resolution. The coordinates locate the most changed tile, measured
from the upper left. Changes include lighting and movement. Frame intervals include display pacing.</p>"""
    for key in sorted(before, key=lambda k: (not k.startswith('standard'), 'breech' not in k, k)):
        a, b = before[key], after[key]
        if any(a[k] != b[k] for k in ('day', 'buffer', 'gun', 'quality', 'tick')) or any(
                not np.allclose(a[k], b[k], atol=1e-5, rtol=0) for k in ('mat', 'projection')):
            raise ValueError('Unmatched settings for ' + key)
        for name in ('actual','grade','ports','weather','sunlight','directSun'):
            if name in a and name in b and a[name] != b[name]:
                raise ValueError('Unmatched ' + name + ' for ' + key)
        if 'exposure' in a and 'exposure' in b and abs(a['exposure']-b['exposure']) > .04:
            raise ValueError('Unmatched exposure for ' + key)
        paths = [Path(folder) / (key + '.jpg') for folder in (first, second)]
        xy, delta, edges, chroma = inspect(*(pixels(root / p) for p in paths))
        growth = 100 * (b['triangles'] / a['triangles'] - 1)
        p95, now = [np.percentile(r['times'], 95) for r in (a, b)]
        if not math.isfinite(now + p95):
            raise ValueError('Invalid timings')
        print(f'{key:20} triangles {growth:+.2f}% draws {b["calls"]-a["calls"]:+} p95 {p95:.2f} -> {now:.2f} ms')
        yield f'<section><h2>{key.replace("-", " · ").title()}</h2><div>'
        for path, title in zip(paths, ['Original', 'Candidate']):
            url = html.escape(path.as_posix())
            yield f'<a href="{url}">{title}<img loading="lazy" alt="{title} {key}" src="{url}"></a>'
        yield (f'</div><small>Triangles {growth:+.2f}% · Draws {a["calls"]} → {b["calls"]} · '
               f'p95 {p95:.2f} → {now:.2f} ms · Mean edge change {edges:.2f} · Mean chroma change {chroma:.2f} · '
               f'Largest combined change {delta:.1f} at {xy}</small></section>')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('baseline', type=Path)
    parser.add_argument('candidate', type=Path)
    args = parser.parse_args()
    a, b = args.baseline.resolve(), args.candidate.resolve()
    if a.parent != b.parent or a == b or a.parent.is_relative_to(Path(__file__).resolve().parents[2]):
        parser.error('Use distinct sibling runs outside the checkout')
    page = '\n'.join(compare(a.parent, a.name, b.name))
    with (a.parent / (b.name + '.html')).open('x', encoding='utf8') as out:
        out.write(page)
