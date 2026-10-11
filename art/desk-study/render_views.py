"""Render the saved editable desk without reconstructing geometry."""
import bpy, sys, argparse
from pathlib import Path
from mathutils import Vector
HERE=Path(__file__).resolve().parent
p=argparse.ArgumentParser();p.add_argument('--view',choices=['wide','portrait'],default='portrait');p.add_argument('--width',type=int,default=1440);p.add_argument('--samples',type=int,default=64)
a=p.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
s=bpy.context.scene;c=s.camera
try:
    prefs=bpy.context.preferences.addons['cycles'].preferences;prefs.compute_device_type='METAL';prefs.get_devices()
    for dev in prefs.devices:dev.use=dev.type=='METAL'
    s.cycles.device='GPU' if any(d.type=='METAL' for d in prefs.devices) else 'CPU'
except Exception:s.cycles.device='CPU'
if a.view=='portrait':
    c.location=(-1.8,-3.0,2.05);target=Vector((.08,.12,1.15));c.data.lens=64
    s.render.resolution_x=a.width;s.render.resolution_y=round(a.width*4/3)
else:
    c.location=(-1.9,-3.25,2.10);target=Vector((.06,.16,1.20));c.data.lens=54
    s.render.resolution_x=a.width;s.render.resolution_y=round(a.width*10/16)
c.rotation_euler=(target-c.location).to_track_quat('-Z','Y').to_euler();c.data.dof.focus_distance=(target-c.location).length
s.cycles.samples=a.samples;s.render.resolution_percentage=100
s.render.filepath=str(HERE/'renders'/('desk-'+a.view+'.png'))
bpy.ops.render.render(write_still=True)
print('DESK_VIEW_COMPLETE',s.render.filepath)
