"""Small geometry-review previews only; no universe styling or website output."""
import argparse
from pathlib import Path
import sys

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
OUTPUT = HERE.parents[1] / 'work/qa/desk-personal-props'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--view', choices=['overview', 'desk', 'shelf', 'phone'], default='overview')
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    bpy.ops.wm.open_mainfile(filepath=str(HERE / 'desk-unified.blend'))
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 12
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1100
    scene.render.resolution_y = 720
    scene.render.resolution_percentage = 100
    if args.view == 'overview':
        scene.render.resolution_y = 688
    elif args.view == 'desk':
        scene.camera.location = (-1.38, -1.60, 1.52)
        target = Vector((-.48, .035, 1.01))
        scene.camera.rotation_euler = (target-scene.camera.location).to_track_quat('-Z', 'Y').to_euler()
        scene.camera.data.lens = 56
    elif args.view == 'phone':
        scene.camera.location = (-.93, -.61, 1.39)
        target = Vector((-.395, .285, 1.095))
        scene.camera.rotation_euler = (target-scene.camera.location).to_track_quat('-Z', 'Y').to_euler()
        scene.camera.data.lens = 77
    else:
        scene.camera.location = (.65, -.26, 2.025)
        target = Vector((1.075, .69, 1.69))
        scene.camera.rotation_euler = (target-scene.camera.location).to_track_quat('-Z', 'Y').to_euler()
        scene.camera.data.lens = 70
    scene.render.use_border = False
    scene.render.use_crop_to_border = False
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = str(OUTPUT / (args.view + '-model.png'))
    OUTPUT.mkdir(parents=True, exist_ok=True)
    bpy.ops.render.render(write_still=True)
    # No save: the model's shared camera, materials and settings stay unchanged.


if __name__ == '__main__':
    main()
