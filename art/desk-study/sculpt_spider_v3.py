"""V3: one native sculpted monitor clip, ten genuinely different illustration shaders.
All texture, hatching, outline and paint layers are evaluated on 3D geometry by Blender.
No bitmap post-processing. The common camera/contact anchor is preserved from V2.
"""
import bpy, math, os, sys, json
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

HERE=os.path.dirname(os.path.abspath(__file__))
bpy.context.preferences.filepaths.save_version=0
OUT=os.path.abspath(os.path.join(HERE,'../../archive/legacy-desk-universes-generated/sculpture-3d-v3'))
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

# All ten universes share this head and this hidden mounting geometry. A clipped
# monitor ornament should read as attached hardware, not a statuette on a plinth.
for ob in list(bpy.context.scene.objects):
    if ob.type in {'MESH','CURVE'}:ob.location.z-=.46

def block(name,loc,size,mat,bevel=.010):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc)
    ob=bpy.context.object;ob.name=name;ob.dimensions=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    ob.data.materials.append(mat)
    m=ob.modifiers.new('Small moulded corner radius','BEVEL');m.width=bevel;m.segments=3
    ob.modifiers.new('Weighted surface normals','WEIGHTED_NORMAL')
    return ob
block('Flat concealed rear attachment',(0,.23,.095),(.20,.13,.14),base,.012)
block('Thin screen-top saddle below chin',(0,.065,.038),(.25,.35,.021),base,.008)
block('Rubber gasket touching monitor frame',(0,.055,.027),(.27,.34,.010),rubber,.004)
block('Short front leaf wraps over black bezel',(0,-.11,.001),(.25,.026,.062),base,.008)
block('Rear leaf hugs monitor back',(0,.236,-.011),(.25,.027,.086),base,.008)
contact=bpy.data.objects.new('monitor_contact',None);bpy.context.collection.objects.link(contact)
contact.location=(0,.055,.027);contact.empty_display_type='PLAIN_AXES';contact.empty_display_size=.08

# A genuine shell supplies the silhouette ink. Its forward faces are transparent;
# the back-facing outer edge remains visible around the actual three-dimensional
# head. The shell does not cast a false additional shadow on the sculpture.
outline=bpy.data.materials.new('Fine contour ink');outline.use_nodes=True
outline.node_tree.nodes.clear();on=outline.node_tree.nodes;ol=outline.node_tree.links
og=on.new('ShaderNodeNewGeometry');oe=on.new('ShaderNodeEmission');oe.name='Contour color'
ot=on.new('ShaderNodeBsdfTransparent');om=on.new('ShaderNodeMixShader');oo=on.new('ShaderNodeOutputMaterial')
ol.new(og.outputs['Backfacing'],om.inputs[0]);ol.new(ot.outputs[0],om.inputs[1]);ol.new(oe.outputs[0],om.inputs[2]);ol.new(om.outputs[0],oo.inputs['Surface'])
shell=head.copy();shell.data=head.data.copy();shell.name='Physical fine silhouette ink shell'
bpy.context.collection.objects.link(shell);shell.data.materials.clear();shell.data.materials.append(outline)
for vert in shell.data.vertices:
    rel=vert.co-Vector((0,0,CZ));vert.co=Vector((0,0,CZ))+rel*1.009
shell.visible_shadow=False

def aim(ob,point):ob.rotation_euler=(Vector(point)-ob.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=(-2.7,-8.6,4.15));cam=bpy.context.object
cam.name='Desk-matched fixed illustration camera';aim(cam,(0,0,1.07))
cam.data.type='ORTHO';cam.data.ortho_scale=2.85;bpy.context.scene.camera=cam
scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=24;scene.cycles.use_denoising=True
scene.render.threads_mode='FIXED';scene.render.threads=4
scene.render.resolution_x=640;scene.render.resolution_y=800;scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGBA'
scene.render.image_settings.color_depth='8';scene.render.film_transparent=True
scene.world.color=(.02,.02,.02)
# Display-referred illustration pigments, not photographed plastic. Flat pigment
# emission is modulated by real surface normals and AO for sculptural volume.
scene.view_settings.view_transform='Standard';scene.view_settings.look='None'
scene.view_settings.exposure=0;scene.view_settings.gamma=1
# Eliminate even denoiser-induced colored fringe pixels in the ink universe.
# This is Blender's render compositor, preserving the native rendered alpha.
scene.use_nodes=True;cn=scene.node_tree.nodes;cn.clear()
rl=cn.new('CompositorNodeRLayers');composite=cn.new('CompositorNodeComposite')
bw=cn.new('CompositorNodeRGBToBW');setalpha=cn.new('CompositorNodeSetAlpha');setalpha.mode='REPLACE_ALPHA'
scene.node_tree.links.new(rl.outputs['Image'],bw.inputs['Image'])
scene.node_tree.links.new(bw.outputs['Val'],setalpha.inputs['Image'])
scene.node_tree.links.new(rl.outputs['Alpha'],setalpha.inputs['Alpha'])

