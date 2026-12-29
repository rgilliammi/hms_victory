"""Path-traced photography from a fitted, ship-space desktop section. Blender 5, background mode."""
import bpy
import numpy as np
from mathutils import Vector, Matrix
import sys, json, math, hashlib, os
from pathlib import Path

source, out, size, samples, *shots = sys.argv[sys.argv.index('--')+1:]
root = Path(source)
dest = Path(out)
meta = json.loads((root/'section.json').read_text())
zone=meta.get('zone','stern' if meta['high'][0]<0 else 'battery')
stern=zone=='stern'
forecastle=zone=='forecastle'
deep=zone in ('orlop','hold')
study=zone=='battery' and os.environ.get('VICTORY_HEMP_STUDY')=='1'
weave=zone=='sickbay' and os.environ.get('VICTORY_WEAVE','1')=='1'
air=float(os.environ.get('VICTORY_SCATTER','0'))
if not 0<=air<=.04 or air and (deep or forecastle):
    raise ValueError('Use a sunlit interior and a scattering coefficient in 0–0.04 per metre')
hull=json.loads((Path(__file__).resolve().parents[1]/'public/ship/ship.json').read_text())
data = np.fromfile(root/'section.bin',dtype='<f4').reshape(-1,24)
assert len(data)==meta['count'] and np.isfinite(data).all()
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.engine='CYCLES'
prefs=bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type='OPTIX'
prefs.get_devices()
for d in prefs.devices:
    d.use=d.type=='OPTIX'
if any(d.use for d in prefs.devices): scene.cycles.device='GPU'
scene.cycles.samples=int(samples)
scene.cycles.use_denoising=True
scene.cycles.max_bounces=9
scene.cycles.diffuse_bounces=6
scene.cycles.glossy_bounces=4
scene.cycles.sample_clamp_indirect=8
scene.render.resolution_percentage=100
scene.render.resolution_x=int(size)
sphere=os.environ.get('VICTORY_PANORAMA')=='1'
scene.render.resolution_y=round(int(size)*(.5 if sphere else 9/16))
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.render.image_settings.file_format='PNG'
scene.render.image_settings.color_depth='8'
scene.render.film_transparent=False
scene.world=bpy.data.worlds.new('Channel daylight')
scene.world.use_nodes=True
sky=scene.world.node_tree.nodes.get('Background')
sky.inputs[0].default_value=(.59,.79,1,1)
sky.inputs[1].default_value=1.8
bpy.ops.object.camera_add()
cam=scene.camera=bpy.context.object
cam.data.clip_start=.045
cam.data.clip_end=1800
if air:
    # A homogeneous medium bounded by the section. Keep its boundary clear
    # of the visible deck, the glass and the camera. Only the directional
    # sun should produce strong shafts through the real apertures.
    lo,hi=Vector(meta['low']),Vector(meta['high'])
    bpy.ops.mesh.primitive_cube_add(size=1,location=(lo+hi)*.5)
    medium=bpy.context.object
    medium.name='Air within the deck section'
    medium.dimensions=hi-lo+Vector((.35,.25,.35))
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    mat=bpy.data.materials.new('Single scattering')
    mat.use_nodes=True
    tree=mat.node_tree
    tree.nodes.clear()
    output=tree.nodes.new('ShaderNodeOutputMaterial')
    scatter=tree.nodes.new('ShaderNodeVolumeScatter')
    scatter.inputs['Color'].default_value=(.926,.907,.871,1)
    scatter.inputs['Density'].default_value=air
    scatter.inputs['Anisotropy'].default_value=.42
    tree.links.new(scatter.outputs[0],output.inputs['Volume'])
    medium.data.materials.append(mat)
    scene.cycles.volume_bounces=0
    sky.inputs[1].default_value=.89
bpy.ops.object.light_add(type='SUN')
sun=bpy.context.object
sun.data.color=(1,.795,.561)
sun.data.angle=.018
textures=Path(__file__).resolve().parents[1]/'src/materials'

