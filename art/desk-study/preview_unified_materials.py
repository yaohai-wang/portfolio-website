import bpy,sys,json
from pathlib import Path
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
from unified_materials import apply_style
for style in ['watercolor','ink']:
    bpy.ops.wm.open_mainfile(filepath=str(HERE/'desk-unified.blend'))
    scene=bpy.context.scene
    print('METADATA',[ (m.name,dict(m.items())) for m in bpy.data.materials if m.get('desk_base_color')][:5],flush=True)
    apply_style(scene,style)
    scene.render.resolution_x=720;scene.render.resolution_y=450
    scene.render.resolution_percentage=100
    scene.eevee.taa_render_samples=24
    scene.render.use_border=False;scene.render.use_crop_to_border=False
    scene.render.image_settings.file_format='PNG'
    scene.render.filepath=str(HERE/'renders'/('unified-medium-'+style+'-v2.png'))
    bpy.ops.render.render(write_still=True)
