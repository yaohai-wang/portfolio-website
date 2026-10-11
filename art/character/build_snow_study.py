"""Local personalization study from Blender Studio Snow's authored face topology.
CC BY 4.0, Snow Rig (CC) Blender Foundation | studio.blender.org.
No image-to-3D service is used. Changes remain reviewable; likeness is not approved.
"""
import bpy,sys,math,json,hashlib,argparse
from pathlib import Path
from mathutils import Vector,Matrix
from math import exp,sin,pi
HERE=Path(__file__).resolve().parent;ROOT=HERE.parent.parent
OUT=ROOT/'art/head-study';WEB=ROOT/'dist/assets/character';sys.path.insert(0,str(HERE))
p=argparse.ArgumentParser();p.add_argument('--render',default='front');p.add_argument('--size',type=int,default=1000);p.add_argument('--samples',type=int,default=40);p.add_argument('--bare',action='store_true');p.add_argument('--no-export',action='store_true');p.add_argument('--frame',type=int,default=1);args=p.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
from snow_head_source import load_snow_head
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
result=load_snow_head(ROOT/'art/vendor/snow/Snow/snow_v4.2.blend')
head=result['head'];objects=result['objects'];eyes=result['eyes'];brows=result['brows']
if not isinstance(eyes,(tuple,list)):eyes=[eyes]
if not isinstance(brows,(tuple,list)):brows=[brows]
scene=bpy.context.scene
scene.frame_set(1)


def g(x,z,cx,cz,sx,sz):return exp(-((x-cx)/sx)**2-((z-cz)/sz)**2)
def warp(p):
    x,y,z=p;sgn=1 if x>=0 else -1
    eye=g(abs(x),z,.043,1.623,.040,.050)*max(0,min(1,(-y-.045)/.045))
    xx=x*4.0+sgn*.026*eye
    # Moderated ears and a softer jaw contour; do not let source ears set face width.
    if abs(xx)>.408:xx=sgn*(.408+(abs(xx)-.408)*.48)
    mouth=g(x,z,0,1.536,.055,.034)*max(0,min(1,(-y-.065)/.045))
    xx*=1-.085*mouth
    zz=.782+(z-1.6225)*3.3
    # Keep the reference's horizontal eye opening while allowing animation scale.
    zz-=.14*(z-1.623)*3.3*eye
    # Slightly shorter mid/lower face, retain source lip/eye topology continuity.
    zz+=.014*g(x,z,0,1.478,.075,.040)
    zz-=.018*g(x,z,0,1.584,.035,.027)
    yy=y*3.0+.09
    yy+=.019*g(x,z,0,1.58,.034,.048)
    nose=g(x,z,0,1.582,.038,.036)*max(0,min(1,(-y-.12)/.035))
    xx*=1-.23*nose
    yy+=.026*nose
    # Reduce the source's jutting chin; keep a soft narrow lower facial contour.
    yy+=.014*g(x,z,0,1.483,.069,.035)*max(0,min(1,(-y-.07)/.04))
    # Broaden cheek pads gently without globally inflating the whole head.
    xx+=sgn*.012*g(abs(x),z,.080,1.569,.035,.043)
    xx*=1-.065*g(abs(x),z,.085,1.515,.048,.050)
    # Source head includes a wide neck stump. Tuck this inside the sweater.
    neck=max(0,min(1,(.26-zz)/.28))
    neck=neck*neck*(3-2*neck)
    xx*=1-.70*neck
    yy=(yy-.05)*(1-.62*neck)+.05
    # Lateral/back neck and the source's exposed trapezius stump must follow
    # the collar. Keep the forward jaw untouched instead of shrinking by Z alone.
    throat=max(0,min(1,(.52-zz)/.20))*max(0,min(1,(yy+.20)/.13))
    throat=throat*throat*(3-2*throat)
    xx*=1-.53*throat
    yy=(yy-.05)*(1-.43*throat)+.05
    return Vector((xx,yy,zz))

for ob in objects:
    if ob.type!='MESH':continue
    world=ob.matrix_world.copy()
    if ob.data.shape_keys:
        for key in ob.data.shape_keys.key_blocks:
            for v in key.data:v.co=warp(world@v.co)
    else:
        for v in ob.data.vertices:v.co=warp(world@v.co)
    ob.matrix_world.identity()
    for f in ob.data.polygons:f.use_smooth=True
    ob['source']='Snow Rig (CC) Blender Foundation | studio.blender.org'
    ob['license']='CC BY 4.0'
head.name='Face_PersonalizedTopology'


