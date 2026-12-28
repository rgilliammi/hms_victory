"""Review fixed onboard crops from two bay.mjs --gallery runs. Requires Pillow, NumPy and Node."""
import argparse
import base64
import hashlib
from html import escape
from io import BytesIO
import json
import math
import os
from pathlib import Path
import subprocess
from urllib.parse import quote

import numpy as np
from PIL import Image


# Calibrated at 1672 x 941. Camera up.x, back.xyz and world position at t=8.
# Moving exterior cameras are deliberately excluded.
POSE = {
    'helm': (-.1676, .9238, .1655, .3453, 10.9359, 9.3983, 2.4667),
    'waist': (-.0693, .9255, .0875, -.3685, 35.3932, 9.3731, -4.0592),
    'poop': (-.1088, -.9914, -.1064, -.0757, -5.4411, 12.8729, 2.8736),
    'battery': (.2020, -.4877, .4167, -.7672, 27.2422, 4.5782, 4.6525),
    'galley': (-.1308, .8979, .1583, -.4108, 44.0947, 5.2302, 2.6158),
    'lgd': (-.0742, .9946, .0717, .0747, 35.8052, 2.5441, 3.1984),
    'cabin': (-.1661, .8303, .1755, .5289, -.8217, 7.9765, 3.9575),
    'orlop': (-.1434, .9870, .1410, .0767, 12.5202, -.0121, 1.7480),
    'hold': (.0303, .9988, -.0316, .0362, 29.4420, -4.4808, 1.2262),
}
LIGHTS = {
    'Fair': (840, 0, (-.59409, .56274, .57478)),
    'Raking': (960, -47, (-.49462, .28720, .82028)),
}
# Left, top, right, bottom in the source JPEG. Thin fittings include context.
SAMPLES = {
    'Wood': [
        ('helm', 'Weather deck', (80, 690, 560, 924)),
        ('helm', 'Binnacle joinery', (1110, 682, 1430, 882)),
        ('battery', 'Planks by the port', (984, 574, 1416, 814)),
        ('lgd', 'Lower deck', (388, 624, 852, 894)),
        ('hold', 'Cask head', (328, 436, 538, 628)),
        ('orlop', 'Drawer fronts', (1280, 620, 1490, 774)),
    ],
    'Iron': [
        ('battery', 'Gun barrel', (816, 248, 1090, 366)),
        ('galley', 'Stove and grate', (1416, 552, 1660, 834)),
        ('hold', 'Hoops and staves', (1240, 420, 1440, 592)),
    ],
    'Rope': [
        ('battery', 'Breeching', (776, 406, 970, 672)),
        ('lgd', 'Hatch rail line', (914, 652, 1012, 936)),
        ('waist', 'Boat lashing', (498, 482, 668, 776)),
        ('waist', 'Hammock netting', (1400, 312, 1650, 504)),
    ],
    'Paint': [
        ('waist', 'Green boat', (32, 640, 370, 796)),
        ('lgd', 'White beam', (402, 224, 900, 324)),
        ('orlop', 'Blue partition', (12, 164, 316, 312)),
    ],
    'Brass and copper': [
        ('helm', 'Binnacle hood', (1400, 474, 1672, 660)),
        ('galley', 'Copper pot', (170, 724, 342, 868)),
    ],
    'Textiles': [
        ('poop', 'Sail seams', (1020, 8, 1240, 208)),
        ('cabin', 'Rug', (266, 672, 594, 856)),
    ],
    'Glass': [
        ('cabin', 'Stern lights', (166, 160, 624, 338)),
        ('orlop', 'Lantern', (782, 66, 854, 242)),
    ],
}


def read_run(folder, lighting):
    data = json.loads((folder / 'report.json').read_text(encoding='utf8'))
    if data['viewport'] != {'width': 1672, 'height': 941}:
        raise ValueError(f'Wrong viewport in {folder}')
    time, offset, direction = LIGHTS[lighting]
    shots, crops = {}, {}
    for shot in data['reports']:
        name = shot['id']
        if name not in POSE:
            continue
        label = f'{folder.name}/{name}'
        if name in shots:
            raise ValueError(f'Duplicate camera {label}')
        cam = shot['cam']
        if (len(cam) != 16 or not np.isfinite(cam).all() or shot['fov'] != 65
                or not math.isclose(shot['tick'], 8, abs_tol=.0001)
                or not np.allclose([cam[4], *cam[8:11], *cam[12:15]], POSE[name], atol=.0001, rtol=0)):
            raise ValueError(f'Recheck crop coordinates for {label}. Camera or tick changed')
        weather = shot['weather']
        if (weather['time'] != time or weather['sunOffset'] != offset
                or not np.allclose(shot['light'], direction, atol=.0001, rtol=0)):
            raise ValueError(f'Expected {lighting} light for {label}')
        if shot['mode'] != 'standard' or not 0 < shot['exposure'] < math.inf:
            raise ValueError(f'Invalid renderer or exposure in {label}')
        path = folder / (name + '.jpg')
        raw = path.read_bytes()
        digest = hashlib.sha256(raw).hexdigest()
        if digest != shot.get('sha256', digest):
            raise ValueError(f'Stale frame {label}')
        with Image.open(BytesIO(raw)) as image:
            if image.size != (1672, 941) or np.asarray(image.convert('L')).std() < 4:
                raise ValueError(f'Blank or resized frame {label}')
            for samples in SAMPLES.values():
                for view, title, box in samples:
                    if view == name:
                        crops[title] = image.crop(box).convert('RGB')
        shots[name] = {**shot, 'sha256': digest}
    missing = POSE.keys() - shots.keys()
    if missing:
        raise ValueError(f'Missing views in {folder}: {sorted(missing)}')
    return {'folder': folder.name, 'browser': data['browser'],
            'views': shots}, crops


