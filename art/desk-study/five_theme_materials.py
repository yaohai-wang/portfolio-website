"""Five restrained physical art directions for the unchanged assembled desk.

This revision keeps real Cycles lighting, reflections, surface roughness and
contact shadows. No full-frame edge detector, wire grid, or unlit image overlay
is used. Source image pixels/UVs remain untouched; their appearance is printed
pigment or low-luminance glass display material under the same room lighting.
"""
import bpy

THEMES=('comic','cyberpunk','pixel','blueprint','retro')
REVISION='npr-media-v6-semantic-ink'
PHYSICAL_PIGMENTS={
    'Painted crimson resin':(.46,.022,.032,1),
    'Raised obsidian eye rims':(.007,.010,.014,1),
    'Curved black web inlay':(.012,.009,.012,1),
    'Opaque ivory lens inserts':(.78,.80,.69,1),
    'Bead blasted gunmetal stand':(.024,.029,.035,1),
    'Soft contact pad':(.004,.007,.009,1),
    'Clock | illustrated rounded alloy enclosure':(.30,.28,.29,1),
    'Clock | very thin illustrated metal lip':(.45,.42,.44,1),
    'Clock | blank dark glass for real DOM content':(.010,.015,.025,1),
}


class Nodes:
    def __init__(self,tree):self.tree=tree;self.nodes=tree.nodes;self.links=tree.links
    def new(self,kind,name=None):
        n=self.nodes.new(kind)
        if name:n.name=name;n.label=name
        return n
    def put(self,socket,value):
        if isinstance(value,bpy.types.NodeSocket):self.links.new(value,socket)
        else:socket.default_value=value
    def math(self,op,a,b=0,clamp=False):
        n=self.new('ShaderNodeMath');n.operation=op;n.use_clamp=clamp
        self.put(n.inputs[0],a);self.put(n.inputs[1],b);return n.outputs[0]
    def mix(self,factor,a,b,mode='MIX'):
        n=self.new('ShaderNodeMixRGB');n.blend_type=mode
        for index,(socket,value) in enumerate(zip(n.inputs,(factor,a,b))):
            if index and isinstance(value,(float,int)):value=(value,value,value,1)
            self.put(socket,value)
        return n.outputs[0]
    def hsv(self,color,saturation=1,value=1):
        n=self.new('ShaderNodeHueSaturation');self.put(n.inputs['Color'],color)
        n.inputs['Saturation'].default_value=saturation;n.inputs['Value'].default_value=value
        return n.outputs[0]
    def noise(self,position,scale,detail=2):
        n=self.new('ShaderNodeTexNoise');self.put(n.inputs['Vector'],position)
        n.inputs['Scale'].default_value=scale;n.inputs['Detail'].default_value=detail
        n.inputs['Roughness'].default_value=.63;return n.outputs['Fac']
    def bw(self,color):
        n=self.new('ShaderNodeRGBToBW');self.put(n.inputs[0],color);return n.outputs[0]
    def ramp(self,fac,stops,interpolation='LINEAR'):
        n=self.new('ShaderNodeValToRGB');n.color_ramp.interpolation=interpolation
        for i,(position,color) in enumerate(stops):
            e=n.color_ramp.elements[i] if i<2 else n.color_ramp.elements.new(position)
            e.position=position;e.color=(color,color,color,1) if isinstance(color,(float,int)) else color
        self.put(n.inputs[0],fac);return n.outputs[0]
    def quantize(self,color,steps):
        split=self.new('ShaderNodeSeparateColor');self.put(split.inputs['Color'],color)
        combine=self.new('ShaderNodeCombineColor')
        for label in ('Red','Green','Blue'):
            value=self.math('DIVIDE',self.math('FLOOR',self.math('MULTIPLY',split.outputs[label],steps)),steps)
            self.put(combine.inputs[label],value)
        return combine.outputs['Color']