def mat(name,color,rough=.5,sss=0):
    m=bpy.data.materials.new(name);m.use_nodes=True;bs=m.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=(*color,1);bs.inputs['Roughness'].default_value=rough
    bs.inputs['Specular IOR Level'].default_value=.28;bs.inputs['Subsurface Weight'].default_value=sss
    bs.inputs['Subsurface Radius'].default_value=(1,.43,.22);bs.inputs['Subsurface Scale'].default_value=.018
    m.diffuse_color=(*color,1);return m
skin=mat('Personalized_Skin',(.64,.38,.25),.54,.11)
vc=skin.node_tree.nodes.new('ShaderNodeVertexColor');vc.layer_name='Complexion';skin.node_tree.links.new(vc.outputs['Color'],skin.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
inner=mat('Personalized_SkinInner',(.37,.15,.11),.61,.06)
upper=mat('Personalized_UpperLip',(.56,.25,.21),.49,.09)
lower=mat('Personalized_LowerLip',(.59,.285,.23),.45,.09)
material_indices=[p.material_index for p in head.data.polygons]
head.data.materials.clear()
for m in [skin,inner,upper,lower]:head.data.materials.append(m)
for polygon,idx in zip(head.data.polygons,material_indices):polygon.material_index=idx
color=head.data.color_attributes.new(name='Complexion',type='FLOAT_COLOR',domain='CORNER')
for polygon in head.data.polygons:
    for i in polygon.loop_indices:
        if polygon.material_index:
            # glTF multiplies COLOR_0 with every material. Non-skin slots need
            # white so the authored lip pigment is not tinted twice on export.
            color.data[i].color=(1,1,1,1);continue
        x,y,z=head.data.shape_keys.key_blocks['Basis'].data[head.data.loops[i].vertex_index].co
        b=.22*(g(x,z,.27,.60,.10,.09)+g(x,z,-.27,.60,.10,.09))+.1*g(x,z,0,.65,.08,.06)
        if y>0:b=0
        base=(.66,.397,.273);rose=(.69,.29,.215)
        color.data[i].color=tuple(base[k]*(1-b)+rose[k]*b for k in range(3))+(1,)
# A small-scale woven relief distinguishes clothes from skin without high gloss.
hair=mat('Personalized_Hair',(.014,.009,.007),.62)
hairhi=mat('Personalized_HairHighlights',(.023,.014,.009),.61)
frame=mat('Personalized_AcetateFrame',(.009,.011,.014),.34)
lens=mat('Personalized_ThinLens',(.98,.99,1),.1)
lbs=lens.node_tree.nodes.get('Principled BSDF');lbs.inputs['Alpha'].default_value=.008;lbs.inputs['IOR'].default_value=1.0;lbs.inputs['Specular IOR Level'].default_value=0
lens.diffuse_color=(.97,.99,1,.008);lens.surface_render_method='DITHERED'
coat=mat('Personalized_CharcoalWool',(.020,.024,.033),.92)
knit=mat('Personalized_BlackKnit',(.012,.014,.018),.91)
for m in (coat,knit):
    n=m.node_tree.nodes.new('ShaderNodeTexNoise');n.inputs['Scale'].default_value=210
    b=m.node_tree.nodes.new('ShaderNodeBump');b.inputs['Strength'].default_value=.35;b.inputs['Distance'].default_value=.0014
    m.node_tree.links.new(n.outputs['Fac'],b.inputs['Height']);m.node_tree.links.new(b.outputs['Normal'],m.node_tree.nodes.get('Principled BSDF').inputs['Normal'])
materials=dict(hair=hair,hair_highlight=hairhi,frame=frame,lens=lens,coat=coat,knit=knit,scarf_base=mat('Personalized_ScarfOat',(.57,.44,.29),.94),scarf_dark=mat('Personalized_ScarfDark',(.019,.017,.016),.95),scarf_red=mat('Personalized_ScarfRed',(.28,.024,.025),.94))
for ob in brows:
    ob.name='Face_Brows';ob.data.materials.clear();ob.data.materials.append(hair)
    # Thin the source brow in Z around its local centre, preserving expressive movement.
    zc=sum(v.co.z for v in ob.data.vertices)/max(1,len(ob.data.vertices))
    keys=ob.data.shape_keys.key_blocks if ob.data.shape_keys else []
    if keys:
        for key in keys:
            for v in key.data:v.co.z=zc+(v.co.z-zc)*.62+.049
    else:
        for v in ob.data.vertices:v.co.z=zc+(v.co.z-zc)*.62+.049
# Use the source's actual iris UV texture on its shaped eye surface; no fake highlights.
eyemat=mat('Personalized_EyeSurface',(.9,.9,.9),.26)
img=bpy.data.images.load(str(ROOT/'art/vendor/snow/Snow/textures/eyes_diffuse.png'),check_existing=True);img.pack()
tx=eyemat.node_tree.nodes.new('ShaderNodeTexImage');tx.image=img;eyemat.node_tree.links.new(tx.outputs['Color'],eyemat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
eyemat.node_tree.nodes.get('Principled BSDF').inputs['Coat Weight'].default_value=.16
eyemat.node_tree.nodes.get('Principled BSDF').inputs['Coat Roughness'].default_value=.12
for i,ob in enumerate(eyes):
    is_cornea='cornea' in ob.name.lower()
    ob.name=('Eye_Cornea_' if is_cornea else 'Eye_SourceSurface_')+str(i);ob.data.materials.clear()
    if is_cornea:
        # The shaped eye itself carries a clear-coat highlight. A second shell
        # is retained in editable source, hidden to avoid a cloudy double layer.
        ob.hide_render=True;ob.hide_viewport=True;ob['web_export']=False
        ob.data.materials.append(eyemat)
    else:
        ob.data.materials.append(eyemat)
        ob.shape_key_add(name='Basis')
        for label,angle in [('Look_Left',-.075),('Look_Right',.075)]:
            key=ob.shape_key_add(name=label)
            rotation=Matrix.Rotation(angle,3,'Z')
            for vertex,base in zip(key.data,ob.data.vertices):
                sign=1 if base.co.x>=0 else -1
                center=warp(Vector((sign*.041016,-.100938,1.622532)))
                vertex.co=center+rotation@(base.co-center)
            timeline=([(1,0),(45,0),(63,.75),(88,.75),(102,0),(180,0)] if label=='Look_Left'
                      else [(1,0),(112,0),(127,.45),(149,.45),(167,0),(180,0)])
            for f,value in timeline:key.value=value;key.keyframe_insert('value',frame=f)
# Mouth interior, if returned, is kept with restrained simple PBR.
for ob in objects:
    if ob not in [head]+eyes+brows:
        if 'teeth' in ob.name.lower():m=mat('Mouth_Teeth',(.72,.70,.63),.43)
        else:m=inner
        ob.data.materials.clear();ob.data.materials.append(m)

from head_accessories import build_accessories
acc=build_accessories(materials)
# The same editable source includes both original face topology and custom outfit.
rig=bpy.data.objects.new('Head_LookRig',None);scene.collection.objects.link(rig);rig.location=(0,.03,.24)
bpy.context.view_layer.update()
for ob in objects+acc['head_objects']+acc['offline_hair']:
    mw=ob.matrix_world.copy();ob.parent=rig;ob.matrix_world=mw
for ob in acc['head_objects']+acc['offline_hair']:
    # Source head has its forehead at similar height; preserve intentional center part.
    if ob.name.startswith('Glasses_'):ob.location.y+=.045
    if args.bare:ob.hide_render=True
for ob in objects:
    if ob.type!='MESH' or not ob.data.shape_keys:continue
    for k in ob.data.shape_keys.key_blocks:
        if k.name.startswith('Blink'):
            for f,v in [(1,0),(28,0),(31,1),(35,0),(108,0),(111,1),(115,0),(180,0)]:k.value=v;k.keyframe_insert('value',frame=f)
        elif k.name.startswith('Smile'):
            for f,v in [(1,0),(45,0),(78,.65),(128,.45),(180,0)]:k.value=v*(.9 if k.name.endswith('R') else 1);k.keyframe_insert('value',frame=f)
for f,z,x in [(1,0,0),(38,-.025,.006),(83,-.016,-.008),(127,.028,.009),(180,0,0)]:
    rig.rotation_euler=(x,0,z);rig.keyframe_insert('rotation_euler',frame=f)
scene.frame_start=1;scene.frame_end=180;scene.render.fps=30;scene.frame_set(args.frame)
# Remove external script text blocks from this derived deliverable; original zip stays intact.
for t in list(bpy.data.texts):bpy.data.texts.remove(t)
source_note=bpy.data.texts.new('SOURCE_AND_CHANGES.txt');source_note.write('Snow Rig (CC) Blender Foundation | studio.blender.org\nCC BY 4.0 https://creativecommons.org/licenses/by/4.0/\nSource: https://studio.blender.org/characters/snow/v4/\nLocal changes: head extraction, facial proportion edits across all morphs, brow refinement, skin/eye lookdev, authored dark coat/plaid scarf/glasses/hair, web export.\nPersonal likeness and cinematic art quality remain unapproved. No image-to-3D model generation.\n')

# Lighting and orthographic comparison cameras are stable across iterations.
def area(name,loc,energy,color,size):
    d=bpy.data.lights.new(name,'AREA');d.energy=energy;d.color=color;d.shape='DISK';d.size=size
    o=bpy.data.objects.new(name,d);scene.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector((0,0,.65))-o.location).to_track_quat('-Z','Y').to_euler()
area('Studio_Key',(-2.8,-3.6,3.2),300,(1,.91,.84),3.5)
area('Studio_Fill',(2.4,-2,1.8),145,(.82,.89,1),3)
area('Studio_Rim',(1.4,1.4,2.7),260,(1,.90,.81),2.8)
world=bpy.data.worlds.new('Neutral studio');world.use_nodes=True;world.node_tree.nodes.get('Background').inputs[0].default_value=(.18,.19,.21,1);world.node_tree.nodes.get('Background').inputs[1].default_value=.35;scene.world=world
cd=bpy.data.cameras.new('Portrait camera');cam=bpy.data.objects.new('Portrait camera',cd);scene.collection.objects.link(cam);scene.camera=cam;cd.type='ORTHO';cd.ortho_scale=1.97
views={'front':(0,-5,.73),'three-quarter':(2.5,-4.5,.83),'side':(5,-.04,.76),'back':(0,5,.8)}
cam.location=views.get(args.render,views['front']);cam.rotation_euler=(Vector((0,0,.56))-cam.location).to_track_quat('-Z','Y').to_euler()
scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=args.samples;scene.cycles.use_denoising=True;scene.render.threads_mode='FIXED';scene.render.threads=6
scene.render.resolution_x=args.size;scene.render.resolution_y=args.size;scene.render.resolution_percentage=100;scene.render.film_transparent=True;scene.render.image_settings.file_format='PNG'
scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast';scene.view_settings.exposure=.45
scene['status']='Personalization study based on licensed traditionally modeled topology; not final art acceptance.'
scene['source']='Snow Rig (CC) Blender Foundation | studio.blender.org; CC BY 4.0'
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'yaohai-head-study-v2.blend'))
if args.render!='none':
    # Render the editable source before merging its separate web hair LOD.
    # Otherwise joining hidden web strands makes both LODs appear in the still.
    suffix=('-bare' if args.bare else '')+('-blink' if args.frame==31 else '')
    scene.render.filepath=str(OUT/(args.render+suffix+'-v2.png'));bpy.ops.render.render(write_still=True)
