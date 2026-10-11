"""Editable, explicitly authored character study. No image-to-3D services.
Run with Blender 4.5: blender -b --python build_head_study.py -- --render front
Coordinates: X horizontal, -Y front, Z up. Each component stays editable.
This is a construction study, not a claim of finished hand sculpting/retopology.
"""
from pathlib import Path
import sys, math, json, random, argparse
import bpy
from mathutils import Vector
from math import sin, cos, pi, sqrt, exp

HERE=Path(__file__).resolve().parent
PROJECT=HERE.parent.parent
OUT=PROJECT/'art'/'head-study'
WEB=PROJECT/'dist'/'assets'/'character'
OUT.mkdir(parents=True,exist_ok=True); WEB.mkdir(parents=True,exist_ok=True)
sys.path.insert(0,str(HERE))
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
p=argparse.ArgumentParser(); p.add_argument('--render',default='front');p.add_argument('--size',type=int,default=1024);p.add_argument('--samples',type=int,default=48);p.add_argument('--device',default='CPU');p.add_argument('--no-export',action='store_true');opts=p.parse_args(args)
random.seed(21)
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
for datablock in bpy.data.materials: bpy.data.materials.remove(datablock)


def material(name,color,rough=.4,metal=0,sss=0):
    m=bpy.data.materials.new(name);m.use_nodes=True
    bs=m.node_tree.nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=(*color,1)
    bs.inputs['Roughness'].default_value=rough;bs.inputs['Metallic'].default_value=metal
    bs.inputs['Subsurface Weight'].default_value=sss
    bs.inputs['Subsurface Radius'].default_value=(1,.43,.22)
    bs.inputs['Subsurface Scale'].default_value=.012
    m.diffuse_color=(*color,1)
    return m

skin=material('Skin | warm diffuse and restrained scatter',(.63,.34,.21),.47,sss=.16)
vc=skin.node_tree.nodes.new('ShaderNodeVertexColor');vc.layer_name='Complexion'
skin.node_tree.links.new(vc.outputs['Color'],skin.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
# Fine material relief remains an offline node; vertex colour is exported.
noise=skin.node_tree.nodes.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=180
bump=skin.node_tree.nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.11;bump.inputs['Distance'].default_value=.00045
skin.node_tree.links.new(noise.outputs['Fac'],bump.inputs['Height']);skin.node_tree.links.new(bump.outputs['Normal'],skin.node_tree.nodes.get('Principled BSDF').inputs['Normal'])
skinplain=material('Skin | eyelids ears neck',(.64,.355,.23),.46,sss=.14)
lipmat=material('Lips | muted rose',(.48,.17,.135),.43,sss=.12)
seammat=material('Mouth | soft inner lip seam',(.19,.045,.033),.58)
nostrilmat=material('Nostril | warm cavity',(.19,.055,.035),.66)
earmat=material('Ear | inner warmth',(.52,.20,.14),.56,sss=.1)
white=material('Eye | warm sclera',(.86,.84,.77),.23)
frame=material('Glasses | charcoal acetate',(.010,.013,.017),.24)
lens=material('Glasses | optical glass',(.98,.99,1),.045)
lens.node_tree.nodes.get('Principled BSDF').inputs['Transmission Weight'].default_value=1
lens.node_tree.nodes.get('Principled BSDF').inputs['IOR'].default_value=1.12
hair=material('Hair | dark umber',(.017,.011,.009),.36)
hairhi=material('Hair | subtle variation',(.033,.021,.016),.4)
coat=material('Coat | charcoal wool',(.026,.031,.041),.89)
knit=material('Knit | black rib',(.014,.017,.022),.91)
scarf=material('Scarf | warm oatmeal',(.54,.41,.26),.93)
scarf_dark=material('Scarf | dark plaid',(.022,.018,.017),.94)
scarf_red=material('Scarf | burgundy thread',(.31,.023,.028),.92)
materials=dict(hair=hair,hair_highlight=hairhi,frame=frame,lens=lens,coat=coat,knit=knit,scarf_base=scarf,scarf_dark=scarf_dark,scarf_red=scarf_red)


def mesh(name,verts,faces,mat,subdiv=0):
    data=bpy.data.meshes.new(name);data.from_pydata(verts,[],faces);data.update()
    ob=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(ob);data.materials.append(mat)
    for f in data.polygons:f.use_smooth=True
    if subdiv:
        mod=ob.modifiers.new('Surface refinement | editable control mesh','SUBSURF');mod.levels=subdiv;mod.render_levels=subdiv
    return ob

def uvball(name,loc,scale,mat,segments=48,rings=32):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments,ring_count=rings,location=loc)
    ob=bpy.context.object;ob.name=name;ob.scale=scale
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    ob.data.materials.append(mat)
    for f in ob.data.polygons:f.use_smooth=True
    return ob

