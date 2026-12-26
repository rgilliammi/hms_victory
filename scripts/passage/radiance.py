"""Run after asset changes. Distances and sampling grid are in metres in ship space."""
import sys, pathlib
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parent.parent/'yard'))
from geo import *
from scipy.ndimage import gaussian_filter,map_coordinates
from scipy.spatial import cKDTree
import time
def geometry(root):
 for k,t,p,f in meshes(root):
  if k=='outside' and t=='paint':
   # Approximate the clear aperture in the offline irradiance pass only.
   x,y,z=p[f].mean(1).T
   keep=np.ones(len(f),bool)
   for a,b,c,d,r in [(-31.52,6.424,1.205,.0163,.31),(-31.955,8.569,1.193,.0173,.19),(-32.413,10.601,1.111,.0197,.226)]:
    h=y-b+.002*z*z
    keep&=~((abs(x-a-d*z*z+r*h)<.032)&(abs(h)<.48)&(abs(z-np.clip(np.round(z/c),-4,4)*c)<.35))
   f=f[keep]
  yield k,t,p,f

def bake(root,dst):
 start=time.time()
 s,ids,names=scene(geometry(root))
 lamps=np.array(json.loads((root/'ship.json').read_bytes())['lamps'],dtype='f')
 # Pack X,Z,Y in that order. A 20 cm grid samples both sides of each passage.
 y,z,x=np.mgrid[:100,:80,:320].astype('f')
 points=np.stack((x-165+.5,y-35+.5,z-40+.5),-1).reshape(-1,3)*.20
 field=np.zeros((len(points),4),'f')
 # Probe visibility, ambient openness and incident energy from the closest lights.
 N=72
 i=np.arange(N);v=(i+.5)*2/N-1
 h=(1-v**2)**.5
 rays=np.stack((np.sin(i*2.39996)*h,v,np.cos(i*2.39996)*h),1).astype('f')
 tree=cKDTree(lamps)
 rng=np.random.default_rng(1805)
 for j in range(0,len(points),16384):
  a=points[j:j+16384]
  out=field[j:j+len(a)]
  dist,idx=tree.query(a,k=4)
  for d,ix in zip(dist.T,idx.T):
   delta=lamps[ix]-a
   direction=(delta/np.maximum(d[:,None],.001)).astype('f')
   hit=s.run(a,direction,output=1)['tfar']
   out[:,2]+=np.where((hit+.18>=d)&(d<6),1/(.49+d*d),0.)
  # Rotate the quadrature per probe to suppress streaks from small openings.
  theta=rng.random((len(a),1))*6.283
  c=np.cos(theta);sine=np.sin(theta)
  dirs=np.stack((rays[:,0]*c+rays[:,2]*sine,np.broadcast_to(rays[:,1],(len(a),N)),rays[:,2]*c-rays[:,0]*sine),-1).reshape(-1,3).astype('f')
  hit=s.run(a.repeat(N,axis=0),dirs,output=1)
  d=hit['tfar'].reshape(-1,N)
  openSky=(hit['primID'].reshape(-1,N)<0)*(rays[:,1].clip(0,1)*1.4+.24)
  out[:,0]=openSky.mean(1)
  out[:,1]=1-np.exp(-d*2.85).mean(1)
  if j%262144==0:print('Probes',j,round(time.time()-start),flush=True)
 shape=(100,80,320)
 field=field.reshape(*shape,4)
 for i,sigma in enumerate([.85,.44,.68]):
  field[...,i]=gaussian_filter(field[...,i],sigma)
 # Gather first-bounce irradiance from other visible surfaces.
 bounce=field[...,3].reshape(-1)
 source=field[...,0]+np.minimum(field[...,2],1)*.09
 for j in range(0,len(points),16384):
  a=points[j:j+16384]
  dirs=np.tile(rays[1::4],(len(a),1))
  origins=a.repeat(18,0)
  d=s.run(origins,dirs,output=1)['tfar']
  q=origins+dirs*(d.clip(.105,5)-.105)[:,None]
  coords=(q*5+[164.5,34.5,39.5])[:,[1,2,0]].T
  incoming=map_coordinates(source,coords,order=1,mode='nearest')
  bounce[j:j+len(a)]=(incoming*np.exp(-.19*d)).reshape(-1,18).mean(1)
 field[...,3]=gaussian_filter(field[...,3],.75)
 field[...,2]*=.65
 print('Exposure percentiles',np.percentile(field.reshape(-1,4),[5,50,95],axis=0),flush=True)
 with open(dst/'probes.bin','xb') as f:f.write(np.rint(np.sqrt(field.clip(0,1))*255).astype('u1').tobytes())
 print('Completed in',round(time.time()-start,1),'s')
if __name__=='__main__':bake(Path(sys.argv[1]),Path(sys.argv[2]))
