"""Ten unified illustration media for an entire native Blender desk scene.

Usage (always start from the unchanged assembled blend):
    import unified_materials
    unified_materials.apply_style(bpy.context.scene, 'comic')

All materials instance ONE style node group. Diffuse -> Shader to RGB measures
actual shared lights and shadows. World-space paint, paper-space screen patterns,
geometry normals, AO and the final normal-edge ink pass apply equally to original
furniture and appended camera/clock/magazine/spider geometry. No image is baked or
pasted over the render; original screen/cover image texture nodes remain live.
Blender 4.5 Eevee, Standard display transform, 48-64 temporal samples recommended.
"""
import bpy
import math

STYLE_IDS = ('watercolor', 'comic', 'punk', 'mandala', 'pop', 'future',
             'renaissance', 'ink', 'graffiti', 'offset')

# Linear RGB; source props sometimes contain an already-stylized emission graph.
# Restore their physical pigment families before applying the common medium.
RESTORE_COLORS = {
    'Painted crimson resin': (.38, .025, .033, 1),
    'Raised obsidian eye rims': (.012, .016, .022, 1),
    'Curved black web inlay': (.030, .018, .022, 1),
    'Opaque ivory lens inserts': (.66, .68, .60, 1),
    'Bead blasted gunmetal stand': (.023, .030, .036, 1),
    'Soft contact pad': (.005, .008, .012, 1),
    'Clock | illustrated rounded alloy enclosure': (.31, .29, .25, 1),
    'Clock | very thin illustrated metal lip': (.46, .43, .38, 1),
    'Clock | blank dark glass for real DOM content': (.008, .010, .014, 1),
    'Clock | dark seams and feet': (.008, .008, .010, 1),
    'Clock | engraved SNOOZE legend': (.012, .014, .018, 1),
}

PALETTES = {
    'watercolor': dict(ink=(.055,.033,.080,1),paper=(.89,.80,.85,1),edge=.14,saturation=.93),
    'comic': dict(ink=(.014,.019,.030,1),paper=(.96,.87,.66,1),edge=.64,saturation=1.17),
    'punk': dict(ink=(.012,.009,.017,1),paper=(.83,.79,.61,1),edge=.76,saturation=.90),
    'mandala': dict(ink=(.023,.072,.079,1),paper=(.93,.77,.43,1),edge=.42,saturation=1.13),
    'pop': dict(ink=(.012,.023,.055,1),paper=(1,.91,.44,1),edge=.74,saturation=1.45),
    'future': dict(ink=(.010,.019,.047,1),paper=(.46,.67,.73,1),edge=.55,saturation=1.13),
    'renaissance': dict(ink=(.105,.056,.024,1),paper=(.89,.75,.48,1),edge=.43,saturation=.42),
    'ink': dict(ink=(.007,.007,.007,1),paper=(.96,.96,.93,1),edge=.87,saturation=0),
    'graffiti': dict(ink=(.025,.020,.069,1),paper=(.74,.79,.69,1),edge=.49,saturation=1.26),
    'offset': dict(ink=(.022,.085,.085,1),paper=(.89,.76,.49,1),edge=.42,saturation=.89),
}


