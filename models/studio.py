"""Blender 5.3 background script. Supply the extended GLB folder and new studio folder after --."""
import sys
from pathlib import Path
import bpy
from mathutils import Vector

src, out = map(Path, sys.argv[sys.argv.index('--')+1:])
out.mkdir()
props = {'gun','carronade','bell','wheel','rudder','capstan'}
sections = {'hold','orlop','lower','middle','upper','quarter','poop'}


def render(name):
    scene = bpy.context.scene
    meshes = [o for o in scene.objects if o.type == 'MESH']
    assert meshes
    bpy.context.view_layer.update()
    print('Studio', name, len(meshes), flush=True)
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 8
    scene.cycles.use_denoising = True
    prefs = bpy.context.preferences.addons['cycles'].preferences
    try:
        prefs.compute_device_type = 'OPTIX'
        prefs.get_devices()
        if any(d.type == 'OPTIX' for d in prefs.devices):
            for d in prefs.devices:
                d.use = d.type == 'OPTIX'
            scene.cycles.device = 'GPU'
    except TypeError:
        pass
    scene.world = bpy.data.worlds.new("Skylight")
    scene.world.color = (.62,.69,.79)
    scene.render.film_transparent = True
    scene.render.resolution_x = 1200
    scene.render.resolution_y = 720
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.view_settings.exposure = .55
    for vec, power, color in [((3,-4,6),3.6,(1,.86,.66)),((-4,3,3),2.2,(.83,.91,1))]:
        light = bpy.data.lights.new("Key",'SUN')
        light.energy = power
        light.angle = .22
        light.color = color
        obj = bpy.data.objects.new("Sun",light)
        scene.collection.objects.link(obj)
        obj.rotation_euler = Vector(vec).to_track_quat('Z','Y').to_euler()
    camera = bpy.data.cameras.new("Plate")
    camera.type = 'ORTHO'
    cam = bpy.data.objects.new("Plate",camera)
    scene.collection.objects.link(cam)
    scene.camera = cam
    direction = (-.78,-1,.34)
    if name in sections:
        direction = (.27,-.8,1.45)
    if name in props or name.endswith('-obj'):
        direction = (.62,-1,.45)
    if name.startswith('wheel'):
        direction = (1,-.42,.23)
    if name == 'hull-study':
        direction = (-.58,-1,.58)
    if name == 'blender':
        direction = (.83,-1,.42)
    rotation = Vector(direction).to_track_quat('Z','Y')
    cam.rotation_euler = rotation.to_euler()
    # Project the actual vertices so long oblique spars cannot distort framing.
    import numpy as np
    low, high = np.full(3, np.inf), np.full(3, -np.inf)
    for o in meshes:
        if not o.data.vertices:
            continue
        pts = np.empty(len(o.data.vertices)*3,dtype='f')
        o.data.vertices.foreach_get('co',pts)
        mat = np.asarray(rotation.inverted().to_matrix().to_4x4() @ o.matrix_world)
        pts = pts.reshape(-1,3) @ mat[:3,:3].T + mat[:3,3]
        low = np.minimum(low,pts.min(0))
        high = np.maximum(high,pts.max(0))
    width,height,depth = high-low
    camera.ortho_scale = max(width, height*5/3)*1.09
    cam.location = rotation @ Vector((high+low)*.5) + Vector(direction).normalized()*(depth+20)
    scene.render.filepath = str(out/(name+'.png'))
    bpy.ops.render.render(write_still=True)


def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)


for file in sorted(src.glob('*.glb')):
    fresh()
    bpy.ops.import_scene.gltf(filepath=str(file))
    name = file.stem.lower()
    if name == 'victory-fitted':
        bpy.ops.file.pack_all()
        bpy.ops.wm.save_as_mainfile(filepath=str(out/'Victory.blend'), compress=True)
        bpy.ops.wm.open_mainfile(filepath=str(out/'Victory.blend'))
        assert not [im for im in bpy.data.images if im.source=='FILE' and not im.packed_file]
        print('Reopened',len(bpy.context.scene.objects),'objects',flush=True)
        render('blender')
        fresh()
        bpy.ops.import_scene.gltf(filepath=str(file))
    if name in props:
        bpy.ops.wm.obj_export(filepath=str(out/(name+'.obj')),export_materials=False,export_uv=False,export_normals=True)
    render(name)
    if name in props:
        fresh()
        bpy.ops.wm.obj_import(filepath=str(out/(name+'.obj')))
        render(name+'-obj')
fresh()
bpy.ops.wm.stl_import(filepath=str(src/'Hull-study.stl'))
render('hull-study')
fresh()
bpy.ops.wm.usd_import(filepath=str(src.parent/'mobile'/'victory.usdz'))
render('victory')
