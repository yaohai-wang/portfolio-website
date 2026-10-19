"""Editable 18 cm, unbranded silver/black/teal open-wheel desk miniature.

Reproduce the complete scene (Blender 4.5):
  blender -b --python art/desk-study/build_f1_car.py
The existing desk-unified.blend is read only; output is desk-unified-f1.blend.
Coordinates are metres, Z up, nose toward local -Y. No external textures.
"""
import argparse
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from desk_kit import mat, box, cylinder, tube

TAG = 'f1-car'
PREFIX = 'F1 car | '
LOCATION = (-.426, -.300, .797)
YAW = math.radians(16)


def build(location=LOCATION, yaw=YAW):
    """Add only the car hierarchy. Existing objects/materials are untouched."""
    if any(o.get('desk_prop') == TAG for o in bpy.context.scene.objects):
        raise ValueError('An F1 car already exists; rebuild from the original source scene.')
    previous = set(bpy.data.objects)
    silver = mat(PREFIX+'satin silver body', (.36,.40,.43), .32, .82)
    carbon = mat(PREFIX+'graphite aerodynamic surfaces', (.012,.017,.021), .46, .12)
    rubber = mat(PREFIX+'slick tyre rubber', (.009,.011,.012), .82, 0)
    teal = mat(PREFIX+'teal painted accents', (.008,.48,.38), .37, .08)
    rim = mat(PREFIX+'dark machined wheels', (.055,.069,.074), .30, .78)
    seat = mat(PREFIX+'cockpit upholstery', (.015,.018,.018), .74, 0)
    silver['desk_semantic'] = 'silver'
    for m in (carbon, rubber, rim, seat):
        m['desk_semantic'] = 'dark-hardware'
    teal['desk_semantic'] = 'teal'

    def block(name, loc, size, material, bevel=.0006):
        return box(PREFIX+name, loc, size, material, bevel)

    def loft(name, sections, material):
        # Eight-sided rounded rectangular sections keep a legible silhouette.
        verts, faces = [], []
        for y, width, bottom, top in sections:
            dz = (top-bottom)*.2
            verts += [(-width*.72,y,bottom), (width*.72,y,bottom),
                      (width,y,bottom+dz), (width,y,top-dz),
                      (width*.72,y,top), (-width*.72,y,top),
                      (-width,y,top-dz), (-width,y,bottom+dz)]
        for k in range(len(sections)-1):
            for j in range(8):
                a=k*8+j; b=k*8+(j+1)%8
                faces.append((a,b,b+8,a+8))
        faces += [tuple(reversed(range(8))), tuple(range(len(verts)-8,len(verts)))]
        mesh=bpy.data.meshes.new(PREFIX+name+' mesh')
        mesh.from_pydata(verts,[],faces); mesh.update()
        obj=bpy.data.objects.new(PREFIX+name,mesh); bpy.context.collection.objects.link(obj)
        obj.data.materials.append(material)
        bevel=obj.modifiers.new('Fine miniature edge radius','BEVEL');bevel.width=.00045;bevel.segments=2
        obj.modifiers.new('Weighted corner normals','WEIGHTED_NORMAL')
        return obj

    def rod(name, a, b, radius, material):
        delta=Vector(b)-Vector(a)
        obj=cylinder(PREFIX+name,(Vector(a)+Vector(b))/2,radius,delta.length,material,vertices=12)
        obj.rotation_euler=delta.to_track_quat('Z','Y').to_euler()
        obj.modifiers['Edge radius'].width=radius*.15
        obj.modifiers['Edge radius'].segments=2
        return obj

    # Continuous floor, diffuser and tapered monocoque.
    loft('carbon floor', [(-.070,.009,.0035,.005),(-.032,.023,.0035,.005),
         (.033,.023,.0035,.005),(.073,.020,.005,.009)], carbon)
    loft('silver monocoque and tapered nose', [(-.086,.0035,.007,.010),
         (-.061,.0045,.008,.014),(-.029,.0105,.009,.020),
         (-.010,.0105,.009,.021),(.023,.009,.010,.019),(.060,.004,.008,.016)],silver)
    block('nose teal stripe',(0,-.058,.0146),(.0019,.035,.0007),teal,.00025)
    for side in (-1,1):
        pod=loft(('left' if side<0 else 'right')+' sculpted sidepod',
                 [(-.022,.006,.008,.018),(-.012,.008,.007,.022),
                  (.019,.006,.007,.019),(.048,.003,.007,.012)],silver)
        pod.location.x=side*.014
        block('sidepod dark intake '+str(side),(side*.014,-.0222,.015),(.010,.0014,.006),carbon)
        line=tube(PREFIX+'teal sidepod sweep '+str(side),
                  [(side*.020,-.019,.019),(side*.021,.005,.018),(side*.014,.043,.012)],.00085,teal)
        line.data.bevel_resolution=2;line.data.resolution_u=8
        for j in range(4):
            block('sidepod cooling slot '+str(side)+' '+str(j),
                  (side*.012,.012+j*.005,.020-j*.0007),(.007,.0011,.0006),carbon,.0002)
        block('floor teal edge '+str(side),(side*.022,.005,.0058),(.0012,.058,.0008),teal,.0002)

    # Open cockpit, seat and recognisable protective halo.
    block('open cockpit well',(0,.003,.0215),(.013,.026,.002),seat,.004)
    block('seat back',(0,.011,.024),(.009,.003,.006),seat,.001)
    loft('engine cover spine',[(.014,.005,.020,.030),(.027,.004,.016,.031),
                             (.058,.002,.011,.018)],silver)
    block('airbox dark inlet',(0,.015,.0295),(.005,.001,.004),carbon,.001)
    halo=tube(PREFIX+'halo protective arc',
              [(-.008,.012,.031),(-.010,-.006,.031),(0,-.016,.032),
               (.010,-.006,.031),(.008,.012,.031)],.00115,carbon)
    halo.data.resolution_u=10;halo.data.bevel_resolution=2
    rod('halo centre pillar',(0,-.016,.032),(0,-.020,.021),.001,carbon)
    for side in (-1,1):
        rod('halo rear support '+str(side),(side*.008,.012,.031),(side*.008,.014,.021),.001,carbon)
        rod('mirror stalk '+str(side),(side*.010,-.012,.022),(side*.015,-.014,.024),.00045,carbon)
        block('mirror '+str(side),(side*.016,-.014,.024),(.004,.0025,.002),silver)
    rod('steering wheel rim',(-.004,-.005,.0245),(.004,-.005,.0245),.00085,carbon)

    # Front and rear wings, sculpted in three planes rather than a solid slab.
    for j in range(3):
        wing=block('front wing element '+str(j),(0,-.086+j*.004,.005+j*.0014),
                   (.061,.0045,.001),carbon,.0003)
        wing.rotation_euler.x=math.radians(-8)
    for side in (-1,1):
        block('front wing teal tip '+str(side),(side*.029,-.082,.007),(.003,.011,.0012),teal)
        block('front endplate '+str(side),(side*.031,-.081,.007),(.0013,.016,.006),carbon)
        rod('rear wing pylon '+str(side),(side*.009,.061,.010),(side*.009,.077,.032),.0011,carbon)
        block('rear endplate '+str(side),(side*.0255,.078,.033),(.0013,.021,.019),carbon)
        block('rear endplate teal edge '+str(side),(side*.0262,.078,.0418),(.0006,.019,.0013),teal,.0002)
    block('rear wing mainplane',(0,.076,.037),(.051,.016,.0018),carbon)
    block('rear wing upper flap',(0,.083,.042),(.051,.008,.0017),silver)
    block('rear wing teal leading edge',(0,.0795,.043),(.049,.001,.0008),teal,.0002)
    block('rear diffuser',(0,.070,.0065),(.037,.014,.002),carbon)
    for x in [-.013,-.0065,0,.0065,.013]:
        block('diffuser fin '+str(x),(x,.071,.008),(.0007,.016,.006),carbon,.0002)

    # Four slicks, dark centres and delicate suspension. Tyre bottoms are z=0.
    for axle,y in [('front',-.052),('rear',.054)]:
        radius=.0115 if axle=='front' else .0125
        width=.0105 if axle=='front' else .012
        cx=.026 if axle=='front' else .0265
        for side in (-1,1):
            tyre=cylinder(PREFIX+axle+' slick '+str(side),(side*cx,y,radius),radius,width,rubber,
                          rot=(0,math.pi/2,0),vertices=40)
            tyre.modifiers['Edge radius'].width=.0014
            # Three bevel segments; its extreme radius remains the support level.
            wheel=cylinder(PREFIX+axle+' wheel cover '+str(side),
                           (side*(cx+width/2+.00015),y,radius),radius*.66,.0005,rim,
                           rot=(0,math.pi/2,0),vertices=32)
            wheel.modifiers['Edge radius'].width=.0001
            cylinder(PREFIX+axle+' centre nut '+str(side),
                     (side*(cx+width/2+.0006),y,radius),.0014,.0008,teal,
                     rot=(0,math.pi/2,0),vertices=12)
            for dz in [.001,.006]:
                for dy in [-.012,.012]:
                    rod(axle+' wishbone '+str(side)+' '+str(dz)+' '+str(dy),
                        (side*.007,y+dy,.011+dz),(side*(cx-width/2),y,radius+dz*.4),.00065,carbon)
            rod(axle+' pushrod '+str(side),(side*.009,y+.004,.021),
                (side*(cx-width/2),y-.002,radius),.0006,silver)

    components=set(bpy.data.objects)-previous
    root=bpy.data.objects.new(PREFIX+'tabletop placement',None)
    bpy.context.collection.objects.link(root)
    root.empty_display_size=.025
    for obj in components:
        obj.parent=root;obj['desk_prop']=TAG
    root.location=location;root.rotation_euler.z=yaw
    root['desk_prop']=TAG;root['interaction_state']='enabled'
    root['local_front']='-Y';root['nominal_dimensions_m']=[.18,.065,.043]
    root['tabletop_yaw_degrees']=math.degrees(yaw)
    root['support_plane']='local z = 0, four slick tyres on the desk mat'
    root['description']='Unbranded modern open-wheel miniature: silver, graphite, teal; no logos or team text'
    root['geometry_revision']='silver-arrow-desk-v1'
    return root


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source',type=Path,default=HERE/'desk-unified.blend')
    parser.add_argument('--output',type=Path,default=HERE/'desk-unified-f1.blend')
    parser.add_argument('--metadata',type=Path,default=HERE/'unified-layout-f1.json')
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    from build_unified_scene import add_f1
    add_f1(args.source,args.output,args.metadata)