class Nodes:
    """Small node construction helper; sockets and constants are interchangeable."""
    def __init__(self, tree):
        self.tree = tree
        self.nodes = tree.nodes
        self.links = tree.links
    def new(self, kind, name=None):
        n = self.nodes.new(kind)
        if name: n.name = name; n.label = name
        return n
    def put(self, socket, value):
        if isinstance(value, bpy.types.NodeSocket): self.links.new(value, socket)
        else: socket.default_value = value
    def math(self, op, a, b=0, clamp=False):
        n=self.new('ShaderNodeMath');n.operation=op;n.use_clamp=clamp
        self.put(n.inputs[0],a);self.put(n.inputs[1],b)
        return n.outputs[0]
    def vector(self, op, a, b):
        n=self.new('ShaderNodeVectorMath');n.operation=op
        self.put(n.inputs[0],a);self.put(n.inputs[1],b)
        return n.outputs['Value'] if op in ('DOT_PRODUCT','DISTANCE') else n.outputs['Vector']
    def mix(self, fac, a, b, mode='MIX'):
        n=self.new('ShaderNodeMixRGB');n.blend_type=mode
        self.put(n.inputs[0],fac);self.put(n.inputs[1],a);self.put(n.inputs[2],b)
        return n.outputs[0]
    def noise(self, p, scale, detail=2, rough=.68):
        n=self.new('ShaderNodeTexNoise');self.put(n.inputs['Vector'],p)
        n.inputs['Scale'].default_value=scale;n.inputs['Detail'].default_value=detail
        n.inputs['Roughness'].default_value=rough
        return n.outputs['Fac']
    def ramp(self, fac, stops, interpolation='LINEAR'):
        n=self.new('ShaderNodeValToRGB');n.color_ramp.interpolation=interpolation
        for i,(pos,col) in enumerate(stops):
            e=n.color_ramp.elements[i] if i<2 else n.color_ramp.elements.new(pos)
            e.position=pos;e.color=(col,col,col,1) if isinstance(col,(int,float)) else col
        self.put(n.inputs[0],fac)
        return n.outputs['Color']
    def bw(self, color):
        n=self.new('ShaderNodeRGBToBW');self.put(n.inputs[0],color);return n.outputs[0]
    def sine(self, coord, frequency):
        return self.math('SINE',self.math('MULTIPLY',coord,frequency))
    def stripe(self, coord, frequency, threshold=.80, warp=None):
        if warp is not None:coord=self.math('ADD',coord,self.math('MULTIPLY',warp,.006))
        return self.math('GREATER_THAN',self.sine(coord,frequency),threshold)
    def dots(self, x, y, frequency=160, threshold=.69):
        a=self.sine(x,frequency);b=self.sine(y,frequency)
        return self.math('GREATER_THAN',self.math('MULTIPLY',a,b),threshold)