def pigment(hexcode):
    v=[int(hexcode[i:i+2],16)/255 for i in (0,2,4)]
    return tuple((x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4) for x in v)+(1,)

class Paint:
    def __init__(self,mat):
        mat.use_nodes=True;mat.node_tree.nodes.clear();self.n=mat.node_tree.nodes;self.l=mat.node_tree.links
        self.g=self.n.new('ShaderNodeNewGeometry');self.p=self.g.outputs['Position']
        self.sep=self.n.new('ShaderNodeSeparateXYZ');self.l.new(self.p,self.sep.inputs[0])
        self.x=self.sep.outputs['X'];self.y=self.sep.outputs['Y'];self.z=self.sep.outputs['Z']
    def input(self,socket,val):
        if isinstance(val,bpy.types.NodeSocket):self.l.new(val,socket)
        else:socket.default_value=val
    def math(self,op,a,b=0):
        n=self.n.new('ShaderNodeMath');n.operation=op;self.input(n.inputs[0],a);self.input(n.inputs[1],b);return n.outputs[0]
    def vector(self,op,a,b):
        n=self.n.new('ShaderNodeVectorMath');n.operation=op;self.input(n.inputs[0],a);self.input(n.inputs[1],b)
        return n.outputs['Value'] if op=='DOT_PRODUCT' else n.outputs['Vector']
    def noise(self,scale,detail=2,rough=.7,vector=None):
        n=self.n.new('ShaderNodeTexNoise');self.l.new(vector or self.p,n.inputs['Vector'])
        n.inputs['Scale'].default_value=scale;n.inputs['Detail'].default_value=detail;n.inputs['Roughness'].default_value=rough
        return n.outputs['Fac']
    def ramp(self,fac,stops,interp='LINEAR'):
        n=self.n.new('ShaderNodeValToRGB');n.color_ramp.interpolation=interp
        while len(n.color_ramp.elements)>2:n.color_ramp.elements.remove(n.color_ramp.elements[-1])
        for i,(pos,col) in enumerate(stops):
            e=n.color_ramp.elements[i] if i<2 else n.color_ramp.elements.new(pos)
            e.position=pos;e.color=pigment(col)
        self.l.new(fac,n.inputs[0]);return n.outputs['Color']
    def mix(self,fac,a,b,mode='MIX'):
        n=self.n.new('ShaderNodeMixRGB');n.blend_type=mode;self.input(n.inputs[0],fac)
        self.input(n.inputs[1],pigment(a) if isinstance(a,str) else a);self.input(n.inputs[2],pigment(b) if isinstance(b,str) else b)
        return n.outputs[0]
    def shade(self,jitter=.1):
        d=self.vector('DOT_PRODUCT',self.g.outputs['Normal'],(-.58,-.62,.62))
        d=self.math('ADD',self.math('MULTIPLY',d,.5),.5)
        if jitter:d=self.math('ADD',d,self.math('MULTIPLY',self.math('SUBTRACT',self.noise(13),.5),jitter))
        return d
    def stripe(self,freq=100,angle=.6,width=.85):
        t=self.math('ADD',self.math('MULTIPLY',self.x,angle),self.z)
        t=self.math('ADD',t,self.math('MULTIPLY',self.noise(19),.011))
        return self.math('GREATER_THAN',self.math('SINE',self.math('MULTIPLY',t,freq)),width)
    def dots(self,freq=95,threshold=.68):
        a=self.math('SINE',self.math('MULTIPLY',self.x,freq));b=self.math('SINE',self.math('MULTIPLY',self.z,freq))
        return self.math('GREATER_THAN',self.math('MULTIPLY',a,b),threshold)
    def shadow(self,shade,level=.63):return self.math('LESS_THAN',shade,level)
    def finish(self,color,grain=.07,ao=.18):
        if grain:
            g=self.ramp(self.noise(190,2),[(0,'696969'),(.35,'bdbdbd'),(.66,'ffffff')])
            color=self.mix(grain,color,g,'MULTIPLY')
        if ao:
            n=self.n.new('ShaderNodeAmbientOcclusion');n.inputs['Distance'].default_value=.14;n.samples=2
            color=self.mix(ao,color,n.outputs['Color'],'MULTIPLY')
        e=self.n.new('ShaderNodeEmission');self.l.new(color,e.inputs['Color']);e.inputs['Strength'].default_value=1
        o=self.n.new('ShaderNodeOutputMaterial');self.l.new(e.outputs[0],o.inputs['Surface'])

