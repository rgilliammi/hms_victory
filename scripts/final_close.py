"""4K close-ups of the carving"""
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import bpy; bpy.ops.wm.open_mainfile(filepath=os.path.abspath('Victory_in_a_Bottle.blend'))
from preview import *
S=bpy.context.scene; setup(320,(3840,2160)); S.cycles.adaptive_threshold=.008; S.render.resolution_percentage=100; S.view_settings.exposure=.6; bpy.data.objects['Window_reflection'].hide_render=True
for n,(l,q,f) in {'09_figurehead':((41,-9.5,11.2),(33.2,-.2,9.8),62),'10_stern_carving':((-46,-9,13.5),(-32.4,-2.2,11.6),48)}.items(): shoot(cam(l,q,f,n,.5),f'renders/{n}.png')
