"""Assemble one real 3D desk, with all added props under the original desk camera.

Blender CLI:
    blender -b --python build_unified_scene.py -- --build-only
Import interface:
    scene = build(output_path=None, metadata_path=None, save=True)

Only named geometry and its parent hierarchy are appended from the prop files.
Their local lights, cameras, transparent shadow receivers and compositors are not
used. Existing source files and the web dist directory remain untouched.
"""
import argparse
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
import sys

import bpy
from mathutils import Matrix, Vector
from bpy_extras.object_utils import world_to_camera_view

HERE = Path(__file__).resolve().parent
DEFAULT_OUTPUT = HERE / 'desk-unified.blend'
DEFAULT_METADATA = HERE / 'unified-layout.json'
REMOVED_PREFIXES = ('Flip clock |', 'Digital clock |', 'Valet tray |', 'Phone |', 'Power bank |', 'Earbuds |')
CAMERA_LOCATION = (-1.9, -3.25, 2.10)
CAMERA_TARGET = (.06, .16, 1.20)
SPIDER_CONTACT = Vector((0, .055, .027))
SPIDER_TARGET = Vector((.1505424, .29, 1.53))
SPIDER_SCALE = .060
# Match the monitor's X/Z face plane; the former -27° yaw faced the viewer
# independently and made the head look tilted differently from its monitor.
SPIDER_YAW = 0.0


def _make_kai_screens():
    """Re-run the existing code-native drawings, changing only their two names."""
    out = HERE / 'unified-textures'
    out.mkdir(parents=True, exist_ok=True)
    source = (HERE / 'make_textures.py').read_text()
    expected = "OUT=Path(__file__).parent/'textures'"
    if expected not in source or source.count('yaohai') != 2:
        raise RuntimeError('Original screen drawing source changed; inspect name replacement.')
    source = source.replace(expected, "OUT=Path(__file__).parent/'unified-textures'")
    source = source.replace('yaohai.', 'Kai.').replace('yaohai / visual notebook', 'Kai / visual notebook')
    script = "__file__ = " + repr(str(HERE / 'make_textures.py')) + "\n" + source
    candidates = [os.environ.get('DESK_PYTHON'),
                  str(Path.home() / '.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3'),
                  shutil.which('python3')]
    for candidate in dict.fromkeys(x for x in candidates if x):
        check = subprocess.run([candidate, '-c', 'import PIL'], capture_output=True)
        if check.returncode == 0:
            subprocess.run([candidate, '-c', script], check=True)
            return out
    raise RuntimeError('A Python runtime with Pillow is needed to redraw the code-native screens.')


def _append_root(filename, root_name, collection_name, tag):
    """Load data, link only one known root hierarchy; don't import another scene."""
    with bpy.data.libraries.load(str(HERE / filename), link=False) as (available, loaded):
        loaded.objects = list(available.objects)
    objects = [o for o in loaded.objects if o]
    root = next((o for o in objects if o.name == root_name), None)
    if root is None:
        raise RuntimeError(f'Missing root {root_name} in {filename}')
    keep = {root, *root.children_recursive}
    collection = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(collection)
    for obj in objects:
        if obj in keep:
            collection.objects.link(obj)
            obj['desk_prop'] = tag
            if obj.type in {'MESH', 'CURVE', 'FONT'}:
                obj.is_shadow_catcher = False
        else:
            bpy.data.objects.remove(obj, do_unlink=True)
    return root, collection


def _append_spider():
    with bpy.data.libraries.load(str(HERE / 'spider-sculpture-v3.blend'), link=False) as (available, loaded):
        loaded.objects = list(available.objects)
    collection = bpy.data.collections.new('09 Spider monitor clip')
    bpy.context.scene.collection.children.link(collection)
    root = bpy.data.objects.new('Spider | shared monitor clip placement', None)
    collection.objects.link(root)
    for obj in [o for o in loaded.objects if o]:
        if obj.type in {'MESH', 'CURVE', 'FONT'} or obj.name == 'monitor_contact':
            collection.objects.link(obj)
            obj.parent = root
            obj.matrix_parent_inverse = Matrix.Identity(4)
            obj['desk_prop'] = 'spider'
            if obj.type != 'EMPTY':
                obj.is_shadow_catcher = False
        else:
            bpy.data.objects.remove(obj, do_unlink=True)
    root.matrix_world = (Matrix.Translation(SPIDER_TARGET)
                         @ Matrix.Rotation(SPIDER_YAW, 4, 'Z')
                         @ Matrix.Scale(SPIDER_SCALE, 4)
                         @ Matrix.Translation(-SPIDER_CONTACT))
    root['desk_prop'] = 'spider'
    return root, collection