def source_material(mat):
    if not mat.use_nodes:return tuple(mat.diffuse_color),False,None
    tree=mat.node_tree
    bsdf=next((node for node in tree.nodes if node.type=='BSDF_PRINCIPLED'),None)
    images=[node for node in tree.nodes if node.type=='TEX_IMAGE' and node.image]
    if images:return images[0].outputs['Color'],True,bsdf
    if 'unified_base_color' in mat:return tuple(mat['unified_base_color']),False,bsdf
    if bsdf and bsdf.inputs['Base Color'].is_linked:return bsdf.inputs['Base Color'].links[0].from_socket,False,bsdf
    if 'desk_base_color' in mat:return tuple(mat['desk_base_color']),False,bsdf
    for prefix,color in PHYSICAL_PIGMENTS.items():
        if mat.name==prefix or mat.name.startswith(prefix+'.'):return color,False,bsdf
    if bsdf:return tuple(bsdf.inputs['Base Color'].default_value),False,bsdf
    rgb=next((node for node in tree.nodes if node.type=='RGB'),None)
    if rgb:return rgb.outputs[0],False,bsdf
    emission=next((node for node in tree.nodes if node.type=='EMISSION'),None)
    if emission and not emission.inputs['Color'].is_linked:return tuple(emission.inputs['Color'].default_value),False,bsdf
    return tuple(mat.diffuse_color),False,bsdf


def image_role(name):
    return 'print' if ('portfolio' in name.lower() or 'shinkenchiku' in name.lower()) else 'screen'


def theme_pigment(nodes,source,theme,kind,geometry,grain,semantic,material_name):
    """Pigment treatment happens before physically based shading, not after it."""
    image=kind in {'screen','print'}
    if theme=='comic':
        color=nodes.hsv(source,.60 if image else .82,.62 if image else 1.03)
        color=nodes.mix(.085 if image else .035,color,(.68,.48,.30,1))
        if not image:color=nodes.mix(.20,color,nodes.quantize(color,28))
        # A little irregular pigment density, not dark outlines on every mesh.
        pigment=nodes.ramp(grain,[(0,.91),(.3,.965),(.7,1.0),(1,1.025)])
        color=nodes.mix(.28,color,pigment,'MULTIPLY')
        normal=nodes.new('ShaderNodeVectorMath');normal.operation='DOT_PRODUCT'
        nodes.put(normal.inputs[0],geometry.outputs['Normal']);normal.inputs[1].default_value=(-.4,-.4,.82)
        shadow=nodes.ramp(normal.outputs['Value'],[(0,.15),(.08,.15),(.27,.085),(.56,.012),(1,0)],'EASE')
        color=nodes.mix(nodes.math('MULTIPLY',shadow,.30 if image else 1),color,(.12,.11,.27,1))
    elif theme=='cyberpunk':
        color=nodes.hsv(source,.50 if image else .68,.44 if image else .70)
        color=nodes.mix(.13 if image else .34,color,(.025,.055,.10,1))
        color=nodes.mix(.055,color,nodes.ramp(grain,[(0,.77),(1,1.04)]),'MULTIPLY')
    elif theme=='pixel':
        # Physical shading remains at the deliberately low native output size.
        color=nodes.hsv(source,.70 if image else .93,.68 if image else 1)
        color=nodes.quantize(nodes.mix(.025,color,(.20,.35,.22,1)),20 if image else 16)
    elif theme=='blueprint':
        value=nodes.bw(source)
        # Cyanotype pigment on blue paper, with restrained grazing highlights.
        # These are part of each physically lit material, not a frame edge pass.
        stops=[(0,(.008,.025,.065,1)),(.16,(.018,.060,.13,1)),(.42,(.047,.12,.24,1)),(.73,(.10,.23,.38,1)),(1,(.21,.36,.47,1))]
        if image:
            stops=[(0,(.28,.47,.59,1)),(.24,(.15,.31,.44,1)),(.60,(.034,.11,.23,1)),(1,(.016,.054,.12,1))]
        color=nodes.ramp(value,stops)
        color=nodes.mix(.20,color,nodes.ramp(grain,[(0,.89),(1,1.035)]),'MULTIPLY')
        if not image:
            facing=nodes.new('ShaderNodeLayerWeight')
            rim=nodes.ramp(facing.outputs['Facing'],[(0,.14),(.035,.10),(.10,.012),(.18,0),(1,0)],'EASE')
            color=nodes.mix(rim,color,(.38,.62,.74,1))
            if semantic=='wood' or material_name=='Warm mineral plaster':
                wave=nodes.new('ShaderNodeTexWave');wave.wave_type='BANDS';wave.bands_direction='DIAGONAL'
                nodes.put(wave.inputs['Vector'],geometry.outputs['Position']);wave.inputs['Scale'].default_value=240
                wave.inputs['Distortion'].default_value=.08
                hatch=nodes.ramp(wave.outputs['Fac'],[(0,.93),(.85,.93),(.96,1.015),(1,1.015)])
                color=nodes.mix(.18,color,hatch,'MULTIPLY')
    else:
        color=nodes.hsv(source,.48 if image else .54,.62 if image else .93)
        color=nodes.mix(.12 if image else .14,color,(.23,.20,.29,1))
        if not image:
            # Late-1980s workstation plastics: ivory, lavender graphite and sage.
            if semantic=='wood' and not material_name.startswith('Ramen'):
                lacquer=nodes.ramp(nodes.bw(source),[(0,(.025,.025,.045,1)),(.18,(.16,.13,.23,1)),(.45,(.34,.30,.42,1)),(1,(.58,.53,.58,1))])
                color=nodes.mix(.83,color,lacquer)
            elif material_name=='Warm mineral plaster':color=nodes.mix(.72,color,(.57,.52,.43,1))
            elif semantic=='paper' or 'Headphones | satin sage' in material_name:color=nodes.mix(.28,color,(.70,.64,.50,1))
            elif 'desk pad' in material_name.lower():color=nodes.mix(.50,color,(.19,.23,.27,1))
            elif semantic=='plant':color=nodes.mix(.34,color,(.075,.19,.17,1))
            color=nodes.mix(.17,color,nodes.quantize(color,24))
        color=nodes.mix(.07,color,nodes.ramp(grain,[(0,.84),(1,1.06)],'CONSTANT'),'MULTIPLY')
    return color


