"""Check access, contacts and daylight against the assembled ship, in metres.

Run on the same scene exported for lighting. The AABB of a fitted object,
a visible texture and the walker's collision grid cannot prove a passage.
Each measurement uses first hits on the final opaque triangles. Never use
this as a test of historical authenticity.
"""
import argparse
import hashlib
import json
from pathlib import Path
import numpy as np
from embreex.mesh_construction import TriangleMesh
from embreex.rtcore_scene import EmbreeScene


def level(x, h=2.9):
    return h + .16 + (1.6*((3-x)/31)**2 if x<3 else .95*((x-3)/25)**2)


def audit(path):
    meta=json.loads((path/'shell.json').read_bytes())
    with (path/'shell.bin').open('rb') as f:
        if hashlib.file_digest(f,'sha256').hexdigest()!=meta['sha256']:
            raise ValueError('Capture changed after export')
    labels=np.array(meta['kinds'])
    mesh=np.fromfile(path/'shell.bin','<i2').reshape(meta['total'],10)
    relevant=np.flatnonzero(np.isin(labels,['deck','grating','hull','wood','paint','metal',
                                            'cloth','metalI','paintI','woodI','clothI']))
    mesh=mesh[np.isin(mesh[:,-1],relevant)]
    types=labels[mesh[:,-1]]
    section=mesh[:,:9].reshape(-1,3,3).astype('f')/1000
    scene=EmbreeScene()
    # Keep the geometry alive as long as the accelerator is in use.
    surface=TriangleMesh(scene, section)
    tests={}

    def record(name, value, low, high):
        if name in tests:
            raise ValueError('Duplicate probe')
        tests[name]=dict(value=round(float(value),6),bounds=[low,high],ok=bool(low<=value<=high))

    def trace(p,direction):
        p=np.ascontiguousarray(p,'f').reshape(-1,3)
        d=np.broadcast_to(direction,p.shape).astype('f').copy()
        d/=np.linalg.norm(d,axis=1)[:,None]
        hits=scene.run(p,d,output=1)
        ids=hits['primID']
        return hits['tfar'], np.where(ids>=0,types[ids],'')

    def grid(x,y,z):
        return np.stack(np.meshgrid(x,y,z,indexing='ij'),axis=-1).reshape(-1,3)

    # No manually constructed ray mask for the doors or wells. A surviving
    # face on either side, even an invisible soffit, must block the probe.
    for s in (-1,1):
        z=s*1.48
        key='port' if s<0 else 'starboard'
        p=grid(25.18,np.linspace(6.26,7.876,47),np.linspace(z-.359,z+.359,24))
        distances,_=trace(p,[1,0,0])
        record(key+' opening',np.mean(distances>.828),1,1)
        p=grid([25.61,26.18,26.47,26.73,27.05],7.044,[z-.18,z,z+.18])
        distance,kind=trace(p,[0,-1,0])
        t=(7.044-distance).reshape(5,3)
        record(key+' steps',np.max(abs(t-np.array([6.19,6.39,6.59,6.79,7.0])[:,None])),0,.044)
        record(key+' rise',np.max(np.diff(t,axis=0)),.16,.25)
        p=grid([25.15],7.46,z+np.array([-.473,.473]))
        d,_=trace(p,[1,0,0])
        record(key+' jambs',np.mean(d<.61),1,1)

    for x,a,b in [(-12.4,-2.147,1.674),(10.,-1.935,1.802)]:
        y=level(x)
        for bay,(start,end,lo,hi) in enumerate([
            (a,-.704,-1.087,1.087),(.704,b,-1.087,1.087),
            (-.598,.598,-1.086,-.686),(-.598,.598,.686,1.086)
        ]):
            p=grid(x+np.linspace(start+.022,end-.022,63),y-.257,np.linspace(lo+.02,hi-.02,68))
            dist,material=trace(p,[0,1,0])
            # Both ventilation and timber are required. An unguarded
            # aperture or an uncut deck painted with squares must fail.
            name=f'capstan {x:g} bay {bay+1}'
            record(name+' air',np.mean(dist>.64),.032,.46)
            record(name+' bars',np.mean((material=='wood')&(dist<.57)),.18,.93)
        p=grid(x+np.linspace(-.491,.491,32),y-.21,np.linspace(-.49,.49,31))
        dist,_=trace(p,[0,1,0])
        record(f'capstan {x:g} support',np.mean(dist<.37),.99,1)
        # The fixed metal shoe must contact the bottom of the drum.
        p=grid(x+.49,y+.096,0)
        dist,_=trace(p,[0,1,0])
        record(f'capstan {x:g} shoe',dist[0],.004,.059)

    # 2019 frame 083728 has a panelled screen and clear lights, with a
    # working surface and range beyond. Test in both directions at each pane.
    for row in range(3):
        p=grid(15.672,4.407+row*.273,np.linspace(-1.26,1.26,7))
        d,_=trace(p,[1,0,0])
        record(f'galley sash row {row+1}',np.mean(d>.199),.99,1)
    p=grid(15.63,4.518,np.linspace(-1.47,1.47,8))
    d,kind=trace(p,[1,0,0])
    record('galley stiles',np.mean((kind=='paint')&(d<.167)),.99,1)
    p=grid([16.496,16.573,16.697,16.782],np.linspace(4.301,4.787,21),-1.03)
    d,_=trace(p,[0,0,1])
    record('working aisle',np.mean(d>2.06),.965,1)
    # The drive used to remain behind as a separate mesh after turning
    # the stove. Detect large iron parts intruding across the work top.
    p=grid(np.linspace(16.447,16.964,54),np.linspace(4.3,4.749,31),np.linspace(-.845,.845,32))
    d,mat=trace(p,[1,0,0])
    record('iron clear of food',np.mean((d<.04)&(mat=='metal')),0,.0003)
    p=grid(np.linspace(16.067,16.274,32),4.259,np.linspace(-1.28,1.28,53))
    d,_=trace(p,[0,-1,0])
    record('continuous counter',np.mean(d<.118),.992,1)
    for side in [-1,1]:
        # The secondary openings face the existing forecastle grille.
        # Test an upward cone as well as vertical clearance in each bay.
        p=grid(np.linspace(15.286,16.356,72),4.747,side*np.linspace(.224,.914,64))
        d,_=trace(p,[0,1,0])
        record(f'counter {side} through ceiling',np.mean(d>1.18),.14,.86)
        beams=[np.mean(trace(p,[dx,1,dz])[0]>4.8) for dx in (-.34,-.17,0) for dz in (0,-.108*side)]
        record(f'counter {side} through weather deck',max(beams),.014,.75)

    # View turned back to the mainmast in the same 2019 sequence.
    for label,y in [('middle',3.58),('upper',5.77)]:
        p=grid(np.linspace(-6.17,-4.93,43),y,np.linspace(-.906,.906,59))
        d,kind=trace(p,[0,-1,0])
        record('mainmast '+label+' air',np.mean(d>.71),.08,.48)
        record('mainmast '+label+' bars',np.mean((kind=='wood')&(d<.55)),.36,.92)

    return dict(scene=meta['sha256'],faces=len(mesh),tests=tests)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('shell',type=Path)
    parser.add_argument('--json',action='store_true')
    args=parser.parse_args()
    result=audit(args.shell)
    failed=[k for k,v in result['tests'].items() if not v['ok']]
    if args.json:
        print(json.dumps(result,indent=2))
    else:
        print(len(result['tests']),'geometry checks,',len(failed),'failed')
        for k in failed: print(k,result['tests'][k])
    if failed:
        raise SystemExit(1)
