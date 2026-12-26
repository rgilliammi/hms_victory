"""What the crew left when they stepped away: work in hand, meals, clothes, stores, charts and letters.
Small things are modelled once as functions in local space (z up, origin on the surface they stand on) and scattered deck by deck.
No new lights are added: every extra lantern hangs unlit."""
from core import *
import hull,interior
from hull import LGD,MGD,UGD,QD,POOP,XPOOP,XFC,dz,PX
from interior import ORL,HOLD
Q=random.Random(2110); I3=Matrix.Identity(3); pi=math.pi; U=Q.uniform
def rz(a): return Matrix.Rotation(a,3,'Z')
class K:
    """a geometry sink with a local frame"""
    def __init__(s,g,p,a=0.,tilt=None,sc=1.): s.g=g; s.R=rz(a)@(tilt or I3); s.p=V(p); s.s=sc
    def at(s,p,a=0.,tilt=None): return K(s.g,s.T(p),0,s.R@rz(a)@(tilt or I3),s.s)
    def T(s,p): return s.p+s.R@(V(p)*s.s)
    def box(s,c,size,mat,a=0.,tilt=None): s.g.box(s.T(c),tuple(q*s.s for q in size),mat,s.R@rz(a)@(tilt or I3))
    def lathe(s,prof,mat,c=(0,0,0),ax=(0,0,1),n=10): s.g.lathe([(r*s.s,h*s.s) for r,h in prof],mat,mat4(s.R@zframe(ax),s.T(c)),n)
    def tube(s,pts,r,mat,n=6): s.g.tube([s.T(p) for p in pts],[q*s.s for q in r] if hasattr(r,'__len__') else r*s.s,mat,n)
    def ball(s,c,r,mat,n=8,m=6,a=0.): r=r if hasattr(r,'__len__') else (r,)*3; s.g.ball(s.T(c),tuple(q*s.s for q in r),mat,n,m,s.R@rz(a))
    def shell(s,P,mat,t=(0,0,-.006)):
        """sheet with a little thickness, so both sides take light properly"""
        P=np.asarray(P,float); assert np.isfinite(P).all(); a,b=P.shape[:2]; n=a*b; vs=[s.T(p) for p in P.reshape(-1,3)]+[s.T(V(p)+V(t)) for p in P.reshape(-1,3)]; fs=[]
        for i in range(a-1):
            for j in range(b-1): f=(i*b+j,(i+1)*b+j,(i+1)*b+j+1,i*b+j+1); fs+=[f,tuple(q+n for q in f[::-1])]
        e=[i*b for i in range(a)]+[(a-1)*b+j for j in range(1,b)]+[i*b+b-1 for i in range(a-2,-1,-1)]+[j for j in range(b-2,0,-1)]
        fs+=[(p,q,q+n,p+n) for p,q in zip(e,e[1:]+e[:1])]; s.g.add(vs,fs,mat)
    def rope(s,pts,r=.008,mat='rope_run'): hull.ROPES.add([s.T(p) for p in pts],r*s.s,mat)
    def stroke(s,pts,w,mat='ink',z=.004):
        """flat pen line on a sheet"""
        for a,b in zip(pts[:-1],pts[1:]):
            d=V((b[0]-a[0],b[1]-a[1],0)); L=d.length
            if L<1e-5: continue
            s.box(((a[0]+b[0])/2,(a[1]+b[1])/2,z),(L+w*.6,w,.0016),mat,math.atan2(d.y,d.x))
def flat(g,x,y,zz,a=0.,h=0.):
    """frame lying along the sheer and camber of the deck, for anything thin and wide"""
    e=.3; tx=V((2*e,0,dz(x+e,zz,y)-dz(x-e,zz,y))).normalized(); ty=V((0,2*e,dz(x,zz,y+e)-dz(x,zz,y-e))).normalized(); n=tx.cross(ty).normalized(); k=K(g,(x,y,dz(x,zz,y)+h)); k.R=Matrix((tx,n.cross(tx),n)).transposed()@rz(a); return k
ring=lambda r,z=0,n=16,cx=0,cy=0,a0=0,a1=2*pi:[(cx+r*math.cos(a),cy+r*math.sin(a),z) for a in np.linspace(a0,a1,n+1)]
# ------------------------------------------------------------------ vessels, food
def pail(k,fill=None,rope=True):
    k.lathe([(.125,0),(.155,.29),(.14,.29),(.115,.03),(0,.03)],'cask',n=14); [k.lathe([(r,h),(r+.004,h+.025)],'iron',n=14) for r,h in((.133,.05),(.152,.21))]
    if fill: k.lathe([(0,.21),(.133,.21)],fill,n=14)
    if rope: k.rope([(.15*math.cos(a),.03,.29+.16*math.sin(a)) for a in np.linspace(0,pi,9)] if Q.random()<.4 else [(.15*math.cos(a),.02+.15*math.sin(a),.295-.05*math.sin(a)) for a in np.linspace(0,pi,9)],.009)
def leather(k): k.lathe([(.1,0),(.135,.28),(.125,.28),(.095,.02),(0,.02)],'bucket',n=12); k.tube([(.13*math.cos(a),.0,.27+.13*math.sin(a)) for a in np.linspace(0,pi,8)],.007,'leather_black',5)
def tub(k,fill=None,r=.3,h=.32):
    k.lathe([(r*.9,0),(r,h),(r-.025,h),(r*.86,.04),(0,.04)],'cask',n=18); [k.lathe([(r*(.9+.1*q)+.003,h*q),(r*(.9+.1*q)+.007,h*q+.03)],'iron',n=18) for q in(.15,.7)]
    if fill: k.lathe([(0,h*.78),(r*.94,h*.78)],fill,n=18)
def mug(k,m='pewter'): k.lathe([(.04,0),(.044,.1),(.038,.1),(.034,.012),(0,.012)],m); k.tube([(.042,0,.085),(.075,0,.075),(.072,0,.03),(.042,0,.018)],.006,m,5)
def plate(k,m='pewter',food=None):
    k.lathe([(.06,0),(.115,.016),(.108,.012),(0,.007)],m,n=14)
    if food: [k.ball((U(-.05,.05),U(-.05,.05),.02),(U(.02,.035),U(.018,.03),.014),food,7,5,U(0,3)) for _ in range(3)]
def bowl(k,m='cask',fill=None,r=.09):
    k.lathe([(r*.5,0),(r*.9,.035),(r,.07),(r*.93,.07),(r*.45,.012),(0,.012)],m,n=14)
    if fill: k.lathe([(0,.052),(r*.88,.052)],fill,n=14)
def spoon(k,m='horn'): k.ball((0,0,.006),(.024,.016,.006),m,8,4); k.box((-.085,0,.007),(.13,.008,.005),m)
def knife(k): k.box((.05,0,.005),(.12,.02,.003),'steel'); k.box((-.055,0,.008),(.09,.022,.015),'hull_wood')
def fork(k): k.box((-.02,0,.005),(.12,.007,.004),'steel'); [k.box((.06,q,.005),(.05,.003,.003),'steel') for q in(-.007,.007)]
def bottle(k,m='glass_green',s=1.): k.lathe([(.042*s,0),(.045*s,.02*s),(.045*s,.14*s),(.018*s,.19*s),(.014*s,.26*s),(.018*s,.265*s),(0,.27*s)],m,n=12); k.lathe([(.011*s,.265*s),(.012*s,.29*s)],'cask',n=8)
def decanter(k): k.lathe([(.06,0),(.075,.03),(.06,.12),(.02,.17),(.018,.22),(.03,.24)],'glass_clear',n=14); k.lathe([(0,.0),(.077,.025),(.077,.075),(0,.076)],'wine',n=14); k.ball((0,0,.265),.024,'glass_clear')
def wineglass(k,full=True):
    k.lathe([(.032,0),(.005,.01),(.005,.07),(.03,.1),(.034,.15),(.031,.15),(.0,.085)],'glass_clear',n=10)
    if full: k.lathe([(0,.095),(.029,.11),(.031,.125),(0,.126)],'wine',n=10)
def jug(k,m='earthen'): k.lathe([(.06,0),(.09,.08),(.085,.15),(.05,.21),(.058,.25),(.05,.25),(.04,.2),(0,.05)],m,n=14); k.tube([(.05,0,.22),(.12,0,.2),(.125,0,.12),(.085,0,.08)],.011,m,6)
def loaf(k,cut=False):
    k.ball((0,0,.05),(.13,.075,.06),'bread',12,7)
    if cut: k.box((.155,.02,.012),(.012,.12,.09),'biscuit',0,Matrix.Rotation(1.3,3,'Y')); k.box((.19,-.01,.02),(.012,.12,.09),'biscuit',.4,Matrix.Rotation(1.25,3,'Y'))