STYLES={
 'future':{'colors':[(.13,'12172e'),(.35,'2d244d'),(.53,'592744'),(.71,'87283f'),(.84,'b3324d'),(.94,'bb4863')],'ink':'14243c','lens':'6e8798','lensDark':'2e405d','hatch':0,'note':'Berry-red cel planes, dark violet shadows, narrow cyan edge pigment and directional dry-brush strokes'},
 'watercolor':{'colors':[(.13,'393360'),(.36,'665073'),(.51,'a06689'),(.68,'bd7d9b'),(.84,'dba4a3'),(.96,'e8bab0')],'ink':'4b3a64','lens':'cabac8','lensDark':'80758e','note':'Irregular pigment washes, paper pores, broken soft ink'},
 'comic':{'colors':[(.14,'18354c'),(.39,'572f49'),(.56,'a42b39'),(.74,'d44840'),(.90,'ed8470')],'ink':'142939','lens':'cdc3a1','lensDark':'71858b','note':'Graphic three-tone shading and shadow halftone'},
 'punk':{'colors':[(.12,'171925'),(.34,'464252'),(.52,'d04186'),(.74,'e0c8a0'),(.88,'ede0bf')],'ink':'181721','lens':'ddd4bc','lensDark':'8d7487','note':'Torn-looking newsprint islands, black diagonal distress and acid ink'},
 'mandala':{'colors':[(.13,'163e44'),(.35,'436356'),(.54,'bb7131'),(.71,'dba246'),(.86,'eed18a')],'ink':'3b4640','lens':'c8cba2','lensDark':'637966','note':'Ochre-teal cel pigment, repeating curled engravings and granular paint'},
 'pop':{'colors':[(.13,'16284e'),(.35,'c03b8e'),(.52,'e84672'),(.73,'f5ac48'),(.86,'ffdc77')],'ink':'17213b','lens':'ddd29c','lensDark':'5e99a9','note':'CMYK color planes and coarse regular screen dots'},
 'renaissance':{'colors':[(.13,'887653'),(.35,'bdab7e'),(.51,'d5c49e'),(.69,'e1d2b0'),(.85,'ebe0c5')],'ink':'645642','lens':'e9dfc7','lensDark':'afa082','note':'Parchment with actual crossed pen strokes in volume shadows'},
 'ink':{'colors':[(.12,'202020'),(.35,'7d7d7d'),(.52,'c6c6c6'),(.66,'eeeeee'),(.83,'f6f6f6')],'ink':'171717','lens':'eeeeee','lensDark':'898989','note':'White paper, graphic ink shadow masses and crosshatched pen lines'},
 'graffiti':{'colors':[(.13,'23214b'),(.34,'57377b'),(.52,'974766'),(.72,'d97768'),(.89,'c79695')],'ink':'252443','lens':'a5afd2','lensDark':'5a6387','note':'Sprayed flecks and vivid pigment splashes on painted tonal planes'},
 'offset':{'colors':[(.13,'274b52'),(.35,'517b74'),(.53,'b35e42'),(.72,'d38855'),(.86,'e5b57e')],'ink':'394d4b','lens':'d3c49c','lensDark':'7a9080','note':'Limited orange-teal screenprint, warm paper fibres and colored registration strokes'},
}

