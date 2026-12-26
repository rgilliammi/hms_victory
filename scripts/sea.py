from core import *
import materials
from materials import N
ZC,RI=21.0,46.5
def smooth_profile(pts,n=10):
    pts=[np.array(p,float) for p in pts]; P=[2*pts[0]-pts[1]]+pts+[2*pts[-1]-pts[-2]]; out=[]
    for i in range(1,len(P)-2):
        a,b,c,d=P[i-1:i+3]
        # centripetal-ish: limit tangents to avoid overshoot
        L=np.linalg.norm(c-b); t1=(c-a)/max(np.linalg.norm(c-b)+np.linalg.norm(b-a),1e-6)*L; t2=(d-b)/max(np.linalg.norm(d-c)+np.linalg.norm(c-b),1e-6)*L
        for k in range(n): t=k/n; out.append((2*t**3-3*t*t+1)*b+(t**3-2*t*t+t)*t1+(-2*t**3+3*t*t)*c+(t**3-t*t)*t2)
    return out+[pts[-1]]
INNER=[(-49,0),(-50,10),(-53,22),(-57,32),(-58.6,37),(-57.6,41.8),(-54.5,45.2),(-49,46.5),(-20,46.5),(20,46.5),(48,46.5),(57,45.4),(65,42),(72,36),(78,28.5),(83,21.5),(89,16),(96,13.4),(108,12.6),(128,12.4)]
OUTER=[(-54,0),(-55,10),(-58,22),(-61.4,31.5),(-63.2,37),(-62.2,43),(-57.5,47.8),(-49,49.1),(-20,49.1),(20,49.1),(48,49.1),(58,47.9),(67,44.3),(74.6,38),(81,30.2),(86,23.6),(91.5,18.8),(98,16.3),(110,15.4),(115.5,15.4),(116.5,17.6),(119.5,18.9),(124.5,18.9),(127.6,17.8),(129.2,15.4)]
def lathe_x(name,prof,mat,n=192,closed_ring=False):
    """profile [(x,r)] revolved about the bottle axis"""
    k=len(prof); vs=[];fs=[]
    a=np.linspace(0,2*np.pi,n,endpoint=False)
    for x,r in prof: vs+= [(x,max(r,.02)*math.cos(t),ZC+max(r,.02)*math.sin(t)) for t in a]
    for i in range(k-1):
        for j in range(n): q=(j+1)%n; fs.append((i*n+j,i*n+q,(i+1)*n+q,(i+1)*n+j))
    fs.append(tuple(reversed(range(n)))); fs.append(tuple((k-1)*n+j for j in range(n)))
    me=mesh_from(name,vs,fs); me.materials.append(getmat(mat)); import bmesh; bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free(); me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(50))
    return me
def blur(A,k,axis):
    c=np.cumsum(np.concatenate([np.take(A,range(-k,0),axis),A,np.take(A,range(0,k+1),axis)],axis),axis); n=A.shape[axis]
    return (np.take(c,range(2*k+1-1,2*k+n),axis)-np.concatenate([np.zeros_like(np.take(c,[0],axis)),np.take(c,range(0,n-1),axis)],axis))/(2*k+1)
def noise2(shape,cells,seed):
    r=np.random.default_rng(seed); out=np.zeros(shape); amp=1
    for o in range(4):
        cx,cy=cells[0]*2**o,cells[1]*2**o; G=r.random((cx+2,cy+2)); x=np.linspace(0,cx,shape[0]); y=np.linspace(0,cy,shape[1]); i=np.minimum(x.astype(int),cx-1);j=np.minimum(y.astype(int),cy-1); fx=(x-i);fy=(y-j); fx=(fx*fx*(3-2*fx))[:,None];fy=(fy*fy*(3-2*fy))[None]
        out+=amp*((G[np.ix_(i,j)]*(1-fx)+G[np.ix_(i+1,j)]*fx)*(1-fy)+(G[np.ix_(i,j+1)]*(1-fx)+G[np.ix_(i+1,j+1)]*fx)*fy); amp*=.5
    return out/1.875
