from core import *
class N:
    """tiny node-graph builder"""
    def __init__(s,name):
        s.m=getmat(name); s.t=s.m.node_tree; s.t.nodes.clear(); s.o=s.t.nodes.new('ShaderNodeOutputMaterial'); s._c=None
    def new(s,t,**k):
        n=s.t.nodes.new('ShaderNode'+t)
        for a,b in k.items(): setattr(n,a,b)
        return n
    def inp(s,n,key,v):
        i=n.inputs[key]
        if hasattr(v,'is_output') : s.t.links.new(v,i)
        elif i.type=='RGBA' and len(v)==3: i.default_value=(*v,1)
        else: i.default_value=v
    def math(s,op,a,b=0.,c=None,clamp=False):
        n=s.new('Math',operation=op,use_clamp=clamp); s.inp(n,0,a); s.inp(n,1,b);
        if c is not None: s.inp(n,2,c)
        return n.outputs[0]
    def obj(s):
        if not s._c: s._c=s.new('TexCoord').outputs['Object']
        return s._c
    def xyz(s,v=None):
        n=s.new('SeparateXYZ'); s.inp(n,0,v or s.obj()); return n.outputs
    def vec(s,x,y,z):
        n=s.new('CombineXYZ'); [s.inp(n,i,q) for i,q in enumerate((x,y,z))]; return n.outputs[0]
    def scale(s,v,sc):
        n=s.new('Mapping'); s.inp(n,'Vector',v); n.inputs['Scale'].default_value=sc if hasattr(sc,'__len__') else (sc,)*3; return n.outputs[0]
    def noise(s,scale=1.,detail=5,rough=.55,v=None,dist=0.):
        n=s.new('TexNoise'); s.inp(n,'Vector',v or s.obj()); s.inp(n,'Scale',scale); s.inp(n,'Detail',detail); s.inp(n,'Roughness',rough); s.inp(n,'Distortion',dist); return n.outputs[0]
    def ramp(s,f,stops,interp='LINEAR'):
        n=s.new('ValToRGB'); r=n.color_ramp; r.interpolation=interp
        while len(r.elements)<len(stops): r.elements.new(.5)
        for e,(p,c) in zip(r.elements,stops): e.position=p; e.color=(*c,1) if hasattr(c,'__len__') else (c,c,c,1)
        s.inp(n,0,f); return n.outputs[0]
    def mix(s,f,a,b,mode='MIX'):
        n=s.new('Mix',data_type='RGBA',blend_type=mode); ii=[i for i in n.inputs if i.enabled]
        for i,v in zip(ii,(f,a,b)):
            if hasattr(v,'is_output'): s.t.links.new(v,i)
            else: i.default_value=(*v,1) if hasattr(v,'__len__') and len(v)==3 else v
        return [o for o in n.outputs if o.enabled][0]
    def bump(s,h,dist=.01,strength=1.,nrm=None):
        n=s.new('Bump'); s.inp(n,'Height',h); n.inputs['Distance'].default_value=dist; s.inp(n,'Strength',strength)
        if nrm: s.inp(n,'Normal',nrm)
        return n.outputs[0]
    def bsdf(s,col,rough=.5,metal=0.,nrm=None,out=True,**k):
        n=s.new('BsdfPrincipled'); s.inp(n,'Base Color',col); s.inp(n,'Roughness',rough); s.inp(n,'Metallic',metal)
        if nrm: s.inp(n,'Normal',nrm)
        for a,b in k.items(): s.inp(n,a.replace('_',' '),b)
        if out: s.t.links.new(n.outputs[0],s.o.inputs[0])
        return n.outputs[0]
    def out(s,x,sock=0): s.t.links.new(x,s.o.inputs[sock])
    def brick(s,v,w,h,mortar,off=.5,smooth=.1):
        n=s.new('TexBrick',offset=off); s.inp(n,'Vector',v); s.inp(n,'Scale',1.); s.inp(n,'Brick Width',w); s.inp(n,'Row Height',h); s.inp(n,'Mortar Size',mortar); s.inp(n,'Mortar Smooth',smooth)
        s.inp(n,'Color1',(0,0,0)); s.inp(n,'Color2',(1,1,1)); s.inp(n,'Mortar',(.5,.5,.5)); return n.outputs[0],n.outputs[1]
    def mixs(s,f,a,b):
        n=s.new('MixShader'); s.inp(n,0,f); s.t.links.new(a,n.inputs[1]); s.t.links.new(b,n.inputs[2]); return n.outputs[0]