def material(name,base=None,rough=.54,metal=0):
    mat=bpy.data.materials.new(name)
    mat.use_nodes=True
    tree=mat.node_tree
    def node(key):return tree.nodes.new('ShaderNode'+key)
    def put(sock,value):
        if isinstance(value,bpy.types.NodeSocket):tree.links.new(value,sock)
        elif sock.type=='RGBA' and len(value)==3:sock.default_value=(*value,1)
        else:sock.default_value=value
    def op(key,a,b=0):
        n=node('Math');n.operation=key
        put(n.inputs[0],a);put(n.inputs[1],b)
        return n.outputs[0]
    def mul(a,b):return op('MULTIPLY',a,b)
    def add(a,b):return op('ADD',a,b)
    def scale(a,b):
        n=node('VectorMath');n.operation='SCALE';put(n.inputs[0],a);put(n.inputs['Scale'],b)
        return n.outputs[0]
    def xyz(x,y,z):
        n=node('CombineXYZ')
        for i,v in enumerate([x,y,z]):put(n.inputs[i],v)
        return n.outputs[0]
    def noise(co,f,d=4):
        n=node('TexNoise')
        put(n.inputs['Vector'],co);put(n.inputs['Scale'],f);put(n.inputs['Detail'],d)
        n.inputs['Roughness'].default_value=.63
        return n.outputs['Fac']
    def soften(value,start,width):
        n=node('MapRange')
        put(n.inputs[0],value);put(n.inputs[1],start);put(n.inputs[2],start+width)
        return n.outputs[0]
    def dist(t):
        return op('ABSOLUTE',add(op('FRACT',add(t,.5)),-.5))
    inputs=tree.nodes['Principled BSDF'].inputs
    pos=node('NewGeometry').outputs['Position']
    sep=node('SeparateXYZ');put(sep.inputs[0],pos)
    x,y,z=sep.outputs[:]
    if base is None:
        pigment=node('VertexColor')
        pigment.layer_name='Stock'
        base=pigment.outputs[0]
    fine=noise(pos,380,2)
    medium=noise(pos,23)
    macro=noise(pos,2.3)
    height=add(mul(fine,.4),medium)
    relief=.001
    if name=='Glazing':
        # The sash consists of a single thin sheet. Mix reflection and
        # straight-through transmission without a solid-volume refraction.
        clear=node('BsdfTransparent')
        put(clear.inputs['Color'],(.953,.969,.975))
        rim=node('Fresnel')
        rim.inputs['IOR'].default_value=1.51
        put(inputs['Base Color'],(.76,.86,.935))
        put(inputs['Metallic'],1.)
        put(inputs['Roughness'],.103)
        blend=node('MixShader')
        put(blend.inputs[0],rim.outputs[0])
        put(blend.inputs[1],clear.outputs[0])
        put(blend.inputs[2],tree.nodes['Principled BSDF'].outputs[0])
        put(tree.nodes['Material Output'].inputs[0],blend.outputs[0])
        return mat
    if name in ('Bottle','Physic'):
        glass=name=='Bottle'
        inputs['Transmission Weight'].default_value=.94 if glass else .43
        inputs['IOR'].default_value=1.51 if glass else 1.34
        put(inputs['Base Color'],base)
        put(inputs['Roughness'],.081 if glass else .18)
        return mat
    if name in ('Crystal','Wine'):
        inputs['Transmission Weight'].default_value=.99 if name=='Crystal' else .68
        inputs['IOR'].default_value=1.51 if name=='Crystal' else 1.34
        put(inputs['Base Color'],(.985,.993,1,1) if name=='Crystal' else (.32,.009,.021,1))
        put(inputs['Roughness'],.047 if name=='Crystal' else .14)
        return mat
    if name=='Coal bed':
        heat=soften(add(medium,mul(fine,.24)),.54,.19)
        put(inputs['Base Color'],(.017,.008,.004))
        put(inputs['Emission Color'],(1,.115,.008))
        put(inputs['Emission Strength'],mul(5,mul(heat,heat)))
        return mat
    if name=='Wick':
        put(inputs['Emission Color'],(1,.36,.061))
        put(inputs['Emission Strength'],7.5)
        return mat
    if name=='Cypher':
        img=node('TexImage')
        img.image=bpy.data.images.load(str(root/'stamp.png'))
        put(inputs['Base Color'],img.outputs[0])
        put(inputs['Alpha'],img.outputs[1])
        put(inputs['Roughness'],.57)
        return mat
    if name.startswith('paper-'):
        img=node('TexImage')
        img.image=bpy.data.images.load(str(textures.parents[1]/'public/history'/(name[6:]+'.jpg')),check_existing=True)
        put(inputs['Base Color'],img.outputs[0]);put(inputs['Roughness'],.77)
        return mat
    if name=='Floorcloth':
        # Same hand-drawn carpet as the viewer, covering the painted squares.
        img=node('TexImage')
        img.image=bpy.data.images.load(str(root/'floorcloth.png'))
        u=add(.5,mul(add(z,-1.55),1/3.68))
        v=add(.5,mul(add(x,26.67),1/3.08))
        put(img.inputs[0],xyz(u,v,0))
        img.extension='CLIP'
        textile=node('MixRGB');put(textile.inputs[0],img.outputs[1])
        put(textile.inputs[1],base);put(textile.inputs[2],img.outputs[0])
        base=scale(textile.outputs[0],add(.79,mul(.35,fine)))
        height=add(mul(fine,.44),mul(medium,.2))
        rough=add(.39,mul(img.outputs[1],.48))
        relief=.0016
    elif name=='Deck':
        row=mul(add(z,mul(medium,.004)),1/.23)
        lane=op('FLOOR',row)
        frame=mul(x,1/1.7)
        course=add(mul(frame,.25),mul(lane,.25))
        across=mul(dist(row),.23)
        end=mul(dist(course),6.8)
        seam=op('MINIMUM',across,end)
        seed=noise(xyz(mul(lane,8.21),op('FLOOR',course),0),1,1)
        uv=xyz(add(mul(z,.72),seed),add(mul(x,.404),mul(seed,6)),0)
        tex=node('TexImage');tex.image=bpy.data.images.load(str(textures/'rough_wood_Diffuse.jpg'),check_existing=True)
        put(tex.inputs[0],uv)
        grain=node('RGBToBW');put(grain.inputs[0],tex.outputs[0])
        wood=grain.outputs[0]
        bolt=op('MINIMUM',mul(dist(add(frame,.5)),1.7),op('ABSOLUTE',add(end,-.055)))
        dz=add(across,-.049)
        plug=op('SQRT',add(mul(bolt,bolt),mul(dz,dz)))
        head=add(.79,mul(soften(plug,.017,.0015),.21))
        head=add(head,mul(add(soften(plug,.014,.001),mul(soften(plug,.017,.001),-1)),-.205))
        field=mul(add(.43,mul(wood,3.28)),add(.53,mul(seed,.84)))
        # Short furrows cross the grain at the seams. Vary scrub wear from
        # board to board and give the caulking a dirtier feathered margin.
        fibre=noise(xyz(add(mul(x,4),seed),mul(y,25),add(mul(z,208),mul(macro,1.9))),1)
        score=soften(fibre,.618,.117)
        border=soften(add(seam,mul(medium,.024)),.009,.036)
        field=mul(field,mul(add(.58,mul(.52,border)),add(1.04,mul(score,-.62))))
        traffic=mul(soften(op('ABSOLUTE',z),1.3,.88),soften(mul(op('ABSOLUTE',z),-1),-3.98,1.04))
        burnish=mul(traffic,soften(macro,.325,.32))
        field=mul(field,add(1,mul(burnish,.1)))
        light=mul(field,mul(head,add(.071,mul(.929,soften(seam,.002,.0028)))))
        oak=(.255,.184,.128) if zone in ('lower','orlop') else (.334,.255,.182)
        if forecastle:oak=(.238,.188,.144)
        base=scale(oak,light)
        height=add(add(mul(wood,.77),mul(score,-.31)),add(mul(head,.13),mul(.39,soften(seam,.002,.006))))
        relief=.0045
        rough=add(add(.355,mul(burnish,-.09)),add(mul(medium,.32),mul(score,.27)))
        # Keep the paired heads and irregular black seams in the offline
        # renderer too. Work in metres, with a rounded lip and occasional
        # runs of dark compound dragged in the direction of the grain.
        if not forecastle:
            lower=zone in ('lower','gunroom')
            def inside(value, radius, edge):
                return add(1,mul(-1,soften(value,radius-edge,2*edge)))
            fleck=noise(xyz(mul(x,14),mul(y,18),mul(z,111)),1,3)
            resin=add(mul(medium,.43),mul(fleck,.57))
            width=add(.0047 if lower else .004,mul(soften(resin,.41,.24),.0058 if lower else .003))
            joint=inside(add(seam,mul(-1,width)),0,.0015)
            stain=mul(inside(seam,.016,.012),soften(fleck,.24,.42))
            pin=noise(xyz(mul(lane,17.11),mul(op('FLOOR',add(mul(frame,2),.5)),2.11),
                          mul(op('FLOOR',mul(op('FRACT',row),2)),13.37)),.71,2)
            dx=mul(bolt,add(.68,mul(pin,.64)))
            side=add(dz,mul(add(pin,-.5),.014))
            radius=op('SQRT',add(mul(dx,dx),mul(side,side)))
            nick=add(radius,add(mul(add(fine,-.5),.004),mul(add(pin,-.5),.009)))
            black=inside(nick,.018 if lower else .016,.0015)
            well=inside(nick,.027,.014)
            run=mul(inside(op('ABSOLUTE',dz),.011,.007),inside(bolt,.063,.039))
            runs=mul(mul(run,soften(resin,.345,.296)),soften(pin,.454,.143))
            film=op('MAXIMUM',joint,op('MAXIMUM',black,mul(runs,.8)))
            fall=add(1,mul(-.48,op('MAXIMUM',stain,mul(well,.78))))
            oak45=scale(oak,mul(field,fall))
            pigment=node('MixRGB')
            put(pigment.inputs[0],film)
            put(pigment.inputs[1],oak45)
            dark=add(.0026,add(mul(resin,.008),mul(black,add(.005,mul(pin,.017)))))
            put(pigment.inputs[2],xyz(dark,mul(dark,.764),mul(dark,.558)))
            base=pigment.outputs[0]
            cup=mul(op('POWER',add(op('FRACT',row),-.5),2),mul(add(seed,-.32),1.98))
            cut=add(add(mul(joint,-.614),mul(stain,-.26)),add(mul(black,-.32),mul(well,-.39)))
            height=add(add(cup,cut),add(mul(wood,.65),mul(score,-.186)))
            rough=add(mul(rough,add(1,mul(film,-1))),mul(film,add(.354,mul(fleck,.349))))
            relief=.0063
    elif name=='Bell':
        # More burnish at the turned beads and at the projecting lip.
        grain=noise(pos,112,4)
        frost=soften(add(mul(grain,.44),mul(noise(pos,12,5),.56)),.46,.23)
        polish=soften(base,.242,.073)
        patina=mul(frost,add(1,mul(polish,-.71)))
        color=node('MixRGB')
        put(color.inputs[0],patina)
        put(color.inputs[1],(.312,.201,.092))
        put(color.inputs[2],(.084,.091,.061))
        base=scale(color.outputs[0],add(.69,add(mul(medium,.48),mul(polish,.21))))
        rough=add(.31,add(mul(patina,.27),mul(polish,-.12)))
        metal=add(.87,mul(patina,-.44))
        height=add(grain,mul(.42,fine))
        relief=.00083
    elif name in ('Blacking','Iron','Brass'):
        grain=noise(pos,94,5)
        pits=soften(grain,.63,.105)
        oxide=soften(add(mul(grain,.67),mul(macro,.44)),.615,.095)
        base=scale(base,add(.41,add(mul(medium,.85),mul(oxide,.59))))
        height=add(mul(fine,.41),add(mul(grain,.66),mul(pits,-.48)))
        relief=.0021 if name=='Blacking' else .00125
        rough=add(rough,add(mul(medium,.185),add(mul(oxide,.13),mul(pits,.19))))
        if name=='Blacking':
            inputs['Coat Weight'].default_value=.047
            put(inputs['Coat Roughness'],add(.265,mul(medium,.16)))
    elif name=='Leather':
        fleck=soften(noise(pos,125,4),.626,.17)
        base=scale((.042,.025,.015),add(.57,add(mul(medium,.86),mul(fleck,2.26))))
        height=add(mul(fine,.47),mul(fleck,-.52))
        relief=.002
        rough=add(.23,mul(medium,.43))
    elif name=='Shingle':
        pebble=node('TexVoronoi')
        put(pebble.inputs['Vector'],xyz(mul(x,.79),y,z))
        put(pebble.inputs['Scale'],23)
        radius=pebble.outputs['Distance']
        grit=soften(radius,.29,.41)
        base=scale((.139,.117,.093),mul(add(.47,medium),add(1,mul(grit,-.57))))
        height=add(mul(grit,-.93),mul(fine,.16))
        relief=.029
        rough=.91
    elif name=='Sea':
        ripple=noise(xyz(x,0,mul(z,3)),.9,6)
        height=add(mul(ripple,1.2),mul(medium,.04))
        relief=.17
        inputs['IOR'].default_value=1.333
    elif name in ('Bitt','Crosspiece','Standard'):
        # Project one continuous log through each timber. Growth rings read
        # across the end face and as long bands along both adjacent faces.
        upright=name=='Bitt'
        across=name=='Crosspiece'
        origin=add(16.6 if upright else 16.3,mul(op('GREATER_THAN',x,17.68),2.2))
        u=add(add(x,mul(origin,-1)),.064) if upright or across else add(op('ABSOLUTE',z),-1.18)
        v=add(op('ABSOLUTE',z),-1.115) if upright else add(y,add(-1.91 if across else -1.03,mul(origin,-.003)))
        axis=y if upright else z if across else x
        freq=xyz(mul(u,18),mul(v,15),mul(axis,.83))
        wobble=add(mul(noise(freq,1.47,5),.006),mul(macro,.024))
        radius=add(op('SQRT',add(mul(u,u),mul(v,v))),wobble)
        late=soften(op('SINE',add(mul(radius,1032),mul(noise(freq,.21,2),8))),.15,.82)
        stroke=noise(freq,6,3)
        stain=soften(add(mul(macro,.69),mul(medium,.51)),.61,.171)
        scar=soften(add(mul(noise(freq,2.85),.68),mul(fine,.32)),.578,.15)
        pigment=add(.51,add(mul(macro,.16),add(mul(stroke,.88),mul(late,-.124))))
        pigment=mul(pigment,add(1,add(mul(stain,-.33),mul(scar,-.48))))
        if across:
            shoulder=soften(add(y,mul(origin,-.041)),1.29,.11)
            rub=soften(op('ABSOLUTE',add(op('ABSOLUTE',z),-1.56)),.056,.078)
            polish=mul(shoulder,add(1,mul(rub,-1)))
            pigment=add(pigment,mul(polish,.32))
            rough=add(.45,mul(polish,-.18))
        base=scale(base,pigment)
        height=add(mul(stroke,.76),add(mul(scar,-.51),add(mul(late,-.16),mul(fine,.48))))
        relief=.0029
    elif name=='Cable':
        # The angular phase stored on each vertex follows the three lobes
        # through the bend at the coaming. Fine laid yarns ride on each lobe.
        attr=node('Attribute')
        attr.attribute_name='Lay'
        phase=attr.outputs['Fac']
        rib=add(.5,mul(op('COSINE',add(phase,mul(medium,.41))),.5))
        yarn=add(.5,mul(op('COSINE',add(mul(phase,13),add(mul(medium,5),mul(fine,2)))),.5))
        valleys=mul(rib,rib)
        base=scale((.286,.216,.14),mul(add(.79,add(mul(valleys,-.37),mul(yarn,.18))),add(.17,add(mul(medium,.77),mul(macro,.91)))))
        height=add(add(mul(valleys,-2),mul(yarn,.47)),mul(fine,.52))
        relief=.0026
        inputs['Sheen Weight'].default_value=.09
    elif name in ('Hemp','Canvas'):
        height=add(fine,mul(noise(pos,140),.45))
        base=scale(base,add(.52,mul(medium,.92)))
        relief=.00145
        inputs['Sheen Weight'].default_value=.12
        if weave and name=='Canvas':
            # Crossed threads, blended between the cot sides, end and top.
            # A small shared displacement bows the grid around creases.
            normal=node('SeparateXYZ')
            put(normal.inputs[0],node('NewGeometry').outputs['Normal'])
            drift=mul(noise(pos,17,2),.0039)
            warp=[op('SINE',mul(add(a,drift),math.tau/period)) for a,period in
                  zip((x,y,z),(.00285,.0031,.00274))]
            grain=0
            for i in range(3):
                a,b=warp[(i+1)%3],warp[(i+2)%3]
                w=normal.outputs[i]
                weave_height=add(mul(a,b),mul(.23,add(mul(a,a),mul(b,b))))
                grain=add(grain,mul(mul(w,w),weave_height))
            nap=noise(pos,665,2)
            # Keep the larger bundles visible after denoising and reduction.
            bundles=noise(xyz(mul(x,1.8),mul(y,1.8),mul(z,.66)),74,3)
            height=add(mul(grain,.42),add(nap,add(mul(bundles,.84),mul(fine,.41))))
            base=scale(base,add(.48,add(mul(bundles,.45),add(mul(nap,.57),mul(grain,.16)))))
            relief=.00089
            rough=.92
            inputs['Specular IOR Level'].default_value=.17
            inputs['Sheen Weight'].default_value=.065
            inputs['Sheen Roughness'].default_value=.81
    else:
        fibre=noise(xyz(mul(x,7),mul(y,12),mul(z,.74)),8)
        wood=name in ('Timber','Wheels','Staves')
        if name=='Staves':fibre=noise(xyz(mul(x,.66),mul(y,8),mul(z,9)),8)
        streak=add(mul(fibre,.92),mul(fine,.16))
        value=add(.11,add(mul(medium,.31),add(mul(macro,.36),streak)))
        base=scale(base,value if wood else add(.6,mul(value,.38)))
        height=add(streak,mul(medium,.21))
        relief=.0032 if wood else .0012
        if wood or name in ('Ochre','Lining','Overhead','Drum'):
            scan=node('TexImage')
            scan.image=bpy.data.images.load(str(textures/('rough_wood_Diffuse.jpg' if name in ('Wheels','Ochre','Lining','Overhead') else 'fine_grained_wood_Diffuse.jpg')),check_existing=True)
            scan.projection='BOX';scan.projection_blend=.19
            put(scan.inputs[0],xyz(mul(x,.58),mul(y,2.4),mul(z,1.5)) if name in ('Lining','Overhead') else xyz(mul(x,1.82),mul(y,2.26),mul(z,.84)))
            mono=node('RGBToBW');put(mono.inputs[0],scan.outputs[0])
            signal=mono.outputs[0]
            if name=='Staves':
                put(scan.inputs[0],xyz(mul(x,.67),mul(y,2.4),mul(z,2.4)))
                base=scale(base,add(.49,mul(signal,1.21)))
            elif name=='Drum':
                # Chalky paint, scattered dark rub marks and a greyer foot.
                put(scan.inputs[0],xyz(mul(x,2.1),mul(y,.61),mul(z,2.1)))
                bottom=soften(y,3.16,.34)
                wear=soften(add(mul(macro,.44),mul(medium,.65)),.604,.156)
                base=scale(base,mul(add(.57,mul(bottom,.39)),add(.78,add(mul(signal,.55),mul(wear,-.42)))))
                height=add(height,mul(wear,-.43))
                relief=.0026
            elif name=='Timber':
                base=scale(base,add(.53,mul(signal,1.49)))
            elif name=='Ochre':
                # Oil-bound pigment leaves the relief of the underlying wood,
                # while hiding most of the heartwood and sapwood contrast.
                base=scale(base,add(.91,mul(signal,.36)))
                relief=.00168
            elif name in ('Lining','Overhead'):
                base=scale(base,add(.76,mul(signal,1.12)))
            else:
                scale_wear=soften(noise(xyz(mul(x,13),mul(y,115),mul(z,6)),1.5),.55,.153)
                base=scale(base,mul(add(.41,mul(signal,3.48)),add(1.04,mul(scale_wear,-.49))))
                height=add(height,mul(scale_wear,-.29))
                relief=.004
            height=add(height,mul(signal,1.28))
        if name=='Wheels':
            # The truck end shows drier wood with a broken dark running surface.
            normal=node('SeparateXYZ')
            put(normal.inputs[0],node('NewGeometry').outputs['Normal'])
            face=soften(op('ABSOLUTE',normal.outputs[0]),.78,.2)
            band=soften(add(mul(macro,.4),mul(medium,.62)),.43,.22)
            base=scale(base,add(mul(.57,band),mul(face,.71)))
            rough=add(.45,mul(medium,.24))
        rough=add(rough,mul(medium,.18))
        if name in ('Lining','Paint','Overhead'):
            brush=noise(xyz(mul(x,2.9),mul(y,26),mul(z,32)),4)
            height=add(height,mul(brush,.21))
            inputs['Coat Weight'].default_value=.103
            put(inputs['Coat Roughness'],add(.174,mul(medium,.217)))
        if name=='Lining':
            gap=soften(mul(dist(mul(y,1/.274)),.274),.0015,.002)
            base=scale(base,add(.22,mul(gap,.78)))
            height=add(height,mul(gap,1.7))
    bump=node('Bump')
    if int(samples)>=24 and name in ('Blacking','Iron','Brass','Timber','Ochre','Wheels','Lining','Paint','Deck','Bitt','Crosspiece','Standard'):
        # Bevel radius is in metres. Compare the rounded and unrounded normals
        # to break the coating on arrises, with dirt confined to recessed joints.
        edge=node('Bevel');edge.samples=5
        edge.inputs['Radius'].default_value=.002 if name in ('Blacking','Iron','Brass') else .0045
        put(bump.inputs['Normal'],edge.outputs[0])
        dot=node('VectorMath');dot.operation='DOT_PRODUCT'
        put(dot.inputs[0],edge.outputs[0]);put(dot.inputs[1],node('NewGeometry').outputs['Normal'])
        chip=mul(soften(add(1,mul(dot.outputs['Value'],-1)),.002,.025),soften(add(mul(fine,.4),mul(medium,.7)),.47,.155))
        base=scale(base,add(1,mul(chip,.71 if name in ('Iron','Blacking','Brass') else -.47)))
        rough=add(rough,mul(chip,-.086))
        ao=node('AmbientOcclusion');ao.samples=4;ao.inputs['Distance'].default_value=.043
        base=scale(base,add(.26,mul(.74,ao.outputs['AO'])))
    put(bump.inputs['Height'],height);put(bump.inputs['Distance'],relief)
    put(bump.inputs['Strength'],.58)
    put(inputs['Normal'],bump.outputs[0]);put(inputs['Base Color'],base)
    put(inputs['Metallic'],metal);put(inputs['Roughness'],rough)
    return mat

