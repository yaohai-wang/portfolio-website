"""Hand-built Nikon D5600-inspired desk camera, rendered in the existing desk lens.

No source photograph pixels are composited. The body, labels, controls, ribbed
lens and shadow receiver are native Blender geometry and materials. Ten renders
share one geometry, camera, placement and crop; only material/light color changes.
"""
import bpy, math, sys, json
from pathlib import Path
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

HERE=Path(__file__).resolve().parent
OUT=(HERE/'../../archive/legacy-desk-universes-generated/nikon-camera').resolve()
OUT.mkdir(parents=True,exist_ok=True)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
for m in list(bpy.data.materials):bpy.data.materials.remove(m)

def material(name,color,rough=.65,metal=0):
    m=bpy.data.materials.new(name);m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(*color,1)
    p.inputs['Roughness'].default_value=rough
    p.inputs['Metallic'].default_value=metal
    p.inputs['Specular IOR Level'].default_value=.28
    return m

body=material('Charcoal injection-moulded camera shell',(.022,.026,.029),.57)
rubber=material('Pebbled black rubber hand grip',(.009,.011,.012),.91)
dark=material('Deep black seams and recesses',(.003,.004,.005),.78)
ringmat=material('Satin graphite lens barrel',(.012,.016,.019),.47,.18)
metal=material('Brushed stainless strap lugs and shoe',(.22,.25,.27),.38,.78)
ivory=material('Engraved white Nikon markings',(.79,.80,.76),.73)
red=material('Nikon signature red grip accent',(.48,.013,.008),.57)
gold=material('Warm lens index markings',(.47,.38,.13),.62,.15)
glass=material('Multicoated front optic',(.004,.016,.021),.16,.32)
glass.node_tree.nodes.get('Principled BSDF').inputs['Coat Weight'].default_value=.56
glass.node_tree.nodes.get('Principled BSDF').inputs['Coat Roughness'].default_value=.18
facing=glass.node_tree.nodes.new('ShaderNodeLayerWeight')
coating=glass.node_tree.nodes.new('ShaderNodeValToRGB')
coating.color_ramp.elements[0].position=.12
coating.color_ramp.elements[0].color=(.002,.009,.012,1)
coating.color_ramp.elements[1].position=.92
coating.color_ramp.elements[1].color=(.013,.065,.064,1)
glass.node_tree.links.new(facing.outputs['Facing'],coating.inputs['Fac'])
glass.node_tree.links.new(coating.outputs['Color'],glass.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
glassinner=material('Dark optical aperture',(.001,.002,.003),.28)
reflection=material('Subtle blue coating reflection',(.026,.12,.13),.21,.5)
for mat,scale,strength in [(body,1450,.10),(rubber,2350,.42),(ringmat,1800,.06)]:
    n=mat.node_tree.nodes;links=mat.node_tree.links
    noise=n.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=scale
    noise.inputs['Detail'].default_value=2.5;noise.inputs['Roughness'].default_value=.76
    bump=n.new('ShaderNodeBump');bump.inputs['Strength'].default_value=strength
    bump.inputs['Distance'].default_value=.00032
    links.new(noise.outputs['Fac'],bump.inputs['Height'])
    links.new(bump.outputs['Normal'],n.get('Principled BSDF').inputs['Normal'])

root=bpy.data.objects.new('DSLR | unified physical desk placement',None)
bpy.context.collection.objects.link(root)

def parent(ob,mat=None):
    ob.parent=root
    if mat:ob.data.materials.append(mat)
    return ob

def box(name,loc,size,mat,bevel=.002):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc)
    ob=bpy.context.object;ob.name=name;ob.dimensions=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    parent(ob,mat)
    if bevel:
        mod=ob.modifiers.new('Moulded softened edges','BEVEL');mod.width=bevel;mod.segments=4
        ob.modifiers.new('Weighted smooth manufactured normals','WEIGHTED_NORMAL')
    return ob