OCHRE=(.49,.275,.075); BLACK=(.012,.012,.013)
def sheer_nodes(n):
    x,y,z=n.xyz(); a=n.math('DIVIDE',n.math('SUBTRACT',3.,x),31.); a=n.math('MULTIPLY',n.math('MULTIPLY',a,a),1.6)
    f=n.math('DIVIDE',n.math('SUBTRACT',x,3.),25.); f=n.math('MULTIPLY',n.math('MULTIPLY',f,f),.95)
    g=n.math('GREATER_THAN',x,3.); sh=n.math('ADD',n.math('MULTIPLY',f,g),n.math('MULTIPLY',a,n.math('SUBTRACT',1.,g)))
    return x,y,z,n.math('SUBTRACT',z,sh)
def hull_paint():
    n=N('hull_paint'); x,y,z,zz=sheer_nodes(n)
    bands=[(1.17,2.46),(3.44,4.66),(5.62,6.74),(7.7,8.5)]; st=[(0,(0,0,0))]
    for a,b in bands: st+= [(a/12,(1,1,1)),(b/12,(0,0,0))]
    ochre=n.ramp(n.math('DIVIDE',zz,12.),st,'CONSTANT'); ochre=n.math('MULTIPLY',ochre,n.math('MULTIPLY',n.math('LESS_THAN',x,28.25),n.math('GREATER_THAN',n.math('ABSOLUTE',y),.42)))
    # strakes: every one starts its butts somewhere different and wanders a little in width
    zw=n.math('ADD',zz,n.math('MULTIPLY',n.math('SUBTRACT',n.noise(.16,2),.5),.16)); row=n.new('TexWhiteNoise',noise_dimensions='1D'); n.inp(row,'W',n.math('FLOOR',n.math('DIVIDE',zw,.285))); rw=row.outputs[0]
    v=n.vec(n.math('ADD',x,n.math('MULTIPLY',rw,23.)),zw,0.); tint,seam=n.brick(v,6.4,.285,.007,0.)
    big=n.noise(.5,4); fine=n.noise(9,6,.65); mid=n.noise(1.7,7,.7,None,.5); streak=n.noise(1.,6,.62,n.scale(n.vec(x,y,z),(3.6,3.6,.16)),.3); st2=n.noise(1.,4,.6,n.scale(n.vec(x,y,z),(9.,9.,.45))); grain=n.noise(1.,4,.6,n.vec(n.math('MULTIPLY',x,1.2),0.,n.math('MULTIPLY',zz,28.)))
    fade=n.ramp(n.math('ADD',n.math('MULTIPLY',big,.6),n.math('MULTIPLY',mid,.4)),[(.38,0),(.64,1)])
    och=n.mix(n.math('MULTIPLY',tint,.55),OCHRE,(.36,.19,.05)); och=n.mix(n.math('MULTIPLY',rw,.30),och,(.52,.31,.10)); och=n.mix(n.math('MULTIPLY',fade,.38),och,(.55,.37,.16))
    blk=n.mix(tint,(.012,.012,.014),(.026,.026,.028)); blk=n.mix(n.math('MULTIPLY',rw,.35),blk,(.034,.034,.036)); blk=n.mix(n.math('MULTIPLY',fade,.55),blk,(.062,.062,.064))   # sun-chalked black
    c=n.mix(ochre,blk,och)
    c=n.mix(n.ramp(streak,[(.47,0),(.70,.65)]),c,n.mix(ochre,(.062,.055,.047),(.235,.145,.062)))     # rain streaks, grime
    c=n.mix(n.math('MULTIPLY',n.ramp(streak,[(.28,1),(.42,0)]),.30),c,n.mix(ochre,(.095,.093,.09),(.62,.49,.29)))  # pale salt runs
    # dirt and rust weeping from every gunport
    def below(phase,top,ln):
        px=n.math('ABSOLUTE',n.math('MULTIPLY',n.math('SUBTRACT',n.math('FRACT',n.math('ADD',n.math('DIVIDE',n.math('ADD',x,24.2),3.4),.5-phase)),.5),3.4))
        w=n.ramp(px,[(.30,.75),(.42,1),(.60,0)]); d=n.math('DIVIDE',n.math('SUBTRACT',top,zz),ln); g=n.math('MULTIPLY',n.math('GREATER_THAN',d,0.),n.math('SUBTRACT',1.,d),clamp=True); return n.math('MULTIPLY',w,n.math('MULTIPLY',g,g))
    wp=n.math('ADD',n.math('ADD',below(0.,1.37,1.5),below(.5,3.62,1.6)),below(0.,5.82,1.5),clamp=True); wp=n.math('MULTIPLY',wp,n.ramp(st2,[(.34,.2),(.56,1)]))
    c=n.mix(n.math('MULTIPLY',wp,1.),c,n.mix(n.ramp(mid,[(.45,0),(.6,1)]),(.075,.055,.036),(.17,.068,.024)))
    # rust from chain plates and channel bolts, and under the hawse holes
    ch=n.math('MULTIPLY',n.ramp(n.math('DIVIDE',zz,8.),[(.50,0),(.655,1),(.70,1),(.72,0)]),n.ramp(n.math('DIVIDE',n.math('ADD',x,30.),60.),[(.07,0),(.08,1),(.17,1),(.19,0),(.30,0),(.31,1),(.45,1),(.47,0),(.735,0),(.745,1),(.865,1),(.88,0)]))
    hw=n.math('MULTIPLY',n.math('GREATER_THAN',x,26.3),n.ramp(n.math('DIVIDE',zz,4.),[(.1,.3),(.70,1),(.76,0)]))
    c=n.mix(n.math('MULTIPLY',n.math('MULTIPLY',n.math('ADD',ch,hw,clamp=True),n.ramp(st2,[(.50,0),(.68,1)])),.8),c,(.19,.07,.022))
    # paint lifting off along seams and butts, bare grey oak under it
    chip=n.math('MULTIPLY',n.ramp(n.noise(5.5,8,.74),[(.560,0),(.578,1)],'LINEAR'),n.ramp(n.noise(.42,3),[(.47,0),(.62,1)])); c=n.mix(n.math('MULTIPLY',chip,.85),c,n.mix(tint,(.20,.165,.12),(.115,.092,.066)))
    c=n.mix(n.math('MULTIPLY',seam,n.math('ADD',.35,n.math('MULTIPLY',mid,.6))),c,(.012,.010,.009))
    # tide line: weed-dark wet belt, broken crust of dried salt above it
    wet=n.ramp(n.math('ADD',n.math('MULTIPLY',z,.25),n.math('MULTIPLY',big,.35)),[(.2,1),(.62,0)])
    c=n.mix(n.math('MULTIPLY',wet,.5),c,(.014,.017,.012))
    salt=n.math('MULTIPLY',n.ramp(n.math('ADD',n.math('MULTIPLY',z,.22),n.math('MULTIPLY',mid,.5)),[(.40,0),(.52,1),(.62,.8),(.86,0)]),n.ramp(n.noise(3.3,8,.75),[(.48,0),(.66,1)])); c=n.mix(n.math('MULTIPLY',salt,.42),c,(.60,.59,.55))
    rough=n.math('SUBTRACT',n.math('ADD',.42,n.math('ADD',n.math('MULTIPLY',fine,.2),n.math('ADD',n.math('MULTIPLY',fade,.16),n.math('MULTIPLY',chip,.2)))),n.math('MULTIPLY',wet,.34))
    h=n.math('ADD',n.math('MULTIPLY',seam,-1.),n.math('ADD',n.math('MULTIPLY',tint,.45),n.math('ADD',n.math('MULTIPLY',grain,.32),n.math('ADD',n.math('MULTIPLY',fine,.18),n.math('MULTIPLY',chip,-.35)))))
    paint=n.bsdf(c,rough,0.,n.bump(h,.014,.9,n.bump(n.noise(.75,3),.05,.35)),out=False)
    # copper sheathing: 4 ft x 14 in plates
    cv=n.vec(x,n.math('ADD',z,n.math('MULTIPLY',y,.35)),0.); ct,cs=n.brick(cv,1.22,.36,.008)
    vd=n.noise(.9,7,.65); vd=n.math('ADD',vd,n.math('MULTIPLY',ct,.16)); up=n.ramp(n.math('ADD',n.math('MULTIPLY',z,.12),.85),[(.55,0),(.9,.16)]); vd=n.math('ADD',vd,up)
    cc=n.ramp(vd,[(.36,(.36,.15,.065)),(.55,(.22,.10,.05)),(.7,(.13,.09,.055)),(.84,(.11,.16,.115)),(1.,(.20,.30,.23))])
    cc=n.mix(n.math('MULTIPLY',cs,.75),cc,(.03,.025,.02)); nails=n.brick(n.vec(n.math('MULTIPLY',x,1.),n.math('ADD',z,n.math('MULTIPLY',y,.35)),0.),.11,.09,.03)[1]
    cop=n.bsdf(cc,n.math('ADD',.34,n.math('MULTIPLY',vd,.25)),n.ramp(vd,[(.45,.85),(.72,.1)]),n.bump(n.math('ADD',n.math('MULTIPLY',ct,.5),n.math('MULTIPLY',fine,.3)),.012,.7),out=False)
    n.out(n.mixs(n.math('LESS_THAN',z,.38),paint,cop))
    # keel etc. share the copper part
    k=N('copper'); f=k.noise(1.2,7,.65); k.bsdf(k.ramp(f,[(.35,(.33,.135,.06)),(.55,(.17,.09,.05)),(.75,(.12,.24,.18))]),.45,.7,k.bump(f,.02))

