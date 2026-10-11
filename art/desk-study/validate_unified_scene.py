"""Read-only structural and projection checks for the unified 3D desk.

    blender -b --python validate_unified_scene.py
    blender -b --python validate_unified_scene.py -- --require-all-styles

Reads source .blend files and optional render-manifest.json; never saves a model
or edits web assets. Writes a standalone QA report, and exits nonzero on failure.
"""
import argparse
import hashlib
import json
from pathlib import Path
import sys

import bpy
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[1]
STYLES = {'watercolor','comic','punk','mandala','pop','future','renaissance','ink','graffiti','offset'}
FORBIDDEN = ('Flip clock |', 'Digital clock |','Valet tray |','Phone |','Power bank |','Earbuds |')
ROOTS = {
    'clock': ('Clock | original small desk clock location',8),
    'camera': ('DSLR | unified physical desk placement',305),
    'magazine': ('Magazine | fixed desk placement',42),
    'spider': ('Spider | shared monitor clip placement',79),
}

def matrix(obj):
    return [round(v,6) for row in obj.matrix_world for v in row]

def original_snapshot(path):
    bpy.ops.wm.open_mainfile(filepath=str(path));scene=bpy.context.scene
    return {'objects': {o.name: {'type':o.type,'matrix':matrix(o)} for o in scene.objects},
            'lights': {o.name: {'type':o.data.type,'matrix':matrix(o)} for o in scene.objects if o.type=='LIGHT'},
            'camera': {'name':scene.camera.name,'matrix':matrix(scene.camera),'lens':scene.camera.data.lens}}

def layout_fingerprint(scene):
    # This intentionally matches render_unified.fingerprint, whose manifest is
    # shared by every style and excludes freely adjustable environmental lights.
    rows=[(o.name,o.type,matrix(o)) for o in scene.objects if o.type not in {'LIGHT','CAMERA'}]
    return hashlib.sha256(json.dumps(sorted(rows)).encode()).hexdigest()

def geometry_fingerprint(scene):
    # Additional geometry hash in the QA record includes real vertex/topology
    # data rather than just object names and matrices.
    h=hashlib.sha256()
    for obj in sorted(scene.objects,key=lambda o:o.name):
        if obj.type not in {'MESH','CURVE','FONT'}:continue
        h.update(json.dumps([obj.name,obj.type,matrix(obj)]).encode())
        if obj.type=='MESH':
            h.update(json.dumps([[round(v,7) for v in point.co] for point in obj.data.vertices]).encode())
            h.update(json.dumps([list(face.vertices) for face in obj.data.polygons]).encode())
        elif obj.type=='FONT':
            h.update(obj.data.body.encode())
        else:
            for spline in obj.data.splines:
                h.update(json.dumps([[round(v,7) for v in p.co] for p in spline.points]).encode())
                h.update(json.dumps([[round(v,7) for v in p.co] for p in spline.bezier_points]).encode())
    return h.hexdigest()

