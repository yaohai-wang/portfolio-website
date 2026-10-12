"""Rounded metal weather clock with a blank screen for the live DOM overlay.
Native geometry, fixed desk lens, ten actual procedural illustration materials.
The shared Paint implementation is loaded without executing the spider scene.
"""
import bpy, math, sys, json, ast
from pathlib import Path
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
HERE=Path(__file__).resolve().parent
OUT=(HERE/'../../archive/legacy-desk-universes-generated/clock-3d').resolve();OUT.mkdir(parents=True,exist_ok=True)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
for m in list(bpy.data.materials):bpy.data.materials.remove(m)

def material(name,color,rough=.6,metal=0):
    m=bpy.data.materials.new(name);m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*color,1)
    p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal
    return m
case=material('Clock | illustrated rounded alloy enclosure',(.3,.3,.3),.67,.45)
rim=material('Clock | very thin illustrated metal lip',(.4,.4,.4),.35,.6)
glass=material('Clock | blank dark glass for real DOM content',(.008,.010,.014),.46,.08)
rubber=material('Clock | dark seams and feet',(.008,.008,.01),.82)
label=material('Clock | engraved SNOOZE legend',(.012,.014,.018),.8)
root=bpy.data.objects.new('Clock | original small desk clock location',None);bpy.context.collection.objects.link(root)
root.location=(-.020,.029,.7950)
WIDTH=.255;HEIGHT=.125;DEPTH=.088

def attach(ob,mat):ob.parent=root;ob.data.materials.append(mat);return ob
def box(name,loc,size,mat,bevel=.001):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc);ob=bpy.context.object;ob.name=name;ob.dimensions=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);attach(ob,mat)
    if bevel:
        b=ob.modifiers.new('Rounded detail','BEVEL');b.width=bevel;b.segments=3
        ob.modifiers.new('Surface normals','WEIGHTED_NORMAL')
    return ob
def rounded_outline(w,h,r,n=16):
    out=[]
    for cx,cz,start in [(w/2-r,h/2-r,0),(-w/2+r,h/2-r,90),(-w/2+r,-h/2+r,180),(w/2-r,-h/2+r,270)]:
        for i in range(n+1):
            a=math.radians(start+i*90/n);out.append((cx+r*math.cos(a),cz+r*math.sin(a)))
    return out
def rounded_prism(name,w,h,r,front_y,depth,center_z,mat,bevel=.001):
    shape=rounded_outline(w,h,r);N=len(shape)
    vs=[(x,y,z+center_z) for y in [front_y,front_y+depth] for x,z in shape]
    fs=[tuple(reversed(range(N))),tuple(range(N,2*N))]
    fs.extend([(i,(i+1)%N,(i+1)%N+N,i+N) for i in range(N)])
    me=bpy.data.meshes.new(name);me.from_pydata(vs,[],fs);me.update()
    ob=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(ob);attach(ob,mat)
    if bevel:
        b=ob.modifiers.new('Continuous edge rounding','BEVEL');b.width=bevel;b.segments=3
        ob.modifiers.new('Machined weighted normals','WEIGHTED_NORMAL')
    return ob
def curve(name,points,radius,mat):
    c=bpy.data.curves.new(name,'CURVE');c.dimensions='3D';c.bevel_depth=radius;c.bevel_resolution=3
    s=c.splines.new('POLY');s.points.add(len(points)-1)
    for p,co in zip(s.points,points):p.co=(*co,1)
    ob=bpy.data.objects.new(name,c);bpy.context.collection.objects.link(ob);attach(ob,mat);return ob
rounded_prism('Clock | generous rounded metal housing',WIDTH,HEIGHT,.020,-.044,DEPTH,HEIGHT/2+.004,case,.0025)
rounded_prism('Clock | black glass gasket',.247,.117,.021,-.047,.004,HEIGHT/2+.004,rubber,.0003)
SW,SH,SY,SZ=.240,.108,-.0492,HEIGHT/2+.004
rounded_prism('Clock | complete blank screen surface',SW,SH,.019,SY,.002,SZ,glass,.00025)
pts=[(x,SY-.0003,z+SZ) for x,z in rounded_outline(.245,.113,.021,24)]
curve('Clock | thin brushed metal bezel',pts+[pts[0]],.00065,rim)
for x in [-.086,.086]:box('Clock | discreet rubber foot',(x,.008,-.00075),(.025,.046,.0095),rubber,.001)
button=rounded_prism('Clock | raised SNOOZE capsule',.096,.031,.015,0,.004,0,case,.0005)
button.rotation_euler.x=math.pi/2;button.location=(0,-.001,HEIGHT+.004)
# Rounded capsule on top, mirrored physical button proportions from the reference.
bpy.ops.object.text_add(location=(0,-.001,HEIGHT+.009))
t=bpy.context.object;t.name='Clock | engraved S N O O Z E';t.data.body='S N O O Z E';t.data.size=.0050
t.data.align_x='CENTER';t.data.align_y='CENTER';t.data.extrude=.000018;attach(t,label)

