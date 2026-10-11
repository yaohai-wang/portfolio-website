import bpy,json
from pathlib import Path
p=Path(__file__).resolve().parent.parent
bpy.ops.wm.open_mainfile(filepath=str(p/'vendor/snow/Snow/snow_v4.2.blend'),use_scripts=False)
rig=bpy.data.objects['RIG-Snow']
d={'head_materials':[s.material.name if s.material else None for s in bpy.data.objects['GEO-snow-head'].material_slots],'materials':[],'bones':[]}
for m in bpy.data.materials:
 if any(s in m.name for s in ['skin','head','eye']):d['materials'].append({'name':m.name,'nodes':[(n.type,n.name) for n in m.node_tree.nodes] if m.use_nodes else []})
for b in rig.pose.bones:
 if any(s in b.name.lower() for s in ['lid','eye','lip','jaw']):d['bones'].append({'name':b.name,'loc':list(b.location),'rotation':list(b.rotation_euler),'props':{k:str(b[k]) for k in b.keys() if not k.startswith('_')},'head':list(b.head),'tail':list(b.tail)})
(p/'head-study/snow-rig-inspection.json').write_text(json.dumps(d,indent=2))
