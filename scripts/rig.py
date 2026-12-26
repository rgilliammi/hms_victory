from core import *
import hull, cloth, carve
from hull import ROPES as RP, DE_LOW, cspline, _plate, dz, QD, POOP
rng=random.Random(1765)
DEV={}
def yv(m,k):
    """yard direction and leeward normal: upper yards fanned in a little, none exactly square to its lifts"""
    if (m.name,k) not in DEV: r=random.Random(m.name+k); DEV[(m.name,k)]=(math.radians({'c':0,'t':2.2,'g':4.6,'r':6.5}[k]+r.uniform(-1.1,1.1)),math.radians(r.uniform(-.7,.7)))
    d,t=DEV[(m.name,k)]; a=BR-d; return V((math.sin(a)*math.cos(t),math.cos(a)*math.cos(t),math.sin(t))),V((math.cos(a),-math.sin(a),0))
BR=math.radians(20)                               # yards braced for wind on the port quarter
YD=V((math.sin(BR),math.cos(BR),0)); YN=V((math.cos(BR),-math.sin(BR),0))   # toward port arm ; to leeward
LEE=V((.45,-.89,0))
class Mast: pass
def mk(name,x,zd,rake,lm,top,tm,ct,tg,hd,d,tw,yards):
    m=Mast(); m.name=name; m.x=x; m.zd=zd; m.k=math.tan(math.radians(rake)); m.lm,m.top,m.tm,m.ct,m.tg,m.hd=lm,top,tm,ct,tg,hd; m.d=d; m.tw=tw; m.yards=yards; m.o1=d[0]*.5+d[1]*.5+.22; m.o2=m.o1+d[1]*.4+d[2]*.5+.14
    m.p=lambda z,o=0:V((x-m.k*(z-zd)+o,0,z)); return m
#  yards: name -> (length, dia, z)
FORE=mk('fore',21.3,7.8,0.0,28.6,23.8,42.4,39.7,57.0,50.6,(.92,.5,.29),(6.4,4.6),{'c':(27.12,.56,22.0),'t':(19.66,.38,37.9),'g':(13.1,.23,49.3),'r':(9.3,.15,55.3)})
MAIN=mk('main',-3.1,7.3,1.2,31.0,25.9,46.9,43.9,61.6,54.9,(.99,.54,.32),(7.16,5.0),{'c':(31.19,.61,24.1),'t':(22.25,.42,41.9),'g':(14.78,.25,53.5),'r':(10.5,.16,59.9)})
MIZ=mk('mizzen',-19.6,10.2,2.4,27.2,24.3,39.7,37.6,49.3,45.8,(.68,.36,.22),(5.0,3.6),{'c':(20.1,.36,22.4),'t':(14.02,.26,36.0),'g':(9.98,.16,44.9)})
MASTS=(FORE,MAIN,MIZ)
BA=math.radians(30); BDIR=V((math.cos(BA),0,math.sin(BA))); BUP=V((-math.sin(BA),0,math.cos(BA))); B0=V((27.5,0,8.9))
bs=lambda s,o=0:B0+BDIR*s+BUP*o
BLK=[]
def block(p,s=.16,d=(0,0,1)): BLK.append((V(p),s,V(d)))
def build_masts(g):
    for m in MASTS:
        d0,d1,d2=m.d; T='mast_ochre'
        zs=np.linspace(m.zd-3,m.top,20); g.tube([m.p(z) for z in zs],[d0/2*(1-.16*((z-m.zd)/(m.top-m.zd))**2 if z>m.zd else 1) for z in zs],T,28)
        for z in np.arange(m.zd+1.2,m.top-1.2,1.25): r=d0/2*(1-.16*((z-m.zd)/(m.top-m.zd))**2); g.tube([m.p(z-.055),m.p(z+.055)],r+.022,T,28)
        g.lathe([(d0*.5,0),(d0*.78,.02),(d0*.74,.2),(d0*.52,.34)],'canvas_coat',mat4(Matrix.Identity(3),m.p(m.zd)+V((0,0,.1))),24)
        g.beam(m.p(m.top-.2),m.p(m.lm),d0*.78,d0*.78,'yard_black',up=(1,0,0))
        for z in np.linspace(m.top+1,m.lm-.8,4): g.beam(m.p(z),m.p(z+.12),d0*.84,d0*.84,'iron',up=(1,0,0))
        # top mast (heel ahead of lower mast), topgallant + royal pole
        o1,o2=m.o1,m.o2; g.beam(m.p(m.top-.5,o1),m.p(m.top+1.4,o1),d1,d1,'spar_wood',up=(1,0,0))
        g.tube([m.p(z,o1) for z in np.linspace(m.top+1.3,m.ct,12)],[d1/2*(1-.2*t*t) for t in np.linspace(0,1,12)],'spar_wood',22)
        g.beam(m.p(m.ct-.1,o1),m.p(m.tm,o1),d1*.68,d1*.68,'yard_black',up=(1,0,0))
        g.tube([m.p(z,o2) for z in np.linspace(m.ct-.45,m.hd,10)],[d2/2*(1-.25*t) for t in np.linspace(0,1,10)],'spar_wood',16)
        g.tube([m.p(z,o2) for z in(m.hd,m.hd+.15,m.hd+.3,m.tg-.1)],[d2*.42,d2*.42,d2*.3,d2*.2],'spar_wood',14); g.ball(m.p(m.tg,o2),(.17,.17,.06),'gold_leaf',16,8)
        # caps
        g.box(m.p(m.lm-.05,o1*.5),(o1+d0*1.05+.1,d0*1.25,.42),'yard_black'); g.box(m.p(m.tm-.03,(o1+o2)/2),(o2-o1+d1*1.4,d1*1.25,.24),'yard_black')
        # trestle + cross trees, top platform
        L,Wd=m.tw[1],m.tw[0]; cz=m.top; c=m.p(cz,o1*.45)
        for s in(-1,1): g.box(c+V((0,s*(d0*.5+.12),-.22)),(L*.9,.2,.36),'yard_black'); g.add(*_shift(_plate([(-.9,0),(.35,0),(.3,-.7),(.1,-1.7),(-.25,-2.3),(-.55,-2.2)],.2,s*(d0*.5+.05)),m.p(cz-.35)),'mast_ochre')
        for dx in(-L*.3,L*.02+.62,L*.33): g.box(c+V((dx,0,-.02)),(.2,Wd*.92,.18),'yard_black')
        N=26; rim=[]
        for i in range(N+1):
            a=math.pi*i/N; rim.append((L*.5*(.55+.45*math.sin(a)**.7) if 0<i<N else L*.12,Wd/2*(1 if math.cos(a)>0 else -1)*abs(math.cos(a))**.62))
        rim=[(-L*.5,Wd/2)]+rim+[(-L*.5,-Wd/2)]; hx0,hx1,hy=-L*.2,L*.26,d0*.5+.38
        # platform as ring around the lubber's hole
        inner=[(max(hx0,min(hx1,x*.45)),max(-hy,min(hy,y*.45))) for x,y in rim]; k=len(rim)
        vs=[c+V((x,y,z)) for z in(.1,.17) for r in(rim,inner) for x,y in r]; fs=[]
        for i in range(k):
            j=(i+1)%k; fs+=[(i,j,k+j,k+i),(2*k+i,3*k+i,3*k+j,2*k+j),(i,2*k+i,2*k+j,j),(k+i,k+j,3*k+j,3*k+i)]
        g.add(vs,fs,'deck_plank'); g.rail([c+V((x,y,.2)) for x,y in rim+rim[:1]],.13,.12,'yard_black')
        for i in range(2,k-2,2): x,y=rim[i]; g.beam(c+V((x*.99,y*.99,.19)),c+V((x*.5,y*.5,.19)),.07,.05,'yard_black')
        for y in np.linspace(-Wd/2+.06,Wd/2-.06,7): g.tube([c+V((-L*.48,y,.15)),c+V((-L*.48,y,1.15))],.035,'yard_black',6)
        g.rail([c+V((-L*.48,y,1.17)) for y in(-Wd/2,0,Wd/2)],.1,.08,'yard_black')
        for z in(.4,.65,.9): RP.line(c+V((-L*.48,-Wd/2,z)),c+V((-L*.48,Wd/2,z)),.012,'rope_stand')
        # topmast cross trees
        c2=m.p(m.ct,o1*.5+o2*.5); w2=Wd*.5
        for s in(-1,1): g.box(c2+V((0,s*(d1*.45+.05),-.08)),(1.9*Wd/7,.1,.18),'yard_black')
        for dx in(-.75,.1,.8): g.rail([c2+V((dx*Wd/7-.18*abs(t)**2,t*w2/2,.05)) for t in np.linspace(-1,1,9)],.11,.1,'yard_black')
        m.rim=c; m.c2=c2; m.w2=w2
