"""Personal objects for the walnut desk reconstruction. Blender 4.5, metres."""
import bpy
import math
import random
from mathutils import Vector
from desk_kit import mat, assign, box, ball, cylinder, tube, rod, text, group_since


def _mesh(name, vertices, faces, material, smooth=True):
    data = bpy.data.meshes.new(name + ' mesh')
    data.from_pydata(vertices, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    assign(obj, material)
    if smooth:
        for face in data.polygons:
            face.use_smooth = True
    return obj


def _lathe(name, center, profile, material, segments=80):
    """A continuous radial cross-section; include its inner wall in profile."""
    vertices = []
    for radius, height in profile:
        for j in range(segments):
            a = j * math.tau / segments
            vertices.append((center[0] + radius * math.cos(a),
                             center[1] + radius * math.sin(a), center[2] + height))
    faces = []
    for i in range(len(profile) - 1):
        for j in range(segments):
            k = (j + 1) % segments
            faces.append((i*segments+j, i*segments+k, (i+1)*segments+k,
                          (i+1)*segments+j))
    return _mesh(name, vertices, faces, material)


def _rounded_ring(width, depth, radius, z, steps=12):
    points = []
    # Counter-clockwise rounded rectangle in the XY plane.
    for cx, cy, start in [(width/2-radius, depth/2-radius, 0),
                           (-width/2+radius, depth/2-radius, 90),
                           (-width/2+radius, -depth/2+radius, 180),
                           (width/2-radius, -depth/2+radius, 270)]:
        for n in range(steps + 1):
            a = math.radians(start + n*90/steps)
            points.append((cx+radius*math.cos(a), cy+radius*math.sin(a), z))
    return points


def _tray(name, center, width, depth, material):
    # A real, open basin, with eased outer wall, rolled rim and inset floor.
    profile = [(width-.012, depth-.012, .032, 0),
               (width, depth, .040, .006),
               (width, depth, .040, .029),
               (width-.006, depth-.006, .039, .035),
               (width-.025, depth-.025, .030, .035),
               (width-.034, depth-.034, .027, .029),
               (width-.044, depth-.044, .025, .014)]
    vertices=[]
    for w, d, r, z in profile:
        vertices.extend([(p[0]+center[0], p[1]+center[1], p[2]+center[2])
                         for p in _rounded_ring(w,d,r,z)])
    count=len(vertices)//len(profile)
    faces=[]
    for i in range(len(profile)-1):
        for j in range(count):
            k=(j+1)%count
            faces.append((i*count+j,i*count+k,(i+1)*count+k,(i+1)*count+j))
    faces.append(tuple(reversed(range(count))))
    faces.append(tuple((len(profile)-1)*count+j for j in range(count)))
    obj=_mesh(name,vertices,faces,material)
    mod=obj.modifiers.new('Continuous rounded tray normals','WEIGHTED_NORMAL')
    return obj


def _wood(name, dark, light):
    material=mat(name,light,.36)
    nodes=material.node_tree.nodes
    links=material.node_tree.links
    bsdf=nodes.get('Principled BSDF')
    tex=nodes.new('ShaderNodeTexNoise');tex.inputs['Scale'].default_value=3.6
    tex.inputs['Detail'].default_value=3;tex.inputs['Roughness'].default_value=.7
    coord=nodes.new('ShaderNodeTexCoord')
    mapping=nodes.new('ShaderNodeVectorMath');mapping.operation='MULTIPLY'
    mapping.inputs[1].default_value=(2.5,75,24)
    links.new(coord.outputs['Generated'],mapping.inputs[0]);links.new(mapping.outputs[0],tex.inputs['Vector'])
    ramp=nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position=.18;ramp.color_ramp.elements[0].color=(*dark,1)
    ramp.color_ramp.elements[1].position=.84;ramp.color_ramp.elements[1].color=(*light,1)
    links.new(tex.outputs['Fac'],ramp.inputs[0]);links.new(ramp.outputs[0],bsdf.inputs['Base Color'])
    bump=nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.10;bump.inputs['Distance'].default_value=.001
    links.new(tex.outputs['Fac'],bump.inputs['Height']);links.new(bump.outputs[0],bsdf.inputs['Normal'])
    return material


def _surface_noise(material, scale=180, strength=.12, distance=.001):
    nodes=material.node_tree.nodes;links=material.node_tree.links
    tex=nodes.new('ShaderNodeTexNoise');tex.inputs['Scale'].default_value=scale
    bump=nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=strength;bump.inputs['Distance'].default_value=distance
    links.new(tex.outputs['Fac'],bump.inputs['Height']);links.new(bump.outputs[0],nodes.get('Principled BSDF').inputs['Normal'])


def _leaf(name, start, end, width, material, vein_material, twist=0, sag=.028):
    """Thin broad lanceolate blade with curved midrib and cupped margins."""
    start=Vector(start);end=Vector(end);axis=end-start
    across=Vector((axis.y,-axis.x,0)).normalized()
    if across.length < .1:
        across=Vector((1,0,0))
    up=Vector((0,0,1))
    across=(across*math.cos(twist)+up*math.sin(twist)).normalized()
    def surface(t,s):
        envelope=math.sin(math.pi*t)**.70
        # Slightly asymmetric, naturally wavy leaf margins and curled tip.
        breadth=width*envelope*(1+.065*math.sin(t*math.pi*5+s*.8))
        center=start+axis*t+up*(sag*math.sin(math.pi*t)-.023*t**5)
        return center+across*(s*breadth)+up*(.020*envelope*s*s+.008*math.sin(t*math.pi*2)*s)
    n,m=24,12
    vertices=[tuple(surface(i/n,-1+2*j/m)) for i in range(n+1) for j in range(m+1)]
    faces=[]
    for i in range(n):
        for j in range(m):
            a=i*(m+1)+j;faces.append((a,a+1,a+m+2,a+m+1))
    obj=_mesh(name,vertices,faces,material)
    solid=obj.modifiers.new('Leaf cuticle','SOLIDIFY');solid.thickness=.00045
    sub=obj.modifiers.new('Soft continuous leaf surface','SUBSURF');sub.levels=1
    tube(name+' central vein',[tuple(surface(t,0)+up*.0010) for t in [0,.16,.33,.50,.68,.84,1]],.00095,vein_material)
    for t in [.23,.37,.51,.65,.77]:
        for side in [-1,1]:
            pts=[tuple(surface(t,0)+up*.0011),
                 tuple(surface(t+.06,side*.42)+up*.0011),
                 tuple(surface(min(.97,t+.13),side*.86)+up*.0011)]
            tube(name+' lateral vein',pts,.00032,vein_material)
    return obj


def _coffee(materials):
    ceramic,coffee,foam=materials
    x,y,z=-.90,-.10,.793
    _lathe('Coffee | wide shallow ceramic saucer',(x,y,z),
           [(0,0),(.045,0),(.071,.003),(.076,.006),(.076,.009),
            (.070,.010),(.050,.006),(.029,.004),(0,.004)],ceramic)
    _lathe('Coffee | ceramic cup with visible inner wall',(x,y,z+.009),
           [(0,0),(.025,0),(.031,.005),(.035,.025),(.039,.065),(.042,.083),
            (.041,.086),(.037,.086),(.036,.080),(.033,.045),(.028,.013),(0,.012)],ceramic)
    tube('Coffee | curved handle',[(x-.036,y,z+.035),(x-.061,y,z+.027),
         (x-.072,y,z+.052),(x-.066,y,z+.077),(x-.041,y,z+.080)],.0065,ceramic)
    cylinder('Coffee | espresso surface',(x,y,z+.086),.036,.0009,coffee,vertices=80)
    # Fine cream ring around the coffee, and a restrained crema arc.
    tube('Coffee | crema along cup edge',[(x+.033*math.cos(i*math.tau/64),y+.033*math.sin(i*math.tau/64),z+.0867)
         for i in range(65)],.0014,foam)
    tube('Coffee | milk swirl',[(x+.020*math.cos(a),y+.012*math.sin(a),z+.0870)
         for a in [i*.16 for i in range(20)]],.0009,foam)


def _notebook(materials):
    cover,paper,ribbon,ink=materials
    x,y,z=-.67,-.28,.802
    box('Notebook | warm linen bottom cover',(x,y,z),(.225,.145,.005),cover,.009)
    box('Notebook | cream page block',(x+.003,y,z+.013),(.212,.132,.021),paper,.006)
    box('Notebook | warm linen top cover',(x,y,z+.026),(.225,.145,.005),cover,.009)
    box('Notebook | cloth bound spine',(x-.109,y,z+.013),(.009,.144,.026),cover,.004)
    for i in range(8):
        zz=z+.0065+i*.0022
        tube('Notebook | visible page edge',[(x-.095,y-.0664,zz),(x+.098,y-.0664,zz)],.00019,ribbon)
    box('Notebook | elastic closure',(x+.080,y,z+.029),(.005,.132,.0013),ribbon,.001)
    tube('Notebook | ribbon bookmark',[(x-.038,y-.015,z+.007),(x-.038,y-.078,z+.008),
         (x-.032,y-.092,z+.006)],.0015,ribbon)
    text('Notebook | cover imprint','NOTES',(x-.047,y-.040,z+.029),.010,ink,rot=(0,0,0),align='LEFT')


def _tray_contents(materials):
    wood,aluminum,white,graphite,glass,lens,ring=materials
    x,y,z=.74,-.29,.794
    _tray('Valet tray | solid walnut basin',(x,y,z),.48,.29,wood)
    # These three items are spatially separated within the basin.
    px,py,pz=x-.142,y+.012,z+.023
    box('Phone | graphite titanium enclosure',(px,py,pz),(.087,.174,.009),ring,.011)
    box('Phone | matte graphite back glass',(px,py,pz+.005),(.083,.169,.002),graphite,.010)
    box('Phone | square camera island',(px-.018,py+.056,pz+.009),(.045,.047,.006),graphite,.011)
    for dx,dy in [(-.010,-.010),(.009,.009),(-.010,.011)]:
        cylinder('Phone | polished camera lens ring',(px-.018+dx,py+.056+dy,pz+.014),.0092,.005,ring,vertices=40)
        cylinder('Phone | optical lens',(px-.018+dx,py+.056+dy,pz+.017),.0075,.0014,lens,vertices=40)
        cylinder('Phone | lens internal reflection',(px-.020+dx,py+.054+dy,pz+.0178),.0028,.0003,glass,vertices=24)
    cylinder('Phone | flash',(px-.006,py+.046,pz+.013),.0036,.001,white,vertices=24)
    box('Phone | power button',(px+.044,py+.020,pz),(.0018,.023,.003),ring,.0008)
    # Silver portable charger with two ports on its front edge.
    cx,cy,cz=x+.007,y-.006,z+.034
    box('Power bank | anodized aluminum body',(cx,cy,cz),(.107,.154,.032),aluminum,.014)
    box('Power bank | softly inset end cap',(cx,cy-.076,cz),(.083,.002,.023),white,.008)
    box('Power bank | USB C recess',(cx-.020,cy-.078,cz),(.014,.001,.006),graphite,.002)
    box('Power bank | USB A recess',(cx+.011,cy-.078,cz),(.020,.001,.008),graphite,.0018)
    for i in range(4):
        ball('Power bank | charge level indicator',(cx+.035,cy-.04+i*.007,cz+.0162),(.001,.001,.0004),white)
    text('Power bank | small label','20 000',(cx,cy+.032,cz+.0163),.006,graphite,rot=(0,0,0))
    # Earbud case closed, lid seam wraps around all sides.
    ex,ey,ez=x+.143,y+.009,z+.038
    box('Earbuds | porcelain white case',(ex,ey,ez),(.067,.058,.045),white,.021)
    box('Earbuds | lid parting seam',(ex,ey,ez+.008),(.0672,.0582,.0007),ring,.016)
    box('Earbuds | glossy rounded lid',(ex,ey,ez+.016),(.067,.058,.015),white,.010)
    ball('Earbuds | status indicator',(ex,ey-.0293,ez+.004),(.0011,.0004,.0011),graphite)


def _plant(materials):
    pot,soil,stem,leaf_dark,leaf_light,vein=materials
    x,y,z=.85,.61,.99
    _lathe('Plant | dark glazed tapered planter',(x,y,z),
           [(0,0),(.065,0),(.071,.010),(.085,.145),(.084,.154),
            (.077,.154),(.075,.142),(.062,.015),(0,.015)],pot)
    cylinder('Plant | soil',(x,y,z+.141),.075,.006,soil)
    rng=random.Random(38)
    for i in range(24):
        a=rng.random()*math.tau;r=.065*math.sqrt(rng.random())
        ball('Plant | mineral soil grain',(x+r*math.cos(a),y+r*math.sin(a),z+.146),
             (.0032,.0027,.002),soil)
    leaves=[((.82,.60,1.40),(.61,.56,1.52),.082,-.28),
            ((.84,.63,1.47),(.76,.60,1.625),.075,.12),
            ((.87,.64,1.44),(1.08,.63,1.57),.092,-.30),
            ((.87,.61,1.39),(1.11,.47,1.42),.093,-.25),
            ((.83,.57,1.37),(.66,.40,1.43),.089,.36),
            ((.88,.64,1.33),(1.12,.66,1.29),.090,-.10),
            ((.81,.63,1.31),(.60,.68,1.37),.083,.23),
            ((.86,.61,1.29),(.99,.44,1.23),.078,-.38),
            ((.86,.66,1.41),(.92,.83,1.57),.073,.15),
            ((.83,.59,1.31),(.70,.44,1.22),.081,.05)]
    for i,(root,tip,width,twist) in enumerate(leaves):
        middle=((x+root[0])/2,(y+root[1])/2,root[2]-.075)
        tube('Plant | arching petiole %02d'%i,[(x+.010*math.sin(i),y+.008*math.cos(i),z+.135),middle,root],.0030,stem)
        _leaf('Plant | curved blade %02d'%i,root,tip,width,leaf_dark if i%3 else leaf_light,vein,twist)


def _figurine(materials):
    sage,dark,pale=materials
    x,y,z=.02,.14,.966
    cylinder('Figurine | charcoal ceramic dish',(x,y,z+.016),.037,.027,dark)
    cylinder('Figurine | inset pale sand',(x,y,z+.031),.032,.002,pale)
    # Tiny sleepy pear-shaped plant spirit, deliberately an actual figurine.
    ball('Figurine | sage body',(x-.005,y,z+.049),(.023,.017,.023),sage)
    ball('Figurine | resting head',(x+.010,y-.010,z+.061),(.020,.017,.016),pale)
    ball('Figurine | small foot',(x+.024,y-.004,z+.041),(.009,.007,.007),pale)
    tube('Figurine | closed eye',[(x+.008,y-.027,z+.063),(x+.012,y-.028,z+.061),(x+.016,y-.027,z+.063)],.00065,dark)
    tube('Figurine | tiny sprout',[(x-.010,y,z+.067),(x-.014,y,z+.082),(x-.005,y,z+.085)],.0017,sage)


def _shelf_accessories(materials):
    black,metal,cream,paper,book_a,book_b=materials
    x,y,z=1.07,.72,1.65
    box('Flip clock | heavy rectangular base',(x,y,z+.014),(.288,.120,.028),black,.008)
    rod('Flip clock | left upright',(x-.130,y,z+.020),(x-.130,y,z+.217),.006,metal)
    rod('Flip clock | right upright',(x+.130,y,z+.020),(x+.130,y,z+.217),.006,metal)
    rod('Flip clock | spindle',(x-.13,y,z+.135),(x+.13,y,z+.135),.006,metal)
    for i,digit in enumerate(['4','55']):
        dx=-.065 if i==0 else .060
        box('Flip clock | upper black card '+digit,(x+dx,y-.008,z+.179),(.111,.014,.079),black,.005)
        box('Flip clock | lower black card '+digit,(x+dx,y-.009,z+.095),(.111,.015,.079),black,.005)
        # Text is front-facing and the fine horizontal hinge visibly cuts it.
        text('Flip clock | white numerals '+digit,digit,(x+dx,y-.018,z+.139),.090,cream)
        tube('Flip clock | horizontal split '+digit,[(x+dx-.054,y-.019,z+.136),(x+dx+.054,y-.019,z+.136)],.0013,black)
        for side in [-1,1]:
            cylinder('Flip clock | card pivot',(x+dx+side*.049,y-.020,z+.137),.004,.005,metal,rot=(math.pi/2,0,0),vertices=24)
        for j in range(4):
            box('Flip clock | stacked rear card',(x+dx,y+.006+j*.004,z+.182+j*.003),(.106,.002,.078),black,.002)
    # Two slim books in an orderly stack beside the flip clock.
    bx=1.30;by=.75;bz=1.655
    for i,(w,d,h,cover) in enumerate([(.16,.13,.024,book_a),(.145,.126,.020,book_b)]):
        zz=bz+i*.025
        box('Shelf book | page block %d'%i,(bx,by,zz+h/2),(w-.005,d-.007,h-.005),paper,.0015)
        for dz in [.0015,h-.0015]:
            box('Shelf book | cloth cover %d'%i,(bx,by,zz+dz),(w,d,.003),cover,.0015)
        box('Shelf book | spine %d'%i,(bx,by-.063,zz+h/2),(w,.004,h),cover,.002)
    text('Shelf book | spine title','THE QUIET ROOM',(bx,by-.066,bz+.012),.007,cream)


def _chair_base(materials):
    frame,mesh_mat,plastic=materials
    x,y=-.76,-.90
    cylinder('Chair | hydraulic lift column',(x,y,.272),.032,.34,frame)
    cylinder('Chair | central base hub',(x,y,.113),.06,.06,frame)
    for j in range(5):
        a=j*math.tau/5+.20;ex=x+.29*math.cos(a);ey=y+.29*math.sin(a)
        rod('Chair | five-star base spoke',(x,y,.126),(ex,ey,.069),.020,frame)
        cylinder('Chair | caster swivel',(ex,ey,.065),.014,.042,frame)
        for side in [-1,1]:
            cylinder('Chair | twin caster wheel',(ex+side*.013,ey,.032),.032,.022,plastic,rot=(0,math.pi/2,0),vertices=24)
    rod('Chair | right armrest stem',(x+.247,y-.035,.427),(x+.247,y-.035,.671),.017,frame)
    box('Chair | sculpted right arm pad',(x+.245,y-.044,.691),(.088,.295,.042),plastic,.035)


def _chair(materials):
    frame,mesh_mat,plastic=materials
    x,y=-.76,-.90
    _chair_base(materials)
    # A fragment of the foreground chair: curved mesh seat and a narrow back.
    # Its highest part remains below the main monitors and outside the desk.
    box('Chair | under-seat frame',(x,y,.445),(.47,.44,.047),frame,.065)
    n=24;m=32;vertices=[]
    for i in range(n+1):
        yy=-.205+.41*i/n
        for j in range(m+1):
            xx=-.217+.434*j/m
            zz=.473+.027*(abs(xx)/.217)**3+.015*(abs(yy)/.205)**3
            vertices.append((x+xx,y+yy,zz))
    faces=[]
    for i in range(n):
        for j in range(m):
            a=i*(m+1)+j;faces.append((a,a+1,a+m+2,a+m+1))
    _mesh('Chair | tensioned woven mesh seat',vertices,faces,mesh_mat)
    perimeter=[(x+p[0],y+p[1],.497) for p in _rounded_ring(.463,.434,.055,0)]
    tube('Chair | rounded seat perimeter',perimeter+[perimeter[0]],.012,frame)
    # Real fine weave on the seat catches the daylight without a solid blob.
    for j in range(60):
        xx=-.207+j*.0070
        pts=[]
        for i in range(8):
            yy=-.194+i*.388/7
            zz=.474+.027*(abs(xx)/.217)**3+.015*(abs(yy)/.205)**3
            pts.append((x+xx,y+yy,zz))
        tube('Chair | fine longitudinal seat weave',pts,.00070,plastic)
    # Visible padded left armrest, echoing the reference photograph.
    rod('Chair | armrest stem',(x-.247,y-.035,.427),(x-.247,y-.035,.671),.017,frame)
    box('Chair | sculpted left arm pad',(x-.245,y-.044,.691),(.088,.295,.042),plastic,.035)
    # Back occupies only the extreme foreground, lower than the desktop.
    by=y-.205
    tube('Chair | curved back perimeter',[(x-.23,by,.48),(x-.24,by-.035,.63),
         (x-.19,by-.09,.88),(x,by-.105,.90),(x+.19,by-.09,.88),
         (x+.24,by-.035,.63),(x+.23,by,.48)],.013,frame)
    for j in range(52):
        xx=-.210+j*.0082
        taper=1-(abs(xx)/.26)**3
        pts=[(x+xx,by-.010,.51),(x+xx,by-.034,.63),
             (x+xx*.94,by-.074,.76),(x+xx*.84,by-.094,.865+.02*taper)]
        tube('Chair | taut back mesh strand',pts,.00085,mesh_mat)
    for i in range(26):
        t=i/25;zz=.52+.345*t;yy=by-.012-.083*t
        half=.219-.035*t
        tube('Chair | back cross weave',[(x-half,yy,zz),(x,yy-.010,zz+.008),(x+half,yy,zz)],.00065,plastic)


def build():
    previous=set(bpy.data.objects)
    walnut=_wood('Objects | oiled walnut',(.038,.014,.007),(.19,.075,.028))
    charcoal=mat('Objects | graphite soft touch',(.025,.031,.034),.47)
    graphite=mat('Objects | matte smoked titanium',(.039,.051,.054),.40,.35)
    black=mat('Objects | clock card black',(.015,.018,.020),.6)
    silver=mat('Objects | bead blasted aluminum',(.48,.51,.52),.34,.75)
    titanium=mat('Objects | polished dark metal',(.10,.13,.14),.23,.85)
    white=mat('Objects | porcelain polymer',(.79,.80,.78),.24)
    paper=mat('Objects | book ivory paper',(.68,.62,.49),.84)
    cream=mat('Objects | warm white lettering',(.74,.75,.69),.75)
    linen=mat('Objects | oatmeal book cloth',(.43,.31,.20),.9);_surface_noise(linen,200,.20,.0011)
    ribbon=mat('Objects | faded taupe binding',(.22,.15,.10),.92)
    ceramic=mat('Objects | smoky glazed stoneware',(.17,.16,.13),.28,.15);_surface_noise(ceramic,190,.15,.0008)
    coffee=mat('Objects | espresso crema brown',(.085,.028,.009),.21)
    foam=mat('Objects | golden crema',(.36,.19,.065),.47)
    glass=mat('Objects | lens blue highlight',(.016,.041,.048),.14,.7)
    lens=mat('Objects | black optical glass',(.004,.012,.018),.1,.35)
    pot=mat('Objects | dark celadon planter',(.062,.096,.069),.26);_surface_noise(pot,160,.08,.0008)
    soil=mat('Objects | dark potting soil',(.022,.014,.009),1);_surface_noise(soil,80,.7,.004)
    stem=mat('Objects | green petiole',(.082,.15,.039),.58)
    leaf_dark=mat('Objects | deep living leaf',(.023,.094,.025),.33)
    leaf_light=mat('Objects | light living leaf',(.047,.136,.041),.37)
    vein=mat('Objects | fine leaf veins',(.068,.145,.040),.56)
    for leaf in [leaf_dark,leaf_light]:
        leaf.node_tree.nodes.get('Principled BSDF').inputs['Subsurface Weight'].default_value=.045
        _surface_noise(leaf,95,.08,.00035)
    sage=mat('Objects | sage ornament glaze',(.36,.48,.20),.42)
    pale=mat('Objects | pale green ornament',(.62,.66,.36),.48)
    book_a=mat('Objects | muted olive book cloth',(.16,.19,.13),.88)
    book_b=mat('Objects | terracotta book cloth',(.28,.12,.075),.88)
    chairmesh=mat('Objects | charcoal woven mesh',(.026,.032,.032),.85)
    chairframe=mat('Objects | graphite chair frame',(.012,.016,.017),.42)
    chairpad=mat('Objects | charcoal chair upholstery',(.020,.025,.026),.72);_surface_noise(chairpad,150,.2,.0009)
    _coffee((ceramic,coffee,foam))
    _notebook((linen,paper,ribbon,charcoal))
    _tray_contents((walnut,silver,white,graphite,glass,lens,titanium))
    _plant((pot,soil,stem,leaf_dark,leaf_light,vein))
    _figurine((sage,charcoal,pale))
    _shelf_accessories((black,titanium,cream,paper,book_a,book_b))
    _chair((chairframe,chairmesh,chairpad))
    return group_since('03 Objects',previous)
