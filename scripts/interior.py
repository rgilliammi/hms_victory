"""Everything below and behind the visible decks: gun decks, cabins, orlop, hold.
Laid out after the surviving ship and her 1805 plans; positions follow the hull form in core.py."""
from core import *
import hull
from hull import LGD,MGD,UGD,QD,POOP,XPOOP,XQD,XFC,XBK,dz,_plate,cspline,PX
ORL=-1.75; HOLD=-6.15
R3=random.Random(1759); I3=Matrix.Identity(3); LAMPS=[]
AFT=(-9.3,-7.2,.9); FWD=(12.9,14.9,.9); MAINH=(4.0,7.2,1.2)
HOLES={UGD:[AFT,FWD],MGD:[AFT,FWD,MAINH],LGD:[AFT,FWD,MAINH],ORL:[AFT,FWD,MAINH],QD:[AFT]}
at=lambda x,y,z:mat4(I3,(x,y,z))
def deck(g,zz,x0,x1,holes=(),mat='deck_plank',inset=.33,dx=.42,cam=True):
    """planked deck fine enough to carry baked light, with real openings"""
    xs=set(np.round(np.linspace(x0,x1,int(abs(x1-x0)/dx)+1),3))
    for a,b,_ in holes: xs={x for x in xs if min(abs(x-a),abs(x-b))>.12}|{a,b}
    xs=sorted(float(x) for x in xs); T=[0,.25,.5,.7,.9,1.2]; n=13; P=[]
    for x in xs:
        yb=max(.05,float(yhalf(x,zz))-inset); k=min(1,yb*.6/1.2); row=[t*k for t in T]+[1.2*k+(yb-1.2*k)*j/n for j in range(1,n+1)]
        P.append([(x,s*y,dz(x,zz,y) if cam else float(zof(x,zz))) for s,y in [(-1,q) for q in row[:0:-1]]+[(1,q) for q in row]])
    a,b=len(P),len(P[0]); fs=[]
    for i in range(a-1):
        xm=(xs[i]+xs[i+1])/2
        for j in range(b-1):
            ym=abs(P[i][j][1]+P[i][j+1][1])/2
            if any(h0<xm<h1 and ym<hy for h0,h1,hy in holes): continue
            fs.append((i*b+j,(i+1)*b+j,(i+1)*b+j+1,i*b+j+1)[::-1])
    g.add([p for r in P for p in r],fs,mat)
    for h0,h1,hy in holes:                                                   # coamings
        z=dz((h0+h1)/2,zz)+.02
        for s in(-1,1): g.box(((h0+h1)/2,s*(hy+.07),z),(h1-h0+.28,.14,.36),'hull_wood')
        for x in(h0-.07,h1+.07): g.box((x,0,z),(.14,2*hy,.36),'hull_wood')
def beams(g,zz,x0,x1,step=1.7,holes=(),mat='limewash',knees=True,h=.26):
    n=int((x1-x0)/step)
    for i in range(n+1):
        x=x0+(x1-x0)*i/n; yb=float(yhalf(x,zz))-.36
        if yb<.6: continue
        cut=[hy for a,b,hy in holes if a-.1<x<b+.1]; segs=[(-yb,yb)] if not cut else [(-yb,-cut[0]-.1),(cut[0]+.1,yb)]
        for a,b in segs: g.rail([(x,y,dz(x,zz,y)-.05-h/2) for y in np.linspace(a,b,7)],.3,h,mat)
        if knees:
            for s in(-1,1):
                z=dz(x,zz,yb)-.1-h; y2=float(yhalf(x,zz-1.0))-.38
                g.add([(x+q,s*yy,zz_) for q in(-.09,.09) for yy,zz_ in((yb,z+.06),(yb-1.0,z+.02),(yb-.45,z-.2),(y2,z-.95))],[(0,1,2,3),(7,6,5,4),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)],mat)
def pillar(g,x,y,z0,z1,mat='trim_ochre',r=.075): g.lathe([(r*1.5,0),(r*1.5,.16),(r*.95,.24),(r*1.12,.5),(r,1.0),(r*.8,z1-z0-.35),(r*1.3,z1-z0-.2),(r*1.3,z1-z0)],mat,at(x,y,z0),10)
def stairs(g,h,lo,hi,down=1):
    """companion ladder in hatch h from deck lo up to deck hi"""
    a,b,hy=h; w=2*hy-.35; xl,xh=(a+.15,b-.05) if down>0 else (b-.15,a+.05); z0,z1=dz(xl,lo) if lo>HOLD else HOLD,dz(xh,hi); n=max(7,int((z1-z0)/.25))
    hull.ladder(g,(xl,0,z0),(xh,0,z1),w,n)
    for s in(-1,1):
        for x in(a-.07,b+.07): g.tube([(x,s*(hy+.07),z1),(x,s*(hy+.07),z1+.95)],.028,'iron',6)
        q=.95; hull.ROPES.line((a-.07,s*(hy+.07),z1+.9),(b+.07,s*(hy+.07),z1+.9),.018,'rope_run',.03)