def aim(ob,p):ob.rotation_euler=(Vector(p)-ob.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=(-1.9,-3.25,2.10));cam=bpy.context.object;cam.name='Exact original wide desk lens'
cam.data.lens=54;cam.data.sensor_width=36;cam.data.dof.use_dof=False;aim(cam,(.06,.16,1.20))
scene=bpy.context.scene;scene.camera=cam
scene.render.resolution_x=4758;scene.render.resolution_y=2976;scene.render.resolution_percentage=100
scene.render.use_border=True;scene.render.use_crop_to_border=True
scene.render.border_min_x=.420;scene.render.border_max_x=.580
scene.render.border_min_y=.170;scene.render.border_max_y=.360
scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGBA'
scene.render.image_settings.color_depth='8';scene.render.film_transparent=True
scene.render.engine='CYCLES';scene.cycles.samples=16;scene.cycles.use_denoising=True
scene.render.threads_mode='FIXED';scene.render.threads=2
# This compact object uses little CPU memory while larger desk models render on Metal.
scene.cycles.device='CPU'
scene.view_settings.view_transform='Standard'
scene.world.use_nodes=True;bg=scene.world.node_tree.nodes.get('Background')
bg.inputs['Color'].default_value=(.1,.11,.14,1);bg.inputs['Strength'].default_value=.45
groundmat=material('Clock | local tabletop shadow receiver',(.18,.1,.05),.9)
bpy.ops.mesh.primitive_plane_add(size=1,location=(-.020,.029,.7895));g=bpy.context.object
g.name='Clock | transparent desk shadow catcher';g.dimensions=(.36,.18,0)
bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);g.is_shadow_catcher=True;g.data.materials.append(groundmat)
lights=[]
for name,pos,power,col,size in [('Window',(-2,-1.8,3.5),220,(.5,.7,1),2.9),('Room',(2,-.2,2.5),140,(1,.5,.5),2.3)]:
    d=bpy.data.lights.new(name,'AREA');d.energy=power;d.color=col;d.size=size
    ob=bpy.data.objects.new(name,d);bpy.context.collection.objects.link(ob);ob.location=pos;aim(ob,root.location);lights.append(ob)

# Only reusable shader definitions are evaluated; the other model is never built.
paint_ast=ast.parse((HERE/'sculpt_spider_v3.py').read_text())
selected=[]
for node in paint_ast.body:
    if isinstance(node,(ast.FunctionDef,ast.ClassDef)) and node.name in ['pigment','Paint','style_body']:selected.append(node)
    elif isinstance(node,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='STYLES' for t in node.targets):selected.append(node)
exec(compile(ast.Module(body=selected,type_ignores=[]),'shared-desk-paint','exec'),globals())
OriginalPaint=Paint
class ClockPaint(OriginalPaint):
    def __init__(self,mat):
        super().__init__(mat)
        self.p=self.vector('MULTIPLY',self.p,(7,7,7))
        self.l.new(self.p,self.sep.inputs[0])
    def mix(self,fac,a,b,mode='MIX'):
        if globals().get('CLOCK_STYLE')=='future' and isinstance(b,str):
            b={'498598':'22667d','ad426f':'9b254d','779bb0':'4d92ad'}.get(b,b)
        return super().mix(fac,a,b,mode)
    def shadow(self,shade,level=.63):
        # The clock's visible top and side face the window. Carry print dots onto
        # these planes as well, so the small prop visibly retains its print style.
        if globals().get('CLOCK_STYLE') in ['comic','pop','offset'] and .70<level<.75:level=.91
        return super().shadow(shade,level)
    def dots(self,freq=95,threshold=.68):
        # A diagonal 3D print basis keeps two varying coordinates on the top,
        # front and side; world X/Z alone degenerates into stripes on a flat side.
        u=self.math('ADD',self.x,self.math('MULTIPLY',self.y,.73))
        v=self.math('ADD',self.z,self.math('MULTIPLY',self.y,.61))
        a=self.math('SINE',self.math('MULTIPLY',u,freq))
        b=self.math('SINE',self.math('MULTIPLY',v,freq))
        return self.math('GREATER_THAN',self.math('MULTIPLY',a,b),threshold)
    def stripe(self,freq=100,angle=.6,width=.85):
        if globals().get('CLOCK_STYLE') not in ['comic','pop','offset','renaissance','ink']:
            return super().stripe(freq,angle,width)
        u=self.math('ADD',self.x,self.math('MULTIPLY',self.y,.77))
        v=self.math('ADD',self.z,self.math('MULTIPLY',self.y,.43))
        t=self.math('ADD',self.math('MULTIPLY',u,angle),v)
        t=self.math('ADD',t,self.math('MULTIPLY',self.noise(19),.011))
        return self.math('GREATER_THAN',self.math('SINE',self.math('MULTIPLY',t,freq)),width)
