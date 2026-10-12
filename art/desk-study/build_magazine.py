"""Original physical magazine in the desk camera. Cover is the user-supplied image UV.
Cycles renders RGBA with an actual shadow catcher. No bitmap editing or text recreation.
"""
import bpy, math, os, sys, json
from pathlib import Path
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

HERE=Path(__file__).resolve().parent
OUT=(HERE/'../../archive/legacy-desk-universes-generated/magazine-3d').resolve();OUT.mkdir(parents=True,exist_ok=True)
COVER=HERE/'references/shinkenchiku-2024-10-cover.png'
bpy.context.preferences.filepaths.save_version=0
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
for m in list(bpy.data.materials):bpy.data.materials.remove(m)

def material(name,color,rough=.76):
    m=bpy.data.materials.new(name);m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*color,1)
    p.inputs['Roughness'].default_value=rough;p.inputs['Specular IOR Level'].default_value=.22
    p.inputs['Coat Weight'].default_value=0
    return m
paper=material('Warm off-white paper edges',(.76,.74,.67),.92)
page_line=material('Fine leaf separation',(.45,.44,.40),.94)
covermat=material('Original supplied Shinkenchiku cover',(.5,.5,.5),.73)
tex=covermat.node_tree.nodes.new('ShaderNodeTexImage');tex.name='User supplied exact cover, unretouched'
tex.image=bpy.data.images.load(str(COVER));tex.interpolation='Linear';tex.image.pack()
# This single link preserves the complete artwork, original typography and source image.
covermat.node_tree.links.new(tex.outputs['Color'],covermat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
hsv=covermat.node_tree.nodes.new('ShaderNodeHueSaturation');hsv.name='Physical ink saturation for monochrome universe'
covermat.node_tree.links.new(tex.outputs['Color'],hsv.inputs['Color'])
covermat.node_tree.links.new(hsv.outputs['Color'],covermat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
back=material('Unprinted dark warm rear cover',(.16,.125,.077),.80)

CENTER=Vector((.76,-.28,.7897));ANGLE=math.radians(-9)
WIDTH=.29;DEPTH=.39;THICK=.0076
root=bpy.data.objects.new('Magazine | fixed desk placement',None);bpy.context.collection.objects.link(root)
root.location=CENTER;root.rotation_euler.z=ANGLE

def box(name,loc,size,mat,bevel=.0005):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc);ob=bpy.context.object;ob.name=name;ob.dimensions=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    ob.data.materials.append(mat);ob.parent=root
    if bevel:
        mod=ob.modifiers.new('Soft paper corners','BEVEL');mod.width=bevel;mod.segments=3
        ob.modifiers.new('Paper block normals','WEIGHTED_NORMAL')
    return ob
box('Magazine | softly rounded page block',(.001,0,THICK/2),(.283,.384,THICK),paper,.00055)
box('Magazine | thin back cover',(0,0,.00022),(WIDTH,DEPTH,.00044),back,.00020)
# The spine is slightly rounded; fine leaves remain a single physical magazine.
box('Magazine | bound spine',(-WIDTH/2+.001,0,THICK*.51),(.0026,DEPTH-.001,THICK+.0001),back,.0006)
for i in range(1,20):
    z=.0005+i*.000345
    box('Magazine | paper edge %02d'%i,(.001,-.19215,z),(.280,.00016,.000055),page_line,0)
    box('Magazine | outer leaf %02d'%i,(.14258,0,z),(.00016,.380,.000055),page_line,0)
# Subtle convex paper cover: the free corner rises below a millimeter, never floats.
verts=[];uv=[];faces=[];NX=32;NY=40
for j in range(NY+1):
    v=j/NY;y=(v-.5)*DEPTH
    for i in range(NX+1):
        u=i/NX;x=(u-.5)*WIDTH
        free_lift=.00045*(u**5)*math.sin(math.pi*v)**2
        bow=.00012*math.sin(math.pi*u)*math.sin(math.pi*v)
        verts.append((x,y,THICK+.00034+free_lift+bow));uv.append((u,v))
for j in range(NY):
    for i in range(NX):
        a=j*(NX+1)+i;faces.append((a,a+1,a+NX+2,a+NX+1))
mesh=bpy.data.meshes.new('Continuous magazine cover surface');mesh.from_pydata(verts,[],faces);mesh.update()
cover=bpy.data.objects.new('Magazine | supplied front cover',mesh);bpy.context.collection.objects.link(cover);cover.parent=root;cover.data.materials.append(covermat)
layer=mesh.uv_layers.new(name='Exact cover UV')
for poly in mesh.polygons:
    poly.use_smooth=True
    for li in poly.loop_indices:layer.data[li].uv=uv[mesh.loops[li].vertex_index]
sol=cover.modifiers.new('Physical cover stock','SOLIDIFY');sol.thickness=.00030;sol.offset=-1
# Desk plane exists only to receive real ray-traced contact shadows.
shadowmat=material('Walnut local shadow receiver',(.20,.10,.055),.80)
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,.7895));ground=bpy.context.object
# Bound to the actual desk top so distant edges cannot add a horizon to the RGBA layer.
ground.name='Desk | transparent shadow catcher';ground.location=(CENTER.x,CENTER.y,.7895);ground.dimensions=(.40,.49,0)
bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
ground.data.materials.append(shadowmat);ground.is_shadow_catcher=True

