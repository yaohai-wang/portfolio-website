"""Original geometric screen graphics, drawn as editable layout primitives."""
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from pathlib import Path
import math, random
OUT=Path(__file__).parent/'textures'; OUT.mkdir(exist_ok=True)
FONT='/System/Library/Fonts/Supplemental/Arial.ttf'
BOLD='/System/Library/Fonts/Supplemental/Arial Bold.ttf'
SERIF='/System/Library/Fonts/Supplemental/Georgia.ttf'
def font(s,b=False):return ImageFont.truetype(BOLD if b else FONT,s)

im=Image.new('RGB',(1600,960));d=ImageDraw.Draw(im)
for y in range(960):
    t=y/960;d.line((0,y,1600,y),fill=(int(207-41*t),int(167-59*t),int(129-52*t)))
# Warm architectural still life with long window shadows.
d.polygon([(0,0),(390,0),(1350,960),(0,960)], fill='#cdb596')
d.polygon([(0,150),(120,90),(1030,960),(760,960)],fill='#9d8870')
d.polygon([(0,430),(120,400),(710,960),(420,960)],fill='#ad9476')
d.rounded_rectangle((890,65,1490,1070),radius=300,fill='#805239')
d.rounded_rectangle((955,150,1430,1060),radius=235,fill='#b07d54')
for x in range(995,1430,36):d.rectangle((x,450,x+7,960),fill='#916646')
d.ellipse((870,744,1438,922),fill='#614b39')
d.ellipse((860,715,1430,893),fill='#e0c3a0')
d.ellipse((1010,727,1270,810),fill='#b2926e')
d.rounded_rectangle((1060,611,1212,766),radius=37,fill='#e8e1cf')
d.ellipse((1174,639,1250,729),outline='#e8e1cf',width=15)
d.ellipse((1060,589,1212,644),fill='#f6ebd8')
d.ellipse((1075,599,1199,633),fill='#885734')
d.arc((1101,603,1178,628),15,330,fill='#d6ad74',width=4)
# Graphic botanical leaves, not a photographic reconstruction.
d.line((130,730,275,110),fill='#3f503b',width=10)
for x,y,ang in [(225,170,-20),(180,325,30),(140,500,10),(260,255,-10)]:
    d.ellipse((x-125,y-85,x+60,y+22),fill='#40513c')
    d.ellipse((x+20,y-110,x+178,y-8),fill='#5d6e4e')
d.text((130,545),'yaohai.',font=ImageFont.truetype(SERIF,160),fill='#fffaf0')
d.text((145,760),'MAKE ROOM FOR IDEAS.',font=font(24),fill='#f6ede0')
d.text((146,806),'DESIGN  /  TECHNOLOGY  /  EVERYDAY LIFE',font=font(15),fill='#eee4d4')
im.save(OUT/'monitor.png')

im=Image.new('RGB',(1200,780),'#e9e7e0');d=ImageDraw.Draw(im)
d.rectangle((0,0,1200,50),fill='#d6dad9')
for x,c in [(24,'#bd7468'),(44,'#c6a869'),(64,'#89a893')]:d.ellipse((x,17,x+11,28),fill=c)
d.rounded_rectangle((180,11,1000,37),radius=9,fill='#f4f5ef')
d.text((218,15),'yaohai / visual notebook',font=font(17),fill='#6d7271')
d.text((55,90),'A place for good ideas.',font=ImageFont.truetype(SERIF,45),fill='#2d383a')
d.text((58,151),'INSPIRATION   /   SELECTED WORK   /   NOTES',font=font(17),fill='#6b746e')
cols=['#8b5943','#234740','#bec4b1','#ceab78','#586f77','#b26042']
for i in range(6):
    x=55+(i%3)*370;y=210+(i//3)*263
    d.rounded_rectangle((x,y,x+340,y+210),radius=5,fill=cols[i])
    if i%3==0:
        d.ellipse((x+80,y+25,x+245,y+200),fill='#d5b590')
        d.rectangle((x+80,y+115,x+245,y+212),fill='#3e5149')
    elif i%3==1:
        for j in range(5):d.arc((x+j*22,y+j*15,x+340-j*12,y+300-j*12),170,350,fill='#c5be9c',width=7)
    else:
        d.rectangle((x+48,y+32,x+170,y+165),fill='#e8e0cb')
        d.ellipse((x+140,y+80,x+290,y+195),fill='#b57652')
    d.text((x,y+222),['Architecture & light','Experiments in motion','Everyday objects','Spaces for living','Human + technology','Notes from Tokyo'][i],font=font(19),fill='#424e4e')
im.save(OUT/'laptop.png')

im=Image.new('RGB',(660,930),'#dfdacb');d=ImageDraw.Draw(im)
d.rectangle((55,55,605,810),outline='#8d8373',width=4)
cx,cy=330,430
for n in range(60):
    a=n*math.tau/60-math.pi/2;r=210
    l=15 if n%5==0 else 6
    d.line((cx+math.cos(a)*(r-l),cy+math.sin(a)*(r-l),cx+math.cos(a)*r,cy+math.sin(a)*r),fill='#514c44',width=3 if n%5==0 else 1)
d.line((cx,cy,238,335),fill='#3d3834',width=8);d.line((cx,cy,420,227),fill='#3d3834',width=5)
d.line((cx-26,cy+45,cx+94,cy-160),fill='#ae6c4f',width=2)
d.ellipse((cx-7,cy-7,cx+7,cy+7),fill='#574a40')
d.text((150,728),'SUNDAY, OCTOBER 11',font=font(21),fill='#786e60')
d.text((203,851),'TOKYO  /  16:55',font=font(22),fill='#685e51')
im.save(OUT/'tablet.png')
print('Created 3 original screen textures in',OUT)