nap_count=0
def raise_nap(t,rgb):
    # Only the upper face of the red cover at the near cot. Sample by
    # physical area so that the turned-back hem doesn't become a fur strip.
    global nap_count
    red=rgb.reshape(-1,3,3).mean(axis=1)
    sel=(red[:,0]>1.45*red[:,1])&(red[:,0]>74)&(red[:,0]<155)&(red[:,1]>32)
    sel&=(t[:,0]>16.4)&(t[:,0]<17.9)&(t[:,2]>3)&(t[:,2]<3.8)&(t[:,10]>.12)
    tri=t[sel,:9].reshape(-1,3,3)
    if not len(tri):return
    normal=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])
    area=np.linalg.norm(normal,axis=1)*.5
    rng=np.random.default_rng(1805+nap_count)
    n=int(210000*area.sum())
    if not n:return
    ids=rng.choice(len(tri),n,p=area/area.sum())
    weight=rng.dirichlet([1,1,1],size=n)
    root=(tri[ids]*weight[:,:,None]).sum(axis=1)
    up=normal[ids]/(2*area[ids,None])
    up*=np.sign(up[:,1,None])
    axis=np.cross(up,rng.normal(size=(n,3)))
    axis/=np.maximum(1e-9,np.linalg.norm(axis,axis=1,keepdims=True))
    length=rng.uniform(.00075,.0027,(n,1))
    side=np.cross(axis,up)*rng.uniform(.000046,.000115,(n,1))
    lift=up*rng.uniform(.00025,.0012,(n,1))
    bend=root+.57*length*axis+lift
    tip=root+length*axis+.61*lift
    start=root-up*.0001
    v=np.stack([start-side,start+side,bend-.64*side,bend+.64*side,tip],axis=1)
    faces=(np.arange(n)[:,None,None]*5+np.array([[0,1,2],[2,1,3],[2,3,4]])).reshape(-1,3)
    mesh=bpy.data.meshes.new('Wool nap')
    mesh.from_pydata(v.reshape(-1,3).tolist(),[],faces.tolist())
    wool=bpy.data.materials.new('Raised fibres')
    wool.use_nodes=True
    surface=wool.node_tree.nodes['Principled BSDF'].inputs
    surface['Base Color'].default_value=(.29,.089,.051,1)
    surface['Roughness'].default_value=.94
    surface['Specular IOR Level'].default_value=.12
    mesh.materials.append(wool)
    scene.collection.objects.link(bpy.data.objects.new('Brushed wool',mesh))
    nap_count+=n

