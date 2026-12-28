"""Bake seamless cast-iron data with Blender's noise library. Python with bpy, NumPy, Pillow.
Run with a new output path. Linear RGB = relief, blacking variation, small cavities.
This is a synthetic sample of 0.42 m, not a measured scan.
"""
import sys
from pathlib import Path

import bpy  # Registers mathutils
from mathutils import noise
import numpy as np
from PIL import Image


def surface(n):
    # Crossfade four shifted samples with zero endpoint derivatives.
    x = np.arange(n) / n
    w = x * x * (3 - 2 * x)
    def field(scale, seed):
        t = x * scale
        f = np.array([[noise.noise((u, v, seed), noise_basis='PERLIN_NEW')
                       for u in np.r_[t, t - scale]] for v in np.r_[t, t - scale]])
        j = f[:, :n] * (1 - w) + f[:, n:] * w
        a = j[:n] * (1 - w[:, None]) + j[n:] * w[:, None]
        return (a - a.mean()) / a.std()

    bloom = field(6.3, 7.4)
    stipple = field(51, 1.7)
    tooth = field(151, 25.6)
    pits = np.clip((tooth + .46 * stipple + .25 * bloom - 1.55) * .91, 0, 1)
    relief = .56 + .08 * stipple + .048 * tooth + .06 * bloom - .37 * pits
    blacking = .52 + .14 * bloom + .11 * field(16, 6.2) + .07 * stipple
    return np.stack([relief, blacking, pits], axis=-1).clip(0, 1)


if __name__ == '__main__':
    data = surface(512)
    for axis in (0, 1):
        seam = abs(data.take(0, axis) - data.take(-1, axis)).mean()
        assert seam < 1.6 * abs(np.diff(data, axis=axis)).mean()
    with Path(sys.argv[1]).open('xb') as output:
        Image.fromarray(np.rint(data * 255).astype('uint8')).save(output, 'WEBP', lossless=True)
