import bpy,json
from pathlib import Path
from mathutils import Vector
p=Path(__file__).resolve().parent.parent
bpy.ops.wm.open_mainfile(filepath=str(p/'vendor/snow/Snow/snow_v4.2.blend'),use_scripts=False)
info={'objects':[],'armatures':{},'texts':list(bpy.data.texts.keys())}
for o in bpy.data.objects:
 d={'name':o.name,'type':o.type,'hide':o.hide_render,'location':list(o.location),'scale':list(o.scale)}
 if o.type=='MESH':
  coords=[o.matrix_world@v.co for v in o.data.vertices]
  d.update(vertices=len(o.data.vertices),bbox=[[min(v[i] for v in coords) for i in range(3)],[max(v[i] for v in coords) for i in range(3)]],materials=[m.name if m else None for m in o.data.materials],modifiers=[(m.name,m.type) for m in o.modifiers],keys=list(o.data.shape_keys.key_blocks.keys()) if o.data.shape_keys else [])
 if o.type=='ARMATURE':info['armatures'][o.name]=[{'name':b.name,'head':list(b.head),'tail':list(b.tail)} for b in o.data.bones if any(s in b.name.lower() for s in ['eye','lid','lip','head','jaw'])]
 info['objects'].append(d)
(p/'head-study/snow-inspection.json').write_text(json.dumps(info,indent=2))
print('SOURCE_INSPECTION_READY')
