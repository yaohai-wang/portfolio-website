"""Bent aluminium memo board replacing the laptop, with the supplied artwork.

The original JPEG is packed byte-for-byte. A projective UV grid selects its
board face, so the photographed room is not pasted onto the model and there is
no second baked perspective. All physical components remain editable.
"""
import math
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

from desk_kit import box, cylinder, mat

HERE = Path(__file__).resolve().parent
SOURCE = HERE / 'references/portfolio-board-kai-wang-reference.jpg'
WIDTH, HEIGHT = .430, .510
PITCH = math.radians(-10)
# Original image pixels, ordered top-left, top-right, bottom-right, bottom-left.
# These select only the supplied board; the original file is never resampled.
ART_QUAD = ((124, 228), (1011, 277), (968, 1340), (25, 1223))


def _homography(quad):
    """Unit-square -> image-pixel homography, solved with partial pivoting."""
    rows = []
    for (u, v), (x, y) in zip(((0, 0), (1, 0), (1, 1), (0, 1)), quad):
        rows.extend(([u, v, 1, 0, 0, 0, -x*u, -x*v, x],
                     [0, 0, 0, u, v, 1, -y*u, -y*v, y]))
    for col in range(8):
        pivot = max(range(col, 8), key=lambda i: abs(rows[i][col]))
        rows[col], rows[pivot] = rows[pivot], rows[col]
        divisor = rows[col][col]
        rows[col] = [value/divisor for value in rows[col]]
        for row in range(8):
            if row == col:
                continue
            factor = rows[row][col]
            rows[row] = [a-factor*b for a, b in zip(rows[row], rows[col])]
    return [row[8] for row in rows]