def _replace_drawn_screens(folder):
    for object_name, filename in [
        ('Monitor | personal studio image', 'monitor.png'),
        ('Laptop | curated browser screen', 'laptop.png'),
    ]:
        obj = bpy.data.objects.get(object_name)
        if obj is None and filename == 'laptop.png':
            # The saved model uses an explicit laptop screen name; match its
            # existing image slot if another source revision changes wording.
            matches = [o for o in bpy.context.scene.objects if o.name.startswith('Laptop |')
                       and o.active_material and o.active_material.use_nodes
                       and any(n.type == 'TEX_IMAGE' and n.image and n.image.name == 'laptop.png'
                               for n in o.active_material.node_tree.nodes)]
            if len(matches) == 1:
                obj = matches[0]
        if obj is None:
            raise RuntimeError(f'Missing original image surface: {object_name}')
        tex_nodes = [n for n in obj.active_material.node_tree.nodes if n.type == 'TEX_IMAGE']
        if len(tex_nodes) != 1:
            raise RuntimeError(f'Ambiguous screen texture slots: {obj.name}')
        image = bpy.data.images.load(str(folder / filename), check_existing=False)
        image.name = 'Kai | ' + filename
        image.pack()
        tex_nodes[0].image = image
        obj['desk_semantic'] = 'screen-art'
        obj['screen_art_source'] = 'Original programmatic drawing with Kai name'
    face = bpy.data.objects['Portrait display | quiet analogue clock']
    material = bpy.data.materials.new('News | illustrated luminous pixels')
    material.use_nodes = True
    bsdf = material.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Roughness'].default_value = .78
    bsdf.inputs['Specular IOR Level'].default_value = .18
    image = bpy.data.images.load(str(HERE.parents[1] / 'dist/assets/desk-news/news-cover-v1.png'), check_existing=False)
    image.name = 'News | static illustrated portal cover'
    image.pack()
    texture = material.node_tree.nodes.new('ShaderNodeTexImage')
    texture.image = image
    material.node_tree.links.new(texture.outputs['Color'], bsdf.inputs['Base Color'])
    material.node_tree.links.new(texture.outputs['Color'], bsdf.inputs['Emission Color'])
    bsdf.inputs['Emission Strength'].default_value = .23
    face.data.materials.clear()
    face.data.materials.append(material)
    face['screen_art_source'] = 'Static news cover; live news only after opening'
    face['desk_semantic'] = 'news-screen'


def _mark_material_semantics():
    # Retain material identities for the shared shader pass, including sources
    # whose existing NPR shader no longer contains a Principled BSDF.
    overrides = {
        'Painted crimson resin': ('spider-red', (.38, .025, .033, 1)),
        'Raised obsidian eye rims': ('dark-hardware', (.012, .016, .022, 1)),
        'Curved black web inlay': ('dark-hardware', (.055, .028, .032, 1)),
        'Opaque ivory lens inserts': ('ivory', (.38, .42, .40, 1)),
        'Bead blasted gunmetal stand': ('dark-hardware', (.023, .030, .036, 1)),
        'Soft contact pad': ('dark-hardware', (.005, .008, .012, 1)),
        'Clock | illustrated rounded alloy enclosure': ('silver', (.30, .30, .30, 1)),
        'Clock | very thin illustrated metal lip': ('silver', (.40, .40, .40, 1)),
        'Clock | blank dark glass for real DOM content': ('screen-dark', (.008, .010, .014, 1)),
        'Clock | dark seams and feet': ('dark-hardware', (.008, .008, .010, 1)),
        'Clock | engraved SNOOZE legend': ('dark-hardware', (.012, .014, .018, 1)),
    }
    used = {mat for obj in bpy.context.scene.objects if getattr(obj.data, 'materials', None)
            for mat in obj.data.materials if mat}
    for mat in used:
        name = mat.name
        exact = next((value for key, value in overrides.items() if name == key or name.startswith(key + '.')), None)
        if exact:
            mat['desk_semantic'], mat['desk_base_color'] = exact
        else:
            bsdf = mat.node_tree.nodes.get('Principled BSDF') if mat.use_nodes else None
            if bsdf:
                mat['desk_base_color'] = tuple(bsdf.inputs['Base Color'].default_value)
            low = name.lower()
            if 'supplied shinkenchiku' in low:
                mat['desk_semantic'] = 'magazine-cover'
            elif 'luminous pixels' in low:
                mat['desk_semantic'] = 'screen-art'
            elif any(word in low for word in ['walnut', 'oak', 'wood']):
                mat['desk_semantic'] = 'wood'
            elif any(word in low for word in ['leaf', 'petiole']):
                mat['desk_semantic'] = 'plant'
            elif any(word in low for word in ['paper', 'ivory', 'lettering']):
                mat['desk_semantic'] = 'paper'
            elif 'silver' in low or 'alumin' in low:
                mat['desk_semantic'] = 'silver'
            else:
                mat['desk_semantic'] = 'original-material'