def srgb_hex(value):
    channels=[int(value[i:i+2],16)/255 for i in (0,2,4)]
    return tuple(c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4 for c in channels)+(1,)

COMIC_PALETTES={
    'wood':('141632','392352','C97527','FFD178'),
    'pad':('101A36','163D66','247F9C','7BD5D6'),
    'ink':('080C1B','111B35','27365A','668CA8'),
    'ivory':('202D59','516BA4','DEDABC','FFF2D0'),
    'steel':('151D3B','3B537F','8FAABB','DEE8D5'),
    'plant':('092335','075443','23A865','91DB85'),
    'red':('230F31','721739','E52E3E','FF6854'),
    'plaster':('1B254B','3D4269','9C6370','FFDA9B'),
    'toy':('202544','6C5560','CEAB72','FFE1A2'),
    'source':('11182B','28365B','8D8C91','FFF2D0'),
}


def comic_family(material):
    if 'comic_family' in material:return material['comic_family']
    name=material.name.lower();semantic=material.get('desk_semantic','')
    if semantic=='spider-red' or 'painted crimson' in name:return 'red'
    if name=='warm mineral plaster':return 'plaster'
    if 'desk pad' in name:return 'pad'
    if name.startswith('architecture toy') and any(word in name for word in ('timber','maple','grain','linen','ivory')):return 'toy'
    if semantic=='wood' and not name.startswith('ramen'):return 'wood'
    if semantic=='plant' or 'living leaf' in name:return 'plant'
    if name.startswith('headphones') and not any(word in name for word in ('seams','ports','recess')):return 'ivory'
    if semantic in {'ivory','paper'} and not name.startswith('ramen'):return 'ivory'
    if semantic=='silver' or any(word in name for word in ('satin silver','brushed stainless','silver contoured')):return 'steel'
    if semantic in {'dark-hardware','screen-dark'} or any(word in name for word in ('charcoal','graphite','black','anodised gunmetal','optical aperture','rubber','dark unlit','camera shell','lens barrel')):return 'ink'
    return 'source'


