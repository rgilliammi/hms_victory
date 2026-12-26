import bpy
S=bpy.context.scene
print("engines",[i.identifier for i in S.render.bl_rna.properties['engine'].enum_items])
print("comp", hasattr(S,'compositing_node_group'), hasattr(S,'node_tree'))
m=bpy.data.materials.new('t'); print('nt',m.node_tree is not None)
nt=m.node_tree
for t in ['ShaderNodeBsdfPrincipled','ShaderNodeBsdfGlass','ShaderNodeVolumePrincipled','ShaderNodeVolumeAbsorption','ShaderNodeVolumeScatter','ShaderNodeTexNoise','ShaderNodeTexWave','ShaderNodeTexBrick','ShaderNodeMix','ShaderNodeBump','ShaderNodeDisplacement','ShaderNodeTexSky','ShaderNodeSubsurfaceScattering','ShaderNodeBevel','ShaderNodeAmbientOcclusion']:
    try:
        n=nt.nodes.new(t); print(t,[(i.name,i.type) for i in n.inputs],'->',[o.name for o in n.outputs])
        if t=='ShaderNodeTexSky': print([i.identifier for i in n.bl_rna.properties['sky_type'].enum_items])
    except Exception as e: print(t,'ERR',e)
g=bpy.data.node_groups.new('c','CompositorNodeTree')
for t in ['CompositorNodeGlare','CompositorNodeRLayers','CompositorNodeComposite','NodeGroupOutput','CompositorNodeLensdist']:
    try:
        n=g.nodes.new(t); print(t,[(i.name,i.type) for i in n.inputs])
    except Exception as e: print(t,'ERR',e)
me=bpy.data.meshes.new('m'); o=bpy.data.objects.new('o',me); S.collection.objects.link(o)
mo=o.modifiers.new('oc','OCEAN'); print('ocean',[p.identifier for p in mo.bl_rna.properties])
print('mesh',hasattr(me,'use_auto_smooth'),hasattr(me,'shade_smooth'),hasattr(me,'set_sharp_from_angle'))
p=bpy.context.preferences.addons['cycles'].preferences
for t in ('OPTIX','CUDA'):
    try:
        p.compute_device_type=t; p.get_devices(); print(t,[(d.name,d.type) for d in p.devices])
    except Exception as e: print(t,e)
print('cyc',[x for x in dir(S.cycles) if 'denois' in x or 'bounce' in x or 'caustic' in x])
print('views',[i.identifier for i in S.view_settings.bl_rna.properties['view_transform'].enum_items], S.view_settings.view_transform)
