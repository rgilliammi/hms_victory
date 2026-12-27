"""Bake Victory's steady wave elevation. Requires numpy and scipy.
Run python scripts/kelvin.py <fresh directory> [--pilot].
"""
import os
os.environ['OPENBLAS_NUM_THREADS'] = '2'
import argparse
import gzip
import json
from pathlib import Path

import numpy as np
from scipy.fft import rfft2, irfft2, fftfreq, rfftfreq
from scipy.ndimage import map_coordinates, gaussian_filter

ROOT = Path(__file__).resolve().parents[1]
TABLE = np.array(json.loads((ROOT/'web/src/materials/lining.json').read_text()))
DX = .25
NZ, NX = 768, 1536
DEPTH = np.array([0,.5,1.15,1.95,2.9,4,5.25,6.5,7.75])
KX = 2*np.pi*rfftfreq(NX, DX)[None,:]
KZ = 2*np.pi*fftfreq(NZ, DX)[:,None]
K = np.hypot(KX,KZ)
K[0,0] = 1
SPEEDS = [3,4.5,5.5,6.5,7.5,9,10.5,12]


def beam(x,y):
    return map_coordinates(TABLE, [(y+7.75)*8,(x+30)*4], order=1,mode='nearest')


def panels(draft=0, heel=0, trim=0):
    # Cut each side at the immersed waterplane. The offsets end just above
    # the design waterline, so limit changes in topside flare.
    x,d = np.meshgrid(np.linspace(-28.5,28.5,97),DEPTH)
    result = []
    for side in [-1,1]:
        z = side*beam(x,-d)
        for _ in range(4):
            y = -d+draft+trim*x+heel*z
            z = side*beam(x,y)
        v = np.stack([x,-d,z-heel*y],-1)
        a,b,c,e = v[:-1,:-1],v[:-1,1:],v[1:,1:],v[1:,:-1]
        normal = -side*np.cross(c-a,e-b)*.5
        area = np.linalg.norm(normal,axis=-1)
        valid = (area>.001)&(abs(z[:-1,:-1])+.01*abs(z[1:,1:])>.035)
        result.append(np.concatenate([((a+b+c+e)*.25)[valid],normal[valid],area[valid,None]],1))
    return np.concatenate(result)


def potential(**pose):
    # Double-body source method. Impose no penetration in a uniform -X
    # stream using constant-strength panels with a mirrored rigid lid.
    p = panels(**pose)
    r,area = p[:,:3],p[:,6]
    n = p[:,3:6]/area[:,None]
    mat = np.zeros((len(p),len(p)))
    for start in range(0,len(p),100):
        b = slice(start,start+100)
        for sign in [1,-1]:
            delta = r[b,None,:]-r[None,:,:]*[1,sign,1]
            dist2 = np.einsum('ijk,ijk->ij',delta,delta)
            mat[b] += np.einsum('ijk,ik->ij',delta,n[b])/(4*np.pi*np.maximum(.005,dist2)**1.5)
    np.fill_diagonal(mat,1/(2*area))
    flux = np.linalg.solve(mat,n[:,0])
    assert np.max(abs(mat@flux-n[:,0])) < 1e-7
    flux -= flux.sum()*area/area.sum()
    # Fourier transform of the mirrored source potential at y=0.
    field = np.zeros_like(K,dtype=complex)
    for depth in np.unique(r[:,1]):
        m = r[:,1]==depth
        x,z = r[m,0]/DX+NX//2,r[m,2]/DX+NZ//2
        q = np.zeros((NZ,NX))
        i,j = np.floor(x).astype(int),np.floor(z).astype(int)
        for a in [0,1]:
            for b in [0,1]:
                np.add.at(q,(j+b,i+a),flux[m]*(1-abs(x-i-a))*(1-abs(z-j-b)))
        field -= rfft2(q)*np.exp(K*depth)/(K*DX**2)
    field[0,0]=0
    return field


def solve(phi,knots):
    # One-way linear free-surface correction with outgoing radiation.
    # sigma is a weak damping rate to suppress periodic return.
    u = .514444*knots
    sigma = .067
    omega = u*KX
    transfer = 9.81*K/(9.81*K+(sigma-1j*omega)**2)
    def spatial(s):
        return irfft2(s)[NZ//2-128:NZ//2+128,NX//2-384:NX//2+128]
    eta = spatial(1j*KX*phi*transfer)*u*u/9.81
    # Bernoulli correction from the double-body velocities, bounded at
    # panel singularities near the stem.
    v2 = spatial(1j*KX*phi)**2+spatial(1j*KZ*phi)**2
    eta -= np.minimum(v2,1.25)*u*u/19.62
    x,z = np.meshgrid(np.arange(-384,128)*DX,np.arange(-128,128)*DX)
    breadth = beam(x,np.zeros_like(x))
    # Extend the solution under the cutout for continuous bilinear sampling.
    coords = np.maximum(abs(z),breadth+.25)*np.sign(z)
    eta = map_coordinates(eta,[coords/DX+128,x/DX+384],order=1,mode='nearest')
    eta = gaussian_filter(eta,1.45)
    # Soft limiter on the one-way correction at the narrow stern and
    # near stagnant regions. Linear theory cannot resolve overturning.
    limit = min(1.25,1.25*u*u/19.62)
    return np.tanh(eta/limit)*limit


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder',type=Path)
    parser.add_argument('--pilot',action='store_true')
    args=parser.parse_args()
    args.folder.mkdir(exist_ok=False)
    phi=potential()
    pilot=solve(phi,6.5)
    assert np.isfinite(pilot).all()
    np.save(args.folder/'tow.npy',pilot)
    print('6.5 kn',pilot.min(),pilot.max(),flush=True)
    if args.pilot:
        return
    fields=[phi,potential(heel=.085),potential(draft=.35),potential(trim=.012)]
    atlas=[]
    for speed in SPEEDS:
        base,heel,draft,trim=[solve(p,speed) for p in fields]
        delta=(heel-np.roll(heel[::-1],1,axis=0))*.5
        tile=np.stack([base/1.25,delta/.5,(draft-base)/.5,(trim-base)/.5],-1)
        atlas.append(np.rint(128+127*np.clip(tile,-1,1)).astype('uint8'))
    (args.folder/'kelvin.bin').write_bytes(gzip.compress(np.stack(atlas).tobytes(),mtime=0))


if __name__=='__main__':
    main()