def build(location=(-.835, .320, .7895), yaw=0.0):
    previous = set(bpy.data.objects)
    silver = mat('Portfolio board | brushed silver aluminium', (.48, .52, .55), .37, .82)
    edge = mat('Portfolio board | polished silver edge', (.62, .66, .68), .25, .91)
    rubber = mat('Portfolio board | silicone contact feet', (.022, .026, .028), .83)
    # Fine brushing catches grazing light without obscuring the printed artwork.
    nodes, links = silver.node_tree.nodes, silver.node_tree.links
    noise = nodes.new('ShaderNodeTexNoise'); noise.inputs['Scale'].default_value = 145
    coordinate = nodes.new('ShaderNodeTexCoord')
    stretch = nodes.new('ShaderNodeVectorMath'); stretch.operation = 'MULTIPLY'
    stretch.inputs[1].default_value = (1, 2, 120)
    links.new(coordinate.outputs['Generated'], stretch.inputs[0])
    links.new(stretch.outputs['Vector'], noise.inputs['Vector'])
    bump = nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = .10
    bump.inputs['Distance'].default_value = .000035
    links.new(noise.outputs['Fac'], bump.inputs['Height'])
    links.new(bump.outputs['Normal'], nodes.get('Principled BSDF').inputs['Normal'])

    frame = bpy.data.objects.new('Portfolio board | inclined face frame', None)
    bpy.context.collection.objects.link(frame)
    frame.location = (0, 0, .009)
    frame.rotation_euler.x = PITCH
    def face_box(name, loc, dimensions, material, bevel):
        obj = box('Portfolio board | ' + name, loc, dimensions, material, bevel)
        obj.parent = frame
        return obj
    face_box('rounded aluminium panel', (0, 0, HEIGHT/2), (WIDTH, .004, HEIGHT), silver, .008)
    face_box('bright outer edge', (0, -.0012, HEIGHT/2), (WIDTH-.001, .002, HEIGHT-.001), edge, .007)
    face_box('thin paper backing', (0, -.0033, HEIGHT/2), (WIDTH-.013, .001, HEIGHT-.013),
             mat('Portfolio board | printed paper edge', (.76, .74, .67), .83), .005)

    material = mat('Portfolio board | user supplied printed portfolio', (.8, .8, .8), .86)
    shader = material.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Specular IOR Level'].default_value = .17
    image = bpy.data.images.load(str(SOURCE), check_existing=True)
    image.name = 'Portfolio board | original user artwork (unchanged)'
    image.pack()
    texture = material.node_tree.nodes.new('ShaderNodeTexImage')
    texture.image = image
    texture.interpolation = 'Linear'
    material.node_tree.links.new(texture.outputs['Color'], shader.inputs['Base Color'])
    # A physical paper surface, deliberately no monitor emission.
    h = _homography(ART_QUAD)
    vertices, faces, uvs = [], [], []
    subdivisions = 48
    width, height = WIDTH-.014, HEIGHT-.014
    for row in range(subdivisions+1):
        v = row/subdivisions
        for col in range(subdivisions+1):
            u = col/subdivisions
            vertices.append(((u-.5)*width, -.00386, .007+(1-v)*height))
            denominator = h[6]*u+h[7]*v+1
            px = (h[0]*u+h[1]*v+h[2])/denominator
            py = (h[3]*u+h[4]*v+h[5])/denominator
            uvs.append((px/image.size[0], 1-py/image.size[1]))
    for row in range(subdivisions):
        for col in range(subdivisions):
            a = row*(subdivisions+1)+col
            faces.append((a, a+subdivisions+1, a+subdivisions+2, a+1))
    mesh = bpy.data.meshes.new('Portfolio board | projective artwork mesh')
    mesh.from_pydata(vertices, [], faces); mesh.update()
    uv = mesh.uv_layers.new(name='Original reference board homography')
    for loop in mesh.loops:
        uv.data[loop.index].uv = uvs[loop.vertex_index]
    artwork = bpy.data.objects.new('Portfolio board | supplied graphic face', mesh)
    bpy.context.collection.objects.link(artwork)
    artwork.parent = frame
    artwork.data.materials.append(material)
    artwork['desk_semantic'] = 'portfolio-art'
    artwork['artwork_source'] = str(SOURCE.relative_to(HERE))
    artwork['artwork_processing'] = 'Unchanged source bytes, projective UV selection of board face'
    artwork['source_quad_pixels'] = [value for point in ART_QUAD for value in point]

    # Low L-shaped return, rolled lower edge and four soft feet like reference 2.
    box('Portfolio board | folded rear desktop return', (0, .050, .0053),
        (WIDTH-.002, .112, .003), silver, .0014)
    cylinder('Portfolio board | continuous lower bend', (0, .0005, .007),
             .0044, WIDTH-.012, silver, (0, math.pi/2, 0), 64)
    for x in (-.17, .17):
        for y in (.015, .089):
            box('Portfolio board | soft anti-slip foot', (x, y, .0019),
                (.027, .020, .0038), rubber, .0017)
    # Actual small magnets sit over the matching illustrated magnets.
    magnet_materials = (
        mat('Portfolio board | brass magnet', (.63, .34, .067), .29, .77),
        mat('Portfolio board | coral magnet', (.58, .025, .025), .32, .2),
        mat('Portfolio board | silver magnet', (.55, .59, .62), .26, .85))
    for index, (u, v, radius, material) in enumerate((
            (.112, .025, .0076, magnet_materials[0]),
            (.417, .033, .0061, magnet_materials[1]),
            (.899, .052, .0091, magnet_materials[2]),
            (.256, .974, .0104, magnet_materials[0]))):
        obj = cylinder(f'Portfolio board | round magnetic pin {index+1}',
                       ((u-.5)*width, -.0061, .007+(1-v)*height), radius, .0043,
                       material, (math.pi/2, 0, 0), 64)
        obj.parent = frame

    created = set(bpy.data.objects)-previous
    collection = bpy.data.collections.new('10 Portfolio memo board')
    bpy.context.scene.collection.children.link(collection)
    root = bpy.data.objects.new('Portfolio board | former laptop placement', None)
    collection.objects.link(root)
    for obj in created:
        for old in list(obj.users_collection):
            old.objects.unlink(obj)
        collection.objects.link(obj)
        if obj.parent is None:
            obj.parent = root
            obj.matrix_parent_inverse = Matrix.Identity(4)
        obj['desk_prop'] = 'portfolio-board'
    root.location = location
    root.rotation_euler.z = yaw
    root['desk_prop'] = 'portfolio-board'
    root['interaction_state'] = 'none'
    root['reference_orientation'] = 'Original laptop lid: -10 degree X pitch, 0 degree yaw'
    root['front_axis_local'] = (0, -1, 0)
    return root
