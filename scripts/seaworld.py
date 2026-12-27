"""Open Atlantic off Cape Trafalgar: sky, coast and an ocean that runs to the horizon."""
from core import *
from materials import N
import sea as SEA
# Ship heads 077 deg true (+x) with the wind WNW, over the port quarter as the sails are trimmed. Late October, mid-morning: sun bears 140, 37 deg up.
HEAD=77.; SUN_AZ,SUN_EL=140.,37.
def bearing(b): a=math.radians(HEAD-b); return V((math.cos(a),math.sin(a),0))
def sundir(): b=bearing(SUN_AZ); e=math.radians(SUN_EL); return np.array([b.x*math.cos(e),b.y*math.cos(e),math.sin(e)])
def sky_node(nt):
    k=nt.nodes.new('ShaderNodeTexSky'); k.sky_type='MULTIPLE_SCATTERING'; k.sun_disc=True; k.sun_elevation=math.radians(SUN_EL); d=sundir(); k.sun_rotation=math.atan2(d[0],d[1]); k.altitude=10; k.air_density=1.; k.aerosol_density=.9; k.ozone_density=1.4; return k
def world():
    S=bpy.context.scene; w=bpy.data.worlds.new('Atlantic'); S.world=w; nt=w.node_tree; nt.nodes.clear(); L=nt.links.new; new=lambda t:nt.nodes.new('ShaderNode'+t)
    def M(op,a,b=None):
        m=new('Math'); m.operation=op
        for i,q in enumerate((a,b)):
            if q is None: continue
            if hasattr(q,'is_output'): L(q,m.inputs[i])
            else: m.inputs[i].default_value=q
        return m.outputs[0]
    g=new('NewGeometry'); neg=new('VectorMath'); neg.operation='SCALE'; neg.inputs['Scale'].default_value=-1; L(g.outputs['Incoming'],neg.inputs[0]); x=new('SeparateXYZ'); L(neg.outputs[0],x.inputs[0]); X,Y,Z=x.outputs; z=M('MAXIMUM',Z,.004)          # below the horizon repeat the horizon: that is the sea haze
    c=new('CombineXYZ'); L(X,c.inputs[0]); L(Y,c.inputs[1]); L(z,c.inputs[2]); nm=new('VectorMath'); nm.operation='NORMALIZE'; L(c.outputs[0],nm.inputs[0]); k=sky_node(nt); L(nm.outputs[0],k.inputs[0])
    uv=new('CombineXYZ'); L(M('ADD',M('DIVIDE',M('ARCTAN2',X,Y),2*math.pi),.5),uv.inputs[0]); L(M('DIVIDE',M('ARCSINE',z),math.pi/2),uv.inputs[1]); t=new('TexImage'); im=bpy.data.images.load(os.path.abspath('cache/clouds.exr')); im.colorspace_settings.name='Linear Rec.709'; im.alpha_mode='CHANNEL_PACKED'; im.pack(); t.image=im; t.interpolation='Cubic'; t.extension='EXTEND'; L(uv.outputs[0],t.inputs[0])
    f=M('EXPONENT',M('DIVIDE',-.026,z)); a=M('MULTIPLY',t.outputs[1],f)                                   # far clouds sink into the haze
    s1=new('VectorMath'); s1.operation='SCALE'; L(k.outputs[0],s1.inputs[0]); L(M('SUBTRACT',1.,a),s1.inputs['Scale']); s2=new('VectorMath'); s2.operation='SCALE'; L(t.outputs[0],s2.inputs[0]); L(f,s2.inputs['Scale']); ad=new('VectorMath'); ad.operation='ADD'; L(s1.outputs[0],ad.inputs[0]); L(s2.outputs[0],ad.inputs[1])
    b=new('Background'); L(ad.outputs[0],b.inputs[0]); o=new('OutputWorld'); L(b.outputs[0],o.inputs[0])