def ball(name,loc,size,mat):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=24,radius=1,location=loc)
    ob=bpy.context.object;ob.name=name;ob.scale=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    parent(ob,mat)
    for poly in ob.data.polygons:poly.use_smooth=True
    return ob

def cyl(name,loc,radius,depth,mat,axis='Y',bevel=.0004,verts=96):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts,radius=radius,depth=depth,location=loc)
    ob=bpy.context.object;ob.name=name
    if axis=='Y':ob.rotation_euler.x=math.pi/2
    elif axis=='X':ob.rotation_euler.y=math.pi/2
    parent(ob,mat)
    if bevel:
        mod=ob.modifiers.new('Machined bevel','BEVEL');mod.width=bevel;mod.segments=3
        ob.modifiers.new('Lens ring normals','WEIGHTED_NORMAL')
    for p in ob.data.polygons:p.use_smooth=True
    return ob

def text(name,value,loc,size,mat,rotation=(math.pi/2,0,0),align='CENTER'):
    c=bpy.data.curves.new(name,'FONT');c.body=value;c.size=size;c.align_x=align
    c.align_y='CENTER';c.extrude=.000035;c.bevel_depth=.000015
    ob=bpy.data.objects.new(name,c);bpy.context.collection.objects.link(ob)
    ob.location=loc;ob.rotation_euler=rotation;parent(ob,mat);return ob

def tube(name,pts,radius,mat):
    c=bpy.data.curves.new(name,'CURVE');c.dimensions='3D';c.bevel_depth=radius;c.bevel_resolution=3
    s=c.splines.new('POLY');s.points.add(len(pts)-1)
    for p,co in zip(s.points,pts):p.co=(*co,1)
    ob=bpy.data.objects.new(name,c);bpy.context.collection.objects.link(ob);parent(ob,mat)
    return ob

# A stepped shell with a taller finger grip, compact rear screen and sloping shoulders.
box('Body | main deep rounded camera shell',(0,.004,.044),(.129,.070,.081),body,.010)
box('Body | bottom rubber foot',(0,.004,.0032),(.114,.058,.0054),rubber,.002)
box('Body | front shoulder plate',(0,-.030,.055),(.118,.010,.062),body,.008)
ball('Body | ergonomic grip rounded outer lobe',(-.052,-.019,.045),(.027,.039,.043),body)
ball('Grip | moulded pebble-texture rubber',(-.059,-.027,.042),(.021,.034,.035),rubber)
box('Grip | textured front face',(-.049,-.055,.044),(.027,.007,.051),rubber,.005)
box('Body | right front textured panel',(.052,-.033,.040),(.019,.011,.047),rubber,.005)
box('Body | articulated rear LCD surround',(.010,.042,.043),(.077,.006,.054),dark,.003)
box('Body | rear screen glass',(.010,.0455,.043),(.069,.0015,.046),glassinner,.001)
box('Body | rear hinge',(-.031,.044,.043),(.006,.011,.047),body,.002)

# The D5600 pentaprism/flash hump is a tapered wedge rather than a cube.
v=[(-.031,-.034,.077),(.043,-.034,.077),(.043,.020,.077),(-.031,.020,.077),
   (-.014,-.025,.111),(.026,-.025,.111),(.028,.010,.110),(-.016,.010,.110)]
faces=[(0,3,2,1),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(4,5,6,7)]
me=bpy.data.meshes.new('Sloped pentaprism housing');me.from_pydata(v,[],faces);me.update()
ob=bpy.data.objects.new('Flash | sloped pentaprism and raised Nikon brow',me);bpy.context.collection.objects.link(ob);parent(ob,body)
bev=ob.modifiers.new('Rounded prism housing seams','BEVEL');bev.width=.0032;bev.segments=4
ob.modifiers.new('Flash moulding normals','WEIGHTED_NORMAL')
box('Flash | front Nikon nameplate',(.005,-.0335,.090),(.060,.004,.016),dark,.0019)
text('Brand | Nikon raised white logotype','Nikon',(.005,-.0358,.090),.011,ivory)
box('Flash | hotshoe black centre',(.006,.001,.113),(.020,.021,.0025),dark,.0008)
for x in [-.0075,.0195]:box('Flash | silver hotshoe rail',(x,.001,.114),(.002,.022,.002),metal,.0005)
for x in [-.003,.004,.011]:cyl('Flash | hotshoe contact',(x,.004,.114),.001,.0004,metal,'Z')
box('Viewfinder | rubber eyecup',(.006,.032,.089),(.030,.014,.021),rubber,.005)
box('Viewfinder | glass recess',(.006,.040,.089),(.019,.002,.013),glassinner,.002)