def comic_npr_material(material,source_override=None):
    """Actual room light is sampled and redrawn as a unified pigment language."""
    if 'Fine contour ink' in material.name:
        for node in material.node_tree.nodes:
            if node.type=='EMISSION':node.inputs['Color'].default_value=(.018,.013,.04,1)
        return {'material':material.name,'role':'native-thin-contour','image':False}
    source,is_image,original_bsdf=source_material(material) if source_override is None else (source_override,False,None)
    role=image_role(material.name) if is_image else 'surface'
    material.use_nodes=True;n=Nodes(material.node_tree)
    geometry=n.new('ShaderNodeNewGeometry','Unchanged physical model')
    diffuse=n.new('ShaderNodeBsdfDiffuse','Measure real room light and real cast shadows')
    diffuse.inputs['Color'].default_value=(1,1,1,1);diffuse.inputs['Roughness'].default_value=.75
    sampled=n.new('ShaderNodeShaderToRGB','Actual irradiance drives painted shade bands')
    n.put(sampled.inputs[0],diffuse.outputs[0])
    irradiance=n.bw(sampled.outputs[0])
    light=n.math('DIVIDE',irradiance,n.math('ADD',irradiance,.62))
    orientation=n.new('ShaderNodeVectorMath');orientation.operation='DOT_PRODUCT'
    n.put(orientation.inputs[0],geometry.outputs['Normal']);orientation.inputs[1].default_value=(-.52,-.34,.79)
    face=n.math('ADD',n.math('MULTIPLY',orientation.outputs['Value'],.5),.5)
    light=n.math('ADD',n.math('MULTIPLY',light,.79),n.math('MULTIPLY',face,.21),True)
    contact=n.new('ShaderNodeAmbientOcclusion','Modelled contact shadows, gently painted')
    contact.inputs['Distance'].default_value=.13;contact.samples=4
    light=n.math('MULTIPLY',light,n.math('ADD',.64,n.math('MULTIPLY',contact.outputs['AO'],.36)))
    brush_coords=n.new('ShaderNodeVectorMath');brush_coords.operation='MULTIPLY'
    n.put(brush_coords.inputs[0],geometry.outputs['Position']);brush_coords.inputs[1].default_value=(.62,3.6,1.7)
    brush=n.noise(brush_coords.outputs[0],9,1)
    light=n.math('ADD',light,n.math('MULTIPLY',n.math('SUBTRACT',brush,.5),.012),True)
    if role=='screen':light=n.math('ADD',.13,n.math('MULTIPLY',light,.87),True)
    # Narrow eased boundaries, not a realistic continuous gradient.
    shade=n.ramp(light,[(0,.32),(.205,.32),(.24,.51),(.385,.51),(.42,.78),(.58,.78),(.615,1.02),(1,1.02)],'EASE')
    family=comic_family(material)
    palette=[srgb_hex(value) for value in COMIC_PALETTES[family]]
    # Authored sRGB target pigments are explicitly converted to scene-linear.
    # Each family has its OWN dark, shade, lit and highlight hue/value structure.
    bands=[(0,palette[0]),(.205,palette[0]),(.24,palette[1]),(.385,palette[1]),(.42,palette[2]),(.58,palette[2]),(.615,palette[3]),(1,palette[3])]
    color=n.ramp(light,bands,'EASE')
    if is_image:
        base=n.hsv(source,1.12,.93)
        # Preserve original red/cyan/blue families; neutral whites become warm paper.
        paper=n.ramp(n.bw(base),[(0,srgb_hex('101932')),(.10,srgb_hex('24365E')),(.26,srgb_hex('686195')),(.47,srgb_hex('C7875D')),(.72,srgb_hex('E9C185')),(1,srgb_hex('FFF2D0'))],'CONSTANT')
        pigment=n.mix(.30,n.quantize(base,12),paper)
        color=n.mix(1,pigment,shade,'MULTIPLY')
        cool=n.ramp(light,[(0,.36),(.24,.32),(.42,.14),(.57,0),(1,0)],'EASE')
        color=n.mix(cool,color,srgb_hex('162A5A'))
    elif family=='source':
        base=n.mix(.55,n.hsv(source,1.14,1.04),n.quantize(n.hsv(source,1.14,1.04),16))
        color=n.mix(1,base,shade,'MULTIPLY')
        cool=n.ramp(light,[(0,.55),(.24,.43),(.42,.17),(.59,0),(1,0)],'EASE')
        color=n.mix(cool,color,srgb_hex('182454'))
    # Broad directional paint only on timber; paper receives local shade dots.
    if family in {'wood','toy'}:
        color=n.mix(.19,color,n.ramp(brush,[(0,.90),(.35,.98),(.70,1.01),(1,1.04)]),'MULTIPLY')
    # Diagnostic AOVs let us inspect actual lighting occupancy by family.
    light_out=n.new('ShaderNodeOutputAOV');light_out.aov_name='ComicLight';n.put(light_out.inputs['Value'],light)
    family_out=n.new('ShaderNodeOutputAOV');family_out.aov_name='ComicFamily'
    family_out.inputs['Value'].default_value=(11 if is_image else list(COMIC_PALETTES).index(family)+1)/12
    split=n.new('ShaderNodeSeparateXYZ');n.put(split.inputs[0],geometry.outputs['Position'])
    sx=n.math('ADD',split.outputs['X'],n.math('MULTIPLY',split.outputs['Y'],.37))
    sy=n.math('ADD',split.outputs['Z'],n.math('MULTIPLY',split.outputs['Y'],.61))
    dots=n.math('GREATER_THAN',n.math('MULTIPLY',n.math('SINE',n.math('MULTIPLY',sx,1170)),n.math('SINE',n.math('MULTIPLY',sy,1170))),.89)
    dotshadow=n.ramp(light,[(0,0),(.28,0),(.35,.045),(.43,.045),(.49,0),(1,0)])
    if is_image:dotshadow=n.math('MULTIPLY',dotshadow,.22)
    color=n.mix(n.math('MULTIPLY',dots,dotshadow),color,(.014,.010,.065,1))
    # Only a tiny painted grazing highlight, with no whole-scene contour pass.
    fresnel=n.new('ShaderNodeFresnel');fresnel.inputs['IOR'].default_value=1.18
    edge=n.math('MULTIPLY',n.math('GREATER_THAN',fresnel.outputs[0],.57),n.math('GREATER_THAN',light,.48))
    color=n.mix(n.math('MULTIPLY',edge,.035),color,palette[-1])
    paint=n.new('ShaderNodeEmission','Display the lit and banded illustrated pigment')
    n.put(paint.inputs['Color'],color);paint.inputs['Strength'].default_value=1
    output=next((node for node in material.node_tree.nodes if node.type=='OUTPUT_MATERIAL' and node.is_active_output),None) or n.new('ShaderNodeOutputMaterial')
    for link in list(output.inputs['Surface'].links):material.node_tree.links.remove(link)
    n.put(output.inputs['Surface'],paint.outputs[0])
    material['five_theme_revision']=REVISION
    return {'material':material.name,'role':role,'image':is_image,'physicalShader':'Eevee diffuse irradiance → four illustrated shade bands','emissionStrength':1,'emissionPurpose':'Display previously sampled and artistically banded actual irradiance, not unlit source imagery','roughness':None,'usesActualLight':True,'unlitOverlay':False,'comicFamily':'image-print' if is_image else family}


