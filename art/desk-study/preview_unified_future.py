import bpy,sys
from pathlib import Path
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
from unified_materials import apply_style
bpy.ops.wm.open_mainfile(filepath=str(HERE/'desk-unified.blend'))
s=bpy.context.scene
apply_style(s,'future')
s.render.resolution_x=960;s.render.resolution_y=600;s.render.resolution_percentage=100
s.eevee.taa_render_samples=32
s.render.use_border=False;s.render.use_crop_to_border=False
s.render.image_settings.file_format='PNG';s.render.filepath=str(HERE/'renders'/'unified-medium-future-v2.png')
bpy.ops.render.render(write_still=True)