def bulkhead(g,x,zz,top,y0=None,y1=None,doors=(0,),mat='limewash',frame_m='trim_ochre',glaze=False,skip=None):
    """panelled partition across the ship, doors as open gaps"""
    yb=float(min(yhalf(x,zz+.3),yhalf(x,top-.2)))-.42; a=-yb if y0 is None else y0; b=yb if y1 is None else y1; n=max(2,int(round((b-a)/.95))); w=(b-a)/n
    for i in range(n):
        yc=a+w*(i+.5); z0=dz(x,zz,yc); z1=dz(x,top,yc)-.05; h=z1-z0
        if x == -24.1 and abs(yc) > 1.84: continue  # upper battery recoil
        if any(abs(yc-d)<w*.55 for d in doors):
            g.box((x,yc,z1-.14),(.09,w,.28),mat); [g.box((x,yc+s*(w/2-.05),z0+h/2),(.13,.1,h),frame_m) for s in(-1,1)]; continue
        if glaze:
            g.box((x,yc,z0+.45),(.07,w,.9),mat); g.box((x,yc,z1-.18),(.07,w,.36),mat)
            for k in range(1,4): g.box((x,yc-w/2+w*k/4,z0+h/2),(.03,.03,h-.9),'sash')
            for k in range(1,4): g.box((x,yc,z0+.9+(h-1.26)*k/4),(.03,w,.03),'sash')
        else: g.box((x,yc,z0+h/2),(.07,w,h),mat)
        for zq,hq in((z0+.05,.1),(z0+.9,.07),(z1-.04,.08)): g.box((x,yc,zq),(.11,w,hq),frame_m)
        g.box((x,yc+w/2,z0+h/2),(.12,.08,h),frame_m)
def longwall(g,y,zz,top,x0,x1,mat='limewash',gap=None):
    n=max(1,int((x1-x0)/1.0))
    for i in range(n):
        xc=x0+(x1-x0)*(i+.5)/n; w=(x1-x0)/n
        if gap and abs(xc-gap)<w*.55: continue
        z0,z1=dz(xc,zz,y),dz(xc,top,y)-.05; g.box((xc,y,(z0+z1)/2),(w,.06,z1-z0),mat); g.box((xc+w/2,y,(z0+z1)/2),(.08,.11,z1-z0),'trim_ochre'); g.box((xc,y,z0+.9),(w,.1,.06),'trim_ochre')
def cask(g,p,ax,L=1.0,r=.36,n=14):
    ax=V(ax).normalized(); M=mat4(zframe(ax),V(p)); q=[(0,-L/2+.03),(r*.8,-L/2+.03),(r*.82,-L/2),(r*.95,-L/4),(r,0),(r*.95,L/4),(r*.82,L/2),(r*.8,L/2-.03),(0,L/2-.03)]; g.lathe(q,'cask',M,n)
    for t in(-.42,-.25,.25,.42): rr=r*(1.0-.17*(abs(t)*2)**2.0); g.lathe([(rr+.008,L*t-.022),(rr+.012,L*t+.022)],'iron',M,n)
def lamp(g,x,y,z,big=1.):
    s=big; M=at(x,y,z); g.lathe([(.075*s,0),(.08*s,.03*s),(.075*s,.05*s)],'brass',M,10); g.lathe([(.07*s,.25*s),(.08*s,.27*s),(.03*s,.36*s),(.012*s,.4*s)],'brass',M,10); g.lathe([(.062*s,.05*s),(.062*s,.25*s)],'lantern_glass',M,10)
    for k in range(4): a=k*math.pi/2; g.tube([(x+.07*s*math.cos(a),y+.07*s*math.sin(a),z+.04*s),(x+.07*s*math.cos(a),y+.07*s*math.sin(a),z+.26*s)],.006*s,'brass',5)
    g.lathe([(.016*s,.05*s),(.016*s,.13*s)],'candle',M,8); g.lathe([(.004,.13*s),(.013*s,.155*s),(.003,.2*s)],'flame',M,8); g.tube([(x,y,z+.4*s),(x,y,z+.62*s)],.006,'iron',5); LAMPS.append((x,y,z+.16*s))
def table(g,x,y,zz,lx,ly,mat='mahogany',h=.74,cloth=None):
    z=dz(x,zz,y); g.box((x,y,z+h),(lx,ly,.045),mat); g.box((x,y,z+h-.07),(lx*.9,ly*.86,.09),mat)
    for a in(-1,1):
        for b in(-1,1): g.lathe([(.03,0),(.05,.05),(.03,.12),(.045,.4),(.035,h-.06)],mat,at(x+a*lx*.43,y+b*ly*.4,z),8)
    if cloth: g.box((x,y,z+h+.026),(lx*.985,ly*.985,.012),cloth)
    return z+h+.03
def chair(g,x,y,zz,a=0.,seat='leather_black',mat='mahogany'):
    z=dz(x,zz,y); R=Matrix.Rotation(a,3,'Z'); T=lambda *p:V((x,y,z))+R@V(p); g.box(T(0,0,.45),(.46,.46,.07),seat,R)
    for u in(-.2,.2):
        for v in(-.2,.2): g.tube([T(u,v,0),T(u,v,.44)],.02,mat,6)
        g.tube([T(-.2,u,.44),T(-.26,u,.95)],.022,mat,6)
    for h in(.62,.78,.93): g.box(T(-.215-.055*(h-.44)*2,0,h),(.025,.42,.07),mat,R)
def sea_chest(g,x,y,z,a=0.,mat='chest_blue',L=.95):
    R=Matrix.Rotation(a,3,'Z'); g.box((x,y,z+.2),(L,.45,.4),mat,R); g.box((x,y,z+.43),(L+.04,.49,.06),mat,R); [g.box(V((x,y,z+.25))+R@V((s*(L/2+.02),0,0)),(.03,.16,.05),'iron',R) for s in(-1,1)]
def hammock(g,x,y,z,L=2.7,sag=.42,full=True):
    """slung fore and aft from the beams, clews spread by nettles"""
    P=[]; n=12; m=8; j=R3.uniform(-.04,.04)
    for i in range(n+1):
        t=-1+2*i/n; w=.33*(1-abs(t)**3.5*.85); r=[]
        for k in range(m+1): u=-1+2*k/m; r.append((x+t*L*.36,y+j+u*w,z-.33-sag*(1-t*t)*.55+(.20 if full else .1)*u*u*(1-.5*t*t)))
        P.append(r)
    g.grid(P,'hammock_cloth')
    if full: g.grid([[(a,b*.9+y*.1,c+.10*(1-(q/4-1)**2)+.012) for q,(a,b,c) in enumerate(r)] for r in P[1:-1]],R3.choice(('blanket','blanket','hammock_cloth')))
    for s,r in((-1,P[0]),(1,P[-1])):
        for p in r[::2]: hull.ROPES.line(p,(x+s*L*.5,y+j,z),.006,'rope_run')