def _shift(vf,p): return [(x+p.x,y+p.y,z+p.z) for x,y,z in vf[0]],vf[1]
def yard_centre(m,k):
    L,d,z=m.yards[k]; YN=yv(m,k)[1]
    if k=='c': return m.p(z)+YN*(m.d[0]*.5+d*.5+.12)
    if k=='t': return m.p(z,m.o1)+YN*(m.d[1]*.5+d*.5+.06)
    return m.p(z,m.o2)+YN*(m.d[2]*.5+d*.5+.05)
def yard(g,m,k):
    YD,YN=yv(m,k); L,d,z=m.yards[k]; c=yard_centre(m,k); fr=[-1,-.94,-.75,-.5,-.25,0,.25,.5,.75,.94,1]; rr=[.42,.46,.7,.875,.97,1,.97,.875,.7,.46,.42]
    # slight upward cock-billed flex
    pt=lambda t,o=(0,0,0):c+YD*(t*L/2)+V(o)
    g.tube([pt(t) for t in fr],[d/2*r for r in rr],'yard_black',18)
    if k in'ct':
        for t in(-.42,-.2,.2,.42): g.tube([pt(t-.004),pt(t+.004)],d/2+.012,'iron',18)
        bl=L*.27; bd=d*.27       # studding sail booms in their irons
        if not(m is MIZ and k=='c'):
            for s in(-1,1):
                off=YN*(d*.62)+V((0,0,d*.34)); a=c+YD*(s*L*.23)+off; b=c+YD*(s*(L*.5+.35))+off; g.tube([a,a.lerp(b,.5),b],[bd/2,bd/2,bd*.36],'spar_wood',10)
                for t in(.66,.985): q=pt(s*t)+off*.9; R=frame(YD); g.tube([q+R@V((0,bd*.75*math.cos(x),bd*.75*math.sin(x))) for x in np.linspace(0,2*math.pi,13)],.025,'iron',6,False)
    # foot ropes
    n=5 if L>18 else 3; dr=.85 if L>12 else .55
    for s in(-1,1):
        a=pt(s*.95); e=pt(-s*.03); q=[]
        for i in range(n*6+1):
            t=i/(n*6); hang=dr*min(1,6*t,6*(1-t))+.07*math.sin(math.pi*((t*n)%1)); q.append(a.lerp(e,t)-YN*(d*.35)-V((0,0,hang)))
        RP.add(q,.02,'rope_stand')
        for i in range(1,n): t=i/n; b=a.lerp(e,t); RP.line(b-YN*(d*.4),b-YN*(d*.35)-V((0,0,dr)),.014,'rope_stand')
    # jackstay-like robands along head handled by sail; centre gear
    if k=='c':
        hb=m.p(m.top-.5)+YN*(m.d[0]*.5+.15)
        for s in(-1,1):
            for q in(-.05,.05): RP.line(c+YD*(s*.75+q)+V((0,0,d*.5)),hb+YD*(s*.45+q),.03,'rope_run')
            block(c+YD*(s*.75)+V((0,0,d*.5+.28)),.3); block(hb+YD*s*.45-V((0,0,.3)),.32)
        RP.add([c+YD*.2+YN*d*.5,c+V((0,0,.5)),m.p(m.top+.6)+YN*.6],.06,'rope_stand'); RP.add([c-YD*.2+YN*d*.5,c+V((0,0,.5)),m.p(m.top+.6)+YN*.6],.06,'rope_stand')
    else:
        base=m.p(z,m.o1 if k=='t' else m.o2); up=m.p(m.ct-.3,m.o1) if k=='t' else m.p(m.hd+.1 if k=='g' else m.tg-.3,m.o2)
        RP.line(c+V((0,0,d*.5)),up+YN*.2,.035 if k=='t' else .018,'rope_stand'); block(c+V((0,0,d*.6+.12)),.26 if k=='t' else .14)
        for z2 in(-.12,0,.12): RP.add([c+YD*(d*.9*math.cos(a))+V((-1,0,0))*((m.d[1 if k=='t' else 2]+d*1.2)*max(0,math.sin(a)))+V((0,0,z2)) for a in np.linspace(0,math.pi,11)],.028 if k=='t' else .015,'rope_stand')
    return c,pt
# ------------------------------------------------------------------ sails
SAILS=[]
def sail_obj(name,P,UV,mat='canvas'):
    g=Geo('Sail_'+name); g.grid(P,mat,uv=UV); o=g.obj('Sails',0); o.data.shade_smooth(); return o
def lining(name,F,UVF,A,B,off=.022,faces=(-1,1),mat='canvas_band'):
    """doubled cloth (reef bands, leech linings, patches): strip between param lines A,B, both faces"""
    g=Geo('Lining_'+name)
    for k in faces:
        P=[];U=[]
        for a,b in zip(A,B):
            r=[(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t) for t in(0,.5,1)]; P.append([tuple(F(*q)+F.nrm(*q)*(k*off)) for q in r]); U.append([UVF(*q) for q in r])
        g.grid(P,mat,uv=U)
    o=g.obj('Sails',0); o.data.shade_smooth(); return o
class Fn:
    def __init__(s,sf): s.sf=sf
    def __call__(s,u,v): return V(s.sf.at(s.sf.p,u,v))
    def nrm(s,u,v): return V(s.sf.at(s.sf.n,u,v)).normalized()