def attach(name, batch, rough=.42, metallic=0):
    if not len(batch):return
    mat=material(name,None,rough,metallic)
    for start in range(0,len(batch),90000):
        t=batch[start:start+90000]
        m=bpy.data.meshes.new(name)
        m.vertices.add(3*len(t));m.loops.add(3*len(t));m.polygons.add(len(t))
        m.vertices.foreach_set('co',t[:,:9].ravel())
        m.loops.foreach_set('vertex_index',np.arange(3*len(t),dtype='i'))
        m.polygons.foreach_set('loop_start',np.arange(0,3*len(t),3,dtype='i'))
        m.polygons.foreach_set('use_smooth',np.ones(len(t),dtype=bool))
        m.update()
        if name.startswith('paper-') or name=='Cypher':
            uv=m.uv_layers.new(name='Atlas')
            uv.data.foreach_set('uv',t[:,9:18].reshape(-1,3)[:,:2].ravel())
        else:m.normals_split_custom_set_from_vertices(t[:,9:18].reshape(-1,3).tolist())
        colors=m.color_attributes.new(name='Stock',type='FLOAT_COLOR',domain='POINT')
        if name=='Cable':
            lay=m.attributes.new(name='Lay',type='FLOAT',domain='POINT')
            lay.data.foreach_set('value',t[:,18:21].ravel())
            colors=m.color_attributes['Stock']
            rgba=np.ones((3*len(t),4),dtype='f')
        elif name=='Canvas' and meta.get('clothCorners')=='RGB8-sqrt':
            packed=t[:,18:21].ravel().astype('uint32')
            rgb=((packed[:,None]>>np.array([16,8,0],dtype='uint32'))&255).astype('f')
            rgba=np.column_stack(((rgb/255)**2,np.ones(len(rgb),dtype='f')))
            if weave:raise_nap(t,rgb)
        else:
            rgba=np.repeat(np.column_stack((t[:,18:21],np.ones(len(t),dtype='f'))),3,axis=0)
        colors.data.foreach_set('color',rgba.ravel())
        obj=bpy.data.objects.new(name,m)
        if name=='Canvas':
            obj.cycles.shadow_terminator_geometry_offset=.44
            obj.cycles.shadow_terminator_offset=.075
        scene.collection.objects.link(obj)
        m.materials.append(mat)

def fixed_returns(triangles):
    # The running part leaves its sheave at an angle to the hanging fall.
    # Recover its eight six-sided tube segments from the fitted mesh. Only
    # replace an intact return whose end coincides with a loose line start.
    keep=np.ones(len(triangles),dtype=bool)
    slots=np.flatnonzero(np.max(np.abs(triangles[:,18:21]-[.35,.25,.145]),axis=1)<.0001)
    if not len(slots):return keep
    tails=data[(data[:,23]<0)&(np.abs(data[:,21]-.012)<.00001)]
    centres=(triangles[slots,:9]-.0118*triangles[slots,9:18]).reshape(-1,3,3)
    for row in tails:
        if row[4]>=row[1]-.008:continue
        ids=np.flatnonzero(np.linalg.norm(centres[:,1]-row[:3],axis=1)<.0002)
        if len(ids)!=12 or ids[-1]<95:continue
        start=ids[-1]-95
        rings=centres[start:start+96].reshape(8,6,2,3,3)[:,:,0]
        if np.max(np.abs(rings-rings[:,:1]))>.0001:continue
        axis=np.vstack([rings[:,0,0],rings[-1,0,1]])
        if np.max(np.abs(axis[1:]-rings[:,0,1]))>.0001:continue
        returns[tuple(row[:3])]=axis[:-1]
        keep[slots[start:start+96]]=False
    return keep

def block_strops(triangles):
    # A complete fixed strop is 40 rings of 12 quads. Use the fitted
    # centres, and leave clipped or reordered strips as exported.
    keep=np.ones(len(triangles),dtype=bool)
    ids=np.flatnonzero(np.max(np.abs(triangles[:,18:21]-[.213,.154,.087]),axis=1)<.0001)
    for run in np.split(ids,np.where(np.diff(ids)!=1)[0]+1):
        if len(run)!=960:continue
        band=triangles[run[::2],:6].reshape(40,12,2,3)
        axis=band[:,:,0].mean(axis=1)
        x,y,z=axis.mean(axis=0)
        if not (2<x<7 and 3<y<5 and z<-4):continue
        if np.max(np.abs(band[:,:,1]-np.roll(band[:,:,0],-1,axis=0)))>.0002:continue
        radii=np.linalg.norm(band[:,:,0]-axis[:,None,:],axis=2)
        if radii.min()<.006 or radii.max()>.011:continue
        strops.append(np.vstack([axis,axis[0]]))
        keep[run]=False
    return keep

strops=[]
returns={}
for i,label in enumerate(meta['classes']):
    t=data[data[:,23]==i]
    if not len(t):continue
    rgb=t[:,18:21]
    if label.startswith('paper-') or label=='Cypher':attach(label,t)
    elif label in ('Crystal','Wine','Bottle','Physic','Coal bed','Glazing'):attach(label,t)
    elif label=='other':
        # Exclude real-time contact overlays. The physical shadows come from the geometry.
        attach('Sundries',t[(rgb[:,0]<.98)&(rgb[:,0]>.01)])
    elif label in ('Fixed flames','flame') and (deep or zone=='battery'):attach('Wick',t)
    elif label in ('Fixed flames','Fixed glass','Fixed liquid'):continue
    elif label=='deck':
        if zone=='orlop':
            x,y,z=t[:,:3].T
            desk=(np.abs(x+17.645)<.957)&(np.abs(z)<.407)&(y> -1.59)&(y<-.81)&(np.min(t[:,[1,4,7]],axis=1)>-1.59)&(np.max(t[:,[1,4,7]],axis=1)>-1.03)
            t[desk,18:21]=(.332,.181,.074)
            attach('Timber',t[desk],.58)
            t=t[~desk]
        # Some exported double-sided deck sheets face down. Determine the
        # walked surface by its sheer and camber before shading the overhead.
        if zone=='hold':
            floor=np.zeros(len(t),dtype=bool)
        elif zone in ('upper','lower','orlop','gunroom','sickbay','forecastle'):
            x,y,z=t[:,:3].T
            ref={'upper':5.1,'lower':.62,'orlop':-1.75,'gunroom':.62,'sickbay':5.1,'forecastle':7.25}[zone]
            w=max(0,min(1,(ref+2)/3.2))
            level=ref+w*w*(3-2*w)*np.where(x<3,1.6*((3-x)/31)**2,.95*((x-3)/25)**2)+.16*(1-(z/7.5)**2)
            floor=(np.abs(y-level)<.23)&(np.abs(t[:,10])>.55)
        else:
            floor=t[:,10]>.55
        t[~floor,18:21]=(.64,.594,.493)
        attach('Deck',t[floor]);attach('Overhead',t[~floor])
    elif label.startswith('paint'):
        if zone=='battery' and label=='paint':
            drum=(np.hypot(t[:,0]-10,t[:,2])<.66)&(t[:,1]>3.13)&(t[:,1]<4.45)&(np.abs(rgb[:,0]-.501)<.002)
            attach('Drum',t[drum],.44)
            t=t[~drum]
            rgb=t[:,18:21]
        if zone=='hold' and label=='paint':
            bed=(t[:,1]<-6.09)&(np.abs(t[:,10])>.58)
            attach('Shingle',t[bed])
            t=t[~bed]
            rgb=t[:,18:21]
        if stern:
            cloth=(np.abs(t[:,21]-.35)<.003)&(np.abs(t[:,10])>.96)
            attach('Floorcloth',t[cloth])
            t=t[~cloth]
            rgb=t[:,18:21]
        planks=np.max(np.abs(rgb-[.49,.29,.09]),axis=1)<.003
        t[planks,18:21]=(.399,.479,.462) if stern else (.665,.545,.365)
        attach('Lining',t[planks],.32)
        leather=np.max(np.abs(rgb-[.032,.023,.021]),axis=1)<.0005
        attach('Leather',t[leather])
        attach('Paint',t[~planks&~leather],.36)
    elif label.startswith('metal'):
        if forecastle:
            casting=(np.hypot(t[:,0]-12.75,t[:,2])<.324)&(t[:,1]>9.5)&(t[:,1]<10.06)&(rgb[:,0]>.28)
            t[casting,18:21]=np.where((rgb[casting,0:1]<.45)|(t[casting,1:2]<9.55),.36,.16)
            attach('Bell',t[casting],.34,.81)
            t=t[~casting]
            rgb=t[:,18:21]
        brass=rgb[:,0]>.28
        black=(t[:,21]>.3308)&(t[:,21]<.3312)
        t[black,18:21]=(.019,.02,.023)
        attach('Blacking',t[black],.295,.24)
        attach('Iron',t[~black&~brass],.31,.56)
        attach('Brass',t[brass],.21,.86)
    elif label.startswith('wood'):
        if zone=='lower' and label=='wood':
            for name,colour in [('Bitt',[.162,.075,.033]),('Crosspiece',[.196,.092,.039]),('Standard',[.211,.101,.046])]:
                hit=(np.max(np.abs(t[:,18:21]-colour),axis=1)<.00015)&(t[:,0]>15.9)&(t[:,0]<20.5)&(np.abs(t[:,2])<2)&(t[:,1]<2.6)
                attach(name,t[hit],.56)
                t=t[~hit]
            rgb=t[:,18:21]
        if zone=='battery' and label=='wood':
            t=t[fixed_returns(t)&block_strops(t)]
            rgb=t[:,18:21]
        ochre=(np.max(np.abs(rgb-[.492,.232,.052]),axis=1)<.006)|(
            np.max(np.abs(rgb-[.462,.218,.049]),axis=1)<.006)
        t[ochre,18:21]=(.511,.271,.081)
        wheel=np.abs(rgb[:,0]-.165)<.001
        t[wheel,18:21]=(.197,.125,.072)
        attach('Ochre',t[ochre],.425)
        attach('Wheels',t[wheel],.46)
        if zone=='hold' and label=='woodI':
            staves=(t[:,0]<14)&(np.abs(t[:,9])<.65)
            attach('Staves',t[staves&~ochre&~wheel],.59)
            attach('Timber',t[~staves&~ochre&~wheel],.51)
        else:attach('Timber',t[~ochre&~wheel],.44)
    elif label=='Cable':
        attach('Cable',t,.81)
    elif label.startswith('cloth'):
        attach('Canvas',t,.75)
    elif label=='hull':
        t[:,18:21]=(.12,.055,.033)
        attach('Hull',t)
    elif label!='flame':attach('Detail',t)

def strand(curve,points,r):
    line=curve.splines.new('POLY')
    line.points.add(len(points)-1)
    coords=np.column_stack((points,np.ones(len(points),dtype='f'))).astype('f')
    line.points.foreach_set('co',coords.ravel())
    line.points.foreach_set('radius',np.full(len(points),r,dtype='f'))

fibre_rng=np.random.default_rng(1805)
lint=bpy.data.curves.new('Loose hemp fibres','CURVE') if study else None
if study:
    lint.dimensions='3D'
    lint.bevel_depth=1
    lint.bevel_resolution=0

