"""Read-only comparison and geometric QA of the personal desk props.

Run with Blender --background --python validate_personal_props.py. This opens
the saved before/after scenes and writes only the JSON report. No blend is
saved, modified on disk, or rendered. Broad-phase AABBs are not collision proof:
candidate pairs are checked against actual evaluated world-space triangles.
"""
import array
import hashlib
import json
import math
from pathlib import Path

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import intersect_ray_tri

HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent
WORK = REPO / 'work/qa/desk-personal-props'
BEFORE = WORK / 'before/desk-unified.blend'
AFTER = HERE / 'desk-unified.blend'
REPORT = WORK / 'props-check.json'
ORIGINAL_NEW_PROPS = {'portfolio-board', 'architecture-toy', 'headphones', 'switch-controller'}
TAGS = ORIGINAL_NEW_PROPS | {'health-phone', 'ramen', 'pepsi-can'}
PRE_PHONE_REPORT = WORK / 'props-check-before-phone.json'
SCOPED_BEFORE = WORK / 'before/desk-before-camera-right-kai-board.blend'
MOVED_GROUPS = {'camera', 'keyboard', 'notebook', 'clock'}
REMOVED = ('Laptop |', 'Laptop arm |', 'Desktop hub |')
REMOVED_DEVICE_NAMES = {'Riser | silver dock', 'Riser | black dock slot'}
SURFACE_TYPES = {'MESH', 'CURVE', 'FONT', 'SURFACE'}
EPS = .0003
EXPECTED_ART_SHA256 = 'e4f5b9c12d43db26ada848c5db3de3015032cab246e2f24f012cc1e88a640df2'
AUTHORIZED_PRE_PHONE_OFFSETS = {'portfolio-board': (0.0, -.100, 0.0)}


def serial(value):
    if isinstance(value, (str, int, float, bool)) or value is None:
        return value
    try:
        return list(value)
    except TypeError:
        return str(value)


def bounds(points):
    return [[min(p[i] for p in points) for i in range(3)],
            [max(p[i] for p in points) for i in range(3)]]


def surface(ob, depsgraph):
    if ob.type not in SURFACE_TYPES:
        return None
    evaluated = ob.evaluated_get(depsgraph)
    mesh = evaluated.to_mesh()
    if mesh is None:
        return None
    mesh.calc_loop_triangles()
    vertices = [v.co.copy() for v in mesh.vertices]
    triangles = [tuple(t.vertices) for t in mesh.loop_triangles]
    world = [evaluated.matrix_world @ v for v in vertices]
    h = hashlib.sha256()
    h.update(array.array('f', (x for v in vertices for x in v)).tobytes())
    h.update(array.array('I', (x for t in triangles for x in t)).tobytes())
    evaluated.to_mesh_clear()
    return {'digest': h.hexdigest(), 'vertices': len(vertices), 'triangles': len(triangles),
            'world': world, 'faces': triangles, 'bounds': bounds(world) if world else None}


def snapshot(path, keep_surfaces=False):
    bpy.ops.wm.open_mainfile(filepath=str(path))
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    objects, geometry = {}, {}
    for ob in bpy.context.scene.objects:
        mesh = surface(ob, depsgraph)
        entry = {'type': ob.type, 'parent': ob.parent.name if ob.parent else None,
                 'matrix': [float(v) for row in ob.matrix_world for v in row],
                 'tag': ob.get('desk_prop'),
                 'geometry': {k: mesh[k] for k in ('digest', 'vertices', 'triangles')} if mesh else None,
                 'bounds': mesh['bounds'] if mesh else None}
        if ob.name.startswith('Keyboard | hidden silicone foot ') and ob.type == 'MESH':
            entry['raw_foot_vertices'] = [list(vertex.co) for vertex in ob.data.vertices]
        if ob.type == 'CAMERA':
            entry['camera'] = {key: serial(getattr(ob.data, key)) for key in
                               ('type', 'lens', 'sensor_width', 'sensor_height', 'sensor_fit',
                                'shift_x', 'shift_y', 'clip_start', 'clip_end', 'ortho_scale')}
            entry['camera']['dof_enabled'] = ob.data.dof.use_dof
        if ob.type == 'LIGHT':
            entry['light'] = {key: serial(getattr(ob.data, key)) for key in
                              ('type', 'color', 'energy', 'use_shadow')}
            for key in ('shape', 'size', 'size_y', 'spot_size', 'spot_blend', 'shadow_soft_size'):
                if hasattr(ob.data, key):
                    entry['light'][key] = serial(getattr(ob.data, key))
        objects[ob.name] = entry
        if keep_surfaces and mesh and mesh['world']:
            geometry[ob.name] = mesh
    return {'objects': objects, 'camera': bpy.context.scene.camera.name}, geometry