def painted(name,col,rough=.42,var=.25,plank=None,bump=.006,**kw):
    n=N(name); f=n.noise(7,6,.65); b=n.noise(.7,5,.6); x,y,z=n.xyz(); dark=max(col)<.06
    c=n.mix(n.math('MULTIPLY',b,var*1.6),col,tuple(q*.55 for q in col)); h=f; wear=min(1.,var*2.4)
    c=n.mix(n.ramp(n.noise(1.1,7,.7,None,.4),[(.46,0),(.7,.75*wear)]),c,tuple(q*.45+.036 for q in col) if dark else tuple(min(1,q*.8+.12) for q in col))    # chalking
    st=n.noise(1.,5,.6,n.scale(n.obj(),(4.,4.,.3))); c=n.mix(n.ramp(st,[(.45,0),(.64,min(1,.85*wear))]),c,tuple(q*.42+.012 for q in col))                             # dirty runs
    chip=n.math('MULTIPLY',n.ramp(n.noise(8.,8,.74),[(.58,0),(.60,1)]),n.ramp(n.noise(.9,3),[(.46,0),(.58,1)])); c=n.mix(n.math('MULTIPLY',chip,.8*wear),c,(.20,.165,.12))
    if plank:
        t,s=n.brick(n.vec(*(plank(n,x,y,z)),0.),6.,.24,.008); c=n.mix(n.math('MULTIPLY',t,.3),c,tuple(q*.6 for q in col)); c=n.mix(n.math('MULTIPLY',s,.6),c,(.02,.015,.01)); h=n.math('SUBTRACT',n.math('MULTIPLY',f,.3),s)
    n.bsdf(c,n.math('ADD',rough-.06,n.math('ADD',n.math('MULTIPLY',f,.2),n.math('MULTIPLY',chip,.2))),0.,n.bump(h,bump,.7),**kw)
