import bisect,functools
"""Geometry helpers + the mathematical hull form of HMS Victory.
Units: 1 = 1 metre at full scale. x forward, y port, z up, waterline z=0, x=0 mid gundeck."""
import bpy, math, random
import numpy as np
from mathutils import Matrix, Vector
V=Vector
COLL={}
def coll(name,parent=None):
    if name not in COLL:
        c=bpy.data.collections.new(name); (parent or bpy.context.scene.collection).children.link(c); COLL[name]=c
    return COLL[name]

def pchip(xs,ys):
    xs=np.array(xs,float); ys=np.array(ys,float); h=np.diff(xs); d=np.diff(ys)/h
    m=np.zeros_like(xs); m[0]=d[0]; m[-1]=d[-1]
    for i in range(1,len(xs)-1):
        if d[i-1]*d[i]>0:
            a=2*h[i]+h[i-1]; b=h[i]+2*h[i-1]; m[i]=(a+b)/(a/d[i-1]+b/d[i])
    X,Y,H,M=xs.tolist(),ys.tolist(),h.tolist(),m.tolist(); last=len(H)-1
    def f(x):
        if isinstance(x,(float,int)):                          # single value: plain Python is far quicker than numpy
            x=min(max(float(x),X[0]),X[-1]); i=min(max(bisect.bisect_right(X,x)-1,0),last); hh=H[i]; t=(x-X[i])/hh
            return (1+2*t)*(1-t)**2*Y[i]+t*(1-t)**2*hh*M[i]+t*t*(3-2*t)*Y[i+1]+t*t*(t-1)*hh*M[i+1]
        x=np.clip(np.asarray(x,float),xs[0],xs[-1]); i=np.clip(np.searchsorted(xs,x,side='right')-1,0,len(h)-1)
        t=(x-xs[i])/h[i]
        return ((1+2*t)*(1-t)**2*ys[i]+t*(1-t)**2*h[i]*m[i]+t*t*(3-2*t)*ys[i+1]+t*t*(t-1)*h[i]*m[i+1])
    return f
def smooth(a,b,x):
    if isinstance(x,(float,int)): t=min(max((x-a)/(b-a),0.),1.); return t*t*(3-2*t)
    t=np.clip((np.asarray(x,float)-a)/(b-a),0,1); return t*t*(3-2*t)

# ------------------------------------------------------------------ hull form
_Ym=pchip([-7.35,-7.1,-6.7,-6.2,-5.4,-4.4,-3,-1.5,0,1,2.2,3.5,5,6.5,8,9.5,13],
          [.25,1.3,2.9,4.3,5.7,6.65,7.35,7.7,7.86,7.9,7.8,7.5,7.02,6.62,6.38,6.28,6.2])
_xf=pchip([-7.35,-6.9,-6,-4.5,-2.5,0,3,6,13],[19.5,21.8,23.9,25.7,27.1,28.0,28.4,28.5,28.4])
_xa=pchip([-7.35,1.4,2.3,3.2,4.0,7,12],[-26.6,-28.3,-28.8,-30.0,-30.8,-31.5,-32.7])
_pf=pchip([-7.35,-4,0,2,13],[1.5,1.95,2.6,3.0,3.1]); _qf=pchip([-7.35,-4,0,2,13],[1.15,.9,.62,.52,.5])
_pa=pchip([-7.35,-4,-2,0,2,13],[1.25,1.6,2.0,2.5,2.5,2.4]); _qa=pchip([-7.35,-4,-1,1,13],[1.5,1.35,1.1,1,1])
_ye=pchip([-7.35,-2,-.6,.2,.9,1.4,3,5,8,12],[.22,.3,.8,1.8,3.4,4.6,5.5,5.55,5.1,4.6])
def sheer(x):
    if isinstance(x,(float,int)): return 1.6*((3-x)/31)**2 if x<3 else .95*((x-3)/25)**2
    x=np.asarray(x,float); return np.where(x<3,1.6*((3-x)/31)**2,.95*(np.maximum(x-3,0)/25)**2)
