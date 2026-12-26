"""Rebuild woolD.js using Blender 5 bpy. Run python scripts/yard/tailor.py NEW_FOLDER."""
from math import sin, cos, pi
from pathlib import Path
import json
import sys
import bpy

# Centres of the imported coat bodies in metres. Keep these distinct from
# the collar registration points, taken from the assembled ship at load time.
origins = [[-20.4935,-0.46058,-1.1081],[-21.11585,5.29582,-2.61873],[-23.25225,5.47854,-2.61873],[-25.38437,5.67669,-2.62988],[-21.11028,5.29582,2.61312],[-23.25912,5.47854,2.62513],[-25.39037,5.67669,2.61398],[-22.99748,4.81501,1.24147],[-26.19243,5.10925,-1.25522],[-24.92929,9.36575,-0.01353],[-20.08818,6.77771,-1.32299],[-26.89327,7.37818,-0.58483],[22.51031,6.97972,0.1812],[0.39527,6.41356,0.18334],[-16.59042,7.04149,0.18249],[0.40643,4.21325,0.17434],[-16.59428,4.84161,0.18463],[15.70307,2.14591,0.18077],[-1.2942,1.95032,0.17519]]
out = Path(sys.argv[-1])
out.mkdir()
bpy.ops.wm.read_factory_settings(use_empty=True)
patterns = []
for seated in (False, True):
    pieces = []
    patterns.append(pieces)

    def loft(name, material, count, stations, shape):
        # Y up, Z forward. Subdivide the cloth on the three-dimensional
        # pattern, with closely spaced control rings for the turned hems.
        points = [shape(t, 2*pi*i/count) for t in stations for i in range(count)]
        quads = []
        for j in range(len(stations)-1):
            for i in range(count):
                a = i+j*count
                b = (i+1)%count+j*count
                quads.append((a,a+count,b+count,b))
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(points, [], quads)
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        obj.location.x = int(seated)
        for face in mesh.polygons:
            face.use_smooth = True
        obj.modifiers.new('Tailored wool','SUBSURF').levels = 1
        graph = bpy.context.evaluated_depsgraph_get()
        result = obj.evaluated_get(graph).data
        result.calc_loop_triangles()
        verts = [round(v,5) for pt in result.vertices for v in pt.co]
        faces = [i for f in result.loop_triangles for i in f.vertices]
        pieces.append([material,verts,faces])

    # Open the pattern at centre front. Leave the back long and cut the
    # fronts away from the waist. The chair carries the cloth on its rail,
    # with the skirts falling behind the splats, clear of the seat.
    def body(d,a):
        front = max(0,cos(a))
        skirt = max(0,(d-.43)/.51)
        width = min(.078+1.36*d,.206-.038*sin(5*d)+.014*sin(11*d))
        x = width*sin(a)
        gathers = .009*sin(12*a+4*d)+.005*cos(19*a-6*d)+.004*sin(32*d+3*a)
        drape = .006*sin(6*a+9*d)+.005*sin(14*a-3*d)
        z = (.066 if seated else .027)+(.03+.012*sin(5*d))*cos(a)
        y = -d-.072*sin(a)**2-.024*sin(a)*sin(d*4)-.013*sin(5*a)*skirt
        if seated:
            # Take up skirt length in folds so the tail clears the cabin sole.
            y += skirt*(.19+.024*sin(6*a))
            z += skirt*.022*sin(13*a+d)
        return (x+.026*d*sin(4*d+.6),y+.37*front**3*skirt,
                z+gathers+skirt*drape+.022*d)
    loft('Cutaway coat','cloth',48,
         [0,.006,.02,.05,.085,.11,.14,.17,.21,.255,.30,.34,.38,.42,.43,.46,.53,.63,.74,.82,.90,.934,.94],body)

    if seated:
        def yoke(t,a):
            y,z,half = t
            return .153*sin(a),y-.048*sin(a)**2,z+half*cos(a)+.004*sin(8*a)
        loft('Back yoke','cloth',24,[(-.065,.068,.007),(-.015,.055,.013),
             (.009,.025,.019),(.009,-.008,.017),(-.014,-.029,.011),
             (-.07,-.03,.009),(-.166,-.034,.007),(-.17,-.035,.003)],yoke)

    # Collar leaves curl forward separately with a small throat opening.
    for side in (-1,1):
        def collar(t,a):
            x,z,h = t
            return (side*(x+.005*cos(a)),h+.031*sin(a),(.066 if seated else .027)+z+.005*cos(a))
        loft('Standing collar leaf','facing',16,
             [(.002,-.026,.005),(.055,-.022,.007),(.083,-.005,.002),
              (.075,.026,-.007),(.032,.041,-.017),(.014,.039,-.021)],collar)
        def arm(t,a):
            u,r = t
            elbow = sin(pi*u)
            angle = a+.63*u*side
            drop = .081+.595*u+.025*side*u+.009*sin(8*u+side)
            reach = .122+.115*(1-(1-u)**7)-(.103 if side<0 else .065)*u*u
            wrinkle = (.008*sin(48*u+3*a)+.006*cos(34*u-2*a))*elbow
            x = side*(reach+.012*sin(9*u+side))
            z = (.065 if seated else .026)+.105*u**1.45+.009*sin(6*u+side)
            return (x+(r+wrinkle)*sin(angle),-drop+.018*side*sin(angle)*u,
                    z+(.36*r+wrinkle)*cos(angle)+.004*sin(5*a+u*4))
        loft('Empty gathered sleeve','cloth',16,[(0,.025),(.035,.061),(.09,.076),(.16,.066)]+
             [(j/32,.053+.005*sin(13*j/32)) for j in range(6,29)],arm)
        loft('Turned cuff','facing',16,[(.83,.047),(.837,.061),(.85,.062),(.975,.056),(1,.056),(1,.049),(.98,.048),(.89,.046)],arm)
        loft('Cuff braid','lace',16,[(.845,.061),(.85,.067),(.865,.067),(.868,.062)],arm)
        # Sample each turned cuff along its outer face. Sphere centres lie
        # on the cloth, so the shanks remain buried even at oblique angles.
        for station in (.895, .934, .974):
            centre = arm((station,.059),side*.38-.63*station*side)
            def stud(lat,a):
                return (centre[0]+.007*cos(lat)*sin(a),centre[1]-.007*sin(lat),
                        centre[2]+.004*cos(lat)*cos(a))
            loft('Cuff stud','stud',10,[-1.56,-.85,0,.85,1.56],stud)
bpy.ops.wm.save_as_mainfile(filepath=str((out/'Tailored.blend').resolve()))
with (out/'woolD.js').open('x',encoding='utf8') as stream:
    stream.write('// Generated by scripts/yard/tailor.py with Blender.\n')
    for key,data in [('wool',origins),('patterns',patterns)]:
        stream.write('export const '+key+'='+json.dumps(data,separators=(',',':'))+'\n')
