"""Original 3D monitor ornament. Builds meshes and renders RGBA with Blender, no image editing."""
import bpy, math, os, sys, json
from mathutils import Vector

HERE=os.path.dirname(os.path.abspath(__file__))
bpy.context.preferences.filepaths.save_version=0
OUT=os.path.abspath(os.path.join(HERE,'../../archive/legacy-desk-universes-generated/sculpture-3d'))
os.makedirs(OUT,exist_ok=True)
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
for data in list(bpy.data.materials): bpy.data.materials.remove(data)

def material(name,color,rough=.34,metal=0):
    m=bpy.data.materials.new(name);m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*color,1)
    p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal
    p.inputs['Coat Weight'].default_value=.22;p.inputs['Coat Roughness'].default_value=.25
    return m
red=material('Painted crimson resin',(.58,.018,.028),.33)
black=material('Raised obsidian eye rims',(.008,.012,.022),.28,.18)
webmat=material('Curved black web inlay',(.025,.008,.012),.45)
white=material('Opaque ivory lens inserts',(.85,.88,.85),.26)
base=material('Bead blasted gunmetal stand',(.026,.036,.048),.29,.68)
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
def frontpoint(x,z):return (x,front_y(x,z)-.007,z)
# Web radiates from bridge and wraps over curved face. It is true tube geometry.
center=(0,1.59)
angles=[math.radians(a) for a in range(0,360,30)]
limits=[]
for k,a in enumerate(angles):
    r=.01
    while valid(center[0]+math.cos(a)*r*.8,center[1]+math.sin(a)*r*1.05):r+=.01
    r-=.025;limits.append(r)
    pts=[frontpoint(center[0]+math.cos(a)*r*j/90*.8,center[1]+math.sin(a)*r*j/90*1.05) for j in range(1,91)]
    curve('Radial web inlay %02d'%k,pts,.0085,webmat)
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
        if len(pts)>2:curve('Curved scalloped web %d %d'%(k,i),pts,.007,webmat)
# Rear curved strands establish wrapping instead of flat face graphics.
for k,phi in enumerate([math.radians(v) for v in [100,130,160,190,220,250,280]]):
    pts=[]
    for j in range(72):
        theta=.08+(math.pi-.16)*j/71;t=math.cos(theta);w,d=section(t)
        pts.append(((w+.006)*math.sin(phi),-(d+.006)*math.cos(phi),CZ+RZ*t))
    curve('Cranium wrap strand %d'%k,pts,.0065,webmat)

def cyl(name,loc,radius,depth,mat,scale=(1,1,1),bevel=.02):
    bpy.ops.mesh.primitive_cylinder_add(vertices=96,radius=radius,depth=depth,location=loc)
    ob=bpy.context.object;ob.name=name;ob.scale=scale;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);ob.data.materials.append(mat)
    mod=ob.modifiers.new('Manufactured rounded edges','BEVEL');mod.width=bevel;mod.segments=5
    ob.modifiers.new('Weighted normals','WEIGHTED_NORMAL')
    for p in ob.data.polygons:p.use_smooth=True
    return ob
plinth=cyl('Low oval machined metal plinth',(0,.055,.115),.54,.16,base,(1,.72,1),.025)
pad=cyl('Rubber contact underside',(0,.055,.032),.505,.03,rubber,(1,.72,1),.011)
plinth.rotation_euler.y=math.radians(-4);pad.rotation_euler.y=math.radians(-4)
cyl('Beveled short neck support',(0,.07,.355),.21,.41,base,(.95,.90,1),.022)
cyl('Neck collar',(0,.07,.485),.23,.065,black,(.97,.93,1),.018)

def aim(ob,point):ob.rotation_euler=(Vector(point)-ob.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=(3.0,-8.6,3.15));cam=bpy.context.object;cam.name='Sculpture portrait camera';aim(cam,(0,0,1.31));cam.data.type='ORTHO';cam.data.ortho_scale=3.1;bpy.context.scene.camera=cam
lights=[]
def light(name,pos,power,color,size):
    d=bpy.data.lights.new(name,'AREA');d.energy=power;d.color=color;d.shape='DISK';d.size=size
    ob=bpy.data.objects.new(name,d);bpy.context.collection.objects.link(ob);ob.location=pos;aim(ob,(0,0,1.45));lights.append(ob)