_num=(float,int)
def zof(x,zz): return float(zz)+sheer(x)*smooth(-2,1.2,zz) if isinstance(x,_num) and isinstance(zz,_num) else np.asarray(zz,float)+sheer(x)*smooth(-2,1.2,zz)
@functools.lru_cache(200000)
def _yh1(x,zz):
    ym=_Ym(zz)
    if x>6: t=min(max((x-6)/(_xf(zz)-6),0.),1.); return (ym+(max(_Ym(2)*.94,ym)-ym)*smooth(2,6,zz)*t**2*.7)*max(1-t**_pf(zz),0.)**_qf(zz)
    if x<-4: ta=min(max((-4-x)/(-4-_xa(zz)),0.),1.); ye=_ye(zz); return ye+(ym-ye)*max(1-ta**_pa(zz),0.)**_qa(zz)
    return ym
def yhalf(x,zz):
    if isinstance(x,_num) and isinstance(zz,_num): return _yh1(float(x),float(zz))
    x,zz=np.broadcast_arrays(np.asarray(x,float),np.asarray(zz,float)); ym=_Ym(zz)
    xf=_xf(zz); t=np.clip((x-6)/(xf-6),0,1)
    ymf=ym+(np.maximum(_Ym(2)*.94,ym)-ym)*smooth(2,6,zz)*t**2*.7
    yf=ymf*np.maximum(1-t**_pf(zz),0)**_qf(zz)
    xa=_xa(zz); ta=np.clip((-4-x)/(-4-xa),0,1); ye=_ye(zz)
    yaft=ye+(ym-ye)*np.maximum(1-ta**_pa(zz),0)**_qa(zz)
    return np.where(x>6,yf,np.where(x<-4,yaft,ym))
WALES=[(-.15,1.08,.13),(2.62,3.3,.09),(4.78,5.42,.08),(6.95,7.5,.06)]
def waleoff(zz):
    for a,b,o in WALES:
        if a<zz<b: return o
    return 0.
def hp(x,zz,off=0.,side=1):
    """point on hull side + outward normal (plan+section), offset outward"""
    e=.05; P=np.array([x,float(yhalf(x,zz)),float(zof(x,zz))])
    dx=np.array([2*e,float(yhalf(x+e,zz)-yhalf(x-e,zz)),float(zof(x+e,zz)-zof(x-e,zz))])
    dz=np.array([0,float(yhalf(x,zz+e)-yhalf(x,zz-e)),2*e])
    n=np.cross(dz,dx); n/=np.linalg.norm(n)
    if n[1]<0: n=-n
    P=P+n*(off+waleoff(zz));
    return V((P[0],side*P[1],P[2])),V((n[0],side*n[1],n[2]))
# deck levels in sheer-relative height
LGD,MGD,UGD,QD,POOP=.62,2.9,5.1,7.25,9.45
XQD=0.6; XFC=12.4; XBK=25.6; XPOOP=-16.6
def railtop(x): return 10.3 if x<XPOOP else 9.15 if x<XQD else 8.6 if x<XFC else 9.0

