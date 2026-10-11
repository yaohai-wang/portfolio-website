"""Editable reference-inspired desk. Blender 4.5, metres, physically sized furniture.
Run: Blender -b -t 8 --python build_desk.py -- --width 1600 --samples 48
"""
import bpy, sys, math, random, json, argparse
from pathlib import Path
from mathutils import Vector
HERE=Path(__file__).resolve().parent;sys.path.insert(0,str(HERE))
from desk_kit import *
p=argparse.ArgumentParser();p.add_argument('--width',type=int,default=1600);p.add_argument('--samples',type=int,default=48);p.add_argument('--portrait',action='store_true');p.add_argument('--no-render',action='store_true')
opts=p.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
random.seed(31)
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
for c in list(bpy.data.collections):
    if c.name!='Collection' and c.users==0:bpy.data.collections.remove(c)

def wood(name,low,high):
    m=mat(name,low,.36);n=m.node_tree.nodes;l=m.node_tree.links;bs=n.get('Principled BSDF')
    tex=n.new('ShaderNodeTexCoord');mapping=n.new('ShaderNodeVectorMath');mapping.operation='MULTIPLY';mapping.inputs[1].default_value=(2.5,120,80);l.new(tex.outputs['Generated'],mapping.inputs[0])
    noise=n.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=2.3;noise.inputs['Detail'].default_value=3;noise.inputs['Roughness'].default_value=.7;l.new(mapping.outputs['Vector'],noise.inputs['Vector'])
    ramp=n.new('ShaderNodeValToRGB');ramp.color_ramp.elements[0].position=.17;ramp.color_ramp.elements[0].color=(*low,1);ramp.color_ramp.elements[1].position=.85;ramp.color_ramp.elements[1].color=(*high,1);l.new(noise.outputs['Fac'],ramp.inputs[0]);l.new(ramp.outputs['Color'],bs.inputs['Base Color'])
    bump=n.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.12;bump.inputs['Distance'].default_value=.00065;l.new(noise.outputs['Fac'],bump.inputs['Height']);l.new(bump.outputs[0],bs.inputs['Normal'])
    bs.inputs['Coat Weight'].default_value=.16;bs.inputs['Coat Roughness'].default_value=.28
    return m

walnut=wood('Walnut | long fine grain',(.018,.007,.003),(.090,.035,.014))
shelfwood=wood('Walnut | lighter riser',(.025,.010,.004),(.125,.050,.020))
floorwood=wood('Oak | satin floor',(.22,.145,.086),(.43,.315,.19))
for node in floorwood.node_tree.nodes:
    if node.type=='VECT_MATH':node.inputs[1].default_value=(100,2,40)
steel=mat('Black powder coated steel',(.025,.029,.031),.35,.65)
silver=mat('Satin silver steel',(.24,.26,.27),.29,.72)
charcoal=mat('Charcoal leather desk pad',(.047,.058,.059),.82)
noise=charcoal.node_tree.nodes.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=400
bump=charcoal.node_tree.nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.16;bump.inputs['Distance'].default_value=.00018;charcoal.node_tree.links.new(noise.outputs['Fac'],bump.inputs['Height']);charcoal.node_tree.links.new(bump.outputs[0],charcoal.node_tree.nodes.get('Principled BSDF').inputs['Normal'])
before=set(bpy.data.objects)
box('Desk | solid walnut rounded top',(0,0,.758),(2.20,1.10,.063),walnut,.035)
box('Desk mat | stitched charcoal leather',(-.16,-.19,.793),(1.30,.55,.008),charcoal,.018)
# Very fine inset stitching follows a rounded-rectangle outline.
thread=mat('Desk pad saddle stitch',(.15,.18,.17),.85)
for side in [-1,1]:
    for j in range(97):box('Desk pad stitch',(-.795+j*.013, -.19+side*.261,.7977),(.006,.0007,.0005),thread,0)
for x in [-.795,.475]:
    for j in range(36):box('Desk pad stitch',(x,-.437+j*.013,.7977),(.0007,.006,.0005),thread,0)
for x in [-.84,.84]:
    box('Desk | telescopic outer column',(x,.05,.35),(.092,.115,.65),steel,.013)
    box('Desk | column inset',(x,.05,.59),(.074,.089,.28),silver,.01)
    box('Desk | weighted foot',(x,-.04,.047),(.105,.76,.055),steel,.02)
    box('Desk | foot pad front',(x,-.37,.02),(.083,.09,.025),steel,.009)
    box('Desk | underside bracket',(x,0,.71),(.095,.76,.035),steel,.009)
