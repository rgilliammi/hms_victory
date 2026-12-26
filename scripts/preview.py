"""quick look renders. args: out samples resx resy cam... after --"""
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from core import *
def setup(samples=48,res=(1280,800),clay=False):
    S=bpy.context.scene; S.render.engine='CYCLES'; p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='OPTIX'; p.get_devices()
    for d in p.devices: d.use=(d.type=='OPTIX')
    c=S.cycles; c.device='GPU'; c.samples=samples; c.use_adaptive_sampling=True; c.adaptive_threshold=.02; c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'; c.denoising_use_gpu=True
    S.render.resolution_x,S.render.resolution_y=res; S.render.image_settings.file_format='PNG'; S.render.use_persistent_data=True; S.render.threads_mode='FIXED'; S.render.threads=6
def sky(strength=.5,sun=4.,rot=(50,0,-140)):
    w=bpy.data.worlds.new('W'); bpy.context.scene.world=w; nt=w.node_tree; nt.nodes.clear(); o=nt.nodes.new('ShaderNodeOutputWorld'); b=nt.nodes.new('ShaderNodeBackground'); b.inputs[0].default_value=(.55,.68,.85,1); b.inputs[1].default_value=strength; nt.links.new(b.outputs[0],o.inputs[0])
    l=bpy.data.lights.new('Sun','SUN'); l.energy=sun; l.angle=.02; l.color=(1,.93,.82); q=bpy.data.objects.new('Sun',l); q.rotation_euler=[math.radians(a) for a in rot]; bpy.context.scene.collection.objects.link(q); return q
def cam(loc,tgt,lens=50,name='Cam',fstop=None,focus=None):
    c=bpy.data.cameras.new(name); c.lens=lens; c.clip_end=5000; c.clip_start=.05; o=bpy.data.objects.new(name,c); o.location=loc; o.rotation_euler=(V(tgt)-V(loc)).to_track_quat('-Z','Y').to_euler(); bpy.context.scene.collection.objects.link(o)
    if fstop: c.dof.use_dof=True; c.dof.aperture_fstop=fstop; c.dof.focus_distance=focus or (V(tgt)-V(loc)).length
    return o
def shoot(o,path): S=bpy.context.scene; S.camera=o; S.render.filepath=os.path.abspath(path); bpy.ops.render.render(write_still=True)
def clean(): bpy.ops.wm.read_factory_settings(use_empty=True); COLL.clear()