def style_material(material,theme):
    if theme=='comic':return comic_npr_material(material)
    if 'Fine contour ink' in material.name:
        # Preserve the original thin inverted shell and its backface transparency.
        # It remains the only authored contour geometry; no new edge pass is added.
        for node in material.node_tree.nodes:
            if node.type=='EMISSION':node.inputs['Color'].default_value=(.028,.025,.045,1)
        return {'material':material.name,'role':'native-thin-contour','image':False}
    source,is_image,original_bsdf=source_material(material)
    role=image_role(material.name) if is_image else 'surface'
    material.use_nodes=True;n=Nodes(material.node_tree)
    geometry=n.new('ShaderNodeNewGeometry','Preserved geometry and actual normals')
    grain=n.noise(geometry.outputs['Position'],310 if theme!='cyberpunk' else 180,2)
    color=theme_pigment(n,source,theme,role,geometry,grain,material.get('desk_semantic','original-material'),material.name)
    shader=n.new('ShaderNodeBsdfPrincipled','Shared room light / '+theme+' / '+role)
    n.put(shader.inputs['Base Color'],color)
    original_roughness=original_bsdf.inputs['Roughness'].default_value if original_bsdf else .48
    original_metallic=original_bsdf.inputs['Metallic'].default_value if original_bsdf else (0.45 if material.get('desk_semantic')=='silver' else 0)
    if theme=='comic':
        shader.inputs['Roughness'].default_value=min(.82,max(.45,original_roughness*.80+.17))
        shader.inputs['Metallic'].default_value=original_metallic*.55
    elif theme=='cyberpunk':
        shader.inputs['Roughness'].default_value=min(.68,max(.23,original_roughness*.78))
        shader.inputs['Metallic'].default_value=min(.80,original_metallic*.95+.06)
        shader.inputs['Coat Weight'].default_value=.10
    elif theme=='blueprint':
        shader.inputs['Roughness'].default_value=.76;shader.inputs['Metallic'].default_value=original_metallic*.16
    elif theme=='retro':
        shader.inputs['Roughness'].default_value=min(.78,max(.38,original_roughness*.86+.10));shader.inputs['Metallic'].default_value=original_metallic*.48
    else:
        shader.inputs['Roughness'].default_value=min(.82,max(.42,original_roughness));shader.inputs['Metallic'].default_value=original_metallic*.45
    shader.inputs['Specular IOR Level'].default_value=.28
    # Carry original grain / fabric / optical surface normals into the real shader.
    if original_bsdf and original_bsdf.inputs['Normal'].is_linked:
        n.put(shader.inputs['Normal'],original_bsdf.inputs['Normal'].links[0].from_socket)
    if role=='print':
        shader.inputs['Roughness'].default_value=.87;shader.inputs['Metallic'].default_value=0
        shader.inputs['Specular IOR Level'].default_value=.19
        bump=n.new('ShaderNodeBump','Printed pigment belongs to real matte paper')
        bump.inputs['Strength'].default_value=.10;bump.inputs['Distance'].default_value=.00007
        n.put(bump.inputs['Height'],grain);n.put(shader.inputs['Normal'],bump.outputs['Normal'])
        shader.inputs['Emission Strength'].default_value=0
    elif role=='screen':
        shader.inputs['Roughness'].default_value=.26;shader.inputs['Metallic'].default_value=.025
        shader.inputs['Coat Weight'].default_value=.24;shader.inputs['Coat Roughness'].default_value=.23
        shader.inputs['Specular IOR Level'].default_value=.32
        n.put(shader.inputs['Emission Color'],color)
        shader.inputs['Emission Strength'].default_value=.12 if theme=='cyberpunk' else .055
    elif theme in {'comic','retro','blueprint'} and not (original_bsdf and original_bsdf.inputs['Normal'].is_linked):
        bump=n.new('ShaderNodeBump','Very fine physical pigment grain')
        bump.inputs['Strength'].default_value=.055;bump.inputs['Distance'].default_value=.00004
        n.put(bump.inputs['Height'],grain);n.put(shader.inputs['Normal'],bump.outputs['Normal'])
    surface=shader.outputs['BSDF']
    if theme=='comic':
        # Cycles' diffuse Toon closure receives the same real lights and shadows.
        # The physical closure retains reflections and glass; this is not unlit art.
        toon=n.new('ShaderNodeBsdfToon','Soft illustrated diffuse under real room lights')
        toon.component='DIFFUSE';toon.inputs['Size'].default_value=.58;toon.inputs['Smooth'].default_value=.20
        n.put(toon.inputs['Color'],color)
        if shader.inputs['Normal'].is_linked:n.put(toon.inputs['Normal'],shader.inputs['Normal'].links[0].from_socket)
        blend=n.new('ShaderNodeMixShader','Retain volume and reflections under soft color bands')
        blend.inputs[0].default_value=.12 if role=='screen' else (.38 if role=='print' else .52)
        n.put(blend.inputs[1],surface);n.put(blend.inputs[2],toon.outputs['BSDF']);surface=blend.outputs[0]
    output=next((node for node in material.node_tree.nodes if node.type=='OUTPUT_MATERIAL' and node.is_active_output),None) or n.new('ShaderNodeOutputMaterial')
    for link in list(output.inputs['Surface'].links):material.node_tree.links.remove(link)
    n.put(output.inputs['Surface'],surface)
    material['five_theme_revision']=REVISION
    return {'material':material.name,'role':role,'image':is_image,'physicalShader':'Principled BSDF','emissionStrength':shader.inputs['Emission Strength'].default_value,'roughness':shader.inputs['Roughness'].default_value}


