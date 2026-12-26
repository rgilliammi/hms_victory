"""Blender 5 Python module. Builds the hanging knee, carved relief, and pinned cot canvas.
Writes into an empty asset directory. Geometry uses local coordinates in metres. The cot simulates along Z, the knee mounts along Y.
"""
import bpy,bmesh,math,sys,os,json
from pathlib import Path
from math import sin,cos,pi
import numpy as np
from PIL import Image
if len(sys.argv) not in (2,3) or not Path(sys.argv[1]).is_dir():
    raise SystemExit("Provide a new, empty output directory")
dst=Path(sys.argv[1])
if (dst/'Shipwright.blend').exists() or (dst/'yard.json').exists() or (dst/'carving.png').exists():
    raise FileExistsError("Choose a fresh output directory")
def model(name,v,f):
 me=bpy.data.meshes.new(name);me.from_pydata(v,[],f);me.update()
 ob=bpy.data.objects.new(name,me);sc.collection.objects.link(ob)
 return ob
def grid(name,w,h,fn):
 vertices=[fn(i/w,j/h) for j in range(h+1) for i in range(w+1)]
 quads=[(k,k+1,k+w+2,k+w+1) for k in range(len(vertices)-w-1) if k%(w+1)!=w]
 ob=model(name,vertices,quads)
 uv=ob.data.uv_layers.new(name='Face')
 for loop in ob.data.loops:
  i=loop.vertex_index
  uv.data[loop.index].uv=(i%(w+1)/w,(i//(w+1))/h)
 return ob
def evaluated(obj):
 dg=bpy.context.evaluated_depsgraph_get();dg.update()
 return obj.evaluated_get(dg).data
w,h=48,12
if len(sys.argv)==3:
    source=Path(sys.argv[2]).resolve(strict=True)
    if source.suffix.lower()!='.blend':raise ValueError('Expected an edited Shipwright master')
    bpy.ops.wm.open_mainfile(filepath=str(source),use_scripts=False,load_ui=False)
    sc=bpy.data.scenes['Yard']
    bpy.context.window.scene=sc
    knee,relief,sling=[sc.objects[k] for k in ('Hanging knee','Petal master','Bed ticking')]
    if len(relief.data.vertices)!=385**2 or len(sling.data.vertices)!=(w+1)*(h+1):
        raise ValueError('Preserve the grid topology and vertex order of the cot and relief')
else:
    sc=bpy.data.scenes.new('Yard')
    bpy.context.window.scene=sc
    sc.render.threads_mode='FIXED';sc.render.threads=6
    # Adzed throat, a heavy landing at the clamp and a soft arris.
    curve=[(0.,0.),(1.,-.04),(1.,-.115)]
    for t in np.linspace(0.,1.,21):
     curve.append((.115+.84*(1-t)**2.38,-.145-.80*t**2.42))
    curve.extend([(.093,-1.01),(0.,-1.01)])
    n=len(curve)
    knee=model('Hanging knee',[(x,y,z) for x in [-.09,.09] for z,y in curve],
     [tuple(range(n)),tuple(reversed(range(n,n*2)))]+[(i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n)])
    bm=bmesh.new();bm.from_mesh(knee.data)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(knee.data);bm.free()
    bevel=knee.modifiers.new('Eased edges','BEVEL');bevel.width=.009;bevel.segments=3;bevel.angle_limit=.42
    # Sculpt on a regular UV domain. Sample the high mesh into tangent space for a shallow relief.
    def carve(u,v):
     x,z=2*u-1,2*v-1
     r=math.hypot(x,z);a=math.atan2(z,x)
     def bell(c,s):return math.exp(-((r-c)/s)**2)
     leaf=(.5+.5*cos(8*a+1.4*r))**.65
     h=.14*bell(.0,.2)+.041*bell(.25,.025)+.021*bell(.865,.022)+.027*bell(.95,.038)
     h+=bell(.535,.215)*(.102*leaf+.019*cos(24*a+4*r)*leaf+.009*sin(83*r+3*a))
     return x,z,h
    relief=grid('Petal master',384,384,carve)
    # Pinned cot side. Z is the gravity axis during the simulation.

    sling=grid('Bed ticking',w,h,lambda u,v:(1.9*(u-.5),.018*sin(11*pi*u+.5*v)*sin(pi*v)+.025*sin(pi*v),-.35*v-.059+.061*(2*u-1)**2))
    pins=sling.vertex_groups.new(name='Bolt rope')
    pins.add([v.index for v in sling.data.vertices if v.index%(w+1) in [0,w] or v.index//(w+1) in [0,h]],1,'REPLACE')
    mod=sling.modifiers.new('Tension','CLOTH');mod.settings.vertex_group_mass=pins.name
    mod.settings.mass=.19;mod.settings.quality=6;mod.settings.bending_stiffness=.32
    mod.collision_settings.use_collision=False
    # Separate the masters for editing without changing their local coordinates.
    knee.location.x=-2.25
    knee.rotation_euler.x=pi/2
    relief.location.x=2.25
    sc.frame_end=17
    sc.frame_set(1)
    bpy.ops.wm.save_as_mainfile(filepath=str((dst/'Shipwright.blend').resolve()),compress=True)
me=evaluated(knee);me.calc_loop_triangles()
asset={'knee':[[[round(a,6) for a in v.co] for v in me.vertices],[list(f.vertices) for f in me.loop_triangles]]}
a=np.array([v.co.z for v in relief.data.vertices]).reshape(385,385)
dy,dx=np.gradient(a,2/384)
normal=np.stack((-dx,-dy,np.ones_like(a)),2)
normal/=np.linalg.norm(normal,axis=2,keepdims=True)
with (dst/'carving.png').open('xb') as out:
    Image.fromarray(np.rint((normal[::-1]+1)*127.5).astype('u1')).save(out,format='PNG')
for frame in range(1,18):sc.frame_set(frame);evaluated(sling)
asset['linen']=[w,h,[[round(a,5) for a in v.co] for v in evaluated(sling).vertices]]
with open(dst/'yard.json','x') as f:json.dump(asset,f,separators=(',',':'))
print('Knee triangles, relief quads, cloth vertices',len(asset['knee'][1]),len(relief.data.polygons),len(asset['linen'][2]),flush=True)
sys.stdout.flush()
# Standalone bpy process only. All output files have already been closed.
os._exit(0)
