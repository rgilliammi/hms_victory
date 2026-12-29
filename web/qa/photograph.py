"""Render the portfolio from one build. The output must be a fresh private directory."""
import argparse
from collections import defaultdict
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import uuid

from gallery import album

WEB = Path(__file__).resolve().parents[1]
LIVE = {'Scud', 'Inspection', 'CleanWard'}
# A single geometry transfer supplies every lens in a zone.
SECTIONS = {
    'battery': ('approach', ['Battery', 'Copper']),
    'lower': ('cable', ['LowerRun', 'Riding']),
    'upper': ('pillars', ['Hatchway']),
    'sickbay': ('sick', ['Infirmary']),
    'gunroom': ('sling', ['Gunroom']),
    'stern': ('cabin', ['QuarterGallery']),
    'orlop': ('cable', ['Orlop', 'Below']),
    'hold': ('mag', ['Shingle']),
    'forecastle': ('belfry', ['Forecastle']),
}


def schedule(plan, sea=False, gun=False, counter=False, light=False, night=False, berth=False):
    shots = defaultdict(list)
    allowed = {'Prints'} if sea else LIVE.union(*(folders for _, folders in SECTIONS.values()))
    if gun:
        allowed = {'GunStudy'}
    if counter:
        allowed = {'Aftercast'}
    if light:
        allowed = {'Skylight','ChartLight'}
    if night:
        allowed = {'BlueWatch'}
    if berth:
        allowed = {'SickBerth'}
    for chapter in plan:
        for group in chapter['groups']:
            for folder, key, _ in group:
                if folder not in allowed or not re.fullmatch('[a-z]+', key):
                    raise ValueError((folder, key))
                if key in shots[folder]:
                    raise ValueError('Repeated plate ' + key)
                shots[folder].append(key)
    return dict(shots)


