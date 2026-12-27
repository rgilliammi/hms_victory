"""Run with Blender 5.3 bpy and NumPy, using the study from qa/underway.mjs."""
import argparse
import json
import math
from pathlib import Path
import sys
import tempfile

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from models import export
import seaworld


def xyz(p):
    return Vector((p[0], -p[2], p[1]))


def setup(study, width, samples):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 6
    scene.cycles.sample_clamp_indirect = 6
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for kind in ('OPTIX', 'CUDA', 'HIP', 'METAL'):
        try:
            prefs.compute_device_type = kind
            prefs.refresh_devices()
            if any(d.type == kind for d in prefs.devices):
                for d in prefs.devices:
                    d.use = d.type == kind
                scene.cycles.device = 'GPU'
                break
        except (TypeError, RuntimeError):
            continue
    scene.render.resolution_percentage = 100
    scene.render.resolution_x = width
    scene.render.resolution_y = round(width * study['height'] / study['width'])
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    with tempfile.TemporaryDirectory() as work:
        model = export.Model()
        for entry in export.scene():
            model.add(*entry)
        path = Path(work) / 'ship.glb'
        model.save(path)
        bpy.ops.import_scene.gltf(filepath=str(path))
    # Shader bevel for highlight edges without changing the game mesh.
    for mat in bpy.data.materials:
        if not mat.node_tree:
            continue
        tree = mat.node_tree
        for node in list(tree.nodes):
            if node.type != 'BSDF_PRINCIPLED':
                continue
            if mat.name in ('hull', 'wood', 'carved', 'metal', 'gold'):
                bevel = tree.nodes.new('ShaderNodeBevel')
                bevel.inputs['Radius'].default_value = .007
                bevel.samples = 3
                tree.links.new(bevel.outputs[0], node.inputs['Normal'])
            if mat.name in ('sail','canvas','cloth'):
                node.inputs['Sheen Weight'].default_value = .22
                node.inputs['Transmission Weight'].default_value = .11
    w = study['weather']
    hour = (w['time']/60 - 6.35)/11.2
    if not 0 < hour < 1:
        raise ValueError('The reference sky requires daylight')
    seaworld.SUN_EL = min(41,42*math.sin(hour*math.pi)-1)
    seaworld.SUN_AZ = seaworld.HEAD + 13 + 180*hour
    world = scene.world = bpy.data.worlds.new('Daylight')
    tree = world.node_tree
    tree.nodes.clear()
    sky = seaworld.sky_node(tree)
    sky.sun_disc = False
    background = tree.nodes.new('ShaderNodeBackground')
    background.inputs[1].default_value = .31
    tree.links.new(sky.outputs[0],background.inputs[0])
    tree.links.new(background.outputs[0],tree.nodes.new('ShaderNodeOutputWorld').inputs[0])
    bpy.ops.object.light_add(type='SUN')
    light = bpy.context.object
    light.rotation_euler = (-Vector(seaworld.sundir())).to_track_quat('-Z','Y').to_euler()
    light.data.energy = 4.6
    light.data.color = (1,.88,.72)
    light.data.angle = math.radians(.54)
    seaworld.ocean(.235,1.018,swell=w['swell'],speed=study['records'][0]['knots'])
    bpy.ops.object.camera_add()
    cam = scene.camera = bpy.context.object
    cam.data.clip_end = 100000
    cam.data.sensor_fit = 'VERTICAL'
    return scene, cam


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('study', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--width', type=int, default=1280)
    parser.add_argument('--samples', type=int, default=12)
    args = parser.parse_args()
    data = json.loads(args.study.read_text())
    args.output.mkdir()
    scene,cam = setup(data,args.width,args.samples)
    for record in data['records']:
        name = record['name']
        if name not in ('03-Bow','01-Broadside','07-Stern','02-Overhead'):
            continue
        cam.location = xyz(record['pos'])
        cam.rotation_euler = (xyz(record['target'])-cam.location).to_track_quat('-Z','Y').to_euler()
        cam.data.lens = .5*cam.data.sensor_height/math.tan(math.radians(record['fov']/2))
        scene.render.filepath = str((args.output/(name+'.png')).resolve())
        bpy.ops.render.render(write_still=True)


if __name__=='__main__':
    main()
