"""Render an exterior-only display mask from the complete desk scene.

The approved artwork is displayed through this mask by the web page. White is
visible sky or distant City geometry; black is the room and every desk object.
The source Blender scene, camera, object geometry and original artwork are not
saved or modified. Antialiased edges follow the shared 1920 x 1200 camera.

Blender --background --python render_window_mask.py
"""
import argparse
import hashlib
import json
from pathlib import Path
import sys

import bpy

HERE = Path(__file__).resolve().parent
DEFAULT_OUTPUT = HERE.parents[1] / 'dist/assets/desk-universes/approved-window-mask.png'


def layout_fingerprint(scene):
    rows = [(obj.name, obj.type, [round(value, 6) for row in obj.matrix_world for value in row])
            for obj in scene.objects if obj.type not in {'LIGHT', 'CAMERA'}]
    return hashlib.sha256(json.dumps(sorted(rows)).encode()).hexdigest()


def emission_material(name, value):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    nodes = material.node_tree.nodes
    nodes.clear()
    emission = nodes.new('ShaderNodeEmission')
    emission.inputs['Color'].default_value = (value, value, value, 1)
    emission.inputs['Strength'].default_value = 1
    output = nodes.new('ShaderNodeOutputMaterial')
    material.node_tree.links.new(emission.outputs['Emission'], output.inputs['Surface'])
    return material


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])

    bpy.ops.wm.open_mainfile(filepath=str(HERE / 'desk-unified.blend'))
    scene = bpy.context.scene
    fingerprint = layout_fingerprint(scene)
    foreground = emission_material('Window mask | opaque foreground', 0)
    exterior = emission_material('Window mask | approved exterior region', 1)
    exterior_count = 0
    for obj in scene.objects:
        if obj.type not in {'MESH', 'CURVE', 'SURFACE', 'FONT', 'META'}:
            continue
        # The full-scene material pass already disables the old isolated
        # sculpture outline shell. Match that visibility for the mask edge.
        if any(slot.material and 'Fine contour ink' in slot.material.name
               for slot in obj.material_slots):
            obj.hide_render = True
        is_exterior = obj.name.startswith('City |')
        exterior_count += is_exterior
        obj.data.materials.clear()
        obj.data.materials.append(exterior if is_exterior else foreground)
        if obj.type == 'MESH':
            for polygon in obj.data.polygons:
                polygon.material_index = 0

    world = bpy.data.worlds.new('Window mask | white visible sky')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (1, 1, 1, 1)
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = 1
    scene.world = world
    scene.render.engine = 'BLENDER_EEVEE_NEXT'
    scene.eevee.taa_render_samples = 16
    scene.eevee.use_raytracing = False
    scene.use_nodes = False
    scene.render.use_compositing = False
    scene.render.use_sequencer = False
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.look = 'None'
    scene.view_settings.exposure = 0
    scene.view_settings.gamma = 1
    scene.view_settings.use_curve_mapping = False
    scene.render.dither_intensity = 0
    scene.render.resolution_x = 1920
    scene.render.resolution_y = 1200
    scene.render.resolution_percentage = 100
    scene.render.use_border = False
    scene.render.use_crop_to_border = False
    scene.render.film_transparent = False
    scene.camera.data.dof.use_dof = False
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGB'
    scene.render.image_settings.color_depth = '8'
    scene.render.image_settings.compression = 50
    assert layout_fingerprint(scene) == fingerprint, 'Mask must preserve all object transforms'
    args.output.parent.mkdir(parents=True, exist_ok=True)
    scene.render.filepath = str(args.output)
    bpy.ops.render.render(write_still=True)
    print('APPROVED_WINDOW_MASK ' + json.dumps({
        'output': str(args.output), 'geometry': fingerprint,
        'size': [1920, 1200], 'exterior_objects': exterior_count,
        'foreground': 'black', 'exterior': 'white',
        'source_blend_saved': False,
    }), flush=True)


if __name__ == '__main__':
    main()
