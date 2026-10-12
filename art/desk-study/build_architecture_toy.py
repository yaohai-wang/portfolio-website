"""Editable wooden architecture study for the complete desk scene.

Usage inside Blender: ``root = build(location=(-.76, -.26, .7895), yaw=0.0)``.
Dimensions are metres; local front is -Y.  The base starts exactly at local Z=0.
All components are children of the returned root and can be moved as one prop.
Small blocks are batched by component/material, retaining their individual
geometry in Edit Mode rather than creating thousands of Blender objects.
"""

import math
import random

import bpy
from mathutils import Vector


PREFIX = "Architecture toy | "


def _material(name, color, roughness=.48, grain=False, metallic=0.0):
    name = PREFIX + name
    existing = bpy.data.materials.get(name)
    if existing:
        return existing
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    material.diffuse_color = (*color, 1.0)
    nt = material.node_tree
    principled = nt.nodes.get("Principled BSDF")
    principled.inputs["Base Color"].default_value = (*color, 1.0)
    principled.inputs["Roughness"].default_value = roughness
    principled.inputs["Metallic"].default_value = metallic
    if grain:
        coordinates = nt.nodes.new("ShaderNodeTexCoord")
        scaling = nt.nodes.new("ShaderNodeVectorMath")
        scaling.operation = "MULTIPLY"
        scaling.inputs[1].default_value = (16.0, 16.0, 1.3)
        noise = nt.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 6.0
        noise.inputs["Detail"].default_value = 2.0
        noise.inputs["Roughness"].default_value = .65
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].position = .16
        ramp.color_ramp.elements[0].color = tuple(c * .84 for c in color) + (1.0,)
        ramp.color_ramp.elements[1].position = .84
        ramp.color_ramp.elements[1].color = tuple(min(c * 1.09, 1) for c in color) + (1.0,)
        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = .12
        bump.inputs["Distance"].default_value = .000045
        nt.links.new(coordinates.outputs["Generated"], scaling.inputs[0])
        nt.links.new(scaling.outputs["Vector"], noise.inputs["Vector"])
        nt.links.new(noise.outputs["Fac"], ramp.inputs[0])
        nt.links.new(ramp.outputs["Color"], principled.inputs["Base Color"])
        nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], principled.inputs["Normal"])
    return material


class _Blocks:
    """A component consists of disconnected, editable bevelled block meshes."""

    def __init__(self, root):
        self.root = root
        self.groups = {}

    def box(self, section, center, size, material, rotation=None):
        key = (section, material.name)
        vertices, faces = self.groups.setdefault(key, ([], []))
        start = len(vertices)
        c = Vector(center)
        half = Vector(size) * .5
        corners = [(-1, -1, -1), (1, -1, -1), (1, 1, -1), (-1, 1, -1),
                   (-1, -1, 1), (1, -1, 1), (1, 1, 1), (-1, 1, 1)]
        for corner in corners:
            p = Vector(tuple(corner[i] * half[i] for i in range(3)))
            if rotation is not None:
                p = rotation @ p
            vertices.append(tuple(c + p))
        faces.extend(tuple(start + index for index in face) for face in
                     [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4),
                      (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])

    def beam(self, section, start, end, width, depth, material):
        start, end = Vector(start), Vector(end)
        direction = end - start
        self.box(section, (start + end) * .5,
                 (width, depth, direction.length), material,
                 direction.to_track_quat("Z", "Y").to_matrix())

    def finish(self):
        for (section, material_name), (vertices, faces) in self.groups.items():
            name = PREFIX + section + " | " + material_name.replace(PREFIX, "")
            mesh = bpy.data.meshes.new(name + " mesh")
            mesh.from_pydata(vertices, [], faces)
            mesh.update()
            obj = bpy.data.objects.new(name, mesh)
            bpy.context.collection.objects.link(obj)
            obj.parent = self.root
            obj.data.materials.append(bpy.data.materials[material_name])
            obj["desk_prop"] = "architecture-toy"
            obj["future_module"] = "ai-product"
            obj["component"] = section
            bevel = obj.modifiers.new("Tiny eased block edges", "BEVEL")
            bevel.width = .00016 if "glass" not in section.lower() else .000055
            bevel.segments = 2
            bevel.affect = "EDGES"
            bevel.use_clamp_overlap = True
            obj.modifiers.new("Weighted timber normals", "WEIGHTED_NORMAL")


