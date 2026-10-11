"""Render-equivalent compilation optimization for unified_materials.py.

Unlike a node group repeated by 80 different materials, a single shared Material
uses per-object uniforms for its RGB pigment and semantic mixing weight. The
locked illustration group, lighting, normal pass and texture math are unchanged.

The assembled desk has no multi-material objects or shared mesh data. For future
scene additions, this module conservatively leaves multi-material objects and
procedural/image-source materials on their original material, preserving results.
No rendering is performed by this module. Usage is identical to the locked API:
    from unified_materials_fast import apply_style
    apply_style(bpy.context.scene, 'future')
"""
import bpy
from unified_materials import apply_style as _apply_original

SHARED_PREFIX='Unified desk | shared object pigments | '


def consolidate_materials(scene, style_id):
    """Consolidate only constant-input instances of the locked style group.

    Can also be called just after unified_materials.apply_style. Object Color and
    Alpha become shader uniforms: RGB is the exact original source color; Alpha
    is the exact original Pigment Weight. Surface opacity remains 1 because the
    style group still emits an opaque shader and never uses alpha for transparency.
    """
    if scene.get('unified_medium_applied') != style_id:
        raise ValueError('Apply the requested original style before consolidation')
    if scene.get('unified_materials_consolidated'):
        raise RuntimeError('Reload the original blend before applying another style')
    group=bpy.data.node_groups['Unified desk medium | '+style_id]
    relevant=[ob for ob in scene.objects if ob.type in {'MESH','CURVE','SURFACE','FONT','META'} and not ob.hide_render]
    before={slot.material for ob in relevant for slot in ob.material_slots if slot.material}
    # Do not alter linked data used by ineligible objects, even in a future model.
    shared_data={ob.data for ob in relevant if ob.data.users>1}
    candidates=[]
    untouched=[]
    for ob in relevant:
        if len(ob.material_slots)!=1 or ob.data in shared_data:
            untouched.append((ob.name,'multiple slots or shared geometry'));continue
        mat=ob.material_slots[0].material
        if not mat or not mat.use_nodes:
            untouched.append((ob.name,'no node material'));continue
        shader=next((node for node in mat.node_tree.nodes
                     if node.type=='GROUP' and node.node_tree==group),None)
        if not shader:
            untouched.append((ob.name,'not the unified shader'));continue
        base=shader.inputs['Base Color']
        weight=shader.inputs['Pigment Weight']
        image=shader.inputs['Image Surface']
        if base.is_linked or weight.is_linked or image.is_linked or image.default_value!=0:
            # All native walnut/oak noise, optical coating and cover/screen images survive.
            untouched.append((ob.name,'procedural or image source'));continue
        candidates.append((ob,mat,tuple(base.default_value),float(weight.default_value)))
    common=bpy.data.materials.new(SHARED_PREFIX+style_id)
    common.use_nodes=True
    nt=common.node_tree;nt.nodes.clear()
    obj=nt.nodes.new('ShaderNodeObjectInfo');obj.name='Per-object original RGB and semantic weight'
    shader=nt.nodes.new('ShaderNodeGroup');shader.name='The unchanged common illustration medium';shader.node_tree=group
    output=nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(obj.outputs['Color'],shader.inputs['Base Color'])
    nt.links.new(obj.outputs['Alpha'],shader.inputs['Pigment Weight'])
    shader.inputs['Image Surface'].default_value=0
    nt.links.new(shader.outputs['Surface'],output.inputs['Surface'])
    common['unified_medium']=style_id
    common['unified_parameter_storage']='ObjectInfo.Color RGB + ObjectInfo.Alpha semantic pigment weight'
    original_names=set()
    for ob,mat,color,weight in candidates:
        ob['unified_source_material']=mat.name
        ob['unified_source_rgba']=color
        ob['unified_pigment_weight']=weight
        ob.color=(*color[:3],weight)
        ob.material_slots[0].material=common
        original_names.add(mat.name)
    after={slot.material for ob in relevant for slot in ob.material_slots if slot.material}
    scene['unified_materials_consolidated']=True
    stats={'render_materials_before':len(before),'render_materials_after':len(after),
           'consolidated_materials':len(original_names),'objects_using_one_material':len(candidates),
           'preserved_materials':sorted(m.name for m in after if m!=common),
           'multi_material_objects':sum(len(o.material_slots)>1 for o in relevant),
           'shared_mesh_data':len(shared_data),'style_group':group.name,
           'group_visual_math_unchanged':True}
    print('UNIFIED_MATERIAL_COMPILATION',stats,flush=True)
    return stats


def apply_style(scene,style_id):
    stats=_apply_original(scene,style_id)
    stats['compilation']=consolidate_materials(scene,style_id)
    return stats
