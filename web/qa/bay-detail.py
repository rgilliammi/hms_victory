"""Bake short-range visibility from twisted strands and the profile of a worn timber.
Run with the same standalone bpy environment as bay-cycles. No scene edits.
"""
import json
import math as m
import bpy  # initialise Blender before importing its mesh modules
import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

# Three compressed strand centres on a helix. Raycast the envelope, including
# the shadow a neighbouring strand casts into the valley. Units are metres.
verts, faces = [], []
for strand in range(3):
    for ring in range(161):
        z = (ring - 80) * .001
        a = z * (.79/.032) + (2*strand+1)*m.pi/3
        u = Vector((m.cos(a),m.sin(a),0))
        v = Vector((-u.y,u.x,-.414)).normalized()
        centre = .0168*u + Vector((0,0,z))
        for i in range(64):
            b = i*m.tau/64
            verts.append(centre + .0174*(m.cos(b)*u + m.sin(b)*v))
        if ring:
            for i in range(64):
                j = len(verts)-64
                s,t = j+i,j+(i+1)%64
                faces.append((s-64,t-64,t,s))

tree = BVHTree.FromPolygons(verts,faces)
def sample(theta):
    radial = Vector((m.cos(theta),m.sin(theta),0))
    hit,n,_,_ = tree.ray_cast(radial*.06,-radial)
    if n.dot(radial)<0:
        n.negate()
    frame = n.to_track_quat('Z','Y')
    visible = 0
    for i in range(256):
        r,a = m.sqrt((i+.5)/256),i*2.399963
        d = frame @ Vector((r*m.cos(a),r*m.sin(a),m.sqrt(1-r*r)))
        visible += tree.ray_cast(hit+.00003*n,d,.028)[0] is None
    return hit.length/.032, visible/256

profile=[]
for i in range(6):
    group=[sample((i+j/16)*m.tau/18) for j in range(-7,8)]
    profile.append([round(sum(row[k] for row in group)/len(group),4) for k in range(2)])

# Compress the high resolution convex arris to the three existing beam rings.
bm=bmesh.new()
bmesh.ops.create_cube(bm,size=.24)
bmesh.ops.bevel(bm,geom=list(bm.edges),offset=.011,segments=32,profile=.59,affect='EDGES')
corner=[v.co for v in bm.verts if v.co.z>.108 and v.co.x>.108 and abs(v.co.y-.109)<.00001]
mid=min(corner,key=lambda v:abs(v.x-v.z))
print(json.dumps(dict(strand=profile,arris=round((.12-mid.x)/.011,4))))
bm.free()