def up4(n): return max(8,int(round(n/4)))*4
SEED=[40]
def settle(P,R,pin,full,lee,u0=-1.,**k):
    SEED[0]+=1; p=cloth.relax(np.array(P),np.array(R),pin,full,tuple(lee),seed=SEED[0],**k); return Fn(cloth.Surf(p,u0,tuple(lee))),p
def patches(name,F,UVF,W,H,n,u0=-1.):
    for i in range(n):
        u=rng.uniform(u0*.8+.1,.75); v=rng.uniform(.12,.85); a=.61*rng.choice((1,1,2))/W*(1-u0); b=rng.uniform(.6,1.7)/H
        us=np.linspace(u,u+a,5); lining(f'{name}_p{i}',F,UVF,[(q,v) for q in us],[(q,min(.98,v+b)) for q in us],.016,(-1,),'canvas_patch')
def square_sail(name,head_c,hw,foot_p,foot_s,depth_belly,roach,bands,bunts=4,ds=.205,press=1.,full=(1.05,1.05),flutter=.5,yd=None,gust=.5):
    """head_c centre of head line under yard; foot_p/foot_s = port/starboard clew. Shape comes from the cloth solver."""
    YD,YN=yd; hp_,hs_=head_c+YD*hw,head_c-YD*hw; H=(head_c-(foot_p+foot_s)/2).length; W=(foot_p-foot_s).length
    def S0(u,v):
        a=(u+1)/2; h=hs_.lerp(hp_,a); f=foot_s.lerp(foot_p,a); vv=v*(1-roach/H*(1-u*u)); bul=(1-abs(u)**2.4)**.8*math.sin(math.pi*min(1,.62*v**.75))
        return h.lerp(f,vv)+(YN*.97+V((0,0,.18*(v-.35))))*(depth_belly*bul)
    nu=up4(2*max(hw,W/2)/ds); nv=up4(H/ds); us=np.linspace(-1,1,nu+1); vs=np.linspace(0,1,nv+1)
    P=[[tuple(S0(u,v)) for v in vs] for u in us]
    R=[[(u*(hw+(W/2-hw)*v)*full[0],v*(1-roach/H*(1-u*u))*H*full[1]) for v in vs] for u in us]
    fl=np.zeros((nu+1,nv+1),bool); fl[:,0]=True; fl[0,-1]=fl[-1,-1]=True; pin=fl.copy(); pin[:,0]=False; pin[::3,0]=True; pin[-1,0]=True
    bu=np.linspace(-.55,.55,bunts); tight=[((u+1)/2*nu,rng.uniform(.962,.985)) for u in bu]
    S,p=settle(P,R,pin,fl,YN,press=press,flutter=flutter,seam=3,tight=tight,gust=gust)
    UVF=lambda u,v:(u*(hw+(W/2-hw)*v),-v*H)
    sail_obj(name,p,[[UVF(u,v) for v in vs] for u in us])
    e=[S(-1,v) for v in vs]+[S(u,1) for u in us]+[S(1,v) for v in vs[::-1]]+[S(u,0) for u in us[::-1]]; RP.add(e+e[:1],.045 if W>15 else .03,'boltrope')
    # robands sit on the pinned head points
    for u in us[::3]: q=S(u,0); j=rng.uniform(-.03,.03); RP.add([q-YN*.02-V((0,0,.05)),q+YD*j+V((0,0,.18)),q-YN*.05+YD*j+V((0,0,.26))],.015,'rope_run')
    # doubled cloth: head tabling, leech linings, foot band, reef bands, clew patches
    w=.42/W*2; k=max(.02,.3/H); ln=lambda n,A,B:lining(name+'_'+n,S,UVF,A,B)
    ln('head',[(u,0) for u in us],[(u,k) for u in us]); ln('foot',[(u,1-k*.7) for u in us],[(u,1) for u in us])
    for s in(-1,1):
        ln('leech%d'%s,[(s,v) for v in vs],[(s*(1-w*(1+1.6*v**6)),v) for v in vs])
        c=np.linspace(0,1,9); ln('clew%d'%s,[(s*(1-t*2.6*w*1.6),1) for t in c],[(s,1-(1-t)*2.2/H) for t in c])
    for v in bands:
        ln('reef%.2f'%v,[(u,v-.17/H) for u in us],[(u,v+.17/H) for u in us])
        for u in np.linspace(-.96,.96,int(W*.96/.62)):
            q=S(u,v); n=S.nrm(u,v); L=.72+rng.uniform(-.14,.14); sw=YD*rng.gauss(0,.13); sw2=YD*rng.gauss(0,.16)
            a=S(u,min(1,v+L*.5/H))+n*(.06+rng.uniform(0,.05))+sw*.6; b=S(u,min(1,v+L/H))+n*(.05+rng.uniform(0,.1))+sw; RP.add([q+n*.03,q+n*.09-V((0,0,.1)),a,b],.014,'rope_run')
            RP.add([q-n*.03,q-n*.07-V((0,0,.25))+sw2*.4,q-n*(.09+rng.uniform(0,.12))-V((0,0,L*.95))+sw2],.014,'rope_run')
        for s in(-1,1): q=S(s,v); RP.add([q+YD*(s*.12*math.sin(a))+V((0,0,.12*math.cos(a))) for a in np.linspace(0,2*math.pi,10)],.018,'boltrope')
    patches(name,S,UVF,W,H,rng.choice((1,1,2,3)) if W>12 else rng.choice((0,0,1)))
    for u in bu: RP.add([S(u,1)+S.nrm(u,1)*.05]+[S(u,v)+S.nrm(u,v)*(.055+.03*math.sin(9*v+u*7)) for v in np.linspace(.97,.0,30)]+[S(u,0)+YN*.12+V((0,0,.35))],.016,'rope_run')
    return S,H