def tube(name,pts,radii,mat,sides=8):
    verts=[];faces=[]
    for i,point in enumerate(pts):
        pt=Vector(point);t=(Vector(pts[min(i+1,len(pts)-1)])-Vector(pts[max(0,i-1)])).normalized()
        n=t.cross(Vector((0,1,0))).normalized()
        if n.length<.01:n=Vector((1,0,0))
        b=t.cross(n).normalized()
        r=radii[i] if isinstance(radii,list) else radii
        for j in range(sides):verts.append(pt+r*(n*cos(2*pi*j/sides)+b*sin(2*pi*j/sides)))
        if i:
            for j in range(sides):
                a=(i-1)*sides+j;an=(i-1)*sides+(j+1)%sides
                faces.append((a,an,i*sides+(j+1)%sides,i*sides+j))
    faces.extend([tuple(reversed(range(sides))),tuple((len(pts)-1)*sides+j for j in range(sides))])
    return mesh(name,verts,faces,mat)

# A designed sagittal profile and head cross-sections; no external generated mesh.
# z, half-width, front depth, back depth, centerY
PROFILE=[(.185,.035,.060,.065,.04),(.212,.145,.179,.15,.055),(.265,.218,.235,.195,.058),(.34,.285,.25,.225,.062),(.43,.338,.273,.25,.065),(.53,.381,.290,.271,.062),(.64,.412,.291,.29,.057),(.75,.421,.272,.309,.046),(.86,.419,.270,.321,.034),(.98,.403,.265,.314,.025),(1.085,.357,.246,.279,.02),(1.16,.262,.188,.216,.02),(1.205,.105,.091,.093,.02),(1.218,.012,.013,.014,.02)]

def profile(z,column):
    for i in range(len(PROFILE)-1):
        if z<=PROFILE[i+1][0]:
            u=(z-PROFILE[i][0])/(PROFILE[i+1][0]-PROFILE[i][0]);u=max(0,min(1,u))
            a=PROFILE[max(0,i-1)][column];b=PROFILE[i][column];c=PROFILE[i+1][column];d=PROFILE[min(len(PROFILE)-1,i+2)][column]
            return .5*((2*b)+(-a+c)*u+(2*a-5*b+4*c-d)*u*u+(-a+3*b-3*c+d)*u*u*u)
    return PROFILE[-1][column]

def g(x,z,cx,cz,sx,sz):return exp(-((x-cx)/sx)**2-((z-cz)/sz)**2)

def front_y(x,z):
    w=max(.02,profile(z,1));s=min(.9999,abs(x)/w)
    depth=profile(z,2)*(sqrt(max(0,1-s*s))**.63)
    y=profile(z,4)-depth
    # Nose is part of the continuous head surface.
    y-=.057*g(x,z,0,.795,.060,.15)
    y-=.105*g(x,z,0,.673,.057,.095)
    y-=.135*g(x,z,0,.606,.069,.040)
    y-=.069*(g(x,z,.071,.586,.040,.037)+g(x,z,-.071,.586,.040,.037))
    y-=.025*g(x,z,0,.560,.029,.031)
    # Philtrum and mouth muzzle, cheek pads, chin, brow ridges.
    y-=.025*g(x,z,0,.487,.146,.081)
    y-=.021*g(x,z,0,.297,.13,.050)
    y-=.028*(g(x,z,.254,.626,.112,.10)+g(x,z,-.254,.626,.112,.10))
    y-=.020*(g(x,z,.200,.885,.143,.045)+g(x,z,-.200,.885,.143,.045))
    y+=.023*(g(x,z,.205,.784,.133,.071)+g(x,z,-.205,.784,.133,.071))
    return y