box('Desk | rear crossmember',(0,.21,.658),(1.74,.067,.064),steel,.009)
box('Desk control | housing',(.61,-.508,.711),(.28,.075,.053),steel,.012)
for j in range(5):cylinder('Desk control | button',(.56+j*.028,-.549,.709),.009,.006,silver,rot=(math.pi/2,0,0),vertices=20)
text('Desk control | height','075',(.49,-.551,.713),.021,mat('Desk control blue light',(.13,.48,.56),emission=.6))
box('Riser | long walnut top',(.25,.322,.945),(1.72,.365,.04),shelfwood,.017)
for x in [-.515,.35,1.015]:
    box('Riser | metal side support',(x,.32,.86),(.038,.29,.16),steel,.009)
    box('Riser | foot',(x,.32,.796),(.065,.31,.015),steel,.004)
box('Riser | cable channel',(.27,.48,.856),(1.42,.047,.12),steel,.008)
box('Riser | silver dock',(.67,.20,.846),(.37,.21,.081),silver,.018)
box('Riser | black dock slot',(.67,.091,.842),(.30,.006,.014),steel,.003)
# Rear right small shelving unit, partly behind the plant and screen.
for z in [1.64,1.97]:box('Shelf | walnut ledge',(1.11,.70,z),(.66,.33,.028),walnut,.009)
for x in [.82,1.40]:box('Shelf | black vertical rail',(x,.83,1.56),(.028,.035,1.03),steel,.006)
group_since('01 Furniture',before)
print('Furniture ready',flush=True)

import devices, objects
devices.build(HERE/'textures');objects.build()
print('Devices and objects ready',flush=True)

# Quiet apartment envelope, full-height glazing, linen curtain, distant city.
before=set(bpy.data.objects)
plaster=mat('Warm mineral plaster',(.48,.335,.225),.94)
offwhite=mat('Linen warm white',(.68,.65,.58),.92)
concrete=mat('City | warm concrete',(.60,.64,.67),.9)
glass=mat('City | blue grey windows',(.42,.49,.54),.46,.12)
citylight=mat('City | pale concrete',(.74,.75,.73),.88)
for i in range(18):
    box('Floor | oak board',(-2.50+i*.31,-.3,-.027),(.305,5.0,.04),floorwood,.004)
box('Room | right plaster wall',(2.10,1.07,1.45),(2.25,.18,3.0),plaster,.012)
box('Room | right return wall',(3.17,-.20,1.45),(.16,2.7,3),plaster,.01)
for x in [-2.75,-1.48,-.28,.66]:
    box('Window | vertical dark frame',(x,.94,1.42),(.052,.10,2.94),steel,.006)
for z in [.075,2.88]:box('Window | horizontal dark frame',(-1.04,.94,z),(3.50,.11,.054),steel,.005)
box('Window | lower transom',(-1.04,.94,.48),(3.50,.075,.026),steel,.003)
tube('Window | lever',[(-1.45,.865,1.53),(-1.45,.81,1.52),(-1.45,.78,1.40)],.014,steel)
# Folded linen strip between glazing and warm wall.
verts=[];faces=[];N=96
for z in [0,2.91]:
    for i in range(N+1):
        x=.52+i*.0065;y=.87+.038*math.sin(i/N*math.tau*6)+.009*math.sin(i/N*math.tau*12)
        verts.append((x,y,z))
for i in range(N):faces.append((i,i+1,N+2+i,N+1+i))
mesh=bpy.data.meshes.new('Linen folds mesh');mesh.from_pydata(verts,[],faces);mesh.update();o=bpy.data.objects.new('Curtain | six soft linen folds',mesh);bpy.context.collection.objects.link(o);assign(o,offwhite)
solid=o.modifiers.new('Fabric thickness','SOLIDIFY');solid.thickness=.002
for f in mesh.polygons:f.use_smooth=True

# City skyline is low contrast geometry outside the window, deliberately defocused.
cityverts=[];cityfaces=[]
def addquad(x,y,z,w,h):
    k=len(cityverts);cityverts.extend([(x,y,z),(x+w,y,z),(x+w,y,z+h),(x,y,z+h)]);cityfaces.append((k,k+1,k+2,k+3))