def validate(args):
    checks=[]
    def check(name,condition,detail=None):
        checks.append({'name':name,'passed':bool(condition),'detail':detail})
    original=original_snapshot(HERE/'yaohai-desk.blend')
    bpy.ops.wm.open_mainfile(filepath=str(args.blend));scene=bpy.context.scene;bpy.context.view_layer.update()
    data=json.loads(args.layout.read_text())
    camera=scene.camera
    cams=[o for o in scene.objects if o.type=='CAMERA']
    check('One original shared camera',len(cams)==1 and camera.name==original['camera']['name']
          and matrix(camera)==original['camera']['matrix'] and camera.data.lens==54,
          {'cameras':[o.name for o in cams],'lens':camera.data.lens})
    lights={o.name:{'type':o.data.type,'matrix':matrix(o)} for o in scene.objects if o.type=='LIGHT'}
    check('Original environment lighting only',lights==original['lights'],list(lights))
    check('Sixteen-by-ten full opaque frame',scene.render.resolution_x/scene.render.resolution_y==1.6
          and not scene.render.film_transparent and not scene.render.use_border
          and not scene.render.use_crop_to_border,[scene.render.resolution_x,scene.render.resolution_y])
    unexpected=[o.name for o in scene.objects if o.name.startswith(FORBIDDEN)]
    check('Replaced clock, tray, phone, power bank and earbuds absent',not unexpected,unexpected)
    catchers=[o.name for o in scene.objects if o.type=='MESH' and o.is_shadow_catcher]
    check('No independent transparent receiver layers',not catchers,catchers)
    missing=[];moved=[]
    for name,record in original['objects'].items():
        if name.startswith(FORBIDDEN):continue
        obj=scene.objects.get(name)
        if obj is None:missing.append(name)
        elif matrix(obj)!=record['matrix']:moved.append(name)
    check('All retained physical environment geometry preserved',not missing and not moved,
          {'missing':missing,'moved':moved})
    roots={}
    for tag,(name,count) in ROOTS.items():
        root=scene.objects.get(name);roots[tag]=root
        descendants=list(root.children_recursive) if root else []
        check(f'{tag} attached as one complete hierarchy',root is not None and len(descendants)==count
              and all(o.name in scene.objects and o.get('desk_prop')==tag for o in descendants),
              {'root':name,'descendants':len(descendants),'expected':count})
    contact=scene.objects.get('monitor_contact');target=Vector((.1505424,.29,1.53))
    err=(contact.matrix_world.translation-target).length if contact else float('inf')
    check('Spider clip contacts the monitor upper edge',err<1e-5,{'worldErrorMeters':err})
    # The head and monitor shell both face local -Y, with +Z up and +X right.
    # Compare world-space axes so yaw, pitch, or roll drift is caught even when
    # the clip contact point remains fixed; normalization ignores prop scale.
    spider=roots['spider'];monitor=scene.objects.get('Monitor | rounded aluminium rear shell')
    alignment={}
    if spider and monitor:
        for label,axis in [('front',(0,-1,0)),('up',(0,0,1)),('right',(1,0,0))]:
            head_axis=(spider.matrix_world.to_3x3()@Vector(axis)).normalized()
            monitor_axis=(monitor.matrix_world.to_3x3()@Vector(axis)).normalized()
            alignment[label]={'spider':list(head_axis),'monitor':list(monitor_axis),
                              'directionError':(head_axis-monitor_axis).length}
    check('Spider orientation matches the monitor in all three axes',len(alignment)==3
          and all(v['directionError']<1e-6 for v in alignment.values()),alignment)
    desk=scene.objects['Desk | solid walnut rounded top']
    desk_top=max((desk.matrix_world@Vector(c)).z for c in desk.bound_box)
    contacts={}
    for tag in ['clock','camera','magazine']:
        root=roots[tag]
        if root:
            zmin=min((o.matrix_world@Vector(c)).z for o in root.children_recursive
                     if o.type in {'MESH','CURVE','FONT'} for c in o.bound_box)
            contacts[tag]=round(zmin-desk_top,7)
    check('Desk props sit on the actual shared tabletop',len(contacts)==3 and all(-.0002<=v<=.002 for v in contacts.values()),
          {'tabletopZ':desk_top,'minimumHeightAboveTableMeters':contacts})
    def projection(co):
        p=world_to_camera_view(scene,camera,Vector(co));return [p.x*100,(1-p.y)*100]
    for prefix,region in [('news',(66,77,28,53)),('clock',(45,56,67,79))]:
        quad=data[prefix+'Quad'];world=data[prefix+'Screen']['worldQuad']
        actual=[projection(world[k]) for k in ['topLeft','topRight','bottomRight','bottomLeft']]
        error=max(abs(a-b) for p,q in zip(quad,actual) for a,b in zip(p,q))
        check(prefix+' quad matches world-space model',error<1e-4,{'maxPercentError':error,'quad':quad})
        x0,x1,y0,y1=region
        check(prefix+' quad is ordered inside expected device region',len(quad)==4
              and all(x0<=p[0]<=x1 and y0<=p[1]<=y1 for p in quad)
              and quad[0][0]<quad[1][0] and quad[3][0]<quad[2][0]
              and quad[0][1]<quad[3][1] and quad[1][1]<quad[2][1])
    news=scene.objects['Portrait display | quiet analogue clock']
    mats=[m for m in news.data.materials if m]
    news_images=[n.image for m in mats for n in m.node_tree.nodes if n.type=='TEX_IMAGE' and n.image]
    expected_news=hashlib.sha256((PROJECT/'dist/assets/desk-news/news-cover-v1.png').read_bytes()).hexdigest()
    check('Portrait display uses the packed static news cover',len(mats)==1 and len(news_images)==1
          and news_images[0].packed_file is not None
          and hashlib.sha256(news_images[0].packed_file.data).hexdigest()==expected_news
          and news.data.uv_layers.active is not None)
    scenescreens=[]
    for obj in scene.objects:
        if obj.get('desk_semantic')=='screen-art':
            scenescreens.extend(n.image for n in obj.active_material.node_tree.nodes if n.type=='TEX_IMAGE' and n.image)
    check('Both programmatic personal screens use packed Kai textures',len(scenescreens)==2
          and all(i.name.startswith('Kai |') and i.packed_file for i in scenescreens),[i.name for i in scenescreens])
    cover=scene.objects.get('Magazine | supplied front cover')
    cover_images=[n.image for n in cover.active_material.node_tree.nodes if n.type=='TEX_IMAGE' and n.image] if cover else []
    expected_cover=hashlib.sha256((HERE/'references/shinkenchiku-2024-10-cover.png').read_bytes()).hexdigest()
    actual_cover=[hashlib.sha256(i.packed_file.data).hexdigest() for i in cover_images if i.packed_file]
    check('User magazine cover is byte-for-byte preserved',actual_cover==[expected_cover],actual_cover)
    mask=bpy.data.images.load(str(PROJECT/'dist/assets/desk-universes/approved-window-alpha-v2.png'),check_existing=False)
    mask.colorspace_settings.name='Non-Color'
    def mask_pixel(x,y):
        index=((mask.size[1]-1-y)*mask.size[0]+x)*4
        return list(mask.pixels[index:index+4])
    coverage={name:mask_pixel(*xy) for name,xy in {
        'window':(50,300),'main_monitor':(1000,500),
        'weather_clock':(950,900),'cleared_shelf':(1320,180)}.items()}
    check('Window mask carries real alpha coverage for Safari',mask.channels==4
          and coverage['window'][3]>.99
          and all(coverage[k][3]<.01 for k in ['main_monitor','weather_clock','cleared_shelf'])
          and all(min(value[:3])>.99 for value in coverage.values()),coverage)
    fingerprint=layout_fingerprint(scene)
    manifest_state={'present':args.manifest.exists(),'complete':False,'styles':[]}
    if args.manifest.exists():
        records=json.loads(args.manifest.read_text());styles=[row['style'] for row in records]
        manifest_state.update(complete=set(styles)==STYLES and len(styles)==10,styles=styles)
        check('Manifest styles are unique and known',len(styles)==len(set(styles)) and set(styles)<=STYLES,styles)
        hashes={row.get('geometry') for row in records}
        check('Every rendered style has the unchanged shared scene geometry',hashes=={fingerprint},list(hashes))
        images=[]
        for row in records:
            p=args.manifest.parent/row['file']
            images.append({'style':row['style'],'exists':p.is_file(),'size':p.stat().st_size if p.exists() else 0})
        check('Manifest image outputs exist',all(p['exists'] and p['size']>0 for p in images),images)
    if args.require_all_styles:
        check('All ten styles rendered',manifest_state['complete'],manifest_state)
    report={'passed':all(c['passed'] for c in checks),'blend':str(args.blend),'layout':str(args.layout),
            'objects':len(scene.objects),'geometry':fingerprint,'fullGeometrySHA256':geometry_fingerprint(scene),
            'manifest':manifest_state,'checks':checks}
    args.output.parent.mkdir(parents=True,exist_ok=True)
    args.output.write_text(json.dumps(report,ensure_ascii=False,indent=2))
    print('UNIFIED_MODEL_CHECK',json.dumps({'passed':report['passed'],'checks':len(checks),'output':str(args.output)},ensure_ascii=False),flush=True)
    for c in checks:
        if not c['passed']:print('FAILED',c['name'],c['detail'],flush=True)
    return report

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--blend',type=Path,default=HERE/'desk-unified.blend')
    parser.add_argument('--layout',type=Path,default=HERE/'unified-layout.json')
    parser.add_argument('--manifest',type=Path,default=PROJECT/'dist/assets/desk-universes/unified-scene/render-manifest.json')
    parser.add_argument('--output',type=Path,default=PROJECT/'work/qa/unified-scene/model-check.json')
    parser.add_argument('--require-all-styles',action='store_true')
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    result=validate(args)
    if not result['passed']:raise SystemExit(1)