def style_body(name,v):
    p=Paint(red);s=p.shade(.19 if name in ['watercolor','punk','graffiti'] else .10)
    c=p.ramp(s,v['colors'],'EASE' if name in ['watercolor','renaissance'] else 'CONSTANT')
    shade=p.shadow(s,.72)
    if name=='watercolor':
        wash=p.ramp(p.noise(5,3),[(.15,'7673a3'),(.39,'a080a7'),(.57,'e1abc4'),(.75,'cc959d'),(.88,'efc3bd')])
        c=p.mix(.32,c,wash)
        pooling=p.math('LESS_THAN',p.noise(35,3),.34)
        c=p.mix(p.math('MULTIPLY',pooling,.14),c,'5e567c')
        pores=p.math('GREATER_THAN',p.noise(230,2),.68)
        c=p.mix(p.math('MULTIPLY',pores,.28),c,'e4cad1')
    elif name in ['comic','pop']:
        dots=p.dots(105 if name=='comic' else 79,.69 if name=='comic' else .61)
        c=p.mix(p.math('MULTIPLY',dots,p.math('MULTIPLY',shade,.58 if name=='comic' else .77)),c,v['ink'])
        if name=='comic':c=p.mix(p.math('MULTIPLY',p.stripe(153,.6,.92),p.math('MULTIPLY',p.shadow(s,.45),.45)),c,v['ink'])
    elif name in ['renaissance','ink']:
        hatch=p.stripe(133,.67,.88 if name=='renaissance' else .77)
        cross=p.stripe(166,-.65,.91 if name=='renaissance' else .84)
        hatch=p.math('MULTIPLY',hatch,p.shadow(s,.82))
        cross=p.math('MULTIPLY',cross,p.shadow(s,.58))
        c=p.mix(p.math('MAXIMUM',hatch,cross),c,v['ink'])
        if name=='renaissance':
            fibres=p.stripe(338,3.2,.98);c=p.mix(p.math('MULTIPLY',fibres,.2),c,'9b8766')
        else:
            n=p.math('LESS_THAN',p.noise(46,3),.23);c=p.mix(n,c,'151515')
    elif name=='future':
        normalx=p.vector('DOT_PRODUCT',p.g.outputs['Normal'],(-1,0,0))
        blue=p.math('MULTIPLY',p.math('GREATER_THAN',normalx,.70),p.math('GREATER_THAN',s,.40))
        blue=p.math('MULTIPLY',blue,.65)
        c=p.mix(blue,c,'2c8399')
        right=p.math('LESS_THAN',normalx,-.64);c=p.mix(p.math('MULTIPLY',right,.32),c,'963c69')
        strokes=p.math('MULTIPLY',p.stripe(94,.35,.89),p.math('GREATER_THAN',p.noise(26),.59))
        c=p.mix(p.math('MULTIPLY',strokes,.25),c,'547c8a')
    elif name=='punk':
        torn=p.noise(7,1,.3)
        patches=p.ramp(torn,[(.20,'252331'),(.37,'d63788'),(.48,'cfc5a4'),(.60,'f0dfb8'),(.70,'ddd061')],'CONSTANT')
        c=p.mix(.38,c,patches)
        marks=p.math('MULTIPLY',p.stripe(144,1.2,.80),p.math('GREATER_THAN',p.noise(13),.51))
        c=p.mix(marks,c,'242330')
        c=p.mix(p.math('MULTIPLY',p.dots(143,.73),.28),c,'34283f')
    elif name=='mandala':
        wave=p.math('SINE',p.math('MULTIPLY',p.x,15))
        curve=p.math('ADD',p.z,p.math('MULTIPLY',wave,.085))
        scroll=p.math('GREATER_THAN',p.math('SINE',p.math('MULTIPLY',curve,69)),.93)
        c=p.mix(p.math('MULTIPLY',scroll,.42),c,'2c5d57')
        c=p.mix(p.math('MULTIPLY',p.dots(85,.86),.35),c,'e6c487')
    elif name=='graffiti':
        spatter=p.math('GREATER_THAN',p.noise(63,3),.67)
        fleck=p.ramp(p.noise(8),[(.25,'4f9dac'),(.43,'bd64b1'),(.6,'de945d'),(.8,'798ccb')],'CONSTANT')
        c=p.mix(p.math('MULTIPLY',spatter,.84),c,fleck)
        swash=p.math('GREATER_THAN',p.noise(9,2),.68);c=p.mix(p.math('MULTIPLY',swash,.44),c,'659899')
    elif name=='offset':
        c=p.mix(p.math('MULTIPLY',p.dots(115,.64),p.math('MULTIPLY',shade,.40)),c,'3a6861')
        fibres=p.math('MULTIPLY',p.stripe(182,.12,.82),p.math('GREATER_THAN',p.noise(73),.60))
        c=p.mix(p.math('MULTIPLY',fibres,.42),c,'dcc297')
    p.finish(c,.18 if name in ['punk','offset','watercolor','renaissance'] else .07,.16)

