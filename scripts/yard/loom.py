"""Build and export the Victory hanging and ostrich plume masters with standalone bpy."""
from pathlib import Path
import sys, math, os, json
from math import sin,cos,pi,exp
import bpy
if len(sys.argv) not in (2,3):
    raise SystemExit("Usage: python loom.py fresh_existing_folder [edited.blend]")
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

def folds(u,v):
    # Compressed gathering at a knotted cord. The fullness returns at the foot.
    t=exp(-((v-.536)/.218)**2)
    w=.654-.346*t+.011*sin(9*v)-.078*v
    phase=2*pi*(6*u+.073*sin(9*u+5*v)+.121*sin(10*u-5*v)*v)
    x=.023+u*w+.022*sin(5*v)+.015*v*cos(10*u+5*v)
    y=.073+.072*t+.028*v+(.041+.019*v)*cos(phase)+.008*sin(2*phase)+.014*sin(17*v+u*6)*v
    z=-1.50*v-.018*(sin(6*pi*u)**2)*(1-v)+.037*v*v*sin(26*u+.47)+.006*sin(3*phase+4*v)*v
    return x,y,z
def plume(u,v):
    # Local x across the shaft, y out of the taffrail, z along the feather.
    k=abs(2*u-1)
    t=max(0.,(v-.654)/.346)*2.82
    f=48*v-5*k
    w=.043+.163*(min(v/.52,1)**.72)*(1-.80*max(v-.80,0)/.20)
    w*=1+.075*cos(f)+.041*sin(2.2*f)
    x=(2*u-1)*w+.025*sin(v*3.7)
    depth=(1-k*k)*(.052+.017*cos(4*v))+.013*exp(-(k/.096)**2)+.007*sin(f)*k
    along=.105*k*(.35+.65*v)
    y=.04*v+.132*(1-cos(t))+depth*cos(t)-along*sin(t)
    z=1.297*min(v,.654)+.143*sin(t)-depth*sin(t)-along*cos(t)
    return x,y,z
if len(sys.argv)==3:
    bpy.ops.wm.open_mainfile(filepath=str(Path(sys.argv[2]).resolve(strict=True)),use_scripts=False,load_ui=False)
    scene=bpy.data.scenes['Fittings']
    bpy.context.window.scene=scene
    fabric,quill=[scene.objects[k] for k in ('Cot hanging','Curled plume')]
else:
    scene=bpy.data.scenes.new('Fittings')
    bpy.context.window.scene=scene
    scene.frame_end=16
    scene.render.threads_mode='FIXED'
    scene.render.threads=5
    fabric=panel('Cot hanging',cn,cm,folds)
    pins=fabric.vertex_groups.new(name='Rings and tie')
    for i in range((cn+1)*(cm+1)):
        j=i//(cn+1)
        if j in (0,26):
            pins.add([i],1.,'REPLACE')
        elif j in (1,25,27):
            pins.add([i],.64,'REPLACE')
        elif j>38:
            pins.add([i],.15,'REPLACE')
    cloth=fabric.modifiers.new('Gravity','CLOTH')
    cloth.settings.vertex_group_mass=pins.name
    cloth.settings.quality=7
    cloth.settings.mass=.17
    cloth.settings.bending_stiffness=.28
    cloth.collision_settings.use_collision=False
    quill=panel('Curled plume',fn,fm,plume)
    quill.location.x=-.61
    scene.frame_set(1)
    bpy.ops.wm.save_as_mainfile(filepath=str(dst/'Fittings.blend'),compress=True)
for f in range(1,17):
    scene.frame_set(f)
    bpy.context.evaluated_depsgraph_get().update()
def extract(ob,w,h):
    mesh=ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    vertices=[[round(c,5) for c in v.co] for v in mesh.vertices]
    if len(vertices)!=(w+1)*(h+1):
        raise ValueError('Preserve original grid dimensions and order')
    print(ob.name,len(vertices),[(min(a),max(a)) for a in zip(*vertices)],flush=True)
    return [w,h,vertices]
with (dst/'fittings.json').open('x') as out:
    json.dump(dict(drape=extract(fabric,cn,cm),feather=extract(quill,fn,fm)),out,allow_nan=False,separators=(',',':'))
sys.stdout.flush()
os._exit(0)
