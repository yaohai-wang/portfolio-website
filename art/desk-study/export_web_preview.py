"""Export a fixed local web scene from the saved, unmodified desk model.

Blender --background --python export_web_preview.py -- --parts scene layout
Blender --background --python export_web_preview.py -- --parts mask

Public outputs are dist/desk-layout.js and dist/assets/desk-current. Logs and
provenance remain in work/qa/multiverse-implementation/model-export. No .blend
is saved; no object, material, light, camera,
or source texture is changed. The optional window mask uses direct camera rays
against evaluated geometry, without material replacements or helper objects.
"""

import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import struct
import sys
import time
import zlib

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import numpy as np


HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent
MODEL = HERE / 'desk-unified.blend'
SOURCE_LAYOUT = HERE / 'unified-layout.json'
OUTPUT = REPO / 'dist/assets/desk-current'
REPORTS = REPO / 'work/qa/multiverse-implementation/model-export'
LAYOUT_JS = REPO / 'dist/desk-layout.js'
WIDTH, HEIGHT = 1600, 1000
LEGACY_ASSETS = REPO / 'archive/legacy-desk-universes'
WINDOW_ART = OUTPUT / 'watercolor-window-original.png'


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def protected_files():
    paths = [MODEL, SOURCE_LAYOUT, WINDOW_ART]
    # Legacy originals remain recoverable outside the public source tree.
    paths += sorted(path for path in LEGACY_ASSETS.rglob('*') if path.is_file())
    return {str(path.relative_to(REPO)): sha(path) for path in paths if path.is_file()}


def json_value(value):
    if isinstance(value, (str, int, float, bool)) or value is None:
        return value
    try:
        return [json_value(item) for item in value]
    except TypeError:
        return str(value)


def source_signature(scene):
    """Protect geometry, transforms, materials, lights and the shared lens."""
    h = hashlib.sha256()
    for obj in sorted(scene.objects, key=lambda ob: ob.name):
        data = {'name': obj.name, 'type': obj.type,
                'matrix': [list(row) for row in obj.matrix_world],
                'hidden_render': obj.hide_render,
                'materials': [slot.material.name if slot.material else None for slot in obj.material_slots]}
        if obj.type == 'MESH':
            coords = np.empty(len(obj.data.vertices)*3, dtype=np.float32)
            obj.data.vertices.foreach_get('co', coords)
            h.update(coords.tobytes())
            data['faces'] = [list(face.vertices) for face in obj.data.polygons]
        elif obj.type in {'CURVE', 'FONT'}:
            data['bevel_depth'] = obj.data.bevel_depth
            if obj.type == 'FONT':
                data['text'] = obj.data.body
            else:
                data['splines'] = [{'points': [list(p.co) for p in spline.points],
                                    'bezier': [[list(p.co), list(p.handle_left), list(p.handle_right)] for p in spline.bezier_points]}
                                   for spline in obj.data.splines]
        elif obj.type == 'LIGHT':
            data['light'] = [obj.data.type, obj.data.energy, list(obj.data.color)]
        elif obj.type == 'CAMERA':
            data['lens'] = [obj.data.type, obj.data.lens, obj.data.sensor_width,
                            obj.data.sensor_height, obj.data.shift_x, obj.data.shift_y,
                            obj.data.dof.use_dof, obj.data.dof.focus_distance, obj.data.dof.aperture_fstop]
        h.update(json.dumps(data, sort_keys=True).encode())
    for material in sorted(bpy.data.materials, key=lambda m: m.name):
        item = {'name': material.name, 'diffuse': list(material.diffuse_color)}
        if material.use_nodes:
            item['nodes'] = [{'name': node.name, 'type': node.bl_idname,
                              'inputs': {socket.name: json_value(socket.default_value) for socket in node.inputs if hasattr(socket, 'default_value')},
                              'image': node.image.name if node.type == 'TEX_IMAGE' and node.image else None}
                             for node in material.node_tree.nodes]
            item['links'] = [(link.from_node.name, link.from_socket.name, link.to_node.name, link.to_socket.name)
                             for link in material.node_tree.links]
        h.update(json.dumps(item, sort_keys=True).encode())
    return h.hexdigest()


