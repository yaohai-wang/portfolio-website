"""Editable accessories for the Yaohai head study.

Blender coordinates: X across, -Y forward, Z up. No generated 3D service or
image projection is used. Shapes are authored control paths and mesh sections;
this is a first art-directed construction study, not a finished hand sculpt.

Call build_accessories(materials) after making the head. The returned dictionary
separates head attachments from stationary bust clothing and offline hair curves
from exportable meshes. Curves remain editable in the .blend source.
"""

import math
import random
import bpy
from mathutils import Vector


TAU = math.tau


def _input(node, names, value):
    for name in names if isinstance(names, (tuple, list)) else (names,):
        socket = node.inputs.get(name)
        if socket is not None:
            socket.default_value = value
            return


def _material(name, color, roughness=.5, metallic=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    _input(bsdf, 'Base Color', (*color, 1))
    _input(bsdf, 'Roughness', roughness)
    _input(bsdf, 'Metallic', metallic)
    _input(bsdf, ('Specular IOR Level', 'Specular'), .30)
    mat.diffuse_color = (*color, 1)
    return mat


def _collection(name, parent=None):
    col = bpy.data.collections.new(name)
    (parent or bpy.context.scene.collection).children.link(col)
    return col


def _mesh(name, verts, faces, material, collection, uvs=None):
    mesh = bpy.data.meshes.new(name + '_Geometry')
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    if material is not None:
        mesh.materials.append(material)
    for face in mesh.polygons:
        face.use_smooth = True
    if uvs is not None:
        uv = mesh.uv_layers.new(name='UVMap')
        for loop in mesh.loops:
            uv.data[loop.index].uv = uvs[loop.vertex_index]
    obj['web_export'] = True
    obj['construction'] = 'authored editable mesh; not image-to-3D'
    return obj


def _bezier(points, t):
    a, b, c, d = [Vector(p) for p in points]
    return a * (1-t)**3 + b * (3*(1-t)**2*t) + c * (3*(1-t)*t*t) + d * t**3


def _bezier_tangent(points, t):
    a, b, c, d = [Vector(p) for p in points]
    direction = (b-a)*(3*(1-t)**2) + (c-b)*(6*(1-t)*t) + (d-c)*(3*t*t)
    return direction.normalized()


def _hair_basis(points, t):
    p = _bezier(points, t)
    tangent = _bezier_tangent(points, t)
    # Project the outward scalp direction off the guide tangent. This preserves
    # broad, flattened hair ribbons instead of making every lock a round tube.
    outward = p - Vector((0, .035, .91))
    normal = outward - tangent * outward.dot(tangent)
    if normal.length < .00001:
        normal = Vector((0, -1, 0))
    normal.normalize()
    across = tangent.cross(normal).normalized()
    return p, tangent, normal, across


def _hair_clump(name, points, width, depth, material, collection, phase=0):
    verts, faces, uv = [], [], []
    rings, sides = (20 if any(s in name for s in ('Nape','EarUnder','BackUnder')) else 30), 10
    for j in range(rings+1):
        t = j/rings
        p, tangent, normal, across = _hair_basis(points, t)
        # Broad at the upper sweep, narrowing to an asymmetric soft tip.
        taper = _hair_taper(t)
        local_width = width*taper*(1+.14*math.sin(t*6+phase))
        for i in range(sides):
            a = i/sides*TAU
            rib = 1+.10*math.cos(a*3+phase+t*2)
            q = p + across*(math.cos(a)*local_width)
            q += normal*(math.sin(a)*depth*taper*rib)
            verts.append(tuple(q)); uv.append((i/sides, t))
    for j in range(rings):
        for i in range(sides):
            a = j*sides+i; b = j*sides+(i+1)%sides
            faces.append((a, a+sides, b+sides, b))
    faces.append(tuple(range(sides)))
    faces.append(tuple(reversed(tuple(rings*sides+i for i in range(sides)))))
    return _mesh(name, verts, faces, material, collection, uv)


def _hair_taper(t):
    # Rounded, late falloff leaves a soft lock ending. Finer separate fibers
    # provide the tips instead of making every primary mass a pointed triangle.
    root=.56+.44*math.sin(min(1,t/.38)*math.pi*.5)
    end=math.sqrt(max(.014,1-max(0,(t-.58)/.42)**2))
    return root*end


def _curve_bundle(name, paths, material, collection, radius=.0007, offline=True):
    curve = bpy.data.curves.new(name + '_Curves', 'CURVE')
    curve.dimensions = '3D'
    curve.resolution_u = 2
    curve.bevel_depth = radius
    curve.bevel_resolution = 1
    curve.resolution_u = 2
    for points, radii in paths:
        spline = curve.splines.new('POLY')
        spline.points.add(len(points)-1)
        for i, p in enumerate(points):
            spline.points[i].co = (*p, 1)
            spline.points[i].radius = radii[i] if radii else 1
    obj = bpy.data.objects.new(name, curve)
    collection.objects.link(obj)
    curve.materials.append(material)
    obj['web_export'] = not offline
    obj['offline_only'] = offline
    obj['construction'] = 'editable strand curves following authored guides'
    return obj


def _tube_mesh(name, points, radius, material, collection, sides=8, closed=False):
    verts, faces = [], []
    vectors = [Vector(p) for p in points]
    for i, p in enumerate(vectors):
        previous = vectors[(i-1)%len(vectors)] if closed or i else vectors[0]
        following = vectors[(i+1)%len(vectors)] if closed or i<len(vectors)-1 else vectors[-1]
        tangent = (following-previous).normalized()
        axis = Vector((0, 1, 0))
        if abs(tangent.dot(axis))>.92:
            axis = Vector((1, 0, 0))
        across = tangent.cross(axis).normalized()
        normal = tangent.cross(across).normalized()
        taper = 1 if closed else min(1, .3+i*.25, .2+(len(vectors)-1-i)*.25)
        for j in range(sides):
            q = p + radius*taper*(across*math.cos(j/sides*TAU)+normal*math.sin(j/sides*TAU))
            verts.append(tuple(q))
    for i in range(len(vectors) if closed else len(vectors)-1):
        n = (i+1)%len(vectors)
        for j in range(sides):
            faces.append((i*sides+j, i*sides+(j+1)%sides, n*sides+(j+1)%sides, n*sides+j))
    if not closed:
        faces.append(tuple(reversed(range(sides))))
        faces.append(tuple((len(vectors)-1)*sides+j for j in range(sides)))
    return _mesh(name, verts, faces, material, collection)


def _strand_mesh_bundle(name, paths, material, collection, sides=4):
    """Many fine, tapered hair paths in one mesh/material draw group."""
    verts, faces = [], []
    for points, radii, radius in paths:
        vectors=[Vector(p) for p in points]
        base=len(verts)
        for i,p in enumerate(vectors):
            tangent=(vectors[min(i+1,len(vectors)-1)]-vectors[max(i-1,0)]).normalized()
            axis=Vector((0,1,0)) if abs(tangent.y)<.92 else Vector((1,0,0))
            across=tangent.cross(axis).normalized()
            normal=tangent.cross(across).normalized()
            for j in range(sides):
                q=p+radius*radii[i]*(across*math.cos(j/sides*TAU)+normal*math.sin(j/sides*TAU))
                verts.append(tuple(q))
        for i in range(len(vectors)-1):
            for j in range(sides):
                a=base+i*sides+j;b=base+i*sides+(j+1)%sides
                faces.append((a,b,b+sides,a+sides))
        faces.append(tuple(reversed(tuple(base+j for j in range(sides)))))
        faces.append(tuple(base+(len(vectors)-1)*sides+j for j in range(sides)))
    return _mesh(name,verts,faces,material,collection)


def _rounded_rect(cx, cz, width, height, radius, steps=10):
    # Counter-clockwise in the X/Z plane as seen from -Y.
    pts = []
    for ox, oz, start in [(1,1,0),(-1,1,90),(-1,-1,180),(1,-1,270)]:
        center_x = cx+ox*(width/2-radius)
        center_z = cz+oz*(height/2-radius)
        for i in range(steps):
            a = math.radians(start+i/steps*90)
            pts.append((center_x+math.cos(a)*radius, center_z+math.sin(a)*radius))
    return pts


def _frame_ring(name, center_x, material, collection):
    outer = _rounded_rect(center_x,.795,.365,.267,.072,12)
    inner = _rounded_rect(center_x,.793,.319,.218,.059,12)
    count = len(outer)
    verts, faces = [], []
    # Light face-wrap takes outer rims back towards the temples. Independent
    # front/back loops make the acetate a solid with inspectable edge thickness.
    for loop, y_shift in [(outer,-.012),(inner,-.012),(outer,.018),(inner,.018)]:
        for x,z in loop:
            y=-.421+.070*(abs(x)/.405)**2+y_shift
            verts.append((x,y,z))
    for i in range(count):
        n=(i+1)%count
        faces += [(i,n,count+n,count+i),
                  (2*count+n,2*count+i,3*count+i,3*count+n),
                  (n,i,2*count+i,2*count+n),
                  (count+i,count+n,3*count+n,3*count+i)]
    obj=_mesh(name,verts,faces,material,collection)
    bevel=obj.modifiers.new('Soft acetate edge','BEVEL');bevel.width=.0035;bevel.segments=3
    return obj


def _lens(name, cx, material, collection):
    outline = _rounded_rect(cx,.793,.319,.218,.059,12)
    # A plane follows each rim's side-to-side chord. The old center vertex was
    # forward of the rim, creating a pyramid which refracted/magnified the eyes.
    slope=.14*cx/.405**2
    center_y=-.415+.070*(cx*cx+(.319/2)**2)/.405**2
    verts=[(cx,center_y,.793)]; faces=[]
    for x,z in outline:
        verts.append((x,center_y+slope*(x-cx),z))
    for i in range(len(outline)):
        faces.append((0,i+1,(i+1)%len(outline)+1))
    obj=_mesh(name,verts,faces,material,collection)
    solid=obj.modifiers.new('Optical thin lens','SOLIDIFY');solid.thickness=.00045
    solid.offset=0
    # Lenses are intentionally almost invisible at the current portrait angle.
    obj['optical_note']='parallel planar faces, 0.45 mm equivalent thickness; low-IOR/alpha material supplied by caller'
    return obj


def _plaid_material(base, dark, red):
    mat=base.copy();mat.name='Cloth_Tartan_Woven'
    mat.use_nodes=True
    nodes=mat.node_tree.nodes;links=mat.node_tree.links
    bsdf=nodes.get('Principled BSDF')
    if bsdf is None:
        bsdf=nodes.new('ShaderNodeBsdfPrincipled')
        output=nodes.get('Material Output') or nodes.new('ShaderNodeOutputMaterial')
        links.new(bsdf.outputs['BSDF'],output.inputs['Surface'])
    size=512
    image=bpy.data.images.new('Cloth_Tartan_Authored_512',width=size,height=size,alpha=False)
    image.colorspace_settings.name='sRGB'
    pixels=[]
    beige=(.76,.655,.48);black=(.085,.072,.064);scarlet=(.47,.095,.083);cream=(.89,.82,.67)
    def stripe(v,c,w):
        distance=abs((v-c+.5)%1-.5)
        return min(1,max(0,(w-distance)*size+.5))
    for j in range(size):
        y=j/size
        for i in range(size):
            x=i/size
            bx=max(stripe(x,c,.026) for c in (.16,.25,.34))
            by=max(stripe(y,c,.026) for c in (.16,.25,.34))
            # Crossed bands retain small alternating woven interruptions.
            b=max(bx,by)*(.93 if (i+j)%4 else .78)
            r=max(stripe(x,.70,.014),stripe(y,.70,.014))
            w=max(stripe(x,.48,.009),stripe(y,.48,.009))
            color=[beige[k]*(1-b)+black[k]*b for k in range(3)]
            color=[color[k]*(1-r)+scarlet[k]*r for k in range(3)]
            color=[color[k]*(1-w*.7)+cream[k]*w*.7 for k in range(3)]
            weave=.965+.027*math.sin(i*2.8+j*.62)+.013*math.sin(j*3.1)
            pixels.extend([min(1,max(0,c*weave)) for c in color]+[1])
    image.pixels.foreach_set(pixels);image.pack()
    tex=nodes.new('ShaderNodeTexImage');tex.image=image;tex.extension='REPEAT';tex.label='Hand-specified woven check, not AI texture'
    links.new(tex.outputs['Color'],bsdf.inputs['Base Color'])
    _input(bsdf,'Roughness',.86);_input(bsdf,('Sheen Weight','Sheen'),.22)
    noise=nodes.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=360
    noise.inputs['Detail'].default_value=2
    bump=nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.12;bump.inputs['Distance'].default_value=.0012
    links.new(noise.outputs['Fac'],bump.inputs['Height']);links.new(bump.outputs['Normal'],bsdf.inputs['Normal'])
    return mat


def build_accessories(materials=None):
    """Build and return independently editable head/bust accessory groups.

    Returns keys: head_objects, cloth_objects, offline_hair, web_objects,
    objects, collections. Head objects may follow a head bone. Clothing must
    remain on the bust; do not parent all returned objects to a moving head.
    No existing scene objects are removed.
    """
    materials=materials or {}
    fallbacks={
        'hair':((.016,.010,.008),.68),'hair_highlight':((.022,.014,.011),.65),
        'frame':((.012,.014,.017),.25),'lens':((.93,.97,1),.15),
        'coat':((.014,.016,.022),.86),'knit':((.008,.009,.012),.93),
        'scarf_base':((.60,.45,.29),.86),'scarf_dark':((.025,.022,.024),.9),
        'scarf_red':((.35,.035,.027),.87),
    }
    mats={k:materials.get(k) or _material('Accessory_'+k,*v) for k,v in fallbacks.items()}
    if not materials.get('lens'):
        nodes=mats['lens'].node_tree.nodes;nodes.clear()
        out=nodes.new('ShaderNodeOutputMaterial');transparent=nodes.new('ShaderNodeBsdfTransparent')
        transparent.inputs['Color'].default_value=(.997,.999,1,1)
        mats['lens'].node_tree.links.new(transparent.outputs['BSDF'],out.inputs['Surface'])
        mats['lens'].diffuse_color=(.95,.98,1,.025)
        if hasattr(mats['lens'],'surface_render_method'):
            mats['lens'].surface_render_method='DITHERED'
    # Keep the caller's brow/other materials unchanged. The study's large area
    # lights otherwise made the broad hair locks read as silver acetate.
    for key,color in [('hair',(.016,.010,.008)),('hair_highlight',(.022,.014,.011))]:
        mats[key]=mats[key].copy();mats[key].name='Accessory_Matte_'+key
        hair_bsdf=mats[key].node_tree.nodes.get('Principled BSDF')
        if hair_bsdf:
            _input(hair_bsdf,'Base Color',(*color,1))
            _input(hair_bsdf,'Roughness',.68 if key=='hair' else .65)
            _input(hair_bsdf,'Metallic',0)
            _input(hair_bsdf,('Specular IOR Level','Specular'),.16)
            _input(hair_bsdf,('Coat Weight','Clearcoat'),0)
            _input(hair_bsdf,('Anisotropic IOR Level','Anisotropic'),.12)
        mats[key].diffuse_color=(*color,1)
    root=_collection('Character_Accessories')
    cols={k:_collection(k,root) for k in ['Hair_Web_Meshes','Hair_Offline_Curves','Glasses_Editable','Cloth_Bust']}
    hair_col=cols['Hair_Web_Meshes'];offline_col=cols['Hair_Offline_Curves']
    glass_col=cols['Glasses_Editable'];cloth_col=cols['Cloth_Bust']
    head_objects=[];cloth_objects=[];offline_hair=[]

    # Underlying volume retreats high at the off-center part. Its previous
    # straight, low front boundary was visible as a black cap below the bangs.
    def scalp_point(a,v):
        front=max(0,math.cos(a));back=max(0,-math.cos(a))
        signed_a=(a+math.pi)%TAU-math.pi
        part=math.exp(-((signed_a+.065)/.46)**2)
        bottom=1.79-.51*front**2+.48*back-.69*part
        bottom+=front**3*(.034*math.sin(a*11)+.018*math.sin(a*19+.7))
        t=.012+v*(bottom-.012)
        wave=.008*math.sin(a*5+t*4)+.004*math.sin(a*9-t*3)
        # Back coverage needs a longer lower contour than a spherical cap.
        # The small inward taper terminates above the neck instead of hiding
        # the source mesh's pointed neck geometry with a bigger wig.
        lower=back**3*v**4
        x=math.sin(a)*math.sin(t)*(.435+wave)
        y=.045-math.cos(a)*math.sin(t)*(.347+wave)-.043*lower
        edge_break=(.009*math.sin(a*17+.3)+.005*math.sin(a*29+.8))*back**3*v**7
        z=.921+math.cos(t)*(.34+wave)-.159*lower+edge_break
        return Vector((x,y,z))

    def scalp_guide(a0,v0,a1,v1,lift):
        def at(t):
            p=scalp_point(a0+(a1-a0)*t,v0+(v1-v0)*t)
            normal=Vector((p.x/.435,(p.y-.035)/.347,(p.z-.921)/.43)).normalized()
            return p+normal*lift
        p0,p3=at(0),at(1)
        d0=(at(.001)-at(-.001))/.002
        d1=(at(1.001)-at(.999))/.002
        return [p0,p0+d0/3,p3-d1/3,p3]

    verts=[];faces=[];uv=[];nu,nv=112,38
    for j in range(nv+1):
        v=j/nv
        for i in range(nu+1):
            a=i/nu*TAU
            verts.append(tuple(scalp_point(a,v)));uv.append((i/nu,v))
    for j in range(nv):
        for i in range(nu):
            a=j*(nu+1)+i;faces.append((a,a+nu+1,a+nu+2,a+1))
    scalp=_mesh('Hair_ScalpMass',verts,faces,mats['hair'],hair_col,uv)
    shell=scalp.modifiers.new('Thin continuous scalp volume','SOLIDIFY');shell.thickness=.010;shell.offset=-1
    head_objects.append(scalp)

    # An offset part and deliberately unequal sweeps avoid mirrored curtains.
    # Broad locks are the low-frequency volume, with mesh fibers carrying the
    # finer layering in realtime as well as editable curves for offline renders.
    guides=[]
    front_specs={
        -1:[
            ([(-.028,-.148,1.258),(-.162,-.252,1.352),(-.342,-.363,1.194),(-.174,-.398,1.061)],.068,.024),
            ([(-.021,-.041,1.261),(-.241,-.140,1.347),(-.455,-.283,1.153),(-.321,-.349,.966)],.062,.025),
            ([(-.108,.042,1.251),(-.337,-.033,1.328),(-.500,-.167,1.061),(-.407,-.155,.888)],.055,.022),
            ([(-.111,.124,1.230),(-.329,.143,1.292),(-.505,.068,1.077),(-.421,.042,.826)],.048,.022),
        ],
        1:[
            ([(.014,-.155,1.250),(.147,-.271,1.333),(.228,-.376,1.176),(.066,-.402,1.049)],.065,.023),
            ([(-.014,-.054,1.271),(.203,-.177,1.349),(.394,-.351,1.136),(.252,-.393,1.001)],.071,.024),
            ([(.045,.024,1.253),(.292,-.072,1.359),(.476,-.265,1.183),(.350,-.329,.956)],.057,.023),
            ([(.155,.091,1.226),(.361,.086,1.296),(.505,-.096,1.067),(.421,-.118,.853)],.049,.022),
        ],
    }
    for side in (-1,1):
        for i,(points,width,depth) in enumerate(front_specs[side]):
            guides.append(('Front',side,i,points,width,depth))
            # A shorter overlay changes direction across the long underlying
            # sweep. Endpoints turn inward/sideways instead of hanging in rows.
            if i<3:
                overlay=[Vector(p) for p in points]
                overlay[0]+=Vector((side*.014,.018,-.006))
                overlay[1]+=Vector((side*.016,-.012,.006))
                overlay[2]+=Vector((-side*.016,-.017,.021))
                overlay[3]+=Vector((-side*(.030+i*.012),-.016,.046+i*.013))
                guides.append(('CrossLayer',side,i,overlay,width*(.32+i*.035),.011))
        for i in range(5):
            points=[(side*(.09+i*.045),.045+i*.034,1.266-i*.018),
                    (side*(.33+i*.026),-.063+i*.062,1.309-i*.046+side*.013),
                    (side*(.472+i*.006),-.132+i*.075,1.061-i*.018),
                    (side*(.426-i*.007),-.119+i*.089,.808-i*.020+side*.014*math.sin(i+1))]
            guides.append(('Side',side,i,points,.060-i*.005,.023))
    # The back used to be eight isolated long curtains over a bare cap. These
    # overlapping rows follow its actual curvature and blend into short nape
    # hair, with staggered starts rather than a horizontal cut line.
    for i in range(11):
        a=math.pi-1.14+i*.228
        skew=.06*math.sin(i*1.71)
        points=scalp_guide(a,.21+.045*math.sin(i*2.1)**2,
                           a+skew,.78+.045*math.sin(i*1.3),.018)
        guides.append(('Back',-1 if i<5 else 1,i,points,.044+.006*math.sin(i*1.4),.009))
    for i in range(14):
        a=math.pi-1.27+i*(2.54/13)
        points=scalp_guide(a,.64+.055*math.sin(i*1.9),
                           a+.055*math.sin(i*1.7),.974+.024*math.sin(i*2.4),.012)
        guides.append(('BackUnder',-1 if i<7 else 1,i,points,.031+.004*math.sin(i*2.1),.006))
    for i in range(15):
        a=math.pi-1.07+i*(2.14/14)
        points=scalp_guide(a,.855+.045*math.sin(i*1.7),
                           a+.033*math.sin(i*2.1),1.013+.007*math.sin(i*2.7),.007)
        guides.append(('Nape',-1 if i<7 else 1,i,points,.021+.004*math.sin(i*1.2),.005))
    for side in (-1,1):
        for i in range(4):
            a=math.pi+side*(1.12+i*.073)
            points=scalp_guide(a,.66+i*.042,a-side*.048,1.024-i*.012,.012)
            guides.append(('EarUnder',side,i,points,.026-i*.002,.006))
    # The central opening is partially veiled by curved fine locks. These are
    # staggered in front/back depth, never a single painted black forehead band.
    guides.extend([
        ('InnerCurtain',-1,0,[(-.022,-.159,1.247),(-.073,-.268,1.271),(-.109,-.364,1.181),(-.039,-.388,1.097)],.035,.013),
        ('InnerCurtain',1,0,[(.007,-.139,1.253),(.079,-.256,1.281),(.124,-.369,1.159),(.017,-.397,1.078)],.030,.011),
        ('InnerCurtain',-1,1,[(-.024,-.109,1.263),(-.112,-.249,1.297),(-.184,-.383,1.143),(-.093,-.402,1.039)],.024,.012),
        # Modest crown layers lie on the underlying mass, avoiding floating
        # handle-like arches above the head silhouette.
        ('Crown',-1,0,[(-.028,.058,1.257),(-.096,.043,1.287),(-.220,-.018,1.244),(-.270,-.096,1.185)],.036,.013),
        ('Crown',1,0,[(.014,.070,1.259),(.119,.024,1.285),(.216,-.063,1.254),(.256,-.137,1.186)],.039,.013),
        ('Crown',-1,1,[(.064,.159,1.242),(-.019,.172,1.279),(-.128,.142,1.255),(-.191,.096,1.211)],.031,.013),
        ('Crown',1,1,[(.009,.172,1.241),(.148,.163,1.268),(.241,.091,1.209),(.280,.025,1.159)],.029,.014),
        # Short irregular top layers split the otherwise smooth C-shaped sweeps.
        ('BrokenLayer',-1,0,[(-.066,-.045,1.272),(-.194,-.13,1.302),(-.267,-.275,1.199),(-.229,-.326,1.151)],.020,.009),
        ('BrokenLayer',1,0,[(.041,-.089,1.278),(.183,-.209,1.309),(.281,-.325,1.170),(.206,-.395,1.129)],.018,.009),
        ('BrokenLayer',1,1,[(.111,.024,1.263),(.243,-.061,1.291),(.368,-.208,1.183),(.356,-.272,1.099)],.024,.010),
        ('BrokenLayer',-1,1,[(-.141,.021,1.250),(-.302,-.041,1.292),(-.402,-.197,1.136),(-.364,-.240,1.086)],.021,.011),
    ])
    rng=random.Random(87312)
    fibers=[];web_strands=[];web_flyaways=[]
    for index,(region,side,number,points,width,depth) in enumerate(guides):
        material=mats['hair_highlight'] if index%11==2 else mats['hair']
        name=f'Hair_Clump_{region}_{"L" if side<0 else "R"}_{number:02d}'
        head_objects.append(_hair_clump(name,points,width,depth,material,hair_col,index*.71))
        small=region in ('Nape','EarUnder','BackUnder','BrokenLayer')
        strand_count=17 if small else 31
        sample_count=19 if small else 27
        for strand in range(strand_count):
            offset=(strand/(strand_count-1)-.5)*1.85
            jitter=rng.uniform(-.06,.06);phase=rng.uniform(0,TAU)
            path=[];radii=[]
            for j in range(sample_count):
                t=.01+j/(sample_count-1)*.975
                p,tangent,normal,across=_hair_basis(points,t)
                taper=_hair_taper(t)
                lateral=offset+jitter+.045*math.sin(t*7+phase)
                normal_height=depth*taper*math.sqrt(max(.04,1-min(.96,lateral*lateral)))
                q=p+across*(lateral*width*taper*(1+.14*math.sin(t*6+index*.71)))+normal*(normal_height+.0015)
                q+=normal*(.0006*math.sin(t*17+phase))
                path.append(tuple(q));radii.append(max(.04,math.sin(math.pi*(.06+.94*t))**.5))
            fibers.append((path,radii))
            if strand%5==index%5:
                web_strands.append((path,radii,.00085+rng.random()*.00045))
        # Air gaps and escaped hairs break both the surface and outer silhouette.
        for strand in range(3 if region in ('Front','CrossLayer','InnerCurtain','Crown') else 2):
            path=[];radii=[];sgn=-1 if strand%2 else 1;phase=rng.uniform(0,TAU)
            for j in range(23):
                t=.10+j/22*.89
                p,tangent,normal,across=_hair_basis(points,t)
                taper=_hair_taper(t)
                lift=(.009+.010*(strand==2))*math.sin(t*math.pi)+.003*math.sin(t*8+phase)
                if small:lift*=.45
                q=p+across*(sgn*width*taper*(.72+.13*math.sin(t*5+phase)))+normal*(depth*taper*.77+lift)
                q+=across*(.004*math.sin(t*9+phase)*math.sin(t*math.pi))
                path.append(tuple(q));radii.append(max(.035,math.sin(math.pi*(.06+.94*t))**.75))
            web_flyaways.append((path,radii,.0008 if strand<2 else .00115))
    head_objects.append(_strand_mesh_bundle('Hair_Web_SurfaceFibers',web_strands,mats['hair_highlight'],hair_col))
    head_objects.append(_strand_mesh_bundle('Hair_Web_EscapedFibers',web_flyaways,mats['hair'],hair_col))
    offline_hair.append(_curve_bundle('Hair_Offline_SurfaceFibers',fibers,mats['hair_highlight'],offline_col,.00048))

    for side in (-1,1):
        label='L' if side<0 else 'R';cx=side*.208
        head_objects.append(_frame_ring('Glasses_Frame_'+label,cx,mats['frame'],glass_col))
        head_objects.append(_lens('Glasses_Lens_'+label,cx,mats['lens'],glass_col))
        p=[(side*.389,-.365,.844),(side*.444,-.25,.848),
           (side*.454,.055,.794),(side*.425,.15,.729)]
        head_objects.append(_tube_mesh('Glasses_Temple_'+label,[_bezier(p,i/35) for i in range(36)],.012,mats['frame'],glass_col,10))
        hinge=[(side*.383,-.369,.832),(side*.407,-.34,.839),(side*.412,-.31,.836)]
        head_objects.append(_tube_mesh('Glasses_Hinge_'+label,hinge,.014,mats['frame'],glass_col,10))
    bridge=[(-.051,-.430,.821),(-.024,-.455,.836),(.025,-.455,.836),(.052,-.430,.821)]
    head_objects.append(_tube_mesh('Glasses_Bridge',[_bezier(bridge,i/24) for i in range(25)],.015,mats['frame'],glass_col,10))

    # Bust coat: shoulder slope is modeled in rings, not a scaled sphere.
    verts=[];faces=[];uv=[];nu,nv=72,21
    profile=[(-.46,.67,.257),(-.31,.655,.249),(-.12,.59,.22),(.025,.39,.172),(.15,.18,.145)]
    def profile_at(z):
        for k in range(len(profile)-1):
            a,b=profile[k],profile[k+1]
            if a[0]<=z<=b[0]:
                t=(z-a[0])/(b[0]-a[0]);t=t*t*(3-2*t)
                return a[1]*(1-t)+b[1]*t,a[2]*(1-t)+b[2]*t
        return profile[-1][1:]
    for j in range(nv+1):
        z=-.46+j/nv*.61;rx,ry=profile_at(z)
        for i in range(nu+1):
            a=i/nu*TAU;x=math.sin(a)*rx;y=.075-math.cos(a)*ry
            zz=z-.026*math.sin(a)**2*max(0,(z+.1)/.25)
            verts.append((x,y,zz));uv.append((i/nu,j/nv))
    for j in range(nv):
        for i in range(nu):
            a=j*(nu+1)+i;faces.append((a,a+1,a+nu+2,a+nu+1))
    cloth_objects.append(_mesh('Cloth_CoatShoulders',verts,faces,mats['coat'],cloth_col,uv))
    # Chest knit is a shallow, rounded panel rather than an opaque neck plug.
    verts=[];faces=[];uv=[]
    for j in range(19):
        t=j/18;z=-.46+t*.52;half=.31-.175*t
        for i in range(21):
            u=i/20;x=(u-.5)*2*half
            y=-.193+.027*(x/half)**2+.0025*math.sin(u*math.pi*48)
            verts.append((x,y,z));uv.append((u,t))
    for j in range(18):
        for i in range(20):
            a=j*21+i;faces.append((a,a+1,a+22,a+21))
    cloth_objects.append(_mesh('Cloth_BlackKnitChest',verts,faces,mats['knit'],cloth_col,uv))
    for side in (-1,1):
        # A turned wool collar/lapel with a broad roll, not a planar polygon.
        # The outer boundary preserves the tailored notch while the inner fold
        # rises off the chest and relaxes towards its lower attachment.
        stations=[
            (0, .125,.215,-.070,.182),
            (.18,.151,.292,-.120,.060),
            (.42,.178,.432,-.164,-.120),
            (.52,.184,.370,-.179,-.168),
            (.66,.194,.400,-.196,-.260),
            (1,.214,.270,-.217,-.430),
        ]
        def lapel_point(u,t):
            for k in range(len(stations)-1):
                a,b=stations[k],stations[k+1]
                if t<=b[0]:
                    s=max(0,(t-a[0])/(b[0]-a[0]));s=s*s*(3-2*s)
                    inner,outer,front,z=[a[j]*(1-s)+b[j]*s for j in range(1,5)]
                    break
            roll=(.014+.018*math.sin(math.pi*t))*math.sin(math.pi*u)**1.3
            x=side*(inner+(outer-inner)*u)
            # Follow the shoulder section towards the sides. A constant front
            # depth previously left the outer lapel suspended like cardboard.
            rx,ry=profile_at(min(.15,z))
            chest_y=.075-ry*math.sqrt(max(.01,1-min(.995,abs(x)/rx)**2))
            y=chest_y-.016-roll
            z+=.007*math.sin(math.pi*u)*math.cos(t*4+side*.4)
            return Vector((x,y,z))
        verts=[];faces=[];uv=[];nu,nv=16,42
        for j in range(nv+1):
            t=j/nv
            for i in range(nu+1):
                u=i/nu;verts.append(tuple(lapel_point(u,t)));uv.append((u,t))
        for j in range(nv):
            for i in range(nu):
                a=j*(nu+1)+i;f=(a,a+1,a+nu+2,a+nu+1)
                faces.append(f if side<0 else tuple(reversed(f)))
        lapel=_mesh('Cloth_CoatLapel_'+str(side),verts,faces,mats['coat'],cloth_col,uv)
        solid=lapel.modifiers.new('Wool lapel thickness','SOLIDIFY');solid.thickness=.022;solid.offset=0
        bevel=lapel.modifiers.new('Soft turned lapel edge','BEVEL');bevel.width=.008;bevel.segments=4
        cloth_objects.append(lapel)
        seam=[lapel_point(.975,j/60)+Vector((0,-.0035,0)) for j in range(61)]
        cloth_objects.append(_tube_mesh('Cloth_LapelSeam_'+str(side),seam,.0012,mats['coat'],cloth_col,5))
    plaid=_plaid_material(mats['scarf_base'],mats['scarf_dark'],mats['scarf_red'])
    verts=[];faces=[];uv=[];nu,nv=88,24
    for i in range(nu+1):
        a=i/nu*TAU
        for j in range(nv+1):
            b=j/nv*TAU
            # Offset broad folds form a loose wrap with a gentle central dip.
            # Small amplitudes retain outward winding fixed in the first QA.
            fold=.006*math.cos(b*3+a*2+.35)+.003*math.sin(b*5-a*2)
            r=.171+(.039+fold)*math.cos(b)
            center_z=.142-.018*math.cos(a+.2)+.009*math.sin(a*2+.5)
            verts.append((math.sin(a)*r,.023-math.cos(a)*r*.89,
                          center_z+(.049+fold)*math.sin(b)))
            uv.append((i/nu*5,j/nv))
    for i in range(nu):
        for j in range(nv):
            a=i*(nv+1)+j;faces.append((a,a+1,a+nv+2,a+nv+1))
    cloth_objects.append(_mesh('Cloth_ScarfNeckWrap',verts,[tuple(reversed(f)) for f in faces],plaid,cloth_col,uv))
    for side in (-1,1):
        points=([(-.104,-.083,.170),(-.143,-.237,.040),
                 (-.197,-.230,-.218),(-.195,-.213,-.490)] if side<0 else
                [(.132,-.080,.171),(.149,-.233,.044),
                 (.151,-.225,-.220),(.128,-.211,-.456)])
        def scarf_point(u,t):
            p=_bezier(points,t)
            width=(.216 if side<0 else .205)+.016*math.sin(t*math.pi)
            centered=u-.5
            # Broad fabric drapes onto the chest, with shallow folds instead of
            # two raised corrugated straps. The two tails have different paths.
            fold=.008*math.sin(u*math.pi*2.1+t*2.3+side*.6)
            fold+=.005*math.sin(u*math.pi+t*3.1)
            twist=.013*math.sin(t*3.4+side*.8)*centered
            x=centered*width+.006*math.sin(t*5+side)*math.sin(u*math.pi)
            y=fold-.014*math.sin(u*math.pi)+.031*(centered*2)**2+twist
            z=.008*math.sin(u*math.pi*2+t*3+side*.7)*(.3+.7*t)
            return p+Vector((x,y,z))
        verts=[];faces=[];uv=[];nu,nv=24,48
        for j in range(nv+1):
            t=j/nv
            for i in range(nu+1):
                u=i/nu;q=scarf_point(u,t)
                verts.append(tuple(q));uv.append((u,t*4.2))
        for j in range(nv):
            for i in range(nu):
                a=j*(nu+1)+i;faces.append((a,a+nu+1,a+nu+2,a+1))
        scarf=_mesh('Cloth_ScarfTail_'+str(side),verts,faces,plaid,cloth_col,uv)
        solid=scarf.modifiers.new('Woven scarf edge thickness','SOLIDIFY');solid.thickness=.009;solid.offset=0
        cloth_objects.append(scarf)
        for j in range(15):
            p=scarf_point(j/14,1)
            tip=p+Vector((math.sin(j*1.7)*.006,-.004,-.028-.01*math.sin(j*2.1)**2))
            cloth_objects.append(_tube_mesh(f'Cloth_ScarfFringe_{side}_{j:02d}',[p,p.lerp(tip,.45),tip],.0014,
                                            mats['scarf_dark'] if j%5==0 else mats['scarf_base'],cloth_col,5))

    all_objects=head_objects+cloth_objects+offline_hair
    for obj in head_objects:
        obj['attachment']='head'
    for obj in cloth_objects:
        obj['attachment']='bust'
    for obj in offline_hair:
        obj['attachment']='head'
    return {'head_objects':head_objects,'cloth_objects':cloth_objects,
            'offline_hair':offline_hair,'web_objects':head_objects+cloth_objects,
            'objects':all_objects,'collections':cols}