def verify_transfer(source, outputs):
    if not outputs or any(not keys for _, keys in outputs):
        raise ValueError('No renders to verify')
    path = source / 'section.bin'
    if path.is_symlink() or path.resolve() != path or not (source/'.victory-capture').is_file():
        raise ValueError('Unexpected transfer path')
    with path.open('rb') as stream:
        digest = hashlib.file_digest(stream, 'sha256').hexdigest()
    for folder, keys in outputs:
        info = json.loads((folder/'settings.json').read_text(encoding='utf-8'))
        if info['section_sha256'] != digest or path.stat().st_size != info['records'] * 96:
            raise ValueError('Section mismatch in ' + folder.name)
        for key in keys:
            image = folder/(key+'.png')
            if hashlib.sha256(image.read_bytes()).hexdigest() != info['views'][key]['sha256']:
                raise ValueError('Invalid render ' + str(image))
    return path


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('output', type=Path)
    cli.add_argument('--blender', type=Path)
    cli.add_argument('--list', action='store_true')
    cli.add_argument('--proof', action='store_true', help='1280 pixels, 18 samples, no Cycles bevel')
    selection = cli.add_mutually_exclusive_group()
    selection.add_argument('--chapter', type=int, choices=range(14), action='append', help='0 for cover, 1–13 for chapters')
    selection.add_argument('--sea', action='store_true', help='13 exterior studies at 5760 pixels')
    selection.add_argument('--gun', action='store_true', help='8 gun bay studies at 5760 pixels')
    selection.add_argument('--forecastle', action='store_true', help='7 belfry and carronade studies')
    selection.add_argument('--counter', action='store_true', help='10 stern views at 5760 pixels')
    selection.add_argument('--light', action='store_true', help='8K daylight studies with volume scattering')
    selection.add_argument('--night', action='store_true', help='Night sailing and dawn from the WebGPU viewer')
    selection.add_argument('--berth', action='store_true', help='Woven cloth and suspended cots at 8K')
    args = cli.parse_args()
    book = 'sea-studies.json' if args.sea else 'gun-study.json' if args.gun else 'portfolio.json'
    if args.forecastle:
        book = 'forecastle.json'
    if args.counter:
        book = 'counter.json'
    if args.light:
        book = 'daylight.json'
    if args.night:
        book = 'night.json'
    if args.berth:
        book = 'berth.json'
    plan = json.loads(Path(__file__).with_name(book).read_text(encoding='utf-8'))
    if args.chapter:
        plan = [chapter for i, chapter in enumerate(plan) if i in args.chapter]
    shots = schedule(plan, sea=args.sea, gun=args.gun, counter=args.counter,
                     light=args.light, night=args.night, berth=args.berth)
    for folder, keys in shots.items():
        print(folder, *keys, flush=True)
    if args.list:
        return
    root = args.output.resolve()
    if root.is_relative_to(WEB.parent) or root.exists():
        cli.error('Choose an unused output directory outside the project')
    if not (args.sea or args.counter or args.night) and not shots.keys() <= LIVE:
        if not args.blender or not args.blender.is_file():
            cli.error('Supply --blender for the selected Cycles chapters')
        blender = args.blender.resolve()
    node = shutil.which('node')
    if not node:
        cli.error('Node is required')
    root.mkdir()
    width, samples = ('1280','18') if args.proof else ('3840','192')
    env = os.environ.copy()
    env['VICTORY_HEMP_STUDY'] = '1' if args.gun else '0'
    env['VICTORY_SCATTER'] = '0'
    env['VICTORY_PANORAMA'] = '0'
    env['VICTORY_WEAVE'] = '1' if args.berth else '0'
    env.setdefault('VICTORY_REVIEW_SET', uuid.uuid4().hex)
    env.setdefault('VICTORY_CAPTURE_MIB','2560' if args.light else '1536')

    def run(*parts):
        subprocess.run([node, *parts], cwd=WEB, env=env, check=True)

    def capture(folder, keys, *options):
        run('qa/portfolio.mjs', root/folder, '^('+'|'.join(keys)+')$', width,
            'standard', '--watch', '--check-fit', *options)

    run('node_modules/vite/bin/vite.js', 'build')
    if args.sea or args.counter or args.night:
        if not args.proof:
            width = '7680' if args.night else '5760'
        folder='BlueWatch' if args.night else 'Aftercast' if args.counter else 'Prints'
        capture(folder, shots[folder], '--underway', '--fresh', '--full-sky',
                *([] if args.proof else ['--print']))
    for folder in sorted(LIVE.intersection(shots)):
        flags = ['--underway','--fresh','--full-sky'] if folder == 'Scud' else []
        capture(folder, shots[folder], *flags)
    sections = {'battery': ('approach',['GunStudy'])} if args.gun else SECTIONS
    if args.light:
        sections={'upper': ('pillars',['Skylight']), 'stern': ('cabin',['ChartLight'])}
    if args.berth:
        sections={'sickbay': ('sick',['SickBerth'])}
    for zone, (camera, folders) in sections.items():
        outputs = [(root/name, shots[name]) for name in folders if name in shots]
        if not outputs:
            continue
        source = root/('export-'+zone)
        capture(source.name, [camera], '--geometry', '--'+zone)
        render_width=width
        if args.gun and not args.proof:
            render_width, samples = '5760', '384'
        if args.berth and not args.proof:
            render_width, samples = '7680', '384'
        if args.light:
            env['VICTORY_SCATTER'] = '.009' if zone=='upper' else '.0021'
            if not args.proof:
                render_width, samples = '7680', '512'
        for folder, keys in outputs:
            run('qa/section-render.mjs', blender, source, folder, render_width, samples, *keys)
        # Only retire the intermediate written above, after every consumer
        # has returned successfully and its hash and plate list match.
        verify_transfer(source, outputs).unlink()
    album(root, plan, 'index.html')


if __name__ == '__main__':
    main()
