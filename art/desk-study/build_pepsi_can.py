"""Editable classic blue Pepsi can, with native wrapped logo and lettering.

No external images, renders, saves, or interactions. The root's local Z=0 is
the tabletop contact; the globe and lettering face -Y. Dimensions are metres.
"""

import math

import bmesh
import bpy
from mathutils import Vector

from desk_kit import cylinder, mat


PREFIX = 'Pepsi can | '


def build(location=(.025, -.265, .797), yaw=-.10):
    """Create a 66 mm diameter, 122 mm tall can; return its placement root."""
    collection = bpy.data.collections.new('16 Pepsi can')
    bpy.context.scene.collection.children.link(collection)
    root = bpy.data.objects.new(PREFIX + 'tabletop placement', None)
    collection.objects.link(root)
    root.empty_display_size = .020
    root.empty_display_type = 'PLAIN_AXES'
    root['desk_prop'] = 'pepsi-can'
    root['interaction_state'] = 'none'
    root['geometry_revision'] = 'classic-blue-native-v1'
    root['label_direction'] = '-Y'
    root['nominal_size_m'] = [.066, .066, .122]

    def own(ob):
        for old in list(ob.users_collection):
            old.objects.unlink(ob)
        collection.objects.link(ob)
        ob.parent = root
        ob['desk_prop'] = 'pepsi-can'
        ob['interaction_state'] = 'none'
        return ob

    def material(name, color, roughness=.35, metallic=0):
        return mat(PREFIX + name, color, roughness, metallic)

    blue = material('deep classic blue lacquer', (.009, .058, .43), .25, .40)
    shader = blue.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Coat Weight'].default_value = .46
    shader.inputs['Coat Roughness'].default_value = .17
    red = material('logo scarlet red', (.71, .013, .026), .32, .08)
    white = material('bright white printed ink', (.95, .95, .88), .41, .02)
    logo_blue = material('logo navy blue', (.008, .024, .18), .36, .08)
    silver = material('brushed aluminium lid', (.62, .64, .66), .36, .91)
    edge = material('polished aluminium rolled edge', (.82, .84, .85), .23, .95)
    dark_silver = material('stamped lid shadow', (.16, .18, .20), .54, .82)
    # Faint machined grain is native procedural material, not a texture file.
    nodes, links = silver.node_tree.nodes, silver.node_tree.links
    noise = nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 950
    noise.inputs['Detail'].default_value = 1
    bump = nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = .12
    bump.inputs['Distance'].default_value = .000025
    links.new(noise.outputs['Fac'], bump.inputs['Height'])
    links.new(bump.outputs['Normal'], nodes.get('Principled BSDF').inputs['Normal'])

    def mesh(name, vertices, faces, material, smooth=True):
        data = bpy.data.meshes.new(PREFIX + name + ' mesh')
        data.from_pydata(vertices, [], faces)
        data.update()
        ob = bpy.data.objects.new(PREFIX + name, data)
        own(ob)
        data.materials.append(material)
        for p in data.polygons:
            p.use_smooth = smooth
        return ob

    def lathe(name, profile, material, segments=128):
        vertices = [(r * math.cos(math.tau * i / segments),
                     r * math.sin(math.tau * i / segments), z)
                    for r, z in profile for i in range(segments)]
        faces = []
        for j in range(len(profile) - 1):
            for i in range(segments):
                ni = (i + 1) % segments
                faces.append((j * segments + i, j * segments + ni,
                              (j + 1) * segments + ni, (j + 1) * segments + i))
        return mesh(name, vertices, faces, material)

    def torus(name, major, minor, z, material, segments=128, cross=16):
        vertices = []
        for i in range(segments):
            a = math.tau * i / segments
            for j in range(cross):
                b = math.tau * j / cross
                r = major + minor * math.cos(b)
                vertices.append((r * math.cos(a), r * math.sin(a),
                                 z + minor * math.sin(b)))
        faces = []
        for i in range(segments):
            for j in range(cross):
                ni, nj = (i + 1) % segments, (j + 1) % cross
                faces.append((i * cross + j, ni * cross + j,
                              ni * cross + nj, i * cross + nj))
        return mesh(name, vertices, faces, material)

    def line(name, points, radius, material, cyclic=False):
        data = bpy.data.curves.new(PREFIX + name, 'CURVE')
        data.dimensions = '3D'
        data.bevel_depth = radius
        data.bevel_resolution = 2
        spline = data.splines.new('POLY')
        spline.points.add(len(points) - 1)
        for p, co in zip(spline.points, points):
            p.co = (*co, 1)
        spline.use_cyclic_u = cyclic
        ob = bpy.data.objects.new(PREFIX + name, data)
        own(ob)
        data.materials.append(material)
        return ob

    # The wall has a drawn-in base and shoulder; the bright seams are separate
    # rolled aluminium rings, so both silhouette and top read as a real can.
    lathe('blue shaped aluminium body', [
        (.0288, .0008), (.0305, .0018), (.0309, .0033), (.0319, .0055),
        (.0328, .008), (.0330, .011), (.0330, .104), (.0328, .108),
        (.0321, .111), (.0307, .1145), (.0292, .1180), (.0291, .1200),
    ], blue)
    torus('bottom rolled contact ring', .0292, .0014, .0014, edge)
    lathe('inward dished bottom', [(.0288, .0009), (.0274, .0024),
                                 (.0225, .0034), (.005, .0034), (0, .0034)], silver)
    torus('upper rolled rim', .0297, .0013, .1207, edge)
    torus('lower shoulder lacquer bead', .0320, .00024, .0065, blue)
    own(cylinder(PREFIX + 'recessed silver top disk', (0, 0, .1195),
                 .0291, .00090, silver, vertices=128))
    torus('lid pressed annular channel', .0260, .00040, .11995, dark_silver)
    torus('lid inner channel highlight', .0252, .00027, .12004, silver)

    # Unopened scored drinking aperture. It is a shallow aluminium stamp, not
    # a black fake hole. A tiny bright rivet holds the real ring-shaped pull tab.
    aperture = [(math.cos(math.tau * i / 80) * .0090,
                 .0114 + math.sin(math.tau * i / 80) * .0095,
                 .12008) for i in range(80)]
    mesh('scored unopened drinking panel', aperture,
         [tuple(range(len(aperture)))], silver, smooth=False)
    line('drinking panel scored perimeter', aperture, .00024, dark_silver, True)
    # The pull-tab has outer and inner loops plus thickness on every edge.
    n = 80
    rings = []
    for z in [.12025, .12112]:
        for rx, ry in [(.0065, .0094), (.0033, .0055)]:
            rings.extend((rx * math.cos(math.tau * i / n),
                          -.0042 + ry * math.sin(math.tau * i / n), z)
                         for i in range(n))
    faces = []
    for i in range(n):
        j = (i + 1) % n
        faces.extend([(i, j, n + j, n + i),
                      (2 * n + i, 3 * n + i, 3 * n + j, 2 * n + j),
                      (i, 2 * n + i, 2 * n + j, j),
                      (n + i, n + j, 3 * n + j, 3 * n + i)])
    mesh('raised oval pull tab with open centre', rings, faces, edge)
    own(cylinder(PREFIX + 'tab rivet', (0, .0045, .12058),
                 .0016, .00090, edge, vertices=48))
    own(cylinder(PREFIX + 'rivet pressed centre', (0, .0045, .12108),
                 .00072, .00012, dark_silver, vertices=32))

    # Native globe patches follow the cylindrical side. Logo material sits less
    # than 0.1 mm above the lacquer; it is never a floating front-facing card.
    radius = .033075

    def wrap(x, z, extra=0):
        theta = x / radius
        r = radius + extra
        return (r * math.sin(theta), -r * math.cos(theta), z)

    globe_r, globe_z = .0190, .0775
    globe_outline = [wrap(globe_r * math.cos(math.tau * i / 128),
                          globe_z + globe_r * math.sin(math.tau * i / 128))
                     for i in range(128)]
    # Narrow vertical strips hug the cylindrical wall. A broad ngon or fan
    # would bridge across the curvature and clip through the underlying can.
    vertices, faces = [], []
    for i in range(181):
        x = -globe_r + 2 * globe_r * i / 180
        extent = math.sqrt(max(0, globe_r ** 2 - x ** 2))
        vertices.extend([wrap(x, globe_z - extent), wrap(x, globe_z + extent)])
        if i:
            faces.append((2 * i - 2, 2 * i, 2 * i + 1, 2 * i - 1))
    mesh('Pepsi globe blue field', vertices, faces, logo_blue)

    def wave_mid(x):
        return .18 * x + .0017 * math.sin(math.pi * x / globe_r)

    def globe_patch(name, mode, material):
        vertices, faces = [], []
        count = 180
        for i in range(count + 1):
            x = -globe_r + 2 * globe_r * i / count
            extent = math.sqrt(max(0, globe_r ** 2 - x ** 2))
            low, high = -extent, extent
            a, b = wave_mid(x) - .0031, wave_mid(x) + .0031
            if mode == 'red':
                low = min(high, max(low, b))
            else:
                low, high = max(low, min(high, a)), min(high, max(low, b))
            vertices.extend([wrap(x, globe_z + low, .000022),
                             wrap(x, globe_z + high, .000022)])
            if i:
                faces.append((2 * i - 2, 2 * i, 2 * i + 1, 2 * i - 1))
        return mesh(name, vertices, faces, material)

    globe_patch('Pepsi globe red upper half', 'red', red)
    globe_patch('Pepsi globe flowing white ribbon', 'white', white)
    line('Pepsi globe narrow white outline', globe_outline, .00035, white, True)

    def wrapped_text(name, body, z, width, material, depth=.00004):
        # Build actual font outlines, then bend the mesh around the cylinder.
        # The original wording remains an object property for future edits.
        curve = bpy.data.curves.new(PREFIX + name + ' font source', 'FONT')
        curve.body = body
        curve.align_x = 'CENTER'
        curve.align_y = 'CENTER'
        curve.size = .015
        curve.extrude = depth
        curve.resolution_u = 10
        ob = bpy.data.objects.new(PREFIX + name, curve)
        own(ob)
        bpy.context.view_layer.update()
        dg = bpy.context.evaluated_depsgraph_get()
        evaluated = ob.evaluated_get(dg)
        source = evaluated.to_mesh()
        xs = [v.co.x for v in source.vertices]
        ys = [v.co.y for v in source.vertices]
        scale = width / (max(xs) - min(xs))
        center_y = (max(ys) + min(ys)) / 2
        # Subdivide font faces before bending so wide letter strokes cannot
        # bridge across the cylinder and disappear into its lacquer surface.
        bm = bmesh.new()
        bm.from_mesh(source)
        bmesh.ops.triangulate(bm, faces=list(bm.faces))
        bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=2, use_grid_fill=True)
        bm.verts.ensure_lookup_table()
        bm.verts.index_update()
        vertices = [wrap(v.co.x * scale, z + (v.co.y - center_y) * scale,
                         .000055 + v.co.z) for v in bm.verts]
        faces = [tuple(v.index for v in face.verts) for face in bm.faces]
        bm.free()
        evaluated.to_mesh_clear()
        data = bpy.data.meshes.new(PREFIX + name + ' wrapped mesh')
        data.from_pydata(vertices, [], faces)
        data.update()
        bpy.data.objects.remove(ob, do_unlink=True)
        if curve.users == 0:
            bpy.data.curves.remove(curve)
        ob = bpy.data.objects.new(PREFIX + name, data)
        own(ob)
        data.materials.append(material)
        ob['text_content'] = body
        ob['lettering_method'] = 'Native font outlines bent around can surface'
        return ob

    wrapped_text('PEPSI white wordmark', 'PEPSI', .0438, .047, white)
    wrapped_text('small cola descriptor', 'COLA', .0298, .014, white)
    wrapped_text('volume marking', '330 ml', .0208, .013, white, depth=.000015)

    # Verify true surfaces before placement; fresh curve bounds can have
    # placeholder extents and must never be used to normalize this object.
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    points = []
    for ob in root.children:
        evaluated = ob.evaluated_get(dg)
        surface = evaluated.to_mesh()
        points.extend(evaluated.matrix_world @ v.co for v in surface.vertices)
        evaluated.to_mesh_clear()
    minimum = Vector(tuple(min(p[i] for p in points) for i in range(3)))
    maximum = Vector(tuple(max(p[i] for p in points) for i in range(3)))
    if abs(minimum.z) > 1e-6 or abs(maximum.z - .122) > 1e-6:
        raise RuntimeError(f'Pepsi can height/contact invalid: {minimum.z}, {maximum.z}')
    root['physical_size_m'] = list(maximum - minimum)
    root.location = location
    root.rotation_euler.z = yaw
    bpy.context.view_layer.update()
    return root