def wood(name,a,b,axis='x',sc=1.,rough=.5,plank=None,coat=0.,worn=False):
    n=N(name); v=n.obj(); st=(.7*sc,9*sc,9*sc) if axis=='x' else (9*sc,9*sc,.7*sc); g=n.noise(1.,7,.62,n.scale(v,st),.6); g2=n.noise(1.,3,.5,n.scale(v,tuple(q*4 for q in st)))
    f=n.math('ADD',n.math('MULTIPLY',g,.75),n.math('MULTIPLY',g2,.25)); c=n.ramp(f,[(.3,a),(.7,b)]); h=n.math('MULTIPLY',f,.35)
    if plank:
        x,y,z=n.xyz(); t,s=n.brick(n.vec(x,y,0.),plank[0],plank[1],plank[2]); hs=n.new('HueSaturation'); n.inp(hs,'Color',c); n.inp(hs,'Value',n.math('ADD',.72,n.math('MULTIPLY',t,.5))); c=hs.outputs[0]
        st2=n.ramp(n.noise(.35,5),[(.4,0),(.75,.35)]); c=n.mix(st2,c,tuple(q*.5 for q in a)); c=n.mix(n.math('MULTIPLY',s,.92),c,(.012,.01,.009)); h=n.math('SUBTRACT',h,s)
    if worn:
        dm=n.ramp(n.noise(.55,6,.68,None,.6),[(.5,0),(.62,1)]); c=n.mix(n.math('MULTIPLY',dm,.5),c,tuple(q*.42 for q in a)); rough=n.math('SUBTRACT',rough,n.math('MULTIPLY',dm,.36))     # spray still drying
        tar=n.math('MULTIPLY',n.ramp(n.noise(6.,6,.7),[(.66,0),(.69,1)]),n.ramp(n.noise(.5,3),[(.48,0),(.6,1)])); c=n.mix(n.math('MULTIPLY',tar,.7),c,(.03,.024,.018))
    n.bsdf(c,rough,0.,n.bump(h,.006,.7),Coat_Weight=coat,Coat_Roughness=.08)
def rope(name,a,b):
    n=N(name); f=n.noise(26,3,.6); g=n.noise(.55,4,.6); k=n.ramp(f,[(.35,a),(.65,b)]); k=n.mix(n.ramp(g,[(.4,0),(.7,.6)]),k,tuple(min(1,q*1.5+.012) for q in b)); k=n.mix(n.ramp(g,[(.25,.5),(.45,0)]),k,tuple(q*.5 for q in a)); n.bsdf(k,.85,0.,n.bump(n.noise(60,2),.012,.6))
