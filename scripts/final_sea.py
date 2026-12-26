"""4K stills of Victory_at_Sea.blend; SHOTS=Sea_bow,Sea_deck picks some, so two halves can render side by side"""
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import bpy; bpy.ops.wm.open_mainfile(filepath=os.path.abspath('Victory_at_Sea.blend'))
from preview import *
S=bpy.context.scene; setup(224,(3840,2160)); S.cycles.adaptive_threshold=.01; S.render.resolution_percentage=100
for n,ex,out in(('Sea_bow',-3.85,'01_under_sail'),('Sea_broadside',-3.85,'02_broadside'),('Sea_stern',-3.8,'03_towards_trafalgar'),('Sea_aerial',-3.85,'04_from_above'),('Sea_wave',-3.8,'05_wave_level'),('Sea_backlit',-3.8,'06_into_the_sun'),('Sea_deck',-3.2,'07_quarterdeck'),('Sea_wide',-3.8,'08_open_atlantic')):
    if n in os.environ.get('SHOTS',n).split(','): S.view_settings.exposure=ex; shoot(bpy.data.objects[n],f'renders/sea_{out}.png')
