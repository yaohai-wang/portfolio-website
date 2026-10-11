"""Export an opened, possibly hand-edited .blend without rebuilding its face.

Example: Blender --disable-autoexec -b my-edited.blend --python this.py --
         --output /absolute/path/review.glb
Only the in-memory scene is optimized; this script never saves the source blend.
"""
import bpy,sys,argparse
from pathlib import Path

p=argparse.ArgumentParser();p.add_argument('--output',required=True)
a=p.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
output=Path(a.output).expanduser().resolve()
if output.suffix.lower()!='.glb':raise ValueError('Output must be a .glb file')
s=bpy.context.scene;s.frame_set(1)
required={'Blink_L','Blink_R','Smile_L','Smile_R','Look_Left','Look_Right'}
found={k.name for o in s.objects if o.type=='MESH' and o.data.shape_keys
       for k in o.data.shape_keys.key_blocks}
if required-found:raise ValueError('Missing editable expression keys: '+str(sorted(required-found)))

hair=[o for o in s.objects if o.name.startswith('Hair_') and o.type=='MESH'
      and o.get('web_export',True) and not o.data.shape_keys]
if hair:
    bpy.ops.object.select_all(action='DESELECT')
    for o in hair:o.select_set(True)
    bpy.context.view_layer.objects.active=hair[0]
    bpy.ops.object.join();bpy.context.object.name='Hair_WebCombined'
    bpy.context.object.hide_render=False
for o in list(s.objects):
    if o.type=='MESH' and o.get('web_export',True) and not o.data.shape_keys:
        bpy.context.view_layer.objects.active=o
        for modifier in list(o.modifiers):bpy.ops.object.modifier_apply(modifier=modifier.name)
bpy.ops.object.select_all(action='DESELECT')
for o in s.objects:
    if o.type not in {'CAMERA','LIGHT'} and o.get('web_export',True) and not o.hide_render:o.select_set(True)
output.parent.mkdir(parents=True,exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(output),export_format='GLB',use_selection=True,
    export_animations=True,export_animation_mode='SCENE',export_morph=True,
    export_morph_animation=True,export_apply=False,export_extras=True,
    export_cameras=False,export_lights=False)
print('EXPORTED_EDITED_SOURCE_WITHOUT_REBUILD',output)
