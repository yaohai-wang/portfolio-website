"""Read the saved shared scene and export its main screen projection; never render/save.

Run with Blender: blender -b --python export_monitor_layout.py
Only unified-layout.json and dist/desk-layout.js gain monitor coordinates.
"""
import json
from pathlib import Path
import sys

import bpy

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from build_unified_scene import monitor_screen_layout

bpy.ops.wm.open_mainfile(filepath=str(HERE / 'desk-unified.blend'))
bpy.context.view_layer.update()
scene = bpy.context.scene
monitor = monitor_screen_layout(scene)
quad = list(monitor['quad'].values())
metadata_path = HERE / 'unified-layout.json'
layout_path = HERE.parent.parent / 'dist' / 'desk-layout.js'
metadata = json.loads(metadata_path.read_text())
layout = json.loads(layout_path.read_text().split('=', 1)[1].strip().removesuffix(';'))
for current in [metadata, layout]:
    assert [current['sourceWidth'], current['sourceHeight']] == [scene.render.resolution_x, scene.render.resolution_y]
    current['monitorQuad'] = quad
metadata['monitorScreen'] = monitor
metadata_path.write_text(json.dumps(metadata, ensure_ascii=False, indent=2) + '\n')
layout_path.write_text('// Generated from the actual shared Blender camera; coordinates are percentages.\n'
                       + 'export const deskLayout = ' + json.dumps(layout, ensure_ascii=False, indent=2) + ';\n')
print('MONITOR_PROJECTION', json.dumps(monitor))
