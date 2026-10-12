"""Original 3D monitor ornament. Builds meshes and renders RGBA with Blender, no image editing."""
import bpy, math, os, sys, json
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

HERE=os.path.dirname(os.path.abspath(__file__))
bpy.context.preferences.filepaths.save_version=0
OUT=os.path.abspath(os.path.join(HERE,'../../archive/legacy-desk-universes-generated/sculpture-3d-v2'))
os.makedirs(OUT,exist_ok=True)
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
for data in list(bpy.data.materials): bpy.data.materials.remove(data)

def material(name,color,rough=.68,metal=0):
    m=bpy.data.materials.new(name);m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*color,1)
    p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal
    p.inputs['Coat Weight'].default_value=0;p.inputs['Specular IOR Level'].default_value=.24
    p.inputs['Coat Roughness'].default_value=.8
    return m
red=material('Painted crimson resin',(.38,.025,.033),.72)
black=material('Raised obsidian eye rims',(.012,.016,.022),.75,.02)
webmat=material('Curved black web inlay',(.055,.028,.032),.83)
white=material('Opaque ivory lens inserts',(.38,.42,.40),.72)
base=material('Bead blasted gunmetal stand',(.023,.030,.036),.78,.12)
rubber=material('Soft contact pad',(.005,.008,.012),.63)

CZ=1.56; RZ=1.04; RX=.78; RY=.65
def section(t):
    a=math.sqrt(max(0,1-t*t))
    # Smooth taper of lower face with full upper cranium.
    jaw=1-.20*max(0,-t)**.7
    return RX*a*jaw, RY*a
def front_y(x,z):
    t=(z-CZ)/RZ; w,d=section(t)
    if w<.0001:return 0
    s=math.sqrt(max(.001,1-(x/w)**2))
    y=-d*s
    # nose bridge, brow ridge and cheek planes beneath the close-fitting resin mask
    nose=.115*math.exp(-(x/.15)**2-((z-1.40)/.29)**2)
    brow=.028*math.exp(-((abs(x)-.32)/.20)**2-((z-1.91)/.14)**2)
    cheek=.052*math.exp(-((abs(x)-.45)/.19)**2-((z-1.39)/.21)**2)
    return y-(nose+brow+cheek)*s*s
def meshobj(name,verts,faces,mat):
    m=bpy.data.meshes.new(name+' mesh');m.from_pydata(verts,[],faces);m.update()
    ob=bpy.data.objects.new(name,m);bpy.context.collection.objects.link(ob);ob.data.materials.append(mat)
    for p in m.polygons:p.use_smooth=True
    return ob

# Dense closed anatomical head mesh. Front faces negative Y.
verts=[];faces=[];NU=144;NV=96
for j in range(NV+1):
    theta=.0001+(math.pi-.0002)*j/NV;t=math.cos(theta);z=CZ+RZ*t;w,d=section(t)
    for i in range(NU):
        phi=2*math.pi*i/NU;x=w*math.sin(phi);y=-d*math.cos(phi)
        if math.cos(phi)>0:
            y=front_y(x,z)
        else:
            y*=1.03
        verts.append((x,y,z))
for j in range(NV):
    for i in range(NU):
        a=j*NU+i;b=j*NU+(i+1)%NU;c=(j+1)*NU+(i+1)%NU;d=(j+1)*NU+i
        faces.append((a,d,c,b))
faces.append(tuple(range(NU)))
faces.append(tuple(reversed(range(NV*NU,(NV+1)*NU))))
head=meshobj('Sculpted head | forehead cheeks nose and tapered jaw',verts,faces,red)

def bezier(a,b,c,d,n=24):
    return [tuple((1-t)**3*a[k]+3*(1-t)**2*t*b[k]+3*(1-t)*t*t*c[k]+t**3*d[k] for k in range(2)) for t in [j/n for j in range(n)]]
