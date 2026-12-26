"""Carved work: figurehead, stern sides, taffrail. Bodies are sculpted as blended signed-distance volumes and meshed with OpenVDB."""
from core import *
import openvdb
R0=random.Random(1803)
def cspline(pts,n=8):
    pts=[V(p) for p in pts]; P=[pts[0]*2-pts[1]]+pts+[pts[-1]*2-pts[-2]]; out=[]
    for i in range(1,len(P)-2):
        a,b,c,d=P[i-1:i+3]
        for k in range(n): t=k/n; out.append(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    return out+[pts[-1]]
# ------------------------------------------------------------------ sculpting
class SDF:
    """blend of capsules, ellipsoids and rings; k = softness of the join; sub=True carves away"""
    def __init__(s): s.o=[]
    def cap(s,a,b,ra,rb=None,k=.02,sub=False): s.o.append(('c',np.array(a,float),np.array(b,float),ra,rb if rb is not None else ra,k,sub)); return s
    def ell(s,c,r,k=.02,R=None,sub=False): s.o.append(('e',np.array(c,float),np.array(r if hasattr(r,'__len__') else (r,)*3,float),None if R is None else np.array(R),0,k,sub)); return s
    def ring(s,c,ax,r,t,k=.004): s.o.append(('r',np.array(c,float),np.array(ax,float)/np.linalg.norm(ax),r,t,k,False)); return s
    def mesh(s,h):
        lo=np.full(3,9.);hi=-lo; B=[]
        for q in s.o:
            if q[0]=='c': a,b=np.minimum(q[1],q[2])-max(q[3],q[4]),np.maximum(q[1],q[2])+max(q[3],q[4])
            elif q[0]=='e': a,b=q[1]-q[2].max(),q[1]+q[2].max()
            else: a,b=q[1]-q[3]-q[4],q[1]+q[3]+q[4]
            m=q[5]+4*h; B.append((a-m,b+m));
            if not q[6]: lo=np.minimum(lo,a-m);hi=np.maximum(hi,b+m)
        n=np.ceil((hi-lo)/h).astype(int)+1; D=np.full(n,.2,np.float32); ax=[lo[i]+h*np.arange(n[i]) for i in range(3)]
        for q,(a,b) in zip(s.o,B):
            i0=np.clip(((a-lo)/h).astype(int),0,n); i1=np.clip(((b-lo)/h).astype(int)+2,0,n); sl=tuple(slice(u,v) for u,v in zip(i0,i1))
            if min(i1-i0)<=0: continue
            P=np.stack(np.meshgrid(*[ax[i][sl[i]] for i in range(3)],indexing='ij'),-1)
            if q[0]=='c': d=q[2]-q[1]; t=np.clip(((P-q[1])@d)/max(d@d,1e-9),0,1); f=np.linalg.norm(P-q[1]-t[...,None]*d,axis=-1)-(q[3]+(q[4]-q[3])*t)
            elif q[0]=='e':
                p=P-q[1]; p=p@q[3] if q[3] is not None else p; k0=np.linalg.norm(p/q[2],axis=-1); k1=np.linalg.norm(p/q[2]**2,axis=-1)+1e-9; f=k0*(k0-1)/k1
            else: p=P-q[1]; z=p@q[2]; f=np.hypot(np.sqrt(np.maximum((p*p).sum(-1)-z*z,0))-q[3],z)-q[4]
            k=q[5]; E=D[sl]
            if q[6]: hh=np.maximum(k-np.abs(E+f),0)/k; D[sl]=np.maximum(E,-f)+hh*hh*k/4
            else: hh=np.maximum(k-np.abs(E-f),0)/k; D[sl]=np.minimum(E,f)-hh*hh*k/4
        g=openvdb.FloatGrid(.2); g.copyFromArray(D); p,q=g.convertToQuads(0.); return p*h+lo,q.tolist()
CH=dict(hip=.45,knee=.255,sh=.735,shw=.1,head=.885,hs=1.,m=1.,arm=1.)              # toddler proportions
AD=dict(hip=.525,knee=.285,sh=.815,shw=.112,head=.93,hs=.70,m=.80,arm=1.12)         # grown figure
def body(J,h,hair=True):
    """x front, y left, z up, height about 1. Left arm raised, right arm across the belly, weight on the left leg."""
    s=SDF(); m=J['m']; H=J['hip']; K=J['knee']; S=J['sh']; w=J['shw']; ar=J['arm']; tw=.012
    s.ell((0,0,H+.02),(.082*m,.104*m,.075),.03); s.ell((.022*m,-.004,H+(S-H)*.36),(.083*m,.094*m,.09),.05); s.ell((0,0,H+(S-H)*.72),(.076*m,.1*m,.1),.05)
    s.cap((-.005,-w*.82,S),(-.005,w*.82,S+.012),.046*m,None,.05)
    for q in(1,-1): s.ell((.052*m,q*.043*m,S-.05),(.032*m,.046*m,.034),.035); s.ell((-.05*m,q*.047*m,H-.005),(.06*m,.054*m,.062),.03); s.ell((-.048*m,q*.05*m,S-.06),(.03*m,.045*m,.05),.04)
    s.ell((.103*m,-.004,H+(S-H)*.33),.009,.012,None,True); s.cap((.09*m,0,S-.03),(.085*m,0,S-.11),.004,.004,.02,True)
    # head
    k=J['hs']; hz=J['head']; tl=.25; Rz=np.array(Matrix.Rotation(tl,3,'Z')); O=np.array((.012,0,hz)); q=lambda x,y,z:O+Rz@(np.array((x,y,z))*k)
    s.cap((-.004,0,S),q(-.005,0,-.045),.040*m,.036*(.5+.5*k),.03); s.ell(O,np.array((.082,.071,.09))*k,.02,Rz)
    for y in(1,-1): s.ell(q(.044,y*.031,-.026),np.array((.034,.030,.034))*k,.022,Rz)
    s.ell(q(.062,0,-.063),np.array((.02,.022,.017))*k,.02,Rz)
    for y in(1,-1): s.ell(q(.083,y*.028,.005),np.array((.018,.019,.013))*k,.010,Rz,True); s.ell(q(.0685,y*.0275,.004),.0135*k,.003); s.cap(q(.079,y*.010,.022),q(.066,y*.048,.021),.0065*k,.004*k,.008); s.cap(q(.080,y*.016,-.006),q(.074,y*.04,-.007),.0035*k,.003*k,.003); s.ell(q(.002,y*.071,-.004),np.array((.016,.009,.023))*k,.006,Rz)
    s.cap(q(.079,0,.012),q(.095,0,-.016),.006*k,.0105*k,.010)
    for y in(1,-1): s.ell(q(.085,y*.0095,-.019),.0068*k,.005)
    s.cap(q(.080,-.014,-.0365),q(.080,.014,-.0365),.0052*k,None,.006); s.cap(q(.077,-.010,-.047),q(.077,.010,-.047),.0058*k,None,.007); s.cap(q(.090,-.016,-.0418),q(.090,.016,-.0418),.002*k,None,.003,True)
    if hair:
        n=120
        for i in range(n):
            z=1-2*(i+.5)/n; a=i*2.39996; r=math.sqrt(1-z*z); d=np.array((r*math.cos(a),r*math.sin(a),z))
            if d[2]<-.45 or (d[0]>.42 and d[2]<.50+.10*math.sin(9*d[1])) : continue
            c=q(*(d*np.array((.083,.074,.091))*1.03)); e=Rz@(d+np.array([R0.uniform(-.5,.5) for _ in range(3)])); rr=R0.uniform(.011,.0165)*k; s.ring(c,e,rr,.0062*k,.005); s.ell(c,.007*k,.004)
    # arms
    def arm(a,e,h_,sd,fist):
        s.cap(a,e,.036*m,.028*m,.022); s.ell(np.array(a)*.62+np.array(e)*.38,(.034*m,)*3,.02); s.cap(e,h_,.029*m,.019*m,.014); s.ell(np.array(e)*.7+np.array(h_)*.3,(.031*m,)*3,.018)
        d=np.array(h_,float)-np.array(e); d/=np.linalg.norm(d); u=np.cross(d,(1,0,0) if abs(d[0])<.8 else (0,0,1)); u/=np.linalg.norm(u); n=np.cross(d,u); p=np.array(h_)+d*.022; s.ell(p,(.022*m,)*3,.012)
        for j in range(4): b=p+u*(j-1.5)*.0105*m+d*.012; c=b+d*.022+n*(.004+.008*fist); s.cap(b,c,.0068*m,.0062*m,.004); s.cap(c,c+d*(.018-.016*fist)+n*.014*(1+fist),.0062*m,.0052*m,.004)
        b=p+u*.018*m-d*.004; s.cap(b,b+u*.012+d*.018+n*.012,.008*m,.006*m,.006)
    arm((-.004,w,S),(.035,w+.075*ar,S+.10*ar),(.05,w+.085*ar,S+.27*ar),1,.7); arm((-.004,-w,S-.006),(.02,-w-.05*ar,S-.15*ar),(.115*m+.012,-.03,S-.215*ar),-1,.3)
    # legs
    def leg(a,k_,c,toe):
        a,k_,c,toe=[np.array(v,float) for v in(a,k_,c,toe)]; s.cap(a,k_,.062*m,.041*m,.012); s.ell(a*.65+k_*.35+(.008,0,0),(.058*m,.054*m,.085),.014); s.ell(k_+(.014,0,0),(.034*m,)*3,.010); s.cap(k_,c,.037*m,.023*m,.008); s.ell(k_*.62+c*.38+(-.014,0,0),(.038*m,.034*m,.06),.010)
        f=toe-c; f[2]=0; f/=np.linalg.norm(f)+1e-9; y=np.array((-f[1],f[0],0)); s.cap(c,c-f*.018+(0,0,-.018),.024*m,.021*m,.012); s.cap(c-f*.012+(0,0,-.012),toe,.022*m,.017*m,.016)
        for j in range(5): b=toe+y*(j-2)*.0095*m; s.cap(b,b+f*(.018-.002*abs(j-1)),.0075*m,.0068*m,.004)
    leg((0,.054*m,H-.01),(.012,.056*m,K),(-.022,.05,.047),(.045,.068,.017)); leg((.005,-.056*m,H-.01),(.080,-.040*m,K+.015),(.040,-.026 if J is CH else -.055,.078),(.100,-.034 if J is CH else -.08,.022))
    return s.mesh(h)
def put(g,vf,M,mat,mir=False):
    P,F=vf; g.add([M@V((p[0],-p[1] if mir else p[1],p[2])) for p in P],F,mat)
def fr(P,n,up,s=1.):
    """4x4 with local x=n, z near up"""
    X=V(n).normalized(); Z=V(up); Z=(Z-X*Z.dot(X)).normalized(); Y=Z.cross(X); R=Matrix((X,Y,Z)).transposed(); return mat4(R,P,s)
def lion(kind='passant'):
    """relief beast, x out of the shield, y right, z up, about 1 long, faces left"""
    s=SDF(); c=lambda a,b,ra,rb,k=.03:s.cap((.02,*a),(.02,*b),ra,rb,k)
    c((-.18,.08),(.2,.06),.12,.09,.05); c((-.2,.1),(-.33,.25),.11,.09,.05); s.ell((.05,-.37,.29),(.10,.10,.10),.03); c((-.42,.27),(-.5,.24),.05,.035);
    if kind!='horse':
        for i in range(9): a=i*.7; s.ell((.04,-.31+.11*math.cos(a),.25+.13*math.sin(a)),.042,.015)
    else: c((-.40,.36),(-.38,.46),.03,.01); [s.ell((.03,-.28+.05*i,.33-.05*i),.045,.02) for i in range(4)]
    c((-.24,.02),(-.45,.02),.055,.04); c((-.45,.02),(-.5,-.10),.04,.035); c((-.14,.0),(-.17,-.2),.055,.035); c((-.17,-.2),(-.23,-.23),.035,.03); c((.18,.04),(.14,-.12),.075,.045); c((.14,-.12),(.17,-.22),.04,.03); c((.17,-.22),(.10,-.24),.03,.03); c((.25,.04),(.31,-.1),.07,.045); c((.31,-.1),(.35,-.22),.04,.03); c((.35,-.22),(.28,-.24),.03,.03)
    c((.28,.1),(.42,.16),.03,.022); c((.42,.16),(.40,.34),.022,.022); c((.40,.34),(.27,.40),.022,.04); return s.mesh(.016)
# ------------------------------------------------------------------ carving vocabulary
def sweep(g,P,N,w,h,mat,flutes=2):
    """moulded strip along P lying on a surface with normals N; w,h = width and relief per point"""
    k=len(P); w=w if hasattr(w,'__len__') else [w]*k; h=h if hasattr(h,'__len__') else [h]*k; ss=np.linspace(-1,1,6*flutes+1); G=[]
    for i,p in enumerate(P):
        T=(P[min(i+1,k-1)]-P[max(i-1,0)]).normalized(); n=N[i]; S=n.cross(T).normalized(); r=[p-n*.04-S*w[i]*.5]
        for s in ss: r.append(p+S*(s*w[i]*.5)+n*(h[i]*(.30+.70*math.sqrt(max(0,1-s*s)))*(1-.34*(math.cos(math.pi*flutes*s)**2)**2*(abs(s)<.98))))
        G.append([tuple(v) for v in r+[p-n*.04+S*w[i]*.5]])
    G=[[tuple(P[0]-N[0]*.04)]*len(G[0])]+G+[[tuple(P[-1]-N[-1]*.04)]*len(G[0])]; g.grid(G,mat)
def volute(c,R,a0,turns,d=1,n=54): return [(c[0]+R*(1-.86*(i/n)**.8)*math.cos(a0+d*turns*2*math.pi*i/n),c[1]+R*(1-.86*(i/n)**.8)*math.sin(a0+d*turns*2*math.pi*i/n)) for i in range(n+1)]
def leaf(g,P0,d,n,L,W,curl,mat,lob=4.5,bend=0.):
    d=V(d).normalized(); n=V(n).normalized(); S0=n.cross(d); G=[]
    for i in range(41):
        l=i/40; dd=(d*math.cos(bend*l)+S0*math.sin(bend*l)); S=n.cross(dd).normalized(); c=V(P0)+dd*(L*l*(1-.12*l*curl))+n*(curl*L*(.10*math.sin(math.pi*min(1,l*1.1))+.22*max(0,l-.62)*2.6)); w=W*max(.02,math.sin(math.pi*min(1,.10+l*.90))**.75)*(1+.26*math.cos(2*math.pi*lob*l))*.5
        G.append([tuple(c+S*(s*w)-dd*(abs(s)*w*.35)+n*(W*.30*(1-s*s)*(1-.55*math.exp(-(s/.13)**2))+W*.05*math.cos(9*s+14*l)-.02)) for s in np.linspace(-1,1,17)])
    g.grid(G,mat)
def rosette(g,P,n,r,mat,mid='gold_leaf',pet=5):
    F=fr(P,n,(0,0,1) if abs(V(n).z)<.9 else (1,0,0))
    for j,(q,sz,out) in enumerate(((.62,.42,.10),(.36,.32,.22))):
        for i in range(pet): a=2*math.pi*(i+.5*j)/pet; R=F.to_3x3()@Matrix.Rotation(a,3,'X'); g.ball(F@V((r*out,-r*q*math.sin(a),r*q*math.cos(a))),(r*.17,r*sz,r*sz*.9),mat,12,8,R)
    g.ball(F@V((r*.38,0,0)),r*.17,mid,10,7)
def twist(g,P,N,r,mat,step=.8):
    """gadrooned rope moulding"""
    L=[0]; [L.append(L[-1]+(b-a).length) for a,b in zip(P[:-1],P[1:])]; n=max(4,int(L[-1]/(r*step)))
    for i in range(n+1):
        x=L[-1]*i/n; j=min(len(P)-2,max(0,int(np.searchsorted(L,x))-1)); t=(x-L[j])/max(L[j+1]-L[j],1e-6); p=P[j].lerp(P[j+1],t); T=(P[j+1]-P[j]).normalized(); nn=N[j]; R=frame(T,nn)@Matrix.Rotation(.72,3,'Z'); g.ball(p,(r*.62,r*1.22,r),mat,9,6,R)
_L={}
def glyph(c):
    if c not in _L:
        cu=bpy.data.curves.new('ch','FONT'); cu.body=c; cu.size=1.; cu.extrude=.05; cu.resolution_u=3; o=bpy.data.objects.new('ch',cu); bpy.context.scene.collection.objects.link(o); dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); v=np.array([q.co[:] for q in me.vertices]).reshape(-1,3); f=[tuple(p.vertices) for p in me.polygons]; bpy.data.objects.remove(o); bpy.data.meshes.remove(me); _L[c]=(v,f)
    return _L[c]