light('Large window key',(-3,-4,5),450,(.65,.85,1),3.0)
light('Room rim',(3,1,3),420,(1,.13,.30),2.5)
light('Monitor reflected fill',(-.5,-3,.3),90,(1,.63,.30),2)
light('Soft front bounce',(2,-4,2),100,(1,1,1),4)
scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=80;scene.cycles.use_denoising=True
scene.render.threads_mode='FIXED';scene.render.threads=4;scene.render.resolution_x=640;scene.render.resolution_y=800;scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGBA';scene.render.film_transparent=True
scene.world.color=(.08,.08,.08)
scene.view_settings.view_transform='AgX';scene.render.image_settings.color_depth='8'
scene.camera.data.lens=52
variants={
 'future':{'body':(.57,.011,.025),'key':(.12,.65,1),'rim':(1,.045,.31),'fill':(1,.52,.22),'power':(470,480,110,75)},
 'watercolor':{'body':(.65,.045,.065),'key':(.63,.81,1),'rim':(1,.47,.67),'fill':(1,.83,.66),'power':(450,250,65,140)},
 'renaissance':{'body':(.25,.11,.042),'key':(1,.78,.50),'rim':(.86,.56,.28),'fill':(1,.70,.38),'power':(430,210,60,140)},
 'pop':{'body':(.66,.012,.015),'key':(1,.91,.66),'rim':(.08,.27,1),'fill':(1,.64,.05),'power':(470,450,90,125)},
 'punk':{'body':(.46,.008,.024),'key':(.26,.43,1),'rim':(1,.08,.52),'fill':(1,.36,.17),'power':(460,470,80,90)},
 'ink':{'body':(.22,.22,.22),'key':(1,1,1),'rim':(1,1,1),'fill':(1,1,1),'power':(450,240,60,120)},
 'offset':{'body':(.64,.033,.022),'key':(1,.76,.60),'rim':(.24,.56,1),'fill':(1,.47,.20),'power':(450,250,85,130)},
 'graffiti':{'body':(.56,.01,.029),'key':(.18,.56,1),'rim':(.66,.10,1),'fill':(1,.25,.23),'power':(450,480,100,90)},
}
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ['future']
names=list(variants) if 'all' in args else args
for name in names:
    v=variants[name];red.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(*v['body'],1)
    for i,ob in enumerate(lights):
        ob.data.energy=v['power'][i];ob.data.color=v[['key','rim','fill'][i]] if i<3 else ((.9,.9,.9) if name=='ink' else (1,.91,.83))
    if name in ['ink','renaissance']:
        webmat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(.015,.015,.015,1)
        black.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(.008,.008,.008,1)
        base.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(.03,.03,.03,1)
        white.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=((.76,.72,.62,1) if name=='renaissance' else (.83,.83,.83,1))
    else:
        webmat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(.025,.008,.012,1)
        black.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(.008,.012,.022,1)
        base.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(.026,.036,.048,1)
        white.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(.85,.88,.85,1)
    scene.render.filepath=os.path.join(OUT,name+'.png')
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE,'spider-sculpture.blend'))
    bpy.ops.render.render(write_still=True)
    # Read alpha metadata only to report precise placement; no image alteration.
    img=bpy.data.images.load(scene.render.filepath,check_existing=False);pixels=list(img.pixels);w,h=img.size
    occupied=[(i%w,i//w) for i in range(w*h) if pixels[4*i+3]>.05]
    xmin=min(p[0] for p in occupied);xmax=max(p[0] for p in occupied);ymin=min(p[1] for p in occupied);ymax=max(p[1] for p in occupied)
    bounds={'left':xmin/w*100,'right':(xmax+1)/w*100,'top':(h-ymax-1)/h*100,'bottom':(h-ymin)/h*100,'anchorX':50,'anchorY':(h-ymin)/h*100,'size':[w,h]}
    with open(os.path.join(OUT,name+'.json'),'w') as f:json.dump(bounds,f,indent=2)
    print('SCULPTURE_BOUNDS',name,json.dumps(bounds))
