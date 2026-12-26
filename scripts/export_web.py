"""Builds the ship afresh with every moving part tagged, bakes sky and lantern light into the
vertices, and writes web/public/ship/{ship.glb,ropes.bin,ship.json}. Web axes: x forward, y up, z starboard."""
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from preview import *; clean(); import time,json; T0=time.time()
import core
from mathutils.kdtree import KDTree
from materials import build_materials; import hull,rig,interior
SAMP=int(os.environ.get('BAKE','160')); OUT='web/public/ship'; os.makedirs(OUT,exist_ok=True)
C=lambda p:[round(float(p[0]),4),round(float(p[2]),4),round(-float(p[1]),4)]
RP=hull.ROPES; CTX=['static']; REC=[]; YR={}; SAILS={}; BLKC=[]; LID=[]; PEND=[]
BONES=['static']+[f'{m}_{k}' for m,ks in(('fore','ctgr'),('main','ctgr'),('mizzen','ctg')) for k in ks]+['driver','jib','fore_topmast_staysail','flying_jib']; BI={n:i for i,n in enumerate(BONES)}
SB=lambda n:BI[n.replace('course','c')]
RM=['rope_run','rope_stand','rope_net','boltrope','rope_lanyard','rope_cable','iron']
# --- recorders
def r_add(s,pts,r,mat='rope_run'): REC.append((CTX[-1],[V(p) for p in pts],float(r),mat,0.))
def r_line(s,a,b,r,mat='rope_run',sag=0.,n=None):
    a,b=V(a),V(b); L=(b-a).length; lid=CTX[-1]=='hull' and r==.014 and sag==.02
    if mat=='rope_run' and L>3: sag=max(sag,random.uniform(.0015,.009))
    REC.append(('lid' if lid else CTX[-1],[a,b],float(r),mat,float(sag)))
core.Ropes.add=r_add; core.Ropes.line=r_line
def ctx(mod,name,tag,pre=None):
    f=getattr(mod,name)
    def w(*a,**k):
        CTX.append(tag(a) if callable(tag) else tag); i=len(rig.BLK)
        try:
            if pre: pre(a,k)
            return f(*a,**k)
        finally: CTX.pop()
    setattr(mod,name,w)
for n in('build_masts','bowsprit','shrouds','stays','anchors'): ctx(rig,n,'static')
def pre_sq(a,k): n,hc,hw,fp,fs=a[:5]; yd,yn=k['yd']; f=(fp+fs)/2; SAILS[n]=dict(type='square',o=C(hc),u=C(yd),n=C(yn),hw=hw,H=(hc-f).length,foot=C(f),p=C(fp),s=C(fs))
def pre_tri(a,k): SAILS[a[0]]=dict(type='stay',tack=C(a[1]),head=C(a[2]),clew=C(a[3]))
def pre_gaff(a,k): SAILS[a[0]]=dict(type='gaff',tack=C(a[1]),throat=C(a[2]),peak=C(a[3]),clew=C(a[4]))
for n,p in(('square_sail',pre_sq),('tri_sail',pre_tri),('gaff_sail',pre_gaff)): ctx(rig,n,lambda a:('sail',a[0]),p)
_y=rig.yard
def yard(g,m,k):
    a=len(g.v); CTX.append(('yard',f'{m.name}_{k}')); r=_y(g,m,k); CTX.pop(); YR[f'{m.name}_{k}']=(a,len(g.v)); return r
rig.yard=yard
_b=rig.block
def block(p,s=.16,d=(0,0,1)): BLKC.append(CTX[-1]); _b(p,s,d)
rig.block=block
_t=core.Geo.tube
core.Geo.tube=lambda s,pts,r,mat,n=10,caps=True:_t(s,pts,r,mat,8 if mat=='hammock' else n,caps)
_bx=core.Geo.box
def box(s,c,size,mat,M=None):
    if s.name=='Hull_structure' and mat=='port_red' and size[0]==.055: LID.append((len(s.v)-8,V(c),M.copy(),size))
    _bx(s,c,size,mat,M)
