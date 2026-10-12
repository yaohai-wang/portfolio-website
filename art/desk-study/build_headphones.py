"""Editable sage/silver headphones laid flat, with their headband raised behind.

``build(location=(1.10, .68, 1.654), yaw=0)`` creates geometry only.  Local -Y
is the front of the shelf; the earcups face upward and the headband is at +Y.
The passed Z is the contact plane, not the centre of the object.  No lights,
cameras, files, render settings, existing objects or interaction code are changed.
"""

import math

import bpy
from mathutils import Vector

from desk_kit import mat, cylinder, rod, tube


PREFIX = 'Headphones | '


def _material(name, color, roughness, metallic=0, fabric=False):
    material = mat(PREFIX + name, color, rough=roughness, metal=metallic)
    shader = material.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Specular IOR Level'].default_value = .32
    if fabric:
        shader.inputs['Sheen Weight'].default_value = .26
        nodes, links = material.node_tree.nodes, material.node_tree.links
        # Crossed woven threads stay visible in close views without image maps.
        tex = nodes.new('ShaderNodeTexCoord')
        waves = []
        for direction in ['X', 'Y']:
            wave = nodes.new('ShaderNodeTexWave')
            wave.wave_type = 'BANDS'
            wave.bands_direction = direction
            wave.inputs['Scale'].default_value = 580
            wave.inputs['Distortion'].default_value = .32
            links.new(tex.outputs['Object'], wave.inputs['Vector'])
            waves.append(wave)
        multiply = nodes.new('ShaderNodeMath')
        multiply.operation = 'MULTIPLY'
        for i, wave in enumerate(waves):
            links.new(wave.outputs['Fac'], multiply.inputs[i])
        bump = nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = .24
        bump.inputs['Distance'].default_value = .00024
        links.new(multiply.outputs[0], bump.inputs['Height'])
        links.new(bump.outputs['Normal'], shader.inputs['Normal'])
    return material