def canvas(name='canvas',band=False):
    n=N(name); uv0=n.new('UVMap').outputs[0]; oi=n.new('ObjectInfo'); rnd=oi.outputs['Random']     # uv in metres, one offset per sail
    of=n.new('VectorMath',operation='ADD'); n.inp(of,0,uv0); n.inp(of,1,n.vec(0. if band else n.math('MULTIPLY',n.math('FLOOR',n.math('MULTIPLY',rnd,50.)),.61*37),n.math('MULTIPLY',rnd,91.),0.)); uv=of.outputs[0]; u,v,_=n.xyz(uv)
    pu=n.math('DIVIDE',u,.61); fr=n.math('FRACT',pu); sd=n.math('ABSOLUTE',n.math('SUBTRACT',fr,.5)); seam=n.math('LESS_THAN',sd,.05); stitch=n.math('MULTIPLY',n.math('LESS_THAN',n.math('ABSOLUTE',n.math('SUBTRACT',sd,.05)),.008),n.math('GREATER_THAN',n.math('FRACT',n.math('MULTIPLY',v,9.)),.35))
    cid=n.new('TexWhiteNoise',noise_dimensions='1D'); n.inp(cid,'W',n.math('ADD',n.math('FLOOR',n.math('ADD',pu,.5)),n.math('MULTIPLY',n.math('FLOOR',n.math('DIVIDE',v,11.3)),17.))); tone=cid.outputs[0]
    big=n.noise(.13,5,.62,uv); mott=n.noise(.9,8,.7,uv,.6); st=n.noise(1.,6,.62,n.scale(uv,(1.5,.10,1)),.5); mil=n.noise(5.,6,.75,uv); mil2=n.noise(.33,3,.5,uv)
    c=n.ramp(mott,[(.28,(.54,.435,.285)),(.52,(.68,.575,.40)),(.74,(.77,.675,.50))])
    c=n.mix(n.ramp(tone,[(.0,.42),(.45,.05),(1.,0)]),c,(.47,.36,.215)); c=n.mix(n.math('MULTIPLY',rnd,.30),c,(.55,.44,.29))
    c=n.mix(n.ramp(big,[(.42,0),(.72,.55)]),c,(.42,.325,.20)); c=n.mix(n.ramp(st,[(.5,0),(.78,.5)]),c,(.30,.235,.155))
    c=n.mix(n.math('MULTIPLY',n.ramp(mil,[(.56,0),(.7,.55)]),n.ramp(mil2,[(.5,0),(.62,1)])),c,(.17,.15,.11))        # mildew
    c=n.mix(n.math('MULTIPLY',seam,.42),c,(.30,.225,.13)); c=n.mix(n.math('MULTIPLY',stitch,.6),c,(.20,.15,.09))
    if band: c=n.mix(.35,c,(.36,.275,.165))
    crs=n.noise(1.,5,.62,n.scale(uv,(.8,.35,1)),1.6); fold=n.math('ABSOLUTE',n.math('SUBTRACT',n.noise(.32,2,.45,n.scale(uv,(1.,.45,1)),.8),.5)); fold=n.ramp(fold,[(0,0),(.10,1)],'EASE'); wv=n.noise(42,2,.5,uv); pk=n.noise(1.,2,.5,n.scale(uv,(.4,2.6,1)))
    puck=n.math('MULTIPLY',pk,n.ramp(sd,[(.04,1),(.3,0)]))                                             # cloth gathers either side of each seam
    nr=n.bump(n.math('ADD',n.math('ADD',crs,n.math('MULTIPLY',n.math('MULTIPLY',puck,mott),.42)),n.math('MULTIPLY',fold,.16)),.22,.55); nr=n.bump(n.math('ADD',n.math('MULTIPLY',seam,1.),n.math('MULTIPLY',stitch,-.6)),.02,.8,nr); nr=n.bump(wv,.008,.4,nr)
    d=n.new('BsdfDiffuse'); n.inp(d,'Color',c); n.inp(d,'Normal',nr); tr=n.new('BsdfTranslucent'); n.inp(tr,'Color',n.mix(1.,c,(1.,.80,.50),'MULTIPLY')); n.inp(tr,'Normal',nr)
    n.out(n.mixs(n.math('SUBTRACT',.26 if band else .42,n.math('MULTIPLY',seam,.2)),d.outputs[0],tr.outputs[0]))
def flag(name,img):
    n=N(name); t=n.new('TexImage'); t.image=img; f=n.noise(40,2); c=n.mix(n.math('MULTIPLY',n.noise(1.5,5),.25),t.outputs[0],(.3,.25,.2))
    d=n.new('BsdfDiffuse'); n.inp(d,'Color',c); n.inp(d,'Normal',n.bump(f,.01,.4)); tr=n.new('BsdfTranslucent'); n.inp(tr,'Color',c); n.out(n.mixs(.4,d.outputs[0],tr.outputs[0]))
