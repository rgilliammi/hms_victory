"""Build an editable Ucupaint study from the viewer's white galley screen.

Run with Blender 5.3 and Ucupaint 3.0.2, in a fresh background process.
The packed study never writes to the master maps or to the application.
"""
import hashlib
import json
from pathlib import Path
import sys

import bpy
import numpy as np
from mathutils import Vector

REPO = Path(__file__).resolve().parents[2]
BRUSH = REPO / 'web/src/materials/brush.png'
LAYERS = (('Sheen and wear', '1'), ('Paint and wear', '0'))


def panel(section):
    meta = json.loads((section / 'section.json').read_bytes())
    kind = meta['classes'].index('paint')
    data = np.memmap(section / 'section.bin', mode='r', dtype='<f4', shape=(meta['count'], 24))
    # Isolate the actual rounded mouldings using the same paint palette
    # as galley.js. Exclude the adjacent beam, flue, stove and provisions.
    subset = data[(data[:, 23] == kind) & (data[:, 0] > 15.1) & (data[:, 0] < 17.9)
                  & (abs(data[:, 2]) < 1.8)]
    colors = [[.624, .592, .497], [.734, .688, .586], [.455, .427, .352]]
    hits = [np.max(abs(subset[:, 18:21] - c), axis=1) < .0001 for c in colors]
    if not all(np.any(mask) for mask in hits):
        raise ValueError('Use the revised middle gun deck section with the three paint colours')
    faces = subset[np.any(hits, axis=0)]
    # Eight battens at the two daylights have the same trim paint. They
    # belong to the deck above. Classify each complete rounded box before
    # opening the UV islands, never slice a piece using one triangle corner.
    parts = faces.reshape(-1, 108, 24)
    xyz = parts[:, :, :9].reshape(len(parts), -1, 3)
    lo, hi = xyz.min(axis=1), xyz.max(axis=1)
    vents = ((lo[:, 1] > 5.30) & (hi[:, 1] < 5.38) & (hi[:, 0] < 16.46)
             & (lo[:, 2] > -1.02) & (hi[:, 2] < 1.02))
    if vents.sum() != 8:
        raise ValueError('Check the trim at both light openings before painting')
    faces = parts[~vents].reshape(-1, 24)
    coords = faces[:, :9].reshape(-1, 3)[:, [2, 0, 1]]
    centre = (coords.min(axis=0) + coords.max(axis=0)) * .5
    dims = np.ptp(coords, axis=0)
    if not (3.16 < dims[0] < 3.7 and 1.25 < dims[1] < 2.5 and 1.9 < dims[2] < 2.6):
        raise ValueError('Unexpected shape of the galley screen ' + str(dims))
    vertices, indices = np.unique((coords-centre).round(6), axis=0, return_inverse=True)
    mesh = bpy.data.meshes.new('Middle gun deck | Sash and returns')
    mesh.from_pydata(vertices.tolist(), [], indices.reshape(-1, 3).tolist())
    mesh.update()
    if mesh.validate():
        raise ValueError('Invalid faces in the joined mesh')
    obj = bpy.data.objects.new('Victory | Galley screen', mesh)
    obj['centre_x_y_z_m'] = [float(c) for c in centre[[1, 2, 0]]]
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    rgba = np.ones((len(faces), 4), dtype=np.float32)
    rgba[:, :3] = faces[:, 18:21]
    col = mesh.color_attributes.new(name='Whitewash', type='FLOAT_COLOR', domain='CORNER')
    col.data.foreach_set('color', np.repeat(rgba, 3, axis=0).ravel())
    mesh.uv_layers.new(name='UVMap')
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=.96, island_margin=.0017, margin_method='FRACTION')
    bpy.ops.object.mode_set(mode='OBJECT')
    return obj