def aim(ob,point):ob.rotation_euler=(Vector(point)-ob.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=(-1.9,-3.25,2.10));cam=bpy.context.object;cam.name='Exact original wide desk camera'
cam.data.lens=54;cam.data.sensor_width=36;cam.data.dof.use_dof=False;aim(cam,(.06,.16,1.20))
scene=bpy.context.scene;scene.camera=cam
lights=[]
def light(name,pos,power,color,size):
    data=bpy.data.lights.new(name,'AREA');data.energy=power;data.color=color;data.shape='DISK';data.size=size
    ob=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(ob);ob.location=pos;aim(ob,CENTER);lights.append(ob)
light('Window soft source',(-2,-1.8,3.5),850,(.3,.6,1),2.9)
light('Right room ambient source',(2,-.2,2.5),500,(1,.1,.35),2.3)
light('Display reflected bounce',(.25,.7,1.7),70,(1,.4,.2),1.9)
light('Broad front reflected room',(0,-2.2,2.7),90,(1,.9,.8),3)
scene.world.use_nodes=True
worldbg=scene.world.node_tree.nodes.get('Background');worldbg.inputs['Color'].default_value=(.055,.065,.080,1);worldbg.inputs['Strength'].default_value=.35
scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=96;scene.cycles.use_denoising=True
scene.render.threads_mode='FIXED';scene.render.threads=4
scene.render.resolution_x=4758;scene.render.resolution_y=2976;scene.render.resolution_percentage=100
# Blender's native render border preserves the original camera projection, at 3x detail.
scene.render.use_border=True;scene.render.use_crop_to_border=True
scene.render.border_min_x=.67;scene.render.border_max_x=.945
scene.render.border_min_y=.16;scene.render.border_max_y=.37
scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGBA';scene.render.film_transparent=True
scene.view_settings.view_transform='AgX';scene.render.image_settings.color_depth='8'
# Native rendering compositor: preserve alpha and use an exact achromatic output for ink.
scene.use_nodes=True;nodes=scene.node_tree.nodes;nodes.clear()
rl=nodes.new('CompositorNodeRLayers');composite=nodes.new('CompositorNodeComposite')
bw=nodes.new('CompositorNodeRGBToBW');setalpha=nodes.new('CompositorNodeSetAlpha');setalpha.mode='REPLACE_ALPHA'
scene.node_tree.links.new(rl.outputs['Image'],bw.inputs['Image'])
scene.node_tree.links.new(bw.outputs['Val'],setalpha.inputs['Image'])
scene.node_tree.links.new(rl.outputs['Alpha'],setalpha.inputs['Alpha'])
variants={
 'future':{'key':(.12,.55,1),'rim':(1,.055,.28),'fill':(1,.35,.15),'power':(650,460,45,65),'world':(.045,.045,.08)},
 'watercolor':{'key':(.60,.74,1),'rim':(1,.48,.68),'fill':(1,.78,.64),'power':(600,230,30,110),'world':(.10,.085,.11)},
 'comic':{'key':(.62,.76,1),'rim':(1,.33,.25),'fill':(1,.65,.38),'power':(710,300,40,100),'world':(.09,.08,.075)},
 'mandala':{'key':(1,.80,.39),'rim':(.21,.74,.66),'fill':(1,.55,.19),'power':(700,280,35,90),'world':(.10,.09,.06)},
 'renaissance':{'key':(1,.79,.51),'rim':(.85,.59,.34),'fill':(1,.68,.39),'power':(590,160,25,110),'world':(.10,.085,.06)},
 'pop':{'key':(1,.89,.52),'rim':(.15,.39,1),'fill':(1,.64,.15),'power':(760,320,40,85),'world':(.09,.09,.09)},
 'punk':{'key':(.28,.48,1),'rim':(1,.11,.47),'fill':(1,.37,.17),'power':(590,420,35,55),'world':(.055,.045,.075)},
 'ink':{'key':(1,1,1),'rim':(1,1,1),'fill':(1,1,1),'power':(610,220,30,90),'world':(.085,.085,.085)},
 'offset':{'key':(1,.72,.48),'rim':(.22,.54,.9),'fill':(1,.48,.22),'power':(680,240,35,100),'world':(.10,.08,.065)},
 'graffiti':{'key':(.19,.48,.95),'rim':(.74,.09,1),'fill':(1,.23,.26),'power':(620,440,40,65),'world':(.05,.045,.085)},
}
bpy.context.view_layer.update()
# Stable placement diagnostics use the original full-frame desk camera.
corners={}
for label,co in {'topLeft':(-WIDTH/2,DEPTH/2,THICK+.00034),'topRight':(WIDTH/2,DEPTH/2,THICK+.00034),'bottomRight':(WIDTH/2,-DEPTH/2,THICK+.00034),'bottomLeft':(-WIDTH/2,-DEPTH/2,THICK+.00034)}.items():
    p=world_to_camera_view(scene,cam,root.matrix_world@Vector(co));corners[label]=[p.x*100,(1-p.y)*100]
