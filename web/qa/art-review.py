"""Create independent Victory art reviews and score them against current captures."""
import argparse
import hashlib
import json
import os
import re
import sys
import tempfile
import unicodedata
import unittest
from html import escape
from pathlib import Path
from urllib.parse import quote


RUBRIC = {
    'historical': {'history': 20},
    'art': {'shape': 15, 'material': 20, 'light': 10},
    'technical': {'assembly': 20, 'installed': 10, 'performance': 5},
}
THRESHOLD = 85
IMAGES = {'.jpg', '.jpeg', '.png', '.webp'}
HEADER = '<!doctype html><!-- Victory art review v1 -->'
ERRORS = (OSError, ValueError, TypeError, KeyError)


def require(condition, message):
    if not condition:
        raise ValueError(message)


def unique(pairs):
    obj = dict(pairs)
    require(len(obj) == len(pairs), 'duplicate JSON key')
    return obj


def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'), object_pairs_hook=unique)


def write(path, data):
    with path.open('x', encoding='utf-8') as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
        f.write('\n')


def evidence(root, name):
    require(isinstance(name, str) and not Path(name).anchor and '..' not in Path(name).parts,
            'use a relative capture path')
    path = root / name
    require(path.resolve().is_relative_to(root) and path.suffix.lower() in IMAGES,
            f'invalid capture path {name}')
    return path


def discover(root, selection):
    require(root.is_dir(), 'capture folder missing')
    assets = {}

    def add(asset, name):
        require(isinstance(asset, str) and re.fullmatch(r'[a-zA-Z0-9_@-][a-zA-Z0-9_.@-]*', asset),
                f'unsafe asset ID {asset!r}')
        path = evidence(root, name).relative_to(root).as_posix()
        files = assets.setdefault(asset, [])
        require(path not in files, f'duplicate capture for {asset}')
        files.append(path)

    manifest = root / 'manifest.json'
    if selection:
        for item in selection:
            asset, sep, name = item.partition('=')
            require(sep, 'expected ID=FILE')
            add(asset, name)
    elif manifest.is_file():
        require(manifest.resolve().is_relative_to(root), 'external manifest')
        data = read(manifest)
        if isinstance(data, list):  # studio.mjs
            for row in data:
                add(row['id'], row['id'] + '.jpg')
                rake = row['id'] + '-rake.jpg'
                if (root / rake).exists():
                    add(row['id'], rake)
        else:  # props.mjs
            for sheet in data['sheets']:
                for row in sheet['items']:
                    add(row['id'], sheet['file'])
    else:
        for path in sorted(root.iterdir()):
            if path.suffix.lower() in IMAGES and path.is_file():
                add(path.stem, path.name)
    require(assets, 'no captures selected')
    require(len({a.casefold() for a in assets}) == len(assets), 'ambiguous asset IDs')
    return assets


def fingerprint(root, asset, names, cache):
    records = []
    for name in names:
        if name not in cache:
            path = evidence(root, name)
            require(path.is_file() and path.stat().st_size, f'empty or missing capture {name}')
            cache[name] = hashlib.sha256(path.read_bytes()).hexdigest()
        records.append((name, cache[name]))
    return hashlib.sha256(json.dumps([asset, records], sort_keys=True).encode()).hexdigest()


def initialize(root, folder, selection):
    assets = discover(root, selection)
    cache = {}
    hashes = {a: fingerprint(root, a, names, cache) for a, names in assets.items()}
    folder.mkdir(parents=True, exist_ok=False)
    write(folder / 'catalog.json', dict(selection=selection, assets=assets))
    for asset, digest in hashes.items():
        for role, limits in RUBRIC.items():
            write(folder / f'{asset}.{role}.json',
                  dict(asset=asset, role=role, fingerprint=digest, reviewer='',
                       scores=dict.fromkeys(limits), reason='', critical=None))
    return len(assets)