def tri_sail(name,tack,head,clew,belly,luff_rope=True,press=1.):
    tack,head,clew=V(tack),V(head),V(clew); n=(head-tack).cross(clew-tack).normalized(); n=n if n.dot(LEE)>0 else -n
    X=(clew-tack).normalized(); Z=n.cross(X); Z=Z if Z.dot(head-tack)>0 else -Z
    def F0(s,t):
        l=tack.lerp(head,s); e=clew.lerp(head,s); lee=.035*(head-clew).length*4*s*(1-s)*t; return l.lerp(e,t)-Z*(.05*(clew-tack).length*4*t*(1-t)*(1-s))-X*lee
    S0=lambda s,t:F0(s,t)+n*(belly*math.sin(math.pi*t**.8)*(1-s)**.8*(.35+.65*min(1,3*s+.35)))
    L=(head-tack).length; W=(clew-tack).length; ns=up4(L/.2); nt=up4(W/.24); ss=np.linspace(0,.985,ns+1); ts=np.linspace(0,1,nt+1)
    P=[[tuple(S0(s,t)) for t in ts] for s in ss]; R=[[((F0(s,t)-tack).dot(X)*1.04,(F0(s,t)-tack).dot(Z)*1.006) for t in ts] for s in ss]
    fl=np.zeros((ns+1,nt+1),bool); fl[:,0]=True; fl[0,-1]=True; fl[-1]=True; pin=fl.copy(); pin[:,0]=False; pin[::3,0]=True
    G,p=settle(P,R,pin,fl,n,0.,press=.7,flutter=.9,seam=None,edge=.982,gust=1.,corner=.05)
    UVF=lambda s,t:((F0(s*.985,t)-tack).dot(X),(F0(s*.985,t)-tack).dot(Z)); sail_obj(name,p,[[UVF(s,t) for t in ts] for s in np.linspace(0,1,ns+1)])
    S=lambda s,t:G(s/.985,t); g1=np.linspace(0,1,ns+1); g2=np.linspace(0,1,nt+1)
    RP.add([G(s,0) for s in g1]+[G(s,1) for s in g1[::-1]]+[G(0,t) for t in g2[::-1]],.034,'boltrope')
    lining(name+'_leech',G,UVF,[(s,1-min(.5,.35/(W*(1.02-s)))) for s in g1],[(s,1) for s in g1]); lining(name+'_luff',G,UVF,[(s,0) for s in g1],[(s,min(.5,.3/(W*(1.02-s)))) for s in g1]); lining(name+'_foot',G,UVF,[(0,t) for t in g2],[(.3/L,t) for t in g2])
    patches(name,G,UVF,W,L,rng.choice((0,1,2)),0.)
    d=(head-tack).normalized(); a=d.cross(n).normalized()
    for s in g1[::3]: q=G(s,0); RP.add([q+(a*math.cos(x)+n*math.sin(x))*.085 for x in np.linspace(0,2*math.pi,9)],.016,'rope_stand')
    return S
def gaff_sail(name,tack,throat,peak,clew,belly):
    n=(peak-tack).cross(clew-tack).normalized(); n=n if n.dot(LEE)>0 else -n
    F0=lambda s,t:tack.lerp(throat,s).lerp(clew.lerp(peak,s),t)+V((0,0,.9*4*t*(1-t)*(1-s)**3))
    S0=lambda s,t:F0(s,t)+n*(belly*math.sin(math.pi*t**.75)*math.sin(math.pi*(.12+.80*s)))
    X=(clew-tack).normalized(); Z=n.cross(X); Z=Z if Z.z>0 else -Z; W=(clew-tack).length; Hh=(peak-clew).length; ns,nt=up4(Hh/.2),up4(W/.2); ss=np.linspace(0,1,ns+1); ts=np.linspace(0,1,nt+1)
    P=[[tuple(S0(s,t)) for t in ts] for s in ss]; UVF=lambda s,t:((F0(s,t)-tack).dot(X),(F0(s,t)-tack).dot(Z)); R=[[(UVF(s,t)[0]*1.035,UVF(s,t)[1]*1.03) for t in ts] for s in ss]
    fl=np.zeros((ns+1,nt+1),bool); fl[:,0]=True; fl[-1]=True; fl[0,-1]=True; pin=fl.copy(); pin[:,0]=False; pin[-1]=False; pin[::4,0]=True; pin[-1,::3]=True; pin[-1,-1]=True
    S,p=settle(P,R,pin,fl,n,0.,press=.7,flutter=.9,gust=1.,corner=.05); sail_obj(name,p,[[UVF(s,t) for t in ts] for s in ss])
    RP.add([S(s,0) for s in ss]+[S(1,t) for t in ts]+[S(s,1) for s in ss[::-1]]+[S(0,t) for t in ts[::-1]],.038,'boltrope')
    lining(name+'_leech',S,UVF,[(s,1-.4/W) for s in ss],[(s,1) for s in ss]); lining(name+'_foot',S,UVF,[(0,t) for t in ts],[(.3/Hh,t) for t in ts])
    for v in(.12,.24,.36):
        lining(name+'_reef%.2f'%v,S,UVF,[(v-.15/Hh,t) for t in ts],[(v+.15/Hh,t) for t in ts])
        for t in np.linspace(.03,.97,26):
            q=S(v,t); m=S.nrm(v,t)
            for k in(-1,1): j=X*rng.gauss(0,.12); RP.add([q+m*.03*k,q+m*.08*k-V((0,0,.3))+j*.4,q+m*.1*k-V((0,0,.62+rng.uniform(-.12,.12)))+j],.013,'rope_run')
    patches(name,S,UVF,W,Hh,2,0.)
    return S
def zlerp(a,b,z): t=(z-a.z)/(b.z-a.z); return a.lerp(b,t)
def shrouds():
    for m in MASTS:
        big=m is not MIZ; r=.045 if big else .032
        for sd in(1,-1):
            lows=DE_LOW[(m.name,sd)]; tops=[m.p(m.top+.25)+V((.12-.06*i,sd*(m.d[0]*.5+.02),.05*i)) for i in range(len(lows))]
            for a,b in zip(lows,tops): RP.line(a,b,r,'rope_stand')
            z0=max(a.z for a in lows)+.25; zf=m.top-1.7
            staff=[zlerp(a,b,z0-.02) for a,b in zip(lows,tops)]; RP.add([staff[0]+V((.25,0,0))]+staff+[staff[-1]-V((.25,0,0))],.035,'rope_stand')
            def ratl(L,T,z0,z1,step,r):
                z=z0+step
                while z<z1:
                    P=[zlerp(a,b,z+rng.gauss(0,.022)) for a,b in zip(L,T)]; out=[]
                    for a,b in zip(P[:-1],P[1:]): out+=[a,a.lerp(b,.5)-V((0,0,.025+rng.uniform(0,.05)))]
                    RP.add(out+[P[-1]],r,'rope_stand'); z+=step
            ratl(lows,tops,z0,zf,.38,.0125)
            fs=[zlerp(a,b,zf) for a,b in zip(lows,tops)]; RP.add([fs[0]+V((.2,0,0))]+fs+[fs[-1]-V((.2,0,0))],.05,'rope_stand')
            # futtock shrouds + topmast shrouds
            n=6 if big else 4; Wd=m.tw[0]; edge=[m.rim+V((.45-(i)*.42*Wd/7,sd*(Wd/2-.04),.2)) for i in range(n)]
            for i,e in enumerate(edge): RP.line(fs[min(len(fs)-1,1+int(i*(len(fs)-2)/n))],e,.03,'rope_stand')
            tt=[m.p(m.ct+.1,m.o1)+V((.05-.05*i,sd*m.d[1]*.4,.03*i)) for i in range(n)]
            for e,t in zip(edge,tt):
                d=(t-e).normalized();
                for q in(.14,.75): block(e+d*q,.12,(1,0,0));
                for o in(-.06,0,.06): RP.line(e+d*.14+V((o,0,0)),e+d*.75+V((o,0,0)),.011,'rope_stand')
                RP.line(e+d*.75,t,.03 if big else .022,'rope_stand')
            ratl([e+(t-e).normalized()*.9 for e,t in zip(edge,tt)],tt,m.top+1.3,m.ct-1.6,.38,.011)
            # topgallant shrouds
            ed2=[m.c2+V((dx*Wd/7-.18,sd*m.w2/2,.1)) for dx in(.8,.1,-.75)]
            for e in ed2: RP.line(e,m.p(m.hd+.05,m.o2)+V((0,sd*.06,0)),.018,'rope_stand'); RP.line(e,zlerp(edge[1],tt[1],m.ct-1.5),.016,'rope_stand')
            # backstays to the channels
            ch=[hull.hp(x,hull.CHZ,.75,sd)[0]+V((0,0,.2)) for x in {'fore':(13.7,13.0,12.3),'main':(-12.5,-13.2,-13.9),'mizzen':(-25.8,-26.3,-26.8)}[m.name]]
            mid=ch[1]-V((0,0,.2)); inb=hull.hp(mid.x,hull.CHZ,-.1,sd)[0]; hull_g.box((mid+inb)/2+V((0,sd*.05,.03)),(2.0,abs(mid.y-inb.y)+.25,.12),'black_paint'); [hull_g.beam(V((x_,mid.y,mid.z-.03)),hull.hp(x_,hull.CHZ-.6,0,sd)[0],.1,.1,'black_paint',up=(1,0,0)) for x_ in(mid.x-.7,mid.x+.7)]
            for q,(z,o) in zip(ch,((m.ct+.1,m.o1),(m.ct+.15,m.o1),(m.hd+.1,m.o2))): t=m.p(z,o)+V((0,sd*.12,0)); RP.line(q,t,.035 if o==m.o1 else .02,'rope_stand'); RP.line(q-V((0,0,.12)),zlerp(q,t,q.z+.35),.03,'rope_stand'); [block(zlerp(q,t,q.z+h),.17,t-q) for h in(.35,1.3)]; [RP.line(zlerp(q,t,q.z+.35)+V((k,0,0)),zlerp(q,t,q.z+1.3)+V((k,0,0)),.012,'rope_run') for k in(-.05,.05)]