N=192;M=150;verts=[];faces=[]
for iz in range(M+1):
    z=.185+(1.218-.185)*iz/M;w=profile(z,1)
    for it in range(N):
        a=2*pi*it/N;x=w*sin(a);c=cos(a)
        if c>=0:y=front_y(x,z)
        else:y=profile(z,4)+profile(z,3)*(-c)**.8
        verts.append((x,y,z))
for iz in range(M):
    for it in range(N):
        ids=(iz*N+it,iz*N+(it+1)%N,(iz+1)*N+(it+1)%N,(iz+1)*N+it)
        center=sum((Vector(verts[j]) for j in ids),Vector())/4
        # Eye apertures are covered by designed concentric eyelid loops.
        aperture=((abs(center.x)-.205)/.144)**2+((center.z-.782)/.096)**2
        if center.y<0 and aperture<1:continue
        faces.append(ids)
faces.extend([tuple(reversed(range(N))),tuple(M*N+j for j in range(N))])
head=mesh('Face_HeadControlSurface',verts,faces,skin)
head['construction']='Authored cross-sections and continuous facial relief; inspect eye patch joins before production retopology.'
col=head.data.color_attributes.new(name='Complexion',type='FLOAT_COLOR',domain='POINT')
for i,v in enumerate(head.data.vertices):
    x,y,z=v.co
    blush=min(.5,.45*(g(x,z,.28,.633,.104,.082)+g(x,z,-.28,.633,.104,.082))+.19*g(x,z,0,.60,.083,.065)) if y<0 else 0
    base=(.66,.378,.248);rose=(.73,.248,.19)
    col.data[i].color=tuple(base[k]*(1-blush)+rose[k]*blush for k in range(3))+(1,)
head.shape_key_add(name='Basis')
for side,label in [(-1,'R'),(1,'L')]:
    key=head.shape_key_add(name='Smile_'+label)
    for v,k in zip(head.data.vertices,key.data):
        x,y,z=v.co;weight=g(x,z,side*.16,.46,.12,.13)*max(0,min(1,-y*8))
        k.co.z+=.012*weight;k.co.x+=side*.006*weight;k.co.y-=.006*weight

# Neck is a controlled section surface too; shared head source stays fully editable.
neckv=[];neckf=[]
for z,rx,ry,cy in [(-.12,.17,.145,.07),(-.035,.168,.14,.07),(.11,.147,.139,.07),(.24,.146,.14,.065),(.34,.164,.153,.065)]:
    for j in range(64):a=2*pi*j/64;neckv.append((rx*sin(a),cy-ry*cos(a),z))
for i in range(4):
    for j in range(64):a=i*64+j;b=i*64+(j+1)%64;neckf.append((a,b,b+64,a+64))
neck=mesh('Face_Neck',neckv,neckf,skinplain,1)

# Sculpted ear shell with helix, concha and tragus, rather than a flat texture.
for side in [-1,1]:
    ev=[];ef=[];count=64;rows=10
    for r in range(rows+1):
        t=r/rows
        for j in range(count):
            a=2*pi*j/count
            x=side*(.423+.079*t*cos(a));z=.670+.127*t*sin(a)
            y=-.024-.048*(1-t*t)+.016*sin(a)+.016*cos(a)
            ev.append((x,y,z))
    for r in range(rows):
        for j in range(count):ef.append((r*count+j,r*count+(j+1)%count,(r+1)*count+(j+1)%count,(r+1)*count+j))
    if side>0:ef=[tuple(reversed(f)) for f in ef]
    ear=mesh('Face_Ear_'+str(side),ev,ef,skinplain,1)
    # Shallow back volume.
    uvball('Face_EarBack_'+str(side),(side*.436,.004,.670),(.073,.045,.123),skinplain)
    pts=[]
    for j in range(81):
        a=2*pi*j/80;pts.append((side*(.423+.071*cos(a)),-.035+.016*sin(a)+.016*cos(a),.670+.116*sin(a)))
    tube('Face_EarHelix_'+str(side),pts,.010,skinplain,10)
    uvball('Face_EarConcha_'+str(side),(side*.435,-.076,.657),(.030,.006,.058),earmat,32,24)
    uvball('Face_Tragus_'+str(side),(side*.400,-.063,.648),(.020,.019,.036),skinplain,24,16)

# Tiny nostril cavity geometry follows the front nose surface.
for s in [-1,1]:
    y=front_y(s*.052,.566)-.004
    ob=uvball('Face_Nostril_'+str(s),(s*.051,y,.570),(.026,.009,.011),nostrilmat,32,16);ob.rotation_euler[1]=s*.23