def coast():
    """low shore about Cape Trafalgar with the hills behind Vejer, 25-40 km off and mostly haze"""
    r=np.random.default_rng(4)
    def ridge(nm,dist,b0,b1,H,haze,col,seed):
        bs=np.linspace(b0,b1,900); u=(bs-b0)/(b1-b0); f=sum(np.interp(bs*s_,np.arange(0,4000),np.random.default_rng(seed+i).random(4000))/2**i for i,s_ in enumerate((.35,.8,1.7,3.9,9.,21.)))/1.97; hh=H*np.clip((f-.30)*1.9,0.02,1.4)*np.sin(np.pi*u)**.5; P=[bearing(b)*dist for b in bs]
        me=mesh_from(nm,[(p.x,p.y,-60) for p in P]+[(p.x,p.y,float(q)) for p,q in zip(P,hh)],[(i,i+1,i+901,i+900) for i in range(899)]); n=N(nm); d=n.new('BsdfDiffuse'); n.inp(d,'Color',col); tr=n.new('BsdfTransparent'); n.out(n.mixs(haze,d.outputs[0],tr.outputs[0])); me.materials.append(getmat(nm)); o=bpy.data.objects.new(nm,me); coll('Coast').objects.link(o); o.visible_shadow=False
    ridge('Coast_hills',39000,40,128,760,.72,(.10,.12,.12),7); ridge('Coast_near',27000,52,112,200,.55,(.20,.18,.13),20)
# ---------------------------------------------------------------- ocean
WD=np.array([.82,-.57])/math.hypot(.82,.57)
CASC=[(1789.,1024,28.,900.),(887.,1024,9.,28.),(311.,1024,2.6,9.),(97.,1024,.5,2.6)]                    # tile size, samples, wavelengths carried
def fields(Hs=1.25,lam=36.,swell=.95):
    out=[];var=0;vs=0; g=9.81
    for i,(L,n,l0,l1) in enumerate(CASC):
        k1=2*np.pi*np.fft.fftfreq(n,L/n); kx,ky=np.meshgrid(k1,k1,indexing='ij'); k=np.hypot(kx,ky); k[0,0]=1; w=np.sqrt(g*k); wp=np.sqrt(g*2*np.pi/lam); la=2*np.pi/k; band=((la>=l0)&(la<l1)).astype(float); band[0,0]=0
        c=(kx*WD[0]+ky*WD[1])/k; p=3.-1.1*np.clip(np.log2(np.maximum(k*lam/2/np.pi,1)),0,2); D=np.where(c>0,np.abs(c)**p,.05*np.abs(c)**2)*(p+1); E=k**-4*np.exp(-1.25*(wp/w)**4)*3.**np.exp(-((w-wp)/(.09*wp))**2/2)*np.exp(-(k*.045)**2)
        r=np.random.default_rng(90+i); z=(r.normal(size=k.shape)+1j*r.normal(size=k.shape))*(2*np.pi/L)*n*n; a=z*np.sqrt(E*D*band); b=0
        if i==0: sw=np.array([.93,-.37]); c2=(kx*sw[0]+ky*sw[1])/k; b=z[::-1]*np.exp(-((la-118)/26)**2)*np.where(c2>0,np.abs(c2)**26,0)*band; b=b*(swell/4/np.real(np.fft.ifft2(b)).std())
        var+=np.real(np.fft.ifft2(a)).var(); out.append((L,n,l0,k,kx,ky,a,b))
    s=Hs/4/math.sqrt(var); F=[]
    for L,n,l0,k,kx,ky,a,b in out:
        a=a*s*(1.45 if l0<1 else 1.12 if l0<3 else 1.)+b; f=lambda q:np.real(np.fft.ifft2(q)).astype(np.float32); F.append((L,n,l0,[f(a),f(1j*kx/k*a),f(1j*ky/k*a),f(kx*kx/k*a),f(ky*ky/k*a),f(kx*ky/k*a)]))
    return F
