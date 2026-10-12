"""Editable Switch-style Joy-Con grip, lying buttons-up on the desk.

Import and call ``build(location=(.10, -.05, .7975), yaw=-.20)`` from the
complete desk scene. Units are metres. ``location.z`` is the exact supporting
plane and yaw is in radians. No scene is cleared, rendered, saved, or exported.
All geometry belongs to the returned empty; this is a noninteractive prop.
"""

import math

import bpy

from desk_kit import assign, box, cylinder, mat, text


PREFIX = "Switch controller | "


def _rounded_prism(name, center, width, depth, height, radius, material):
    """A rounded XY footprint with small, separately editable rolled edges."""
    radius = min(radius, width / 2, depth / 2)
    outline = []
    for x, y, angle in (
        (width / 2 - radius, depth / 2 - radius, 0),
        (-width / 2 + radius, depth / 2 - radius, 90),
        (-width / 2 + radius, -depth / 2 + radius, 180),
        (width / 2 - radius, -depth / 2 + radius, 270),
    ):
        for step in range(13):
            a = math.radians(angle + step * 90 / 12)
            outline.append((x + radius * math.cos(a), y + radius * math.sin(a)))
    count = len(outline)
    vertices = [(x, y, z) for z in (-height / 2, height / 2) for x, y in outline]
    faces = [tuple(reversed(range(count))), tuple(range(count, count * 2))]
    faces += [(i, (i + 1) % count, (i + 1) % count + count, i + count)
              for i in range(count)]
    mesh = bpy.data.meshes.new(PREFIX + name + " mesh")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    ob = bpy.data.objects.new(PREFIX + name, mesh)
    bpy.context.collection.objects.link(ob)
    ob.location = center
    assign(ob, material)
    bevel = ob.modifiers.new("Moulded rim rounding", "BEVEL")
    bevel.width = min(.0013, height * .22)
    bevel.segments = 4
    ob.modifiers.new("Moulded surface normals", "WEIGHTED_NORMAL")
    for face in mesh.polygons[2:]:
        face.use_smooth = True
    return ob


def _torus(name, center, major_radius, minor_radius, material):
    """Native mesh torus for the tactile rubber rim of each thumb stick."""
    vertices, faces = [], []
    major_steps, minor_steps = 48, 12
    for i in range(major_steps):
        a = i * math.tau / major_steps
        for j in range(minor_steps):
            b = j * math.tau / minor_steps
            r = major_radius + minor_radius * math.cos(b)
            vertices.append((r * math.cos(a), r * math.sin(a), minor_radius * math.sin(b)))
    for i in range(major_steps):
        for j in range(minor_steps):
            faces.append((i * minor_steps + j,
                          ((i + 1) % major_steps) * minor_steps + j,
                          ((i + 1) % major_steps) * minor_steps + (j + 1) % minor_steps,
                          i * minor_steps + (j + 1) % minor_steps))
    mesh = bpy.data.meshes.new(PREFIX + name + " mesh")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    ob = bpy.data.objects.new(PREFIX + name, mesh)
    bpy.context.collection.objects.link(ob)
    ob.location = center
    assign(ob, material)
    for face in mesh.polygons:
        face.use_smooth = True
    return ob


