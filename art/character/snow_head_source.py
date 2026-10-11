"""Extract editable, dependency-free head study geometry from Blender Studio Snow.

Use Blender --disable-autoexec. No embedded text or CloudRig Python is executed.
The official source .blend is never overwritten. Source rig controls are evaluated
in a temporary appended scene and baked to ordinary meshes / shape keys. Snow's
own Smile corrective alone is not treated as a complete smiling expression.
"""
from pathlib import Path
from collections import Counter
import bpy
from mathutils import Vector

SOURCE_URL = 'https://studio.blender.org/characters/snow/v4/'
LICENSE_URL = 'https://creativecommons.org/licenses/by/4.0/'
ATTRIBUTION = 'Snow Rig (CC) Blender Foundation | studio.blender.org'


def _coords(ob, depsgraph):
    evaluated = ob.evaluated_get(depsgraph)
    data = evaluated.to_mesh(preserve_all_data_layers=True, depsgraph=depsgraph)
    result = [evaluated.matrix_world @ v.co for v in data.vertices]
    evaluated.to_mesh_clear()
    return result


def _snapshot(ob, collection, depsgraph, name):
    evaluated = ob.evaluated_get(depsgraph)
    data = bpy.data.meshes.new_from_object(evaluated, preserve_all_data_layers=True,
                                         depsgraph=depsgraph)
    data.name = name + '_EditableGeometry'
    data.transform(evaluated.matrix_world)
    # Snow uses object-level material slots; mesh slots alone can be empty.
    # Blender clears polygon indices when all material slots are removed.
    # Save / restore them so the source inner-mouth and lip regions survive.
    material_indices = [polygon.material_index for polygon in data.polygons]
    data.materials.clear()
    for slot in ob.material_slots:
        data.materials.append(slot.material)
    for polygon, material_index in zip(data.polygons, material_indices):
        polygon.material_index = material_index
    data.update()
    result = bpy.data.objects.new(name, data)
    collection.objects.link(result)
    for polygon in data.polygons:
        polygon.use_smooth = True
    result['source_object'] = ob.name
    result['source_asset'] = SOURCE_URL
    result['source_license'] = LICENSE_URL
    result['source_credit'] = ATTRIBUTION
    result['construction'] = 'Blender Studio traditional character base; evaluated rig baked locally, no image-to-3D'
    return result


def _world_offset(bone, vector):
    """Move a pose control along a specified rig/world direction in source units."""
    # Snow rig object is identity. Basis is local to the rest orientation.
    bone.location = bone.bone.matrix_local.to_3x3().inverted() @ Vector(vector)