def monitor_screen_layout(scene):
    """Project the existing monitor mesh without modifying its material or geometry."""
    obj = scene.objects['Monitor | personal studio image']
    vertices = [vertex.co for vertex in obj.data.vertices]
    minx, maxx = min(v.x for v in vertices), max(v.x for v in vertices)
    miny, maxy = min(v.y for v in vertices), max(v.y for v in vertices)
    z = sum(v.z for v in vertices) / len(vertices)
    corners = dict(topLeft=(minx, maxy, z), topRight=(maxx, maxy, z),
                   bottomRight=(maxx, miny, z), bottomLeft=(minx, miny, z))
    world = {key: obj.matrix_world @ Vector(value) for key, value in corners.items()}
    quad = {}
    for key, value in world.items():
        projected = world_to_camera_view(scene, scene.camera, value)
        quad[key] = [round(projected.x * 100, 7), round((1 - projected.y) * 100, 7)]
    return {'quad': quad, 'worldQuad': {key: list(value) for key, value in world.items()},
            'logicalSize': [756, 419]}


def export_layout(scene, roots, path=DEFAULT_METADATA):
    bpy.context.view_layer.update()
    def point(co):
        q = world_to_camera_view(scene, scene.camera, Vector(co))
        return [round(q.x * 100, 7), round((1 - q.y) * 100, 7)]
    def quad_world(corners):
        return {name: point(co) for name, co in corners.items()}
    def bounds(objects):
        points = [point(obj.matrix_world @ Vector(co)) for obj in objects
                  if obj.type in {'MESH', 'CURVE', 'FONT'} for co in obj.bound_box]
        left, top = min(p[0] for p in points), min(p[1] for p in points)
        right, bottom = max(p[0] for p in points), max(p[1] for p in points)
        return dict(left=left, top=top, right=right, bottom=bottom,
                    width=round(right-left, 7), height=round(bottom-top, 7))
    news = bpy.data.objects['Portrait display | quiet analogue clock']
    verts = [news.matrix_world @ v.co for v in news.data.vertices]
    # The known front-facing screen is aligned to world X/Z and faces -Y.
    minx,maxx = min(v.x for v in verts),max(v.x for v in verts)
    minz,maxz = min(v.z for v in verts),max(v.z for v in verts)
    minx += .0006; maxx -= .0006; minz += .0006; maxz -= .0006
    y = sum(v.y for v in verts) / len(verts)
    news_corners = dict(topLeft=(minx,y,maxz),topRight=(maxx,y,maxz),
                        bottomRight=(maxx,y,minz),bottomLeft=(minx,y,minz))
    clock = roots['clock']
    sw,sh,sy,sz = .240,.108,-.0497,.125/2+.004
    local = dict(topLeft=(-sw/2,sy,sz+sh/2),topRight=(sw/2,sy,sz+sh/2),
                 bottomRight=(sw/2,sy,sz-sh/2),bottomLeft=(-sw/2,sy,sz-sh/2))
    clock_corners = {k: clock.matrix_world @ Vector(v) for k,v in local.items()}
    monitor = monitor_screen_layout(scene)
    all_roots = {key: {'root': root.name, 'worldLocation': list(root.location),
                      'bounds': bounds(root.children_recursive),
                      'objects': len(root.children_recursive)} for key,root in roots.items()}
    report = {
        'schemaVersion': 1, 'source': 'desk-unified.blend',
        'rendering': 'Complete physical environment and all props share one camera, scene and material pass',
        'frame': [scene.render.resolution_x, scene.render.resolution_y],
        'sourceWidth': scene.render.resolution_x, 'sourceHeight': scene.render.resolution_y,
        'newsQuad': list(quad_world(news_corners).values()),
        'clockQuad': list(quad_world(clock_corners).values()),
        'monitorQuad': list(monitor['quad'].values()),
        'spiderBounds': all_roots['spider']['bounds'],
        'cameraBounds': all_roots['camera']['bounds'],
        'coordinateUnits': 'percent from full-frame top-left',
        'camera': {'location': list(scene.camera.location), 'target': CAMERA_TARGET,
                   'lens': scene.camera.data.lens, 'type': scene.camera.data.type},
        'newsScreen': {'quad': quad_world(news_corners), 'worldQuad': {k:list(v) for k,v in news_corners.items()},
                       'logicalSize': [300, 540]},
        'clockScreen': {'quad': quad_world(clock_corners), 'worldQuad': {k:list(v) for k,v in clock_corners.items()},
                        'logicalSize': [360, 158]},
        'monitorScreen': monitor,
        'props': all_roots,
        'spiderContact': {'world': list(SPIDER_TARGET), 'percent': point(SPIDER_TARGET),
                          'headYawDegrees': math.degrees(SPIDER_YAW), 'scale': SPIDER_SCALE},
        'hotspots': {'spider': all_roots['spider']['bounds'], 'camera': all_roots['camera']['bounds'],
                     'magazine': all_roots['magazine']['bounds'], 'clock': all_roots['clock']['bounds'],
                     'news': bounds([news])},
        'removedPrefixes': list(REMOVED_PREFIXES),
        'objects': len(scene.objects),
        'lights': [o.name for o in scene.objects if o.type == 'LIGHT'],
        'cameras': [o.name for o in scene.objects if o.type == 'CAMERA'],
    }
    Path(path).write_text(json.dumps(report, ensure_ascii=False, indent=2))
    return report