core.Geo.box=box
# --- build
build_materials(); CTX.append('hull'); hull.build_hull(); CTX.append('auto'); rig.rig(); print('built ship',time.time()-T0)
D=bpy.data.objects
# --- port lids become data; their boxes leave the hull mesh
import bmesh
def split(o,mask,name):
    """moves the faces whose vertices are all in mask to a new object"""
    me=o.data; bm=bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table(); kill=[f for f in bm.faces if not all(mask[v.index] for v in f.verts)]
    b2=bm.copy(); bmesh.ops.delete(b2,geom=[b2.faces[f.index] for f in kill] if not b2.faces.ensure_lookup_table() else [],context='FACES'); n=None
    if name: m2=me.copy(); b2.to_mesh(m2); n=bpy.data.objects.new(name,m2); coll('Moving').objects.link(n)
    keep=[f for f in bm.faces if all(mask[v.index] for v in f.verts)]; bmesh.ops.delete(bm,geom=keep,context='FACES_ONLY'); bm.to_mesh(me); bm.free(); b2.free(); return n
co=lambda o:np.array([v.co[:] for v in o.data.vertices])
hs=D['Hull_structure']; P=co(hs); mk=np.zeros(len(P),bool)
for a,*_ in LID: mk[a:a+32]=True
split(hs,mk,None); lids=[]; it=iter(LID)
for nm,sill,w,h,xs,gs,lid in hull.PORTS:
    if not lid: continue
    for sd in(1,-1):
        for x in xs:
            _,c,R,_s=next(it); F=hull.hframe(x,sill+h+.03,sd)[1]; H=hull.hp(x,sill+h+.03,0,sd)[0]+F@V((.05,0,0)); dn=-(R@V((0,0,1))); lids.append(dict(t=nm,s=sd,h=C(H),n=C(F.col[0]),a=C(F.col[1]),w=w,hh=h,open=round(math.atan2(dn.dot(F.col[0]),-dn.z if abs(dn.z)>0 else 0),3)))
P=co(hs); mv=split(hs,(np.abs(np.abs(P[:,1])-.18)<.002)&(P[:,0]<-27.2)&(P[:,2]<3.6),'Rudder')
dk=D['Decks']; xw=hull.XPOOP+1.5; zw=hull.dz(xw,hull.QD)+1.15; P=co(dk); mah=[i for i,m in enumerate(dk.data.materials) if m.name=='mahogany'][0]; brs=[i for i,m in enumerate(dk.data.materials) if m.name=='brass'][0]
def vm(o,mi): q=np.zeros(len(o.data.vertices),bool); [q.__setitem__(list(f.vertices),True) for f in o.data.polygons if f.material_index==mi]; return q
split(dk,vm(dk,mah)&(np.abs(P[:,0]-xw)<.78)&(np.hypot(P[:,1],P[:,2]-zw)<1.08),'Wheel')
xb=hull.XFC+.35; zb=hull.dz(xb,hull.QD)+2.5; P=co(dk); split(dk,vm(dk,brs)&(np.abs(P[:,0]-xb)<.36)&(np.abs(P[:,2]-zb)<.7),'Bell')
sp=D['Spars']; P=co(sp); bone=np.zeros(len(P),int)
for n,(a,b) in YR.items(): bone[a:b]=BI[n]
Z=rig.MIZ; bm_=V((-math.cos(.36)*math.cos(.13),-math.sin(.36)*math.cos(.13),math.sin(.13))); gf=V((-math.cos(.42)*math.cos(.60),-math.sin(.42)*math.cos(.60),math.sin(.60))); ja=Z.p(13.6)-V((.45,0,0)); ga=Z.p(22.0)-V((.42,0,0)); jb,gb=ja+bm_*20.8,ga+gf*14.6
def seg(P,a,b): a=np.array(a);d=np.array(b)-a; t=np.clip((P-a)@d/(d@d),0,1); return np.linalg.norm(P-a-t[:,None]*d,axis=1)
free=bone==0; mastd=seg(P,Z.p(12),Z.p(26)); dr=free&((seg(P,ja,jb)<.55)|(seg(P,ga,gb)<.55))&~((mastd<.345));
wood=vm(sp,[i for i,m in enumerate(sp.data.materials) if m.name=='spar_wood'][0]); bone[dr&wood]=BI['driver']
for n,i in BI.items():
    if (bone==i).sum() and i:
        P=co(sp);
        split(sp,bone==i,'Spar_'+n)            # vertices stay, faces go, so indices hold
def tidy(o): bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS'); bm.to_mesh(o.data); bm.free()
# --- classify rope ends
AX={n:(lambda c,y,L:(c-y*L/2,c+y*L/2))(rig.yard_centre(m,k),rig.yv(m,k)[0],m.yards[k][0]) for m in rig.MASTS for k in m.yards for n in(f'{m.name}_{k}',)}
VS=[];VN=[]
for n in SAILS:
    q=co(D['Sail_'+n]); VS.append(q); VN+=[SB(n)]*len(q)
