"""Project fixed furnishings onto each deck in local metres. Run after prepare.mjs."""
import numpy as np,cv2,struct,json,gzip,sys
from pathlib import Path
inp,out,probe,dstField=map(Path,sys.argv[1:5])
field=np.frombuffer(probe.read_bytes(),np.uint8).reshape(100,40,2,160,2,4).mean((2,4)).round().astype('u1')
with dstField.open('xb') as o:o.write(gzip.compress(field.tobytes(),compresslevel=6,mtime=0))
levels=np.array([-6.15,-1.75,.62,2.9,5.1,7.25,9.45])
width,height=2048,512
contact=np.zeros((7,height,width),np.uint8)
shade=contact.copy()
def paint(p):
 x,y,z=p.mean(axis=1).T
 sheer=np.where(x<3,1.6*((x-3)/31)**2,.95*((x-3)/25)**2)
 crown=.16*(1-(z/7.5)**2)
 for i,d in enumerate(levels):
  rel=y-d-crown-sheer*np.clip((d+2)/3.2,0,1)**2*(3-2*np.clip((d+2)/3.2,0,1))
  near=(rel>.019)&(rel<1.27)&(abs(z)<8)
  if d==9.45:near&=x< -16
  if not near.any():continue
  xy=p[near][:,:,[0,2]]
  uv=np.rint((xy+[33,8])*32).astype(np.int32)
  flat=rel[near]
  for k,value in [(.09,254),(.36,167),(1.27,79)]:
   mask=flat<=k
   if not mask.any():continue
   temp=np.zeros_like(contact[i])
   for tri in uv[mask]:cv2.fillConvexPoly(temp,tri,value)
   r={.09:1.15,.36:3.8,1.27:10.}[k]
   np.maximum(contact[i],cv2.GaussianBlur(temp,(0,0),r),out=contact[i])
  if i>=4:
   mask=(rel>.03)&(rel<4.7)&(abs(z)<8)
   v=p[mask]
   pixels=np.rint((v[:,:,[0,2]]+[33,8]-(v[:,:,1:2]-y[mask,None,None]+rel[mask,None,None])*[.63,.68])*32).astype(np.int32)
   for tri in pixels:cv2.fillConvexPoly(shade[i],tri,220)
with gzip.open(inp,'rb') as f:
 l=struct.unpack('<I',f.read(4))[0]
 head=json.loads(f.read(l));f.read(-l%4)
 for name,n,count,low in head['parts']:
  f.read(n%2*2)
  points=np.frombuffer(f.read(n*6),'<i2').reshape(-1,3)/450.
  f.read(n*12)
  idx=np.frombuffer(f.read(count*4),'<u4').reshape(-1,3)
  f.read(low*4)
  if name.startswith('cell/'):paint(points[idx])
  if name.startswith('gun/'):
   for g in head['guns']:
    if name!='gun/'+g['k']+'/'+str(g['shift']):continue
    b=g['base']
    base=np.array([b['x'],b['z']])
    v=np.array([b['dx'],b['dz']])
    corners=np.array([[a,c] for a,c in [(-.27,-.47),(-.27,.47),(1.39,.47),(1.39,-.47)]])
    uv=base+corners@np.array([v,[-v[1],v[0]]])*b['scale']
    i=np.argmin(abs(levels-b['level']))
    cv2.fillConvexPoly(contact[i],np.rint((uv+[33,8])*32).astype(np.int32),170)
for i in range(7):
 shade[i]=cv2.GaussianBlur(shade[i],(0,0),1.7)
 contact[i]=cv2.GaussianBlur(contact[i],(0,0),.9)
buf=np.stack([contact,shade],axis=-1)
# Hold through lower gun deck have contact only. Pair their red channels.
assert not buf[:4,:,:,1].any()
buf=np.concatenate((np.stack((buf[:4:2,:,:,0],buf[1:4:2,:,:,0]),axis=-1),buf[4:]))
with out.open('xb') as dst:dst.write(gzip.compress(buf.tobytes(),compresslevel=6,mtime=0))
print(out.stat().st_size,buf.mean(axis=(1,2)))