def unchanged(before, after):
    problems = []
    if before['type'] != after['type']:
        problems.append('object type')
    if before['parent'] != after['parent']:
        problems.append('parent hierarchy')
    if max(abs(x-y) for x, y in zip(before['matrix'], after['matrix'])) > 1e-6:
        problems.append('world transform')
    if before['geometry'] != after['geometry']:
        problems.append('evaluated geometry')
    for key in ('camera', 'light'):
        if before.get(key) != after.get(key):
            problems.append(key + ' data')
    return problems


def object_group(name, entry):
    if entry['tag'] in TAGS | {'camera', 'clock'}:
        return entry['tag']
    if name.startswith('Keyboard |'):
        return 'keyboard'
    if name.startswith('Notebook |'):
        return 'notebook'
    return None


def rigid_pose_checks(before, after):
    results = {}
    for group in sorted(MOVED_GROUPS):
        deltas = []
        for name, old in before.items():
            if name not in after or object_group(name, old) != group:
                continue
            a = Matrix([old['matrix'][i:i+4] for i in range(0, 16, 4)])
            b = Matrix([after[name]['matrix'][i:i+4] for i in range(0, 16, 4)])
            deltas.append((name, b @ a.inverted()))
        reference = deltas[0][1]
        deviation = max(abs(delta[i][j]-reference[i][j]) for name, delta in deltas
                        for i in range(4) for j in range(4))
        results[group] = {'objects': len(deltas), 'common_world_delta': [list(row) for row in reference],
                          'max_matrix_element_deviation': deviation,
                          'single_rigid_reposition': deviation < 3e-6}
    return results


def overlap_amount(a, b):
    return [min(a[1][i], b[1][i])-max(a[0][i], b[0][i]) for i in range(3)]


def tree(mesh):
    if '_tree' not in mesh:
        mesh['_tree'] = BVHTree.FromPolygons(mesh['world'], mesh['faces'], all_triangles=True)
    return mesh['_tree']


def edge_intersection(a, b):
    for start, finish in zip(a, (a[1], a[2], a[0])):
        segment = finish - start
        length = segment.length
        if length < 1e-8:
            continue
        direction = segment / length
        point = intersect_ray_tri(*b, direction, start, True)
        if point is not None:
            distance = (point-start).dot(direction)
            if 1e-7 < distance < length-1e-7:
                return list(point)
    return None


def strictly_inside(point, mesh):
    bvh = tree(mesh)
    nearest = bvh.find_nearest(point)
    if nearest[0] is None or nearest[3] <= EPS:
        return False
    # Two non-axis-aligned parity rays reject accidental edge or tangent hits.
    answers = []
    for ray in (Vector((.917, .271, .295)).normalized(), Vector((-.213, .941, .264)).normalized()):
        origin, count = point.copy(), 0
        for _ in range(64):
            hit, normal, index, distance = bvh.ray_cast(origin, ray)
            if hit is None:
                break
            count += 1
            origin = hit + ray * .000002
        answers.append(count % 2 == 1)
    return all(answers)


def precise_collision(a, b):
    # BVH returns candidates; explicit triangle-edge intersection confirms them.
    for ai, bi in tree(a).overlap(tree(b)):
        aa = [a['world'][v] for v in a['faces'][ai]]
        bb = [b['world'][v] for v in b['faces'][bi]]
        point = edge_intersection(aa, bb) or edge_intersection(bb, aa)
        if point:
            return {'method': 'evaluated triangle surfaces cross', 'point_m': point}
    # A small closed piece may be completely inside another without crossings.
    for source, target, label in ((a, b, 'first inside second'), (b, a, 'second inside first')):
        count = len(source['world'])
        for index in sorted({int(i*(count-1)/11) for i in range(12)}):
            point = source['world'][index]
            if all(target['bounds'][0][i]+EPS < point[i] < target['bounds'][1][i]-EPS for i in range(3)):
                if strictly_inside(point, target):
                    return {'method': 'evaluated vertex containment: ' + label, 'point_m': list(point)}
    return None