# Red Nikon hook under the shutter handgrip.
tube('Grip | signature red curved slash',[(-.071,-.045,.077),(-.064,-.055,.074),(-.053,-.060,.073),(-.043,-.059,.075),(-.037,-.053,.079)],.0018,red)
shutter=ball('Control | sloped shutter platform',(-.052,-.024,.086),(.022,.023,.012),body)
cyl('Control | shutter silver rim',(-.054,-.030,.0945),.009,.0018,metal,'Z')
cyl('Control | shutter release',(-.054,-.030,.096),.0077,.002,body,'Z')
cyl('Control | power switch ring',(-.054,-.030,.094),.0108,.0018,dark,'Z')
box('Control | power switch tab',(-.043,-.028,.095),(.006,.004,.002),body,.001)
text('Control | power markings','ON',(-.064,-.019,.095),.003,ivory,(0,0,0))
for i,(x,y) in enumerate([(-.044,.005),(-.060,.003)]):
    cyl('Control | upper button %d'%i,(x,y,.091),.0039,.002,body,'Z')
    text('Control | upper legend %d'%i,'●' if i==0 else '+',(x,y,.0923),.0022,red if i==0 else ivory,(0,0,0))

# Pronounced mode dial on the far shoulder and finely knurled circumference.
DX,DY,DZ=.048,.005,.085
cyl('Control | mode dial base',(DX,DY,DZ),.016,.010,dark,'Z')
cyl('Control | mode dial upper face',(DX,DY,DZ+.0054),.0145,.0015,body,'Z')
for i in range(48):
    a=math.tau*i/48
    ob=box('Control | mode dial ridge %02d'%i,(DX+.0156*math.cos(a),DY+.0156*math.sin(a),DZ),(.0013,.0013,.0075),rubber,.00025)
    ob.rotation_euler.z=a
for i,t in enumerate(['M','A','S','P','AUTO','SCENE']):
    a=math.tau*i/6
    text('Control | exposure mode '+t,t,(DX+.010*math.cos(a),DY+.010*math.sin(a),DZ+.0064),.0025,ivory,(0,0,a-math.pi/2))
cyl('Control | mode dial central button',(DX,DY,DZ+.006),.004,.0012,ringmat,'Z')
box('Body | model badge',(.050,-.0388,.071),(.024,.002,.009),dark,.001)
text('Brand | D5600 nameplate','D5600',(.050,-.040,.071),.005,ivory)
for x,z in [(.046,.057),(.047,.048)]:cyl('Control | front function key',(x,-.041,z),.0036,.0015,body)
cyl('Control | lens release key',(.044,-.036,.026),.0037,.002,body)
ball('Control | infrared receiver',(-.029,-.037,.080),(.003,.001,.0035),glassinner)
for x in [-.067,.069]:
    box('Strap | metal attachment lug',(x,.010,.078),(.004,.009,.007),metal,.0014)
    box('Strap | black lug opening',(x,.007,.079),(.0042,.003,.003),dark,.0006)

