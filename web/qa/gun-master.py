"""Blender 5.3. Build the installed portrait from a bay --portrait --study capture.
Run with the parent of control/ containing stock.bin. All distances in metres.
"""
import json
import sys
from pathlib import Path
import bpy
import numpy as np
from mathutils import Matrix, Vector

root = Path(sys.argv[1])
view = json.loads((root/'control/report.json').read_text())['reports'][0]
raw = np.fromfile(root/'control/bay.bin','<f4').reshape(-1,14)
stock = np.fromfile(root/'stock.bin','<f4').reshape(-1,12)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
if '--optix' in sys.argv:
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'OPTIX'
    prefs.get_devices()
    for device in prefs.devices:
        device.use = device.type == 'OPTIX'
    scene.cycles.device = 'GPU'
scene.cycles.samples = 96
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 8
scene.render.resolution_x,scene.render.resolution_y = 1920,1080
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.view_settings.exposure = 2.5
scene.world = bpy.data.worlds.new('Cool horizon')
scene.world.color = (.64,.81,1)
bpy.ops.object.camera_add()
cam = scene.camera = bpy.context.object
cam.matrix_world = Matrix(np.array(view['mat']).reshape(4,4).T.tolist())
cam.data.lens = cam.data.sensor_width * view['projection'][0]/2
bpy.ops.object.light_add(type='SUN')
sun = bpy.context.object
sun.rotation_euler = (-Vector(view['sunlight'])).to_track_quat('-Z','Y').to_euler()
sun.data.energy = max(view['sunColor'])
sun.data.color = tuple(np.array(view['sunColor'])/sun.data.energy)
sun.data.angle = .0093

def material(title,metal,rough,height,stretch,colour=None):
    mat=bpy.data.materials.new(title)
    mat.use_nodes=True
    nodes=mat.node_tree.nodes
    link=mat.node_tree.links.new
    bs=nodes['Principled BSDF'].inputs
    bs['Metallic'].default_value=metal
    vec=nodes.new('ShaderNodeVectorMath')
    vec.operation='MULTIPLY'
    vec.inputs[1].default_value=stretch
    link(nodes.new('ShaderNodeTexCoord').outputs['Object'],vec.inputs[0])
    def texture(scale):
        t=nodes.new('ShaderNodeTexNoise')
        t.inputs['Scale'].default_value=scale
        t.inputs['Detail'].default_value=6
        t.inputs['Roughness'].default_value=.66
        link(vec.outputs[0],t.inputs[0])
        return t.outputs['Fac']
    def ramp(x,low,high):
        n=nodes.new('ShaderNodeMapRange')
        link(x,n.inputs[0])
        for i,v in enumerate([.28,.72,low,high],1):
            n.inputs[i].default_value=v
        return n.outputs[0]
    mottling=texture(7)
    relief=texture(95)
    link(ramp(mottling,rough-.145,rough+.155),bs['Roughness'])
    bump=nodes.new('ShaderNodeBump')
    bump.inputs['Distance'].default_value=height
    link(relief,bump.inputs['Height'])
    link(bump.outputs[0],bs['Normal'])
    mult=nodes.new('ShaderNodeVectorMath')
    mult.operation='SCALE'
    if colour:
        mult.inputs[0].default_value=colour
    else:
        tint=nodes.new('ShaderNodeVertexColor')
        tint.layer_name='Stock'
        link(tint.outputs[0],mult.inputs[0])
    link(ramp(mottling,.44,1.45),mult.inputs['Scale'])
    link(mult.outputs[0],bs['Base Color'])
    return mat

def shell(title,xyz,rgb,material,normals=None):
    mesh=bpy.data.meshes.new(title)
    mesh.from_pydata(xyz.tolist(),[],np.arange(len(xyz)).reshape(-1,3).tolist())
    col=mesh.color_attributes.new(name='Stock',type='FLOAT_COLOR',domain='CORNER')
    col.data.foreach_set('color',np.column_stack((rgb,np.ones(len(rgb)))).astype('f').ravel())
    mesh.materials.append(material)
    if normals is not None:
        mesh.polygons.foreach_set('use_smooth',np.ones(len(mesh.polygons),dtype=bool))
        mesh.normals_split_custom_set(normals.tolist())
    obj=bpy.data.objects.new(title,mesh)
    scene.collection.objects.link(obj)
    return obj

