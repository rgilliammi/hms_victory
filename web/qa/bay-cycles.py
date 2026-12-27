"""Run in a dedicated Python with bpy, passing the directory from bay.mjs --study.
Ship axes remain Y up. Match solar direction where available. The sky and colour transform remain approximate.
"""
import json
import sys
from pathlib import Path
import bpy
import numpy as np
from mathutils import Matrix, Vector

folder = Path(sys.argv[1])
data = json.loads((folder / 'report.json').read_text())
view = data['reports'][0]
source = np.fromfile(folder / 'bay.bin', dtype='<f4').reshape(-1, 14)
assert len(source) > 10000 and np.isfinite(source).all()
neutral = '--neutral' in sys.argv
target = folder / ('cycles-sky.png' if '--sky' in sys.argv else 'cycles-grey.png' if neutral else 'cycles-daylight.png')
if target.exists():
    raise FileExistsError(target)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 48
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 6
scene.render.resolution_x = data['viewport']['width']
scene.render.resolution_y = data['viewport']['height']
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = 'AgX'
scene.view_settings.exposure = 2.25 if view.get('sunlight') else 3.6
scene.world = bpy.data.worlds.new('Open sky')
scene.world.color = (.68, .81, 1)
bpy.ops.object.camera_add()
cam = scene.camera = bpy.context.object
cam.matrix_world = Matrix(np.array(view['mat']).reshape(4, 4).T.tolist())
cam.data.lens = cam.data.sensor_width * view['projection'][0] / 2
bpy.ops.object.light_add(type='SUN')
sun = bpy.context.object
ray = -Vector(view['sunlight']) if view.get('sunlight') else Vector((.34, -.41, 1))
sun.rotation_euler = ray.to_track_quat('-Z', 'Y').to_euler()
sun.data.energy = 2.8
if view.get('sunColor'):
    rgb = np.asarray(view['sunColor'])
    sun.data.energy = float(rgb.max())
    sun.data.color = tuple(rgb/max(1.e-6,rgb.max()))
if '--sky' in sys.argv or view.get('directSun') is False:
    sun.data.energy = 0
sun.data.angle = .025


def attach(obj, rough, metal, color=None):
    scene.collection.objects.link(obj)
    mat = bpy.data.materials.new(obj.name)
    mat.use_nodes = True
    tree = mat.node_tree
    inputs = tree.nodes.get('Principled BSDF').inputs
    if neutral:
        color, metal, rough = (.35,.35,.35), 0., .75
    if color:
        inputs['Base Color'].default_value = (*color, 1)
    else:
        tint = tree.nodes.new('ShaderNodeVertexColor')
        tint.layer_name = 'Stock'
        tree.links.new(tint.outputs[0], inputs['Base Color'])
    inputs['Roughness'].default_value = rough
    inputs['Metallic'].default_value = metal
    obj.data.materials.append(mat)


# Preserve authored stock colours. Deliberately omit weathering and fake bounce.
for key in range(8):
    batch = source[(source[:,12] >= 0) &
                   (np.clip(source[:,12]*4, 0, 3).astype(int) + 4*(source[:,13]>.5) == key)]
    if not len(batch):
        continue
    mesh = bpy.data.meshes.new('Bay')
    mesh.from_pydata(batch[:,:9].reshape(-1,3).tolist(), [], np.arange(3*len(batch)).reshape(-1,3).tolist())
    colors = mesh.color_attributes.new(name='Stock', type='FLOAT_COLOR', domain='CORNER')
    rgba = np.column_stack((batch[:,9:12], np.ones(len(batch),dtype='f')))
    colors.data.foreach_set('color', np.repeat(rgba,3,axis=0).ravel())
    attach(bpy.data.objects.new('Timber and fittings',mesh), float(batch[:,12].mean()), float(batch[:,13].mean()))

for radius in (.012, .032):
    curve = bpy.data.curves.new('Hemp', 'CURVE')
    curve.dimensions = '3D'
    curve.bevel_depth = radius
    curve.bevel_resolution = 3
    for row in source[(source[:,12]<0) & np.isclose(source[:,13],radius)]:
        line = curve.splines.new('POLY')
        line.points.add(1)
        line.points[0].co = (*row[:3],1)
        line.points[1].co = (*row[3:6],1)
    attach(bpy.data.objects.new('Tackle',curve), .88, 0, (.31,.22,.12))
scene.render.filepath = str(target.resolve())
bpy.ops.render.render(write_still=True)