def fuzz(centre,outward,tangent,r,length):
    # A few ends spring free of the outer yarns. Work in metres, independent
    # of the sampling density of the carrier curve. Keep the roots buried.
    count=int(length[-1]*235)
    ids=np.searchsorted(length,fibre_rng.uniform(0,length[-1],count))
    side=np.cross(outward[ids],tangent[ids])
    curl=fibre_rng.normal(0,.0016,(count,1))
    start=centre[ids]+outward[ids]*r*.447
    drift=tangent[ids]*fibre_rng.uniform(-.007,.007,(count,1))
    lift=outward[ids]*(r*.05+fibre_rng.exponential(.00145,(count,1)).clip(0,.005))
    path=np.stack([start,start+.38*drift+.68*lift+side*curl,
                   start+drift+lift+side*curl*.53],axis=1)
    for points in path:
        strand(lint,points,.000064)
        lint.splines[-1].points[-1].radius=.000018

def lay(curve,points,r,close,loop=False,tarred=False):
    # Catmull-Rom interpolation through the fitted tackle. Transport the
    # cross-section through the bight so the lay never changes handedness.
    path=np.vstack([points[-2],points,points[1]]) if loop else np.vstack([points[0],points,points[-1]])
    samples=[]
    for a,b,c,d in zip(path,path[1:],path[2:],path[3:]):
        n=max(2,math.ceil(np.linalg.norm(c-b)/(r*(.144 if close else .32))))
        t=np.arange(n)[:,None]/n
        samples.append(b+.5*t*((c-a)+t*((2*a-5*b+4*c-d)+t*(-a+3*b-3*c+d))))
    axis=np.vstack([*samples,points[-1]])
    length=np.r_[0,np.cumsum(np.linalg.norm(np.diff(axis,axis=0),axis=1))]
    tangent=np.gradient(axis,axis=0)
    if loop:tangent[0]=tangent[-1]=axis[1]-axis[-2]
    tangent/=np.maximum(1e-9,np.linalg.norm(tangent,axis=1)[:,None])
    up=Vector((0,1,0))
    if abs(tangent[0,1])>.97:up=Vector((1,0,0))
    frame=[]
    for t in tangent:
        v=Vector(t)
        up=(up-v*up.dot(v)).normalized()
        frame.append(tuple(up))
    u=np.array(frame)
    v=np.cross(tangent,u)
    def radial(angle):
        return np.cos(angle)[:,None]*u+np.sin(angle)[:,None]*v
    turns=length*.8/r
    if loop:
        drift=math.atan2(np.dot(v[-1],u[0]),np.dot(u[-1],u[0]))
        turns=length/length[-1]*(2*math.pi*round(turns[-1]/(2*math.pi))+drift)
    for k in range(3):
        angle=turns+2*math.pi*k/3
        centre=axis+radial(angle)*r*.51
        strand(curve,centre,r*.484)
        if study and close and not tarred:
            fuzz(centre,radial(angle),tangent,r,length)
        if close:
            for j in range(9):
                fibre=radial(-length*1.96/r+j*2*math.pi/9)
                strand(curve,centre+fibre*r*.409,r*.087)

for tarred in (False,True):
    rows=data[(data[:,23]<0)&((data[:,23]==-4)==tarred)]
    curve=bpy.data.curves.new('Lines','CURVE')
    curve.dimensions='3D';curve.bevel_depth=1;curve.bevel_resolution=2;curve.use_fill_caps=True
    if not tarred:
        for axis in strops:lay(curve,axis,.009,False,True)
    skip=0
    for idx,row in enumerate(rows):
        if idx<skip:continue
        if row[21]<=0:continue
        a,b=row[:3],row[3:6]
        forward=forecastle and 15<a[0]<21 and a[2]<-2 and 7.52<a[1]<9.3
        nearby=(forward or (zone=='upper' and -15<a[0]<-2 and a[2]<-2) or
                (zone=='lower' and -3<a[0]<13 and a[2]<-2) or
                (zone=='battery' and -2<a[0]<12 and a[2]<-2 and 2.9<a[1]<5.2) or
                (stern and a[1]>6.5))
        if nearby and row[21]>=.011:
            skip=idx+1
            while skip<len(rows) and rows[skip,21]==row[21] and np.linalg.norm(rows[skip-1,3:6]-rows[skip,:3])<.0001:skip+=1
            points=np.vstack([a,rows[idx:skip,3:6]])
            if tuple(a) in returns:
                points=np.vstack([returns[tuple(a)],points])
            lay(curve,points,row[21],abs(a[0]-4.7)<1.4 or stern or forward,tarred=tarred)
            continue
        sag=float(row[22])*np.linalg.norm(b-a)
        n=8 if sag>.014 else 1
        line=curve.splines.new('POLY');line.points.add(n)
        for j,point in enumerate(line.points):
            u=j/n
            point.co=(*(a*(1-u)+b*u-[0,4*u*(1-u)*sag,0]),1)
            point.radius=row[21]
    obj=bpy.data.objects.new('Cordage',curve)
    scene.collection.objects.link(obj)
    curve.materials.append(material('Hemp',(.044,.033,.024) if tarred else (.237,.174,.107),.78))

if study:
    scene.collection.objects.link(bpy.data.objects.new('Loose ends',lint))
    lint.materials.append(material('Hemp',(.32,.235,.155),.84))

# Diffuse sky sampled at the apertures. The export contains only a local
# section. These soft sources approximate the missing sky and reflected sea.
def area(at,towards,power,width,height,color):
    lamp=bpy.data.lights.new('Skylight','AREA')
    lamp.shape='RECTANGLE';lamp.size=width;lamp.size_y=height
    lamp.energy=power*(.052 if air else .137);lamp.color=color
    if air:lamp.volume_factor=.0
    o=bpy.data.objects.new('Daylight',lamp)
    scene.collection.objects.link(o)
    o.location=at
    o.rotation_euler=Vector(towards).to_track_quat('-Z','Y').to_euler()
    o.visible_camera=False
if zone in ('battery','stern'):
    for x in [-5.5,-2.1,1.3,4.7,8.1,11.5,14.9]:
        for side in [-1,1]:
            area((x,4.03,side*(6.91-.007*max(0,x-5)**2)),(0,-.18,-side),58,.87,.73,(.76,.86,1))
    area((3,4.04,-6.95),(0,-.12,1),98,1,1.65,(.78,.91,1))
    for x in [-4,2,6.1,10,15,19]:
        area((x,4.92,0),(0,-1,0),62,2.7,2,(.81,.90,1))
    if zone=='battery':
        # The forward port pair and reflected light from the ceiling
        # reach the stove below the forecastle.
        for side in (-1,1):
            area((18.3,4.53,side*5.48),(-.09,-.08,-side),75,.95,.88,(.775,.87,1))
        area((19.21,5.19,1.08),(-.45,-.65,-.18),42,1.51,2.7,(1,.896,.766))
        if 'Glazing' in meta['classes']:
            # White light from the paired gratings over the work table.
            for z in (-.565,.565):
                area((15.821,5.33,z),(.16,-1,0),34,1.092,.708,(.86,.93,1))
        if meta['low'][0] < -12:
            for x in (-18.1,-14.7,-11.3,-8.1):
                for side in (-1,1):
                    area((x,4.42,side*(6.97-.006*max(0,-x-5)**2)),(0,-.18,-side),58,.87,.73,(.76,.86,1))
            for x in (-8.2,-12.1,-15.8):
                area((x,5.12,0),(0,-1,0),52,1.7,1.45,(.81,.90,1))
if zone in ('upper','lower','gunroom','sickbay'):
    code='UGD' if zone in ('upper','sickbay') else 'LGD'
    for gun in hull['guns']:
        if not gun['n'].startswith(code+'_'):continue
        x,y,z=gun['m'][12:15]
        if x<meta['low'][0] or x>meta['high'][0]:continue
        side=1 if z>0 else -1
        area((x,y+.08,side*(6.8-.0075*max(0,abs(x)-6)**2)),(0,-.22,-side),68,.85,.75,(.74,.865,1))
    if zone=='upper':
        area((-9.7,7.31,-1.53),(-.3,-.77,-.52),48,2.12,1.84,(.88,.932,1))
    if zone=='sickbay':
        area((17.2,7.04,1.46),(.2,-.47,1),25,2.2,1.2,(.99,.905,.77))
    if zone=='gunroom':
        for z in [-2.7,-1.35,0,1.35,2.7]:
            area((-28.72,3.23,z),(1,-.17,-.054*z),45,.95,.87,(.77,.88,1))
    for x in [-25.2,-20.35,-16.5,-11.6,-8.2,-5.6,-1.2,5.6,13.9,18.2,21.5]:
        if x<meta['low'][0] or x>meta['high'][0]:continue
        y=(7.1 if code=='UGD' else 2.76)+(1.6*((3-x)/31)**2 if x<3 else .95*((x-3)/25)**2)
        area((x,y,0),(0,-1,0),61 if code=='UGD' else 45,1.4,1.5,(.87,.925,1))
    if zone=='lower':
        area((5.6,.55,0),(0,-1,0),15,2.4,1.4,(.75,.86,1))
if deep:
    sky.inputs[1].default_value=.006
    for x,y,z in meta.get('lamps',hull['lamps']):
        if not (-3.6<y<-2.2 if zone=='hold' else -.5<y<.5):continue
        light=bpy.data.lights.new('Lantern','POINT')
        light.energy=(.4 if x>14 else 1.12) if zone=='hold' else .58
        light.color=(1,.594,.303) if zone=='orlop' else (1,.516,.218)
        light.shadow_soft_size=.035
        o=bpy.data.objects.new('Lantern',light)
        scene.collection.objects.link(o)
        o.location=(x,y,z)
    for x in ([] if zone=='hold' else [-8.2,13.9]):
        area((x,.68,0),(0,-1,0),1.35,1.5,1.2,(.65,.798,1))
    if zone=='hold':
        for x in [-8.2,5.6,13.9]:
            area((x,-1.98,0),(0,-1,0),.83,1.5,1.2,(.78,.86,1))
        area((19.15,-3.05,.3),(-1,-.4,0),.42,1.9,1.3,(1,.68,.41))