def evaluated_surfaces(scene, depsgraph):
    surfaces = []
    for obj in scene.objects:
        if obj.type not in {'MESH', 'CURVE', 'FONT', 'SURFACE'} or obj.hide_render:
            continue
        evaluated = obj.evaluated_get(depsgraph)
        mesh = evaluated.to_mesh()
        if mesh is None or not mesh.vertices:
            if mesh is not None:
                evaluated.to_mesh_clear()
            continue
        mesh.calc_loop_triangles()
        points = [evaluated.matrix_world @ vertex.co for vertex in mesh.vertices]
        faces = [tuple(face.vertices) for face in mesh.loop_triangles]
        surfaces.append({'name': obj.name, 'tag': obj.get('desk_prop'), 'points': points,
                         'faces': faces, 'exterior': obj.name.startswith('City |')})
        evaluated.to_mesh_clear()
    return surfaces


def camera_projection(scene, depsgraph):
    camera = scene.camera
    return (camera.calc_matrix_camera(depsgraph, x=WIDTH, y=HEIGHT,
                                      scale_x=scene.render.pixel_aspect_x,
                                      scale_y=scene.render.pixel_aspect_y)
            @ camera.matrix_world.inverted())


def project_points(points, projection):
    xyz = np.asarray(points, dtype=np.float64)
    clip = np.column_stack((xyz, np.ones(len(xyz)))) @ np.asarray(projection, dtype=np.float64).T
    assert np.all(clip[:, 3] > 0), 'A projected object is behind the scene camera'
    ndc = clip[:, :2] / clip[:, 3:4]
    return np.column_stack(((ndc[:, 0]+1)*50, (1-ndc[:, 1])*50))


def screen_quad(scene, name, projection, plane='XY'):
    obj = scene.objects[name]
    vertices = [v.co.copy() for v in obj.data.vertices]
    if plane == 'XY':
        a = [v.x for v in vertices]; b = [v.y for v in vertices]; c = sum(v.z for v in vertices)/len(vertices)
        local = [(min(a), max(b), c), (max(a), max(b), c), (max(a), min(b), c), (min(a), min(b), c)]
    else:
        a = [v.x for v in vertices]; b = [v.z for v in vertices]; c = sum(v.y for v in vertices)/len(vertices)
        local = [(min(a), c, max(b)), (max(a), c, max(b)), (max(a), c, min(b)), (min(a), c, min(b))]
    return project_points([obj.matrix_world @ Vector(p) for p in local], projection).round(7).tolist()


