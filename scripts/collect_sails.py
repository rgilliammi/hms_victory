"""pass 1: list every sail whose shape is not in cache/ yet, then solve them in 4 processes"""
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); os.environ['COLLECT']='1'
from preview import *; clean()
import subprocess,glob,time; t=time.time()
from materials import build_materials; import hull,rig
for f in('decks','guns','head_figure','boats'): setattr(hull,f,lambda *a,**k:None)
hull.shell=lambda *a,**k:[]; build_materials(); hull.build_hull(); rig.rig(); j=sorted(glob.glob('cache/*.job'),key=os.path.getsize); print('built jobs',len(j),time.time()-t)
from pathlib import Path
# Inside Blender sys.executable can be Blender itself. Prefer its bundled
# interpreter so the solver uses the matching NumPy installation.
prefix=Path(sys.prefix)
candidates=[prefix/'bin'/f'python{sys.version_info.major}.{sys.version_info.minor}',
            prefix/'bin'/'python3',prefix/'bin'/'python.exe',prefix/'python.exe']
if Path(sys.executable).name.lower().startswith('python'):
    candidates.insert(0,Path(sys.executable))
py=next((p for p in candidates if p.is_file() and os.access(p,os.X_OK)),None)
if j and not py:
    raise RuntimeError('Cannot locate a Python interpreter in the Blender installation')
env=dict(os.environ,OMP_NUM_THREADS='1',OPENBLAS_NUM_THREADS='1'); env.pop('COLLECT')
ps=[subprocess.Popen([py,'scripts/solve_sails.py',*j[i::4]],env=env) for i in range(4) if j[i::4]]; codes=[p.wait() for p in ps]
print('built rc',codes,time.time()-t)
if any(codes):
    raise RuntimeError('A sail solver failed. Check the worker output above.')