STAY=[]
def on_stay(i,t): a,b,s,r=STAY[i]; return a.lerp(b,t)-V((0,0,4*s*(b-a).length*t*(1-t)))
def stays():
    S='rope_stand'; F,M,Z=MASTS
    def stay(a,b,r,sag=.004,mouse=True,o=0):
        a,b=V(a)+V((0,o,0)),V(b)+V((0,o*1.6,0)); RP.line(a,b,r,S,sag,16); STAY.append((a,b,sag,r))
        if mouse and r>.04: d=(b-a).normalized(); q=a+d*1.6; hull_g.tube([q-d*.35,q-d*.1,q+d*.15,q+d*.3],[r,r*2.1,r*1.6,r],'rope_stand_m',10)
    stay(M.p(M.top+.5)+V((.4,0,0)),(28.8,-.75,7.55),.092,o=-.05); stay(M.p(M.top+.9)+V((.4,0,0)),(28.6,.75,7.7),.062,o=.05)
    stay(F.p(F.top+.5)+V((.4,0,0)),bs(10.0,.45),.082); stay(F.p(F.top+.9)+V((.4,0,0)),bs(12.2,.45),.055)
    stay(Z.p(Z.top+.4)+V((.3,0,0)),M.p(9.2)-V((.55,0,0)),.055)
    stay(M.p(M.ct+.2,M.o1+.2),F.p(F.top+.6)-V((.5,0,0)),.045); stay(M.p(M.ct+.5,M.o1+.2),F.p(F.top-.8)-V((.5,0,0)),.034)
    stay(F.p(F.ct+.2,F.o1+.2),bs(17.0,.35),.042); stay(F.p(F.ct+.5,F.o1+.2),bs(16.2,.35),.034)
    stay(Z.p(Z.ct+.2,Z.o1+.1),M.p(M.top+.7)-V((.5,0,0)),.028,mouse=False); stay(Z.p(Z.hd,Z.o2),M.p(M.lm-.1)-V((.5,0,0)),.016)
    stay(M.p(M.hd+.1,M.o2),F.p(F.ct+.4,F.o1)-V((.2,0,0)),.02); stay(M.p(M.tg-.4,M.o2),F.p(F.hd+.1,F.o2),.012); stay(F.p(F.tg-.4,F.o2),bs(34.0,.95),.012); stay(F.p(F.hd+.1,F.o2),bs(27.2,.7),.02)
    # main stay collars round the knee of the head
    for i in(0,1): e=on_stay(i,1); q=on_stay(i,.985); y=-.21 if e.y<0 else .21; block(q,.4,e-q); RP.add([e,V((29.35,y,6.98)),V((29.55,y,6.55))],.05,S); RP.add([e+V((0,.08,0)),V((29.15,y,6.95)),V((29.3,y,6.5))],.05,S)
    # crowsfeet: fan of lines from the rim of each top to its stay
    for m,i,far in((F,2,3.0),(M,0,3.4),(Z,4,2.4)):
        L,Wd=m.tw[1],m.tw[0]; Ls=(STAY[i][1]-STAY[i][0]).length; e0,e1=on_stay(i,far/Ls),on_stay(i,(far+.5)/Ls); block(e0.lerp(e1,.5),.3,e1-e0)
        for k in range(13): an=.62+(math.pi-1.24)*k/12; RP.line(m.rim+V((L*.5*(.55+.45*math.sin(an)**.7),Wd/2*math.copysign(abs(math.cos(an))**.62,math.cos(an)),.12)),e0.lerp(e1,abs(k-6)/6)+V((0,0,-.02)),.0085,S)
    # jib stay
    stay(F.p(F.ct+.35,F.o1+.2),bs(24.6,.75),.03); stay(F.p(F.hd-.5,F.o2),bs(31.6,.95),.016)