Paint=ClockPaint
red=case
PAL={
 'future':['0b112c','172b43','352643','732943','b64267'],
 'watercolor':['595877','8886a4','b1a8be','d5bdcc','e9d4dc'],
 'comic':['27384c','66798b','a4a7b3','d4c3b4','e8d1ba'],
 'pop':['273759','987177','d9ac67','e8cc89','f8e2a5'],
 'graffiti':['26334f','4a6681','886683','bb889e','d5b5ce'],
 'offset':['334a51','688c88','9eb0a0','c4b399','dec9a7'],
}
bpy.context.view_layer.update()
def project(co):
    p=world_to_camera_view(scene,cam,Vector(co));return [p.x*100,(1-p.y)*100]
screen={k:project(root.matrix_world@Vector(co)) for k,co in {
    'topLeft':(-SW/2,SY-.0005,SZ+SH/2),'topRight':(SW/2,SY-.0005,SZ+SH/2),
    'bottomRight':(SW/2,SY-.0005,SZ-SH/2),'bottomLeft':(-SW/2,SY-.0005,SZ-SH/2)}.items()}
occupied=[]
for ob in root.children:
    for co in ob.bound_box:occupied.append(project(ob.matrix_world@Vector(co)))
bounds={'left':min(p[0] for p in occupied),'right':max(p[0] for p in occupied),'top':min(p[1] for p in occupied),'bottom':max(p[1] for p in occupied)}
meta={'css':{'left':'42%','top':'64%','width':'16%','height':'19%'},'screenCorners':screen,
      'screenLogicalSize':[300,135],'physicalBounds':bounds,'worldCenter':list(root.location),
      'physicalSizeMeters':[WIDTH,DEPTH,HEIGHT],'fullFrameSize':[4758,2976],
      'source':'Native Blender rounded weather clock; real procedural paint/halftone/crosshatch; blank screen for live DOM'}
print('CLOCK_LAYOUT',json.dumps(meta),flush=True)
(OUT/'layout.json').write_text(json.dumps(meta,indent=2))
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ['future']
if 'layout' in args:
    (OUT/'layout.json').write_text(json.dumps(meta,indent=2));sys.exit(0)
scene.use_nodes=True;nodes=scene.node_tree.nodes;nodes.clear()
rl=nodes.new('CompositorNodeRLayers');co=nodes.new('CompositorNodeComposite')
alpha=nodes.new('CompositorNodeMath');alpha.operation='SUBTRACT';alpha.inputs[1].default_value=.06;alpha.use_clamp=True
norm=nodes.new('CompositorNodeMath');norm.operation='DIVIDE';norm.inputs[1].default_value=.94;norm.use_clamp=True
sa=nodes.new('CompositorNodeSetAlpha');sa.mode='REPLACE_ALPHA'
scene.node_tree.links.new(rl.outputs['Alpha'],alpha.inputs[0]);scene.node_tree.links.new(alpha.outputs[0],norm.inputs[0])
scene.node_tree.links.new(norm.outputs[0],sa.inputs['Alpha']);scene.node_tree.links.new(sa.outputs[0],co.inputs[0])
bw=nodes.new('CompositorNodeRGBToBW');scene.node_tree.links.new(rl.outputs['Image'],bw.inputs[0])
names=list(STYLES) if 'all' in args else args
for name in names:
    CLOCK_STYLE=name
    v=dict(STYLES[name])
    if name in PAL:v['colors']=list(zip([.13,.35,.54,.72,.87],PAL[name]))
    if name=='future':v.update({'lens':'5a8ba3','lensDark':'542b56','ink':'162137'})
    style_body(name,v)
    rp=Paint(rim);shade=rp.shade(.08);color=rp.ramp(shade,[(.15,v['ink']),(.46,v['lensDark']),(.72,v['lens'])],'CONSTANT')
    if name in ['comic','pop','ink','renaissance']:color=rp.mix(rp.math('MULTIPLY',rp.stripe(130,.6,.86),.5),color,v['ink'])
    rp.finish(color,.12,0)
    # Keep the complete screen dark and matte, without baked numbers or icons.
    gp=Paint(glass);screenbase='121212' if name=='ink' else ('231f19' if name=='renaissance' else '111721')
    screenlight='212121' if name=='ink' else ('29271f' if name=='renaissance' else '1c2330')
    c=gp.ramp(gp.noise(9),[(.05,screenbase),(.95,screenlight)],'EASE');gp.finish(c,.045,0)
    for mat in [rubber,label]:
        pp=Paint(mat);c=pp.ramp(pp.noise(20),[(0,v['ink']),(1,v['ink'])]);pp.finish(c,.04,0)
    scene.node_tree.links.new(bw.outputs[0] if name=='ink' else rl.outputs['Image'],sa.inputs['Image'])
    scene.render.filepath=str(OUT/(name+'.png'))
    if name=='future':bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'weather-clock.blend'))
    bpy.ops.render.render(write_still=True)
    img=bpy.data.images.load(scene.render.filepath,check_existing=False)
    out=dict(meta);out['size']=list(img.size);out['style']=name;out['surfaceTechnique']=STYLES[name]['note']
    (OUT/(name+'.json')).write_text(json.dumps(out,indent=2))
    print('CLOCK_RENDER',name,json.dumps(out),flush=True)