def axis(a,b,s,far,gr):
    """even steps s between a and b, then growing out to the horizon"""
    o=[0.]; st=s
    while o[-1]<far: st*=gr; o.append(o[-1]+st)
    o=np.array(o[1:]); m=np.arange(a,b+s/2,s); return np.concatenate([a-o[::-1],m,m[-1]+o]),len(o),len(o)+len(m)
def tile(T,L,n,X,Y):
    x=X*(n/L); y=Y*(n/L); i=np.floor(x); j=np.floor(y); fx=(x-i).astype(np.float32); fy=(y-j).astype(np.float32); i=i.astype(np.int64)%n; j=j.astype(np.int64)%n; i1=(i+1)%n; j1=(j+1)%n
    # X varies along rows only and Y along columns only, so the weights are 1-D
    return [(q[np.ix_(i,j)]*(1-fx)[:,None]+q[np.ix_(i1,j)]*fx[:,None])*(1-fy)[None]+(q[np.ix_(i,j1)]*(1-fx)[:,None]+q[np.ix_(i1,j1)]*fx[:,None])*fy[None] for q in T]
def fbm(seed,cells,n=1024): q=SEA.noise2((n+1,n+1),(cells,cells),seed)[:n,:n].astype(np.float32); return np.minimum(1,np.maximum(0,(q-.5)*1.15+.5))
def ocean(step=.2,gr=1.0085,swell=.95,speed=8.):
    import time; t0=time.time(); F=fields(swell=swell); xs,a0,a1=axis(-135.,85.,step,42000.,gr); ys,b0,b1=axis(-75.,75.,step,42000.,gr); sx=np.gradient(xs); sy=np.gradient(ys); sp=np.maximum(sx[:,None],sy[None]).astype(np.float32); sh=sp.shape; h=np.zeros(sh,np.float32); dx=h.copy();dy=h.copy();xx=h.copy();yy=h.copy();xy=h.copy(); q=1.1
    for L,n,l0,T in F:
        w=1-smooth(l0*.30,l0*.95,sp).astype(np.float32); fx=np.nonzero(w.max(1)>0)[0]; fy=np.nonzero(w.max(0)>0)[0]; I=slice(fx[0],fx[-1]+1); J_=slice(fy[0],fy[-1]+1); r=tile(T,L,n,xs[I],ys[J_]); ww=w[I,J_]
        for A,v in zip((h,dx,dy,xx,yy,xy) if l0>1 else (h,dx,dy),r): A[I,J_]+=v*ww      # breaking is decided by the larger waves only
    J=(1-q*xx)*(1-q*yy)-(q*xy)**2; del xx,yy,xy; X0=np.broadcast_to(xs[:,None],sh).astype(np.float32); Y0=np.broadcast_to(ys[None],sh).astype(np.float32); near=(slice(a0,a1),slice(b0,b1)); print('built waves',sh,round(time.time()-t0,1),'Hs',4*float(h[near].std()))
    X=X0+q*dx; Y=Y0+q*dy; jn=J[near]; qa,qb=np.quantile(jn,[.022,.003]); foam=(smooth(float(qa),float(qb),J)*smooth(-.1,.5,h)*(sp<3)).astype(np.float32)
    n1,=tile([fbm(3,48)],160.,1024,xs,ys); n2,=tile([fbm(4,96)],110.,1024,xs,ys)
    tr=foam[near].copy(); wc=tr.copy()
    for i in range(1,17): tr=np.maximum(tr,np.roll(np.roll(wc,int(round(-WD[0]*i*.8)),0),int(round(-WD[1]*i*.8)),1)*(1-i/17)*.7)      # foam left behind each breaking crest
    foam[near]=tr; foam*=(.30+1.1*n2)*(.55+.9*n1)
    # ---- the ship's own waves, about 8 knots
    I=slice(np.searchsorted(xs,-430),np.searchsorted(xs,75)); K=slice(np.searchsorted(ys,-190),np.searchsorted(ys,190)); W=(I,K); x,y,H,fo,N1,N2=X[W],Y[W],h[W],foam[W],n1[W],n2[W]
    yh=np.zeros_like(x); c=(np.abs(y)<11)&(x>-30)&(x<30); yh[c]=yhalf(np.clip(x[c],-28,28.),np.full(int(c.sum()),.15)); ins=(x>-28.2)&(x<28.2); ov=np.maximum(np.maximum(-28.2-x,x-28.),0); sd=np.where(ins,np.abs(y)-yh,np.hypot(ov,np.maximum(np.abs(y)-np.where(x<0,1.6,.2),0)))
    calm=(.55+.45*smooth(1.,14.,sd)).astype(np.float32); H=H*calm; x=X0[W]+q*dx[W]*calm; y=Y0[W]+q*dy[W]*calm; back=28.4-x
    H+=1.15*(speed/8.)**2*np.exp(-((x-25.4)/3.2)**2)*np.exp(-np.maximum(sd,0)/1.5)*(.75+.5*N1)
    for off,amp,ang in((0.,.95,21.),(9.5,.42,19.5),(50.,.65,19.),(56.,.34,19.)):
        b=back-off; st=off>40; yl=(2.2 if st else 1. if off==0 else 7.)+np.maximum(b,0)*math.tan(math.radians(ang)); d=np.abs(y)-yl; wd=.9+.05*np.maximum(b,0); m=smooth(-1,3,b)*np.exp(-np.maximum(b,0)/(34. if not st else 40.)); H+=amp*m*(np.exp(-(d/wd)**2)-.45*np.exp(-((d+1.9*wd)/(1.4*wd))**2))*(sd>-1)*(.7+.6*N1)
        fo=np.maximum(fo,smooth(-1,3,b)*np.exp(-np.maximum(b,0)/11.)*np.exp(-((d-.15*wd)/(.9*wd))**2)*(.85 if off==0 else .5)*(.1+1.1*N1))
        if off==0: fo=np.maximum(fo,.50*m*np.exp(-np.maximum(b,0)/30.)*np.exp(-np.maximum(-d,0)/(3.+.10*np.maximum(b,0)))*(d<0)*smooth(.42,.74,N1))
    fo=np.maximum(fo,1.05*smooth(9,19,x)*smooth(29,27,x)*np.exp(-(np.maximum(sd,0)/(1.1+.10*np.clip(back,0,20)))**2)*(.25+1.05*N2)*(.6+.8*N1))      # the bow wave tumbling along the side
    b=np.maximum(-28-x,0); H+=.34*np.cos(2*np.pi*b/max(1.,12.5*(speed/8.)**2))*np.exp(-(y/(5+.25*b))**2)*np.exp(-b/70)*(x<-28)
    fo=np.maximum(fo,1.15*np.exp(-((x-27.2)/2.2)**2-(y/2.4)**2)*(.4+.9*N2)); fo=np.maximum(fo,.92*np.exp(-np.maximum(sd,0)/(.35+.036*np.clip(back,0,60)))*smooth(-1,2,back)*(.40+1.*N2)*(x>-29))
    wk=smooth(-26.5,-31,x)*np.exp(-(np.abs(y+1.6*(N1-.5)*np.minimum(b/12,1.6))/((4.2+.075*b)*(.55+.9*N1)))**2.6); fo=np.maximum(fo,wk*(.05+1.15*N2)*(.5+N1)*np.exp(-b/75)); fo=np.maximum(fo,wk*.55*smooth(.45,.7,N1)*np.exp(-b/260)); H+=wk*(.35*(N2-.5)+.25*(N1-.5))*np.exp(-b/60)
    H=np.where(sd<-.3,-3.6,H+np.clip(fo,0,1)*.07*N2); X[W]=x;Y[W]=y;h[W]=H;foam[W]=fo; foam=np.clip(foam,0,1); slick=np.zeros(sh,np.float32); slick[W]=wk*np.exp(-b/330)
    a,b_=sh; V_=np.stack([X,Y,h],-1).reshape(-1,3).astype(np.float32); idx=np.arange(a*b_,dtype=np.int32).reshape(a,b_); lv=np.stack([idx[:-1,:-1],idx[1:,:-1],idx[1:,1:],idx[:-1,1:]],-1).ravel(); nf=len(lv)//4
    me=bpy.data.meshes.new('Atlantic'); me.vertices.add(len(V_)); me.vertices.foreach_set('co',V_.ravel()); me.loops.add(len(lv)); me.loops.foreach_set('vertex_index',lv); me.polygons.add(nf); me.polygons.foreach_set('loop_start',np.arange(0,4*nf,4,dtype=np.int32)); me.update(calc_edges=True); me.shade_smooth()
    for nm,A in(('foam',foam),('slick',slick)): me.attributes.new(nm,'FLOAT','POINT').data.foreach_set('value',A.astype(np.float32).ravel())
    water(); me.materials.append(getmat('atlantic')); coll('Sea').objects.link(bpy.data.objects.new('Atlantic',me)); print('built ocean faces',nf,round(time.time()-t0,1)); mist(X[near],Y[near],h[near],foam[near])