def build(output_path=None, metadata_path=None, save=True):
    output_path = Path(output_path) if output_path else DEFAULT_OUTPUT
    metadata_path = Path(metadata_path) if metadata_path else DEFAULT_METADATA
    textures = _make_kai_screens()
    bpy.ops.wm.open_mainfile(filepath=str(HERE / 'yaohai-desk.blend'))
    scene = bpy.context.scene
    original_lights = {o.name for o in scene.objects if o.type == 'LIGHT'}
    for obj in list(scene.objects):
        if obj.name.startswith(REMOVED_PREFIXES):
            bpy.data.objects.remove(obj, do_unlink=True)
    roots = {}
    roots['clock'], _ = _append_root('weather-clock.blend', 'Clock | original small desk clock location', '06 Weather clock', 'clock')
    roots['camera'], _ = _append_root('nikon-d5600-desk.blend', 'DSLR | unified physical desk placement', '07 Nikon camera', 'camera')
    roots['magazine'], _ = _append_root('shinkenchiku-magazine.blend', 'Magazine | fixed desk placement', '08 Shinkenchiku magazine', 'magazine')
    roots['spider'], _ = _append_spider()
    _replace_drawn_screens(textures)
    _mark_material_semantics()
    camera = scene.camera
    camera.location = CAMERA_LOCATION
    camera.rotation_euler = (Vector(CAMERA_TARGET)-camera.location).to_track_quat('-Z','Y').to_euler()
    camera.data.type = 'PERSP'
    camera.data.lens = 54
    camera.data.sensor_width = 36
    camera.data.dof.use_dof = False
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 1000
    scene.render.resolution_percentage = 100
    scene.render.use_border = False
    scene.render.use_crop_to_border = False
    scene.render.film_transparent = False
    scene.render.image_settings.color_mode = 'RGB'
    scene.use_nodes = False
    scene['authoring'] = 'Single physical 3D desk, props, room, shared camera and lighting; no background plate or separately composited props.'
    scene['artist_name'] = 'Kai'
    scene['shared_material_pass'] = 'unified_materials.apply_style(scene, style_id)'
    # No inactive prop worlds, packed unreferenced old face textures or lights are
    # used by this scene. Keep source identities intact for reproducible styling.
    assert len([o for o in scene.objects if o.type == 'CAMERA']) == 1
    assert {o.name for o in scene.objects if o.type == 'LIGHT'} == original_lights
    assert not any(o.name.startswith(REMOVED_PREFIXES) for o in scene.objects)
    assert not any(o.is_shadow_catcher for o in scene.objects if o.type == 'MESH')
    assert (roots['spider'].matrix_world @ SPIDER_CONTACT - SPIDER_TARGET).length < 1e-5
    report = export_layout(scene, roots, metadata_path)
    if save:
        bpy.context.preferences.filepaths.save_version = 0
        for image in bpy.data.images:
            if image.source == 'FILE' and image.users and not image.packed_file:
                image.pack()
        bpy.ops.wm.save_as_mainfile(filepath=str(output_path))
    print('UNIFIED_DESK_COMPLETE', json.dumps({'output': str(output_path), 'metadata': str(metadata_path),
                                           'objects': report['objects'], 'props': {k:v['objects'] for k,v in report['props'].items()}}, ensure_ascii=False), flush=True)
    return scene


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--build-only', action='store_true', help='Assemble and save only; no rendering is performed.')
    parser.add_argument('--output', type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument('--metadata', type=Path, default=DEFAULT_METADATA)
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    build(args.output, args.metadata)
