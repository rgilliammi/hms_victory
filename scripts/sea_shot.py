"""previews of Victory_at_Sea.blend. env SHOTS SPP PCT EXP OUT"""
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import bpy; bpy.ops.wm.open_mainfile(filepath=os.path.abspath(os.environ.get('BLEND','Victory_at_Sea.blend')))
from preview import *
E=os.environ; S=bpy.context.scene; setup(int(E.get('SPP','48')),(1920,1080)); S.render.resolution_percentage=int(E.get('PCT','50')); S.view_settings.exposure=float(E.get('EXP','-4'))
for n in E.get('SHOTS','Sea_bow').split(','): shoot(bpy.data.objects[n],f"renders/{E.get('OUT','s_')}{n}.png")