outer=bezier((29,80),(46,85),(67,96),(91,112))+bezier((91,112),(86,137),(73,151),(54,147))+bezier((54,147),(37,144),(31,124),(29,80))
inner=bezier((37,91),(53,97),(70,104),(82,115))+bezier((82,115),(77,133),(67,142),(55,138))+bezier((55,138),(44,135),(39,120),(37,91))
def eye_patch(name,contour,side,mat,offset,bulge):
    ring=[((x-100)*.00955*side,CZ+(110-y)*.0113) for x,y in contour]
    cx=sum(p[0] for p in ring)/len(ring);cz=sum(p[1] for p in ring)/len(ring)
    vs=[(cx,front_y(cx,cz)-offset-bulge,cz)];fs=[];NR=12;N=len(ring)
    for j in range(1,NR+1):
        r=j/NR
        for x,z in ring:
            xx=cx+(x-cx)*r;zz=cz+(z-cz)*r
            vs.append((xx,front_y(xx,zz)-offset-bulge*(1-r*r),zz))
    for i in range(N):fs.append((0,1+i,1+(i+1)%N))
    for j in range(NR-1):
        for i in range(N):
            a=1+j*N+i;b=1+j*N+(i+1)%N;c=1+(j+1)*N+(i+1)%N;d=1+(j+1)*N+i
            fs.append((a,d,c,b))
    tri=fs[0]
    normal=(Vector(vs[tri[1]])-Vector(vs[tri[0]])).cross(Vector(vs[tri[2]])-Vector(vs[tri[0]]))
    if normal.y>0:fs=[tuple(reversed(f)) for f in fs]
    ob=meshobj(name,vs,fs,mat)
    # Lens/rim polish: the radial patch becomes a continuous manufactured surface.
    sub=ob.modifiers.new('Polished continuous lens surface','SUBSURF');sub.levels=2;sub.render_levels=2
    sol=ob.modifiers.new('Solid physical lens thickness','SOLIDIFY');sol.thickness=.018;sol.offset=0
    return ob
for side,label in [(1,'Left'),(-1,'Right')]:
    eye_patch(label+' raised sculptural black rim',outer,side,black,.034,.025)
    eye_patch(label+' opaque curved ivory eye insert',inner,side,white,.060,.043)

def curve(name,pts,rad,mat):
    c=bpy.data.curves.new(name,'CURVE');c.dimensions='3D';c.resolution_u=2;c.bevel_depth=rad;c.bevel_resolution=3
    s=c.splines.new('POLY');s.points.add(len(pts)-1)
    for p,co in zip(s.points,pts):p.co=(*co,1)
    ob=bpy.data.objects.new(name,c);bpy.context.collection.objects.link(ob);ob.data.materials.append(mat);return ob
def valid(x,z):
    t=(z-CZ)/RZ
    return abs(t)<.992 and abs(x)<section(t)[0]*.985
def frontpoint(x,z):return (x,front_y(x,z)-.003,z)
# Web radiates from bridge and wraps over curved face. It is true tube geometry.
center=(0,1.59)
angles=[math.radians(a) for a in range(0,360,30)]
limits=[]
for k,a in enumerate(angles):
    r=.01
    while valid(center[0]+math.cos(a)*r*.8,center[1]+math.sin(a)*r*1.05):r+=.01
    r-=.025;limits.append(r)
    pts=[frontpoint(center[0]+math.cos(a)*r*j/90*.8,center[1]+math.sin(a)*r*j/90*1.05) for j in range(1,91)]
    curve('Radial web inlay %02d'%k,pts,.005,webmat)
for k,radius in enumerate([.27,.49,.70,.88]):
    for i,a in enumerate(angles):
        b=angles[(i+1)%len(angles)]
        if b<a:b+=2*math.pi
        pts=[]
        for j in range(21):
            t=j/20;angle=a+(b-a)*t
            # Scallop toward the web origin between radial strands.
            r=radius*(1-.06*math.sin(math.pi*t))
            x=center[0]+math.cos(angle)*r*.8;z=center[1]+math.sin(angle)*r*1.05
            if valid(x,z):pts.append(frontpoint(x,z))
        if len(pts)>2:curve('Curved scalloped web %d %d'%(k,i),pts,.0042,webmat)
# Rear curved strands establish wrapping instead of flat face graphics.
for k,phi in enumerate([math.radians(v) for v in [100,130,160,190,220,250,280]]):
    pts=[]
    for j in range(72):
        theta=.08+(math.pi-.16)*j/71;t=math.cos(theta);w,d=section(t)
        pts.append(((w+.006)*math.sin(phi),-(d+.006)*math.cos(phi),CZ+RZ*t))
    curve('Cranium wrap strand %d'%k,pts,.0043,webmat)

def cyl(name,loc,radius,depth,mat,scale=(1,1,1),bevel=.02):
    bpy.ops.mesh.primitive_cylinder_add(vertices=96,radius=radius,depth=depth,location=loc)
    ob=bpy.context.object;ob.name=name;ob.scale=scale;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);ob.data.materials.append(mat)
    mod=ob.modifiers.new('Manufactured rounded edges','BEVEL');mod.width=bevel;mod.segments=5
    ob.modifiers.new('Weighted normals','WEIGHTED_NORMAL')
    for p in ob.data.polygons:p.use_smooth=True
    return ob
