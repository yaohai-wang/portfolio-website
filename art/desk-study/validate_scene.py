"""Verify packed images and editable parts in the saved Blender deliverable."""
import bpy, json
from pathlib import Path
root=Path(__file__).resolve().parent
s=bpy.context.scene
groups=['01 Furniture','02 Devices','03 Objects','04 Room and skyline','05 Lighting']
assert all(g in bpy.data.collections for g in groups)
assert s.camera and s.camera.type=='CAMERA'
images=[i for i in bpy.data.images if i.source=='FILE']
assert len(images)==3 and all(i.packed_file for i in images)
assert 'Desk | solid walnut rounded top' in bpy.data.objects
s.unit_settings.system='METRIC';s.unit_settings.length_unit='METERS'
report={'objects':len(bpy.data.objects),'meshes':len(bpy.data.meshes),'materials':len(bpy.data.materials),'collections':groups,'packed_images':[i.name for i in images],'camera':s.camera.name,'estimated_desktop_dimensions_m':list(bpy.data.objects['Desk | solid walnut rounded top'].dimensions),'reference_dimensions_are_estimates':True}
(root/'scene-info.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
bpy.ops.wm.save_as_mainfile(filepath=str(root/'yaohai-desk.blend'))
print('DESK_VALIDATED',json.dumps(report,ensure_ascii=False),flush=True)
