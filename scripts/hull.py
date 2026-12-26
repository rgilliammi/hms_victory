from core import *
import core
random.seed(1805)
PX=lambda phase,n0,n1:[-24.2+3.4*(i+phase) for i in range(n0,n1)]
PORTS=[ # name, sill zz, w, h, xs, gun scale, lid
 ('LGD',1.37,1.02,.88,PX(0,0,15),1.0,True),('MGD',3.62,.95,.82,PX(.5,0,14),.97,True),
 ('UGD',5.82,.84,.74,PX(0,0,15),.84,True),
 ('QD',7.93,.8,.72,[-25.9,-22.5,-19.1,-15.7,-8.9,-5.5],.8,False),('FC',7.95,.8,.7,[14.9],.84,False),('CAR',7.9,1.0,.85,[18.3],1,False)]
import carve
def clear_ports(x,half=.72):
    for p in PORTS[2][4]:
        if abs(x-p)<half: return p+math.copysign(half,x-p if x!=p else 1)
    return x
def hframe(x,zz,side):
    """horizontal frame at hull side: X=outward normal(horizontal), Y=along, Z=up"""
    P,n=hp(x,zz,0,side); return P,frame(V((n.x,n.y,0)))
CHAN={'fore':(21.9,14.6,10),'main':(-2.9,-11.6,11),'mizzen':(-19.4,-25.0,7)}
DEAD={k:[clear_ports(a+(b-a)*i/(n-1)) for i in range(n)] for k,(a,b,n) in CHAN.items()}
CHZ=7.0

def shell(name,rows,xfun,ns,cutter,th=.4,x_close=True):
    zz=np.array([r[0] for r in rows]); off=np.array([r[1] for r in rows]); s=np.linspace(0,1,ns)
    X=np.array([[xfun(z,t) for t in s] for z in zz]); Z=np.repeat(zz[:,None],ns,1)
    P=np.stack([X,yhalf(X,Z),zof(X,Z)],-1)
    du=np.gradient(P,axis=1); dv=np.gradient(P,axis=0); n=np.cross(dv,du); n/=np.maximum(np.linalg.norm(n,axis=-1,keepdims=True),1e-9)
    n*=np.where(n[...,1:2]<0,-1,1)
    # smooth normals through wale steps are fine: use them for offset & thickness
    wob=.011*(np.sin(X*.83+Z*2.1)+np.sin(X*1.9-Z*3.7+1.3)*.6+np.sin(X*.31+Z*7.3+.4)*.7)      # planking is never dead fair
    O=P+n*(off[:,None]+wob)[...,None]; I=P-n*th; I[...,1]=np.maximum(I[...,1],.012); O[...,1]=np.maximum(O[...,1],.02)
    a,b=P.shape[:2]; vs=np.concatenate([O.reshape(-1,3),I.reshape(-1,3)]); N=a*b; fs=[];ms=[]
    for i in range(a-1):
        for j in range(b-1):
            q=(i*b+j,i*b+j+1,(i+1)*b+j+1,(i+1)*b+j); fs.append(q); ms.append(0); fs.append(tuple(k+N for k in q[::-1])); ms.append(1)
    ring=[j for j in range(b)]+[i*b+b-1 for i in range(1,a)]+[(a-1)*b+j for j in range(b-2,-1,-1)]+[i*b for i in range(a-2,0,-1)]
    for k in range(len(ring)):
        p,q=ring[k],ring[(k+1)%len(ring)]; fs.append((q,p,p+N,q+N)); ms.append(0)
    vsS=[tuple(v) for v in vs]; out=[]
    for sd in(1,-1):
        me=mesh_from(f'{name}_{"P" if sd>0 else "S"}',[(x,sd*y,z) for x,y,z in vsS],fs if sd<0 else [f[::-1] for f in fs])
        for m in('hull_paint','inner_paint','port_red'): me.materials.append(getmat(m))
        me.polygons.foreach_set('material_index',np.array(ms,np.int32))
        import bmesh; bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free()
        o=bpy.data.objects.new(me.name,me); coll('Hull').objects.link(o)
        if cutter:
            md=o.modifiers.new('ports','BOOLEAN'); md.object=cutter[sd]; md.operation='DIFFERENCE'; md.solver='EXACT'; md.material_mode='TRANSFER'
            dg=bpy.context.evaluated_depsgraph_get(); m2=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data=m2
        o.data.shade_smooth(); o.data.set_sharp_from_angle(angle=math.radians(28)); out.append(o)
    return out

def rows(z0,z1,step):
    r=[z0]; z=z0
    while z<z1-1e-6: z=min(z+step,z1); r.append(z)
    for a,b,_ in WALES:
        for e in(a,b):
            if z0<e<z1: r+= [e-.012,e+.012]
    r=sorted(set(round(q,4) for q in r)); keep=[r[0]]
    for q in r[1:]:
        if q-keep[-1]>.01: keep.append(q)
    return [(q,waleoff(q)) for q in keep]
def xlow(z,t):
    xa,xf=float(core._xa(z)),float(core._xf(z))
    return xa+(6-xa)*t/.6 if t<.6 else 6+(xf-6)*math.sin(math.pi/2*(t-.6)/.4)

def gun_mesh(kind='gun'):
    g=Geo('Gun_'+kind)
    M=Matrix(((0,0,1),(0,1,0),(-1,0,0)))  # local z -> x
    if kind=='gun':
        prof=[(0,-.34),(.05,-.34),(.085,-.29),(.085,-.24),(.04,-.19),(.06,-.15),(.2,-.1),(.285,-.05),(.29,0),(.285,.05),(.262,.06),(.258,.55),(.275,.57),(.275,.62),(.25,.64),(.235,1.25),(.25,1.27),(.25,1.32),(.225,1.34),(.165,2.5),(.18,2.52),(.18,2.56),(.165,2.58),(.17,2.7),(.215,2.84),(.21,2.9),(.17,2.93),(.083,2.93),(.08,2.6),(0,2.6)]
        g.lathe(prof,'iron_gun',M,24); g.tube([(1.2,-.42,-.05),(1.2,.42,-.05)],.08,'iron_gun',10)
        zc=-.62
        for s in(-1,1):
            g.plate([(-.35,zc),(1.55,zc),(1.55,zc+.52),(1.0,zc+.52),(.9,zc+.42),(.6,zc+.42),(.5,zc+.3),(.2,zc+.3),(.1,zc+.18),(-.35,zc+.18)],.13,'carriage',Matrix.Identity(3)) if 0 else None
            g.add(*_plate([(-.35,zc),(1.55,zc),(1.55,zc+.56),(1.0,zc+.56),(.9,zc+.44),(.6,zc+.44),(.5,zc+.31),(.2,zc+.31),(.1,zc+.18),(-.35,zc+.18)],.13,s*.33),'carriage')
            for x in(-.05,1.25): g.tube([(x,s*.41,zc-.05),(x,s*.56,zc-.05)],.21 if x>1 else .18,'carriage',16)
        g.box((0,0,zc-.03),(.16,.9,.14),'carriage'); g.box((1.25,0,zc-.03),(.16,.9,.14),'carriage'); g.box((.3,0,zc+.22),(.5,.3,.14),'carriage')
    else:
        prof=[(0,-.28),(.09,-.26),(.09,-.18),(.05,-.15),(.22,-.08),(.32,0),(.32,.3),(.3,.32),(.28,.8),(.25,1.2),(.27,1.22),(.27,1.27),(.24,1.3),(.235,1.45),(.27,1.52),(.25,1.56),(.135,1.56),(.13,1.2),(0,1.2)]
        g.lathe(prof,'iron_gun',M,24); g.box((.6,0,-.42),(1.7,.5,.28),'carriage'); g.box((.5,0,-.62),(1.9,.62,.14),'carriage'); g.tube([(.6,-.25,-.24),(.6,.25,-.24)],.09,'iron_gun')
        for x in(-.2,1.2): g.tube([(x,-.4,-.72),(x,.4,-.72)],.12,'carriage')
    o=g.obj('Guns',35,.012); return o
