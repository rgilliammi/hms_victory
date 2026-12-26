"""Run in Blender's Python with a fresh factory scene. Local coordinates are width, height and relief."""
import bpy, math, struct, sys
from pathlib import Path
from math import pi,sin,cos
target=Path(sys.argv[-1]).resolve()
assert not target.exists()
bpy.ops.wm.read_factory_settings(use_empty=True)
def surface(name,fn,n,m):
    v=[fn(i/n,j*2*pi/m) for i in range(n+1) for j in range(m)]
    f=[]
    for i in range(n):
        for j in range(m):
            a=i*m+j;b=i*m+(j+1)%m
            f.append((a,b,b+m,a+m))
    f.extend([tuple(reversed(range(m))), tuple(range(n*m,n*m+m))])
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(v,[],f)
    mesh.update()
    ob=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(ob)
    mod=ob.modifiers.new('Carved edge','SUBSURF')
    mod.levels=1
    for face in mesh.polygons:face.use_smooth=True
# Lobed acanthus leaves with rolled points and a relief rib.
def leaf(s,i):
    def at(t,a):
        u=t*(1-i*.085)
        width=(.008+.136*sin(pi*t**1.32)**.78)*(1+.16*sin(t*9*pi))*(1-.12*i)
        reach=(.43-.068*i)*s
        x=reach*(1-cos(u*2.03))*.69
        y=.03+i*.166+u*(1-.156*i)-.082*t**8
        q=cos(a)
        z=.013+.026*sin(pi*t)+.052*t**7+width*(sin(a)*.35+.32*abs(q)**2+.39*math.exp(-q*q*42))
        return x+width*q,y-width*q*reach*t,z
    surface('Acanthus',at,22,14)
for s in (-1,1):
    for i in range(3):leaf(s,i)
surface('Midrib',lambda t,a:(.04*(1-.87*t)*cos(a),t,.052+.033*sin(a)*(1-.8*t)),14,10)
# Deeply undercut spiral, fluted across the face.
def volute(t,a):
    h=t*2*pi*1.36
    r=.47*(1-t)**1.17+.025
    w=.021+.033*sin(pi*t)**.53
    return ((r+w*cos(a))*cos(h),(r+w*cos(a))*sin(h),.01+w*sin(a)*(1+.14*cos(6*a)))
surface('Scroll',volute,48,16)
# Pierced screen divider with shoulders and pointed feet
def screen(t,a):
    w=.014+.009*math.exp(-((t-.87)/.044)**2)+.016*(abs(t*2-1)**16)+.006*math.exp(-((t-.095)/.031)**2)
    return w*math.copysign(abs(cos(a))**.33,cos(a)),.428*t,.012*math.copysign(abs(sin(a))**.34,sin(a))
surface('Divider',screen,36,8)
bpy.context.view_layer.update()
graph=bpy.context.evaluated_depsgraph_get()
with target.open('xb') as out:
 for name in ('Acanthus','Scroll','Divider'):
    verts=[]
    for obj in bpy.context.scene.objects:
        if not (obj.name.startswith(name) or name=='Acanthus' and obj.name=='Midrib'):continue
        ev=obj.evaluated_get(graph)
        g=ev.to_mesh()
        g.calc_loop_triangles()
        for tri in g.loop_triangles:
            for i in tri.vertices:
                p=g.vertices[i]
                verts.extend([*p.co,*p.normal])
        ev.to_mesh_clear()
    assert verts and all(math.isfinite(v) for v in verts)
    print(name,len(verts)//18)
    out.write(struct.pack('<I',len(verts)//6))
    out.write(struct.pack('<%df'%len(verts),*verts))