# ------------------------------------------------------------------ mesh accumulator
class Geo:
    def __init__(s,name): s.name=name; s.v=[]; s.f=[]; s.m=[]; s.uv={}
    def add(s,vs,fs,mat,uvs=None):
        o=len(s.v); s.v.extend([tuple(p) for p in vs]);
        for f in fs: s.f.append(tuple(i+o for i in f)); s.m.append(mat)
        if uvs is not None:
            for i,u in enumerate(uvs): s.uv[o+i]=u
    def mark(s): return len(s.v),len(s.f)
    def mirror(s,mk=(0,0)):
        a,b=mk; o=len(s.v); vs=s.v[a:]; fs=s.f[b:]; ms=s.m[b:]
        s.v.extend([(x,-y,z) for x,y,z in vs]); s.f.extend([tuple(i-a+o for i in reversed(f)) for f in fs]); s.m.extend(ms)
        for i in range(a,o):
            if i in s.uv: s.uv[i-a+o]=s.uv[i]
    def box(s,c,size,mat,M=None):
        hx,hy,hz=[q/2 for q in size]; vs=[V((x,y,z)) for x in(-hx,hx) for y in(-hy,hy) for z in(-hz,hz)]
        if M is not None: vs=[M@p for p in vs]
        vs=[p+V(c) for p in vs]
        s.add(vs,[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)],mat)
    def beam(s,a,b,w,h,mat,up=(0,0,1)):
        a,b=V(a),V(b); d=b-a; L=d.length; s.box((a+b)/2,(L,w,h),mat,frame(d,up))
    def tube(s,pts,r,mat,n=10,caps=True):
        pts=[V(p) for p in pts]; k=len(pts); rs=r if hasattr(r,'__len__') else [r]*k
        vs=[];fs=[]; T0=(pts[1]-pts[0]).normalized(); up=V((0,0,1)) if abs(T0.z)<.9 else V((1,0,0)); N=T0.cross(up).normalized()
        for i,p in enumerate(pts):
            T=(pts[min(i+1,k-1)]-pts[max(i-1,0)]); T=T.normalized() if T.length>1e-9 else T0
            N=(N-T*N.dot(T)).normalized(); B=T.cross(N)
            for j in range(n):
                a=2*math.pi*j/n; vs.append(p+(N*math.cos(a)+B*math.sin(a))*rs[i])
        for i in range(k-1):
            for j in range(n):
                q=(j+1)%n; fs.append((i*n+j,i*n+q,(i+1)*n+q,(i+1)*n+j))
        if caps: fs.append(tuple(reversed(range(n)))); fs.append(tuple((k-1)*n+j for j in range(n)))
        s.add(vs,fs,mat)
    def lathe(s,prof,mat,M=None,n=24):
        """prof [(r,h)], axis local z"""
        vs=[];fs=[];k=len(prof)
        for r,h in prof:
            for j in range(n):
                a=2*math.pi*j/n; vs.append(V((max(r,1e-4)*math.cos(a),max(r,1e-4)*math.sin(a),h)))
        for i in range(k-1):
            for j in range(n):
                q=(j+1)%n; fs.append((i*n+j,i*n+q,(i+1)*n+q,(i+1)*n+j))
        fs.append(tuple(reversed(range(n)))); fs.append(tuple((k-1)*n+j for j in range(n)))
        if M is not None: vs=[M@p for p in vs]
        s.add(vs,fs,mat)
    def ball(s,c,r,mat,n=14,m=9,M=None):
        r=r if hasattr(r,'__len__') else (r,r,r); vs=[];fs=[]
        for i in range(m+1):
            th=math.pi*i/m
            for j in range(n):
                a=2*math.pi*j/n; p=V((r[0]*math.sin(th)*math.cos(a),r[1]*math.sin(th)*math.sin(a),r[2]*math.cos(th)))
                vs.append((M@p if M is not None else p)+V(c))
        for i in range(m):
            for j in range(n):
                q=(j+1)%n; fs.append((i*n+j,(i+1)*n+j,(i+1)*n+q,i*n+q))
        s.add(vs,fs,mat)
    def grid(s,P,mat,flip=False,uv=None):
        P=np.asarray(P); a,b=P.shape[:2]; fs=[]
        for i in range(a-1):
            for j in range(b-1):
                f=(i*b+j,(i+1)*b+j,(i+1)*b+j+1,i*b+j+1); fs.append(f[::-1] if flip else f)
        s.add(P.reshape(-1,3).tolist(),fs,mat,None if uv is None else np.asarray(uv).reshape(-1,2).tolist())
    def plate(s,poly,t,mat,M=None):
        """2-D polygon in local xz, thickness t in y"""
        n=len(poly); vs=[V((x,-t/2,z)) for x,z in poly]+[V((x,t/2,z)) for x,z in poly]
        if M is not None: vs=[M@p for p in vs]
        fs=[tuple(range(n)),tuple(reversed(range(n,2*n)))]+[(i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n)]
        s.add(vs,fs,mat)
    def rail(s,pts,w,h,mat,ups=None):
        """rectangular section swept along pts; w = lateral (horizontal), h = vertical"""
        pts=[V(p) for p in pts]; k=len(pts); vs=[];fs=[]
        for i,p in enumerate(pts):
            T=(pts[min(i+1,k-1)]-pts[max(i-1,0)]).normalized(); up=V(ups[i]) if ups else V((0,0,1))
            S=T.cross(up); S=S.normalized() if S.length>1e-6 else V((0,1,0)); U=S.cross(T)
            for a,b in((-1,-1),(1,-1),(1,1),(-1,1)): vs.append(p+S*(a*w/2)+U*(b*h/2))
        for i in range(k-1):
            for j in range(4): q=(j+1)%4; fs.append((i*4+j,i*4+q,(i+1)*4+q,(i+1)*4+j))
        fs+=[(3,2,1,0),tuple((k-1)*4+j for j in range(4))]; s.add(vs,fs,mat)
    def obj(s,cname,smooth_ang=35,bevel=0,mats=None):
        me=mesh_from(s.name,s.v,s.f)
        names=list(dict.fromkeys(s.m)); idx={n:i for i,n in enumerate(names)}
        for n in names: me.materials.append(getmat(n))
        me.polygons.foreach_set('material_index',np.array([idx[m] for m in s.m],dtype=np.int32))
        if s.uv:
            l=np.zeros(len(me.loops),dtype=np.int32); me.loops.foreach_get('vertex_index',l)
            arr=np.zeros((len(s.v),2),np.float32)
            for i,u in s.uv.items(): arr[i]=u
            me.uv_layers.new(name='UVMap').data.foreach_set('uv',arr[l].ravel())
        import bmesh
        bm=bmesh.new(); bm.from_mesh(me);
        if not s.uv: bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
        bm.to_mesh(me); bm.free()
        if smooth_ang: me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(smooth_ang))
        o=bpy.data.objects.new(s.name,me); coll(cname).objects.link(o)
        if bevel:
            b=o.modifiers.new('bev','BEVEL'); b.width=bevel; b.segments=2; b.limit_method='ANGLE'; b.angle_limit=math.radians(50)
        return o