def hammock_mat():
    n=N('hammock'); x,y,z=n.xyz(); w=n.new('TexWhiteNoise',noise_dimensions='2D'); n.inp(w,'Vector',n.vec(n.math('FLOOR',n.math('DIVIDE',x,.268)),n.math('FLOOR',n.math('DIVIDE',y,.3)),0.)); t=w.outputs[0]; f=n.noise(5,7,.7); g=n.noise(.6,4)
    c=n.ramp(t,[(0,(.15,.115,.07)),(.35,(.25,.20,.13)),(.7,(.33,.275,.185)),(1,(.21,.185,.145))]); c=n.mix(n.ramp(f,[(.45,0),(.72,.6)]),c,(.19,.155,.105)); c=n.mix(n.ramp(g,[(.45,0),(.7,.45)]),c,(.25,.215,.155))
    lash=n.math('LESS_THAN',n.math('FRACT',n.math('ADD',n.math('MULTIPLY',z,6.5),n.math('MULTIPLY',t,3.))),.10); c=n.mix(n.math('MULTIPLY',lash,.55),c,(.13,.10,.065))
    n.bsdf(c,.92,0.,n.bump(n.math('SUBTRACT',n.math('MULTIPLY',f,.8),lash),.03,.8))
def build_materials():
    hull_paint()
    painted('stern_paint',(.017,.016,.016),.4,.38,lambda n,x,y,z:(n.math('ADD',x,y),z)); painted('black_paint',(.016,.015,.015),.42,.36); painted('trim_ochre',(.52,.30,.085),.45,.4); painted('trim_dark',(.05,.022,.012),.35)
    painted('inner_paint',(.49,.29,.09),.55,.42,lambda n,x,y,z:(x,z)); painted('port_red',(.36,.042,.024),.5,.3); painted('carriage',(.44,.25,.075),.6,.5); painted('sash',(.60,.53,.40),.5,.3)
    painted('flesh_paint',(.66,.42,.30),.4,.15); painted('shield_red',(.40,.018,.02),.3,.1); painted('shield_blue',(.02,.05,.22),.3,.1); painted('boat_white',(.60,.57,.48),.45,.34); painted('boat_green',(.03,.085,.05),.42,.34); painted('boat_in',(.36,.225,.11),.6,.42); painted('bucket',(.05,.022,.012),.45,.2); painted('lead',(.16,.165,.17),.6,.3); painted('candle',(.8,.75,.6),.5,0)
    hammock_mat(); rope('rope_net',(.10,.08,.055),(.27,.22,.15)); rope('rope_lanyard',(.09,.065,.04),(.23,.17,.10))
    n=N('iron_gun'); f=n.noise(18,6,.6); n.bsdf(n.ramp(f,[(.4,(.018,.018,.02)),(.75,(.045,.036,.03))]),n.math('ADD',.32,n.math('MULTIPLY',f,.2)),.55,n.bump(f,.004,.6))
    n=N('iron'); f=n.noise(12,6); n.bsdf(n.ramp(f,[(.4,(.02,.018,.017)),(.8,(.07,.04,.025))]),.55,.4)
    n=N('gold_leaf'); f=n.noise(5,6,.6); a=n.new('AmbientOcclusion',samples=6); a.inputs['Distance'].default_value=.14; g_=n.ramp(a.outputs['AO'],[(.30,1),(.78,0)]); w=n.math('MULTIPLY',n.ramp(n.noise(13,8,.74),[(.56,0),(.585,1)]),n.ramp(n.noise(1.7,3),[(.45,0),(.58,1)])); c=n.mix(g_,n.ramp(f,[(.35,(.50,.28,.065)),(.65,(.82,.52,.15))]),(.07,.035,.012)); c=n.mix(w,c,(.24,.085,.035)); n.bsdf(c,n.math('ADD',.27,n.math('ADD',n.math('MULTIPLY',f,.25),n.math('MULTIPLY',w,.3))),n.math('SUBTRACT',.9,n.math('MAXIMUM',n.math('MULTIPLY',g_,.6),n.math('MULTIPLY',w,.85))),n.bump(f,.012,.6))
    n=N('brass'); n.bsdf((.72,.46,.15),.2,1.); n=N('copper_old'); f=n.noise(4,6); n.bsdf(n.ramp(f,[(.4,(.30,.13,.06)),(.7,(.12,.10,.07))]),.4,.7)
    n=N('void_black'); n.bsdf((.002,.002,.002),.9)
    n=N('window_glass'); w=n.noise(1.5,2); n.bsdf(n.ramp(w,[(.38,(.008,.011,.013)),(.52,(.03,.035,.033)),(.66,(.09,.075,.05))]),.06,0.,n.bump(n.noise(3.1,3),.09,.8),Specular_IOR_Level=.9)
    n=N('lantern_glass'); g=n.new('BsdfGlass'); n.inp(g,'Color',(.95,.9,.75)); n.inp(g,'Roughness',.03); t=n.new('BsdfTransparent'); n.out(n.mixs(.45,g.outputs[0],t.outputs[0]))
    n=N('grating'); x,y,z=n.xyz(); _,m=n.brick(n.vec(x,y,0.),.15,.15,.035,0.); n.bsdf(n.mix(m,(.008,.007,.006),(.33,.225,.125)),.7,0.,n.bump(m,.05))
    wood('deck_plank',(.30,.245,.175),(.52,.445,.33),'x',1.,.66,(7.,.23,.0085),worn=True); wood('hull_wood',(.17,.09,.04),(.30,.17,.08)); wood('mahogany',(.12,.035,.015),(.24,.08,.03),'x',2.,.3,None,.4)
    wood('spar_wood',(.40,.22,.085),(.60,.37,.16),'z',.8,.38,None,.2)
    painted('mast_ochre',(.52,.30,.09),.46,.38); painted('yard_black',(.018,.016,.015),.45,.38)
    rope('rope_stand',(.012,.010,.008),(.034,.026,.019)); rope('rope_run',(.27,.19,.10),(.44,.33,.19)); rope('rope_cable',(.13,.09,.05),(.25,.18,.10)); painted('block',(.13,.065,.028),.45,.3)
    rope('boltrope',(.36,.28,.17),(.55,.45,.30)); canvas(); canvas('canvas_band',True); canvas('canvas_patch'); flags()
