"""Render each universe from the same complete desk model, never prop layers.

Blender --background --python render_unified.py -- --styles comic ink --width 960
"""
import argparse
import hashlib
import json
import sys
import time
from pathlib import Path

import bpy

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
STYLES = ('watercolor', 'comic', 'punk', 'mandala', 'pop', 'future',
          'renaissance', 'ink', 'graffiti', 'offset')


def fingerprint(scene):
    """Record layout independently from material and light style changes."""
    rows = [(obj.name, obj.type, [round(v, 6) for row in obj.matrix_world for v in row])
            for obj in scene.objects if obj.type not in {'LIGHT', 'CAMERA'}]
    return hashlib.sha256(json.dumps(sorted(rows)).encode()).hexdigest()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--styles', nargs='+', choices=STYLES, default=list(STYLES))
    parser.add_argument('--width', type=int, default=1920)
    parser.add_argument('--samples', type=int, default=64)
    parser.add_argument('--fast', action='store_true', help='Share fixed-pigment materials using per-object attributes')
    parser.add_argument('--resume', action='store_true', help='Keep finished renders with this same scene fingerprint')
    parser.add_argument('--refresh', action='store_true', help='Replace requested styles while retaining other manifest entries')
    parser.add_argument('--output', type=Path,
                        default=HERE.parents[1] / 'archive/legacy-desk-universes-generated/unified-scene')
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
    if args.fast:
        from unified_materials_fast import apply_style
    else:
        from unified_materials import apply_style
    args.output.mkdir(parents=True, exist_ok=True)
    manifest = args.output / 'render-manifest.json'
    records = json.loads(manifest.read_text()) if args.resume and manifest.exists() else []
    for style in args.styles:
        start = time.time()
        bpy.ops.wm.open_mainfile(filepath=str(HERE / 'desk-unified.blend'))
        scene = bpy.context.scene
        model_hash = fingerprint(scene)
        previous = next((row for row in records if row['style'] == style), None)
        if not args.refresh and previous and previous['geometry'] == model_hash and previous['width'] == args.width and (args.output / previous['file']).exists():
            print(f'UNIFIED_KEEP {style}', flush=True)
            continue
        apply_style(scene, style)
        assert fingerprint(scene) == model_hash, 'A material style must not move desk objects'
        scene.render.resolution_x = args.width
        scene.render.resolution_y = round(args.width * 10 / 16)
        scene.render.resolution_percentage = 100
        scene.render.film_transparent = False
        scene.render.image_settings.file_format = 'PNG'
        scene.render.image_settings.color_mode = 'RGB'
        scene.render.image_settings.color_depth = '8'
        scene.render.image_settings.compression = 30
        if scene.render.engine == 'BLENDER_EEVEE_NEXT':
            scene.eevee.taa_render_samples = args.samples
        elif scene.render.engine == 'CYCLES':
            scene.cycles.samples = args.samples
            scene.cycles.use_denoising = True
        scene.camera.data.dof.use_dof = False
        scene.render.filepath = str(args.output / f'{style}.png')
        print(f'UNIFIED_START {style}', flush=True)
        bpy.ops.render.render(write_still=True)
        row = {'style': style, 'file': f'{style}.png', 'geometry': model_hash,
               'objects': len(scene.objects), 'engine': scene.render.engine,
               'width': scene.render.resolution_x, 'height': scene.render.resolution_y,
               'seconds': round(time.time() - start, 2)}
        records = [entry for entry in records if entry['style'] != style] + [row]
        records.sort(key=lambda entry: STYLES.index(entry['style']))
        manifest.write_text(json.dumps(records, indent=2))
        print('UNIFIED_DONE ' + json.dumps(row), flush=True)


if __name__ == '__main__':
    main()