def build(location=(-.76, -.26, .7895), yaw=0.0):
    """Build the reserved AI-product architectural toy; return its root Empty.

    No operators change the camera, selection, scene lighting, or saved file.
    The model is 0.27 m wide, 0.20 m deep and approximately 0.21 m tall.
    ``yaw`` is in radians.  No actual interaction is added.
    """
    root = bpy.data.objects.new(PREFIX + "root", None)
    bpy.context.collection.objects.link(root)
    root.empty_display_type = "PLAIN_AXES"
    root.empty_display_size = .04
    root.location = location
    root.rotation_euler[2] = yaw
    root["desk_prop"] = "architecture-toy"
    root["future_module"] = "ai-product"
    root["interaction_state"] = "reserved"
    root["reference"] = "User reference 4: wooden pixel architectural model"
    root["local_front"] = "-Y"
    root["nominal_dimensions_m"] = [.27, .20, .21]

    woods = [
        _material("pale maple", (.67, .40, .21), grain=True),
        _material("honey maple", (.59, .32, .145), grain=True),
        _material("light end grain", (.76, .50, .29), grain=True),
        _material("cream timber", (.81, .60, .38), grain=True),
    ]
    structural = woods[1]
    dark = _material("recessed walnut", (.145, .075, .035), grain=True)
    glass = _material("warm architectural glass", (.20, .155, .105), .19, metallic=.22)
    glass.node_tree.nodes.get("Principled BSDF").inputs["Transmission Weight"].default_value = .16
    foliage = _material("ivory tree blocks", (.85, .75, .57), grain=True)
    moss = _material("olive landscaping", (.28, .31, .14), .78)
    clothes = _material("linen figurines", (.79, .72, .59), .67)
    trousers = _material("charcoal figurines", (.115, .12, .115), .62)
    rng = random.Random(1414)
    blocks = _Blocks(root)

    # A continuous underside establishes exact desk contact; jointed perimeter
    # courses and pavers create the characteristic wooden construction plate.
    blocks.box("solid plinth", (0, 0, .0077), (.2696, .1996, .0154), woods[1])
    for course in range(2):
        z = .004 + course * .008
        for ix in range(18):
            x = -.135 + (ix + .5) * .015
            for y in [-.096, .096]:
                blocks.box("base brick courses", (x, y, z),
                           (.01475, .008, .0078), rng.choice(woods[:3]))
        for iy in range(11):
            y = -.088 + (iy + .5) * .016
            for x in [-.131, .131]:
                blocks.box("base brick courses", (x, y, z),
                           (.008, .01575, .0078), rng.choice(woods[:3]))
    for ix in range(18):
        for iy in range(14):
            blocks.box("square site paving",
                       (-.135 + (ix + .5) * .015, -.1 + (iy + .5) * (.2 / 14), .018),
                       (.0148, .2 / 14 - .0002, .004), rng.choice(woods[:3]))
    blocks.box("raised building podium", (0, .005, .023), (.172, .143, .006), woods[2])
    for iy in range(3):
        # Stepped approach is centred on the glazed entrance.
        blocks.box("entry steps", (.015, -.072 - iy * .008, .021 + (2 - iy) * .001),
                   (.064, .008, .002 + (2 - iy) * .002), woods[2])

    # Ground-level glazing is set behind structural columns, keeping the model
    # visibly hollow under its upper wooden volume.
    blocks.box("ground floor glass", (-.006, -.047, .049), (.128, .0015, .045), glass)
    blocks.box("ground floor glass", (.068, .007, .049), (.0015, .105, .045), glass)
    blocks.box("interior back wall", (0, .05, .053), (.142, .004, .054), dark)
    blocks.box("interior core", (-.038, .021, .049), (.025, .041, .046), woods[0])
    for z in [.0275, .0755, .1205]:
        blocks.box("timber floor plates", (0, .001, z), (.152, .119, .004), woods[0])
    for x in [-.071, -.034, .009, .071]:
        blocks.box("ground columns", (x, -.055, .05), (.005, .006, .048), structural)
    for y in [-.018, .021, .056]:
        blocks.box("ground columns", (.072, y, .05), (.005, .005, .048), structural)
    for x in [-.058, -.046, -.025, -.009, .022, .036, .052]:
        blocks.box("ground window mullions", (x, -.0481, .049), (.0013, .0014, .044), dark)
    for y in [-.033, -.007, .018, .043]:
        blocks.box("ground window mullions", (.0692, y, .049), (.0013, .0015, .044), structural)
    blocks.box("door transom", (.025, -.049, .065), (.036, .002, .0015), structural)
    blocks.box("door handle", (.036, -.0506, .045), (.0008, .0012, .009), woods[3])

    # Voxel wall cells follow the gable silhouette. Two real openings expose
    # inset glazing, with delicate slats in the wide studio window.
    cell = .008
    front_y = -.055
    for ix in range(18):
        x = (ix - 8.5) * cell
        for iz in range(16):
            z = .08 + iz * cell
            roofline = .206 - abs(x) * (.05 / .072)
            if z + cell * .5 > roofline:
                continue
            studio = -.040 <= x <= .024 and .084 <= z <= .108
            attic = -.056 <= x <= -.040 and .132 <= z <= .148
            if studio or attic:
                continue
            blocks.box("pixel front gable", (x, front_y, z),
                       (.0078, .0078, .0078), rng.choice(woods[:3]))
    blocks.box("studio window glass", (-.008, -.052, .096), (.071, .0015, .031), glass)
    blocks.box("studio sill", (-.008, -.0593, .0785), (.080, .010, .003), woods[2])
    for index in range(15):
        blocks.box("studio fine window fins", (-.042 + index * .0048, -.0597, .096),
                   (.0016, .0045, .033), structural)
    blocks.box("attic window glass", (-.048, -.052, .14), (.021, .002, .024), dark)
    blocks.box("attic cross frame", (-.048, -.059, .14), (.002, .003, .025), structural)
    blocks.box("attic cross frame", (-.048, -.059, .139), (.025, .003, .002), structural)

    # The left flank is a solid wooden volume; the right flank is an open
    # balcony and colonnade, as in the supplied architectural toy reference.
    for iy in range(14):
        y = -.052 + (iy + .5) * .008
        for iz in range(10):
            z = .080 + iz * .008
            blocks.box("left voxel wall", (-.072, y, z),
                       (.0078, .0078, .0078), rng.choice(woods[:3]))
    for ix in range(18):
        x = (ix - 8.5) * .008
        for iz in range(10):
            blocks.box("rear voxel wall", (x, .057, .080 + iz * .008),
                       (.0078, .0078, .0078), rng.choice(woods[:3]))
    blocks.box("balcony interior glass", (.042, .006, .098), (.0017, .101, .035), glass)
    blocks.box("balcony inner floor", (.057, .004, .0785), (.033, .112, .003), woods[2])
    blocks.box("balcony glass balustrade", (.0795, .004, .086), (.001, .110, .015), glass)
    blocks.box("balcony handrail", (.081, .004, .094), (.002, .114, .002), woods[2])
    for y in [-.047, -.025, -.003, .019, .041, .055]:
        blocks.box("balcony rail posts", (.0805, y, .086), (.0017, .0016, .017), structural)
    for y in [-.049, -.033, -.017, -.001, .015, .031, .047, .059]:
        blocks.box("upper open colonnade", (.073, y, .14), (.004, .004, .036), structural)
        blocks.box("upper inner window fins", (.058, y, .141), (.002, .002, .034), woods[0])
    blocks.box("upper glass gallery", (.057, .005, .14), (.001, .104, .033), glass)
    blocks.box("upper eave beam", (.075, .004, .159), (.006, .121, .005), woods[0])

    # Half of the roof is stepped solid blockwork. The other half exposes a
    # sequence of slender timber rafters with three continuous purlins.
    for step in range(10):
        x = -.076 + (step + .5) * .008
        z = .159 + (step + .5) * .005
        for iy in range(16):
            y = -.063 + (iy + .5) * .008
            blocks.box("solid stepped roof", (x, y, z), (.0078, .0078, .0048),
                       rng.choice(woods[:3]))
    for iy in range(16):
        y = -.060 + iy * .008
        blocks.beam("exposed roof rafters", (.002, y, .207), (.079, y, .159),
                    .0026, .0026, woods[1 if iy % 3 else 0])
    for ratio in [.02, .48, .98]:
        x = .002 + .077 * ratio
        z = .207 - .048 * ratio
        blocks.box("roof purlins", (x, .0005, z), (.0034, .129, .0034), woods[0])
    blocks.box("roof ridge", (.001, .0005, .2078), (.0048, .131, .0044), woods[2])

    # Two small, ivory pixel trees, built as genuine wood blocks.
    for tree_index, (tx, ty, crown_z) in enumerate([(-.109, -.026, .082), (.107, .045, .080)]):
        section = "pixel tree %d" % (tree_index + 1)
        blocks.box(section + " planter", (tx, ty, .022), (.027, .027, .004), moss)
        blocks.box(section + " trunk", (tx, ty, .041), (.005, .005, .038), dark)
        for dx, dy in [(-.006, 0), (.006, .003), (0, -.006)]:
            blocks.beam(section + " branches", (tx, ty, .048),
                        (tx + dx, ty + dy, crown_z - .009), .003, .003, structural)
        for iz, extent in enumerate([1, 2, 1, 0]):
            for ix in range(-extent, extent + 1):
                for iy in range(-extent, extent + 1):
                    if abs(ix) + abs(iy) > extent + (1 if iz == 1 else 0):
                        continue
                    blocks.box(section + " crown", (tx + ix * .007, ty + iy * .007,
                                                       crown_z + (iz - 1) * .007),
                               (.00685, .00685, .00685), foliage)
    for x, y, width in [(-.05, -.079, .027), (.089, -.015, .015), (-.105, .039, .025)]:
        blocks.box("landscaping blocks", (x, y, .022), (width, .010, .004), moss)
        blocks.box("landscaping blocks", (x + .003, y + .001, .025), (width * .45, .008, .003), moss)

    # Four quiet scale figures are enough to suggest a miniature community.
    for index, (x, y, yaw_person) in enumerate([(-.086, -.069, -.2), (.021, -.083, .25),
                                               (.104, -.050, -.45), (.102, .078, .1)]):
        section = "miniature figure %02d" % (index + 1)
        skin = woods[2]
        # Faces intentionally stay abstract; each person is only 22 mm high.
        z_floor = .0201
        for dx in [-.0017, .0017]:
            blocks.box(section, (x + dx, y, z_floor + .0045), (.0027, .0034, .009),
                       trousers if index != 2 else structural)
        blocks.box(section, (x, y, z_floor + .012), (.0067, .0042, .0078),
                   clothes if index != 2 else woods[1])
        for dx in [-.0043, .0043]:
            blocks.box(section, (x + dx, y, z_floor + .0112), (.002, .0031, .0073), clothes)
        blocks.box(section, (x, y, z_floor + .0187), (.0045, .0046, .0052), skin)
        blocks.box(section, (x, y + .00035, z_floor + .021), (.0046, .0046, .0012),
                   dark if index % 2 == 0 else structural)

    blocks.finish()
    root["mesh_object_count"] = len(root.children)
    return root
