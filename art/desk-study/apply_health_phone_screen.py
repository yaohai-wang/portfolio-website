"""Map the supplied phone UI onto its screen without altering the source JPEG.

Homography is evaluated in the material, retaining straight UI lines on any
rounded display mesh, even when its triangulation uses large polygons.
"""
from pathlib import Path

import bpy

from build_portfolio_board import _homography
from desk_kit import mat

HERE = Path(__file__).resolve().parent
SOURCE = HERE / 'references/health-phone-user-reference.jpg'
# Virtual sharp corners of the display, behind the source phone's round edges.
SCREEN_QUAD = ((237, 112), (720, 105), (882, 1170), (350, 1210))


def apply():
    screen = bpy.data.objects['Health phone | screen surface']
    material = mat('Health phone | luminous pixels from user reference', (.3, .4, .5), .28)
    nt = material.node_tree
    bsdf = nt.nodes.get('Principled BSDF')
    bsdf.inputs['Specular IOR Level'].default_value = .20
    bsdf.inputs['Coat Weight'].default_value = .10
    bsdf.inputs['Coat Roughness'].default_value = .24
    image = bpy.data.images.load(str(SOURCE), check_existing=True)
    image.name = 'Health phone | original user UI (unchanged)'
    image.pack()
    h = _homography(SCREEN_QUAD)

    def math_node(operation, a, b=None):
        node = nt.nodes.new('ShaderNodeMath')
        node.operation = operation
        for index, value in enumerate([a, b] if b is not None else [a]):
            if isinstance(value, (float, int)):
                node.inputs[index].default_value = value
            else:
                nt.links.new(value, node.inputs[index])
        return node.outputs[0]

    uv = nt.nodes.new('ShaderNodeTexCoord')
    separate = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(uv.outputs['UV'], separate.inputs[0])
    u = separate.outputs['X']
    v = math_node('SUBTRACT', 1, separate.outputs['Y'])
    def linear(a, b, c):
        return math_node('ADD', math_node('ADD', math_node('MULTIPLY', a, u),
                                         math_node('MULTIPLY', b, v)), c)
    denominator = linear(h[6], h[7], 1)
    px = math_node('DIVIDE', math_node('DIVIDE', linear(*h[:3]), denominator), image.size[0])
    py = math_node('SUBTRACT', 1, math_node('DIVIDE',
                   math_node('DIVIDE', linear(*h[3:6]), denominator), image.size[1]))
    coordinate = nt.nodes.new('ShaderNodeCombineXYZ')
    nt.links.new(px, coordinate.inputs['X'])
    nt.links.new(py, coordinate.inputs['Y'])
    texture = nt.nodes.new('ShaderNodeTexImage')
    texture.image = image
    texture.interpolation = 'Linear'
    texture.extension = 'EXTEND'
    nt.links.new(coordinate.outputs['Vector'], texture.inputs['Vector'])
    nt.links.new(texture.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(texture.outputs['Color'], bsdf.inputs['Emission Color'])
    bsdf.inputs['Emission Strength'].default_value = .32
    screen.data.materials.clear()
    screen.data.materials.append(material)
    screen['desk_semantic'] = 'health-app-screen'
    screen['screen_art_source'] = 'User phone reference, unchanged static artwork'
    screen['source_quad_pixels'] = [value for point in SCREEN_QUAD for value in point]
    screen['artwork_processing'] = 'Projective UV material, packed original JPEG'
    return screen