# Lips have a cupid's bow, independent upper/lower volumes and a fine seam.
def mouthline(t):return .450+.011*abs(t)**2
for upper in [True,False]:
    vv=[];ff=[];nx=80;ny=10
    for j in range(ny+1):
        u=j/ny
        for i in range(nx+1):
            t=-1+2*i/nx;x=.137*t;seam=mouthline(t);fall=max(0,1-t*t)**.66
            thick=(.026+.012*exp(-((abs(t)-.31)/.17)**2)-.006*exp(-(t/.16)**2)) if upper else .034
            z=seam+(1 if upper else -1)*thick*fall*u
            y=front_y(x,z)-.002-.027*fall*sin(pi*(.18+.74*u))
            if u==1:y=front_y(x,z)-.001
            vv.append((x,y,z))
    for j in range(ny):
        for i in range(nx):a=j*(nx+1)+i;ff.append((a,a+1,a+nx+2,a+nx+1))
    if not upper:ff=[tuple(reversed(f)) for f in ff]
    ob=mesh('Face_UpperLip' if upper else 'Face_LowerLip',vv,ff,lipmat)
    ob.shape_key_add(name='Basis')
    for side,label in [(-1,'R'),(1,'L')]:
        key=ob.shape_key_add(name='Smile_'+label)
        for v,k in zip(ob.data.vertices,key.data):
            w=max(0,side*v.co.x/.137)**1.2
            k.co.z+=.014*w;k.co.x+=side*.012*w;k.co.y+=.004*w
pts=[]
for i in range(81):
    t=-1+2*i/80;x=.137*t;z=mouthline(t)
    pts.append((x,front_y(x,z)-.016*(max(0,1-t*t)**.66)-.003,z))
seam=tube('Face_LipSeam',pts,[.0015+.001*max(0,sin(pi*i/80)) for i in range(81)],seammat,6)
seam.shape_key_add(name='Basis')
for side,label in [(-1,'R'),(1,'L')]:
    key=seam.shape_key_add(name='Smile_'+label)
    for v,k in zip(seam.data.vertices,key.data):
        w=max(0,side*v.co.x/.137)**1.2;k.co.z+=.014*w;k.co.x+=side*.012*w;k.co.y+=.004*w

# Procedural iris texture, authored mathematically (no face/photo projection).
size=512;img=bpy.data.images.new('Iris | radial brown fibres',size,size,alpha=True);pix=[]
for iy in range(size):
    for ix in range(size):
        x=(ix+.5)/size*2-1;y=(iy+.5)/size*2-1;r=sqrt(x*x+y*y);a=math.atan2(y,x)
        fiber=(sin(a*83+sin(r*31)*1.8)+.55*sin(a*151+r*23)+.28*sin(a*291-r*19))/1.83
        if r<.36:rgb=(.005,.003,.003)
        else:
            gain=.72+.19*fiber;outer=max(0,min(1,(1-r)/.12));inner=max(0,min(1,(r-.36)/.1))
            v=gain*(.25+.75*outer)*(.52+.48*inner)
            rgb=(.30*v,.14*v,.065*v)
        pix.extend((*rgb,1))
