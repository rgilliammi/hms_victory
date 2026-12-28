"""Blender 5.x. Run after gun-stock.mjs. Bake an assembled-gun cavity, finish and relief atlas."""
import sys
from pathlib import Path
import bpy
import numpy as np
from PIL import Image

root = Path(sys.argv[1])
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
if '--optix' in sys.argv:
    prefs.compute_device_type = 'OPTIX'
    prefs.get_devices()
    for device in prefs.devices:
        device.use = device.type == 'OPTIX'
    scene.cycles.device = 'GPU'
scene.cycles.samples = 4
stock = np.fromfile(root/'stock.bin','<f4').reshape(-1,12)
xyz, idx = np.unique(stock[:,:3].round(6),axis=0,return_inverse=True)
idx = idx.reshape(-1,3)
tri = xyz[idx]
valid = np.linalg.norm(np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]),axis=1)>1e-10
m = bpy.data.meshes.new('24 pounder')
m.from_pydata(xyz.tolist(),[],idx[valid].tolist())
m.update()
obj = bpy.data.objects.new('Middle battery',m)
scene.collection.objects.link(obj)
bpy.context.view_layer.objects.active = obj
obj.select_set(True)
m.polygons.foreach_set('use_smooth',np.ones(len(m.polygons),dtype=bool))
corners = stock.reshape(-1,3,12)[valid].reshape(-1,12)
m.normals_split_custom_set(corners[:,3:6].tolist())
m.uv_layers.new(name='Fitting')
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=1.24,island_margin=.002,margin_method='ADD',rotate_method='AXIS_ALIGNED')
bpy.ops.object.mode_set(mode='OBJECT')
uv = np.zeros((len(m.loops),2),dtype='f')
m.uv_layers.active.data.foreach_get('uv',uv.ravel())
out = np.zeros((len(idx),3,2),dtype='f')
out[valid] = uv.reshape(-1,3,2)
assert np.isfinite(out).all() and uv.max()<=1.001 and uv.min()>=-.001
np.rint(out.clip(0,1)*65535).astype('<u2').tofile(root/'fitting.bin')
print('atlas',len(m.polygons),uv.min(),uv.max(),flush=True)
size = 2048
img = bpy.data.images.new('Wear',size,size,float_buffer=True)
img.colorspace_settings.name = 'Non-Color'
# A shared exposure bake catches shadows from bolts on cheeks, hoops on the
# barrel and the dark crescent where the quoin seats below the breech.
for wood in (False,True):
    mat=bpy.data.materials.new('Ochre' if wood else 'Black iron')
    m.materials.append(mat)
    mat.use_nodes=True
    tree=mat.node_tree
    def node(op):
        return tree.nodes.new('ShaderNode'+op)
    def link(a,b):
        tree.links.new(a,b)
    def noise(scale,coord):
        t=node('TexNoise')
        link(coord,t.inputs['Vector'])
        t.inputs['Scale'].default_value=scale
        t.inputs['Detail'].default_value=5
        t.inputs['Roughness'].default_value=.68
        return t.outputs['Fac']
    def stretch(x):
        v=node('VectorMath')
        v.operation='MULTIPLY'
        link(node('TexCoord').outputs['Object'],v.inputs[0])
        v.inputs[1].default_value=x
        return v.outputs[0]
    def contrast(x,amount):
        v=node('Math')
        v.operation='MULTIPLY_ADD'
        link(x,v.inputs[0])
        v.inputs[1].default_value=amount
        v.inputs[2].default_value=.5-.5*amount
        v.use_clamp=True
        return v.outputs[0]
    ao=node('AmbientOcclusion')
    ao.samples=24
    ao.inputs['Distance'].default_value=.17
    macro=noise(5,stretch((.48,3,2) if wood else (1,1,1)))
    micro=noise(55,stretch((.11,2.8,1.9) if wood else (1,1,1)))
    pack=node('CombineXYZ')
    for channel,value in enumerate([ao.outputs['AO'],contrast(macro,3.6),contrast(micro,3.1)]):
        link(value,pack.inputs[channel])
    emit=node('Emission')
    link(pack.outputs[0],emit.inputs[0])
    link(emit.outputs[0],tree.nodes['Material Output'].inputs['Surface'])
    dst=node('TexImage')
    dst.image=img
    tree.nodes.active=dst
m.polygons.foreach_set('material_index',corners[::3,11].astype('i'))
bpy.ops.object.bake(type='EMIT',margin=6,margin_type='EXTEND')
pix=np.empty(size*size*4,'f')
img.pixels.foreach_get(pix)
pixels=pix.reshape(size,size,4)[::-1,:,:3]
assert pixels.std()>.09
Image.fromarray(np.rint(255*pixels.clip(0,1)).astype('uint8')).save(root/'fitting.webp',lossless=True,method=3)
print('Finished',pixels.mean((0,1)))