for idx,(x,y,w,h) in enumerate([(-4.3,4.3,1.10,2.15),(-2.85,5.2,1.25,3.20),(-1.20,4.0,.87,1.95),(.10,5.1,1.32,2.70),(1.95,6.2,1.02,3.20),(-5.5,7.2,.98,3.6),(-.65,8.0,1.4,4.3)]):
    x*=1.8;y+=5;w*=1.7;h*=1.45
    box('City | building '+str(idx),(x,y,h/2-.7),(w,.72,h),citylight if idx%2 else concrete,.012)
    n=int(w/.15)
    for row in range(int(h/.15)-1):
        for col in range(n-1):addquad(x-w/2+.075+col*.15,y-.366,-.58+row*.15,.078,.084)
        box('City | horizontal floor edge',(x,y-.392,-.62+row*.15),(w+.018,.058,.012),citylight,.001)
    for col in range(0,n,3):box('City | vertical facade fin',(x-w/2+col*.15,y-.385,h/2-.7),(.038,.062,h),citylight,.001)
    box('City | roof cap',(x,y,h-.69),(w+.05,.78,.032),citylight,.004)
me=bpy.data.meshes.new('City window facade mesh');me.from_pydata(cityverts,[],cityfaces);me.update();ob=bpy.data.objects.new('City | repeated distant windows',me);bpy.context.collection.objects.link(ob);assign(ob,glass)
group_since('04 Room and skyline',before)
print('Room ready',flush=True)

before=set(bpy.data.objects)
def area(name,loc,target,power,color,size,size_y=None):
    d=bpy.data.lights.new(name,'AREA');d.energy=power;d.color=color
    d.shape='RECTANGLE' if size_y else 'DISK';d.size=size
    if size_y:d.size_y=size_y
    o=bpy.data.objects.new(name,d);bpy.context.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler();return o
area('Daylight | large cool window',(-2.2,.4,2.35),(0,0,.7),230,(.80,.88,1),2.8,2.5)
area('Daylight | room bounce',(-.4,-2.5,2.55),(0,.2,1),55,(1,.91,.79),3.0)
area('Warm shelf light',(1.15,.59,1.94),(.8,.3,1.05),22,(1,.69,.40),.45,.12)
area('Monitor bar | desk pool',(.1,.16,1.80),(.1,-.1,.80),12,(1,.83,.61),.85,.018)
area('Window | high fill',(-.7,2.2,3.6),(0,0,1),140,(.84,.91,1),3)
world=bpy.data.worlds.new('Soft blue overcast sky');bpy.context.scene.world=world;world.use_nodes=True;world.node_tree.nodes['Background'].inputs[0].default_value=(.68,.76,.85,1);world.node_tree.nodes['Background'].inputs[1].default_value=.24
group_since('05 Lighting',before)
print('Lighting ready',flush=True)

scene=bpy.context.scene
scene.unit_settings.system='METRIC';scene.unit_settings.length_unit='METERS'
bpy.ops.object.camera_add(location=(-1.9,-3.25,2.10));cam=bpy.context.object;cam.name='Camera | reference three quarter';target=Vector((.06,.16,1.20))
cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.lens=54;scene.camera=cam
cam.data.dof.use_dof=True;cam.data.dof.focus_distance=(target-cam.location).length;cam.data.dof.aperture_fstop=3.5
if opts.portrait:
    cam.location=(-2.0,-3.25,2.18);cam.rotation_euler=(Vector((.10,.05,1.02))-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.lens=44
scene.render.engine='CYCLES';scene.cycles.samples=opts.samples;scene.cycles.use_denoising=True
scene.cycles.max_bounces=8;scene.cycles.diffuse_bounces=4;scene.cycles.glossy_bounces=4
scene.render.threads_mode='FIXED';scene.render.threads=8
try:
    prefs=bpy.context.preferences.addons['cycles'].preferences;prefs.compute_device_type='METAL';prefs.get_devices()
    for dev in prefs.devices:dev.use=dev.type=='METAL'
    if any(dev.type=='METAL' for dev in prefs.devices):scene.cycles.device='GPU'
except Exception as e:print('Using CPU:',e)
scene.render.resolution_x=opts.width;scene.render.resolution_y=round(opts.width*(4/3 if opts.portrait else 10/16));scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGB';scene.render.film_transparent=False
scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast';scene.view_settings.exposure=-.15
scene.render.image_settings.color_depth='8';scene.render.filepath=str(HERE/'renders'/('desk-portrait.png' if opts.portrait else 'desk-wide.png'))
scene['reference']='User-provided desk photo; dimensions estimated from a single view.'
scene['authoring']='Editable geometry, procedural materials and original screen graphics; no image-to-3D.'
scene['website_ready']='Separate named furniture and prop objects; hotspots can be derived from object IDs later.'
for image in bpy.data.images:
    if image.source=='FILE':image.pack()
bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'yaohai-desk.blend'))
if not opts.no_render:bpy.ops.render.render(write_still=True)
print('DESK_COMPLETE',scene.render.filepath, 'OBJECTS',len(bpy.data.objects))