# Attached 18–55 mm zoom: stepped rings, actual rib geometry and multicoated optics.
LX,LZ=.007,.049
for name,y,r,d,mat in [
 ('Mount metal throat',-.037,.033,.007,metal),
 ('Rear barrel',-.046,.034,.017,body),
 ('Gold alignment ring',-.0555,.0345,.0011,gold),
 ('AF control barrel',-.064,.034,.017,ringmat),
 ('Zoom ribbed grip core',-.084,.036,.029,rubber),
 ('Zoom front shoulder',-.102,.034,.008,ringmat),
 ('Focus ribbed grip core',-.111,.0325,.010,rubber),
 ('Extended front barrel',-.122,.031,.014,ringmat),
 ('Front filter ring',-.132,.033,.006,body),
 ('Lens front rim',-.136,.0325,.0025,dark)]:
    cyl('Lens | '+name,(LX,y,LZ),r,d,mat)
for i in range(100):
    a=math.tau*i/100
    ob=box('Lens | long zoom grip rib %03d'%i,(LX+.0363*math.cos(a),-.084,LZ+.0363*math.sin(a)),(.00085,.027,.0013),rubber,.00028)
    ob.rotation_euler.y=math.pi/2-a
for i in range(84):
    a=math.tau*i/84
    ob=box('Lens | focus grip rib %03d'%i,(LX+.0327*math.cos(a),-.111,LZ+.0327*math.sin(a)),(.0008,.008,.00095),rubber,.00020)
    ob.rotation_euler.y=math.pi/2-a
# The front faces camera, showing a recessed dark optic and restrained glass arcs.
cyl('Lens | dark filter aperture',(LX,-.1376,LZ),.0282,.001,glassinner)
ball('Lens | coated curved front glass',(LX,-.1378,LZ),(.0259,.0021,.0259),glass)
for radius in [.0264,.0292,.0308]:
    pts=[(LX+radius*math.cos(math.tau*i/128),-.139,LZ+radius*math.sin(math.tau*i/128)) for i in range(129)]
    tube('Lens | concentric optical border',pts,.00032,ringmat)
pts=[(LX+.022*math.cos(math.radians(a)),-.1392,LZ+.022*math.sin(math.radians(a))) for a in range(30,108)]
tube('Lens | soft coating highlight',pts,.00050,reflection)
text('Lens | NIKKOR front engraving','NIKKOR',(LX,-.140,LZ+.0275),.0031,ivory)
text('Lens | optical specification','18-55mm  1:3.5-5.6G',(LX,-.140,LZ-.028),.00255,ivory)
# Flush upper zoom index labels and small white alignment dot.
text('Lens | upper zoom scale','18   24   35   55',(LX,-.060,.0838),.0030,ivory,(0,0,0))
text('Lens | VR marking','VR',(LX-.023,-.071,LZ+.0265),.0036,gold,(math.pi/4,0,0))
ball('Lens | alignment dot',(LX-.021,-.042,LZ+.027),(.001,.0006,.001),ivory)
box('Lens | autofocus selector',(LX-.032,-.062,LZ+.005),(.003,.009,.004),dark,.0007)

def aim(ob,point):ob.rotation_euler=(Vector(point)-ob.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=(-1.9,-3.25,2.10))
cam=bpy.context.object;cam.name='Exact original wide desk camera'
cam.data.lens=54;cam.data.sensor_width=36;cam.data.dof.use_dof=False;aim(cam,(.06,.16,1.20))
scene=bpy.context.scene;scene.camera=cam
scene.render.resolution_x=4758;scene.render.resolution_y=2976;scene.render.resolution_percentage=100

# Solve physical XY on the desk plane to the chosen free surface, using the same lens.
TARGET=(.139,.798)
def project(pos):
    q=world_to_camera_view(scene,cam,Vector(pos));return q.x,1-q.y
xy=Vector((-.7,-.3,.7897));bpy.context.view_layer.update()
for _ in range(8):
    px,py=project(xy);a,b=project(xy+Vector((.001,0,0)));c,d=project(xy+Vector((0,.001,0)))
    a=(a-px)/.001;b=(b-py)/.001;c=(c-px)/.001;d=(d-py)/.001
    ex=TARGET[0]-px;ey=TARGET[1]-py;det=a*d-b*c
    xy.x+=(ex*d-c*ey)/det;xy.y+=(a*ey-ex*b)/det
root.location=xy;root.rotation_euler.z=math.radians(-22)