if not args.no_export:
    # Preserve high-level editable objects in source; optimize only in export scene.
    for prefix,newname in [('Hair_','Hair_WebCombined')]:
        group=[o for o in scene.objects if o.name.startswith(prefix) and o.type=='MESH' and o.get('web_export',True) and not o.data.shape_keys]
        if group:
            bpy.ops.object.select_all(action='DESELECT')
            for o in group:o.select_set(True)
            bpy.context.view_layer.objects.active=group[0];bpy.ops.object.join();bpy.context.object.name=newname
    for ob in list(scene.objects):
        if ob.type=='MESH' and ob.get('web_export',True) and not ob.data.shape_keys:
            bpy.context.view_layer.objects.active=ob
            for mod in list(ob.modifiers):bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.ops.object.select_all(action='DESELECT')
    for ob in scene.objects:
        if ob.type not in {'LIGHT','CAMERA'} and ob.get('web_export',True) and not ob.hide_render:ob.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(WEB/'head-study.glb'),export_format='GLB',use_selection=True,export_animations=True,export_animation_mode='SCENE',export_morph=True,export_morph_animation=True,export_apply=False,export_extras=True,export_cameras=False,export_lights=False)
    selected=list(bpy.context.selected_objects)
    stats={'source':'Snow Rig (CC) Blender Foundation | studio.blender.org','license':'CC BY 4.0','source_url':'https://studio.blender.org/characters/snow/v4/','blender':bpy.app.version_string,'mesh_objects':sum(o.type=='MESH' for o in selected),'vertices':sum(len(o.data.vertices) for o in selected if o.type=='MESH'),'shape_key_objects':sum(o.type=='MESH' and o.data.shape_keys is not None for o in selected),'status':'work-in-progress; likeness and art not approved','photo_embedded':False,'source_extraction':result.get('metadata',{})}
    (OUT/'asset-report-v2.json').write_text(json.dumps(stats,ensure_ascii=False,indent=2))
print('PERSONALIZED_HEAD_READY')