def ocean(L=152.,N_=1216,Hs=2.1,seed=21):
    k1=2*np.pi*np.fft.fftfreq(N_,L/N_); kx,ky=np.meshgrid(k1,k1,indexing='ij'); k=np.hypot(kx,ky); k[0,0]=1; g=9.81; w=np.sqrt(g*k)
    lam=30.; wp=np.sqrt(g*2*np.pi/lam); E=k**-4*np.exp(-1.25*(wp/w)**4)*3.0**np.exp(-((w-wp)/(.08*wp))**2/2)*np.exp(-(k*.05)**2)
    wd=np.array([.82,-.57]); wd/=np.linalg.norm(wd); c=(kx*wd[0]+ky*wd[1])/k; D=np.where(c>0,np.abs(c)**2.2,.06*np.abs(c)**2); E[0,0]=0
    r=np.random.default_rng(seed); a=(r.normal(size=E.shape)+1j*r.normal(size=E.shape))*np.sqrt(E*D)
    f=lambda A:np.real(np.fft.ifft2(A)); h=f(a); s=Hs/(4*h.std()); a*=s; h*=s; dx=f(1j*kx/k*a); dy=f(1j*ky/k*a); q=1.15
    jx=1-q*f(kx*kx/k*a)*1; jy=1-q*f(ky*ky/k*a); jxy=-q*f(kx*ky/k*a); J=jx*jy-jxy**2
    return h,q*dx,q*dy,J,wd