def match(first, other, same_light):
    if first['browser'] != other['browser']:
        raise ValueError('Browser versions differ')
    for view, a in first['views'].items():
        b = other['views'][view]
        if not np.allclose(a['cam'], b['cam'], atol=.00001, rtol=0):
            raise ValueError(f'Camera mismatch at {view}')
        for key in ('grade', 'buffer'):
            if a[key] != b[key]:
                raise ValueError(f'Mismatched {key} at {view}')
        skip = set() if same_light else {'time', 'sunOffset'}
        if any(a['weather'].get(k) != b['weather'].get(k)
               for k in (a['weather'].keys() | b['weather'].keys()) - skip):
            raise ValueError(f'Weather mismatch at {view}')


def measure(image):
    rgb = np.asarray(image, dtype=np.float32)
    y = rgb @ np.array([.213, .715, .072], np.float32)
    low, median, high = np.percentile(y, [5, 50, 95])
    return dict(median=float(median), spread=float(high-low),
                edge=float(np.hypot(*np.gradient(y)).mean()),
                black=float(100 * (y <= 4).mean()), white=float(100 * (y >= 251).mean()))


def compare(before, after, old, new):
    delta = np.abs(np.asarray(before, dtype=float) - np.asarray(after, dtype=float))
    flags = []
    if new['edge'] < old['edge'] * .65 and old['edge'] - new['edge'] > 1:
        flags.append('detail loss')
    if new['spread'] < old['spread'] * .65 and old['spread'] - new['spread'] > 8:
        flags.append('contrast loss')
    for key in ('black', 'white'):
        if new[key] - old[key] > 3:
            flags.append(key + ' clipping')
    return dict(rgb_mae=float(delta.mean()), median_shift=new['median'] - old['median'], flags=flags)

STYLE = """
<style>
body{margin:auto;padding:3vw;max-width:1400px;background:#111b21;color:#f3e8d4;font:16px/1.5 system-ui}
h1,h2{font:normal 2rem Georgia,serif}h1{font-size:2.7rem}p{max-width:85ch}
a{color:#fac27b}nav a{display:inline-block;margin-right:1.3em}small,figcaption{color:#b1d2d3}
section{margin:3em 0}article{border-top:1px solid #415460;padding-bottom:1.5em}
.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1em}
figure{margin:0;font-size:14px}img{display:block;width:100%;height:200px;object-fit:contain;background:#0a1116}
strong{color:#ffac80}summary{cursor:pointer}figcaption{font-variant-numeric:tabular-nums}
@media(max-width:640px){.grid{grid-template-columns:1fr}}
</style>"""


def figure(path, out, image, header, metrics):
    buffer = BytesIO()
    image.save(buffer, format='PNG')
    src = base64.b64encode(buffer.getvalue()).decode('ascii')
    link = quote(Path(os.path.relpath(path, out)).as_posix())
    return (f'<figure>{header}<a href="{link}"><img alt="{header}" src="data:image/png;base64,{src}"></a>'
            f'<figcaption>Median {metrics["median"]:.0f} · spread {metrics["spread"]:.0f} · '
            f'edge {metrics["edge"]:.2f} · black {metrics["black"]:.1f}% · white {metrics["white"]:.1f}%'
            '</figcaption></figure>')