VS=np.concatenate(VS); kd=KDTree(len(VS)); [kd.insert(p,i) for i,p in enumerate(VS)]; kd.balance()
def d1(p,a,b): d=b-a; t=max(0,min(1,(p-a).dot(d)/d.dot(d))); return (p-a-d*t).length
def code(p,c):
    if c in('static','hull'): return 0
    if c=='lid': return 60
    if c[0]=='sail': return 32+SB(c[1])
    if c[0]=='yard': return BI[c[1]] if d1(p,*AX[c[1]])<1.25 else 0
    for q,b in PEND[-8:]:
        if (p-q).length<.3: return b
    _,i,d=kd.find(p)
    if d<.42: return 32+VN[i]
    n=min(AX,key=lambda k:d1(p,*AX[k]))
    if d1(p,*AX[n])<.95: return BI[n]
    if (p.x<-20.6 or abs(p.y)>.6) and min(d1(p,ja,jb),d1(p,ga,gb))<.5: return BI['driver']
    return 0
S=[]
for c,pts,r,mat,sag in REC:
    k=[code(p,c) for p in pts]
    if c=='auto' and len(pts)==2 and k[0] in range(1,12) and k[1]==0 and 1<(pts[1]-pts[0]).length<1.75 and mat=='rope_run': k[1]=k[0]; PEND.append((pts[1],k[0]))
    m=RM.index(mat)
    for a,b,i,j in zip(pts[:-1],pts[1:],k[:-1],k[1:]):
        if (b-a).length>1e-4: S.append((*C(a),r,*C(b),sag,i,j,m,0))
S=np.array(S,np.float32); S.tofile(OUT+'/ropes.bin'); print('built ropes',len(S),'moving',int((S[:,8:10].max(1)>0).sum()))
blocks=[]
for (p,s,d),c in zip(rig.BLK,BLKC):
    k=next((b for q,b in PEND if (p-q).length<.3),None) if c=='auto' else None; blocks.append([*C(p),round(s,3),*C(V(d).normalized() if V(d).length>1e-6 else V((0,0,1))),code(p,c) if k is None else k])
# --- vertex data: colour, roughness, metalness and material class per source material
def base(m):
    t={'puddle':((.10,.08,.055),.2,0,'deck'),'boltrope':((.46,.36,.23),.9,0,'cloth'),'hull_paint':((.5,.5,.5),.5,0,'hull'),'copper':((.33,.17,.09),.45,.6,'copper'),'deck_plank':((.42,.35,.25),.68,0,'deck'),'grating':((.33,.225,.125),.7,0,'grating'),'window_glass':((.02,.03,.035),.08,0,'glass'),'lantern_glass':((.9,.8,.55),.1,0,'lamp'),'flame':((1,.6,.2),1,0,'flame'),'embers':((1,.22,.04),1,0,'flame'),'sky_pane':((.62,.76,.92),1,0,'pane'),'gold_leaf':((.78,.48,.13),.32,.85,'gold'),'brass':((.72,.46,.15),.25,1,'metal'),'copper_old':((.26,.12,.06),.4,.7,'metal'),'silver':((.75,.74,.7),.24,1,'metal'),'pewter':((.32,.32,.31),.45,.9,'metal'),'powder_copper':((.5,.22,.1),.42,.9,'metal'),'iron':((.045,.03,.022),.55,.4,'metal'),'iron_gun':((.03,.028,.026),.4,.55,'metal'),'hammock':((.30,.25,.17),.92,0,'cloth'),'void_black':((.002,)*3,.9,0,'paint'),'hull_wood':((.24,.13,.06),.55,0,'wood'),'mahogany':((.18,.058,.022),.32,0,'wood'),'cask':((.29,.175,.085),.55,0,'wood'),'spar_wood':((.50,.295,.12),.4,0,'wood')}
    if m in t: return t[m]
    for a in PAINT:
        if a[0]==m: return (a[1],a[2],0,'cloth' if m in CLOTH else 'carved' if m in CARVED else 'paint')
    if m.startswith('rope'): return ((.03,.024,.018),.85,0,'cloth')
    print('NOMAT',m); return ((.5,0,.5),.5,0,'paint')
