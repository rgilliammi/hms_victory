"""Seat the four slings of each mess board in unobstructed deck timber.

Work in the static, fully assembled viewer shell, including the fitted
hanging knees and beam profiles. Ignore the old cordage itself. Check the
full rope diameter and the upper iron eye separately.
"""
import argparse
import hashlib
import json
from pathlib import Path
import numpy as np
from embreex.mesh_construction import TriangleMesh
from embreex.rtcore_scene import EmbreeScene

ROOT = Path(__file__).resolve().parents[2]
F = np.float32


def stations(original=False):
    # A legacy pair at the inboard end supplies each original table datum.
    f = np.fromfile(ROOT/'web/public/ship/ropes.bin', '<f4').reshape(-1,12)
    legs = f[(abs(f[:,3]-.009)<.0001) & (abs(f[:,2])>2.5) &
             (abs(f[:,2]-f[:,6])<.002) & (abs(abs(f[:,0]-f[:,4])-.13)<.002) &
             (f[:,5]-f[:,1]>1.1) & (f[:,5]<6.5)]
    lines = []
    for l in legs:
        side = int(np.sign(l[0]-l[4]))
        x, y, z = l[0]-side*.25, l[1]-.01, l[2]+np.sign(l[2])*.9
        for d in [-1,1]:
            inset = {13:.115, 200:.20}.get(round(x*10),0) if not original and d==np.sign(z) else 0
            q = z+d*(.89-inset)
            h = 2.9 if y<3 else 5.1
            deck = h+(1.6*((3-x)/31)**2 if x<3 else .95*((3-x)/25)**2)+.16*(1-(q/7.5)**2)
            key = f'{round(x*10)}/{int(np.sign(z))}'
            lines.append((key, (d+1)+(side+1)//2, [x+side*.258,y+.031,q],
                          [x+side*.09,deck-.04,q],side,d))
    assert len(lines)==160
    return lines


def pendants():
    f = np.fromfile(ROOT/'web/public/ship/ropes.bin', '<f4').reshape(-1,12)
    fixed = ((abs(f[:,3]-.006)<.0001) & (abs(f[:,2]-f[:,6])<.002) &
             (abs(f[:,0]-f[:,4])<.003) & (f[:,5]<8.5))
    length = f[:,5]-f[:,1]
    return f[fixed & ((abs(length-.18)<.002)|(abs(length-.15)<.002)),:3]


