"""Build and export the ships canvas and linens masters with standalone bpy."""
from pathlib import Path
import sys, math, os, json
from math import sin,cos,pi,exp
import bpy
if len(sys.argv) not in (2,3):
    raise SystemExit("Usage: python linen.py fresh_existing_folder [edited.blend]")
dst=Path(sys.argv[1]).resolve(strict=True)
if not dst.is_dir() or any(dst.iterdir()):
    raise ValueError('Supply an empty output folder')
cn,cm=56,48
fn,fm=24,70

def panel(name,n,m,surface):
    v=[surface(i/n,j/m) for j in range(m+1) for i in range(n+1)]
    f=[(k,k+n+1,k+n+2,k+1) for k in range((n+1)*m) if k%(n+1)!=n]
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(v,[],f)
    mesh.update()
    uv=mesh.uv_layers.new(name='Cloth')
    for loop in mesh.loops:
        k=loop.vertex_index
        uv.data[loop.index].uv=(k%(n+1)/n,1-k//(n+1)/m)
    ob=bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(ob)
    return ob

def damask(u,v):
    w=sin(30*u+.7*v)+.42*sin(63*u-.4*v)
    return (1.3*(u-.5),(.018+.023*w)*v+.008*sin(pi*v),-.45*v+.009*v*w)
def smock(u,v):
    q=v*pi
    return ((u-.5)*(.386+.028*sin(q)),.04*cos(q)+.022*sin(21*u+v)*sin(q),-.31*abs(cos(q))+.012*sin(25*u)*sin(q))
def canvas(u,v):
    q=sin(pi*u)*sin(pi*v)
    return (4*u,3*v,.34*q+.029*sin(35*u+5*v)*sin(pi*v)+.016*cos(29*v+3*u)*sin(pi*u))
def cot(u,v):
    return ((u-.5)*1.944,(v-.5)*.66,-sin(pi*u)*(.174+.06*sin(v*pi)+.008*sin(27*u+v)))
specs=[('damask',54,20,damask),('smock',26,40,smock),('canvas',84,62,canvas),('cot',48,20,cot)]
if len(sys.argv)==3:
    bpy.ops.wm.open_mainfile(filepath=str(Path(sys.argv[2]).resolve(strict=True)),use_scripts=False,load_ui=False)
    scene=bpy.data.scenes['Linen']
    bpy.context.window.scene=scene
else:
    scene=bpy.data.scenes.new('Linen')
    bpy.context.window.scene=scene
    scene.frame_end=22
    scene.render.threads_mode='FIXED'
    scene.render.threads=6
    for k,(name,n,m,shape) in enumerate(specs):
        ob=panel(name,n,m,shape)
        ob.location.x=k*6
        pins=ob.vertex_groups.new(name='Bindings')
        for j in range(m+1):
            for i in range(n+1):
                edge=min(i,j,n-i,m-j)
                pin={'damask':j==0,'cot':i in (0,n),'smock':abs(j-m/2)<3,'canvas':edge==0}[name]
                w=1. if pin else {'damask':.14,'cot':.27,'smock':.10,'canvas':.164}[name]
                pins.add([i+j*(n+1)],w,'REPLACE')
        c=ob.modifiers.new('Tension and gravity','CLOTH')
        c.settings.vertex_group_mass=pins.name
        c.settings.quality=6
        c.settings.mass=.22
        c.settings.bending_stiffness=.27
        c.collision_settings.use_collision=False
    scene.frame_set(1)
    bpy.ops.wm.save_as_mainfile(filepath=str(dst/'Linen.blend'),compress=True)
for f in range(1,23):
    scene.frame_set(f)
    bpy.context.evaluated_depsgraph_get().update()
def extract(ob,w,h):
    mesh=ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    vertices=[[round(c,5) for c in v.co] for v in mesh.vertices]
    if len(vertices)!=(w+1)*(h+1):
        raise ValueError('Preserve original grid dimensions and order')
    print(ob.name,len(vertices),[(min(a),max(a)) for a in zip(*vertices)],flush=True)
    return [w,h,vertices]
with (dst/'cloth.json').open('x') as out:
    json.dump({k:extract(scene.objects[k],n,m) for k,n,m,_ in specs},out,allow_nan=False,separators=(',',':'))
sys.stdout.flush()
os._exit(0)