def build(location=(.10, -.05, .7975), yaw=-.20):
    """Build a 205 × 105 × 45 mm static controller and return its root empty.

    Local +Y is the shoulder-button edge, local +Z is the controls side.
    The returned root can be moved or rotated without separating any detail.
    Calling this function does not remove an existing instance.
    """
    root = bpy.data.objects.new(PREFIX + "static desktop prop", None)
    bpy.context.collection.objects.link(root)
    root.empty_display_type = "PLAIN_AXES"
    root.empty_display_size = .04
    root.location = location
    root.rotation_euler.z = yaw
    root["desk_prop"] = "switch-controller"
    root["interaction_state"] = "none"
    root["interactive"] = False
    root["physical_size_m"] = [.205, .105, .045]
    root["support_plane"] = "local z = 0; buttons face +Z"
    root["description"] = "Red and blue Joy-Con grip; decorative desk object"

    cyan = mat(PREFIX + "neon blue moulded polymer", (.025, .55, .70), rough=.36)
    coral = mat(PREFIX + "neon red moulded polymer", (.90, .065, .085), rough=.37)
    cyan_back = mat(PREFIX + "blue rear shell", (.018, .32, .44), rough=.48)
    coral_back = mat(PREFIX + "red rear shell", (.55, .025, .040), rough=.48)
    grip = mat(PREFIX + "graphite grip polymer", (.020, .024, .028), rough=.55)
    inset = mat(PREFIX + "satin black inset", (.009, .012, .016), rough=.44)
    rubber = mat(PREFIX + "thumb stick rubber", (.026, .030, .033), rough=.82)
    button = mat(PREFIX + "charcoal ABS buttons", (.040, .045, .050), rough=.40)
    seam = mat(PREFIX + "fine shell joint", (.012, .015, .020), rough=.68)
    ink = mat(PREFIX + "pale button legends", (.70, .73, .72), rough=.70)
    steel = mat(PREFIX + "rail screws", (.14, .16, .18), rough=.33, metal=.65)

    def attach(ob):
        ob.parent = root
        ob["desk_prop"] = "switch-controller"
        ob["interactive"] = False
        return ob

    def rounded(name, center, width, depth, height, radius, material):
        return attach(_rounded_prism(name, center, width, depth, height, radius, material))

    def block(name, center, size, material, bevel=.0005):
        return attach(box(PREFIX + name, center, size, material, bevel))

    def disk(name, center, radius, depth, material):
        return attach(cylinder(PREFIX + name, center, radius, depth, material))

    def legend(name, value, center, size=.0032):
        ob = text(PREFIX + name, value, center, size, ink, rot=(0, 0, 0))
        ob.data.extrude = .000012
        return attach(ob)

    # A deep bridge and two subtly flared black palms identify the grip holder.
    rounded("central bridge", (0, .002, .017), .126, .074, .027, .014, grip)
    rounded("recessed upper bridge face", (0, .002, .0310), .107, .065, .0018, .008, inset)
    rounded("rear bridge shell", (0, .003, .0050), .115, .067, .0070, .015, grip)
    for side, x in (("left", -.076), ("right", .076)):
        rounded(side + " curved palm support", (x, -.009, .014), .052, .087, .026, .023, grip)
        # Feet have a true planar bottom at z=0, keeping desk contact exact.
        rounded(side + " lower contact pad", (x, -.032, .00075), .025, .021, .0015, .008, rubber)
        rounded(side + " upper contact pad", (x, .028, .00075), .024, .019, .0015, .007, rubber)

    # Long detachable controller shells retain the characteristic red/blue split.
    for side, x, shell, back in (
        ("left blue Joy-Con", -.080, cyan, cyan_back),
        ("right red Joy-Con", .080, coral, coral_back),
    ):
        rounded(side + " rear shell", (x, .0005, .015), .045, .099, .024, .0115, back)
        rounded(side + " continuous seam", (x, .0005, .0234), .045, .099, .0011, .0115, seam)
        rounded(side + " front shell", (x, .0005, .0270), .045, .099, .0070, .0115, shell)
        inner_x = x + (.0240 if x < 0 else -.0240)
        rounded(side + " sliding rail", (inner_x, .001, .019), .0032, .077, .020, .0015, steel)
        rounded(side + " rail locking strip", (inner_x, .001, .030), .0033, .073, .0015, .0012, seam)
        # Shoulder button edge reaches precisely y=+52.5 mm.
        rounded(side + " shoulder L R", (x, .0460, .0290), .034, .013, .008, .005, button)
        rounded(side + " rear trigger ZL ZR", (x, .0440, .0130), .035, .017, .011, .005, grip)
        legend(side + " shoulder legend", "L" if x < 0 else "R", (x, .046, .0332), .0028)
        for y in (-.039, .037):
            disk(side + " rail retaining screw", (inner_x, y, .0311), .0011, .00055, steel)
            block(side + " screw slot", (inner_x, y, .03142), (.0010, .00018, .00006), seam, 0)

    def thumb_stick(name, x, y):
        disk(name + " recessed socket", (x, y, .0307), .0106, .0018, seam)
        disk(name + " pivot base", (x, y, .0322), .0078, .0040, grip)
        disk(name + " moving stem", (x, y, .0362), .0037, .0080, button)
        disk(name + " rubber cap", (x, y, .0416), .0090, .0030, rubber)
        # The curved outside lip is tallest at z=45 mm.
        attach(_torus(name + " tactile cap lip", (x, y, .0436), .0077, .0014, rubber))
        disk(name + " shallow thumb well", (x, y, .0432), .0066, .00055, rubber)
        for i in range(28):
            a = i * math.tau / 28
            ridge = block(name + " rim grip %02d" % i,
                          (x + .00875 * math.cos(a), y + .00875 * math.sin(a), .0418),
                          (.00055, .0008, .0015), button, .00020)
            ridge.rotation_euler.z = a

    thumb_stick("left thumb stick", -.080, .020)
    thumb_stick("right thumb stick", .080, -.021)

    # Joy-Con directional inputs are four separate round buttons, not a D-pad.
    offsets = [(0, .0073), (.0073, 0), (0, -.0073), (-.0073, 0)]
    for i, (dx, dy) in enumerate(offsets):
        x, y = -.080 + dx, -.019 + dy
        disk("direction %d socket" % i, (x, y, .0309), .0040, .0012, seam)
        disk("direction %d button" % i, (x, y, .0323), .00335, .0030, button)
        angle = -i * math.pi / 2
        points = [(-.00125, -.0008), (.00125, -.0008), (0, .0013)]
        verts = [(x + u * math.cos(angle) - v * math.sin(angle),
                  y + u * math.sin(angle) + v * math.cos(angle), .03382) for u, v in points]
        mesh = bpy.data.meshes.new(PREFIX + "direction arrow %d mesh" % i)
        mesh.from_pydata(verts, [], [(0, 1, 2)])
        mesh.update()
        ob = bpy.data.objects.new(PREFIX + "direction arrow %d" % i, mesh)
        bpy.context.collection.objects.link(ob)
        assign(ob, ink)
        attach(ob)

    for label, (dx, dy) in zip(("X", "A", "B", "Y"), offsets):
        x, y = .080 + dx, .021 + dy
        disk(label + " socket", (x, y, .0309), .0041, .0012, seam)
        disk(label + " button", (x, y, .0323), .00345, .0030, button)
        legend(label + " legend", label, (x, y, .03384), .0030)

    # Distinct minus/plus keys, the capture square, and ringed Home key.
    block("minus button", (-.0665, .0352, .0321), (.0070, .00165, .0020), button, .00045)
    block("plus horizontal", (.0665, .0352, .0321), (.0070, .00165, .0020), button, .00045)
    block("plus vertical", (.0665, .0352, .0321), (.00165, .0070, .0020), button, .00045)
    rounded("capture key", (-.0725, -.0364, .0320), .0063, .0063, .0021, .0014, button)
    disk("capture key circle", (-.0725, -.0364, .03315), .0017, .00015, ink)
    disk("capture key centre", (-.0725, -.0364, .03325), .00115, .00015, button)
    disk("home key silver rim", (.0717, -.0374, .0317), .0040, .0018, steel)
    disk("home key", (.0717, -.0374, .0328), .00325, .0017, button)
    # Tiny geometric home mark is independent of fonts and remains editable.
    block("home house", (.0717, -.03755, .0337), (.0028, .0022, .00012), ink, .00010)
    mesh = bpy.data.meshes.new(PREFIX + "home roof mesh")
    mesh.from_pydata([(.0698, -.0368, .03378), (.0736, -.0368, .03378),
                     (.0717, -.0348, .03378)], [], [(0, 1, 2)])
    mesh.update()
    ob = bpy.data.objects.new(PREFIX + "home roof", mesh)
    bpy.context.collection.objects.link(ob)
    assign(ob, ink)
    attach(ob)
    block("home doorway", (.0717, -.0381, .0338), (.0008, .0011, .00008), button, 0)

    # Small physical unlit indicator slots, with no screen, light or interaction.
    for x in (-.0532, .0532):
        for i in range(4):
            block("unlit player indicator", (x, -.012 + i * .0053, .0321),
                  (.0014, .0024, .00035), steel, .00025)
    rounded("grip lower inset", (0, -.020, .0320), .039, .010, .0007, .004, grip)

    bpy.context.view_layer.update()
    return root
