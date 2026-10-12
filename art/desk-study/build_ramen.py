"""Editable tonkotsu ramen, built entirely from geometry and procedural materials.

Import in Blender and call build(location=(-.18, -.285, .797), yaw=.10).
The root's origin is the exact lowest point of the ceramic foot.  No interaction,
render, camera, or scene-save operations are performed by this module.
"""
import math
import random

import bpy
from mathutils import Euler, Vector

PREFIX = 'Ramen | '
COLLECTION = '15 Ramen lunch'
TAU = math.tau


def _mat(name, color, rough=.35, noise=0.0, subsurface=0.0):
    name = PREFIX + name
    material = bpy.data.materials.get(name)
    if material:
        return material
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    material.diffuse_color = (*color, 1)
    nt = material.node_tree
    p = nt.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = (*color, 1)
    p.inputs['Roughness'].default_value = rough
    p.inputs['Subsurface Weight'].default_value = subsurface
    if subsurface:
        p.inputs['Subsurface Radius'].default_value = (.004, .002, .001)
    if noise:
        tex = nt.nodes.new('ShaderNodeTexNoise')
        tex.inputs['Scale'].default_value = 155
        tex.inputs['Detail'].default_value = 3.0
        tex.inputs['Roughness'].default_value = .72
        ramp = nt.nodes.new('ShaderNodeValToRGB')
        ramp.color_ramp.elements[0].position = .12
        ramp.color_ramp.elements[0].color = tuple(c * (1-noise) for c in color) + (1,)
        ramp.color_ramp.elements[1].position = .88
        ramp.color_ramp.elements[1].color = tuple(min(c*(1+noise), 1) for c in color) + (1,)
        bump = nt.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = min(noise, .35)
        bump.inputs['Distance'].default_value = .00013
        nt.links.new(tex.outputs['Fac'], ramp.inputs[0])
        nt.links.new(ramp.outputs['Color'], p.inputs['Base Color'])
        nt.links.new(tex.outputs['Fac'], bump.inputs['Height'])
        nt.links.new(bump.outputs['Normal'], p.inputs['Normal'])
    return material


def _ceramic_material():
    material = _mat('ivory porcelain with cobalt brush stripes', (.76, .735, .64), .20)
    nt = material.node_tree
    if nt.nodes.get('Cobalt vertical brush stripes'):
        return material
    p = nt.nodes.get('Principled BSDF')
    p.inputs['Coat Weight'].default_value = .32
    p.inputs['Coat Roughness'].default_value = .17
    coord = nt.nodes.new('ShaderNodeTexCoord')
    separate = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(coord.outputs['Object'], separate.inputs[0])
    angle = nt.nodes.new('ShaderNodeMath'); angle.operation='ARCTAN2'
    nt.links.new(separate.outputs['Y'], angle.inputs[0])
    nt.links.new(separate.outputs['X'], angle.inputs[1])
    frequency = nt.nodes.new('ShaderNodeMath'); frequency.operation='MULTIPLY'; frequency.inputs[1].default_value=36
    nt.links.new(angle.outputs[0], frequency.inputs[0])
    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value=240
    noise.inputs['Detail'].default_value=3
    nt.links.new(coord.outputs['Object'], noise.inputs['Vector'])
    small = nt.nodes.new('ShaderNodeMath'); small.operation='MULTIPLY'; small.inputs[1].default_value=.6
    nt.links.new(noise.outputs['Fac'], small.inputs[0])
    add = nt.nodes.new('ShaderNodeMath'); add.operation='ADD'
    nt.links.new(frequency.outputs[0],add.inputs[0]);nt.links.new(small.outputs[0],add.inputs[1])
    sine = nt.nodes.new('ShaderNodeMath');sine.operation='SINE';nt.links.new(add.outputs[0],sine.inputs[0])
    ramp = nt.nodes.new('ShaderNodeValToRGB');ramp.name='Cobalt vertical brush stripes'
    ramp.color_ramp.elements[0].position=.79
    ramp.color_ramp.elements[0].color=(.77,.75,.67,1)
    ramp.color_ramp.elements[1].position=.85
    ramp.color_ramp.elements[1].color=(.020,.11,.20,1)
    nt.links.new(sine.outputs[0],ramp.inputs[0]);nt.links.new(ramp.outputs['Color'],p.inputs['Base Color'])
    bump=nt.nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.075;bump.inputs['Distance'].default_value=.00005
    nt.links.new(noise.outputs['Fac'],bump.inputs['Height']);nt.links.new(bump.outputs['Normal'],p.inputs['Normal'])
    return material


