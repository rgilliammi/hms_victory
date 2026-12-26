"""final 4K stills; SHOTS=Hero,On_deck picks some, so two halves can render side by side"""
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import bpy; bpy.ops.wm.open_mainfile(filepath=os.path.abspath('Victory_in_a_Bottle.blend'))
from preview import *
S=bpy.context.scene; setup(320,(3840,2160)); S.cycles.adaptive_threshold=.008; S.render.resolution_percentage=100
for n,ex,out in(('Hero',.65,'01_hero'),('Bow_quarter',.6,'02_bow_quarter'),('Stern_quarter',.6,'03_stern_quarter'),('Macro_bow',.4,'04_macro_bow'),('Macro_stern',.45,'05_macro_stern'),('Macro_side',.4,'06_macro_broadside'),('On_deck',.4,'07_on_the_quarterdeck'),('Macro_deck',.4,'08_above_the_waist')):
    if n not in os.environ.get('SHOTS',n).split(','): continue
    bpy.data.objects['Window_reflection'].hide_render=n.startswith('Macro')      # inside the glass it reads as clutter
    S.view_settings.exposure=ex; shoot(bpy.data.objects[n],f'renders/{out}.png')