def capstan(g,x,z,h=1.25,bars=True,drum=.42):
    g.lathe([(drum*1.35,0),(drum*1.35,.1),(drum*.95,.14),(drum*.8,h*.45),(drum*.92,h*.7),(drum*1.5,h*.72),(drum*1.55,h*.98),(drum*1.4,h),(0,h)],'mahogany',at(x,0,z),24)
    for k in range(8): a=k*math.pi/4+.2; R=Matrix.Rotation(a,3,'Z'); g.box(V((x,0,z+h*.42))+R@V((drum*.93,0,0)),(.16,.1,h*.56),'hull_wood',R)
    for k in range(12):
        a=k*math.pi/6; R=Matrix.Rotation(a,3,'Z'); g.box(V((x,0,z+h*.85))+R@V((drum*1.51,0,0)),(.03,.1,.1),'void_black',R)
        if bars: g.beam(V((x,0,z+h*.85))+R@V((drum*1.2,0,0)),V((x,0,z+h*.85))+R@V((3.0,0,0)),.085,.085,'spar_wood')
def capstans(g):
    c=Geo('Capstan_main'); capstan(c,-12.4,dz(-12.4,MGD)); c.obj('Hull',35); capstan(g,-12.4,dz(-12.4,LGD),1.2,False); g.tube([(-12.4,0,dz(-12.4,LGD)),(-12.4,0,dz(-12.4,MGD))],.2,'hull_wood',12)
    c=Geo('Capstan_fore'); capstan(c,10.0,dz(10,MGD)); c.obj('Hull',35); capstan(g,10.0,dz(10,LGD),1.2,False); g.tube([(10,0,dz(10,LGD)),(10,0,dz(10,MGD))],.2,'hull_wood',12)
def masts_below(g):
    for x,r,k,z1 in((21.3,.46,0,7.9),(-3.1,.5,math.tan(math.radians(1.2)),7.4),(-19.6,.34,math.tan(math.radians(2.4)),9.6)):
        z0=-6.6 if x>-10 else dz(-19.6,ORL); zd=z1; p=lambda z:(x-k*(z-zd),0,z); g.tube([p(z) for z in np.linspace(z0,z1-.2,14)],r,'mast_ochre',24)
        for zz in(ORL,LGD,MGD,UGD): g.lathe([(r+.24,-.02),(r+.2,.12),(r+.03,.16)],'hull_wood',at(p(dz(x,zz))[0],0,dz(x,zz)),18)
        if x>-10: g.box((x,0,-6.75),(1.6,1.3,.7),'hull_wood')
def gundeck_gear(g):
    """mess tables, benches, hammocks, shot racks, rammers and buckets between the guns"""
    for zz,top,ph,xs in((LGD,MGD,.5,PX(0,0,15)),(MGD,UGD,0,PX(.5,0,14))):
        for sd in(1,-1):
            for i,x in enumerate(xs[:-1]):
                xm=x+1.7; yb=float(yhalf(xm,zz))-.45
                if zz==MGD and(xm<-20 or abs(xm-3.0)<1.5): continue
                if yb<3.2: continue
                if zz==LGD or i%2==0:                                   # table hung from the beams, benches, mess kids
                    y=sd*(yb-1.15); z=dz(xm,zz,y); g.box((xm,y,z+.72),(.62,2.0,.04),'deck_plank')
                    for s in(-1,1): hull.ROPES.line((xm+s*.25,y-sd*.9,z+.73),(xm+s*.12,y-sd*.9,dz(xm,top,y)-.2),.009,'rope_run')
                    for s in(-1,1): g.box((xm+s*.55,y,z+.42),(.24,1.8,.04),'deck_plank'); [g.box((xm+s*.55,y+q,z+.2),(.2,.04,.4),'deck_plank') for q in(-.7,.7)]
                    for k in range(5): q=y-sd*(-.75+.36*k); g.lathe([(.05,0),(.11,.02),(.105,.012),(0,.008)],'pewter',at(xm+.16*(-1)**k,q,z+.742),10)
                    g.lathe([(.12,0),(.14,.2),(.13,.2),(.11,.02),(0,.02)],'cask',at(xm,y+sd*.6,z+.742),12); g.lathe([(.045,0),(.05,.13),(.042,.13),(.04,.02),(0,.02)],'leather_black',at(xm-.15,y,z+.742),8)
                P,_=hp(xm,zz+1.25,-.52,sd); z=dz(xm,top,P.y)-.42
                for k in range(3): hull.ROPES and g.tube([(xm-1.3,P.y-sd*(.9+.12*k),z),(xm+1.3,P.y-sd*(.9+.12*k),z)],(.02,.028,.02)[k],'spar_wood',6); g.ball((xm+1.2,P.y-sd*(.9+.12*k),z),(.16,.085,.085),'hammock_cloth' if k==1 else 'spar_wood',8,6)
                for k in range(6): g.ball((xm-.42+.17*k,sd*(yb-.12),dz(xm,zz,yb)+.12),.078,'iron_gun',8,6)
                g.lathe([(.1,0),(.13,.28),(.12,.28),(.095,.02),(0,.02)],'bucket',at(xm+.75,sd*(yb-.35),dz(xm,zz,yb)),10)
        # hammocks slung in ranks amidships of the guns, the watch below asleep in none of them
    for zz,top in((LGD,MGD),(MGD,UGD)):
        for x in np.arange(-17.4,18.5,2.95):
            for y in(-3.3,-2.6,-1.9,1.9,2.6,3.3):
                if R3.random()<(.5 if zz==LGD else .72) or any(a-1.2<x<b+1.2 for a,b,_ in(AFT,FWD)) and abs(y)<2.2 or abs(x+12.4)<3.6 or abs(x-10)<3.6 or zz==MGD and x>15: continue
                hammock(g,x,y,dz(x,top,y)-.36,full=R3.random()<.6)