def material(obj):
    mat = bpy.data.materials.new('Painted deal | Galley')
    if mat.node_tree is None:
        mat.use_nodes = True
    obj.data.materials.append(mat)
    graph = mat.node_tree
    bsdf = next(n for n in graph.nodes if n.type == 'BSDF_PRINCIPLED')
    new, link = graph.nodes.new, graph.links.new
    wash = new('ShaderNodeVertexColor')
    wash.layer_name = 'Whitewash'
    coords = new('ShaderNodeTexCoord')
    scale = new('ShaderNodeVectorMath')
    scale.operation = 'MULTIPLY'
    scale.inputs[1].default_value = (1.14, 1.14, 1.63)
    tex = new('ShaderNodeTexImage')
    tex.image = bpy.data.images.load(str(BRUSH), check_existing=False)
    tex.image.name = 'Material Maker | Linear brush channels'
    tex.image.colorspace_settings.name = 'Non-Color'
    tex.image.pack()
    tex.image.filepath = '//brush.png'
    tex.projection = 'BOX'
    tex.projection_blend = .14
    link(coords.outputs['Object'], scale.inputs[0])
    link(scale.outputs[0], tex.inputs['Vector'])
    split = new('ShaderNodeSeparateColor')
    link(tex.outputs['Color'], split.inputs[0])

    def remap(index, mult, bias):
        n = new('ShaderNodeMath')
        n.operation = 'MULTIPLY_ADD'
        link(split.outputs[index], n.inputs[0])
        n.inputs[1].default_value = mult
        n.inputs[2].default_value = bias
        return n

    stain = remap(0, .326, 1-.5*.326)
    grain = new('ShaderNodeVectorMath')
    grain.operation = 'SCALE'
    link(wash.outputs[0], grain.inputs[0])
    link(stain.outputs[0], grain.inputs['Scale'])
    rough = remap(2, .84, .42-.531*.84)
    bump = new('ShaderNodeBump')
    bump.inputs['Distance'].default_value = .00069
    link(split.outputs[1], bump.inputs['Height'])
    link(bump.outputs[0], bsdf.inputs['Normal'])
    for node, x, y in [(coords,-1920,180),(scale,-1710,180),(tex,-1490,180),
                       (split,-1190,180),(wash,-952,560),(stain,-952,228),
                       (rough,-952,-25),(bump,-952,-310),(grain,-735,430)]:
        node.location = (x,y)

    result = bpy.ops.wm.y_quick_ypaint_node_setup(
        tree_name='Victory | Whitewash', target_bsdf_name=bsdf.name, enable_metallic=False,
        enable_color=True, enable_roughness=True, enable_height=False, enable_normal=False)
    assert 'FINISHED' in result
    node = next(n for n in graph.nodes if n.type == 'GROUP' and n.node_tree.yp.is_ypaint_node)
    assert [ch.name for ch in node.node_tree.yp.channels] == ['Color', 'Roughness']
    for name, channel in LAYERS:
        result = bpy.ops.wm.y_new_layer(name=name, type='IMAGE', channel_idx=channel,
                                        uv_map='UVMap', width=2048, height=2048)
        assert 'FINISHED' in result
        image = bpy.data.images[name]
        # Completely untouched generated images have no allocated pixel buffer
        # in background Blender. Materialize their transparent first pixel.
        image.filepath_raw = '//' + name + '.png'
        image.pixels[3] = 0
        image.update()
        image.pack()
        assert image.packed_file
    node.location = (-400,360)
    bsdf.location = (40,360)
    # Wire the foundation after the add-on has built both layer groups.
    # The quick setup can replace sockets as it initializes the channels.
    link(grain.outputs[0], node.inputs['Color'])
    link(rough.outputs[0], node.inputs['Roughness'])
    link(node.outputs['Color'], bsdf.inputs['Base Color'])
    link(node.outputs['Roughness'], bsdf.inputs['Roughness'])
    for n in graph.nodes:
        if n.type == 'OUTPUT_MATERIAL':
            n.location = (390,360)
            link(bsdf.outputs[0], n.inputs['Surface'])
    assert sum(n.type == 'BSDF_PRINCIPLED' for n in graph.nodes) == 1
    assert node.inputs['Color'].is_linked and node.inputs['Roughness'].is_linked
    assert len(node.node_tree.yp.layers) == 2
    return mat