def bowsprit(g):
    g.tube([bs(s) for s in(-6,0,4,9,14,17.6)],[.46,.46,.45,.41,.35,.31],'mast_ochre',26)
    for s in np.arange(1.2,16.5,1.5): g.tube([bs(s-.05),bs(s+.05)],np.interp(s,[0,4,9,14,17.6],[.46,.45,.41,.35,.31])+.02,'mast_ochre',26)
    g.box(bs(17.35,.28),(.36,.8,1.6),'yard_black',frame(BDIR)); g.tube([bs(11.4,.68),bs(20,.68),bs(28.0,.68)],[.2,.19,.13],'spar_wood',16); g.box(bs(27.6,.82),(.2,.36,.72),'yard_black',frame(BDIR)); g.tube([bs(20.8,.98),bs(28,.98),bs(34.5,.98)],[.11,.1,.055],'spar_wood',12); g.ball(bs(34.55,.98),.075,'gold_leaf')
    # bees, saddle, gammoning
    for s in(-1,1): g.box(bs(16.3,.2)+V((0,s*.42,0)),(1.7,.24,.14),'yard_black',frame(BDIR))
    for s0 in(2.2,5.0):
        for k in range(9): c=bs(s0+k*.075); low=V((29.2+(s0-2.2)*.55+k*.06,0,6.0+(s0-2.2)*.25)); RP.add([low+V((0,.23,0)),c+V((0,.47,.05)),c+BUP*.5+V((0,.18,0)),c+BUP*.5-V((0,.18,0)),c+V((0,-.47,.05)),low-V((0,.23,0))],.04,'rope_stand')
    ds0=bs(17.6,.1); ds1=ds0+V((.35,0,-5.0)); g.tube([ds0,ds1],[.12,.07],'yard_black',12)
    RP.line(ds1,bs(27.8,.6),.026,'rope_stand'); RP.line(ds1,bs(34.2,.95),.018,'rope_stand')
    for s in(-1,1): RP.line(ds1,hull.hp(26.3,5.2,.05,s)[0],.026,'rope_stand'); RP.line(ds1+V((0,0,.3)),hull.hp(26.0,5.4,.05,s)[0],.02,'rope_stand')
    for (x,z),s in(((29.7,1.95),11.5),((30.4,3.0),13.8),((31.2,4.1),16.0)): a,b=V((x,0,z)),bs(s,-.4); RP.line(a,b,.06,'rope_stand'); [block(a.lerp(b,t),.24,b-a) for t in(.74,.9)]
    for sd in(-1,1):
        for s,x in((12.5,24.6),(15.5,25.2)): RP.line(hull.hp(x,5.2,.05,sd)[0],bs(s)+V((0,sd*.35,0)),.045,'rope_stand')
        # man-ropes / horses along the sprit
        RP.line((25.72,sd*1.0,float(zof(25.6,6.15))+2.9),bs(17.2,.7)+V((0,sd*.4,.45)),.022,'rope_stand',.012);
        q=[bs(17.6+t*10,.68-.75*min(1,5*t,5*(1-t)))+V((0,sd*(.2+.25*min(1,5*t,5*(1-t))),0)) for t in np.linspace(0,1,24)]; RP.add(q,.018,'rope_stand')
        for t in(.25,.5,.75): RP.line(q[int(t*23)],bs(17.6+t*10,.68),.013,'rope_stand')
    for s,L,d in((13.6,19.65,.33),(25.0,13.1,.2)):
        c=bs(s,-.62 if s<20 else .42); g.tube([c+V((0,t*L/2,0)) for t in(-1,-.75,-.5,0,.5,.75,1)],[d*q/2 for q in(.44,.7,.87,1,.87,.7,.44)],'yard_black',14)
        for sd in(-1,1): RP.line(c+V((0,sd*L*.47,0)),bs(17.3 if s<20 else 27.7,.7),.022,'rope_run'); RP.line(c+V((0,sd*L*.47,0)),F_(sd),.02,'rope_run',.01); q=[c+V((-.1,sd*L*(.47-.45*t),-.7*min(1,6*t,6*(1-t)))) for t in np.linspace(0,1,20)]; RP.add(q,.017,'rope_stand')