centeruv=world_to_camera_view(scene,cam,CENTER)
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ['future']
names=list(variants) if 'all' in args else args
for name in names:
    v=variants[name]
    scene.view_settings.view_transform='Standard' if name=='ink' else 'AgX'
    scene.node_tree.links.new(setalpha.outputs['Image'] if name=='ink' else rl.outputs['Image'],composite.inputs['Image'])
    for i,ob in enumerate(lights):
        ob.data.energy=v['power'][i]*.22;ob.data.color=v[['key','rim','fill'][i]] if i<3 else ((1,1,1) if name=='ink' else (.86,.91,1))
    worldbg.inputs['Color'].default_value=(*v['world'],1)
    hsv.inputs['Saturation'].default_value=0 if name=='ink' else 1
    paper.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=((.73,.73,.73,1) if name=='ink' else (.76,.74,.67,1))
    page_line.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=((.44,.44,.44,1) if name=='ink' else (.45,.44,.40,1))
    back.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=((.12,.12,.12,1) if name=='ink' else (.16,.125,.077,1))
    shadowmat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=((.11,.11,.11,1) if name=='ink' else (.20,.10,.055,1))
    covermat.node_tree.nodes.get('Principled BSDF').inputs['Roughness'].default_value=.85 if name in ['watercolor','renaissance','ink'] else .73
    scene.render.filepath=str(OUT/(name+'.png'))
    if name=='future' or not (HERE/'shinkenchiku-magazine.blend').exists():bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'shinkenchiku-magazine.blend'))
    bpy.ops.render.render(write_still=True)
    img=bpy.data.images.load(scene.render.filepath,check_existing=False);pixels=list(img.pixels);w,h=img.size
    occupied=[(i%w,i//w) for i in range(w*h) if pixels[4*i+3]>.02]
    xmin=min(p[0] for p in occupied);xmax=max(p[0] for p in occupied);ymin=min(p[1] for p in occupied);ymax=max(p[1] for p in occupied)
    metadata={'size':[w,h],'overlay':'native-render-border','fullFrameSize':[4758,2976],'css':{'left':'67%','top':'63%','width':'27.5%','height':'21%'},'left':xmin/w*100,'right':(xmax+1)/w*100,'top':(h-ymax-1)/h*100,'bottom':(h-ymin)/h*100,'coverCorners':corners,'center':[centeruv.x*100,(1-centeruv.y)*100],'worldCenter':list(CENTER),'rotationDegrees':-9,'physicalSizeMeters':[WIDTH,DEPTH,THICK],'coverSource':str(COVER),'shadow':'Cycles shadow catcher included; receiver bounded to actual desk top','camera':{'location':list(cam.location),'target':[.06,.16,1.20],'lens':54}}
    (OUT/(name+'.json')).write_text(json.dumps(metadata,indent=2))
    print('MAGAZINE_BOUNDS',name,json.dumps(metadata),flush=True)
