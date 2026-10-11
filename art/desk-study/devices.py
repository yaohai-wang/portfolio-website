"""Desk electronics for the warm walnut workspace study.

All measurements are metres, Z up. Device fronts face -Y. Image plates are
supplied by the caller in textures_dir; nothing is downloaded or generated here.
"""
import math
from pathlib import Path

import bpy
from mathutils import Vector, Matrix

from desk_kit import mat, assign, box, ball, cylinder, tube, rod, text, screen, group_since


def build(textures_dir):
    previous = set(bpy.data.objects)
    textures_dir = Path(textures_dir)
    black = mat('Devices | satin graphite aluminium', (.026, .030, .034), rough=.29, metal=.68)
    dark = mat('Devices | soft black polymer', (.012, .016, .019), rough=.46)
    rubber = mat('Devices | rubber feet and seals', (.010, .012, .014), rough=.77)
    graphite = mat('Devices | anodised gunmetal', (.105, .120, .134), rough=.31, metal=.8)
    silver = mat('Devices | softly brushed aluminium', (.53, .57, .61), rough=.3, metal=.83)
    edge_silver = mat('Devices | polished chamfers', (.34, .38, .41), rough=.21, metal=.92)
    glass = mat('Devices | dark unlit glass', (.011, .018, .020), rough=.19, metal=.15)
    keymat = mat('Devices | charcoal PBT keycaps', (.095, .113, .134), rough=.64)
    keyalt = mat('Devices | cool grey PBT keycaps', (.145, .160, .173), rough=.65)
    labelmat = mat('Devices | warm grey legends', (.61, .66, .68), rough=.7)
    cream = mat('Devices | ivory PBT accent keys', (.74, .71, .62), rough=.6)
    orange = mat('Devices | burnt orange accent keys', (.72, .28, .11), rough=.62)
    label_dark = mat('Devices | accent key legends', (.10, .105, .105), rough=.66)
    cyan = mat('Devices | blue-white clock phosphor', (.37, .81, .91), rough=.3, emission=2.3)
    clock_off = mat('Devices | unlit clock segment', (.018, .041, .047), rough=.35)
    led = mat('Devices | white power LED', (.65, .78, .72), rough=.3, emission=1.2)
    warm = mat('Devices | warm opal task-light diffuser', (1.0, .71, .40), rough=.6, emission=4)

    # Main display. A shallow metal shell, softly rounded edge and recessed
    # black bezel remain visible around the independently textured screen.
    mx, my, mz = .20, .29, 1.30
    box('Monitor | rounded aluminium rear shell', (mx, my+.011, mz), (.790, .036, .460), black, .009)
    box('Monitor | fine perimeter chamfer', (mx, my-.009, mz), (.785, .014, .455), graphite, .006)
    box('Monitor | bonded black glass border', (mx, my-.017, mz+.003), (.776, .006, .445), dark, .004)
    screen('Monitor | personal studio image', (mx, my-.0205, mz+.010), .756, .419, textures_dir/'monitor.png', emission=.34)
    box('Monitor | narrow lower chin', (mx, my-.021, mz-.216), (.773, .004, .018), black, .0015)
    text('Monitor | understated chin wordmark', 'STUDIO', (mx, my-.0235, mz-.216), .0048, labelmat)
    ball('Monitor | status pin light', (mx+.353, my-.024, mz-.216), (.0016, .001, .0016), led)
    # The short post is mostly behind the screen; its broad, low-profile foot
    # sits on the riser instead of cutting through the walnut shelf.
    box('Monitor | low profile stand foot', (mx, .353, .972), (.250, .162, .014), black, .012)
    box('Monitor | vertical stand neck', (mx, .377, 1.074), (.050, .049, .195), graphite, .012)
    cylinder('Monitor | tilt pivot', (mx, .355, 1.200), .039, .068, black, rot=(math.pi/2, 0, 0))
    box('Monitor | VESA mount shoulder', (mx, .342, 1.250), (.13, .020, .11), dark, .01)
    for i in range(18):
        box(f'Monitor | lower rear vent {i+1:02d}', (mx-.17+i*.02, my+.030, mz-.174), (.010, .0017, .030), rubber, .0007)
    tube('Monitor | descending signal cable', [(mx+.023,.406,1.17), (mx+.05,.44,1.05), (mx+.07,.447,.925), (mx+.14,.44,.82)], .005, rubber)

    # Floating laptop: create chassis details in its tilted local coordinate
    # system, so the hinge, palm rest, keys and cradle genuinely share a plane.
    lx, ly, lz = -.77, .052, 1.080
    base_angle = math.radians(25)
    base_rotation = Matrix.Rotation(base_angle, 3, 'X')
    def laptop_point(x, y, z):
        return Vector((lx, ly, lz)) + base_rotation @ Vector((x, y, z))
    def laptop_box(name, pos, dimensions, material, bevel=.004):
        return box('Laptop | '+name, laptop_point(*pos), dimensions, material, bevel, (base_angle,0,0))
    laptop_box('underside graphite tray', (0,0,-.012), (.436,.293,.020), graphite, .009)
    laptop_box('machined aluminium upper deck', (0,0,0), (.434,.290,.014), silver, .007)
    laptop_box('front chamfer highlight', (0,-.145,-.002), (.418,.003,.006), edge_silver, .002)
    laptop_box('keyboard recessed well', (0,.049,.0077), (.368,.151,.002), dark, .004)
    laptop_box('trackpad dark hairline', (0,-.088,.0078), (.153,.077,.0018), graphite, .005)
    laptop_box('glass trackpad', (0,-.088,.0091), (.150,.074,.0012), silver, .004)
    # Speaker grilles are individual restrained slots, with scale-appropriate
    # spacing, rather than a large contrasting cosmetic stripe.
    for side in (-1,1):
        for j in range(24):
            laptop_box(f'{"left" if side<0 else "right"} speaker perforation {j+1:02d}', (side*.194,-.012+j*.0054,.0081), (.0085,.0016,.0011), graphite, .0004)
    laptop_rows = [
        [('esc',1),('1',1),('2',1),('3',1),('4',1),('5',1),('6',1),('7',1),('8',1),('9',1),('0',1),('-',1),('=',1),('delete',1.5)],
        [('tab',1.4),('Q',1),('W',1),('E',1),('R',1),('T',1),('Y',1),('U',1),('I',1),('O',1),('P',1),('[',1),(']',1),('\\',1.1)],
        [('caps',1.65),('A',1),('S',1),('D',1),('F',1),('G',1),('H',1),('J',1),('K',1),('L',1),(';',1),("'",1),('return',1.85)],
        [('shift',2.05),('Z',1),('X',1),('C',1),('V',1),('B',1),('N',1),('M',1),(',',1),('.',1),('/',1),('shift',2.45)],
        [('fn',1),('ctrl',1),('opt',1),('cmd',1.3),('',5.4),('cmd',1.3),('opt',1),('<',1),('^',1),('>',1)],
    ]
    for r, row in enumerate(laptop_rows):
        unit=.358/sum(w for _,w in row)
        cursor=-.179
        for k,(legend,units) in enumerate(row):
            width=unit*units
            px=cursor+width/2; py=.106-r*.028
            laptop_box(f'key {r+1:02d}-{k+1:02d} {legend or "space"}', (px,py,.0107), (width-.0035,.023,.0052), dark, .002)
            if legend:
                t=text(f'Laptop | key legend {r+1:02d}-{k+1:02d}',legend,laptop_point(px,py,.0135),.0048 if len(legend)<3 else .0032,labelmat,rot=(base_angle,0,0))
            cursor+=width
    # A dark piano hinge and a 16:10 screen leaning slightly away from the user.
    hinge=laptop_point(0,.140,.004)
    cylinder('Laptop | full width hinge', hinge, .008, .362, black, rot=(0,math.pi/2,0))
    screen_angle=math.radians(-10)
    sc_center=Vector((lx, hinge.y+.020, hinge.z+.163))
    scr_rotation=Matrix.Rotation(screen_angle,3,'X')
    def screen_point(x,y,z):
        return sc_center + scr_rotation @ Vector((x,y,z))
    box('Laptop | display aluminium lid', sc_center, (.435,.014,.310), graphite, .007, (screen_angle,0,0))
    box('Laptop | display black surround', screen_point(0,-.009,0), (.425,.005,.301), dark, .004, (screen_angle,0,0))
    laptop_screen=screen('Laptop | inspiration and project board',screen_point(0,-.0118,.003),.403,.274,textures_dir/'laptop.png',emission=.44)
    laptop_screen.rotation_euler=(math.pi/2+screen_angle,0,0)
    ball('Laptop | camera lens',screen_point(0,-.012,.147),(.0021,.001,.0021),glass)
    text('Laptop | lower bezel signature','PERSONAL STUDIO',screen_point(0,-.0125,-.145),.0042,labelmat,rot=(math.pi/2+screen_angle,0,0))
    for side in (-1,1):
        laptop_box(f'{side:+d} side USB-C port',(side*.218,.025,-.004),(.0016,.012,.004),dark,.001)
        laptop_box(f'{side:+d} side ventilation',(side*.218,.077,-.004),(.0016,.044,.0027),dark,.0007)
    # Counterbalanced support arm, its joints, and a padded laptop cradle.
    box('Laptop arm | desktop clamp upper jaw',(-.83,.472,.804),(.090,.095,.026),black,.007)
    box('Laptop arm | desktop clamp vertical bracket',(-.83,.515,.748),(.069,.027,.115),black,.006)
    cylinder('Laptop arm | clamp screw',(-.83,.470,.708),.009,.075,graphite)
    cylinder('Laptop arm | clamp tightening disc',(-.83,.470,.675),.026,.010,dark)
    rod('Laptop arm | lower riser',(-.83,.47,.819),(-.84,.43,1.033),.022,black)
    rod('Laptop arm | diagonal reach',(-.84,.43,1.034),(-.73,.205,.985),.025,graphite)
    rod('Laptop arm | front articulated lift',(-.73,.205,.985),(-.76,.079,1.052),.021,black)
    for i,co in enumerate([(-.84,.43,1.034),(-.73,.205,.985),(-.76,.079,1.052)]):
        cylinder(f'Laptop arm | hinge housing {i+1}',co,.033,.058,black,rot=(0,math.pi/2,0))
        cylinder(f'Laptop arm | hinge pivot cap {i+1}',(co[0]-.030,co[1],co[2]),.015,.003,graphite,rot=(0,math.pi/2,0))
    laptop_box('support cradle',(0,.004,-.032),(.327,.248,.012),black,.006)
    for side in (-1,1):
        laptop_box(f'cradle rubber pad {side:+d}',(side*.142,.008,-.023),(.027,.215,.007),rubber,.002)
        laptop_box(f'front retaining hook {side:+d}',(side*.16,-.145,-.018),(.024,.034,.038),black,.004)
        laptop_box(f'hook soft lining {side:+d}',(side*.16,-.137,-.011),(.025,.018,.014),rubber,.003)
    tube('Laptop | USB-C charging cable',[tuple(laptop_point(-.217,.057,-.004)),(-1.015,.21,1.04),(-.97,.37,.98),(-.84,.46,.84)],.0035,rubber)

    # Small portrait display to the right, in a slim dark bezel and silver dock.
    tx,ty,tz=.89,.32,1.26
    box('Portrait display | rounded graphite enclosure',(tx,ty,tz),(.305,.025,.437),black,.011)
    box('Portrait display | black front glass border',(tx,ty-.014,tz+.006),(.294,.005,.416),glass,.008)
    screen('Portrait display | quiet analogue clock',(tx,ty-.017,tz+.008),.274,.390,textures_dir/'tablet.png',emission=.23)
    cylinder('Portrait display | circular home control',(tx,ty-.019,tz-.207),.006,.002,silver,rot=(math.pi/2,0,0))
    box('Portrait display | support spine',(tx,ty+.044,1.098),(.045,.037,.24),graphite,.01,(-.12,0,0))
    box('Portrait display | desktop foot',(tx,ty+.005,.976),(.18,.17,.022),silver,.009)
    tube('Portrait display | discreet power lead',[(tx+.08,ty+.02,1.064),(tx+.09,ty+.07,1.009),(tx+.09,ty+.08,.932),(tx+.15,.455,.852)],.0038,rubber)

    # Cantilever task lamp: the curved arm follows the reference and sits
    # behind the screens so only the clean arch and long horizontal light show.
    box('Task lamp | rear shelf mounting clamp',(.29,.483,.966),(.069,.064,.024),black,.006)
    tube('Task lamp | continuous curved upright',[(.29,.493,.970),(.29,.493,1.38),(.29,.480,1.61),(.28,.407,1.755),(.24,.298,1.794),(.18,.249,1.806)],.016,black)
    box('Task lamp | long graphite light body',(.105,.239,1.823),(.990,.036,.026),black,.005)
    box('Task lamp | slim front edge highlight',(.105,.219,1.822),(.968,.002,.010),graphite,.001)
    box('Task lamp | frosted lower diffuser',(.105,.237,1.808),(.941,.024,.005),warm,.0015)
    for side in (-1,1):
        box(f'Task lamp | end cap {side:+d}',(.105+side*.492,.239,1.823),(.007,.036,.024),graphite,.003)
    box('Task lamp | central touch control',(.105,.239,1.839),(.045,.025,.003),dark,.001)
    tube('Task lamp | short power loop',[(.175,.257,1.800),(.189,.267,1.749),(.220,.289,1.745),(.235,.317,1.781)],.0025,rubber)
    lamp_data=bpy.data.lights.new('Task lamp | soft warm desk illumination','AREA')
    lamp_data.energy=19
    lamp_data.color=(1,.76,.49)
    lamp_data.shape='RECTANGLE';lamp_data.size=.86;lamp_data.size_y=.035
    lamp_obj=bpy.data.objects.new('Task lamp | soft warm desk illumination',lamp_data)
    bpy.context.collection.objects.link(lamp_obj);lamp_obj.location=(.105,.236,1.796)

    # Low-profile mechanical keyboard. Standard staggered rows, distinct
    # per-key geometry and tiny legends keep the close render believable.
    kx,ky,kz=-.20,-.20,.819
    box('Keyboard | bottom rubber shadow',(kx,ky,kz-.013),(.452,.168,.008),rubber,.009)
    box('Keyboard | chamfered aluminium chassis',(kx,ky,kz-.004),(.465,.175,.022),graphite,.010)
    box('Keyboard | recessed switch plate',(kx-.013,ky,kz+.007),(.427,.157,.006),dark,.006)
    for i,x in enumerate((-.38,-.02)):
        box(f'Keyboard | hidden silicone foot {i+1}',(x,ky+.055,.801),(.047,.024,.010),rubber,.003)
    keyboard_rows=[
        [('esc',1),('F1',1),('F2',1),('F3',1),('F4',1),('F5',1),('F6',1),('F7',1),('F8',1),('F9',1),('F10',1),('F11',1),('F12',1),('del',1)],
        [('`',1),('1',1),('2',1),('3',1),('4',1),('5',1),('6',1),('7',1),('8',1),('9',1),('0',1),('-',1),('=',1),('back',1.5)],
        [('tab',1.4),('Q',1),('W',1),('E',1),('R',1),('T',1),('Y',1),('U',1),('I',1),('O',1),('P',1),('[',1),(']',1),('\\',1.1)],
        [('caps',1.65),('A',1),('S',1),('D',1),('F',1),('G',1),('H',1),('J',1),('K',1),('L',1),(';',1),("'",1),('enter',1.85)],
        [('shift',2.05),('Z',1),('X',1),('C',1),('V',1),('B',1),('N',1),('M',1),(',',1),('.',1),('/',1),('shift',1.45),('up',1)],
        [('ctrl',1.3),('fn',1),('alt',1.1),('',5.6),('alt',1.1),('fn',1),('<',1),('down',1),('>',1)],
    ]
    left=kx-.209
    for r,row in enumerate(keyboard_rows):
        unit=.405/sum(w for _,w in row)
        cursor=left
        for n,(legend,units) in enumerate(row):
            width=unit*units
            px=cursor+width/2
            py=ky+.066-r*.0258
            is_accent=legend=='esc' or (legend=='enter')
            material=orange if legend=='esc' else cream if legend=='enter' else keyalt if r==0 or len(legend)>1 else keymat
            box(f'Keyboard | keycap {r+1:02d}-{n+1:02d} {legend or "space"}',(px,py,kz+.015), (width-.0031,.022,.010),material,.0027)
            # A smaller, offset top lip suggests a lightly sculpted key crown.
            if legend:
                font=.0056 if len(legend)==1 else .0037
                text(f'Keyboard | legend {r+1:02d}-{n+1:02d}',legend,(px,py+.001,kz+.0202),font,label_dark if is_accent else labelmat,rot=(0,0,0))
            if legend in ('F','J'):
                box(f'Keyboard | tactile homing mark {legend}',(px,py-.006,kz+.0204),(.006,.0008,.0006),labelmat,.0002)
            cursor+=width
    # The right-side badge, metal rotary encoder and small LED strip echo
    # custom mechanical boards without copying any manufacturer's logo.
    cylinder('Keyboard | orange rotary encoder',(kx+.217,ky+.061,kz+.017),.011,.018,orange,vertices=48)
    cylinder('Keyboard | encoder dark top',(kx+.217,ky+.061,kz+.027),.0085,.002,graphite,vertices=48)
    for j in range(3):
        box(f'Keyboard | indicator {j+1}',(kx+.216,ky+.020-j*.007,kz+.0085),(.003,.002,.001),led if j==0 else dark,.0003)
    box('Keyboard | small maker badge',(kx+.216,ky-.048,kz+.0085),(.022,.032,.003),black,.002)
    text('Keyboard | subtle badge mark','+', (kx+.216,ky-.048,kz+.0105),.014,orange,rot=(0,0,0))
    tube('Keyboard | rear USB cable',[(kx+.152,ky+.088,kz),(kx+.152,ky+.120,.818),(kx+.210,-.02,.810),(kx+.22,.12,.806)],.0028,rubber)

    # Silver low, asymmetric mouse with an inset dark button island. The oval
    # base lands on the mat, and a thin dark seam separates the two shells.
    ux,uy=.20,-.26
    ball('Mouse | dark rubber lower shell',(ux,uy,.812),(.055,.075,.013),dark)
    ball('Mouse | silver contoured upper shell',(ux,uy,.822),(.053,.073,.024),silver)
    ball('Mouse | dark top button island',(ux,uy+.020,.841),(.036,.043,.006),dark)
    tube('Mouse | button division seam',[(ux,uy+.006,.848),(ux,uy+.032,.847),(ux,uy+.061,.841)],.00065,graphite)
    cylinder('Mouse | knurled scroll wheel',(ux,uy+.017,.849),.008,.010,graphite,rot=(0,math.pi/2,0),vertices=32)
    for j in range(9):
        # The fine ribs catch the grazing light without a noisy chrome finish.
        angle=j*math.pi/8
        a=(ux-.0055,uy+.017+math.sin(angle)*.0082,.849+math.cos(angle)*.0082)
        b=(ux+.0055,a[1],a[2])
        rod(f'Mouse | scroll wheel grip ridge {j+1}',a,b,.00055,dark)
    box('Mouse | thumb side button',(ux-.050,uy+.003,.824),(.003,.020,.005),graphite,.0015)

    # A small silver hub lives under the raised shelf, with recessed ports,
    # an inset rear connector and gentle bevels consistent with cast metal.
    hx,hy,hz=-.34,.10,.850
    box('Desktop hub | rounded silver case',(hx,hy,hz),(.220,.146,.109),silver,.019)
    box('Desktop hub | dark base gasket',(hx,hy,hz-.052),(.198,.124,.007),rubber,.010)
    box('Desktop hub | recessed front bay',(hx,hy-.074,hz+.003),(.177,.004,.059),graphite,.010)
    box('Desktop hub | long SD card slot',(hx,hy-.077,hz+.016),(.120,.003,.004),dark,.001)
    for i in range(3):
        px=hx-.061+i*.061
        box(f'Desktop hub | USB opening {i+1}',(px,hy-.077,hz-.005),(.038,.003,.013),dark,.002)
        box(f'Desktop hub | USB inner tongue {i+1}',(px,hy-.079,hz-.006),(.025,.001,.003),silver,.0005)
    ball('Desktop hub | soft white power LED',(hx+.085,hy-.076,hz+.019),(.0018,.001,.0018),led)
    tube('Desktop hub | rear power cable',[(hx+.06,hy+.071,hz-.018),(hx+.045,.249,.831),(hx+.1,.37,.813)],.004,rubber)

    # Seven-segment digital clock, actual glowing geometry behind smoked glass
    # rather than a generic font. Fixed 16:55 matches the desk reference.
    cx,cy,cz=-.020,.029,.857
    box('Digital clock | black wedge body',(cx,cy,cz),(.220,.078,.113),dark,.007)
    box('Digital clock | glass display face',(cx,cy-.041,cz),(.205,.004,.099),glass,.003)
    for side in (-1,1):
        box(f'Digital clock | rubber foot {side:+d}',(cx+side*.079,cy,.797),(.027,.043,.013),rubber,.003)
    segment_positions={
        'a':(0,.037,.025,.0045), 'g':(0,0,.025,.0045), 'd':(0,-.037,.025,.0045),
        'f':(-.014,.0185,.0045,.030), 'b':(.014,.0185,.0045,.030),
        'e':(-.014,-.0185,.0045,.030), 'c':(.014,-.0185,.0045,.030),
    }
    numbers={'1':'bc','6':'acdefg','5':'acdfg'}
    for idx,(digit,dx) in enumerate(zip('1655',[-.077,-.031,.033,.079])):
        for segment,(sx,sz,sw,sh) in segment_positions.items():
            material=cyan if segment in numbers[digit] else clock_off
            box(f'Digital clock | digit {idx+1} segment {segment}',(cx+dx+sx,cy-.044,cz+sz),(sw,.0014,sh),material,.0012)
    for idx,zoff in enumerate((-.014,.014)):
        box(f'Digital clock | colon dot {idx+1}',(cx+.002,cy-.044,cz+zoff),(.0048,.0014,.0048),cyan,.001)
    # Pull the complete floating laptop assembly closer to the main display.
    for obj in set(bpy.data.objects)-previous:
        if obj.name.startswith('Laptop'):
            obj.location.x += .16
    return group_since('02 Devices',previous)