def F_(sd): return FORE.p(FORE.top-.6)+V((.5,sd*.5,0))
def rig():
    global hull_g; hull_g=g=Geo('Spars'); build_masts(g); bowsprit(g); shrouds(); stays()
    F,M,Z=MASTS; Y={}
    for m in MASTS:
        for k in m.yards: Y[(m.name,k)]=yard(g,m,k)
    under=lambda m,k:yard_centre(m,k)-V((0,0,m.yards[k][1]*.5+.2))
    arm=lambda m,k,s,t=.95:yard_centre(m,k)+yv(m,k)[0]*(s*t*m.yards[k][0]/2)
    for m in MASTS:
        big=m is not MIZ
        if big:
            L=m.yards['c'][0]; zc=10.9 if m is MAIN else 11.4; c=under(m,'c'); fc=V((c.x,c.y,zc))+YN*1.0
            fp,fs=fc+yv(m,'c')[0]*(L*.44),fc-yv(m,'c')[0]*(L*.44)+V((0,0,.5 if m is FORE else -.2)); S,H=square_sail(m.name+'_course',c,L*.455,fp,fs,3.2,1.6,(.12,.24),yd=yv(m,'c'),gust=.6 if m is MAIN else 1.7,press=.85 if m is MAIN else .3,full=(1.055,1.065) if m is MAIN else (1.06,1.075),flutter=.55 if m is MAIN else .8)
            for s,q in((1,fp),(-1,fs)):
                tk=hull.hp(q.x+5.5,8.35,.04,s)[0] if m is MAIN else V((28.6,s*3.7,8.32)); sh=hull.hp(q.x-13.5,8.4,.05,s)[0]
                RP.line(q,tk,.036,'rope_run',.01); RP.line(q,sh,.032,'rope_run',.015); RP.line(q+V((0,0,.15)),sh+V((-.7,0,.1)),.032,'rope_run',.015); block(q-V((0,0,.15)),.3);
                RP.add([q+YN*.0]+[S(s*(1-.62*t),1-t)-YN*.1 for t in np.linspace(.03,.97,14)]+[c+YD*s*2.6],.017,'rope_run')
        if m is MAIN: bowlines(S,m,'c',lambda s:F.p(10.6)+V((-.44,s*.12,0)))
        chain=[('t','c'),('g','t'),('r','g')]
        for k,b in chain:
            if k not in m.yards: continue
            L=m.yards[k][0]; Lb=m.yards[b][0]; c=under(m,k); ca=lambda s:arm(m,b,s,.925)+V((0,0,m.yards[b][1]*.4+.22))+YN*.1
            H=c.z-ca(1).z; fp,fs=ca(1),ca(-1); S,H=square_sail(f'{m.name}_{k}',c,L*.45,fp,fs,{'t':3.0,'g':1.6,'r':1.0}[k]*(1 if big else .72),{'t':1.25,'g':.6,'r':.45}[k],(.09,.18,.27,.36) if k=='t' else (),4 if k=='t' else 2,yd=yv(m,k),gust={'t':.55,'g':.9,'r':1.5}[k]+(.45 if m is MIZ else 0),press={'t':.95,'g':.62,'r':.4}[k]*rng.uniform(.82,1.12),full=(1.044+rng.uniform(0,.018),1.046+rng.uniform(0,.022)),flutter=rng.uniform(.5,1.1))
            if k=='t' and m is not FORE: n_=F if m is MAIN else M; bowlines(S,m,k,lambda s:n_.p(n_.top+.9)+V((-n_.d[0]*.42,s*.15,0)))
            for s,q in((1,fp),(-1,fs)): RP.add([q,arm(m,b,s,.925)+V((0,0,.1)),arm(m,b,s,.5)-V((0,0,m.yards[b][1]*.55)),yard_centre(m,b)+YD*s*.5-V((0,0,m.yards[b][1]*.6))],.026 if k=='t' else .014,'rope_run'); RP.add([S(s*(1-.7*t),1-t)-YN*.1 for t in np.linspace(.02,.98,14)],.014,'rope_run'); block(q-V((0,0,.08)),.2 if k=='t' else .1)
        # lifts
        for k in m.yards:
            top={'c':m.p(m.lm-.35,m.o1*.5),'t':m.p(m.tm-.3,m.o1),'g':m.p(m.hd+.12,m.o2),'r':m.p(m.tg-.15,m.o2)}[k]
            for s in(-1,1):
                a=arm(m,k,s,.96)+V((0,0,m.yards[k][1]*.35)); RP.line(a,top+V((0,s*.2,0)),{'c':.026,'t':.022,'g':.013,'r':.009}[k],'rope_run',.006)
                if k in'ct': RP.line(a+V((0,0,.12)),top+V((.1,s*.25,-.15)),.02,'rope_run',.006); block(a+V((0,0,.12)),.2); block(top+V((0,s*.35,-.15)),.2)
        # falls belayed at deck
        for s in(-1,1):
            for i in range(7): RP.line(m.p(m.top-.2)+V((.35-.13*i,s*(.6+.07*i),0)),V((m.x+(-1.3 if i<4 else 1.1),s*((.9 if m is MIZ else 1.3)-.2)*(1-(i%4 if i<4 else i-4)/3.4),dz(m.x,POOP if m is MIZ else QD)+1.06)),.016,'rope_run',.0)
    # braces: pendant and block at the arm, both parts to a block seized to a stay, then the fall runs along the stay and down to the deck
    def brace(m,k,i,t,r,down,off=.35):
        for s in(-1,1):
            u=t+(.006 if s>0 else 0); c=on_stay(i,u); d0=(on_stay(i,u+.01)-c).normalized(); q=c+V((0,s*(STAY[i][3]+r*5),-r*3)); bs_=max(.13,r*8); block(q,bs_,V((0,0,1)))
            for o in(-.03,.03): RP.add([c+d0*(o+.0)+V((0,-s*.02,STAY[i][3]+.012)),c+d0*o+V((0,s*(STAY[i][3]+.02),0)),q+d0*o*.5],r*.8,'rope_stand')
            a=arm(m,k,s,.97); d=(q-a).normalized(); p=a+d*min(1.6,m.yards[k][0]*.08); RP.line(a,p,r*1.3,'rope_run'); block(p,r*9,d); RP.line(p,q,r,'rope_run',.012); RP.line(p+V((0,0,-r*3)),q+V((0,0,-bs_*.5)),r,'rope_run',.017)
            e=down[0]; f=[on_stay(i,u+(e-u)*j/9)+V((0,s*(STAY[i][3]+r*1.6),-r)) for j in range(10)]; f[0]=q; RP.add(f+[V(w) if not callable(w) else w(s) for w in down[1:]],r,'rope_run')
    mz=lambda m,x,y,z:(lambda s:V((m.p(z).x+x,s*y,z))); pin=lambda m:(lambda s:V((m.x+1.1,s*.45,dz(m.x,QD)+1.06)))
    brace(F,'c',0,.30,.024,(.80,lambda s:V((22.9,s*.45,dz(22.9,QD)+.05)))); brace(F,'t',0,.24,.02,(.83,lambda s:V((23.9,s*.8,dz(23.9,QD)+.05))))
    brace(M,'t',9,.52,.02,(.97,mz(M,-.62,.42,M.top-.4),pin(M))); brace(F,'g',5,.42,.013,(.97,mz(F,-.6,.40,F.top-.4),pin(F))); brace(M,'g',9,.44,.013,(.97,mz(M,-.62,.48,M.top-.4),pin(M)))
    brace(F,'r',11,.34,.009,(.98,mz(F,F.o1-.32,.1,F.ct-.5),mz(F,-.6,.46,F.top-.4),pin(F))); brace(M,'r',10,.42,.009,(.97,mz(M,-.62,.52,M.top-.4),pin(M)))
    for s in(-1,1):
        # main braces come in to the quarter; crossjack braces to the mainmast
        t=hull.hp(-26.2,9.75,.10,s)[0]; w=hull.hp(-26.75,9.6,.02,s)[0]; a=arm(M,'c',s,.97); d=(t-a).normalized(); p=a+d*1.6; RP.line(a,p,.031,'rope_run'); block(p,.22,d); block(t,.2,-d); RP.line(t,hull.hp(-26.2,9.75,.0,s)[0],.04,'iron'); RP.line(p,t,.024,'rope_run',.012); RP.line(p,w,.024,'rope_run',.014); g.ball(w,.06,'iron',8,6)
        c=M.p(20.0); t=c+V((-.47,s*.16,0)); a=arm(Z,'c',s,.97); d=(t-a).normalized(); p=a+d*1.5; RP.line(a,p,.023,'rope_run'); block(p,.16,d); block(t,.16,-d); RP.line(p,t,.018,'rope_run',.012); RP.line(p,t+V((0,0,-.3)),.018,'rope_run',.016); RP.line(t,V((M.x-1.3,s*.75,dz(M.x,QD)+1.06)),.018,'rope_run')
    # driver, boom and gaff
    bm=V((-math.cos(.36)*math.cos(.13),-math.sin(.36)*math.cos(.13),math.sin(.13))); gf=V((-math.cos(.42)*math.cos(.60),-math.sin(.42)*math.cos(.60),math.sin(.60)))
    ja=Z.p(13.6)-V((.45,0,0)); jb=ja+bm*20.8; ga=Z.p(22.0)-V((.42,0,0)); gb=ga+gf*14.6
    for a,b,r in((ja,jb,.19),(ga,gb,.15)):
        d=(b-a).normalized(); g.tube([a,a.lerp(b,.3),a.lerp(b,.7),b],[r*.85,r,r*.9,r*.55],'spar_wood',14)
        for s in(-1,1): g.tube([a+V((.1,s*.05,0)),a+V((.45,s*.42,.05)),a+V((.85,s*.4,.05))],[r*.8,r*.7,r*.5],'spar_wood',10)
    S=gaff_sail('driver',ja+V((-.25,0,1.5)),ga-V((.15,0,.35)),ga+gf*13.6-V((0,0,.3)),ja+bm*17.4+V((0,0,.55)),1.7)
    RP.line(ja+bm*17.4+V((0,0,.5)),ja+bm*19.8,.024,'rope_run'); capz=Z.p(Z.lm-.2)
    for t in(.45,.75,.97): RP.line(ga+gf*14.6*t,capz-V((.3,0,.2)),.022,'rope_run')
    for s in(-1,1): RP.line(gb,carve.taff()(s*.86)[0]+V((.12,0,.08)),.018,'rope_run',.01); RP.line(ja+bm*19,capz-V((.2,-s*.3,.6)),.02,'rope_run',.004)
    for k in range(4): RP.line(ja+bm*13.5+V((0,.05*k,-.1)),V((-31.9,-.8+.08*k,14.4)),.018,'rope_run')
    for z in np.linspace(15.3,21.4,11): c=Z.p(z); RP.add([c+V((.38*math.cos(a)-.05,.38*math.sin(a),.04*math.sin(a))) for a in np.linspace(0,2*math.pi,17)],.022,'rope_run')
    # headsails
    fhd=lambda t:F.p(F.ct+.35,F.o1+.2).lerp(bs(24.6,.75),t); f2=lambda t:F.p(F.ct+.2,F.o1+.2).lerp(bs(17.0,.35),t); f3=lambda t:F.p(F.hd-.5,F.o2).lerp(bs(31.6,.95),t)
    for nm,fn,t0,t1,cl,b in(('jib',fhd,.94,.16,V((29.8,-3.6,15.6)),1.15),('fore_topmast_staysail',f2,.93,.30,V((26.6,-2.7,13.2)),.9),('flying_jib',f3,.95,.20,V((36.8,-4.4,20.2)),1.0)):
        tri_sail(nm,fn(t0),fn(t1),cl,b); RP.line(cl,hull.hp(20.5 if nm!='flying_jib' else 22,8.8,.1,-1)[0],.024,'rope_run',.01); RP.line(cl,hull.hp(21.5,8.8,.1,1)[0],.02,'rope_run',.05); block(cl-V((.1,0,.1)),.18); RP.line(fn(t1),fn(.0),.016,'rope_run')
    for s in(-1,1): g.tube([V((26.2,s*1.5,8.25)),V((27.5,s*2.7,8.42)),V((28.75,s*3.85,8.38))],[.16,.14,.09],'yard_black',12); block(V((28.6,s*3.7,8.2)),.3); [RP.line(V((28.6,s*3.7,8.32)),q,.022,'rope_stand') for q in(hull.hp(26.6,5.3,.05,s)[0],V((31.0,s*.25,6.6)))]    # boomkins for the fore tacks
    anchors(g); flags(g,gb,Z,F)
    g.obj('Spars',35)
    b=Geo('Blocks')
    for p,s,d in BLK:
        R=zframe(d if d.length>1e-6 else (0,0,1)); b.ball(p,(s*.32,s*.42,s*.6),'block',10,7,R); b.tube([p+R@V((0,s*.45*math.sin(a),s*.63*math.cos(a))) for a in np.linspace(0,2*math.pi,13)],s*.085,'rope_stand_m',5,False)
    b.obj('Rigging',50)
