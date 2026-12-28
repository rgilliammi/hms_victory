"""Bake a periodic tracer for breaking foam. Requires NumPy, SciPy and OpenCV."""
import argparse
from pathlib import Path

import cv2
import numpy as np
from scipy.fft import rfft2, irfft2


def solve(seed=1805):
    rng = np.random.default_rng(seed)
    n, scale = 384, 4
    size = n * scale
    y, x = np.indices((n, n), dtype=np.float32)
    py, px = np.indices((size, size), dtype=np.float32)
    ky = (2 * np.pi * np.fft.fftfreq(n)[:, None]).astype('f')
    kx = (2 * np.pi * np.fft.rfftfreq(n)).astype('f')
    k2 = kx**2 + ky**2
    inv = 1 / np.maximum(k2, 1e-6)
    inv[0, 0] = 0

    def band(lo, hi):
        a = rfft2(rng.standard_normal((n, n), dtype=np.float32))
        noise = irfft2(a * ((k2 > lo**2) & (k2 < hi**2)))
        return noise / noise.std()

    def advect(field, u, v):
        return cv2.remap(field, u, v, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)

    def up(a):
        return advect(a, px / scale, py / scale)

    omega = band(.13, .38) + .55 * band(.4, .88)
    tracer = up(band(.28, .85))
    # Periodic Poisson solve for an incompressible 2D velocity field.
    # Advect fine tracer at four times the resolution in each dimension.
    for i in range(192):
        psi = rfft2(omega) * inv
        u = irfft2(1j * ky * psi)
        v = irfft2(-1j * kx * psi)
        dt = .64 / np.sqrt(np.mean(u*u + v*v))
        u *= dt
        v *= dt
        omega = advect(omega, x-u, y-v)
        if i % 12 == 0:
            omega += .26 * band(.22, .72)
            dye = up(band(.35, 1.42))
        a, b = up(u) * scale, up(v) * scale
        tracer = advect(tracer, px-a, py-b) * .993 + dye * .013
        dye = advect(dye, px-a, py-b)
    # Stretched folds of dye form thin foam fronts with softer bubble interiors.
    tracer /= tracer.std()
    strands = np.exp(-4 * (tracer - .31)**2)
    foam = .45 * strands + .33 * np.tanh(tracer) + .32
    return np.clip(foam * 255, 0, 255).astype('uint8')


def cells(seed=1778):
    """Periodic bubble rafts. Warp two scales of irregular cell walls."""
    from scipy.spatial import cKDTree
    rng = np.random.default_rng(seed)
    size = 512
    y, x = np.indices((size, size), dtype='f')

    def field(sigma):
        from scipy.ndimage import gaussian_filter
        a = gaussian_filter(rng.normal(size=x.shape), sigma, mode='wrap')
        return a / a.std()

    def warp(z):
        return z + 6*field(16) + 1.1*field(3) + .26*field(.85)

    coords = np.stack([warp(x), warp(y)], axis=-1) % size
    def rims(n, width):
        points = rng.random((n, 2)) * size
        d, _ = cKDTree(points, boxsize=size).query(coords, k=2)
        return np.exp(-((d[..., 1]-d[..., 0])/width)**2)

    islands = np.tanh(.79*field(24) + .37*field(6))
    mat = .23 + .33*rims(630, 5) + .33*rims(5300, 2.2)
    film = mat*(1 + .51*islands) + .065*field(.64)
    return np.clip(film*255, 0, 255).astype('uint8')


def lace(seed=1805):
    """Periodic foam lace. Curving threads at three sizes, ranked to a flat histogram.

    A threshold at 1 - c then covers the fraction c: loose threads when c is
    small, a pitted sheet when it is large. The threads are the zero lines of
    smooth random fields. Straight cell walls read as flakes once the sea
    feathered their edges.
    """
    from scipy.ndimage import gaussian_filter
    rng = np.random.default_rng(seed)
    size = 512

    def field(sigma):
        a = gaussian_filter(rng.normal(size=(size, size)), sigma, mode='wrap')
        return a / a.std()

    def thread(sigma):
        # Distance to the zero line in pixels, so a thread keeps one width along its length.
        f = field(sigma) - .55*field(2.2*sigma)
        gy, gx = np.gradient(f)
        return np.abs(f) / np.sqrt(gx*gx + gy*gy + 1e-4)

    def net(sigma):
        # Two crossing sets of threads join into a net with round holes.
        return np.minimum(thread(sigma), thread(sigma)) / sigma

    def lifted(sigma, share):
        """Lift stretches of thread out of reach, so the net shows as loose strands first."""
        return share * np.clip(.5 + .6*field(sigma), 0, 1)

    # Coarse threads lead, finer ones fill in and the finest close the sheet last.
    wall = np.minimum.reduce([
        net(8) + lifted(26, .3),
        .1 + net(3.6) + lifted(11, .3),
        .42 + net(1.6) + lifted(5, .2),
    ]) + .03*field(1.1)
    rank = np.empty(wall.size, dtype='f')
    rank[np.argsort(-wall.ravel(), kind='stable')] = np.linspace(0, 1, wall.size, dtype='f')
    return (rank.reshape(wall.shape) * 255).astype('uint8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--cells', action='store_true', help='bubble walls in red, foam lace in green')
    args = parser.parse_args()
    if args.output.exists():
        parser.error('use a fresh output file')
    if args.cells:
        # Lossless, because lossy WebP shares chroma between the two channels.
        walls = cells()
        # OpenCV writes blue, green, red.
        image, quality = np.stack([np.zeros_like(walls), lace(), walls], -1), 101
    else:
        image, quality = solve(), 87
    ok, data = cv2.imencode('.webp', image, [cv2.IMWRITE_WEBP_QUALITY, quality])
    if not ok:
        raise RuntimeError('WebP encoding failed')
    with args.output.open('xb') as file:
        file.write(data)