def set_view(obj):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 1000
    scene.render.resolution_percentage = 100
    scene.world = bpy.data.worlds.new('Neutral studio')
    scene.world.color = (.27, .26, .24)
    cam = bpy.data.objects.new('Screen study', bpy.data.cameras.new('Gallery lens'))
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = (-3.26, -5.79, 1.31)
    cam.rotation_euler = (Vector((0, -.27, 0))-cam.location).to_track_quat('-Z', 'Y').to_euler()
    # Fit every stile, including the near foot. Resolve lens shift in
    # fractions of sensor width for the landscape studio camera.
    bpy.context.view_layer.update()
    inv = cam.matrix_world.inverted() @ obj.matrix_world
    points = np.array([tuple(inv @ v.co) for v in obj.data.vertices])
    projected = -points[:, :2] / points[:, 2:3]
    aspect = scene.render.resolution_y / scene.render.resolution_x
    fit = .87 * np.min(np.array([1., aspect]) / np.ptp(projected, axis=0))
    shift = (projected.min(axis=0) + projected.max(axis=0)) * (.5 * fit)
    cam.data.lens = fit * cam.data.sensor_width
    cam.data.shift_x, cam.data.shift_y = shift
    assert np.max(np.abs((projected * fit - shift) / [1., aspect])) < .44
    for title, origin, watts, width in [('Raking light', (-2.9,-2.4,2.45), 250, 1.55),
                                         ('Fill', (1.56,-2.01,.76), 70, 3),
                                         ('Inside', (1.0,2.5,2.56), 220, 1.8)]:
        light = bpy.data.lights.new(title, type='AREA')
        light.energy, light.size = watts, width
        lamp = bpy.data.objects.new(title, light)
        scene.collection.objects.link(lamp)
        lamp.location = origin
        lamp.rotation_euler = (-lamp.location).to_track_quat('-Z', 'Y').to_euler()
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            space = area.spaces.active
            space.overlay.show_overlays = False
            space.region_3d.view_rotation = cam.rotation_euler.to_quaternion()
            space.region_3d.view_distance = 4.6
            space.region_3d.view_location = (0, -.2, 0)
            space.shading.color_type = 'VERTEX'
            space.show_region_ui = True
    scene.tool_settings.image_paint.mode = 'IMAGE'
    scene.tool_settings.image_paint.canvas = bpy.data.images['Paint and wear']
    scene.tool_settings.image_paint.seam_bleed = 2
    obj['brush_sha256'] = hashlib.sha256(BRUSH.read_bytes()).hexdigest()
    bpy.data.texts.new('Start here').write(
        'Victory 1805   /   Whitewash study\n\n'
        'This is the galley screen from the middle gun deck in metres.\n'
        'The open spaces are glazing apertures. The glass and dresser are separate fittings.\n'
        'In Material Preview, select the screen and use the Ucupaint panel in the sidebar.\n'
        'Paint and wear is the active transparent colour layer. Sheen and wear controls roughness.\n'
        'The original Material Maker brush texture is packed below both layers.\n'
        'Pack edited images before saving a new copy. This study cannot modify the ship automatically.\n')


def main():
    section, target = (Path(p).resolve() for p in sys.argv[sys.argv.index('--')+1:])
    if target.exists() or target.suffix != '.blend' or target.is_relative_to(REPO):
        raise FileExistsError('Use a new .blend filename outside the checkout')
    if 'y_quick_ypaint_node_setup' not in dir(bpy.ops.wm):
        raise RuntimeError('Enable Ucupaint 3.0.2')
    # Start with a fresh background scene. Never operate on an open master.
    if bpy.data.filepath or not bpy.app.background:
        raise RuntimeError('Use background mode with no file loaded')
    scene = bpy.context.scene
    for item in list(scene.collection.objects):
        scene.collection.objects.unlink(item)
    for collection in list(scene.collection.children):
        scene.collection.children.unlink(collection)
    obj = panel(section)
    material(obj)
    set_view(obj)
    assert not target.exists()
    print('Screen', len(obj.data.polygons), 'triangles', tuple(obj.dimensions))
    assert 'FINISHED' in bpy.ops.wm.save_as_mainfile(filepath=str(target), compress=True)


if __name__ == '__main__':
    main()
