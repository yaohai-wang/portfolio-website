"""Six-second real-mesh motion study. Not a final character performance."""
import bpy,sys,argparse
from pathlib import Path
from mathutils import Vector

p=argparse.ArgumentParser();p.add_argument('--size',type=int,default=480)
p.add_argument('--samples',type=int,default=12);a=p.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
s=bpy.context.scene;s.render.resolution_x=s.render.resolution_y=a.size
s.cycles.samples=a.samples;s.render.threads_mode='FIXED';s.render.threads=6
s.render.use_persistent_data=True;s.render.film_transparent=False
s.world.node_tree.nodes.get('Background').inputs[0].default_value=(.15,.16,.18,1)
s.camera.location=(.38,-5,.73)
s.camera.rotation_euler=(Vector((0,0,.56))-s.camera.location).to_track_quat('-Z','Y').to_euler()
s.frame_start=1;s.frame_end=180;s.frame_step=1;s.render.fps=30
s.render.image_settings.file_format='FFMPEG';s.render.ffmpeg.format='MPEG4'
s.render.ffmpeg.codec='H264';s.render.ffmpeg.constant_rate_factor='HIGH'
s.render.filepath=str(Path(__file__).resolve().parent.parent/'head-study/expression-study-v2.mp4')
bpy.ops.render.render(animation=True)
print('HEAD_MOTION_STUDY_RENDERED')