def mesh_from(name,v,f):
    me=bpy.data.meshes.new(name); me.from_pydata([tuple(p) for p in v],[],f); me.update(); return me
def getmat(n):
    m=bpy.data.materials.get(n)
    return m or bpy.data.materials.new(n)
def frame(d,up=(0,0,1)):
    X=V(d).normalized(); up=V(up)
    if abs(X.dot(up.normalized()))>.995: up=V((1,0,0))
    Y=up.cross(X).normalized(); Z=X.cross(Y); return Matrix((X,Y,Z)).transposed()
def zframe(d):
    """rotation taking local z to d"""
    return V((0,0,1)).rotation_difference(V(d).normalized()).to_matrix()

# ------------------------------------------------------------------ ropes & blocks
class Ropes:
    def __init__(s): s.d={}
    def add(s,pts,r,mat='rope_run'): s.d.setdefault(mat,[]).append(([V(p) for p in pts],r))
    def line(s,a,b,r,mat='rope_run',sag=0.,n=None):
        a,b=V(a),V(b); L=(b-a).length
        if mat=='rope_run' and L>3: sag=max(sag,random.uniform(.0015,.009))      # running gear is never bar-taut
        if not sag: return s.add([a,b],r,mat)
        n=n or 10; s.add([a.lerp(b,i/n)-V((0,0,4*sag*L*(i/n)*(1-i/n))) for i in range(n+1)],r,mat)
    def build(s,cname,res=1):
        for mat,ls in s.d.items():
            cu=bpy.data.curves.new('Ropes_'+mat,'CURVE'); cu.dimensions='3D'; cu.bevel_depth=1; cu.bevel_resolution=res; cu.use_fill_caps=False
            for pts,r in ls:
                sp=cu.splines.new('POLY'); sp.points.add(len(pts)-1)
                sp.points.foreach_set('co',[c for p in pts for c in(p.x,p.y,p.z,1)])
                sp.points.foreach_set('radius',[r]*len(pts)); sp.use_smooth=True
            cu.materials.append(getmat(mat)); o=bpy.data.objects.new('Ropes_'+mat,cu); coll(cname).objects.link(o)
def inst(mesh,name,M,cname):
    o=bpy.data.objects.new(name,mesh); o.matrix_world=M; coll(cname).objects.link(o); return o
def mat4(R,t,s=1.): return Matrix.Translation(V(t))@R.to_4x4()@Matrix.Scale(s,4)
