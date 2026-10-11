"""Small Blender 4.5 construction helpers; metres, Z up, front faces -Y."""
import bpy, math
from mathutils import Vector

def mat(name, color, rough=.45, metal=0, emission=0):
    m=bpy.data.materials.new(name); m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(*color,1)
    p.inputs['Roughness'].default_value=rough
    p.inputs['Metallic'].default_value=metal
    if emission:
        p.inputs['Emission Color'].default_value=(*color,1)
        p.inputs['Emission Strength'].default_value=emission
    m.diffuse_color=(*color,1)
    return m

def assign(o,m):
    if m:o.data.materials.append(m)
    return o

def box(name, loc, size, material, bevel=.01, rot=None):
    x,y,z=[v/2 for v in size]
    mesh=bpy.data.meshes.new(name+' mesh')
    mesh.from_pydata([(-x,-y,-z),(x,-y,-z),(x,y,-z),(-x,y,-z),(-x,-y,z),(x,-y,z),(x,y,z),(-x,y,z)],[],[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)])
    mesh.update();o=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(o);o.location=loc
    if bevel:
        b=o.modifiers.new('Soft manufactured edges','BEVEL');b.width=bevel;b.segments=3
        b=o.modifiers.new('Weighted corner normals','WEIGHTED_NORMAL')
    if rot:o.rotation_euler=rot
    return assign(o,material)

def ball(name,loc,size,material):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32,ring_count=16,location=loc)
    o=bpy.context.object;o.name=name;o.scale=size
    for f in o.data.polygons:f.use_smooth=True
    return assign(o,material)

def cylinder(name, loc, radius, depth, material, rot=None, vertices=48):
    n=vertices
    verts=[(radius*math.cos(j*math.tau/n),radius*math.sin(j*math.tau/n),z) for z in [-depth/2,depth/2] for j in range(n)]
    faces=[(j,(j+1)%n,(j+1)%n+n,j+n) for j in range(n)]+[tuple(reversed(range(n))),tuple(range(n,2*n))]
    mesh=bpy.data.meshes.new(name+' mesh');mesh.from_pydata(verts,[],faces);mesh.update()
    o=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(o);o.location=loc
    if rot:o.rotation_euler=rot
    b=o.modifiers.new('Edge radius','BEVEL');b.width=min(.004,depth/4);b.segments=3
    b=o.modifiers.new('Weighted normals','WEIGHTED_NORMAL')
    for f in o.data.polygons:f.use_smooth=True
    return assign(o,material)

def tube(name,pts,radius,material):
    c=bpy.data.curves.new(name,'CURVE');c.dimensions='3D';c.bevel_depth=radius;c.bevel_resolution=3;c.resolution_u=16
    s=c.splines.new('BEZIER');s.bezier_points.add(len(pts)-1)
    for p,co in zip(s.bezier_points,pts):p.co=co;p.handle_left_type='AUTO';p.handle_right_type='AUTO'
    o=bpy.data.objects.new(name,c);bpy.context.collection.objects.link(o);return assign(o,material)

def rod(name,a,b,radius,material):
    d=Vector(b)-Vector(a);o=cylinder(name,(Vector(a)+Vector(b))/2,radius,d.length,material)
    o.rotation_euler=d.to_track_quat('Z','Y').to_euler();return o

def text(name, body, loc, size, material, rot=(math.pi/2,0,0), align='CENTER'):
    c=bpy.data.curves.new(name,'FONT');c.body=body;c.align_x=align;c.align_y='CENTER';c.size=size;c.extrude=.00015;c.resolution_u=8
    o=bpy.data.objects.new(name,c);bpy.context.collection.objects.link(o);o.location=loc;o.rotation_euler=rot
    return assign(o,material)

def screen(name,loc,width,height,path,emission=.35):
    m=mat(name+' | luminous pixels',(.9,.9,.9),rough=.4)
    nt=m.node_tree;p=nt.nodes.get('Principled BSDF');t=nt.nodes.new('ShaderNodeTexImage');t.image=bpy.data.images.load(str(path),check_existing=True)
    p.inputs['Base Color'].default_value=(.002,.002,.002,1)
    p.inputs['Specular IOR Level'].default_value=.12
    nt.links.new(t.outputs['Color'],p.inputs['Emission Color']);p.inputs['Emission Strength'].default_value=.85
    bpy.ops.mesh.primitive_plane_add(size=1,location=loc,rotation=(math.pi/2,0,0))
    o=bpy.context.object;o.name=name;o.scale=(width,height,1);return assign(o,m)

def group_since(name,previous):
    c=bpy.data.collections.new(name);bpy.context.scene.collection.children.link(c)
    for o in set(bpy.data.objects)-previous:
        for old in list(o.users_collection):old.objects.unlink(o)
        c.objects.link(o)
    return c