def sea():
    L,N_=152.,1216; h,dx,dy,J,wd=ocean(L,N_); xs=np.arange(N_)*L/N_-62.; ys=np.arange(N_)*L/N_-L/2; jm=np.where(abs(ys)<52)[0]; j0,j1=jm[0],jm[-1]+1
    h,dx,dy,J=[A[:,j0:j1] for A in(h,dx,dy,J)]; ys=ys[j0:j1]; X0,Y0=np.meshgrid(xs,ys,indexing='ij'); X=X0+dx;Y=Y0+dy
    # signed distance to the hull at the waterline
    yh=yhalf(np.clip(X,-28,28.0),.15); inside=(X>-28.2)&(X<28.2); over=np.maximum(np.maximum(-28.2-X,X-28.0),0); sd=np.where(inside,np.abs(Y)-yh,np.hypot(over,np.maximum(np.abs(Y)-np.where(X<0,1.6,.2),0)))
    calm=.42+.58*smooth(1.,13.,sd); h=h*calm; X=X0+dx*calm; Y=Y0+dy*calm
    n1=noise2(h.shape,(38,26),3); n2=noise2(h.shape,(110,76),4); back=28.4-X
    # bow wave: heaped water at the stem, diverging crests, side wave train, stern wave & wake
    h+=1.55*np.exp(-((X-25.2)/3.6)**2)*np.exp(-np.maximum(sd,0)/1.7)*(.75+.5*n1)
    foam=np.zeros_like(h)
    for off,amp,ang in((0.,1.25,23.),(9.5,.55,21.),(50.,.9,20.),(56.,.45,20.)):
        b=back-off; stern=off>40; yl=(np.where(stern,2.2,yhalf(np.clip(X,-28,27.),.15)*.0+ (1.0 if off==0 else 7.0)))+np.maximum(b,0)*math.tan(math.radians(ang)); d=np.abs(Y)-yl; wdt=.9+.05*np.maximum(b,0); m=smooth(-1,3,b)*np.exp(-np.maximum(b,0)/(24. if not stern else 16.))
        prof=np.exp(-(d/wdt)**2)-.45*np.exp(-((d+1.9*wdt)/(1.4*wdt))**2); h+=amp*m*prof*(sd>-1)*(.7+.6*n1); foam=np.maximum(foam,m*np.exp(-((d-.15*wdt)/(1.0*wdt))**2)*(1.35 if off==0 else .8)*(.45+.9*n1))
        foam=np.maximum(foam,.75*m*np.exp(-np.maximum(-(d),0)/(3.8+.12*np.maximum(b,0)))*(d<0)*smooth(.38,.72,n1)*(off==0))
    foam=np.maximum(foam,1.2*np.exp(-((X-27.2)/2.6)**2-(Y/3.0)**2)*(.4+.9*n2))
    h+=.3*np.cos(2*np.pi*back/11.)*np.exp(-np.maximum(sd,0)/4.)*smooth(6,14,back)*smooth(-46,-20,X)
    foam=np.maximum(foam,np.exp(-np.maximum(sd,0)/(.5+.055*np.clip(back,0,60)))*smooth(-1,2,back)*(.45+1.0*n2)*(X>-29))
    wk=smooth(-26.5,-31,X)*np.exp(-(np.abs(Y)/(5.2+.12*np.maximum(-28-X,0)))**4); foam=np.maximum(foam,wk*(.35+.95*n2)*np.exp(-np.maximum(-30-X,0)/60)); h+=wk*(.5*(n2-.5)+.35*(n1-.5))
    # whitecaps from wave folding, smeared upwind of the crest
    wc=smooth(.62,.18,J)*smooth(.0,.9,h); tr=wc.copy();
    for i in range(1,26): tr=np.maximum(tr,np.roll(np.roll(wc,int(-wd[0]*i*2.2),0),int(-wd[1]*i*2.2),1)*(1-i/26)*.85)
    foam=np.maximum(foam,tr*(.55+.8*n2)); foam=np.maximum(foam,.30*smooth(.55,.8,n1)); foam=np.clip(blur(blur(foam,1,0),1,1),0,1)
    h+=foam*(.10*n2)+.02; h+= .05*(noise2(h.shape,(400,270),9)-.5)
    h=np.where(sd<-.3,-3.6,h); np.save(os.path.join(os.path.dirname(__file__),'..','logs','sea.npy'),np.stack([X,Y,h,foam]).astype(np.float32))
    # closed block
    a,b=h.shape; idx=np.arange(a*b).reshape(a,b); top=np.stack([X,Y,h],-1).reshape(-1,3)
    F=np.stack([idx[:-1,:-1],idx[1:,:-1],idx[1:,1:],idx[:-1,1:]],-1).reshape(-1,4)
    ring=np.concatenate([idx[:,0],idx[-1,1:],idx[-2::-1,-1],idx[0,-2:0:-1]]); R=len(ring); bot=top[ring].copy(); bot[:,2]=-60; V_=np.concatenate([top,bot]); rb=np.arange(R)+a*b
    side=np.stack([ring,rb,np.roll(rb,-1),np.roll(ring,-1)],-1)
    lv=np.concatenate([F.ravel(),side.ravel(),rb[::-1]]).astype(np.int32); ls=np.concatenate([np.arange(0,4*(len(F)+R),4),[4*(len(F)+R)]]).astype(np.int32)
    me=bpy.data.meshes.new('Sea'); me.vertices.add(len(V_)); me.vertices.foreach_set('co',V_.astype(np.float32).ravel()); me.loops.add(len(lv)); me.loops.foreach_set('vertex_index',lv); me.polygons.add(len(ls)); me.polygons.foreach_set('loop_start',ls); me.update(calc_edges=True); me.validate()
    uv=np.concatenate([np.stack([(np.repeat(np.arange(a),b)+.5)/a,(np.tile(np.arange(b),a)+.5)/b],-1),np.zeros((R,2))]).astype(np.float32); me.uv_layers.new(name='UVMap').data.foreach_set('uv',uv[lv].ravel())
    im=bpy.data.images.new('foam_mask',a,b,float_buffer=True,is_data=True); px=np.ones((b,a,4),np.float32); px[...,:3]=foam.T[...,None]; im.pixels.foreach_set(px.ravel()); im.pack()
    water_material(im); me.materials.append(getmat('sea_water')); o=bpy.data.objects.new('Sea',me); coll('Sea').objects.link(o)
    prof=[(x+(.15 if x<-40 else 0),max(0,r-.10)) for x,r in smooth_profile(INNER)]; cut=bpy.data.objects.new('cut',lathe_x('cut',prof,'sea_water',256)); coll('Sea').objects.link(cut)
    md=o.modifiers.new('b','BOOLEAN'); md.operation='INTERSECT'; md.object=cut; md.solver='MANIFOLD'
    dg=bpy.context.evaluated_depsgraph_get(); m2=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data=m2; bpy.data.objects.remove(cut); m2.shade_smooth(); m2.set_sharp_from_angle(angle=math.radians(70)); print('built sea polys',len(m2.polygons),'uv',[u.name for u in m2.uv_layers])
    spray(X,Y,h,foam,wd)