# A tiny visible rubber foot sits on the same physical tabletop as the ray-traced shadow.
shadowmat=material('Desk shadow receiver',(.20,.10,.055),.8)
bpy.ops.mesh.primitive_plane_add(size=1,location=(xy.x,xy.y,.7895))
ground=bpy.context.object;ground.name='Desk | local transparent shadow catcher'
ground.dimensions=(.29,.34,0);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
ground.is_shadow_catcher=True;ground.data.materials.append(shadowmat)
lights=[]
def light(name,pos,power,color,size):
    data=bpy.data.lights.new(name,'AREA');data.energy=power;data.color=color;data.shape='DISK';data.size=size
    ob=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(ob);ob.location=pos;aim(ob,xy+Vector((0,0,.04)));lights.append(ob)
light('Left window diffuse light',(-2,-1.8,3.5),180,(.3,.6,1),2.9)
light('Right room reflected light',(2,-.2,2.5),100,(1,.1,.35),2.3)
light('Monitor reflected bounce',(.25,.7,1.7),16,(1,.4,.2),1.9)
light('Broad front room fill',(0,-2.2,2.7),40,(1,.9,.8),3)
scene.world.use_nodes=True;bg=scene.world.node_tree.nodes.get('Background')
bg.inputs['Color'].default_value=(.055,.065,.080,1);bg.inputs['Strength'].default_value=.55
scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=64;scene.cycles.use_denoising=True
try:
    prefs=bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type='METAL';prefs.get_devices()
    for dev in prefs.devices:dev.use=dev.type=='METAL'
    if any(dev.type=='METAL' for dev in prefs.devices):scene.cycles.device='GPU'
except Exception:
    scene.cycles.device='CPU'
scene.render.threads_mode='FIXED';scene.render.threads=4
scene.render.use_border=True;scene.render.use_crop_to_border=True
scene.render.border_min_x=.052;scene.render.border_max_x=.220
scene.render.border_min_y=.130;scene.render.border_max_y=.322
scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGBA';scene.render.film_transparent=True
scene.render.image_settings.color_depth='8';scene.view_settings.view_transform='AgX'
scene.use_nodes=True;nodes=scene.node_tree.nodes;nodes.clear()
rl=nodes.new('CompositorNodeRLayers');composite=nodes.new('CompositorNodeComposite')
bw=nodes.new('CompositorNodeRGBToBW');sa=nodes.new('CompositorNodeSetAlpha');sa.mode='REPLACE_ALPHA'
scene.node_tree.links.new(rl.outputs['Image'],bw.inputs['Image'])
scene.node_tree.links.new(bw.outputs['Val'],sa.inputs['Image'])
# Shadow catcher integration adds a very faint Monte Carlo veil even where the
# object casts no meaningful shadow. Remap its lowest 6% in the native compositor
# so transparent image edges never introduce a rectangular overlay boundary.
clean_alpha=nodes.new('CompositorNodeMath');clean_alpha.operation='SUBTRACT'
clean_alpha.inputs[1].default_value=.06;clean_alpha.use_clamp=True
normalize_alpha=nodes.new('CompositorNodeMath');normalize_alpha.operation='DIVIDE'
normalize_alpha.inputs[1].default_value=.94;normalize_alpha.use_clamp=True
scene.node_tree.links.new(rl.outputs['Alpha'],clean_alpha.inputs[0])
scene.node_tree.links.new(clean_alpha.outputs[0],normalize_alpha.inputs[0])
scene.node_tree.links.new(normalize_alpha.outputs[0],sa.inputs['Alpha'])
colored=nodes.new('CompositorNodeSetAlpha');colored.mode='REPLACE_ALPHA'
scene.node_tree.links.new(rl.outputs['Image'],colored.inputs['Image'])
scene.node_tree.links.new(normalize_alpha.outputs[0],colored.inputs['Alpha'])
variants={
 'future':{'key':(.12,.55,1),'rim':(1,.055,.28),'fill':(1,.35,.15),'power':(650,460,45,120),'world':(.045,.045,.08)},
 'watercolor':{'key':(.60,.74,1),'rim':(1,.48,.68),'fill':(1,.78,.64),'power':(600,230,30,160),'world':(.10,.085,.11)},
 'comic':{'key':(.62,.76,1),'rim':(1,.33,.25),'fill':(1,.65,.38),'power':(710,300,40,150),'world':(.09,.08,.075)},
 'mandala':{'key':(1,.80,.39),'rim':(.21,.74,.66),'fill':(1,.55,.19),'power':(700,280,35,140),'world':(.10,.09,.06)},
 'renaissance':{'key':(1,.79,.51),'rim':(.85,.59,.34),'fill':(1,.68,.39),'power':(590,160,25,160),'world':(.10,.085,.06)},
 'pop':{'key':(1,.89,.52),'rim':(.15,.39,1),'fill':(1,.64,.15),'power':(760,320,40,140),'world':(.09,.09,.09)},
 'punk':{'key':(.28,.48,1),'rim':(1,.11,.47),'fill':(1,.37,.17),'power':(590,420,35,120),'world':(.055,.045,.075)},
 'ink':{'key':(1,1,1),'rim':(1,1,1),'fill':(1,1,1),'power':(610,220,30,140),'world':(.085,.085,.085)},
 'offset':{'key':(1,.72,.48),'rim':(.22,.54,.9),'fill':(1,.48,.22),'power':(680,240,35,150),'world':(.10,.08,.065)},
 'graffiti':{'key':(.19,.48,.95),'rim':(.74,.09,1),'fill':(1,.23,.26),'power':(620,440,40,120),'world':(.05,.045,.085)},
}
bpy.context.view_layer.update()
projected=[]
for obj in root.children:
    if obj.type=='MESH':
        for co in obj.bound_box:
            q=world_to_camera_view(scene,cam,obj.matrix_world@Vector(co));projected.append((q.x*100,(1-q.y)*100))