def img(name,A):
    h,w=A.shape[:2]; im=bpy.data.images.new(name,w,h); B=np.ones((h,w,4),np.float32); B[...,:3]=A[::-1]; im.pixels.foreach_set(B.ravel()); im.pack(); return im
def flags():
    R=np.array((.52,.03,.04));B=np.array((.012,.03,.17));W=np.array((.78,.75,.68))
    def union(h,w):
        yy,xx=np.mgrid[0:h,0:w]; y=(yy+.5)/h-.5; x=(xx+.5)/w-.5; A=np.tile(B,(h,w,1)).astype(float); d1=x-y; d2=x+y  # normalised diagonals
        k=.5  # diag half-widths
        A[(abs(d1)<.1)|(abs(d2)<.1)]=W
        up=((x*y>0)); s1=np.where(x>0,1,-1)
        A[(abs(d1+s1*.033)<.033)&(x*y>0)]=R; A[(abs(d2-s1*.033)<.033)&(x*y<0)]=R
        X=x*w/h; A[(abs(X)<.167)|(abs(y)<.167)]=W; A[(abs(X)<.1)|(abs(y)<.1)]=R; return A
    h,w=512,1024; A=np.tile(W,(h,w,1)); yy,xx=np.mgrid[0:h,0:w]; A[(abs(yy-h/2)<h*.066)|(abs(xx-w/2)<h*.066)]=R; A[:int(h*.434),:int(w/2-h*.066)]=union(int(h*.434),int(w/2-h*.066)); flag('ensign',img('white_ensign',A))
    h,w=400,600; A=np.tile(W,(h,w,1)); yy,xx=np.mgrid[0:h,0:w]; A[(abs(yy-h/2)<h*.1)|(abs(xx-w/2)<h*.1)]=R; flag('st_george',img('st_george',A))
_bm=build_materials
def build_materials():
    _bm(); rope('rope_stand_m',(.012,.010,.008),(.034,.026,.019)); painted('canvas_coat',(.10,.09,.075),.7,.4,bump=.03)
def carved(name,col,rough=.45,metal=0.):
    """paint on carving: dirt lies in the hollows, paint thins on the high spots"""
    n=N(name); a=n.new('AmbientOcclusion',samples=6); a.inputs['Distance'].default_value=.16; ao=a.outputs['AO']; f=n.noise(14,6,.6); b=n.noise(2.2,5,.6)
    c=n.mix(n.ramp(ao,[(.30,1),(.82,0)]),col,tuple(q*.22+.008 for q in col)); c=n.mix(n.ramp(b,[(.5,0),(.75,.45)]),c,tuple(q*.72 for q in col)); c=n.mix(n.ramp(n.noise(3.1,7,.72),[(.44,0),(.66,.62)]),c,tuple(q*.42+.03 for q in col)); st=n.noise(1.,5,.6,n.scale(n.obj(),(9.,9.,.9))); c=n.mix(n.ramp(st,[(.48,0),(.66,.5)]),c,tuple(q*.3+.01 for q in col)); chip=n.math('MULTIPLY',n.ramp(n.noise(17,8,.76),[(.555,0),(.575,1)]),n.ramp(n.noise(2.3,3),[(.44,0),(.56,1)])); c=n.mix(n.math('MULTIPLY',chip,.85),c,(.21,.165,.11)); n.bsdf(c,n.math('ADD',rough+.02,n.math('MULTIPLY',f,.2)),metal,n.bump(f,.004,.5))