def biscuits(k,n=6): [k.lathe([(.05,0),(.052,.006),(.05,.013),(0,.013)],'biscuit',(U(-.07,.07),U(-.07,.07),.006+.012*(i//2)),(U(-.12,.12),U(-.12,.12),1),9) for i in range(n)]
def cheese(k): k.lathe([(.09,0),(.1,.02),(.1,.07),(.09,.09),(0,.09)],'cheese',n=16); knife(k.at((.15,-.08,0),.6))
def joint(k): k.ball((0,0,.07),(.15,.09,.075),'meat',12,8); k.tube([(.12,0,.07),(.24,.01,.08)],[.02,.016],'linen',7); k.ball((.25,.01,.08),.026,'linen')
def breadbarge(k): k.box((0,0,.01),(.36,.24,.02),'cask'); [k.box((0,q*.12,.05),(.36,.014,.09),'cask') for q in(-1,1)]; [k.box((q*.18,0,.05),(.014,.24,.09),'cask') for q in(-1,1)]; biscuits(k.at((-.06,0,.02)),7); biscuits(k.at((.08,0,.02)),6)
def fruit(k,m='apple',n=7): bowl(k,'silver',None,.15); [k.ball((.07*math.cos(i*1.05),.07*math.sin(i*1.05),.075) if i<6 else (0,0,.125),.037,m,9,6) for i in range(n)]
def candlestick(k,h=.12,m='brass'): k.lathe([(.055,0),(.058,.01),(.015,.02),(.013,.07),(.02,.08)],m,n=12); k.lathe([(.012,.08),(.011,.08+h)],'candle',n=8); k.tube([(0,0,.08+h),(.003,.002,.095+h)],.0015,'ink',4); k.lathe([(.022,.082),(.014,.09)],'candle',n=8)
# ------------------------------------------------------------------ papers and instruments
def sheet(k,w,h,mat='paper',curl=.02):
    P=[[(w*(u-.5),h*(v-.5),.004+curl*(abs(2*u-1)**6+abs(2*v-1)**6*.5)) for v in np.linspace(0,1,7)] for u in np.linspace(0,1,9)]; k.shell(P,mat,(0,0,-.003))
def writing(k,w,h,rows=9,z=.006,mat='ink'):
    for i in range(rows):
        y=h/2-h*(i+.7)/rows; x=-w/2; end=w/2 if i<rows-1 else -w*.1
        while x<end: L=min(U(.012,.034),end-x); k.box((x+L/2,y+U(-.001,.001),z),(L,.0024,.0012),mat); x+=L+.008
def letter(k,seal=False,rows=9): sheet(k,.2,.27,curl=.008); writing(k,.15,.21,rows); seal and k.lathe([(.014,0),(.013,.004),(0,.004)],'wax_red',(.05,-.1,.005))
def folded(k): k.box((0,0,.005),(.13,.085,.008),'paper'); k.lathe([(.013,.009),(.012,.013),(0,.013)],'wax_red')
def book(k,m='book_brown',w=.17,h=.24,t=.035): k.box((0,0,t/2),(w-.012,h-.014,t-.008),'paper'); [k.box((.0,0,q),(w,h,.005),m) for q in(.0025,t-.0025)]; k.box((-w/2,0,t/2),(.006,h,t),m); k.box((-w/2-.002,h*.25,t/2),(.004,.012,t*.9),'brass')
def pile(k,n=3):
    z=0
    for i in range(n): t=U(.025,.05); book(k.at((U(-.015,.015),U(-.015,.015),z),U(-.3,.3)),Q.choice(('book_brown','book_red','book_green')),U(.13,.18),U(.19,.25),t); z+=t
def openbook(k,m='book_brown',w=.19,h=.27,rows=12):
    k.box((0,0,.004),(2*w+.02,h+.02,.007),m)
    for s in(-1,1):
        k.shell([[(s*w*u,h*(v-.5),.012+.022*math.sin(pi*min(1,u*1.15+.05))**.7) for v in np.linspace(0,1,3)] for u in np.linspace(0,1,8)],'paper',(0,0,-.006))
        for i in range(rows if s<0 else rows*2//3): k.box((s*w*.5,h*.42-h*.84*i/rows,.0365),(w*U(.5,.72),.002,.0012),'ink')
def quill(k): k.lathe([(.03,0),(.032,.03),(.02,.05),(.014,.05),(0,.03)],'pewter',n=12); k.tube([(0,0,.03),(.03,.01,.15),(.08,.02,.25)],[.002,.003,.001],'linen',5); k.shell([[(.03+.05*t+.012*s*math.sin(pi*t)*1.3,.01+.01*t,.15+.10*t) for s in(-1,0,1)] for t in np.linspace(0,1,6)],'linen',(0,.002,0))
def specs(k): [k.tube([k_ for k_ in ring(.018,.02,12,s*.024)],.0018,'steel',5) for s in(-1,1)]; k.tube([(-.006,0,.02),(.006,0,.02)],.0018,'steel',4); [k.tube([(s*.042,0,.02),(s*.044,.09,.004)],.0017,'steel',4) for s in(-1,1)]
COAST=[[(-7.4,37.18),(-6.95,37.16),(-6.6,36.98),(-6.36,36.8),(-6.42,36.72),(-6.3,36.6),(-6.22,36.45),(-6.13,36.3),(-6.03,36.18),(-5.92,36.18),(-5.8,36.08),(-5.6,36.01),(-5.45,36.05),(-5.35,36.12),(-5.3,36.3),(-5.1,36.45)],[(-5.28,35.9),(-5.45,35.9),(-5.75,35.83),(-5.92,35.79),(-6.0,35.5),(-6.15,35.2)]]
def chart(k,w=.95,h=.7,track=True):
    """the sea off Cadiz and Cape Trafalgar"""
    sheet(k,w,h,'chart',.03); q=lambda lo,la:((lo+6.35)/2.4*w*.9,(la-36.2)/2.15*h*.9); W=w/.95
    for c in COAST:
        P=[q(*p) for p in c]; k.stroke(P,.0055*W); [k.stroke([p,(p[0]+.012*W,p[1]+(.006*W if c is COAST[0] else -.012*W))],.002*W) for a,b in zip(P[:-1],P[1:]) for p in[(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t) for t in(0,.33,.66)]]
    b=[(-w*.45,-h*.44),(w*.45,-h*.44),(w*.45,h*.44),(-w*.45,h*.44)]; k.stroke(b+b[:1],.003*W)
    cx,cy=-w*.24,-h*.2; k.stroke([(x,y) for x,y,_ in ring(.05*W,0,20,cx,cy)],.0022*W); [k.stroke([(cx,cy),(cx+(.05 if a%2 else .3)*W*math.cos(a*pi/8)*(1 if a%2 else .62),cy+(.05 if a%2 else .3)*W*math.sin(a*pi/8)*(1 if a%2 else .42))],.0016*W) for a in range(16)]
    for _ in range(38):
        p=q(U(-7.3,-6.3),U(35.3,36.9)); k.box((*p,.004),(.006*W,.0028*W,.0014),'ink',U(-.2,.2))
    if track: T=[q(*p) for p in((-7.25,36.75),(-7.0,36.45),(-6.85,36.6),(-6.7,36.42),(-6.55,36.3))]; k.stroke(T,.0026*W,'wax_red',.0045); [k.stroke([(x-.008,y-.008),(x+.008,y+.008)],.003,'ink',.005) or k.stroke([(x-.008,y+.008),(x+.008,y-.008)],.003,'ink',.005) for x,y in T]
def rolled(k,L=.7,m='chart',r=.028): k.tube([(-L/2,0,r),(L/2,0,r)],r,m,12); k.tube([(-L/2-.002,0,r),(L/2+.002,0,r)],r*.6,'void_black',8); k.lathe([(r+.002,-.008),(r+.002,.008)],'kerchief',(0,0,r),(1,0,0),12)
def dividers(k): [k.tube([(0,0,.012),(.13,s*.035,.004)],[.005,.0015],'brass',6) for s in(-1,1)]; k.ball((0,0,.012),.009,'brass')
def rule(k): [k.box((0,s*.025,.005),(.36,.035,.007),'mahogany') for s in(-1,1)]; [k.box((s*.1,0,.011),(.012,.075,.003),'brass',.5) for s in(-1,1)]
def sextant(k):
    k.tube(ring(.17,.03,14,0,0,-2.1,-1.04),.008,'brass',6); [k.tube([(0,0,.03),(.17*math.cos(a),.17*math.sin(a),.03)],.007,'brass',6) for a in(-2.1,-1.04)]; k.tube([(-.05,-.09,.03),(.05,-.09,.03)],.006,'brass',5); k.box((.01,-.09,.043),(.018,.2,.004),'brass',.2); k.box((0,0,.055),(.03,.005,.03),'glass_clear',.5); k.box((-.055,-.08,.055),(.004,.025,.03),'glass_clear'); k.tube([(.02,-.05,.06),(.12,-.03,.06)],[.012,.009],'brass',10); [k.lathe([(.008,0),(.008,.03)],'mahogany',p) for p in((-.08,-.13,0),(.08,-.13,0),(0,0,0))]
def telescope(k,L=.62): k.tube([(-L/2,0,.03),(0,0,.03)],.03,'leather_black',14); k.tube([(-.01,0,.03),(L*.28,0,.03)],.024,'brass',14); k.tube([(L*.27,0,.03),(L/2,0,.03)],.019,'brass',12); [k.lathe([(r+.003,-.012),(r+.003,.012)],'brass',(x,0,.03),(1,0,0),14) for x,r in((-L/2+.01,.03),(0,.03),(L/2,.02))]
def sandglass(k,s=1.): [k.lathe([(.055*s,z*s),(.055*s,(z+.012)*s),(0,(z+.012)*s)],'mahogany',n=14) for z in(0,.19)]; k.lathe([(.035*s,.014*s),(.036*s,.06*s),(.006*s,.1*s),(.036*s,.145*s),(.035*s,.188*s)],'glass_clear',n=12); k.lathe([(.032*s,.015*s),(.03*s,.035*s),(0,.06*s)],'sand',n=10); [k.tube([(.047*s*math.cos(a),.047*s*math.sin(a),0),(.047*s*math.cos(a),.047*s*math.sin(a),.2*s)],.004*s,'mahogany',5) for a in(0,2.1,4.2)]
def slate(k,rows=5): k.box((0,0,.006),(.24,.32,.01),'slate'); [k.box((s*.125,0,.007),(.018,.34,.016),'cask') for s in(-1,1)]; [k.box((0,s*.165,.007),(.26,.018,.016),'cask') for s in(-1,1)]; writing(k,.19,.25,rows,.0125,'chalk')
def trumpet(k): k.lathe([(.02,0),(.017,.02),(.025,.2),(.045,.36),(.085,.46),(.08,.455),(.04,.35),(0,.2)],'brass',(-.23,0,.085),(1,0,-.1),16)
def backgammon(k):
    k.box((0,0,.015),(.5,.36,.03),'mahogany'); [k.box((s*.125,0,.031),(.22,.32,.004),'cask') for s in(-1,1)]; [k.g.add([k.T((s*(.03+.036*i),t*.155,.0345)),k.T((s*(.062+.036*i),t*.155,.0345)),k.T((s*(.046+.036*i),t*.03,.0345))],[(0,1,2)],'wax_red' if i%2 else 'felt_black') for i in range(5) for s in(-1,1) for t in(-1,1)]
    for i in range(16): k.lathe([(.014,0),(.014,.007),(0,.007)],'linen' if i%2 else 'felt_black',(Q.choice((-1,1))*(.046+.036*Q.randrange(5)),Q.choice((-1,1))*U(.05,.14),.034),n=10)
    dice(k.at((.02,.02,.034)))
def dice(k): [k.box((U(-.05,.05),U(-.05,.05),.007),(.013,)*3,'linen',U(0,1.5)) for _ in range(2)]
def cards(k,n=9):
    for i in range(n): k.box((U(-.13,.13),U(-.1,.1),.002+.0012*i),(.06,.09,.0012),'linen',U(0,3));
    [k.at((.2,.03,.003),.2+.22*i).box((0,.05,.0012*i),(.06,.09,.0012),'linen') for i in range(4)]
def pipe(k): k.tube([(0,0,.012),(.13,.01,.01)],[.005,.003],'linen',6); k.lathe([(.01,0),(.013,.03),(.009,.03),(0,.012)],'linen',(0,0,.008),(-.35,0,1),8)
def fiddle(k): k.ball((-.09,0,.03),(.105,.095,.028),'mahogany',16,6); k.ball((.05,0,.03),(.09,.078,.028),'mahogany',16,6); k.box((.2,0,.05),(.2,.024,.02),'hull_wood'); k.box((.12,0,.06),(.24,.032,.008),'felt_black'); k.box((.32,0,.05),(.05,.03,.03),'mahogany'); k.box((-.03,0,.068),(.006,.05,.03),'cask'); [k.tube([(-.14,q,.062),(-.03,q,.085),(.32,q*.6,.064)],.0011,'steel',4) for q in(-.012,-.004,.004,.012)]; k.tube([(-.25,.15,.012),(.05,.17,.025),(.38,.14,.012)],.004,'mahogany',5); k.box((.06,.15,.01),(.6,.008,.002),'linen',-.03)
def picture(k,w=.6,h=.75,kind=0):
    """framed oil: hangs on a wall whose normal is local +x"""
    k.box((.012,0,0),(.02,w,h),'mahogany'); [k.box((.03,s*(w/2+.02),0),(.04,.06,h+.1),'gold_leaf') for s in(-1,1)]; [k.box((.03,0,s*(h/2+.02)),(.04,w+.1,.06),'gold_leaf') for s in(-1,1)]
    k.box((.024,0,h*.2),(.004,w*.94,h*.54),'boat_white' if kind else 'shirt_check'); k.box((.0245,0,-h*.27),(.005,w*.94,h*.4),'water')
    for y,s in(((-.12,1.),(.13,.6)) if w>.5 else((0,.8),)):                       # ships under sail
        k.box((.029,y,-h*.09),(.004,.2*s,.035*s),'felt_black'); [k.box((.029,y+dy*s,-h*.09+(.06+.065*j)*s),(.004,(.055-.008*j)*s,.055*s),'linen') for dy in(-.065,0,.062) for j in range(3)]
# ------------------------------------------------------------------ clothes and bedding
def coat(k,m='coat_blue',L=.95,lace=False,wide=1.):
    """hangs from its collar at the origin; back towards local -y"""
    H=[(0,.065,.055),(-.05,.13,.075),(-.10,.215,.09),(-.2,.2,.1),(-.42,.155,.085),(-.55,.17,.095),(-L*.8,.21,.115),(-L,.24,.125)]; ph=U(0,6); n=20; P=[]
    for z,rx,ry in H: t=min(1,-z/L); rx*=wide; P.append([(rx*math.cos(a)*(1+.10*t*math.sin(7*a+ph)),ry*math.sin(a)*(1+.28*t*math.sin(7*a+ph)),z*L/.95 if 0 else z+.012*math.sin(3*a+ph)*t) for a in np.linspace(0,2*pi,n+1)])
    k.shell(P,m,(0,0,-.004)); k.lathe([(.07,-.02),(.085,.03),(.072,.03),(.06,-.02)],'coat_red' if m=='coat_blue' and not lace else m,n=12)
    for s in(-1,1):
        k.at((s*(wide-1)*.2,0,0)).tube([(s*.19,0,-.12),(s*.25,.02,-.3),(s*.255,.05+U(-.02,.02),-.5),(s*.24,.08,-.66)],[.07,.06,.054,.058],m,9); k.lathe([(.062,0),(.064,.09),(.05,.09)],'gold_leaf' if lace else 'linen',(s*(.24+(wide-1)*.2),.08,-.67),(0,-.2,1),10)
        if m!='shirt_white': [k.ball((s*.05,.085+.02*(i>3),-.12-.075*i),.0095,'gold_leaf',6,4) for i in range(7)]
        if lace: k.lathe([(.055,0),(.06,.012),(0,.02)],'gold_leaf',(s*.17,0,-.075),(s*.3,0,1),10); [k.tube([(s*.17+.05*math.cos(a),.05*math.sin(a),-.07),(s*.18+.062*math.cos(a),.06*math.sin(a),-.13)],.006,'gold_leaf',4) for a in np.linspace(0,2*pi,11)]
def shirt(k,m='shirt_white'):
    """pegged on a line by the shoulders, arms down, blowing a little; line runs along local x"""
    b=U(.08,.24); ph=U(0,6); f=lambda x,z:b*max(0,z/.75)**1.4+.045*max(0,z/.75)**.7*math.sin(x*17+z*3+ph)+.02*math.sin(x*37-z*4+ph)*(z/.75)
    for o in(0,-1): k.shell([[(x*(1+.25*(z/.75)**1.5-.12*math.sin(pi*z/.75)),f(x,z+o*.05)+o*(.02+.10*math.sin(pi*min(1,z/.75*.8))*max(0,1-(x/.24)**2)),-z+.02*math.sin(x*13+ph)*(z/.75)) for z in np.linspace(0,.75,11)] for x in np.linspace(-.24,.24,19)],m,(0,-.007,0))
    [k.tube([(s*.24,0,-.05),(s*.31,.02+b*.3,-.25),(s*.32,b*.8,-.5)],[.06,.052,.04],m,8) for s in(-1,1)]; [k.box((s*.2,0,.005),(.012,.02,.06),'cask') for s in(-1,1)]
def trousers(k,m='trouser_duck'): b=U(.05,.16); k.tube([(-.16,0,-.03),(.16,0,-.03)],.03,m,8); [k.tube([(s*.09,0,-.02),(s*.1,b*.35,-.4),(s*.115,b,-.85)],[.075,.075,.085],m,10) for s in(-1,1)]
def tarhat(k,m='felt_black'): k.lathe([(.16,.0),(.165,.012),(.095,.018),(.088,.1),(.08,.115),(0,.118)],m,n=18); k.lathe([(.096,.02),(.095,.045)],'flag_blue',n=18); k.tube([(-.09,.02,.03),(-.17,.04,.008),(-.25,.01,.004)],.007,'flag_blue',5)
def bicorne(k,lace=True):
    k.ball((0,0,.045),(.1,.09,.075),'felt_black',12,7)
    for s in(-1,1):
        P=[[(.235*math.sin(t),s*(.035+.07*math.cos(t)*(1-v)),.005+(.175*max(0,math.cos(t))**.8+.02)*v) for v in(0,.5,1)] for t in np.linspace(-1.5,1.5,13)]; k.shell(P,'felt_black',(0,-s*.008,0))
        if lace: k.tube([(p[2][0],p[2][1],p[2][2]) for p in P],.006,'gold_leaf',5)
    k.lathe([(.03,0),(.025,.006),(0,.008)],'silver',(-.06,.05,.12),(0,1,.2),12)
def shoes(k): [(k.ball((.0,s*.07,.03),(.13,.045,.035),'leather_black',10,6),k.lathe([(.042,.03),(.045,.075),(.037,.075),(.03,.035)],'leather_black',(-.06,s*.07,0),n=10),k.box((.02,s*.07,.068),(.03,.035,.005),'silver')) for s in(-1,1)]
def seabag(k,m='hammock_cloth'): k.lathe([(.12,0),(.17,.06),(.175,.25),(.16,.42),(.05,.5),(.07,.56),(0,.55)],m,(0,0,0),(U(-.12,.12),U(-.12,.12),1),12); k.rope(ring(.055,.5,8),.008)
def folded_cloth(k,m='blanket',n=3): [k.box((U(-.01,.01),U(-.01,.01),.025+.045*i),(.42,.3,.042),m if i%2==0 else 'linen',U(-.06,.06)) for i in range(n)]
def rag(k,m='kerchief',r=.16): ph=U(0,6); k.shell([[(r*(u-.5)*2*(1+.15*math.sin(5*v+ph)),r*(v-.5)*2*(1+.15*math.sin(5*u+ph)),.012+.028*abs(math.sin(5*u+ph)*math.cos(4*v+ph))) for v in np.linspace(0,1,8)] for u in np.linspace(0,1,8)],m,(0,0,-.008))
def canvas_heap(k,w,l,h=.22,m='hammock_cloth'):
    ph=[U(0,6) for _ in range(5)]; f=lambda u,v:(math.sin(pi*u)*math.sin(pi*v))**.5*h*(.5+.28*math.sin(9*u+3*v+ph[0])+.22*math.sin(14*v-5*u+ph[1])+.15*math.sin(23*u+ph[2]))
    k.shell([[(w*(u-.5)*(1+.1*math.sin(7*v+ph[3])),l*(v-.5)*(1+.08*math.sin(8*u+ph[4])),.015+max(0,f(u,v))) for v in np.linspace(0,1,25)] for u in np.linspace(0,1,21)],m,(0,0,-.012))
# ------------------------------------------------------------------ gear
def lantern(k,hang=True):
    """horn-paned lantern, unlit"""
    k.lathe([(.085,0),(.09,.02),(.085,.03)],'iron',n=10); k.lathe([(.072,.03),(.072,.22)],'horn',n=10); [k.tube([(.078*math.cos(a),.078*math.sin(a),.02),(.078*math.cos(a),.078*math.sin(a),.23)],.006,'iron',4) for a in np.linspace(0,2*pi,6)[:-1]]; k.lathe([(.092,.22),(.085,.24),(.03,.31),(.028,.33),(0,.335)],'iron',n=10); k.tube(ring(.035,0,10) and [(.035*math.cos(a),0,.365+.035*math.sin(a)) for a in np.linspace(0,2*pi,11)],.005,'iron',5)
    if hang: k.rope([(0,0,.4),(0,0,.4+hang)],.006)
def swab(k,L=1.35): k.tube([(0,0,.08),(0,0,L)],.016,'spar_wood',8); [k.rope([(.02*math.cos(a),.02*math.sin(a),.16),(.07*math.cos(a),.07*math.sin(a),.07),(U(.12,.2)*math.cos(a),U(.12,.2)*math.sin(a),.012)],.011,'boltrope') for a in np.linspace(0,2*pi,17)]
def broom(k,L=1.3): k.tube([(0,0,.3),(0,0,L)],.014,'spar_wood',8); k.lathe([(.075,0),(.05,.2),(.022,.34)],'straw',n=10); k.lathe([(.047,.22),(.045,.25)],'rope_run',n=10)
def lean(d,a=.2):
    """tilt so a pole leans towards horizontal direction d"""
    return Matrix.Rotation(a,3,V((0,0,1)).cross(V((math.cos(d),math.sin(d),0))))
def holystone(k): k.box((0,0,.045),(.26,.16,.09),'stone')
def coil(k,r=.24,n=5,t=.016,m='rope_run'): k.rope([((r-.002*a*0+.02*math.sin(a*2.3)-.05*(a/(2*pi*n)))*math.cos(a),(r+.02*math.cos(a*1.7)-.05*(a/(2*pi*n)))*math.sin(a),t+a/(2*pi)*t*1.25) for a in np.linspace(0,2*pi*n,n*14)]+[(r*1.3,.1,t),(r*2.1,.02,t)],t,m)
def block_(k,s=.16): k.ball((0,0,s*.45),(s*.62,s*.33,s*.45),'block',10,6); k.lathe([(s*.12,-s*.36),(s*.12,s*.36)],'iron',(0,0,s*.45),(0,1,0),8); k.tube([(-s*.6,0,s*.45),(0,0,s*.93),(s*.6,0,s*.45)],s*.05,'rope_run',5)
def crate(k,w=.7,d=.5,h=.45,lid=True):
    for s in(-1,1): [k.box((0,s*d/2,h*(i+.5)/3),(w,.022,h/3-.008),'spar_wood') for i in range(3)]; [k.box((s*w/2,0,h*(i+.5)/3),(.022,d,h/3-.008),'spar_wood') for i in range(3)]; [k.box((t*w*.44,s*(d/2+.016),h/2),(.06,.014,h),'cask') for t in(-1,1)]
    k.box((0,0,.015),(w,d,.02),'cask')
    if lid: [k.box((0,-d/2+d*(i+.5)/4,h+.012),(w+.03,d/4-.01,.022),'spar_wood') for i in range(4)]
    else: k.ball((0,0,h*.62),(w*.45,d*.44,h*.3),'straw',12,7); k.box((w*.1,-d*.72,h*.42),(w,d,.022),'spar_wood',.1,Matrix.Rotation(1.15,3,'X'))
def sack(k,m='sack'): k.ball((0,0,.17),(U(.2,.25),U(.27,.34),.18),m,12,8); k.ball((0,.33,.2),(.05,.06,.05),m,8,5)
def basket(k,fill=None,r=.2,h=.22):
    k.lathe([(r*.8,0),(r,h),(r-.018,h),(r*.76,.02),(0,.02)],'wicker',n=16); [k.tube(ring(r*(.8+.2*q)+.004,h*q,16),.009,'wicker',5) for q in(.1,.35,.6,.98)]; k.tube([(r*math.cos(a),0,h+r*.8*math.sin(a)) for a in np.linspace(0,pi,10)],.011,'wicker',6)
    if fill: [k.ball((U(-.6,.6)*r,U(-.6,.6)*r,h*U(.7,1.02)),U(.035,.05)*(1.8 if fill=='cabbage' else 1),fill,8,6) for _ in range(9 if fill=='cabbage' else 20)]
def onions(k): k.rope([(0,0,.55),(0,0,0)],.007); [k.ball((.045*math.cos(i*2.2),.045*math.sin(i*2.2),.48-.03*i),.036,'onion',8,6) for i in range(16)]
def bench(k,L=1.6): k.box((0,0,.44),(L,.26,.045),'deck_plank'); [k.box((s*L*.38,0,.21),(.045,.22,.42),'deck_plank') for s in(-1,1)]
def stool(k): k.lathe([(.17,.42),(.175,.46),(0,.46)],'cask',n=14); [k.tube([(.1*math.cos(a),.1*math.sin(a),.43),(.17*math.cos(a),.17*math.sin(a),0)],.017,'cask',6) for a in(0,2.1,4.2)]
def saltbox(k): k.box((0,0,.17),(.3,.22,.34),'cask'); k.box((0,-.02,.36),(.34,.27,.03),'cask',0,Matrix.Rotation(.25,3,'X')); [k.box((0,0,z),(.31,.23,.025),'leather_black') for z in(.08,.26)]
def matchtub(k): tub(k,'sand',.2,.3); k.rope([(.2*math.cos(a)*(1+.0*a),.2*math.sin(a),.3+.004*a) for a in np.linspace(0,9,26)],.008,'boltrope')
def horn(k): k.tube([(-.13,0,.035),(-.03,.02,.035),(.07,.0,.045),(.13,-.05,.06)],[.035,.03,.018,.007],'horn',10); k.rope([(-.13,0,.05),(-.05,.12,.01),(.07,.12,.01),(.12,-.04,.05)],.004)
def wads(k,n=7): [k.lathe([(.06,0),(.072,.02),(.072,.07),(.06,.09),(0,.09)],'boltrope',(U(-.14,.14)+.0,U(-.1,.1),.085*(i//4)),(U(-.2,.2),U(-.2,.2),1),10) for i in range(n)]
def musket(k,L=1.4): k.tube([(0,.0,.42),(0,0,L)],.012,'steel',8); k.box((0,.012,.7),(.034,.03,.9),'mahogany'); k.box((0,.035,.16),(.036,.09,.32),'mahogany',0,Matrix.Rotation(.13,3,'X')); k.box((.024,.0,.42),(.012,.03,.1),'steel'); k.tube([(0,.03,.38),(0,.065,.36),(0,.065,.31),(0,.045,.29)],.004,'brass',4)
def musketrack(k,n=8): w=.13*n; [k.box((0,0,z),(w+.12,.1,.05),'hull_wood') for z in(.03,.95)]; [k.box((s*(w/2+.05),0,.5),(.05,.1,1.0),'hull_wood') for s in(-1,1)]; [musket(k.at((-w/2+.13*(i+.5),0,.05),0)) for i in range(n) if Q.random()<.88]
def cutlass(k): k.tube([(0,0,0),(.03,0,.36),(.0,0,.7)],[.014,.016,.004],'steel',4); k.tube([(0,0,0),(0,0,-.12)],.014,'felt_black',7); k.tube([(0,0,0),(0,.075,-.04),(0,.05,-.1),(0,0,-.12)],.008,'iron',5); k.lathe([(.05,-.003),(.05,.003)],'iron',n=10)
def cutlassrack(k,n=8): w=.14*n; k.box((0,0,.02),(w+.1,.12,.045),'hull_wood'); k.box((0,0,-.35),(w+.1,.08,.045),'hull_wood'); [cutlass(k.at((-w/2+.14*(i+.5),.0,.05),0,Matrix.Rotation(pi,3,'X'))) for i in range(n) if Q.random()<.9]
def pistol(k): k.tube([(0,0,.018),(.2,0,.018)],.011,'steel',7); k.box((.05,0,.01),(.24,.026,.018),'mahogany'); k.tube([(-.05,0,.014),(-.11,-.05,.014),(-.12,-.1,.014)],[.015,.014,.018],'mahogany',7); k.box((0,.016,.02),(.05,.008,.02),'steel')
def armschest(k):
    k.box((0,0,.2),(1.15,.55,.4),'chest_blue'); k.box((0,0,.39),(1.05,.45,.03),'void_black'); k.box((0,.29,.66),(1.18,.045,.56),'chest_blue',0,Matrix.Rotation(-.12,3,'X')); [k.box((s*.42,-.281,.2),(.05,.012,.4),'iron') for s in(-1,1)]
    [k.at((-.4+.13*i,-.02,.415),pi/2+U(-.1,.1)).tube([(-.2,0,.012),(.2,0,.03)],.012,'steel',5) for i in range(4)]; [pistol(k.at((.12+.1*i,.02,.41),pi/2+U(-.15,.15))) for i in range(4)]
def pikes(k,r,n=14,L=2.35):
    for i in range(n):
        if Q.random()<.12: continue
        a=2*pi*i/n; c,s=math.cos(a),math.sin(a); k.tube([(r*c,r*s,.05),((r-.07)*c,(r-.07)*s,L)],.017,'spar_wood',7); k.tube([((r-.07)*c,(r-.07)*s,L),((r-.072)*c,(r-.072)*s,L+.12),((r-.075)*c,(r-.075)*s,L+.3)],[.015,.022,.002],'steel',6)
    [k.tube(ring(r+.03-.03*z/L*2,z,20),.02,'iron',5) for z in(.35,1.55)]
def oars(k,n=5,L=4.2): [(k.tube([(-L/2,.11*i,.03+.02*(i%2)),(L*.28,.11*i,.03+.02*(i%2))],.027,'spar_wood',8),k.box((L*.39,.11*i,.03+.02*(i%2)),(L*.24,.1,.02),'spar_wood')) for i in range(n)]
def paintpots(k): [(k.lathe([(.06,0),(.062,.11),(.056,.11),(.055,.02),(0,.02)],'pewter',p,n=12),k.lathe([(0,.085),(.057,.085)],m,p,n=12)) for p,m in(((0,0,0),'trim_ochre'),((.16,.05,0),'black_paint'),((.05,.17,0),'port_red'))]; k.tube([(.03,.0,.09),(-.06,-.05,.2)],.008,'spar_wood',6); k.box((.25,-.08,.008),(.05,.035,.015),'trim_ochre',.4); k.tube([(.28,-.07,.012),(.42,-.01,.012)],.008,'spar_wood',6)
def saw(k): k.g.add([k.T(p) for p in((0,-.05,.004),(.6,-.025,.004),(.6,.03,.004),(0,.06,.004),(0,-.05,.007),(.6,-.025,.007),(.6,.03,.007),(0,.06,.007))],[(0,1,2,3),(7,6,5,4),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)],'steel'); k.tube([(.0,-.05,.012),(-.1,-.05,.012),(-.12,.02,.012),(-.02,.06,.012)],.016,'mahogany',6)
def plane_(k): k.box((0,0,.035),(.26,.065,.06),'cask'); k.box((.02,0,.09),(.05,.045,.008),'steel',0,Matrix.Rotation(-.8,3,'Y')); k.tube([(-.08,0,.06),(-.1,0,.11),(-.07,0,.13)],.012,'mahogany',6)
def mallet(k): k.tube([(-.2,0,.045),(.02,0,.045)],.014,'spar_wood',7); k.lathe([(.045,-.08),(.052,0),(.045,.08)],'cask',(.05,0,.05),(0,1,0),12)
def chisels(k): [(k.tube([(0,.05*i,.012),(.12,.05*i,.012)],.013,'cask',7),k.box((.19,.05*i,.012),(.14,.012+.004*i,.004),'steel')) for i in range(4)]
def shavings(k,n=22,r=.5):
    for _ in range(n): a,q=U(0,6.3),U(0,1)**.6*r; x,y,b=q*math.cos(a),q*math.sin(a),U(0,3); k.at((x,y,.004),b).shell([[(.02*math.cos(t)+.006*t,w,.022+.02*math.sin(t)) for w in(-.012,.012)] for t in np.linspace(0,U(4,8),9)],'shaving',(0,0,-.0015))
def workbench(k):
    k.box((0,0,.8),(1.9,.6,.08),'cask'); [k.box((a*.8,b*.22,.38),(.1,.1,.76),'hull_wood') for a in(-1,1) for b in(-1,1)]; k.box((0,0,.25),(1.7,.45,.03),'cask'); k.box((-.3,-.35,.72),(.34,.08,.2),'hull_wood')
    t=k.at((0,0,.84)); t.box((.1,.05,.035),(1.3,.14,.06),'spar_wood',.05); plane_(t.at((.35,.05,.065),.05)); saw(t.at((-.75,-.17,0),.1)); mallet(t.at((.62,-.17,0),.6)); chisels(t.at((.0,-.24,0),.1)); shavings(k.at((.2,-.5,0)),30,.6); shavings(t.at((.45,.1,0)),7,.22); crate(k.at((-.4,0,.27),.1),.5,.36,.24,False)
def hencoop(k,L=1.7):
    k.box((0,0,.06),(L,.6,.05),'cask'); k.box((0,0,.72),(L+.06,.68,.04),'cask'); [k.box((a*L/2,b*.28,.38),(.05,.05,.66),'cask') for a in(-1,1) for b in(-1,1)]; k.box((0,.29,.38),(L,.02,.62),'cask'); k.box((0,0,.38),(.03,.58,.62),'cask'); [k.box((-L/2+L*(i+.5)/19,-.29,.38),(.018,.018,.62),'spar_wood') for i in range(19)]; k.ball((0,0,.09),(L*.47,.26,.07),'straw',14,6); k.box((0,-.36,.12),(L*.8,.1,.05),'cask')
def grindstone(k): k.lathe([(.05,-.05),(.3,-.05),(.31,0),(.3,.05),(.05,.05)],'stone',(0,0,.62),(0,1,0),24); [k.beam_((s*.4,y,0),(0,y,.64)) for s in(-1,1) for y in(-.13,.13)]; k.tube([(0,-.2,.62),(0,.2,.62),(.0,.2,.62),(.14,.21,.72),(.14,.3,.72)],.014,'iron',6); k.box((0,0,.36),(.62,.2,.12),'cask')
K.beam_=lambda s,a,b,w=.06,h=.06,m='hull_wood':s.g.beam(s.T(a),s.T(b),w*s.s,h*s.s,m)
def ladles(k): [(k.tube([(x,0,0),(x,0,-.34)],.006,'iron',5),k.ball((x,.03,-.37),(.045,.045,.03),m,9,5)) for x,m in((0,'copper_old'),(.12,'iron'),(.25,'copper_old'),(.36,'pewter'))]
def flaglocker(k):
    cols=('flag_red','flag_blue','flag_yellow','linen'); w,h=2.4,.95; k.box((0,.18,h/2),(w,.03,h),'hull_wood'); [k.box((0,0,h*i/3+.015),(w,.38,.03),'hull_wood') for i in range(4)]; [k.box((-w/2+w*i/8,0,h/2),(.03,.38,h),'hull_wood') for i in range(9)]
    for i in range(8):
        for j in range(3):
            if Q.random()<.12: continue
            for q in range(Q.choice((2,3))): m=Q.choice(cols); x=-w/2+w*(i+.5)/8+(-.07+.07*q); k.tube([(x,.15,h*j/3+.085),(x+.01,-.19+U(-.05,.03),h*j/3+.085)],.045,m,9); k.lathe([(.047,0),(.047,.05)],Q.choice(cols),(x,-.1,h*j/3+.085),(0,1,0),9)
def flagspread(k,a='flag_blue',b='linen',w=1.5,l=1.1):
    f=lambda x,y:.02+.03*abs(math.sin(x*4.2+y*2))+.02*abs(math.sin(y*7-x));
    for i,m in enumerate((a,b,a)): k.shell([[(x,y,f(x,y)) for y in np.linspace(-l/2,l/2,12)] for x in np.linspace(-w/2+w*i/3,-w/2+w*(i+1)/3,7)],m)
def sewing(k): k.box((0,0,.008),(.09,.06,.012),'leather_black',.3); k.tube([(.09,.02,.006),(.19,.05,.006)],.0025,'steel',5); k.lathe([(.03,0),(.035,.03),(.03,.06),(0,.06)],'boltrope',(-.13,.05,0),n=10); k.ball((-.1,-.1,.02),(.03,.03,.02),'soap',7,5); k.box((.02,-.12,.01),(.16,.022,.012),'horn',-.5)
def washstand(k): k.box((0,0,.74),(.6,.42,.04),'mahogany'); [k.box((a*.26,b*.17,.36),(.04,.04,.72),'mahogany') for a in(-1,1) for b in(-1,1)]; k.box((0,0,.3),(.54,.36,.03),'mahogany'); k.lathe([(.08,.76),(.17,.82),(.18,.85),(.165,.85),(.07,.775),(0,.775)],'linen',(-.08,0,0),n=18); k.lathe([(0,.82),(.155,.825)],'water',(-.08,0,0),n=18); jug(k.at((0,0,.32)),'linen'); k.box((.2,.08,.775),(.07,.045,.025),'soap',.3); k.box((.2,-.08,.765),(.12,.015,.012),'horn',.2); rag(k.at((.22,-.0,.0),0) if 0 else k.at((.24,-.1,.76)),'linen',.07)
def shelfbooks(k,w=1.):
    k.box((0,0,0),(w,.2,.025),'mahogany'); k.box((0,-.1,.08),(w,.012,.015),'brass'); x=-w/2+.03
    while x<w/2-.08: t=U(.025,.05); h=U(.17,.24); k.box((x+t/2,0,.013+h/2),(t,.15,h),Q.choice(('book_brown','book_brown','book_red','book_green')),0,Matrix.Rotation(U(-.03,.03) if Q.random()<.85 else .2,3,'Y')); x+=t+.004
def hamroll(k,L=.95): k.tube([(t*L/2,.02*math.sin(t*3),.12) for t in(-1,-.93,-.7,-.3,0,.35,.7,.93,1)],[.03,.09,.12,.115,.125,.115,.12,.09,.03],'hammock',12); [k.rope(ring_x(t*L/2,.127,.12),.008) for t in(-.72,-.36,0,.36,.72)]
ring_x=lambda x,r,z:[(x,r*math.cos(a),z+r*math.sin(a)) for a in np.linspace(0,2*pi,11)]
def rammers(k,L=2.5): [(k.tube([(-L/2,q*.16,.05),(L/2,q*.16,.05)],.022,'spar_wood',7),k.lathe([(.05,-.12),(.062,-.1),(.062,.1),(.05,.12)],m,(L/2,q*.16,.062),(1,0,0),12)) for q,m in((0,'cask'),(1,'boltrope'))]; k.tube([(-L*.35,-.18,.035),(L*.2,-.2,.035)],[.045,.022],'spar_wood',8)
def supplies(g,x,y,zz,seed=0,z=None):
    """a heap of stores struck down for the moment: casks, crates, sacks, a basket and a bucket"""
    zf=lambda a,b:dz(a,zz,b) if z is None else z; s=1 if y>0 else -1; k=lambda a,b,h=0,r=0.:K(g,(x+a,y+s*b,zf(x+a,y+s*b)+h),r)
    if seed%3==0: crate(k(0,0),.72,.5,.46); crate(k(.05,.02,.49,.2),.55,.42,.34,False); [interior.cask(g,(x+.75+.02*q,y+s*(.0+.56*q),zf(x+.75,y)+.4),(0,0,1),.8,.26) for q in(0,1)]; sack(k(-.65,.1,0,.3)); lantern(k(.75,0,.81),0)
    elif seed%3==1: [sack(k(-.55+.5*q,.05*(q%2),0,.15*q)) for q in range(3)]; [sack(k(-.3+.5*q,.03,.27,1.4)) for q in range(2)]; basket(k(1.05,.1),'cabbage',.24); leather(k(1.1,.6)); tarhat(k(-.3,.0,.6))
    else: [interior.cask(g,(x+.62*q,y,zf(x,y)+.3),(0,1,0),.8,.29) for q in range(3)]; [interior.cask(g,(x+.31+.62*q,y,zf(x,y)+.82),(0,1,0),.8,.29) for q in range(2)]; crate(k(-.8,.05,0,.1),.6,.5,.4); coil(k(-.8,.05,.43),.2,5); mug(k(.0,-.5,0))
# ------------------------------------------------------------------ placing
def chairspot(x,y,a): R=rz(a); p=V((x,y,0))+R@V((-.27,0,0)); return p,a-pi/2
def chaircoat(g,x,y,zz,a,m='coat_blue',lace=False): p,b=chairspot(x,y,a); coat(K(g,(p.x,p.y,dz(x,zz,y)+1.07),b),m,.86,lace,1.22)
def messes(g):
    """each mess table told its own way"""
    for zz,top,ph,xs in((LGD,MGD,.5,PX(0,0,15)),(MGD,UGD,0,PX(.5,0,14))):
        for sd in(1,-1):
            for i,x in enumerate(xs[:-1]):
                xm=x+1.7; yb=float(yhalf(xm,zz))-.45
                if zz==MGD and(xm<-20 or abs(xm-3.0)<1.5) or yb<3.2: continue
                y=sd*(yb-1.15); z=dz(xm,zz,y); f=lambda dx,dy,a=0.:K(g,(xm+dx,y+dy,z+.742),a); fl=lambda dx,dy,a=0.:K(g,(xm+dx,sd*(yb-dy),dz(xm+dx,zz,yb-dy)),a)
                if zz==LGD or i%2==0:
                    s=(i*3+(sd>0)+(zz==MGD)*2)%6; [mug(f(U(-.2,.2),q+U(-.08,.08),U(0,6)),Q.choice(('pewter','horn','leather_black'))) for q in(-.55,-.2,.35)]; [spoon(f(U(-.22,.22),q,U(0,6))) for q in(-.72,-.05,.28)]
                    if s==0: breadbarge(f(.05,.02,.2)); cheese(f(.05,-.4)); [plate(f(q,r),'pewter','meat') for q,r in((-.18,-.42),(.18,.42))]
                    elif s==1: cards(f(0,.0)); jug(f(.18,-.35)); pipe(f(-.2,.25,1)); [k_.lathe([(.011,0),(.011,.003)],'copper_old',(U(-.08,.08),U(-.08,.08),0),n=8) for k_ in[f(-.05,-.25)] for _ in range(7)]
                    elif s==2: loaf(f(0,.05,.5),True); knife(f(.18,.12,2)); [bowl(f(q,r),'cask','soup') for q,r in((-.18,-.35),(.17,-.4),(-.16,.45))]
                    elif s==3: rag(f(0,-.1),'shirt_check',.24); sewing(f(.1,.25)); candlestick(f(-.18,.3),.06,'iron')
                    elif s==4: backgammon(f(0,0,.12)); bottle(f(.2,-.42),'glass_green'); biscuits(f(-.1,.45),5)
                    else: letter(f(-.08,.0,.3),rows=6); quill(f(.14,.12)); openbook(f(.03,-.42,1.5),'book_brown',.1,.15,8); candlestick(f(-.2,-.2),.04,'iron')
                    if i%3==0: tarhat(fl(-.55,1.6 if zz==LGD else 1.4).at((0,0,.44)))
                    if i%2: seabag(fl(-.9,.35)); shoes(fl(.55,2.2,U(0,6)))
                    if i%3==1: leather(fl(-.8,.3)); wads(fl(.5,.55))
                else:
                    j=(i//2+(sd>0))%5
                    if j==0: interior.sea_chest(g,xm,sd*(yb-.45),z,0,'chest_blue',.95); folded_cloth(fl(-.1,.45).at((0,0,.46))); tarhat(fl(.3,.42).at((0,0,.46))); seabag(fl(.85,.4))
                    elif j==1: tub(fl(-.3,.6),'water',.33,.34); rag(fl(-.05,.62).at((0,0,.34)),'shirt_white',.14); k_=fl(.4,.6); basket(k_); rag(k_.at((0,0,.17)),'shirt_check',.15); k_.at((-.4,-.45,0)).box((0,0,.02),(.09,.06,.035),'soap')
                    elif j==2: [sack(fl(q,.5,a),) for q,a in((-.5,.2),(0,-.1),(.5,.3))]; sack(fl(-.2,.5,1.4).at((0,0,.27))); basket(fl(.6,1.1),'onion')
                    elif j==3: saltbox(fl(-.5,.35)); matchtub(fl(.0,.45)); horn(fl(.0,.95,.5)); wads(fl(.5,.45),9); coil(fl(.3,1.15))
                    else: bench(fl(0,.7),1.5); fiddle(fl(.1,.7,.2).at((0,0,.465))); mug(fl(-.45,.68).at((0,0,.465))); shoes(fl(-.4,1.2,1.2)); pipe(fl(-.6,.7).at((0,0,.465)))
                if i%2==(sd>0): lantern(K(g,(xm-.9,y-sd*1.0,dz(xm,top,y)-.95)),.18)
    for zz,xs in((LGD,PX(0,0,15)),(MGD,PX(.5,0,14))):                                # a pair of fire buckets by every gun
        for x in xs:
            for sd in(1,-1): yb=float(yhalf(x,zz))-.62; yb>3 and [leather(K(g,(x+.92,sd*(yb-.34*q),dz(x,zz,yb)),U(0,6))) for q in range(1+(int(x*7)%2))]
    for n,(x,y,zz) in enumerate(((2.2,2.7,LGD),(-8.6,-2.5,LGD),(3.0,-2.6,MGD),(8.2,2.5,MGD),(-5.6,2.7,MGD),(-16.4,-2.7,MGD))): supplies(g,x,y,zz,n)
    # clothes and bags on the centre pillars
    n=0
    for zz,top in((LGD,MGD),(MGD,UGD),(UGD,QD)):
        for x in np.arange(-25.1,24,1.7):
            H=interior.HOLES.get(zz,[])
            if abs(x+3.1)<1.0 or abs(x-21.3)<1 or abs(x+19.6)<.8 or abs(x+12.4)<3.2 or abs(x-10)<3.2 or(zz==MGD and abs(x-16.9)<2.2) or any(a-.2<x<b+.2 for a,b,_ in H) or x<-18 or(top==QD and .6<x<XFC): continue
            n+=1; z=dz(x,zz)+1.62; a=(pi/2 if n%2 else -pi/2); k=K(g,(x,0,z),a-pi/2 if 0 else (0 if n%2 else pi)); k.tube([(0,.07,.0),(0,.17,.03)],.012,'hull_wood',6)
            if n%4==0: coat(k.at((0,.18,-.02)),Q.choice(('coat_blue','coat_red')),.9)
            elif n%4==1: seabag(k.at((0,.2,-.58))); tarhat(k.at((0,.12,.02),0,Matrix.Rotation(-.9,3,'X')))
            elif n%4==2: lantern(k.at((0,.17,-.36)),0)
            else: k.rope([(.09*math.cos(t)+.02*math.sin(3*t),.14+.03*math.sin(t*1.3),-.16+.2*math.sin(t)) for t in np.linspace(0,26,80)],.012); leather(k.at((0,.2,-.75)))
def upper_deck(g):
    """upper gun deck: gunner's gear, a sail being mended, the carpenter at work, arms"""
    for sd in(1,-1):
        for i,x in enumerate(PX(0,0,15)[:-1]):
            xm=x+1.7; yb=float(yhalf(xm,UGD))-.5
            if xm<-14.3 or yb<3: continue
            fl=lambda dx,dy,a=0.:K(g,(xm+dx,sd*(yb-dy),dz(xm+dx,UGD,yb-dy)),a if sd>0 else pi-a)
            [fl(0,.16+.12*q).at((0,0,1.35)).tube([(-1.2,0,0),(1.2,0,0)],(.02,.026)[q],'spar_wood',6) for q in(0,1)] if xm<0 or xm>13 else 0
            j=(i+(sd>0)*3)%6
            if 15<xm and sd<0: j=1                       # sick berth side stays quiet
            if j==0: saltbox(fl(-.6,.3)); leather(fl(-.2,.25)); leather(fl(.1,.28)); coil(fl(.55,.5),.26)
            elif j==1: tub(fl(.2,.4),'water',.27,.3); swab(fl(-.35,.35,0).at((0,0,0),0,lean(pi/2,.2)))
            elif j==2: wads(fl(-.5,.4),10); matchtub(fl(.1,.4)); horn(fl(.15,.9,1)); [k_.tube([(-.7,0,.035),(.7,0,.035)],[.04,.022],'spar_wood',8) for k_ in(fl(.0,1.2,.06),fl(.05,1.32,-.04))]
            elif j==3: interior.cask(g,(xm-.4,sd*(yb-.45),dz(xm,UGD,yb)+.45),(0,0,1),.9,.3); mug(fl(-.4,.45).at((0,0,.89)),'copper_old'); pail(fl(.25,.4),'water')
            elif j==4: crate(fl(-.3,.45,.1),lid=False); [block_(fl(.35+.2*q,.4+.15*(q%2),q),.2) for q in range(3)]; coil(fl(.4,1.0),.2,4)
            else: [K(g,fl(-.6+.5*q,.45).p,.1*q).box((0,0,.15),(.42,.34,.3),'cask') for q in range(2)]; paintpots(fl(.5,.5))
    z=lambda x,y:dz(x,UGD,y)
    k=flat(g,-.1,2.35,UGD,.15); canvas_heap(k,3.2,1.7,.26); K_=K(g,(-1.9,3.4,z(-1.9,3.4)),-.4); bench(K_,1.4); sewing(K_.at((.1,0,.465))); tarhat(K_.at((-.45,0,.465))); [K(g,(.9+.25*q,1.35,z(1,1.3)),.3*q).lathe([(.05,0),(.055,.16),(0,.16)],'boltrope',n=10) for q in range(2)]
    k=K(g,(-1.4,-3.5,z(-1.4,-3.5)),pi); workbench(k); K(g,(.3,-3.0,z(0,-3))).tube([(0,0,.05),(0,0,.05)],.01,'iron',4) if 0 else 0; grindstone(K(g,(-5.9,-3.3,z(-5.9,-3.3)),.3)); pail(K(g,(-5.3,-3.6,z(-5.3,-3.6))),'water')
    [K(g,(-11.8+.0*q,sd_*2.9,z(-11.8,2.9)),pi/2 if sd_>0 else -pi/2) and musketrack(K(g,(-13.95,sd_*3.0,z(-13.9,3)),pi/2 if 0 else -pi/2),8) for q,sd_ in enumerate((1,))]
    cutlassrack(K(g,(-14.4,-3.7,z(-14.4,-3.7)+1.45),-pi/2),9)
    pikes(K(g,(21.3,0,z(21.3,0)+.1)),.66,12,1.75)
    supplies(g,11.6,3.1,UGD,0); supplies(g,8.0,-2.9,UGD,1); supplies(g,-10.4,3.2,UGD,2); [hamroll(K(g,(-10.9+.29*(q%5)+.14*(q//5),-3.4,z(-10.4,-3.4)+.23*(q//5)),pi/2+U(-.05,.05))) for q in range(9)]
    # waist: casks and hand gear under the boats, a game left on a hatch cover
    for x,y in((3.0,-1.9),(3.6,-2.3),(8.9,2.0)): interior.cask(g,(x,y,z(x,y)+.46),(0,0,1),.92,.31)
    k=K(g,(5.2,-.4,z(5.2,0)+.235)); backgammon(k.at((0,0,0),.4)); mug(k.at((.45,.2,0))); tarhat(k.at((-.5,.3,0))); pipe(k.at((.3,-.35,0),.8)); coil(k.at((1.0,.4,0)),.28,6)
    k=K(g,(9.4,.2,z(9.4,0)+.235)); [block_(k.at((-.4+.3*q,.1*(q%2),0),q),.24) for q in range(3)]; k.tube([(.2,-.5,.02),(.6,-.4,.02)],[.022,.003],'steel',8); coil(k.at((.5,.35,0)),.25)
    for q in range(3): sack(K(g,(17.9+.55*q,3.0,z(18,3)),.2*q),'sack')
    hencoop(K(g,(17.6,1.85,z(17.6,2)),pi),1.6); basket(K(g,(16.4,2.3,z(16.4,2.3))),'cabbage',.24)
    broom(K(g,(15.05,1.2,z(15,1.2)),0,lean(0,.0)).at((0,0,0),0,lean(pi,.14)))
def cabins(g):
    """Nelson, Hardy, the officers"""
    z=lambda x,y,zz=UGD:dz(x,zz,y)
    t=K(g,(-26.9,1.6,z(-26.9,1.6)+.768)); letter(t.at((.05,.05,.012),.05)); letter(t.at((-.18,-.12,0),-.35),True); letter(t.at((-.32,.05,0),.5)); folded(t.at((.3,-.2,0),.7)); folded(t.at((.42,-.12,0),-.2)); quill(t.at((.24,.2,0))); specs(t.at((.18,-.12,.004),.4)); t.tube([(-.55,-.1,.01),(-.42,-.06,.01)],.008,'wax_red',8); pile(t.at((-.6,.22,0)),3); folded(K(g,(-26.2,.7,z(-26.2,.7)),.8)); letter(flat(g,-27.7,.8,UGD,1.9,.014))
    chaircoat(g,-26.9,.85,UGD,pi/2,'coat_blue',True)
    c=K(g,(-26.8,-1.7,z(-26.8,-1.7)+.758)); chart(c.at((.02,.03,0),.2),.88,.62); dividers(c.at((.1,-.1,.012),1.2)); rule(c.at((-.15,.14,.012),.5)); sextant(c.at((.38,-.32,0),.8)); wineglass(c.at((-.42,-.25,0))); decanter(c.at((-.47,.05,0)))
    for y in np.linspace(-3.6,3.6,8):                                               # on the stern lockers
        ye=float(yhalf(interior.core_xa(5.9)+.02,5.9))-.12; x=interior.core_xa(UGD+.5)+.68-.45*(1-min(1,abs(y)/ye)**2); k=K(g,(x,y,z(x,y)+.545),pi/2+U(-.3,.3)); q=int((y+3.6)/1.02)
        (lambda:telescope(k),lambda:rolled(k),lambda:pile(k,4),lambda:bicorne(k),lambda:(k.box((0,0,.06),(.45,.38,.12),'leather_red')),lambda:openbook(k,'book_red'),lambda:rolled(k,.6),lambda:folded_cloth(k,'coat_red'))[q%8]()
    chart(flat(g,-25.35,.25,UGD,.5,.014),1.15,.85); [pile(K(g,(-25.35+a,.25+b,z(-25.35,.25)+.03),a),2) for a,b in((-.5,.12),(.42,-.36))]; rolled(K(g,(-25.2,.95,z(-25.2,.95)+.01),.7),.8)
    k=K(g,(-24.6,-3.7,z(-24.6,-3.7))); k.lathe([(.15,0),(.19,.42),(.175,.42),(.14,.02),(0,.02)],'leather_red',n=16); [k.at((U(-.09,.09),U(-.09,.09),.03),0,Matrix.Rotation(-pi/2+U(-.13,.13),3,'Y')@Matrix.Rotation(U(-.12,.12),3,'Z')).tube([(0,0,0),(U(.65,.95),0,0)],.026,'chart',10) for _ in range(8)]
    k=K(g,(-18.93,-2.45,z(-19,-2.45)+1.28),pi); k.box((.012,0,0),(.012,.72,.55),'chart'); [k.tube([(.02,-.4,q),(.02,.4,q)],.018,'mahogany',8) for q in(-.28,.28)]; w_=k.at((.02,0,0),0,Matrix((V((0,1,0)),V((0,0,1)),V((1,0,0)))).transposed()); [w_.stroke([((lo+6.35)*.27,(la-36.2)*.22) for lo,la in c],.005) for c in COAST]
    k=K(g,(-24.35,-.6,z(-24.35,-.6)),0,lean(0,.13)); k.tube([(0,0,.02),(.0,.0,.78)],.013,'leather_black',8); k.lathe([(.012,.78),(.05,.8),(.012,.82)],'gold_leaf',n=12); k.tube([(0,0,.8),(0,0,.95)],.014,'linen',8); k.ball((0,0,.96),.022,'gold_leaf'); k.tube([(0,0,.82),(0,.07,.86),(0,.05,.95),(0,0,.96)],.006,'gold_leaf',5)
    for y,kd in((-3.3,0),(0,1),(3.3,0)): picture(K(g,(-18.95,y,z(-19,y)+1.3),pi),.72 if y==0 else .5,.55,kd)
    for i,y in enumerate((2.8,-2.8)):
        k=K(g,(-23.6,y,z(-23.6,2.8)+.945)); [decanter(k.at((-.1,q,0))) for q in(-.45,-.3)]; (fruit(k.at((0,.1,0))) if i else (k.lathe([(.08,0),(.17,.05),(.18,.13),(.1,.19),(.02,.21),(.025,.24),(0,.245)],'silver',(0,.1,0),n=20))); [wineglass(k.at((.12,q,0)),False) for q in(-.4,-.3,-.2)]; folded_cloth(k.at((0,.48,0),pi/2,None),'linen',1);
    t=K(g,(-21.5,0,z(-21.5,0)+.785)); decanter(t.at((.1,.1,0))); decanter(t.at((1.25,-.15,0))); loaf(t.at((-.1,-.12,0),.4),True); fruit(t.at((.45,.0,0))); [plate(t.at((-1.3+.7*q,s*.42,.012)),'silver','meat') for q,s in((0,1),(3,-1),(2,1))]; [rag(t.at((-1.1+.62*q,-.25*(-1)**q,.0)),'linen',.09) for q in range(5)]; [(knife(t.at((-1.24+.62*q+.16,s*.42,0),pi/2)),fork(t.at((-1.24+.62*q-.16,s*.42,0),pi/2))) for q in range(5) for s in(-1,1)]; chaircoat(g,-20.1,1.05,UGD,-pi/2,'coat_blue',True)
    washstand(K(g,(-15.3,-4.35,z(-15.3,-4.3)))); shoes(K(g,(-17.4,-2.8,z(-17.4,-2.8)),.3)); k=K(g,(-18.1,-2.8,z(-18.1,-2.8)+.46)); pile(k.at((-.2,0,0)),2); candlestick(k.at((.12,.05,0)),.08,'silver')
    # Hardy
    q=lambda x,y:dz(x,QD,y); t=K(g,(-26.6,0,q(-26.6,0)+.782)); chart(t.at((.05,.08,.002),.06),1.05,.7); openbook(t.at((.62,-.25,0),1.4),'book_red'); quill(t.at((.75,.12,0))); dividers(t.at((-.05,.0,.012),2)); rule(t.at((.22,.12,.012),-.4)); sextant(t.at((-.5,.28,.01),2.4)); telescope(t.at((-.1,-.42,0),.1),.55); mug(t.at((-.75,.12,0)))
    chaircoat(g,-25.2,0,QD,pi,'coat_blue',True); K(g,(-28,0,q(-28,0)+.49)) and bicorne(K(g,(-28,0,q(-28,0)+.49),.4)); t=K(g,(-21.6,3.2,q(-21.6,3.2)+.77)); loaf(t.at((.1,.05,0),.3),True); jug(t.at((-.35,.05,0)),'linen'); decanter(t.at((.5,.05,0))); [mug(t.at((a,b,0)),'silver') for a,b in((.3,-.2),(-.2,.2))]
    k=K(g,(-20.2,-3.4,q(-20.2,-3.4)+.46)); folded_cloth(k,'shirt_white',2); shoes(K(g,(-21.3,-2.5,q(-21,-2.5)),1.8)); shelfbooks(K(g,(-23.62,-2.9,q(-23.6,-2.9)+1.45),-pi/2 if 0 else pi/2),1.0)
    # wardroom
    m=lambda x,y:dz(x,MGD,y); t=K(g,(-24.2,0,m(-24.2,0)+.772)); [decanter(t.at((a,b,0))) for a,b in((-.2,.1),(.05,-.05),(1.9,.05))]; loaf(t.at((-1.9,0,0),.2),True); joint(t.at((-.65,0,.012),.2)); k=t.at((-.65,0,0)); plate(k,'pewter'); backgammon(t.at((2.12,.1,0),1.5)); cards(t.at((.62,.05,0))); [wineglass(t.at((-2+.7*q,-.18*(-1)**q,0)),q%2) for q in range(6)]; letter(t.at((1.5,-.35,.02),2.8)); specs(t.at((1.5,-.3,.03)))
    chaircoat(g,-26.2,.98,MGD,-pi/2,'coat_red'); chaircoat(g,-23.0,-.98,MGD,pi/2,'coat_blue'); bicorne(K(g,(-23.8,.98,m(-23.8,1)+.49),1.)); telescope(K(g,(-21.1,1.95,m(-21,2)),.4));
    for s in(-1,1):
        for i in range(3): x=-27+2.133*(i+.5); k=K(g,(x-.3,s*2.9,m(x,2.9)+.46)); (pile(k),candlestick(k.at((.25,.05,0)),.07)) if i%2 else (folded_cloth(k,'shirt_white',2),bicorne(k.at((0,0,.1)))); coat(K(g,(x+.55,s*2.62,m(x,2.6)+1.7),0 if s>0 else pi),('coat_blue','coat_red')[(i+s)%2],.9)
def galley_sick(g):
    m=lambda x,y:dz(x,MGD,y)
    for s in(-1,1):
        t=K(g,(19.4,s*3.1,m(19.4,3.1)+.775))
        if s<0: joint(t.at((.55,.2,0),.5)); t.box((.5,-.05,.01),(.5,.55,.02),'cask'); knife(t.at((.45,-.22,.02),.4)); t.box((.62,-.2,.04),(.18,.004,.09),'steel',.7); t.tube([(.68,-.13,.03),(.77,-.04,.03)],.013,'cask',6); [t.ball((-.1+.07*q,-.25,.035),.034,'onion') for q in range(4)]
        else: [loaf(t.at((-.4+.3*q,-.24,0),1.4+.1*q)) for q in range(4)]; t.ball((.6,.12,.05),(.16,.13,.05),'biscuit',12,6); t.tube([(.35,-.05,.03),(.75,-.2,.03)],[.025,.025],'cask',9); bowl(t.at((.3,.1,0)),'earthen','linen',.12)
        basket(K(g,(18.3,s*3.0,m(18.3,3))),'cabbage' if s>0 else 'onion',.24)
    [sack(K(g,(21.7-.1*q,-2.4-.55*q,m(21.7,-2.4)),.3*q)) for q in range(3)]; k=K(g,(15.1,1.9,m(15.1,1.9))); [k.tube([(-.4,.11*(i%4)+.055*(i//4),.06+.1*(i//4)),(.4,.11*(i%4)+.055*(i//4)+U(-.02,.02),.06+.1*(i//4))],.052,'hull_wood',8) for i in range(10)]
    k=K(g,(15.0,-1.8,m(15,-1.8))); tub(k,'coal',.28,.34); [k.ball((U(-.2,.2),U(-.2,.2),.3+U(0,.06)),U(.04,.07),'coal',7,5) for _ in range(16)]; k.tube([(.45,.1,.02),(.95,.35,.02)],.014,'spar_wood',6); k.box((1.05,.4,.025),(.24,.18,.012),'iron',.46)
    k=K(g,(18.25,0,m(18.2,0)+1.95),pi/2); k.tube([(-.75,0,.02),(.75,0,.02)],.013,'iron',6); ladles(k.at((-.6,0,0))); ladles(k.at((.15,0,0))); [k.rope([(q,0,.02),(q,0,.15)],.006) for q in(-.7,.7)]
    [onions(K(g,(20.6+.3*q,s*2.2,m(20.6,2.2)+1.15))) for q in range(3) for s in(-1,1)]; pail(K(g,(18.6,-1.2,m(18.6,-1.2))),'water'); stool(K(g,(18.9,1.7,m(18.9,1.7)))); rag(K(g,(18.9,1.7,m(18.9,1.7)+.46)),'linen',.14)
    # sick berth
    u=lambda x,y:dz(x,UGD,y)
    for i,x in enumerate((17.4,19.6,21.8)):
        k=K(g,(x+1.05,-2.75,u(x,-2.8)),.4*i); stool(k); t=k.at((0,0,.46)); (bowl(t,'pewter','soup'),spoon(t.at((.1,.05,0)))) if i==0 else openbook(t,'book_brown',.1,.15,8) if i==1 else (mug(t),bottle(t.at((.09,.05,0)),'glass_green',.7)); shoes(K(g,(x,-2.65,u(x,-2.7)),U(0,6)))
    k=K(g,(22.75,-2.2,u(22.7,-2.2))); [k.at((.12*q,0,0),0,lean(0,.16)).tube([(0,0,.02),(0,0,1.25)],.018,'spar_wood',7) or k.at((.12*q,0,0),0,lean(0,.16)).box((0,0,1.27),(.05,.26,.05),'cask') for q in(0,1)]; folded_cloth(K(g,(15.75,-3.0,u(15.7,-3))),'linen',5); folded_cloth(K(g,(15.75,-3.5,u(15.7,-3.5))),'blanket',4); pail(K(g,(18.6,-4.4,u(18.6,-4.4))),'water')
    t=K(g,(22.95,-3.0,u(23,-3)+1.86)); t.lathe([(.05,0),(.075,.09),(.065,.09),(.04,.02),(0,.02)],'stone',(0,-.4,0),n=14); t.tube([(.0,-.4,.03),(.05,-.36,.17)],.014,'stone',7); [bottle(t.at((U(-.05,.05),-.1+.13*q,0)),Q.choice(('glass_green','glass_clear','leather_black')),.8) for q in range(6)]
def orlop_hold(g):
    o=lambda x,y=0:dz(x,ORL,y); t=K(g,(-14.8,0,o(-14.8)+.782)); saw(t.at((-.2,.18,0),.1)); [t.at((.35+.05*q,-.1,0),pi/2).tube([(0,0,.008),(.22,0,.008)],[.008,.003],'silver',6) for q in range(5)]; bowl(t.at((-.7,-.15,0)),'pewter','wine',.13); [bottle(t.at((.75+.1*q,.22,0)),m_) for q,m_ in enumerate(('glass_green','leather_black'))]; [t.lathe([(.035,0),(.035,.07),(0,.07)],'linen',(-.35+.09*q,-.28,0),n=10) for q in range(4)]; t.rope(ring(.07,.01,14,.1,-.2),.009,'boltrope'); mug(t.at((.6,-.25,0)))
    tub(K(g,(-14.2,-1.0,o(-14,-1))),'sand',.24,.28); K(g,(-16.6,1.2,o(-16.6,1.2))) and pail(K(g,(-16.5,1.1,o(-16.5,1.1))),'water'); coat(K(g,(-10.72,-.55,o(-10.7)+1.55),pi/2),'linen',.9); stool(K(g,(-15.6,-1.1,o(-15.6,-1)),1)); folded_cloth(K(g,(-13.1,1.35,o(-13.1,1.3)+.905)),'linen',2)
    t=K(g,(-18.4,0,o(-18.4)+.772)); openbook(t.at((-.45,-.1,0),.3)); slate(t.at((.5,.12,0),.5)); sextant(t.at((.75,-.15,0),1)); quill(t.at((-.2,.22,0))); [mug(t.at((a,b,0))) for a,b in((.25,-.25),(-.8,.2))]; biscuits(t.at((.2,.24,0)),5); cards(t.at((-.0,-.2,0)),4); bicorne(K(g,(-18.9,.85,o(-18.9,.85)+.46),.5),False); coat(K(g,(-20.5,1.1,o(-20.5,1.1)+1.55),-pi/2),'coat_blue',.85); shoes(K(g,(-17.2,.9,o(-17.2,.9)),2))
    # purser's issue forward of the cockpit
    k=K(g,(-8.9 if 0 else -6.0,-3.4,o(-6,-3.4))); k.box((0,0,.8),(1.3,.6,.05),'deck_plank'); [k.box((a*.55,b*.22,.39),(.07,.07,.78),'hull_wood') for a in(-1,1) for b in(-1,1)]; t=k.at((0,0,.825)); openbook(t.at((-.35,.05,0),.1)); quill(t.at((-.05,.2,0))); t.lathe([(.07,0),(.02,.02),(.012,.4),(0,.41)],'brass',(.3,0,0),n=12); t.tube([(.08,0,.39),(.52,0,.39)],.007,'brass',6); [(t.lathe([(.075,.1),(.08,.115),(.0,.105)],'brass',(x_,0,0),n=14),[t.tube([(x_,0,.39),(x_+.07*math.cos(a),.07*math.sin(a),.115)],.0015,'brass',4) for a in(0,2.1,4.2)]) for x_ in(.08,.52)]; candlestick(t.at((-.0,-.2,0)),.05,'iron'); [t.lathe([(.02+.005*q,0),(.02+.005*q,.03+.01*q),(0,.03+.01*q)],'brass',(.55-.07*q,-.2,0),n=10) for q in range(4)]
    [sack(K(g,(-7.2+.5*(q%3),-4.7+.15*(q//3),o(-7,-4.7)+.27*(q//3)),.2*q)) for q in range(5)]; [crate(K(g,(x,y,o(x,y)+h),a),lid=l) for x,y,h,a,l in((-6.6,3.9,0,.1,True),(-5.7,4.0,0,-.1,True),(-6.2,3.9,.48,.25,True),(-4.8,3.7,0,.2,False))]; basket(K(g,(-4.2,-3.6,o(-4.2,-3.6))),'apple',.24)
    for x,s in((1.0,1),(9.9,-1)): lantern(K(g,(x,s*1.75,dz(x,LGD,1.7)-.85)),.15)
    [K(g,(5.4+.35*q,s*3.4,o(5.4,3.4)),pi/2+.05*q).tube([(-1.,0,.05),(1.,0,.05)],[.055,.035],'spar_wood',8) for q in range(4) for s in(1,)]; k=K(g,(5.6,-3.5,o(5.6,-3.5))); [k.lathe([(.05,-.3),(.13,-.2),(.14,.2),(.05,.3)],'rope_run' if 0 else 'boltrope',(.35*q,.1*(q%2),.15),(0,1,.1),12) for q in range(3)]
    paintpots(K(g,(16.6,.45,o(16.6,.5)))); [k_.box((0,0,.03),(.9,.2,.04),'spar_wood') for k_ in[K(g,(17.8,1.0,o(17.8,1)),.1)]]; mallet(K(g,(17.7,1.0,o(17.7,1)+.05),.6)); shavings(K(g,(18.2,1.4,o(18.2,1.4))),24,.5); coil(K(g,(18.6,-1.2,o(18.6,-1.2))),.28,8,.02)
    # hold: stores being broken out under the main hatch
    H=HOLD+.1; k=K(g,(5.4,-1.9,H)); [crate(K(g,(4.4+.8*(q%3),-2.2+.05*q,H+.47*(q//3)),U(-.12,.12)),lid=q!=4) for q in range(5)]; [sack(K(g,(4.3+.55*(q%4),2.3+.1*(q%2),H+.27*(q//4)),U(-.3,.3))) for q in range(7)]; interior.cask(g,(6.6,1.2,H+.42),(.95,.3,0),1.1,.38); tarhat(K(g,(4.5,-2.15,H+.95+.0))); lantern(K(g,(5.2,-2.1,H+.95)),0)
    zt=dz(5.6,ORL)+.2; q=(5.6,-.75,H+2.0); k=K(g,q); [hull.ROPES.line((5.6+a,-.75,H+2.55),(5.6,-.75,H+3.4),.014) for a in(-.4,.4)]; interior.cask(g,(5.6,-.75,H+2.3),(1,.0,0),1.05,.34); hull.ROPES.line((5.6,-.75,H+3.4),(5.6,-.75,dz(5.6,LGD)+.2),.018); block_(K(g,(5.6,-.75,H+3.35)),.26)
    k=K(g,(1.9 if 0 else -8.0,.3,H)); k.tube([(-.6,0,.05),(.5,.25,.05)],.017,'spar_wood',7); k.box((.68,.3,.06),(.34,.26,.02),'iron',.4); basket(K(g,(-7.0,-.6,H)),None,.26); [K(g,(-7.0,-.6,H+.12)).ball((U(-.15,.15),U(-.15,.15),U(0,.08)),U(.04,.07),'stone',7,5) for _ in range(12)]; coil(K(g,(14.2,1.3,H)),.3,7,.02)
def weather(g):
    """quarterdeck, poop, forecastle, gangways, boats and maintop"""
    q=lambda x,y=0:dz(x,QD,y); p=lambda x,y=0:dz(x,POOP,y); xb=XPOOP+3.5
    b=K(g,(xb,0,q(xb)+1.278)); sandglass(b.at((-.05,.18,0))); sandglass(b.at((.1,.3,0)),.6); slate(b.at((.05,-.1,0),1.5)); trumpet(b.at((.12,-.34,0),1.5) if 0 else b.at((-.18,0,0),1.6)); b.at((.27,-.75,0)) and telescope(b.at((.18,-.2,0),1.5),.5)
    # scrubbing left half done
    k=flat(g,-9.6,2.4,QD,0,.012); pail(k.at((-.6,.35,0)),'water'); pail(k.at((-.95,.1,0)),'sand'); [holystone(k.at((.2+.45*i,-.1+.25*(i%2),0),.3*i)) for i in range(4)]; swab(k.at((1.15,.3,0),0,Matrix.Rotation(1.47,3,'Y'))); rag(k.at((.8,-.45,.0)),'boltrope',.2); shoes(k.at((-1.7,-.2,0),.4))
    k=K(g,(-13.9,-2.9,q(-13.9,-2.9)),.3); k.tube([(-.4,0,.14),(.4,0,.14)],.02,'spar_wood',8); k.lathe([(.12,-.22),(.03,-.2),(.03,.2),(.12,.22)],'cask',(0,0,.14),(1,0,0),14); k.rope([(x,.055*math.cos(a),.14+.055*math.sin(a)) for x,a in zip(np.linspace(-.18,.18,90),np.linspace(0,95,90))],.008); k.rope([(.18,.05,.14),(.35,.2,.02),(.7,.25,.01),(.9,.5,.01)],.006); k.g.add([k.T(v) for v in((.85,.45,.012),(1.12,.5,.012),(.95,.72,.012),(.85,.45,.03),(1.12,.5,.03),(.95,.72,.03))],[(0,1,2),(5,4,3),(0,3,4,1),(1,4,5,2),(2,5,3,0)],'cask')
    armschest(K(g,(-11.6,-3.1,q(-11.6,-3.1)),pi)); pikes(K(g,(-3.1,0,q(-3.1)+.1)),.8,16);
    # skylight/hatch cover: chart board and a coat
    k=K(g,(-5.6,0,q(-5.6)+.235)); chart(k.at((0,.25,0),1.5),.75,.52); [k.ball(v,.035,'iron_gun',8,6) for v in((-.2,.6,.035),(.2,-.08,.035))]; telescope(k.at((.35,.4,0),1.2)); slate(k.at((-.4,-.35,0),.4)); bicorne(k.at((.2,-.55,0),.6))
    for x,y in((-1.2,.4),): k=K(g,(x,y,q(x)+.235)); k.tube([(-.3,-.6,.02),(.1,-.4,.02)],[.022,.003],'steel',8); k.rope([(-.4+.05*i,.1*math.sin(i*.9),.015+.01*(i%2)) for i in range(18)],.018); coil(k.at((0,-.2,0)),.22); mallet(k.at((.3,.25,0),2))
    for x,sd in((-15.0,1),(-12.4,1),(-7.0,-1),(-7.1,1),(-3.2,1),(-2.2,-1)): yb=float(yhalf(x,QD))-.75; leather(K(g,(x,sd*yb,q(x,yb)))); leather(K(g,(x+.32,sd*(yb+.04),q(x,yb))))
    swab(K(g,(XPOOP+.05,-2.2,q(-16.5,2.2)),0,lean(pi,.12))); broom(K(g,(XPOOP+.05,-2.5,q(-16.5,2.2)),0,lean(pi,.15)))
    # tools beside the upper guns, hammocks waiting to be stowed in the nettings
    for x in(-8.9,-5.5,14.9,18.3):
        for sd in(1,-1):
            f=lambda dx,dy,a=0.:K(g,(x+dx,sd*(float(yhalf(x+dx,QD))-dy),q(x+dx,5)),a); saltbox(f(1.0,.95)); matchtub(f(1.05,1.5)); wads(f(-.95,1.05),6); rammers(f(1.35 if x>0 else -1.3,2.2,pi/2+.05*sd),1.9); pail(f(-1.0,1.6),'water')
    for x,sd,n in((-3.4,1,6),(-11.0,1,5),(23.4,-1,4)): [hamroll(K(g,(x+.28*(i%4)+.14*(i//4),sd*(float(yhalf(x,QD))-1.35),q(x,5)+.22*(i//4)),pi/2+U(-.07,.07))) for i in range(n)]
    # poop: signal flags, coops, midshipman's glass
    flaglocker(K(g,(-30.2,0,p(-30.2)),pi/2)); flagspread(flat(g,-28.7,-.9,POOP,.3)); flagspread(flat(g,-28.6,.9,POOP,-.5),'flag_red','flag_yellow',1.2,.9); [K(g,(-27.6,.1+.3*i,p(-27.6)),.4*i).tube([(-.2,0,.06),(.2,0,.06)],.06,m_,10) for i,m_ in enumerate(('flag_yellow','flag_blue'))]; openbook(K(g,(-27.4,-.6,p(-27.4)),.8),'book_red'); telescope(K(g,(-27.5,-1.2,p(-27.5)),2))
    hencoop(K(g,(-21.9,2.4,p(-21.9,2.4)),0),1.8); hencoop(K(g,(-21.9,-2.4,p(-21.9,-2.4)),pi),1.8); basket(K(g,(-20.7,2.4,p(-20.7,2.4))),'cabbage'); pail(K(g,(-20.6,-2.3,p(-20.6,-2.3))),'water')
    k=K(g,(-24.6,1.75,p(-24.6,1.75))); bench(k.at((0,0,0)),1.3); tarhat(k.at((.3,0,.465))); mug(k.at((-.2,0,.465)))
    # forecastle: washing, ropework, breakers of water
    a,b_=V((14.0,1.75,q(14,1.75)+2.0)),V((20.0,1.45,q(20,1.45)+2.05)); hull.ROPES.line(a,b_,.008,'rope_run',.012); d=(b_-a); ang=math.atan2(d.y,d.x)
    for t,f,m_ in((.12,shirt,'shirt_white'),(.24,shirt,'shirt_check'),(.36,trousers,'trouser_duck'),(.47,shirt,'shirt_white'),(.60,trousers,'coat_blue'),(.72,shirt,'kerchief'),(.86,shirt,'shirt_white')): c=a.lerp(b_,t)-V((0,0,4*.012*d.length*t*(1-t))); f(K(g,c,ang),m_)
    g.tube([(14.0,1.75,q(14,1.75)),(14.0,1.75,q(14,1.75)+2.06)],.03,'spar_wood',8); tub(K(g,(15.6,2.9 if 0 else 2.55,q(15.6,2.5))),'water',.32,.33); basket(K(g,(16.4,2.5,q(16.4,2.5)))); rag(K(g,(16.4,2.5,q(16.4,2.5)+.16)),'shirt_white',.17)
    k=K(g,(15.2,0,q(15.2)+.235)); [block_(k.at((-.4+.25*i,.3-.2*(i%2),0),i),.2) for i in range(3)]; coil(k.at((.2,-.3,0)),.25,6); k.tube([(.4,.3,.02),(.1,.5,.02)],[.022,.003],'steel',8); mug(k.at((-.5,-.45,0)))
    k=K(g,(23.6,0,q(23.6)+.235)); coil(k.at((0,.2,0)),.3,7,.02); tarhat(k.at((.1,-.45,0))); sewing(k.at((-.25,-.35,0)))
    pikes(K(g,(21.3,0,q(21.3)+.1)),.72,12); [interior.cask(g,(18.7+.5*i,-1.6,q(18.7,1.6)+.27),(0,1,0),.6,.22) for i in range(3)]; paintpots(K(g,(20.0,-2.6,q(20,-2.6)))); canvas_heap(flat(g,24.3,1.4,QD,.5),1.7,1.0,.28)
    for x,sd in((14.0,-1),(16.6,-1),(20.4,1),(22.2,-1)): yb=float(yhalf(x,QD))-.75; leather(K(g,(x,sd*yb,q(x,yb))))
    supplies(g,23.0,2.9,QD,1); supplies(g,-19.0,3.2,POOP,0)
    # gangways
    for x,sd in((2.4,1),(5.0,-1),(8.4,1),(10.4,-1)): yb=float(yhalf(x,QD))-.62; coil(K(g,(x,sd*yb,q(x,yb))),.2,6)
    # boats: oars, breakers, bailers over the thwarts
    for L,H,x,y in((10.4,1.35,6.6,0.),(9.6,.95,7.1,2.75),(8.6,.95,6.8,-2.8)): z=dz(x,QD)+.04+H+.12; k=K(g,(x,y,z-.12)); oars(k.at((-.1,-.45,0)),5,L*.52); k.at((0,.35,0)).tube([(-L*.3,0,.03),(L*.3,0,.03)],[.04,.025],'spar_wood',8); interior.cask(g,(x-L*.22,y+.25,z+.02),(0,1,0),.45,.15); pail(k.at((L*.2,.2,0)))
    k=K(g,(-4.6,-1.9,26.12)); coil(k,.22); telescope(k.at((.1,.75,0),.5)); seabag(k.at((-.1,3.2,0)))
def build():
    Q.seed(2110); hull.ROPES.d if hasattr(hull.ROPES,'d') else 0; n=0
    for nm,f in(('Interior_things_messes',messes),('Interior_things_upper',upper_deck),('Interior_things_cabins',cabins),('Interior_things_galley',galley_sick),('Interior_things_below',orlop_hold),('Deck_things',weather)):
        g=Geo(nm); f(g); g.obj('Hull',35); n+=len(g.f); print('things',nm,len(g.f))
    print('built things',n)