class _Maker:
    def __init__(self, root, collection):
        self.root = root
        self.collection = collection
        self.batches = {}

    def obj(self, name, data, materials):
        obj = bpy.data.objects.new(PREFIX + name, data)
        self.collection.objects.link(obj)
        obj.parent = self.root
        obj['desk_prop'] = 'ramen'
        obj['interaction_state'] = 'none'
        for material in materials:
            data.materials.append(material)
        return obj

    def mesh(self, name, vertices, faces, materials, indices=None, smooth=True):
        data = bpy.data.meshes.new(PREFIX + name + ' mesh')
        data.from_pydata(vertices, [], faces)
        data.update()
        obj = self.obj(name, data, materials)
        for i, face in enumerate(data.polygons):
            face.use_smooth = smooth
            if indices:
                face.material_index = indices[i]
        return obj

    def curves(self, name, paths, radius, material, resolution=3):
        curve = bpy.data.curves.new(PREFIX + name + ' editable curves', 'CURVE')
        curve.dimensions='3D'
        curve.resolution_u=4
        curve.bevel_depth=radius
        curve.bevel_resolution=resolution
        curve.use_fill_caps=True
        for path in paths:
            spline=curve.splines.new('POLY')
            spline.points.add(len(path)-1)
            for point, coordinates in zip(spline.points, path):
                point.co=(*coordinates,1)
        return self.obj(name, curve, [material])

    def append(self, name, material, vertices, faces):
        key=(name,material.name)
        verts, polygons=self.batches.setdefault(key, ([],[]))
        first=len(verts)
        verts.extend(vertices)
        polygons.extend(tuple(first+i for i in face) for face in faces)

    def ellipsoid(self, name, center, scale, material, rotation=None, rings=6, segments=10):
        # Two explicit poles avoid duplicated pole vertices and zero-area faces.
        def point(x,y,z):
            p=Vector((x*scale[0],y*scale[1],z*scale[2]))
            if rotation is not None:p=rotation@p
            return tuple(Vector(center)+p)
        vertices=[point(0,0,-1)]
        for i in range(1,rings):
            a=-math.pi/2+math.pi*i/rings
            for j in range(segments):
                t=TAU*j/segments
                vertices.append(point(math.cos(a)*math.cos(t),math.cos(a)*math.sin(t),math.sin(a)))
        top=len(vertices);vertices.append(point(0,0,1))
        faces=[]
        for j in range(segments):faces.append((0,1+(j+1)%segments,1+j))
        for i in range(rings-2):
            s=1+i*segments;n=s+segments
            for j in range(segments):faces.append((s+j,s+(j+1)%segments,n+(j+1)%segments,n+j))
        for j in range(segments):faces.append((top,1+(rings-2)*segments+j,1+(rings-2)*segments+(j+1)%segments))
        self.append(name,material,vertices,faces)

    def torus(self, name, center, major, minor, material, rotation=None, segments=12, tube_segments=6, squash=1.0):
        vertices=[]
        for i in range(segments):
            a=TAU*i/segments
            for j in range(tube_segments):
                b=TAU*j/tube_segments
                p=Vector(((major+minor*math.cos(b))*math.cos(a),
                          (major+minor*math.cos(b))*math.sin(a),minor*math.sin(b)*squash))
                if rotation is not None:p=rotation@p
                vertices.append(tuple(Vector(center)+p))
        faces=[]
        for i in range(segments):
            for j in range(tube_segments):
                faces.append((i*tube_segments+j,((i+1)%segments)*tube_segments+j,
                              ((i+1)%segments)*tube_segments+(j+1)%tube_segments,
                              i*tube_segments+(j+1)%tube_segments))
        self.append(name,material,vertices,faces)

    def finish(self):
        for (name,material), (vertices,faces) in self.batches.items():
            self.mesh(name,vertices,faces,[bpy.data.materials[material]])