def export_layout(scene, depsgraph, surfaces, manifest):
    data = json.loads(SOURCE_LAYOUT.read_text())
    projection = camera_projection(scene, depsgraph)
    for kind in ('news', 'clock', 'monitor'):
        world = data[kind+'Screen']['worldQuad']
        vertices = [world[key] for key in ('topLeft', 'topRight', 'bottomRight', 'bottomLeft')]
        calculated = project_points(vertices, projection)
        expected = np.asarray(data[kind+'Quad'])
        error = float(np.max(np.abs(calculated-expected)))
        assert error < .0001, f'Stale {kind} projection metadata: {error}'
        manifest.setdefault('projectionValidation', {})[kind+'QuadMaximumPercentError'] = error
    # An evaluated-vertex projection follows the actual prop outline. This
    # avoids conservative world bounding-box corners and Curve placeholders.
    bounds = {}
    for tag, entry in data['props'].items():
        points = [point for surface in surfaces if surface['tag'] == tag for point in surface['points']]
        assert points, f'Missing rendered surface for {tag}'
        xy = project_points(points, projection)
        left, top = xy.min(axis=0); right, bottom = xy.max(axis=0)
        bound = dict(left=float(left), top=float(top), right=float(right), bottom=float(bottom),
                     width=float(right-left), height=float(bottom-top))
        bound = {key: round(value, 7) for key, value in bound.items()}
        bounds[tag] = bound
        entry['bounds'] = bound
    data['cameraBounds'] = bounds['camera']
    data['spiderBounds'] = bounds['spider']
    for key in ('camera', 'spider', 'clock', 'magazine'):
        data['hotspots'][key] = bounds[key]
    for key in ('portfolio-board', 'architecture-toy', 'headphones', 'health-phone'):
        data['hotspots'][key] = bounds[key]
    data['portfolioQuad'] = screen_quad(scene, 'Portfolio board | supplied graphic face', projection, 'XZ')
    data['healthPhoneQuad'] = screen_quad(scene, 'Health phone | screen surface', projection, 'XZ')
    data['sourceWidth'], data['sourceHeight'], data['frame'] = WIDTH, HEIGHT, [WIDTH, HEIGHT]
    data['sceneAsset'] = './assets/desk-current/scene.png'
    data['approvedWindowAsset'] = './assets/desk-current/watercolor-window-original.png'
    data['windowMaskAsset'] = './assets/desk-current/window-alpha.png'
    data['sourceBlendSHA256'] = manifest['sourceBlendSHA256']
    data['sourceLayoutSHA256'] = manifest['sourceLayoutSHA256']
    data['boundsSource'] = 'Evaluated mesh vertices projected through the unchanged saved Blender camera'
    data['authoringPhase'] = 'Fixed local web preview; UI themes do not replace or recolor the scene'
    # Keep authoring/world-space diagnostics private; the browser needs only
    # projected coordinates, module states and static asset provenance.
    (REPORTS / 'layout-diagnostics.json').write_text(json.dumps(data, ensure_ascii=False, indent=2)+'\n')
    public_keys = {
        'schemaVersion', 'source', 'frame', 'sourceWidth', 'sourceHeight',
        'newsQuad', 'clockQuad', 'monitorQuad', 'portfolioQuad', 'healthPhoneQuad',
        'spiderBounds', 'cameraBounds', 'coordinateUnits', 'hotspots',
        'reservedModules', 'sceneAsset', 'approvedWindowAsset', 'windowMaskAsset',
        'sourceBlendSHA256', 'sourceLayoutSHA256',
    }
    public_data = {key: value for key, value in data.items() if key in public_keys}
    public_data['props'] = {
        tag: {key: entry[key] for key in ('bounds', 'interactionState', 'futureModule')}
        for tag, entry in data['props'].items()
    }
    for key in ('newsScreen', 'clockScreen', 'monitorScreen'):
        public_data[key] = {field: data[key][field] for field in ('quad', 'logicalSize')}
    public_data['spiderContact'] = {'percent': data['spiderContact']['percent']}
    data = public_data
    (OUTPUT / 'layout.json').write_text(json.dumps(data, ensure_ascii=False, indent=2)+'\n')
    LAYOUT_JS.write_text('// Generated from the unchanged latest Blender model and shared camera; coordinates are percentages.\n'
                         + 'export const deskLayout = '+json.dumps(data, ensure_ascii=False, indent=2)+';\n')
    return {'file': 'layout.json', 'sha256': sha(OUTPUT/'layout.json'), 'javascript': 'dist/desk-layout.js',
            'javascriptSHA256': sha(LAYOUT_JS), 'bounds': bounds}


def write_rgba_png(path, rgba):
    """Write unfiltered RGBA pixels without loading image-editing libraries."""
    height, width, channels = rgba.shape
    assert channels == 4 and rgba.dtype == np.uint8
    def chunk(kind, payload):
        return struct.pack('!I', len(payload))+kind+payload+struct.pack('!I', zlib.crc32(kind+payload)&0xffffffff)
    rows = b''.join(b'\0'+row.tobytes() for row in rgba)
    path.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR', struct.pack('!2I5B', width, height, 8, 6, 0, 0, 0))
                     +chunk(b'IDAT', zlib.compress(rows, 6))+chunk(b'IEND', b''))


