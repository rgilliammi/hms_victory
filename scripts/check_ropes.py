"""lists every rope end that touches nothing: distance from each spline end to the nearest mesh surface or other rope"""
import bpy,os,sys
import numpy as np
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree
bpy.ops.wm.open_mainfile(filepath=os.path.abspath('Victory_in_a_Bottle.blend')); dg=bpy.context.evaluated_depsgraph_get()
vs=[];fs=[];SHIP=('Hull','Guns','Boats','Rigging','Spars','Sails')
for c in SHIP:
    for o in bpy.data.collections[c].objects:
        if o.type!='MESH': continue
        n=len(vs); M=o.matrix_local; vs+=[M@v.co for v in o.data.vertices]; fs+=[tuple(i+n for i in p.vertices) for p in o.data.polygons]
T=BVHTree.FromPolygons(vs,fs); S=[]
for o in bpy.data.objects:
    if o.type=='CURVE' and o.name.startswith('Ropes_'):
        for sp in o.data.splines: S.append((o.name,np.array([p.co[:3] for p in sp.points]),max(sp.points[0].radius,.0)))
A=np.concatenate([s[1][:-1] for s in S]); B=np.concatenate([s[1][1:] for s in S]); I=np.concatenate([np.full(len(s[1])-1,i) for i,s in enumerate(S)]); R=np.array([s[2] for s in S])[I]; D=B-A; L=np.maximum((D*D).sum(1),1e-12)
bad=[]
for i,(n,P,r) in enumerate(S):
    if np.linalg.norm(P[0]-P[-1])<.02 or (r<.0145 and r>.0125 and np.linalg.norm(P[0]-P[-1])<1.3): continue   # loops; reef points hang free by design
    for e in(0,-1):
        q=P[e]; h=T.find_nearest(V(q)); dm=h[3]-r if h[0] else 9
        if dm<.06: continue
        t=np.clip(((q-A)*D).sum(1)/L,0,1); d=np.linalg.norm(q-A-D*t[:,None],axis=1)-R-r; d[I==i]=9
        # another loose end meeting it doesn't count unless that rope continues or is itself attached: keep simple, flag > 6cm
        if min(d.min(),dm)>.12: bad.append((round(float(min(d.min(),dm)),2),n,[round(float(x),1) for x in q],[round(float(x),1) for x in P[0 if e else -1]],round(r,3)))
print('ends',2*len(S),'loose',len(bad))
for b in sorted(bad,key=lambda b:-b[0]): print(b)