def _lathe(maker, name, profile, material, segments=192):
    closed_section = profile[0] == profile[-1]
    if closed_section:
        profile = profile[:-1]
    vertices=[]
    for radius,z in profile:
        for j in range(segments):
            angle=TAU*j/segments
            vertices.append((radius*math.cos(angle),radius*math.sin(angle),z))
    faces=[]
    for i in range(len(profile) if closed_section else len(profile)-1):
        next_ring = (i + 1) % len(profile)
        for j in range(segments):
            faces.append((i*segments+j,i*segments+(j+1)%segments,
                          next_ring*segments+(j+1)%segments,next_ring*segments+j))
    if not closed_section:
        faces.append(tuple(reversed(range(segments))))
        faces.append(tuple((len(profile)-1)*segments+j for j in range(segments)))
    return maker.mesh(name,vertices,faces,[material])


def _pork(maker, center, scale, rotation, lean, fat, crust, rng, index):
    transform=Euler(rotation).to_matrix()
    def point(x,y,z):return tuple(Vector(center)+transform@Vector((x,y,z)))
    n=96
    vertices=[point(0,0,.0022)]
    faces=[];materials=[]
    radial=[.32,.66,.89,1.0]
    for r in radial:
        for i in range(n):
            a=TAU*i/n
            wobble=1+.025*math.sin(3*a)+.018*math.sin(7*a+.3)
            vertices.append(point(scale[0]*r*math.cos(a)*wobble,scale[1]*r*math.sin(a)*wobble,
                                  .0016+.0007*(1-r*r)+.00018*math.sin(a*9)))
    for i in range(n):faces.append((0,1+i,1+(i+1)%n));materials.append(0)
    for k in range(len(radial)-1):
        a=1+k*n;b=a+n
        for i in range(n):
            faces.append((a+i,b+i,b+(i+1)%n,a+(i+1)%n))
            angle=TAU*i/n
            materials.append(1 if k==2 and (math.sin(angle-.5)>.4 or math.sin(angle*3)>.93) else 0)
    bottom=len(vertices)
    for i in range(n):
        p=Vector(vertices[1+3*n+i]);p-=transform@Vector((0,0,.0035));vertices.append(tuple(p))
    for i in range(n):
        a=1+3*n+i;b=1+3*n+(i+1)%n
        faces.append((a,bottom+i,bottom+(i+1)%n,b));materials.append(2)
    faces.append(tuple(reversed(range(bottom,bottom+n))));materials.append(2)
    maker.mesh('chashu slice %d'%index,vertices,faces,[lean,fat,crust],materials)
    paths=[]
    # Gentle pale seams reveal the rolled-pork structure, with interrupted
    # muscle/fat boundaries rather than a graphic uniform spiral.
    for k in range(4):
        path=[]
        for j in range(46):
            a=-1.1+k*.34+j/45*3.8
            radius=.37+k*.105+.035*math.sin(a*2)
            path.append(point(scale[0]*radius*math.cos(a),scale[1]*radius*math.sin(a),.0024+.00016*math.sin(a*9)))
        paths.append(path)
    maker.curves('chashu %d fine fat marbling'%index,paths,.00030,fat,2)
    rim=[]
    for i in range(n+1):
        a=TAU*i/n;w=1+.025*math.sin(3*a)+.018*math.sin(7*a+.3)
        rim.append(point(scale[0]*math.cos(a)*w,scale[1]*math.sin(a)*w,.0015))
    maker.curves('chashu %d caramelised edge'%index,[rim],.00064,crust,2)