def lgd(g):
    z=lambda x,y=0:dz(x,LGD,y); g.tube([(-28.2,0,z(-27)+1.72),(-19.9,0,z(-21)+1.72)],[.2,.13],'hull_wood',12); T=[(-20.6+.9*(1-(y/3.4)**2)-1.0,y,z(-21,y)+1.98) for y in np.linspace(-3.4,3.4,15)]; g.rail(T,.24,.16,'hull_wood')     # tiller and sweep
    for s in(-1,1): hull.ROPES.add([(-20.0,0,z(-20)+1.72),(-20.4,s*3.6,z(-20.4)+1.72),(-15.1,s*3.4,z(-15)+1.98),(-15.1,s*.4,z(-15)+1.95),(-15.1,s*.12,dz(-15.1,MGD))],.028,'rope_run')
    bulkhead(g,-20.9,LGD,MGD,doors=(-2.2,2.2),mat='canvas_screen')
    for s in(-1,1):
        for k in range(3): sea_chest(g,-22.2-1.1*k,s*1.5,z(-23),0,R3.choice(('chest_blue','hull_wood')))
        cot(g,-23.4,s*2.7,LGD)
    # riding bitts, cables running aft to the main hatch
    for x in(16.6,18.8):
        for s in(-1,1): g.box((x,s*1.2,z(x)+.55),(.42,.42,1.5),'hull_wood')
        g.box((x-.3,0,z(x)+.85),(.34,3.9,.36),'hull_wood')
    for s in(-1,1):
        q=[(26.0,s*1.55,z(26)+1.45),(24.6,s*1.4,z(24)+.55),(21.6,s*1.55,z(21)+.2),(19.3,s*1.5,z(19)+.7),(18.8,s*1.55,z(18)+1.1),(18.0,s*1.5,z(18)+.6),(16.9,s*1.55,z(17)+.95),(16.0,s*1.5,z(16)+.4),(13.6,s*1.7,z(13)+.16),(9.6,s*1.6,z(9)+.16),(7.4,s*1.0,z(7)+.18),(6.9,s*.8,z(7)-.7),(6.75,s*1.0,dz(7,ORL)+1.75),(7.2,s*1.8,dz(7,ORL)+1.36),(8.2,s*2.5,dz(8,ORL)+1.24),(9.0,s*2.45,dz(9,ORL)+1.2)]; hull.ROPES.add(cspline(q,6),.1,'rope_cable')
    # manger
    x=23.4; yb=float(yhalf(x,LGD+.4))-.42; g.box((x,0,z(x)+.5),(.14,2*yb,1.0),'hull_wood'); [g.box((x,y,z(x)+.5),(.22,.2,1.1),'trim_ochre') for y in np.linspace(-yb,yb,6)]; g.ball((24.4,0,z(24)+.05),(.8,1.9,.12),'straw',14,8)
    # chain pumps and elm-tree pumps round the mainmast
    for s in(-1,1):
        for dx in(-1.35,1.25): g.box((-3.1+dx,s*.85,z(-3)+.55),(.5,.42,1.1),'hull_wood'); g.tube([(-3.1+dx,s*.85,z(-3)+1.1),(-3.1+dx,s*.85,z(-3)+1.4)],.05,'iron',8)
        g.tube([(-6.4,s*.85,z(-4)+1.3),(.6,s*.85,z(-3)+1.3)],.035,'iron',8)
        for dx in(-1.35,1.25): g.tube([(-3.1+dx+.33*0+.3*math.cos(a),s*.85,z(-3)+1.3+.3*math.sin(a)) for a in np.linspace(0,2*math.pi,15)],.022,'iron',6,False)
        for x in(-5.6,-.3): g.tube([(x,s*.85,z(-3)+1.3),(x+.0,s*.85,z(-3)+1.55),(x+.5,s*.85,z(-3)+1.55)],.03,'iron',6)
        g.tube([(-1.0,s*1.6,z(-1)),(-1.0,s*1.6,z(-1)+1.15)],.13,'hull_wood',12); g.beam((-1.3,s*1.6,z(-1)+1.1),(-.1,s*1.6,z(-1)+1.45),.05,.07,'iron')
    for x,y in((-18,0),(-14.6,-1.6),(-5.6,1.7),(1.6,0),(8.4,-1.4),(12,1.6),(17.6,0),(22.2,1)): lamp(g,x,y,dz(x,MGD,y)-.85)
def cot(g,x,y,zz,mat='chintz',L=1.9):
    z=dz(x,zz,y)+.62; g.box((x,y,z),(L,.72,.34),'hammock_cloth'); g.box((x,y,z+.18),(L*.97,.68,.06),mat); g.box((x+L*.38,y,z+.23),(.34,.52,.1),'linen')
    for s in(-1,1):
        for q in(-.3,0,.3): hull.ROPES.line((x+s*L*.5,y+q,z+.17),(x+s*(L*.5+.12),y,z+1.15),.007,'rope_run')
def cabin_row(g,x0,x1,zz,top,s,yi,n):
    """officers' cabins along the side with bunk, chest and washstand"""
    longwall(g,s*yi,zz,top,x0,x1); w=(x1-x0)/n
    for i in range(n+1):
        x=x0+w*i; yb=float(yhalf(x,zz+.8))-.42; bulkhead(g,x,zz,top,*(sorted((s*yi,s*yb))),doors=())
    for i in range(n): x=x0+w*(i+.5); yb=float(yhalf(x,zz+.6))-.6; cot(g,x,s*(yb-.35),zz,R3.choice(('chintz','blanket'))); sea_chest(g,x-.3,s*(yi+.4),dz(x,zz,yi),0,'mahogany',.8)
