"""Re-index an exported walkthrough without crossing a hard edge or a material seam."""
import gzip
import json
import struct
import sys
from pathlib import Path

import numpy as np


def pack(source, destination):
    raw = gzip.decompress(source.read_bytes())
    size, = struct.unpack_from('<I', raw)
    meta = json.loads(raw[4:4 + size])
    if 'compact' in meta:
        raise ValueError('Supply the original browser export')
    meta['compact'] = 1
    offset = 4 + ((size + 3) & ~3)
    body = bytearray()
    vertices = triangles = welded = empty = small = 0
    for part in meta['parts']:
        name, n, count, far = part
        vertices += n
        triangles += count // 3
        offset += 2 * (n % 2)
        xyz = np.frombuffer(raw, '<i2', n * 3, offset).reshape(n, 3)
        data = np.frombuffer(raw, 'u1', n * 12, offset + n * 6).reshape(3, n, 4)
        faces = np.frombuffer(raw, '<u4', count + far, offset + n * 18)
        offset += n * 18 + faces.nbytes
        # Cull only quantization collapses on rigid parts. Cloth, flags and
        # other shader-driven vertices may separate during animation.
        def clean(indices):
            t = indices.reshape(-1, 3)
            if name.startswith(('cell/', 'plank/', 'shell/', 'gun/', 'lid/', 'yard/')):
                a, b, c = xyz[t].astype(np.int64).transpose(1, 0, 2)
                t = t[np.any(np.cross(b - a, c - a), axis=1)]
            return t.ravel()

        full = clean(faces[:count])
        low = clean(faces[count:])
        empty += (count - len(full)) // 3
        if not len(full):
            raise ValueError(f'Empty batch {name}')
        if np.array_equal(full, low):
            low = low[:0]
        used = np.concatenate((full, low))
        # Compare all 18 bytes. Remap in first-use order for the vertex cache.
        key = np.column_stack((xyz.view('u1'), *data)).view('V18').ravel()
        _, lookup = np.unique(key, return_inverse=True)
        code = lookup.ravel()[used]
        _, start, codes = np.unique(code, return_index=True, return_inverse=True)
        order = np.argsort(start)
        ids = used[start[order]]
        remap = np.empty(len(order), dtype=np.uint32)
        remap[order] = np.arange(len(order))
        index = remap[codes.ravel()]
        assert np.array_equal(key[ids[index]], key[used])
        m = len(ids)
        welded += n - m
        small += int(m <= 65535)
        part[1:] = [m, len(full), len(low)]
        body.extend(bytes(2 * (m % 2)))
        body.extend(xyz[ids].tobytes())
        for block in data:
            body.extend(block[ids].tobytes())
        body.extend(index.astype('<u2' if m <= 65535 else '<u4').tobytes())
        body.extend(bytes(-len(body) % 4))

    assert len(raw) - offset == meta['ropes'] * 13 * 4
    body.extend(raw[offset:])
    header = json.dumps(meta, separators=(',', ':')).encode()
    prefix = struct.pack('<I', len(header)) + header + bytes(-len(header) % 4)
    with destination.open('xb') as target:
        target.write(gzip.compress(prefix + body, compresslevel=6, mtime=0))
    print(f'{vertices:,} input vertices, {welded:,} redundant vertices removed')
    print(f'{triangles:,} input triangles, {empty:,} zero-area triangles removed')
    print(f'{small}/{len(meta["parts"])} batches with 16-bit indices')
    print(f'{len(raw):,} -> {len(prefix)+len(body):,} bytes before gzip')


if __name__ == '__main__':
    pack(*map(Path, sys.argv[1:]))
