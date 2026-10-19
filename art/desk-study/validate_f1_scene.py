"""Validate F1 geometry, original-scene preservation and projected interaction.
Run with Blender -b --python art/desk-study/validate_f1_scene.py. Never saves a blend.
"""
import hashlib
import json
from pathlib import Path
import sys

import bpy
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

HERE=Path(__file__).resolve().parent
REPO=HERE.parents[1]
sys.path.insert(0,str(HERE))
from export_web_preview import source_signature


def mesh_points(obj, depsgraph):
    evaluated=obj.evaluated_get(depsgraph);mesh=evaluated.to_mesh()
    if not mesh:
        return [],0
    mesh.calc_loop_triangles()
    points=[evaluated.matrix_world@v.co for v in mesh.vertices]
    triangles=len(mesh.loop_triangles)
    evaluated.to_mesh_clear()
    return points,triangles


def bounds(points):
    return [[min(p[i] for p in points) for i in range(3)],
            [max(p[i] for p in points) for i in range(3)]]


def packed_artwork(scene):
    materials={slot.material for obj in scene.objects for slot in obj.material_slots if slot.material}
    images={node.image for material in materials if material.use_nodes
            for node in material.node_tree.nodes if node.type=='TEX_IMAGE' and node.image}
    return {image.name:hashlib.sha256(image.packed_file.data).hexdigest()
            for image in images if image.packed_file}


def main():
    source=HERE/'desk-unified.blend';model=HERE/'desk-unified-f1.blend'
    source_hash=hashlib.sha256(source.read_bytes()).hexdigest()
    bpy.ops.wm.open_mainfile(filepath=str(source))
    # Blender drops zero-user historical materials on save. Compare every
    # material actually used by the retained scene, plus packed artwork bytes.
    original=source_signature(bpy.context.scene, used_materials_only=True)
    original_artwork=packed_artwork(bpy.context.scene)
    original_names={o.name for o in bpy.context.scene.objects}
    bpy.ops.wm.open_mainfile(filepath=str(model))
    scene=bpy.context.scene;dg=bpy.context.evaluated_depsgraph_get()
    parts=[o for o in scene.objects if o.get('desk_prop')=='f1-car']
    points=[];triangles=0;tyres=[]
    for obj in parts:
        if obj.type not in {'MESH','CURVE','FONT'}:continue
        vertices,count=mesh_points(obj,dg);points.extend(vertices);triangles+=count
        if ' slick ' in obj.name:
            tyres.append((obj.name, min(vertices,key=lambda p:p.z).copy()))
    car_bounds=bounds(points);lo,hi=car_bounds
    projected=[world_to_camera_view(scene,scene.camera,p) for p in points]
    box={'left':min(p.x for p in projected)*100,'right':max(p.x for p in projected)*100,
         'top':(1-max(p.y for p in projected))*100,'bottom':(1-min(p.y for p in projected))*100}
    intersections=[];clearances=[]
    for obj in scene.objects:
        if obj in parts or obj.hide_render or obj.type not in {'MESH','CURVE','FONT'}:continue
        vertices,_=mesh_points(obj,dg)
        if not vertices:continue
        low,high=bounds(vertices)
        if all(min(hi[i],high[i])-max(lo[i],low[i])>.0003 for i in range(3)):
            intersections.append(obj.name)
        if high[2]>=lo[2] and not obj.name.startswith(('Desk mat |','Desk pad stitch')):
            gap=sum(max(low[i]-hi[i],lo[i]-high[i],0)**2 for i in range(3))**.5
            clearances.append((gap,obj.name))
    public_js=(REPO/'dist/desk-layout.js').read_text()
    layout=json.loads(public_js[public_js.index('{'):].strip().removesuffix(';'))
    exported=layout['hotspots']['f1-car']
    overlaps=[]
    for key,entry in layout['props'].items():
        if key=='f1-car':continue
        b=entry['bounds']
        if min(box['right'],b['right'])>max(box['left'],b['left']) and min(box['bottom'],b['bottom'])>max(box['top'],b['top']):
            overlaps.append(key)
    added_names={o.name for o in scene.objects}-original_names
    known_new={o.name for o in parts}
    # Remove only the added hierarchy in memory, then compare all retained
    # object geometry, transforms, material nodes, lights and camera to source.
    for obj in parts:bpy.data.objects.remove(obj,do_unlink=True)
    for material in list(bpy.data.materials):
        if material.name.startswith('F1 car |'):bpy.data.materials.remove(material)
    preserved=source_signature(scene, used_materials_only=True)==original
    dg=bpy.context.evaluated_depsgraph_get()
    support=[]
    for name,point in tyres:
        hit,position,_,_,obj,_=scene.ray_cast(dg,point+Vector((0,0,.025)),Vector((0,0,-1)),distance=.05)
        support.append({'name':name,'surface':obj.name if hit else None,
                        'gap':point.z-position.z if hit else None})
    # Check actual sampled car vertices against the original scene, avoiding
    # self-occlusion. Sampling is explicitly a visibility check, not a proof.
    visible_points=points[::max(1,len(points)//120)]
    occluded={}
    for point in visible_points:
        direction=point-scene.camera.location
        hit,_,_,_,obj,_=scene.ray_cast(dg,scene.camera.location,direction.normalized(),distance=direction.length-.0003)
        if hit:occluded[obj.name]=occluded.get(obj.name,0)+1
    checks={
        'all_original_objects_materials_camera_lights_unchanged':preserved,
        'all_used_packed_artwork_bytes_unchanged':packed_artwork(scene)==original_artwork,
        'only_f1_objects_added':added_names==known_new,
        'new_triangle_budget_under_25000':0<triangles<=25000,
        'four_tyres_contact_mat':len(support)==4 and all(p['surface']=='Desk mat | stitched charcoal leather' and abs(p['gap'])<.0001 for p in support),
        'no_other_geometry_bounds_intersect':not intersections,
        'no_existing_prop_hotspot_overlap':not overlaps,
        'export_matches_evaluated_geometry':max(abs(box[k]-exported[k]) for k in box)<.0001,
        'sampled_car_vertices_visible':not occluded,
        'source_file_bytes_unchanged':hashlib.sha256(source.read_bytes()).hexdigest()==source_hash,
    }
    result={'passed':all(checks.values()),'checks':checks,'sourceBlendSHA256':source_hash,
            'model':str(model.relative_to(REPO)),'modelSHA256':hashlib.sha256(model.read_bytes()).hexdigest(),
            'newObjects':len(known_new),'triangles':triangles,'worldBounds':car_bounds,
            'dimensionsMeters':[hi[i]-lo[i] for i in range(3)],'projectionPercent':box,
            'support':support,'nearestOtherObjects':sorted(clearances)[:5],
            'intersections':intersections,'hotspotOverlaps':overlaps,
            'visibility':{'sampledVertices':len(visible_points),'occluders':occluded},
            'sourceBytes':source.stat().st_size,'modelBytes':model.stat().st_size}
    output=REPO/'work/qa/f1-integration/model-check.json';output.parent.mkdir(parents=True,exist_ok=True)
    output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    print('F1_VALIDATION',json.dumps(result,ensure_ascii=False),flush=True)
    if not result['passed']:raise RuntimeError('F1 validation failed; inspect model-check.json')


if __name__=='__main__':main()