def load_snow_head(source_path):
    """Return head, eyes, brows, objects and metadata in unchanged source units.

    Preserves caller scene. Does not retain source armature, constraints, drivers,
    custom UI, helper meshes, or body. The returned head includes baked Blink_L/R
    and Smile_L/R. Expression bake is a study and still requires visual review.
    """
    source_path = Path(source_path).resolve()
    if not source_path.is_file():
        raise FileNotFoundError(source_path)
    bpy.context.preferences.filepaths.use_scripts_auto_execute = False
    destination = bpy.context.scene
    old_objects = set(bpy.data.objects)
    old_collections = set(bpy.data.collections)
    old_images = set(bpy.data.images)
    old_texts = set(bpy.data.texts)
    source_scene = None
    output = bpy.data.collections.new('Snow_Source_HeadStudy')
    destination.collection.children.link(output)
    created = []
    try:
        # Appending a scene loads its dependency graph without opening/running the
        # file. No bpy Text is executed and auto execution remains disabled.
        with bpy.data.libraries.load(str(source_path), link=False) as (available, loaded):
            loaded.scenes = available.scenes[:1]
        source_scene = loaded.scenes[0]
        bpy.context.window.scene = source_scene
        source_objects = list(source_scene.objects)

        def find(name):
            exact = next((o for o in source_objects if o.name == name), None)
            return exact or next(o for o in source_objects if o.name.startswith(name + '.'))

        rig = find('RIG-Snow')
        source_head = find('GEO-snow-head')
        source_eyes = [find('GEO-snow-eyes'), find('GEO-snow_eye_corneas')]
        source_brows = find('GEO-snow-eyebrows')
        selected = [source_head, *source_eyes, source_brows]
        # Use a clean, final level-one subdivision: source visibility switches
        # may disable its own modifier in viewport evaluation.
        for obj in selected:
            for mod in list(obj.modifiers):
                if mod.type == 'SUBSURF':
                    obj.modifiers.remove(mod)
            mod = obj.modifiers.new('Study source subdivision', 'SUBSURF')
            mod.levels = mod.render_levels = 1
        bpy.context.view_layer.update()
        depsgraph = bpy.context.evaluated_depsgraph_get()
        names = ['Face_SnowHead', 'Eye_SnowSurface', 'Eye_SnowCornea', 'Face_SnowBrows']
        for source, name in zip(selected, names):
            created.append(_snapshot(source, output, depsgraph, name))
        head, *rest = created
        head.shape_key_add(name='Basis')
        baseline = [v.co.copy() for v in head.data.vertices]
        metadata = {'source': SOURCE_URL, 'source_file': source_path.name,
                    'license': LICENSE_URL, 'credit': ATTRIBUTION,
                    'embedded_scripts_executed': False,
                    'units': 'unchanged Blender Studio source units',
                    'expression_status': 'source rig control snapshots; visual approval pending',
                    'source_vertices': len(source_head.data.vertices),
                    'head_vertices': len(baseline), 'shape_keys': {}}

        def bake(label, controls):
            saved = {name: rig.pose.bones[name].matrix_basis.copy() for name in controls}
            try:
                for name, delta in controls.items():
                    _world_offset(rig.pose.bones[name], delta)
                bpy.context.view_layer.update()
                posed = _coords(source_head, depsgraph)
                if len(posed) != len(baseline):
                    raise RuntimeError(f'{label}: source topology changed during pose bake')
                key = head.shape_key_add(name=label)
                for dest, point in zip(key.data, posed):
                    dest.co = point
                differences = [(a-b).length for a,b in zip(posed, baseline)]
                maximum = max(differences)
                if maximum < 1e-5:
                    raise RuntimeError(f'{label}: source rig did not deform the mesh; not accepting a fake expression')
                metadata['shape_keys'][label] = {
                    'max_displacement': maximum,
                    'vertices_moved': sum(d > 1e-6 for d in differences),
                    'controls_world_offsets': controls}
            finally:
                for name, matrix in saved.items():
                    rig.pose.bones[name].matrix_basis = matrix
                bpy.context.view_layer.update()

        for side, sign in [('L', 1), ('R', -1)]:
            bake('Blink_' + side, {
                'MSTR-Eyelid_Upper.' + side: (0, 0, -.026),
                'MSTR-Eyelid_Lower.' + side: (0, 0, .004)})
            # Actual mouth corner control deformation plus a small upper cheek
            # lift, rather than merely setting the source Smile corrective.
            bake('Smile_' + side, {
                'ACT-Lips_Corner.' + side: (.004 * sign, -.0005, .0045),
                'MSTR-Eye_Ring_Lower.' + side: (0, 0, .001)})

        for image in set(bpy.data.images) - old_images:
            if image.filepath.startswith('//'):
                image.filepath = str((source_path.parent / image.filepath[2:]).resolve())
        # All copied nodes have evaluated/static values; source rig references
        # in material drivers are removed from source-derived material trees.
        visited = set()
        def remove_node_drivers(tree):
            if tree is None or tree in visited:
                return
            visited.add(tree)
            tree.animation_data_clear()
            for node in tree.nodes:
                if node.type == 'GROUP':
                    remove_node_drivers(node.node_tree)
        for obj in created:
            for mat in obj.data.materials:
                if mat:
                    mat.animation_data_clear()
                    remove_node_drivers(mat.node_tree)
        metadata['objects'] = [{'name': ob.name, 'vertices': len(ob.data.vertices),
                                'uv_layers': list(ob.data.uv_layers.keys()),
                                'materials': [m.name if m else None for m in ob.data.materials],
                                'material_indices': dict(Counter(p.material_index for p in ob.data.polygons))}
                               for ob in created]
        return {'head': head, 'eyes': created[1:3], 'brows': created[3],
                'objects': created, 'metadata': metadata}
    finally:
        bpy.context.window.scene = destination
        # Only remove datablocks appended by this function, never caller content.
        for ob in list(set(bpy.data.objects) - old_objects - set(created)):
            bpy.data.objects.remove(ob, do_unlink=True)
        if source_scene and source_scene.name in bpy.data.scenes:
            bpy.data.scenes.remove(source_scene)
        for collection in list(set(bpy.data.collections) - old_collections - {output}):
            bpy.data.collections.remove(collection)
        for text in list(set(bpy.data.texts) - old_texts):
            bpy.data.texts.remove(text)
        bpy.context.view_layer.update()