CLOTH={'canvas_screen','hammock_cloth','blanket','linen','sack','straw','chintz','canvas_coat','coat_blue','coat_red','shirt_white','shirt_check','trouser_duck','kerchief','flag_blue','flag_yellow','flag_red'}; CARVED={'carved_ochre','cherub_white','drape_blue','drape_red','leaf_green','shield_red','shield_blue'}
import re; src=open('scripts/materials.py',encoding='utf8').read(); PAINT=[]
for q in re.finditer(r"(?:painted|carved)\('(\w+)',\(([^)]*)\)(?:,([\d.]+))?",src): PAINT.append((q[1],tuple(eval('('+q[2]+')')),float(q[3] or .45)))
for q in re.finditer(r"\('(\w+)',\(([\d., ]+)\),([\d.]+),([\d.]+)\)",src): PAINT.append((q[1],tuple(eval('('+q[2]+')')),float(q[3])))
def classmat(n): return bpy.data.materials.get('W_'+n) or bpy.data.materials.new('W_'+n)
def joined(objs,name):
    bpy.ops.object.select_all(action='DESELECT'); objs=[o for o in objs if o.type=='MESH' and len(o.data.polygons)]
    for o in objs:
        if o.modifiers or o.data.users>1:
            dg=bpy.context.evaluated_depsgraph_get(); m=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data=m
        while o.data.uv_layers: o.data.uv_layers.remove(o.data.uv_layers[0])
        o.hide_set(False); o.select_set(True)
    bpy.context.view_layer.objects.active=objs[0]
    if len(objs)>1: bpy.ops.object.join()
    o=bpy.context.object; o.name=name; bpy.ops.object.transform_apply(location=True,rotation=True,scale=True); tidy(o); return o
def decimate(n,r):
    if n in D: m=D[n].modifiers.new('d','DECIMATE'); m.ratio=r
for n,r in(('Figurehead_carving',.42),('Figurehead_figures',.4),('Stern_carving',.5),('Stern_figures',.45),('Ship_name',.5)): decimate(n,r)
link=lambda o:[o]
inn=[o for o in coll('Hull').objects if o.name.startswith('Interior') and 'capstan' not in o.name.lower()]; cap=[D['Capstan_main'],D['Capstan_fore']]
ext=[o for o in list(coll('Hull').objects)+list(coll('Boats').objects) if o not in inn and o not in cap]+[sp]+[o for o in coll('Rigging').objects if o.type=='MESH' and o.name not in('Blocks',)]
for o in list(D):
    if o.name=='Blocks': bpy.data.objects.remove(o)
SI=joined(inn,'Static_inside'); SE=joined(ext,'Static_outside')
moving=[SI,SE]+[tidy(o) or o for o in coll('Moving').objects]+cap
print('built joined',len(SI.data.polygons),len(SE.data.polygons),time.time()-T0)
# --- bake: sky light with bounces, then lantern light
setup(SAMP,(64,64)); S_=bpy.context.scene; w=bpy.data.worlds.new('B'); S_.world=w; bg=[n for n in w.node_tree.nodes if n.type=='BACKGROUND'][0]; bg.inputs[0].default_value=(1,1,1,1); S_.cycles.max_bounces=6; S_.cycles.diffuse_bounces=6; S_.cycles.use_adaptive_sampling=False
for o in coll('Sails').objects: o.hide_render=True
def em(n,s):
    for q in D.data.materials[n].node_tree.nodes if False else bpy.data.materials[n].node_tree.nodes:
        if q.type=='EMISSION': q.inputs[1].default_value=s
lights=[]
for p in interior.LAMPS: l=bpy.data.lights.new('L','POINT'); l.energy=22; l.color=(1,1,1); l.shadow_soft_size=.06; o=bpy.data.objects.new('L',l); o.location=(p[0],p[1],p[2]); S_.collection.objects.link(o); lights.append(o)
def bake(name,which):
    bg.inputs[1].default_value=1. if which=='sky' else 0.; em('sky_pane',1. if which=='sky' else 0.); em('flame',0.); em('embers',0. if which=='sky' else 4.)
    for l in lights: l.hide_render=which=='sky'
    for o in moving:
        a=o.data.color_attributes.new(name,'FLOAT_COLOR','CORNER'); o.data.color_attributes.active_color=a; o.data.color_attributes.render_color_index=list(o.data.color_attributes).index(a)
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
        bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'},target='VERTEX_COLORS')
