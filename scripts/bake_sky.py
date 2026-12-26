"""Fair-weather cumulus as true volumes, baked once to a panorama (cache/clouds.exr). env: W=width SPP="""
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from preview import *; clean()
from materials import N; import openvdb,time; from seaworld import SUN_AZ,SUN_EL,sky_node,sundir
t0=time.time(); R=np.random.default_rng(1805); h=45.; HALF=34000.; Z0,Z1=760.,2000.; n=int(2*HALF/h); nz=int((Z1-Z0)/h)
D=np.full((n,n,nz),150.,np.float32); zs=Z0+h*(np.arange(nz)+.5); sd=sundir(); k=0; BASE=900.
wind=np.array([.82,-.57])/math.hypot(.82,.57); side=np.array([-wind[1],wind[0]])
while k<900:
    c=R.uniform(-HALF+2500,HALF-2500,2); d=math.hypot(*c)
    if .5+.5*math.sin(2*math.pi*(c@side)/5200+1.1*math.sin(c@wind/7000))<R.random()*.9: continue          # loose cloud streets down the wind
    v=np.array([c[0],c[1],1100.]); v/=np.linalg.norm(v)
    if v@sd>math.cos(math.radians(15)) or d<3200: continue                                                   # keep the sun clear
    k+=1; S=min(R.lognormal(5.75,.45),700)
    for i in range(int(14+S/16)):
        a=R.uniform(0,2*math.pi); q=math.sqrt(R.random())*S*1.25; p=c+wind*q*math.cos(a)*1.25+side*q*math.sin(a)*.8; r=S*R.uniform(.16,.40)*(1.12-.55*q/(S*1.25)); z=BASE+r*.35+R.random()**1.4*S*.72*(1-(q/(S*1.3))**2)
        i0=((p-r-140+HALF)/h).astype(int); i1=((p+r+140+HALF)/h).astype(int)+1; i0=np.maximum(i0,0); i1=np.minimum(i1,n)
        if (i1<=i0).any(): continue
        x=-HALF+h*(np.arange(i0[0],i1[0])+.5)-p[0]; y=-HALF+h*(np.arange(i0[1],i1[1])+.5)-p[1]; f=np.sqrt(x[:,None,None]**2+y[None,:,None]**2+((zs-z)[None,None])**2)-r; E=D[i0[0]:i1[0],i0[1]:i1[1]]; np.minimum(E,f.astype(np.float32),out=E)
D=np.maximum(D,(BASE-zs)[None,None].astype(np.float32)*1.6); G=np.clip(.5-D/300.,0,1).astype(np.float32); print('built field',time.time()-t0,'cover',float((G.max(2)>.4).mean()))
g=openvdb.FloatGrid(0.); g.copyFromArray(G,tolerance=0.); g.name='density'; g.gridClass=openvdb.GridClass.FOG_VOLUME; T=openvdb.createLinearTransform(h); T.postTranslate((-HALF,-HALF,Z0)); g.transform=T
os.makedirs('cache',exist_ok=True); fn=os.path.abspath('cache/clouds.vdb'); openvdb.write(fn,grids=[g]); vd=bpy.data.volumes.new('Clouds'); vd.filepath=fn; o=bpy.data.objects.new('Clouds',vd); bpy.context.scene.collection.objects.link(o)
m=N('cloud'); at=m.new('Attribute'); at.attribute_name='density'; p=m.obj()
# cauliflower heads: rounded cells push the surface out, their seams and fine noise eat it back
wb=m.new('TexNoise'); m.inp(wb,'Vector',p); m.inp(wb,'Scale',.006); m.inp(wb,'Detail',3.); wv=m.new('VectorMath',operation='MULTIPLY_ADD'); m.inp(wv,0,wb.outputs[1]); wv.inputs[1].default_value=(90,90,90); m.t.links.new(p,wv.inputs[2])
vo=m.new('TexVoronoi',feature='F1'); m.inp(vo,'Vector',wv.outputs[0]); m.inp(vo,'Scale',.0058); m.inp(vo,'Detail',3.); m.inp(vo,'Roughness',.55); er=m.math('ADD',m.math('MULTIPLY',vo.outputs['Distance'],.62),m.math('MULTIPLY',m.math('SUBTRACT',m.noise(.0034,8,.66,p),.5),1.35))
dn=m.ramp(m.math('SUBTRACT',at.outputs['Fac'],m.math('ADD',er,-.01)),[(.0,0),(.10,.55),(.35,1)])
s=m.new('VolumeScatter'); m.inp(s,'Color',(.995,.996,.998)); m.inp(s,'Density',m.math('MULTIPLY',dn,.021)); s.inputs['Anisotropy'].default_value=.55; m.out(s.outputs[0],1); vd.materials.append(bpy.data.materials['cloud'])
S=bpy.context.scene; w=bpy.data.worlds.new('Sky'); S.world=w; nt=w.node_tree; nt.nodes.clear(); ou=nt.nodes.new('ShaderNodeOutputWorld'); b=nt.nodes.new('ShaderNodeBackground'); nt.links.new(sky_node(nt).outputs[0],b.inputs[0]); nt.links.new(b.outputs[0],ou.inputs[0])
W=int(os.environ.get('W','2048')); setup(int(os.environ.get('SPP','64')),(W,W//4)); c=S.cycles; c.volume_bounces=36; c.max_bounces=36; c.adaptive_threshold=.03; S.render.film_transparent=True; c.sample_clamp_indirect=0
cd=bpy.data.cameras.new('pano'); cd.type='PANO'; q=cd if hasattr(cd,'panorama_type') else cd.cycles; q.panorama_type='EQUIRECTANGULAR'; q.latitude_min=0; q.latitude_max=math.pi/2; q.longitude_min=-math.pi; q.longitude_max=math.pi; cd.clip_end=1e6; co=bpy.data.objects.new('pano',cd); co.location=(0,0,20); co.rotation_euler=(math.pi/2,0,0); S.collection.objects.link(co)
S.camera=co; S.render.image_settings.file_format='OPEN_EXR'; S.render.image_settings.color_mode='RGBA'; S.render.image_settings.color_depth='16'; S.render.filepath=os.path.abspath('cache/clouds.exr'); bpy.ops.render.render(write_still=True); print('built sky',time.time()-t0)