if stern:
    for z in range(-4,5):
        r=z*1.193
        area((-32.18+.017*r*r,7.95,r),(1,-.18,-.032*r),57,.81,.96,(.78,.885,1))
    area((-24,8.04,-3.5),(-.5,-1,.23),74,1.5,1.6,(.91,.78,.62))
    area((-26.95,7.96,5.11),(-.14,-.31,-1),92,1.25,1.15,(.91,.94,1))

# Horizontal water below the openings. Ship coordinates remain Y up.
if not deep:
    sea=material('Sea',(.013,.058,.084),.19,.21)
    for z in ([-1207,1207] if zone in ('lower','gunroom') else [0]):
        bpy.ops.mesh.primitive_plane_add(size=2400,location=(0,0,z),rotation=(math.pi/2,0,0))
        bpy.context.object.data.materials.append(sea)

if not deep:
    # A photographic sky for the view beyond the lights. Preserve the
    # incident daylight used for the interior and the glints on the waves.
    tree=scene.world.node_tree
    new=tree.nodes.new
    link=tree.links.new
    path=new('ShaderNodeLightPath')
    coords=new('ShaderNodeTexCoord')
    axes=new('ShaderNodeVectorMath')
    axes.operation='MULTIPLY'
    link(coords.outputs['Normal'],axes.inputs[0])
    axes.inputs[1].default_value=(1,4,1)
    clouds=new('ShaderNodeTexNoise')
    link(axes.outputs[0],clouds.inputs[0])
    clouds.inputs['Scale'].default_value=4
    clouds.inputs['Detail'].default_value=7
    ramp=new('ShaderNodeValToRGB')
    link(clouds.outputs[0],ramp.inputs[0])
    clear,overcast=ramp.color_ramp.elements
    clear.position=.31
    clear.color=(.142,.255,.399,1)
    overcast.position=.64
    overcast.color=(.86,.815,.74,1)
    view=new('ShaderNodeBackground')
    view.inputs[1].default_value=2.3 if forecastle else .46 if stern else .255
    link(ramp.outputs[0],view.inputs[0])
    mix=new('ShaderNodeMixShader')
    visible=new('ShaderNodeMath')
    visible.operation='MAXIMUM'
    link(path.outputs['Is Camera Ray'],visible.inputs[0])
    link(path.outputs['Is Glossy Ray'],visible.inputs[1])
    link(visible.outputs[0],mix.inputs[0])
    link(sky.outputs[0],mix.inputs[1])
    link(view.outputs[0],mix.inputs[2])
    link(mix.outputs[0],next(n for n in tree.nodes if n.type=='OUTPUT_WORLD').inputs[0])
if stern or zone=='hold':
    # Thin glazing with a weak surface reflection. No second refracting
    # interface on a zero-thickness sheet.
    mat=bpy.data.materials.new('Thin window glass')
    mat.use_nodes=True
    tree=mat.node_tree
    pane=tree.nodes.get('Principled BSDF')
    pane.inputs['Roughness'].default_value=.09
    pane.inputs['Metallic'].default_value=1
    pane.inputs['Base Color'].default_value=(.83,.92,.89,1)
    mix=tree.nodes.new('ShaderNodeMixShader')
    mix.inputs[0].default_value=.063 if stern else .106
    tree.links.new(tree.nodes.new('ShaderNodeBsdfTransparent').outputs[0],mix.inputs[1])
    tree.links.new(pane.outputs[0],mix.inputs[2])
    tree.links.new(mix.outputs[0],tree.nodes.get('Material Output').inputs[0])
    if zone=='hold':
        for s in (-1,1):
            bpy.ops.mesh.primitive_plane_add(size=1,location=(15.718,-2.94,s*.618),rotation=(0,math.pi/2,0))
            sheet=bpy.context.object
            sheet.scale=(.826,1.178,1)
            sheet.data.materials.append(mat)
    for i in (range(-4,5) if stern else []):
        z=i*1.1804
        bpy.ops.mesh.primitive_plane_add(size=1,location=(-31.85+.01756*z*z,8.626-.00237*z*z,z))
        sheet=bpy.context.object
        sheet.rotation_euler=Vector((1,.186,-.03512*z)).to_track_quat('Z','Y').to_euler()
        sheet.scale=(1.12,1.19,1)
        sheet.data.materials.append(mat)