def spray(X,Y,h,foam,wd):
    r=np.random.default_rng(5); P=[];S=[]
    def add(p,s): P.append(p); S.append(s)
    n=26000; sd=r.choice([-1,1],n); x=26.6-np.abs(r.normal(0,2.8,n)); e=r.random(n); out=np.abs(r.normal(0,1.,n)); y=sd*(yhalf(np.clip(x,-28,28),.4)+.1+out*1.2); z=.9*np.exp(-((x-25)/4)**2)+np.abs(r.normal(0,.9,n))*np.exp(-out*.7)*np.exp(-((x-26)/4.5)**2)*1.35
    add(np.stack([x-.4*z,y,z],-1),r.lognormal(-3.75,.5,n))
    m=np.argwhere((foam>.72)&(h>.7)&(np.hypot((X-8)/62,Y/41)<.92));
    if len(m):
        q=m[r.integers(0,len(m),34000)]; b=np.stack([X[q[:,0],q[:,1]],Y[q[:,0],q[:,1]],h[q[:,0],q[:,1]]],-1); t=r.exponential(.28,len(b)); b[:,0]+=wd[0]*t*2.4+r.normal(0,.1,len(b)); b[:,1]+=wd[1]*t*2.4+r.normal(0,.1,len(b)); b[:,2]+=.03+t*r.random(len(b))*1.0; add(b,r.lognormal(-3.9,.45,len(b)))
    P=np.concatenate(P);S=np.clip(np.concatenate(S),.008,.09)
    # tiny octahedral droplets merged into one mesh
    O=np.array([(1,0,0),(-1,0,0),(0,1,0),(0,-1,0),(0,0,1),(0,0,-1)],float); T=np.array([(0,2,4),(2,1,4),(1,3,4),(3,0,4),(2,0,5),(1,2,5),(3,1,5),(0,3,5)]); v=(P[:,None]+O[None]*S[:,None,None]).reshape(-1,3); f=(T[None]+6*np.arange(len(P))[:,None,None]).reshape(-1,3)
    me=bpy.data.meshes.new('Spray'); me.vertices.add(len(v)); me.vertices.foreach_set('co',v.astype(np.float32).ravel()); me.loops.add(f.size); me.loops.foreach_set('vertex_index',f.astype(np.int32).ravel()); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start',np.arange(0,f.size,3,dtype=np.int32)); me.update(calc_edges=True); me.shade_smooth(); me.materials.append(getmat('sea_spray')); coll('Sea').objects.link(bpy.data.objects.new('Spray',me))
def water_material(im):
    n=N('sea_water'); uv=n.new('UVMap').outputs[0]; t=n.new('TexImage'); t.image=im; t.interpolation='Cubic'; n.t.links.new(uv,t.inputs[0]); mask=n.xyz(t.outputs[0])[0]
    p=n.obj(); x,y,z=n.xyz(); flat=n.vec(x,y,0.); wob=n.new('TexNoise'); n.inp(wob,'Vector',flat); n.inp(wob,'Scale',.8); n.inp(wob,'Detail',4.); warp=n.new('VectorMath',operation='ADD'); n.inp(warp,0,flat); sc=n.new('VectorMath',operation='SCALE'); n.inp(sc,0,wob.outputs[1]); sc.inputs['Scale'].default_value=1.1; n.t.links.new(sc.outputs[0],warp.inputs[1]); w=warp.outputs[0]
    def web(s):
        v=n.new('TexVoronoi',feature='DISTANCE_TO_EDGE'); n.inp(v,'Vector',w); n.inp(v,'Scale',s); return v.outputs['Distance']
    lace=n.math('ADD',n.math('MULTIPLY',n.ramp(web(1.1),[(0,1),(.32,0)]),.5),n.math('MULTIPLY',n.ramp(web(3.6),[(0,1),(.3,0)]),.32)); lace=n.math('ADD',lace,n.math('MULTIPLY',n.noise(5.,5,.65,flat),.35))
    f=n.math('SUBTRACT',n.math('ADD',n.math('MULTIPLY',mask,1.5),n.math('MULTIPLY',lace,.85)),.98); f=n.ramp(f,[(0,0),(.38,1)])
    geo=n.new('NewGeometry').outputs['Normal']; nz=n.xyz(geo)[2]; f=n.math('MULTIPLY',f,n.math('MULTIPLY',n.ramp(nz,[(.15,0),(.4,1)]),n.math('GREATER_THAN',z,-3.2)))
    rip=n.math('ADD',n.math('MULTIPLY',n.noise(1.6,6,.62,flat,.4),1.),n.math('MULTIPLY',n.noise(7.,4,.6,flat),.16)); top=n.math('MULTIPLY',n.math('GREATER_THAN',nz,.2),1.)
    nr=n.bump(rip,.16,n.math('MULTIPLY',top,.75))
    gl=n.new('BsdfGlass'); n.inp(gl,'Color',(.93,.98,.98)); n.inp(gl,'Roughness',.035); n.inp(gl,'IOR',1.333); n.inp(gl,'Normal',nr); tr=n.new('BsdfTransparent'); n.inp(tr,'Color',(.80,.93,.94)); lp=n.new('LightPath'); wat=n.mixs(lp.outputs['Is Shadow Ray'],gl.outputs[0],tr.outputs[0])
    fo=n.bsdf((.86,.89,.89),.62,0.,n.bump(n.math('ADD',lace,n.noise(14.,4,.6,flat)),.09,.8),out=False,Subsurface_Weight=.35,Subsurface_Radius=(.5,.7,.8),Subsurface_Scale=.35)
    n.out(n.mixs(f,wat,fo))
    ab=n.new('VolumeAbsorption'); n.inp(ab,'Color',(.13,.55,.60)); n.inp(ab,'Density',.031); s=n.new('VolumeScatter'); n.inp(s,'Color',(.06,.25,.30)); n.inp(s,'Density',.0032); s.inputs['Anisotropy'].default_value=.35; a=n.new('AddShader'); n.t.links.new(ab.outputs[0],a.inputs[0]); n.t.links.new(s.outputs[0],a.inputs[1]); n.out(a.outputs[0],1)
    k=N('sea_spray'); k.bsdf((.9,.93,.94),.25,0.,None,Transmission_Weight=.35,IOR=1.33)
