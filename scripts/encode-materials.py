"""Build HMS Victory's KTX2 material variants from the original data maps.

Run from the project root. Requires ImageMagick 7 and Khronos ktx 4.4.2.
Use a new directory and review the results before promoting the .ktx2 files
to web/src/materials/gpu. The mip chains are linear with wrapped boundaries.
"""
from pathlib import Path
import argparse
import subprocess

parser = argparse.ArgumentParser()
parser.add_argument('output', type=Path)
parser.add_argument('--encoder', default='ktx')
parser.add_argument('--source', type=Path, default=Path('web/src/materials'))
args = parser.parse_args()
args.output.mkdir()
wood = 'rough_wood_Diffuse.jpg'
for name, source in [('oak', 'oak.png'), ('stock', 'stock.png'), ('finish', 'finish.png'),
                     ('boards', wood), ('grain', wood)]:
    # Three's compressed texture uploads don't use the HTML-image Y flip.
    # Bake the same orientation before filtering and block compression.
    tmp = args.output / (name + '.png')
    cmd = ['magick', str(args.source / source), '-flip']
    if name == 'grain':
        # Same linear combination of encoded values as the WebGL fallback.
        cmd += ['-color-matrix', '0.42 0.46 0.12 0.42 0.46 0.12 0.42 0.46 0.12']
    subprocess.run(cmd + ['-strip', '-depth', '8', 'PNG24:' + str(tmp)], check=True)
    if name in ('grain','boards'):
        settings = ['--encode', 'basis-lz', '--qlevel', '238', '--clevel', '2']
    else:
        settings = ['--encode', 'uastc', '--uastc-quality', '2', '--uastc-rdo', '--uastc-rdo-l', '2.0' if name=='stock' else '0.5', '--zstd', '16']
    target = args.output / (name + '.ktx2')
    subprocess.run([args.encoder, 'create', '--format', 'R8G8B8_UNORM', '--threads', '6', '--generate-mipmap', '--mipmap-wrap', 'wrap',
                    '--assign-tf', 'linear', '--assign-primaries', 'none',
                    *settings, str(tmp), str(target)], check=True)
    print(name, target.stat().st_size, flush=True)