def light_direction(scene,theme):
    # Same real light objects and transforms. Color/energy direct the art style.
    for light in [obj for obj in scene.objects if obj.type=='LIGHT']:
        if theme=='comic' and hasattr(light.data,'use_shadow_jitter'):light.data.use_shadow_jitter=False
        name=light.name
        if theme=='cyberpunk':
            if name.startswith('Daylight | large'):light.data.color=(.25,.63,1);light.data.energy*=.80
            elif name.startswith('Window | high'):light.data.color=(.30,.40,.85);light.data.energy*=.60
            elif name.startswith('Daylight | room'):light.data.color=(.35,.46,.82);light.data.energy*=.75
            elif name.startswith('Warm shelf'):light.data.color=(1,.16,.43);light.data.energy*=1.75
            elif name.startswith('Task lamp'):light.data.color=(.72,.22,.48);light.data.energy*=1.0
            else:light.data.color=(.20,.70,.94);light.data.energy*=1.4
        elif theme=='comic':
            if name.startswith('Daylight | large'):light.data.color=(1,.78,.52);light.data.energy*=1.08
            elif name.startswith('Window | high'):light.data.color=(.56,.61,1);light.data.energy*=.83
            elif name.startswith('Warm shelf'):light.data.color=(1,.53,.43);light.data.energy*=.85
            elif name.startswith('Daylight | room'):light.data.color=(.69,.65,1);light.data.energy*=.96
        elif theme=='blueprint':
            light.data.color=(.60,.78,1) if 'Daylight' in name or 'Window' in name else (.50,.75,.92)
        elif theme=='retro':
            if 'Daylight' in name or 'Window' in name:light.data.color=(.78,.82,1)
            else:light.data.color=(1,.77,.64)
        elif theme=='pixel':
            if 'Daylight' in name:light.data.color=(.80,.95,.83)
    worlds={'comic':((.43,.43,.74,1),.29),'cyberpunk':((.035,.075,.15,1),.20),'pixel':((.65,.74,.65,1),.26),'blueprint':((.16,.27,.46,1),.30),'retro':((.55,.56,.70,1),.27)}
    color,strength=worlds[theme]
    if scene.world and scene.world.use_nodes:
        for node in scene.world.node_tree.nodes:
            if node.type=='BACKGROUND':node.inputs['Color'].default_value=color;node.inputs['Strength'].default_value=strength