def letters(g,txt,size,place,length,mat,relief=.3):
    """place(s) -> (P,right,up,normal) for arc position s in 0..length; the text is spread to fill it"""
    W=[(glyph(c)[0][:,0].max()-glyph(c)[0][:,0].min())*size if c!=' ' else size*.35 for c in txt]; gap=(length-sum(W))/(len(txt)-1); x=0
    for c,w in zip(txt,W):
        if c!=' ':
            v,f=glyph(c); P,r,u,n=place(x+w/2); m=(v[:,0].max()+v[:,0].min())/2; zz=-.35 if c!='·' else -.35
            g.add([P+r*((a-m)*size)+u*((b+zz)*size)+n*(q*size*relief/.05*.2+size*.02) for a,b,q in v],f,mat)
        x+=w+gap
# ------------------------------------------------------------------ figurehead
def sheet(g,P,S,w,folds,amp,mat,thick=.012,ph=0.):
    """hanging drapery: centre line P, side vectors S, width w(l)"""
    k=len(P); A=[];B=[]
    for i in range(k):
        l=i/(k-1); T=(P[min(i+1,k-1)]-P[max(i-1,0)]).normalized(); s=V(S[i]); s=(s-T*s.dot(T)).normalized(); n=s.cross(T); ra=[];rb=[]
        for j in range(49):
            t=-1+j/24; f=amp*(.45+.55*l)*(math.sin(folds*math.pi*t+ph+1.3*math.sin(3*l+t))+.35*math.sin(2.3*folds*math.pi*t+5*l)); q=P[i]+s*(t*w(l)*.5)+n*f+T*(.06*w(l)*math.sin(folds*math.pi*t+ph)*(l>.97)); ra.append(tuple(q+n*thick)); rb.append(tuple(q-n*thick))
        A.append(ra);B.append(rb)
    g.grid(A,mat); g.grid(B,mat); g.grid([[a,b] for a,b in zip(A[-1],B[-1])],mat)
    for e in(0,-1): g.grid([[a[e],b[e]] for a,b in zip(A,B)],mat)