def style_accessories(name,v):
    for mat,kind in [(white,'lens'),(black,'rim'),(base,'hardware'),(rubber,'gasket'),(webmat,'web')]:
        p=Paint(mat);s=p.shade(.10)
        if kind=='lens':
            light=v['lens'];dark=v['lensDark'];c=p.ramp(s,[(.22,dark),(.52,dark),(.58,light),(.88,light)],'EASE' if name=='watercolor' else 'CONSTANT')
            if name in ['renaissance','ink']:
                h=p.math('MULTIPLY',p.stripe(155,.67,.94),p.shadow(s,.74));c=p.mix(p.math('MULTIPLY',h,.7),c,v['ink'])
            if name in ['punk','pop','comic','offset']:
                c=p.mix(p.math('MULTIPLY',p.dots(119,.84),.12),c,v['ink'])
        elif kind=='rim':
            rimlight='384158' if name=='future' else ('626471' if name not in ['renaissance','ink'] else ('8b7c61' if name=='renaissance' else '525252'))
            c=p.ramp(s,[(.24,v['ink']),(.54,v['ink']),(.9,rimlight)],'CONSTANT')
        elif kind=='web':
            c=p.ramp(p.noise(43),[(.1,v['ink']),(.85,v['ink'])])
        else:
            tones=('252521','39352e') if name=='renaissance' else (('171717','292929') if name=='ink' else ('151c22','242d33'))
            c=p.ramp(s,[(.25,tones[0]),(.69,tones[0]),(.8,tones[1])],'CONSTANT')
        p.finish(c,.15 if name in ['watercolor','renaissance','punk','offset'] else .07,.3 if kind!='web' else 0)
    oe.inputs['Color'].default_value=pigment(v['ink'])

args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ['future']
build_only='save-only' in args
names=['future'] if build_only else (list(STYLES) if 'all' in args else args)
for name in names:
    v=STYLES[name];style_body(name,v);style_accessories(name,v)
    scene.node_tree.links.new(setalpha.outputs['Image'] if name=='ink' else rl.outputs['Image'],composite.inputs['Image'])
    scene.render.filepath=os.path.join(OUT,name+'.png')
    if name=='future' or not os.path.exists(os.path.join(HERE,'spider-sculpture-v3.blend')):
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE,'spider-sculpture-v3.blend'))
    if build_only:
        print('SAVED_NATIVE_MODEL',len(bpy.context.scene.objects),'objects; no raster render requested',flush=True)
        continue
    bpy.ops.render.render(write_still=True)
    img=bpy.data.images.load(scene.render.filepath,check_existing=False);pixels=list(img.pixels);w,h=img.size
    occupied=[(i%w,i//w) for i in range(w*h) if pixels[4*i+3]>.05]
    xmin=min(p[0] for p in occupied);xmax=max(p[0] for p in occupied);ymin=min(p[1] for p in occupied);ymax=max(p[1] for p in occupied)
    uv=world_to_camera_view(scene,cam,contact.location)
    bounds={'left':xmin/w*100,'right':(xmax+1)/w*100,'top':(h-ymax-1)/h*100,'bottom':(h-ymin)/h*100,'anchorX':uv.x*100,'anchorY':(1-uv.y)*100,'anchorObject':'monitor_contact','contactWorld':list(contact.location),'size':[w,h],'renderStyle':v['note'],'geometry':'Shared physical head, lenses and concealed screen-edge clip; no display pedestal','shader':'Geometry normals + stepped illustration pigments + procedural print/paint + AO; physical backface ink shell'}
    with open(os.path.join(OUT,name+'.json'),'w') as f:json.dump(bounds,f,indent=2)
    print('SCULPTURE_BOUNDS',name,json.dumps(bounds),flush=True)