def mist(X,Y,h,foam):
    """fine drops thrown up where the bow wave breaks, a few millimetres across"""
    r=np.random.default_rng(6); m=np.argwhere((foam>.42)&(X>15)&(X<28.3)&(np.abs(Y)<9.5)&(h>-2)); q=m[r.integers(0,len(m),170000)]; x,y,z=X[q[:,0],q[:,1]],Y[q[:,0],q[:,1]],h[q[:,0],q[:,1]]
    cl=np.sin(x*2.1+np.sign(y))*np.sin(x*.9+1)*.5+.5; t=r.exponential(.16,len(q))*(.35+1.3*cl)*np.exp(-((x-24)/5.)**2); P=np.stack([x-t*.9+r.normal(0,.10,len(q)),y+np.sign(y)*t*.5+r.normal(0,.10,len(q)),z+.02+t*1.15],-1); s=np.clip(r.lognormal(-5.35,.45,len(q)),.002,.014)
    O=np.array([(1,0,0),(-1,0,0),(0,1,0),(0,-1,0),(0,0,1),(0,0,-1)],float); T=np.array([(0,2,4),(2,1,4),(1,3,4),(3,0,4),(2,0,5),(1,2,5),(3,1,5),(0,3,5)]); v=(P[:,None]+O[None]*s[:,None,None]).reshape(-1,3); f=(T[None]+6*np.arange(len(P))[:,None,None]).reshape(-1,3)
    me=bpy.data.meshes.new('Mist'); me.vertices.add(len(v)); me.vertices.foreach_set('co',v.astype(np.float32).ravel()); me.loops.add(f.size); me.loops.foreach_set('vertex_index',f.astype(np.int32).ravel()); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start',np.arange(0,f.size,3,dtype=np.int32)); me.update(calc_edges=True); me.shade_smooth()
    k=N('sea_mist'); k.bsdf((.93,.95,.96),.3,0.,None); me.materials.append(getmat('sea_mist')); coll('Sea').objects.link(bpy.data.objects.new('Mist',me))