def stern_inside(g,z0,z1,n=9):
    """the cabin side of a tier of stern windows: glazing full of sky, lockers under"""
    ye=float(yhalf(core_xa(z0)+.02,z0))-.12; sp=2*ye/n
    for i in range(n):
        y=-ye+sp*(i+.5); P,nn,ty,tz=hull.stern_pt(y,(z0+z1)/2,-.26); ty=ty if ty.y>0 else -ty; X=ty.cross(tz); R=Matrix((ty,tz,X)).transposed(); w,h=sp*.7,(z1-z0)*.88; o=1 if X.x>0 else -1
        def b(cx,cy,sx,sy,sz,m,c=0): g.box(P+R@V((cx,cy,o*c)),(sx,sy,sz),m,R)
        b(0,0,w,h,.015,'sky_pane'); b(0,h/2+.28,sp*1.02,.5,.1,'limewash',.02); b(0,-h/2-.3,sp*1.02,.55,.1,'limewash',.02)
        for s in(-1,1): b(s*sp*.45,0,sp*.16,h+.1,.1,'limewash',.02); b(s*w/2,0,.06,h,.09,'trim_ochre',.06)
        for k in range(1,3): b(-w/2+w*k/3,0,.024,h,.04,'sash',.03)
        for k in range(1,4): b(0,-h/2+h*k/4,w,.024,.04,'sash',.03)
        for s in(-1,1): b(0,s*(h/2+.03),w+.12,.07,.12,'trim_ochre',.07)
    return ye
core_xa=lambda z:float(__import__('core')._xa(z))
def lockers(g,zz,ye,mat='leather_green'):
    for i in range(9):
        y=-ye+.3+(2*ye-.6)*(i+.5)/9; x=core_xa(zz+.5)+.62-.45*(1-min(1,abs(y)/ye)**2); z=dz(x,zz,y); w=(2*ye-.6)/9; g.box((x,y,z+.22),(.55,w*.98,.44),'limewash'); g.box((x+.29,y,z+.22),(.03,w*.8,.3),'trim_ochre'); g.box((x,y,z+.49),(.56,w*.97,.1),mat)
def checker(g,zz,x0,x1,s=.62):
    """painted canvas floorcloth, black and white squares"""
    nx=int((x1-x0)/s)
    for i in range(nx):
        x=x0+s*(i+.5); yb=float(min(yhalf(x-s/2,zz),yhalf(x+s/2,zz)))-.5; m=int(yb/s)
        for j in range(-m,m): y=s*(j+.5); g.add([(x+a*s/2,y+b*s/2,dz(x+a*s/2,zz,y+b*s/2)+.012) for a,b in((-1,-1),(1,-1),(1,1),(-1,1))],[(0,1,2,3)],'floor_dark' if (i+j)%2 else 'floor_light')
def plates(g,x,y,z,n,L,ax='x',w=.42):
    for i in range(n):
        t=-L/2+L*(i+.5)/n
        for s in(-1,1): p=(x+t,y+s*w,z) if ax=='x' else (x+s*w,y+t,z); g.lathe([(.07,0),(.125,.018),(.115,.012),(0,.006)],'silver',at(*p),12); q=(p[0]+.08,p[1]-s*.16,z) if ax=='x' else (p[0]-s*.16,p[1]+.08,z); g.lathe([(.03,0),(.006,.012),(.006,.07),(.034,.11),(.03,.17),(.027,.17),(0,.1)],'glass_clear',at(*q),8)
def candelabrum(g,x,y,z):
    g.lathe([(.08,0),(.02,.04),(.018,.3),(.03,.32)],'silver',at(x,y,z),10)
    for k in range(4): a=k*math.pi/2+.4; p=(x+.13*math.cos(a),y+.13*math.sin(a),z+.34); g.tube([(x,y,z+.25),(p[0],p[1],z+.27),p],.008,'silver',5); g.lathe([(.012,0),(.012,.14)],'candle',at(*p),6); g.lathe([(.003,.14),(.011,.165),(.002,.205)],'flame',at(*p),6)
    LAMPS.append((x,y,z+.52))