# Photographic studies. Camera position, aim, focal length, focus distance,
# direction towards the sun, exposure compensation. Local ship coordinates.
views={
 'nap':((17.11,6.46,3.01),(17.56,6.274,3.34),48,.59,(-.34,.21,1),3.22),
 'turnback':((17.22,6.52,3.12),(17.68,6.285,3.46),54,.61,(.12,.19,1),3.27),
 'bridle':((17.15,6.67,2.61),(18.1,6.59,3.18),49,1.12,(-.4,.25,1),3.24),
 'linenfold':((16.79,6.91,2.47),(17.54,6.42,3.26),44,1.16,(-.33,.25,1),3.26),
 'portcloth':((16.42,6.56,2.44),(17.43,6.41,3.81),34,1.47,(-.42,.31,1),3.44),
 'daycot':((15.92,6.85,2.13),(18.92,6.21,3.57),34,2.47,(-.61,.29,1),3.52),
 'shawl':((17.61,6.89,2.52),(17.33,6.34,3.41),49,1.11,(.18,.18,1),3.1),
 'eyelets':((16.37,6.59,2.67),(17.27,6.29,3.19),55,1.08,(-.44,.27,1),3.35),
 'pillow':((17.68,6.68,2.73),(17.86,6.43,3.51),44,.87,(.3,.24,1),3.21),
 'scribe':((-20.21,-.01,-1.66),(-17.55,-.01,-.37),28,3,(0,1,0),8.3),
 'augers':((17.09,-.19,-2.14),(18.15,-.19,-.28),28,3,(0,1,0),8.33),
 'writing':((-16.38,-.11,1.27),(-17.78,-.11,.09),28,3,(0,1,0),7.72),
 'breeching':((3.24,4.25,-4.04),(4.76,4.25,-5.61),28,3,(-.36,.39,-1),2.66),
 'train':((4.07,4.35,-4.24),(4.68,4.35,-5.28),28,3,(-.52,.32,-1),2.93),
 'batterywalk':((.66,4.29,-3.34),(9.62,4.29,-5.73),28,3,(-.46,.31,-1),2.68),
 'panels':((-26.35,8.05,-.39),(-29,8.05,1.66),28,3,(-1,.227,-.23),2.51),
 'astrolabe':((-25.49,8,2.77),(-27.25,8,1.42),28,3,(-1,.25,-.36),2.54),
 'companionway':((-10.18,6.81,-2.26),(-4.55,6.81,-3.95),28,3,(.39,.29,-1),3.33),
 'lanes':((-6.55,6.65,2.33),(-9.46,6.65,5.62),28,3,(.39,.29,-1),3.56),
 'tablelight':((-24.21,7.63,3.29),(-27.12,7.39,1.73),33,3.0,(-1,.19,.28),2.65),
 'aftercabin':((-24.44,8.12,.08),(-28.24,7.36,1.75),30,3.42,(-1,.134,-.26),2.64),
 'astern':((-23.76,8.27,.37),(-29.23,7.68,1.49),30,3.9,(-1,.276,-.558),2.83),
 'parallel':((-25.75,7.76,1.24),(-26.88,7.58,1.79),43,1.19,(-1,.191,.377),2.45),
 'compass':((-26.02,7.88,2.19),(-26.96,7.56,1.71),51,1.08,(-1,.211,-.42),2.11),
 'ruler':((-26.52,7.89,2.34),(-26.87,7.5,1.68),46,.79,(-1,.175,.31),2.21),
 'service':((-27.67,8.29,.54),(-26.49,7.61,2.06),38,1.91,(-1,.16,.266),2.42),
 'seaair':((-28.24,8.04,-2.36),(-31.46,8.04,.24),35,3.86,(-1,.253,.381),2.04),
 'benchlight':((-28.6,8.24,2.37),(-31.71,7.87,.11),36,3.3,(-1,.143,-.147),2.15),
 'meridian':((-25.93,7.775,1.42),(-26.85,7.555,1.78),48,.89,(-1,.162,-.176),2.71),
 'papersun':((-26.12,8.17,1.12),(-26.78,7.49,1.68),44,1.01,(-1,.162,.167),2.75),
 'noon':((-24.61,8.41,2.62),(-27.49,7.25,1.25),31,2.78,(-1,.38,-.44),2.68),
 'coat':((-27.88,8.21,.43),(-26.43,7.49,2.06),37,1.97,(-1,.197,.163),2.59),
 'crosslight':((-25.53,8.22,4.58),(-28.63,7.71,.99),29,3.79,(-1,.327,-.34),2.51),
 'leeway':((-29.18,8.43,-.86),(-31.81,8.02,1.93),32,3.09,(-1,.245,-.28),1.92),
 'flagdeck':((-30.08,8.29,-2.47),(-31.49,8.25,1.43),42,3.66,(-1,.241,.62),1.89),
 'panes':((-30.3,8.33,.15),(-31.77,8.08,-1.78),32,1.98,(-1,.202,-.49),1.81),
 'quiet':((-25.95,7.61,1.07),(-26.88,7.61,1.99),51,1.35,(-1,.19,.318),2.29),
 'wakeful':((-6.11,6.91,-2.64),(-11.71,6.29,-5.53),27,4.17,(-.65,.21,-1),3.55),
 'sidelight':((-6.49,6.66,-3.95),(-10.34,6.25,-5.48),37,3.84,(-.77,.26,-1),3.45),
 'framed':((-8.66,6.78,-3.63),(-10.73,6.36,-5.77),35,2.68,(-.56,.244,-1),3.55),
 'haze':((-8.75,5.98,-3.85),(-10.61,6.15,-5.66),31,2.41,(-.63,.22,-1),3.47),
 'byport':((-8.87,6.34,-5.97),(-10.72,6.49,-5.05),41,2.01,(-.53,.24,-1),3.29),
 'avast':((-9.34,7.16,-4.13),(-10.62,6.17,-5.21),36,1.86,(-.54,.29,-1),3.61),
 'stanchion':((-12.92,6.61,-2.4),(-7.68,6.18,-.23),27,3.87,(.43,.32,1),3.19),
 'vault':((-13.55,6.83,-2.47),(-6.74,6.41,-1.4),29,4.5,(.39,.29,-1),3.33),
 'openings':((-13.17,6.23,-2.29),(-7.61,6.38,-2.07),35,4.1,(.36,.32,1),3.23),
 'waistlight':((-6.86,6.73,2.23),(-10.42,6.31,.02),33,3.73,(-.42,.27,-1),3.48),
 'daybreak':((-4.21,6.52,-2.91),(-12.2,6.44,-2.96),33,5.2,(-.59,.215,-1),3.62),
 'rays':((-12.66,6.42,-2.19),(-7.82,6.34,-3.99),34,4.36,(.63,.23,-1),2.72),
 'risers':((-6.7,6.68,2.57),(-10.52,6.14,.42),32,3.4,(-.54,.26,-1),2.71),
 'timbers':((-13.58,6.91,-2.74),(-7.72,6.03,-1.44),27,4.36,(.24,.27,-1),2.66),
 'broadbeam':((-6.11,6.91,-2.64),(-11.71,6.29,-5.53),27,4.17,(-.65,.21,-1),2.56),
 'ladderway':((-10.04,6.45,-3.72),(-8.41,6.11,.66),29,3.57,(.13,.38,1),2.39),
 'orlopstairs':((-4.47,6.63,-2.82),(-10.99,6.11,-2.98),37,5.6,(-.85,.22,1),2.92),
 'braces':((-13.27,6.03,-2.09),(-7.48,6.37,-2.79),31,4.06,(.42,.31,1),2.81),
 'sally':((14.21,9.22,.69),(12.75,9.59,0),42,1.49,(.62,.19,-1),.66),
 'strike':((14.41,9.39,.27),(12.75,9.67,0),40,1.49,(.88,.24,-1),.35),
 'relief':((12.95,9.37,1.86),(12.75,9.64,0),45,1.67,(-.29,.23,1),.37),
 'carriage':((15.72,9.23,-2.06),(17.76,8.31,-4.07),32,2.64,(-.52,.52,1),.12),
 'camber':((16.14,8.36,-2.68),(17.49,8.14,-4.12),30,1.68,(-.39,.47,1),.36),
 'elevate':((18.49,9.17,-2.04),(17.91,8.47,-4.31),36,2.17,(-.71,.46,1),.15),
 'track':((17.56,8.61,-2.88),(17.97,8.09,-4.51),44,1.24,(-.49,.36,1),.15),
 'shoulder':((13.73,9.65,-.36),(12.75,9.74,0),48,.80,(.25,.33,-1),.49),
 'watch':((12.93,9.42,1.46),(12.75,9.63,0),45,1.32,(.33,.19,1),.48),
 'soundbow':((13.16,9.32,-.83),(12.75,9.57,0),51,.72,(.74,.28,-1),.31),
 'shortgun':((15.92,8.59,-2.62),(17.32,8.16,-3.92),30,2.03,(-.48,.27,-1),.55),
 'slide':((17.26,8.84,-2.47),(18.05,8.22,-4.29),33,1.78,(-.43,.36,-1),.34),
 'bed':((16.97,8.21,-2.97),(17.87,8.01,-4.12),37,1.31,(-.47,.27,-1),.44),
 'traverse':((19.17,8.79,-2.52),(17.81,8.24,-4.41),35,2.09,(.69,.32,-1),.52),
 'standards':((20.27,1.9,-2.84),(19.1,1.59,-1.03),31,2.03,(.31,.25,-1),3.73),
 'riding':((14.86,2.19,-3.41),(17.35,1.57,-1.33),32,3.0,(-.3,.32,-1),3.48),
 'bitts':((19.96,2.64,-3.23),(18.01,1.69,-1.19),28,2.4,(.45,.27,-1),3.23),
 'trestle':((5.36,3.51,-4.09),(6.2,3.34,-5.69),32,1.5,(-.34,.29,-1),3.62),
 'mess':((5.73,4.32,-3.44),(6.38,3.75,-5.94),30,2.34,(-.28,.24,-1),3.65),
 'benchend':((17.8,6.35,1.99),(18.4,5.97,2.73),33,1.06,(-.31,.32,1),3.1),
 'linen':((15.93,6.92,2.15),(19.54,6.15,3.42),35,2.98,(.28,.25,1),3.12),
 'issue':((19.44,6.51,2.18),(18.37,5.97,2.88),29,1.46,(.42,.23,1),3.01),
 'ward':((20.12,6.73,1.93),(16.7,6.21,3.26),26,2.82,(-.54,.24,1),3.26),
 'sling':((-24.33,3.09,.08),(-25.77,2.83,1.35),29,1.68,(.72,.27,1),3.13),
 'clew':((-24.28,2.93,.54),(-24.966,2.737,1.11),36,.93,(-.41,.22,1),3.04),
 'surge':((16.1,6.81,2.19),(17.55,6.39,3.36),27,1.7,(-.34,.22,1),3.13),
 'cot':((19.51,6.7,2.31),(17.63,6.54,3.64),30,2.1,(.41,.17,1),3.23),
 'chocks':((-11.79,6.74,-2.27),(-9.48,6.1,-3.1),31,2.14,(-.51,.19,-1),3.31),
 'magazine':((18.85,-4.41,-.59),(15.9,-3.97,.11),23,2.88,(0,1,0),9.12),
 'grille':((19.03,-4.33,.65),(15.76,-3.63,.08),26,3.2,(0,1,0),9.5),
 'cooper':((5.91,-4.49,.64),(8.24,-4.22,1.93),34,1.89,(0,1,0),9.33),
 'tiers':((6.87,-4.53,-.25),(9.21,-4.64,1.62),30,1.65,(0,1,0),9.3),
 'powder':((18.94,-4.85,.29),(15.63,-3.99,-.18),24,3.2,(0,1,0),9.4),
 'screen':((17.98,-4.01,.73),(15.78,-3.16,-.1),34,2.41,(0,1,0),8.72),
 'kegs':((16.36,-4.61,-.38),(18.63,-4.89,1.57),34,2.48,(0,1,0),10.56),
 'dunnage':((5.75,-4.59,.12),(9.62,-5.04,1.46),26,3.4,(0,1,0),9.57),
 'shingle':((5.86,-5.85,.25),(8.4,-5.05,.1),28,2.5,(0,1,0),9.61),
 'well':((5.64,-4.64,.4),(1.53,-4.89,-.21),24,3.9,(0,1,0),9.43),
 'offing':((-24.95,8.47,3.41),(-28.16,7.57,1.37),24,4.1,(-1,.152,-.11),2.75),
 'locket':((-29.6,8.63,1.46),(-31.5,8.42,-.52),34,2.5,(-1,.235,-.08),1.56),
 'wake':((-27.75,8.49,-2.36),(-31.5,8.03,.44),34,4.1,(-1,.215,.29),2.07),
 'companion':((-6.08,6.88,2.67),(-10.82,6.02,.54),28,3.4,(-.26,.23,1),2.42),
 'posts':((-13.25,7.05,-2.66),(-7.9,6.32,-1.79),26,4.2,(.06,.284,-1),2.97),
 'waist':((-4.77,6.62,-3.08),(-.61,6.04,-1.09),27,3.8,(.36,.43,-1),1.82),
 'ladder':((-10.64,6.89,-3.09),(-8.57,6.29,-.39),30,3.2,(.37,.25,-1),2.52),
 'aisle':((-4.38,6.53,-2.86),(-12.2,6.44,-2.96),33,5.1,(-.42,.19,-1),2.92),
 'cable':((1.2,2.22,-2.93),(6.32,1.1,-1.18),27,4.17,(-.37,.27,-1),2.95),
 'hawse':((7.51,2.1,2.9),(4.73,1.33,-.1),26,3.52,(-.55,.29,1),3.27),
 'battery':((.63,2.26,-3.18),(4.38,1.65,-5.56),26,3.85,(-.34,.24,-1),2.51),
 'tier':((11.91,2.05,-2.82),(14.24,1.44,-.47),29,3.21,(-.22,.36,-1),3.37),
 'holdfast':((4.47,1.2,-3.4),(6.37,1.27,-5.65),35,2.42,(-.35,.31,-1),2.68),
 'lockers':((14.1,-.08,2.19),(17.73,-.66,1.19),26,3.1,(0,1,0),8.6),
 'bread':((-21.7,-.02,-2.16),(-24.6,-.79,-.05),25,3.45,(0,1,0),9.5),
 'lantern':((14.12,-.18,-2.2),(16.74,-.39,-.78),34,2.5,(0,1,0),8.4),
 'passage':((-10.66,-.12,-2.16),(-6.55,-.61,-.46),30,4.2,(0,1,0),8.8),
 'cockpit':((-14.19,-.03,-2.17),(-18.55,-.58,-2.66),28,3.52,(0,1,0),8.45),
 'screens':((-17.4,-.13,2.14),(-15.22,-.35,.14),30,2.5,(0,1,0),8.3),
 'medicine':((-16.17,-.08,1.16),(-18.24,-.61,-.16),32,2.5,(0,1,0),8.54),
 'baylight':((-20.21,-.01,-1.66),(-17.55,-.68,-.37),26,3.45,(0,1,0),8.3),
 'papers':((-16.91,-.06,1.18),(-17.97,-.69,.1),39,1.61,(0,1,0),7.1),
 'berth':((-19.67,-.04,1.32),(-17.58,-.6,.08),29,2.28,(0,1,0),7.78),
 'bench':((17.09,-.19,-2.14),(18.15,-.4,-.28),31,2.05,(0,1,0),8.33),
 'tools':((18.32,0,-2.24),(18.16,-.32,-.08),26,2.11,(0,1,0),7.85),
 'coils':((17.2,-.12,-1.13),(18.57,-.46,-2.9),28,2.13,(0,1,0),8.46),
 'lights':((-16.38,-.11,1.27),(-17.78,-.47,.09),29,1.88,(0,1,0),7.62),
 'drum':((8.8,4.74,-2.71),(10,3.78,0),28,2.53,(-.62,.32,-1),3.12),
 'forecap':((11.96,4.69,1.95),(9.5,3.88,-.44),26,2.37,(.64,.18,-1),2.86),
 'barrel':((7.89,4.12,2.67),(10,3.9,-.15),35,3.06,(-.72,.22,1),2.94),
 'cook':((19.41,4.71,2.71),(17.43,4.22,.23),25,2.56,(-.4,.26,1),3.01),
 'stove':((14.71,4.71,2.99),(17.03,4.26,.07),27,2.76,(-.4,.29,1),3.18),
 'cargo':((2.03,4.48,1.05),(3.63,3.61,2.6),32,1.78,(-.56,.23,1),3.08),
 'stowed':((-11.24,6.91,-2.21),(-9.36,6.08,-3.2),32,1.78,(-.39,.22,-1),3.08),
 'lashings':((4.87,3.92,1.24),(3.56,3.63,2.59),32,1.62,(-.56,.34,1),3.18),
 'whelps':((9.31,3.72,-1.89),(10,3.81,0),35,1.58,(-.72,.35,-1),3.17),
 'coppers':((19.46,4.55,2.34),(17.24,4.26,.4),26,2.38,(-.4,.29,1),3.3),
 'range':((19.65,4.84,.78),(16.95,4.21,0),28,2.2,(-.48,.2,-1),3.13),
 'kettle':((16.86,4.4,2.8),(16.98,4.3,0),30,2.18,(-.52,.41,1),3.18),
 'tubs':((15,4.59,2.45),(16.85,4.12,.15),27,2.33,(-.4,.29,1),3.18),
 'candle':((-17.04,-.09,.82),(-18.34,-.39,-.09),45,1.61,(0,1,0),7.1),
 'store':((15.11,-.07,-1.82),(17.68,-.49,-1.22),35,2.56,(0,1,0),7.92),
 'planks':((12.96,1.98,3.42),(14.54,1.04,.27),32,3.64,(-.67,.24,1),3.3),
 'grape':((9.24,2.24,-1.86),(5.85,1.12,-.86),27,3.7,(-.53,.27,-1),3.25),
 'thirtytwo':((3.88,1.37,-3.46),(6.13,1.42,-5.75),39,3.1,(-.46,.23,-1),2.94),
 'cabin':((-24.54,7.83,3.24),(-28.47,7.4,1.15),24,4.2,(-1,.115,.25),2.47),
 'charts':((-25.56,7.97,2.03),(-26.81,7.57,1.65),42,1.41,(-1,.105,.13),2.15),
 'desk':((-26.58,7.9,.01),(-26.02,7.21,3.79),32,3.7,(-1,.23,-.75),2.65),
 'stern':((-25.12,7.43,-2.65),(-30.75,7.225,-1.32),31,5.1,(-1,.21,-.13),2.13),
 'bay':((1.44,4.42,-3.36),(4.94,3.91,-6.31),26,3.85,(-.28,.33,-1),2.65),
 'coil':((2.31,3.55,-3.37),(4.61,3.49,-5.75),35,2.75,(-.33,.29,-1),2.62),
 'falls':((3.07,3.65,-5.95),(4.49,3.66,-6.17),46,1.25,(-.49,.34,-1),2.42),
 'purchase':((2.8,3.84,-6.34),(3.66,3.55,-6.86),47,1.04,(-.27,.33,-1),2.35),
 'block':((3.16,3.54,-6.13),(3.77,3.58,-6.79),38,.78,(-.17,.42,-1),2.23),
 'ironwork':((3.55,4.08,-5.89),(4.64,4.02,-6.51),51,1.05,(-.44,.33,-1),2.25),
 'rail':((2.69,4.22,-4.16),(4.59,3.94,-6.07),36,2.19,(-.51,.27,-1),2.12),
 'down':((1.46,4.62,-2.81),(4.73,3.84,-6.17),28,4.12,(-.61,.38,-1),2.48),
 'wheel':((2.86,3.28,-4.49),(4.41,3.42,-5.19),55,1.25,(-.35,.33,-1),2.44),
 'linchpin':((2.66,3.25,-4.34),(4.34,3.17,-5.54),49,1.62,(-.37,.31,-1),2.67),
 'contact':((2.54,3.06,-4.63),(4.28,3.25,-5.48),42,1.64,(-.32,.37,-1),2.71),
 'gunner':((3.05,3.49,-4.03),(4.71,3.75,-5.49),31,1.94,(-.37,.24,-1),2.56),
 'afternoon':((-24.3,7.9,3.59),(-28.16,7.27,1.37),26,4.1,(-1,.152,-.11),2.75),
 'orders':((-25.72,7.92,1.01),(-26.82,7.54,1.63),45,1.17,(-1,.146,.11),2.66),
 'quadrant':((-26.26,7.87,2.42),(-26.67,7.51,1.36),51,1.05,(-1,.17,.52),2.6),
 'daybook':((-25.97,8.31,1.83),(-26.74,7.49,1.6),40,1.13,(-1,.172,.08),2.73),
 'mahogany':((-25.56,7.97,2.03),(-26.81,7.54,1.65),42,1.41,(-1,.174,-.24),2.81),
 'light':((-24.4,7.67,-.24),(-28.8,7.56,2.48),24,3.9,(-1,.151,.42),2.66),
 'admiral':((-26.82,7.92,-.28),(-26.06,7.35,3.47),35,2.77,(-1,.166,-.74),2.45),
 'cheek':((2.25,3.64,-5.32),(4.36,3.68,-5.85),42,1.86,(-.47,.37,-1),2.64),
 'loop':((4.07,4.35,-4.24),(4.68,4.02,-5.28),45,1.1,(-.52,.32,-1),2.93),
 'chair':((-25.21,7.71,3.16),(-27.55,7.49,1.27),36,2.28,(-1,.158,.38),2.57),
 'log':((-25.87,8.22,1.17),(-26.81,7.62,1.71),46,1.25,(-1,.118,-.55),2.59),
 'iron':((3.24,4.25,-4.04),(4.76,3.96,-5.61),42,1.95,(-.36,.39,-1),2.55),
 'truck':((3.38,3.45,-4.35),(4.69,3.68,-5.41),34,1.37,(-.55,.34,-1),2.65),
 'deck':((.66,4.29,-3.34),(9.62,4.03,-5.73),30,4.2,(-.46,.31,-1),2.68),
 'tackle':((4.17,4.48,-3.74),(4.73,3.84,-5.15),37,1.45,(-.51,.35,-1),2.55),
}
if zone=='lower':
    # The material inspection uses identical lenses to the WebGPU playback.
    for key, control, eye, aim, lens in json.loads(Path(__file__).with_name('surface-views.json').read_text()):
        if not control.startswith('LowerRun_'):
            continue
        light, ev = views[control.split('_')[1]][-2:]
        views['floor'+key]=(eye,aim,lens,math.dist(eye,aim),light,ev)