def bottle():
    pts=smooth_profile(OUTER,12)+[np.array(p) for p in((129.4,14.2),(129.2,13.0),(128.4,12.45))]+smooth_profile(INNER,12)[::-1]; me=lathe_x('Bottle',pts,'bottle_glass',320); coll('Bottle').objects.link(bpy.data.objects.new('Bottle',me))
    n=N('bottle_glass'); v=n.scale(n.obj(),(.35,1,1)); w=n.math('ADD',n.noise(.035,2,.5,v),n.math('MULTIPLY',n.noise(.11,2,.5,v),.10)); g=n.new('BsdfGlass'); n.inp(g,'Color',(.985,1.,.992)); n.inp(g,'Roughness',0.); n.inp(g,'IOR',1.5); n.inp(g,'Normal',n.bump(w,1.,.16)); t=n.new('BsdfTransparent'); n.inp(t,'Color',(.95,.97,.96)); lp=n.new('LightPath'); n.out(n.mixs(lp.outputs['Is Shadow Ray'],g.outputs[0],t.outputs[0])); a=n.new('VolumeAbsorption'); n.inp(a,'Color',(.55,.86,.74)); n.inp(a,'Density',.010); n.out(a.outputs[0],1)
    # cork
    cp=[(104,0),(104,11.4),(104.6,11.95),(110,12.1),(127,12.2),(129.6,12.9),(138,13.7),(139.4,13.2),(139.8,12.2),(139.8,0)]; me=lathe_x('Cork',smooth_profile(cp[1:-1],6),'cork',160); coll('Bottle').objects.link(bpy.data.objects.new('Cork',me))
    n=N('cork'); f=n.noise(.55,8,.7); d=n.noise(1.5,5,.75); pit=n.ramp(d,[(.58,0),(.66,1)]); n.bsdf(n.mix(pit,n.ramp(f,[(.3,(.36,.20,.095)),(.7,(.60,.39,.21))]),(.10,.045,.02)),.85,0.,n.bump(n.math('SUBTRACT',f,pit),.35,.8))
    # Turk's-head knot round the neck
    g=Geo('Turks_head'); r0=16.6
    for s in range(3):
        for o in(-.55,.55):
            pts=[]
            for i in range(481):
                a=2*math.pi*i/480; u=a*1.0; ph=5*a/3*1.0*3+2*math.pi*s/3; pts.append((101.5+2.3*math.sin(ph)+o*.9,(r0+.75+.55*math.cos(2*ph))*math.cos(a),ZC+(r0+.75+.55*math.cos(2*ph))*math.sin(a)))
            g.tube(pts,.52,'twine',10,False)
    for x in(97.9,105.2): g.tube([(x,(r0+(.65 if x<100 else -.35))*math.cos(a),ZC+(r0+(.65 if x<100 else -.35))*math.sin(a)) for a in np.linspace(0,2*math.pi,161)],.55,'twine',10,False)
    g.obj('Bottle',60); n=N('twine'); c=n.noise(2.2,4); wv=n.new('TexWave'); n.inp(wv,'Vector',n.obj()); n.inp(wv,'Scale',1.1); n.inp(wv,'Distortion',1.5); n.bsdf(n.ramp(c,[(.3,(.32,.22,.11)),(.7,(.52,.39,.22))]),.9,0.,n.bump(wv.outputs[1],.2,.8))