def build(location=(-.18,-.285,.797), yaw=.10):
    """Return the grouped, noninteractive ramen prop; dimensions use metres."""
    collection=bpy.data.collections.get(COLLECTION)
    if collection is None:
        collection=bpy.data.collections.new(COLLECTION)
        bpy.context.scene.collection.children.link(collection)
    root=bpy.data.objects.new(PREFIX+'root',None)
    collection.objects.link(root)
    root.location=location;root.rotation_euler[2]=yaw
    root.empty_display_type='PLAIN_AXES';root.empty_display_size=.04
    root['desk_prop']='ramen';root['interaction_state']='none'
    root['reference']='User tonkotsu ramen photograph; editable geometry only'
    root['local_front']='-Y'
    maker=_Maker(root,collection);rng=random.Random(2801)
    porcelain=_ceramic_material()
    foot=_mat('unglazed cream foot',(.68,.65,.55),.55,.07)
    lip=_mat('brown glazed lip',(.12,.055,.025),.23,.15)
    broth=_mat('creamy tonkotsu broth',(.67,.54,.265),.24,.035,.03)
    oil=_mat('broth surface fat',(.81,.68,.37),.18,.06)
    noodle=_mat('pale wheat noodles',(.83,.69,.37),.31,.045,.055)
    lean=_mat('slow cooked pork muscle',(.49,.30,.19),.38,.22,.04)
    fat=_mat('pork fat and marbling',(.79,.66,.49),.30,.10,.075)
    crust=_mat('soy caramel pork edge',(.26,.10,.034),.26,.25)
    white=_mat('egg white',(.88,.83,.62),.30,.025,.085)
    eggskin=_mat('soy marinated egg edge',(.54,.35,.15),.34,.05,.03)
    yolk=_mat('soft orange egg yolk',(.95,.26,.008),.24,.055,.06)
    jam=_mat('glossy yolk centre',(.87,.14,.005),.17,.035,.04)
    greens=[_mat('scallion dark green',(.045,.24,.014),.38,.09),
            _mat('scallion bright green',(.17,.46,.025),.35,.06),
            _mat('scallion pale inner green',(.46,.65,.15),.39,.05)]
    sesame=_mat('ivory toasted sesame',(.84,.78,.52),.53,.06)
    mushroom=_mat('glossy wood ear mushroom',(.048,.018,.009),.23,.26)
    seaweed=_mat('dark olive toasted nori',(.032,.045,.009),.42,.60)

    # Closed ceramic section: inside and outside are one real volume, with
    # outward normals. The separate foot ring gives exact contact at Z=0.
    profile=[(.0001,.009),(.034,.009),(.042,.011),(.051,.015),(.062,.023),
             (.076,.038),(.092,.058),(.106,.081),(.114,.095),(.117,.100),
             (.1175,.101),(.1167,.102),(.1148,.1018),(.1135,.099),
             (.110,.090),(.103,.077),(.090,.057),(.075,.038),(.060,.026),
             (.041,.019),(.0001,.018)]
    _lathe(maker,'striped ceramic bowl',profile,porcelain)
    _lathe(maker,'porcelain foot ring',[(.034,.009),(.034,.001),(.035,0),(.044,0),(.047,.002),(.047,.009),(.044,.013),(.034,.013),(.034,.009)],foot,128)
    maker.torus('fine brown rim',(0,0,.1014),.1163,.00068,lip,segments=192,tube_segments=8)

    # A closed shallow broth surface with subtle geometric ripples.
    n=160;vertices=[(0,0,.083)];faces=[]
    for k in range(1,13):
        r=.105*k/12
        for j in range(n):
            a=TAU*j/n;z=.083+.00012*math.sin(a*17+k*.8)+.00010*math.sin(a*29-k)
            vertices.append((r*math.cos(a),r*math.sin(a),z))
    for j in range(n):faces.append((0,1+j,1+(j+1)%n))
    for k in range(11):
        a=1+k*n;b=a+n
        for j in range(n):faces.append((a+j,b+j,b+(j+1)%n,a+(j+1)%n))
    lower=len(vertices)
    for j in range(n):a=TAU*j/n;vertices.append((.105*math.cos(a),.105*math.sin(a),.077))
    for j in range(n):faces.append((1+11*n+j,lower+j,lower+(j+1)%n,1+11*n+(j+1)%n))
    faces.append(tuple(reversed(range(lower,lower+n))))
    maker.mesh('tonkotsu soup surface',vertices,faces,[broth])

    paths=[]
    for row in range(41):
        y=-.091+row*.00445
        half=math.sqrt(max(.099**2-y*y,.0001))
        phase=rng.uniform(0,TAU);path=[]
        for j in range(81):
            x=-half+2*half*j/80
            wave=.0028*math.sin(j*.30+phase)+.0017*math.sin(j*.71+phase)
            yy=y+wave
            if x*x+yy*yy>.102**2:continue
            path.append((x,yy,.084+.00068*math.sin(j*.25+phase)+.00025*math.sin(j*.82)))
        if len(path)>2:paths.append(path)
    # A few tighter noodle loops rest on top of the longer strands.
    for cx,cy in [(-.075,.018),(-.066,-.039),(.048,-.053),(.051,.021),(-.033,.049)]:
        path=[]
        for j in range(112):
            a=j/111*TAU*2.1;r=.0085+j/111*.006
            path.append((cx+r*math.cos(a),cy+r*.57*math.sin(a),.0848+.0014*math.sin(a*.6)))
        paths.append(path)
    maker.curves('individual wavy wheat noodles',paths,.00076,noodle,3)

    _pork(maker,(-.044,-.028,.087),(.030,.038),(.075,-.08,-.36),lean,fat,crust,rng,1)
    _pork(maker,(-.012,-.053,.089),(.031,.035),(-.04,.06,.20),lean,fat,crust,rng,2)

    # One sliced egg half with a slightly tilted cut plane, cream annulus,
    # marinated outer skin and a softly domed, translucent jammy yolk.
    egg_center=Vector((.059,.005,.095))
    rotation=Euler((.18,-.19,-.32)).to_matrix()
    def ep(x,y,z):return tuple(egg_center+rotation@Vector((x,y,z)))
    nv=96;vertices=[ep(0,0,-.015)]
    for k in range(1,9):
        a=-math.pi/2+math.pi/2*k/8
        for j in range(nv):
            t=TAU*j/nv
            vertices.append(ep(.027*math.cos(a)*math.cos(t),.034*math.cos(a)*math.sin(t),.015*math.sin(a)))
    faces=[]
    for j in range(nv):faces.append((0,1+(j+1)%nv,1+j))
    for k in range(7):
        a=1+k*nv;b=a+nv
        for j in range(nv):faces.append((a+j,a+(j+1)%nv,b+(j+1)%nv,b+j))
    faces.append(tuple(1+7*nv+j for j in range(nv)))
    maker.mesh('egg marinated outer half',vertices,faces,[eggskin])
    maker.ellipsoid('egg white cut face',ep(0,0,.0004),(.0263,.0331,.0011),white,rotation,rings=10,segments=72)
    maker.ellipsoid('soft orange yolk',ep(0,-.001,.0014),(.0165,.019,.0022),yolk,rotation,rings=10,segments=64)
    maker.ellipsoid('jammy yolk centre',ep(.0005,-.0017,.0031),(.0105,.012,.00085),jam,rotation,rings=8,segments=48)

    # Wrinkled, slightly folded nori sheet rises at the rear-left of the bowl.
    vertices=[];faces=[];nx=28;nz=25
    for k in range(nz+1):
        v=k/nz
        for j in range(nx+1):
            u=j/nx
            x=-.081+u*.072+.0017*math.sin(v*7+u*12)
            y=.049+v*.027+.0018*math.sin(u*18+v*9)+.002*math.sin(u*5)
            z=.081+v*.087+.0018*math.sin(u*16+v*3)
            vertices.append((x,y,z))
    for k in range(nz):
        for j in range(nx):
            a=k*(nx+1)+j;faces.append((a,a+1,a+nx+2,a+nx+1))
    sheet=maker.mesh('upright rippled nori sheet',vertices,faces,[seaweed],smooth=False)
    solid=sheet.modifiers.new('Thin edible seaweed thickness','SOLIDIFY');solid.thickness=.00042
    bevel=sheet.modifiers.new('Soft torn sheet edges','BEVEL');bevel.width=.00008;bevel.segments=2

    # Curled wood-ear ribbons, with genuine width and a paper-thin closed edge.
    vertices=[];faces=[]
    for strand in range(10):
        cx=.018+rng.uniform(-.020,.021);cy=.053+rng.uniform(-.011,.010)
        phase=rng.uniform(0,TAU);start=len(vertices);count=48
        for j in range(count):
            t=j/(count-1);a=t*TAU*1.3+phase
            x=cx+.012*math.cos(a);y=cy+.008*math.sin(a)
            z=.086+.0045*math.sin(t*math.pi)+.003*math.sin(a*1.8)**2
            width=.0013+.0009*math.sin(t*math.pi)
            dx=-.012*math.sin(a);dy=.008*math.cos(a);length=math.hypot(dx,dy)
            for s,dz in [(-1,-.0003),(1,-.0003),(-1,.0003),(1,.0003)]:
                vertices.append((x+s*dy/length*width,y-s*dx/length*width,z+dz))
        for j in range(count-1):
            a=start+4*j;b=a+4
            faces.extend([(a+2,a+3,b+3,b+2),(a,b,b+1,a+1),
                          (a,a+2,b+2,b),(a+1,b+1,b+3,a+3)])
        faces.extend([(start,start+1,start+3,start+2),
                      (start+4*(count-1),start+4*(count-1)+2,start+4*(count-1)+3,start+4*(count-1)+1)])
    maker.mesh('curled wood ear mushroom ribbons',vertices,faces,[mushroom])

    # Hollow scallion rings and short cut stems share three meshes/materials.
    for i in range(155):
        a=rng.uniform(0,TAU);r=.034*math.sqrt(rng.random())
        x=-.015+r*math.cos(a);y=.014+r*.83*math.sin(a)
        z=.088+.011*(1-r/.037)+rng.uniform(0,.003)
        rotate=Euler((rng.uniform(-.9,.9),rng.uniform(-.9,.9),rng.uniform(0,TAU))).to_matrix()
        maker.torus('fresh cut scallion rings',(x,y,z),rng.uniform(.0015,.0026),
                    rng.uniform(.00045,.00070),rng.choices(greens,[4,5,1])[0],rotate,12,6,1.8)
    for i in range(100):
        x=rng.gauss(-.008,.020);y=rng.gauss(.003,.018)
        if (x+.012)**2+(y-.010)**2>.044**2:continue
        z=.100-.011*min(1,math.hypot(x+.015,y-.014)/.04)+rng.uniform(.001,.004)
        rotation=Euler((rng.uniform(-.3,.3),rng.uniform(-.3,.3),rng.uniform(0,TAU))).to_matrix()
        maker.ellipsoid('scattered sesame seeds',(x,y,z),(.00061,.0010,.00043),sesame,rotation,6,10)
    for i in range(115):
        a=rng.uniform(0,TAU);r=rng.uniform(.038,.100)
        x=r*math.cos(a);y=r*math.sin(a)
        radius=rng.uniform(.00045,.0012)
        maker.ellipsoid('tiny broth oil droplets',(x,y,.0836),(radius,radius,.00018),oil,None,4,8)
    maker.finish()
    root['mesh_and_curve_object_count']=len(root.children)
    root['nominal_dimensions_m']=[.235,.235,.17]
    return root