def review(current, baseline, out):
    runs = {'Candidate': current}
    if baseline:
        runs = {'Baseline': baseline, **runs}
    crops, sources = {}, {}
    for role, folders in runs.items():
        sources[role] = {}
        for light, folder in zip(LIGHTS, folders):
            meta, images = read_run(folder, light)
            sources[role][light] = meta
            crops[role, light] = images
            if light == 'Raking':
                match(sources[role]['Fair'], meta, False)
            if role == 'Candidate' and baseline:
                match(sources['Baseline'][light], meta, True)

    rows, sections, changed, alerts = [], [], set(), []
    for i, (family, samples) in enumerate(SAMPLES.items()):
        views = ', '.join(sorted({s[0] for s in samples}))
        sections.append(f'<section id="f{i}"><h2>{family}</h2><p>Sampled views · {views}</p>')
        for view, title, box in samples:
            row = dict(family=family, view=view, title=title, box=box, metrics={}, changes={})
            rows.append(row)
            sections.append(f'<article id="s{len(rows)}"><h3>{title} · {view}</h3>'
                            f'<small>Source rectangle {box}</small><div class="grid">')
            for role, folders in runs.items():
                row['metrics'][role] = {}
                for light, folder in zip(LIGHTS, folders):
                    image = crops[role, light][title]
                    metrics = measure(image)
                    row['metrics'][role][light] = metrics
                    exposure = sources[role][light]['views'][view]['exposure']
                    header = f'{role} · {light} · exposure {exposure:.3f}'
                    sections.append(figure(folder / (view + '.jpg'), out, image, header, metrics))
            sections.append('</div>')
            if baseline:
                for light in LIGHTS:
                    diff = compare(crops['Baseline', light][title], crops['Candidate', light][title],
                                   row['metrics']['Baseline'][light], row['metrics']['Candidate'][light])
                    row['changes'][light] = diff
                    old = sources['Baseline'][light]['views'][view]['exposure']
                    new = sources['Candidate'][light]['views'][view]['exposure']
                    if abs(new / old - 1) > .05:
                        diff['flags'].append('exposure drift')
                    if diff['rgb_mae'] >= 2 or diff['flags']:
                        changed.add(view)
                    note = f'{light} · RGB error {diff["rgb_mae"]:.2f} · median shift {diff["median_shift"]:+.1f}'
                    if diff['flags']:
                        alerts.append(f'<a href="#s{len(rows)}">{title} ({light})</a>')
                        note += ' · <strong>' + ', '.join(diff['flags']) + '</strong>'
                    sections.append(f'<div>{note}</div>')
            sections.append('</article>')
        sections.append('</section>')

    page = ['<!doctype html><html lang="en"><meta charset="utf-8">',
            '<meta name="viewport" content="width=device-width,initial-scale=1">',
            '<title>Victory · Material lab</title>', STYLE, '<body><small>HMS VICTORY / STANDARD / 1672 × 941</small>',
            '<h1>Installed materials</h1><nav>']
    page.extend(f'<a href="#f{i}">{name}</a>' for i, name in enumerate(SAMPLES))
    page.append('</nav><p>Fair at 14:00 · Raking at 16:00 with −47° sun rotation. '
                'Select a crop for its original frame. Narrow fittings include adjacent surfaces.</p>')
    for role, folders in runs.items():
        page.append(f'<div>{role} · {escape(folders[0].name)} / {escape(folders[1].name)}</div>')
    if baseline:
        page.append('<p>Affected views · ' + (', '.join(sorted(changed)) or 'none') + '</p>')
        page.append('<p>Review · ' + (', '.join(alerts) or 'no flags') + '</p>')
    else:
        page.append('<p>No baseline supplied. Only the lighting pair is shown.</p>')
    page.append('<details><summary>How to read this sheet</summary><p>Display luma runs from 0 to 255. '
                'Spread spans the 5th to 95th percentiles. Edge is mean gradient magnitude. '
                'Black and white count luma ≤4 and ≥251. Affected views have mean absolute RGB error '
                'of at least 2 in a crop under the same light or a review flag. Flags cover losses of more '
                'than 35% in edge or spread (minimum drops of 1 or 8), clipping up by more than 3 percentage '
                'points or exposure drift above 5%. Check changes visually. Geometry, shadows, JPEG compression '
                'and exposure can all affect these measures.</p></details>')
    report = dict(sources=sources, samples=rows, affected_views=sorted(changed), flagged_pairs=len(alerts))
    return dict(page='\n'.join(page + sections + ['</body></html>']), report=report)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('fair', type=Path)
    parser.add_argument('raking', type=Path)
    parser.add_argument('output', type=Path, nargs='?', help='new capture folder outside the checkout')
    parser.add_argument('--baseline', nargs=2, type=Path, metavar=('OLD_FAIR', 'OLD_RAKING'))
    parser.add_argument('--strict', action='store_true', help='exit 1 after reporting possible regressions')
    parser.add_argument('--check', action='store_true', help='validate in memory without writing files')
    args = parser.parse_args()
    if args.check == bool(args.output):
        parser.error('Specify either a new output directory or --check')
    if args.strict and not args.baseline:
        parser.error('--strict requires --baseline')
    try:
        result = review((args.fair, args.raking), args.baseline, args.output or Path.cwd())
        payload = json.dumps(result, allow_nan=False).encode()
    except (OSError, ValueError, KeyError, TypeError) as exc:
        parser.error(str(exc))
    if args.output:
        writer = Path(__file__).with_suffix('.mjs')
        subprocess.run(['node', str(writer), str(args.output)], input=payload, check=True)
        print(args.output / 'index.html')
    report = result['report']
    print(f'{len(report["samples"])} crops per light across {len(POSE)} views')
    if args.baseline:
        print('Affected views:', ', '.join(report['affected_views']) or 'none')
        print('Flagged pairs:', report['flagged_pairs'])
        for row in report['samples']:
            for light, change in row['changes'].items():
                if change['flags']:
                    print(row['view'], row['title'], light, ', '.join(change['flags']))
        if args.strict and report['flagged_pairs']:
            raise SystemExit(1)


if __name__ == '__main__':
    main()