def _plate(poly,t,y):
    n=len(poly); vs=[(x,y-t/2,z) for x,z in poly]+[(x,y+t/2,z) for x,z in poly]
    return vs,[tuple(range(n)),tuple(reversed(range(n,2*n)))]+[(i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n)]

def cspline(pts,n=8):
    pts=[V(p) for p in pts]; P=[pts[0]*2-pts[1]]+pts+[pts[-1]*2-pts[-2]]; out=[]
    for i in range(1,len(P)-2):
        a,b,c,d=P[i-1:i+3]
        for k in range(n):
            t=k/n; out.append(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    return out+[pts[-1]]

def stern_pt(y,zz,off=0):
    ye=float(yhalf(core._xa(zz)+.02,zz)); cam=.5*float(smooth(1.2,3.2,zz)); x=float(core._xa(zz))-cam*(1-min(1,(y/ye))**2)
    P=V((x,y,float(zof(x,zz)))); e=.06
    def q(yy,z2):
        y2=float(yhalf(core._xa(z2)+.02,z2)); c=.5*float(smooth(1.2,3.2,z2)); xx=float(core._xa(z2))-c*(1-min(1,abs(yy)/y2)**2); return V((xx,yy,float(zof(xx,z2))))
    ty=(q(y+e,zz)-q(y-e,zz)); tz=(q(y,zz+e)-q(y,zz-e)); n=ty.cross(tz).normalized()
    if n.x>0: n=-n
    return P+n*off,n,ty.normalized(),tz.normalized()

def window(g,P,n,right,up,w,h,cols=3,rws=4,frame_mat='trim_ochre'):
    R=Matrix((right,up,n)).transposed()
    def b(cx,cy,sx,sy,sz,m,cz=0): g.box(P+R@V((cx,cy,cz)),(sx,sy,sz),m,R)
    b(0,0,w,h,.02,'window_glass',.03)
    t=.075
    b(0,h/2+t/2,w+2*t,t,.14,frame_mat,.05); b(0,-h/2-t/2,w+2.8*t,t*1.1,.19,frame_mat,.06)
    for s in(-1,1): b(s*(w/2+t/2),0,t,h,.13,frame_mat,.05)
    for i in range(1,cols): b(-w/2+w*i/cols,0,.02,h,.05,'sash',.05)
    for j in range(1,rws): b(0,-h/2+h*j/rws,w,.036 if j==rws//2 else .02,.05,'sash',.05)

def build_hull():
    cut={}
    for sd in(1,-1):
        c=Geo('cut')
        for nm,sill,w,h,xs,_,_ in PORTS:
            for x in xs:
                P,F=hframe(x,sill+h/2,sd); c.box(P,(2.0,w,h),'port_red',F)
        P,F=hframe(3.0,3.95,sd); c.box(P,(1.3,.95,1.9),'port_red',F)      # entry port
        o=c.obj('Cutters',0); o.hide_render=True; cut[sd]=o
    shell('Hull_lower',rows(-7.35,6.15,.17),xlow,300,cut)
    T=6.15
    xseg=lambda x0,x1:(lambda z,t:(float(core._xa(z)) if x0 is None else x0)*(1-t)+x1*t)
    # bow end of the topsides needs dense columns; linear in x is fine at ~0.2 m
    shell('Hull_topside',rows(T,8.6,.14),xseg(None,XBK),280,cut)
    shell('Hull_qd',rows(8.6,9.15,.1),xseg(None,XQD),160,cut); shell('Hull_fc',rows(8.6,9.0,.1),xseg(XFC,XBK),80,cut)
    shell('Hull_poop',rows(9.15,10.3,.14),xseg(None,XPOOP),80,None)
    for o in cut.values(): bpy.data.objects.remove(o)

    g=Geo('Hull_structure')
    # keel, false keel, stern post, rudder
    g.box((-4.0,0,-7.62),(45.6,.46,.62),'copper'); g.box((-4.0,0,-7.99),(45.6,.42,.14),'hull_wood')
    zq=np.concatenate([np.linspace(-7.35,-6.2,10),np.linspace(-5.8,.6,16)]); fr=[]
    for q in zq: fr.append((float(core._xf(q)),q))
    outr=[]
    for i,(x,z) in enumerate(fr):
        a=fr[max(i-1,0)]; b=fr[min(i+1,len(fr)-1)]; tx,tz=b[0]-a[0],b[1]-a[1]; l=math.hypot(tx,tz); w=.62; outr.append((x+tz/l*w,z-tx/l*w))
    ring=[(18.0,-7.93),(18.0,-7.3)]+[(x-.5,z+.15) for x,z in fr]+outr[::-1]
    # build as quads so the concave outline stays clean
    st=[(18.2,-7.3)]+[(x-.5,z+.12) for x,z in fr]; so=[(18.2,-7.93)]+[(x,max(z,-7.93)) for x,z in outr]
    vs=[(x,sy*.225,z) for sy in(-1,1) for x,z in st+so]; m=len(st); q=2*m; fs=[]
    for i in range(m-1): fs+=[(i,m+i,m+i+1,i+1),(q+i,q+i+1,q+m+i+1,q+m+i),(m+i,q+m+i,q+m+i+1,m+i+1)]
    g.add(vs,fs,'hull_paint')
    g.add(*_plate([(-26.4,-7.9),(-27.2,-7.9),(-28.95,3.4),(-28.1,3.4)],.44,0),'hull_paint')
    g.add(*_plate([(-27.28,-7.6),(-29.6,-7.4),(-29.75,-4.5),(-29.6,-1.2),(-29.62,.6),(-29.3,1.2),(-29.35,3.3),(-29.0,3.5)],.36,0),'hull_paint')
    for z in(-6.3,-4.4,-2.5,-.7,1.4):
        xh=-27.35-(z+7.6)*.157; g.box((xh-.35,0,z),(2.3,.5,.13),'iron')
    # stern panel
    zs=np.concatenate([np.linspace(-.7,3.2,24),np.linspace(3.35,10.3,40)]); P=[]
    for z in zs:
        ye=float(yhalf(core._xa(z)+.02,z)); P.append([tuple(stern_pt(ye*t,z)[0]) for t in np.linspace(-1,1,29)])
    g.grid(P,'stern_paint')
    # counters: rails
    def srail(zz,w,h,mat,ext=0.0):
        ye=float(yhalf(core._xa(zz)+.02,zz))+ext; g.rail([stern_pt(ye*t,zz,w/2-.03)[0] for t in np.linspace(-1,1,33)],w,h,mat)
    for zz,w,h,m in[(1.45,.2,.22,'black_paint'),(2.42,.16,.14,'trim_ochre'),(3.22,.26,.2,'trim_ochre'),(3.62,.16,.1,'trim_ochre'),(5.35,.3,.16,'trim_ochre'),(5.72,.18,.1,'trim_ochre'),(7.42,.3,.16,'trim_ochre'),(7.78,.18,.1,'trim_ochre'),(9.3,.34,.18,'trim_ochre')]: srail(zz,w,h,m,.12)
    # three tiers of stern windows + pilasters + balusters
    for z0,z1,n in[(3.82,5.1,9),(5.92,7.18,9),(7.96,9.1,9)]:
        ye=float(yhalf(core._xa(z0)+.02,z0))-.12; sp=2*ye/n
        for i in range(n):
            y=-ye+sp*(i+.5); P,nn,ty,tz=stern_pt(y,(z0+z1)/2,.02)
            if ty.y>0: pass
            window(g,P,nn,-ty if (ty.cross(tz)).dot(nn)<0 else ty,tz,sp*.62,(z1-z0)*.88)
        for i in range(n+1):
            y=max(-ye+.02,min(ye-.02,-ye+sp*i)); a=stern_pt(y,z0-.1,.07)[0]; b=stern_pt(y,z1+.08,.07)[0]; g.beam(a,b,.2,.1,'stern_paint',up=(-1,0,0))
            for q,sz in((a,.27),(b,.27)): g.box(q,(.18,sz,.12),'trim_ochre')
    for z0 in(5.42,7.5):   # false balustrades
        ye=float(yhalf(core._xa(z0)+.02,z0))
        for k in range(46):
            y=-ye*.97+2*ye*.97*k/45; a=stern_pt(y,z0,.06)[0]; b=stern_pt(y,z0+.26,.06)[0]; g.tube([a,a.lerp(b,.35),a.lerp(b,.7),b],[.03,.055,.03,.045],'trim_ochre',6)
    # stern chase ports (closed lids)
    for y in(-3.1,-1.35,1.35,3.1):
        P,nn,ty,tz=stern_pt(y,1.95,.04); g.box(P,(.92,.72,.09),'black_paint',Matrix((ty,tz,ty.cross(tz))).transposed())
    # taffrail: arched carved board
    N=41; top=[];bot=[]; xt=float(core._xa(10.3))-.42
    for k in range(N):
        t=-1+2*k/(N-1); y=4.9*t; zt=13.05+1.25*(1-abs(t)**2.4)-.35*smooth(.75,1,abs(t)); top.append(V((xt-.28-.3*(1-t*t),y,zt))); bot.append(V((xt+.08-.1*(1-t*t),y,11.55)))
    vs=[p for a,b in zip(bot,top) for p in(a,b,a+V((.22,0,0)),b+V((.22,0,0)))]; fs=[]
    for k in range(N-1):
        a=4*k;b=a+4; fs+=[(a,a+1,b+1,b),(a+2,b+2,b+3,a+3),(a+1,a+3,b+3,b+1),(a,b,b+2,a+2)]
    fs+=[(0,2,3,1),(4*N-4,4*N-3,4*N-1,4*N-2)]; g.add(vs,fs,'stern_paint')
    g.rail([p+V((.08,0,.05)) for p in top],.42,.16,'trim_ochre')
    g.rail([a.lerp(b,.05)+V((-.07,0,0)) for a,b in zip(bot,top)],.2,.12,'trim_ochre')
    figs=Geo('Stern_figures'); cg=Geo('Stern_carving'); carve.taffrail(cg,figs)
    # quarter galleries
    bz=pchip([2.2,2.9,3.6,5.3,7.4,9.3,9.9,10.4],[.02,.45,.95,1.05,.98,.85,.45,.03]); Lz=pchip([2.2,3.5,9.3,10.4],[1.3,3.9,3.5,1.2])
    def qg(u,zz,off=0,side=1):
        x=float(core._xa(zz))-.25+(1-u)*float(Lz(zz)); P,n=hp(max(x,float(core._xa(zz))+.03),zz,0,side); P.x=x
        return P+V((0,side*(float(bz(zz))*min(1,math.sin(math.pi/2*min(1,u*1.7+.001)))**.6+off),0))
    for sd in(1,-1):
        zs=np.linspace(2.2,10.4,60); us=np.linspace(0,1,24)
        g.grid([[tuple(qg(u,z,0,sd)) for u in us] for z in zs],'stern_paint')
        g.grid([[tuple(qg(1,z,0,sd).lerp(stern_pt(sd*float(yhalf(core._xa(z)+.02,z)),z)[0],t)) for t in(0,.5,1)] for z in zs],'stern_paint')
        for zz,w,h in[(3.22,.2,.2),(3.62,.14,.1),(5.35,.24,.16),(5.72,.14,.1),(7.42,.24,.16),(7.78,.14,.1),(9.3,.28,.18)]:
            pts=[qg(u,zz,.05,sd) for u in us]; zz<5.5 and pts.append(pts[-1].lerp(stern_pt(sd*float(yhalf(core._xa(zz)+.02,zz)),zz)[0],.9)); g.rail(pts,w,h,'trim_ochre')
        for z0,z1 in[(3.82,5.1),(5.92,7.18),(7.96,9.1)]:
            zm=(z0+z1)/2
            for u in(.3,.56,.82):
                P=qg(u,zm,.03,sd); tx=(qg(u+.03,zm,0,sd)-qg(u-.03,zm,0,sd)).normalized(); tz=(qg(u,zm+.1,0,sd)-qg(u,zm-.1,0,sd)).normalized(); n=tx.cross(tz);
                if n.y*sd<0: tx=-tx; n=-n
                window(g,P,n.normalized(),tx,tz,.72,(z1-z0)*.86)
            for u in(.17,.43,.69,.96): g.beam(qg(u,z0-.08,.06,sd),qg(u,z1+.06,.06,sd),.13,.1,'trim_ochre',up=(0,sd,0))
        for z0,z1 in[(3.82,5.1),(5.92,7.18),(7.96,9.1)]:
            zm=(z0+z1)/2; f=lambda z,t:qg(1,z,0,sd).lerp(stern_pt(sd*float(yhalf(core._xa(z)+.02,z)),z)[0],t)
            P=f(zm,.5); tx=(f(zm,.7)-f(zm,.3)).normalized(); tz=(f(zm+.1,.5)-f(zm-.1,.5)).normalized(); n=tx.cross(tz)
            if n.x>0: tx=-tx; n=-n
        carve.stern_side(cg,figs,lambda z,t:qg(1,z,0,sd).lerp(stern_pt(sd*float(yhalf(core._xa(z)+.02,z)),z)[0],t),sd)
        # lower finishing drop
        g.ball(qg(.5,2.35,.1,sd),(.55,.22,.35),'gold_leaf')
        for k in range(3): sgn=qg(.75-.2*k,9.95,.1,sd); g.ball(sgn,(.3,.1,.16),'gold_leaf')
    cg.obj('Hull',40); figs.obj('Hull',180)
    # mouldings along the topsides
    def srl(zz,x0,x1,w,h,mat,off=0):
        n=max(8,int(abs(x1-x0)/.45));
        for sd in(1,-1): g.rail([hp(x0+(x1-x0)*i/n,zz,w/2-.03+off,sd)[0] for i in range(n+1)],w,h,mat)
    A=-29.0
    for zz,x0,x1,w,h,m in[(2.5,A,27.6,.09,.07,'black_paint'),(4.7,A,27.8,.12,.09,'black_paint'),(5.5,A,27.8,.1,.08,'black_paint'),(6.86,A,XBK,.16,.12,'black_paint'),(7.6,A,XBK,.12,.09,'black_paint'),
        (8.64,XQD,XFC,.62,.14,'black_paint'),(9.2,A,XQD,.62,.14,'black_paint'),(9.05,XFC,XBK,.62,.14,'black_paint'),(10.34,A,XPOOP,.6,.14,'black_paint')]: srl(zz,x0,x1,w,h,m,-.28 if w>.5 else 0)
    # beakhead bulkhead
    zz=[6.1,7,8,9.0]; P=[[(XBK+.03,float(yhalf(XBK,z))*t,float(zof(XBK,z))) for t in np.linspace(-1,1,13)] for z in np.linspace(6.1,9.05,8)]
    g.grid(P,'stern_paint')
    z0=float(zof(XBK,6.15))
    for y in np.linspace(-3.7,3.7,11):
        if abs(y)>.7: g.box((XBK+.09,y,z0+1.45),(.14,.14,2.8),'trim_ochre')
    for zt in(.12,1.95,2.85): g.box((XBK+.1,0,z0+zt),(.2,8.1,.14),'trim_ochre')
    for s in(-1,1):
        g.box((XBK+.1,s*1.48,z0+1.0),(.08,.6,1.7),'trim_dark');
        g.lathe([(0,0),(.62,0),(.62,2.1),(.68,2.15),(.6,2.3),(.35,2.62),(0,2.75)],'stern_paint',mat4(Matrix.Identity(3),(XBK+.15,s*3.15,z0)),20)
        for a in(-.5,.1,.7): g.box((XBK+.15+.63*math.cos(a),s*3.15+s*.63*math.sin(a),z0+1.45),(.06,.24,.34),'window_glass',Matrix.Rotation(s*a,3,'Z'))
    # beakhead platform grating
    P=[];zz=6.12
    for x in np.linspace(XBK,28.35,10):
        yh=float(yhalf(min(x,28.4),zz)); P.append([(x,yh*t,float(zof(x,zz))) for t in(-1,-.5,0,.5,1)])
    g.grid(P,'grating',flip=True)
    P=[]
    for x in np.linspace(28.2,32.4,14):
        yh=max(.25,1.9*(1-((x-28.2)/4.6))**.8); P.append([(x,yh*t,7.02+.02*(x-28)**2) for t in(-1,-.5,0,.5,1)])
    g.grid(P,'grating',flip=True)
    # knee of the head / cutwater
    kp=[(27.2,-3.6),(27.9,-1.4),(28.9,.7),(30.1,2.6),(31.4,4.3),(32.5,5.7),(33.1,6.9),(33.35,7.9),(33.0,8.3),(32.3,7.7),(31.2,7.0),(29.8,6.75),(28.35,6.8),(28.3,3),(27.95,.5),(27.2,-1.8)]
    g.add(*_plate(kp,.42,0),'hull_paint')
    # cheeks & head rails & timbers
    for sd in(1,-1):
        for z0c,th in((3.4,.26),(4.6,.22)):
            pts=cspline([hp(24.8,z0c-1.0,.1,sd)[0],hp(26.8,z0c-.9,.1,sd)[0],V((28.7,sd*.75,z0c+.35)),V((30.3+.3*(z0c-3.4),sd*.32,z0c+1.1)),V((31.8+.35*(z0c-3.4),sd*.25,z0c+2.5))],7)
            g.rail(pts,.3,th,'black_paint');
        rl=[]
        for k,(d,w) in enumerate(((0,.26),(.95,.18),(1.75,.18))):
            pts=cspline([(25.6,sd*(4.15-.1*k),z0+2.75-1.2*k*.7 if k else z0+2.8),(26.9,sd*(3.55-.35*k),8.35-d),(28.7,sd*(2.35-.35*k),7.72-d*.92),(30.6,sd*(1.3-.2*k),7.65-d*.8),*([(31.4,sd*.84,8.02)] if not k else [(32.2,sd*(.62-.05*k),8.15-d*.62),(33.0,sd*.36,8.9-d*.6)])],9)
            g.rail(pts,.17,w,'trim_ochre' if k else 'black_paint'); rl.append(pts)
        for i in(10,18,26,34):
            a=rl[0][i]; b=rl[2][min(i,len(rl[2])-1)]; g.beam(a+V((0,-sd*.03,0)),V((b.x-.1,b.y-sd*.1,b.z-.35)),.15,.13,'black_paint',up=(1,0,0))
        # hawse holes
        for dy in(.95,1.75):
            zz=2.95; ys=[float(yhalf(x,zz)) for x in np.linspace(26,28.38,120)]; xi=int(np.argmin([abs(q-dy) for q in ys])); xh=np.linspace(26,28.38,120)[xi]; P,n=hp(xh,zz,.03,sd)
            R=zframe(V((n.x,n.y,-.15))); g.lathe([(.36,-.1),(.36,.1),(.24,.13),(.2,.0),(.2,-.08)],'lead',mat4(R,P),20); g.lathe([(.19,0),(.19,.03)],'void_black',mat4(R,P),14)
        # cathead
        a=V((24.0,sd*3.2,9.75)); d=V((.62,sd*.78,.2)).normalized(); b=a+d*4.5; g.beam(a,b,.42,.44,'black_paint'); g.box(b,(.06,.46,.48),'gold_leaf',frame(d)); g.ball(b+d*.05,(.08,.18,.18),'gold_leaf')
        # channels, with brackets
        for k,xs in DEAD.items():
            x0,x1=xs[0]+.55,xs[-1]-.55; n=26; inn=[hp(x0+(x1-x0)*i/n,CHZ,-.1,sd)[0] for i in range(n+1)]; w=.95 if k!='mizzen' else .75
            vs=[];
            for p in inn: vs+=[p+V((0,0,.06)),p+V((0,sd*w,.06)),p+V((0,sd*w,-.07)),p+V((0,0,-.07))]
            fs=[(4*i+j,4*i+(j+1)%4,4*i+4+(j+1)%4,4*i+4+j) for i in range(n) for j in range(4)]+[(0,3,2,1),(4*n,4*n+1,4*n+2,4*n+3)]
            g.add(vs,fs,'black_paint')
            for i in range(2,n,5):
                p=inn[i]; g.beam(p+V((0,sd*(w-.15),-.08)),hp(p.x,CHZ-.62,0,sd)[0],.12,.12,'black_paint',up=(1,0,0))
        # entry port surround
        P,F=hframe(3.0,3.95,sd)
        for s in(-1,1): g.box(P+F@V((.14,s*.62,-.02)),(.26,.2,2.05),'trim_ochre',F)
        g.box(P+F@V((.34,0,1.12)),(.7,1.7,.12),'trim_ochre',F); g.box(P+F@V((.3,0,1.24)),(.6,1.4,.12),'black_paint',F); g.box(P+F@V((.34,0,-1.03)),(.72,1.7,.12),'trim_ochre',F)
        # side steps
        for i in range(24):
            zz=-.1+.3*i
            if zz>8.3 or 2.7<zz<5.35: continue
            xx=3.0 if zz<2.8 else 4.95
            if xx>4 and 5.5<zz<6.7 and 0: continue
            P,F=hframe(xx,zz,sd); P=hp(xx,zz,0,sd)[0]; g.box(P+F@V((.06,0,0)),(.16,.75,.09),'black_paint',F)
    # port lids, rigols
    for nm,sill,w,h,xs,gs,lid in PORTS:
        for sd in(1,-1):
            for x in xs:
                P,F=hframe(x,sill+h+.03,sd); P=hp(x,sill+h+.03,0,sd)[0]
                if nm in('LGD','MGD'):
                    pts=[P+F@V((.05,(w*.62)*t,.12+.13*(1-t*t))) for t in np.linspace(-1,1,9)]; g.rail(pts,.1,.05,'black_paint')
                if not lid: continue
                th=math.radians(min(96,max(58,random.gauss(80,6.5)))); R=F@Matrix.Rotation(-th,3,'Y')@Matrix.Rotation(random.gauss(0,.018),3,'X')  # hang-down vector rotates out/up
                c=P+F@V((.05,0,0))+R@V((0,0,-h/2));
                R2=R; g.box(c+R2@V((.03,0,0)),(.06,w*.98,h*.98),'black_paint',R2); g.box(c-R2@V((.03,0,0)),(.055,w*.9,h*.9),'port_red',R2)
                for s in(-1,1):
                    g.box(c+R2@V((.066,s*w*.3,.05)),(.02,.07,h*.85),'iron',R2)
                    q=c+R2@V((.08,s*w*.3,-h*.36)); tgt=hp(x+s*w*.18,min(sill+h+(.45 if nm=='LGD' and abs(x-3)<1.2 else .95),sill+2.0),.03,sd)[0]; ROPES.line(q,tgt,.014,'rope_run',.02)
    g.obj('Hull',35)
    decks(); import interior; interior.build(); import clutter; st=random.getstate(); clutter.build(); random.setstate(st)
    guns()
    head_figure()
    deadeyes()

def deck_grid(g,zz,x0,x1,inset=.33,y0=None,mat='deck_plank'):
    P=[]; n=max(3,int(abs(x1-x0)/.6))
    for x in np.linspace(x0,x1,n+1):
        yb=float(yhalf(x,zz))-inset
        ts=np.linspace(-1,1,13) if y0 is None else np.linspace(0,1,4)
        row=[]
        for t in ts:
            y=yb*t if y0 is None else (yb-y0)*t*1+y0
            row.append((x,y,float(zof(x,zz))+.16*(1-(y/7.5)**2)))
        P.append(row)
    g.grid(P,mat,flip=True); return P
def dz(x,zz,y=0): return float(zof(x,zz))+.16*(1-(y/7.5)**2)
def grating(g,x,y,zz,lx,ly):
    z=dz(x,zz,y); g.box((x,y,z+.1),(lx+.24,ly+.24,.22),'hull_wood'); g.box((x,y,z+.2),(lx,ly,.06),'grating')
def ladder(g,a,b,w,n=9):
    a,b=V(a),V(b); d=b-a; s=V((0,0,1)).cross(d).normalized()
    for q in(-1,1): g.beam(a+s*q*w/2,b+s*q*w/2,.05,.24,'hull_wood')
    for i in range(1,n): p=a.lerp(b,i/n); g.box(p,(.24,w,.04) if abs(d.x)>abs(d.y) else (w,.24,.04),'deck_plank')
def decks():
    g=Geo('Decks')
    import interior; interior.decks_open(g)
    for sd in(1,-1):
        P=[]
        for x in np.linspace(XQD,XFC,12):
            yb=float(yhalf(x,QD))-.33; ys=np.linspace(yb-1.7,yb,4); P.append([(x,sd*y,dz(x,QD,y)) for y in ys])
        g.grid(P,'deck_plank',flip=sd>0)
        g.rail([(x,sd*(float(yhalf(x,QD))-2.05),dz(x,QD)-.1) for x in np.linspace(XQD,XFC,12)],.16,.3,'hull_wood')
    # waist skid beams
    for x in(2.9,4.4,5.8,8.2,10.6,12.2): g.rail([(x,y,dz(x,QD,y)-.12) for y in np.linspace(-1,1,11)*(float(yhalf(x,QD))-.4)],.34,.32,'inner_paint')
    # breaks: carlings and rails w/ turned stanchions
    for x,zz,hh in((XQD,QD,1.0),(XFC,QD,1.0),(XPOOP,POOP,.95)):
        yb=float(yhalf(x,zz))-.4; yy=yb if zz==POOP else yb-1.7
        g.rail([(x,y,dz(x,zz,y)-.1) for y in np.linspace(-yb,yb,15)],.24,.36,'inner_paint')
        gaps=[(q-.5,q+.5) for q in {XPOOP:(-3.9,3.9),XQD:(2.6,),XFC:(-2.6,)}[x]]; ed=[-yy]+[e for q in gaps for e in q]+[yy]      # open at the ladder heads
        for a,b in zip(ed[::2],ed[1::2]): g.rail([(x,y,dz(x,zz,y)+hh) for y in np.linspace(a,b,max(3,int((b-a)/.8)))],.26,.12,'black_paint')
        m=int(yy*2/.42)
        for y in [-yy+2*yy*i/m for i in range(m+1)]+[e for q in gaps for e in(q[0]-.06,q[1]+.06)]:
            if any(q0-.03<y<q1+.03 for q0,q1 in gaps): continue
            z=dz(x,zz,y); g.lathe([(.05,0),(.05,.12),(.03,.18),(.06,.42),(.035,.65),(.05,.8),(.05,hh)],'trim_ochre',mat4(Matrix.Identity(3),(x,y,z)),8)
        if zz==POOP:
            for i in range(20):   # leather fire buckets
                y=-yy+.3+(2*yy-.6)*i/19
                if any(q0-.1<y<q1+.1 for q0,q1 in gaps): continue
                g.lathe([(.09,-.3),(.1,-.3),(.13,.0),(.12,.0),(.1,-.25),(0,-.25)],'bucket',mat4(Matrix.Identity(3),(x+.22,y,dz(x,zz,y)-.02)),12)
    # poop bulkhead (great cabin entrance)
    x=XPOOP-.35; z=dz(x,QD); yb=float(yhalf(x,QD))-.42
    dw=.42; e_=[-yb,-yb/4-dw,-yb/4+dw,yb/4-dw,yb/4+dw,yb]
    for a,b in zip(e_[::2],e_[1::2]): g.box((x,(a+b)/2,z+1.0),(.12,b-a,2.05),'inner_paint')
    for s in(-1,1): g.box((x,s*yb/4,z+1.93),(.12,2*dw,.2),'inner_paint'); g.box((x-.42,s*(yb/4+dw+.03),z+.92),(.78,.05,1.78),'trim_dark')      # doorways, doors hooked back inside
    for y in np.linspace(-yb,yb,13): g.box((x+.08,y,z+1.0),(.08,.13,2.0),'trim_ochre')
    for i,y in enumerate(np.linspace(-yb,yb,13)[:-1]+yb/12):
        if i in(4,7): continue
        else: window(g,V((x+.07,y,z+1.25)),V((1,0,0)),V((0,1,0)),V((0,0,1)),.55,.85,3,3,'trim_ochre')
    # double steering wheel
    xw=XPOOP+1.5; z=dz(xw,QD)
    for dx in(-.42,.42):
        R=Matrix.Rotation(math.pi/2,3,'Y')
        for r,t in((.78,.055),(.5,.03)): g.tube([V((xw+dx,r*math.cos(a),z+1.15+r*math.sin(a))) for a in np.linspace(0,2*math.pi,33)],t,'mahogany',8,False)
        for a in range(10): q=a*math.pi/5; g.tube([(xw+dx,.08*math.cos(q),z+1.15+.08*math.sin(q)),(xw+dx,.72*math.cos(q),z+1.15+.72*math.sin(q)),(xw+dx,1.02*math.cos(q),z+1.15+1.02*math.sin(q))],[.03,.028,.022],'mahogany',6)
        g.box((xw+dx*1.45,0,z+.6),(.14,.4,1.2),'hull_wood')
    g.tube([(xw-.7,0,z+1.15),(xw+.7,0,z+1.15)],.16,'mahogany',14)
    g.box((xw+2.0,0,z+.6),(.6,1.7,1.2),'mahogany'); g.box((xw+2.0,0,z+1.24),(.68,1.8,.07),'mahogany')
    for y in(-.55,.55): g.lathe([(0,0),(.17,0),(.17,.1),(.1,.2),(0,.24)],'brass',mat4(Matrix.Identity(3),(xw+2,y,z+1.27)),16)
    # hatches and gratings
    for x,y,zz,a,b in((-11.6,0,QD,1.5,1.6),(-5.6,0,QD,1.4,1.8),(-1.2,0,QD,1.2,1.8),(15.2,0,QD,1.5,1.6),(23.6,0,QD,1.2,1.5),(5.6,0,UGD,3.2,2.4),(9.6,0,UGD,2.2,2.2)): grating(g,x,y,zz,a,b)
    # skylight on poop
    x=-24.5; z=dz(x,POOP); g.box((x,0,z+.3),(3.0,2.0,.6),'inner_paint')
    for s in(-1,1): g.box((x,s*.5,z+.82),(2.9,1.15,.04),'window_glass',Matrix.Rotation(-s*.5,3,'X')); [g.box((x-1.4+.35*i,s*.5,z+.85),(.05,1.15,.05),'sash',Matrix.Rotation(-s*.5,3,'X')) for i in range(9)]
    # galley chimney, belfry
    x=16.9; z=dz(x,QD); g.lathe([(.32,0),(.32,1.5),(.36,1.52),(.36,1.6),(.3,1.62)],'copper_old',mat4(Matrix.Identity(3),(x,0,z)),18); g.lathe([(0,1.95),(.34,1.95),(.46,1.62),(.46,2.1),(.3,2.2),(0,2.25)],'copper_old',mat4(Matrix.Identity(3),(x,0,z)),18)
    x=XFC+.35; z=dz(x,QD)
    for sx in(-.45,.45):
        for sy in(-.7,.7): g.box((x+sx,sy,z+1.25),(.13,.13,2.5),'trim_ochre')
    P=[[(x+u,y,z+2.5+.55*math.cos(y/.95*math.pi/2)) for y in np.linspace(-.95,.95,13)] for u in(-.7,.7)]; g.grid(P,'black_paint'); P2=[[(a,b,c+.07) for a,b,c in r] for r in P]; g.grid(P2,'lead')
    g.lathe([(0,0),(.05,.0),(.09,-.04),(.16,-.12),(.19,-.3),(.24,-.46),(.3,-.54),(.27,-.54),(.17,-.3),(0,-.15)],'brass',mat4(Matrix.Identity(3),(x,0,z+2.5)),24); g.box((x,0,z+2.52),(.12,1.5,.12),'hull_wood')
    # bitts / fife rails at each mast
    for xm,zz,sp in((-3.1,QD,1.35),(21.3,QD,1.3),(-19.6,POOP,.9)):
        z=dz(xm,zz)
        for dx in(-1.3,1.1):
            for y in(-sp,sp): g.box((xm+dx,y,z+.6),(.28,.28,1.25),'hull_wood')
            g.box((xm+dx,0,z+.95),(.22,2*sp+.9,.2),'hull_wood')
            for y in np.linspace(-sp+.2,sp-.2,7):
                g.tube([(xm+dx,y,z+.72),(xm+dx,y,z+1.2)],.028,'mahogany',6)
                pts=[V((xm+dx+.17+.05*math.sin(a*2.1),y+.12*math.cos(a),z+.72+.2*math.sin(a))) for a in np.linspace(0,14,40)]; ROPES.add(pts,.018,'rope_run')
    # ladders
    ladder(g,(XPOOP+1.6,3.9,dz(-15,QD)),(XPOOP+.1,3.9,dz(XPOOP,POOP)),.8); ladder(g,(XPOOP+1.6,-3.9,dz(-15,QD)),(XPOOP+.1,-3.9,dz(XPOOP,POOP)),.8)
    ladder(g,(XQD+1.8,2.6,dz(2.4,UGD)),(XQD,2.6,dz(XQD,QD)),.8); ladder(g,(XFC-1.8,-2.6,dz(10.6,UGD)),(XFC,-2.6,dz(XFC,QD)),.8)
    # hammock nettings: cranes + rolled hammocks
    def hammocks(x0,x1,rt):
        for sd in(1,-1):
            n=int((x1-x0)/.268); hz=[random.uniform(0,6) for _ in range(3)]
            for i in range(n):
                if random.random()<.03: continue
                x=x0+(x1-x0)*(i+.5+random.gauss(0,.13))/n; P,nn=hp(x,rt,-.16,sd);
                for lay in range(2):
                    q=P+V((random.uniform(-.02,.02),sd*(.12-.24*lay+random.uniform(-.03,.03)),.44+random.gauss(0,.055)+.05*math.sin(x*.9+hz[0]))); lean=random.gauss(.16*math.sin(x*.55+hz[1]),.12); cr=random.gauss(0,.09); fat=random.uniform(.84,1.13); tl=random.uniform(.86,1.1); by=random.uniform(-.05,.05)
                    g.tube([q+V((lean*t+by*math.cos(t*4),cr*t,t*tl)) for t in(-.38,-.34,-.27,-.12,0,.12,.25,.32,.355,.37)],[fat*r_*random.uniform(.93,1.07) for r_ in(.06,.1,.127,.118,.134,.118,.122,.106,.07,.02)],'hammock',14)
            m=int((x1-x0)/1.5)
            for i in range(m+1):
                x=x0+(x1-x0)*i/m; P,_=hp(x,rt,-.16,sd); g.tube([P+V((0,sd*.3,.75)),P+V((0,sd*.27,.12)),P+V((0,0,.0)),P+V((0,-sd*.27,.12)),P+V((0,-sd*.3,.75))],.022,'iron',6)
            top=lambda x,o:hp(x,rt,-.16,sd)[0]+V((0,sd*o*(1+.1*math.sin(x*1.7+hz[2])),.75-.05*abs(math.sin(math.pi*(x-x0)/((x1-x0)/m)))))
            for o in(.31,-.31):                 # diamond netting both sides
                k=int((x1-x0)/.19)
                for i in range(-3,k+1):
                    for dr_ in(-1,1):
                        pts=[]
                        for j in range(5):
                            xx=x0+(i+(1.5 if dr_>0 else 1.5)+dr_*(j-2)*.75)*.19
                            if x0<=xx<=x1: a_=top(xx,o); b_=hp(xx,rt,-.16,sd)[0]+V((0,sd*o*.92,.06)); pts.append(b_.lerp(a_,j/4)+V((random.uniform(-.012,.012),sd*math.copysign(.035,o)*math.sin(math.pi*j/4),0)))
                        if len(pts)>1: ROPES.add(pts,.0075,'rope_net')
            for o in(.3,-.3):
                ROPES.add([top(x,o) for x in np.linspace(x0,x1,int(m*6+1))],.016,'rope_stand')
    hammocks(-15.8,.3,9.2); hammocks(XQD+.4,XFC-.2,8.7); hammocks(XFC+.2,XBK-1.4,9.08); hammocks(-28.5,XPOOP-.2,10.36)
    coils(g)
    # shot garlands
    for sd in(1,-1):
        for x0,x1,zz in((-14.5,-10,QD),(-7.8,-6.4,QD),(2,11,UGD)):
            for x in np.arange(x0,x1,.17): P,_=hp(x,zz+.12,-.62,sd); g.ball((P.x,P.y,dz(x,zz,P.y)+.12),.07,'iron_gun',8,6)
    g.obj('Hull',35)
    boats()

def boat_mesh(L,B,H,name,clr):
    g=Geo(name); us=np.linspace(0,1,34); ts=np.linspace(0,1,12)
    def pt(u,t,ins=0):
        x=(u-.5)*L; f=min(1,(1-abs(2*u-1)**3.2)) if u>.5 else 1-.42*abs(2*u-1)**2.6
        a=t*math.pi/2; y=(B/2*max(f,.02))*math.sin(a)**.75-ins; z=-H*(math.cos(a)**.8)+ (.32*H*abs(2*u-1)**2.2)*(t*.7+.3)
        return V((x,max(y,0),z+ins*.6*(1-t)))
    for sd in(1,-1):
        g.grid([[(p.x,sd*p.y,p.z) for p in(pt(u,t) for t in ts)] for u in us],clr); g.grid([[(p.x,sd*p.y,p.z) for p in(pt(u,t,.05) for t in ts)] for u in us],'boat_in')
        g.rail([V((p.x,sd*p.y,p.z)) for p in(pt(u,1) for u in us)],.12,.09,'mahogany')
    g.add([(-L/2,sd*pt(0,t).y,pt(0,t).z) for sd in(-1,1) for t in(ts if sd>0 else ts[::-1])],[tuple(range(24))],clr)
    for u in np.linspace(.16,.84,7): p=pt(u,.86); g.box((p.x,0,p.z-.04),(.24,2*p.y-.06,.045),'mahogany')
    g.beam((-L/2+.1,0,-H+.12),(L/2-.3,0,-H+.12),.1,.12,'mahogany')
    for k in range(5): g.tube([(-L*.4,-.4+.2*k,-.02),(L*.36,-.36+.18*k,.02)],.035,'spar_wood',6)
    return g.obj('Boats',40)
CR=random.Random(77)
def hang_coil(p,al,n,r=.2,w=.10,k=5,mat='rope_run',t=.016):
    """coil hung on a pin at p: loops along al (rail direction), falling down, off the wall along n"""
    pts=[]; m=22
    for i in range(k*m+1):
        a=2*math.pi*i/m; q=i/(k*m); pts.append(p+al*(w*math.sin(a)*(1+.18*math.sin(1.7*i/m+p.x)))+n*(.05+.05*math.sin(a*.5+q*9)*.6+.02*q)-V((0,0,r*(1-math.cos(a))*(1+.10*math.sin(2.3*i/m+p.x*3)))))
    ROPES.add(pts,t,mat); ROPES.add([p+n*.03+V((0,0,.05)),p+n*.12-V((0,0,.10)),p+n*.13-V((0,0,r)),p+n*.10-V((0,0,r*1.5))],t,mat)
def deck_coil(p,zz,r=.27,k=5,t=.018,mat='rope_run'):
    pts=[]; m=24; e=CR.uniform(0,6)
    for i in range(k*m+1): a=2*math.pi*i/m+e; j=i/m; rr=r*(1-.10*(j%3)+.06*math.sin(j*4.1+e)); pts.append(p+V((rr*math.cos(a)*(1+.07*math.sin(j+e)),rr*math.sin(a),t+j*t*1.25+.01*math.sin(a*2+j*3))))
    a=e+CR.uniform(1,4); tail=[p+V((math.cos(a)*(r+.9-.25*q),math.sin(a)*(r+.9-.25*q)+.10*math.sin(q*2),t)) for q in range(3)]; tail=[V((q.x,q.y,dz(q.x,zz,q.y)+t)) for q in tail]; ROPES.add(tail+pts,t,mat)
def coils(g):
    ports=[x for nm,_,w,_,xs,*_ in PORTS if nm not in('LGD','MGD','UGD') for x in xs]
    for zz,x0,x1 in((QD,-15.6,.2),(QD,XFC+.6,XBK-1.),(POOP,-28.,-17.5)):
        for sd in(1,-1):
            x=x0; run=[]
            while x<x1:
                if all(abs(x-p)>1.0 for p in ports) or zz==POOP: run.append(x)
                x+=.42*CR.uniform(.85,1.25)
            for x in run:
                if CR.random()<.12: continue
                h=.55 if zz==POOP else 1.0; P,n=hp(x,zz+h,-.5,sd); w=V((-n.x,-n.y,0)).normalized(); al=V((0,0,1)).cross(w); g.box(P-w*.03,(.44,.12,.07),'hull_wood',Matrix((al,w,V((0,0,1)))).transposed()); g.tube([P-V((0,0,.12)),P+V((0,0,.14))],.02,'mahogany',6); hang_coil(P+V((0,0,.03)),al,w,CR.uniform(.14,.22) if h>.6 else .13,CR.uniform(.08,.12),CR.choice((4,5,6)))
    for x,y,zz in((-14.2,2.9,QD),(-5.2,2.6,QD),(-1.6,-3.2,QD),(-9.6,-2.2,QD),(-3.9,3.4,QD),(-12.9,-3.6,QD),(14.2,2.7,QD),(19.4,-2.4,QD),(22.6,2.5,QD),(24.3,-1.7,QD),(18.2,3.3,QD),(-18.6,2.4,POOP),(-21.4,-2.6,POOP),(-27.4,1.6,POOP),(-22.4,3.1,POOP)): deck_coil(V((x,y,dz(x,zz,y))),zz,CR.uniform(.22,.33),CR.choice((4,5,7)),CR.choice((.016,.02,.026)))
def boats():
    zt=lambda x:dz(x,QD)+.04
    for (L,B,H,x,y,nm,cl) in((10.4,3.1,1.35,6.6,0.0,'Launch','boat_white'),(9.6,2.0,.95,7.1,2.75,'Barge','boat_green'),(8.6,2.1,.95,6.8,-2.8,'Cutter','boat_white')):
        o=boat_mesh(L,B,H,nm,cl); o.location=(x,y,zt(x)+H+.12)
        g=Geo(nm+'_chocks'); [g.box((x+dx,y,zt(x)+.16),(.18,B*.72,.42),'hull_wood') for dx in(-2.6,2.4)]; g.obj('Boats',0)
        for dx in(-2.6,2.4): ROPES.add([V((x+dx,y+B*.52*math.sin(a),zt(x)+H+.05+.35*math.cos(a)*(1 if math.cos(a)>0 else H*3.2))) for a in np.linspace(-2.25,2.25,17)],.03,'rope_run')

def guns():
    gm=gun_mesh('gun'); cm=gun_mesh('carronade');
    for o in(gm,cm): o.hide_render=True; o.hide_viewport=True; o.location=(0,0,-60)
    # apply bevel once so instances share it
    dg=bpy.context.evaluated_depsgraph_get
    for nm,sill,w,h,xs,gs,lid in PORTS:
        for sd in(1,-1):
            for i,x in enumerate(xs):
                P,F=hframe(x,sill+h*.47,sd); src=cm if nm=='CAR' else gm; reach=(1.05 if nm=='CAR' else 2.93-1.0)*gs
                ob=bpy.data.objects.new(f'{nm}_{"P" if sd>0 else "S"}{i+1:02d}',src.data); coll('Guns').objects.link(ob)
                el=random.gauss(.006,.014); reach+=random.gauss(0,.07); ob.matrix_world=mat4(F@Matrix.Rotation(random.gauss(0,.014),3,'Z')@Matrix.Rotation(-el,3,'Y'),P-F@V((reach,0,0)),gs)
                if nm in('UGD','QD','FC','CAR'):   # breeching rope and side tackles
                    T=ob.matrix_world; n_=F.col[0]; al=F.col[1]; ins=P-n_*.42
                    for s_ in(-1,1):
                        ring=ins+al*(s_*(w*.5+.32))-V((0,0,.18)); q0=T@V((-.2,0,.02)); q1=T@V((.25,s_*.46,-.12)); q2=q1.lerp(ring,.55)-V((0,0,.2)); ROPES.add(cspline([q0,T@V((-.12,s_*.24,-.04)),q1,q2,ring],6),.034,'rope_run')
                        a=T@V((.15,s_*.44,-.42)); b=ins+al*(s_*(w*.5+.5))-V((0,0,.42)); [ROPES.line(a+V((0,0,o)),b+V((0,0,o)),.011,'rope_run') for o in(-.04,0,.04)]
                m=ob.modifiers.new('bev','BEVEL'); m.width=.012; m.segments=2; m.limit_method='ANGLE'; m.angle_limit=math.radians(50)
    bpy.data.objects.remove(gm); bpy.data.objects.remove(cm)

def head_figure():
    """1803 figurehead: royal arms under a crown, supported by two cherubs."""
    carve.figurehead()
    # lanterns
    g=Geo('Lanterns'); xt=float(core._xa(10.3))-.7
    for y,s,h in((0,1.25,15.6),(2.9,1,14.75),(-2.9,1,14.75)):
        p=V((xt-.45,y,h)); T=mat4(Matrix.Identity(3),p,s)
        g.lathe([(.05,-.5),(.12,-.42),(.1,-.36),(.3,-.28),(.34,-.24),(.34,-.18)],'gold_leaf',T,6); g.lathe([(.29,-.18),(.42,.42)],'lantern_glass',T,6); g.lathe([(.44,.42),(.46,.48),(.34,.62),(.2,.74),(.12,.78),(.12,.84),(.05,.9),(.06,.98),(0,1.05)],'gold_leaf',T,6)
        for k in range(6): a=k*math.pi/3; g.tube([T@V((.3*math.cos(a),.3*math.sin(a),-.18)),T@V((.43*math.cos(a),.43*math.sin(a),.42))],.025*s,'gold_leaf',5)
        g.lathe([(.05,-.2),(.05,.12),(.02,.14)],'candle',T,8)
        g.tube(cspline([p+V((0,0,-.5*s)),p+V((-.12,0,-.9)),p+V((.25,0,-1.35)),p+V((.7,0,-1.35))],5),.05,'iron',7)
    g.obj('Hull',30)
    # ship's name on the counter
    cu=bpy.data.curves.new('Name','FONT'); cu.body='VICTORY'; cu.size=.72; cu.extrude=.02; cu.align_x='CENTER'; cu.align_y='CENTER'; cu.space_character=1.45
    o=bpy.data.objects.new('Name',cu); bpy.context.scene.collection.objects.link(o); dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o)
    for v in me.vertices:
        P,n,ty,tz=stern_pt(-v.co.x,2.84,.04+v.co.z); v.co=P+tz*v.co.y
    me.materials.clear(); me.materials.append(getmat('gold_leaf')); o=bpy.data.objects.new('Ship_name',me); coll('Hull').objects.link(o)

def deadeye_mesh():
    g=Geo('Deadeye'); g.lathe([(0,-.06),(.12,-.06),(.155,-.035),(.14,0),(.155,.035),(.12,.06),(0,.06)],'black_paint',None,16)
    for a in(90,210,330): a=math.radians(a); g.lathe([(.026,-.064),(.026,.064)],'void_black',Matrix.Translation((.07*math.cos(a),.07*math.sin(a),0)),8)
    return g.obj('Rigging',40)
DE_LOW={}  # (mast,side)->list of upper deadeye anchor points
def deadeyes():
    src=deadeye_mesh(); g=Geo('Chains')
    MX={'fore':(21.3,26.0),'main':(-3.1,28.0),'mizzen':(-19.8,25.4)}
    for k,xs in DEAD.items():
        w=.95 if k!='mizzen' else .75; s=1.15 if k!='mizzen' else .85
        for sd in(1,-1):
            up=[]
            for x in xs:
                p=hp(x,CHZ,-.1,sd)[0]+V((0,sd*(w-.03),.05)); xm,zm=MX[k]; d=(V((xm,sd*.4,zm))-p).normalized()
                lo=p+d*.24; hi=p+d*1.35; tang=V((1,0,0)); X=(tang-d*tang.dot(d)).normalized(); N=X.cross(d); R=Matrix((X,d,N)).transposed()
                for q in(lo,hi): o=bpy.data.objects.new('Deadeye',src.data); o.matrix_world=mat4(R,q,s); coll('Rigging').objects.link(o)
                for a,r in((90,.07),(210,.07),(330,.07)):
                    a=math.radians(a); e=X*(r*s*math.cos(a)); f=d*(r*s*math.sin(a)); ROPES.add([lo+e+f+N*.03,hi+e+f*.6+N*.03],.02,'rope_lanyard'); ROPES.add([lo+e+f-N*.05,hi-e*.4+f*.6-N*.05],.02,'rope_lanyard')
                ROPES.add([lo+(X*math.cos(t)+d*math.sin(t))*.165*s for t in np.linspace(0,2*math.pi,17)],.022,'iron')
                ROPES.add([hi+(X*math.cos(t)+d*math.sin(t))*.165*s for t in np.linspace(0,2*math.pi,17)],.03,'rope_stand')
                f=hp(x-.12,5.62,.05,sd)[0]; e=hp(x-.16,5.2,.05,sd)[0]; ROPES.add([lo-d*.18*s,p+V((0,0,-.12)),f],.035,'iron'); g.ball(f,.07,'iron',8,6); g.beam(f,e,.09,.05,'iron',up=(0,sd,0)); g.ball(e,.07,'iron',8,6)
                up.append(hi+d*.17*s)
            DE_LOW[(k,sd)]=up
    g.obj('Rigging',40); bpy.data.objects.remove(src)
ROPES=Ropes()