img.pixels.foreach_set(pix);img.filepath_raw=str(OUT/'iris-brown.png');img.file_format='PNG';img.save();img.pack()
irismat=material('Eye | brown radial iris',(.23,.12,.055),.27)
tex=irismat.node_tree.nodes.new('ShaderNodeTexImage');tex.image=img
irismat.node_tree.links.new(tex.outputs['Color'],irismat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
corneamat=material('Eye | clear corneal shell',(.99,1,1),.038)
bs=corneamat.node_tree.nodes.get('Principled BSDF');bs.inputs['Transmission Weight'].default_value=1;bs.inputs['IOR'].default_value=1.376
bs.inputs['Coat Weight'].default_value=.3

EYEX=.205;EYEZ=.782;EYEY=-.245;RX=.136;RY=.131;RZ=.118

def eye_y(dx,dz):return EYEY-RY*sqrt(max(.005,1-(dx/RX)**2-(dz/RZ)**2))
def lid_front(x,z,cx,y):
    q=1-((x-cx)/(RX*1.009))**2-((z-EYEZ)/(RZ*1.009))**2
    if q>0:y=min(y,EYEY-.001-RY*1.016*sqrt(q)-.0035)
    return y
for s,label in [(-1,'R'),(1,'L')]:
    cx=s*EYEX
    pivot=bpy.data.objects.new('EyePivot_'+label,None);bpy.context.collection.objects.link(pivot);pivot.location=(cx,EYEY,EYEZ)
    bpy.context.view_layer.update()
    eye=uvball('Eye_Sclera_'+label,(cx,EYEY,EYEZ),(RX,RY,RZ),white)
    eye.parent=pivot;eye.matrix_parent_inverse=pivot.matrix_world.inverted()
    # Curved iris disk follows the globe surface.
    vv=[];ff=[];uvs=[];segments=96;rings=12;radius=.052
    for j in range(rings+1):
        rad=radius*j/rings
        for i in range(segments):
            a=2*pi*i/segments;dx=rad*cos(a);dz=rad*sin(a)
            vv.append((cx+dx,eye_y(dx,dz+.003)-.0015,EYEZ+dz+.003));uvs.append((.5+dx/(2*radius),.5+dz/(2*radius)))
    for j in range(rings):
        for i in range(segments):ff.append((j*segments+i,j*segments+(i+1)%segments,(j+1)*segments+(i+1)%segments,(j+1)*segments+i))
    iris=mesh('Eye_Iris_'+label,vv,[tuple(reversed(f)) for f in ff],irismat);uv=iris.data.uv_layers.new(name='UVMap')
    for f in iris.data.polygons:
        for li in f.loop_indices:uv.data[li].uv=uvs[iris.data.loops[li].vertex_index]
    iris.parent=pivot;iris.matrix_parent_inverse=pivot.matrix_world.inverted()
    cornea=uvball('Eye_Cornea_'+label,(cx,EYEY-.001,EYEZ),(RX*1.009,RY*1.016,RZ*1.009),corneamat)
    cornea.parent=pivot;cornea.matrix_parent_inverse=pivot.matrix_world.inverted()
    # Concentric quad eyelid patch: opening is almond-shaped, outer loops merge into face.
    vv=[];ff=[];n=96;layers=12
    blinkcoords=[]
    for r in range(layers+1):
        t=r/layers;smooth=t*t*(3-2*t)
        for i in range(n):
            a=2*pi*i/n;c=cos(a);sn=sin(a)
            dx=.122*c;dz=(.058 if sn>=0 else .037)*math.copysign(abs(sn)**.83,sn)+.007*s*c
            x0=cx+dx;z0=EYEZ+dz
            xo=cx+.188*c;zo=EYEZ+(.137 if sn>=0 else .127)*sn+.004*s*c
            x=x0*(1-smooth)+xo*smooth;z=z0*(1-smooth)+zo*smooth
            yi=eye_y(dx,dz)-.003;yo=front_y(xo,zo)-.001
            y=yi*(1-smooth)+yo*smooth-.007*sin(pi*t)
            y=lid_front(x,z,cx,y)
            vv.append((x,y,z))
            zdest=EYEZ-.003+.007*s*c
            zblink=z+(zdest-z0)*(1-smooth)
            yblink=eye_y(dx,zdest-EYEZ)-.006
            blinkcoords.append((x,lid_front(x,zblink,cx,y+(yblink-yi)*(1-smooth)),zblink))
    for r in range(layers):
        for i in range(n):ff.append((r*n+i,r*n+(i+1)%n,(r+1)*n+(i+1)%n,(r+1)*n+i))
    lid=mesh('Face_Eyelid_'+label,vv,[tuple(reversed(f)) for f in ff],skinplain)
    lid.shape_key_add(name='Basis');key=lid.shape_key_add(name='Blink_'+label)
    for dest,value in zip(key.data,blinkcoords):dest.co=value
    # Fine upper-lid margin and crease, with matching blink deformation.
    pts=[]
    for i in range(65):
        a=pi*i/64;dx=.122*cos(a);dz=.058*sin(a)**.83+.007*s*cos(a)
        pts.append((cx+dx,eye_y(dx,dz)-.004,EYEZ+dz))
    margin=tube('Face_LidMargin_'+label,pts,[.0014+.0016*sin(pi*i/64) for i in range(65)],seammat,6)
    margin.shape_key_add(name='Basis');k=margin.shape_key_add(name='Blink_'+label)
    for v,d in zip(margin.data.vertices,k.data):
        dx=v.co.x-cx;zto=EYEZ-.003+.007*s*max(-1,min(1,dx/.122));d.co.z=zto;d.co.y=eye_y(dx,zto-EYEZ)-.007
    # Brows: controlled arc with tapered individual hairs.
    for j in range(62):
        t=j/61;xx=cx+s*(-.12+.24*t);zz=.907+.024*sin(pi*t)-.019*t
        yy=front_y(xx,zz)-.005
        length=.016+.014*sin(pi*t);pts=[(xx-s*.004,yy,zz-.003),(xx,yy-.003,zz+.006),(xx+s*.006,yy,zz+length)]
        tube('Face_Brow_'+label+'_'+str(j),pts,[.0014,.0018,.00025],hair,5)

# Accessory module is independent so hair/glasses can be iterated without face rewrites.
try:
    from head_accessories import build_accessories
    build_accessories(materials)
except ImportError:
    print('Accessories not yet present; exporting bare-head study.')

# Parent the expressive head around the neck; clothing stays outside facial motion.
rig=bpy.data.objects.new('Head_LookRig',None);bpy.context.collection.objects.link(rig);rig.location=(0,.035,.27)
bpy.context.view_layer.update()
for ob in list(bpy.context.scene.objects):
    if ob==rig or ob.parent is not None or ob.name=='Face_Neck':continue
    if ob.name.startswith(('Face_','Eye','Hair_','Glasses_')):
        mat=ob.matrix_world.copy();ob.parent=rig;ob.matrix_world=mat

# One 6-second subtle performance, editable per object/shape key.
for frameidx,rz,rx in [(1,0,0),(35,-.035,.01),(75,-.018,-.01),(112,.035,.015),(145,.018,.004),(180,0,0)]:
    rig.rotation_euler=(rx,0,rz);rig.keyframe_insert('rotation_euler',frame=frameidx,group='Gentle head turn')
for ob in bpy.context.scene.objects:
    if ob.type=='MESH' and ob.data.shape_keys:
        for k in ob.data.shape_keys.key_blocks:
            if k.name.startswith('Blink'):
                for f,val in [(1,0),(27,0),(30,1),(33,0),(106,0),(109,1),(113,0),(180,0)]:k.value=val;k.keyframe_insert('value',frame=f)
            if k.name.startswith('Smile'):
                offset=.87 if k.name.endswith('R') else 1
                for f,val in [(1,.16),(42,.16),(76,.52),(126,.42),(180,.16)]:k.value=val*offset;k.keyframe_insert('value',frame=f)
    if ob.name.startswith('EyePivot'):
        for f,rz,rx in [(1,0,0),(38,.035,.009),(78,.014,0),(118,-.025,.008),(180,0,0)]:
            ob.rotation_euler=(rx,0,rz);ob.keyframe_insert('rotation_euler',frame=f)
for action in bpy.data.actions:action.name='Head_LookAlive_'+action.name
scene=bpy.context.scene;scene.frame_start=1;scene.frame_end=180;scene.render.fps=30;scene.frame_set(1)

# A neutral softbox rig: actual geometry checks can disable beauty materials.
def area(name,loc,energy,color,size,target=(0,0,.65)):
    data=bpy.data.lights.new(name,'AREA');data.energy=energy;data.color=color;data.shape='DISK';data.size=size
    ob=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(ob);ob.location=loc;ob.rotation_euler=(Vector(target)-ob.location).to_track_quat('-Z','Y').to_euler();return ob
area('Studio_Key',(-2.8,-3.6,3.2),350,(1,.87,.76),3.0)
area('Studio_Fill',(2.4,-2,1.8),165,(.73,.83,1),2.7)
area('Studio_Rim',(1.4,1.4,2.7),440,(1,.86,.71),2.0)
area('Studio_EyeCard',(-.5,-3,1.1),22,(1,1,1),.7)
world=bpy.data.worlds.new('Warm studio environment');world.use_nodes=True;world.node_tree.nodes.get('Background').inputs[0].default_value=(.13,.16,.20,1);world.node_tree.nodes.get('Background').inputs[1].default_value=.32;scene.world=world
camdata=bpy.data.cameras.new('Portrait lens');cam=bpy.data.objects.new('Portrait camera',camdata);bpy.context.collection.objects.link(cam);scene.camera=cam
camdata.type='ORTHO';camdata.ortho_scale=1.90;camdata.lens=75
views={'front':(0,-5,.76),'three-quarter':(2.5,-4.5,.90),'side':(5,-.05,.78),'back':(0,5,.8)}
cam.location=views.get(opts.render,views['front']);cam.rotation_euler=(Vector((0,0,.58))-cam.location).to_track_quat('-Z','Y').to_euler()
scene.render.engine='CYCLES';scene.cycles.samples=opts.samples;scene.cycles.use_denoising=True
try:
    if opts.device=='METAL':
        prefs=bpy.context.preferences.addons['cycles'].preferences;prefs.compute_device_type='METAL';prefs.get_devices()
        for dev in prefs.devices:dev.use=dev.type=='METAL'
        if any(d.type=='METAL' for d in prefs.devices):scene.cycles.device='GPU'
    else:scene.cycles.device='CPU';scene.render.threads_mode='FIXED';scene.render.threads=6
except Exception as e:print('Cycles CPU fallback:',e)
scene.render.resolution_x=opts.size;scene.render.resolution_y=opts.size;scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG';scene.render.film_transparent=True
scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast';scene.view_settings.exposure=.35
scene['asset_status']='Authored editable head construction study. Likeness, eye-patch topology and cinematic quality not approved.'
scene['source']='Local mathematical/control-point mesh and curve authoring; no Meshy or image-to-3D output.'
scene['reference_role']='User photos: proportions; cartoon v8: style candidate, not final approval.'

# Keep source in .blend before any export conversion. Save baked iris in the file.
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'yaohai-head-study.blend'))
if not opts.no_export:
    # Preserve individual editable pieces in the saved source; combine static
    # parts only for web draw-call control. Facial morph objects remain separate.
    for prefix,newname in [('Face_Brow_','Face_BrowsCombined'),('Hair_','Hair_WebCombined')]:
        group=[o for o in scene.objects if o.name.startswith(prefix) and o.type=='MESH' and o.get('web_export',True) and not o.data.shape_keys]
        if group:
            bpy.ops.object.select_all(action='DESELECT')
            for o in group:o.select_set(True)
            bpy.context.view_layer.objects.active=group[0];bpy.ops.object.join();bpy.context.object.name=newname
    bpy.ops.object.select_all(action='DESELECT')
    selected=[]
    for ob in scene.objects:
        if ob.type not in {'LIGHT','CAMERA'} and not ob.hide_render and ob.get('web_export',True):
            ob.select_set(True);selected.append(ob)
    # Curves are converted only in the temporary export scene; .blend source retains them.
    for ob in list(selected):
        if ob.type=='CURVE':
            bpy.ops.object.select_all(action='DESELECT');ob.select_set(True);bpy.context.view_layer.objects.active=ob;bpy.ops.object.convert(target='MESH')
        if ob.type=='MESH' and not ob.data.shape_keys:
            bpy.context.view_layer.objects.active=ob
            for mod in list(ob.modifiers):bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.ops.object.select_all(action='DESELECT')
    for ob in scene.objects:
        if ob.type not in {'LIGHT','CAMERA'} and not ob.hide_render and ob.get('web_export',True):ob.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(WEB/'head-study.glb'),export_format='GLB',use_selection=True,export_animations=True,export_animation_mode='SCENE',export_morph=True,export_morph_animation=True,export_apply=False,export_extras=True,export_cameras=False,export_lights=False)
    stats={'source':'Blender authored control meshes and curves, no image-to-3D','blender':bpy.app.version_string,'mesh_objects':sum(o.type=='MESH' for o in selected),'vertices':sum(len(o.data.vertices) for o in selected if o.type=='MESH'),'shape_key_objects':sum(o.type=='MESH' and o.data.shape_keys is not None for o in selected),'status':'work-in-progress; not art approved','reference_photos_embedded':False}
    (OUT/'asset-report.json').write_text(json.dumps(stats,ensure_ascii=False,indent=2))
if opts.render!='none':
    scene.render.filepath=str(OUT/(opts.render+'.png'));bpy.ops.render.render(write_still=True)
print('HEAD_STUDY_COMPLETE',OUT)
