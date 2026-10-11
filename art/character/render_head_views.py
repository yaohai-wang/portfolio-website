"""Render reproducible inspection views from an already saved editable study."""
import bpy,sys,argparse
from pathlib import Path
from mathutils import Vector

p=argparse.ArgumentParser()
p.add_argument('--views',default='three-quarter,side,back,no-glasses,blink')
p.add_argument('--size',type=int,default=800)
p.add_argument('--samples',type=int,default=24)
a=p.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
out=Path(__file__).resolve().parent.parent/'head-study'
s=bpy.context.scene
s.render.resolution_x=s.render.resolution_y=a.size
s.cycles.samples=a.samples
s.render.threads_mode='FIXED';s.render.threads=6
original={o:o.hide_render for o in s.objects}
positions={'front':(0,-5,.73),'three-quarter':(2.5,-4.5,.83),
           'side':(5,-.04,.76),'back':(0,5,.8)}
for view in a.views.split(','):
    for ob,value in original.items():ob.hide_render=value
    if view in {'no-glasses','blink'}:
        for ob in s.objects:
            if ob.name.startswith('Glasses_'):ob.hide_render=True
    s.frame_set(31 if view=='blink' else 1)
    s.camera.location=positions.get(view,positions['front'])
    s.camera.rotation_euler=(Vector((0,0,.56))-s.camera.location).to_track_quat('-Z','Y').to_euler()
    s.render.filepath=str(out/(view+'-v2.png'))
    bpy.ops.render.render(write_still=True)
print('INSPECTION_VIEWS_RENDERED')