def combine(meshes):
    vertices, faces = [], []
    for mesh in meshes:
        offset = len(vertices)
        vertices.extend(mesh['world'])
        faces.extend(tuple(index+offset for index in face) for face in mesh['faces'])
    return {'world': vertices, 'faces': faces, 'bounds': bounds(vertices)}


def camera_board_clearance(objects, meshes):
    board = combine([mesh for name, mesh in meshes.items() if objects[name]['tag'] == 'portfolio-board'])
    camera = combine([mesh for name, mesh in meshes.items() if objects[name]['tag'] == 'camera'])
    minimum, closest = math.inf, None
    for first, second in ((board, camera), (camera, board)):
        target = tree(second)
        for point in first['world'][::max(1, len(first['world'])//12000)]:
            hit, normal, index, distance = target.find_nearest(point)
            if hit is not None and distance < minimum:
                minimum, closest = distance, [list(point), list(hit)]
    origin = bpy.context.scene.camera.matrix_world.translation
    blocked, tested = 0, 0
    for point in camera['world'][::max(1, len(camera['world'])//4096)]:
        ray = point-origin
        distance = ray.length
        hit, normal, index, length = tree(board).ray_cast(origin, ray.normalized(), distance)
        tested += 1
        if hit is not None and length < distance-.0001:
            blocked += 1
    return {'sampled_camera_vertices': tested, 'vertices_occluded_by_board': blocked,
            'all_sampled_camera_vertices_clear_of_board': blocked == 0,
            'nearest_sampled_vertex_to_other_surface_m': minimum,
            'nearest_points_m': closest,
            'method': 'Vertex-to-triangle proximity in both directions; visibility rays from the unchanged scene camera to evaluated DSLR vertices, tested against all board triangles. Proximity is sampled, not an exact global edge-to-edge minimum.'}


def camera_scene_visibility(objects, meshes):
    outside = [(name, mesh) for name, mesh in meshes.items() if objects[name]['tag'] != 'camera']
    camera = [(name, mesh) for name, mesh in meshes.items() if objects[name]['tag'] == 'camera']
    vertices, faces, face_owners = [], [], []
    for name, mesh in outside:
        offset = len(vertices)
        vertices.extend(mesh['world'])
        faces.extend(tuple(index+offset for index in face) for face in mesh['faces'])
        face_owners.extend([name] * len(mesh['faces']))
    bvh = BVHTree.FromPolygons(vertices, faces, all_triangles=True)
    origin = bpy.context.scene.camera.matrix_world.translation
    tests, blocked, lens_tests, lens_blocked = 0, {}, 0, {}
    for name, mesh in camera:
        is_lens = 'coated curved front glass' in name
        for point in mesh['world'][::max(1, len(mesh['world'])//(96 if is_lens else 16))]:
            ray = point-origin
            hit, normal, index, length = bvh.ray_cast(origin, ray.normalized(), ray.length)
            tests += 1
            if is_lens:
                lens_tests += 1
            if hit is not None and length < ray.length-.0001:
                owner = face_owners[index]
                blocked[owner] = blocked.get(owner, 0)+1
                if is_lens:
                    lens_blocked[owner] = lens_blocked.get(owner, 0)+1
    return {'sampled_vertices': tests, 'external_occluders': blocked,
            'front_glass_sampled_vertices': lens_tests, 'front_glass_external_occluders': lens_blocked,
            'front_glass_clear': lens_tests > 0 and not lens_blocked,
            'method': 'Visibility rays from unchanged scene camera to evaluated DSLR vertices against all non-DSLR evaluated geometry. Self-occlusion intentionally excluded; front optical glass checked separately.'}


def moved_group_support(objects, meshes):
    result = {}
    support_names = {'keyboard': 'Desk | solid walnut rounded top',
                     'notebook': 'Desk mat | stitched charcoal leather',
                     'clock': 'Desk | solid walnut rounded top'}
    for group, support_name in support_names.items():
        support = meshes[support_name]
        points = [p for name, mesh in meshes.items() if object_group(name, objects[name]) == group for p in mesh['world']]
        bottom = min(p.z for p in points)
        low = [p for p in points if p.z < bottom+.00002]
        gaps = []
        for point in low[::max(1, len(low)//64)]:
            hit, normal, index, distance = tree(support).ray_cast(Vector((point.x, point.y, bottom+.004)), Vector((0, 0, -1)))
            if hit is not None:
                gaps.append(point.z-hit.z)
        result[group] = {'evaluated_bottom_z_m': bottom, 'support': support_name,
                         'rays': len(gaps), 'gap_range_m': [min(gaps), max(gaps)] if gaps else None,
                         'precise_contact': bool(gaps) and max(abs(gap) for gap in gaps) < .00003}
    return result


def keyboard_half_under_riser(meshes):
    chassis = meshes['Keyboard | chamfered aluminium chassis']['bounds']
    riser = meshes['Riser | long walnut top']['bounds']
    overlap_y = max(0, min(chassis[1][1], riser[1][1])-max(chassis[0][1], riser[0][1]))
    total_y = chassis[1][1]-chassis[0][1]
    fraction = overlap_y/total_y
    vertical_gap = riser[0][2]-chassis[1][2]
    return {'chassis_evaluated_world_bounds_m': chassis,
            'riser_evaluated_world_bounds_m': riser,
            'chassis_y_span_below_riser_footprint_m': overlap_y,
            'chassis_y_fraction_below_riser_footprint': fraction,
            'chassis_to_riser_underside_gap_m': vertical_gap,
            'half_under_riser': .4 <= fraction <= .6,
            'vertical_clearance': vertical_gap > 0,
            'method': 'Y overlap of evaluated chassis and riser footprints, checked separately from their nonoverlapping vertical extents; whole-geometry collision test includes all keyboard components and feet.'}


def keyboard_foot_extension(before, after):
    checks = {}
    for name, old in before.items():
        if 'raw_foot_vertices' not in old:
            continue
        expected = [(x, y, z-.0075 if z < 0 else z) for x, y, z in old['raw_foot_vertices']]
        actual = after[name]['raw_foot_vertices']
        same = len(expected) == len(actual)
        error = max(abs(a-b) for arow, brow in zip(expected, actual) for a, b in zip(arow, brow))
        checks[name] = {'only_lower_vertices_extended_7_5_mm': same and error < 1e-7,
                        'maximum_vertex_deviation_from_expected_m': error}
    return checks


def health_phone_details(objects, meshes):
    members = [mesh for name, mesh in meshes.items() if objects[name]['tag'] == 'health-phone']
    if not members:
        return {'present': False, 'packed_artwork_pass': False}
    phone = combine(members)
    clearances = {}
    for label, match in (
            ('main_monitor', lambda name: name.startswith('Monitor |')),
            ('portfolio_board', lambda name: objects[name]['tag'] == 'portfolio-board'),
            ('architecture_toy', lambda name: objects[name]['tag'] == 'architecture-toy')):
        target = combine([mesh for name, mesh in meshes.items() if match(name)])
        gaps = [max(target['bounds'][0][i]-phone['bounds'][1][i], phone['bounds'][0][i]-target['bounds'][1][i], 0) for i in range(3)]
        separation_lower_bound = math.sqrt(sum(gap*gap for gap in gaps))
        minimum = math.inf
        for first, second in ((phone, target), (target, phone)):
            for point in first['world'][::max(1, len(first['world'])//6000)]:
                hit, normal, index, distance = tree(second).find_nearest(point)
                if hit is not None:
                    minimum = min(minimum, distance)
        clearances[label] = {'aabb_separation_lower_bound_m': separation_lower_bound,
                             'sampled_vertex_to_surface_clearance_m': minimum}
    images = {}
    for ob in bpy.context.scene.objects:
        if ob.get('desk_prop') != 'health-phone':
            continue
        for slot in ob.material_slots:
            material = slot.material
            if material and material.use_nodes:
                for node in material.node_tree.nodes:
                    if node.type == 'TEX_IMAGE' and node.image is not None:
                        images[node.image.name] = node.image
    artwork = []
    for name, image in images.items():
        source = Path(bpy.path.abspath(image.filepath))
        source_hash = hashlib.sha256(source.read_bytes()).hexdigest() if source.is_file() else None
        packed_hash = hashlib.sha256(bytes(image.packed_file.data)).hexdigest() if image.packed_file else None
        artwork.append({'image': name, 'source_path': str(source), 'source_sha256': source_hash,
                        'packed_sha256': packed_hash, 'source_and_packed_identical': bool(source_hash) and source_hash == packed_hash,
                        'image_size': list(image.size)})
    return {'present': True, 'clearances': clearances, 'packed_artworks': artwork,
            'packed_artwork_pass': bool(artwork) and all(item['source_and_packed_identical'] for item in artwork),
            'clearance_method': 'AABB separation is a guaranteed lower bound; bidirectional sampled vertex-to-triangle distances provide a tighter estimate. Whole-scene triangle collision testing is reported separately.'}


def main():
    before, before_meshes = snapshot(BEFORE, keep_surfaces=True)
    scoped_before = snapshot(SCOPED_BEFORE)[0] if SCOPED_BEFORE.is_file() else None
    after, meshes = snapshot(AFTER, keep_surfaces=True)
    old, new = before['objects'], after['objects']
    removed = sorted(set(old)-set(new))
    added = sorted(set(new)-set(old))
    all_changes = {name: differences for name in sorted(set(old)&set(new))
                   if (differences := unchanged(old[name], new[name]))}
    authorized_changes, changes = {}, {}
    for name, differences in all_changes.items():
        allowed = {'world transform', 'parent hierarchy'} if object_group(name, old[name]) in MOVED_GROUPS else set()
        if name == 'Keyboard | rear USB cable':
            allowed.add('evaluated geometry')
        if name.startswith('Keyboard | hidden silicone foot '):
            allowed.add('evaluated geometry')
        authorized = [difference for difference in differences if difference in allowed]
        unexpected = [difference for difference in differences if difference not in allowed]
        if authorized:
            authorized_changes[name] = authorized
        if unexpected:
            changes[name] = unexpected
    unexpected_removed = [name for name in removed if not name.startswith(REMOVED) and name not in REMOVED_DEVICE_NAMES]
    allowed_empty_groups = []
    for name in added:
        if new[name]['type'] != 'EMPTY' or new[name]['tag'] in TAGS:
            continue
        descendants = bpy.data.objects[name].children_recursive
        if descendants and all(object_group(ob.name, new[ob.name]) in MOVED_GROUPS for ob in descendants):
            allowed_empty_groups.append(name)
    unexpected_added = [name for name in added if new[name]['tag'] not in TAGS and name not in allowed_empty_groups]
    retained = sorted(set(old)&set(new))
    preservation = {
        'before_objects': len(old), 'after_objects': len(new), 'retained_objects': len(retained),
        'removed_expected_laptop_objects': [name for name in removed if name.startswith(('Laptop |', 'Laptop arm |'))],
        'removed_authorized_desktop_devices': [name for name in removed if name.startswith('Desktop hub |') or name in REMOVED_DEVICE_NAMES],
        'unexpected_removed': unexpected_removed,
        'added_objects': len(added), 'unexpected_added': unexpected_added,
        'changed_retained_objects': changes,
        'authorized_pose_or_parent_changes': authorized_changes,
        'authorized_added_group_empties': allowed_empty_groups,
        'authorized_geometry_edits': {
            'Keyboard | rear USB cable': 'Four Bezier control points rerouted for the keyboard partly tucked beneath the riser.',
            'Keyboard | hidden silicone foot 1': 'Lower vertices extended by 7.5 mm so the rear foot reaches the bare tabletop after moving off the desk mat.',
            'Keyboard | hidden silicone foot 2': 'Lower vertices extended by 7.5 mm so the rear foot reaches the bare tabletop after moving off the desk mat.',
        },
        'camera_same': before['camera'] == after['camera'] and before['camera'] not in changes,
        'lights_unchanged': not any(ob['type'] == 'LIGHT' and name in changes for name, ob in old.items()),
        'shelf_objects_preserved': [name for name in retained if name.startswith('Shelf |')],
        'shelf_book_objects_preserved': [name for name in retained if name.startswith('Shelf book |')],
        'authorized_group_rigid_pose_checks': rigid_pose_checks(old, new),
    }
    roots = {ob.get('desk_prop'): ob for ob in bpy.context.scene.objects
             if ob.get('desk_prop') in TAGS and (ob.parent is None or ob.parent.get('desk_prop') != ob.get('desk_prop'))}
    props = {}
    supports = {'portfolio-board': 'Desk | solid walnut rounded top',
                'architecture-toy': 'Desk mat | stitched charcoal leather',
                'switch-controller': 'Desk mat | stitched charcoal leather',
                'headphones': 'Shelf | walnut ledge',
                'health-phone': 'Riser | long walnut top',
                'ramen': 'Desk mat | stitched charcoal leather',
                'pepsi-can': 'Desk mat | stitched charcoal leather'}
    for tag, root in roots.items():
        members = [name for name, ob in new.items() if ob['tag'] == tag and name in meshes]
        points = [point for name in members for point in meshes[name]['world']]
        world_bounds = bounds(points)
        inv = root.matrix_world.inverted()
        local_bounds = bounds([inv @ p for p in points])
        support = meshes[supports[tag]]
        bottom = world_bounds[0][2]
        contacts = [p for p in points if p.z < bottom+.00003]
        support_hits = []
        for point in contacts[::max(1, len(contacts)//48)]:
            origin = Vector((point.x, point.y, bottom+.002))
            hit, normal, index, distance = tree(support).ray_cast(origin, Vector((0, 0, -1)))
            if hit is not None:
                support_hits.append({'gap_m': point.z-hit.z, 'point_m': list(hit)})
        gaps = [p['gap_m'] for p in support_hits]
        props[tag] = {'root': root.name, 'geometry_objects': len(members),
                      'world_bounds_m': world_bounds, 'local_bounds_m': local_bounds,
                      'local_dimensions_m': [local_bounds[1][i]-local_bounds[0][i] for i in range(3)],
                      'root_location_m': list(root.location),
                      'future_module': root.get('future_module'),
                      'interaction_state': root.get('interaction_state'),
                      'support_object': supports[tag], 'support_rays': len(support_hits),
                      'support_gap_range_m': [min(gaps), max(gaps)] if gaps else None,
                      'support_pass': bool(gaps) and min(gaps) >= -.0001 and max(gaps) <= .0008,
                      'size_metadata_m': serial(root.get('physical_size_m', root.get('nominal_dimensions_m')))}
        if tag == 'switch-controller':
            props[tag]['all_noninteractive'] = all(ob.get('interactive') is False for ob in [root, *root.children_recursive])
        if tag == 'health-phone':
            props[tag]['exact_riser_contact'] = bool(gaps) and max(abs(gap) for gap in gaps) < .00003
            props[tag]['bottom_at_965_mm'] = abs(bottom-.965) < .00003
            props[tag]['support_pass'] = props[tag]['exact_riser_contact'] and props[tag]['bottom_at_965_mm']
    pre_phone_layout = {'baseline_available': PRE_PHONE_REPORT.is_file(), 'unexpectedly_changed_props': [],
                        'authorized_world_offsets_m': AUTHORIZED_PRE_PHONE_OFFSETS}
    if PRE_PHONE_REPORT.is_file():
        baseline_props = json.loads(PRE_PHONE_REPORT.read_text())['props']
        for tag in sorted(ORIGINAL_NEW_PROPS):
            previous, current = baseline_props[tag], props[tag]
            offset = AUTHORIZED_PRE_PHONE_OFFSETS.get(tag, (0.0, 0.0, 0.0))
            same = previous['geometry_objects'] == current['geometry_objects']
            same &= max(abs(a+d-b) for a, d, b in zip(previous['root_location_m'], offset, current['root_location_m'])) < 1e-6
            same &= max(abs(a-b) for a, b in zip(previous['local_dimensions_m'], current['local_dimensions_m'])) < 1e-6
            same &= max(abs(a+d-b) for arow, brow in zip(previous['world_bounds_m'], current['world_bounds_m'])
                        for a, d, b in zip(arow, offset, brow)) < 1e-6
            if not same:
                pre_phone_layout['unexpectedly_changed_props'].append(tag)
        pre_phone_layout['unchanged_except_authorized_board_offset'] = not pre_phone_layout['unexpectedly_changed_props']
    original_lid = old['Laptop | display aluminium lid']['matrix']
    lid_axes = [Vector((original_lid[i], original_lid[i+4], original_lid[i+8])).normalized() for i in range(3)]
    frame = bpy.data.objects['Portfolio board | inclined face frame']
    current_axes = [frame.matrix_world.to_3x3().col[i].normalized() for i in range(3)]
    axis_angles = [math.degrees(a.angle(b)) for a, b in zip(lid_axes, current_axes)]
    orientation = {'former_lid': 'Laptop | display aluminium lid', 'board_frame': frame.name,
                   'right_front_up_axis_angle_degrees': axis_angles,
                   'pass': max(axis_angles) < .01}
    original_art = HERE / 'references/portfolio-board-kai-wang-reference.jpg'
    supplied_art = Path('/var/folders/8t/bc_16nwx71q52g6nzbl0y7cm0000gn/T/codex-clipboard-84c4f624-b0ba-45fe-9f44-b8e240cfabbd.jpg')
    board_art = bpy.data.objects['Portfolio board | supplied graphic face']
    board_images = [node.image for node in board_art.active_material.node_tree.nodes if node.type == 'TEX_IMAGE' and node.image]
    packed = board_images[0] if len(board_images) == 1 else None
    hashes = {'verified_original_sha256': EXPECTED_ART_SHA256,
              'supplied_file_sha256': hashlib.sha256(supplied_art.read_bytes()).hexdigest() if supplied_art.is_file() else None,
              'reference_copy_sha256': hashlib.sha256(original_art.read_bytes()).hexdigest(),
              'blend_packed_sha256': hashlib.sha256(bytes(packed.packed_file.data)).hexdigest() if packed and packed.packed_file else None}
    compared_hashes = [hashes[key] for key in ('verified_original_sha256', 'reference_copy_sha256', 'blend_packed_sha256')]
    if hashes['supplied_file_sha256']:
        compared_hashes.append(hashes['supplied_file_sha256'])
    artwork = {**hashes, 'all_bytes_identical': len(set(compared_hashes)) == 1,
               'temporary_attachment_available': supplied_art.is_file(),
               'reference_provenance': 'The user requested replacement with the KAI WANG attachment. Its exact SHA256 was read before integration; future runs compare the permanent reference and packed bytes to that digest after the temporary attachment expires.',
               'packed_image_size': list(packed.size) if packed else None}
    # Check prop-to-prop and prop-to-existing scene, never self-assembly overlaps.
    pairs, seen = [], set()
    for name, entry in new.items():
        group = object_group(name, entry)
        if group not in TAGS | MOVED_GROUPS or name not in meshes:
            continue
        for other, other_mesh in meshes.items():
            if other == name or object_group(other, new[other]) == group:
                continue
            key = tuple(sorted((name, other)))
            if key in seen:
                continue
            seen.add(key)
            overlaps = overlap_amount(meshes[name]['bounds'], other_mesh['bounds'])
            if min(overlaps) > EPS:
                pairs.append((name, other, overlaps))
    collisions, baseline_contacts = [], []
    for name, other, overlaps in pairs:
        result = precise_collision(meshes[name], meshes[other])
        if result:
            finding = {'first': name, 'second': other, 'first_prop': object_group(name, new[name]),
                       'second_prop': object_group(other, new[other]), 'aabb_overlap_m': overlaps, **result}
            old_a, old_b = before_meshes.get(name), before_meshes.get(other)
            if old_a and old_b and min(overlap_amount(old_a['bounds'], old_b['bounds'])) > EPS:
                baseline = precise_collision(old_a, old_b)
                if baseline:
                    finding['baseline_evidence'] = baseline
                    finding['baseline_aabb_overlap_m'] = overlap_amount(old_a['bounds'], old_b['bounds'])
                    baseline_contacts.append(finding)
                    continue
            collisions.append(finding)
    inter_prop = [c for c in collisions if c['first_prop'] in TAGS and c['second_prop'] in TAGS]
    expected_modules = props['architecture-toy']['future_module'] == 'ai-product' and props['headphones']['future_module'] == 'music-player'
    visibility = camera_scene_visibility(new, meshes)
    moved_support = moved_group_support(new, meshes)
    health_phone = health_phone_details(new, meshes)
    tucked_keyboard = keyboard_half_under_riser(meshes)
    extended_feet = keyboard_foot_extension(old, new)
    scoped_check = {'baseline_available': scoped_before is not None, 'unexpected_changes': {}}
    if scoped_before:
        scoped_old = scoped_before['objects']
        scoped_check['added_objects'] = sorted(set(new)-set(scoped_old))
        scoped_check['removed_objects'] = sorted(set(scoped_old)-set(new))
        scoped_check['authorized_transform_changes'] = []
        for name in sorted(set(scoped_old)&set(new)):
            differences = unchanged(scoped_old[name], new[name])
            if scoped_old[name]['tag'] in {'camera', 'portfolio-board'} and 'world transform' in differences:
                differences.remove('world transform')
                scoped_check['authorized_transform_changes'].append(name)
            if differences:
                scoped_check['unexpected_changes'][name] = differences
        scoped_check['passed'] = not (scoped_check['added_objects'] or scoped_check['removed_objects'] or scoped_check['unexpected_changes'])
    camera_root = bpy.data.objects['DSLR | unified physical desk placement']
    scoped_check['camera_pose_expected'] = (abs(camera_root.location.x-.595) < 1e-6 and abs(camera_root.location.y-.085) < 1e-6
                                             and abs(camera_root.location.z-.78969997) < 1e-6
                                             and abs(camera_root.rotation_euler.z-(-.25397244)) < 1e-6)
    report = {'schema_version': 3, 'before': str(BEFORE), 'after': str(AFTER),
              'read_only': True, 'preservation': preservation, 'props': props,
              'portfolio_artwork': artwork, 'board_orientation': orientation,
              'camera_board_clearance': camera_board_clearance(new, meshes),
              'camera_scene_visibility': visibility,
              'moved_group_support': moved_support,
              'keyboard_half_under_riser': tucked_keyboard,
              'keyboard_foot_extension': extended_feet,
              'pre_phone_four_prop_layout': pre_phone_layout,
              'camera_right_and_new_board_scoped_preservation': scoped_check,
              'health_phone': health_phone,
              'future_module_markers_pass': expected_modules,
              'collision_check': {'aabb_candidates': len(pairs), 'confirmed_crossings_or_containment': collisions,
                                  'preserved_baseline_contacts': baseline_contacts,
                                  'new_prop_to_new_prop': inter_prop,
                                  'method': 'Evaluated world mesh triangles; AABB broad phase, BVH candidates, explicit segment-triangle crossings, sampled vertex parity containment. Gaps/contact below 0.3 mm are not called collisions.',
                                  'limitation': 'Sampled containment is a risk check, not a formal certificate for every non-convex enclosed surface.'},
              'passed': not (unexpected_removed or unexpected_added or changes or collisions)
                        and artwork['all_bytes_identical'] and orientation['pass'] and expected_modules
                        and props['switch-controller']['all_noninteractive']
                        and visibility['front_glass_clear']
                        and all(item['precise_contact'] for item in moved_support.values())
                        and tucked_keyboard['half_under_riser'] and tucked_keyboard['vertical_clearance']
                        and len(extended_feet) == 2 and all(item['only_lower_vertices_extended_7_5_mm'] for item in extended_feet.values())
                        and all(item['single_rigid_reposition'] for item in preservation['authorized_group_rigid_pose_checks'].values())
                        and all(p['support_pass'] for p in props.values())
                        and set(props) == TAGS
                        and pre_phone_layout.get('unchanged_except_authorized_board_offset', False)
                        and health_phone['packed_artwork_pass']
                        and scoped_check.get('passed', False) and scoped_check['camera_pose_expected']}
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2))
    print('PERSONAL_PROPS_QA', json.dumps({'report': str(REPORT), 'passed': report['passed'],
                                          'changed_retained': changes, 'collisions': collisions,
                                          'support': {k: p['support_gap_range_m'] for k, p in props.items()}}, ensure_ascii=False), flush=True)


if __name__ == '__main__':
    main()