for m in bpy.data.materials:                                   # pure metal has no diffuse light to bake, so bake everything as if it were not
    if m.node_tree:
        for n in m.node_tree.nodes:
            if n.type=='BSDF_PRINCIPLED':
                for l in list(n.inputs['Metallic'].links): m.node_tree.links.remove(l)
                n.inputs['Metallic'].default_value=0.
bake('sky','sky'); print('built bake sky',time.time()-T0); bake('lamp','lamp'); print('built bake lamp',time.time()-T0)
def get(o,n): q=np.zeros(len(o.data.loops)*4,np.float32); o.data.color_attributes[n].data.foreach_get('color',q); return q.reshape(-1,4)[:,:3].mean(1)
def loops(o): v=np.zeros(len(o.data.loops),np.int32); o.data.loops.foreach_get('vertex_index',v); lt=np.zeros(len(o.data.polygons),np.int32); o.data.polygons.foreach_get('loop_total',lt); mi=np.zeros(len(o.data.polygons),np.int32); o.data.polygons.foreach_get('material_index',mi); return v,lt,mi
def finish(o,sky=None,lamp=None):
    v,lt,mi=loops(o); M=[base(m.name) for m in o.data.materials]; lm=np.repeat(mi,lt); col=np.array([m[0] for m in M],np.float32)[lm]; rm=np.array([(m[1],m[2]) for m in M],np.float32)[lm]
    pz=np.array([q.co.z for q in o.data.vertices])[v]; px=np.array([q.co.x for q in o.data.vertices])[v]; inn=np.array([m.name=='inner_paint' for m in o.data.materials])[lm]; col[inn&(pz<zof(px,np.full_like(px,.45)))]=(.21,.13,.07)      # bare oak ceiling below the gun decks
    if sky is None:
        sky,lamp=get(o,'sky'),get(o,'lamp')
        # soften bake noise: average over loops of a vertex whose normals agree
        n=np.zeros(len(v)*3,np.float32); o.data.corner_normals.foreach_get('vector',n); n=n.reshape(-1,3); key=np.unique(np.concatenate([v[:,None],np.round(n*3).astype(int)],1),axis=0,return_inverse=True)[1].ravel(); cnt=np.bincount(key)
        sky,lamp=[(np.bincount(key,q)/cnt)[key] for q in(sky,lamp)]
    for a in list(o.data.color_attributes): o.data.color_attributes.remove(a)
    while o.data.uv_layers: o.data.uv_layers.remove(o.data.uv_layers[0])
    a=o.data.color_attributes.new('Col','FLOAT_COLOR','CORNER'); a.data.foreach_set('color',np.concatenate([np.sqrt(np.clip(col,0,1)),np.ones((len(v),1),np.float32)],1).astype(np.float32).ravel()); o.data.color_attributes.active_color=a; o.data.color_attributes.render_color_index=0
    for nm,q in(('light',np.stack([np.sqrt(np.clip(sky,0,1)),np.sqrt(np.clip(lamp/4,0,1))],1)),('rm',rm)): o.data.uv_layers.new(name=nm).data.foreach_set('uv',q.astype(np.float32).ravel())
    cl=[m[3] for m in M]; names=sorted(set(cl)); mi2=np.array([names.index(c) for c in cl])[mi]; o.data.materials.clear(); [o.data.materials.append(classmat(c)) for c in names]; o.data.polygons.foreach_set('material_index',mi2.astype(np.int32)); return sky,lamp
v,_,_=loops(SE); P=co(SE); k1=KDTree(len(P)); [k1.insert(p,i) for i,p in enumerate(P)]; k1.balance(); sv=np.zeros(len(P)); lv=np.zeros(len(P)); a,b=finish(SE); sv[v]=a; lv[v]=b
for o in moving:
    if o is not SE: finish(o)
print('sky range',float(sv.mean()),'lamp',float(lv.max()))
# --- guns
guns=[]; seen={}
for o in list(coll('Guns').objects):
    key='carronade' if o.name.startswith('CAR') else 'gun'; M=o.matrix_world; loc=M@V((.6,0,-.7)); near=[i for _,i,_ in k1.find_n(loc,40)];
    A=Matrix(((1,0,0,0),(0,0,1,0),(0,-1,0,0),(0,0,0,1))); q=A@M@A.inverted(); guns.append(dict(n=o.name,k=key,m=[round(q[r][c],5) for c in range(4) for r in range(4)],l=[round(float(np.sqrt(sv[near].mean())),3),round(float(np.sqrt(min(1,lv[near].mean()/4))),3)]))
    if key not in seen: o.modifiers.clear(); g=bpy.data.objects.new('Gun_'+key,o.data.copy()); coll('Moving').objects.link(g); seen[key]=g