class Frame:
    def __init__(self, src):
        meta = json.loads((src/'shell.json').read_bytes())
        with (src/'shell.bin').open('rb') as data:
            if hashlib.file_digest(data,'sha256').hexdigest()!=meta['sha256']:
                raise ValueError('Shell identity changed')
        m = np.fromfile(src/'shell.bin','<i2').reshape(meta['total'],10)
        kinds = np.array(meta['kinds'])
        keep = np.isin(m[:,-1], np.flatnonzero(np.isin(kinds,['deck','paint','wood','metal'])))
        self.types = kinds[m[keep,-1]]
        self.scene = EmbreeScene()
        self.mesh = TriangleMesh(self.scene,m[keep,:9].reshape(-1,3,3).astype(F)/1000)

    def cast(self,p,q):
        p, q = np.ascontiguousarray(p,F), np.ascontiguousarray(q,F)
        v = q-p
        d = np.linalg.norm(v,axis=1)
        hit = self.scene.run(p,v/d[:,None],output=1)
        n = hit['Ng']
        n /= np.linalg.norm(n,axis=1).clip(.000001)[:,None]
        return hit['tfar'], self.types[hit['primID']], n, d

    def fit(self,lines):
        p = np.array([l[2] for l in lines], F)
        q = np.array([l[3] for l in lines], F)
        t, _, _, d = self.cast([l[2] for l in stations(True)], [l[3] for l in stations(True)])
        print('Old endpoints >10 cm beyond first hit:',sum(t+.1<d))
        side = np.array([l[4] for l in lines])
        end = np.array([l[5] for l in lines])
        # Prefer an eye under the beam. Where the knee occupies its
        # underside, lead inboard to a clear fastening or foot of the knee.
        delta = np.array([(dx,dz) for dx in np.arange(-.04,.411,.035)
                          for dz in np.arange(-.47,.211,.034)], F)
        k = len(delta)
        aim = np.repeat(q,k,axis=0)
        aim[:,0] += np.tile(delta[:,0],len(lines))*np.repeat(side,k)
        aim[:,2] += np.tile(delta[:,1],len(lines))*np.repeat(end,k)
        a = np.repeat(p,k,axis=0)
        t,kind,n,d = self.cast(a,aim)
        feasible = (t<d+.073)&(t>.184)&(abs(n[:,1])>.79)&np.isin(kind,['deck','paint'])
        at = a+(aim-a)*np.minimum(t/d,1.2)[:,None]
        # The seat for an eye must lie in continuous supporting timber.
        for angle in np.arange(8)*np.pi/4:
            delta = np.array([np.cos(angle),0,np.sin(angle)],F)
            pts = at+delta*.022
            span = np.array([0,.07,0],F)
            first,other,normal,_ = self.cast(pts-span,pts+span)
            feasible &= (other==kind)&(abs(first-.07)<.013)&(abs(normal[:,1])>.72)
        b = at-[0,.065,0]
        feasible &= self.clear(a,b)
        # Spread paired eyes and avoid straying over neighbouring benches.
        offset = at-q.repeat(k,axis=0)
        reach = np.linalg.norm((b-a)[:,[0,2]],axis=1)
        feasible &= reach < (b-a)[:,1]*.58
        cost = (abs(offset[:,0])+.84*abs(offset[:,2])+
                .42*abs(offset[:,1])+.15*reach+.52*(1-abs(n[:,1]))
                +.19*(kind=='deck'))
        cost[~feasible] = np.inf
        cheapest = np.argmin(cost.reshape(-1,k),1)+np.arange(len(p))*k
        eyes = at[cheapest].round(4)
        for i, item in enumerate(cheapest):
            if not feasible[item]:
                print('No attachment', i, lines[i])
        print('Target',eyes[36], 'supports',dict(zip(*np.unique(kind[cheapest],return_counts=True))))
        if not feasible[cheapest].all():
            raise ValueError('No safe lead')
        return eyes

    def clear(self,a,b,radius=.014):
        valid = np.ones(len(a),bool)
        for i in range(13):
            angle = i*np.pi/6
            delta = np.array([np.cos(angle),0,np.sin(angle)],F)*(radius if i else 0.)
            first,_,_,d = self.cast(a+delta,b+delta)
            valid &= first>d
        return valid

    def bores(self,feet):
        # The shell omits cordage. A clear 22 mm cylinder must cross both
        # pieces of wood. The lining has to be present in the top and batten.
        feet = np.asarray(feet, F)
        free = self.clear(feet, feet-[0,.135,0], .011)
        sleeves = np.ones(len(feet), bool)
        for height in (.031, .082):
            p = feet-[0,height,0]
            for direction in ([.03,0,0],[-.03,0,0],[0,0,.03],[0,0,-.03]):
                dist,kind,_,_ = self.cast(p,p+direction)
                sleeves &= (dist>.011)&(dist<.0145)&(kind=='metal')
        return free, sleeves

    def verify(self, lines, eyes, radius=.014):
        p = np.array([l[2] for l in lines], F)
        e = np.array(eyes,F)
        ok = self.clear(p,e-[0,.065,0],radius)
        # The iron ring and its mounting plate now occupy the final 65 mm.
        # Trace inside the plate, just below its seat, to the supporting timber.
        gap = e-[0,.006,0]
        dist,kind,n,d = self.cast(gap,e+[0,.06,0])
        ok &= (abs(dist-.006)<.004)&np.isin(kind,['deck','paint'])&(abs(n[:,1])>.7)
        diff = np.linalg.norm(e[:,None]-e[None,:],axis=-1)
        ok &= (diff+.5*np.eye(len(p))).min(axis=1)>.063
        print('Full sections clear, supported and separated',int(ok.sum()),'of',len(lines))
        if not ok.all():
            raise ValueError(f'Check installed leads {np.where(~ok)[0]}')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('shell', type=Path)
    parser.add_argument('--output', type=Path)
    parser.add_argument('--pendants',action='store_true')
    args = parser.parse_args()
    frame = Frame(args.shell)
    if args.pendants:
        pts=pendants()+[0,.019,0]
        if len(pts)!=27:
            raise ValueError('Drift in lantern assembly')
        if not args.output:
            leads=json.loads((args.shell/'shell.json').read_bytes())['pendants']
            if len(leads)!=len(pts):
                raise ValueError('Missing pendant')
            for p,r in zip(pts,leads):
                if np.linalg.norm(p-r['foot'])>.002 or abs(r['end']-r['eye'][1]+.065)>.001:
                    raise ValueError('Disconnected pendant')
            frame.verify([(None,None,r['foot']) for r in leads],[r['eye'] for r in leads],.009)
            return
        t,k,n,_=frame.cast(pts,pts+[0,.85,0])
        for i in range(len(t)):
            if not (.1<t[i]<.9 and abs(n[i,1])>.8 and k[i] in ('deck','paint')):
                raise ValueError(f'Check lantern {pts[i]} {k[i]} {n[i]} {t[i]}')
        result=np.round(pts+np.stack([t*0,t,t*0],axis=1),4)
        if args.output:
            frame.verify([(None,None,p) for p in pts], result,.009)
            with args.output.open('x') as out:
                out.write('[\n  '+',\n  '.join(json.dumps(line.tolist()) for line in result)+'\n]\n')
        return
    lines = stations()
    if args.output:
        eyes = frame.fit(lines)
        data = {}
        for (key,corner,*_), eye in zip(lines,eyes):
            data.setdefault(key,[None]*4)[corner]=[round(float(v),4) for v in eye]
        frame.verify(lines,eyes)
        with args.output.open('x') as out:
            out.write('{\n'+',\n'.join(f'  "{k}": {json.dumps(v)}' for k,v in data.items())+'\n}\n')
    else:
        data = json.loads((ROOT/'web/src/materials/messEyes.json').read_bytes())
        actual=json.loads((args.shell/'shell.json').read_bytes()).get('slings',[])
        if len(actual)!=160:
            raise ValueError('Re-export the assembled viewer with its slings')
        by_id={(row['key'],row['corner']):row for row in actual}
        for key,corner,foot,*_ in lines:
            row=by_id[key,corner]
            if np.linalg.norm(np.array(foot)-row['foot'])>.002 or data[key][corner]!=row['eye']:
                raise ValueError(f'Stale footing or iron eye {key} {corner}')
        frame.verify([(r['key'],r['corner'],r['foot']) for r in actual],[r['eye'] for r in actual])
        free, sleeves = frame.bores([r['foot'] for r in actual])
        print('Open bores',int(free.sum()),'complete sleeves',int(sleeves.sum()),'of',len(actual))
        if not (free & sleeves).all():
            raise ValueError(f'Check bores {np.where(~(free & sleeves))[0][:12]}')


if __name__=='__main__':
    main()
