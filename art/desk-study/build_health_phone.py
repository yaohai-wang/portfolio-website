"""Local, editable gold-and-black health phone on a compact desktop dock.

Creates geometry only.  No render, save, external asset load, or interaction.
The root origin is the shelf contact plane; -Y is the front.  The screen's
material may be replaced after build(): it already has normalized X/Z UVs.
"""

import math

import bpy
from mathutils import Vector

from desk_kit import box, cylinder, mat


PREFIX = 'Health phone | '
SCREEN_BOUNDS = (-.052, .052, .009, .226)  # left, right, bottom, top
SCREEN_Y = -.0059
PHONE_LOCATION = (0, -.009, .020)
PHONE_TILT = -math.radians(10)


def build(location=(-.395, .285, .965), yaw=-.09):
    """Return the root; yaw is radians. Screen geometry faces local -Y."""
    collection = bpy.data.collections.new('14 Health phone')
    bpy.context.scene.collection.children.link(collection)

    def own(ob, parent=None):
        for old in list(ob.users_collection):
            old.objects.unlink(ob)
        collection.objects.link(ob)
        ob.parent = parent
        ob['desk_prop'] = 'health-phone'
        ob['interaction_state'] = 'none'
        return ob

    root = bpy.data.objects.new(PREFIX + 'shelf placement', None)
    own(root)
    root.empty_display_type = 'PLAIN_AXES'
    root.empty_display_size = .025
    root['geometry_revision'] = 'gold-health-phone-v1'
    root['contact_plane'] = 'root local Z=0; four rubber pads'
    root['screen_object'] = PREFIX + 'screen surface'

    phone = bpy.data.objects.new(PREFIX + 'phone tilt', None)
    own(phone, root)
    phone.location = PHONE_LOCATION
    phone.rotation_euler.x = PHONE_TILT
    phone.empty_display_size = .015
    phone['screen_local_bounds_xz'] = list(SCREEN_BOUNDS)
    phone['screen_local_y'] = SCREEN_Y

    def material(name, color, roughness, metallic=0, coat=0):
        m = mat(PREFIX + name, color, roughness, metallic)
        p = m.node_tree.nodes.get('Principled BSDF')
        p.inputs['Coat Weight'].default_value = coat
        p.inputs['Coat Roughness'].default_value = .12
        return m

    gold = material('polished champagne gold', (.62, .355, .10), .20, .94, .16)
    gold_edge = material('bright machined gold edge', (.85, .61, .25), .17, .96)
    bronze = material('satin gold rear shell', (.26, .16, .064), .32, .78)
    black = material('black glass bezel', (.006, .008, .011), .16, .18, .65)
    seam = material('fine black gaskets', (.004, .006, .008), .78)
    rubber = material('soft non-slip feet', (.010, .011, .010), .87)
    grille = material('woven metallic grille', (.25, .245, .22), .37, .86)
    grille_dark = material('grille shadow recess', (.025, .026, .023), .82)
    optic = material('blue coated front camera', (.006, .025, .073), .13, .56, .6)
    screen_material = material('screen placeholder', (.004, .012, .035), .42)
    screen_material.node_tree.nodes.get('Principled BSDF').inputs['Specular IOR Level'].default_value = .1

    def mesh(name, vertices, faces, material, parent=root, smooth=False):
        data = bpy.data.meshes.new(PREFIX + name + ' mesh')
        data.from_pydata(vertices, [], faces)
        data.update()
        ob = bpy.data.objects.new(PREFIX + name, data)
        own(ob, parent)
        data.materials.append(material)
        for polygon in data.polygons:
            polygon.use_smooth = smooth
        return ob

    def rounded_contour(width, height, radius, center_z):
        pts = []
        for cx, cz, begin in [
            (width / 2 - radius, center_z + height / 2 - radius, 0),
            (-width / 2 + radius, center_z + height / 2 - radius, math.pi / 2),
            (-width / 2 + radius, center_z - height / 2 + radius, math.pi),
            (width / 2 - radius, center_z - height / 2 + radius, 3 * math.pi / 2),
        ]:
            for i in range(13):
                a = begin + (math.pi / 2) * i / 12
                pts.append((cx + radius * math.cos(a), cz + radius * math.sin(a)))
        return pts

    def rounded_plate(name, width, height, radius, center_z, y_front, y_back,
                      material, parent=phone):
        contour = rounded_contour(width, height, radius, center_z)
        n = len(contour)
        vertices = [(x, y, z) for y in [y_front, y_back] for x, z in contour]
        # Counter-clockwise X/Z contour has the required front normal -Y.
        faces = [tuple(range(n)), tuple(reversed(range(n, n * 2)))]
        faces.extend((i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n))
        ob = mesh(name, vertices, faces, material, parent)
        bevel = ob.modifiers.new('Subtle polished edge radius', 'BEVEL')
        bevel.width = min(abs(y_back - y_front) * .2, .00065)
        bevel.segments = 3
        ob.modifiers.new('Manufactured surface normals', 'WEIGHTED_NORMAL')
        return ob

    # Main phone: a warm polished metal band encloses a dark front gasket,
    # glossy glass bezel and a slightly inset satin rear panel.
    rounded_plate('gold unibody frame', .115, .235, .018, .1175,
                  -.0055, .0055, gold)
    rounded_plate('front polished rim', .1139, .2339, .0177, .1175,
                  -.00565, -.00510, gold_edge)
    rounded_plate('front glass black border', .1108, .2308, .0161, .1175,
                  -.00580, -.00525, black)
    rounded_plate('rear dark perimeter seam', .1115, .2315, .0163, .1175,
                  .00505, .00560, seam)
    rounded_plate('satin rear glass shell', .1092, .2292, .0158, .1175,
                  .00535, .00580, bronze)

    # Editable, rounded screen. Image UVs are a simple full-frame X/Z mapping;
    # the notch is separate geometry over its upper edge, never baked into UVs.
    left, right, bottom, top = SCREEN_BOUNDS
    outline = rounded_contour(right - left, top - bottom, .0128, (top + bottom) / 2)
    screen = mesh('screen surface', [(x, SCREEN_Y, z) for x, z in outline],
                  [tuple(range(len(outline)))], screen_material, phone)
    uv = screen.data.uv_layers.new(name='Screen UV')
    for polygon in screen.data.polygons:
        for loop_index in polygon.loop_indices:
            vertex = screen.data.vertices[screen.data.loops[loop_index].vertex_index]
            uv.data[loop_index].uv = (
                min(1.0, max(0.0, (vertex.co.x - left) / (right - left))),
                min(1.0, max(0.0, (vertex.co.z - bottom) / (top - bottom))),
            )
    screen['screen_local_bounds_xz'] = list(SCREEN_BOUNDS)
    screen['screen_local_y'] = SCREEN_Y
    screen['screen_normal'] = '-Y'
    screen['uv_mapping'] = 'U=(X+.052)/.104; V=(Z-.009)/.217'

    rounded_plate('camera notch black island', .044, .0122, .0048, .2221,
                  -.00615, -.00570, black)
    rounded_plate('earpiece dark slot', .013, .00165, .00070, .2231,
                  -.00648, -.00610, grille_dark)
    # Discrete earpiece slots and front camera bring the top edge to life close up.
    for i in range(8):
        ob = box(PREFIX + 'earpiece mesh rib %02d' % i,
                 (-.0055 + i * .00155, -.00658, .2231),
                 (.00023, .00012, .00105), grille, bevel=.00004)
        own(ob, phone)
    for suffix, radius, y, material in [
        ('front camera black surround', .0020, -.00643, seam),
        ('front camera sapphire lens', .00136, -.00665, optic),
    ]:
        own(cylinder(PREFIX + suffix, (.0111, y, .2225), radius, .00022,
                     material, rot=(math.pi / 2, 0, 0), vertices=40), phone)
    own(cylinder(PREFIX + 'proximity sensor', (-.0129, -.00636, .2227),
                 .00076, .00016, optic, rot=(math.pi / 2, 0, 0), vertices=32), phone)

    # Side keys and dark antenna breaks remain individual editable pieces.
    for name, x, z, height in [
        ('silent switch', -.0578, .191, .008),
        ('volume up', -.0579, .166, .018),
        ('volume down', -.0579, .140, .018),
        ('power key', .0579, .164, .030),
    ]:
        own(box(PREFIX + name + ' recess', (x, 0, z), (.0012, .0060, height + .0015),
                seam, bevel=.00055), phone)
        own(box(PREFIX + name + ' gold button', (x * 1.006, -.0001, z),
                (.00145, .0048, height), gold_edge, bevel=.00065), phone)
    for side in [-1, 1]:
        for z in [.029, .204]:
            own(box(PREFIX + ('left' if side < 0 else 'right') + ' antenna break %.3f' % z,
                    (side * .05754, 0, z), (.00028, .0107, .0015), seam,
                    bevel=.00008), phone)
    own(box(PREFIX + 'bottom charging recess', (0, 0, .00020),
            (.012, .0038, .00035), seam, bevel=.00014), phone)
    for side in [-1, 1]:
        for i in range(5):
            own(cylinder(PREFIX + 'bottom speaker hole %d %d' % (side, i),
                         (side * (.014 + i * .0032), 0, .00015),
                         .00068, .00025, seam, vertices=20), phone)

    # Low trapezoidal dock, with broad front edge and a gently raised rear deck.
    own(box(PREFIX + 'dock black undersole', (0, 0, .0034), (.155, .102, .0048),
            black, bevel=.003), root)
    for sx in [-1, 1]:
        for sy in [-1, 1]:
            own(box(PREFIX + 'rubber contact foot %d %d' % (sx, sy),
                    (sx * .056, sy * .032, .001), (.023, .021, .002),
                    rubber, bevel=.0007), root)
    vertices = [(-.079, -.0525, .004), (.079, -.0525, .004),
                (.0715, .0525, .004), (-.0715, .0525, .004),
                (-.079, -.0525, .015), (.079, -.0525, .015),
                (.0715, .0525, .027), (-.0715, .0525, .027)]
    base = mesh('sloping gold trapezoid dock', vertices,
                [(0, 3, 2, 1), (0, 1, 5, 4), (1, 2, 6, 5),
                 (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)], gold)
    bevel = base.modifiers.new('Cast dock softened corners', 'BEVEL')
    bevel.width = .0035
    bevel.segments = 5
    base.modifiers.new('Dock weighted normals', 'WEIGHTED_NORMAL')
    own(box(PREFIX + 'phone seat soft pad', (0, -.008, .0194),
            (.114, .018, .0028), rubber, bevel=.0013), root)
    own(box(PREFIX + 'low gold retaining lip', (0, -.0213, .0212),
            (.124, .0105, .012), gold_edge, bevel=.003), root)
    own(box(PREFIX + 'retaining lip inner cushion', (0, -.01565, .0227),
            (.110, .0014, .0048), rubber, bevel=.00065), root)

    # A single multi-spline object forms a genuine diamond metal grille.
    own(box(PREFIX + 'front grille inset', (0, -.0524, .0095),
            (.137, .0012, .0087), grille_dark, bevel=.0012), root)
    data = bpy.data.curves.new(PREFIX + 'front diamond mesh grille curve', 'CURVE')
    data.dimensions = '3D'
    data.bevel_depth = .00019
    data.bevel_resolution = 2
    xmin, xmax, zmin, zmax = -.067, .067, .0057, .0133
    # Clip two families of 45-degree wires to the grille opening.
    for slope in [-1, 1]:
        for j in range(68):
            intercept = -.080 + j * .0028
            intersections = []
            for x in [xmin, xmax]:
                z = slope * x + intercept
                if zmin <= z <= zmax:
                    intersections.append((x, -.05318, z))
            for z in [zmin, zmax]:
                x = (z - intercept) / slope
                if xmin <= x <= xmax:
                    intersections.append((x, -.05318, z))
            if len(intersections) == 2:
                spline = data.splines.new('POLY')
                spline.points.add(1)
                for point, co in zip(spline.points, intersections):
                    point.co = (*co, 1)
    ob = bpy.data.objects.new(PREFIX + 'front diamond metal grille', data)
    data.materials.append(grille)
    own(ob, root)

    # Physical dimensions are measured from evaluated surfaces, never fresh
    # Curve bound_box placeholders. Nothing is normalized or re-parented here.
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    points = []
    for ob in root.children_recursive:
        if ob.type not in {'MESH', 'CURVE'}:
            continue
        evaluated = ob.evaluated_get(depsgraph)
        surface = evaluated.to_mesh()
        points.extend(evaluated.matrix_world @ v.co for v in surface.vertices)
        evaluated.to_mesh_clear()
    minimum = Vector(tuple(min(p[i] for p in points) for i in range(3)))
    maximum = Vector(tuple(max(p[i] for p in points) for i in range(3)))
    if abs(minimum.z) > 1e-6:
        raise RuntimeError(f'Health phone contact plane is invalid: {minimum.z}')
    root['physical_size_m'] = list(maximum - minimum)
    root.location = location
    root.rotation_euler.z = yaw
    bpy.context.view_layer.update()
    return root