for g in seen.values(): finish(g,np.ones(len(g.data.loops),np.float32),np.zeros(len(g.data.loops),np.float32))
# --- sails: cloth, linings and patches in one mesh, kind of cloth in the second uv
sails=[]
for n in sorted(SAILS,key=len,reverse=True):
    os_=[D['Sail_'+n]]+[o for o in coll('Sails').objects if o.name.startswith('Lining_'+n+'_')]
    for o in os_:
        kind={'canvas':0.,'canvas_band':.5,'canvas_patch':1.}[o.data.materials[0].name]; u=o.data.uv_layers.new(name='kind'); u.data.foreach_set('uv',np.tile(np.float32((kind,0)),len(o.data.loops)))
    bpy.ops.object.select_all(action='DESELECT'); [(o.hide_set(False),o.select_set(True)) for o in os_]; bpy.context.view_layer.objects.active=os_[0]; bpy.ops.object.join(); o=bpy.context.object; o.name='Sail_'+n; o.data.materials.clear(); o.data.materials.append(classmat('canvas')); sails.append(o)
bpy.ops.object.select_all(action='DESELECT')
for o in moving+list(seen.values())+sails: o.hide_set(False); o.hide_viewport=False; o.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.abspath(OUT+'/ship.glb'),export_format='GLB',use_selection=True,export_yup=True,export_normals=True,export_texcoords=True,export_vertex_color='ACTIVE',export_all_vertex_colors=False,export_animations=False,export_draco_mesh_compression_enable=True,export_draco_mesh_compression_level=7,export_draco_position_quantization=16,export_draco_normal_quantization=10,export_draco_texcoord_quantization=14,export_draco_color_quantization=10)
xs=np.linspace(-33,31,256); zs=np.linspace(-8,12,64); Y=np.zeros((64,256),np.float32)
for i,z in enumerate(zs):
    zz=z-sheer(xs)*smooth(-2,1.2,z-1.*sheer(xs)); Y[i]=np.where((xs<_xf(zz))&(xs>_xa(zz)),yhalf(xs,zz),0) if False else np.where((xs<core._xf(zz))&(xs>core._xa(zz)),yhalf(xs,zz),0)
Y.tofile(OUT+'/hull.bin')
M=lambda m:dict(name=m.name,x=m.x,zd=m.zd,k=m.k,o1=m.o1,o2=m.o2,top=m.top,lm=m.lm,ct=m.ct,tm=m.tm,hd=m.hd,tg=m.tg,yards={k:dict(L=y[0],d=y[1],z=y[2],c=C(rig.yard_centre(m,k)),u=C(rig.yv(m,k)[0])) for k,y in m.yards.items()})
J=dict(bones=BONES,ropeMats=RM,masts=[M(m) for m in rig.MASTS],sails={n:{k:([round(x,4) for x in v] if isinstance(v,list) else round(v,4) if isinstance(v,float) else v) for k,v in s.items()} for n,s in SAILS.items()},driver=dict(ja=C(ja),jb=C(jb),ga=C(ga),gb=C(gb)),guns=guns,lids=lids,lamps=[C(p) for p in interior.LAMPS],blocks=blocks,wheel=C((xw,0,zw)),bell=C((xb,0,zb)),capstans=dict(main=-12.4,fore=10.0),rudder=[C((-27.28,0,-7.6)),C((-28.98,0,3.5))],flags=dict(ensign=C(gb-V((.15,0,.5))),admiral=C(rig.FORE.p(rig.FORE.tg-.25,rig.FORE.o2))),decks=dict(HOLD=interior.HOLD,ORL=interior.ORL,LGD=hull.LGD,MGD=hull.MGD,UGD=hull.UGD,QD=hull.QD,POOP=hull.POOP),hatches=dict(aft=interior.AFT,fwd=interior.FWD,main=interior.MAINH),hull=dict(x0=-33,x1=31,z0=-8,z1=12,nx=256,nz=64))
json.dump(J,open(OUT+'/ship.json','w'),separators=(',',':')); print('built export',time.time()-T0,{f:os.path.getsize(OUT+'/'+f)//1024 for f in os.listdir(OUT)}, 'tris',sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in moving+sails))