def comic_semantic_contours(scene):
    """Sparse 1 px interior ink on logical silhouettes, never every component."""
    groups={}
    rules=[('desk',('Desk | solid walnut rounded top',)),('monitor',('Monitor |',)),('board',('Portfolio board |',)),('phone',('Health phone |',)),('headphones',('Headphones |',)),('cup',('Coffee |','Cup |','Objects | coffee','Objects | cup')),('mouse',('Mouse |',)),('clock',('Clock |',)),('camera',('Camera |',)),('tablet',('News |','Portrait display |')),('bowl',('Ramen | striped ceramic bowl',)),('spider',('Spidey','Spider','Raised obsidian','Curved black','Opaque ivory'))]
    for obj in scene.objects:
        obj.pass_index=0
        if obj.type not in {'MESH','CURVE','SURFACE','FONT','META'}:continue
        category=next((label for label,prefixes in rules if any(obj.name.startswith(prefix) for prefix in prefixes)),None)
        if obj.get('desk_prop')=='camera':category='camera'
        if obj.get('desk_prop')=='spider':category='spider'
        if category is None:continue
        if category not in groups:groups[category]=len(groups)+1
        obj.pass_index=groups[category]
    # Eevee supports explicit material AOVs consistently; Object Index passes
    # vary with engine state. This AOV carries only the logical-group integer.
    for aov_name in ('ComicLogicalID','ComicLight','ComicFamily'):
        aov=scene.view_layers[0].aovs.add();aov.name=aov_name;aov.type='VALUE'
    for material in {slot.material for obj in scene.objects for slot in obj.material_slots if slot.material}:
        material.use_nodes=True;nodes=Nodes(material.node_tree)
        info=nodes.new('ShaderNodeObjectInfo');write=nodes.new('ShaderNodeOutputAOV');write.aov_name='ComicLogicalID'
        nodes.put(write.inputs['Value'],info.outputs['Object Index'])
    bpy.context.view_layer.update()
    scene.use_nodes=True;tree=scene.node_tree;tree.nodes.clear();n=Nodes(tree)
    layer=n.new('CompositorNodeRLayers');layer.scene=scene;layer.layer=scene.view_layers[0].name;edges=None
    diagnostics=n.new('CompositorNodeOutputFile','Actual NPR light/family diagnostics');diagnostics['comic_diagnostics']=True
    diagnostics.format.file_format='PNG';diagnostics.format.color_mode='BW';diagnostics.format.color_depth='16'
    diagnostics.file_slots[0].path='comic-light-';n.put(diagnostics.inputs[0],layer.outputs['ComicLight'])
    diagnostics.file_slots.new('comic-family-');n.put(diagnostics.inputs[1],layer.outputs['ComicFamily'])
    for label,index in groups.items():
        mask=n.new('CompositorNodeIDMask','Logical silhouette / '+label);mask.index=index;mask.use_antialiasing=True;n.put(mask.inputs[0],layer.outputs['ComicLogicalID'])
        inner=n.new('CompositorNodeDilateErode');inner.mode='DISTANCE';inner.distance=-1;n.put(inner.inputs[0],mask.outputs[0])
        subtract=n.new('CompositorNodeMath');subtract.operation='SUBTRACT';subtract.use_clamp=True;n.put(subtract.inputs[0],mask.outputs[0]);n.put(subtract.inputs[1],inner.outputs[0])
        if edges is None:edges=subtract.outputs[0]
        else:
            union=n.new('CompositorNodeMath');union.operation='MAXIMUM';n.put(union.inputs[0],edges);n.put(union.inputs[1],subtract.outputs[0]);edges=union.outputs[0]
    opacity=n.new('CompositorNodeMath');opacity.operation='MULTIPLY';n.put(opacity.inputs[0],edges);opacity.inputs[1].default_value=.88
    mix=n.new('CompositorNodeMixRGB','Sparse indigo ink on selected silhouettes');n.put(mix.inputs[0],opacity.outputs[0]);n.put(mix.inputs[1],layer.outputs['Image']);mix.inputs[2].default_value=srgb_hex('0B0D24')
    output=n.new('CompositorNodeComposite');n.put(output.inputs[0],mix.outputs[0])
    return groups