RO=49.1; TABLE=ZC-RO-11.
def stand():
    g=Geo('Cradle'); zb=TABLE+4.4
    for xc in(-37,37):
        arc=[(( RO+.7)*math.sin(a),ZC-(RO+.7)*math.cos(a)) for a in np.linspace(-.80,.80,65)]; out=[]
        e=arc[-1]; # sculpted outer profile (ogee feet)
        rt=[(e[0]+2.6,e[1]+.3),(e[0]+3.0,e[1]-3),(e[0]+1.0,e[1]-8),(e[0]-2.8,e[1]-12.5),(e[0]-3.0,zb+4),(e[0]+.5,zb+1.2),(e[0]+1.0,zb)]; rs=[tuple(q) for q in smooth_profile(rt,8)]
        # build as strip quads from arc down to base
        top=arc; n_=len(top); mid=[]
        for i,(y,z) in enumerate(top): mid.append((y,zb))
        vs=[];fs=[]; hw=2.6
        L=rs; ring=arc+[p for p in rs]+[(-y,z) for y,z in rs[::-1]]
        # ears: polygons between arc end and outer profile handled by triangulated n-gon
        m=len(ring); vs=[(xc-hw,y,z) for y,z in ring]+[(xc+hw,y,z) for y,z in ring]; fs=[tuple(range(m)),tuple(reversed(range(m,2*m)))]+[(i,(i+1)%m,(i+1)%m+m,i+m) for i in range(m)]; g.add(vs,fs,'walnut')
        fe=[];
        for (y,z) in arc[2:-2]: fe.append((y*.9985,(z-ZC)*.9985+ZC))
        vs=[(xc+sx*2.2,y,z) for y,z in fe for sx in(-1,1)]; g.add(vs,[(2*i,2*i+1,2*i+3,2*i+2) for i in range(len(fe)-1)],'felt')
    g.box((0,0,zb-2.0),(112,72,4.0),'walnut'); g.box((0,0,TABLE+.55),(117,77,1.1),'walnut')
    for y in(-1,1): g.beam((-37,y*18,zb+2.2),(37,y*18,zb+2.2),3.2,4.4,'walnut')
    o=g.obj('Stand',30); b=o.modifiers.new('b','BEVEL'); b.width=.55; b.segments=4; b.limit_method='ANGLE'; b.angle_limit=math.radians(60)
    # engraved brass plaque on the near (starboard) edge of the plinth
    y=-36.0; g=Geo('Plaque'); g.box((0,y-.12,zb-2.0),(40,.3,3.75),'brass_plate');
    for sx in(-1,1): g.ball((sx*18.9,y-.3,zb-2.0),(.33,.16,.33),'brass_plate',14,8)
    g.obj('Stand',30,.06)
    for txt,sz,dz_ in(('H.M.S.  VICTORY',1.75,.50),('FIRST RATE  \u00b7  104 GUNS  \u00b7  TRAFALGAR  1805',.82,-1.02)):
        cu=bpy.data.curves.new(txt,'FONT'); cu.body=txt; cu.size=sz*1.35; cu.extrude=.03; cu.align_x='CENTER'; cu.align_y='CENTER'; cu.space_character=1.15; cu.materials.append(getmat('engrave')); o=bpy.data.objects.new('txt',cu); o.location=(0,y-.27,zb-2.0+dz_); o.rotation_euler=(math.pi/2,0,0); coll('Stand').objects.link(o)
    n=N('engrave'); n.bsdf((.006,.004,.003),.9,Specular_IOR_Level=.0)
    n=N('brass_plate'); f=n.noise(1.,4,.6,n.scale(n.obj(),(.15,8,8))); n.bsdf((.86,.62,.29),n.math('ADD',.34,n.math('MULTIPLY',f,.2)),1.,n.bump(f,.02,.3))
    n=N('felt'); n.bsdf((.012,.05,.028),.95,0.,n.bump(n.noise(6,4),.1))
    def bigwood(name,a,b,c,sc,rough,coat):
        n=N(name); v=n.scale(n.obj(),sc); d=n.noise(.6,4,.55,v); r=n.new('TexWave',wave_type='BANDS',bands_direction='Y'); n.inp(r,'Vector',v); n.inp(r,'Scale',.35); n.inp(r,'Distortion',16.); n.inp(r,'Detail',4.); n.inp(r,'Detail Scale',.7); p=n.noise(1.,6,.65,n.scale(n.obj(),(sc[0]*1.2,sc[1]*14,sc[2]*14))); f=n.math('ADD',n.math('MULTIPLY',r.outputs[1],.13),n.math('ADD',n.math('MULTIPLY',d,.40),n.math('MULTIPLY',p,.47)))
        n.bsdf(n.ramp(f,[(.2,a),(.5,b),(.8,c)]),n.math('ADD',rough,n.math('MULTIPLY',p,.12)),0.,n.bump(p,.08,.35),Coat_Weight=coat,Coat_Roughness=.12)
    bigwood('walnut',(.030,.012,.006),(.085,.034,.014),(.16,.070,.028),(.05,.22,.22),.30,.55); bigwood('table_wood',(.012,.006,.004),(.032,.015,.008),(.060,.029,.015),(.012,.06,.06),.26,.35)
    me=mesh_from('Table',[(-900,-600,TABLE),(900,-600,TABLE),(900,500,TABLE),(-900,500,TABLE)],[(0,1,2,3)]); me.materials.append(getmat('table_wood')); coll('Stand').objects.link(bpy.data.objects.new('Table',me))