def build(location=(1.10, .68, 1.654), yaw=0.0):
    """Return a tagged root; yaw is radians and location is the shelf contact."""
    root = bpy.data.objects.new(PREFIX + 'music player · reserved', None)
    bpy.context.collection.objects.link(root)
    root.empty_display_type = 'PLAIN_AXES'
    root.empty_display_size = .04
    root['desk_prop'] = 'headphones'
    root['future_module'] = 'music-player'
    root['interaction_state'] = 'reserved'
    root['geometry_revision'] = 'sage-flat-v2-surface-bounds'
    root['pose'] = 'Flat earcups in front; softly raised headband behind'

    sage = _material('satin sage aluminium', (.48, .56, .51), .33, .66)
    sage_edge = _material('polished shell edge', (.59, .66, .61), .26, .72)
    rubber = _material('sage silicone headband', (.39, .46, .40), .70)
    fabric = _material('pale woven cushion fabric', (.43, .49, .43), .86,
                       fabric=True)
    mesh_fabric = _material('fine headband canopy mesh', (.49, .55, .48), .88,
                            fabric=True)
    steel = _material('satin stainless telescopic arms', (.59, .64, .60), .24, .90)
    dark = _material('dark green seams and acoustic ports', (.044, .057, .046), .77)
    controls = _material('machined sage controls', (.33, .41, .35), .37, .75)

    def own(ob):
        # All object transforms are root-local and remain editable as a group.
        ob.parent = root
        ob['desk_prop'] = 'headphones'
        ob['future_module'] = 'music-player'
        return ob

    def mesh(name, vertices, faces, material, smooth=True):
        data = bpy.data.meshes.new(PREFIX + name + ' mesh')
        data.from_pydata(vertices, [], faces)
        data.update()
        ob = bpy.data.objects.new(PREFIX + name, data)
        bpy.context.collection.objects.link(ob)
        ob.data.materials.append(material)
        for polygon in data.polygons:
            polygon.use_smooth = smooth
        return own(ob)

    def polyline(name, points, radius, material, cyclic=False):
        data = bpy.data.curves.new(PREFIX + name, 'CURVE')
        data.dimensions = '3D'
        data.bevel_depth = radius
        data.bevel_resolution = 3
        spline = data.splines.new('POLY')
        spline.points.add(len(points) - 1)
        for point, co in zip(spline.points, points):
            point.co = (*co, 1)
        spline.use_cyclic_u = cyclic
        ob = bpy.data.objects.new(PREFIX + name, data)
        bpy.context.collection.objects.link(ob)
        ob.data.materials.append(material)
        return own(ob)

    # A superellipse gives the broad, almost rectangular oval of the reference.
    # A lofted edge profile produces a shallow pressed-metal dome rather than a
    # box with a huge bevel or a spherical earcup.
    samples = 80

    def oval(angle, half_x, half_y):
        cosine, sine = math.cos(angle), math.sin(angle)
        exponent = 2 / 3.25
        return (math.copysign(abs(cosine) ** exponent, cosine) * half_x,
                math.copysign(abs(sine) ** exponent, sine) * half_y)

    for side, sign in [('left', -1), ('right', 1)]:
        cx, cy = sign * .061, -.045
        rotation = sign * math.radians(11)
        cosine, sine = math.cos(rotation), math.sin(rotation)

        def cup_point(x, y, z):
            return (cx + cosine * x - sine * y,
                    cy + sine * x + cosine * y, z)

        def loft(name, half_x, half_y, profile, material):
            vertices = []
            for z, scale in profile:
                for i in range(samples):
                    x, y = oval(math.tau * i / samples, half_x * scale,
                                half_y * scale)
                    vertices.append(cup_point(x, y, z))
            faces = []
            for j in range(len(profile) - 1):
                for i in range(samples):
                    ni = (i + 1) % samples
                    faces.append((j * samples + i, j * samples + ni,
                                  (j + 1) * samples + ni, (j + 1) * samples + i))
            faces.append(tuple(reversed(range(samples))))
            faces.append(tuple((len(profile) - 1) * samples + i
                               for i in range(samples)))
            return mesh(side + ' ' + name, vertices, faces, material)

        loft('soft ear cushion', .048, .060,
             [(0, .80), (.0015, .91), (.005, 1), (.012, 1), (.015, .94)], fabric)
        loft('cushion seating ring', .050, .061,
             [(.0132, .96), (.0148, 1), (.0165, .99)], dark)
        loft('aluminium earcup', .052, .064,
             [(.0152, .91), (.017, .98), (.022, 1), (.030, .994),
              (.036, .95), (.041, .81), (.043, .48), (.0432, .05)], sage)

        for suffix, z, scale, radius, material in [
            ('fine shell seam', .0180, .989, .00045, sage_edge),
            ('cushion welt', .003, .96, .00048, fabric),
        ]:
            points = []
            for i in range(samples):
                x, y = oval(math.tau * i / samples, .052 * scale, .064 * scale)
                points.append(cup_point(x, y, z))
            polyline(side + ' ' + suffix, points, radius, material, cyclic=True)

        # Small front-edge acoustic ports are actual recessed dark geometry.
        for index in range(3):
            a = cup_point(-.008 + index * .008, -.0632, .023)
            port = own(cylinder(PREFIX + side + ' acoustic port ' + str(index + 1),
                                a, .00105, .0006, dark,
                                rot=(math.pi / 2, 0, rotation), vertices=20))
        if sign == 1:
            # The charging socket and flush crown are deliberately understated.
            socket_points = [cup_point(x, -.0637, .0215)
                             for x in [-.004, -.002, 0, .002, .004]]
            polyline('right USB-C recess', socket_points, .0011, dark)
            crown_loc = cup_point(.037, .053, .039)
            own(cylinder(PREFIX + 'digital crown rim', crown_loc, .0042, .003,
                         steel, vertices=48))
            own(cylinder(PREFIX + 'digital crown face',
                         (crown_loc[0], crown_loc[1], crown_loc[2] + .0017),
                         .0035, .0007, controls, vertices=48))
            for i in range(24):
                angle = math.tau * i / 24
                a = (crown_loc[0] + .0040 * math.cos(angle),
                     crown_loc[1] + .0040 * math.sin(angle), crown_loc[2] - .001)
                b = (a[0], a[1], crown_loc[2] + .001)
                own(rod(PREFIX + 'crown knurl %02d' % i, a, b, .00017, controls))
            p = cup_point(.020, .0585, .033)
            polyline('noise control capsule',
                     [(p[0] - .003, p[1], p[2]), (p[0] + .003, p[1], p[2])],
                     .0017, controls)

        # Stems rise from the rear corners, then telescope into the headband.
        join = cup_point(sign * .038, .048, .029)
        elbow = (sign * .106, .031, .047)
        band_start = (sign * .106, .038, .057)
        own(rod(PREFIX + side + ' steel swivel', join, elbow, .0032, steel))
        own(rod(PREFIX + side + ' telescoping stem', elbow, band_start, .0027, steel))
        own(tube(PREFIX + side + ' soft stem sleeve',
                 [elbow, (sign * .106, .035, .052), band_start], .0042, rubber))
        own(cylinder(PREFIX + side + ' swivel pin', join, .0041, .0035, steel,
                     rot=(0, math.pi / 2, 0), vertices=40))

    def band_point(theta, across, z_offset=0):
        # across runs from inner to outer edge of a 22 mm wide canopy.
        x = (.106 + across) * math.cos(theta)
        y = .038 + (.059 + across) * math.sin(theta)
        z = .057 + .024 * math.sin(theta) + z_offset
        return (x, y, z)

    # A wide shallow U-shaped fabric canopy, with rounded silicone border rails.
    steps, width_steps = 72, 8
    vertices = []
    for lower in [False, True]:
        for i in range(steps + 1):
            theta = math.pi * i / steps
            for j in range(width_steps + 1):
                across = -.0105 + .021 * j / width_steps
                # Concave fabric sags slightly between the two edge rails.
                sag = -.0024 * (1 - (across / .0105) ** 2)
                vertices.append(band_point(theta, across, sag - (.0018 if lower else 0)))
    faces = []
    layer_size = (steps + 1) * (width_steps + 1)
    stride = width_steps + 1
    for layer in range(2):
        base = layer * layer_size
        for i in range(steps):
            for j in range(width_steps):
                a = base + i * stride + j
                face = (a, a + 1, a + stride + 1, a + stride)
                faces.append(tuple(reversed(face)) if layer else face)
    for i in range(steps):
        for j in [0, width_steps]:
            a, b = i * stride + j, (i + 1) * stride + j
            faces.append((a, b, b + layer_size, a + layer_size))
    for i in [0, steps]:
        for j in range(width_steps):
            a = i * stride + j
            faces.append((a, a + layer_size, a + layer_size + 1, a + 1))
    mesh('wide woven headband canopy', vertices, faces, mesh_fabric)

    for across, name in [(-.011, 'inner'), (.011, 'outer')]:
        points = [band_point(math.pi * i / steps, across) for i in range(steps + 1)]
        polyline(name + ' silicone headband rail', points, .0031, rubber)
    for index in range(1, 42):
        theta = math.pi * index / 42
        points = [band_point(theta, across,
                             -.0024 * (1 - (across / .0105) ** 2) + .00012)
                  for across in [-.0095, -.006, 0, .006, .0095]]
        polyline('headband transverse weave %02d' % index, points, .00013, fabric)

    # Normalize once in local coordinates: width ~25 cm and precise contact Z.
    # This includes evaluated curve radii, so no rounded detail dips below shelf.
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    points = []
    for ob in root.children:
        evaluated = ob.evaluated_get(depsgraph)
        if ob.type in {'MESH', 'CURVE'}:
            # Fresh Curve bounding boxes can use a radius-one placeholder until
            # converted. Read the evaluated surface for a reliable contact plane.
            surface = evaluated.to_mesh()
            points.extend(evaluated.matrix_world @ vertex.co for vertex in surface.vertices)
            evaluated.to_mesh_clear()
    minimum = Vector(tuple(min(p[i] for p in points) for i in range(3)))
    maximum = Vector(tuple(max(p[i] for p in points) for i in range(3)))
    # Fail loudly if a stale/evaluation-placeholder bound ever re-enters this
    # path: silently normalizing it would turn the headphones into a tiny dot.
    raw_size = maximum - minimum
    if not (.20 < raw_size.x < .30 and .18 < raw_size.y < .28
            and .06 < raw_size.z < .12 and abs(minimum.z) < .001):
        raise RuntimeError('Headphones surface bounds are invalid: '
                           f'min={tuple(minimum)}, max={tuple(maximum)}')
    scale = .25 / (maximum.x - minimum.x)
    center_x, center_y = (maximum.x + minimum.x) / 2, (maximum.y + minimum.y) / 2
    for ob in root.children:
        ob.location = (ob.location - Vector((center_x, center_y, minimum.z))) * scale
        ob.scale *= scale
    root['physical_size_m'] = [float(.25), float((maximum.y - minimum.y) * scale),
                               float((maximum.z - minimum.z) * scale)]
    root['local_contact_z'] = 0.0
    root.location = location
    root.rotation_euler.z = yaw
    bpy.context.view_layer.update()
    return root
