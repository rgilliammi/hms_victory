import bpy,sys
from pathlib import Path
from mathutils import Vector
root=Path(sys.argv[1])
bpy.ops.wm.open_mainfile(filepath=str((root/'Master.blend').resolve()))
scene=bpy.context.scene
if '--optix' in sys.argv:
    prefs=bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type='OPTIX'
    prefs.get_devices()
    for device in prefs.devices:
        device.use=device.type=='OPTIX'
else:
    scene.cycles.device='CPU'
# Deliberately staged lights, separate from the daylight study.
def softbox(label,centre,target,size,height,energy,rgb):
    bpy.ops.object.light_add(type='AREA',location=centre)
    o=bpy.context.object
    o.name=label
    o.rotation_euler=(Vector(target)-Vector(centre)).to_track_quat('-Z','Y').to_euler()
    o.data.shape='RECTANGLE'
    o.data.size=size
    o.data.size_y=height
    o.data.energy=energy
    o.data.color=rgb
    o.visible_camera=False
softbox('Cool strip',(5.68,4.93,-5.77),(4.7,4,-6.1),2.7,.32,9,(.76,.86,1))
softbox('Gallery bounce',(5.5,4.55,-3.48),(4.6,3.7,-5.8),2,1,6,(1,.78,.59))
softbox('Edge',(3.5,4.67,-6.29),(4.7,4,-6.1),1.1,.5,7,(1,.77,.49))
scene.cycles.samples=40
scene.render.filepath=str((root/'study.png').resolve())
bpy.ops.render.render(write_still=True)