def nelson(g):
    """the admiral's quarters on the upper gun deck"""
    ye=stern_inside(g,5.92,7.18); lockers(g,UGD,ye); checker(g,UGD,-29.4,-19.0)
    bulkhead(g,-24.1,UGD,QD,doors=(-1.6,1.6),glaze=True); bulkhead(g,-18.9,UGD,QD,doors=(-1.6,1.6))
    # great cabin: writing desk, round table, armchairs, globe, charts
    z=table(g,-26.9,1.6,UGD,1.5,.8); g.box((-26.9,1.7,z+.006),(.5,.36,.012),'paper'); g.box((-26.5,1.45,z+.006),(.22,.3,.01),'paper',Matrix.Rotation(.3,3,'Z')); g.lathe([(.03,0),(.035,.05),(.01,.06)],'silver',at(-27.3,1.85,z),8); g.tube([(-27.3,1.85,z+.05),(-27.36,1.92,z+.25)],.005,'linen',5); candelabrum(g,-26.4,1.9,z); chair(g,-26.9,.85,UGD,math.pi/2,'leather_green')
    zc=dz(-26.8,UGD,-1.7); g.lathe([(.32,0),(.06,.1),(.05,.6),(.12,.68)],'mahogany',at(-26.8,-1.7,zc),12); g.lathe([(0,.70),(.62,.70),(.63,.73),(0,.745)],'mahogany',at(-26.8,-1.7,zc),28); g.box((-26.75,-1.65,zc+.752),(.78,.55,.006),'chart',Matrix.Rotation(.2,3,'Z')); g.tube([(-26.95,-1.9,zc+.77),(-26.6,-1.75,zc+.77)],.014,'brass',8)
    for a in(.3,2.2,4.1): chair(g,-26.8+1.0*math.cos(a),-1.7+1.0*math.sin(a),UGD,a+math.pi,'leather_black')
    zc=dz(-25.0,UGD,3.4); g.lathe([(.2,0),(.03,.06),(.03,.55)],'mahogany',at(-25,3.4,zc),10); g.ball((-25,3.4,zc+.82),.26,'globe',20,12); g.tube([(-25+.3*math.cos(a),3.4,zc+.82+.3*math.sin(a)) for a in np.linspace(0,2*math.pi,25)],.012,'brass',6,False)
    # dining cabin: long table laid for ten
    z=table(g,-21.5,0,UGD,3.6,1.35); g.box((-21.5,0,z+.004),(3.55,1.3,.01),'linen'); plates(g,-21.5,0,z+.012,5,3.1); candelabrum(g,-22.3,0,z); candelabrum(g,-20.7,0,z)
    for i in range(5):
        for s in(-1,1): chair(g,-22.9+.7*i,s*1.05,UGD,-s*math.pi/2)
    for s in(-1,1): x=-23.6; g.box((x,s*2.8,dz(x,UGD,2.8)+.45),(.55,1.3,.9),'mahogany'); g.box((x,s*2.8,dz(x,UGD,2.8)+.92),(.6,1.36,.05),'mahogany')
    # sleeping place forward to starboard, steward's side to port
    longwall(g,-2.1,UGD,QD,-18.8,-14.6,gap=-15.0); bulkhead(g,-14.5,UGD,QD,-5.6,-2.1,doors=()); cot(g,-16.9,-3.4,UGD); sea_chest(g,-18.1,-2.8,dz(-18,UGD),0,'mahogany')
    for x,y in((-20.0,-3.4),(-20,3.4),(-16.4,0)): lamp(g,x,y,dz(x,QD,y)-.8,1.1)
def hardy(g):
    ye=stern_inside(g,7.96,9.1); lockers(g,QD,ye,'leather_red'); checker(g,QD,-29.8,-23.9); bulkhead(g,-23.8,QD,POOP,doors=(0,),glaze=True); z=table(g,-26.6,0,QD,1.9,1.1); g.box((-26.6,.1,z+.004),(1.1,.75,.008),'chart'); candelabrum(g,-27.3,-.3,z)
    for a,x,y in((0,-28.0,0),(math.pi,-25.2,0),(-math.pi/2,-26.6,.95),(math.pi/2,-26.6,-.95)): chair(g,x,y,QD,a)
    for s in(-1,1): longwall(g,s*1.9,QD,POOP,-23.7,-17.2,gap=-19.4)
    cot(g,-22.0,-3.2,QD); sea_chest(g,-20.2,-3.4,dz(-20,QD),0,'mahogany'); z=table(g,-21.6,3.2,QD,1.7,.9); plates(g,-21.6,3.2,z,3,1.5,w=.3); [chair(g,-21.6+q,3.2-.8,QD,math.pi/2) for q in(-.5,.5)]
    lamp(g,-18.2,0,dz(-18.2,POOP)-.8); lamp(g,-25,2,dz(-25,POOP)-.8)
def mgd(g):
    z=lambda x,y=0:dz(x,MGD,y); ye=stern_inside(g,3.82,5.1); lockers(g,MGD,ye,'leather_black'); bulkhead(g,-20.4,MGD,UGD,doors=(-1.4,1.4)); [cabin_row(g,-27.0,-20.6,MGD,UGD,s,2.5,3) for s in(-1,1)]
    zt=table(g,-24.2,0,MGD,5.0,1.25); plates(g,-24.2,0,zt,6,4.4); candelabrum(g,-25.4,0,zt); candelabrum(g,-23.1,0,zt); [chair(g,-26.2+.8*i,s*.98,MGD,-s*math.pi/2) for i in range(6) for s in(-1,1)]
    # Brodie stove on its brick bed with hood and flue, coppers, spit, scuttles
    x=16.9; zq=z(x); g.box((x,0,zq+.09),(2.9,2.5,.18),'brick'); g.box((x,0,zq+.75),(1.9,1.55,1.15),'iron'); g.box((x,0,zq+1.36),(2.0,1.65,.07),'iron')
    for s in(-1,1): g.lathe([(.36,0),(.38,.2),(.36,.24),(.1,.32),(.05,.38),(0,.38)],'copper_old',at(x-.45,s*.4,zq+1.36),20)
    for k in range(6): g.box((x+.97,-.55+.22*k,zq+.62),(.04,.03,.6),'iron_gun')
    g.box((x+.9,0,zq+.45),(.1,1.2,.3),'embers'); LAMPS.append((x+1.25,0,zq+.6)); g.tube([(x+1.2,-.8,zq+.8),(x+1.2,.8,zq+.8)],.02,'iron',8); g.lathe([(.55,1.4),(.34,1.75),(.3,dz(x,UGD)-zq+.02)],'copper_old',at(x+.35,0,zq),20); g.tube([(x+.2,0,dz(x,UGD)-.3),(x,0,dz(x,QD)+.1)],.3,'copper_old',18)
    for s in(-1,1):
        zt=table(g,19.4,s*3.1,MGD,1.6,.8,'deck_plank'); [g.lathe([(.1,0),(.13,.16),(.12,.16),(0,.02)],R3.choice(('copper_old','pewter')),at(19.0+.35*k,s*3.1,zt),12) for k in range(3)]; cask(g,(20.8,s*3.3,z(20.8,3.3)+.5),(0,0,1),1.0,.34)
    for x,y in((-17.6,0),(-14.8,1.7),(-5.4,-1.6),(1.6,1.4),(8,-1.6),(12,1.5),(20.2,0),(-24.2,1.7)): lamp(g,x,y,dz(x,UGD,y)-.82)