def girdle(g,c,rx,ry,z0,z1,M,mat,mir):
    G=[]
    for i in range(15):
        l=i/14; r=[]
        for j in range(97):
            a=2*math.pi*j/96; f=.010*math.sin(26*l+3.2*math.sin(a+.6)+a)*math.sin(math.pi*l)**.4; b=1+.10*math.sin(math.pi*l)+f*6; z=z0+(z1-z0)*l+.030*math.sin(a+.9)*(1-.4*l); p=V((c[0]+rx*b*math.cos(a),(c[1]+ry*b*math.sin(a))*(-1 if mir else 1),z)); r.append(tuple(M@p))
        G.append(r)
    g.grid(G,mat)
def figurehead():
    g=Geo('Figurehead_carving'); f=Geo('Figurehead_figures'); GO='gold_leaf'
    board=[(31.75,7.25),(33.2,7.5),(33.46,8.2),(33.44,9.7),(33.22,10.45),(32.75,10.62),(32.38,10.25),(32.2,9.3),(31.95,8.2)]; g.plate(board,.4,'black_paint')
    ch=body(CH,.0062);
    for sd in(-1,1):
        al=math.radians(52); F=fr((32.78,sd*.44,8.74),(math.cos(al),sd*math.sin(al),0),(0,0,1),1.66); mir=sd>0; put(f,ch,F,'cherub_white',mir); dm='drape_blue' if sd<0 else 'drape_red'; my=-1 if mir else 1
        girdle(f,(.004,0,0),.094,.112,.405,.52,F,dm,mir); T=lambda x,y,z:F@V((x,y*my,z)); yv_=F.to_3x3()@V((0,my,0))
        P=cspline([T(.0,-.095,.50),T(-.012,-.165,.40),T(-.03,-.205,.22),T(-.035,-.225,.05),T(-.03,-.25,-.10)],9); sheet(f,P,[yv_+F.to_3x3()@V((.35,0,0))]*len(P),lambda l:(.10+.17*l)*1.66,2.6,.030,dm)
        P=cspline([T(.03,.085,.775),T(-.045,.06,.765),T(-.10,-.02,.64),T(-.088,-.08,.50)],8); sheet(f,P,[yv_*.5+V((0,0,1))]*len(P),lambda l:.15*1.66*(.7+.5*math.sin(math.pi*l)),2.2,.022,dm)
        # scroll the cherub stands on
        n=V((0,sd,0)); y=sd*.235; mk=lambda q:[V((a,y,b)) for a,b in q]
        c1=volute((32.02,8.42),.30,1.15,1.35,1); Q=mk([(32.92,8.60),(32.72,8.72),(32.45,8.76)]); Q=cspline(Q+mk(c1[:1]),7)[:-1]+mk(c1); k=len(Q); sweep(g,Q,[n]*k,[.10+.15*math.sin(math.pi*min(1,.12+i/k*.88)) for i in range(k)],[.40-.12*i/k for i in range(k)],GO)
        leaf(g,(32.55,sd*.52,8.66),(.75,0,-.55),(0,sd,0),.62,.34,.5,GO); leaf(g,(32.62,sd*.46,8.62),(-.7,0,-.6),(0,sd,0),.55,.32,.6,GO)
        c2=volute((33.13,8.50),.20,2.6,1.3,-1); Q=mk(c2); sweep(g,Q,[n]*len(Q),[.12-.05*i/len(Q) for i in range(len(Q))],.34,GO)
        for (cx,cz,R,a,d) in((33.32,7.98,.24,2.0,-1),(32.86,7.72,.22,.7,1)): Q=mk(volute((cx,cz),R,a,1.3,d)); sweep(g,Q,[n]*len(Q),[.14-.06*i/len(Q) for i in range(len(Q))],.22,GO)
        leaf(g,(33.42,sd*.24,8.0),(-.35,sd*.1,-1),(.55,sd,0),.75,.34,.5,GO); leaf(g,(33.5,sd*.16,8.2),(0,sd*.25,-1),(1,sd*.5,0),.62,.30,.6,'leaf_green'); rosette(g,(33.60,sd*.22,8.16),(1,sd*.55,0),.15,'shield_red')
        # hair bracket: the head rail runs up behind the figure into a scroll
        Q=[V((x,sd*yy,z)) for x,yy,z in((31.35,.86,7.98),(31.85,.66,8.45),(32.08,.46,9.15),(32.16,.36,9.8))]; vv=volute((32.02,10.02),.17,-.35,1.35,1); Q=cspline(Q+[V((vv[0][0],sd*.33,vv[0][1]))],7)[:-1]+[V((a,sd*.33,b)) for a,b in vv]; sweep(g,Q,[n]*len(Q),[.20]*30+[max(.06,.2-.0028*i) for i in range(len(Q)-30)],.13,'carved_ochre',3)
    leaf(g,(33.52,0,8.25),(.02,0,-1),(1,0,0),.95,.46,.5,GO); rosette(g,(33.66,0,8.28),(1,0,.1),.17,'cherub_white')
    # royal arms 1801-1816 on a domed oval inside the garter
    C=V((33.44,0,9.62)); M=mat4(Matrix.Rotation(-.10,3,'Y'),C); hy,hz,dp=.60,.84,.30
    def D(a,b,o=0): r2=min(.999,a*a+b*b); x=dp*math.sqrt(1-.86*r2); n=V((1,a*dp*.86/(hy*math.sqrt(1-.86*r2)),b*dp*.86/(hz*math.sqrt(1-.86*r2)))).normalized(); return M@(V((x,a*hy,b*hz))+n*o),(M.to_3x3()@n)
    rad=[.001]+list(np.linspace(.08,.70,9))+[.715,.755,.77,.96,.975,1.0]; na=96
    def col(r,a):
        if .755<r<.97: return 'shield_blue'
        if r>.70: return GO
        s,c=math.sin(a),math.cos(a); return 'shield_red' if s*c<0 else GO if s>0 else 'shield_blue'
    lift=lambda r:.035 if .71<r<.76 or r>.965 else 0
    for i in range(len(rad)-1):
        for j in range(na):
            a0,a1=2*math.pi*j/na,2*math.pi*(j+1)/na; q=[(rad[i],a0),(rad[i+1],a0),(rad[i+1],a1),(rad[i],a1)]; g.add([D(r*math.sin(a),r*math.cos(a),lift(r))[0] for r,a in q],[(0,1,2,3)],col((rad[i]+rad[i+1])/2,(a0+a1)/2))
    rim=[D(math.sin(a),math.cos(a))[0] for a in np.linspace(0,2*math.pi,97)]; bk=[p-M.to_3x3()@V((.22,0,0)) for p in rim]; g.grid([[tuple(a),tuple(b)] for a,b in zip(rim,bk)],GO); twist(g,[D(1.05*math.sin(a),1.05*math.cos(a))[0]-M.to_3x3()@V((.02,0,0)) for a in np.linspace(0,2*math.pi,97)],[D(.99*math.sin(a),.99*math.cos(a))[1] for a in np.linspace(0,2*math.pi,97)],.062,GO)
    LP,LH=lion(),lion('horse')
    def beast(vf,a,b,s,mat,rot=0.,flip=1,o=.004): P,n=D(a,b,o); F=fr(P,n,M.to_3x3()@V((0,0,1)),s)@Matrix.Rotation(rot,4,'X'); g.add([F@V((max(p[0],-.02)*.8,p[1]*flip,p[2])) for p in vf[0]],vf[1],mat)
    for a,b0,w in((-.30,.52,.27),(-.34,.33,.31),(-.36,.15,.30)): beast(LP,a,b0,w,GO)
    for a,b0,w in((.36,-.17,.30),(.34,-.35,.30),(.28,-.53,.25)): beast(LP,a,b0,w,GO)
    beast(LP,.38,.36,.35,'shield_red',1.05);
    h=[D(-.42+.0*i,-.18-.035*i,.03)[0] for i in range(10)]; g.tube(h,.018,GO,8); g.tube(cspline([D(-.42,-.18,.03)[0],D(-.33,-.14,.03)[0],D(-.24,-.21,.03)[0],D(-.17,-.17,.03)[0],D(-.20,-.36,.03)[0],D(-.42,-.50,.03)[0]],6),.02,GO,8)
    for i in range(6): g.tube([D(-.40+.034*i,-.17-.012*i,.02)[0],D(-.40+.034*i,-.48+.028*i,.02)[0]],.005,'cherub_white',5)
    # Hanover in pretence, with the electoral bonnet
    sh=[(-.20,.20),(.20,.20),(.20,-.02),(.13,-.15),(0,-.24),(-.13,-.15),(-.20,-.02)]
    for o,sc,mt in((.045,1.14,GO),(.062,1.,None)):
        cc=D(0,-.02,o)[0]; pts=[D(a*sc,b*sc-.02,o)[0] for a,b in sh]
        for i in range(7): a,b=sh[i],sh[(i+1)%7]; m_=((a[0]+b[0])/2,(a[1]+b[1])/2); g.add([cc,pts[i],pts[(i+1)%7]],[(0,1,2)],mt or ('shield_red' if m_[1]<-.05 else 'shield_red' if m_[0]<0 else GO))
        g.grid([[tuple(p),tuple(p-M.to_3x3()@V((.06,0,0)))] for p in pts+pts[:1]],mt or GO)
    beast(LH,0,-.14,.15,'cherub_white',o=.062); beast(LP,-.10,.11,.12,GO,o=.062); beast(LP,-.10,.02,.12,GO,o=.062); beast(LP,.10,.06,.15,'shield_blue',1.05,o=.062)
    P,n=D(0,.25,.04); g.ball(P,(.03,.085,.05),'shield_red',14,8); g.tube([P+M.to_3x3()@V((.015,y,-.035)) for y in(-.09,0,.09)],.018,'cherub_white',8); g.ball(P+V((0,0,.055)),.016,GO,8,6)
    # garter motto
    ph=np.linspace(-2.62,2.62,400); rm=.865; pp=[D(rm*math.sin(a),rm*math.cos(a),.006)[0] for a in ph]; L=[0]; [L.append(L[-1]+(b-a).length) for a,b in zip(pp[:-1],pp[1:])]
    def place(s): a=float(np.interp(s,L,ph)); P,n=D(rm*math.sin(a),rm*math.cos(a),.006); r=D(rm*math.sin(a+.02),rm*math.cos(a+.02),.006)[0]-P; r=(r-n*r.dot(n)).normalized(); return P,r,n.cross(r),n
    letters(g,'HONI·SOIT·QUI·MAL·Y·PENSE',.135,place,L[-1],GO)
    P,n=D(0,-.90,.03); g.lathe([(.05,0),(.09,0),(.09,.03),(.05,.03)],GO,fr(P,(0,1,0),n)@Matrix.Identity(4),14)
    # scrolled cartouche head + crown
    for s in(1,-1): Q=[M@V((.30+.0*i,s*b,.80+a)) for i,(a,b) in enumerate(volute((.05,.30),.12,-1.57,1.3,1))]; sweep(g,Q,[M.to_3x3()@V((1,0,0))]*len(Q),[.075-.03*i/len(Q) for i in range(len(Q))],.10,GO)
    g.tube([M@V((.22,y,.88)) for y in np.linspace(-.30,.30,9)],[.10,.105,.095,.105,.095,.105,.095,.105,.10],GO,16)
    K=mat4(Matrix.Rotation(-.10,3,'Y'),M@V((.0,0,.98)),1.); g.lathe([(.36,-.02),(.40,0),(.40,.05),(.37,.07),(.37,.15),(.40,.17),(.40,.21),(.36,.23)],GO,K,36); g.lathe([(.33,.2),(.37,.34),(.33,.50),(.18,.60),(0,.61)],'shield_red',K,30)
    for i in range(30): a=2*math.pi*i/30; g.ball(K@V((.405*math.cos(a),.405*math.sin(a),.025)),.032,'cherub_white',8,6)
    for i in range(8):
        a=2*math.pi*i/8; X=K.to_3x3()@V((math.cos(a),math.sin(a),0)); P=K@V((.41*math.cos(a),.41*math.sin(a),.30)); T=K.to_3x3()@V((-math.sin(a),math.cos(a),0)); U=K.to_3x3()@V((0,0,1)); g.ball(K@V((.39*math.cos(a+.39),.39*math.sin(a+.39),.11)),.032,'shield_blue' if i%2 else 'shield_red',8,6)
        if i%2: leaf(g,P-U*.08,U,X,.24,.12,.5,GO,2.5); [leaf(g,P-U*.05,U*.7+T*s,X,.15,.08,.5,GO,1.5) for s in(1,-1)]
        else: [g.ball(P+d*.055,(.03,.05,.05),GO,8,6) for d in(T,-T,U,-U)]; g.ball(P,.035,GO,8,6)
    for a in(0,math.pi/2):
        A=[K@V((.39*math.cos(t)*math.cos(a+math.pi/4)*(1+.12*math.sin(2*t)**2),.39*math.cos(t)*math.sin(a+math.pi/4)*(1+.12*math.sin(2*t)**2),.22+.46*math.sin(t)-.07*math.exp(-((t-math.pi/2)/.25)**2))) for t in np.linspace(0,math.pi,41)]; ct=K@V((0,0,.2)); N=[(p-ct).normalized() for p in A]; sweep(g,A,N,.095,.04,GO); [g.ball(p+n*.035,.026,'cherub_white',8,6) for p,n in list(zip(A,N))[4:-3:3]]
    g.ball(K@V((0,0,.70)),.085,GO,16,10); g.tube([K@V((0,0,.76)),K@V((0,0,.94))],.02,GO,8); [g.ball(K@V((0,y,z)),(.02,.035,.035),GO,8,6) for y,z in((.05,.87),(-.05,.87),(0,.92),(0,.82))]
    # motto ribbon right round the front
    H=[V(p) for p in((33.93,0,8.56),(33.84,.28,8.50),(33.52,.52,8.36),(33.0,.66,8.12),(32.35,.78,7.80),(31.8,.90,7.48))]; pts=cspline([V((p.x,-p.y,p.z)) for p in H[:0:-1]]+H,9); up=V((0,0,1)); N=[]
    for i in range(len(pts)): T=(pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)]).normalized(); N.append(T.cross(up).normalized())
    G=[]
    for i,(p,n) in enumerate(zip(pts,N)): T=(pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)]).normalized(); U=n.cross(T).normalized(); U=U if U.z>0 else -U; o=n*(.02*math.sin(i*.55)); G.append([tuple(p+U*(q*.135)+n*e+o) for q,e in((-1,-.03),(-1,.01),(-.8,.02),(.8,.02),(1,.01),(1,-.03),(-1,-.03))])
    g.grid(G,'shield_blue'); L=[0]; [L.append(L[-1]+(b-a).length) for a,b in zip(pts[:-1],pts[1:])]; m=.45
    def place(s):
        x=s+m; j=min(len(L)-2,max(0,int(np.searchsorted(L,x))-1)); p=pts[j].lerp(pts[j+1],(x-L[j])/(L[j+1]-L[j])); r=(pts[j+1]-pts[j]).normalized(); n=N[j]; u=n.cross(r); return p+n*(.025+.02*math.sin(j*.55)),r,u if u.z>0 else -u,n
    letters(g,'DIEU ET MON DROIT',.21,place,L[-1]-2*m,GO)
    g.obj('Hull',40); f.obj('Hull',180)
