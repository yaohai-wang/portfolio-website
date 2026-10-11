"""Add the chair support discovered during the alternate camera review."""
import bpy,sys
from pathlib import Path
root=Path(__file__).resolve().parent;sys.path.insert(0,str(root))
from objects import _chair_base
if 'Chair | hydraulic lift column' not in bpy.data.objects:
    before=set(bpy.data.objects)
    _chair_base(tuple(bpy.data.materials[n] for n in ['Objects | graphite chair frame','Objects | charcoal woven mesh','Objects | charcoal chair upholstery']))
    collection=bpy.data.collections['03 Objects']
    for ob in set(bpy.data.objects)-before:
        for old in list(ob.users_collection):old.objects.unlink(ob)
        collection.objects.link(ob)
print('Chair support completed',flush=True)