# Seat the chin directly above a compact rubber-lined monitor clip.
# Translate the complete sculpture, rather than changing its common anatomy.
for ob in list(bpy.context.scene.objects):
    if ob.type in {'MESH','CURVE'}: ob.location.z-=.38

def block(name,loc,size,mat,bevel=.025):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc)
    ob=bpy.context.object;ob.name=name;ob.dimensions=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    ob.data.materials.append(mat)
    m=ob.modifiers.new('Soft manufactured corners','BEVEL');m.width=bevel;m.segments=5
    ob.modifiers.new('Weighted surface normals','WEIGHTED_NORMAL')
    return ob
# Small upper shoe, and two slim leaves clasping the screen edge.
# No pedestal or display plinth: this is a clip-on everyday desk object.
block('Low screen-edge mounting shoe',(0,.055,.107),(.52,.38,.11),base,.035)
block('Rubber contact under shoe',(0,.055,.041),(.48,.35,.028),rubber,.012)
block('Front edge retaining lip',(0,-.12,.002),(.37,.058,.105),base,.020)
block('Rear spring clamp',(0,.216,-.004),(.40,.062,.12),base,.020)
cyl('Hidden neck joint',(0,.06,.145),.12,.08,base,(1,1,1),.015)
contact=bpy.data.objects.new('monitor_contact',None);bpy.context.collection.objects.link(contact)
contact.location=(0,.055,.027);contact.empty_display_type='PLAIN_AXES';contact.empty_display_size=.1

# Fine sculpted grain is evaluated by Cycles on the actual 3D surface.
tex=red.node_tree.nodes.new('ShaderNodeTexNoise');tex.name='Surface grain';tex.inputs['Scale'].default_value=150;tex.inputs['Detail'].default_value=3
bump=red.node_tree.nodes.new('ShaderNodeBump');bump.name='Surface microrelief';bump.inputs['Strength'].default_value=.09;bump.inputs['Distance'].default_value=.007
red.node_tree.links.new(tex.outputs['Fac'],bump.inputs['Height']);red.node_tree.links.new(bump.outputs['Normal'],red.node_tree.nodes.get('Principled BSDF').inputs['Normal'])

def aim(ob,point):ob.rotation_euler=(Vector(point)-ob.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=(-2.7,-8.6,4.15));cam=bpy.context.object;cam.name='Desk-matched common three-quarter camera';aim(cam,(0,0,1.07));cam.data.type='ORTHO';cam.data.ortho_scale=2.85;bpy.context.scene.camera=cam
lights=[]
def light(name,pos,power,color,size):
    d=bpy.data.lights.new(name,'AREA');d.energy=power;d.color=color;d.shape='DISK';d.size=size
    ob=bpy.data.objects.new(name,d);bpy.context.collection.objects.link(ob);ob.location=pos;aim(ob,(0,0,1.22));lights.append(ob)