bounds={'left':min(p[0] for p in projected),'top':min(p[1] for p in projected),'right':max(p[0] for p in projected),'bottom':max(p[1] for p in projected)}
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ['future']
names=list(variants) if 'all' in args else args
for name in names:
    v=variants[name]
    scene.node_tree.links.new(sa.outputs['Image'] if name=='ink' else colored.outputs['Image'],composite.inputs['Image'])
    for i,ob in enumerate(lights):
        ob.data.energy=v['power'][i]*.30
        ob.data.color=v[['key','rim','fill'][i]] if i<3 else ((1,1,1) if name=='ink' else (.86,.91,1))
    bg.inputs['Color'].default_value=(*v['world'],1)
    body.node_tree.nodes.get('Principled BSDF').inputs['Roughness'].default_value=.70 if name in ['watercolor','ink','renaissance'] else .57
    scene.render.filepath=str(OUT/(name+'.png'))
    if name=='future':bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'nikon-d5600-desk.blend'))
    bpy.ops.render.render(write_still=True)
    img=bpy.data.images.load(scene.render.filepath,check_existing=False);w,h=img.size
    metadata={'size':[w,h],'overlay':'native-render-border','fullFrameSize':[4758,2976],
      'css':{'left':'5.2%','top':'67.8%','width':'16.8%','height':'19.2%'},
      'physicalBounds':bounds,'clickable':{'left':bounds['left'],'top':bounds['top'],'width':bounds['right']-bounds['left'],'height':bounds['bottom']-bounds['top']},
      'worldCenter':list(xy),'deskContact':[13.9,79.8],'rotationDegrees':-22,'physicalSizeMeters':[.149,.181,.115],
      'shadow':'Cycles local desk shadow catcher included','camera':{'location':list(cam.location),'target':[.06,.16,1.20],'lens':54},
      'source':'Original native Blender geometry, user supplied Nikon D5600 photograph as visual reference only'}
    (OUT/(name+'.json')).write_text(json.dumps(metadata,indent=2))
    print('DSLR_RENDER',name,json.dumps(metadata),flush=True)