def _style_group(style):
    name='Unified desk medium | '+style
    existing=bpy.data.node_groups.get(name)
    if existing: return existing
    group=bpy.data.node_groups.new(name,'ShaderNodeTree')
    for label, kind, direction in [('Base Color','NodeSocketColor','INPUT'),
                                   ('Image Surface','NodeSocketFloat','INPUT'),
                                   ('Pigment Weight','NodeSocketFloat','INPUT'),
                                   ('Surface','NodeSocketShader','OUTPUT')]:
        s=group.interface.new_socket(name=label,in_out=direction,socket_type=kind)
        if label=='Base Color':s.default_value=(.2,.2,.2,1)
        if label=='Image Surface':s.default_value=0;s.min_value=0;s.max_value=1
        if label=='Pigment Weight':s.default_value=1;s.min_value=0;s.max_value=1
    n=Nodes(group);inp=n.new('NodeGroupInput');out=n.new('NodeGroupOutput')
    p=PALETTES[style];ink=p['ink'];paper=p['paper']
    geometry=n.new('ShaderNodeNewGeometry','Shared 3D surface coordinates')
    coords=geometry.outputs['Position']
    sep=n.new('ShaderNodeSeparateXYZ');n.put(sep.inputs[0],coords)
    x,y,z=[sep.outputs[k] for k in 'XYZ']
    # Slightly oblique world-space strokes wrap from the tabletop onto nearby props.
    u=n.math('ADD',x,n.math('MULTIPLY',y,.37))
    v=n.math('ADD',z,n.math('MULTIPLY',y,.61))
    coord=n.math('ADD',u,n.math('MULTIPLY',v,.74))
    cross=n.math('SUBTRACT',u,n.math('MULTIPLY',v,1.15))
    tex=n.new('ShaderNodeTexCoord','One common printing sheet')
    sheet=n.new('ShaderNodeSeparateXYZ');n.put(sheet.inputs[0],tex.outputs['Window'])
    sx=sheet.outputs['X'];sy=n.math('MULTIPLY',sheet.outputs['Y'],.625)
    cloud=n.noise(coords,5,3)
    grain=n.noise(coords,410,1)
    stroke_noise=n.noise(n.vector('MULTIPLY',coords,(.8,2.2,16)),35,2)

    diffuse=n.new('ShaderNodeBsdfDiffuse','Real shared illumination / contact shadows')
    diffuse.inputs['Color'].default_value=(1,1,1,1)
    diffuse.inputs['Roughness'].default_value=.8
    measured=n.new('ShaderNodeShaderToRGB','Evaluate the actual room lights')
    n.put(measured.inputs[0],diffuse.outputs[0])
    raw_light=n.bw(measured.outputs[0])
    # Compress HDR irradiance rather than clipping it: clipping removed all volume.
    measured_light=n.math('DIVIDE',raw_light,n.math('ADD',raw_light,1.1))
    normal_light=n.vector('DOT_PRODUCT',geometry.outputs['Normal'],(-.65,-.30,.70))
    normal_light=n.math('ADD',n.math('MULTIPLY',normal_light,.5),.5)
    light=n.math('ADD',n.math('MULTIPLY',measured_light,.38),n.math('MULTIPLY',normal_light,.62),True)
    if style in ('watercolor','punk','graffiti'):
        light=n.math('ADD',light,n.math('MULTIPLY',n.math('SUBTRACT',cloud,.5),.18),True)
    smooth=style in ('watercolor','renaissance','graffiti')
    shade=n.ramp(light,[(0,.23),(.16,.34),(.33,.54),(.54,.76),(.77,.94),(1,1.06)],'EASE' if smooth else 'CONSTANT')
    shadow=n.math('SUBTRACT',1,light,True)
    shadow_mid=n.math('LESS_THAN',light,.72)
    shadow_deep=n.math('LESS_THAN',light,.43)

    base=inp.outputs['Base Color']
    gamma=n.new('ShaderNodeGamma','Physical pigment value lift')
    n.put(gamma.inputs['Color'],base);gamma.inputs['Gamma'].default_value=.67
    base=gamma.outputs[0]
    hsv=n.new('ShaderNodeHueSaturation','Retain wood / leaf / metal pigment families')
    n.put(hsv.inputs['Color'],base);hsv.inputs['Saturation'].default_value=p['saturation']
    base=hsv.outputs[0]
    if style=='watercolor':
        # A thin paper wash must not lift every dark object into the same grey veil.
        base=n.mix(.035,base,paper)
    elif style=='punk':
        base=n.mix(.055,base,paper)
    elif style=='mandala':
        base=n.mix(.15,base,paper,'MULTIPLY')
    elif style=='future':
        # Violet pigment in the shaded planes; material hue survives in lit planes.
        base=n.mix(n.math('MULTIPLY',shadow,.32),base,(.062,.050,.13,1))
    elif style=='renaissance':
        base=n.mix(.50,base,paper)
    elif style=='ink':
        base=n.mix(inp.outputs['Image Surface'],base,inp.outputs['Base Color'])
        base=n.ramp(n.bw(base),[(0,.035),(.04,.10),(.16,.35),(.45,.79),(.90,.98)])
    elif style=='offset':
        base=n.mix(.22,base,paper)
    color=n.mix(1,base,shade,'MULTIPLY')
    # Common color-script on top of retained pigments. Wood gets a lower ink weight
    # so its grain stays warm; black hardware still receives the room's blue/pink planes.
    if style in ('watercolor','comic','punk','pop','future','graffiti'):
        scripts={
          'watercolor':[(0,(.022,.033,.15,1)),(.28,(.095,.035,.28,1)),(.48,(.41,.075,.34,1)),(.67,(.25,.27,.61,1)),(.87,(.78,.41,.49,1)),(1,(.97,.76,.65,1))],
          'comic':[(0,(.014,.025,.080,1)),(.29,(.040,.035,.18,1)),(.48,(.30,.025,.20,1)),(.69,(.76,.25,.30,1)),(.87,(1,.75,.34,1)),(1,(1,.90,.68,1))],
          'punk':[(0,(.004,.004,.009,1)),(.29,(.025,.012,.039,1)),(.47,(.54,.014,.27,1)),(.67,(.41,.47,.018,1)),(.84,(.80,.73,.50,1)),(1,(.94,.88,.65,1))],
          'pop':[(0,(.015,.025,.12,1)),(.30,(.16,.025,.40,1)),(.49,(.65,.035,.26,1)),(.69,(.94,.24,.10,1)),(.87,(1,.78,.06,1)),(1,(1,.94,.58,1))],
          'future':[(0,(.004,.007,.025,1)),(.27,(.018,.018,.095,1)),(.45,(.14,.018,.20,1)),(.61,(.33,.025,.22,1)),(.76,(.055,.29,.37,1)),(.92,(.40,.70,.64,1)),(1,(.67,.82,.76,1))],
          'graffiti':[(0,(.012,.020,.085,1)),(.29,(.075,.035,.25,1)),(.47,(.28,.045,.28,1)),(.65,(.42,.20,.30,1)),(.83,(.19,.48,.37,1)),(1,(.70,.77,.44,1))],
        }
        factor={'watercolor':.60,'comic':.44,'punk':.58,'pop':.54,'future':.78,'graffiti':.59}[style]
        palette=n.ramp(light,scripts[style],'EASE' if smooth else 'CONSTANT')
        # The color script cannot make black plastic as bright as silver or paper.
        # Keep the original reflectance family while painting the shared light planes.
        reflectance=n.math('POWER',n.math('MAXIMUM',n.bw(inp.outputs['Base Color']),0),.5)
        palette_value=n.math('ADD',.25,n.math('MULTIPLY',reflectance,.75))
        palette=n.mix(1,palette,palette_value,'MULTIPLY')
        color=n.mix(n.math('MULTIPLY',inp.outputs['Pigment Weight'],factor),color,palette)
    # Shared room AO is computed from all geometry, never separate fake prop shadows.
    ao=n.new('ShaderNodeAmbientOcclusion','Contact between all assembled objects')
    ao.inputs['Distance'].default_value=.18;ao.samples=4
    color=n.mix(.39,color,ao.outputs['Color'],'MULTIPLY')
    media_strength=n.mix(inp.outputs['Image Surface'],(1,1,1,1),(.62,.62,.62,1))

    def paint(mask, pigment, strength=1):
        nonlocal color
        factor=n.math('MULTIPLY',n.math('MULTIPLY',mask,strength),n.bw(media_strength))
        color=n.mix(factor,color,pigment)

    if style=='watercolor':
        # Large transparent blue/violet/rose pigment blooms across world surfaces.
        # Their opacity follows reflectance, so black camera/monitor parts stay dark.
        bloom=n.noise(coords,1.9,3)
        wash=n.ramp(bloom,[(.17,(.045,.12,.53,1)),(.37,(.17,.038,.43,1)),
                          (.57,(.57,.052,.29,1)),(.78,(.78,.29,.36,1))],'EASE')
        color=n.mix(.17,color,wash,'MULTIPLY')
        glaze_value=n.math('ADD',.08,n.math('MULTIPLY',reflectance,.92))
        glaze=n.math('MULTIPLY',glaze_value,n.math('MULTIPLY',inp.outputs['Pigment Weight'],.27))
        lit_wash=n.mix(1,wash,shade,'MULTIPLY')
        paint(glaze,lit_wash,.90)
        pooling=n.math('LESS_THAN',n.noise(coords,78,3),.33)
        paint(n.math('MULTIPLY',pooling,shadow),ink,.28)
        dry=n.math('GREATER_THAN',stroke_noise,.67)
        paint(n.math('MULTIPLY',dry,glaze_value),paper,.065)
        paint(n.math('MULTIPLY',n.math('GREATER_THAN',grain,.69),glaze_value),paper,.055)
    elif style=='comic':
        dots=n.dots(sx,sy,690,.66)
        paint(n.math('MULTIPLY',dots,shadow_mid),ink,.53)
        hatch=n.stripe(coord,420,.88)
        paint(n.math('MULTIPLY',hatch,shadow_deep),ink,.48)
    elif style=='punk':
        # Cut-paper rectangles share one oblique world-space layout across furniture
        # and props. No screen overlay: the collage is part of every native surface.
        cx=n.math('FRACT',n.math('ADD',n.math('MULTIPLY',u,3.4),n.math('MULTIPLY',v,.65)))
        cy=n.math('FRACT',n.math('SUBTRACT',n.math('MULTIPLY',v,4.8),n.math('MULTIPLY',u,.30)))
        dx=n.math('ABSOLUTE',n.math('SUBTRACT',cx,.5))
        dy=n.math('ABSOLUTE',n.math('SUBTRACT',cy,.5))
        tears=n.math('MULTIPLY',n.math('SUBTRACT',n.noise(coords,95,2),.5),.075)
        width=n.math('ADD',.35,tears)
        height=n.math('SUBTRACT',.32,tears)
        selected=n.math('GREATER_THAN',n.noise(coords,3.1,1),.46)
        inner=n.math('MULTIPLY',n.math('LESS_THAN',dx,width),n.math('LESS_THAN',dy,height))
        outer=n.math('MULTIPLY',n.math('LESS_THAN',dx,n.math('ADD',width,.035)),
                     n.math('LESS_THAN',dy,n.math('ADD',height,.035)))
        paint(n.math('MULTIPLY',outer,selected),ink,.53)
        cutout=n.ramp(n.noise(coords,2.4,1),[(0,ink),(.34,paper),(.47,(.72,.012,.32,1)),
                     (.60,(.58,.70,.015,1)),(.75,paper)],'CONSTANT')
        cutout_value=n.math('ADD',.32,n.math('MULTIPLY',reflectance,.68))
        cutout=n.mix(1,cutout,cutout_value,'MULTIPLY')
        cutout=n.mix(1,cutout,shade,'MULTIPLY')
        paint(n.math('MULTIPLY',inner,selected),cutout,.79)
        # Photocopier grain, torn-looking fine paper strips and broken black ink.
        strips=n.noise(n.vector('MULTIPLY',coords,(1,2,14)),24,1)
        xerox=n.math('LESS_THAN',strips,.38)
        paint(xerox,paper,.22)
        broken=n.math('MULTIPLY',n.stripe(cross,380,.75),n.math('GREATER_THAN',grain,.36))
        paint(n.math('MULTIPLY',broken,shadow_mid),ink,.61)
        paint(n.math('LESS_THAN',n.noise(coords,110,2),.29),ink,.58)
    elif style=='mandala':
        # Repeated small rosettes engraved across surfaces, plus curled pen strokes.
        petals=n.math('MULTIPLY',n.sine(u,190),n.sine(v,190))
        contours=n.math('LESS_THAN',n.math('ABSOLUTE',n.math('SUBTRACT',petals,.22)),.065)
        paint(contours,ink,.21)
        curl=n.stripe(n.math('ADD',coord,n.math('MULTIPLY',n.sine(cross,55),.012)),390,.84)
        paint(n.math('MULTIPLY',curl,shadow_mid),ink,.35)
    elif style=='pop':
        # Coarse, highly visible Ben-Day screen dots and broad flat plate shading.
        dots=n.dots(sx,sy,405,.57)
        paint(n.math('MULTIPLY',dots,n.math('ADD',n.math('MULTIPLY',shadow,.56),.16)),ink,.93)
        plate=n.math('MULTIPLY',n.stripe(cross,220,.94),shadow_mid)
        paint(plate,(.58,.028,.17,1),.48)
    elif style=='future':
        # Directional dry-brushed facets; tech hatching is pigment rather than glow.
        brush=n.math('GREATER_THAN',stroke_noise,.61)
        paint(n.math('MULTIPLY',brush,shadow_mid),(.045,.072,.13,1),.35)
        lines=n.stripe(coord,630,.92,n.math('SUBTRACT',cloud,.5))
        paint(n.math('MULTIPLY',lines,shadow),(.14,.41,.48,1),.42)
        paint(n.math('GREATER_THAN',grain,.72),(.44,.60,.64,1),.10)
    elif style=='renaissance':
        # Two independent pen directions accumulate in deep physical shadows.
        a=n.stripe(coord,565,.82,n.math('SUBTRACT',cloud,.5))
        b=n.stripe(cross,585,.86,n.math('SUBTRACT',cloud,.5))
        paint(n.math('MULTIPLY',a,shadow_mid),ink,.49)
        paint(n.math('MULTIPLY',b,shadow_deep),ink,.47)
        paint(n.math('LESS_THAN',grain,.27),ink,.11)
    elif style=='ink':
        a=n.stripe(coord,535,.75,n.math('SUBTRACT',cloud,.5))
        b=n.stripe(cross,610,.80)
        paint(n.math('MULTIPLY',a,shadow_mid),ink,.76)
        paint(n.math('MULTIPLY',b,shadow_deep),ink,.72)
        paint(n.math('LESS_THAN',light,.17),ink,.72)
    elif style=='graffiti':
        # Spray flecks and interrupted broad marker strokes follow 3D surfaces.
        speckles=n.math('GREATER_THAN',grain,.68)
        paint(speckles,paper,.48)
        paint(n.math('LESS_THAN',grain,.27),ink,.49)
        swipe=n.math('MULTIPLY',n.stripe(coord,165,.60),n.math('GREATER_THAN',cloud,.60))
        paint(swipe,(.19,.36,.38,1),.28)
        paint(n.math('MULTIPLY',n.stripe(cross,570,.92),shadow_mid),ink,.36)
    elif style=='offset':
        # Two misregistered screened ink plates and coarse warm paper fibres.
        cyan=n.dots(sx,sy,625,.75)
        magenta=n.dots(n.math('ADD',sx,.0025),n.math('ADD',sy,.0018),625,.78)
        paint(n.math('MULTIPLY',cyan,shadow_mid),(.02,.19,.23,1),.42)
        paint(n.math('MULTIPLY',magenta,shadow_mid),(.43,.09,.075,1),.30)
        paint(n.math('GREATER_THAN',stroke_noise,.66),paper,.15)

    # Fine material-edge pigment is also applied to camera controls and lens rings.
    fresnel=n.new('ShaderNodeFresnel','Hand-inked grazing contours')
    fresnel.inputs['IOR'].default_value=1.25
    rim=n.math('GREATER_THAN',fresnel.outputs[0],.19)
    paint(rim,ink,.12 if style=='watercolor' else .28)
    papergrain=n.ramp(grain,[(0,.69),(.32,.88),(.69,1.0),(1,1.08)])
    color=n.mix(.14 if style!='watercolor' else .21,color,papergrain,'MULTIPLY')
    if style=='ink':color=n.ramp(n.bw(color),[(0,0),(.16,.16),(.75,.75),(1,1)])
    emission=n.new('ShaderNodeEmission','Unified illustrated surface')
    n.put(emission.inputs['Color'],color);emission.inputs['Strength'].default_value=1
    n.put(out.inputs['Surface'],emission.outputs[0])
    group['medium']=style;group['lighting']='Diffuse -> ShaderToRGB + shared-scene AO'
    group['mapping']='3D world pigment + common camera printing sheet'
    return group