# ------------------------------------------------------------------ stern
_AD=None
def stern_side(g,fg,f,sd):
    """carved side piece: volute, standing figure, S-scroll and acanthus. f(zz,t): t 0 outboard edge, 1 inboard"""
    global _AD; O='carved_ochre'
    def at(U,Z):
        z=5.52+Z; t=.5-U; P=f(z,t); a=(f(z,min(1,t+.05))-f(z,max(0,t-.05))); b=f(z+.04,t)-f(z-.04,t); n=a.cross(b).normalized(); return P,(n if n.x<0 else -n),b.normalized()
    def path(q): R=[at(*p) for p in q]; return [r[0] for r in R],[r[1] for r in R]
    W=(f(6.5,0)-f(6.5,1)).length; k=1/W
    for zz0,zz1 in((5.45,10.25),): P,N=path([(.47,z) for z in np.linspace(zz0-5.52,zz1-5.52,60)]); twist(g,P,N,.075,O); P,N=path([(-.47,z) for z in np.linspace(zz0-5.52,3.75,60)]); sweep(g,P,N,.07,.05,O,1)
    V2=lambda c,R,a,t,d:[((x-c[0])*k+c[0],y) for x,y in volute(c,R,a,t,d)]
    def scr(stem,vol,w0,w1,hh=.12): q=[(p.x,p.y) for p in cspline([V((*p,0)) for p in stem+vol[:1]],8)][:-1]+vol; P,N=path(q); n=len(q); sweep(g,P,N,[w0+(w1-w0)*(i/n)**1.4+.05*math.sin(math.pi*i/n) for i in range(n)],hh,O)
    scr([(-.22,1.16),(.10,1.12),(.36,.95)],V2((.03,.50),.34,.35,1.55,-1),.10,.09)
    P,n,u=at(.18,1.0); leaf(g,P+n*.05,-u,n,.62,.30,.5,O); P,n,u=at(-.16,.72); leaf(g,P+n*.03,u,n,.42,.24,.4,O)
    if _AD is None: _AD=body(AD,.0068)
    P,n,u=at(-.02,1.20); F=fr(P+n*.17,n+V((0,sd*.35,0)),u,1.62); mir=sd>0; put(fg,_AD,F,O,mir); girdle(fg,(0,0,0),.078,.092,.47,.565,F,O,mir); my=-1 if mir else 1
    T=lambda x,y,z:F@V((x,y*my,z)); Q=cspline([T(.05,-.06,.52),T(.045,-.09,.42),T(.02,-.13,.30)],8); sheet(fg,Q,[F.to_3x3()@V((.2,my,0))]*len(Q),lambda l:.20+.10*l,2.2,.016,O)
    P,N=path([(x,1.17) for x in np.linspace(-.36,.36,9)]); sweep(g,P,N,.09,.26,O,1)
    scr([(-.05,3.92),(.33,3.70),(.38,3.42)],V2((.02,3.30),.30,.15,1.55,-1),.09,.08); scr([(-.02,3.80),(-.30,3.92),(-.34,4.05)],V2((-.04,4.14),.23,3.35,1.4,-1),.08,.07)
    for U,Z,a,b,L_ in((.10,3.84,.5,.75,.42),(-.05,3.76,-.8,.25,.36),(.16,3.70,.7,-.5,.30)): P,n,u=at(U,Z); s=n.cross(u); s=s if s.y*sd>0 else -s; leaf(g,P+n*.06,s*a+u*b,n,L_,.27,.6,O)
    for c in((.03,.50),(.02,3.30),(-.04,4.14)): P,n,u=at(*c); rosette(g,P+n*.05,n,.085,O,O)
    # close the corner between the taffrail board and the side piece
    a,b=taff()(sd*.999); g.grid([[tuple((b+V((0,0,-.5))).lerp(a,s).lerp(f(9.35+1.0*s,1.0),t)) for t in(0,.5,1)] for s in np.linspace(0,1,9)],'stern_paint')
    # console bracket beside the lowest windows
    def lo(U,z): t=.5-U; P=f(z,t); n=(f(z,min(1,t+.05))-f(z,max(0,t-.05))).cross(f(z+.04,t)-f(z-.04,t)).normalized(); return P,(n if n.x<0 else -n)
    for s in(-.30,.30): R=[lo(s,z) for z in np.linspace(5.12,3.92,16)]; sweep(g,[p for p,_ in R],[n for _,n in R],.11,[.10+.16*math.sin(math.pi*(i/15)**.7) for i in range(16)],O,1)
    P,n=lo(0,5.0); d=(lo(0,4.0)[0]-P).normalized(); leaf(g,P+n*.06,d,n,1.0,.44,.5,O); P,n=lo(0,4.72); rosette(g,P+n*.16,n,.16,O,O)
    for z,r in((5.1,.10),(3.9,.12)): a,na=lo(-.40,z); b,_=lo(.40,z); a=a+na*r*.6; b=b+na*r*.6; g.tube([a.lerp(b,i/12) for i in range(13)],[r*(1+.12*(i%2)) for i in range(13)],O,14)