def water():
    n=N('atlantic'); p=n.obj(); x,y,z=n.xyz(); flat=n.vec(x,y,0.); at=n.new('Attribute'); at.attribute_name='foam'; sl=n.new('Attribute'); sl.attribute_name='slick'; mask=at.outputs['Fac']; M=n.math; cam=n.new('CameraData').outputs['View Distance']; far=n.ramp(M('DIVIDE',cam,3000.),[(0,0),(1,1)])
    wob=n.new('TexNoise'); n.inp(wob,'Vector',flat); n.inp(wob,'Scale',.8); n.inp(wob,'Detail',4.); wp=n.new('VectorMath',operation='MULTIPLY_ADD'); n.inp(wp,0,wob.outputs[1]); wp.inputs[1].default_value=(1.1,1.1,1.1); n.t.links.new(flat,wp.inputs[2]); w=wp.outputs[0]
    def web(s): v=n.new('TexVoronoi',feature='DISTANCE_TO_EDGE'); n.inp(v,'Vector',w); n.inp(v,'Scale',s); return v.outputs['Distance']
    lace=M('ADD',M('ADD',M('MULTIPLY',n.ramp(web(1.1),[(0,1),(.32,0)]),.5),M('MULTIPLY',n.ramp(web(3.6),[(0,1),(.3,0)]),.32)),M('MULTIPLY',n.noise(5.,5,.65,flat),.35))
    f=n.ramp(M('SUBTRACT',M('ADD',M('MULTIPLY',mask,1.28),M('MULTIPLY',lace,.85)),1.02),[(0,0),(.4,1)])
    # beyond the fine mesh, whitecaps are flecks along the crests
    ca,sa=float(WD[0]),float(WD[1]); al=M('ADD',M('MULTIPLY',x,ca),M('MULTIPLY',y,sa)); ac=M('SUBTRACT',M('MULTIPLY',y,ca),M('MULTIPLY',x,sa)); fl=n.noise(.16,5,.62,n.vec(al,M('MULTIPLY',ac,.38),0.)); gust=n.noise(.0022,4,.55,flat); R=n.new('VectorMath',operation='LENGTH'); n.inp(R,0,flat); out=n.ramp(M('DIVIDE',R.outputs['Value'],1000.),[(.12,0),(.30,1)])
    f=M('MAXIMUM',f,M('MULTIPLY',M('MULTIPLY',n.ramp(M('ADD',fl,M('MULTIPLY',gust,.10)),[(.765,0),(.80,1)]),out),.85))
    # ripples; gusts darken and roughen the water in patches
    g2=n.ramp(gust,[(.35,.55),(.65,1.15)]); smoothw=M('SUBTRACT',1.,M('MULTIPLY',sl.outputs['Fac'],.55)); rp=n.new('VectorMath',operation='MULTIPLY'); n.inp(rp,0,n.vec(al,ac,0.)); rp.inputs[1].default_value=(1.,.55,1.); rv=rp.outputs[0]
    rip=M('ADD',M('MULTIPLY',n.noise(1.25,5,.60,rv,.5),1.),M('ADD',M('MULTIPLY',n.noise(5.5,4,.6,rv,.3),.20),M('MULTIPLY',n.noise(.22,4,.6,rv,.3),M('MULTIPLY',out,4.)))); nr=n.bump(rip,.20,M('MULTIPLY',M('MULTIPLY',g2,smoothw),.92))
    crest=n.ramp(z,[(.55,0),(2.1,1)]); body=n.mix(crest,(.0035,.024,.042),(.006,.062,.076)); body=n.mix(M('MULTIPLY',mask,.55),body,(.03,.19,.20)); body=n.mix(M('MULTIPLY',sl.outputs['Fac'],.35),body,(.015,.10,.115))
    wat=n.bsdf(body,M('ADD',.045,M('MULTIPLY',far,.17)),0.,nr,out=False,IOR=1.333,Specular_IOR_Level=.5); fo=n.bsdf((.82,.86,.87),.65,0.,n.bump(M('ADD',lace,n.noise(14.,4,.6,flat)),.07,.8),out=False,Subsurface_Weight=.3,Subsurface_Radius=(.5,.7,.8),Subsurface_Scale=.3)
    hz=n.new('BsdfTransparent'); n.out(n.mixs(n.ramp(M('DIVIDE',cam,30000.),[(.03,0),(.5,.38),(1,.62)]),n.mixs(f,wat,fo),hz.outputs[0]))
import os