def bowlines(S,m,k,tgt,both=True):
    """bridles on the leeches, led forward to the next mast"""
    for s in((-1,1) if both else (1,)):
        vs=(.42,.55,.68,.82); c=S(s,.62)+YN*2.1-YD*(s*.35)-V((0,0,.35)); t=tgt(s); d=(t-c).normalized(); mid=[c-d*.0,c-d*.45]
        for j,v in enumerate(vs): e=S(s,v); q=mid[j//2]; RP.line(e,q,.015,'rope_run',.02); RP.add([e+YD*(.08*math.sin(a))+V((0,0,.08*math.cos(a))) for a in np.linspace(0,2*math.pi,9)],.016,'boltrope')
        RP.line(mid[1],c,.02,'rope_run'); RP.line(c,t,.02,'rope_run',.018); block(t,.18,-d)
def flags(g,gb,Z,F):
    def flag(name,mat,o,L,H,d,amp,droop):
        d=V(d).normalized(); side=V((0,0,1)).cross(d); P=[];UV=[]
        for i in range(61):
            t=i/60; r=[]; u=[]
            for j in range(25):
                s=j/24; w=amp*t**.7*math.sin(t*9.5-1.2*s+.5)+.35*amp*t*math.sin(t*21+3*s); r.append(tuple(V(o)+d*(L*t*.95)+side*w-V((0,0,H*s+droop*t*t*L+.25*amp*t*math.cos(9*t))))); u.append((t,1-s))
            P.append(r);UV.append(u)
        q=Geo('Flag_'+name); q.grid(P,mat,uv=UV); x=q.obj('Sails',0); x.data.shade_smooth(); RP.add([V(p) for p in P[0]],.03,'boltrope')
    d=(.42,-.9,0); flag('white_ensign','ensign',gb-V((.15,0,.5)),11,5.5,d,.6,.10); RP.line(gb,gb-V((.2,0,7.5)),.014,'rope_run'); RP.line(gb-V((.2,0,7.5)),carve.taff()(-.62)[0]+V((.05,0,.08)),.012,'rope_run',.02)
    flag('vice_admiral_white','st_george',F.p(F.tg-.25,F.o2),4.6,3.0,d,.28,.09)
def anchors(g):
    def anchor(M,mat='iron'):
        L=5.4; q=lambda *p:M@V(p); g.tube([q(0,0,0),q(0,0,-L*.6),q(0,0,-L)],[.13,.15,.2],mat,10); arc=[]
        for s in(-1,1):
            pts=[q(s*2.05*math.sin(a),0,-L-.12+2.0*(1-math.cos(a))*.92) for a in np.linspace(0,1.12,12)]; g.tube(pts,[.2-.01*i for i in range(12)],mat,10)
            e=pts[-2]; dirn=(pts[-1]-pts[-4]).normalized(); y=(M.to_3x3()@V((0,1,0))).normalized(); nn=dirn.cross(y);
            for a,b in((e-dirn*.75,e+dirn*.2),): g.add([a+y*.52-nn*0,a-y*.52,b-y*.12,b+y*.12,a+y*.52-nn*.1,a-y*.52-nn*.1,b-y*.12-nn*.1,b+y*.12-nn*.1],[(0,1,2,3),(7,6,5,4),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)],mat)
        g.tube([q(0,.36*math.cos(a),.32+.36*math.sin(a)) for a in np.linspace(0,2*math.pi,25)],.07,'rope_stand_m',8,False)
        for s in(-1,1): g.beam(q(0,0,-.55),q(0,s*2.5,-.55),.38 ,.34,'hull_wood');
        for s in(-1,1):
            for t in(.6,1.3,2.0): g.beam(q(0,s*t,-.55),q(0,s*(t+.1),-.55),.42,.38,'iron')
    for sd in(1,-1):
        ring=V((24.0,sd*3.2,9.75))+V((.62,sd*.78,.2)).normalized()*4.3-V((0,0,1.35)); crown=hull.hp(17.6,7.05,.95,sd)[0]; ax=(ring-crown).normalized()   # shank runs from cathead aft to the fore channel
        y=V((0,sd,.25)); X=y.cross(ax).normalized(); y=ax.cross(X); R=Matrix((X,y,ax)).transposed(); sc=.95; anchor(mat4(R,ring,sc))
        cat=V((24.0,sd*3.2,9.75))+V((.62,sd*.78,.2)).normalized()*4.3
        for k in range(4): RP.line(cat+V((.08*k-.12,0,-.15)),ring+V((.03*k-.05,0,.55)),.026,'rope_run')
        xs_=np.linspace(26,28.38,200); P=hull.hp(xs_[int(np.argmin(abs(yhalf(xs_,2.95)-1.75)))],2.95,0,sd)[0]
        RP.add(cspline([ring+V((0,0,.3)),ring+V((.6,sd*.1,-1.5)),V((26.9,sd*4.3,4.6)),P+V((.75,sd*.75,-.35)),P+V((.2,sd*.18,0)),P-V((.4,sd*.3,0))],8),.105,'rope_cable')
        cr=ring-ax*(5.4*sc-.15)        # lash the real crown of the anchor, not the point the shank aims at
        for dx,zz in((-.7,8.55),(.35,8.65)): fs=hull.hp(cr.x+dx,zz,.0,sd)[0]; RP.line(cr,fs,.045,'rope_run')
        RP.add([cr+R@V((.24*math.cos(a),.24*math.sin(a),.25+.05*a/6.3)) for a in np.linspace(0,18.8,40)],.04,'rope_run')