def validate(record, asset, role, digest):
    require(isinstance(record, dict) and set(record) ==
            {'asset', 'role', 'fingerprint', 'reviewer', 'scores', 'reason', 'critical'},
            'unexpected or missing review fields')
    require(record['asset'] == asset and record['role'] == role, 'wrong asset or role')
    require(record['fingerprint'] == digest, 'stale capture, start a new review')
    for field in ('reviewer', 'reason'):
        require(isinstance(record[field], str) and record[field].strip(), f'missing {field}')
    require(type(record['critical']) is bool, 'set critical to true or false')
    scores = record['scores']
    limits = RUBRIC[role]
    require(isinstance(scores, dict) and scores.keys() == limits.keys(), 'wrong scoring categories')
    for key, maximum in limits.items():
        require(type(scores[key]) is int and 0 <= scores[key] <= maximum,
                f'{key} must be an integer from 0 to {maximum}')
    return ' '.join(unicodedata.normalize('NFKC', record['reviewer']).casefold().split())


def assess(folder, asset, digest):
    rows, problems, reviewers = [], [], set()
    total = 0
    for role, limits in RUBRIC.items():
        try:
            record = read(folder / f'{asset}.{role}.json')
            identity = validate(record, asset, role, digest)
            if identity in reviewers:
                problems.append('Each role needs a different reviewer')
            reviewers.add(identity)
            if record['critical']:
                problems.append(f'Critical finding from {role}')
            scores = record['scores']
            total += sum(scores.values())
            detail = ', '.join(f'{k} {scores[k]}/{n}' for k, n in limits.items())
            rows.append(f'<p><b>{role} · {escape(record["reviewer"])}</b> · {detail}<br>'
                        f'{escape(record["reason"])}</p>')
        except ERRORS as exc:
            problems.append(f'{role} — {exc}')
    score = f'{total}/100' if len(rows) == len(RUBRIC) else 'Incomplete'
    if len(rows) == len(RUBRIC) and total < THRESHOLD:
        problems.append(f'Below {THRESHOLD} points')
    return score, problems, ''.join(rows)


def check(root, folder, report):
    require(report.suffix.lower() == '.html' and not report.is_symlink(), 'expected an HTML report path')
    if report.exists():
        require(report.read_text(encoding='utf-8').startswith(HEADER), 'refusing to replace unrelated HTML')
    try:
        catalog = read(folder / 'catalog.json')
        selection = catalog['selection']
        require(isinstance(selection, list) and all(isinstance(s, str) for s in selection), 'invalid selection')
        assets = discover(root, selection)
        require(assets == catalog['assets'], 'capture list changed, initialize a new review folder')
    except ERRORS as exc:
        # A deleted capture or broken manifest must not leave a previous PASS on screen.
        if report.exists():
            report.write_text(HEADER + '<meta charset="utf-8"><h1>Review invalid</h1>' +
                              escape(str(exc)), encoding='utf-8')
        raise
    sections, cache = [], {}
    passed = 0
    for asset, names in assets.items():
        links = []
        try:
            digest = fingerprint(root, asset, names, cache)
            for name in names:
                relative = Path(os.path.relpath(root / name, report.parent)).as_posix()
                links.append(f'<a href="{quote(relative)}">{escape(name)}</a>')
            score, problems, rows = assess(folder, asset, digest)
        except ERRORS as exc:
            score, problems, rows = 'Incomplete', [str(exc)], ''
        status = 'BLOCKED' if problems else 'PASS'
        passed += not problems
        sections.append(f'<article><h2>{escape(asset)} · {status} · {score}</h2>'
                        + ' · '.join(links) + '<p class="error">'
                        + '<br>'.join(map(escape, problems)) + '</p>' + rows + '</article>')
    page = (HEADER + '<meta charset="utf-8"><title>Victory art review</title>'
            '<style>body{font:17px/1.5 system-ui;max-width:60rem;margin:2rem auto;padding:0 1rem;'
            'color:#183546;overflow-wrap:anywhere}article{border-top:1px solid #aaa}'
            '.error{color:#a12716}a{color:#06636a}</style>'
            f'<h1>Victory art review · {passed}/{len(assets)} passed</h1>'
            f'<p>Requires {THRESHOLD}/100, three distinct reviewers and no critical findings.</p>'
            + ''.join(sections))
    report.write_text(page, encoding='utf-8')
    return passed == len(assets)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest='command', required=True)
    init = commands.add_parser('init', help='create a new review folder')
    audit = commands.add_parser('check', help='validate the reviews and write HTML')
    commands.add_parser('test', help='run self-tests')
    for cmd in (init, audit):
        cmd.add_argument('captures', type=Path)
        cmd.add_argument('reviews', type=Path)
    init.add_argument('--asset', action='append', default=[], metavar='ID=FILE',
                      help='select a relative capture instead of discovery, repeat to group evidence')
    audit.add_argument('--html', type=Path, help='default REVIEWS/index.html')
    args = parser.parse_args()
    if args.command == 'test':
        suite = unittest.defaultTestLoader.loadTestsFromTestCase(ReviewTests)
        return int(not unittest.TextTestRunner().run(suite).wasSuccessful())
    root, folder = args.captures.resolve(), args.reviews.resolve()
    try:
        if args.command == 'init':
            count = initialize(root, folder, args.asset)
            print(f'Created {count} sets of reviews in {folder}')
            return 0
        report = args.html or folder / 'index.html'
        passed = check(root, folder, report)
        print('PASS' if passed else 'BLOCKED', report)
        return int(not passed)
    except ERRORS as exc:
        parser.error(str(exc))


class ReviewTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.folder = self.root / 'reviews'
        self.report = self.folder / 'index.html'
        self.image = self.root / 'stove.jpg'
        self.image.write_bytes(b'capture bytes')

    def fill(self, selection=None):
        initialize(self.root, self.folder, selection or [])
        for role, scores in RUBRIC.items():
            path = self.folder / f'stove.{role}.json'
            record = read(path)
            record.update(reviewer=role + ' person', scores=scores, reason='A < B', critical=False)
            path.write_text(json.dumps(record), encoding='utf-8')

    def run_check(self):
        return check(self.root, self.folder, self.report)

    def test_threshold(self):
        self.fill()
        path = self.folder / 'stove.art.json'
        record = read(path)
        for shape, expected in [(0, True), (False, False), (16, False), (1.5, False)]:
            record['scores']['shape'] = shape
            path.write_text(json.dumps(record), encoding='utf-8')
            self.assertEqual(self.run_check(), expected)
        record['scores'].update(shape=0, light=9)
        path.write_text(json.dumps(record), encoding='utf-8')
        self.assertFalse(self.run_check())
        self.assertIn('84/100', self.report.read_text(encoding='utf-8'))

    def test_role_and_blockers(self):
        self.fill()
        path = self.folder / 'stove.historical.json'
        record = read(path)
        for invalid in [dict(critical=True), dict(critical=0), dict(reviewer=' ART   person '),
                        dict(reason=' '), dict(role='art'), dict(asset='other'), dict(scores={})]:
            path.write_text(json.dumps({**record, **invalid}), encoding='utf-8')
            self.assertFalse(self.run_check())
        path.unlink()
        self.assertFalse(self.run_check())

    def test_evidence(self):
        other = self.root / 'side #2.png'
        other.write_bytes(b'installed')
        self.fill(['stove=stove.jpg', 'stove=side #2.png'])
        self.assertTrue(self.run_check())
        page = self.report.read_text(encoding='utf-8')
        self.assertIn('href="../side%20%232.png"', page)
        self.assertIn('A &lt; B', page)
        other.write_bytes(b'new capture')
        self.assertFalse(self.run_check())
        self.assertIn('stale capture', self.report.read_text(encoding='utf-8'))
        other.unlink()
        self.assertFalse(self.run_check())

    def test_discovery(self):
        manifest = self.root / 'manifest.json'
        for data in [[dict(id='stove')], dict(sheets=[dict(file='stove.jpg', items=[dict(id='stove')])])]:
            manifest.write_text(json.dumps(data), encoding='utf-8')
            self.assertEqual(discover(self.root, []), {'stove': ['stove.jpg']})
        self.fill()
        self.assertTrue(self.run_check())
        with self.assertRaises(FileExistsError):
            initialize(self.root, self.folder, [])
        for item in ['x=../stove.jpg', '../x=stove.jpg', 'x=manifest.json']:
            with self.assertRaises(ValueError):
                discover(self.root, [item])

    def test_blank_and_unrelated_report(self):
        initialize(self.root, self.folder, [])
        self.assertFalse(self.run_check())
        self.report.write_text('unrelated', encoding='utf-8')
        with self.assertRaises(ValueError):
            self.run_check()

    def test_removed_capture_invalidates_report(self):
        self.fill()
        self.assertTrue(self.run_check())
        self.image.unlink()
        with self.assertRaises(ValueError):
            self.run_check()
        self.assertIn('Review invalid', self.report.read_text(encoding='utf-8'))


if __name__ == '__main__':
    sys.exit(main())
