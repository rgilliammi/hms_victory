"""Decode Victory's Draco static geometry in ship coordinates, with one material per primitive."""
import sys,struct,json
from pathlib import Path
import numpy as np,DracoPy
from embreex import rtcore_scene
from embreex.mesh_construction import TriangleMesh

def meshes(root):
 b=(root/'ship.glb').read_bytes()
 n=struct.unpack_from('<I',b,12)[0]
 j=json.loads(b[20:20+n])
 for entry in j['nodes']:
  if not entry.get('name','').startswith('Static_'):continue
  assert set(entry)=={'name','mesh'}
  for p in j['meshes'][entry['mesh']]['primitives']:
   v=j['bufferViews'][p['extensions']['KHR_draco_mesh_compression']['bufferView']]
   i=n+28+v.get('byteOffset',0)
   data=DracoPy.decode(b[i:i+v['byteLength']])
   yield entry['name'][7:],j['materials'][p['material']]['name'][2:],data.points.copy(),data.faces.astype('i')

def scene(parts):
 s=rtcore_scene.EmbreeScene()
 vertices=[];faces=[];ids=[];names=[];offset=0
 for k,t,p,f in parts:
  if t in ['lamp','glass','pane','flame']:continue
  vertices.append(p);faces.append(f+offset);offset+=len(p)
  ids.append(np.full(len(f),len(names),'i'))
  names.append(k+'/'+t)
 mesh=TriangleMesh(s,np.vstack(vertices),np.vstack(faces))
 return s,np.concatenate(ids),names