def ugd(g):
    # sick bay under the forecastle, starboard: canvas screens, cots, dispensary
    longwall(g,-1.7,UGD,QD,15.4,23.2,'canvas_screen',gap=16.0); bulkhead(g,15.3,UGD,QD,-6.4,-1.8,doors=(),mat='canvas_screen')
    for i,x in enumerate((17.4,19.6,21.8)): cot(g,x,-3.4,UGD,'linen')
    x=23.2; g.box((x,-3.0,dz(x,UGD,3)+1.0),(.35,1.5,1.7),'mahogany'); [g.lathe([(.035,0),(.035,.1),(.012,.13),(.014,.17)],R3.choice(('glass_green','glass_clear','leather_black')),at(x-.24,-3.6+.12*k,dz(x,UGD,3)+1.0),8) for k in range(10)]; g.box((x-.24,-3.0,dz(x,UGD,3)+.98),(.2,1.5,.03),'mahogany')
    for x,y in((19.6,-4.2),(17.0,1.4),(-11.6,1.4)): lamp(g,x,y,dz(x,QD,y)-.8)
def orlop(g):
    z=lambda x,y=0:dz(x,ORL,y); deck(g,ORL,-25.2,23.0,HOLES[ORL],inset=.42); beams(g,ORL,-24.8,22.6,1.9,HOLES[ORL],'hull_wood',False)
    # after cockpit: surgeon's table under lanterns, midshipmen's berth
    bulkhead(g,-10.6,ORL,LGD,doors=(-1.6,1.6),mat='canvas_screen'); bulkhead(g,-20.6,ORL,LGD,doors=(0,)); zt=table(g,-14.8,0,ORL,2.3,.9,'deck_plank'); g.box((-14.8,0,zt),(1.9,.8,.02),'canvas_screen'); g.box((-13.5,1.3,z(-13.5)+.45),(1.1,.5,.9),'mahogany'); [g.box((-13.9+.09*k,1.3,z(-13.5)+.915),(.025,.3+.05*(k%3),.015),'silver') for k in range(9)]; lamp(g,-14.8,0,dz(-14.8,LGD)-.85,1.2); lamp(g,-13.4,-.8,dz(-13.4,LGD)-.8); g.lathe([(.2,0),(.24,.3),(.22,.3),(.19,.03),(0,.03)],'cask',at(-15.9,.8,z(-15.9)),14)
    for s in(-1,1): cabin_row(g,-20.4,-12.0,ORL,LGD,s,2.6,4)
    zt=table(g,-18.4,0,ORL,1.9,.8,'deck_plank'); [sea_chest(g,-18.4+q,s*.85,z(-18.4),0) for q in(-.5,.5) for s in(-1,1)]; candelabrum(g,-18.4,0,zt)
    for k in range(18): x=-24.4+.62*(k%6); y=(-1.6,0,1.6)[k//6]; g.ball((x,y,z(x)+.3),(.3,.42,.3),'sack',10,7)     # bread room
    # cable tiers either side of the main hatch, great hemp cables in flat coils
    for x,s in((1.0,1),(1.0,-1),(9.9,1),(9.9,-1)):
        pts=[];
        for lay in range(5):
            for i in range(60): a=i/30*2*math.pi; r=1.55-.24*(i/30)-.04*(lay%2); pts.append((x+r*1.05*math.cos(a),s*3.6+r*.9*math.sin(a),z(x,3.6)+.13+.21*lay))
        hull.ROPES.add(pts,.1,'rope_cable')
    # carpenter's, boatswain's and gunner's stores forward
    bulkhead(g,15.6,ORL,LGD,doors=(-1.6,1.6),mat='hull_wood'); longwall(g,0,ORL,LGD,15.8,20.4,'hull_wood')
    for s in(-1,1):
        for lv in range(4):
            g.box((18.2,s*2.9,z(18)+.25+.5*lv),(3.8,.6,.035),'deck_plank')
            for k in range(8): x=16.6+.45*k; q=R3.random(); zz=z(18)+.27+.5*lv; (g.lathe([(.14,0),(.15,.3),(0,.3)],R3.choice(('cask','iron','lead')),at(x,s*2.9,zz),10) if q<.4 else hull.ROPES.add([(x+.15*math.cos(a),s*2.9+.2*math.sin(a),zz+.03+.012*a) for a in np.linspace(0,18,50)],.02,'rope_run') if q<.75 else g.box((x,s*2.9,zz+.12),(.3,.4,.24),'hull_wood'))
    for x,y in((-22.6,0),(-7,1.8),(1.2,0),(10.6,0),(17.0,-1),(17,1),(-16.6,-1.6)): lamp(g,x,y,dz(x,LGD,y)-.85)
def hold(g):
    """shingle ballast, tiers of casks, shot lockers, pump well and grand magazine"""
    P=[];
    for x in np.linspace(-20,20,100):
        yb=max(.1,float(yhalf(x,HOLD))-.38); P.append([(x,yb*t,HOLD+.02+.1*math.sin(x*2.3+t*5)+.07*math.sin(x*5.1-t*9)+R3.uniform(-.035,.035)) for t in np.linspace(-1,1,25)])
    g.grid(P,'shingle',flip=False)
    for x in np.arange(-19,20,3.2):                                             # riders
        for s in(-1,1): g.rail([(x,s*max(.1,float(yhalf(x,q))-.55),q) for q in np.linspace(-6.4,-2.1,10)],.36,.34,'hull_wood',[(0,-s,.3)]*10)
    for x in np.arange(-18.6,20,3.8):
        if abs(x+3.1)>2 and not any(a-.3<x<b+.3 for a,b,_ in HOLES[ORL]): pillar(g,x,0,HOLD-.1,dz(x,ORL)-.3,'hull_wood',.13)
    def tier(x0,x1):
        for x in np.arange(x0,x1,1.42):
            z,lay=HOLD+.5,0
            while lay<3:
                yb=float(yhalf(x,z-.35))-.95; r=.55-.06*lay; n=int((yb)/(2*r))
                for j in range(-n,n+1):
                    y=2*r*j+(r if lay%2 else 0)
                    if abs(y)>yb or(lay==2 and R3.random()<.35) or abs(y)<(1.25 if lay else .0): continue
                    cask(g,(x+R3.uniform(-.03,.03),y,z),(1,R3.uniform(-.03,.03),0),1.32-.1*lay,r-.02,12)
                z+=r*1.78; lay+=1
    tier(-18.5,-10); tier(-6.4,-4.6); tier(8,12.6); tier(-1.2,3.6)
    # pump well and shot lockers around the main mast
    for x in(-4.6,-1.7): g.box((x,0,-4.0),(.1,3.0,4.4),'hull_wood')
    for s in(-1,1): g.box((-3.15,s*1.5,-4.9),(2.9,.1,2.6),'hull_wood')
    for s in(-1,1):
        g.box((-7.9,s*1.9,HOLD+.45),(1.9,1.2,.9),'hull_wood'); [g.ball((-8.7+.18*i,s*1.9-.45+.18*j,HOLD+.95+.04*((i*j)%3)),.085,'iron_gun',8,6) for i in range(10) for j in range(6)]
    # grand magazine: copper-lined, powder barrels in racks, light room with its glazed lantern
    bulkhead_h(g,15.0,HOLD+.15,-2.2,2.6); bulkhead_h(g,19.4,HOLD+.15,-2.2,1.7,door=False)
    for s in(-1,1): longbox(g,s*2.35,15.0,19.4,HOLD+.15,-2.2)
    g.box((17.2,0,HOLD+.12),(4.4,4.2,.08),'powder_copper')
    for s in(-1,1):
        for lv in range(3):
            g.box((17.4,s*1.7,HOLD+.35+.72*lv),(3.8,.75,.06),'hull_wood'); [cask(g,(15.9+.52*k,s*1.7,HOLD+.62+.72*lv),(0,1,0),.62,.21,12) for k in range(7)]
    lamp(g,15.4,0,-3.2,1.2)
    for x,y in((-15,0),(-6.4,1.0),(2.4,0),(10.6,0)): lamp(g,x,y,-2.9,1.1)
def bulkhead_h(g,x,z0,z1,hw,door=True):
    for s in(-1,1): g.box((x,s*(hw+.5)/2+(0),(z0+z1)/2),(.1,hw-.5,z1-z0),'powder_copper'); g.box((x,s*.52,(z0+z1)/2),(.16,.1,z1-z0),'hull_wood')
    if not door: g.box((x,0,(z0+z1)/2),(.08,1.1,z1-z0),'powder_copper')
def longbox(g,y,x0,x1,z0,z1): g.box(((x0+x1)/2,y,(z0+z1)/2),(x1-x0,.1,z1-z0),'powder_copper'); [g.box((x,y,(z0+z1)/2),(.12,.18,z1-z0),'hull_wood') for x in np.linspace(x0,x1,5)]
def decks_open(g):
    """replaces the plain deck grids"""
    deck(g,LGD,-27.4,25.6,HOLES[LGD]); deck(g,MGD,-27.4,26.6,HOLES[MGD]); deck(g,UGD,-29,26.5,HOLES[UGD]); deck(g,QD,-30.4,XQD,HOLES[QD]); deck(g,QD,XFC,XBK); deck(g,POOP,-31.6,XPOOP)
def build():
    LAMPS.clear(); g=Geo('Interior_structure')
    for zz,x0,x1,m in((MGD,-26.8,25.4,'limewash'),(LGD,-26.6,24.6,'hull_wood'),(UGD,-28.2,25.4,'limewash')): beams(g,zz,x0,x1,1.7,HOLES[zz],m,True,.24)
    beams(g,QD,-29.4,.2,1.7,HOLES[QD],'limewash',True,.22); beams(g,QD,12.8,24.8,1.7,(),'limewash',True,.22); beams(g,POOP,-30.6,-17.2,1.5,(),'limewash',True,.18)
    busy=lambda x,zz:abs(x+3.1)<1.0 or abs(x-21.3)<1 or abs(x+19.6)<.8 or abs(x+12.4)<3.2 or abs(x-10)<3.2 or(zz==MGD and abs(x-16.9)<2.2) or any(a-.2<x<b+.2 for a,b,_ in HOLES.get(zz,[])) or(x<-20 and zz in(MGD,UGD))
    for zz,top in((LGD,MGD),(MGD,UGD),(UGD,QD),(ORL,LGD)):
        for x in np.arange(-25.1,24,1.7):
            if busy(x,zz) or(top==QD and XQD<x<XFC): continue
            pillar(g,x,0,dz(x,zz),dz(x,top)-.3)
    for lo,hi in((LGD,MGD),(MGD,UGD),(UGD,QD),(ORL,LGD)): stairs(g,AFT,lo,hi)
    for lo,hi in((LGD,MGD),(MGD,UGD),(ORL,LGD)): stairs(g,FWD,lo,hi,-1)
    stairs(g,AFT,HOLD,ORL); stairs(g,FWD,HOLD,ORL,-1); masts_below(g); g.obj('Hull',35)
    for nm,f in(('lower_gundeck',lgd),('middle_gundeck',mgd),('admiral',nelson),('captain',hardy),('upper_gundeck',ugd),('orlop',orlop),('hold',hold),('mess',gundeck_gear),('capstan_barrels',capstans)):
        g=Geo('Interior_'+nm); f(g); g.obj('Hull',35)
    print('built interior; lamps',len(LAMPS))