# Use the identical observations on the desktop viewer and Cycles section.
for key, control, eye, aim, lens in json.loads(Path(__file__).with_name('landmarks.json').read_text()):
    if zone!={'LowerRun':'lower', 'Copper':'battery','GunStudy':'battery','Skylight':'upper',
              'Forecastle':'forecastle'}[control.split('_')[0]]:
        continue
    light, ev = views[control.split('_')[1]][-2:]
    views['survey'+key] = (eye,aim,lens,math.dist(eye,aim),light,ev)
dest.mkdir(exist_ok=False)
for key in shots:
    eye,aim,lens,focus,sun_dir,ev=views[key]
    cam.location=eye
    # Image up follows the ship's vertical rather than Blender's Z.
    back=(Vector(eye)-Vector(aim)).normalized()
    right=Vector((0,1,0)).cross(back).normalized()
    cam.rotation_euler=Matrix((right,back.cross(right),back)).transposed().to_euler()
    cam.data.lens=lens
    cam.data.dof.use_dof=not sphere
    if sphere:
        if eye[1]!=aim[1]:
            raise ValueError('Panorama requires a level horizon')
        cam.data.type='PANO'
        cam.data.panorama_type='EQUIRECTANGULAR'
    cam.data.dof.focus_distance=focus
    cam.data.dof.aperture_fstop=4.8
    sun.rotation_euler=(-Vector(sun_dir)).to_track_quat('-Z','Y').to_euler()
    sun.data.energy=0 if deep else 9.7 if forecastle else 13.6 if air else 4.8
    scene.view_settings.exposure=ev+.1
    scene.render.filepath=str(dest/(key+'.png'))
    bpy.ops.render.render(write_still=True)
with (root/'section.bin').open('rb') as section:
    digest = hashlib.file_digest(section, 'sha256').hexdigest()
settings = dict(inside_pitch=not forecastle,loose_ends=len(lint.splines) if study else 0,
    scattering_per_m=air,anisotropy=.42 if air else 0,area_scale=.052 if air else .137,
    blender=bpy.app.version_string, device=[d.name for d in prefs.devices if d.use] or ['CPU'],
    width=int(size), height=scene.render.resolution_y, samples=int(samples), bevel=int(samples)>=24,
    zone=zone,lighting='Lanterns and hatch bounce' if deep else 'Direct sun and open sky' if forecastle else 'Daylight with area sources at apertures and sea bounce', world=list(sky.inputs[0].default_value),
    sky_strength=sky.inputs[1].default_value, sun_w_m2=sun.data.energy, sun_color=list(sun.data.color),
    transform=scene.view_settings.view_transform, look=scene.view_settings.look, fstop=cam.data.dof.aperture_fstop,
    section_sha256=digest, continuous_returns=len(returns), strops=len(strops), records=len(data), views={})
for k in shots:
    eye,aim,lens,focus,sun_dir,ev=views[k]
    settings['views'][k]=dict(eye_m=eye, aim_m=aim, lens_mm=None if sphere else lens, focus_m=None if sphere else focus,
        to_sun=sun_dir, exposure=ev+.1, sha256=hashlib.sha256((dest/(k+'.png')).read_bytes()).hexdigest())
if sphere:
    settings.update(projection='equirectangular',fstop=None)
if weave:
    settings.update(crossed_threads=True,raised_fibres=nap_count)
(dest/'settings.json').write_text(json.dumps(settings,indent=2))