def apply_theme(scene,theme):
    if theme not in THEMES:raise ValueError('Unknown five-theme ID: '+str(theme))
    if scene.get('five_theme_applied'):raise RuntimeError('Reload unchanged source before every theme')
    scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.use_denoising=True
    if theme=='comic':
        scene.render.engine='BLENDER_EEVEE_NEXT';scene.eevee.use_gtao=True;scene.eevee.gtao_distance=.13;scene.eevee.gtao_quality=1
        scene.eevee.use_shadows=True;scene.eevee.shadow_ray_count=8;scene.eevee.shadow_step_count=12;scene.eevee.use_raytracing=False
        if hasattr(scene.eevee,'use_shadow_jitter'):scene.eevee.use_shadow_jitter=False
    scene.cycles.max_bounces=6;scene.cycles.diffuse_bounces=3;scene.cycles.glossy_bounces=3
    scene.render.threads_mode='FIXED';scene.render.threads=8
    scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast'
    scene.view_settings.exposure=.10 if theme=='comic' else (.25 if theme=='cyberpunk' else .05)
    scene.view_settings.gamma=1
    if theme=='comic':
        scene.view_settings.view_transform='Standard';scene.view_settings.look='None';scene.view_settings.exposure=0
    scene.use_nodes=False
    for layer in scene.view_layers:layer.use_pass_normal=False
    objects=[obj for obj in scene.objects if obj.type in {'MESH','CURVE','SURFACE','FONT','META'}]
    materials={slot.material for obj in objects for slot in obj.material_slots if slot.material}
    records=[style_material(mat,theme) for mat in sorted(materials,key=lambda mat:mat.name)]
    consolidated=0
    if theme=='comic':
        # The repeated wood-toy blocks share one compiled pigment program.
        # Object color is a material input only; coordinates/UVs stay frozen.
        constants={}
        for mat in materials:
            source,image,_=source_material(mat)
            if not image and not isinstance(source,bpy.types.NodeSocket) and 'Fine contour ink' not in mat.name:constants[mat]=source
        shared={}
        for obj in objects:
            if len(obj.material_slots)==1 and obj.data.users==1 and obj.material_slots[0].material in constants:
                previous=obj.material_slots[0].material
                family=comic_family(previous)
                if family not in shared:
                    common=bpy.data.materials.new('NPR shared constant pigments | '+family);common.use_nodes=True;common['comic_family']=family
                    info=common.node_tree.nodes.new('ShaderNodeObjectInfo');comic_npr_material(common,info.outputs['Color']);shared[family]=common
                color=constants[previous];obj.color=(*color[:3],1)
                obj.material_slots[0].material=shared[family];consolidated+=1
    light_direction(scene,theme);contours=comic_semantic_contours(scene) if theme=='comic' else {};scene['five_theme_applied']=theme
    return {'theme':theme,'revision':REVISION,'physicalObjects':len(objects),'sourceMaterials':len(materials),'consolidatedConstantObjects':consolidated,'preservedImageMaterials':[record['material'] for record in records if record['image']], 'imageTreatments':[record for record in records if record['image']], 'geometryChanged':False,'cameraChanged':False,'visibilityChanged':False,'compositorEdges':bool(contours),'contourMethod':'Selected logical object ID inner silhouettes, 1 px / 0.88 alpha' if contours else 'none','contourGroups':contours,'surfaceGrid':False,'method':('Complete-scene Eevee measured diffuse illumination redrawn into four pigment bands, warm highlights/blue-violet shadows, restrained brush grain and shadow dots; all five source images use the same drawn medium' if theme=='comic' else 'Complete-scene Cycles Principled materials; physical illumination, reflection and contact shadows; matte source prints and constrained glass displays')}
