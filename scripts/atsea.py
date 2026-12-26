"""Takes the finished ship out of the bottle and puts her on the open sea -> Victory_at_Sea.blend"""
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import bpy,time; t=time.time(); bpy.ops.wm.open_mainfile(filepath=os.path.abspath('Victory_in_a_Bottle.blend'))
from preview import *; import seaworld
for c in('Bottle','Stand','Study','Lights','Sea','Copper_only','Plaque_only','Cutters'):
    q=bpy.data.collections.get(c)
    if q:
        if c!='Copper_only': [bpy.data.objects.remove(o) for o in list(q.objects)]
        bpy.data.collections.remove(q)
for o in list(bpy.data.objects):
    if o.type in('CAMERA','LIGHT'): bpy.data.objects.remove(o)
r=bpy.data.objects['HMS_Victory']; r.rotation_euler=(math.radians(3.4),math.radians(-.6),0)
seaworld.ocean(float(os.environ.get('STEP','.2'))); seaworld.coast()
if os.path.exists('cache/clouds.exr') and not os.environ.get('NOSKY'): seaworld.world()
# sun-bleached canvas: the museum lamps wanted a darker cloth than daylight does
for m in bpy.data.materials:
    if m.name in('canvas','canvas_band','canvas_patch') and m.node_tree:
        T=m.node_tree
        for b in [n for n in T.nodes if n.type in('BSDF_DIFFUSE','BSDF_TRANSLUCENT','BSDF_PRINCIPLED')]:
            i=b.inputs[0]
            if i.is_linked: h=T.nodes.new('ShaderNodeHueSaturation'); T.links.new(i.links[0].from_socket,h.inputs['Color']); h.inputs['Saturation'].default_value=.74; h.inputs['Value'].default_value=1.32; T.links.new(h.outputs[0],i); print('built sail',m.name,b.type)
S=bpy.context.scene; setup(256,(1920,1080)); c=S.cycles; c.max_bounces=12; c.transmission_bounces=6; c.transparent_max_bounces=24; c.glossy_bounces=4; c.diffuse_bounces=4; c.caustics_reflective=False; c.caustics_refractive=False; c.sample_clamp_indirect=0; c.blur_glossy=.3
S.view_settings.view_transform='AgX'; S.view_settings.look='AgX - Medium High Contrast'
cams={'Sea_bow':((104,-92,7.5),(3,0,25),33),'Sea_broadside':((14,-190,9),(4,0,26),46),'Sea_stern':((-118,-66,13),(-2,0,25.5),33),'Sea_aerial':((-120,-165,92),(6,0,12),40),'Sea_wave':((58,-34,2.6),(10,0,20),21),'Sea_backlit':((-62,118,7),(2,0,25),34),'Sea_deck':((-17.4,2.7,12.9),(-2,-.6,10.2),20),'Sea_wide':((190,-255,10),(-6,0,40),36)}
for n,(l,q,f) in cams.items(): x=cam(l,q,f,n); x.data.clip_end=2e5; x.data.clip_start=.1
S.camera=bpy.data.objects['Sea_bow']
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('Victory_at_Sea.blend'),compress=True); print('built saved',time.time()-t)
