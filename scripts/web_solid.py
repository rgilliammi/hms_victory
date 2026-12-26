"""Collision grid for walking the ship in the web scene: 12.5 cm voxels rasterised from web/public/ship/ship.glb.
Writes web/public/ship/solid.vox (gzip, one bit per voxel, x fastest, then z, then y)."""
import bpy,numpy as np,json,gzip,os,time
T0=time.time(); bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=os.path.abspath('web/public/ship/ship.glb'))
S=.125; O=np.array((-33.,-6.75,-8.)); N=np.array((544,288,128)); G=np.zeros((N[1],N[2],N[0]),bool)     # y,z,x
SOFT={'cloth','flame','lamp','canvas'}; J=json.load(open('web/public/ship/ship.json'))
def tris(o,want=lambda n:True):
    me=o.data; me.calc_loop_triangles(); v=np.empty(len(me.vertices)*3); me.vertices.foreach_get('co',v); v=v.reshape(-1,3)
    t=np.empty(len(me.loop_triangles)*3,int); me.loop_triangles.foreach_get('vertices',t); mi=np.empty(len(me.loop_triangles),int); me.loop_triangles.foreach_get('material_index',mi)
    ok=np.array([m.name.replace('W_','').split('.')[0] not in SOFT for m in me.materials])[mi]; return v,t.reshape(-1,3)[ok]
Z=lambda v:np.stack([v[:,0],v[:,2],-v[:,1]],1)                                   # Blender to web axes
def fill(P):                                                                      # P: triangles x 3 x 3
    lo=P.min(1); hi=P.max(1); P=P[((hi>O)&(lo<O+N*S)).all(1)]
    e=np.maximum(np.linalg.norm(P[:,1]-P[:,0],axis=1),np.linalg.norm(P[:,2]-P[:,0],axis=1)); e=np.maximum(e,np.linalg.norm(P[:,2]-P[:,1],axis=1)); k=np.maximum(1,np.ceil(e/(S*.6)).astype(int))
    for n in np.unique(k):
        Q=P[k==n]; a,b=np.meshgrid(np.arange(n+1),np.arange(n+1)); m=a+b<=n; a=a[m]/n; b=b[m]/n; c=1-a-b
        for i in range(0,len(Q),max(1,4000000//len(a))):
            q=Q[i:i+max(1,4000000//len(a))]; p=q[:,0,None]*c[:,None]+q[:,1,None]*a[:,None]+q[:,2,None]*b[:,None]; w=np.floor((p.reshape(-1,3)-O)/S).astype(int); w=w[((w>=0)&(w<N)).all(1)]; G[w[:,1],w[:,2],w[:,0]]=True
for o in list(bpy.data.objects):
    if o.type!='MESH' or o.name.startswith(('Sail_','Rudder','Bell')): continue
    v,t=tris(o); v=np.c_[v,np.ones(len(v))]@np.array(o.matrix_world).T; v=Z(v[:,:3])
    if o.name.startswith('Gun_') or (o.parent and o.parent.name.startswith('Gun_')):
        k=(o.name if o.name.startswith('Gun_') else o.parent.name)[4:].split('.')[0]
        for g in J['guns']:
            if g['k']==k: M=np.array(g['m']).reshape(4,4).T; fill((np.c_[v,np.ones(len(v))]@M.T)[:,:3][t])
    else: fill(v[t])
    print('solid',o.name,len(t))
b=np.packbits(G.ravel(),bitorder='little').tobytes(); open('web/public/ship/solid.vox','wb').write(gzip.compress(b,9)); print('solid done',G.sum(),os.path.getsize('web/public/ship/solid.vox'),time.time()-T0)
