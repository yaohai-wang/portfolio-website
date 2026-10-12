"""Render the latest complete desk in five UI-matched artistic media.

Blender -b --python art/desk-study/render_five_themes.py -- --themes comic --width 800 --samples 16 --preview
No source blend is saved. Source bytes, geometry, camera, visibility and image
identities are checked before and after each transient material application.
"""
import argparse
import hashlib
import json
from pathlib import Path
import sys
import time
import bpy
import numpy as np

HERE=Path(__file__).resolve().parent;ROOT=HERE.parent.parent
sys.path.insert(0,str(HERE))
from five_theme_materials import THEMES,apply_theme
MODEL=HERE/'desk-unified.blend'
REPORTS=ROOT/'work/qa/full-scene-refinement/render'
PUBLIC=ROOT/'dist/assets/desk-themes/scenes'


def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()


def geometry_signature(scene):
    digest=hashlib.sha256()
    for obj in sorted(scene.objects,key=lambda o:o.name):
        data={'name':obj.name,'type':obj.type,'matrix':[list(row) for row in obj.matrix_world],'visible':not obj.hide_render}
        if obj.type=='MESH':
            co=np.empty(len(obj.data.vertices)*3,dtype=np.float32);obj.data.vertices.foreach_get('co',co);digest.update(co.tobytes())
            data['faces']=[list(face.vertices) for face in obj.data.polygons]
        if obj.type in {'CURVE','FONT'}:
            data['bevel']=obj.data.bevel_depth
            if obj.type=='FONT':data['text']=obj.data.body
            else:data['splines']=[{'points':[list(p.co) for p in sp.points],'bezier':[[list(p.co),list(p.handle_left),list(p.handle_right)] for p in sp.bezier_points]} for sp in obj.data.splines]
        if obj.type=='CAMERA':
            data['camera']=[obj.data.type,obj.data.lens,obj.data.sensor_width,obj.data.sensor_height,obj.data.shift_x,obj.data.shift_y,obj.data.dof.use_dof]
        digest.update(json.dumps(data,sort_keys=True).encode())
    return digest.hexdigest()


def texture_signature():
    # Packed source pixels are retained; procedural rewiring never changes these.
    return {image.name:{'size':list(image.size),'path':image.filepath,'packedSHA256':hashlib.sha256(image.packed_file.data).hexdigest() if image.packed_file else None} for image in bpy.data.images if image.type not in {'RENDER_RESULT','COMPOSITING'}}


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--themes',nargs='+',choices=THEMES,default=list(THEMES))
    parser.add_argument('--width',type=int,default=1600)
    parser.add_argument('--pixel-width',type=int,default=400)
    parser.add_argument('--samples',type=int,default=48)
    parser.add_argument('--preview',action='store_true')
    parser.add_argument('--output',type=Path,help='Explicit render directory; use QA while reviewing a new art direction')
    parser.add_argument('--reports',type=Path,default=REPORTS,help='Private validation/log metadata directory')
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    reports=args.reports.resolve();reports.mkdir(parents=True,exist_ok=True)
    destination=args.output.resolve() if args.output else (reports if args.preview else PUBLIC)
    destination.mkdir(parents=True,exist_ok=True)
    protected={str(p.relative_to(ROOT)):sha(p) for p in [MODEL,HERE/'unified-layout.json',ROOT/'dist/assets/desk-current/scene.png',ROOT/'dist/assets/desk-current/window-alpha.png',ROOT/'dist/assets/desk-current/watercolor-window-original.png',ROOT/'dist/assets/desk-current/watercolor-window-repaired.png']}
    manifest_path=destination/('preview-manifest.json' if args.preview else 'manifest.json')
    manifest=json.loads(manifest_path.read_text()) if manifest_path.exists() else {'schemaVersion':1,'sourceModelSHA256':protected[str(MODEL.relative_to(ROOT))],'logicalFrame':[1600,1000],'themes':{}}
    for theme in args.themes:
        started=time.monotonic();bpy.ops.wm.open_mainfile(filepath=str(MODEL));scene=bpy.context.scene;bpy.context.view_layer.update()
        before=geometry_signature(scene);textures=texture_signature();style=apply_theme(scene,theme)
        assert geometry_signature(scene)==before,'Theme altered geometry, layout, visibility or camera'
        assert texture_signature()==textures,'Theme altered source texture identity/pixels'
        width=(min(args.width,args.pixel_width) if theme=='pixel' else args.width)
        scene.render.resolution_x=width;scene.render.resolution_y=round(width*10/16);scene.render.resolution_percentage=100
        scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGB';scene.render.image_settings.color_depth='8';scene.render.image_settings.compression=50
        scene.render.film_transparent=False
        if scene.render.engine=='CYCLES':scene.cycles.samples=args.samples
        else:scene.eevee.taa_render_samples=args.samples
        filename=(theme+'-preview.png') if args.preview else theme+'.png'
        scene.render.filepath=str(destination/filename)
        if scene.use_nodes:
            for node in scene.node_tree.nodes:
                if node.type=='OUTPUT_FILE' and node.get('comic_diagnostics'):node.base_path=str(reports/(theme+'-diagnostics'))
        print('FIVE_THEME_START '+json.dumps({'theme':theme,'size':[width,scene.render.resolution_y],'samples':args.samples,'style':style}),flush=True)
        bpy.ops.render.render(write_still=True)
        assert geometry_signature(scene)==before,'Render altered geometry/camera'
        assert texture_signature()==textures,'Render altered original textures'
        after={p:sha(ROOT/p) for p in protected};assert after==protected,'Protected source file changed'
        record={'file':filename,'width':width,'height':scene.render.resolution_y,'logicalWidth':1600,'logicalHeight':1000,'imageRendering':'pixelated' if theme=='pixel' else 'auto','geometrySHA256':before,'sourceModelSHA256':protected[str(MODEL.relative_to(ROOT))],'sha256':sha(destination/filename),'seconds':round(time.monotonic()-started,2),'samples':args.samples,'style':style}
        manifest['themes'][theme]=record;manifest['protectedFilesUnchanged']=True
        manifest_path.write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
        (reports/'protected-source-files.json').write_text(json.dumps(protected,indent=2)+'\n')
        (reports/(theme+'-source-textures.json')).write_text(json.dumps(textures,ensure_ascii=False,indent=2)+'\n')
        print('FIVE_THEME_DONE '+json.dumps(record),flush=True)


if __name__=='__main__':main()