# Recover the exact installed transform from the parallel first casting triangles.
start=np.flatnonzero((raw[:,12]==np.float32(.331))&(abs(raw[:,0]-4.7)<.38)&(raw[:,2]<0)&(raw[:,1]>3.4))[0]
A=np.c_[stock[:9600,:3],np.ones(9600)]
matrix=np.linalg.lstsq(A,raw[start:start+3200,:9].reshape(-1,3),rcond=None)[0]
keep=raw[:,12]>=0
for wood in (False,True):
    c=stock[stock[:,11]==wood]
    pos=np.c_[c[:,:3],np.ones(len(c))]@matrix
    first=np.argmin(np.linalg.norm(raw[:,:3]-pos[0],axis=1))
    end=first+len(c)//3
    assert np.max(abs(raw[first:end,:9].reshape(-1,3)-pos))<.00002
    keep[first:end]=False
    mat=material('Carriage ochre',0,.44,.0018,(.12,2.2,1.2)) if wood else material('Oiled casting',.66,.292,.002,(1,1,1))
    obj=shell(mat.name,c[:,:3],c[:,6:9]**2,mat,c[:,3:6])
    obj.matrix_world=Matrix(np.column_stack((matrix,[0,0,0,1])).T.tolist())
    # Short highlights on the pin heads and capsquares.
    bevel=mat.node_tree.nodes.new('ShaderNodeBevel')
    bevel.inputs['Radius'].default_value=.002 if not wood else .003
    bevel.samples=4
    mat.node_tree.links.new(bevel.outputs[0],mat.node_tree.nodes['Bump'].inputs['Normal'])
for metal in (False,True):
    r=raw[keep&((raw[:,13]>.5)==metal)]
    mat=material('Bay iron',.5,.45,.001,(1,1,1)) if metal else material('Planking',0,.49,.0024,(.09,1.4,1.7))
    shell(mat.name,r[:,:9].reshape(-1,3),np.repeat(r[:,9:12],3,axis=0),mat)
# Continuous lay with a transported frame. Never restart twist at a segment joint.
for radius in (.012,.032):
    runs=[]
    for row in raw[(raw[:,12]<0)&np.isclose(raw[:,13],radius)]:
        if not runs or np.linalg.norm(runs[-1][-1]-row[:3])>.0001:
            runs.append([row[:3]])
        if np.linalg.norm(row[:3]-row[3:6])>.0001:
            runs[-1].append(row[3:6])
    curve=bpy.data.curves.new('Laid hemp','CURVE')
    curve.dimensions='3D'
    curve.bevel_depth=radius*.495
    curve.bevel_resolution=2
    curve.use_fill_caps=True
    for run in runs:
        strips=[[],[],[]]
        side=Vector((0,1,0))
        phase=0
        for a,b in zip(run,run[1:]):
            axis=Vector(b-a)
            steps=int(np.ceil(axis.length/(radius*.65)))
            turn=axis.length*2*np.pi/(radius*10.4)
            axis.normalize()
            if abs(side.dot(axis))>.998:
                side=axis.orthogonal()
            up=axis.cross(side).normalized()
            side=up.cross(axis)
            for j in range(steps):
                for i,strip in enumerate(strips):
                    t=phase+turn*j/steps+i*2*np.pi/3
                    pt=Vector(a).lerp(Vector(b),j/steps)+radius*.531*(up*float(np.sin(t))+side*float(np.cos(t)))
                    strip.extend((*pt,1))
            phase+=turn
        for strip in strips:
            if len(strip)<8:
                continue
            line=curve.splines.new('POLY')
            line.points.add(len(strip)//4-1)
            line.points.foreach_set('co',strip)
    curve.materials.append(material('Hemp',0,.79,.0016,(4,4,4),(.36,.245,.13)))
    scene.collection.objects.link(bpy.data.objects.new('Gun tackle',curve))
scene.render.filepath=str((root/'portrait.png').resolve())
if '--save' in sys.argv:
    bpy.ops.wm.save_as_mainfile(filepath=str((root/'Master.blend').resolve()),compress=True)
bpy.ops.render.render(write_still=True)