_bm2=build_materials
def build_materials():
    _bm2(); carved('carved_ochre',(.56,.33,.095)); carved('cherub_white',(.70,.66,.57),.4); carved('drape_blue',(.24,.42,.56)); carved('drape_red',(.42,.03,.025)); carved('leaf_green',(.03,.11,.045)); carved('shield_red',(.46,.022,.02),.35); carved('shield_blue',(.018,.075,.30),.35)

_bm3=build_materials
def build_materials():
    """fittings below decks"""
    _bm3()
    for nm,c,r,v in(('limewash',(.62,.57,.46),.75,.25),('canvas_screen',(.55,.48,.36),.9,.3),('hammock_cloth',(.56,.49,.36),.95,.35),('blanket',(.16,.17,.20),.95,.3),('linen',(.75,.72,.65),.9,.1),('leather_black',(.02,.018,.016),.4,.2),('leather_green',(.03,.10,.06),.45,.2),('leather_red',(.24,.03,.02),.45,.2),('chest_blue',(.05,.09,.13),.6,.4),('sack',(.42,.34,.21),.95,.3),('straw',(.5,.38,.15),.95,.4),('brick',(.30,.09,.05),.85,.4),('shingle',(.24,.22,.19),.9,.6),('chintz',(.50,.32,.28),.9,.4),('paper',(.75,.68,.5),.9,.1),('chart',(.66,.58,.40),.8,.25),('floor_dark',(.022,.022,.022),.35,.25),('floor_light',(.60,.56,.46),.35,.25),('globe',(.30,.33,.22),.35,.5),('glass_green',(.02,.08,.03),.1,.1),('glass_clear',(.45,.48,.48),.08,.05)): painted(nm,c,r,v)
    wood('cask',(.20,.11,.05),(.38,.24,.12));
    for nm,c,r in(('silver',(.75,.74,.70),.22),('pewter',(.32,.32,.31),.45),('powder_copper',(.50,.22,.10),.42)): n=N(nm); n.bsdf(c,r,.9)
    for nm,c,e in(('flame',(1,.55,.18),60.),('embers',(1,.22,.04),6.),('sky_pane',(.62,.76,.92),2.2)): n=N(nm); em=n.new('Emission'); n.inp(em,'Color',c); n.inp(em,'Strength',e); n.out(em.outputs[0])
_bm4=build_materials
def build_materials():
    """clothes, food, tools and papers left lying about"""
    _bm4()
    for nm,c,r,v in(('coat_blue',(.016,.026,.085),.9,.2),('coat_red',(.36,.03,.025),.9,.2),('shirt_white',(.66,.62,.53),.92,.2),('shirt_check',(.20,.27,.38),.92,.2),('trouser_duck',(.52,.45,.33),.95,.3),('kerchief',(.42,.05,.04),.9,.2),('felt_black',(.018,.017,.017),.6,.2),('flag_blue',(.022,.045,.15),.85,.2),('flag_yellow',(.66,.46,.05),.85,.2),('flag_red',(.46,.03,.025),.85,.2),
        ('ink',(.03,.022,.016),.8,.1),('bread',(.44,.25,.10),.85,.3),('biscuit',(.55,.40,.20),.9,.3),('meat',(.30,.075,.05),.5,.3),('cheese',(.68,.48,.16),.6,.2),('onion',(.40,.24,.11),.4,.3),('cabbage',(.14,.26,.07),.6,.3),('apple',(.38,.10,.03),.35,.3),('soup',(.20,.11,.035),.15,.1),('wine',(.06,.004,.008),.06,.1),('puddle',(.10,.08,.055),.06,.1),('water',(.05,.075,.075),.05,.1),('slate',(.05,.055,.06),.6,.2),('chalk',(.68,.68,.64),.95,.1),('sand',(.50,.40,.25),.95,.2),
        ('book_brown',(.16,.07,.03),.55,.3),('book_red',(.24,.03,.025),.5,.3),('book_green',(.04,.10,.06),.5,.3),('wax_red',(.42,.02,.015),.3,.1),('wicker',(.36,.23,.10),.8,.4),('horn',(.50,.34,.14),.3,.3),('coal',(.02,.02,.021),.5,.3),('shaving',(.62,.44,.23),.8,.2),('steel',(.34,.34,.33),.35,.3),('soap',(.50,.42,.26),.6,.2),('stone',(.42,.38,.31),.95,.3),('earthen',(.30,.13,.06),.5,.3)): painted(nm,c,r,v)