def taff():
    xt=float(core_xa(10.3))-.42; zt=lambda t:13.05+1.25*(1-abs(t)**2.4)-.35*float(smooth(.75,1,abs(t)))
    return lambda t:(V((xt-.28-.3*(1-t*t),4.9*t,zt(t))),V((xt+.08-.1*(1-t*t),4.9*t,11.55)))
from core import _xa as core_xa
def taffrail(g,fg):
    """rope edge, ogee moulding with dentils, and Prince of Wales's feathers between trophies of colours"""
    O='carved_ochre'; B=taff()
    def at(y,z,o=0): a,b=B(max(-1,min(1,y/4.9))); t=(z-b.z)/(a.z-b.z); d=(a-b).normalized(); n=V((-d.z,0,d.x)); n=n if n.x<0 else -n; return b.lerp(a,t)+n*(.01+o),n,d
    P=[];N=[]
    for t in np.linspace(-.99,.99,150): a,b=B(t); p,n,_=at(4.9*t,a.z-.10,.05); P.append(p);N.append(n)
    twist(g,P,N,.07,O)
    hy=[0,.8,1.6,2.4,3.0,3.4,3.75,4.1,4.45,4.72,4.82]; hz=[12.72,12.69,12.60,12.44,12.26,12.12,12.28,12.42,12.30,11.95,11.55]; f=pchip(hy,hz); ys=np.linspace(-4.82,4.82,220); R=[at(y,float(f(abs(y)))) for y in ys]; sweep(g,[r[0] for r in R],[r[1] for r in R],.17,.11,O)
    for y in np.linspace(-4.6,4.6,92): p,n,_=at(y,float(f(abs(y)))-.14,.03); g.ball(p,.042,O,8,6)
    up=lambda y,z:at(y,z)
    # feathers
    for a,L in((-.62,.92),(.62,.92),(0,1.12)):
        p,n,d=at(.10*(a>0)-.10*(a<0),12.98,.07+.08*(a==0)); s=V((0,1,0)); dr=(d*math.cos(a)+s*math.sin(a)); G=[]; S=n.cross(dr)
        for i in range(91):
            l=i/90; th=max(0,l-.70)/.30*2.7; c=p+dr*(L*min(l,.70)+.13*math.sin(th))+n*(.03+.13*(1-math.cos(th))+.05*l); w=(.045+.135*min(1,l*2.2)**.8*(1-.55*max(0,l-.75)*4*.5))
            G.append([tuple(c+S*(q*w*(1+.10*math.cos(38*l+3*abs(q))))+n*(.06*(1-q*q)+.03*math.exp(-(q/.09)**2)+.010*math.sin(46*l-7*abs(q)))-dr*(abs(q)*.13)) for q in np.linspace(-1,1,25)])
        g.grid(G,'cherub_white')
    p,n,d=at(0,12.98,.12); K=fr(p,n,d); K=K@Matrix.Scale(.55,4,V((1,0,0))); g.lathe([(.26,-.10),(.29,-.08),(.29,.0),(.26,.03)],'gold_leaf',K,24)
    for i in range(9): a=math.pi*(i/8-.5); g.ball(K@V((.30*math.cos(a),.30*math.sin(a),.10)),.05,'gold_leaf',8,6)
    # colours and trophies
    for s in(-1,1):
        for j,(ang,L,c1,c2) in enumerate(((1.30,2.15,'shield_blue','cherub_white'),(1.10,1.85,'shield_red','cherub_white'),(.86,1.45,'cherub_white','shield_red'))):
            p,n,d=at(s*.30,12.98,.05+.05*j); dr=(d*math.cos(ang)+V((0,s,0))*math.sin(ang)).normalized(); e=p+dr*L; g.tube([p,e],.028,'mahogany',8); leaf(g,e-dr*.03,dr,n,.20,.10,.1,'gold_leaf',1.)
            dn=n.cross(dr); dn=dn if dn.z<0 else -dn; F_=lambda u,v:p+dr*(L*(.30+.64*u)-.10*v*L*.4)+dn*(v*.46*(1-.12*u))+n*(.05+.045*math.sin(9*u+5*v+j)+.02*math.sin(17*u));
            pat=lambda u0,u1,v0,v1,mt,o: g.grid([[tuple(F_(u,v)+n*o) for v in np.linspace(v0,v1,max(3,int((v1-v0)*16)))] for u in np.linspace(u0,u1,max(4,int((u1-u0)*44)))],mt)
            R_,W_,B_='shield_red','cherub_white','shield_blue'
            if j==0:                                        # union
                pat(0,1,0,1,B_,0); pat(0,1,.33,.67,W_,.006); pat(.36,.64,0,1,W_,.006); pat(0,1,.41,.59,R_,.012); pat(.42,.58,0,1,R_,.012)
            elif j==1: pat(0,1,0,1,R_,0); pat(0,.42,0,.46,B_,.006); pat(0,.42,.18,.28,W_,.012); pat(.17,.25,0,.46,W_,.012)      # red ensign
            else: pat(0,1,0,1,W_,0); pat(0,1,.40,.60,R_,.006); pat(.42,.58,0,1,R_,.006)                                       # St George
        p,n,d=at(s*1.05,12.86,.12); g.lathe([(.0,-.10),(.17,-.10),(.18,-.08),(.17,.08),(.18,.10),(0,.10)],'drape_red',mat4(zframe(n),p),20)
        for q in range(3): p,n,d=at(s*(1.45+.22*q),12.80-.05*q,.10); g.ball(p,.085,'iron_gun',10,8)