light('Window environment at camera left',(-3,-1.6,3.8),280,(.25,.65,1),4.6)
light('Ambient room at camera right',(3,-.1,2.7),270,(1,.07,.30),4)
light('Screen diffuse reflected bounce',(-.5,-2,.1),35,(1,.45,.25),3)
light('Low broad room fill',(0,-5,2.5),20,(.55,.61,.8),5)
scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=96;scene.cycles.use_denoising=True
scene.render.threads_mode='FIXED';scene.render.threads=4;scene.render.resolution_x=640;scene.render.resolution_y=800;scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGBA';scene.render.film_transparent=True
scene.world.color=(.018,.02,.025)
scene.view_settings.view_transform='AgX';scene.render.image_settings.color_depth='8'
scene.camera.data.lens=52
# The silhouette, camera, lens geometry and mount are fixed for every universe.
# Differences come only from the physical paint and the scene's illumination.
variants={
 'future':{'body':(.32,.025,.033),'key':(.11,.57,1),'rim':(1,.035,.30),'fill':(1,.35,.13),'power':(340,310,29,12),'rough':.70,'lens':(.30,.35,.36)},
 'watercolor':{'body':(.47,.085,.11),'key':(.49,.69,1),'rim':(1,.38,.63),'fill':(1,.69,.51),'power':(270,180,38,40),'rough':.86,'lens':(.48,.46,.44),'grain':(.18,.010,52)},
 'comic':{'body':(.40,.030,.035),'key':(.60,.73,1),'rim':(1,.30,.18),'fill':(1,.60,.32),'power':(320,200,33,25),'rough':.75,'lens':(.45,.46,.40)},
 'mandala':{'body':(.46,.080,.025),'key':(1,.77,.30),'rim':(.14,.68,.62),'fill':(1,.48,.14),'power':(310,240,33,28),'rough':.76,'lens':(.47,.42,.28)},
 'renaissance':{'body':(.23,.115,.055),'key':(1,.73,.42),'rim':(.72,.48,.21),'fill':(1,.61,.31),'power':(280,110,27,35),'rough':.88,'lens':(.41,.34,.23),'grain':(.16,.009,72)},
 'pop':{'body':(.49,.027,.033),'key':(1,.86,.43),'rim':(.09,.33,1),'fill':(1,.57,.08),'power':(360,320,40,25),'rough':.71,'lens':(.48,.47,.33)},
 'punk':{'body':(.32,.018,.040),'key':(.24,.48,1),'rim':(1,.065,.45),'fill':(1,.32,.13),'power':(310,300,25,12),'rough':.82,'lens':(.40,.40,.40),'grain':(.14,.008,94)},
 'ink':{'body':(.145,.145,.145),'key':(1,1,1),'rim':(1,1,1),'fill':(1,1,1),'power':(290,135,22,28),'rough':.88,'lens':(.47,.47,.47),'grain':(.19,.010,63)},
 'offset':{'body':(.43,.055,.030),'key':(1,.65,.39),'rim':(.16,.49,.88),'fill':(1,.44,.17),'power':(300,180,27,30),'rough':.83,'lens':(.46,.40,.30),'grain':(.14,.008,108)},
 'graffiti':{'body':(.34,.023,.043),'key':(.17,.44,.91),'rim':(.72,.045,1),'fill':(1,.19,.22),'power':(300,330,27,12),'rough':.79,'lens':(.33,.36,.42),'grain':(.13,.008,103)},
}
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ['future']
names=list(variants) if 'all' in args else args
for name in names:
    v=variants[name];p=red.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(*v['body'],1);p.inputs['Roughness'].default_value=v['rough']
    strength,distance,scale=v.get('grain',(.09,.007,150))
    bump.inputs['Strength'].default_value=strength;bump.inputs['Distance'].default_value=distance;tex.inputs['Scale'].default_value=scale
    for i,ob in enumerate(lights):
        ob.data.energy=v['power'][i]
        ob.data.color=v[['key','rim','fill'][i]] if i<3 else ((1,1,1) if name=='ink' else (.57,.65,.80))
    monochrome=name=='ink'
    webmat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=((.029,.029,.029,1) if monochrome else (.046,.024,.028,1))
    black.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=((.012,.012,.012,1) if monochrome else (.012,.016,.022,1))
    base.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=((.025,.025,.025,1) if monochrome else (.023,.030,.036,1))
    rubber.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=((.008,.008,.008,1) if monochrome else (.005,.008,.012,1))
    white.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(*v['lens'],1)
    scene.world.color=(.018,.018,.018) if monochrome else (.018,.020,.025)
    scene.render.filepath=os.path.join(OUT,name+'.png')
    # Preserve the editable file in the primary future lighting setup.
    if name=='future' or not os.path.exists(os.path.join(HERE,'spider-sculpture-v2.blend')):
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE,'spider-sculpture-v2.blend'))
    bpy.ops.render.render(write_still=True)
    # Read alpha metadata only to report precise placement; no image alteration.
    img=bpy.data.images.load(scene.render.filepath,check_existing=False);pixels=list(img.pixels);w,h=img.size
    occupied=[(i%w,i//w) for i in range(w*h) if pixels[4*i+3]>.05]
    xmin=min(p[0] for p in occupied);xmax=max(p[0] for p in occupied);ymin=min(p[1] for p in occupied);ymax=max(p[1] for p in occupied)
    contact_uv=world_to_camera_view(scene,cam,contact.location)
    bounds={'left':xmin/w*100,'right':(xmax+1)/w*100,'top':(h-ymax-1)/h*100,'bottom':(h-ymin)/h*100,'anchorX':contact_uv.x*100,'anchorY':(1-contact_uv.y)*100,'anchorObject':'monitor_contact','contactWorld':list(contact.location),'size':[w,h]}
    with open(os.path.join(OUT,name+'.json'),'w') as f:json.dump(bounds,f,indent=2)
    print('SCULPTURE_BOUNDS',name,json.dumps(bounds))