def cutoff(q):
    # shader gobo: light only leaves below the slope that meets the hull at the waterline
    l=q.data; l.use_nodes=True; t=l.node_tree; e=next(n for n in t.nodes if n.type=='EMISSION'); g=t.nodes.new('ShaderNodeNewGeometry'); x=t.nodes.new('ShaderNodeSeparateXYZ'); t.links.new(g.outputs['Incoming'],x.inputs[0])
    a=t.nodes.new('ShaderNodeMath'); a.operation='ABSOLUTE'; t.links.new(x.outputs[1],a.inputs[0]); d=t.nodes.new('ShaderNodeMath'); d.operation='DIVIDE'; t.links.new(x.outputs[2],d.inputs[0]); t.links.new(a.outputs[0],d.inputs[1])
    m=t.nodes.new('ShaderNodeMapRange'); t.links.new(d.outputs[0],m.inputs['Value']); m.inputs['From Min'].default_value=(20-1.6)/222; m.inputs['From Max'].default_value=(20-.3)/222; m.inputs['To Min'].default_value=1; m.inputs['To Max'].default_value=0; t.links.new(m.outputs[0],e.inputs['Strength'])
def link(q,name,obs):
    c=bpy.data.collections.new(name); [c.objects.link(o) for o in obs]; q.light_linking.receiver_collection=c
