"""Measure the shell after runtime fairing. Run with geo.py and an empty export dir."""
import sys, pathlib
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parent.parent/'yard'))
from geo import *

def offsets(root,step,rake=0,fit=True):
    parts={t:(p,f) for k,t,p,f in meshes(root/'web/public/ship') if k=='outside' and t in ('copper','hull','wood')}
    p,f=parts['hull']
    table=np.array(json.loads((root/'web/src/materials/sections.json').read_bytes()))
    x,y,z=p.T
    sel=(x>=-27)&(x<28)&(y>=-7)&(y<0)&(abs(z)>=.42)
    u,v=2*(x[sel]+27),2*(y[sel]+7)
    i,j=u.astype(int),v.astype(int)
    a,b=u-i,v-j
    z[sel]+=np.sign(z[sel])*((1-b)*((1-a)*table[j,i]+a*table[j,i+1])+b*((1-a)*table[j+1,i]+a*table[j+1,i+1]))
    # Fair the immersed body between the old offsets, preserving the keel, posts and all ports.
    shape=np.sin(np.pi*np.clip(-y/7.4,0,1)).clip(0,1)**1.35
    z*=1-rake*shape*np.minimum(1.,abs(z)/2)
    def rise(y):
        if fit:y+=.62*np.clip((-y-5.6)/2.46,0,1)**1.35
    rise(y)
    vv=[p];ff=[f]
    for k in ('copper','wood'):
        v,t=parts[k];t=t[(v[t,1].max(axis=1)<-7.29)]
        rise(v[:,1])
        ff.append(t+sum(map(len,vv)));vv.append(v)
    # Include the detached helm surface at midships helm. Do not count fittings twice.
    b=(root/'web/public/ship/ship.glb').read_bytes()
    n=struct.unpack_from('<I',b,12)[0]
    J=json.loads(b[20:20+n])
    rudder=next(o for o in J['nodes'] if o.get('name')=='Rudder')
    for p in J['meshes'][rudder['mesh']]['primitives']:
        r=J['bufferViews'][p['extensions']['KHR_draco_mesh_compression']['bufferView']]
        i=n+28+r.get('byteOffset',0)
        data=DracoPy.decode(b[i:i+r['byteLength']])
        v=data.points.copy();rise(v[:,1])
        ff.append(data.faces.astype('i')+sum(map(len,vv)));vv.append(v)
    scene=rtcore_scene.EmbreeScene()
    hull=TriangleMesh(scene,np.vstack(vv),np.vstack(ff).astype('i'))
    xs=np.arange(-31+step/2,32,step)
    ys=np.arange(-8.1+step/2,.8,step)
    pts=np.stack(np.meshgrid(xs,ys),axis=-1).reshape(-1,2)
    extent=np.zeros(len(pts))
    for s in (-1,1):
        ray=np.column_stack([pts,np.full(len(pts),s*10)]).astype('f')
        hit=scene.run(ray,np.tile([0.,0.,-s],(len(pts),1)).astype('f'),output=1)
        extent+=np.where(hit['primID']>=0,10-hit['tfar'],0)
    return xs,ys,extent.reshape(len(ys),len(xs))

def measure(root,step,rake,fit=True):
    xs,ys,width=offsets(root,step,rake,fit)
    def plane(h,slope=0):
        mask=((h-xs*slope-ys[:,None])/step+.5).clip(0,1)
        mass=mask*width*(1.025*step**2)
        return mass.sum(),(mass*xs).sum()/mass.sum(),(mass*ys[:,None]).sum()/mass.sum()
    def balance(slope):
        lo,hi=-1.5,.75
        for _ in range(25):
            h=(lo+hi)/2
            if plane(h,slope)[0]<3556:lo=h
            else:hi=h
        return h,plane(h,slope)

    return xs,ys,width,plane,balance
def export(root,dst):
    _,_,_,original,_=measure(root,.025,0,False)
    rake=0.
    for step in [.05,.05,.025,.025,.025]:
        xs,ys,w,plane,balance=measure(root,step,rake)
        if step==.025 and abs(plane(0)[0]-3556)<.25:break
        rake+=(plane(0)[0]-3556)/2070
    else:raise ValueError('Failed to converge')
    print('rake',rake)
    # Coarse clearance gauge, with fine sampling at changes in the run.
    X=np.arange(-30,30.1,.25);Y=np.arange(-7.75,.51,.125)
    frame=np.array([np.interp(X,xs,row/2) for row in w])
    B=np.stack([np.interp(Y,ys,row) for row in frame.T],1)
    with (dst/'lining.json').open('x') as out:json.dump(B.round(4).tolist(),out,separators=(',',':'))

    def solve():
        # Retain the design-condition centre for balanced longitudinal stores.
        target=plane(0)[1]
        slope=0
        for _ in range(3):
            h,q=balance(slope)
            water=np.array([np.interp(h-x*slope,ys,row) for x,row in zip(xs,w.T)])
            f=(xs*water).sum()/water.sum()
            I=((xs-f)**2*water).sum()*.025
            slope+=(q[1]-target)*3556/(1.025*I)
        h,q=balance(slope)
        return h,q,slope,water,f
    h,q,slope,W,F=solve()
    blocks=[]
    for lo in np.arange(-30,30,5):
        keep=(xs>=lo)&(xs<lo+5); a=W[keep]
        if not a.sum():continue
        blocks.append([round(n,5) for n in [(xs[keep]*a).sum()/a.sum(),a.sum()*.025,((a**3).sum()/(12*a.sum()))**.5]])
    J=json.loads((root/'web/public/ship/ship.json').read_bytes())
    sills=[p['h'][1]-p['hh']-.030-h+p['h'][0]*slope for p in J['lids'] if p['t']=='LGD']
    report={'loadT':3556,'rho':1.025,'rootY':-h,'pitch':np.arctan(slope),'LCG':q[1],'LCF':F,'waterplaneM2':W.sum()*.025,
        'minSillM':min(sills),'rake':rake,'oldMassT':original(.05)[0],'keelDraftM':7.44+h,'keelRise':.62,'waterSamples':blocks}
    # Validate at a second grid spacing with no re-fit.
    X,Y,B,test,_=measure(root,.05,rake)
    report['checkT']=test(h,slope)[0]
    assert abs(report['checkT']-3556)<2
    print({k:round(float(v),6) for k,v in report.items() if k!='waterSamples'})
    with (dst/'load.json').open('x') as out:json.dump(report,out,indent=2)
    with (dst/'offsets.csv').open('x') as out:
        np.savetxt(out,np.column_stack([xs,W,h-xs*slope]),fmt='%.5f',header='station_m,waterplane_width_m,waterline_y_m',delimiter=',',comments='')
if __name__=='__main__':export(*map(Path,sys.argv[1:]))