def export_mask(scene, depsgraph, surfaces, scale=2):
    """Project actual geometry; City and open sky reveal the approved artwork."""
    vertices, faces, exterior = [], [], []
    for surface in surfaces:
        offset = len(vertices)
        vertices.extend(surface['points'])
        faces.extend(tuple(index+offset for index in face) for face in surface['faces'])
        exterior.extend([surface['exterior']] * len(surface['faces']))
    bvh = BVHTree.FromPolygons(vertices, faces, all_triangles=True)
    camera = scene.camera
    projection = camera.calc_matrix_camera(depsgraph, x=WIDTH, y=HEIGHT,
                                          scale_x=scene.render.pixel_aspect_x,
                                          scale_y=scene.render.pixel_aspect_y)
    inverse = projection.inverted()
    orientation = camera.matrix_world.to_3x3()
    origin = camera.matrix_world.translation.copy()
    w, h = WIDTH*scale, HEIGHT*scale
    coverage = np.empty((h, w), dtype=np.uint8)
    start = time.monotonic()
    # A perspective ray at each subpixel intersects the original evaluated
    # surfaces. No object visibility, materials, geometry or lighting changes.
    for y in range(h):
        yy = 1-2*(y+.5)/h
        for x in range(w):
            camera_point = inverse @ Vector((2*(x+.5)/w-1, yy, -1, 1))
            local = Vector(camera_point[:3])/camera_point.w
            direction = (orientation @ local).normalized()
            hit, normal, index, distance = bvh.ray_cast(origin, direction)
            coverage[y, x] = 255 if hit is None or exterior[index] else 0
        if y % 200 == 0:
            print('WINDOW_PROJECT', json.dumps({'row': y, 'rows': h, 'seconds': round(time.monotonic()-start, 2)}), flush=True)
    alpha = coverage.reshape(HEIGHT, scale, WIDTH, scale).mean(axis=(1, 3)).round().astype(np.uint8)
    rgba = np.full((HEIGHT, WIDTH, 4), 255, dtype=np.uint8)
    rgba[:, :, 3] = alpha
    output = OUTPUT/'window-alpha.png'
    write_rgba_png(output, rgba)
    return {'file': output.name, 'sha256': sha(output), 'size': [WIDTH, HEIGHT],
            'method': f'{scale}x supersampled direct camera/BVH geometry projection; no material or geometry replacements',
            'pixelsVisible': int(np.count_nonzero(alpha)), 'antialiasedPixels': int(np.count_nonzero((alpha>0)&(alpha<255))),
            'geometryTriangles': len(faces), 'exteriorTriangles': sum(exterior),
            'seconds': round(time.monotonic()-start, 2)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--parts', nargs='+', choices=['scene', 'layout', 'mask'], default=['scene', 'layout'])
    parser.add_argument('--samples', type=int, default=48)
    parser.add_argument('--manifest-file', default='manifest.json', help='Separate provenance file when independently exporting the mask')
    parser.add_argument('--log-file', help='Log basename within the private QA directory; defaults to export-PARTS.log')
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    OUTPUT.mkdir(parents=True, exist_ok=True)
    REPORTS.mkdir(parents=True, exist_ok=True)
    log_name = args.log_file or 'export-'+'-'.join(args.parts)+'.log'
    assert Path(log_name).name == log_name
    sys.stdout.flush()
    sys.stderr.flush()
    log_stream = open(REPORTS/log_name, 'w', buffering=1)
    os.dup2(log_stream.fileno(), sys.stdout.fileno())
    os.dup2(log_stream.fileno(), sys.stderr.fileno())
    before_files = protected_files()
    bpy.ops.wm.open_mainfile(filepath=str(MODEL))
    scene = bpy.context.scene
    bpy.context.view_layer.update()
    signature = source_signature(scene)
    assert Path(args.manifest_file).name == args.manifest_file
    manifest_path = REPORTS/args.manifest_file
    manifest = json.loads(manifest_path.read_text()) if manifest_path.is_file() else {}
    manifest.update(sourceBlend=str(MODEL.relative_to(REPO)), sourceBlendSHA256=sha(MODEL),
                    sourceLayout=str(SOURCE_LAYOUT.relative_to(REPO)), sourceLayoutSHA256=sha(SOURCE_LAYOUT),
                    sourceSignature=signature, sourceObjects=len(scene.objects), size=[WIDTH, HEIGHT],
                    savedCamera={'name': scene.camera.name, 'matrix': [list(row) for row in scene.camera.matrix_world],
                                 'lens': scene.camera.data.lens},
                    mode='Fixed local scene; original saved materials and lighting; no deployment')
    assert scene.camera.data.type == 'PERSP'
    assert scene.render.resolution_x == WIDTH and scene.render.resolution_y == HEIGHT
    assert not scene.camera.data.dof.use_dof, 'Ray mask requires the saved no-DOF camera'
    depsgraph = bpy.context.evaluated_depsgraph_get()
    if set(args.parts)&{'layout', 'mask'}:
        surfaces = evaluated_surfaces(scene, depsgraph)
    if 'layout' in args.parts:
        manifest['layout'] = export_layout(scene, depsgraph, surfaces, manifest)
    if 'scene' in args.parts:
        start = time.monotonic()
        assert scene.render.engine == 'CYCLES', 'Keep the saved physically lit renderer'
        scene.cycles.device = 'CPU'
        scene.cycles.samples = args.samples
        scene.cycles.use_denoising = True
        scene.render.threads_mode = 'FIXED'
        scene.render.threads = 8
        scene.render.image_settings.file_format = 'PNG'
        scene.render.image_settings.color_mode = 'RGB'
        scene.render.image_settings.color_depth = '8'
        scene.render.image_settings.compression = 50
        scene.render.filepath = str(OUTPUT/'scene.png')
        print('WEB_SCENE_RENDER', json.dumps({'size': [WIDTH, HEIGHT], 'samples': args.samples}), flush=True)
        bpy.ops.render.render(write_still=True)
        manifest['scene'] = {'file': 'scene.png', 'sha256': sha(OUTPUT/'scene.png'), 'size': [WIDTH, HEIGHT],
                             'engine': 'CYCLES', 'device': 'CPU', 'samples': args.samples,
                             'seconds': round(time.monotonic()-start, 2),
                             'viewTransform': scene.view_settings.view_transform, 'look': scene.view_settings.look,
                             'exposure': scene.view_settings.exposure}
    if 'mask' in args.parts:
        manifest['windowMask'] = export_mask(scene, depsgraph, surfaces)
    if args.manifest_file == 'manifest.json':
        separate_mask = REPORTS/'window-mask-manifest.json'
        if separate_mask.is_file():
            mask_record = json.loads(separate_mask.read_text())
            if mask_record.get('sourceBlendSHA256') == manifest['sourceBlendSHA256'] and mask_record.get('sourceSignature') == signature:
                manifest['windowMask'] = mask_record['windowMask']
    assert source_signature(scene) == signature, 'Export altered in-memory source geometry/material/light/camera state'
    after_files = protected_files()
    assert before_files == after_files, 'A protected source model or approved artwork changed'
    manifest['protectedFilesUnchanged'] = True
    manifest['protectedFileSHA256'] = after_files
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2)+'\n')
    print('DESK_WEB_PREVIEW_COMPLETE', json.dumps({'manifest': str(manifest_path), 'sourceUnchanged': True, 'parts': args.parts}), flush=True)


if __name__ == '__main__':
    main()