def lighting():
    w=bpy.data.worlds.new('Museum'); S=bpy.context.scene; S.world=w; nt=w.node_tree; nt.nodes.clear(); o=nt.nodes.new('ShaderNodeOutputWorld'); b=nt.nodes.new('ShaderNodeBackground'); e=nt.nodes.new('ShaderNodeTexEnvironment'); e.image=bpy.data.images.load(os.path.join(bpy.utils.system_resource('DATAFILES'),'studiolights','world','interior.exr')); e.image.pack(); m=nt.nodes.new('ShaderNodeMapping'); m.inputs['Rotation'].default_value=(0,0,math.radians(200)); t=nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(t.outputs['Generated'],m.inputs[0]); nt.links.new(m.outputs[0],e.inputs[0]); nt.links.new(e.outputs[0],b.inputs[0]); b.inputs[1].default_value=.28; nt.links.new(b.outputs[0],o.inputs[0])
    def area(name,loc,tgt,sx,sy,power,col,spread=180):
        l=bpy.data.lights.new(name,'AREA'); l.shape='RECTANGLE'; l.size=sx; l.size_y=sy; l.energy=power; l.color=col; l.spread=math.radians(spread); q=bpy.data.objects.new(name,l); q.location=loc; q.rotation_euler=(V(tgt)-V(loc)).to_track_quat('-Z','Y').to_euler(); coll('Lights').objects.link(q)
        q.visible_glossy=False; q.visible_transmission=False; q.visible_camera=False; return q     # lights shape the ship; the glass reflects only the room and the window
    area('Key_window',(95,-270,255),(5,0,16),20,20,2.1e6,(1,.93,.82)); area('Fill',(-280,-200,130),(0,0,15),180,140,3.4e5,(.72,.85,1)); area('Rim',(-120,240,190),(0,0,25),160,60,1.5e6,(1,.86,.68)); area('Sea_glow',(20,150,30),(0,0,-10),140,40,3.0e5,(.8,.95,1)); q=area('Copper_light',(12,-230,-20),(12,0,-20),110,1,1.0e6,(1,.86,.72),120); cutoff(q); link(q,'Copper_only',[o for o in bpy.data.objects if o.name.startswith('Hull_lower')])
    q=area('Plaque_light',(0,-150,-8),(0,-36,TABLE+2.5),50,20,2.6e4,(1,.92,.8),60); link(q,'Plaque_only',[o for o in bpy.data.objects if o.name.startswith(('Plaque','txt'))])
    # sash window seen only as a reflection
    ww,wh=90,130; me=mesh_from('Window_reflection',[(-ww/2,-wh/2,0),(ww/2,-wh/2,0),(ww/2,wh/2,0),(-ww/2,wh/2,0)],[(0,1,2,3)]); n=N('window_light'); x,y,z=n.xyz(); _,bar=n.brick(n.vec(n.math('ADD',x,ww/2),n.math('ADD',y,wh/2),0.),ww/3,wh/4,2.2,0.); em=n.new('Emission'); n.inp(em,'Color',(.80,.90,1.)); n.inp(em,'Strength',n.math('MULTIPLY',n.math('SUBTRACT',1.,bar),2.4)); n.out(em.outputs[0]); me.materials.append(getmat('window_light'))
    o=bpy.data.objects.new('Window_reflection',me); o.location=(-330,-300,260); o.rotation_euler=(V((0,0,30))-o.location).to_track_quat('Z','Y').to_euler(); coll('Lights').objects.link(o); o.visible_camera=False; o.visible_diffuse=False; o.visible_shadow=False; o.visible_volume_scatter=False
    # the study: bookshelves far out of focus, picture lamps
    r=random.Random(11); g=Geo('Bookcase');
    for k in range(7):
        z=TABLE-60+k*62; g.box((0,440,z),(1500,46,5),'walnut_dark'); x=-740
        while x<740:
            if r.random()<.06: x+=r.uniform(15,50); continue
            w=r.uniform(5,12); hh=r.uniform(36,53); g.box((x+w/2,436+r.uniform(-3,3),z+2.5+hh/2),(w*.94,32,hh),r.choice(['bk1','bk2','bk3','bk4','bk1','bk3'])); x+=w
    for x in range(-740,741,185): g.box((x,438,150),(7,50,520),'walnut_dark')
    g.obj('Study',0)
    for nm,c in(('bk1',(.075,.026,.016)),('bk2',(.026,.034,.026)),('bk3',(.075,.048,.026)),('bk4',(.022,.024,.034)),('walnut_dark',(.035,.016,.008))): materials.painted(nm,c,.5,.4)
    for x in(-330,60,430): area(f'Shelf_lamp_{x}',(x,300,330),(x,440,90),50,20,4.2e5,(1,.70,.42))
    # soft dark drape far behind so the glass edges read
    me=mesh_from('Backdrop',[(-1500,480,TABLE-70),(1500,480,TABLE-70),(1500,480,900),(-1500,480,900)],[(0,1,2,3)]); n=N('backdrop'); x,y,z=n.xyz(); f=n.noise(.004,3); n.bsdf(n.ramp(f,[(.3,(.022,.026,.030)),(.75,(.060,.062,.060))]),.95); me.materials.append(getmat('backdrop')); coll('Stand').objects.link(bpy.data.objects.new('Backdrop',me))
import os