def _source_material(mat):
    """Keep a live source socket where present, otherwise keep physical RGB."""
    nt=mat.node_tree
    # Explicit physical metadata may be supplied by the scene assembler.
    if 'unified_base_color' in mat:
        return tuple(mat['unified_base_color']), False
    image_nodes=[n for n in nt.nodes if n.type=='TEX_IMAGE' and n.image]
    # The original desk places monitor/laptop imagery in emission, not base color.
    # The magazine cover also stays connected to its existing UV image node.
    if image_nodes:
        return image_nodes[0].outputs['Color'], True
    bsdf=next((n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'),None)
    if bsdf and bsdf.inputs['Base Color'].is_linked:
        # Retain native walnut grain, optical coating and other procedural pigments.
        return bsdf.inputs['Base Color'].links[0].from_socket,False
    if 'desk_base_color' in mat:
        return tuple(mat['desk_base_color']),False
    for prefix,color in RESTORE_COLORS.items():
        if mat.name==prefix or mat.name.startswith(prefix+'.'):
            return color,False
    if bsdf:
        socket=bsdf.inputs['Base Color']
        if socket.is_linked: return socket.links[0].from_socket,False
        return tuple(socket.default_value),False
    rgb=next((n for n in nt.nodes if n.type=='RGB'),None)
    if rgb:return rgb.outputs[0],False
    emission=next((n for n in nt.nodes if n.type=='EMISSION'),None)
    if emission and not emission.inputs['Color'].is_linked:
        return tuple(emission.inputs['Color'].default_value),False
    return tuple(mat.diffuse_color),False


def _normal_ink_pass(scene, style):
    """A native Blender render pass draws the same fine edge ink on ALL objects."""
    scene.use_nodes=True
    tree=scene.node_tree;tree.nodes.clear()
    n=Nodes(tree)
    layers=n.new('CompositorNodeRLayers','Unified geometry and all native props')
    output=n.new('CompositorNodeComposite')
    # Normal discontinuities provide fine technical edges without duplicating 1800 meshes.
    # This is the same rendering pipeline for furniture, camera, head and clock.
    normal=layers.outputs['Normal']
    edges=n.new('CompositorNodeFilter','Shared geometry contour strokes');edges.filter_type='SOBEL'
    n.put(edges.inputs['Image'],normal)
    mono=n.new('CompositorNodeRGBToBW');n.put(mono.inputs[0],edges.outputs[0])
    threshold=n.new('CompositorNodeMath');threshold.operation='GREATER_THAN'
    n.put(threshold.inputs[0],mono.outputs[0]);threshold.inputs[1].default_value=.078
    opacity=n.new('CompositorNodeMath');opacity.operation='MULTIPLY'
    n.put(opacity.inputs[0],threshold.outputs[0]);opacity.inputs[1].default_value=PALETTES[style]['edge']
    mix=n.new('CompositorNodeMixRGB','Ink belongs to the complete scene');mix.blend_type='MIX'
    n.put(mix.inputs[0],opacity.outputs[0]);n.put(mix.inputs[1],layers.outputs['Image'])
    mix.inputs[2].default_value=PALETTES[style]['ink']
    n.put(output.inputs['Image'],mix.outputs[0])


def apply_style(scene, style_id):
    """Apply one common rendering medium; geometry/camera/object layout are untouched.

    Intended to be called after loading desk-unified.blend for each variation.
    Returns an audit dictionary for renderer logs. No file is saved or rendered.
    """
    if style_id not in STYLE_IDS:raise ValueError('Unknown desk style: '+str(style_id))
    if scene.get('unified_medium_applied'):
        raise RuntimeError('Reload the unchanged assembled .blend before applying another style')
    scene.render.engine='BLENDER_EEVEE_NEXT'
    scene.eevee.taa_render_samples=48
    scene.eevee.use_gtao=True
    scene.eevee.gtao_distance=.2
    scene.eevee.gtao_quality=1.0
    scene.eevee.use_shadows=True
    scene.eevee.shadow_ray_count=2
    scene.eevee.shadow_step_count=8
    scene.eevee.use_raytracing=False
    scene.view_settings.view_transform='Standard'
    scene.view_settings.look='None'
    scene.view_settings.exposure=0
    scene.view_settings.gamma=1
    scene.render.film_transparent=False
    scene.render.image_settings.color_mode='RGB'
    if scene.camera:scene.camera.data.dof.use_dof=False
    for layer in scene.view_layers:layer.use_pass_normal=True
    group=_style_group(style_id)
    materials=set()
    for ob in scene.objects:
        if ob.type not in {'MESH','CURVE','SURFACE','FONT','META'}:continue
        for slot in ob.material_slots:
            if slot.material:materials.add(slot.material)
    image_count=0
    skipped=[]
    for mat in sorted(materials,key=lambda m:m.name):
        # The old sculpture uses a secondary silhouette shell. Hide its geometry:
        # shared normal-pass contours replace the former isolated black shell.
        if 'Fine contour ink' in mat.name:
            for ob in scene.objects:
                if any(s.material==mat for s in ob.material_slots):ob.hide_render=True
            skipped.append(mat.name);continue
        mat.use_nodes=True
        source,image=_source_material(mat)
        image_count+=bool(image)
        nt=mat.node_tree;n=Nodes(nt)
        shader=n.new('ShaderNodeGroup','One common medium for the whole room');shader.node_tree=group
        n.put(shader.inputs['Base Color'],source)
        shader.inputs['Image Surface'].default_value=1 if image else 0
        semantic=mat.get('desk_semantic','original-material')
        shader.inputs['Pigment Weight'].default_value=(.33 if image else
            {'wood':(.33 if style_id=='future' else .58),'plant':.64,
             'spider-red':.68,'ivory':.67,'paper':.69}.get(semantic,1.0))
        out=next((node for node in nt.nodes if node.type=='OUTPUT_MATERIAL' and node.is_active_output),None)
        if not out:out=n.new('ShaderNodeOutputMaterial')
        for link in list(out.inputs['Surface'].links):nt.links.remove(link)
        n.put(out.inputs['Surface'],shader.outputs['Surface'])
        mat['unified_medium']=style_id
        mat['unified_preserves_image']=image
    _normal_ink_pass(scene,style_id)
    if scene.world and scene.world.use_nodes:
        background=next((node for node in scene.world.node_tree.nodes if node.type=='BACKGROUND'),None)
        if background:
            sky={'watercolor':(.26,.25,.55,1),'future':(.014,.026,.085,1),
                 'comic':(.17,.25,.48,1),'pop':(.12,.43,.56,1),'graffiti':(.06,.075,.25,1),
                 'ink':(.85,.85,.85,1),'renaissance':(.64,.52,.31,1)}
            background.inputs['Color'].default_value=sky.get(style_id,(.36,.43,.40,1))
            background.inputs['Strength'].default_value=.8
    scene['unified_medium_applied']=style_id
    stats={'style':style_id,'materials':len(materials)-len(skipped),'image_materials':image_count,
           'node_group':group.name,'engine':scene.render.engine,'samples':scene.eevee.taa_render_samples,
           'shared_lights':len([o for o in scene.objects if o.type=='LIGHT' and not o.hide_render]),
           'legacy_contours_hidden':skipped}
    print('UNIFIED_MEDIUM',stats,flush=True)
    return stats
