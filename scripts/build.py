"""Builds the whole scene from nothing and saves Victory_in_a_Bottle.blend"""
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from preview import *; clean()
import time; t=time.time()
from materials import build_materials; import hull,rig,sea
build_materials(); hull.build_hull(); rig.rig(); hull.ROPES.build('Rigging',2); print('built ship',time.time()-t)
root=bpy.data.objects.new('HMS_Victory',None); root.empty_display_size=5; bpy.context.scene.collection.objects.link(root)
for c in('Hull','Guns','Boats','Rigging','Spars','Sails'):
    for o in coll(c).objects: o.parent=root
root.rotation_euler=(math.radians(2.2),math.radians(-.7),0); root.location=(0,0,.05)   # heel to leeward (starboard), bow lifting
sea.sea(); sea.bottle(); sea.stand(); sea.lighting(); print('built all',time.time()-t)
setup(256,(1920,1080)); S=bpy.context.scene; c=S.cycles; c.max_bounces=32; c.transmission_bounces=28; c.transparent_max_bounces=40; c.glossy_bounces=8; c.diffuse_bounces=4; c.volume_bounces=1; c.caustics_reflective=False; c.caustics_refractive=False; c.sample_clamp_indirect=8; c.blur_glossy=.5
S.view_settings.view_transform='AgX'; S.view_settings.look='AgX - Medium High Contrast'; S.view_settings.exposure=.4
cams={'Hero':((58,-470,70),(33,0,5),69,.014),'Bow_quarter':((300,-330,92),(30,0,8),70,.016),'Stern_quarter':((-215,-330,78),(18,0,9),64,.016),
 'Macro_bow':((58,-34,12),(23,0,7),42,.12),'Macro_stern':((-46,-25,10),(-22,0,10),30,.12),'Macro_deck':((-15,-9.5,19),(4,.5,9),24,.45),'On_deck':((-17.4,2.7,12.9),(-2,-.6,9.0),21,.8),'Macro_side':((14,-41,7),(6,0,11),30,.12)}
for n,(l,q,f,fs) in cams.items(): cam(l,q,f,n,fs)
S.camera=bpy.data.objects['Hero']
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('Victory_in_a_Bottle.blend'),compress=True); print('built saved',time.time()-t)
