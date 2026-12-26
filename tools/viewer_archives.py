"""Build viewer downloads or verify existing ones. Run with --help for usage."""
import argparse
import hashlib
import io
import json
from pathlib import Path
import tarfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / 'web'
# Pin reviewed texts independently of the build. Review upstream license changes
# before updating a digest. Normalize Windows checkout line endings only.
NOTICES = {
    'basis-license.txt': 'e70dd9f6ffad613e64545b0cec364ad2d12fb6157a77df8acb72d080a0aedcf9',
    'licenses/alegreya-sans.txt': '88e1533e966154efb4a5279bbbc919d94e85d2a0d864849ecd6e1506b74a38c2',
    'licenses/draco.txt': 'd3709b0fb4b8a94bbb1d02b8a2e484f258b0d9c5c5a01f940391f3fe662cd1a4',
    'licenses/im-fell-dw-pica.txt': '18aabf190848725e2576eefb5c29ba06aac1029d02132252a7f312eac2e50cf3',
    'licenses/ktx-parse.txt': '79847431f9ecef9cf399085cb863452e71a6dab99738f4f0c1ea06c6484b5692',
    'licenses/meshoptimizer.txt': 'f03037ca7bad1e3eb7f4a63fa6084a8baabd5ba30d3c239a9a7f35705d873e26',
    'licenses/three.txt': '8b378ebe60e2fe500158cb0ac71cb5e8b7d92953c2abcc63a0eb90499653b5bc',
    'licenses/zstddec.txt': '8d078b49fc02bd63c1beaf4ddc629a8b48e4ba6a435415408c8209e2a5c3aacf',
}


def credits(desktop):
    text = (ROOT / 'THIRD_PARTY.md').read_text('utf8')
    if desktop:
        return text.replace('web/public/', 'web/dist/').encode()
    return text.replace('web/public/', '').replace('web/package-lock.json', 'package-lock.json').encode()


def verify(path):
    with (zipfile.ZipFile(path) if path.suffix == '.zip' else tarfile.open(path)) as archive:
        if isinstance(archive, zipfile.ZipFile):
            names = archive.namelist()
            read = archive.read
        else:
            names = archive.getnames()
            def read(name):
                return archive.extractfile(name).read()

        roots = [n[:-7] for n in names if n == 'LICENSE' or n.endswith('/LICENSE')]
        if len(roots) != 1:
            raise ValueError(f'{path}: expected one project LICENSE')
        root = roots[0]
        prefix = 'web/dist/' if root else ''
        expected = {'LICENSE': (ROOT / 'LICENSE').read_bytes(),
                    'THIRD_PARTY.md': credits(bool(root))}
        for name, digest in NOTICES.items():
            data = (WEB / 'public' / name).read_bytes()
            if hashlib.sha256(data.replace(b'\r\n', b'\n')).hexdigest() != digest:
                raise ValueError(f'Unreviewed license change in {name}')
            if f']({prefix}{name})'.encode() not in expected['THIRD_PARTY.md']:
                raise ValueError(f'Missing credit link for {name}')
            expected[prefix + name] = data
        errors = []
        for name, data in expected.items():
            key = root + name
            if names.count(key) != 1 or read(key).replace(b'\r\n', b'\n') != data.replace(b'\r\n', b'\n'):
                errors.append(key)
        if errors:
            raise ValueError(f'{path.name}: missing, duplicated or changed {errors}')
        print(f'{path.name}: verified {len(expected)} license and credit files')


def build(out):
    version = json.loads((WEB / 'package.json').read_text('utf8'))['version']
    base = f'HMS-Victory-{version}'
    dist = WEB / 'dist'
    if not (dist / 'index.html').is_file():
        raise SystemExit('Build web/dist first with npm run build')
    out.mkdir(parents=True, exist_ok=False)
    for desktop in (False, True):
        prefix = 'web/dist/' if desktop else ''
        files = {prefix + p.relative_to(dist).as_posix(): p.read_bytes()
                 for p in sorted(dist.rglob('*')) if p.is_file()}
        files['LICENSE'] = (ROOT / 'LICENSE').read_bytes()
        files['THIRD_PARTY.md'] = credits(desktop)
        files['web/package-lock.json' if desktop else 'package-lock.json'] = (WEB / 'package-lock.json').read_bytes()
        intro = f'HMS Victory {version}\nEarly development build. Mostly untested. Expect bugs and incomplete features.\n'
        if desktop:
            for name in ('Sail_Victory.cmd', 'Sail_Victory.sh', 'web/serve.py'):
                files[name] = (ROOT / name).read_bytes()
            files['START-HERE.txt'] = (intro + 'Extract all files. Install Python 3.10 or newer.\n'
                'Run Sail_Victory.cmd on Windows or sh ./Sail_Victory.sh on macOS and Linux.\n').encode()
            files = {base + '/' + n: data for n, data in files.items()}
        else:
            files['DEPLOY.txt'] = (intro + 'Serve over HTTPS. Preserve names and serve .wasm as application/wasm.\n'
                'Do not add Content-Encoding to packed .bin files.\n').encode()
        path = out / (base + ('-desktop.zip' if desktop else '-web.zip'))
        with zipfile.ZipFile(path, 'x', zipfile.ZIP_DEFLATED, compresslevel=5) as z:
            for name, data in files.items():
                z.writestr(name, data)
        verify(path)
        if desktop:
            path = out / (base + '-desktop.tar.gz')
            with tarfile.open(path, 'x:gz', compresslevel=5) as tar:
                for name, data in files.items():
                    info = tarfile.TarInfo(name)
                    info.size = len(data)
                    info.mode = 0o755 if name.endswith('.sh') else 0o644
                    tar.addfile(info, io.BytesIO(data))
            verify(path)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--build', type=Path, help='Create three checked archives in a new directory')
    parser.add_argument('archives', type=Path, nargs='*', help='Check existing ZIP or TAR.GZ files')
    args = parser.parse_args()
    if args.build:
        build(args.build)
    elif not args.archives:
        parser.error('Specify --build or archives to check')
    for item in args.archives:
        verify(item)
